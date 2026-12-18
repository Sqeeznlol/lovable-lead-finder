/**
 * Untergeschoss: Abstellräume unter den Häusern, Tiefgarage unter dem Hof.
 *
 *   - Abstellraum je Wohnung 8 m², bis zwei Zimmer 5 m² (BBV I § 39). Platz
 *     dafür: das Untergeschoss jedes Hauses ohne Treppenhäuser, davon 70 %
 *     (Annahme: der Rest sind Korridore, Velos, Technik).
 *   - Parkplätze: 1 je Wohnung und 10 % für Besuche (Annahme, bis die
 *     Parkplatzverordnung der Gemeinde gelesen ist).
 *   - Felder 2.50 × 5.00 m an einer Fahrgasse von 6.50 m (VSS 40 291
 *     Tab. 4), Rampe höchstens 15 % (Ziff. 20.5): für 3.00 m Höhe 20 m lang.
 *   - Die Garage liegt unter dem Hof: im Grundstück 1.00 m von der Grenze,
 *     ohne die Häuser (Annahme: unterirdische Bauten dürfen näher an die
 *     Grenze als Häuser; wie nahe, sagt die Bauordnung, und sie ist dafür
 *     nicht gelesen).
 */
import { groesstesRechteck, nachInnen, ohne, type Flaeche, type Punkt } from '@/lib/architekt/geometrie';
import type { Variante } from '@/lib/architekt/typen';
import { KERN_BREITE } from './katalog';
import type { Haus, Tiefgarage, Wohnung } from './typen';

export const FELD = { breite: 2.5, laenge: 5.0, gasse: 6.5 };
/** Abstand der Tiefgarage zur Grenze, Meter (Annahme, bis die Bauordnung dazu gelesen ist). */
export const GRENZ = 1.0;
export const RAMPE = { hoehe: 3.0, neigung: 0.15 };

/** Wie viele Felder ein Rechteck von `laenge` × `tiefe` fasst: doppelte Reihen an einer Gasse, wo es reicht. */
export function felder(laenge: number, tiefe: number, abzug = 0): { plaetze: number; reihen: number } {
  const doppel = 2 * FELD.laenge + FELD.gasse, einfach = FELD.laenge + FELD.gasse;
  const d = Math.floor(tiefe / doppel), rest = tiefe - d * doppel;
  const reihen = 2 * d + (rest >= einfach ? 1 : 0);
  const jeReihe = Math.floor(laenge / FELD.breite);
  return { plaetze: Math.max(0, reihen * jeReihe - abzug), reihen };
}

export function tiefgarage(v: Variante, haeuser: Haus[], wohnungen: Wohnung[]): Tiefgarage | null {
  if (!wohnungen.length) return null;
  const noetig = Math.ceil(wohnungen.length * 1.1);
  const kellerM2 = wohnungen.reduce((s, w) => s + (w.zimmer < 3 ? 5 : 8), 0);
  const kellerPlatz = haeuser.reduce((s, h) => {
    const k = h.koerper, kerne = h.grundrisse[0]?.kerne.length ?? 1;
    return s + Math.max(0, ((k.laenge - 0.8) * (k.tiefe - 0.8) - kerne * KERN_BREITE * 5.4) * 0.7);
  }, 0);
  const haeuserF: Flaeche = v.koerper.map(k => [k.geschosse[0].umriss]);
  const hof = ohne(nachInnen(v.baufeld.grundstueck, GRENZ), haeuserF);
  const r = groesstesRechteck(hof, v.koerper[0]?.richtung ?? 0, 200, 60, FELD.laenge + FELD.gasse, 0.5);
  const rampeL = RAMPE.hoehe / RAMPE.neigung;
  let plaetze = 0, umriss: Punkt[] = [], reihen: Tiefgarage['reihen'] = [];
  if (r) {
    // Die Rampe liegt in der Garage und nimmt an einer Reihe ihre Länge weg.
    const f = felder(r.laenge, r.tiefe, Math.ceil(rampeL / FELD.breite));
    plaetze = f.plaetze;
    umriss = r.ring;
    reihen = f.reihen ? [{ a: r.ring[0], b: r.ring[1], felder: Math.floor(r.laenge / FELD.breite) }] : [];
  }
  const satz = r && plaetze > 0
    ? `Tiefgarage unter dem Hof (1.00 m von der Grenze, Annahme), ${r.laenge.toFixed(1)} × ${r.tiefe.toFixed(1)} m: ${plaetze} Plätze für ${noetig} verlangte (Annahme 1 je Wohnung und 10 %), Rampe ${rampeL.toFixed(0)} m bei 15 %.`
    : `Neben den Häusern hat keine Tiefgarage mit Fahrgasse Platz (mindestens ${(FELD.laenge + FELD.gasse).toFixed(1)} m breit); die ${noetig} Plätze müssen unter die Häuser oder auf ein anderes Grundstück.`;
  return { umriss, plaetze, noetig, reihen, rampe: { laenge: rampeL, neigung: RAMPE.neigung }, keller: { anzahl: wohnungen.length, m2: kellerM2, platz: kellerPlatz }, satz };
}
