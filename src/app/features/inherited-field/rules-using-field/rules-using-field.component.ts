import { Component, computed, inject, input } from "@angular/core";
import { MatTooltip } from "@angular/material/tooltip";
import { MatButton } from "@angular/material/button";
import { MatDialog } from "@angular/material/dialog";
import { lastValueFrom, scan } from "rxjs";
import { toSignal } from "@angular/core/rxjs-interop";
import { EntityConstructor } from "#src/app/core/entity/model/entity";
import { EntityRegistry } from "#src/app/core/entity/database-entity.decorator";
import { EntityFieldLabelPipe } from "#src/app/core/entity/entity-field-label/entity-field-label.pipe";
import { EntityFieldLabelComponent } from "#src/app/core/entity/entity-field-label/entity-field-label.component";
import { FaDynamicIconComponent } from "#src/app/core/common-components/fa-dynamic-icon/fa-dynamic-icon.component";
import { EntityTypeLabelPipe } from "#src/app/core/common-components/entity-type-label/entity-type-label.pipe";
import { AdminEntityService } from "#src/app/core/admin/admin-entity.service";
import { EntityActionsService } from "#src/app/core/entity/entity-actions/entity-actions.service";
import { EntitySchemaField } from "#src/app/core/entity/schema/entity-schema-field";
import {
  getRulesWithSource,
  InheritedFieldRule,
} from "../inherited-field-rules";

/**
 * Read-only list of the inheritance and automation rules that pass on the value of a field to other records,
 * shown in the Admin UI of that (source) field. The rules themselves are configured at their target field.
 */
@Component({
  selector: "app-rules-using-field",
  imports: [
    MatButton,
    MatTooltip,
    EntityFieldLabelPipe,
    EntityFieldLabelComponent,
    FaDynamicIconComponent,
    EntityTypeLabelPipe,
  ],
  templateUrl: "./rules-using-field.component.html",
  styleUrl: "./rules-using-field.component.scss",
})
export class RulesUsingFieldComponent {
  private readonly entityRegistry = inject(EntityRegistry);
  private readonly dialog = inject(MatDialog);
  private readonly adminEntityService = inject(AdminEntityService);
  private readonly entityActionsService = inject(EntityActionsService);

  entityType = input.required<EntityConstructor>();
  fieldId = input<string>();

  /** changes whenever a schema is edited, e.g. through the nested field dialog or its undo */
  private readonly schemaVersion = toSignal(
    this.adminEntityService.entitySchemaUpdated.pipe(scan((n) => n + 1, 0)),
    { initialValue: 0 },
  );

  rules = computed(() => {
    this.schemaVersion();
    const fieldId = this.fieldId();
    return fieldId
      ? getRulesWithSource(this.entityRegistry, this.entityType(), fieldId)
      : [];
  });

  /**
   * Edit the target field of the rule in a dialog on top (staying in this page and tab)
   * and save the schema of the target entity type right away, as it is not part of the current admin page.
   */
  async editTargetField(rule: InheritedFieldRule): Promise<void> {
    // imported on demand, as the field dialog itself contains this component
    const { AdminEntityFieldComponent } =
      await import("#src/app/core/admin/admin-entity-details/admin-entity-field/admin-entity-field.component");
    const dialogRef = this.dialog.open(AdminEntityFieldComponent, {
      width: "99%",
      maxHeight: "90vh",
      data: {
        entitySchemaField: {
          ...rule.entityType.schema.get(rule.fieldId),
          id: rule.fieldId,
        },
        entityType: rule.entityType,
        overwriteLocally: false,
      },
    });
    const updatedField: EntitySchemaField | string | undefined =
      await lastValueFrom(dialogRef.afterClosed());
    if (!updatedField || typeof updatedField === "string") {
      return;
    }

    this.adminEntityService.updateSchemaField(
      rule.entityType,
      rule.fieldId,
      updatedField,
    );
    const result = await this.adminEntityService.setAndSaveEntityConfig(
      rule.entityType,
    );
    this.entityActionsService.showSnackbarConfirmationWithUndo(
      $localize`:Save config confirmation message:Configuration updated`,
      [result.previous],
    );
  }
}
