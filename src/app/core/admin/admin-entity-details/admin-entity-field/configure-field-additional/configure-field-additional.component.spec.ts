import { Component, input } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { FormControl } from "@angular/forms";
import { ComponentRegistry } from "#src/app/dynamic-components";
import { DefaultDatatype } from "#src/app/core/entity/default-datatype/default.datatype";
import { ConfigureFieldAdditionalComponent } from "./configure-field-additional.component";

@Component({
  selector: "app-test-additional-config",
  template: `<span>options: {{ formControl().value }}</span>`,
})
class TestAdditionalConfigComponent {
  readonly formControl = input.required<FormControl>();
  readonly description = input<string>();
}

class DatatypeWithSettings extends DefaultDatatype {
  static override readonly dataType = "with-settings";
  override readonly additionalConfigComponent = "TestAdditionalConfig";
}

class DatatypeWithoutSettings extends DefaultDatatype {
  static override readonly dataType = "without-settings";
}

/** its settings component is registered, so it is only missing while that one loads */
class DatatypeNeedingLoadedSettings extends DefaultDatatype {
  static override readonly dataType = "needs-loaded-settings";
  override readonly additionalConfigComponent = "TestAdditionalConfig";
  override readonly additionalConfigRequired = true;
}

/** its settings component is not registered at all, so it never appears */
class DatatypeNeedingSettings extends DefaultDatatype {
  static override readonly dataType = "needs-settings";
  override readonly additionalConfigComponent = "NotRegistered";
  override readonly additionalConfigRequired = true;
}

describe("ConfigureFieldAdditionalComponent", () => {
  let fixture: ComponentFixture<ConfigureFieldAdditionalComponent>;
  let registry: ComponentRegistry;

  beforeEach(async () => {
    registry = new ComponentRegistry();

    await TestBed.configureTestingModule({
      imports: [ConfigureFieldAdditionalComponent],
      providers: [
        { provide: ComponentRegistry, useValue: registry },
        {
          provide: DefaultDatatype,
          useClass: DatatypeWithSettings,
          multi: true,
        },
        {
          provide: DefaultDatatype,
          useClass: DatatypeWithoutSettings,
          multi: true,
        },
        {
          provide: DefaultDatatype,
          useClass: DatatypeNeedingSettings,
          multi: true,
        },
        {
          provide: DefaultDatatype,
          useClass: DatatypeNeedingLoadedSettings,
          multi: true,
        },
      ],
    }).compileComponents();

    registry.add("TestAdditionalConfig", () =>
      Promise.resolve(TestAdditionalConfigComponent),
    );
  });

  let control: FormControl;

  async function render(dataType: string, additional: unknown = null) {
    control = new FormControl(additional);
    fixture = TestBed.createComponent(ConfigureFieldAdditionalComponent);
    fixture.componentRef.setInput("control", control);
    fixture.componentRef.setInput("dataType", dataType);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    return fixture.nativeElement.textContent;
  }

  it("shows the settings component that the datatype names, editing the field's 'additional'", async () => {
    expect(await render("with-settings", "configured")).toContain(
      "options: configured",
    );
  });

  it("shows nothing for a datatype that has no settings of its own", async () => {
    expect(await render("without-settings")).toBe("");
  });

  it("shows nothing for an unknown datatype", async () => {
    expect(await render("not-a-datatype")).toBe("");
  });

  it("requires the settings of a datatype that is unusable without them", async () => {
    await render("needs-settings");

    expect(control.hasError("required")).toBe(true);
  });

  it("requires them even if the settings component cannot be loaded", async () => {
    // the registry has no "NotRegistered", so the component never appears:
    // the field must not become saveable because of that
    await render("needs-settings");
    control.setValue(null);

    expect(control.hasError("required")).toBe(true);
  });

  it("does not let a field be saved while its settings are still loading", () => {
    control = new FormControl("left over from the previous datatype");
    fixture = TestBed.createComponent(ConfigureFieldAdditionalComponent);
    fixture.componentRef.setInput("control", control);
    fixture.componentRef.setInput("dataType", "needs-loaded-settings");
    fixture.detectChanges();

    expect(control.hasError("settingsNotReady")).toBe(true);
  });

  it("lets it be saved once the settings are there", async () => {
    await render("needs-loaded-settings", "configured");

    expect(control.hasError("settingsNotReady")).toBe(false);
    expect(control.valid).toBe(true);
  });

  it("stops requiring them once another datatype is selected", async () => {
    await render("needs-settings");
    fixture.componentRef.setInput("dataType", "without-settings");
    fixture.detectChanges();

    expect(control.hasError("required")).toBe(false);
  });
});
