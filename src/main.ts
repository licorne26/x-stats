import {
  circle, compact, dedupe, engagement, followerStats, hours, lang as langMix, mix, ringify, split, weekday,
  type About, type Circle, type Lite, type Reply, type Tweet, type User,
} from './analyze';
import type { Rel } from './types';
import { draw, type Theme } from './render';
import { LOCALES, type Lang } from './locales';

const $ = <T extends Element = HTMLElement>(s: string, root: ParentNode = document) => root.querySelector(s) as T;
const $$ = <T extends Element = HTMLElement>(s: string, root: ParentNode = document) => [...root.querySelectorAll(s)] as T[];
const view = $('#view');
const DAY = 86400000;

// ---------- i18n ----------
let L: Lang = (() => { try { const s = localStorage.getItem('x-stats.lang'); if (s === 'en' || s === 'zh') return s; } catch {} return navigator.language.startsWith('zh') ? 'zh' : 'en'; })();
const t = (k: string, vars: Record<string, string | number> = {}) => (LOCALES[L].ui[k] ?? k).replace(/\{(\w+)\}/g, (_, v) => String(vars[v] ?? ''));
function applyStatic() {
  document.documentElement.lang = L === 'zh' ? 'zh-CN' : 'en';
  $$<HTMLElement>('[data-t]').forEach((el) => (el.textContent = t(el.dataset.t!)));
  $$<HTMLElement>('[data-t-label]').forEach((el) => { el.title = t(el.dataset.tLabel!); el.setAttribute('aria-label', el.title); });
  $('#lang').textContent = t('switchTo');
}

// ---------- utils ----------
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const safeImg = (u: string | null | undefined, h: string, big = false) =>
  u && /^https:\/\/(pbs|abs)\.twimg\.com\//.test(u) ? u.replace('_normal.', big ? '_400x400.' : '_bigger.') : `/api/a/${encodeURIComponent(h)}${big ? '?s=400' : ''}`;
const avatarHtml = (h: string, url: string | null | undefined, cls = 'av') =>
  `<img class="${cls}" src="${esc(safeImg(url, h))}" alt="" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'${cls}',textContent:'${esc(h[0]?.toUpperCase() || '?')}'}))" />`;
const ICON = {
  arrow: '<svg viewBox="0 0 24 24"><path d="M7 17 17 7M8 7h9v9"/></svg>',
  users: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 4.5a3.5 3.5 0 0 1 0 7M18 14c2 .7 3.5 3 3.5 6"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><circle cx="10" cy="8" r="3.5"/><path d="M4 20c0-3.3 2.7-6 6-6 1.5 0 2.9.5 4 1.5M18 13v6M15 16h6"/></svg>',
  doc: '<svg viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="18" rx="3"/><path d="M9 8h6M9 12h6M9 16h4"/></svg>',
  heart: '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>',
  reply: '<svg viewBox="0 0 24 24"><path d="M5 5h14v10H10l-5 4z"/></svg>',
  repost: '<svg viewBox="0 0 24 24"><path d="M7 7h11v5M17 17H6v-5M15 4l3 3-3 3M9 20l-3-3 3-3"/></svg>',
  eye: '<svg viewBox="0 0 24 24"><path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="2.6"/></svg>',
  clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="13" r="7.5"/><path d="M12 9.5V13l2.5 2M5 4 2.5 6.5M19 4l2.5 2.5"/></svg>',
};
// generic scalloped verification badge, coloured like X: blue / gold (orgs) / grey (government)
const badge = (type: string | null, size = 20) => {
  const fill = type === 'business' ? '#e2b719' : type === 'government' ? '#829aab' : '#1d9bf0';
  return `<svg class="vbadge" width="${size}" height="${size}" viewBox="0 0 22 22" aria-hidden="true"><path fill="${fill}" d="M20.4 11c0-1.3-.8-2.4-1.9-2.9.4-1.2.2-2.6-.7-3.5s-2.3-1.1-3.5-.7C13.8 2.8 12.6 2 11.4 2s-2.4.8-2.9 1.9c-1.2-.4-2.6-.2-3.5.7s-1.1 2.3-.7 3.5C3.2 8.6 2.4 9.7 2.4 11s.8 2.4 1.9 2.9c-.4 1.2-.2 2.6.7 3.5s2.3 1.1 3.5.7c.5 1.1 1.7 1.9 2.9 1.9s2.4-.8 2.9-1.9c1.2.4 2.6.2 3.5-.7s1.1-2.3.7-3.5c1.1-.5 1.9-1.6 1.9-2.9z"/><path fill="#fff" d="m9.7 14.7-3.1-3.1 1.3-1.3 1.8 1.8 4.6-4.6 1.3 1.3z"/></svg>`;
};
/** at = when the data was read; stale = the source is down and this is the last good copy */
type Dated<T> = T & { at?: number; stale?: boolean };
async function api<T>(path: string, tries = 2): Promise<Dated<T> | null> {
  for (let i = 0; i < tries; i++) {
    // the Worker already retried the source, so only a broken connection is worth another try
    try { const r = await fetch(path); return r.ok ? ((await r.json()) as Dated<T>) : null; } catch {}
    await new Promise((r) => setTimeout(r, 400));
  }
  return null;
}
async function pool<A, B>(items: A[], n: number, fn: (a: A) => Promise<B>, tick?: (done: number) => void): Promise<B[]> {
  const out: B[] = []; let i = 0, done = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k]); tick?.(++done); }
  }));
  return out;
}
const locale = () => (L === 'zh' ? 'zh-CN' : 'en-GB');
const fmtDate = (ms: number) => new Date(ms).toLocaleDateString(locale(), { year: 'numeric', month: 'short', day: 'numeric' });
const fmtShort = (ms: number) => new Date(ms).toLocaleDateString(locale(), { month: 'short', day: 'numeric' });
const hh = (n: number) => `${String(((n % 24) + 24) % 24).padStart(2, '0')}:00`;
function countUp(el: HTMLElement | null, to: number, fmt: (n: number) => string = compact, ms = 900) {
  if (!el) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) { el.textContent = fmt(to); return; }
  const t0 = performance.now();
  const step = (now: number) => { const k = Math.min(1, (now - t0) / ms); el.textContent = fmt(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
const dayLabels = () => LOCALES[L].days.short;
const dayLong = (d: number) => LOCALES[L].days.long[d];

// ---------- recent lookups (this browser only) ----------
interface Recent { h: string; name: string; avatar: string | null }
const recentGet = (): Recent[] => { try { return JSON.parse(localStorage.getItem('x-stats.recent') || '[]').slice(0, 6); } catch { return []; } };
const recentAdd = (r: Recent) => { try { localStorage.setItem('x-stats.recent', JSON.stringify([r, ...recentGet().filter((x) => x.h.toLowerCase() !== r.h.toLowerCase())].slice(0, 6))); } catch {} };

// ---------- search ----------
function bindSearch(form: HTMLFormElement) {
  const input = $<HTMLInputElement>('input', form), box = $<HTMLElement>('.suggest', form);
  let timer = 0, seq = 0, active = -1;
  const go = (h: string) => { const v = h.trim().replace(/^@/, '').replace(/^https?:\/\/(x|twitter)\.com\//, '').split(/[/?]/)[0]; if (/^[A-Za-z0-9_]{1,15}$/.test(v)) { box.hidden = true; input.blur(); navigate('/' + v); } };
  input.addEventListener('input', () => {
    clearTimeout(timer);
    const q = input.value.trim().replace(/^@/, '');
    if (q.length < 2) { box.hidden = true; return; }
    timer = window.setTimeout(async () => {
      const my = ++seq;
      const d = await api<{ users: { h: string; name: string; avatar: string; verified: boolean }[] }>(`/api/search?q=${encodeURIComponent(q)}`, 1);
      if (my !== seq || !d?.users?.length) { if (my === seq) box.hidden = true; return; }
      active = -1;
      box.innerHTML = d.users.map((u) => `<button type="button" data-h="${esc(u.h)}">${avatarHtml(u.h, u.avatar, 'ph')}<span><b>${esc(u.name)}${u.verified ? badge(null, 15) : ''}</b><small>@${esc(u.h)}</small></span></button>`).join('');
      box.hidden = false;
    }, 220);
  });
  input.addEventListener('keydown', (e) => {
    const items = $$<HTMLButtonElement>('button', box);
    if (box.hidden || !items.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); active = (active + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      items.forEach((b, i) => b.classList.toggle('on', i === active));
    } else if (e.key === 'Escape') box.hidden = true;
  });
  box.addEventListener('mousedown', (e) => { const b = (e.target as HTMLElement).closest('button'); if (b) { e.preventDefault(); go(b.dataset.h!); } });
  input.addEventListener('blur', () => setTimeout(() => (box.hidden = true), 150));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const on = box.querySelector<HTMLButtonElement>('button.on');
    go(on && !box.hidden ? on.dataset.h! : input.value);
  });
}

// ---------- routing ----------
function navigate(path: string) { history.pushState({}, '', path); route(); }
window.addEventListener('popstate', route);
document.addEventListener('click', (e) => {
  const a = (e.target as HTMLElement).closest('a[data-link]') as HTMLAnchorElement | null;
  if (a && !e.metaKey && !e.ctrlKey) { e.preventDefault(); navigate(a.getAttribute('href')!); }
});
let current = 0;
function route() {
  const h = decodeURIComponent(location.pathname.slice(1)).replace(/^@/, '').replace(/\/$/, '');
  const ok = /^[A-Za-z0-9_]{1,15}$/.test(h);
  $('#tabs').hidden = !ok; $('#navSearch').hidden = !ok;
  closeShare();
  if (ok) dashboard(h); else home();
  window.scrollTo({ top: 0 });
}

// ---------- home ----------
function home() {
  current++;
  document.title = t('homeDocTitle');
  const recent = recentGet();
  const dial = (() => {
    let s = '';
    for (let h = 0; h < 48; h++) { const a = (h / 48) * Math.PI * 2 - Math.PI / 2; const r1 = 46, r2 = h % 4 ? 50 : 53; s += `<line x1="${60 + Math.cos(a) * r1}" y1="${60 + Math.sin(a) * r1}" x2="${60 + Math.cos(a) * r2}" y2="${60 + Math.sin(a) * r2}" stroke="#fff" stroke-opacity="${h % 4 ? .25 : .6}"/>`; }
    return `<svg viewBox="0 0 120 120" class="mini-dial">${s}<circle cx="60" cy="60" r="38" fill="none" stroke="rgba(255,255,255,.1)" stroke-width="9"/><path d="M${60 + Math.cos(2.36) * 38} ${60 + Math.sin(2.36) * 38} A38 38 0 0 1 ${60 + Math.cos(3.14) * 38} ${60 + Math.sin(3.14) * 38}" fill="none" stroke="#f8d24c" stroke-width="9" stroke-linecap="round"/><text x="60" y="66" text-anchor="middle" font-size="19" font-weight="300" fill="#fff" font-family="Outfit">21:00</text></svg>`;
  })();
  view.innerHTML = `
    <section class="home">
      <h1>${esc(t('homeTitle')).replace('\n', '<br/>')}</h1>
      <p class="lede">${esc(t('homeLede'))}</p>
      <form class="search" id="homeSearch" autocomplete="off">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg>
        <input name="q" placeholder="@username" spellcheck="false" autofocus aria-label="X username" autocomplete="off" data-1p-ignore data-bwignore data-lpignore="true" data-form-type="other" />
        <button type="submit">${esc(t('go'))}</button>
        <div class="suggest" hidden></div>
      </form>
      ${recent.length ? `<div class="chips"><span>${esc(t('recent'))}</span>${recent.map((r) => `<a class="chip person" href="/${esc(r.h)}" data-link>${avatarHtml(r.h, r.avatar, 'cav')}@${esc(r.h)}</a>`).join('')}</div>` : ''}
    </section>
    <section class="bento">
      <article class="card feature">
        <div class="head"><h2>${esc(t('f1t'))}</h2><span class="pct">62%</span></div>
        <div class="segs demo"><div style="flex:40"><small>62%</small><div class="blk y">${esc(t('mutual'))}</div></div><div style="flex:36"><small>22%</small><div class="blk d">${esc(t('out'))}</div></div><div style="flex:38"><small>16%</small><div class="blk g">${esc(t('inn'))}</div></div></div>
        <p>${esc(t('f1p'))}</p>
      </article>
      <article class="card feature darkcard">
        <div class="head"><h2>${esc(t('f2t'))}</h2><span class="round dark">${ICON.clock}</span></div>
        ${dial}
        <p>${esc(t('f2p'))}</p>
      </article>
      <article class="card feature">
        <div class="head"><h2>${esc(t('f3t'))}</h2><span class="big">×300</span></div>
        <div class="demo-meters">${[['newbies', 22, true], ['noAvatar', 6, false], ['followBack', 14, false]].map(([k, v, y]) => `<div class="meter"><span>${esc(t(k as string))}</span><div class="track"><div class="fill ${y ? 'y' : ''}" style="width:${v}%"></div></div><span>${v}%</span></div>`).join('')}</div>
        <p>${esc(t('f3p'))}</p>
      </article>
      <article class="card feature yellowcard">
        <div class="head"><h2>${esc(t('f4t'))}</h2><span class="round">${ICON.arrow}</span></div>
        <div class="mini-orbit"><i class="glow"></i>${[[4, 'o1', ['m', 'o', 'm', 'n']], [7, 'o2', ['o', 'm', 'n', 'o', 'm', 'n', 'm']]].map(([n, cls, kinds]) => `<div class="orb ${cls}">${(kinds as string[]).map((k, i) => { const a = (i / (n as number)) * Math.PI * 2 + (cls === 'o2' ? 0.4 : 0); return `<i class="dot ${k}" style="left:${50 + Math.cos(a) * 50}%;top:${50 + Math.sin(a) * 50}%"></i>`; }).join('')}</div>`).join('')}<i class="me"></i></div>
        <p>${esc(t('f4p'))}</p>
      </article>
    </section>
    <section class="faq" aria-labelledby="faqTitle">
      <h2 id="faqTitle">${esc(t('faqTitle'))}</h2>
      ${[1, 2, 4, 5].map((i) => `<details class="card"${i === 1 ? ' open' : ''}><summary>${esc(t('q' + i))}</summary><p>${esc(t('a' + i))}</p></details>`).join('')}
    </section>`;
  bindSearch($('#homeSearch'));
}

const COUNTS = [12, 24, 48, 72, 100];

// ---------- dashboard ----------
type People = Circle['people'];
interface State {
  h: string; user?: User; about?: About | null; tweets?: Tweet[]; partial?: boolean; staleAt?: number;
  circle?: Circle; convCount?: number; fans?: User[]; weekOffset: number;
  rel: Rel | 'all'; count: number; topOpen: boolean;
}
let S: State = { h: '', weekOffset: 0, rel: 'all', count: 24, topOpen: false };

async function dashboard(h: string) {
  const my = ++current;
  S = { h, weekOffset: 0, rel: 'all', count: 24, topOpen: false };
  document.title = t('userDocTitle', { h });
  $<HTMLInputElement>('#navSearch input').value = '';
  view.innerHTML = `
    <section class="hero" id="overview">
      <div>
        <h1 id="hello">@${esc(h)}</h1>
        <div class="mix" id="mix"></div>
      </div>
      <div class="stats" id="stats"></div>
      <div class="progress-note" id="note"><i class="spin"></i><span>${esc(t('loadingUser'))}</span></div>
    </section>
    <section class="grid">
      <article class="card profile skeleton" id="c-profile"></article>
      <article class="card skeleton" id="c-week"></article>
      <article class="card skeleton" id="c-time"></article>
      <div class="stack">
        <article class="card skeleton" id="c-mutual"></article>
        <article class="card darklist skeleton" id="c-top" style="min-height:360px"></article>
      </div>
      <article class="card acc skeleton" id="c-facts"></article>
      <article class="card span2 skeleton" id="c-cal"></article>
      <article class="card span2 orbitcard skeleton" id="c-orbit"></article>
      <article class="card span2 skeleton" id="c-fans"></article>
      <article class="card span4 bare skeleton" id="c-posts"></article>
    </section>`;
  const live = () => my === current;
  const note = (msg: string, spin = true) => { const n = $('#note'); if (n) n.innerHTML = `${spin ? '<i class="spin"></i>' : ''}<span>${esc(msg)}</span>`; };

  // remember the oldest fallback copy in use, so the page can say how old its data is
  const age = (d: Dated<unknown> | null) => { if (live() && d?.stale && d.at) S.staleAt = Math.min(S.staleAt ?? Infinity, d.at); };

  const u = await api<{ user: User; about: About | null }>(`/api/user/${h}`, 3);
  if (!live()) return;
  age(u);
  if (!u) { view.innerHTML = errorView(); $('#retry')?.addEventListener('click', route); return; }
  S.user = u.user; S.about = u.about;
  recentAdd({ h: u.user.h, name: u.user.name, avatar: u.user.avatar });
  renderHero(true); renderProfile(); renderFacts();

  if (u.user.protected) {
    note(t('protected'), false);
    ['c-week', 'c-time', 'c-mutual', 'c-top', 'c-cal', 'c-orbit', 'c-posts', 'c-fans'].forEach((id) => fill(id, `<p class="empty">${esc(t('protected'))}</p>`));
    return;
  }
  note(t('loadingTweets'));
  // Two feeds: posts, and posts with replies. Either one can fill the page if the other fails,
  // so show whichever arrives first and merge the second. Followers wait, to go easy on the source.
  type Feed = { items: Tweet[]; partial: boolean };
  const paintTweets = () => { renderHero(false); renderWeek(); renderTime(); renderCal(); renderPosts(); renderFacts(); };
  const feed = (q: string) => api<Feed>(`/api/tweets/${h}${q}`).then((d) => {
    if (live() && d?.items.length && !S.tweets) { S.tweets = d.items; paintTweets(); }
    return d;
  });
  const [a, b] = await Promise.all([feed(''), feed('?replies=1')]);
  if (!live()) return;
  age(a); age(b);
  // the first copy of a post wins, so the newer feed goes first
  S.tweets = dedupe([a, b].sort((x, y) => (y?.at || 0) - (x?.at || 0)).map((d) => d?.items || []));
  S.partial = !a || !b || a.partial || b.partial;
  paintTweets();

  const fansP = api<{ users: User[] }>(`/api/followers/${h}`);
  const { originals, replies } = split(S.tweets, h);
  const convTargets = originals.filter((x) => x.replies > 0).slice(0, 12);
  const rtTargets = originals.filter((x) => x.reposts > 0).slice(0, 6);
  note(`${t('loadingConv')} 0/${convTargets.length}`);
  const convs = await pool(convTargets, 2, (x) => api<{ replies: Reply[] }>(`/api/conv/${x.id}`).then((d) => { age(d); return d?.replies || []; }),
    (n) => live() && note(`${t('loadingConv')} ${n}/${convTargets.length}`));
  const reps = await pool(rtTargets, 2, (x) => api<{ users: Lite[] }>(`/api/reposts/${x.id}`, 1).then((d) => { age(d); return d?.users || []; }));
  if (!live()) return;
  S.convCount = convTargets.length;
  S.circle = circle(h, replies, convs, reps, 1000);
  renderMutual(); renderTop(); renderOrbit();
  note(t('loadingFans'));
  const fans = await fansP;
  if (!live()) return;
  age(fans);
  S.fans = fans?.users || [];
  renderFans();
  const when = S.staleAt ? t('stale', { t: new Date(S.staleAt).toLocaleString(locale(), { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) })
    : `${t('done')} · ${new Date().toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })}`;
  note(`${when}${S.partial ? ' · ' + t('partial') : ''}`, false);
}

function fill(id: string, html: string) { const el = document.getElementById(id); if (el) { el.classList.remove('skeleton'); el.innerHTML = html; } return el; }
function errorView() {
  return `<section class="err"><h2>${esc(t('notFound'))}</h2><p>${esc(t('notFoundP'))}</p>
    <div class="chips"><button class="btn" id="retry">${esc(t('retry'))}</button><a class="btn light" href="/" data-link>${esc(t('home'))}</a></div></section>`;
}

function renderHero(first: boolean) {
  const u = S.user!;
  $('#hello').innerHTML = `${esc(t('hello'))}${esc(u.name || u.h)}`;
  if (first) {
    $('#stats').innerHTML = ([[ICON.users, t('followers'), u.followers], [ICON.plus, t('following'), u.following], [ICON.doc, t('posts'), u.statuses]] as [string, string, number][])
      .map(([ico, lab, n], i) => `<div class="stat" title="${n.toLocaleString()}"><span class="lab"><span class="ico">${ico}</span>${esc(lab)}</span><span class="n" data-i="${i}">0</span></div>`).join('');
    [u.followers, u.following, u.statuses].forEach((n, i) => countUp($(`.stat .n[data-i="${i}"]`), n));
  }
  if (!S.tweets) return;
  const m = mix(S.tweets, S.h);
  const w = (p: number) => `flex:${Math.max(p, 6)} 1 0`;
  const seg = (lab: string, cls: string, p: number, n: number, style: string) => `<div class="seg" style="${style}" title="${n}"><span>${esc(lab)}</span><div class="pill ${cls}">${p}%</div></div>`;
  $('#mix').innerHTML = seg(t('originals'), 'dark', m.originals, m.counts.originals, w(m.originals)) + seg(t('replies'), 'yellow', m.replies, m.counts.replies, w(m.replies))
    + seg(t('rts'), 'hatch', m.rts, m.counts.rts, w(m.rts)) + seg(t('media'), 'outline', m.media, m.counts.media, 'flex:0 0 auto');
}

function renderProfile() {
  const u = S.user!;
  const year = new Date(u.joined).getFullYear();
  const vt = u.vtype === 'business' ? t('verifiedBiz') : u.vtype === 'government' ? t('verifiedGov') : t('verifiedBlue');
  fill('c-profile', `
    <img class="photo" src="${esc(safeImg(u.avatar, u.h, true))}" alt="" />
    <div class="meta"><div><b>${esc(u.name)}${u.verified ? `<span class="vwrap" title="${esc(vt)}">${badge(u.vtype, 20)}</span>` : ''}</b><small>@${esc(u.h)}${u.location ? ' · ' + esc(u.location) : ''}</small></div>
    <a class="glass" href="https://x.com/${esc(u.h)}" target="_blank" rel="noopener">${year ? esc(t('joinedYear', { y: year })) : 'X ↗'}</a></div>`);
}

function renderWeek() {
  const { originals } = split(S.tweets!, S.h);
  if (!originals.length) return fill('c-week', `<div class="head"><h2>${esc(t('views'))}</h2></div><p class="empty">${esc(t('noData'))}</p>`);
  const wk = weekday(originals);
  const avgAll = originals.reduce((s, x) => s + x.views, 0) / originals.length;
  const max = Math.max(...wk.avg, 1);
  const labels = dayLabels();
  const el = fill('c-week', `
    <div class="head"><h2>${esc(t('views'))}</h2><a class="arrow" href="#posts" data-scroll="c-posts">${ICON.arrow}</a></div>
    <div class="bignote"><span class="big" id="wkBig">${compact(avgAll)}</span><span class="sub" id="wkSub" style="white-space:pre-line">${esc(t('perPost', { n: originals.length }))}</span></div>
    <div class="bars">${wk.avg.map((v, i) => `<button type="button" class="bar ${i === wk.best && v ? 'best' : ''} ${wk.n[i] ? '' : 'none'}" data-d="${i}">
      ${i === wk.best && v ? `<em class="tag">${compact(v)}</em>` : ''}<i style="height:${wk.n[i] ? Math.max(10, (v / max) * 92) : 40}px"></i><em class="dot"></em>${labels[i]}</button>`).join('')}</div>`)!;
  const big = $('#wkBig', el), sub = $('#wkSub', el);
  const reset = () => { big.textContent = compact(avgAll); sub.textContent = t('perPost', { n: originals.length }); $$('.bar', el).forEach((b) => b.classList.remove('hover')); };
  $$<HTMLButtonElement>('.bar', el).forEach((b) => {
    const show = () => { const d = +b.dataset.d!; if (!wk.n[d]) return; big.textContent = compact(wk.avg[d]); sub.textContent = t('dayNote', { d: dayLong(d), n: wk.n[d] }); $$('.bar', el).forEach((x) => x.classList.toggle('hover', x === b)); };
    b.addEventListener('mouseenter', show); b.addEventListener('focus', show); b.addEventListener('click', show);
  });
  $('.bars', el).addEventListener('mouseleave', reset);
}

function renderTime() {
  const { originals } = split(S.tweets!, S.h);
  if (!originals.length) return fill('c-time', `<div class="head"><h2>${esc(t('bestTime'))}</h2></div><p class="empty">${esc(t('noData'))}</p>`);
  const hr = hours(originals);
  const maxN = Math.max(...hr.n, 1);
  const cx = 110, cy = 110, R = 80;
  const pt = (h: number, r: number) => { const a = (h / 24) * Math.PI * 2 - Math.PI / 2; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; };
  let ticks = '';
  for (let h = 0; h < 24; h++) for (let k = 0; k < 4; k++) {
    const q = h + k / 4; const [x1, y1] = pt(q, R + 10); const [x2, y2] = pt(q, R + (k ? 14 : 18));
    ticks += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#2a2a2a" stroke-opacity="${k ? .25 : .6}" stroke-width="${k ? 1 : 1.6}"/>`;
  }
  let bars = '', wedges = '';
  for (let h = 0; h < 24; h++) {
    if (hr.n[h]) {
      const [x1, y1] = pt(h + .5, R - 24); const [x2, y2] = pt(h + .5, R - 24 + 4 + (hr.n[h] / maxN) * 14);
      bars += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#2a2a2a" stroke-opacity=".55" stroke-width="3" stroke-linecap="round"/>`;
    }
    const [a1, b1] = pt(h, R + 20), [a2, b2] = pt(h + 1, R + 20), [a3, b3] = pt(h + 1, 30), [a4, b4] = pt(h, 30);
    wedges += `<path class="wedge" data-h="${h}" d="M${a1} ${b1} A${R + 20} ${R + 20} 0 0 1 ${a2} ${b2} L${a3} ${b3} A30 30 0 0 0 ${a4} ${b4}Z"/>`;
  }
  const arc = (from: number, to: number, r: number) => { const [x1, y1] = pt(from, r), [x2, y2] = pt(to, r); return `M${x1} ${y1} A${r} ${r} 0 ${to - from > 12 ? 1 : 0} 1 ${x2} ${y2}`; };
  const el = fill('c-time', `
    <div class="head"><h2>${esc(t('bestTime'))}</h2><span class="arrow">${ICON.arrow}</span></div>
    <div class="dial"><svg viewBox="0 0 220 220">${ticks}
      <circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="rgba(0,0,0,.06)" stroke-width="14"/>
      <path id="bestArc" d="${arc(hr.best, hr.best + 3, R)}" fill="none" stroke="#f8d24c" stroke-width="14" stroke-linecap="round"/>
      <path id="hoverArc" d="" fill="none" stroke="#2a2a2a" stroke-width="14" stroke-linecap="round" opacity="0"/>
      ${bars}${wedges}
      <text id="dialMain" x="${cx}" y="${cy + 4}" text-anchor="middle" font-size="30" font-weight="300" font-family="Outfit, sans-serif" fill="#1f1f1f">${hh(hr.best)}</text>
      <text id="dialSub" x="${cx}" y="${cy + 22}" text-anchor="middle" font-size="10.5" fill="#707070" font-family="Outfit, 'Noto Sans SC', sans-serif">– ${hh(hr.best + 3)} · ${esc(t('engagementNote'))}</text>
    </svg></div>
    <div class="dial-foot"><span class="mini-pill">${esc(t('busiest', { h: hr.busiest }))}</span><span class="round dark" title="${esc(Intl.DateTimeFormat().resolvedOptions().timeZone)}">${ICON.clock}</span></div>`)!;
  const main = $('#dialMain', el), sub = $('#dialSub', el), hov = $('#hoverArc', el);
  $$<SVGPathElement>('.wedge', el).forEach((w) => w.addEventListener('mouseenter', () => {
    const h = +w.dataset.h!;
    main.textContent = hh(h);
    sub.textContent = t('hourNote', { n: hr.n[h], e: compact(hr.avg[h]) });
    hov.setAttribute('d', arc(h + 0.08, h + 0.92, R)); hov.setAttribute('opacity', hr.n[h] ? '.85' : '.2');
  }));
  $('svg', el).addEventListener('mouseleave', () => { main.textContent = hh(hr.best); sub.textContent = `– ${hh(hr.best + 3)} · ${t('engagementNote')}`; hov.setAttribute('opacity', '0'); });
}

function relLabel(r: Rel | 'all') { return t(r === 'mutual' ? 'mutual' : r === 'out' ? 'out' : r === 'in' ? 'inn' : 'all'); }

function renderMutual() {
  const c = S.circle!;
  const total = Math.max(1, c.mutual + c.out + c.inn);
  const p = (n: number) => Math.round((n / total) * 100);
  if (!c.people.length) return fill('c-mutual', `<div class="head"><h2>${esc(t('mutualTitle'))}</h2></div><p class="empty">${esc(t('noData'))}</p>`);
  const seg = (rel: Rel, n: number, cls: string) => `<button type="button" class="segbtn ${S.rel === rel ? 'on' : ''}" data-rel="${rel}" style="flex:${Math.max(p(n), 24)}" title="${esc(t('of', { n }))}"><small>${p(n)}%</small><div class="blk ${cls}">${esc(relLabel(rel))}</div></button>`;
  const el = fill('c-mutual', `
    <div class="head"><h2>${esc(t('mutualTitle'))}</h2><span class="pct" id="mutPct">0%</span></div>
    <div class="segs">${seg('mutual', c.mutual, 'y')}${seg('out', c.out, 'd')}${seg('in', c.inn, 'g')}</div>`)!;
  countUp($('#mutPct', el), p(c.mutual), (n) => `${Math.round(n)}%`);
  $$<HTMLButtonElement>('.segbtn', el).forEach((b) => b.addEventListener('click', () => setRel(S.rel === b.dataset.rel ? 'all' : (b.dataset.rel as Rel))));
}
function setRel(r: Rel | 'all') {
  S.rel = r;
  $$<HTMLButtonElement>('#c-mutual .segbtn').forEach((b) => b.classList.toggle('on', b.dataset.rel === r));
  renderTop(); applyOrbitFilter();
  $$<HTMLButtonElement>('#c-orbit .relchip').forEach((b) => b.classList.toggle('on', b.dataset.rel === r));
}
const filtered = (): People => (S.rel === 'all' ? S.circle!.people : S.circle!.people.filter((p) => p.rel === S.rel));

function renderTop() {
  const list = filtered();
  const shown = S.topOpen ? list : list.slice(0, 7);
  const el = fill('c-top', `
    <div class="head"><div><h2>${esc(t('topCircle'))}</h2><span class="sub">${esc(relLabel(S.rel))}</span></div><span class="count">${shown.length}/${list.length}</span></div>
    ${shown.length ? `<ul class="people ${S.topOpen ? 'open' : ''}">${shown.map((p) => `<li>
      <a href="/${esc(p.h)}" data-link>${avatarHtml(p.h, p.avatar)}</a>
      <a href="/${esc(p.h)}" data-link class="who"><b>${esc(p.name || p.h)}</b><small>${[p.inReplies && t('theyReplied', { n: p.inReplies }), p.outReplies && t('youReplied', { n: p.outReplies }), p.reposted && t('reposted', { n: p.reposted })].filter(Boolean).map(esc).join(' · ')}</small></a>
      <span class="tick ${p.rel === 'mutual' ? 'y' : p.rel === 'out' ? 'b' : 'p'}" title="${esc(relLabel(p.rel))}"></span></li>`).join('')}</ul>` : `<p class="empty">${esc(t('noData'))}</p>`}
    ${list.length > 7 ? `<button type="button" class="more-btn" id="topMore">${esc(S.topOpen ? t('showLess') : t('showAll'))}</button>` : ''}`)!;
  $('#topMore', el)?.addEventListener('click', () => { S.topOpen = !S.topOpen; renderTop(); });
}

function renderFacts() {
  const u = S.user!, a = S.about;
  const langs = S.tweets ? langMix(S.tweets.filter((x) => x.author.toLowerCase() === S.h.toLowerCase())) : [];
  const m = S.tweets ? mix(S.tweets, S.h) : null;
  const row = (k: string, v: unknown) => (v || v === 0 ? `<dt>${esc(t(k))}</dt><dd>${esc(v)}</dd>` : '');
  const open = new Set($$<HTMLDetailsElement>('#c-facts details').map((d, i) => (d.open ? i : -1)).filter((i) => i >= 0));
  const isOpen = (i: number) => (open.size ? open.has(i) : i === 0) ? 'open' : '';
  fill('c-facts', `
    <details ${isOpen(0)}><summary>${esc(t('profile'))}</summary><dl class="kv">
      ${row('basedIn', a?.basedIn)}${row('source', a?.source)}${row('renames', a?.renames)}${row('joinedAt', u.joined ? fmtDate(u.joined) : '')}${row('location', u.location)}
    </dl></details>
    <details ${isOpen(1)}><summary>${esc(t('bio'))}</summary><p class="desc">${esc(u.desc || t('none'))}</p>${u.website ? `<dl class="kv"><dt>${esc(t('website'))}</dt><dd><a href="https://${esc(u.website)}" target="_blank" rel="noopener nofollow">${esc(u.website)}</a></dd></dl>` : ''}</details>
    <details ${isOpen(2)}><summary>${esc(t('language'))}</summary><div class="langbars">${langs.map((l) => `<div class="meter"><span>${esc(l.k)}</span><div class="track"><div class="fill y" style="width:${l.pct}%"></div></div><span>${l.pct}%</span></div>`).join('') || `<p class="desc">${esc(t('none'))}</p>`}</div></details>
    <details ${isOpen(3)}><summary>${esc(t('contentMix'))}</summary><dl class="kv">${m ? row('originals', m.counts.originals) + row('replies', m.counts.replies) + row('rts', m.counts.rts) + row('media', m.counts.media) : ''}</dl></details>`);
}

function renderCal() {
  const { originals } = split(S.tweets!, S.h);
  const end = new Date(); end.setHours(23, 59, 59, 999);
  const endMs = end.getTime() - S.weekOffset * 7 * DAY;
  const oldest = originals.length ? originals[originals.length - 1].at : Date.now();
  const days = Array.from({ length: 7 }, (_, i) => endMs - (6 - i) * DAY);
  const week = originals.filter((x) => x.at > days[0] - DAY && x.at <= endMs);
  const best = [...week].sort((a, b) => engagement(b) - engagement(a))[0];
  const views = week.reduce((a, x) => a + x.views, 0);
  const perDay = days.map((d) => week.filter((x) => x.at > d - DAY && x.at <= d).length);
  const busiest = perDay.indexOf(Math.max(...perDay));
  const today = new Date().toDateString();
  const month = new Date(days[6]).toLocaleDateString(locale(), { year: 'numeric', month: 'long' });
  const range = `${fmtShort(days[0])} – ${fmtShort(days[6])}`;
  const el = fill('c-cal', `
    <div class="cal-head" id="posts">
      <div><h2>${esc(t('week'))}</h2><span class="sub">${esc(month)} · ${esc(range)}</span></div>
      <div class="cal-navs">
        <button class="cal-nav" id="prevW" aria-label="${esc(t('prev'))}" ${oldest > days[0] - DAY ? 'disabled' : ''}>←</button>
        <button class="cal-nav" id="nextW" aria-label="${esc(t('next'))}" ${S.weekOffset === 0 ? 'disabled' : ''}>→</button>
      </div>
    </div>
    <div class="cal-sum">
      <span class="sum dark"><b>${week.length}</b>${esc(t('weekPosts'))}</span>
      <span class="sum"><b>${compact(views)}</b>${esc(t('weekViews'))}</span>
      ${week.length ? `<span class="sum yellow"><b>${esc(t('dayName', { d: dayLong(new Date(days[busiest]).getDay()) }))}</b>${esc(t('weekBusiest'))}</span>` : ''}
    </div>
    <div class="cal">${days.map((d, di) => {
      const dd = new Date(d), start = d - DAY + 1;
      const list = originals.filter((x) => x.at >= start && x.at <= d).sort((a, b) => a.at - b.at);
      return `<div class="day ${dd.toDateString() === today ? 'today' : ''} ${di === busiest && list.length ? 'busy' : ''}"><div class="dh">${esc(dayLong(dd.getDay()))}<b>${dd.getDate()}</b></div>
        ${list.slice(0, 3).map((x) => `<a class="ev ${best && x.id === best.id ? 'top' : ''}" title="${esc(x.text)}" href="https://x.com/${esc(S.h)}/status/${esc(x.id)}" target="_blank" rel="noopener">
          ${best && x.id === best.id ? `<span class="crown">${esc(t('weekBest'))}</span>` : ''}
          <span class="tm"><span>${new Date(x.at).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })}</span></span>
          <p>${esc(x.text || '📷')}</p>
          <span class="ev-foot"><span>${ICON.eye}${compact(x.views)}</span><span>${ICON.heart}${compact(x.likes)}</span></span></a>`).join('')}
        ${list.length > 3 ? `<span class="more">+${list.length - 3}</span>` : ''}
        ${list.length ? '' : '<span class="nopost"></span>'}</div>`;
    }).join('')}</div>`)!;
  $('#prevW', el)?.addEventListener('click', () => { S.weekOffset++; renderCal(); });
  $('#nextW', el)?.addEventListener('click', () => { S.weekOffset = Math.max(0, S.weekOffset - 1); renderCal(); });
}

function renderOrbit() {
  const c = S.circle!, u = S.user!;
  const people = ringify(c.people, S.count);
  const four = people.some((p) => p.ring === 4);
  const radii = four ? [0.22, 0.31, 0.405, 0.49] : [0.27, 0.39, 0.49];
  const size = four ? [9, 7, 5.6, 4.6] : [11, 8.5, 6.8];
  const rings = radii.map((_, k) => people.filter((p) => p.ring === k + 1));
  const nodes = rings.flatMap((list, i) => list.map((p, j) => {
    const a = -Math.PI / 2 + ((j + (i % 2 ? 0.5 : 0)) / list.length) * Math.PI * 2;
    const s = Math.min(size[i], (Math.PI * radii[i] * 200) / Math.max(list.length, 1) * 0.42);
    return `<a class="node ${p.rel}" data-rel="${p.rel}" data-h="@${esc(p.h)}" href="/${esc(p.h)}" data-link style="left:${50 + Math.cos(a) * radii[i] * 100}%;top:${50 + Math.sin(a) * radii[i] * 100}%;width:${s}%;height:${s}%;--d:${(i * 0.15 + j * 0.02).toFixed(2)}s">${avatarHtml(p.h, p.avatar)}</a>`;
  })).join('');
  const counts = COUNTS.filter((n, i) => i === 0 || c.people.length > COUNTS[i - 1]);
  const el = fill('c-orbit', `
    <div class="head" id="circle"><div><h2>${esc(t('orbitTitle'))}</h2><span class="sub">${esc(t('orbitSub', { n: S.convCount || 0 }))}</span></div>
      <button class="btn yellow" id="shareBtn">${esc(t('share'))}</button></div>
    ${c.people.length ? `
    <div class="toolbar">
      <div class="chipset">${counts.map((n) => `<button type="button" class="cnt ${S.count === n ? 'on' : ''}" data-n="${n}">${esc(t('people', { n }))}</button>`).join('')}</div>
      <div class="chipset">${(['all', 'mutual', 'out', 'in'] as const).map((r) => `<button type="button" class="relchip ${S.rel === r ? 'on' : ''}" data-rel="${r}">${r === 'all' ? '' : `<i class="lg ${r}"></i>`}${esc(relLabel(r))}</button>`).join('')}</div>
    </div>
    <div class="orbit">
      ${radii.map((r, i) => `<span class="ring r${i + 1}" style="left:${50 - r * 100}%;top:${50 - r * 100}%;width:${r * 200}%;height:${r * 200}%"></span>`).join('')}
      <span class="node me" data-h="@${esc(u.h)}" style="left:50%;top:50%;width:19%;height:19%">${avatarHtml(u.h, u.avatar)}</span>
      ${nodes}</div>` : `<p class="empty">${esc(t('noData'))}</p>`}`)!;
  $('#shareBtn', el)?.addEventListener('click', openShare);
  $$<HTMLButtonElement>('.cnt', el).forEach((b) => b.addEventListener('click', () => { S.count = +b.dataset.n!; renderOrbit(); }));
  $$<HTMLButtonElement>('.relchip', el).forEach((b) => b.addEventListener('click', () => setRel(b.dataset.rel as Rel | 'all')));
  applyOrbitFilter();
}
function applyOrbitFilter() {
  $$<HTMLElement>('#c-orbit .node[data-rel]').forEach((n) => n.classList.toggle('dim', S.rel !== 'all' && n.dataset.rel !== S.rel));
}

function renderFans() {
  const fans = S.fans || [];
  if (!fans.length) return fill('c-fans', `<div class="head" id="fans"><h2>${esc(t('fans'))}</h2></div><p class="empty">${esc(t('noData'))}</p>`);
  const f = followerStats(fans);
  const meter = (k: string, v: number, y = false) => `<div class="meter" title="${esc(t('countHint', { n: Math.round((v / 100) * f.sample), total: f.sample }))}"><span>${esc(t(k))}</span><div class="track"><div class="fill ${y ? 'y' : ''}" style="--w:${v}%"></div></div><span>${v}%</span></div>`;
  const bmax = Math.max(...f.buckets, 1), btop = f.buckets.indexOf(bmax);
  const blabels = ['<100', '100–1k', '1k–10k', '10k+'];
  const el = fill('c-fans', `
    <div class="head" id="fans"><div><h2>${esc(t('fans'))}</h2><span class="sub">${esc(t('fansSub', { n: f.sample }))}</span></div>
      <div class="fan-kpis"><span class="kpi dark"><b id="fanMed">0</b>${esc(t('median'))}</span><span class="kpi yellow"><b>${f.verified}%</b>${esc(t('verifiedFans'))}</span></div></div>
    <div class="fans-grid">
      <div class="fans-meters">${meter('newbies', f.newbies, true)}${meter('noAvatar', f.noAvatar)}${meter('quiet', f.quiet)}${meter('followBack', f.followBack)}</div>
      <div class="hist">
        <span class="sub">${esc(t('fanSize'))}</span>
        <div class="hbars">${f.buckets.map((v, i) => `<div class="hbar ${i === btop ? 'top' : ''}" title="${esc(t('countHint', { n: Math.round((v / 100) * f.sample), total: f.sample }))}">
          <em>${v}%</em><i style="--h:${Math.max(6, (v / bmax) * 100)}%"></i><span>${blabels[i]}</span></div>`).join('')}</div>
      </div>
    </div>
    <div class="fans-row">
      <div><span class="sub">${esc(t('latestFans'))}</span>
        <div class="stack-av">${f.latest.map((u) => `<a href="/${esc(u.h)}" data-link title="@${esc(u.h)} · ${esc(compact(u.followers))}">${avatarHtml(u.h, u.avatar)}</a>`).join('')}</div></div>
    </div>
    <span class="sub">${esc(t('biggest'))}</span>
    <div class="bigfans">${f.big.map((b, i) => `<a href="/${esc(b.h)}" data-link class="${i === 0 ? 'first' : ''}">${avatarHtml(b.h, b.avatar)}<span>@${esc(b.h)}</span><b>${compact(b.followers)}</b></a>`).join('')}</div>`)!;
  countUp($('#fanMed', el), f.median);
  requestAnimationFrame(() => el.classList.add('grow'));
}

// Masonry: cards keep their rank order but go to the shortest column, so tall photos show in full.
const postCols = () => (innerWidth > 1100 ? 3 : innerWidth > 700 ? 2 : 1);
let lastCols = 0;
function renderPosts() {
  const { originals } = split(S.tweets!, S.h);
  const top = [...originals].sort((a, b) => engagement(b) - engagement(a)).slice(0, 9);
  const maxE = Math.max(...top.map(engagement), 1);
  const n = (lastCols = postCols());
  const cols: string[][] = Array.from({ length: n }, () => []);
  const heights = Array(n).fill(0);
  top.forEach((x, i) => {
    const ratio = x.thumb && x.tw && x.th ? Math.min(x.th / x.tw, 1.34) : x.thumb ? 0.75 : 0;
    const est = 190 + ratio * 330 + Math.min(x.text.length, 140) * 0.35;
    const k = heights.indexOf(Math.min(...heights));
    heights[k] += est;
    const img = x.thumb ? `<div class="thumb" style="aspect-ratio:${x.tw && x.th ? `${x.tw}/${Math.min(x.th, Math.round(x.tw * 1.34))}` : '4/3'}"><img src="${esc(x.thumb)}${x.thumb.includes('?') ? '' : '?name=small'}" alt="" loading="lazy" />${x.media === 'video' ? '<span class="play">▶</span>' : ''}</div>` : '';
    cols[k].push(`<a class="card pcard ${i === 0 ? 'dark' : ''}" href="https://x.com/${esc(S.h)}/status/${esc(x.id)}" target="_blank" rel="noopener">
      <div class="pc-top"><span class="rank">${String(i + 1).padStart(2, '0')}</span><span class="date">${esc(fmtShort(x.at))}</span></div>
      ${img}
      ${x.text ? `<p>${esc(x.text)}</p>` : ''}
      <div class="pc-foot">
        <div><span class="pc-big">${compact(x.views)}</span><span class="pc-lab">${ICON.eye}</span></div>
        <div class="pc-pills"><span title="${esc(t('likes'))}">${ICON.heart}${compact(x.likes)}</span><span title="${esc(t('replyN'))}">${ICON.reply}${compact(x.replies)}</span><span title="${esc(t('reposts'))}">${ICON.repost}${compact(x.reposts)}</span></div>
      </div>
      <div class="pc-bar"><i style="width:${Math.round((engagement(x) / maxE) * 100)}%"></i></div>
    </a>`);
  });
  fill('c-posts', `
    <div class="head posts-head"><div><h2>${esc(t('topPosts'))}</h2><span class="sub">${esc(t('topPostsSub'))}</span></div><a class="arrow" href="https://x.com/${esc(S.h)}" target="_blank" rel="noopener">${ICON.arrow}</a></div>
    ${top.length ? `<div class="masonry" style="--cols:${n}">${cols.map((c) => `<div class="mcol">${c.join('')}</div>`).join('')}</div>` : `<p class="empty">${esc(t('noData'))}</p>`}`);
}
addEventListener('resize', () => { if (S.tweets && postCols() !== lastCols && document.getElementById('c-posts')) renderPosts(); });

// ---------- share image ----------
const shareImgs = new Map<string, HTMLImageElement | null>();
let shareCleanup: (() => void) | null = null;
function closeShare() { shareCleanup?.(); shareCleanup = null; const m = $('#modal'); m.hidden = true; m.innerHTML = ''; }

function openShare() {
  const c = S.circle!; const u = S.user!;
  let theme: Theme = 'orbit', count = S.count, names = true, animate = true, recording = false;
  const modal = $('#modal');
  modal.hidden = false;
  const counts = COUNTS.filter((n, i) => i === 0 || c.people.length > COUNTS[i - 1]);
  modal.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(t('shareTitle'))}">
    <div class="cvwrap"><canvas id="shareCv" width="1080" height="1350"></canvas></div>
    <div class="side">
      <div class="side-head"><h3>${esc(t('shareTitle'))}</h3><button class="icon-btn x" id="closeM" aria-label="${esc(t('close'))}">✕</button></div>
      <span class="sub lab">${esc(t('theme'))}</span>
      <div class="seg-btns" id="shareTheme">${(['orbit', 'card', 'receipt'] as Theme[]).map((k, i) => `<button data-k="${k}" class="${i ? '' : 'on'}">${esc(t(['orbit', 'cons', 'receipt'][i]))}</button>`).join('')}</div>
      <span class="sub lab">${esc(t('count'))}</span>
      <div class="seg-btns" id="shareCount" style="grid-template-columns:repeat(${counts.length},1fr)">${counts.map((n) => `<button data-n="${n}" class="${n === count ? 'on' : ''}">${n}</button>`).join('')}</div>
      <span class="sub lab">${esc(t('size'))}</span>
      <select id="shareSize" aria-label="${esc(t('size'))}"><option value="1080x1350">4:5 · ${esc(t('feedPost'))}</option><option value="1080x1080">1:1</option><option value="1600x900">16:9</option><option value="1080x1920">9:16 · Story</option></select>
      <div class="toggles">
        <label class="toggle"><input type="checkbox" id="shNames" checked /><span></span>${esc(t('names'))}</label>
        <label class="toggle"><input type="checkbox" id="shAnim" checked /><span></span>${esc(t('animate'))}</label>
      </div>
      <div class="actions-bar">
        <button class="btn" id="dl">${esc(t('download'))}</button>
        <button class="btn yellow" id="rec">${esc(t('record'))}</button>
        <span class="sub" id="shareHint" aria-live="polite"></span>
      </div>
    </div></div>`;
  const cv = $<HTMLCanvasElement>('#shareCv'); const ctx = cv.getContext('2d')!;
  const img = (h: string) => {
    const k = h.toLowerCase();
    if (shareImgs.has(k)) return shareImgs.get(k)!;
    shareImgs.set(k, null);
    const known = k === u.h.toLowerCase() ? u.avatar : c.people.find((p) => p.h.toLowerCase() === k)?.avatar;
    const im = new Image(); im.onload = () => { shareImgs.set(k, im); if (!animate) paint(); };
    im.src = known && /^https:\/\/(pbs|abs)\.twimg\.com\//.test(known) ? `/api/img?u=${encodeURIComponent(known.includes('pbs.twimg.com') ? known.replace('_normal.', '_200x200.') : known)}` : `/api/a/${encodeURIComponent(k)}`;
    return null;
  };
  const caption = `${t('lastPosts', { n: S.convCount ?? 0 })} · ${new Date().getFullYear()}.${String(new Date().getMonth() + 1).padStart(2, '0')}`;
  const orig = S.tweets ? split(S.tweets, S.h).originals : [];
  const extra = {
    name: u.name, followers: u.followers, following: u.following, posts: u.statuses, mutual: c.mutual, out: c.out, inn: c.inn,
    bestHour: orig.length ? hours(orig).best : undefined,
    avgViews: orig.length ? orig.reduce((a, x) => a + x.views, 0) / orig.length : undefined,
  };
  const CYCLE: Record<Theme, number> = { orbit: 0, card: 4.5, receipt: 5.5 };
  let t0 = performance.now(), raf = 0;
  const paint = (anim?: number) => draw(ctx, cv.width, cv.height, { theme, lang: L, t: 0, anim, owner: u.h, ownerName: u.name, people: ringify(c.people, count), img, caption, names, extra, site: location.host });
  const loop = () => {
    if (animate || recording) {
      let s = (performance.now() - t0) / 1000;
      if (CYCLE[theme] && !recording) s = s % CYCLE[theme];
      paint(s);
    }
    raf = requestAnimationFrame(loop);
  };
  const restart = () => { t0 = performance.now(); if (!animate) paint(); };
  restart(); loop();
  Promise.all(['300 40px Outfit', '400 40px Outfit', '500 40px Outfit', '500 20px "JetBrains Mono"', '700 20px "JetBrains Mono"', '400 20px "Noto Sans SC"'].map((f) => document.fonts.load(f))).then(() => !animate && paint());
  img(u.h);

  $$<HTMLButtonElement>('#shareTheme button', modal).forEach((b) => b.addEventListener('click', () => {
    theme = b.dataset.k as Theme; $$('#shareTheme button', modal).forEach((x) => x.classList.toggle('on', x === b)); restart();
  }));
  $$<HTMLButtonElement>('#shareCount button', modal).forEach((b) => b.addEventListener('click', () => {
    count = +b.dataset.n!; $$('#shareCount button', modal).forEach((x) => x.classList.toggle('on', x === b)); restart();
  }));
  $('#shareSize').addEventListener('change', (e) => { const [w, h] = (e.target as HTMLSelectElement).value.split('x').map(Number); cv.width = w; cv.height = h; restart(); });
  $('#shNames').addEventListener('change', (e) => { names = (e.target as HTMLInputElement).checked; restart(); });
  $('#shAnim').addEventListener('change', (e) => { animate = (e.target as HTMLInputElement).checked; restart(); });
  $('#dl').addEventListener('click', () => {
    paint(); // final static frame
    cv.toBlob((b) => { if (b) download(b, `x-stats-${u.h}-${theme}.png`); }, 'image/png');
  });
  $('#rec').addEventListener('click', async () => {
    const type = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find((m) => 'MediaRecorder' in window && MediaRecorder.isTypeSupported(m));
    const hint = $('#shareHint');
    if (!type || !cv.captureStream) { hint.textContent = t('noRec'); return; }
    const btn = $<HTMLButtonElement>('#rec'); btn.disabled = true;
    const secs = theme === 'orbit' ? 8 : CYCLE[theme];
    recording = true; t0 = performance.now();
    const rec = new MediaRecorder(cv.captureStream(30), { mimeType: type, videoBitsPerSecond: 8_000_000 });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const done = new Promise<void>((r) => (rec.onstop = () => r()));
    rec.start();
    for (let s = secs; s > 0; s--) { hint.textContent = t('recording', { s }); await new Promise((r) => setTimeout(r, 1000)); }
    rec.stop(); await done;
    recording = false; btn.disabled = false; hint.textContent = t('saved');
    download(new Blob(chunks, { type }), `x-stats-${u.h}-${theme}.${type.includes('mp4') ? 'mp4' : 'webm'}`);
    restart();
  });
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeShare(); };
  const onBackdrop = (e: MouseEvent) => { if (e.target === modal) closeShare(); };
  $('#closeM').addEventListener('click', closeShare);
  modal.addEventListener('click', onBackdrop);
  document.addEventListener('keydown', onKey);
  shareCleanup = () => { cancelAnimationFrame(raf); modal.removeEventListener('click', onBackdrop); document.removeEventListener('keydown', onKey); };
}
function download(blob: Blob, name: string) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

// ---------- nav tabs: smooth scroll + active state ----------
$$<HTMLAnchorElement>('#tabs a').forEach((a) => a.addEventListener('click', (e) => {
  e.preventDefault();
  const target = { overview: 'overview', circle: 'c-orbit', posts: 'c-cal', fans: 'c-fans' }[a.getAttribute('href')!.slice(1)]!;
  document.getElementById(target)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}));
document.addEventListener('click', (e) => {
  const a = (e.target as HTMLElement).closest('[data-scroll]') as HTMLElement | null;
  if (a) { e.preventDefault(); document.getElementById(a.dataset.scroll!)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
});
const spy = () => {
  const ids: [string, string][] = [['overview', 'overview'], ['c-orbit', 'circle'], ['c-cal', 'posts'], ['c-fans', 'fans']];
  let on = 'overview';
  for (const [id, tab] of ids) { const el = document.getElementById(id); if (el && el.getBoundingClientRect().top < innerHeight * 0.35) on = tab; }
  $$<HTMLAnchorElement>('#tabs a').forEach((a) => a.classList.toggle('on', a.getAttribute('href') === '#' + on));
};
addEventListener('scroll', spy, { passive: true });

$('#lang').addEventListener('click', () => {
  L = L === 'zh' ? 'en' : 'zh';
  try { localStorage.setItem('x-stats.lang', L); } catch {}
  applyStatic(); route();
});
bindSearch($('#navSearch'));
applyStatic();
route();
