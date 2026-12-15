import { inject, Injectable, signal } from "@angular/core";
import { EntityMapperService } from "../entity-mapper/entity-mapper.service";
import { Entity } from "../model/entity";
import { ConfirmationDialogService } from "../../common-components/confirmation-dialog/confirmation-dialog.service";
import { MatSnackBar } from "@angular/material/snack-bar";
import { Router } from "@angular/router";
import { getPathOfUrl, getUrlWithoutParams } from "../../../utils/utils";
import {
  EntityDeleteService,
  EntityDeletionAbortedError,
} from "./entity-delete.service";
import { EntityAnonymizeService } from "./entity-anonymize.service";
import { OkButton } from "../../common-components/confirmation-dialog/confirmation-dialog/confirmation-dialog.component";
import { CascadingActionResult } from "./cascading-entity-action";
import { EntityActionsMenuService } from "../../entity-details/entity-actions-menu/entity-actions-menu.service";
import { DuplicateRecordService } from "app/core/entity-list/duplicate-records/duplicate-records.service";
import { BulkOperationStateService } from "./bulk-operation-state.service";
import { PublicFormsService } from "app/features/public-form/public-forms.service";
import { PublicFormConfig } from "app/features/public-form/public-form-config";
import { asArray } from "#src/app/utils/asArray";
import { PreviousPageService } from "#src/app/utils/url-state/previous-page.service";

/**
 * A service that can triggers a user flow for entity actions (e.g. to safely remove or anonymize an entity),
 * including a confirmation dialog.
 */
@Injectable({
  providedIn: "root",
})
export class EntityActionsService {
  private confirmationDialog = inject(ConfirmationDialogService);
  private snackBar = inject(MatSnackBar);
  private router = inject(Router);
  private entityMapper = inject(EntityMapperService);
  private entityDelete = inject(EntityDeleteService);
  private entityAnonymize = inject(EntityAnonymizeService);
  private duplicateRecordService = inject(DuplicateRecordService);
  private publicFormsService = inject(PublicFormsService);
  private readonly bulkOperationState = inject(BulkOperationStateService);
  private readonly previousPage = inject(PreviousPageService);

  constructor() {
    const entityActionsMenuService = inject(EntityActionsMenuService);

    entityActionsMenuService.registerActions([
      {
        action: "archive",
        execute: (e) => this.archive(e),
        permission: "update",
        icon: "box-archive",
        label: $localize`:entity context menu:Archive`,
        tooltip: $localize`:entity context menu tooltip:Mark the record as inactive, hiding it from lists by default while keeping the data.`,
        primaryAction: true,
        visible: async (entity) => {
          const entities = asArray(entity);
          return entities.some((e) => !e.inactive && !e.anonymized);
        },
        availableFor: "all",
      },
      {
        action: "anonymize",
        execute: (e) => this.anonymize(e),
        permission: "update",
        icon: "user-secret",
        label: $localize`:entity context menu:Anonymize`,
        tooltip: $localize`:entity context menu tooltip:Remove all personal data and keep an archived basic record for statistical reporting.`,
        visible: async (entity) => {
          const entities = asArray(entity);
          return entities.some(
            (e) => !e?.anonymized && e?.getConstructor().hasPII === true,
          );
        },
        availableFor: "all",
      },
      {
        action: "delete",
        execute: (e, nav) => this.delete(e, nav),
        permission: "delete",
        icon: "trash",
        label: $localize`:entity context menu:Delete`,
        tooltip: $localize`:entity context menu tooltip:Remove the record completely from the database.`,
        availableFor: "all",
      },
      {
        action: "duplicate",
        execute: (e, nav) =>
          this.duplicateRecordService.duplicateRecord(e, nav),
        permission: "create",
        icon: "copy",
        label: $localize`:entity context menu:Duplicate`,
        tooltip: $localize`:entity context menu tooltip:Create a copy of this record.`,
        availableFor: "all",
      },
    ]);
    this.entityMapper.receiveUpdates(PublicFormConfig).subscribe(() => {
      this.publicFormsService.initCustomFormActions(); // Re-initialize when there are actual DB updates to PublicFormConfig
    });
  }

  showSnackbarConfirmationWithUndo(
    message: string,
    previousEntitiesForUndo: Entity[],
    navigateBackToUrl?: string,
  ) {
    const snackBarRef = this.snackBar.open(
      message,
      $localize`:Undo a record action:Undo`,
      {
        duration: 8000,
      },
    );

    // Undo Action
    snackBarRef.onAction().subscribe(async () => {
      const undoProgressRef = this.confirmationDialog.showProgressDialog(
        signal(
          $localize`:Undo record action progress dialog: Reverting changes ...`,
        ),
      );
      await this.entityMapper.saveAll(previousEntitiesForUndo, true);
      undoProgressRef.close();

      if (navigateBackToUrl) {
        await this.router.navigate([navigateBackToUrl]);
      }
    });
  }

  /**
   * Shows a confirmation dialog to the user
   * and removes the entity if the user confirms.
   *
   * This also triggers a toast message, enabling the user to undo the action.
   *
   * @param entityParam The entity to remove
   * @param navigate whether upon delete the app will navigate back
   */
  async delete<E extends Entity>(
    entityParam: E | E[],
    navigate: boolean = false,
  ): Promise<boolean> {
    let entities = Array.isArray(entityParam) ? entityParam : [entityParam];
    const textForDeleteEntity = this.describeRecordsInSentence(entities);

    if (
      !(await this.confirmationDialog.getConfirmation(
        $localize`:Delete confirmation title:Delete?`,
        $localize`:Delete confirmation dialog:
        This will remove the data permanently as if it never existed. This cannot be undone. Statistical reports (also for past time periods) will change and not include this record anymore.\n
        If you have not just created a record accidentally, deleting this is probably not what you want to do. If a record represents something that actually happened in your work, consider to use "anonymize" or just "archive" instead, so that you will not lose your documentation for reports.\n
        Do you want to continue?`,
      ))
    ) {
      return false;
    }

    const progressDialogRef = this.confirmationDialog.showProgressDialog(
      signal($localize`:Record action progress dialog:Processing ...`),
    );
    let result = new CascadingActionResult();

    try {
      for (let entity of entities) {
        result.mergeResults(await this.entityDelete.deleteEntity(entity));
      }
    } catch (error: unknown) {
      progressDialogRef.close();
      if (error instanceof EntityDeletionAbortedError) {
        return false;
      }
      throw error;
    }

    progressDialogRef.close();

    if (result.potentiallyRetainingPII.length > 0) {
      await this.confirmationDialog.getConfirmation(
        $localize`:post-delete related PII warning title:Related records may still contain personal data`,
        $localize`:post-delete related PII warning dialog:Some related records (e.g. notes) may still contain personal data in their text. We have automatically deleted all records that are linked to ONLY ${textForDeleteEntity}.
        However, there are some records that are linked to multiple records. We have not deleted these, so that you will not lose relevant data. Please review them manually to ensure all sensitive information is removed, if required (e.g. by looking through the linked notes and editing a note's text).`,
        OkButton,
      );
    }

    let currentUrl: string;
    if (navigate) {
      currentUrl = getUrlWithoutParams(this.router);
      const parentUrl = currentUrl.substring(0, currentUrl.lastIndexOf("/"));
      // return to the list with the filters and sort the user had set when opening the record
      const previousPageUrl = this.previousPage.getPreviousPageUrl();
      const queryParams =
        previousPageUrl && getPathOfUrl(previousPageUrl) === parentUrl
          ? this.router.parseUrl(previousPageUrl).queryParams
          : undefined;
      await this.router.navigate([parentUrl], { queryParams });
    }

    this.showSnackbarConfirmationWithUndo(
      this.generateMessageForConfirmationWithUndo(
        entities.length > 0
          ? entities
          : [result.originalEntitiesBeforeChange[0]],
        "deleted",
      ),
      result.originalEntitiesBeforeChange,
      currentUrl,
    );
    return true;
  }

  /**
   * Anonymize the given entity,
   * removing properties that are not explicitly configured in the schema to be retained.
   *
   * This triggers UX interactions like confirmation request dialog and snackbar message as well.
   *
   * @param entityParam
   */
  async anonymize<E extends Entity>(entityParam: E | E[]) {
    let entities = Array.isArray(entityParam) ? entityParam : [entityParam];
    const textForAnonymizeEntity = this.describeRecordsInSentence(entities);

    if (
      !(await this.confirmationDialog.getConfirmation(
        $localize`:Anonymize confirmation dialog:Anonymize?`,
        $localize`:Anonymize confirmation dialog:
        This will remove all personal information (PII) permanently and keep only a basic record for statistical reports. Details that are removed during anonymization cannot be recovered.\n
        If a record has only become inactive and you want to keep all details, consider to use "archive" instead.\n
        Are you sure you want to anonymize ${textForAnonymizeEntity}?`,
      ))
    ) {
      return false;
    }

    const progressDialogRef = this.confirmationDialog.showProgressDialog(
      signal($localize`:Record action progress dialog:Processing ...`),
    );
    let result = new CascadingActionResult();
    for (let entity of entities) {
      result.mergeResults(await this.entityAnonymize.anonymizeEntity(entity));
    }
    progressDialogRef.close();

    if (result.potentiallyRetainingPII.length > 0) {
      await this.confirmationDialog.getConfirmation(
        $localize`:post-anonymize related PII warning title:Related records may still contain personal data`,
        $localize`:post-anonymize related PII warning dialog:Some related records (e.g. notes) may still contain personal data in their text. We have automatically anonymized all records that are linked to ONLY ${textForAnonymizeEntity}.
        However, there are some records that are linked to multiple records. We have not anonymized these, so that you will not lose relevant data. Please review them manually to ensure all sensitive information is removed (e.g. by looking through the linked notes and editing a note's text).`,
        OkButton,
      );
    }

    this.showSnackbarConfirmationWithUndo(
      this.generateMessageForConfirmationWithUndo(
        entities.length > 0
          ? entities
          : [result.originalEntitiesBeforeChange[0]],
        "anonymized",
      ),
      result.originalEntitiesBeforeChange,
    );
    return true;
  }

  /**
   * Mark the given entity as inactive.
   * @param entity
   */
  async archive<E extends Entity>(entityParam: E | E[]) {
    let originalEntities: E[] = Array.isArray(entityParam)
      ? entityParam
      : [entityParam];
    const newEntities: E[] = originalEntities.map((e) => e.copy());

    newEntities.forEach((e) => {
      e.inactive = true;
    });

    if (newEntities.length > 1) {
      this.bulkOperationState.startBulkOperation(
        newEntities.length,
        newEntities.map((entity) => entity.getId()),
      );

      try {
        await this.entityMapper.saveAll(newEntities);
      } catch (error) {
        this.bulkOperationState.completeBulkOperation();
        throw error;
      }
      await this.bulkOperationState.waitForBulkOperationToFinish();
    } else {
      await this.entityMapper.save(newEntities[0]);
    }

    this.showSnackbarConfirmationWithUndo(
      this.generateMessageForConfirmationWithUndo(newEntities, "archived"),
      originalEntities,
    );
    return true;
  }
  /**
   * Undo the archive action on the given entity or entities.
   * @param entity
   */
  async undoArchive<E extends Entity>(entityParam: E | E[]) {
    let newEntities: E[] = Array.isArray(entityParam)
      ? entityParam
      : [entityParam];
    const originalEntities: E[] = newEntities.map((e) => e.copy());
    newEntities.forEach(async (e) => {
      e.inactive = false;
      await this.entityMapper.save(e);
    });

    this.showSnackbarConfirmationWithUndo(
      this.generateMessageForConfirmationWithUndo(newEntities, "reactivated"),
      originalEntities,
    );
    return true;
  }

  /**
   * Refer to the given records within a sentence of a dialog,
   * e.g. 'the Child record "John"' or "these 3 Child records".
   *
   * The entity type label is only a placeholder next to the word "record",
   * so that translations do not depend on the grammatical gender of the configured label.
   */
  private describeRecordsInSentence(entities: Entity[]): string {
    const label = entities[0].getConstructor().label;
    if (entities.length > 1) {
      return $localize`:Several records referred to within a sentence of a dialog. ENTITY_TYPE is the record type name and may have any grammatical gender:these ${entities.length}:COUNT: ${label}:ENTITY_TYPE: records`;
    }
    return $localize`:A single record referred to within a sentence of a dialog. ENTITY_TYPE is the record type name and may have any grammatical gender:the ${label}:ENTITY_TYPE: record "${entities[0].toString()}:RECORD_NAME:"`;
  }

  /**
   * The snackbar text confirming that a record action has been done,
   * e.g. 'Child record "John" archived' or "3 Child records archived".
   *
   * Each action is a complete message, so that translations can make the
   * participle agree with the word "record"; the entity type label is only a placeholder.
   */
  public generateMessageForConfirmationWithUndo(
    entities: Entity[],
    action: RecordActionResult,
  ): string {
    const label = entities[0].getConstructor().label;
    const messages = RECORD_ACTION_CONFIRMATIONS[action];
    return entities.length > 1
      ? messages.several(entities.length, label)
      : messages.single(label, entities[0].toString());
  }
}

/**
 * A record action whose result is confirmed to the user (with an option to undo it).
 */
export type RecordActionResult =
  "deleted" | "anonymized" | "archived" | "reactivated" | "edited";

/**
 * The confirmation message of each record action, for a single and for several records.
 */
const RECORD_ACTION_CONFIRMATIONS: Record<
  RecordActionResult,
  {
    single: (label: string, name: string) => string;
    several: (count: number, label: string) => string;
  }
> = {
  deleted: {
    single: (label, name) =>
      $localize`:Snackbar after deleting a record. ENTITY_TYPE is the record type name and may have any grammatical gender:${label}:ENTITY_TYPE: record "${name}:RECORD_NAME:" deleted`,
    several: (count, label) =>
      $localize`:Snackbar after deleting several records. COUNT is always more than one. ENTITY_TYPE is the record type name and may have any grammatical gender:${count}:COUNT: ${label}:ENTITY_TYPE: records deleted`,
  },
  anonymized: {
    single: (label, name) =>
      $localize`:Snackbar after anonymizing a record. ENTITY_TYPE is the record type name and may have any grammatical gender:${label}:ENTITY_TYPE: record "${name}:RECORD_NAME:" anonymized`,
    several: (count, label) =>
      $localize`:Snackbar after anonymizing several records. COUNT is always more than one. ENTITY_TYPE is the record type name and may have any grammatical gender:${count}:COUNT: ${label}:ENTITY_TYPE: records anonymized`,
  },
  archived: {
    single: (label, name) =>
      $localize`:Snackbar after archiving a record. ENTITY_TYPE is the record type name and may have any grammatical gender:${label}:ENTITY_TYPE: record "${name}:RECORD_NAME:" archived`,
    several: (count, label) =>
      $localize`:Snackbar after archiving several records. COUNT is always more than one. ENTITY_TYPE is the record type name and may have any grammatical gender:${count}:COUNT: ${label}:ENTITY_TYPE: records archived`,
  },
  reactivated: {
    single: (label, name) =>
      $localize`:Snackbar after reactivating an archived record. ENTITY_TYPE is the record type name and may have any grammatical gender:${label}:ENTITY_TYPE: record "${name}:RECORD_NAME:" reactivated`,
    several: (count, label) =>
      $localize`:Snackbar after reactivating several archived records. COUNT is always more than one. ENTITY_TYPE is the record type name and may have any grammatical gender:${count}:COUNT: ${label}:ENTITY_TYPE: records reactivated`,
  },
  edited: {
    single: (label, name) =>
      $localize`:Snackbar after editing a record. ENTITY_TYPE is the record type name and may have any grammatical gender:${label}:ENTITY_TYPE: record "${name}:RECORD_NAME:" edited`,
    several: (count, label) =>
      $localize`:Snackbar after editing several records at once. COUNT is always more than one. ENTITY_TYPE is the record type name and may have any grammatical gender:${count}:COUNT: ${label}:ENTITY_TYPE: records edited`,
  },
};
