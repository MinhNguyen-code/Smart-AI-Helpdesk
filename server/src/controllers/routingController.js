import { routingEnabled } from '../policies/routingPolicy.js';
import {
  assertAdminRole,
  assertRoutingEnabled,
  getAgentRoutingStatus,
  getRoutingSettingsSnapshot,
  getRoutingUnitsForStaff,
  manualRouteTicket,
  resolveRoutingActor,
  saveRoutingSettingsConfiguration,
  updateAgentAvailability,
} from '../services/routingService.js';
import {
  validateAvailabilityInput,
  validateManualTicketRouteInput,
  validateRoutingSettingsInput,
} from '../validators/routingValidator.js';

export async function handleGetRoutingCapabilities(req, res) {
  await resolveRoutingActor(req.session.user.id);
  res.json({ enabled: routingEnabled() });
}

export async function handleGetRoutingUnits(req, res) {
  const user = await resolveRoutingActor(req.session.user.id);
  res.json(await getRoutingUnitsForStaff(user));
}

export async function handleGetRoutingSettings(req, res) {
  const user = await resolveRoutingActor(req.session.user.id);
  res.json(await getRoutingSettingsSnapshot(user));
}

export async function handleSaveRoutingSettings(req, res) {
  const user = await resolveRoutingActor(req.session.user.id);
  assertAdminRole(user);
  assertRoutingEnabled();
  validateRoutingSettingsInput(req.body);
  res.json(await saveRoutingSettingsConfiguration(user, req.body));
}

export async function handleGetRoutingMe(req, res) {
  const user = await resolveRoutingActor(req.session.user.id);
  res.json(await getAgentRoutingStatus(user));
}

export async function handleUpdateRoutingAvailability(req, res) {
  const user = await resolveRoutingActor(req.session.user.id);
  assertRoutingEnabled();
  validateAvailabilityInput(user, req.body);
  res.json(await updateAgentAvailability(user, req.body));
}

export async function handleManualTicketRoute(req, res) {
  const user = await resolveRoutingActor(req.session.user.id);
  assertAdminRole(user);
  assertRoutingEnabled();
  const payload = validateManualTicketRouteInput(req.params.id, req.body);
  res.json(await manualRouteTicket(user, payload));
}
