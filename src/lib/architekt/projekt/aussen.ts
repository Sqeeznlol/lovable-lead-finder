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
import { abstandPunktStrecke, enthaelt, flaecheMass, gemeinsam, kanten, nachInnen, ohne, rahmen, type Flaeche, type Punkt } from '@/lib/architekt/geometrie';
import { HANG } from '@/lib/architekt/volumen';
import { MINDESTABSTAND } from '@/lib/architekt/baufeld';
import type { Baurecht, Variante } from '@/lib/architekt/typen';
import { fassadenstueck, platzName, vorFassade } from './aussenplatz';
import { eingaengeVon, eingangPunkt, vorEingang } from './eingang';
import { band, PARK, parkierung } from './garage';
import { gelaendeHoehe, himmelsrichtung, sonnenAnteil, zurGrenze } from './ort';
import { WEG, wegprofil, type Wegprofil } from './weg';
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
/** So weit bleibt ein Weg vor einer Fassade, wenn er höher als deren Brüstung liegt, Meter (Annahme). */
const FENSTER_FREI = 2.6;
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
  /** Abgrabung und Aufschüttung am Zugang, das grösste Mass aus Weg und Ansichten, Meter (erde-eingang.ts). */
  erde?: { abgraben: number; aufschuetten: number };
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
  /** Der Weg liegt ganz auf dem eigenen Land. */
  aufLand: boolean;
  /** An welcher Seite des Hauses die Haustür liegt (eingang.ts). */
  seite: Seite;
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

/** Wie man von der Strasse zur Haustür kommt, in einem Satz. */
export function wegText(e: Pick<Eingang, 'profil' | 'schwelle' | 'laenge' | 'gefaelle' | 'erde'>): string {
  const p = e.profil;
  if (!p) return `über das Gelände ${de(Math.abs(e.gefaelle ?? 0) * 100)} %: weder ein Weg mit 6 % noch eine Treppe hat auf ${de(e.laenge)} m Platz, offen`;
  const q = e.erde ?? p, erde = [q.abgraben > 0.3 ? `bis ${de(q.abgraben, 2)} m abgegraben` : '', q.aufschuetten > 0.3 ? `bis ${de(q.aufschuetten, 2)} m aufgeschüttet${q.aufschuetten > WEG.auf + 0.5 ? ', mit Stützmauer' : ''}` : ''].filter(Boolean).join(', ');
  return `${p.treppen.length ? `nicht stufenlos: ${p.treppen.length > 1 ? 'Aussentreppen' : 'Aussentreppe'} mit ${p.treppen.map(t => `${t.stufen} Stufen, ${de(t.hoehe, 2)} m hoch`).join(' und ')}, sonst höchstens ${de(p.neigung * 100)} %` : `stufenlos, höchstens ${de(p.neigung * 100)} % (gewachsenes Gelände bis ${de(p.gelaende * 100)} %)`}${erde ? `, ${erde}` : ''}`;
}

/** Das Achssystem eines Hauses ins Landesnetz (wie `achsen` in index.ts, ohne Abhängigkeit im Kreis). */
function insNetz(h: Haus) {
  const k = h.koerper, vorn = h.vorn;
  const ex: Punkt = [Math.cos(vorn + Math.PI / 2), Math.sin(vorn + Math.PI / 2)], ey: Punkt = [Math.cos(vorn), Math.sin(vorn)];
  return ([x, y]: Punkt): Punkt => [k.mitte[0] + (x - k.laenge / 2) * ex[0] + (y - k.tiefe / 2) * ey[0], k.mitte[1] + (x - k.laenge / 2) * ex[1] + (y - k.tiefe / 2) * ey[1]];
}
const winkelVon = (h: Haus, sd: Seite) => (sd === 'vorn' ? h.vorn : sd === 'hinten' ? h.vorn + Math.PI : sd === 'ende' ? h.vorn + Math.PI / 2 : h.vorn - Math.PI / 2);

const rechteck = (P: (p: Punkt) => Punkt, x0: number, y0: number, x1: number, y1: number): Flaeche => [[[P([x0, y0]), P([x1, y0]), P([x1, y1]), P([x0, y1])]]];

/** Die einspringenden Ecken eines Grundstücks, um `abstand` nach innen gerückt; je Grundstück einmal gerechnet (nachInnen ist teuer). */
const LAND = new WeakMap<Flaeche, Map<number, Punkt[]>>();
function landEcken(land: Flaeche, abstand: number): Punkt[] {
  const m = LAND.get(land) ?? new Map<number, Punkt[]>(), alt = m.get(abstand);
  if (alt) return alt;
  const out: Punkt[] = [];
  for (const v of nachInnen(land, abstand)) for (const r of v) {
    const ks = kanten(r).filter(k => k.laenge > 0.2);
    ks.forEach((f, i) => { const e = ks[(i + ks.length - 1) % ks.length]; if ((e.b[0] - e.a[0]) * (f.b[1] - f.a[1]) - (e.b[1] - e.a[1]) * (f.b[0] - f.a[0]) < -0.05 * e.laenge * f.laenge) out.push(f.a); });
  }
  m.set(abstand, out); LAND.set(land, m);
  return out;
}

/** Das Grundstück ohne den Streifen an den Nachbarn, in dem die Mitte eines Wegs nicht liegen darf; je Baufeld einmal gerechnet. */
const ENG = new WeakMap<Variante['baufeld'], Flaeche>();
function landMitAbstand(b: Variante['baufeld']): Flaeche {
  let f = ENG.get(b);
  if (!f) ENG.set(b, (f = ohne(b.grundstueck, ...b.grenze.filter(g => g.art === 'nachbar').map(g => band([g.a, g.b], 2 * (AUSSEN.hauptweg / 2 + 0.3))))));
  return f;
}

/** Der Bogen im Zugang, der Stufen erspart: bis zu welcher Höhe, wie eng gesucht wird und wie viele Lagen, Meter. Annahme. */
export const BOGEN = { hoehe: 1.3, raster: 3, versuche: 60 };
/** So weit bleibt ein Weg von jeder Hauswand weg, Meter (halbe Breite des Hauptwegs und 0.30 m). */
const WEG_ABSTAND = 1.2;
/** Die Ecken, um die ein Weg biegen kann, und ob man von einer zur anderen kommt; je Anlage und Wegbreite einmal gerechnet. */
interface Wegnetz { ecken: Punkt[]; frei: (p: Punkt, q: Punkt) => boolean; sicht: Map<string, boolean> }
const NETZE = new WeakMap<Punkt[][], { land?: Flaeche; abstand: number; eng: boolean; netz: Wegnetz }[]>();
function netzUm(haeuser: Punkt[][], land: Flaeche | undefined, abstand: number, eng: boolean): Wegnetz {
  const da = NETZE.get(haeuser) ?? [], alt = da.find(x => x.land === land && x.abstand === abstand && x.eng === eng);
  if (alt) return alt.netz;
  const weiter = (u: Punkt[], d: number): Punkt[] => u.map((p, i) => { const q = u[(i + 1) % u.length], o = u[(i + u.length - 1) % u.length], e = (x: Punkt): Punkt => { const l = Math.hypot(p[0] - x[0], p[1] - x[1]) || 1; return [(p[0] - x[0]) / l, (p[1] - x[1]) / l]; }, e1 = e(q), e2 = e(o); return [p[0] + d * (e1[0] + e2[0]), p[1] + d * (e1[1] + e2[1])]; });
  // Der Weg in seiner ganzen Breite streift kein Haus: gesperrt ist der Grundriss mit der halben Breite.
  const sperren = haeuser.map(u => weiter(u, eng ? 0.3 : abstand - 0.25)), ecken = haeuser.flatMap(u => weiter(u, abstand));
  // Einspringende Ecken des Grundstücks, um die Wegbreite nach innen gerückt: dort biegt ein Weg um den Nachbarn.
  if (land) ecken.push(...landEcken(land, abstand), ...landEcken(land, 0.05));
  const drauf = (x: Punkt) => !land || enthaelt(land, x) || zurGrenze(x, land) < 0.3;
  const drin = (p: Punkt, u: Punkt[]) => { let s = 0; for (let i = 0; i < u.length; i++) { const q = u[i], r = u[(i + 1) % u.length], k = (r[0] - q[0]) * (p[1] - q[1]) - (r[1] - q[1]) * (p[0] - q[0]); if (Math.abs(k) < 1e-9) return false; const t = Math.sign(k); if (s && t !== s) return false; s = t; } return true; };
  const proben = (p: Punkt, q: Punkt, schritt: number, ok: (x: Punkt) => boolean) => { const n = Math.max(2, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / schritt)); for (let i = 0; i <= n; i++) if (!ok([p[0] + ((q[0] - p[0]) * i) / n, p[1] + ((q[1] - p[1]) * i) / n])) return false; return true; };
  const netz: Wegnetz = {
    ecken: ecken.filter(p => drauf(p) && !sperren.some(u => drin(p, u))), sicht: new Map(),
    frei: (p, q) => proben(p, q, 0.25, x => !sperren.some(u => drin(x, u))) && proben(p, q, 0.5, drauf),
  };
  NETZE.set(haeuser, [...da, { land, abstand, eng, netz }]);
  return netz;
}
/**
 * Der kürzeste Weg von `a` nach `b` um die Häuser (Umrisse als Rechtecke), über ihre Ecken mit Abstand. Mit `land` bleibt
 * er auf dem Grundstück (auch um dessen einspringende Ecken); gibt es keinen solchen Weg, null.
 */
export function wegUmHaeuser(a: Punkt, b: Punkt, haeuser: Punkt[][]): Punkt[];
export function wegUmHaeuser(a: Punkt, b: Punkt, haeuser: Punkt[][], land: Flaeche, abstand?: number): Punkt[] | null;
export function wegUmHaeuser(a: Punkt, b: Punkt, haeuser: Punkt[][], land?: Flaeche, abstand = WEG_ABSTAND): Punkt[] | null {
  return wegSuchen(a, b, haeuser, land, abstand, false) ?? (land ? null : wegSuchen(a, b, haeuser, land, abstand, true) ?? [a, b]);
}
function wegSuchen(a: Punkt, b: Punkt, haeuser: Punkt[][], land: Flaeche | undefined, abstand: number, eng: boolean): Punkt[] | null {
  const n = netzUm(haeuser, land, abstand, eng), k: Punkt[] = [a, b, ...n.ecken], namen = k.map(p => `${p[0].toFixed(3)} ${p[1].toFixed(3)}`);
  // Jede Verbindung einmal: dieselben Häuser fragt jede Projektvariante wieder.
  const frei = (i: number, j: number) => {
    const key = namen[i] < namen[j] ? `${namen[i]}|${namen[j]}` : `${namen[j]}|${namen[i]}`, da = n.sicht.get(key);
    if (da !== undefined) return da;
    const x = n.frei(k[i], k[j]); n.sicht.set(key, x); return x;
  };
  const weit = k.map((_, i) => (i ? Infinity : 0)), von = k.map(() => -1), fertig = new Set<number>();
  for (;;) {
    let i = -1;
    for (let j = 0; j < k.length; j++) if (!fertig.has(j) && weit[j] < Infinity && (i < 0 || weit[j] < weit[i])) i = j;
    if (i < 0 || i === 1) break;
    fertig.add(i);
    for (let j = 0; j < k.length; j++) if (!fertig.has(j)) { const d = weit[i] + Math.hypot(k[j][0] - k[i][0], k[j][1] - k[i][1]); if (d < weit[j] - 1e-9 && d < weit[1] && frei(i, j)) { weit[j] = d; von[j] = i; } }
  }
  if (weit[1] === Infinity) return null;
  const aus: Punkt[] = [];
  for (let i = 1; i >= 0; i = von[i]) aus.unshift(k[i]);
  return aus;
}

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
  const sitze: Punkt[][] = [];
  const starts: { h: Haus; eg: Haus['grundrisse'][number]; seite: Seite; start: Punkt }[] = [];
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
      starts.push({ h, eg, seite: e.seite, start: aussenKante });
      eingaenge.push({ haus: tueren.length > 1 ? `${h.name}, Treppenhaus ${ki + 1}` : h.name, tuer, vorplatz, weg: null, breite: AUSSEN.hauptweg, laenge: 0, gefaelle: null, profil: null, stufenlos: null, schwelle: null, umDasHaus: false, aufLand: true, durchSitzplatz: false, seite: e.seite });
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
        const garten = rein(flaeche(vorFassade(ap.seite, ganz[0], ganz[1], tiefeGarten, L, T))), sitzplatz = rein(flaeche(ap.rechteck));
        gaerten.push({ nr: w.nr, haus: h.name, garten, sitzplatz, m2: flaecheMass(garten), sitzplatzM2: flaecheMass(sitzplatz), seite: ap.seite, sonne: ort ? sonnenAnteil(winkelVon(h, ap.seite), ort) : null, sockel: g.geschoss.art === 'unter' });
        liste.push({ nr: w.nr, seite: ap.seite, sitzplatz: ap.rechteck });
        sitze.push(...flaeche(ap.rechteck).map(q => q[0].slice(0, 4)));
      }
      if (liste.length) g.garten = liste;
    }
    // Erdgeschosswohnungen, deren Boden nicht auf der Höhe des Geländes liegt, haben keinen Garten.
    if (!gaerten.some(g => g.haus === h.name && g.sockel)) ohneGarten.push(...eg.wohnungen.filter(w => w.aussenplatz?.art !== 'sitzplatz').map(w => `${w.nr} (${w.aussenplatz ? platzName(w.aussenplatz.art) : 'kein Aussenraum'})`));
  }

  // Erst die Wege, dann die Autos. Ein Weg geht um jedes Haus und um jeden Sitzplatz, auf dem eigenen Land, zum nächsten Punkt der
  // Strasse (Abnahme 25. Dezember, Lachen: quer durch zwei Sitzplätze; vorher liefen alle zur Mitte der Strassengrenze).
  const strasse = v.baufeld.grenze.filter(g => g.art === 'strasse'), ziele: Punkt[] = strasse.length ? strasse.flatMap(g => { const l = Math.hypot(g.b[0] - g.a[0], g.b[1] - g.a[1]), n = Math.max(1, Math.floor(l / 2)); return Array.from({ length: n }, (_, i): Punkt => { const t = (i + 0.5) / n; return [g.a[0] + (g.b[0] - g.a[0]) * t, g.a[1] + (g.b[1] - g.a[1]) * t]; }); }) : ort?.zugang ? [ort.zugang.mitte] : [];
  // Vom Nachbarn bleibt der Weg mit seiner halben Breite weg: die Mitte 0.90 m von seiner Grenze (`drauf` lässt 0.30 m Spiel).
  const landEng = landMitAbstand(v.baufeld);
  wegeSuchen([]);
  const kloten = recht?.gemeinde === 'Kloten';
  const soll = kloten && wohnungen.length >= 8 ? 0.2 * hnf : null;
  const wegeF = () => eingaenge.flatMap(e => (e.weg ? band(e.weg, e.breite) : [])), vorF = eingaenge.flatMap(e => e.vorplatz);
  const treppenF = () => eingaenge.flatMap(e => (e.profil?.treppen ?? []).flatMap(t => band(e.profil!.punkte.filter(q => q.s >= t.von - 1e-6 && q.s <= t.bis + 1e-6).map(q => q.p), e.breite)));
  /** Höhe des nächsten Fusswegs, wo eine Zufahrt mit der Mitte in `p` ihn überdeckt. */
  const wegHoehe = (p: Punkt): number | null => {
    let d = Infinity, z: number | null = null;
    for (const e of eingaenge) for (const q of e.profil?.punkte ?? []) { const x = Math.hypot(q.p[0] - p[0], q.p[1] - p[1]) - e.breite / 2; if (x < PARK.zufahrt / 2 && x < d) { d = x; z = q.z; } }
    return z;
  };
  /** Ob Zufahrt und Fussweg sich im Weg stehen: über eine Treppe fährt niemand, und wo beide liegen, liegen sie gleich hoch. */
  const uneins = (g: NonNullable<ReturnType<typeof parken>>) => flaecheMass(gemeinsam(g.zufahrt.map((z): Flaeche[number] => [z]), treppenF())) > 0.1
    || (g.zufahrtProfil ?? []).some(q => { const z = wegHoehe(q.p); return z != null && Math.abs(z - q.z) > 0.25; });
  const freiOhne = (g: Flaeche) => flaecheMass(ohne(grund, fuss, g, wegeF(), vorF));
  const parken = (mehr: boolean) => {
    const g = gaerten.flatMap(x => (mehr ? x.sitzplatz : x.garten));
    return parkierung(v, haeuser, wohnungen, {
      gaerten: g, sitze: gaerten.flatMap(x => x.sitzplatz), vorplaetze: vorF, wege: wegeF(), treppen: treppenF(), wegHoehe, mehr, netz: (h, r) => { const P = insNetz(h); return [P([r.x0, r.y0]), P([r.x1, r.y0]), P([r.x1, r.y1]), P([r.x0, r.y1])]; },
      budget: freiOhne(g) - (soll ?? 0), weg: (p, q, d) => wegUmHaeuser(p, q, rechtecke, grund, d),
      proWohnung: recht?.kanton === 'SZ' && recht.gemeinde === 'Lachen' ? { zahl: 1.5, quelle: 'Art. 34 Abs. 1 lit. a PBR Lachen: 1.5 je Wohnung, Besucherplätze dazu' } : null,
    });
  };
  let park = parken(false);
  if (park && park.plaetze < park.noetig) {
    const mehr = parken(true);
    if (mehr && mehr.plaetze > park.plaetze) {
      // Über eine offene Rampe und über Parkfelder führt kein Weg: die Wege suchen sich neu, sonst gilt die Garage nicht.
      const alt = eingaenge.map(e => ({ ...e })), rampe = mehr.unterHaus?.length && mehr.rampe.ring ? [mehr.rampe.ring] : [];
      if (rampe.length) wegeSuchen([...rampe, ...mehr.felder]);
      if (rampe.length && (uneins(mehr) || eingaenge.some((e, i) => (!e.aufLand && alt[i].aufLand) || (e.durchSitzplatz && !alt[i].durchSitzplatz)))) eingaenge.forEach((e, i) => Object.assign(e, alt[i]));
      else {
        park = mehr;
        // Gärten geben ab, was Autos brauchen; der Sitzplatz bleibt.
        for (const g of gaerten) { g.garten = ohne(g.garten, park.felder.map(f => [f]), park.zufahrt.map(f => [f]), rampe.map(f => [f])); g.m2 = flaecheMass(g.garten); }
        for (const h of haeuser.filter(x => mehr.unterHaus?.includes(x.name))) for (const g of h.grundrisse) if (g.geschoss.art === 'unter') for (const x of g.frei) {
          const P = insNetz(h), teile: Flaeche = x.teile.map(q => [[P([q.x0, q.y0]), P([q.x1, q.y0]), P([q.x1, q.y1]), P([q.x0, q.y1])]]);
          if (x.flaechenart === 'NNF' && flaecheMass(gemeinsam(teile, [[mehr.umriss]])) > 0.5 * x.m2) x.name = 'Tiefgarage';
        }
      }
    }
  }
  // Wo ein Weg durch einen Garten läuft, gehört der Streifen allen.
  for (const g of gaerten) { g.garten = ohne(g.garten, wegeF()); g.m2 = flaecheMass(g.garten); }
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
      ist: `${e.seite === 'hinten' ? 'an der Rückseite, durch einen Eingangsraum neben der Treppe zum Geschosspodest' : 'an der Stirnseite, direkt auf das Geschosspodest'}, Vorplatz ${de(AUSSEN.vorplatz.tiefe, 2)} × ${de(AUSSEN.vorplatz.breite, 2)} m${e.weg ? `, Weg ${de(e.laenge)} m zur Strasse${e.umDasHaus ? ' um das Haus (die Strasse liegt vor der Wohnseite)' : ''}` : ', ohne Zugang (keine Strasse gefunden)'}`,
      soll: 'an der Zugangsseite; Haustür 1.00 m, davor 1.40 × 1.70 m eben', quelle: AUSSEN_QUELLE.vorplatz, wo: e.haus,
    });
    if (e.gefaelle != null) befunde.push({
      regel: 'Weg zum Hauseingang', hart: false, ok: !!e.stufenlos && e.aufLand,
      ist: `${wegText(e)}, ${de(e.breite, 2)} m breit${e.aufLand ? '' : ', nicht ganz auf dem eigenen Land'}`,
      soll: 'stufenlos, höchstens 6 %; bis 1.00 m abgegraben und 1.50 m aufgeschüttet (Annahme)', quelle: AUSSEN_QUELLE.weg, wo: e.haus,
    });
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
    const n = h.grundrisse.reduce((s, g) => s + g.wohnungen.length, 0), eigene = eingaenge.filter(e => (e.haus === h.name || e.haus.startsWith(`${h.name}, `)) && e.stufenlos != null), stufen = eigene.filter(e => !e.stufenlos);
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

  /** Setzt den Weg jedes Eingangs; `zu`: was zusätzlich im Weg liegt (die offene Rampe). */
  function wegeSuchen(zu: Punkt[][]) {
    // Dieselbe Liste für alle Eingänge: das Wegnetz darum wird einmal gerechnet.
    const mitSitz = [...rechtecke, ...sitze, ...zu], ohneSitz = zu.length ? [...rechtecke, ...zu] : rechtecke, ohneLand = rechtecke;
    eingaenge.forEach((e, i) => {
      const { h, eg, seite, start } = starts[i];
      if (!ziele.length) return;
      const nah = [...ziele].sort((a, b) => Math.hypot(a[0] - start[0], a[1] - start[1]) - Math.hypot(b[0] - start[0], b[1] - start[1]));
      const lang = (w: Punkt[]) => w.slice(1).reduce((s, q, k) => s + Math.hypot(q[0] - w[k][0], q[1] - w[k][1]), 0);
      const g = ort?.gelaende, zBei = (p: Punkt) => gelaendeHoehe(g, p)!, mitG = !!g && h.koerper.kote != null && gelaendeHoehe(g, start) != null, boden = (h.koerper.kote ?? 0) + (eg.geschoss.name === 'Erdgeschoss' ? eg.geschoss.von : 0) - 0.02;
      /** Der kürzeste stufenlose Weg, sonst der mit den wenigsten Stufen; gefragt werden die nächsten Punkte der Strasse und einige weiter weg. */
      const suchen = (hind: Punkt[][], land: Flaeche, abstand?: number) => {
        let best: { weg: Punkt[]; l: number; profil: Wegprofil | null; note: number } | null = null;
        const wahl = nah.filter((_, k) => k < 2 || k % Math.max(1, Math.ceil(nah.length / 4)) === 0);
        // Ein Weg, der dicht am eigenen Haus höher als die Brüstung liegt, stünde vor den Fenstern des Erdgeschosses (Tägernhügel 7 in
        // Maur: die Treppe lief 1.6 m über dem Boden an der Fassade entlang): dann eine Runde mit mehr Abstand zu den Häusern.
        const vorFenster = (p: Wegprofil | null) => (p?.punkte ?? []).some(q => q.z > boden + HANG.bruestung && Math.min(...kanten(h.koerper.geschosse[0].umriss).map(k => abstandPunktStrecke(q.p, k.a, k.b))) < FENSTER_FREI);
        for (const weite of mitG && abstand == null ? [undefined, FENSTER_FREI] : [abstand]) for (const z of weite != null && abstand == null && best && best.note < 4000 && !vorFenster(best.profil) ? [] : wahl) {
          if (best && best.note < 1000 && abstand === weite && Math.hypot(z[0] - start[0], z[1] - start[1]) >= best.note) continue;
          const w = wegUmHaeuser(start, z, hind, land, weite);
          if (!w) continue;
          const l = lang(w), profil = mitG && l > 0.5 ? wegprofil(w, zBei, boden, zBei(z), WEG, true) : null;
          const note = l + (!mitG || l <= 0.5 ? 0 : !profil ? 5000 : 1000 * Number(profil.treppen.length > 0) + 20 * profil.treppen.reduce((s, t) => s + t.stufen, 0) + 3000 * Number(vorFenster(profil)));
          if (!best || note < best.note - 1e-6) best = { weg: w, l, profil, note };
        }
        return best;
      };
      /**
       * Fehlen nur wenige Stufen, macht ein Bogen den Weg so lang, dass 6 % reichen, wie die Rampe eines Architekten (Zufallsprüfung
       * 25. Dezember: zwei Stufen von zusammen 0.32 m vor neun Wohnungen, und keine Variante ging auf). Der Rückweg liegt
       * neben dem Hinweg, nie auf ihm. Gesucht nur, wo das Recht den stufenlosen Zugang verlangt.
       */
      const mitBogen = (b: ReturnType<typeof suchen>): ReturnType<typeof suchen> => {
        const hoehe = b?.profil?.treppen.reduce((s, t) => s + t.hoehe, 0) ?? 0;
        if (!b || !hoehe || hoehe > BOGEN.hoehe || h.grundrisse.reduce((s, q) => s + q.wohnungen.length, 0) < LIFT_AB_WOHNUNGEN) return b;
        const [x0, y0, x1, y1] = rahmen(grund), S = BOGEN.raster, orte: Punkt[] = [];
        for (let x = x0 + S / 2; x < x1; x += S) for (let y = y0 + S / 2; y < y1; y += S) if (enthaelt(landEng, [x, y])) orte.push([x, y]);
        const nahAn = (p: Punkt, w: Punkt[]) => w.slice(1).some((q, k) => abstandPunktStrecke(p, w[k], q) < AUSSEN.hauptweg + 0.2);
        let best = b;
        const luft = (o: Punkt, z: Punkt) => Math.hypot(o[0] - start[0], o[1] - start[1]) + Math.hypot(o[0] - z[0], o[1] - z[1]);
        const kand = nah.slice(0, 2).flatMap(z => orte.map(o => ({ o, z, l: luft(o, z) }))).filter(x => x.l > b.l + 1 && x.l < b.l + (2.5 * hoehe) / WEG.neigung).sort((p, q) => p.l - q.l).slice(0, BOGEN.versuche);
        for (const { o, z } of kand) {
          const hin = wegUmHaeuser(start, o, mitSitz, landEng), her = hin && wegUmHaeuser(o, z, mitSitz, landEng);
          if (!hin || !her) continue;
          // Ab 2.50 m nach der Kehre hält der Rückweg Abstand vom Hinweg.
          let weit = 0; const doppelt = her.slice(1).some((q, k) => { const p = her[k], l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.ceil(l)); for (let i = 0; i <= n; i++) { const t: Punkt = [p[0] + ((q[0] - p[0]) * i) / n, p[1] + ((q[1] - p[1]) * i) / n]; if (weit + (l * i) / n > 2.5 && nahAn(t, hin)) return true; } weit += l; return false; });
          if (doppelt) continue;
          const weg = [...hin, ...her.slice(1)], profil = wegprofil(weg, zBei, boden, zBei(z), WEG, false);
          if (profil) { best = { weg, l: lang(weg), profil, note: 0 }; break; }
        }
        return best;
      };
      const frei = mitBogen(suchen(mitSitz, landEng)) ?? suchen(mitSitz, grund), eigen = frei ?? suchen(ohneSitz, landEng) ?? suchen(ohneSitz, grund), wahl = eigen ?? (() => { const w = wegUmHaeuser(start, nah[0], ohneLand), l = lang(w); return { weg: w, l, profil: mitG && l > 0.5 ? wegprofil(w, zBei, boden, zBei(nah[0]), WEG, true) : null, note: 0 }; })();
      const ziel = wahl.weg[wahl.weg.length - 1], ey: Punkt = [Math.cos(h.vorn), Math.sin(h.vorn)];
      Object.assign(e, { weg: wahl.weg, laenge: wahl.l, profil: wahl.profil, breite: AUSSEN.hauptweg, aufLand: !!eigen, durchSitzplatz: !frei && !!eigen && sitze.length > 0,
        umDasHaus: seite === 'hinten' && (ziel[0] - h.koerper.mitte[0]) * ey[0] + (ziel[1] - h.koerper.mitte[1]) * ey[1] > h.koerper.tiefe / 2,
        schwelle: mitG ? boden - zBei(start) : null, gefaelle: mitG && wahl.l > 0.5 ? wahl.profil?.neigung ?? Math.abs(boden - zBei(ziel)) / wahl.l : null, stufenlos: mitG && wahl.l > 0.5 ? !!wahl.profil && !wahl.profil.treppen.length : mitG ? true : null });
      // Weit hinter der Strasse: der Weg so breit, dass Feuerwehr und Umzugswagen ihn befahren, wo es zwischen den Häusern geht.
      if (wahl.l > NOTZUFAHRT.ab) {
        const breit = suchen(mitSitz, landEng, NOTZUFAHRT.breite / 2 + 0.35);
        if (breit && (!breit.profil || !breit.profil.treppen.length)) Object.assign(e, { weg: breit.weg, laenge: breit.l, profil: breit.profil, breite: NOTZUFAHRT.breite, aufLand: true, durchSitzplatz: false, gefaelle: breit.profil?.neigung ?? e.gefaelle, stufenlos: mitG ? !!breit.profil : null });
      }
    });
  }
}
