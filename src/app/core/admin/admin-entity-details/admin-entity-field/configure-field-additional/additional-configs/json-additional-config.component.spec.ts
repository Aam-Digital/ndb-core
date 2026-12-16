import { ComponentFixture, TestBed } from "@angular/core/testing";
import { FormControl } from "@angular/forms";
import { MatButtonHarness } from "@angular/material/button/testing";
import { TestbedHarnessEnvironment } from "@angular/cdk/testing/testbed";
import { FontAwesomeTestingModule } from "@fortawesome/angular-fontawesome/testing";
import { NoopAnimationsModule } from "@angular/platform-browser/animations";
import { of } from "rxjs";
import { JsonEditorService } from "#src/app/core/admin/json-editor/json-editor.service";
import { JsonAdditionalConfigComponent } from "./json-additional-config.component";

describe("JsonAdditionalConfigComponent", () => {
  let fixture: ComponentFixture<JsonAdditionalConfigComponent>;
  let jsonEditor: { openJsonEditorDialog: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    jsonEditor = { openJsonEditorDialog: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [
        JsonAdditionalConfigComponent,
        FontAwesomeTestingModule,
        NoopAnimationsModule,
      ],
      providers: [{ provide: JsonEditorService, useValue: jsonEditor }],
    }).compileComponents();
  });

  async function clickEdit(initial: unknown, dialogResult: unknown) {
    const control = new FormControl(initial);
    fixture = TestBed.createComponent(JsonAdditionalConfigComponent);
    fixture.componentRef.setInput("formControl", control);
    fixture.detectChanges();

    jsonEditor.openJsonEditorDialog.mockReturnValue(of(dialogResult));
    const button = await TestbedHarnessEnvironment.loader(fixture).getHarness(
      MatButtonHarness.with({ text: /Edit Type Details \(JSON\)/ }),
    );
    await button.click();
    await fixture.whenStable();

    return control;
  }

  it.each([
    ["saves the edited options", { rows: 12 }, { rows: 12 }],
    // an empty object is no config at all, so the property is removed
    ["removes the options when they are cleared", {}, null],
    // an empty list is a meaningful config (e.g. "no presets"), unlike an empty object
    ["keeps an empty list as it is", [], []],
    ["keeps the options when the editor is cancelled", null, { rows: 4 }],
  ])("%s", async (_name, dialogResult, expected) => {
    const control = await clickEdit({ rows: 4 }, dialogResult);

    expect(jsonEditor.openJsonEditorDialog).toHaveBeenCalledWith({ rows: 4 });
    expect(control.value).toEqual(expected);
  });

  it("opens the editor with an empty object when no options are set yet", async () => {
    await clickEdit(null, { rows: 12 });

    expect(jsonEditor.openJsonEditorDialog).toHaveBeenCalledWith({});
  });
});
