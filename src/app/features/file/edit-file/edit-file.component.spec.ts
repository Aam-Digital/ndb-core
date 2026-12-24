import { ComponentFixture, TestBed } from "@angular/core/testing";

import { HttpErrorResponse } from "@angular/common/http";
import { FormControl, FormGroup } from "@angular/forms";
import { NoopAnimationsModule } from "@angular/platform-browser/animations";
import { FontAwesomeTestingModule } from "@fortawesome/angular-fontawesome/testing";
import { Entity } from "app/core/entity/model/entity";
import { of, Subject } from "rxjs";
import { AlertService } from "../../../core/alerts/alert.service";
import { EntityMapperService } from "../../../core/entity/entity-mapper/entity-mapper.service";
import { EntitySchemaService } from "../../../core/entity/schema/entity-schema.service";
import { Logging } from "../../../core/logging/logging.service";
import { SyncFailedError } from "../../../core/database/pouchdb/synced-pouch-database";
import { NAVIGATOR_TOKEN } from "../../../utils/di-tokens";
import { FileFieldConfig } from "../file.datatype";
import { FileService } from "../file.service";
import { EditFileComponent } from "./edit-file.component";
import { toTypedHttpError } from "../../../utils/typed-http-error.interceptor";

describe("EditFileComponent", () => {
  let component: EditFileComponent;
  let fixture: ComponentFixture<EditFileComponent>;
  let mockFileService: any;
  let mockAlertService: any;
  let mockEntityMapper: any;

  const file = new File([], "test.file");

  beforeEach(async () => {
    mockFileService = {
      uploadFile: vi.fn(),
      showFile: vi.fn(),
      removeFile: vi.fn(),
    };
    mockAlertService = {
      addDanger: vi.fn(),
      addInfo: vi.fn(),
    };
    mockEntityMapper = {
      save: vi.fn(),
      load: vi.fn(),
    };
    await TestBed.configureTestingModule({
      imports: [
        EditFileComponent,
        FontAwesomeTestingModule,
        NoopAnimationsModule,
      ],
      providers: [
        EntitySchemaService,
        { provide: AlertService, useValue: mockAlertService },
        { provide: FileService, useValue: mockFileService },
        { provide: EntityMapperService, useValue: mockEntityMapper },
        { provide: NAVIGATOR_TOKEN, useValue: { onLine: true } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(EditFileComponent);
    component = fixture.componentInstance;
  });

  it("should use acceptedFileTypes from field config", () => {
    setupComponent();
    fixture.componentRef.setInput("formFieldConfig", {
      id: "testProp",
      dataType: "file",
      additional: { acceptedFileTypes: ".png" } as FileFieldConfig,
    });

    component.ngOnInit();

    expect(component.acceptedFileTypes).toBe(".png");
  });

  it("should not upload a file that was selected but the process was canceled", () => {
    setupComponent();
    component.formControl.enable();

    component.onFileSelected(file);
    expect(component.formControl.value).toEqual(file.name);
    cancelForm();

    expect(component.formControl.value).toEqual(null);
    expect(mockFileService.uploadFile).not.toHaveBeenCalled();
  });

  it("should not remove or upload a file if a file was selected and then removed and then canceled", () => {
    setupComponent();
    component.formControl.enable();

    component.onFileSelected(file);
    expect(component.formControl.value).toEqual(file.name);

    component.delete();

    cancelForm();

    expect(component.formControl.value).toEqual(null);
    expect(mockFileService.uploadFile).not.toHaveBeenCalled();
    expect(mockFileService.removeFile).not.toHaveBeenCalled();
  });

  it("should not remove or upload a file if a file was selected, replaced and canceled", () => {
    setupComponent();
    component.formControl.enable();

    component.onFileSelected(file);
    expect(component.formControl.value).toEqual(file.name);

    const otherFile = new File([], "other.file");
    component.onFileSelected(otherFile);
    expect(component.formControl.value).toEqual("other.file");

    cancelForm();

    expect(component.formControl.value).toEqual(null);
    expect(mockFileService.uploadFile).not.toHaveBeenCalled();
    expect(mockFileService.removeFile).not.toHaveBeenCalled();
  });

  it("should upload a file if a new file was selected and the form saved", () => {
    setupComponent();
    mockFileService.uploadFile.mockReturnValue(of({ ok: true }));
    component.formControl.enable();

    component.onFileSelected(file);
    expect(component.formControl.value).toEqual(file.name);

    component.formControl.disable();

    expect(component.formControl.value).toEqual(file.name);
    expect(mockFileService.uploadFile).toHaveBeenCalledWith(
      file,
      component.entity(),
      component.formFieldConfig().id,
    );
  });

  it("should not remove or upload a file if a file was selected, then removed and then saved", () => {
    setupComponent();
    component.formControl.enable();

    component.onFileSelected(file);
    expect(component.formControl.value).toEqual(file.name);

    component.delete();

    component.formControl.disable();

    expect(component.formControl.value).toEqual(undefined);
    expect(mockFileService.uploadFile).not.toHaveBeenCalled();
    expect(mockFileService.removeFile).not.toHaveBeenCalled();
  });

  it("should only upload the last file if a file was selected and then replaced", () => {
    setupComponent();
    mockFileService.uploadFile.mockReturnValue(of({ ok: true }));
    component.formControl.enable();

    component.onFileSelected(file);
    expect(component.formControl.value).toEqual(file.name);

    const otherFile = new File([], "other.file");
    component.onFileSelected(otherFile);
    expect(component.formControl.value).toEqual(otherFile.name);

    component.formControl.disable();

    expect(component.formControl.value).toEqual(otherFile.name);
    expect(mockFileService.removeFile).not.toHaveBeenCalled();
    expect(mockFileService.uploadFile).toHaveBeenCalledWith(
      otherFile,
      component.entity(),
      component.formFieldConfig().id,
    );
  });

  it("should not remove a file if the file input was cleared but then canceled", () => {
    setupComponent(file.name);
    component.formControl.enable();

    component.delete();
    expect(component.formControl.value).toEqual(undefined);

    cancelForm();

    expect(component.formControl.value).toEqual(file.name);
    expect(mockFileService.removeFile).not.toHaveBeenCalled();
  });

  it("should not remove and upload a file if the file was replaced but then canceled", () => {
    setupComponent(file.name);
    component.formControl.enable();

    const otherFile = new File([], "other.file");
    component.onFileSelected(otherFile);
    expect(component.formControl.value).toEqual("other.file");

    cancelForm();

    expect(component.formControl.value).toEqual(file.name);
    expect(mockFileService.removeFile).not.toHaveBeenCalled();
    expect(mockFileService.uploadFile).not.toHaveBeenCalled();
  });

  it("should not upload a newly selected file with the same name as the stored file if the form is canceled", () => {
    setupComponent("image.jpg");
    component.formControl.enable();

    component.onFileSelected(new File(["x"], "image.jpg"));
    cancelForm();

    expect(component.formControl.value).toEqual("image.jpg");
    expect(mockFileService.uploadFile).not.toHaveBeenCalled();
  });

  it("ignores a file that arrives after the form was cancelled (e.g. a photo still being resized)", () => {
    setupComponent("image.jpg");
    component.formControl.enable();
    cancelForm();

    component.onFileSelected(new File(["x"], "new.jpg"));
    component.formControl.enable();
    component.formControl.disable();

    expect(component.formControl.value).toEqual("image.jpg");
    expect(mockFileService.uploadFile).not.toHaveBeenCalled();
  });

  it("does not upload a pending file when only its field is disabled (e.g. hidden by a display condition) while the form is edited", () => {
    setupComponent("image.jpg");
    const form = new FormGroup({ testProp: component.formControl });
    form.enable();

    component.onFileSelected(new File(["x"], "new.jpg"));
    // a display condition hides the field silently, then a synced change resets it to the same name
    component.formControl.disable({ onlySelf: true, emitEvent: false });
    component.formControl.reset("new.jpg");

    expect(mockFileService.uploadFile).not.toHaveBeenCalled();
  });

  it("should remove a file if the file input was cleared and saved", () => {
    mockFileService.removeFile.mockReturnValue(of({ ok: true }));
    setupComponent(file.name);
    component.formControl.enable();

    component.delete();
    expect(component.formControl.value).toEqual(undefined);

    component.formControl.disable();

    expect(component.formControl.value).toEqual(undefined);
    expect(mockFileService.removeFile).toHaveBeenCalledWith(
      component.entity(),
      component.formFieldConfig().id,
    );
    expect(mockAlertService.addInfo).toHaveBeenCalled();
  });

  it("should upload the new file if the file was replaced and then saved", () => {
    mockFileService.uploadFile.mockReturnValue(of({ ok: true }));
    setupComponent(file.name);
    component.formControl.enable();

    const otherFile = new File([], "other.file");
    component.onFileSelected(otherFile);

    component.formControl.disable();

    expect(component.formControl.value).toEqual(otherFile.name);
    expect(mockFileService.removeFile).not.toHaveBeenCalled();
    expect(mockFileService.uploadFile).toHaveBeenCalledWith(
      otherFile,
      component.entity(),
      component.formFieldConfig().id,
    );
  });

  it("should show upload errors as an alert and reset entity", async () => {
    vi.useFakeTimers();
    try {
      setupComponent("old.file");
      mockEntityMapper.load.mockResolvedValue(
        Object.assign(new Entity(component.entity().getId()), {
          _rev: "2",
          testProp: "new.file",
        }),
      );
      const subject = new Subject();
      mockFileService.uploadFile.mockReturnValue(subject);
      component.formControl.enable();

      component.onFileSelected(file);

      component.entity()[component.formFieldConfig().id] = file.name;
      component.formControl.disable();

      expect(component.formControl.value).toEqual(file.name);
      expect(component.entity()[component.formFieldConfig().id]).toBe(
        file.name,
      );

      subject.error(new Error());
      await vi.advanceTimersByTimeAsync(0);

      expect(mockAlertService.addDanger).toHaveBeenCalled();
      expect(component.formControl.value).toEqual("old.file");
      expect(component.entity()[component.formFieldConfig().id]).toBe(
        file.name,
      );
      expect(mockEntityMapper.save).toHaveBeenCalledWith(
        expect.objectContaining({
          _id: component.entity()["_id"],
          _rev: "2",
          testProp: "old.file",
        }),
      );
    } finally {
      vi.useRealTimers();
    }
  });

  /** A request that never reached the server, as the HTTP interceptor delivers it. */
  const lostConnection = () =>
    toTypedHttpError(new HttpErrorResponse({ status: 0 }), {
      method: "PUT",
      url: "/db/app-attachments/Entity:1/testProp",
    });

  it.each([
    {
      // a request that never reached the server, e.g. a mobile connection
      // dropping mid-upload, arrives as status 0
      case: "an upload aborted mid-flight",
      error: lostConnection(),
      message: "connection",
    },
    {
      case: "a sync before the upload that lost the connection",
      error: new SyncFailedError(lostConnection()),
      message: "connection",
    },
    {
      // the sync has already logged its failure
      case: "a failed sync before the upload",
      error: new SyncFailedError(new Error("sync failed")),
      message: "Failed to update file",
    },
  ])(
    "should tell the user about $case without reporting it",
    async ({ error, message }) => {
      vi.useFakeTimers();
      const loggingError = vi
        .spyOn(Logging, "error")
        .mockImplementation(() => {});
      try {
        setupComponent("old.file");
        mockEntityMapper.load.mockResolvedValue(
          Object.assign(new Entity(component.entity().getId()), {
            _rev: "2",
            testProp: "old.file",
          }),
        );
        const subject = new Subject();
        mockFileService.uploadFile.mockReturnValue(subject);
        component.formControl.enable();

        component.onFileSelected(file);
        component.entity()[component.formFieldConfig().id] = file.name;
        component.formControl.disable();

        subject.error(error);
        await vi.advanceTimersByTimeAsync(0);

        expect(mockAlertService.addDanger).toHaveBeenCalledWith(
          expect.stringContaining(message),
        );
        expect(loggingError).not.toHaveBeenCalled();
      } finally {
        loggingError.mockRestore();
        vi.useRealTimers();
      }
    },
  );

  it("should show a file when clicking on the form element", () => {
    setupComponent("existing.file");

    component.formClicked();

    expect(mockFileService.showFile).toHaveBeenCalledWith(
      component.entity(),
      component.formFieldConfig().id,
    );
  });

  it("should not open a file if no value is set", () => {
    setupComponent();
    component.showFile();

    expect(mockFileService.showFile).not.toHaveBeenCalled();
  });

  let initialValue: string;

  function setupComponent(value = null) {
    initialValue = value;
    component.ngControl = {
      control: new FormControl(initialValue),
    } as any;

    fixture.componentRef.setInput(
      "entity",
      Object.assign(new Entity(), { testProp: initialValue }),
    );
    fixture.componentRef.setInput("formFieldConfig", { id: "testProp" });
    component.formControl.disable();
    fixture.detectChanges();
  }

  function cancelForm() {
    component.formControl.setValue(initialValue);
    component.formControl.disable();
  }
});
