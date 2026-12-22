import { TestBed } from "@angular/core/testing";

import { AdminEntityService } from "./admin-entity.service";
import { mockEntityMapperProvider } from "../entity/entity-mapper/mock-entity-mapper-service";
import {
  entityRegistry,
  EntityRegistry,
} from "../entity/database-entity.decorator";
import { EntityConfigService } from "../entity/entity-config.service";
import { EntityMapperService } from "../entity/entity-mapper/entity-mapper.service";
import { Config } from "../config/config";
import { Entity } from "../entity/model/entity";
import { DatabaseEntity } from "../entity/database-entity.decorator";

@DatabaseEntity("AdminEntityServiceTest")
class AdminEntityServiceTest extends Entity {}

describe("AdminEntityService", () => {
  let service: AdminEntityService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        ...mockEntityMapperProvider(),
        {
          provide: EntityRegistry,
          useValue: { entityRegistry },
        },
      ],
    });
    service = TestBed.inject(AdminEntityService);
  });

  it("should create and return empty object if entity config key is missing", async () => {
    const config: any = { data: {} };
    const entityConstructor: any = { ENTITY_TYPE: "NewTestEntity" };
    const result = await (service as any).getEntitySchemaFromConfig(
      config,
      entityConstructor,
    );
    const entityConfigKey =
      EntityConfigService.PREFIX_ENTITY_CONFIG + entityConstructor.ENTITY_TYPE;

    expect(result).toEqual({});
    expect(config.data[entityConfigKey]).toBe(result);
  });

  it("keeps the translations of a column of an embedded table when saving another field", async () => {
    const config = new Config();
    config.data = {
      "entity:AdminEntityServiceTest": {
        attributes: {
          documents: {
            dataType: "schema-embed-array",
            additional: {
              documentType: { label: { "en-US": "Type", de: "Typ" } },
            },
          },
        },
      },
    };
    const entityMapper = TestBed.inject(EntityMapperService);
    await entityMapper.save(config);
    // the runtime schema holds the texts resolved to the active language
    AdminEntityServiceTest.schema.set("documents", {
      dataType: "schema-embed-array",
      additional: { documentType: { label: "Type" } },
    });

    await service.setAndSaveEntityConfig(AdminEntityServiceTest);

    const saved = await entityMapper.load(Config, Config.CONFIG_KEY);
    expect(
      saved.data["entity:AdminEntityServiceTest"].attributes.documents
        .additional.documentType.label,
    ).toEqual({ "en-US": "Type", de: "Typ" });
  });
});
