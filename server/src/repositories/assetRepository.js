import {db} from '../db/index.js';
import {activeUnitIds} from './incidentRepository.js';

export function visibleAssets(user,database=db){
  const query=database('assets as a');
  return query.where(scope=>{
    scope.where(personal=>personal.where('a.ownership','PERSONAL').where('a.personal_owner_id',user.id));
    scope.orWhere(org=>{
      org.where('a.ownership','ORGANIZATION');
      if(user.role==='ADMIN')return;
      org.where(allowed=>{
        allowed.where('a.assignee_id',user.id);
        if(user.role==='IT_AGENT')allowed.orWhereIn('a.support_unit_id',activeUnitIds(user,database));
      });
    });
  });
}
