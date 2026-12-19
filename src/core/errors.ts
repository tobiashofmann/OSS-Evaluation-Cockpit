// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
/**
 * Thrown by rules and providers when a rule cannot be determined (e.g. HTTP 401, 403, 429, 5xx,
 * missing or wrongly typed fields). The engine reports `result: false` plus `error`.
 */
export class NotDeterminableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NotDeterminableError';
  }
}

/**
 * Error carrying an HTTP status, raised by providers for failed requests.
 */
export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message?: string,
  ) {
    super(message ?? `HTTP ${status}`);
    this.name = 'HttpError';
  }
}

/**
 * A request got no complete answer within the time limit. It counts as a gateway timeout (504), so it is handled like
 * any server error: never as "requirement not met".
 */
export class RequestTimeoutError extends HttpError {
  constructor(message: string) {
    super(504, message);
    this.name = 'RequestTimeoutError';
  }
}

/**
 * Maps an HTTP error to a rule outcome: 404 means "requirement not met" (`false`),
 * everything else is not determinable and re-thrown as {@link NotDeterminableError}.
 * @param fn request returning the rule outcome
 * @returns the outcome, or `false` on HTTP 404
 */
export async function falseOn404(fn: () => Promise<boolean>): Promise<boolean> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof HttpError) {
      if (e.status === 404) return false;
      throw new NotDeterminableError(e.message);
    }
    throw e;
  }
}

/**
 * Asserts that a value is a finite number, so comparisons like `undefined < n` never yield a result.
 * @param value value from an API response
 * @param field field name used in the error message
 * @returns the value as number
 * @throws NotDeterminableError if the value is not a number
 */
export function requireNumber(value: unknown, field: string): number {
  if (typeof value !== 'number' || Number.isNaN(value)) {
    throw new NotDeterminableError(`Field "${field}" is missing or not a number`);
  }
  return value;
}

/**
 * A result file exists but cannot be used. It is never treated as missing, because the next write would replace it and
 * the history it holds would be gone.
 */
export class DataError extends Error {
  constructor(
    readonly path: string,
    reason: string,
  ) {
    super(`Damaged result file ${path}: ${reason}. Repair or restore it (for example from Git), then try again.`);
    this.name = 'DataError';
  }
}

/** Thrown when a config file does not match its schema or fails a semantic check. */
export class ConfigError extends Error {
  constructor(public readonly problems: string[]) {
    super(`Invalid configuration:\n- ${problems.join('\n- ')}`);
    this.name = 'ConfigError';
  }
}
