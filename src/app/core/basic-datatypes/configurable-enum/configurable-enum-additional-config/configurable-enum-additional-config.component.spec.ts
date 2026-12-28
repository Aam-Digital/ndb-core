import { ComponentFixture, TestBed } from "@angular/core/testing";
import { FormControl } from "@angular/forms";
import { NoopAnimationsModule } from "@angular/platform-browser/animations";
import { FontAwesomeTestingModule } from "@fortawesome/angular-fontawesome/testing";
import { MatDialog } from "@angular/material/dialog";
import { MatButtonHarness } from "@angular/material/button/testing";
import { TestbedHarnessEnvironment } from "@angular/cdk/testing/testbed";
import { EntitySchemaField } from "#src/app/core/entity/schema/entity-schema-field";
import { EnumAdditional } from "../configurable-enum.types";
import { generateIdFromLabel } from "#src/app/utils/generate-id-from-label/generate-id-from-label";
import { ConfigurableEnumService } from "../configurable-enum.service";
import { ConfigurableEnum } from "../configurable-enum";
import { ConfigureEnumPopupComponent } from "../configure-enum-popup/configure-enum-popup.component";
import { ConfigurableEnumAdditionalConfigComponent } from "./configurable-enum-additional-config.component";

describe("ConfigurableEnumAdditionalConfigComponent", () => {
  let fixture: ComponentFixture<ConfigurableEnumAdditionalConfigComponent>;
  let component: ConfigurableEnumAdditionalConfigComponent;
  let dialog: { open: ReturnType<typeof vi.fn> };
  let enumService: {
    listEnums: ReturnType<typeof vi.fn>;
    getEnum: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    enumService = { listEnums: vi.fn().mockReturnValue([]), getEnum: vi.fn() };
    dialog = { open: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [
        ConfigurableEnumAdditionalConfigComponent,
        FontAwesomeTestingModule,
        NoopAnimationsModule,
      ],
      providers: [
        { provide: ConfigurableEnumService, useValue: enumService },
        { provide: MatDialog, useValue: dialog },
      ],
    }).compileComponents();
  });

  function render(
    additional: EnumAdditional | null,
    field: EntitySchemaField = {},
  ) {
    const control = new FormControl(additional);
    fixture = TestBed.createComponent(
      ConfigurableEnumAdditionalConfigComponent,
    );
    fixture.componentRef.setInput("formControl", control);
    fixture.componentRef.setInput("field", field);
    fixture.detectChanges();
    component = fixture.componentInstance;

    return control;
  }

  it("offers the existing options sets to choose from", () => {
    enumService.listEnums.mockReturnValue(["A", "B"]);

    render(null);

    expect(component.options()).toEqual([
      { label: "A", value: "A" },
      { label: "B", value: "B" },
    ]);
  });

  it("creates a new options set from what the user typed", async () => {
    render(null);

    expect(await component.createOption("newEnumId")).toEqual({
      label: "newEnumId",
      value: "newEnumId",
    });
  });

  it("suggests an options set named after the field when none is set yet", () => {
    const control = render(null, { label: "test label" });

    expect(control.value).toBe(generateIdFromLabel("test label"));
  });

  it("keeps the options set that is already configured", () => {
    const control = render("genders", { label: "Category" });

    expect(control.value).toBe("genders");
  });

  it("suggests nothing for a field that has no label yet", () => {
    const control = render(null);

    expect(control.value).toBeNull();
  });

  it("reads the options set out of the full settings of a field", () => {
    render({ enumId: "genders" });

    expect(component.optionsSet.value).toBe("genders");
  });

  it("keeps the other settings of a field when its options set changes", () => {
    const control = render({
      enumId: "genders",
      sorted: true,
    } as EnumAdditional);

    component.optionsSet.setValue("categories");

    expect(control.value).toEqual({ enumId: "categories", sorted: true });
  });

  it("leaves a field that only names its options set in that format", () => {
    const control = render("genders");

    component.optionsSet.setValue("categories");

    expect(control.value).toBe("categories");
  });

  it("reads whether the field shows the full option labels", () => {
    render({ enumId: "genders", displayFullLengthOptionLabel: true });

    expect(component.fullLengthOptionLabels.value).toBe(true);
  });

  it("stores that the field shows the full option labels", () => {
    const control = render("genders");

    component.fullLengthOptionLabels.setValue(true);

    expect(control.value).toEqual({
      enumId: "genders",
      displayFullLengthOptionLabel: true,
    });
  });

  it("drops the setting again, back to naming the options set alone", () => {
    const control = render({
      enumId: "genders",
      displayFullLengthOptionLabel: true,
    });

    component.fullLengthOptionLabels.setValue(false);

    expect(control.value).toBe("genders");
  });

  /** the wrench button next to the dropdown, to edit the options of the chosen set */
  async function openOptionsEditor() {
    const button =
      await TestbedHarnessEnvironment.loader(fixture).getHarness(
        MatButtonHarness,
      );
    await button.click();
  }

  it("does not offer to edit options before a set is chosen", async () => {
    render(null);

    const button =
      await TestbedHarnessEnvironment.loader(fixture).getHarness(
        MatButtonHarness,
      );
    expect(await button.isDisabled()).toBe(true);
  });

  it("edits the options of the chosen set", async () => {
    const existing = new ConfigurableEnum("genders");
    enumService.getEnum.mockReturnValue(existing);
    render("genders");

    await openOptionsEditor();

    expect(dialog.open).toHaveBeenCalledWith(
      ConfigureEnumPopupComponent,
      expect.objectContaining({ data: existing }),
    );
  });

  it("edits the options of a set that does not exist yet", async () => {
    enumService.getEnum.mockReturnValue(undefined);
    render("new-set");

    await openOptionsEditor();

    const { data } = dialog.open.mock.calls[0][1];
    expect(data).toBeInstanceOf(ConfigurableEnum);
    expect(data.getId(true)).toBe("new-set");
  });
});
