import { Component, computed, DestroyRef, inject, input } from "@angular/core";
import { takeUntilDestroyed, toSignal } from "@angular/core/rxjs-interop";
import { MatDialog } from "@angular/material/dialog";
import { MatTooltipModule } from "@angular/material/tooltip";
import { AdminEntityService } from "#src/app/core/admin/admin-entity.service";
import {
  AdminEntityFieldComponent,
  AdminEntityFieldData,
} from "#src/app/core/admin/admin-entity-details/admin-entity-field/admin-entity-field.component";
import { IconButtonComponent } from "#src/app/core/common-components/icon-button/icon-button.component";
import {
  SchemaEmbedColumnsDialogComponent,
  SchemaEmbedColumnsDialogData,
  SchemaEmbedColumnsDialogResult,
} from "#src/app/core/basic-datatypes/schema-embed/schema-embed-columns-dialog/schema-embed-columns-dialog.component";
import type { EmbeddedArrayDataConfig } from "#src/app/core/entity-details/embedded-array-data/embedded-array-data.component";
import { EntityConstructor } from "#src/app/core/entity/model/entity";
import { EntitySchemaField } from "#src/app/core/entity/schema/entity-schema-field";
import { EntitySchemaService } from "#src/app/core/entity/schema/entity-schema.service";
import { getSchemaEmbedDatatype } from "#src/app/core/entity/schema/embedded-schema-field.util";
import { resolveLocaleText } from "#src/app/core/language/active-locale";
import { EntityConfigService } from "#src/app/core/entity/entity-config.service";
import { SchemaEmbedDatatypeAdditional } from "#src/app/core/basic-datatypes/schema-embed/schema-embed.datatype";

/**
 * Admin UI to configure an "EmbeddedArrayData" section of a details view,
 * which displays the entries of a `schema-embed-array` field as a table.
 *
 * For now, this only offers to edit the field's schema and the columns of its entries.
 */
@Component({
  selector: "app-admin-embedded-array-data",
  imports: [IconButtonComponent, MatTooltipModule],
  template: `
    @if (field(); as field) {
      @if (field.columnsConfigurable) {
        <app-icon-button
          icon="table-columns"
          (buttonClick)="openColumnsConfig()"
          matTooltip="Define what users fill in for each entry of this table."
          i18n-matTooltip
        >
          <span i18n>Configure columns</span>
        </app-icon-button>
      }

      <app-icon-button
        icon="edit"
        (buttonClick)="openFieldConfig()"
        matTooltip="Edit the settings of the field displayed in this section."
        i18n-matTooltip
        i18n
      >
        Configure field "{{ field.label }}"
      </app-icon-button>

      @if (config()?.columns?.length) {
        <p class="hint-text" i18n>
          This section shows its own selection of columns, so a column added
          here is not displayed in it automatically.
        </p>
      }
    } @else {
      <p class="hint-text" i18n>
        The field "{{ config()?.property }}" displayed in this section does not
        exist.
      </p>
    }
  `,
})
export class AdminEmbeddedArrayDataComponent {
  private readonly dialog = inject(MatDialog);
  private readonly adminEntityService = inject(AdminEntityService);
  private readonly schemaService = inject(EntitySchemaService);
  private readonly entityConfigService = inject(EntityConfigService);
  private readonly destroyRef = inject(DestroyRef);
  // every (void) event must count as a change, so that it recomputes the dependent signals
  private readonly schemaUpdated = toSignal(
    this.adminEntityService.entitySchemaUpdated,
    { equal: () => false },
  );

  /** config of the section */
  config = input.required<EmbeddedArrayDataConfig>();

  /** the entity type whose details view holds this section */
  entityType = input.required<EntityConstructor>();

  /** the field displayed by this section, if it exists in the entity type's schema */
  field = computed<
    { id: string; label: string; columnsConfigurable: boolean } | undefined
  >(() => {
    this.schemaUpdated(); // the label can change through the "configure field" dialog
    const id = this.config()?.property;
    const schemaField = id ? this.entityType().schema.get(id) : undefined;
    if (!schemaField) {
      return undefined;
    }
    return {
      id,
      label: resolveLocaleText(schemaField.label) || id,
      columnsConfigurable: this.hasOnlyConfiguredColumns(schemaField),
    };
  });

  /** The columns with the texts of all languages, which the runtime schema does not hold. */
  private rawColumns(
    fieldId: string,
    schemaField: EntitySchemaField,
  ): SchemaEmbedDatatypeAdditional | null {
    return this.entityConfigService.getRawFieldAdditional(
      this.entityType(),
      fieldId,
      schemaField.additional ?? null,
    );
  }

  /** Whether all columns are in `additional`, which a datatype with an `embeddedType` only overrides there. */
  private hasOnlyConfiguredColumns(schemaField: EntitySchemaField): boolean {
    const datatype = getSchemaEmbedDatatype(this.schemaService, schemaField);
    return !!datatype && !datatype.embeddedType;
  }

  /**
   * Open the same popup as the field editor to define the columns of the entries,
   * and store them in the field's `additional`.
   */
  openColumnsConfig(): void {
    const field = this.field();
    if (!field) {
      return;
    }
    const schemaField = this.entityType().schema.get(field.id);

    this.dialog
      .open(SchemaEmbedColumnsDialogComponent, {
        width: "600px",
        maxWidth: "95vw",
        data: {
          columns: this.rawColumns(field.id, schemaField),
          fieldLabel: field.label,
        } as SchemaEmbedColumnsDialogData,
      })
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((result: SchemaEmbedColumnsDialogResult | undefined) => {
        // only applying the changes closes the popup with them
        if (!result) {
          return;
        }
        this.adminEntityService.updateSchemaField(this.entityType(), field.id, {
          ...schemaField,
          id: field.id,
          additional: result.columns,
        });
      });
  }

  /**
   * Open the dialog to edit the schema of the field displayed by this section
   * and update the entity type's schema with the result
   * (saved together with the entity's config).
   */
  openFieldConfig(): void {
    const field = this.field();
    if (!field) {
      return;
    }

    const dialogRef = this.dialog.open(AdminEntityFieldComponent, {
      width: "99%",
      maxHeight: "90vh",
      data: {
        entitySchemaField: {
          ...this.entityType().schema.get(field.id),
          id: field.id,
        },
        entityType: this.entityType(),
        overwriteLocally: false,
      } as AdminEntityFieldData,
    });

    dialogRef
      .afterClosed()
      .subscribe((updatedField: EntitySchemaField | undefined) => {
        if (!updatedField || typeof updatedField !== "object") {
          return;
        }
        this.adminEntityService.updateSchemaField(
          this.entityType(),
          updatedField.id,
          updatedField,
        );
      });
  }
}
