import { DemoValueContext } from "./demo-value-generator";

const FIRST_NAME = /^(first_?name|given_?name|vorname)$/;
const LAST_NAME = /^(last_?name|sur_?name|family_?name|nachname)$/;
/** fields only a record about a person has, besides the name parts above */
const PERSON_TRAIT = /^(gender|sex)$|birth/;

/** whether a field says the record is about a person, so a plain "name" is theirs */
function isPersonField(fieldId: string): boolean {
  return (
    FIRST_NAME.test(fieldId) ||
    LAST_NAME.test(fieldId) ||
    PERSON_TRAIT.test(fieldId)
  );
}

/**
 * Field names that carry more meaning than their datatype does, so that a
 * "name" column reads like a name rather than a random word. First match wins.
 *
 * Anything these cannot guess is set through the spec's `faker` key instead.
 */
const HEURISTICS: {
  matches: (id: string, label: string, context: DemoValueContext) => boolean;
  generate: (context: DemoValueContext) => string;
}[] = [
  {
    matches: (id, label) =>
      FIRST_NAME.test(id) || /^(first name|given name)$/.test(label),
    generate: (context) => context.faker.person.firstName(),
  },
  {
    matches: (id, label) =>
      LAST_NAME.test(id) || /^(last name|surname|family name)$/.test(label),
    generate: (context) => context.faker.person.lastName(),
  },
  {
    // a plain "name" is the whole name, unless a first name sits next to it -
    // then it holds the rest of it (e.g. "vorname" + "name")
    matches: (id, label) => id === "name" || label === "name",
    generate: (context) => {
      const siblings = context.siblingFields.map((field) =>
        field.toLowerCase(),
      );
      if (siblings.some((field) => FIRST_NAME.test(field))) {
        return context.faker.person.lastName();
      }
      if (!siblings.some(isPersonField)) {
        // a project or a school is not called "John Smith"
        return context.faker.company.name();
      }
      // composed rather than person.fullName(), which adds titles and suffixes
      return `${context.faker.person.firstName()} ${context.faker.person.lastName()}`;
    },
  },
  {
    matches: (id, label) =>
      /(^|_)tel/.test(id) || id.includes("phone") || label.includes("phone"),
    generate: (context) => context.faker.phone.number(),
  },
  {
    matches: (id) => id.includes("email") || id.includes("mail"),
    generate: (context) => context.faker.internet.email(),
  },
];

/** A value based on what the field is called, or `undefined` if nothing matches. */
export function generateByFieldName(
  fieldId: string,
  label: string | undefined,
  context: DemoValueContext,
): string | undefined {
  const id = fieldId.toLowerCase();
  const labelText = (typeof label === "string" ? label : "").toLowerCase();

  return HEURISTICS.find((heuristic) =>
    heuristic.matches(id, labelText, context),
  )?.generate(context);
}

/** What the name of a field holding the end of a period looks like, and its start. */
const START_COUNTERPARTS: [RegExp, string][] = [
  [/end$/i, "start"],
  [/^end/i, "start"],
  [/to$/i, "from"],
  [/^to/i, "from"],
];

/**
 * The field an end date belongs to, guessed from its name (`dateEnd` -> `dateStart`).
 * Each field is generated on its own, so a use case that does not spell the pair out
 * in its spec would otherwise get records ending before they start.
 */
export function startFieldOf(
  fieldId: string,
  siblingFields: readonly string[],
): string | undefined {
  for (const [pattern, replacement] of START_COUNTERPARTS) {
    if (!pattern.test(fieldId)) {
      continue;
    }
    const counterpart = fieldId.replace(pattern, replacement).toLowerCase();
    const match = siblingFields.find((id) => id.toLowerCase() === counterpart);
    if (match) {
      return match;
    }
  }
  return undefined;
}
