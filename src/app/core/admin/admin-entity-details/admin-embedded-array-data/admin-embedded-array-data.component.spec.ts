import { ComponentFixture, TestBed } from "@angular/core/testing";
import { EventEmitter } from "@angular/core";
import { MatDialog } from "@angular/material/dialog";
import { AdminEmbeddedArrayDataComponent } from "./admin-embedded-array-data.component";
import { AdminEntityService } from "#src/app/core/admin/admin-entity.service";
import {
  DatabaseEntity,
  EntityRegistry,
} from "#src/app/core/entity/database-entity.decorator";
import { Entity } from "#src/app/core/entity/model/entity";
import { EntitySchemaService } from "#src/app/core/entity/schema/entity-schema.service";
import { EntityConfigService } from "#src/app/core/entity/entity-config.service";
import { SchemaEmbedDatatype } from "#src/app/core/basic-datatypes/schema-embed/schema-embed.datatype";
import { AttendanceItem } from "#src/app/features/attendance/model/attendance-item";
import {
  MatDialogMock,
  mockMatDialog,
  mockMatDialogRef,
} from "#src/app/utils/test-utils/dialog-mocks";

@DatabaseEntity("AdminEmbeddedArrayDataTest")
class AdminEmbeddedArrayDataTest extends Entity {}

// built without the constructor, which injects services this spec does not provide
/** a datatype whose columns are all configured in the field's `additional` */
const configuredColumnsDatatype: SchemaEmbedDatatype = Object.create(
  SchemaEmbedDatatype.prototype,
);

/** a datatype taking its columns from a class, which `additional` only overrides (like "attendance") */
const inheritedColumnsDatatype: SchemaEmbedDatatype = Object.assign(
  Object.create(SchemaEmbedDatatype.prototype),
  { embeddedType: AttendanceItem },
);

describe("AdminEmbeddedArrayDataComponent", () => {
  let component: AdminEmbeddedArrayDataComponent;
  let fixture: ComponentFixture<AdminEmbeddedArrayDataComponent>;
  let updateSchemaField: ReturnType<typeof vi.fn>;
  let dialog: MatDialogMock;

  beforeEach(async () => {
    AdminEmbeddedArrayDataTest.schema.set("contactPersons", {
      dataType: "schema-embed-array",
      label: "Contact Persons",
      additional: { role: { dataType: "string", label: "Role" } },
    });
    updateSchemaField = vi.fn();
    dialog = mockMatDialog();

    await TestBed.configureTestingModule({
      imports: [AdminEmbeddedArrayDataComponent],
      providers: [
        EntityRegistry,
        {
          provide: AdminEntityService,
          useValue: {
            entitySchemaUpdated: new EventEmitter<void>(),
            updateSchemaField,
          },
        },
        {
          // the config document is not part of these tests: nothing to restore from it
          provide: EntityConfigService,
          useValue: { getRawFieldAdditional: (_t, _id, edited) => edited },
        },
        {
          provide: EntitySchemaService,
          useValue: {
            getDatatypeOrDefault: (dataType: string) =>
              dataType === "attendance"
                ? inheritedColumnsDatatype
                : configuredColumnsDatatype,
          },
        },
      ],
    })
      .overrideProvider(MatDialog, { useValue: dialog })
      .compileComponents();

    fixture = TestBed.createComponent(AdminEmbeddedArrayDataComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput("entityType", AdminEmbeddedArrayDataTest);
    fixture.componentRef.setInput("config", { property: "contactPersons" });
  });

  it.each([
    ["contactPersons", 'Configure field "Contact Persons"'],
    ["missingField", 'The field "missingField" displayed in this section'],
  ])(
    "offers to configure the displayed field only if it exists (property: %s)",
    (property, expectedText) => {
      fixture.componentRef.setInput("config", { property });
      fixture.detectChanges();

      expect(fixture.nativeElement.textContent).toContain(expectedText);
    },
  );

  it("updates the entity type's schema with the field edited in the dialog", () => {
    const editedField = {
      ...AdminEmbeddedArrayDataTest.schema.get("contactPersons"),
      id: "contactPersons",
      label: "Contacts",
    };
    dialog.open.mockReturnValue(mockMatDialogRef(editedField));

    component.openFieldConfig();

    expect(dialog.open.mock.calls[0][1].data.entitySchemaField).toEqual(
      expect.objectContaining({
        id: "contactPersons",
        label: "Contact Persons",
      }),
    );
    expect(updateSchemaField).toHaveBeenCalledWith(
      AdminEmbeddedArrayDataTest,
      "contactPersons",
      editedField,
    );
  });

  it("keeps the schema if the dialog is cancelled", () => {
    dialog.open.mockReturnValue(mockMatDialogRef(undefined));

    component.openFieldConfig();

    expect(updateSchemaField).not.toHaveBeenCalled();
  });

  it("does not offer the columns editor for a field whose columns come from a class", () => {
    // the editor would show none of the inherited columns and could not remove them
    AdminEmbeddedArrayDataTest.schema.set("attendance", {
      dataType: "attendance",
      label: "Attendance",
    });
    fixture.componentRef.setInput("config", { property: "attendance" });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).not.toContain(
      "Configure columns",
    );
    expect(fixture.nativeElement.textContent).toContain(
      'Configure field "Attendance"',
    );
  });

  it("says that a section with its own column selection does not follow the field", () => {
    fixture.componentRef.setInput("config", {
      property: "contactPersons",
      columns: ["role"],
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain(
      "shows its own selection of columns",
    );
  });

  it("stores the columns applied in the popup in the field's settings", () => {
    const columns = {
      role: { dataType: "string", label: "Role" },
      phone: { dataType: "string", label: "Phone" },
    };
    dialog.open.mockReturnValue(mockMatDialogRef({ columns }));

    component.openColumnsConfig();

    expect(updateSchemaField).toHaveBeenCalledWith(
      AdminEmbeddedArrayDataTest,
      "contactPersons",
      expect.objectContaining({ additional: columns }),
    );
  });

  it("keeps the columns when the popup is closed without applying them", () => {
    // "" is what the "Cancel" and "X" buttons close with (`mat-dialog-close` holds no value)
    dialog.open.mockReturnValue(mockMatDialogRef(""));

    component.openColumnsConfig();

    expect(updateSchemaField).not.toHaveBeenCalled();
  });
});
