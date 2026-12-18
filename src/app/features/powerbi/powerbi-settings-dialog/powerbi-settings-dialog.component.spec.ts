import { createDashboardGroup } from "./powerbi-settings-form";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { MatDialogRef } from "@angular/material/dialog";
import { HttpErrorResponse } from "@angular/common/http";
import type { Mock } from "vitest";
import { MockedTestingModule } from "#src/app/utils/mocked-testing.module";
import { PowerBiSettingsDialogComponent } from "./powerbi-settings-dialog.component";
import {
  PowerBiDashboardSettings,
  PowerBiService,
  PowerBiSettings,
} from "../powerbi.service";

describe("PowerBiSettingsDialogComponent", () => {
  let component: PowerBiSettingsDialogComponent;
  let fixture: ComponentFixture<PowerBiSettingsDialogComponent>;
  let powerBiService: { getSettings: Mock; saveSettings: Mock };
  let close: Mock;

  const dashboard: PowerBiDashboardSettings = {
    key: "results",
    name: "Programme results",
    workspaceId: "workspace-1",
    datasetId: "dataset-1",
  };

  async function render(settings: Partial<PowerBiSettings> = {}) {
    powerBiService = {
      getSettings: vi.fn().mockResolvedValue({
        tenantId: "tenant-1",
        clientId: "client-1",
        clientSecretConfigured: true,
        dashboards: [dashboard],
        ...settings,
      }),
      saveSettings: vi.fn().mockResolvedValue({}),
    };
    close = vi.fn();

    await TestBed.configureTestingModule({
      imports: [
        PowerBiSettingsDialogComponent,
        MockedTestingModule.withState(),
      ],
      providers: [
        { provide: PowerBiService, useValue: powerBiService },
        { provide: MatDialogRef, useValue: { close } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PowerBiSettingsDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  }

  it("keeps the stored secret if no new one is entered", async () => {
    await render();
    expect(component.canSave()).toBe(true);

    await component.save();

    expect(powerBiService.saveSettings).toHaveBeenCalledWith({
      tenantId: "tenant-1",
      clientId: "client-1",
      clientSecret: undefined,
      dashboards: [dashboard],
    });
    expect(close).toHaveBeenCalledWith(true);
  });

  it("requires a secret until one is stored", async () => {
    await render({ clientSecretConfigured: false });
    expect(component.canSave()).toBe(false);

    component.form.controls.clientSecret.setValue("new-secret");

    expect(component.canSave()).toBe(true);
  });

  it("does not save two dashboards with the same key", async () => {
    await render();

    component.form.controls.dashboards.push(
      createDashboardGroup({ ...dashboard, name: "Copy" }),
    );

    const keyControls = component.form.controls.dashboards.controls.map(
      (group) => group.controls.key,
    );
    expect(keyControls[1].hasError("duplicate")).toBe(true);
    expect(component.canSave()).toBe(false);

    keyControls[1].setValue("other");

    expect(keyControls[1].hasError("duplicate")).toBe(false);
    expect(component.canSave()).toBe(true);
  });

  it("does not accept a secret that is only spaces", async () => {
    await render({ clientSecretConfigured: false });

    component.form.controls.clientSecret.setValue("   ");

    expect(component.canSave()).toBe(false);
  });

  it.each(["Bad Key", "-leading-dash", "UPPER", ""])(
    "does not accept %j as the key of a dashboard",
    async (key) => {
      await render();

      component.form.controls.dashboards.at(0).controls.key.setValue(key);

      expect(component.canSave()).toBe(false);
    },
  );

  it("stays open and shows the reason if saving fails", async () => {
    await render();
    powerBiService.saveSettings.mockRejectedValue(
      new HttpErrorResponse({
        status: 400,
        error: { errorMessage: "tenantId must not be blank" },
      }),
    );

    await component.save();

    expect(close).not.toHaveBeenCalled();
    expect(component.error()).toContain("tenantId must not be blank");
    expect(component.saving()).toBe(false);
  });

  it("cannot be saved after the settings failed to load, until loading is tried again", async () => {
    await render();
    powerBiService.getSettings.mockRejectedValueOnce(
      new HttpErrorResponse({ status: 502 }),
    );

    await component.load();
    component.form.patchValue({
      tenantId: "11111111-1111-1111-1111-111111111111",
      clientId: "22222222-2222-2222-2222-222222222222",
      clientSecret: "typed-in",
    });

    expect(component.loadFailed()).toBe(true);
    expect(component.canSave()).toBe(false);

    await component.load();

    expect(component.loadFailed()).toBe(false);
    expect(component.form.controls.dashboards.length).toBe(1);
  });
});
