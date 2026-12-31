import { ComponentFixture, TestBed } from "@angular/core/testing";

import { HarnessLoader } from "@angular/cdk/testing";
import { TestbedHarnessEnvironment } from "@angular/cdk/testing/testbed";
import {
  FormControl,
  FormGroup,
  NgControl,
  NgForm,
  Validators,
} from "@angular/forms";
import { MatAutocompleteHarness } from "@angular/material/autocomplete/testing";
import { MatDialogModule } from "@angular/material/dialog";
import { NoopAnimationsModule } from "@angular/platform-browser/animations";
import { FontAwesomeTestingModule } from "@fortawesome/angular-fontawesome/testing";
import { genders } from "../../../child-dev-project/children/model/genders";
import { TestEntity } from "../../../utils/test-utils/TestEntity";
import { Entity } from "../../entity/model/entity";
import { BasicAutocompleteComponent } from "./basic-autocomplete.component";

describe("BasicAutocompleteComponent", () => {
  let component: BasicAutocompleteComponent<any, any>;
  let fixture: ComponentFixture<BasicAutocompleteComponent<any, any>>;
  let loader: HarnessLoader;
  let testControl: FormControl;
  const entityToId = (e: Entity) => e?.getId();
  const checkedOptionStates = () =>
    Array.from(
      document.querySelectorAll<HTMLInputElement>(
        ".mat-mdc-autocomplete-panel mat-checkbox input",
      ),
    ).map((checkbox) => checkbox.checked);

  beforeEach(async () => {
    testControl = new FormControl("");
    const formGroup = new FormGroup({ testControl });
    await TestBed.configureTestingModule({
      imports: [
        BasicAutocompleteComponent,
        FontAwesomeTestingModule,
        NoopAnimationsModule,
        MatDialogModule,
      ],
      providers: [{ provide: NgForm, useValue: formGroup }],
    })
      .overrideComponent(BasicAutocompleteComponent, {
        // overwrite @Self dependency
        add: {
          providers: [
            { provide: NgControl, useValue: { control: testControl } },
          ],
        },
      })
      .compileComponents();

    fixture = TestBed.createComponent(BasicAutocompleteComponent);
    loader = TestbedHarnessEnvironment.loader(fixture);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it("should correctly show the autocomplete values", async () => {
    const school1 = TestEntity.create({ name: "Aaa" });
    const school2 = TestEntity.create({ name: "aab" });
    const school3 = TestEntity.create({ name: "cde" });
    fixture.componentRef.setInput("options", [school1, school2, school3]);
    fixture.detectChanges();
    let currentAutocompleteSuggestions: TestEntity[];
    component.autocompleteSuggestedOptions.subscribe(
      (value) => (currentAutocompleteSuggestions = value.map((o) => o.initial)),
    );

    component.autocompleteForm.setValue("");
    expect(currentAutocompleteSuggestions).toEqual([school1, school2, school3]);
    component.autocompleteForm.setValue("Aa");
    expect(currentAutocompleteSuggestions).toEqual([school1, school2]);
    component.autocompleteForm.setValue("Aab");
    expect(currentAutocompleteSuggestions).toEqual([school2]);
  });

  it("should filter options whose label is not a string", () => {
    const numericOption = { _id: "1", _label: 2024 };
    const objectOption = { _id: "2", _label: { text: "nested" } };
    const textOption = { _id: "3", _label: "Text" };
    fixture.componentRef.setInput("options", [
      numericOption,
      objectOption,
      textOption,
    ]);
    fixture.detectChanges();
    let currentAutocompleteSuggestions: any[];
    component.autocompleteSuggestedOptions.subscribe(
      (value) => (currentAutocompleteSuggestions = value.map((o) => o.initial)),
    );

    expect(() => component.autocompleteForm.setValue("20")).not.toThrow();
    expect(currentAutocompleteSuggestions).toEqual([numericOption]);
  });

  it("should show name of the selected entity", async () => {
    const child1 = TestEntity.create("First Child");
    const child2 = TestEntity.create("Second Child");
    fixture.componentRef.setInput("options", [child1, child2]);
    fixture.componentRef.setInput("valueMapper", entityToId);

    component.value = child1.getId();
    fixture.detectChanges();

    expect(component.displayText).toBe("First Child");
  });

  it("should use _id and _label as default display/value for options", async () => {
    const option1 = { _id: "1", _label: "First" };
    const option2 = { _id: "2", _label: "Second" };
    fixture.componentRef.setInput("options", [option1, option2]);

    fixture.detectChanges();

    // @ts-ignore
    expect(component._options).toEqual([
      expect.objectContaining({
        asValue: "1",
        asString: "First",
        initial: option1,
      }),
      expect.objectContaining({
        asValue: "2",
        asString: "Second",
        initial: option2,
      }),
    ]);
  });

  it("should have the correct entity selected when it's name is entered", () => {
    const child1 = TestEntity.create("First Child");
    const child2 = TestEntity.create("Second Child");
    fixture.componentRef.setInput("options", [child1, child2]);
    fixture.componentRef.setInput("valueMapper", entityToId);
    fixture.detectChanges();

    component.select({ asValue: child1.getId() } as any);

    expect(component.value).toBe(child1.getId());
  });

  it("should reset if leaving empty autocomplete", () => {
    const first = TestEntity.create("First");
    const second = TestEntity.create("Second");
    fixture.componentRef.setInput("options", [first, second]);
    fixture.componentRef.setInput("valueMapper", entityToId);
    fixture.detectChanges();

    component.select({ asValue: first.getId() } as any);
    expect(component.value).toBe(first.getId());

    component.autocompleteForm.setValue("");
    component.onFocusOut({} as any);

    expect(component.value).toBe(undefined);
  });

  it("should disable the form if the control is disabled", () => {
    component.disabled = false;
    TestBed.tick();
    expect(component.autocompleteForm.disabled).toBe(false);
    component.disabled = true;
    TestBed.tick();
    expect(component.autocompleteForm.disabled).toBe(true);
  });

  it("should initialize the options in multi select mode and keep the panel open while selecting", async () => {
    const autocomplete = await loader.getHarness(MatAutocompleteHarness);
    fixture.componentRef.setInput("options", [0, 1, 2]);
    fixture.componentRef.setInput("multi", true);
    component.value = [0, 1];
    fixture.detectChanges();

    component.showAutocomplete();
    component.autocomplete()!.openPanel();
    const options = await autocomplete.getOptions();
    expect(options).toHaveLength(
      3 +
        // includes a hidden option to enable footer display within the autocomplete panel
        1,
    );

    await options[2].click();
    expect(component.autocomplete()!.panelOpen).toBe(true);
    fixture.detectChanges();
    await options[1].click();

    expect(component.value).toEqual([0, 2]);
    expect(component.autocomplete()!.panelOpen).toBe(true);
  });

  it("should highlight the chips of selected values that are not among the existing values", () => {
    fixture.componentRef.setInput("options", [0, 1, 2]);
    fixture.componentRef.setInput("multi", true);
    fixture.componentRef.setInput("display", "chips");
    component.value = [0, 1];
    const chips = () =>
      Array.from<HTMLElement>(
        fixture.nativeElement.querySelectorAll("mat-chip-row"),
      );
    const isHighlighted = (chip: HTMLElement) =>
      chip.classList.contains("added") && !!chip.querySelector(".added-icon");

    fixture.componentRef.setInput("existingValues", [0]);
    fixture.detectChanges();
    expect(chips().map(isHighlighted)).toEqual([false, true]);

    fixture.componentRef.setInput("existingValues", undefined);
    fixture.detectChanges();
    expect(chips().map(isHighlighted)).toEqual([false, false]);
  });

  it("should not highlight a selected value that has the same id as an existing one but another label", () => {
    fixture.componentRef.setInput("options", [
      { id: "a", label: "New label" },
      { id: "b", label: "B" },
    ]);
    fixture.componentRef.setInput("valueMapper", (option) => option);
    fixture.componentRef.setInput("optionToString", (option) => option.label);
    fixture.componentRef.setInput("multi", true);
    fixture.componentRef.setInput("display", "chips");
    component.value = [
      { id: "a", label: "New label" },
      { id: "b", label: "B" },
    ];
    fixture.componentRef.setInput("existingValues", [
      { id: "a", label: "Old label" },
    ]);
    fixture.detectChanges();

    const chips = Array.from<HTMLElement>(
      fixture.nativeElement.querySelectorAll("mat-chip-row"),
    );
    expect(chips.map((chip) => chip.classList.contains("added"))).toEqual([
      false,
      true,
    ]);
  });

  it("should keep the keyboard navigation on the selected option in multi select mode", async () => {
    const autocomplete = await loader.getHarness(MatAutocompleteHarness);
    fixture.componentRef.setInput("options", ["one", "two", "three"]);
    fixture.componentRef.setInput("multi", true);
    fixture.detectChanges();

    component.showAutocomplete();
    component.autocomplete()!.openPanel();
    const options = await autocomplete.getOptions();
    await options[1].click();
    await fixture.whenStable();

    const keyManager = component.autocomplete()!.autocomplete._keyManager;
    expect(keyManager.activeItem?.value).toEqual(
      expect.objectContaining({ asValue: "two" }),
    );
  });

  it("should close the panel after selecting an option in single select mode", async () => {
    const autocomplete = await loader.getHarness(MatAutocompleteHarness);
    fixture.componentRef.setInput("options", ["one", "two"]);
    fixture.detectChanges();

    component.showAutocomplete();
    component.autocomplete()!.openPanel();
    const options = await autocomplete.getOptions();
    await options[1].click();

    expect(component.value).toBe("two");
    expect(component.autocomplete()!.panelOpen).toBe(false);
  });

  it("should keep value and chips in selection order rather than option order in multi select", async () => {
    const autocomplete = await loader.getHarness(MatAutocompleteHarness);
    fixture.componentRef.setInput("options", [
      "alpha",
      "beta",
      "gamma",
      "delta",
    ]);
    fixture.componentRef.setInput("multi", true);
    fixture.componentRef.setInput("display", "chips");
    component.value = ["delta"];
    fixture.detectChanges();

    const chipLabels = () =>
      Array.from<HTMLElement>(
        fixture.nativeElement.querySelectorAll(".chip-label-text"),
      ).map((el) => el.textContent.trim());

    const clickOption = async (value: string) => {
      const options = await autocomplete.getOptions();
      const index = component
        .autocompleteOptions()
        .findIndex((o) => o.asValue === value);
      await options[index].click();
      fixture.detectChanges();
    };

    component.showAutocomplete();
    component.autocomplete()!.openPanel();
    fixture.detectChanges();

    await clickOption("gamma");
    await clickOption("beta");

    expect(component.value).toEqual(["delta", "gamma", "beta"]);
    expect(chipLabels()).toEqual(["delta", "gamma", "beta"]);

    // unselecting from the dropdown keeps the order of the remaining chips
    await clickOption("gamma");
    expect(component.value).toEqual(["delta", "beta"]);
    expect(chipLabels()).toEqual(["delta", "beta"]);

    // removing a chip keeps the order of the remaining chips as well
    const removeButtons = fixture.nativeElement.querySelectorAll(
      "mat-chip-row button[matChipRemove]",
    );
    removeButtons[1].click();
    fixture.detectChanges();

    expect(component.value).toEqual(["delta"]);
    expect(chipLabels()).toEqual(["delta"]);
  });

  it("should keep initial value order and ignore duplicate values in multi select", () => {
    fixture.componentRef.setInput("options", ["alpha", "beta", "gamma"]);
    fixture.componentRef.setInput("multi", true);
    fixture.componentRef.setInput("display", "chips");
    component.writeValue(["gamma", "alpha", "gamma"]);
    fixture.detectChanges();

    const chipLabels = Array.from<HTMLElement>(
      fixture.nativeElement.querySelectorAll(".chip-label-text"),
    ).map((el) => el.textContent.trim());
    expect(chipLabels).toEqual(["gamma", "alpha"]);
    expect(component.value).toEqual(["gamma", "alpha", "gamma"]);
  });

  it("should close the multi-select dropdown with a Done button and not re-open on blur", () => {
    vi.useFakeTimers();
    try {
      fixture.componentRef.setInput("options", ["one", "two"]);
      fixture.componentRef.setInput("display", "chips");
      fixture.detectChanges();

      component.showAutocomplete();
      component.autocomplete()!.openPanel();
      fixture.detectChanges();
      const doneButtonSelector =
        ".mat-mdc-autocomplete-panel .close-dropdown-button";
      expect(document.querySelector(doneButtonSelector)).toBeNull();

      component.autocomplete()!.closePanel();
      fixture.componentRef.setInput("multi", true);
      fixture.detectChanges();
      component.showAutocomplete();
      component.autocomplete()!.openPanel();
      fixture.detectChanges();
      vi.runAllTimers();

      component.autocompleteForm.setValue("on");
      fixture.detectChanges();

      const doneButton =
        document.querySelector<HTMLButtonElement>(doneButtonSelector);
      expect(doneButton).not.toBeNull();
      expect(doneButton.textContent.trim()).toBe("Done");

      doneButton.click();
      fixture.detectChanges();
      vi.runAllTimers();

      expect(component.autocomplete()!.panelOpen).toBe(false);
      expect(component.isInSearchMode()).toBe(false);
      expect(component.retainSearchValue).toBe("");

      // focusout on the non-search inputs and later blur of the search input must not reopen search mode
      const searchInputEl = component.inputElement()!._elementRef.nativeElement;
      const otherInputs = Array.from<HTMLInputElement>(
        fixture.nativeElement.querySelectorAll("input"),
      ).filter((el) => el !== searchInputEl);
      expect(otherInputs.length).toBeGreaterThan(0);
      otherInputs.forEach((el) =>
        el.dispatchEvent(new FocusEvent("focusout", { bubbles: true })),
      );
      component.onFocusOut({ relatedTarget: null } as FocusEvent);
      fixture.detectChanges();
      vi.runAllTimers();

      expect(component.isInSearchMode()).toBe(false);
      expect(component.autocomplete()!.panelOpen).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("should keep the typed search text when the options change while the dropdown is open", () => {
    vi.useFakeTimers();
    try {
      fixture.componentRef.setInput("options", ["apple", "banana"]);
      fixture.detectChanges();
      component.showAutocomplete();
      component.autocomplete()!.openPanel();
      vi.runAllTimers();
      const emitted: string[] = [];
      component.searchTextChange.subscribe((text) => emitted.push(text));
      const searchInput = component.inputElement()!._elementRef
        .nativeElement as HTMLInputElement;
      searchInput.value = "ap";
      searchInput.dispatchEvent(new Event("input"));
      searchInput.setSelectionRange(2, 2);

      fixture.componentRef.setInput("options", ["apple", "apricot", "banana"]);
      fixture.detectChanges();
      vi.runAllTimers();

      expect(searchInput.value).toBe("ap");
      // the cursor stays where it was, so the next key typed is added to the text
      expect(searchInput.selectionStart).toBe(2);
      expect(component.autocompleteOptions().map((o) => o.asString)).toEqual([
        "apple",
        "apricot",
      ]);
      expect(emitted).not.toContain("");
    } finally {
      vi.useRealTimers();
    }
  });

  it("should keep the typed filter and update the checkboxes while selecting multiple options", async () => {
    const autocomplete = await loader.getHarness(MatAutocompleteHarness);
    fixture.componentRef.setInput("options", ["apple", "apricot", "banana"]);
    fixture.componentRef.setInput("multi", true);
    fixture.detectChanges();

    component.showAutocomplete();
    component.autocomplete()!.openPanel();
    component.autocompleteForm.setValue("ap");
    fixture.detectChanges();

    const options = await autocomplete.getOptions();
    await options[0].click();
    fixture.detectChanges();

    expect(component.value).toEqual(["apple"]);
    expect(component.autocompleteForm.value).toBe("ap");
    expect(checkedOptionStates()).toEqual([true, false]);

    // selecting takes the focus out of the search input, which must not end the search mode
    component.onFocusOut({ relatedTarget: null } as FocusEvent);
    expect(component.isInSearchMode()).toBe(true);

    await options[1].click();
    fixture.detectChanges();

    expect(component.value).toEqual(["apple", "apricot"]);
    expect(checkedOptionStates()).toEqual([true, true]);
  });

  it("should offer the displayed selection for overwriting when typing a filter after selecting", async () => {
    const autocomplete = await loader.getHarness(MatAutocompleteHarness);
    fixture.componentRef.setInput("options", ["one", "two"]);
    fixture.componentRef.setInput("multi", true);
    fixture.detectChanges();

    component.showAutocomplete();
    component.autocomplete()!.openPanel();
    const options = await autocomplete.getOptions();
    await options[0].click();
    await fixture.whenStable();

    // the search input doubles as the display of the selection, so it has to be updated ...
    const searchInput = component.inputElement()!._elementRef
      .nativeElement as HTMLInputElement;
    expect(component.autocompleteForm.value).toBe("one");
    // ... and its text selected, so the user can type a filter without deleting it first
    expect(searchInput.selectionStart).toBe(0);
    expect(searchInput.selectionEnd).toBe("one".length);
  });

  it("should close the panel and clear the filter when creating a new option in multi select mode", async () => {
    const createOptionMock = vi.fn().mockResolvedValue("new option");
    fixture.componentRef.setInput("createOption", createOptionMock);
    fixture.componentRef.setInput("options", ["existing"]);
    fixture.componentRef.setInput("multi", true);
    fixture.componentRef.setInput("display", "chips");
    fixture.detectChanges();

    component.showAutocomplete();
    component.autocomplete()!.openPanel();
    const closePanelSpy = vi.spyOn(component.autocomplete(), "closePanel");
    component.autocompleteForm.setValue("new option");

    component.select("new option");
    await fixture.whenStable();

    expect(closePanelSpy).toHaveBeenCalled();
    expect(component.value).toEqual(["new option"]);
    // dropdown is open again to continue selecting, with all options available
    expect(component.autocomplete()!.panelOpen).toBe(true);
    expect(component.autocompleteForm.value).toBe("");
  });

  it("should switch the input when focusing in multi select mode", () => {
    vi.useFakeTimers();
    try {
      fixture.componentRef.setInput("multi", true);
      fixture.componentRef.setInput("options", [
        "some",
        "values",
        "and",
        "other",
        "options",
      ]);
      component.value = ["some", "values"];
      fixture.detectChanges();
      expect(component.displayText).toBe("some, values");

      component.showAutocomplete();
      expect(component.autocompleteForm.value).toBe("some, values");
      expect(component.isInSearchMode()).toBe(true);

      component.onFocusOut({} as any);
      vi.runAllTimers();

      expect(component.displayText).toBe("some, values");
      expect(component.isInSearchMode()).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("should update the error state if the form is invalid", () => {
    testControl.setValidators([Validators.required]);
    testControl.setValue(null);
    component.ngDoCheck();

    expect(component.errorState).toBe(false);

    testControl.markAsTouched();
    component.ngDoCheck();

    expect(component.errorState).toBe(true);
  });

  it("should create new option", async () => {
    const createOptionMock = vi.fn();

    fixture.componentRef.setInput("createOption", createOptionMock);
    const newOption = "new option";
    fixture.componentRef.setInput("options", genders);
    const initialValue = genders[0].id;
    component.value = initialValue;
    fixture.componentRef.setInput("valueMapper", (o) => o.id);

    fixture.detectChanges();

    component.showAutocomplete();
    component.autocompleteForm.setValue(newOption);

    // decline creating new option
    createOptionMock.mockResolvedValue(undefined);
    component.select(newOption);

    await fixture.whenStable();
    expect(createOptionMock).toHaveBeenCalled();
    expect(component.value).toEqual(initialValue);

    // successfully add new option
    createOptionMock.mockClear();
    createOptionMock.mockResolvedValue({ id: newOption, label: newOption });
    component.select(newOption);

    await fixture.whenStable();
    expect(createOptionMock).toHaveBeenCalled();
    expect(component.value).toEqual(newOption);
  });

  it("should create new option from createOptions config", async () => {
    const createOptionMock = vi.fn();
    const newOption = "new option";

    fixture.componentRef.setInput("createOptions", [
      { label: "Gender", create: createOptionMock },
    ]);
    fixture.componentRef.setInput("options", genders);
    fixture.componentRef.setInput("valueMapper", (o) => o.id);
    fixture.detectChanges();

    component.showAutocomplete();
    component.autocompleteForm.setValue(newOption);

    createOptionMock.mockResolvedValue({ id: newOption, label: newOption });
    component.select({
      __createOptionConfig: component.createOptions()[0],
      __input: newOption,
    } as any);

    await fixture.whenStable();
    expect(createOptionMock).toHaveBeenCalledWith(newOption);
    expect(component.value).toEqual(newOption);
  });

  it("should realign the panel on resize while open", async () => {
    vi.useFakeTimers();
    try {
      fixture.componentRef.setInput("options", ["one", "two"]);
      fixture.detectChanges();
      component.showAutocomplete();
      component.autocomplete()!.openPanel();
      fixture.detectChanges();

      const updatePanelWidthSpy = vi.spyOn(component, "updatePanelWidth");
      const updatePositionSpy = vi.spyOn(
        component.autocomplete(),
        "updatePosition",
      );
      updatePanelWidthSpy.mockClear();
      updatePositionSpy.mockClear();

      window.dispatchEvent(new Event("resize"));
      vi.advanceTimersByTime(100);
      await fixture.whenStable();

      expect(component.autocomplete()!.panelOpen).toBe(true);
      expect(updatePanelWidthSpy).toHaveBeenCalled();
      expect(updatePositionSpy).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
