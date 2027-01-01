import { resolveLocaleText } from "../../src/app/core/language/active-locale.js";
import type { Couchdb } from "./couchdb-client.js";
import { type EntityConfig, loadEntityConfig } from "./entity-config.js";

/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * `toStringAttributes` of entity types defined in code (static in their classes, e.g. `Note`),
 * used if the system's config does not set them. Types not listed here default to the record's id,
 * like the `Entity` base class does.
 */
const BUILT_IN_TO_STRING_ATTRIBUTES: Record<string, string[]> = {
  Note: ["subject"],
  Todo: ["subject"],
  EmailTemplate: ["subject"],
  Skill: ["name"],
  ReportConfig: ["title"],
  PublicFormConfig: ["title"],
  ExternalLinkConfig: ["title"],
  TemplateExport: ["title"],
};

/**
 * Labels of fields defined in code (in their classes, e.g. `Note.attachment`), used if the system's
 * config does not set them. Only the file fields so far.
 */
const BUILT_IN_FIELD_LABELS: Record<string, Record<string, string>> = {
  Note: { attachment: "Attachment" },
  SiteSettings: { logo: "Logo" },
  PublicFormConfig: { logo: "Form Logo" },
};

const BATCH_SIZE = 500;

/**
 * Text of records as the app shows them (`Entity.toString()`), for CLI output: the values of the entity
 * type's `toStringAttributes` from the system's `Config:CONFIG_ENTITY`, joined by spaces, with the labels
 * of configurable enum values and texts in the default language.
 *
 * Create it with {@link EntityToString.load}, then use {@link getTexts} for many records at once.
 */
export class EntityToString {
  private readonly enumCache = new Map<string, Map<string, string>>();

  constructor(
    private readonly couchdb: Couchdb,
    private readonly entityConfigs: EntityConfig,
  ) {}

  /** reads the entity config of the system; without a config, the built-in defaults apply */
  static async load(couchdb: Couchdb): Promise<EntityToString> {
    return new EntityToString(couchdb, await loadEntityConfig(couchdb));
  }

  /** the type's label as configured (e.g. "Participant" for `Child`), else the type itself */
  label(entityType: string): string {
    const label = resolveLocaleText(this.entityConfigs[entityType]?.label);
    return typeof label === "string" && label ? label : entityType;
  }

  /** the field's label as configured (e.g. "Consent form" for `consent`), else the field's id */
  fieldLabel(entityType: string, field: string): string {
    const label = resolveLocaleText(
      this.entityConfigs[entityType]?.attributes?.[field]?.label,
    );
    if (typeof label === "string" && label) return label;
    return BUILT_IN_FIELD_LABELS[entityType]?.[field] ?? field;
  }

  toStringAttributes(entityType: string): string[] {
    return (
      this.entityConfigs[entityType]?.toStringAttributes ??
      BUILT_IN_TO_STRING_ATTRIBUTES[entityType] ?? ["entityId"]
    );
  }

  /** the text of one record doc (from the `app` database) */
  async toString(doc: { _id: string; [key: string]: any }): Promise<string> {
    const entityType = doc._id.split(":")[0];
    const attributes = this.toStringAttributes(entityType);
    if (
      doc["anonymized"] &&
      attributes.every((attr) => doc[attr] === undefined)
    ) {
      return `[anonymized ${this.label(entityType)}]`;
    }
    const values: string[] = [];
    for (const attr of attributes) {
      const value =
        attr === "entityId"
          ? doc._id.slice(entityType.length + 1)
          : await this.formatValue(entityType, attr, doc[attr]);
      if (value) values.push(value);
    }
    return values.join(" ");
  }

  /**
   * The texts of the given records, loaded from `app` in batches.
   *
   * @return by record id; records that do not exist are left out
   */
  async getTexts(ids: string[]): Promise<Map<string, string>> {
    const texts = new Map<string, string>();
    for (let i = 0; i < ids.length; i += BATCH_SIZE) {
      const response = (await this.couchdb.post("/app/_all_docs", {
        keys: ids.slice(i, i + BATCH_SIZE),
        include_docs: true,
      })) as { rows: { key: string; doc?: { _id: string } }[] };
      for (const { key, doc } of response.rows) {
        if (doc) texts.set(key, await this.toString(doc));
      }
    }
    return texts;
  }

  private async formatValue(
    entityType: string,
    attr: string,
    value: unknown,
  ): Promise<string> {
    if (Array.isArray(value)) {
      const parts = await Promise.all(
        value.map((v) => this.formatValue(entityType, attr, v)),
      );
      return parts.filter(Boolean).join(", ");
    }
    if (value === undefined || value === null) return "";

    const schema = this.entityConfigs[entityType]?.attributes?.[attr];
    if (schema?.dataType === "configurable-enum" && typeof value === "string") {
      const labels = await this.enumLabels(String(schema.additional));
      return labels.get(value) ?? value;
    }
    const resolved = resolveLocaleText(value) as unknown;
    if (typeof resolved === "object" && resolved && "label" in resolved) {
      return String(resolveLocaleText((resolved as { label: unknown }).label));
    }
    return typeof resolved === "object"
      ? JSON.stringify(resolved)
      : String(resolved);
  }

  private async enumLabels(enumId: string): Promise<Map<string, string>> {
    let labels = this.enumCache.get(enumId);
    if (!labels) {
      labels = new Map();
      try {
        const enumDoc = await this.couchdb.get<{
          values?: { id: string; label: unknown }[];
        }>(`/app/ConfigurableEnum:${encodeURIComponent(enumId)}`);
        for (const { id, label } of enumDoc.values ?? []) {
          labels.set(id, String(resolveLocaleText(label)));
        }
      } catch (err) {
        if ((err as { status?: number }).status !== 404) throw err;
      }
      this.enumCache.set(enumId, labels);
    }
    return labels;
  }
}
