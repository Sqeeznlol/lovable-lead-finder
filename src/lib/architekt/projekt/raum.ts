/** Kleine Helfer für Räume aus Rechtecken. */
import { ringMass, vereint, type Punkt } from '@/lib/architekt/geometrie';
import type { Flaechenart, Raum, RaumArt, Rechteck } from './typen';

export const rechteckM2 = (r: Rechteck) => Math.max(0, r.x1 - r.x0) * Math.max(0, r.y1 - r.y0);
export const ring = (r: Rechteck): Punkt[] => [[r.x0, r.y0], [r.x1, r.y0], [r.x1, r.y1], [r.x0, r.y1]];
export const breite = (r: Rechteck) => r.x1 - r.x0;
export const tiefe = (r: Rechteck) => r.y1 - r.y0;

/** Ein Rechteck aus zwei beliebigen Ecken. */
export const R = (xa: number, ya: number, xb: number, yb: number): Rechteck => ({ x0: Math.min(xa, xb), y0: Math.min(ya, yb), x1: Math.max(xa, xb), y1: Math.max(ya, yb) });

/** Der Umriss mehrerer Rechtecke, die zusammen einen Raum bilden (sie berühren sich an Kanten). */
export function umrissVon(teile: Rechteck[]): Punkt[] {
  if (teile.length === 1) return ring(teile[0]);
  const f = vereint(...teile.map(t => [[ring(t)]]));
  let best: Punkt[] = [], m = 0;
  for (const v of f) { const a = Math.abs(ringMass(v[0])); if (a > m) { m = a; best = v[0]; } }
  return best;
}

/** Ein Raum aus Rechtecken, die sich nicht überlappen. Den Umriss mehrerer Rechtecke setzt `umrisseSetzen` erst am Schluss: die Belegung probiert Hunderte Wohnungen und braucht ihn nicht. */
export function raum(art: RaumArt, name: string, teile: Rechteck[], flaechenart: Flaechenart): Raum {
  const echte = teile.filter(t => rechteckM2(t) > 1e-6);
  return { art, name, umriss: echte.length === 1 ? ring(echte[0]) : [], teile: echte, m2: echte.reduce((s, t) => s + rechteckM2(t), 0), flaechenart, fassaden: [], fenster: [] };
}

export function umrisseSetzen(raeume: Raum[]): void {
  for (const r of raeume) if (!r.umriss.length && r.teile.length) r.umriss = umrissVon(r.teile);
}
