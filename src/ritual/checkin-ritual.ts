// 打卡成功的仪式感：一块点阵小屏像印章一样“盖”下来，对勾和“打卡成功”逐列点亮，再撒一把像素彩点。
// 约 2.4 秒后自动消失，点一下可提前关闭。关闭动效或系统减弱动态效果时，只淡入一张静态卡片。
// 只负责画面，不发任何请求；调用方在服务器确认打卡成功之后才调用。
import './checkin-ritual.css';

type Opts = { site?: string; time?: string };
const ROWS = 18;          // 点阵行数
const CHECK: [number, number][] = [[2, 9], [3, 10], [4, 11], [5, 12], [6, 13], [7, 12], [8, 11], [9, 10], [10, 9], [11, 8], [12, 7], [13, 6], [14, 5], [15, 4]];

function reduced() {
  try { if (localStorage.getItem('jy_motion') === 'off') return true; } catch { /* 读不到就按默认 */ }
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}
function bjTime() { const d = new Date(Date.now() + 8 * 3600e3); return d.toISOString().slice(11, 16); }

// 把文字栅格化成点阵：返回点亮的 [列, 行]
function rasterText(text: string, rows: number) {
  const c = document.createElement('canvas'), h = rows, w = rows * text.length + 4;
  c.width = w; c.height = h;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff'; g.textBaseline = 'middle';
  g.font = `700 ${rows - 3}px "Noto Sans SC",system-ui,sans-serif`;
  g.fillText(text, 1, h / 2 + 1);
  const d = g.getImageData(0, 0, w, h).data, on: [number, number][] = [];
  let maxX = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 110) { on.push([x, y]); if (x > maxX) maxX = x; }
  return { on, width: maxX + 1 };
}

let live: HTMLElement | null = null;
export function playCheckinRitual(opts: Opts = {}) {
  live?.remove();
  const calm = reduced();
  const root = document.createElement('div');
  root.className = 'jy-ritual' + (calm ? ' calm' : '');
  root.setAttribute('role', 'status'); root.setAttribute('aria-live', 'polite');
  const meta = [opts.time || bjTime(), opts.site].filter(Boolean).join(' · ');
  root.innerHTML = `<div class="jy-ritual-card"><canvas aria-hidden="true"></canvas><p class="jy-ritual-sr">打卡成功</p><p class="jy-ritual-meta">${meta.replace(/[<>&]/g, '')}</p></div><canvas class="jy-ritual-fx" aria-hidden="true"></canvas>`;
  document.body.appendChild(root); live = root;

  const card = root.querySelector<HTMLElement>('.jy-ritual-card')!;
  const cv = card.querySelector('canvas')!, fx = root.querySelector<HTMLCanvasElement>('.jy-ritual-fx')!;
  const dpr = Math.min(devicePixelRatio || 1, 3);
  const txt = rasterText('打卡成功', ROWS);
  const COLS = 18 + 3 + txt.width;                 // 对勾区 18 列 + 间隔 + 文字
  const DOT = Math.max(2.6, Math.min(4, (innerWidth - 110) / COLS)); // 点的大小随屏宽，卡片不超过屏幕
  const W = Math.round(COLS * DOT), H = Math.round(ROWS * DOT);
  cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
  const g = cv.getContext('2d')!; g.scale(dpr, dpr);

  // 每个点的点亮时间：对勾沿笔画，文字从左到右扫过
  const dots: { x: number; y: number; t: number; c: string }[] = [];
  CHECK.forEach(([x, y], i) => { for (const [dx, dy] of [[0, 0], [0, 1], [1, 0], [1, 1]]) dots.push({ x: x + dx, y: y + dy - 1, t: 180 + i * 22, c: '#4ade80' }); });
  for (const [x, y] of txt.on) dots.push({ x: 21 + x, y, t: 520 + x * 9, c: '#ffd36e' });

  // 底格和发光点的预渲染
  const base = document.createElement('canvas'); base.width = W * dpr; base.height = H * dpr;
  { const b = base.getContext('2d')!; b.scale(dpr, dpr); b.fillStyle = 'rgba(255,255,255,.05)'; b.beginPath();
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) { b.moveTo(x * DOT + DOT / 2 + DOT * 0.32, y * DOT + DOT / 2); b.arc(x * DOT + DOT / 2, y * DOT + DOT / 2, DOT * 0.32, 0, 7); }
    b.fill(); }
  const SP = DOT * 3, sprite: Record<string, HTMLCanvasElement> = {};
  for (const col of ['#4ade80', '#ffd36e']) {
    const c = document.createElement('canvas'), n = Math.ceil(SP * dpr); c.width = c.height = n;
    const x = c.getContext('2d')!, r = n / 2, gr = x.createRadialGradient(r, r, 0, r, r, r);
    gr.addColorStop(0, col); gr.addColorStop(0.28, col); gr.addColorStop(0.34, col + '66'); gr.addColorStop(1, col + '00');
    x.fillStyle = gr; x.fillRect(0, 0, n, n); sprite[col] = c;
  }
  let dotsDone = false;
  const start = performance.now();
  const close = () => { if (!root.isConnected) return; root.classList.add('out'); setTimeout(() => root.remove(), 260); if (live === root) live = null; };
  root.addEventListener('pointerdown', close);
  const timer = setTimeout(close, calm ? 1800 : 2500);

  // 像素彩点
  const parts: { x: number; y: number; vx: number; vy: number; s: number; c: string; r: number }[] = [];
  const fg = fx.getContext('2d')!;
  const fd = Math.min(dpr, 2), fit = () => { fx.width = innerWidth * fd; fx.height = innerHeight * fd; fg.setTransform(fd, 0, 0, fd, 0, 0); };
  fit();
  let burst = false;
  const COLORS = ['#ffd36e', '#4ade80', '#8b7bff', '#ff8fb1', '#6ee7ff', '#ffffff'];

  const frame = (now: number) => {
    if (!root.isConnected) return;
    const t = calm ? 99999 : now - start;
    // 点阵：底格预先画好，亮点用预渲染的发光小图贴上去；全部点亮后不再重画
    if (!dotsDone) {
      g.clearRect(0, 0, W, H); g.drawImage(base, 0, 0, W, H);
      let all = true;
      for (const d of dots) {
        const k = Math.min(1, Math.max(0, (t - d.t) / 120)); if (k < 1) all = false; if (!k) continue;
        g.globalAlpha = k; g.drawImage(sprite[d.c], d.x * DOT + DOT / 2 - SP / 2, d.y * DOT + DOT / 2 - SP / 2, SP, SP);
      }
      g.globalAlpha = 1; dotsDone = all;
    }
    // 彩点在“盖章”落定时炸开
    if (!calm && !burst && t > 380) {
      burst = true;
      const r = card.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      for (let i = 0; i < 90; i++) {
        const a = Math.random() * Math.PI * 2, v = 3 + Math.random() * 6;
        parts.push({ x: cx + Math.cos(a) * r.width * 0.3, y: cy + Math.sin(a) * r.height * 0.3, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 3, s: 3 + Math.random() * 4, c: COLORS[i % COLORS.length], r: 1 });
      }
      try { navigator.vibrate?.([14, 50, 20]); } catch { /* 不支持就算了 */ }
    }
    fg.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of parts) {
      p.vy += 0.28; p.vx *= 0.985; p.x += p.vx; p.y += p.vy; p.r -= 0.011;
      if (p.r <= 0) continue;
      fg.globalAlpha = Math.min(1, p.r * 1.6); fg.fillStyle = p.c;
      fg.fillRect(Math.round(p.x), Math.round(p.y), p.s, p.s);
    }
    fg.globalAlpha = 1;
    if (t < 2600 || parts.some(p => p.r > 0)) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  return () => { clearTimeout(timer); close(); };
}
