import { ChangeDetectionStrategy, Component } from "@angular/core";
import { MatTooltipModule } from "@angular/material/tooltip";
import { DynamicComponent } from "../../config/dynamic-components/dynamic-component.decorator";
import { CustomDatePipe } from "../../basic-datatypes/date/custom-date.pipe";
import { ViewDirective } from "../default-datatype/view.directive";
import { UpdateMetadata } from "../model/update-metadata";

/**
 * Displays when a record was created or last updated, with the user who did it as tooltip.
 */
@DynamicComponent("DisplayUpdateMetadata")
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-display-update-metadata",
  template: `<bdi [matTooltip]="value()?.by">{{
    value()?.at | customDate: "short"
  }}</bdi>`,
  imports: [CustomDatePipe, MatTooltipModule],
})
export class DisplayUpdateMetadataComponent extends ViewDirective<UpdateMetadata> {}
