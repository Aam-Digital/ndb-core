# ndb-core CLI

Admin CLI for Aam Digital operators. Runs locally against a `credentials.json` file — no deployed service required.

## Commands

Use `--help` at any level to see all options:

```bash
npm run cli -- --help
npm run cli -- migrate --help
npm run cli -- migrate run --help
```

| Command                          | Description                                                                                       |
| -------------------------------- | ------------------------------------------------------------------------------------------------- |
| `check`                          | Verify connectivity to all (or selected) orgs                                                     |
| `migrate list`                   | List all available migrations                                                                     |
| `migrate run <id> [args...]`     | Run a migration (preview → confirm → apply)                                                       |
| `couchdb search <regex>`         | Find entity documents matching a regex                                                            |
| `couchdb edit <regex> <replace>` | Regex replace inside entity documents                                                             |
| `couchdb conflicts`              | List conflicted documents                                                                         |
| `couchdb cleanup-attachments`    | Delete orphaned `app-attachments` docs (preview → confirm → apply)                                |
| `couchdb lost-attachments`       | Find attachments deleted while their record still exists (`--restore`: preview → confirm → apply) |
| `couchdb missing-files`          | Find files records reference but `app-attachments` lacks (`--restore`: preview → confirm → apply) |
| `statistics`                     | Print entity and user counts per org                                                              |
| `credentials merge <file>`       | Merge a server-collected credentials.json in                                                      |
| `help-center status`             | Compare the Help Center articles with Chatwoot                                                    |
| `help-center pull [articles...]` | Write the Help Center articles from Chatwoot into the repository                                  |
| `help-center push <paths...>`    | Create or update Help Center articles in Chatwoot                                                 |
| `help-center labels <locale> …`  | Look up the exact UI texts of the app in a language                                               |

The `statistics` command requires Keycloak credentials (see below).
It supports `--format csv` for spreadsheet export — use `npm run --silent` to suppress npm's script header when redirecting to a file:

```bash
npm run --silent cli -- statistics --format csv > stats.csv
```

## Help Center articles (Chatwoot)

The user-facing Help Center articles are kept in [`doc/help-center/`](../doc/help-center/), one folder per article.
How to write, translate and sync them, and how the commands work: [`doc/help-center/README.md`](../doc/help-center/README.md).

```bash
npm run cli -- help-center status
npm run cli -- help-center push doc/help-center/change-log
```

Settings, in the shell or `cli/.env`:

| Variable              | Required | Description                                                         |
| --------------------- | -------- | ------------------------------------------------------------------- |
| `CHATWOOT_API_TOKEN`  | yes      | Access token of the Chatwoot user (Profile Settings > Access Token) |
| `CHATWOOT_ACCOUNT_ID` | yes      | Chatwoot account id (in the URL of the Chatwoot app)                |
| `CHATWOOT_URL`        | no       | default `https://app.chatwoot.com`                                  |
| `CHATWOOT_PORTAL`     | no       | slug of the Help Center portal, default `aam-digital`               |

## Finding lost attachments

`couchdb lost-attachments` lists `app-attachments` docs that were deleted as a whole although their
entity still exists in `app`. Each such record has lost all its files. Older clients could cause this
by syncing a local purge as a deletion (Aam-Digital/internal#430).
Restoring a deleted record with "undo" after a deletion leaves the same trace.
`couchdb missing-files` (below) finds missing files however they got lost.

```bash
npm run cli -- couchdb lost-attachments --output lost-attachments.json
```

Several orgs are scanned at a time (`--parallel <n>`, default 4), and each org's report is printed as soon
as it is done.

A record counts as **resolved** once all files it references are present again, however they got back
(uploaded again by a user, restored by this command or from a backup), or if it references none anymore
(fields cleared). The files a record references are the values of its fields of dataType `file` or `photo`
(from the entity type's attributes in the system's `Config:CONFIG_ENTITY`, plus the built-in ones such as
`Note.attachment`): the app stores each as attachment `<field>` of the attachments doc, with the original
file name as the field's value. For entity types without such fields, the files of the revision before the
deletion decide instead.

Resolved records are only counted. For the others, the report shows how many are still missing files and
recoverable or not recoverable, their deletions grouped by day and user, and every record whose files can be
restored, with the missing fields and file names. `--output` also writes all details as JSON: per record when
and by whom the attachments were deleted (if `app-attachments-audit` has the record), whether it is `resolved`
and which files it misses (`missingFields`), and, for records not resolved, whether the revision before the
deletion is still in CouchDB (`recoverable`, with its `previousRev`, `files` and `missingFiles`). That revision
disappears once CouchDB compacts the database shard, which can happen within days, so restore recoverable
files promptly. The summary at the end lists only the orgs with records not resolved.

For records that are not recoverable, the report shows per deletion day from which time a backup still holds
the files. Uploads are not in any audit log, but the app saves the record with the file name in its field right
before it uploads the file: the latest change in `app-audit` that set the field to that file name tells when the
file was uploaded (`uploadedAt` of each of `missingFields` in the JSON), so any backup taken between that time and
the deletion has it. Without such a change (e.g. the field was set before auditing started), the last backup
before the deletion should have it.

Add `--details-file <file>` to write each missing file of these records as a row of a tab-separated file (to open
or paste into a spreadsheet) with the org, the label of the file's field, the record's entity type, its name as the
app shows it (the entity type's `toStringAttributes` from the system's config; also in the JSON as `recordText`) and
its ID, the name the file was uploaded with and when, e.g. to tell the users which files to upload again. Two more
columns answer whether the record's data itself is still there and untouched: "Record data" states the changes to
the record in `app-audit` since the deletion of its files (also in the JSON as `recordChangesSinceAttachmentDeletion`) and
its conflicting versions in `app` (`recordConflicts`), and "Link" opens the record in the app (empty for entity
types without a details view in the config). The scan also tells when the change log (`app-audit`) started, from
its oldest record (`changeLogStartedAt`): uploads and changes before are not in it, which the details file says
where it matters:

```bash
npm run cli -- --org <name> couchdb lost-attachments --details-file not-recoverable.tsv
```

To restore recoverable files:

```bash
npm run cli -- --org <name> couchdb lost-attachments --restore
```

The scan report is the preview. After confirmation, the missing files the record references are copied from
the revision before each deletion into the current attachments doc as a new revision, which compaction keeps.
Resolved records are never touched, and files present in the current doc (e.g. uploaded again since) are never
overwritten. Files are copied one request per file, like an upload in the app, so no request exceeds the
proxy's upload limit. If a record fails, the others go on and the error is listed with its cause; run the
command again to retry the failed ones.

Where `app-attachments-audit` exists, the restore appends one audit record per restored record (user
`ndb-cli`, `operation: "update"`, a `comment` saying what was restored, and `restoreOf` with the deleted revs),
unless a restore of that deletion is recorded already. Existing audit records are never changed.

## Finding missing files

`couchdb missing-files` checks every file the records reference: for each entity type with fields of dataType
`file` or `photo` (from the system's `Config:CONFIG_ENTITY`, plus the built-in ones such as `Note.attachment`),
every record with a value in such a field must have the attachment `<field>` in its doc in `app-attachments`.
It only reads: the records' ids and file fields and the attachment stubs, not the files themselves.

```bash
npm run cli -- couchdb missing-files --details-file missing-files.tsv
```

Per org, the report shows how many of the referenced files are missing per entity type and field, how many
of them are recoverable, and each record with recoverable files (the files `--restore` copies back). A record
whose attachments doc was deleted as a whole lost all its files.

A missing file counts as **recoverable** if an earlier revision of the record's attachments doc (before the file
was removed or the doc deleted) still holds it: the newest such revision that CouchDB still has is the one to copy
it back from (`recoverableFrom`). These revisions disappear once CouchDB compacts the database shard, so restore
recoverable files promptly. If the field got a new file whose upload failed, that revision may hold the previous
file instead of the one named in the field.

For files that are not recoverable, a backup may still hold them. Uploads are not in any audit log, but the app
saves the record with the file name in its field right before it uploads the file: the latest change in `app-audit`
that set the field to that file name tells when the file was uploaded (`uploadedAt`), so any backup taken since then
has it. Without such a change (e.g. the field was set before auditing started, see `changeLog.startedAt`), the time
is unknown.

`--output` writes all details as JSON (per record the missing fields with their file names, `recoverableFrom` and `uploadedAt`,
and whether its attachments doc `exists`, was `deleted` or is `missing`), `--details-file` one tab-separated row
per missing file with the org, the field's label, the record's entity type, name as the app shows it and ID, the
file name, the state of the attachments doc, the revision to recover it from and when it was uploaded. Several orgs are scanned at a
time (`--parallel <n>`, default 4).

To restore recoverable files:

```bash
npm run cli -- --org <name> couchdb missing-files --restore
```

The scan report is the preview. After confirmation, each recoverable file is copied from its revision into the
current attachments doc (recreated if it was deleted) as a new revision, which compaction keeps, one request per
file. Files present in the current doc (e.g. uploaded again since) are never overwritten. A file whose revision
was compacted since the scan, or a record whose restore fails, is listed with the cause; run the command again to
retry. Where `app-attachments-audit` exists, the restore appends one audit record per record that got files back
(user `ndb-cli`, `operation: "update"`, a `comment` saying what was restored); for a deleted attachments doc it
marks the deletion as restored (`restoreOf`).

### Helpers for other commands

`cli/lib/` holds what this command is built from, for reuse: `entity-config.ts` (the system's entity config,
`getFileFields`), `entity-to-string.ts` (`EntityToString`: a record's text as the app shows it, labels of types and
fields), `record-links.ts` (links into the app to a record), `record-history.ts` (a record's changes in `app-audit`,
`uploadTime` of a file), `attachment-restore.ts` (`restoreAttachments`: copy
files from earlier revisions back, with audit records).

## Migration backups & restore

Before `migrate run` overwrites a document,
it stores the previous version in the same database as
`_local/migration-backup:<migration-id>:<run-timestamp>:<doc-id>`
(or marks the document as newly created, so a restore deletes it again).
`_local` documents are not replicated to users' devices,
not part of the `_changes` feed and not in the change history (audit log).
Whether they are part of server-level backups depends on how the backup is taken
(volume snapshots include them, replication does not).

A run that changed something prints the command to undo it:

```bash
npm run cli -- migrate run restore-backup <migration-id> [<run-timestamp>]
```

Without a timestamp, the latest run of that migration is restored on each org.
Like any migration, it previews the changes per org and asks for confirmation.
A document that was edited again after the migration is skipped with a warning,
so those edits are not lost.
A restore is backed up itself,
so it can be undone with `migrate run restore-backup restore-backup`.
Writes that bypass `ctx.put` (e.g. `ctx.couchdb.putAll`) are not backed up.

## Prerequisites

- An ndb-core checkout
- `cli/credentials.json` in your checkout (see below; repo root is also supported as a fallback)

## Quick start

```bash
npm install
npm run cli -- --help
```

## credentials.json

Place a `credentials.json` in the `cli/` folder of your ndb-core checkout (it is git-ignored).

```json
{
  "orgs": [
    { "name": "myorg", "password": "secret" },
    {
      "name": "another",
      "url": "custom.host.example.com",
      "password": "secret2",
      "category": "prod"
    }
  ],
  "keycloak": {
    "url": "https://keycloak.aam-digital.com",
    "adminPassword": "kc-admin-password"
  }
}
```

Org fields:

| Field      | Required | Description                                                       |
| ---------- | -------- | ----------------------------------------------------------------- |
| `name`     | yes      | Short org name, e.g. `c-myorg`                                    |
| `password` | yes      | CouchDB admin password                                            |
| `url`      | no       | Override host (default: `<name>.<DOMAIN env var>`)                |
| `username` | no       | CouchDB admin username (default: `admin`)                         |
| `category` | no       | Used with `--category`/`--exclude-category` to filter org subsets |

If `url` is omitted, the CLI builds it as `<name>.<DOMAIN>` where `DOMAIN` is read from the environment.

The `keycloak` block is required by the `statistics` command. As a fallback, set `KEYCLOAK_URL` and `KEYCLOAK_ADMIN_PASSWORD` env vars instead.

Env vars (`DOMAIN`, `KEYCLOAK_URL`, `KEYCLOAK_ADMIN_PASSWORD`, `NEW_USERNAME`) can be set in the
shell, or dropped into a `cli/.env` file (`KEY=value` per line, git-ignored) — the CLI loads it
automatically on startup. A value already exported in the shell takes precedence over `.env`.

### Generating credentials.json on the server

Use [ndb-setup scripts/collect-credentials.sh](https://github.com/Aam-Digital/ndb-setup/blob/master/scripts/collect-credentials.sh) from the `ndb-setup` repo on the server, then copy the resulting `credentials.json` into the `cli/` directory.

If you already have a credentials file, don't replace it — run [`credentials merge`](#merging-new-credentials-into-your-existing-file) instead, so your local additions survive.

The CLI looks for the file in this order (first match wins; the encrypted `.age` form is preferred over plaintext within each location):

1. `cli/credentials.json[.age]` — the default
2. `credentials.json[.age]` in the repo root — back-compat
3. `~/.config/ndb-cli/credentials.json[.age]` — opt-in, lives outside the repo so it can never be committed by accident

Or pass an explicit path with `--credentials <path>`.

### Merging new credentials into your existing file

Once you already have a (typically encrypted) credentials file, don't overwrite it with a freshly
collected one — that would throw away your `category` labels, custom `url`/`username` overrides and
the `keycloak` block, none of which the server-side script knows about. Merge instead:

```bash
npm run cli -- credentials merge ~/Downloads/credentials.json
```

The collection script only reports `name` and `password`, so the merge asks for the optional fields
of each **newly added** org (existing orgs are never re-asked):

| Question   | Default           | Notes                                                                  |
| ---------- | ----------------- | ---------------------------------------------------------------------- |
| `category` | none              | The values already in use are shown as a hint                          |
| `username` | `admin`           | CouchDB admin user — override with `--new-username` or `$NEW_USERNAME` |
| `url`      | `<name>.<DOMAIN>` | Required if `DOMAIN` is unset — see below                              |

Merge rules:

- Orgs are matched by `name`, ignoring a leading `c-` (the collection script strips the instance
  prefix, so local `c-myorg` still matches an incoming `myorg`), then by `url`. Matched orgs keep the
  spelling and all extra fields already in your file — only the values the source file actually
  provides (in practice: the password) are overwritten.
- Orgs only in the source file are appended.
- Orgs only in your file are **kept** and listed as `not in source`; pass `--prune` to drop them.
- `keycloak` and any other top-level keys are preserved.

The file you copied off the server is a plaintext list of production admin passwords, so it is
**shredded once the merge has been written** — that is the `shred -u` step you would otherwise have
to remember. It is only ever removed after a confirmed, successful write: `--dry-run`, declining the
confirmation, a failed re-encryption, or an "already up to date" run all leave it alone. Pass
`--keep-source` to keep it regardless.

If no credentials file exists yet, this same command creates one from the source file.

## Protecting credentials (recommended)

`credentials.json` holds **production CouchDB admin passwords in plaintext**. Git-ignoring it
only keeps it out of commits — the file still sits unencrypted on disk. Encrypt it at rest with a
passphrase (the [age](https://github.com/FiloSottile/age) format) so the secrets never live on disk
in the clear.

The CLI encrypts and decrypts `.age` files itself — no external tool needed. Bootstrap the encrypted
file from your plaintext one, then let the command shred the plaintext once it's written:

```bash
npm run cli -- credentials merge cli/credentials.json
```

Pointed at your own plaintext `credentials.json` with no encrypted file yet, `merge` recognises
there is nothing to merge into and encrypts it in place instead. (Naming the target explicitly with
`--credentials cli/credentials.json.age` works the same way.) Confirm the write it proposes (this is
also the prompt that names shredding your plaintext file), then enter a new passphrase twice —
`credentials.json.age` doesn't exist yet, so there's nothing to reuse. That's it. The CLI **prefers
`credentials.json.age` over the plaintext file**, prompts you for the passphrase, and decrypts it
**into memory only** — no plaintext is ever written back to disk.

```console
$ npm run cli -- check
Enter passphrase: ******
...
```

To add newly collected credentials later, use `credentials merge` (without `--credentials`, so it
finds the existing `.age` file). It never writes the decrypted contents to disk, so there is no
plaintext to shred afterwards, and by default it **reuses the passphrase** it already asked for when
reading the file — you're only asked once per run, even though the target is both read and rewritten.
Pass `--new-passphrase` to rotate it instead.

Both `credentials.json` and `credentials.json.age` are git-ignored (in `cli/` and the repo root).
The `.age` file is safe to share out-of-band (the passphrase is the only thing that decrypts it),
but is kept out of git by default — keep prod secrets out of the repo entirely. For extra safety
you can keep it fully outside the checkout at `~/.config/ndb-cli/credentials.json.age`.

> Non-interactive use (CI/cron) isn't supported: passphrase entry is interactive-only. Decrypt
> manually and use the plaintext temporarily in those contexts.
