import { Component, inject, signal } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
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
import { MatExpansionModule } from "@angular/material/expansion";
import { MatProgressBarModule } from "@angular/material/progress-bar";
import { FaDynamicIconComponent } from "#src/app/core/common-components/fa-dynamic-icon/fa-dynamic-icon.component";
import { logRequestError } from "#src/app/utils/request-error";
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
  return new FormGroup({
    key: new FormControl(dashboard?.key ?? "", {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.pattern(POWERBI_DASHBOARD_KEY_PATTERN),
        uniqueKey,
      ],
    }),
    name: new FormControl(dashboard?.name ?? "", {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.pattern(/\S/),
        Validators.maxLength(POWERBI_MAX_NAME_LENGTH),
      ],
    }),
    workspaceId: new FormControl(dashboard?.workspaceId ?? "", {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(POWERBI_ID_PATTERN)],
    }),
    datasetId: new FormControl(dashboard?.datasetId ?? "", {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(POWERBI_ID_PATTERN)],
    }),
  });
}

type DashboardGroup = ReturnType<typeof createDashboardGroup>;

/**
 * The keys have to be unique (the backend rejects duplicates): the later one of two equal keys is invalid.
 * It depends on its siblings, so the component validates all keys again whenever the dashboards change.
 */
function uniqueKey(control: AbstractControl): ValidationErrors | null {
  const groups =
    (control.parent?.parent as FormArray<DashboardGroup> | null)?.controls ??
    [];
  const keys = groups.map((group) => group.controls.key.value);
  const index = groups.findIndex((group) => group.controls.key === control);
  return index >= 0 && keys.indexOf(keys[index]) !== index
    ? { duplicate: true }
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
    MatExpansionModule,
    ReactiveFormsModule,
    FaDynamicIconComponent,
    DialogCloseComponent,
  ],
  templateUrl: "./powerbi-settings-dialog.component.html",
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
    clientSecret: new FormControl("", {
      nonNullable: true,
      // blank keeps the stored secret, so only a non-empty but blank value is a mistake
      validators: [Validators.pattern(/\S/)],
    }),
    dashboards: new FormArray<DashboardGroup>([]),
  });

  readonly loading = signal(true);
  /** the form stays hidden after a failed load: saving it would replace the stored settings with an empty form */
  readonly loadFailed = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | undefined>(undefined);
  readonly secretConfigured = signal(false);
  /** the dashboard the user just added, shown expanded */
  readonly added = signal<DashboardGroup | undefined>(undefined);
  readonly newDashboardLabel = $localize`New dashboard`;

  constructor() {
    this.form.controls.dashboards.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() =>
        this.form.controls.dashboards.controls.forEach((group) =>
          group.controls.key.updateValueAndValidity({ emitEvent: false }),
        ),
      );
    void this.load();
  }

  async load() {
    this.loading.set(true);
    this.loadFailed.set(false);
    this.error.set(undefined);
    this.form.controls.dashboards.clear();
    try {
      const settings = await this.powerBiService.getSettings();
      this.form.patchValue({
        tenantId: settings.tenantId ?? "",
        clientId: settings.clientId ?? "",
      });
      settings.dashboards.forEach((d) =>
        this.form.controls.dashboards.push(createDashboardGroup(d)),
      );
      this.secretConfigured.set(settings.clientSecretConfigured);
      // the secret is only required until one is stored
      if (!settings.clientSecretConfigured) {
        this.form.controls.clientSecret.addValidators(Validators.required);
        this.form.controls.clientSecret.updateValueAndValidity();
      }
    } catch (err) {
      logRequestError("Could not load the Power BI settings", err);
      this.error.set(powerBiErrorMessage(err));
      this.loadFailed.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  addDashboard(dashboard?: PowerBiDashboardSettings) {
    const group = createDashboardGroup(dashboard);
    this.form.controls.dashboards.push(group);
    this.added.set(group);
  }

  removeDashboard(index: number) {
    this.form.controls.dashboards.removeAt(index);
  }

  get canSave(): boolean {
    return this.form.valid && !this.saving() && !this.loadFailed();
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
        clientSecret: clientSecret.trim() || undefined,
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
