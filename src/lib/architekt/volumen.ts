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
  abstandPunktStrecke, enthaelt, flaecheMass, gemeinsam, groesstesRechteck, groesstesStueck, hauptrichtungen, mitAbstand, ohne, rechteckMit,
  type Flaeche, type Punkt, type Rechteck, type Vieleck,
} from '@/lib/architekt/geometrie';
import { baulinieText } from '@/lib/architekt/baulinien';
import type { Annahme, Baukoerper, Baurecht, FormFigur, Geschoss, Herkunft, Lage, OhneHaus, Variante } from '@/lib/architekt/typen';
import { KERNZONE_BEFUND } from '@/lib/architekt/zuerich-q';
import { variantePerHuelle } from '@/lib/architekt/huelle-q';
import { FIGUR_ANNAHMEN, FIGUR_MINDEST, FIGUR_NAME, figurenSuchen, FORM_ARTEN, mitTrakt } from '@/lib/architekt/figuren';
import { dritterTeil, FORM_ANNAHMEN, FORM_GRENZEN, FORM_GRENZEN_TRAKT, formenMischen, formenSuchen, gliederung, stehtQuer, stossenAn, winkelSuchen, type FormKandidat, type FormSuche } from '@/lib/architekt/formen';
import { KERN_BREITE, KERN_BREITE_OHNE_LIFT } from '@/lib/architekt/projekt/katalog';
import { WANDAUFBAUTEN, wandDicke } from '@/lib/architekt/projekt/wand';
import { DACH_AUFBAU } from '@/lib/architekt/anbau-raeume';
import { ueberDecke } from '@/lib/architekt/projekt/hoehe';
import { ABGRABUNG, abgrabungTief, neigungAm } from '@/lib/architekt/abgrabung';
import { PARK_ANTEIL, parkAmStueck } from '@/lib/architekt/bewertung';
import { KELLER_QUELLE, KELLER_SICHTBAR } from '@/lib/architekt/hanggeschoss';
import { FLACHDACH, baumasse, dachMassFuer, dachMittel } from '@/lib/architekt/baumasse';
import { azimut, hauptseiteNachRecht } from '@/lib/architekt/hauptseite';
import type { Hausform } from '@/lib/architekt/projekt/hausform';
import { besonnung, gelaendeEbene, gelaendeHoehe, GRUBE, grundrissAmOrt, hangUnterHaus, umfangPunkte, himmelsrichtung, ortsanalyse, winkelZwischen, wohnseiteAmOrt, type Ort } from '@/lib/architekt/projekt/ort';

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
  realistisch: 'Realistisch', maximal: 'Maximal', familien: 'Mit Familienbonus', zustimmung: 'Mit Zustimmung', villen: 'Wenige grosse Villen', verdichtet: 'Verdichtete Bauweise (Art. 13)',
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

/**
 * Haus am Hang (Jury 24. Dezember): ab `keller` Metern Gefälle unter dem Haus ein Keller; der Erdgeschossboden bergseitig
 * `einbinden` unter dem höchsten Gelände, aber nur so hoch, wie das Recht das Haus talseitig über dem Gelände stehen
 * lässt (`bodenAmHang`): die Fassadenhöhe wird dort gemessen (§ 278 PBG), und ein Geschoss, über dem der Boden irgendwo
 * mehr als 3 m oder im Mittel mehr als 2.5 m über dem Gelände liegt, ist ein Vollgeschoss (§ 275 Abs. 3 PBG). In Maur (W1, 5.40 m)
 * stand das Haus talseitig 3.30 m darüber, Traufe 7 m: ein Vollgeschoss zu viel und 1.60 m zu hoch.
 * Bergseitig wird dafür abgegraben: höchstens so tief und an so viel vom Umfang, wie die Bauordnung es zulässt (abgrabung.ts; `abgraben`, wo
 * sie kein Mass nennt), und über dem Boden bleibt höchstens `bruestung`, damit jedes Fenster über dem Gelände liegt.
 * `ueberFassade`: Kniestock oder Dachrand über der obersten Decke (dachgeschoss.ts), zählt an die Fassadenhöhe.
 */
export const HANG = { keller: 2, einbinden: 0.3, aufschuetten: 1.5, abgraben: 1, bruestung: 0.9, ueberFassade: 0.72, bodenHoechstens: 3, bodenMittel: 2.5 };

/** Gelände an den Ecken eines Hauses, m ü. M. */
/** `tal`: die tiefste Stelle rund um das Haus, wo sie zwischen zwei Ecken liegt; ab dort zählt die Höhe der Fassade. */
/** `mindestens`: tiefer darf der Boden nicht liegen, sonst wäre an zu viel vom Umfang abgegraben; `tief`: so tief darf hier abgegraben werden. */
export interface HangTeil { ecken: number[]; tal?: number; mindestens?: number; tief?: number }
/**
 * Der Erdgeschossboden jedes Teils eines Gebäudes am Hang, m ü. M.: so hoch wie möglich, ohne über die Grenzen in `HANG`
 * zu stehen, und nie so tief, dass bergseitig nach der Abgrabung ein Fenster im Erdreich läge. Die Teile einer Figur
 * liegen um halbe Geschosse versetzt, nur so weit nötig. `fassade`: zulässige Höhe über dem Gelände bis zum Boden.
 */
export function bodenAmHang(teile: HangTeil[], gh: number, fassade: number, mittel: number = HANG.bodenMittel, bodenHoechstens: number = HANG.bodenHoechstens): number[] {
  const halb = gh / 2, eps = 1e-6;
  const m = teile.map(t => {
    const tal = Math.min(...t.ecken), berg = Math.max(...t.ecken), schnitt = t.ecken.reduce((a, x) => a + x, 0) / t.ecken.length;
    const unten = Math.max(berg - (t.tief ?? HANG.abgraben) - HANG.bruestung, t.mindestens ?? -Infinity);
    return { unten, hoechstens: Math.max(unten, Math.min(berg - HANG.einbinden, (t.tal ?? tal) + Math.min(fassade, bodenHoechstens), schnitt + mittel)) };
  });
  const oben = Math.max(...teile.flatMap(t => t.ecken.map(e => e - HANG.einbinden)), ...teile.map(t => t.mindestens ?? -Infinity));
  // Der oberste Boden liegt auf seinem Höchstmass oder so, dass ein anderer Teil mit halben Geschossen seines trifft.
  const kandidaten = [oben, ...m.map(x => x.hoechstens + Math.ceil((oben - x.hoechstens) / halb - eps) * halb), ...m.map(x => x.hoechstens + Math.floor((oben - x.hoechstens) / halb + eps) * halb)].filter(z => z <= oben + eps);
  let best: { boden: number[]; wert: number } | null = null;
  for (const z of kandidaten) {
    const boden = m.map(x => {
      let s = Math.max(0, Math.ceil((z - x.hoechstens) / halb - eps));
      if (z - s * halb < x.unten - eps && s > 0) s--;
      return z - s * halb;
    });
    // Erst die Grenzen, dann so wenig im Hang wie möglich, dann ein Boden für alle.
    const ueber = m.reduce((a, x, i) => a + Math.max(0, boden[i] - x.hoechstens), 0), tief = m.reduce((a, x, i) => a + Math.max(0, x.hoechstens - boden[i]), 0);
    const wert = ueber * 100 + tief + (new Set(boden.map(b => b.toFixed(3))).size - 1) * 0.1;
    if (!best || wert < best.wert - eps) best = { boden, wert };
  }
  return best!.boden;
}
const MODELL: Herkunft = { art: 'annahme', quelle: 'Annahme nach dem «Modell zur Berechnung der maximal zulässigen Geschossfläche» des Kantons Zürich (Dezember 2021)' };
/**
 * Das schmale Haus auf der kleinen Parzelle (Zufallsprüfung 25. Dezember: an 11 von 36 bebaubaren Parzellen in Wohnzonen
 * «kein Haus», weil das kleinste Haus 10 × 9 m misst; auf den meisten steht heute eines). Es gilt nur, wo das übliche
 * keinen Platz hat, und darf mit der kurzen Seite zur Wohnseite stehen. Die Tiefe ist die kleinste, in der neben der
 * Aussenwand das Treppenhaus und ein Vorplatz liegen (KERN_TIEFE, projekt/index.ts); auf 9 m Länge hat daneben eine Wohnung
 * mit 1.5 bis 2.5 Zimmern Platz, auf 8.5 m bei keiner Tiefe ab 9 m (nachgerechnet mit planeWohnung). Annahme.
 */
export const SCHMALHAUS = { laenge: 9, tiefe: 7.2 };
/** Ab wann ein langes Haus am Hang in zwei gestaffelte geteilt wird: Länge, Gefälle darunter (anderthalb Geschosse), erlaubter Verlust an der Ziffer. Annahme. */
export const STAFFELN = { laenge: 20, gefaelle: 4.5, verlust: 0.15 };
/** Kleinere Häuser für den steilen Hang, Länge × Tiefe: gesucht nur, wo das übliche mit einem Geschoss talseitig zu hoch steht. Annahme. */
const HANGHAUS: [number, number][] = [[16, 12], [14, 12], [14, 10], [12, 10], [12, 9], [10, 9], [9, 7.2]];
/** Wie weit ein Haus der Variante über der zulässigen Höhe steht, Meter: für die Suche nach dem kleineren Haus. */
const UEBER = new WeakMap<Variante, number>();
/** Um wie viel der Keller einer Variante talseitig zu weit aus dem Boden steht, Meter (§ 293 Abs. 1 PBG). */
const KELLER = new WeakMap<Variante, number>();
/**
 * Dieselbe Form mit anderen Massen, im Baufeld, unter der Ziffer und am Hang geprüft wie die gefundenen; null, wo sie nicht hält. Welche Breite
 * gute Wohnungen gibt, weiss erst der Plan (projekt/formen-wahl.ts): ein halber Meter an der Fuge war an der Lindengartenstrasse 6 eine Wohnung
 * mehr oder weniger.
 */
const FORM_MASSE = new WeakMap<FormFigur, (rechtecke: Rechteck[]) => FormFigur | null>();
export const formMitMassen = (f: FormFigur, rechtecke: Rechteck[]): FormFigur | null => FORM_MASSE.get(f)?.(rechtecke) ?? null;
/** Kürzester Abstand eines Punkts zu einem Ring, Meter. */
const abstandRing = (p: Punkt, r: Punkt[]) => Math.min(...r.map((a, i) => abstandPunktStrecke(p, a, r[(i + 1) % r.length])));
/** So viel vom Umfang bleibt über die Grenze der Bauordnung hinaus ohne Abgrabung, für Weg und Parkfeld am Haus (Anteil, Annahme). */
const UMFANG_LUFT = 0.04;
/** So viel darf ein Haus über sein Baufeld ragen, m²: an einer Ecke sind das 5 cm (0.05 m² waren 22 cm, und der Gebäudeabstand fehlte um 0.10 m). */
const UEBERSTAND = 0.0025;
const LAENGEN = [9, 10, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 45, 50, 60];
const TIEFEN = [7.2, 8, 9, 10, 12, 14, 15, 18, 20, 22];

const de = (n: number, s = 0) => n.toLocaleString('de-CH', { maximumFractionDigits: s });

/**
 * Gelände an der Talfassade über einer Höhe (dem Boden des Untergeschosses), Meter: gemittelt über Ecken und Mitte
 * der Kante, die am weitesten in Fallrichtung liegt. Positiv: dort steckt der Boden im Erdreich.
 */
export function talGelaende(lage: Pick<Lage, 'gelaende'>, ring: Punkt[], fall: number, boden: number, gelaende: Ort['gelaende'] = null): number | null {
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
  const z = [a, b, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as Punkt].map(p => gelaendeHoehe(gelaende, p) ?? gelaendeBei(lage, p)).filter((x): x is number => x != null);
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

/**
 * Der Bonus, der auf die Grundziffer zählt: der Arealbonus ab der Arealfläche. Den Familienbonus gibt es nur für die Variante, deren
 * Wohnungsmix ihn verdienen muss (`familie`; Art. 23 BZO Kloten): bis zum 26. Dezember 2026 rechnete ihn jede Variante, und an der
 * Neubrunnenstrasse 15 standen 2'036 m² auf 1'888 zulässigen, mit 9 grossen von 19 Wohnungen statt mehr als der Hälfte. (CALC rechnet weiter
 * nach Julians Vorgabe: dort zählt der Bonus von selbst, und der Knopf schaltet ihn ab.)
 */
export function bonusFuer(recht: Baurecht, grundstueckM2: number, familie = false): { wert: number; text: string | null } {
  const b = recht.bonus;
  if (!b) return { wert: 0, text: null };
  const areal = b.arealAb != null && grundstueckM2 >= b.arealAb ? b.areal : 0;
  if (areal > 0 && (!familie || areal > b.familie)) return { wert: areal, text: `Arealüberbauung +${de(areal * 100)} % (ab ${de(b.arealAb!)} m²; ${b.herkunft.quelle})` };
  if (familie && b.familie > 0) return { wert: b.familie, text: `Familienwohnungen +${de(b.familie * 100)} % (${b.herkunft.quelle})` };
  return { wert: 0, text: null };
}

/** Wohin die Hauptwohnseite eines Hauses dieser Richtung schaut: die Längsseite, die mehr nach Süden zeigt; liegt das Haus Nord-Süd, nach Westen. */
export function hauptseiteFuer(richtung: number): number {
  const a = richtung + Math.PI / 2, b = richtung - Math.PI / 2;
  const sa = Math.sin(a), sb = Math.sin(b);
  if (Math.abs(sa - sb) > 0.2) return sa < sb ? a : b;
  return Math.cos(a) < Math.cos(b) ? a : b;
}

/** Ob die Parzelle selbst eine Strasse oder ein Weg ist (Bodenbedeckung der Amtlichen Vermessung): dann steht das als Grund da. */
export function verkehrText(lage: Pick<Lage, 'boden' | 'parzelle'>): string {
  const m2 = lage.boden.filter(b => b.art === 'strasse' || b.art === 'trottoir' || b.art === 'weg' || b.art === 'verkehrsinsel').reduce((s, b) => s + flaecheMass(gemeinsam(lage.parzelle.umriss, b.umriss)), 0);
  const teil = m2 / Math.max(1, flaecheMass(lage.parzelle.umriss));
  return teil >= 0.5 ? ` Die Parzelle ist zu ${de(teil * 100)} % Strasse oder Weg (Amtliche Vermessung).` : '';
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
  /** Quartiererhaltungszonen: das so vielte Haus mit einer anderen Form (huelle-q.ts). */
  form?: number;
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
  /** Das Projekt plant ein Schrägdach (hausform.ts): der Kniestock eines Dachgeschosses zählt an die Höhe der Fassade. */
  schraegdach?: boolean;
  /** Dach und Neigung aus den Nachbarn (hausform.ts): der Raum darunter zählt zur Baumasse. */
  hausform?: Hausform | null;
  /** Höchstens so viel von der Ziffer, m² oder m³: für ein kleineres Haus, wo das gezeichnete über dem Recht lag (plan.ts, `nachRecht`). */
  zifferHoechstens?: number;
  /** Nur intern: die Geschosshöhe, bevor sie am Hang kleiner wurde. */
  volleGeschosshoehe?: number;
  /** Nur intern: höchstens so viele Vollgeschosse, weil das Haus talseitig sonst über der zulässigen Höhe steht. */
  hoechstensGeschosse?: number;
  /** Gebäudehöhe, mit der die Abstände rechnen, wo das gezeichnete Haus höher ist als seine Geschosse (Hang, Kniestock), Meter. */
  abstandHoehe?: number;
  /** Weniger tief abgraben, als die Bauordnung zulässt, Meter: das Haus steht höher, wo sonst kein Weg zur Haustür oder kein Plan aufgeht (plan.ts). */
  abgrabenHoechstens?: number;
  /** Andere Figuren im selben Baufeld suchen (figuren.ts): die Studie für die Seite tut es, Rechnungen allein nicht. */
  figuren?: boolean;
  /** Häuser mit einer Form suchen (formen.ts): nur der eigene Programmteil nach dem Vergleich der Varianten tut es (plan.ts, `formenRechnen`). */
  formen?: true;
  /** Nur intern: so viele Häuser, gestaffelt am Hang, weil weniger und längere ein Geschoss verlören. */
  staffeln?: number;
  /** Nur intern: höchstens so lang und so tief, weil ein grösseres Haus am Hang zu hoch stünde. */
  hanghaus?: [number, number];
  /** Nur intern: das übliche Haus hat keinen Platz, gesucht wird ein schmales (`SCHMALHAUS`). */
  schmal?: boolean;
  /** Nur intern: warum das Haus nicht grösser ist, wenn es nicht die Abstände sind (Horgen: «zwischen den Abständen», begrenzt hat der Keller am Hang). */
  woran?: string;
  /** Nur intern: das Untergeschoss mit Wohnräumen ist nicht belichtet nachgewiesen (siehe `variante`). */
  ohneUnten?: boolean;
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

export function variante(lage: Lage, recht: Baurecht, art: Variante['art'], wahl: VolumenWahl = {}): Variante | OhneHaus {
  const v = varianteRechnen(lage, recht, art, wahl);
  if (!('grund' in v) || v.offen) return v;
  // «Kein Haus» darf nicht an einer Baulinie hängen, deren Strassenseite niemand belegt: dann ist es eine Frage, mit Zahl.
  const unklar = baufeldVorbereiten(lage, recht, wahl.dazu).linienUnklar;
  if (!unklar.length) return v;
  const andere = varianteRechnen({ ...lage, baulinien: lage.baulinien.map(b => (unklar.includes(b) ? { ...b, wirkseite: b.wirkseite === 'links' ? 'rechts' as const : 'links' as const } : b)) }, recht, art, wahl);
  if ('grund' in andere) return v;
  const linie = unklar.map(baulinieText).join(' und ');
  return { ...v, offen: true, grund: `Offen, nicht «kein Haus»: es hängt an der ${linie}. Auf welcher Seite die Strasse liegt, zeigt die Amtliche Vermessung nicht. Gilt die Angabe des Kantons, hat hier kein Haus Platz; liegt die Strasse auf der anderen Seite, sind es ${de(andere.innen)} m² innerhalb der Aussenwand. Beim Bauamt nachfragen.` };
}

function varianteRechnen(lage: Lage, recht: Baurecht, art: Variante['art'], wahl: VolumenWahl = {}): Variante | OhneHaus {
  const a0 = { ...VOLUMEN_ANNAHMEN, ...wahl.annahmen };
  // Zone ohne Ziffer (Quartiererhaltungszone der Stadt Zürich): die Hülle rechnet, Geschoss um Geschoss (huelle-q.ts). Im
  // geschlossenen Blockrand sind schmale Häuser üblich (Parzellen von 6 bis 8 m Front): kleinstes Haus 6 × 6.5 m.
  if (!recht.ziffer && recht.bauweise) return variantePerHuelle(lage, recht, art, wahl, { ...a0, mindestLaenge: Math.min(a0.mindestLaenge, 6), mindestTiefe: Math.min(a0.mindestTiefe, 6.5) });
  const a = wahl.schmal ? { ...a0, mindestLaenge: Math.min(a0.mindestLaenge, SCHMALHAUS.laenge), mindestTiefe: Math.min(a0.mindestTiefe, SCHMALHAUS.tiefe) } : a0;
  const schmal = !!wahl.schmal;
  const tiefen = wahl.schmal ? TIEFEN : TIEFEN.filter(t => t >= 9), laengen = wahl.schmal ? LAENGEN : LAENGEN.filter(l => l >= 10);
  // Hat das übliche Haus keinen Platz, ein schmales; bleibt auch dafür keiner, gilt der Grund des üblichen.
  const sonstSchmal = (grund: string): Variante | OhneHaus => {
    if (wahl.schmal) return { grund };
    // Über 12 m Höhe wächst der Mindestabstand: hat es mit allen Geschossen keinen Platz, mit weniger.
    let v = varianteRechnen(lage, recht, art, { ...wahl, schmal: true });
    for (let k = 4; k >= 2 && 'grund' in v; k--) if (k < (recht.vollgeschosse?.wert ?? 9)) v = varianteRechnen(lage, recht, art, { ...wahl, schmal: true, hoechstensGeschosse: Math.min(k, wahl.hoechstensGeschosse ?? 9) });
    if (!('grund' in v)) v.annahmen.unshift({ titel: 'Schmales Haus', wert: `ein Haus von ${de(a.mindestLaenge)} × ${de(a.mindestTiefe)} m hat hier keinen Platz: gesucht ist eines ab ${de(SCHMALHAUS.laenge)} × ${de(SCHMALHAUS.tiefe, 1)} m`, herkunft: { art: 'annahme', quelle: 'Annahme der Volumenstudie: so tief, dass neben der Aussenwand Treppenhaus und Vorplatz liegen' } });
    return 'grund' in v ? { grund } : v;
  };
  const dazu = wahl.dazu ?? [];
  const parzellen = grundstueckParzellen(lage, dazu);
  const F = parzellen.reduce((s, p) => s + p.flaeche, 0);
  // Für die Ziffer zählt, was in der Zone liegt: der Rest der Hauptparzelle (andere Zone, Wald, Landwirtschaft) nicht.
  const inZone = Math.max(0, Math.min(1, wahl.anteilInZone ?? 1));
  const Fz = F - lage.parzelle.flaeche * (1 - inZone);
  if (!recht.ziffer && recht.kernzone) return { grund: KERNZONE_BEFUND };
  if (!recht.ziffer) return { grund: 'Die Zone nennt weder Ausnützungs- noch Baumassenziffer.' };
  const ziffer = recht.ziffer;
  const az = ziffer.art === 'AZ';
  // Schwyz: die Flächennutzungsziffer begrenzt die Innengrundfläche, nicht die Geschossfläche (Art. 11 Abs. 1 PBR).
  const grundfl = az && !!ziffer.grundflaeche;
  const gross = art === 'maximal' || art === 'verdichtet', familie = art === 'familien';

  // ---- Geschosse: die Zahl der Zone; wo sie keine nennt (Baumasse), was in die Höhe der Fassade passt.
  let gh = a.geschosshoehe;
  let n = recht.vollgeschosse?.wert ?? (recht.hoehe ? Math.max(1, Math.floor(recht.hoehe.wert / gh + 1e-9)) : 0);
  if (!n) return { grund: 'Die Zone nennt weder Vollgeschosse noch eine Höhe.' };
  if (recht.hoehe && n * gh > recht.hoehe.wert + 1e-9) {
    // Die Geschosse müssen unter die Höhe der Zone: erst niedriger, bis zum Mindestmass des Modells, dann eines weniger.
    gh = Math.max(2.7, recht.hoehe.wert / n);
    while (n > 1 && n * gh > recht.hoehe.wert + 1e-9) n--;
  }
  if (wahl.hoechstensGeschosse != null) n = Math.min(n, wahl.hoechstensGeschosse);
  const nNachHoehe = n;

  // Ein Untergeschoss zählt nur als Wohnraum, wo es belichtet nachgewiesen ist: talseitig frei (Sockel). Fällt das Gelände
  // unter keinem möglichen Haus um ein Geschoss, geht das nicht; sonst entscheidet das gesetzte Haus (`ohneUnten`).
  const wohnUgZone = gross && az && (recht.untergeschosse?.wert ?? 0) > 0;
  const neigung = gelaendeEbene(lage.gelaende)?.neigung ?? 0;
  const unten = wohnUgZone && !wahl.ohneUnten && neigung * Math.hypot(recht.gebaeudelaenge?.wert ?? 60, a.tiefeMaximal) >= gh - 1e-9;
  // Wer auf das anrechenbare Untergeschoss verzichtet, bekommt wo die Bauordnung es so will die höhere Ziffer (Maur W1/25, Art. 34).
  const ohneUg = !unten ? ziffer.ohneUntergeschoss ?? null : null;
  const bonus = bonusFuer(recht, Fz, familie);
  const plus = grundfl ? wahl.zifferPlus ?? null : null;
  // Die Studie setzt nie mehr Geschosse als die Baugeschosszahl: Art. 11 Satz 2 mindert darum hier nicht (n ≤ BGZ).
  // Unter dem Schrägdach ist die Baumassenziffer grösser, wo die Bauordnung es sagt (Stäfa: ab 22.5° BZ(S); Winterthur: + 0.2).
  // Nur unter einem wirklichen Schrägdach: lässt die Zone kein Dachgeschoss zu, zeichnet die Studie ein flaches (Stäfa W2: 1'109 statt 1'045 m³).
  const schraegPlus = !az && wahl.hausform && wahl.hausform.dach !== 'flach' && recht.bmzSchraegdach && (wahl.hausform.neigung ?? 0) >= (recht.bmzSchraegdach.abNeigung ?? 0) && dachMassFuer(wahl.hausform, 14, 12, false, recht) ? recht.bmzSchraegdach : null;
  const moeglich = grundfl
    ? (fnzBeiGeschossen(ziffer.wert, recht.vollgeschosse?.wert ?? n, n) + (plus?.wert ?? 0)) * Fz
    : ((ohneUg?.wert ?? ziffer.wert) * (1 + bonus.wert) + (schraegPlus?.plus ?? 0)) * Fz;
  // Die Grundrisse zeichnen nur Wohnungen: wo der Zonenplan den Wohnanteil begrenzt, ist das Haus so klein, dass es ihn hält (wohnanteil.ts).
  const wohnDeckel = az && !grundfl && recht.wohnanteil?.max != null ? recht.wohnanteil.max * moeglich : Infinity;
  const zulaessig = Math.min(moeglich, wohnDeckel, wahl.zifferHoechstens ?? Infinity);
  const w2 = 2 * a.wand;
  const dachErlaubt = (recht.attika?.wert ?? 0) > 0 || (recht.dachgeschosse?.wert ?? 0) > 0 || (!az && (recht.dachhoehe?.wert ?? 0) >= gh);
  const rahmen = (zahl: number): Rahmen => {
    const hoehe = zahl * gh;
    // Unter einer Gesamthöhe muss auch das Attika Platz haben; unter Gebäude- und Fassadenhöhe steht es darüber.
    const dach = dachErlaubt && (recht.hoehe?.name !== 'Gesamthöhe' || (zahl + 1) * gh <= recht.hoehe.wert + 1e-9);
    // Wo die Bauordnung das Attika ab einem Anteil als Vollgeschoss zählt (Schwyz, 60 %), bleibt es darunter:
    // gemessen an der äusseren Fläche, die innere ist dann kleiner (Art. 9 Abs. 2 PBR Lachen nennt die Innengrundfläche).
    const anteil = recht.attikaHoechstAnteil?.wert ?? null;
    // Mit niedrigeren Geschossen (2.95 statt 3 m) sprang das Attika 1.475 m zurück, und vom Rücksprung blieben 1.375 m statt der 1.40 m
    // einer Dachterrasse: keine Attikawohnung hatte einen Aussenraum. Ein paar Zentimeter mehr Rücksprung sind immer zulässig.
    const r0 = recht.attikaRuecksprung.wert * gh, rueck = r0 < 1.5 && r0 >= 1.2 ? 1.5 : r0;
    const attikaTiefe = (t: number) => { let ta = t - 2 * rueck; if (anteil != null) ta = Math.min(ta, anteil * t); return dach && ta >= 4.5 ? ta : 0; };
    const dachUeber = (t: number) => { const d = dachMassFuer(wahl.hausform, 2 * t, t, false, recht); return d ? dachMittel(t, { ...d, art: 'sattel' }) : 0; };
    // Der Aufbau des Flachdachs gehört zu den Aussenmassen (baumasse.ts).
    const obenAuf = (t: number) => dachUeber(t) || FLACHDACH;
    const attikaZaehlt = (t: number) => (dachUeber(t) > 0 ? 0 : attikaTiefe(t));
    // FNZ: jedes Haus braucht seine Innengrundfläche, einmal, gleich wie viele Geschosse es hat.
    if (grundfl) return { art, n: zahl, gh, hoehe, attikaTiefe, bedarf: (l, t) => (l - w2) * (t - w2), laengeFuer: (rest, t) => rest / (t - w2) + w2 };
    return az ? {
      art, n: zahl, gh, hoehe, attikaTiefe,
      bedarf: (l, t) => zahl * (l - w2) * (t - w2),
      laengeFuer: (rest, t) => rest / (zahl * (t - w2)) + w2,
    } : {
      art, n: zahl, gh, hoehe, attikaTiefe,
      // Die Baumasse zählt das ganze Volumen über Boden, das Dach inbegriffen (§ 258 PBG): das Attika, oder den Raum unter dem Schrägdach.
      // Was am Hang vom Untergeschoss über dem Boden steht, kommt dazu, sobald das Haus gesetzt ist (`bauen`, baumasse.ts).
      bedarf: (l, t) => l * (t * (hoehe + obenAuf(t)) + attikaZaehlt(t) * gh),
      laengeFuer: (rest, t) => rest / (t * (hoehe + obenAuf(t)) + attikaZaehlt(t) * gh),
    };
  };
  // Auf einem kleinen Grundstück braucht schon das kleinste Haus mit allen Geschossen mehr, als die Ziffer hergibt:
  // dann ein Geschoss weniger, statt über die Ziffer zu bauen (gemessen: 110 bis 126 % auf 300 bis 400 m²).
  let r = rahmen(n);
  while (n > 1 && r.bedarf(a.mindestLaenge, a.mindestTiefe) > zulaessig + 0.01) r = rahmen(--n);
  if (r.bedarf(a.mindestLaenge, a.mindestTiefe) > zulaessig + 0.01) {
    return sonstSchmal(`Schon ein Haus von ${de(a.mindestLaenge)} × ${de(a.mindestTiefe)} m mit einem Geschoss braucht mehr als die ${de(zulaessig)} ${az ? 'm² anrechenbare Fläche' : 'm³ Baumasse'}, die die Ziffer zulässt.`);
  }
  // Für die Abstände zählt die Höhe ab dem tiefsten Boden bis zur Traufe, nicht nur die Geschosse: über 12 m bis 0.5 m mehr, höchstens die zulässige
  // (Stadt Zürich W5: 15.5 statt 15 m, rückwärtig 7.0 statt 6.5 m, § 270 Abs. 2 PBG).
  const hoehe = Math.max(wahl.abstandHoehe ?? 0, r.hoehe > 12 && recht.hoehe ? Math.max(r.hoehe, Math.min(recht.hoehe.wert, r.hoehe + 0.5)) : r.hoehe);
  // Was in einem zu engen Baufeld frei bliebe und was dann geht: das grösste Rechteck für ein Haus von höchstens zwei
  // Geschossen, und die beiden Wege, die ein Architekt nennen würde.
  const naeher = lage.kanton === 'SZ' ? '' : ' Mehr Breite gäbe ein Näherbaurecht, das der Nachbar einräumt (§ 270 Abs. 3 PBG), oder das gemeinsame Projekt mit ihm.';
  // Was die Häuser nebenan dem Baufeld nehmen, gehört zum Grund (Stationsstrasse 32: 5 m davor stand ein Haus, wo 8.5 m verlangt sind).
  const nahText = () => { const m = leer.abzuege.find(x => /^Gebäudeabstand/.test(x.titel))?.m2 ?? 0; return m > 5 ? ` Der Gebäudeabstand zu den Häusern nebenan nimmt ${de(m)} m² (§§ 271 und 274 PBG).` : ''; };
  const engText = (): string => {
    let best: Rechteck | null = null;
    // Das Einfamilienhaus darf auch mit der Schmalseite zur Sonne stehen.
    for (const w of richtungen) for (const hs of recht.hauptseiteRegel ? [rechtSeite(w)] : [wohnseite(w), w]) {
      const stueck = groesstesStueck(vorbereitet.fuer({ richtung: w, laenge: 10, tiefe: 6, hoehe: Math.min(hoehe, 2 * gh), hauptseite: hs }).flaeche);
      const q = stueck ? groesstesRechteck([stueck], w, 20, 12, 3) : null;
      if (q && (!best || q.laenge * q.tiefe > best.laenge * best.tiefe)) best = q;
    }
    const frei = best ? ` Frei ist höchstens ein Rechteck von rund ${de(best.laenge, 1)} × ${de(best.tiefe, 1)} m.` : '';
    const efh = best && best.tiefe >= 5 && best.laenge * best.tiefe >= 45 ? ' Darin steht ein Einfamilienhaus mit eigener Treppe über die Geschosse; die Studie plant nur Häuser mit Treppenhaus und Wohnungen.' : '';
    return `${nahText()}${frei}${efh}${naeher}`;
  };
  const attikaTiefe = r.attikaTiefe;
  // Wo die Bauordnung den Erdgeschossboden über dem gewachsenen Boden begrenzt (Stadt Zürich Art. 13 Abs. 3).
  const bodenHoechstens = recht.bodenHoechstens?.wert ?? Infinity;
  // Was über der obersten Decke mindestens noch an die Höhe der Fassade zählt: Dachfläche oder Dachrand, unter dem
  // Schrägdach die Dicke des Dachs (hoehe.ts, dachgeschoss.ts).
  const ueber = wahl.schraegdach ? Math.max(DACH_AUFBAU, ueberDecke(recht)) : ueberDecke(recht);
  // Über 12 m wächst der kantonale Mindestabstand um die Mehrhöhe (§ 270 Abs. 2 PBG); zwischen zwei Häusern für beide.
  const mehrhoehe = hoehe > 12 ? Math.min(16.5, MINDESTABSTAND + hoehe - 12) : 0;

  const vorbereitet = baufeldVorbereiten(lage, recht, dazu);
  // Wo das Reglement «in der Regel» höchstens wenige Wohneinheiten je Baute vorsieht (Lachen W2: 3, Art. 19 Abs. 3
  // PBR), setzt die realistische Variante kleine Häuser mit einer Wohnung je Geschoss: Ein-, Zwei- und
  // Dreifamilienhäuser. Mehrfamilienhäuser rechnet nur die Variante «maximal», mit Vorbehalt (`vorbehalt`).
  const jeBaute = art === 'realistisch' || art === 'villen' ? recht.wohneinheitenJeBaute?.wert ?? null : null;
  // Wie gross ein solches Haus ist, sagt das Reglement nicht: kleine Häuser (Annahme, verstellbar) oder grosse Villen.
  const haus = art === 'villen' ? VILLA : { laenge: a.kleinhausLaenge, tiefe: Math.min(a.kleinhausTiefe, a.tiefeRealistisch) };
  const tMax = jeBaute ? haus.tiefe : Math.min(wahl.hanghaus?.[1] ?? Infinity, gross ? a.tiefeMaximal : a.tiefeRealistisch);
  const lMax = wahl.hanghaus ? Math.min(wahl.hanghaus[0], recht.gebaeudelaenge?.wert ?? 60) : jeBaute ? Math.min(haus.laenge, recht.gebaeudelaenge?.wert ?? 60) : recht.gebaeudelaenge?.wert ?? 60;
  const leer = vorbereitet.fuer();
  // Kleiner als das kleinste Haus: nichts zu suchen (eine Strassenparzelle mit 22 m² Feld rechnete 29 Sekunden).
  if (leer.m2 < SCHMALHAUS.laenge * SCHMALHAUS.tiefe) return { grund: leer.m2 < 1 ? `Zwischen den Abständen bleibt kein Baufeld.${verkehrText(lage) || nahText()}` : `Im Baufeld von ${de(leer.m2)} m² hat kein Haus von rund ${de(VOLUMEN_ANNAHMEN.mindestLaenge)} × ${de(VOLUMEN_ANNAHMEN.mindestTiefe)} m Platz.${verkehrText(lage) || `${nahText()}${naeher}`}` };
  const aussen = groesstesStueck(leer.grundstueck);
  // Der Ort vor dem ersten Haus: Zugang, Lärm, Sonne, Schatten, Gelände (projekt/ort.ts).
  const ort: Ort = ortsanalyse(lage, leer.grenze, leer.grundstueck);
  const wohnseite = (richtung: number) => wohnseiteAmOrt(hauptseiteFuer(richtung), ort).vorn;
  // Vor welcher Fassade der grosse Grundabstand gilt: nach dem Wortlaut der Bauordnung, wo sie es sagt (hauptseite.ts), sonst vor der Wohnseite.
  const rechtSeite = (richtung: number) => hauptseiteNachRecht(recht.hauptseiteRegel, richtung, wohnseite(richtung));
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
  // Nimmt ein Haus nebenan dem Baufeld etwas, steht das neue auch in seiner Flucht zur Wahl: gleichlaufend geht am wenigsten verloren.
  const dazuRichtung = (w: number) => { const x = ((w % Math.PI) + Math.PI) % Math.PI; if (!richtungen.some(y => Math.abs(Math.sin(x - y)) < 0.09)) richtungen.push(x); };
  if (leer.abzuege.some(x => /^Gebäudeabstand/.test(x.titel) && x.m2 > 1)) for (const u of vorbereitet.nahe) { const h = u[0]?.[0] ? hauptrichtungen(u[0][0])[0] : null; if (h) { dazuRichtung(h.richtung); dazuRichtung(h.richtung + Math.PI / 2); } }
  if (wahl.richtung != null) {
    const x = ((wahl.richtung % Math.PI) + Math.PI) % Math.PI;
    richtungen.splice(0, richtungen.length, x, (x + Math.PI / 2) % Math.PI);
  }

  // ---- Häuser setzen. Ein grosses Haus braucht wegen des Mehrlängenzuschlags mehr Abstand als zwei kleine: darum
  // wird die Ziffer auch auf zwei und auf drei Häuser verteilt versucht, und der Plan mit der grössten Fläche gilt.
  const streifen = recht.anStrasse;
  const imStreifen = (h: Rechteck): boolean => !!streifen && h.ring.every(p => vorbereitet.hinterFlucht(p) <= streifen.tiefe + 0.3);
  const schaut = (wohin: number, nx: number, ny: number) => Math.cos(wohin) * nx + Math.sin(wohin) * ny > 0.99;
  /**
   * Zum schon gesetzten Haus die Summe der beiden Grenzabstände (§ 271 PBG): je Seite nach den Fassaden, die sich gegenüberstehen, vor einer
   * Hauptwohnseite mit dem grossen Grundabstand. Wo die Bauordnung im Streifen an der Strasse einen kleineren Grundabstand kennt (Kloten
   * Art. 56), gilt er für Häuser, die ganz in diesem Streifen stehen (`vorn`).
   */
  const sperrenUm = (g: Rechteck, neu: { richtung: number; laenge: number; tiefe: number; hs: number; vorn?: boolean; hoehe?: number }) => {
    const gHs = rechtSeite(g.richtung), gVorn = imStreifen(g), c = Math.cos(neu.richtung), s = Math.sin(neu.richtung), h = neu.hoehe ?? hoehe, mehr = neu.hoehe == null ? mehrhoehe : neu.hoehe > 12 ? Math.min(16.5, MINDESTABSTAND + neu.hoehe - 12) : 0;
    const fassaden = [{ n: [-s, c], lang: true }, { n: [s, -c], lang: true }, { n: [c, s], lang: false }, { n: [-c, -s], lang: false }];
    return g.ring.map((p, i) => {
      const q = g.ring[(i + 1) % 4];
      const mx = (p[0] + q[0]) / 2 - g.mitte[0], my = (p[1] + q[1]) / 2 - g.mitte[1], ml = Math.hypot(mx, my) || 1;
      const nx = mx / ml, ny = my / ml;
      const eigen = grenzabstand(recht, i % 2 === 0 ? g.laenge : g.tiefe, { hoehe: h, gross: schaut(gHs, nx, ny), grund: gVorn ? streifen!.abstand : undefined });
      // Die Fassade des neuen Hauses, die dieser Seite zugewandt ist.
      const zu = fassaden.reduce((x, y) => (y.n[0] * -nx + y.n[1] * -ny > x.n[0] * -nx + x.n[1] * -ny ? y : x));
      const seins = grenzabstand(recht, zu.lang ? neu.laenge : neu.tiefe, { hoehe: h, gross: schaut(neu.hs, zu.n[0], zu.n[1]), grund: neu.vorn ? streifen!.abstand : undefined });
      return { a: p, b: q, abstand: Math.max(eigen, mehr) + Math.max(seins, mehr) };
    });
  };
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
      if (flaecheMass(ohne([[r.ring]], [stueck])) > UEBERSTAND) continue;
      best = { r, n, weg };
    }
    return best.r;
  };
  // Das kleine Haus am steilen Hang rückt im freien Feld bis 8 m dorthin, wo unter ihm am wenigsten Gefälle liegt.
  const hanghaus = !!wahl.hanghaus;
  const flacher = (h: Rechteck, stueck: Vieleck): Rechteck => {
    const ux = Math.cos(h.richtung), uy = Math.sin(h.richtung), gefaelle = (x: Rechteck) => { const z = umfangPunkte(x.ring).map(p => gelaendeHoehe(ort.gelaende, p) ?? gelaendeBei(lage, p) ?? 0); return Math.max(...z) - Math.min(...z); };
    let best = { r: h, g: gefaelle(h) };
    for (let a = -8; a <= 8; a++) for (let b = -8; b <= 8; b++) {
      const r = rechteckMit(h, h.laenge, h.tiefe, [h.mitte[0] + a * ux - b * uy, h.mitte[1] + a * uy + b * ux]), g = gefaelle(r);
      if (g < best.g - 0.01 && flaecheMass(ohne([[r.ring]], [stueck])) <= UEBERSTAND) best = { r, g };
    }
    return best.r;
  };
  // Wo die Bauordnung nur verlangt, dass der grosse Grundabstand «mindestens vor einer Fassade» liegt (Horgen, Ziff. 5.2.1),
  // darf das schmale Haus wählen, vor welcher: sonst hatte auf 578 m² keines Platz.
  const freieSeite = schmal && /mindestens vor einer Fassade/.test(recht.hauptseite ?? '');
  /** Gilt der grosse Grundabstand vor der Längsseite, darf das Haus nicht so kurz werden, dass die andere Seite die längere ist (hauptseite.ts). */
  const laengsBleibt = (h: { laenge: number; tiefe: number }) => !recht.grundabstandGross || recht.hauptseiteRegel?.art !== 'laengsSued' || h.laenge >= h.tiefe - 0.25;
  const hauptseiten = (w: number) => { const h = rechtSeite(w); return freieSeite ? [h, h + Math.PI, h + Math.PI / 2, h - Math.PI / 2] : [h]; };
  let hauptAn: number | null = null;
  const setzen = (anzahl: number, frei = false): { haeuser: Rechteck[]; rest: number; wahl: { sonne: number; ohne: number; verlust: number; sonneBest: number }[] } => {
    const haeuser: Rechteck[] = [];
    const wahl: { sonne: number; ohne: number; verlust: number; sonneBest: number }[] = [];
    let rest = zulaessig;
    while (haeuser.length < anzahl && rest > zulaessig * 0.03) {
      // Jedes Haus nimmt seinen Teil von dem, was noch offen ist.
      const teil = rest / (anzahl - haeuser.length);
      let best: { r: Rechteck; wert: number; ueber: number; sonne: number; ohne: number; stueck: Vieleck | null; hs: number } | null = null;
      // Wie ein Architekt: was gleich viel bringt, steht mit der Wohnseite an der Sonne. Die Ausnützung kostet das nie:
      // eine sonnigere Lage, die bis 2 % weniger bringt, steht nur als Satz da (`sonniger`).
      let sonniger: { wert: number; sonne: number } | null = null;
      const band = Math.max(0.5, teil * 0.02);
      // Was neben den gesetzten Häusern frei bleibt, hängt nur am Baufeld und an den Abständen: viele Längen und Tiefen fragen dasselbe.
      const uebrig = new Map<Flaeche, Map<string, Vieleck | null>>();
      for (const richtung of frei || !haeuser.length ? richtungen : gebunden(haeuser[0].richtung)) for (const T of tiefen) {
        if (T > tMax + 1e-9) continue;
        for (const hs of hauptseiten(richtung)) {
        // Länger als nötig muss das Haus nicht sein: so trägt es auch nur den Mehrlängenzuschlag, den es braucht.
        // Zuerst die nötige Länge, dann kürzere: hat das Haus in voller Grösse Platz, bringt ein kürzeres nicht mehr.
        const noetig = Math.min(lMax, Math.max(schmal ? 0 : T, a.mindestLaenge, r.laengeFuer(teil, T)));
        const reihe = [noetig, ...laengen.filter(x => x < noetig - 0.5 && (schmal || x >= T)).reverse()];
        for (let nr = 0; nr < reihe.length; nr++) {
          const L = reihe[nr];
          const feld = vorbereitet.fuer({ richtung, laenge: L, tiefe: T, hoehe, hauptseite: hs });
          const suchen = (vorn: boolean): Rechteck | null => {
            const sperren = haeuser.map(g => sperrenUm(g, { richtung, laenge: L, tiefe: T, hs, vorn }));
            const da = uebrig.get(feld.flaeche) ?? new Map<string, Vieleck | null>(), name = sperren.map(k => k.map(x => x.abstand).join()).join('|');
            uebrig.set(feld.flaeche, da);
            let stueck = da.get(name);
            if (stueck === undefined) { stueck = groesstesStueck(haeuser.reduce((frei, g, i) => mitAbstand(ohne(frei, [[g.ring]]), sperren[i]), feld.flaeche)); da.set(name, stueck); }
            if (!stueck) return null;
            // Nach der genauen Prüfung ist das Rechteck rundum etwas enger (gesetzt wurden so Häuser von 8.8 m Tiefe):
            // darum wird die Mindesttiefe am Ergebnis geprüft. Eine Reserve in der Suche nähme einem Baufeld von genau 9 m das Haus.
            const h = groesstesRechteck([stueck], richtung, L, T, a.mindestTiefe, 0.25, anzahl > 1 && haeuser.length === 0 ? -1 : 0, schmal);
            letztesStueck = stueck;
            return h && h.laenge >= a.mindestLaenge - 1e-9 && h.tiefe >= a.mindestTiefe - 1e-9 && laengsBleibt(h) && (!vorn || imStreifen(h)) ? h : null;
          };
          let letztesStueck: Vieleck | null = null;
          const haus = (streifen && haeuser.length ? suchen(true) : null) ?? suchen(false);
          if (!haus) continue;
          const braucht = r.bedarf(haus.laenge, haus.tiefe);
          const wert = Math.min(braucht, teil), ueber = Math.max(0, braucht - teil);
          const s = sonnig(haus, recht.hauptseiteRegel ? wohnseite(richtung) : hs);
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
          if (besser) best = { r: haus, wert, ueber, sonne: s.anteil, ohne: s.ohne, stueck: letztesStueck, hs };
          if (haus.laenge >= L - 0.5 && haus.tiefe >= T - 0.5) break;
          // Hat die Tiefe T keinen Platz, braucht das weniger tiefe Haus mehr Länge als `noetig`: auch die längeren kommen zur Wahl
          // (Lindengartenstrasse 6: 14.9 × 11.2 m verdreht statt 16 × 10.5 m, sobald die Ziffer ohne Familienbonus zählt).
          if (nr === 0 && haus.tiefe < T - 0.5) reihe.push(...laengen.filter(x => x > noetig + 0.5 && x <= Math.min(lMax, r.laengeFuer(teil, a.mindestTiefe))));
        }
        }
      }
      if (!best) break;
      // Erst das gewählte Haus rückt in die Fluchten der gesetzten (je Kandidat wäre es zu teuer).
      if (haeuser.length && !frei && best.stueck) best.r = fluchten(best.r, haeuser, best.stueck);
      hauptAn = best.hs;
      if (hanghaus && best.stueck) best.r = flacher(best.r, best.stueck);
      // Mehr als sein Teil der Ziffer: das Haus wird kürzer, bis es genau reicht; ist es schon so kurz wie tief, auch schmaler.
      let haus = best.r;
      if (r.bedarf(haus.laenge, haus.tiefe) > teil + 0.01) {
        let t = haus.tiefe;
        const kurz = (t: number) => Math.max(schmal ? 0 : t, a.mindestLaenge, r.laengeFuer(teil, t));
        let l = kurz(t);
        while (r.bedarf(l, t) > teil + 0.01 && t > a.mindestTiefe) {
          t = Math.max(a.mindestTiefe, t - 0.25);
          l = kurz(t);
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
    } else for (let anzahl = 2; anzahl <= (freieSeite ? 1 : a.haeuser) && plan.rest > zulaessig * 0.015; anzahl++) {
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
          if (flaecheMass(ohne([[h.ring]], feld)) > UEBERSTAND) continue;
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
  if (wahl.staffeln) { const p = setzen(wahl.staffeln); if (p.haeuser.length < wahl.staffeln) return { grund: 'Für gestaffelte Häuser fehlt der Platz.' }; plan = p; }
  // Ein langes Haus am Hang steht an einem Ende hoch über dem Gelände: die Haustür liegt dann über Treppen (Zufallsprüfung 25.
  // Dezember: 33 m lang, 7.5 m Gefälle darunter, 23 Stufen zum Eingang von acht Wohnungen). Wie ein Architekt: zwei Häuser, der
  // Hang nimmt sie gestaffelt auf, solange sie nicht mehr als `STAFFELN.verlust` der Ziffer kosten.
  let gestaffelt = 0;
  if (!wahl.staffeln && !jeBaute && plan.haeuser.length === 1 && a.haeuser > 1 && plan.haeuser[0].laenge >= STAFFELN.laenge && (hangUnterHaus(ort.gelaende, plan.haeuser[0].ring)?.unterschied ?? 0) > STAFFELN.gefaelle) {
    const zwei = setzen(2);
    if (zwei.haeuser.length === 2 && zwei.rest <= plan.rest + zulaessig * STAFFELN.verlust
      && Math.max(...zwei.haeuser.map(h => hangUnterHaus(ort.gelaende, h.ring)?.unterschied ?? 0)) < hangUnterHaus(ort.gelaende, plan.haeuser[0].ring)!.unterschied * 0.75) { gestaffelt = hangUnterHaus(ort.gelaende, plan.haeuser[0].ring)!.unterschied; plan = zwei; }
  }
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
    return leer.m2 < 1 ? { grund: `Zwischen den Abständen bleibt kein Baufeld.${verkehrText(lage)}` } : sonstSchmal(`Im Baufeld von ${de(leer.m2)} m² hat kein Haus von rund ${de(a.mindestLaenge)} × ${de(a.mindestTiefe)} m Platz.${verkehrText(lage) || (wahl.schmal ? '' : engText())}`);
  }
  // Das Baufeld, das die Studie zeigt. Ein Haus: das Feld für dieses Haus, wie es wirklich dasteht (nicht für die
  // Masse, mit denen gesucht wurde). Mehrere Häuser: jedes hat sein eigenes Feld (andere Fassaden, andere Zuschläge);
  // gezeigt wird das Feld mit den Grundabständen, in dem alle liegen.
  const feld = haeuser.length === 1
    ? vorbereitet.fuer({ richtung: haeuser[0].richtung, laenge: haeuser[0].laenge, tiefe: haeuser[0].tiefe, hoehe, hauptseite: freieSeite && hauptAn != null ? hauptAn : rechtSeite(haeuser[0].richtung) })
    : vorbereitet.fuer();

  // ---- Geschosse als Körper. Attika- und Untergeschoss zählen nur über dem Freibetrag: der Fläche, die sich ergibt,
  // wenn die zulässige Ausnützung gleichmässig auf die zulässigen Vollgeschosse verteilt wird (§ 255 PBG).
  const freibetrag = az && !grundfl ? moeglich / (recht.vollgeschosse?.wert ?? n) : Infinity;
  // Wohin das nächste Gewässer liegt (See, Bach), vom Punkt aus; null ohne Gewässer im Umkreis.
  const wasserRichtung = (p: Punkt): number | null => {
    let best: { d: number; w: number } | null = null;
    for (const f of ort.wasser ?? []) for (const v of f) for (const q of v[0]) {
      const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (!best || d < best.d) best = { d, w: Math.atan2(q[1] - p[1], q[0] - p[0]) };
    }
    return best && best.d < 300 ? best.w : null;
  };
  /** Punkte der Grenze zu Nachbarn: dort ist jede Böschung aus. */
  const grenzpunkte = leer.grundstueck.flatMap(v => umfangPunkte(v[0], 1));
  /** Länge einer Figur in der Richtung ihres ersten Hauses: danach richtet sich ihr Dach (sprache.ts). */
  const spanneVon = (rs: Rechteck[]) => { const c = Math.cos(rs[0].richtung), s = Math.sin(rs[0].richtung), us = rs.flatMap(r => r.ring.map(p => p[0] * c + p[1] * s)); return Math.max(...us) - Math.min(...us); };
  // `zusammen`: die Rechtecke sind ein Gebäude (Doppelhaus, Winkel; figuren.ts). Seine Teile stehen auf einem Boden,
  // ausser am Hang stünde ein Teil talseitig zu hoch über dem Gelände: dann steht er ein halbes oder ganzes
  // Geschoss tiefer (`bodenAmHang`; jeder Teil hat sein eigenes Treppenhaus). Ansicht, Axonometrie und Dach zeichnen
  // den Versatz (Jury 24. Dezember, Maur: der Flügel schwebte talseitig 2.5 m über dem Gelände).
  // `einBoden`: ein Flügel ohne Treppenhaus geht durch die Fuge auf das Podest des anderen; dafür liegen beide Böden gleich hoch.
  // `halb`: er steht genau ein halbes Geschoss tiefer und hängt an den Zwischenpodesten (projekt/gast.ts).
  // `jeHaus`: steht ein Haus der Anlage talseitig zu hoch, verliert nur es ein Geschoss, nicht alle.
  const bauen = (mitUnten: boolean, mitAttika: boolean, rechtecke: Rechteck[] = haeuser, zusammen: boolean | 'einBoden' | 'halb' = false, jeHaus = false) => {
    const eckenVon = (h: Rechteck) => [h.mitte, ...h.ring].map(p => gelaendeHoehe(ort.gelaende, p) ?? gelaendeBei(lage, p)).filter((x): x is number => x != null);
    const eckenAlle = zusammen ? rechtecke.flatMap(eckenVon) : [];
    const koteGemeinsam = eckenAlle.length ? eckenAlle.reduce((s, x) => s + x, 0) / eckenAlle.length : null;
    // Am Hang ohne Untergeschoss mit Wohnräumen bekommt das Haus einen Keller, und der Erdgeschossboden liegt bergseitig
    // auf dem Gelände (Jury 24. Dezember, Maur, Tägernhügel 7: 5.1 m Gefälle unter dem Haus, das Erdgeschoss steckte
    // bergseitig 2.6 m im Hang, mit Fenstern im Erdreich). So wird am Hang gebaut: talseitig liegt der Keller frei.
    // Er hat keine Wohnräume und zählt darum nicht an die Ausnützung, auch nicht dort, wo die Zone ohne anrechenbares
    // Untergeschoss mehr Ziffer gibt (Maur W1/25, Art. 34).
    const kellerFuer = (h: Rechteck) => !mitUnten && (hangUnterHaus(ort.gelaende, h.ring)?.unterschied ?? 0) > HANG.keller;
    const kellerGemeinsam = zusammen && rechtecke.some(kellerFuer);
    // Das Gelände an jedem Punkt: gemessen aus dem Raster (swissALTI3D), sonst die Ebene des Orts durch das Mittel der Ecken, bei einer Figur aller Ecken. Dieselbe
    // Ebene zeichnen Ansicht und Axonometrie; mit den gemittelten Einzelhöhen lag der Boden bis 0.9 m neben der Zeichnung.
    const fallen = ort.gelaende?.fall != null ? [Math.cos(ort.gelaende.fall) * ort.gelaende.neigung, Math.sin(ort.gelaende.fall) * ort.gelaende.neigung] : [0, 0];
    const ebeneDurch = (rs: Rechteck[], z: number) => {
      if (gelaendeHoehe(ort.gelaende, rs[0].mitte) != null) return (p: Punkt) => gelaendeHoehe(ort.gelaende, p)!;
      const pk = rs.flatMap(r => [r.mitte, ...r.ring]);
      const cx = pk.reduce((s, p) => s + p[0], 0) / pk.length, cy = pk.reduce((s, p) => s + p[1], 0) / pk.length;
      return (p: Punkt) => z - (p[0] - cx) * fallen[0] - (p[1] - cy) * fallen[1];
    };
    const ebeneAlle = koteGemeinsam == null ? null : ebeneDurch(rechtecke, koteGemeinsam);
    const amHang = (h: Rechteck) => (hangUnterHaus(ort.gelaende, h.ring)?.unterschied ?? 0) > HANG.keller;
    // Zulässige Höhe des Bodens über dem tiefsten Gelände: Fassadenhöhe minus Vollgeschosse und Kniestock; eine Gesamthöhe misst anders.
    const fassade = (m = n) => (recht.hoehe && recht.hoehe.name !== 'Gesamthöhe' ? recht.hoehe.wert - m * gh - HANG.ueberFassade : Infinity);
    // Was die Bauordnung am Haus abgraben lässt (abgrabung.ts): die Tiefe nach der Hangneigung hier, und der tiefste Boden, bei dem noch genug vom
    // Umfang ohne Abgrabung bleibt. Gegraben wird bis unter den Boden (GRUBE.unterBoden, ort.ts); gezählt ab ABGRABUNG.ab.
    const grabenHier = (rs: Rechteck[], ebene: (p: Punkt) => number) => {
      const drin = (p: Punkt, r: Rechteck) => { const c = Math.cos(r.richtung), s = Math.sin(r.richtung), dx = p[0] - r.mitte[0], dy = p[1] - r.mitte[1]; return Math.abs(dx * c + dy * s) < r.laenge / 2 + 0.1 && Math.abs(dy * c - dx * s) < r.tiefe / 2 + 0.1; };
      const rand = rs.flatMap(r => umfangPunkte(r.ring).filter(p => !rs.some(o => o !== r && drin(p, o)))), z = rand.map(ebene).sort((a, b) => a - b), darf = recht.hang?.darf;
      const erlaubt = abgrabungTief(darf, neigungAm(rand, ebene)), annahme = erlaubt.annahme, tief = Math.min(erlaubt.tief, wahl.abgrabenHoechstens ?? Infinity);
      return { tief, annahme, mindestens: darf?.abgraben && darf.umfang ? z[Math.min(z.length - 1, Math.ceil(z.length * (1 - darf.umfang + UMFANG_LUFT)))] - ABGRABUNG.ab + GRUBE.unterBoden : -Infinity };
    };
    // Auf fast ebenem Land steht der Boden auf dem Mittel der Ecken; läge die Fassade damit an der tiefsten Stelle über der
    // zulässigen Höhe, steht er so viel tiefer, höchstens bis bergseitig nach der Abgrabung noch jedes Fenster frei ist.
    const hoechsterBoden = (rs: Rechteck[], ebene: (p: Punkt) => number, m = n, tief: number = HANG.abgraben) => { const z = rs.flatMap(h => umfangPunkte(h.ring)).map(ebene);
      return Math.max(Math.min(...z) + Math.min(recht.hoehe && recht.hoehe.name !== 'Gesamthöhe' ? recht.hoehe.wert - m * gh - ueber : Infinity, bodenHoechstens), Math.max(...rs.flatMap(h => h.ring).map(ebene)) - tief - HANG.bruestung); };
    const teilVon = (r: Rechteck, ebene: (p: Punkt) => number): HangTeil => { const g = grabenHier([r], ebene); return { ecken: r.ring.map(ebene), tal: Math.min(...umfangPunkte(r.ring).map(ebene)), mindestens: g.mindestens, tief: g.tief }; };
    const boeden = (rs: HangTeil[], m = n) => bodenAmHang(rs, gh, fassade(m), recht.fassung === 'alt' ? gh / 2 : HANG.bodenMittel, Math.min(HANG.bodenHoechstens, bodenHoechstens));
    const teile = ebeneAlle && kellerGemeinsam ? rechtecke.map(r => teilVon(r, ebeneAlle)) : null;
    const halbBoden = () => { const z = Math.min(boeden([teile![0]])[0], boeden([teile![1]])[0] + gh / 2); return [z, z - gh / 2]; };
    const versetzt = !teile ? null : zusammen === 'halb' ? halbBoden() : zusammen !== 'einBoden' ? boeden(teile)
      : rechtecke.map(() => boeden([{ ecken: teile.flatMap(t => t.ecken), tal: Math.min(...teile.map(t => t.tal!)), mindestens: Math.max(...teile.map(t => t.mindestens!)), tief: Math.min(...teile.map(t => t.tief!)) }])[0]);
    let ueberHoehe = -Infinity, kellerHoch = -Infinity, bodenHoch = -Infinity;
    // § 293 Abs. 1 PBG: vom Keller höchstens 1.5 m über dem gestalteten Boden, dafür höchstens 1.50 m aufgeschüttet, und die Böschung (60 %) endet vor der Grenze.
    const kellerUeber = (h: Rechteck, kote: number, ebene: (p: Punkt) => number) => Math.max(kote - KELLER_SICHTBAR - HANG.aufschuetten - Math.min(...umfangPunkte(h.ring).map(ebene)),
      ...(Math.min(...umfangPunkte(h.ring).map(ebene)) >= kote - KELLER_SICHTBAR ? [] : grenzpunkte.map(q => kote - KELLER_SICHTBAR - Math.max(0, abstandRing(q, h.ring) - 0.3) * 0.6 - ebene(q) - 0.05)));
    /** Der Erdgeschossboden eines Hauses mit `m` Vollgeschossen und um wie viel es damit über der zulässigen Höhe steht. */
    const stellen = (h: Rechteck, hi: number, keller: boolean, m: number) => {
      const ecken = eckenVon(h);
      const bezug = zusammen && eckenAlle.length ? eckenAlle : ecken;
      const mittel = bezug.length ? bezug.reduce((s, x) => s + x, 0) / bezug.length : null;
      const ebene = ebeneAlle ?? (mittel == null ? null : ebeneDurch([h], mittel));
      const zEcken = ebene ? h.ring.map(ebene) : [];
      // Mit Keller am Hang so hoch, wie das Recht es talseitig zulässt (`bodenAmHang`), ein Teil einer Figur um ganze
      // oder halbe Geschosse tiefer; sonst auf dem Mittel der Ecken.
      const kote0 = versetzt ? versetzt[hi] : keller && ebene ? boeden([teilVon(h, ebene)], m)[0] : koteGemeinsam ?? mittel;
      const grab = ebene ? grabenHier(zusammen ? rechtecke : [h], ebene) : null, mind = !versetzt && grab ? grab.mindestens : -Infinity;
      const hoechstens = !versetzt && ebene ? Math.max(mind, hoechsterBoden(zusammen ? rechtecke : [h], ebene, m, grab!.tief)) : Infinity;
      const tiefer = kote0 != null && kote0 > hoechstens + 1e-6, kote = kote0 == null ? null : tiefer ? hoechstens : Math.max(kote0, mind);
      const um = recht.hoehe && recht.hoehe.name !== 'Gesamthöhe' && ebene && kote != null ? kote + m * gh + ueber - Math.min(...umfangPunkte(h.ring).map(ebene)) - recht.hoehe.wert : -Infinity;
      const hoch = ebene && kote != null && Number.isFinite(bodenHoechstens) ? kote - Math.min(...umfangPunkte(h.ring).map(ebene)) - bodenHoechstens : -Infinity;
      return { ebene, zEcken, kote, tiefer: tiefer || (kote0 != null && kote !== kote0), um, hoch, tief: grab && !grab.annahme ? grab.tief : undefined };
    };
    const koerper: Baukoerper[] = rechtecke.map((h, hi) => {
      const innen = (h.laenge - w2) * (h.tiefe - w2);
      const geschosse: Geschoss[] = [];
      const keller = zusammen ? kellerGemeinsam : kellerFuer(h);
      let nH = n, ort0 = stellen(h, hi, keller, n);
      while (jeHaus && nH > 1 && ort0.um > 0.005) ort0 = stellen(h, hi, keller, --nH);
      const { ebene, zEcken, kote, tiefer, tief } = ort0;
      ueberHoehe = Math.max(ueberHoehe, ort0.um); bodenHoch = Math.max(bodenHoch, ort0.hoch);
      if (!mitUnten && kote != null && ebene) kellerHoch = Math.max(kellerHoch, kellerUeber(h, kote, ebene));
      // Auch auf ebenem Land hat jedes Haus einen Keller: Abstellräume, Velos und Technik lägen sonst nirgends (Abnahme 24.
      // Dezember, Kloten: «37 m² Abstellräume im Untergeschoss der Häuser», und kein Schnitt zeigte eines).
      if (zusammen === 'halb' && hi) { /* Sein Keller läge ein halbes Geschoss unter dem des Haupthauses, ohne Treppe dorthin. */ }
      else if (mitUnten) geschosse.push({ name: 'Untergeschoss mit Wohnräumen', art: 'unter', umriss: h.ring, von: -gh, bis: 0, gf: h.laenge * h.tiefe, innen, anrechenbar: 0 });
      else geschosse.push({ name: 'Untergeschoss mit Keller und Technik', art: 'unter', umriss: h.ring, von: -gh, bis: 0, gf: h.laenge * h.tiefe, innen, anrechenbar: 0, nurNebenraeume: true });
      for (let i = 0; i < nH; i++) {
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
        geschosse.push({ name: 'Attika', art: 'attika', umriss: att.ring, von: nH * gh, bis: (nH + 1) * gh, gf: att.laenge * ta, innen: (att.laenge - w2) * (ta - w2), anrechenbar: 0 });
      }
      const versatz = versetzt ? Math.max(...versetzt) - versetzt[hi] : 0;
      // Fällt das Gelände unter dem Haus um eine Geschosshöhe, schaut die Wohnseite ins Tal. Ein Sockel mit
      // Gartenwohnungen entsteht aber nur, wo das Gelände an der Talfassade nicht über dem Boden des Untergeschosses
      // liegt: dort hat der Sitzplatz Boden und haben die Fenster Licht (§ 302 Abs. 2 PBG). Eine Abgrabung plant die
      // Studie nicht (Jury 19. Dezember: 24 % über 16 m ergeben keinen ganzen Sockel).
      const h0 = hangUnterHaus(ort.gelaende, h.ring);
      const hang = h0 && h0.unterschied >= gh - 1e-9 ? { ...h0, talGelaende: kote == null ? null : talGelaende(lage, h.ring, h0.fall, kote - gh, ort.gelaende) } : null;
      // Ein Keller ist kein Sockel mit Gartenwohnungen, auch wo er talseitig frei liegt.
      const sockel = !keller && hang && hang.talGelaende != null && hang.talGelaende <= 1e-9 ? { fall: hang.fall, unterschied: hang.unterschied } : null;
      for (const g of geschosse) if (g.art === 'unter' && hang && !g.nurNebenraeume) g.name = sockel ? 'Sockelgeschoss mit Gartenwohnungen' : 'Untergeschoss mit Keller und Technik';
      // Die Wohnseite des Grundrisses folgt dem Ort (Zugang, Sonne, Lärm, Hang); gesetzt wird das Volumen wie bisher.
      const gr = grundrissAmOrt(hauptseiteFuer(h.richtung), ort, hang ? hang.fall : null);
      return { mitte: h.mitte, laenge: h.laenge, tiefe: h.tiefe, richtung: h.richtung, hoehe: nH * gh, kote, geschosse, ...(tief != null ? { abgraben: tief } : {}),
        ...((keller || zusammen || tiefer || amHang(h)) && kote != null && ebene ? { gelaendeUeberEg: ebene(h.mitte) - kote } : {}),
        ...((keller || amHang(h)) && kote != null && zEcken.length ? { gelaendeSpanne: [Math.min(...zEcken) - kote, Math.max(...zEcken) - kote] as [number, number] } : {}),
        ...(versatz > 1e-6 ? { versatz } : {}), vorn: gr.vorn, sockel, hang, grundriss: gr.typ,
        ...(recht.kuerzel ? { zone: recht.kuerzel } : {}), ...(jeBaute ? { wohnungenHoechstens: jeBaute } : {}) };
    });
    // Bergseitig abgegraben, wo das Gelände über dem Boden liegt: um das ganze Gebäude, damit jede Zeichnung dasselbe zeigt.
    const graben = koerper.filter(k => k.gelaendeSpanne && k.gelaendeSpanne[1] > 0 && k.kote != null).map(k => ({ mitte: k.mitte, laenge: k.laenge, tiefe: k.tiefe, richtung: k.richtung, boden: k.kote!, ...(k.abgraben != null ? { tief: k.abgraben } : {}) }));
    if (zusammen) { const mitHoeheren = graben.map(g => { const hoeher = koerper.filter(k => k.kote! > g.boden + 0.05).map(k => ({ mitte: k.mitte, laenge: k.laenge, tiefe: k.tiefe, richtung: k.richtung })); return hoeher.length ? { ...g, hoeher } : g; }); if (graben.length) for (const k of koerper) k.graben = mitHoeheren; } else for (const k of koerper) { const g = graben.filter(x => x.mitte === k.mitte); if (g.length) k.graben = g; }
    const alle = koerper.flatMap(k => k.geschosse);
    const summe = (f: (g: Geschoss) => number, nur?: Geschoss['art']) => alle.filter(g => !g.nurNebenraeume && (!nur || g.art === nur)).reduce((s, g) => s + f(g), 0);
    for (const artFrei of ['attika', 'unter'] as const) {
      const ueber = alle.filter(g => g.art === artFrei && !g.nurNebenraeume).reduce((t, g) => t + g.innen, 0) - freibetrag;
      if (ueber > 0.5) { const erstes = alle.find(g => g.art === artFrei && !g.nurNebenraeume); if (erstes) erstes.anrechenbar = ueber; }
    }
    // Baumasse: vom gewachsenen Boden bis zur Oberkante des Dachs, mit dem Untergeschoss, wo es aus dem Boden schaut (§ 258 PBG, baumasse.ts).
    const boden = ebeneAlle ? (p: Punkt) => ebeneAlle(p) : (p: Punkt) => gelaendeHoehe(ort.gelaende, p) ?? gelaendeBei(lage, p);
    const volumen = az ? koerper.reduce((s, k) => s + k.geschosse.filter(g => g.art !== 'unter').reduce((x, g) => x + g.gf * (g.bis - g.von), 0), 0)
      : koerper.reduce((s, k) => s + baumasse(k, dachMassFuer(wahl.hausform, zusammen ? spanneVon(rechtecke) : k.laenge, k.tiefe, false, recht), boden).m3, 0);
    return { koerper, alle, summe, volumen, ueberHoehe, kellerHoch: Math.max(kellerHoch, bodenHoch), bodenHoch, erreicht: az ? summe(g => g.anrechenbar) : volumen };
  };
  // Mit weniger Geschossen als zulässig sind sie grösser als der Freibetrag: was darüber liegt, zählt an die Ziffer.
  // Reicht sie dafür nicht, bleibt erst das Untergeschoss weg, dann das Attika.
  let mitUnten = unten, mitAttika = !jeBaute || n + 1 <= jeBaute;
  let bau = bauen(mitUnten, mitAttika);
  if (az && bau.erreicht > zulaessig + 0.5 && mitUnten) { mitUnten = false; bau = bauen(mitUnten, mitAttika); }
  // Baumasse: was das Untergeschoss am Hang über dem Boden zeigt und was das Dach wirklich fasst, steht erst mit dem gesetzten Haus fest.
  // Dann wird das längste Haus kürzer, zuletzt schmaler, bevor das oberste Geschoss wegfällt (Stationsstrasse 32: 986 statt 804 m³).
  const passeEin = (): void => {
    for (let i = 0; i < 240 && bau.erreicht > zulaessig + 0.5; i++) {
      const h = haeuser.reduce((a, b) => (b.laenge > a.laenge ? b : a)), hi = haeuser.indexOf(h);
      if (h.laenge - 0.25 >= a.mindestLaenge && h.laenge - 0.25 >= (schmal ? 0 : h.tiefe)) haeuser[hi] = kuerzen(h, 0, 0.25);
      else if (h.tiefe - 0.25 >= a.mindestTiefe) haeuser[hi] = rechteckMit(h, h.laenge, h.tiefe - 0.25);
      else if (h.laenge - 0.25 >= a.mindestLaenge && laengsBleibt(kuerzen(h, 0, 0.25))) haeuser[hi] = kuerzen(h, 0, 0.25);
      else break;
      bau = bauen(mitUnten, mitAttika);
    }
  };
  if (!az) passeEin();
  // Unter dem Schrägdach zählt der Raum mit oder ohne Wohnung: ihn wegzulassen macht die Baumasse nicht kleiner.
  if (bau.erreicht > zulaessig + 0.5 && mitAttika && !(!az && dachMassFuer(wahl.hausform, haeuser[0].laenge, haeuser[0].tiefe, false, recht))) { mitAttika = false; bau = bauen(mitUnten, mitAttika); }
  if (!az && bau.erreicht > zulaessig + 0.5) return n > 1 ? varianteRechnen(lage, recht, art, { ...wahl, hoechstensGeschosse: n - 1 })
    : sonstSchmal(`Schon ein Haus von ${de(a.mindestLaenge)} × ${de(a.mindestTiefe)} m mit einem Geschoss braucht mit Dach und dem Untergeschoss, das am Hang über dem Boden steht, ${de(bau.erreicht)} m³; zulässig sind ${de(zulaessig)} m³ Baumasse.`);
  if (mitUnten && !bau.koerper.every(k => k.sockel)) return varianteRechnen(lage, recht, art, { ...wahl, ohneUnten: true });
  // Steht der Keller talseitig weiter aus dem Boden, als § 293 PBG zulässt (Rainweg 3 in Horgen: 3.66 m), wird das Haus kleiner, bis das Gefälle
  // unter ihm klein genug ist: je Schritt die Seite, die am meisten hilft. Reicht auch das kleinste nicht, bleibt es, und die Messung sagt es.
  const kellerGrund = (b: typeof bau) => (b.bodenHoch > 0.02 ? `läge der Erdgeschossboden talseitig mehr als ${de(bodenHoechstens, 1)} m über dem gewachsenen Boden` : 'stünde der Keller talseitig zu weit aus dem Boden');
  let kellerText: Annahme | null = null, kellerWarum = '';
  if (bau.kellerHoch > 0.02 && !jeBaute) {
    const rs = [...haeuser], masseVon = (xs: Rechteck[]) => xs.map(h => `${de(h.laenge, 1)} × ${de(h.tiefe, 1)} m`).join(' und ');
    let b = bau;
    for (let i = 0; i < 160 && b.kellerHoch > 0.02; i++) {
      const wahlen = rs.flatMap((h, hi) => [h.tiefe - 0.5 >= a.mindestTiefe ? rechteckMit(h, h.laenge, h.tiefe - 0.5) : null, h.laenge - 0.5 >= a.mindestLaenge ? kuerzen(h, 0, 0.5) : null, h.laenge - 0.5 >= a.mindestLaenge ? kuerzen(h, 1, 0.5) : null, h.laenge - 0.5 >= a.mindestLaenge ? kuerzen(h, -1, 0.5) : null]
        .flatMap(x => { if (!x || !laengsBleibt(x)) return []; const p = rs.map((y, j) => (j === hi ? x : y)), q = bauen(mitUnten, mitAttika, p); return [{ p, q }]; }));
      const beste = wahlen.reduce<(typeof wahlen)[number] | null>((m, x) => (!m || x.q.kellerHoch < m.q.kellerHoch - 1e-6 ? x : m), null);
      if (!beste || beste.q.kellerHoch >= b.kellerHoch - 1e-6) break;
      rs.splice(0, rs.length, ...beste.p); b = beste.q;
    }
    if (b.kellerHoch <= 0.02) {
      kellerWarum = kellerGrund(bau);
      kellerText = { titel: 'Kleineres Haus am Hang', wert: `${masseVon(rs)} statt ${masseVon(haeuser)}: unter dem grösseren ${kellerGrund(bau)}`, herkunft: { art: 'berechnet', quelle: `berechnet aus dem Gelände am Haus; ${bau.bodenHoch > 0.02 ? recht.bodenHoechstens!.herkunft.quelle : KELLER_QUELLE}` } };
      haeuser.splice(0, haeuser.length, ...rs); bau = b;
    }
  }
  // Unter dem Schrägdach zählt das Dachgeschoss mehr als die letzten Meter Haus: fehlt am Hang die Höhe für seinen Kniestock, wird das Haus
  // kürzer oder weniger tief, bis er Platz hat, solange Vollgeschoss und Dach zusammen mehr bringen (ein Dachgeschoss bringt rund die Hälfte
  // eines Vollgeschosses, Annahme; Tägernhügel 7 in Maur). Niedrigere Geschosse helfen nur bis 2.93 m: darunter bleiben über dem Podest an der
  // Traufe keine 2.10 m Kopfhöhe (gemessen bei 25°).
  const dgPasst = (b: ReturnType<typeof bauen>) => gh - (b.ueberHoehe + HANG.ueberFassade - ueber) / n - 0.001 >= Math.min(gh, 2.93);
  if (wahl.schraegdach && dachErlaubt && !jeBaute && haeuser.length === 1 && !dgPasst(bau)) kleiner: for (let um = 0.25; um <= 6; um += 0.25) {
    const h = haeuser[0];
    for (const x of [h.tiefe - um >= a.mindestTiefe ? rechteckMit(h, h.laenge, h.tiefe - um) : null, h.laenge - um >= a.mindestLaenge ? kuerzen(h, 0, um) : null]) {
      if (!x || !laengsBleibt(x) || x.laenge * x.tiefe * (n + 0.5) <= h.laenge * h.tiefe * n) continue;
      const b = bauen(mitUnten, mitAttika, [x]);
      if (dgPasst(b) && b.kellerHoch <= Math.max(0.02, bau.kellerHoch)) { haeuser[0] = x; bau = b; break kleiner; }
    }
  }
  // Steht das Haus auch so tief wie möglich talseitig noch zu hoch, werden erst die Geschosse niedriger (bis zum Mindestmass
  // des Modells, 2.70 m), dann fällt eines weg. Ein einziges Geschoss bleibt; ist es zu hoch, sagt es der Befund.
  // Unter dem Schrägdach zuerst so, dass ein bewohntes Dachgeschoss mit ganzem Kniestock Platz hat (HANG.ueberFassade).
  let hoeheText: Annahme | null = null;
  const mitDg = wahl.schraegdach && dachErlaubt ? bau.ueberHoehe + HANG.ueberFassade - ueber : -Infinity, ghDg = gh - mitDg / n - 0.001;
  const ghNeu = mitDg > 0.005 && ghDg >= 2.7 ? ghDg : bau.ueberHoehe > 0.005 ? Math.max(2.7, gh - bau.ueberHoehe / n - 0.001) : gh;
  // Niedrigere Geschosse nur, wenn sie das Haus wirklich unter die zulässige Höhe bringen; jede Runde ist niedriger als die vorige.
  const niedriger = ghNeu < gh - 1e-6 && (gh - ghNeu) * n >= bau.ueberHoehe - 0.005;
  if (niedriger || (bau.ueberHoehe > 0.005 && n > 1)) {
    const text = (was: string): Annahme => ({ titel: 'Höhe am Hang', wert: `${was}: talseitig ab dem gewachsenen Gelände gemessen stünde das Haus sonst über den ${de(recht.hoehe!.wert, 1)} m ${recht.hoehe!.name}`, herkunft: { art: 'berechnet', quelle: `berechnet aus dem Gelände am Haus; ${recht.hoehe!.herkunft.quelle}` } });
    // Fällt ein Geschoss weg, haben die übrigen wieder ihre volle Höhe.
    const ghVoll = wahl.volleGeschosshoehe ?? a.geschosshoehe;
    const v = varianteRechnen(lage, recht, art, { ...wahl, volleGeschosshoehe: ghVoll, ...(niedriger ? {} : { hoechstensGeschosse: n - 1, woran: `mit ${n} Vollgeschossen stünde es talseitig über der zulässigen Höhe` }), annahmen: { ...wahl.annahmen, geschosshoehe: niedriger ? ghNeu : ghVoll } });
    // Kürzere Häuser, am Hang gestaffelt, überdecken weniger Gefälle: sie behalten oft das Geschoss, das ein langes verlöre
    // (50 × 14 m auf 18 % Hang: zwei statt vier Vollgeschosse, 58 % der Ziffer).
    if (!niedriger && !jeBaute && !wahl.staffeln && haeuser.length < a.haeuser && Math.max(...haeuser.map(h => h.laenge)) >= STAFFELN.laenge) {
      const g = varianteRechnen(lage, recht, art, { ...wahl, staffeln: haeuser.length + 1 });
      if (!('grund' in g) && (UEBER.get(g) ?? 0) <= 0.005 && g.innen > ('grund' in v ? 0 : v.innen) * 1.03) {
        g.annahmen.unshift(text(`${haeuser.length + 1} gestaffelte Häuser statt ${haeuser.length === 1 ? 'eines langen' : haeuser.length}`));
        return g;
      }
    }
    // Mehrere Häuser: nur das, das zu hoch steht, verliert ein Geschoss, wo das mehr Fläche lässt als eines weniger für alle.
    const einzeln = !niedriger && haeuser.length > 1 ? bauen(mitUnten, mitAttika, haeuser, false, true) : null;
    if (einzeln && einzeln.ueberHoehe <= 0.005 && einzeln.erreicht <= zulaessig + 0.5 && einzeln.summe(g => g.innen) > ('grund' in v ? 0 : v.innen)) {
      bau = einzeln;
      const weniger = einzeln.koerper.flatMap((k, i) => { const m = k.geschosse.filter(g => g.art === 'voll').length; return m < n ? [`Haus ${'ABCDEFGHIJKLMNOP'[i] ?? i + 1} ${m} statt ${n} Vollgeschosse`] : []; });
      hoeheText = text(weniger.join(', '));
    } else if (!('grund' in v)) {
      if (!v.annahmen.some(x => x.titel === 'Höhe am Hang')) v.annahmen.unshift(text(v.vollgeschosse < n ? `${v.vollgeschosse} statt ${n} Vollgeschosse` : 'niedrigere Geschosse'));
      return v;
    }
  }
  // Mit einem Geschoss noch zu hoch: ein kleineres Haus überdeckt weniger Gefälle (Zufallsprüfung 25. Dezember: 13.7 × 13 m auf
  // 20 % Hang stand talseitig 5.27 statt 4.50 m hoch, und die Seite empfahl nichts).
  // Ebenso, wo der Keller talseitig zu weit aus dem Boden stünde (§ 293 Abs. 1 PBG): das kleinere Haus rückt dorthin, wo es flacher ist.
  const kellerZuHoch = bau.kellerHoch > 0.02;
  if ((kellerZuHoch || (bau.ueberHoehe > 0.005 && n === 1)) && !jeBaute && !wahl.hanghaus) {
    for (const [l, t] of HANGHAUS) {
      const v = varianteRechnen(lage, recht, art, { ...wahl, hanghaus: [l, t], schmal: t < 9 || wahl.schmal, woran: kellerZuHoch ? `grösser ${kellerGrund(bau)}` : 'grösser stünde es talseitig über der zulässigen Höhe' });
      if ('grund' in v || (UEBER.get(v) ?? 0) > 0.005 || (KELLER.get(v) ?? 0) > 0.02) continue;
      v.annahmen.unshift({ titel: 'Kleineres Haus am Hang', wert: `${v.koerper.map(k => `${de(k.laenge, 1)} × ${de(k.tiefe, 1)} m`).join(' und ')} statt ${haeuser.map(h => `${de(h.laenge, 1)} × ${de(h.tiefe, 1)} m`).join(' und ')}${kellerZuHoch ? `: unter dem grösseren ${kellerGrund(bau)}` : `: das grössere stünde talseitig ${de(bau.ueberHoehe, 2)} m über den ${de(recht.hoehe!.wert, 1)} m ${recht.hoehe!.name}`}`, herkunft: { art: 'berechnet', quelle: `berechnet aus dem Gelände am Haus; ${kellerZuHoch ? (bau.bodenHoch > 0.02 ? recht.bodenHoechstens!.herkunft.quelle : KELLER_QUELLE) : recht.hoehe!.herkunft.quelle}` } });
      return v;
    }
  }
  const { koerper, alle, summe, volumen, erreicht } = bau;
  const grenzeVon = (m: number): Variante['begrenzt'] => (m >= moeglich * 0.985 ? 'ziffer' : m >= wohnDeckel * 0.985 ? 'wohnanteil' : 'baufeld');
  /**
   * Eine Form als Körper: nach der Ziffer und am Hang so weit gekürzt, dass Traufe mit Kniestock und Keller halten. Massstab ist die Regel, nie
   * was das heutige Haus überschreitet. Gekürzt wird weg von der Fuge, sie bleibt stehen.
   */
  const formSetzen = (k: FormKandidat, h0: Rechteck, andere: Rechteck[], halb = false): NonNullable<Variante['formen']>[number] | NonNullable<Variante['formenNicht']>[number] => {
    // Was jeder Teil ist und woran er hängt: bei zwei Teilen sagt es die Art, bei dreien der Fund.
    const teile = k.teile ?? [{ rolle: k.art === 'fluegel' ? 'gast' as const : mitTrakt(k.art) ? 'trakt' as const : 'haus' as const, an: 0 }], drei = teile.length > 1;
    const fluegel = teile[0].rolle === 'gast', trakt = teile.some(t => t.rolle === 'trakt'), quer = stehtQuer(k.rechtecke), wirtMin = fluegel ? k.kern + FORM_ANNAHMEN.wohnungMin + 2 * wandDicke(WANDAUFBAUTEN.putz) : FORM_ANNAHMEN.teilMin;
    const mindest = k.rechtecke.map((_, i) => (i && teile[i - 1].rolle === 'trakt' ? { l: FORM_ANNAHMEN.traktMin, t: FORM_ANNAHMEN.traktTiefen[0] } : fluegel ? (i ? { l: FORM_ANNAHMEN.gastMin, t: Math.min(...FORM_ANNAHMEN.gastTiefen) } : { l: wirtMin, t: FORM_ANNAHMEN.wirtTiefe }) : { l: FORM_ANNAHMEN.teilMin, t: FORM_ANNAHMEN.tiefen[0] }));
    // Ohne Lift sind es höchstens vier Wohnungen an der Treppe: mit zwei Vollgeschossen bleibt das Dach dann leer.
    // Das gezeichnete Dach fasst etwas mehr, als die Suche schätzt (Bülach: 0.3 bis 0.9 % mehr Baumasse, und der Plan hielt die Ziffer nicht).
    const zulForm = az ? zulaessig : 0.99 * zulaessig;
    const mitDach = mitAttika && !(fluegel && k.kern === KERN_BREITE_OHNE_LIFT && n === 2);
    const stellen = (rs: Rechteck[]) => {
      // Flügel und Trakt haben eine Tür durch die Fuge: ein Boden für beide.
      const x = bauen(mitUnten, mitDach, rs, halb ? 'halb' : fluegel || trakt ? 'einBoden' : true);
      if (!andere.length) return { ...x, teile: x.koerper };
      const y = bauen(mitUnten, mitAttika, andere);
      return { ...x, teile: x.koerper, koerper: [...x.koerper, ...y.koerper], summe: (f: (g: Geschoss) => number, nur?: Geschoss['art']) => x.summe(f, nur) + y.summe(f, nur), volumen: x.volumen + y.volumen, erreicht: x.erreicht + y.erreicht };
    };
    /** Welches Ende eines Teils beim Kürzen stehen bleibt: das an der Fuge. */
    const anker = (rs: Rechteck[], i: number) => { const x = rs[i], o = rs[i ? 0 : 1]; return (o.mitte[0] - x.mitte[0]) * Math.cos(x.richtung) + (o.mitte[1] - x.mitte[1]) * Math.sin(x.richtung) < 0 ? 1 : -1; };
    const nein = (grund: string) => ({ art: k.art, grund });
    // Nur am Hang, wo der Flügel talseitig steht, und nur ohne Lift: er hält nicht auf halber Höhe.
    if (halb && (!fluegel || k.kern !== KERN_BREITE_OHNE_LIFT || k.rechtecke.length !== 2)) return nein('ein halbes Geschoss tiefer hält kein Lift');
    /** Am Winkel: ob die Stirn des Trakts noch auf der Längsseite des Hauses liegt. */
    const haengtAn = (rs: Rechteck[]) => { const [h, a] = rs, c = Math.cos(h.richtung), s = Math.sin(h.richtung), v = Math.abs((a.mitte[1] - h.mitte[1]) * c - (a.mitte[0] - h.mitte[0]) * s), u = Math.abs((a.mitte[0] - h.mitte[0]) * c + (a.mitte[1] - h.mitte[1]) * s); return Math.abs(v - h.tiefe / 2 - a.laenge / 2) < 0.01 && u + a.tiefe / 2 <= h.laenge / 2 + 0.01; };
    /** Bei drei Teilen: ob jeder noch an dem hängt, zu dem er gehört. */
    const haengen = (rs: Rechteck[]) => teile.every((t, i) => stossenAn(rs[t.an], rs[i + 1], Math.min(FORM_ANNAHMEN.beruehrung, rs[i + 1].tiefe)));
    /** Bei drei Teilen: der mit dem meisten Spiel einen Viertelmeter kürzer, an einem Ende, an dem nichts hängt. */
    const kuerzer = (rs: Rechteck[]): Rechteck[] | null => rs.map((x, j) => ({ j, spiel: x.laenge - mindest[j].l })).filter(x => x.spiel >= 0.25).sort((x, y) => y.spiel - x.spiel).flatMap(({ j }) => [1, -1].map(ende => rs.map((z, h) => (h === j ? kuerzen(z, ende, 0.25) : z)))).find(x => haengen(x)) ?? null;
    // Niedrigere Geschosse, bevor Fläche wegfällt: bis 2.93 m unter dem Schrägdach (Kopfhöhe über dem Podest an der Traufe), sonst bis 2.70 m.
    const ghVorher = gh, ghKleinst = Math.min(gh, wahl.schraegdach && dachErlaubt ? 2.93 : 2.7), kniestock = wahl.schraegdach && dachErlaubt ? HANG.ueberFassade - ueber : 0;
    try {
    if (drei && !haengen(k.rechtecke)) return nein('ein Teil hinge nicht mehr am Haus');
    let rs = k.rechtecke, b = stellen(rs);
    for (let i = 0; i < FORM_GRENZEN.kuerzen && b.erreicht > zulForm + 0.5; i++) {
      // Der Teil mit mehr Spiel gibt nach.
      if (drei) { const r = kuerzer(rs); if (!r) return nein('unter der Ziffer zu klein'); rs = r; b = stellen(rs); continue; }
      const spiel = rs.map((x, j) => x.laenge - mindest[j].l), j = spiel[0] >= spiel[1] ? 0 : 1;
      if (spiel[j] < 0.25) return nein('unter der Ziffer zu klein');
      rs = rs.map((x, h) => (h === j ? kuerzen(x, anker(rs, j), 0.25) : x)); b = stellen(rs);
    }
    if (b.erreicht > zulForm + 0.5) return nein('unter der Ziffer zu klein');
    // Am Hang zuerst so weit, dass Traufe und Keller halten, dann so weit, dass auch der Kniestock eines Dachgeschosses Platz hat, solange das höchstens
    // ein Zehntel kostet: darunter bleibt das Dach niedriger.
    const spielHoehe = n * (ghVorher - ghKleinst), zuHoch = (x: typeof b, knie: number) => Math.max(0, x.ueberHoehe + knie - spielHoehe - 0.005) + Math.max(0, x.kellerHoch - 0.02);
    let schritte = 0;
    const kuerzenBis = (knie: number, abErreicht: number): boolean => {
      while (zuHoch(b, knie) > 0) {
        if (schritte++ >= FORM_GRENZEN.kuerzen) return false;
        const wahlen = rs.flatMap((x, j) => [
          ...(x.laenge - 0.5 >= mindest[j].l ? (drei ? [1, -1] : [anker(rs, j)]).map(ende => kuerzen(x, ende, 0.5)) : []),
          // Weniger tief, von vorn oder von hinten.
          ...(x.tiefe - 0.5 >= mindest[j].t ? [0.25, -0.25].map(d => rechteckMit(x, x.laenge, x.tiefe - 0.5, [x.mitte[0] - Math.sin(x.richtung) * d, x.mitte[1] + Math.cos(x.richtung) * d])) : []),
        ].map(y => rs.map((z, h) => (h === j ? y : z)))).filter(x => gliederung(x).ok && (drei ? haengen(x) : !quer || haengtAn(x)));
        let best: { rs: Rechteck[]; b: typeof b; z: number } | null = null;
        for (const w of wahlen) { const x = stellen(w), z = zuHoch(x, knie); if (!best || z < best.z - 1e-6) best = { rs: w, b: x, z }; }
        if (!best || best.z >= zuHoch(b, knie) - 1e-6 || best.b.erreicht < abErreicht) return false;
        rs = best.rs; b = best.b;
      }
      return true;
    };
    if (!kuerzenBis(0, FIGUR_MINDEST * erreicht)) return nein(b.kellerHoch > 0.02 ? (b.bodenHoch > 0.02 ? `sein Erdgeschossboden läge talseitig mehr als ${de(bodenHoechstens, 1)} m über dem gewachsenen Boden` : 'sein Keller stünde am Hang talseitig zu weit aus dem Boden (§ 293 Abs. 1 PBG), auch gekürzt') : `stünde am Hang talseitig ${de(b.ueberHoehe - spielHoehe, 2)} m über der zulässigen Höhe, auch gekürzt`);
    if (kniestock > 0) { const vorher = { rs, b }; if (!kuerzenBis(kniestock, 0.9 * b.erreicht)) ({ rs, b } = vorher); }
    const fehlt = Math.min(spielHoehe, b.ueberHoehe + kniestock);
    if (fehlt > 0.005) { gh = ghVorher - fehlt / n - 0.001; b = stellen(rs); }
    if (b.ueberHoehe > 0.005 || b.kellerHoch > 0.02) return nein('stünde am Hang talseitig zu hoch, auch gekürzt und mit niedrigeren Geschossen');
    const hoch = Math.max(...b.teile.map(x => { const z = umfangPunkte(x.geschosse.find(g => g.art === 'voll')!.umriss).map(p => gelaendeHoehe(ort.gelaende, p) ?? gelaendeBei(lage, p)).filter((y): y is number => y != null); return x.hoehe + ueber + kniestock + (x.kote != null && z.length ? x.kote - Math.min(...z) : 0); }));
    if (recht.mehrlaenge.some(m => m.abHoehe != null && m.abHoehe > k.hoehe && hoch >= m.abHoehe - 0.05)) return nein(`stünde am Hang ${de(hoch, 1)} m hoch, und mit dieser Höhe verlangt die Bauordnung vor langen Fassaden mehr Abstand`);
    if (b.erreicht < FIGUR_MINDEST * erreicht) return nein(`brächte am Hang nur ${de(b.erreicht)} statt ${de(erreicht)} ${az ? 'm²' : 'm³'}`);
    for (const [i, t] of teile.entries()) if (t.rolle !== 'haus') { const traeger = b.teile[t.an]; traeger.erschliessung ??= { rolle: 'wirt' }; b.teile[i + 1].erschliessung = { rolle: t.rolle, wirt: traeger.mitte, ...(halb && t.rolle === 'gast' ? { halb: true as const } : {}) } as Baukoerper['erschliessung']; }
    if (halb) { const v = vornFuerHalb(rs, b.teile[0].vorn ?? hauptseiteFuer(rs[0].richtung)); if (!v) return nein('der Flügel liegt nicht vor dem Zwischenpodest des Haupthauses'); for (const g of b.teile) g.vorn = v.vorn; }
    // Zusammengebaut wohnt niemand über Eck an der Fuge.
    for (const g of b.teile) if (g.grundriss === 'ueberEck') g.grundriss = 'durchgesteckt';
    const mass = (x: Rechteck) => `${de(x.laenge, 1)} × ${de(x.tiefe, 1)} m`, gl = gliederung(rs, ort.laerm), stufe = Math.max(gl.strasse, gl.garten);
    const satz = drei ? `${fluegel ? `Haus von ${mass(rs[0])} mit einem Flügel von ${mass(rs[1])} um ein Treppenhaus` : teile[0].rolle === 'trakt' ? `Haus von ${mass(rs[0])} mit zwei Trakten von ${mass(rs[1])} und ${mass(rs[2])}, in denen Zimmer derselben Wohnungen liegen` : `zwei Teile von ${mass(rs[0])} und ${mass(rs[1])} aneinander, je mit eigenem Treppenhaus`}${teile[0].rolle === 'trakt' ? '' : `, dazu ein Trakt von ${mass(rs[2])} mit Zimmern einer Wohnung nebenan`}, um ${de(stufe, 1)} m gegliedert` : `${trakt ? `Haus von ${mass(rs[0])} mit einem Trakt von ${mass(rs[1])}${quer ? ' quer dazu' : ''}, in dem Zimmer derselben Wohnungen liegen` : fluegel ? `Haus von ${mass(rs[0])} mit einem Flügel von ${mass(rs[1])}, beide um ein Treppenhaus${halb ? ', der Flügel am Hang ein halbes Geschoss tiefer' : ''}` : `zwei Teile von ${mass(rs[0])} und ${mass(rs[1])} aneinander, je mit eigenem Treppenhaus`}, ${quer ? `${de(stufe, 1)} m vorgezogen` : `um ${de(stufe, 1)} m versetzt`}`;
    const us = rs.flatMap(x => x.ring.map(p => p[0] * Math.cos(rs[0].richtung) + p[1] * Math.sin(rs[0].richtung))), vs = rs.flatMap(x => x.ring.map(p => p[1] * Math.cos(rs[0].richtung) - p[0] * Math.sin(rs[0].richtung)));
    const innenF = b.summe(g => g.innen), anteilF = Math.round((b.erreicht / moeglich) * 100), wortF = az ? 'Ausnützung' : 'Baumasse', dachF = b.koerper.some(x => x.geschosse.some(g => g.art === 'attika')) ? ' und Attika' : '';
    return { art: k.art, name: FIGUR_NAME[k.art], rechtecke: rs, koerper: b.koerper, erreicht: b.erreicht,
      satz: `${satz}${andere.length ? `, statt des Hauses von ${mass(h0)}` : ''}; ${de(b.erreicht)} statt ${de(erreicht)} ${az ? 'm²' : 'm³'} (${FORM_ANNAHMEN.quelle})`,
      werte: {
        baufeld: andere.length ? vorbereitet.fuer() : vorbereitet.fuer({ richtung: rs[0].richtung, laenge: Math.max(...us) - Math.min(...us), tiefe: Math.max(...vs) - Math.min(...vs), hoehe, hauptseite: rechtSeite(rs[0].richtung) }),
        gf: b.summe(g => g.gf, 'voll') + b.summe(g => g.gf, 'attika'), innen: innenF, innenFrei: b.summe(g => g.innen - g.anrechenbar), hnf: innenF * a.hnfFaktor, volumen: b.volumen,
        grundflaeche: [...rs, ...andere].reduce((s, x) => s + x.laenge * x.tiefe, 0), begrenzt: grenzeVon(b.erreicht),
        satz: `${satz[0].toUpperCase()}${satz.slice(1)}, mit ${n} ${n === 1 ? 'Vollgeschoss' : 'Vollgeschossen'}${dachF}${andere.length ? `, dazu ${andere.length === 1 ? 'ein Haus' : `${andere.length} Häuser`} von ${andere.map(mass).join(' und ')}` : ''}: ${b.erreicht >= moeglich * 0.985 ? `die ${wortF} ist ausgeschöpft` : `${anteilF} % der ${wortF} sind genutzt`}.`,
        setzung: [...ort.saetze, `${FIGUR_NAME[k.art]}: ${satz}.`],
      }, ...(gh < ghVorher - 1e-6 ? { geschosshoehe: gh } : {}) };
    } finally { gh = ghVorher; }
  };
  // Andere Figuren im selben Baufeld (figuren.ts): nur für ein einzelnes Mehrfamilienhaus der realistischen Variante, mit
  // denselben Geschossen (die maximale vergleicht das Recht, nicht die Form).
  const figuren: NonNullable<Variante['figuren']> = [];
  let figurenNicht: Variante['figurenNicht'];
  if (wahl.figuren && !jeBaute && haeuser.length === 1 && art === 'realistisch') {
    const h0 = haeuser[0], hs0 = rechtSeite(h0.richtung);
    const such = figurenSuchen({
      richtung: h0.richtung, zulaessig, tMax, lMax, mindestLaenge: a.mindestLaenge, basis: h0, bedarf: r.bedarf,
      feldFuer: (laenge, tiefe) => vorbereitet.fuer({ richtung: h0.richtung, laenge, tiefe, hoehe, hauptseite: hs0 }).flaeche,
    });
    figurenNicht = such.nicht;
    for (const f of such.figuren) {
      // Attika und Untergeschoss zählen über dem Freibetrag: was dann über der Ziffer liegt, wird gekürzt (das letzte Haus).
      let rs = f.rechtecke, b = bauen(mitUnten, mitAttika, rs, rs.length > 1), runden = 0;
      while (b.erreicht > zulaessig + 0.5 && runden++ < 80) {
        rs = rs.map((x, i) => (f.art === 'doppel' || i === rs.length - 1 ? kuerzen(x, f.art === 'doppel' ? (i === 0 ? -1 : 1) : figurAnker(rs, i), 0.25) : x));
        b = bauen(mitUnten, mitAttika, rs, rs.length > 1);
      }
      if (b.ueberHoehe > Math.max(0.005, bau.ueberHoehe)) { figurenNicht.push({ art: f.art, grund: `stünde talseitig ${de(b.ueberHoehe, 2)} m über der zulässigen Höhe` }); continue; }
      if (b.kellerHoch > Math.max(0.02, bau.kellerHoch)) { figurenNicht.push({ art: f.art, grund: b.bodenHoch > 0.02 ? `sein Erdgeschossboden läge talseitig ${de(b.bodenHoch + bodenHoechstens, 2)} m über dem gewachsenen Boden, zulässig ${de(bodenHoechstens, 1)} m (${recht.bodenHoechstens!.herkunft.quelle})` : `sein Keller stünde talseitig ${de(b.kellerHoch, 2)} m zu hoch über dem Boden (§ 293 Abs. 1 PBG)` }); continue; }
      if (b.erreicht > zulaessig + 0.5) { figurenNicht.push({ art: f.art, grund: 'unter der Ziffer zu klein' }); continue; }
      // Eine Figur, die deutlich weniger bringt als das Haus der Studie, ist keine Variante, nur ein Satz (Annahme: 15 %).
      if (b.erreicht < erreicht * FIGUR_MINDEST) { figurenNicht.push({ art: f.art, grund: `brächte im Baufeld nur ${de(b.erreicht)} statt ${de(erreicht)} ${az ? 'm²' : 'm³'}` }); continue; }
      // Zusammengebaute Häuser wohnen nicht über Eck an der Brandmauer: durchgesteckt.
      for (const k of b.koerper) if (rs.length > 1 && k.grundriss === 'ueberEck') k.grundriss = 'durchgesteckt';
      const m = rs.map(x => `${de(x.laenge, 1)} × ${de(x.tiefe, 1)} m`).join(' und ');
      const satz = f.art === 'zeile' ? `ein langes Haus von ${m}`
        : f.art === 'doppel' ? `zwei Häuser von je ${de(rs[0].laenge, 1)} × ${de(rs[0].tiefe, 1)} m an einer Brandmauer, je mit eigenem Treppenhaus`
        : `Haupthaus und Flügel von ${m}, an der Fuge zusammengebaut`;
      const L = rs[0].laenge + (f.art === 'doppel' ? rs[1].laenge : 0), Q = f.art === 'winkel' ? rs[0].tiefe + rs[1].laenge : rs[0].tiefe;
      const innenF = b.summe(g => g.innen), dachF = b.koerper.some(k => k.geschosse.some(g => g.art === 'attika')) ? ' und Attika' : '', anteilF = Math.round((b.erreicht / moeglich) * 100), wortF = az ? 'Ausnützung' : 'Baumasse';
      const werte: NonNullable<Variante['figuren']>[number]['werte'] = {
        baufeld: vorbereitet.fuer({ richtung: h0.richtung, laenge: L, tiefe: Q, hoehe, hauptseite: hs0 }),
        gf: b.summe(g => g.gf, 'voll') + b.summe(g => g.gf, 'attika'), innen: innenF, innenFrei: b.summe(g => g.innen - g.anrechenbar), hnf: innenF * a.hnfFaktor, volumen: b.volumen,
        grundflaeche: rs.reduce((s, x) => s + x.laenge * x.tiefe, 0), begrenzt: grenzeVon(b.erreicht),
        satz: `${satz[0].toUpperCase()}${satz.slice(1)} mit ${n} ${n === 1 ? 'Vollgeschoss' : 'Vollgeschossen'}${dachF}: ${b.erreicht >= moeglich * 0.985 ? `die ${wortF} ist ausgeschöpft` : `${anteilF} % der ${wortF} sind genutzt`}.`,
        setzung: [...ort.saetze, `${FIGUR_NAME[f.art]}: ${satz}.`],
      };
      figuren.push({ werte, art: f.art, name: FIGUR_NAME[f.art], satz: `${satz}; ${de(b.erreicht)} statt ${de(erreicht)} ${az ? 'm²' : 'm³'} (${FIGUR_ANNAHMEN.quelle})`, koerper: b.koerper, erreicht: b.erreicht });
    }
  }
  // Häuser mit einer Form (formen.ts): zwei versetzte Teile oder ein Flügel um ein Treppenhaus. Erst im eigenen Programmteil, nach dem
  // Vergleich der Varianten: kein Haus von heute wartet darauf. Welche gewinnt, entscheidet der Plan (projekt/formen-wahl.ts).
  /** So viel tiefer liegt das Gelände im Mittel unter dem Flügel als unter dem Haupthaus, Meter: ab einem Viertelgeschoss lohnt das halbe Geschoss. */
  const fallVon = (rs: Rechteck[]): number => { const m = rs.map(r => { const z = [r.mitte, ...r.ring].map(p => gelaendeHoehe(ort.gelaende, p) ?? gelaendeBei(lage, p)).filter((x): x is number => x != null); return z.length ? z.reduce((a, x) => a + x, 0) / z.length : 0; }); return rs.length === 2 ? m[0] - m[1] : 0; };
  const formen: NonNullable<Variante['formen']> = [], formenNicht: NonNullable<Variante['formenNicht']> = [];
  if (wahl.formen && !jeBaute && art === 'realistisch') {
    // Gemessen wird ab dem tiefsten Gelände am Haus bis zur Traufe mit Kniestock: über 12 m wächst damit der Abstand (§ 270 Abs. 2 PBG), und in
    // Bülach gilt der Mehrlängenzuschlag erst ab 10.5 m (Ziff. 11.1). Genommen ist, was das heutige Haus hier hat, bei einer längeren Form das Gefälle auf 20 m.
    const sockelHoehe = Math.max(0, ...koerper.map(k => { const z = k.geschosse.find(g => g.art === 'voll')!.umriss.map(p => gelaendeHoehe(ort.gelaende, p) ?? gelaendeBei(lage, p)).filter((y): y is number => y != null); return k.kote != null && z.length ? k.kote - Math.min(...z) : 0; }));
    const erwartet = Math.max(hoehe, Math.min(recht.hoehe?.wert ?? Infinity, n * gh + (wahl.schraegdach && dachErlaubt ? HANG.ueberFassade : ueber) + Math.max(sockelHoehe, neigung * 20) + 0.1));
    // Steht die Form am Ende höher, als das Feld annahm, gälte ein Zuschlag, den es nicht kennt: dann steht sie aus der Suche mit der vollen Höhe da.
    const schwelle = Math.max(-Infinity, ...recht.mehrlaenge.map(m => m.abHoehe ?? -Infinity).filter(h => h > erwartet && h <= (recht.hoehe?.wert ?? -Infinity) + 1e-9)), hoehen = Number.isFinite(schwelle) ? [erwartet, recht.hoehe!.wert] : [erwartet];
    const wand = wandDicke(WANDAUFBAUTEN.putz);
    const kernBreiten = n === 1 ? [KERN_BREITE_OHNE_LIFT] : n === 2 ? [KERN_BREITE_OHNE_LIFT, KERN_BREITE] : [KERN_BREITE];
    const mindest = 0.9 * Math.min(erreicht, zulaessig);
    const nachbargrenze = vorbereitet.fuer().grenze.filter(g => g.art === 'nachbar').map(g => ({ a: g.a, b: g.b, streifen: !!streifen && vorbereitet.hinterFlucht([(g.a[0] + g.b[0]) / 2, (g.a[1] + g.b[1]) / 2]) <= streifen.tiefe }));
    let felder = 0, zellen = 0;
    // Von mehreren Häusern wird je eines der zwei grössten ersetzt; die übrigen bleiben stehen und nehmen dem Feld ihren Abstand.
    const ersetzt = [...haeuser].sort((x, y) => y.laenge * y.tiefe - x.laenge * x.tiefe).slice(0, 2);
    const jeHaus = ersetzt.map(h0 => {
      const andere = haeuser.filter(x => x !== h0), rest = zulaessig - andere.reduce((t, x) => t + r.bedarf(x.laenge, x.tiefe), 0);
      const auftraege = [h0.richtung, h0.richtung + Math.PI / 2].flatMap(richtung => hoehen.map((hoeheForm): FormSuche => {
        const hs = rechtSeite(richtung), merken = new Map<Flaeche, Map<string, Flaeche>>();
        return { richtung, zulaessig: rest - (az ? 0 : 0.01 * zulaessig), tMax: a.tiefeRealistisch, lMax: recht.gebaeudelaenge?.wert ?? 60, mindestLaenge: a.mindestLaenge, basis: h0, bedarf: r.bedarf, kernBreiten, hoehe: hoeheForm, wand, laengsSued: recht.hauptseiteRegel?.art === 'laengsSued', mindest: mindest - (zulaessig - rest), strasse: ort.laerm, vorFassade: nachbargrenze.map(g => ({ a: g.a, b: g.b, abstand: (seite, laenge, tiefe) => grenzabstand(recht, seite < 2 ? laenge : tiefe, { hoehe: hoeheForm, gross: Math.cos(hs - richtung - [Math.PI / 2, -Math.PI / 2, 0, Math.PI][seite]) > 0.99, grund: g.streifen ? streifen!.abstand : undefined }) })),
          feldFuer: (laenge, tiefe) => {
            const f = vorbereitet.fuer({ richtung, laenge, tiefe, hoehe: hoeheForm, hauptseite: hs }).flaeche;
            if (!andere.length || !f.length) return f;
            const sperren = andere.map(g => sperrenUm(g, { richtung, laenge, tiefe, hs, hoehe: hoeheForm })), name = sperren.map(x => x.map(y => y.abstand).join()).join('|'), da = merken.get(f) ?? new Map<string, Flaeche>();
            merken.set(f, da);
            let g = da.get(name);
            if (!g) { g = andere.reduce((frei, h, i) => mitAbstand(ohne(frei, [[h.ring]]), sperren[i]), f); da.set(name, g); }
            return g;
          } };
      }));
      const funde = formenSuchen(auftraege, { felder: FORM_GRENZEN.felder - felder, zellen: FORM_GRENZEN.zellen - zellen });
      felder += funde.felder; zellen += funde.zellen;
      const winkel = winkelSuchen(auftraege.filter(x => x.hoehe === hoehen[hoehen.length - 1]));
      // Ein dritter Teil nur, wo zwei die Ziffer nicht ausschöpfen: sonst brächte er keine Fläche, nur mehr Mauern.
      const zwei = [...funde.kandidaten, ...winkel.kandidaten], bisher = Math.max(0, ...zwei.map(x => x.wert)), dritte = bisher >= 0.95 * (rest - 0.01) ? [] : auftraege.flatMap(o => dritterTeil(o, zwei.filter(x => x.hoehe === o.hoehe && x.rechtecke[0].richtung === o.richtung), 1.02 * bisher).kandidaten).sort((x, y) => y.wert - x.wert);
      return { h0, andere, auftraege, kandidaten: [...zwei, ...dritte] };
    });
    for (const { h0, andere, kandidaten, auftraege } of jeHaus) {
      // Am Hang dazu die Flügel, die ein halbes Geschoss tiefer stehen können, zuerst, wo der Hang es am besten hergibt; die Hälfte so, dass die Wohnseite
      // bleibt, wie der Ort sie will. An welcher Seite der Flügel vorsteht, entscheidet hier, ob er das Zwischenpodest berührt: darum eine eigene Auswahl.
      const halbe = kandidaten.filter(k => k.art === 'fluegel' && k.kern === KERN_BREITE_OHNE_LIFT).map(k => ({ k, fall: Math.round(Math.min(fallVon(k.rechtecke), gh / 2) * 5), v: vornFuerHalb(k.rechtecke, grundrissAmOrt(hauptseiteFuer(k.rechtecke[0].richtung), ort, null).vorn) })).filter(x => x.v && x.fall >= Math.round(gh * 1.25)).sort((x, y) => y.fall - x.fall || y.k.wert - x.k.wert);
      const je = (gewendet: boolean) => formenMischen(halbe.filter(x => x.v!.gewendet === gewendet).map(x => x.k), FORM_GRENZEN.halbe), [bleibt, wendet] = [je(false), je(true)], halbeWahl = [...bleibt.slice(0, Math.max(FORM_GRENZEN.halbe / 2, FORM_GRENZEN.halbe - wendet.length)), ...wendet].slice(0, FORM_GRENZEN.halbe);
      const von = (art: (a: FormKandidat['art']) => boolean, n: number) => formenMischen(kandidaten.filter(k => art(k.art)), Math.ceil(n / jeHaus.length));
      const mitHalben = [...halbeWahl.map(k => ({ k, halb: true })), ...[von(a => !mitTrakt(a), FORM_GRENZEN.kandidaten), von(a => a === 'trakt', FORM_GRENZEN_TRAKT.kandidaten), von(a => a === 'winkelhaus', FORM_GRENZEN_TRAKT.winkel), von(a => a === 'dreiteilig', FORM_GRENZEN_TRAKT.dritte)].flat().map(k => ({ k, halb: false }))];
      for (const { k, halb } of mitHalben) {
        const f = formSetzen(k, h0, andere, halb);
        if ('grund' in f) { if (!halb && !formenNicht.some(x => x.art === k.art && x.grund === f.grund)) formenNicht.push(f); continue; }
        const c = Math.cos(k.rechtecke[0].richtung), s = Math.sin(k.rechtecke[0].richtung), spanne = (rs: Rechteck[], x: number, y: number) => { const w = rs.flatMap(q => q.ring.map(p => p[0] * x + p[1] * y)); return Math.max(...w) - Math.min(...w); };
        const auftrag = auftraege.find(o => o.richtung === k.rechtecke[0].richtung && o.hoehe === k.hoehe)!;
        const mitMassen = (rs: Rechteck[]): FormFigur | null => {
          if (!gliederung(rs).ok) return null;
          const feld = auftrag.feldFuer(spanne(rs, c, s), spanne(rs, -s, c));
          if (rs.some(x => flaecheMass(ohne([[x.ring]], feld)) > UEBERSTAND)) return null;
          const g = formSetzen({ ...k, rechtecke: rs, gliederung: gliederung(rs, ort.laerm) }, h0, andere, halb);
          if ('grund' in g) return null;
          FORM_MASSE.set(g, mitMassen);
          return g;
        };
        FORM_MASSE.set(f, mitMassen);
        formen.push(f);
      }
    }
    // Der dritte Teil wird nur versucht, wo zwei nicht genügen: fehlt er, ist das kein Befund.
    for (const x of FORM_ARTEN) if (x !== 'dreiteilig' && !formen.some(f => f.art === x) && !formenNicht.some(f => f.art === x)) formenNicht.push({ art: x, grund: `im Baufeld haben keine zwei Teile Platz, die sichtbar versetzt sind und zusammen ${de(mindest)} ${az ? 'm²' : 'm³'} erreichen` });
  }
  const begrenzt = grenzeVon(erreicht);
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
  const anteil = Math.round((erreicht / moeglich) * 100);
  const dichte = grundfl ? 'Flächennutzungsziffer' : az ? 'Ausnützung' : 'Baumasse';
  // Was begrenzt, wird gesagt, wie es ist: die Studie setzt wenige Rechtecke und findet nicht jede Lösung, die ein
  // Entwurf fände. («Mehr hat keinen Platz» stand auch da, wo nur die Höchstzahl der Häuser begrenzte.)
  const grenze = ['', 'zwei', 'drei', 'vier', 'fünf'][a.haeuser - 1] ?? String(a.haeuser);
  // Womit gerechnet ist, steht im Satz: «100 % der Ausnützung» gegen die Ziffer mit Bonus war eine andere Zahl als ohne.
  const womit = grundfl ? '' : ` (${de(erreicht)} von ${de(moeglich)} ${az ? 'm²' : 'm³'}, ${familie && bonus.wert ? `mit ${de(bonus.wert * 100)} % Familienbonus` : bonus.wert ? `mit ${de(bonus.wert * 100)} % Zuschlag für die Arealüberbauung` : recht.familieRegel ? 'ohne Familienbonus' : schraegPlus ? 'mit dem Zuschlag für das Schrägdach' : 'Grundziffer'})`;
  const woran = kellerText ? `grösser ${kellerWarum}` : hoeheText ? 'mit allen Vollgeschossen stünde es talseitig über der zulässigen Höhe' : wahl.woran;
  const satz = begrenzt === 'wohnanteil' ? `${was}: mehr Wohnfläche lässt der Wohnanteil nicht zu, ${anteil} % der ${dichte} sind genutzt${womit}. Der Rest der Ziffer wäre Gewerbe oder Büro, und das zeichnet die Studie nicht.`
    : begrenzt === 'ziffer' ? `${was}: die ${dichte} ist ausgeschöpft${womit}.`
    : wahl.zifferHoechstens != null && erreicht >= zulaessig * 0.97 ? `${was}: ${anteil} % der ${dichte} sind genutzt${womit}.`
    : woran ? `${was}: ${woran}, ${anteil} % der ${dichte} sind genutzt${womit}.`
    : `${was}: mehr bringt die Studie mit ${!jeBaute && haeuser.length >= a.haeuser && grenze ? `höchstens ${grenze} ` : ''}rechteckigen Häusern zwischen den Abständen nicht unter, ${anteil} % der ${dichte} sind genutzt${womit}.`;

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
  if (hoeheText) annahmen.unshift(hoeheText);
  if (kellerText) annahmen.unshift(kellerText);
  if (n < nNachHoehe) annahmen.unshift({ titel: 'Vollgeschosse', wert: `${n} statt ${nNachHoehe}: mit mehr Geschossen braucht schon das kleinste Haus mehr, als die Ziffer zulässt`, herkunft: { art: 'berechnet', quelle: 'berechnet aus Ziffer und Grundstücksfläche' } });
  else if (!recht.vollgeschosse) annahmen.unshift({ titel: 'Vollgeschosse', wert: `${n}, so viele passen in ${de(recht.hoehe!.wert, 1)} m ${recht.hoehe!.name}`, herkunft: { art: 'annahme', quelle: 'Annahme: die Bauordnung legt keine Zahl fest' } });
  if (recht.grundabstandGross) annahmen.push({ titel: 'Hauptwohnseite', wert: recht.hauptseiteRegel ? `die Fassade nach ${himmelsrichtung(rechtSeite(haeuser[0].richtung))} (${de(azimut(rechtSeite(haeuser[0].richtung)))}°): vor ihr der grosse Grundabstand` : freieSeite && hauptAn != null ? `die Fassade nach ${himmelsrichtung(hauptAn)}: vor ihr hat der grosse Grundabstand Platz` : 'die Längsseite, die mehr nach Süden schaut', herkunft: { art: recht.hauptseiteRegel ? 'amtlich' : 'annahme', quelle: recht.hauptseiteRegel ? `Bauordnung: «${recht.hauptseite}» (${recht.grundabstandGross.herkunft.quelle})` : `Annahme; die Bauordnung: «${recht.hauptseite ?? 'vor der Hauptwohnseite'}»` } });
  if (schraegPlus) annahmen.push({ titel: 'Baumassenziffer unter dem Schrägdach', wert: `${de(ziffer.wert + schraegPlus.plus, 2)} statt ${de(ziffer.wert, 2)} m³/m²`, herkunft: schraegPlus.herkunft });
  if (bonus.text) annahmen.push({ titel: `Bonus auf die ${dichte}`, wert: bonus.text, herkunft: recht.bonus!.herkunft });
  if (ohneUg) annahmen.push({ titel: 'Ausnützungsziffer', wert: `${de(ohneUg.wert * 100)} % statt ${de(ziffer.wert * 100)} %: ohne anrechenbares Untergeschoss`, herkunft: ohneUg.herkunft });

  const pruefen: string[] = [];
  if (wohnUgZone && !mitUnten) pruefen.push('Die Zone lässt ein Untergeschoss zu. Gerechnet ist darin kein Wohnraum: das Gelände belichtet es nicht nachweisbar (talseitig läge es nicht frei). Das Untergeschoss ist Keller und zählt nicht an die Ausnützung.');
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
  if (sockel.length) pruefen.push(`Am Hang: unter ${sockel.length === koerper.length ? (koerper.length === 1 ? 'dem Haus' : 'jedem Haus') : `${sockel.length} der Häuser`} fällt das Gelände um ${de(Math.max(...sockel.map(k => k.sockel!.unterschied)), 1)} m nach ${himmelsrichtung(sockel[0].sockel!.fall)}: talseitig liegt ein Geschoss frei, ${mitUnten ? 'darum ist das Untergeschoss ein Sockel mit Gartenwohnungen' : 'ein Sockel mit Gartenwohnungen ist möglich (in dieser Variante ohne Untergeschoss gerechnet)'}. ${recht.fassung === 'alt' ? 'Als Untergeschoss zählt es nur, wenn es mehrheitlich im gewachsenen Boden liegt (§ 275 PBG, Fassung bis 2017).' : 'Als Untergeschoss zählt es nur, wenn es im Mittel höchstens 2.5 m über das massgebende Terrain ragt (§ 275 Abs. 3 PBG).'} Die Zufahrt der Tiefgarage gehört dann auf die Seite, auf der das Gelände die Rampe kurz macht.`);
  if (hang != null && hang >= 2) pruefen.push(`Das Gelände fällt über das Grundstück um ${de(hang, 1)} m: die Höhe der Fassade wird talseitig gemessen, die Studie rechnet mit ebenem Boden.`);
  if (recht.freiflaeche) pruefen.push(`${recht.freiflaeche.name} mindestens ${de(recht.freiflaeche.wert * 100)} %: überbaut sind ${de((grundflaeche / F) * 100)} % des Grundstücks; Zufahrten und Plätze sind nicht gezeichnet.`);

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
    const rs = rechtSeite(h.richtung), abweichend = winkelZwischen(rs, ws.vorn) > 0.1;
    if (abweichend) setzung.push(`${name}: Hauptwohnseite für den grossen Grundabstand nach ${himmelsrichtung(rs)} (${recht.hauptseite}); das Wohnen schaut nach ${himmelsrichtung(gr.vorn)}. Welche Seite gilt, mit dem Bauamt klären.`);
    setzung.push(`${name}: ${abweichend ? 'Wohnseite' : 'Hauptwohnseite für den Grundabstand'} nach ${himmelsrichtung(ws.vorn)}${abweichend ? '' : hauptseiteKlammer(ws.vorn, gr)}; dort am 20. März ${de(w.sonne * 100)} % der Sonnenstunden${ort.nachbarhaeuser.length ? ` (ohne die Nachbarhäuser ${de(w.ohne * 100)} %)` : ''}.`);
    if (w.sonneBest > w.sonne + 0.05) setzung.push(`${name}: eine Lage mit ${de(w.sonneBest * 100)} statt ${de(w.sonne * 100)} % der Sonnenstunden auf der Wohnseite brächte ${de(w.verlust)} ${az ? 'm²' : 'm³'} weniger; gewählt ist die Ausnützung.`);
  });
  if (gestaffelt) setzung.push(`Zwei gestaffelte Häuser statt eines langen: unter dem langen fiele das Gelände um ${de(gestaffelt, 1)} m.`);
  // Mit niedrigeren Geschossen gesetzt: die Annahme nennt die Höhe dieses Hauses.
  for (const f of formen) if (f.geschosshoehe != null) f.werte.annahmen = annahmen.map(x => (x.titel === 'Geschosshöhe' ? { ...x, wert: `${de(f.geschosshoehe!, 2)} m von Boden zu Boden` } : x));
  const aus: Variante = {
    art, titel: VARIANTE_TITEL[art], satz, ort, setzung,
    parzellen: parzellen.map(p => p.nummer), grundstueckM2: F, baufeld: feld, koerper, vollgeschosse: n,
    ziffer: { art: ziffer.art, flaeche: Fz, zulaessig: moeglich, erreicht, bonus: plus?.wert ?? bonus.wert, bonusText: plus?.text ?? bonus.text, ...(grundfl ? { grundflaeche: true } : {}) },
    begrenzt, gf, innen, innenFrei, hnf: innen * a.hnfFaktor, volumen, grundflaeche, annahmen, pruefen,
    ...(figuren.length ? { figuren } : {}), ...(figurenNicht ? { figurenNicht } : {}),
    ...(wahl.formen ? { formen, formenNicht } : {}),
  };
  UEBER.set(aus, bau.ueberHoehe); KELLER.set(aus, bau.kellerHoch);
  return aus;
}

/** Ein Rechteck um `um` Meter kürzer (negativ: länger); `anker` +1: der Anfang bleibt stehen, −1: das Ende, 0: die Mitte. */
export function kuerzen(r: Rechteck, anker: number, um: number): Rechteck {
  const L = r.laenge - um, d = (-anker * um) / 2;
  return rechteckMit(r, L, r.tiefe, [r.mitte[0] + Math.cos(r.richtung) * d, r.mitte[1] + Math.sin(r.richtung) * d]);
}

/**
 * Welches Ende eines Flügels an der Fuge steht (es bleibt beim Kürzen stehen): +1 der Anfang, −1 das Ende. Das Haupthaus
 * (das erste Rechteck) wird in der Mitte gekürzt.
 */
function figurAnker(rs: Rechteck[], i: number): number {
  if (i === 0 || rs.length < 2) return 0;
  const r = rs[i], a = rs[0];
  const d = (a.mitte[0] - r.mitte[0]) * Math.cos(r.richtung) + (a.mitte[1] - r.mitte[1]) * Math.sin(r.richtung);
  return d < 0 ? 1 : -1;
}
/**
 * Wohin die Wohnseite beider Teile schauen muss, damit der halbgeschossige Flügel das Zwischenpodest des Haupthauses berührt: es liegt an dessen Rückseite,
 * 1.30 m tief, und die Wohnungstür braucht 1.10 m davon (projekt/gast.ts). `wunsch`: wie die Teile sonst stünden; null, wenn es so und gewendet nicht geht.
 */
function vornFuerHalb(rs: Rechteck[], wunsch: number): { vorn: number; gewendet: boolean } | null {
  for (const vorn of [wunsch, wunsch + Math.PI]) {
    const c = Math.cos(vorn), s = Math.sin(vorn), y = rs.map(r => r.ring.map(p => p[0] * c + p[1] * s)), w = wandDicke(WANDAUFBAUTEN.putz), [a, b] = [Math.min(...y[0]) + w, Math.min(...y[0]) + w + 1.3];
    if (Math.min(b, Math.max(...y[1]) - w) - Math.max(a, Math.min(...y[1]) + w) >= 1.1) return { vorn, gewendet: vorn !== wunsch };
  }
  return null;
}
