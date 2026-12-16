import { NamedError } from "#src/app/core/logging/reported-errors";

/**
 * Saving an entity from a form failed; the error that rejected it is the `cause`.
 *
 * The message is fixed, so that remote monitoring groups save failures by their
 * root cause; the entity type is reported as extra data. Show the user the
 * translated {@link userMessage} instead (see {@link errorMessageForUser}).
 */
export class EntitySaveError extends NamedError {
  /** Translated message for the user, naming the entity type and the reason. */
  readonly userMessage: string;

  constructor(entityType: string, cause: unknown) {
    super("EntitySaveError", "Could not save the record", {
      cause,
      details: { entityType },
    });
    const reason = (cause as Error)?.message || String(cause);
    this.userMessage = $localize`Could not save ${entityType}\: ${reason}`;
  }
}

/** The message of a failed save to show the user. */
export function errorMessageForUser(err: unknown): string {
  return err instanceof EntitySaveError
    ? err.userMessage
    : ((err as Error)?.message ?? String(err));
}
