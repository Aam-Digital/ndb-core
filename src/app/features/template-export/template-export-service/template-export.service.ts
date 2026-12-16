import { Logging } from "#src/app/core/logging/logging.service";
import { environment } from "#src/environments/environment";
import { HttpClient } from "@angular/common/http";
import { Injectable, inject } from "@angular/core";
import { MatDialog } from "@angular/material/dialog";
import { catchError, firstValueFrom, map, of } from "rxjs";
import { Entity } from "../../../core/entity/model/entity";
import { TemplateExportSelectionDialogComponent } from "../template-export-selection-dialog/template-export-selection-dialog.component";
import { BackendFeatureFlagsService } from "#src/app/utils/backend-feature-flags.service";

/**
 * Triggers a user flow to
 * generate files based on a file template from an entity.
 */
@Injectable({
  providedIn: "root",
})
export class TemplateExportService {
  private dialog = inject(MatDialog);
  private readonly backendFeatures = inject(BackendFeatureFlagsService);

  /**
   * Open a dialog for the user to select a template and generate a file from it
   * for the given entity, or for each entity in an array (bulk mode).
   * @param entity The entity (or array of entities) providing data for the template
   * @return Boolean whether the action was successfully triggered
   */
  async generateFile(entity: Entity | Entity[]): Promise<boolean> {
    this.dialog.open(TemplateExportSelectionDialogComponent, { data: entity });

    return true;
  }

  isExportServerEnabled(): Promise<boolean> {
    return this.backendFeatures.isEnabled("export");
  }
}
