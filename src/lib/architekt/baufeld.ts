/**
 * Das Baufeld: was vom Grundstück bleibt, wenn jeder Abstand eingehalten
 * ist (Stufe 2 des Smart-Architekten, docs/smart-architekt.md).
 *
 * Jede Strecke der Grenze bekommt ihren eigenen Abstand:
 *
 *   an der Strasse   die Verkehrsbaulinie, wo eine steht (sie tritt an die
 *                    Stelle des Abstands, § 264 PBG); sonst 6 m zu Strassen
 *                    und Plätzen, 3.5 m zu Wegen (§ 265 PBG), wenn die
 *                    Bauordnung nichts anderes sagt
 *   zum Nachbarn     der Grundabstand der Bauordnung, dazu der
 *                    Mehrlängenzuschlag der Fassade, die dieser Grenze
 *                    zugewandt ist, mindestens 3.5 m (§ 270 PBG)
 *
 * Ob eine Strecke an der Strasse liegt, sagt die Bodenbedeckung der
 * Amtlichen Vermessung einen halben Meter vor der Grenze: die Liegenschaft
 * selbst trägt keine Art. An den fünf Prüffällen trifft das genau die
 * Strecken zur Strassenparzelle (gemessen am 18. Dezember 2026).
 *
 * Der Abstand ist die kürzeste Entfernung, radial über die Ecken (§ 22
 * ABV). Der Mehrlängenzuschlag wird hier ebenfalls radial gerechnet,
 * obwohl er über die Gebäudeecken ausser Ansatz fällt (§ 23 Abs. 2 ABV):
 * das Baufeld ist an den Ecken darum eine Spur zu klein, nie zu gross.
 */
import {
  abstandPunktStrecke, enthaelt, flaecheMass, gemeinsam, kanten, mitAbstand, ohne, rahmen, ringUmfang, streifen, vereint, zusammenlegen,
  type Flaeche, type Punkt, type Ring, type Sperre,
} from '@/lib/architekt/geometrie';
import { ringDuenner } from '@/lib/architekt/lage';
import type { Abzug, Baufeld, Baulinie, Baurecht, Boden, Grenzstueck, Herkunft, Lage, Mehrlaenge, Parzelle } from '@/lib/architekt/typen';

/** Kantonaler Mindestabstand zum Nachbarn, Meter (§ 270 Abs. 1 PBG, in beiden Fassungen gleich). */
export const MINDESTABSTAND = 3.5;
/** So fein wird die Grenze zerlegt, bevor jedes Stück seine Art bekommt, Meter. */
const STUECK = 2;
/** So weit vor der Grenze wird die Bodenbedeckung gelesen, Meter. */
const VOR_DER_GRENZE = 0.5;
/** So weit hinter der Strassengrenze wird eine Verkehrsbaulinie auf dem Grundstück noch gesucht, Meter. */
const HINTER_BAULINIE = 40;
/** So weit vor der Strassengrenze, im Strassenraum, gilt eine Verkehrsbaulinie noch für das Grundstück dahinter, Meter. */
const VOR_GRUNDSTUECK = 6;
/**
 * So genau folgt die Rechnung dem Umriss, Meter. Der Kanton liefert Bögen als Sehnen von rund einem Meter; jede
 * Sehne wäre ein eigener Schnitt (eine Grenze aus 397 Sehnen brauchte 34 Sekunden, gemessen am 18. Dezember 2026).
 */
const UMRISS_GENAU = 0.02;
/** Kleinere Reste sind kein Baufeld, m²: sie entstehen, wo zwei Sperren sich fast berühren. */
const KLEINSTES_FELD = 1;

/** Das Haus, für das der Abstand gilt: seine Richtung und die Längen seiner Fassaden. */
export interface Haus {
  /** Richtung der Längsseite, 0 = Ost, Bogenmass. */
  richtung: number;
  laenge: number;
  tiefe: number;
  /** Höhe der Fassade über Boden, Meter: über 12 m wächst der kantonale Mindestabstand (§ 270 Abs. 2 PBG). */
  hoehe?: number;
  /** Wohin die Hauptwohnseite schaut (Richtung ihrer Aussennormalen, Bogenmass): dort gilt der grosse Grundabstand. */
  hauptseite?: number;
}

export interface BaufeldWahl {
  /** Nummern von Nachbarparzellen, die zum Grundstück gehören (gemeinsames Projekt). */
  dazu?: string[];
  haus?: Haus;
}

const m = (n: number) => `${(Math.round(n * 10) / 10).toLocaleString('de-CH')} m`;
const KANTON: Herkunft = { art: 'amtlich', quelle: '§ 270 Abs. 1 PBG' };

/** Die Regel zum Mehrlängenzuschlag, die für ein Gebäude dieser Höhe gilt: die mit der höchsten Schwelle, die es erreicht. */
export function mehrlaengeFuer(recht: Pick<Baurecht, 'mehrlaenge'>, hoehe: number | null | undefined): Mehrlaenge | null {
  const gilt = recht.mehrlaenge.filter(r => r.abHoehe == null || (hoehe != null && (r.hoeher ? hoehe > r.abHoehe + 1e-9 : hoehe >= r.abHoehe - 1e-9)));
  return gilt.sort((x, y) => (y.abHoehe ?? -1) - (x.abHoehe ?? -1) || Number(!!y.hoeher) - Number(!!x.hoeher))[0] ?? null;
}

/** Der Zuschlag für eine Fassade dieser Länge an einem Gebäude dieser Höhe, Meter. */
export function mehrlaengenzuschlag(recht: Pick<Baurecht, 'mehrlaenge'>, fassade: number, hoehe?: number | null): number {
  const ml = mehrlaengeFuer(recht, hoehe);
  if (!ml) return 0;
  const z = Math.max(0, fassade - ml.ab) * ml.anteil;
  return ml.zuschlagHoechstens != null ? Math.min(z, ml.zuschlagHoechstens) : z;
}

/** Grenzabstand zum Nachbarn für eine Fassade dieser Länge: Grundabstand und Zuschlag, höchstens das Höchstmass, mindestens 3.5 m. */
export function grenzabstand(recht: Pick<Baurecht, 'grundabstand' | 'grundabstandGross' | 'mehrlaenge'>, fassade: number, o: { gross?: boolean; hoehe?: number | null; grund?: number } = {}): number {
  const grund = o.grund ?? (o.gross && recht.grundabstandGross ? recht.grundabstandGross.wert : recht.grundabstand.wert);
  const mit = grund + mehrlaengenzuschlag(recht, fassade, o.hoehe);
  const deckel = mehrlaengeFuer(recht, o.hoehe)?.hoechstens;
  return Math.max(MINDESTABSTAND, deckel != null ? Math.min(mit, Math.max(deckel, grund)) : mit);
}

/** Die Parzellen des Grundstücks: die eigene und die dazugenommenen Nachbarn. */
export function grundstueckParzellen(lage: Lage, dazu: string[] = []): Parzelle[] {
  return [lage.parzelle, ...lage.nachbarn.filter(n => dazu.includes(n.nummer))];
}

interface Roh { a: Punkt; b: Punkt; laenge: number; mitte: Punkt; aussen: Punkt; richtung: number }

/** Die Grenze in Stücken von höchstens `STUECK` Metern, mit der Richtung nach aussen. */
function zerlegen(f: Flaeche): Roh[] {
  const out: Roh[] = [];
  // Aussenringe laufen gegen, Löcher im Uhrzeigersinn: rechts der Laufrichtung liegt immer, was nicht zum Grundstück gehört.
  for (const v of f) for (const r of v) for (const k of kanten(r)) {
    if (k.laenge < 1e-6) continue;
    const n = Math.max(1, Math.ceil(k.laenge / STUECK));
    const aussen: Punkt = [(k.b[1] - k.a[1]) / k.laenge, -(k.b[0] - k.a[0]) / k.laenge];
    for (let i = 0; i < n; i++) {
      const a: Punkt = [k.a[0] + ((k.b[0] - k.a[0]) * i) / n, k.a[1] + ((k.b[1] - k.a[1]) * i) / n];
      const b: Punkt = [k.a[0] + ((k.b[0] - k.a[0]) * (i + 1)) / n, k.a[1] + ((k.b[1] - k.a[1]) * (i + 1)) / n];
      out.push({ a, b, laenge: k.laenge / n, mitte: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], aussen, richtung: k.richtung });
    }
  }
  return out;
}

const STRASSENRAUM = new Set<Boden['art']>(['strasse', 'trottoir', 'verkehrsinsel']);

/** Schneller Vortest mit dem Umrechteck, dann genau. */
function finder<T>(dinge: T[], umriss: (t: T) => Flaeche): (p: Punkt) => T | null {
  const mit = dinge.map(t => ({ t, f: umriss(t), r: rahmen(umriss(t)) }));
  return p => mit.find(x => p[0] >= x.r[0] && p[0] <= x.r[2] && p[1] >= x.r[1] && p[1] <= x.r[3] && enthaelt(x.f, p))?.t ?? null;
}

/**
 * Der nächste Punkt der Linie, sein Abstand und die Seite, auf der der gefragte Punkt liegt (+1 links der
 * Laufrichtung). Null, wenn die Linie am Punkt vorbei schon zu Ende ist: dann liegt er nicht neben ihr.
 */
function naechst(p: Punkt, linie: Punkt[], lieber?: Punkt): { d: number; fuss: Punkt; seite: 1 | -1; entlang: Punkt } | null {
  let best: { d: number; fuss: Punkt; seite: 1 | -1; entlang: Punkt; ende: boolean } | null = null;
  for (let i = 0; i + 1 < linie.length; i++) {
    const a = linie[i], b = linie[i + 1];
    const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
    if (l2 < 1e-9) continue;
    const frei = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2;
    const t = Math.max(0, Math.min(1, frei));
    const fuss: Punkt = [a[0] + t * dx, a[1] + t * dy];
    const d = Math.hypot(p[0] - fuss[0], p[1] - fuss[1]);
    // Über das Ende der ganzen Linie hinaus (mehr als einen Meter): der Punkt liegt nicht mehr neben ihr.
    const l = Math.sqrt(l2);
    const ende = (i === 0 && frei * l < -1) || (i === linie.length - 2 && (frei - 1) * l > 1);
    // Liegt ein Knick der Linie am nächsten, sind zwei Strecken gleich nah: dann zählt die, die eher in der gewünschten Richtung läuft.
    const gleich = !!best && !!lieber && Math.abs(d - best.d) < 1e-6
      && Math.abs((dx * lieber[0] + dy * lieber[1]) / l) > Math.abs(best.entlang[0] * lieber[0] + best.entlang[1] * lieber[1]) + 1e-9;
    if (!best || d < best.d - 1e-6 || gleich) best = { d, fuss, seite: dx * (p[1] - a[1]) - dy * (p[0] - a[0]) >= 0 ? 1 : -1, entlang: [dx / l, dy / l], ende };
  }
  return best && !best.ende ? best : null;
}

/**
 * Auf welcher Seite einer Verkehrsbaulinie die Strasse liegt: +1 links der
 * Laufrichtung, -1 rechts, 0 nicht erkennbar. Gemessen an der
 * Bodenbedeckung beidseits der Linie, nicht aus der Angabe «Wirkseite»
 * gelesen: so stimmt es auch, wenn eine Linie anders erfasst ist.
 */
export function strassenseite(linie: Punkt[], imStrassenraum: (p: Punkt) => boolean, weiten: number[] = [2, 5, 9]): -1 | 0 | 1 {
  let links = 0, rechts = 0;
  for (let i = 0; i + 1 < linie.length; i++) {
    const a = linie[i], b = linie[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 0.5) continue;
    const nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l;
    for (const t of [0.25, 0.5, 0.75]) for (const d of weiten) {
      const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
      if (imStrassenraum([x + nx * d, y + ny * d])) links += l;
      if (imStrassenraum([x - nx * d, y - ny * d])) rechts += l;
    }
  }
  if (links === rechts) return 0;
  return links > rechts ? 1 : -1;
}

/** Der Raum zwischen einer Linie und allem, was auf einer Seite von ihr liegt, als Flächen zum Abziehen. */
function hinterLinie(linie: Punkt[], seite: 1 | -1, weit: number): Flaeche[] {
  const teile: Flaeche[] = [];
  let vorher: Punkt | null = null;
  for (let i = 0; i + 1 < linie.length; i++) {
    const a = linie[i], b = linie[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 1e-6) continue;
    const n: Punkt = [(-(b[1] - a[1]) / l) * seite * weit, ((b[0] - a[0]) / l) * seite * weit];
    teile.push([[ringAus([a, b, [b[0] + n[0], b[1] + n[1]], [a[0] + n[0], a[1] + n[1]]])]]);
    // An einem Knick nach aussen bleibt zwischen den beiden Rechtecken ein Drachenviereck offen, bis dorthin, wo sich
    // ihre Aussenkanten schneiden. (Mit einem Dreieck blieb an der Strassenecke ein Stück Baufeld vor der Linie stehen.)
    if (vorher) {
      const mal = (weit * weit) / Math.max(weit * weit + vorher[0] * n[0] + vorher[1] * n[1], (weit * weit) / 3);
      teile.push([[ringAus([a, [a[0] + vorher[0], a[1] + vorher[1]], [a[0] + (vorher[0] + n[0]) * mal, a[1] + (vorher[1] + n[1]) * mal], [a[0] + n[0], a[1] + n[1]]])]]);
    }
    vorher = n;
  }
  return teile.filter(t => t[0][0].length >= 3);
}
function ringAus(p: Punkt[]): Ring {
  let s = 0;
  for (let i = 0; i < p.length; i++) s += p[i][0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * p[i][1];
  if (Math.abs(s) < 1e-9) return [];
  return s > 0 ? p : [...p].reverse();
}

/**
 * Linien, die an ihren Enden aneinanderstossen und die Strasse auf derselben Seite haben, zu einer: der Kanton führt
 * die Baulinie jeder Strasse als eigene Linie, und an der Strassenecke bliebe zwischen zweien das Eckstück offen.
 */
function verbinden<T extends { linie: Punkt[] }>(linien: { b: T; seite: 1 | -1 }[]): { b: T; seite: 1 | -1 }[] {
  const out = linien.map(l => ({ b: { ...l.b, linie: [...l.b.linie] }, seite: l.seite }));
  const nah = (p: Punkt, q: Punkt) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.5;
  for (let weiter = true; weiter;) {
    weiter = false;
    paare: for (let i = 0; i < out.length; i++) for (let j = 0; j < out.length; j++) {
      if (i === j) continue;
      const x = out[i], y = out[j];
      const ende = x.b.linie[x.b.linie.length - 1];
      for (const gedreht of [false, true]) {
        const linie = gedreht ? [...y.b.linie].reverse() : y.b.linie;
        if (!nah(ende, linie[0]) || (gedreht ? -y.seite : y.seite) !== x.seite) continue;
        x.b.linie = [...x.b.linie, ...linie.slice(1)];
        out.splice(j, 1);
        weiter = true;
        break paare;
      }
    }
  }
  return out;
}

/** Läuft die Linie über das Grundstück? Geprüft entlang der Strecke, nicht nur an den Stützpunkten. */
function quert(linie: Punkt[], grundstueck: Flaeche): boolean {
  for (let i = 0; i + 1 < linie.length; i++) {
    const a = linie[i], b = linie[i + 1], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])));
    for (let k = 0; k <= n; k++) if (enthaelt(grundstueck, [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n])) return true;
  }
  return false;
}

/**
 * Auf welcher Seite einer Abstandslinie ihr Wald oder ihr Gewässer liegt (+1 links der Laufrichtung) und wie weit
 * es von ihr entfernt ist. Gemessen am Abstand, nicht an Proben in fester Weite: die Waldabstandslinie liegt in der
 * Regel 30 m vor dem Wald (§ 66 Abs. 2 PBG), Proben bis 9 m erreichten ihn nie.
 */
function seiteZu(linie: Punkt[], ziel: Punkt[][]): { seite: -1 | 0 | 1; weit: number } {
  const abstand = (p: Punkt): number => {
    let d = Infinity;
    for (const z of ziel) for (let i = 0; i + 1 < z.length; i++) d = Math.min(d, abstandPunktStrecke(p, z[i], z[i + 1]));
    return d;
  };
  let links = 0, rechts = 0, weit = 0;
  for (let i = 0; i + 1 < linie.length; i++) {
    const a = linie[i], b = linie[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 0.5) continue;
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l;
    const dl = abstand([mx + nx, my + ny]), dr = abstand([mx - nx, my - ny]);
    if (!Number.isFinite(dl) || Math.abs(dl - dr) < 0.2) continue;
    if (dl < dr) links += l; else rechts += l;
    weit = Math.max(weit, Math.min(dl, dr) + 1);
  }
  return { seite: links === rechts ? 0 : links > rechts ? 1 : -1, weit };
}
const raender = (boden: Boden[]): Punkt[][] => boden.flatMap(b => b.umriss.flatMap(v => v.map(r => [...r, r[0]])));

/** Stücke, die in einer Geraden liegen und denselben Abstand tragen, zu einer Strecke: weniger Schnitte, dasselbe Ergebnis. */
function zusammenfassen(stuecke: Grenzstueck[]): Sperre[] {
  const out: Sperre[] = [];
  for (const s of stuecke) {
    if (s.abstand <= 0) continue;
    const v = out[out.length - 1];
    const gerade = v && Math.hypot(v.b[0] - s.a[0], v.b[1] - s.a[1]) < 1e-6 && v.abstand === s.abstand
      && Math.abs(Math.sin(Math.atan2(v.b[1] - v.a[1], v.b[0] - v.a[0]) - Math.atan2(s.b[1] - s.a[1], s.b[0] - s.a[0]))) < 1e-4;
    if (gerade) v.b = s.b; else out.push({ a: s.a, b: s.b, abstand: s.abstand });
  }
  return out;
}

/**
 * Was am Grundstück feststeht, bevor ein Haus gewählt ist: woran jedes Stück der Grenze liegt, und was Baulinien,
 * Strassenabstand, Gewässerraum und Wald wegnehmen. Die Suche nach dem Haus fragt das Baufeld dutzende Male mit
 * anderen Fassadenlängen ab; dieser Teil wird dafür nur einmal gerechnet.
 */
export interface Vorbereitet {
  fuer(haus?: Haus): Baufeld;
  /** Wie weit ein Punkt hinter der Bauflucht liegt (Baulinie, sonst Strassen- oder Wegabstand), Meter; unendlich ohne Strasse. */
  hinterFlucht(p: Punkt): number;
}

export function baufeld(lage: Lage, recht: Baurecht, wahl: BaufeldWahl = {}): Baufeld {
  return baufeldVorbereiten(lage, recht, wahl.dazu).fuer(wahl.haus);
}

export function baufeldVorbereiten(lage: Lage, recht: Baurecht, dazu: string[] = []): Vorbereitet {
  const offen: string[] = [...lage.luecken];
  if (!lage.boden.length) offen.push('Ohne Bodenbedeckung ist nicht erkennbar, welche Grenze an der Strasse liegt: Baulinie und Strassenabstand sind im Baufeld nicht abgezogen, jede Grenze trägt den Abstand zum Nachbarn.');
  const parzellen = grundstueckParzellen(lage, dazu);
  const grundstueck = parzellen.length === 1 ? parzellen[0].umriss : zusammenlegen(parzellen.map(p => p.umriss));
  const grundstueckM2 = flaecheMass(grundstueck);

  const eigene = new Set(parzellen.map(p => p.nummer));
  const strassenraum = finder(lage.boden.filter(b => STRASSENRAUM.has(b.art)), b => b.umriss);
  const wege = finder(lage.boden.filter(b => b.art === 'weg'), b => b.umriss);
  const nachbarAm = finder(lage.nachbarn.filter(n => !eigene.has(n.nummer)), n => n.umriss);

  // ---- Verkehrsbaulinien und ihre Strassenseite
  const einzeln: { b: Baulinie; seite: 1 | -1 }[] = [];
  for (const b of lage.baulinien) {
    if (!b.verkehr) continue;
    // Erst nahe suchen; liegt die Linie weit hinter der Fahrbahn (Vorgärten, Parkstreifen), auch weiter weg.
    // Misst auch das nichts, gilt die Seite, die der Kanton zur Linie nennt (an 18 von 18 Linien der Prüffälle stimmt sie mit der Messung überein).
    const seite = strassenseite(b.linie, p => !!strassenraum(p)) || strassenseite(b.linie, p => !!strassenraum(p), [14, 20, 28]) || (b.wirkseite === 'links' ? 1 : -1);
    einzeln.push({ b, seite });
  }
  const linien = verbinden(einzeln);
  if (lage.baulinien.some(b => !b.verkehr && quert(b.linie, grundstueck))) {
    offen.push('Auf dem Grundstück liegt eine Baulinie, die nicht dem Verkehr dient (Gewässer, Versorgung): sie ist nicht eingerechnet.');
  }

  // ---- jedes Stück der Grenze: woran es liegt
  // Eine Verkehrsbaulinie gilt für ein Strassenstück, wenn sie neben ihm herläuft und entweder auf dem Grundstück
  // liegt (dann wird zwischen ihr und der Strasse nicht gebaut) oder vor ihm im Strassenraum (dann liegt das
  // Grundstück ganz hinter ihr). Die Baulinie der anderen Strassenseite läuft auch nebenher: von ihr aus liegt
  // unsere Grenze auf der Strassenseite, sie selbst aber nicht auf unserem Grundstück. Sie gilt für uns nicht
  // (am 18. Dezember sperrte sie an der Dietlikerstrasse 50 drei Viertel der Parzelle).
  const umriss: Flaeche = grundstueck.map(v => v.map((r, i) => {
    const d = ringDuenner(r, UMRISS_GENAU);
    return d.length >= 3 ? d : r;
  }));
  const roh = zerlegen(umriss);
  // Woran ein Stück liegt, sagt die Bodenbedeckung einen halben Meter davor. An einer Strassenparzelle liegt dort
  // aber nicht überall Fahrbahn (Rabatte, Böschung, Parkfeld): die Front zerfiel in Strasse und Nachbar im Wechsel
  // (Bülach mit Parzelle 2703, 18. Dezember 2026). Darum entscheidet je Nachbarparzelle die Mehrheit ihrer Länge.
  const davor = roh.map(r => {
    const vor: Punkt = [r.mitte[0] + r.aussen[0] * VOR_DER_GRENZE, r.mitte[1] + r.aussen[1] * VOR_DER_GRENZE];
    return {
      an: strassenraum(vor) ? 'strasse' as const : wege(vor) ? 'weg' as const : 'nachbar' as const,
      nachbar: nachbarAm([r.mitte[0] + r.aussen[0] * 0.3, r.mitte[1] + r.aussen[1] * 0.3])?.nummer ?? null,
    };
  });
  const jeNachbar = new Map<string, { strasse: number; weg: number; nachbar: number }>();
  davor.forEach((x, i) => {
    if (!x.nachbar) return;
    const z = jeNachbar.get(x.nachbar) ?? { strasse: 0, weg: 0, nachbar: 0 };
    z[x.an] += roh[i].laenge;
    jeNachbar.set(x.nachbar, z);
  });
  const mehrheit = (nr: string | null, an: 'strasse' | 'weg' | 'nachbar') => {
    const z = nr ? jeNachbar.get(nr) : null;
    if (!z) return an;
    const summe = z.strasse + z.weg + z.nachbar;
    if (z.strasse + z.weg < summe / 2) return 'nachbar' as const;
    return z.strasse >= z.weg ? 'strasse' as const : 'weg' as const;
  };
  const art = roh.map((r, i) => {
    const an = mehrheit(davor[i].nachbar, davor[i].an);
    let linie: { nr: number; d: number; schneiden: boolean } | null = null;
    if (an !== 'nachbar') linien.forEach((l, nr) => {
      const n = naechst(r.mitte, l.b.linie, [r.b[0] - r.a[0], r.b[1] - r.a[1]]);
      if (!n || n.d > HINTER_BAULINIE) return;
      // Die Linie muss neben dem Stück herlaufen. Eine, die quer auf die Grenze zuläuft, gehört zur Querstrasse.
      if (Math.abs(n.entlang[0] * (r.b[0] - r.a[0]) + n.entlang[1] * (r.b[1] - r.a[1])) < 0.5 * Math.hypot(r.b[0] - r.a[0], r.b[1] - r.a[1])) return;
      const strassenseitig = n.seite === l.seite || n.d < 0.05;
      if (strassenseitig) {
        // Zur Linie hin muss es über das eigene Grundstück gehen: sonst ist es die der anderen Strassenseite. Geprüft
        // gleich hinter der Grenze, nicht am Fusspunkt: der liegt am Ende der Front oft schon beim Nachbarn.
        const t = Math.min(0.3, n.d / 2) / Math.max(n.d, 1e-9);
        if (n.d >= 0.05 && !enthaelt(grundstueck, [r.mitte[0] + (n.fuss[0] - r.mitte[0]) * t, r.mitte[1] + (n.fuss[1] - r.mitte[1]) * t])) return;
      } else if (n.d > VOR_GRUNDSTUECK || enthaelt(grundstueck, n.fuss)) return;
      const tief = strassenseitig ? n.d : 0;
      if (!linie || tief < linie.d) linie = { nr, d: tief, schneiden: strassenseitig && n.d >= 0.05 };
    });
    return { an, nachbar: davor[i].nachbar, linie: linie as { nr: number; d: number; schneiden: boolean } | null };
  });

  // Wie weit die Bauflucht an jedem Strassenstück hinter der Grenze liegt: die Baulinie, sonst der Strassen- oder Wegabstand.
  const flucht = roh.map((r, i) => art[i].an === 'nachbar' ? null
    : { r, tief: art[i].linie?.d ?? (recht.bauweise ? 0 : art[i].an === 'strasse' ? recht.strasse.wert : recht.weg.wert) });
  const fluchten = flucht.filter((x): x is NonNullable<typeof x> => !!x);
  const hinterFlucht = (p: Punkt): number => Math.min(Infinity, ...fluchten.map(x => abstandPunktStrecke(p, x.r.a, x.r.b) - x.tief));

  // ---- was feststeht: Strassenstücke, Baulinien, Gewässer, Wald
  const strassenstueck = (r: Roh, i: number): Grenzstueck => {
    const { an, nachbar, linie } = art[i];
    const basis = { a: r.a, b: r.b, laenge: r.laenge, art: an, nachbar };
    if (linie != null) return { ...basis, baulinie: true, abstand: 0, grund: 'Verkehrsbaulinie tritt an die Stelle des Abstands',
      herkunft: { art: 'amtlich', quelle: '§ 264 PBG; Baulinien im ÖREB-Kataster' } };
    // Quartiererhaltungszone: gebaut wird auf die vorherrschende Bauflucht, ohne Strassenabstand (BZO Zürich Art. 24o Abs. 6).
    if (recht.bauweise) return { ...basis, baulinie: false, abstand: 0, grund: 'auf die Bauflucht (an der Strassengrenze angenommen)', herkunft: recht.bauweise.aufFlucht };
    const mass = an === 'strasse' ? recht.strasse : recht.weg;
    return { ...basis, baulinie: false, abstand: mass.wert, grund: `${an === 'strasse' ? 'Strasse' : 'Weg'} ohne Baulinie ${m(mass.wert)}`, herkunft: mass.herkunft };
  };
  const fest: (Grenzstueck | null)[] = roh.map((r, i) => (art[i].an === 'nachbar' ? null : strassenstueck(r, i)));
  // Wie weit jedes Nachbarstück hinter der Bauflucht liegt, hängt nicht vom Haus ab.
  const tiefe = roh.map((r, i) => (art[i].an === 'nachbar' ? hinterFlucht(r.mitte) : 0));
  // Seitlich ist eine Nachbargrenze, die quer zur nächsten Strassenfront steht; was der Front gegenüberliegt, ist rückwärtig.
  const seitlich = roh.map((r, i) => {
    if (art[i].an !== 'nachbar') return false;
    let nah: (typeof fluchten)[number] | null = null, d = Infinity;
    for (const x of fluchten) { const e = abstandPunktStrecke(r.mitte, x.r.a, x.r.b) - x.tief; if (e < d) { d = e; nah = x; } }
    return !!nah && Math.abs(nah.r.aussen[0] * r.aussen[0] + nah.r.aussen[1] * r.aussen[1]) < 0.7;
  });

  const tiefsteNachbar = Math.max(0, ...tiefe.filter((t, i) => art[i].an === 'nachbar' && Number.isFinite(t)));
  // Steht auf der Nachbarparzelle ein Gebäude an diesem Grenzstück (Mitte höchstens 0.5 m von seiner Wand, Gebäude
  // grösstenteils ausserhalb des Grundstücks)? Belegt, dass der Nachbar dort angebaut hat oder anbauen kann.
  const fremdeHaeuser = lage.boden.filter(b => b.art === 'gebaeude').filter(b => {
    const pts = b.umriss.flatMap(v => v[0]);
    return pts.filter(p => !enthaelt(grundstueck, p)).length > pts.length / 2;
  });
  const amHaus = roh.map((r, i) => art[i].an === 'nachbar' && fremdeHaeuser.some(b => b.umriss.some(v => v.some(ring => {
    for (let k = 0; k < ring.length; k++) if (abstandPunktStrecke(r.mitte, ring[k], ring[(k + 1) % ring.length]) <= 0.5) return true;
    return false;
  }))));
  // § 287 lit. c fragt, ob der Nachbar anbauen kann, nicht wo er schon steht: belegt ein Stück die Grenze zu einer
  // Nachbarparzelle, gilt es für die ganze Grenze zu ihr (Schöneggstrasse 18: das Eckstück zu AU1349 ist noch frei).
  const angebauteNachbarn = new Set(roh.flatMap((_, i) => (amHaus[i] && art[i].nachbar ? [art[i].nachbar] : [])));
  const angebaut = roh.map((_, i) => amHaus[i] || (!!art[i].nachbar && angebauteNachbarn.has(art[i].nachbar)));
  const abzuegeFest: Abzug[] = [];
  let rest = grundstueck;
  const schritt = (liste: Abzug[], von: Flaeche, titel: string, herkunft: Herkunft, neu: Flaeche): Flaeche => {
    const weg = flaecheMass(von) - flaecheMass(neu);
    if (weg > 0.05) liste.push({ titel, m2: weg, herkunft });
    return neu;
  };

  // Hinter jeder Baulinie nur so weit sperren, wie die eigene Strassengrenze entfernt ist: weiter reicht ihr Raum auf dem Grundstück nicht.
  const weit = new Map<number, number>();
  for (const x of art) if (x.linie?.schneiden) weit.set(x.linie.nr, Math.max(weit.get(x.linie.nr) ?? 0, x.linie.d));
  if (weit.size) {
    let neu = rest;
    for (const [nr, d] of weit) for (const t of hinterLinie(linien[nr].b.linie, linien[nr].seite, d + 0.5)) neu = ohne(neu, t);
    rest = schritt(abzuegeFest, rest, 'Vor der Verkehrsbaulinie', { art: 'amtlich', quelle: '§§ 96 und 99 PBG; Baulinien im ÖREB-Kataster' }, neu);
  }
  const strasse = fest.filter((g): g is Grenzstueck => !!g && g.abstand > 0);
  if (strasse.length) rest = schritt(abzuegeFest, rest, 'Abstand zu Strassen und Wegen ohne Baulinie', strasse[0].herkunft, mitAbstand(rest, zusammenfassen(strasse)));
  for (const s of lage.sperrflaechen) {
    if (s.art === 'zone') {
      let neu = ohne(rest, s.umriss);
      if (s.abstand) for (const v of s.umriss) for (const r of v) neu = mitAbstand(neu, kanten(r).map(k => ({ a: k.a, b: k.b, abstand: s.abstand! })));
      rest = schritt(abzuegeFest, rest, s.text, { art: 'amtlich', quelle: s.quelle ?? 'Zonenplan' }, neu);
      continue;
    }
    rest = schritt(abzuegeFest, rest, !s.text ? 'Gewässerraum' : /^Gewässerraum/i.test(s.text) ? s.text : `Gewässerraum ${s.text}`, { art: 'amtlich', quelle: 'Gewässerraum im ÖREB-Kataster (Art. 41c GSchV)' }, ohne(rest, s.umriss));
  }
  // Ist kein Gewässerraum festgelegt, gilt der Uferstreifen der Übergangsbestimmungen zur Gewässerschutzverordnung
  // (Änderung vom 4. Mai 2011): beidseits 8 m plus die Breite der Gerinnesohle, über 12 m Breite 20 m; an stehenden
  // Gewässern 8 m, über einer halben Hektare 20 m (§ 213 WsV). Die Breite wird aus der Bodenbedeckung geschätzt
  // (zweimal Fläche durch Umfang), darum als Annahme. Vorher ging an einem Bach ohne Gewässerraum nichts ab.
  // Ausserhalb Zürichs nicht geschätzt: in Schwyz gilt ohne Gewässerraum kein Gewässerabstand (§ 66 Abs. 2 PBG SZ); in Lachen führt der ÖREB-Kataster den Gewässerraum (Parzelle 151 nicht betroffen). Wo er fehlt, gälten die Übergangsbestimmungen der GSchV des Bundes: dann Lücke, nicht null.
  if (!lage.sperrflaechen.length && (lage.kanton ?? 'ZH') === 'ZH') {
    let neu = rest;
    for (const b of lage.boden) {
      if (b.art !== 'gewaesser') continue;
      for (const v of b.umriss) {
        const ring = ringDuenner(v[0], 0.1), umfang = ringUmfang(ring), mass = flaecheMass([v]);
        if (ring.length < 3 || umfang <= 0) continue;
        const sohle = (2 * mass) / umfang;
        // Stehende Gewässer führt der Kanton als «See, Weiher»: 8 m, über einer halben Hektare 20 m.
        const streifen = /see|weiher|steh/i.test(b.text) ? (mass > 5000 ? 20 : 8) : sohle <= 12 ? 8 + sohle : 20;
        neu = mitAbstand(neu, kanten(ring).map(k => ({ a: k.a, b: k.b, abstand: streifen })));
      }
    }
    const vorher = abzuegeFest.length;
    rest = schritt(abzuegeFest, rest, 'Uferstreifen am Gewässer', { art: 'annahme', quelle: 'Annahme: kein Gewässerraum festgelegt, darum der Uferstreifen der Übergangsbestimmungen zur Änderung der Gewässerschutzverordnung vom 4. Mai 2011 (8 m plus Breite der Gerinnesohle, über 12 m Breite 20 m); Breite aus der Bodenbedeckung geschätzt' }, neu);
    if (abzuegeFest.length > vorher) offen.push('Am Grundstück liegt ein Gewässer ohne festgelegten Gewässerraum: Bauten im Uferstreifen bewilligt die Baudirektion (§§ 24 und 130 WsG).');
  }
  // Wald und Gewässer selbst: wo die Vermessung sie führt, steht kein Haus.
  const frei = lage.boden.filter(b => b.art === 'wald' || b.art === 'gewaesser');
  if (frei.length) {
    let neu = rest;
    for (const b of frei) neu = ohne(neu, b.umriss);
    rest = schritt(abzuegeFest, rest, 'Wald und Gewässer', { art: 'amtlich', quelle: 'Bodenbedeckung der Amtlichen Vermessung' }, neu);
  }
  const waldrand = [...raender(lage.boden.filter(b => b.art === 'wald')), ...lage.abstandslinien.filter(x => x.art === 'waldgrenze').map(x => x.linie)];
  const ufer = raender(lage.boden.filter(b => b.art === 'gewaesser'));
  for (const l of lage.abstandslinien) {
    if (l.art === 'waldgrenze') {
      // Ohne Waldabstandslinie gelten 30 m ab der Waldgrenze als vorsichtige Annahme (§ 66 Abs. 2 PBG nennt das Regelmass der Linie).
      if (!lage.abstandslinien.some(x => x.art === 'waldabstand')) {
        rest = schritt(abzuegeFest, rest, '30 m ab der Waldgrenze', { art: 'annahme', quelle: 'Annahme: Regelmass der Waldabstandslinie nach § 66 Abs. 2 PBG; im Zonenplan ist hier keine festgelegt' },
          mitAbstand(rest, l.linie.slice(0, -1).map((p, i) => ({ a: p, b: l.linie[i + 1], abstand: 30 }))));
      }
      continue;
    }
    const wald = l.art === 'waldabstand';
    const { seite, weit } = seiteZu(l.linie, wald ? waldrand : ufer);
    if (seite === 0) {
      if (quert(l.linie, grundstueck)) {
        offen.push(`Eine ${wald ? 'Waldabstandslinie' : 'Gewässerabstandslinie'} quert das Grundstück; auf welcher Seite gebaut werden darf, ist nicht erkennbar: sie ist nicht eingerechnet.`);
      }
      continue;
    }
    // Gesperrt ist der Raum zwischen der Linie und ihrem Wald oder Gewässer, nicht weiter: die Linie des anderen
    // Ufers reichte sonst über den Bach hinweg ins Bauland dieser Seite.
    let neu = rest;
    for (const t of hinterLinie(l.linie, seite, Math.min(60, weit))) neu = ohne(neu, t);
    rest = schritt(abzuegeFest, rest, wald ? 'Vor der Waldabstandslinie' : 'Vor der Gewässerabstandslinie', { art: 'amtlich', quelle: wald ? '§ 262 PBG; Waldabstandslinie im Zonenplan' : '§ 67 PBG; Gewässerabstandslinie im Zonenplan' }, neu);
  }
  // Geholt ist nur der Umkreis der Hauptparzelle. Reicht ein dazugenommener Nachbar darüber hinaus, fehlen dort
  // Strassen, Baulinien und Nachbarn: jede Grenze gälte still als Nachbargrenze.
  if (parzellen.length > 1) {
    const haupt = kanten(lage.parzelle.umriss[0]?.[0] ?? []);
    const fern = roh.some(r => Math.min(Infinity, ...haupt.map(k => abstandPunktStrecke(r.mitte, k.a, k.b))) > lage.umkreis - 1);
    if (fern) offen.push(`Das gemeinsame Grundstück reicht über den geholten Umkreis von ${m(lage.umkreis)} um die Hauptparzelle hinaus: dort fehlen Strassen und Baulinien, das Baufeld ist dort eher zu gross.`);
  }
  if (lage.boden.some(b => b.art === 'bahn')) offen.push('Im Umkreis liegt Bahngebiet: Baulinien und Abstände der Bahn führt der Bund, sie sind nicht eingerechnet.');
  if (recht.nichtbauzone) offen.push(`Gegenüber einer Nichtbauzone verlangt die Bauordnung ${m(recht.nichtbauzone.wert)} ab der Zonengrenze (${recht.nichtbauzone.herkunft.quelle}): die Zonengrenzen der Nachbarn sind nicht eingerechnet.`);
  // Bautiefe der Zone ohne Ziffer: gebaut wird nur bis zu dieser Tiefe hinter der Bauflucht (BZO Zürich Art. 24o Abs. 5).
  const bautiefe = recht.bauweise?.bautiefe ?? null;
  if (bautiefe && fluchten.length) {
    const baender: Sperre[] = [];
    for (const x of fluchten) {
      const d = x.tief + bautiefe.wert, v = baender[baender.length - 1];
      const gerade = v && Math.hypot(v.b[0] - x.r.a[0], v.b[1] - x.r.a[1]) < 1e-6 && Math.abs(v.abstand - d) < 1e-9
        && Math.abs(Math.sin(Math.atan2(v.b[1] - v.a[1], v.b[0] - v.a[0]) - x.r.richtung)) < 1e-4;
      if (gerade) v.b = x.r.b; else baender.push({ a: x.r.a, b: x.r.b, abstand: d });
    }
    let innen: Flaeche = [];
    for (const bd of baender) innen = innen.length ? vereint(innen, [[streifen(bd.a, bd.b, bd.abstand)]]) : [[streifen(bd.a, bd.b, bd.abstand)]];
    rest = schritt(abzuegeFest, rest, `Hinter der Bautiefe von ${m(bautiefe.wert)}`, bautiefe.herkunft, gemeinsam(rest, innen));
  } else if (bautiefe) offen.push('Ohne erkannte Strassengrenze ist die Bautiefe nicht abgezogen: das Baufeld ist eher zu gross.');
  const restFest = rest;
  const offenFest = [...new Set(offen)];

  // ---- was vom Haus abhängt: der Abstand zu den Nachbarn
  const schnitte = new Map<string, Flaeche>();
  const fuer = (h?: Haus): Baufeld => {
    const fassaden = h ? [
      { n: [-Math.sin(h.richtung), Math.cos(h.richtung)], laenge: h.laenge }, { n: [Math.sin(h.richtung), -Math.cos(h.richtung)], laenge: h.laenge },
      { n: [Math.cos(h.richtung), Math.sin(h.richtung)], laenge: h.tiefe }, { n: [-Math.cos(h.richtung), -Math.sin(h.richtung)], laenge: h.tiefe },
    ] : null;
    const mehrhoehe = h?.hoehe != null && h.hoehe > 12 ? Math.min(16.5, MINDESTABSTAND + h.hoehe - 12) : MINDESTABSTAND;
    const grenze: Grenzstueck[] = roh.map((r, i) => {
      if (fest[i]) return fest[i]!;
      const { an, nachbar } = art[i];
      // Die Fassade, die dieser Grenze zugewandt ist, bestimmt Zuschlag und grossen Grundabstand.
      const zu = fassaden?.reduce((best, f) => (f.n[0] * r.aussen[0] + f.n[1] * r.aussen[1] > best.n[0] * r.aussen[0] + best.n[1] * r.aussen[1] ? f : best));
      const gross = !!(zu && h?.hauptseite != null && recht.grundabstandGross
        && Math.cos(h.hauptseite) * zu.n[0] + Math.sin(h.hauptseite) * zu.n[1] > 0.99);
      let grund = gross ? recht.grundabstandGross!.wert : recht.grundabstand.wert;
      let herkunft = gross ? recht.grundabstandGross!.herkunft : recht.grundabstand.herkunft;
      let text = `${gross ? 'grosser Grundabstand' : 'Grundabstand'} ${m(grund)}`;
      if (recht.anStrasse && tiefe[i] <= recht.anStrasse.tiefe && recht.anStrasse.abstand < grund) {
        grund = recht.anStrasse.abstand; herkunft = recht.anStrasse.herkunft;
        text = `Grundabstand ${m(grund)} im Streifen von ${m(recht.anStrasse.tiefe)} an der Strasse`;
      }
      const zuschlag = zu ? mehrlaengenzuschlag(recht, zu.laenge, h?.hoehe) : 0;
      let abstand = zu ? grenzabstand(recht, zu.laenge, { hoehe: h?.hoehe, grund }) : Math.max(MINDESTABSTAND, grund);
      if (zuschlag > 0) text += abstand < grund + zuschlag - 1e-9
        ? `, mit Mehrlängenzuschlag begrenzt auf ${m(abstand)}` : ` + Mehrlänge ${m(zuschlag)} (Fassade ${m(zu!.laenge)})`;
      // Kantonales Mindestmass: 3.5 m, über 12 m Höhe mehr. Ausgenommen ist nur die seitliche Grenze in den ersten
      // 20 m ab der Bauflucht; rückwärtig gilt die Mehrhöhe auch auf einem flachen Grundstück (§ 270 Abs. 2 PBG).
      const mindest = mehrhoehe > MINDESTABSTAND && !(seitlich[i] && tiefe[i] <= 20) ? mehrhoehe : MINDESTABSTAND;
      if (abstand < mindest) {
        abstand = mindest; herkunft = mindest > MINDESTABSTAND ? { art: 'amtlich', quelle: '§ 270 Abs. 2 PBG' } : KANTON;
        text = mindest > MINDESTABSTAND ? `kantonaler Mindestabstand ${m(mindest)} wegen der Höhe über 12 m` : `kantonaler Mindestabstand ${m(mindest)}`;
      }
      // Geschlossene Bauweise (Quartiererhaltungszone): seitlich innerhalb der Bautiefe an die Grenze, ohne Abstand.
      const bw = recht.bauweise;
      // Ein Versatz in der seitlichen Grenze (kurzes Stück parallel zur Strasse, mitten in der Tiefe) ist keine
      // rückwärtige Grenze: rückwärtig ist nur, was zuhinterst liegt (Schöneggstrasse 18: 1.5 m Versatz bei AU1348).
      const hinten = !seitlich[i] && tiefe[i] >= Math.min(bw?.bautiefe?.wert ?? Infinity, tiefsteNachbar) - 2;
      if (bw?.geschlossen.erlaubt && !hinten && tiefe[i] <= (bw.bautiefe?.wert ?? 0) + 1e-9) {
        return { a: r.a, b: r.b, laenge: r.laenge, art: an, nachbar, baulinie: false, abstand: 0, grund: 'geschlossene Bauweise, an die Grenze', herkunft: bw.geschlossen.herkunft };
      }
      // Rückwärtiger Grenzbau (QIII, Art. 24o Abs. 4): erlaubt, wo der Nachbar anbauen kann (§ 287 lit. c PBG); belegt
      // nur durch ein Gebäude, das auf der Nachbarparzelle an dieser Grenze steht. Dann gilt § 270 nicht, auch nicht
      // die Mehrhöhe (Abs. 1: «sofern nicht der Grenzbau … erlaubt ist»). Schöneggstrasse 18: AU1349, Gebäude 148729.
      if (bw?.geschlossen.erlaubt && bw.geschlossen.rueckwaertig && hinten && tiefe[i] <= (bw.bautiefe?.wert ?? 0) + 1e-9 && angebaut[i]) {
        return { a: r.a, b: r.b, laenge: r.laenge, art: an, nachbar, baulinie: false, abstand: 0, grund: 'rückwärtiger Grenzbau, der Nachbar ist angebaut',
          herkunft: { art: 'amtlich', quelle: `${bw.geschlossen.herkunft.quelle}; § 270 Abs. 1 und § 287 lit. c PBG (Fassung bis 28. Februar 2017): Grenzbau erlaubt, keine Mehrhöhe`, url: bw.geschlossen.herkunft.url } };
      }
      return { a: r.a, b: r.b, laenge: r.laenge, art: an, nachbar, baulinie: false, abstand, grund: text, herkunft };
    });
    const abzuege = [...abzuegeFest];
    const nachbarn = grenze.filter(g => g.art === 'nachbar');
    // Die Suche nach dem Haus fragt hundertfach; viele Häuser verlangen an jeder Grenze dasselbe. Der Schnitt hängt
    // nur an den Abständen, also wird er je Satz von Abständen einmal gerechnet.
    const schluessel = nachbarn.map(g => Math.round(g.abstand * 1000)).join(',');
    let geschnitten = schnitte.get(schluessel);
    if (!geschnitten) {
      geschnitten = mitAbstand(restFest, zusammenfassen(nachbarn)).filter(v => flaecheMass([v]) >= KLEINSTES_FELD);
      schnitte.set(schluessel, geschnitten);
    }
    const flaeche = nachbarn.length
      ? schritt(abzuege, restFest, 'Grenzabstand zu den Nachbarn', nachbarn.some(g => g.herkunft.quelle === recht.grundabstand.herkunft.quelle) ? recht.grundabstand.herkunft : nachbarn[0].herkunft, geschnitten)
      : geschnitten;
    return { grundstueck, grundstueckM2, grenze, flaeche, m2: flaecheMass(flaeche), abzuege, offen: offenFest };
  };
  return { fuer, hinterFlucht };
}

/** Die Grenze, zusammengefasst zu Seiten für die Anzeige: gleiche Art, gleicher Nachbar, gleicher Abstand, der Reihe nach. */
export function seiten(grenze: Grenzstueck[]): { art: Grenzstueck['art']; nachbar: string | null; baulinie: boolean; abstand: number; laenge: number; grund: string; herkunft: Herkunft }[] {
  const out: ReturnType<typeof seiten> = [];
  for (const g of grenze) {
    const v = out[out.length - 1];
    if (v && v.art === g.art && v.nachbar === g.nachbar && v.baulinie === g.baulinie && Math.abs(v.abstand - g.abstand) < 1e-9 && v.grund === g.grund) v.laenge += g.laenge;
    else out.push({ art: g.art, nachbar: g.nachbar, baulinie: g.baulinie, abstand: g.abstand, laenge: g.laenge, grund: g.grund, herkunft: g.herkunft });
  }
  // Der Ring ist geschlossen: gehört das letzte Stück zur ersten Seite, zusammenlegen.
  if (out.length > 1) {
    const a = out[0], z = out[out.length - 1];
    if (a.art === z.art && a.nachbar === z.nachbar && a.baulinie === z.baulinie && Math.abs(a.abstand - z.abstand) < 1e-9 && a.grund === z.grund) { a.laenge += z.laenge; out.pop(); }
  }
  return out;
}
