import { IMPACT_LEVELS } from '../constants/domainConstants.js';
import { fail } from '../errors/AppError.js';

export function validateTriageSimulationInput(body = {}) {
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  const impact = body.impact ?? 'individual';
  const categoryId = body.category_id === undefined ? null : body.category_id;

  if (
    !title ||
    title.length > 255 ||
    description.length > 20000 ||
    !IMPACT_LEVELS.includes(impact) ||
    (categoryId !== null && (!Number.isSafeInteger(categoryId) || categoryId < 1))
  ) {
    fail(400, 'Invalid triage simulation input', 'INVALID_INPUT');
  }

  return {
    title,
    description,
    impact,
    category_id: categoryId,
  };
}
