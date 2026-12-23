# Review checklist: what our reviews catch most often

These come from the most repeated review comments on merged ndb-core PRs (about 570
PRs, September 2025 to September 2026). The PR numbers show where a pattern came
from and are only examples. When this list goes stale, re-mine the recent review
comments (`gh api` on `pulls/<n>/comments`) and update it.

The conventions in `AGENTS.md` are the baseline for every PR. The lists below are what
reviewers keep finding on top of that. "All repositories" and "Risky changes" also apply to
PRs of our other repositories, which keep only their own checks in a `patterns.md` at the
same path.

## All repositories

1. **Cache key completeness.** List everything the cached function reads and check that
   the cache key covers all of it, not just the obvious argument (#4227).
2. **Cancel-race assumptions.** A `Promise.race` or timeout guard must match how the
   raced call really settles on cancel (resolve or reject). Check the library's
   behavior, do not assume it is symmetric (#4163).
3. **Do not discard the specific error.** Mapping an error to a friendlier message can
   drop detail (for example an HTTP status) that another branch reads (#4160).
4. **Scoped-but-generic helper names.** A function named broadly but written for one
   migration invites misuse elsewhere. Scope the name or generalize the function,
   deliberately (#4238, #4227).
5. **Regression without a regression test.** A bugfix PR should carry a test that would
   have caught the bug. If it does not, ask for one (#4116).
6. **Clean Code.** Any unnecessary complexity must be removed.
   Check pre-existing code and other files for similar code that could be reused or generalized also.
7. **Existing service or schema feature already does this?** Before accepting new code,
   look for a service, util or schema/config option that already covers it, and use that
   instead of a parallel implementation.
8. **Two flags or states that could be one.** A new boolean or state next to an existing
   one that always changes together with it, or can be derived from it. Merge them so
   invalid combinations cannot exist.
9. **Names, docs and comments no longer true.** After the change, the names, JSDoc,
   comments and user-facing docs around it still describe what the code does, and no
   stale wording is left behind.

## ndb-core

10. **Signals.** A new getter/setter, an `ngOnInit`-derived field, or a manual
    `.subscribe()` that could be a `computed` or a writable signal. This is the single
    most repeated comment (#3950, #3954, #3970, #3991, #4040, #4061, #4077). The reverse
    bug also happens: an `input()` signal forwarded as the function itself instead of
    called for its value (#4235). Also consider the use of `resource()`.
11. **Null vs undefined vs empty.** A clear, reset or anonymize path must treat
    array-shaped and single-value fields the same way, and the diff should make clear
    which "empty" it means (#4319).
12. **Template method calls.** An `@if` or `{{ }}` binding that calls a function reruns
    on every change-detection cycle. It should read a signal or computed instead
    (#4235, #4111).
13. **Orphaned DI mocks.** Removing an injected dependency from a service should also
    remove its mock provider and import from that service's spec (#4319).
14. **Subscription teardown.** A raw `.subscribe()` that starts async work needs
    `takeUntilDestroyed` or a signal-based `resource()` (#4160).
15. **Sentry groups by stack, not message.** Flattening an error message does not flatten
    the Sentry grouping unless the stack trace is normalized too (#4311).
    Check the [logging/README](src/app/core/logging/README.md) for details.
16. **i18n wrapping breaks tokens.** An icon tag, or a literal config keyword such as
    the value of `aria-live`, inside an `i18n`-marked block can be broken or silenced
    by a translation (#4225).
17. **Permission and sync cleanup on repeat paths.** A purge triggered by a permission
    or sync change must also fire on the ongoing-sync path, not only on the first
    sync (#4328).
18. **Test setup missing from the PR.** A change that needs a special config to try
    (fields, rules, features) should add it to the all-features config in the PR, so
    the manual testing steps need no admin-UI setup (#4526).
19. **Config texts shown unresolved.** A `label`, `description` or other text read from
    the config or an entity schema can be a translation map in a multilingual config,
    even where its type says `string` (e.g. `EntitySchemaField.label` in the Admin UI).
    Shown without `resolveLocaleText()` or the `localeText` pipe, it reads
    "[object Object]". See the [language README](src/app/core/language/README.md).
20. **Physical left/right breaks right-to-left languages.** Stylelint catches `left` /
    `right` properties and values in `.scss` files, but not inline `styles` in a
    component `.ts`, `[style.*]` bindings, Material position inputs
    (`matTooltipPosition="right"` should be `"after"`), offsets computed in TypeScript
    or `translateX()`. Also check that direction-dependent icons (arrows, chevrons)
    carry `.mirror-in-rtl`, and that a `stylelint-disable` for `csstools/use-logical`
    gives a reason. See [RTL languages](src/app/core/language/README.md#right-to-left-rtl-languages).
21. **New style that a global class already covers.** A new SCSS rule (or a custom class
    in a component `.scss`) that repeats what a class in `src/styles/globals/` already
    does, e.g. `display: flex` (`flex-row`, `flex-column`, `flex-grow`, `flex-wrap`),
    ellipsis overflow (`truncate-text`), margins and gaps (`margin-*`, `gap-*`). Grep
    `src/styles/globals/` for each new declaration. The template should carry the global
    classes, and the component `.scss` only what no global class gives (e.g.
    `min-width: 0` for a flex child). See the
    [UX guidelines](doc/compodoc_sources/concepts/ux-guidelines.md#styling).

## Risky changes

A PR that touches deleting or overwriting data (records or files), sync/replication, login and tokens,
or permissions gets these extra checks on top of the lists above, in every repository. Each can be checked in
the diff.

- **Swallowed errors.** An empty `catch {}` or `.catch(() => {})`, a failed lookup that
  goes on with empty defaults (no projects, no roles), stale state kept with only a
  warning, or a log level lowered on a path that drops or deletes data. On these paths
  an error should fail the operation and be logged as an error.
- **"No access" is not "no data".** A 401, an expired token or an anonymous answer must
  not be read as "the user may see nothing" or "the record is gone". Look at what the
  changed code does with such a response.
- **Unencoded input.** IDs and field names from the request or the user that go into a
  URL, query or file name are encoded or validated (`..`, `/`, empty values).
- **Deletes and overwrites from local events.** Flag any deletion or overwrite of
  server data that follows from a local or derived event (a local purge, a synthetic
  `_deleted` change, an undo, an import, a retried or cancelled upload) and ask how the
  server's current state is checked first. A write that replaces a whole document or
  file, instead of only the changed part, can drop data that another device or user
  added in the meantime.
- **A test for the failure path.** Besides the normal case, a test covers the failure the
  change handles (error response, expired token, missing record), with responses shaped
  as the real system sends them, e.g. a deleted row from CouchDB's `_all_docs`.
- **Core maintainer review.** Flag the PR in the report's summary for an additional
  critical review by a core maintainer, and name the risky areas it touches.
