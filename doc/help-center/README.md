# Help Center articles

The articles of the user-facing Help Center ([help.aam-digital.com](https://help.aam-digital.com), a Chatwoot portal)
are kept here, so they are versioned and reviewed with the code they describe, their screenshots can be taken
again after UI changes, and translations stay next to the original.
The `help-center` commands of the [CLI](../../cli/README.md) sync them with Chatwoot.

## Folders

```
doc/help-center/
  change-log/                   one folder per article
    en.md                       the article in English (the original)
    de.md                       its German translation
    change-log-record-dialog.png      images: English
    change-log-record-dialog.de.png   and per translation, with the locale as suffix
    screenshots.ts              script that takes the screenshots (optional)
  _style/                       writing rules: general.md, and one file per language
  _tooling/                     shared code of the screenshot scripts
```

Folders starting with `_` are no articles. A translation is linked to the `en.md` of its folder in Chatwoot.
File names are the Chatwoot locale (`en`, `de`, `fr`, `pt_BR`).

Each article file starts with front matter:

```markdown
---
title: Viewing the change history of records (Change Log)
category: general
status: draft
description: See who created, edited or deleted a record, and find deleted records.
position: 180
id: 111827
slug: 1797263648-viewing-the-change-history-of-records-change-log-2dae9faf
syncHash: 63f17e909367
---
```

- `title` and `category` (the slug of a Chatwoot category of that locale, e.g. `general`) are required.
- `status` is `draft`, `published` or `archived`, `position` the order within the category.
  Left out, they keep their value in Chatwoot (`draft` for a new article).
- `id`, `slug` and `syncHash` are written by the CLI: do not edit them. The app links to some articles by slug.

Images are referenced with a path relative to the article (`![Alt text](screenshot.png)`), so the file previews on
GitHub. When pushing, they become `raw.githubusercontent.com` URLs of this repository at `--ref` (default `master`):
**commit and push the images to GitHub first**, the CLI refuses to push an article whose images are not there yet.
To publish from a branch before it is merged, pass `--ref <branch>` and push again with the default after the merge
(`status` lists those articles).
HTML `<img>` tags and reference-style images are not supported.

## Commands

Set `CHATWOOT_API_TOKEN` (Chatwoot: Profile Settings > Access Token) and `CHATWOOT_ACCOUNT_ID` in the shell or in
`cli/.env`, see the [CLI README](../../cli/README.md#help-center-articles-chatwoot).

| Command                                                         | What it does                                                         |
| --------------------------------------------------------------- | -------------------------------------------------------------------- |
| `npm run cli -- help-center status`                             | Which articles changed here, in Chatwoot, or exist only there        |
| `npm run cli -- help-center pull [folders or ids...]`           | Write the articles from Chatwoot into this folder, with their images |
| `npm run cli -- help-center push <folders or files...>`         | Create or update the articles in Chatwoot (shows a plan, then asks)  |
| `npm run cli -- help-center labels <locale> <texts...>`         | The exact UI texts in a language, for an English text (`--search`)   |
| `npm run help-center:screenshots -- [--project=de] [<article>]` | Take the screenshots of the articles again                           |

### How a sync works

At each push and pull, the CLI stores a fingerprint of the article in `syncHash`. At the next sync it compares the
file and the article in Chatwoot with it, so it knows where the article changed since:

| `status` shows                         | push                                                        | pull                                  |
| -------------------------------------- | ----------------------------------------------------------- | ------------------------------------- |
| new, not in Chatwoot yet               | creates it                                                  | -                                     |
| changes to push                        | updates it                                                  | keeps the file                        |
| edited in Chatwoot since the last sync | refuses (`--force` overwrites)                              | updates the file                      |
| changed here and in Chatwoot           | refuses (`--force` overwrites)                              | keeps the file (`--force` overwrites) |
| deleted in Chatwoot                    | refuses: remove `id`, `slug`, `syncHash` to create it again | -                                     |

So edits made in the Chatwoot editor are not lost: pull them, commit, and edit on from there.
Changes only saved as unpublished draft in the Chatwoot editor are not part of the API and not pulled (pull warns).
Articles pulled with images hosted in Chatwoot get these images downloaded into their folder; push them once, so
the images are loaded from GitHub from then on.

## Writing and updating articles

1. **Check for changes made in Chatwoot:** `status`, and `pull` if there are any.
2. **Write or edit the English article** following [the writing rules](_style/general.md) and [English](_style/en.md).
3. **Take the screenshots** with a script (see below), or add images by hand.
4. **Review it as a pull request**, like code. Commit the images and push the branch.
5. **Push the article** to Chatwoot, as a draft first: `push doc/help-center/<article> --ref <branch>`,
   and check it in the Chatwoot editor. Publish it by setting `status: published` (or in Chatwoot, then pull).
6. **After merging,** push again without `--ref`, so the images are loaded from `master`.

For a change in the app that makes an article outdated, update the article and its screenshots in the same pull
request as the code, where possible.

### Translations

1. Copy `en.md` to `<locale>.md` in the same folder and remove `id`, `slug` and `syncHash`.
2. Translate it following [the writing rules](_style/general.md) and those of the language (e.g. [German](_style/de.md)).
   Write UI texts exactly as the app shows them in that language: `npm run cli -- help-center labels de "View change log"`.
   It looks them up in the app's translations and in the base configs; texts of the config (menus, fields) depend on
   the system, so a system may show them in English.
3. Take the screenshots in that language: `npm run help-center:screenshots -- --project=de change-log`.
4. Push `en.md` first (or together), then the translation, which is linked to it.

When the English article changes, update its translations in the same way: `git diff` of `en.md` shows what to change.

A new language needs a locale of that name in the Chatwoot portal, its categories there, and a style guide
`_style/<locale>.md`. For screenshots, the app has to be translated into it (`LOCALES` in
[`playwright.help-center.config.ts`](../../playwright.help-center.config.ts)).

## Screenshots

A `screenshots.ts` script in the article folder takes the screenshots of the article: it starts the demo of the app
with the data it needs, opens the screens and saves them next to the article, once per language of the article
(it skips languages without a `<locale>.md`). It is a Playwright test, run with
[`playwright.help-center.config.ts`](../../playwright.help-center.config.ts), apart from the e2e tests:

```bash
npm run help-center:screenshots                                  # all articles, all languages
npm run help-center:screenshots -- --project=de change-log       # one article in German
```

Start the app first (`npm run start`), the screenshots are taken from `http://localhost:4200`. Review the new images in the git diff before
committing them. See [change-log/screenshots.ts](change-log/screenshots.ts) for an example. The fixtures of
[`_tooling/screenshot-test.ts`](_tooling/screenshot-test.ts) (import it first in the script):

- `label("View change log")`: the exact text of the app in the language of the run, to find buttons and menu items
  (`page.getByRole("menuitem", { name: label("View change log") })`). It fails for a text that is not exactly one
  of the app, also in English. Only for texts of the app itself, not of the config.
- `saveScreenshot("name")`: saves `name.png` (or `name.<locale>.png`) once nothing is loading any more.
- `loadApp(page, entities, { useCase })` from the e2e fixtures: starts the demo with these records
  (default use case `all-features`). Create records with the demo data generators, with fixed ids and names,
  so the screenshots stay the same at each run. The date of the demo is fixed to 2025-01-23.
- `navigateTo(page, "/c/child/1")` from [`_tooling/navigation.ts`](_tooling/navigation.ts): opens a route without
  reloading (which would reset the demo data), independent of how the menu is named in that language.

Features that need the server (e.g. the change history) are stubbed with `page.route()`, see
[`e2e/audit-backend-stub.ts`](../../e2e/audit-backend-stub.ts). Screenshots show demo data only.

In a cloud environment with a preinstalled browser of another Playwright version, set
`CHROMIUM_EXECUTABLE_PATH` to it.
