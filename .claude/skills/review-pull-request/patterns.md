# Review checklist: what our reviews catch most often

These come from the most repeated review comments on merged ndb-core PRs (about 570
PRs, September 2025 to September 2026). The PR numbers show where a pattern came
from and are only examples. When this list goes stale, re-mine the recent review
comments (`gh api` on `pulls/<n>/comments`) and update it.

The conventions in `AGENTS.md` are the baseline for every PR. The list below is what
reviewers keep finding on top of that.

1. **Signals.** A new getter/setter, an `ngOnInit`-derived field, or a manual
   `.subscribe()` that could be a `computed` or a writable signal. This is the single
   most repeated comment (#3950, #3954, #3970, #3991, #4040, #4061, #4077). The reverse
   bug also happens: an `input()` signal forwarded as the function itself instead of
   called for its value (#4235). Also consider the use of `resource()`.
2. **Null vs undefined vs empty.** A clear, reset or anonymize path must treat
   array-shaped and single-value fields the same way, and the diff should make clear
   which "empty" it means (#4319).
3. **Template method calls.** An `@if` or `{{ }}` binding that calls a function reruns
   on every change-detection cycle. It should read a signal or computed instead
   (#4235, #4111).
4. **Cache key completeness.** List everything the cached function reads and check that
   the cache key covers all of it, not just the obvious argument (#4227).
5. **Orphaned DI mocks.** Removing an injected dependency from a service should also
   remove its mock provider and import from that service's spec (#4319).
6. **Cancel-race assumptions.** A `Promise.race` or timeout guard must match how the
   raced call really settles on cancel (resolve or reject). Check the library's
   behavior, do not assume it is symmetric (#4163).
7. **Subscription teardown.** A raw `.subscribe()` that starts async work needs
   `takeUntilDestroyed` or a signal-based `resource()` (#4160).
8. **Do not discard the specific error.** Mapping an error to a friendlier message can
   drop detail (for example an HTTP status) that another branch reads (#4160).
9. **Sentry groups by stack, not message.** Flattening an error message does not flatten
   the Sentry grouping unless the stack trace is normalized too (#4311).
   Check the [logging/README](src/app/core/logging/README.md) for details.
10. **i18n wrapping breaks tokens.** An icon tag, or a literal config keyword such as
    the value of `aria-live`, inside an `i18n`-marked block can be broken or silenced
    by a translation (#4225).
11. **Permission and sync cleanup on repeat paths.** A purge triggered by a permission
    or sync change must also fire on the ongoing-sync path, not only on the first
    sync (#4328).
12. **Scoped-but-generic helper names.** A function named broadly but written for one
    migration invites misuse elsewhere. Scope the name or generalize the function,
    deliberately (#4238, #4227).
13. **Regression without a regression test.** A bugfix PR should carry a test that would
    have caught the bug. If it does not, ask for one (#4116).
14. **Clean Code.** Any unnecessary complexity must be removed.
    Check pre-existing code and other files for similar code that could be reused or generalized also.
15. **Test setup missing from the PR.** A change that needs a special config to try
    (fields, rules, features) should add it to the all-features config in the PR, so
    the manual testing steps need no admin-UI setup (#4526).
16. **Config texts shown unresolved.** A `label`, `description` or other text read from
    the config or an entity schema can be a translation map in a multilingual config,
    even where its type says `string` (e.g. `EntitySchemaField.label` in the Admin UI).
    Shown without `resolveLocaleText()` or the `localeText` pipe, it reads
    "[object Object]". See the [language README](src/app/core/language/README.md).
17. **Physical left/right breaks right-to-left languages.** Stylelint catches `left` /
    `right` properties and values in `.scss` files, but not inline `styles` in a
    component `.ts`, `[style.*]` bindings, Material position inputs
    (`matTooltipPosition="right"` should be `"after"`), offsets computed in TypeScript
    or `translateX()`. Also check that direction-dependent icons (arrows, chevrons)
    carry `.mirror-in-rtl`, and that a `stylelint-disable` for `csstools/use-logical`
    gives a reason. See [RTL languages](src/app/core/language/README.md#right-to-left-rtl-languages).
18. **New style that a global class already covers.** A new SCSS rule (or a custom class
    in a component `.scss`) that repeats what a class in `src/styles/globals/` already
    does, e.g. `display: flex` (`flex-row`, `flex-column`, `flex-grow`, `flex-wrap`),
    ellipsis overflow (`truncate-text`), margins and gaps (`margin-*`, `gap-*`). Grep
    `src/styles/globals/` for each new declaration. The template should carry the global
    classes, and the component `.scss` only what no global class gives (e.g.
    `min-width: 0` for a flex child). See the
    [UX guidelines](doc/compodoc_sources/concepts/ux-guidelines.md#styling).
19. **Existing service or schema feature already does this?** Before accepting new code,
    look for a service, util or schema/config option that already covers it, and use that
    instead of a parallel implementation.
20. **Two flags or states that could be one.** A new boolean or state next to an existing
    one that always changes together with it, or can be derived from it. Merge them so
    invalid combinations cannot exist.
21. **Names, docs and comments no longer true.** After the change, the names, JSDoc,
    comments and user-facing docs around it still describe what the code does, and no
    stale wording is left behind.

## Risky changes

A PR that touches deleting data (records or files), sync/replication, login and tokens,
or permissions gets these extra checks on top of the list above. A recent data-loss
incident came from several of these patterns together, while each part had been tested
and reviewed on its own (see Aam-Digital/replication-backend#425).

- **Swallowed errors (fail-open).** Error handling that turns a failure into a different,
  valid-looking state instead of failing: an empty `catch {}` or `.catch(() => {})`, a
  failed lookup that goes on with empty defaults (no projects, no roles), an invalid
  login treated as anonymous, stale state kept with only a warning, or a lower log level
  on a path that drops or deletes data. Here an error should fail the request or
  operation and be logged at error level.
- **Expired or missing login.** What happens when the token is expired, missing or
  invalid in the middle of an operation, e.g. during a long sync? Request paths can use
  different tokens (PouchDB sync vs. `HttpClient`), so check each of them.
- **Unusual input.** IDs and names from users or URLs are encoded or validated before
  they are used to build a URL, query or file name: `..`, `/`, encoded slashes, empty
  values.
- **Can it delete data?** Check whether a deletion can follow from a derived or local
  event (a local purge, a synthetic `_deleted` change, an undo, an import) instead of a
  deletion the server confirmed. Delete server-side data only after the server has
  confirmed the deletion, with a grace period where Undo or a restore needs it.
- **Whole-chain test.** A test covers the change together with the parts it interacts
  with (app + replication-backend + CouchDB), not only unit tests with mocks. A few
  scenario tests are worth more than many generated unit tests. For generated tests,
  review the list of scenarios they cover rather than every line (see #4339).
- **Critical review by a core maintainer.** Flag such a PR in the report's summary as
  needing an additional critical review by a core maintainer before merge, with the
  risky areas it touches, so they know where to look.
