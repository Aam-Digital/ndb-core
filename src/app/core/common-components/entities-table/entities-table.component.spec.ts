import { ComponentFixture, TestBed } from "@angular/core/testing";
import { EntitiesTableComponent } from "./entities-table.component";
import { Entity } from "../../entity/model/entity";
import { Note } from "../../../child-dev-project/notes/model/note";
import moment from "moment/moment";
import { genders } from "../../../child-dev-project/children/model/genders";
import { DateWithAge } from "../../basic-datatypes/date-with-age/dateWithAge";
import { EntityFormService } from "../entity-form/entity-form.service";
import { FormFieldConfig, toFormFieldConfig } from "../entity-form/FormConfig";
import { FilterService } from "../../filter/filter.service";
import { DataFilter } from "../../filter/filters/filters";
import { NOT_ARCHIVED_FILTER } from "../../filter/not-archived-filter";
import { CurrentUserSubject } from "../../session/current-user-subject";
import { of } from "rxjs";
import { CoreTestingModule } from "../../../utils/core-testing.module";
import { FormDialogService } from "../../form-dialog/form-dialog.service";
import { DateDatatype } from "../../basic-datatypes/date/date.datatype";
import { ActivatedRoute, Router } from "@angular/router";
import { UpdateMetadata } from "../../entity/model/update-metadata";
import { TestEntity } from "../../../utils/test-utils/TestEntity";
import { EntitySpecialLoaderService } from "#src/app/core/entity/entity-special-loader/entity-special-loader.service";
import { InMemoryDataSource } from "#src/app/core/common-components/entities-table/data-source/in-memory-data-source";
import { Logging } from "../../logging/logging.service";
import { Component, signal } from "@angular/core";
import { ComponentRegistry } from "../../../dynamic-components";
import { RowOptions } from "./data-source/entities-table-data-source";
import { MatTableModule } from "@angular/material/table";
import { Angulartics2Module } from "angulartics2";

describe("EntitiesTableComponent", () => {
  let component: EntitiesTableComponent<Entity>;
  let fixture: ComponentFixture<EntitiesTableComponent<Entity>>;

  let mockFormService: any;

  beforeEach(async () => {
    mockFormService = {
      extendFormFieldConfig: vi.fn(),
    };
    mockFormService.extendFormFieldConfig.mockImplementation((c) =>
      toFormFieldConfig(c),
    );

    await TestBed.configureTestingModule({
      imports: [
        EntitiesTableComponent,
        CoreTestingModule,
        Angulartics2Module.forRoot(),
      ],
      providers: [
        { provide: EntitySpecialLoaderService, useValue: undefined },
        InMemoryDataSource,
        { provide: EntityFormService, useValue: mockFormService },
        FilterService,
        {
          provide: FormDialogService,
          useValue: {
            openFormPopup: vi.fn(),
          },
        },
        { provide: CurrentUserSubject, useValue: of(null) },
        {
          provide: Router,
          useValue: (() => {
            const spy = {
              navigate: vi.fn(),
              createUrlTree: vi.fn(),
              // for the route tracking of the analytics on the create button
              events: of(),
            };
            spy.createUrlTree.mockReturnValue({ toString: () => "/?foo=bar" });
            return spy;
          })(),
        },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParams: {},
              queryParamMap: { get: () => null },
            },
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(EntitiesTableComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput("editable", false);
    fixture.componentRef.setInput(
      "recordsDataSource",
      TestBed.inject(InMemoryDataSource),
    );
    fixture.detectChanges();
  });

  it("should apply default sort on first column and order dates descending", () => {
    fixture.componentRef.setInput("entityType", Note);
    fixture.componentRef.setInput("customColumns", [
      { id: "date", dataType: DateDatatype.dataType },
      "subject",
    ]);
    fixture.componentRef.setInput("columnsToDisplay", ["date", "subject"]);

    const oldNote = Note.create(moment().subtract(1, "day").toDate());
    const newNote = Note.create(new Date());
    component.recordsDataSource().allRecords.set([oldNote, newNote]);
    fixture.detectChanges();

    expect(component.recordsDataSource().sort.direction).toBe("desc");
    expect(component.recordsDataSource().sort.active).toBe("date");
    expect(component.recordsDataSource().effectiveSort()).toEqual({
      active: "date",
      direction: "desc",
    });
  });

  it("should use input defaultSort if defined", () => {
    fixture.componentRef.setInput("customColumns", ["date", "subject"]);
    fixture.componentRef.setInput("columnsToDisplay", ["date", "subject"]);
    const n1 = Note.create(new Date(), "1");
    const n2 = Note.create(new Date(), "2");
    const n3 = Note.create(new Date(), "3");

    component.recordsDataSource().allRecords.set([n3, n1, n2]);
    fixture.componentRef.setInput("sortBy", {
      active: "subject",
      direction: "asc",
    });
    fixture.detectChanges();

    expect(component.recordsDataSource().sort.direction).toBe("asc");
    expect(component.recordsDataSource().sort.active).toBe("subject");
  });

  it("should skip non-sortable columns when inferring default sort", () => {
    fixture.componentRef.setInput("entityType", Note);
    fixture.componentRef.setInput("columnsToDisplay", ["children", "subject"]);

    const n1 = Note.create(new Date(), "B");
    const n2 = Note.create(new Date(), "A");
    component.recordsDataSource().allRecords.set([n1, n2]);
    fixture.detectChanges();

    expect(component.recordsDataSource().sort.active).toBe("subject");
    expect(component.recordsDataSource().sort.direction).toBe("asc");
  });

  it("should sort non-standard objects", () => {
    const notes = [
      new Note("note-0"),
      new Note("note-1"),
      new Note("note-2"),
      new Note("note-3"),
    ];
    notes[0].category = { id: "0", label: "AA", _ordinal: 3 };
    notes[1].category = { id: "3", label: "C", _ordinal: 1 };
    notes[2].category = { id: "2", label: "Z", _ordinal: 0 };
    notes[3].category = { id: "1", label: "AB", _ordinal: 2 };
    fixture.componentRef.setInput("entityType", Note);
    component.recordsDataSource().allRecords.set(notes);
    fixture.componentRef.setInput("sortBy", {
      active: "category",
      direction: "asc",
    });
    fixture.detectChanges();

    const sortedIds = component
      .recordsDataSource()
      ._orderData(component.recordsDataSource().data)
      .map((note) => note.getId(true));
    expect(sortedIds).toEqual(["note-2", "note-1", "note-3", "note-0"]);
  });

  it("should show a property inside an embedded field as column, sorted by its value, but drop an unknown property", () => {
    const older = TestEntity.create("older");
    older.updated = new UpdateMetadata(
      "User:1",
      moment().subtract(1, "day").toDate(),
    );
    const newer = TestEntity.create("newer");
    newer.updated = new UpdateMetadata("User:1", new Date());

    fixture.componentRef.setInput("entityType", TestEntity);
    fixture.componentRef.setInput("columnsToDisplay", [
      "updated.at",
      "name",
      "updated.unknown",
    ]);
    component.recordsDataSource().allRecords.set([older, newer]);
    fixture.detectChanges();

    expect(component._columnsToDisplay()).toContain("updated.at");
    expect(component._columnsToDisplay()).not.toContain("updated.unknown");
    expect(component.recordsDataSource().effectiveSort()).toEqual({
      active: "updated.at",
      direction: "desc",
    });
    const sortedNames = component
      .recordsDataSource()
      ._orderData(component.recordsDataSource().data)
      .map((record) => record["name"]);
    expect(sortedNames).toEqual(["newer", "older"]);
  });

  it("should sort virtual age columns using their configured source field", () => {
    const youngest = TestEntity.create("youngest");
    youngest.dateOfBirth = new DateWithAge(
      moment().subtract(5, "years").toDate(),
    );
    const oldest = TestEntity.create("oldest");
    oldest.dateOfBirth = new DateWithAge(
      moment().subtract(15, "years").toDate(),
    );

    fixture.componentRef.setInput("customColumns", [
      {
        id: "years",
        viewComponent: "DisplayAge",
        additional: "dateOfBirth",
      },
    ]);
    fixture.componentRef.setInput("columnsToDisplay", ["years"]);
    component.recordsDataSource().allRecords.set([oldest, youngest]);
    fixture.componentRef.setInput("sortBy", {
      active: "years",
      direction: "asc",
    });
    fixture.detectChanges();

    const sortedNames = component
      .recordsDataSource()
      ._orderData(component.recordsDataSource().data)
      .map((record) => record["name"]);
    expect(sortedNames).toEqual(["youngest", "oldest"]);
  });

  it("should notify when an entity is clicked", async () => {
    const child = new TestEntity();
    const mockEvent = new MouseEvent("click");
    component.entityClick.subscribe((entity) => {
      expect(entity).toEqual(child);
    });

    component.onRowClick(child, mockEvent);
  });

  it("should shift-select the range of rows as currently displayed", () => {
    fixture.componentRef.setInput("selectable", true);
    fixture.componentRef.setInput("entityType", TestEntity);
    fixture.componentRef.setInput("columnsToDisplay", ["name"]);
    fixture.componentRef.setInput("sortBy", {
      active: "name",
      direction: "asc",
    });
    fixture.detectChanges();

    const a = TestEntity.create("A");
    const b = TestEntity.create("B");
    const c = TestEntity.create("C");
    const d = TestEntity.create("D");
    // records are loaded in a different order than they are displayed
    component.recordsDataSource().allRecords.set([c, a, d, b]);
    fixture.detectChanges();

    const rows = component.recordsDataSource().renderedRows();
    expect(rows).toEqual([a, b, c, d]);

    component.onRowMouseDown(new MouseEvent("mousedown"), rows[1]);
    const shiftClick = new MouseEvent("mousedown", {
      shiftKey: true,
      cancelable: true,
    });
    component.onRowMouseDown(shiftClick, rows[3]);

    expect(component.selectedRecords()).toEqual([b, c, d]);
    // browser text selection has to be suppressed, as it would block scrolling
    expect(shiftClick.defaultPrevented).toBe(true);
  });

  it("should reset the selection if the filter or data changes", () => {
    const entities = [1, 2, 3, 4].map(TestEntity.create);
    fixture.componentRef.setInput("selectable", true);
    fixture.detectChanges();

    component.selectedRecords.set(entities);
    fixture.componentRef.setInput("filter", { name: 1 });

    fixture.detectChanges();

    expect(component.selectedRecords()).toEqual([]);

    component.selectedRecords.set(entities);
    component.recordsDataSource().allRecords.set([entities[0]]);

    fixture.detectChanges();

    expect(component.selectedRecords()).toEqual([]);
  });

  it("should reset the selection if the free-text filter changes", () => {
    const entities = [1, 2, 3].map(TestEntity.create);
    fixture.componentRef.setInput("selectable", true);
    component.recordsDataSource().allRecords.set(entities);
    fixture.detectChanges();

    component.selectedRecords.set(entities);
    component.recordsDataSource().searchText.set("1");

    fixture.detectChanges();

    expect(component.selectedRecords()).toEqual([]);
  });

  it("should only select the free-text filtered records when selecting all", () => {
    fixture.componentRef.setInput("selectable", true);
    fixture.componentRef.setInput("entityType", TestEntity);
    fixture.componentRef.setInput("columnsToDisplay", ["name"]);
    fixture.detectChanges();

    const matching = TestEntity.create("Matching");
    const other = TestEntity.create("Other");
    component.recordsDataSource().allRecords.set([matching, other]);
    component.recordsDataSource().searchText.set("matching");
    fixture.detectChanges();

    const selectAllCheckbox = fixture.nativeElement.querySelector(
      "th[mat-header-cell] mat-checkbox input",
    );
    selectAllCheckbox.click();
    fixture.detectChanges();

    expect(component.selectedRecords()).toEqual([matching]);
    expect(selectAllCheckbox.checked).toBe(true);
  });

  it("should filter data based on filter definition", () => {
    const c1 = TestEntity.create("Matching");
    c1.dateOfBirth = new DateWithAge(moment().subtract(1, "years").toDate());
    const c2 = TestEntity.create("Not Matching");
    c2.dateOfBirth = new DateWithAge(moment().subtract(2, "years").toDate());
    const c3 = TestEntity.create("Matching");
    c3.dateOfBirth = new DateWithAge(moment().subtract(3, "years").toDate());

    component.recordsDataSource().allRecords.set([c1, c2, c3]);
    fixture.componentRef.setInput("filter", { name: "Matching" });
    fixture.detectChanges();

    expect(component.recordsDataSource().data).toEqual([c1, c3]);

    fixture.componentRef.setInput("filter", {
      name: "Matching",
      "dateOfBirth.age": { $gte: 2 },
    });
    fixture.detectChanges();

    expect(component.recordsDataSource().data).toEqual([c3]);

    const c4 = TestEntity.create("Matching");
    c4.dateOfBirth = new DateWithAge(moment().subtract(4, "years").toDate());
    const c5 = TestEntity.create("Not Matching");

    component.recordsDataSource().allRecords.set([c1, c2, c3, c4, c5]);
    fixture.detectChanges();

    expect(component.recordsDataSource().data).toEqual([c3, c4]);
  });

  it("should remove an entity if it does not pass the filter anymore", async () => {
    const child = new TestEntity();
    child.category = genders[1];
    component.recordsDataSource().allRecords.set([child]);
    fixture.componentRef.setInput("filter", {
      "category.id": genders[1].id,
    } as any);
    fixture.detectChanges();

    expect(component.recordsDataSource().data).toEqual([child]);

    child.category = genders[2];
    component.recordsDataSource().allRecords.set([child]); // parent component has to update the records Input array
    fixture.detectChanges();

    expect(component.recordsDataSource().data).toEqual([]);
  });

  it("should only show active relations by default", async () => {
    const active1 = new Entity();
    active1.inactive = false;
    // records that were never archived do not have the property at all
    const neverArchived = new Entity();
    const inactive = new Entity();
    inactive.inactive = true;

    component
      .recordsDataSource()
      .allRecords.set([active1, neverArchived, inactive]);
    fixture.detectChanges();

    expect(component.recordsDataSource().data).toEqual([
      active1,
      neverArchived,
    ]);
  });

  it("should keep an $or of the configured filter when hiding archived records", () => {
    const configuredFilter = {
      $or: [{ category: "a" }, { category: "b" }],
    } as DataFilter<Entity>;
    fixture.componentRef.setInput("filter", configuredFilter);
    fixture.detectChanges();

    expect(component.effectiveFilter()).toEqual({
      $and: [NOT_ARCHIVED_FILTER, configuredFilter],
    });

    component.showInactive.set(true);
    fixture.detectChanges();

    expect(component.effectiveFilter()).toEqual(configuredFilter);
  });

  it("should not wrap an empty filter, which a database query would match nothing for", () => {
    fixture.componentRef.setInput("filter", undefined);
    fixture.detectChanges();

    expect(component.effectiveFilter()).toEqual(NOT_ARCHIVED_FILTER);
  });

  it("should hide the archived toggle for a type that cannot be archived", () => {
    fixture.componentRef.setInput("showInactiveToggle", false);
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector(".filter-inactive-toggle"),
    ).toBeNull();
  });

  it("should overwrite entity schema fields with customColumn config", async () => {
    fixture.componentRef.setInput("entityType", TestEntity);
    const customField = {
      id: "name",
      label: "Custom Name Label",
    };
    fixture.componentRef.setInput("customColumns", [customField]);
    fixture.detectChanges();

    expect(
      component._columns().find((c) => c.id === customField.id).label,
    ).toBe(customField.label);
  });

  it("should skip an incompletely configured column instead of failing the whole table", () => {
    const errorSpy = vi.spyOn(Logging, "error").mockImplementation(() => {});
    mockFormService.extendFormFieldConfig.mockImplementation((c) => {
      if (c?.id === "broken") {
        throw new Error("field has no id");
      }
      return toFormFieldConfig(c);
    });

    fixture.componentRef.setInput("entityType", TestEntity);
    fixture.componentRef.setInput("customColumns", [
      { id: "name" },
      { id: "broken" },
      { id: "other" },
    ]);
    fixture.detectChanges();

    expect(component._customColumns().map((c) => c.id)).toEqual([
      "name",
      "other",
    ]);
    expect(errorSpy).toHaveBeenCalled();
  });

  it("should skip a malformed customColumns entry when no entityType is set", () => {
    // toFormFieldConfig (the path used without an entityType) never throws,
    // so a null/malformed entry needs an explicit id check, not just a try/catch
    const errorSpy = vi.spyOn(Logging, "error").mockImplementation(() => {});
    fixture.componentRef.setInput("customColumns", [
      { id: "a" },
      null as unknown as FormFieldConfig,
      { id: "b" },
    ]);
    fixture.detectChanges();

    expect(component._customColumns().map((c) => c.id)).toEqual(["a", "b"]);
    expect(component._columnsToDisplay()).toEqual(["a", "b"]);
    expect(errorSpy).toHaveBeenCalled();
  });

  it("should skip a null/non-string entry in columnsToDisplay instead of failing the whole table", () => {
    const errorSpy = vi.spyOn(Logging, "error").mockImplementation(() => {});
    fixture.componentRef.setInput("entityType", TestEntity);
    fixture.componentRef.setInput("columnsToDisplay", [
      "name",
      null as unknown as string,
      "other",
    ]);
    fixture.detectChanges();

    expect(component._columnsToDisplay()).toEqual(["name", "other"]);
    expect(errorSpy).toHaveBeenCalled();
  });

  it("should skip a dangling column id with no matching column instead of failing the whole table", () => {
    const errorSpy = vi.spyOn(Logging, "error").mockImplementation(() => {});
    fixture.componentRef.setInput("entityType", TestEntity);
    fixture.componentRef.setInput("columnsToDisplay", [
      "name",
      "field-that-was-deleted",
      "other",
    ]);
    fixture.detectChanges();

    expect(component._columnsToDisplay()).toEqual(["name", "other"]);
    expect(errorSpy).toHaveBeenCalled();
  });

  it.each([
    [true, 1],
    [false, 0],
  ])(
    "with editable=%s offers %i create button in the header and no action buttons in the rows",
    (editable, expectedCreateButtons) => {
      fixture.componentRef.setInput("editable", editable);
      fixture.componentRef.setInput("entityType", TestEntity);
      fixture.componentRef.setInput("columnsToDisplay", ["name"]);
      component.recordsDataSource().allRecords.set([TestEntity.create("A")]);
      fixture.detectChanges();

      const table: HTMLElement = fixture.nativeElement;
      expect(table.querySelectorAll("th button")).toHaveLength(
        expectedCreateButtons,
      );
      expect(table.querySelector("td")).not.toBeNull();
      expect(table.querySelectorAll("td button")).toHaveLength(0);
    },
  );

  it("should display a column that the parent component defines through a projected matColumnDef", () => {
    @Component({
      template: `
        <app-entities-table
          [entityType]="entityType"
          [columnsToDisplay]="['_customStatus', 'name']"
          [recordsDataSource]="dataSource"
          [editable]="false"
        >
          <ng-container matColumnDef="_customStatus">
            <th mat-header-cell *matHeaderCellDef>Status</th>
            <td mat-cell *matCellDef="let row">custom status cell</td>
          </ng-container>
        </app-entities-table>
      `,
      imports: [EntitiesTableComponent, MatTableModule],
    })
    class HostComponent {
      entityType = TestEntity;
      dataSource = TestBed.inject(InMemoryDataSource);
    }

    const errorSpy = vi.spyOn(Logging, "error").mockImplementation(() => {});
    errorSpy.mockClear();
    const hostFixture = TestBed.createComponent(HostComponent);
    hostFixture.componentInstance.dataSource.allRecords.set([new TestEntity()]);
    hostFixture.detectChanges();

    expect(errorSpy).not.toHaveBeenCalledWith(
      "Could not display an unknown table column",
      expect.anything(),
    );
    const table: HTMLElement = hostFixture.nativeElement;
    expect(table.textContent).toContain("custom status cell");
    expect(table.querySelector(".mat-column-_customStatus")).not.toBeNull();
  });

  it("should set noSorting if dataType cannot be sorted properly", () => {
    fixture.componentRef.setInput("entityType", Note);
    fixture.detectChanges();

    // uses `relatedEntities` as an example isArray/entity field; this exercises
    // generic column sorting behavior, not anything Note-specific
    expect(
      component._columns().find((c) => c.id === "relatedEntities").noSorting,
    ).toBe(true);
  });

  it("should navigate to '/new' route on newly created entities", () => {
    const navigateSpy = TestBed.inject(Router).navigate;
    fixture.componentRef.setInput("clickMode", "navigate");
    fixture.detectChanges();

    const child = new TestEntity();
    expect(child.isNew).toBe(true);
    component.showEntity(child);
    expect(navigateSpy).toHaveBeenCalledWith(["/c/test-entity", "new"]);

    child._rev = "1-existing";
    expect(child.isNew).toBe(false);
    component.showEntity(child);
    expect(navigateSpy).toHaveBeenCalledWith([
      "/c/test-entity",
      child.getId(true),
    ]);
  });

  it("should go to first page if filter is changed", () => {
    const fpSpy = vi.spyOn(
      component.recordsDataSource().paginator,
      "firstPage",
    );

    fixture.componentRef.setInput("filter", { name: "" });
    TestBed.tick();

    expect(fpSpy).toHaveBeenCalled();
  });

  describe("extension points of the data source", () => {
    let dataSource: ExtendedTestDataSource;

    beforeEach(async () => {
      const registry = TestBed.inject(ComponentRegistry);
      registry.add("TestRowPrefix", async () => TestRowPrefixComponent);
      registry.add("TestRowSuffix", async () => TestRowSuffixComponent);
      // the registry is shared by all specs of a test worker
      onTestFinished(() => {
        registry.delete("TestRowPrefix");
        registry.delete("TestRowSuffix");
      });
      dataSource = TestBed.runInInjectionContext(
        () => new ExtendedTestDataSource(),
      );
      fixture.componentRef.setInput("recordsDataSource", dataSource);
      fixture.componentRef.setInput("entityType", TestEntity);
      fixture.componentRef.setInput("columnsToDisplay", ["name", "other"]);
      fixture.componentRef.setInput("sortBy", {
        active: "name",
        direction: "asc",
      });
      fixture.componentRef.setInput("selectable", true);
      fixture.componentRef.setInput("editable", true);
      fixture.detectChanges();
    });

    function renderedRow(record: TestEntity): HTMLElement {
      const index = dataSource.renderedRows().indexOf(record);
      return fixture.nativeElement.querySelectorAll("tr[mat-row]")[index];
    }

    it("renders the components and CSS class of the row options", async () => {
      const [decorated, plain] = ["A", "B"].map((name) =>
        TestEntity.create(name),
      );
      dataSource.allRecords.set([decorated, plain]);
      dataSource.optionsById.set(
        new Map([
          [
            decorated.getId(),
            {
              prefix: { component: "TestRowPrefix" },
              suffix: { component: "TestRowSuffix" },
              cssClass: "decorated",
            },
          ],
        ]),
      );
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      const prefixCell = renderedRow(decorated)
        .querySelector("app-test-row-prefix")
        ?.closest("td");
      // the first column holding record data, after the select and "+" columns
      expect(prefixCell?.classList).toContain("mat-column-name");
      const prefixContainer = prefixCell.querySelector(
        "app-test-row-prefix",
      ).parentElement;
      // side by side in the cell: prefix, the field, suffix
      expect(
        [...prefixContainer.children].map((child) => child.localName),
      ).toEqual([
        "app-test-row-prefix",
        "app-entity-field-view",
        "app-test-row-suffix",
      ]);
      // the prefix can span the full height of the row and draw over the row divider
      expect(getComputedStyle(prefixContainer).height).toBe("100%");
      expect(getComputedStyle(prefixCell).overflow).toBe("visible");
      expect(renderedRow(decorated).classList).toContain("decorated");
      expect(renderedRow(decorated).classList).toContain("table-row");
      expect(
        renderedRow(plain).querySelector("app-test-row-prefix"),
      ).toBeNull();
      expect(renderedRow(plain).classList).not.toContain("decorated");
    });

    it("keeps the field view of the first cell when its prefix comes or goes", async () => {
      const record = TestEntity.create("A");
      dataSource.allRecords.set([record]);
      fixture.detectChanges();
      const fieldView = () =>
        renderedRow(record).querySelector(
          "td.mat-column-name app-entity-field-view",
        );
      const initialFieldView = fieldView();

      dataSource.optionsById.set(
        new Map([[record.getId(), { prefix: { component: "TestRowPrefix" } }]]),
      );
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(
        renderedRow(record).querySelector("app-test-row-prefix"),
      ).not.toBeNull();
      expect(fieldView()).toBe(initialFieldView);
    });

    it("never selects a row whose row options mark it as not selectable", () => {
      const [a, locked, c] = ["A", "B", "C"].map((name) =>
        TestEntity.create(name),
      );
      dataSource.allRecords.set([a, locked, c]);
      dataSource.optionsById.set(
        new Map([[locked.getId(), { selectable: false }]]),
      );
      fixture.detectChanges();

      const checkbox = (record: TestEntity) =>
        renderedRow(record).querySelector<HTMLInputElement>(
          "td mat-checkbox input",
        );
      expect(checkbox(locked).disabled).toBe(true);

      component.onRowMouseDown(new MouseEvent("mousedown"), a);
      component.onRowMouseDown(
        new MouseEvent("mousedown", { shiftKey: true }),
        c,
      );
      fixture.detectChanges();
      expect(component.selectedRecords()).toEqual([a, c]);

      component.onRowMouseDown(new MouseEvent("mousedown"), locked);
      fixture.detectChanges();
      expect(component.selectedRecords()).toEqual([a, c]);

      // also when the host selects it
      component.selectedRecords.set([a, locked]);
      fixture.detectChanges();
      expect(component.selectedRecords()).toEqual([a]);

      component.selectedRecords.set([]);
      fixture.detectChanges();
      fixture.nativeElement
        .querySelector("th[mat-header-cell] mat-checkbox input")
        .click();
      fixture.detectChanges();
      expect(component.selectedRecords()).toEqual([a, c]);
      // all selectable rows are selected
      expect(
        fixture.nativeElement.querySelector(
          "th[mat-header-cell] mat-checkbox input",
        ).checked,
      ).toBe(true);
    });

    it("shows all rows and no paginator while the data source does not use pagination", () => {
      const unpaged = TestBed.runInInjectionContext(
        () => new UnpagedTestDataSource(),
      );
      fixture.componentRef.setInput("recordsDataSource", unpaged);
      unpaged.allRecords.set(
        Array.from({ length: 12 }, (_, i) => TestEntity.create(`R${i}`)),
      );
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector("mat-paginator")).toBeNull();
      expect(
        fixture.nativeElement.querySelectorAll("tr[mat-row]"),
      ).toHaveLength(12);

      unpaged.usesPagination.set(true);
      fixture.detectChanges();
      expect(
        fixture.nativeElement.querySelector("mat-paginator"),
      ).not.toBeNull();
      expect(
        fixture.nativeElement.querySelectorAll("tr[mat-row]"),
      ).toHaveLength(10);

      // the removed paginator does not keep paging the data source
      unpaged.usesPagination.set(false);
      fixture.detectChanges();
      expect(
        fixture.nativeElement.querySelectorAll("tr[mat-row]"),
      ).toHaveLength(12);
    });

    it("keeps the data source paged while the table is destroyed", () => {
      dataSource.allRecords.set(
        Array.from({ length: 12 }, (_, i) => TestEntity.create(`R${i}`)),
      );
      fixture.detectChanges();

      fixture.destroy();

      // rendering all rows once during teardown is slow for a long list
      expect(dataSource.renderedRows()).toHaveLength(10);
    });

    it("keeps a selected record that select all leaves out, without selecting it through select all", () => {
      const [a, skipped] = ["A", "B"].map((name) => TestEntity.create(name));
      dataSource.allRecords.set([a, skipped]);
      fixture.detectChanges();
      component.selectedRecords.set([a, skipped]);

      dataSource.optionsById.set(
        new Map([[skipped.getId(), { inSelectAll: false }]]),
      );
      fixture.detectChanges();
      expect(component.selectedRecords()).toEqual([a, skipped]);
      const selectAll = (): HTMLInputElement =>
        fixture.nativeElement.querySelector(
          "th[mat-header-cell] mat-checkbox input",
        );
      // every record of "select all" is selected, so it unselects all
      expect(selectAll().checked).toBe(true);

      selectAll().click();
      fixture.detectChanges();
      expect(component.selectedRecords()).toEqual([]);
      selectAll().click();
      fixture.detectChanges();
      expect(component.selectedRecords()).toEqual([a]);
    });

    it("unselects a selected record once its row options make it not selectable", () => {
      const [a, b] = ["A", "B"].map((name) => TestEntity.create(name));
      dataSource.allRecords.set([a, b]);
      fixture.detectChanges();
      component.selectedRecords.set([a, b]);

      dataSource.optionsById.set(new Map([[b.getId(), { selectable: false }]]));
      fixture.detectChanges();

      expect(component.selectedRecords()).toEqual([a]);
    });
  });
});

/** a data source of a feature module, with row options */
class ExtendedTestDataSource extends InMemoryDataSource<TestEntity> {
  readonly optionsById = signal<ReadonlyMap<string, RowOptions>>(new Map());

  override rowOptionsOf(record: TestEntity): RowOptions | undefined {
    return this.optionsById().get(record.getId());
  }
}

/** a data source of a feature module that shows all rows at once */
class UnpagedTestDataSource extends InMemoryDataSource<TestEntity> {
  override readonly usesPagination = signal(false);
}

@Component({ selector: "app-test-row-prefix", template: "&gt;" })
class TestRowPrefixComponent {}

@Component({ selector: "app-test-row-suffix", template: "(3)" })
class TestRowSuffixComponent {}
