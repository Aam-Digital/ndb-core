import { ComponentFixture, TestBed } from "@angular/core/testing";
import { TestbedHarnessEnvironment } from "@angular/cdk/testing/testbed";
import { MatCheckboxHarness } from "@angular/material/checkbox/testing";
import { MatInputHarness } from "@angular/material/input/testing";
import { MatSelectHarness } from "@angular/material/select/testing";
import { BrowserAnimationsModule } from "@angular/platform-browser/animations";
import { FontAwesomeTestingModule } from "@fortawesome/angular-fontawesome/testing";
import { ConfigureEntityFieldValidatorComponent } from "./configure-entity-field-validator.component";
import { AdminModule } from "../../../admin.module";
import {
  DatabaseEntity,
  EntityRegistry,
  entityRegistry,
} from "../../../../entity/database-entity.decorator";
import { Entity } from "../../../../entity/model/entity";
import { EntitySchemaField } from "../../../../entity/schema/entity-schema-field";
import { FormValidatorConfig } from "../../../../common-components/entity-form/dynamic-form-validators/form-validator-config";
import { mockEntityMapperProvider } from "../../../../entity/entity-mapper/mock-entity-mapper-service";
import { CoreTestingModule } from "../../../../../utils/core-testing.module";

@DatabaseEntity("ValidatorTabTestRecord")
class ValidatorTabTestRecord extends Entity {}

describe("ConfigureEntityFieldValidatorComponent", () => {
  let component: ConfigureEntityFieldValidatorComponent;
  let fixture: ComponentFixture<ConfigureEntityFieldValidatorComponent>;
  let emitted: FormValidatorConfig[];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        BrowserAnimationsModule,
        FontAwesomeTestingModule,
        CoreTestingModule,
      ],
      providers: [
        { provide: EntityRegistry, useValue: entityRegistry },
        ...mockEntityMapperProvider(),
      ],
    }).compileComponents();
    // the components that edit the settings of the rules
    TestBed.runInInjectionContext(() => new AdminModule());

    fixture = TestBed.createComponent(ConfigureEntityFieldValidatorComponent);
    component = fixture.componentInstance;
    emitted = [];
    component.entityValidatorChanges.subscribe((v) => emitted.push(v));
  });

  /** show the tab for a field, and wait until the settings components are loaded */
  async function render(field: EntitySchemaField, dataType?: string) {
    fixture.componentRef.setInput("entitySchemaField", field);
    if (dataType) {
      fixture.componentRef.setInput("dataType", dataType);
    }
    await settle();
  }

  async function settle() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const loader = () => TestbedHarnessEnvironment.loader(fixture);
  const text = () => fixture.nativeElement.textContent as string;
  const rows = () =>
    [
      ...fixture.nativeElement.querySelectorAll(".validator-row"),
    ] as HTMLElement[];

  async function addRuleSelect() {
    return loader().getHarness(
      MatSelectHarness.with({ ancestor: ".add-rule-field" }),
    );
  }

  async function addRule(label: string) {
    const select = await addRuleSelect();
    await select.clickOptions({ text: label });
    await settle();
  }

  async function addableRules() {
    const select = await addRuleSelect();
    await select.open();
    const options = await select.getOptions();
    return Promise.all(options.map((option) => option.getText()));
  }

  it("lists the rules that are set and offers the others in the dropdown", async () => {
    await render({
      dataType: "string",
      validators: { required: true, pattern: "[a-z]+" },
    });

    // the setting of a rule is loaded when it is needed
    await vi.waitFor(() => expect(text()).toContain("Pattern (Regex)"));
    expect(rows().map((row) => row.textContent)).toEqual([
      expect.stringContaining("Required Field"),
      expect.stringContaining("Pattern (Regex)"),
    ]);
    expect(await addableRules()).toEqual([
      "Unique ID [experimental]",
      "Read-only after it is saved",
    ]);
  });

  it("shows that there are no rules for a field without any", async () => {
    await render({ dataType: "string" });

    expect(rows()).toHaveLength(0);
    expect(text()).toContain("no validation rules");
  });

  it("switches a rule without setting on as soon as it is added", async () => {
    await render({ dataType: "string" });

    await addRule("Unique ID [experimental]");

    expect(emitted.at(-1)).toEqual({ uniqueId: true });
    expect(await addableRules()).not.toContain("Unique ID [experimental]");
  });

  it("saves a rule with a setting only once the setting has a value", async () => {
    await render({ dataType: "number" });

    await addRule("Value Range");
    expect(emitted).toEqual([]);
    expect(rows()).toHaveLength(1);

    const input = await loader().getHarness(
      MatInputHarness.with({
        ancestor: ".validator-row",
        selector: "[formControlName=max]",
      }),
    );
    await input.setValue("5");
    expect(emitted.at(-1)).toEqual({ range: { max: 5 } });

    const min = await loader().getHarness(
      MatInputHarness.with({
        ancestor: ".validator-row",
        selector: "[formControlName=min]",
      }),
    );
    await min.setValue("1");
    expect(emitted.at(-1)).toEqual({ range: { min: 1, max: 5 } });
  });

  it("removes a rule with its setting and its mark as only a warning, and offers it again", async () => {
    await render({
      dataType: "number",
      validators: {
        range: { min: 1, max: 5 },
        required: true,
        _warningOnly: ["range"],
      },
    });

    rows()[0].querySelector<HTMLButtonElement>(".validator-remove").click();
    await settle();

    expect(emitted.at(-1)).toEqual({ required: true });
    expect(rows()).toHaveLength(1);
    expect(await addableRules()).toContain("Value Range");
  });

  it("does not mark a rule as only a warning again after it was removed and added again", async () => {
    await render({
      dataType: "number",
      validators: { range: { max: 5 }, _warningOnly: ["range"] },
    });
    rows()[0].querySelector<HTMLButtonElement>(".validator-remove").click();
    await settle();
    expect(emitted).toHaveLength(1);

    await addRule("Value Range");
    const input = await loader().getHarness(
      MatInputHarness.with({
        ancestor: ".validator-row",
        selector: "[formControlName=max]",
      }),
    );
    await input.setValue("7");

    expect(emitted.at(-1)).toEqual({ range: { max: 7 } });
  });

  it("offers 'Only a warning' only for rules that can be one", async () => {
    await render({
      dataType: "date-range",
      validators: {
        required: true,
        withinParent: { parentReferenceField: "x" },
      },
    });
    const [required, withinParent] = rows();

    expect(required.textContent).not.toContain("Only a warning");
    expect(withinParent.textContent).toContain(
      "Only a warning: users can still save.",
    );

    await render(
      { dataType: "number", validators: { range: { max: 5 } } },
      "number",
    );
    const checkbox = await loader().getHarness(
      MatCheckboxHarness.with({ label: "Only a warning" }),
    );
    await checkbox.check();
    expect(emitted.at(-1)).toEqual({
      range: { max: 5 },
      _warningOnly: ["range"],
    });
  });

  it("offers 'Only a warning' for a rule that is not set yet, but only enables it once it is set", async () => {
    await render({ dataType: "number" });

    await addRule("Value Range");
    const checkbox = await loader().getHarness(
      MatCheckboxHarness.with({ label: "Only a warning" }),
    );
    expect(await checkbox.isDisabled()).toBe(true);

    const input = await loader().getHarness(
      MatInputHarness.with({
        ancestor: ".validator-row",
        selector: "[formControlName=max]",
      }),
    );
    await input.setValue("7");
    await settle();

    expect(await checkbox.isDisabled()).toBe(false);
  });

  describe("rules fitting the selected type", () => {
    it("shows only the rules that fit the type, and drops the others from the config when the type is changed", async () => {
      await render({
        dataType: "string",
        validators: { required: true, pattern: "[a-z]+" },
      });

      fixture.componentRef.setInput("dataType", "number");
      await settle();

      expect(rows().map((row) => row.textContent)).toEqual([
        expect.stringContaining("Required Field"),
      ]);
      expect(text()).toContain(
        "Not used for this type of field: Pattern (Regex)",
      );
      expect(await addableRules()).toContain("Value Range");
      expect(emitted.at(-1)).toEqual({ required: true });
    });

    it("does not name a hidden rule that is not set in the hint", async () => {
      await render({ dataType: "string" });
      await addRule("Pattern (Regex)");

      fixture.componentRef.setInput("dataType", "number");
      await settle();

      expect(text()).not.toContain("Not used for this type of field");
    });

    it("keeps the setting of a hidden rule when the type is changed to a link field and back", async () => {
      const field: EntitySchemaField = {
        dataType: "string",
        validators: { pattern: "[a-z]+", _warningOnly: ["pattern"] },
      };
      await render(field);

      fixture.componentRef.setInput("dataType", "entity");
      fixture.componentRef.setInput("additional", "ValidatorTabTestRecord");
      await settle();
      // the dialog writes the config of the tab into the field, which the tab then reads again
      field.validators = emitted.at(-1);
      expect(field.validators).toEqual({});
      fixture.componentRef.setInput("linkedEntityType", ValidatorTabTestRecord);
      await settle();
      fixture.componentRef.setInput("dataType", "string");
      fixture.componentRef.setInput("additional", undefined);
      fixture.componentRef.setInput("linkedEntityType", undefined);
      await settle();

      expect(emitted.at(-1)).toEqual({
        pattern: "[a-z]+",
        _warningOnly: ["pattern"],
      });
      expect(rows()).toHaveLength(1);
    });

    it("shows a rule again when the type is changed back, and saves it if the type is changed to one it fits", async () => {
      await render({ dataType: "number", validators: { pattern: "[0-9]+" } });
      expect(rows()).toHaveLength(0);

      fixture.componentRef.setInput("dataType", "string");
      await settle();

      expect(rows()).toHaveLength(1);
      expect(emitted.at(-1)).toEqual({ pattern: "[0-9]+" });
    });

    it.each<[string, string, FormValidatorConfig, unknown]>([
      [
        "a pattern given as a regular expression, as a text",
        "string",
        { pattern: /^\d+$/ },
        { required: true, pattern: String.raw`^\d+$` },
      ],
      [
        "the pattern of an email field",
        "email",
        { pattern: "@example\\.org$" },
        { required: true, pattern: "@example\\.org$" },
      ],
      [
        "a rule that is not registered, with its mark as only a warning",
        "string",
        {
          customRule: 5,
          _warningOnly: ["customRule"],
        } as FormValidatorConfig,
        { customRule: 5, required: true, _warningOnly: ["customRule"] },
      ],
    ])(
      "keeps %s when another rule is added",
      async (_, dataType, validators, expected) => {
        await render({ dataType, validators });

        await addRule("Required Field");

        expect(emitted.at(-1)).toEqual(expected);
      },
    );

    it("does not change the config when only opening the field", async () => {
      await render({
        dataType: "number",
        validators: { range: { min: 5 }, pattern: "[0-9]+" },
      });

      expect(emitted).toEqual([]);
    });

    it("does not block saving with an invalid setting that is hidden for the selected type", async () => {
      await render({ dataType: "string" });
      await addRule("Pattern (Regex)");
      const input = await loader().getHarness(
        MatInputHarness.with({ ancestor: ".validator-row" }),
      );
      await input.setValue("[a-z");
      expect(component.validatorForm().invalid).toBe(true);

      fixture.componentRef.setInput("dataType", "number");
      await settle();

      expect(component.validatorForm().invalid).toBe(false);
    });

    it("removes a disabled trimming once the type is changed to one without trimming", async () => {
      const changes: Partial<EntitySchemaField>[] = [];
      component.entitySchemaFieldChanges.subscribe((v) => changes.push(v));
      await render({ dataType: "string", trim: false });

      fixture.componentRef.setInput("dataType", "long-text");
      await settle();
      expect(changes.at(-1)).toEqual({ trim: undefined });

      fixture.componentRef.setInput("dataType", "string");
      await settle();
      expect(changes.at(-1)).toEqual({ trim: false });
    });
  });

  describe("selection filter of a link field", () => {
    const condition = { start: { $exists: true } };

    it("keeps a condition on a record type chosen in the dialog", async () => {
      await render({ dataType: "string" });

      fixture.componentRef.setInput("dataType", "entity");
      fixture.componentRef.setInput("additional", "ValidatorTabTestRecord");
      fixture.componentRef.setInput("linkedEntityType", ValidatorTabTestRecord);
      await settle();
      component.validatorForm().get("selectionCondition").setValue(condition);

      expect(emitted.at(-1)).toEqual({ selectionCondition: condition });
    });

    it("offers the condition only for a link to exactly one record type", async () => {
      await render({ dataType: "entity", additional: ["A", "B"] });

      expect(await addableRules()).not.toContain("Selection Filter");
    });

    it("shows the name of a rule whose setting has nothing to offer", async () => {
      await render({ dataType: "entity", additional: "NotARegisteredType" });

      await addRule("Selection Filter");

      await vi.waitFor(() =>
        expect(rows()[0].textContent).toContain("Selection Filter"),
      );
    });

    it("clears the condition and does not name it in the hint when the linked type changes", async () => {
      fixture.componentRef.setInput("linkedEntityType", ValidatorTabTestRecord);
      await render({
        dataType: "entity",
        additional: "ValidatorTabTestRecord",
        validators: { selectionCondition: condition },
      });

      fixture.componentRef.setInput("additional", ["A", "B"]);
      fixture.componentRef.setInput("linkedEntityType", undefined);
      await settle();

      expect(component.validatorForm().get("selectionCondition").value).toBe(
        null,
      );
      expect(text()).not.toContain("Not used for this type of field");
    });

    it("keeps a row that is not filled in yet when the linked type changes", async () => {
      fixture.componentRef.setInput("linkedEntityType", ValidatorTabTestRecord);
      await render({
        dataType: "entity",
        additional: "ValidatorTabTestRecord",
      });
      await addRule("Selection Filter");

      fixture.componentRef.setInput("linkedEntityType", undefined);
      await settle();

      expect(rows()).toHaveLength(1);
    });
  });
});
