import { ComponentFixture, TestBed } from "@angular/core/testing";
import { FormControl, FormGroup } from "@angular/forms";
import { By } from "@angular/platform-browser";
import { MatTooltip } from "@angular/material/tooltip";
import { provideNativeDateAdapter } from "@angular/material/core";
import { DateRange } from "@angular/material/datepicker";
import { MatDialog } from "@angular/material/dialog";
import { NoopAnimationsModule } from "@angular/platform-browser/animations";
import { Subject } from "rxjs";
import { computed, signal, Signal, WritableSignal } from "@angular/core";
import { setupCustomFormControlEditComponent } from "../../../entity/entity-field-edit/dynamic-edit/edit-component-test-utils";
import { EMPTY_FILTER_OPTION_KEY } from "../../../filter/filters/filters";
import {
  DatabaseEntity,
  EntityRegistry,
  entityRegistry,
} from "../../../entity/database-entity.decorator";
import { DatabaseField } from "../../../entity/database-field.decorator";
import { mockEntityMapperProvider } from "../../../entity/entity-mapper/mock-entity-mapper-service";
import { EntityMapperService } from "../../../entity/entity-mapper/entity-mapper.service";
import { Entity } from "../../../entity/model/entity";
import { DateRangeValue } from "../date-range.datatype";
import {
  MatDialogMock,
  mockMatDialog,
  mockMatDialogRef,
} from "../../../../utils/test-utils/dialog-mocks";
import { DateRangeFilterPanelComponent } from "../../date/date-range-filter/date-range-filter-panel/date-range-filter-panel.component";
import { periodRangeOptions } from "../../date/date-range-filter/date-range-filter-panel/date-range-utils";
import {
  createCurrentRecordState,
  CurrentRecordContext,
} from "../../../common-components/entity-form/current-record-state";
import { EditDateRangeComponent } from "./edit-date-range.component";

@DatabaseEntity("EditDateRangeTestAction")
class EditDateRangeTestAction extends Entity {
  static override readonly toStringAttributes = ["name"];

  @DatabaseField() name: string;
  @DatabaseField() parent: string;
  @DatabaseField({ dataType: "date-range" }) period: DateRangeValue;
  @DatabaseField({ dataType: "date-range" }) plannedPeriod: DateRangeValue;
}

/** the current state of the record in its form, as `EntityForm.currentRecord` provides it */
function followRecordInForm(record: Entity, form: FormGroup): Signal<Entity> {
  const changes = signal(0);
  form.valueChanges.subscribe(() => changes.update((v) => v + 1));
  return computed(() => {
    changes();
    return createCurrentRecordState(record, form);
  });
}

describe("EditDateRangeComponent", () => {
  let component: EditDateRangeComponent;
  let fixture: ComponentFixture<EditDateRangeComponent>;
  let dialog: MatDialogMock;

  const start = new Date(2026, 2, 1);
  const end = new Date(2026, 4, 31);
  const parentAction = Object.assign(new EditDateRangeTestAction("1"), {
    name: "Training",
    plannedPeriod: { start, end },
  });
  const ongoingParentAction = Object.assign(new EditDateRangeTestAction("2"), {
    name: "Ongoing",
    plannedPeriod: { start },
  });

  /** the record and form of the field rendered by `render()`, whose current state the field follows */
  let recordInForm: WritableSignal<Signal<Entity | undefined>>;

  beforeEach(async () => {
    dialog = mockMatDialog();
    recordInForm = signal(signal(undefined));
    await TestBed.configureTestingModule({
      imports: [EditDateRangeComponent, NoopAnimationsModule],
      providers: [
        provideNativeDateAdapter(),
        { provide: MatDialog, useValue: dialog },
        ...mockEntityMapperProvider([parentAction, ongoingParentAction]),
        { provide: EntityRegistry, useValue: entityRegistry },
        {
          provide: CurrentRecordContext,
          useValue: { currentRecord: computed(() => recordInForm()()) },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(EditDateRangeComponent);
    component = fixture.componentInstance;
    setupCustomFormControlEditComponent(component, "period", {}, fixture);
    fixture.detectChanges();
  });

  it("should show a value that is set on the form control in the picker", () => {
    component.formControl.setValue({ start, end });

    expect(component.range.value).toEqual({ start, end });
  });

  it.each([
    ["both dates", { start, end }, { start, end }],
    ["only the start date", { start, end: null }, { start }],
    ["only the end date", { start: null, end }, { end }],
    ["no date", { start: null, end: null }, null],
  ])(
    "should set the value of the form control if the picker has %s",
    (_, pickerValue, expected) => {
      component.range.setValue(pickerValue);

      expect(component.formControl.value).toEqual(expected);
      expect(component.formControl.dirty).toBe(true);
    },
  );

  function typeInto(selector: string, text: string): HTMLInputElement {
    const input: HTMLInputElement =
      fixture.nativeElement.querySelector(selector);
    input.value = text;
    input.dispatchEvent(new Event("input"));
    fixture.detectChanges();
    return input;
  }

  it("should report a typed text that is not a date as an error of the field, keeping the text", () => {
    typeInto("input[matStartDate]", "3/1/2026");
    const endInput = typeInto("input[matEndDate]", "not a date");

    expect(endInput.value).toBe("not a date");
    expect(component.formControl.value).toEqual({ start });
    expect(
      component.formControl.errors?.dateRangeInput.errorMessage,
    ).toBeTruthy();
  });

  it("should accept the field again once the typed text is a date", () => {
    typeInto("input[matStartDate]", "3/1/2026");
    typeInto("input[matEndDate]", "not a date");
    typeInto("input[matEndDate]", "5/31/2026");

    expect(component.formControl.valid).toBe(true);
    expect(component.formControl.value).toEqual({ start, end });
  });

  it("should not keep a text that is not a date as an error of the field once the component is gone", () => {
    typeInto("input[matEndDate]", "not a date");
    const control = component.formControl;

    // e.g. the field is hidden by a display condition while the form stays open
    fixture.destroy();
    control.setValue({ start, end });

    expect(control.valid).toBe(true);
  });

  it("should open the panel of the date filters with the current dates, for selecting a value", () => {
    component.formControl.setValue({ start, end });

    component.openPanel(new Event("click"));

    expect(dialog.open).toHaveBeenCalledWith(
      DateRangeFilterPanelComponent,
      expect.objectContaining({
        data: {
          dateRange: new DateRange(start, end),
          rangeOptions: periodRangeOptions,
          hideAllOption: true,
        },
      }),
    );
  });

  describe("predefined periods", () => {
    const projectPhase = {
      label: "Project phase",
      startOffsets: [{ amount: 0, unit: "years" as const }],
      endOffsets: [{ amount: 2, unit: "years" as const }],
    };

    function openedPanelOptions() {
      component.openPanel(new Event("click"));
      return dialog.open.mock.calls[0][1].data.rangeOptions;
    }

    it.each([
      ["no 'additional' config", undefined, periodRangeOptions],
      ["an 'additional' config that is not a list", "none", periodRangeOptions],
      ["an empty list", [], []],
      ["a list of periods", [projectPhase], [projectPhase]],
    ])(
      "should offer the periods of %s in the panel",
      (_, additional, expected) => {
        fixture.componentRef.setInput("formFieldConfig", {
          id: "period",
          additional,
        });

        expect(openedPanelOptions()).toEqual(expected);
      },
    );

    it("should set the field to the range of a configured period selected in the panel", () => {
      fixture.componentRef.setInput("formFieldConfig", {
        id: "period",
        additional: [projectPhase],
      });
      dialog.open.mockReturnValue(
        mockMatDialogRef({ selectedOptionValues: ["0"] }),
      );

      component.openPanel(new Event("click"));

      const year = new Date().getFullYear();
      expect(component.formControl.value).toEqual({
        start: new Date(year, 0, 1),
        end: new Date(year + 2, 11, 31),
      });
    });
  });

  it("should not open the panel while the field cannot be edited", () => {
    component.formControl.disable();
    fixture.detectChanges();

    component.openPanel(new Event("click"));

    expect(dialog.open).not.toHaveBeenCalled();
  });

  const today = new Date();
  it.each([
    [
      "two dates picked in the calendar",
      { selectedOptionValues: ["2026-04-01", "2026-04-30"] },
      { start: new Date(2026, 3, 1), end: new Date(2026, 3, 30) },
    ],
    [
      "the predefined range of the current month",
      { selectedOptionValues: ["0"] },
      {
        start: new Date(today.getFullYear(), today.getMonth(), 1),
        end: new Date(today.getFullYear(), today.getMonth() + 1, 0),
      },
    ],
    [
      "a start date without an end date",
      { selectedOptionValues: ["2026-04-01", ""] },
      { start: new Date(2026, 3, 1) },
    ],
    [
      "'no date defined'",
      { selectedOptionValues: [EMPTY_FILTER_OPTION_KEY] },
      null,
    ],
    ["nothing (the panel is closed)", undefined, { start, end }],
  ])(
    "should set the field to what is selected in the panel: %s",
    (_, panelResult, expected) => {
      component.formControl.setValue({ start, end });
      dialog.open.mockReturnValue(mockMatDialogRef(panelResult));

      component.openPanel(new Event("click"));

      expect(component.formControl.value).toEqual(expected);
    },
  );

  describe("period of a linked parent record", () => {
    const outside = {
      start: new Date(2026, 4, 20),
      end: new Date(2026, 5, 15),
    };
    const withinParent = {
      parentReferenceField: "parent",
      parentValueField: "plannedPeriod",
    };
    const within = {
      start: new Date(2026, 2, 10),
      end: new Date(2026, 2, 20),
    };

    /**
     * @param parentInForm the parent link entered in the form; undefined if the form has no such field
     * @param parentOfRecord the parent link saved for the record
     * @param editing false for the view mode (a disabled form)
     */
    async function render(
      period: DateRangeValue,
      parentInForm: string | null | undefined,
      parentOfRecord?: string,
      anonymized = false,
      editing = false,
    ) {
      const parentFixture = TestBed.createComponent(EditDateRangeComponent);
      const form = setupCustomFormControlEditComponent(
        parentFixture.componentInstance,
        "period",
        { validators: { withinParent } },
        parentFixture,
      );
      if (parentInForm !== undefined) {
        form.addControl("parent", new FormControl(parentInForm));
      }
      const record = Object.assign(new EditDateRangeTestAction(), {
        parent: parentOfRecord,
        anonymized,
      });
      parentFixture.componentRef.setInput("entity", record);
      recordInForm.set(followRecordInForm(record, form));
      form.get("period").setValue(period);
      if (!editing) {
        form.get("period").disable();
      }
      parentFixture.detectChanges();

      const warning = async () => {
        parentFixture.detectChanges();
        await parentFixture.whenStable();
        parentFixture.detectChanges();
        return parentFixture.debugElement
          .query(By.directive(MatTooltip))
          ?.injector.get(MatTooltip).message;
      };
      return { form, warning, component: parentFixture.componentInstance };
    }

    it.each<{
      period: DateRangeValue;
      parentInForm: string | null | undefined;
      parentOfRecord?: string;
      warns: boolean;
    }>([
      { period: outside, parentInForm: parentAction.getId(), warns: true },
      { period: within, parentInForm: parentAction.getId(), warns: false },
      {
        period: outside,
        parentInForm: null,
        parentOfRecord: parentAction.getId(),
        warns: false,
      },
      {
        period: outside,
        parentInForm: undefined,
        parentOfRecord: parentAction.getId(),
        warns: true,
      },
    ])(
      "uses the parent link of the form, or of the record if the form has no such field (in form: $parentInForm, saved: $parentOfRecord, warns: $warns)",
      async ({ period, parentInForm, parentOfRecord, warns }) => {
        const { warning } = await render(period, parentInForm, parentOfRecord);

        expect(await warning()).toBe(
          warns ? "Outside the period of Training" : undefined,
        );
      },
    );

    it("shows no warning on an anonymized record, whose dates are moved to 1 July", async () => {
      const { warning } = await render(
        { start: new Date(2026, 6, 1), end: new Date(2026, 6, 1) },
        parentAction.getId(),
        undefined,
        true,
      );

      expect(await warning()).toBeUndefined();
    });

    it("shows no warning icon while editing, as the validator's error shows below the field", async () => {
      const { warning } = await render(
        outside,
        parentAction.getId(),
        undefined,
        false,
        true,
      );

      expect(await warning()).toBeUndefined();
    });

    it("offers the parent's period as the first predefined period", async () => {
      const { form, warning, component } = await render(
        within,
        parentAction.getId(),
        undefined,
        false,
        true,
      );
      await warning();
      dialog.open.mockReturnValue(
        mockMatDialogRef({ selectedOptionValues: ["0"] }),
      );

      component.openPanel(new Event("click"));

      expect(dialog.open.mock.calls[0][1].data.rangeOptions[0].label).toBe(
        "Period of Training",
      );
      expect(form.get("period").value).toEqual({ start, end });
    });

    it("sets the predefined period selected in the panel, even if the parent's period loads while the panel is open", async () => {
      const { form, warning, component } = await render(
        within,
        parentAction.getId(),
        undefined,
        false,
        true,
      );
      const panelClosed = new Subject<{ selectedOptionValues: string[] }>();
      dialog.open.mockReturnValue({
        ...mockMatDialogRef(),
        afterClosed: vi.fn().mockReturnValue(panelClosed),
      });

      component.openPanel(new Event("click"));
      expect(dialog.open.mock.calls[0][1].data.rangeOptions).toEqual(
        periodRangeOptions,
      );
      await warning();
      panelClosed.next({ selectedOptionValues: ["0"] });

      expect(form.get("period").value).toEqual({
        start: new Date(today.getFullYear(), today.getMonth(), 1),
        end: new Date(today.getFullYear(), today.getMonth() + 1, 0),
      });
    });

    it("shades the parent's period in the calendar", async () => {
      const { warning, component } = await render(
        within,
        parentAction.getId(),
        undefined,
        false,
        true,
      );
      await warning();

      component.openPanel(new Event("click"));

      expect(dialog.open.mock.calls[0][1].data.highlightRange).toEqual(
        new DateRange(start, end),
      );
    });

    it("does not offer an ongoing parent period (without end) as a predefined period", async () => {
      const { warning, component } = await render(
        within,
        ongoingParentAction.getId(),
        undefined,
        false,
        true,
      );
      await warning();

      component.openPanel(new Event("click"));

      expect(dialog.open.mock.calls[0][1].data.rangeOptions).toEqual(
        periodRangeOptions,
      );
    });

    it("follows a parent link entered in the form", async () => {
      const { form, warning } = await render(outside, null);
      expect(await warning()).toBeUndefined();

      form.get("parent").setValue(parentAction.getId());

      expect(await warning()).toBe("Outside the period of Training");
    });

    it("loads the parent again only when the parent link changes, not on changes of other fields", async () => {
      const { form, warning } = await render(
        within,
        parentAction.getId(),
        undefined,
        false,
        true,
      );
      form.addControl("name", new FormControl(""));
      await warning();
      const load = vi.spyOn(TestBed.inject(EntityMapperService), "load");

      form.get("name").setValue("Workshop");
      await warning();
      expect(load).not.toHaveBeenCalled();

      form.get("parent").setValue(ongoingParentAction.getId());
      await warning();
      expect(load).toHaveBeenCalledTimes(1);
    });

    it("follows the dates entered in the form", async () => {
      const { form, warning } = await render(within, parentAction.getId());
      expect(await warning()).toBeUndefined();

      form.get("period").setValue(outside);

      expect(await warning()).toBe("Outside the period of Training");
    });
  });
});
