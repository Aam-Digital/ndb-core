import { generateByFieldName } from "./demo-name-heuristics";
import { DemoValueContext } from "./demo-value-generator";

/** a faker that records which generator the heuristic reached for */
function contextWith(
  siblingFields: string[],
  used: string[],
): DemoValueContext {
  const record = (what: string, value: string) => {
    used.push(what);
    return value;
  };

  return {
    faker: {
      person: {
        firstName: () => record("person.firstName", "Ada"),
        lastName: () => record("person.lastName", "Lovelace"),
      },
      company: { name: () => record("company.name", "Acme Group") },
    },
    siblingFields,
    options: {},
    generateValue: () => undefined,
  } as unknown as DemoValueContext;
}

describe("generateByFieldName", () => {
  it.each([
    [
      "a person's name when the type records people",
      ["name", "gender", "dateOfBirth"],
      ["person.firstName", "person.lastName"],
    ],
    [
      "only the surname when a first name sits next to it",
      ["vorname", "name"],
      ["person.lastName"],
    ],
    [
      "a thing's name when nothing about the type is personal",
      ["name", "website", "address"],
      ["company.name"],
    ],
  ])("gives %s", (_, siblingFields, expected) => {
    const used: string[] = [];

    generateByFieldName("name", undefined, contextWith(siblingFields, used));

    expect(used).toEqual(expected);
  });
});
