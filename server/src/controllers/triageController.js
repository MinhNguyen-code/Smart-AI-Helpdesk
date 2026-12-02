import { askGroundedCopilot } from '../services/copilotService.js';
import { simulateTicketTriage } from '../services/triageSimulatorService.js';
import { validateCopilotAskInput } from '../validators/copilotValidator.js';
import { validateTriageSimulationInput } from '../validators/triageValidator.js';

export async function handleSimulateTicketTriage(req, res) {
  const input = validateTriageSimulationInput(req.body);
  const result = await simulateTicketTriage(req.user, input);
  res.json(result);
}

export async function handleAskCopilot(req, res) {
  const input = validateCopilotAskInput(req.body);
  const result = await askGroundedCopilot(req.user, input);
  res.json(result);
}
