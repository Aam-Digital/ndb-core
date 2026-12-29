import { Clipboard } from "@angular/cdk/clipboard";
import { Component, inject } from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { MatDialogModule } from "@angular/material/dialog";
import { AlertService } from "#src/app/core/alerts/alert.service";
import { EntityBlockComponent } from "#src/app/core/basic-datatypes/entity/entity-block/entity-block.component";
import { loadLinkedRecords } from "#src/app/core/basic-datatypes/entity/load-linked-records";
import { DialogCloseComponent } from "#src/app/core/common-components/dialog-close/dialog-close.component";
import { RecordIdDisplayComponent } from "#src/app/core/common-components/record-id-display/record-id-display.component";
import { DatabaseResolverService } from "#src/app/core/database/database-resolver.service";
import { RefusedRecordsStore } from "#src/app/core/database/refused-records.store";
import { EntityMapperService } from "#src/app/core/entity/entity-mapper/entity-mapper.service";
import { Entity } from "#src/app/core/entity/model/entity";
import { FormDialogService } from "#src/app/core/form-dialog/form-dialog.service";
import { Logging } from "#src/app/core/logging/logging.service";
import { EntityAbility } from "#src/app/core/permissions/ability/entity-ability";
import { SessionSubject } from "#src/app/core/session/auth/session-info";
import { resourceWithRetention } from "#src/app/utils/resourceWithRetention";
import { environment } from "../../../../../environments/environment";

/**
 * Lists the records with changes that the server refused (see {@link RefusedRecordsStore})
 * and lets the user look at them or pass their details on to the user support.
 *
 * There is no action to discard a change: for a refused update,
 * deleting the record would also ask the server to delete its version.
 */
@Component({
  selector: "app-refused-records-dialog",
  templateUrl: "./refused-records-dialog.component.html",
  styleUrl: "./refused-records-dialog.component.scss",
  imports: [
    MatDialogModule,
    MatButtonModule,
    DialogCloseComponent,
    EntityBlockComponent,
    RecordIdDisplayComponent,
  ],
})
export class RefusedRecordsDialogComponent {
  private readonly refusedRecords = inject(RefusedRecordsStore);
  private readonly entityMapper = inject(EntityMapperService);
  private readonly dbResolver = inject(DatabaseResolverService);
  private readonly ability = inject(EntityAbility);
  private readonly formDialog = inject(FormDialogService);
  private readonly sessionInfo = inject(SessionSubject);
  private readonly clipboard = inject(Clipboard);
  private readonly alertService = inject(AlertService);

  readonly recordIds = this.refusedRecords.ids;

  /** The records the user may also look at: rules can deny reading a record as well as changing it. */
  readonly readableRecords = resourceWithRetention({
    params: () => this.recordIds(),
    loader: async ({ params: ids }) => {
      const records = await loadLinkedRecords(this.entityMapper, ids);
      return new Map(
        records
          .filter((entity) => this.ability.can("read", entity))
          .map((entity) => [entity.getId(), entity]),
      );
    },
    defaultValue: new Map<string, Entity>(),
  });

  open(entity: Entity) {
    this.formDialog.openView(entity);
  }

  async copyDetails() {
    const details = await this.collectDetails();

    let copied = false;
    try {
      copied = this.clipboard.copy(JSON.stringify(details, null, 2));
    } catch (err) {
      // a browser can also refuse by throwing an error
      Logging.debug("Could not copy the details of refused records", err);
    }

    if (copied) {
      this.alertService.addInfo(
        $localize`Details copied. They contain all data of the records, so please only send them to your user support.`,
      );
    } else {
      this.alertService.addWarning(
        $localize`The details could not be copied. Please try again.`,
      );
    }
  }

  /**
   * The records as stored on this device,
   * with what is needed to compare them to the permission rules.
   */
  private async collectDetails() {
    const db = this.dbResolver.getDatabase();
    const records = await Promise.all(
      this.recordIds().map((id) =>
        db.get(id).catch((err) => ({ _id: id, error: err?.message })),
      ),
    );
    const { id, entityId, roles } = this.sessionInfo.value ?? {};

    return {
      user: { id, entityId, roles },
      appVersion: environment.appVersion,
      timestamp: new Date().toISOString(),
      records,
    };
  }
}
