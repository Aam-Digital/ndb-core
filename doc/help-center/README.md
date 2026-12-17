# Help Center articles

The articles of the user-facing Help Center ([help.aam-digital.com](https://help.aam-digital.com), a Chatwoot portal)
are kept here, so they are versioned and reviewed with the code they describe, and their screenshots can be retaken
after UI changes. The `help-center` commands of the [CLI](../../cli/README.md) sync them with Chatwoot.

## Folders

```
doc/help-center/
  change-log/                         one folder per article
    en.md                             the article in English (the original)
    de.md                             its German translation
    change-log-record-dialog.png      images: English
    change-log-record-dialog.de.png   and per translation, with the locale as suffix
    screenshots.ts                    script that takes the screenshots (optional)
  _style/                             writing rules: general.md, and one file per language
  _tooling/                           shared code of the screenshot scripts
```

Files are named after the Chatwoot locale (`en`, `de`, `fr`, `pt_BR`). Push links a translation to the `en.md` of its
folder. A folder without `en.md` holds an article that exists only in that language; to turn it into a translation,
move it into the folder of the English article.

Each article file starts with front matter:

```markdown
---
title: Viewing the change history of records (Change Log)
category: general
status: draft
description: See who created, edited or deleted a record, and find deleted records.
position: 180
---
```

- `title` and `category` (the slug of a Chatwoot category of that locale) are required.
- `status` is `draft` (default), `published` or `archived`.
- `position` is the order within the category, per language (default: at the end).
- `description` is the summary in the list of articles (removing it clears it in Chatwoot).

`pull` adds two more, the Chatwoot `id` and a `syncHash`, which a new article does not need
(see [How a sync works](#how-a-sync-works)).

Reference images with a path relative to the article: `![Alt text](screenshot.png)`. HTML `<img>` tags and
reference-style images are not supported. Push turns the paths into `raw.githubusercontent.com` URLs, so the images have
to be on GitHub first.

## Commands

`status`, `pull` and `push` need `CHATWOOT_API_TOKEN` and `CHATWOOT_ACCOUNT_ID`, see the
[CLI README](../../cli/README.md#help-center-articles-chatwoot).

| Command                                                         | What it does                                                         |
| --------------------------------------------------------------- | -------------------------------------------------------------------- |
| `npm run cli -- help-center status`                             | Which articles changed here, in Chatwoot, or exist only there        |
| `npm run cli -- help-center pull [folders or ids...]`           | Write the articles from Chatwoot into this folder, with their images |
| `npm run cli -- help-center push <folders or files...>`         | Create or update the articles in Chatwoot (shows a plan, then asks)  |
| `npm run cli -- help-center labels <locale> <texts...>`         | The exact UI texts in a language, for an English text (`--search`)   |
| `npm run help-center:screenshots -- [--project=de] [<article>]` | Take the screenshots of the articles again                           |

You rarely need `push`: [CI pushes the articles](#publishing-from-master) after a merge. Pushing from a branch changes an
existing article in the Help Center right away, and a new one blocks the push from `master` until the branch is merged.

The first run of `labels` or of the screenshots takes a minute or two to extract the UI texts of the app. These are cached
until the code changes, the app's translations for a day; `labels --refresh` loads both again.

## Writing and updating articles

1. **Check for edits made in Chatwoot** with `status`, and `pull` them if there are any (or [let CI do it](#pulling-edits-made-in-chatwoot)).
2. **Write or edit the English article** following [the writing rules](_style/general.md) and [English](_style/en.md).
3. **Take the [screenshots](#screenshots)** with a script, or add images by hand.
4. **Update the translations** (see below).
5. **Open a pull request**, if possible the one that changes the app. Merging it publishes what the files say, so set
   `status: published` there when the article is ready.
   A pull request that only changes `doc/help-center/` skips the unit and e2e tests of the app.

### Translations

1. Copy `en.md` to `<locale>.md` and keep only `title`, `category` and `description` in the front matter.
   The translation then starts as a draft at the end of its category.
2. Translate it following [the writing rules](_style/general.md) and those of the language (e.g. [German](_style/de.md)).
   Look up the UI texts: `npm run cli -- help-center labels de "View change log"`. Texts marked `config` (menus, fields)
   depend on how a system is set up.
3. Take the screenshots in that language and point the images to them (`name.de.png`). Without a script, take them by
   hand in the demo, switched to that language.

When the English article changes, its `git diff` shows what to change in the translations.

A new language needs that locale and its categories in the Chatwoot portal, and a style guide `_style/<locale>.md`.

### Publishing from master

After a merge that changes `doc/help-center/`, the workflow
[`help-center-push.yml`](../../.github/workflows/help-center-push.yml) pushes every article that is not in sync, with the
images loaded from that commit.

- It never uses `--force`: articles with a problem are left out and the job fails after pushing the others. Fix them in
  a pull request; the next run pushes them. "Run workflow" in the Actions tab starts a run without a change.
- It uses the secret `CHATWOOT_API_TOKEN` and the variable `CHATWOOT_ACCOUNT_ID` of the GitHub environment `help-center`,
  limited to `master`. The token should belong to a user of its own, who is shown as the author of new articles. It needs the Administrator
  role: an Agent cannot change the Help Center, and our Chatwoot plan has no custom roles.

### Pulling edits made in Chatwoot

Start the workflow [`help-center-pull.yml`](../../.github/workflows/help-center-pull.yml) with "Run workflow" in the
Actions tab: it runs `pull` on `master` and opens a pull request if anything changed. Close and reopen that pull request
to run the checks, as GitHub does not start them for one opened by a workflow. To pull on your own computer instead, use
the [commands](#commands) with your own token.

Articles edited both here and in Chatwoot are skipped and listed in the pull request. For these, `pull --force` the
article on your computer, add your own changes again and merge that.

## How a sync works

Push finds the article of a file by the `id` in the file, or else by the file name it tagged the article with. It
compares both with their last sync to see where the article changed:

| `status` shows                         | push                                                         | pull                                                  |
| -------------------------------------- | ------------------------------------------------------------ | ----------------------------------------------------- |
| new, not in Chatwoot yet               | creates it                                                   | -                                                     |
| in sync                                | -                                                            | -                                                     |
| in sync, but ... (push)                | updates the image URLs, the link to the original or the tags | -                                                     |
| changes to push                        | updates it                                                   | keeps the file (`--force` overwrites your changes)    |
| edited in Chatwoot since the last sync | refuses (`--force` overwrites those edits)                   | updates the file                                      |
| changed here and in Chatwoot           | refuses (`--force` overwrites those edits)                   | keeps the file (`--force` overwrites your changes)    |
| deleted in Chatwoot                    | refuses: delete the file, or its `id` to create it again     | -                                                     |
| only in Chatwoot                       | -                                                            | creates the file (in a new folder, or the original's) |

Push also refuses an article when

- its file is broken, its category does not exist or an image is not on GitHub,
- someone has unsaved edits of it in the Chatwoot editor (`pull` does not get these either),
- its `id` belongs to another file or language, or
- it was linked to an original in Chatwoot that is not in its folder.

**Renamed and deleted folders:** an article whose file is gone fails the push, and new articles of that language are not
created meanwhile. After renaming a folder, add the `id` shown by `status` to the files. After deleting one, delete the
article in Chatwoot too (and the other way round: without an `id` in the file, an article deleted only in Chatwoot is
created again).

**The last sync** is recorded in tags of the article in Chatwoot (`meta.tags`, only visible in the HTML head): its file
(`src:change-log/en`), a fingerprint of what was pushed (`sync:<hash>`) and an id of that push (`push:<id>`). Pull writes
the fingerprint and the last push id into `syncHash` (`<hash>@<id>`), which counts until the next push. Push writes
nothing into the repository.

**Images** get a version of the file in their URL (`?v=`), so a retaken screenshot changes the article. Pull downloads
images hosted in Chatwoot into the folder; the next push then loads them from GitHub.

## Screenshots

A `screenshots.ts` script in the article folder starts the demo with the data it needs, opens the screens and saves the
screenshots next to the article, for each language that has a `<locale>.md`. It is a Playwright test, run apart from the
e2e tests:

```bash
npm run help-center:screenshots                                  # all articles, all languages
npm run help-center:screenshots -- --project=de change-log       # one article in German
```

Serve a build of the app on `http://localhost:4200` first, as described for the [e2e tests](../../e2e/README.md) (not the
`npm start` dev server), and review the new images before committing them.

See [change-log/screenshots.ts](change-log/screenshots.ts) for an example. Import
[`_tooling/screenshot-test.ts`](_tooling/screenshot-test.ts) first in the script; it provides:

- `label("View change log")`: the exact text of the app in the language of the run, to find buttons and menu items.
  It fails for a text that is not exactly one of the app. Not for texts of the config.
- `saveScreenshot("name")`: saves `name.png` (or `name.<locale>.png`) once nothing is loading any more.
- `loadApp(page, entities)`: starts the demo with these records. Create them with the demo data generators, with fixed
  ids, names and dates (the demo's date is 2025-01-23), so the screenshots stay the same at each run.

`navigateTo(page, "/c/child/1")` from [`_tooling/navigation.ts`](_tooling/navigation.ts) opens a route without reloading,
which would reset the demo data. Stub features that need the server with `page.route()`, see
[`e2e/audit-backend-stub.ts`](../../e2e/audit-backend-stub.ts).

If Playwright's own browser is missing (e.g. in a cloud environment), set `CHROMIUM_EXECUTABLE_PATH` to an installed one.
