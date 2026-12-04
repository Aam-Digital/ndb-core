import {
  causeChain,
  classifyError,
  ErrorClassification,
} from "./error-classification";
import { LoggedError, NamedError } from "./reported-errors";
import {
  CONNECTIVITY_ERROR_STATUS,
  errorText,
  isFailedFetch,
} from "#src/app/utils/backend-response";
import { classifyPouchDbError } from "../database/pouchdb/pouchdb-errors";

/**
 * The classification of an error that remote monitoring reports: by its type
 * (see {@link classifyError}), else as one of the few foreign errors that reach
 * it without passing a boundary that would have converted them
 * (see {@link classifyUncaughtError}).
 */
export function classifyReportedError(
  error: unknown,
): ErrorClassification | undefined {
  return classifyError(error) ?? classifyUncaughtError(error);
}

const EXPECTED_FAILURES = new Set<ErrorClassification>([
  "connectivity",
  "session-expired",
  "not-permitted",
  "write-conflict",
]);

/**
 * A failure of the user's environment rather than a bug: offline, expired session,
 * missing permission, edit conflict. Judged by the first error along the `cause`
 * chain that is classified (see {@link classifyReportedError}) or named by us: a
 * named error (e.g. `AppBootstrapError`) says what could not be done, and stays reported.
 * A `SyncFailedError` only wraps the failed sync, so its `cause` decides
 * (matched by name: importing the class would be a circular import).
 */
export function isExpectedFailure(error: unknown): boolean {
  for (const link of causeChain(error)) {
    const classification = classifyReportedError(link);
    if (classification) {
      return EXPECTED_FAILURES.has(classification);
    }
    if (link instanceof NamedError && link.name !== "SyncFailedError") {
      return false;
    }
  }
  return false;
}

/**
 * Wordings of a lazily loaded application chunk that could not be fetched: the
 * device is offline (or the connection broke off while loading it).
 */
const CHUNK_LOAD_FAILURE_PATTERNS = [
  // Chrome/Edge: "Failed to fetch dynamically imported module: <url>"
  // Firefox: "error loading dynamically imported module: <url>"
  "dynamically imported module",
  "Importing a module script failed", // Safari
];

/**
 * Wordings of a chunk the server answered with the HTML page instead of code: a new
 * deployment replaced the chunk the running app (e.g. an old tab) asks for. Not a
 * connectivity failure, so only grouped together with the others at startup.
 */
const STALE_CHUNK_PATTERNS = [
  // Safari: "'text/html' is not a valid JavaScript MIME type."
  "is not a valid JavaScript MIME type",
  // Chrome: "Failed to load module script: Expected a JavaScript-or-Wasm module
  // script but the server responded with a MIME type of "text/html". ..."
  "Failed to load module script",
  // Firefox: "Loading module from “<url>” was blocked because of a disallowed MIME type (“text/html”)."
  "disallowed MIME type",
];
// (`ChunkLoadError` / "Loading chunk … failed" are webpack's, which we do not use.)

function matchesAny(error: unknown, patterns: string[]): boolean {
  const text = errorText(error);
  return patterns.some((pattern) => text.includes(pattern));
}

/**
 * Whether the error says that a part of the application code could not be loaded,
 * because the device is offline or because a new deployment replaced it.
 */
export function isAppCodeLoadFailure(error: unknown): boolean {
  return (
    matchesAny(error, CHUNK_LOAD_FAILURE_PATTERNS) ||
    matchesAny(error, STALE_CHUNK_PATTERNS)
  );
}

/**
 * ONLY for foreign error objects that reach us uncaught (Angular's `ErrorHandler`,
 * the window's error events) or are logged as they are, without a boundary
 * converting them into a typed error: everything else is judged by its type alone.
 * - a failed chunk load, a `fetch` that failed outside a boundary, or a failed
 *   request of another service (status 0, 502-504, e.g. of an `HttpErrorResponse`);
 * - a raw error of PouchDB or IndexedDB that no `DatabaseException` wraps, e.g.
 *   raised in PouchDB's callbacks (see `classifyPouchDbError` of the database module).
 *
 * Never for our own errors, and never for a string: a logged message is not
 * classified by its wording (e.g. "Failed to fetch roles" is no failed `fetch`).
 */
function classifyUncaughtError(
  error: unknown,
): ErrorClassification | undefined {
  if (
    !error ||
    typeof error !== "object" ||
    error instanceof LoggedError ||
    error instanceof NamedError
  ) {
    return undefined;
  }
  if (
    CONNECTIVITY_ERROR_STATUS.has((error as { status?: number }).status) ||
    isFailedFetch(error) ||
    matchesAny(error, CHUNK_LOAD_FAILURE_PATTERNS)
  ) {
    return "connectivity";
  }
  return classifyPouchDbError(error);
}
