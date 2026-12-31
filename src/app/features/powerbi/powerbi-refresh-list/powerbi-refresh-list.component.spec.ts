import { ComponentFixture, TestBed } from "@angular/core/testing";
import { signal } from "@angular/core";
import { MatDialog } from "@angular/material/dialog";
import { HarnessLoader } from "@angular/cdk/testing";
import { TestbedHarnessEnvironment } from "@angular/cdk/testing/testbed";
import { MatButtonHarness } from "@angular/material/button/testing";
import { HttpErrorResponse } from "@angular/common/http";
import type { Mock } from "vitest";
import { MockedTestingModule } from "#src/app/utils/mocked-testing.module";
import { AlertService } from "#src/app/core/alerts/alert.service";
import { UserAdminService } from "#src/app/core/user/user-admin-service/user-admin.service";
import { PowerBiRefreshListComponent } from "./powerbi-refresh-list.component";
import { PowerBiRefreshState, PowerBiService } from "../powerbi.service";

describe("PowerBiRefreshListComponent", () => {
  let fixture: ComponentFixture<PowerBiRefreshListComponent>;
  let loader: HarnessLoader;
  let powerBiService: {
    isAvailable: ReturnType<typeof signal<boolean | undefined>>;
    canUpdate: Mock;
    getDashboards: Mock;
    getRefreshState: Mock;
    startRefresh: Mock;
  };
  let addDanger: Mock;

  const completed: PowerBiRefreshState = {
    status: "COMPLETED",
    startTime: "2026-12-14T10:00:00Z",
    endTime: "2026-12-14T10:00:10Z",
  };
  const running: PowerBiRefreshState = {
    status: "RUNNING",
    startTime: "2026-12-14T10:05:00Z",
  };

  async function render(options: {
    initialState: PowerBiRefreshState;
    canUpdate?: boolean;
    stateError?: HttpErrorResponse;
  }) {
    powerBiService = {
      isAvailable: signal<boolean | undefined>(true),
      canUpdate: vi.fn().mockReturnValue(options.canUpdate ?? true),
      getDashboards: vi
        .fn()
        .mockResolvedValue([{ key: "results", name: "Programme results" }]),
      getRefreshState: options.stateError
        ? vi.fn().mockRejectedValue(options.stateError)
        : vi.fn().mockResolvedValue(options.initialState),
      startRefresh: vi.fn().mockResolvedValue(running),
    };
    addDanger = vi.fn();

    await TestBed.configureTestingModule({
      imports: [PowerBiRefreshListComponent, MockedTestingModule.withState()],
      providers: [
        { provide: PowerBiService, useValue: powerBiService },
        { provide: AlertService, useValue: { addDanger } },
        {
          provide: UserAdminService,
          useValue: { canManageAccounts: () => true },
        },
        { provide: MatDialog, useValue: { open: vi.fn() } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PowerBiRefreshListComponent);
    loader = TestbedHarnessEnvironment.loader(fixture);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const updateButtons = () =>
    loader.getAllHarnesses(
      MatButtonHarness.with({ text: /Update dashboard data/ }),
    );

  afterEach(() => vi.useRealTimers());

  it("starts an update and keeps the button disabled while it is running", async () => {
    await render({ initialState: completed });
    const [button] = await updateButtons();
    expect(await button.isDisabled()).toBe(false);

    await button.click();
    await fixture.whenStable();

    expect(powerBiService.startRefresh).toHaveBeenCalledWith("results");
    expect(await (await updateButtons())[0].isDisabled()).toBe(true);
  });

  it("reads the state again when starting finished at once, as the answer has no count of recent updates", async () => {
    await render({ initialState: completed });
    powerBiService.startRefresh.mockResolvedValue(completed);
    powerBiService.getRefreshState.mockResolvedValue({
      ...completed,
      refreshesToday: 3,
      nextResetAt: "2026-12-16T03:00:00Z",
    });

    await (await updateButtons())[0].click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(powerBiService.getRefreshState).toHaveBeenCalledTimes(2);
    expect(fixture.nativeElement.textContent).toContain("3");
  });

  it("disables the button if an update is already running", async () => {
    await render({ initialState: running });

    expect(await (await updateButtons())[0].isDisabled()).toBe(true);
  });

  it("offers no button to users who may not start an update", async () => {
    await render({ initialState: completed, canUpdate: false });

    expect(await updateButtons()).toHaveLength(0);
    expect(fixture.nativeElement.textContent).toContain("Programme results");
  });

  it("reads the state again while an update is running, until it is done", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await render({ initialState: running });
    powerBiService.getRefreshState.mockResolvedValue(completed);

    await vi.advanceTimersByTimeAsync(10_000);
    fixture.detectChanges();

    expect(powerBiService.getRefreshState).toHaveBeenCalledTimes(2);
    expect(await (await updateButtons())[0].isDisabled()).toBe(false);

    await vi.advanceTimersByTimeAsync(30_000);
    expect(powerBiService.getRefreshState).toHaveBeenCalledTimes(2);
  });

  it("shows what Power BI is doing if starting is refused because an update is running", async () => {
    await render({ initialState: completed });
    powerBiService.startRefresh.mockRejectedValue(
      new HttpErrorResponse({
        status: 409,
        error: { errorCode: "REFRESH_ALREADY_RUNNING" },
      }),
    );
    powerBiService.getRefreshState.mockResolvedValue(running);

    await (await updateButtons())[0].click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(addDanger).toHaveBeenCalled();
    expect(await (await updateButtons())[0].isDisabled()).toBe(true);
  });

  it("keeps showing that the state cannot be read if starting an update fails too", async () => {
    await render({
      initialState: completed,
      stateError: new HttpErrorResponse({ status: 502 }),
    });
    powerBiService.startRefresh.mockRejectedValue(
      new HttpErrorResponse({ status: 502 }),
    );
    expect(fixture.nativeElement.textContent).toContain("Something went wrong");

    await (await updateButtons())[0].click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain("Something went wrong");
    expect(fixture.nativeElement.textContent).not.toContain("Not updated yet");
  });
});
