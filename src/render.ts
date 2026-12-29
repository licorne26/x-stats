// Share images, drawn on canvas in the same look as the dashboard: grey page, cream-to-yellow
// rounded shell, Outfit type, black / yellow pills. All sizes derive from W/H.
import type { Person, Rel } from './types';
import { LOCALES, type Lang } from './locales';

export type Theme = 'orbit' | 'card' | 'receipt';

export interface Extra {
  name?: string; followers: number; following: number; posts: number;
  mutual: number; out: number; inn: number; // people counts
  bestHour?: number; avgViews?: number;
}
export interface Scene {
  theme: Theme; lang: Lang; t: number;
  /** seconds since the animation started; undefined = static final frame */
  anim?: number;
  owner: string; ownerName?: string; people: Person[];
  img: (h: string) => CanvasImageSource | null;
  caption: string; names: boolean; extra?: Extra;
  /** host shown in the corner pill of the image */
  site: string;
}

const C = { ink: '#1f1f1f', dim: '#707070', faint: '#a3a3a3', yellow: '#f8d24c', dark: '#2a2a2a', white: '#ffffff', gray: '#9a9a98' };
export const REL_COLOR: Record<Rel, string> = { mutual: C.yellow, out: C.dark, in: '#ffffff', none: '#ffffff' };
const SANS = '"Outfit", "Noto Sans SC", system-ui, sans-serif';
const MONO = '"JetBrains Mono", "Noto Sans SC", ui-monospace, monospace';

export function draw(ctx: CanvasRenderingContext2D, W: number, H: number, s: Scene) {
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  ctx.textBaseline = 'alphabetic';
  if (s.theme === 'orbit') orbit(ctx, W, H, s);
  else if (s.theme === 'card') card(ctx, W, H, s);
  else receipt(ctx, W, H, s);
  ctx.restore();
}

// ---------- helpers ----------
function hash(str: string) { let h = 2166136261; for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }
function rng(seed: number) { return () => ((seed = (seed + 0x6d2b79f5) | 0), (((seed ^ (seed >>> 15)) * (1 | seed)) >>> 0) / 4294967296); }
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const easeOut = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);
const easeBack = (x: number) => { const c = 1.70158, k = clamp01(x) - 1; return 1 + (c + 1) * k * k * k + c * k * k; };
const compact = (n: number) => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? Math.round(n / 1e3) + 'k' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'k' : String(Math.round(n));

function fit(ctx: CanvasRenderingContext2D, text: string, max: number) {
  if (ctx.measureText(text).width <= max) return text;
  let t = text; while (t.length > 1 && ctx.measureText(t + '…').width > max) t = t.slice(0, -1);
  return t + '…';
}
function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, Math.min(r, h / 2, w / 2));
}
function fillRR(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient | CanvasPattern) {
  rr(ctx, x, y, w, h, r); ctx.fillStyle = fill; ctx.fill();
}
function text(ctx: CanvasRenderingContext2D, str: string, x: number, y: number, size: number, opt: { w?: number; color?: string; align?: CanvasTextAlign; font?: string; max?: number } = {}) {
  ctx.font = `${opt.w ?? 400} ${size}px ${opt.font ?? SANS}`;
  ctx.fillStyle = opt.color ?? C.ink; ctx.textAlign = opt.align ?? 'left';
  ctx.fillText(opt.max ? fit(ctx, str, opt.max) : str, x, y);
}
function hatch(ctx: CanvasRenderingContext2D, S: number) {
  const c = document.createElement('canvas'); const n = Math.max(8, Math.round(S * 0.011));
  c.width = c.height = n; const g = c.getContext('2d')!;
  g.fillStyle = 'rgba(255,255,255,.45)'; g.fillRect(0, 0, n, n);
  g.strokeStyle = 'rgba(0,0,0,.16)'; g.lineWidth = Math.max(1, n * 0.16);
  g.beginPath(); g.moveTo(-1, n + 1); g.lineTo(n + 1, -1); g.moveTo(-1, 1); g.lineTo(1, -1); g.moveTo(n - 1, n + 1); g.lineTo(n + 1, n - 1); g.stroke();
  return ctx.createPattern(c, 'repeat')!;
}

function avatar(ctx: CanvasRenderingContext2D, s: Scene, h: string, x: number, y: number, r: number, ring?: string, ringW = 0, shadow = true) {
  ctx.save();
  if (shadow) { ctx.shadowColor = 'rgba(30,30,30,.28)'; ctx.shadowBlur = r * 0.6; ctx.shadowOffsetY = r * 0.18; }
  ctx.beginPath(); ctx.arc(x, y, r + ringW, 0, Math.PI * 2); ctx.fillStyle = ring ?? '#fff'; ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.closePath(); ctx.clip();
  const im = s.img(h);
  if (im) ctx.drawImage(im, x - r, y - r, r * 2, r * 2);
  else {
    const hue = hash(h) % 360;
    ctx.fillStyle = `hsl(${hue} 20% 78%)`; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    text(ctx, h.replace(/_/g, '')[0]?.toUpperCase() || '?', x, y + r * 0.33, r * 0.95, { w: 400, color: '#fff', align: 'center' });
  }
  ctx.restore();
}

/** Cream-to-yellow background, the dashboard look. Returns the content box. */
function shell(ctx: CanvasRenderingContext2D, W: number, H: number) {
  const S = Math.min(W, H);
  const x = 0, y = 0, w = W, h = H;
  ctx.fillStyle = '#efefeb'; ctx.fillRect(0, 0, W, H);
  const g1 = ctx.createRadialGradient(w, h, 0, w, h, Math.max(w, h) * 0.95);
  g1.addColorStop(0, '#f6dc77'); g1.addColorStop(0.32, 'rgba(248,226,140,.6)'); g1.addColorStop(0.68, 'rgba(246,240,214,0)');
  ctx.fillStyle = g1; ctx.fillRect(0, 0, w, h);
  const g2 = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.max(w, h) * 0.7);
  g2.addColorStop(0, 'rgba(250,250,248,.9)'); g2.addColorStop(1, 'rgba(250,250,248,0)');
  ctx.fillStyle = g2; ctx.fillRect(0, 0, w, h);
  return { x, y, w, h, pad: S * 0.065, S };
}

/** Domain pill top-right. Returns y below the bar. */
function navbar(ctx: CanvasRenderingContext2D, b: ReturnType<typeof shell>, site: string) {
  const { S } = b; const y = b.y + b.pad * 0.8, ph = S * 0.052;
  ctx.font = `500 ${S * 0.019}px ${SANS}`;
  const sw = ctx.measureText(site).width + S * 0.05;
  fillRR(ctx, b.x + b.w - b.pad - sw, y + ph * 0.1, sw, ph * 0.8, ph, C.dark);
  text(ctx, site, b.x + b.w - b.pad - sw / 2, y + ph * 0.62, S * 0.019, { w: 500, color: '#fff', align: 'center' });
  return y + ph;
}

/** Labelled pills like the dashboard hero: mutual (yellow) / you chase (dark) / they chase (hatched). */
function relPills(ctx: CanvasRenderingContext2D, s: Scene, x: number, y: number, w: number, S: number) {
  const L = LOCALES[s.lang].image;
  const c = counts(s);
  const total = Math.max(1, c.mutual + c.out + c.inn);
  const items: [string, number, string | CanvasPattern, string][] = [
    [L.mutual, c.mutual, C.yellow, C.ink], [L.out, c.out, C.dark, '#fff'], [L.in, c.inn, hatch(ctx, S), C.ink],
  ];
  const gap = S * 0.008, ph = S * 0.056, lab = S * 0.017;
  const flex = items.map(([, n]) => Math.max(n / total, 0.16));
  const sum = flex.reduce((a, b) => a + b, 0);
  let cx = x;
  items.forEach(([name, n, fill, col], i) => {
    const pw = ((w - gap * 2) * flex[i]) / sum;
    text(ctx, name, cx + S * 0.004, y, lab, { color: C.dim });
    fillRR(ctx, cx, y + S * 0.014, pw, ph, ph / 2, fill);
    text(ctx, `${Math.round((n / total) * 100)}%`, cx + S * 0.022, y + S * 0.014 + ph * 0.63, S * 0.019, { w: 500, color: col });
    cx += pw + gap;
  });
  return y + S * 0.014 + ph;
}
function counts(s: Scene) {
  if (s.extra) return { mutual: s.extra.mutual, out: s.extra.out, inn: s.extra.inn };
  return { mutual: s.people.filter((p) => p.rel === 'mutual').length, out: s.people.filter((p) => p.rel === 'out').length, inn: s.people.filter((p) => p.rel === 'in').length };
}

function legend(ctx: CanvasRenderingContext2D, s: Scene, x: number, y: number, S: number) {
  const L = LOCALES[s.lang].image; let cx = x;
  for (const [k, fill] of [['mutual', C.yellow], ['out', C.dark], ['in', '#fff']] as const) {
    ctx.beginPath(); ctx.arc(cx + S * 0.009, y - S * 0.006, S * 0.009, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill();
    if (k === 'in') { ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 1; ctx.stroke(); }
    text(ctx, L[k], cx + S * 0.026, y, S * 0.018, { color: C.dim });
    ctx.font = `400 ${S * 0.018}px ${SANS}`; cx += ctx.measureText(L[k]).width + S * 0.06;
  }
}

// ---------- 1. orbit ----------
function orbit(ctx: CanvasRenderingContext2D, W: number, H: number, s: Scene) {
  const b = shell(ctx, W, H), S = b.S, L = LOCALES[s.lang].image;
  let y = navbar(ctx, b, s.site);
  const x0 = b.x + b.pad, inner = b.w - b.pad * 2;
  y += S * 0.04;
  text(ctx, L.title(s.owner), x0, y, S * 0.062, { w: 300, max: inner });
  y += S * 0.04;
  text(ctx, s.caption, x0, y, S * 0.018, { color: C.dim });
  y += S * 0.05;
  y = relPills(ctx, s, x0, y, Math.min(inner, S * 0.8), S);

  const footer = S * 0.07;
  const top = y + S * 0.03, bottom = b.y + b.h - b.pad - footer;
  const cx = b.x + b.w / 2, cy = (top + bottom) / 2;
  const R = Math.min(inner / 2, (bottom - top) / 2);
  const four = s.people.some((p) => p.ring === 4);
  const radii = (four ? [0.33, 0.55, 0.77, 0.98] : [0.4, 0.69, 0.97]).map((k) => k * R);

  const anim = s.anim;
  const pulse = anim === undefined ? 1 : 1 + 0.06 * Math.sin(anim * 2.2);
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, radii[0] * pulse);
  glow.addColorStop(0, 'rgba(248,210,76,.38)'); glow.addColorStop(1, 'rgba(248,210,76,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, radii[0] * pulse, 0, Math.PI * 2); ctx.fill();
  radii.forEach((r, i) => {
    ctx.strokeStyle = i ? 'rgba(0,0,0,.14)' : 'rgba(0,0,0,.1)'; ctx.lineWidth = Math.max(1.2, S * 0.0018);
    ctx.setLineDash(i ? [S * 0.006, S * 0.007] : []);
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  });
  ctx.setLineDash([]);

  const rings = radii.map((_, k) => s.people.filter((p) => p.ring === k + 1));
  const base = four ? [0.1, 0.075, 0.06, 0.05] : [0.12, 0.088, 0.066];
  rings.forEach((list, i) => {
    const n = list.length;
    const size = Math.min(base[i] * R, (Math.PI * radii[i]) / Math.max(n, 1) * 0.74);
    list.forEach((p, j) => {
      const a = -Math.PI / 2 + ((j + (i % 2 ? 0.5 : 0)) / n) * Math.PI * 2 + (anim ?? 0) * [0.16, -0.1, 0.06, -0.04][i];
      const x = cx + radii[i] * Math.cos(a), yy = cy + radii[i] * Math.sin(a);
      const k = anim === undefined ? 1 : easeBack((anim - 0.3 - i * 0.35 - j * 0.04) / 0.5);
      if (k <= 0.01) return;
      avatar(ctx, s, p.h, x, yy, size * k, REL_COLOR[p.rel], Math.max(2, size * 0.13) * k);
      if (s.names && i < (four ? 1 : 2) && k > 0.95) {
        ctx.font = `500 ${Math.max(S * 0.0135, size * 0.3)}px ${SANS}`;
        const label = fit(ctx, '@' + p.h, size * 3.2), tw = ctx.measureText(label).width, ph = Math.max(S * 0.022, size * 0.5);
        fillRR(ctx, x - tw / 2 - ph * 0.4, yy + size * 1.15, tw + ph * 0.8, ph, ph / 2, 'rgba(255,255,255,.82)');
        text(ctx, label, x, yy + size * 1.15 + ph * 0.7, Math.max(S * 0.0135, size * 0.3), { w: 500, align: 'center', color: C.ink });
      }
    });
  });
  const k0 = anim === undefined ? 1 : easeBack(anim / 0.5);
  avatar(ctx, s, s.owner, cx, cy, R * 0.17 * k0, C.yellow, R * 0.022 * k0);

  legend(ctx, s, x0, b.y + b.h - b.pad * 0.9, S);
}

// ---------- 2. dashboard card ----------
function card(ctx: CanvasRenderingContext2D, W: number, H: number, s: Scene) {
  const b = shell(ctx, W, H), S = b.S, L = LOCALES[s.lang].image, e = s.extra;
  let y = navbar(ctx, b, s.site);
  const x0 = b.x + b.pad, inner = b.w - b.pad * 2;
  const wide = W / H > 1.2;
  const kc = s.anim === undefined ? 1 : easeOut(s.anim / 1.4);
  y += S * 0.045;
  text(ctx, L.hello(e?.name || s.ownerName || s.owner), x0, y, S * 0.066, { w: 300, max: inner * (wide ? 0.55 : 1) });

  // big stats
  const stats: [string, number][] = e ? [[L.followers, e.followers], [L.following, e.following], [L.posts, e.posts]] : [];
  let sy = y + S * 0.135;
  if (wide) sy = y;
  let sx = wide ? b.x + b.w - b.pad : x0;
  const statW = (inner * (wide ? 0.42 : 1)) / 3;
  stats.forEach(([lab, n], i) => {
    const px = wide ? sx - statW * (3 - i) : x0 + statW * i;
    text(ctx, lab, px, sy - S * 0.052, S * 0.018, { color: C.dim });
    text(ctx, compact(n * kc), px, sy + S * 0.005, S * 0.07, { w: 300 });
  });
  y = (wide ? y : sy) + S * 0.045;
  y = relPills(ctx, s, x0, y + S * 0.01, Math.min(inner, S * 0.85), S) + S * 0.03;

  // cards grid: left column (profile + best/views), right column (dark top list)
  const gap = S * 0.022, bottom = b.y + b.h - b.pad;
  const gh = bottom - y;
  const colW = (inner - gap) / 2;
  const R = S * 0.035;

  // profile photo card
  const ph = gh * 0.58;
  ctx.save(); rr(ctx, x0, y, colW, ph, R); ctx.clip();
  ctx.fillStyle = '#cfcac0'; ctx.fillRect(x0, y, colW, ph);
  const im = s.img(s.owner);
  if (im) {
    const side = Math.max(colW, ph);
    ctx.drawImage(im, x0 + (colW - side) / 2, y + (ph - side) / 2, side, side);
  } else text(ctx, s.owner[0]?.toUpperCase() || '?', x0 + colW / 2, y + ph * 0.6, ph * 0.4, { w: 300, color: '#fff', align: 'center' });
  const shade = ctx.createLinearGradient(0, y + ph * 0.45, 0, y + ph);
  shade.addColorStop(0, 'rgba(20,20,20,0)'); shade.addColorStop(1, 'rgba(20,20,20,.62)');
  ctx.fillStyle = shade; ctx.fillRect(x0, y, colW, ph);
  ctx.restore();
  text(ctx, e?.name || s.ownerName || s.owner, x0 + S * 0.03, y + ph - S * 0.06, S * 0.032, { color: '#fff', max: colW - S * 0.06 });
  text(ctx, '@' + s.owner, x0 + S * 0.03, y + ph - S * 0.028, S * 0.018, { color: 'rgba(255,255,255,.8)', max: colW - S * 0.06 });

  // mutual-rate card under it
  const my = y + ph + gap, mh = bottom - my;
  fillRR(ctx, x0, my, colW, mh, R, 'rgba(255,255,255,.6)');
  const c = counts(s), tot = Math.max(1, c.mutual + c.out + c.inn);
  text(ctx, L.mutualRate, x0 + S * 0.028, my + S * 0.05, S * 0.026);
  text(ctx, `${Math.round((c.mutual / tot) * 100 * kc)}%`, x0 + colW - S * 0.028, my + S * 0.058, S * 0.06, { w: 300, align: 'right' });
  const rowY = my + mh - S * 0.035;
  const facts: [string, string][] = [];
  if (e?.bestHour !== undefined) facts.push([L.best, `${String(e.bestHour).padStart(2, '0')}:00`]);
  if (e?.avgViews) facts.push([L.views, compact(e.avgViews)]);
  facts.forEach(([k, v], i) => {
    const fx = x0 + S * 0.028 + i * (colW - S * 0.056) / 2, fw = (colW - S * 0.056) / 2 - S * 0.01;
    const fh = Math.min(S * 0.1, mh * 0.5);
    fillRR(ctx, fx, rowY - fh, fw, fh, S * 0.03, i ? C.dark : C.yellow);
    text(ctx, k, fx + S * 0.024, rowY - fh * 0.6, S * 0.016, { color: i ? '#bbb' : 'rgba(0,0,0,.55)', max: fw - S * 0.04 });
    text(ctx, v, fx + S * 0.024, rowY - fh * 0.2, S * 0.034, { w: 400, color: i ? '#fff' : C.ink });
  });

  // dark top list
  const lx = x0 + colW + gap;
  fillRR(ctx, lx, y, colW, gh, R, C.dark);
  const top = s.people.slice(0, 8);
  text(ctx, L.top, lx + S * 0.03, y + S * 0.055, S * 0.026, { color: '#fff' });
  text(ctx, `${Math.min(top.length, 8)}/${s.people.length}`, lx + colW - S * 0.03, y + S * 0.06, S * 0.044, { w: 300, color: '#fff', align: 'right' });
  const listTop = y + S * 0.1, rowH = Math.min(S * 0.072, (gh - S * 0.12) / Math.max(top.length, 1));
  top.forEach((p, i) => {
    const a = s.anim === undefined ? 1 : easeOut((s.anim - 0.5 - i * 0.12) / 0.4);
    if (a <= 0) return;
    ctx.save(); ctx.globalAlpha = a; ctx.translate(S * 0.03 * (1 - a), 0);
    const ry = listTop + rowH * i + rowH / 2;
    const ar = rowH * 0.33;
    avatar(ctx, s, p.h, lx + S * 0.03 + ar, ry, ar, '#555', 0, false);
    text(ctx, p.name || p.h, lx + S * 0.03 + ar * 2 + S * 0.018, ry - rowH * 0.02, Math.min(S * 0.02, rowH * 0.3), { color: '#fff', max: colW - ar * 2 - S * 0.12 });
    text(ctx, '@' + p.h, lx + S * 0.03 + ar * 2 + S * 0.018, ry + rowH * 0.25, Math.min(S * 0.015, rowH * 0.22), { color: '#999', max: colW - ar * 2 - S * 0.12 });
    const tx = lx + colW - S * 0.04, tr = Math.min(S * 0.014, rowH * 0.2);
    ctx.beginPath(); ctx.arc(tx, ry, tr, 0, Math.PI * 2); ctx.fillStyle = p.rel === 'mutual' ? C.yellow : '#4a4a4a'; ctx.fill();
    ctx.strokeStyle = p.rel === 'mutual' ? C.dark : '#ccc'; ctx.lineWidth = Math.max(1.5, tr * 0.22); ctx.lineCap = 'round';
    ctx.beginPath();
    if (p.rel === 'mutual') { ctx.moveTo(tx - tr * 0.45, ry); ctx.lineTo(tx - tr * 0.1, ry + tr * 0.35); ctx.lineTo(tx + tr * 0.45, ry - tr * 0.3); }
    else { const d = p.rel === 'out' ? 1 : -1; ctx.moveTo(tx - tr * 0.4 * d, ry); ctx.lineTo(tx + tr * 0.4 * d, ry); ctx.moveTo(tx + tr * 0.1 * d, ry - tr * 0.3); ctx.lineTo(tx + tr * 0.4 * d, ry); ctx.lineTo(tx + tr * 0.1 * d, ry + tr * 0.3); }
    ctx.stroke();
    ctx.restore();
  });
}

// ---------- 3. receipt ----------
function receipt(ctx: CanvasRenderingContext2D, W: number, H: number, s: Scene) {
  const b = shell(ctx, W, H), S = b.S, L = LOCALES[s.lang].image;
  const top0 = navbar(ctx, b, s.site);
  const pw = Math.min(b.w * 0.74, S * 0.72), ph = b.y + b.h - top0 - b.pad * 1.1;
  const px = b.x + (b.w - pw) / 2, py = top0 + b.pad * 0.6, tooth = pw / 34;
  // printer slot + paper sliding out of it
  const slotY = py - S * 0.012;
  fillRR(ctx, px - S * 0.03, slotY - S * 0.012, pw + S * 0.06, S * 0.024, S * 0.012, C.dark);
  const kp = s.anim === undefined ? 1 : easeOut(s.anim / 3.2);
  ctx.save();
  ctx.beginPath(); ctx.rect(0, slotY + S * 0.004, W, H); ctx.clip();
  ctx.translate(0, -(1 - kp) * (ph + S * 0.02));
  ctx.save();
  ctx.shadowColor = 'rgba(60,50,20,.22)'; ctx.shadowBlur = S * 0.03; ctx.shadowOffsetY = S * 0.012;
  ctx.fillStyle = '#fffefa';
  ctx.beginPath(); ctx.moveTo(px, py);
  for (let x = px; x < px + pw - 0.5; x += tooth) { ctx.lineTo(x + tooth / 2, py + tooth * 0.55); ctx.lineTo(x + tooth, py); }
  ctx.lineTo(px + pw, py + ph);
  for (let x = px + pw; x > px + 0.5; x -= tooth) { ctx.lineTo(x - tooth / 2, py + ph - tooth * 0.55); ctx.lineTo(x - tooth, py + ph); }
  ctx.closePath(); ctx.fill(); ctx.restore();

  const m = pw * 0.08, x0 = px + m, x1 = px + pw - m, fs = pw * 0.033;
  let y = py + pw * 0.11;
  const dash = () => { ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.setLineDash([fs * 0.35, fs * 0.3]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke(); ctx.setLineDash([]); };

  text(ctx, L.brand, (x0 + x1) / 2, y, fs * 1.9, { w: 300, align: 'center' }); y += fs * 1.5;
  text(ctx, L.receipt, (x0 + x1) / 2, y, fs * 0.9, { color: C.dim, align: 'center', font: MONO }); y += fs * 1.2;
  text(ctx, `Nº ${hash(s.owner + s.caption) % 900000 + 100000}`, (x0 + x1) / 2, y, fs * 0.8, { color: C.faint, align: 'center', font: MONO }); y += fs * 1.1;
  dash(); y += fs * 1.6;
  text(ctx, L.customer, x0, y, fs * 0.9, { font: MONO, color: C.dim }); text(ctx, '@' + s.owner, x1, y, fs, { font: MONO, w: 500, align: 'right' }); y += fs * 1.4;
  text(ctx, L.date, x0, y, fs * 0.9, { font: MONO, color: C.dim }); text(ctx, s.caption, x1, y, fs * 0.85, { font: MONO, align: 'right', max: pw * 0.6 }); y += fs * 1.1;
  dash(); y += fs * 1.6;
  text(ctx, '#  ' + L.item, x0, y, fs * 0.85, { font: MONO, w: 500, color: C.dim }); text(ctx, L.qty, x1, y, fs * 0.85, { font: MONO, w: 500, color: C.dim, align: 'right' }); y += fs * 0.5;

  const footer = fs * 15.5, rowH = fs * 1.8;
  const rows = Math.max(1, Math.min(s.people.length, Math.floor((py + ph - footer - y) / rowH)));
  const topScore = Math.max(s.people[0]?.score ?? 1, 1e-9);
  let total = 0;
  s.people.slice(0, rows).forEach((p, i) => {
    y += rowH;
    const pts = Math.max(1, Math.round((p.score / topScore) * 99)); total += pts;
    if (p.rel === 'mutual') fillRR(ctx, x0 - fs * 0.5, y - fs * 1.15, x1 - x0 + fs, fs * 1.6, fs * 0.8, 'rgba(248,210,76,.45)');
    text(ctx, String(i + 1).padStart(2, '0'), x0, y, fs, { font: MONO, color: C.faint });
    avatar(ctx, s, p.h, x0 + fs * 2.5, y - fs * 0.35, fs * 0.62, '#fff', 0, false);
    const glyph = p.rel === 'mutual' ? '⇄' : p.rel === 'out' ? '→' : '←';
    const right = `${glyph} ${pts}`;
    ctx.font = `500 ${fs}px ${MONO}`;
    const name = fit(ctx, '@' + p.h, x1 - (x0 + fs * 3.4) - ctx.measureText(right).width - fs);
    text(ctx, name, x0 + fs * 3.4, y, fs, { font: MONO, w: 500 });
    ctx.font = `500 ${fs}px ${MONO}`;
    const nx = x0 + fs * 3.4 + ctx.measureText(name).width + fs * 0.4, rx = x1 - ctx.measureText(right).width - fs * 0.4;
    ctx.fillStyle = 'rgba(0,0,0,.25)'; for (let d = nx; d < rx; d += fs * 0.5) ctx.fillRect(d, y - fs * 0.12, 1.3, 1.3);
    text(ctx, right, x1, y, fs, { font: MONO, w: 500, align: 'right' });
  });
  y += fs * 1.4; dash(); y += fs * 1.7;
  const c = counts(s);
  text(ctx, `${L.two} ⇄`, x0, y, fs, { font: MONO }); text(ctx, `×${c.mutual}`, x1, y, fs, { font: MONO, align: 'right' }); y += fs * 1.2;
  const th = fs * 2.3;
  fillRR(ctx, x0 - fs * 0.5, y, x1 - x0 + fs, th, th / 2, C.dark);
  text(ctx, L.total, x0 + fs * 0.4, y + th * 0.66, fs * 1.1, { font: MONO, w: 700, color: '#fff' });
  text(ctx, String(total), x1 - fs * 0.4, y + th * 0.66, fs * 1.1, { font: MONO, w: 700, color: C.yellow, align: 'right' });
  y += th + fs * 1.3;
  const br = rng(hash(s.owner + 'bar')); const bh = fs * 2.4; let bx = x0 + pw * 0.06;
  ctx.fillStyle = C.ink;
  while (bx < x1 - pw * 0.06) { const w = (1 + Math.floor(br() * 3.2)) * (pw / 430); ctx.fillRect(bx, y, w, bh); bx += w + (1 + br() * 2.5) * (pw / 430); }
  y += bh + fs * 1.4;
  text(ctx, L.thanks, (x0 + x1) / 2, y, fs * 0.85, { font: MONO, color: C.dim, align: 'center' });
  ctx.restore();
}
