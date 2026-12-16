/*!
 * 菁英工作台 · 值班热力日历  heat v1215-3
 * 零依赖。替换「我的值班记录」那张只显示次数的卡片内容。
 *
 * 用法：
 *   const h = JYHeat.mount(el, {
 *     records: [{ date: '2026-12-01', shifts: 1, hours: 2 }, ...], // 真实值班记录，同一天可以有多条，会自动合并
 *     since: '2026-10-11',   // 「值班记录从…起统计」的日期；之前的格子显示成斜纹
 *     weeks: 12              // 可选，默认 12 周；手机上一行 12 格正好
 *   });
 *   h.update({ records });   // 切换姓名、数据刷新时调用
 *   h.update({ records: null }); // 没选姓名：显示空格子和提示
 *   h.destroy();
 *
 * records 可带 label（后台状态，如「已请假」）和 time（如「14:30—16:30」），点格子时逐班显示，不再一律写「值了 N 班」。
 * 日期一律按北京时间算。records 里只要有 date 就行；shifts 缺省按 1 次，hours 缺省按 shifts×2。
 * 颜色深浅按当天实际计入的时长：0 小时只描边；≤2h / ≤4h / ≤6h / 更多。
 */
(function (root) {
  'use strict';
  var STYLE = [
    '.jyh{--jyh-g:linear-gradient(90deg,#5b5bf0,#8b5cf6)}',
    '.jyh-head{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px}',
    '.jyh-head b{font-size:16px;font-weight:900}',
    '.jyh-leg{display:flex;align-items:center;gap:3px;font-size:11px;color:#b4b8d6;white-space:nowrap}',
    '.jyh-leg i{width:10px;height:10px;border-radius:3px;display:inline-block}',
    '.jyh-grid{display:grid;grid-auto-flow:column;grid-template-rows:repeat(7,1fr);gap:4px}',
    '.jyh-c{aspect-ratio:1;border-radius:22%;background:#eef0fa;border:0;padding:0;cursor:pointer;-webkit-tap-highlight-color:transparent;transition:transform .18s var(--jyh-spring,ease-out)}',
    '.jyh-c:active{transform:scale(.88)}',
    '.jyh-c.l0{background:#eef0fa;box-shadow:inset 0 0 0 1.5px #c9c7f5}.jyh-c.l0.td{box-shadow:inset 0 0 0 1.5px #8b5cf6}.jyh-c.l1{background:#d9d8ff}.jyh-c.l2{background:#a9a7ff}.jyh-c.l3{background:#7a73f5}.jyh-c.l4{background:#4338ca}',
    '.jyh-c.pre{background:repeating-linear-gradient(135deg,#f3f4fb 0 3px,#e9ebf6 3px 6px);cursor:default}',
    '.jyh-c.fut{visibility:hidden}',
    '.jyh-c.td{box-shadow:inset 0 0 0 1.5px #8b5cf6}',
    '.jyh-c.sel{box-shadow:0 0 0 2px #121a3a}',
    '.jyh-tip{font-size:12.5px;color:#7a80a8;margin-top:10px;min-height:19px}',
    '.jyh-tip b{color:#141833}',
    '.jyh-sum{display:flex;gap:14px;margin-top:4px;font-size:12px;color:#7a80a8}',
    '.jyh-sum b{font:800 15px/1 Inter,system-ui,sans-serif;color:#141833;margin-right:2px}'
  ].join('\n');
  var WD = ['一', '二', '三', '四', '五', '六', '日'];

  function injectCSS() {
    if (document.getElementById('jyh-css')) return;
    var s = document.createElement('style'); s.id = 'jyh-css'; s.textContent = STYLE; document.head.appendChild(s);
  }
  function spring(k, c) {
    var dt = 1 / 240, x = 0, v = 0, t = 0, pts = [0];
    while (t < 1.6) { var f = -k * (x - 1) - c * v; v += f * dt; x += v * dt; t += dt; pts.push(x); if (t > .08 && Math.abs(x - 1) < .001 && Math.abs(v) < .02) break; }
    var out = []; for (var i = 0; i <= 40; i++) out.push(+pts[Math.round(i / 40 * (pts.length - 1))].toFixed(4)); out[40] = 1;
    return { easing: 'linear(' + out.join(',') + ')', duration: Math.round(t * 1000) };
  }
  var linOK = !!(window.CSS && window.CSS.supports) && window.CSS.supports('transition-timing-function', 'linear(0, 1)');
  var POP = linOK ? spring(700, 20) : { easing: 'cubic-bezier(.3,1.8,.5,1)', duration: 380 };
  var reduced = function () { return window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches; };
  var canAnim = function () { return !reduced() && typeof Element.prototype.animate === 'function'; };

  // 北京时间的今天，返回 'YYYY-MM-DD'
  function bjToday() {
    try {
      var p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
      if (/^\d{4}-\d{2}-\d{2}$/.test(p)) return p;
    } catch (e) {}
    var d = new Date(Date.now() + 8 * 3600e3); return d.toISOString().slice(0, 10);
  }
  // 'YYYY-MM-DD' 和天数（UTC 中午，避免夏令时）互转
  function toN(s) { var a = String(s).slice(0, 10).split('-'); return Math.floor(Date.UTC(+a[0], +a[1] - 1, +a[2], 12) / 864e5); }
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function toD(n) { return new Date(n * 864e5); }
  function fmt(n) { var d = toD(n); return (d.getUTCMonth() + 1) + '月' + d.getUTCDate() + '日 周' + WD[(d.getUTCDay() + 6) % 7]; }

  function mount(el, opts) {
    injectCSS();
    if (linOK) el.style.setProperty('--jyh-spring', spring(560, 36).easing);
    var st = { weeks: 12, since: null, records: null };
    var wrap = document.createElement('div'); wrap.className = 'jyh';
    wrap.innerHTML = '<div class="jyh-head"><b>我的值班记录</b><span class="jyh-leg">少 <i style="background:#eef0fa;box-shadow:inset 0 0 0 1.5px #c9c7f5"></i><i style="background:#d9d8ff"></i><i style="background:#a9a7ff"></i><i style="background:#7a73f5"></i><i style="background:#4338ca"></i> 多</span></div>' +
      '<div class="jyh-grid"></div><div class="jyh-tip"></div>';
    el.innerHTML = ''; el.appendChild(wrap);
    var grid = wrap.querySelector('.jyh-grid'), tip = wrap.querySelector('.jyh-tip');
    var cells = [], byDay = {}, sel = null, shown = false, io = null, baseTip = '';

    // 0 小时=l0；≤2h=l1；≤4h=l2；≤6h=l3；更多=l4
    function lvl(h) { return h <= 0 ? 0 : h <= 2 ? 1 : h <= 4 ? 2 : h <= 6 ? 3 : 4; }
    function render() {
      var today = toN(bjToday()), dow = (toD(today).getUTCDay() + 6) % 7; // 0=周一
      var start = today - dow - (st.weeks - 1) * 7, since = st.since ? toN(st.since) : null;
      byDay = {};
      var total = 0, hours = 0, days = 0;
      (st.records || []).forEach(function (r) {
        if (!r || !r.date) return; var n = toN(r.date); if (isNaN(n)) return;
        var s = r.shifts == null ? 1 : +r.shifts || 0, h = r.hours == null ? s * 2 : +r.hours || 0;
        var o = byDay[n] || (byDay[n] = { s: 0, h: 0, items: [] }); o.s += s; o.h += h;
        if (r.label) o.items.push((r.time ? r.time + ' ' : '') + r.label);
      });
      Object.keys(byDay).forEach(function (k) { if (+k >= start && +k <= today) { total += byDay[k].s; hours += byDay[k].h; days++; } });
      var html = '';
      for (var i = 0; i < st.weeks * 7; i++) {
        var n = start + i, d = byDay[n], cls = 'jyh-c';
        if (n > today) cls += ' fut';
        else if (since != null && n < since) cls += ' pre';
        else if (d && d.s > 0) cls += ' l' + lvl(d.h);
        if (n === today) cls += ' td';
        html += '<button type="button" class="' + cls + '" data-n="' + n + '" aria-label="' + fmt(n) + '"></button>';
      }
      grid.innerHTML = html; cells = [].slice.call(grid.children); sel = null;
      if (st.records == null) baseTip = '选择姓名后，这里显示你每天的值班';
      else baseTip = '近 ' + st.weeks + ' 周排班 <b>' + total + '</b> 次 · 计入 <b>' + (Math.round(hours * 10) / 10) + '</b> 小时，点格子看当天';
      tip.innerHTML = baseTip;
    }
    function pop() {
      if (!canAnim()) return;
      cells.forEach(function (c, i) {
        if (c.classList.contains('fut')) return;
        var w = Math.floor(i / 7), d = i % 7;
        c.animate([{ transform: 'scale(0)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: POP.duration, easing: POP.easing, delay: w * 30 + d * 10, fill: 'backwards' });
      });
    }
    function onClick(e) {
      var c = e.target.closest && e.target.closest('.jyh-c'); if (!c || c.classList.contains('fut')) return;
      if (sel) sel.classList.remove('sel');
      if (sel === c) { sel = null; tip.innerHTML = baseTip; return; }
      sel = c; c.classList.add('sel');
      var n = +c.dataset.n, d = byDay[n];
      var txt = c.classList.contains('pre') ? '这天还没开始统计' : st.records == null ? '先选择姓名' : (d && d.s > 0 ? (d.items.length ? esc(d.items.join('；')) + (d.h > 0 ? '，计入 ' + (Math.round(d.h * 10) / 10) + ' 小时' : '') : '值了 ' + d.s + ' 班，' + (Math.round(d.h * 10) / 10) + ' 小时') : '没有排班');
      tip.innerHTML = '<b>' + fmt(n) + '</b> · ' + txt;
      if (canAnim()) c.animate([{ transform: 'scale(1.45)' }, { transform: 'none' }], POP);
    }
    grid.addEventListener('click', onClick);

    function update(o) {
      o = o || {};
      if ('weeks' in o) st.weeks = Math.max(4, Math.min(26, +o.weeks || 12));
      if ('since' in o) st.since = o.since || null;
      if ('records' in o) st.records = o.records;
      render();
      if (shown) pop();
    }
    update(opts || {});
    if ('IntersectionObserver' in window) {
      io = new IntersectionObserver(function (es) { if (es[0].isIntersecting && !shown) { shown = true; pop(); io.disconnect(); io = null; } }, { threshold: .35 });
      io.observe(grid);
    } else shown = true;

    return {
      update: update,
      destroy: function () { if (io) io.disconnect(); grid.removeEventListener('click', onClick); el.innerHTML = ''; }
    };
  }
  root.JYHeat = { mount: mount };
})(window);
