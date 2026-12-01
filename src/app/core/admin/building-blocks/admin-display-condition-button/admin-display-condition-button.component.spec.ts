import { ComponentFixture, TestBed } from "@angular/core/testing";
import { MatDialog } from "@angular/material/dialog";
import { FontAwesomeTestingModule } from "@fortawesome/angular-fontawesome/testing";
import { NoopAnimationsModule } from "@angular/platform-browser/animations";
import { AdminDisplayConditionButtonComponent } from "./admin-display-condition-button.component";
import { ConditionEditorDialogComponent } from "../../../common-components/condition-editor-dialog/condition-editor-dialog.component";
import { mockMatDialogRef } from "#src/app/utils/test-utils/dialog-mocks";
import { TestEntity } from "#src/app/utils/test-utils/TestEntity";

describe("AdminDisplayConditionButtonComponent", () => {
  let fixture: ComponentFixture<AdminDisplayConditionButtonComponent>;
  let openDialog: ReturnType<typeof vi.fn>;
  let emitted: unknown[];

  function setup(inputs: Record<string, unknown>, dialogResult?: unknown) {
    openDialog = vi.fn().mockReturnValue(mockMatDialogRef(dialogResult));
    TestBed.configureTestingModule({
      imports: [
        AdminDisplayConditionButtonComponent,
        FontAwesomeTestingModule,
        NoopAnimationsModule,
      ],
      providers: [{ provide: MatDialog, useValue: { open: openDialog } }],
    });
    fixture = TestBed.createComponent(AdminDisplayConditionButtonComponent);
    emitted = [];
    fixture.componentInstance.conditionChange.subscribe((c) => emitted.push(c));
    for (const [name, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
  }

  const button = (): HTMLButtonElement =>
    fixture.nativeElement.querySelector("button");

  it.each([
    { condition: undefined, accent: false },
    { condition: null, accent: false },
    { condition: { name: "x" }, accent: true },
  ])(
    "should only highlight the button in the accent color while a condition is configured (condition: $condition)",
    ({ condition, accent }) => {
      setup({ condition });

      expect(button().classList.contains("mat-accent")).toBe(accent);
    },
  );

  it.each([
    { condition: undefined, text: "Create Display Condition" },
    { condition: { name: "x" }, text: "Edit Display Condition" },
  ])(
    "should name the action by whether a condition exists (condition: $condition)",
    ({ condition, text }) => {
      setup({ condition });

      expect(button().textContent.trim()).toBe(text);
    },
  );

  it("should open the editor with the entity type and current condition", () => {
    const condition = { $or: [{ name: "shown" }] };
    setup({ entityType: TestEntity, condition });

    button().click();

    expect(openDialog).toHaveBeenCalledWith(
      ConditionEditorDialogComponent,
      expect.objectContaining({
        data: expect.objectContaining({
          entityConstructor: TestEntity,
          conditions: condition,
          explanation: expect.stringContaining("This field is shown"),
        }),
      }),
    );
  });

  it.each([
    { dialogResult: { name: "x" }, expected: [{ name: "x" }] },
    { dialogResult: null, expected: [null] },
    // `undefined` means the dialog was cancelled
    { dialogResult: undefined, expected: [] },
  ])(
    "should emit the condition chosen in the editor, but nothing if cancelled (dialog result: $dialogResult)",
    ({ dialogResult, expected }) => {
      setup({ condition: { name: "old" } }, dialogResult);

      button().click();

      expect(emitted).toEqual(expected);
    },
  );
});
