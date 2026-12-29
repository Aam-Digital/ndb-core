import { CommonModule } from "@angular/common";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { FormBuilder, FormControl, FormGroup } from "@angular/forms";
import { MAT_DIALOG_DATA, MatDialogRef } from "@angular/material/dialog";
import { ConfirmationDialogService } from "app/core/common-components/confirmation-dialog/confirmation-dialog.service";
import { EntityFormService } from "app/core/common-components/entity-form/entity-form.service";
import { TestEntity } from "app/utils/test-utils/TestEntity";
import { BulkMergeRecordsComponent } from "./bulk-merge-records.component";
import { UserAdminService } from "app/core/user/user-admin-service/user-admin.service";
import { of, Subject, throwError } from "rxjs";
import { DatabaseEntity } from "app/core/entity/database-entity.decorator";
import { Entity } from "app/core/entity/model/entity";
import { DatabaseField } from "app/core/entity/database-field.decorator";
import { DefaultDatatype } from "app/core/entity/default-datatype/default.datatype";
import { PhotoDatatype } from "app/features/file/photo.datatype";
import {
  mockConfirmationDialog,
  mockMatDialogRef,
} from "#src/app/utils/test-utils/dialog-mocks";
@DatabaseEntity("TestEntityWithUserAccountsComp")
class TestEntityWithUserAccounts extends Entity {
  static override readonly enableUserAccounts = true;
}

@DatabaseEntity("TestEntityWithPhotoAndUserAccountsComp")
class TestEntityWithPhotoAndUserAccounts extends Entity {
  static override readonly enableUserAccounts = true;
  @DatabaseField({ dataType: "photo", label: "Photo" }) photo: string;
}

describe("BulkMergeRecordsComponent", () => {
  let mockEntityFormService: any;

  const mergeTestEntity1 = new TestEntity();
  const mergeTestEntity2 = new TestEntity();

  beforeEach(async () => {
    mockEntityFormService = {
      createEntityForm: vi.fn().mockName("EntityFormService.createEntityForm"),
      extendFormFieldConfig: vi
        .fn()
        .mockName("EntityFormService.extendFormFieldConfig"),
    };

    await TestBed.configureTestingModule({
      imports: [CommonModule, BulkMergeRecordsComponent],
      providers: [
        FormBuilder,
        { provide: MatDialogRef, useValue: mockMatDialogRef() },
        {
          provide: MAT_DIALOG_DATA,
          useValue: {
            entityConstructor: TestEntity,
            entitiesToMerge: [mergeTestEntity1, mergeTestEntity2],
          },
        },
        { provide: EntityFormService, useValue: mockEntityFormService },
        {
          provide: UserAdminService,
          useValue: {
            getAllRoles: vi.fn().mockReturnValue(of([])),
            getUser: vi
              .fn()
              .mockReturnValue(throwError(() => ({ status: 404 }))),
          },
        },
      ],
    }).compileComponents();
  });

  it("should create", () => {
    const fixture = TestBed.createComponent(
      BulkMergeRecordsComponent<TestEntity>,
    );
    expect(fixture.componentInstance).toBeTruthy();
  });
});

describe("BulkMergeRecordsComponent account warning", () => {
  const mergeTestEntity1 = new TestEntity();
  const mergeTestEntity2 = new TestEntity();
  const mockAccount = { id: "kc-1", email: "a@test.com", enabled: true };

  let confirmationDialog: any;
  let mockDialogRef: any;
  let fixture: ComponentFixture<BulkMergeRecordsComponent<TestEntity>>;

  const mockFormSetup = {
    createEntityForm: vi.fn().mockResolvedValue({
      formGroup: new FormGroup({}),
    }),
    extendFormFieldConfig: vi.fn(),
    confirmValidity: vi.fn().mockResolvedValue(true),
  };

  beforeEach(() => {
    mockFormSetup.createEntityForm.mockResolvedValue({
      formGroup: new FormGroup({}),
    });
    mockFormSetup.confirmValidity.mockResolvedValue(true);
  });

  async function setupModule(
    options: {
      getUser?: (id: string) => any;
      entityConstructor?: any;
      entitiesToMerge?: Entity[];
    } = {},
  ) {
    confirmationDialog = mockConfirmationDialog();
    mockDialogRef = mockMatDialogRef();

    const entityConstructor =
      options.entityConstructor ?? TestEntityWithUserAccounts;
    const getUser =
      options.getUser ??
      vi.fn().mockReturnValue(throwError(() => ({ status: 404 })));

    await TestBed.configureTestingModule({
      imports: [CommonModule, BulkMergeRecordsComponent],
      providers: [
        FormBuilder,
        { provide: MatDialogRef, useValue: mockDialogRef },
        {
          provide: MAT_DIALOG_DATA,
          useValue: {
            entityConstructor,
            entitiesToMerge: options.entitiesToMerge ?? [
              mergeTestEntity1,
              mergeTestEntity2,
            ],
          },
        },
        { provide: EntityFormService, useValue: mockFormSetup },
        {
          provide: UserAdminService,
          useValue: {
            getAllRoles: vi.fn().mockReturnValue(of([])),
            getUser,
          },
        },
        {
          provide: ConfirmationDialogService,
          useValue: confirmationDialog,
        },
        { provide: DefaultDatatype, useClass: PhotoDatatype, multi: true },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(BulkMergeRecordsComponent<TestEntity>);
    await fixture.componentInstance.ngOnInit();
    fixture.detectChanges();
    await fixture.whenStable();
  }

  it("should show account warning at submit time when accounts exist", async () => {
    await setupModule({
      getUser: vi.fn().mockImplementation((id: string) => {
        if (id === mergeTestEntity1.getId()) return of(mockAccount);
        return throwError(() => ({ status: 404 }));
      }),
    });

    await fixture.componentInstance.confirmAndMergeRecords();

    expect(confirmationDialog.getConfirmation).toHaveBeenCalledWith(
      expect.stringContaining("Warning"),
      expect.any(String),
    );
  });

  it("should return false and not close dialog when user cancels account warning", async () => {
    await setupModule({
      getUser: vi.fn().mockImplementation((id: string) => {
        if (id === mergeTestEntity1.getId()) return of(mockAccount);
        return throwError(() => ({ status: 404 }));
      }),
    });
    confirmationDialog.getConfirmation.mockResolvedValue(false);

    const result = await fixture.componentInstance.confirmAndMergeRecords();

    expect(result).toBe(false);
    expect(mockDialogRef.close).not.toHaveBeenCalled();
  });

  it("should close dialog with merged entity when all confirmations are accepted", async () => {
    await setupModule({
      getUser: vi.fn().mockImplementation((id: string) => {
        if (id === mergeTestEntity1.getId()) return of(mockAccount);
        return throwError(() => ({ status: 404 }));
      }),
    });

    await fixture.componentInstance.confirmAndMergeRecords();

    expect(mockDialogRef.close).toHaveBeenCalledWith(expect.any(Object));
  });

  it.each([true, false])(
    "merges a record with warnings only if the form service accepts the form, after asking to confirm them (accepted: %s)",
    async (accepted) => {
      mockFormSetup.createEntityForm.mockResolvedValue({
        formGroup: new FormGroup({
          period: new FormControl(null, () => ({
            withinParent: {
              warning: true,
              errorMessage: "Outside the period of Training",
            },
          })),
        }),
      });
      mockFormSetup.confirmValidity.mockResolvedValue(accepted);
      await setupModule();

      await fixture.componentInstance.confirmAndMergeRecords();

      expect(mockDialogRef.close).toHaveBeenCalledTimes(accepted ? 1 : 0);
    },
  );

  it("should NOT show account warning when no accounts exist", async () => {
    await setupModule();

    await fixture.componentInstance.confirmAndMergeRecords();

    const calls = confirmationDialog.getConfirmation.mock.calls;
    const accountWarningCall = calls.find((c: string[]) =>
      c[0]?.includes("Warning"),
    );
    expect(accountWarningCall).toBeUndefined();
  });

  it("should show accountLoadError confirmation when API failed and entity type supports accounts", async () => {
    await setupModule({
      getUser: vi.fn().mockReturnValue(throwError(() => ({ status: 500 }))),
    });

    await fixture.componentInstance.confirmAndMergeRecords();

    expect(confirmationDialog.getConfirmation).toHaveBeenCalledWith(
      expect.stringContaining("Warning"),
      expect.stringContaining("account"),
    );
  });

  it("should return false and not close dialog when user cancels accountLoadError confirmation", async () => {
    await setupModule({
      getUser: vi.fn().mockReturnValue(throwError(() => ({ status: 500 }))),
    });
    confirmationDialog.getConfirmation.mockResolvedValue(false);

    const result = await fixture.componentInstance.confirmAndMergeRecords();

    expect(result).toBe(false);
    expect(mockDialogRef.close).not.toHaveBeenCalled();
  });

  function photoEntities(hasPhoto: boolean[]) {
    return hasPhoto.map((photo) => {
      const entity = new TestEntityWithPhotoAndUserAccounts();
      entity.photo = photo ? "photo.jpg" : "";
      return entity;
    });
  }

  function accountsFor(entities: Entity[], withAccount: number[]) {
    return vi.fn().mockImplementation((id: string) => {
      const index = entities.findIndex((e) => e.getId() === id);
      return withAccount.includes(index)
        ? of({ ...mockAccount, id: `kc-${index}`, email: `${index}@test.com` })
        : throwError(() => ({ status: 404 }));
    });
  }

  it.each([
    ["record A, as record B with the account is kept", [true, false], 1, true],
    ["record B, as record A is kept by default", [false, true], null, true],
    ["no record, as the removed record has no file", [false, true], 1, false],
  ])(
    "warns that files are lost for %s",
    async (_, hasPhoto, accountIndex, expectWarning) => {
      const entities = photoEntities(hasPhoto);
      await setupModule({
        entityConstructor: TestEntityWithPhotoAndUserAccounts,
        entitiesToMerge: entities,
        getUser: accountsFor(
          entities,
          accountIndex === null ? [] : [accountIndex],
        ),
      });

      await fixture.componentInstance.confirmAndMergeRecords();

      const fileWarning = confirmationDialog.getConfirmation.mock.calls.find(
        (c: string[]) => c[0].includes("file attachments"),
      );
      expect(!!fileWarning).toBe(expectWarning);
      if (fileWarning) {
        const removedRecord = accountIndex === 1 ? "record A" : "record B";
        expect(fileWarning[1]).toContain(`Files from "${removedRecord}"`);
      }
      expect(mockDialogRef.close).toHaveBeenCalledWith(
        expect.objectContaining({
          mergedEntity: expect.objectContaining({
            _id: entities[accountIndex ?? 0].getId(),
          }),
        }),
      );
    },
  );

  it("keeps the record with the account even if the merge is confirmed while accounts are still loading", async () => {
    const accountOfB = new Subject<typeof mockAccount>();
    await setupModule({
      getUser: vi
        .fn()
        .mockImplementation((id: string) =>
          id === mergeTestEntity2.getId()
            ? accountOfB
            : throwError(() => ({ status: 404 })),
        ),
    });

    const merging = fixture.componentInstance.confirmAndMergeRecords();
    accountOfB.next(mockAccount);
    accountOfB.complete();
    await merging;

    expect(mockDialogRef.close).toHaveBeenCalledWith(
      expect.objectContaining({
        mergedEntity: expect.objectContaining({
          _id: mergeTestEntity2.getId(),
        }),
      }),
    );
  });

  it("warns about the files of record A if the user keeps the account of record B", async () => {
    const entities = photoEntities([true, false]);
    await setupModule({
      entityConstructor: TestEntityWithPhotoAndUserAccounts,
      entitiesToMerge: entities,
      getUser: accountsFor(entities, [0, 1]),
    });
    fixture.componentInstance.accountSection().selectAccountToKeep(1);

    await fixture.componentInstance.confirmAndMergeRecords();

    expect(confirmationDialog.getConfirmation).toHaveBeenCalledWith(
      expect.stringContaining("file attachments"),
      expect.stringContaining('Files from "record A"'),
    );
    expect(mockDialogRef.close).toHaveBeenCalledWith(
      expect.objectContaining({
        mergedEntity: expect.objectContaining({ _id: entities[1].getId() }),
      }),
    );
  });

  it("does not merge if the user declines losing the files", async () => {
    await setupModule({
      entityConstructor: TestEntityWithPhotoAndUserAccounts,
      entitiesToMerge: photoEntities([false, true]),
    });
    confirmationDialog.getConfirmation.mockImplementation(
      async (title: string) => !title.includes("file attachments"),
    );

    const result = await fixture.componentInstance.confirmAndMergeRecords();

    expect(result).toBe(false);
    expect(mockDialogRef.close).not.toHaveBeenCalled();
  });

  it("disables merging until the user accounts are loaded", async () => {
    const accountOfB = new Subject<typeof mockAccount>();
    await setupModule({
      getUser: vi
        .fn()
        .mockImplementation((id: string) =>
          id === mergeTestEntity2.getId()
            ? accountOfB
            : throwError(() => ({ status: 404 })),
        ),
    });
    const mergeButton = () =>
      [...fixture.nativeElement.querySelectorAll("button")].find(
        (b: HTMLButtonElement) => b.textContent.trim() === "Merge",
      ) as HTMLButtonElement;

    expect(mergeButton().disabled).toBe(true);
    expect(fixture.nativeElement.textContent).toContain(
      "Loading user accounts",
    );

    accountOfB.next(mockAccount);
    accountOfB.complete();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(mergeButton().disabled).toBe(false);
    });
    expect(fixture.nativeElement.textContent).not.toContain(
      "Loading user accounts",
    );
  });
});
