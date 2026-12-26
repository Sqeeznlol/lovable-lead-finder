/**
 * Stehhöhe unter dem Schrägdach (Quartiererhaltungszonen der Stadt Zürich): 2.00 m über jeder Tür in ihrer ganzen Breite und über
 * jeder Stufe, wie bei den übrigen Häusern (STEHHOEHE in dachgeschoss.ts).
 *
 * Abnahme vom 25. Dezember 2026: in 68 von 233 Grundrissen lag eine Tür, in 48 eine Treppe unter der Schräge, wo sie nur 1.50 m hoch
 * ist. Ein Raum beginnt dort, wo er 1.50 m hoch ist; die Tür in ihn hinein erst einen halben Meter weiter innen.
 */
import type { Punkt } from '@/lib/architekt/geometrie';
import { dachEinzug, dachHoeheAn, teileVon } from '@/lib/architekt/form-q';
import { STEHHOEHE } from './dachgeschoss';
import { drinnen, type ZTuer } from './zeile-plan';
import type { ZDach } from './zeile';

/** Wo in einem Dachgeschoss 2.00 m über dem Boden frei sind: die Flächen, im Achssystem dessen, der fragt. */
export type Hoch = Punkt[][];
/** So weit bleibt der Kopf auf dem Zwischenpodest von der Aussenwand weg, Meter (wie begehbar.ts). */
export const WAND_ZUM_KOPF = 0.3;

type Dach = Pick<ZDach, 'umriss' | 'traufen' | 'traufe' | 'oben' | 'dicke'>;
/** Lichte Höhe über einer Stelle: unter der Schräge lotrecht gemessen, darum das Dach um die Wurzel aus zwei dicker. */
export const lichteHoehe = (d: Dach, p: Punkt, boden: number): number => {
  const z = dachHoeheAn(d, p);
  return Math.min(z - d.dicke * Math.SQRT2, d.oben - d.dicke) - boden;
};
/** Wo über diesem Boden Stehhöhe ist. */
export function stehflaeche(d: Dach, boden: number): Hoch {
  if (d.oben - d.dicke - boden < STEHHOEHE - 1e-6) return [];
  return dachEinzug(teileVon(d), Math.max(0, STEHHOEHE + d.dicke * Math.SQRT2 + boden - d.traufe), 0).map(v => v[0]);
}
/** Steht ein Vieleck ganz in der Stehhöhe? Geprüft an seinen Ecken, einen halben Zentimeter eingerückt. */
export function stehtFrei(ecken: Punkt[], hoch: Hoch): boolean {
  const mx = ecken.reduce((s, p) => s + p[0], 0) / ecken.length, my = ecken.reduce((s, p) => s + p[1], 0) / ecken.length;
  const innen = ecken.map(([x, y]): Punkt => { const l = Math.hypot(mx - x, my - y) || 1; return [x + ((mx - x) / l) * 0.005, y + ((my - y) / l) * 0.005]; });
  return innen.every(p => hoch.some(r => drinnen(r, p)));
}
/** Die Tür als Rechteck: ihre Breite, so tief wie die Wand. */
export function tuerFlaeche(t: Pick<ZTuer, 'a' | 'b' | 'wand'>): Punkt[] {
  const l = Math.hypot(t.b[0] - t.a[0], t.b[1] - t.a[1]) || 1, n: Punkt = [(-(t.b[1] - t.a[1]) / l) * (t.wand / 2), ((t.b[0] - t.a[0]) / l) * (t.wand / 2)];
  return [[t.a[0] - n[0], t.a[1] - n[1]], [t.b[0] - n[0], t.b[1] - n[1]], [t.b[0] + n[0], t.b[1] + n[1]], [t.a[0] + n[0], t.a[1] + n[1]]];
}
export const tuerFrei = (t: Pick<ZTuer, 'a' | 'b' | 'wand'>, hoch: Hoch): boolean => stehtFrei(tuerFlaeche(t), hoch);

/**
 * Der Lauf aus dem obersten Vollgeschoss wendet unter der Traufe: die kleinste lichte Höhe über dem Zwischenpodest, Meter. `spiel`: um so
 * viel ist der Lauf kürzer als der längste im Haus; dann ist das Podest tiefer als nötig, und man wendet auf den 1.20 m neben den Läufen.
 */
export function podestHoehe(d: Dach, kern: { o: Punkt; d: Punkt; n: Punkt }, breite: number, spiel: number, boden: number): number {
  const y = Math.max(WAND_ZUM_KOPF, spiel);
  return Math.min(...[0.05, breite / 2, breite - 0.05].map(x => lichteHoehe(d, [kern.o[0] + kern.d[0] * x + kern.n[0] * y, kern.o[1] + kern.d[1] * x + kern.n[1] * y], boden)));
}
/** So weit von der Aussenwand (`wand` stark) beginnt unter der Schräge die Stehhöhe über einem Zwischenpodest auf `boden`, Meter. */
export const wendePlatz = (d: Dach, wand: number, boden: number): number => STEHHOEHE + 0.005 + d.dicke * Math.SQRT2 + boden - d.traufe - wand;
