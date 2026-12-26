/** Kleine Helfer für Räume aus Rechtecken. */
import { ringMass, vereint, type Punkt } from '@/lib/architekt/geometrie';
import type { Flaechenart, Raum, RaumArt, Rechteck } from './typen';

export const rechteckM2 = (r: Rechteck) => Math.max(0, r.x1 - r.x0) * Math.max(0, r.y1 - r.y0);
export const ring = (r: Rechteck): Punkt[] => [[r.x0, r.y0], [r.x1, r.y0], [r.x1, r.y1], [r.x0, r.y1]];
export const breite = (r: Rechteck) => r.x1 - r.x0;
export const tiefe = (r: Rechteck) => r.y1 - r.y0;

/** Ein Rechteck aus zwei beliebigen Ecken. */
export const R = (xa: number, ya: number, xb: number, yb: number): Rechteck => ({ x0: Math.min(xa, xb), y0: Math.min(ya, yb), x1: Math.max(xa, xb), y1: Math.max(ya, yb) });

/**
 * Ein Umriss um einen anderen Raum herum, als ein Zug: ein Schnitt ohne Breite führt zum Loch und zurück. Ohne ihn deckte das
 * Wohnen das Reduit in seiner Mitte zu, und im Plan fehlten dessen Wände (Lachen, grosse Villa, 25. Dezember).
 */
function mitLoch(aussen: Punkt[], loch: Punkt[]): Punkt[] {
  let best = { d: Infinity, i: 0, j: 0 };
  aussen.forEach((p, i) => loch.forEach((q, j) => { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < best.d) best = { d, i, j }; }));
  const rund = ringMass(aussen) * ringMass(loch) > 0 ? [...loch].reverse() : loch, j = rund.indexOf(loch[best.j]);
  return [...aussen.slice(0, best.i + 1), ...rund.slice(j), ...rund.slice(0, j + 1), ...aussen.slice(best.i)];
}

/** Die Umrisse mehrerer Rechtecke, die zusammen einen Raum bilden, der grösste zuerst. */
export function umrisseVon(teile: Rechteck[]): Punkt[][] {
  if (teile.length === 1) return [ring(teile[0])];
  return vereint(...teile.map(t => [[ring(t)]])).map(([aussen, ...loecher]) => loecher.reduce(mitLoch, aussen)).filter(r => Math.abs(ringMass(r)) > 0.01).sort((a, b) => Math.abs(ringMass(b)) - Math.abs(ringMass(a)));
}
/** Alles, was im Plan zu diesem Raum gehört. */
export const ringe = (r: Raum): Punkt[][] => [r.umriss, ...(r.weitere ?? [])];

/** Ein Raum aus Rechtecken, die sich nicht überlappen. Den Umriss mehrerer Rechtecke setzt `umrisseSetzen` erst am Schluss: die Belegung probiert Hunderte Wohnungen und braucht ihn nicht. */
export function raum(art: RaumArt, name: string, teile: Rechteck[], flaechenart: Flaechenart): Raum {
  const echte = teile.filter(t => rechteckM2(t) > 1e-6);
  return { art, name, umriss: echte.length === 1 ? ring(echte[0]) : [], teile: echte, m2: echte.reduce((s, t) => s + rechteckM2(t), 0), flaechenart, fassaden: [], fenster: [] };
}

export function umrisseSetzen(raeume: Raum[]): void {
  for (const r of raeume) if (!r.umriss.length && r.teile.length) {
    const [gross, ...weitere] = umrisseVon(r.teile);
    r.umriss = gross ?? [];
    if (weitere.length) r.weitere = weitere; else delete r.weitere;
  }
}

/** Die Stütze einer Loggia über Eck: 0.40 m im Geviert in der Hausecke, so breit wie die Aussenwand dort steht. null, wo sie nur zu einer Seite offen ist. */
export function eckstuetze(r: Raum, d = 0.4): Rechteck | null {
  const s = r.offen ?? [], t = r.teile[0], quer = s.find(x => x === 'vorn' || x === 'hinten'), laengs = s.find(x => x === 'anfang' || x === 'ende');
  if (r.art !== 'loggia' || r.einschnitt || !t || !quer || !laengs) return null;
  return { x0: laengs === 'ende' ? t.x1 : t.x0 - d, x1: laengs === 'ende' ? t.x1 + d : t.x0, y0: quer === 'vorn' ? t.y1 : t.y0 - d, y1: quer === 'vorn' ? t.y1 + d : t.y0 };
}
