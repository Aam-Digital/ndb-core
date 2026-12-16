import { Component } from "@angular/core";
import { HintBoxComponent } from "../../../common-components/hint-box/hint-box.component";

/**
 * Warning that a list of roles may be incomplete,
 * to show where {@link LoadedRoles.authServerUnavailable} is true.
 */
@Component({
  selector: "app-roles-incomplete-hint",
  imports: [HintBoxComponent],
  template: `
    <app-hint-box type="warning" i18n>
      Could not load the roles from the user account server. Roles that have no
      permissions defined yet may be missing from this list.
    </app-hint-box>
  `,
})
export class RolesIncompleteHintComponent {}
