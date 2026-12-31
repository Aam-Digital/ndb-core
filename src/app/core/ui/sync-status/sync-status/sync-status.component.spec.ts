/*
 *     This file is part of ndb-core.
 *
 *     ndb-core is free software: you can redistribute it and/or modify
 *     it under the terms of the GNU General Public License as published by
 *     the Free Software Foundation, either version 3 of the License, or
 *     (at your option) any later version.
 *
 *     ndb-core is distributed in the hope that it will be useful,
 *     but WITHOUT ANY WARRANTY; without even the implied warranty of
 *     MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 *     GNU General Public License for more details.
 *
 *     You should have received a copy of the GNU General Public License
 *     along with ndb-core.  If not, see <http://www.gnu.org/licenses/>.
 */

import { ComponentFixture, TestBed, waitForAsync } from "@angular/core/testing";

import { SyncStatusComponent } from "./sync-status.component";
import { NoopAnimationsModule } from "@angular/platform-browser/animations";
import { SyncState } from "../../../session/session-states/sync-state.enum";
import { DatabaseIndexingService } from "../../../entity/database-indexing/database-indexing.service";
import { BehaviorSubject, Subject } from "rxjs";
import { MatDialog } from "@angular/material/dialog";
import { RefusedRecordsStore } from "../../../database/refused-records.store";
import { BackgroundProcessState } from "../background-process-state.interface";
import { FontAwesomeTestingModule } from "@fortawesome/angular-fontawesome/testing";
import {
  EntityRegistry,
  entityRegistry,
} from "../../../entity/database-entity.decorator";
import { SyncStateSubject } from "../../../session/session-type";

describe("SyncStatusComponent", () => {
  let component: SyncStatusComponent;
  let fixture: ComponentFixture<SyncStatusComponent>;

  let syncState: SyncStateSubject;
  let mockIndexingService;

  const DATABASE_SYNCING_STATE: BackgroundProcessState = {
    title: "Synchronizing database",
    pending: true,
  };
  const DATABASE_SYNCED_STATE: BackgroundProcessState = {
    title: "Database up-to-date",
    pending: false,
  };

  beforeEach(waitForAsync(() => {
    mockIndexingService = { indicesRegistered: new BehaviorSubject([]) };

    TestBed.configureTestingModule({
      imports: [
        SyncStatusComponent,
        NoopAnimationsModule,
        FontAwesomeTestingModule,
      ],
      providers: [
        SyncStateSubject,
        { provide: DatabaseIndexingService, useValue: mockIndexingService },
        { provide: EntityRegistry, useValue: entityRegistry },
      ],
    });
    syncState = TestBed.inject(SyncStateSubject);

    TestBed.compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(SyncStatusComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  async function flushDebouncedBackgroundProcesses(
    fixtureRef: ComponentFixture<SyncStatusComponent>,
  ): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 1100));
    await fixtureRef.whenStable();
    fixtureRef.detectChanges();
  }

  it("should update backgroundProcesses details on sync", async () => {
    syncState.next(SyncState.STARTED);
    fixture.detectChanges();
    await flushDebouncedBackgroundProcesses(fixture);

    expect(component.backgroundProcesses()).toEqual([DATABASE_SYNCING_STATE]);

    syncState.next(SyncState.COMPLETED);
    fixture.detectChanges();
    await flushDebouncedBackgroundProcesses(fixture);

    expect(component.backgroundProcesses()).toEqual([DATABASE_SYNCED_STATE]);
  });

  it("should update backgroundProcesses with indexing", async () => {
    const testIndexState: BackgroundProcessState = {
      title: "Indexing",
      pending: true,
    };
    mockIndexingService.indicesRegistered.next([testIndexState]);
    fixture.detectChanges();
    await flushDebouncedBackgroundProcesses(fixture);

    expect(component.backgroundProcesses()).toEqual([
      DATABASE_SYNCED_STATE,
      testIndexState,
    ]);
  });

  it("should open one dialog about refused records, again only after the server refuses another change", async () => {
    const closed = new Subject<void>();
    const openSpy = vi
      .spyOn(TestBed.inject(MatDialog), "open")
      .mockReturnValue({ afterClosed: () => closed } as any);
    const store = TestBed.inject(RefusedRecordsStore);
    const refuseChange = async (id: string) => {
      store.add([id]);
      fixture.detectChanges();
      await vi.waitFor(() => expect(store.hasUnseen()).toBe(false));
      await vi.dynamicImportSettled();
    };

    await refuseChange("Note:1");
    await refuseChange("Note:2");
    expect(openSpy).toHaveBeenCalledTimes(1);

    closed.next();
    await refuseChange("Note:2");
    expect(openSpy).toHaveBeenCalledTimes(2);
  });

  it("does not open the dialog anymore if the user logged out while it was loading", async () => {
    const openSpy = vi.spyOn(TestBed.inject(MatDialog), "open");

    const opening = component.showRefusedRecords();
    fixture.destroy();
    await opening;

    expect(openSpy).not.toHaveBeenCalled();
  });
});
