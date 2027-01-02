/**
 * Wo die Haustür ist: die eine Quelle für Grundriss, Ansicht, Axonometrie, Lageplan, Visualisierung und Gelände
 * (Abnahme 24. Dezember: jede Zeichnung nahm die Mitte des Treppenhauses an der Rückseite, und dort liegen Podest,
 * Lift und Technik; keine Tür führte ins Haus).
 *
 * Das Treppenhaus hat zwei Läufe quer zur Fassade: das Zwischenpodest liegt an der Rückseite auf halber Höhe (1.50 m,
 * darunter 1.30 m licht), das Geschosspodest innen. Ebenerdig ins Haus kommt man darum auf zwei Arten:
 *
 *   Stirnseite  Steht das Treppenhaus am Ende des Hauses (Einspänner), führt die Haustür an der Stirnseite direkt auf
 *               das Geschosspodest, an den Antritt. Volle Raumhöhe, keine Fläche geht verloren.
 *   Durchgang   Steht es mitten im Haus (Zweispänner), führt neben den Läufen ein Eingangsraum von 1.20 m Breite
 *               (§ 305 Abs. 1 PBG ZH) von der Rückseite zum Geschosspodest, nur im Erdgeschoss. Er kostet die Wohnung
 *               daneben 1.45 m Breite an der Rückseite (rund 6 m² Hauptnutzfläche je Treppenhaus); darüber ändert nichts.
 *
 *   Zwischenpodest  Liegt die Strasse hoch über dem Erdgeschoss, führt die Haustür an der Rückseite mitten auf das Zwischenpodest, ein halbes
 *               Geschoss höher, wie an vielen Häusern am Hang (2. Januar 2027: ebenerdig wären dort 1.9 bis 2.3 m abzugraben, und an sechs Lagen
 *               scheiterte daran jedes Haus mit einer Form). Nur ohne Lift, also bis vier Wohnungen an der Treppe: zu jeder führen Stufen.
 *
 * Welche der beiden Wohnungen den Durchgang abgibt, entscheidet index.ts: die mit dem kleineren Verlust.
 */
import type { Punkt } from '@/lib/architekt/geometrie';
import { MASSE } from './katalog';
import { treppenloch } from './kern';
import { raum } from './raum';
import type { Haus, Hauseingang, Kern, Raum, Rechteck, Seite, Tuer } from './typen';

export const HAUSTUER = { breite: 1.0, hoehe: 2.3 } as const;
/** Lichte Breite des Eingangsraums und wie viel er der Wohnung daneben nimmt (mit der tragenden Wand). */
export const DURCHGANG = 1.2;
export const DURCHGANG_MIT_WAND = DURCHGANG + MASSE.wandTragend;
/** Ebene Fläche vor der Haustür, breit × tief (HFA-Richtlinie WHA). */
export const VORPLATZ = { breite: 1.7, tiefe: 1.4 } as const;

type Mass = { laenge: number; tiefe: number };
const lang = (s: Seite) => s === 'vorn' || s === 'hinten';

/** Ein Rechteck an der Fassade der Haustür: `b` breit um ihre Mitte, von `v0` bis `v1` nach aussen (negativ: ins Haus). */
function anTuer(e: Hauseingang, k: Mass, b: number, v0: number, v1: number): Rechteck {
  const a = e.bei - b / 2, z = e.bei + b / 2;
  return e.seite === 'hinten' ? { x0: a, x1: z, y0: -v1, y1: -v0 } : e.seite === 'vorn' ? { x0: a, x1: z, y0: k.tiefe + v0, y1: k.tiefe + v1 }
    : e.seite === 'anfang' ? { x0: -v1, x1: -v0, y0: a, y1: z } : { x0: k.laenge + v0, x1: k.laenge + v1, y0: a, y1: z };
}
/** Die Öffnung in der Aussenwand. */
export const eingangRechteck = (e: Hauseingang, k: Mass, wand: number): Rechteck => anTuer(e, k, e.breite, -wand, 0);
/** Der Vorplatz vor der Haustür. */
export const vorEingang = (e: Hauseingang, k: Mass): Rechteck => anTuer(e, k, VORPLATZ.breite, 0, VORPLATZ.tiefe);
/** Am Vorplatz höchstens so viel abgegraben und aufgeschüttet, Meter: dieselben Masse wie am Haus und auf dem Weg (weg.ts, WEG). */
export const VOR_TUER = { ab: 1.0, auf: 1.5, genau: 0.05 } as const;
/**
 * Was für einen Vorplatz auf Höhe der Schwelle abzugraben und aufzuschütten ist, an seinen Ecken gemessen; `z`: gewachsenes Gelände
 * über dem Boden des Erdgeschosses. Liegt es ausserhalb von `VOR_TUER`, gehört die Haustür an eine andere Seite oder das Haus anders gestellt (fünfte
 * Abnahme: fünf von 24 Empfehlungen gruben am Zugang bis 1.8 m ab, als «Zugang ausgenommen»).
 */
export function vorTuer(e: Hauseingang, k: Mass, z: (p: Punkt) => number): { ab: number; auf: number; geht: boolean } {
  const r = vorEingang(e, k), d = ([[r.x0, r.y0], [r.x1, r.y0], [r.x1, r.y1], [r.x0, r.y1]] as Punkt[]).map(p => z(p) - schwelleVon(e)), ab = Math.max(0, ...d), auf = Math.max(0, ...d.map(x => -x));
  return { ab, auf, geht: ab <= VOR_TUER.ab + VOR_TUER.genau && auf <= VOR_TUER.auf + VOR_TUER.genau };
}
/** Mitte der Haustür an der Aussenkante und die Richtung hinaus, im Achssystem des Hauses. */
export function eingangPunkt(e: Hauseingang, k: Mass): { p: Punkt; n: Punkt } {
  const p: Punkt = e.seite === 'hinten' ? [e.bei, 0] : e.seite === 'vorn' ? [e.bei, k.tiefe] : e.seite === 'anfang' ? [0, e.bei] : [k.laenge, e.bei];
  const n: Punkt = e.seite === 'hinten' ? [0, -1] : e.seite === 'vorn' ? [0, 1] : e.seite === 'anfang' ? [-1, 0] : [1, 0];
  return { p, n };
}
/** Die Haustür als Tür des Grundrisses, nach innen geöffnet. */
export function eingangTuer(e: Hauseingang, k: Mass, wand: number): Tuer {
  const r = eingangRechteck(e, k, wand);
  return lang(e.seite) ? { achse: 'x', bei: e.bei, wand: [r.y0, r.y1], breite: e.breite, auf: e.seite === 'hinten' ? 1 : -1, haus: true, ...(e.hoehe ? { hoehe: e.hoehe } : {}) } : { achse: 'y', bei: e.bei, wand: [r.x0, r.x1], breite: e.breite, auf: e.seite === 'anfang' ? 1 : -1, haus: true };
}

/** Die Haustür an der Stirnseite, mitten auf dem Geschosspodest. */
export const eingangStirn = (kern: number, seite: 'anfang' | 'ende', yKern: number): Hauseingang => ({ kern, seite, bei: yKern - MASSE.vorplatz / 2, breite: HAUSTUER.breite });

/**
 * Der Durchgang neben dem Treppenhaus: `xE` ist die Kante der Wohnung zum Treppenhaus hin, `s` ihre Richtung davon weg.
 * Gibt die Haustür, den Eingangsraum und die Öffnung zum Geschosspodest.
 */
export function durchgang(kern: number, xE: number, s: 1 | -1, yHinten: number, yKern: number): { eingang: Hauseingang; raum: Raum; oeffnung: Tuer } {
  const y1 = yKern - (MASSE.wandTragend - MASSE.wandLeicht), a = xE, b = xE + s * DURCHGANG, von = yKern - MASSE.vorplatz + 0.05, bis = y1 - 0.05;
  const r = raum('korridor', 'Eingang', [{ x0: Math.min(a, b), x1: Math.max(a, b), y0: yHinten, y1 }], 'VF');
  const w = xE - s * MASSE.wandTragend;
  return {
    eingang: { kern, seite: 'hinten', bei: (a + b) / 2, breite: HAUSTUER.breite, raum: r.teile[0] },
    raum: r, oeffnung: { achse: 'y', bei: (von + bis) / 2, wand: [Math.min(w, xE), Math.max(w, xE)], breite: bis - von, auf: 1, ohneBlatt: true },
  };
}

/** Wie hoch die Schwelle über dem Boden des Erdgeschosses liegt, Meter. */
export const schwelleVon = (e: Pick<Hauseingang, 'hoehe'>): number => e.hoehe ?? 0;
/** Die Haustür an der Rückseite, mitten auf dem Zwischenpodest zwischen Erdgeschoss und erstem Obergeschoss. */
export function eingangPodest(kern: number, c: Kern, geschosshoehe: number): Hauseingang {
  const l = treppenloch(c);
  return { kern, seite: 'hinten', bei: (l.x0 + l.x1) / 2, breite: HAUSTUER.breite, hoehe: geschosshoehe * (c.podestAnteil ?? 0.5) };
}

/** Die Haustüren eines Hauses, aus dem Grundriss des Erdgeschosses: nur hier lesen Ansicht, Axonometrie, Lageplan und Gelände. */
export const eingaengeVon = (h: Pick<Haus, 'grundrisse'>): Hauseingang[] => h.grundrisse.find(g => g.geschoss.name === 'Erdgeschoss')?.eingaenge ?? [];
