import { ComponentFixture, TestBed } from "@angular/core/testing";
import { FormControl } from "@angular/forms";
import { NoopAnimationsModule } from "@angular/platform-browser/animations";
import { FontAwesomeTestingModule } from "@fortawesome/angular-fontawesome/testing";
import { EntityRegistry } from "#src/app/core/entity/database-entity.decorator";
import { TestEntity } from "#src/app/utils/test-utils/TestEntity";
import { Note } from "#src/app/child-dev-project/notes/model/note";
import { AttendanceAdditionalConfigComponent } from "./attendance-additional-config.component";

describe("AttendanceAdditionalConfigComponent", () => {
  let fixture: ComponentFixture<AttendanceAdditionalConfigComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        AttendanceAdditionalConfigComponent,
        FontAwesomeTestingModule,
        NoopAnimationsModule,
      ],
      providers: [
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

  function render(additional: unknown) {
    const control = new FormControl(additional);
    fixture = TestBed.createComponent(AttendanceAdditionalConfigComponent);
    fixture.componentRef.setInput("formControl", control);
    fixture.detectChanges();

    return control;
  }

  /** as the record-type select of the component stores them */
  function chooseParticipantTypes(types: string[]) {
    fixture.componentInstance.participantTypes.setValue(types);
    fixture.detectChanges();
  }

  it("reads the participant types out of the embedded fields config", () => {
    const additional = {
      participant: {
        dataType: "entity",
        additional: [TestEntity.ENTITY_TYPE, Note.ENTITY_TYPE],
        validators: { selectionCondition: { other: { $in: ["X"] } } },
      },
      remarks: { label: "Comments" },
    };

    const control = render(additional);

    expect(control.value).toEqual(additional);
    expect(fixture.componentInstance.participantTypes.value).toEqual([
      TestEntity.ENTITY_TYPE,
      Note.ENTITY_TYPE,
    ]);
  });

  it("stores the chosen types in the nested format of the embedded fields", () => {
    const control = render(null);

    chooseParticipantTypes([TestEntity.ENTITY_TYPE]);

    expect(control.value).toEqual({
      participant: {
        dataType: "entity",
        additional: [TestEntity.ENTITY_TYPE],
      },
    });
  });

  it("removes the whole config when no participant type is left", () => {
    const control = render(null);

    chooseParticipantTypes([TestEntity.ENTITY_TYPE]);
    chooseParticipantTypes([]);

    expect(control.value).toBeNull();
  });

  it("keeps the config of the embedded fields, except a selection filter for the previous types", () => {
    const control = render({
      participant: {
        dataType: "entity",
        additional: [TestEntity.ENTITY_TYPE],
        validators: {
          required: true,
          selectionCondition: { other: { $in: ["X"] } },
        },
        label: "Child",
      },
      remarks: { label: "Comments" },
    });

    chooseParticipantTypes([Note.ENTITY_TYPE]);

    expect(control.value).toEqual({
      participant: {
        dataType: "entity",
        additional: [Note.ENTITY_TYPE],
        validators: { required: true },
        label: "Child",
      },
      remarks: { label: "Comments" },
    });
  });

  it("drops a participant type that no longer exists", () => {
    const control = render({
      participant: { dataType: "entity", additional: ["DeletedType"] },
    });

    expect(control.value).toEqual({
      participant: { dataType: "entity", additional: ["DeletedType"] },
    });
    expect(fixture.componentInstance.participantTypes.value).toEqual([]);
  });
});
