/**
 * Die vier Ansichten eines Hauses (Nord, Ost, Süd, West), aus dem Grundriss
 * abgeleitet, wie sie ein Architekt 1:100 zeichnet: Geschosse mit
 * Deckenstirn, Fenster an ihrer Stelle im Grundriss (darum übereinander,
 * wo die Räume übereinander liegen), Brüstung, Loggien als Öffnung mit
 * Geländer, Attika mit seinem Rücksprung, Dachrand, Sockel und Gelände.
 *
 *   Fensterhöhen nach Raum (sprache.ts), Sturz 0.50 m unter der nächsten Decke
 *   (wie das 3D-Modell, gltf.ts); raumhohes Glas beginnt am Boden. Geländer 1.00 m (SIA 358, Ziff. 3.2.1: Schutzhöhe
 *   1.00 m). Dachrand 0.30 m über der obersten Decke, Sockel 0.30 m
 *   (Annahme). Das Gelände ist die Ebene aus ort.ts (`gelaendeAmHaus`), an
 *   jeder Ecke dieselbe Höhe in jeder Ansicht; die Wand reicht bis hinein.
 *
 * Koordinaten: u entlang der Fassade, wie man davor steht, von links nach
 * rechts (vor der Südfassade liegt Osten rechts); z Meter über dem
 * Erdgeschossboden, bei einer Figur dem ihres ersten Hauses.
 */
import { fundament } from './fundament';
import { DACHRAND } from './hoehe';
import { achsen, fugenVon } from './index';
import { gelaendeAmHaus, GRUBE, himmelsrichtung, mitGelaende, type Gelaende } from './ort';
import { erdarbeiten, tiefWo, type Erdarbeit } from './gelaende-neu';
import { dachmodell, dachNaehte, VORDACH_DACH, type DachArt, type Dachmodell } from './dach';
import { gruppenVon, versatzVon } from './sprache';
import { mauernImSchnitt, mauernVon, mitSpruengen, type MauerImSchnitt } from './stuetzmauer';
import { kniestockVon, LUKARNE } from './dachgeschoss';
import { STUETZE } from './balkonstuetzen';
import { gesimsUeber, kleidVon, oberKleid, type Kleid } from './kleid';
import { ringMass, gemeinsam, type Punkt } from '@/lib/architekt/geometrie';
import { zierVon, type Zier } from './zier';
import { terrassenGelaender } from './aussenplatz';
import { schwelleVon } from './eingang';
import type { Aussenplatz, Bauprojekt, Fenster, Haus, Seite } from './typen';

export const ANSICHT_QUELLE = {
  gelaender: 'SIA 358 Ziff. 3.2.1: Schutzhöhe von Geländern 1.00 m',
  annahme: 'Annahme: Fenster im Wohnen raumhoch vom Boden, im Zimmer raumhoch oder 1.40 m hoch je nach Oberfläche des Hauses, in Breiten von 0.90, 1.80, 2.70 und 3.60 m, Sturz 0.50 m unter der Decke, Dachrand und Sockel je 0.30 m',
  zeichnung: 'Fenster auf gemeinsamen Achsen, Storenblende 0.20 m im Sturz, Flügel bis 1.20 m, Glas 0.14 m tief in der Öffnung, Schatten unter 45°, Sockel 0.30 m über dem Gelände, Attika heller (zurückversetzt), Untergeschoss gestrichelt; Bäume und Figur 1.75 m als Massstab',
  eingang: 'Haustür 1.00 m (HFA-Richtlinie WHA), Vordach 2.40 m breit (Annahme); Treppenhausfenster über und unter dem Zwischenpodest als senkrechtes Band, an der Stirnseite am Geschosspodest, zwischen den Decken, ohne Storen; Wandstücke über 4 m ohne Öffnung mit einem flachen Feld (Annahme)',
};
const TUER = 1.0, TUER_H = 2.3;
/** Vordach über der Haustür: Breite, Tiefe, Unterkante über dem Boden, Dicke (Annahme); eine Quelle für Ansicht, Schnitt und Axonometrie. */
export const VORDACH = { breite: 2.4, tiefe: 1.2, unten: TUER_H + 0.25, dicke: 0.15 } as const;
/** Lukarne (dachgeschoss.ts): 1.40 m breit; alle zusammen höchstens ein Drittel der Fassadenlänge (Art. 8 Abs. 3 BZO
 * Stäfa im Wortlaut; anderswo übliche Regel der Bauordnungen für Dachaufbauten, Annahme bis zur gelesenen). */
export const LUKARNE_B = LUKARNE.breite, LUKARNE_H = LUKARNE.hoehe, LUKARNEN_ANTEIL = LUKARNE.anteil;

/**
 * Podestfenster: mitten in der halben Geschosshöhe über dem Podest, 0.20 m über dem Podest (innen Geländer 1.00 m),
 * der Sturz auf der Höhe aller Fenster, 0.50 m unter der nächsten Decke (Annahme). Bis zum 24. Dezember 0.15 m: es klebte an der Decke, höher als jeder Sturz.
 */
export const PODEST_UNTEN = 0.2, PODEST_OBEN = 0.5;
/** Platte des Balkons, Meter (Annahme). */
export const BALKON_PLATTE = 0.2;
const DECKE = 0.3, STURZ = 0.5, GELAENDER = 1.0;
export const STURZ_UNTER_DECKE = STURZ;
/** Unter- und Oberkante eines Fensters über dem Boden seines Geschosses: was feststeht, sonst Sturz und Fläche. Ansicht und Bauteile lesen nur hier. */
export function fensterHoehe(f: Pick<Fenster, 'a' | 'b' | 'flaeche' | 'unten' | 'oben'>, geschosshoehe: number): [number, number] {
  const oben = f.oben ?? geschosshoehe - STURZ;
  return [f.unten ?? Math.max(0, oben - f.flaeche / Math.max(0.01, Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]))), oben];
}
/** Storenkasten 0.20 m hoch im Sturz, Flügel höchstens 1.20 m breit, Sockel 0.30 m über dem Gelände (Annahmen wie oben). */
export const STOREN = 0.2, FLUEGEL = 1.2, SOCKEL = 0.3, FIGUR = 1.75;
/** Fenster, deren Mitten näher als so viel liegen, stehen auf einer Achse (höchstens so weit verschoben). */
const ACHSE_FANG = 0.3;
/** So weit links und rechts der Figur zeichnet die Ansicht das Gelände, Meter. */
export const ANSICHT_RAND = 7.5;
/** So weit vor der Fassade zeigt die Ansicht Stützmauern gestrichelt, Meter: so weit reicht die Böschung neben dem Haus (ort.ts, GRUBE). */
export const DAVOR_BIS = 3;
/** Steigung einer Aussentreppe (Annahme, wie im Treppenhaus höchstens 17.5 cm). */
const STUFE = 0.175;

export interface AnsichtRechteck { u0: number; u1: number; z0: number; z1: number; /** Fenster im Treppenhaus: ohne Storen. */ treppe?: boolean; /** Über der Küchenzeile, mit Brüstung (kueche.ts). */ kueche?: true; /** Treppenhausfenster an der Stirnseite: es liegt am Geschosspodest, auf der Höhe des Geschosses. */ geschosspodest?: boolean; /** Raumhohes Fenster bis zum Boden (sprache.ts). */ raumhoch?: boolean; /** Geländer 1.00 m davor: raumhoch, mehr als 1.00 m über dem Gelände und kein Balkon oder Sitzplatz davor. */ mitGelaender?: boolean; /** Fenstertür zum Aussenraum der Wohnung (aussenplatz.ts). */ tuer?: Aussenplatz['art']; /** Raum hinter dem Fenster. */ raum?: string }
export interface AnsichtGeschoss extends AnsichtRechteck { name: string; zurueck: boolean; /** Das oberste Geschoss unter dem Flachdach in eigenem Stoff (`oberKleid`), von jeder Seite. */ attika?: true; /** Keller ohne Wohnräume (volumen.ts, am Hang). */ keller?: boolean }
export interface Ansicht {
  seite: Seite;
  /** Index des Hauses in der Figur, dessen Fassade das ist. */
  haus?: number;
  /** «Süd» usw.: wohin die Fassade schaut. */
  richtung: string;
  breite: number;
  geschosse: AnsichtGeschoss[];
  fenster: AnsichtRechteck[];
  loggien: (AnsichtRechteck & { gelaender: number; /** Die Glastür in der Rückwand der Loggia. */ glas?: AnsichtRechteck })[];
  /** Balkone (aussenplatz.ts): von vorn die Platte (z0 bis z1) mit Geländer, von der Seite (`profil`) dieselbe Platte neben der Fassade. */
  balkone?: (AnsichtRechteck & { gelaender: number; profil?: boolean })[];
  /** Stützen unter Balkonen, die übereinander liegen, von vorn und von der Seite (balkonstuetzen.ts). */
  stuetzen?: AnsichtRechteck[];
  /** Sitzplätze vor dieser Fassade: Belag auf der Höhe des Bodens. */
  sitzplaetze?: AnsichtRechteck[];
  dach: number;
  /** Gelände an den beiden Enden der Fassade, Meter über dem EG-Boden. */
  gelaende: [number, number];
  /** Gemessenes Gelände entlang der Fassade, alle 0.25 m (u, z), mit den Ecken; ohne Messung läuft es gerade von Ecke zu Ecke. */
  boden?: [number, number][];
  /** Tiefster Punkt des Hauses (Untergeschoss). */
  unten: number;
  /** Erdgeschossboden dieses Hauses: 0, ausser es steht in seiner Figur tiefer (versetzte Geschosse am Hang). */
  eg: number;
  /** Bis hierher reicht die Wand mit ihrer Fundamentmauer (fundament.ts): nie über dem Gelände davor. */
  fuss: number;
  /** Das Gelände in der Ebene der vordersten Fassade, von 7.5 m links bis 7.5 m rechts der Figur (u, z), mit den Ecken aller Fassaden. */
  profil?: [number, number][];
  /** Das gewachsene Gelände in derselben Ebene, an denselben Stellen, und wie viel davon abgegraben oder aufgeschüttet ist. */
  gewachsen?: [number, number][];
  erdarbeit?: Erdarbeit[];
  /** Stützmauern, die die Ebene der vordersten Fassade quert, geschnitten wie in A–A und B–B (stuetzmauer.ts). */
  mauern?: MauerImSchnitt[];
  /**
   * Stützmauern, die bis 3 m vor der Ebene stehen, dem Betrachter im Rücken: Ober- und Unterkante als Linien, gestrichelt gezeichnet (achte Abnahme: die Mauer vor der
   * Ostfassade stand im Lageplan und in der Ansicht Süd, in der Ansicht Ost nicht).
   */
  mauernDavor?: { oben: [number, number][]; unten: [number, number][] }[];
  /**
   * Wo die Geländelinie am Fuss einer zurückliegenden Fassade läuft statt an der vordersten (`tiefe` dahinter): dort läge das Gelände davor höher
   * und deckte Haustür und Fenster. Die Ansicht springt an der Hausecke zurück, wie ein versetzter Schnitt.
   */
  ebenen?: { von: number; bis: number; tiefe: number }[];
  /**
   * Das Gelände dahinter, von der Rückseite der Figur nach vorn, alle 2 m und vor jeder zurückliegenden Fassade (`tiefe`
   * hinter der vordersten): zwischen den Häusern gezeichnet ergibt es den ansteigenden Hang. Bis zum 24. Dezember stand
   * dort nur eine graue Fläche: das hintere Haus in Maur schwebte 3 m über der Geländelinie.
   */
  schichten?: { tiefe: number; punkte: [number, number][]; /** Von wo bis wo ein Haus darin steht. */ fuss?: [number, number][] }[];
  /** Haustür und Vordach, dort wo der Grundriss die Tür zeichnet (eingang.ts). */
  eingaenge: (AnsichtRechteck & { vordach: AnsichtRechteck })[];
  /** Rücksprung des Attikas auf dieser Seite mit der Höhe des Geländers; null ohne. Wo es steht: `gelaender`. */
  terrasse: (AnsichtRechteck & { rueck: number }) | null;
  /**
   * Dachrand (Brüstung mit Blechabdeckung, 0.30 m) über jedem Geschoss, auf dem Dach liegt: über dem Attika so breit wie
   * das Attika, über dem obersten Vollgeschoss vor der Terrasse die ganze Fassade. Vorher lag ein Strich über die ganze
   * Fassade auf der Höhe des Attikadachs in der Luft (Lachen 151, 24. Dezember).
   */
  dachraender?: AnsichtRechteck[];
  /** Attika: der Aufbau über dem Treppenhaus, wo es an der Rückseite bis an die Fassade reicht; `dahinter`: von der Stirnseite gesehen. */
  aufbauten?: (AnsichtRechteck & { dahinter: boolean })[];
  /** Geländer der Dachterrassen (aussenplatz.ts, `terrassenGelaender`), in diese Ansicht gesehen: nur wo eine Wohnung hinaustritt. */
  gelaender?: AnsichtRechteck[];
  /** Gemeinsame Fensterachsen (u der Mitte): Fenster übereinander stehen auf derselben Achse (Lücke 5). */
  achsen: number[];
  /** Je Fenster der Storenkasten im Sturz (Rafflamellenstoren) und die Zahl der Flügel. */
  storen: (AnsichtRechteck | null)[];
  fluegel: number[];
  /** Sockel im eigenen Ton, der Unterkante des Geländes nach: Vieleck (u, z). */
  sockel: [number, number][];
  /**
   * Aussentreppe vor der Haustür, wo das Gelände dort tiefer liegt als die Schwelle (Keller am Hang, volumen.ts): ein
   * Block bis auf das Gelände mit Stufen zu 0.175 m (`stufen`). Vorher stand die Tür in Maur talseitig in der Luft.
   */
  treppen?: (AnsichtRechteck & { stufen: number })[];
  /**
   * Kellerfenster (0.80 × 0.60 m, Oberkante 0.35 m unter dem Erdgeschossboden, Annahme) auf den Fensterachsen, wo der
   * Keller über dem Gelände liegt: talseitig stand in Maur sonst eine Mauer von 3 m ohne Öffnung.
   */
  kellerfenster?: AnsichtRechteck[];
  /** Was unter dem Gelände liegt (Untergeschoss), gestrichelt. */
  verdeckt: AnsichtRechteck[];
  /** Koten der Böden und des Dachrands: relativ und, wo bekannt, in m ü. M. */
  koten: { z: number; text: string }[];
  /** Bäume und eine Figur (1.75 m) als Massstab, neben dem Haus. */
  baeume: { u: number; hoehe: number; krone: number }[];
  figur: { u: number; hoehe: number };
  /** Gesimse (z): über dem Sockelgeschoss, an hohen Holzfassaden die Brandriegel (kleid.ts, `gesimsUeber`). */
  gesimse: number[];
  /** Farbe und Stoff dieser Fassade (kleid.ts). */
  kleid: Kleid;
  /** Oberkante des Sockelgeschosses, wo das Erdgeschoss abgesetzt ist. */
  sockelgeschoss?: number;
  /** Das senkrechte Feld, in dem die Fenster des Treppenhauses übereinander liegen: vom untersten bis zum obersten. */
  treppenfelder: (AnsichtRechteck & { /** Die Gläser liegen so dicht, dass das Feld dazwischen Füllung des Fensterbands ist (Blech im Ton der Rahmen), nicht Wand. */ band?: true })[];
  /** Was die Fassade zwischen den Fenstern gliedert, unter ihnen gemalt (zier.ts). */
  zier?: Zier[];
  /** Flache Felder auf langen Wandstücken ohne Öffnung: neben Schacht und Treppenlauf kann kein Fenster stehen (ruhefelder). */
  ruhefelder: AnsichtRechteck[];
  /** Dach: flach mit Dachrand, oder Satteldach mit First über der Traufe (Giebel an den Stirnseiten). */
  /** Lukarnen im Dachgeschoss (nur an Längsseiten eines Satteldachs), auf den Achsen der Fenster darunter; zusammen
   * höchstens ein Drittel der Fassadenlänge (LUKARNEN_ANTEIL, Annahme bis zur Bauordnung). */
  lukarnen?: AnsichtRechteck[];
  /** Kamin über dem Dach (u0, u1, Oberkante), nur bei Schrägdach. */
  kamin?: { u0: number; u1: number; z1: number } | null;
  dachform: { art: 'flach' } | { art: 'sattel'; first: number; giebel: boolean; /** Walmdach: auch die Stirnseiten geneigt; Einzug des Firsts an jedem Ende, m (halbe Tiefe). */ walm?: number };
  /**
   * Das Schrägdach aus dem Dachmodell (dach.ts), in diese Ansicht projiziert: jede zugewandte Fläche (u, z), wie weit
   * sie hinter der Fassade liegt (zum Malen von hinten nach vorn), und ihre Traufkanten. Leer beim Flachdach.
   */
  dachTeile?: AnsichtDachTeil[];
  /**
   * Die anderen Häuser derselben Figur (Doppelhaus, Winkel), die in diese Richtung schauen: ihre Fassade, wo sie
   * entlang dieser Ansicht beginnt (du) und wie weit sie hinter dieser Fassade steht (tiefe, Meter; negativ davor).
   */
  nebenan?: { a: Ansicht; du: number; tiefe: number }[];
}

export interface AnsichtDachTeil { punkte: [number, number][]; art: DachArt; /** Teil eines Quergiebels: Mauer und Ziegel statt Blech. */ quer?: true; tiefe: number; /** Das Kleid seines Hauses: Ziegel, Blech und Giebelwand. */ kleid: Kleid; /** Index des Hauses in der Figur (die Freigabe misst das Dach je Haus, freigabe.ts). */ haus: number; traufen: [[number, number], [number, number]][]; giebelKanten?: [[number, number], [number, number]][]; /** Kanten zum Dach des angebauten Hauses in derselben Ebene: dort läuft das Dach ohne Strich durch. */ naehte?: [[number, number], [number, number]][]; /** Nur Loggia im Giebel: die Glastür in ihrer Rückwand. */ glas?: AnsichtRechteck }

/** Höhe des Geländes am Fuss dieser Fassade an der Stelle u. */
export function bodenBei(a: Pick<Ansicht, 'boden' | 'gelaende' | 'breite'>, u: number): number {
  return profilBei({ profil: a.boden, gelaende: a.gelaende, breite: a.breite }, u);
}
/** Das höchste und das tiefste Gelände unter einem Stück der Fassade. */
function bodenSpanne(a: Pick<Ansicht, 'boden' | 'gelaende' | 'breite'>, u0: number, u1: number): [number, number] {
  const z = [bodenBei(a, u0), bodenBei(a, u1), ...(a.boden ?? []).filter(q => q[0] > u0 && q[0] < u1).map(q => q[1])];
  return [Math.min(...z), Math.max(...z)];
}
/** Höhe des Geländes vor der Ansicht an der Stelle u: aus dem Profil, ohne eines gerade durch die beiden Hausecken. */
export function profilBei(a: Pick<Ansicht, 'profil' | 'gelaende' | 'breite'>, u: number): number {
  const p = a.profil ?? [[0, a.gelaende[0]], [a.breite || 1, a.gelaende[1]]];
  const k = p.findIndex(q => q[0] >= u - 1e-9), i = k < 0 ? p.length - 1 : Math.max(1, k), [q, r] = [p[i - 1], p[i]];
  return q[1] + ((r[1] - q[1]) * (u - q[0])) / (r[0] - q[0] || 1);
}

/** Umriss des Schrägdachs in der Ansicht (u, z), mit 0.4 m Vordach; null bei Flachdach. Satteldach: Giebel an der
 * Stirnseite, Rechteck bis zum First an der Längsseite; Walmdach: Dreieck an der Stirn, Trapez an der Längsseite. */
export function dachUmriss(a: Pick<Ansicht, 'breite' | 'dach' | 'dachform'>): [number, number][] | null {
  const df = a.dachform;
  if (df.art !== 'sattel') return null;
  const t = a.dach - 0.3, v = 0.4;
  // Stirnseite: Giebel (Sattel) oder Walmfläche (Walm), beide als Dreieck.
  if (df.giebel) return [[-v, t], [a.breite / 2, df.first], [a.breite + v, t]];
  if (df.walm != null) { const ein = Math.min(a.breite / 2, df.walm); return [[-v, t], [a.breite + v, t], [a.breite - ein, df.first], [ein, df.first]]; }
  return [[-v, t], [a.breite + v, t], [a.breite + v, df.first], [-v, df.first]];
}

const KURZ: Record<string, string> = { Norden: 'Nord', Osten: 'Ost', Süden: 'Süd', Westen: 'West', Nordosten: 'Nordost', Südosten: 'Südost', Südwesten: 'Südwest', Nordwesten: 'Nordwest' };

/** Die Ansicht einer Seite. `neigung`/`fall`: Ebene des Geländes (ort.ts), sonst eben. */
export function ansicht(h: Haus, seite: Seite, wand: number, gel?: Pick<Gelaende, 'neigung' | 'fall' | 'raster' | 'ebene'> | null, versatz = 0): Ansicht {
  const roh = ansichtRoh(h, seite, wand, gel, versatz);
  // Schrägdach (hausform.ts): das Dachgeschoss liegt im Dach, nicht als Attika darüber. Die Fläche des Attikas bleibt
  // gezählt (Dachgeschoss), gezeichnet wird das Dach über dem obersten Vollgeschoss.
  if (h.gestalt && h.gestalt.dach !== 'flach') {
    const attika = roh.geschosse.filter(g => h.grundrisse.some(x => x.kurz === g.name && x.geschoss.art === 'attika'));
    if (attika.length) {
      const z = Math.min(...attika.map(g => g.z0));
      roh.geschosse = roh.geschosse.filter(g => !attika.includes(g));
      roh.fenster = roh.fenster.filter(f => f.z0 < z - 0.01);
      roh.loggien = roh.loggien.filter(l => l.z0 < z - 0.01);
      roh.terrasse = null;
      delete roh.gelaender;
      delete roh.aufbauten;
    }
    // Die Aussenwand geht über der obersten Decke als Kniestock weiter bis zur Traufe (dachgeschoss.ts).
    const oben = Math.max(...roh.geschosse.map(g => g.z1));
    for (const g of roh.geschosse) if (Math.abs(g.z1 - oben) < 0.01) g.z1 += kniestockVon(h);
    roh.dach = Math.max(...roh.geschosse.map(g => g.z1)) + DACHRAND;
  }
  const a = ergaenzen(roh, h, sockelObenVon(h, gel, versatz)), stuecke = fundament(h, gel).filter(f => f.seite === seite);
  // Liegt das Gelände vor dieser Fassade unter dem untersten Boden, reicht die Wand bis unter die Bodenplatte, mit Fundamentmauer bis zu deren Fuss.
  a.fuss = bodenSpanne(a, 0, a.breite)[0] < a.unten ? Math.min(a.unten - DECKE, ...stuecke.map(f => f.unten + versatz)) : a.unten;
  if (a.dachform.art === 'sattel') {
    const df = a.dachform, t = a.dach - 0.3;
    // Lukarnen: nur an der Traufseite, je eine auf einer Fensterachse, von der Mitte aus, bis ein Drittel der Länge belegt ist.
    if (!df.giebel && df.walm == null && h.grundrisse.some(x => x.geschoss.art === 'attika')) {
      const z0 = t + LUKARNE.ueberTraufe, z1 = Math.min(df.first - LUKARNE.first, z0 + LUKARNE_H);
      if (z1 - z0 >= 1.0) {
        const frei = a.achsen.filter(u => u > 1.5 && u < a.breite - 1.5).sort((x, y) => Math.abs(x - a.breite / 2) - Math.abs(y - a.breite / 2));
        const lk: AnsichtRechteck[] = [];
        for (const u of frei) {
          if ((lk.length + 1) * LUKARNE_B > a.breite * LUKARNEN_ANTEIL) break;
          if (lk.some(l => Math.abs((l.u0 + l.u1) / 2 - u) < LUKARNE_B + 0.8)) continue;
          lk.push({ u0: u - LUKARNE_B / 2, u1: u + LUKARNE_B / 2, z0, z1 });
        }
        a.lukarnen = lk.sort((x, y) => x.u0 - y.u0);
      }
    }
    // Kamin (Annahme): 0.5 m über dem First, auf zwei Dritteln der Länge oder der Tiefe.
    const m = a.breite * 0.66;
    a.kamin = { u0: m - 0.3, u1: m + 0.3, z1: Math.round((df.first + 0.5) * 100) / 100 };
  }
  return a;
}

/** Oberkante des Sockels am Hang mit Keller, waagrecht: 0.30 m über dem höchsten Gelände am Haus, mindestens über der Kellerdecke.
 * Wo bergseitig abgegraben ist, 0.30 m über dem Boden: höher liefe er talseitig quer durch die Fenster. */
function sockelObenVon(h: Haus, gel: Pick<Gelaende, 'neigung' | 'fall' | 'raster' | 'ebene'> | null | undefined, versatz: number): number | null {
  // Auf ebenem Land folgt er dem Gelände; der Keller allein macht keinen Hang.
  if (!mitGelaende(gel) || !h.koerper.gelaendeSpanne || !h.grundrisse.some(g => g.geschoss.nurNebenraeume)) return null;
  if (h.koerper.graben && (h.koerper.gelaendeSpanne?.[1] ?? 0) > SOCKEL) return versatz + SOCKEL;
  const { inLandesnetz } = achsen(h.koerper), g = gelaendeAmHaus(h.koerper, gel), L = h.koerper.laenge, T = h.koerper.tiefe;
  return versatz + Math.max(0, Math.max(...([[0, 0], [L, 0], [L, T], [0, T]] as [number, number][]).map(q => g(inLandesnetz(q)))) + SOCKEL);
}

function ansichtRoh(h: Haus, seite: Seite, wand: number, gel: Pick<Gelaende, 'neigung' | 'fall' | 'raster' | 'ebene'> | null | undefined, versatz: number): Omit<Ansicht, 'fuss' | 'achsen' | 'storen' | 'fluegel' | 'sockel' | 'verdeckt' | 'koten' | 'baeume' | 'figur' | 'gesimse' | 'dachform' | 'kleid' | 'treppenfelder' | 'ruhefelder'> {
  const k = h.koerper, { winkel } = achsen(k);
  const L = k.laenge, T = k.tiefe;
  const laengs = seite === 'vorn' || seite === 'hinten';
  const breite = laengs ? L : T;
  // Von aussen gesehen liegt rechts, was gegen den Uhrzeigersinn weiter liegt: vor der Südfassade Osten. (Bis zum 24.
  // Dezember umgekehrt: jede Ansicht stand spiegelverkehrt, in Maur fiel der Hang in der Südansicht nach Westen.)
  const u = (x: number, y: number) => seite === 'hinten' ? L - x : seite === 'vorn' ? x : seite === 'ende' ? T - y : y;
  const eg = (h.grundrisse.find(g => g.geschoss.name === 'Erdgeschoss')?.geschoss.von ?? 0) - versatz;
  const geschosse: AnsichtGeschoss[] = [], fenster: AnsichtRechteck[] = [], loggien: Ansicht['loggien'] = [], balkone: NonNullable<Ansicht['balkone']> = [], stuetzen: AnsichtRechteck[] = [], sitzplaetze: AnsichtRechteck[] = [], kellerfenster: AnsichtRechteck[] = [], eingaenge: Ansicht['eingaenge'] = [];
  const voll = h.grundrisse.filter(g => g.geschoss.art === 'voll');
  const oberstesVoll = voll.reduce<(typeof voll)[number] | undefined>((a, g) => (!a || g.geschoss.bis > a.geschoss.bis ? g : a), undefined);
  let terrasse: Ansicht['terrasse'] = null;
  const aufbauten: NonNullable<Ansicht['aufbauten']> = [], gelaender: AnsichtRechteck[] = [];
  const oben = oberKleid(h, kleidVon(h, wand));
  for (const g of h.grundrisse) {
    const von = g.geschoss.von - eg, bis = g.geschoss.bis - eg;
    const b = g.band;
    // Der Länge nach so breit, wie der Grundriss es zeichnet: ein Attika kann auch an der Stirnseite zurücktreten (Lachen: 34 statt 37 m,
    // gefunden am 26. Dezember, als das 3D-Modell gegen die Ansicht gemessen wurde).
    const us0 = laengs ? g.aussen.flatMap(v => v[0]).map(q => u(q[0], q[1])) : [], a0 = laengs ? Math.min(...us0) : u(0, b.y0 - wand), a1 = laengs ? Math.max(...us0) : u(0, b.y1 + wand);
    const zurueck = g.geschoss.art === 'attika' && laengs;
    geschosse.push({ name: g.kurz, u0: Math.min(a0, a1), u1: Math.max(a0, a1), z0: von, z1: bis, zurueck, ...(g.geschoss.art === 'attika' || g.kurz === oben ? { attika: true as const } : {}), ...(g.geschoss.nurNebenraeume ? { keller: true } : {}) });
    for (const q of g.aufbauten ?? []) if (seite !== 'vorn') { const us = [u(q.x0, q.y0), u(q.x1, q.y1)]; aufbauten.push({ u0: Math.min(...us), u1: Math.max(...us), z0: von, z1: bis, dahinter: seite !== 'hinten' }); }
    const istEG = g.geschoss.name === 'Erdgeschoss';
    // Hauseingang: dort, wo der Grundriss die Haustür zeichnet (eingang.ts).
    if (istEG) for (const e of g.eingaenge ?? []) if (e.seite === seite) {
      const m = laengs ? u(e.bei, 0) : u(0, e.bei);
      const z = von + schwelleVon(e);
      eingaenge.push({ u0: m - TUER / 2, u1: m + TUER / 2, z0: z, z1: z + TUER_H, vordach: { u0: m - VORDACH.breite / 2, u1: m + VORDACH.breite / 2, z0: z + VORDACH.unten, z1: z + VORDACH.unten + VORDACH.dicke } });
    }
    const wohnRaeume = [...g.wohnungen.flatMap(w => w.raeume), ...(g.geschoss.nurNebenraeume ? [] : g.frei.filter(r => r.art === 'reduit'))];
    for (const f of wohnRaeume.flatMap(r => r.fenster.map(f => ({ ...f, raum: r.art }))).filter(f => f.seite === seite)) {
      const p0 = u(f.a[0], f.a[1]), p1 = u(f.b[0], f.b[1]), [z0, z1] = fensterHoehe(f, bis - von).map(z => von + z);
      fenster.push({ u0: Math.min(p0, p1), u1: Math.max(p0, p1), z0, z1, raum: f.raum, ...(f.tuer || ((f.raum === 'wohnen' || f.raum === 'zimmer') && z0 < von + 0.05) ? { raumhoch: true } : {}), ...(f.tuer ? { tuer: f.tuer } : {}), ...(f.kueche ? { kueche: true as const } : {}) });
    }
    // Treppenhausfenster sitzen am Zwischenpodest (halbe Geschosshöhe, wie schnitt-b.ts die Läufe teilt), jedes auf
    // derselben Höhe über seinem Podest und ganz zwischen zwei Decken (Jury 19. Dezember: «quer über den Decken», «das
    // oberste auf anderer Höhe»). Ein Podest gibt es nur, wo die Treppe ins nächste Geschoss weitergeht. Kein Storenkasten.
    // Welche es sind und wie hoch, steht im Grundriss (hausfenster.ts); unter dem Schrägdach zeichnet sie das Dach.
    for (const f of g.dachraum ? [] : g.kerne.flatMap(c => c.treppenhaus.fenster)) if (f.seite === seite && f.unten != null) {
      const p0 = u(f.a[0], f.a[1]), p1 = u(f.b[0], f.b[1]);
      fenster.push({ u0: Math.min(p0, p1), u1: Math.max(p0, p1), z0: von + f.unten, z1: von + f.oben!, treppe: true, ...(f.seite !== 'hinten' ? { geschosspodest: true } : {}) });
    }
    if (g.geschoss.nurNebenraeume) for (const f of g.frei.flatMap(r => r.fenster)) if (f.seite === seite && f.unten != null) {
      const p0 = u(f.a[0], f.a[1]), p1 = u(f.b[0], f.b[1]);
      kellerfenster.push({ u0: Math.min(p0, p1), u1: Math.max(p0, p1), z0: von + f.unten, z1: von + f.oben! });
    }
    if (g.geschoss.art === 'attika' && laengs && oberstesVoll) {
      const vb = oberstesVoll.band;
      const rueck = seite === 'hinten' ? b.y0 - vb.y0 : vb.y1 - b.y1;
      if (rueck > 0.5) terrasse = { u0: 0, u1: L, z0: oberstesVoll.geschoss.bis - eg + DACHRAND, z1: von + GELAENDER, rueck };
    }
    const raeume = [...g.kerne.map(c => c.treppenhaus), ...wohnRaeume];
    // Die Glastür in der Rückwand der Loggia, wo sie zu dieser Fassade schaut.
    const glasDer = (l: (typeof raeume)[number]) => {
      const t = l.teile[0], f = wohnRaeume.flatMap(r => r.fenster).find(f => f.seite === 'loggia' && f.zu === seite && Math.min(f.a[0], f.b[0]) >= t.x0 - 0.2 && Math.max(f.a[0], f.b[0]) <= t.x1 + 0.2 && Math.min(f.a[1], f.b[1]) >= t.y0 - 0.2 && Math.max(f.a[1], f.b[1]) <= t.y1 + 0.2);
      if (!f) return {};
      const us = [u(f.a[0], f.a[1]), u(f.b[0], f.b[1])];
      return { glas: { u0: Math.min(...us), u1: Math.max(...us), z0: von, z1: Math.min(bis - STURZ, von + f.flaeche / Math.max(0.01, Math.abs(us[1] - us[0]))) } };
    };
    for (const r of raeume.filter(r => r.art === 'loggia' && !r.oben && r.offen?.includes(seite))) {
      const t = r.teile[0];
      const p0 = laengs ? u(t.x0, 0) : u(0, t.y0), p1 = laengs ? u(t.x1, 0) : u(0, t.y1);
      loggien.push({ u0: Math.min(p0, p1), u1: Math.max(p0, p1), z0: von, z1: bis - DECKE, gelaender: von + GELAENDER, ...glasDer(r) });
    }
    // Balkone: von vorn vor ihrer Tür, von der Seite als Platte neben der Fassade; auf der Rückseite deckt sie das Haus.
    // Das Geländer jeder Dachterrasse steht vom Boden der Terrasse 1.00 m hoch; darunter deckt der Dachrand 0.30 m davon.
    // Auf der abgewandten Seite verdeckt es das Attika.
    const gegen: Record<Seite, Seite> = { vorn: 'hinten', hinten: 'vorn', anfang: 'ende', ende: 'anfang' };
    for (const p of g.plaetze ?? []) if (p.art === 'terrasse' && p.seite !== gegen[seite]) {
      const us = terrassenGelaender(p).flat().map(q => u(q[0], q[1])), a = Math.min(...us), z = Math.max(...us);
      gelaender.push({ u0: a, u1: z, z0: von + DACHRAND, z1: von + GELAENDER });
    }
    for (const p of g.plaetze ?? []) if (p.art === 'balkon') {
      const q = p.rechteck, us = [u(q.x0, q.y0), u(q.x1, q.y1)], a = Math.min(...us), z = Math.max(...us);
      const platte = { z0: von - BALKON_PLATTE, z1: von, gelaender: von + GELAENDER };
      const quer = (p.seite === 'vorn' || p.seite === 'hinten') !== laengs;
      if (p.seite === seite || quer) for (const s of p.stuetzen ?? []) { const m = u(s.x, s.y), d = STUETZE.dick / 2; if (!stuetzen.some(t => Math.abs(t.u0 - m + d) < 0.01 && Math.abs(t.z1 - platte.z0) < 0.01)) stuetzen.push({ u0: m - d, u1: m + d, z0: s.unten + versatz, z1: platte.z0 }); }
      if (p.seite === seite) balkone.push({ u0: a, u1: z, ...platte });
      else if ((p.seite === 'vorn' || p.seite === 'hinten') !== laengs) balkone.push(a < 0 ? { u0: a, u1: 0, ...platte, profil: true } : { u0: breite, u1: z, ...platte, profil: true });
    }
    for (const p of g.garten ?? []) if (p.seite === seite) {
      const q = p.sitzplatz, us = [u(q.x0, q.y0), u(q.x1, q.y1)];
      sitzplaetze.push({ u0: Math.min(...us), u1: Math.max(...us), z0: von - 0.12, z1: von });
    }
  }
  // Hinter dem Geländer der Dachterrasse beginnt das Glas des Attikas erst über der Schutzhöhe (Jury 19. Dezember: «wirkt
  // wie eine Brüstung mitten durchs Glas»); das Geländer steht vorn und wird über den Fenstern gezeichnet.
  for (const t of gelaender) for (const f of fenster) if (f.u1 > t.u0 && f.u0 < t.u1 && f.z0 >= t.z0 - DACHRAND - 0.01 && f.z0 < t.z1) f.z0 = Math.min(f.z1 - 0.6, t.z1);
  const dach = Math.max(...geschosse.map(g => g.z1)) + DACHRAND;
  // Ein Geschoss trägt seinen Dachrand, wo in der Flucht der Fassade nichts darauf steht: vor einem Attika, das zurücktritt, daneben
  // und vor der Terrasse. Bis zum 26. Dezember lief er über die ganze Breite, auch über die bündige Wand des Attikas und sein
  // Treppenhaus (gemessen am 3D-Modell: Dachhaus in Maur, 13 m Blech mitten auf der Wand).
  const dachraender: AnsichtRechteck[] = [];
  geschosse.forEach((g, i) => {
    const flucht = (r: Punkt) => seite === 'vorn' ? r[1] : seite === 'hinten' ? -r[1] : seite === 'ende' ? r[0] : -r[0], ringe = (n: number) => h.grundrisse[n].aussen.map(v => v[0]);
    const vorne = Math.max(...ringe(i).flat().map(flucht)), zu = geschosse.flatMap((x, n) => (n !== i && Math.abs(x.z0 - g.z1) < 0.05 ? ringe(n) : [])).flatMap(r => r.flatMap((p, j): [number, number][] => {
      const q = r[(j + 1) % r.length], [s, t] = [u(p[0], p[1]), u(q[0], q[1])];
      return flucht(p) > vorne - 0.05 && flucht(q) > vorne - 0.05 && Math.abs(s - t) > 0.05 ? [[Math.min(s, t), Math.max(s, t)]] : [];
    })).sort((p, q) => p[0] - q[0]);
    let s = g.u0;
    for (const [p, q] of [...zu, [g.u1, g.u1] as [number, number]]) { if (p > s + 0.05) dachraender.push({ u0: s, u1: Math.min(p, g.u1), z0: g.z1, z1: g.z1 + DACHRAND }); s = Math.max(s, q); }
  });
  const unten = Math.min(versatz, ...geschosse.map(g => g.z0));
  // Gelände an den beiden Ecken der Fassade, aus der Ebene des Orts: bergseitig steckt das Erdgeschoss im Hang,
  // talseitig liegt der Sockel frei. Nie am Boden des Untergeschosses abgeschnitten: liegt das Gelände tiefer, reicht die
  // Wand hinunter (fundament.ts; Jury 24. Dezember, Maur: das Haus schwebte, und die Ecken hatten je Ansicht andere Höhen).
  const f = fassadeLage(h, seite), z = gelaendeAmHaus(k, gel);
  const gelaende: [number, number] = [versatz + z(f.o), versatz + z([f.o[0] + breite * f.d[0], f.o[1] + breite * f.d[1]])];
  // Wo das Gelände über dem Boden liegt, hat das Fenster schon im Grundriss eine Brüstung (glas-gelaende.ts). Ein Geländer steht
  // davor, wo man mehr als 1.00 m tief fiele (SIA 358) und kein Balkon, keine Terrasse davor liegt.
  const nMeter = 2 * Math.ceil(2 * breite - 1e-6);
  const boden: [number, number][] | undefined = gel?.raster || gel?.ebene ? Array.from({ length: nMeter + 1 }, (_, i) => { const u = (breite * i) / nMeter; return [u, versatz + z([f.o[0] + u * f.d[0], f.o[1] + u * f.d[1]])]; }) : undefined;
  const fuss = { boden, gelaende, breite };
  for (const x of fenster) if (x.raumhoch) {
    const [tief] = bodenSpanne(fuss, x.u0, x.u1);
    const davor = balkone.some(b => !b.profil && Math.abs(b.z1 - x.z0) < 0.05 && b.u0 < x.u0 + 0.05 && b.u1 > x.u1 - 0.05) || gelaender.some(t => x.z0 >= t.z0 - DACHRAND - 0.01 && x.u1 > t.u0 && x.u0 < t.u1);
    if (!davor && x.z0 - tief > 1) x.mitGelaender = true;
  }
  return { seite, richtung: KURZ[himmelsrichtung(winkel(seite))] ?? himmelsrichtung(winkel(seite)), breite, geschosse, fenster, loggien, dach, gelaende, ...(boden ? { boden } : {}), unten, eg: versatz, eingaenge, terrasse, dachraender, ...(gelaender.length ? { gelaender } : {}), ...(aufbauten.length ? { aufbauten } : {}), ...(balkone.length ? { balkone } : {}), ...(stuetzen.length ? { stuetzen } : {}), ...(sitzplaetze.length ? { sitzplaetze } : {}), ...(h.fensterFest ? { kellerfenster } : {}) };
}

/**
 * Sockel, verdeckte Geschosse, Aussentreppen und Kellerfenster, alles nach der Geländelinie.
 * `sockelOben`: waagrechte Oberkante des Sockels (Haus mit Keller am Hang), je Haus eine; ohne sie folgt er dem Gelände.
 */
function amGelaende(a: Pick<Ansicht, 'kellerfenster' | 'boden' | 'gelaende' | 'breite' | 'geschosse' | 'fenster' | 'eg' | 'unten' | 'eingaenge' | 'achsen'>, sockelOben: number | null): Pick<Ansicht, 'sockel' | 'verdeckt' | 'treppen' | 'kellerfenster'> {
  const [g0, g1] = a.gelaende, eg = a.eg;
  const g = (u: number) => bodenBei(a, u);
  // Ohne Keller 0.30 m über dem Boden des Hauses, bergseitig 0.30 m über dem Gelände; der Knick liegt, wo das Gelände den
  // Boden kreuzt (vorher eine schräge Linie von Ecke zu Ecke, mitten durch die Fassade; Jury 24. Dezember).
  const kreuzt = a.boden ? a.boden.slice(1, -1).map(q => q[0]).reverse() : (g0 - eg) * (g1 - eg) < 0 ? [(a.breite * (eg - g0)) / (g1 - g0)] : [];
  const oben: [number, number][] = sockelOben != null ? [[a.breite, sockelOben], [0, sockelOben]]
    : [a.breite, ...kreuzt, 0].map(u => [u, Math.max(g(u), eg) + SOCKEL]);
  const sockel: [number, number][] = [[0, g0], [a.breite, g1], ...oben];
  const [, hoch] = bodenSpanne(a, 0, a.breite);
  const verdeckt = a.geschosse.filter(x => x.z1 <= eg + 0.01 && x.z0 < hoch - 0.01).map(x => ({ u0: x.u0, u1: x.u1, z0: x.z0, z1: Math.min(x.z1, hoch) }));
  const treppen: NonNullable<Ansicht['treppen']> = [];
  for (const e of a.eingaenge) {
    // Podest so breit wie das Vordach, wo das Gelände vor der Tür selbst tiefer liegt. Führt ein Weg auf die Schwelle (weg.ts), braucht
    // es keines: daneben fällt nur die Böschung (25. Dezember: zwei Stufen vor einem stufenlosen Eingang).
    const u0 = e.vordach.u0, u1 = e.vordach.u1, unter = e.z0 - bodenSpanne(a, e.u0, e.u1)[0] > STUFE ? bodenSpanne(a, u0, u1)[0] : e.z0;
    if (e.z0 - unter > STUFE) treppen.push({ u0, u1, z0: unter, z1: e.z0, stufen: Math.ceil((e.z0 - unter) / STUFE - 1e-9) });
  }
  // Stehen sie schon im Grundriss, gelten diese; sonst bestimmt die Ansicht sie für ihn (hausfenster.ts).
  const kellerfenster: AnsichtRechteck[] = [...(a.kellerfenster ?? [])];
  if (!a.kellerfenster) for (const k of a.geschosse.filter(x => x.keller)) for (const m of a.achsen) {
    const u0 = m - 0.4, u1 = m + 0.4, z1 = k.z1 - 0.35, z0 = z1 - 0.6;
    if (u0 < k.u0 + 0.5 || u1 > k.u1 - 0.5 || bodenSpanne(a, u0, u1)[1] > z0 - 0.15) continue;
    if (treppen.some(t => u0 < t.u1 + 0.3 && u1 > t.u0 - 0.3)) continue;
    // Wo das Treppenhaus im Keller sein Podestfenster hat, sitzt kein zweites (Jury 24. Dezember: eines im anderen).
    if (a.fenster.some(f => f.z0 < k.z1 && f.z1 > k.z0 && u0 < f.u1 + 0.3 && u1 > f.u0 - 0.3)) continue;
    // Zwei Achsen nah beieinander: ein Fenster, nicht zwei ineinander (24. Dezember, Maur).
    if (kellerfenster.some(f => f.z0 === z0 && u0 < f.u1 + 1 && u1 > f.u0 - 1)) continue;
    kellerfenster.push({ u0, u1, z0, z1 });
  }
  return { sockel, verdeckt, treppen, kellerfenster };
}

/** Je Fenstermitte ihre gemeinsame Achse: Mitten, die näher als der Fang beisammen liegen, von der ersten aus zusammengefasst. */
export function achsLage(mitten: number[]): number[] {
  const gruppen: number[][] = [];
  for (const m of [...mitten].sort((x, y) => x - y)) { const g = gruppen[gruppen.length - 1]; if (g && m - g[0] <= 2 * ACHSE_FANG) g.push(m); else gruppen.push([m]); }
  return mitten.map(m => { const g = gruppen.find(q => m >= q[0] - 1e-9 && m <= q[q.length - 1] + 1e-9)!; return (g[0] + g[g.length - 1]) / 2; });
}

/**
 * Was eine Ansicht zur Zeichnung macht (Lücke 5): Fenster auf gemeinsamen Achsen, Storenkasten und Flügel, Sockel dem
 * Gelände nach, Untergeschoss gestrichelt, Koten, Bäume und Figur als Massstab.
 */
function ergaenzen(a: Omit<Ansicht, 'fuss' | 'achsen' | 'storen' | 'fluegel' | 'sockel' | 'verdeckt' | 'koten' | 'baeume' | 'figur' | 'gesimse' | 'dachform' | 'kleid' | 'treppenfelder' | 'ruhefelder'>, h: Haus, sockelOben: number | null): Ansicht {
  // Die Fenster stehen, wo der Grundriss sie zeichnet: auf ihre Achsen rückt sie hausfenster.ts, dort für Plan und Ansicht.
  const fenster = a.fenster, balkone = a.balkone, achsen = [...new Set(fenster.map(f => Math.round(((f.u0 + f.u1) / 2) * 1000) / 1000))].sort((x, y) => x - y);
  const storen = fenster.map(f => (f.treppe ? null : { u0: f.u0 - 0.05, u1: f.u1 + 0.05, z0: f.z1, z1: f.z1 + STOREN }));
  const fluegel = fenster.map(f => Math.max(1, Math.ceil((f.u1 - f.u0) / FLUEGEL - 1e-9)));
  const { sockel, verdeckt, treppen = [], kellerfenster = [] } = amGelaende({ ...a, fenster, achsen }, sockelOben);
  const kote = h.koerper.kote, eg = (h.grundrisse.find(g => g.geschoss.name === 'Erdgeschoss')?.geschoss.von ?? 0) - a.eg;
  const rel = (z: number) => (Math.abs(z) < 0.005 ? '±0.00' : `${z > 0 ? '+' : '−'}${Math.abs(z).toFixed(2)}`);
  const text = (z: number) => (kote == null ? rel(z) : `${rel(z)} = ${(kote + eg + z).toFixed(2)}`);
  const baeume = [{ u: -4.5, hoehe: Math.min(12, Math.max(7, a.dach * 0.8)), krone: 2.6 }, { u: a.breite + 4.5, hoehe: Math.min(10, Math.max(6, a.dach * 0.65)), krone: 2.2 }];
  const g = h.gestalt;
  const kleid = kleidVon(h), hoehe = (z: number) => Math.round((z - eg) * 100) / 100, gesimse = h.koerper.geschosse.filter(x => gesimsUeber(h, x)).map(x => hoehe(x.bis));
  const erd = h.koerper.geschosse.find(x => x.name === 'Erdgeschoss'), sockelgeschoss = kleid.sockelgeschoss && erd ? hoehe(erd.bis) : undefined;
  // Satteldach: First längs des Hauses; an den Stirnseiten (anfang, ende) steht der Giebel.
  const quer = !!g?.firstQuer && g.dach === 'sattel', spanne = quer ? h.koerper.laenge : h.koerper.tiefe;
  const giebel = (a.seite === 'anfang' || a.seite === 'ende') !== quer;
  const dachform: Ansicht['dachform'] = (g?.dach === 'sattel' || g?.dach === 'walm') && g.neigung
    ? { art: 'sattel', first: Math.round((a.dach - DACHRAND + Math.tan(g.neigung * Math.PI / 180) * spanne / 2) * 100) / 100, giebel, ...(g.dach === 'walm' ? { walm: Math.round((h.koerper.tiefe / 2) * 100) / 100 } : {}) }
    : { art: 'flach' };
  // Oben beim Flachdach der Dachrand, beim Schrägdach Traufe (Dachfläche an der Fassade) und First.
  const koten = [...[...new Set(a.geschosse.map(g => Math.round(g.z0 * 100) / 100))].map(z => ({ z, text: text(z) })),
    ...(dachform.art === 'sattel' ? [{ z: Math.round((a.dach - DACHRAND) * 100) / 100, name: 'Traufe ' }, { z: dachform.first, name: 'First ' }] : [{ z: Math.round(a.dach * 100) / 100, name: '' }]).map(({ z, name }) => ({ z, text: name + text(z) }))]
    .sort((x, y) => x.z - y.z);
  const felder = treppenfelder(fenster, a.eingaenge), zier = zierVon({ ...a, fenster, treppenfelder: felder, ...(sockelgeschoss != null ? { sockelgeschoss } : {}) }, h, kleid);
  // Das oberste Geschoss in eigenem Stoff bleibt ruhig: Felder und Gliederung enden darunter; ebenso unter einem Quergiebel, der bis zum Boden des Dachgeschosses
  // verglast ist (Kloten: die Zone des Treppenhauses lag im 3D-Modell 0.60 m hoch vor seinem Glas).
  const obenAb = [...a.geschosse.filter(g => g.attika).slice(0, 1).map(g => ({ u0: -Infinity, u1: Infinity, z: g.z0 })), ...h.grundrisse.flatMap(g => g.wohnungen.flatMap(w => w.raeume.flatMap(r => r.fenster.filter(f => f.quergiebel && f.seite === a.seite).map(f => {
    const [x0, x1] = f.quergiebel!, vorn = a.seite === 'vorn'; return { u0: vorn ? x0 : a.breite - x1, u1: vorn ? x1 : a.breite - x0, z: hoehe(g.geschoss.von) };
  }))))];
  const unterOben = <T extends AnsichtRechteck>(l: T[]): T[] => obenAb.reduce((m, o) => m.flatMap(q => (q.u1 <= o.u0 + 0.01 || q.u0 >= o.u1 - 0.01 || q.z1 <= o.z + 0.001 ? [q] : q.z0 > o.z - 0.3 ? [] : [{ ...q, z1: o.z }])), l);
  // In der abgesetzten Zone des Treppenhauses braucht die Wand neben dem Lift kein eigenes Feld.
  const ruhig = zier.filter(z => z.art === 'turm').reduce((l, z) => l.flatMap(q => (q.u0 >= z.u1 || q.u1 <= z.u0 ? [q] : [{ ...q, u1: Math.min(q.u1, z.u0 - FELD_RAND) }, { ...q, u0: Math.max(q.u0, z.u1 + FELD_RAND) }].filter(x => x.u1 - x.u0 > WAND_LEER - 2 * FELD_RAND))), ruhefelder({ ...a, fenster }));
  return { ...a, ...(balkone ? { balkone } : {}), fuss: a.unten, fenster, achsen, storen, fluegel, sockel, verdeckt, ...(treppen.length ? { treppen } : {}), ...(kellerfenster.length ? { kellerfenster } : {}), koten, baeume, figur: { u: -1.5, hoehe: FIGUR }, gesimse, dachform, kleid, ...(sockelgeschoss != null ? { sockelgeschoss } : {}), treppenfelder: [...felder.filter(q => q.band), ...unterOben(felder.filter(q => !q.band))], ruhefelder: unterOben(ruhig), zier: unterOben(zier) };
}

/** Fenster des Treppenhauses, die übereinander liegen, als ein Feld; über einer Haustür beginnt es auf ihrem Vordach. */
function treppenfelder(fenster: AnsichtRechteck[], eingaenge: Ansicht['eingaenge']): Ansicht['treppenfelder'] {
  const aus: AnsichtRechteck[] = [];
  for (const f of fenster) if (f.treppe) {
    const da = aus.find(q => Math.abs(q.u0 + q.u1 - f.u0 - f.u1) < 0.1);
    if (da) { da.z0 = Math.min(da.z0, f.z0); da.z1 = Math.max(da.z1, f.z1); da.u0 = Math.min(da.u0, f.u0); da.u1 = Math.max(da.u1, f.u1); } else aus.push({ u0: f.u0, u1: f.u1, z0: f.z0, z1: f.z1 });
  }
  for (const q of aus) for (const e of eingaenge) if (e.vordach.u0 < q.u1 && e.vordach.u1 > q.u0) q.z0 = Math.min(q.z0, e.vordach.z1);
  return aus.filter(q => q.z1 - q.z0 > 1.5).map(q => {
    const g = fenster.filter(f => f.treppe && f.u0 < q.u1 && f.u1 > q.u0).sort((x, y) => x.z0 - y.z0);
    return g.length > 2 && g.every((f, i) => !i || f.z0 - g[i - 1].z1 < BAND_LUECKE) ? { ...q, band: true as const } : q;
  });
}
/** Bis zu dieser Höhe zwischen zwei Gläsern des Treppenhauses lesen sie sich als ein Band, Meter. */
const BAND_LUECKE = 1;

/** Ab dieser Länge bekommt ein Wandstück ohne jede Öffnung ein Feld, und so weit bleibt es von Hausecke und Öffnung weg, Meter (Annahme). */
const WAND_LEER = 4, FELD_RAND = 0.45;
/**
 * Lange Wandstücke ohne Öffnung über dem Erdgeschoss, nie in ihm: neben der Haustür las sich das Feld als Garagentor (Abnahme 1. Januar 2027, Tägernhügel 7). Dahinter liegen Lift, Schacht, Treppenlauf oder Bäder: ein Fenster hätte dort keinen Raum. Ein flaches Feld,
 * 3 cm zurück und einen halben Ton dunkler, gliedert sie (Annahme: Gestaltung, kein Mass der Bauordnung).
 */
function ruhefelder(a: Pick<Ansicht, 'geschosse' | 'fenster' | 'loggien' | 'eingaenge' | 'balkone' | 'eg'>): AnsichtRechteck[] {
  const voll = a.geschosse.filter(g => !g.keller && !g.zurueck && g.z0 >= a.eg - 0.01), ueber = voll.filter(g => g.z0 > a.eg + 0.01);
  if (!ueber.length) return [];
  const breit = Math.max(...voll.map(g => g.u1 - g.u0)), reihe = ueber.filter(g => g.u1 - g.u0 > breit - 0.1), z0 = Math.min(...reihe.map(g => g.z0)), z1 = Math.max(...reihe.map(g => g.z1)), [u0, u1] = [Math.min(...reihe.map(g => g.u0)), Math.max(...reihe.map(g => g.u1))];
  const zu = [...a.fenster, ...a.loggien, ...(a.balkone ?? []), ...a.eingaenge.map(e => e.vordach)].filter(q => q.z1 > z0 + 0.05 && q.z0 < z1 - 0.05).map(q => [q.u0, q.u1]).sort((x, y) => x[0] - y[0]);
  if (!zu.length) return [];
  // Kopf und Fuss auf der Höhe der Fenster daneben.
  const neben = a.fenster.filter(f => f.z0 > z0 - 0.05 && f.z1 < z1 + 0.05 && !f.treppe), kopf = Math.min(z1 - 0.15, ...(neben.length ? [Math.max(...neben.map(f => f.z1)) + STOREN] : [z1 - FELD_RAND])), fuss = Math.max(z0 + 0.15, ...(neben.length ? [Math.min(...neben.map(f => f.z0))] : [z0 + FELD_RAND]));
  const aus: AnsichtRechteck[] = []; let bis = u0;
  for (const [b0, b1] of [...zu, [u1, u1]]) { if (b0 - bis > WAND_LEER) aus.push({ u0: bis + FELD_RAND, u1: b0 - FELD_RAND, z0: fuss, z1: kopf }); bis = Math.max(bis, b1); }
  return aus;
}

/** Die Gliederung ohne das, was hinter einem angebauten Haus der Figur läge. */
export function zierFrei(a: Pick<Ansicht, 'zier' | 'seite' | 'breite'>, h: Haus, andere: Haus[]): Zier[] {
  if (!a.zier?.length || !andere.length) return a.zier ?? [];
  const fugen = fugenVon(h.koerper, andere.map(x => x.koerper)).filter(f => f.seite === a.seite).map(f => (a.seite === 'hinten' || a.seite === 'ende' ? [a.breite - f.bis, a.breite - f.von] : [f.von, f.bis]));
  return a.zier.filter(q => fugen.every(([v, b]) => q.u1 <= v + 0.02 || q.u0 >= b - 0.02));
}

/** Die Felder ohne das Stück, an dem ein anderes Haus der Figur angebaut ist: dort ist keine Fassade. */
export function ruhefelderFrei(a: Pick<Ansicht, 'ruhefelder' | 'seite' | 'breite'>, h: Haus, andere: Haus[]): AnsichtRechteck[] {
  if (!a.ruhefelder.length || !andere.length) return a.ruhefelder;
  const fugen = fugenVon(h.koerper, andere.map(x => x.koerper)).filter(f => f.seite === a.seite).map(f => (a.seite === 'hinten' || a.seite === 'ende' ? [a.breite - f.bis, a.breite - f.von] : [f.von, f.bis]));
  return fugen.reduce((l, [v, b]) => l.flatMap(q => (b <= q.u0 || v >= q.u1 ? [q] : [{ ...q, u1: v - FELD_RAND }, { ...q, u0: b + FELD_RAND }].filter(x => x.u1 - x.u0 > WAND_LEER - 2 * FELD_RAND))), a.ruhefelder);
}

const GEGENUEBER: Record<Seite, Seite> = { vorn: 'hinten', hinten: 'vorn', anfang: 'ende', ende: 'anfang' };
/**
 * Die zwei Ansichten, die ein Blatt zeigt, wo nur zwei Platz haben: die mit dem Hauseingang, und wo ein Haus gegliedert ist, die, an der man am meisten vom zweiten
 * Teil dahinter oder davor sieht; sonst die Seite gegenüber dem Eingang (Abnahme 1. Januar 2027: der Bericht zeigte weder Strasse noch Flügel).
 */
export function zweiAnsichten(bilder: Ansicht[]): Ansicht[] {
  const erste = bilder.find(a => a.eingaenge.length) ?? bilder.find(a => a.nebenan?.some(n => n.a.eingaenge.length)) ?? bilder[0];
  // Was vom zweiten Teil neben dem vorderen hervorsteht, Meter; der vordere ist der schmalere.
  const neben = (a: Ansicht) => Math.max(0, ...(a.nebenan ?? []).filter(n => n.tiefe > 0.5).map(n => Math.max(0, -n.du) + Math.max(0, n.du + n.a.breite - a.breite)));
  // Zuerst über Eck: an der Stirnseite stehen beide Giebel gestaffelt; gegenüber sieht man nur zwei Flächen nebeneinander.
  const rest = bilder.filter(a => a !== erste), best = rest.filter(a => a.seite !== GEGENUEBER[erste.seite]).reduce<Ansicht | null>((a, b) => (neben(b) > (a ? neben(a) : 0.3) + 0.01 ? b : a), null);
  return [erste, best ?? rest.find(a => a.seite === GEGENUEBER[erste.seite]) ?? rest[0]].filter(Boolean);
}

/** Wie eine Fassade im Landesnetz liegt: Aussennormale, Richtung von u und der Punkt mit u = 0 in ihrer Ebene. */
export function fassadeLage(h: Haus, seite: Seite) {
  const { inLandesnetz, ex, ey } = achsen(h.koerper);
  const L = h.koerper.laenge, T = h.koerper.tiefe;
  const neg = (p: [number, number]): [number, number] => [-p[0], -p[1]];
  if (seite === 'hinten') return { n: neg(ey), d: neg(ex), o: inLandesnetz([L, 0]) };
  if (seite === 'vorn') return { n: ey, d: ex, o: inLandesnetz([0, T]) };
  if (seite === 'ende') return { n: ex, d: neg(ey), o: inLandesnetz([L, T]) };
  return { n: neg(ex), d: ey, o: inLandesnetz([0, 0]) };
}

/**
 * Das Dach aus dem Modell in die Ansicht der Fassade (Lage `f`): nur Flächen, die zum Betrachter schauen, mit ihrer
 * Tiefe hinter der Fassade (Aufbauten gleich nach ihrer Dachfläche) und den Traufkanten (waagrecht, unten).
 */
function dachInAnsicht(m: Dachmodell, f: ReturnType<typeof fassadeLage>, eg: number, kleider: Kleid[]): AnsichtDachTeil[] {
  const U = (q: number[]) => (q[0] - f.o[0]) * f.d[0] + (q[1] - f.o[1]) * f.d[1];
  const Ti = (q: number[]) => (f.o[0] - q[0]) * f.n[0] + (f.o[1] - q[1]) * f.n[1];
  const aus: (AnsichtDachTeil & { i: number; auf?: number })[] = [], naht = dachNaehte(m.teile);
  m.teile.forEach((t, i) => {
    // Den Kniestock zeichnet die Fassade: ihre oberste Wand reicht bis zur Traufe.
    if (t.art === 'knie') return;
    if (t.normale[0] * f.n[0] + t.normale[1] * f.n[1] <= 1e-6) return;
    const punkte = t.punkte.map(q => [Math.round(U(q) * 1000) / 1000, Math.round((q[2] - eg) * 1000) / 1000] as [number, number]);
    const zMin = Math.min(...t.punkte.map(q => q[2]));
    const traufen: AnsichtDachTeil['traufen'] = [];
    const giebelKanten: AnsichtDachTeil['traufen'] = [];
    for (let k = 0; k < t.punkte.length; k++) {
      const A = t.punkte[k], B = t.punkte[(k + 1) % t.punkte.length];
      if (t.art === 'ziegel' && Math.abs(A[2] - zMin) < 0.01 && Math.abs(B[2] - zMin) < 0.01) traufen.push([punkte[k], punkte[(k + 1) % punkte.length]]);
      if ((t.art === 'giebel' || (t.quer && t.art === 'lukarneWand' && t.punkte.length > 4)) && Math.abs(A[2] - B[2]) > 0.01 && Math.hypot(A[0] - B[0], A[1] - B[1]) > 0.01) giebelKanten.push([punkte[k], punkte[(k + 1) % punkte.length]]);
    }
    // Was in einem Dacheinschnitt liegt, sieht man nur durch seine Öffnung.
    if (t.in != null) {
      const loch = m.teile[t.in], sicht = loch.normale[0] * f.n[0] + loch.normale[1] * f.n[1] > 1e-6 ? gemeinsam([[punkte]], [[loch.punkte.map(q => [U(q), q[2] - eg] as Punkt)]]).map(v => v[0]).filter(r => Math.abs(ringMass(r)) > 0.01) : [];
      for (const r of sicht) aus.push({ punkte: r as [number, number][], art: t.art, tiefe: 0, kleid: kleider[t.haus], haus: t.haus, traufen: [], i, auf: t.auf });
      return;
    }
    const g = t.glas?.map(q => [U(q), q[2] - eg]), glas = g && { u0: Math.min(...g.map(q => q[0])), u1: Math.max(...g.map(q => q[0])), z0: Math.min(...g.map(q => q[1])), z1: Math.max(...g.map(q => q[1])) };
    const naehte = naht.filter(q => q.teil === i).map(q => q.kante.map(z => [U(z), z[2] - eg]) as [[number, number], [number, number]]);
    aus.push({ punkte, art: t.art, ...(t.quer ? { quer: true as const } : {}), tiefe: Math.min(...t.punkte.map(Ti)), ...(naehte.length ? { naehte } : {}), kleid: kleider[t.haus], haus: t.haus, traufen, ...(glas ? { glas } : {}), ...(giebelKanten.length ? { giebelKanten } : {}), i, ...(t.auf != null ? { auf: t.auf } : {}) });
  });
  // Ein Aufbau steht auf seiner Dachfläche: gleich nach ihr malen.
  for (const x of aus) if (x.auf != null) { const host = aus.find(y => y.i === x.auf); if (host) x.tiefe = host.tiefe - 1e-3; }
  return aus.sort((a, b) => b.tiefe - a.tiefe).map(({ i: _i, auf: _a, ...r }) => r);
}

/**
 * Die vier Ansichten, nach Himmelsrichtung geordnet (Nord, Ost, Süd, West, soweit das Haus so steht). `alle`: die
 * Häuser des Projekts; ist das Haus mit anderen zusammengebaut (Doppelhaus, Winkel; figuren.ts), zeigt jede Ansicht
 * die ganze Figur, von der vordersten Fassade aus, mit einem Dach über allen.
 */
export function ansichten(h: Haus, wand: number, gel?: Pick<Gelaende, 'neigung' | 'fall' | 'raster' | 'ebene'> | null, alle?: Haus[]): Ansicht[] {
  const ORD = ['Nord', 'Nordost', 'Ost', 'Südost', 'Süd', 'Südwest', 'West', 'Nordwest'];
  const liste = alle && alle.includes(h) ? alle : [h];
  const gruppe = gruppenVon(liste)[liste.indexOf(h)].map(i => liste[i]);
  // Alle Höhen über dem Boden des ersten Hauses der Figur (±0.00), auch wo ein Teil versetzt steht.
  const versatz = versatzVon(gruppe);
  const modell = gruppe.some(x => x.gestalt && x.gestalt.dach !== 'flach') ? dachmodell({ haeuser: gruppe }, wand, versatz) : null;
  const SEITEN: Seite[] = ['vorn', 'ende', 'hinten', 'anfang'];
  const aus: Ansicht[] = [];
  for (const s of SEITEN) {
    const n0 = fassadeLage(h, s).n;
    // Je Haus der Figur die Fassade in dieselbe Richtung, ausser sie liegt ganz an einem anderen Haus (Brandmauer).
    const kand = gruppe.flatMap(k => {
      const sk = SEITEN.find(x => { const n = fassadeLage(k, x).n; return n[0] * n0[0] + n[1] * n0[1] > 0.99; });
      if (!sk) return [];
      const fu = fugenVon(k.koerper, gruppe.filter(x => x !== k).map(x => x.koerper)).filter(f => f.seite === sk);
      const L = sk === 'vorn' || sk === 'hinten' ? k.koerper.laenge : k.koerper.tiefe;
      if (fu.reduce((t, f) => t + f.bis - f.von, 0) >= 0.95 * L) return [];
      const f = fassadeLage(k, sk);
      return [{ k, sk, f, vor: f.o[0] * n0[0] + f.o[1] * n0[1] }];
    });
    if (!kand.length) continue;
    // Die vorderste Fassade trägt die Ansicht (Koten, Massstab); bei gleicher Lage das Haus selbst.
    const ref = kand.reduce((a, b) => (b.vor > a.vor + 0.05 || (Math.abs(b.vor - a.vor) <= 0.05 && b.k === h) ? b : a));
    const a = ansicht(ref.k, ref.sk, wand, gel, versatz[gruppe.indexOf(ref.k)]);
    a.haus = gruppe.indexOf(ref.k);
    a.ruhefelder = ruhefelderFrei(a, ref.k, gruppe.filter(x => x !== ref.k)); a.zier = zierFrei(a, ref.k, gruppe.filter(x => x !== ref.k));
    const eg = ref.k.grundrisse.find(g => g.geschoss.name === 'Erdgeschoss')?.geschoss.von ?? 0;
    if (modell) {
      a.dachTeile = dachInAnsicht(modell, ref.f, eg, gruppe.map(x => kleidVon(x)));
      // Lukarnen und Kamin dieser Ansicht aus dem Modell (dieselben wie in der Axonometrie).
      const ri = gruppe.indexOf(ref.k);
      a.lukarnen = modell.lukarnen.filter(l => l.haus === ri && l.seite === ref.sk).map(l => {
        const u0 = ref.sk === 'vorn' ? l.x0 : ref.k.koerper.laenge - l.x1, u1 = ref.sk === 'vorn' ? l.x1 : ref.k.koerper.laenge - l.x0;
        return { u0, u1, z0: l.z0 - eg, z1: l.z1 - eg };
      }).sort((x, y) => x.u0 - y.u0);
      const kamin = a.dachTeile.filter(t => t.art === 'kamin').flatMap(t => t.punkte);
      a.kamin = kamin.length ? { u0: Math.min(...kamin.map(q => q[0])), u1: Math.max(...kamin.map(q => q[0])), z1: Math.max(...kamin.map(q => q[1])) } : null;
      const fl = modell.fluegel.find(x => x.haeuser.includes(ri));
      if (a.dachform.art === 'sattel' && fl) {
        const alt = a.dachform.first, first = a.dachform.first = Math.round((fl.first - eg) * 100) / 100, k = a.koten.find(x => x.z === alt);
        // Der First der Figur kann höher liegen als der des einzelnen Hauses: die Kote folgt ihm.
        if (k && Math.abs(first - alt) > 0.005) { k.z = first; k.text = `First +${first.toFixed(2)}${ref.k.koerper.kote == null ? '' : ` = ${(ref.k.koerper.kote + eg + first - versatz[ri]).toFixed(2)}`}`; }
      }
    }
    const nebenan = kand.filter(x => x !== ref).map(x => {
      const b = ansicht(x.k, x.sk, wand, gel, versatz[gruppe.indexOf(x.k)]);
      b.dachTeile = [];
      b.haus = gruppe.indexOf(x.k);
      b.ruhefelder = ruhefelderFrei(b, x.k, gruppe.filter(y => y !== x.k)); b.zier = zierFrei(b, x.k, gruppe.filter(y => y !== x.k));
      return { a: b, du: (x.f.o[0] - ref.f.o[0]) * ref.f.d[0] + (x.f.o[1] - ref.f.o[1]) * ref.f.d[1], tiefe: ref.vor - x.vor };
    });
    // Die Koten aller Teile, die diese Ansicht zeigt: versetzte Geschosse haben eigene Böden und Dachränder.
    for (const n of nebenan) for (const k of n.a.koten) if (!a.koten.some(x => Math.abs(x.z - k.z) < 0.005)) a.koten.push(k);
    a.koten.sort((x, y) => x.z - y.z);
    // Hinter dem Haus steigt oder fällt das Gelände: bis zur Rückseite der Figur, wie im Ortsmodell.
    if (mitGelaende(gel)) {
      const tief = Math.max(...gruppe.flatMap(k => { const { inLandesnetz } = achsen(k.koerper), L = k.koerper.laenge, T = k.koerper.tiefe; return ([[0, 0], [L, 0], [L, T], [0, T]] as [number, number][]).map(q => { const p = inLandesnetz(q); return ref.vor - (p[0] * n0[0] + p[1] * n0[1]); }); }));
      const T = gelaendeAmHaus(ref.k.koerper, gel), v0 = versatz[gruppe.indexOf(ref.k)];
      const bei = (u: number, t: number): [number, number] => [u, v0 + T([ref.f.o[0] + u * ref.f.d[0] - t * n0[0], ref.f.o[1] + u * ref.f.d[1] - t * n0[1]])];
      const li = Math.min(0, ...nebenan.map(n => n.du)), re = Math.max(a.breite, ...nebenan.map(n => n.du + n.a.breite)), M = ANSICHT_RAND;
      // Neben dem Haus dichter: dort liegen Abgrabung und Böschung (ort.ts, GRUBE); am Fuss der Fassaden wie sie selbst.
      const fassaden = [{ du: 0, tiefe: 0, a }, ...nebenan], b = GRUBE.zugang / 2;
      const tueren = fassaden.flatMap(n => n.a.eingaenge.map(e => ({ m: n.du + (e.u0 + e.u1) / 2, z: e.z0 - 0.02, tiefe: n.tiefe })));
      // Vor einer Haustür, die im Hang liegt, ist der Zugang bis zur Schwelle eingeschnitten, in der Ebene dieser Tür. Bis zur achten Abnahme (27. Dezember) schnitt
      // eine Tür 22 m hinter der vordersten Fassade auch deren Gelände aus: ein Graben von 1.36 m, den es nicht gibt.
      const hoehe = (u: number, t: number) => Math.min(bei(u, t)[1], ...tueren.filter(q => Math.abs(q.tiefe - t) < 0.05 && Math.abs(u - q.m) < b).map(q => q.z));
      // Welche Fassade man an einer Stelle zuvorderst sieht. Läge das Gelände der vordersten Ebene dort höher als am Fuss einer zurückliegenden, läuft die Linie an ihrem Fuss.
      const grenzen = [...new Set(fassaden.flatMap(n => [n.du, n.du + n.a.breite]).map(u => Math.round(u * 1000) / 1000))].sort((x, y) => x - y);
      const ebenen: NonNullable<Ansicht['ebenen']> = [];
      grenzen.slice(1).forEach((bis, i) => {
        const von = grenzen[i], m = (von + bis) / 2, tiefe = Math.min(Infinity, ...fassaden.filter(n => n.du < m && n.du + n.a.breite > m).map(n => n.tiefe)), n = Math.max(2, Math.ceil((bis - von) / 0.25));
        if (!Number.isFinite(tiefe) || tiefe < 0.05 || bis - von < 0.05 || !Array.from({ length: n - 1 }, (_, k) => von + ((bis - von) * (k + 1)) / n).some(u => hoehe(u, 0) > hoehe(u, tiefe) + 0.05)) return;
        const v = ebenen[ebenen.length - 1], e = { von: i ? von : -Infinity, bis: i === grenzen.length - 2 ? Infinity : bis, tiefe };
        if (v && v.bis === e.von && v.tiefe === tiefe) v.bis = e.bis; else ebenen.push(e);
      });
      if (ebenen.length) a.ebenen = ebenen;
      const ebeneBei = (u: number) => ebenen.find(e => u >= e.von && u <= e.bis)?.tiefe ?? 0, wechsel = ebenen.flatMap(e => [e.von, e.bis]).filter(Number.isFinite), vorn = (u: number) => hoehe(u, ebeneBei(u));
      // Wo das Gelände springt, steht eine Mauer: die Linie geht dort lotrecht (bis zum 26. Dezember lief sie als steile Böschung daran vorbei); an einer Hausecke springt nur die Ebene.
      a.mauern = !mauernVon(h.koerper).length ? [] : mauernImSchnitt(mitSpruengen(Array.from({ length: Math.ceil((re - li + 2 * M) / 0.25) + 1 }, (_, i) => li - M + 0.25 * i), vorn)).filter(m => wechsel.every(u => Math.abs(m.t - u) > 0.05));
      // Niedrige Mauern (unter 0.40 m) wären vor der Fassade nur Striche.
      const vorDer = mauernVon(h.koerper).filter(w => w.hoehe >= 0.4).flatMap(w => {
        const zug: { u: number; o: number; z: number }[][] = [[]];
        for (const q of w.punkte) { const dx = q.p[0] - ref.f.o[0], dy = q.p[1] - ref.f.o[1], u = dx * ref.f.d[0] + dy * ref.f.d[1], t = dx * n0[0] + dy * n0[1] + ebeneBei(u), k = v0 - ref.k.koerper.kote!; if (t > 0.05 && t < DAVOR_BIS && u > li - M && u < re + M) zug[zug.length - 1].push({ u, o: q.o + k, z: q.u + k }); else if (zug[zug.length - 1].length) zug.push([]); }
        return zug.filter(l => l.length > 1 && Math.max(...l.map(q => q.u)) - Math.min(...l.map(q => q.u)) >= 0.5).map(l => ({ oben: l.map(q => [q.u, q.o] as [number, number]), unten: l.map(q => [q.u, q.z] as [number, number]) }));
      });
      if (vorDer.length) a.mauernDavor = vorDer;
      const kante = a.mauern.flatMap(m => [m.t - 0.01, m.t + 0.01]), us = [...[0.5, 1, 1.5, 2, 2.5, 3, M / 2, M].flatMap(d => [li - d, re + d]), ...fassaden.flatMap(n => [n.du, n.du + n.a.breite, ...(n.a.boden ?? []).map(q => n.du + q[0])]),
        ...tueren.flatMap(t => [t.m - b - 0.02, t.m - b + 0.02, t.m + b - 0.02, t.m + b + 0.02])].filter(u => a.mauern!.every(m => Math.abs(u - m.t) > 0.025) && wechsel.every(w => Math.abs(u - w) > 0.025)).concat(kante, wechsel.flatMap(u => [u - 0.01, u + 0.01])).sort((x, y) => x - y).filter((u, k, l) => !k || u - l[k - 1] > 0.015);
      /** Vor der Ebene, an der die Linie läuft, liegt nichts mehr. */
      const linie = (t: number) => us.map(u => [u, hoehe(u, Math.max(t, ebeneBei(u)))] as [number, number]);
      a.profil = linie(0);
      const roh = gelaendeAmHaus(ref.k.koerper, gel, true);
      const am = (u: number): Punkt => { const t = ebeneBei(u); return [ref.f.o[0] + u * ref.f.d[0] - t * n0[0], ref.f.o[1] + u * ref.f.d[1] - t * n0[1]]; };
      a.gewachsen = us.map(u => [u, v0 + roh(am(u))]);
      // Rechts neben dem Haus stehen die Koten: das grösste Mass zählt bis zur Hausecke.
      a.erdarbeit = erdarbeiten(a.profil, a.gewachsen, u => u <= re + 0.3, us.map(u => tiefWo(ref.k.koerper, am(u))), ref.k.koerper.abgraben);
      const tiefen = [...new Set([...Array.from({ length: Math.floor(tief / 2) }, (_, k) => 2 * (k + 1)), tief, ...nebenan.filter(n => n.tiefe > 0.05).map(n => n.tiefe - 0.01)])].sort((x, y) => y - x);
      const schichten = tiefen.map(t => ({ tiefe: t, punkte: linie(t), fuss: nebenan.filter(n => Math.abs(n.tiefe - 0.01 - t) < 1e-9).map(n => [n.du, n.du + n.a.breite] as [number, number]) }));
      // Steigt der Hang bis zu einer zurückliegenden Fassade nur um eine Handbreite, ist er die Linie: ein schmaler heller
      // Keil unter ihrer Wand (Maur, Ansicht Nord) liest sich als Spalt.
      // Nur ein Keil, der sich auf beiden Seiten schliesst: wächst der Abstand daneben weiter, spränge die Linie dort, wo sie aufhörte (Bülach: 0.56 m
      // ohne Mauer in der Innenecke).
      const hebt = a.profil.map(([u, z], k) => { const an = fassaden.filter(n => u > n.du - 0.01 && u < n.du + n.a.breite + 0.01); if (!an.length || an.some(n => n.tiefe < ebeneBei(u) + 0.05)) return 0; const bis = Math.min(...an.map(n => n.tiefe)); return Math.max(z, ...schichten.filter(x => x.tiefe < bis).map(x => x.punkte[k][1])) - z; });
      for (let i = 0; i < hebt.length;) { let e = i; while (e < hebt.length && hebt[e] > 0 && hebt[e] < 0.35) e++; if (e === i) { i++; continue; } if ((hebt[i - 1] ?? 0) >= 0.35 || (hebt[e] ?? 0) >= 0.35) hebt.fill(0, i, e); i = e; }
      a.profil = a.profil.map(([u, z], k) => [u, hebt[k] < 0.35 ? z + hebt[k] : z]);
      // Gezeichnet wird, was mehr als eine Handbreite hinter der Linie aufsteigt; auf fast ebenem Boden wären es Striche
      // übereinander. Vor einem zurückliegenden Haus immer.
      let letzte: [number, number][] | null = null;
      const sichtbar = schichten.filter(x => {
        const hoeher = x.punkte.some(([, z], k) => z > a.profil![k][1] + 0.3), neu = !letzte || x.punkte.some(([, z], k) => Math.abs(z - letzte![k][1]) > 0.25);
        if (!x.fuss.length && !(hoeher && neu)) return false;
        letzte = x.punkte; return true;
      });
      if (sichtbar.length) a.schichten = sichtbar.map(({ fuss, ...x }) => (fuss.length ? { ...x, fuss } : x));
    }
    if (nebenan.length) a.nebenan = nebenan;
    aus.push(a);
  }
  return aus.sort((a, b) => ORD.indexOf(a.richtung) - ORD.indexOf(b.richtung));
}

/** Die Ansichten eines Gebäudes, wie Seite, Planset und Bericht sie zeichnen und die Freigabe sie misst: mit allen Häusern der Figur. */
export const ansichtenVon = (p: Pick<Bauprojekt, 'haeuser' | 'wand'>, haus: Haus, gel?: Parameters<typeof ansichten>[2]) => ansichten(haus, p.wand ?? 0.4, gel ?? null, p.haeuser);
/** So viele Läden trägt ein Haus mindestens, sonst bekommt es Einfassungen: zwei Fenster mit je einem Paar. */
const LAEDEN_MIN = 4;
/**
 * Schiebeläden brauchen beidseits der Fenster Platz (zier.ts). Hat ein Haus ihn nicht, trägt es Einfassungen, und der Satz sagt es: sonst nennt er Läden, die keine Ansicht
 * zeigt (2. Januar 2027: an 11 von 20 Häusern mit diesem Motiv). Mehrere Häuser auf einer Parzelle tragen dasselbe Motiv.
 */
export function laedenPruefen(haeuser: Haus[], wand: number, gel?: Parameters<typeof ansichten>[2]): void {
  const mit = haeuser.filter(h => h.gestalt?.kleid?.bild === 'laden');
  if (mit.some(h => ansichten(h, wand, gel ?? null, haeuser).flatMap(a => a.zier).filter(z => z.art === 'laden').length < LAEDEN_MIN))
    for (const h of mit) h.gestalt!.kleid = { ...h.gestalt!.kleid!, bild: 'fasche', bildSatz: 'Fenster mit Einfassung, weil neben ihnen für Schiebeläden kein Platz ist' };
}
