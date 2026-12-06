import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { requireActiveUser, requireActiveAdmin, requireAuth } from '../middleware/authMiddleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { fail } from '../errors/AppError.js';
import { positiveId, validateOpenConversation, validateConversationMessage, validateMessageCursor } from '../validators/conversationValidator.js';
import { listConversations, openConversation, conversationDetail, getConversationMessages, sendConversationMessage, readConversation,
  colleagueDirectory, manageTeamChannel, channelManagementList, createTeamChannel } from '../services/conversationService.js';
const router=Router();
router.use('/chat',requireAuth,requireActiveUser);
const sendLimiter=rateLimit({windowMs:60000,max:20,keyGenerator:req=>String(req.user.id),standardHeaders:true,legacyHeaders:false,
  message:{error:{code:'CHAT_SEND_LIMIT',message:'Bạn đang gửi quá nhanh. Vui lòng chờ một phút.'}}});
router.get('/chat/conversations',asyncHandler(async(req,res)=>res.json(await listConversations(req.user))));
router.post('/chat/conversations',sendLimiter,asyncHandler(async(req,res)=>res.status(201).json(await openConversation(req.user,validateOpenConversation(req.body)))));
router.get('/chat/colleagues',asyncHandler(async(req,res)=>res.json(await colleagueDirectory(req.user))));
router.get('/chat/management/channels',requireActiveAdmin,asyncHandler(async(req,res)=>res.json(await channelManagementList(req.user))));
router.post('/chat/management/channels',requireActiveAdmin,asyncHandler(async(req,res)=>{
  if(Object.keys(req.body).some(key=>key!=='unit_id'))fail(400,'Invalid channel field');
  res.status(201).json(await createTeamChannel(req.user,positiveId(req.body.unit_id)));
}));
router.patch('/chat/management/channels/:id',requireActiveAdmin,asyncHandler(async(req,res)=>{
  if(typeof req.body.is_archived!=='boolean'||Object.keys(req.body).some(key=>key!=='is_archived'))fail(400,'Invalid archive action');
  res.json(await manageTeamChannel(req.user,positiveId(req.params.id),req.body.is_archived));
}));
router.get('/chat/conversations/:id',asyncHandler(async(req,res)=>res.json(await conversationDetail(req.user,positiveId(req.params.id)))));
router.get('/chat/conversations/:id/messages',asyncHandler(async(req,res)=>res.json(await getConversationMessages(req.user,positiveId(req.params.id),validateMessageCursor(req.query)))));
router.post('/chat/conversations/:id/messages',sendLimiter,asyncHandler(async(req,res)=>res.status(201).json(await sendConversationMessage(req.user,positiveId(req.params.id),validateConversationMessage(req.body)))));
router.post('/chat/conversations/:id/read',asyncHandler(async(req,res)=>{
  if(Object.keys(req.body).some(key=>key!=='last_message_id'))fail(400,'Invalid read cursor');
  res.json(await readConversation(req.user,positiveId(req.params.id),positiveId(req.body.last_message_id)));
}));
// Legacy payloads are retained in MySQL for a separately reviewed migration; never expose the old global feed.
router.all(['/chat/messages','/chat/participants','/chat/read'],(req,res)=>res.status(410).json({error:{code:'SCOPED_CONVERSATIONS_REQUIRED',message:'Hãy sử dụng hội thoại theo ticket hoặc đội hỗ trợ.'}}));
export default router;
