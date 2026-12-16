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
import {store} from '../lib/core.js';

test('管理员长期登录：长期 Cookie、不随时间掉登录、滑动续期、旧会话平滑升级及手动退出失效',async()=>{
  const dir=await mkdtemp(path.join(os.tmpdir(),'jingying-session-'));
  let now=Date.parse('2026-12-08T02:00:00+08:00');
  const app=await createApp({dataDir:dir,sync:false,publicUrl:'https://dj.qnjyxh.xyz',clock:()=>now});
  try{
    await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
    const base='http://127.0.0.1:'+app.server.address().port;

    // 1. 登录后下发 365 天持久化 HttpOnly Secure Cookie
    const loginRes=await fetch(base+'/api/login',{
      method:'POST',
      headers:{'Content-Type':'application/json',Origin:'https://dj.qnjyxh.xyz'},
      body:JSON.stringify({password:'test-superadmin-only'})
    });
    assert.equal(loginRes.status,200);
    const setCookie=loginRes.headers.get('set-cookie')||'';
    assert.match(setCookie,/Max-Age=31536000/);
    assert.match(setCookie,/HttpOnly/);
    assert.match(setCookie,/Secure/);
    const cookie=setCookie.split(';')[0];

    // 2. 12 小时内访问 /api/me 保持登录且不重复刷写 Cookie
    now+=6*3600*1000;
    const meSoon=await fetch(base+'/api/me',{headers:{cookie}});
    assert.equal(meSoon.status,200);
    assert.equal((await meSoon.json()).user?.role,'superadmin');
    assert.equal(meSoon.headers.get('set-cookie'),null);

    // 3. 超过 12 小时（例如 20 天后）不掉登录，且自动滑动续期 Cookie
    now+=20*86400*1000;
    const meLater=await fetch(base+'/api/me',{headers:{cookie}});
    assert.equal(meLater.status,200);
    assert.equal((await meLater.json()).user?.role,'superadmin');
    assert.match(meLater.headers.get('set-cookie')||'',/Max-Age=31536000/);

    // 4. 即使超过 400 天服务端会话依然不会自动失效
    now+=420*86400*1000;
    const adminLater=await fetch(base+'/api/admin/data',{headers:{cookie}});
    assert.equal(adminLater.status,200);
    assert.equal((await adminLater.json()).user?.role,'superadmin');
    assert.match(adminLater.headers.get('set-cookie')||'',/Max-Age=31536000/);

    // 5. 升级已有旧版定时会话（未过期时访问 /api/me 自动升级为长期会话）
    const s=store(app.storage.DB);
    const legacyToken='legacy-token-123';
    await s.insert('session',{role:'superadmin',expires:now+3600*1000},'session:'+legacyToken);
    const legacyMe=await fetch(base+'/api/me',{headers:{cookie:'elite_session='+legacyToken}});
    assert.equal(legacyMe.status,200);
    assert.equal((await legacyMe.json()).user?.role,'superadmin');
    assert.match(legacyMe.headers.get('set-cookie')||'',/Max-Age=31536000/);
    // 超过原过期时间后依然有效
    now+=10*86400*1000;
    const legacyAfter=await fetch(base+'/api/me',{headers:{cookie:'elite_session='+legacyToken}});
    assert.equal((await legacyAfter.json()).user?.role,'superadmin');

    // 6. 手动退出后立即失效
    const logoutRes=await fetch(base+'/api/logout',{
      method:'POST',
      headers:{'Content-Type':'application/json',Origin:'https://dj.qnjyxh.xyz',cookie},
      body:'{}'
    });
    assert.equal(logoutRes.status,200);
    assert.match(logoutRes.headers.get('set-cookie')||'',/Max-Age=0/);
    const afterLogout=await fetch(base+'/api/admin/data',{headers:{cookie}});
    assert.equal(afterLogout.status,401);
  }finally{
    await app.close();
    await rm(dir,{recursive:true,force:true});
  }
});
