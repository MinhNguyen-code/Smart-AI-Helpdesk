import { simulateTicketTriage } from '../services/triageSimulatorService.js';
import { validateTriageSimulationInput } from '../validators/triageValidator.js';

export async function handleSimulateTicketTriage(req, res) {
  const input = validateTriageSimulationInput(req.body);
  const result = await simulateTicketTriage(req.user, input);
  res.json(result);
}
