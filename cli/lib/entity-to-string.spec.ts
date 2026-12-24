import { describe, expect, it, vi } from "vitest";
import type { Couchdb } from "./couchdb-client.js";
import { getFileFields, loadEntityConfig } from "./entity-config.js";
import { EntityToString } from "./entity-to-string.js";

const config = {
  _id: "Config:CONFIG_ENTITY",
  data: {
    "entity:Child": {
      label: { en: "Participant", de: "Teilnehmende" },
      toStringAttributes: ["firstName", "lastName", "gender"],
      attributes: {
        gender: { dataType: "configurable-enum", additional: "genders" },
        photo: { dataType: "photo" },
        consent: {
          dataType: "file",
          label: { en: "Consent form", de: "Einwilligung" },
        },
      },
    },
    "entity:Note": { attributes: { scan: { dataType: "file" } } },
    "entity:School": { toStringAttributes: ["name"] },
  },
};

function makeStubCouchdb(configDoc: object | null = config) {
  const notFound = () => Object.assign(new Error("HTTP 404"), { status: 404 });
  return {
    get: vi.fn(async (path: string) => {
      if (path === "/app/Config:CONFIG_ENTITY") {
        if (!configDoc) throw notFound();
        return configDoc;
      }
      if (path === "/app/ConfigurableEnum:genders") {
        return { values: [{ id: "F", label: { en: "female" } }] };
      }
      throw notFound();
    }),
    post: vi.fn(async (_path: string, body: { keys: string[] }) => ({
      rows: body.keys.map((key) =>
        key === "Child:missing"
          ? { key, error: "not_found" }
          : { key, doc: { _id: key, firstName: "Max", lastName: "M" } },
      ),
    })),
  } as unknown as Couchdb & { post: ReturnType<typeof vi.fn> };
}

describe("EntityToString", () => {
  it.each([
    [
      "configured attributes, with enum labels",
      { _id: "Child:1", firstName: "Max", lastName: "Muster", gender: "F" },
      "Max Muster female",
    ],
    ["missing values skipped", { _id: "Child:1", firstName: "Max" }, "Max"],
    [
      "multi-lingual texts in the default language",
      { _id: "School:1", name: { en: "Riverside", de: "Flussufer" } },
      "Riverside",
    ],
    [
      "built-in default of a type in code",
      { _id: "Note:1", subject: "Home visit" },
      "Home visit",
    ],
    ["the id for other types", { _id: "Other:abc" }, "abc"],
    [
      "anonymized records",
      { _id: "Child:1", anonymized: true },
      "[anonymized Participant]",
    ],
  ])("shows records like the app: %s", async (_, doc, expected) => {
    const toString = await EntityToString.load(makeStubCouchdb());

    expect(await toString.toString(doc)).toBe(expected);
  });

  it.each([
    ["configured, in the default language", "Child", "consent", "Consent form"],
    ["built-in field of a type in code", "Note", "attachment", "Attachment"],
    ["field without a label", "Child", "photo", "photo"],
  ])("labels fields like the app: %s", async (_, type, field, expected) => {
    const toString = await EntityToString.load(makeStubCouchdb());

    expect(toString.fieldLabel(type, field)).toBe(expected);
  });

  it("falls back to the built-in defaults without a config", async () => {
    const toString = await EntityToString.load(makeStubCouchdb(null));

    expect(toString.label("Child")).toBe("Child");
    expect(await toString.toString({ _id: "Note:1", subject: "Visit" })).toBe(
      "Visit",
    );
  });

  it("loads the texts of many records in batches, leaving out missing ones", async () => {
    const couchdb = makeStubCouchdb();
    const toString = await EntityToString.load(couchdb);
    const ids = [
      ...Array.from({ length: 600 }, (_, i) => `Child:${i}`),
      "Child:missing",
    ];

    const texts = await toString.getTexts(ids);

    expect(texts.size).toBe(600);
    expect(texts.get("Child:1")).toBe("Max M");
    expect(couchdb.post).toHaveBeenCalledTimes(2);
  });
});

describe("getFileFields", () => {
  it.each([
    ["configured file and photo fields", "Child", ["photo", "consent"]],
    ["built-in fields of a type in code", "SiteSettings", ["logo"]],
    ["built-in and configured fields", "Note", ["attachment", "scan"]],
    ["no fields for types without files", "School", []],
  ])("finds the fields holding files: %s", async (_, type, expected) => {
    const entityConfig = await loadEntityConfig(makeStubCouchdb());

    expect(getFileFields(entityConfig, type)).toEqual(expected);
  });
});
