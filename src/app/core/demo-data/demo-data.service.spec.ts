import { TestBed } from "@angular/core/testing";

import { DemoDataService, DemoDataServiceConfig } from "./demo-data.service";
import { EntityMapperService } from "../entity/entity-mapper/entity-mapper.service";
import { AlertService } from "../alerts/alert.service";
import { Injectable } from "@angular/core";
import { DemoDataGenerator } from "./demo-data-generator";
import { Entity } from "../entity/model/entity";
import { Database } from "../database/database";
import { DatabaseResolverService } from "../database/database-resolver.service";
import { EntityRegistry } from "../entity/database-entity.decorator";
import { ConfigService } from "../config/config.service";
import { of } from "rxjs";
import type { Mock } from "vitest";
import { GenericDemoDataEngine } from "./generic/generic-demo-data-engine";
import { DemoEntityStore } from "./generic/demo-entity-store";

/** what the stub generator requires, set by each test before the service runs */
let requiredTypes: string[] = [];
/** the steps of a run, in the order they happened */
let steps: string[] = [];

/** a generator registered through the config, to check it is picked up */
@Injectable()
class StubDemoDataGenerator extends DemoDataGenerator<Entity> {
  override requiredEntityTypes = requiredTypes;

  protected generateEntities(): Entity[] {
    steps.push("generate");
    return [new Entity("stub-record")];
  }
}

type EntityMapperMock = Pick<EntityMapperService, "saveAll"> & {
  saveAll: Mock;
};

type DatabaseMock = Pick<Database, "isEmpty"> & {
  isEmpty: Mock;
};

describe("DemoDataService", () => {
  let mockEntityMapper: EntityMapperMock;
  let mockDatabase: DatabaseMock;
  let mockGeneratorsProviders;
  /** ids the engine can see in the store at the moment it links references */
  let recordsWhenLinking: string[];

  beforeEach(() => {
    requiredTypes = [];
    steps = [];
    recordsWhenLinking = [];
    mockEntityMapper = {
      saveAll: vi.fn(() => {
        steps.push("save");
        return Promise.resolve([]);
      }),
    };
    mockDatabase = {
      isEmpty: vi.fn(),
    };
    mockDatabase.isEmpty.mockResolvedValue(true);
    mockGeneratorsProviders = [
      { provide: StubDemoDataGenerator, useClass: StubDemoDataGenerator },
    ];

    TestBed.configureTestingModule({
      providers: [
        DemoDataService,
        { provide: EntityMapperService, useValue: mockEntityMapper },
        {
          provide: AlertService,
          useValue: {
            addWarning: vi.fn(),
          },
        },
        {
          provide: DemoDataServiceConfig,
          useValue: { dataGeneratorProviders: mockGeneratorsProviders },
        },
        {
          provide: DatabaseResolverService,
          useValue: { getDatabase: () => mockDatabase },
        },
        {
          provide: ConfigService,
          useValue: { configUpdates: of({}) },
        },
        {
          provide: GenericDemoDataEngine,
          useValue: {
            init: (types: string[]) => {
              steps.push("init:" + types.join(","));
              return Promise.resolve();
            },
            get entities() {
              steps.push("engine");
              return [];
            },
            fillRemainingFields: () => undefined,
            linkReferences: () => {
              steps.push("link");
              recordsWhenLinking = TestBed.inject(DemoEntityStore)
                .get("Entity")
                .map((record) => record.getId());
            },
          },
        },
        mockGeneratorsProviders,
        {
          provide: EntityRegistry,
          useValue: { has: (type) => type === "Known" },
        },
        DemoEntityStore,
      ],
    });
  });

  it("should be created", () => {
    const service: DemoDataService = TestBed.inject(DemoDataService);
    expect(service).toBeTruthy();
  });

  it("collects the records of every generator before it links and saves them", async () => {
    requiredTypes = ["Known"];
    const service: DemoDataService = TestBed.inject(DemoDataService);

    await service.publishDemoData();

    // the engine must know what it may not touch, and link only once every
    // generator has produced its records - otherwise references find nothing
    // the engine is a step of its own, before the generators that build on it
    expect(steps).toEqual([
      "init:Known",
      "engine",
      "generate",
      "link",
      "save",
      "save",
    ]);
    expect(recordsWhenLinking).toEqual(["Entity:stub-record"]);
  });

  it("leaves nothing reserved for a generator that cannot run", async () => {
    requiredTypes = ["Missing"];
    const service: DemoDataService = TestBed.inject(DemoDataService);

    await service.publishDemoData();

    // the engine fills the type generically instead of skipping it
    expect(steps).toEqual(["init:", "engine", "link", "save", "save"]);
  });

  it("should register generator but not config providers", async () => {
    const service: DemoDataService = TestBed.inject(DemoDataService);
    await service.publishDemoData();

    expect(service.dataGenerators).toHaveLength(1);
  });
});
