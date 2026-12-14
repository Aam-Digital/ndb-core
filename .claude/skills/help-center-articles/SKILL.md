---
name: help-center-articles
description: Write, update, translate and publish the user-facing Help Center articles (help.aam-digital.com, Chatwoot) kept in doc/help-center, with screenshots taken from the demo. Use when someone says "write a help article about X", "document this feature for users", "update the help center after this UI change", "retake the screenshots of the change log article", "translate the article to German", "pull the articles from Chatwoot", "publish this article", or asks what the Help Center says about a feature.
argument-hint: <article folder or feature> [<locale>], e.g. "change-log de" (optional)
---

# Help Center articles

The articles live in `doc/help-center/<article>/<locale>.md`, with their images and an optional
`screenshots.ts` that takes the screenshots from the demo. **Read
[doc/help-center/README.md](../../../doc/help-center/README.md) first**: folders, front matter, the
commands and how a sync works are described there and not repeated here. The writing rules are in
`doc/help-center/_style/` (`general.md` and one file per language).

**Ask before anything leaves the repository.** `push` changes the live Help Center (an existing
article right away, also a published one) and publishing makes an article visible to every user:
show the plan the command prints and ask before confirming it. New articles go to Chatwoot as
`draft`; set `status: published` only when the person says so. Changes to published articles are
pushed by CI when the pull request is merged (see "Publishing from master" in the README): merging
publishes what the files say, so the pull request must show the intended `status`.
Pushing to git and opening a pull request follow the usual rules of the repository.

## Pick the task

1. **New article about a feature.** Find out what the feature does from the code and its module
   README (`src/app/**/README.md`), not from memory, and who can use it (permissions, config).
   Check `doc/help-center/*/en.md` for an existing article to extend instead (`grep -ril`).
   Write `doc/help-center/<topic>/en.md` per `_style/general.md` and `_style/en.md`, with
   `category` set to a Chatwoot category slug (`general` if unsure) and no `id`/`slug`/`syncHash`.
2. **Article outdated by a code change.** Update the text and run its `screenshots.ts` again. Most
   older articles have hand-made images (`image-1.png`) and no script: write a script for the
   screenshots you need to replace (see below), or, if that is too much for the change, tell the
   person which images are outdated. If the code change is in the same branch, update the article
   in the same pull request.
3. **Translation.** See "Translations" in the README: copy `en.md`, remove `id`, `slug`, `syncHash`,
   `status` and `position`, translate per `_style/<locale>.md`, then take the screenshots in that
   language and point the images to them. No `_style/<locale>.md` yet: write it with the person first
   (formality, inclusive language, terms), using the app's own translations as a reference.
   When `en.md` changed, apply the `git diff` of it to each translation instead of translating
   everything again.
4. **Sync with Chatwoot.** `status` first. `pull` what was edited in Chatwoot and commit it before
   editing; push after review. For "changed here and in Chatwoot", compare both versions with the
   person and merge them by hand: never `--force` without asking.

## UI texts

- Every UI text in an article is written exactly as the app shows it in that language, in bold.
  Look it up instead of translating it yourself, also in English (it checks the exact spelling).
  The first run takes a minute or two (it extracts the app's texts): use a long command timeout.

  ```bash
  npm run cli -- help-center labels de "View change log" "Save"
  npm run cli -- help-center labels de --search "change log"
  ```

- "(as in English)" means the app shows the English text in that language: use it as shown.
- Texts marked `config: <use case>` are menu entries and fields of a base config. Name them generically
  in the text ("the record type") and mention that they depend on the setup of the system.
- Several results for one text: check which one the screen shows (screenshot, or the template of the
  component), and use that one.
- No result: the text is not exactly in the app. Search for a part of it, or look in the template.

## Screenshots

- Copy the structure of `doc/help-center/change-log/screenshots.ts`: fixed demo records (ids, names,
  dates before the fixed demo date 2025-01-23), `navigateTo()` by route, `label()` for every text of
  the app, `saveScreenshot()` once the content is visible. Stub server-only features with
  `page.route()`, as `e2e/audit-backend-stub.ts` does.
- Run it with a build of the app served on port 4200, as `e2e/README.md` describes (start the server
  in the background), and a long command timeout:
  `npm run help-center:screenshots -- --project=en <article>` (and `--project=de` etc.).
- **Look at every new image** with the Read tool before using it: does it show what the text says,
  in the right language, without loading spinners, error messages or real data? Fix the script if not.
- Reference each image in the article with alt text in the article's language. Each language uses its
  own images (`name.de.png`), never the English ones.

## Before you hand over

- [ ] The article follows `_style/general.md` and the language file; UI texts were looked up.
- [ ] `npm run cli -- help-center status` shows the expected state (no surprise "edited in Chatwoot").
- [ ] New images are committed; to push from a branch, the commit is on GitHub and `--ref <commit SHA>` is used.
- [ ] After a push, the CLI wrote `id`, `slug` and `syncHash` into the file: commit that change.
- [ ] `npx eslint 'doc/help-center/**/*.ts'` and `npx tsc -p e2e` pass for a new or changed script.

## In a cloud session

- Chatwoot: the real API token never goes into a file, an environment variable or the chat. The
  person saves it as a network secret of the environment for `app.chatwoot.com`, sent in the header
  `api_access_token` (in the environment settings, or through the credential form if offered). The
  proxy adds it to each request, so set `CHATWOOT_API_TOKEN` to any dummy value, and set
  `CHATWOOT_ACCOUNT_ID`. Node needs `NODE_USE_ENV_PROXY=1` to use the proxy.
- Screenshots: set `CHROMIUM_EXECUTABLE_PATH` to the preinstalled browser if Playwright's own is missing.
