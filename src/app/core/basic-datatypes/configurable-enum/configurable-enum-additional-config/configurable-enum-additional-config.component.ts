import {
  Component,
  DestroyRef,
  inject,
  input,
  OnInit,
  signal,
} from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { FormControl, ReactiveFormsModule } from "@angular/forms";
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
import { EnumAdditional, enumIdOf } from "../configurable-enum.types";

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
        [formControl]="optionsSet"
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

  styles: `
    :host {
      display: block;
    }

    mat-form-field {
      width: 100%;
      max-width: 864px;
    }
  `,
})
export class ConfigurableEnumAdditionalConfigComponent
  implements AdditionalConfigComponent<EnumAdditional>, OnInit
{
  private readonly enumService = inject(ConfigurableEnumService);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);

  readonly formControl = input.required<FormControl<EnumAdditional | null>>();

  /** the field that is edited, to suggest an options set named after its label */
  readonly field = input<EntitySchemaField>();

  /** the existing options sets to choose from, and a new one if the user creates it */
  readonly options = signal<SimpleDropdownValue[]>([]);

  /** the options set, the one setting edited here */
  readonly optionsSet = new FormControl<string | null>(null);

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

    this.optionsSet.setValue(enumIdOf(this.formControl().value) ?? null, {
      emitEvent: false,
    });

    this.suggestOptionsSetFromLabel();
    this.syncDisabledState();

    this.optionsSet.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.writeAdditional());
  }

  /**
   * A field switched to this type has no options set yet, so one named after the field
   * is suggested immediately rather than leaving the (required) setting empty.
   */
  private suggestOptionsSetFromLabel() {
    // resolve first: `generateIdFromLabel` returns undefined for a per-language map
    const label = resolveLocaleText(this.field()?.label);
    if (this.optionsSet.value || !label) {
      return;
    }

    const suggested = newOptionsSet(label);
    this.options.update((options) => [...options, suggested]);
    // the suggestion is not an edit by the user, so it goes straight through
    this.optionsSet.setValue(suggested.value, { emitEvent: false });
    this.formControl().setValue(suggested.value);
  }

  /** the options set is editable exactly when `additional` as a whole is */
  private syncDisabledState() {
    const apply = () => {
      const disabled = this.formControl().disabled;
      if (disabled && !this.optionsSet.disabled) {
        this.optionsSet.disable({ emitEvent: false });
      } else if (!disabled && this.optionsSet.disabled) {
        this.optionsSet.enable({ emitEvent: false });
      }
    };

    apply();
    this.formControl()
      .statusChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(apply);
  }

  /**
   * Only the options set is edited here, so anything else configured on the field
   * is kept, in the format it is configured in. Without an options set the field is
   * not configured at all, so `additional` stays empty (the setting is required).
   */
  private writeAdditional() {
    const enumId = this.optionsSet.value;
    const configured = this.formControl().value;

    let value: EnumAdditional | null;
    if (!enumId) {
      value = null;
    } else if (configured && typeof configured !== "string") {
      value = { ...configured, enumId };
    } else {
      value = enumId;
    }

    this.formControl().setValue(value);
    this.formControl().markAsDirty();
  }

  protected openOptionsEditor(event: Event) {
    event.stopPropagation(); // do not open the autocomplete dropdown when clicking the settings icon

    // if the user makes changes, the dialog component itself is saving the new entity to the database already
    const enumId = enumIdOf(this.formControl().value);
    const enumEntity =
      this.enumService.getEnum(enumId) ?? new ConfigurableEnum(enumId);

    this.dialog.open(ConfigureEnumPopupComponent, {
      data: enumEntity,
      disableClose: true,
    });
  }
}

function newOptionsSet(label: string): SimpleDropdownValue {
  return { value: generateIdFromLabel(label), label };
}
