import { ComponentFixture, TestBed } from "@angular/core/testing";
import { By } from "@angular/platform-browser";
import { CdkDropList } from "@angular/cdk/drag-drop";
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogRef,
} from "@angular/material/dialog";
import { ConfirmationDialogService } from "#src/app/core/common-components/confirmation-dialog/confirmation-dialog.service";
import { MockedTestingModule } from "#src/app/utils/mocked-testing.module";
import {
  ConfirmationDialogMock,
  MatDialogMock,
  MatDialogRefMock,
  mockConfirmationDialog,
  mockMatDialog,
  mockMatDialogRef,
} from "#src/app/utils/test-utils/dialog-mocks";
import {
  SchemaEmbedColumnsDialogComponent,
  SchemaEmbedColumnsDialogData,
} from "./schema-embed-columns-dialog.component";

describe("SchemaEmbedColumnsDialogComponent", () => {
  let fixture: ComponentFixture<SchemaEmbedColumnsDialogComponent>;
  let dialogRef: MatDialogRefMock;
  let fieldDialog: MatDialogMock;
  let confirmation: ConfirmationDialogMock;

  const existingColumns = {
    documentType: { dataType: "string", label: "Document Type" },
  };

  async function createComponent(data: SchemaEmbedColumnsDialogData) {
    dialogRef = mockMatDialogRef();
    fieldDialog = mockMatDialog();
    confirmation = mockConfirmationDialog();

    await TestBed.configureTestingModule({
      imports: [
        SchemaEmbedColumnsDialogComponent,
        MockedTestingModule.withState(),
      ],
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: dialogRef },
        { provide: ConfirmationDialogService, useValue: confirmation },
      ],
    })
      .overrideProvider(MatDialog, { useValue: fieldDialog })
      .compileComponents();

    fixture = TestBed.createComponent(SchemaEmbedColumnsDialogComponent);
    fixture.detectChanges();
  }

  /** click the button with the given visible text or accessible name */
  async function click(label: string) {
    const buttons: HTMLButtonElement[] = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll("button"),
    );
    const button = buttons.find(
      (b) =>
        b.textContent.includes(label) || b.getAttribute("aria-label") === label,
    );
    button.click();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it("stores the added columns in the order they are listed, keyed by their id", async () => {
    await createComponent({ columns: null });
    fieldDialog.open
      .mockReturnValueOnce(
        mockMatDialogRef({ id: "documentType", dataType: "string" }),
      )
      .mockReturnValueOnce(
        mockMatDialogRef({ id: "issueDate", dataType: "date" }),
      );

    await click("Add column");
    await click("Add column");
    await click("Apply");

    expect(dialogRef.close).toHaveBeenCalledWith({
      columns: {
        // the id is the key, so it is not repeated inside the column
        documentType: { dataType: "string" },
        issueDate: { dataType: "date" },
      },
    });
  });

  it("closes without a result when cancelled, so that the columns are not overwritten", async () => {
    await createComponent({ columns: existingColumns });

    await click("Cancel");

    // `mat-dialog-close` closes with its own (empty) value, which must not look like columns
    expect(dialogRef.close).not.toHaveBeenCalledWith(
      expect.objectContaining({ columns: expect.anything() }),
    );
  });

  it("cannot be applied without a column, which would leave the table unusable", async () => {
    await createComponent({ columns: null });

    await click("Apply");

    expect(dialogRef.close).not.toHaveBeenCalled();
  });

  it("keeps a column that the user does not confirm removing", async () => {
    await createComponent({ columns: existingColumns });
    confirmation.getConfirmation.mockResolvedValue(false);

    await click("Remove this column");
    await click("Apply");

    expect(dialogRef.close).toHaveBeenCalledWith({ columns: existingColumns });
  });

  it.each([
    // a type the editor does not offer has no name for admins, where "any" would say nothing
    ["date", "date"],
    ["date-only", "date"],
  ])("names a column of type %j as %j", async (dataType, expected) => {
    await createComponent({ columns: { issued: { dataType } } });

    expect(fixture.nativeElement.textContent).toContain(expected);
    expect(fixture.nativeElement.textContent).not.toContain("any");
  });

  it("stores the columns in the order they were dragged into", async () => {
    await createComponent({
      columns: {
        documentType: { dataType: "string", label: "Document Type" },
        issueDate: { dataType: "date", label: "Issue Date" },
      },
    });

    fixture.debugElement
      .query(By.directive(CdkDropList))
      .triggerEventHandler("cdkDropListDropped", {
        previousIndex: 1,
        currentIndex: 0,
      });
    fixture.detectChanges();
    await click("Apply");

    expect(Object.keys(dialogRef.close.mock.calls[0][0].columns)).toEqual([
      "issueDate",
      "documentType",
    ]);
  });

  it("replaces only the edited column, keeping the others", async () => {
    await createComponent({
      columns: {
        ...existingColumns,
        issueDate: { dataType: "date", label: "Issue Date" },
      },
    });
    fieldDialog.open.mockReturnValue(
      mockMatDialogRef({ id: "documentType", dataType: "long-text" }),
    );

    await click("Edit this column");
    await click("Apply");

    expect(dialogRef.close).toHaveBeenCalledWith({
      columns: {
        documentType: { dataType: "long-text" },
        issueDate: { dataType: "date", label: "Issue Date" },
      },
    });
  });

  it("cannot be changed while the columns are only displayed", async () => {
    await createComponent({ columns: existingColumns, readonly: true });

    const buttons: HTMLButtonElement[] = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll("button"),
    );
    const enabled = buttons
      .filter((b) => !b.disabled)
      .map((b) => b.textContent);

    // only closing the popup is left
    expect(enabled.join()).not.toContain("Apply");
    expect(enabled.join()).toContain("Cancel");
  });

  it("gives the field editor the other columns as its schema, so that ids and labels stay unique", async () => {
    await createComponent({ columns: existingColumns });

    await click("Add column");

    const { entityType } = fieldDialog.open.mock.calls[0][1].data;
    expect(Array.from(entityType.schema.keys())).toEqual(["documentType"]);
  });
});
