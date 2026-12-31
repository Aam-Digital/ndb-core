import { TestBed } from "@angular/core/testing";
import { EntitySchemaService } from "../../../core/entity/schema/entity-schema.service";
import { TestEntity } from "../../../utils/test-utils/TestEntity";
import { ChangeEvent, FileDetails } from "../change-history.types";
import { RecordDiffComponent } from "./record-diff.component";

describe("RecordDiffComponent", () => {
  function fileRow(from: FileDetails, to: FileDetails) {
    TestBed.configureTestingModule({
      imports: [RecordDiffComponent],
      providers: [{ provide: EntitySchemaService, useValue: {} }],
    });
    const fixture = TestBed.createComponent(RecordDiffComponent);
    fixture.componentRef.setInput("entityType", TestEntity);
    fixture.componentRef.setInput("event", {
      operation: "update",
      fileAction: "fileReplaced",
      changes: [{ field: "consent", from, to }],
    } as ChangeEvent);
    return fixture.componentInstance.rows()[0];
  }

  it("should describe a file by its type and size in a readable unit", () => {
    const row = fileRow(undefined, {
      content_type: "application/pdf",
      length: 2_450_000,
      digest: "md5-a",
    });

    expect(row).toMatchObject({ hasFrom: false, hasTo: true });
    expect(row.newFile).toMatch(/^application\/pdf, 2[.,]5\sMB$/);
  });

  it("should not leave a replaced file blank if only its content differs", () => {
    const row = fileRow({ digest: "md5-a" }, { digest: "md5-b" });

    expect(row.oldFile).toBeTruthy();
    expect(row.newFile).toBe(row.oldFile);
  });
});
