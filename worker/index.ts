// X Stats API. Everything comes from the free fxtwitter API, which fails ~30-50% of
// calls at random and sometimes goes down for hours. So every upstream call is retried, every
// success is edge-cached, and the last good answer is kept as a fallback for a few days.
interface Env { ASSETS: Fetcher; CANONICAL_HOST?: string }

const FX = 'https://api.fxtwitter.com';
const H = '([A-Za-z0-9_]{1,15})';
const UA = { 'user-agent': 'x-stats/1.0' };

// text files that contain the __ORIGIN__ placeholder
const TEMPLATED = new Set(['/robots.txt', '/sitemap.xml', '/llms.txt']);

type Json = Record<string, any>;

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    const p = url.pathname;
    // optional: send every other host (www, workers.dev) to one address
    if (env.CANONICAL_HOST && url.host !== env.CANONICAL_HOST) {
      url.host = env.CANONICAL_HOST;
      return Response.redirect(url.toString(), 301);
    }
    if (!p.startsWith('/api/')) {
      const asset = await env.ASSETS.fetch(req);
      const isHtml = (asset.headers.get('content-type') || '').includes('text/html');
      if (!asset.ok || !(isHtml || TEMPLATED.has(p))) return asset;
      const res = await fillOrigin(asset, url.origin);
      const hm = isHtml && p.match(/^\/@?([A-Za-z0-9_]{1,15})\/?$/);
      return hm ? handlePage(res, hm[1], url.origin) : res;
    }
    if (req.method !== 'GET') return json({ error: 'method' }, 405);

    let m: RegExpMatchArray | null;
    if ((m = p.match(new RegExp(`^/api/a/${H}$`)))) return avatar(m[1].toLowerCase(), url, ctx);
    if (p === '/api/img') return proxyImg(url, ctx);
    // Cache keys ignore letter case and unknown query strings, so equal lookups share one entry.
    const route = (ttl: number, fn: (get: Fx) => Promise<Json | null>, variant = '', patience = 6000) =>
      cached(url.origin, p.toLowerCase() + variant, ttl, fn, patience, ctx);

    if (p === '/api/search') {
      const q = (url.searchParams.get('q') || '').replace(/^@/, '').trim().slice(0, 30);
      if (!q) return json({ users: [] });
      return route(3600, async (get) => {
        const d = await get(`/2/typeahead?q=${encodeURIComponent(q)}&result_type=users`, 1);
        if (d?.users?.length) {
          return { users: d.users.slice(0, 8).map((u: Json) => ({ h: u.screen_name, name: u.name, avatar: u.avatar_url, verified: !!(u.verified || u.is_blue_verified || u.verification?.verified) })) };
        }
        // The upstream turns search off from time to time; an exact handle can still be looked up.
        const exact = /^[A-Za-z0-9_]{1,15}$/.test(q) ? (await get(`/2/profile/${q}`, 1))?.user : null;
        return { users: exact ? [{ h: exact.screen_name, name: exact.name, avatar: exact.avatar_url, verified: !!exact.verification?.verified }] : [], partial: true };
      }, `?q=${encodeURIComponent(q.toLowerCase())}`);
    }
    if ((m = p.match(new RegExp(`^/api/user/${H}$`)))) {
      const h = m[1];
      return route(6 * 3600, async (get) => {
        const [prof, about] = await Promise.all([
          get(`/2/profile/${h}`, 4).then((d) => d ?? get(`/${h}`, 1)),
          get(`/2/profile/${h}/about`, 2),
        ]);
        if (!prof?.user) return null;
        return { user: user(prof.user), about: about?.about_account ? aboutOf(about.about_account) : null };
      });
    }
    if ((m = p.match(new RegExp(`^/api/tweets/${H}$`)))) {
      const h = m[1], replies = url.searchParams.get('replies') === '1';
      return route(1800, async (get) => {
        const items: Json[] = [];
        let cursor = '', partial = false;
        for (let page = 0; page < (replies ? 2 : 3); page++) {
          const d = await get(`/2/profile/${h}/statuses?count=100${replies ? '&with_replies=true' : ''}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`, page ? 2 : 4);
          if (!d) { partial = true; break; }
          for (const s of d.results || []) items.push(status(s, h));
          cursor = d.cursor?.bottom;
          if (!cursor || !(d.results || []).length) break;
        }
        return items.length || !partial ? { items, partial } : null;
      }, replies ? '?replies=1' : '');
    }
    if ((m = p.match(/^\/api\/conv\/(\d{5,25})$/))) {
      const id = m[1];
      return route(3600, async (get) => {
        const d = await get(`/2/conversation/${id}?ranking_mode=recency`, 4);
        if (!d) return null;
        return {
          replies: (d.replies || []).map((r: Json) => ({
            h: r.author?.screen_name, name: r.author?.name, avatar: r.author?.avatar_url || null, to: r.replying_to?.screen_name ?? null,
            at: (r.created_timestamp || 0) * 1000, likes: r.likes || 0, followers: r.author?.followers || 0,
          })).filter((r: Json) => r.h),
        };
      }, '', 1500);
    }
    if ((m = p.match(/^\/api\/reposts\/(\d{5,25})$/))) {
      const id = m[1];
      return route(3600, async (get) => {
        const d = await get(`/2/status/${id}/reposts?count=100`, 3);
        return d && { users: (d.results || []).map((u: Json) => ({ h: u.screen_name, name: u.name, avatar: u.avatar_url || null, followers: u.followers || 0 })) };
      }, '', 1500);
    }
    if ((m = p.match(new RegExp(`^/api/followers/${H}$`)))) {
      const h = m[1];
      return route(6 * 3600, async (get) => {
        const users: Json[] = [];
        let cursor = '';
        for (let page = 0; page < 4; page++) {
          const d = await get(`/2/profile/${h}/followers?count=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`, 4);
          if (!d) break;
          for (const u of d.results || []) users.push(user(u));
          cursor = d.cursor?.bottom;
          if (!cursor || !(d.results || []).length) break;
        }
        return users.length ? { users } : null;
      });
    }
    return json({ error: 'not found' }, 404);
  },
} satisfies ExportedHandler<Env>;

// ---------- upstream ----------
type Fx = (path: string, tries: number) => Promise<Json | null>;
async function fx(path: string, tries: number): Promise<Json | null> {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(FX + path, { headers: UA });
      if (r.ok) {
        const d = (await r.json()) as Json;
        if (d.code === 200 || (d.code === undefined && (d.user || d.results))) return d;
      }
      if (r.status === 429) await sleep(800);
    } catch { /* retry */ }
    if (i < tries - 1) await sleep(150 + i * 200);
  }
  return null;
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function user(u: Json) {
  return {
    h: u.screen_name, id: u.id, name: u.name, avatar: u.avatar_url || null, banner: u.banner_url || null,
    desc: u.description || '', location: u.location || '', website: u.website?.display_url || null,
    joined: Date.parse(u.joined) || 0, followers: u.followers || 0, following: u.following || 0,
    statuses: u.statuses ?? u.tweets ?? 0, likes: u.likes || 0, media: u.media_count || 0,
    verified: !!u.verification?.verified, vtype: u.verification?.type || null, protected: !!u.protected,
    defaultAvatar: !u.avatar_url || String(u.avatar_url).includes('default_profile'),
  };
}
function aboutOf(a: Json) {
  return { basedIn: a.based_in || null, source: a.source || null, renames: a.username_changes?.count ?? null, lastRename: a.username_changes?.last_changed_at || null };
}
function status(s: Json, owner: string) {
  const author = s.author?.screen_name || '';
  const media = s.media?.videos?.length ? 'video' : s.media?.photos?.length ? 'photo' : s.media?.all?.length ? 'photo' : null;
  const m0 = s.media?.photos?.[0] || s.media?.videos?.[0] || s.media?.all?.[0] || null;
  const first = m0 ? (m0.type === 'photo' ? m0.url : m0.thumbnail_url || m0.url) : null;
  const thumb = typeof first === 'string' && first.startsWith('https://pbs.twimg.com/') ? first : null;
  const tw = thumb ? m0.width || 0 : 0, th = thumb ? m0.height || 0 : 0;
  return {
    id: s.id, text: String(s.text || '').slice(0, 280), at: (s.created_timestamp || 0) * 1000,
    author, rt: !!s.reposted_by || (author.toLowerCase() !== owner.toLowerCase() && !s.replying_to),
    replyTo: s.replying_to?.screen_name ?? null, likes: s.likes || 0, reposts: s.reposts || 0, replies: s.replies || 0,
    quotes: s.quotes || 0, views: s.views || 0, bookmarks: s.bookmarks || 0, lang: s.lang || null, media, thumb, tw, th,
  };
}

// ---------- cache ----------
const KEEP = 3 * 86400; // how long the last good answer stays available, in seconds

// `patience` is how long to wait for fresh data, in ms, when there is a last good answer.
// Every answer carries `at`, the time it was read upstream. When the upstream fails or is too
// slow, the last good answer is served with `stale: true` so the page can show its age.
async function cached(origin: string, path: string, ttl: number, fn: (get: Fx) => Promise<Json | null>, patience: number, ctx: ExecutionContext): Promise<Response> {
  const cache = (caches as unknown as { default: Cache }).default;
  const key = new Request(origin + path);
  const lastKey = new Request(`${origin}/__last${path}`); // outside /api/, so no visitor request maps to it
  const hit = await cache.match(key);
  if (hit) return hit;
  const last = (await (await cache.match(lastKey))?.json()) as Json | undefined;

  const fresh = (async (): Promise<Response | null> => {
    // with a fallback in hand, don't pile retries onto a struggling source
    const data = await fn(last ? (path, tries) => fx(path, Math.min(tries, 2)) : fx);
    if (!data) return null;
    const body = { ...data, at: Date.now() };
    const res = json(body, 200, data.partial ? Math.min(ttl, 300) : ttl);
    const puts = [cache.put(key, res.clone())];
    // an incomplete or empty answer must not replace a complete one
    if (hasData(data) && (!data.partial || !last || last.partial)) puts.push(cache.put(lastKey, json(body, 200, KEEP)));
    await Promise.all(puts);
    return res;
  })().catch(() => null);
  ctx.waitUntil(fresh); // a slow answer still reaches the cache for the next visitor

  if (!last) return (await fresh) ?? json({ error: 'upstream' }, 502);
  const res = await Promise.race([fresh, sleep(patience).then(() => 'slow' as const)]);
  if (res && res !== 'slow') return res;
  const old = json({ ...last, stale: true }, 200, 60);
  if (!res) ctx.waitUntil(cache.put(key, old.clone())); // the upstream is down: leave it alone for a minute
  return old;
}
const hasData = (d: Json) => !!d.user || [d.items, d.users, d.replies].some((l) => l?.length);
function json(data: unknown, status = 200, ttl = 0) {
  return new Response(JSON.stringify(data), {
    status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': ttl ? `public, max-age=${ttl}` : 'no-store' },
  });
}

// ---------- avatars ----------
// /api/a/:handle?s=400 — same-origin image so canvases can be exported.
async function avatar(handle: string, url: URL, ctx: ExecutionContext): Promise<Response> {
  const size = url.searchParams.get('s') === '400' ? '400x400' : '200x200';
  const cache = (caches as unknown as { default: Cache }).default;
  const key = new Request(`${url.origin}/api/a/${handle}?s=${size}`);
  const hit = await cache.match(key);
  if (hit) return hit;
  const miss = () => {
    const r = new Response('no avatar', { status: 404, headers: { 'cache-control': 'public, max-age=21600' } });
    ctx.waitUntil(cache.put(key, r.clone()));
    return r;
  };
  try {
    const img = (await fromFx(handle, size)) ?? (await fromUnavatar(handle));
    if (!img) return miss();
    const res = new Response(img.body, { headers: { 'content-type': img.headers.get('content-type') || 'image/jpeg', 'cache-control': 'public, max-age=604800' } });
    ctx.waitUntil(cache.put(key, res.clone()));
    return res;
  } catch {
    return new Response('upstream error', { status: 502 });
  }
}
async function fromFx(handle: string, size: string): Promise<Response | null> {
  const d = await fx(`/2/profile/${handle}`, 1); // many avatars load at once, so don't retry
  const src: string | undefined = d?.user?.avatar_url;
  if (!src || !src.startsWith('https://pbs.twimg.com/')) return null;
  const img = await fetch(src.replace('_normal.', `_${size}.`));
  return img.ok ? img : null;
}
async function fromUnavatar(handle: string): Promise<Response | null> {
  const img = await fetch(`https://unavatar.io/x/${handle}?fallback=false`);
  return img.ok && (img.headers.get('content-type') || '').startsWith('image/') ? img : null;
}

// /api/img?u=<pbs.twimg.com url> — same-origin copy of an X image we already know the URL of.
async function proxyImg(url: URL, ctx: ExecutionContext): Promise<Response> {
  const u = url.searchParams.get('u') || '';
  if (!/^https:\/\/(pbs|abs)\.twimg\.com\/[\w\-./]+$/.test(u)) return new Response('bad url', { status: 400 });
  const cache = (caches as unknown as { default: Cache }).default;
  const key = new Request(url.toString());
  const hit = await cache.match(key);
  if (hit) return hit;
  const img = await fetch(u);
  if (!img.ok || !(img.headers.get('content-type') || '').startsWith('image/')) return new Response('upstream', { status: 502 });
  const res = new Response(img.body, { headers: { 'content-type': img.headers.get('content-type')!, 'cache-control': 'public, max-age=604800' } });
  ctx.waitUntil(cache.put(key, res.clone()));
  return res;
}

// Pages carry __ORIGIN__ instead of a domain, so any deployment gets its own canonical and preview URLs.
async function fillOrigin(asset: Response, origin: string): Promise<Response> {
  const headers = new Headers(asset.headers);
  headers.delete('content-length');
  headers.delete('etag'); // the body depends on the host
  return new Response((await asset.text()).replaceAll('__ORIGIN__', origin), { status: asset.status, headers });
}

// /:handle pages: give link previews a per-account title, and keep these thin,
// client-rendered pages out of search indexes (the home page is the one to rank).
function handlePage(res: Response, handle: string, origin: string): Response {
  const title = `@${handle}'s X dashboard · X Stats`;
  const desc = `Interaction circle, mutual rate, best time to post and follower sample for @${handle}. Free X (Twitter) dashboard, no login.`;
  const pageUrl = `${origin}/${handle}`;
  const set = (attr: string, value: string) => ({ element(el: Element) { el.setAttribute(attr, value); } });
  return new HTMLRewriter()
    .on('title', { element(el) { el.setInnerContent(title); } })
    .on('meta[name="description"]', set('content', desc))
    .on('meta[name="robots"]', set('content', 'noindex,follow'))
    .on('link[rel="canonical"]', set('href', pageUrl))
    .on('meta[property="og:url"]', set('content', pageUrl))
    .on('meta[property="og:title"]', set('content', title))
    .on('meta[property="og:description"]', set('content', desc))
    .on('meta[name="twitter:title"]', set('content', title))
    .on('meta[name="twitter:description"]', set('content', desc))
    .transform(res);
}
