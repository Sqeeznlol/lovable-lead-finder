/**
 * Stufe 2 des Smart-Architekten: was im Baufeld Platz hat.
 *
 * Gesetzt werden Häuser mit rechteckigem Grundriss, wie sie in einer
 * Volumenstudie üblich sind. Für jede Richtung der Grundstücksgrenzen und
 * für mehrere Längen und Tiefen wird das Baufeld neu gerechnet (längere
 * Fassaden brauchen wegen des Mehrlängenzuschlags mehr Abstand) und das
 * grösste Rechteck darin gesucht. Das erste Haus nimmt, was die Ziffer
 * zulässt; reicht ein Haus nicht, kommt ein zweites dazu, im Abstand der
 * Summe beider Grenzabstände (§ 271 PBG).
 *
 * Zwei Varianten:
 *
 *   realistisch   Häuser bis 15 m Tiefe (das Modell des Kantons rechnet mit
 *                 12 m, Spanne 10 bis 15 m), Vollgeschosse und Attika
 *   maximal       was das Recht höchstens hergibt: Häuser bis 22 m Tiefe
 *                 und ein Untergeschoss mit Wohnräumen, wo die Zone eines
 *                 zulässt. Beides hängt am Entwurf und am Gelände.
 *
 * Ein gemeinsames Projekt mit Nachbarn ist dieselbe Rechnung auf dem
 * zusammengelegten Grundstück (`dazu`).
 *
 * Die Ausnützung zählt die Fläche innerhalb der Aussenwand in den
 * Vollgeschossen (§ 255 PBG). Flächen im Attika- und im Untergeschoss
 * zählen nur, soweit sie je Geschoss die Fläche eines mittleren
 * Vollgeschosses überschreiten; das Attika ist kleiner als das Geschoss
 * darunter, also frei. Darum ist die Fläche der Studie grösser als
 * Ausnützung mal Grundstück, wie in den vier Studienaufträgen für die
 * Dietlikerstrasse (Hauptnutzfläche 1.13 bis 1.20 mal die anrechenbare).
 *
 * Julians Praxisformel rechnet CALC weiter; die Studie ersetzt sie nicht.
 */
import { MINDESTABSTAND, baufeldVorbereiten, grenzabstand, grundstueckParzellen } from '@/lib/architekt/baufeld';
import {
  enthaelt, flaecheMass, gemeinsam, groesstesRechteck, groesstesStueck, hauptrichtungen, mitAbstand, ohne, rechteckMit,
  type Punkt, type Rechteck, type Vieleck,
} from '@/lib/architekt/geometrie';
import type { Annahme, Baukoerper, Baurecht, Geschoss, Herkunft, Lage, Variante } from '@/lib/architekt/typen';
import { KERNZONE_BEFUND } from '@/lib/architekt/zuerich-q';
import { PARK_ANTEIL, parkAmStueck } from '@/lib/architekt/bewertung';
import { besonnung, grundrissAmOrt, hangUnterHaus, himmelsrichtung, ortsanalyse, winkelZwischen, wohnseiteAmOrt, type Ort } from '@/lib/architekt/projekt/ort';

export interface VolumenAnnahmen {
  /** Höhe eines Geschosses von Boden zu Boden, Meter. */
  geschosshoehe: number;
  /** Dicke der Aussenwand, Meter. */
  wand: number;
  /** Grösste Tiefe eines Hauses, Meter: realistisch und im Höchstfall. */
  tiefeRealistisch: number;
  tiefeMaximal: number;
  /** Kleinstes Haus, das noch gesetzt wird: Länge und Tiefe in Metern. */
  mindestLaenge: number;
  mindestTiefe: number;
  /** Anteil Hauptnutzfläche an der Fläche innerhalb der Aussenwand. */
  hnfFaktor: number;
  /** Höchstens so viele Häuser. */
  haeuser: number;
  /**
   * Grösse eines Hauses mit wenigen Wohnungen (Lachen W2, eine Wohnung je Geschoss), Meter: eigene Annahme der Studie,
   * das Reglement nennt keine Grösse (Art. 19 Abs. 3 PBR Lachen begrenzt nur die Wohneinheiten). Verstellbar.
   */
  kleinhausLaenge: number;
  kleinhausTiefe: number;
}

/**
 * Das kleine Haus, wo das Reglement wenige Wohneinheiten je Baute vorsieht (Lachen W2): eine Wohnung je Geschoss
 * neben dem Treppenhaus ohne Lift. Die Grösse ist eine Annahme (`kleinhausLaenge`, `kleinhausTiefe`): das Reglement
 * begrenzt die Wohneinheiten, nicht die Grösse eines Hauses. Höchstens so viele Häuser setzt die Studie.
 */
export const KLEINHAUS = { laenge: 15, tiefe: 12, hoechstens: 14 };

/**
 * Die grosse Villa mit höchstens drei Wohnungen (eine je Geschoss, Wohnungen um 300 m²): 20 × 19.5 m. Annahme aus dem
 * Vergleich mit einem Entwicklungsdossier für Lachen (19. Dezember 2026), nicht aus dem Recht; die Variante «Wenige
 * grosse Villen» rechnet damit.
 */
export const VARIANTE_TITEL: Record<Variante['art'], string> = {
  realistisch: 'Realistisch', maximal: 'Maximal', villen: 'Wenige grosse Villen', verdichtet: 'Verdichtete Bauweise (Art. 13)',
};

export const VILLA = { laenge: 20, tiefe: 19.5 };

/**
 * Flächennutzungsziffer nach Art. 11 Abs. 1 Satz 2 PBR Lachen: übersteigt die Zahl der Geschosse den Normwert der Zone,
 * sinkt die Ziffer im selben Verhältnis (FNZ × BGZ ÷ Geschosse). Bis zum Normwert gilt sie unverändert.
 */
export function fnzBeiGeschossen(fnz: number, normBgz: number, geschosse: number): number {
  return geschosse > normBgz ? (fnz * normBgz) / geschosse : fnz;
}

export const VOLUMEN_ANNAHMEN: VolumenAnnahmen = {
  geschosshoehe: 3.0, wand: 0.4, tiefeRealistisch: 15, tiefeMaximal: 22, mindestLaenge: 10, mindestTiefe: 9, hnfFaktor: 0.77, haeuser: 3,
  kleinhausLaenge: KLEINHAUS.laenge, kleinhausTiefe: KLEINHAUS.tiefe,
};

const MODELL: Herkunft = { art: 'annahme', quelle: 'Annahme nach dem «Modell zur Berechnung der maximal zulässigen Geschossfläche» des Kantons Zürich (Dezember 2021)' };
const LAENGEN = [10, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 45, 50, 60];
const TIEFEN = [9, 10, 12, 14, 15, 18, 20, 22];

const de = (n: number, s = 0) => n.toLocaleString('de-CH', { maximumFractionDigits: s });

/**
 * Gelände an der Talfassade über einer Höhe (dem Boden des Untergeschosses), Meter: gemittelt über Ecken und Mitte
 * der Kante, die am weitesten in Fallrichtung liegt. Positiv: dort steckt der Boden im Erdreich.
 */
export function talGelaende(lage: Pick<Lage, 'gelaende'>, ring: Punkt[], fall: number, boden: number): number | null {
  const d: Punkt = [Math.cos(fall), Math.sin(fall)];
  let best = -Infinity, kante: [Punkt, Punkt] | null = null;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6) continue;
    const t = ((a[0] + b[0]) / 2) * d[0] + ((a[1] + b[1]) / 2) * d[1];
    if (t > best) { best = t; kante = [a, b]; }
  }
  if (!kante) return null;
  const [a, b] = kante;
  const z = [a, b, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as Punkt].map(p => gelaendeBei(lage, p)).filter((x): x is number => x != null);
  return z.length ? z.reduce((s, x) => s + x, 0) / z.length - boden : null;
}

/** Gelände an einem Punkt, aus den geladenen Höhen gemittelt (näher zählt mehr). Null ohne Höhen. */
export function gelaendeBei(lage: Pick<Lage, 'gelaende'>, p: Punkt): number | null {
  if (!lage.gelaende.length) return null;
  let s = 0, g = 0;
  for (const h of lage.gelaende) {
    const d = Math.hypot(h.punkt[0] - p[0], h.punkt[1] - p[1]);
    if (d < 0.01) return h.hoehe;
    s += h.hoehe / (d * d); g += 1 / (d * d);
  }
  return s / g;
}

/** Der Bonus, der auf die Grundziffer zählt: der grössere von Familien- und Arealbonus, wie CALC ihn rechnet. */
export function bonusFuer(recht: Baurecht, grundstueckM2: number): { wert: number; text: string | null } {
  const b = recht.bonus;
  if (!b) return { wert: 0, text: null };
  const areal = b.arealAb != null && grundstueckM2 >= b.arealAb ? b.areal : 0;
  if (areal > b.familie) return { wert: areal, text: `Arealüberbauung +${de(areal * 100)} % (ab ${de(b.arealAb!)} m²; ${b.herkunft.quelle})` };
  if (b.familie > 0) return { wert: b.familie, text: `Familienwohnungen +${de(b.familie * 100)} % (${b.herkunft.quelle})` };
  return { wert: 0, text: null };
}

/** Wohin die Hauptwohnseite eines Hauses dieser Richtung schaut: die Längsseite, die mehr nach Süden zeigt; liegt das Haus Nord-Süd, nach Westen. */
export function hauptseiteFuer(richtung: number): number {
  const a = richtung + Math.PI / 2, b = richtung - Math.PI / 2;
  const sa = Math.sin(a), sb = Math.sin(b);
  if (Math.abs(sa - sb) > 0.2) return sa < sb ? a : b;
  return Math.cos(a) < Math.cos(b) ? a : b;
}

interface Rahmen {
  art: Variante['art'];
  n: number;
  gh: number;
  hoehe: number;
  /** Was ein Haus von l × t Metern von der Ziffer braucht, und wie lang es höchstens sein darf, um `rest` nicht zu überschreiten. */
  bedarf(l: number, t: number): number;
  laengeFuer(rest: number, t: number): number;
  attikaTiefe(t: number): number;
}

export interface VolumenWahl {
  /** Nummern von Nachbarparzellen, die zum Grundstück gehören. */
  dazu?: string[];
  annahmen?: Partial<VolumenAnnahmen>;
  /** Der Teil der Hauptparzelle, der in der gerechneten Zone liegt (0 bis 1): nur er zählt für die Ziffer (§ 259 PBG). */
  anteilInZone?: number;
  /** Zuschlag auf die Flächennutzungsziffer (Art. 13 Abs. 3 mit Art. 28 Abs. 1 lit. c PBR Lachen: + 0.1), mit Quelle. */
  zifferPlus?: { wert: number; text: string; herkunft: Herkunft };
  /** Die Hauptrichtung der ganzen Anlage (Radiant): die Häuser stehen nur parallel oder rechtwinklig dazu (eine Parzelle
   * in zwei Zonen hat eine Ordnung, Jury zu c50fbe6, Befund 3). */
  richtung?: number;
  /** Nur intern: die Zone ohne Ziffer wird mit dieser Zahl Vollgeschosse gerechnet (siehe `variante`). */
  huelleGeschosse?: number;
}

/** Warum sich nichts rechnen lässt, in einem Satz; oder die Variante. */
/**
 * Was die Setzung zur Hauptwohnseite dazusagt. Über Eck bleibt die Sonnenseite die Hauptwohnseite (Wohnen/Essen an
 * der Stirnseite zur Sonne, nur die Zimmer schauen nach hinten): dort stand «der Grundriss wendet die Wohnseite nach
 * Norden», und im Plan «Wohnseite N» (Julians PDF von Lachen). Nur wo das Wohnen wirklich auf die andere Seite geht,
 * ist mit der Gemeinde zu klären, welche als Hauptwohnseite gilt.
 */
export function hauptseiteKlammer(hauptseite: number, gr: { vorn: number; typ: string }): string {
  if (winkelZwischen(hauptseite, gr.vorn) <= 0.1) return '';
  if (gr.typ === 'ueberEck') return ` (Wohnen/Essen über Eck zur Sonne, die Zimmer nach ${himmelsrichtung(gr.vorn)})`;
  return ` (der Grundriss wendet die Wohnseite nach ${himmelsrichtung(gr.vorn)}: welche Seite als Hauptwohnseite gilt, mit der Gemeinde klären)`;
}

export function variante(lage: Lage, recht: Baurecht, art: Variante['art'], wahl: VolumenWahl = {}): Variante | { grund: string } {
  // Zone ohne Ziffer (Quartiererhaltungszone der Stadt Zürich): die Hülle rechnet, die Ausnützung ist ein Ergebnis.
  const huelle = !recht.ziffer && !!recht.bauweise;
  const a0 = { ...VOLUMEN_ANNAHMEN, ...wahl.annahmen };
  // Im geschlossenen Blockrand sind schmale Häuser üblich (Parzellen von 6 bis 8 m Front): kleinstes Haus 6 × 6.5 m.
  const a = huelle ? { ...a0, mindestLaenge: Math.min(a0.mindestLaenge, 6), mindestTiefe: Math.min(a0.mindestTiefe, 6.5) } : a0;
  const dazu = wahl.dazu ?? [];
  const parzellen = grundstueckParzellen(lage, dazu);
  const F = parzellen.reduce((s, p) => s + p.flaeche, 0);
  // Für die Ziffer zählt, was in der Zone liegt: der Rest der Hauptparzelle (andere Zone, Wald, Landwirtschaft) nicht.
  const inZone = Math.max(0, Math.min(1, wahl.anteilInZone ?? 1));
  const Fz = F - lage.parzelle.flaeche * (1 - inZone);
  if (!recht.ziffer && recht.kernzone) return { grund: KERNZONE_BEFUND };
  if (!recht.ziffer && !huelle) return { grund: 'Die Zone nennt weder Ausnützungs- noch Baumassenziffer.' };
  // Ohne Ziffer begrenzen Abstände die Höhe: über 12 m wächst der kantonale Mindestabstand rückwärtig, und auf einer
  // schmalen Parzelle hat das Haus mit allen Geschossen dann keinen Platz mehr. Gerechnet wird darum jede Zahl der
  // Vollgeschosse bis zur Zone, und es gilt die mit der grössten Fläche (gleich viel: die mit mehr Geschossen).
  if (huelle && wahl.huelleGeschosse == null && recht.vollgeschosse) {
    const N = recht.vollgeschosse.wert;
    let best: Variante | null = null, grund = '';
    for (let k = N; k >= 1; k--) {
      const v = variante(lage, recht, art, { ...wahl, huelleGeschosse: k });
      if ('grund' in v) { grund ||= v.grund; continue; }
      if (!best || v.innen > best.innen + 0.5) best = v;
      else break;
    }
    if (!best) return { grund };
    if (best.vollgeschosse < N) best.annahmen.unshift({ titel: 'Vollgeschosse', wert: `${best.vollgeschosse} statt ${N}: mit mehr Geschossen bringt das Haus zwischen den Abständen weniger Fläche (über 12 m Höhe wächst der kantonale Mindestabstand)`, herkunft: { art: 'berechnet', quelle: 'berechnet aus Hülle und Baufeld' } });
    return best;
  }
  if (wahl.huelleGeschosse != null && recht.vollgeschosse) recht = { ...recht, vollgeschosse: { ...recht.vollgeschosse, wert: wahl.huelleGeschosse } };

  // Ohne Ziffer eine Ziffer, die nie begrenzt: so füllen die Häuser die Hülle, und gemessen wird, was sie bringen.
  const ziffer: NonNullable<Baurecht['ziffer']> = recht.ziffer ?? { art: 'AZ', wert: 100, herkunft: recht.bauweise!.aufFlucht };
  const az = ziffer.art === 'AZ';
  // Schwyz: die Flächennutzungsziffer begrenzt die Innengrundfläche, nicht die Geschossfläche (Art. 11 Abs. 1 PBR).
  const grundfl = az && !!ziffer.grundflaeche;
  const gross = art === 'maximal' || art === 'verdichtet';

  // ---- Geschosse: die Zahl der Zone; wo sie keine nennt (Baumasse), was in die Höhe der Fassade passt.
  let gh = a.geschosshoehe;
  let n = recht.vollgeschosse?.wert ?? (recht.hoehe ? Math.max(1, Math.floor(recht.hoehe.wert / gh + 1e-9)) : 0);
  if (!n) return { grund: 'Die Zone nennt weder Vollgeschosse noch eine Höhe.' };
  if (recht.hoehe && n * gh > recht.hoehe.wert + 1e-9) {
    // Die Geschosse müssen unter die Höhe der Zone: erst niedriger, bis zum Mindestmass des Modells, dann eines weniger.
    gh = Math.max(2.7, recht.hoehe.wert / n);
    while (n > 1 && n * gh > recht.hoehe.wert + 1e-9) n--;
  }
  const nNachHoehe = n;

  const unten = gross && az && (recht.untergeschosse?.wert ?? 0) > 0;
  // Wer auf das anrechenbare Untergeschoss verzichtet, bekommt wo die Bauordnung es so will die höhere Ziffer (Maur W1/25, Art. 34).
  const ohneUg = !unten ? ziffer.ohneUntergeschoss ?? null : null;
  const bonus = bonusFuer(recht, Fz);
  const plus = grundfl ? wahl.zifferPlus ?? null : null;
  // Die Studie setzt nie mehr Geschosse als die Baugeschosszahl: Art. 11 Satz 2 mindert darum hier nicht (n ≤ BGZ).
  const zulaessig = grundfl
    ? (fnzBeiGeschossen(ziffer.wert, recht.vollgeschosse?.wert ?? n, n) + (plus?.wert ?? 0)) * Fz
    : (ohneUg?.wert ?? ziffer.wert) * Fz * (1 + bonus.wert);
  const w2 = 2 * a.wand;
  const dachErlaubt = (recht.attika?.wert ?? 0) > 0 || (recht.dachgeschosse?.wert ?? 0) > 0 || (!az && (recht.dachhoehe?.wert ?? 0) >= gh);
  const rahmen = (zahl: number): Rahmen => {
    const hoehe = zahl * gh;
    // Unter einer Gesamthöhe muss auch das Attika Platz haben; unter Gebäude- und Fassadenhöhe steht es darüber.
    const dach = dachErlaubt && (recht.hoehe?.name !== 'Gesamthöhe' || (zahl + 1) * gh <= recht.hoehe.wert + 1e-9);
    // Wo die Bauordnung das Attika ab einem Anteil als Vollgeschoss zählt (Schwyz, 60 %), bleibt es darunter:
    // gemessen an der äusseren Fläche, die innere ist dann kleiner (Art. 9 Abs. 2 PBR Lachen nennt die Innengrundfläche).
    const anteil = recht.attikaHoechstAnteil?.wert ?? null;
    const attikaTiefe = (t: number) => { let ta = t - 2 * recht.attikaRuecksprung.wert * gh; if (anteil != null) ta = Math.min(ta, anteil * t); return dach && ta >= 4.5 ? ta : 0; };
    // FNZ: jedes Haus braucht seine Innengrundfläche, einmal, gleich wie viele Geschosse es hat.
    if (grundfl) return { art, n: zahl, gh, hoehe, attikaTiefe, bedarf: (l, t) => (l - w2) * (t - w2), laengeFuer: (rest, t) => rest / (t - w2) + w2 };
    return az ? {
      art, n: zahl, gh, hoehe, attikaTiefe,
      bedarf: (l, t) => zahl * (l - w2) * (t - w2),
      laengeFuer: (rest, t) => rest / (zahl * (t - w2)) + w2,
    } : {
      art, n: zahl, gh, hoehe, attikaTiefe,
      // Die Baumasse zählt das ganze Volumen über Boden, das Dach inbegriffen (§ 258 PBG).
      bedarf: (l, t) => l * (t * hoehe + attikaTiefe(t) * gh),
      laengeFuer: (rest, t) => rest / (t * hoehe + attikaTiefe(t) * gh),
    };
  };
  // Auf einem kleinen Grundstück braucht schon das kleinste Haus mit allen Geschossen mehr, als die Ziffer hergibt:
  // dann ein Geschoss weniger, statt über die Ziffer zu bauen (gemessen: 110 bis 126 % auf 300 bis 400 m²).
  let r = rahmen(n);
  while (n > 1 && r.bedarf(a.mindestLaenge, a.mindestTiefe) > zulaessig + 0.01) r = rahmen(--n);
  if (r.bedarf(a.mindestLaenge, a.mindestTiefe) > zulaessig + 0.01) {
    return { grund: `Schon ein Haus von ${de(a.mindestLaenge)} × ${de(a.mindestTiefe)} m mit einem Geschoss braucht mehr als die ${de(zulaessig)} ${az ? 'm² anrechenbare Fläche' : 'm³ Baumasse'}, die die Ziffer zulässt.` };
  }
  const hoehe = r.hoehe;
  const attikaTiefe = r.attikaTiefe;
  // Über 12 m wächst der kantonale Mindestabstand um die Mehrhöhe (§ 270 Abs. 2 PBG); zwischen zwei Häusern für beide.
  const mehrhoehe = hoehe > 12 ? Math.min(16.5, MINDESTABSTAND + hoehe - 12) : 0;

  const vorbereitet = baufeldVorbereiten(lage, recht, dazu);
  // Wo das Reglement «in der Regel» höchstens wenige Wohneinheiten je Baute vorsieht (Lachen W2: 3, Art. 19 Abs. 3
  // PBR), setzt die realistische Variante kleine Häuser mit einer Wohnung je Geschoss: Ein-, Zwei- und
  // Dreifamilienhäuser. Mehrfamilienhäuser rechnet nur die Variante «maximal», mit Vorbehalt (`vorbehalt`).
  const jeBaute = art === 'realistisch' || art === 'villen' ? recht.wohneinheitenJeBaute?.wert ?? null : null;
  // Wie gross ein solches Haus ist, sagt das Reglement nicht: kleine Häuser (Annahme, verstellbar) oder grosse Villen.
  const haus = art === 'villen' ? VILLA : { laenge: a.kleinhausLaenge, tiefe: Math.min(a.kleinhausTiefe, a.tiefeRealistisch) };
  // Ohne Ziffer: das Haus nimmt die Bautiefe der Zone ganz (Randbebauung), realistisch höchstens 15 m.
  const tMax = huelle ? Math.min(recht.bauweise!.bautiefe?.wert ?? a.tiefeRealistisch, gross ? a.tiefeMaximal : a.tiefeRealistisch)
    : jeBaute ? haus.tiefe : gross ? a.tiefeMaximal : a.tiefeRealistisch;
  const lMax = jeBaute ? Math.min(haus.laenge, recht.gebaeudelaenge?.wert ?? 60) : recht.gebaeudelaenge?.wert ?? 60;
  const leer = vorbereitet.fuer();
  const aussen = groesstesStueck(leer.grundstueck);
  // Der Ort vor dem ersten Haus: Zugang, Lärm, Sonne, Schatten, Gelände (projekt/ort.ts).
  const ort: Ort = ortsanalyse(lage, leer.grenze, leer.grundstueck);
  const wohnseite = (richtung: number) => wohnseiteAmOrt(hauptseiteFuer(richtung), ort).vorn;
  // Sonne auf der Wohnseite: drei Punkte der Fassade im Erdgeschoss am 20. März, mit dem Schatten der Nachbarn.
  const sonnig = (h: Rechteck, hs: number) => {
    const mx = h.mitte[0] + Math.cos(hs) * h.tiefe / 2, my = h.mitte[1] + Math.sin(hs) * h.tiefe / 2;
    const ex = Math.cos(hs + Math.PI / 2), ey = Math.sin(hs + Math.PI / 2);
    const b = [-0.25, 0, 0.25].map(f => besonnung([mx + ex * f * h.laenge, my + ey * f * h.laenge], hs, ort.sonne.maerz, ort.nachbarhaeuser));
    return { anteil: b.reduce((x, y) => x + y.anteil, 0) / 3, ohne: b.reduce((x, y) => x + y.ohneSchatten, 0) / 3 };
  };
  if (!aussen) return { grund: 'Das Grundstück hat keinen Umriss.' };
  const richtungen: number[] = [];
  for (const h of hauptrichtungen(aussen[0]).slice(0, 3)) for (const w of [h.richtung, h.richtung + Math.PI / 2]) {
    const x = ((w % Math.PI) + Math.PI) % Math.PI;
    if (!richtungen.some(y => Math.abs(Math.sin(x - y)) < 0.09)) richtungen.push(x);
  }
  if (!richtungen.length) richtungen.push(0, Math.PI / 2);
  if (wahl.richtung != null) {
    const x = ((wahl.richtung % Math.PI) + Math.PI) % Math.PI;
    richtungen.splice(0, richtungen.length, x, (x + Math.PI / 2) % Math.PI);
  }

  // ---- Häuser setzen. Ein grosses Haus braucht wegen des Mehrlängenzuschlags mehr Abstand als zwei kleine: darum
  // wird die Ziffer auch auf zwei und auf drei Häuser verteilt versucht, und der Plan mit der grössten Fläche gilt.
  const streifen = recht.anStrasse;
  const imStreifen = (h: Rechteck): boolean => !!streifen && h.ring.every(p => vorbereitet.hinterFlucht(p) <= streifen.tiefe + 0.3);
  const schaut = (wohin: number, nx: number, ny: number) => Math.cos(wohin) * nx + Math.sin(wohin) * ny > 0.99;
  // Eine Anlage hat eine Ordnung (Julian zu Lachen 151: «warum sehen die alle so aus?»; Jurykriterium Setzung): alle
  // Häuser parallel oder rechtwinklig zum ersten, das die Richtung aus Grenze und Ort nimmt. Frei gedrehte Häuser
  // gelten nur, wenn die Ordnung mehr als 2 % der Ziffer kostet (`frei`), und das steht dann als Satz da.
  const gebunden = (zu: number) => {
    const x = ((zu % Math.PI) + Math.PI) % Math.PI, y = (x + Math.PI / 2) % Math.PI;
    return [x, y, ...richtungen.filter(r => Math.abs(Math.sin(2 * (r - x))) < 0.035 && Math.abs(Math.sin(r - x)) > 0.01 && Math.abs(Math.cos(r - x)) > 0.01)];
  };
  // Gemeinsame Fluchten: ein Haus rückt bis 6 m, damit eine Fassade oder Achse in der Flucht eines gesetzten Hauses
  // steht, solange es ganz im freien Feld bleibt. Was mehr Fluchten teilt, gewinnt; bei Gleichstand der kürzere Weg.
  const fluchten = (h: Rechteck, haeuser: Rechteck[], stueck: Vieleck): Rechteck => {
    const ux = Math.cos(h.richtung), uy = Math.sin(h.richtung), vx = -uy, vy = ux;
    const spanne = (ring: Punkt[], ax: number, ay: number) => { const w = ring.map(p => (p[0] - h.mitte[0]) * ax + (p[1] - h.mitte[1]) * ay); return [Math.min(...w), Math.max(...w)]; };
    const kand = (ax: number, ay: number, halb: number) => {
      const d = new Set<number>([0]);
      for (const g of haeuser) {
        if (Math.abs(Math.sin(2 * (g.richtung - h.richtung))) > 0.035) continue;
        const [a0, a1] = spanne(g.ring, ax, ay);
        for (const x of [a0 + halb, a1 - halb, (a0 + a1) / 2, a1 + halb, a0 - halb]) if (Math.abs(x) <= 6) d.add(Math.round(x * 100) / 100);
      }
      return [...d];
    };
    const du = kand(ux, uy, h.laenge / 2), dv = kand(vx, vy, h.tiefe / 2);
    if (du.length === 1 && dv.length === 1) return h;
    const zaehlen = (r: Rechteck) => {
      let n = 0;
      for (const g of haeuser) {
        if (Math.abs(Math.sin(2 * (g.richtung - h.richtung))) > 0.035) continue;
        for (const [ax, ay] of [[ux, uy], [vx, vy]]) {
          const [a0, a1] = spanne(g.ring, ax, ay), [b0, b1] = spanne(r.ring, ax, ay);
          if (Math.abs(a0 - b0) < 0.05 || Math.abs(a1 - b1) < 0.05 || Math.abs((a0 + a1) / 2 - (b0 + b1) / 2) < 0.05) n++;
        }
      }
      return n;
    };
    let best = { r: h, n: zaehlen(h), weg: 0 };
    for (const a of du) for (const b of dv) {
      if (!a && !b) continue;
      const r = rechteckMit(h, h.laenge, h.tiefe, [h.mitte[0] + a * ux + b * vx, h.mitte[1] + a * uy + b * vy]);
      const n = zaehlen(r), weg = Math.hypot(a, b);
      if (n < best.n || (n === best.n && weg >= best.weg)) continue;
      if (flaecheMass(ohne([[r.ring]], [stueck])) > 0.05) continue;
      best = { r, n, weg };
    }
    return best.r;
  };
  const setzen = (anzahl: number, frei = false): { haeuser: Rechteck[]; rest: number; wahl: { sonne: number; ohne: number; verlust: number; sonneBest: number }[] } => {
    const haeuser: Rechteck[] = [];
    const wahl: { sonne: number; ohne: number; verlust: number; sonneBest: number }[] = [];
    let rest = zulaessig;
    while (haeuser.length < anzahl && rest > zulaessig * 0.03) {
      // Jedes Haus nimmt seinen Teil von dem, was noch offen ist.
      const teil = rest / (anzahl - haeuser.length);
      let best: { r: Rechteck; wert: number; ueber: number; sonne: number; ohne: number; stueck: Vieleck | null } | null = null;
      // Wie ein Architekt: was gleich viel bringt, steht mit der Wohnseite an der Sonne. Die Ausnützung kostet das nie:
      // eine sonnigere Lage, die bis 2 % weniger bringt, steht nur als Satz da (`sonniger`).
      let sonniger: { wert: number; sonne: number } | null = null;
      const band = Math.max(0.5, teil * 0.02);
      for (const richtung of frei || !haeuser.length ? richtungen : gebunden(haeuser[0].richtung)) for (const T of TIEFEN) {
        if (T > tMax + 1e-9) continue;
        const hs = wohnseite(richtung);
        const fassaden = [
          { n: [-Math.sin(richtung), Math.cos(richtung)], lang: true }, { n: [Math.sin(richtung), -Math.cos(richtung)], lang: true },
          { n: [Math.cos(richtung), Math.sin(richtung)], lang: false }, { n: [-Math.cos(richtung), -Math.sin(richtung)], lang: false },
        ];
        // Länger als nötig muss das Haus nicht sein: so trägt es auch nur den Mehrlängenzuschlag, den es braucht.
        // Zuerst die nötige Länge, dann kürzere: hat das Haus in voller Grösse Platz, bringt ein kürzeres nicht mehr.
        const noetig = Math.min(lMax, Math.max(T, a.mindestLaenge, r.laengeFuer(teil, T)));
        for (const L of [noetig, ...LAENGEN.filter(x => x < noetig - 0.5 && x >= T).reverse()]) {
          const feld = vorbereitet.fuer({ richtung, laenge: L, tiefe: T, hoehe, hauptseite: hs });
          // Zum schon gesetzten Haus die Summe der beiden Grenzabstände (§ 271 PBG): je Seite nach den Fassaden, die
          // sich gegenüberstehen, vor einer Hauptwohnseite mit dem grossen Grundabstand. Wo die Bauordnung im
          // Streifen an der Strasse einen kleineren Grundabstand kennt (Kloten Art. 56), gilt er für Häuser, die
          // ganz in diesem Streifen stehen.
          const suchen = (vorn: boolean): Rechteck | null => {
            let frei = feld.flaeche;
            for (const g of haeuser) {
              const gHs = wohnseite(g.richtung), gVorn = imStreifen(g);
              const kanten = g.ring.map((p, i) => {
                const q = g.ring[(i + 1) % 4];
                const mx = (p[0] + q[0]) / 2 - g.mitte[0], my = (p[1] + q[1]) / 2 - g.mitte[1], ml = Math.hypot(mx, my) || 1;
                const nx = mx / ml, ny = my / ml;
                const eigen = grenzabstand(recht, i % 2 === 0 ? g.laenge : g.tiefe, { hoehe, gross: schaut(gHs, nx, ny), grund: gVorn ? streifen!.abstand : undefined });
                // Die Fassade des neuen Hauses, die dieser Seite zugewandt ist.
                const zu = fassaden.reduce((x, y) => (y.n[0] * -nx + y.n[1] * -ny > x.n[0] * -nx + x.n[1] * -ny ? y : x));
                const neu = grenzabstand(recht, zu.lang ? L : T, { hoehe, gross: schaut(hs, zu.n[0], zu.n[1]), grund: vorn ? streifen!.abstand : undefined });
                return { a: p, b: q, abstand: Math.max(eigen, mehrhoehe) + Math.max(neu, mehrhoehe) };
              });
              frei = mitAbstand(ohne(frei, [[g.ring]]), kanten);
            }
            const stueck = groesstesStueck(frei);
            if (!stueck) return null;
            // Nach der genauen Prüfung ist das Rechteck rundum etwas enger (gesetzt wurden so Häuser von 8.8 m Tiefe):
            // darum wird die Mindesttiefe am Ergebnis geprüft. Eine Reserve in der Suche nähme einem Baufeld von genau 9 m das Haus.
            const h = groesstesRechteck([stueck], richtung, L, T, a.mindestTiefe, 0.25, anzahl > 1 && haeuser.length === 0 ? -1 : 0);
            letztesStueck = stueck;
            return h && h.laenge >= a.mindestLaenge - 1e-9 && h.tiefe >= a.mindestTiefe - 1e-9 && (!vorn || imStreifen(h)) ? h : null;
          };
          let letztesStueck: Vieleck | null = null;
          const haus = (streifen && haeuser.length ? suchen(true) : null) ?? suchen(false);
          if (!haus) continue;
          const braucht = r.bedarf(haus.laenge, haus.tiefe);
          const wert = Math.min(braucht, teil), ueber = Math.max(0, braucht - teil);
          const s = sonnig(haus, hs);
          if (!sonniger || s.anteil > sonniger.sonne + 1e-9) sonniger = { wert, sonne: s.anteil };
          // Mehr von der Ziffer ist besser; bei Gleichstand die sonnigere Wohnseite (ab einem Zehntel mehr Sonnenstunden),
          // sonst das Haus, das näher an 13 m Tiefe liegt (gute Grundrisse), dann das knappere.
          const gleich = !!best && Math.abs(wert - best.wert) <= 0.5;
          // Die Sonne entscheidet nur zwischen Häusern, deren Tiefe gute Grundrisse zulässt (13 ± 2 m): ein tieferes Haus
          // brachte in Maur halb so viele Wohnungen.
          const tiefeGut = !!best && Math.abs(haus.tiefe - 13) <= 2 && Math.abs(best.r.tiefe - 13) <= 2;
          const sonneZaehlt = gleich && tiefeGut && Math.abs(s.anteil - best!.sonne) >= 0.1;
          const besser = !best || wert > best.wert + 0.5
            || (sonneZaehlt && s.anteil > best.sonne)
            || (gleich && !sonneZaehlt && (Math.abs(haus.tiefe - 13) < Math.abs(best.r.tiefe - 13) - 0.2
              || (Math.abs(Math.abs(haus.tiefe - 13) - Math.abs(best.r.tiefe - 13)) <= 0.2 && ueber < best.ueber - 0.5)));
          if (besser) best = { r: haus, wert, ueber, sonne: s.anteil, ohne: s.ohne, stueck: letztesStueck };
          if (haus.laenge >= L - 0.5 && haus.tiefe >= T - 0.5) break;
        }
      }
      if (!best) break;
      // Erst das gewählte Haus rückt in die Fluchten der gesetzten (je Kandidat wäre es zu teuer).
      if (haeuser.length && !frei && best.stueck) best.r = fluchten(best.r, haeuser, best.stueck);
      // Mehr als sein Teil der Ziffer: das Haus wird kürzer, bis es genau reicht; ist es schon so kurz wie tief, auch schmaler.
      let haus = best.r;
      if (r.bedarf(haus.laenge, haus.tiefe) > teil + 0.01) {
        let t = haus.tiefe;
        let l = Math.max(t, a.mindestLaenge, r.laengeFuer(teil, t));
        while (r.bedarf(l, t) > teil + 0.01 && t > a.mindestTiefe) {
          t = Math.max(a.mindestTiefe, t - 0.25);
          l = Math.max(t, a.mindestLaenge, r.laengeFuer(teil, t));
        }
        if (l < haus.laenge || t < haus.tiefe) haus = rechteckMit(haus, Math.min(l, haus.laenge), Math.min(t, haus.tiefe));
      }
      // Braucht auch das kleinste Haus mehr als sein Teil, bleibt es weg: die Ziffer wird nie überschritten.
      if (r.bedarf(haus.laenge, haus.tiefe) > rest + 0.01) break;
      haeuser.push(haus);
      // Eine sonnigere Lage, die höchstens 2 % weniger bringt, wird genannt, nicht gewählt.
      const alt = sonniger && sonniger.sonne >= best.sonne + 0.1 && sonniger.wert >= best.wert - band ? sonniger : null;
      wahl.push({ sonne: best.sonne, ohne: best.ohne, verlust: alt ? Math.max(0, best.wert - alt.wert) : 0, sonneBest: alt?.sonne ?? best.sonne });
      rest -= r.bedarf(haus.laenge, haus.tiefe);
    }
    return { haeuser, rest, wahl };
  };
  const planen = (frei = false) => {
    let plan = setzen(1, frei);
    if (jeBaute) {
      // Kleine Häuser: so viele, wie die Ziffer mit Häusern der grössten Kleinhausgrösse braucht; dann so viele, wie Platz haben.
      const anzahl = Math.min(KLEINHAUS.hoechstens, Math.ceil(zulaessig / r.bedarf(lMax, tMax) - 1e-9));
      if (anzahl > 1) { const p = setzen(anzahl, frei); if (p.rest < plan.rest) plan = p; }
    } else for (let anzahl = 2; anzahl <= a.haeuser && plan.rest > zulaessig * 0.015; anzahl++) {
      const p = setzen(anzahl, frei);
      if (p.rest < plan.rest - zulaessig * 0.01) plan = p;
    }
    return plan;
  };
  // Kleine Häuser in Reihen (Setzung wie ein Architekt, Jury: «gemeinsame Fluchten, gleichmässige Zwischenräume,
  // zusammenhängender Freiraum»): ein Raster mit den Abständen, die zwischen zwei Häusern gelten, über das Baufeld
  // geschoben, bis die meisten Häuser ganz darin stehen. Belegt werden die Felder auf der Rückseite; was vor der
  // Hauptwohnseite frei bleibt, ist ein Park am Stück statt Reststreifen zwischen verstreuten Häusern.
  const raster = (): ReturnType<typeof setzen> | null => {
    if (!jeBaute) return null;
    const T = tMax;
    const kandidaten: { haeuser: Rechteck[]; streu: number; weite: number; front: number; blick: number; muster: 'fluchten' | 'versatz'; park: Punkt; erreicht: number; parkM2: number }[] = [];
    let bestErreicht = 0;
    // Die Grösse ist eine Annahme mit «höchstens» (kleinhausLaenge): längere Häuser für mehr Park gibt es darum nicht.
    for (const L of [lMax]) {
    const braucht = r.bedarf(L, T);
    if (braucht <= 0) continue;
    const ziel = Math.min(KLEINHAUS.hoechstens, Math.ceil(zulaessig / braucht - 1e-9));
    if (ziel < 2) continue;
    for (const richtung of richtungen.slice(0, 4)) {
      const hs = wohnseite(richtung);
      const feld = vorbereitet.fuer({ richtung, laenge: L, tiefe: T, hoehe, hauptseite: hs }).flaeche;
      if (!feld.length) continue;
      const ux = Math.cos(richtung), uy = Math.sin(richtung), vx = -uy, vy = ux;
      // Zwischen den Schmalseiten zwei kleine, zwischen den Längsseiten ein grosser und ein kleiner Grundabstand (§ 271 PBG).
      const du = L + 2 * Math.max(grenzabstand(recht, T, { hoehe, gross: false }), mehrhoehe);
      const dv = T + Math.max(grenzabstand(recht, L, { hoehe, gross: true }), mehrhoehe) + Math.max(grenzabstand(recht, L, { hoehe, gross: false }), mehrhoehe);
      const pts = feld.flatMap(v => v[0]);
      const us = pts.map(p => p[0] * ux + p[1] * uy), vs = pts.map(p => p[0] * vx + p[1] * vy);
      const u0 = Math.min(...us), u1 = Math.max(...us), v0 = Math.min(...vs), v1 = Math.max(...vs);
      // Der Park liegt am Wasser, wo eines nahe ist (Blick zum See über den Park), sonst vor den Hauptwohnseiten;
      // die Häuser füllen das Raster von der anderen Seite her.
      const mx = pts.reduce((x, p) => x + p[0], 0) / pts.length, my = pts.reduce((x, p) => x + p[1], 0) / pts.length;
      let nah: { d: number; w: number } | null = null;
      for (const f of ort.wasser ?? []) for (const v of f) for (const q of v[0]) {
        const d = Math.hypot(q[0] - mx, q[1] - my);
        if (!nah || d < nah.d) nah = { d, w: Math.atan2(q[1] - my, q[0] - mx) };
      }
      const park = nah && nah.d < 300 ? nah.w : hs;
      const vorn = Math.cos(park) * vx + Math.sin(park) * vy;
      const passt = (cu: number, cv: number) => {
        for (const fu of [-0.5, -0.25, 0, 0.25, 0.5]) for (const fv of [-0.5, 0, 0.5]) {
          const u = cu + fu * L, v = cv + fv * T;
          if (!enthaelt(feld, [u * ux + v * vx, u * uy + v * vy])) return false;
        }
        return true;
      };
      // Zwei Muster, wie ein Architekt Reihen setzt (Jury zu c50fbe6: «kein Haus steht genau über einem anderen, das
      // Auge liest Zufall»): gemeinsame Querfluchten (die Spalten stehen genau übereinander) oder ein strenger Versatz
      // um genau einen halben Abstand. Ein freies Rücken je Reihe gibt es nicht mehr.
      const gepasst = new Map<string, boolean>();
      const passtGemerkt = (cu: number, cv: number) => {
        const k = `${Math.round(cu * 100)}|${Math.round(cv * 100)}`;
        let x = gepasst.get(k);
        if (x === undefined) { x = passt(cu, cv); gepasst.set(k, x); }
        return x;
      };
      // Blick zum Wasser: am See steht die Schmalseite zum Wasser (durchgesteckte Wohnungen mit Süd und Seeblick).
      const zumWasser = nah && nah.d < 300 ? Math.abs(Math.cos(richtung - nah.w)) : 0;
      for (const muster of ['fluchten', 'versatz'] as const) for (let ov = 0; ov < dv; ov += 1) for (let ou = 0; ou < du; ou += 1) {
        const zellen: { cu: number; cv: number }[] = [];
        let i = 0;
        for (let cv = v0 + ov + T / 2; cv + T / 2 <= v1 + 1e-9; cv += dv, i++) {
          const o = muster === 'versatz' && i % 2 ? (ou + du / 2) % du : ou;
          for (let cu = u0 + o + L / 2; cu + L / 2 <= u1 + 1e-9; cu += du) if (passtGemerkt(cu, cv)) zellen.push({ cu, cv });
        }
        if (zellen.length < 2 || Math.min(zulaessig, zellen.length * braucht) < bestErreicht - zulaessig * 0.03) continue;
        // Weg vom Park zuerst, dann der Reihe nach.
        zellen.sort((p, q) => (p.cv - q.cv) * vorn || p.cu - q.cu);
        const haeuser: Rechteck[] = [];
        for (const z of zellen) {
          if (haeuser.length >= ziel) break;
          const h = rechteckMit({ mitte: [0, 0], laenge: L, tiefe: T, richtung, ring: [] }, L, T, [z.cu * ux + z.cv * vx, z.cu * uy + z.cv * vy]);
          if (flaecheMass(ohne([[h.ring]], feld)) > 0.05) continue;
          haeuser.push(h);
        }
        // Wie verstreut: die Spanne der belegten Reihen; weniger Reihen lassen mehr Park am Stück.
        const reihen = new Set(haeuser.map(h => Math.round((h.mitte[0] * vx + h.mitte[1] * vy) * 10))).size;
        // Wie weit die Häuser zum Park reichen: weniger lässt ihn tiefer.
        const front = Math.max(...haeuser.flatMap(h => h.ring.map(q => q[0] * Math.cos(park) + q[1] * Math.sin(park))));
        // Und wie weit die Anlage reicht: eine dichte Gruppe lässt den Park grösser als eine über das Feld gestreute.
        const xs = haeuser.flatMap(h => h.ring.map(q => q[0])), ys = haeuser.flatMap(h => h.ring.map(q => q[1]));
        const weite = Math.round(Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)));
        const blick = zumWasser > 0.7 ? 1 : 0;
        const erreicht = Math.min(zulaessig, haeuser.length * braucht);
        if (erreicht < bestErreicht - zulaessig * 0.03) continue;
        bestErreicht = Math.max(bestErreicht, erreicht);
        kandidaten.push({ haeuser, streu: reihen, weite, front, blick, muster, park: [Math.cos(park), Math.sin(park)], erreicht, parkM2: 0 });
      }
    }
    }
    // Was bis 3 % der Ziffer weniger bringt, gilt als gleich (Annahme): dann zählen Blick und Park. Der Park wird
    // gemessen (ein Rechteck am Stück, mindestens 15 m breit, bewertung.ts), für die 40 mit der kleinsten Front zum Park.
    const imBand = kandidaten.filter(k => k.erreicht >= bestErreicht - zulaessig * 0.03)
      .sort((p, q) => q.blick - p.blick || p.front - q.front || p.streu - q.streu || p.weite - q.weite).slice(0, 40);
    for (const k of imBand) k.parkM2 = parkAmStueck(leer.grundstueck, k.haeuser.map(h => h.ring), k.haeuser[0].richtung);
    const parkSoll = PARK_ANTEIL * leer.m2;
    imBand.sort((p, q) => q.blick - p.blick || Number(q.parkM2 >= parkSoll) - Number(p.parkM2 >= parkSoll)
      || (p.muster === q.muster ? 0 : p.muster === 'fluchten' ? -1 : 1) * (Math.abs(p.parkM2 - q.parkM2) < 0.05 * parkSoll ? 1 : 0)
      || q.parkM2 - p.parkM2 || q.erreicht - p.erreicht);
    const best = imBand[0] ?? null;
    if (!best || best.haeuser.length < 2) return null;
    // Benannt wird von der Parkseite her: Haus A steht vorn am Freiraum, wo man die Anlage zuerst sieht.
    best.haeuser.sort((p, q) => q.mitte[0] * best!.park[0] + q.mitte[1] * best!.park[1] - p.mitte[0] * best!.park[0] - p.mitte[1] * best!.park[1]);
    let rest = zulaessig;
    const haeuser: Rechteck[] = [];
    const wahl: ReturnType<typeof setzen>['wahl'] = [];
    for (const h0 of best.haeuser) {
      if (rest < zulaessig * 0.03) break;
      let h = h0;
      // Das letzte Haus wird kürzer, bis es genau reicht; die Flucht seiner Längsseiten bleibt.
      if (r.bedarf(h.laenge, h.tiefe) > rest + 0.01) {
        const l = Math.max(a.mindestLaenge, r.laengeFuer(rest, h.tiefe));
        if (r.bedarf(l, h.tiefe) > rest + 0.01) break;
        h = rechteckMit(h, l, h.tiefe);
      }
      const s = sonnig(h, wohnseite(h.richtung));
      haeuser.push(h);
      wahl.push({ sonne: s.anteil, ohne: s.ohne, verlust: 0, sonneBest: s.anteil });
      rest -= r.bedarf(h.laenge, h.tiefe);
    }
    return { haeuser, rest, wahl };
  };
  let plan = planen();
  const inReihen = raster();
  let gereiht = false;
  // Die Reihen gelten, solange sie höchstens 5 % der Ziffer weniger bringen als die frei gesuchte Setzung (Annahme:
  // Ordnung und Park am Stück wiegen so viel; Lachen W2: 4 %). Was sie kosten, steht als Satz da.
  let reihenKosten = 0;
  if (inReihen && inReihen.rest <= plan.rest + zulaessig * 0.05) { reihenKosten = Math.max(0, inReihen.rest - plan.rest); plan = inReihen; gereiht = true; }
  let ordnungKostet = 0;
  // Nur wo die Ordnung mehrere Häuser bindet; ein einzelnes Haus steht ohnehin frei (die Rechnung kostete sonst doppelt).
  // Bei Villen erst ab 5 %: wenige grosse Häuser verstreut wirken zufällig, und 2 % sind dort ein Zimmer (Jury, Befund 6).
  const drehSchwelle = art === 'villen' ? 0.05 : 0.02;
  if (!gereiht && plan.haeuser.length > 1 && plan.rest > zulaessig * drehSchwelle) {
    // Verglichen wird mit gleich vielen frei gedrehten Häusern (alle Anzahlen frei zu suchen kostete doppelt).
    const los = setzen(plan.haeuser.length, true);
    if (los.haeuser.length && los.rest < plan.rest - zulaessig * drehSchwelle) { ordnungKostet = plan.rest - los.rest; plan = los; }
  }
  const haeuser = plan.haeuser;
  if (!haeuser.length) {
    return { grund: leer.m2 < 1 ? 'Zwischen den Abständen bleibt kein Baufeld.' : `Im Baufeld von ${de(leer.m2)} m² hat kein Haus von rund ${de(a.mindestLaenge)} × ${de(a.mindestTiefe)} m Platz.` };
  }
  // Das Baufeld, das die Studie zeigt. Ein Haus: das Feld für dieses Haus, wie es wirklich dasteht (nicht für die
  // Masse, mit denen gesucht wurde). Mehrere Häuser: jedes hat sein eigenes Feld (andere Fassaden, andere Zuschläge);
  // gezeigt wird das Feld mit den Grundabständen, in dem alle liegen.
  const feld = haeuser.length === 1
    ? vorbereitet.fuer({ richtung: haeuser[0].richtung, laenge: haeuser[0].laenge, tiefe: haeuser[0].tiefe, hoehe, hauptseite: wohnseite(haeuser[0].richtung) })
    : vorbereitet.fuer();

  // ---- Geschosse als Körper. Attika- und Untergeschoss zählen nur über dem Freibetrag: der Fläche, die sich ergibt,
  // wenn die zulässige Ausnützung gleichmässig auf die zulässigen Vollgeschosse verteilt wird (§ 255 PBG).
  const freibetrag = az && !grundfl ? zulaessig / (recht.vollgeschosse?.wert ?? n) : Infinity;
  // Wohin das nächste Gewässer liegt (See, Bach), vom Punkt aus; null ohne Gewässer im Umkreis.
  const wasserRichtung = (p: Punkt): number | null => {
    let best: { d: number; w: number } | null = null;
    for (const f of ort.wasser ?? []) for (const v of f) for (const q of v[0]) {
      const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (!best || d < best.d) best = { d, w: Math.atan2(q[1] - p[1], q[0] - p[0]) };
    }
    return best && best.d < 300 ? best.w : null;
  };
  const bauen = (mitUnten: boolean, mitAttika: boolean) => {
    const koerper: Baukoerper[] = haeuser.map(h => {
      const innen = (h.laenge - w2) * (h.tiefe - w2);
      const geschosse: Geschoss[] = [];
      if (mitUnten) geschosse.push({ name: 'Untergeschoss mit Wohnräumen', art: 'unter', umriss: h.ring, von: -gh, bis: 0, gf: h.laenge * h.tiefe, innen, anrechenbar: 0 });
      for (let i = 0; i < n; i++) {
        // FNZ: angerechnet wird die projizierte Innengrundfläche, einmal je Haus (am Erdgeschoss).
        geschosse.push({ name: i === 0 ? 'Erdgeschoss' : `${i}. Obergeschoss`, art: 'voll', umriss: h.ring, von: i * gh, bis: (i + 1) * gh, gf: h.laenge * h.tiefe, innen, anrechenbar: grundfl && i > 0 ? 0 : innen });
      }
      const ta = mitAttika ? attikaTiefe(h.tiefe) : 0;
      if (ta > 0) {
        // Schwyz: an den Schmalseiten zählt ein bündiges Attika nur im Giebeldreieck von 45° nicht zur Gebäudehöhe
        // (§ 60 Abs. 3 lit. c PBG, offen). Es springt darum an einer Schmalseite um seine Höhe zurück: dort liegt die
        // Terrasse, zum Wasser, sonst zur Talseite, sonst zur Sonne (Jury: «Attika gestaffelt, nicht als Schachtel»).
        let att = rechteckMit(h, h.laenge, ta);
        if (recht.attikaHoechstAnteil && h.laenge - gh >= 6) {
          const ziel = wasserRichtung(h.mitte) ?? ort.aussicht ?? -Math.PI / 2;
          const s = Math.cos(h.richtung - ziel) >= 0 ? 1 : -1;
          att = rechteckMit(h, h.laenge - gh, ta, [h.mitte[0] - s * Math.cos(h.richtung) * gh / 2, h.mitte[1] - s * Math.sin(h.richtung) * gh / 2]);
          // Was das Attika in der Tiefe weniger hat als die Rücksprünge verlangen (60 %), kommt ganz auf eine Längsseite:
          // eine tiefe Terrasse zum Wasser, sonst zur Wohnseite, statt zwei gleich schmaler Streifen (Jury, Befund 4).
          const spiel = h.tiefe - 2 * recht.attikaRuecksprung.wert * gh - ta;
          if (spiel > 0.25) {
            const nx = -Math.sin(h.richtung), ny = Math.cos(h.richtung);
            const zu = wasserRichtung(h.mitte) ?? wohnseite(h.richtung);
            const t = Math.cos(zu) * nx + Math.sin(zu) * ny >= 0 ? 1 : -1;
            att = rechteckMit(att, att.laenge, ta, [att.mitte[0] - t * nx * spiel / 2, att.mitte[1] - t * ny * spiel / 2]);
          }
        }
        geschosse.push({ name: 'Attika', art: 'attika', umriss: att.ring, von: n * gh, bis: (n + 1) * gh, gf: att.laenge * ta, innen: (att.laenge - w2) * (ta - w2), anrechenbar: 0 });
      }
      const ecken = [h.mitte, ...h.ring].map(p => gelaendeBei(lage, p)).filter((x): x is number => x != null);
      // Fällt das Gelände unter dem Haus um eine Geschosshöhe, liegt talseitig ein Geschoss frei: das Untergeschoss
      // wird zum Sockel mit Gartenwohnungen zur Talseite.
      const kote = ecken.length ? ecken.reduce((s, x) => s + x, 0) / ecken.length : null;
      // Fällt das Gelände unter dem Haus um eine Geschosshöhe, schaut die Wohnseite ins Tal. Ein Sockel mit
      // Gartenwohnungen entsteht aber nur, wo das Gelände an der Talfassade nicht über dem Boden des Untergeschosses
      // liegt: dort hat der Sitzplatz Boden und haben die Fenster Licht (§ 302 Abs. 2 PBG). Eine Abgrabung plant die
      // Studie nicht (Jury 19. Dezember: 24 % über 16 m ergeben keinen ganzen Sockel).
      const h0 = hangUnterHaus(ort.gelaende, h.ring);
      const hang = h0 && h0.unterschied >= gh - 1e-9 ? { ...h0, talGelaende: kote == null ? null : talGelaende(lage, h.ring, h0.fall, kote - gh) } : null;
      const sockel = hang && hang.talGelaende != null && hang.talGelaende <= 1e-9 ? { fall: hang.fall, unterschied: hang.unterschied } : null;
      for (const g of geschosse) if (g.art === 'unter' && hang) g.name = sockel ? 'Sockelgeschoss mit Gartenwohnungen' : 'Untergeschoss mit Keller und Technik';
      // Die Wohnseite des Grundrisses folgt dem Ort (Zugang, Sonne, Lärm, Hang); gesetzt wird das Volumen wie bisher.
      const gr = grundrissAmOrt(hauptseiteFuer(h.richtung), ort, hang ? hang.fall : null);
      return { mitte: h.mitte, laenge: h.laenge, tiefe: h.tiefe, richtung: h.richtung, hoehe, kote, geschosse, vorn: gr.vorn, sockel, hang, grundriss: gr.typ,
        ...(recht.kuerzel ? { zone: recht.kuerzel } : {}), ...(jeBaute ? { wohnungenHoechstens: jeBaute } : {}) };
    });
    const alle = koerper.flatMap(k => k.geschosse);
    const summe = (f: (g: Geschoss) => number, nur?: Geschoss['art']) => alle.filter(g => !nur || g.art === nur).reduce((s, g) => s + f(g), 0);
    for (const artFrei of ['attika', 'unter'] as const) {
      const ueber = summe(g => g.innen, artFrei) - freibetrag;
      if (ueber > 0.5) { const erstes = alle.find(g => g.art === artFrei); if (erstes) erstes.anrechenbar = ueber; }
    }
    const volumen = koerper.reduce((s, k) => s + k.geschosse.filter(g => g.art !== 'unter').reduce((x, g) => x + g.gf * (g.bis - g.von), 0), 0);
    return { koerper, alle, summe, volumen, erreicht: az ? summe(g => g.anrechenbar) : volumen };
  };
  // Mit weniger Geschossen als zulässig sind sie grösser als der Freibetrag: was darüber liegt, zählt an die Ziffer.
  // Reicht sie dafür nicht, bleibt erst das Untergeschoss weg, dann das Attika.
  let mitUnten = unten, mitAttika = !jeBaute || n + 1 <= jeBaute;
  let bau = bauen(mitUnten, mitAttika);
  if (bau.erreicht > zulaessig + 0.5 && mitUnten) { mitUnten = false; bau = bauen(mitUnten, mitAttika); }
  if (bau.erreicht > zulaessig + 0.5 && mitAttika) { mitAttika = false; bau = bauen(mitUnten, mitAttika); }
  const { koerper, alle, summe, volumen, erreicht } = bau;
  const begrenzt: Variante['begrenzt'] = huelle ? 'baufeld' : erreicht >= zulaessig * 0.985 ? 'ziffer' : 'baufeld';
  const innen = summe(g => g.innen);
  const innenFrei = summe(g => g.innen - g.anrechenbar);
  const gf = summe(g => g.gf, 'voll') + summe(g => g.gf, 'attika');
  const grundflaeche = haeuser.reduce((s, h) => s + h.laenge * h.tiefe, 0);

  const mass = (h: Rechteck) => `${de(h.laenge, 1)} × ${de(h.tiefe, 1)} m`;
  const masse = haeuser.map(mass).join(' und ');
  const attiken = koerper.filter(k => k.geschosse.some(g => g.art === 'attika')).length;
  const mitDach = attiken === 0 ? '' : attiken === koerper.length ? ' und Attika' : ' und Attika, wo das Haus tief genug ist';
  const zahlwort = ['Ein', 'Zwei', 'Drei', 'Vier', 'Fünf', 'Sechs', 'Sieben', 'Acht', 'Neun', 'Zehn', 'Elf', 'Zwölf'][haeuser.length - 1] ?? String(haeuser.length);
  const wohnungenJe = jeBaute ? Math.min(jeBaute, n + (koerper.some(k => k.geschosse.some(g => g.art === 'attika')) ? 1 : 0)) : 0;
  const hausArt = ['', 'Einfamilienhaus', 'Zweifamilienhaus', 'Dreifamilienhaus'][wohnungenJe] ?? 'Haus';
  // Viele kleine Häuser: die Spanne der Masse statt jedes Mass einzeln.
  const spanne = (xs: number[]) => { const a0 = Math.min(...xs), a1 = Math.max(...xs); return Math.abs(a1 - a0) < 0.05 ? de(a0, 1) : `${de(a0, 1)} bis ${de(a1, 1)}`; };
  const masseKurz = haeuser.length > 3 ? `${spanne(haeuser.map(h => h.laenge))} × ${spanne(haeuser.map(h => h.tiefe))} m` : masse;
  const was = `${jeBaute ? (haeuser.length === 1 ? `Ein ${hausArt}` : `${zahlwort} Häuser mit höchstens ${['', 'einer', 'zwei', 'drei'][wohnungenJe] ?? wohnungenJe} ${wohnungenJe === 1 ? 'Wohnung' : 'Wohnungen'} (eine je Geschoss)`) : haeuser.length === 1 ? 'Ein Haus' : `${zahlwort} Häuser`} von ${masseKurz} mit ${n} ${n === 1 ? 'Vollgeschoss' : 'Vollgeschossen'}${mitDach}${mitUnten ? ', dazu ein Untergeschoss mit Wohnräumen' : ''}`;
  const anteil = Math.round((erreicht / zulaessig) * 100);
  const dichte = grundfl ? 'Flächennutzungsziffer' : az ? 'Ausnützung' : 'Baumasse';
  // Was begrenzt, wird gesagt, wie es ist: die Studie setzt wenige Rechtecke und findet nicht jede Lösung, die ein
  // Entwurf fände. («Mehr hat keinen Platz» stand auch da, wo nur die Höchstzahl der Häuser begrenzte.)
  const grenze = ['', 'zwei', 'drei', 'vier', 'fünf'][a.haeuser - 1] ?? String(a.haeuser);
  const azErgebnis = Fz > 0 ? erreicht / Fz : 0;
  const satz = huelle ? `${was}: die Zone hat keine Ziffer, die Hülle aus Geschossen, Bautiefe und ${recht.bauweise!.geschlossen.erlaubt ? 'geschlossener Bauweise' : 'Abständen'} ergibt eine Ausnützung von ${de(azErgebnis * 100)} %.`
    : begrenzt === 'ziffer' ? `${was}: die ${dichte} ist ausgeschöpft.`
    : `${was}: mehr bringt die Studie mit ${!jeBaute && haeuser.length >= a.haeuser && grenze ? `höchstens ${grenze} ` : ''}rechteckigen Häusern zwischen den Abständen nicht unter, ${anteil} % der ${dichte} sind genutzt.`;

  const annahmen: Annahme[] = [
    { titel: 'Geschosshöhe', wert: `${de(gh, 2)} m von Boden zu Boden`, herkunft: { ...MODELL, quelle: `${MODELL.quelle}: Wohnen 2.70 bis 3.30 m` } },
    { titel: 'Aussenwand', wert: `${de(a.wand * 100)} cm`, herkunft: { ...MODELL, quelle: `${MODELL.quelle}: Wandstärke 0.4 m` } },
    { titel: 'Tiefe der Häuser', wert: `höchstens ${de(tMax)} m`, herkunft: art === 'villen' && jeBaute ? { art: 'annahme', quelle: 'Annahme: grosse Villa mit einer Wohnung je Geschoss, siehe «Häuser mit wenigen Wohnungen»' }
      : art === 'realistisch' || art === 'villen' ? { ...MODELL, quelle: `${MODELL.quelle}: Gebäudebreite 12 m, Spanne 10 bis 15 m` }
      : { art: 'annahme', quelle: 'Annahme: tiefe Häuser mit innenliegendem Kern; ob die Wohnungen genug Licht bekommen, zeigt erst der Grundriss' } },
    { titel: 'Grundriss der Häuser', wert: `Rechtecke, längs oder quer zu den Grundstücksgrenzen; höchstens ${de(jeBaute ? KLEINHAUS.hoechstens : a.haeuser)} Häuser${recht.gebaeudelaenge ? '' : `, je höchstens ${de(lMax)} m lang`}, keines kleiner als rund ${de(a.mindestLaenge)} × ${de(a.mindestTiefe)} m`, herkunft: { art: 'annahme', quelle: 'Annahme der Volumenstudie' } },
    { titel: 'Hauptnutzfläche', wert: `${de(a.hnfFaktor * 100)} % der Fläche innerhalb der Aussenwand`, herkunft: { art: 'annahme', quelle: 'Annahme von Julian, wie in CALC; in vier Studienaufträgen in Kloten 74 bis 77 % der Geschossfläche' } },
  ];
  if (jeBaute) annahmen.push({ titel: 'Häuser mit wenigen Wohnungen', wert: `höchstens ${de(jeBaute)} Wohnungen je Haus, eine je Geschoss; jedes Haus höchstens ${de(lMax, 1)} × ${de(tMax, 1)} m (${art === 'villen' ? 'grosse Villen, Wohnungen um 300 m²' : 'eine Wohnung von gut 100 m² neben dem Treppenhaus'})`, herkunft: { art: 'annahme', quelle: `Annahme der Volumenstudie, verstellbar: das Reglement begrenzt die Wohneinheiten, nicht die Grösse des Hauses (${recht.wohneinheitenJeBaute!.herkunft.quelle})` } });
  if (grundfl) annahmen.push({ titel: 'Flächennutzungsziffer', wert: `begrenzt die senkrecht projizierte Innengrundfläche aller oberirdischen Baukörper: ${de(zulaessig)} m² auf ${de(Fz)} m² Land${plus ? ` (${plus.text})` : ''}; die Geschosse ergeben sich aus der Baugeschosszahl, Attika unter 60 % und Untergeschoss zählen nicht. Nebenbauten sind nicht gezeichnet und Fahrbahnflächen der Erschliessung nicht abgezogen: beides mindert die Fläche`, herkunft: plus?.herkunft ?? ziffer.herkunft });
  if (n < nNachHoehe) annahmen.unshift({ titel: 'Vollgeschosse', wert: `${n} statt ${nNachHoehe}: mit mehr Geschossen braucht schon das kleinste Haus mehr, als die Ziffer zulässt`, herkunft: { art: 'berechnet', quelle: 'berechnet aus Ziffer und Grundstücksfläche' } });
  else if (!recht.vollgeschosse) annahmen.unshift({ titel: 'Vollgeschosse', wert: `${n}, so viele passen in ${de(recht.hoehe!.wert, 1)} m ${recht.hoehe!.name}`, herkunft: { art: 'annahme', quelle: 'Annahme: die Bauordnung legt keine Zahl fest' } });
  if (recht.grundabstandGross) annahmen.push({ titel: 'Hauptwohnseite', wert: 'die Längsseite, die mehr nach Süden schaut', herkunft: { art: 'annahme', quelle: `Annahme; die Bauordnung: «${recht.hauptseite ?? 'vor der Hauptwohnseite'}»` } });
  if (bonus.text) annahmen.push({ titel: `Bonus auf die ${dichte}`, wert: bonus.text, herkunft: recht.bonus!.herkunft });
  if (ohneUg) annahmen.push({ titel: 'Ausnützungsziffer', wert: `${de(ohneUg.wert * 100)} % statt ${de(ziffer.wert * 100)} %: ohne anrechenbares Untergeschoss`, herkunft: ohneUg.herkunft });

  const pruefen: string[] = [];
  if (mitUnten) pruefen.push(recht.fassung === 'alt'
    ? 'Das Untergeschoss mit Wohnräumen setzt voraus, dass das Gelände es belichtet und es mehrheitlich im gewachsenen Boden liegt; sonst zählt es als Vollgeschoss.'
    : 'Das Untergeschoss mit Wohnräumen setzt voraus, dass das Gelände es belichtet; es darf im Mittel höchstens 2.5 m über das massgebende Terrain ragen (§ 275 Abs. 3 PBG).');
  if (attiken) pruefen.push(`Das Attikageschoss springt an den Längsseiten um ${recht.attikaRuecksprung.wert === 1 ? 'seine ganze' : 'seine halbe'} Höhe zurück (${recht.attikaRuecksprung.herkunft.quelle}); ${recht.attikaHoechstAnteil ? 'an einer Schmalseite ebenfalls um seine Höhe (Terrasse), an der anderen steht es bündig' : 'an den Schmalseiten steht es bündig'}.`);
  if (haeuser.length > 1) {
    pruefen.push('Zwischen den Häusern ist die Summe beider Grenzabstände frei gehalten (§ 271 PBG), vor einer Hauptwohnseite mit dem grossen Grundabstand.');
    pruefen.push('Gezeigt ist das Baufeld mit den Grundabständen; jedes Haus hält dazu die Zuschläge ein, die für seine eigenen Fassaden gelten (Mehrlänge, Hauptwohnseite, Höhe).');
  }
  if (hoehe > 12) pruefen.push('Über 12 m Höhe wächst der kantonale Mindestabstand rückwärtig und, hinter den ersten 20 m ab der Bauflucht, auch seitlich um die Mehrhöhe (§ 270 Abs. 2 PBG): eingerechnet für das ganze Haus, auch zwischen den Häusern.');
  if (recht.fassung === 'alt' && feld.grenze.some(g => g.baulinie)) pruefen.push('Vor der Harmonisierung begrenzt der Abstand der Verkehrsbaulinien die Gebäudehöhe an der Strasse (Baulinienabstand mal 10/9 in den ersten 15 m, §§ 278 und 279 PBG in der Fassung bis 28. Februar 2017), wo die Bauordnung es nicht ausschliesst: nicht eingerechnet.');
  const hang = lage.gelaende.length ? Math.max(...lage.gelaende.map(g => g.hoehe)) - Math.min(...lage.gelaende.map(g => g.hoehe)) : null;
  const sockel = koerper.filter(k => k.sockel);
  const ohneSockel = koerper.filter(k => k.hang && !k.sockel && k.hang.talGelaende != null);
  if (mitUnten && ohneSockel.length) {
    const t = Math.min(...ohneSockel.map(k => k.hang!.talGelaende!));
    pruefen.push(`Am Hang: das Gelände fällt unter ${ohneSockel.length === koerper.length ? (koerper.length === 1 ? 'dem Haus' : 'jedem Haus') : `${ohneSockel.length} der Häuser`} um ${de(Math.max(...ohneSockel.map(k => k.hang!.unterschied)), 1)} m, an der Talfassade liegt es aber noch ${de(t, 2)} m über dem Boden des Untergeschosses: kein Sockel mit Gartenwohnungen, das Untergeschoss steckt auch talseitig im Erdreich. Wohnungen dort bräuchten eine Abgrabung, die die Studie nicht plant.`);
  }
  if (sockel.length) pruefen.push(`Am Hang: unter ${sockel.length === koerper.length ? (koerper.length === 1 ? 'dem Haus' : 'jedem Haus') : `${sockel.length} der Häuser`} fällt das Gelände um ${de(Math.max(...sockel.map(k => k.sockel!.unterschied)), 1)} m nach ${himmelsrichtung(sockel[0].sockel!.fall)}: talseitig liegt ein Geschoss frei, ${mitUnten ? 'darum ist das Untergeschoss ein Sockel mit Gartenwohnungen' : 'ein Sockel mit Gartenwohnungen ist möglich (in dieser Variante ohne Untergeschoss gerechnet)'}. ${recht.fassung === 'alt' ? 'Als Untergeschoss zählt es nur, wenn es mehrheitlich im gewachsenen Boden liegt (§ 275 PBG, Fassung bis 2017).' : 'Als Untergeschoss zählt es nur, wenn es im Mittel höchstens 2.5 m über das massgebende Terrain ragt (§ 275 Abs. 3 PBG).'} Die Zufahrt der Tiefgarage gehört dann auf die Seite, auf der das Gelände die Rampe kurz macht.`);
  if (hang != null && hang >= 2) pruefen.push(`Das Gelände fällt über das Grundstück um ${de(hang, 1)} m: die Höhe der Fassade wird talseitig gemessen, die Studie rechnet mit ebenem Boden.`);
  if (recht.freiflaeche) pruefen.push(`${recht.freiflaeche.name} mindestens ${de(recht.freiflaeche.wert * 100)} %: überbaut sind ${de((grundflaeche / F) * 100)} % des Grundstücks; Zufahrten und Plätze sind nicht gezeichnet.`);

  if (huelle) {
    annahmen.push({ titel: 'Bauflucht', wert: 'an der Strassengrenze; die vorherrschende Flucht der Nachbarhäuser ist nicht gemessen', herkunft: { art: 'annahme', quelle: `Annahme der Volumenstudie; ${recht.bauweise!.aufFlucht.quelle}` } });
    annahmen.push({ titel: 'Kleinstes Haus', wert: `${de(a.mindestLaenge)} × ${de(a.mindestTiefe)} m: im geschlossenen Blockrand sind schmale Häuser üblich`, herkunft: { art: 'annahme', quelle: 'Annahme der Volumenstudie' } });
    pruefen.push(`Ausnützung als Ergebnis: ${de(erreicht)} m² anrechenbare Fläche in den Vollgeschossen auf ${de(Fz)} m² Land (${de(azErgebnis * 100)} %); keine Grenze, die Zone nennt keine Ziffer.`);
    if ((recht.dachgeschosse?.wert ?? 0) >= 2) pruefen.push(`Die Zone lässt ${de(recht.dachgeschosse!.wert)} Dachgeschosse unter einem Dach mit ${recht.dachhoehe ? `${de(recht.dachhoehe.wert, 1)} m Firsthöhe` : 'Firsthöhe'} zu; ${attiken ? 'die Studie zeichnet ein Geschoss darüber (wie ein Attika), das zweite Dachgeschoss ist nicht gerechnet' : 'die Studie rechnet keines (zu wenig Tiefe für ein Attika mit Rücksprung); unter einem Schrägdach brächten sie mehr'}.`);
    pruefen.push('Liegt der Mindestwohnanteil unter 90 %, ist das Erdgeschoss deutlich höher als die übrigen Geschosse (BZO Stadt Zürich, Art. 24cbis Abs. 5, S. 24): die Studie rechnet gleich hohe Geschosse.');
  }
  // Ersatzneubau gegen Bestand: Gebäude auf der Parzelle aus der Vermessung, Geschosse aus dem Gebäuderegister.
  const bestand = !huelle ? [] : lage.boden.filter(b => b.art === 'gebaeude').map(b => ({ b, m2: flaecheMass(gemeinsam(lage.parzelle.umriss, b.umriss)) })).filter(x => x.m2 > 5);
  if (bestand.length) {
    const reg = (lage.register ?? []).filter(g => enthaelt(lage.parzelle.umriss, g.punkt));
    const geschosse = reg.length ? Math.max(...reg.map(g => g.geschosse ?? 0)) : 0;
    const fl = bestand.reduce((s, x) => s + x.m2, 0);
    pruefen.push(geschosse > 0
      ? `Bestand: ${de(fl)} m² überbaut, ${de(geschosse)} Geschosse laut Gebäuderegister, rund ${de(fl * geschosse)} m² Geschossfläche; der Ersatzneubau hat ${de(gf)} m² (${de((gf / (fl * geschosse)) * 100)} %).`
      : `Bestand: ${de(fl)} m² überbaut; die Geschosse nennt das Gebäuderegister nicht.`);
  }
  const setzung = [...ort.saetze];
  if (haeuser.length > 1) setzung.push(ordnungKostet > 0
    ? `Die Häuser stehen frei gedreht: parallel oder rechtwinklig zueinander brächten sie ${de(ordnungKostet)} ${az ? 'm²' : 'm³'} weniger (mehr als ${de(drehSchwelle * 100)} % der Ziffer).`
    : gereiht ? `Die Häuser stehen in Reihen mit gleichen Abständen und gemeinsamen Fluchten, auf der Rückseite des Baufelds: vor den Hauptwohnseiten bleibt der Freiraum am Stück${reihenKosten > 0.5 ? `; frei verstreut brächten sie ${de(reihenKosten)} ${az ? 'm²' : 'm³'} mehr` : ''}.`
    : 'Die Häuser stehen parallel oder rechtwinklig zueinander, wo möglich in gemeinsamen Fluchten: eine Ordnung für die ganze Anlage.');
  haeuser.forEach((h, i) => {
    const w = plan.wahl[i];
    const name = haeuser.length > 1 ? `Haus ${'ABCDEFGHIJKLMNOP'[i] ?? i + 1}` : 'Das Haus';
    const ws = wohnseiteAmOrt(hauptseiteFuer(h.richtung), ort);
    const gr = grundrissAmOrt(hauptseiteFuer(h.richtung), ort, koerper[i]?.hang ? koerper[i].hang!.fall : null);
    setzung.push(`${name}: ${gr.grund}.`);
    setzung.push(`${name}: Hauptwohnseite für den Grundabstand nach ${himmelsrichtung(ws.vorn)}${hauptseiteKlammer(ws.vorn, gr)}; dort am 20. März ${de(w.sonne * 100)} % der Sonnenstunden${ort.nachbarhaeuser.length ? ` (ohne die Nachbarhäuser ${de(w.ohne * 100)} %)` : ''}.`);
    if (w.sonneBest > w.sonne + 0.05) setzung.push(`${name}: eine Lage mit ${de(w.sonneBest * 100)} statt ${de(w.sonne * 100)} % der Sonnenstunden auf der Wohnseite brächte ${de(w.verlust)} ${az ? 'm²' : 'm³'} weniger; gewählt ist die Ausnützung.`);
  });
  return {
    art, titel: VARIANTE_TITEL[art], satz, ort, setzung,
    parzellen: parzellen.map(p => p.nummer), grundstueckM2: F, baufeld: feld, koerper, vollgeschosse: n,
    ziffer: { art: ziffer.art, flaeche: Fz, zulaessig: huelle ? erreicht : zulaessig, erreicht, ...(huelle ? { huelle: true } : {}), bonus: plus?.wert ?? bonus.wert, bonusText: plus?.text ?? bonus.text, ...(grundfl ? { grundflaeche: true } : {}) },
    begrenzt, gf, innen, innenFrei, hnf: innen * a.hnfFaktor, volumen, grundflaeche, annahmen, pruefen,
  };
}
