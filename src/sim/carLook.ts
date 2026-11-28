// Car identity helpers shared by the sim (ticket text) and the renderer. No three.js here.

import type { Config } from '../config';

/** Light paint gets dark details (roof, stripes, spoiler), dark paint gets light ones. */
export function contrastFor(paintHex: string): 'white' | 'black' {
  const h = paintHex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  const lin = (v: number) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  const lum = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return lum > 0.45 ? 'black' : 'white';
}

/** Extra ids that can appear on cars (every object entry in cfg.carExtras). */
export function extraIds(cfg: Config): string[] {
  return Object.entries(cfg.carExtras).filter(([, v]) => typeof v === 'object' && v !== null).map(([k]) => k);
}

/** Ticket wording for an extra, e.g. "with a white roof". */
export function extraLabel(extra: string | null, paint: string, cfg: Config): string {
  if (!extra) return '';
  const def = (cfg.carExtras as Record<string, any>)[extra];
  if (!def || typeof def !== 'object') return '';
  return String(def.label).replace('{color}', contrastFor(cfg.carPaints[paint] ?? '#888888'));
}

export function describeLook(paint: string, body: string, extra: string | null, cfg: Config): string {
  const ex = extraLabel(extra, paint, cfg);
  return `${paint} ${body}${ex ? ' ' + ex : ''}`;
}
