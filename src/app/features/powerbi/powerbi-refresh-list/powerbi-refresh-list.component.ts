import {
  Component,
  computed,
  DestroyRef,
  inject,
  NgZone,
  resource,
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
import { UserAdminService } from "#src/app/core/user/user-admin-service/user-admin.service";
import {
  PowerBiDashboard,
  PowerBiRefreshState,
  PowerBiService,
  isRunning,
  logPowerBiError,
  powerBiErrorMessage,
} from "../powerbi.service";
import { PowerBiSettingsDialogComponent } from "../powerbi-settings-dialog/powerbi-settings-dialog.component";

/** a dashboard with the state of its latest update */
interface DashboardRow {
  dashboard: PowerBiDashboard;
  state?: PowerBiRefreshState;
  /** why the state could not be read */
  error?: string;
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
  private readonly destroyRef = inject(DestroyRef);
  private readonly ngZone = inject(NgZone);

  /** `undefined` while it is still being checked */
  readonly isAvailable = this.powerBiService.isAvailable;

  /** only account managers may see and change the credentials */
  readonly canEditSettings = inject(UserAdminService).canManageAccounts();

  /** the dashboards, loaded once the backend is known to offer them */
  readonly rows = resource({
    params: () => (this.isAvailable() ? {} : undefined),
    loader: async () => {
      this.pollTimers.forEach(clearTimeout);
      let rows: DashboardRow[];
      try {
        const dashboards = await this.powerBiService.getDashboards();
        rows = await Promise.all(dashboards.map((d) => this.loadRow(d)));
      } catch (err) {
        logPowerBiError("Could not load the Power BI dashboards", err);
        throw err;
      }
      rows.forEach((row) =>
        this.pollWhileRunning(row.dashboard.key, row.state),
      );
      return rows;
    },
  });
  readonly loadingError = computed(() =>
    this.rows.error() ? powerBiErrorMessage(this.rows.error()) : undefined,
  );

  readonly displayedColumns = ["name", "state", "actions"];

  private readonly pollTimers = new Map<
    string,
    ReturnType<typeof setTimeout>
  >();

  constructor() {
    this.destroyRef.onDestroy(() => this.pollTimers.forEach(clearTimeout));
  }

  private async loadRow(dashboard: PowerBiDashboard): Promise<DashboardRow> {
    return {
      dashboard,
      canUpdate: this.powerBiService.canUpdate(dashboard),
      ...(await this.readState(dashboard.key)),
    };
  }

  /** The latest state of the dashboard, or why it could not be read. */
  private async readState(
    key: string,
  ): Promise<Pick<DashboardRow, "state" | "error">> {
    try {
      return {
        state: await this.powerBiService.getRefreshState(key),
        error: undefined,
      };
    } catch (err) {
      logPowerBiError("Could not read the Power BI update status", err);
      return { error: powerBiErrorMessage(err) };
    }
  }

  private updateRow(key: string, change: Partial<DashboardRow>) {
    this.rows.update((rows) =>
      rows?.map((row) =>
        row.dashboard.key === key ? { ...row, ...change } : row,
      ),
    );
  }

  async startRefresh(row: DashboardRow) {
    const key = row.dashboard.key;
    // shown as running right away, which also disables the button until the request is answered
    this.updateRow(key, {
      state: { status: "RUNNING", startTime: new Date().toISOString() },
      error: undefined,
    });
    let state: PowerBiRefreshState | undefined;
    try {
      state = await this.powerBiService.startRefresh(key);
      this.updateRow(key, { state });
      if (!isRunning(state)) {
        // the answer to starting has no count of the recent updates
        state = await this.refreshState(key);
      }
    } catch (err) {
      logPowerBiError("Could not start a Power BI update", err);
      this.alertService.addDanger(powerBiErrorMessage(err));
      this.updateRow(key, { state: row.state, error: row.error });
      // e.g. "already running": show what Power BI is doing now
      state = await this.refreshState(key);
    }
    this.pollWhileRunning(key, state);
  }

  /** @returns the state that was read, `undefined` if it could not be */
  private async refreshState(
    key: string,
  ): Promise<PowerBiRefreshState | undefined> {
    const read = await this.readState(key);
    this.updateRow(key, read);
    return read.state;
  }

  /** Read the state again every few seconds as long as the update is running. */
  private pollWhileRunning(key: string, state?: PowerBiRefreshState) {
    clearTimeout(this.pollTimers.get(key));
    if (this.destroyRef.destroyed || !isRunning(state)) {
      return;
    }
    // outside the Angular zone, so that the waiting timer does not keep the app "unstable" (e.g. for e2e tests)
    this.ngZone.runOutsideAngular(() =>
      this.pollTimers.set(
        key,
        setTimeout(async () => {
          this.pollWhileRunning(key, await this.refreshState(key));
        }, POLL_INTERVAL_MS),
      ),
    );
  }

  async openSettings() {
    const dialogRef = this.dialog.open(PowerBiSettingsDialogComponent, {
      width: "700px",
    });
    if (await firstValueFrom(dialogRef.afterClosed())) {
      this.rows.reload();
    }
  }
}
