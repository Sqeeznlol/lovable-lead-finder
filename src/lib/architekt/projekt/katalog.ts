/**
 * Die Masse, mit denen das Bauprojekt plant, jedes mit seiner Quelle aus
 * docs/architekt-wissen.md. Was dort nicht steht, ist «Annahme» und sagt es.
 * Hier steht nur, was ein Mass ist; welche Regel es prüft, steht in regeln.ts.
 */
import type { Quelle } from './typen';

const PBG = 'https://www.notes.zh.ch/appl/zhlex_r.nsf/WebView/BDFE23FD4AE7E6E6C1258E3D001CBB62/$File/700.1_7.9.75_134.pdf';
const BBV = 'https://www.notes.zh.ch/appl/zhlex_r.nsf/WebView/31755374B90390C7C1258DFF004BA742/$File/700.21_6.5.81_133.pdf';
const HFA = 'https://hindernisfreie-architektur.ch/wp-content/uploads/2026/01/Richtlinie_WHA_interaktiv.pdf';
const VKF = 'https://ei2.ch/wp-content/uploads/VKF_Flucht_und_Rettungswege.pdf';
const BFU = 'https://bfu.ch/sites/assets/Shop/bfu_2.007.01_Treppen.pdf';
const VSS = 'https://www.citec.ch/wp-content/uploads/2021/12/1184702_VSS-40291_2021-12.pdf';
const WBS = 'https://backend.bwo.admin.ch/fileservice/sdweb-docs-prod-bwoadminch-files/files/2025/04/10/02ca6e0c-e4d2-40da-9fd7-9c0979036a6b.pdf';
const HALTER = 'https://www.bwo.admin.ch/dam/it/sd-web/zphlkkn4yUJ3/guenstiger_mietwohnungsbauistmoeglich-technischerbericht.pdf';
const UNTERAFFOLTERN = 'https://espazium.s3.eu-central-1.amazonaws.com/files/2026-02/Programm_WW_WS_Unteraffoltern_III.pdf';

export const Q = {
  fenster: { art: 'Gesetz', text: '§ 302 Abs. 2 PBG ZH: Fensterfläche mindestens 1/10 der Bodenfläche', url: PBG },
  nord: { art: 'Gesetz', text: '§ 301 PBG ZH: Wohnräume nicht mehrheitlich nach Nordost bis Nordwest', url: PBG },
  zimmer: { art: 'Gesetz', text: '§ 303 Abs. 1 PBG ZH: jeder Raum mindestens 10 m²', url: PBG },
  gaenge: { art: 'Gesetz', text: '§ 305 Abs. 1 PBG ZH: Treppen und Gänge 1.20 m, Haustür 1.00 m', url: PBG },
  kueche: { art: 'Gesetz', text: 'BBV I § 36: Küche einer Mehrzimmerwohnung mindestens 6 m²', url: BBV },
  keller: { art: 'Gesetz', text: 'BBV I § 39: Einstellraum je Wohnung 8 m², bis 2 Zimmer 5 m²', url: BBV },
  liftGross: { art: 'Gesetz', text: 'BBV I § 40: über fünf Geschosse Lift für Krankentransporte, innen 2.10 × 1.10 m', url: BBV },
  zugang: { art: 'Gesetz', text: '§ 239a Abs. 2 PBG ZH: mehr als acht Wohnungen, alle zugänglich', url: PBG },
  zugang5: { art: 'Gesetz', text: '§ 239b PBG ZH: 5 bis 8 Wohnungen, ein Geschoss zugänglich', url: PBG },
  liftKabine: { art: 'Norm', text: 'HFA-Richtlinie Wohnungsbau: Kabine 1.10 × 1.40 m, Tür 0.80 m', url: HFA },
  vorLift: { art: 'Norm', text: 'HFA-Richtlinie Wohnungsbau: vor Lifttür und Hauseingang 1.40 × 1.70 m', url: HFA },
  korridor: { art: 'Norm', text: 'HFA-Richtlinie Wohnungsbau: Korridor mit Türen mindestens 1.20 m', url: HFA },
  bad: { art: 'Empfehlung', text: 'HFA-Richtlinie Wohnungsbau (SIA 500): Sanitärraum mindestens 2.50 × 1.80 m', url: HFA },
  zimmer14: { art: 'Empfehlung', text: 'HFA-Richtlinie Wohnungsbau: ein Zimmer 14 m² mit 3.00 × 4.00 m, weitere 12 m²', url: HFA },
  reduit: { art: 'Empfehlung', text: 'HFA-Richtlinie Wohnungsbau: Abstellräume in keiner Richtung unter 1.40 m', url: HFA },
  balkon: { art: 'Empfehlung', text: 'HFA-Richtlinie Wohnungsbau: Balkone und Loggien 2.00 m tief', url: HFA },
  aussenraum: { art: 'Norm', text: 'WBS 2015: privater Aussenraum 3 bis 6 m², mindestens 1.40 m tief', url: WBS },
  fluchtweg: { art: 'Gesetz', text: 'VKF 16-15 Ziff. 2.4.4: in der Nutzungseinheit höchstens 35 m, Luftlinie', url: VKF },
  fluchtwegZwei: { art: 'Gesetz', text: 'VKF 16-15 Ziff. 2.4.2: über 900 m² Geschossfläche zwei vertikale Fluchtwege', url: VKF },
  treppe: { art: 'Gesetz', text: 'VKF 16-15 Ziff. 2.4.5: gerade Treppen mindestens 1.20 m breit', url: VKF },
  versetzt: { art: 'Gesetz', text: 'VKF 16-15 Ziff. 2.5.1: vertikale Fluchtwege nicht geschossweise versetzt', url: VKF },
  stufe: { art: 'Norm', text: 'SIA 500 (zitiert in bfu 2.007): Steigung höchstens 17.5 cm, Auftritt mindestens 28 cm', url: BFU },
  schritt: { art: 'Empfehlung', text: 'bfu 2.007 Treppen: Schrittmass 2s + a = 63 cm (62 bis 65)', url: BFU },
  parkfeld: { art: 'Norm', text: 'VSS 40 291 Tab. 4: Feld 2.50 × 5.00 m bei 6.50 m Fahrgasse', url: VSS },
  rampe: { art: 'Norm', text: 'VSS 40 291 Ziff. 20.5: Rampe ungedeckt höchstens 15 %', url: VSS },
  flaechenMarkt: { art: 'Praxis', text: 'Halter/BWO 2012: marktübliches Zürcher Projekt 2.5 Zi 67.8, 3.5 Zi 88.9, 4.5 Zi 117.5 m² HNF', url: HALTER },
  dusche: { art: 'Praxis', text: 'Programm Unteraffoltern III: ab 4.5 Zimmern Bad und separates WC', url: UNTERAFFOLTERN },
  steigzone: { art: 'Praxis', text: 'Praxis im Wohnungsbau: Nasszellen übereinander an durchgehenden Steigzonen, tragende Wände übereinander (nicht gelesen)' },
} satisfies Record<string, Quelle>;

const PBG_SZ = 'https://www.lexfind.ch/tolv/259256/de';

/**
 * Das Recht, das je Kanton hinter Lift, Zugänglichkeit und Attika steht. Zürich: PBG ZH. Schwyz: was dort gelesen
 * ist (§ 57 Abs. 3 und § 60 Abs. 3 lit. c PBG Schwyz); die Schwelle von fünf Wohnungen bleibt dort Annahme nach
 * Zürcher Praxis und sagt es. Vorher stand «§ 239b PBG ZH» fest im Code und erst ein Umschreiben danach machte
 * daraus Schwyzer Recht (Gegenprüfung Lachen, 19. Dezember).
 */
export function kantonsRecht(kanton: string | undefined): { lift: string; attika: string; aufbau: string; zugang: Quelle; zugang5: Quelle } {
  if (kanton === 'SZ') {
    const sz = (t: string): Quelle => ({ art: 'Gesetz', text: `§ 57 Abs. 3 PBG Schwyz: Mehrfamilienhäuser ab sechs Wohneinheiten anpassbar für Menschen mit Behinderungen; ${t}: Annahme (Zürcher Praxis)`, url: PBG_SZ });
    return {
      lift: 'Schwelle nach Zürcher Praxis, in Schwyz Annahme',
      attika: '§ 60 Abs. 3 lit. c PBG Schwyz',
      aufbau: 'als kleiner technischer Aufbau, Annahme',
      zugang: sz('alle Wohnungen zugänglich ab mehr als acht'),
      zugang5: sz('die Schwelle der Zugänglichkeit und des Lifts'),
    };
  }
  return { lift: '§ 239b PBG ZH', attika: '§ 292 PBG ZH', aufbau: 'kleinere technisch bedingte Aufbauten zählen nicht zu den Dachaufbauten (§ 292 PBG ZH)', zugang: Q.zugang, zugang5: Q.zugang5 };
}

/** Wände und Raster, Meter. */
export const MASSE = {
  /** Leichte Trennwand. */
  wandLeicht: 0.12,
  /** Tragende Wand zwischen Wohnungen und am Treppenhaus. */
  wandTragend: 0.25,
  /** Ausbauraster, in dem die Wohnungen geteilt werden. */
  raster: 0.3,
  korridor: 1.2,
  zimmerBreiteMin: 3.0,
  zimmerBreiteMax: 4.6,
  /** Tiefe eines Zimmers an der Rückseite, wo ein Korridor davor läuft. */
  zimmerTiefe: 3.94,
  badBreite: 2.5,
  badTiefe: 1.8,
  duscheBreite: 1.8,
  /** Separates WC mit Lavabo, wo die Dusche nicht Platz hat (Annahme, Praxis). */
  wcBreite: 1.2,
  reduitBreite: 1.4,
  nassTiefe: 2.4,
  wohnenTiefeMin: 3.6,
  loggiaTiefe: 2.0,
  loggiaBreite: 3.6,
  tuer: 0.9,
  tuerZimmer: 0.8,
  fensterHoehe: 2.0,
  /** Lichte Breite der beiden Läufe und des Auges. */
  laufBreite: 1.2,
  auge: 0.2,
  podest: 1.3,
  vorplatz: 1.6,
  liftBreite: 1.6,
  liftTiefe: 2.1,
  liftTiefeTrage: 2.6,
  schacht: 0.8,
  kernWand: 0.2,
} as const;

export const MASSE_QUELLE: Quelle = { art: 'Annahme', text: 'Annahme: leichte Wände 0.12 m, tragende 0.25 m, Ausbauraster 0.30 m (Praxis im Wohnungsbau, nicht gelesen)' };

/** Breite des Treppenhauses mit Lift und Schacht entlang der Fassade. */
export const KERN_BREITE = 2 * MASSE.laufBreite + MASSE.auge + MASSE.kernWand + MASSE.liftBreite + MASSE.kernWand + MASSE.schacht;
/**
 * Breite des Treppenhauses ohne Lift: nur die zwei Läufe mit Auge. Unter fünf Wohnungen verlangt das PBG keinen
 * zugänglichen Geschoss (§ 239b erst ab 5, § 239a ab 9 Wohnungen); ein Lift nähme dort ein Fünftel des Geschosses
 * (Bülach, Alte Winterthurerstrasse 5: 18 m² Treppenhaus und Lift neben einer einzigen Wohnung).
 */
export const KERN_BREITE_OHNE_LIFT = 2 * MASSE.laufBreite + MASSE.auge;
/** Ab so vielen Wohnungen im Haus bekommt das Treppenhaus einen Lift (§ 239b PBG ZH). */
export const LIFT_AB_WOHNUNGEN = 5;

/**
 * Wohnungsgrössen, an denen sich die Belegung ausrichtet: Hauptnutzfläche je Zimmerzahl. Die Spannen liegen
 * zwischen dem günstigen und dem marktüblichen Zürcher Projekt (Halter/BWO 2012). Darüber gilt eine Wohnung als gross.
 */
export const GROESSEN: Record<number, { von: number; bis: number }> = {
  1.5: { von: 35, bis: 45 }, 2.5: { von: 55, bis: 70 }, 3.5: { von: 70, bis: 92 }, 4.5: { von: 88, bis: 120 }, 5.5: { von: 105, bis: 140 },
};
export const WEK_MIN: Record<number, number> = { 1.5: 22, 2.5: 28, 3.5: 32, 4.5: 36, 5.5: 40 };
export const WEK_QUELLE: Quelle = { art: 'Annahme', text: 'Annahme: Wohnen/Essen/Küche 28, 32 und 36 m² für 2.5, 3.5 und 4.5 Zimmer (Praxis, nicht gelesen)' };

/** Wohnungsmix als Ziel der Belegung (Annahme, änderbar). */
export const MIX: Record<number, number> = { 2.5: 0.2, 3.5: 0.45, 4.5: 0.35 };
export const MIX_QUELLE: Quelle = { art: 'Annahme', text: 'Annahme: Mix 20 % 2.5, 45 % 3.5, 35 % 4.5 Zimmer (Markt, nicht gelesen)' };
