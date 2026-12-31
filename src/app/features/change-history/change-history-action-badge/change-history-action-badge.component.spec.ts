import { TestBed } from "@angular/core/testing";
import { FILE_ACTION_LABELS, OPERATION_LABELS } from "../change-history.types";
import { AuditRecord } from "../model/audit-record";
import { ChangeHistoryActionBadgeComponent } from "./change-history-action-badge.component";

describe("ChangeHistoryActionBadgeComponent", () => {
  function badgeOfRow(database: string, diff: AuditRecord["diff"]) {
    const record = Object.assign(new AuditRecord(), {
      operation: "update",
      database,
      diff,
    });
    const fixture = TestBed.createComponent(ChangeHistoryActionBadgeComponent);
    fixture.componentRef.setInput("entity", record);
    fixture.componentRef.setInput("value", record.operation);
    return fixture.componentInstance.meta().label;
  }

  it("should tell a file change from a change of the record in a table row", () => {
    const diff = { consent: [{ length: 14 }] };

    expect(badgeOfRow("app-attachments", diff)).toBe(
      FILE_ACTION_LABELS.fileUploaded,
    );
    expect(badgeOfRow("app", diff)).toBe(OPERATION_LABELS.update);
  });
});
