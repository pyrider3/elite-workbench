import test from 'node:test';
process.env.INITIAL_PASSWORD_SUPERADMIN='test-superadmin-only';
process.env.INITIAL_PASSWORD_VIEWER='test-viewer-only';
process.env.INITIAL_PASSWORD_OFFICE='test-office-only';
process.env.INITIAL_PASSWORD_MEDIA='test-media-only';
process.env.INITIAL_PASSWORD_PROJECT='test-project-only';
process.env.INITIAL_PASSWORD_PRACTICE='test-practice-only';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createApp} from '../server.mjs';

async function start(dir){
  const app=await createApp({dataDir:dir,sync:false});
  await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
  return {app,base:'http://127.0.0.1:'+app.server.address().port};
}

async function login(base,password){
  const res=await fetch(base+'/api/login',{
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({password})
  });
  assert.equal(res.status,200);
  return res.headers.get('set-cookie').split(';')[0];
}

test('管理员免审批志愿时长入口：权限隔离、单人/批量直录、即时生效与审计记录',async()=>{
  const dir=await mkdtemp(path.join(os.tmpdir(),'jingying-direct-volunteer-'));
  const {app,base}=await start(dir);
  try{
    // 1. 未登录禁止调用
    const unauth=await fetch(base+'/api/admin/volunteer/direct',{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({name:'张三',hours:2,event:'测试活动'})
    });
    assert.equal(unauth.status,403);

    // 2. 无审核权限的管理员（一般管理员/部门管理员）禁止调用
    const viewerCookie=await login(base,'test-viewer-only');
    const viewerRes=await fetch(base+'/api/admin/volunteer/direct',{
      method:'POST',
      headers:{'Content-Type':'application/json',cookie:viewerCookie},
      body:JSON.stringify({name:'张三',hours:2,event:'测试活动'})
    });
    assert.equal(viewerRes.status,403);

    const officeCookie=await login(base,'test-office-only');
    const officeRes=await fetch(base+'/api/admin/volunteer/direct',{
      method:'POST',
      headers:{'Content-Type':'application/json',cookie:officeCookie},
      body:JSON.stringify({name:'张三',hours:2,event:'测试活动'})
    });
    assert.equal(officeRes.status,403);

    // 3. 超级管理员单人直录（简写格式）
    const adminCookie=await login(base,'test-superadmin-only');
    const singleRes=await fetch(base+'/api/admin/volunteer/direct',{
      method:'POST',
      headers:{'Content-Type':'application/json',cookie:adminCookie},
      body:JSON.stringify({name:'免审测试甲',hours:2.5,event:'双选会布场',note:'提前到场'})
    });
    assert.equal(singleRes.status,200);
    const singleBody=await singleRes.json();
    assert.equal(singleBody.ok,true);
    assert.equal(singleBody.count,1);
    assert.equal(singleBody.records[0].status,'approved');
    assert.equal(singleBody.records[0].directGrant,true);
    assert.equal(singleBody.records[0].reviewNote,'管理员免审批直录');
    assert.equal(singleBody.records[0].reviewer,'超级管理员');

    // 4. 超级管理员批量直录 + 自定义备注
    const batchRes=await fetch(base+'/api/admin/volunteer/direct',{
      method:'POST',
      headers:{'Content-Type':'application/json',cookie:adminCookie},
      body:JSON.stringify({
        records:[
          {name:'免审测试甲',hours:1.5,event:'活动收尾',note:''},
          {name:'免审测试乙',hours:3,event:'活动收尾',note:'负责物资清点'}
        ],
        reviewNote:'活动负责人统一核发'
      })
    });
    assert.equal(batchRes.status,200);
    const batchBody=await batchRes.json();
    assert.equal(batchBody.count,2);
    assert.ok(batchBody.records.every(r=>r.status==='approved'&&r.directGrant===true&&r.reviewNote==='活动负责人统一核发'));

    // 5. 立即计入个人档案与排行榜
    const profile=await (await fetch(base+'/api/profile?name='+encodeURIComponent('免审测试甲'))).json();
    assert.equal(profile.volunteerHours,4);
    assert.equal(profile.records.length,2);

    const rankings=await (await fetch(base+'/api/rankings')).json();
    assert.equal(rankings.ranking.find(r=>r.name==='免审测试甲')?.hours,4);
    assert.equal(rankings.ranking.find(r=>r.name==='免审测试乙')?.hours,3);

    // 6. 管理后台审计日志留痕
    const adminData=await (await fetch(base+'/api/admin/data',{headers:{cookie:adminCookie}})).json();
    const audits=adminData.audit.filter(a=>a.action==='管理员免审批录入志愿时长');
    assert.equal(audits.length,2);

    // 7. 参数校验
    const badHours=await fetch(base+'/api/admin/volunteer/direct',{
      method:'POST',
      headers:{'Content-Type':'application/json',cookie:adminCookie},
      body:JSON.stringify({name:'免审测试甲',hours:0,event:'非法时长'})
    });
    assert.equal(badHours.status,400);

    const badEmpty=await fetch(base+'/api/admin/volunteer/direct',{
      method:'POST',
      headers:{'Content-Type':'application/json',cookie:adminCookie},
      body:JSON.stringify({records:[]})
    });
    assert.equal(badEmpty.status,400);
  }finally{
    await app.close();
    await rm(dir,{recursive:true,force:true});
  }
});
