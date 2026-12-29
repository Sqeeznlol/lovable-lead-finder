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
  abstandPunktStrecke, abstandStrecken, enthaelt, flaecheMass, gemeinsam, kanten, mitAbstand, ohne, rahmen, ringUmfang, streifen, vereint, zusammenlegen,
  type Flaeche, type Punkt, type Ring, type Sperre,
} from '@/lib/architekt/geometrie';
import { massgebendeLinien, ringDuenner } from '@/lib/architekt/lage';
import { baulinieText, linieNahe, wirkseitenPruefen } from '@/lib/architekt/baulinien';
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
  /** Angebaut an dieses Haus nebenan (`Vorbereitet.anbauten`): seine Grenze ist frei, zu ihm wird kein Abstand gemessen. */
  anbau?: number;
  /**
   * Massgebende Fassadenlängen je Seite, wo das Haus gegliedert ist (§ 24 ABV: jeder Fassadenteil für sich, umriss.ts); ohne
   * Angabe ist jede Fassade so lang wie das Haus. `links`: die Längsseite links der Richtung, `ende`: die Stirn in Laufrichtung.
   */
  fassaden?: { links: number; rechts: number; ende: number; anfang: number };
}

export interface BaufeldWahl {
  /** Nummern von Nachbarparzellen, die zum Grundstück gehören (gemeinsames Projekt). */
  dazu?: string[];
  haus?: Haus;
}

const m2 = (n: number) => `${(Math.round(n * 100) / 100).toLocaleString('de-CH')} m`;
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
 * Laufrichtung, -1 rechts, 0 nicht erkennbar. Gemessen an der Bodenbedeckung
 * beidseits der Linie. Einfache Messung für die Tests; die Studie prüft die
 * Wirkseite des Kantons mit `wirkseitenPruefen` (baulinien.ts).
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

/** So weit von einer Baulinie weg wird ihr Raum verfolgt, Meter. */
const RAUM_WEIT = 60;

/**
 * Der Baulinienraum auf dem Grundstück: was auf der Wirkseite einer Verkehrsbaulinie liegt, bis zur Linie gegenüber.
 * Dort steht kein Gebäude (§ 99 PBG), gleich in welchem Winkel die Linie zur Strassenfront läuft. Bis zum 24. Dezember
 * zählte nur, was neben einem Strassenstück herlief: an Q14 lief eine Linie quer durch die Parzelle, und das Haus
 * stand zu drei Vierteln in ihrem Raum, ohne dass die Studie es sagte.
 *
 * Von jedem Meter der Linie geht ein Strahl zur Wirkseite. Trifft er das Grundstück, bevor er eine Strasse oder eine
 * Linie mit umgekehrter Wirkseite kreuzt, liegt das Grundstück zwischen Linie und Strasse: gesperrt. Kreuzt er zuerst die
 * Strasse, ist es die Linie der anderen Strassenseite: sie sperrt hier nichts (Dietlikerstrasse 50).
 */
function baulinienraum(nr: number, linien: { b: { linie: Punkt[] }; seite: 1 | -1 }[], grundstueck: Flaeche, strasse: (p: Punkt) => boolean, haus: (p: Punkt) => boolean): Flaeche[] {
  const { b: { linie }, seite } = linien[nr];
  const [x0, y0, x1, y1] = rahmen(grundstueck);
  const raender = grundstueck.flatMap(v => v.flatMap(r => kanten(r)));
  /** Wo der Strahl von p in Richtung n die Strecke kreuzt, Meter; null: gar nicht. */
  const treffer = (p: Punkt, n: Punkt, a: Punkt, b: Punkt): number | null => {
    const dx = b[0] - a[0], dy = b[1] - a[1], det = n[1] * dx - n[0] * dy;
    if (Math.abs(det) < 1e-9) return null;
    const wx = a[0] - p[0], wy = a[1] - p[1], t = (wy * dx - wx * dy) / det, u = (n[0] * wy - n[1] * wx) / det;
    return u >= 0 && u <= 1 ? t : null;
  };
  const eigene = quert(linie, grundstueck);
  /** Abstand der Linie, die gegenüber steht und zurückschaut, von einem Punkt aus; unendlich ohne. */
  const gegenueberBei = (ps: Punkt[], n: Punkt): number => {
    let gegen = Infinity;
    for (const g of linien) for (let j = 0; j + 1 < g.b.linie.length; j++) {
      const c = g.b.linie[j], d = g.b.linie[j + 1], m = Math.hypot(d[0] - c[0], d[1] - c[1]);
      if (m < 1e-6 || ((-(d[1] - c[1]) * n[0] + (d[0] - c[0]) * n[1]) / m) * g.seite > (g === linien[nr] ? -1e-6 : -0.2)) continue;
      // An der eigenen Linie zählt der nächste Schnitt des ganzen Stücks, nicht nur der seiner Mitte: sonst ragt es über sie.
      for (const q of g === linien[nr] ? ps : ps.slice(0, 1)) {
        const t = treffer(q, n, c, d);
        if (t != null && t > 0.05 && t < gegen) gegen = t;
      }
    }
    return gegen;
  };
  // Läuft die Linie hinter dem Grundstück vorbei und endet die gegenüber früher als sie, ist ihr Raum daneben so breit wie dort,
  // wo sie sich gegenüberstehen, nicht unbegrenzt: an Q16 sperrte so das Ende der Linie jenseits der Gasse N1601 192 statt
  // 44 m² (25. Dezember 2026).
  const breiten: number[] = [];
  if (!eigene) for (let i = 0; i + 1 < linie.length; i++) {
    const a = linie[i], b = linie[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let k = 0; l > 1e-6 && k < Math.ceil(l); k++) {
      const t = (k + 0.5) / Math.ceil(l), g = gegenueberBei([[a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]], [(-(b[1] - a[1]) / l) * seite, ((b[0] - a[0]) / l) * seite]);
      if (g <= RAUM_WEIT) breiten.push(g);
    }
  }
  const breite = breiten.length > 3 ? breiten.sort((x, y) => x - y)[Math.floor(breiten.length / 2)] : Infinity;
  interface Stueck { a: Punkt; b: Punkt; bis: number | null; leer: boolean; ganz: boolean }
  const stuecke: Stueck[] = [];
  for (let i = 0; i + 1 < linie.length; i++) {
    const a = linie[i], b = linie[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 1e-6) continue;
    const n: Punkt = [(-(b[1] - a[1]) / l) * seite, ((b[0] - a[0]) / l) * seite];
    const teile = Math.ceil(l);
    for (let k = 0; k < teile; k++) {
      const auf = (t: number): Punkt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      const s: Stueck = { a: auf(k / teile), b: auf((k + 1) / teile), bis: null, leer: false, ganz: false };
      stuecke.push(s);
      const p = auf((k + 0.5) / teile), ende: Punkt = [p[0] + n[0] * RAUM_WEIT, p[1] + n[1] * RAUM_WEIT];
      if (Math.max(p[0], ende[0]) < x0 - 1 || Math.min(p[0], ende[0]) > x1 + 1 || Math.max(p[1], ende[1]) < y0 - 1 || Math.min(p[1], ende[1]) > y1 + 1) { s.leer = true; continue; }
      const ts = raender.map(k => treffer(p, n, k.a, k.b)).filter((t): t is number => t != null && t > 1e-6 && t <= RAUM_WEIT).sort((x, y) => x - y);
      const drin = enthaelt(grundstueck, p);
      if (!drin && !ts.length) { s.leer = true; continue; }
      const ein = drin ? 0 : ts[0], aus = ts.length ? ts[ts.length - 1] : 0;
      // Die Linie gegenüber: ihre Wirkseite schaut zurück. Hinter ihr endet der Raum, ebenso, wo der Strahl die eigene Linie
      // noch einmal kreuzt (an einem Versatz läuft er sonst der Häuserzeile entlang, Z090).
      let gegen = gegenueberBei([p, auf((k + 0.02) / teile), auf((k + 0.98) / teile)], n);
      if (!Number.isFinite(gegen) && breite < ein) gegen = breite;
      if (gegen <= ein + 1e-6) continue;
      let zuerstStrasse = false;
      // Läuft die Linie selbst über das Grundstück, ist sie seine: dann hält auch eine private Zufahrt daneben ihren Raum nicht auf.
      if (!eigene) for (let t = 0.25; t < ein && !zuerstStrasse; t += 0.5) zuerstStrasse = strasse([p[0] + n[0] * t, p[1] + n[1] * t]);
      if (zuerstStrasse) continue;
      // Liegt die Linie hinter dem Grundstück und nicht auf ihm, muss ihr Raum bis zu einer Strasse oder zur Linie gegenüber
      // reichen, ohne ein Haus dazwischen.
      if (!eigene && !Number.isFinite(gegen)) {
        let beleg = false;
        for (let t = aus; t < RAUM_WEIT && !beleg; t += 0.5) {
          const q: Punkt = [p[0] + n[0] * t, p[1] + n[1] * t];
          if (strasse(q)) beleg = true; else if (haus(q)) break;
        }
        if (!beleg) continue;
      }
      s.bis = Math.min(gegen, aus + 0.5);
      s.ganz = gegen > aus;
    }
  }
  // Ein Strahl neben dem Grundstück vorbei sagt nichts; liegt er neben einem gesperrten, gehört sein Stück dazu (die Ecke).
  for (let i = 0; i < stuecke.length; i++) {
    if (!stuecke[i].leer) continue;
    const v = [stuecke[i - 1], stuecke[i + 1]].filter(x => x && !x.leer && x.bis != null && x.ganz)[0];
    if (v) { stuecke[i].bis = v.bis; stuecke[i].ganz = true; }
  }
  const out: Flaeche[] = [];
  for (let i = 0; i < stuecke.length;) {
    const s = stuecke[i];
    if (s.bis == null) { i++; continue; }
    // Reicht der Raum über das ganze Grundstück, gehen die Stücke zusammen: weniger Schnitte, und an Knicken bleibt nichts offen.
    let j = i, weit = s.bis;
    if (s.ganz) while (j + 1 < stuecke.length && stuecke[j + 1].ganz && stuecke[j + 1].bis != null) weit = Math.max(weit, stuecke[++j].bis!);
    const punkte = [s.a, ...stuecke.slice(i, j + 1).map(x => x.b)];
    // Zwischenpunkte auf einer Geraden weglassen.
    const kurz = punkte.filter((p, k) => k === 0 || k === punkte.length - 1 || abstandPunktStrecke(p, punkte[k - 1], punkte[k + 1]) > 1e-6);
    out.push(...hinterLinie(kurz, seite, weit));
    i = j + 1;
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
const kantenVon = (f: Flaeche) => f.flatMap(v => (v[0] ? kanten(ringDuenner(v[0], UMRISS_GENAU).length >= 3 ? ringDuenner(v[0], UMRISS_GENAU) : v[0]) : []));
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
  /**
   * Abstand der Verkehrsbaulinien vor dem Grundstück, Meter: von der eigenen quer über die Strasse zur gegenüberliegenden.
   * Er begrenzt nach altem Recht die Gebäudehöhe (§§ 278 und 279 PBG). An mehreren Strassen der grössere (§ 279 Abs. 3).
   * Null, wo keine eigene Baulinie gilt oder gegenüber keine steht.
   */
  baulinienabstand: number | null;
  /** Bis so weit hinter der Bauflucht, als Fläche; leer ohne Strasse. */
  bisTiefe(meter: number): Flaeche;
  /** Gassen und Wege ohne Beleg als Strasse, an denen das Grundstück liegt (nur Zonen ohne Strassenabstand): Parzelle, Breite, Länge der Front. */
  gassen: { nachbar: string | null; breite: number; laenge: number; weg: boolean }[];
  /** Bestehende Häuser auf Nachbarparzellen näher als 7 m an der Grenze (nur Quartiererhaltungszonen). */
  nachbarhaeuser: Nachbarhaus[];
  /** Zonen mit Ziffer: die Häuser nebenan, deren Gebäudeabstand dem Baufeld etwas nimmt. */
  nahe: Flaeche[];
  /** Häuser nebenan, die auf der Grenze stehen und an die ohne Zustimmung angebaut werden darf (`Baurecht.grenzbau`). */
  anbauten: Anbau[];
  /**
   * Alle übrigen Häuser bis 10 m (grösster Brandschutzabstand) an das Grundstück: jenseits einer Strasse oder etwas weiter weg. Über
   * den Raum, den Verkehrsbaulinien sichern, wird kein Gebäudeabstand gemessen (§ 272 PBG); der Brandschutz fragt trotzdem.
   */
  weitere: { nachbar: string | null; umriss: Flaeche; zurGrenze: number; neben: boolean; strasse?: 'baulinie' | 'ohne' }[];
  /** Gibt es an einer seitlichen Grenze innerhalb der Bautiefe einen Teil, an den nicht gebaut wird? */
  grenzbauGesperrt: boolean;
  /** Der Teil des Grundstücks hinter der Bautiefe, vor jedem Grenzabstand (Hofgebäude der Stadt Zürich); leer ohne Bautiefe. */
  hinterBautiefe: Flaeche;
  /** Verkehrsbaulinien am Grundstück, deren Strassenseite die Vermessung nicht belegt (baulinien.ts). */
  linienUnklar: Baulinie[];
  /** Nachbarparzellen, an die gebaut werden muss: Ersatz eines Hauses in geschlossener Bauweise (Art. 24g Abs. 3 BZO Zürich). */
  vorgeschrieben: string[];
  /** Eigene Front an einer belegten Strasse, Meter (Strecken der Bauflucht, auch einer Baulinie quer über das Grundstück). */
  strassenfront: number;
  /** Kann hier ein Haus an der Strasse stehen? Nein ohne eigene Front (`FRONT_AB`); in Zonen ohne Bautiefe immer ja. */
  anStrasse: boolean;
}

/**
 * Schmaler gilt eine Gasse ohne Baulinie in den Zonen ohne Strassenabstand nicht von selbst als Strasse, Meter
 * (Annahme: weder § 265 PBG noch Art. 12 und 24o der Bauordnung nennen eine Breite; gemessen über Fahrbahn und
 * Trottoir messen die belegten Strassen der Prüffälle ab 6.1 m, die Gasse N0313 4.0 m).
 */
export const STRASSE_AB = 6;

/** Ein Haus auf der gemeinsamen Grenze: Strecke seiner Wand, Richtung ins eigene Grundstück, Länge der bestehenden Zeile quer dazu. */
export interface Anbau { nr: number; nachbar: string | null; a: Punkt; b: Punkt; innen: Punkt; laenge: number }

/**
 * So nah an der Grenze belegt eine Verkehrsbaulinie, die neben ihr herläuft und nach aussen wirkt, dahinter eine Strasse,
 * Meter. Auf der Grenze Q18 zu N1802 liegt eine (23 m), die gegenüber ist 12 m entfernt; die Vermessung führt am Rand
 * der Strassenparzelle aber «befestigte Fläche», und die Strasse galt als Nachbar mit 3.5 m Abstand und ohne Bautiefe:
 * 162 statt 296 m² Grundfläche (Gegenprüfung vom 24. Dezember 2026).
 */
const LINIE_AN_GRENZE = 1;

/**
 * Kürzer ist es keine Strassenfront, sondern eine Zufahrt, Meter (Annahme: die kleinste Hausbreite der Studie, 6 m).
 * Randgebäude stehen «entlang von Strassen und Plätzen» (Art. 24g und 24o Abs. 1 BZO Zürich). Für QII reicht jede Front:
 * Art. 24l nennt keine Randgebäude, misst die Bautiefe aber ab Baulinie oder Strassenabstandslinie.
 */
export const FRONT_AB = 6;

/** Gebäudeabstand zwischen zwei Häusern, die je 3.5 m Grenzabstand halten müssen (§ 271 PBG), Meter. */
export const GEBAEUDEABSTAND = 2 * MINDESTABSTAND;
/** So weit reicht der grösste Brandschutzabstand zwischen zwei Häusern (VKF-Brandschutzrichtlinie 15-15, Ziffer 2.2), Meter. */
const WEITERE_BIS = 10;
/** So nah an der Grenze gilt ein Nachbarhaus als angebaut, Meter (Mitte eines Grenzstücks bis zu seiner Wand). */
const AN_DER_GRENZE = 0.5;

/**
 * Ein bestehendes Haus auf einer Nachbarparzelle, näher als 7 m an der Grenze, aus der Bodenbedeckung (24. Dezember 2026:
 * bis dahin stand an Q04 eine 18 m hohe Grenzwand 1.7 m vor den Fenstern des Nachbarhauses, mit Haken «erfüllt»).
 */
export interface Nachbarhaus {
  nachbar: string | null;
  egid: number | null;
  umriss: Flaeche;
  /** Kleinster Abstand zur Grenze des Grundstücks, Meter, gemessen. */
  zurGrenze: number;
  /** An der seitlichen Grenze innerhalb der Bautiefe; sonst hofseitig (rückwärtig). */
  seitlich: boolean;
  /** Der Neubau schliesst an dieses Haus an: dann wird zu ihm kein Abstand gemessen. */
  angebaut: boolean;
  /** Eingeschossiges Nebengebäude: 3.5 m genügen (§ 273 PBG, alte Fassung). */
  neben: boolean;
  /** Gebäudeabstand, den ein Hausteil dieser Höhe hält, Meter; 0: keiner. */
  verlangt(hoehe: number): number;
}

/** Was ans Bauamt gehört, zum Rechnen angenommen: nur für die Zahl «so viel mehr, wenn …», nie für die Variante selbst. */
export interface WennBauamt {
  /** Schmale Gassen und Wege gelten als «Strassen und Plätze» (Art. 24g und 24o Abs. 1 BZO Zürich). */
  gasseAlsStrasse?: boolean;
  /**
   * In QI, Gebiet b, c und d, gilt hofseitig nur die Parallele in 12 m, kein kantonaler Abstand (Art. 24g Abs. 5 lit. b BZO
   * Zürich; Verwaltungsgericht VB.2003.00340, E. 4.2 und 4.3). So rechnet die Variante «Maximal».
   */
  ohneKantonalenAbstand?: boolean;
  /** Seitlich an jede Grenze, mit nur so vielen Metern Gebäudeabstand zu Häusern, die nicht auf ihr stehen. */
  seitlichFrei?: number;
}

/** So lang muss die gemeinsame Wand mindestens sein, damit es ein Anbau ist, Meter (Annahme). */
const ANBAU_WAND = 4;
/** So lang ist ein Versatz in der Strassenfront höchstens, Meter (Annahme). */
const VERSATZ = 3;

export function baufeld(lage: Lage, recht: Baurecht, wahl: BaufeldWahl = {}): Baufeld {
  return baufeldVorbereiten(lage, recht, wahl.dazu).fuer(wahl.haus);
}

export function baufeldVorbereiten(lage: Lage, recht: Baurecht, dazu: string[] = [], wenn: WennBauamt = {}): Vorbereitet {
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
  const geprueft = wirkseitenPruefen(lage.baulinien, lage.boden);
  for (const [b, w] of geprueft) {
    einzeln.push({ b, seite: w.seite });
    if (w.stand === 'gedreht' && linieNahe(b, grundstueck, VOR_GRUNDSTUECK)) offen.push(`${baulinieText(b)}: der Kanton führt sie als «wirksam ${b.wirkseite}», nach der Amtlichen Vermessung liegt die Strasse auf der anderen Seite. Gerechnet ist mit der Vermessung.`);
  }
  const linien = verbinden(einzeln);
  // Der Raum zwischen Baulinie und Strasse, soweit er auf dem Grundstück liegt: vor allem anderen gesperrt.
  const verkehrsraum = finder(lage.boden.filter(b => STRASSENRAUM.has(b.art) || b.art === 'bahn'), b => b.umriss);
  const fremdesHaus = finder(lage.boden.filter(b => b.art === 'gebaeude'), b => b.umriss);
  const raeume = linien.map((_, nr) => baulinienraum(nr, linien, grundstueck, p => !!verkehrsraum(p) && !enthaelt(grundstueck, p), p => !!fremdesHaus(p) && !enthaelt(grundstueck, p)));
  // Sagt die Vermessung nicht, auf welcher Seite die Strasse liegt, ist die Sperre eine Frage: kein «kein Haus» darauf.
  const unklar = [...geprueft].filter(([b, w]) => w.stand === 'unklar' && linieNahe(b, grundstueck, VOR_GRUNDSTUECK)).map(([b]) => b);
  for (const b of unklar) offen.push(`${baulinieText(b)}: weder die Vermessung noch eine Linie gegenüber zeigt, auf welcher Seite die Strasse liegt. Gerechnet ist mit der Angabe des Kantons («wirksam ${b.wirkseite}»); beim Bauamt nachfragen.`);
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
  /** Ob man von einem Grenzstück bis zu einem Punkt das Grundstück verlässt und über eine Strasse oder einen Weg geht. */
  const ueberStrasse = (a: Punkt, b: Punkt) => {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.5);
    for (let k = 1; k < n; k++) {
      const p: Punkt = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n];
      if (enthaelt(grundstueck, p)) continue;
      if (strassenraum(p) || wege(p)) return true;
      const nr = nachbarAm(p)?.nummer, z = nr ? jeNachbar.get(nr) : null;
      if (z && z.strasse + z.weg >= (z.strasse + z.weg + z.nachbar) / 2) return true;
    }
    return false;
  };
  // Eine Verkehrsbaulinie auf oder an der Grenze belegt die Strasse dahinter, auch wo die Vermessung am Rand der
  // Strassenparzelle keine Fahrbahn führt (Q18). Sie muss neben dem Stück herlaufen und nach aussen wirken.
  const anLinie = roh.map(r => linien.some(l => {
    const n = naechst(r.mitte, l.b.linie, [r.b[0] - r.a[0], r.b[1] - r.a[1]]);
    return !!n && n.d <= LINIE_AN_GRENZE && (-n.entlang[1] * r.aussen[0] + n.entlang[0] * r.aussen[1]) * l.seite > 0.95;
  }));
  const jeLaenge = new Map<string, { linie: number; alle: number }>();
  davor.forEach((x, i) => {
    if (!x.nachbar) return;
    const z = jeLaenge.get(x.nachbar) ?? { linie: 0, alle: 0 };
    z.alle += roh[i].laenge; if (anLinie[i]) z.linie += roh[i].laenge;
    jeLaenge.set(x.nachbar, z);
  });
  const linieBelegt = (nr: string | null, i: number) => { const z = nr ? jeLaenge.get(nr) : null; return z ? z.linie > z.alle / 2 : anLinie[i]; };
  const art = roh.map((r, i) => {
    const boden = mehrheit(davor[i].nachbar, davor[i].an), an = boden === 'nachbar' && linieBelegt(davor[i].nachbar, i) ? 'strasse' as const : boden;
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
        const dahinter: Punkt = [r.mitte[0] + (n.fuss[0] - r.mitte[0]) * t, r.mitte[1] + (n.fuss[1] - r.mitte[1]) * t];
        if (n.d >= 0.05 && !enthaelt(grundstueck, dahinter)) return;
        // Und auf dem Weg dorthin darf keine andere Strasse liegen: bei einer Parzelle zwischen zwei Strassen gehört die Linie
        // jenseits der zweiten nicht zu dieser Front (Abnahme 25. Dezember, Uster: 554 von 554 m² gingen «vor der Baulinie» ab).
        if (ueberStrasse(r.mitte, n.fuss)) return;
        // Und dort muss ihr Raum liegen: an Q05 zählte ein Stück von 2 m an der Grundstücksecke zur Linie einer Querstrasse
        // auf der anderen Strassenseite, 24 m weit weg, und die Bautiefe von 12 m begann erst dort.
        if (n.d >= 0.05 && !raeume[nr].some(x => enthaelt(x, dahinter))) return;
      } else if (n.d > VOR_GRUNDSTUECK || enthaelt(grundstueck, n.fuss)) return;
      const tief = strassenseitig ? n.d : 0;
      if (!linie || tief < linie.d) linie = { nr, d: tief, schneiden: strassenseitig && n.d >= 0.05 };
    });
    const gefunden = linie as { nr: number; d: number; schneiden: boolean } | null;
    if (an !== 'nachbar' && !gefunden) {
      // Die Front liegt im Raum einer Linie, die nicht neben ihr herläuft: gebaut wird erst hinter dieser Linie.
      const innen: Punkt = [r.mitte[0] - r.aussen[0] * 0.3, r.mitte[1] - r.aussen[1] * 0.3];
      const nr = raeume.findIndex(f => f.some(t => enthaelt(t, innen)));
      if (nr >= 0) return { an, nachbar: davor[i].nachbar, linie: { nr, d: 0, quer: true } };
    }
    return { an, nachbar: davor[i].nachbar, linie: gefunden && { nr: gefunden.nr, d: gefunden.d, quer: gefunden.schneiden } };
  });

  // Ein kurzer Versatz in der Strassenfront steht quer zur Baulinie, die an ihm vorbeiläuft: er gehört zur selben Front und trägt keine 6 m (Uster: drei
  // Nischen von 0.5 m sperrten das halbe Baufeld). Kurz: zusammen höchstens 3 m, auf beiden Seiten eine Front mit Baulinie (Annahme).
  for (let i = 0; i < roh.length; i++) {
    if (!art[i].linie) continue;
    let j = i, lang = 0;
    while (j + 1 < roh.length && Math.hypot(roh[j].b[0] - roh[j + 1].a[0], roh[j].b[1] - roh[j + 1].a[1]) < 1e-6 && art[j + 1].an !== 'nachbar' && !art[j + 1].linie && lang <= VERSATZ) lang += roh[++j].laenge;
    if (j > i && lang <= VERSATZ && j + 1 < roh.length && art[j + 1].linie && Math.hypot(roh[j].b[0] - roh[j + 1].a[0], roh[j].b[1] - roh[j + 1].a[1]) < 1e-6) for (let k = i + 1; k <= j; k++) art[k].linie = { ...art[i].linie!, quer: false };
  }

  // QI und QIII bauen auf die Flucht; QII misst ab «der Baulinie oder der Strassenabstandslinie» (Art. 24l Abs. 3): ohne Baulinie 6 m.
  const aufFlucht = recht.bauweise?.typ === 'QI' || recht.bauweise?.typ === 'QIII' ? recht.bauweise.aufFlucht : null;
  // In den Quartiererhaltungszonen steht das Haus an «Strassen und Plätzen» auf der Flucht (Art. 24g und 24o Abs. 1): keine
  // 6 m Abstand, dafür die ganze Bautiefe von dort. Eine Gasse von 4 m ohne Baulinie ist damit nicht belegt (Q03 an
  // N0313: rund ein Drittel der Fläche hing daran). Dann gilt sie als Weg: 3.5 m (Art. 12 Abs. 1 BZO), keine Bautiefe.
  const gassen: Vorbereitet['gassen'] = [];
  const alsWeg = roh.map(() => false);
  if (recht.bauweise) {
    const verkehr = (p: Punkt) => !!strassenraum(p) || !!wege(p);
    const jeGasse = new Map<string, { i: number[]; breiten: number[] }>();
    roh.forEach((r, i) => {
      if (art[i].an === 'nachbar' || art[i].linie || linieBelegt(art[i].nachbar, i)) return;
      const bei = (t: number) => verkehr([r.mitte[0] + r.aussen[0] * t, r.mitte[1] + r.aussen[1] * t]);
      let aussen = VOR_DER_GRENZE, innen = 0;
      while (aussen < 30 && bei(aussen)) aussen += 0.1;
      while (innen < 30 && bei(-innen - 0.05)) innen += 0.1;
      const k = `${art[i].nachbar ?? ''}|${art[i].an}`, g = jeGasse.get(k) ?? { i: [], breiten: [] };
      g.i.push(i); g.breiten.push(aussen + innen);
      jeGasse.set(k, g);
    });
    for (const [k, g] of jeGasse) {
      const breite = g.breiten.sort((x, y) => x - y)[Math.floor(g.breiten.length / 2)], weg = k.endsWith('|weg');
      if (!weg && breite >= STRASSE_AB) continue;
      gassen.push({ nachbar: art[g.i[0]].nachbar, breite, laenge: g.i.reduce((t, i) => t + roh[i].laenge, 0), weg });
      if (!wenn.gasseAlsStrasse) for (const i of g.i) alsWeg[i] = true;
    }
  }

  // Wie weit die Bauflucht an jedem Strassenstück hinter der Grenze liegt: die Baulinie, sonst der Strassen- oder Wegabstand.
  // Läuft die Linie über das Grundstück, ist sie selbst die Flucht, auch schräg oder im Bogen: ihr Stück auf dem Grundstück,
  // mit der Strasse auf der Wirkseite. (Vorher Abstand zur Grenze weniger Tiefe der Linie: das stimmt nur, wo beide parallel sind.)
  const querlinien = [...new Set(art.flatMap(x => (x.linie?.quer ? [x.linie.nr] : [])))].flatMap(nr => {
    const { b, seite } = linien[nr];
    return b.linie.slice(1).flatMap((q, i) => {
      const p = b.linie[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      return l < 1e-6 ? [] : Array.from({ length: Math.ceil(l) }, (_, k): Roh => {
        const auf = (t: number): Punkt => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
        const a = auf(k / Math.ceil(l)), e = auf((k + 1) / Math.ceil(l));
        return { a, b: e, laenge: l / Math.ceil(l), mitte: auf((k + 0.5) / Math.ceil(l)), aussen: [(-(q[1] - p[1]) / l) * seite, ((q[0] - p[0]) / l) * seite], richtung: Math.atan2(q[1] - p[1], q[0] - p[0]) };
      });
    }).filter(r => enthaelt(grundstueck, r.mitte) || enthaelt(grundstueck, r.a) || enthaelt(grundstueck, r.b)).map(r => ({ r, tief: 0, nr }));
  });
  const flucht = roh.map((r, i) => art[i].an === 'nachbar' || art[i].linie?.quer || alsWeg[i] ? null
    : { r, tief: art[i].linie?.d ?? (aufFlucht ? 0 : art[i].an === 'strasse' ? recht.strasse.wert : recht.weg.wert) });
  const fluchten = [...flucht.filter((x): x is NonNullable<typeof x> => !!x), ...querlinien.map(({ r, tief }) => ({ r, tief }))];
  const hinterFlucht = (p: Punkt): number => Math.min(Infinity, ...fluchten.map(x => abstandPunktStrecke(p, x.r.a, x.r.b) - x.tief));

  // ---- was feststeht: Strassenstücke, Baulinien, Gewässer, Wald
  const strassenstueck = (r: Roh, i: number): Grenzstueck => {
    const { an, nachbar, linie } = art[i];
    // Wie breit der Belag davor ist: ein Weg von drei Metern lässt sich befahren, ein schmaler nicht (garage.ts).
    let belag = 0;
    for (let d = 0.3; d <= 9; d += 0.3) { const p: Punkt = [r.mitte[0] + r.aussen[0] * d, r.mitte[1] + r.aussen[1] * d]; if (strassenraum(p) || wege(p)) belag = d; else if (d - belag > 1) break; }
    const basis = { a: r.a, b: r.b, laenge: r.laenge, art: an, nachbar, belag: Math.round(belag * 10) / 10 };
    if (linie != null) return { ...basis, baulinie: true, abstand: 0, grund: 'Verkehrsbaulinie tritt an die Stelle des Abstands',
      herkunft: { art: 'amtlich', quelle: '§ 264 PBG; Baulinien im ÖREB-Kataster' } };
    if (alsWeg[i]) {
      const g = gassen.find(x => x.nachbar === nachbar)!;
      return { ...basis, art: 'weg', baulinie: false, abstand: recht.weg.wert, grund: `${g.weg ? 'Weg' : `Gasse von ${m(g.breite)} Breite`}, nicht als Strasse belegt: ${m(recht.weg.wert)} wie zu einem Weg`,
        herkunft: { art: recht.weg.herkunft.art, quelle: `${recht.weg.herkunft.quelle}; BZO Stadt Zürich, Art. 12 Abs. 1 (S. 14)` } };
    }
    // Quartiererhaltungszone: gebaut wird auf die vorherrschende Bauflucht, ohne Strassenabstand (BZO Zürich Art. 24o Abs. 6).
    if (aufFlucht) return { ...basis, baulinie: false, abstand: 0, grund: 'auf die Bauflucht (an der Strassengrenze angenommen)', herkunft: aufFlucht };
    const mass = an === 'strasse' ? recht.strasse : recht.weg;
    return { ...basis, baulinie: false, abstand: mass.wert, grund: `${an === 'strasse' ? 'Strasse' : 'Weg'} ohne Baulinie ${m(mass.wert)}`, herkunft: mass.herkunft };
  };
  const fest: (Grenzstueck | null)[] = roh.map((r, i) => (art[i].an === 'nachbar' ? null : strassenstueck(r, i)));
  // Wie weit jedes Nachbarstück hinter der Bauflucht liegt, hängt nicht vom Haus ab.
  const tiefe = roh.map((r, i) => (art[i].an === 'nachbar' || alsWeg[i] ? hinterFlucht(r.mitte) : 0));
  // Seitlich ist eine Nachbargrenze, die quer zur nächsten Strassenfront steht; was der Front gegenüberliegt, ist rückwärtig.
  // Eine Gasse, die nicht als Strasse belegt ist, hat ebenso eine Seite: das Haus jenseits der Gasse N0313 steht seitlich von
  // Q03 und verlangt in den ersten 20 m keine Mehrhöhe (§ 270 Abs. 2 PBG). Es galt als rückwärtig: 9.45 statt 7 m.
  const seitlich = roh.map((r, i) => {
    if (art[i].an !== 'nachbar' && !alsWeg[i]) return false;
    let nah: (typeof fluchten)[number] | null = null, d = Infinity;
    for (const x of fluchten) { const e = abstandPunktStrecke(r.mitte, x.r.a, x.r.b) - x.tief; if (e < d) { d = e; nah = x; } }
    return !!nah && Math.abs(nah.r.aussen[0] * r.aussen[0] + nah.r.aussen[1] * r.aussen[1]) < 0.7;
  });

  // Quer zur Strasse, fast im rechten Winkel (bis 15°): die Flucht einer Brandmauer. Ein kurzer Versatz (bis 1.5 m) zwischen
  // zwei solchen Stücken gehört dazu. In geschlossener Bauweise steht das Haus auf dieser Linie; wo sie hinter der
  // Bautiefe weiterläuft, sperrt sie nichts: das Haus endet vorher, und keine Fassade schaut dorthin. (Q22, 24. Dezember:
  // ihr Grenzabstand nahm dem Haus an beiden Enden je eine Ecke, und das Rechteck wurde 27.6 statt 36.1 m lang.)
  const quer = roh.map((r, i) => {
    if (art[i].an !== 'nachbar') return false;
    let nah: (typeof fluchten)[number] | null = null, d = Infinity;
    for (const x of fluchten) { const e = abstandPunktStrecke(r.mitte, x.r.a, x.r.b) - x.tief; if (e < d) { d = e; nah = x; } }
    return !!nah && Math.abs(nah.r.aussen[0] * r.aussen[0] + nah.r.aussen[1] * r.aussen[1]) < 0.26;
  });
  const brandlinie = [...quer];
  for (let i = 0; i < roh.length; i++) {
    if (quer[i] || art[i].an !== 'nachbar' || !quer[(i - 1 + roh.length) % roh.length]) continue;
    let l = 0, j = i;
    while (l <= 1.5 && !quer[j % roh.length] && art[j % roh.length].an === 'nachbar' && j < i + roh.length) l += roh[j++ % roh.length].laenge;
    if (l <= 1.5 && quer[j % roh.length] && art[j % roh.length].an === 'nachbar') for (let k = i; k < j; k++) brandlinie[k % roh.length] = true;
  }
  // Der Abstand der Baulinien: von jedem Strassenstück mit eigener Baulinie quer über die Strasse bis zur nächsten anderen.
  const jeLinie = new Map<number, number[]>();
  [...roh.map((r, i) => ({ r, l: art[i].linie })).filter(x => !x.l?.quer), ...querlinien.map(x => ({ r: x.r, l: { nr: x.nr } }))].forEach(({ r, l }) => {
    if (!l) return;
    const n = naechst(r.mitte, linien[l.nr].b.linie, [r.b[0] - r.a[0], r.b[1] - r.a[1]]);
    if (!n) return;
    const s = linien[l.nr].seite, q: Punkt = [-n.entlang[1] * s, n.entlang[0] * s];
    let best = Infinity;
    linien.forEach((g, nr) => {
      if (nr === l.nr) return;
      for (let k = 0; k + 1 < g.b.linie.length; k++) {
        const a = g.b.linie[k], b = g.b.linie[k + 1], dx = b[0] - a[0], dy = b[1] - a[1], det = q[0] * -dy + q[1] * dx;
        if (Math.abs(det) < 1e-9) continue;
        const wx = a[0] - n.fuss[0], wy = a[1] - n.fuss[1];
        const t = (wx * -dy + wy * dx) / det, u = (q[0] * wy - q[1] * wx) / det;
        // Nur eine Linie, die ungefähr gleich läuft, liegt gegenüber; die der Querstrasse nicht.
        if (u >= 0 && u <= 1 && t > 3 && t < best && Math.abs(dx * n.entlang[0] + dy * n.entlang[1]) > 0.8 * Math.hypot(dx, dy)) best = t;
      }
    });
    if (Number.isFinite(best)) jeLinie.set(l.nr, [...(jeLinie.get(l.nr) ?? []), best]);
  });
  const mitten = [...jeLinie.values()].map(x => x.sort((p, q) => p - q)[Math.floor(x.length / 2)]);
  const baulinienabstand = mitten.length ? Math.max(...mitten) : null;

  const tiefsteNachbar = Math.max(0, ...tiefe.filter((t, i) => art[i].an === 'nachbar' && Number.isFinite(t)));
  // Steht auf der Nachbarparzelle ein Gebäude an diesem Grenzstück (Mitte höchstens 0.5 m von seiner Wand, Gebäude
  // grösstenteils ausserhalb des Grundstücks)? Belegt, dass der Nachbar dort angebaut hat oder anbauen kann.
  // Nach der Fläche, nicht nach den Ecken: an einer Brandmauer liegt oft die Hälfte der Ecken auf der Grenze selbst, und das
  // angebaute Haus fiel heraus (Z064 an Z048, Z014 an Z095).
  const fremdeHaeuser = lage.boden.filter(b => b.art === 'gebaeude' && flaecheMass(gemeinsam(grundstueck, b.umriss)) < flaecheMass(b.umriss) / 2);
  const geschosse = (egid: number | null) => (egid == null ? null : lage.register?.find(g => g.egid === egid)?.geschosse ?? null);
  const istNeben = (b: Boden) => /nebengeb/i.test(b.text) && (geschosse(b.egid) ?? 1) <= 1;
  // Ragt es über die Grenze, liegt die Grenze in ihm, und seine Wand kann weiter als 0.5 m weg sein.
  const beruehrt = (r: Roh, b: Boden) => enthaelt(b.umriss, r.mitte) || b.umriss.some(v => v.some(ring => kanten(ring).some(k => abstandPunktStrecke(r.mitte, k.a, k.b) <= AN_DER_GRENZE)));
  const haeuserAn = roh.map((r, i) => (art[i].an !== 'nachbar' ? [] : fremdeHaeuser.filter(b => !istNeben(b) && beruehrt(r, b))));
  const amHaus = haeuserAn.map(x => x.length > 0);
  // § 287 lit. c fragt, ob der Nachbar anbauen kann, nicht wo er schon steht: belegt ein Stück die Grenze zu einer
  // Nachbarparzelle, gilt es für die ganze Grenze zu ihr (Schöneggstrasse 18: das Eckstück zu AU1349 ist noch frei).
  const angebauteNachbarn = new Set(roh.flatMap((_, i) => (amHaus[i] && art[i].nachbar ? [art[i].nachbar] : [])));
  const angebaut = roh.map((_, i) => amHaus[i] || (!!art[i].nachbar && angebauteNachbarn.has(art[i].nachbar)));

  // ---- Quartiererhaltungszonen: wo darf seitlich an die Grenze gebaut werden, und zu welchen Häusern gilt ein Abstand?
  // Der erlaubte Grenzbau setzt voraus, «dass keine Verletzung kantonaler oder kommunaler Mindestabstände eintritt» (§ 287
  // lit. a PBG); gemeint sind die Gebäudeabstände (BRKE I Nrn. 84 und 85/2008, E. 8.3). Der Reihe nach je Grenze:
  //   steht der Nachbar an ihr, wird angebaut; steht er näher als 7 m, gelten 3.5 m zur Grenze und 7 m zum Haus (§§ 271, 274);
  //   sonst entscheidet die Zone (`Bauweise.grenzbauFrei`).
  // Baut die Studie weniger tief, als die Zone erlaubt (Realistisch: 15 statt 20 m), entscheidet über den Anbau trotzdem die
  // Bautiefe der Zone: an Q12 hielt «Realistisch» 7 m zu dem Haus auf N1213, an das «Maximal» anbaut (25. Dezember 2026).
  const bw = recht.bauweise ?? null, tiefeBw = bw?.bautiefe?.wert ?? 0, tiefeZone = bw?.tiefeZone ?? tiefeBw;
  const hinten = roh.map((_, i) => !seitlich[i] && tiefe[i] >= Math.min(bw?.bautiefe?.wert ?? Infinity, tiefsteNachbar) - 2);
  const anSeite = roh.map((_, i) => art[i].an === 'nachbar' && !hinten[i] && tiefe[i] <= tiefeBw + 1e-9);
  // Geschlossen gebaut wird «entlang von Strassen und Plätzen» (Art. 24g Abs. 3 und 24l Abs. 2): mit einer Zufahrt von 5 m als
  // einziger Front (Z036) ist jede Grenze seitlich, und das Haus stünde mit Zustimmung auf sechs Grenzen.
  const strassenfront = fluchten.reduce((t, x) => t + x.r.laenge, 0);
  const seite = roh.map((_, i) => !!bw?.geschlossen.erlaubt && strassenfront >= FRONT_AB && (anSeite[i] || (art[i].an === 'nachbar' && brandlinie[i] && !!bw.bautiefe)));
  const parzelleVon = (b: Boden) => { let nachbar: string | null = null, m2 = 0; for (const n of lage.nachbarn) { const f = flaecheMass(gemeinsam(n.umriss, b.umriss)); if (f > m2) { m2 = f; nachbar = n.nummer; } } return nachbar; };
  // Bis zum 25. Dezember 2026 fiel ein Haus jenseits einer Gasse still heraus (Q21: N2109 steht 4.2 m vor der Grenze).
  const weitere: Vorbereitet['weitere'] = [];
  const hausDaten = !bw ? [] : fremdeHaeuser.flatMap(b => {
    const ks = b.umriss.flatMap(v => kanten(v[0]));
    let nah = -1, d = Infinity, strasse = Infinity, mitLinie = false;
    roh.forEach((r, i) => {
      const e = Math.min(...ks.map(k => abstandStrecken(r.a, r.b, k.a, k.b)));
      if (art[i].an === 'strasse' && !alsWeg[i]) { if (e < strasse) { strasse = e; mitLinie = !!art[i].linie; } }
      else if (e < d - 1e-9) { d = e; nah = i; }
    });
    // Über die Strasse wird kein Gebäudeabstand gemessen (§ 272 PBG). Ein Haus nebenan liegt an der Strassenecke gleich nah
    // an beiden Grenzen (Z014: das angebaute Haus galt zuerst als eines gegenüber).
    const jenseits = strasse < d - 0.05;
    if (nah < 0 || d >= GEBAEUDEABSTAND || jenseits) {
      const e = Math.min(d, strasse);
      if (e < WEITERE_BIS) weitere.push({ nachbar: parzelleVon(b), umriss: b.umriss, zurGrenze: e, neben: istNeben(b), ...(jenseits ? { strasse: mitLinie ? 'baulinie' as const : 'ohne' as const } : {}) });
      return [];
    }
    const nachbar = parzelleVon(b);
    return [{ b, d, nah, nachbar, neben: istNeben(b) }];
  });
  // Es zählt, ob das Haus einem Stück der Grenze näher als 7 m kommt, an das gebaut würde, nicht wo es ihr am nächsten steht:
  // auf Z002 liegt dieser Punkt hinter der Bautiefe von Z019, und die Wand stand schräg 0 bis 1.2 m vor der Grenze,
  // weder auf ihr noch 3.5 m davor.
  const nahAn = (b: Boden, nr: string | null) => {
    const ks = b.umriss.flatMap(v => kanten(v[0]));
    return roh.some((r, i) => anSeite[i] && art[i].nachbar === nr && ks.some(k => abstandStrecken(r.a, r.b, k.a, k.b) < GEBAEUDEABSTAND));
  };
  type Seite = { an: boolean; haus: (typeof hausDaten)[number] | null };
  const seiten = new Map<string | null, Seite>();
  roh.forEach((_, i) => {
    if (!anSeite[i] && !(art[i].an === 'nachbar' && seitlich[i] && tiefe[i] <= tiefeZone + 1e-9)) return;
    const nr = art[i].nachbar, s = seiten.get(nr) ?? { an: false, haus: hausDaten.filter(h => !h.neben && h.nachbar === nr && nahAn(h.b, nr)).sort((x, y) => x.d - y.d)[0] ?? null };
    if (amHaus[i]) s.an = true;
    seiten.set(nr, s);
  });
  // «Beim Ersatz von Hauptgebäuden mit seitlich geschlossener Bauweise ist sie vorgeschrieben» (Art. 24g Abs. 3 BZO, nur QI;
  // Art. 24l Abs. 2 und 24o Abs. 4 sagen es nicht). Steht das eigene Hauptgebäude heute auf der seitlichen Grenze und das des
  // Nachbarn auch, muss der Neubau dort wieder anschliessen. Der Grenzabstand gilt nur, «sofern nicht der Grenzbau
  // vorgeschrieben oder erlaubt ist» (§ 270 Abs. 1 PBG), und der Gebäudeabstand nur zwischen Gebäuden, «die Grenzabstände
  // einhalten müssen» (§ 271): zu den Häusern dieses Nachbarn misst die Studie dort keinen.
  const vorgeschrieben = new Set<string | null>();
  if (bw?.typ === 'QI') {
    const eigeneHaeuser = lage.boden.filter(b => b.art === 'gebaeude' && !istNeben(b) && (geschosse(b.egid) ?? 2) > 1 && flaecheMass(gemeinsam(grundstueck, b.umriss)) >= flaecheMass(b.umriss) / 2);
    roh.forEach((r, i) => { if (seite[i] && anSeite[i] && haeuserAn[i].some(b => (geschosse(b.egid) ?? 2) > 1) && eigeneHaeuser.some(b => beruehrt(r, b))) vorgeschrieben.add(art[i].nachbar); });
  }
  // QII: ohne Zustimmung nur «an ein Gebäude innerhalb des bestehenden Profils» (Art. 7 Abs. 2 BZO). Das Profil: so weit das
  // Haus auf der Grenze steht, so hoch wie seine Geschosse im Register mal 3 m (Annahme). Ein Stück daneben (2 m) zählt mit.
  const profil = roh.map((_, i) => {
    if (bw?.grenzbauFrei !== 'profil' || !seite[i]) return 0;
    const n = roh.length;
    const hier = [i, (i + 1) % n, (i - 1 + n) % n].filter(j => art[j].nachbar === art[i].nachbar).flatMap(j => haeuserAn[j]);
    return Math.max(0, ...hier.map(b => (geschosse(b.egid) ?? 0) * 3));
  });
  /** Steht der Neubau an diesem Stück der seitlichen Grenze auf ihr? */
  const grenzbau = (i: number, hoehe: number): boolean => {
    if (!seite[i]) return false;
    if (wenn.seitlichFrei != null) return true;
    // Vor der Flucht steht kein Haus: dort nimmt die Grenze dem Haus an der Ecke nichts weg.
    if (bw!.grenzbauFrei === 'profil') return tiefe[i] < 0 || (profil[i] > 0 && hoehe <= profil[i] + 1e-6);
    const s = seiten.get(art[i].nachbar);
    return !!s?.an || (bw!.grenzbauFrei === 'ja' && !s?.haus);
  };
  const anschluss = (b: Boden) => roh.some((_, i) => haeuserAn[i].includes(b) && tiefe[i] <= tiefeZone + 1e-9 && (grenzbau(i, 0) || (seitlich[i] && tiefe[i] > tiefeBw && !!seiten.get(art[i].nachbar)?.an && bw?.grenzbauFrei !== 'profil') || (!!bw?.geschlossen.rueckwaertig && hinten[i])));
  const sichBeruehren = (x: Boden, y: Boden) => x.umriss.flatMap(v => kanten(v[0])).some(a => y.umriss.flatMap(v => kanten(v[0])).some(b => abstandStrecken(a.a, a.b, b.a, b.b) < 0.1));
  const ohneHof = !!wenn.ohneKantonalenAbstand && bw?.typ === 'QI' && !!bw.gebiet && bw.gebiet !== 'a';
  const nachbarhaeuser: Nachbarhaus[] = hausDaten.map(h => {
    // Seitlich ist es auch, wenn nur sein nächster Punkt hinter der Bautiefe liegt (Z002 neben Z019).
    const vorn = anSeite[h.nah] || (!h.neben && nahAn(h.b, h.nachbar));
    // Angebaut: das Haus steht an einem Stück, auf dem auch der Neubau steht (seitlich, oder rückwärtig in QIII).
    const angebaut = !h.neben && (anschluss(h.b) || (vorgeschrieben.has(h.nachbar) && vorn)
      // Ein eingeschossiger Anbau am Haus auf der Grenze gehört zu ihm (Q11: zwei Anbauten hinter 7 Geschossen verlangten 7 m,
      // und es blieb «kein Haus»).
      || ((geschosse(h.b.egid) ?? 9) <= 1 && hausDaten.some(o => o !== h && !o.neben && o.nachbar === h.nachbar && anschluss(o.b) && sichBeruehren(o.b, h.b))));
    const mehr = !(seitlich[h.nah] && tiefe[h.nah] <= 20);
    return {
      nachbar: h.nachbar, egid: h.b.egid, umriss: h.b.umriss, zurGrenze: h.d, seitlich: vorn, angebaut, neben: h.neben,
      verlangt: hoehe => (angebaut || (ohneHof && !vorn) ? 0 : h.neben ? MINDESTABSTAND
        : vorn && wenn.seitlichFrei != null ? wenn.seitlichFrei
          : MINDESTABSTAND + (mehr && hoehe > 12 ? Math.min(16.5, MINDESTABSTAND + hoehe - 12) : MINDESTABSTAND)),
    };
  });
  // ---- Zonen mit Ziffer: der Gebäudeabstand zu den Häusern nebenan. «Der Abstand zwischen Gebäuden, die Grenzabstände einhalten müssen, hat
  // ohne Rücksicht auf Grundstückgrenzen der Summe der beidseitig nötigen Grenzabstände zu entsprechen» (§ 271 PBG); steht das Haus
  // nebenan näher an der Grenze als zulässig, genügt der eigene Grenzabstand und der kantonale Mindestabstand (§ 274 Abs. 1). Steht es
  // mindestens 3.5 m vor ihr, ergibt sich das schon aus dem eigenen Grenzabstand; darum zählen hier nur die näheren. Bis zum
  // 26. Dezember 2026 fehlte die Regel ausserhalb der Quartiererhaltungszonen: an der Dietlikerstrasse 52 stand der Neubau 3.5 m vor dem Haus
  // nebenan statt 7 m. Der eigene Grenzabstand gilt rechtwinklig zur Fassade, über die Ecken der kleine Grundabstand (§ 22 Abs. 2, § 23
  // Abs. 2 ABV).
  const zusammenUnter = recht.laengenZusammen?.wert ?? 0, naheBis = Math.max(MINDESTABSTAND, zusammenUnter - recht.grundabstand.wert);
  const nahe = bw || !recht.ziffer || (lage.kanton ?? 'ZH') !== 'ZH' ? [] : fremdeHaeuser.flatMap(b => {
    const ks = b.umriss.flatMap(v => kanten(v[0]));
    let nah = -1, d = Infinity, strasse = Infinity;
    roh.forEach((r, i) => {
      const e = Math.min(...ks.map(k => abstandStrecken(r.a, r.b, k.a, k.b)));
      if (art[i].an !== 'nachbar') strasse = Math.min(strasse, e); else if (e < d - 1e-9) { d = e; nah = i; }
    });
    // Jenseits der Strasse: über den Raum zwischen den Baulinien wird kein Gebäudeabstand gemessen (§ 272 PBG).
    if (nah < 0 || d >= naheBis - 0.005 || strasse < d - 0.05) return [];
    // Je Stück seiner Wand: wohin sie schaut, und ob davor der kleinere Grundabstand entlang der Strasse gilt.
    const stuecke = kantenVon(b.umriss).flatMap(k => {
      const n = recht.anStrasse ? Math.max(1, Math.ceil(k.laenge / STUECK)) : 1;
      return Array.from({ length: n }, (_, i) => {
        const auf = (t: number): Punkt => [k.a[0] + (k.b[0] - k.a[0]) * t, k.a[1] + (k.b[1] - k.a[1]) * t], mitte = auf((i + 0.5) / n);
        return { a: auf(i / n), b: auf((i + 1) / n), n: [(k.b[1] - k.a[1]) / k.laenge, -(k.b[0] - k.a[0]) / k.laenge] as Punkt, vorn: !!recht.anStrasse && hinterFlucht(mitte) <= recht.anStrasse.tiefe };
      });
    });
    return [{ boden: b, nachbar: art[nah].nachbar, umriss: b.umriss, zurGrenze: d, neben: istNeben(b), mehr: !(seitlich[nah] && tiefe[nah] <= 20), stuecke }];
  });
  // Wer an ein Haus auf der Grenze anbauen darf, verliert dort keinen Abstand (Dietlikerstrasse 52: das alte Haus ist die Hälfte einer Zeile).
  // Häuser derselben Zeile sind ein Gebäude: ihre ganze Länge zählt zur Gesamtlänge, und durch das mittlere hindurch gilt zum äusseren kein Abstand.
  const angebautAn = (x: Flaeche, y: Flaeche) => x.some(v => kanten(v[0]).some(k => y.some(w => kanten(w[0]).some(q => abstandStrecken(k.a, k.b, q.a, q.b) < 0.1))));
  const zeileVon = (x: Boden): Set<Boden> => { const g = new Set([x]); for (let neu = true; neu;) { neu = false; for (const b of fremdeHaeuser) if (!g.has(b) && !istNeben(b) && [...g].some(y => angebautAn(b.umriss, y.umriss))) { g.add(b); neu = true; } } return g; };
  const anbauZeile = new Map<number, Set<Boden>>();
  const anbauten: Anbau[] = !recht.grenzbau ? [] : nahe.flatMap((x, nr) => {
    if (x.neben || x.zurGrenze > 0.3) return [];
    const zeile = zeileVon(x.boden);
    anbauZeile.set(nr, zeile);
    let best: Anbau | null = null;
    for (const s of kantenVon(x.umriss)) for (const r of kantenVon(grundstueck)) {
      const L = r.laenge, t: Punkt = [(r.b[0] - r.a[0]) / L, (r.b[1] - r.a[1]) / L], n: Punkt = [-t[1], t[0]];
      const uv = (p: Punkt) => [(p[0] - r.a[0]) * t[0] + (p[1] - r.a[1]) * t[1], (p[0] - r.a[0]) * n[0] + (p[1] - r.a[1]) * n[1]], a = uv(s.a), b = uv(s.b);
      if (Math.abs(a[1]) > 0.3 || Math.abs(b[1]) > 0.3) continue;
      const lo = Math.max(0, Math.min(a[0], b[0])), hi = Math.min(L, Math.max(a[0], b[0]));
      if (hi - lo < ANBAU_WAND || best && Math.hypot(best.b[0] - best.a[0], best.b[1] - best.a[1]) >= hi - lo) continue;
      const auf = (u: number): Punkt => [r.a[0] + t[0] * u, r.a[1] + t[1] * u], tiefer = [...zeile].flatMap(b => b.umriss.flatMap(v => v[0])).map(p => -uv(p)[1]);
      best = { nr, nachbar: x.nachbar, a: auf(lo), b: auf(hi), innen: n, laenge: Math.max(...tiefer) };
    }
    return best ? [best] : [];
  });
  /** Was ein Haus mit diesen Fassaden vor den Häusern nebenan frei lässt; `key` für den Zwischenspeicher. */
  const naheSperren = (h: Haus | undefined, fassaden: { n: number[]; laenge: number }[] | null, feld: Flaeche): { key: string; keyRadial: string; radial: Sperre[]; vor: Ring[] } => {
    const radial: Sperre[] = [], vor: Ring[] = [], keys: string[] = [], keysRadial: string[] = [], punkte = feld.flatMap(v => v[0]);
    nahe.forEach((x, i) => {
      if (h?.anbau != null && anbauZeile.get(h.anbau)?.has(x.boden)) { keysRadial.push(`${i}an`); return; }
      if (x.neben) { x.stuecke.forEach(s => radial.push({ a: s.a, b: s.b, abstand: MINDESTABSTAND })); keysRadial.push(`${i}n`); return; }
      const hoch = x.mehr && h?.hoehe != null && h.hoehe > 12 ? Math.min(16.5, MINDESTABSTAND + h.hoehe - 12) : MINDESTABSTAND;
      const klein = (vorn: boolean) => Math.max(hoch, vorn ? Math.min(recht.anStrasse!.abstand, recht.grundabstand.wert) : recht.grundabstand.wert) + MINDESTABSTAND;
      for (const s of x.stuecke) radial.push({ a: s.a, b: s.b, abstand: klein(s.vorn) });
      keysRadial.push(`${i}k${Math.round(klein(false) * 1000)}`);
      for (const f of fassaden ?? []) {
        const gross = !!(h?.hauptseite != null && recht.grundabstandGross && Math.cos(h.hauptseite) * f.n[0] + Math.sin(h.hauptseite) * f.n[1] > 0.99);
        const mass = (vorn: boolean) => Math.max(hoch, grenzabstand(recht, f.laenge, { hoehe: h?.hoehe, gross, grund: vorn ? recht.anStrasse!.abstand : undefined })) + MINDESTABSTAND;
        // Zählen unter einem Gebäudeabstand die Fassadenlängen beider Häuser zusammen (Stäfa Art. 14a Abs. 2) und reichen sie zusammen über
        // die Schwelle des Mehrlängenzuschlags, hält das Haus diesen Abstand: dann zählt keine zur anderen.
        const u = [-f.n[1], f.n[0]], quer = x.stuecke.map(s => s.a[0] * u[0] + s.a[1] * u[1]), ml = mehrlaengeFuer(recht, h?.hoehe);
        const zusammen = zusammenUnter > 0 && !!ml && f.laenge + Math.max(...quer) - Math.min(...quer) > ml.ab ? zusammenUnter : 0;
        const weit = [Math.max(mass(false), zusammen), recht.anStrasse ? Math.max(mass(true), zusammen) : 0];
        const vorher = vor.length;
        // Was dieser Streifen dem Feld wegnehmen könnte: liegt jeder Punkt des Felds dahinter oder ganz daneben, nichts.
        const tief = punkte.map(p => -(p[0] * f.n[0] + p[1] * f.n[1])), daneben = punkte.map(p => p[0] * u[0] + p[1] * u[1]), naechster = Math.min(...tief), links = Math.min(...daneben), rechts = Math.max(...daneben);
        for (const s of x.stuecke) {
          const w = weit[s.vorn ? 1 : 0];
          if (-(s.n[0] * f.n[0] + s.n[1] * f.n[1]) < 0.05 || w <= klein(s.vorn) + 0.005) continue;
          const [t0, t1] = [-(s.a[0] * f.n[0] + s.a[1] * f.n[1]), -(s.b[0] * f.n[0] + s.b[1] * f.n[1])], [q0, q1] = [s.a[0] * u[0] + s.a[1] * u[1], s.b[0] * u[0] + s.b[1] * u[1]];
          if (naechster >= Math.max(t0, t1) + w - 1e-6 || links >= Math.max(q0, q1) || rechts <= Math.min(q0, q1)) continue;
          const v: Punkt = [-f.n[0] * w, -f.n[1] * w], r = ringAus([s.a, s.b, [s.b[0] + v[0], s.b[1] + v[1]], [s.a[0] + v[0], s.a[1] + v[1]]]);
          if (r.length) vor.push(r);
        }
        if (vor.length > vorher) keys.push(`${i}:${Math.round(Math.atan2(f.n[1], f.n[0]) * 1000)}:${weit.map(w => Math.round(w * 1000)).join('/')}`);
      }
    });
    return { key: keys.join(','), keyRadial: keysRadial.join(','), radial, vor };
  };
  const abzuegeFest: Abzug[] = [];
  let rest = grundstueck;
  const schritt = (liste: Abzug[], von: Flaeche, titel: string, herkunft: Herkunft, neu: Flaeche): Flaeche => {
    const weg = flaecheMass(von) - flaecheMass(neu);
    if (weg > 0.05) liste.push({ titel, m2: weg, herkunft });
    return neu;
  };

  if (raeume.some(f => f.length)) {
    let neu = rest;
    for (const f of raeume) for (const t of f) neu = ohne(neu, t);
    rest = schritt(abzuegeFest, rest, 'Vor der Verkehrsbaulinie', { art: 'amtlich', quelle: '§§ 96 und 99 PBG; Baulinien im ÖREB-Kataster' }, neu);
  }
  // Reicht die Strasse auf das eigene Grundstück (Q14: private Zufahrt, zur Hälfte auf der Parzelle), beginnt das Haus
  // hinter ihr, nicht an der Grenze in ihrer Mitte. Wo 6 m Strassenabstand oder eine Baulinie gelten, stellt sich die Frage nicht.
  if (recht.bauweise) {
    let neu = rest;
    // Unter 1 m² ist es der Rundungsrest an der Grenze.
    for (const b of lage.boden) if (STRASSENRAUM.has(b.art) && flaecheMass(gemeinsam(grundstueck, b.umriss)) > 1) neu = ohne(neu, b.umriss);
    rest = schritt(abzuegeFest, rest, 'Strasse und Trottoir auf dem Grundstück', { art: 'amtlich', quelle: '§ 267 Abs. 1 PBG: Strasse ist das ganze Strassengebiet samt Trottoir; Bodenbedeckung der Amtlichen Vermessung' }, neu);
  }
  // Ragt ein Nachbarhaus auf das Grundstück (Z102 auf Z078: 30 m²), steht dort schon eines: der Neubau stand mitten in ihm.
  if (recht.bauweise) {
    let neu = rest;
    for (const b of fremdeHaeuser) if (flaecheMass(gemeinsam(grundstueck, b.umriss)) > 1) neu = ohne(neu, b.umriss);
    rest = schritt(abzuegeFest, rest, 'Nachbarhaus auf dem Grundstück', { art: 'amtlich', quelle: 'Bodenbedeckung der Amtlichen Vermessung' }, neu);
  }
  if (recht.baubereich) rest = schritt(abzuegeFest, rest, `Ausserhalb: ${recht.baubereich.name}`, recht.baubereich.herkunft, gemeinsam(rest, recht.baubereich.umriss));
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
  // Unterirdisch: das Bauverbot vor der Baulinie gilt auch dort (§ 99 PBG), und wo keine steht, der Strassenabstand unterirdischer Bauten, den die
  // Bauordnung nennt (elfte Abnahme: drei Tiefgaragen lagen über die Verkehrsbaulinie hinaus).
  let tiefbau: Flaeche | undefined;
  if (!recht.bauweise) {
    tiefbau = grundstueck;
    for (const f of raeume) for (const t of f) tiefbau = ohne(tiefbau, t);
    const u = recht.unterirdisch, stuecke = fest.flatMap(g => { const a = !g || g.baulinie || g.art === 'nachbar' ? 0 : (g.art === 'strasse' ? u?.strasse?.wert : u?.weg?.wert) ?? 0; return a > 0 ? [{ ...g!, abstand: a }] : []; });
    if (stuecke.length) tiefbau = mitAbstand(tiefbau, zusammenfassen(stuecke));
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
  let hinterBautiefe: Flaeche = [];
  const bisTiefe = (meter: number): Flaeche => {
    const baender: Sperre[] = [];
    for (const x of fluchten) {
      const d = x.tief + meter, v = baender[baender.length - 1];
      const gerade = v && Math.hypot(v.b[0] - x.r.a[0], v.b[1] - x.r.a[1]) < 1e-6 && Math.abs(v.abstand - d) < 1e-9
        && Math.abs(Math.sin(Math.atan2(v.b[1] - v.a[1], v.b[0] - v.a[0]) - x.r.richtung)) < 1e-4;
      if (gerade) v.b = x.r.b; else baender.push({ a: x.r.a, b: x.r.b, abstand: d });
    }
    let innen: Flaeche = [];
    for (const bd of baender) innen = innen.length ? vereint(innen, [[streifen(bd.a, bd.b, bd.abstand)]]) : [[streifen(bd.a, bd.b, bd.abstand)]];
    return innen;
  };
  // Ohne eigene Strassenfront kein Haus an der Strasse: der ganze Rest zählt als Hof. Bis zum 24. Dezember fiel dann die Bautiefe
  // weg, und «Maximal» überbaute im Gebiet d den Innenhof Q15 von Grenze zu Grenze (2'754 m², acht Häuser rundum).
  const anStrasse = !bautiefe || strassenfront >= (recht.bauweise!.typ === 'QII' ? 0.1 : FRONT_AB);
  if (bautiefe) {
    const innen = anStrasse ? bisTiefe(bautiefe.wert) : [];
    hinterBautiefe = anStrasse ? ohne(rest, innen) : rest;
    rest = schritt(abzuegeFest, rest, anStrasse ? `Hinter der Bautiefe von ${m(bautiefe.wert)}` : gassen.length ? 'Ohne belegte Strasse kein Randgebäude' : 'Ohne eigene Strassenfront kein Randgebäude', bautiefe.herkunft, anStrasse ? gemeinsam(rest, innen) : []);
  }
  const restFest = rest;
  const offenFest = [...new Set(offen)];

  // ---- was vom Haus abhängt: der Abstand zu den Nachbarn
  const schnitte = new Map<string, Flaeche>();
  let anbauTiefe: Flaeche | null = null;
  const fuer = (h?: Haus): Baufeld => {
    const fassaden = h ? [
      { n: [-Math.sin(h.richtung), Math.cos(h.richtung)], laenge: h.fassaden?.links ?? h.laenge }, { n: [Math.sin(h.richtung), -Math.cos(h.richtung)], laenge: h.fassaden?.rechts ?? h.laenge },
      { n: [Math.cos(h.richtung), Math.sin(h.richtung)], laenge: h.fassaden?.ende ?? h.tiefe }, { n: [-Math.cos(h.richtung), -Math.sin(h.richtung)], laenge: h.fassaden?.anfang ?? h.tiefe },
    ] : null;
    const mehrhoehe = h?.hoehe != null && h.hoehe > 12 ? Math.min(16.5, MINDESTABSTAND + h.hoehe - 12) : MINDESTABSTAND;
    const grenze: Grenzstueck[] = roh.map((r, i) => {
      if (fest[i]) return fest[i]!;
      const { an, nachbar } = art[i];
      // Angebaut: auf der Grenze zu diesem Nachbarn. Das ganze Haus bleibt in der zustimmungsfreien Bautiefe (§ 287 lit. b PBG, unten); was
      // die Grenze dahinter weiterläuft, liegt vor keiner Fassade. Springt sie aber ab (Dietlikerstrasse 50: 10 m neben der Rückseite),
      // gilt vor dem Absatz der Abstand wie überall.
      const anbauAn = h?.anbau != null && nahe[h.anbau]?.nachbar === nachbar ? anbauten.find(x => x.nr === h.anbau) : undefined;
      if (anbauAn && r.aussen[0] * anbauAn.innen[0] + r.aussen[1] * anbauAn.innen[1] < -0.9) return { a: r.a, b: r.b, laenge: r.laenge, art: an, nachbar, baulinie: false, abstand: 0, grund: 'angebaut an das Haus auf der Grenze, ohne Zustimmung erlaubt', herkunft: recht.grenzbau!.herkunft };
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
      // Geschlossene Bauweise (Quartiererhaltungszone): seitlich innerhalb der Bautiefe an die Grenze, wo sie frei ist.
      // Ein Versatz in der seitlichen Grenze (kurzes Stück parallel zur Strasse, mitten in der Tiefe) ist keine
      // rückwärtige Grenze: rückwärtig ist nur, was zuhinterst liegt (Schöneggstrasse 18: 1.5 m Versatz bei AU1348).
      if (bw && seite[i]) {
        const s = seiten.get(nachbar), kopf = { a: r.a, b: r.b, laenge: r.laenge, art: an, nachbar, baulinie: false };
        if (grenzbau(i, h?.hoehe ?? 0)) return { ...kopf, abstand: 0, herkunft: bw.geschlossen.herkunft,
          grund: s?.an ? 'geschlossene Bauweise, an das Haus auf der Grenze angebaut' : 'geschlossene Bauweise, an die Grenze' };
        const text7 = s?.haus && !s.an ? `kein Grenzbau: das Haus nebenan steht ${m2(s.haus.d)} von der Grenze; Grenzabstand ${m(MINDESTABSTAND)}, zum Haus ${m(GEBAEUDEABSTAND)}` : null;
        return { ...kopf, abstand: MINDESTABSTAND, herkunft: text7 && bw.grenzbauFrei === 'ja' ? { art: 'amtlich', quelle: `§§ 271, 274 und 287 lit. a PBG; ${bw.grenzabstand.herkunft.quelle}` } : bw.ohneGrenzbau,
          grund: text7 ?? (bw.grenzbauFrei === 'profil' ? `kein Grenzbau ohne Zustimmung ausserhalb des Profils nebenan: Grenzabstand ${m(MINDESTABSTAND)}` : `kein Haus auf der Grenze: Grenzabstand ${m(MINDESTABSTAND)}`) };
      }
      if (ohneHof) {
        return { a: r.a, b: r.b, laenge: r.laenge, art: an, nachbar, baulinie: false, abstand: 0, grund: 'hofseitig nur die Parallele in 12 m (VB.2003.00340; vom Bauamt zu bestätigen)', herkunft: bw!.bautiefe!.herkunft };
      }
      // Rückwärtiger Grenzbau (QIII, Art. 24o Abs. 4): erlaubt, wo der Nachbar anbauen kann (§ 287 lit. c PBG); belegt
      // nur durch ein Gebäude, das auf der Nachbarparzelle an dieser Grenze steht. Dann gilt § 270 nicht, auch nicht
      // die Mehrhöhe (Abs. 1: «sofern nicht der Grenzbau … erlaubt ist»). Schöneggstrasse 18: AU1349, Gebäude 148729.
      if (bw?.geschlossen.erlaubt && bw.geschlossen.rueckwaertig && hinten[i] && tiefe[i] <= (bw.bautiefe?.wert ?? 0) + 1e-9 && angebaut[i]) {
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
    const nurGrenze = geschnitten, radien = nachbarhaeuser.map(x => x.verlangt(h?.hoehe ?? 0));
    if (radien.some(x => x > 0)) {
      const key = `${schluessel}|${radien.map(x => Math.round(x * 1000)).join(',')}`;
      let mit = schnitte.get(key);
      if (!mit) {
        mit = nurGrenze;
        nachbarhaeuser.forEach((x, k) => { if (radien[k] > 0) mit = mitAbstand(mit!, kantenVon(x.umriss).map(e => ({ a: e.a, b: e.b, abstand: radien[k] + UMRISS_GENAU }))); });
        mit = mit.filter(v => flaecheMass([v]) >= KLEINSTES_FELD);
        schnitte.set(key, mit);
      }
      geschnitten = mit;
    }
    if (nahe.length) {
      // Der Abstand rundum hängt nicht am Haus, nur an den Regeln: einmal geschnitten. Erst die Streifen vor den Fassaden ändern sich mit ihm.
      const s = naheSperren(h, fassaden, nurGrenze), rund = `${schluessel}|r${s.keyRadial}`, key = `${rund}|${s.key}`;
      let mit = schnitte.get(rund);
      if (!mit) {
        mit = mitAbstand(nurGrenze, s.radial);
        if (h?.anbau != null && fluchten.length) mit = gemeinsam(mit, (anbauTiefe ??= bisTiefe(recht.grenzbau!.tiefe)));
        mit = mit.filter(v => flaecheMass([v]) >= KLEINSTES_FELD);
        schnitte.set(rund, mit);
      }
      if (s.vor.length) {
        let vorn = schnitte.get(key);
        if (!vorn) { vorn = ohne(mit, vereint(...s.vor.map(r => [[r]] as Flaeche))).filter(v => flaecheMass([v]) >= KLEINSTES_FELD); schnitte.set(key, vorn); }
        mit = vorn;
      }
      geschnitten = mit;
    }
    if (nachbarn.length) schritt(abzuege, restFest, 'Grenzabstand zu den Nachbarn', nachbarn.some(g => g.herkunft.quelle === recht.grundabstand.herkunft.quelle) ? recht.grundabstand.herkunft : nachbarn[0].herkunft, nurGrenze);
    if (geschnitten !== nurGrenze) schritt(abzuege, nurGrenze, 'Gebäudeabstand zu Nachbarhäusern', { art: 'amtlich', quelle: '§§ 271 und 274 PBG; Häuser aus der Bodenbedeckung der Amtlichen Vermessung' }, geschnitten);
    const gesperrt = lage.sperrflaechen.filter(s => s.umriss.length && !/^(Zonengrenze|Gebäudeabstand)/.test(s.text)).flatMap(s => s.umriss);
    const linien = massgebendeLinien(lage, { abzuege });
    return { grundstueck, grundstueckM2, grenze, ...(linien.length ? { abstandslinien: linien } : {}), ...(gesperrt.length ? { gesperrt } : {}), ...(tiefbau ? { tiefbau } : {}), flaeche: geschnitten, m2: flaecheMass(geschnitten), abzuege, offen: offenFest };
  };
  return { anbauten, nahe: nahe.filter(x => !x.neben).map(x => x.umriss), linienUnklar: unklar, vorgeschrieben: [...vorgeschrieben].filter((x): x is string => !!x), fuer, hinterFlucht, baulinienabstand, hinterBautiefe, bisTiefe, gassen, strassenfront, anStrasse, nachbarhaeuser, weitere, grenzbauGesperrt: roh.some((_, i) => anSeite[i] && seite[i] && !grenzbau(i, 12)) };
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
