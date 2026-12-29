// Turns raw /api responses into dashboard numbers. Pure functions, no DOM.
import type { Person, Rel } from './types';

export interface User {
  h: string; id: string; name: string; avatar: string | null; banner: string | null; desc: string; location: string;
  website: string | null; joined: number; followers: number; following: number; statuses: number; likes: number;
  media: number; verified: boolean; vtype: string | null; protected: boolean; defaultAvatar: boolean;
}
export interface About { basedIn: string | null; source: string | null; renames: number | null; lastRename: string | null }
export interface Tweet {
  id: string; text: string; at: number; author: string; rt: boolean; replyTo: string | null;
  likes: number; reposts: number; replies: number; quotes: number; views: number; bookmarks: number; lang: string | null; media: 'photo' | 'video' | null; thumb?: string | null; tw?: number; th?: number;
}
export interface Reply { h: string; name?: string; avatar: string | null; to: string | null; at: number; likes: number; followers: number }
export interface Lite { h: string; name?: string; avatar: string | null; followers: number }

const lc = (s: string) => s.toLowerCase();
export const engagement = (t: Tweet) => t.likes + t.replies * 2 + t.reposts * 2 + t.quotes * 2 + t.bookmarks;

export function dedupe(lists: Tweet[][]): Tweet[] {
  const m = new Map<string, Tweet>();
  for (const l of lists) for (const t of l) if (!m.has(t.id)) m.set(t.id, t);
  return [...m.values()].sort((a, b) => b.at - a.at);
}

export function split(tweets: Tweet[], owner: string) {
  const o = lc(owner);
  const mine = tweets.filter((t) => lc(t.author) === o && !t.rt);
  const originals = mine.filter((t) => !t.replyTo || lc(t.replyTo) === o);
  const replies = mine.filter((t) => t.replyTo && lc(t.replyTo) !== o);
  const rts = tweets.filter((t) => t.rt);
  return { mine, originals, replies, rts };
}

/** Share of originals / replies / with media / reposts, in percent. */
export function mix(tweets: Tweet[], owner: string) {
  const { originals, replies, rts } = split(tweets, owner);
  const total = Math.max(1, originals.length + replies.length + rts.length);
  const media = originals.filter((t) => t.media).length;
  return {
    originals: Math.round((originals.length / total) * 100),
    replies: Math.round((replies.length / total) * 100),
    rts: Math.round((rts.length / total) * 100),
    media: originals.length ? Math.round((media / originals.length) * 100) : 0,
    counts: { originals: originals.length, replies: replies.length, rts: rts.length, media },
  };
}

/** Average views per weekday (0 = Sunday) over original posts. */
export function weekday(originals: Tweet[]) {
  const sum = Array(7).fill(0), n = Array(7).fill(0);
  for (const t of originals) { const d = new Date(t.at).getDay(); sum[d] += t.views; n[d]++; }
  const avg = sum.map((s, i) => (n[i] ? s / n[i] : 0));
  const best = avg.indexOf(Math.max(...avg));
  return { avg, n, best };
}

/** Engagement by local hour; best = start of the best 3-hour window. */
export function hours(originals: Tweet[]) {
  const e = Array(24).fill(0), n = Array(24).fill(0);
  for (const t of originals) { const h = new Date(t.at).getHours(); e[h] += engagement(t); n[h]++; }
  const avg = e.map((s, i) => (n[i] ? s / n[i] : 0));
  let best = 0, bestScore = -1;
  for (let h = 0; h < 24; h++) {
    const s = avg[h] + avg[(h + 1) % 24] + avg[(h + 2) % 24];
    if (s > bestScore) { bestScore = s; best = h; }
  }
  const busiest = n.indexOf(Math.max(...n));
  return { avg, n, best, busiest };
}

export interface Circle { people: (Person & { avatar: string | null; inReplies: number; outReplies: number; reposted: number })[]; mutual: number; out: number; inn: number }

/** Who talks to whom: inbound replies + reposts from conversations, outbound replies from the timeline. */
export function circle(owner: string, myReplies: Tweet[], convs: Reply[][], reposts: Lite[][], limit = 60): Circle {
  const o = lc(owner);
  const map = new Map<string, Circle['people'][number]>();
  const get = (h: string, name?: string, avatar?: string | null) => {
    const k = lc(h);
    let p = map.get(k);
    if (!p) { p = { h, name, avatar: avatar ?? null, score: 0, out: 0, inn: 0, kinds: {}, rel: 'none', last: 0, ring: 3, inReplies: 0, outReplies: 0, reposted: 0 }; map.set(k, p); }
    if (!p.avatar && avatar) p.avatar = avatar;
    if (!p.name && name) p.name = name;
    return p;
  };
  const seenOut = new Set<string>();
  for (const t of myReplies) {
    if (!t.replyTo || lc(t.replyTo) === o) continue;
    const p = get(t.replyTo); p.outReplies++; p.out++; p.score += 3; p.last = Math.max(p.last, t.at);
    seenOut.add(t.id);
  }
  for (const conv of convs) for (const r of conv) {
    if (lc(r.h) === o) {
      if (r.to && lc(r.to) !== o) { const p = get(r.to); p.outReplies++; p.out++; p.score += 3; p.last = Math.max(p.last, r.at); }
    } else if (!r.to || lc(r.to) === o) {
      const p = get(r.h, r.name, r.avatar); p.inReplies++; p.inn++; p.score += 3; p.last = Math.max(p.last, r.at);
    }
  }
  for (const list of reposts) for (const u of list) {
    if (lc(u.h) === o) continue;
    const p = get(u.h, u.name, u.avatar); p.reposted++; p.inn++; p.score += 1.2;
  }
  let mutual = 0, out = 0, inn = 0;
  for (const p of map.values()) {
    p.rel = (p.out && p.inn ? 'mutual' : p.out ? 'out' : 'in') as Rel;
    if (p.rel === 'mutual') { p.score *= 1.25; mutual++; } else if (p.rel === 'out') out++; else inn++;
  }
  const people = [...map.values()].sort((a, b) => b.score - a.score).slice(0, limit);
  return { people, mutual, out, inn };
}

/** Top n people with rings assigned (3 rings up to 48 people, 4 beyond). */
export function ringify<P extends Person>(people: P[], n: number): P[] {
  const list = people.slice(0, n);
  const k = list.length;
  // up to 48 people: 3 rings (20% / 38% / rest); beyond that a 4th ring keeps avatars readable
  const cuts = k > 48 ? [0.12, 0.34, 0.62] : [0.2, 0.58, 1];
  const idx = cuts.map((c, i) => (i === 0 ? Math.max(1, Math.round(k * c)) : Math.round(k * c)));
  return list.map((p, i) => ({ ...p, ring: (i < idx[0] ? 1 : i < idx[1] ? 2 : i < idx[2] ? 3 : 4) as 1 | 2 | 3 | 4 }));
}

// "I follow back" in English and in Chinese (hu guan, hui guan, bi hui, hu fo), escaped to keep this file ASCII
const FOLLOW_BACK = /follow\s*back|fb|\u4e92\u5173|\u56de\u5173|\u5fc5\u56de|\u4e92fo/i;

/** Follower sample quality. */
export function followerStats(users: User[]) {
  const n = Math.max(1, users.length);
  const now = Date.now(), DAY = 86400000;
  const pct = (k: number) => Math.round((k / n) * 100);
  const sorted = users.map((u) => u.followers).sort((a, b) => a - b);
  return {
    sample: users.length,
    newbies: pct(users.filter((u) => now - u.joined < 90 * DAY).length),
    noAvatar: pct(users.filter((u) => u.defaultAvatar).length),
    verified: pct(users.filter((u) => u.verified).length),
    followBack: pct(users.filter((u) => FOLLOW_BACK.test(u.desc)).length),
    quiet: pct(users.filter((u) => u.statuses < 10).length),
    median: sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0,
    big: [...users].sort((a, b) => b.followers - a.followers).slice(0, 6),
    // follower-count buckets of the sampled followers, in percent
    buckets: [[0, 100], [100, 1000], [1000, 10000], [10000, Infinity]].map(([lo, hi]) => pct(users.filter((u) => u.followers >= lo && u.followers < hi).length)),
    // X lists followers newest first
    latest: users.slice(0, 12),
  };
}

export function lang(tweets: Tweet[]) {
  const m = new Map<string, number>();
  for (const t of tweets) if (t.lang && t.lang !== 'zxx' && t.lang !== 'qme' && t.lang !== 'und') m.set(t.lang, (m.get(t.lang) || 0) + 1);
  const total = [...m.values()].reduce((a, b) => a + b, 0) || 1;
  return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => ({ k, pct: Math.round((v / total) * 100) }));
}

export const compact = (n: number) => n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(0) + 'k' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'k' : String(Math.round(n));
