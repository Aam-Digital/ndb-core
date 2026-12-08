# Initial System Setup

A newly deployed instance starts with an **empty database**: no `Config:CONFIG_ENTITY`, no entity types
beyond those defined in code, no records. This module turns such an empty instance into a usable system
by letting the first user pick a "use case" (a _base config_) and importing it.

It also hosts the **Assistant**, the side panel the setup UI is shown in, which later doubles as
context-aware guidance and the entry point to the [Setup Wizard](../admin/setup-wizard/) once a config
exists.

## Flow

1. On login, the toolbar checks whether a config has loaded yet. If not, it opens the Assistant
   directly — there's no route guard or app initializer for this, so setup only ever happens as an
   authenticated user.
2. The Assistant shows a "Create System" tab that lets the user pick a use case (and optionally
   generate demo data), then triggers the import.
3. Importing a base config means fetching its JSON documents and saving them as entities, force-
   overwriting anything already there. `Config:CONFIG_ENTITY` is just one of these documents, alongside
   permissions, enum definitions, site settings, sample reports/forms, etc.
   The language selected at the top of the Assistant is saved as the default language
   (`SiteSettings.defaultLanguage`) when it is picked, and again after the import, so it always
   overrides a language the imported `SiteSettings:global` document defines.
4. Once the config document is saved, the app reconfigures itself reactively — routing and entity
   types are rebuilt and the current page re-renders. There's no redirect and no page reload.
5. If the logged-in account isn't linked to any profile yet, a second step offers to create one and
   link the account to it (see below) before showing "Start Exploring".
6. From then on, the Assistant instead shows context-aware guidance and, until it's marked finished,
   the multi-step [Setup Wizard](../admin/setup-wizard/) for further onboarding. The wizard is only
   offered (and opened on start) to users who may update the `Config`, because finishing it saves the
   wizard's config document.

## Linking the initial admin's account to a profile

Keycloak's very first user is created with no `exact_username` attribute, so nothing links their login
account to a "profile" entity (the record `${user.entityId}` permission rules and `createdBy`/`updatedBy`
resolve to). `system-init-assistant/user-profile-setup/` closes that gap, once per account, right
after setup:

- **Only offered when `SessionInfo.entityId` is unset** (`UserProfileSetupComponent.shouldOfferStep`) -
  the same "no linked profile" state that's already valid and silent for any account outside setup
  (see above). This is also what makes demo mode skip the step automatically: its hardcoded session already
  sets `entityId`.
- **Which entity type to create is asked, not assumed.** `getUserEntityTypes()` returns every type with
  `enableUserAccounts` set, in entity-registry order - there is no defensible "first" one. The step
  renders nothing for zero types, skips the picker for exactly one, and shows a dropdown for several.
- **The form reuses the type's own details-view config** (its first panel's `Form` component, falling
  back to `toStringAttributes` if there is none) rather than a setup-specific field list, and saves
  through `EntityFormService` like any other form.
- **The account is linked only after the entity is saved**, via the same `updateUser(accountId, {
userEntityId })` write path the user administration UI (`../user/user-details/`) uses to re-link an
  existing account - this step is really just that same operation, automated for the very first login.
- **The entity is pushed to the server before the account is linked.** A save only writes to the local
  database, and the reload below does not reopen that same one: its name comes from `SessionInfo.name`,
  i.e. the token's `username` claim, which is exactly what linking sets - so the app continues against
  a differently-named local database and anything left unsynced in the old one is orphaned. The changed
  `${user.entityId}` also makes the next login enforce different permission rules, and
  `PermissionEnforcerService` drops local data they no longer cover (on the legacy `idb` adapter by
  destroying the local database). Either way a profile that hasn't reached the server yet would be lost
  while its account link survives. If the push fails (e.g. offline), the account is left unlinked
  rather than reloading, and the profile syncs up on its own once the server is reachable again.
- **A successful link reloads the app.** `SessionInfo.entityId` comes from a token claim set at login;
  writing the Keycloak attribute server-side doesn't change an already-issued token, so the app has to
  do a fresh login (`init()`'s SSO check) to pick it up - the reload is only skipped when the write
  wasn't actually persisted, which is also what keeps this safe on a demo/e2e session (excluded by the
  gate above regardless, but asserted explicitly in tests as the invariant that matters).
- **Never rolled back.** The entity is saved before the link is attempted, so a failed link (missing
  permission, network error) leaves a real, unlinked record behind rather than losing the user's input;
  the user is told an admin can link it later.

## Base configs

A base config is a small descriptor (`id`, `name`, `description`, `locale`, `startFromScratch`) plus a
list of JSON documents to import. Configs come from two places: the ones shipped with the app, and
external URLs so partners can offer their own use cases without a code change.

The picker lists the scenarios offered in the current locale. `locale` is one locale id or a list of
them, and is matched by base language too (`en` matches `en-US`), because partners write these files
by hand; a config without a `locale` is offered in every language. If no localised config matches the
current locale, the picker offers all of them greyed out with a hint instead of showing an empty list.

A use case can be worth having for its structure even in another language, so a toggle below the
dropdown reveals the ones that are not offered in the current locale. It is off by default, hidden
when there is nothing to reveal, and fixed on when nothing matches the locale at all - there it
explains the greyed-out options instead of offering a choice that cannot be made.

`startFromScratch` marks the config that sets up a system with no predefined record types. That is a
categorically different choice, so it is a checkbox below the dropdown rather than one entry among
the scenarios. Ticking it clears the dropdown, which then reads "empty system".

## Things worth knowing before changing this flow

- Setup can be driven entirely by a `?useCase=<id>` URL parameter, skipping the picker — this is how
  e2e tests bootstrap a system. Any new step must work on this fully-automated path too. An unknown id
  fails silently (the picker just stays on screen), by design.
  `&locale=<id>` (e.g. `?useCase=education&locale=de`) opens the setup in that language: the app switches
  to it and reloads before anything is loaded or imported, the other query params are kept. The id is
  matched by base language too (`en` for `en-US`), an unknown one is logged and ignored. The param is
  removed from the URL right away, so it cannot override the language select on later reloads.
  A use case is not filtered by locale on this path, so combine it with a use case that exists in that language.
- Config-derived entity types and metadata (e.g. the `User` entity type) only exist once the app has
  finished reacting to the new config — code that reads config-derived entity info needs to wait for
  that, not just for the config document itself.
- Saved configs go through migrations on load, so what the app ends up with isn't always byte-identical
  to the imported JSON (e.g. user accounts get enabled by migration regardless of what a use case
  declares).
- `SystemResetService` (in `../admin/system-reset/`) wipes a system back to this empty state (except
  the current user's own profile) — the standard way to re-test setup against a real database.
- In demo mode the session and database are both in-memory and unauthenticated against any real
  backend, so anything that talks to an external server (e.g. Keycloak) must be skipped. The generated
  data also only exists until the page is reloaded, so setup code must never trigger a reload on a demo
  session.

## Key files

- `setup.service.ts` — lists and imports base configs; also hosts the app-wide gate for "has the config
  question been settled yet"
- `assistant.service.ts` / `assistant-dialog/` — opens and manages the Assistant panel and its tabs
- `assistant-button/` — toolbar entry point that auto-opens the panel when no config exists
- `system-init-assistant/` — the initial setup UI, including the `?useCase=` shortcut and use-case picker
- `system-init-assistant/user-profile-setup/` — the post-setup step: resolves which entity type(s) can
  be linked and the form fields for creating one, then performs the account link
- `context-aware-assistant/` — the post-setup guidance tab
- `../../../assets/base-configs/` — the shipped base configs and the descriptors listing them
- `../admin/setup-wizard/` — the post-setup stepper
- `../admin/system-reset/` — resets a system back into this flow
