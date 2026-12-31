import {
  ar,
  de,
  en,
  en_IN,
  es,
  Faker,
  fr,
  LocaleDefinition,
} from "@faker-js/faker";
import { GeoResult } from "../../features/location/geo.service";
/**
 * Extension of faker.js implementing additional data generation methods.
 */
class CustomFaker extends Faker {
  /**
   * Return the given date if it is defined and earlier than today's date
   * otherwise return a Date representing today.
   * @param date The date to be compared
   */
  getEarlierDateOrToday(date: Date): Date {
    const today = this.defaultRefDate();

    if (!date || date > today) {
      return today;
    } else {
      return date;
    }
  }

  /**
   * A date between the two, or `from` itself when the range runs backwards -
   * which faker rejects, and demo dates are generated field by field.
   */
  dateBetweenOrStart(from: Date, to: Date): Date {
    return to > from ? this.date.between({ from, to }) : from;
  }

  geoAddress(): GeoResult {
    const coordinates = faker.location.nearbyGPSCoordinate({
      origin: [52.4790412, 13.4319106],
    });
    return {
      lat: Number.parseFloat(coordinates[0].toString()),
      lon: Number.parseFloat(coordinates[1].toString()),
      display_name: faker.location.streetAddress(true),
    } as GeoResult;
  }
}

/**
 * The names, addresses and companies a locale invents, falling back to English
 * for anything it does not define itself. Keyed by the app's locale ids.
 */
const LOCALE_DEFINITIONS: Record<string, LocaleDefinition[]> = {
  "en-US": [en_IN, en],
  de: [de, en],
  fr: [fr, en],
  es: [es, en],
  ar: [ar, en],
};

function buildFaker(locale: LocaleDefinition[]): CustomFaker {
  const instance = new CustomFaker({ locale, seed: 1 });
  if ("NDB_E2E_REF_DATE" in globalThis) {
    instance.setDefaultRefDate(globalThis.NDB_E2E_REF_DATE);
  }
  return instance;
}

/**
 * (Extended) faker module.
 *
 * Reassigned by {@link useDemoDataLocale}, so take values from it at the moment
 * they are needed (`faker.person.firstName()`) rather than holding on to it.
 */
export let faker = buildFaker(LOCALE_DEFINITIONS["en-US"]);

/**
 * Generate the demo data in the given language, so that a German system gets
 * German names rather than English ones. Unknown languages keep the default.
 */
export function useDemoDataLocale(locale: string): void {
  const definitions = LOCALE_DEFINITIONS[locale];
  if (definitions) {
    faker = buildFaker(definitions);
  }
}
