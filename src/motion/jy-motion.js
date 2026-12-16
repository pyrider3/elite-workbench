/*!
 * 菁英工作台 · 全站动效层  jy-motion v1215-1
 * 零依赖，不改页面结构和配色。只动 transform / opacity（交给 GPU 合成），不在每帧里跑 JS，
 * 所以 iPhone 120Hz 屏上也能跑满。系统「减少动态效果」或关掉动效时，全部直接跳到结果。
 *
 * 用法（在 React 渲染之后调用一次即可，之后自动跟着 DOM 变化工作）：
 *   JYMotion.init({
 *     page:   '.main',                 // 每个页面内容的容器（切换底部 tab 时它的子元素会换）
 *     card:   '.card',                 // 卡片：进场错落浮现、按下回弹
 *     tabbar: '.tabbar',               // 底部 tab 栏（手机）或侧边导航（电脑）
 *     tab:    '.tabbar button',        // 每个 tab
 *     active: '.active',               // 选中的 tab 带的 class（也认 aria-current / aria-selected）
 *     number: '.stat-num',             // 统计大数字：数值变化时从下往上滚入
 *     sheet:  '.sheet, .modal',        // 底部弹层 / 弹窗：出现时弹簧滑入
 *     press:  'button, a, [role=button], .card',  // 按下有回弹的东西
 *     haptic: '.primary, .tabbar button',          // 按下给一下轻震（iPhone 18+ Safari、安卓）
 *     skip:   '.badge, #duty-heat'                 // 自己有动效的区域（工牌、热力日历），这里面不加按下回弹
 *   });
 *   JYMotion.fps(true)    // 左上角显示帧率；也可以在地址后面加 ?fps=1
 *   JYMotion.set('off' | 'auto')   // 关掉 / 恢复动效（存在 localStorage: jy_motion）
 * 选择器都可以省略；省略的那项就不加动效。
 *
 * 站点适配（dj.qnjyxh.xyz）：
 *   - 选中块按 tab 栏的边框内侧定位（减去 clientLeft / clientTop），避免和原来的选中样式差 1px。
 *   - 滚到才浮现的卡片提前 8% 开始动画（原来是进入屏幕 6% 后才开始，会先露出一截再闪一下）。
 *   - 当前页面没有对应 tab 时藏起选中块（原来会停在上一个 tab 下面）。
 */
(function () {
  'use strict';
  if (window.JYMotion) return;
  var root = document.documentElement;
  var mq = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  var pref = lsGet('jy_motion', 'auto');
  var canAnim = typeof Element !== 'undefined' && typeof Element.prototype.animate === 'function';
  function on() { return canAnim && pref !== 'off' && !mq.matches && !document.hidden; }

  /* ---------- 弹簧：模拟阻尼弹簧，转成 CSS linear()，浏览器在合成线程上跑 ---------- */
  function spring(k, c) {
    var dt = 1 / 240, x = 0, v = 0, t = 0, pts = [0];
    while (t < 1.6) { var f = -k * (x - 1) - c * v; v += f * dt; x += v * dt; t += dt; pts.push(x); if (t > 0.08 && Math.abs(x - 1) < 0.001 && Math.abs(v) < 0.02) break; }
    var n = 56, out = [];
    for (var i = 0; i <= n; i++) out.push(+pts[Math.round(i / n * (pts.length - 1))].toFixed(4));
    out[n] = 1;
    return { easing: 'linear(' + out.join(',') + ')', duration: Math.round(t * 1000) };
  }
  var linOK = typeof CSS !== 'undefined' && CSS.supports && CSS.supports('transition-timing-function', 'linear(0, 1)');
  var S = linOK
    ? { snappy: spring(600, 38), bouncy: spring(420, 18), soft: spring(260, 29), pop: spring(720, 22), press: spring(900, 48) }
    : { snappy: { easing: 'cubic-bezier(.2,.9,.25,1.08)', duration: 320 }, bouncy: { easing: 'cubic-bezier(.3,1.5,.5,1)', duration: 520 },
        soft: { easing: 'cubic-bezier(.2,.8,.2,1)', duration: 420 }, pop: { easing: 'cubic-bezier(.3,1.7,.5,1)', duration: 360 }, press: { easing: 'cubic-bezier(.2,.8,.2,1)', duration: 140 } };

  var NOOP = { finished: Promise.resolve(), cancel: function () {}, finish: function () {} };
  function anim(el, frames, o) {
    if (!el || !on()) return NOOP;
    try { var a = el.animate(frames, Object.assign({ fill: 'backwards' }, o)); a.finished.catch(function () {}); return a; } catch (e) { return NOOP; }
  }

  /* ---------- 全局 CSS：去掉点击灰块和 300ms 延迟，滚动更顺 ---------- */
  var css = document.createElement('style'); css.id = 'jym-css';
  css.textContent = [
    'html{-webkit-tap-highlight-color:transparent}',
    'button,a,[role=button],input,select,textarea,label{touch-action:manipulation}',
    '.jym-ind{position:absolute;left:0;top:0;pointer-events:none;border-radius:14px;background:rgba(91,91,240,.10);z-index:0;transform-origin:0 0}',
    '.jym-host>*{position:relative;z-index:1}.jym-host>.jym-ind{position:absolute;z-index:0}',
    '.jym-fps{position:fixed;left:8px;top:calc(env(safe-area-inset-top,0px) + 8px);z-index:2147483647;font:700 11px/1.25 ui-monospace,Menlo,monospace;color:#fff;background:rgba(18,26,58,.86);padding:6px 8px;border-radius:10px;pointer-events:auto;white-space:pre;-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}',
    '.jym-fps b{font-size:15px}.jym-fps .bad{color:#ff8a8a}.jym-fps .ok{color:#9dfbb4}',
    '@media (prefers-reduced-motion:reduce){.jym-ind{transition:none!important}}'
  ].join('\n');
  (document.head || root).appendChild(css);

  /* ---------- 触感：iOS 借 switch 开关的轻震；这次点击不会冒泡到页面，避免误触发「点外面关闭」 ---------- */
  var isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var hapticOn = lsGet('jy_haptics', 'on') !== 'off', lastBuzz = 0, hBox = null;
  function haptic() {
    if (!hapticOn) return;
    var now = performance.now(); if (now - lastBuzz < 60) return; lastBuzz = now;
    try {
      if (!isIOS && navigator.vibrate) { navigator.vibrate(8); return; }
      if (!isIOS) return;
      if (!hBox) {
        hBox = document.createElement('div'); hBox.setAttribute('aria-hidden', 'true'); hBox.style.cssText = 'position:fixed;width:0;height:0;overflow:hidden;opacity:0;pointer-events:none';
        hBox.addEventListener('click', function (e) { e.stopPropagation(); }, true);
        hBox.addEventListener('click', function (e) { e.stopPropagation(); });
        document.body.appendChild(hBox);
      }
      var lb = document.createElement('label'), inp = document.createElement('input');
      inp.type = 'checkbox'; inp.setAttribute('switch', ''); inp.tabIndex = -1; lb.appendChild(inp); hBox.appendChild(lb);
      lb.click(); lb.remove();
    } catch (e) {}
  }

  var C = {}, started = false, mo = null, io = null;
  function q(sel, scope) { if (!sel) return []; try { return [].slice.call((scope || document).querySelectorAll(sel)); } catch (e) { return []; } }
  function is(el, sel) { try { return !!(sel && el && el.matches && el.matches(sel)); } catch (e) { return false; } }
  function up(el, sel) { try { return sel && el && el.closest ? el.closest(sel) : null; } catch (e) { return null; } }

  /* ---------- 1. 按下回弹：按下 0.96，松手弹回；滑动超过 8px 就取消，不影响滚动 ---------- */
  var pressEl = null, pressA = null, px = 0, py = 0;
  function pressDown(e) {
    if (e.button > 0 || !C.press) return;
    if (C.skip && up(e.target, C.skip)) return;
    var el = up(e.target, C.press); if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') return;
    pressEl = el; px = e.clientX; py = e.clientY;
    var big = el.offsetWidth * el.offsetHeight > 60000; // 大卡片按下幅度小一点
    pressA = anim(el, [{ transform: 'scale(1)' }, { transform: 'scale(' + (big ? .985 : .955) + ')' }], { duration: S.press.duration, easing: S.press.easing, fill: 'forwards' });
    if (C.haptic && up(e.target, C.haptic)) haptic();
  }
  function pressMove(e) { if (pressEl && (Math.abs(e.clientX - px) > 8 || Math.abs(e.clientY - py) > 8)) release(true); }
  function release(cancel) {
    var el = pressEl, a = pressA; pressEl = pressA = null; if (!el) return;
    var cur = 'scale(1)'; try { cur = getComputedStyle(el).transform; if (!cur || cur === 'none') cur = 'scale(1)'; } catch (e) {}
    if (a && a.cancel) a.cancel();
    anim(el, [{ transform: cur }, { transform: 'scale(1)' }], cancel ? { duration: S.snappy.duration, easing: S.snappy.easing } : { duration: S.bouncy.duration, easing: S.bouncy.easing });
  }

  /* ---------- 2. tab 指示块：选中块用弹簧滑到新 tab，并按 tab 先后决定页面从左还是右进 ---------- */
  var ind = null, lastTabIdx = -1, dir = 0;
  function tabs() { return q(C.tab); }
  function activeIdx() {
    var t = tabs();
    for (var i = 0; i < t.length; i++) {
      var el = t[i];
      if ((C.active && is(el, C.active)) || el.getAttribute('aria-current') || el.getAttribute('aria-selected') === 'true') return i;
    }
    return -1;
  }
  function placeInd(animate) {
    var bar = q(C.tabbar)[0], t = tabs(), i = activeIdx(); if (!bar) return;
    // 站点适配：当前页面没有对应的 tab（管理工作台、报名、问卷）时藏起选中块，下次出现时直接落位不滑
    if (i < 0) { if (ind) { ind.style.visibility = 'hidden'; delete ind.dataset.x; } lastTabIdx = -1; return; }
    if (ind) ind.style.visibility = '';
    if (!ind || !bar.contains(ind)) {
      if (getComputedStyle(bar).position === 'static') bar.style.position = 'relative';
      bar.classList.add('jym-host'); ind = document.createElement('div'); ind.className = 'jym-ind'; ind.setAttribute('aria-hidden', 'true'); bar.appendChild(ind); // 放在最后，不打乱 React 管的子元素顺序
    }
    var br = bar.getBoundingClientRect(), r = t[i].getBoundingClientRect();
    var x = r.left - br.left - bar.clientLeft + bar.scrollLeft, y = r.top - br.top - bar.clientTop, w = r.width, h = r.height;
    var from = ind.dataset.x != null ? { x: +ind.dataset.x, y: +ind.dataset.y, w: +ind.dataset.w, h: +ind.dataset.h } : null;
    ind.style.width = w + 'px'; ind.style.height = h + 'px'; ind.style.transform = 'translate(' + x + 'px,' + y + 'px)';
    ind.dataset.x = x; ind.dataset.y = y; ind.dataset.w = w; ind.dataset.h = h;
    if (animate && from && (from.x !== x || from.y !== y)) {
      // 只动 transform：先按新尺寸放好，再从旧位置（用 scale 补尺寸差）弹过来，中途拉长一点像果冻
      var sx = from.w / w, sy = from.h / h, mid = (from.x + x) / 2;
      anim(ind, [
        { transform: 'translate(' + from.x + 'px,' + from.y + 'px) scale(' + sx + ',' + sy + ')' },
        { transform: 'translate(' + (mid - w * .1) + 'px,' + y + 'px) scale(1.2,.92)', offset: .38 },
        { transform: 'translate(' + x + 'px,' + y + 'px)' }
      ], { duration: S.bouncy.duration, easing: linOK ? S.snappy.easing : S.bouncy.easing });
    }
    if (lastTabIdx >= 0 && i !== lastTabIdx) dir = i > lastTabIdx ? 1 : -1;
    lastTabIdx = i;
  }

  /* ---------- 3. 换页：新页面的卡片按顺序错落浮现，方向跟着 tab ---------- */
  var seen = typeof WeakSet === 'function' ? new WeakSet() : null, pageTimer = 0;
  function enterPage(container) {
    var kids = C.card ? q(C.card, container) : [].slice.call(container.children);
    var vh = innerHeight, n = 0;
    kids.forEach(function (el) {
      if (seen && seen.has(el)) return; if (seen) seen.add(el);
      var r = el.getBoundingClientRect(); if (r.top > vh || r.bottom < 0) { watch(el); return; } // 屏幕外的等滚到再进
      var d = Math.min(n++, 7) * 32, dx = dir * 18;
      anim(el, [{ opacity: 0, transform: 'translate(' + dx + 'px,14px) scale(.985)' }, { opacity: 1, transform: 'none' }], { duration: S.soft.duration, easing: S.soft.easing, delay: d });
    });
    dir = 0;
  }
  function watch(el) { if (io) io.observe(el); }
  function onSeen(es) {
    var n = 0;
    es.forEach(function (e) {
      if (!e.isIntersecting) return; io.unobserve(e.target);
      anim(e.target, [{ opacity: 0, transform: 'translateY(18px) scale(.985)' }, { opacity: 1, transform: 'none' }], { duration: S.soft.duration, easing: S.soft.easing, delay: Math.min(n++, 5) * 40 });
    });
  }

  /* ---------- 4. 大数字：数值变了就从下往上滚进来（不改文字，React 不受影响） ---------- */
  var numVal = typeof WeakMap === 'function' ? new WeakMap() : null;
  function checkNumbers(scope) {
    if (!C.number || !numVal) return;
    q(C.number, scope).forEach(function (el) {
      var t = el.textContent, old = numVal.get(el); numVal.set(el, t);
      if (old === t) return;
      if (getComputedStyle(el).display === 'inline') el.style.display = 'inline-block'; // inline 元素不能 transform
      var down = old != null && parseFloat(t) < parseFloat(old);
      anim(el, [{ opacity: 0, transform: 'translateY(' + (down ? -.45 : .45) + 'em)' }, { opacity: 1, transform: 'none' }], { duration: S.pop.duration, easing: S.pop.easing });
    });
  }

  /* ---------- 5. 弹层：底部弹层从下弹上来，居中弹窗放大浮现，遮罩淡入 ---------- */
  function enterSheet(el) {
    if (seen && seen.has(el)) return; if (seen) seen.add(el);
    var r = el.getBoundingClientRect(), bottom = r.bottom >= innerHeight - 2 && r.height < innerHeight * .95;
    if (bottom) anim(el, [{ transform: 'translateY(' + Math.min(r.height, innerHeight) + 'px)' }, { transform: 'none' }], { duration: S.snappy.duration, easing: S.snappy.easing });
    else anim(el, [{ opacity: 0, transform: 'scale(.92)' }, { opacity: 1, transform: 'none' }], { duration: S.pop.duration, easing: S.pop.easing });
    var bd = el.previousElementSibling; if (bd && /backdrop|mask|overlay/i.test(bd.className)) anim(bd, [{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' });
  }

  /* ---------- 盯着 DOM：React 换页 / 出弹层 / 数字更新时自动加动效 ---------- */
  var pending = false;
  function flush() {
    pending = false;
    if (C.tab) { var i = activeIdx(); if (i !== lastTabIdx) placeInd(true); }
    q(C.page).forEach(enterPage);
    q(C.sheet).forEach(enterSheet);
    checkNumbers(document);
  }
  function onMut() { if (!pending) { pending = true; (window.requestAnimationFrame || setTimeout)(flush); } }

  function init(cfg) {
    C = Object.assign({ press: 'button, a, [role=button]', skip: '[class*="jyb"], .jyh-grid, input, textarea, select, [data-no-press]' }, cfg || {});
    if (started) { flush(); return api; }
    started = true;
    if ('IntersectionObserver' in window) io = new IntersectionObserver(onSeen, { rootMargin: '0px 0px 8% 0px' });
    addEventListener('pointerdown', pressDown, { passive: true, capture: true });
    addEventListener('pointermove', pressMove, { passive: true, capture: true });
    addEventListener('pointerup', function () { release(false); }, { passive: true, capture: true });
    addEventListener('pointercancel', function () { release(true); }, { passive: true, capture: true });
    addEventListener('scroll', function () { if (pressEl) release(true); }, { passive: true, capture: true });
    addEventListener('resize', function () { placeInd(false); }, { passive: true });
    mo = new MutationObserver(onMut);
    mo.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'aria-current', 'aria-selected'] });
    placeInd(false); lastTabIdx = activeIdx();
    // 首屏：卡片错落浮现
    q(C.page).forEach(enterPage); checkNumbers(document);
    if (/[?&]fps=1/.test(location.search) || lsGet('jy_fps', '') === '1') fps(true);
    return api;
  }

  /* ---------- 帧率表：每秒帧数、最慢一帧、卡顿次数（>34ms 算一次） ---------- */
  var fpsEl = null, fpsRaf = 0;
  function fps(show) {
    if (show === false) { if (fpsEl) fpsEl.remove(); fpsEl = null; cancelAnimationFrame(fpsRaf); lsSet('jy_fps', ''); return; }
    if (fpsEl) return; lsSet('jy_fps', '1');
    fpsEl = document.createElement('div'); fpsEl.className = 'jym-fps'; fpsEl.title = '点一下关闭';
    fpsEl.addEventListener('click', function () { fps(false); });
    document.body.appendChild(fpsEl);
    var last = performance.now(), t0 = last, frames = 0, worst = 0, jank = 0, hz = 60;
    (function tick(now) {
      var d = now - last; last = now; frames++;
      if (d > worst) worst = d; if (d > 34) jank++;
      if (now - t0 >= 1000) {
        var f = Math.round(frames * 1000 / (now - t0)); if (f > hz) hz = f > 90 ? 120 : 60;
        fpsEl.innerHTML = '<b class="' + (f >= hz * .9 ? 'ok' : 'bad') + '">' + f + '</b> fps\n最慢 ' + Math.round(worst) + 'ms · 卡顿 ' + jank;
        frames = 0; worst = 0; t0 = now;
      }
      fpsRaf = requestAnimationFrame(tick);
    })(last);
  }

  function set(p) { pref = p === 'off' ? 'off' : 'auto'; lsSet('jy_motion', pref); root.dataset.jyMotion = pref; }
  function setHaptics(v) { hapticOn = !!v; lsSet('jy_haptics', v ? 'on' : 'off'); }

  var api = { version: 'v1215-1', init: init, fps: fps, set: set, setHaptics: setHaptics, haptic: haptic, anim: anim, spring: S,
    refresh: function () { placeInd(false); flush(); },
    destroy: function () { if (mo) mo.disconnect(); if (io) io.disconnect(); if (ind) ind.remove(); fps(false); started = false; } };
  window.JYMotion = api;
})();
