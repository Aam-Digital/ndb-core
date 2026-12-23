import { Delta, patch } from "jsondiffpatch";
import { isEqual, mapValues } from "lodash-es";
import {
  BASELINE_NOTE,
  CHANGE_OPERATIONS,
  ChangeEvent,
  ChangeOperation,
  FieldChange,
  FileAction,
} from "./change-history.types";

/**
 * The raw audit document as written by the replication-backend (issue #4026)
 * into the `<db>-audit` database.
 */
export interface RawAuditDoc {
  _id: string;
  entityId: string;
  database?: string;
  operation: ChangeOperation;
  rev?: string;
  parentRev?: string;
  timestamp: string;
  user?: { id?: string; name?: string; roles?: string[] };
  /**
   * For `update`: a jsondiffpatch delta. For `baseline`: the full previous
   * document. For `create`: a whole-value add (`[doc]`). For `delete`: a
   * structural delta (no displayable field pairs).
   */
  diff?: unknown;
}

/**
 * The part of an audit record that says which fields a single write touched.
 * Narrower than {@link RawAuditDoc} so that an already-loaded AuditRecord can
 * be passed just as well as a raw document.
 */
export type AuditDelta = Pick<RawAuditDoc, "operation" | "diff">;

/**
 * The kind of file change an audit record describes, `undefined` if it is a
 * change of the record itself.
 *
 * Both are in the same audit database, told apart by the `database` the change
 * was made to. A file change has a single field in its delta.
 */
export function fileActionOf(
  doc: Pick<RawAuditDoc, "database" | "diff">,
): FileAction | undefined {
  if (!doc.database?.endsWith("-attachments") || !doc.diff) {
    return undefined;
  }
  const [delta] = Object.values(doc.diff);
  if (!Array.isArray(delta)) {
    return "fileReplaced";
  }
  // jsondiffpatch: `[added]` or `[removed, 0, 0]`
  return delta.length === 1 ? "fileUploaded" : "fileRemoved";
}

/** Doc fields that are internal/metadata and never shown as user-facing field changes. */
const HIDDEN_FIELDS = new Set([
  "_id",
  "_rev",
  "_revisions",
  "created",
  "updated",
]);

function isHidden(field: string): boolean {
  return field.startsWith("_") || HIDDEN_FIELDS.has(field);
}

/**
 * The names of the fields one audit record changed, read directly from its raw
 * `diff`, without replaying the entity's full document state.
 *
 * This is what the system-wide change log needs: a top-level jsondiffpatch
 * delta is already keyed by field name, so the *names* (unlike the before/after
 * *values*, see {@link buildChangeEvents}) need no prior state. That makes a row
 * renderable from its own audit doc alone, so the log can page over records of
 * many different entities without loading a history per entity.
 *
 * A `delete` returns no fields on purpose: a deletion replicates as a tombstone
 * stripped of its content, so the delta would list every field of the record as
 * removed rather than the one thing that happened.
 */
export function changedFieldsOf(doc: AuditDelta): string[] {
  if (doc.operation === "delete") {
    return [];
  }

  const changed =
    doc.operation === "create" || doc.operation === "baseline"
      ? snapshotOf(doc)
      : doc.diff;

  if (!changed || typeof changed !== "object") {
    return [];
  }
  return Object.keys(changed).filter((field) => !isHidden(field));
}

/**
 * Build the displayable change history for one entity from its raw audit docs.
 *
 * A jsondiffpatch update-delta only encodes *what changed* (e.g. items added to
 * an array by index), not the full prior value — so per-field before/after
 * cannot be read from a single delta. Instead the full document state is
 * replayed: starting from the `create`/`baseline` snapshot and applying each
 * update delta in chronological order, the before/after of every field
 * (including multi-value arrays) is the difference between consecutive full
 * states.
 *
 * @returns events newest-first
 */
export function buildChangeEvents(rawDocs: RawAuditDoc[]): ChangeEvent[] {
  const ordered = [...(rawDocs ?? [])].sort(byChronology);
  let state: Record<string, unknown> = {};
  const events: ChangeEvent[] = [];

  for (const doc of ordered) {
    // an operation the backend adds later renders as a plain update rather
    // than an unlabelled badge
    const operation: ChangeOperation = CHANGE_OPERATIONS.includes(doc.operation)
      ? doc.operation
      : "update";
    const base = {
      id: doc._id,
      at: new Date(doc.timestamp),
      by: doc.user?.name ?? doc.user?.id ?? "",
      operation,
    };

    const fileAction = fileActionOf(doc);
    if (fileAction) {
      // the delta describes the file, not the field's value (its name), so it
      // must not be applied to the replayed state of the record
      events.push({ ...base, fileAction, changes: fileChanges(doc.diff) });
      continue;
    }

    if (doc.operation === "baseline" || doc.operation === "create") {
      const snapshot = snapshotOf(doc);
      state = { ...snapshot };
      events.push({
        ...base,
        changes: additions(snapshot),
        note: operation === "baseline" ? BASELINE_NOTE : undefined,
      });
    } else if (doc.operation === "delete") {
      events.push({ ...base, changes: [] });
    } else {
      const next = applyDelta(state, doc.diff);
      events.push({ ...base, changes: fieldChanges(state, next) });
      state = next;
    }
  }

  return events.reverse();
}

/**
 * chronological: by server timestamp, then the baseline before the change it
 * was written with, then by revision generation
 */
function byChronology(a: RawAuditDoc, b: RawAuditDoc): number {
  return (
    new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime() ||
    // the revisions of a record and of its files are not comparable
    Number(b.operation === "baseline") - Number(a.operation === "baseline") ||
    revGeneration(a.rev) - revGeneration(b.rev)
  );
}

function revGeneration(rev?: string): number {
  return rev ? parseInt(rev.split("-")[0], 10) || 0 : 0;
}

/** the full document snapshot carried by a baseline (raw doc) or create (`[doc]`) record */
function snapshotOf(doc: AuditDelta): Record<string, unknown> {
  const full =
    doc.operation === "create" && Array.isArray(doc.diff)
      ? doc.diff[0]
      : doc.diff;
  return full && typeof full === "object"
    ? (full as Record<string, unknown>)
    : {};
}

/** apply a jsondiffpatch delta to a deep clone of the current state */
function applyDelta(
  state: Record<string, unknown>,
  delta: unknown,
): Record<string, unknown> {
  if (!delta) {
    return state;
  }
  try {
    return patch(structuredClone(state), delta as Delta) as Record<
      string,
      unknown
    >;
  } catch {
    // a delta that doesn't cleanly apply (e.g. a missing-ancestor branch) must
    // not break the whole history — keep the prior state for this step
    return state;
  }
}

/** the details of each changed file before and after, as far as recorded */
function fileChanges(diff: unknown): FieldChange[] {
  return Object.entries(diff).map(([field, delta]) => {
    if (Array.isArray(delta)) {
      return delta.length === 1
        ? { field, from: undefined, to: delta[0] }
        : { field, from: delta[0], to: undefined };
    }
    return {
      field,
      from: mapValues(delta, ([before]) => before),
      to: mapValues(delta, ([, after]) => after),
    };
  });
}

/** every (non-hidden) field of a snapshot rendered as an addition */
function additions(snapshot: Record<string, unknown>): FieldChange[] {
  return Object.keys(snapshot)
    .filter((field) => !isHidden(field))
    .map((field) => ({ field, from: undefined, to: snapshot[field] }));
}

/** the (non-hidden) fields whose full value differs between two states */
function fieldChanges(
  prev: Record<string, unknown>,
  next: Record<string, unknown>,
): FieldChange[] {
  const fields = new Set([...Object.keys(prev), ...Object.keys(next)]);
  const changes: FieldChange[] = [];
  for (const field of fields) {
    if (isHidden(field)) {
      continue;
    }
    if (!isEqual(prev[field], next[field])) {
      changes.push({ field, from: prev[field], to: next[field] });
    }
  }
  return changes;
}
