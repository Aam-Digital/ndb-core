import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  PendingTasks,
  signal,
  untracked,
} from "@angular/core";
import { FormControl, ValidatorFn, Validators } from "@angular/forms";
import { DynamicComponentDirective } from "#src/app/core/config/dynamic-components/dynamic-component.directive";
import { DynamicComponentConfig } from "#src/app/core/config/dynamic-components/dynamic-component-config.interface";
import { ComponentRegistry } from "#src/app/dynamic-components";
import { EntitySchemaService } from "#src/app/core/entity/schema/entity-schema.service";
import { EntitySchemaField } from "#src/app/core/entity/schema/entity-schema-field";
import { AdditionalConfigInputs } from "./additional-config";

/** blocks saving a field whose settings are not editable (yet), so that none are lost */
const settingsNotReady: ValidatorFn = () => ({ settingsNotReady: true });

/**
 * The settings of a field that are specific to its datatype, held in the field's `additional` config.
 *
 * The datatype names the component that edits them (`DefaultDatatype.additionalConfigComponent`),
 * so that the shape of `additional` stays known only to the datatype and its own module.
 * Nothing is shown for a datatype that names no component.
 */
@Component({
  selector: "app-configure-field-additional",
  imports: [DynamicComponentDirective],
  template: `
    @if (configComponent(); as config) {
      <ng-template [appDynamicComponent]="config"></ng-template>
    }
  `,
  // the settings stretch like the other fields of the form group around them,
  // whose styles do not reach into this component's own view
  styles: `
    :host {
      display: block;
    }
  `,
})
export class ConfigureFieldAdditionalComponent {
  private readonly schemaService = inject(EntitySchemaService);
  private readonly components = inject(ComponentRegistry);
  private readonly destroyRef = inject(DestroyRef);
  private readonly pendingTasks = inject(PendingTasks);

  /**
   * the `additional` config of the field, as the datatype's component writes it.
   * Not named `formControl`, which would apply Angular's own directive of that name here.
   */
  readonly control = input.required<FormControl>();

  /** the data type currently selected for the field, which decides the component shown */
  readonly dataType = input<string>();

  /** the field that is edited, as currently selected in the editor */
  readonly field = input<EntitySchemaField>();

  /** the datatype currently selected for the field */
  private readonly datatype = computed(() =>
    this.schemaService.getDatatypeOrDefault(this.dataType()),
  );

  /** created once per change of the inputs, as a new object recreates the component */
  protected readonly configComponent = computed<
    DynamicComponentConfig | undefined
  >(() => {
    const datatype = this.datatype();
    if (!datatype?.additionalConfigComponent) {
      return undefined;
    }

    const inputs: AdditionalConfigInputs = {
      formControl: this.control(),
      description: datatype.additionalConfigDescription,
      field: this.field(),
    };
    return { component: datatype.additionalConfigComponent, config: inputs };
  });

  /** whether the settings component of the selected datatype is displayed already */
  private readonly settingsLoaded = signal(true);

  /** the datatype whose settings are in the control, to notice when another one is selected */
  private settingsOf: string | undefined;
  private hasSettings = false;

  constructor() {
    this.resetSettingsOfPreviousDatatype();
    this.awaitSettingsComponent();
    this.blockSavingUnsetSettings();
  }

  /**
   * The settings of the previous datatype do not apply to the newly selected one, so they are
   * dropped here, where they are also written - the dialog around this does not touch them.
   * Not when the editor opens, where the field brings the settings it already has.
   */
  private resetSettingsOfPreviousDatatype() {
    effect(() => {
      const dataType = this.dataType();
      untracked(() => {
        if (this.hasSettings && dataType !== this.settingsOf) {
          this.control().reset(null);
        }
        this.settingsOf = dataType;
        this.hasSettings = true;
      });
    });
  }

  /**
   * The settings component is loaded from the registry asynchronously, and the one of the
   * previous datatype is still displayed until it is there. This waits for it, to not treat
   * what that outgoing component holds as the settings of the new datatype.
   *
   * The load is a pending task, as Angular does not track a dynamic import itself,
   * so that `whenStable()` (which tests rely on) includes it.
   */
  private awaitSettingsComponent() {
    effect(() => {
      const name = this.configComponent()?.component;
      this.settingsLoaded.set(!name);
      if (name) {
        untracked(() =>
          this.pendingTasks.run(() => this.loadSettingsComponent(name)),
        );
      }
    });
  }

  private async loadSettingsComponent(name: string) {
    try {
      await this.components.get(name)();
    } catch {
      // the settings cannot be edited at all, so the field keeps blocking (the directive logs it)
      return;
    }
    if (
      this.destroyRef.destroyed ||
      this.configComponent()?.component !== name
    ) {
      return;
    }
    this.settingsLoaded.set(true);
  }

  /**
   * Some datatypes are unusable without their `additional` (see
   * {@link DefaultDatatype.additionalConfigRequired}). Both that and waiting for the settings
   * component are enforced here rather than in the component itself, which is loaded
   * asynchronously: the field could otherwise be saved in the moment before it appears,
   * with the settings of the previous datatype or without any at all.
   */
  private blockSavingUnsetSettings() {
    effect(() => {
      const control = this.control();
      const required = !!this.datatype()?.additionalConfigRequired;

      toggleValidator(control, Validators.required, required);
      toggleValidator(
        control,
        settingsNotReady,
        required && !this.settingsLoaded(),
      );
      control.updateValueAndValidity({ emitEvent: false });
    });
  }
}

function toggleValidator(
  control: FormControl,
  validator: ValidatorFn,
  active: boolean,
) {
  if (active) {
    control.addValidators(validator);
  } else {
    control.removeValidators(validator);
  }
}
