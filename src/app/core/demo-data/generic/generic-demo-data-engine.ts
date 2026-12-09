import { inject, Injectable } from "@angular/core";
import { HttpStatusCode } from "@angular/common/http";
import { DemoDataGenerator } from "../demo-data-generator";
import { Entity } from "../../entity/model/entity";
import { EntitySchema } from "../../entity/schema/entity-schema";
import { EntitySchemaField } from "../../entity/schema/entity-schema-field";
import { Config } from "../../config/config";
import { ConfigService } from "../../config/config.service";
import { EntityMapperService } from "../../entity/entity-mapper/entity-mapper.service";
import { resolveLocaleConfig } from "../../language/active-locale";
import { Logging } from "../../logging/logging.service";
import { asArray } from "../../../utils/asArray";
import { get } from "lodash-es";
import { faker } from "../faker";
import { createEntityOfType } from "../create-entity-of-type";
import { DemoValueService } from "./demo-value.service";
import { DemoEntityStore } from "./demo-entity-store";
import { DemoValueContext } from "./demo-value-generator";
import { generateByFieldName, startFieldOf } from "./demo-name-heuristics";
import {
  DEFAULT_RECORD_COUNT,
  DEMO_DATA_CONFIG_ID,
  DemoDataSpec,
  DemoEntitySpec,
  DemoFieldSpec,
} from "./demo-data-spec";

// EntityConfigService.PREFIX_ENTITY_CONFIG is deprecated and due to become private
const ENTITY_CONFIG_PREFIX = "entity:";
const MAX_EMBED_DEPTH = 3;
const MAX_ARRAY_VALUES = 3;

/** Datatypes whose values read as text, so a field name can say more than its type. */
const TEXT_DATATYPES = ["string", "long-text"];

/**
 * What the name of a field holding the end of a period looks like, and its start.
 * Matched case-insensitively at either end of the name, so `endDate`, `dateEnd`,
 * `valid_end`, `validTo` and `toDate` all find their counterpart.
 */
/** keys that would walk out of the faker object and into the prototype chain */
const UNSAFE_PATH_KEYS = ["__proto__", "constructor", "prototype"];

/** recipe keys that say when to fill a field rather than what to put in it */
const FILL_MODIFIERS = ["nullProbability", "after", "onlyIf"];

/** whether a recipe entry decides the value itself, e.g. a pool, a faker path or bounds */
function suppliesValue(spec: DemoFieldSpec | undefined): boolean {
  return Object.keys(spec ?? {}).some((key) => !FILL_MODIFIERS.includes(key));
}

/** the entity types a reference field points at */
export function targetTypesOf(field: EntitySchemaField): string[] {
  return asArray(field.additional).filter(
    (type): type is string => typeof type === "string",
  );
}

/**
 * Framework fields a recipe may still set by naming them: what a record says about
 * itself, as opposed to what identifies it or records who touched it.
 */
const RECIPE_MAY_SET = ["inactive", "anonymized"];

/**
 * Whether the engine may write this field. The framework owns the rest, and a config
 * that re-declares one as an ordinary attribute must not make the engine invent a
 * record identity - the recipe can ask for a status flag by name.
 */
function isWritableField(
  fieldId: string,
  field: EntitySchemaField,
  askedForByName = false,
): boolean {
  if (!field) {
    return false;
  }
  if (askedForByName && RECIPE_MAY_SET.includes(fieldId)) {
    return true;
  }
  return !field.isInternalField && !isReservedField(fieldId);
}

let reservedFields: Set<string> | undefined;

/**
 * Fields the framework owns - a config may re-declare them as ordinary attributes,
 * but writing one would overwrite a record identity or archive the record.
 * Read from the base schema, so this follows whatever Entity marks as internal.
 */
function isReservedField(fieldId: string): boolean {
  reservedFields ??= new Set(
    Array.from(Entity.schema)
      .filter(([, field]) => field.isInternalField)
      .map(([id]) => id),
  );
  return reservedFields.has(fieldId);
}

/** Everything the fill of one field depends on besides the field itself. */
interface FieldFill {
  spec?: DemoFieldSpec;
  /** how far inside embedded objects this field sits, to stop endless recursion */
  depth: number;
  /** ids of the other fields of the same record */
  siblings: readonly string[];
}

/** the record currently being filled, passed down while fields resolve each other */
interface RecordFill {
  entity: Entity;
  schema: EntitySchema;
  typeSpec: DemoEntitySpec;
  siblings: readonly string[];
}

/** the fields this one has to be filled after, because its value is built from theirs */
function dependenciesOf(
  fieldId: string,
  typeSpec: DemoEntitySpec,
  siblings: readonly string[],
): string[] {
  const spec = typeSpec.fields?.[fieldId];
  const after = spec?.after ?? startFieldOf(fieldId, siblings);
  return [after, spec?.onlyIf].filter((id): id is string => !!id);
}

/**
 * The fields of a type in the order they can be filled: one a field is built from
 * comes before it, and the schema's own order decides the rest - so that the seeded
 * faker keeps producing the same records. Fields in a cycle keep their place.
 */
function fillOrderOf(schema: EntitySchema, typeSpec: DemoEntitySpec): string[] {
  const siblings = Array.from(schema.keys());
  const order: string[] = [];
  const placed = new Set<string>();
  const visiting = new Set<string>();

  const place = (fieldId: string) => {
    if (placed.has(fieldId) || visiting.has(fieldId)) {
      return;
    }

    const field = schema.get(fieldId);
    const isFilledHere =
      isWritableField(fieldId, field, !!typeSpec.fields?.[fieldId]) &&
      field.dataType !== "entity";
    if (!isFilledHere) {
      // nothing to fill, so it neither takes a place nor pulls another field forward
      placed.add(fieldId);
      return;
    }

    visiting.add(fieldId);
    for (const dependency of dependenciesOf(fieldId, typeSpec, siblings)) {
      if (schema.has(dependency)) {
        place(dependency);
      }
    }
    visiting.delete(fieldId);
    placed.add(fieldId);
    order.push(fieldId);
  };

  siblings.forEach(place);
  return order;
}

/**
 * Generates demo records for every entity type a use case configures, from the type's
 * schema and the scenario's optional `Config:DemoData` spec.
 *
 * Runs in two passes, because references can only point at records that exist:
 * {@link generateEntities} creates the records and fills their plain fields,
 * {@link linkReferences} then connects them.
 */
@Injectable()
export class GenericDemoDataEngine extends DemoDataGenerator<Entity> {
  private readonly demoValues = inject(DemoValueService);
  private readonly store = inject(DemoEntityStore);
  private readonly configService = inject(ConfigService);
  private readonly entityMapper = inject(EntityMapperService);

  private spec: DemoDataSpec = {};
  /** types a generator of its own takes care of, which this engine does not touch */
  private reservedTypes = new Set<string>();
  /** the types this engine created records for, whose references are all its to fill */
  private readonly typesGeneratedHere = new Set<string>();
  /** the fill order per type: the same for every record of it */
  private readonly fillOrders = new Map<EntitySchema, string[]>();

  /** Load the scenario's spec before generation starts. */
  async init(reservedTypes: string[] = []): Promise<void> {
    this.reservedTypes = new Set(reservedTypes);
    this.fillOrders.clear();
    this.spec = await this.loadSpec();
  }

  private async loadSpec(): Promise<DemoDataSpec> {
    try {
      const config = await this.entityMapper.load(Config, DEMO_DATA_CONFIG_ID);
      return resolveLocaleConfig((config.data ?? {}) as DemoDataSpec);
    } catch (error) {
      if (error?.status === HttpStatusCode.NotFound) {
        // a use case without a spec is normal: every type falls back to defaults
        Logging.debug("No demo data spec configured", error);
      } else {
        // untuned demo data is still better than none, but this is not the normal case
        Logging.warn("Could not read the demo data spec", error);
      }
      return {};
    }
  }

  protected generateEntities(): Entity[] {
    this.store.clear();
    this.typesGeneratedHere.clear();
    const generated: Entity[] = [];

    for (const entityType of this.entityTypesToGenerate()) {
      const typeSpec = this.spec[entityType] ?? {};
      const schema = this.entityRegistry.get(entityType).schema;

      const entities = Array.from(
        { length: typeSpec.count ?? DEFAULT_RECORD_COUNT },
        () => {
          const entity = createEntityOfType(entityType);
          this.fillFields(entity, schema, typeSpec);
          return entity;
        },
      );

      this.store.set(entityType, entities);
      if (entities.length > 0) {
        this.typesGeneratedHere.add(entityType);
      }
      generated.push(...entities);
    }

    return generated;
  }

  /**
   * Every type the use case declares, plus any the spec adds.
   *
   * Deliberately not `getEntityTypes(true)`: that requires a label and would skip
   * the join types (e.g. linking participants to events) that make lists show
   * related records. Sorted, so the seeded faker produces stable data.
   */
  private entityTypesToGenerate(): string[] {
    const declaredInConfig = this.configService
      .getAllConfigs<{ _id: string }>(ENTITY_CONFIG_PREFIX)
      .map(({ _id }) => _id.substring(ENTITY_CONFIG_PREFIX.length));

    return Array.from(new Set([...declaredInConfig, ...Object.keys(this.spec)]))
      .filter((type) => !this.reservedTypes.has(type))
      .filter(
        (type) =>
          this.entityRegistry.has(type) &&
          !this.entityRegistry.get(type).isInternalEntity,
      )
      .sort((a, b) => a.localeCompare(b));
  }

  /**
   * Fill the fields a generator of its own left empty, so its records carry
   * everything else the use case configured on that type.
   */
  fillRemainingFields(entity: Entity, entityType: string): void {
    if (!this.entityRegistry.has(entityType)) {
      return;
    }
    this.fillFields(
      entity,
      this.entityRegistry.get(entityType).schema,
      this.spec[entityType] ?? {},
    );
  }

  private fillFields(
    entity: Entity,
    schema: EntitySchema,
    typeSpec: DemoEntitySpec,
  ): void {
    const siblings = Array.from(schema.keys());
    this.applySample(entity, schema, typeSpec, siblings);

    const context: RecordFill = { entity, schema, typeSpec, siblings };
    for (const fieldId of this.fillOrder(schema, typeSpec)) {
      this.fillOneField(context, fieldId);
    }
  }

  /**
   * Fill one field, but the field its date is bound to first: a schema listing
   * `end` before `start` would otherwise generate against an empty lower bound.
   */
  private fillOneField(context: RecordFill, fieldId: string): void {
    const { entity, schema, typeSpec, siblings } = context;

    const field = schema.get(fieldId);
    const fieldSpec = typeSpec.fields?.[fieldId];
    if (!isWritableField(fieldId, field, !!fieldSpec)) {
      return;
    }
    if (field.dataType === "entity") {
      // references are filled in the second pass, once all types have records
      return;
    }
    if (entity[fieldId] !== undefined) {
      return;
    }

    const companion = fieldSpec?.onlyIf;
    if (companion && entity[companion] === undefined) {
      // the fields of one event belong together: a dropout reason without a date is noise
      return;
    }

    const fill: FieldFill = {
      spec: fieldSpec,
      depth: 0,
      siblings,
    };
    const afterField = fieldSpec?.after ?? startFieldOf(fieldId, siblings);

    let generated: unknown;
    try {
      generated = this.fillField({ ...field, id: fieldId }, fill);
    } catch (error) {
      // a recipe entry faker rejects (`yearsPast: 0`, an impossible range) costs its
      // own field, not every record of every type
      Logging.warn("Could not generate a demo value", {
        field: fieldId,
        error,
      });
      return;
    }

    const value = this.notBefore(generated, entity, afterField);
    if (value !== undefined) {
      entity[fieldId] = value;
    }
  }

  private fillOrder(schema: EntitySchema, typeSpec: DemoEntitySpec): string[] {
    let order = this.fillOrders.get(schema);
    if (!order) {
      order = fillOrderOf(schema, typeSpec);
      this.fillOrders.set(schema, order);
    }
    return order;
  }

  /**
   * Assign one of the hand-written samples of this type, which set several fields
   * together (a note sets its category, subject and text as one story).
   */
  private applySample(
    entity: Entity,
    schema: EntitySchema,
    typeSpec: DemoEntitySpec,
    siblings: readonly string[],
  ): void {
    if (!typeSpec.samples?.length) {
      return;
    }

    const sample = faker.helpers.arrayElement(typeSpec.samples);
    for (const [fieldId, raw] of Object.entries(sample ?? {})) {
      const field = schema.get(fieldId);
      if (!isWritableField(fieldId, field) || entity[fieldId] !== undefined) {
        continue;
      }
      entity[fieldId] = this.toStoredValue({ ...field, id: fieldId }, raw, {
        depth: 0,
        siblings,
      });
    }
  }

  private fillField(field: EntitySchemaField, fill: FieldFill): unknown {
    if (field.validators?.withinParent) {
      // it has to sit inside the value of a linked record, which is only linked in the
      // second pass - inventing one now would show as a warning on most records
      return undefined;
    }

    const required = field.validators?.required === true;
    if (this.leaveEmpty(field, fill.spec)) {
      return undefined;
    }

    const value = field.isArray
      ? this.generateArray(field, fill)
      : this.generateValue(field, fill);

    if (value === undefined && required && this.isTextField(field)) {
      // only text can be invented safely: another datatype would get a value its view cannot read
      return faker.lorem.word();
    }
    return value;
  }

  /**
   * Keep a date at or after the one of the field it belongs with, named by the
   * spec key `after` or guessed from both names.
   */
  private notBefore(
    value: unknown,
    entity: Entity,
    afterField: string | undefined,
  ): unknown {
    if (!afterField || !(value instanceof Date)) {
      return value;
    }

    const lowerBound = entity[afterField];
    if (!(lowerBound instanceof Date) || value >= lowerBound) {
      return value;
    }

    return faker.dateBetweenOrStart(lowerBound, faker.defaultRefDate());
  }

  /** a required field is always filled, whatever the recipe says about leaving it empty */
  private leaveEmpty(
    field: EntitySchemaField,
    fieldSpec: DemoFieldSpec | undefined,
  ): boolean {
    if (field.validators?.required === true) {
      return false;
    }
    const probability = fieldSpec?.nullProbability ?? 0;
    return probability > 0 && faker.number.float() < probability;
  }

  private generateValue(field: EntitySchemaField, fill: FieldFill): unknown {
    if (fill.spec?.valuePool?.length) {
      const pooled = faker.helpers.arrayElement(fill.spec.valuePool);
      return this.toStoredValue(field, pooled, fill);
    }
    if (fill.spec?.faker) {
      return this.fromFakerPath(fill.spec.faker, fill.spec.fakerArgs);
    }

    // A default value is only applied to a record in a form, never to a generated one,
    // so leaving these empty would leave required fields empty. A fixed default is
    // what the app would set, anything else (now, current user, inherited) is invented.
    // A recipe entry that supplies a value wins, or tuning a field that has a default
    // would do nothing; one that only says how often to fill it leaves the default alone.
    const fixedDefault =
      field.defaultValue?.mode === "static"
        ? field.defaultValue.config?.value
        : undefined;
    if (
      fixedDefault !== undefined &&
      !this.demoValues.ignoresStaticDefault(field) &&
      !suppliesValue(fill.spec)
    ) {
      return fixedDefault;
    }

    const context = this.contextFor(fill);
    const byName = this.isTextField(field)
      ? generateByFieldName(field.id, field.label, context)
      : undefined;

    return byName ?? this.demoValues.generate(field, context);
  }

  private generateArray(
    field: EntitySchemaField,
    fill: FieldFill,
  ): unknown[] | undefined {
    const values: unknown[] = [];
    const count = faker.number.int({ min: 1, max: MAX_ARRAY_VALUES });

    for (let i = 0; i < count; i++) {
      const value = this.generateValue(field, fill);
      if (value !== undefined && !values.includes(value)) {
        values.push(value);
      }
    }

    return values.length ? values : undefined;
  }

  /**
   * A value the spec states, in the format the field stores it in:
   * a dropdown keeps whole options, so a stated id is resolved to one.
   */
  private toStoredValue(
    field: EntitySchemaField,
    raw: unknown,
    fill: FieldFill,
  ): unknown {
    return this.demoValues.store(field, raw, this.contextFor(fill));
  }

  /**
   * Call a faker method the spec names by path, e.g. `person.fullName`,
   * for the fields whose meaning neither the datatype nor the name reveals.
   */
  private fromFakerPath(path: unknown, args: unknown): unknown {
    if (typeof path !== "string") {
      return undefined;
    }

    const keys = path.split(".");
    const methodName = keys.pop();
    if ([...keys, methodName].some((key) => UNSAFE_PATH_KEYS.includes(key))) {
      // `constructor.constructor` is a function too, and would end up in a record
      Logging.warn("Refusing a faker path that leaves the faker object", {
        path,
      });
      return undefined;
    }

    const module = keys.length ? get(faker, keys) : faker;
    const method = get(module, [methodName]);
    if (typeof method !== "function") {
      // a spec can come from a partner or an LLM: their typo is not our bug
      Logging.debug("Unknown faker path in the demo data spec", { path });
      return undefined;
    }

    return method.apply(module, Array.isArray(args) ? args : []);
  }

  private contextFor(fill: FieldFill): DemoValueContext {
    return {
      faker,
      options: fill.spec ?? {},
      siblingFields: fill.siblings,
      generateValue: (innerField) =>
        fill.depth >= MAX_EMBED_DEPTH
          ? undefined
          : this.fillField(innerField, {
              depth: fill.depth + 1,
              siblings: [],
            }),
    };
  }

  private isTextField(field: EntitySchemaField): boolean {
    return TEXT_DATATYPES.includes(field.dataType);
  }

  /** Call once every generator has produced its records. */
  linkReferences(): void {
    for (const [entityType, entities] of this.store.entries()) {
      const referenceFields = Array.from(
        this.entityRegistry.get(entityType).schema,
      ).filter(
        ([id, field]) =>
          field.dataType === "entity" && isWritableField(id, field),
      );

      const fieldSpecs = this.spec[entityType]?.fields ?? {};
      // a type with a generator of its own decides what its records relate to: linking
      // here would attach every note to an activity it is not about. The recipe can ask.
      const onlyWhereAsked = !this.typesGeneratedHere.has(entityType);

      const rank = new Map(entities.map((record, index) => [record, index]));
      for (const entity of entities) {
        for (const [fieldId, field] of referenceFields) {
          if (onlyWhereAsked && !fieldSpecs[fieldId]) {
            continue;
          }
          if (entity[fieldId] === undefined) {
            this.linkField(entity, fieldId, field, fieldSpecs[fieldId], rank);
          }
        }
      }
    }
  }

  private linkField(
    entity: Entity,
    fieldId: string,
    field: EntitySchemaField,
    fieldSpec: DemoFieldSpec | undefined,
    rank: Map<Entity, number>,
  ): void {
    if (this.leaveEmpty(field, fieldSpec)) {
      return;
    }

    if (field.validators?.selectionCondition) {
      // only records a linked record offers are valid here, which this cannot know
      return;
    }

    // a record of the same type may only point at an earlier one: were every record to
    // get a parent, the hierarchy would have no root and a cycle somewhere in it
    const ownRank = rank.get(entity);
    const candidates = this.linkCandidates(field).filter((candidate) => {
      const candidateRank = rank.get(candidate);
      return candidateRank === undefined || candidateRank < ownRank;
    });
    if (candidates.length === 0) {
      return;
    }

    entity[fieldId] = field.isArray
      ? faker.helpers
          .arrayElements(candidates, { min: 1, max: MAX_ARRAY_VALUES })
          .map((candidate) => candidate.getId())
      : faker.helpers.arrayElement(candidates).getId();
  }

  private linkCandidates(field: EntitySchemaField): Entity[] {
    return targetTypesOf(field).flatMap((type) => this.store.get(type));
  }
}
