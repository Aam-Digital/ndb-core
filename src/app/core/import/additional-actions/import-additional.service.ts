import { inject, Injectable } from "@angular/core";
import { Entity, EntityConstructor } from "../../entity/model/entity";
import { ImportMetadata, ImportSettings } from "../import-metadata";
import { EntityMapperService } from "../../entity/entity-mapper/entity-mapper.service";
import { EntityRegistry } from "../../entity/database-entity.decorator";
import {
  AdditionalImportAction,
  AdditionalIndirectLinkAction,
  AdditonalDirectLinkAction,
} from "./additional-import-action";
import { EntityDatatype } from "../../basic-datatypes/entity/entity.datatype";
import { FormFieldConfig } from "../../common-components/entity-form/FormConfig";
import { ConfigService } from "../../config/config.service";
import { Note } from "../../../child-dev-project/notes/model/note";
import { Todo } from "../../../features/todos/model/todo";
import { AttendanceItem } from "../../../features/attendance/model/attendance-item";
import { AttendanceDatatype } from "../../../features/attendance/model/attendance.datatype";
import { EntityRelationsService } from "../../entity/entity-mapper/entity-relations.service";
import { asArray } from "../../../utils/asArray";
import { EntityConfigReadyService } from "../../entity/entity-config-ready.service";
import { Logging } from "../../logging/logging.service";
import {
  entityToFieldReferenceLabel,
  fieldReferenceLabel,
} from "../../entity/schema/entity-field-reference-label";
import {
  StartingChange,
  stateBeforeCreation,
} from "../../../features/inherited-field/automated-field-update/change-set";

/** A record that an additional import action created or changed, with its state before */
type LinkChange = Pick<StartingChange, "entity" | "before">;

/**
 * Service to handle additional import actions
 * like creating secondary relationship entities.
 */
@Injectable({
  providedIn: "root",
})
export class ImportAdditionalService {
  private configService = inject(ConfigService);
  private entityConfigReady = inject(EntityConfigReadyService);

  private readonly entityMapper = inject(EntityMapperService);
  private readonly entityRegistry = inject(EntityRegistry);
  private readonly entityRelationsService = inject(EntityRelationsService);

  private linkableEntities = new Map<string, AdditionalImportAction[]>();

  constructor() {
    this.updateLinkableEntities();
    this.entityConfigReady.setupCompleted$.subscribe(() =>
      this.updateLinkableEntities(),
    );
  }

  private updateLinkableEntities() {
    this.linkableEntities.clear();
    for (const [entityTypeId] of this.entityRegistry.entries()) {
      const actions = this.generateLinkActionsFor(entityTypeId);
      if (actions.length > 0) {
        this.linkableEntities.set(entityTypeId, actions);
      } else {
        this.linkableEntities.delete(entityTypeId);
      }
    }
  }

  private generateLinkActionsFor(sourceType: string): AdditionalImportAction[] {
    const refs =
      this.entityRelationsService.getEntityTypesReferencingType(sourceType);

    const directActions: AdditonalDirectLinkAction[] = [];
    const indirectActions: AdditionalIndirectLinkAction[] = [];

    for (const ref of refs) {
      for (const field of ref.referencingProperties) {
        if (field.entityReferenceRole === "composite") {
          // for "relationship" types that only serve as connections, do not add a "direct" link import but an "indirect" one
          indirectActions.push(
            ...this.findIndirectLinkActionsForField(
              ref.entityType.ENTITY_TYPE,
              field,
              sourceType,
            ),
          );
        } else {
          // direct linking to the target entity
          if (field.isArray) {
            directActions.push({
              sourceType,
              mode: "direct",
              targetType: ref.entityType.ENTITY_TYPE,
              targetProperty: field.id,
            });
          }
        }
      }
    }

    return [...directActions, ...indirectActions];
  }

  private findIndirectLinkActionsForField(
    targetType: string,
    targetField: FormFieldConfig,
    sourceType: string,
  ) {
    const indirectActions: AdditionalIndirectLinkAction[] = [];
    const targetTypeCtr = this.entityRegistry.get(targetType);

    // other types these referencing types are also linking to (so they can serve as a connection relationship entity)
    for (const [fieldId2, field2] of targetTypeCtr.schema.entries()) {
      if (targetField.entityReferenceRole !== "composite") continue; // only use explicit relationship fields for indirect actions
      if (fieldId2 === targetField.id) continue; // skip the same field
      if (field2.dataType !== EntityDatatype.dataType) continue; // skip non-entity fields
      if (
        !field2.additional ||
        (Array.isArray(field2.additional) && field2.additional.length === 0)
      )
        continue; // skip if no reference type is enabled

      indirectActions.push({
        sourceType,
        mode: "indirect",
        relationshipEntityType: targetType,
        relationshipProperty: targetField.id,
        relationshipTargetProperty: fieldId2,
        targetType: field2.additional,
        expertOnly:
          targetType === sourceType ||
          [Note.ENTITY_TYPE, Todo.ENTITY_TYPE].includes(targetType),
      });
    }

    return indirectActions;
  }

  /**
   * Get the entity actions that data of the given entity type can be linked to during its import.
   * (e.g. for "Child" entityType, the result could be [{ targetType: "School" ...}], indicating that during import of children, they can be linked to a school)
   * @param entityType
   */
  getActionsLinkingFor(entityType: string): AdditionalImportAction[] {
    return (this.linkableEntities.get(entityType) ?? []).filter((a) =>
      this.hasAllReferencedTypes(a),
    );
  }

  /**
   * Get the entity types that during their import can be linked to the given target entity type.
   * (e.g. for "School" targetEntityType, the result could be [{ sourceType: "Child" ... }], indicating that during import of children, they can be linked to a school)
   * @param targetEntityType
   */
  getActionsLinkingTo(targetEntityType: string): AdditionalImportAction[] {
    const linkingTypes: AdditionalImportAction[] = [];

    for (const entityType of this.linkableEntities.keys()) {
      const matchingActions = (this.linkableEntities.get(entityType) ?? [])
        // targetType can be an array (a relationship field allowing several
        // target types), so a plain `===` would never match such an action
        .filter((a) => asArray(a.targetType).includes(targetEntityType))
        .filter((a) => this.hasAllReferencedTypes(a));
      linkingTypes.push(...matchingActions);
    }

    return linkingTypes;
  }

  /**
   * Check that every entity type an action refers to is actually registered.
   *
   * The types come from the entity config (e.g. a relationship field's `additional`),
   * where a renamed or removed type can leave a dangling reference behind.
   * Looking such a type up throws, so an action referencing one must not be offered at all.
   */
  private hasAllReferencedTypes(action: AdditionalImportAction): boolean {
    const referencedTypes = [
      action.sourceType,
      ...asArray(action["targetType"] ?? []),
      ...asArray(action["relationshipEntityType"] ?? []),
    ];

    const unregisteredType = referencedTypes.find(
      (type) => !this.entityRegistry.has(type),
    );
    if (unregisteredType) {
      Logging.warn(
        "ImportAdditional: skipping action referencing an entity type that is not registered.",
        { unregisteredType, action },
      );
      return false;
    }

    return true;
  }

  /**
   * Execute additional import actions for the given entities,
   * linking entities.
   * @param entities
   * @param settings
   * @return the records that the actions created or changed, with their state before
   */
  public async executeImport(
    entities: Entity[],
    settings: ImportSettings,
  ): Promise<LinkChange[]> {
    const actionFuncs: Promise<LinkChange[]>[] = [];

    for (const additionalImport of settings.additionalActions ?? []) {
      let action;

      switch (additionalImport.mode) {
        case "direct":
          action = this.linkDirectly(entities, additionalImport);
          break;
        case "indirect":
          action = this.linkIndirectly(entities, additionalImport);
          break;
      }

      if (action) actionFuncs.push(action);
    }

    return (await Promise.all(actionFuncs)).flat();
  }

  public async undoImport(importMeta: ImportMetadata): Promise<void> {
    const undoActions = [];

    for (const additionalImport of importMeta.config.additionalActions ?? []) {
      let action;

      switch (additionalImport.mode) {
        case "direct":
          action = this.undoLinkDirectly(
            importMeta.createdEntities,
            additionalImport,
          );
          break;
        case "indirect":
          action = this.undoLinkIndirectly(
            importMeta.createdEntities,
            additionalImport,
          );
          break;
      }

      if (action) undoActions.push(action);
    }

    await Promise.all(undoActions);
  }

  /**
   * Link the imported entities "indirectly"
   * by creating "relationship entities" between the imported entities and a given target entity.
   * @param entitiesToBeLinked An array of imported entities for which the additional linking should be done
   * @param action Details of the specific action to be performed
   * @private
   */
  private async linkIndirectly(
    entitiesToBeLinked: Entity[],
    action: AdditionalIndirectLinkAction,
  ): Promise<LinkChange[]> {
    const relationCtr = this.entityRegistry.get(action.relationshipEntityType);

    const relations = entitiesToBeLinked.map((entity) => {
      const relation = new relationCtr();
      relation[action.relationshipProperty] = entity.getId();
      relation[action.relationshipTargetProperty] = action.targetId;
      return relation;
    });
    await this.entityMapper.saveAll(relations);
    return relations.map((entity) => ({
      entity,
      before: stateBeforeCreation(entity),
    }));
  }

  /**
   * Undo the `linkIndirectly` action and delete relationship entities linking imported entities to other entity.
   * @param entitiesToBeUnlinked An array of imported entities for which the additional linking was done
   * @param action Details of the specific action to be performed
   * @private
   */
  private async undoLinkIndirectly(
    entitiesToBeUnlinked: string[],
    action: AdditionalIndirectLinkAction,
  ) {
    const relations = await this.entityMapper.loadType(
      action.relationshipEntityType,
    );
    const imported = relations.filter((rel) =>
      entitiesToBeUnlinked.includes(rel[action.relationshipProperty]),
    );
    await Promise.all(imported.map((rel) => this.entityMapper.remove(rel)));
  }

  /**
   * Link the imported entities "directly"
   * by updating and entity-reference field in a given other entity.
   * @param entitiesToBeLinked An array of imported entities for which the additional linking should be done
   * @param action Details of the specific action to be performed
   * @private
   */
  private async linkDirectly(
    entitiesToBeLinked: Entity[],
    action: AdditonalDirectLinkAction,
  ): Promise<LinkChange[]> {
    const targetEntity = await this.entityMapper.load(
      action.targetType,
      action.targetId,
    );
    const before = targetEntity.copy();

    if (!targetEntity[action.targetProperty]) {
      targetEntity[action.targetProperty] = [];
    }

    const fieldSchema = targetEntity.getSchema().get(action.targetProperty);
    if (fieldSchema?.dataType === AttendanceDatatype.dataType) {
      const attendanceItems = entitiesToBeLinked.map((e) => {
        const item = new AttendanceItem();
        item.participant = e.getId();
        return item;
      });
      targetEntity[action.targetProperty].push(...attendanceItems);
    } else {
      const ids = entitiesToBeLinked.map((e) => e.getId());
      targetEntity[action.targetProperty].push(...ids);
    }

    await this.entityMapper.save(targetEntity);
    return [{ entity: targetEntity, before }];
  }

  /**
   * Undo the `linkDirectly` action and remove references to the imported entities from the target entity.
   * @param entitiesToBeUnlinked An array of imported entities for which the additional linking was done
   * @param action Details of the specific action to be performed
   * @private
   */
  private async undoLinkDirectly(
    entitiesToBeUnlinked: string[],
    action: AdditonalDirectLinkAction,
  ) {
    const targetEntity = await this.entityMapper.load(
      action.targetType,
      action.targetId,
    );

    const fieldSchema = targetEntity.getSchema().get(action.targetProperty);
    if (fieldSchema?.dataType === AttendanceDatatype.dataType) {
      targetEntity[action.targetProperty] = targetEntity[
        action.targetProperty
      ]?.filter(
        (e: AttendanceItem) => !entitiesToBeUnlinked.includes(e.participant),
      );
    } else {
      targetEntity[action.targetProperty] = targetEntity[
        action.targetProperty
      ]?.filter((e) => !entitiesToBeUnlinked.includes(e));
    }

    return this.entityMapper.save(targetEntity);
  }

  /**
   * Create a human-readable label for the given import action.
   * @param importAction
   * @param forTargetType (Optional) If true, phrased for the context menu of the target type to import the source type and link back
   */
  createActionLabel(
    importAction: AdditionalImportAction,
    forTargetType: boolean = false,
  ): string {
    const { sourceType, targetTypes, relationshipType } =
      this.resolveActionTypes(importAction);

    // normally just one type; join with " / " if several
    const targetTypeLabel = targetTypes.map((t) => t.toString()).join(" / ");
    const sourceTypeLabel = sourceType.toString();

    // the texts agree with the fixed word "record", as a type label can have any gender
    const label = forTargetType
      ? $localize`:import action in the context menu of a record. SOURCE_TYPE and TARGET_TYPE are record type labels (any gender):Import related ${sourceTypeLabel}:SOURCE_TYPE: records for this ${targetTypeLabel}:TARGET_TYPE: record`
      : $localize`:import action option below "Link all imported records to". TARGET_TYPE is a record type label (any gender):${targetTypeLabel}:TARGET_TYPE: record`;

    return (
      label +
      this.getAdditionalContextDetailsForActionLabel(
        importAction,
        targetTypes,
        relationshipType,
      )
    );
  }

  createGroupedActionLabel(importAction: AdditionalImportAction): string {
    const { sourceType, targetTypes, relationshipType } =
      this.resolveActionTypes(importAction);

    const sourceLabel = sourceType.toString(true);
    // the parent menu item already names the record, so the target types are only
    // added where they tell two actions of the same relationship type apart
    const baseLabel =
      targetTypes.length > 1
        ? $localize`:import action in the context menu of a record. recordTypes and targetTypes are record type labels (any gender):${sourceLabel}:recordTypes: for ${targetTypes.map((t) => t.toString()).join(" / ")}:targetTypes:`
        : sourceLabel;

    return (
      baseLabel +
      this.getAdditionalContextDetailsForActionLabel(
        importAction,
        targetTypes,
        relationshipType,
      )
    );
  }

  private resolveActionTypes(importAction: AdditionalImportAction) {
    return {
      sourceType: this.entityRegistry.get(importAction.sourceType),
      targetTypes: importAction["targetType"]
        ? asArray(importAction["targetType"]).map((type) =>
            this.entityRegistry.get(type),
          )
        : [],
      relationshipType: importAction["relationshipEntityType"]
        ? this.entityRegistry.get(importAction["relationshipEntityType"])
        : null,
    };
  }

  /**
   * The field or relationship record type through which the records are linked,
   * as a self-contained part appended to the action label.
   */
  private getAdditionalContextDetailsForActionLabel(
    importAction: AdditonalDirectLinkAction | AdditionalIndirectLinkAction,
    targetTypes: EntityConstructor[],
    relationshipType: EntityConstructor,
  ): string {
    let labelExtension = "";

    if (
      (importAction as AdditonalDirectLinkAction).targetProperty &&
      targetTypes?.length
    ) {
      const targetProps = targetTypes
        .map(
          (t) =>
            t.schema.get(
              (importAction as AdditonalDirectLinkAction).targetProperty,
            )?.label,
        )
        .filter(Boolean) as string[];
      if (targetProps?.length) {
        labelExtension = ` (${targetProps.map((p) => fieldReferenceLabel(p)).join(", ")})`;
      }
    } else if (
      (importAction as AdditionalIndirectLinkAction).relationshipEntityType &&
      relationshipType?.label
    ) {
      const relationshipLabel = relationshipType.toString(true);
      const targetFieldLabel = relationshipType.schema.get(
        (importAction as AdditionalIndirectLinkAction)
          .relationshipTargetProperty,
      )?.label;
      const relationship = targetFieldLabel
        ? entityToFieldReferenceLabel(relationshipLabel, targetFieldLabel)
        : relationshipLabel;
      labelExtension =
        " " +
        $localize`:import action label part. RELATIONSHIP is a record type label (any gender), maybe followed by '> field "<field label>"':(through ${relationship}:RELATIONSHIP:)`;
    }

    return labelExtension;
  }
}
