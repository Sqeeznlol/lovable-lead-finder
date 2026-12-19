/**
 * Der Ort, bevor ein Haus gezeichnet wird: wo man ankommt, wo die Sonne
 * steht, was Schatten wirft, wo es laut ist und wohin das Gelände fällt.
 * Ein Architekt beginnt hier (Julian, 18. Dezember: «er macht nur Blöcke,
 * überlegt nicht ob Balkon, ob das Terrain anders ist, wo man das
 * Treppenhaus hinbaut, den Garten»).
 *
 * Gerechnet wird nur aus dem, was die Lage amtlich hat:
 *
 *   Zugang     die Grenzstücke, vor denen Strasse oder Weg liegt (Bodenbedeckung
 *              der Amtlichen Vermessung); die Strasse ist zugleich die Lärmseite.
 *   Gelände    eine Ebene durch die Höhen des Bundes an den Ecken und am
 *              Schwerpunkt (swissALTI3D): Neigung und Fallrichtung; die Talseite
 *              ist die grobe Aussicht.
 *   Sonne      Sonnenstand an Stichtagen, selbst gerechnet (Näherung des US Naval
 *              Observatory, auf Minuten genau; keine fremde Bibliothek).
 *   Schatten   Nachbarhäuser aus der Bodenbedeckung mit der Zahl ihrer Geschosse
 *              aus dem Gebäuderegister (GASTW) mal 3.00 m (Annahme wie die Studie);
 *              ohne Register kein Schatten, und die Studie sagt es.
 *
 * Winkel wie überall im Auitekt: Bogenmass, 0 = Ost, gegen den Uhrzeigersinn
 * (Norden = π/2), im Landesnetz. Der Unterschied zwischen Gitter- und
 * geographischem Norden liegt im Kanton Zürich unter 0.5° und bleibt weg.
 */
import { abstandPunktStrecke, enthaelt, schwerpunkt, type Flaeche, type Punkt } from '@/lib/architekt/geometrie';
import type { Grenzstueck, Herkunft, Lage } from '@/lib/architekt/typen';

/** Höhe eines Geschosses der Nachbarhäuser: dieselbe Annahme wie die Studie (Modell des Kantons, 3.00 m). */
export const NACHBAR_GESCHOSS = 3.0;
/** Wo die Besonnung gemessen wird: Erdgeschoss, 1.00 m über Boden (Brüstung; Annahme). */
export const MESS_HOEHE = 1.0;
/** Wege höchstens 6 % Neigung (WHA Kap. 1 Zugang); steiler braucht es eine Rampe von Höhe ÷ 0.06. */
export const WEG_NEIGUNG = 0.06;

export const QUELLEN = {
  vermessung: { art: 'amtlich', quelle: 'Bodenbedeckung der Amtlichen Vermessung (Strasse, Weg, Gebäude)' } as Herkunft,
  gelaende: { art: 'amtlich', quelle: 'Gelände swissALTI3D, © swisstopo; Ebene durch die geladenen Punkte' } as Herkunft,
  sonne: { art: 'berechnet', quelle: 'Sonnenstand nach der Näherung des US Naval Observatory, Stichtage 20. März und 21. Dezember (architekt-wissen: «Sonnenvektor an Stichtagen»)' } as Herkunft,
  register: { art: 'amtlich', quelle: 'Gebäuderegister (GWR), Anzahl Geschosse; Höhe je Geschoss 3.00 m (Annahme)' } as Herkunft,
  laerm: { art: 'amtlich', quelle: 'LSV Art. 31: lärmempfindliche Räume auf die lärmabgewandte Seite', url: 'https://legislator.ch/de/sources/law/ch/federal/814.41/31' } as Herkunft,
  wbs: { art: 'amtlich', quelle: 'WBS 2015: privater Hauptaussenbereich auf der lärmabgewandten Seite; Zimmerfenster nicht innerhalb ±60° nach Norden', url: 'https://backend.bwo.admin.ch/fileservice/sdweb-docs-prod-bwoadminch-files/files/2025/04/10/02ca6e0c-e4d2-40da-9fd7-9c0979036a6b.pdf' } as Herkunft,
  felsenrain: { art: 'annahme', quelle: 'Jurybericht Felsenrain 2024: Erschliessung und Nebenräume zur Lärmseite, Schlafzimmer und Aussenraum abgewandt', url: 'https://espazium.s3.eu-central-1.amazonaws.com/files/2024-03/zuerich-felsenrain-jurybericht.pdf' } as Herkunft,
};

const NORD = Math.PI / 2;
const norm = (w: number) => ((w % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
/** Kleinster Winkel zwischen zwei Richtungen, 0 bis π. */
export const winkelZwischen = (a: number, b: number) => { const d = norm(a - b); return d > Math.PI ? 2 * Math.PI - d : d; };
/** Himmelsrichtung in Worten, acht Teile. */
export function himmelsrichtung(w: number): string {
  const kompass = norm(NORD - w) * 180 / Math.PI; // 0 = Nord, im Uhrzeigersinn
  return ['Norden', 'Nordosten', 'Osten', 'Südosten', 'Süden', 'Südwesten', 'Westen', 'Nordwesten'][Math.round(kompass / 45) % 8];
}

// ------------------------------------------------------------------ Sonne

/** Landesnetz LV95 nach WGS84, Näherungsformeln von swisstopo (auf rund einen Meter). */
export function lv95ZuWgs([e, n]: Punkt): { breite: number; laenge: number } {
  const y = (e - 2600000) / 1e6, x = (n - 1200000) / 1e6;
  const l = 2.6779094 + 4.728982 * y + 0.791484 * y * x + 0.1306 * y * x * x - 0.0436 * y * y * y;
  const p = 16.9023892 + 3.238272 * x - 0.270978 * y * y - 0.002528 * x * x - 0.0447 * y * y * x - 0.014 * x * x * x;
  return { breite: (p * 100) / 36, laenge: (l * 100) / 36 };
}

/**
 * Sonnenstand: Azimut (Bogenmass, 0 = Nord, im Uhrzeigersinn) und Höhe über dem Horizont (Bogenmass).
 * Näherung des US Naval Observatory («Approximate Solar Coordinates»), mittlere Sternzeit nach Greenwich.
 */
export function sonnenstand(zeit: Date, breite: number, laenge: number): { azimut: number; hoehe: number } {
  const r = Math.PI / 180;
  const d = zeit.getTime() / 86400000 - 10957.5; // Tage seit J2000.0
  const g = (357.529 + 0.98560028 * d) * r;
  const q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * r;
  const e = (23.439 - 0.00000036 * d) * r;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const dek = Math.asin(Math.sin(e) * Math.sin(L));
  const gmst = 18.697374558 + 24.06570982441908 * d;
  const H = ((gmst * 15 + laenge) * r) - ra;
  const phi = breite * r;
  const hoehe = Math.asin(Math.sin(phi) * Math.sin(dek) + Math.cos(phi) * Math.cos(dek) * Math.cos(H));
  const azimut = norm(Math.atan2(-Math.sin(H), Math.tan(dek) * Math.cos(phi) - Math.sin(phi) * Math.cos(H)) + 2 * Math.PI);
  return { azimut, hoehe };
}

/** Ein Sonnenstand im Landesnetz: Richtung zur Sonne als Winkel (0 = Ost) und Höhe. */
export interface Sonnenschritt { zeit: string; richtung: number; hoehe: number }

/** Die Sonnenstände eines Tages in halben Stunden, nur über dem Horizont; `tag` als JJJJ-MM-TT, Zeiten in UTC. */
export function sonnentag(tag: string, ort: Punkt): Sonnenschritt[] {
  const { breite, laenge } = lv95ZuWgs(ort);
  const aus: Sonnenschritt[] = [];
  for (let m = 4 * 60; m <= 19 * 60; m += 30) {
    const z = new Date(`${tag}T00:00:00Z`); z.setUTCMinutes(m);
    const s = sonnenstand(z, breite, laenge);
    if (s.hoehe <= 2 * Math.PI / 180) continue;
    aus.push({ zeit: z.toISOString().slice(11, 16), richtung: norm(NORD - s.azimut), hoehe: s.hoehe });
  }
  return aus;
}

// ---------------------------------------------------------------- Schatten

/** Ein Nachbarhaus mit Höhe über dem Boden, Meter. */
export interface Nachbarhaus { umriss: Flaeche; hoehe: number; geschosse: number; egid: number | null }

/** Wo ein Strahl ab `p` in Richtung `w` den Umriss zuerst trifft, Meter; Infinity: gar nicht. */
function strahlTrifft(p: Punkt, w: number, f: Flaeche): number {
  const dx = Math.cos(w), dy = Math.sin(w);
  let best = Infinity;
  for (const v of f) for (const r of v) for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length];
    const ex = b[0] - a[0], ey = b[1] - a[1];
    const nenner = dx * ey - dy * ex;
    if (Math.abs(nenner) < 1e-12) continue;
    const t = ((a[0] - p[0]) * ey - (a[1] - p[1]) * ex) / nenner;
    const u = ((a[0] - p[0]) * dy - (a[1] - p[1]) * dx) / nenner;
    if (t > 0.01 && u >= 0 && u <= 1 && t < best) best = t;
  }
  return best;
}

/**
 * Anteil der Sonnenschritte, in denen eine Fassade mit der Normalen `blick` am Punkt `p` (auf `messHoehe` über Boden)
 * Sonne hat: die Sonne steht vor der Fassade (mehr als 10° vom Streiflicht weg) und kein Nachbarhaus verdeckt sie.
 * `ohneSchatten`: derselbe Anteil ohne Nachbarn, zum Vergleich.
 */
export function besonnung(p: Punkt, blick: number, schritte: Sonnenschritt[], nachbarn: Nachbarhaus[], messHoehe = MESS_HOEHE): { anteil: number; ohneSchatten: number } {
  if (!schritte.length) return { anteil: 0, ohneSchatten: 0 };
  let frei = 0, vor = 0;
  for (const s of schritte) {
    if (Math.cos(s.richtung - blick) <= Math.sin(10 * Math.PI / 180)) continue;
    vor++;
    const verdeckt = nachbarn.some(h => {
      const t = strahlTrifft(p, s.richtung, h.umriss);
      return Number.isFinite(t) && h.hoehe - messHoehe > t * Math.tan(s.hoehe);
    });
    if (!verdeckt) frei++;
  }
  return { anteil: frei / schritte.length, ohneSchatten: vor / schritte.length };
}

// -------------------------------------------------------------------- Ort

export interface Zugang {
  /** Richtung vom Grundstück zur Strasse (Normale der Grenze nach aussen, nach Länge gemittelt). */
  richtung: number;
  /** Mitte des längsten Grenzstücks an Strasse oder Weg: dort kommt man an. */
  mitte: Punkt;
  laenge: number;
  art: 'strasse' | 'weg';
}

export interface Gelaende {
  /** Gefälle der Ebene, Anteil (0.08 = 8 %). */
  neigung: number;
  /** Richtung bergab (0 = Ost); null bei ebenem Gelände (unter 1 %). */
  fall: number | null;
  /** Höchster minus tiefster geladener Punkt, Meter. */
  spanne: number;
  punkte: number;
}

export interface Ort {
  zugang: Zugang | null;
  /** Lärmseite: die Strasse (mit Weg nur, wo keine Strasse anliegt). Null ohne Strasse. */
  laerm: number | null;
  gelaende: Gelaende | null;
  /** Talseite, grob: die Fallrichtung, wo das Gelände spürbar fällt (ab 3 %). */
  aussicht: number | null;
  /** Sonne am 20. März (Tag- und Nachtgleiche) und am 21. Dezember, und wo sie mittags steht. */
  sonne: { maerz: Sonnenschritt[]; dezember: Sonnenschritt[]; mittag: number };
  nachbarhaeuser: Nachbarhaus[];
  /** Stehende und fliessende Gewässer im Umkreis (Bodenbedeckung der Vermessung), für die Visualisierung. */
  wasser?: Flaeche[];
  /** Wald und bestockte Flächen im Umkreis: dort stehen in der Visualisierung Bestandesbäume. */
  wald?: Flaeche[];
  /** Nachbarhäuser ohne Höhe im Register: sie werfen in der Rechnung keinen Schatten. */
  ohneHoehe: number;
  saetze: string[];
  luecken: string[];
  quellen: Herkunft[];
}

const de = (n: number, s = 0) => n.toLocaleString('de-CH', { maximumFractionDigits: s, minimumFractionDigits: s });

/** Die Normale eines Grenzstücks nach aussen (weg vom Schwerpunkt des Grundstücks). */
function aussen(g: Pick<Grenzstueck, 'a' | 'b'>, m: Punkt): number {
  const w = Math.atan2(g.b[1] - g.a[1], g.b[0] - g.a[0]);
  const n1 = w - Math.PI / 2;
  const mx = (g.a[0] + g.b[0]) / 2 - m[0], my = (g.a[1] + g.b[1]) / 2 - m[1];
  return Math.cos(n1) * mx + Math.sin(n1) * my >= 0 ? n1 : n1 + Math.PI;
}

/** Ebene z = a + b·x + c·y durch die Punkte (kleinste Quadrate), um ihren Schwerpunkt gerechnet. */
export function gelaendeEbene(punkte: { punkt: Punkt; hoehe: number }[]): Gelaende | null {
  if (punkte.length < 3) return null;
  const mx = punkte.reduce((s, p) => s + p.punkt[0], 0) / punkte.length, my = punkte.reduce((s, p) => s + p.punkt[1], 0) / punkte.length;
  const mz = punkte.reduce((s, p) => s + p.hoehe, 0) / punkte.length;
  let sxx = 0, sxy = 0, syy = 0, sxz = 0, syz = 0;
  for (const p of punkte) {
    const x = p.punkt[0] - mx, y = p.punkt[1] - my, z = p.hoehe - mz;
    sxx += x * x; sxy += x * y; syy += y * y; sxz += x * z; syz += y * z;
  }
  const det = sxx * syy - sxy * sxy;
  if (Math.abs(det) < 1e-9) return null;
  const b = (sxz * syy - syz * sxy) / det, c = (syz * sxx - sxz * sxy) / det;
  const neigung = Math.hypot(b, c);
  const hs = punkte.map(p => p.hoehe);
  return { neigung, fall: neigung >= 0.01 ? Math.atan2(-c, -b) : null, spanne: Math.max(...hs) - Math.min(...hs), punkte: punkte.length };
}

/** Die Nachbarhäuser mit Höhe: Gebäude der Bodenbedeckung ausserhalb des Grundstücks, Geschosse aus dem Register. */
export function nachbarhaeuser(lage: Pick<Lage, 'boden' | 'register'>, grundstueck: Flaeche): { haeuser: Nachbarhaus[]; ohneHoehe: number } {
  const haeuser: Nachbarhaus[] = [];
  let ohneHoehe = 0;
  for (const b of lage.boden) {
    if (b.art !== 'gebaeude') continue;
    // Was auf dem Grundstück steht, weicht dem Neubau.
    if (enthaelt(grundstueck, schwerpunkt(b.umriss))) continue;
    const reg = (lage.register ?? []).filter(r => (b.egid != null && r.egid === b.egid) || enthaelt(b.umriss, r.punkt));
    const geschosse = Math.max(0, ...reg.map(r => r.geschosse ?? 0));
    if (!geschosse) { ohneHoehe++; continue; }
    haeuser.push({ umriss: b.umriss, hoehe: geschosse * NACHBAR_GESCHOSS, geschosse, egid: reg[0]?.egid ?? b.egid });
  }
  return { haeuser, ohneHoehe };
}

/** Die Ortsanalyse eines Grundstücks. `grenze`: die Grenzstücke des Baufelds (mit Strasse, Weg oder Nachbar davor). */
export function ortsanalyse(lage: Lage, grenze: Grenzstueck[], grundstueck: Flaeche): Ort {
  const m = schwerpunkt(grundstueck);
  const saetze: string[] = [], luecken: string[] = [];

  // Zugang: Strasse vor Weg; die Richtung nach Länge gemittelt, angekommen wird am längsten Stück.
  const anStrasse = grenze.filter(g => g.art === 'strasse');
  const vorne = anStrasse.length ? anStrasse : grenze.filter(g => g.art === 'weg');
  let zugang: Zugang | null = null;
  if (vorne.length) {
    let sx = 0, sy = 0;
    for (const g of vorne) { const w = aussen(g, m); sx += Math.cos(w) * g.laenge; sy += Math.sin(w) * g.laenge; }
    const lang = vorne.reduce((a, b) => (b.laenge > a.laenge ? b : a));
    zugang = { richtung: Math.atan2(sy, sx), mitte: [(lang.a[0] + lang.b[0]) / 2, (lang.a[1] + lang.b[1]) / 2], laenge: vorne.reduce((s, g) => s + g.laenge, 0), art: anStrasse.length ? 'strasse' : 'weg' };
    saetze.push(`Zugang von ${zugang.art === 'strasse' ? 'der Strasse' : 'einem Weg'} im ${himmelsrichtung(zugang.richtung)} (${de(zugang.laenge)} m Grenze).`);
  } else luecken.push('Keine Grenze an Strasse oder Weg gefunden: der Zugang ist nicht bestimmt.');
  const laerm = anStrasse.length && zugang ? zugang.richtung : null;
  if (laerm != null) saetze.push(`Lärmseite ist die Strasse im ${himmelsrichtung(laerm)}. Grundsatz, ob der Entwurf ihn hält, sagen die Befunde: Treppenhaus und Nebenräume dorthin, Wohnen, Zimmer und Aussenraum abgewandt (LSV Art. 31; Jurybericht Felsenrain).`);

  const gelaende = gelaendeEbene(lage.gelaende);
  if (!gelaende) luecken.push('Das Gelände des Bundes ist nicht geladen: Neigung und Talseite sind nicht bestimmt.');
  else if (gelaende.fall == null) saetze.push(`Das Gelände ist eben (unter 1 % Gefälle, ${de(gelaende.spanne, 1)} m Unterschied über ${gelaende.punkte} Punkte).`);
  else saetze.push(`Das Gelände fällt mit ${de(gelaende.neigung * 100, 1)} % nach ${himmelsrichtung(gelaende.fall)} (${de(gelaende.spanne, 1)} m über ${gelaende.punkte} Punkte).`);
  const aussicht = gelaende?.fall != null && gelaende.neigung >= 0.03 ? gelaende.fall : null;
  if (aussicht != null) saetze.push(`Aussicht eher talseitig nach ${himmelsrichtung(aussicht)} (grob: aus dem Gefälle, ohne Sichtlinien).`);

  const maerz = sonnentag('2026-03-20', m), dezember = sonnentag('2026-12-21', m);
  const mittag = maerz.reduce((a, b) => (b.hoehe > a.hoehe ? b : a), maerz[0]);
  const { haeuser, ohneHoehe } = nachbarhaeuser(lage, grundstueck);
  if (!lage.register) luecken.push('Das Gebäuderegister ist nicht geladen: die Nachbarhäuser werfen in der Rechnung keinen Schatten.');
  else if (ohneHoehe) luecken.push(`${ohneHoehe} Nachbargebäude ohne Geschosszahl im Register (meist Garagen und Nebenbauten): ohne Schatten gerechnet.`);
  if (haeuser.length) {
    const hoch = haeuser.reduce((a, b) => (b.hoehe > a.hoehe ? b : a));
    saetze.push(`${haeuser.length} Nachbarhäuser werfen Schatten, das höchste mit ${hoch.geschosse} Geschossen (rund ${de(hoch.hoehe)} m).`);
  }
  saetze.push(`Sonne am 20. März von ${maerz[0]?.zeit ?? '–'} bis ${maerz[maerz.length - 1]?.zeit ?? '–'} Uhr UTC, mittags ${de((mittag?.hoehe ?? 0) * 180 / Math.PI)}° hoch; am 21. Dezember höchstens ${de(Math.max(0, ...dezember.map(s => s.hoehe)) * 180 / Math.PI)}°.`);

  return {
    zugang, laerm, gelaende, aussicht,
    sonne: { maerz, dezember, mittag: mittag?.richtung ?? -NORD },
    nachbarhaeuser: haeuser, ohneHoehe, saetze, luecken,
    wasser: lage.boden.filter(b => b.art === 'gewaesser').map(b => b.umriss),
    wald: lage.boden.filter(b => b.art === 'wald').map(b => b.umriss),
    quellen: [QUELLEN.vermessung, QUELLEN.gelaende, QUELLEN.sonne, ...(lage.register ? [QUELLEN.register] : []), QUELLEN.laerm],
  };
}

/** Ob eine Richtung innerhalb ±60° von Norden liegt (WBS 2015). */
export const nachNorden = (w: number) => winkelZwischen(w, NORD) <= Math.PI / 3 + 1e-9;
/** Ob eine Fassade zur Lärmseite schaut: weniger als 45° von der Richtung zur Strasse. */
export const zurStrasse = (w: number, ort: Pick<Ort, 'laerm'> | null | undefined) => ort?.laerm != null && winkelZwischen(w, ort.laerm) < Math.PI / 4;

/** Anteil der Sonnenschritte am 20. März, in denen eine Fassade mit dieser Normalen Sonne hat, ohne Nachbarn. */
export const sonnenAnteil = (blick: number, ort: Pick<Ort, 'sonne'>) => besonnung([0, 0], blick, ort.sonne.maerz, []).ohneSchatten;

/**
 * Die Wohnseite eines Hauses: `sued` ist die Längsseite, die mehr nach Süden schaut (hauptseiteFuer). Liegt sie an
 * der Strasse, wird die andere Längsseite die Wohnseite, wenn sie weder an der Strasse noch innerhalb ±60° von
 * Norden liegt (WBS 2015) und mindestens halb so viele Sonnenstunden hat (Annahme: wie laut die Strasse ist, weiss
 * die Studie nicht; LSV Art. 31 verlangt die abgewandte Seite erst über dem Immissionsgrenzwert). Sonst bleibt die
 * Wohnseite an der Sonne, und es steht als Satz da.
 */
export function wohnseiteAmOrt(sued: number, ort: Pick<Ort, 'laerm'> & Partial<Pick<Ort, 'sonne'>> | null | undefined): { vorn: number; grund: string | null } {
  if (!zurStrasse(sued, ort)) return { vorn: sued, grund: null };
  const andere = sued + Math.PI;
  const sonnig = !ort?.sonne || sonnenAnteil(andere, ort as Pick<Ort, 'sonne'>) >= 0.5 * sonnenAnteil(sued, ort as Pick<Ort, 'sonne'>);
  if (!zurStrasse(andere, ort) && !nachNorden(andere) && sonnig) return { vorn: andere, grund: `Wohnseite nach ${himmelsrichtung(andere)}, weg von der Strasse (WBS 2015, Jurybericht Felsenrain)` };
  return { vorn: sued, grund: `Wohnseite an der Strasse nach ${himmelsrichtung(sued)}, weil die andere Seite ${nachNorden(andere) ? 'nach Norden schaut' : 'nicht halb so viel Sonne hat'}: Zimmer zur ruhigen Seite, Lärm an der Fassade prüfen (LSV Art. 31)` };
}

/**
 * Wie der Grundriss dem Ort folgt (Jury 19. Dezember: «Lage und Grundriss sind dieselben Blöcke wie vorher, nur mit
 * Pfeilen daneben»). Das Treppenhaus liegt im Achssystem immer an der Rückseite; die Rückseite ist darum die Seite,
 * an der man ankommt, wo immer eine Strasse an einer Längsseite liegt. `vorn` ist die Seite gegenüber.
 *
 *   durchgesteckt  Strasse gegenüber der Sonne: Treppenhaus, Eingang und Nebenraumschicht an der Strasse, Wohnen
 *                  und Zimmer zur Sonne (Jurybericht Felsenrain: «Wohnbereich allenfalls durchgesteckt»).
 *   abgewandt      Strasse an der Sonnenseite, die andere Längsseite hat genug Sonne: Wohnseite dorthin.
 *   ueberEck       Strasse an der Sonnenseite, die andere schaut nach Norden (Lindengarten): Treppenhaus und Eingang
 *                  an die Strasse, Wohnen/Essen über Eck an die Stirnseite zur Sonne, Zimmer zur ruhigen Seite
 *                  (PWG Schürgistrasse S. 35: Eckwohnungen zweiseitig; Felsenrain: Arbeitsküche zur Lärmseite).
 *   hang           Liegt talseitig ein Geschoss frei (Sockel), schaut die Wohnseite ins Tal: nur dort liegen die
 *                  Fenster des Sockels über dem Erdreich (§ 302 Abs. 2 PBG), dort sind Gärten und Aussicht.
 *   sonne          Strasse an der Stirnseite oder keine: Wohnseite zur Sonne.
 */
export type Grundrisstyp = 'durchgesteckt' | 'abgewandt' | 'ueberEck' | 'hang' | 'sonne';

export function grundrissAmOrt(sued: number, ort: Pick<Ort, 'laerm'> & Partial<Pick<Ort, 'sonne'>> | null | undefined, tal: number | null = null): { vorn: number; typ: Grundrisstyp; grund: string } {
  const hinten = sued + Math.PI;
  if (tal != null) {
    const seite = [sued, hinten].find(w => winkelZwischen(w, tal) < Math.PI / 4);
    if (seite != null && !nachNorden(seite) && !zurStrasse(seite, ort)) {
      return { vorn: seite, typ: 'hang', grund: `Wohnseite talseitig nach ${himmelsrichtung(seite)}: nur dort liegt der Sockel über dem Erdreich (§ 302 Abs. 2 PBG), dort sind Gartenwohnungen und Aussicht` };
    }
  }
  if (ort?.laerm == null) return { vorn: sued, typ: 'sonne', grund: `Wohnseite zur Sonne nach ${himmelsrichtung(sued)}` };
  if (zurStrasse(hinten, ort) && !zurStrasse(sued, ort)) {
    return { vorn: sued, typ: 'durchgesteckt', grund: `Grundriss durchgesteckt: Treppenhaus, Eingang und Nebenräume an der Strasse im ${himmelsrichtung(hinten)}, Wohnen und Zimmer zur Sonne nach ${himmelsrichtung(sued)} (Jurybericht Felsenrain)` };
  }
  if (zurStrasse(sued, ort)) {
    const ws = wohnseiteAmOrt(sued, ort);
    if (winkelZwischen(ws.vorn, sued) > Math.PI / 2) return { vorn: ws.vorn, typ: 'abgewandt', grund: ws.grund ?? '' };
    return {
      vorn: hinten, typ: 'ueberEck',
      grund: `Sonne und Strasse liegen beide im ${himmelsrichtung(sued)}: Treppenhaus und Eingang an die Strasse, Wohnen/Essen über Eck an die Stirnseite zur Sonne, Zimmer zur ruhigen Seite nach ${himmelsrichtung(hinten)} (PWG Schürgistrasse: Eckwohnungen zweiseitig; Jurybericht Felsenrain)`,
    };
  }
  return { vorn: sued, typ: 'sonne', grund: `Strasse an der Stirnseite im ${himmelsrichtung(ort.laerm)}: Wohnseite zur Sonne nach ${himmelsrichtung(sued)}, Eingang am Treppenhaus mit dem kürzesten Weg` };
}

/**
 * Höhenunterschied unter einem Haus quer zur Fallrichtung gemessen: wie viel das Gelände über die Ausdehnung des
 * Hauses in Fallrichtung fällt. Ab einer Geschosshöhe lässt sich talseitig ein Geschoss freilegen (Sockel).
 */
export function hangUnterHaus(g: Gelaende | null, ring: Punkt[]): { fall: number; unterschied: number } | null {
  if (!g || g.fall == null) return null;
  const dx = Math.cos(g.fall), dy = Math.sin(g.fall);
  const t = ring.map(p => p[0] * dx + p[1] * dy);
  return { fall: g.fall, unterschied: (Math.max(...t) - Math.min(...t)) * g.neigung };
}

/** Kürzester Abstand eines Punkts zur Grundstücksgrenze, Meter. */
export function zurGrenze(p: Punkt, f: Flaeche): number {
  let best = Infinity;
  for (const v of f) for (const r of v) for (let i = 0; i < r.length; i++) best = Math.min(best, abstandPunktStrecke(p, r[i], r[(i + 1) % r.length]));
  return best;
}
