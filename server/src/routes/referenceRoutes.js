import {Router} from 'express';
import {db} from '../db/index.js';
import {requireAuth,requireActiveUser,requireRole} from '../middleware/authMiddleware.js';
import {asyncHandler} from '../utils/asyncHandler.js';
import {fail} from '../errors/AppError.js';
import {activeUnitIds} from '../repositories/incidentRepository.js';
const router=Router();
// Organizational reference data remains usable when automatic ticket routing is off.
router.get('/it-reference/units',requireAuth,requireActiveUser,requireRole('ADMIN','IT_AGENT'),asyncHandler(async(req,res)=>{
  const q=req.query.q||'';if(Object.keys(req.query).some(key=>key!=='q')||typeof q!=='string'||q.length>120)fail(400,'Từ khóa đội hỗ trợ không hợp lệ.');
  const query=db('support_units').where({is_active:true});if(req.user.role!=='ADMIN')query.whereIn('id',activeUnitIds(req.user,db));if(q.trim())query.where('name','like','%'+q.trim()+'%');
  const rows=await query.select('id','name').orderBy('name').orderBy('id').limit(21);res.json({items:rows.slice(0,20),has_more:rows.length>20});
}));
export default router;
