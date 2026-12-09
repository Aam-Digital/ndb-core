import { ComponentFixture, TestBed } from "@angular/core/testing";
import { Component, input } from "@angular/core";
import { FormControl } from "@angular/forms";
import { MAT_DIALOG_DATA, MatDialogRef } from "@angular/material/dialog";
import { MockedTestingModule } from "../../../utils/mocked-testing.module";
import { ComponentRegistry } from "../../../dynamic-components";
import {
  AdminWidgetDialogComponent,
  AdminWidgetDialogData,
} from "./admin-widget-dialog.component";
import {
  RolePermissionsService,
  LoadedRoles,
  RoleWithPermissions,
} from "../admin-role-permissions/role-permissions.service";

@Component({ selector: "app-test-widget-settings", template: "" })
class TestWidgetSettingsComponent {
  formControl = input<FormControl>();
}

describe("AdminWidgetDialogComponent", () => {
  let component: AdminWidgetDialogComponent;
  let fixture: ComponentFixture<AdminWidgetDialogComponent>;
  let data: AdminWidgetDialogData;
  let loadRoles: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    loadRoles = vi.fn().mockResolvedValue({
      roles: [
        { name: "_default", isVirtual: true },
        { name: "admin_app", isVirtual: false },
        { name: "coordinator", isVirtual: false },
      ] as RoleWithPermissions[],
      authServerUnavailable: false,
    } satisfies LoadedRoles);
    data = {
      widgetConfig: {
        component: "TestWidget",
        config: { some: "value", subtitle: { "en-US": "A", de: "B" } },
      },
      settingsComponent: "TestWidgetSettings",
      title: "TestWidget",
    };

    await TestBed.configureTestingModule({
      imports: [AdminWidgetDialogComponent, MockedTestingModule.withState()],
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: { close: vi.fn() } },
        { provide: RolePermissionsService, useValue: { loadRoles } },
      ],
    }).compileComponents();

    TestBed.inject(ComponentRegistry).add(
      "TestWidgetSettings",
      async () => TestWidgetSettingsComponent,
    );

    fixture = TestBed.createComponent(AdminWidgetDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  function applyButton(): HTMLButtonElement {
    return fixture.nativeElement.querySelector("mat-dialog-actions button");
  }

  it("edits only the active language of a translated subtitle", () => {
    fixture.detectChanges();
    const subtitleInput: HTMLInputElement = fixture.nativeElement.querySelector(
      "mat-expansion-panel input",
    );
    expect(subtitleInput.value).toBe("A");

    subtitleInput.value = "A2";
    subtitleInput.dispatchEvent(new Event("input"));
    applyButton().click();

    expect(TestBed.inject(MatDialogRef).close).toHaveBeenCalledWith(
      expect.objectContaining({
        config: expect.objectContaining({
          subtitle: { "en-US": "A2", de: "B" },
        }),
      }),
    );
  });

  it("should update the Apply button when the settings component changes the form's validity", () => {
    expect(applyButton().disabled).toBe(false);

    // settings components set errors on the shared form control from their own effects
    component.widgetConfigForm.setErrors({ invalid: true });
    fixture.detectChanges();
    expect(applyButton().disabled).toBe(true);

    component.widgetConfigForm.setErrors(null);
    fixture.detectChanges();
    expect(applyButton().disabled).toBe(false);
  });

  describe("visibility by user role", () => {
    async function openDialog(permittedUserRoles?: string[]) {
      data.widgetConfig.permittedUserRoles = permittedUserRoles;
      fixture = TestBed.createComponent(AdminWidgetDialogComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
      await fixture.whenStable();
    }

    it.each([
      [
        "selecting roles stores them on the widget, not in its config",
        undefined,
        ["coordinator"],
        ["coordinator"],
      ],
      [
        "removing all roles removes the restriction from the widget",
        ["admin_app"],
        [],
        undefined,
      ],
    ])("%s", async (_name, initialRoles, selectedRoles, expectedRoles) => {
      await openDialog(initialRoles);

      component.permittedUserRoles.set(selectedRoles);
      applyButton().click();

      const saved = vi.mocked(TestBed.inject(MatDialogRef).close).mock
        .calls[0][0];
      expect(saved.permittedUserRoles).toEqual(expectedRoles);
      expect(saved).toHaveProperty("config.some", "value");
      expect("permittedUserRoles" in saved).toBe(expectedRoles !== undefined);
    });

    it("offers only real roles once each, and keeps a configured role that no longer exists", async () => {
      await openDialog(["deleted_role", "deleted_role", "coordinator"]);

      expect(component.roleOptions()).toEqual([
        "admin_app",
        "coordinator",
        "deleted_role",
      ]);
    });

    it("still lists the configured roles when the roles cannot be loaded", async () => {
      loadRoles.mockRejectedValue(new Error("offline"));
      await openDialog(["admin_app"]);

      expect(component.rolesLoadFailed()).toBe(true);
      expect(component.roleOptions()).toEqual(["admin_app"]);
    });

    it.each([true, false])(
      "warns that roles may be missing only if the user account server could not be reached (unavailable: %s)",
      async (authServerUnavailable) => {
        loadRoles.mockResolvedValue({ roles: [], authServerUnavailable });
        await openDialog();
        fixture.detectChanges();

        expect(
          fixture.nativeElement.textContent.includes("may be missing"),
        ).toBe(authServerUnavailable);
      },
    );
  });
});
