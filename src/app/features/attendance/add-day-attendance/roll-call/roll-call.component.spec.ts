import { ComponentFixture, TestBed, waitForAsync } from "@angular/core/testing";
import { RollCallComponent } from "./roll-call.component";
import { TestEventEntity } from "#src/app/utils/test-utils/TestEventEntity";
import { EventWithAttendance } from "../../model/event-with-attendance";
import { AttendanceLogicalStatus } from "../../model/attendance-status";
import { ConfigurableEnumService } from "#src/app/core/basic-datatypes/configurable-enum/configurable-enum.service";
import { TestEntity } from "#src/app/utils/test-utils/TestEntity";
import { AttendanceItem } from "../../model/attendance-item";
import { Entity } from "#src/app/core/entity/model/entity";
import { EntityMapperService } from "#src/app/core/entity/entity-mapper/entity-mapper.service";
import { Location } from "@angular/common";
import { AttendanceService } from "../../attendance.service";
import { NoopAnimationsModule } from "@angular/platform-browser/animations";
import { RouterTestingModule } from "@angular/router/testing";
import { FontAwesomeTestingModule } from "@fortawesome/angular-fontawesome/testing";
import { mockEntityMapperProvider } from "#src/app/core/entity/entity-mapper/mock-entity-mapper-service";
import { FormDialogService } from "#src/app/core/form-dialog/form-dialog.service";
import { ConfirmationDialogService } from "#src/app/core/common-components/confirmation-dialog/confirmation-dialog.service";
import { UnsavedChangesService } from "#src/app/core/entity-details/form/unsaved-changes.service";
import {
  EntityRegistry,
  entityRegistry,
} from "#src/app/core/entity/database-entity.decorator";
import { EntitySchemaService } from "#src/app/core/entity/schema/entity-schema.service";
import { signal } from "@angular/core";
import { Router } from "@angular/router";
import { Logging } from "#src/app/core/logging/logging.service";

const PRESENT = {
  id: "PRESENT",
  shortName: "P",
  label: "Present",
  style: "attendance-P",
  countAs: AttendanceLogicalStatus.PRESENT,
};
const ABSENT = {
  id: "ABSENT",
  shortName: "A",
  label: "Absent",
  style: "attendance-A",
  countAs: AttendanceLogicalStatus.ABSENT,
};

describe("RollCallComponent", () => {
  let component: RollCallComponent;
  let fixture: ComponentFixture<RollCallComponent>;

  let participant1: TestEntity,
    participant2: TestEntity,
    participant3: TestEntity,
    archivedParticipant: TestEntity;

  let mockEnumService: any;

  function addParticipant(
    event: TestEventEntity,
    participant: Entity | string,
  ) {
    const id =
      typeof participant === "string" ? participant : participant.getId();
    event.attendance.push(new AttendanceItem(undefined, "", id));
  }

  async function stabilize() {
    for (let i = 0; i < 5; i++) {
      fixture.detectChanges();
      await fixture.whenStable();
      await Promise.resolve();
    }
  }

  beforeEach(waitForAsync(() => {
    participant1 = new TestEntity("child1");
    participant2 = new TestEntity("child2");
    participant3 = new TestEntity("child3");
    archivedParticipant = new TestEntity("archivedChild");
    archivedParticipant.inactive = true;

    mockEnumService = {
      getEnumValues: vi
        .fn()
        .mockName("ConfigurableEnumService.getEnumValues")
        .mockReturnValue([]),
    };

    TestBed.configureTestingModule({
      imports: [
        RollCallComponent,
        NoopAnimationsModule,
        RouterTestingModule,
        FontAwesomeTestingModule,
      ],
      providers: [
        ...mockEntityMapperProvider([
          participant1,
          participant2,
          participant3,
          archivedParticipant,
        ]),
        { provide: EntityRegistry, useValue: entityRegistry },
        EntitySchemaService,
        { provide: ConfigurableEnumService, useValue: mockEnumService },
        {
          provide: FormDialogService,
          useValue: {
            openView: vi.fn().mockName("FormDialogService.openView"),
          },
        },
        {
          provide: ConfirmationDialogService,
          useValue: {
            getConfirmation: vi
              .fn()
              .mockName("ConfirmationDialogService.getConfirmation"),
            getDiscardConfirmation: vi
              .fn()
              .mockName("ConfirmationDialogService.getDiscardConfirmation"),
          },
        },
        {
          provide: UnsavedChangesService,
          useValue: { pending: signal(false), setUnsavedChanges: () => {} },
        },
        {
          provide: AttendanceService,
          useValue: {
            createEventForActivity: () =>
              Promise.resolve(
                new EventWithAttendance(
                  new TestEventEntity(),
                  "attendance",
                  "date",
                  "relatesTo",
                  "authors",
                  undefined,
                ),
              ),
            getEventsOnDate: () => Promise.resolve([]),
          },
        },
      ],
    }).compileComponents();
  }));

  beforeEach(waitForAsync(() => {
    fixture = TestBed.createComponent(RollCallComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput(
      "eventEntity",
      new EventWithAttendance(
        TestEventEntity.create(new Date()),
        "attendance",
        "date",
        "relatesTo",
        "authors",
        undefined,
      ),
    );
    fixture.detectChanges();
  }));

  it.each([
    ["a record that does not exist", undefined, "debug"],
    ["an unexpected failure", new Error("unexpected"), "warn"],
  ] as const)(
    "logs %s while loading the event by id at %s level and shows the 404 page",
    async (_, failure, expectedLevel) => {
      if (failure) {
        vi.spyOn(TestBed.inject(EntityMapperService), "load").mockRejectedValue(
          failure,
        );
      }
      vi.spyOn(Logging, "debug");
      vi.spyOn(Logging, "warn").mockImplementation(() => undefined);
      const router = TestBed.inject(Router);
      vi.spyOn(router, "navigate").mockResolvedValue(true);
      const eventId = `${TestEventEntity.ENTITY_TYPE}:missing`;

      fixture.componentRef.setInput("eventEntity", undefined);
      fixture.componentRef.setInput("id", eventId);
      await stabilize();

      expect(Logging[expectedLevel]).toHaveBeenCalledWith(
        "Could not load event",
        expect.anything(),
        { eventId },
      );
      expect(router.navigate).toHaveBeenCalledWith(["/404"]);
    },
  );

  it("should display all available attendance status to select", async () => {
    const options = [PRESENT, ABSENT];
    mockEnumService.getEnumValues.mockReturnValue(options);
    const event = TestEventEntity.create(new Date());
    addParticipant(event, participant1);
    fixture.componentRef.setInput(
      "eventEntity",
      new EventWithAttendance(
        event,
        "attendance",
        "date",
        "relatesTo",
        "authors",
        undefined,
      ),
    );
    await stabilize();

    expect(component.availableStatus()).toHaveLength(options.length);
  });

  it("should not record attendance if childId does not exist", async () => {
    const nonExistingChildId = "TestEntity:notExistingChild";
    const noteWithNonExistingChild = new TestEventEntity();
    addParticipant(noteWithNonExistingChild, participant1);
    addParticipant(noteWithNonExistingChild, nonExistingChildId);

    fixture.componentRef.setInput(
      "eventEntity",
      new EventWithAttendance(
        noteWithNonExistingChild,
        "attendance",
        "date",
        "relatesTo",
        "authors",
        undefined,
      ),
    );
    await stabilize();

    expect(component.participants()).toEqual([participant1]);
    const note = component.event()?.entity as TestEventEntity;
    expect(
      note.attendance.some((a) => a.participant === nonExistingChildId),
    ).toBe(false);
  });

  it("should exclude archived participants from event attendanceItems by default", async () => {
    const note = new TestEventEntity();
    addParticipant(note, participant1);
    addParticipant(note, archivedParticipant);

    fixture.componentRef.setInput(
      "eventEntity",
      new EventWithAttendance(
        note,
        "attendance",
        "date",
        "relatesTo",
        "authors",
        undefined,
      ),
    );
    await stabilize();

    expect(component.participants()).toEqual([participant1]);
    expect(component.inactiveParticipants()).toEqual([archivedParticipant]);
    const attendanceItems = component.event()!.attendanceItems;
    expect(attendanceItems).toHaveLength(1);
    expect(attendanceItems[0].participant).toBe(participant1.getId());
  });

  it("should correctly assign the attendance", async () => {
    const note = new TestEventEntity("noteWithAttendance");
    addParticipant(note, participant1);
    addParticipant(note, participant2);

    fixture.componentRef.setInput(
      "eventEntity",
      new EventWithAttendance(
        note,
        "attendance",
        "date",
        "relatesTo",
        "authors",
        undefined,
      ),
    );
    await stabilize();

    component.markAttendance(PRESENT);
    component.markAttendance(ABSENT);

    expect(
      note.attendance.find((a) => a.participant === participant1.getId())
        .status,
    ).toEqual(PRESENT);
    expect(
      note.attendance.find((a) => a.participant === participant2.getId())
        .status,
    ).toEqual(ABSENT);
  });

  describe("roll-call remarks", () => {
    const excused = {
      ...ABSENT,
      id: "excused",
      label: "Excused",
      countAs: AttendanceLogicalStatus.IGNORE,
    };
    let event: TestEventEntity;
    let host: HTMLElement;
    const field = () => host.querySelector("input");

    function click(label: string) {
      const buttons = host.querySelectorAll("button");
      Array.from(buttons)
        .find(
          (button) =>
            !button.closest("[inert]") && button.textContent.trim() === label,
        )!
        .click();
      fixture.detectChanges();
    }

    function edit(value: string) {
      const input = field()!;
      input.value = value;
      input.dispatchEvent(new Event("input"));
    }

    beforeEach(async () => {
      host = fixture.nativeElement;
      event = new TestEventEntity();
      addParticipant(event, participant1);
      addParticipant(event, participant2);
      mockEnumService.getEnumValues.mockReturnValue([PRESENT, ABSENT, excused]);
      fixture.componentRef.setInput(
        "eventEntity",
        new EventWithAttendance(
          event,
          "attendance",
          "date",
          "relatesTo",
          "authors",
          undefined,
        ),
      );
      await stabilize();
    });

    it.each([PRESENT, { ...PRESENT, id: "late", label: "Late" }])(
      "advances and completes automatically for $label",
      (status) => {
        const save = vi.spyOn(TestBed.inject(EntityMapperService), "save");
        component.markAttendance(status);
        expect(component.currentParticipant()).toBe(participant2);
        expect(save).not.toHaveBeenCalled();
        component.markAttendance(status);
        expect(component.isFinished()).toBe(true);
        expect(save).toHaveBeenCalledWith(event);
      },
    );

    it.each([ABSENT, excused])(
      "waits for Continue and accepts empty remarks for $label",
      async (status) => {
        expect(field()).toBeNull();
        click(status.label);
        await fixture.whenStable();
        expect(component.currentParticipant()).toBe(participant1);
        expect(event.attendance[0].status).toEqual(status);
        expect(field()).toBe(document.activeElement);
        click("Continue");
        expect(component.currentParticipant()).toBe(participant2);
        expect(field()).toBeNull();
      },
    );

    it("keeps remarks with their participant across navigation and status changes", async () => {
      click(ABSENT.label);
      edit("Sick");
      click("Continue");
      click(ABSENT.label);
      expect(field()!.value).toBe("");
      edit("Travel");
      component.goToParticipantWithIndex(0);
      fixture.detectChanges();
      expect(field()!.value).toBe("Sick");
      click(PRESENT.label);
      expect(field()!.value).toBe("Travel");
      expect(event.attendance[0].remarks).toBe("Sick");
      await component.saveEvent();
      const dirty = vi.spyOn(
        TestBed.inject(UnsavedChangesService),
        "setUnsavedChanges",
      );
      edit("Updated");
      edit("");
      expect(event.attendance[1].remarks).toBe("");
      expect(component.isDirty()).toBe(true);
      expect(dirty).toHaveBeenCalledTimes(1);
      expect(dirty).toHaveBeenCalledWith(component, true);
    });

    it("saves the final absence once on Continue", async () => {
      const save = vi.spyOn(TestBed.inject(EntityMapperService), "save");
      component.goToParticipantWithIndex(1);
      component.markAttendance(ABSENT);
      await stabilize();
      expect(save).not.toHaveBeenCalled();
      edit("Sick");
      click("Continue");
      await fixture.whenStable();
      expect(component.isFinished()).toBe(true);
      expect(save).toHaveBeenCalledTimes(1);
      expect(save).toHaveBeenCalledWith(event);
      expect(event.attendance[1].remarks).toBe("Sick");
    });
  });

  it("should save event when all existing children are finished", async () => {
    const note = new TestEventEntity();
    addParticipant(note, participant1);
    addParticipant(note, "notExistingChild");
    addParticipant(note, participant2);

    const saveSpy = vi.spyOn(TestBed.inject(EntityMapperService), "save");
    fixture.componentRef.setInput(
      "eventEntity",
      new EventWithAttendance(
        note,
        "attendance",
        "date",
        "relatesTo",
        "authors",
        undefined,
      ),
    );
    await stabilize();

    component.goToParticipantWithIndex(component.currentIndex() + 1);
    component.goToParticipantWithIndex(component.currentIndex() + 1);

    expect(saveSpy).toHaveBeenCalledWith(note);
  });

  it("should navigate back to overview when finish is called", () => {
    const location = TestBed.inject(Location);
    vi.spyOn(location, "back");

    component.finish();

    expect(location.back).toHaveBeenCalled();
  });

  it("should not be finished while event or participants are not yet loaded", async () => {
    fixture.componentRef.setInput("eventEntity", undefined);
    await stabilize();
    expect(component.isFinished()).toBe(false);

    fixture.componentRef.setInput(
      "eventEntity",
      new EventWithAttendance(
        TestEventEntity.create(new Date()),
        "attendance",
        "date",
        "relatesTo",
        "authors",
        undefined,
      ),
    );
    await stabilize();
    component.isInitializing.set(true);
    fixture.detectChanges();
    expect(component.isFinished()).toBe(false);
  });

  it("should not call openView if event entity is undefined when showDetails is called", async () => {
    fixture.componentRef.setInput("eventEntity", undefined);
    await stabilize();

    const formDialog = TestBed.inject(FormDialogService);
    component.showDetails();

    expect(formDialog.openView).not.toHaveBeenCalled();
  });

  it("isn't dirty initially", () => {
    expect(component.isDirty()).toBe(false);
  });

  it("isn't dirty when the user has skipped participants", async () => {
    const event = new TestEventEntity();
    addParticipant(event, participant1.getId());
    addParticipant(event, participant2.getId());
    event.date = new Date();
    event.title = "test";
    fixture.componentRef.setInput(
      "eventEntity",
      new EventWithAttendance(
        event,
        "attendance",
        "date",
        "relatesTo",
        "authors",
        undefined,
      ),
    );
    await stabilize();

    component.goToParticipantWithIndex(component.currentIndex() + 1);
    component.goToParticipantWithIndex(component.currentIndex() + 1);
    component.goToParticipantWithIndex(component.currentIndex() - 1);
    expect(component.isDirty()).toBe(false);
  });

  it("is dirty when the user has entered some attendance", async () => {
    const event = new TestEventEntity();
    addParticipant(event, participant1.getId());
    event.date = new Date();
    event.title = "test";
    fixture.componentRef.setInput(
      "eventEntity",
      new EventWithAttendance(
        event,
        "attendance",
        "date",
        "relatesTo",
        "authors",
        undefined,
      ),
    );
    await stabilize();

    component.markAttendance(undefined);
    expect(component.isDirty()).toBe(true);
  });

  it("starts with the initial child if no attendance has been registered", async () => {
    const event = TestEventEntity.create(new Date());
    addParticipant(event, participant1);
    fixture.componentRef.setInput(
      "eventEntity",
      new EventWithAttendance(
        event,
        "attendance",
        "date",
        "relatesTo",
        "authors",
        undefined,
      ),
    );
    await stabilize();

    expect(component.currentIndex()).toBe(0);
    expect(component.currentParticipant()).toBe(participant1);
  });

  it("starts with the first child that doesn't have an attendance status set", async () => {
    const note = TestEventEntity.create(new Date());
    for (const child of [participant1, participant2, participant3]) {
      addParticipant(note, child);
    }
    note.attendance.find((a) => a.participant === participant1.getId()).status =
      PRESENT;
    note.attendance.find((a) => a.participant === participant3.getId()).status =
      ABSENT;
    fixture.componentRef.setInput(
      "eventEntity",
      new EventWithAttendance(
        note,
        "attendance",
        "date",
        "relatesTo",
        "authors",
        undefined,
      ),
    );
    await stabilize();

    expect(component.currentParticipant()).toBe(participant2);
    expect(component.currentIndex()).toBe(1);
  });

  it("should not sort participants without sortParticipantsBy configured", async () => {
    participant1.name = "Zoey";
    participant2.name = "Adam";

    await testParticipantsAreSorted(
      [participant1, participant2],
      [participant1, participant2],
      undefined,
    );
  });

  it("should sort participants alphabetically for sortParticipantsBy", async () => {
    participant1.name = "Zoey";
    participant2.name = undefined;
    participant3.name = "Adam";

    await testParticipantsAreSorted(
      [participant1, participant2, participant3],
      [participant3, participant1, participant2],
      "name",
    );
  });

  it("should sort participants numerically for sortParticipantsBy", async () => {
    // @ts-ignore
    participant1.priority = 99;
    // @ts-ignore
    participant2.priority = 1;

    await testParticipantsAreSorted(
      [participant1, participant2],
      [participant2, participant1],
      "priority",
    );
  });

  async function testParticipantsAreSorted(
    participantsInput: TestEntity[],
    expectedParticipantsOrder: TestEntity[],
    sortParticipantsBy: string,
  ) {
    const event = new TestEventEntity();
    for (const p of participantsInput) {
      addParticipant(event, p);
    }
    fixture.componentRef.setInput(
      "eventEntity",
      new EventWithAttendance(
        event,
        "attendance",
        "date",
        "relatesTo",
        "authors",
        undefined,
      ),
    );
    await stabilize();

    fixture.componentRef.setInput("sortParticipantsBy", sortParticipantsBy);
    await stabilize();

    expect(component.participants()).toEqual(expectedParticipantsOrder);
    expect(event.attendance.map((a) => a.participant)).toEqual(
      expectedParticipantsOrder.map((p) => p.getId()),
    );
  }
});
