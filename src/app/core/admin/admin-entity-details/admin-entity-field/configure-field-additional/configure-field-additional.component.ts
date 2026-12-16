import { Component, computed, effect, inject, input } from "@angular/core";
import { FormControl, Validators } from "@angular/forms";
import { DynamicComponentDirective } from "#src/app/core/config/dynamic-components/dynamic-component.directive";
import { DynamicComponentConfig } from "#src/app/core/config/dynamic-components/dynamic-component-config.interface";
import { EntitySchemaService } from "#src/app/core/entity/schema/entity-schema.service";
import { EntitySchemaField } from "#src/app/core/entity/schema/entity-schema-field";
import { EntityConstructor } from "#src/app/core/entity/model/entity";
import { AdditionalConfigInputs } from "./additional-config";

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
})
export class ConfigureFieldAdditionalComponent {
  private readonly schemaService = inject(EntitySchemaService);

  /**
   * the `additional` config of the field, as the datatype's component writes it.
   * Not named `formControl`, which would apply Angular's own directive of that name here.
   */
  readonly control = input.required<FormControl>();

  /** the data type currently selected for the field, which decides the component shown */
  readonly dataType = input<string>();

  /** the field that is edited, as currently selected in the editor */
  readonly field = input<EntitySchemaField>();

  /** the record type the field belongs to */
  readonly entityType = input<EntityConstructor>();

  /** created once per change of the inputs, as a new object recreates the component */
  protected readonly configComponent = computed<
    DynamicComponentConfig | undefined
  >(() => {
    const datatype = this.schemaService.getDatatypeOrDefault(this.dataType());
    if (!datatype?.additionalConfigComponent) {
      return undefined;
    }

    const inputs: AdditionalConfigInputs = {
      formControl: this.control(),
      description: datatype.additionalConfigDescription,
      field: this.field(),
      entityType: this.entityType(),
    };
    return { component: datatype.additionalConfigComponent, config: inputs };
  });

  constructor() {
    this.requireConfigOfDatatypesThatNeedIt();
  }

  /**
   * Some datatypes are unusable without their `additional` (see
   * {@link DefaultDatatype.additionalConfigRequired}). That is enforced here rather than in the
   * settings component, which the registry loads asynchronously: otherwise the field could be
   * saved in the moment before that component appears, or if it fails to load at all.
   */
  private requireConfigOfDatatypesThatNeedIt() {
    effect(() => {
      const control = this.control();
      const datatype = this.schemaService.getDatatypeOrDefault(this.dataType());

      if (datatype?.additionalConfigRequired) {
        control.addValidators(Validators.required);
      } else {
        control.removeValidators(Validators.required);
      }
      control.updateValueAndValidity({ emitEvent: false });
    });
  }
}
