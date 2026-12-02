import {
  getChatChannelMessages,
  getChatDirectory,
  sendChatMessage,
} from '../services/chatService.js';
import {
  validateChatChannel,
  validateCreateChatMessageInput,
} from '../validators/chatValidator.js';

export async function handleListChatMessages(req, res) {
  const channel = validateChatChannel(req.query.channel || 'SUPPORT');
  res.json(await getChatChannelMessages(req.user, channel));
}

export async function handleCreateChatMessage(req, res) {
  const input = validateCreateChatMessageInput(req.body);
  const created = await sendChatMessage(req.user, input);
  res.status(201).json(created);
}

export async function handleListChatParticipants(req, res) {
  res.json(await getChatDirectory(req.user));
}
