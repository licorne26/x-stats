export type Kind = 'reply' | 'quote' | 'mention' | 'rt' | 'like' | 'manual';
/** mutual = both ways, out = the account reaches out, in = they reach out */
export type Rel = 'mutual' | 'out' | 'in' | 'none';

export interface Person {
  h: string; name?: string; score: number; out: number; inn: number;
  kinds: Partial<Record<Kind, number>>; rel: Rel; last: number; ring: 1 | 2 | 3 | 4;
}
