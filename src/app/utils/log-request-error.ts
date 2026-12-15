import { Logging } from "#src/app/core/logging/logging.service";
import { failedHttpResponse } from "#src/app/utils/failed-http-response";

/**
 * Log a failed request to a module of the aam-services backend.
 * Expected failures (4xx, e.g. a duplicate client id, or no connection) are only logged as debug,
 * so that they are not reported to the error monitoring; server errors (5xx) are logged as warning.
 */
export function logRequestError(message: string, err: unknown) {
  const status = failedHttpResponse(err)?.status;
  if (status === 0 || (status >= 400 && status < 500)) {
    Logging.debug(message, err);
  } else {
    Logging.warn(message, err);
  }
}
