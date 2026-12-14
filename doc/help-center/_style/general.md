# Writing Help Center articles

Rules for every article, in every language. The rules of a language (formality, inclusive
language, terms) are in `<locale>.md` next to this file.

Many articles were written before these rules. Apply them to new articles and to the parts of
an article you change. To translate an older article, bring the English original in line first
(e.g. its headings), then translate it, so that all languages keep the same structure.

## Readers

Staff of social organizations who use Aam Digital in their daily work, and the people who set
it up for them (often the same people, rarely IT professionals). They read an article to get a
task done. Write for someone who knows their own work well but not our terms.

## An article

- **One task or topic per article**, named after what the reader wants to do:
  "Archiving a record", "Viewing the change history of records (Change Log)".
- **Start with one or two sentences** on what the feature is for and when to use it.
- **Then the steps**, as a numbered list, one action per step. Start a step with the action
  ("Open …", "Click …", "Select …").
- **Use `##` headings** for the parts of the article; the title is shown above the article
  already, so do not repeat it as a `#` heading.
- **Add a line "Good to know:"** (no heading) with a list of limits, permissions and side
  effects, after the steps.
- **Keep it short:** one task, a few hundred words. Split a long article into several and
  link between them instead of repeating content.
- **The `description`** in the front matter is one sentence on what the reader can do,
  shown in the list of articles.

## Words and formatting

- **UI labels in bold**, written exactly as the app shows them in that language:
  "Click **Save**". Look them up with `npm run cli -- help-center labels <locale> "<English text>"`.
- **Texts the app shows** (messages, hints) in quotation marks of that language.
- **Menu paths** with `>`: **Admin** > **Admin Overview**.
- **Texts to type** in code style: enter `@example.com`.
- Name the generic concept, not the example config: "record", "record type", "field"; mention
  that menu entries and field names depend on how the system is set up.
- No promises about features that are not released yet.

## Screenshots

- A screenshot where the reader has to find something on the screen; not for every step.
- Taken by the article's `screenshots.ts` script (see [README](../README.md#screenshots)), so
  they can be taken again after UI changes and in every language.
- The alt text says what the screenshot shows, in the language of the article.
- Demo data only, never data of a real organization.
