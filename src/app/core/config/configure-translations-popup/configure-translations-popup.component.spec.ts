import { signal } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { MAT_DIALOG_DATA, MatDialogRef } from "@angular/material/dialog";
import { NoopAnimationsModule } from "@angular/platform-browser/animations";
import { FontAwesomeTestingModule } from "@fortawesome/angular-fontawesome/testing";

import {
  configureActiveLocale,
  mergeLocaleTranslations,
} from "../../language/active-locale";
import { AVAILABLE_LOCALE_IDS } from "../../language/available-locales";
import { DEFAULT_LANGUAGE } from "../../language/language-statics";
import { ConfigurableEnumValue } from "../../basic-datatypes/configurable-enum/configurable-enum.types";
import { availableLocales } from "../../language/languages";
import { SiteSettingsService } from "../../site-settings/site-settings.service";
import { TranslatableText } from "../multi-lingual-config";
import {
  ConfigureTranslationsDialogData,
  ConfigureTranslationsPopupComponent,
} from "./configure-translations-popup.component";

describe("ConfigureTranslationsPopupComponent", () => {
  let component: ConfigureTranslationsPopupComponent;
  let fixture: ComponentFixture<ConfigureTranslationsPopupComponent>;
  let dialogRef: { close: ReturnType<typeof vi.fn> };

  async function createComponent(
    data: ConfigureTranslationsDialogData,
    enabledLocales: ConfigurableEnumValue[] = availableLocales.values,
    defaultLocale?: ConfigurableEnumValue,
  ) {
    dialogRef = { close: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [
        ConfigureTranslationsPopupComponent,
        FontAwesomeTestingModule,
        NoopAnimationsModule,
      ],
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: dialogRef },
        {
          provide: SiteSettingsService,
          useValue: {
            enabledLocales: signal(enabledLocales),
            defaultLocale: signal(defaultLocale),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ConfigureTranslationsPopupComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  function setText(locale: string, text: string) {
    component.rows.find((r) => r.locale === locale).text = text;
  }

  afterEach(() => {
    TestBed.resetTestingModule();
    configureActiveLocale(DEFAULT_LANGUAGE, AVAILABLE_LOCALE_IDS);
  });

  it("should create a row for every available language", async () => {
    await createComponent({ value: undefined });

    expect(component.rows.length).toBeGreaterThan(1);
    expect(component.rows.map((r) => r.locale)).toContain("en-US");
    expect(component.rows.map((r) => r.locale)).toContain("de");
  });

  it("should show the default language first, even if it is not first in the enabled list", async () => {
    const en = availableLocales.values.find((l) => l.id === "en-US");
    const de = availableLocales.values.find((l) => l.id === "de");
    const fr = availableLocales.values.find((l) => l.id === "fr");
    await createComponent({}, [de, fr, en], en);

    expect(component.rows.map((r) => r.locale)).toEqual(["en-US", "de", "fr"]);
  });

  it("should pre-fill each language from an existing translation map", async () => {
    await createComponent({ value: { "en-US": "Name", de: "Vorname" } });

    expect(component.rows.find((r) => r.locale === "en-US").text).toBe("Name");
    expect(component.rows.find((r) => r.locale === "de").text).toBe("Vorname");
    expect(component.rows.find((r) => r.locale === "fr").text).toBe("");
  });

  it("should put an existing plain string into the currently selected language", async () => {
    await createComponent({ value: "Name" });

    expect(component.rows.find((r) => r.locale === "en-US").text).toBe("Name");
    expect(component.rows.find((r) => r.locale === "de").text).toBe("");
  });

  it.each<{
    invariant: string;
    value: TranslatableText | undefined;
    edits: Record<string, string>;
    expected: TranslatableText | undefined;
  }>([
    {
      invariant:
        "return a translation map once several languages are filled in",
      value: "Name",
      edits: { de: "Vorname" },
      expected: { "en-US": "Name", de: "Vorname" },
    },
    {
      invariant:
        "keep a plain string a plain string while only the selected language is filled in",
      value: "Name",
      edits: { "en-US": "Full Name" },
      expected: "Full Name",
    },
    {
      invariant: "ignore languages that only contain whitespace",
      value: "Name",
      edits: { de: "   " },
      expected: "Name",
    },
    {
      invariant: "keep a single non-default translation as a one-entry map",
      value: undefined,
      edits: { de: "Vorname" },
      expected: { de: "Vorname" },
    },
    {
      invariant:
        "keep a map a map when only one language is left, so that the removal can be saved",
      value: { "en-US": "Name", de: "Vorname" },
      edits: { de: "" },
      expected: { "en-US": "Name" },
    },
    {
      invariant: "return no value once every language of a map is cleared",
      value: { "en-US": "Name", de: "Vorname" },
      edits: { "en-US": "", de: "" },
      expected: undefined,
    },
  ])("should $invariant", async ({ value, edits, expected }) => {
    await createComponent({ value });
    for (const [locale, text] of Object.entries(edits)) {
      setText(locale, text);
    }

    component.onSave();

    expect(dialogRef.close).toHaveBeenCalledWith({ value: expected });
  });

  it.each(["en-US", "de"])(
    "should let a removed translation stay removed once saved, in a %s UI",
    async (uiLocale) => {
      configureActiveLocale(uiLocale, AVAILABLE_LOCALE_IDS);
      const stored = { "en-US": "Name", de: "Vorname" };
      await createComponent({ value: stored });
      setText("de", "");

      component.onSave();

      // what the admin editors do with the result when saving the config
      const [{ value }] = dialogRef.close.mock.calls[0];
      expect(
        mergeLocaleTranslations({ label: stored }, { label: value }),
      ).toEqual({ label: { "en-US": "Name" } });
    },
  );

  it("should treat an existing plain string as the language the admin is editing in", async () => {
    // a German instance whose labels are plain German: adding French must not
    // store the German text as the English translation
    configureActiveLocale("de", AVAILABLE_LOCALE_IDS);
    await createComponent({ value: "Vorname" });

    expect(component.rows.find((r) => r.locale === "de").text).toBe("Vorname");
    expect(component.rows.find((r) => r.locale === "en-US").text).toBe("");

    setText("fr", "Prénom");
    component.onSave();

    expect(dialogRef.close).toHaveBeenCalledWith({
      value: { de: "Vorname", fr: "Prénom" },
    });
  });

  it("should read a single non-default translation back into its own language", async () => {
    // a plain string would be read back as the default language's text
    await createComponent({ value: { de: "Vorname" } });

    expect(component.rows.find((r) => r.locale === "de").text).toBe("Vorname");
    expect(component.rows.find((r) => r.locale === "en-US").text).toBe("");
  });

  it("keeps the line breaks typed into a multi-line text", async () => {
    await createComponent({ value: "Line 1\nLine 2", multiline: true });

    const fields: HTMLTextAreaElement[] = Array.from(
      fixture.nativeElement.querySelectorAll("textarea"),
    );
    expect(fields.length).toBe(component.rows.length);
    const germanField =
      fields[component.rows.findIndex((r) => r.locale === "de")];
    germanField.value = "Zeile 1\nZeile 2";
    germanField.dispatchEvent(new Event("input"));
    component.onSave();

    expect(dialogRef.close).toHaveBeenCalledWith({
      value: { "en-US": "Line 1\nLine 2", de: "Zeile 1\nZeile 2" },
    });
  });

  it("should close without a value when cancelled, leaving the config untouched", async () => {
    await createComponent({ value: { "en-US": "Name", de: "Vorname" } });
    setText("de", "changed");

    component.onCancel();

    expect(dialogRef.close).toHaveBeenCalledWith(undefined);
  });

  describe("texts in languages that are disabled", () => {
    const en = availableLocales.values.find((l) => l.id === "en-US");
    const de = availableLocales.values.find((l) => l.id === "de");

    it.each<{
      name: string;
      value: TranslatableText;
      enEnabled: boolean;
      expected: TranslatableText;
    }>(
      [
        { name: "plain string", value: "Name", expected: "Name" },
        {
          name: "map with exact keys",
          value: { "en-US": "Name", de: "Vorname" },
          expected: { "en-US": "Name", de: "Vorname" },
        },
        {
          name: "map with a base-language key",
          value: { en: "Name", de: "Vorname" },
          expected: { "en-US": "Name", de: "Vorname" },
        },
      ].flatMap((c) => [
        { ...c, enEnabled: true },
        { ...c, enEnabled: false },
      ]),
    )(
      "should keep the existing texts on save: $name, active language enabled: $enEnabled",
      async ({ value, enEnabled, expected }) => {
        configureActiveLocale("en-US", AVAILABLE_LOCALE_IDS);
        await createComponent({ value }, enEnabled ? [en, de] : [de]);

        component.onSave();

        expect(dialogRef.close).toHaveBeenCalledWith({ value: expected });
      },
    );

    it("should not show a row for a language that is neither enabled nor translated", async () => {
      await createComponent({ value: { de: "Vorname" } }, [de]);

      expect(component.rows.map((r) => r.locale)).toEqual(["de"]);
    });

    it("should mark rows of disabled languages", async () => {
      await createComponent({ value: { "en-US": "Name", de: "Vorname" } }, [
        de,
      ]);

      expect(component.rows.map((r) => [r.locale, r.enabled])).toEqual([
        ["de", true],
        ["en-US", false],
      ]);
    });

    function findToggle(): HTMLButtonElement | undefined {
      return Array.from<HTMLButtonElement>(
        fixture.nativeElement.querySelectorAll("button"),
      ).find((b) => /disabled languages?/.test(b.textContent));
    }

    it("should hide rows of disabled languages until the toggle is used, and still save them", async () => {
      await createComponent({ value: { "en-US": "Name", de: "Vorname" } }, [
        de,
      ]);

      const labels = () => fixture.nativeElement.textContent;
      expect(labels()).not.toContain("(disabled)");
      expect(findToggle().textContent).toContain("Show disabled languages (1)");

      // saving without expanding keeps the hidden translation
      component.onSave();
      expect(dialogRef.close).toHaveBeenCalledWith({
        value: { "en-US": "Name", de: "Vorname" },
      });

      findToggle().click();
      fixture.detectChanges();
      expect(labels()).toContain("(disabled)");
      expect(findToggle().textContent).toContain("Hide disabled languages (1)");

      findToggle().click();
      fixture.detectChanges();
      expect(labels()).not.toContain("(disabled)");
    });

    it("should not show the toggle if all languages are enabled", async () => {
      await createComponent({ value: { "en-US": "Name", de: "Vorname" } });

      expect(findToggle()).toBeUndefined();
    });
  });
});
