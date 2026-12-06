import {
  getChatChannelMessages,
  getChatDirectory,
  sendChatMessage,
  getChatConversations,
  markChatRead,
} from '../services/chatService.js';
import {
  validateChatChannel,
  validateCreateChatMessageInput,
  validateChatQuery,
  validateReadPosition,
} from '../validators/chatValidator.js';

export async function handleListChatMessages(req, res) {
  const { channel, peerId, beforeId } = validateChatQuery(req.query);
  res.json(await getChatChannelMessages(req.user, channel, undefined, peerId, beforeId));
}

export async function handleCreateChatMessage(req, res) {
  const input = validateCreateChatMessageInput(req.body);
  const created = await sendChatMessage(req.user, input);
  res.status(201).json(created);
}

export async function handleListChatParticipants(req, res) {
  res.json(await getChatDirectory(req.user));
}
export async function handleChatConversations(req, res) { res.json(await getChatConversations(req.user)); }
export async function handleMarkChatRead(req, res) { res.json(await markChatRead(req.user, validateReadPosition(req.body))); }
