/**
 * Die Treppe in einer Wohnung hinauf unter das Dach (Quartiererhaltungszonen der Stadt Zürich): ein gerader Lauf oder zwei Läufe mit
 * Wendepodest, in jeder Richtung. Wer sie setzt (zeile-rest.ts), hält Lauf, Richtung und Stufen hier fest; Grundriss, Prüfung und das
 * Geschoss darüber lesen nur sie.
 *
 * Abnahme vom 25. Dezember 2026: in 64 von 235 Grundrissen zeichnete der Plan jede Treppe als zwei Läufe in eine Richtung, auch die
 * querliegende und den geraden Lauf von 0.95 m Breite; ein Auftritt mass dort 11 bis 50 cm.
 */
import type { Punkt } from '@/lib/architekt/geometrie';

/**
 * Masse, Meter (Annahme, Treppe in der Wohnung): Steigung höchstens 18.5 cm, Auftritt 26 bis 30 cm (Schrittmass ab 60 cm), Laufbreite,
 * Auge zwischen zwei Läufen, Platz vor der ersten Stufe, wo die Treppe zwischen Wänden liegt.
 */
export const STIEGE = { steigung: 0.185, auftritt: [0.26, 0.3], schritt: 0.6, gerade: 0.95, lauf: 0.9, auge: 0.1, antritt: 0.9 } as const;

export interface ZStiege {
  laeufe: 1 | 2;
  /** Anzahl Steigungen, Höhe einer Steigung und Tiefe eines Auftritts, Meter. */
  steigungen: number; steigung: number; auftritt: number;
  /** Mitte der Seite, an der die erste Stufe liegt (bei zwei Läufen die Mitte beider), und die Richtung hinauf im ersten Lauf. */
  fuss: Punkt; auf: Punkt;
}
/** Steigungen und Auftritt für eine Geschosshöhe. */
export function stiegeMasse(hoehe: number, laeufe: 1 | 2): Pick<ZStiege, 'laeufe' | 'steigungen' | 'steigung' | 'auftritt'> {
  const n = laeufe * Math.ceil(hoehe / STIEGE.steigung / laeufe - 1e-9), s = hoehe / n;
  return { laeufe, steigungen: n, steigung: s, auftritt: Math.min(STIEGE.auftritt[1], Math.max(STIEGE.auftritt[0], Math.ceil((STIEGE.schritt - 2 * s) * 200 - 1e-6) / 200)) };
}
type Masse = Pick<ZStiege, 'laeufe' | 'steigungen' | 'auftritt'>;
/** Breite quer zum Lauf und Länge in seiner Richtung, ohne den Platz davor. */
export const stiegeBreite = (s: Pick<ZStiege, 'laeufe'>) => (s.laeufe === 1 ? STIEGE.gerade : 2 * STIEGE.lauf + STIEGE.auge);
export const stiegeLaenge = (s: Masse) => (s.steigungen / s.laeufe - 1) * s.auftritt + (s.laeufe === 2 ? STIEGE.lauf : 0);

/** Ein Punkt der Treppe: `x` quer (positiv links, vom Fuss hinauf gesehen), `y` in Richtung des ersten Laufs. */
const an = (s: Pick<ZStiege, 'fuss' | 'auf'>, x: number, y: number): Punkt => [s.fuss[0] - s.auf[1] * x + s.auf[0] * y, s.fuss[1] + s.auf[0] * x + s.auf[1] * y];
/** Der Grundriss der Läufe: im Geschoss darüber die Öffnung im Boden. */
export const stiegeRing = (s: ZStiege): Punkt[] => { const b = stiegeBreite(s) / 2, l = stiegeLaenge(s); return [an(s, b, 0), an(s, -b, 0), an(s, -b, l), an(s, b, l)]; };
/** Der erste Lauf liegt rechts, der zweite links daneben. */
const ERST = -(STIEGE.lauf + STIEGE.auge) / 2;
/** Wo man steht, bevor man hinaufgeht (`oben`: nachdem man angekommen ist): 0.38 bis 0.60 m vor der Stufe, auch 15 cm daneben. */
export function stiegeZiel(s: ZStiege, oben: boolean): { name: string; orte: Punkt[] } {
  const x = s.laeufe === 1 ? 0 : oben ? -ERST : ERST, vor = s.laeufe === 1 && oben ? 1 : -1, y = vor > 0 ? stiegeLaenge(s) : 0;
  return { name: 'Treppe', orte: [0.38, 0.43, 0.48, 0.53, 0.6].flatMap(t => [0, 0.05, -0.05, 0.1, -0.1, 0.15, -0.15].map(q => an(s, x + q, y + vor * t))) };
}
/** Die Fläche vor der ersten Stufe (`oben`: nach der letzten): dort steht kein Möbel. */
export function stiegeVorplatz(s: ZStiege, oben: boolean): Punkt[] {
  const b = (s.laeufe === 1 ? STIEGE.gerade : STIEGE.lauf) / 2, x = s.laeufe === 1 ? 0 : oben ? -ERST : ERST, y0 = s.laeufe === 1 && oben ? stiegeLaenge(s) : -STIEGE.antritt;
  return [an(s, x + b, y0), an(s, x - b, y0), an(s, x - b, y0 + STIEGE.antritt), an(s, x + b, y0 + STIEGE.antritt)];
}
/** Dieselbe Treppe, gedreht (`Z` ohne Verschiebung). */
export const stiegeDrehen = (s: ZStiege, Z: (p: Punkt) => Punkt): ZStiege => ({ ...s, fuss: Z(s.fuss), auf: Z(s.auf) });

export interface StiegeBild {
  /** Setzstufen von unten nach oben; `ueber`: über der Schnittebene, im unteren Geschoss gestrichelt. */
  stufen: { a: Punkt; b: Punkt; ueber: boolean }[];
  /** Von der ersten Stufe zum Austritt; der Pfeil zeigt hinauf. */
  lauflinie: Punkt[]; pfeil: [Punkt, Punkt, Punkt];
  /** Die Schnittlinie quer über den Lauf, 1.10 m über dem Boden; nur im unteren Geschoss. */
  schnitt: [Punkt, Punkt] | null;
  /** Zwischen zwei Läufen. */
  auge: Punkt[] | null;
}
const SCHNITTHOEHE = 1.1;
/** Die Treppe als Striche, wie sie im unteren oder im oberen Geschoss steht. */
export function stiegeBild(s: ZStiege, oben: boolean): StiegeBild {
  const n = s.steigungen / s.laeufe, l = stiegeLaenge(s), je = (n - 1) * s.auftritt, bis = SCHNITTHOEHE / s.steigung, stufen: StiegeBild['stufen'] = [];
  const quer = (x: number, b: number, y: number, k: number) => stufen.push({ a: an(s, x - b / 2, y), b: an(s, x + b / 2, y), ueber: !oben && k > bis });
  const B = s.laeufe === 1 ? STIEGE.gerade : STIEGE.lauf, x1 = s.laeufe === 1 ? 0 : ERST;
  for (let k = 0; k < n; k++) quer(x1, B, k * s.auftritt, k);
  if (s.laeufe === 2) for (let k = 0; k < n; k++) quer(-ERST, B, je - k * s.auftritt, n + k);
  const wende = l - STIEGE.lauf / 2, lauflinie = s.laeufe === 1 ? [an(s, 0, 0), an(s, 0, l)] : [an(s, ERST, 0), an(s, ERST, wende), an(s, -ERST, wende), an(s, -ERST, 0)];
  const y = s.laeufe === 1 ? l : 0, r = s.laeufe === 1 ? -1 : 1, xe = s.laeufe === 1 ? 0 : -ERST, ys = Math.min(je, (bis - 0.5) * s.auftritt);
  return {
    stufen, lauflinie, pfeil: [an(s, xe - 0.1, y + r * 0.22), an(s, xe, y), an(s, xe + 0.1, y + r * 0.22)],
    schnitt: oben ? null : [an(s, x1 - B / 2, ys - 0.16), an(s, x1 + B / 2, ys + 0.16)],
    auge: s.laeufe === 1 ? null : [an(s, -STIEGE.auge / 2, 0), an(s, STIEGE.auge / 2, 0), an(s, STIEGE.auge / 2, je), an(s, -STIEGE.auge / 2, je)],
  };
}
