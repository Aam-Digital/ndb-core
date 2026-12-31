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

/**
 * The message for the user of a failed request to a module of the aam-services backend.
 */
export function errorMessageOf(err: unknown): string {
  const response = failedHttpResponse(err);
  if (response?.status === 0) {
    return $localize`Could not connect to the server. Please check your network connection and try again.`;
  }
  const backendMessage = response?.error?.errorMessage;
  return backendMessage
    ? $localize`Something went wrong: ${backendMessage}`
    : $localize`Something went wrong. Please try again later or contact support.`;
}
