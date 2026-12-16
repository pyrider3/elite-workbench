import test from 'node:test';import assert from 'node:assert/strict';import {mkdtemp,rm} from 'node:fs/promises';import os from 'node:os';import path from 'node:path';
process.env.INITIAL_PASSWORD_SUPERADMIN='test-superadmin-only';
process.env.INITIAL_PASSWORD_VIEWER='test-viewer-only';
process.env.INITIAL_PASSWORD_OFFICE='test-office-only';
process.env.INITIAL_PASSWORD_MEDIA='test-media-only';
process.env.INITIAL_PASSWORD_PROJECT='test-project-only';
process.env.INITIAL_PASSWORD_PRACTICE='test-practice-only';
import {createApp} from '../server.mjs';import {store} from '../lib/core.js';import {validateForm} from '../lib/recruitment.js';
async function fixture(fn){
 const dir=await mkdtemp(path.join(os.tmpdir(),'elite-campaign-')),app=await createApp({dataDir:dir,sync:false});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+app.server.address().port;
 async function call(route,body,cookie){const response=await fetch(base+'/api'+route,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(cookie?{cookie}:{})},body:body?JSON.stringify(body):undefined});return {status:response.status,body:await response.json()}}
 try{const login=await fetch(base+'/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:'test-superadmin-only'})});await fn({call,cookie:login.headers.get('set-cookie').split(';')[0],s:store(app.storage.DB)})}finally{await app.close();await rm(dir,{recursive:true,force:true})}
}
const fields=[{id:'name',label:'姓名',type:'text',required:true}];
const campaign=(extra={})=>({title:'迎新志愿者',description:'说明',fields,enabled:true,...extra});
const submit=(call,slot,versionId,name='甲')=>call('/forms/submit',{slot,versionId,submissionId:crypto.randomUUID(),answers:{name}});

test('名额按入口累计所有版本，修改并重新发布不会清零',()=>fixture(async({call,cookie})=>{
 const made=(await call('/admin/recruit/campaign',campaign({maxResponses:2}),cookie)).body,{slot,slug}=made;assert.equal(made.published,true);
 const v1=(await call('/forms/'+slug)).body;assert.equal(v1.remaining,2);
 assert.equal((await submit(call,slot,v1.form.id,'甲')).status,200);assert.equal((await submit(call,slot,v1.form.id,'乙')).status,200);
 const edited=(await call('/admin/recruit/campaign',campaign({slot,title:'迎新志愿者（改）',maxResponses:2}),cookie)).body;assert.equal(edited.published,true);assert.notEqual(edited.versionId,v1.form.id);
 const after=(await call('/forms/'+slug)).body;assert.equal(after.state,'full');
 assert.equal((await submit(call,slot,edited.versionId,'丙')).status,409);
 assert.equal((await call('/admin/recruit/campaign',campaign({slot,title:'迎新志愿者（改）',maxResponses:3}),cookie)).status,200);
 const reopened=(await call('/forms/'+slug)).body;assert.equal(reopened.state,'open');assert.equal(reopened.remaining,1);
}));

test('内容没变就不生成新版本，发布接口同样幂等',()=>fixture(async({call,cookie})=>{
 const made=(await call('/admin/recruit/campaign',campaign(),cookie)).body;
 const again=(await call('/admin/recruit/campaign',campaign({slot:made.slot,maxResponses:10}),cookie)).body;assert.equal(again.published,false);assert.equal(again.versionId,made.versionId);
 const data=(await call('/admin/recruit/data',undefined,cookie)).body;assert.equal(data.versions.length,1);assert.equal(data.forms.length,1);
 const form=data.forms[0];const publish=(await call('/admin/recruit/publish',{slot:made.slot,formId:form.id},cookie)).body;assert.equal(publish.unchanged,true);assert.equal(publish.versionId,made.versionId);
 assert.equal((await call('/admin/recruit/data',undefined,cookie)).body.versions.length,1);
}));

test('发布新版本后，打开着旧页面的人仍能提交；换了另一份表单则要求刷新',()=>fixture(async({call,cookie})=>{
 const made=(await call('/admin/recruit/campaign',campaign(),cookie)).body,{slot,slug}=made,old=(await call('/forms/'+slug)).body.form;
 await call('/admin/recruit/campaign',campaign({slot,description:'新的说明',fields:[...fields,{id:'wx',label:'微信',type:'text',required:false}]}),cookie);
 assert.equal((await submit(call,slot,old.id,'旧页面')).status,200);
 const other=(await call('/admin/recruit/save',{title:'另一份表单',fields},cookie)).body;await call('/admin/recruit/publish',{slot,formId:other.id},cookie);
 assert.equal((await submit(call,slot,old.id,'晚了')).status,409);
 assert.equal((await call('/admin/recruit/data',undefined,cookie)).body.responses.length,1);
}));

test('合并保存：新建、改链接、链接重复、时间与名额校验',()=>fixture(async({call,cookie,s})=>{
 assert.equal((await call('/admin/recruit/campaign',campaign())).status,403);
 const a=(await call('/admin/recruit/campaign',campaign({slug:'迎新-2026'}),cookie)).body;assert.equal(a.slug,'迎新-2026');
 const route=await s.get('recruit-route:'+a.slot);assert.equal(route.name,'迎新志愿者');assert.equal(route.enabled,true);
 const b=(await call('/admin/recruit/campaign',campaign({title:'第二个'}),cookie)).body;assert.match(b.slug,/^[a-f0-9]{16}$/);
 assert.equal((await call('/admin/recruit/campaign',campaign({slot:b.slot,title:'第二个',slug:'迎新-2026'}),cookie)).status,409);
 const kept=(await call('/admin/recruit/campaign',campaign({slot:b.slot,title:'第二个'}),cookie)).body;assert.equal(kept.slug,b.slug);
 const bad=await call('/admin/recruit/campaign',campaign({slot:b.slot,opensAt:2000,closesAt:1000}),cookie);assert.equal(bad.status,400);assert.match(bad.body.error,/截止时间须晚于开始时间/);
 assert.equal((await call('/admin/recruit/campaign',campaign({slot:b.slot,maxResponses:1.5}),cookie)).status,400);
 assert.equal((await call('/admin/recruit/campaign',campaign({slot:'不存在'}),cookie)).status,404);
}));

test('两个入口共用同一份表单时，改其中一个不影响另一个',()=>fixture(async({call,cookie})=>{
 const form=(await call('/admin/recruit/save',{title:'共用表单',fields},cookie)).body;
 const x=(await call('/admin/recruit/entrance',{name:'入口X',slug:'x'},cookie)).body,y=(await call('/admin/recruit/entrance',{name:'入口Y',slug:'y'},cookie)).body;
 await call('/admin/recruit/publish',{slot:x.slot,formId:form.id},cookie);await call('/admin/recruit/publish',{slot:y.slot,formId:form.id},cookie);
 const edited=(await call('/admin/recruit/campaign',campaign({slot:x.slot,title:'只改X'}),cookie)).body;assert.equal(edited.published,true);
 assert.equal((await call('/forms/x')).body.form.title,'只改X');assert.equal((await call('/forms/y')).body.form.title,'共用表单');
 const data=(await call('/admin/recruit/data',undefined,cookie)).body;assert.equal(data.forms.length,2);assert.equal(data.forms.find(f=>f.id===form.id).title,'共用表单');
}));

test('暂停与重新开放；公开页返回剩余名额和截止时间',()=>fixture(async({call,cookie})=>{
 const closesAt=Date.now()+86400000,made=(await call('/admin/recruit/campaign',campaign({maxResponses:5,closesAt}),cookie)).body;
 const open=(await call('/forms/'+made.slug)).body;assert.equal(open.state,'open');assert.equal(open.remaining,5);assert.equal(open.closesAt,closesAt);
 assert.equal((await call('/admin/recruit/toggle',{slot:made.slot,enabled:false},cookie)).status,200);assert.equal((await call('/forms/'+made.slug)).body.state,'paused');
 assert.equal((await call('/admin/recruit/toggle',{slot:made.slot,enabled:true},cookie)).status,200);assert.equal((await call('/forms/'+made.slug)).body.state,'open');
 assert.equal((await call('/admin/recruit/toggle',{slot:made.slot,enabled:true})).status,403);
}));

test('保存表单时的错误会指出具体是哪个问题',()=>{
 const base={title:'测试'};
 assert.throws(()=>validateForm({...base,fields:[{id:'a',label:'姓名',type:'text'},{id:'b',label:'',type:'text'}]}),/第2个问题还没有填写名称/);
 assert.throws(()=>validateForm({...base,fields:[{id:'a',label:'意向',type:'radio',options:[]}]}),/第1个问题「意向」是选择题/);
 assert.throws(()=>validateForm({...base,fields:[{id:'a',label:'甲',type:'text'},{id:'a',label:'乙',type:'text'}]}),/第2个问题「乙」的内部标识无效/);
});
