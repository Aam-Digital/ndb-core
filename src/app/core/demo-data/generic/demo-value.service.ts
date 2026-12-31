import { inject, Injectable } from "@angular/core";
import {
  DEMO_VALUE_GENERATOR,
  DemoValueContext,
  DemoValueGenerator,
} from "./demo-value-generator";
import { EntitySchemaField } from "../../entity/schema/entity-schema-field";

/** Routes a field to the demo value generator registered for its datatype. */
@Injectable()
export class DemoValueService {
  private readonly generators = new Map<string, DemoValueGenerator>(
    (inject(DEMO_VALUE_GENERATOR, { optional: true }) ?? []).map(
      (generator) => [generator.dataType, generator],
    ),
  );

  /** `undefined` for a datatype without a generator, so that field stays empty. */
  generate(field: EntitySchemaField, context: DemoValueContext): unknown {
    return this.generators.get(field.dataType)?.generate(field, context);
  }

  /** What the datatype makes of a value the recipe or a sample spells out. */
  store(
    field: EntitySchemaField,
    raw: unknown,
    context: DemoValueContext,
  ): unknown {
    const generator = this.generators.get(field.dataType);
    return generator?.store ? generator.store(raw, field, context) : raw;
  }

  /** Whether the datatype would rather invent a value than repeat a static default. */
  ignoresStaticDefault(field: EntitySchemaField): boolean {
    return this.generators.get(field.dataType)?.ignoresStaticDefault === true;
  }
}
