/**
 * Was um die Häuser liegt, wie ein Architekt es im Lageplan zeichnet:
 * der Hauseingang an der Zugangsseite mit Vorplatz und Weg zur Strasse,
 * die Gärten der Erdgeschosswohnungen mit Sitzplatz zur Wohnseite und die
 * Fläche, die für Spiel und Erholung bleibt.
 *
 *   Vorplatz vor dem Hauseingang 1.40 × 1.70 m eben (HFA-Richtlinie WHA,
 *   architekt-wissen Z. 36); Wege höchstens 6 %, sonst Rampe von Höhe ÷ 0.06,
 *   Hauptweg 1.80 m breit (WHA Kap. 1). Sitzplatz 2.00 m tief wie Balkon und
 *   Loggia (HFA; Programm Unteraffoltern III). EG-Wohnungen mit Garten und
 *   Vorzone (PWG Schürgistrasse, Jury S. 35). Spiel- und Erholungsflächen:
 *   § 248 PBG «in angemessenem Umfang»; Kloten Art. 24 BZO ab acht Wohnungen
 *   20 % der Wohn- und Arbeitsflächen.
 *
 * Der private Garten reicht von der Wohnseite bis zur Tiefe des
 * Grundabstands (Annahme: was dahinter liegt, bleibt gemeinsam), im
 * Grundstück und nicht unter einem anderen Haus.
 */
import { abstandPunktStrecke, enthaelt, flaecheMass, gemeinsam, kanten, ohne, rahmen, vereint, weite, type Flaeche, type Punkt } from '@/lib/architekt/geometrie';
import { HANG } from '@/lib/architekt/volumen';
import { MINDESTABSTAND } from '@/lib/architekt/baufeld';
import { KELLER_SICHTBAR } from '@/lib/architekt/hanggeschoss';
import type { Baurecht, Variante } from '@/lib/architekt/typen';
import { fassadenstueck, platzName, vorFassade } from './aussenplatz';
import { eingaengeVon, eingangPunkt, schwelleVon, vorEingang } from './eingang';
import { band, PARK, parkierung } from './garage';
import { wohnungenJeTreppe } from './gast';
import { kellerOben } from './gelaende-neu';
import { boeschung, gelaendeHoehe, GRUBE, himmelsrichtung, sonnenAnteil, zurGrenze } from './ort';
import { WEG, WEG_NOT, wegprofil, type Wegprofil } from './weg';
import { belagVorGlas, glasVon, insHaus } from './vor-glas';
import { einmuenden, wegeZu, wegLand, wegSuchen } from './wegnetz';
import { kantonsRecht, LIFT_AB_WOHNUNGEN } from './katalog';
import type { Befund, Haus, Quelle, Rechteck, Seite, Tiefgarage, Wohnung } from './typen';

const HFA = 'https://hindernisfreie-architektur.ch/wp-content/uploads/2026/01/Richtlinie_WHA_interaktiv.pdf';
const PWG = 'https://www.pwg.ch/fileadmin/user_upload/Sch%C3%BCrgistrasse_60__62_Jurybericht_Ersatzneubau_web.pdf';
const PBG = 'https://www.notes.zh.ch/appl/zhlex_r.nsf/WebView/3B9E9F2232301FF3C1258D2A00290112/$File/700.1_7.9.75_131.pdf';

export const AUSSEN = {
  /** Vorplatz vor dem Hauseingang: tief × breit, Meter. */
  vorplatz: { tiefe: 1.4, breite: 1.7 },
  sitzplatz: 2.0,
  hauptweg: 1.8,
};
/** Weiter als `ab` Meter von der Strasse braucht ein Haus einen befahrbaren Weg, 3.50 m breit (Annahme; die Richtlinie der Feuerwehr ist nicht gelesen). */
export const NOTZUFAHRT = { ab: 50, breite: 3.5 };
/** Breite des Wegs zur Haustür: 1.80 m; hat der auf dem eigenen Land keinen Platz, schmaler bis zum Nebenweg (WHA Kap. 1), mit Befund. Darunter keiner. */
export const WEG_BREITEN = [1.8, 1.5, 1.2] as const;
/** Ein Weg entlang statt einer Strasse als Ziel zählt wie so viele Meter Umweg (Annahme: Umzug und Post kommen von der Strasse). */
const NUR_WEG = 10;
/** Um so viel kürzer muss der eigene Belag werden, damit ein Weg in einen anderen mündet, statt neben ihm zur Strasse zu laufen, Meter (Annahme). */
const MUENDEN_AB = 3;
/** So viel länger darf ein Weg werden, um einen Garten nicht zu queren: 20 m oder ein Drittel (Annahme). */
const umweg = (laenge: number) => Math.max(20, laenge / 3);
/** So weit bleibt ein Weg vor einer Fassade, wenn er höher als deren Brüstung liegt, Meter (Annahme). */
const FENSTER_FREI = 2.6, /** Ab dieser Höhe über dem Boden des Erdgeschosses hält ihn dort eine Mauer (stuetzmauer.ts), Meter. */ MAUER_AB = 0.3;
export const AUSSEN_QUELLE = {
  vorplatz: { art: 'Norm', text: 'HFA-Richtlinie WHA: vor Lifttüren und Hauseingang ebene Fläche mindestens 1.40 × 1.70 m', url: HFA } as Quelle,
  weg: { art: 'Norm', text: 'WHA Kap. 1 Zugang: Wege höchstens 6 % Neigung, Hauptweg 1.80 m; steiler eine Rampe bis 12 %', url: HFA } as Quelle,
  garten: { art: 'Praxis', text: 'PWG Schürgistrasse, Jurybericht S. 35: EG-Wohnungen mit Garten und Vorzone; Sitzplatz 2.00 m tief wie Balkon (HFA)', url: PWG } as Quelle,
  spiel: { art: 'Gesetz', text: '§ 248 PBG ZH: bei Mehrfamilienhäusern Spiel-, Garten- oder Ruheflächen in angemessenem Umfang', url: PBG } as Quelle,
  kloten: { art: 'Gesetz', text: 'BZO Kloten Art. 24: ab acht Wohnungen Spiel- und Erholungsflächen mindestens 20 % der Wohn- und Arbeitsflächen' } as Quelle,
  lage: { art: 'Annahme', text: 'Annahme: Hauseingang am Treppenhaus, an der Stirnseite oder an der Rückseite; Weg auf kürzester Strecke um die Häuser zur Mitte der Strassengrenze' } as Quelle,
  sonne: { art: 'Praxis', text: 'PWG Schürgistrasse, Jurybericht S. 35: im EG keine Nebenräume an der Sonnenseite, EG-Wohnungen mit Garten; Garten vor der sonnigsten Fassade der Wohnung, die nicht an der Strasse liegt (Sonnenstunden am 20. März)', url: PWG } as Quelle,
  hang: { art: 'Gesetz', text: '§ 302 Abs. 2 PBG: Fenster von Wohnräumen über dem Erdreich; am Hang liegt der Sockel nur talseitig frei, dort die Gärten', url: PBG } as Quelle,
};

export interface Eingang {
  haus: string;
  /** Mitte der Haustür und Vorplatz davor, im Landesnetz. */
  tuer: Punkt;
  vorplatz: Flaeche;
  /** Weg vom Vorplatz zur Strasse; null ohne Zugang. */
  weg: Punkt[] | null;
  laenge: number;
  /** Steilstes Stück des Wegs ausserhalb der Treppe, Anteil; ohne Profil das des Geländes; null ohne Gelände. */
  gefaelle: number | null;
  /** Der Weg Höhe um Höhe (weg.ts), mit seiner Treppe; null ohne Gelände, oder wo auch eine Treppe keinen Platz hat. */
  profil: Wegprofil | null;
  /** Stufenlos von der Strasse bis zur Haustür: höchstens 6 % und keine Stufe; null ohne Gelände. */
  stufenlos: boolean | null;
  /** Schwelle der Haustür über dem gewachsenen Gelände davor, Meter; null ohne Gelände. */
  schwelle: number | null;
  /** Die Strasse liegt vor der Wohnseite: der Weg führt um das Haus. */
  umDasHaus: boolean;
  /** Breite, Meter: 1.80 als Fussweg, 3.50 als Weg, den Feuerwehr und Umzugswagen befahren (`NOTZUFAHRT`). */
  breite: number;
  /** Der Weg läuft durch den Sitzplatz einer Wohnung, weil es daneben nicht geht. */
  durchSitzplatz: boolean;
  /** Der Weg liegt in seiner ganzen Breite auf dem eigenen Land; ein anderer wird nicht gezeichnet. */
  aufLand: boolean;
  /** Warum kein Weg gezeichnet ist: auf dem eigenen Land zu schmal, oder so steil, dass auch Treppen nicht aufgehen. */
  ohne?: 'schmal' | 'steil';
  /** Wo er in einen anderen Weg oder in die Zufahrt mündet. */
  an?: Punkt;
  /** Am meisten abgegraben und aufgeschüttet auf Vorplatz und Weg, Meter; null ohne Gelände. */
  erde: { ab: number; auf: number } | null;
  /** Dasselbe, wie es die Ansichten neben der Haustür zeigen: an der Fassade liegt das Gelände oft tiefer als auf der Mitte des Wegs (erde-eingang.ts). */
  erdeBild?: { ab: number; auf: number };
  /** An welcher Seite des Hauses die Haustür liegt (eingang.ts). */
  seite: Seite;
  /** Die Haustür führt auf das Zwischenpodest (eingang.ts): so viele Stufen sind es von dort im Haus bis ins Erdgeschoss. */
  imHaus?: { stufen: number; hoehe: number };
}

export interface Garten {
  nr: string; haus: string; sitzplatz: Flaeche; garten: Flaeche; m2: number; sitzplatzM2: number;
  /** Vor welcher Fassade der Wohnung, und wie viel Sonne sie am 20. März hat (Anteil der Sonnenstunden). */
  seite: Seite; sonne: number | null;
  /** Im Sockel am Hang (talseitig) statt im Erdgeschoss. */
  sockel: boolean;
}

export interface Aussenraum {
  eingaenge: Eingang[];
  gaerten: Garten[];
  /** Was vom Grundstück für Spiel und Erholung bleibt, m², und was die Gemeinde verlangt (null: nicht beziffert). */
  frei: { m2: number; soll: number | null };
  /** Parkplätze, Zufahrt, Tiefgarage und Keller (garage.ts). */
  park: Tiefgarage | null;
  befunde: Befund[];
}

const de = (n: number, s = 0) => n.toLocaleString('de-CH', { minimumFractionDigits: s, maximumFractionDigits: s });

/**
 * Breite der gezeichneten Wege für Legende und Plantext: «Weg 1.80 m», oder von bis, wo zwischen Haus und Grenze nur ein schmalerer Platz hat
 * (vorher stand überall 1.80 m). Ohne Weg nur, dass keiner da ist.
 */
export function wegBreiten(e: Pick<Eingang, 'weg' | 'breite'>[]): string {
  const b = e.filter(x => x.weg).map(x => x.breite), lo = Math.min(...b), hi = Math.max(...b);
  return !b.length ? 'kein Weg gezeichnet' : hi - lo < 0.01 ? `Weg ${hi.toFixed(2)} m` : `Wege ${lo.toFixed(2)} bis ${hi.toFixed(2)} m`;
}
/** Wie man von der Strasse zur Haustür kommt, in einem Satz. */
export function wegText(e: Pick<Eingang, 'profil' | 'laenge' | 'ohne' | 'erde' | 'erdeBild' | 'imHaus'>): string {
  const p = e.profil;
  if (e.ohne) return e.ohne === 'schmal' ? 'offen: auf dem eigenen Land hat zwischen Häusern und Grenze kein Weg von 1.20 m Breite Platz, keiner gezeichnet' : 'offen: weder ein Weg mit 6 % noch Treppen gehen auf dem Gelände auf, kein Weg gezeichnet';
  if (!p) return `${de(e.laenge)} m, Gelände nicht geladen`;
  const ab = Math.max(p.abgraben, e.erde?.ab ?? 0, e.erdeBild?.ab ?? 0), auf = Math.max(p.aufschuetten, e.erde?.auf ?? 0, e.erdeBild?.auf ?? 0);
  const erde = [ab > 0.3 ? `bis ${de(ab, 2)} m abgegraben` : '', auf > 0.3 ? `bis ${de(auf, 2)} m aufgeschüttet` : ''].filter(Boolean).join(', ');
  const innen = e.imHaus ? `Haustür auf dem Zwischenpodest, im Haus ${e.imHaus.stufen} Stufen, ${de(e.imHaus.hoehe, 2)} m, bis zur nächsten Wohnung` : '';
  return `${innen && !p.treppen.length ? `nicht stufenlos: ${innen}; der Weg höchstens ${de(p.neigung * 100)} %` : p.treppen.length ? `nicht stufenlos: ${innen ? `${innen}; ` : ''}${p.treppen.length > 1 ? 'Aussentreppen' : 'Aussentreppe'} mit ${p.treppen.map(t => `${t.stufen} Stufen, ${de(t.hoehe, 2)} m hoch`).join(' und ')}, sonst höchstens ${de(p.neigung * 100)} %` : `stufenlos, höchstens ${de(p.neigung * 100)} % (gewachsenes Gelände bis ${de(p.gelaende * 100)} %)`}${erde ? `, ${erde}` : ''}`;
}

/** Der Zugang in einem Satz für das Planset: stufenlos, oder welche Häuser Stufen haben und welche keinen Weg. */
export function zugangSatz(l: Pick<Eingang, 'haus' | 'profil' | 'ohne' | 'stufenlos' | 'imHaus'>[]): string {
  const stufen = l.filter(e => e.profil?.treppen.length), ohne = l.filter(e => e.ohne);
  const teil = [stufen.length ? `Zugang nicht stufenlos: ${stufen.map(e => `${l.length > 1 ? `${e.haus} ` : ''}Aussentreppe mit ${e.profil!.treppen.map(t => `${t.stufen} Stufen (${de(t.hoehe, 2)} m)`).join(' und ')}`).join('; ')}` : '', l.some(e => e.imHaus) ? `Haustür auf dem Zwischenpodest: ${l.filter(e => e.imHaus).map(e => `${e.haus} ${e.imHaus!.stufen} Stufen im Haus`).join(', ')}` : '', ohne.length ? `ohne begehbaren Weg: ${ohne.map(e => e.haus).join(', ')}` : ''].filter(Boolean);
  return teil.length ? `${teil.join('; ')}.` : l.length && l.every(e => e.stufenlos) ? 'Zugang stufenlos.' : '';
}

interface Belegt { profil: Pick<Wegprofil, 'punkte'> | null; breite: number }
/** Ob zwei Wege in ihrer Breite übereinanderliegen und dort mehr als 18 cm verschieden hoch sind, eine Stufe, gemessen an ihren Punkten. */
export const uebereinander = (a: Belegt, b: Belegt): boolean => ueberPunkte(a, b, true) > 0;
/** Höhe eines Wegs an der Stelle seiner Achse, die `p` am nächsten liegt; null, wo sie `nah` Meter oder weiter weg ist. */
function hoeheAuf(B: { p: Punkt; z: number }[], p: Punkt, nah: number): number | null {
  let best = nah, z: number | null = null;
  const x = p[0], y = p[1];
  for (let i = 1; i < B.length; i++) {
    const o = B[i - 1], q = B[i], ox = o.p[0], oy = o.p[1], qx = q.p[0], qy = q.p[1], um = best + 1e-6;
    // Liegt schon das Rechteck um das Stück weiter weg, wird es nicht gemessen.
    if ((ox > x + um && qx > x + um) || (ox < x - um && qx < x - um) || (oy > y + um && qy > y + um) || (oy < y - um && qy < y - um)) continue;
    const l = (q.p[0] - o.p[0]) ** 2 + (q.p[1] - o.p[1]) ** 2, t = l < 1e-9 ? 0 : Math.max(0, Math.min(1, ((p[0] - o.p[0]) * (q.p[0] - o.p[0]) + (p[1] - o.p[1]) * (q.p[1] - o.p[1])) / l)), d = weite(o.p[0] + (q.p[0] - o.p[0]) * t - p[0], o.p[1] + (q.p[1] - o.p[1]) * t - p[1]);
    if (d < best) { best = d; z = o.z + (q.z - o.z) * t; }
  }
  return z;
}
/** An wie vielen Punkten des ersten das so ist (`eins`: beim ersten ist Schluss). */
function ueberPunkte(a: Belegt, b: Belegt, eins = false): number {
  const nah = (a.breite + b.breite) / 2 - 0.1, B = b.profil?.punkte ?? [], P = a.profil?.punkte ?? [];
  // Die meisten Punkte liegen nicht einmal im Rechteck um den anderen Weg.
  const x0 = Math.min(...B.map(q => q.p[0])) - nah, x1 = Math.max(...B.map(q => q.p[0])) + nah, y0 = Math.min(...B.map(q => q.p[1])) - nah, y1 = Math.max(...B.map(q => q.p[1])) + nah;
  const drueber = ({ p, z }: { p: Punkt; z: number }) => { if (p[0] < x0 || p[0] > x1 || p[1] < y0 || p[1] > y1) return false; const h = hoeheAuf(B, p, nah); return h != null && Math.abs(h - z) > 0.18; };
  return eins ? Number(P.some(drueber)) : P.filter(drueber).length;
}
/** Das Achssystem eines Hauses ins Landesnetz (wie `achsen` in index.ts, ohne Abhängigkeit im Kreis). */
function insNetz(h: Haus) {
  const k = h.koerper, vorn = h.vorn;
  const ex: Punkt = [Math.cos(vorn + Math.PI / 2), Math.sin(vorn + Math.PI / 2)], ey: Punkt = [Math.cos(vorn), Math.sin(vorn)];
  return ([x, y]: Punkt): Punkt => [k.mitte[0] + (x - k.laenge / 2) * ex[0] + (y - k.tiefe / 2) * ey[0], k.mitte[1] + (x - k.laenge / 2) * ex[1] + (y - k.tiefe / 2) * ey[1]];
}
const winkelVon = (h: Haus, sd: Seite) => (sd === 'vorn' ? h.vorn : sd === 'hinten' ? h.vorn + Math.PI : sd === 'ende' ? h.vorn + Math.PI / 2 : h.vorn - Math.PI / 2);

const rechteck = (P: (p: Punkt) => Punkt, x0: number, y0: number, x1: number, y1: number): Flaeche => [[[P([x0, y0]), P([x1, y0]), P([x1, y1]), P([x0, y1])]]];

/** So weit um eine Mündung gleichen sich Zufahrt und Weg auf der Fläche an, Meter (Annahme). */
const ANSCHLUSS = 5;
/** Um so viel darf die Erdarbeit am Zugang über dem Mass liegen, bevor sie zählt, Meter: das Gelände des Bundes ist selbst nur auf Zentimeter genau. */
export const ERDE_GENAU = 0.05;
/** Der Bogen im Zugang, der Stufen erspart: bis zu welcher Höhe, wie eng gesucht wird und wie viele Lagen, Meter. Annahme. */
export const BOGEN = { hoehe: 1.3, raster: 3, versuche: 60 };
/** Die Grundrisse der Häuser einer Variante, je Variante dieselbe Liste: so gilt das Wegnetz für alle Projekte darin. */
const RECHTECKE = new WeakMap<Variante['koerper'], Punkt[][]>();
const rechteckeVon = (v: Pick<Variante, 'koerper'>): Punkt[][] => { const da = RECHTECKE.get(v.koerper) ?? v.koerper.map(k => k.geschosse.find(g => g.art !== 'attika')!.umriss); RECHTECKE.set(v.koerper, da); return da; };

export function aussenraum(v: Variante, haeuser: Haus[], wohnungen: Wohnung[], hnf: number, recht?: Partial<Pick<Baurecht, 'gemeinde' | 'grundabstand'>> & { kanton?: string }): Aussenraum {
  const grund = v.baufeld.grundstueck;
  const ort = v.ort ?? null;
  const fuss: Flaeche = v.koerper.map(k => [k.geschosse.find(g => g.art !== 'attika')!.umriss]);
  const rechtecke = rechteckeVon(v);
  const eingaenge: Eingang[] = [], gaerten: Garten[] = [], ohneGarten: string[] = [];
  const tiefeGarten = recht?.grundabstand?.wert ?? MINDESTABSTAND;

  // Als ganze Rechtecke, auch wo die Grenze eine Ecke abschneidet: das Wegnetz kennt nur vier Ecken.
  const sitze: Punkt[][] = [], privat: Punkt[][] = [];
  const starts: { h: Haus; eg: Haus['grundrisse'][number]; seite: Seite; start: Punkt; /** Schwelle über dem Erdgeschoss (Haustür auf dem Zwischenpodest), Meter. */ hoehe: number }[] = [];
  for (const h of haeuser) {
    const P = insNetz(h);
    const T = h.koerper.tiefe;
    const eg = h.grundrisse.find(g => g.geschoss.name === 'Erdgeschoss') ?? h.grundrisse.find(g => g.geschoss.art === 'voll');
    if (!eg) continue;
    // Der Hauseingang liegt, wo der Grundriss die Haustür zeichnet (eingang.ts): an der Stirnseite am Geschosspodest oder an
    // der Rückseite neben der Treppe. Die Rückseite ist die Zugangsseite, wo eine Strasse an einer Längsseite liegt (ort.ts,
    // grundrissAmOrt). Jedes Treppenhaus hat seinen eigenen Eingang mit dem kürzesten Weg zur Strasse.
    const tueren = eingaengeVon(h);
    for (const [ki, e] of tueren.entries()) {
      const { p: tp, n } = eingangPunkt(e, h.koerper), vor = vorEingang(e, h.koerper);
      const tuer = P(tp), vorplatz = rechteck(P, vor.x0, vor.y0, vor.x1, vor.y1), aussenKante = P([tp[0] + n[0] * AUSSEN.vorplatz.tiefe, tp[1] + n[1] * AUSSEN.vorplatz.tiefe]);
      starts.push({ h, eg, seite: e.seite, start: aussenKante, hoehe: schwelleVon(e) });
      eingaenge.push({ haus: tueren.length > 1 ? `${h.name}, Treppenhaus ${ki + 1}` : h.name, tuer, vorplatz, weg: null, breite: AUSSEN.hauptweg, laenge: 0, gefaelle: null, profil: null, stufenlos: null, schwelle: null, umDasHaus: false, aufLand: true, durchSitzplatz: false, erde: null, seite: e.seite, ...(e.hoehe ? { imHaus: { stufen: Math.round(e.hoehe / eg.kerne[e.kern].steigung), hoehe: e.hoehe } } : {}) });
    }
    // Gärten: vor jeder Wohnung mit Sitzplatz. Welche das sind, steht mit dem Grundriss fest (aussenplatz.ts): vor dem
    // Wohnen, wo der Boden auf der Höhe des Geländes liegt, ruhige Seiten zuerst, dann die sonnigste (PWG S. 35).
    const L = h.koerper.laenge;
    const vorplaetze = eingaenge.filter(e => e.haus.startsWith(h.name)).map(e => e.vorplatz);
    const rein = (f: Flaeche) => ohne(gemeinsam(f, grund), fuss, ...vorplaetze);
    const flaeche = (r: Rechteck) => rechteck(P, r.x0, r.y0, r.x1, r.y1);
    for (const g of h.grundrisse) {
      const liste: NonNullable<typeof g.garten> = [];
      for (const w of g.wohnungen) {
        const ap = w.aussenplatz;
        if (ap?.art !== 'sitzplatz') continue;
        const ganz = fassadenstueck(w.raeume, ap.seite, g.band)!;
        const gartenGanz = flaeche(vorFassade(ap.seite, ganz[0], ganz[1], tiefeGarten, L, T)), garten = rein(gartenGanz), sitzplatz = rein(flaeche(ap.rechteck));
        gaerten.push({ nr: w.nr, haus: h.name, garten, sitzplatz, m2: flaecheMass(garten), sitzplatzM2: flaecheMass(sitzplatz), seite: ap.seite, sonne: ort ? sonnenAnteil(winkelVon(h, ap.seite), ort) : null, sockel: g.geschoss.art === 'unter' });
        liste.push({ nr: w.nr, seite: ap.seite, sitzplatz: ap.rechteck });
        sitze.push(...flaeche(ap.rechteck).map(q => q[0].slice(0, 4)));
        privat.push(...gartenGanz.map(q => q[0].slice(0, 4)));
      }
      if (liste.length) g.garten = liste;
    }
    // Erdgeschosswohnungen, deren Boden nicht auf der Höhe des Geländes liegt, haben keinen Garten.
    if (!gaerten.some(g => g.haus === h.name && g.sockel)) ohneGarten.push(...eg.wohnungen.filter(w => w.aussenplatz?.art !== 'sitzplatz').map(w => `${w.nr} (${w.aussenplatz ? platzName(w.aussenplatz.art) : 'kein Aussenraum'})`));
  }

  // Neben einem Keller ohne Wohnräume, der dafür aufgeschüttet wird (gelaende-neu.ts, `kellerFuellung`), liegt kein Weg so tief, dass seine Böschung den
  // Auftrag wieder wegnimmt (§ 293 Abs. 1 PBG; Stäfa: der Weg zum einen Teil lief 2.3 m unter dem Boden des anderen an dessen Talfassade entlang).
  const kellerWand = haeuser.flatMap(h => { const oben = kellerOben(h), k = h.koerper; return oben == null || k.kote == null ? [] : [{ k, c: Math.cos(k.richtung), s: Math.sin(k.richtung), soll: k.kote + oben - KELLER_SICHTBAR }]; });
  const nebenKeller = (breite: number) => (p: Punkt): number => Math.max(-Infinity, ...kellerWand.flatMap(({ k, c, s, soll }) => { const dx = p[0] - k.mitte[0], dy = p[1] - k.mitte[1], d = weite(Math.max(0, Math.abs(dx * c + dy * s) - k.laenge / 2), Math.max(0, Math.abs(dy * c - dx * s) - k.tiefe / 2)) - breite / 2; return d < GRUBE.breit + GRUBE.boeschung ? [soll - boeschung(Math.max(0, d))] : []; }));

  // Erst die Wege, dann die Autos. Ein Weg geht um jedes Haus und um jeden Sitzplatz, auf dem eigenen Land, zum nächsten Punkt der
  // Strasse (Abnahme 25. Dezember, Lachen: quer durch zwei Sitzplätze; vorher liefen alle zur Mitte der Strassengrenze).
  // Auch ein öffentlicher Weg an der Grenze führt zur Haustür (Horgen: der Rainweg läuft um das ganze Grundstück, der Weg ging 40 m weit
  // zur einzigen Ecke an der Strasse).
  const hinter = ort?.zugang?.ueber != null ? ort.zugang.mitte : null, land = wegLand(v.baufeld, hinter);
  const ziele: { p: Punkt; zu: number }[] = hinter ? [{ p: hinter, zu: 0 }] : v.baufeld.grenze.filter(g => g.art !== 'nachbar').flatMap(g => { const l = Math.hypot(g.b[0] - g.a[0], g.b[1] - g.a[1]), n = Math.max(1, Math.floor(l / 2)); return Array.from({ length: n }, (_, i) => { const t = (i + 0.5) / n; return { p: [g.a[0] + (g.b[0] - g.a[0]) * t, g.a[1] + (g.b[1] - g.a[1]) * t] as Punkt, zu: g.art === 'weg' ? NUR_WEG : 0 }; }); });
  wegeSuchen([]);
  const kloten = recht?.gemeinde === 'Kloten';
  const soll = kloten && wohnungen.length >= 8 ? 0.2 * hnf : null;
  const wegeF = () => eingaenge.flatMap(e => (e.weg ? band(e.weg, e.breite) : [])), vorF = eingaenge.flatMap(e => e.vorplatz);
  const treppenF = () => eingaenge.flatMap(e => (e.profil?.treppen ?? []).flatMap(t => band(e.profil!.punkte.filter(q => q.s >= t.von - 1e-6 && q.s <= t.bis + 1e-6).map(q => q.p), e.breite)));
  /** Der nächste Fussweg, wo eine Zufahrt mit der Mitte in `p` ihn überdeckt: Höhe und Abstand der beiden Mitten. */
  // Gefragt wird tausendfach je Zufahrt, die Wege ändern sich selten: ihre Punkte liegen in Feldern von 4 m, weiter reicht keiner.
  let wegFelder: { von: (Wegprofil | null)[]; f: Map<string, { p: Punkt; z: number; weit: number }[]> } | null = null;
  const feldVon = (x: number) => Math.floor(x / 4);
  const wegBei = (p: Punkt): { z: number; d: number } | null => {
    if (!wegFelder || eingaenge.some((e, i) => e.profil !== wegFelder!.von[i])) {
      wegFelder = { von: eingaenge.map(e => e.profil), f: new Map() };
      for (const e of eingaenge) for (const q of e.profil?.punkte ?? []) { const n = `${feldVon(q.p[0])} ${feldVon(q.p[1])}`, l = wegFelder.f.get(n); const x = { p: q.p, z: q.z, weit: (PARK.zufahrt + e.breite) / 2 - 0.5 }; if (l) l.push(x); else wegFelder.f.set(n, [x]); }
    }
    let best: { z: number; d: number } | null = null;
    const u = feldVon(p[0]), w = feldVon(p[1]);
    for (let i = u - 1; i <= u + 1; i++) for (let j = w - 1; j <= w + 1; j++) for (const q of wegFelder.f.get(`${i} ${j}`) ?? []) { const d = Math.hypot(q.p[0] - p[0], q.p[1] - p[1]); if (d < q.weit && d < (best?.d ?? Infinity)) best = { z: q.z, d }; }
    return best;
  };
  const wegHoehe = (p: Punkt): number | null => wegBei(p)?.z ?? null;
  /** So nah neben einem Weg liegt kein Parkfeld auf einer anderen Höhe, Meter: dort steht die Stützmauer (0.25 m) oder die Böschung (Dietlikerstrasse 50: Weg und Feld stiessen mit 0.6 m Absatz aneinander). */
  const feldAmWeg = (r: Punkt[], z: (p: Punkt) => number): boolean => eingaenge.some(e => (e.profil?.punkte ?? []).some(q => Math.min(...r.map((a, i) => abstandPunktStrecke(q.p, a, r[(i + 1) % r.length]))) < e.breite / 2 + 0.35 && Math.abs(q.z - z(q.p)) > 0.2));
  const glas = haeuser.flatMap(h => { if (h.koerper.kote == null) return []; const lok = insHaus(insNetz(h)), l = glasVon(h); return l.length ? [{ h, lok, l }] : []; });
  /** Ob ein Parkfeld auf dieser Höhe den Fenstern einer Wohnung zu nahe stünde, mit der Stützmauer an seinem Rand (Stäfa, achte Abnahme: 2.30 m über dem Boden, einen Meter vor dem Wohnen); steht es daneben, zählt, was seine Böschung bis vor das Glas trägt. */
  const vorGlas = (r: Punkt[], z: (p: Punkt) => number): boolean => glas.length > 0 && r.some((a, i) => {
    const b = r[(i + 1) % r.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.5));
    for (let k = 0; k < n; k++) {
      const p: Punkt = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n], hoch = z(p);
      for (const { h, lok, l } of glas) { const x = lok(p); for (const g of l) if (belagVorGlas(g, x, h.koerper.laenge, h.koerper.tiefe, hoch, GRUBE.steigung)) return true; }
    }
    return false;
  });
  /** Ob Zufahrt und Fussweg sich im Weg stehen: über eine Treppe fährt niemand, und wo beide liegen, liegen sie gleich hoch; wo sie auseinanderlaufen, dazwischen höchstens 15 % quer (Annahme). */
  const uneins = (g: NonNullable<ReturnType<typeof parken>>) => flaecheMass(gemeinsam(g.zufahrt.map((z): Flaeche[number] => [z]), treppenF())) > 0.1
    || (g.zufahrtProfil ?? []).filter(q => { const w = wegBei(q.p); return !!w && Math.abs(w.z - q.z) > 0.2 + 0.15 * w.d && !eingaenge.some(e => e.an && Math.hypot(e.an[0] - q.p[0], e.an[1] - q.p[1]) < ANSCHLUSS); }).length > 3;
  const freiOhne = (g: Flaeche) => flaecheMass(ohne(grund, fuss, g, wegeF(), vorF));
  /** `frei`: ohne Rücksicht auf die Wege, die schon liegen; sie suchen sich danach neu. */
  const parken = (mehr: boolean, frei = false) => {
    const g = gaerten.flatMap(x => (mehr ? x.sitzplatz : x.garten));
    return parkierung(v, haeuser, wohnungen, {
      gaerten: g, sitze: gaerten.flatMap(x => x.sitzplatz), vorplaetze: vorF, wege: frei ? [] : wegeF(), treppen: frei ? [] : treppenF(), ...(frei ? { wunsch: wegHoehe } : { wegHoehe, amWeg: feldAmWeg }), vorGlas, mehr, netz: (h, r) => { const P = insNetz(h); return [P([r.x0, r.y0]), P([r.x1, r.y0]), P([r.x1, r.y1]), P([r.x0, r.y1])]; },
      budget: freiOhne(g) - (soll ?? 0), fahren: (p, qs, luft) => {
        const breit = wegeZu(p, qs, fahrHind, land, PARK.zufahrt / 2, PARK.zufahrt / 2 + luft);
        // Durch ein Tor von 3.00 m kommt ein Auto (Breite einer Zufahrt, VErV ZH Anhang 2); danach prüft garage.ts die Fläche.
        return breit.some(Boolean) ? breit : wegeZu(p, qs, fahrHind, land, 1.5, PARK.zufahrt / 2 + luft);
      }, kanton: recht?.kanton, tor: ort?.zugang?.ueber != null && ort.zugang.ueber < 1 ? ort.zugang.mitte : null,
      proWohnung: recht?.kanton === 'SZ' && recht.gemeinde === 'Lachen' ? { zahl: 1.5, quelle: 'Art. 34 Abs. 1 lit. a PBR Lachen: 1.5 je Wohnung, Besucherplätze dazu' } : null,
    });
  };
  // Zufahrten fahren um Häuser, Sitzplätze und Vorplätze.
  const fahrHind = [...rechtecke, ...sitze, ...eingaenge.map(e => e.vorplatz[0][0].slice(0, 4))];
  let park = parken(false);
  const merken = () => { const alt = eingaenge.map(e => ({ ...e })); return { alt, zurueck: () => eingaenge.forEach((e, i) => Object.assign(e, alt[i])) }; };
  const stufenVon = (e: Eingang) => (e.profil?.treppen ?? []).reduce((s, t) => s + t.stufen, 0);
  type Park = NonNullable<typeof park>;
  /** Die Wege suchen sich um offene Rampe und Parkfelder neu und münden in die Zufahrt; false, wo dabei ein Haus seinen Weg verlöre oder nur noch einen schmaleren hätte. */
  const wegeUm = (g: Park, alt: Eingang[], umGarten: boolean): boolean => {
    wegeSuchen([...(g.unterirdisch && g.rampe.ring ? [g.rampe.ring] : []), ...g.felder], umGarten, bahnAus(g));
    return !uneins(g) && eingaenge.every((e, i) => (!!e.weg || !alt[i].weg) && (!e.weg || !alt[i].weg || e.breite >= Math.min(alt[i].breite, AUSSEN.hauptweg) - 1e-6) && (!e.durchSitzplatz || alt[i].durchSitzplatz) && (!e.weg || flaecheMass(gemeinsam(band(e.weg, e.breite), g.felder.map(f => [f]))) < 0.3)
      // Ein Parkplatz ist keinen Weg um das ganze Haus wert (Annahme: 10 m und ein Viertel mehr).
      && (!e.weg || !alt[i].weg || e.laenge <= 1.25 * alt[i].laenge + 10) && stufenVon(e) <= stufenVon(alt[i]) + 2 && (!alt[i].stufenlos || !!e.stufenlos) && !(e.erde && alt[i].erde && (e.erde.ab > Math.max(WEG.ab, alt[i].erde!.ab) + ERDE_GENAU || e.erde.auf > Math.max(WEG.auf, alt[i].erde!.auf) + ERDE_GENAU)));
  };
  const belagM2 = (g: Park) => flaecheMass(vereint(...eingaenge.filter(e => e.weg).map(e => band(e.weg!, e.breite)), g.zufahrt.map((z): Flaeche[number] => [z])));
  // Reicht es neben Gärten und Wegen nicht: mehr Front, Gärten geben Boden ab, und die Wege weichen den Autos aus, erst um die Gärten
  // herum, dann ohne den Umweg (Lachen: die Garage ist mehr wert als ein Streifen Rasen). Sitzplätze bleiben frei.
  if (park && park.plaetze < park.noetig) for (const mitWegen of [false, true]) {
    if (park.plaetze >= park.noetig) break;
    const mehr = parken(true, !mitWegen);
    if (!mehr || mehr.plaetze <= park.plaetze) continue;
    const { alt, zurueck } = merken();
    if (!(mitWegen && !uneins(mehr) && !(mehr.unterirdisch && mehr.rampe.ring && flaecheMass(gemeinsam([[mehr.rampe.ring]], wegeF())) > 0.3)) && !wegeUm(mehr, alt, true) && !wegeUm(mehr, alt, false)) { zurueck(); continue; }
    park = mehr;
  }
  if (park) {
    // Steht die Zufahrt neben einem Weg, wird daraus eine Mischfläche, wo es Belag spart (Lachen: drei Beläge liefen vor Haus A spitz
    // zusammen). Es gilt nur, wenn danach alles aufgeht wie vorher.
    if (park.zufahrtProfil && park.zufahrtProfil.length > 1) { const { alt, zurueck } = merken(), vorher = belagM2(park); if (!wegeUm(park, alt, true) || belagM2(park) > vorher + 1) zurueck(); }
    // Gärten geben ab, was Autos brauchen; der Sitzplatz bleibt.
    const auto: Flaeche = [...park.felder, ...park.zufahrt, ...(park.unterirdisch && park.rampe.ring ? [park.rampe.ring] : [])].map(f => [f]), unterHaus = park.unterHaus ?? [], umriss = park.umriss;
    if (auto.length) for (const g of gaerten) { g.garten = ohne(g.garten, ...auto.map((f): Flaeche => [f])); g.m2 = flaecheMass(g.garten); }
    for (const h of haeuser.filter(x => unterHaus.includes(x.name))) for (const g of h.grundrisse) if (g.geschoss.art === 'unter') for (const x of g.frei) {
      const P = insNetz(h), teile: Flaeche = x.teile.map(q => [[P([q.x0, q.y0]), P([q.x1, q.y0]), P([q.x1, q.y1]), P([q.x0, q.y1])]]);
      if (x.flaechenart === 'NNF' && flaecheMass(gemeinsam(teile, [[umriss]])) > 0.5 * x.m2) x.name = 'Tiefgarage';
    }
  }
  // Wo ein Weg durch einen Garten läuft, gehört der Streifen allen, und der Garten endet am Weg: was jenseits liegt, ist keiner.
  for (const g of gaerten) {
    const rest = ohne(g.garten, wegeF()), nah = rest.filter(v => flaecheMass(gemeinsam([v], g.sitzplatz)) > 0.01);
    g.garten = nah.length ? nah : rest; g.m2 = flaecheMass(g.garten);
  }
  const gartenM2 = gaerten.reduce((s, g) => s + g.m2, 0), belag = [...(park?.felder ?? []), ...(park?.zufahrt ?? []), ...(park?.rampe.ring ? [park.rampe.ring] : [])].map((f): Flaeche => [[f]]);
  const frei = flaecheMass(ohne(grund, fuss, gaerten.flatMap(g => g.garten), wegeF(), vorF, ...belag));

  const befunde: Befund[] = [];
  if (ort?.zugang?.ueber != null) befunde.push({ regel: 'Zugang über Nachbarland', hart: false, ok: false,
    ist: `die Parzelle stösst an keine Strasse; der Weg endet an der Grenze im ${himmelsrichtung(ort.zugang.richtung)}, ${ort.zugang.ueber < 1 ? 'wo die Strasse oder der Weg eines Nachbarn beginnt' : `von dort sind es ${de(ort.zugang.ueber)} m über Nachbarland`}`,
    soll: 'ein Wegrecht (Fuss- und Fahrweg) im Grundbuch; vor der Planung prüfen', quelle: { art: 'Annahme', text: 'Annahme aus der Amtlichen Vermessung: ob ein Wegrecht besteht, steht nur im Grundbuch' } });
  else if (ort && !ort.zugang) befunde.push({ regel: 'Zugang über Nachbarland', hart: false, ok: false,
    ist: 'weder an der Grenze noch in der geladenen Umgebung liegt eine Strasse oder ein Weg; der Weg zum Haus ist nicht gezeichnet',
    soll: 'ein Wegrecht (Fuss- und Fahrweg) im Grundbuch; vor der Planung prüfen', quelle: { art: 'Annahme', text: 'Annahme aus der Amtlichen Vermessung: ob ein Wegrecht besteht, steht nur im Grundbuch' } });
  for (const e of eingaenge) {
    befunde.push({
      // Ein Eingang, zu dem man um das Haus gehen muss, liegt nicht an der Zugangsseite: ein Konflikt, kein Befund «gut».
      regel: 'Hauseingang mit Vorplatz', hart: false, ok: !e.umDasHaus,
      ist: `${e.imHaus ? 'an der Rückseite, auf das Zwischenpodest des Treppenhauses' : e.seite === 'hinten' ? 'an der Rückseite, durch einen Eingangsraum neben der Treppe zum Geschosspodest' : 'an der Stirnseite, direkt auf das Geschosspodest'}, Vorplatz ${de(AUSSEN.vorplatz.tiefe, 2)} × ${de(AUSSEN.vorplatz.breite, 2)} m${e.weg ? `, Weg ${de(e.laenge)} m zur Strasse${e.umDasHaus ? ' um das Haus (die Strasse liegt vor der Wohnseite)' : ''}` : ', ohne Zugang (keine Strasse gefunden)'}`,
      soll: 'an der Zugangsseite; Haustür 1.00 m, davor 1.40 × 1.70 m eben', quelle: AUSSEN_QUELLE.vorplatz, wo: e.haus,
    });
    if (e.gefaelle != null) befunde.push({
      regel: 'Weg zum Hauseingang', hart: false, ok: !!e.stufenlos && e.breite >= AUSSEN.hauptweg - 1e-6,
      ist: `${wegText(e)}, ${de(e.breite, 2)} m breit${e.breite < AUSSEN.hauptweg - 1e-6 ? ': mehr hat auf dem eigenen Land nicht Platz' : ''}`,
      soll: 'stufenlos, höchstens 6 %, 1.80 m breit (Nebenweg 1.20 m)', quelle: AUSSEN_QUELLE.weg, wo: e.haus,
    });
    // Ohne begehbaren Weg gibt es kein Haus zu empfehlen (fünfte Abnahme: 29 % auf 40 m standen als glatter Weg da).
    if (e.ohne) befunde.push({ regel: 'Zugang zum Haus', hart: true, ok: false, ist: `${wegText(e)}${e.ohne === 'steil' && e.erde && Math.max(e.erde.ab, e.erde.auf) > WEG.auf ? `; die Haustür liegt ${de(Math.max(e.erde.ab, e.erde.auf), 1)} m ${e.erde.auf > e.erde.ab ? 'über' : 'unter'} dem Gelände: ein Eingang im ${e.erde.auf > e.erde.ab ? 'Untergeschoss' : 'Obergeschoss'} läge auf seiner Höhe, das plant die Studie nicht` : ''}`, soll: 'ein begehbarer Weg von der Strasse zur Haustür auf dem eigenen Land, mindestens 1.20 m breit', quelle: AUSSEN_QUELLE.weg, wo: e.haus });
    if (e.erde && !e.ohne) {
      const zuTief = e.erde.ab > WEG.ab + ERDE_GENAU, zuHoch = e.erde.auf > WEG.auf + ERDE_GENAU;
      if (zuTief || zuHoch) befunde.push({ regel: 'Erdarbeit am Zugang', hart: true, ok: false, ist: [zuTief ? `${de(e.erde.ab, 2)} m abgegraben` : '', zuHoch ? `${de(e.erde.auf, 2)} m aufgeschüttet` : ''].filter(Boolean).join(', '),
        soll: `vor der Haustür und auf dem Weg höchstens ${de(WEG.ab, 2)} m abgegraben und ${de(WEG.auf, 2)} m aufgeschüttet`, quelle: { art: 'Annahme', text: 'Annahme wie am Haus: 1.00 m Abgrabung (BZO Maur Art. 36 Abs. 1, anderswo nicht gelesen), 1.50 m Aufschüttung' }, wo: e.haus });
    }
  }
  const weit = eingaenge.filter(e => e.laenge > NOTZUFAHRT.ab), ohneFahrt = weit.filter(e => e.breite < NOTZUFAHRT.breite);
  if (weit.length) befunde.push({ regel: 'Zufahrt für Feuerwehr und Umzug', hart: false, ok: !ohneFahrt.length,
    ist: ohneFahrt.length ? `offen: ${ohneFahrt.map(e => `${e.haus} ${de(e.laenge)} m hinter der Strasse`).join(', ')}, nur zu Fuss erreichbar${ohneFahrt.length < weit.length ? `; befahrbar gezeichnet: ${weit.filter(e => !ohneFahrt.includes(e)).map(e => e.haus).join(', ')}` : ''}` : `befahrbarer Weg ${de(NOTZUFAHRT.breite, 2)} m breit gezeichnet: ${weit.map(e => e.haus).join(', ')}`,
    soll: `befahrbar, wo ein Haus mehr als ${NOTZUFAHRT.ab} m hinter der Strasse liegt; mit der Feuerwehr klären`, quelle: { art: 'Annahme', text: 'Annahme: 3.50 m breit ab 50 m Weg; die Richtlinie der Feuerwehr für Zufahrten und Stellflächen ist nicht gelesen' } });
  const durch = eingaenge.filter(e => e.durchSitzplatz);
  if (durch.length) befunde.push({ regel: 'Wege neben den Sitzplätzen', hart: false, ok: false, ist: `${durch.map(e => e.haus).join(', ')}: der Weg führt durch einen privaten Sitzplatz, daneben ist kein Platz`, soll: 'kein gemeinsamer Weg durch private Sitzplätze', quelle: AUSSEN_QUELLE.garten });
  // Was das Recht «zugänglich» nennt, endet nicht an der Haustür: über Stufen ist kein Geschoss zugänglich, auch nicht mit Lift
  // (Abnahme 25. Dezember, Neubrunnenstrasse: Lift «erfüllt», der Eingang 1.1 m über dem Gelände).
  for (const h of haeuser) {
    // Gezählt je Treppe, wie beim Lift: an der Haustür des Haupthauses hängen auch die Wohnungen des Flügels (Abnahme 1. Januar 2027, Lindengartenstrasse 6: 9, gezählt waren 5).
    const n = wohnungenJeTreppe(haeuser, h), eigene = eingaenge.filter(e => (e.haus === h.name || e.haus.startsWith(`${h.name}, `)) && e.stufenlos != null), stufen = eigene.filter(e => !e.stufenlos);
    if (!eigene.length) continue;
    const verlangt = n >= LIFT_AB_WOHNUNGEN && recht?.kanton !== 'SZ';
    befunde.push({ regel: 'Stufenloser Zugang', hart: verlangt, ok: !stufen.length || (!verlangt && n < LIFT_AB_WOHNUNGEN),
      ist: stufen.length ? stufen.map(e => `${eigene.length > 1 ? `${e.haus.replace(/^.*, /, '')}: ` : ''}${wegText(e)}`).join('; ') : 'von der Strasse bis zu jeder Haustür ohne Stufe, höchstens 6 %',
      soll: n > 8 ? 'ab 9 Wohnungen alle zugänglich' : n >= LIFT_AB_WOHNUNGEN ? 'ab 5 Wohnungen ein Geschoss zugänglich' : 'unter fünf Wohnungen nicht verlangt',
      quelle: (r => (n > 8 ? r.zugang : r.zugang5))(kantonsRecht(recht?.kanton)), wo: h.name });
  }
  if (gaerten.length) {
    const klein = gaerten.filter(g => g.sitzplatzM2 < 6 - 1e-6);
    befunde.push({
      regel: 'Gärten im Erdgeschoss', hart: false, ok: !klein.length,
      ist: `${gaerten.length} ${gaerten.length === 1 ? 'Wohnung' : 'Wohnungen'}${gaerten.some(g => g.sockel) ? ' im Sockel' : ''} mit Sitzplatz ${de(AUSSEN.sitzplatz, 2)} m tief und Garten bis ${de(tiefeGarten, 1)} m, zusammen ${de(gartenM2)} m²${klein.length ? `; zu klein: ${klein.map(g => g.nr).join(', ')}` : ''}${ohneGarten.length ? `; ohne Garten, vor dem Wohnen nicht ebenerdig oder ohne Platz: ${ohneGarten.join(', ')}` : ''}`,
      soll: 'Sitzplatz ≥ 6 m², Garten zur Wohnseite', quelle: AUSSEN_QUELLE.garten,
    });
    const schattig = gaerten.filter(g => g.sonne != null && g.sonne < 0.5 - 1e-9);
    befunde.push({
      regel: gaerten.some(g => g.sockel) ? 'Gartenwohnungen im Sockel talseitig' : 'Gärten auf der Sonnenseite', hart: false, ok: !schattig.length,
      ist: gaerten.map(g => `${g.nr} nach ${himmelsrichtung(winkelVon(haeuser.find(h => h.name === g.haus)!, g.seite))}${g.sonne != null ? ` (${de(g.sonne * 100)} %)` : ''}`).join(', ') + (schattig.length ? `; weniger als die Hälfte der Sonnenstunden: ${schattig.map(g => g.nr).join(', ')}` : ''),
      soll: gaerten.some(g => g.sockel) ? 'Garten vor der Talseite, dort liegt der Sockel frei; mindestens die Hälfte der Sonnenstunden am 20. März' : 'vor der sonnigsten Fassade mit Wohnräumen, nicht an der Strasse; mindestens die Hälfte der Sonnenstunden am 20. März',
      quelle: gaerten.some(g => g.sockel) ? AUSSEN_QUELLE.hang : AUSSEN_QUELLE.sonne,
    });
  }
  if (!gaerten.length && ohneGarten.length) befunde.push({
    regel: 'Gärten im Erdgeschoss', hart: false, ok: false, ist: `keine: der Boden liegt vor dem Wohnen nicht auf der Höhe des Geländes, oder es fehlt der Platz; ${ohneGarten.join(', ')}`,
    soll: 'Sitzplatz ≥ 6 m² mit Fenstertür, ebenerdig', quelle: AUSSEN_QUELLE.garten,
  });
  befunde.push(soll != null
    ? { regel: 'Spiel- und Erholungsflächen', hart: true, ok: frei >= soll - 1e-6, ist: `${de(frei)} m² frei (ohne Häuser, Gärten, Vorplätze, Wege und Parkplätze)`, soll: `≥ ${de(soll)} m² (20 % von ${de(hnf)} m² Wohnfläche)`, quelle: AUSSEN_QUELLE.kloten }
    : { regel: 'Spiel- und Erholungsflächen', hart: false, ok: frei > 0, ist: `${de(frei)} m² frei (ohne Häuser, Gärten, Vorplätze, Wege und Parkplätze)`, soll: kloten ? 'in angemessenem Umfang (Art. 24 BZO erst ab acht Wohnungen)' : 'in angemessenem Umfang; die Bauordnung der Gemeinde ist dafür nicht eingelesen', quelle: AUSSEN_QUELLE.spiel });
  if (park?.unterirdisch && ort?.zugang && v.koerper.some(k => k.hang)) {
    const s = v.koerper.find(k => k.hang)!.hang!;
    befunde.push({ regel: 'Zufahrt der Tiefgarage am Hang', hart: false, ok: true, ist: `von der Strasse im ${himmelsrichtung(ort.zugang.richtung)}; das Gelände fällt unter dem Haus um ${de(s.unterschied, 1)} m nach ${himmelsrichtung(s.fall)}`, soll: 'Rampe auf der Seite, auf der das Gelände sie kurz macht', quelle: { art: 'Annahme', text: 'Annahme der Studie; Rampe höchstens 15 % (VSS 40 291 Ziff. 20.5)' } });
  }
  return { eingaenge, gaerten, frei: { m2: frei, soll }, park, befunde };

  /**
   * Setzt den Weg jedes Eingangs; `zu`: was zusätzlich im Weg liegt (die offene Rampe, Parkfelder); `umGarten`: zuerst um die Gärten
   * herum; `fahrbahn`: die Zufahrt, in die ein Weg münden darf (Mischfläche).
   */
  function wegeSuchen(zu: Punkt[][], umGarten = true, fahrbahn: Belag | null = null) {
    // Dieselbe Liste für alle Eingänge: das Wegnetz darum wird einmal gerechnet. Auch die Vorplätze der anderen sind im Weg: sie
    // liegen auf ihrer eigenen Höhe.
    const vor = eingaenge.map(e => e.vorplatz[0][0].slice(0, 4)), imWeg = { garten: [...rechtecke, ...vor, ...privat, ...zu], sitz: [...rechtecke, ...vor, ...sitze, ...zu], ohne: [...rechtecke, ...vor, ...zu] };
    const lang = (w: Punkt[]) => w.slice(1).reduce((s, q, k) => s + Math.hypot(q[0] - w[k][0], q[1] - w[k][1]), 0);
    const g = ort?.gelaende, zBei = (p: Punkt) => gelaendeHoehe(g, p)!;
    // Der Eingang, der der Strasse am nächsten liegt, zuerst: die hinteren münden in seinen Weg.
    const reihe = eingaenge.map((_, i) => i).sort((i, j) => Math.min(...ziele.map(z => Math.hypot(z.p[0] - starts[i].start[0], z.p[1] - starts[i].start[1]))) - Math.min(...ziele.map(z => Math.hypot(z.p[0] - starts[j].start[0], z.p[1] - starts[j].start[1]))));
    const belaege: Belag[] = fahrbahn ? [fahrbahn] : [], belagVon: (Belag | null)[] = eingaenge.map(() => null);
    /** Der Weg eines Eingangs; `dazu`: was ihm ausserdem im Weg liegt (ein anderer Weg auf einer anderen Höhe). */
    const legen = (i: number, dazu: Punkt[][] = []): void => {
      const e = eingaenge[i], { h, eg, seite, start } = starts[i], [mitGarten, mitSitz, ohneSitz] = [imWeg.garten, imWeg.sitz, imWeg.ohne].map(l => (dazu.length ? [...l, ...dazu] : l));
      if (!ziele.length) return;
      const nah = ziele.map(z => ({ ...z, d: Math.hypot(z.p[0] - start[0], z.p[1] - start[1]) + z.zu })).sort((x, y) => x.d - y.d);
      const mitG = !!g && h.koerper.kote != null && gelaendeHoehe(g, start) != null, boden = bodenVon(i);
      // Ein Weg, der dicht am eigenen Haus höher als die Brüstung liegt, stünde vor den Fenstern des Erdgeschosses (Tägernhügel 7 in
      // Maur: die Treppe lief 1.6 m über dem Boden an der Fassade entlang): dann eine Runde mit mehr Abstand zu den Häusern.
      const vorFenster = (p: Wegprofil | null) => (p?.punkte ?? []).some(q => q.z > boden + HANG.bruestung && Math.min(...kanten(h.koerper.geschosse[0].umriss).map(k => abstandPunktStrecke(q.p, k.a, k.b))) < FENSTER_FREI);
      // Eine Spitzkehre lohnt sich, um ohne Stufen anzukommen, nicht für ein paar Stufen weniger (34 statt 10 m, und die Parkfelder an der Strasse waren weg).
      const spitz = (p: Wegprofil | null) => (p?.punkte ?? []).slice(1, -1).some((q, k) => { const o = p!.punkte[k].p, n = p!.punkte[k + 2].p, a = [q.p[0] - o[0], q.p[1] - o[1]], b = [n[0] - q.p[0], n[1] - q.p[1]]; return a[0] * b[0] + a[1] * b[1] < -0.5 * Math.hypot(a[0], a[1]) * Math.hypot(b[0], b[1]); });
      // Läuft er höher als der Erdgeschossboden dicht an der Fassade entlang, steht dort eine Mauer vor dem Haus: jeder Meter zählt vierfach (Annahme), ohne die ersten vier vor der Haustür.
      const anFassade = (p: Wegprofil | null) => (p?.punkte ?? []).slice(1).reduce((s, q, k) => s + (q.s > 4 && q.z > boden + MAUER_AB && Math.min(...kanten(h.koerper.geschosse[0].umriss).map(x => abstandPunktStrecke(q.p, x.a, x.b))) < FENSTER_FREI ? q.s - p!.punkte[k].s : 0), 0);
      // Quer über einen Weg, der schon auf anderer Höhe liegt, nur, wo es nicht anders geht.
      const ueberAnderem = (p: Wegprofil) => eingaenge.reduce((s, x, k) => s + (k !== i && belagVon[k] ? ueberPunkte({ profil: p, breite: WEG_BREITEN[0] }, x) : 0), 0);
      // Liegt die Haustür auf dem Zwischenpodest, führen ohnehin Stufen zu jeder Wohnung: ein Umweg, der draussen welche spart, ist es dann nicht wert
      // (Zürich: 79 m um die ganze Parzelle); eine zählt wie zwei Meter (Annahme).
      const bewertet = (l: number, zusatz: number, t: { stufen: number }[], p: Wegprofil | null) => l + zusatz + (e.imHaus ? 0 : 1000) * Number(t.length > 0) + (e.imHaus ? 2 : 20) * t.reduce((s, x) => s + x.stufen, 0) + 3000 * Number(vorFenster(p)) + 60 * Number(!!p?.wendel) + 120 * Number(t.length > 0 && spitz(p)) + 4 * anFassade(p) + 40 * (p ? ueberAnderem(p) : 0);
      /** Der kürzeste stufenlose Weg, sonst der mit den wenigsten Stufen; gefragt werden die nächsten Punkte der Strasse und einige weiter weg. */
      const suchen = (hind: Punkt[][], breite: number, mass: typeof WEG | typeof WEG_NOT, abstand?: number): Fund | null => {
        let best: Fund | null = null;
        for (const weite of mitG && abstand == null ? [undefined, FENSTER_FREI] : [abstand]) {
          if (weite != null && abstand == null && (!best || (!vorFenster(best.profil) && !anFassade(best.profil)))) break;
          const kand: { w: Punkt[]; l: number; zu: number }[] = [], schritt = Math.max(1, Math.ceil(nah.length / 4));
          let nahe = 0;
          for (const [k, w] of wegeZu(start, nah.map(z => z.p), hind, land, breite / 2, weite).entries()) {
            if (!w || (nahe >= 2 && k % schritt)) continue;
            nahe++; kand.push({ w, l: lang(w), zu: nah[k].zu });
          }
          kand.sort((x, y) => x.l + x.zu - y.l - y.zu);
          // Stufenlos zuerst: das ist schnell gerechnet, und der kürzeste so genügt.
          const flach = !mitG ? kand[0] && { ...kand[0], p: null } : kand.map(x => ({ ...x, p: x.l > 0.5 ? profilVon(x.w, boden, gelaendeHoehe(g, x.w[x.w.length - 1])!, mass, false, breite) : null })).find(x => x.l <= 0.5 || (x.p && !vorFenster(x.p)));
          const alle = flach && (!e.imHaus || flach.l <= (kand[0]?.l ?? 0) + 1) ? [flach] : [...(flach ? [flach] : []), ...kand.slice(0, 4).map(x => ({ ...x, p: profilVon(x.w, boden, zBei(x.w[x.w.length - 1]), mass, true, breite) })).filter(x => x.p)];
          for (const x of alle) { const note = bewertet(x.l, x.zu, x.p?.treppen ?? [], x.p); if (!best || note < best.note - 1e-6) best = { weg: x.w, l: x.l, profil: x.p, note, breite }; }
        }
        return best;
      };
      /** In einen Weg oder die Zufahrt münden, statt daneben her zur Strasse zu laufen (Abnahme 25. Dezember, Lachen: drei Wege und die Zufahrt nebeneinander). */
      const muendend = (b: Fund | null, hind: Punkt[][], breite: number): Fund | null => {
        let best = b, versucht = 0;
        // Was ein Anschluss mindestens kostet, ist die Luftlinie und ein Viertel des Rests: danach geordnet, bricht die Suche früh ab.
        const kand = belaege.filter(bl => bl.breite >= breite - 1e-6).flatMap(bl => { const L = bl.punkte[bl.punkte.length - 1].s; return bl.punkte.filter((q, k) => k % 4 === 0 && q.s < L - 2 && !bl.treppen.some(t => q.s > t.von + 0.01 && q.s < t.bis - 0.01)).map(q => { const d = Math.hypot(q.p[0] - start[0], q.p[1] - start[1]); return { bl, q, d, min: d + 0.25 * (L - q.s) }; }); }).filter(x => x.d >= 0.6 && (!b || x.d <= b.l - MUENDEN_AB)).sort((x, y) => x.min - y.min);
        const wege = wegeZu(start, kand.map(x => x.q.p), hind, land, breite / 2, undefined, false);
        // Stufenlos zuerst; eine Treppe erst, wo so nichts geht.
        for (const treppe of [false, true]) {
          if (treppe && best && !best.profil?.treppen.length) break;
          for (const [k, x] of kand.map((_, i) => i).filter(i => wege[i]).map(i => [i, lang(wege[i]!) + (kand[i].min - kand[i].d)] as const).sort((x, y) => x[1] - y[1])) {
            const w = wege[k]!, { bl, q } = kand[k];
            if ((best && x >= best.note) || versucht >= (treppe ? 16 : 12)) break;
            if (b && lang(w) > b.l - MUENDEN_AB) continue;
            versucht++;
            const f = anschluss(w, bl, q.s, boden, mitG, breite, treppe);
            if (!f) continue;
            const note = bewertet(x, 0, f.profil?.treppen ?? [], f.profil);
            if (!best || note < best.note - 1e-6) best = { ...f, note, breite, an: q.p };
          }
        }
        return best;
      };
      /** Ein Weg über einen Zwischenpunkt, höchstens `bis` Meter lang: der kürzeste, dessen Profil aufgeht. */
      const ueberPunkt = (b: Pick<Fund, 'l' | 'breite'>, bis: number, treppe: boolean): Fund | null => {
        const [x0, y0, x1, y1] = rahmen(grund), S = BOGEN.raster, orte: Punkt[] = [];
        for (let x = x0 + S / 2; x < x1; x += S) for (let y = y0 + S / 2; y < y1; y += S) if (enthaelt(grund, [x, y])) orte.push([x, y]);
        const nahAn = (p: Punkt, w: Punkt[]) => w.slice(1).some((q, k) => abstandPunktStrecke(p, w[k], q) < b.breite + 0.2);
        const luft = (o: Punkt, z: Punkt) => Math.hypot(o[0] - start[0], o[1] - start[1]) + Math.hypot(o[0] - z[0], o[1] - z[1]);
        const kand = [...nah.slice(0, 3), ...(treppe ? [nah[Math.floor(nah.length / 2)], nah[nah.length - 1]] : [])].flatMap(z => orte.map(o => ({ o, z: z.p, l: luft(o, z.p) }))).filter(x => x.l > b.l + 1 && x.l < bis).sort((p, q) => p.l - q.l).slice(0, BOGEN.versuche * (treppe ? 2 : 1));
        for (const { o, z } of kand) {
          const hin = wegSuchen(start, o, mitSitz, land, b.breite / 2, undefined, false), her = hin && wegSuchen(o, z, mitSitz, land, b.breite / 2);
          if (!hin || !her) continue;
          // Ab 2.50 m nach der Kehre hält der Rückweg Abstand vom Hinweg.
          let weit = 0; const doppelt = her.slice(1).some((q, k) => { const p = her[k], l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.ceil(l)); for (let i = 0; i <= n; i++) { const t: Punkt = [p[0] + ((q[0] - p[0]) * i) / n, p[1] + ((q[1] - p[1]) * i) / n]; if (weit + (l * i) / n > 2.5 && nahAn(t, hin)) return true; } weit += l; return false; });
          if (doppelt) continue;
          const weg = [...hin, ...her.slice(1)], profil = profilVon(weg, boden, zBei(z), WEG, treppe, b.breite);
          if (profil) return { weg, l: lang(weg), profil, note: 0, breite: b.breite };
        }
        return null;
      };
      /**
       * Fehlen nur wenige Stufen, macht ein Bogen den Weg so lang, dass 6 % reichen, wie die Rampe eines Architekten (Zufallsprüfung
       * 25. Dezember: zwei Stufen von zusammen 0.32 m vor neun Wohnungen, und keine Variante ging auf). Der Rückweg liegt
       * neben dem Hinweg, nie auf ihm. Gesucht nur, wo das Recht den stufenlosen Zugang verlangt.
       */
      const mitBogen = (b: Fund | null): Fund | null => {
        const hoehe = b?.profil?.treppen.reduce((s, t) => s + t.hoehe, 0) ?? 0;
        if (!b || !hoehe || hoehe > BOGEN.hoehe || wohnungenJeTreppe(haeuser, h) < LIFT_AB_WOHNUNGEN) return b;
        return ueberPunkt(b, b.l + (2.5 * hoehe) / WEG.neigung, false) ?? b;
      };
      // Zuerst um die Gärten herum, wo der Umweg nicht zu weit ist (umweg) und keine Stufe dazukommt (Annahme); sonst nur um die
      // Sitzplätze (Abnahme 25. Dezember, Lachen: der Weg zum Haus B lief durch den Garten von A EG-1).
      const quert = (w: Punkt[]) => w.slice(1).some((q, k) => { const p = w[k], n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.5); return Array.from({ length: n }, (_, i) => (i + 0.5) / n).some(t => privat.some(g => enthaelt([[g]], [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]))); });
      const umGaerten = (breite: number, mass: typeof WEG | typeof WEG_NOT, abstand?: number) => {
        const direkt = muendend(suchen(mitSitz, breite, mass, abstand), mitSitz, breite), aussenrum = umGarten && privat.length && (!direkt || quert(direkt.weg)) ? muendend(suchen(mitGarten, breite, mass, abstand), mitGarten, breite) : null;
        return aussenrum && (!direkt || aussenrum.note <= direkt.note + umweg(direkt.l)) ? aussenrum : direkt;
      };
      let durch = false;
      const eigen = (mass: typeof WEG | typeof WEG_NOT): Fund | null => {
        for (const br of WEG_BREITEN) { const f = umGaerten(br, mass); if (f) return f; }
        if (sitze.length) for (const br of WEG_BREITEN) { const f = suchen(ohneSitz, br, mass); if (f) { durch = true; return f; } }
        return null;
      };
      // Erst mit höchstens 1.00 m Abtrag und 1.50 m Auftrag, auch vor der Tür; sonst tiefer vor der Tür, mit hartem Befund.
      // Ist der kürzeste Weg selbst für Treppen zu steil, einer mit Kehre über den Hang (Winterthur: 8 m hoch auf 22 m).
      const kehre = () => { const w = mitG ? wegSuchen(start, nah[0].p, mitSitz, land, WEG_BREITEN[0] / 2) : null; return w && ueberPunkt({ l: lang(w) - 1, breite: WEG_BREITEN[0] }, lang(w) * 2 + 20, true); };
      const wahl = mitBogen(eigen(WEG)) ?? kehre() ?? (mitG ? eigen(WEG_NOT) : null);
      if (!wahl) {
        Object.assign(e, { weg: null, laenge: 0, profil: null, breite: AUSSEN.hauptweg, aufLand: true, durchSitzplatz: false, umDasHaus: false, gefaelle: null, stufenlos: mitG ? false : null, schwelle: mitG ? boden - zBei(start) : null, erde: erdeVor(e, boden, mitG, null),
          ohne: nah.some(z => WEG_BREITEN.some(br => wegSuchen(start, z.p, ohneSitz, land, br / 2))) ? 'steil' : 'schmal' });
        return;
      }
      setzen(e, wahl, i, seite, h, boden, mitG, durch);
      // Weit hinter der Strasse: der Weg so breit, dass Feuerwehr und Umzugswagen ihn befahren, wo es zwischen den Häusern geht.
      if (wahl.l > NOTZUFAHRT.ab) {
        const breit = umGaerten(NOTZUFAHRT.breite, WEG, NOTZUFAHRT.breite / 2 + 0.35);
        if (breit && (!breit.profil || !breit.profil.treppen.length)) setzen(e, breit, i, seite, h, boden, mitG, false);
      }
      belagVon[i] = belagAus(e);
      if (belagVon[i]) belaege.push(belagVon[i]!);
    };
    for (const i of reihe) legen(i);
    // Kreuzen sich zwei Wege, mündet einer in den anderen, statt drüberzulaufen (Abnahme 25. Dezember, Kloten): der spätere in den
    // früheren, sonst umgekehrt. Auf der gemeinsamen Strecke liegt er auf dessen Belag; geht das nur mit mehr Stufen, bleibt es.
    for (let i = 1; i < eingaenge.length; i++) for (let j = 0; j < i; j++) if (!kreuzung(i, j)) kreuzung(j, i);
    // Liegen zwei Wege in ihrer Breite auf verschiedener Höhe übereinander, geht einer um den anderen herum (siebte Abnahme, Doppelhaus: zwei
    // Aussentreppen auf 0.31 m², 0.35 m übereinander). Geht das nicht, ist die Variante gesperrt (aussenpruefung.ts).
    // Jeder wird einmal gefragt, um alle zugleich, über denen er liegt (Lachen, sechs Eingänge: je Paar gefragt waren es vierzehn Suchen statt fünf);
    // der früher gelegte kannte den anderen noch nicht und sucht zuerst unter seinen eigenen Wegen einen daneben.
    const gefragt = new Set<number>(), klar = (e: Eingang) => !!e.weg && !e.ohne && !eingaenge.some(x => x !== e && uebereinander(e, x));
    for (let i = 1; i < eingaenge.length; i++) for (let j = 0; j < i; j++) if (uebereinander(eingaenge[i], eingaenge[j])) for (const a of [i, j]) {
      if (gefragt.has(a) || klar(eingaenge[a])) continue;
      gefragt.add(a);
      const e = eingaenge[a], alt = { ...e }, belag = belagVon[a], herum = eingaenge.filter(o => o !== e && o.weg && uebereinander(e, o)).flatMap(o => band(o.weg!, o.breite).filter(v => v[0].length === 4).map(v => v[0]));
      for (const dazu of reihe.indexOf(a) < reihe.indexOf(a === i ? j : i) ? [[], herum] : [herum]) {
        legen(a, dazu);
        if (klar(e)) break;
        Object.assign(e, alt); belagVon[a] = belag;
      }
    }

    function setzen(e: Eingang, f: Pick<Fund, 'weg' | 'l' | 'profil' | 'breite' | 'an'>, i: number, seite: Seite, h: Haus, boden: number, mitG: boolean, durchSitz: boolean) {
      const ziel = f.weg[f.weg.length - 1], ey: Punkt = [Math.cos(h.vorn), Math.sin(h.vorn)], start = starts[i].start;
      Object.assign(e, { weg: f.weg, laenge: f.l, profil: f.profil, breite: f.breite, aufLand: true, durchSitzplatz: durchSitz, ohne: undefined, an: f.an, erde: erdeVor(e, boden, mitG, f.profil),
        umDasHaus: seite === 'hinten' && (ziel[0] - h.koerper.mitte[0]) * ey[0] + (ziel[1] - h.koerper.mitte[1]) * ey[1] > h.koerper.tiefe / 2,
        schwelle: mitG ? boden - zBei(start) : null, gefaelle: mitG && f.l > 0.5 ? f.profil?.neigung ?? null : null, stufenlos: e.imHaus ? false : mitG && f.l > 0.5 ? !!f.profil && !f.profil.treppen.length : mitG ? true : null });
    }
    /** Weg `i` biegt an der Kreuzung in den Weg `j` ein; false, wo es sie gibt und die Höhen es nicht zulassen. */
    function kreuzung(i: number, j: number): boolean {
      const e = eingaenge[i], o = eingaenge[j], m = e.weg && o.weg && einmuenden(e.weg, o.weg), bl = belagVon[j];
      if (!m || !bl) return true;
      const { h, seite, start } = starts[i], mitG = !!g && h.koerper.kote != null && gelaendeHoehe(g, start) != null, bis = m.findIndex((q, n) => n > 0 && !e.weg!.includes(q)), ab = m[bis];
      const q = bl.punkte.reduce((x, y) => (Math.hypot(y.p[0] - ab[0], y.p[1] - ab[1]) < Math.hypot(x.p[0] - ab[0], x.p[1] - ab[1]) ? y : x));
      const f = anschluss([...m.slice(0, bis), q.p], bl, q.s, bodenVon(i), mitG, Math.min(e.breite, bl.breite));
      if (!f) return false;
      // Zwei Stufen mehr, bei einer langen Treppe ein Siebtel (Annahme): dafür kreuzen sich die Wege nicht.
      const stufen = (t: { stufen: number }[]) => t.reduce((s, x) => s + x.stufen, 0), bisher = stufen(e.profil?.treppen ?? []);
      if (mitG && (stufen(f.profil!.treppen) > bisher + Math.max(2, bisher / 7) || (f.profil!.treppen.length && e.stufenlos))) return false;
      setzen(e, { ...f, breite: Math.min(e.breite, bl.breite), an: q.p }, i, seite, h, bodenVon(i), mitG, e.durchSitzplatz);
      belagVon[i] = belagAus(e);
      return true;
    }
  }
  /** Die Zufahrt als Belag, in den ein Weg münden darf; null ohne. */
  function bahnAus(g: Tiefgarage): Belag | null {
    const pr = g.zufahrtProfil;
    if (!pr || pr.length < 2) return null;
    let l = 0; const zug = pr.map((q, i) => { if (i) l += Math.hypot(q.p[0] - pr[i - 1].p[0], q.p[1] - pr[i - 1].p[1]); return { ...q, s: l }; }).reverse().map(q => ({ ...q, s: l - q.s }));
    return { breite: PARK.zufahrt, zug: zug.map(q => ({ p: q.p, s: q.s })), punkte: zug.map(q => ({ s: q.s, p: q.p, z: q.z, boden: gelaendeHoehe(ort?.gelaende, q.p) ?? q.z })), treppen: [], neigung: g.zufahrtNeigung?.belag ?? 0, gelaende: g.zufahrtNeigung?.gelaende ?? 0 };
  }
  /** Schwelle der Haustür, m ü. M. (0 ohne Gelände). */
  function bodenVon(i: number): number { const { h, eg, hoehe } = starts[i]; return (h.koerper.kote ?? 0) + (eg.geschoss.name === 'Erdgeschoss' ? eg.geschoss.von : 0) + hoehe - 0.02; }
  /** So weit deckt ein Weg, der an der Haustür beginnt, in seiner Breite noch deren Vorplatz, Meter: geradeaus 0, seitlich weg die halbe Breite des Vorplatzes. */
  function ueberVorplatz(w: Punkt[], breite: number): number {
    const i = starts.findIndex(x => Math.hypot(x.start[0] - w[0][0], x.start[1] - w[0][1]) < 1e-6);
    if (i < 0) return 0;
    const [A, B, , D] = eingaenge[i].vorplatz[0][0], u = [B[0] - A[0], B[1] - A[1]], v = [D[0] - A[0], D[1] - A[1]], drin = (p: Punkt) => [u, v].every(q => { const l = q[0] ** 2 + q[1] ** 2, t = ((p[0] - A[0]) * q[0] + (p[1] - A[1]) * q[1]) / l, r = 0.02 / Math.sqrt(l); return t > r && t < 1 - r; });
    let s = 0, bis = 0;
    for (let k = 1; k < w.length && s < 4; k++) {
      const a = w[k - 1], b = w[k], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, e: Punkt = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
      for (let t = 0.05; t < l && s + t < 4; t += 0.05) if ([-0.5, -0.375, -0.25, -0.125, 0, 0.125, 0.25, 0.375, 0.5].some(q => drin([a[0] + e[0] * t - e[1] * q * breite, a[1] + e[1] * t + e[0] * q * breite]))) bis = s + t;
      s += l;
    }
    return bis;
  }
  /** Dieselbe Strecke fragt jede Projektvariante wieder: je Gelände einmal gerechnet. */
  function profilVon(w: Punkt[], za: number, zb: number, mass: typeof WEG | typeof WEG_NOT, treppe: boolean, breite: number): Wegprofil | null {
    const eben = ueberVorplatz(w, breite), g = ort!.gelaende!, m = PROFILE.get(g) ?? new Map<string, Wegprofil | null>(), name = `${w.map(p => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join()}|${za.toFixed(3)}|${zb.toFixed(3)}|${mass === WEG}${treppe}${breite}|${eben.toFixed(2)}|${kellerWand.map(k => `${k.k.mitte[0].toFixed(2)} ${k.k.laenge} ${k.k.tiefe} ${k.soll.toFixed(3)}`).join()}`;
    if (!m.has(name)) { m.set(name, wegprofil(w, p => gelaendeHoehe(g, p)!, za, zb, { ...mass, mindestens: nebenKeller(breite) }, treppe, breite, eben)); PROFILE.set(g, m); }
    return m.get(name)!;
  }
  /** Was auf Vorplatz und Weg abgegraben und aufgeschüttet wird. */
  function erdeVor(e: Eingang, boden: number, mitG: boolean, p: Wegprofil | null): Eingang['erde'] {
    if (!mitG) return null;
    const d = e.vorplatz.flatMap(v => v[0]).map(q => gelaendeHoehe(ort!.gelaende, q)! - boden);
    return { ab: Math.max(0, p?.abgraben ?? 0, ...d), auf: Math.max(0, p?.aufschuetten ?? 0, ...d.map(x => -x)) };
  }
  function belagAus(e: Eingang): Belag | null {
    if (!e.weg) return null;
    let s = 0; const zug = e.weg.map((p, k) => { if (k) s += Math.hypot(p[0] - e.weg![k - 1][0], p[1] - e.weg![k - 1][1]); return { p, s }; });
    // Ohne Gelände alle 0.5 m ein Punkt ohne Höhe.
    const punkte = e.profil?.punkte ?? zug.slice(1).flatMap((q, k) => { const o = zug[k], n = Math.max(1, Math.ceil((q.s - o.s) / 0.5)); return Array.from({ length: n + (k === zug.length - 2 ? 1 : 0) }, (_, x) => ({ s: o.s + ((q.s - o.s) * x) / n, p: [o.p[0] + ((q.p[0] - o.p[0]) * x) / n, o.p[1] + ((q.p[1] - o.p[1]) * x) / n] as Punkt, z: 0, boden: 0 })); });
    return { breite: e.breite, zug, punkte, treppen: e.profil?.treppen ?? [], neigung: e.profil?.neigung ?? 0, gelaende: e.profil?.gelaende ?? 0 };
  }
  /** Ein Weg bis an die Stelle `s0` eines Belags und auf ihm weiter zur Strasse: eigenes Profil bis dorthin, danach dessen Höhen. */
  function anschluss(w: Punkt[], bl: Belag, s0: number, boden: number, mitG: boolean, breite: number, treppe = true): { weg: Punkt[]; l: number; profil: Wegprofil | null } | null {
    const l0 = w.slice(1).reduce((s, q, k) => s + Math.hypot(q[0] - w[k][0], q[1] - w[k][1]), 0), weg = [...w, ...bl.zug.filter(q => q.s > s0 + 0.05).map(q => q.p)], l = l0 + bl.zug[bl.zug.length - 1].s - s0;
    if (!mitG) return { weg, l, profil: null };
    // Mitten auf einer Treppe mündet nichts ein.
    if (l0 < 0.6 || bl.treppen.some(t => t.von < s0 - 0.01 && t.bis > s0 + 0.01)) return null;
    const k = bl.punkte.findIndex(q => q.s >= s0 - 1e-6);
    // Auf einer Zufahrt, die von hier an steiler ist als ein Fussweg, geht niemand stufenlos.
    if (bl.neigung > WEG.neigung + 1e-3 && bl.punkte.slice(k + 1).some((q, n) => { const v = bl.punkte[k + n]; return Math.abs(q.z - v.z) > (WEG.neigung + 1e-3) * (q.s - v.s) + 1e-4 && !bl.treppen.some(t => q.s > t.von + 1e-6 && v.s < t.bis - 1e-6); })) return null;
    let eigen = profilVon(w, boden, bl.punkte[k].z, WEG, treppe, breite);
    if (!eigen) return null;
    // Neben dem Belag, in den er mündet, liegt er auf dessen Höhe, nicht erst an der Mündung (Lachen: im spitzen Winkel 0.32 m Absatz zwischen beiden).
    if (!eigen.treppen.length && uebereinander({ profil: eigen, breite }, { profil: bl, breite: bl.breite })) {
      const g = ort!.gelaende, eben = wegprofil(w, p => gelaendeHoehe(g, p)!, boden, bl.punkte[k].z, { ...WEG, mindestens: nebenKeller(breite), fest: p => hoeheAuf(bl.punkte, p, (breite + bl.breite) / 2 - 0.1) }, false, breite, ueberVorplatz(w, breite));
      if (eben && eben.abgraben <= WEG.ab + ERDE_GENAU && eben.aufschuetten <= WEG.auf + ERDE_GENAU) eigen = eben;
    }
    const rest = bl.punkte.slice(k + 1).map(q => ({ ...q, s: q.s - s0 + l0 })), treppen = [...eigen.treppen, ...bl.treppen.filter(t => t.von >= s0 - 0.01).map(t => ({ ...t, von: t.von - s0 + l0, bis: t.bis - s0 + l0 }))];
    return { weg, l, profil: { punkte: [...eigen.punkte, ...rest], neigung: Math.max(eigen.neigung, bl.neigung), gelaende: Math.max(eigen.gelaende, bl.gelaende), treppen, ...(eigen.wendel ? { wendel: true as const } : {}),
      abgraben: Math.max(eigen.abgraben, ...rest.map(q => q.boden - q.z)), aufschuetten: Math.max(eigen.aufschuetten, ...rest.map(q => q.z - (q.tief ?? q.boden))) } };
  }
}
/** Ein Belag, in den ein anderer Weg mündet: seine Ecken und Punkte mit Höhe, von hinten zur Strasse. */
interface Belag { /** So breit ist er; ein breiterer Weg mündet nicht hinein. */ breite: number; zug: { p: Punkt; s: number }[]; punkte: Wegprofil['punkte']; treppen: Wegprofil['treppen']; neigung: number; gelaende: number }
interface Fund { an?: Punkt; weg: Punkt[]; l: number; profil: Wegprofil | null; note: number; breite: number }
const PROFILE = new WeakMap<object, Map<string, Wegprofil | null>>();
