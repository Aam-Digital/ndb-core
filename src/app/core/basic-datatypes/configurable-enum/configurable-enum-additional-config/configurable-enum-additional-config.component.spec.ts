import { ComponentFixture, TestBed } from "@angular/core/testing";
import { FormControl } from "@angular/forms";
import { NoopAnimationsModule } from "@angular/platform-browser/animations";
import { FontAwesomeTestingModule } from "@fortawesome/angular-fontawesome/testing";
import { MatDialog } from "@angular/material/dialog";
import { EntitySchemaField } from "#src/app/core/entity/schema/entity-schema-field";
import { generateIdFromLabel } from "#src/app/utils/generate-id-from-label/generate-id-from-label";
import { ConfigurableEnumService } from "../configurable-enum.service";
import { ConfigurableEnumAdditionalConfigComponent } from "./configurable-enum-additional-config.component";

describe("ConfigurableEnumAdditionalConfigComponent", () => {
  let fixture: ComponentFixture<ConfigurableEnumAdditionalConfigComponent>;
  let component: ConfigurableEnumAdditionalConfigComponent;
  let enumService: {
    listEnums: ReturnType<typeof vi.fn>;
    getEnum: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    enumService = { listEnums: vi.fn().mockReturnValue([]), getEnum: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [
        ConfigurableEnumAdditionalConfigComponent,
        FontAwesomeTestingModule,
        NoopAnimationsModule,
      ],
      providers: [
        { provide: ConfigurableEnumService, useValue: enumService },
        { provide: MatDialog, useValue: { open: vi.fn() } },
      ],
    }).compileComponents();
  });

  function render(additional: string | null, field: EntitySchemaField = {}) {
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

  it("makes the field invalid while no options set is chosen", () => {
    const control = render(null);
    control.setValue(null);

    expect(control.hasError("required")).toBe(true);
  });

  it("stops requiring an options set once the field is no longer a dropdown", () => {
    const control = render(null);
    fixture.destroy();
    control.setValue(null);

    expect(control.hasError("required")).toBe(false);
  });
});
