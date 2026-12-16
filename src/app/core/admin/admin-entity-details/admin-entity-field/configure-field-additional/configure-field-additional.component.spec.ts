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
      ],
    }).compileComponents();

    registry.add("TestAdditionalConfig", () =>
      Promise.resolve(TestAdditionalConfigComponent),
    );
  });

  async function render(dataType: string, additional: unknown = null) {
    fixture = TestBed.createComponent(ConfigureFieldAdditionalComponent);
    fixture.componentRef.setInput("control", new FormControl(additional));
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
});
