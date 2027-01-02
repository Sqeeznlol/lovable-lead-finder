/**
 * Die Gliederung einer Fassade, ein Motiv je Haus (Julian, 1. Januar 2027: «warum sehen alle Häuser immer genau gleich langweilig aus wie ein Block»). Zwei
 * gleich grosse Häuser unterscheiden sich im Dorf und in der Stadt selten im Umriss, sondern darin, was zwischen den Fenstern liegt. Das Motiv folgt aus Dach,
 * Höhe und Länge des Hauses (`fassadenbild`), nie aus dem Zufall, und liegt in Farbe und Stoff auf der Wand: keine Fläche, kein Abstand und kein Fenster ändert sich.
 *
 *   laden    niedriges Haus mit Schrägdach: Schiebeläden neben den Fenstern der besonnten Seiten
 *   fasche   Stadthaus mit Schrägdach: jedes Fenster in einer Einfassung
 *   saeule   hohes, kurzes Haus: die Fenster übereinander zu senkrechten Streifen verbunden
 *   band     langes Haus, oder niedrig mit Flachdach: die Fenster nebeneinander zu Bändern verbunden
 *   ruhig    der kleinere Teil eines gegliederten Hauses: er hat schon seinen eigenen Stoff
 *
 * Dazu an jedem Haus das Feld um die Haustür, und an Häusern ab 24 m Länge die Zone des Treppenhauses als eigener Ton über alle Geschosse: sie teilt die lange
 * Fassade in Abschnitte, dort, wo das Haus wirklich geteilt ist. Ansicht, Axonometrie, 3D-Modell, Planset und Bericht malen diese eine Liste. Alles Annahme.
 */
import { hellerTon, imSchatten, mischTon, type Kleid, type Ton } from './kleid';
import type { Ansicht, AnsichtRechteck } from './ansicht';
import type { Haus } from './typen';

export type ZierArt = 'laden' | 'fasche' | 'saeule' | 'band' | 'turm' | 'eingang';
export interface Zier extends AnsichtRechteck { art: ZierArt }

/** Die Töne der Gliederung, aus dem Kleid gemischt. */
export function zierTon(k: Kleid, art: ZierArt | 'attika'): Ton {
  const t = k.toene, hell = (t.wand[0] + t.wand[1] + t.wand[2]) / 3 > 200;
  switch (art) {
    case 'laden': return k.stoff === 'holz' ? t.rahmen : t.tuer;
    case 'fasche': return hell ? mischTon(t.feld, t.wand) : hellerTon(t.wand, 0.5);
    case 'saeule': case 'band': return t.feld;
    case 'turm': return mischTon(t.feld, t.wand);
    case 'eingang': return imSchatten(t.tuer, 0.86);
    // Das zurückversetzte Geschoss in Holz, auf dem Haus aus Holz oder Klinker in Blech.
    case 'attika': return k.stoff === 'putz' ? t.loggia : hellerTon(t.blech, 0.2);
  }
}

const EINFASSUNG = 0.15, STOREN = 0.2;
/** Ab dieser Länge ist die Zone des Treppenhauses abgesetzt, Meter; so weit liegen zwei Fenster höchstens auseinander, die ein Band verbindet. */
const ABSCHNITT_AB = 24, BAND_BIS = 3.4, SAEULE_BIS = 1.7;
/** Niedriger ist es kein Band, sondern ein Fleck neben dem Fenster eines Bads (2. Januar 2027), Meter. */
const BAND_HOCH = 1.3;

/** Was an dieser Fassade zu malen ist, unter den Fenstern. */
export function zierVon(a: Pick<Ansicht, 'seite' | 'richtung' | 'breite' | 'geschosse' | 'fenster' | 'loggien' | 'balkone' | 'eingaenge' | 'eg' | 'sockelgeschoss' | 'treppenfelder'>, h: Haus, k: Kleid): Zier[] {
  const aus: Zier[] = [], laengs = a.seite === 'vorn' || a.seite === 'hinten', wohn = a.fenster.filter(f => !f.treppe && f.z0 > a.eg - 0.05);
  const stoesst = (q: AnsichtRechteck, r: AnsichtRechteck, d = 0.02) => q.u0 < r.u1 - d && q.u1 > r.u0 + d && q.z0 < r.z1 - d && q.z1 > r.z0 + d;
  const wandVon = (z0: number, z1: number) => a.geschosse.filter(g => !g.keller && g.z0 < z1 - 0.05 && g.z1 > z0 + 0.05);
  const voll = a.balkone?.filter(b => !b.profil) ?? [];
  /** Ganz auf der Wand und neben jeder Öffnung, ausser den genannten. */
  const frei = (q: AnsichtRechteck, ausser: AnsichtRechteck[] = []) => wandVon(q.z0, q.z1).every(g => q.u0 > g.u0 + 0.1 && q.u1 < g.u1 - 0.1) && ![...a.fenster, ...a.loggien, ...a.eingaenge.map(e => ({ ...e.vordach, z0: e.z0 })), ...voll.map(b => ({ ...b, z1: b.gelaender }))].some(r => !ausser.includes(r) && stoesst(q, r));
  // ---- Die Zone des Treppenhauses in einer langen Fassade: ihre Ränder gehen durch keine Öffnung.
  if (laengs && a.breite > ABSCHNITT_AB) {
    const g = h.grundrisse.find(x => x.geschoss.art === 'voll'), hoch = a.geschosse.filter(x => !x.zurueck && !x.keller && x.z0 >= a.eg - 0.05);
    for (const c of g?.kerne ?? []) {
      const [x0, x1] = [c.rahmen.x0 - 0.12, c.rahmen.x1 + 0.12], [u0, u1] = a.seite === 'hinten' ? [a.breite - x1, a.breite - x0] : [x0, x1];
      const q = { u0, u1, z0: a.sockelgeschoss ?? a.eg, z1: Math.max(...hoch.map(x => x.z1)) };
      if (![...a.fenster, ...a.loggien, ...voll].some(r => r.z1 > q.z0 + 0.05 && [u0, u1].some(u => u > r.u0 - 0.1 && u < r.u1 + 0.1))) aus.push({ art: 'turm', ...q });
    }
  }
  // ---- Das Feld um die Haustür, so breit wie das Vordach, neben den Fenstern.
  for (const e of a.eingaenge) {
    const m = (e.u0 + e.u1) / 2, [l, r] = a.fenster.filter(f => f.z0 < e.vordach.z0 && f.z1 > e.z0).reduce(([p, q], f) => [f.u1 < m ? Math.max(p, f.u1 + 0.12) : p, f.u0 > m ? Math.min(q, f.u0 - 0.12) : q], [Math.max(0.12, e.vordach.u0), Math.min(a.breite - 0.12, e.vordach.u1)]);
    if (l < e.u0 - 0.05 || r > e.u1 + 0.05) aus.push({ art: 'eingang', u0: Math.min(l, e.u0), u1: Math.max(r, e.u1), z0: e.z0, z1: e.vordach.z0 });
  }
  const bild = k.bild ?? 'ruhig';
  if (bild === 'band') for (const g of a.geschosse) {
    const reihe = wohn.filter(f => f.z0 >= g.z0 - 0.02 && f.z1 <= g.z1 + 0.02).sort((p, q) => p.u0 - q.u0);
    reihe.slice(1).forEach((f, i) => { const v = reihe[i], q = { u0: v.u1, u1: f.u0, z0: Math.max(v.z0, f.z0), z1: Math.min(v.z1, f.z1) + STOREN }; if (q.u1 - q.u0 > 0.15 && q.u1 - q.u0 < BAND_BIS && q.z1 - q.z0 > BAND_HOCH && Math.abs(v.z1 - f.z1) < 0.05 && frei(q, [v, f])) aus.push({ art: 'band', ...q }); });
  }
  if (bild === 'saeule') for (const f of wohn) {
    const unter = wohn.filter(x => x !== f && Math.abs(x.u0 - f.u0) < 0.06 && Math.abs(x.u1 - f.u1) < 0.06 && x.z1 < f.z0 + 0.01).sort((p, q) => q.z1 - p.z1)[0], q = unter && { u0: f.u0, u1: f.u1, z0: unter.z1 + STOREN, z1: f.z0 };
    if (q && q.z1 - q.z0 > 0.05 && q.z1 - q.z0 < SAEULE_BIS && !(a.sockelgeschoss != null && unter.z1 < a.sockelgeschoss && f.z0 >= a.sockelgeschoss - 0.05) && frei(q, [f, unter])) aus.push({ art: 'saeule', ...q });
  }
  if (bild === 'fasche') for (const f of wohn) {
    const q = { u0: f.u0 - EINFASSUNG, u1: f.u1 + EINFASSUNG, z0: f.raumhoch ? f.z0 : f.z0 - EINFASSUNG, z1: f.z1 + STOREN + EINFASSUNG - 0.05 };
    if (!f.tuer && frei(q, [f])) aus.push({ art: 'fasche', ...q });
  }
  if (bild === 'laden' && !/Nord/.test(a.richtung)) {
    // Läden hängen beidseits, und nur an einer Fassade, wo mindestens zwei Drittel der Fenster so Platz haben: ein einzelner oder einseitiger Laden sieht aus wie
    // vergessen (2. Januar 2027, an den Bildern gesehen).
    const fs = wohn.filter(f => (f.raum === 'zimmer' || f.raum === 'wohnen') && f.u1 - f.u0 <= 1.85 && !f.tuer), paare: Zier[][] = [];
    for (const f of fs) {
      const w = (f.u1 - f.u0) / 2, paar = [{ u0: f.u0 - w, u1: f.u0 }, { u0: f.u1, u1: f.u1 + w }].map(x => ({ art: 'laden' as const, ...x, z0: f.z0, z1: f.z1 }));
      if (paar.every(q => frei(q, [f]) && ![...aus, ...paare.flat()].some(x => stoesst(q, x)))) paare.push(paar);
    }
    if (paare.length >= (2 / 3) * fs.length - 1e-9) aus.push(...paare.flat());
  }
  return aus;
}

/** Die Gliederung ohne die Öffnungen davor, als Rechtecke: so liegt sie im 3D-Modell auf der Wand. */
export function zierTafeln(q: AnsichtRechteck, loecher: AnsichtRechteck[]): AnsichtRechteck[] {
  return loecher.reduce<AnsichtRechteck[]>((l, w) => l.flatMap(r => {
    if (w.u1 <= r.u0 + 1e-4 || w.u0 >= r.u1 - 1e-4 || w.z1 <= r.z0 + 1e-4 || w.z0 >= r.z1 - 1e-4) return [r];
    const a = Math.max(r.u0, w.u0), b = Math.min(r.u1, w.u1);
    return [{ ...r, u1: a }, { ...r, u0: b }, { ...r, u0: a, u1: b, z1: w.z0 }, { ...r, u0: a, u1: b, z0: w.z1 }].filter(x => x.u1 - x.u0 > 0.02 && x.z1 - x.z0 > 0.02);
  }), [q]);
}
