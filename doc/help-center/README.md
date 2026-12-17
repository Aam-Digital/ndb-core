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
syncHash: 63f17e909367
---
```

- `title` and `category` (the slug of a Chatwoot category of that locale, e.g. `general`) are required.
- `status` is `draft`, `published` or `archived`, `position` the order within the category (per language).
  A new article without them is created as `draft` at the end of the category.
- `description` is the summary in the list of articles; removing it clears it in Chatwoot.
- `id`, `syncHash` and `pushHash` are written by `pull`: do not edit them, except as described below. A new article has neither: push finds it in Chatwoot
  by the file it was pushed from (see [How a sync works](#how-a-sync-works)). Push writes nothing into the files.

Images are referenced with a path relative to the article (`![Alt text](screenshot.png)`), so the file previews on
GitHub. When pushing, they become `raw.githubusercontent.com` URLs of this repository at `--ref` (default `master`):
**commit and push the images to GitHub first**. Each image URL gets a version of the file (`?v=`), so a retaken
screenshot changes the article too. Leave pushing to the [push from `master`](#publishing-from-master): pushing an
existing article changes it in the Help Center right away, and a new article pushed from a branch has no file on
`master` until the branch is merged, which fails the push from `master` meanwhile.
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

Push tags each article in Chatwoot (SEO tags, `meta.tags`, only in the page's HTML head) with the file it was pushed
from (`src:change-log/en`) and a fingerprint of what it pushed (`sync:<hash>`); pull stores the fingerprint of what it
pulled in `syncHash`, and the `sync` tag the article had then in `pushHash`. The newer of the two is the last sync:
the pulled fingerprint, unless the article was pushed again since. Push finds an article by the `id` in the file, or
else by its `src` tag, and compares the file and the article in Chatwoot with these fingerprints, so it knows where the
article changed since the last sync:

| `status` shows                         | push                                                                     | pull                                                  |
| -------------------------------------- | ------------------------------------------------------------------------ | ----------------------------------------------------- |
| new, not in Chatwoot yet               | creates it                                                               | -                                                     |
| in sync                                | -                                                                        | -                                                     |
| in sync, but the images are loaded ... | updates the image URLs to `--ref` (not those from a commit) and the tags | -                                                     |
| in sync, but its sync tags ...         | updates only the tags                                                    | -                                                     |
| changes to push                        | updates it                                                               | keeps the file (`--force` overwrites your changes)    |
| edited in Chatwoot since the last sync | refuses (`--force` overwrites those edits)                               | updates the file                                      |
| changed here and in Chatwoot           | refuses (`--force` overwrites those edits)                               | keeps the file (`--force` overwrites your changes)    |
| deleted in Chatwoot                    | refuses: remove `id` and `syncHash` to create it again                   | -                                                     |
| only in Chatwoot                       | -                                                                        | creates the file (in a new folder, or the original's) |

So edits made in the Chatwoot editor are not lost: pull them, commit, and edit on from there.
`pull --force` never overwrites a file that holds another article (another `id`), and `push` refuses a file whose
`id` belongs to an article in another language or is used by another file (e.g. a translation copied with the
`id` of the original).
An article whose file is gone (its `src` tag names no file, and no file has its `id`) is listed by `status`, skipped
by `pull` and fails `push`, which also refuses to create new articles of that language meanwhile: if the folder was
renamed, add the article's `id` to the moved file; if it was pushed from a branch that is not merged, merge it;
if it was deleted on purpose, delete the article in Chatwoot too.
The repository is the source of truth: an article deleted only in Chatwoot is created again by the next push if its
file has no `id` (as articles created by CI have), so delete its folder too. Push does not create an article while
one of that language in Chatwoot has the same title and no file (e.g. its tags were removed there): add its `id` to
the file, or change the title. Push checks each article again right before changing it, so an edit saved in
Chatwoot meanwhile is not overwritten; an article that fails does not stop the others.
Edits not saved in the Chatwoot editor yet are not pulled; `status` and `pull` mark those articles.
Articles pulled with images hosted in Chatwoot get these images downloaded into their folder; push them once, so
the images are loaded from GitHub from then on.

## Writing and updating articles

1. **Check for changes made in Chatwoot:** `npm run cli -- help-center status`, and `pull` if there are any.
2. **Write or edit the English article** following [the writing rules](_style/general.md) and [English](_style/en.md).
3. **Take the screenshots** with a script (see below), or add images by hand.
4. **Review it as a pull request**, like code. Commit the images and push the branch.
5. **Merge:** CI pushes the changed articles to Chatwoot (see below). Publish an article by setting
   `status: published` in the pull request (or in Chatwoot, then pull).

For a change in the app that makes an article outdated, update the article and its screenshots in the same pull
request as the code, where possible.

### Publishing from master

When a change to `doc/help-center/` is merged, the workflow
[`help-center-push.yml`](../../.github/workflows/help-center-push.yml) pushes every article of `master` that is not
in sync with Chatwoot, with the images loaded from that commit. Whatever `status` the files have then goes live: the
review of the pull request is the review before publishing.

- It never uses `--force`. An article edited in Chatwoot since the last sync is not pushed, and the job fails after
  pushing the others (`push --skip-problems`): pull the article, merge the edits in a pull request, and the next
  run pushes it.
- A failed or cancelled run is caught up by the next one, which pushes all articles not in sync. To run it without
  a change, use "Run workflow" in the Actions tab.
- It needs the secret `CHATWOOT_API_TOKEN` and the variable `CHATWOOT_ACCOUNT_ID` in the GitHub environment
  `help-center` (Settings > Environments), limited to the branch `master` so that no other branch can use the
  token. The token's user needs the Administrator role in Chatwoot (an Agent can only read the Help Center) and is
  the author of new articles: use a user of its own for it. The workflow writes nothing into the repository.

### Translations

1. Copy `en.md` to `<locale>.md` in the same folder and remove `id`, `syncHash`, `status` and `position`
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
