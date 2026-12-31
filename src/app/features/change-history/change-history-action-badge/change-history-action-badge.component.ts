import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from "@angular/core";
import { MatTooltipModule } from "@angular/material/tooltip";
import { FaDynamicIconComponent } from "../../../core/common-components/fa-dynamic-icon/fa-dynamic-icon.component";
import {
  BASELINE_NOTE,
  ChangeOperation,
  FILE_ACTION_LABELS,
  FileAction,
  OPERATION_LABELS,
} from "../change-history.types";
import { fileActionOf } from "../change-history-normalize";
import { AuditRecord } from "../model/audit-record";
import { ViewDirective } from "../../../core/entity/default-datatype/view.directive";
import { DynamicComponent } from "../../../core/config/dynamic-components/dynamic-component.decorator";

/** Display metadata for the badge of one action. */
interface OperationMeta {
  /** FontAwesome (solid) icon name, resolved via app-fa-dynamic-icon */
  icon: string;
  label: string;
  /** badge background color */
  background: string;
  /** badge text/icon color */
  color: string;
  /** optional hover tooltip explaining the action */
  tooltip?: string;
}

/**
 * Display metadata per operation. The labels are past tense while the keys are
 * the backend's own operation names, so the wording stays a label rather than a
 * second vocabulary the rest of the feature has to map back and forth.
 *
 * Orange is reserved for app chrome, so even `imported` would use an
 * orange-tint background with deep-orange text — never the brand primary fill.
 */
const OPERATION_META: Record<ChangeOperation | FileAction, OperationMeta> = {
  baseline: {
    icon: "clock-rotate-left",
    label: OPERATION_LABELS.baseline,
    background: "#ECEFF1",
    color: "#4a525c",
    tooltip: BASELINE_NOTE,
  },
  create: {
    icon: "circle-plus",
    label: OPERATION_LABELS.create,
    background: "#E6F4EA",
    color: "#1E6C33",
  },
  update: {
    icon: "pen-to-square",
    label: OPERATION_LABELS.update,
    background: "#CCEFFF",
    color: "#1565C0",
  },
  delete: {
    icon: "trash",
    label: OPERATION_LABELS.delete,
    background: "#FBE2DE",
    color: "#B23A2C",
  },
  fileUploaded: {
    icon: "file-arrow-up",
    label: FILE_ACTION_LABELS.fileUploaded,
    background: "#CCEFFF",
    color: "#1565C0",
  },
  fileReplaced: {
    icon: "file-pen",
    label: FILE_ACTION_LABELS.fileReplaced,
    background: "#CCEFFF",
    color: "#1565C0",
  },
  fileRemoved: {
    icon: "file-circle-xmark",
    label: FILE_ACTION_LABELS.fileRemoved,
    background: "#CCEFFF",
    color: "#1565C0",
  },
};

/**
 * A small colored pill showing the icon + label of a change action
 * (Created / Updated / Deleted / Baseline / ...).
 */
@DynamicComponent("ChangeHistoryActionBadge")
@Component({
  selector: "app-change-history-action-badge",
  standalone: true,
  imports: [FaDynamicIconComponent, MatTooltipModule],
  template: `<span
    class="badge"
    [style.background-color]="meta().background"
    [style.color]="meta().color"
    [matTooltip]="meta().tooltip ?? ''"
  >
    <app-fa-dynamic-icon [icon]="meta().icon"></app-fa-dynamic-icon>
    <span class="label">{{ meta().label }}</span>
  </span>`,
  styles: [
    `
      .badge {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 2px 8px;
        border-radius: 12px;
        font-size: 12px;
        font-weight: 600;
        white-space: nowrap;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChangeHistoryActionBadgeComponent extends ViewDirective<ChangeOperation> {
  /**
   * The operation to display, for the callers that have one to hand.
   * As a table column it comes through `value` instead.
   */
  readonly operation = input<ChangeOperation | FileAction>();

  /** the audit record of a table row */
  override entity = input<AuditRecord>();

  /** display metadata, falling back to `update` for any unknown operation */
  readonly meta = computed(() => {
    const record = this.entity();
    const action =
      this.operation() ?? (record && fileActionOf(record)) ?? this.value();
    return OPERATION_META[action] ?? OPERATION_META.update;
  });
}
