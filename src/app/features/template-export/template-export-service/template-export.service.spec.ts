import { TestBed } from "@angular/core/testing";

import { TemplateExportService } from "./template-export.service";
import { MatDialog } from "@angular/material/dialog";
import { TemplateExportSelectionDialogComponent } from "../template-export-selection-dialog/template-export-selection-dialog.component";
import { BackendFeatureFlagsService } from "#src/app/utils/backend-feature-flags.service";
import { TestEntity } from "../../../utils/test-utils/TestEntity";
import type { Mock } from "vitest";

type MatDialogMock = {
  open: Mock;
};

describe("TemplateExportService", () => {
  let service: TemplateExportService;
  let mockDialog: MatDialogMock;
  let mockFeatures: { isEnabled: Mock };

  beforeEach(() => {
    mockDialog = {
      open: vi.fn().mockName("MatDialog.open"),
    };
    mockFeatures = { isEnabled: vi.fn().mockName("isEnabled") };

    TestBed.configureTestingModule({
      providers: [
        { provide: MatDialog, useValue: mockDialog },
        { provide: BackendFeatureFlagsService, useValue: mockFeatures },
      ],
    });
    service = TestBed.inject(TemplateExportService);
  });

  it("should open dialog with given entity", async () => {
    const data = new TestEntity();
    const result = await service.generateFile(data);

    expect(mockDialog.open).toHaveBeenCalledWith(
      TemplateExportSelectionDialogComponent,
      expect.objectContaining({ data: data }),
    );
    expect(result).toBe(true);
  });

  it("should open dialog with an array payload for bulk input", async () => {
    const entities = [new TestEntity("a"), new TestEntity("b")];
    const result = await service.generateFile(entities);

    expect(mockDialog.open).toHaveBeenCalledWith(
      TemplateExportSelectionDialogComponent,
      expect.objectContaining({ data: entities }),
    );
    expect(result).toBe(true);
  });

  it.each([true, false])(
    "should tell if the export feature of the backend is enabled: %s",
    async (enabled) => {
      mockFeatures.isEnabled.mockResolvedValue(enabled);

      expect(await service.isExportServerEnabled()).toBe(enabled);
      expect(mockFeatures.isEnabled).toHaveBeenCalledWith("export");
    },
  );
});
