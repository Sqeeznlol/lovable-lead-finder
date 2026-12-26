/**
 * Der Aufbau der Aussenwand, wie ihn ein Architekt im Fassadenschnitt 1:20
 * zeichnet: Schichten von innen nach aussen mit Dicke und Wärmeleitfähigkeit,
 * daraus der U-Wert und die Dicke, mit der der Grundriss plant.
 *
 *   U = 1 / (Rsi + Σ d/λ + Rse), Rsi 0.13, Rse 0.04 m²K/W; hinter einer
 *   hinterlüfteten Schicht zählt diese nicht, und aussen gilt wie innen 0.13
 *   (SIA 180 / EN ISO 6946, Abschnitt 6.9). λ sind Bemessungswerte der
 *   Baustoffe (SIA 381.101, Annahme bis zum Produkt).
 *   Anforderung: WDV ZH § 9 Abs. 1, Standardlösung 3 und 4 (Erdsonde,
 *   Holz, Fernwärme, Aussenluft-Wärmepumpe) opak 0.15 W/m²K; SL 1 und 2
 *   0.17 (architekt-wissen Z. 314).
 *   Brandschutz der Fassade nach Höhenklasse (VKF 10-15: bis 11 m geringe,
 *   bis 30 m mittlere Höhe); brennbare Bekleidung bei mittlerer Höhe nur mit
 *   Brandriegeln, Brand höchstens zwei Geschosse über das Brandgeschoss
 *   (VKF 14-15 Ziff. 3.1.1; Wissen Z. 275, 299).
 */
import type { Befund, Quelle } from './typen';

export type WandArt = 'putz' | 'holz' | 'klinker';
export interface Schicht { name: string; dicke: number; lambda: number | null; aussen?: boolean }
export interface Wandaufbau {
  art: WandArt;
  name: string;
  /** Wie die Fassade aussieht, ein Satz für die Ansicht. */
  ausdruck: string;
  schichten: Schicht[];
  /** Hinterlüftet: was ausserhalb des Luftraums liegt, zählt im U-Wert nicht. */
  hinterlueftet: boolean;
  brennbar: boolean;
  /** Was am Aufbau angenommen ist, bis ein Produkt gewählt ist (Jury 19. Dezember). */
  annahme?: string;
}

const WDV = 'https://www.notes.zh.ch/appl/zhlex_r.nsf/WebView/D55F0BEE83A6419BC12588A6002450A0/$File/700.211_8.6.22_118.pdf';
const VKF14 = 'https://www.lexfind.ch/tol/24620/de';
const VKF10 = 'https://www.lexfind.ch/tol/24616/de';
export const WAND_QUELLE = {
  uwert: { art: 'Gesetz', text: 'WDV ZH § 9 Abs. 1: Standardlösung 3 und 4 opak höchstens 0.15 W/m²K (SL 1 und 2: 0.17); Rechnung nach SIA 180 / EN ISO 6946 (Rsi 0.13, Rse 0.04)', url: WDV } as Quelle,
  lambda: { art: 'Annahme', text: 'Annahme: λ als Bemessungswerte nach SIA 381.101 (Beton 2.3, Backstein 0.44, Mineralwolle 0.030 bis 0.035, Putz 0.7 bis 0.87 W/mK), bis das Produkt gewählt ist' } as Quelle,
  hoehe: { art: 'Gesetz', text: 'VKF 10-15: geringe Höhe bis 11 m Gesamthöhe, mittlere bis 30 m', url: VKF10 } as Quelle,
  holz: { art: 'Gesetz', text: 'VKF 14-15 Ziff. 3.1.1: brennbare Aussenwandbekleidung bei mittlerer Höhe nur, wenn der Brand höchstens zwei Geschosse über das Brandgeschoss steigt (Brandriegel)', url: VKF14 } as Quelle,
};
/** Höchster U-Wert opak (WDV ZH § 9, SL 3 und 4: Annahme Aussenluft-Wärmepumpe). */
export const U_SOLL = 0.15;
const RSI = 0.13, RSE = 0.04;

export const WANDAUFBAUTEN: Record<WandArt, Wandaufbau> = {
  putz: {
    art: 'putz', name: 'Verputzte Aussendämmung', ausdruck: 'heller Kalkputz, ruhig und glatt', hinterlueftet: false, brennbar: false,
    annahme: 'Annahme: Dämmplatten für verputzte Aussendämmung gibt es bis rund 24 cm, das ist die obere Grenze; dicker nur zweilagig',
    schichten: [
      { name: 'Innenputz', dicke: 0.015, lambda: 0.7 },
      { name: 'Stahlbeton', dicke: 0.2, lambda: 2.3 },
      { name: 'Mineralwolle (Kompaktfassade)', dicke: 0.24, lambda: 0.035 },
      { name: 'Grund- und Deckputz', dicke: 0.015, lambda: 0.87 },
    ],
  },
  holz: {
    art: 'holz', name: 'Hinterlüftete Holzfassade', ausdruck: 'senkrechte Holzschalung, Lärche natur', hinterlueftet: true, brennbar: true,
    schichten: [
      { name: 'Innenputz', dicke: 0.015, lambda: 0.7 },
      { name: 'Stahlbeton', dicke: 0.18, lambda: 2.3 },
      { name: 'Mineralwolle', dicke: 0.22, lambda: 0.032 },
      { name: 'Hinterlüftung, Lattung', dicke: 0.04, lambda: null, aussen: true },
      { name: 'Holzschalung', dicke: 0.024, lambda: null, aussen: true },
    ],
  },
  klinker: {
    art: 'klinker', name: 'Zweischalenmauerwerk mit Klinker', ausdruck: 'Klinker im Läuferverband, warmes Rotbraun', hinterlueftet: true, brennbar: false,
    annahme: 'Annahme: Vormauerung mit Edelstahl-Mauerankern an der tragenden Schale, Lüftungsfugen am Fuss und unter dem Dachrand',
    schichten: [
      { name: 'Innenputz', dicke: 0.015, lambda: 0.7 },
      { name: 'Backstein (tragend)', dicke: 0.15, lambda: 0.44 },
      { name: 'Mineralwolle (Kerndämmplatte)', dicke: 0.2, lambda: 0.03 },
      { name: 'Luftschicht mit Mauerankern aus Edelstahl', dicke: 0.03, lambda: null, aussen: true },
      { name: 'Klinker (Vormauerung)', dicke: 0.12, lambda: null, aussen: true },
    ],
  },
};

export const wandDicke = (a: Wandaufbau) => Math.round(a.schichten.reduce((s, x) => s + x.dicke, 0) * 1000) / 1000;

/** U-Wert in W/m²K, auf drei Stellen. */
export function uWert(a: Wandaufbau): number {
  const r = a.schichten.filter(x => !x.aussen && x.lambda).reduce((s, x) => s + x.dicke / x.lambda!, 0);
  return Math.round((1 / (RSI + r + (a.hinterlueftet ? RSI : RSE))) * 1000) / 1000;
}

export type Hoehenklasse = 'gering' | 'mittel' | 'hoch';
export const hoehenklasse = (gesamthoehe: number): Hoehenklasse => (gesamthoehe <= 11 ? 'gering' : gesamthoehe <= 30 ? 'mittel' : 'hoch');

const de = (n: number, s = 2) => n.toLocaleString('de-CH', { minimumFractionDigits: s, maximumFractionDigits: s });

/** Befunde zur Aussenwand: U-Wert und Brandschutz der Fassade. */
export function wandBefunde(a: Wandaufbau, gesamthoehe: number): Befund[] {
  const u = uWert(a), hk = hoehenklasse(gesamthoehe);
  const out: Befund[] = [
    { regel: 'U-Wert der Aussenwand', ist: `${de(u, 3)} W/m²K bei ${de(wandDicke(a) * 100, 0)} cm`, soll: `höchstens ${de(U_SOLL)} W/m²K`, ok: u <= U_SOLL, hart: true, quelle: WAND_QUELLE.uwert },
  ];
  const klasse = hk === 'gering' ? 'geringe Höhe' : hk === 'mittel' ? 'mittlere Höhe' : 'Hochhaus';
  if (a.brennbar) out.push({
    regel: 'Brandschutz der Fassade', ist: `${klasse} (${de(gesamthoehe, 1)} m), Holzschalung brennbar${hk === 'gering' ? '' : ': Brandriegel aus Stahlblech je Geschoss nötig'}`,
    soll: hk === 'gering' ? 'bis 11 m keine Anforderung an die Bekleidung' : 'Brand höchstens zwei Geschosse über das Brandgeschoss', ok: hk === 'gering', hart: hk === 'hoch', quelle: hk === 'gering' ? WAND_QUELLE.hoehe : WAND_QUELLE.holz,
  });
  else out.push({ regel: 'Brandschutz der Fassade', ist: `${klasse} (${de(gesamthoehe, 1)} m), Bekleidung nicht brennbar (RF1)`, soll: 'RF1 erfüllt jede Höhenklasse bis 30 m', ok: hk !== 'hoch', hart: hk === 'hoch', quelle: WAND_QUELLE.hoehe });
  return out;
}

/**
 * Die übrigen Aufbauten des Fassadenschnitts (Lücke 6, docs/smart-architekt.md): Geschossdecke, Flachdach und Wand
 * gegen Erdreich, von oben nach unten bzw. von innen nach aussen. Die Decke ist 0.30 m dick wie in der Ansicht und im
 * Schnitt (Annahme der Studie); das Dach trägt Dämmung für denselben U-Wert wie die Wand, das Untergeschoss steht in
 * Beton mit Perimeterdämmung (Annahme bis zum Produkt, λ wie oben).
 * Schraffuren nach architekt-wissen «Aus echten Plänen», Darstellung 12 (ab 1:50 Baustoff-Schraffuren mit Legende:
 * Beton Kreuz, Mauerwerk Diagonale, Dämmung Welle, Leichtbau leer; Beleg BP100 S. 21-27).
 */
export type Baustoff = 'beton' | 'mauerwerk' | 'daemmung' | 'putz' | 'holz' | 'luft' | 'estrich' | 'abdichtung' | 'kies' | 'erdreich';
export const SCHRAFFUR: Record<Baustoff, { name: string; muster: 'kreuz' | 'diagonale' | 'welle' | 'leer' | 'punkte' | 'voll' | 'erde' }> = {
  beton: { name: 'Stahlbeton', muster: 'kreuz' },
  mauerwerk: { name: 'Mauerwerk, Klinker', muster: 'diagonale' },
  daemmung: { name: 'Wärmedämmung', muster: 'welle' },
  putz: { name: 'Putz, Belag', muster: 'voll' },
  holz: { name: 'Holz, Lattung', muster: 'leer' },
  luft: { name: 'Luftschicht', muster: 'leer' },
  estrich: { name: 'Unterlagsboden', muster: 'punkte' },
  abdichtung: { name: 'Abdichtung', muster: 'voll' },
  kies: { name: 'Kies, Substrat', muster: 'punkte' },
  erdreich: { name: 'Erdreich', muster: 'erde' },
};
export function baustoff(name: string): Baustoff {
  if (/beton/i.test(name)) return 'beton';
  if (/backstein|klinker|mauer/i.test(name)) return 'mauerwerk';
  if (/wolle|dämm|xps|pur|trittschall/i.test(name)) return 'daemmung';
  if (/luft|hinterl/i.test(name)) return 'luft';
  if (/holz|latt/i.test(name)) return 'holz';
  if (/unterlags|estrich/i.test(name)) return 'estrich';
  if (/abdicht|bitumen|dampf/i.test(name)) return 'abdichtung';
  if (/kies|substrat|begrün/i.test(name)) return 'kies';
  return 'putz';
}
export interface Aufbau { name: string; schichten: Schicht[] }
export const DECKE: Aufbau = { name: 'Geschossdecke', schichten: [
  { name: 'Bodenbelag', dicke: 0.01, lambda: null },
  { name: 'Unterlagsboden mit Bodenheizung', dicke: 0.07, lambda: 1.4 },
  { name: 'Trittschalldämmung', dicke: 0.02, lambda: 0.035 },
  { name: 'Stahlbeton', dicke: 0.2, lambda: 2.3 },
] };
export const DACH: Aufbau = { name: 'Flachdach, extensiv begrünt', schichten: [
  { name: 'Substrat, Begrünung', dicke: 0.08, lambda: null },
  { name: 'Abdichtung zweilagig', dicke: 0.01, lambda: null },
  { name: 'Wärmedämmung PUR', dicke: 0.18, lambda: 0.025 },
  { name: 'Dampfbremse', dicke: 0.005, lambda: null },
  { name: 'Stahlbeton', dicke: 0.22, lambda: 2.3 },
] };
/** Schrägdach, von aussen nach innen; zusammen 0.40 m senkrecht bei 30° (DACH_AUFBAU), Dicken quer zur Dachfläche. */
export const SCHRAEGDACH: Aufbau = { name: 'Schrägdach, hinterlüftet', schichten: [
  { name: 'Tonziegel auf Lattung', dicke: 0.06, lambda: null },
  { name: 'Konterlattung, Hinterlüftung', dicke: 0.045, lambda: null },
  { name: 'Unterdach Holzfaserdämmung', dicke: 0.035, lambda: 0.045 },
  { name: 'Sparren, dazwischen Dämmung Steinwolle', dicke: 0.18, lambda: 0.045 },
  { name: 'Dampfbremse und Gipskarton', dicke: 0.025, lambda: null },
] };
/**
 * Boden über Terrain im Erdgeschoss ohne Untergeschoss: Bodenplatte 0.30 m (architekt-wissen Z. 405: max(0.30, 0.10 ×
 * Geschosse), Praxis), darunter Wärmedämmung und Magerbeton (Annahme bis zum Bauingenieur und zum Energienachweis).
 */
/** Decke über dem unbeheizten Keller: Geschossdecke mit Dämmung darunter (Annahme: Dicke wie unter der Bodenplatte). */
export const KELLERDECKE: Aufbau = { name: 'Decke über dem Keller', schichten: [
  { name: 'Bodenbelag', dicke: 0.01, lambda: null },
  { name: 'Unterlagsboden mit Bodenheizung', dicke: 0.07, lambda: 1.4 },
  { name: 'Trittschalldämmung', dicke: 0.02, lambda: 0.035 },
  { name: 'Kellerdecke Stahlbeton', dicke: 0.2, lambda: 2.3 },
  { name: 'Dämmung unter der Kellerdecke', dicke: 0.12, lambda: 0.035 },
] };
export const BODENPLATTE: Aufbau = { name: 'Boden über Terrain', schichten: [
  { name: 'Bodenbelag', dicke: 0.01, lambda: null },
  { name: 'Unterlagsboden mit Bodenheizung', dicke: 0.07, lambda: 1.4 },
  { name: 'Trittschalldämmung', dicke: 0.02, lambda: 0.035 },
  { name: 'Bodenplatte Stahlbeton', dicke: 0.3, lambda: 2.3 },
  { name: 'Wärmedämmung XPS', dicke: 0.12, lambda: 0.035 },
  { name: 'Magerbeton', dicke: 0.05, lambda: null },
] };
export const ERDREICH: Aufbau = { name: 'Wand gegen Erdreich', schichten: [
  { name: 'Stahlbeton (wasserdicht)', dicke: 0.25, lambda: 2.3 },
  { name: 'Abdichtung', dicke: 0.005, lambda: null },
  { name: 'Perimeterdämmung XPS', dicke: 0.16, lambda: 0.035 },
] };
export const AUFBAU_QUELLE: Quelle = { art: 'Annahme', text: 'Annahme: Decke 0.30 m (Belag 1, Unterlagsboden 7, Trittschall 2, Beton 20 cm), Flachdach begrünt mit PUR 18 cm, Untergeschoss Beton 25 cm mit XPS 16 cm; Schraffuren nach den Planbeilagen 1:50/1:20 echter Bauprojekte' };
export const aufbauDicke = (a: Aufbau) => Math.round(a.schichten.reduce((s, x) => s + x.dicke, 0) * 1000) / 1000;
/** U-Wert eines Aufbaus (Dach: Rse 0.04; gegen Erdreich ohne Erdreich gerechnet, auf der sicheren Seite). */
export const uAufbau = (a: Aufbau) => Math.round((1 / (RSI + a.schichten.filter(x => x.lambda).reduce((s, x) => s + x.dicke / x.lambda!, 0) + RSE)) * 1000) / 1000;
/** Decke über dem Raum: was von der Geschosshöhe abgeht, bis zur lichten Höhe. */
export const DECKE_DICKE = aufbauDicke(DECKE);
