import { ComponentFixture, TestBed } from "@angular/core/testing";

import { AdminEntityComponent } from "./admin-entity.component";
import { AdminEntityDetailsComponent } from "../admin-entity-details/admin-entity-details/admin-entity-details.component";
import { ConfigService } from "../../config/config.service";
import {
  mockEntityMapperProvider,
  MockEntityMapperService,
} from "../../entity/entity-mapper/mock-entity-mapper-service";
import {
  EntityDetailsConfig,
  Panel,
} from "../../entity-details/EntityDetailsConfig";
import { DatabaseEntity } from "../../entity/database-entity.decorator";
import { Entity } from "../../entity/model/entity";
import { DatabaseField } from "../../entity/database-field.decorator";
import { Config } from "../../config/config";
import { CoreTestingModule } from "../../../utils/core-testing.module";
import { CoreModule } from "../../core.module";
import { EntityTypeLabelPipe } from "../../common-components/entity-type-label/entity-type-label.pipe";
import { MatTabsModule } from "@angular/material/tabs";
import { NoopAnimationsModule } from "@angular/platform-browser/animations";
import { FontAwesomeTestingModule } from "@fortawesome/angular-fontawesome/testing";
import { EntityMapperService } from "../../entity/entity-mapper/entity-mapper.service";
import { EntityActionsService } from "../../entity/entity-actions/entity-actions.service";
import { ActivatedRoute } from "@angular/router";
import { of } from "rxjs";
import { EntitySchemaField } from "../../entity/schema/entity-schema-field";
import { AdminEntityLinkedRecordsComponent } from "./admin-entity-linked-records/admin-entity-linked-records.component";
import { AdminEntityService } from "../admin-entity.service";
import { AdminEntitySectionsService } from "./admin-entity-sections.service";
import { DynamicComponentConfig } from "../../config/dynamic-components/dynamic-component-config.interface";

describe("AdminEntityComponent", () => {
  let component: AdminEntityComponent;
  let fixture: ComponentFixture<AdminEntityComponent>;

  let mockConfigService: any;
  let entityMapper: MockEntityMapperService;

  let config;
  let viewConfig: DynamicComponentConfig<EntityDetailsConfig>;
  let viewConfigId, entityConfigId;

  @DatabaseEntity("AdminTest")
  class AdminTestEntity extends Entity {
    static override readonly ENTITY_TYPE = "AdminTest";
    static override label = "Admin Test";
    static override enableUserAccounts = false;

    @DatabaseField({ label: "Name" })
    name: string;
  }

  @DatabaseEntity("AdminRelatedTest")
  class AdminRelatedTestEntity extends Entity {
    @DatabaseField({ label: "Related" })
    related: string;
  }

  beforeEach(() => {
    viewConfigId = `view:${AdminTestEntity.route.substring(1)}/:id`;
    entityConfigId = `entity:${AdminTestEntity.ENTITY_TYPE}`;
    viewConfig = {
      component: "EntityDetails",
      config: {
        entityType: AdminTestEntity.ENTITY_TYPE,
        panels: [{ title: "Tab 1", components: [] }],
      },
    };
    config = {
      [viewConfigId]: viewConfig,
      [entityConfigId]: {},
    };
    const mockActivatedRoute = {
      queryParams: of({ mode: "list" }),
    };
    mockConfigService = {
      getConfig: vi.fn(),
      getRawConfig: vi.fn(),
    };
    mockConfigService.getConfig.mockReturnValue(config[viewConfigId]);
    // the raw config is read to keep multi-lingual labels editable
    mockConfigService.getRawConfig.mockImplementation(
      (id: string) => config[id],
    );

    TestBed.configureTestingModule({
      imports: [
        AdminEntityDetailsComponent,
        CoreTestingModule,
        CoreModule,
        EntityTypeLabelPipe,
        MatTabsModule,
        NoopAnimationsModule,
        FontAwesomeTestingModule,
      ],
      providers: [
        ...mockEntityMapperProvider([new Config(Config.CONFIG_KEY, config)]),
        {
          provide: ConfigService,
          useValue: mockConfigService,
        },
        {
          provide: EntityActionsService,
          useValue: {
            showSnackbarConfirmationWithUndo: vi.fn(),
          },
        },
        {
          provide: ActivatedRoute,
          useValue: mockActivatedRoute,
        },
      ],
    });
    // the list of records in a registered section is not under test here
    TestBed.overrideComponent(AdminEntityLinkedRecordsComponent, {
      set: { template: "", imports: [] },
    });
    fixture = TestBed.createComponent(AdminEntityComponent);
    component = fixture.componentInstance;
    entityMapper = TestBed.inject(
      EntityMapperService,
    ) as MockEntityMapperService;

    fixture.componentRef.setInput("entityType", AdminTestEntity.ENTITY_TYPE);

    fixture.detectChanges();
  });

  it("should reset all entity schema changes on cancel", () => {
    // simulate schema changes done through the field config popup form
    AdminTestEntity.schema.set("testCancelField", { label: "New field" });
    const existingField = AdminTestEntity.schema.get("name");
    const originalLabelOfExisting = existingField.label;
    existingField.label = "Changed existing field";
    component.configEntitySettings.set({ label: "new entity label" });

    component.cancel();

    expect(AdminTestEntity.schema.has("testCancelField")).toBe(false);
    expect(AdminTestEntity.schema.get("name").label).toBe(
      originalLabelOfExisting,
    );
    expect(AdminTestEntity.label).toBe("Admin Test");

    // cleanup
    AdminTestEntity.schema.delete("testCancelField");
  });

  it.each([
    ["save", "Changed"],
    ["cancel", "Related"],
  ] as const)(
    "should include other entity types edited from the page on %s",
    async (action, expectedLabel) => {
      const adminEntityService = TestBed.inject(AdminEntityService);
      adminEntityService.updateSchemaField(AdminRelatedTestEntity, "related", {
        label: "Changed",
      });
      adminEntityService.relatedEntityModified.next(AdminRelatedTestEntity);

      await component[action]();

      expect(AdminRelatedTestEntity.schema.get("related").label).toBe(
        expectedLabel,
      );
      const savedConfig = entityMapper.get(
        Config.ENTITY_TYPE,
        Config.CONFIG_KEY,
      ) as Config;
      expect(
        savedConfig.data["entity:AdminRelatedTest"]?.attributes.related.label,
      ).toBe(action === "save" ? "Changed" : undefined);

      // cleanup
      AdminRelatedTestEntity.schema.set("related", { label: "Related" });
    },
  );

  it("should show a section registered by a feature module when its nav item is clicked", () => {
    TestBed.inject(AdminEntitySectionsService).addSections({
      id: "testSection",
      label: "Test Section",
      entityType: AdminTestEntity.ENTITY_TYPE,
      property: "name",
      columns: ["name"],
    });
    fixture = TestBed.createComponent(AdminEntityComponent);
    fixture.componentRef.setInput("entityType", AdminTestEntity.ENTITY_TYPE);
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector("app-admin-entity-linked-records")).toBeNull();

    const navItem = Array.from(
      element.querySelectorAll<HTMLElement>("mat-list-item"),
    ).find((item) => item.textContent.includes("Test Section"));
    navItem.click();
    fixture.detectChanges();

    expect(
      element.querySelector("app-admin-entity-linked-records"),
    ).not.toBeNull();
  });

  it("should save schema and view config", async () => {
    const newSchemaField: EntitySchemaField = {
      label: "New field",
    };
    AdminTestEntity.schema.set("testSaveField", newSchemaField);

    const newPanel: Panel = {
      title: "New Panel",
      components: [],
    };
    (component.configDetailsView().config as EntityDetailsConfig).panels.push(
      newPanel,
    );

    await component.save();

    await fixture.whenStable();

    const expectedViewConfig = {
      entityType: AdminTestEntity.ENTITY_TYPE,
      panels: [{ title: "Tab 1", components: [] }, newPanel],
    };

    const expectedEntityConfig = {
      label: "Admin Test",
      labelPlural: "Admin Test",
      icon: undefined,
      color: undefined,
      toStringAttributes: ["entityId"],
      hasPII: false,
      attributes: expect.objectContaining({
        testSaveField: newSchemaField,
      }),
      enableUserAccounts: false,
    };

    const actual: Config = entityMapper.get(
      Config.ENTITY_TYPE,
      Config.CONFIG_KEY,
    ) as Config;
    expect(actual.data[viewConfigId]).toEqual({
      component: "EntityDetails",
      config: expectedViewConfig,
    });
    expect(actual.data[entityConfigId]).toEqual(expectedEntityConfig);

    // cleanup:
    AdminTestEntity.schema.delete("testSaveField");
  });

  it("should not save internal default fields to config attributes", async () => {
    const userDefinedField: EntitySchemaField = {
      label: "testField",
      dataType: "string",
    };
    AdminTestEntity.schema.set("testField", userDefinedField);

    await component.save();

    await fixture.whenStable();

    const actual: Config = entityMapper.get(
      Config.ENTITY_TYPE,
      Config.CONFIG_KEY,
    ) as Config;
    const savedAttributes = actual.data[entityConfigId].attributes;

    // Verify user-defined field IS saved
    expect(savedAttributes["testField"]).toBeDefined();
    // Verify internal fields are NOT saved
    expect(savedAttributes["_id"]).toBeUndefined();
    expect(savedAttributes["_rev"]).toBeUndefined();
    expect(savedAttributes["created"]).toBeUndefined();
    expect(savedAttributes["updated"]).toBeUndefined();
    expect(savedAttributes["inactive"]).toBeUndefined();
    expect(savedAttributes["anonymized"]).toBeUndefined();

    // cleanup:
    AdminTestEntity.schema.delete("testField");
  });
});
