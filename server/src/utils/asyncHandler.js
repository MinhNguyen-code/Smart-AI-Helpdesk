/**
 * Wraps an async Express middleware or controller handler and forwards rejected promises to next().
 */
export const asyncHandler = action => (req, res, next) =>
  Promise.resolve(action(req, res, next)).catch(next);
