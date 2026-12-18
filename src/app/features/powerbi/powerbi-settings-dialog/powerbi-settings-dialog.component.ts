import { Component, computed, inject, OnInit, signal } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import {
  FormArray,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from "@angular/forms";
import { MatDialogModule, MatDialogRef } from "@angular/material/dialog";
import { MatButtonModule } from "@angular/material/button";
import { MatInputModule } from "@angular/material/input";
import { MatExpansionModule } from "@angular/material/expansion";
import { MatProgressBarModule } from "@angular/material/progress-bar";
import { FaDynamicIconComponent } from "#src/app/core/common-components/fa-dynamic-icon/fa-dynamic-icon.component";
import { DialogCloseComponent } from "#src/app/core/common-components/dialog-close/dialog-close.component";
import {
  PowerBiService,
  logPowerBiError,
  powerBiErrorMessage,
} from "../powerbi.service";
import {
  DashboardGroup,
  POWERBI_MAX_DASHBOARDS,
  POWERBI_MAX_NAME_LENGTH,
  createDashboardGroup,
  idControl,
} from "./powerbi-settings-form";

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
export class PowerBiSettingsDialogComponent implements OnInit {
  private readonly powerBiService = inject(PowerBiService);
  private readonly dialogRef =
    inject<MatDialogRef<PowerBiSettingsDialogComponent, boolean>>(MatDialogRef);

  readonly MAX_NAME_LENGTH = POWERBI_MAX_NAME_LENGTH;
  readonly MAX_DASHBOARDS = POWERBI_MAX_DASHBOARDS;

  readonly form = new FormGroup({
    tenantId: idControl(),
    clientId: idControl(),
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

  /** updated after every change of the form, once all its validators (also the ones of other rows) have run */
  private readonly formValid = signal(false);
  readonly canSave = computed(
    () => this.formValid() && !this.saving() && !this.loadFailed(),
  );

  constructor() {
    this.form.statusChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.formValid.set(this.form.valid));
    this.form.controls.dashboards.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() =>
        this.form.controls.dashboards.controls.forEach((group) =>
          group.controls.key.updateValueAndValidity({ emitEvent: false }),
        ),
      );
  }

  ngOnInit() {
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
      logPowerBiError("Could not load the Power BI settings", err);
      this.error.set(powerBiErrorMessage(err));
      this.loadFailed.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  addDashboard() {
    const group = createDashboardGroup();
    this.form.controls.dashboards.push(group);
    this.added.set(group);
  }

  removeDashboard(index: number) {
    this.form.controls.dashboards.removeAt(index);
  }

  async save() {
    if (!this.canSave()) {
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
      logPowerBiError("Could not save the Power BI settings", err);
      this.error.set(powerBiErrorMessage(err));
    } finally {
      this.saving.set(false);
    }
  }
}
