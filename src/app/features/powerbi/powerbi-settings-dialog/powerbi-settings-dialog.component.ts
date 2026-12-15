import { Component, inject, signal } from "@angular/core";
import {
  AbstractControl,
  FormArray,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from "@angular/forms";
import { MatDialogModule, MatDialogRef } from "@angular/material/dialog";
import { MatButtonModule } from "@angular/material/button";
import { MatInputModule } from "@angular/material/input";
import { MatTooltipModule } from "@angular/material/tooltip";
import { MatProgressBarModule } from "@angular/material/progress-bar";
import { FaDynamicIconComponent } from "#src/app/core/common-components/fa-dynamic-icon/fa-dynamic-icon.component";
import { logRequestError } from "#src/app/utils/log-request-error";
import { DialogCloseComponent } from "#src/app/core/common-components/dialog-close/dialog-close.component";
import {
  POWERBI_DASHBOARD_KEY_PATTERN,
  POWERBI_ID_PATTERN,
  POWERBI_MAX_DASHBOARDS,
  POWERBI_MAX_NAME_LENGTH,
  PowerBiDashboardSettings,
  PowerBiService,
  powerBiErrorMessage,
} from "../powerbi.service";

function createDashboardGroup(dashboard?: PowerBiDashboardSettings) {
  const required = [Validators.required];
  return new FormGroup({
    key: new FormControl(dashboard?.key ?? "", {
      nonNullable: true,
      validators: [
        ...required,
        Validators.pattern(POWERBI_DASHBOARD_KEY_PATTERN),
      ],
    }),
    name: new FormControl(dashboard?.name ?? "", {
      nonNullable: true,
      validators: [
        ...required,
        Validators.pattern(/\S/),
        Validators.maxLength(POWERBI_MAX_NAME_LENGTH),
      ],
    }),
    workspaceId: new FormControl(dashboard?.workspaceId ?? "", {
      nonNullable: true,
      validators: [...required, Validators.pattern(POWERBI_ID_PATTERN)],
    }),
    datasetId: new FormControl(dashboard?.datasetId ?? "", {
      nonNullable: true,
      validators: [...required, Validators.pattern(POWERBI_ID_PATTERN)],
    }),
  });
}

type DashboardGroup = ReturnType<typeof createDashboardGroup>;

/** The keys have to be unique (the backend rejects duplicates). */
function isDuplicateKey(groups: DashboardGroup[], index: number): boolean {
  const keys = groups.map((group) => group.controls.key.value);
  return keys.indexOf(keys[index]) !== index;
}

function uniqueKeys(array: AbstractControl): ValidationErrors | null {
  const groups = (array as FormArray<DashboardGroup>).controls;
  return groups.some((_, i) => isDuplicateKey(groups, i))
    ? { duplicateKey: true }
    : null;
}

/**
 * Set up the connection to Power BI (the app registration the backend signs in with)
 * and the dashboards (Power BI datasets) users can update.
 * Closes with `true` if the settings were saved.
 */
@Component({
  selector: "app-powerbi-settings-dialog",
  imports: [
    MatDialogModule,
    MatButtonModule,
    MatInputModule,
    MatProgressBarModule,
    MatTooltipModule,
    ReactiveFormsModule,
    FaDynamicIconComponent,
    DialogCloseComponent,
  ],
  templateUrl: "./powerbi-settings-dialog.component.html",
  styleUrl: "./powerbi-settings-dialog.component.scss",
})
export class PowerBiSettingsDialogComponent {
  private readonly powerBiService = inject(PowerBiService);
  private readonly dialogRef =
    inject<MatDialogRef<PowerBiSettingsDialogComponent, boolean>>(MatDialogRef);

  readonly MAX_NAME_LENGTH = POWERBI_MAX_NAME_LENGTH;
  readonly MAX_DASHBOARDS = POWERBI_MAX_DASHBOARDS;

  readonly form = new FormGroup({
    tenantId: new FormControl("", {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(POWERBI_ID_PATTERN)],
    }),
    clientId: new FormControl("", {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(POWERBI_ID_PATTERN)],
    }),
    clientSecret: new FormControl("", { nonNullable: true }),
    dashboards: new FormArray<DashboardGroup>([], uniqueKeys),
  });

  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal<string | undefined>(undefined);
  readonly secretConfigured = signal(false);

  constructor() {
    void this.load();
  }

  private async load() {
    try {
      const settings = await this.powerBiService.getSettings();
      this.form.patchValue({
        tenantId: settings.tenantId ?? "",
        clientId: settings.clientId ?? "",
      });
      settings.dashboards.forEach((d) => this.addDashboard(d));
      this.secretConfigured.set(settings.clientSecretConfigured);
      // the secret is only required until one is stored
      if (!settings.clientSecretConfigured) {
        this.form.controls.clientSecret.addValidators(Validators.required);
        this.form.controls.clientSecret.updateValueAndValidity();
      }
    } catch (err) {
      logRequestError("Could not load the Power BI settings", err);
      this.error.set(powerBiErrorMessage(err));
    } finally {
      this.loading.set(false);
    }
  }

  addDashboard(dashboard?: PowerBiDashboardSettings) {
    this.form.controls.dashboards.push(createDashboardGroup(dashboard));
  }

  removeDashboard(index: number) {
    this.form.controls.dashboards.removeAt(index);
  }

  hasDuplicateKey(index: number): boolean {
    return isDuplicateKey(this.form.controls.dashboards.controls, index);
  }

  get canSave(): boolean {
    return this.form.valid && !this.saving();
  }

  async save() {
    if (!this.canSave) {
      return;
    }
    this.saving.set(true);
    this.error.set(undefined);

    const { tenantId, clientId, clientSecret, dashboards } =
      this.form.getRawValue();
    try {
      await this.powerBiService.saveSettings({
        tenantId: tenantId.trim(),
        clientId: clientId.trim(),
        clientSecret: clientSecret || undefined,
        dashboards: dashboards.map((d) => ({
          ...d,
          name: d.name.trim(),
        })),
      });
      this.dialogRef.close(true);
    } catch (err) {
      logRequestError("Could not save the Power BI settings", err);
      this.error.set(powerBiErrorMessage(err));
    } finally {
      this.saving.set(false);
    }
  }
}
