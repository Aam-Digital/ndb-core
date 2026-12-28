import { FormFieldConfig } from "#src/app/core/common-components/entity-form/FormConfig";
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  OnInit,
  signal,
  ViewChild,
} from "@angular/core";
import { ReactiveFormsModule } from "@angular/forms";
import { MatButtonModule } from "@angular/material/button";
import { MatFormFieldControl } from "@angular/material/form-field";
import { MatInputModule } from "@angular/material/input";
import { MatTooltipModule } from "@angular/material/tooltip";
import { distinctUntilChanged, startWith } from "rxjs/operators";
import { AlertService } from "../../../core/alerts/alert.service";
import { CustomFormControlDirective } from "../../../core/common-components/basic-autocomplete/custom-form-control.directive";
import { FaDynamicIconComponent } from "../../../core/common-components/fa-dynamic-icon/fa-dynamic-icon.component";
import { DynamicComponent } from "../../../core/config/dynamic-components/dynamic-component.decorator";
import { EditComponent } from "../../../core/entity/entity-field-edit/dynamic-edit/edit-component.interface";
import { EntityMapperService } from "../../../core/entity/entity-mapper/entity-mapper.service";
import { Entity } from "../../../core/entity/model/entity";
import { Logging } from "../../../core/logging/logging.service";
import { NotAvailableOfflineError } from "../../../core/session/not-available-offline.error";
import { SyncFailedError } from "../../../core/database/pouchdb/synced-pouch-database";
import { isConnectivityError } from "../../../core/logging/error-classification";
import { NAVIGATOR_TOKEN } from "../../../utils/di-tokens";
import { FileService } from "../file.service";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";

/**
 * This component should be used as a `editComponent` when a property should store files.
 * It allows to show, upload and remove files.
 */
@DynamicComponent("EditFile")
@Component({
  selector: "app-edit-file",
  templateUrl: "./edit-file.component.html",
  styleUrls: [
    "./edit-file.component.scss",
    "../../../core/entity/entity-field-edit/dynamic-edit/dynamic-edit.component.scss",
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatInputModule,
    ReactiveFormsModule,
    MatTooltipModule,
    MatButtonModule,
    FaDynamicIconComponent,
  ],
  providers: [{ provide: MatFormFieldControl, useExisting: EditFileComponent }],
})
export class EditFileComponent
  extends CustomFormControlDirective<string>
  implements OnInit, EditComponent
{
  protected fileService = inject(FileService);
  private alertService = inject(AlertService);
  private entityMapper = inject(EntityMapperService);
  protected navigator = inject<Navigator>(NAVIGATOR_TOKEN);
  private destroyRef = inject(DestroyRef);

  entity = input<Entity>();
  formFieldConfig = input<FormFieldConfig>();

  @ViewChild("fileUpload") fileUploadInput: ElementRef<HTMLInputElement>;
  /** The file chosen by the user, uploaded when the form is saved (i.e. the control disabled). */
  private selectedFile: File;
  /** Whether the user removed the file, deleted when the form is saved (i.e. the control disabled). */
  private removeClicked = false;
  /**
   * Counts the times the form was saved or cancelled (i.e. the control disabled),
   * so that a file still being processed (e.g. a photo being resized) can be ignored if its edit session has ended.
   */
  protected editSessionsEnded = 0;
  /** True while this component itself sets the control value from a user action. */
  private isSettingValueFromUserAction = false;
  initialValue: string;
  readonly isControlEnabled = signal<boolean>(false);
  readonly hasControlValue = signal<boolean>(false);

  /**
   * The accepted file types for file selection dialog.
   * If not defined, allows any file.
   */
  acceptedFileTypes: string = "*";

  ngOnInit() {
    this.initialValue = this.formControl.value;
    this.isControlEnabled.set(this.formControl.enabled);
    this.hasControlValue.set(!!this.formControl.value);

    this.acceptedFileTypes =
      this.formFieldConfig()?.additional?.acceptedFileTypes ??
      this.acceptedFileTypes;

    this.formControl.statusChanges
      .pipe(
        startWith(this.formControl.status),
        distinctUntilChanged(),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((status) => {
        this.isControlEnabled.set(this.formControl.enabled);
        if (status !== "DISABLED" || this.isFormBeingEdited()) {
          // only this field was disabled (e.g. hidden by its display condition): not a save
          return;
        }
        this.editSessionsEnded++;

        if (
          this.selectedFile &&
          this.selectedFile.name === this.formControl.value
        ) {
          this.saveNewFile(this.selectedFile);
        } else if (
          this.removeClicked &&
          !this.formControl.value &&
          !!this.initialValue
        ) {
          this.deleteExistingFile();
        } else {
          this.resetFile();
        }
      });

    this.formControl.valueChanges
      .pipe(
        startWith(this.formControl.value),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((value) => {
        this.hasControlValue.set(!!value);
        if (this.isValueSetFromOutside()) {
          this.discardPendingChange();
        }
      });
  }

  /**
   * Template method to allow easy override of mapping the initialValue from the formControl.
   * @protected
   */
  protected setInitialValue() {}

  async onFileSelected(file: File) {
    // directly reset input so subsequent selections with the same name also trigger the change event
    this.fileUploadInput.nativeElement.value = "";
    if (this.formControl.disabled) {
      // the form was saved or cancelled while the file was still being processed (e.g. resizing a photo)
      return;
    }
    this.selectedFile = file;
    this.setValueFromUserAction(file.name);
  }

  private setValueFromUserAction(value: string | undefined) {
    this.isSettingValueFromUserAction = true;
    try {
      this.formControl.markAsDirty();
      this.formControl.setValue(value);
    } finally {
      this.isSettingValueFromUserAction = false;
    }
  }

  /**
   * Whether the value changed without a user action in this component while the form is being edited,
   * e.g. the form being reset to the saved value when the user clicks "Cancel",
   * and also the value change emitted when the form is enabled by clicking "Edit" (nothing is pending at that point).
   *
   * (Saving the form only disables it, which also emits a value change, but with the form already disabled.)
   */
  private isValueSetFromOutside(): boolean {
    return this.isFormBeingEdited() && !this.isSettingValueFromUserAction;
  }

  /**
   * Whether the form holding this field is in edit mode.
   * Save and "Cancel" disable the whole form, while a display condition hiding this field only disables its control.
   */
  private isFormBeingEdited(): boolean {
    return (this.formControl.parent ?? this.formControl).enabled;
  }

  /**
   * The user's pending file change no longer applies if the value was set from outside.
   * Otherwise, after a "Cancel" resetting the value to the saved file name,
   * a newly selected file with the same name would be uploaded when the control is disabled.
   */
  private discardPendingChange() {
    this.selectedFile = undefined;
    this.removeClicked = false;
  }

  protected saveNewFile(file: File) {
    const entity = this.entity();
    const formFieldConfig = this.formFieldConfig();
    if (!entity || !formFieldConfig) {
      return;
    }
    // no client-side size check here - the limit is enforced by the deployment's
    // reverse proxy, so an oversized file can only be rejected once uploaded
    // (see handleError's 413 branch)
    this.fileService.uploadFile(file, entity, formFieldConfig.id).subscribe({
      error: (err) => this.handleError(err),
      complete: () => {
        this.initialValue = this.formControl.value;
        this.selectedFile = undefined;
      },
    });
  }

  private handleError(err) {
    let errorMessage: string;
    if (err?.status === 413) {
      errorMessage = $localize`:File Upload Error Message:File too large. Usually files up to 5 MB are supported (or your system administrator's custom limit).`;
    } else if (err instanceof NotAvailableOfflineError) {
      errorMessage = $localize`:File Upload Error Message:Changes to file attachments are not available offline.`;
    } else if (isConnectivityError(err)) {
      // a request that never reached the server (e.g. a mobile connection dropping
      // mid-upload) is a transient condition of the network, not a defect - it is
      // reported to the user but deliberately not to remote monitoring
      errorMessage = $localize`:File Upload Error Message:Upload was interrupted. Please check your internet connection and try again.`;
    } else {
      // a failed sync before the upload is already logged by the sync itself
      if (!(err instanceof SyncFailedError)) {
        Logging.error("Failed to update file", err);
      }
      errorMessage = $localize`:File Upload Error Message:Failed to update file attachment. Please try again.`;
    }
    this.alertService.addDanger(errorMessage);

    return this.revertEntityChanges();
  }

  private async revertEntityChanges() {
    const entity = this.entity();
    const formFieldConfig = this.formFieldConfig();
    if (!entity || !formFieldConfig) {
      this.resetFile();
      return;
    }
    // ensure we have latest _rev of entity
    const loadedEntity = await this.entityMapper.load(
      entity.getConstructor(),
      entity.getId(),
    );

    // Reset entity to how it was before
    loadedEntity[formFieldConfig.id] = this.initialValue;
    this.formControl.setValue(this.initialValue);

    await this.entityMapper.save(loadedEntity);

    this.resetFile();
  }

  formClicked() {
    if (this.initialValue && this.formControl.value === this.initialValue) {
      this.showFile();
    } else {
      if (this.formControl.enabled) {
        this.fileUploadInput.nativeElement.click();
      }
    }
  }

  showFile() {
    const entity = this.entity();
    const formFieldConfig = this.formFieldConfig();
    if (this.initialValue && this.formControl.value === this.initialValue) {
      if (!entity || !formFieldConfig) {
        return;
      }
      this.fileService.showFile(entity, formFieldConfig.id);
    }
  }

  delete() {
    this.selectedFile = undefined;
    // remove is only necessary if an initial value was set
    this.removeClicked = true;
    this.setValueFromUserAction(undefined);
  }

  protected deleteExistingFile() {
    const entity = this.entity();
    const formFieldConfig = this.formFieldConfig();
    if (!entity || !formFieldConfig) {
      return;
    }
    this.fileService.removeFile(entity, formFieldConfig.id).subscribe({
      error: (err) => this.handleError(err),
      complete: () => {
        this.alertService.addInfo(
          $localize`:Message for user:File "${this.initialValue}" deleted`,
        );
        this.initialValue = undefined;
        this.removeClicked = false;
      },
    });
  }

  protected resetFile() {
    this.selectedFile = undefined;
  }
}
