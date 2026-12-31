import { faker, useDemoDataLocale } from "./faker";

describe("useDemoDataLocale", () => {
  afterEach(() => useDemoDataLocale("en-US"));

  it("invents names in the language the system is used in", () => {
    useDemoDataLocale("en-US");
    const english = faker.person.firstName();

    useDemoDataLocale("de");
    const german = faker.person.firstName();

    // the same seed, so a different name can only come from the locale
    expect(german).not.toBe(english);
  });

  it("keeps the default for a language faker does not know", () => {
    useDemoDataLocale("de");
    const before = faker;

    useDemoDataLocale("not-a-locale");

    expect(faker).toBe(before);
  });
});
