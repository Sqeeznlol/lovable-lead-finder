/**
 * Möblierung als Nachweis der Nutzbarkeit (docs/architekt-wissen.md, «Aus
 * echten Plänen», Grundriss 1: Möbel in jedem Raum, auch 1:500; Raum ohne
 * Möbel ist ein Befund. Beleg BP200 S. 4-5, RP S. 19-25, VP S. 2).
 *
 *   Zimmer: im grössten Zimmer der Wohnung das Doppelbett 1.60 × 2.00 m,
 *   sonst 0.90 × 2.00 m, mit 0.60 m Umgang an beiden Längsseiten und am
 *   Fussende; ein Schrank 0.60 m tief, wo am Fussende Platz bleibt.
 *   Wohnen/Essen/Küche: Esstisch 1.80 × 0.90 m mit 0.60 m Stuhlzone rundum,
 *   Sofa 2.20 × 0.90 m, beide ausserhalb der Küchenzone und mit 1.20 m
 *   Arbeitsgang vor der Küchenzeile.
 *
 * Masse: Praxis der gelesenen Pläne (Betten 1.60 × 2.00 in den Richt- und
 * Bauprojekten), Umgang 0.60 m als Annahme. Passt das Bett nicht, steht es
 * trotzdem da (kleiner) und der Raum als Befund.
 */
import type { Befund, Quelle, Raum, Rechteck, Wohnung } from './typen';

export type MoebelArt = 'bett' | 'schrank' | 'tisch' | 'sofa';
export interface Moebel { art: MoebelArt; r: Rechteck }

export const BETT_DOPPEL = { b: 1.6, l: 2.0 };
export const BETT_EINZEL = { b: 0.9, l: 2.0 };
export const UMGANG = 0.6;
const TISCH = { b: 1.8, t: 0.9 }, SOFA = { b: 2.2, t: 0.9 }, SCHRANK = 0.6, ARBEITSGANG = 1.2;

export const MOEBEL_QUELLE: Quelle = {
  art: 'Praxis',
  text: 'Möblierung als Nachweis der Nutzbarkeit, Bett 1.60 × 2.00 m (echte Richt- und Bauprojekte, architekt-wissen «Aus echten Plänen», Grundriss 1); Umgang 0.60 m, Esstisch 1.80 × 0.90 m, Sofa 2.20 × 0.90 m als Annahme',
};

const flaeche = (t: Rechteck) => (t.x1 - t.x0) * (t.y1 - t.y0);
const groesstes = (teile: Rechteck[]) => teile.reduce((a, t) => (flaeche(t) > flaeche(a) ? t : a));
const ueber = (a: Rechteck, b: Rechteck) => a.x0 < b.x1 - 1e-6 && b.x0 < a.x1 - 1e-6 && a.y0 < b.y1 - 1e-6 && b.y0 < a.y1 - 1e-6;

/**
 * Ein Bett mit Umgang in t: Kopfende an der Wand, die nicht an der Fassade liegt (dort ist das Fenster).
 * Null, wenn es in keiner Richtung mit Umgang passt.
 */
function bettIn(t: Rechteck, bett: { b: number; l: number }, raum: Raum): { bett: Rechteck; fuss: Rechteck } | null {
  const w = t.x1 - t.x0, d = t.y1 - t.y0;
  // Längs zu y: Kopf an y0, ausser die Fassade liegt hinten (y0).
  if (w >= bett.b + 2 * UMGANG - 1e-6 && d >= bett.l + UMGANG - 1e-6) {
    const xm = (t.x0 + t.x1) / 2, kopfOben = !raum.fassaden.includes('hinten');
    const y0 = kopfOben ? t.y0 : t.y1 - bett.l;
    const b: Rechteck = { x0: xm - bett.b / 2, y0, x1: xm + bett.b / 2, y1: y0 + bett.l };
    return { bett: b, fuss: kopfOben ? { x0: t.x0, y0: b.y1 + UMGANG, x1: t.x1, y1: t.y1 } : { x0: t.x0, y0: t.y0, x1: t.x1, y1: b.y0 - UMGANG } };
  }
  if (d >= bett.b + 2 * UMGANG - 1e-6 && w >= bett.l + UMGANG - 1e-6) {
    const ym = (t.y0 + t.y1) / 2, kopfLinks = !raum.fassaden.includes('anfang');
    const x0 = kopfLinks ? t.x0 : t.x1 - bett.l;
    const b: Rechteck = { x0, y0: ym - bett.b / 2, x1: x0 + bett.l, y1: ym + bett.b / 2 };
    return { bett: b, fuss: kopfLinks ? { x0: b.x1 + UMGANG, y0: t.y0, x1: t.x1, y1: t.y1 } : { x0: t.x0, y0: t.y0, x1: b.x0 - UMGANG, y1: t.y1 } };
  }
  return null;
}

/** Ein Schrank 0.60 m tief an der Wand des freien Streifens am Fussende, mit 0.60 m davor. */
function schrankIn(f: Rechteck, bett: Rechteck): Rechteck | null {
  const w = f.x1 - f.x0, d = f.y1 - f.y0;
  if (f.y0 >= bett.y1 - 1e-6 && d >= SCHRANK && w >= 1.0) return { x0: f.x0 + 0.05, y0: f.y1 - SCHRANK, x1: f.x0 + 0.05 + Math.min(2.4, w - 0.1), y1: f.y1 };
  if (f.y1 <= bett.y0 + 1e-6 && d >= SCHRANK && w >= 1.0) return { x0: f.x0 + 0.05, y0: f.y0, x1: f.x0 + 0.05 + Math.min(2.4, w - 0.1), y1: f.y0 + SCHRANK };
  if (f.x0 >= bett.x1 - 1e-6 && w >= SCHRANK && d >= 1.0) return { x0: f.x1 - SCHRANK, y0: f.y0 + 0.05, x1: f.x1, y1: f.y0 + 0.05 + Math.min(2.4, d - 0.1) };
  if (f.x1 <= bett.x0 + 1e-6 && w >= SCHRANK && d >= 1.0) return { x0: f.x0, y0: f.y0 + 0.05, x1: f.x0 + SCHRANK, y1: f.y0 + 0.05 + Math.min(2.4, d - 0.1) };
  return null;
}

/** Der Teil des Wohnraums ohne Küchenzone und Arbeitsgang, der grösste. */
function wohnFrei(r: Raum): Rechteck {
  const t = groesstes(r.teile), z = r.kuecheZone;
  if (!z || !ueber(t, z)) return t;
  const kandidaten: Rechteck[] = [
    { ...t, y1: Math.min(t.y1, z.y0 - (r.kuecheAn === 'y1' ? 0 : 0)) },
    { ...t, y0: Math.max(t.y0, z.y1) },
    { ...t, x1: Math.min(t.x1, z.x0) },
    { ...t, x0: Math.max(t.x0, z.x1) },
  ].map(k => {
    // Vor der Zeile bleibt der Arbeitsgang frei: er liegt in der Küchenzone oder davor.
    const zeileTiefe = 0.62;
    const gangInZone = (z.y1 - z.y0) - zeileTiefe;
    const fehlt = Math.max(0, ARBEITSGANG - gangInZone);
    if (k.y0 >= z.y1 - 1e-6 && r.kuecheAn !== 'y1') return { ...k, y0: k.y0 + fehlt };
    if (k.y1 <= z.y0 + 1e-6 && r.kuecheAn === 'y1') return { ...k, y1: k.y1 - fehlt };
    return k;
  }).filter(k => k.x1 - k.x0 > 0.5 && k.y1 - k.y0 > 0.5);
  return kandidaten.length ? groesstes(kandidaten) : t;
}

/** Esstisch und Sofa in einem freien Rechteck: nebeneinander entlang der längeren Seite. */
function wohnMoebel(f: Rechteck): Moebel[] {
  const w = f.x1 - f.x0, d = f.y1 - f.y0;
  const out: Moebel[] = [];
  const tischBox = { b: TISCH.b + 2 * UMGANG, t: TISCH.t + 2 * UMGANG };
  if (w >= d) {
    if (w < tischBox.b || d < tischBox.t) return out;
    const ym = (f.y0 + f.y1) / 2;
    out.push({ art: 'tisch', r: { x0: f.x0 + UMGANG, y0: ym - TISCH.t / 2, x1: f.x0 + UMGANG + TISCH.b, y1: ym + TISCH.t / 2 } });
    const rest = w - tischBox.b;
    if (rest >= SOFA.b + 0.4 && d >= SOFA.t + 0.4) out.push({ art: 'sofa', r: { x0: f.x1 - 0.2 - SOFA.b, y0: f.y1 - 0.1 - SOFA.t, x1: f.x1 - 0.2, y1: f.y1 - 0.1 } });
  } else {
    if (d < tischBox.b || w < tischBox.t) return out;
    const xm = (f.x0 + f.x1) / 2;
    out.push({ art: 'tisch', r: { x0: xm - TISCH.t / 2, y0: f.y0 + UMGANG, x1: xm + TISCH.t / 2, y1: f.y0 + UMGANG + TISCH.b } });
    const rest = d - tischBox.b;
    if (rest >= SOFA.b + 0.4 && w >= SOFA.t + 0.4) out.push({ art: 'sofa', r: { x0: f.x1 - 0.1 - SOFA.t, y0: f.y1 - 0.2 - SOFA.b, x1: f.x1 - 0.1, y1: f.y1 - 0.2 } });
  }
  return out;
}

export interface Moeblierung { moebel: Moebel[]; /** Raum, in den das Doppelbett mit Umgang nicht passt, oder ohne Möbel. */ befund: Befund | null }

/** Möbel eines Raums. `hauptzimmer`: das grösste Zimmer der Wohnung, es bekommt das Doppelbett. */
export function moeblieren(r: Raum, hauptzimmer = false, wo?: string): Moeblierung {
  if (r.art === 'zimmer') {
    const t = groesstes(r.teile);
    const soll = hauptzimmer ? BETT_DOPPEL : BETT_EINZEL;
    let p = bettIn(t, soll, r);
    let befund: Befund | null = null;
    if (!p) {
      befund = {
        regel: hauptzimmer ? 'Doppelbett 1.60 × 2.00 m mit Umgang' : 'Bett 0.90 × 2.00 m mit Umgang', hart: false, ok: false,
        ist: `${r.name} ${(t.x1 - t.x0).toFixed(2)} × ${(t.y1 - t.y0).toFixed(2)} m`, soll: `${(soll.b + 2 * UMGANG).toFixed(2)} × ${(soll.l + UMGANG).toFixed(2)} m frei`, quelle: MOEBEL_QUELLE, wo,
      };
      if (hauptzimmer) p = bettIn(t, BETT_EINZEL, r);
    }
    if (!p) {
      // Nicht einmal das Einzelbett mit Umgang: es steht an der Wand, damit man sieht, wie eng es ist.
      const b: Rechteck = { x0: t.x0, y0: t.y0, x1: t.x0 + Math.min(BETT_EINZEL.b, t.x1 - t.x0), y1: t.y0 + Math.min(BETT_EINZEL.l, t.y1 - t.y0) };
      return { moebel: [{ art: 'bett', r: b }], befund };
    }
    const moebel: Moebel[] = [{ art: 'bett', r: p.bett }];
    // Kein Schrank vor dem Fenster: liegt der freie Streifen am Fussende an der Fassade, bleibt er frei.
    const anFassade = (f: Rechteck) => (r.fassaden.includes('vorn') && Math.abs(f.y1 - t.y1) < 1e-6 && f.y0 > p!.bett.y0) || (r.fassaden.includes('hinten') && Math.abs(f.y0 - t.y0) < 1e-6 && f.y1 < p!.bett.y1)
      || (r.fassaden.includes('ende') && Math.abs(f.x1 - t.x1) < 1e-6 && f.x0 > p!.bett.x0) || (r.fassaden.includes('anfang') && Math.abs(f.x0 - t.x0) < 1e-6 && f.x1 < p!.bett.x1);
    const s = anFassade(p.fuss) ? null : schrankIn(p.fuss, p.bett);
    if (s) moebel.push({ art: 'schrank', r: s });
    return { moebel, befund };
  }
  if (r.art === 'wohnen') {
    const moebel = wohnMoebel(wohnFrei(r));
    return {
      moebel,
      befund: moebel.length ? null : { regel: 'Wohnen/Essen möblierbar', hart: false, ok: false, ist: `${r.name} ohne Platz für Esstisch 1.80 × 0.90 m mit Stuhlzone`, soll: '3.00 × 2.10 m frei ausserhalb der Küche', quelle: MOEBEL_QUELLE, wo },
    };
  }
  return { moebel: [], befund: null };
}

/** Möbel aller Räume einer Wohnung, je Raum in der Reihenfolge von `w.raeume`. */
export function wohnungMoebel(w: Wohnung): Moeblierung[] {
  const zimmer = w.raeume.filter(r => r.art === 'zimmer');
  const haupt = zimmer.length ? zimmer.reduce((a, r) => (r.m2 > a.m2 ? r : a)) : null;
  return w.raeume.map(r => moeblieren(r, r === haupt, w.nr));
}

/** Befunde der Möblierung über das ganze Projekt: ein Befund je Raum, der nicht passt. */
export function moebelBefunde(wohnungen: Wohnung[]): Befund[] {
  return wohnungen.flatMap(w => wohnungMoebel(w).map(m => m.befund).filter((b): b is Befund => !!b));
}

/** Ein Befund für das Projekt: eingehalten, wenn jedes Bett und jeder Esstisch mit Umgang passt. */
export function moebelBefund(wohnungen: Wohnung[]): Befund {
  const b = moebelBefunde(wohnungen);
  return {
    regel: 'Möblierung: Bett und Esstisch mit Umgang', hart: false, ok: !b.length,
    ist: b.length ? `${b.length} ${b.length === 1 ? 'Raum' : 'Räume'} zu eng, z. B. ${b[0].wo}: ${b[0].ist} für ${b[0].regel}` : 'jedes Zimmer und jedes Wohnen möbliert',
    soll: `Doppelbett ${BETT_DOPPEL.b.toFixed(2)} × ${BETT_DOPPEL.l.toFixed(2)} m im grössten Zimmer, ${UMGANG.toFixed(2)} m Umgang`, quelle: MOEBEL_QUELLE,
    wo: b.map(x => x.wo).filter((x, i, a) => a.indexOf(x) === i).join(', ') || undefined,
  };
}
