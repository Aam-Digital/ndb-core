import { Clipboard } from "@angular/cdk/clipboard";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { FontAwesomeTestingModule } from "@fortawesome/angular-fontawesome/testing";
import { AlertService } from "#src/app/core/alerts/alert.service";
import { DatabaseResolverService } from "#src/app/core/database/database-resolver.service";
import { RefusedRecordsStore } from "#src/app/core/database/refused-records.store";
import { mockEntityMapperProvider } from "#src/app/core/entity/entity-mapper/mock-entity-mapper-service";
import { Entity } from "#src/app/core/entity/model/entity";
import { FormDialogService } from "#src/app/core/form-dialog/form-dialog.service";
import { EntityAbility } from "#src/app/core/permissions/ability/entity-ability";
import { SessionSubject } from "#src/app/core/session/auth/session-info";
import { LOCAL_STORAGE_TOKEN } from "#src/app/utils/di-tokens";
import { createFakeStorage } from "#src/app/utils/test-utils/fake-storage";
import { CoreTestingModule } from "#src/app/utils/core-testing.module";
import { TestEntity } from "#src/app/utils/test-utils/TestEntity";
import { BehaviorSubject } from "rxjs";
import { RefusedRecordsDialogComponent } from "./refused-records-dialog.component";

describe("RefusedRecordsDialogComponent", () => {
  const readable = TestEntity.create("Readable name");
  const unreadable = TestEntity.create("Secret name");
  const MISSING_ID = "TestEntity:missing";

  let fixture: ComponentFixture<RefusedRecordsDialogComponent>;
  let component: RefusedRecordsDialogComponent;
  const clipboard = { copy: vi.fn((_text: string) => true) };

  beforeEach(async () => {
    const getDoc = async (id: string) => {
      if (id === MISSING_ID) {
        throw new Error("missing");
      }
      return { _id: id, name: "stored" };
    };

    await TestBed.configureTestingModule({
      imports: [
        RefusedRecordsDialogComponent,
        CoreTestingModule,
        FontAwesomeTestingModule,
      ],
      providers: [
        ...mockEntityMapperProvider([readable, unreadable]),
        { provide: LOCAL_STORAGE_TOKEN, useValue: createFakeStorage() },
        {
          provide: DatabaseResolverService,
          useValue: { getDatabase: () => ({ get: getDoc }) },
        },
        {
          provide: EntityAbility,
          useValue: {
            can: (_action: string, entity: Entity) =>
              entity.getId() === readable.getId(),
          },
        },
        { provide: FormDialogService, useValue: { openView: vi.fn() } },
        {
          provide: SessionSubject,
          useValue: new BehaviorSubject({
            id: "account-id",
            name: "not copied",
            entityId: "User:me",
            roles: ["user_app"],
          }),
        },
        { provide: Clipboard, useValue: clipboard },
        { provide: AlertService, useValue: { addInfo: vi.fn() } },
      ],
    }).compileComponents();

    TestBed.inject(RefusedRecordsStore).add([
      readable.getId(),
      unreadable.getId(),
      MISSING_ID,
    ]);
    fixture = TestBed.createComponent(RefusedRecordsDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it("shows only the id of a record that does not exist or that the user may not read", async () => {
    await vi.waitFor(() => {
      fixture.detectChanges();
      const rows = [...fixture.nativeElement.querySelectorAll(".record")].map(
        (row: HTMLElement) => row.textContent.replace(/\s+/g, " ").trim(),
      );
      expect(rows).toEqual([
        "Readable name Open",
        unreadable.getId(),
        MISSING_ID,
      ]);
    });
  });

  it("copies all refused records with the user's ids and roles, also those that cannot be loaded", async () => {
    await component.copyDetails();

    const details = JSON.parse(clipboard.copy.mock.calls[0][0]);
    expect(details.user).toEqual({
      id: "account-id",
      entityId: "User:me",
      roles: ["user_app"],
    });
    expect(details.records).toEqual([
      { _id: readable.getId(), name: "stored" },
      { _id: unreadable.getId(), name: "stored" },
      { _id: MISSING_ID, error: "missing" },
    ]);
  });
});
