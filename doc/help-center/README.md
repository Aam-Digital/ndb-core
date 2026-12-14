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
  playwright.config.ts          runs the screenshot scripts
  tsconfig.json                 for the screenshot scripts (part of the e2e project)
```

Folders starting with `_` are not articles. A translation is linked to the `en.md` of its folder in Chatwoot;
a folder without `en.md` holds an article that exists only in that language (to link it as a translation, move it
into the folder of the English article and push it). File names are the Chatwoot locale (`en`, `de`, `fr`, `pt_BR`).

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
- `status` is `draft`, `published` or `archived`, `position` the order within the category (per language).
  A new article without them is created as `draft` at the end of the category.
- `description` is the summary in the list of articles; removing it clears it in Chatwoot.
- `id`, `slug` and `syncHash` are written by the CLI: do not edit them. The app links to some articles by slug.

After each push, the CLI writes what Chatwoot stored into the front matter (also `status` and `position`):
commit the file after pushing.

Images are referenced with a path relative to the article (`![Alt text](screenshot.png)`), so the file previews on
GitHub. When pushing, they become `raw.githubusercontent.com` URLs of this repository at `--ref` (default `master`):
**commit and push the images to GitHub first**. To push a new draft from a branch before it is merged, pass
`--ref <commit SHA>` of a commit of the pull request: it stays reachable after the branch is deleted. Each image URL
gets a version of the file (`?v=`), so a retaken screenshot changes the article too. Pushing an
existing article changes it in the Help Center right away, so leave changes to published articles to the
[push from `master`](#publishing-from-master).
HTML `<img>` tags and reference-style images are not supported.

## Commands

`status`, `pull` and `push` need `CHATWOOT_API_TOKEN` (Chatwoot: Profile Settings > Access Token) and
`CHATWOOT_ACCOUNT_ID` in the shell or in `cli/.env`, see the [CLI README](../../cli/README.md#help-center-articles-chatwoot).

| Command                                                         | What it does                                                         |
| --------------------------------------------------------------- | -------------------------------------------------------------------- |
| `npm run cli -- help-center status`                             | Which articles changed here, in Chatwoot, or exist only there        |
| `npm run cli -- help-center pull [folders or ids...]`           | Write the articles from Chatwoot into this folder, with their images |
| `npm run cli -- help-center push <folders or files...>`         | Create or update the articles in Chatwoot (shows a plan, then asks)  |
| `npm run cli -- help-center labels <locale> <texts...>`         | The exact UI texts in a language, for an English text (`--search`)   |
| `npm run help-center:screenshots -- [--project=de] [<article>]` | Take the screenshots of the articles again                           |

`push` shows what it would do and asks first; it pushes nothing while any of the given articles has a problem
(images not on GitHub, unknown category, edited in Chatwoot, deleted there).

The first run of `labels` and of the screenshots extracts the UI texts of the app (`ng extract-i18n`, a minute or two)
and downloads the translations of the app from GitHub. Both are cached in `node_modules/.cache/help-center` (the texts
until the code changes, the translations for a day); `labels --refresh` loads them again.

### How a sync works

At each push and pull, the CLI stores a fingerprint of the article in `syncHash`. At the next sync it compares the
file and the article in Chatwoot with it, so it knows where the article changed since:

| `status` shows                         | push                                                        | pull                                                  |
| -------------------------------------- | ----------------------------------------------------------- | ----------------------------------------------------- |
| new, not in Chatwoot yet               | creates it                                                  | -                                                     |
| in sync                                | -                                                           | -                                                     |
| in sync, but the images are loaded ... | updates the image URLs to `--ref` (not those from a commit) | -                                                     |
| changes to push                        | updates it                                                  | keeps the file (`--force` overwrites your changes)    |
| edited in Chatwoot since the last sync | refuses (`--force` overwrites those edits)                  | updates the file                                      |
| changed here and in Chatwoot           | refuses (`--force` overwrites those edits)                  | keeps the file (`--force` overwrites your changes)    |
| deleted in Chatwoot                    | refuses: remove `id`, `slug`, `syncHash` to create it again | -                                                     |
| only in Chatwoot                       | -                                                           | creates the file (in a new folder, or the original's) |

So edits made in the Chatwoot editor are not lost: pull them, commit, and edit on from there.
`pull --force` never overwrites a file that holds another article (another `id`), and `push` refuses a file whose
`id` belongs to an article in another language or is used by another file (e.g. a translation copied with the
`id` of the original).
Edits not saved in the Chatwoot editor yet are not pulled; `status` and `pull` mark those articles.
Articles pulled with images hosted in Chatwoot get these images downloaded into their folder; push them once, so
the images are loaded from GitHub from then on.

## Writing and updating articles

1. **Check for changes made in Chatwoot:** `npm run cli -- help-center status`, and `pull` if there are any.
2. **Write or edit the English article** following [the writing rules](_style/general.md) and [English](_style/en.md).
3. **Take the screenshots** with a script (see below), or add images by hand.
4. **Review it as a pull request**, like code. Commit the images and push the branch.
5. **Optionally push a new article** to Chatwoot as a draft before merging, to check it in the Chatwoot editor:
   `npm run cli -- help-center push doc/help-center/<article> --ref <commit SHA>`. Commit the front matter the CLI wrote.
6. **Merge:** CI pushes the changed articles to Chatwoot (see below). Publish an article by setting
   `status: published` in the pull request (or in Chatwoot, then pull).

For a change in the app that makes an article outdated, update the article and its screenshots in the same pull
request as the code, where possible.

### Publishing from master

When a change to `doc/help-center/` is merged, the workflow
[`help-center-push.yml`](../../.github/workflows/help-center-push.yml) pushes every article of `master` that is not
in sync with Chatwoot, with the images loaded from that commit. Whatever `status` the files have then goes live: the
review of the pull request is the review before publishing.

- It keeps a pull request `chore(help-center): save sync state` up to date with the `id`, `slug` and `syncHash` the
  CLI wrote. Merge it soon: until then, each run restores them from its branch (`push --state-from`), so that new
  articles are not created twice. It is opened with the workflow token, so the checks do not run on it: an admin
  merges it without them.
- It never uses `--force`. An article edited in Chatwoot since the last sync is not pushed, and the job fails after
  pushing the others (`push --skip-problems`): pull the article, merge the edits in a pull request, and the next
  run pushes it.
- Rename an article folder only after its sync state is merged: a run fails while that branch has an id that no
  file has. To discard the branch instead (e.g. its articles were deleted in Chatwoot on purpose), delete it; the
  next run then creates the articles of files without an id again. To remove an article, delete its folder here
  and the article in Chatwoot.
- A failed or cancelled run is caught up by the next one, which pushes all articles not in sync. To run it without
  a change, use "Run workflow" in the Actions tab.
- It needs the repository secret `CHATWOOT_API_TOKEN` (new articles get the token's user as author) and the
  variable `CHATWOOT_ACCOUNT_ID`, and "Allow GitHub Actions to create and approve pull requests" in the settings.

### Translations

1. Copy `en.md` to `<locale>.md` in the same folder and remove `id`, `slug`, `syncHash`, `status` and `position`
   (so the translation starts as a draft, at the end of its category).
2. Translate it following [the writing rules](_style/general.md) and those of the language (e.g. [German](_style/de.md)).
   Write UI texts exactly as the app shows them in that language: `npm run cli -- help-center labels de "View change log"`.
   It looks them up in the app's translations and in the base configs; texts of the config (menus, fields) depend on
   the system, so a system may show them in English.
3. Take the screenshots in that language: `npm run help-center:screenshots -- --project=de change-log`,
   and change the image references to these (`name.de.png`). Without a script, take them by hand in the demo,
   switched to that language.
4. Push `en.md` first (or together), then the translation, which is linked to it.

When the English article changes, update its translations in the same way: `git diff` of `en.md` shows what to change.

A new language needs a locale of that name in the Chatwoot portal, its categories there, and a style guide
`_style/<locale>.md` (write it before the first translation). Screenshots are taken in every language of the app
(`AVAILABLE_LOCALES` in `src/app/core/language/available-locales.ts`).

## Screenshots

A `screenshots.ts` script in the article folder takes the screenshots of the article: it starts the demo of the app
with the data it needs, opens the screens and saves them next to the article, once per language of the article
(it skips languages without a `<locale>.md`). It is a Playwright test, run with
[`playwright.config.ts`](playwright.config.ts), apart from the e2e tests:

```bash
npm run help-center:screenshots                                  # all articles, all languages
npm run help-center:screenshots -- --project=de change-log       # one article in German
```

The app has to run on `http://localhost:4200` first: serve a build, as described for the
[e2e tests](../../e2e/README.md) (not the `npm start` dev server). Review the new images in the git diff before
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
