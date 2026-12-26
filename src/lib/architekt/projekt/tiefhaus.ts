/**
 * Das tiefe Haus (Abnahme 25. Dezember, Kloten: 22 × 30 m mit zwei Wohnungen je Geschoss und 151 bis 182 m² Wohnen).
 * Jede Wohnung reichte bis dahin von der Rückseite bis zur Vorderseite; ab rund 19 m Tiefe liegt dazwischen mehr Fläche ohne
 * Licht, als Nebenräume brauchen. Das Geschoss wird darum quer geteilt, mit einem Gang vom Geschosspodest nach vorn:
 *
 *   hinten  | Wohnung | Treppenhaus | Wohnung |     Fenster hinten und an der Stirnseite
 *           |         |  AR|Gang|AR |         |     dunkle Mitte: Gang und Abstellräume des Hauses
 *           |---------+----  Podest ----------|
 *   vorn    | Wohnung |  Wohnung    | Wohnung |     Fenster vorn und an der Stirnseite
 *
 * Offen: Häuser mit zwei Treppenhäusern. Die hintere Wohnung dazwischen hätte nur die Rückseite; zur Rückseite gespiegelt geplant
 * ging in keinem von fünfzehn nachgerechneten Häusern (45 bis 60 m lang) jede Wohnung auf. Sie stehen rot da (index.ts, `saalNot`).
 *
 * So hat ein Treppenhaus vier oder fünf Wohnungen je Geschoss. Geplant werden sie mit denselben Mustern wie jede andere
 * (raeume.ts): die hinteren mit Korridor, die vorderen einbündig, die mittlere als Kleinwohnung (teilen.ts).
 *
 * Schnittstelle: `tiefTeilen` sagt, wie ein Geschoss quer geteilt ist, oder null. `Zone` ist die Lage einer Wohnung quer zum
 * Haus und ersetzt in index.ts die Lage des Geschosses (`planeTeil`). Wer andere Spänner baut, gibt andere Zonen; alles
 * danach (Räume, Türen, Prüfung) liest nur sie.
 */
import { MASSE } from './katalog';
import { raum } from './raum';
import type { Lage } from './raeume';
import type { Raum, Tuer } from './typen';

const { wandTragend: WT, wandLeicht: WL } = MASSE;
export type Zone = Pick<Lage, 'ya' | 'yb' | 'vorplatz' | 'kernVorn' | 'muster'>;
export interface Teilung { hinten: Zone; vorn: Zone; /** Die tragende Wand zwischen den Zonen, von bis. */ wand: [number, number] }

/** Masse der Teilung, Meter (Annahmen, Praxis): Gang des Hauses, Podest vorn, Wohnen der hinteren und Tiefe der vorderen Wohnungen
 * (Bad 1.80, Korridor 1.20, Zimmer 4.90; davor 34 m² für die Kleinwohnung). */
export const TIEF = { gang: 1.5, podest: 1.5, wohnenBis: 5.2, wohnenMin: 3.6, vorn: 8.15, vornMin: 7.4 } as const;

/** Teilt das Innere `ya` bis `yb` hinter dem Treppenhaus (Vorderkante `yKern`); null, wo es nicht für zwei Wohnungen hintereinander reicht. */
export function tiefTeilen(ya: number, yb: number, yKern: number): Teilung | null {
  // Hinten: bis zum Korridor wie das Treppenhaus, dann Bad und Küche, dann Wohnen an der Stirnseite.
  const nass = yKern + WL + MASSE.nassTiefe + WL, frei = yb - nass - WT;
  if (frei < TIEF.wohnenMin + TIEF.vornMin) return null;
  // Was über die Vorgabe hinaus da ist, geht erst ans hintere Wohnen, dann zu gleichen Teilen nach hinten und vorn.
  const rest = frei - TIEF.vorn, wohnen = rest <= TIEF.wohnenBis ? Math.max(TIEF.wohnenMin, rest) : TIEF.wohnenBis + (rest - TIEF.wohnenBis) / 2;
  const yM = nass + wohnen, y0 = yM + WT;
  return {
    hinten: { ya, yb: yM, vorplatz: [yKern - MASSE.vorplatz, yKern], kernVorn: yKern, muster: 'korridor' },
    vorn: { ya: y0, yb, vorplatz: [y0, y0 + TIEF.podest], kernVorn: y0 + TIEF.podest, muster: 'einbuendig' },
    wand: [yM, y0],
  };
}

/** Gang, Podest und Abstellräume eines Treppenhauses zwischen `x0` und `x1`, mit ihren Türen. */
export function gangVon(t: Teilung, x0: number, x1: number): { gang: Raum; neben: Raum[]; tueren: Tuer[] } {
  const yK = t.hinten.kernVorn, m = (x0 + x1) / 2, a = m - TIEF.gang / 2, b = m + TIEF.gang / 2, y0 = yK + WT, y1 = t.wand[0];
  const gang = raum('korridor', 'Gang (Haus)', [{ x0: a, x1: b, y0, y1: t.wand[1] }, { x0, x1, y0: t.wand[1], y1: t.vorn.kernVorn }], 'VF');
  const tueren: Tuer[] = [{ achse: 'x', bei: m, wand: [yK, y0], breite: TIEF.gang - 0.1, auf: 1, ohneBlatt: true }], neben: Raum[] = [];
  // Neben dem Gang liegt kein Fenster: Abstellräume des Hauses, wo sie breit genug sind (1.40 m, HFA), sonst wird der Gang breiter.
  if (a - WL - x0 >= 1.0) for (const [p, q, wand] of [[x0, a - WL, [a - WL, a]], [b + WL, x1, [b, b + WL]]] as [number, number, [number, number]][]) {
    neben.push(raum('reduit', 'Abstellraum (Haus)', [{ x0: p, x1: q, y0, y1 }], 'NNF'));
    tueren.push({ achse: 'y', bei: (y0 + y1) / 2, wand, breite: 0.8, auf: p === x0 ? -1 : 1 });
  } else gang.teile[0] = { x0, x1, y0, y1: t.wand[1] };
  gang.m2 = gang.teile.reduce((s, r) => s + (r.x1 - r.x0) * (r.y1 - r.y0), 0);
  return { gang, neben, tueren };
}
