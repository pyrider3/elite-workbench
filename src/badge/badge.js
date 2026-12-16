/*!
 * 菁英工作台 · 挂绳工牌 (lanyard badge)  v1216-1（方案版）
 * 零依赖，不用 WebGL。挂绳 = 一块小 canvas；工牌 = 真实 DOM，每帧只改一个 transform。
 *
 * 用法：
 *   const badge = JYBadge.mount(el, { name, title: '青年菁英 · 志愿服务伙伴', total, duty, count, since: '2026年10月11日' });
 *   badge.update({ total: 110 });   // 数据变了只传变化的字段
 *   badge.destroy();                // 离开页面时调用
 *
 * 手势：拖住工牌甩、拉；轻点翻面；横向用力甩会转一圈。只在工牌上禁止页面滚动。
 * 性能：物理 120 步/秒（ProMotion 屏也不抖），静止后自动停帧；拖动中不改布局、不改样式变量、没有滤镜和混合模式。
 */
(function (root) {
  'use strict';

  var F = 'system-ui,-apple-system,"PingFang SC","Noto Sans SC",sans-serif';
  var CSS = [
    '.jyb{position:relative;touch-action:pan-y;-webkit-user-select:none;user-select:none}',
    '.jyb canvas{position:absolute;left:0;top:0;pointer-events:none}',
    '.jyb-card{position:absolute;left:0;top:0;transform-origin:50% 0;touch-action:none;cursor:grab;will-change:transform;-webkit-tap-highlight-color:transparent;border-radius:18px;box-shadow:0 12px 24px -14px rgba(40,36,120,.45)}',
    '.jyb-card.bk .jyb-front,.jyb-card:not(.bk) .jyb-back{visibility:hidden}',
    '.jyb-face{position:absolute;inset:0;border-radius:18px;overflow:hidden;font-family:' + F + '}',
    '.jyb-front{background:#fff;color:#151a3d;box-shadow:inset 0 0 0 1px rgba(91,91,240,.10)}',
    '.jyb-back{transform:scaleX(-1);background:linear-gradient(150deg,#5b5bf0,#7b5cf2);color:#fff}',
    '.jyb-band{position:absolute;left:0;right:0;top:0;height:30%;background:linear-gradient(135deg,#5b5bf0,#7b5cf2)}',
    '.jyb-slot{position:absolute;left:50%;top:12px;width:46px;height:8px;margin-left:-23px;border-radius:5px;background:rgba(255,255,255,.35)}',
    '.jyb-org{position:absolute;left:20px;bottom:14px;display:flex;align-items:center;gap:6px;color:#fff;font-size:13px;font-weight:700;letter-spacing:.04em}',
    '.jyb-org svg{width:15px;height:15px}',
    '.jyb-en{position:absolute;right:20px;bottom:15px;color:rgba(255,255,255,.7);font-size:10px;font-weight:600;letter-spacing:.16em}',
    '.jyb-body{position:absolute;left:20px;right:20px;top:30%;bottom:0;display:flex;flex-direction:column}',
    '.jyb-name{margin-top:20px;font-size:28px;font-weight:800;line-height:1.15;letter-spacing:.02em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.jyb-title{margin-top:6px;font-size:12.5px;color:#6b6f95}',
    '.jyb-stats{margin-top:auto;display:grid;grid-template-columns:repeat(3,1fr);border-top:1px solid #ececf6;padding:14px 0 12px}',
    '.jyb-st+.jyb-st{padding-left:12px;border-left:1px solid #ececf6}',
    '.jyb-st small{display:block;font-size:10.5px;color:#8a8db0;white-space:nowrap}',
    '.jyb-st b{display:block;margin-top:5px;font-size:22px;font-weight:800;line-height:1;font-variant-numeric:tabular-nums}',
    '.jyb-st b i{font-size:10.5px;font-style:normal;font-weight:500;color:#8a8db0;margin-left:2px}',
    '.jyb-st:first-child b{color:#5b5bf0}',
    '.jyb-foot{padding:0 0 14px;font-size:10px;color:#a3a6c4}',
    '.jyb-clip{position:absolute;left:50%;top:-20px;width:26px;height:30px;margin-left:-13px;border-radius:6px 6px 8px 8px;background:linear-gradient(90deg,#aeb2c4,#e7e9f1 45%,#c3c7d6 60%,#a2a6ba);box-shadow:0 1px 2px rgba(30,30,60,.3)}',
    '.jyb-clip:after{content:"";position:absolute;left:7px;right:7px;top:5px;height:8px;border-radius:4px;background:#5d6178}',
    '.jyb-bk{position:absolute;inset:0;padding:40px 22px 18px;display:flex;flex-direction:column}',
    '.jyb-bk h4{margin:0;font-size:10.5px;letter-spacing:.2em;opacity:.75;font-weight:600}',
    '.jyb-bk .big{margin-top:10px;font-size:21px;font-weight:800;line-height:1.4}',
    '.jyb-bk .lb{margin-top:auto;font-size:10.5px;opacity:.75}',
    '.jyb-dots{margin-top:8px;display:grid;grid-template-columns:repeat(14,1fr);gap:3px}',
    '.jyb-dots i{aspect-ratio:1;border-radius:2px;background:rgba(255,255,255,.16)}',
    '.jyb-dots i.on{background:#fff}',
    '.jyb-bk p{margin:12px 0 0;font-size:10.5px;opacity:.75;line-height:1.5}',
    '.jyb-hint{position:absolute;left:0;right:0;bottom:2px;text-align:center;font:500 11.5px ' + F + ';color:#9a9dbd;transition:opacity .5s;pointer-events:none}',
    '.jyb-spec{display:none;position:absolute;top:-20%;bottom:-20%;left:-60%;width:60%;pointer-events:none;will-change:transform}',
    '.jyb.gl .jyb-card{opacity:0;box-shadow:none}',
    '.jyb.used .jyb-hint{opacity:0}'
  ].join('');

  var LEAF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg>';

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function num(v) { var n = Number(v); return isFinite(n) ? String(Math.round(n * 100) / 100) : '—'; }
  var styled = false;
  function addStyle() { if (styled) return; styled = true; var s = document.createElement('style'); s.id = 'jyb-style'; s.textContent = CSS; document.head.appendChild(s); }

  /* 织带上的字：预先画好一条竖着的贴图，每帧只做 drawImage */
  var BAND = 14, TILE = 150;
  function bandSprite(dpr, st) {
    var c = document.createElement('canvas'); c.width = Math.round(BAND * dpr); c.height = Math.round(TILE * 2 * dpr);
    var x = c.getContext && c.getContext('2d'); if (!x) return null;
    x.scale(dpr, dpr);
    if (st.stitch) {                                   // 织带两边的车线
      x.fillStyle = st.stitch;
      for (var yy = 0; yy < TILE * 2; yy += 4) { x.fillRect(1.2, yy, 0.7, 2.2); x.fillRect(BAND - 1.9, yy, 0.7, 2.2); }
    }
    x.fillStyle = st.ink; x.font = '700 8px ' + F; x.textBaseline = 'middle';
    for (var r = 0; r < 2; r++) { x.save(); x.translate(BAND / 2, r * TILE); x.rotate(Math.PI / 2); x.fillText(st.text || '菁英工作台  ·  YOUTH ELITE  ·', 4, 0); x.restore(); }
    return c;
  }

  function mount(host, data, opts) {
    opts = opts || {};
    addStyle();
    var reduce = !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
    var D = { name: '', title: '青年菁英 · 志愿服务伙伴', total: 0, duty: 0, count: 0, since: '', shifts: null };
    for (var k0 in data) D[k0] = data[k0];

    var ST = { color: '#4c46d8', ink: 'rgba(255,255,255,.82)', stitch: null };
    if (opts.strap) for (var k1 in opts.strap) ST[k1] = opts.strap[k1];
    var VIEW = opts.view || null;
    var wrap = document.createElement('div'); wrap.className = 'jyb' + (opts.skin ? ' s-' + opts.skin : '') + (VIEW ? ' gl' : '');
    var cv = document.createElement('canvas'); wrap.appendChild(cv);
    var card = document.createElement('div'); card.className = 'jyb-card';
    card.setAttribute('role', 'img');
    card.innerHTML =
      '<div class="jyb-face jyb-front"><div class="jyb-spec"></div>' +
        '<div class="jyb-band"><div class="jyb-slot"></div><div class="jyb-org">' + LEAF + '菁英工作台</div><div class="jyb-en">YOUTH ELITE</div></div>' +
        '<div class="jyb-body">' +
          '<div class="jyb-name" data-k="name"></div>' +
          '<div class="jyb-title" data-k="title"></div>' +
          '<div class="jyb-stats">' +
            '<div class="jyb-st"><small>累计志愿时长</small><b><span data-k="total"></span><i>小时</i></b></div>' +
            '<div class="jyb-st"><small>值班时长</small><b><span data-k="duty"></span><i>小时</i></b></div>' +
            '<div class="jyb-st"><small>值班记录</small><b><span data-k="count"></span><i>次</i></b></div>' +
          '</div>' +
          '<div class="jyb-foot" data-k="foot"></div>' +
        '</div>' +
      '</div>' +
      '<div class="jyb-face jyb-back"><div class="jyb-slot"></div><div class="jyb-bk">' +
        '<h4>YOUTH ELITE · 青年菁英</h4>' +
        '<div class="big">每一份付出，<br>都值得被看见。</div>' +
        '<div class="lb">值班记录</div>' +
        '<div class="jyb-dots" data-k="dots"></div>' +
        '<p data-k="since"></p>' +
      '</div></div>' +
      '<div class="jyb-clip"></div>';
    wrap.appendChild(card);
    var hint = document.createElement('div'); hint.className = 'jyb-hint'; hint.textContent = '拖动工牌甩一甩 · 轻点翻面'; wrap.appendChild(hint);
    host.appendChild(wrap);

    var last = {};
    function setText(k, v) { if (last[k] === v) return; last[k] = v; var n = card.querySelectorAll('[data-k="' + k + '"]'); for (var i = 0; i < n.length; i++) n[i].textContent = v; }
    function render() {
      setText('name', D.name || '未选择姓名');
      setText('title', D.title || '');
      setText('total', num(D.total)); setText('duty', num(D.duty)); setText('count', num(D.count));
      setText('foot', D.since ? '值班时长与记录自 ' + D.since + ' 起统计' : '');
      setText('since', D.since ? '自 ' + D.since + ' 起，共值班 ' + num(D.count) + ' 次。' : '');
      card.setAttribute('aria-label', (D.name || '') + ' 的工牌：累计志愿时长 ' + num(D.total) + ' 小时，值班时长 ' + num(D.duty) + ' 小时，值班记录 ' + num(D.count) + ' 次');
      var key = JSON.stringify([D.shifts, D.count]);
      if (last.dots !== key) {
        last.dots = key;
        var cells = 56, h = '', c = Math.min(cells, Number(D.count) || 0);
        for (var m = 0; m < cells; m++) {
          var on = Array.isArray(D.shifts) ? !!D.shifts[m] : ((m * 37) % cells) < c;
          h += on ? '<i class="on"></i>' : '<i></i>';
        }
        card.querySelector('[data-k="dots"]').innerHTML = h;
      }
    }
    render();

    /* ---------- 尺寸 ---------- */
    var W = 0, H = 0, CW = 0, CH = 0, ROPE = opts.rope || 96, dpr = 1, UP = 0, CVH = 0, CVW = 0, MX = 0, bb = null;
    if (VIEW) { cv.remove(); cv = VIEW.canvas; wrap.insertBefore(cv, wrap.firstChild); }
    var ctx = VIEW ? null : cv.getContext && cv.getContext('2d'), spr = null;
    var N = 10, SEG = ROPE / N, P = [], O = [], RP = [];
    for (var z = 0; z <= N; z++) RP.push({ x: 0, y: 0 });
    var A = { x: 0, y: 4 }, C = { x: 0, y: 0 }, Co = { x: 0, y: 0 };
    function size() {
      W = wrap.clientWidth || host.clientWidth || 360;
      CW = clamp(Math.round(W * 0.74), 220, 280); CH = Math.round(CW * 1.36);
      H = CH + ROPE + 30;
      wrap.style.height = H + 'px';
      card.style.width = CW + 'px'; card.style.height = CH + 'px';
      dpr = Math.min(2, root.devicePixelRatio || 1);
      // 画布从页面顶上一直盖到工牌能被拉到的最低处，挂绳任何时候都不会被裁掉
      // 画布盖住工牌能被拉到的整个范围（上下左右都留余量），挂绳任何时候都不会被裁掉
      UP = opts.up != null ? opts.up : 24; MX = Math.round(CW * 0.6);
      CVH = UP + H + 260; CVW = W + MX * 2;
      cv.width = Math.round(CVW * dpr); cv.height = Math.round(CVH * dpr);
      cv.style.width = CVW + 'px'; cv.style.height = CVH + 'px'; cv.style.top = (-UP) + 'px'; cv.style.left = (-MX) + 'px';
      bb = null;
      spr = bandSprite(dpr, ST);
      if (VIEW) VIEW.size({ W: W, H: H, CW: CW, CH: CH, UP: UP, MX: MX, CVW: CVW, CVH: CVH, BAND: BAND, A: A });
      A.x = W / 2;
    }
    function reset(drop) {
      P = []; O = [];
      for (var i = 0; i <= N; i++) { var y = A.y + i * SEG - (drop ? 120 : 0); P.push({ x: A.x, y: y }); O.push({ x: A.x, y: y }); }
      C.x = A.x; C.y = P[N].y + CH / 2; Co.x = C.x; Co.y = C.y; pcx = C.x; pcy = C.y;
    }
    size(); reset(!reduce);
    if (VIEW && VIEW.data) VIEW.data(D);

    /* ---------- 物理：固定 120 步/秒 ---------- */
    var G = 0.17, DAMP = 0.982, ITER = 12;   // 更沉、空气阻力更大
    var ry = 0, ryv = 0, face = 0, rx = 0;
    var pcx, pcy, pry = 0, prx = 0;                   // 上一步的状态，用来在两步之间插值画
    var drag = null;
    function step() {
      var i, p, o, vx, vy;
      pcx = C.x; pcy = C.y; pry = ry; prx = rx;
      for (i = 1; i <= N; i++) { p = P[i]; o = O[i]; vx = (p.x - o.x) * DAMP; vy = (p.y - o.y) * DAMP; o.x = p.x; o.y = p.y; p.x += vx; p.y += vy + G; }
      if (drag) {
        Co.x = C.x; Co.y = C.y; C.x = drag.tx; C.y = drag.ty;
      }
      else { vx = (C.x - Co.x) * DAMP; vy = (C.y - Co.y) * DAMP; Co.x = C.x; Co.y = C.y; C.x += vx; C.y += vy + G; }
      // 工牌活动范围先限定好，再让绳子去追，绳尾始终接在夹子上
      var mx = CW * 0.35; C.x = clamp(C.x, -mx, W + mx); C.y = clamp(C.y, CH * 0.5 - UP * 0.5, H + 120);
      var L = CH / 2;
      for (var it = 0; it < ITER; it++) {
        P[0].x = A.x; P[0].y = A.y;
        for (i = 0; i < N; i++) {
          var a = P[i], b = P[i + 1], dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy);
          if (d <= SEG) continue;                                   // 绳子只拉不撑
          var f = (d - SEG) / d;
          if (i === 0) { b.x -= dx * f; b.y -= dy * f; }
          else { a.x += dx * f * 0.5; a.y += dy * f * 0.5; b.x -= dx * f * 0.5; b.y -= dy * f * 0.5; }
        }
        var e = P[N], ex = C.x - e.x, ey = C.y - e.y, ed = Math.sqrt(ex * ex + ey * ey) || 1e-4, g = (ed - L) / ed;
        if (drag) { e.x += ex * g; e.y += ey * g; }
        else { e.x += ex * g * 0.7; e.y += ey * g * 0.7; C.x -= ex * g * 0.3; C.y -= ey * g * 0.3; }
      }
      C.x = clamp(C.x, -mx, W + mx); C.y = clamp(C.y, L - UP * 0.5, H + 120);
      var cvx = C.x - Co.x, cvy = C.y - Co.y;
      var target = Math.round((ry - face) / 360) * 360 + face;
      ryv += (target + clamp(cvx * 3, -14, 14) - ry) * 0.035; ryv *= 0.86; ry += ryv;
      rx += (clamp(-cvy * 1.5, -10, 10) - rx) * 0.08;
      return Math.abs(cvx) + Math.abs(cvy) + Math.abs(ryv) + Math.abs(target - ry) * 0.1;
    }

    var tf = '', back = false, al = 1, spt = '', spec = opts.spec ? card.querySelector('.jyb-spec') : null;
    function draw() {
      // 物理是固定步长，画面按两步之间的位置插值，屏幕 60Hz / 120Hz 都均匀
      var b = 1 - al;
      var ex = O[N].x * b + P[N].x * al, ey = O[N].y * b + P[N].y * al;
      var cx = pcx * b + C.x * al, cy = pcy * b + C.y * al;
      var r_y = pry * b + ry * al, r_x = prx * b + rx * al;
      var th = Math.atan2(cx - ex, cy - ey);
      var isBack = Math.cos(r_y * 0.0174533) < 0;
      if (isBack !== back) { back = isBack; card.classList.toggle('bk', back); }   // 只在侧身 90° 的那一刻换面
      var t = 'translate3d(' + (ex - CW / 2).toFixed(1) + 'px,' + ey.toFixed(1) + 'px,0) rotate(' + (-th * 57.29578).toFixed(2) + 'deg) perspective(800px) rotateY(' + r_y.toFixed(2) + 'deg) rotateX(' + r_x.toFixed(2) + 'deg)';
      if (t !== tf) { tf = t; card.style.transform = t; }
      if (spec) { var sp = 'translate3d(' + (Math.min(1.6, Math.abs(Math.sin(r_y * 0.0174533) * 4 + th * 3)) * CW).toFixed(1) + 'px,0,0)'; /* 静止时在卡外，摆起来才扫过 */ if (sp !== spt) { spt = sp; spec.style.transform = sp; } }
      if (VIEW) {
        for (var q0 = 0; q0 <= N; q0++) { RP[q0].x = O[q0].x * b + P[q0].x * al; RP[q0].y = O[q0].y * b + P[q0].y * al; }
        RP[0].x = A.x; RP[0].y = A.y;
        VIEW.draw({ ex: ex, ey: ey, th: th, ry: r_y, rx: r_x, RP: RP });
        return;
      }
      if (!ctx) return;
      for (var q = 0; q <= N; q++) { RP[q].x = O[q].x * b + P[q].x * al; RP[q].y = O[q].y * b + P[q].y * al; }
      RP[0].x = A.x; RP[0].y = A.y;
      ctx.setTransform(dpr, 0, 0, dpr, dpr * MX, dpr * UP);          // 画布坐标 = 组件坐标（顶部多出 UP）
      if (bb) ctx.clearRect(bb[0], bb[1], bb[2] - bb[0], bb[3] - bb[1]);
      var x0 = A.x, x1 = A.x, y1 = A.y;
      for (var q2 = 1; q2 <= N; q2++) { var pp = RP[q2]; if (pp.x < x0) x0 = pp.x; if (pp.x > x1) x1 = pp.x; if (pp.y > y1) y1 = pp.y; }
      bb = [x0 - BAND - 4, -UP - 4, x1 + BAND + 4, y1 + BAND + 4];
      // 织带从挂点开始画（挂点在副标题下方，不压字），平滑曲线一直连到夹子
      ctx.lineCap = 'butt'; ctx.lineJoin = 'round'; ctx.lineWidth = BAND; ctx.strokeStyle = ST.color;
      ctx.beginPath(); ctx.moveTo(RP[0].x, RP[0].y);
      for (var i = 0; i < N; i++) ctx.quadraticCurveTo(RP[i].x, RP[i].y, (RP[i].x + RP[i + 1].x) / 2, (RP[i].y + RP[i + 1].y) / 2);
      ctx.lineTo(RP[N].x, RP[N].y); ctx.stroke();
      if (spr) {
        var off = 0;
        for (var j = 0; j < N; j++) {
          var a = RP[j], c = RP[j + 1], dx = c.x - a.x, dy = c.y - a.y, len = Math.sqrt(dx * dx + dy * dy);
          if (len < 0.5) continue;
          var rest = len, ax = a.x, ay = a.y, ux = dx / len, uy = dy / len;
          while (rest > 0.5) {                                  // 一段比贴图长时分几次画
            var sl = Math.min(rest, TILE), sy = off % TILE;
            ctx.setTransform(dpr * uy, dpr * -ux, dpr * ux, dpr * uy, dpr * (ax + MX), dpr * (ay + UP));
            ctx.drawImage(spr, 0, sy * dpr, BAND * dpr, sl * dpr, -BAND / 2, 0, BAND, sl);
            ax += ux * sl; ay += uy * sl; rest -= sl; off += sl;
          }
        }
      }
    }

    var raf = 0, lt = 0, acc = 0, still = 0, visible = true, alive = true, STEP = 1000 / 120;
    function frame(t) {
      raf = 0; if (!alive) return;
      var dt = lt ? Math.min(40, t - lt) : STEP; lt = t; acc += dt;
      var motion = 0, n = 0;
      while (acc >= STEP && n < 5) { motion = step(); acc -= STEP; n++; }
      if (n === 5) acc = 0;
      al = acc / STEP;
      draw();
      still = (motion < 0.02 && !drag) ? still + 1 : 0;
      if (still < 30 && visible) raf = requestAnimationFrame(frame); else lt = 0;
    }
    function wake() { still = 0; if (!raf && alive && visible) { lt = 0; raf = requestAnimationFrame(frame); } }

    /* ---------- 手势 ---------- */
    var rect = null;
    function local(e) { return { x: e.clientX - rect.left, y: e.clientY - rect.top }; }
    function down(e) {
      if (e.button != null && e.button > 0) return;
      rect = wrap.getBoundingClientRect();
      var p = local(e), now = performance.now();
      drag = { id: e.pointerId, ox: C.x - p.x, oy: C.y - p.y, tx: C.x, ty: C.y, sx: p.x, sy: p.y, moved: false, t: now, hist: [[now, C.x, C.y]] };
      try { card.setPointerCapture(e.pointerId); } catch (_) {}
      wrap.classList.add('used'); e.preventDefault(); wake();
    }
    function move(e) {
      if (!drag || e.pointerId !== drag.id) return;
      var p = local(e), now = performance.now();
      drag.tx = p.x + drag.ox; drag.ty = p.y + drag.oy;
      drag.hist.push([now, drag.tx, drag.ty]); if (drag.hist.length > 8) drag.hist.shift();
      if (!drag.moved && Math.abs(p.x - drag.sx) + Math.abs(p.y - drag.sy) > 8) drag.moved = true;
      e.preventDefault(); wake();
    }
    function up(e) {
      if (!drag || (e.pointerId != null && e.pointerId !== drag.id)) return;
      var now = performance.now(), tap = !drag.moved && now - drag.t < 350;
      // 松手速度：取最近 80ms 的手指轨迹，不受帧率影响
      var h = drag.hist, i = h.length - 1; while (i > 0 && now - h[i - 1][0] < 80) i--;
      var dtm = Math.max(16, now - h[i][0]), vx = (drag.tx - h[i][1]) / dtm * STEP, vy = (drag.ty - h[i][2]) / dtm * STEP;
      drag = null;
      Co.x = C.x - clamp(vx * 0.55, -12, 12); Co.y = C.y - clamp(vy * 0.55, -12, 12);   // 松手只保留一部分速度
      if (tap) { face = face ? 0 : 180; }
      else if (Math.abs(vx) > 16) ryv += clamp(vx, -24, 24) * 0.75;    // 只有很用力横甩才转一圈
      wake();
    }
    card.addEventListener('pointerdown', down);
    card.addEventListener('pointermove', move);
    card.addEventListener('pointerup', up);
    card.addEventListener('pointercancel', up);
    card.addEventListener('lostpointercapture', up);
    card.addEventListener('touchmove', function (e) { if (drag) e.preventDefault(); }, { passive: false });

    var lastW = W;
    var ro = root.ResizeObserver ? new ResizeObserver(function () { var w = wrap.clientWidth; if (w && Math.abs(w - lastW) > 1) { lastW = w; size(); reset(false); wake(); } }) : null;
    if (ro) ro.observe(wrap);
    var io = root.IntersectionObserver ? new IntersectionObserver(function (es) { visible = es[0].isIntersecting; if (visible) wake(); }) : null;
    if (io) io.observe(wrap);
    function onVis() { if (!document.hidden) wake(); }
    document.addEventListener('visibilitychange', onVis);

    if (reduce) { for (var r = 0; r < 400; r++) step(); }
    draw(); wake();

    return {
      el: wrap,
      data: function () { return D; },
      update: function (d) {
        var bump = d && d.name && d.name !== D.name;
        for (var k in d) D[k] = d[k]; render(); if (VIEW && VIEW.data) VIEW.data(D); wake();
        if (bump && !reduce) { Co.x = C.x - 4; wake(); }
      },
      _dbg: function () { return { e: P[N], C: C, L: CH / 2, UP: UP, CVH: CVH, MX: MX, CVW: CVW, A: A, ROPE: ROPE, H: H }; },
      poke: function (vx) { Co.x = C.x - (vx || 6); wake(); },
      destroy: function () {
        alive = false; if (raf) cancelAnimationFrame(raf);
        if (ro) ro.disconnect(); if (io) io.disconnect(); if (VIEW && VIEW.destroy) VIEW.destroy();
        document.removeEventListener('visibilitychange', onVis);
        wrap.remove();
      }
    };
  }

  root.JYBadge = { mount: mount, version: 'v1216-1' };
})(window);
