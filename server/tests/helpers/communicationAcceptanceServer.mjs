// Local browser acceptance harness. Never included in a production release.
import path from 'node:path';
import {randomUUID,randomBytes,timingSafeEqual} from 'node:crypto';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import express from 'express';
import session from 'express-session';
import {db} from '../../src/db/index.js';
import config from '../../src/config/index.js';
import app from '../../src/app.js';
import {DatabaseSessionStore} from '../../src/db/sessionStore.js';
if(process.env.RUN_COMMUNICATION_BROWSER_E2E!=='1'||config.nodeEnv!=='test'||config.db.name!=='smart_it_helpdesk_new_test'||config.db.port!==13307||config.db.user!=='sih_new_test')throw new Error('Isolated browser acceptance guard rejected target');
const [[identity]]=await db.raw('SELECT @@datadir AS dir,@@port AS port,DATABASE() AS db');
if(identity.port!==13307||identity.db!==config.db.name||path.resolve(identity.dir).toLowerCase()!==path.resolve(process.env.ISOLATED_IMPROVEMENT_DATADIR).toLowerCase()||!path.resolve(identity.dir).toLowerCase().startsWith(path.resolve('work/production-improvements/mysql-').toLowerCase()))throw new Error('Isolated instance identity mismatch');
if(!await db.schema.hasTable('conversations'))throw new Error('Apply reviewed migrations to the isolated test instance first');
const folder=path.resolve('work/production-improvements');await mkdir(folder,{recursive:true});
let previous;try{previous=JSON.parse(await readFile(path.join(folder,'browser-acceptance.json'),'utf8'));}catch{}
const tag=randomUUID().slice(0,8),actors={};let unit=previous?.unit;
for(const [role,name] of [['ADMIN','Quản trị viên kiểm thử'],['IT_AGENT','Kỹ thuật viên Lan'],['END_USER','Minh An']]){
 const existing=previous?.actors?.[role]?await db('users').where({id:previous.actors[role],role,is_active:true}).first():null;
 if(existing&&/^browser-/.test(existing.email)&&existing.email.endsWith('@example.invalid'))actors[role]=existing.id;
 else{const [id]=await db('users').insert({email:`browser-${role}-${tag}@example.invalid`,full_name:name,role,is_active:true});actors[role]=id;}
}
if(!unit||!await db('support_units').where({id:unit}).where('code','like','BROWSER_%').first()){
 [unit]=await db('support_units').insert({code:`BROWSER_${tag}`,name:'Đội Mạng · kiểm thử',is_active:true});
}
await db('support_unit_memberships').insert({unit_id:unit,user_id:actors.IT_AGENT}).onConflict(['unit_id','user_id']).ignore();
// Own synthetic routing fixture; never replace an existing category's route.
let category=previous?.scenarioCategory?await db('categories').where({id:previous.scenarioCategory}).where('name','like','Mạng · nghiệm thu %').first():null;
if(!category){const [id]=await db('categories').insert({name:`Mạng · nghiệm thu ${tag}`,description:'Isolated browser acceptance fixture',is_active:true});category={id};}
await db('category_unit_routes').insert({category_id:category.id,unit_id:unit,keywords:JSON.stringify([])}).onConflict('category_id').merge({unit_id:unit});
const token=randomBytes(32).toString('hex'),expires=Date.now()+3600000;
const harness=express();
harness.use('/__acceptance',session({store:new DatabaseSessionStore(),name:config.session.name,secret:config.session.secret,resave:false,saveUninitialized:false,cookie:{httpOnly:true,sameSite:'lax',secure:false,maxAge:3600000}}));
harness.get('/__acceptance/:role/:token',(req,res,next)=>{
 const value=Buffer.from(req.params.token||''),expected=Buffer.from(token);
 if(Date.now()>expires||value.length!==expected.length||!timingSafeEqual(value,expected)||!actors[req.params.role])return res.sendStatus(404);
 req.session.regenerate(error=>{if(error)return next(error);req.session.user={id:actors[req.params.role],role:req.params.role};req.session.save(error=>error?next(error):res.redirect('/'));});
});
harness.use((req,res,next)=>req.path.startsWith('/api/')?app(req,res,next):next());
harness.use(express.static(path.resolve('dist'),{index:false}));
harness.get(['/', '/login','/tickets','/tickets/new','/chat','/kanban','/assistant','/guides','/profile','/users','/routing','/rules','/dashboard','/access/pending','/privacy','/terms'],(req,res)=>res.sendFile(path.resolve('dist/index.html')));
const server=await new Promise((resolve,reject)=>{const listener=harness.listen(5001,'127.0.0.1',()=>resolve(listener));listener.once('error',reject);});
await writeFile(path.join(folder,'browser-acceptance.json'),JSON.stringify({port:5001,pid:process.pid,actors,unit,category:category.id,scenarioCategory:category.id,expires,urls:Object.fromEntries(Object.keys(actors).map(role=>[role,`http://127.0.0.1:5001/__acceptance/${role}/${token}`]))}));
console.log('Isolated browser acceptance ready at 127.0.0.1:5001; synthetic role entry URLs saved in ignored work directory.');
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.close(async()=>{await db.destroy();process.exit(0);}));

