// 点阵屏的趣味内容：8 种“内容屏”（和信息屏一起轮播）+ 自动小游戏、像素小剧场（归入小动画）。
// 只用内置内容和日期，不联网、不读写网站数据。
import { YI, JI, FACTS, CHEERS, FACE_SLOTS, SPRING, RIDDLES, DAYS, LOTS, type FaceMood } from './pools';

type Buf = { b: Float32Array; c: Uint8Array };
type Ras = { w: number; h: number; b: Uint8Array; it: number; ib: number };
export type CScreen = { name: string; dur: number; init?: () => void; draw: (B: Buf, t: number) => void };
type TO = { align?: 'left' | 'right' | 'center'; v?: number; reveal?: number | null; glint?: number | null; top?: number; bottom?: number; clip?: [number, number] };
export type Kit = {
  px: (B: Buf, x: number, y: number, c: number, v?: number) => void;
  clr: (B: Buf, x: number, y: number) => void;
  txt: (B: Buf, t: string, size: number, w: number, x: number, y: number, c: number, o?: TO) => number;
  ras: (t: string, size: number, w?: number) => Ras;
  cols: () => number; K: () => number;
  today: () => { date: string; y: number; mo: number; d: number; h: number };
  C: { AMB: number; CY: number; GR: number; PK: number; WH: number; RD: number; VI: number; RB: number };
};

const ROWS = 32, TOP = 2, BOT = 28, GROUND = 29;
const NOSTART = '，。！？、；：”’）》」…%,.!?;:)';
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const ri = (a: number, b: number) => Math.floor(rnd(a, b + 1));
const fill = (s: string) => s.replace(/\{(\d+)-(\d+)\}/g, (_, a, b) => String(ri(+a, +b)));
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const days = (a: string, b: string) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
const mmdd = (date: string) => date.slice(5);
const cn = (date: string) => `${+date.slice(5, 7)}月${+date.slice(8, 10)}日`;

// 不容易重复：每个内容池洗一副“牌”，按顺序发完再洗（记在本机 localStorage，换页面也接着发）
const decks: Record<string, { n: number; o: number[]; p: number }> = {};
function draw1(key: string, n: number) {
  let st = decks[key];
  if (!st) { try { st = JSON.parse(localStorage.getItem('jy_dm_' + key) || 'null'); } catch { /* 无痕模式等 */ } }
  if (!st || st.n !== n || !Array.isArray(st.o) || st.p >= n) {
    const o = [...Array(n).keys()]; for (let i = n - 1; i > 0; i--) { const j = ri(0, i); [o[i], o[j]] = [o[j], o[i]]; }
    st = { n, o, p: 0 };
  }
  const v = st.o[st.p++]; decks[key] = st;
  try { localStorage.setItem('jy_dm_' + key, JSON.stringify(st)); } catch { /* 忽略 */ }
  return v;
}

export function makeContent(k: Kit) {
  const { clr, txt, ras } = k, { AMB, CY, GR, PK, WH, RD, VI, RB } = k.C;
  // 新内容里的点只画在第 1–29 行：第 0 行和第 30–31 行留空，不贴屏幕上下边和圆角
  const px = (B: Buf, x: number, y: number, c: number, v = 1) => { const yy = Math.floor(y); if (yy >= 1 && yy <= GROUND) k.px(B, x, yy, c, v); };
  const COLS = () => k.cols();
  const spr = (B: Buf, rows: string[], x: number, y: number, c: number, v = 1, s = 1) =>
    rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] !== '.') for (let a = 0; a < s; a++) for (let b = 0; b < s; b++) px(B, x + i * s + a, y + j * s + b, r[i] === 'o' ? WH : r[i] === 'r' ? RD : r[i] === 'g' ? GR : r[i] === 'y' ? AMB : r[i] === 'p' ? PK : r[i] === 'c' ? CY : c, v); });
  const rect = (B: Buf, x0: number, y0: number, x1: number, y1: number, c: number, v = 1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) px(B, x, y, c, v); };
  const line = (B: Buf, x0: number, y0: number, x1: number, y1: number, c: number, v = 1) => { const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))); for (let i = 0; i <= n; i++) px(B, Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), c, v); };
  const circle = (B: Buf, cx: number, cy: number, r: number, c: number, v = 1) => { const n = Math.ceil(r * 8); for (let i = 0; i < n; i++) { const a = i / n * 6.2832; px(B, Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), c, v); } };
  const disc = (B: Buf, cx: number, cy: number, rx: number, ry: number, c: number, v = 1) => { for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) px(B, x, y, c, v); };
  const twinkle = (B: Buf, t: number, seed: number, n: number, x0: number, x1: number, y0: number, y1: number, c = WH) => {
    for (let i = 0; i < n; i++) { const h = hash(seed + ':' + i), x = x0 + h % Math.max(1, x1 - x0), y = y0 + (h >>> 8) % Math.max(1, y1 - y0), ph = ((t / 90 + (h >>> 16)) % 24);
      if (ph < 6) { const v = ph < 3 ? ph / 3 : (6 - ph) / 3; px(B, x, y, c, v); if (ph > 2 && ph < 4) { px(B, x - 1, y, c, v * .5); px(B, x + 1, y, c, v * .5); px(B, x, y - 1, c, v * .5); px(B, x, y + 1, c, v * .5); } } }
  };

  /* ---------- 排版：按点阵宽度折行，每页两行，超过两行就竖向翻页 ---------- */
  const SZ = 14, WT = 600;
  const cw = (ch: string, size: number, w: number) => Math.max(1, ras(ch, size, w).w - 1);
  // 折行的最小单位：一个汉字或标点；连续的英文、数字（含 % ℃ . ）算一个整体，不拆开
  // 有中文分词（Intl.Segmenter）就按词折行，不把一个词拆到两行；没有就按字
  const SEG: { segment: (t: string) => Iterable<{ segment: string }> } | null = (() => { try { const S = (Intl as any).Segmenter; return S ? new S('zh', { granularity: 'word' }) : null; } catch { return null; } })();
  const charTokens = (text: string) => text.match(/[A-Za-z0-9.%℃+\-]+|\s+|./gu) || [];
  const tokens = (text: string): string[] => {
    if (!SEG) return charTokens(text);
    const out: string[] = []; for (const { segment } of SEG.segment(text)) { if ([...segment].length > 4 && /[\u4e00-\u9fff]/.test(segment)) out.push(...[...segment]); else out.push(segment); } // 太长的“词”还是按字拆
    return out;
  };
  const tw = (tk: string, size: number, w: number) => tk.length === 1 ? cw(tk, size, w) : Math.max(1, ras(tk, size, w).w - 1);
  const BREAK = '，。！？；：、,!?;:';
  // 贪心折行；行首不放标点
  function greedy(text: string, maxW: number, size: number, w: number): string[] {
    const out: string[] = []; let cur: string[] = [], cwid = 0;
    for (const tk of tokens(text)) {
      const wd = tw(tk, size, w);
      if (cur.length && cwid + wd > maxW) {
        if (NOSTART.includes(tk[0]) && cur.length > 1) { const last = cur.pop()!; out.push(cur.join('')); cur = [last, tk]; cwid = tw(last, size, w) + wd; continue; }
        const carry: string[] = []; while (cur.length > 1 && '“‘（《「'.includes(cur[cur.length - 1])) carry.unshift(cur.pop()!); // 行尾不放左引号、左括号
        out.push(cur.join('')); cur = carry; cwid = carry.reduce((a, c) => a + tw(c, size, w), 0); if (/^\s+$/.test(tk) && !cur.length) continue;
      }
      cur.push(tk); cwid += wd;
    }
    if (cur.length) out.push(cur.join(''));
    return out.map(s => s.trim()).filter(Boolean);
  }
  // 折行：先看能不能都在标点后断开（行数不增加就用它）；不行就均衡折行，几行尽量一样长，不会剩一个字单独一行
  function wrap(text: string, maxW: number, size = SZ, w = WT): string[] {
    const base = greedy(text, maxW, size, w); if (base.length < 2) return base;
    const segs: string[] = []; let buf = '';
    for (const tk of tokens(text)) { buf += tk; if (BREAK.includes(tk)) { segs.push(buf); buf = ''; } } if (buf) segs.push(buf);
    if (segs.length > 1) {
      const lines: string[] = []; let cur = '', ok = true;
      for (const sg of segs) { const t2 = cur + sg; if (ras(t2.trim(), size, w).w - 1 <= maxW) cur = t2; else { if (cur) lines.push(cur.trim()); cur = sg; if (ras(sg.trim(), size, w).w - 1 > maxW) { ok = false; break; } } }
      if (ok && cur) lines.push(cur.trim());
      if (ok && lines.length <= base.length && lines.every(l => [...l].length >= 3)) return lines; // 不让某一行只剩一两个字
    }
    let lo = Math.floor(maxW / 2), hi = maxW, best = base;
    while (lo < hi) { const mid = (lo + hi) >> 1, r = greedy(text, mid, size, w); if (r.length <= base.length) { best = r; hi = mid; } else lo = mid + 1; }
    return best;
  }
  type Page = { lines: string[]; dur: number; size: number; c: number };
  const pageDur = (lines: string[]) => Math.max(2300, Math.min(4300, 1500 + 150 * lines.join('').length));
  function paginate(text: string, c: number, size = SZ, maxW = COLS() - 8): Page[] {
    let L = wrap(text, maxW, size); const pages: Page[] = [];
    if (L.length > 2 && size > 13) { const L2 = wrap(text, maxW, size - 1); if (L2.length <= 2) { L = L2; size -= 1; } } // 两行放不下时，小一号能放下就用小一号
    for (let i = 0; i < L.length; i += 2) { const lines = L.slice(i, i + 2); pages.push({ lines, dur: pageDur(lines), size, c }); }
    return pages;
  }
  // 画一页：一行时上下居中；两行时第一行顶在第 2 行、第二行底在第 28 行。整块水平居中，逐列点亮
  function drawPage(B: Buf, pg: Page, lt: number, x0 = 0, x1 = COLS()) {
    const ws = pg.lines.map(s => ras(s, pg.size, WT).w), maxw = Math.max(...ws), x = Math.round(x0 + (x1 - x0 - maxw) / 2), rv = x + lt * .16 * k.K();
    if (pg.lines.length === 1) { const r = ras(pg.lines[0], pg.size, WT); txt(B, pg.lines[0], pg.size, WT, x, 0, pg.c, { top: Math.round((ROWS - (r.ib - r.it + 1)) / 2), reveal: rv }); }
    else { txt(B, pg.lines[0], pg.size, WT, x, 0, pg.c, { top: TOP, reveal: rv }); txt(B, pg.lines[1], pg.size, WT, x, 0, pg.c, { bottom: BOT, reveal: rv }); }
  }
  // 开场小标题（图标 + 字），约 1 秒
  const INTRO = 1000;
  function drawIntro(B: Buf, t: number, label: string, c: number, icon?: (B: Buf, x: number, y: number, t: number) => number) {
    const lw = ras(label, 16, 700).w, iw = icon ? 16 : 0, x = Math.round((COLS() - lw - iw) / 2);
    if (icon) icon(B, x, 0, t);
    const r = ras(label, 16, 700); txt(B, label, 16, 700, x + iw, 0, c, { top: Math.round((ROWS - (r.ib - r.it + 1)) / 2), reveal: x + iw + t * .2 * k.K() });
  }
  // 按页播放：先开场，再逐页
  function playPages(B: Buf, t: number, pages: Page[], intro: number, introFn?: (B: Buf, t: number) => void) {
    if (t < intro) { introFn?.(B, t); return -1; }
    let lt = t - intro;
    for (let i = 0; i < pages.length; i++) { if (lt < pages[i].dur || i === pages.length - 1) { drawPage(B, pages[i], lt); return i; } lt -= pages[i].dur; }
    return -1;
  }
  const total = (pages: Page[], intro: number) => intro + pages.reduce((a, p) => a + p.dur, 0) + 300;

  /* ---------- 小图标 ---------- */
  const BULB = ['.ooo.', 'oyyyo', 'oyyyo', 'oyyyo', '.oyo.', '.ccc.', '.ccc.'];
  const iconBulb = (B: Buf, x: number, _y: number, t: number) => { spr(B, BULB, x, 9, AMB, 1, 2); if (((t / 300) | 0) % 2) { px(B, x - 2, 8, AMB, .7); px(B, x + 11, 8, AMB, .7); px(B, x + 5, 6, AMB, .7); } return 14; };
  const iconQ = (B: Buf, x: number, _y: number, t: number) => { const r = ras('?', 20, 800); txt(B, '?', 20, 800, x + 2, 0, PK, { top: 6 + Math.round(Math.sin(t / 150)), v: 1 }); return r.w; };
  const iconStar = (B: Buf, x: number, _y: number, t: number) => { const cx = x + 6, cy = 15, s = 1 + .3 * Math.sin(t / 160); for (let a = 0; a < 5; a++) { const an = a / 5 * 6.283 - 1.57; line(B, cx, cy, cx + Math.cos(an) * 6 * s, cy + Math.sin(an) * 6 * s, AMB); } px(B, cx, cy, WH); return 14; };
  const iconCal = (B: Buf, x: number) => { rect(B, x, 8, x + 11, 9, RD); for (let y = 10; y <= 21; y++) { px(B, x, y, WH, .8); px(B, x + 11, y, WH, .8); } rect(B, x, 21, x + 11, 21, WH, .8); px(B, x + 3, 7, WH); px(B, x + 8, 7, WH); for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) rect(B, x + 2 + i * 3, 13 + j * 4, x + 3 + i * 3, 14 + j * 4, AMB, .8); return 14; };

  /* ================= 1. 值班黄历（按日期固定） ================= */
  const almanac: CScreen = { name: '黄历', dur: 6200, draw(B, t) {
    const td = k.today(), h = hash(td.date);
    if (t < INTRO) { drawIntro(B, t, '今日值班黄历', AMB, (B2, x) => iconCal(B2, x)); return; }
    const lt = t - INTRO, two = COLS() >= 150; // 宽屏放两条
    const pick = (arr: string[], s: number, n: number) => { const a = [arr[s % arr.length]]; if (n > 1) { let j = (s >>> 7) % arr.length; if (arr[j] === a[0]) j = (j + 1) % arr.length; a.push(arr[j]); } return a.join(' · '); };
    const rows: Array<[string, number, string, number]> = [['宜', GR, pick(YI, h, two ? 2 : 1), 2], ['忌', RD, pick(JI, h >>> 3, two ? 2 : 1), 16]];
    rows.forEach(([ch, col, item, y0], n) => {
      const on = lt > n * 350; if (!on) return;
      const bx = 3, r = ras(ch, 11, 800);
      rect(B, bx, y0, bx + 13, y0 + 12, col);
      const gx = bx + Math.round((14 - r.w) / 2), gy = y0 + Math.round((13 - (r.ib - r.it + 1)) / 2) - r.it;
      for (let j = 0; j < r.h; j++) for (let i = 0; i < r.w; i++) if (r.b[j * r.w + i]) clr(B, gx + i, gy + j);
      txt(B, item, SZ, WT, bx + 19, 0, n ? AMB : WH, { top: y0, reveal: bx + 19 + (lt - n * 350) * .16 * k.K() });
    });
  } };

  /* ================= 2. 冷知识 / 3. 随机鼓励 ================= */
  let factPages: Page[] = [];
  const fact: CScreen = { name: '冷知识', dur: 6000, init() { factPages = paginate(FACTS[draw1('fact', FACTS.length)], WH); this.dur = total(factPages, INTRO); },
    draw(B, t) { playPages(B, t, factPages, INTRO, (B2, t2) => drawIntro(B2, t2, '冷知识', CY, iconBulb)); } };
  let cheerPages: Page[] = [], cheerC = AMB, cheerSeed = 0;
  const cheer: CScreen = { name: '鼓励', dur: 5000, init() { cheerC = [AMB, PK, GR, CY][ri(0, 3)]; cheerPages = paginate(fill(CHEERS[draw1('cheer', CHEERS.length)]), cheerC, 15); this.dur = total(cheerPages, 0) + 800; cheerSeed = ri(0, 1e6); },
    draw(B, t) { twinkle(B, t, cheerSeed, Math.round(COLS() / 9), 1, COLS() - 1, 1, GROUND, WH); playPages(B, t, cheerPages, 0); } };

  /* ================= 4. 像素表情（按北京时间） ================= */
  let face = FACE_SLOTS[0], faceLines: [string, string] = ['', ''];
  const slotOf = (h: number) => FACE_SLOTS.find(s => (h >= s.from && h < s.to) || (h + 24 >= s.from && h + 24 < s.to)) || FACE_SLOTS[0];
  function drawFace(B: Buf, mood: FaceMood, t: number) {
    const bob = mood === 'sleepy' ? Math.round(Math.sin(t / 500) * 1.2) : mood === 'happy' ? Math.round(Math.abs(Math.sin(t / 220)) * -1.5) : 0;
    const cx = 16, cy = 15 + bob, R = 12;
    disc(B, cx, cy, R, R, AMB, .16); circle(B, cx, cy, R, AMB);
    const eye = (dx: number, kind: string) => { const x = cx + dx, y = cy - 3;
      if (kind === 'open') { rect(B, x - 1, y - 1, x, y, WH); }
      else if (kind === 'blink') { rect(B, x - 1, y, x + 1, y, WH); }
      else if (kind === 'closed') { px(B, x - 2, y - 1, WH); px(B, x - 1, y, WH); px(B, x, y, WH); px(B, x + 1, y, WH); px(B, x + 2, y - 1, WH); }
      else if (kind === 'happy') { px(B, x - 2, y + 1, WH); px(B, x - 1, y, WH); px(B, x, y - 1, WH); px(B, x + 1, y, WH); px(B, x + 2, y + 1, WH); }
      else if (kind === 'half') { rect(B, x - 2, y, x + 2, y, WH); rect(B, x - 1, y + 1, x + 1, y + 1, WH, .5); }
      else if (kind === 'side') { rect(B, x, y - 1, x + 1, y, WH); } };
    const blink = (t % 3200) < 150;
    if (mood === 'yawn') {
      const m = Math.max(0, Math.sin((t % 2600) / 2600 * Math.PI)); eye(-5, 'closed'); eye(5, 'closed');
      disc(B, cx, cy + 5, 2 + m * 1.5, .8 + m * 3.5, WH, .9); disc(B, cx, cy + 5 + m, 1 + m, Math.max(.3, m * 2), RD, 1);
      if (m > .6) px(B, cx + 8, cy - 1 + Math.round((t % 900) / 300), CY);
    } else if (mood === 'awake' || mood === 'focus') {
      eye(-5, blink ? 'blink' : 'open'); eye(5, blink ? 'blink' : 'open');
      if (mood === 'awake') { for (let i = -4; i <= 4; i++) px(B, cx + i, cy + 4 + Math.round(i * i / 9), WH); px(B, cx - 8, cy + 2, PK, .7); px(B, cx + 8, cy + 2, PK, .7); }
      else { rect(B, cx - 3, cy + 6, cx + 3, cy + 6, WH); line(B, cx - 7, cy - 7, cx - 3, cy - 6, WH, .8); line(B, cx + 3, cy - 6, cx + 7, cy - 7, WH, .8);
        const sy = cy - 9 + ((t / 120) | 0) % 6; px(B, cx + 11, sy, CY); px(B, cx + 11, sy + 1, CY); px(B, cx + 10, sy + 1, CY, .6); }
    } else if (mood === 'hungry') {
      eye(-5, 'side'); eye(5, 'side'); disc(B, cx + 1, cy + 6, 2, 1.6, WH, .9);
      const d = (t % 1400) / 1400; px(B, cx + 3, cy + 8 + Math.round(d * 7), CY, 1 - d * .5); px(B, cx + 3, cy + 7, CY);
      // 想吃的碗
      const bx = cx + R + 4, by = 4; rect(B, bx, by + 4, bx + 8, by + 4, WH, .9); for (let i = 1; i <= 3; i++) rect(B, bx + i - 1, by + 4 + i, bx + 9 - i, by + 4 + i, WH, .9);
      for (let i = 0; i < 3; i++) px(B, bx + 2 + i * 2, by + 2 - Math.round(Math.sin(t / 200 + i)), WH, .6);
    } else if (mood === 'happy') {
      eye(-5, 'happy'); eye(5, 'happy'); disc(B, cx, cy + 5, 4, 2.5, WH, .9); rect(B, cx - 4, cy + 3, cx + 4, cy + 4, AMB, .16);
      rect(B, cx - 9, cy + 1, cx - 7, cy + 2, PK, .8); rect(B, cx + 7, cy + 1, cx + 9, cy + 2, PK, .8);
    } else {
      const asleep = mood === 'asleep'; eye(-5, asleep ? 'closed' : 'half'); eye(5, asleep ? 'closed' : 'half');
      if (asleep) { const b = 1 + ((t % 2000) / 2000) * 3; circle(B, cx + 4, cy + 5, b, CY, .8); } else rect(B, cx - 2, cy + 6, cx + 2, cy + 6, WH);
      for (let i = 0; i < 3; i++) { const p = ((t / 1600 + i / 3) % 1), zx = cx + R + 1 + Math.round(p * 6), zy = cy - 6 - Math.round(p * 9), s = 7 + i * 2;
        if (zy >= 1) txt(B, 'z', s, 700, zx, zy, WH, { v: 1 - p }); }
    }
  }
  const faceScr: CScreen = { name: '表情', dur: 6000, init() { face = slotOf(k.today().h); faceLines = face.lines[ri(0, face.lines.length - 1)]; },
    draw(B, t) { drawFace(B, face.mood, t); const x = 36 + (face.mood === 'hungry' ? 12 : face.mood === 'sleepy' || face.mood === 'asleep' ? 8 : 0), rv = x + t * .14 * k.K();
      txt(B, faceLines[0], SZ, WT, x, 0, WH, { top: 3, reveal: rv }); txt(B, faceLines[1], 13, 600, x, 0, AMB, { bottom: 27, reveal: rv - 20, v: .9 }); } };

  /* ================= 5. 节日倒数 / 节日当天贺图 ================= */
  type Hol = { key: 'xmas' | 'ny' | 'spring'; name: string; date: string };
  function holidays(): Hol[] {
    const { date, y } = k.today(), out: Hol[] = [];
    const nextOf = (f: (yy: number) => string | undefined) => { for (const yy of [y, y + 1]) { const d = f(yy); if (d && d >= date) return d; } return undefined; };
    const x = nextOf(yy => `${yy}-12-25`), n = nextOf(yy => `${yy}-01-01`), s = nextOf(yy => SPRING[yy]);
    if (x) out.push({ key: 'xmas', name: '圣诞', date: x }); if (n) out.push({ key: 'ny', name: '元旦', date: n }); if (s) out.push({ key: 'spring', name: '春节', date: s });
    return out.sort((a, b) => a.date.localeCompare(b.date));
  }
  const TREE = ['......y......', '.....yyy.....', '......g......', '.....ggg.....', '....ggggg....', '...ggggggg...', '....ggggg....', '...ggggggg...', '..ggggggggg..', '.ggggggggggg.', '......y......', '.....yyy.....'];
  const LANTERN = ['.....yyy.....', '......y......', '...rrrrrrr...', '..yyyyyyyyy..', '.rrrrrrrrrrr.', 'rrrrryyrrrrrr', 'rrrryyyyrrrrr', 'rrrrryyrrrrrr', '.rrrrrrrrrrr.', '..yyyyyyyyy..', '...rrrrrrr...', '......y......', '.....yyy.....', '.....y.y.....'];
  const BURST = ['.....y.....', '..y..y..y..', '...y.y.y...', '....yyy....', 'yyyyyoyyyyy', '....yyy....', '...y.y.y...', '..y..y..y..', '.....y.....'];
  const holIcon = (B: Buf, key: Hol['key'], x: number, t: number) => {
    if (key === 'xmas') { spr(B, TREE, x, 4, GR); for (let i = 0; i < 6; i++) { const h = hash('o' + i); if (((t / 250 + i) | 0) % 3) px(B, x + 3 + h % 7, 7 + (h >>> 4) % 6, RB + (h >>> 8) % 12); } }
    else if (key === 'ny') spr(B, BURST, x + 1, 6 + Math.round(Math.sin(t / 300)), AMB);
    else spr(B, LANTERN, x, 3 + Math.round(Math.sin(t / 400)), RD);
  };
  let hols: Hol[] = [], holToday: Hol | null = null, holSeed = 0;
  const holScr: CScreen = { name: '节日', dur: 6000, init() { const all = holidays(), td = k.today().date; holToday = all.find(h => h.date === td) || null; hols = all.filter(h => h.date !== td); this.dur = holToday ? 6500 : Math.max(1, hols.length) * 2400 + 300; holSeed = ri(0, 1e6); },
    draw(B, t) {
      const td = k.today().date;
      if (holToday) { // 节日当天：像素贺图
        const key = holToday.key, msg = key === 'xmas' ? '圣诞快乐' : key === 'ny' ? '新年快乐' : '春节快乐', cx = COLS() / 2;
        if (key === 'xmas') { spr(B, TREE, 4, 2, GR, 1, 2); for (let i = 0; i < 10; i++) { const h = hash('x' + i); if (((t / 200 + i) | 0) % 3) px(B, 8 + h % 16, 8 + (h >>> 4) % 12, RB + (h >>> 8) % 12); }
          for (let i = 0; i < Math.round(COLS() / 6); i++) { const h = hash('s' + i), sy = ((t / 40 + (h >>> 4) % 40) % 34) - 2; px(B, h % COLS(), sy, WH, .55); } }
        else if (key === 'spring') { spr(B, LANTERN, 3, 1 + Math.round(Math.sin(t / 400)), RD, 1, 2); spr(B, LANTERN, COLS() - 30, 1 + Math.round(Math.cos(t / 400)), RD, 1, 2); }
        else { const ph = (t % 1800) / 1800; for (let i = 0; i < 2; i++) { const bx = i ? COLS() - 18 : 6, r = 2 + ph * 9; for (let a = 0; a < 16; a++) px(B, bx + 6 + Math.cos(a / 16 * 6.283 + i) * r, 12 + Math.sin(a / 16 * 6.283 + i) * r * .8, RB + ((a + i * 5) % 12), 1 - ph); } }
        const big = key === 'ny' ? String(+holToday.date.slice(0, 4)) : '';
        if (big) txt(B, big, 15, 800, cx, 0, AMB, { align: 'center', top: TOP, reveal: t * .16 * k.K() });
        const r = ras(msg, 16, 800); txt(B, msg, 16, 800, cx, 0, key === 'spring' ? AMB : RD, { align: 'center', ...(big ? { bottom: BOT } : { top: Math.round((ROWS - (r.ib - r.it + 1)) / 2) }), glint: t > 1200 ? ((t - 1200) % 2000) * .1 - 10 : null });
        return;
      }
      if (!hols.length) return;
      const i = Math.min(hols.length - 1, Math.floor(t / 2400)), lt = t - i * 2400, h = hols[i], n = days(td, h.date), rv = 18 + lt * .16 * k.K();
      holIcon(B, h.key, 3, t);
      twinkle(B, t, holSeed + i, 4, 18, COLS() - 2, 1, GROUND, h.key === 'xmas' ? WH : AMB);
      txt(B, `距${h.name}还有`, SZ, WT, 19, 0, CY, { top: TOP, reveal: rv });
      const w = txt(B, String(n), 18, 800, 19, 0, h.key === 'xmas' ? GR : RD, { bottom: BOT, reveal: rv });
      txt(B, '天', SZ, WT, 21 + w, 0, CY, { bottom: BOT, reveal: rv });
      const tw2 = ras('天', SZ, WT).w, dw = ras(cn(h.date), 12, 500).w; // 窄屏放不下就不显示日期
      if (21 + w + tw2 + 6 + dw <= COLS() - 2) txt(B, cn(h.date), 12, 500, COLS() - 2, 0, AMB, { bottom: BOT, align: 'right', v: .55, reveal: rv });
    } };

  /* ================= 7. 猜谜 → 下一屏揭晓 ================= */
  let riddle: [string, string] = RIDDLES[0], qPages: Page[] = [];
  // “（打一字）”当作一个整体：放得下就接在最后一行，放不下就单独一行
  function riddlePages(q: string): Page[] {
    const m = q.match(/（[^）]*）$/), tag = m ? m[0] : '', body = tag ? q.slice(0, -tag.length) : q, maxW = COLS() - 8;
    const L = wrap(body, maxW);
    if (tag) { const last = L[L.length - 1] || ''; if (ras(last + tag, SZ, WT).w <= maxW) L[L.length - 1] = last + tag; else L.push(tag); }
    const pages: Page[] = []; for (let i = 0; i < L.length; i += 2) { const lines = L.slice(i, i + 2); pages.push({ lines, dur: pageDur(lines), size: SZ, c: CY }); }
    return pages;
  }
  const riddleScr: CScreen = { name: '谜语', dur: 6000, init() { riddle = RIDDLES[draw1('riddle', RIDDLES.length)]; qPages = riddlePages(riddle[0]); qPages[qPages.length - 1].dur += 900; this.dur = total(qPages, INTRO); },
    draw(B, t) { const i = playPages(B, t, qPages, INTRO, (B2, t2) => drawIntro(B2, t2, '猜猜看', PK, iconQ));
      if (i === qPages.length - 1 && t > this.dur - 1300) { const d = ((t / 200) | 0) % 4; for (let j = 0; j < 3; j++) px(B, COLS() - 8 + j * 2, GROUND, PK, j < d ? 1 : .2); } } };
  let ansSeed = 0;
  const answerScr: CScreen = { name: '谜底', dur: 4600, init() { ansSeed = ri(0, 1e6); }, draw(B, t) {
    const a = riddle[1], size = [...a].length > 3 ? 18 : 22, r = ras(a, size, 800);
    txt(B, '谜底', 13, 600, 4, 0, PK, { top: TOP, v: .85 });
    const x = Math.round((COLS() - r.w) / 2), y = Math.round((ROWS - (r.ib - r.it + 1)) / 2) + 1;
    const pop = Math.min(1, t / 260); txt(B, a, size, 800, x, 0, AMB, { top: y, v: pop, glint: t > 500 ? ((t - 500) % 1800) * .12 - 8 : null });
    if (t < 900) for (let i = 0; i < 14; i++) { const an = i / 14 * 6.283, rr = 6 + t * .03; px(B, COLS() / 2 + Math.cos(an) * rr * 2.2, 15 + Math.sin(an) * rr * .7, RB + i % 12, 1 - t / 900); }
    twinkle(B, t, ansSeed, 6, 2, COLS() - 2, 2, GROUND, AMB);
  } };

  /* ================= 8. 今天是什么日子 ================= */
  type DayPage = { label: string; text: string; c: number; card?: string[] };
  let dayPages: Array<{ label: string; pg: Page }> = [];
  const dayScr: CScreen = { name: '今天', dur: 6000, init() {
    const td = k.today(), md = mmdd(td.date), list: DayPage[] = [];
    for (const e of DAYS.filter(e => e.d === md)) list.push(e.y ? { label: `${e.y}年的今天`, text: e.t, c: WH } : { label: '今天是', text: e.t, c: AMB });
    if (!list.length) { // 今天没有条目：找最近的下一个
      for (let i = 1; i <= 366; i++) { const dd = new Date(Date.parse(td.date + 'T00:00:00Z') + i * 864e5).toISOString().slice(0, 10), m = mmdd(dd), es = DAYS.filter(e => e.d === m);
        if (es.length) { const e = es[ri(0, es.length - 1)]; list.push(e.y ? { label: '', card: [`${i}天后 · ${cn(dd)}`, `${e.y}年的这一天`], text: e.t, c: WH } : { label: `${i}天后 · ${cn(dd)}`, text: e.t, c: AMB }); break; } }
    }
    // 正文一行放得下：上面标签、下面正文；放不下：先一页标签，再按两行一页放正文（不把词拆到三页）
    dayPages = [];
    for (const p of list.slice(0, 3)) {
      const L = wrap(p.text, COLS() - 8);
      if (p.card) { dayPages.push({ label: '', pg: { lines: p.card, dur: 2000, size: 13, c: CY } });
        for (let q = 0; q < L.length; q += 2) { const lines = L.slice(q, q + 2); dayPages.push({ label: '', pg: { lines, dur: pageDur(lines) + 300, size: SZ, c: p.c } }); } }
      else if (L.length === 1) dayPages.push({ label: p.label, pg: { lines: L, dur: Math.max(2800, 1600 + 170 * L[0].length), size: SZ, c: p.c } });
      else { dayPages.push({ label: '', pg: { lines: [p.label], dur: 1500, size: SZ, c: CY } });
        for (let q = 0; q < L.length; q += 2) { const lines = L.slice(q, q + 2); dayPages.push({ label: '', pg: { lines, dur: pageDur(lines) + 300, size: SZ, c: p.c } }); } }
    }
    this.dur = dayPages.reduce((a, p) => a + p.pg.dur, 0) + 300;
  }, draw(B, t) {
    let lt = t; for (let i = 0; i < dayPages.length; i++) { const p = dayPages[i]; if (lt < p.pg.dur || i === dayPages.length - 1) {
      if (!p.label) { drawPage(B, p.pg, lt); return; }
      txt(B, p.label, 13, 600, 4, 0, CY, { top: TOP, reveal: 4 + lt * .2 * k.K(), v: .9 });
      const w = ras(p.pg.lines[0], SZ, WT).w; txt(B, p.pg.lines[0], SZ, WT, Math.max(4, Math.round((COLS() - w) / 2)), 0, p.pg.c, { bottom: BOT, reveal: 4 + lt * .16 * k.K() });
      return; } lt -= p.pg.dur; }
  } };

  /* ================= 10. 随机抽签（竖向滚动后停住） ================= */
  let lot = LOTS[0], reel: string[] = [], lotSeed = 0;
  const ROLL = 2600;
  const lotScr: CScreen = { name: '抽签', dur: 6200, init() { lot = LOTS[draw1('lot', LOTS.length)]; reel = Array.from({ length: 13 }, () => LOTS[ri(0, LOTS.length - 1)].r); reel.push(lot.r); lotSeed = ri(0, 1e6); },
    draw(B, t) {
      const H = 17, y0 = 2, y1 = 18, p = Math.min(1, t / ROLL), e = 1 - Math.pow(1 - p, 3), pos = e * (reel.length - 1), base = Math.floor(pos), frac = pos - base;
      // 两侧的签框和指示箭头
      const maxw = Math.max(...reel.map(s => ras(s, 15, 800).w)), bx0 = Math.round((COLS() - maxw) / 2) - 8, bx1 = Math.round((COLS() + maxw) / 2) + 7;
      for (let y = y0; y <= y1; y++) { px(B, bx0, y, AMB, .5); px(B, bx1, y, AMB, .5); }
      for (let j = 0; j < 3; j++) { px(B, bx0 + 2 + j, 10 - j + 0, AMB, .8); px(B, bx0 + 2 + j, 10 + j - 0, AMB, .8); px(B, bx1 - 2 - j, 10 - j, AMB, .8); px(B, bx1 - 2 - j, 10 + j, AMB, .8); }
      for (let n = 0; n <= 1; n++) { const s = reel[Math.min(reel.length - 1, base + n)], r = ras(s, 15, 800), yy = y0 + Math.round((H - (r.ib - r.it + 1)) / 2) - r.it + Math.round((n - frac) * H);
        const done = p >= 1, c = done ? (lot.hot ? RD : AMB) : WH;
        txt(B, s, 15, 800, COLS() / 2, yy, c, { align: 'center', clip: [y0 + 1, y1 - 1], v: done ? 1 : .85, glint: done && t > ROLL + 300 ? ((t - ROLL - 300) % 1700) * .12 - 8 : null }); }
      if (p < 1 && ((t / 60) | 0) % 2) { px(B, bx0 + 1, y0, WH, .6); px(B, bx1 - 1, y1, WH, .6); }
      if (p >= 1) {
        const lt = t - ROLL;
        txt(B, lot.s, 13, 600, COLS() / 2, 0, CY, { align: 'center', bottom: BOT, reveal: Math.round((COLS() - ras(lot.s, 13, 600).w) / 2) + lt * .14 * k.K() });
        if (lt < 900) for (let i = 0; i < 18; i++) { const an = i / 18 * 6.283, rr = lt * .045; px(B, COLS() / 2 + Math.cos(an) * rr * 2.4, 10 + Math.sin(an) * rr * .8, RB + i % 12, 1 - lt / 900); }
        twinkle(B, t, lotSeed, 5, 2, COLS() - 2, 1, 20, AMB);
      }
    } };

  /* ================= 6. 自动小游戏（归入小动画） ================= */
  type Brk = { x: number; y: number; c: number; on: boolean };
  const bk = { bricks: [] as Brk[], bx: 0, by: 0, vx: 0, vy: 0, pad: 0, parts: [] as Array<{ x: number; y: number; vx: number; vy: number; l: number; c: number }>, score: 0 };
  const breakout: CScreen = { name: '打砖块', dur: 6000, init() {
    bk.bricks = []; const n = Math.floor((COLS() - 4) / 8);
    for (let r = 0; r < 4; r++) for (let i = 0; i < n; i++) bk.bricks.push({ x: 2 + i * 8 + ((COLS() - 4 - n * 8) >>> 1), y: 2 + r * 3, c: RB + ((r * 3 + i) % 12), on: true });
    bk.pad = COLS() / 2; bk.bx = COLS() / 2; bk.by = GROUND - 2; const a = rnd(-.9, -.5) * (Math.random() < .5 ? -1 : 1); bk.vx = Math.sin(a) * .075; bk.vy = -Math.cos(a) * .075; bk.parts = []; bk.score = 0;
  }, draw(B, t) {
    if (t > 250) for (let s = 0; s < 4; s++) { // 每帧分 4 小步，碰撞更准
      bk.bx += bk.vx * 4; bk.by += bk.vy * 4;
      if (bk.bx < 1) { bk.bx = 1; bk.vx *= -1; } if (bk.bx > COLS() - 2) { bk.bx = COLS() - 2; bk.vx *= -1; } if (bk.by < 1) { bk.by = 1; bk.vy *= -1; }
      if (bk.by >= GROUND - 1 && bk.vy > 0) { bk.by = GROUND - 1; const off = (bk.bx - bk.pad) / 7, sp = Math.hypot(bk.vx, bk.vy); bk.vx = Math.max(-.85, Math.min(.85, off * .8 + rnd(-.15, .15))) * sp; bk.vy = -Math.sqrt(Math.max(.0001, sp * sp - bk.vx * bk.vx)); }
      for (const b of bk.bricks) if (b.on && bk.bx >= b.x - .5 && bk.bx <= b.x + 6.5 && bk.by >= b.y - .5 && bk.by <= b.y + 1.5) {
        b.on = false; bk.vy *= -1; bk.score++; for (let i = 0; i < 6; i++) bk.parts.push({ x: b.x + rnd(0, 7), y: b.y + 1, vx: rnd(-.03, .03), vy: rnd(-.01, .03), l: 1, c: b.c }); break; }
    }
    const target = bk.bx + (bk.vx > 0 ? 1.5 : -1.5); bk.pad += Math.max(-1.6, Math.min(1.6, target - bk.pad)); bk.pad = Math.max(6, Math.min(COLS() - 7, bk.pad));
    for (const b of bk.bricks) if (b.on) rect(B, b.x, b.y, b.x + 6, b.y + 1, b.c, .9);
    bk.parts = bk.parts.filter(p => { p.x += p.vx * 16; p.y += p.vy * 16; p.vy += .002; p.l -= .03; if (p.y <= GROUND) px(B, p.x, p.y, p.c, p.l); return p.l > 0; });
    rect(B, Math.round(bk.pad) - 6, GROUND, Math.round(bk.pad) + 6, GROUND, WH);
    px(B, bk.bx, bk.by, WH); px(B, bk.bx - bk.vx * 12, bk.by - bk.vy * 12, AMB, .5);
  } };
  const pg = { lx: 0, ly: 0, ry: 0, bx: 0, by: 0, vx: 0, vy: 0, sl: 0, sr: 0, wait: 0 };
  const serve = (dir: number, t: number) => { pg.bx = COLS() / 2; pg.by = rnd(8, 22); pg.vx = .07 * dir; pg.vy = rnd(-.035, .035); pg.wait = t + 450; };
  const pong: CScreen = { name: '乒乓', dur: 6200, init() { pg.ly = pg.ry = 15; pg.sl = pg.sr = 0; serve(Math.random() < .5 ? -1 : 1, 0); }, draw(B, t) {
    const L = 3, Rr = COLS() - 4, H = 3; // 挡板半高 3
    if (t > pg.wait) {
      pg.bx += pg.vx * 16; pg.by += pg.vy * 16;
      if (pg.by < 2) { pg.by = 2; pg.vy *= -1; } if (pg.by > GROUND) { pg.by = GROUND; pg.vy *= -1; }
      if (pg.vx < 0 && pg.bx <= L + 1 && pg.bx > L - 1 && Math.abs(pg.by - pg.ly) <= H + .5) { pg.bx = L + 1; pg.vx = Math.abs(pg.vx) * 1.04; pg.vy = (pg.by - pg.ly) / H * .05; }
      if (pg.vx > 0 && pg.bx >= Rr - 1 && pg.bx < Rr + 1 && Math.abs(pg.by - pg.ry) <= H + .5) { pg.bx = Rr - 1; pg.vx = -Math.abs(pg.vx) * 1.04; pg.vy = (pg.by - pg.ry) / H * .05; }
      if (pg.bx < -2) { pg.sr++; serve(-1, t); } if (pg.bx > COLS() + 1) { pg.sl++; serve(1, t); }
    }
    // 两边自动接球，右边稍慢一点，偶尔会丢分
    const follow = (y: number, sp: number, coming: boolean) => { const tgt = coming ? pg.by : 15; return y + Math.max(-sp, Math.min(sp, tgt - y)); };
    pg.ly = Math.max(2 + H, Math.min(GROUND - H, follow(pg.ly, .55, pg.vx < 0))); pg.ry = Math.max(2 + H, Math.min(GROUND - H, follow(pg.ry, .42, pg.vx > 0)));
    for (let y = 2; y <= GROUND; y += 3) px(B, COLS() / 2, y, WH, .25);
    rect(B, L - 1, Math.round(pg.ly) - H, L, Math.round(pg.ly) + H, CY); rect(B, Rr, Math.round(pg.ry) - H, Rr + 1, Math.round(pg.ry) + H, PK);
    txt(B, String(pg.sl), 13, 800, COLS() / 2 - 6, 0, CY, { align: 'right', top: TOP, v: .5 }); txt(B, String(pg.sr), 13, 800, COLS() / 2 + 6, 0, PK, { top: TOP, v: .5 });
    if (t > pg.wait || ((t / 120) | 0) % 2) { px(B, pg.bx, pg.by, WH); px(B, pg.bx + 1, pg.by, WH, .7); }
  } };

  /* ================= 9. 像素小剧场（归入小动画） ================= */
  // 小人：7×10 的模板放大 2 倍，脚踩第 29 行
  const MAN = ['..ooo..', '..ooo..', '...c...', '.ccccc.', 'c.ccc.c', 'c.ccc.c', '..ccc..'];
  const LEGS = [['..c.c..', '..c.c..', '.cc.cc.'], ['..c.c..', '.c...c.', 'cc...cc'], ['..c.c..', '..cc...', '.cc.cc.']];
  const man = (B: Buf, x: number, f: number, v = 1) => { const y = GROUND - 19; spr(B, MAN, x, y, CY, v, 2); spr(B, LEGS[f % LEGS.length], x, y + 14, CY, v, 2); };
  let dirt: Array<{ x: number; on: boolean; c: number }> = [], dust: Array<{ x: number; y: number; vx: number; vy: number; l: number }> = [];
  const sweep: CScreen = { name: '扫地', dur: 5800, init() { dirt = Array.from({ length: Math.round(COLS() / 5) }, () => ({ x: ri(24, COLS() - 6), on: true, c: Math.random() < .5 ? AMB : WH })); dust = []; },
    draw(B, t) {
      const x = Math.round(Math.min(COLS() - 26, 2 + t / 4300 * (COLS() - 28))), walking = t < 4300, f = walking ? ((t / 160) | 0) : 0;
      rect(B, 0, GROUND + 0, COLS() - 1, GROUND, AMB, .12);
      for (const d of dirt) if (d.on) px(B, d.x, GROUND, d.c, .8);
      man(B, x, f);
      const hx = x + 13, hy = GROUND - 11, sway = Math.round(Math.sin(t / 130) * 3), headX = hx + 8 + sway;
      line(B, hx, hy, headX, GROUND - 2, AMB); rect(B, headX - 2, GROUND - 1, headX + 2, GROUND - 1, AMB); for (let i = -2; i <= 2; i += 2) px(B, headX + i, GROUND, AMB, .8);
      for (const d of dirt) if (d.on && Math.abs(d.x - headX) <= 2) { d.on = false; for (let i = 0; i < 3; i++) dust.push({ x: d.x, y: GROUND - 1, vx: rnd(.01, .05), vy: rnd(-.05, -.02), l: 1 }); }
      dust = dust.filter(p => { p.x += p.vx * 16; p.y += p.vy * 16; p.vy += .001; p.l -= .025; px(B, p.x, p.y, WH, p.l * .6); return p.l > 0; });
      if (t > 4300) { txt(B, '干干净净', SZ, WT, 4, 0, GR, { top: TOP, reveal: 4 + (t - 4300) * .16 * k.K() }); twinkle(B, t, 7, 6, 4, COLS() - 30, 18, GROUND, WH); }
    } };
  let drops: Array<{ x: number; y: number; vx: number; vy: number }> = [], nextDrop = 0;
  const CAN = ['...oooooo', '..o....oo', 'cccccccccc', 'cccccccc..', 'cccccccc..', '.cccccc...'];
  const water: CScreen = { name: '浇花', dur: 6000, init() { drops = []; nextDrop = 0; },
    draw(B, t) {
      const mx = 3; man(B, mx, 0);
      const tilt = t < 600 ? t / 600 : t > 3600 ? Math.max(0, 1 - (t - 3600) / 400) : 1, cx = mx + 14, cy = GROUND - 15 + Math.round(tilt * 2);
      spr(B, CAN, cx, cy, CY); px(B, cx + 10, cy + 2, CY); px(B, cx + 11, cy + 2 + Math.round(tilt), CY);
      const potX = cx + 22;
      if (tilt > .8 && t > nextDrop && t < 3600) { drops.push({ x: cx + 11, y: cy + 3, vx: rnd(.03, .045), vy: rnd(-.005, .01) }); nextDrop = t + 55; }
      drops = drops.filter(d => { d.x += d.vx * 16; d.y += d.vy * 16; d.vy += .0016 * 16 / 16; px(B, d.x, d.y, CY, .9); return d.y < GROUND - 5; });
      for (let y = 0; y < 5; y++) rect(B, potX - 5 + (y >>> 1), GROUND - 4 + y, potX + 5 - (y >>> 1), GROUND - 4 + y, RD, .85);
      const g = Math.max(0, Math.min(1, (t - 800) / 2800)), stem = Math.round(g * 14);
      for (let i = 0; i < stem; i++) px(B, potX + Math.round(Math.sin(i / 3 + t / 600) * .6), GROUND - 5 - i, GR);
      if (stem > 5) { px(B, potX - 1, GROUND - 9, GR); px(B, potX - 2, GROUND - 10, GR); px(B, potX + 1, GROUND - 12, GR); px(B, potX + 2, GROUND - 13, GR); }
      if (t > 3400) { const b = Math.min(1, (t - 3400) / 500), fy = GROUND - 5 - stem, rr = 1 + b * 2.5;
        for (let a = 0; a < 6; a++) disc(B, potX + Math.cos(a / 6 * 6.283 + t / 900) * rr, fy + Math.sin(a / 6 * 6.283 + t / 900) * rr, 1.2, 1.2, PK, b);
        px(B, potX, fy, AMB); px(B, potX + 1, fy, AMB); }
      if (t > 3900) txt(B, '快快长大', SZ, WT, COLS() - 3, 0, GR, { align: 'right', top: TOP, reveal: COLS() - 3 - ras('快快长大', SZ, WT).w + (t - 3900) * .16 * k.K() });
      // 太阳
      const sx = COLS() - 10, sy = 20; disc(B, sx, sy, 3, 3, AMB, .9); for (let a = 0; a < 8; a++) { const an = a / 8 * 6.283 + t / 1500; px(B, sx + Math.cos(an) * 5, sy + Math.sin(an) * 5, AMB, .6); }
    } };
  const alarm: CScreen = { name: '闹钟', dur: 6200, draw(B, t) {
    const bx0 = 3, bx1 = 46, top = GROUND - 4, fs = COLS() < 130 ? 12 : SZ; // 窄屏字小一号，不压到闹钟
    rect(B, bx0, top, bx1, top + 1, WH, .5); px(B, bx0, top + 2, WH, .5); px(B, bx0, GROUND, WH, .5); px(B, bx1, top + 2, WH, .5); px(B, bx1, GROUND, WH, .5); rect(B, bx0, top - 5, bx0, top, WH, .5);
    const sitting = t > 2300, ring = t > 1400 && t < 3300;
    if (!sitting) { disc(B, bx0 + 6, top - 3, 2.5, 2.5, WH); rect(B, bx0 + 3, top - 1, bx0 + 9, top - 1, WH, .5);
      for (let x = bx0 + 10; x < bx1 - 2; x++) { const hgt = 3 + Math.round(Math.sin((x - bx0) / 6) * 1); rect(B, x, top - hgt, x, top - 1, VI, .8); }
      if (t < 1400) for (let i = 0; i < 3; i++) { const p = ((t / 1200 + i / 3) % 1); txt(B, 'z', 7 + i * 2, 700, bx0 + 10 + Math.round(p * 8), top - 10 - Math.round(p * 10), WH, { v: 1 - p }); }
    } else {
      const hy = top - 15 + (t < 2500 ? Math.round((2500 - t) / 40) : 0); disc(B, bx0 + 8, hy, 2.5, 2.5, WH);
      rect(B, bx0 + 7, hy + 3, bx0 + 9, top - 1, CY);
      for (let x = bx0 + 10; x < bx1 - 2; x++) rect(B, x, top - 3, x, top - 1, VI, .8);
      if (t < 3300) { rect(B, bx0 + 8, hy - 12, bx0 + 8, hy - 7, RD); px(B, bx0 + 8, hy - 5, RD); }
      else { const ax = bx0 + 10, ay = hy + 4; line(B, ax, ay, ax + 10 + Math.min(8, (t - 3300) / 40), ay - 2, CY); }
    }
    const nx = bx1 + 6, cxk = nx + 6, cyk = GROUND - 11 + (ring ? (((t / 40) | 0) % 2 ? -1 : 1) : 0), sh = ring ? (((t / 30) | 0) % 2 ? 1 : -1) : 0;
    rect(B, nx, GROUND - 5, nx + 12, GROUND - 5, AMB, .7); rect(B, nx + 1, GROUND - 4, nx + 1, GROUND, AMB, .5); rect(B, nx + 11, GROUND - 4, nx + 11, GROUND, AMB, .5);
    circle(B, cxk + sh, cyk, 4, ring ? RD : AMB); disc(B, cxk + sh - 4, cyk - 4, 1.5, 1.2, ring ? RD : AMB); disc(B, cxk + sh + 4, cyk - 4, 1.5, 1.2, ring ? RD : AMB);
    line(B, cxk + sh, cyk, cxk + sh, cyk - 2, WH); line(B, cxk + sh, cyk, cxk + sh + 2, cyk, WH); px(B, cxk + sh - 3, cyk + 5, AMB); px(B, cxk + sh + 3, cyk + 5, AMB);
    if (ring) { for (let i = 0; i < 3; i++) { const r = 6 + ((t / 90 + i * 3) % 9); for (const a of [-.8, -.4, 0, .4, .8]) px(B, cxk + Math.sin(a) * r, cyk - Math.cos(a) * r * .8, WH, Math.max(0, 1 - (r - 6) / 9)); }
      if (((t / 200) | 0) % 2) txt(B, '铃铃铃！', fs, WT, COLS() - 3, 0, RD, { align: 'right', top: TOP }); }
    if (t > 3500) txt(B, '起床上班！', fs, WT, COLS() - 3, 0, AMB, { align: 'right', top: TOP, reveal: COLS() - 3 - ras('起床上班！', fs, WT).w + (t - 3500) * .16 * k.K() });
  } };

  // 只给测试用：按当前宽度折行
  const wrapNow = (t: string) => wrap(t, COLS() - 8);
  return { wrapNow, content: [almanac, fact, cheer, faceScr, holScr, riddleScr, dayScr, lotScr], riddle: riddleScr, answer: answerScr, games: [breakout, pong], theater: [sweep, water, alarm] };
}
