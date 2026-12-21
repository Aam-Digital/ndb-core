import {
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  OnInit,
  signal,
} from "@angular/core";
import { FormControl } from "@angular/forms";
import { MatButtonModule } from "@angular/material/button";
import { MatDialog } from "@angular/material/dialog";
import { MatTooltipModule } from "@angular/material/tooltip";
import { lastValueFrom } from "rxjs";
import { DynamicComponent } from "#src/app/core/config/dynamic-components/dynamic-component.decorator";
import { AdditionalConfigComponent } from "#src/app/core/admin/admin-entity-details/admin-entity-field/configure-field-additional/additional-config";
import { FaDynamicIconComponent } from "#src/app/core/common-components/fa-dynamic-icon/fa-dynamic-icon.component";
import { EntitySchemaField } from "#src/app/core/entity/schema/entity-schema-field";
import { resolveLocaleText } from "#src/app/core/language/active-locale";
import { SchemaEmbedDatatypeAdditional } from "../schema-embed.datatype";
import {
  SchemaEmbedColumnsDialogComponent,
  SchemaEmbedColumnsDialogData,
  SchemaEmbedColumnsDialogResult,
} from "../schema-embed-columns-dialog/schema-embed-columns-dialog.component";

/**
 * Settings of a "schema-embed-array" field: the columns of its table of entries,
 * held in the field's `additional`.
 *
 * They are edited in {@link SchemaEmbedColumnsDialogComponent}, the same popup that the
 * section displaying the entries opens.
 */
@DynamicComponent("SchemaEmbedArrayAdditionalConfig")
@Component({
  selector: "app-schema-embed-array-additional-config",
  imports: [MatButtonModule, MatTooltipModule, FaDynamicIconComponent],
  templateUrl: "./schema-embed-array-additional-config.component.html",
  styleUrl: "./schema-embed-array-additional-config.component.scss",
})
export class SchemaEmbedArrayAdditionalConfigComponent
  implements AdditionalConfigComponent<SchemaEmbedDatatypeAdditional>, OnInit
{
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);

  readonly formControl =
    input.required<FormControl<SchemaEmbedDatatypeAdditional | null>>();

  /** the field that is edited, for the title of the popup */
  readonly field = input<EntitySchemaField>();

  /** the configured columns, as a signal so that the summary follows what the popup applies */
  private readonly columns = signal<SchemaEmbedDatatypeAdditional | null>(null);

  /** the labels of the configured columns, in display order */
  protected readonly columnLabels = computed(() =>
    Object.entries(this.columns() ?? {}).map(
      ([id, column]) => resolveLocaleText(column?.label) ?? id,
    ),
  );

  ngOnInit() {
    this.columns.set(this.formControl().value);
  }

  protected async openColumnsDialog() {
    const data: SchemaEmbedColumnsDialogData = {
      columns: this.columns(),
      fieldLabel: resolveLocaleText(this.field()?.label),
      readonly: this.formControl().disabled,
    };
    const result: SchemaEmbedColumnsDialogResult | undefined =
      await lastValueFrom(
        this.dialog
          .open(SchemaEmbedColumnsDialogComponent, {
            data,
            width: "600px",
            maxWidth: "95vw",
          })
          .afterClosed(),
      );

    // only applying the changes closes the popup with them; cancelling closes without a result
    if (!result || this.destroyRef.destroyed) {
      return;
    }
    this.columns.set(result.columns);
    this.formControl().setValue(result.columns);
  }
}
