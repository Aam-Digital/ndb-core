import { Component, computed, inject, signal } from "@angular/core";
import {
  CdkDrag,
  CdkDragDrop,
  CdkDropList,
  moveItemInArray,
} from "@angular/cdk/drag-drop";
import { MatButtonModule } from "@angular/material/button";
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogModule,
  MatDialogRef,
} from "@angular/material/dialog";
import { MatTooltipModule } from "@angular/material/tooltip";
import { lastValueFrom } from "rxjs";
import {
  AdminEntityFieldComponent,
  AdminEntityFieldData,
} from "#src/app/core/admin/admin-entity-details/admin-entity-field/admin-entity-field.component";
import { ConfirmationDialogService } from "#src/app/core/common-components/confirmation-dialog/confirmation-dialog.service";
import { YesNoButtons } from "#src/app/core/common-components/confirmation-dialog/confirmation-dialog/confirmation-dialog.component";
import { DialogCloseComponent } from "#src/app/core/common-components/dialog-close/dialog-close.component";
import { FaDynamicIconComponent } from "#src/app/core/common-components/fa-dynamic-icon/fa-dynamic-icon.component";
import { createEmbeddedEntityType } from "#src/app/core/entity/model/embedded-entity";
import { DefaultDatatype } from "#src/app/core/entity/default-datatype/default.datatype";
import { EntitySchema } from "#src/app/core/entity/schema/entity-schema";
import { EntitySchemaField } from "#src/app/core/entity/schema/entity-schema-field";
import { EntitySchemaService } from "#src/app/core/entity/schema/entity-schema.service";
import { resolveLocaleText } from "#src/app/core/language/active-locale";
import { SchemaEmbedDatatypeAdditional } from "../schema-embed.datatype";

/** Data to open the {@link SchemaEmbedColumnsDialogComponent} with. */
export interface SchemaEmbedColumnsDialogData {
  /** the inner fields as the embedded field holds them in its `additional` */
  columns: SchemaEmbedDatatypeAdditional | null;
  /** label of the embedded field, for the dialog title */
  fieldLabel?: string;
  /** whether the columns can only be viewed, not changed */
  readonly?: boolean;
}

/** What the dialog closes with when applying; wrapped, as "Cancel" closes with the empty string of `mat-dialog-close`. */
export interface SchemaEmbedColumnsDialogResult {
  /** never empty: a table without columns cannot be applied */
  columns: SchemaEmbedDatatypeAdditional;
}

/** one inner field, as a row of the list */
interface InnerField {
  id: string;
  schema: EntitySchemaField;
}

/**
 * Popup to define the columns of an embedded table, stored in the field's `additional`.
 * Opened from the field editor and from the section displaying the entries.
 * A column is edited in the normal field editor, with the other columns as the schema around it.
 */
@Component({
  selector: "app-schema-embed-columns-dialog",
  imports: [
    CdkDrag,
    CdkDropList,
    MatButtonModule,
    MatDialogModule,
    MatTooltipModule,
    DialogCloseComponent,
    FaDynamicIconComponent,
  ],
  templateUrl: "./schema-embed-columns-dialog.component.html",
  styleUrl: "./schema-embed-columns-dialog.component.scss",
})
export class SchemaEmbedColumnsDialogComponent {
  protected readonly data =
    inject<SchemaEmbedColumnsDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef =
    inject<
      MatDialogRef<
        SchemaEmbedColumnsDialogComponent,
        SchemaEmbedColumnsDialogResult
      >
    >(MatDialogRef);
  private readonly dialog = inject(MatDialog);
  private readonly confirmationDialog = inject(ConfirmationDialogService);
  private readonly schemaService = inject(EntitySchemaService);

  /** the columns in display order, which is the order they are stored in */
  private readonly fields = signal<InnerField[]>(
    Object.entries(this.data.columns ?? {}).map(([id, schema]) => ({
      id,
      schema,
    })),
  );

  protected readonly rows = computed(() =>
    this.fields().map((field) => ({
      ...field,
      label: resolveLocaleText(field.schema.label) ?? field.id,
      dataTypeLabel: this.dataTypeLabel(field.schema.dataType),
    })),
  );

  /** the type's name for admins, or its id for one that defines none (and is not offered in the editor) */
  private dataTypeLabel(dataType: string): string {
    const datatype = this.schemaService.getDatatypeOrDefault(dataType);
    return datatype.label === DefaultDatatype.label
      ? (datatype.dataType ?? dataType)
      : datatype.label;
  }

  protected async addField() {
    const added = await this.editInFieldDialog({});
    if (added) {
      this.fields.update((fields) => [...fields, added]);
    }
  }

  protected async editField(field: InnerField) {
    const edited = await this.editInFieldDialog({
      ...field.schema,
      id: field.id,
    });
    if (edited) {
      // the id of an existing field is readonly in the dialog, so it still identifies the row
      this.fields.update((fields) =>
        fields.map((f) => (f.id === field.id ? edited : f)),
      );
    }
  }

  protected async removeField(field: InnerField) {
    const confirmed = await this.confirmationDialog.getConfirmation(
      $localize`:Embedded table column delete title:Remove column?`,
      $localize`:Embedded table column delete body:Values that records already hold for this column are lost the next time each record is saved. This cannot be undone. Do you want to remove it?`,
      YesNoButtons,
    );
    if (confirmed) {
      this.fields.update((fields) => fields.filter((f) => f.id !== field.id));
    }
  }

  protected drop(event: CdkDragDrop<unknown>) {
    this.fields.update((fields) => {
      const reordered = [...fields];
      moveItemInArray(reordered, event.previousIndex, event.currentIndex);
      return reordered;
    });
  }

  protected apply() {
    this.dialogRef.close({
      columns: Object.fromEntries(
        this.fields().map(({ id, schema }) => [id, schema]),
      ),
    });
  }

  /** Open the normal field editor for one column and return it as it was saved there. */
  private async editInFieldDialog(
    entitySchemaField: EntitySchemaField,
  ): Promise<InnerField | undefined> {
    const data: AdminEntityFieldData = {
      // a copy, as the dialog applies the form's changes to this object directly
      entitySchemaField: { ...entitySchemaField },
      // the columns are edited like the fields of a record type, which this stands in for
      entityType: createEmbeddedEntityType(this.innerSchema()),
      overwriteLocally: false,
    };
    const result: EntitySchemaField | undefined = await lastValueFrom(
      this.dialog
        .open(AdminEntityFieldComponent, {
          data,
          width: "99%",
          maxWidth: "98vw",
        })
        .afterClosed(),
    );
    if (!result?.id) {
      return undefined;
    }

    // the id is the key the field is stored under, so it is not repeated inside
    const { id, ...schema } = result;
    return { id, schema };
  }

  /** the columns as the schema of one entry */
  private innerSchema(): EntitySchema {
    return new Map(this.fields().map(({ id, schema }) => [id, schema]));
  }
}
