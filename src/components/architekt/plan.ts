/**
 * Was Lageplan, Schnitt und die Seite der Studie gemeinsam brauchen und
 * selbst keine Zeichnung ist: der Ausschnitt des Plans, die Tiefe eines
 * Geschosses, und die Lage, mit der die Seite rechnen lässt.
 */
import { rahmen, type Flaeche } from '@/lib/architekt/geometrie';
import { szProjektBefunde, szProjektUmschreiben } from '@/lib/architekt/schwyz';
import { lageKuerzen } from '@/lib/architekt/lage';
import { volumenstudie, type StudieWahl, type Volumenstudie } from '@/lib/architekt/studie';
import type { Geschoss, Lage } from '@/lib/architekt/typen';
import type { ZonenRegeln } from '@/lib/machbarkeit';
import { bauprojekt, type ProjektErgebnis } from '@/lib/architekt/projekt';
import { szenarien, type SzenarienErgebnis } from '@/lib/architekt/projekt/szenarien';

/** So viel Umgebung zeigt der Plan rund um das Grundstück, Meter. */
export const LAGEPLAN_RAND = 12;

/** Der Ausschnitt des Plans in Landeskoordinaten: das Grundstück mit Rand. */
export function lageplanAusschnitt(grundstueck: Flaeche, rand = LAGEPLAN_RAND): [number, number, number, number] {
  const [x0, y0, x1, y1] = rahmen(grundstueck);
  return [x0 - rand, y0 - rand, x1 + rand, y1 + rand];
}

/** Tiefe eines Geschosses quer zum Haus: sein Umriss ist ein Rechteck, die zweite Seite ist die Schmalseite. */
export function geschossTiefe(g: Geschoss): number {
  const [, b, c] = g.umriss;
  return b && c ? Math.hypot(c[0] - b[0], c[1] - b[1]) : 0;
}

/**
 * Die Lage, mit der die Seite rechnen lässt: gekürzt wie die Prüffälle der
 * Rechnung (`lageKuerzen`: Bögen des Kantons ohne ihre Zwischenpunkte, der
 * Umkreis am Rahmen abgeschnitten, die Hauptparzelle unverändert).
 *
 * Mit der Lage, wie sie vom Kanton kommt, hielt die Rechnung den Browser
 * bis neun Sekunden an (gemessen am 18. Dezember 2026 an den fünf
 * Prüffällen: 0.7 bis 9.0 s, gekürzt 0.3 bis 2.0 s; das Kürzen selbst
 * 8 bis 32 ms). Hauptnutzfläche und Häuser waren in allen fünf gleich, das
 * Baufeld wich in einem um einen Quadratmeter ab.
 *
 * Ein dazugenommener Nachbar behält seinen ganzen Umriss: er wird Teil des
 * Grundstücks, und am Rahmen abgeschnitten wäre das Grundstück zu klein.
 */
export function lageZumRechnen(lage: Lage, dazu: string[] = []): Lage {
  const kurz = lageKuerzen(lage);
  if (!dazu.length) return kurz;
  return { ...kurz, nachbarn: kurz.nachbarn.map(n => (dazu.includes(n.nummer) ? lage.nachbarn.find(x => x.nummer === n.nummer) ?? n : n)) };
}

/** Was gerechnet werden soll: die Lage, wie sie vom Kanton kommt, ihre Zone und die dazugenommenen Nachbarn. */
/** `ohneSzenarien`: nur Studie und Projekte (Tests; die Szenarien rechnen das Projekt je Variante drei- bis viermal). */
export interface Auftrag { lage: Lage; zone: ZonenRegeln; dazu: string[]; zonen?: StudieWahl['zonen']; ohneSzenarien?: boolean }
/** `projekte`: zu jeder rechenbaren Variante das Bauprojekt (Grundrisse, Wohnungen), in derselben Reihenfolge. */
/** `szenarien`: zu jeder Variante drei bis vier ganze Projekte (projekt/szenarien.ts), in derselben Reihenfolge. */
export type Ergebnis = { studie: Volumenstudie; projekte: ProjektErgebnis[]; szenarien: (SzenarienErgebnis | null)[]; fehler: null } | { studie: null; projekte: []; szenarien: []; fehler: string };

/** Die Studie rechnen. Wirft nie: ein Fehler der Rechnung kommt als Meldung zurück, damit die Seite ihn zeigen kann. */
export function auftragRechnen(a: Auftrag): Ergebnis {
  try {
    // Der Kanton kommt mit der Lage (ohne Angabe Zürich); der Name der Gemeinde aus dem Zonenplan.
    const studie = volumenstudie(lageZumRechnen(a.lage, a.dazu), a.zone, a.lage.kanton ?? 'ZH', a.zone.gemeinde, { dazu: a.dazu, zonen: a.zonen });
    // Das Bauprojekt rechnet im selben Programmteil neben der Seite: je Variante 5 bis 75 ms an den Prüffällen.
    const projekte = studie.varianten.map(v => {
      if ('grund' in v) return { variante: v.art, grund: v.grund };
      try {
        const p = bauprojekt(v, { ...studie.recht, kanton: a.lage.kanton ?? 'ZH' });
        // Schwyz prüft am Projekt, was Zürich nicht kennt (Wohneinheiten je Baute, Abstellplätze; schwyz.ts).
        if (a.lage.kanton === 'SZ' && !('grund' in p)) { szProjektUmschreiben(p); p.befunde.push(...szProjektBefunde(studie.recht, v, p)); }
        return p;
      } catch (x) { return { variante: v.art, grund: `Das Bauprojekt liess sich nicht rechnen: ${x instanceof Error ? x.message : String(x)}` }; }
    });
    // Die Szenarien rechnen je Variante drei- bis viermal das Projekt: an den Prüffällen 30 bis 420 ms.
    const szenarienJe = studie.varianten.map(v => {
      if ('grund' in v || a.ohneSzenarien) return null;
      try {
        const sz = szenarien(v, { ...studie.recht, kanton: a.lage.kanton ?? 'ZH' });
        // Auch die Szenarien nennen in Schwyz keine Zürcher Paragraphen als Schwyzer Recht.
        if (a.lage.kanton === 'SZ') for (const x of sz.szenarien) { szProjektUmschreiben(x.projekt); x.projekt.befunde.push(...szProjektBefunde(studie.recht, v, x.projekt)); }
        return sz;
      } catch { return null; }
    });
    return { studie, projekte, szenarien: szenarienJe, fehler: null };
  } catch (x) {
    return { studie: null, projekte: [], szenarien: [], fehler: x instanceof Error ? x.message : String(x) };
  }
}
