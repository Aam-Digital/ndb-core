import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  LOCALE_ID,
} from "@angular/core";
import { EntityFieldViewComponent } from "../../../core/entity/entity-field-view/entity-field-view.component";
import { EntityFieldLabelComponent } from "../../../core/entity/entity-field-label/entity-field-label.component";
import { FaDynamicIconComponent } from "../../../core/common-components/fa-dynamic-icon/fa-dynamic-icon.component";
import { EntitySchemaService } from "../../../core/entity/schema/entity-schema.service";
import { Entity, EntityConstructor } from "../../../core/entity/model/entity";
import { ChangeEvent, FileDetails } from "../change-history.types";
import { isEmptyValue } from "#src/app/utils/is-empty-value";

interface DiffRow {
  field: string;
  /** transient entity holding only the "before" value, hydrated via the schema */
  oldEntity?: Entity;
  /** transient entity holding only the "after" value, hydrated via the schema */
  newEntity?: Entity;
  /** the details of a changed file, shown instead of the entities' values */
  oldFile?: string;
  newFile?: string;
  hasFrom: boolean;
  hasTo: boolean;
}

/**
 * Renders the field-level before -> after diff of a single {@link ChangeEvent}.
 *
 * Values are raw database-format (enum ids, ISO date strings, entity-ref ids).
 * To render them through the correct datatype view (and avoid `[object Object]`
 * / raw ISO strings) each side is loaded into a transient entity via
 * {@link EntitySchemaService.loadDataIntoEntity}, then displayed with
 * `app-entity-field-view` — the same mechanism the merge/compare UI uses.
 */
@Component({
  selector: "app-record-diff",
  standalone: true,
  imports: [
    EntityFieldViewComponent,
    EntityFieldLabelComponent,
    FaDynamicIconComponent,
  ],
  templateUrl: "./record-diff.component.html",
  styleUrls: ["./record-diff.component.scss"],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RecordDiffComponent {
  readonly event = input.required<ChangeEvent>();
  readonly entityType = input.required<EntityConstructor>();

  private readonly schemaService = inject(EntitySchemaService);
  private readonly locale = inject(LOCALE_ID);

  /** a deleted record has no before/after pairs — show a structural message */
  readonly isStructural = computed(() => this.event().operation === "delete");

  readonly rows = computed<DiffRow[]>(() => {
    if (this.event().fileAction) {
      return this.fileRows();
    }
    const ctor = this.entityType();
    return this.event().changes.map((change) => ({
      field: change.field,
      oldEntity: this.schemaService.loadDataIntoEntity(
        new ctor(),
        this.seed(change.field, change.from),
      ),
      newEntity: this.schemaService.loadDataIntoEntity(
        new ctor(),
        this.seed(change.field, change.to),
      ),
      hasFrom: !isEmptyValue(change.from),
      hasTo: !isEmptyValue(change.to),
    }));
  });

  private fileRows(): DiffRow[] {
    return this.event().changes.map(({ field, from, to }) => ({
      field,
      oldFile: this.describeFile(from as FileDetails),
      newFile: this.describeFile(to as FileDetails),
      hasFrom: !!from,
      hasTo: !!to,
    }));
  }

  private describeFile(file: FileDetails | undefined): string {
    const size =
      file?.length === undefined ? undefined : this.formatSize(file.length);
    return (
      [file?.content_type, size].filter(Boolean).join(", ") ||
      $localize`:Change history file with unchanged type and size:same type and size`
    );
  }

  private formatSize(bytes: number): string {
    const units = ["byte", "kilobyte", "megabyte", "gigabyte"];
    let unit = 0;
    while (bytes >= 1000 && unit < units.length - 1) {
      bytes /= 1000;
      unit++;
    }
    return new Intl.NumberFormat(this.locale, {
      style: "unit",
      unit: units[unit],
      maximumFractionDigits: 1,
    }).format(bytes);
  }

  private seed(field: string, value: any): object {
    return isEmptyValue(value) ? {} : { [field]: value };
  }
}
