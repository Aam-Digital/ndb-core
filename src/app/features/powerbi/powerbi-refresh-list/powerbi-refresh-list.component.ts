import {
  Component,
  DestroyRef,
  effect,
  inject,
  NgZone,
  signal,
  untracked,
} from "@angular/core";
import { MatDialog } from "@angular/material/dialog";
import { firstValueFrom } from "rxjs";
import { MatButtonModule } from "@angular/material/button";
import { MatTableModule } from "@angular/material/table";
import { MatProgressBarModule } from "@angular/material/progress-bar";
import { FaDynamicIconComponent } from "#src/app/core/common-components/fa-dynamic-icon/fa-dynamic-icon.component";
import { ViewTitleComponent } from "#src/app/core/common-components/view-title/view-title.component";
import { HintBoxComponent } from "#src/app/core/common-components/hint-box/hint-box.component";
import { HorizontalScrollComponent } from "#src/app/core/common-components/horizontal-scroll/horizontal-scroll.component";
import { AlertService } from "#src/app/core/alerts/alert.service";
import { CustomDatePipe } from "#src/app/core/basic-datatypes/date/custom-date.pipe";
import { SessionSubject } from "#src/app/core/session/auth/session-info";
import { ADMIN_APP_ROLE } from "#src/app/core/permissions/permission-types";
import { UserAdminService } from "#src/app/core/user/user-admin-service/user-admin.service";
import { EntityAbility } from "#src/app/core/permissions/ability/entity-ability";
import { PowerBiRefresh } from "../powerbi-refresh";
import {
  logPowerBiRequestError,
  PowerBiDashboard,
  PowerBiRefreshState,
  PowerBiService,
  powerBiErrorMessage,
} from "../powerbi.service";
import { PowerBiSettingsDialogComponent } from "../powerbi-settings-dialog/powerbi-settings-dialog.component";

/** a dashboard with the state of its latest update */
interface DashboardRow {
  dashboard: PowerBiDashboard;
  state?: PowerBiRefreshState;
  /** why the state could not be read */
  error?: string;
  /** the user started an update and the request is not answered yet */
  starting: boolean;
  /** whether the user may start an update */
  canUpdate: boolean;
}

/** how often the state of a running update is read again */
const POLL_INTERVAL_MS = 10_000;

/**
 * Admin page to update the data of the Power BI dashboards and see when it was last updated.
 * Account managers can also set up the connection to Power BI and the list of dashboards.
 */
@Component({
  selector: "app-powerbi-refresh-list",
  imports: [
    ViewTitleComponent,
    HorizontalScrollComponent,
    HintBoxComponent,
    MatTableModule,
    MatButtonModule,
    MatProgressBarModule,
    FaDynamicIconComponent,
    CustomDatePipe,
  ],
  templateUrl: "./powerbi-refresh-list.component.html",
  styleUrl: "./powerbi-refresh-list.component.scss",
})
export class PowerBiRefreshListComponent {
  private readonly powerBiService = inject(PowerBiService);
  private readonly dialog = inject(MatDialog);
  private readonly alertService = inject(AlertService);
  private readonly ability = inject(EntityAbility);
  private readonly destroyRef = inject(DestroyRef);
  private readonly ngZone = inject(NgZone);

  readonly isCheckingAvailability = this.powerBiService.isCheckingAvailability;
  readonly isAvailable = this.powerBiService.isAvailable;

  private readonly userRoles = inject(SessionSubject).value?.roles ?? [];
  /** only account managers may see and change the credentials */
  readonly canEditSettings = [
    ADMIN_APP_ROLE,
    UserAdminService.ACCOUNT_MANAGER_ROLE,
  ].every((role) => this.userRoles.includes(role));

  readonly rows = signal<DashboardRow[] | undefined>(undefined);
  readonly loadingError = signal<string | undefined>(undefined);

  readonly displayedColumns = ["name", "state", "actions"];

  private readonly pollTimers = new Map<
    string,
    ReturnType<typeof setTimeout>
  >();

  constructor() {
    this.destroyRef.onDestroy(() => this.pollTimers.forEach(clearTimeout));
    effect(() => {
      if (this.isAvailable()) {
        untracked(() => void this.load());
      }
    });
  }

  private async load() {
    this.loadingError.set(undefined);
    try {
      const dashboards = await this.powerBiService.getDashboards();
      const rows = await Promise.all(dashboards.map((d) => this.loadRow(d)));
      if (this.destroyRef.destroyed) {
        return;
      }
      this.rows.set(rows);
      rows.forEach((row) => this.pollWhileRunning(row.dashboard.key));
    } catch (err) {
      logPowerBiRequestError("Could not load the Power BI dashboards", err);
      this.loadingError.set(powerBiErrorMessage(err));
    }
  }

  private async loadRow(dashboard: PowerBiDashboard): Promise<DashboardRow> {
    const row: DashboardRow = {
      dashboard,
      starting: false,
      canUpdate: this.ability.can("update", this.permissionRecord(dashboard)),
    };
    try {
      row.state = await this.powerBiService.getRefreshState(dashboard.key);
    } catch (err) {
      logPowerBiRequestError("Could not read the Power BI update status", err);
      row.error = powerBiErrorMessage(err);
    }
    return row;
  }

  private permissionRecord(dashboard: PowerBiDashboard): PowerBiRefresh {
    return new PowerBiRefresh(dashboard.key);
  }

  private updateRow(key: string, change: Partial<DashboardRow>) {
    this.rows.update((rows) =>
      rows?.map((row) =>
        row.dashboard.key === key ? { ...row, ...change } : row,
      ),
    );
  }

  private rowOf(key: string): DashboardRow | undefined {
    return this.rows()?.find((row) => row.dashboard.key === key);
  }

  async startRefresh(row: DashboardRow) {
    const key = row.dashboard.key;
    this.updateRow(key, { starting: true, error: undefined });
    try {
      const state = await this.powerBiService.startRefresh(key);
      this.updateRow(key, { state });
    } catch (err) {
      logPowerBiRequestError("Could not start a Power BI update", err);
      this.alertService.addDanger(powerBiErrorMessage(err));
      // e.g. "already running": show what Power BI is doing now
      await this.refreshState(key);
    } finally {
      this.updateRow(key, { starting: false });
    }
    this.pollWhileRunning(key);
  }

  private async refreshState(key: string) {
    try {
      this.updateRow(key, {
        state: await this.powerBiService.getRefreshState(key),
      });
    } catch (err) {
      logPowerBiRequestError("Could not read the Power BI update status", err);
    }
  }

  /** Read the state again every few seconds as long as the update is running. */
  private pollWhileRunning(key: string) {
    clearTimeout(this.pollTimers.get(key));
    if (
      this.destroyRef.destroyed ||
      this.rowOf(key)?.state?.status !== "RUNNING"
    ) {
      return;
    }
    // outside the Angular zone, so that the waiting timer does not keep the app "unstable" (e.g. for e2e tests)
    this.ngZone.runOutsideAngular(() =>
      this.pollTimers.set(
        key,
        setTimeout(async () => {
          await this.refreshState(key);
          this.pollWhileRunning(key);
        }, POLL_INTERVAL_MS),
      ),
    );
  }

  async openSettings() {
    const dialogRef = this.dialog.open(PowerBiSettingsDialogComponent, {
      width: "700px",
    });
    if (await firstValueFrom(dialogRef.afterClosed())) {
      this.pollTimers.forEach(clearTimeout);
      this.rows.set(undefined);
      await this.load();
    }
  }
}
