// To add a language: copy en.ts, translate it, and register it here.
import { en } from './en';
import { zh } from './zh';

export type Lang = 'en' | 'zh';
type Image = typeof en.image;
export interface Locale {
  ui: Record<string, string>;
  days: { short: string[]; long: string[] };
  image: Image;
}
export const LOCALES: Record<Lang, Locale> = { en, zh };
