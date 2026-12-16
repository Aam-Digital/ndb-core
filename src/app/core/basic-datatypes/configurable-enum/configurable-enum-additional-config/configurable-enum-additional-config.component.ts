import {
  Component,
  DestroyRef,
  inject,
  input,
  OnInit,
  signal,
} from "@angular/core";
import { FormControl, ReactiveFormsModule, Validators } from "@angular/forms";
import { MatButtonModule } from "@angular/material/button";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatTooltipModule } from "@angular/material/tooltip";
import { MatDialog } from "@angular/material/dialog";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { DynamicComponent } from "#src/app/core/config/dynamic-components/dynamic-component.decorator";
import { AdditionalConfigComponent } from "#src/app/core/admin/admin-entity-details/admin-entity-field/configure-field-additional/additional-config";
import { BasicAutocompleteComponent } from "#src/app/core/common-components/basic-autocomplete/basic-autocomplete.component";
import { SimpleDropdownValue } from "#src/app/core/common-components/basic-autocomplete/simple-dropdown-value.interface";
import { EntitySchemaField } from "#src/app/core/entity/schema/entity-schema-field";
import { Entity } from "#src/app/core/entity/model/entity";
import { resolveLocaleText } from "#src/app/core/language/active-locale";
import { generateIdFromLabel } from "#src/app/utils/generate-id-from-label/generate-id-from-label";
import { ConfigurableEnumService } from "../configurable-enum.service";
import { ConfigurableEnum } from "../configurable-enum";
import { ConfigureEnumPopupComponent } from "../configure-enum-popup/configure-enum-popup.component";

/**
 * Settings of a "configurable-enum" field: which set of dropdown options it offers,
 * held in the field's `additional` as the id of that set.
 *
 * A set can be shared between fields or created here for this field alone,
 * and the options in it can be edited right away.
 */
@DynamicComponent("ConfigurableEnumAdditionalConfig")
@Component({
  selector: "app-configurable-enum-additional-config",
  imports: [
    ReactiveFormsModule,
    MatFormFieldModule,
    MatButtonModule,
    MatTooltipModule,
    FontAwesomeModule,
    BasicAutocompleteComponent,
  ],
  template: `
    <mat-form-field>
      <mat-label>
        <span i18n> Type Details (dropdown options set)</span>
        <fa-icon
          icon="question-circle"
          matTooltip="Select an existing set of options to share between multiple fields or create a new, independent list of dropdown options."
          i18n-matTooltip
        ></fa-icon>
      </mat-label>
      <app-basic-autocomplete
        [formControl]="formControl()"
        [options]="options()"
        [optionToString]="optionToLabel"
        [valueMapper]="optionToValue"
        [createOption]="createOption"
      ></app-basic-autocomplete>
      <button mat-icon-button matSuffix (click)="openOptionsEditor($event)">
        <fa-icon icon="wrench"></fa-icon>
      </button>
    </mat-form-field>
  `,
})
export class ConfigurableEnumAdditionalConfigComponent
  implements AdditionalConfigComponent<string>, OnInit
{
  private readonly enumService = inject(ConfigurableEnumService);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);

  readonly formControl = input.required<FormControl<string | null>>();

  /** the field that is edited, to suggest an options set named after its label */
  readonly field = input<EntitySchemaField>();

  /** the existing options sets to choose from, and a new one if the user creates it */
  readonly options = signal<SimpleDropdownValue[]>([]);

  protected readonly optionToLabel = (v: SimpleDropdownValue) => v?.label;
  protected readonly optionToValue = (v: SimpleDropdownValue) => v?.value;

  readonly createOption = async (text: string) => newOptionsSet(text);

  ngOnInit() {
    this.options.set(
      this.enumService.listEnums().map((id) => ({
        // TODO: add human-readable label to configurable-enum entities
        label: Entity.extractEntityIdFromId(id),
        value: Entity.extractEntityIdFromId(id),
      })),
    );

    // a field of this type is only usable with a set of options
    this.formControl().addValidators(Validators.required);
    this.destroyRef.onDestroy(() =>
      this.formControl().removeValidators(Validators.required),
    );

    this.suggestOptionsSetFromLabel();
  }

  /**
   * A field switched to this type has no options set yet, so one named after the field
   * is suggested immediately rather than leaving the (required) setting empty.
   */
  private suggestOptionsSetFromLabel() {
    // resolve first: `generateIdFromLabel` returns undefined for a per-language map
    const label = resolveLocaleText(this.field()?.label);
    if (this.formControl().value || !label) {
      return;
    }

    const suggested = newOptionsSet(label);
    this.options.update((options) => [...options, suggested]);
    this.formControl().setValue(suggested.value);
  }

  protected openOptionsEditor(event: Event) {
    event.stopPropagation(); // do not open the autocomplete dropdown when clicking the settings icon

    // if the user makes changes, the dialog component itself is saving the new entity to the database already
    const enumEntity =
      this.enumService.getEnum(this.formControl().value) ??
      new ConfigurableEnum(this.formControl().value);

    this.dialog.open(ConfigureEnumPopupComponent, {
      data: enumEntity,
      disableClose: true,
    });
  }
}

function newOptionsSet(label: string): SimpleDropdownValue {
  return { value: generateIdFromLabel(label), label };
}
