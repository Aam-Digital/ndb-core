import { Component } from "@angular/core";
import { DynamicComponent } from "../../config/dynamic-components/dynamic-component.decorator";
import { CustomDatePipe } from "../../basic-datatypes/date/custom-date.pipe";
import { EntityBlockComponent } from "../../basic-datatypes/entity/entity-block/entity-block.component";
import { TemplateTooltipDirective } from "../../common-components/template-tooltip/template-tooltip.directive";
import { ViewDirective } from "../default-datatype/view.directive";
import { UpdateMetadata } from "../model/update-metadata";

/**
 * Displays when a record was created or last updated, with the user who did it as tooltip.
 */
@DynamicComponent("DisplayUpdateMetadata")
@Component({
  selector: "app-display-update-metadata",
  template: `
    <bdi [appTemplateTooltip]="user" [tooltipDisabled]="!value()?.by">{{
      value()?.at | customDate: "short"
    }}</bdi>
    <ng-template #user>
      <app-entity-block [entityId]="value()?.by"></app-entity-block>
    </ng-template>
  `,
  imports: [CustomDatePipe, EntityBlockComponent, TemplateTooltipDirective],
})
export class DisplayUpdateMetadataComponent extends ViewDirective<UpdateMetadata> {}
