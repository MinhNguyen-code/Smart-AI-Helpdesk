import test from 'node:test';
import assert from 'node:assert/strict';
import {knowledgeAction,knowledgeCategory,knowledgeContent,knowledgeFeedback,knowledgeId,knowledgeList} from '../../src/validators/knowledgeValidator.js';
test('knowledge input rejects impersonation, oversized content, unknown statuses and identifiers',()=>{
 const valid={title:'Hướng dẫn Wi-Fi',summary:'',body:'Các bước kiểm tra an toàn được IT xác minh.',category_id:1,audience:'ALL'};
 for(const extra of [{created_by:1},{status:'PUBLISHED'},{published_revision:5},{body:'x'.repeat(20001)},{category_id:'1 OR 1=1'},{audience:'ADMIN'}])assert.throws(()=>knowledgeContent({...valid,...extra}));
 for(const id of [0,-1,'1x',1.5,'9999999999999999'])assert.throws(()=>knowledgeId(id));
 assert.throws(()=>knowledgeList({search:'x'.repeat(101)}));assert.throws(()=>knowledgeList({role:'ADMIN'}));
});
test('knowledge content redacts credential-like text and publish requires explicit confirmation',()=>{
 const data=knowledgeContent({title:'Hướng dẫn tài khoản',body:'Kiểm tra theo quy trình; password=Secret123 không được chia sẻ.',category_id:1});
 assert.ok(!data.body.includes('Secret123'));assert.throws(()=>knowledgeAction({action:'publish',version:1}));
 assert.equal(knowledgeAction({action:'publish',version:1,confirmed:true}).action,'publish');
 assert.throws(()=>knowledgeAction({action:'request_changes',version:1,note:'x'}));
});
test('knowledge feedback is explicit boolean data and category writes are versioned',()=>{
 assert.deepEqual(knowledgeFeedback({revision:1,helpful:false}),{revision:1,helpful:false});
 for(const bad of [{revision:1},{revision:1,helpful:1},{revision:1,helpful:true,user_id:9}])assert.throws(()=>knowledgeFeedback(bad));
 assert.throws(()=>knowledgeCategory({name:'Mạng',description:'',is_active:false,version:0},true));
 assert.equal(knowledgeCategory({name:'Mạng',description:'',is_active:false,version:1},true).is_active,false);
});
