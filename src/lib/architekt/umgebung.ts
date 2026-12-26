/**
 * Was die Umgebung über die Gebäudehüllen sagt (24. Dezember, Julian: «wieso
 * sehen unsere Häuser immer genau gleich langweilig aus wie ein Block? ...
 * schau auf der 3D-Karte, wie andere Gebäudehüllen aussehen»).
 *
 * Gemessen wird auf dem Runner (`tools/umgebung_messen.py`, die Prüffälle) und
 * mit derselben Rechnung im Browser (`umgebung-kacheln.ts`, für das Ortsmodell
 * auf der Seite): die Dachflächen von swissBUILDINGS3D 3.0 liegen nur
 * Draco-gepackt in den 3D-Kacheln des Bundes. Diese Datei rechnet aus den gemessenen Zahlen die Typologie: Länge,
 * Tiefe, Richtung, Trauf- und Firsthöhe über Gelände, Dachform, Firstrichtung
 * zum Hang und zur Strasse, Abstand und Körnung, Geschosse aus dem GWR.
 *
 * Herkunft: Traufe = DACH_MIN, First = DACH_MAX, Gelände = GELAENDEPUNKT aus
 * der Batch-Tabelle der Kacheln (amtlich). Die Dachform ist aus den Neigungen
 * und Ausrichtungen der Dachdreiecke geschätzt und steht immer als Annahme da.
 */
import { abstandStrecken, type Punkt } from './geometrie';

export interface Dachflaeche {
  /** Fläche in m² (schräg gemessen). */
  flaeche: number;
  /** Neigung in Grad, auf 5° gerundet. */
  neigung: number;
  /** Ausrichtung der Normalen in Grad, 0 = Ost, gegen den Uhrzeiger; null bei flach (≤ 5°). */
  azimut: number | null;
  /** Mittlere Höhe der Fläche, m ü. M., auf DACH_MAX bezogen; nur aus der Messung im Browser (umgebung-kacheln.ts). */
  hoehe?: number;
}

export interface GemessenesGebaeude {
  egid: number | null;
  objektart?: string | null;
  mitte: Punkt;
  abstandZurMitte: number;
  /** Kleinstes umschreibendes Rechteck der Dachaufsicht (vier Ecken, LV95). */
  umriss: Punkt[];
  /** Dachaufsicht in m² (mit Vordach, darum grösser als die Grundfläche des GWR). */
  dachaufsicht: number;
  gelaende: number | null;
  traufe: number | null;
  first: number | null;
  gesamthoehe?: number | null;
  dach: Dachflaeche[];
  gwr: { gastw: number | null; gbauj: number | null; gkat: number | null; gklas: number | null; ganzwhg: number | null; garea: number | null } | null;
}

export interface UmgebungRoh {
  name: string;
  mitte: Punkt;
  radius: number;
  stand: string;
  hang: { richtung: number; neigungProzent: number; quelle: string } | null;
  strasse: { abstand: number; richtung: number; quelle: string } | null;
  gebaeude: GemessenesGebaeude[];
}

export type Dachform = 'Flachdach' | 'Satteldach' | 'Walmdach' | 'Pultdach' | 'gemischt';

export interface Dachschaetzung {
  form: Dachform;
  /** Mittlere Neigung der geneigten Flächen in Grad (nach Fläche gewichtet), null bei flach. */
  neigung: number | null;
  /** Richtung des Firsts in Grad (0 bis 180, 0 = Ost-West), null ohne First. */
  firstRichtung: number | null;
  annahme: true;
  grund: string;
}

export interface Typ {
  egid: number | null;
  laenge: number;
  tiefe: number;
  /** Länge ÷ Tiefe. */
  proportion: number;
  /** Richtung der Längsseite in Grad (0 bis 180, 0 = Ost-West). */
  richtung: number;
  dachaufsicht: number;
  traufhoehe: number | null;
  firsthoehe: number | null;
  geschosse: number | null;
  dach: Dachschaetzung;
}

/** Winkelabstand zweier Achsen (0 bis 90), Richtungen modulo 180. */
export function achsenWinkel(a: number, b: number): number {
  const d = Math.abs(((a - b) % 180 + 180) % 180);
  return Math.min(d, 180 - d);
}

function winkel(a: number, b: number): number {
  const d = Math.abs(((a - b) % 360 + 360) % 360);
  return Math.min(d, 360 - d);
}

export function median(x: number[]): number | null {
  if (!x.length) return null;
  const s = [...x].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Länge, Tiefe und Richtung aus dem umschreibenden Rechteck. */
export function rechteckMasse(u: Punkt[]): { laenge: number; tiefe: number; richtung: number } {
  const a = Math.hypot(u[1][0] - u[0][0], u[1][1] - u[0][1]);
  const b = Math.hypot(u[2][0] - u[1][0], u[2][1] - u[1][1]);
  const lang = a >= b ? [u[0], u[1]] : [u[1], u[2]];
  const r = (Math.atan2(lang[1][1] - lang[0][1], lang[1][0] - lang[0][0]) * 180) / Math.PI;
  return { laenge: Math.max(a, b), tiefe: Math.min(a, b), richtung: ((r % 180) + 180) % 180 };
}

/**
 * Dachform aus den Dachflächen geschätzt (Annahme). Regeln:
 *  - flach (≤ 5°) ab 70 % der Dachfläche: Flachdach; 30 bis 70 %: gemischt.
 *  - geneigte Fläche nach Ausrichtung in vier Seiten zur Längsachse geteilt.
 *    Eine Seite mit 85 %: Pultdach. Beide Stirnseiten zusammen ab 15 %: Walmdach.
 *    Sonst Satteldach; der First liegt quer zur Ausrichtung der grössten Fläche.
 */
export function dachformSchaetzen(dach: Dachflaeche[], richtung: number): Dachschaetzung {
  const total = dach.reduce((s, d) => s + d.flaeche, 0);
  const flach = dach.filter((d) => d.azimut === null || d.neigung <= 5).reduce((s, d) => s + d.flaeche, 0);
  const geneigt = dach.filter((d) => d.azimut !== null && d.neigung > 5);
  const gA = total - flach;
  const neigung = gA > 0 ? geneigt.reduce((s, d) => s + d.neigung * d.flaeche, 0) / gA : null;
  const anteilFlach = total > 0 ? flach / total : 1;
  if (anteilFlach >= 0.7 || !geneigt.length) {
    return { form: 'Flachdach', neigung: null, firstRichtung: null, annahme: true, grund: `${Math.round(anteilFlach * 100)} % der Dachfläche flach (≤ 5°)` };
  }
  // Vier Seiten: Normale quer zur Längsachse (Traufseiten) oder längs (Stirnseiten)
  const seiten = [0, 0, 0, 0];
  for (const d of geneigt) {
    const az = d.azimut as number;
    const i = [richtung + 90, richtung + 270, richtung, richtung + 180].map((s, k) => [winkel(az, s), k]).sort((a, b) => a[0] - b[0])[0][1];
    seiten[i] += d.flaeche;
  }
  const groesste = geneigt.reduce((a, b) => (b.flaeche > a.flaeche ? b : a));
  const firstRichtung = ((((groesste.azimut as number) + 90) % 180) + 180) % 180;
  const stirn = (seiten[2] + seiten[3]) / gA, trauf = (seiten[0] + seiten[1]) / gA;
  const max = Math.max(...seiten) / gA;
  const pct = (x: number) => `${Math.round(x * 100)} %`;
  let form: Dachform;
  let grund: string;
  if (anteilFlach >= 0.3) { form = 'gemischt'; grund = `${pct(anteilFlach)} flach, ${pct(1 - anteilFlach)} geneigt`; }
  else if (max >= 0.85) { form = 'Pultdach'; grund = `${pct(max)} der geneigten Fläche zu einer Seite`; }
  else if (Math.min(seiten[2], seiten[3]) / gA >= 0.05 && Math.min(seiten[0], seiten[1]) / gA >= 0.05 && Math.min(stirn, trauf) >= 0.15) {
    form = 'Walmdach'; grund = `alle vier Seiten geneigt, kleinere Seiten ${pct(Math.min(stirn, trauf))}`;
  } else { form = 'Satteldach'; grund = `zwei Seiten tragen ${pct(Math.max(stirn, trauf))} der geneigten Fläche`; }
  return { form, neigung: neigung === null ? null : Math.round(neigung), firstRichtung: form === 'Pultdach' ? null : Math.round(firstRichtung), annahme: true, grund };
}

export function typMessen(g: GemessenesGebaeude): Typ {
  const m = rechteckMasse(g.umriss);
  const h = (x: number | null) => (x !== null && g.gelaende !== null ? Math.round((x - g.gelaende) * 10) / 10 : null);
  return {
    egid: g.egid,
    laenge: Math.round(m.laenge * 10) / 10,
    tiefe: Math.round(m.tiefe * 10) / 10,
    proportion: Math.round((m.laenge / Math.max(m.tiefe, 0.1)) * 100) / 100,
    richtung: Math.round(m.richtung),
    dachaufsicht: g.dachaufsicht,
    traufhoehe: h(g.traufe),
    firsthoehe: h(g.first),
    geschosse: g.gwr?.gastw ?? null,
    dach: dachformSchaetzen(g.dach, m.richtung),
  };
}

/** Kürzeste Entfernung zweier Umrisse (Rechtecke), 0 bei Berührung. */
export function umrissAbstand(a: Punkt[], b: Punkt[]): number {
  let d = Infinity;
  for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) {
    d = Math.min(d, abstandStrecken(a[i], a[(i + 1) % a.length], b[j], b[(j + 1) % b.length]));
  }
  return d;
}

/** Ab dieser Dachaufsicht zählt ein Gebäude als Hauptbau (kleiner: Garage, Schopf, Gartenhaus). Annahme. */
export const HAUPTBAU_AB = 40;

export interface Umgebung {
  name: string;
  radius: number;
  hauptbauten: number;
  nebenbauten: number;
  /** Mediane der Hauptbauten. */
  laenge: number | null;
  tiefe: number | null;
  proportion: number | null;
  koernung: number | null;
  traufhoehe: number | null;
  firsthoehe: number | null;
  geschosse: number | null;
  /** Kürzester Abstand je Hauptbau zum nächsten Hauptbau, Median. */
  abstand: number | null;
  /** Hauptbauten, die an einen anderen anstossen (unter 0.5 m): geschlossene Bauweise. */
  angebaut: number;
  dachformen: Record<Dachform, number>;
  /** Mittlere Neigung der geneigten Dächer (Median). */
  neigung: number | null;
  /** Anteil der Firste parallel (≤ 30°) zur Hangfalllinie und zur Strasse. */
  firstZumHang: { parallel: number; quer: number; anzahl: number } | null;
  firstZurStrasse: { parallel: number; quer: number; anzahl: number } | null;
  hang: UmgebungRoh['hang'];
  strasse: UmgebungRoh['strasse'];
  typen: Typ[];
}

export function umgebungMessen(roh: UmgebungRoh, ohne: (number | null)[] = []): Umgebung {
  const alle = roh.gebaeude.filter((g) => !(g.egid !== null && ohne.includes(g.egid)));
  const haupt = alle.filter((g) => g.dachaufsicht >= HAUPTBAU_AB);
  const typen = haupt.map(typMessen);
  const r1 = (x: number | null) => (x === null ? null : Math.round(x * 10) / 10);
  const dachformen: Record<Dachform, number> = { Flachdach: 0, Satteldach: 0, Walmdach: 0, Pultdach: 0, gemischt: 0 };
  for (const t of typen) dachformen[t.dach.form]++;
  const abst = haupt.map((g, i) => Math.min(...haupt.filter((_, j) => j !== i).map((h) => umrissAbstand(g.umriss, h.umriss))));
  const zu = (achse: number | undefined) => {
    if (achse === undefined) return null;
    const f = typen.map((t) => t.dach.firstRichtung).filter((x): x is number => x !== null);
    if (!f.length) return null;
    return { parallel: f.filter((x) => achsenWinkel(x, achse) <= 30).length, quer: f.filter((x) => achsenWinkel(x, achse) >= 60).length, anzahl: f.length };
  };
  return {
    name: roh.name,
    radius: roh.radius,
    hauptbauten: haupt.length,
    nebenbauten: alle.length - haupt.length,
    laenge: r1(median(typen.map((t) => t.laenge))),
    tiefe: r1(median(typen.map((t) => t.tiefe))),
    proportion: r1(median(typen.map((t) => t.proportion))),
    koernung: r1(median(typen.map((t) => t.dachaufsicht))),
    traufhoehe: r1(median(typen.map((t) => t.traufhoehe).filter((x): x is number => x !== null))),
    firsthoehe: r1(median(typen.map((t) => t.firsthoehe).filter((x): x is number => x !== null))),
    geschosse: median(typen.map((t) => t.geschosse).filter((x): x is number => x !== null)),
    abstand: r1(median(abst.filter((x) => Number.isFinite(x)))),
    angebaut: abst.filter((x) => x < 0.5).length,
    dachformen,
    neigung: median(typen.map((t) => t.dach.neigung).filter((x): x is number => x !== null)),
    firstZumHang: roh.hang && roh.hang.neigungProzent >= 3 ? zu(roh.hang.richtung % 180) : null,
    firstZurStrasse: zu(roh.strasse?.richtung),
    hang: roh.hang,
    strasse: roh.strasse,
    typen,
  };
}
