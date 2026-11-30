/**
 * Standardized application/HTTP error with statusCode and optional machine-readable code.
 */
export class AppError extends Error {
  constructor(statusCode, message, code = undefined) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    if (code !== undefined) {
      this.code = code;
    }
  }
}

/**
 * Throws an AppError with the given HTTP statusCode and message (compatible with legacy fail()).
 */
export function fail(statusCode, message, code = undefined) {
  throw new AppError(statusCode, message, code);
}

/**
 * Creates a routing-specific error with statusCode, code, and message.
 */
export function routingError(statusCode, code, message) {
  return new AppError(statusCode, message, code);
}
