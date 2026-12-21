import { ComponentFixture, TestBed } from "@angular/core/testing";
import { FormControl } from "@angular/forms";
import { HarnessLoader } from "@angular/cdk/testing";
import { TestbedHarnessEnvironment } from "@angular/cdk/testing/testbed";
import { MatSlideToggleHarness } from "@angular/material/slide-toggle/testing";
import { NoopAnimationsModule } from "@angular/platform-browser/animations";
import { FontAwesomeTestingModule } from "@fortawesome/angular-fontawesome/testing";
import { ConfirmationDialogService } from "#src/app/core/common-components/confirmation-dialog/confirmation-dialog.service";
import { mockConfirmationDialog } from "#src/app/utils/test-utils/dialog-mocks";
import { EntityRegistry } from "#src/app/core/entity/database-entity.decorator";
import { TestEntity } from "#src/app/utils/test-utils/TestEntity";
import { Note } from "#src/app/child-dev-project/notes/model/note";
import { EntityAdditionalConfigComponent } from "./entity-additional-config.component";

describe("EntityAdditionalConfigComponent", () => {
  let fixture: ComponentFixture<EntityAdditionalConfigComponent>;
  let loader: HarnessLoader;
  let confirmationDialog: ReturnType<typeof mockConfirmationDialog>;

  beforeEach(async () => {
    confirmationDialog = mockConfirmationDialog(true);

    await TestBed.configureTestingModule({
      imports: [
        EntityAdditionalConfigComponent,
        FontAwesomeTestingModule,
        NoopAnimationsModule,
      ],
      providers: [
        { provide: ConfirmationDialogService, useValue: confirmationDialog },
        {
          provide: EntityRegistry,
          useValue: {
            // `isUserFacing` for this component, `getEntityTypes` for the record-type select in it
            isUserFacing: (type: string) =>
              [TestEntity, Note].some((known) => known.ENTITY_TYPE === type),
            getEntityTypes: () =>
              [TestEntity, Note].map((type) => ({
                key: type.ENTITY_TYPE,
                value: type,
              })),
          },
        },
      ],
    }).compileComponents();
  });

  function render(additional: string | string[] | null) {
    const control = new FormControl(additional);
    fixture = TestBed.createComponent(EntityAdditionalConfigComponent);
    fixture.componentRef.setInput("formControl", control);
    fixture.detectChanges();
    loader = TestbedHarnessEnvironment.loader(fixture);

    return control;
  }

  /** the "Advanced mode" toggle, which mixes several record types in one field */
  function advancedModeToggle() {
    return loader.getHarness(MatSlideToggleHarness);
  }

  it("drops a record type that no longer exists", () => {
    const control = render([TestEntity.ENTITY_TYPE, "DeletedType"]);

    expect(control.value).toEqual([TestEntity.ENTITY_TYPE]);
  });

  it("clears a single record type that no longer exists", () => {
    const control = render("DeletedType");

    expect(control.value).toBeNull();
  });

  it("stores a list once several record types can be mixed", async () => {
    const control = render(TestEntity.ENTITY_TYPE);

    await (await advancedModeToggle()).check();

    expect(control.value).toEqual([TestEntity.ENTITY_TYPE]);
  });

  it("keeps the record type when switching back to a single one", async () => {
    const control = render([TestEntity.ENTITY_TYPE]);

    await (await advancedModeToggle()).uncheck();

    expect(control.value).toBe(TestEntity.ENTITY_TYPE);
    expect(confirmationDialog.getConfirmation).not.toHaveBeenCalled();
  });

  it("clears several record types when the user confirms switching back", async () => {
    const control = render([TestEntity.ENTITY_TYPE, Note.ENTITY_TYPE]);

    await (await advancedModeToggle()).uncheck();

    expect(confirmationDialog.getConfirmation).toHaveBeenCalled();
    expect(control.value).toBeNull();
  });

  it("keeps several record types when the user cancels switching back", async () => {
    confirmationDialog.getConfirmation.mockResolvedValue(false);
    const control = render([TestEntity.ENTITY_TYPE, Note.ENTITY_TYPE]);

    const toggle = await advancedModeToggle();
    await toggle.uncheck();

    expect(control.value).toEqual([TestEntity.ENTITY_TYPE, Note.ENTITY_TYPE]);
    expect(await toggle.isChecked()).toBe(true);
  });
});
