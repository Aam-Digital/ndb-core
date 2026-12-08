import { Component, computed, inject, input } from "@angular/core";
import { RouterLink } from "@angular/router";
import { MatTooltip } from "@angular/material/tooltip";
import { EntityConstructor } from "#src/app/core/entity/model/entity";
import { EntityRegistry } from "#src/app/core/entity/database-entity.decorator";
import { EntityFieldLabelComponent } from "#src/app/core/entity/entity-field-label/entity-field-label.component";
import { FaDynamicIconComponent } from "#src/app/core/common-components/fa-dynamic-icon/fa-dynamic-icon.component";
import { EntityTypeLabelPipe } from "#src/app/core/common-components/entity-type-label/entity-type-label.pipe";
import { getRulesWithSource } from "../inherited-field-rules";

/**
 * Read-only list of the inheritance and automation rules that pass on the value of a field to other records,
 * shown in the Admin UI of that (source) field. The rules themselves are configured at their target field.
 */
@Component({
  selector: "app-rules-using-field",
  imports: [
    RouterLink,
    MatTooltip,
    EntityFieldLabelComponent,
    FaDynamicIconComponent,
    EntityTypeLabelPipe,
  ],
  templateUrl: "./rules-using-field.component.html",
  styleUrl: "./rules-using-field.component.scss",
})
export class RulesUsingFieldComponent {
  private readonly entityRegistry = inject(EntityRegistry);

  entityType = input.required<EntityConstructor>();
  fieldId = input<string>();

  rules = computed(() => {
    const fieldId = this.fieldId();
    return fieldId
      ? getRulesWithSource(this.entityRegistry, this.entityType(), fieldId)
      : [];
  });
}
