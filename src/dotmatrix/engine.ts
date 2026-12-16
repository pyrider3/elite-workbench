import { makeContent } from './content';
// 顶部点阵屏：画布引擎（不依赖 React）。移植自“顶部日期卡 · 点阵屏”预览页。
// 行数固定 32，点距按屏幕高度定，列数随宽度变化（最少 112 列），ResizeObserver 跟随宽度。
// 所有日期时间按北京时间；在岗、开门、下一班来自调用方给的实时数据，没有数据的那一屏跳过。

export type DMInfo = {
  mo: number; d: number; wd: string; h: number; mi: number; s: number;
  date: string; y: number; // 北京时间的日期 YYYY-MM-DD 和年份
  week: number;
  door: string | null;
  on: null | { total: number; sites: Array<{ name: string; n: number }> };
  next: null | { start: string; left: number; pct: number | null };
};
type Getter = (now: number) => DMInfo;
type Buf = { b: Float32Array; c: Uint8Array };
type Screen = { name: string; dur: number; ok?: (i: DMInfo) => boolean; init?: () => void; draw: (B: Buf, t: number) => void };

const ROWS = 32, MIN_COLS = 112;
const AMB = 0, CY = 1, GR = 2, PK = 3, WH = 4, RD = 5, VI = 6, RB = 7;
function hsl(h: number, s: number, l: number): [number, number, number] {
  s /= 100; l /= 100; const k = (n: number) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l),
    f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0) * 255 | 0, f(8) * 255 | 0, f(4) * 255 | 0];
}
const PAL: Array<[number, number, number]> = [[255, 168, 58], [88, 206, 255], [90, 235, 140], [255, 112, 176], [255, 236, 200], [255, 84, 70], [170, 140, 255]];
for (let i = 0; i < 12; i++) PAL.push(hsl(i / 12 * 360, 95, 62));

/* 文字栅格化：用系统字体画到小画布上，再按阈值取点（全局缓存） */
type Ras = { w: number; h: number; b: Uint8Array; it: number; ib: number }; // it/ib：实际墨迹的第一行和最后一行
const RC: Record<string, Ras> = {}; let RCN = 0;
export function ras(t: string, size: number, w = 700): Ras {
  const k = t + '|' + size + '|' + w; if (RC[k]) return RC[k];
  if (++RCN > 800) { for (const key in RC) delete RC[key]; RCN = 1; } // 内容多了以后清一次缓存，防止长时间挂着越积越多
  const cv = document.createElement('canvas'), x = cv.getContext('2d');
  if (!x) return RC[k] = { w: t.length * size * .8 | 0, h: size, b: new Uint8Array(0), it: 0, ib: size - 1 };
  const f = `${w} ${size}px -apple-system,"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans SC",sans-serif`;
  x.font = f; const W = Math.ceil(x.measureText(t).width) + 1, H = size + 3; cv.width = W; cv.height = H;
  x.font = f; x.fillStyle = '#fff'; x.textBaseline = 'top'; x.fillText(t, 0, 1);
  const d = x.getImageData(0, 0, W, H).data, b = new Uint8Array(W * H);
  let it = H, ib = -1;
  for (let i = 0; i < W * H; i++) if ((b[i] = d[i * 4 + 3] > 150 ? 1 : 0)) { const r = (i / W) | 0; if (r < it) it = r; if (r > ib) ib = r; }
  if (ib < 0) { it = 0; ib = H - 1; }
  return RC[k] = { w: W, h: H, b, it, ib };
}

const KEY = ["..###.........", "#...#.........", "#.#.##########", "#...#....#.#.#", "..###....#.#.."];
const CHEV = ["#...", "##..", ".##.", "..##", ".##.", "##..", "#..."];
const HEART = [".##.##.", "#######", "#######", ".#####.", "..###..", "...#..."];
const CAT1 = ["..........#...#.", "..........##.##.", "#.........#####.", ".#.......##.#.##", ".#.......#######", "..#########.###.", "..###########...", "..###########...", "...#########....", "...#.#...#.#....", "...#.#...#.#....", "..##.##.##.##..."];
const CAT2 = CAT1.slice(0, 9).concat(["....#.#.#.#.....", "...#...#...#....", "..##..##..##...."]);
const CAT3 = ["..........#...#.", "..........##.##.", "..........#####.", ".........##.#.##", ".#.......#######", "#.#.....##.###..", "#..#..########..", "#...##########..", "..############..", "..############..", "..##.##..##.##..", "................"];
const BIGH = ["..###...###..", ".#####.#####.", "#############", "#############", "#############", ".###########.", "..#########..", "...#######...", "....#####....", ".....###.....", "......#......"];
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const TRS = ['wipe', 'dissolve', 'slide', 'fall'] as const;

export type DMOptions = { reduced: boolean; boot?: boolean; onLabel?: (screenName: string, aria: string) => void };

export function mountDotMatrix(scr: HTMLElement, cv: HTMLCanvasElement, gl: HTMLCanvasElement, getInfo: Getter, opt: DMOptions) {
  const RM = opt.reduced;
  const ctx = cv.getContext('2d'), gctx = gl.getContext('2d');
  let COLS = MIN_COLS, N = COLS * ROWS;
  const mk = (): Buf => ({ b: new Float32Array(N), c: new Uint8Array(N) });
  let T = mk(), A = mk(), Bb = mk(), curV = new Float32Array(N), curC = new Uint8Array(N);
  let RN = new Float32Array(N).map(() => Math.random()), RCOL = new Float32Array(COLS).map(() => Math.random());

  const px = (B: Buf, x: number, y: number, c: number, v = 1) => {
    x |= 0; y |= 0; if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return;
    const i = y * COLS + x; if (v >= B.b[i]) { B.b[i] = v; B.c[i] = c; }
  };
  type TO = { align?: 'left' | 'right' | 'center'; v?: number; reveal?: number | null; glint?: number | null; top?: number; bottom?: number; clip?: [number, number] };
  const txt = (B: Buf, t: string, size: number, w: number, x: number, y: number, c: number, o: TO = {}) => {
    const r = ras(t, size, w); if (o.top != null) y = o.top - r.it; else if (o.bottom != null) y = o.bottom - r.ib; if (o.align === 'right') x -= r.w; if (o.align === 'center') x -= r.w / 2; x |= 0;
    const v = o.v ?? 1;
    for (let j = 0; j < r.h; j++) for (let i = 0; i < r.w; i++) if (r.b[j * r.w + i]) {
      const X = x + i, Y = y + j;
      if (o.reveal != null && X > o.reveal) continue;
      if (o.clip && (Y < o.clip[0] || Y > o.clip[1])) continue;
      let cc = c, vv = v; if (o.glint != null && Math.abs((X + Y * .6) - o.glint) < 2.2) { cc = WH; vv = 1; }
      px(B, X, Y, cc, vv);
    }
    return r.w;
  };
  const clr = (B: Buf, x: number, y: number) => { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < COLS && y < ROWS) B.b[y * COLS + x] = 0; };
  const spr = (B: Buf, rows: string[], x: number, y: number, c: number, v = 1) =>
    rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] === '#') px(B, x + i, y + j, c, v); });

  // 每秒取一次数据（时钟要秒级）
  let infoAt = -1, infoCache: DMInfo | null = null;
  const info = () => { const s = Math.floor(Date.now() / 1000); if (s !== infoAt || !infoCache) { infoAt = s; infoCache = getInfo(Date.now()); } return infoCache; };
  const fmtLeft = (m: number) => m < 60 ? `${m}分钟后` : `${Math.floor(m / 60)}小时${m % 60 ? (m % 60) + '分' : ''}后`;

  /* ================= 信息屏 ================= */
  const TOP = 1, BOT = 29; // 信息屏可用的行：TOP..BOT；第 0 行和第 30–31 行不放内容
  const SC: Screen[] = [
    { name: '日期', dur: 4600, draw(B, t) {
      const n = info(), still = RM, rv = still ? null : t * .13 * K(), gl = still ? null : t > 1200 ? ((t - 1200) % 2400) * .09 - 10 : null;
      txt(B, `${n.mo}月${n.d}日`, 18, 800, 2, 0, AMB, { top: TOP, reveal: rv, glint: gl });
      txt(B, n.wd, 14, 500, COLS - 2, 0, CY, { top: TOP + 1, align: 'right', reveal: rv });
      txt(B, '本学期', 13, 500, 2, 0, AMB, { bottom: BOT, v: .5, reveal: rv });
      const w = txt(B, '周', 13, 500, COLS - 2, 0, CY, { bottom: BOT, align: 'right', v: .8, reveal: rv }), wk = String(n.week), w2 = ras(wk, 15, 800).w;
      txt(B, wk, 15, 800, COLS - 4 - w, 0, WH, { bottom: BOT, align: 'right', reveal: rv });
      txt(B, '第', 13, 500, COLS - 6 - w - w2, 0, CY, { bottom: BOT, align: 'right', v: .8, reveal: rv });
    } },
    { name: '时钟', dur: 4600, draw(B, t) {
      const n = info(), hh = String(n.h).padStart(2, '0'), mm = String(n.mi).padStart(2, '0'), rv = t * .16 * K();
      const dy = TOP + 1 - ras('08', 24, 800).it; // 数字和冒号用同一条基线
      let x = 2; x += txt(B, hh, 24, 800, x, dy, AMB, { reveal: rv });
      if (n.s % 2 === 0 || t < 500) txt(B, ':', 24, 800, x, dy - 1, AMB, { reveal: rv }); x += ras(':', 24, 800).w;
      txt(B, mm, 24, 800, x, dy, AMB, { reveal: rv });
      const gr = n.h < 11 ? '早上好' : n.h < 13 ? '中午好' : n.h < 18 ? '下午好' : '晚上好';
      txt(B, gr, 14, 500, COLS - 2, 0, CY, { top: TOP + 1, align: 'right', reveal: rv });
      txt(B, '北京时间', 13, 500, COLS - 2, 0, AMB, { bottom: BOT - 3, align: 'right', v: .45, reveal: rv });
      const L = Math.round((n.s + (Date.now() % 1000) / 1000) / 60 * (COLS - 4));
      for (let i = 0; i < COLS - 4; i += 2) px(B, 2 + i, BOT, AMB, i < L ? .55 : .08); px(B, 2 + L, BOT, WH, 1);
    } },
    { name: '在岗', dur: 6600, ok: i => !!i.on, draw(B, t) {
      const on = info().on; if (!on) return;
      // 第一页：总人数；之后每个场地一页（场地名用网站实际名称）
      const pages = 1 + on.sites.length, per = this.dur / pages, pg = Math.min(pages - 1, Math.floor(t / per)), lt = t - pg * per, rv = lt * .16 * K();
      const ph = t % 1100, beat = ph < 160 || (ph > 260 && ph < 380);
      for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const dd = Math.abs(i) + Math.abs(j); if (dd <= (beat ? 2 : 1)) px(B, COLS - 7 + i, 8 + j, GR, beat ? 1 : .55); }
      if (pg === 0) {
        const w = txt(B, String(on.total), 26, 800, 3, 0, GR, { top: TOP + 1, reveal: rv });
        txt(B, '人在岗', 14, 500, w + 7, 0, GR, { top: TOP + 2, reveal: rv, v: .9 });
        txt(B, `${on.sites.length}个场地`, 13, 500, w + 7, 0, AMB, { bottom: BOT - 1, reveal: rv, v: .6 });
      } else {
        const st = on.sites[pg - 1];
        txt(B, st.name, 13, 500, 2, 0, AMB, { top: TOP + 1, reveal: rv, v: .85 });
        const w = txt(B, String(st.n), 15, 800, 2, 0, st.n ? GR : WH, { bottom: BOT - 1, reveal: rv, v: st.n ? 1 : .5 });
        txt(B, '人在岗', 13, 500, w + 5, 0, GR, { bottom: BOT - 1, reveal: rv, v: st.n ? .8 : .4 });
        for (let k = 0; k < on.sites.length; k++) px(B, COLS - 4 - (on.sites.length - 1 - k) * 3, BOT - 1, k === pg - 1 ? WH : AMB, k === pg - 1 ? 1 : .3);
      }
    } },
    { name: '开门', dur: 4200, ok: i => !!i.door, draw(B, t) {
      const door = info().door || ''; const rv = t * .14 * K(), bob = Math.round(Math.sin(t / 260) * 1.5);
      KEY.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] === '#') for (let a = 0; a < 2; a++) for (let b2 = 0; b2 < 2; b2++) px(B, 2 + i * 1.4 + a, 9 + bob + j * 2 + b2, AMB, 1); });
      if (((t / 90) | 0) % 16 < 2) px(B, 4, 12 + bob, WH, 1);
      txt(B, '今日开门', 13, 500, 26, 0, AMB, { top: TOP + 1, reveal: rv, v: .7 });
      const nw = txt(B, door, 18, 600, 26, 0, WH, { bottom: BOT - 1, reveal: rv });
      if (26 + nw + 4 < COLS - 22) for (let k = 0; k < 3; k++) { const ph = ((t / 140 | 0) + k) % 3, v = ph === 0 ? 1 : ph === 1 ? .45 : .15; spr(B, CHEV, COLS - 22 + k * 6, 17, CY, v); }
    } },
    { name: '下一班', dur: 4600, ok: i => !!i.next, draw(B, t) {
      const nx = info().next; if (!nx) return; const rv = t * .14 * K();
      const x = 2 + txt(B, '下一班', 13, 500, 2, 0, AMB, { top: TOP + 3, reveal: rv, v: .75 }) + 4; txt(B, nx.start, 18, 800, x, 0, WH, { top: TOP + 1, reveal: rv });
      const lw = txt(B, fmtLeft(nx.left), 13, 500, COLS - 2, 0, CY, { bottom: BOT - 1, align: 'right', reveal: rv });
      if (nx.pct == null) return; // 现在不在任何班次里：不画“当前这班”的进度条
      const x0 = 2, x1 = COLS - 2 - lw - 5, y0 = BOT - 7, y1 = BOT - 1, fill = x0 + Math.min(1, t / 900) * nx.pct * (x1 - x0);
      for (let x2 = x0; x2 <= x1; x2++) { if (x2 > rv) break; px(B, x2, y0, AMB, .35); px(B, x2, y1, AMB, .35); }
      for (let y = y0; y <= y1; y++) { px(B, x0, y, AMB, .35); px(B, x1, y, AMB, .35); }
      for (let y = y0 + 2; y <= y1 - 2; y++) for (let x2 = x0 + 2; x2 < fill; x2++) px(B, x2, y, AMB, ((x2 + y + (t / 70 | 0)) % 6 < 3) ? 1 : .55);
    } },
    { name: '跑马灯', dur: 9000, draw(B, t) {
      const s = `今天也辛苦啦  ★  本学期第${info().week}周  ★  记得按时打卡  ★  明天见  ★`, r = ras(s, 16, 500);
      txt(B, s, 16, 500, COLS - ((t * .035) % (r.w + COLS)), 0, AMB, { top: Math.round((ROWS - (r.ib - r.it + 1)) / 2) });
      const o = (t / 70) | 0; for (let i = 2; i < COLS - 2; i++) { if ((i + o) % 5 === 0) px(B, i, TOP, PK, 1); if ((i - o + 500) % 5 === 0) px(B, i, BOT, CY, 1); }
    } },
  ];

  /* ================= 小动画 ================= */
  const GROUND = 29; // 贴底元素的最低一行，第 30–31 行留给圆角
  type P = { x: number; y: number; vx: number; vy: number; l: number; c: number };
  type R = { x: number; y: number; vy: number; ty: number; c: number };
  const fw = { p: [] as P[], r: [] as R[], nx: 0 };
  const life = { g: new Uint8Array(0), a: new Uint16Array(0), nx: 0, cols: 0 };
  let drops: Array<{ y: number; v: number; on: boolean }> = [];
  const ball = { x: 5, y: 5, vx: .05, vy: .034, tr: [] as Array<{ x: number; y: number; c: number }> };
  const FUN: Screen[] = [
    { name: '烟花', dur: 5200, init() { fw.p = []; fw.r = []; fw.nx = 0; }, draw(B, t) {
      if (t > fw.nx && t < 4200) { fw.r.push({ x: rnd(10, COLS - 10), y: ROWS, vy: rnd(-.045, -.035), ty: rnd(4, 13), c: RB + ((Math.random() * 12) | 0) }); fw.nx = t + rnd(350, 650); }
      const dt = 16;
      fw.r = fw.r.filter(r => { r.y += r.vy * dt; px(B, r.x, r.y, AMB, 1); px(B, r.x, r.y + 1, AMB, .4);
        if (r.y <= r.ty) { for (let k = 0; k < 26; k++) { const a = k / 26 * Math.PI * 2, s = rnd(.012, .03); fw.p.push({ x: r.x, y: r.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s * .8, l: 1, c: r.c }); } return false; } return true; });
      fw.p = fw.p.filter(p => { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += .00012 * dt; p.l -= .012; if (p.l > 0) px(B, p.x, p.y, p.l > .6 ? WH : p.c, Math.min(1, p.l * 1.3)); return p.l > 0; });
    } },
    { name: '生命游戏', dur: 5200, init() { life.cols = COLS; life.g = new Uint8Array(N).map(() => Math.random() < .3 ? 1 : 0); life.a = new Uint16Array(N); life.nx = 0; }, draw(B, t) {
      if (life.cols !== COLS) this.init!();
      if (t > life.nx) { life.nx = t + 110; const g = life.g, n = new Uint8Array(N);
        for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) { let s = 0;
          for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (i || j) s += g[((y + j + ROWS) % ROWS) * COLS + (x + i + COLS) % COLS];
          const k = y * COLS + x; n[k] = (s === 3 || (s === 2 && g[k])) ? 1 : 0; life.a[k] = n[k] ? life.a[k] + 1 : 0; }
        life.g = n; }
      const fade = t > 4400 ? Math.max(0, 1 - (t - 4400) / 700) : 1;
      for (let k = 0; k < N; k++) if (life.g[k]) px(B, k % COLS, k / COLS | 0, life.a[k] < 2 ? CY : life.a[k] < 6 ? VI : AMB, fade);
    } },
    { name: '下雨', dur: 4600, init() { drops = Array.from({ length: COLS }, () => ({ y: rnd(-40, 0), v: rnd(.012, .03), on: Math.random() < .55 })); }, draw(B, t) {
      drops.forEach((d, x) => { if (!d.on) return; d.y += d.v * 16; if (d.y > ROWS + 6 && t < 3800) { d.y = rnd(-10, 0); d.v = rnd(.012, .03); }
        for (let k = 0; k < 6; k++) px(B, x, d.y - k, k ? CY : WH, k ? (1 - k / 6) * .8 : 1); });
      if (t > 1200 && t < 3800) txt(B, '下雨啦，记得带伞', 16, 500, COLS / 2, 9, AMB, { align: 'center', v: .95 });
    } },
    { name: '小猫', dur: 6200, draw(B, t) {
      let x: number, f = 0, sit = false;
      if (t < 2000) { x = -16 + (t / 2000) * (COLS / 2 - 8 + 16); f = ((t / 160) | 0) % 2; } else if (t < 4000) { x = COLS / 2 - 8; sit = true; } else { x = COLS / 2 - 8 + (t - 4000) / 2000 * (COLS / 2 + 24); f = ((t / 160) | 0) % 2; }
      spr(B, sit ? CAT3 : f ? CAT2 : CAT1, x, GROUND - 12, AMB);
      if (sit) { const k = t - 2000, hy = GROUND - 15 - Math.min(8, k / 90); spr(B, HEART, x + 9, hy, PK, k < 1600 ? 1 : Math.max(0, 1 - (k - 1600) / 400));
        if (k > 300) txt(B, '喵～', 13, 700, x - 6, 4, WH, { align: 'right', v: Math.min(1, (k - 300) / 200) }); }
      for (let i = 0; i < COLS; i += 3) px(B, i, GROUND, AMB, .15);
    } },
    { name: '弹球', dur: 5000, init() { Object.assign(ball, { x: 5, y: 5, vx: .05, vy: .034, tr: [] }); }, draw(B, t) {
      const b = ball; b.x += b.vx * 16; b.y += b.vy * 16; if (b.x < 2 || b.x > COLS - 3) b.vx *= -1; if (b.y < 2 || b.y > GROUND - 1) b.vy *= -1; b.y = Math.max(2, Math.min(GROUND - 1, b.y));
      b.x = Math.max(0, Math.min(COLS - 1, b.x));
      b.tr.push({ x: b.x, y: b.y, c: RB + ((t / 90 | 0) % 12) }); if (b.tr.length > 140) b.tr.shift();
      b.tr.forEach((p, i) => px(B, p.x, p.y, p.c, .25 + .75 * i / b.tr.length));
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) px(B, b.x + i, b.y + j, WH, 1);
    } },
    { name: '心跳', dur: 4400, draw(B, t) {
      const ph = t % 900, big = ph < 130 || (ph > 230 && ph < 340), x = 8, y = ROWS / 2 - 6 | 0;
      BIGH.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] === '#') { if (big) { px(B, x + i * 1.2 - 1, y + j * 1.2 - 1, RD, 1); px(B, x + i * 1.2, y + j * 1.2 - 1, RD, 1); } else px(B, x + i, y + j, RD, .85); } });
      txt(B, '今天也加油', 16, 600, 30, 8, WH, { reveal: (t - 300) * .12 * K() });
      const lx = ((t * .05) % (COLS + 20)) - 10;
      for (let i = 0; i < COLS; i++) { const d = i - lx; let yy = GROUND - 6; if (d > 0 && d < 10) yy = GROUND - 6 - [0, 0, -2, 4, -6, 3, 0, 0, 0, 0][d | 0]; px(B, i, yy, RD, Math.max(.15, 1 - Math.abs(d) / 40)); }
    } },
  ];

  /* ---------- 更多小动画（每段 4–6 秒，结尾统一淡出，见 compose） ---------- */
  const st: Record<string, any> = {};
  const DIG = ["###,#.#,#.#,#.#,###", ".#.,##.,.#.,.#.,###", "###,..#,###,#..,###", "###,..#,###,..#,###", "#.#,#.#,###,..#,..#", "###,#..,###,..#,###", "###,#..,###,#.#,###", "###,..#,..#,.#.,.#.", "###,#.#,###,#.#,###", "###,#.#,###,..#,###"].map(s => s.split(','));
  const ROCKET = ["..#..", ".###.", ".#.#.", ".###.", ".###.", "#####", "#.#.#"];
  const FISH1 = ["....###.....", "..#######..#", ".##.######.#", "###########.", ".##########.", "..#######..#", "....###....."];
  const FISH2 = ["....###.....", "..#######...", ".##.######.#", "###########.", ".##########.", "..#######...", "....###....#"];
  const CHECK = ["........#", ".......##", "......##.", "#....##..", "##..##...", ".####....", "..##....."];
  const spr2 = (B: Buf, rows: string[], x: number, y: number, c: number, v = 1) =>
    rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] === '#') for (let a = 0; a < 2; a++) for (let b2 = 0; b2 < 2; b2++) px(B, x + i * 2 + a, y + j * 2 + b2, c, v); });
  const MORE: Screen[] = [
    { name: '贪吃蛇', dur: 5600, init() { st.sn = { body: [{ x: 6, y: 16 }], dir: { x: 1, y: 0 }, food: { x: 30, y: 10 }, grow: 4, nx: 0, eaten: 0 }; }, draw(B, t) {
      const s = st.sn; if (!s) return;
      if (t > s.nx) { s.nx = t + 38; const h = s.body[0], f = s.food;
        // 在三个不掉头的方向里，选离食物最近的（按穿墙后的距离算）
        const wd = (a: number, b: number, n: number) => { const d = Math.abs(a - b); return Math.min(d, n - d); };
        let best = s.dir, bd = Infinity;
        for (const d of [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }]) {
          if (d.x === -s.dir.x && d.y === -s.dir.y) continue;
          const nx = 2 + (h.x - 2 + d.x + (COLS - 4)) % (COLS - 4), ny = 2 + (h.y - 2 + d.y + (GROUND - 1)) % (GROUND - 1), dist = wd(nx, f.x, COLS - 4) + wd(ny, f.y, GROUND - 1) + Math.random() * .3;
          if (dist < bd) { bd = dist; best = d; } }
        s.dir = best;
        const nh = { x: 2 + (h.x - 2 + s.dir.x + (COLS - 4)) % (COLS - 4), y: 2 + (h.y - 2 + s.dir.y + (GROUND - 1)) % (GROUND - 1) }; s.body.unshift(nh); // 只在 2..COLS-3、2..GROUND 里活动
        if (nh.x === f.x && nh.y === f.y) { s.grow += 7; s.eaten++; s.food = { x: (rnd(4, COLS - 4)) | 0, y: (rnd(4, GROUND - 2)) | 0 }; }
        if (s.grow > 0) s.grow--; else s.body.pop(); }
      { const f = s.food; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (!i || !j) px(B, f.x + i, f.y + j, PK, ((t / 200) | 0) % 2 ? 1 : .6); }
      s.body.forEach((p: { x: number; y: number }, i: number) => px(B, p.x, p.y, i ? GR : WH, i ? Math.max(.35, 1 - i / (s.body.length + 6)) : 1));
      txt(B, String(s.eaten), 13, 800, COLS - 3, 1, AMB, { align: 'right', v: .5 });
    } },
    { name: '流星雨', dur: 5200, init() { st.ms = { stars: Array.from({ length: Math.round(COLS / 3) }, () => ({ x: rnd(0, COLS) | 0, y: rnd(0, ROWS) | 0, p: rnd(0, 6) })), m: [], nx: 0 }; }, draw(B, t) {
      const s = st.ms; if (!s) return;
      s.stars.forEach((a: { x: number; y: number; p: number }) => px(B, a.x, a.y, WH, .15 + .25 * (1 + Math.sin(t / 300 + a.p)) / 2));
      if (t > s.nx && t < 4300) { s.m.push({ x: rnd(COLS * .2, COLS + 20), y: rnd(-6, 6), v: rnd(.04, .07), c: Math.random() < .3 ? CY : Math.random() < .5 ? AMB : WH }); s.nx = t + rnd(140, 320); }
      s.m = s.m.filter((m: { x: number; y: number; v: number; c: number }) => { m.x -= m.v * 16; m.y += m.v * 16 * .45;
        for (let k = 0; k < 10; k++) px(B, m.x + k, m.y - k * .45, k ? m.c : WH, k ? (1 - k / 10) * .9 : 1);
        return m.x > -12 && m.y < ROWS + 6; });
    } },
    { name: '数字雨', dur: 5000, init() { st.dr = Array.from({ length: Math.ceil(COLS / 5) }, () => ({ y: rnd(-30, 0), v: rnd(.008, .02), g: Array.from({ length: 5 }, () => (Math.random() * 10) | 0) })); }, draw(B, t) {
      (st.dr || []).forEach((c: { y: number; v: number; g: number[] }, k: number) => {
        if (t < 4000 || c.y < ROWS + 30) c.y += c.v * 16; if (c.y - 30 > ROWS && t < 4000) { c.y = rnd(-12, 0); c.v = rnd(.008, .02); }
        if (Math.random() < .03) c.g[(Math.random() * c.g.length) | 0] = (Math.random() * 10) | 0;
        for (let n = 0; n < c.g.length; n++) { const gy = Math.round(c.y) - n * 6; if (gy < -5 || gy > ROWS) continue;
          spr(B, DIG[c.g[n]], k * 5 + 1, gy, n ? GR : WH, n ? Math.max(.15, 1 - n / 5) : 1); }
      });
    } },
    { name: '彩色波浪', dur: 4600, draw(B, t) {
      for (let x = 0; x < COLS; x++) {
        const c = RB + (((x / 6 + t / 80) | 0) % 12), a = Math.min(1, t / 600);
        const y1 = 16 + Math.sin(x * .11 + t * .004) * 9 * a, y2 = 16 + Math.sin(x * .07 - t * .003 + 1) * 6 * a;
        px(B, x, y1, c, 1); px(B, x, y1 + 1, c, .5); px(B, x, y2, RB + ((c - RB + 6) % 12), .55);
      }
    } },
    { name: '气泡', dur: 4800, init() { st.bb = []; st.bbn = 0; }, draw(B, t) {
      if (t > st.bbn && t < 3800) { st.bb.push({ x: rnd(4, COLS - 4), y: ROWS + 3, r: rnd(1, 3.4), v: rnd(.006, .014), p: rnd(0, 6) }); st.bbn = t + rnd(60, 160); }
      st.bb = st.bb.filter((b: { x: number; y: number; r: number; v: number; p: number; pop?: number }) => {
        if (b.pop != null) { const k = t - b.pop; for (let a = 0; a < 6; a++) px(B, b.x + Math.cos(a) * (b.r + k / 60), b.y + Math.sin(a) * (b.r + k / 60), WH, 1 - k / 250); return k < 250; }
        b.y -= b.v * 16 * (1 + 2 / b.r); const cx = b.x + Math.sin(t / 260 + b.p) * 1.5;
        for (let a = 0; a < 20; a++) px(B, cx + Math.cos(a / 20 * 6.283) * b.r, b.y + Math.sin(a / 20 * 6.283) * b.r, CY, .85);
        px(B, cx - b.r * .4, b.y - b.r * .4, WH, 1);
        if (b.y < b.r + 1) { b.pop = t; b.x = cx; } return true; });
    } },
    { name: '雪花', dur: 5800, init() { st.sw = { f: [] as Array<{ x: number; y: number; v: number; p: number }>, h: new Float32Array(COLS), nx: 0 }; }, draw(B, t) {
      const s = st.sw; if (!s) return;
      if (t > s.nx && t < 4300) { for (let k = 0; k < Math.ceil(COLS / 25); k++) s.f.push({ x: rnd(0, COLS), y: -1, v: rnd(.01, .017), p: rnd(0, 6) }); s.nx = t + 55; }
      s.f = s.f.filter((f: { x: number; y: number; v: number; p: number }) => { f.y += f.v * 16; const x = Math.round(f.x + Math.sin(t / 400 + f.p) * 1.2);
        const ground = GROUND - Math.floor(s.h[Math.max(0, Math.min(COLS - 1, x))] || 0);
        if (f.y >= ground) { for (let d = -1; d <= 1; d++) { const k = x + d; if (k >= 0 && k < COLS) s.h[k] = Math.min(7, s.h[k] + (d ? .35 : .8)); } return false; }
        px(B, x, f.y, WH, .9); return true; });
      for (let x = 0; x < COLS; x++) { const h = Math.floor(s.h[x]); for (let y = 0; y < h; y++) px(B, x, GROUND - y, y === h - 1 ? WH : CY, y === h - 1 ? .9 : .55); }
    } },
    { name: '小火箭', dur: 5000, init() { st.rk = { smoke: [] as Array<{ x: number; y: number; l: number; vx: number }>, lines: Array.from({ length: Math.round(COLS / 5) }, () => ({ x: rnd(0, COLS) | 0, y: rnd(0, ROWS), v: rnd(.03, .07) })) }; }, draw(B, t) {
      const s = st.rk; if (!s) return; const cx = (COLS / 2 | 0) - 5;
      const lift = t < 900 ? 0 : Math.pow((t - 900) / 900, 2) * 7, y = GROUND - 17 - lift, shake = t < 900 ? (((t / 40) | 0) % 2) : 0;
      if (t > 900) s.lines.forEach((l: { x: number; y: number; v: number }) => { l.y += l.v * 16 * Math.min(1, (t - 900) / 800); if (l.y > ROWS) l.y -= ROWS + 4; for (let k = 0; k < 3; k++) px(B, l.x, l.y - k, WH, .25 - k * .07); });
      if (y > -16) { spr2(B, ROCKET, cx + shake, y, WH); for (let a = 0; a < 2; a++) for (let b2 = 0; b2 < 2; b2++) px(B, cx + 4 + shake + a, y + 4 + b2, CY, 1);
        for (let k = 0; k < 8; k++) { const fl = ((t / 50 + k) | 0) % 4; px(B, cx + 2 + (k % 6) + shake, y + 14 + fl, k % 2 ? AMB : RD, 1 - fl * .2); }
        for (let k = 0; k < 2; k++) s.smoke.push({ x: cx + 5 + rnd(-2, 2), y: y + 16, l: 1, vx: rnd(-.05, .05) }); }
      s.smoke = s.smoke.filter((p: { x: number; y: number; l: number; vx: number }) => { p.x += p.vx * 16 * (p.y >= GROUND ? 2 : 1); p.y = Math.min(GROUND, p.y + .012 * 16); p.l -= .018; px(B, p.x, p.y, WH, p.l * .5); return p.l > 0; });
      if (t > 3000) txt(B, '出发！', 16, 700, COLS / 2, 8, AMB, { align: 'center', v: Math.min(1, (t - 3000) / 300) });
    } },
    { name: '小鱼', dur: 5600, init() { st.fs = { b: [] as Array<{ x: number; y: number; t0: number }>, nb: 0 }; }, draw(B, t) {
      const s = st.fs; if (!s) return;
      for (let x = 2; x < COLS; x += 9) { const h = 5 + (x % 4); for (let y = 0; y < h; y++) px(B, x + Math.round(Math.sin(t / 380 + x + y * .5) * (y / h) * 1.6), GROUND - y, GR, .55); }
      const fx = -26 + (t / 5000) * (COLS + 52), fy = 6 + Math.round(Math.sin(t / 420) * 3);
      spr2(B, ((t / 180) | 0) % 2 ? FISH1 : FISH2, fx, fy, AMB); px(B, fx + 6, fy + 4, WH, 1); px(B, fx + 7, fy + 4, WH, 1);
      if (t > s.nb && fx > 0 && fx < COLS) { s.b.push({ x: fx - 1, y: fy + 3, t0: t }); s.nb = t + rnd(350, 600); }
      s.b = s.b.filter((b: { x: number; y: number; t0: number }) => { const k = t - b.t0, yy = b.y - k * .012, xx = b.x + Math.sin(k / 200) * 1.2;
        px(B, xx, yy, CY, .9); px(B, xx + 1, yy, CY, .5); px(B, xx, yy - 1, CY, .5); return yy > -2; });
    } },
    { name: '沙漏', dur: 5200, draw(B, t) {
      const cx = 16, top = 2, H = 26, flip = t > 3700, k = flip ? 1 : Math.min(1, t / 3500), ang = flip ? Math.min(1, (t - 3700) / 500) : 0;
      // 外框：两个三角，翻转时用压扁表示转动
      const sq = Math.abs(Math.cos(ang * Math.PI));
      for (let j = 0; j <= H; j++) { const w = Math.round(Math.abs(j - H / 2) / (H / 2) * 9) + 1, y = top + H / 2 + (j - H / 2) * sq;
        px(B, cx - w, y, WH, .7); px(B, cx + w, y, WH, .7); }
      for (let i = -10; i <= 10; i++) { px(B, cx + i, top + H / 2 - H / 2 * sq - 1, AMB, .9); px(B, cx + i, top + H / 2 + H / 2 * sq + 1, AMB, .9); }
      if (ang === 0 || ang >= 1) {
        const kk = ang >= 1 ? 0 : k, upH = Math.round((H / 2 - 1) * (1 - kk)), dnH = Math.round((H / 2 - 1) * kk);
        for (let j = 0; j < upH; j++) { const y = top + H / 2 - 1 - j, w = Math.max(0, Math.round((j + 1) / (H / 2) * 9) - 1); for (let i = -w; i <= w; i++) px(B, cx + i, y, AMB, 1); }
        for (let j = 0; j < dnH; j++) { const y = top + H - j, w = Math.max(0, Math.round((H / 2 - j) / (H / 2) * 9) - 1); for (let i = -w; i <= w; i++) px(B, cx + i, y, AMB, 1); }
        if (kk > 0 && kk < 1) for (let y = top + H / 2; y < top + H - dnH; y++) if (((y + (t / 50 | 0)) % 3) < 2) px(B, cx, y, AMB, 1);
      }
      txt(B, flip ? '再来一轮' : '时间过得真快', 14, 600, 34, 9, CY, { reveal: (t - 300) * .12 * K(), v: .95 });
    } },
    { name: '彩虹扫过', dur: 4200, draw(B, t) {
      const pos = (t / 3400) * (COLS + 60) - 30;
      for (let x = 0; x < COLS; x++) { const d = x - pos; if (d > 0 || d < -40) continue;
        const fade = 1 + d / 40;
        for (let b = 0; b < 7; b++) { const r = 30 - b * 3; const yy = GROUND + 2 - Math.sqrt(Math.max(0, r * r - Math.pow((x - pos + 20) * .7, 2)));
          if (yy <= GROUND) px(B, x, yy, RB + ((b * 12 / 7) | 0), fade); if (yy + 1 <= GROUND) px(B, x, yy + 1, RB + ((b * 12 / 7) | 0), fade * .6); } }
      if (t > 1500) txt(B, '今天也很棒', 15, 700, COLS / 2, 3, WH, { align: 'center', v: Math.min(1, (t - 1500) / 400) });
    } },
    { name: '打卡成功', dur: 4400, init() { st.ink = Array.from({ length: 16 }, () => ({ a: rnd(0, 6.283), r: rnd(18, 30) })); }, draw(B, t) {
      if (t < 300) return;
      const k = t - 300, s = k < 220 ? 1.2 - (k / 220) * .2 : 1, shake = k > 220 && k < 420 ? (((k / 40) | 0) % 2 ? 1 : -1) : 0;
      const w = Math.round(ras('打卡成功', 15, 800).w + 18), h = 22, cx = (COLS / 2 | 0) + shake, cy = 15;
      const bw = Math.round(w * s / 2), bh = Math.round(h * s / 2);
      for (let x = -bw; x <= bw; x++) { px(B, cx + x, cy - bh, RD, 1); px(B, cx + x, cy + bh, RD, 1); }
      for (let y = -bh; y <= bh; y++) { px(B, cx - bw, cy + y, RD, 1); px(B, cx + bw, cy + y, RD, 1); }
      if (k >= 220) { txt(B, '打卡成功', 15, 800, cx - w / 2 + 3, cy - 8, RD, {}); spr(B, CHECK, cx + w / 2 - 13, cy - 4, GR);
        if (k < 700) (st.ink || []).forEach((p: { a: number; r: number }) => px(B, cx + Math.cos(p.a) * p.r * (k / 700 + .5), Math.min(GROUND, cy + Math.sin(p.a) * p.r * .4 * (k / 700 + .5)), RD, 1 - k / 700)); }
    } },
  ];
  FUN.push(...MORE);

  /* ================= 趣味内容（content.ts） ================= */
  const X = makeContent({ px, clr, txt, ras, cols: () => COLS, K: () => K(),
    today: () => { const i = info(); return { date: i.date, y: i.y, mo: i.mo, d: i.d, h: i.h }; },
    C: { AMB, CY, GR, PK, WH, RD, VI, RB } });
  FUN.push(...X.games, ...X.theater); // 自动小游戏、像素小剧场归入小动画
  const CONTENT: Screen[] = X.content, RIDDLE: Screen = X.riddle, ANSWER: Screen = X.answer;

  /* ================= 开机 ================= */
  const BOOT: Screen = { name: '开机', dur: 2700, draw(B, t) {
    if (t < 700) { const n = Math.floor(t / 700 * 260); for (let k = 0; k < n; k++) px(B, (Math.random() * COLS) | 0, (Math.random() * ROWS) | 0, AMB, Math.random() * .7); }
    else if (t < 1300) { const y = ((t - 700) / 600) * ROWS; for (let x = 0; x < COLS; x++) { px(B, x, y, WH, 1); px(B, x, y - 1, AMB, .4); } }
    else txt(B, '菁英工作台', 17, 600, COLS / 2, 7, AMB, { align: 'center', reveal: (t - 1300) * .16 * K(), glint: t > 2000 ? (t - 2000) * .25 - 10 : null });
  } };

  /* ================= 状态机 ================= */
  type Cur = { s: Screen; t0: number };
  const boot = !RM && opt.boot !== false; // 开机动画只在每次打开网站时放一次
  let cur: Cur = boot ? { s: BOOT, t0: performance.now() } : { s: SC[0], t0: performance.now() };
  let old: Cur | null = null, tr: null | { type: typeof TRS[number]; t0: number; dur: number; dir: number } = null, idx = boot ? -1 : 0;
  let ripples: Array<{ x: number; y: number; t0: number }> = [];
  const avail = (s: Screen) => !s.ok || s.ok(info());
  function go(s: Screen, dir = 1) {
    if (s.init) s.init(); const now = performance.now();
    old = cur; tr = { type: TRS[(Math.random() * TRS.length) | 0], t0: now, dur: 620, dir }; cur = { s, t0: now }; ui();
  }
  const recent: Screen[] = []; // 最近放过的几段，挑下一段时避开
  function pickFun() {
    const pool = FUN.filter(f => !recent.includes(f)), f = pool[(Math.random() * pool.length) | 0];
    recent.push(f); while (recent.length > Math.min(5, FUN.length - 1)) recent.shift();
    return f;
  }
  // 非动画的位置轮流放“信息屏”（日期、时钟、在岗……按顺序）和“内容屏”（黄历、冷知识……随机）。
  // auto=true 是自动轮播：每放完 1 个非动画屏，插 1 段小动画（含小游戏、小剧场），所以大约一半是动画。
  // 点按、滑动、方向键（auto=false）只在非动画屏之间切换。猜谜之后下一屏一定是谜底。
  let lastKind: 'data' | 'content' = 'content';
  const recentC: Screen[] = [];
  function pickContent() {
    const pool = CONTENT.filter(c => !recentC.includes(c)), c = pool[(Math.random() * pool.length) | 0];
    recentC.push(c); while (recentC.length > Math.min(4, CONTENT.length - 1)) recentC.shift();
    return c;
  }
  function nextData(dir: number) {
    for (let k = 0; k < SC.length; k++) { idx = (idx + dir + SC.length) % SC.length; if (avail(SC[idx])) { lastKind = 'data'; return go(SC[idx], dir); } }
  }
  function next(dir = 1, auto = false) {
    if (RM) return;
    if (cur.s === RIDDLE && dir > 0) return go(ANSWER);
    if (auto && cur.s !== BOOT && !FUN.includes(cur.s)) return go(pickFun());
    if (dir < 0) return nextData(-1);
    if (lastKind === 'data' && cur.s !== BOOT) { lastKind = 'content'; return go(pickContent()); }
    return nextData(1);
  }
  const K = () => COLS / MIN_COLS; // 列数多时按比例加快逐列点亮，任何宽度都约 0.9 秒扫完
  const fadeTail = (B: Buf, s: Screen, t: number) => { if (!FUN.includes(s)) return; const f = Math.min(1, Math.max(0, (s.dur - t) / 700)); if (f < 1) for (let i = 0; i < N; i++) B.b[i] *= f; };
  const ease = (p: number) => p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
  function compose(now: number) {
    T.b.fill(0); cur.s.draw(T, now - cur.t0); fadeTail(T, cur.s, now - cur.t0);
    if (tr && old) {
      const p = Math.min(1, (now - tr.t0) / tr.dur), e = ease(p);
      A.b.fill(0); old.s.draw(A, now - old.t0); fadeTail(A, old.s, now - old.t0); Bb.b.set(T.b); Bb.c.set(T.c); T.b.fill(0);
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
        const i = y * COLS + x; let v = 0, c = 0;
        if (tr.type === 'wipe') { const edge = e * (COLS + 6), xx = tr.dir > 0 ? x : COLS - 1 - x; if (xx < edge - 3) { v = Bb.b[i]; c = Bb.c[i]; } else { v = A.b[i]; c = A.c[i]; } if (Math.abs(xx - edge) < 1.5) { v = .9; c = WH; } }
        else if (tr.type === 'dissolve') { if (RN[i] < e) { v = Bb.b[i]; c = Bb.c[i]; } else { v = A.b[i]; c = A.c[i]; } }
        else if (tr.type === 'slide') { const oy = y + Math.round(e * ROWS); if (oy < ROWS) { const k = oy * COLS + x; v = A.b[k]; c = A.c[k]; } else { const k = (oy - ROWS) * COLS + x; v = Bb.b[k]; c = Bb.c[k]; } }
        else { const d = Math.round(e * e * ROWS * (1.1 + RCOL[x])), sy = y - d; if (sy >= 0) { const k = sy * COLS + x; v = A.b[k]; c = A.c[k]; } if (e > .45 && RN[i] < (e - .45) / .55 && Bb.b[i] > v) { v = Bb.b[i]; c = Bb.c[i]; } }
        T.b[i] = v; T.c[i] = c;
      }
      if (p >= 1) { tr = null; old = null; }
    }
    ripples = ripples.filter(r => { const k = now - r.t0, R = k * .045, f = 1 - k / 700; if (f <= 0) return false;
      const y0 = Math.max(0, Math.floor(r.y - R - 2)), y1 = Math.min(ROWS - 1, Math.ceil(r.y + R + 2)), x0 = Math.max(0, Math.floor(r.x - R - 2)), x1 = Math.min(COLS - 1, Math.ceil(r.x + R + 2));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (Math.abs(Math.hypot(x - r.x, y - r.y) - R) < 1.3) px(T, x, y, WH, f);
      return true; });
    if (!RM && !tr && now - cur.t0 > cur.s.dur) next(1, true);
  }

  /* ================= 绘制 ================= */
  const PAD_X = 9, PAD_Y = 5;
  let P = 3, DPR = 1, SPR: HTMLCanvasElement[] = [], OFF: HTMLCanvasElement | null = null, GS = 1 / 3;
  function layout() {
    const W = scr.clientWidth || 300, H = scr.clientHeight || 80;
    DPR = Math.min(2, window.devicePixelRatio || 1);
    // 四周留边：左右 9px、上下 5px，点阵不贴屏幕边框，也不进 12px 圆角
    const aw = Math.max(40, W - 2 * PAD_X), ah = Math.max(20, H - 2 * PAD_Y);
    P = Math.min(ah / ROWS, aw / MIN_COLS);
    const cols = Math.max(MIN_COLS, Math.floor(aw / P));
    if (cols !== COLS) {
      COLS = cols; N = COLS * ROWS; T = mk(); A = mk(); Bb = mk(); curV = new Float32Array(N); curC = new Uint8Array(N);
      RN = new Float32Array(N).map(() => Math.random()); RCOL = new Float32Array(COLS).map(() => Math.random());
      if (cur.s.init) cur.s.init(); old = null; tr = null;
    }
    const cw = COLS * P, ch = ROWS * P;
    cv.width = Math.round(cw * DPR); cv.height = Math.round(ch * DPR);
    gl.width = Math.max(1, Math.round(cv.width * GS)); gl.height = Math.max(1, Math.round(cv.height * GS));
    for (const c of [cv, gl]) { c.style.width = cw + 'px'; c.style.height = ch + 'px'; }
    gl.style.filter = `blur(${Math.max(1.5, P * 1.1).toFixed(1)}px)`;
    if (!ctx) return;
    const s = Math.ceil(P * DPR) + 2;
    SPR = PAL.map(([r, g, b]) => { const c = document.createElement('canvas'); c.width = c.height = s; const x = c.getContext('2d')!, R = s / 2;
      const gr = x.createRadialGradient(R, R, 0, R, R, P * DPR * .5);
      gr.addColorStop(0, `rgb(${Math.min(255, r + 70)},${Math.min(255, g + 70)},${Math.min(255, b + 70)})`); gr.addColorStop(.55, `rgb(${r},${g},${b})`); gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
      x.fillStyle = gr; x.beginPath(); x.arc(R, R, P * DPR * .5, 0, 7); x.fill(); return c; });
    OFF = document.createElement('canvas'); OFF.width = cv.width; OFF.height = cv.height; const o = OFF.getContext('2d')!; o.fillStyle = 'rgba(120,130,170,.10)';
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) { o.beginPath(); o.arc((x + .5) * P * DPR, (y + .5) * P * DPR, P * DPR * .3, 0, 7); o.fill(); }
  }
  function render() {
    if (!ctx || !OFF) return; const W = cv.width, H = cv.height, s = SPR[0].width;
    ctx.clearRect(0, 0, W, H); ctx.drawImage(OFF, 0, 0);
    for (let i = 0; i < N; i++) { const v = curV[i]; if (v < .03) continue; const x = i % COLS, y = (i / COLS) | 0; ctx.globalAlpha = Math.min(1, v); ctx.drawImage(SPR[curC[i]], (x + .5) * P * DPR - s / 2, (y + .5) * P * DPR - s / 2); }
    ctx.globalAlpha = 1;
    if (gctx) { gctx.clearRect(0, 0, gl.width, gl.height); gctx.drawImage(cv, 0, 0, gl.width, gl.height); }
  }
  let raf = 0, timer = 0, running = false, visible = true, destroyed = false;
  function step(now: number) {
    compose(now);
    for (let i = 0; i < N; i++) { const t = T.b[i], c = curV[i]; curV[i] = RM ? t : c + (t - c) * (t > c ? .55 : .2); if (t > .02) curC[i] = T.c[i]; }
    render();
  }
  function frame(now: number) { raf = 0; if (destroyed || !running) return; step(now); raf = requestAnimationFrame(frame); }
  // 减弱动态效果：只画日期屏，静止，每 30 秒重画一次（跨零点时日期会变）
  function still() { timer = 0; if (destroyed) return; step(performance.now()); timer = window.setTimeout(still, 30000); }
  function start() { if (running || destroyed) return; running = true; if (RM) still(); else raf = requestAnimationFrame(frame); }
  function stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; if (timer) clearTimeout(timer); timer = 0; }

  /* ================= 指示点 / 标签 ================= */
  function ui() {
    const i = info();
    opt.onLabel?.(cur.s.name, `${i.mo}月${i.d}日 ${i.wd}，本学期第${i.week}周`);
  }

  /* ================= 交互：点一下切屏、左右滑、长按放动画 ================= */
  let pd: { x: number; y: number } | null = null, lp = 0, lpFired = false;
  const onDown = (e: PointerEvent) => { if (RM) return; pd = { x: e.clientX, y: e.clientY }; lpFired = false; clearTimeout(lp);
    lp = window.setTimeout(() => { lpFired = true; go(pickFun()); }, 550); };
  const onMove = (e: PointerEvent) => { if (pd && Math.hypot(e.clientX - pd.x, e.clientY - pd.y) > 10) clearTimeout(lp); };
  const onUp = (e: PointerEvent) => { clearTimeout(lp); if (RM) return; if (!pd || lpFired) { pd = null; return; }
    const dx = e.clientX - pd.x; pd = null; const b = cv.getBoundingClientRect();
    ripples.push({ x: (e.clientX - b.left) / P, y: (e.clientY - b.top) / P, t0: performance.now() });
    if (cur.s === BOOT) return; if (dx < -30) next(1); else if (dx > 30) next(-1); else next(1); };
  const onCancel = () => { clearTimeout(lp); pd = null; };
  const onKey = (e: KeyboardEvent) => { if (RM || cur.s === BOOT) return;
    if (e.key === 'ArrowRight' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); next(1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); next(-1); } };
  const noMenu = (e: Event) => e.preventDefault();
  scr.addEventListener('pointerdown', onDown); scr.addEventListener('pointermove', onMove); scr.addEventListener('pointerup', onUp);
  scr.addEventListener('pointercancel', onCancel); scr.addEventListener('keydown', onKey); scr.addEventListener('contextmenu', noMenu);

  layout();
  let roRaf = 0, lastW = scr.clientWidth, lastH = scr.clientHeight;
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => { cancelAnimationFrame(roRaf); roRaf = requestAnimationFrame(() => {
    if (scr.clientWidth === lastW && scr.clientHeight === lastH) return; lastW = scr.clientWidth; lastH = scr.clientHeight; layout(); if (RM) step(performance.now()); }); }) : null;
  ro?.observe(scr);
  // 卡片滚出屏幕时暂停，省电也不和页面滚动抢帧
  const io = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver(es => { visible = es.some(e => e.isIntersecting); if (visible) start(); else stop(); }) : null;
  io?.observe(scr);
  ui(); start();

  return {
    refresh() { infoCache = null; ui(); if (RM && running) step(performance.now()); },
    destroy() { destroyed = true; stop(); cancelAnimationFrame(roRaf); clearTimeout(lp); ro?.disconnect(); io?.disconnect();
      scr.removeEventListener('pointerdown', onDown); scr.removeEventListener('pointermove', onMove); scr.removeEventListener('pointerup', onUp);
      scr.removeEventListener('pointercancel', onCancel); scr.removeEventListener('keydown', onKey); scr.removeEventListener('contextmenu', noMenu); },
  };
}
