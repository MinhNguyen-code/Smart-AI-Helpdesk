import {Router} from 'express';
import {requireAuth,requireActiveUser,requireRole} from '../middleware/authMiddleware.js';
import {asyncHandler} from '../utils/asyncHandler.js';
import {serviceId} from '../validators/serviceStatusValidator.js';
import * as v from '../validators/incidentValidator.js';
import * as service from '../services/incidentService.js';

const router=Router(),staff=[requireAuth,requireActiveUser,requireRole('ADMIN','IT_AGENT')];
router.use('/incidents',...staff);
router.get('/incidents',asyncHandler(async(req,res)=>res.json(await service.listIncidents(req.user,req.query))));
router.post('/incidents',asyncHandler(async(req,res)=>res.status(201).json(await service.saveIncident(req.user,null,v.incidentContent(req.body)))));
router.get('/incidents/:id',asyncHandler(async(req,res)=>res.json(await service.readIncident(req.user,v.recordId(req.params.id)))));
router.put('/incidents/:id',asyncHandler(async(req,res)=>res.json(await service.saveIncident(req.user,v.recordId(req.params.id),v.incidentContent(req.body)))));
router.get('/incidents/:id/history',asyncHandler(async(req,res)=>res.json(await service.incidentHistory(req.user,v.recordId(req.params.id),req.query.before_id?serviceId(req.query.before_id):null))));
router.get('/incidents/:id/candidates',asyncHandler(async(req,res)=>res.json(await service.incidentCandidates(req.user,v.recordId(req.params.id),req.query))));
router.put('/incidents/:id/tickets',asyncHandler(async(req,res)=>res.json(await service.linkIncidentTicket(req.user,v.recordId(req.params.id),v.incidentLink(req.body)))));
router.post('/incidents/:id/public-updates',asyncHandler(async(req,res)=>res.status(201).json(await service.publishIncidentUpdate(req.user,v.recordId(req.params.id),v.publicIncidentUpdate(req.body)))));
router.get('/tickets/:id/incidents',...staff,asyncHandler(async(req,res)=>res.json(await service.incidentsForTicket(req.user,serviceId(req.params.id)))));
export default router;
