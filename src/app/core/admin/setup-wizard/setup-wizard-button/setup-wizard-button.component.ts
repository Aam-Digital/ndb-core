import {
  Component,
  OnInit,
  inject,
  ChangeDetectionStrategy,
} from "@angular/core";
import { Router } from "@angular/router";
import { EntityMapperService } from "../../../entity/entity-mapper/entity-mapper.service";
import { Config } from "../../../config/config";
import {
  CONFIG_SETUP_WIZARD_ID,
  SetupWizardConfig,
} from "../setup-wizard-config";
import { UntilDestroy, untilDestroyed } from "@ngneat/until-destroy";
import { filter } from "rxjs/operators";
import { Logging } from "../../../logging/logging.service";
import { environment } from "../../../../../environments/environment";
import { IconButtonComponent } from "#src/app/core/common-components/icon-button/icon-button.component";
import { EntityAbility } from "#src/app/core/permissions/ability/entity-ability";
import { AblePipe } from "#src/app/core/permissions/permission-pipe/able.pipe";

/**
 * @deprecated Will be replaced by AssistantDialog panel
 */
@UntilDestroy()
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-setup-wizard-button",
  imports: [IconButtonComponent, AblePipe],
  templateUrl: "./setup-wizard-button.component.html",
  styleUrls: ["./setup-wizard-button.component.scss"],
})
export class SetupWizardButtonComponent implements OnInit {
  private entityMapper = inject(EntityMapperService);
  private router = inject(Router);
  private readonly ability = inject(EntityAbility);

  showSetupWizard: boolean;

  ngOnInit() {
    this.entityMapper
      .load(Config, CONFIG_SETUP_WIZARD_ID)
      .then(async (r: Config<SetupWizardConfig>) => {
        this.updateStatus(r.data);
        if (
          !r.data.finished &&
          r.data.openOnStart &&
          (await this.mayEditWizard())
        ) {
          this.navigateToWizard();
        }
      })
      .catch((e) => Logging.debug("No Setup Wizard Config found"));

    this.entityMapper
      .receiveUpdates<Config<SetupWizardConfig>>(Config)
      .pipe(
        untilDestroyed(this),
        filter(({ entity }) => entity.getId() === CONFIG_SETUP_WIZARD_ID),
      )
      .subscribe((update) => this.updateStatus(update.entity.data));
  }

  private updateStatus(config: SetupWizardConfig | undefined) {
    // a deleted config is emitted without any data
    this.showSetupWizard =
      !!config && !config.finished && !environment.demo_mode;
    // demo_mode is showing the wizard in the assistant dialog
  }

  /**
   * Only users who may save the Config can complete the wizard,
   * so it is not opened automatically for anyone else.
   */
  private async mayEditWizard(): Promise<boolean> {
    if (!this.ability.initialized) {
      await new Promise((resolve) => this.ability.on("updated", resolve));
    }
    return this.ability.can("update", Config);
  }

  navigateToWizard() {
    this.router.navigate(["/admin/setup-wizard"]);
  }
}
