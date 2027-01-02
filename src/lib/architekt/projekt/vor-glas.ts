/**
 * Was vor den Fenstern der Wohnungen stehen darf (achte Abnahme, 27. Dezember: eine Stützmauer 0.38 m vor raumhohem Glas, ein Parkfeld 2.30 m über dem Boden und
 * einen Meter vor dem Wohnzimmer). Zwei Regeln, beide Annahmen: Mauer und Belag stehen licht mindestens 0.80 m davor, und nie höher über der Unterkante des
 * Glases, als sie davor stehen (45°). Parkfelder suchen danach ihre Stelle (garage.ts), das Gelände die Lage der Mauer (gelaende-neu.ts); die Freigabe misst nach
 * (aussenpruefung.ts).
 */
import type { Punkt } from '@/lib/architekt/geometrie';
import type { Aussenplatz, Haus, Seite } from './typen';

export const VOR_GLAS = { licht: 0.8, ueber: 0.15 } as const;
const SEITEN: Seite[] = ['vorn', 'hinten', 'anfang', 'ende'], /** Sturz unter der Decke (ansicht.ts). */ STURZ = 0.5, /** Fenster rücken nach dem Planen noch bis so weit auf ihre Achse (hausfenster.ts). */ RUECKT = 0.3;
/** Eine Öffnung: ihre Fassade, von wo bis wo (x an den Längs-, y an den Stirnseiten) und ihre Unterkante, m ü. M. */
export interface Glas { seite: Seite; a: number; b: number; unten: number }

/** Fenster, Fenstertüren und Loggien der Wohnungen eines Hauses, ohne das Dachgeschoss. */
export function glasVon(h: Haus): Glas[] {
  return h.grundrisse.filter(g => !g.dachraum).flatMap(g => g.wohnungen.flatMap(w => w.raeume).flatMap(r => {
    const boden = (h.koerper.kote ?? 0) + g.geschoss.von, hoch = g.geschoss.bis - g.geschoss.von, t = r.teile[0];
    return SEITEN.flatMap((seite): Glas[] => {
      const i = seite === 'vorn' || seite === 'hinten' ? 0 : 1;
      return [
        ...r.fenster.filter(f => f.seite === seite).map(f => ({ seite, a: Math.min(f.a[i], f.b[i]), b: Math.max(f.a[i], f.b[i]), unten: boden + (f.tuer ? 0 : Math.max(0, hoch - STURZ - f.flaeche / Math.max(0.01, Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1])))) })),
        ...(r.art === 'loggia' && r.offen?.includes(seite) ? [{ seite, a: i ? t.y0 : t.x0, b: i ? t.y1 : t.x1, unten: boden }] : []),
      ];
    });
  }));
}
/** Von wo bis wo ein Balkon oder Sitzplatz an seiner Fassade liegt. */
export const spanneVon = (p: Pick<Aussenplatz, 'rechteck'>, s: Seite): [number, number] => (s === 'vorn' || s === 'hinten' ? [p.rechteck.x0, p.rechteck.x1] : [p.rechteck.y0, p.rechteck.y1]);
/**
 * Ob eine Balkonplatte mitten vor einem Glas desselben Geschosses endet: dann stösst ihr Geländer an die Scheibe (Abnahme 1. Januar 2027: an drei Häusern 0.08 bis
 * 0.22 m, seit die Fassade sich ordnet). Ein Fenster steht ganz hinter der Platte oder ganz daneben.
 */
export const imGlas = ([x0, x1]: [number, number], [a, b]: [number, number]): boolean => !(a >= x0 - 0.01 && b <= x1 + 0.01) && !(b <= x0 - NEBEN_PLATTE || a >= x1 + NEBEN_PLATTE);
export const NEBEN_PLATTE = 0.05;
/** Ein Punkt des Landesnetzes im Achssystem eines Hauses; `netz`: der Weg hinaus. */
export function insHaus(netz: (p: Punkt) => Punkt): (p: Punkt) => Punkt {
  const o = netz([0, 0]), x = netz([1, 0]), y = netz([0, 1]);
  return p => [(p[0] - o[0]) * (x[0] - o[0]) + (p[1] - o[1]) * (x[1] - o[1]), (p[0] - o[0]) * (y[0] - o[0]) + (p[1] - o[1]) * (y[1] - o[1])];
}
/** Wie weit vor einer Öffnung ein Punkt (im Achssystem) liegt, Meter; null: nicht vor ihr. */
export function davor(g: Glas, q: Punkt, L: number, T: number): number | null {
  const i = g.seite === 'vorn' || g.seite === 'hinten' ? 0 : 1, v = g.seite === 'vorn' ? q[1] - T : g.seite === 'hinten' ? -q[1] : g.seite === 'ende' ? q[0] - L : -q[0];
  return v > 0 && q[i] > g.a - RUECKT && q[i] < g.b + RUECKT ? v : null;
}
/** Ob etwas auf der Höhe `z` (m ü. M.) mit seiner Kante `v` Meter vor der Öffnung ihr zu nahe steht. */
export const zuNah = (g: Glas, v: number, z: number) => z > g.unten + (v < VOR_GLAS.licht - 1e-6 ? VOR_GLAS.ueber : Math.max(VOR_GLAS.ueber, v));
/**
 * Ob ein Belag auf der Höhe `z` in `q` (im Achssystem) der Öffnung zu nahe stünde, auch daneben: dort zählt, was seine Böschung mit der Neigung
 * `faellt` bis vor das Glas trägt. Je Parkfeld hunderttausendfach gefragt, darum ohne neue Gläser.
 */
export function belagVorGlas(g: Glas, q: Punkt, L: number, T: number, z: number, faellt: number): boolean {
  const i = g.seite === 'vorn' || g.seite === 'hinten' ? 0 : 1, v = g.seite === 'vorn' ? q[1] - T : g.seite === 'hinten' ? -q[1] : g.seite === 'ende' ? q[0] - L : -q[0];
  if (!(v > 0) || v >= 5) return false;
  for (const neben of DANEBEN) if (q[i] > g.a - neben - RUECKT && q[i] < g.b + neben + RUECKT && zuNah(g, v - 0.25, z - neben * faellt)) return true;
  return false;
}
const DANEBEN = [0, 0.75, 1.5];
