import test from 'node:test';import assert from 'node:assert/strict';
import {toInputTime,fromInputTime,cleanOptions,checkDraft,hasErrors,checkAnswers,entranceStatus,describeWindow} from '../lib/recruit-ui.js';
const text=(id,label,extra={})=>({id,label,type:'text',required:false,options:[],...extra});
test('时间输入框按北京时间互转，与浏览器所在时区无关',()=>{
 const ms=Date.parse('2026-11-03T21:00:00+08:00');assert.equal(toInputTime(ms),'2026-11-03T21:00');assert.equal(fromInputTime('2026-11-03T21:00'),ms);
 assert.equal(toInputTime(null),'');assert.equal(fromInputTime(''),null);assert.equal(fromInputTime('乱写'),null);
 assert.equal(toInputTime(fromInputTime('2026-12-31T23:59')),'2026-12-31T23:59');
});
test('制作表单时逐项给出问题，选项去空去重',()=>{
 assert.deepEqual(cleanOptions([' 办公室 ','','办公室','实践部']),['办公室','实践部']);
 const ok={title:'报名',fields:[text('a','姓名')],opensAt:null,closesAt:null,maxResponses:''};assert.equal(hasErrors(checkDraft(ok)),false);
 assert.equal(checkDraft({...ok,title:' '}).title,'请填写报名标题');assert.match(checkDraft({...ok,fields:[]}).general,/至少添加一个/);
 assert.match(checkDraft({...ok,fields:[text('a','')]}).fields.a,/名称/);
 assert.match(checkDraft({...ok,fields:[text('a','意向',{type:'radio',options:['','  ']})]}).fields.a,/至少填写一个选项/);
 assert.equal(checkDraft({...ok,opensAt:2,closesAt:1}).time,'截止时间须晚于开始时间');
 for(const bad of ['0','1.5','abc','100001'])assert.match(checkDraft({...ok,maxResponses:bad}).max,/整数/);assert.equal(hasErrors(checkDraft({...ok,maxResponses:'30'})),false);
});
test('填写时一次性指出所有没填或格式不对的项，含单选、多选和下拉',()=>{
 const form={fields:[text('n','姓名',{required:true}),{id:'p',label:'电话',type:'phone',required:true,options:[]},{id:'r',label:'性别',type:'radio',required:true,options:['男','女']},{id:'c',label:'意向',type:'checkbox',required:true,options:['甲']},{id:'s',label:'学院',type:'select',required:true,options:['甲']},{id:'e',label:'邮箱',type:'email',required:false,options:[]},{id:'x',label:'年龄',type:'number',required:false,options:[]}]};
 assert.deepEqual(checkAnswers(form,{}),{n:'请填写姓名',p:'请填写电话',r:'请选择性别',c:'请选择意向',s:'请选择学院'});
 assert.deepEqual(checkAnswers(form,{n:'甲',p:'13800138000',r:'男',c:['甲'],s:'甲',e:'bad',x:'abc'}),{e:'邮箱格式不对',x:'请填写数字'});
 assert.deepEqual(checkAnswers(form,{n:'甲',p:'abc',r:'男',c:['甲'],s:'甲'}),{p:'电话号码格式不对'});
 assert.deepEqual(checkAnswers(form,{n:'甲',p:'+86 138-0013-8000',r:'男',c:['甲'],s:'甲',e:'a@b.co',x:'3.5'}),{});
});
test('入口状态与服务器判定顺序一致，时间说明可读',()=>{
 const base={versionId:'v',enabled:true,opensAt:null,closesAt:null,maxResponses:null},now=Date.parse('2026-11-03T12:00:00+08:00');
 assert.equal(entranceStatus({...base,versionId:null},0,now).key,'draft');assert.equal(entranceStatus({...base,enabled:false},0,now).key,'paused');
 assert.equal(entranceStatus({...base,opensAt:now+1},0,now).key,'scheduled');assert.equal(entranceStatus({...base,closesAt:now},0,now).key,'closed');
 assert.equal(entranceStatus({...base,maxResponses:3},3,now).key,'full');assert.equal(entranceStatus({...base,maxResponses:3},2,now).key,'open');
 assert.equal(entranceStatus({...base,enabled:false,closesAt:now-1},9,now).key,'paused');
 assert.equal(describeWindow(base),'不限时间');assert.match(describeWindow({...base,closesAt:now}),/^截止 11\/3 12:00$/);assert.match(describeWindow({...base,opensAt:now}),/开始，不设截止/);
});
import {buildTable,filterRows} from '../lib/recruit-ui.js';
test('名单把各个版本的回答合到同一张表，同名同类型的问题同列，新的在前，可搜索',()=>{
 const v1=[text('n','姓名'),text('p','电话',{type:'phone'})],v2=[text('x','姓名'),text('w','微信'),{id:'c',label:'意向',type:'checkbox',options:['甲','乙']}];
 const rows=[{id:'1',createdAt:1,fields:v1,answers:{n:'甲同学',p:'13800138000'}},{id:'2',createdAt:3,fields:v2,answers:{x:'乙同学',w:'wx_yi',c:['甲','乙']}},{id:'3',createdAt:2,fields:v1,answers:{n:'丙同学'}}];
 const table=buildTable(rows);assert.deepEqual(table.columns.map(c=>c.label),['姓名','微信','意向','电话']);
 assert.deepEqual(table.rows.map(r=>r.id),['2','3','1']);assert.deepEqual(table.rows[0].cells,['乙同学','wx_yi','甲、乙','']);assert.deepEqual(table.rows[2].cells,['甲同学','','','13800138000']);
 assert.deepEqual(filterRows(table.rows,' WX_').map(r=>r.id),['2']);assert.deepEqual(filterRows(table.rows,'同学').length,3);assert.equal(filterRows(table.rows,'').length,3);assert.equal(filterRows(table.rows,'不存在').length,0);
 assert.deepEqual(buildTable([]),{columns:[],rows:[]});
});
