import {
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  linkedSignal,
} from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { FormControl } from "@angular/forms";
import { MatButtonModule } from "@angular/material/button";
import { MatTooltipModule } from "@angular/material/tooltip";
import { DynamicComponent } from "#src/app/core/config/dynamic-components/dynamic-component.decorator";
import { FaDynamicIconComponent } from "#src/app/core/common-components/fa-dynamic-icon/fa-dynamic-icon.component";
import { JsonEditorService } from "#src/app/core/admin/json-editor/json-editor.service";
import { AdditionalConfigComponent } from "../additional-config";

/**
 * Edits the `additional` config of a field as raw JSON,
 * for datatypes whose options have no specific UI yet.
 * The datatype's `additionalConfigDescription` explains them, with an example.
 */
@DynamicComponent("JsonAdditionalConfig")
@Component({
  selector: "app-json-additional-config",
  imports: [MatButtonModule, MatTooltipModule, FaDynamicIconComponent],
  template: `
    <button
      mat-stroked-button
      type="button"
      class="margin-top-regular"
      [color]="value() ? 'accent' : undefined"
      [disabled]="formControl().disabled"
      (click)="editAsJson()"
      [matTooltip]="description()"
    >
      <app-fa-dynamic-icon
        icon="code"
        class="standard-icon-with-text"
      ></app-fa-dynamic-icon>
      <span i18n>Edit Type Details (JSON)</span>
    </button>
  `,
})
export class JsonAdditionalConfigComponent implements AdditionalConfigComponent<unknown> {
  private readonly jsonEditorService = inject(JsonEditorService);
  private readonly destroyRef = inject(DestroyRef);

  readonly formControl = input.required<FormControl>();
  readonly description = input<string>();

  /** the current config, to mark the button when options are set */
  protected readonly value = linkedSignal(() => this.formControl().value);

  constructor() {
    effect((onCleanup) => {
      const sub = this.formControl().valueChanges.subscribe((value) =>
        this.value.set(value),
      );
      onCleanup(() => sub.unsubscribe());
    });
  }

  protected editAsJson() {
    this.jsonEditorService
      .openJsonEditorDialog(this.formControl().value ?? {})
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((result) => {
        if (result === null || result === undefined) {
          // cancelled
          return;
        }
        const isEmptyObject =
          typeof result === "object" &&
          !Array.isArray(result) &&
          Object.keys(result).length === 0;
        this.formControl().setValue(isEmptyObject ? null : result);
      });
  }
}
