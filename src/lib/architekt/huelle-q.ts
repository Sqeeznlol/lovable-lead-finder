/**
 * Was die Hülle einer Quartiererhaltungszone der Stadt Zürich hergibt (QI, QII, QIII): die Zone nennt keine Ziffer,
 * also zählt jeder Quadratmeter, den Geschosse, Höhen, Abstände und Dachprofil zulassen.
 *
 * Bis zum 24. Dezember setzte die Studie hier dasselbe Haus wie überall: ein Rechteck mit gleichem Umriss in jedem
 * Geschoss. Julian zur Parzelle Q22 (QI/5b, 5 Vollgeschosse und 2 Dachgeschosse zulässig): gezeichnet waren 4
 * Vollgeschosse und ein Attika. Der Grund war das Rechteck, nicht das Recht: über 12 m wächst der Abstand an einer Ecke
 * der rückwärtigen Grenze (§ 270 Abs. 2 PBG), und statt dort eine Ecke wegzunehmen, wurde das ganze Haus kürzer.
 *
 * Seither folgt jedes Geschoss dem Baufeld, das für seine eigene Höhe gilt. Ein Gebäudeteil, der nur bis zum 3.
 * Geschoss reicht, hält den Abstand für seine Höhe, der höhere den für seine (§ 260 Abs. 2 PBG: «bei seitlich
 * gegliederten Gebäuden für jeden Teil getrennt zu messen»). Kein Geschoss ist grösser als das darunter.
 *
 * Wortlaut (nachgelesen am 24. Dezember 2026, ÖREB-Dokument 6 und PBG in der Fassung bis 28. Februar 2017, die nach
 * Abs. 2 der Übergangsbestimmung vom 14. September 2015 für §§ 49 a, 260, 270, 275, 276, 278 bis 281, 292 und 304 gilt,
 * bis die Stadt ihre Bauordnung anpasst):
 *
 *   Dach     § 49 a Abs. 2: «zwei Dachgeschosse unter Schrägdächern oder ein Dachgeschoss über Flachdächern».
 *            Attika nach Art. 7a Abs. 1 BZO: Profil unter 45°, angelegt «maximal 1 m über der Schnittlinie zwischen der
 *            Aussenkante der Fassade und der Oberkante des fertigen Fussbodens des Attikageschosses», unter Einhaltung
 *            der Gebäudehöhe: ein Attika von 3 m springt 2 m zurück, nicht 3 m.
 *            Schrägdach nach § 281 Abs. 1 und § 275 Abs. 2: Ebenen unter 45° ab der Schnittlinie von Fassade und Dach,
 *            oben in der Firsthöhe der Zone (5 m) begrenzt; Kniestock höchstens 0.9 m, gemessen 0.4 m hinter der Fassade.
 *   Höhe     § 278 Abs. 1: die Gebäudehöhe der Zone oder die aus dem Abstand der Verkehrsbaulinien, «entscheidend ist
 *            das geringere Mass»; § 279 Abs. 2: der um einen Neuntel vergrösserte Abstand. Die Bauordnung schliesst es
 *            für diese Zonen nicht aus (ganzer Text durchsucht).
 *            «Die Gebäudehöhe aufgrund der Baulinien gilt bis auf eine Tiefe von 15 m» (§ 278 Abs. 2).
 *   Licht    § 302 Abs. 2: Fenster über dem Erdreich, mindestens ein Zehntel der Bodenfläche. Für ein Untergeschoss ist das
 *            nirgends nachgewiesen: es zählt darum nicht mit, die Studie nennt es als möglichen Zusatz.
 *   Reserven Was nur mit einer Antwort des Bauamts gilt, zählt nicht mit und steht mit Zahl und Artikel da (`reserven`).
 *   Nachbarn Steht das Haus nebenan nicht auf der Grenze, aber näher als 7 m, wird nicht an sie gebaut (§ 287 lit. a PBG):
 *            3.5 m zur Grenze, 7 m zum Haus (§§ 271 und 274). Je Zone, wo der Grenzbau sonst frei ist: `grenzbauFrei`.
 *   Hofseite «Maximal» rechnet in QI, Gebiet b, c und d ohne § 270 PBG: Art. 24g Abs. 5 nennt die kantonalen Abstände nur in
 *            lit. a, und das Verwaltungsgericht las darin «einen bewussten Ausschluss» (VB.2003.00340, E. 4.2.1, zur früheren
 *            Bauordnung). Der Satz «Gegenüber Hofgebäuden ist ein Gebäudeabstand von mindestens 7 m einzuhalten» ist
 *            seither gestrichen, um die Bautiefe nicht einzuschränken (Erläuterungsbericht zur Teilrevision, S. 79).
 *            «Realistisch» hält § 270 und § 274 weiter ein und nennt den Unterschied als Zahl.
 *   Front    Randgebäude stehen «entlang von Strassen und Plätzen» (Art. 24g und 24o Abs. 1): ohne eigene Strassenfront keines. Der
 *            Verzicht auf den kantonalen Abstand in «Maximal» gilt nur bis zur Parallele, also nie im Innenhof. Im Gebiet d
 *            «darf der Hofbereich nicht weiter überbaut werden» (Art. 24h Abs. 4), QII kennt keine Hofgebäude (Art. 24l Abs. 3).
 *   Zustimmung Die Variante «Mit Zustimmung» ist «Realistisch» mit dem Grenz- oder Näherbau, den die Nachbarn erlauben können:
 *            QI und QII bis an die Grenze (Art. 24g Abs. 3, Art. 7 Abs. 2 und 24l Abs. 2 BZO, § 270 Abs. 3 PBG), QIII bis 5 m
 *            an ihr Haus (Art. 24o Abs. 3). Wessen Zustimmung nötig ist, wird am fertigen Haus gemessen. Immer unter
 *            Vorbehalt, nie Empfehlung.
 *   Hof      Hofgebäude nach Art. 24h (QI) und 24p (QIII): nur in der Variante «Maximal».
 */
import { hoeheIm } from './gelaende-raster';
import { bodenQ, dichterRing, eckHoehen, HANG_Q, imErdreich, unterBoden } from './hang-q';
import { aufUntere, baubareFormen, KANTE_AB, KANTEN_MAX, KANTEN_REICH, dachEinzug, dachTeile, lukarnenSetzen } from './form-q';
import { FRONT_AB, GEBAEUDEABSTAND, MINDESTABSTAND, baufeldVorbereiten, grundstueckParzellen, type Vorbereitet, type WennBauamt } from '@/lib/architekt/baufeld';
import {
  abstandPunktStrecke, abstandStrecken, enthaelt, flaecheMass, gemeinsam, groesstesRechteck, groesstesStueck, hauptrichtungen, kanten, mitAbstand, nachInnen, ohne, rechteckMit,
  type Flaeche, type Punkt, type Rechteck, type Ring, type Vieleck,
} from '@/lib/architekt/geometrie';
import { ringDuenner } from '@/lib/architekt/lage';
import { gelaendeBei, hauptseiteFuer, VARIANTE_TITEL, type VolumenAnnahmen, type VolumenWahl } from '@/lib/architekt/volumen';
import { grundrissAmOrt, ortsanalyse } from '@/lib/architekt/projekt/ort';
import type { Annahme, Baukoerper, Baurecht, Geschoss, Grenzstueck, Herkunft, Klaerung, Lage, OhneHaus, Reserve, SchraegDach, Variante, Zustimmung } from '@/lib/architekt/typen';

const de = (n: number, s = 0) => n.toLocaleString('de-CH', { maximumFractionDigits: s });
const amtlich = (quelle: string): Herkunft => ({ art: 'amtlich', quelle });
const annahme = (quelle: string): Herkunft => ({ art: 'annahme', quelle });
const PBG_ALT = 'PBG in der Fassung bis 28. Februar 2017';

/** Masse des Schrägdachs. Recht: Kniestock und 45°; Annahmen: Stärke des Dachs, Höhe eines Dachgeschosses, gezählte Höhe. */
export const SCHRAEG = {
  /** Kniestock höchstens 0.9 m, gemessen 0.4 m hinter der Fassade (§ 275 Abs. 2 PBG): unter 45° schneidet das Dach die Fassade 0.5 m über dem Boden. */
  kniestock: 0.5,
  /** Stärke des Dachs, Meter, wie die Aussenwand (Annahme); lotrecht unter 45° das 1.41-fache. */
  dach: 0.4,
  /** Dachgeschoss von Boden zu Boden: 2.40 m Raum (§ 304 Abs. 1 PBG) und 0.30 m Decke. */
  geschoss: 2.7,
  /** Gezählt wird die Fläche unter dem Schrägdach ab dieser lichten Höhe, Meter. */
  gezaehltAb: 1.5,
  /** Lichte Mindesthöhe, in Dachräumen über der halben Bodenfläche (§ 304 Abs. 1 und 3 PBG). */
  licht: 2.4,
  /** Schmaler wird das zweite Dachgeschoss nicht geplant, Meter (Annahme). */
  mindestBreite: 3,
} as const;
/** Erdgeschoss höher als die übrigen, wo der Wohnanteil unter 90 % liegt (Art. 24cbis Abs. 5 sagt «deutlich», kein Mass): Annahme. */
export const EG_HOEHER = 0.6;
/**
 * Geschosshöhen, die gerechnet werden (Modell des Kantons: Wohnen 2.70 bis 3.30 m): realistisch 3 m, niedriger nur, wo
 * damit ein Vollgeschoss mehr Platz hat; maximal die mit der grössten Fläche (niedriger heisst kleinerer Abstand).
 */
const HOEHEN = [3.0, 2.9, 2.8, 2.7];
/** Dachaufbauten und Dacheinschnitte höchstens auf einem Drittel der Fassadenlänge (§ 292 PBG). */
const AUFBAU = 1 / 3;

const mehrhoehe = (h: number) => Math.min(16.5, MINDESTABSTAND + Math.max(0, h - 12));

/** Die höchste Traufe und warum: die Zone oder der Abstand der Baulinien. */
export function gebaeudehoeheAusBaulinien(abstand: number): number { return (abstand * 10) / 9; }

/** Setzrücken des Attikas an den Traufseiten, Meter: seine Höhe weniger die 1 m aus Art. 7a, soweit die Gebäudehöhe sie zulässt. */
export function attikaRuecksprungQ(hoehe: number, reserve: number, ansatz = 1): number {
  return Math.max(0, hoehe - Math.max(0, Math.min(ansatz, reserve)));
}

/** Wie weit hinter der Traufe unter 45° eine lichte Höhe über einem Boden erreicht ist, Meter. `boden` über dem Boden des 1. Dachgeschosses. */
export function hinterTraufe(licht: number, boden: number, kniestock: number): number {
  return licht + SCHRAEG.dach * Math.SQRT2 + boden - kniestock;
}

/** So weit darf eine gerade Brandmauer von einer geknickten Grenze zurückliegen, Meter (Annahme). */
export const ANSTOSS = 0.6;

interface Kante { a: Punkt; b: Punkt; laenge: number; giebel: boolean; /** Steht auf der Grenze zum Nachbarn: dort keine Lukarne (§§ 289 und 290 PBG). */ brand: boolean }

/**
 * Die Kanten eines Umrisses. Der First läuft mit der Strasse (bei zusammengebauten Gebäuden ist die Längsseite der Zeile
 * massgebend, Art. 7a Abs. 4 BZO): Giebel sind darum nur Kanten quer zur nächsten Strassenfassade, die Brandmauern der
 * geschlossenen Bauweise und die freien Enden einer Zeile. Alles andere trägt das Dachprofil, auch eine Rückwand an der
 * Grenze: eine lotrechte Wand bis zum First läge über der Gebäudehöhe. An der Strassenecke (der Umriss ist ein Winkel)
 * zählen nur die Brandmauern als Giebel.
 */
export function traufenUndGiebel(ring: Ring, grenze: Grenzstueck[]): Kante[] {
  const brandmauer = grenze.filter(g => g.art === 'nachbar' && g.abstand === 0), strasse = grenze.filter(g => g.art !== 'nachbar');
  const haupt = hauptrichtungen(ring)[0]?.richtung ?? 0;
  const u = ring.map(p => p[0] * Math.cos(haupt) + p[1] * Math.sin(haupt)), v = ring.map(p => -p[0] * Math.sin(haupt) + p[1] * Math.cos(haupt));
  const zeile = flaecheMass([[ring]]) > 0.7 * (Math.max(...u) - Math.min(...u)) * (Math.max(...v) - Math.min(...v));
  // Gemessen wird an den Strassenfassaden des Hauses, nicht am nächsten Stück Strassengrenze: die Vermessung führt an den
  // Enden kurze Stücke quer dazu, und an Q02 trug darum die Brandmauer eine Traufe und die Hofseite einen Giebel, eine
  // lotrechte Wand über der Gebäudehöhe (gefunden beim Zeichnen, 24. Dezember 2026).
  // 6.5 m: in QII steht die Fassade ohne Baulinie 6 m hinter der Strasse, und der First lief quer zu ihr in die Tiefe.
  const ks = kanten(ring).map(k => {
    const m: Punkt = [(k.a[0] + k.b[0]) / 2, (k.a[1] + k.b[1]) / 2];
    // Die gerade Brandmauer liegt innen an einer geknickten Grenze: bis ANSTOSS davor ist sie dieselbe Wand.
    const brand = brandmauer.some(g => abstandPunktStrecke(m, g.a, g.b) < ANSTOSS && Math.abs(Math.sin(k.richtung - Math.atan2(g.b[1] - g.a[1], g.b[0] - g.a[0]))) < 0.2);
    const front = !brand && k.laenge >= 0.8 && strasse.some(g => abstandPunktStrecke(m, g.a, g.b) < 6.5 && Math.abs(Math.sin(k.richtung - Math.atan2(g.b[1] - g.a[1], g.b[0] - g.a[0]))) < 0.2);
    return { k, m, brand, front };
  });
  const fronten = ks.filter(x => x.front).map(x => x.k);
  return ks.map(({ k, m, brand, front }) => {
    const f = fronten.reduce<{ d: number; w: number } | null>((b, g) => { const d = abstandPunktStrecke(m, g.a, g.b); return !b || d < b.d ? { d, w: g.richtung } : b; }, null);
    // Ohne Strasse in der Nähe (Hofgebäude): quer zur Hauptrichtung des Hauses.
    const quer = (w: number) => Math.abs(Math.sin(k.richtung - w)) > 0.97;
    // Eine freie Kante, die mit irgendeiner Strassenfassade läuft, trägt eine Traufe: an der Ecke liegt die Hofseite des
    // einen Flügels quer zur Fassade des anderen.
    const giebel = !front && quer(f?.w ?? haupt) && (brand || (zeile && !fronten.some(g => Math.abs(Math.sin(k.richtung - g.richtung)) < 0.25)));
    return { a: k.a, b: k.b, laenge: k.laenge, giebel, brand };
  });
}

const inset = (ring: Ring, ks: Kante[], traufe: number, giebel: number): Flaeche =>
  mitAbstand([[ring]], ks.map(k => ({ a: k.a, b: k.b, abstand: k.giebel ? giebel : traufe })));
/** Das Umrechteck eines Umrisses längs seiner Hauptrichtung, rundum um `mehr` Meter grösser. */
const umrechteck = (r: Ring, mehr: number): Flaeche => {
  const w = hauptrichtungen(r)[0]?.richtung ?? 0, c = Math.cos(w), s = Math.sin(w);
  const u = r.map(p => p[0] * c + p[1] * s), v = r.map(p => -p[0] * s + p[1] * c);
  const u0 = Math.min(...u) - mehr, u1 = Math.max(...u) + mehr, v0 = Math.min(...v) - mehr, v1 = Math.max(...v) + mehr;
  return [[[[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([a, b]) => [a * c - b * s, a * s + b * c] as Punkt)]];
};
const duenn = (r: Ring): Ring => { const d = ringDuenner(r, 0.02); return d.length >= 3 ? d : r; };

/** Punkte im Umriss alle zwei Meter: das Gelände des Bundes hat ein Raster von vier. */
function innenPunkte(r: Ring): Punkt[] {
  const xs = r.map(p => p[0]), ys = r.map(p => p[1]), out: Punkt[] = [];
  for (let x = Math.min(...xs) + 1; x < Math.max(...xs); x += 2) for (let y = Math.min(...ys) + 1; y < Math.max(...ys); y += 2) if (enthaelt([[r]], [x, y])) out.push([x, y]);
  return out;
}

/** Eine Lösung für ein Haus: Geschosse mit Umriss, Dach, gezählte Fläche. */
interface Loesung { geschosse: Geschoss[]; dach: SchraegDach | null; traufe: number; hoehe: number; innen: number; gh: number; eg: number; ruecksprung: number; dachText: 'schraeg2' | 'schraeg1' | 'attika' | 'ohne'; aufbauten: number; /** So viele Vollgeschosse hätten Platz. */ hoechstens?: number }

interface HausFrage {
  /** Das Feld für einen Gebäudeteil dieser Höhe über dem gewachsenen Boden, und die Grenze dazu. */
  feld(h: number): { flaeche: Flaeche; grenze: Grenzstueck[] };
  geschosseMax: number; dachgeschosse: number; first: number;
  /** Höchste Traufe über dem Erdgeschossboden, Meter. */
  traufeMax: number;
  /** Um so viel liegt der Erdgeschossboden über dem tiefsten Boden am Haus, Meter. */
  ueberBoden: number;
  egHoeher: number; wand: number; unter: boolean; aufbauten: boolean;
  /** Das 45°-Profil ab der vollen Gebäudehöhe (§ 281 Abs. 2 PBG): nur für die Reserve, nie für die Variante selbst. */
  steil?: boolean;
  /** Mehr Fassaden und zwei Rücksprünge: wo das einfache Haus mehr als ein Zehntel der Hülle verschenkt. */
  reich?: boolean;
  /** Nur mit dieser Geschosshöhe rechnen (Reserven: die der Variante). */
  gh?: number;
  /** Nicht das beste Haus, sondern das so vielte danach mit anderen Umrissen und höchstens `FORM_ANDERE` weniger Fläche. */
  form?: number;
  /** Nur mit so vielen Vollgeschossen und dieser Dachform: die reichere Form desselben Hauses. */
  wie?: { n: number; dach: Loesung['dachText'] };
  /** Nur suchen, was mehr als so viele m² innerhalb der Aussenwand bringt (Reserven gegen dieselbe Variante). */
  ab?: number;
  /** Die Hülle selbst rechnen, ohne sie zu einem baubaren Haus zu vereinfachen: das theoretische Mass daneben. */
  roh?: boolean;
  /** Auch niedrigere Geschosse rechnen, wenn sie mehr Fläche bringen (Variante «Maximal»). */
  niedriger: boolean;
}
/** Verschenkt das Haus mehr als diesen Anteil der Hülle, ist seine Form nicht gut genug: dann sucht die Studie weiter, und findet sie nichts, sagt sie es. */
export const FORM_VERLUST = 0.1;
/** So viel weniger Fläche darf eine andere Form haben, die die Studie nimmt, wenn sie für die beste keinen Grundriss findet (Annahme). */
const FORM_ANDERE = 0.04;
/** Ab hier ist ein Rücksprung einer, den man sieht, Meter (Annahme). */
const RUECKSPRUNG_AB = 1.2;
/** Die Fassaden unten, hinter denen das Geschoss oben nur um weniger als RUECKSPRUNG_AB zurückspringt. */
function knappeFassaden(oben: Ring, unten: Ring): { a: Punkt; b: Punkt }[] {
  const ks = kanten(unten), out = new Set<(typeof ks)[number]>();
  for (const k of kanten(oben)) {
    const d = [0.2, 0.5, 0.8].map(t => { const p: Punkt = [k.a[0] + (k.b[0] - k.a[0]) * t, k.a[1] + (k.b[1] - k.a[1]) * t]; return ks.map(g => ({ g, d: abstandPunktStrecke(p, g.a, g.b) })).sort((x, y) => x.d - y.d)[0]; });
    if (!d.every(x => x.d < 0.06) && d[1].d < RUECKSPRUNG_AB - 0.02) out.add(d[1].g);
  }
  return [...out];
}
const vgZahl = (l: Pick<Loesung, 'geschosse'>) => l.geschosse.filter(g => g.art === 'voll').length;

/** Das Haus mit der grössten Wohnfläche: über Geschosshöhe, Zahl der Vollgeschosse und Dachform. */
function hausLoesen(f: HausFrage): Loesung | null {
  let best: Loesung | null = null;
  const alle: Loesung[] = [];
  const felder = new Map<number, { ring: Ring; grenze: Grenzstueck[]; m2: number } | null>();
  const stueck = (h: number) => {
    // Unter 12 m ändert die Höhe nichts am Abstand: dasselbe Feld.
    const k = Math.round(Math.max(12, h) * 100);
    if (!felder.has(k)) {
      const { flaeche, grenze } = f.feld(k / 100);
      const s = groesstesStueck(flaeche);
      felder.set(k, s ? { ring: duenn(s[0]), grenze, m2: flaecheMass([[duenn(s[0])]]) } : null);
    }
    return felder.get(k)!;
  };
  // Dieselben Geschosse kommen bei jeder Dachform und Zahl wieder: je Umriss einmal gerechnet.
  const innenVon = new Map<Ring, number>(), schnitte = new Map<Ring, Map<Ring, Ring | null>>();
  const innenM2 = (ring: Ring) => { let m = innenVon.get(ring); if (m == null) { m = flaecheMass(nachInnen([[ring]], f.wand)); innenVon.set(ring, m); } return m; };
  /** Der Umriss über dem unteren Geschoss; null, wo er zu schmal für ein Geschoss ist. */
  const darueber = (ring: Ring, unten: Ring | null): Ring | null => {
    const key = unten ?? ring;
    let je = schnitte.get(key);
    if (!je) { je = new Map(); schnitte.set(key, je); }
    if (!je.has(ring)) {
      const g = !unten || unten === ring ? [ring] : groesstesStueck(gemeinsam([[ring]], [[unten]]));
      const breit = g && groesstesRechteck([[g[0]]], hauptrichtungen(g[0])[0]?.richtung ?? 0, 60, 60, SCHRAEG.mindestBreite);
      je.set(ring, !g || !breit ? null : g[0] === ring ? ring : duenn(g[0]));
    }
    return je.get(ring)!;
  };
  /**
   * Die Umrisse der Vollgeschosse: für die Hülle jeder wie er kommt; für das Haus alle deckungsgleich oder mit einem klaren
   * Rücksprung, mit `reich` auch zwei (form-q.ts). Je Lage des Rücksprungs mehrere Formen: welche am meisten bringt, sagt erst
   * das Dach darüber.
   */
  const formen = new Map<string, Ring[][]>(), nummer = new Map<Ring, number>(), nr = (r: Ring) => { if (!nummer.has(r)) nummer.set(r, nummer.size); return nummer.get(r)!; };
  const formenVon = (r: Ring | null, zahl: number) => (r ? baubareFormen(r, f.reich ? KANTEN_REICH : KANTEN_MAX).slice(0, zahl).filter(x => darueber(x, null)) : []);
  const amNachbarn = (k: { a: Punkt; b: Punkt }, grenze: Grenzstueck[]) => { const m: Punkt = [(k.a[0] + k.b[0]) / 2, (k.a[1] + k.b[1]) / 2]; return grenze.some(g => g.art === 'nachbar' && g.abstand === 0 && abstandPunktStrecke(m, g.a, g.b) < ANSTOSS); };
  /** Formen des oberen Geschosses in der Hülle, auf dem unteren: jede Fassade bündig oder mit einem Rücksprung, den man sieht. */
  const darauf = (huelle: Ring, unten: Ring, grenze: Grenzstueck[], zahl: number): Ring[] => {
    const g = groesstesStueck(gemeinsam([[huelle]], [[unten]]));
    if (!g) return [];
    const E = duenn(g[0]), out: Ring[] = [];
    for (const roh of formenVon(E, zahl)) {
      let oben: Ring | undefined = aufUntere(roh, unten, E, RUECKSPRUNG_AB);
      const knapp = knappeFassaden(oben, unten);
      // Die Brandmauer springt nicht zurück: dort stünde eine Wand gut einen Meter neben dem Haus des Nachbarn.
      if (knapp.some(k => amNachbarn(k, grenze))) continue;
      // Springt eine Fassade nur um Zentimeter zurück, rückt sie auf das Mass, das man sieht: sonst wäre das ganze Haus kleiner.
      if (knapp.length) {
        const q = groesstesStueck(mitAbstand([[oben]], knapp.map(k => ({ a: k.a, b: k.b, abstand: RUECKSPRUNG_AB + 0.01 }))));
        const e = q && duenn(q[0]);
        oben = e ? formenVon(e, 1).map(x => aufUntere(x, unten, E, 0.3))[0] : undefined;
      }
      if (oben && darueber(oben, null) && !knappeFassaden(oben, unten).length) out.push(oben);
    }
    return out;
  };
  const umrisse = (huellen: Ring[], grenze: Grenzstueck[]): Ring[][] => {
    const n = huellen.length, key = huellen.map(nr).join();
    if (!formen.has(key)) {
      if (f.roh) formen.set(key, [huellen]);
      else {
        const alle: Ring[][] = formenVon(huellen[n - 1], 6).map(x => Array<Ring>(n).fill(x)), stufen = huellen.flatMap((h, j) => (j && h !== huellen[j - 1] ? [j] : []));
        for (const j of stufen) for (const unten of formenVon(huellen[j - 1], 2)) for (const oben of darauf(huellen[n - 1], unten, grenze, 2)) alle.push([...Array<Ring>(j).fill(unten), ...Array<Ring>(n - j).fill(oben)]);
        if (f.reich) for (const j of stufen) for (const k of stufen) if (k > j) for (const unten of formenVon(huellen[j - 1], 1)) for (const mitte of darauf(huellen[k - 1], unten, grenze, 1)) for (const oben of darauf(huellen[n - 1], mitte, grenze, 1)) alle.push([...Array<Ring>(j).fill(unten), ...Array<Ring>(k - j).fill(mitte), ...Array<Ring>(n - k).fill(oben)]);
        formen.set(key, alle);
      }
    }
    return formen.get(key)!;
  };
  let hoechstens = 0;
  /** Je Dachform der höchste Anteil der Hülle, den ein Haus bisher gefüllt hat. */
  const fuellung = new Map<string, number>();
  for (const gh of f.gh ? [f.gh] : HOEHEN) {
    let hier: Loesung | null = null;
    const eg = gh + f.egHoeher;
    const z = (k: number) => eg + (k - 1) * gh;
    for (let n = f.wie?.n ?? f.geschosseMax; n >= (f.wie?.n ?? 1); n--) {
      if (z(n) > f.traufeMax + 1e-6) continue;
      // Niedrigere Geschosse nur für ein Vollgeschoss mehr; sind sie dafür ohnehin nötig, zählt die Höhe, die am meisten bringt.
      if (!f.niedriger && best && (n < vgZahl(best) || n === vgZahl(best) && best.gh === HOEHEN[0])) break;
      let ok = true;
      const fertig = (ring: Ring, k: number): Geschoss => ({
        name: k === 1 ? 'Erdgeschoss' : `${k - 1}. Obergeschoss`, art: 'voll', umriss: ring, von: k === 1 ? 0 : z(k - 1), bis: z(k),
        gf: flaecheMass([[ring]]), innen: innenM2(ring), anrechenbar: innenM2(ring),
      });
      for (const dachform of f.wie ? [f.wie.dach] : ['schraeg2', 'schraeg1', 'attika', 'ohne'] as const) {
        if (dachform === 'schraeg2' && f.dachgeschosse < 2 || dachform !== 'ohne' && f.dachgeschosse < 1) continue;
        const schraeg = dachform === 'schraeg1' || dachform === 'schraeg2';
        // Unter dem Schrägdach liegt die Schnittlinie (und mit ihr die Gebäudehöhe) um den Kniestock höher.
        const kniestock = schraeg ? Math.min(SCHRAEG.kniestock, Math.max(0, f.traufeMax - z(n))) : 0;
        // Ein steileres Dach darf die Ebene unter 45° berühren, die bei der vollen Gebäudehöhe an der Fassade ansetzt.
        const kn = schraeg && f.steil ? Math.max(kniestock, Math.min(f.traufeMax - z(n), 3)) : kniestock;
        const traufe = z(n) + kn;
        const huellen: Ring[] = []; let unten: Ring | null = null; ok = true;
        for (let k = 1; k <= n && ok; k++) {
          const s = stueck((k === n ? traufe : z(k)) + f.ueberBoden);
          if (!s) { ok = false; break; }
          // Kein Geschoss ragt über das darunter hinaus.
          const ring = darueber(s.ring, unten);
          if (!ring) { ok = false; break; }
          huellen.push(ring);
          unten = ring;
        }
        if (!ok || !huellen.length) continue;
        hoechstens = Math.max(hoechstens, n);
        // Selbst mit zwei Dachgeschossen, so gross wie das oberste Vollgeschoss, nicht mehr als schon gefunden: weiter. Zuerst an
        // der Hülle gefragt, denn die Form darin zu suchen ist der teure Teil.
        const bisher = () => Math.max(hier?.innen ?? 0, f.ab ?? 0, f.niedriger ? best?.innen ?? 0 : 0) * (f.form ? 1 - FORM_ANDERE : 1);
        const hoechstensInnen = (rs: Ring[]) => rs.reduce((t, x) => t + innenM2(x), 0) + (dachform === 'ohne' ? 0 : dachform === 'schraeg2' ? 2 : 1.1) * flaecheMass([[rs[rs.length - 1]]]) + (f.unter ? innenM2(rs[0]) : 0);
        const obergrenze = hoechstensInnen(huellen), schon = fuellung.get(dachform);
        // Wie viel der Hülle ein Haus füllt, ändert sich von Höhe zu Höhe wenig: liegt sie auch mit vier Prozent mehr darunter, weiter.
        if (obergrenze * (f.roh || schon == null ? 1 : Math.min(1, schon + 0.04)) <= bisher()) continue;
        for (const ringe of umrisse(huellen, stueck(traufe + f.ueberBoden)!.grenze)) {
        if (hoechstensInnen(ringe) <= bisher()) continue;
        const voll = ringe.map((x, i) => fertig(x, i + 1));
        const oben = voll[voll.length - 1], ks = traufenUndGiebel(oben.umriss, stueck(traufe + f.ueberBoden)!.grenze);
        const traufLaenge = ks.filter(k => !k.giebel).reduce((s, k) => s + k.laenge, 0);
        // Das Haus trägt ebene Dachflächen mit geraden Kehlen, die Hülle die Abstände selbst.
        const teile = f.roh ? null : dachTeile(ks.map(k => ({ a: k.a, b: k.b, giebel: k.giebel })));
        const einzug = (tr: number, gi: number): Flaeche => (teile ? dachEinzug(teile, tr, gi) : inset(oben.umriss, ks, tr, gi));
        const geschosse: Geschoss[] = [...voll];
        let dach: SchraegDach | null = null, ruecksprung = 0, aufbauten = 0;
        if (dachform === 'attika') {
          const reserve = Math.max(0, f.traufeMax - z(n));
          ruecksprung = attikaRuecksprungQ(gh, reserve);
          const s = groesstesStueck(einzug(ruecksprung, 0));
          const innen = s ? flaecheMass(nachInnen([s], f.wand)) : 0;
          if (!s || !groesstesRechteck([s], hauptrichtungen(s[0])[0]?.richtung ?? 0, 60, 60, 4)) continue;
          geschosse.push({ name: 'Attika', art: 'attika', umriss: duenn(s[0]), von: z(n), bis: z(n) + gh, gf: flaecheMass([s]), innen, anrechenbar: 0 });
        } else if (schraeg) {
          const lagen = dachform === 'schraeg2' ? 2 : 1;
          let passt = true;
          for (let i = 0; i < lagen && passt; i++) {
            const boden = i * SCHRAEG.geschoss;
            // Der Raum bis zur Firsthöhe muss die lichte Mindesthöhe hergeben: waagrecht unter der oberen Ebene.
            if (kniestock + f.first - SCHRAEG.dach - boden < SCHRAEG.licht - 1e-6) { passt = false; break; }
            const zaehlt = Math.max(f.wand, hinterTraufe(SCHRAEG.gezaehltAb, boden, kn));
            // Voll hoch ab hier unter der Schräge, spätestens unter der oberen Ebene (sie beginnt um die Firsthöhe hinter der Traufe).
            const hoch = Math.max(f.wand, Math.min(hinterTraufe(SCHRAEG.licht, boden, kn), f.first));
            const h0 = groesstesStueck(einzug(hoch, f.wand)), mHoch = h0 ? flaecheMass([h0]) : 0;
            // Wo das Haus schmaler ist, gibt es keine volle Höhe mehr: der Raum endet dort. Braucht er mehr als die Hälfte
            // seiner Bodenfläche dafür, rückt seine Wand unter der Schräge hinein (§ 304 Abs. 3 PBG).
            let s: Vieleck | null = null, m = 0, bis = zaehlt;
            for (const teil of h0 ? [1, 0.9, 0.8, 0.7] : []) {
              const ab = Math.max(zaehlt, hoch - (hoch - zaehlt) * teil);
              const q = groesstesStueck(teile ? einzug(ab, f.wand) : gemeinsam(einzug(ab, f.wand), umrechteck(h0![0], hoch - ab)));
              if (!q || mHoch < flaecheMass([q]) / 2 - 1e-6) continue;
              s = q; m = flaecheMass([q]); bis = ab; break;
            }
            if (!s || !groesstesRechteck([s], hauptrichtungen(s[0])[0]?.richtung ?? 0, 60, 60, SCHRAEG.mindestBreite)) { passt = false; break; }
            const lukarnen = i === 0 && f.aufbauten && teile ? lukarnenSetzen(ks, voll[0].umriss, f.wand, bis) : [], dazu = i === 0 && f.aufbauten && !teile ? traufLaenge * AUFBAU * Math.max(0, zaehlt - f.wand) : lukarnen.reduce((t, x) => t + x.m2, 0);
            aufbauten += dazu;
            geschosse.push({ name: `${i + 1}. Dachgeschoss`, art: 'attika', umriss: duenn(s[0]), von: z(n) + boden, bis: i === 0 ? z(n) + SCHRAEG.geschoss : traufe + f.first,
              gf: m + dazu, innen: m + dazu, anrechenbar: 0, unterDach: true, ...(dazu ? { aufbauten: dazu } : {}), ...(lukarnen.length ? { lukarnen } : {}) });
          }
          if (!passt) continue;
          dach = { umriss: oben.umriss, fuss: z(n), traufe, oben: traufe + f.first, dicke: SCHRAEG.dach, traufen: ks.filter(k => !k.giebel).map(k => [k.a, k.b] as [Punkt, Punkt]) };
        }
        if (f.unter) {
          const e = voll[0];
          geschosse.unshift({ name: 'Untergeschoss mit Wohnräumen', art: 'unter', umriss: e.umriss, von: -SCHRAEG.geschoss, bis: 0, gf: e.gf, innen: e.innen, anrechenbar: 0 });
        }
        const innen = geschosse.reduce((s, g) => s + g.innen, 0);
        if (obergrenze > 0) fuellung.set(dachform, Math.max(fuellung.get(dachform) ?? 0, innen / obergrenze));
        const fund: Loesung = { geschosse, dach, traufe, hoehe: traufe, innen, gh, eg, ruecksprung, dachText: dachform, aufbauten };
        if (f.form) alle.push(fund);
        if (!hier || innen > hier.innen + 0.5) hier = fund;
        }
      }
    }
    if (hier && (!best || hier.innen > best.innen + 0.5)) best = hier;
  }
  if (best && f.form) {
    const erste = best, umriss = (l: Loesung) => l.geschosse.filter(g => g.art === 'voll').map(g => Math.round(g.gf * 2)).join();
    const ecken = (l: Loesung) => l.geschosse.filter(g => g.art === 'voll').reduce((t, g) => Math.max(t, g.umriss.length), 0);
    const andere = alle.filter(l => l.gh === erste.gh && l.innen > erste.innen * (1 - FORM_ANDERE) && umriss(l) !== umriss(erste))
      // Die einfacheren zuerst: eine Ecke weniger kostet kaum Fläche, und die Zimmer werden gerade (Q04: 453 statt 405 m² Hauptnutzfläche).
      .sort((x, y) => ecken(x) - ecken(y) || y.innen - x.innen);
    best = andere.filter((l, i) => andere.findIndex(x => umriss(x) === umriss(l)) === i)[f.form - 1] ?? null;
  }
  if (best) best.hoechstens = hoechstens;
  return best;
}

/** Hofgebäude nach Zone und Gebiet (Art. 24h und 24p); null: keines zulässig. */
export interface HofRegel { vollgeschosse: number; dachgeschosse: number; hoehe: number; first: number; anteil: number | null; anbau: boolean; artikel: string }

/** Die grössten Rechtecke hinter der Bautiefe, in denen Hofgebäude Platz haben; höchstens zwei. */
function hofSetzen(hinter: Flaeche, basis: number, regel: HofRegel, rand: { ring: Ring; hoehe: number }[], hoehe: number, richtungen: number[], a: VolumenAnnahmen): Rechteck[] {
  const out: Rechteck[] = [];
  let offen = regel.anteil != null ? basis * regel.anteil : Infinity;
  const frei = (anbau: boolean) => {
    let f = hinter;
    for (const r of rand) {
      f = ohne(f, [[r.ring]]);
      if (!anbau) f = mitAbstand(f, kanten(r.ring).map(k => ({ a: k.a, b: k.b, abstand: mehrhoehe(r.hoehe) + mehrhoehe(hoehe) })));
    }
    for (const h of out) f = mitAbstand(ohne(f, [[h.ring]]), kanten(h.ring).map(k => ({ a: k.a, b: k.b, abstand: 2 * mehrhoehe(hoehe) })));
    return f;
  };
  const suchen = (f: Flaeche): Rechteck | null => {
    let best: Rechteck | null = null;
    for (const v of f) for (const w of richtungen) {
      let r = groesstesRechteck([v], w, 60, a.tiefeRealistisch, a.mindestTiefe);
      if (r && r.laenge * r.tiefe > offen) r = rechteckMit(r, Math.max(offen / r.tiefe, 0), r.tiefe);
      if (r && r.laenge >= a.mindestLaenge && (!best || r.laenge * r.tiefe > best.laenge * best.tiefe + 0.5)) best = r;
    }
    return best;
  };
  // Angebaut heisst: mit einer ganzen Seite an der Rückwand des Randgebäudes. Ein Haus, das nur mit einer Ecke anstösst,
  // hielte weder den Gebäudeabstand noch wäre es zusammengebaut. Darum in seiner Richtung gesucht und hingeschoben.
  const angebaut = (): Rechteck | null => {
    const f = frei(true);
    let best: Rechteck | null = null;
    for (const r of rand) {
      const w = hauptrichtungen(r.ring)[0]?.richtung ?? 0;
      for (const v of f) for (const x of [w, w + Math.PI / 2]) {
        let q = groesstesRechteck([v], x % Math.PI, 60, a.tiefeRealistisch, a.mindestTiefe);
        if (q && q.laenge * q.tiefe > offen) q = rechteckMit(q, offen / q.tiefe, q.tiefe);
        if (!q || q.laenge < a.mindestLaenge) continue;
        for (const n of [w + Math.PI / 2, w - Math.PI / 2]) for (let d = 0; d <= 20; d += 0.1) {
          const s = rechteckMit(q, q.laenge, q.tiefe, [q.mitte[0] + Math.cos(n) * d, q.mitte[1] + Math.sin(n) * d]);
          if (flaecheMass(ohne([[s.ring]], f)) > 0.1) break;
          const seite = kanten(s.ring).some(k => [0.05, 0.5, 0.95].every(t => kanten(r.ring).some(g => abstandPunktStrecke([k.a[0] + (k.b[0] - k.a[0]) * t, k.a[1] + (k.b[1] - k.a[1]) * t], g.a, g.b) < 0.25)));
          if (seite && (!best || s.laenge * s.tiefe > best.laenge * best.tiefe + 0.5)) best = s;
        }
      }
    }
    return best;
  };
  while (out.length < 2) {
    // Frei im Hof zuerst (Fenster rundum); angebaut nur, wo die Zone es zulässt und es deutlich mehr bringt.
    const los = suchen(frei(false)), an = regel.anbau ? angebaut() : null;
    const m = (r: Rechteck | null) => (r ? r.laenge * r.tiefe : 0);
    const r = m(an) > m(los) * 1.1 ? an : los;
    if (!r) break;
    out.push(r);
    offen -= m(r);
  }
  return out;
}

/** Die kürzeste Strecke zwischen zwei Strecken, die sich nicht schneiden: sie beginnt an einem der vier Enden. */
function kuerzeste(e: { a: Punkt; b: Punkt }, q: { a: Punkt; b: Punkt }): [Punkt, Punkt] {
  const fuss = (p: Punkt, a: Punkt, b: Punkt): Punkt => { const l2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l2)); return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]; };
  const s: [Punkt, Punkt][] = [[e.a, fuss(e.a, q.a, q.b)], [e.b, fuss(e.b, q.a, q.b)], [fuss(q.a, e.a, e.b), q.a], [fuss(q.b, e.a, e.b), q.b]];
  return s.sort((x, y) => Math.hypot(x[0][0] - x[1][0], x[0][1] - x[1][1]) - Math.hypot(y[0][0] - y[1][0], y[0][1] - y[1][1]))[0];
}

/**
 * Brandschutzabstände zwischen benachbarten Bauten (VKF-Brandschutzrichtlinie 15-15 «Brandschutzabstände Tragwerke
 * Brandabschnitte», Ziffer 2.2 Abs. 2 und Ziffer 2.4, Stand 1. Januar 2015, gelesen am 24. Dezember 2026), Meter.
 */
export const BRANDSCHUTZ = { nichtBrennbar: 5, eine: 7.5, beide: 10, quelle: 'VKF-Brandschutzrichtlinie 15-15, Ziffern 2.2 und 2.4' } as const;

/**
 * Was mit dem bestehenden Haus möglich ist, wo kein Neubau Platz hat: nur, was im Wortlaut gelesen ist (§ 357 PBG, in beiden
 * Fassungen gleich; Art. 24g Abs. 5 lit. c, 24h Abs. 4 und 24l Abs. 5 BZO), sonst als Frage. Art. 24n bis 24q (QIII) sagen zum
 * Ersatz bestehender Häuser nichts.
 */
function bestandMoeglich(lage: Lage, recht: Baurecht, anStrasse: boolean): { saetze: string[]; klaeren: Klaerung[] } {
  const bw = recht.bauweise!;
  const m2 = lage.boden.filter(b => b.art === 'gebaeude').map(b => flaecheMass(gemeinsam(lage.parzelle.umriss, b.umriss))).filter(x => x > 5).reduce((t, x) => t + x, 0);
  if (!m2) return { saetze: ['Auf der Parzelle führt die Vermessung kein Gebäude.'], klaeren: [] };
  const reg = (lage.register ?? []).filter(g => enthaelt(lage.parzelle.umriss, g.punkt));
  const gs = Math.max(0, ...reg.map(g => g.geschosse ?? 0)), jahre = reg.flatMap(g => (g.baujahr ? [g.baujahr] : [])), jahr = jahre.length ? Math.min(...jahre) : null;
  const gf = gs ? m2 * gs : null;
  const saetze = [
    `Bestehendes Haus: ${de(m2)} m² überbaut${gs ? `, ${gs} Geschosse, höchstens ${de(gf!)} m² Geschossfläche` : ''}${jahr ? `, Baujahr ${jahr}` : ''} (Amtliche Vermessung, Gebäuderegister).`,
    'Zum Umbau sagt das Gesetz: «Bestehende Bauten und Anlagen, die Bauvorschriften widersprechen, dürfen umgebaut, erweitert und anderen Nutzungen zugeführt werden, sofern sie sich für eine zonengemässe Nutzung nicht eignen, wenn keine überwiegenden öffentlichen oder nachbarlichen Interessen entgegenstehen.» Neue oder weiter gehende Abweichungen brauchen eine Ausnahmebewilligung (§ 357 Abs. 1 PBG).',
  ];
  const klaeren: Klaerung[] = [{ titel: 'Umbau im bestehenden Profil', artikel: '§ 357 Abs. 1 PBG', m2: gf, wenn: null,
    satz: `welche Vorschriften das bestehende Haus verletzt und ob es sich innerhalb seines Profils umbauen und ausbauen lässt${gf ? ` (höchstens ${de(gf)} m² Geschossfläche heute)` : ''}` }];
  const vor1999 = jahr == null ? ' Das Baujahr ist nicht bekannt.' : jahr < 1999 ? '' : ' Das Haus ist jünger: die Regel gilt für es nicht.';
  if (bw.typ === 'QI' && !anStrasse && bw.gebiet === 'd') {
    saetze.push(`Als Hofgebäude darf es zudem «unter Beibehaltung der bisherigen Gebäudegrundfläche umgebaut und ersetzt werden», mit den Grundmassen des Gebiets b: zwei Vollgeschosse, 7 m Gebäudehöhe (Art. 24h Abs. 4 BZO, Stichtag 1. Januar 1999).${vor1999}`);
    klaeren.push({ titel: 'Ersatz des Hofgebäudes', artikel: 'Art. 24h Abs. 4 BZO', m2: m2 * 2, wenn: null, satz: `ob das bestehende Haus als Hofgebäude gilt und in gleicher Grundfläche ersetzt werden darf (zwei Vollgeschosse auf ${de(m2)} m²)` });
  } else if (bw.typ === 'QI') {
    saetze.push(`Überschreitet es die hofseitige Baubegrenzung, darf es in gleicher Grundfläche, Geschossigkeit und gleichem Kubus ersetzt werden, mit mindestens 3.5 m Grenzabstand (Art. 24g Abs. 5 lit. c BZO, Stichtag 1. Januar 1999).${vor1999}`);
    klaeren.push({ titel: 'Ersatzbau im bisherigen Kubus', artikel: 'Art. 24g Abs. 5 lit. c BZO', m2: gf, wenn: null, satz: 'ob das bestehende Haus die hofseitige Baubegrenzung überschreitet und im bisherigen Kubus ersetzt werden darf' });
  } else if (bw.typ === 'QII') {
    saetze.push(`Überschreitet es die Bautiefe von 16 m oder steht es dahinter, darf es in gleicher Grundfläche, Geschossigkeit und gleichem Kubus ersetzt werden, sofern es die Grundmasse der Zone einhält, auch 3.5 m Grenzabstand (Art. 24l Abs. 5 BZO, Stichtag 1. Januar 1999).${vor1999}`);
    klaeren.push({ titel: 'Ersatzbau im bisherigen Kubus', artikel: 'Art. 24l Abs. 5 BZO', m2: gf, wenn: null, satz: 'ob das bestehende Haus im bisherigen Kubus ersetzt werden darf' });
  } else {
    saetze.push('Ob es abgebrochen und im gleichen Profil neu gebaut werden darf, sagt die Bauordnung für diese Zone nicht (Art. 24n bis 24q BZO): Frage ans Bauamt.');
    klaeren.push({ titel: 'Ersatzbau im bisherigen Profil', artikel: '§ 357 PBG, Art. 24e BZO', m2: gf, wenn: null, satz: 'ob das bestehende Haus abgebrochen und im gleichen Profil neu gebaut werden darf; Art. 24n bis 24q BZO sagen dazu nichts' });
  }
  return { saetze, klaeren };
}

/** Wessen Zustimmung ein Haus braucht: wo es der Grenze oder einem Haus näher kommt, als die Vorschrift ohne sie erlaubt. */
function zustimmungenFuer(ohne: Vorbereitet, koerper: Baukoerper[], ueber: number): Zustimmung[] {
  const je = new Map<string | null, Zustimmung>();
  const eintrag = (nr: string | null) => { let z = je.get(nr); if (!z) { z = { parzelle: nr, grenze: null, haus: null }; je.set(nr, z); } return z; };
  for (const k of koerper) for (const g of k.geschosse.filter(x => x.art === 'voll')) {
    const h = (g === k.geschosse.filter(x => x.art === 'voll').at(-1) ? k.hoehe : g.bis) + ueber, es = kanten(g.umriss);
    for (const x of ohne.fuer({ richtung: 0, laenge: 1, tiefe: 1, hoehe: h }).grenze) {
      if (x.art !== 'nachbar' || x.abstand <= 0) continue;
      const ist = Math.min(...es.map(e => abstandStrecken(e.a, e.b, x.a, x.b)));
      if (ist > x.abstand - 0.06) continue;
      const z = eintrag(x.nachbar);
      if (!z.grenze || ist < z.grenze.ist) z.grenze = { ist, soll: x.abstand };
    }
    for (const n of ohne.nachbarhaeuser) {
      const soll = n.verlangt(h);
      if (!soll) continue;
      const ist = Math.min(...n.umriss.flatMap(v => kanten(v[0])).flatMap(q => es.map(e => abstandStrecken(e.a, e.b, q.a, q.b))));
      if (ist > soll - 0.05) continue;
      const z = eintrag(n.nachbar);
      if (!z.haus || ist < z.haus.ist) z.haus = { ist, soll };
    }
  }
  return [...je.values()].sort((a, b) => String(a.parzelle).localeCompare(String(b.parzelle)));
}
const zustimmungText = (z: Zustimmung) => `Parzelle ${z.parzelle ?? 'nebenan (Nummer nicht geladen)'} (${[
  z.grenze && (z.grenze.ist < 0.05 ? `auf der Grenze statt ${de(z.grenze.soll, 2)} m davor` : `${de(z.grenze.ist, 2)} statt ${de(z.grenze.soll, 2)} m zur Grenze`), z.haus && `${de(z.haus.ist, 2)} statt ${de(z.haus.soll, 2)} m zu ihrem Haus`].filter(Boolean).join(', ')})`;

/** Die Variante einer Zone ohne Ziffer: die Hülle, Geschoss um Geschoss. */
export function variantePerHuelle(lage: Lage, recht: Baurecht, art: Variante['art'], wahl: VolumenWahl, a: VolumenAnnahmen): Variante | OhneHaus {
  const bw = recht.bauweise!;
  const N = recht.vollgeschosse?.wert;
  if (!N) return { grund: 'Die Zone nennt keine Vollgeschosse.' };
  const maximal = art === 'maximal', mitZustimmung = art === 'zustimmung';
  const dazu = wahl.dazu ?? [];
  const parzellen = grundstueckParzellen(lage, dazu);
  const F = parzellen.reduce((s, p) => s + p.flaeche, 0);
  const Fz = F - lage.parzelle.flaeche * (1 - Math.max(0, Math.min(1, wahl.anteilInZone ?? 1)));
  // Realistisch höchstens 15 m tief (Modell des Kantons), maximal die ganze Bautiefe der Zone.
  const tief = Math.min(bw.bautiefe?.wert ?? a.tiefeRealistisch, maximal ? a.tiefeMaximal : a.tiefeRealistisch);
  const rechtT: Baurecht = bw.bautiefe && tief < bw.bautiefe.wert ? { ...recht, bauweise: { ...bw, tiefeZone: bw.bautiefe.wert, bautiefe: { wert: tief, herkunft: { art: 'annahme', quelle: `Annahme: Häuser höchstens ${de(tief)} m tief; zulässig wären ${de(bw.bautiefe.wert)} m (${bw.bautiefe.herkunft.quelle})` } } } } : recht;
  // «Maximal» in QI, Gebiet b, c und d: hofseitig nur die Parallele in 12 m (Verwaltungsgericht, siehe oben).
  const hofFrei = maximal && bw.typ === 'QI' && !!bw.gebiet && bw.gebiet !== 'a';
  // Mit Zustimmung der Nachbarn: in QIII mindestens 5 m zu ihrem Haus (Art. 24o Abs. 3), in QI und QII nennt der Wortlaut kein Mindestmass.
  const naeher = bw.typ === 'QIII' ? 5 : 0;
  const basisWenn: WennBauamt = hofFrei ? { ohneKantonalenAbstand: true } : mitZustimmung ? { seitlichFrei: naeher } : {};
  const vor = baufeldVorbereiten(lage, rechtT, dazu, basisWenn);
  // Der Hof beginnt hinter der Bautiefe der Zone, auch wo die Studie das Randgebäude weniger tief baut.
  const hof = rechtT === recht ? vor.hinterBautiefe : baufeldVorbereiten(lage, recht, dazu, basisWenn).hinterBautiefe;
  const leer = vor.fuer();
  const ort = ortsanalyse(lage, leer.grenze, leer.grundstueck);
  const feldBei = (h: number) => vor.fuer({ richtung: 0, laenge: 1, tiefe: 1, hoehe: h });
  const stueckeVon = (feld: Flaeche) => feld.filter(v => {
    return hauptrichtungen(v[0]).slice(0, 3).some(r => [r.richtung, r.richtung + Math.PI / 2].some(w => {
      const q = groesstesRechteck([v], w, 60, 60, a.mindestTiefe);
      return !!q && q.laenge >= a.mindestLaenge - 1e-9;
    }));
  }).sort((x, y) => flaecheMass([y]) - flaecheMass([x])).slice(0, a.haeuser);
  const stuecke = stueckeVon(feldBei(12).flaeche);
  // Ohne Platz an der Strasse (Hinterlieger mit schmalem Zugang) bleiben die Hofgebäude, wo die Zone sie zulässt.
  const mitHof = !!bw.hof && (maximal || !stuecke.length);
  // Nimmt die Baulinie das Land, soll es auch dastehen: sonst liest sich «kein Platz» wie ein Rechenfehler.
  const vorLinie = leer.abzuege.find(x => x.titel === 'Vor der Verkehrsbaulinie')?.m2 ?? 0;
  const linieText = vorLinie > leer.grundstueckM2 * 0.3 ? ` ${de(vorLinie)} von ${de(leer.grundstueckM2)} m² liegen im Baulinienraum: dort darf kein Neubau stehen (§ 99 PBG), bestehende Bauten dürfen unterhalten und modernisiert werden (§ 101 PBG).` : '';

  const boden = (p: Punkt): number | null => (ort.gelaende?.raster ? hoeheIm(ort.gelaende.raster, p) : gelaendeBei(lage, p));
  const egHoeher = bw.wohnanteil != null && bw.wohnanteil < 90 ? EG_HOEHER : 0;
  const bauAbstand = vor.baulinienabstand;
  const hBau = bauAbstand != null ? gebaeudehoeheAusBaulinien(bauAbstand) : null;
  const hZone = recht.hoehe?.wert ?? Infinity;
  const mitUnten = maximal && (recht.untergeschosse?.wert ?? 0) > 0;
  /** Ein Randgebäude auf einem Stück des Baufelds. `unter` und `steil` nur für die Reserven. */
  const randLoesen = (von: Pick<Vorbereitet, 'hinterFlucht'>, feldVon: (h: number) => { flaeche: Flaeche; grenze: Grenzstueck[] }, s: Vieleck, o: { unter?: boolean; steil?: boolean; roh?: boolean; reich?: boolean; ab?: number; gh?: number; wie?: HausFrage['wie']; form?: number } = {}) => {
    // Höhe des Erdgeschossbodens: nicht unter dem gewachsenen Boden in der Mitte der Strassenseite, höchstens 1 m über
    // ihrem tiefsten Punkt (Art. 24cbis Abs. 1). Mit Wohnräumen im Untergeschoss ganz hinauf, damit sie Licht haben.
    const rand = s[0].flatMap((p, i) => { const q = s[0][(i + 1) % s[0].length]; const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 2)); return Array.from({ length: n }, (_, k) => [p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n] as Punkt); });
    const z = rand.map(p => ({ z: boden(p), vorn: von.hinterFlucht(p) < 0.3 })).filter((x): x is { z: number; vorn: boolean } => x.z != null);
    const zVorn = z.filter(x => x.vorn).map(x => x.z);
    let kote: number | null = null, ueber = 0, ueberStrasse = 0;
    const strassenhoehen = zVorn.length ? zVorn : z.map(x => x.z);
    if (z.length) {
      const strasse = zVorn.length ? zVorn : z.map(x => x.z);
      const mitte = strasse.reduce((t, x) => t + x, 0) / strasse.length, tiefst = Math.min(...strasse);
      kote = o.unter ? Math.max(mitte, tiefst + 1) : bodenQ(strasse, z.map(x => x.z)).kote;
      // Der tiefste Boden irgendwo im Baufeld, nicht nur alle zwei Meter an seinem Rand (Z030 mit Zustimmung: 18.27 statt 18 m).
      ueber = Math.max(0, kote - Math.min(...z.map(x => x.z)), unterBoden(s[0], boden, kote), ...innenPunkte(s[0]).map(p => { const q = boden(p); return q == null ? 0 : kote! - q; }));
      ueberStrasse = Math.max(0, kote - mitte);
    } else if (o.unter) { ueber = 1; ueberStrasse = 1; }
    const loese = () => hausLoesen({
      feld: h => { const f = feldVon(h); return { flaeche: gemeinsam(f.flaeche, [s]), grenze: f.grenze }; },
      geschosseMax: N, dachgeschosse: recht.dachgeschosse?.wert ?? 0, first: recht.dachhoehe?.wert ?? 0,
      traufeMax: Math.min(hZone - ueber, hBau != null ? hBau - ueberStrasse : Infinity), ueberBoden: ueber,
      egHoeher, wand: a.wand, unter: !!o.unter, steil: o.steil, roh: o.roh, reich: o.reich, ab: o.ab, gh: o.gh, wie: o.wie, form: o.form, aufbauten: true, niedriger: maximal,
    });
    let l = loese();
    // Zwischen den Punkten im Inneren kann es noch etwas tiefer sein: dann noch einmal mit dem Boden am Haus selbst.
    for (let i = 0; i < 2 && l && !o.roh; i++) { const tief = unterBoden(l.geschosse.find(g => g.art === 'voll')!.umriss, boden, kote); if (tief <= ueber + 0.004) break; ueber = tief + 0.01; l = loese(); }
    // Umgekehrt: steht das Haus nirgends am tiefsten Rand des Baufelds, misst es weniger. Dann reicht die Höhe für mehr, und der Abstand wächst später.
    if (l && !o.roh) {
      const vorher = { l, ueber }, tief = unterBoden(l.geschosse.find(g => g.art === 'voll')!.umriss, boden, kote);
      if (tief < ueber - 0.05) {
        ueber = tief; const mehr = loese();
        if (mehr && mehr.innen > vorher.l.innen + 0.5 && unterBoden(mehr.geschosse.find(g => g.art === 'voll')!.umriss, boden, kote) <= ueber + 0.004) l = mehr; else ({ l, ueber } = vorher);
      }
    }
    return { l, kote, ueber, ueberStrasse, steil: strassenhoehen.length > 0 && bodenQ(strassenhoehen, strassenhoehen).steil };
  };

  // Reserven: jede für sich gerechnet, gegen dieselbe Variante.
  const reserven: Reserve[] = [];
  /** Die Geschosshöhe der Variante, sobald sie gerechnet ist: die Reserven suchen nicht noch einmal alle durch. */
  let ghVariante: number | undefined;
  /** `ab`: nur suchen, ob es mehr als so viel gibt; sonst kommt dieser Wert zurück (für die Reserven, viel schneller). */
  const mitFeld = (wenn: Parameters<typeof baufeldVorbereiten>[3], o: { unter?: boolean; steil?: boolean; ab?: number; reich?: boolean } = {}) => {
    const von = wenn ? baufeldVorbereiten(lage, rechtT, dazu, { ...basisWenn, ...wenn }) : vor;
    const feldVon = wenn ? (h: number) => von.fuer({ richtung: 0, laenge: 1, tiefe: 1, hoehe: h }) : feldBei;
    const ss = wenn ? stueckeVon(feldVon(12).flaeche) : stuecke, ab = ss.length === 1 ? o.ab : undefined;
    return ss.reduce((t, x) => t + (randLoesen(von, feldVon, x, { ...o, ab, gh: ab ? ghVariante : undefined }).l?.innen ?? ab ?? 0), 0);
  };
  const klaeren: Klaerung[] = [];
  const reserve = (art: Reserve['art'], titel: string, m2: number, artikel: string, satz: (m2: string) => string) => {
    if (m2 < 5) return;
    reserven.push({ art, titel, m2, artikel, satz: `Mit dem Bauamt klären (${artikel}): ${satz(`${de(m2)} m²`)}. Nicht mitgezählt.` });
    klaeren.push({ titel, artikel, m2, wenn: 'mehr', satz: `${satz(`${de(m2)} m²`)}. Nicht mitgezählt.` });
  };
  const alsHaus = maximal ? '' : '. Als ganzes Haus rechnet es die Variante «Mit Zustimmung»';
  /** Kein Haus: der Grund, dazu das bestehende Haus und die Fragen ans Bauamt. */
  const keinHaus = (grund: string): OhneHaus => {
    const b = bestandMoeglich(lage, recht, vor.anStrasse);
    return { grund, bestand: b.saetze, klaeren: [...klaeren, ...b.klaeren] };
  };
  /** Kein Platz für ein Haus an der Strasse, weil die Parzelle keine Front hat: das steht im Wortlaut, nicht in den Massen. */
  const front = vor.anStrasse ? '' : ` Die Parzelle hat ${vor.strassenfront > 0.1 ? `nur ${de(vor.strassenfront, 1)} m eigene Strassenfront` : 'keine eigene Front an einer belegten Strasse'}: ${bw.typ === 'QII' ? 'die Bautiefe zählt ab der Baulinie oder der Strassenabstandslinie (Art. 24l Abs. 3 BZO), dahinter steht kein neues Hauptgebäude' : `Randgebäude stehen «entlang von Strassen und Plätzen» (${bw.typ === 'QI' ? 'Art. 24g' : 'Art. 24o'} Abs. 1 BZO)`}.${bw.typ === 'QI' && bw.gebiet === 'd' ? ' «Im Gebiet d darf der Hofbereich nicht weiter überbaut werden» (Art. 24h Abs. 4 BZO).' : ''}`;
  /** Häuser nebenan, die nicht auf der Grenze stehen: was der Grenzbau brächte, je mit dem Weg dorthin. */
  const nebenan = vor.nachbarhaeuser.filter(h => h.seitlich && !h.angebaut && !h.neben);
  const nebenanText = [...new Map([...nebenan].sort((x, y) => y.zurGrenze - x.zurGrenze).map(h => [h.nachbar, h])).values()].map(h => `auf ${h.nachbar ?? 'der Nachbarparzelle'} (${h.zurGrenze < 0.05 ? 'hinter der Bautiefe auf der Grenze' : `${de(h.zurGrenze, 2)} m von der Grenze`})`).join(' und ');
  const reservenText = () => reserven.map(x => ` ${x.satz}`).join('');
  const grenzbauReserven = (von: number) => {
    // «Mit Zustimmung» baut schon so nah; offen bleibt nur, dass in QIII beide Häuser gleichzeitig entstehen.
    if (mitZustimmung) {
      if (bw.typ === 'QIII') reserve('grenzbau', 'Zusammenbauen, wenn beide Häuser gleichzeitig entstehen', mitFeld({ seitlichFrei: 0 }, { ab: von }) - von, 'Art. 24o Abs. 4 BZO',
        x => `baut der Nachbar gleichzeitig, darf zusammengebaut werden: bis ${x} mehr innerhalb der Aussenwand`);
      return;
    }
    if (!leer.grenze.some(g => g.art === 'nachbar') || !vor.grenzbauGesperrt) return;
    const mit = (m: number) => mitFeld({ seitlichFrei: m }, { ab: von }) - von;
    if (bw.typ === 'QI') {
      const frei = mit(0), halb = mit(MINDESTABSTAND);
      reserve('grenzbau', nebenan.some(h => h.zurGrenze < 0.05) ? 'Grenzbau neben dem Haus, das erst hinter der Bautiefe auf der Grenze steht' : 'Grenzbau neben dem Haus, das nicht auf der Grenze steht', frei, 'Art. 24g Abs. 2 und 3 BZO, §§ 271, 274 und 287 lit. a PBG',
        x => `neben dem Haus ${nebenanText} rechnet die Studie keinen Grenzbau, sondern ${de(MINDESTABSTAND, 1)} m zur Grenze und ${de(GEBAEUDEABSTAND)} m zum Haus. Gestattet ist die geschlossene Bauweise zustimmungsfrei; verlangt das Bauamt trotz des Hauses keinen Abstand, sind es ${x} mehr innerhalb der Aussenwand, bei ${de(MINDESTABSTAND, 1)} m zum Haus ${de(Math.max(0, halb))} m². Die Baurekurskommission I verlangte 2008 keinen (Nrn. 84 und 85/2008, E. 8.5), weil die Bauordnung damals keinen seitlichen Grenzabstand nannte; heute nennt sie ${de(MINDESTABSTAND, 1)} m${alsHaus}`);
    } else if (bw.typ === 'QII') {
      reserve('grenzbau', 'Grenzbau mit Zustimmung der Nachbarn', mit(0), 'Art. 7 Abs. 2 und Art. 24l Abs. 2 BZO, § 270 Abs. 3 PBG',
        x => `die geschlossene Bauweise ist in QII «gestattet», aber anders als in QI und QIII nicht «zustimmungsfrei». Mit schriftlicher Zustimmung der Nachbarn zum Grenzbau${nebenan.length ? ` und einem Näherbaurecht zum Haus ${nebenanText}` : ''} sind es ${x} mehr innerhalb der Aussenwand, unter Vorbehalt einwandfreier wohnhygienischer und feuerpolizeilicher Verhältnisse${alsHaus}`);
    } else {
      if (nebenan.length) reserve('naeherbau', 'Näherbaurecht mit dem Nachbarn', mit(5), 'Art. 24o Abs. 3 BZO',
        x => `mit einem Näherbaurecht der Nachbarn darf seitlich näher gebaut werden, der Gebäudeabstand zum Haus ${nebenanText} dabei von ${de(GEBAEUDEABSTAND)} auf 5 m sinken, nicht tiefer: ${x} mehr innerhalb der Aussenwand${alsHaus}`);
      reserve('grenzbau', 'Zusammenbauen, wenn beide Häuser gleichzeitig entstehen', mit(0), 'Art. 24o Abs. 4 BZO',
        x => `die geschlossene Bauweise ist zustimmungsfrei gestattet, in den Bereichen der Ergänzungspläne aber nur, wenn beide Gebäude gleichzeitig erstellt werden. Baut der Nachbar mit oder liegt die Grenze ausserhalb dieser Bereiche, sind es bis ${x} mehr innerhalb der Aussenwand`);
    }
  };
  if (!stuecke.length && !mitHof) {
    grenzbauReserven(0);
    return keinHaus((!vor.anStrasse ? `Hier kann kein Neubau stehen.${front}${linieText}` : leer.m2 < 1 ? `Zwischen den Abständen bleibt kein Baufeld.${linieText}` : `Im Baufeld von ${de(leer.m2)} m² hat kein Haus von rund ${de(a.mindestLaenge)} × ${de(a.mindestTiefe)} m Platz.` + linieText) + reservenText());
  }

  const koerper: Baukoerper[] = [], plan: Baukoerper[] = [];
  const loesungen: Loesung[] = [];
  // `randEinfach`: das Haus in der einfachen Form (höchstens acht Fassaden, ein Rücksprung); gegen es rechnen die Reserven, gleich gesucht.
  let ueberTiefstem = 0, huelleRand = 0, randEinfach = 0, reich = false, erdreich = 0;
  /** Was am Hang gilt, je Haus: für «Noch zu prüfen». */
  const hangSaetze: string[] = [];
  const hoeheMax = hBau != null && hBau < hZone ? { wert: hBau, herkunft: amtlich(`§ 278 Abs. 1 und § 279 Abs. 2 ${PBG_ALT}: aus ${de(bauAbstand!, 1)} m Abstand der Verkehrsbaulinien`) } : null;
  const koerperAus = (l: Loesung, kote: number | null, ueberStrasse = 0, name?: string): { voll: Baukoerper; plan: Baukoerper } | null => {
    const oben = l.geschosse.filter(g => g.art === 'voll').at(-1)!;
    // Das Rechteck, in dem das Bauprojekt Grundrisse zeichnet: das grösste im obersten Vollgeschoss, also in jedem.
    let r: Rechteck | null = null;
    for (const h of hauptrichtungen(oben.umriss).slice(0, 3)) for (const w of [h.richtung, h.richtung + Math.PI / 2]) {
      const q = groesstesRechteck([[oben.umriss]], w % Math.PI, 60, tief, Math.min(a.mindestTiefe, 6));
      if (q && (!r || q.laenge * q.tiefe > r.laenge * r.tiefe + 0.5)) r = q;
    }
    if (!r) return null;
    const gr = grundrissAmOrt(hauptseiteFuer(r.richtung), ort, null);
    const w2 = 2 * a.wand, rInnen = (r.laenge - w2) * (r.tiefe - w2);
    const kopf = { mitte: r.mitte, laenge: r.laenge, tiefe: r.tiefe, richtung: r.richtung, hoehe: l.hoehe, kote, vorn: gr.vorn, sockel: null, hang: null, grundriss: gr.typ, ...(name ? { hofgebaeude: true as const, hoeheMax: { wert: bw.hof!.hoehe, herkunft: amtlich(`BZO Stadt Zürich, ${bw.hof!.artikel}`) } } : hoeheMax ? { hoeheMax: { ...hoeheMax, niveau: -ueberStrasse } } : {}) };
    const rg: Geschoss[] = [];
    for (const g of l.geschosse) {
      if (g.art === 'attika') {
        // Im gezeichneten Projekt steht oben ein Geschoss: so breit, wie die gezählte Fläche des ersten Dachgeschosses.
        if (rg.some(x => x.art === 'attika')) continue;
        const um = l.dach ? hinterTraufe(SCHRAEG.gezaehltAb, 0, l.dach.traufe - l.dach.fuss) - a.wand : l.ruecksprung;
        const ta = r.tiefe - 2 * um;
        if (ta < 4.5) continue;
        const q = rechteckMit(r, r.laenge, ta);
        rg.push({ ...g, umriss: q.ring, gf: r.laenge * ta, innen: (r.laenge - w2) * (ta - w2), aufbauten: undefined, unterDach: undefined });
      } else rg.push({ ...g, umriss: r.ring, gf: r.laenge * r.tiefe, innen: rInnen, anrechenbar: g.art === 'voll' ? rInnen : 0 });
    }
    return { voll: { ...kopf, geschosse: l.geschosse, ...(l.dach ? { dach: l.dach } : {}) }, plan: { ...kopf, geschosse: rg } };
  };

  /**
   * Am Hang: was nur hinter Wänden im Erdreich liegt, ist Keller und zählt nicht. Jedes Haus hat einen Keller; am Hang reicht er bis auf
   * das Gelände. (Bis zum 25. Dezember 2026 nur dort: Z071 und Z073 hatten keinen Platz für Keller, Velos und Technik.)
   */
  const hangUndKeller = (voll: Baukoerper, l: Loesung, rand: boolean): boolean => {
    const eg = l.geschosse.find(g => g.art === 'voll')!, rand2 = dichterRing(eg.umriss), ecken = eckHoehen(rand2, boden, voll.kote), grenze12 = feldBei(12).grenze.filter(g => g.art === 'nachbar' && g.abstand === 0);
    voll.unterBoden = unterBoden(eg.umriss, boden, voll.kote);
    const keller = (tal: number) => { const h = tal > HANG_Q.kellerAb ? Math.max(HANG_Q.keller, tal + 0.4) : HANG_Q.keller; if (!voll.geschosse.some(g => g.art === 'unter')) voll.geschosse = [{ name: 'Untergeschoss mit Keller und Technik', art: 'unter', umriss: eg.umriss, von: -h, bis: 0, gf: eg.gf, innen: flaecheMass(nachInnen([[eg.umriss]], a.wand)), anrechenbar: 0, nurNebenraeume: true }, ...voll.geschosse]; };
    if (!ecken) { keller(0); return false; }
    let zu = 0;
    for (const g of l.geschosse) {
      if (g.art !== 'voll') continue;
      const m = imErdreich(g.umriss, g.von, a.wand, rand2, ecken, p => grenze12.some(x => abstandPunktStrecke(p, x.a, x.b) < ANSTOSS));
      if (m < 1) continue;
      g.imErdreich = m; g.innen -= m; g.anrechenbar -= m; l.innen -= m; zu += m; if (rand) { erdreich += m; huelleRand -= m; }
    }
    const tal = -Math.min(...ecken), im = kanten(rand2).map((k, i) => ({ l: k.laenge, z: (ecken[i] + ecken[(i + 1) % ecken.length]) / 2 })), mittel = im.reduce((t, x) => t + x.z * x.l, 0) / im.reduce((t, x) => t + x.l, 0);
    keller(tal);
    if (tal > HANG_Q.kellerAb) hangSaetze.push(`Am Hang liegt das Gelände bis ${de(tal, 1)} m unter dem Erdgeschossboden: dort steht der Keller über dem Boden.${mittel < -HANG_Q.keller / 2 ? ` Er liegt mehrheitlich über dem gewachsenen Boden und zählt als Untergeschoss, auch ohne Wohnräume (§ 276 Abs. 1 PBG); die Zone lässt ${de(recht.untergeschosse?.wert ?? 0)} zu.` : ''}${mittel < -1.5 * HANG_Q.keller ? ' Darunter läge ein zweites, das ebenso zählt: mehr, als die Zone zulässt. Das Haus müsste gestaffelt werden.' : ''}`);
    const berg = Math.max(...ecken);
    if (berg > HANG_Q.bruestung - 0.01) hangSaetze.push(`Bergseitig liegt das Gelände ${berg > HANG_Q.bruestung + 0.01 ? `bis ${de(berg, 1)} m ` : ''}über der Brüstung des Erdgeschosses. Gerechnet ist eine Abgrabung bis ${de(HANG_Q.abgraben, 1)} m (Annahme: Art. 10 Abs. 2 BZO erlaubt «nur geringfügige», ohne Mass)${zu >= 1 ? `; ${de(zu)} m² liegen nur hinter Wänden im Erdreich und zählen als Keller, nicht als Wohnfläche` : ''}.`);
    return true;
  };

  for (const s of stuecke) {
    // Daneben die Hülle selbst: was zwischen den Abständen und unter dem Dachprofil überhaupt Platz hätte. Verschenkt das einfache
    // Haus mehr als ein Zehntel davon, darf es mehr Fassaden und einen zweiten Rücksprung haben.
    const huelleS = randLoesen(vor, feldBei, s, { roh: true }).l?.innen ?? 0;
    let gefunden = randLoesen(vor, feldBei, s, { form: wahl.form });
    const einfach = gefunden.l?.innen ?? 0;
    if (!wahl.form && (gefunden.l?.innen ?? 0) < huelleS * (1 - FORM_VERLUST)) {
      const mehr = randLoesen(vor, feldBei, s, { reich: true, ab: (gefunden.l?.innen ?? 0) * 1.02, gh: gefunden.l?.gh, ...(gefunden.l ? { wie: { n: vgZahl(gefunden.l), dach: gefunden.l.dachText } } : {}) });
      if (mehr.l) { gefunden = mehr; reich = true; }
    }
    const { l, kote, ueber, ueberStrasse, steil } = gefunden;
    ueberTiefstem = Math.max(ueberTiefstem, ueber);
    if (!l) continue;
    const k = koerperAus(l, kote, ueberStrasse);
    if (!k) continue;
    koerper.push(k.voll); plan.push(k.plan); loesungen.push(l);
    huelleRand += Math.max(l.innen, huelleS);
    randEinfach += einfach;
    ghVariante ??= l.gh;
    if (hangUndKeller(k.voll, l, true) && steil) hangSaetze.push('Entlang der Strasse fällt das Gelände so stark, dass der Erdgeschossboden nicht zugleich über dem gewachsenen Boden in der Mitte und höchstens 1 m über dem tiefsten Punkt liegen kann: dann richtet er sich nach den gebietstypischen Bauten in der Nähe (Art. 24cbis Abs. 2 BZO). Gerechnet ist die Mitte der Strassenseite.');
  }
  if (stuecke.length && !koerper.length && !mitHof) { grenzbauReserven(0); return keinHaus(`Unter der zulässigen Höhe hat zwischen den Abständen kein Geschoss Platz.${reservenText()}`); }
  const randAnzahl = koerper.length;

  // ---- Hofgebäude (nur «Maximal»): hinter der Bautiefe, mit eigenen Grundmassen.
  let hofText: string | null = null;
  if (mitHof && bw.hof) {
    const regel = bw.hof, gh = HOEHEN[0];
    const nachbarn = feldBei(12).grenze.filter(g => g.art === 'nachbar').map(g => ({ a: g.a, b: g.b, abstand: MINDESTABSTAND }));
    const basis = flaecheMass(hof);
    const richtungen = [...new Set([...hauptrichtungen(leer.grundstueck[0][0]).slice(0, 4).flatMap(h => [h.richtung, (h.richtung + Math.PI / 2) % Math.PI])])];
    // Je Zahl der Geschosse: mehr Höhe verlangt über 12 m mehr Abstand. Genommen wird, was am meisten bringt.
    /** Boden des Hofgebäudes: das Gelände in seiner Mitte; Art. 24cbis Abs. 1 misst an der Strassenseite, die es hier nicht gibt (Annahme). */
    const hofKote = (r: Ring) => boden([r.reduce((t, p) => t + p[0], 0) / r.length, r.reduce((t, p) => t + p[1], 0) / r.length]);
    let best: { ls: Loesung[]; innen: number } | null = null;
    for (let n = regel.vollgeschosse; n >= 1; n--) {
      const h = n * gh + egHoeher;
      if (h > regel.hoehe + 1e-6) continue;
      // Zu jedem Haus nebenan der Gebäudeabstand, auch zu dem, an das vorn angebaut ist (§§ 271 und 274 PBG).
      const frei = mitAbstand(hof, [...nachbarn.map(x => ({ ...x, abstand: mehrhoehe(h) })), ...vor.nachbarhaeuser.flatMap(x => x.umriss.flatMap(v => kanten(v[0]).map(k => ({ a: k.a, b: k.b, abstand: (x.neben ? MINDESTABSTAND : mehrhoehe(h) + MINDESTABSTAND) + 0.02 }))))]);
      const rs = hofSetzen(frei, basis, regel, koerper.map((k, i) => ({ ring: k.geschosse.find(g => g.art === 'voll')!.umriss, hoehe: loesungen[i].traufe })), h, richtungen, a);
      // Die Höhe misst ab dem tiefsten Boden am Hofgebäude, nicht ab seiner Mitte (Q08: 7.18 statt 7 m).
      const ls = rs.map(r => hausLoesen({
        feld: () => ({ flaeche: [[r.ring]], grenze: [] }), geschosseMax: n, dachgeschosse: Math.min(1, regel.dachgeschosse), first: regel.first,
        traufeMax: regel.hoehe - unterBoden(r.ring, boden, hofKote(r.ring)), ueberBoden: 0, egHoeher, wand: a.wand, unter: false, aufbauten: false, niedriger: false,
      })).filter((l): l is Loesung => !!l);
      const innen = ls.reduce((t, l) => t + l.innen, 0);
      if (ls.length && (!best || innen > best.innen + 0.5)) best = { ls, innen };
    }
    for (const l of best?.ls ?? []) {
      const k = koerperAus(l, hofKote(l.geschosse.find(g => g.art === 'voll')!.umriss), 0, 'Hofgebäude');
      if (k) { hangUndKeller(k.voll, l, false); koerper.push(k.voll); plan.push(k.plan); loesungen.push(l); }
    }
    if (best) hofText = `${best.ls.length === 1 ? 'ein Hofgebäude' : `${best.ls.length} Hofgebäude`} mit ${best.ls[0].geschosse.filter(g => g.art === 'voll').length} Vollgeschossen und zusammen ${de(best.innen)} m² innen (${regel.artikel})`;
  }

  if (!koerper.length) { grenzbauReserven(0); return keinHaus(`${vor.anStrasse ? `An der Strasse hat im Baufeld von ${de(leer.m2)} m² kein Haus von rund ${de(a.mindestLaenge)} × ${de(a.mindestTiefe)} m Platz, und hinter der Bautiefe` : `An der Strasse kann kein Haus stehen.${front} Zwischen den Abständen hat auch`} kein Hofgebäude${vor.anStrasse ? '' : ' Platz'} (${bw.hof?.artikel}).${linieText}${reservenText()}`); }

  // ---- «Mit Zustimmung»: was «Realistisch» ergibt, und wessen Zustimmung der Unterschied braucht.
  const randSumme = loesungen.slice(0, randAnzahl).reduce((t, l) => t + l.innen, 0);
  let ohneZ = 0, zust: Zustimmung[] = [], ohneVor: Vorbereitet | null = null, mitFuenf: number | null = null;
  if (mitZustimmung) {
    ohneVor = baufeldVorbereiten(lage, rechtT, dazu);
    // Ohne Haus an der Strasse rechnet «Realistisch» die Hofgebäude: dann die ganze Variante.
    const ohneRand = mitFeld({ seitlichFrei: undefined }, { reich }), real = ohneRand > 0 ? null : variantePerHuelle(lage, recht, 'realistisch', wahl, a);
    ohneZ = real ? ('grund' in real ? 0 : real.innen) : ohneRand;
    const mehr = loesungen.reduce((t, l) => t + l.innen, 0) + erdreich - ohneZ;
    zust = randAnzahl ? zustimmungenFuer(ohneVor, koerper.slice(0, randAnzahl), ueberTiefstem) : [];
    if (mehr < 10 || !zust.length) return { grund: 'Eine Zustimmung der Nachbarn bringt hier nicht mehr Fläche als «Realistisch»: seitlich steht das Haus schon auf der Grenze, oder dort gibt es keine Nachbarn, die zustimmen könnten.', klaeren: [] };
    if (naeher < 5) mitFuenf = Math.max(0, mitFeld({ seitlichFrei: 5 }, { reich }) - ohneZ);
    klaeren.push({ titel: `Zustimmung von ${zust.map(z => z.parzelle ?? 'nebenan').join(' und ')}`,
      artikel: bw.typ === 'QI' ? '§ 270 Abs. 3 PBG, Art. 24g Abs. 2 und 3 BZO' : bw.typ === 'QII' ? 'Art. 7 Abs. 2 und Art. 24l Abs. 2 BZO, § 270 Abs. 3 PBG' : 'Art. 24o Abs. 3 BZO', m2: mehr, wenn: 'weniger',
      satz: `das Haus braucht die Zustimmung der Eigentümerschaft von ${zust.map(zustimmungText).join(' und ')}, und das Bauamt muss bestätigen, dass die wohnhygienischen und feuerpolizeilichen Verhältnisse einwandfrei sind. Ohne das sind es ${de(mehr)} m² weniger innerhalb der Aussenwand${ohneZ ? '' : ': dann steht hier kein Neubau'}${mitFuenf != null ? `; verlangt das Bauamt ${de(BRANDSCHUTZ.nichtBrennbar)} m zu den Häusern nebenan (${BRANDSCHUTZ.quelle}), bleiben ${de(mitFuenf)} m² mehr als bei «Realistisch»` : ''}. In welcher Form die Zustimmung festzuhalten ist, ist beim Bauamt zu erfragen` });
  }

  // ---- Zahlen
  const alle = koerper.flatMap(k => k.geschosse.filter(g => !g.nurNebenraeume));
  const summe = (f: (g: Geschoss) => number, nur?: Geschoss['art']) => alle.filter(g => !nur || g.art === nur).reduce((s, g) => s + f(g), 0);
  const l0 = loesungen[0], n = l0.geschosse.filter(g => g.art === 'voll').length;
  const erreicht = summe(g => g.anrechenbar), innen = summe(g => g.innen);
  const gf = summe(g => g.gf, 'voll') + summe(g => g.gf, 'attika');
  const grundflaeche = koerper.reduce((s, k) => s + k.geschosse.find(g => g.art === 'voll')!.gf, 0);
  const volumen = koerper.reduce((s, k) => s + k.geschosse.filter(g => g.art !== 'unter').reduce((t, g) => t + g.gf * (g.bis - g.von), 0), 0);
  const eg0 = l0.geschosse.find(g => g.art === 'voll')!, letztes = l0.geschosse.filter(g => g.art === 'voll').at(-1)!;
  const dachWort = { schraeg2: 'zwei Dachgeschossen unter einem Schrägdach', schraeg1: 'einem Dachgeschoss unter einem Schrägdach', attika: 'Attika', ohne: '' }[l0.dachText];
  const azErgebnis = Fz > 0 ? erreicht / Fz : 0;
  const huelle = huelleRand > randSumme + 0.5 ? { innen: huelleRand + innen - randSumme, haus: innen, ...(randSumme < huelleRand * (1 - FORM_VERLUST) ? { ohneForm: true as const } : {}) } : null;
  const satzBasis = `${huelle?.ohneForm ? `Die Studie findet keine baubare Form, die weniger als ein Zehntel der zulässigen Hülle verschenkt. Mass ist darum die Hülle: theoretisch ${de(huelle.innen)} m² innerhalb der Aussenwand. Gezeichnet ist ein Haus darin mit ${de(innen)} m² (${de((1 - innen / huelle.innen) * 100, 1)} % weniger); ein Architekt findet vermutlich mehr. ` : ''}${randAnzahl === 0 ? `${vor.anStrasse ? 'Kein Platz an der Strasse; hinter der Bautiefe' : 'Keine eigene Strassenfront, darum kein Haus an der Strasse; im Hof'} ${koerper.length === 1 ? 'ein Hofgebäude' : `${koerper.length} Hofgebäude`}` : randAnzahl === 1 ? 'Ein Haus' : `${randAnzahl} Häuser`} auf ${de(eg0.gf)} m² Grundfläche${randAnzahl > 1 ? ' (das grösste)' : ''} mit ${n} ${n === 1 ? 'Vollgeschoss' : 'Vollgeschossen'}${dachWort ? ` und ${dachWort}` : ''}${hofText && randAnzahl ? `, dazu ${hofText}` : ''}: die Zone hat keine Ziffer, die Hülle aus Geschossen, Höhe, Bautiefe und Abständen ergibt eine Ausnützung von ${de(azErgebnis * 100)} %.${huelle && !huelle.ohneForm ? ` Gerechnet ist ein Haus mit geraden Fassaden und ebenen Dachflächen; die Hülle selbst ergäbe theoretisch ${de(huelle.innen)} statt ${de(innen)} m² innerhalb der Aussenwand (${de((1 - innen / huelle.innen) * 100, 1)} % weniger).` : ''}`;

  // ---- Was begrenzt, mit Zahl
  const grenzen: string[] = [];
  if (n < N) grenzen.push(`${n} statt ${N} Vollgeschosse: ${(l0.hoechstens ?? n) > n ? `${l0.hoechstens} hätten Platz, aber mit ${n} und ${dachWort || 'ohne Dachgeschoss'} hat das Haus mehr Wohnfläche` : hBau != null && hBau < hZone ? `der Abstand der Baulinien von ${de(bauAbstand!, 1)} m lässt ${de(hBau, 1)} m Gebäudehöhe zu` : 'mehr haben unter der Gebäudehöhe und zwischen den Abständen keinen Platz'}`);
  if (letztes.gf < eg0.gf - 1) {
    // Woran es liegt, sagt die Rechnung selbst: welcher Abstand auf der Höhe der Traufe grösser ist als auf 12 m.
    const oben = l0.traufe + ueberTiefstem, u = feldBei(12).grenze, o = feldBei(oben).grenze;
    const gruende = [
      o.some((g, i) => g.art === 'nachbar' && g.abstand > u[i].abstand + 0.01 && u[i].abstand > 0) && 'zur rückwärtigen Grenze (§ 270 Abs. 2 PBG)',
      vor.nachbarhaeuser.some(h => h.verlangt(oben) > h.verlangt(12) + 0.01) && `zum Haus auf ${[...new Set(vor.nachbarhaeuser.filter(h => h.verlangt(oben) > h.verlangt(12) + 0.01).map(h => h.nachbar ?? 'der Nachbarparzelle'))].join(' und ')} (§§ 270 Abs. 2, 271 und 274 PBG)`,
    ].filter(Boolean);
    const profil = o.some((g, i) => g.art === 'nachbar' && g.abstand > 0 && u[i].abstand === 0);
    grenzen.push(`das oberste Vollgeschoss ist ${de(eg0.gf - letztes.gf)} m² kleiner als das Erdgeschoss: ${gruende.length ? `über 12 m wächst der Abstand ${gruende.join(' und ')}` : profil ? 'über dem Profil des Hauses nebenan gilt der Grenzabstand (Art. 7 Abs. 2 BZO)' : 'mit der Höhe wächst der Abstand'}`);
  }
  if (bw.bautiefe && randAnzahl) grenzen.push(`Bautiefe ${de(tief)} m`);
  if (vor.grenzbauGesperrt && randAnzahl) grenzen.push(nebenan.length ? `${de(GEBAEUDEABSTAND)} m Gebäudeabstand zum Haus ${nebenanText} (§§ 271 und 274 PBG)` : `${de(MINDESTABSTAND, 1)} m Grenzabstand, wo kein Haus auf der Grenze steht`);
  if (!randAnzahl) grenzen.push(`die Abstände im Hof (${bw.hof!.artikel})`);

  // Was die Lesart des Gerichts ausmacht, gegen dieselbe Variante mit den kantonalen Abständen gerechnet.
  const hofMehr = hofFrei && randAnzahl ? randEinfach - mitFeld({ ohneKantonalenAbstand: false }) : 0;
  const rueckwandAufGrenze = hofMehr >= 5 ? koerper.slice(0, randAnzahl).reduce((t, k) => t + kanten(k.geschosse.find(g => g.art === 'voll')!.umriss).filter(e => {
    const m: Punkt = [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2];
    return leer.grenze.some(g => g.art === 'nachbar' && /hofseitig/.test(g.grund) && abstandPunktStrecke(m, g.a, g.b) < ANSTOSS);
  }).reduce((s, e) => s + e.laenge, 0), 0) : 0;
  const hofSatzKurz = hofMehr >= 5 ? `«Maximal» rechnet hofseitig ohne kantonalen Abstand, nur bis zur Parallele in 12 m. So entschied das Verwaltungsgericht für das Gebiet b der Quartiererhaltungszone I (VB.2003.00340 vom 3. Dezember 2003, E. 4.2 und 4.3: «einen bewussten Ausschluss»; c und d sind gleich geregelt), aber zur früheren Bauordnung; der Satz zur Parallele steht noch gleich da. Das Bauamt muss es bestätigen: sonst sind es ${de(hofMehr)} m² weniger innerhalb der Aussenwand.${rueckwandAufGrenze > 0.5 ? ` Auf ${de(rueckwandAufGrenze, 1)} m steht die Rückwand auf der Grenze: Fenster dort brauchen die Zustimmung des Nachbarn (§ 289 PBG).` : ''}` : null;
  const hofSatz = hofSatzKurz && `Mit dem Bauamt klären (Art. 24g Abs. 5 lit. b BZO, § 270 PBG): ${hofSatzKurz}`;
  if (hofSatzKurz) klaeren.push({ titel: 'Hofseitig kein kantonaler Abstand', artikel: 'Art. 24g Abs. 5 lit. b BZO, § 270 PBG; VB.2003.00340', m2: hofMehr, wenn: 'weniger', satz: hofSatzKurz });

  const annahmen: Annahme[] = [
    ...(hofSatz ? [{ titel: 'Abstand im Hof', wert: `keiner bis zur Parallele in 12 m; mit den kantonalen Abständen ${de(hofMehr)} m² weniger`, herkunft: { art: 'annahme' as const, quelle: 'Annahme nach VB.2003.00340, E. 4.2 und 4.3 (zur früheren Bauordnung) und Art. 24g Abs. 5 lit. b BZO: vom Bauamt zu bestätigen', url: 'https://entscheidsuche.ch/docs/ZH_Verwaltungsgericht/ZH_VG_001_-VB-2003-00340_03-12-2003.html' } }] : []),
    ...(vor.nachbarhaeuser.some(x => !x.angebaut && x.verlangt(0) > 0) ? [{ titel: 'Gebäudeabstand', wert: vor.nachbarhaeuser.filter(x => !x.angebaut && x.verlangt(0) > 0).map(x => `${de(x.verlangt(0), 1)} m zum ${x.neben ? 'Nebengebäude' : 'Haus'} auf ${x.nachbar ?? 'der Nachbarparzelle'} (${de(x.zurGrenze, 2)} m von der Grenze)`).join('; '), herkunft: amtlich('§§ 271, 274 und 287 lit. a PBG; Häuser aus der Bodenbedeckung der Amtlichen Vermessung') }] : []),
    { titel: 'Geschosshöhe', wert: `${de(l0.gh, 2)} m von Boden zu Boden${egHoeher ? `, Erdgeschoss ${de(l0.eg, 2)} m` : ''}${l0.dach ? `, Dachgeschosse ${de(SCHRAEG.geschoss, 2)} m` : ''}`, herkunft: annahme(`Annahme nach dem «Modell zur Berechnung der maximal zulässigen Geschossfläche» des Kantons Zürich (Dezember 2021): Wohnen 2.70 bis 3.30 m${egHoeher ? '; Art. 24cbis Abs. 5 BZO verlangt bei einem Wohnanteil unter 90 % ein «deutlich» höheres Erdgeschoss, ohne Mass' : ''}`) },
    { titel: 'Aussenwand', wert: `${de(a.wand * 100)} cm`, herkunft: annahme('Annahme nach dem Modell des Kantons Zürich: Wandstärke 0.4 m') },
    { titel: 'Tiefe der Häuser', wert: `höchstens ${de(tief)} m`, herkunft: rechtT.bauweise!.bautiefe?.herkunft ?? annahme('Annahme der Volumenstudie') },
    { titel: 'Grundriss der Häuser', wert: `gerade Fassaden (höchstens ${reich ? `${KANTEN_REICH}, weil ein Haus mit ${KANTEN_MAX} mehr als ein Zehntel der Hülle verschenkte` : KANTEN_MAX}, keine kürzer als ${de(KANTE_AB, 1)} m), Vollgeschosse deckungsgleich oder mit ${reich ? 'höchstens zwei Rücksprüngen' : 'einem Rücksprung'} ab 1.2 m, immer innerhalb der Hülle`, herkunft: annahme('Annahme der Volumenstudie: ein baubares Haus statt der Hülle') },
    ...(huelle ? [{ titel: 'Zulässige Hülle', wert: `${de(huelle.innen)} m² innerhalb der Aussenwand, theoretisch: jedes Geschoss bis an jeden Knick der Abstände; das Haus hat ${de((1 - innen / huelle.innen) * 100, 1)} % weniger`, herkunft: { art: 'berechnet' as const, quelle: `berechnet; § 260 Abs. 2 und § 270 ${PBG_ALT}: seitlich gegliederte Gebäude für jeden Teil getrennt` } }] : []),
    { titel: 'Hauptnutzfläche', wert: `${de(a.hnfFaktor * 100)} % der Fläche innerhalb der Aussenwand`, herkunft: annahme('Annahme von Julian, wie in CALC; in vier Studienaufträgen in Kloten 74 bis 77 % der Geschossfläche') },
    { titel: 'Bauflucht', wert: bw.typ === 'QII' ? `auf der Baulinie, ohne Baulinie ${de(recht.strasse.wert, 1)} m hinter der Strasse (Strassenabstandslinie)` : 'auf der Baulinie, ohne Baulinie an der Strassengrenze; die vorherrschende Flucht der Nachbarhäuser ist nicht gemessen', herkunft: annahme(`Annahme der Volumenstudie; ${bw.aufFlucht.quelle}`) },
  ];
  if (hBau != null) annahmen.push({ titel: 'Gebäudehöhe aus den Baulinien', wert: `${de(hBau, 2)} m: ${de(bauAbstand!, 2)} m Abstand der Verkehrsbaulinien mal 10/9${Number.isFinite(hZone) ? `; die Zone lässt ${de(hZone, 1)} m zu, das geringere Mass gilt` : ''}`, herkunft: amtlich(`§ 278 Abs. 1 und § 279 Abs. 2 ${PBG_ALT}; Baulinien im ÖREB-Kataster`) });
  if (hBau != null) annahmen.push({ titel: 'Höhe ab der Strasse', wert: 'gemessen ab dem Gelände an der Strassenfassade; massgebend ist die Niveaulinie der Baulinie, sie ist nicht geladen', herkunft: annahme(`Annahme der Volumenstudie; § 280 Abs. 2 ${PBG_ALT}`) });
  if (l0.dach) {
    annahmen.push({ titel: 'Schrägdach', wert: `45° ab ${de(l0.dach.traufe, 2)} m, oben waagrecht auf ${de(l0.dach.oben, 2)} m über dem Erdgeschossboden; Kniestock 0.90 m, gemessen 0.40 m hinter der Fassade`, herkunft: amtlich(`§ 275 Abs. 2 und § 281 Abs. 1 ${PBG_ALT}; Firsthöhe ${de(recht.dachhoehe?.wert ?? 0, 1)} m nach Zonenplan`) });
    annahmen.push({ titel: 'Fläche unter dem Schrägdach', wert: `gezählt ab ${de(SCHRAEG.gezaehltAb, 2)} m lichter Höhe; Dach ${de(SCHRAEG.dach * 100)} cm stark; mindestens die Hälfte mit ${de(SCHRAEG.licht, 2)} m`, herkunft: annahme(`Annahme; § 304 Abs. 3 ${PBG_ALT} verlangt 2.40 m über der halben Bodenfläche. Unter 1.50 m rechnet auch die Richtlinie «Wohnungsbau hindernisfrei – anpassbar» nicht an`) });
  } else if (l0.dachText === 'attika') annahmen.push({ titel: 'Attika', wert: `an den Traufseiten ${de(l0.ruecksprung, 2)} m zurück: Profil unter 45°, angelegt ${de(Math.max(0, l0.gh - l0.ruecksprung), 2)} m über dem Boden des Attikas`, herkunft: amtlich('BZO Stadt Zürich, Art. 7a Abs. 1 (S. 11)') });
  if (l0.aufbauten) annahmen.push({ titel: l0.dach ? 'Lukarnen' : 'Dachaufbauten', wert: `auf einem Drittel der Traufseiten bis an die Fassade: ${de(l0.aufbauten)} m²`, herkunft: amtlich(`§ 292 ${PBG_ALT}${l0.dach ? '; nur im ersten Dachgeschoss, BZO Stadt Zürich Art. 24d Abs. 2 (S. 24)' : ''}`) });
  if (n < N) annahmen.unshift({ titel: 'Vollgeschosse', wert: grenzen[0], herkunft: { art: 'berechnet', quelle: 'berechnet aus Hülle und Baufeld' } });

  // ---- Reserven: jede für sich gerechnet, gegen dieselbe Variante. Sie zählen nirgends mit und addieren sich nicht einfach.
  const randInnen = randEinfach;
  grenzbauReserven(randInnen);
  if (vor.gassen.length) {
    const g = vor.gassen.map(x => `${x.weg ? 'der Weg' : 'die Gasse'}${x.nachbar ? ` ${x.nachbar}` : ''} (${de(x.breite, 1)} m breit, ${de(x.laenge)} m Front)`).join(' und ');
    reserve('strasse', 'Gasse als Strasse', mitFeld({ gasseAlsStrasse: true }, { ab: randInnen }) - randInnen, `${bw.typ === 'QI' ? 'Art. 24g Abs. 1' : bw.typ === 'QII' ? 'Art. 24l Abs. 2' : 'Art. 24o Abs. 1'} BZO, § 265 PBG`,
      x => `${g} hat keine Baulinie und ist nicht als «Strasse oder Platz» belegt; gerechnet ist dort nur ein Weg mit ${de(recht.weg.wert, 1)} m Abstand. Gälte ${vor.gassen.length === 1 ? (vor.gassen[0].weg ? 'er' : 'sie') : 'das'} als Strasse, käme von dort eine zweite Bautiefe dazu: ${x} mehr innerhalb der Aussenwand`);
  }
  if (bw.typ === 'QI' && bw.gebiet && bw.gebiet !== 'a' && randAnzahl && !hofFrei) {
    reserve('abstand', 'Ohne kantonalen Abstand im Hof', mitFeld({ ohneKantonalenAbstand: true }, { ab: randInnen }) - randInnen, 'Art. 24g Abs. 5 lit. b BZO, § 270 PBG',
      x => `im Gebiet ${bw.gebiet} «darf bis auf die in 12 m Abstand verlaufende Parallele» gebaut werden, die kantonalen Abstände nennt nur das Gebiet a. «Realistisch» hält sie trotzdem ein, auch den Gebäudeabstand zu Häusern im Hof. Das Verwaltungsgericht verlangte sie im Gebiet b nicht (VB.2003.00340, E. 4.2 und 4.3), zur früheren Bauordnung: ohne sie sind es ${x} mehr innerhalb der Aussenwand. Die Variante «Maximal» rechnet so`);
  }
  if (loesungen.slice(0, randAnzahl).some(l => l.dach)) {
    reserve('dach', 'Steileres Dach', mitFeld(undefined, { steil: true, ab: randInnen }) - randInnen, `§ 281 Abs. 2 ${PBG_ALT}`,
      x => `das Dachprofil unter 45° darf ab der vollen Gebäudehöhe beginnen, wenn das Dach unten steiler ist (Mansarde): ${x} mehr unter dem Dach. Ob sich diese Dachform einordnet, entscheidet die Baubehörde (§ 238 PBG, Art. 24d Abs. 1 BZO)`);
  }
  // Erker: 1.5 m auf einem Drittel der Strassenfassade, vom 1. Obergeschoss an (darunter 3 m Abstand zum Strassenraum).
  const strassenseiten = koerper.slice(0, randAnzahl).map(k => {
    const voll = k.geschosse.filter(g => g.art === 'voll');
    const front = kanten(voll[0].umriss).filter(e => vor.hinterFlucht([(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2]) < 0.3).reduce((t, e) => t + e.laenge, 0);
    return { front, og: voll.length - 1 };
  });
  reserve('erker', 'Erker zur Strasse', strassenseiten.reduce((t, x) => t + (x.front / 3) * 1.5 * x.og, 0), `${bw.typ === 'QI' ? 'Art. 24g Abs. 4' : bw.typ === 'QII' ? 'Art. 24l Abs. 4' : 'Art. 24o Abs. 6'} BZO, § 100 ${PBG_ALT}`,
    x => `Erker und Balkone dürfen auf einem Drittel der Fassade ${de(1.5, 1)} m vorspringen: bei ${de(strassenseiten.reduce((t, y) => t + y.front, 0), 1)} m Strassenfassade in den Obergeschossen bis ${x} Geschossfläche. Wo das Haus auf der Strassengrenze steht, ragen sie über den Boden der Strasse; welche Zustimmung das braucht, ist nicht geprüft`);
  // Die Höhe aus den Baulinien gilt nur 15 m tief; dahinter die der Zone. Gerechnet ist sie für das ganze Haus.
  if (hBau != null && hBau < hZone && tief > 15 && randAnzahl) {
    const vorn15 = vor.bisTiefe(15);
    const mehr = koerper.slice(0, randAnzahl).reduce((t, k, i) => {
      const l = loesungen[i], oben = k.geschosse.filter(g => g.art === 'voll').at(-1)!;
      const dahinter = ohne([[oben.umriss]], vorn15).filter(v => groesstesRechteck([v], hauptrichtungen(v[0])[0]?.richtung ?? 0, 60, 60, SCHRAEG.mindestBreite));
      return t + flaecheMass(dahinter) * Math.max(0, Math.min(N - vgZahl(l), Math.floor((hZone - oben.bis + 1e-6) / l.gh)));
    }, 0);
    reserve('tiefe', 'Höher hinter 15 m Tiefe', mehr, `§ 278 Abs. 2 ${PBG_ALT}`,
      x => `die Gebäudehöhe aus den Baulinien (${de(hBau, 1)} m) gilt nur bis 15 m Tiefe, dahinter die ${de(hZone, 1)} m der Zone. Gerechnet ist sie für das ganze Haus; hinten wären es bis ${x} Geschossfläche mehr`);
  }
  if (mitUnten && randAnzahl) {
    // Der Erdgeschossboden rückt dafür hinauf, das kostet oben Höhe: gerechnet ist, was unter dem Strich bleibt.
    const zusatz = mitFeld(undefined, { unter: true, ab: randInnen }) - randInnen;
    const hofRinge = koerper.slice(randAnzahl).map(k => k.geschosse[0].umriss);
    let frei: number | null = 0, boeden = 0;
    stuecke.forEach(x => {
      const u = randLoesen(vor, feldBei, x, { unter: true }), eg = u.l?.geschosse.find(g => g.art === 'voll');
      if (!eg) return;
      boeden += eg.innen;
      const ks = traufenUndGiebel(eg.umriss, feldBei(12).grenze);
      for (const e of ks) {
        if (e.giebel) continue;
        const n = Math.max(1, Math.round(e.laenge));
        for (let i = 0; i < n; i++) {
          const p: Punkt = [e.a[0] + ((e.b[0] - e.a[0]) * (i + 0.5)) / n, e.a[1] + ((e.b[1] - e.a[1]) * (i + 0.5)) / n];
          // Strassenseitig nur untergeordnete Fenster; wo das Hofgebäude angebaut ist, gar keine.
          if (vor.hinterFlucht(p) < 0.3 || hofRinge.some(r => kanten(r).some(k => abstandPunktStrecke(p, k.a, k.b) < 0.3))) continue;
          const unten = boden(p);
          if (u.kote == null || unten == null) { frei = null; continue; }
          // Bis unter die Decke über dem Untergeschoss (30 cm), höchstens die lichte Höhe.
          if (frei != null) frei += (e.laenge / n) * Math.max(0, Math.min(SCHRAEG.licht, u.kote - 0.3 - unten));
        }
      }
    });
    reserve('untergeschoss', 'Wohnräume im Untergeschoss', zusatz, '§ 302 Abs. 2 PBG, Art. 24cbis Abs. 1 und 3 BZO',
      x => `ein Untergeschoss mit Wohnräumen (die Zone zählt eines an) brächte ${x} mehr innerhalb der Aussenwand, rund ${de(zusatz * a.hnfFaktor)} m² Hauptnutzfläche. Es braucht Fenster über dem Erdreich, mindestens einen Zehntel der Bodenfläche, also rund ${de((boeden * a.hnfFaktor) / 10)} m²; ${frei == null ? 'wie viel Fassade frei liegt, ist ohne Gelände nicht gerechnet' : `hofseitig liegen bei einem Erdgeschossboden 1 m über dem Gelände höchstens ${de(frei)} m² Fassade frei`}, strassenseitig ist nur eine untergeordnete Befensterung zulässig. Die Belichtung ist nicht nachgewiesen`);
  }

  const pruefen: string[] = [
    `Ausnützung als Ergebnis: ${de(erreicht)} m² anrechenbare Fläche in den Vollgeschossen auf ${de(Fz)} m² Land (${de(azErgebnis * 100)} %); keine Grenze, die Zone nennt keine Ziffer.`,
    `Was die Fläche begrenzt: ${grenzen.join('; ')}.`,
  ];
  if (hofSatz) pruefen.push(hofSatz);
  /** Eine Frage, die in der kurzen Liste und ausführlich unter «Noch zu prüfen» steht. */
  const frage = (titel: string, artikel: string, m2: number | null, wenn: Klaerung['wenn'], satz: string) => { klaeren.push({ titel, artikel, m2, wenn, satz }); pruefen.push(`Mit dem Bauamt klären (${artikel}): ${satz}.`); };
  if (mitZustimmung) pruefen.push(`Mit dem Bauamt klären (${klaeren[0].artikel}): ${klaeren[0].satz}.`);
  if (bw.typ === 'QII' && randAnzahl && vor.strassenfront < FRONT_AB) frage('Hauptgebäude mit schmaler Strassenfront', 'Art. 24l Abs. 2 und 3 BZO', randSumme, 'weniger', `die Parzelle hat nur ${de(vor.strassenfront, 1)} m eigene Strassenfront; gerechnet ist die Bautiefe von 16 m von dort. Zählt das Bauamt das Haus als in zweiter Reihe, steht hier kein Neubau`);
  pruefen.push(...reserven.map(x => x.satz));
  if (l0.dachText === 'schraeg2') klaeren.push({ titel: 'Zwei Dachgeschosse unter abgeschnittenem Dach', artikel: '§§ 238 und 281 Abs. 1 PBG, Art. 24e BZO', m2: l0.geschosse.filter(g => g.unterDach).at(-1)!.innen, wenn: 'weniger', satz: 'das Schrägdach ist oben waagrecht abgeschnitten, damit zwei Dachgeschosse mit 2.40 m Raumhöhe Platz haben; ob sich diese Dachform einordnet, entscheidet die Baubehörde' });
  if (l0.dachText === 'schraeg2') pruefen.push('Mit dem Bauamt klären: das Schrägdach ist oben waagrecht abgeschnitten, damit unter der Firsthöhe zwei Dachgeschosse mit 2.40 m Raumhöhe Platz haben (§ 281 Abs. 1 PBG begrenzt oben mit einer waagrechten Ebene; ob diese Dachform sich einordnet, entscheidet die Baubehörde, § 238 PBG, Art. 24e BZO). Im zweiten Dachgeschoss sind nur Dachflächenfenster bis zu einem Achtel der Bodenfläche erlaubt (Art. 24d Abs. 3), verlangt ist ein Zehntel (§ 302 Abs. 2 PBG).');
  if (egHoeher) klaeren.push({ titel: 'Höheres Erdgeschoss', artikel: 'Art. 24cbis Abs. 5 BZO', m2: null, wenn: null, satz: `der Wohnanteil liegt unter 90 %, verlangt ist eine «deutlich grössere» Höhe ohne Mass; gerechnet sind ${de(EG_HOEHER, 2)} m mehr` });
  if (egHoeher) pruefen.push(`Mit dem Bauamt klären: der Wohnanteil liegt unter 90 %, das Erdgeschoss muss «mit einer deutlich grösseren Höhe» gebaut werden (Art. 24cbis Abs. 5, S. 24); gerechnet sind ${de(EG_HOEHER, 2)} m mehr als bei den anderen Geschossen.`);
  if (hBau == null && leer.grenze.some(g => g.baulinie)) pruefen.push('Die Gebäudehöhe aus dem Abstand der Verkehrsbaulinien (§§ 278 und 279 PBG in der Fassung bis 28. Februar 2017) ist nicht geprüft: gegenüber ist keine Baulinie gefunden.');
  if (hofText && koerper.some((k, i) => k.hofgebaeude && loesungen[i] && koerper.slice(0, randAnzahl).some(o => k.geschosse[0].umriss.some(p => kanten(o.geschosse.find(g => g.art === 'voll')!.umriss).some(e => abstandPunktStrecke(p, e.a, e.b) < 0.3))))) pruefen.push(`Das Hofgebäude ist an die Rückwand angebaut (zulässig nach ${bw.hof!.artikel}): die Räume dahinter haben in seinen Geschossen nur Fenster zur Strasse.`);
  pruefen.push(...hangSaetze);
  if (ueberTiefstem >= 0.5) pruefen.push(`Am Haus fällt das Gelände bis ${de(ueberTiefstem, 1)} m unter den Erdgeschossboden: diese Höhe ist von der Gebäudehöhe abgezogen (§ 280 Abs. 1 PBG).`);
  if (maximal && !hofText && bw.hof) pruefen.push(`Hinter der Bautiefe hat zwischen den Abständen kein Hofgebäude Platz (${bw.hof.artikel}).`);
  if (!mitHof && bw.hof) pruefen.push(`Hofgebäude (${bw.hof.artikel}) rechnet nur die Variante «Maximal».`);
  // Ersatzneubau gegen Bestand: Gebäude auf der Parzelle aus der Vermessung, Geschosse aus dem Gebäuderegister.
  const bestand = lage.boden.filter(b => b.art === 'gebaeude').map(b => gemeinsam(lage.parzelle.umriss, b.umriss)).filter(f => flaecheMass(f) > 5);
  if (bestand.length) {
    const reg = (lage.register ?? []).filter(g => enthaelt(lage.parzelle.umriss, g.punkt));
    const gs = reg.length ? Math.max(...reg.map(g => g.geschosse ?? 0)) : 0;
    const fl = bestand.reduce((s, x) => s + flaecheMass(x), 0);
    pruefen.push(gs > 0
      ? `Bestand: ${de(fl)} m² überbaut, ${de(gs)} Geschosse laut Gebäuderegister, höchstens ${de(fl * gs)} m² Geschossfläche (die Geschosse des höchsten Gebäudes auf der ganzen Fläche); der Ersatzneubau hat ${de(gf)} m² (${de((gf / (fl * gs)) * 100)} %).`
      : `Bestand: ${de(fl)} m² überbaut; die Geschosse nennt das Gebäuderegister nicht.`);
    // Art. 24g Abs. 5 lit. c (QI) und Art. 24l Abs. 5 (QII): was über die Baubegrenzung steht, darf in gleicher Grundfläche ersetzt werden.
    const drueber = bestand.reduce((s, x) => s + flaecheMass(gemeinsam(x, hof)), 0);
    if (drueber > 5 && bw.typ !== 'QIII') klaeren.push({ titel: 'Ersatzbau im bisherigen Kubus', artikel: bw.typ === 'QI' ? 'Art. 24g Abs. 5 lit. c BZO' : 'Art. 24l Abs. 5 BZO', m2: null, wenn: null, satz: `${de(drueber)} m² des Bestands stehen hinter der Bautiefe; ein bestehendes Haus (Stichtag 1. Januar 1999) darf in gleicher Grundfläche, Geschossigkeit und gleichem Kubus ersetzt werden. Nicht gerechnet` });
    if (drueber > 5 && bw.typ !== 'QIII') pruefen.push(`Mit dem Bauamt klären: ${de(drueber)} m² des Bestands stehen hinter der Bautiefe. Ein bestehendes ${bw.typ === 'QI' ? 'Randgebäude' : 'Hauptgebäude'} (Stichtag 1. Januar 1999) darf mit gleicher Grundfläche, Geschossigkeit und gleichem Kubus ersetzt werden (${bw.typ === 'QI' ? 'Art. 24g Abs. 5 lit. c, S. 26' : 'Art. 24l Abs. 5, S. 28'}); das ist nicht gerechnet.`);
  }

  const satz = mitZustimmung ? `${satzBasis} Nur mit Zustimmung der Eigentümerschaft von ${zust.map(z => `Parzelle ${z.parzelle ?? 'nebenan'}`).join(' und ')}; ohne sie ${ohneZ ? `sind es ${de(innen - ohneZ)} m² weniger innerhalb der Aussenwand` : 'steht hier kein Neubau'}.` : hofSatz ? `${satzBasis} Hofseitig ohne kantonalen Abstand (VB.2003.00340, zur früheren Bauordnung): das Bauamt muss es bestätigen.` : satzBasis;
  // Gemessen am fertigen Haus: von seinem Erdgeschoss bis zu jedem Haus nebenan.
  const nebenHaeuser = vor.nachbarhaeuser.map((x, nr) => {
    const ks = x.umriss.flatMap(v => kanten(v[0]));
    const es = koerper.flatMap(k => kanten(k.geschosse.find(g => g.art === 'voll')!.umriss));
    let gemessen = Infinity, strecke: [Punkt, Punkt] | undefined;
    for (const e of es) for (const q of ks) {
      const d = abstandStrecken(e.a, e.b, q.a, q.b);
      if (d < gemessen - 1e-9) { gemessen = d; strecke = kuerzeste(e, q); }
    }
    // Oben zählt die Mehrhöhe: am obersten Vollgeschoss des Hauses, das ihm am nächsten steht.
    const oben = koerper.slice(0, randAnzahl).map(k => {
      const g = k.geschosse.filter(q => q.art === 'voll').at(-1)!, verlangt = x.verlangt(k.hoehe + ueberTiefstem);
      return { verlangt, gemessen: Math.min(...kanten(g.umriss).flatMap(e => ks.map(q => abstandStrecken(e.a, e.b, q.a, q.b)))) };
    }).sort((p, q) => p.gemessen - q.gemessen)[0];
    // «Angebaut» heisst: ein Stück der Fassade steht an der Wand des Nachbarhauses, gemessen auf mindestens einem Meter. An Q12 endet
    // «Realistisch» vorher, 1.88 m daneben, und trotzdem stand da «angebaut an das Haus auf N1213» (Gegenprüfung vom 25. Dezember 2026).
    const anliegend = !x.angebaut ? 0 : es.reduce((t, e) => { const n = Math.max(1, Math.ceil(e.laenge / 0.25)); return t + (Array.from({ length: n }, (_, i): Punkt => [e.a[0] + ((e.b[0] - e.a[0]) * (i + 0.5)) / n, e.a[1] + ((e.b[1] - e.a[1]) * (i + 0.5)) / n]).filter(p => ks.some(q => abstandPunktStrecke(p, q.a, q.b) < ANSTOSS)).length * e.laenge) / n; }, 0);
    const angebaut = x.angebaut && anliegend >= 1;
    return { nachbar: x.nachbar, zurGrenze: x.zurGrenze, angebaut, ...(x.angebaut && !angebaut ? { daneben: true as const } : {}), neben: x.neben, seitlich: x.seitlich, verlangt: x.verlangt(0), gemessen, strecke,
      ...(oben && oben.verlangt > x.verlangt(0) + 0.01 ? { oben } : {}), ...(ohneVor ? { ohneZustimmung: ohneVor.nachbarhaeuser[nr]?.verlangt(0) ?? x.verlangt(0) } : {}) };
  });
  // Dazu jedes übrige Haus, dem der Neubau näher als 7.5 m kommt (Brandschutz): jenseits einer Gasse oder etwas weiter von der Grenze.
  const messen = (f: Flaeche) => {
    const ks = f.flatMap(v => kanten(v[0])); let gemessen = Infinity, strecke: [Punkt, Punkt] | undefined;
    for (const e of koerper.flatMap(k => kanten(k.geschosse.find(g => g.art === 'voll')!.umriss))) for (const q of ks) { const d = abstandStrecken(e.a, e.b, q.a, q.b); if (d < gemessen - 1e-9) { gemessen = d; strecke = kuerzeste(e, q); } }
    return { gemessen, strecke };
  };
  const nachbarhaeuser: NonNullable<Variante['nachbarhaeuser']> = [...nebenHaeuser, ...vor.weitere.map(x => ({ nachbar: x.nachbar, zurGrenze: x.zurGrenze, angebaut: false, neben: x.neben, seitlich: false, verlangt: 0, ...messen(x.umriss), ...(x.strasse ? { strasse: x.strasse } : {}) })).filter(x => x.gemessen < BRANDSCHUTZ.eine)];
  // § 272 PBG nimmt nur den Raum aus, den Verkehrsbaulinien sichern. Ohne sie ist offen, ob über die Strasse 7 m gelten.
  const ueberStrasse = nachbarhaeuser.filter(h => h.strasse === 'ohne' && !h.neben && h.gemessen < GEBAEUDEABSTAND - 0.03);
  const aufGrenze = [...new Set(feldBei(12).grenze.filter(g => g.art === 'nachbar' && g.abstand === 0 && koerper.slice(0, randAnzahl).some(k => {
    const u = k.geschosse.find(x => x.art === 'voll')!.umriss, m: Punkt = [(g.a[0] + g.b[0]) / 2, (g.a[1] + g.b[1]) / 2];
    return kanten(u).some(e => abstandPunktStrecke(m, e.a, e.b) < ANSTOSS);
  })).map(g => g.nachbar ?? 'Nachbar'))];

  // Wie nah das Haus den Grenzen kommt, auf denen es nicht steht: gemessen, nicht aus der Regel abgeleitet.
  const jeGrenze = new Map<string | null, { gemessen: number; frei: boolean }>();
  const wandErde = koerper.flatMap(k => kanten(k.geschosse.find(g => g.art === 'voll')!.umriss));
  for (const g of feldBei(12).grenze) {
    if (g.art !== 'nachbar' || aufGrenze.includes(g.nachbar ?? 'Nachbar')) continue;
    const d = Math.min(...wandErde.map(e => abstandStrecken(e.a, e.b, g.a, g.b))), z = jeGrenze.get(g.nachbar);
    if (!z || d < z.gemessen - 1e-9) jeGrenze.set(g.nachbar, { gemessen: d, frei: g.abstand === 0 });
  }
  const zurGrenze = [...jeGrenze].map(([nachbar, x]) => ({ nachbar, ...x })).sort((x, y) => x.gemessen - y.gemessen);

  // ---- Brandschutz: der Abstand zu Häusern nebenan, wo das Baurecht weniger zulässt als die Brandschutzrichtlinie.
  // Auch zu einem Haus, das auf derselben Grenze steht, aber erst hinter dem Neubau beginnt (N1213: 1.86 m).
  const danebenFrei = (h: (typeof nachbarhaeuser)[number]) => !h.neben && (!h.angebaut || h.gemessen > 0.3);
  const zuNah = nachbarhaeuser.filter(h => danebenFrei(h) && h.gemessen < BRANDSCHUTZ.nichtBrennbar - 0.03);
  if (zuNah.length) frage('Brandschutzabstand', BRANDSCHUTZ.quelle, null, null, `${zuNah.map(h => `${de(h.gemessen, 2)} m zum Haus auf ${h.nachbar ?? 'der Nachbarparzelle'}${h.strasse ? ' jenseits der Strasse' : ''}`).join(', ')}: verlangt sind zwischen Häusern ${de(BRANDSCHUTZ.nichtBrennbar)} m, wenn beide Aussenwände aussen nicht brennen, ${de(BRANDSCHUTZ.eine, 1)} m, wenn eine, ${de(BRANDSCHUTZ.beide)} m, wenn beide aussen brennbar sind. Darunter gelten erhöhte Anforderungen an die Aussenwände: mit der Feuerpolizei klären`);
  if (ueberStrasse.length) frage('Gebäudeabstand über die Strasse', '§§ 271 und 272 PBG', null, null, `${ueberStrasse.map(h => `${de(h.gemessen, 2)} m zum Haus auf ${h.nachbar ?? 'der Parzelle gegenüber'}`).join(', ')}, dazwischen liegt eine Strasse ohne Verkehrsbaulinie. Kein Gebäudeabstand gilt nur über den Raum, den «Verkehrsbaulinien oder sie ersetzende Baubegrenzungslinien» sichern; gerechnet ist hier keiner, weil das Haus auf der Bauflucht steht. Ob das Bauamt ${de(GEBAEUDEABSTAND)} m verlangt, ist offen`);
  const daneben = nachbarhaeuser.filter(h => h.daneben && h.gemessen < GEBAEUDEABSTAND - 0.03);
  if (daneben.length) frage('Haus auf derselben Grenze, an das nicht angebaut ist', '§§ 271 und 287 lit. a PBG', null, null, `${daneben.map(h => `${de(h.gemessen, 2)} m zum Haus auf ${h.nachbar ?? 'der Nachbarparzelle'}`).join(', ')}: es steht auf derselben Grenze, beginnt aber erst neben oder hinter dem Neubau. Angebaut ist der Neubau dort nicht; ob das Bauamt ${de(GEBAEUDEABSTAND)} m Gebäudeabstand oder den Anschluss verlangt, ist offen`);
  const zuNahHolz = nachbarhaeuser.filter(h => danebenFrei(h) && h.gemessen < BRANDSCHUTZ.eine - 0.03);
  if (!zuNah.length && zuNahHolz.length) pruefen.push(`Brandschutz: zum Haus auf ${[...new Set(zuNahHolz.map(h => h.nachbar ?? 'der Nachbarparzelle'))].join(' und ')} sind es weniger als ${de(BRANDSCHUTZ.eine, 1)} m; das genügt nur, wenn beide Aussenwände aussen nicht brennen (${BRANDSCHUTZ.quelle}).`);
  if (bw.typ === 'QIII' && aufGrenze.length) klaeren.push({ titel: `Zusammenbauen an ${aufGrenze.join(' und ')}`, artikel: 'Art. 24o Abs. 4 BZO', m2: null, wenn: null, satz: `in den Bereichen der Ergänzungspläne darf nur zusammengebaut werden, wenn beide Gebäude gleichzeitig entstehen; gerechnet ist ${nachbarhaeuser.some(h => h.angebaut && aufGrenze.includes(h.nachbar ?? 'Nachbar')) ? 'der Anbau an das Haus, das schon auf der Grenze steht' : 'der Bau auf die Grenze'}` });
  if (bw.typ === 'QII' && aufGrenze.length && !mitZustimmung) klaeren.push({ titel: `Profil des Hauses auf ${aufGrenze.join(' und ')}`, artikel: 'Art. 7 Abs. 2 BZO', m2: null, wenn: null, satz: 'ohne Zustimmung darf nur innerhalb des bestehenden Profils angebaut werden; seine Höhe ist geschätzt (Geschosse im Gebäuderegister mal 3 m)' });
  // Ein Hofgebäude braucht einen Weg von der Strasse. Ohne eigene Front ist er nicht belegt: dann ist das ganze Haus offen (Q01, Z018).
  const hofM2 = loesungen.slice(randAnzahl).reduce((t, l) => t + l.innen, 0);
  const PBG237 = '«Genügende Zugänglichkeit bedingt in tatsächlicher Hinsicht eine der Art, Lage und Zweckbestimmung der Bauten oder Anlagen entsprechende Zufahrt für die Fahrzeuge der öffentlichen Dienste und der Benützer» (§ 237 Abs. 1 PBG)';
  let zugangOffen: Variante['zugangOffen'];
  if (hofM2 > 0 && !randAnzahl && !vor.anStrasse) {
    const st = lage.boden.filter(b => b.art === 'strasse' || b.art === 'trottoir'), ps = parzellen.flatMap(p => p.umriss.flatMap(v => kanten(v[0]))), ns = st.flatMap(b => b.umriss.flatMap(v => v.flatMap(r => kanten(r))));
    const strasse = ns.length ? Math.min(...ps.flatMap(p => ns.map(n => abstandStrecken(p.a, p.b, n.a, n.b)))) : null;
    zugangOffen = { strasse, m2: hofM2 };
    frage('Zugang zum Hofgebäude', '§§ 236 und 237 PBG', hofM2, 'weniger', `die Parzelle hat keine eigene Front an einer belegten Strasse${strasse != null && strasse > 0.5 ? `; die nächste liegt ${de(strasse, 1)} m entfernt` : ''}. ${PBG237}. Ob ein Wegrecht über die Nachbarparzellen besteht, steht im Grundbuch und ist nicht abgeklärt. Ohne gesicherten Zugang steht hier kein Neubau: ${de(hofM2)} m² innerhalb der Aussenwand`);
  } else if (hofM2 > 0) frage('Zugang zum Hofgebäude', '§§ 236 und 237 PBG', hofM2, 'weniger', `der Weg von der Strasse in den Hof ist nicht gezeichnet: neben dem Haus vorbei oder durch einen Durchgang im Erdgeschoss, der dort Fläche kostet. ${PBG237}`);
  klaeren.sort((x, y) => (y.m2 ?? -1) - (x.m2 ?? -1));

  const setzung = [...ort.saetze];
  plan.forEach((k, i) => { setzung.push(`${koerper.length > 1 ? `Haus ${'ABCDEFGH'[i]}` : 'Das Haus'}: ${grundrissAmOrt(hauptseiteFuer(k.richtung), ort, null).grund}.`); });
  const feld = feldBei(l0.traufe + ueberTiefstem);
  // Das Baufeld, das der Plan zeigt, gilt bis 12 m Höhe: darin liegt das Erdgeschoss; höher ist es an der Grenze kleiner.
  const feldUnten = feldBei(12);
  return {
    art, titel: VARIANTE_TITEL[art], satz, ort, setzung,
    parzellen: parzellen.map(p => p.nummer), grundstueckM2: F, baufeld: { ...feldUnten, grenze: feld.grenze }, koerper, planKoerper: plan, vollgeschosse: n,
    ziffer: { art: 'AZ', flaeche: Fz, zulaessig: erreicht, erreicht, huelle: true, bonus: 0, bonusText: null },
    begrenzt: 'baufeld', gf, innen, innenFrei: innen - erreicht, ...(huelle ? { huelle } : {}), hnf: innen * a.hnfFaktor, volumen, grundflaeche, annahmen, reserven, pruefen, nachbarhaeuser, aufGrenze, zurGrenze, klaeren, hofFrei: !!hofSatz, ...(zugangOffen ? { zugangOffen } : {}),
    ...(mitZustimmung ? { zustimmungen: zust, vorbehalt: `Nur mit Zustimmung der Eigentümerschaft von ${zust.map(zustimmungText).join(' und ')} und nur, wenn das Bauamt die wohnhygienischen und feuerpolizeilichen Verhältnisse bestätigt.${mitFuenf != null && zust.some(z => z.haus && z.haus.ist < BRANDSCHUTZ.nichtBrennbar) ? ` Verlangt es ${de(BRANDSCHUTZ.nichtBrennbar)} m zwischen den Häusern (Brandschutz), ${mitFuenf >= 5 ? `bleiben von ${de(innen - ohneZ)} m² mehr noch ${de(mitFuenf)} m²` : 'bleibt nichts mehr als «Realistisch»'}.` : ''}` } : {}),
  };
}
