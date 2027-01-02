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
import { hoeheIm, imRaster, type GelaendeRaster } from '@/lib/architekt/gelaende-raster';
import { abstandPunktStrecke, enthaelt, rahmen, schwerpunkt, weite, type Flaeche, type Punkt } from '@/lib/architekt/geometrie';
import type { Graben, Grenzstueck, Herkunft, Lage, Wegstueck } from '@/lib/architekt/typen';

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
  /** Hinterliegende Parzelle: so weit führt der Zugang über Nachbarland, Meter (0: Strasse oder Weg liegen dort an der Grenze). */
  ueber?: number;
}

export interface Gelaende {
  /** Gefälle der Ebene, Anteil (0.08 = 8 %). */
  neigung: number;
  /** Richtung bergab (0 = Ost); null bei ebenem Gelände (unter 1 %). */
  fall: number | null;
  /** Höchster minus tiefster geladener Punkt, Meter. */
  spanne: number;
  punkte: number;
  /** Gemessene Höhen um das ganze Grundstück; dann lesen Volumen und Zeichnungen sie statt der Ebene. */
  raster?: GelaendeRaster;
  /** Die Ebene in Zahlen: ihre Mitte, die Höhe dort (m ü. M.) und die Steigung je Meter nach Osten und Norden. */
  ebene?: { mitte: Punkt; hoehe: number; steigung: Punkt };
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
  return { neigung, fall: neigung >= 0.01 ? Math.atan2(-c, -b) : null, spanne: Math.max(...hs) - Math.min(...hs), punkte: punkte.length, ebene: { mitte: [mx, my], hoehe: mz, steigung: [b, c] } };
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
  } else {
    // Hinterliegende Parzelle: der Zugang führt über Land eines Nachbarn, dort, wo Strasse oder Weg am nächsten sind. Ohne ihn
    // zeichnete die Studie ein Haus ohne Weg und sagte nichts dazu (Zufallsprüfung 25. Dezember: drei von 26 Projekten).
    let nah: { d: number; p: Punkt; q: Punkt; art: Zugang['art'] } | null = null;
    for (const b of lage.boden) if (b.art === 'strasse' || b.art === 'trottoir' || b.art === 'weg') for (const v of b.umriss) for (const x of v) x.forEach((a, i) => {
      const z = x[(i + 1) % x.length];
      for (const g of grenze) {
        const p: Punkt = [(g.a[0] + g.b[0]) / 2, (g.a[1] + g.b[1]) / 2], dx = z[0] - a[0], dy = z[1] - a[1], l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
        const q: Punkt = [a[0] + t * dx, a[1] + t * dy], d = Math.hypot(p[0] - q[0], p[1] - q[1]);
        if (!nah || d < nah.d - 1e-6) nah = { d, p, q, art: b.art === 'weg' ? 'weg' : 'strasse' };
      }
    });
    const n = nah as { d: number; p: Punkt; q: Punkt; art: Zugang['art'] } | null;
    if (n) {
      zugang = { richtung: Math.atan2(n.p[1] - m[1], n.p[0] - m[0]), mitte: n.p, laenge: 0, art: n.art, ueber: n.d };
      saetze.push(`Die Parzelle stösst an keine Strasse: der Zugang liegt im ${himmelsrichtung(zugang.richtung)}, wo ${n.art === 'strasse' ? 'eine Strasse' : 'ein Weg'} ${n.d < 1 ? 'auf einer Nachbarparzelle bis an die Grenze reicht' : `${de(n.d)} m entfernt ist`}. Das Wegrecht über das Nachbarland steht im Grundbuch und ist zu klären.`);
    } else luecken.push('Keine Grenze an Strasse oder Weg gefunden: der Zugang ist nicht bestimmt.');
  }
  const laerm = anStrasse.length && zugang ? zugang.richtung : null;
  if (laerm != null) saetze.push(`Lärmseite ist die Strasse im ${himmelsrichtung(laerm)}. Grundsatz, ob der Entwurf ihn hält, sagen die Befunde: Treppenhaus und Nebenräume dorthin, Wohnen, Zimmer und Aussenraum abgewandt (LSV Art. 31; Jurybericht Felsenrain).`);

  const ebene = gelaendeEbene(lage.gelaende);
  const raster = lage.gelaendeRaster && grundstueck.length && imRaster(lage.gelaendeRaster, rahmen(grundstueck)) ? lage.gelaendeRaster : null;
  const gelaende = ebene && raster ? { ...ebene, raster } : ebene;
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

/**
 * Von wo man wirklich kommt: je Seite, an der ein gezeichneter Weg die Grenze erreicht, Strasse oder Weg und die Himmelsrichtung (achte Abnahme, Horgen: «Zugang von der Strasse im Südosten (0 m
 * Grenze)», der Weg führte nach Nordwesten). `enden`: wo die Wege an der Grenze enden. Null, wo keiner gezeichnet ist oder die Parzelle an nichts stösst.
 */
export function zugangGezeichnet(enden: Punkt[], grenze: Grenzstueck[], grundstueck: Flaeche): string | null {
  const m = schwerpunkt(grundstueck), offen = grenze.filter(g => g.art !== 'nachbar');
  if (!enden.length || !offen.length) return null;
  const orte = enden.map(p => { const g = offen.reduce((a, b) => (abstandPunktStrecke(p, b.a, b.b) < abstandPunktStrecke(p, a.a, a.b) ? b : a)); return `${g.art === 'strasse' ? 'von der Strasse' : 'von einem Weg'} im ${himmelsrichtung(aussen(g, m))}`; });
  return `Zugang ${[...new Set(orte)].join(' und ')}: dort beginnt der gezeichnete Weg zur Haustür.`;
}
/** Der Satz der Ortsanalyse, bevor ein Weg gezeichnet ist. */
export const ZUGANG_SATZ = /^Zugang von (der Strasse|einem Weg) im /;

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

type GelaendeHier = Pick<Gelaende, 'neigung' | 'fall' | 'raster' | 'ebene'>;
/**
 * Das gewachsene Gelände an einem Punkt, m ü. M.: die eine Quelle für Volumen, Schnitte, Ansichten, Axonometrie, Planset
 * und Parkierung (Abnahme 24. Dezember: an der Dietlikerstrasse 50 stand ±0.00 im Schnitt A–A auf 475.93, in den
 * Ansichten auf 475.26). Aus dem Raster (swissALTI3D), sonst die Ebene durch die Höhen der Parzelle; null ohne beides.
 */
export function gelaendeHoehe(g: GelaendeHier | null | undefined, p: Punkt): number | null {
  if (!g) return null;
  if (g.raster) return hoeheIm(g.raster, p);
  const e = g.ebene;
  return e ? e.hoehe + e.steigung[0] * (p[0] - e.mitte[0]) + e.steigung[1] * (p[1] - e.mitte[1]) : null;
}
/** Ob das Gelände mehr sagt als «eben»: gemessen oder eine Ebene. */
export const mitGelaende = (g: GelaendeHier | null | undefined): g is GelaendeHier => !!g && (g.fall != null || !!g.raster || !!g.ebene);

/**
 * Abgrabung am Haus: höchstens so tief, wie die Gemeinde es zulässt (`Graben.tief`, abgrabung.ts; ohne Mass 1.00 m, `tief`), 1.50 m breit, dann 1.50 m Böschung zurück (Annahme). Keine
 * Böschung ist steiler als 1:1 (`steilst` quer zum Weg, dazu fällt der Weg selbst): was nach 3.00 m noch fehlt, hält eine Stützmauer (stuetzmauer.ts; sechste Abnahme: an 16
 * von 52 Varianten stand die Böschung bis 2:1, ohne Mauer).
 */
export const GRUBE = { ecke: 0.95, tief: 1, breit: 1.5, boeschung: 1.5, unterBoden: 0.15, zugang: 2.4, steigung: 0.6, steilst: 0.85, mauer: 0.3, /** Ein Streifen zwischen zwei Mauern unter dieser Breite, mit ihrer Dicke, ist keiner (SCHLITZ in stuetzmauer.ts). */ schlitz: 1.05, /** So weit um eine Haustür auf dem Zwischenpodest steht neben dem Vorplatz keine Mauer vor der Fassade. */ hoherZugang: 2.2, /** Neben Weg und Vorplatz liegt nirgends mehr Auftrag als unter ihnen (weg.ts, WEG.auf). */ auf: 1.5 } as const;

/** Ein Rechteck im Gelände, seine Richtung schon gerechnet: nach der Höhe wird je Haus millionenfach gefragt. */
interface Liegt { x: number; y: number; c: number; s: number; l: number; t: number }
const liegt = (r: { mitte: Punkt; laenge: number; tiefe: number; richtung: number }): Liegt => ({ x: r.mitte[0], y: r.mitte[1], c: Math.cos(r.richtung), s: Math.sin(r.richtung), l: r.laenge / 2, t: r.tiefe / 2 });
/** So weit liegt ein Punkt neben dem Rechteck, und ob er höchstens `um` daneben liegt. */
const danebenUm = (r: Liegt, p: Punkt) => { const dx = p[0] - r.x, dy = p[1] - r.y; return weite(Math.max(0, Math.abs(dx * r.c + dy * r.s) - r.l), Math.max(0, Math.abs(dy * r.c - dx * r.s) - r.t)); };
const liegtAn = (r: Liegt, p: Punkt, um: number) => { const dx = p[0] - r.x, dy = p[1] - r.y; return Math.abs(dx * r.c + dy * r.s) <= r.l + um && Math.abs(dy * r.c - dx * r.s) <= r.t + um; };
type WegLiegt = Liegt & { w: Wegstueck };
/** Die Gruben mit allen ihren Rechtecken vorbereitet; die Wegstücke, die an einem Punkt etwas bewegen (Böschung bis 3.00 m daneben), in Feldern von `WEGFELD` Metern. */
interface Gegraben { quelle: Graben[]; graben: { g: Graben; r: Liegt; hoeher: Liegt[]; abtrag: (Liegt & { hoehe: number })[]; auf: (Liegt & { hoehe: number })[] }[]; aufgefuellt: boolean; wege: Map<number, WegLiegt[]>; anWand: Liegt[]; freiVor: (Liegt & { hoehe: number })[]; /** Eine Haustür auf dem Zwischenpodest. */ hoch: boolean }
const GEGRABEN = new WeakMap<Graben[], Gegraben>(), KEINE: WegLiegt[] = [];
/** Kantenlänge dieser Felder, Meter, und die Nummer eines Felds, für Landeskoordinaten eindeutig. */
const WEGFELD = 2, wegFeld = (i: number, j: number) => i * 4194304 + j;
function gegraben(graben: Graben[]): Gegraben {
  const da = GEGRABEN.get(graben);
  // Dieselbe Liste kann inzwischen einen anderen Eintrag tragen (gelaende-neu.ts); ein Eintrag selbst ändert sich nie.
  if (da && da.quelle.length === graben.length && da.quelle.every((g, i) => g === graben[i])) return da;
  const wege = new Map<number, WegLiegt[]>(), mitHoehe = (r: NonNullable<Graben['abtrag']>[number]) => ({ ...liegt(r), hoehe: r.hoehe });
  for (const w of graben.flatMap(g => g.wege ?? [])) {
    // Ein Stück gehört in jedes Feld, das ihm irgendwo näher als 3.00 m kommt: gemessen von der Mitte des Felds, mit dessen halber Diagonale dazu.
    const q = { ...liegt(w), w }, ganz = GRUBE.breit + GRUBE.boeschung + 0.01, r = Math.hypot(w.laenge, w.tiefe) / 2 + ganz, F = WEGFELD;
    for (let i = Math.floor((w.mitte[0] - r) / F); i <= (w.mitte[0] + r) / F; i++) for (let j = Math.floor((w.mitte[1] - r) / F); j <= (w.mitte[1] + r) / F; j++) {
      if (danebenUm(q, [(i + 0.5) * F, (j + 0.5) * F]) > ganz + F * 0.7072) continue;
      const n = wegFeld(i, j), l = wege.get(n);
      if (l) l.push(q); else wege.set(n, [q]);
    }
  }
  const neu: Gegraben = {
    quelle: [...graben], wege, graben: graben.map(g => ({ g, r: liegt(g), hoeher: (g.hoeher ?? []).map(liegt), abtrag: (g.abtrag ?? []).map(mitHoehe), auf: (g.auffuellung ?? []).map(mitHoehe) })),
    aufgefuellt: graben.some(g => g.auffuellung?.length), anWand: (graben[0].anWand ?? []).map(liegt), freiVor: (graben[0].freiVor ?? []).map(mitHoehe), hoch: graben.some(g => g.zugaenge?.some(z => z.boden != null)),
  };
  GEGRABEN.set(graben, neu);
  return neu;
}
const wegeBei = (g: Gegraben, p: Punkt): WegLiegt[] => g.wege.get(wegFeld(Math.floor(p[0] / WEGFELD), Math.floor(p[1] / WEGFELD))) ?? KEINE;

/** Das Gelände an den Häusern: das gewachsene (`roh`, m ü. M.), am Haus abgegraben und vor jeder Haustür bis zu ihrer Schwelle eingeschnitten. */
function amHausGegraben(p: Punkt, roh: (p: Punkt) => number, gr: Gegraben, z = roh(p)): number {
  let aus = z;
  for (const { g, r: R, hoeher, abtrag } of gr.graben) {
    // In der Innenecke hielte die Grube des tieferen Teils dem höheren die Wand frei: sein Keller stand dort 1.65 statt 1.50 m über dem Boden und
    // seine Fassade 11.3 statt 10.5 m hoch (Bülach, 1'315 m² gesperrt). An der Wand des höheren Teils bleibt darum dessen Boden, davor steht eine Mauer.
    if (hoeher.some(o => danebenUm(o, p) < GRUBE.ecke)) continue;
    const { c, s } = R, d = danebenUm(R, p), tief = g.tief ?? GRUBE.tief;
    const t = g.nurZugang ? 0 : Math.min(tief, Math.max(0, z - (g.boden - GRUBE.unterBoden))) * Math.min(1, Math.max(0, 1 - (d - GRUBE.breit) / GRUBE.boeschung));
    for (const r of abtrag) aus = Math.min(aus, Math.max(z - tief, r.hoehe + danebenUm(r, p) * GRUBE.steigung));
    if (t > 0) aus = Math.min(aus, z - t);
    // Wo der Hang selbst so steil ist, dass die Böschung darauf steiler als 1:1 würde: `steilst` ab dem Rand der Grube, der Rest ist Mauer.
    if (t > 0 && d > GRUBE.breit) {
      const dx = p[0] - g.mitte[0], dy = p[1] - g.mitte[1], u = dx * c + dy * s, v = dy * c - dx * s, a = Math.max(0, Math.abs(u) - g.laenge / 2), b = Math.max(0, Math.abs(v) - g.tiefe / 2), f = GRUBE.breit / d;
      const uq = Math.sign(u) * (Math.abs(u) - a * (1 - f)), vq = Math.sign(v) * (Math.abs(v) - b * (1 - f)), zq = roh([g.mitte[0] + uq * c - vq * s, g.mitte[1] + uq * s + vq * c]);
      aus = Math.min(aus, zq - Math.min(tief, Math.max(0, zq - (g.boden - GRUBE.unterBoden))) + (d - GRUBE.breit) * GRUBE.steilst);
    }
  }
  // Aufgeschüttet wird unter Sitzplätzen bis zu ihrem Belag und am Keller (gelaende-neu.ts), rundum geböscht, nach allen Gruben: sonst grübe der
  // tiefere Teil einer Figur dem höheren die Wand frei. Vor dem tieferen Teil bleibt seine Grube: näher bei ihm als beim höheren steht zwischen
  // beiden eine Mauer statt der Böschung; im einspringenden Winkel bleibt der höhere Boden.
  if (gr.aufgefuellt) for (const { g, r: R, auf } of gr.graben) if (auf.length) {
    const da = gr.graben.length > 1 ? danebenUm(R, p) : 0;
    for (const r of auf) {
      // Nirgends über 1.50 m Auftrag, auch nicht im Streifen vor dem Keller, wo der Hang weiter fällt (Kloten: 1.53 m); nur ein Sitzplatz selbst bleibt eben, und an der
      // Wand steht die Erde, wie das Recht sie dort misst.
      const neben = danebenUm(r, p), frei = r.hoehe - neben * GRUBE.steigung, h = neben < 1e-6 && (r.x !== R.x || r.y !== R.y || liegtAn(R, p, 0.02)) ? frei : Math.min(frei, z + GRUBE.auf); if (h > aus && !gr.graben.some(o => o.g !== g && !o.g.nurZugang && o.g.boden < r.hoehe && da > GRUBE.ecke && danebenUm(o.r, p) < da + 0.05)) aus = h;
    }
  }
  for (const { g } of gr.graben) if (g.zugaenge) {
    // Der Hauszugang: ein Podest vor der Tür, dann Stufen hinauf (Zugänge sind von der Grenze ausgenommen, BZO Maur Art. 36 Abs. 1).
    for (const { o, n, boden = g.boden } of g.zugaenge) {
      const a = (p[0] - o[0]) * n[0] + (p[1] - o[1]) * n[1], q = Math.abs((p[0] - o[0]) * n[1] - (p[1] - o[1]) * n[0]);
      if (a > -0.5 && q <= GRUBE.zugang / 2 + 1e-6) aus = Math.min(aus, boden - 0.02 + Math.max(0, a - 1.2) * GRUBE.steigung);
    }
  }
  return aus;
}
/** Nach 1.50 m steiler, höchstens 1:1. */
export const boeschung = (d: number) => Math.min(d, GRUBE.breit) * GRUBE.steigung + Math.max(0, d - GRUBE.breit) * GRUBE.steilst;
/** Das gestaltete Gelände: dazu Wege und Zufahrten auf ihrem Belag, daneben geböscht; an einem Punkt gilt das nächste Stück (weg.ts). */
function abgegraben(p: Punkt, roh: (p: Punkt) => number, graben: Graben[], gr: Gegraben): number {
  const z0 = roh(p), hier = amHausGegraben(p, roh, gr, z0), wege = wegeBei(gr, p);
  if (!wege.length) return hier;
  let aus = hier, nah = Infinity, soll = 0, am: Punkt = p, achse = Infinity;
  // Zwischen zwei Belägen auf verschiedener Höhe (die Läufe einer Treppe um eine Ecke, Weg und Parkfeld) gelten die Böschungen beider: wo sie sich
  // treffen, ist es eine Fläche; nur wo der Platz dafür fehlt, steht in der Mitte eine Mauer, so hoch wie der Rest (siebte Abnahme: es galt nur das
  // nächste Stück, und quer im Garten stand ein Absatz mit Mauer bis in den Weg).
  let lo = -Infinity, hi = Infinity, dl = 0, dh = 0;
  const ganz = GRUBE.breit + GRUBE.boeschung;
  for (const { w, x, y, c, s, l, t } of wege) {
    const dx = p[0] - x, dy = p[1] - y, u = dx * c + dy * s, v = dy * c - dx * s;
    const d = weite(Math.max(0, Math.abs(u) - l), Math.max(0, Math.abs(v) - t));
    // Weiter weg bewegt es nichts.
    if (d > ganz) continue;
    const z = w.za + (w.zb - w.za) * Math.min(1, Math.max(0, 0.5 + u / w.laenge));
    const b = boeschung(d);
    if (z - b > lo) { lo = z - b; dl = d; }
    if (z + b < hi) { hi = z + b; dh = d; }
    // Wo sich zwei Stücke um eine Ecke überdecken, gilt das, dessen Mitte näher liegt.
    if (d < nah - 1e-9 || (d < 1e-9 && nah < 1e-9 && Math.abs(v) < achse)) {
      nah = d; soll = z; achse = Math.abs(v);
      const cu = Math.max(-l, Math.min(l, u)), cv = Math.max(-t, Math.min(t, v)); am = [x + cu * c - cv * s, y + cu * s + cv * c];
    }
  }
  if (nah > ganz) return hier;
  // An der Fassade steht eine Mauer statt der Böschung: dort hebt ein Weg das Gelände nur bis unter den Boden des Hauses.
  // Neben einer Haustür auf dem Zwischenpodest liegt die Wand des Treppenhauses: dort läuft die Böschung des Vorplatzes am Haus aus, ohne Mauer.
  const wand = gr.graben.find(q => liegtAn(q.r, p, GRUBE.mauer) && !q.g.zugaenge?.some(z => z.boden != null && z.boden > q.g.boden + 0.5 && weite(p[0] - z.o[0], p[1] - z.o[1]) < GRUBE.hoherZugang))?.g;
  // Ausser wo sie dem Haus so nahe käme, dass dazwischen nur ein Spalt bliebe: dort hält die Hauswand die Erde (mauer-haus.ts).
  // Die Linie der Fassade selbst gehört dazu: Ansichten und Glas messen genau auf ihr.
  const anWand = gr.anWand.some(f => liegtAn(f, p, 1e-6));
  // Trifft die Böschung das Gelände daneben auf 3.00 m nicht, hält eine Mauer den Rest: am Rand des Belags,
  // wenn sie dort niedriger ist als am Ende der Böschung (Winterthur, Parkfeld vor einem Bord mit 140 %: 0.7 statt 3.6 m).
  if (nah < 1e-6) lo = hi = soll;
  if (aus < lo || aus > hi) {
    let mauer = false;
    if (nah > 1e-6 && Math.abs(aus - soll) > boeschung(nah)) {
      const bei = (d: number) => amHausGegraben([am[0] + ((p[0] - am[0]) * d) / nah, am[1] + ((p[1] - am[1]) * d) / nah], roh, gr), rest = Math.abs(bei(ganz) - soll) - boeschung(ganz);
      // Ob geböscht oder gemauert wird, entscheidet jeder Punkt für sich: ein schmaler Streifen dazwischen wird aufgefüllt (`schlitze`).
      mauer = rest > 0.05 && Math.abs(bei(0.05) - soll) <= rest && !anWand && !graben[0].fuellen?.some(f => Math.hypot(p[0] - f.mitte[0], p[1] - f.mitte[1]) < f.r);
    }
    if (!mauer) aus = lo <= hi ? Math.min(hi, Math.max(lo, aus)) : dl < dh ? lo : hi;
  }
  // Fällt der Hang steiler als die Böschung, wüchse der Auftrag mit dem Abstand (siebte Abnahme: 1.73 m neben einem Eingang mit 1.50 m).
  if (nah > 1e-6 && aus > hier) aus = Math.max(hier, Math.min(aus, z0 + GRUBE.auf));
  if (wand && !anWand && nah > 1e-6) aus = Math.min(aus, Math.max(hier, wand.boden - GRUBE.unterBoden));
  // Vor raumhohem Glas und Loggien steht diese Mauer weiter weg (gelaende-neu.ts, `glasFrei`).
  // Kommt der Weg auf dem Zwischenpodest an, liegt er hoch am Haus. Bleibt dann zwischen diesem Streifen und dem Belag weniger als ein Schlitz, stünden zwei Mauern hintereinander (Stäfa: 0.6 m): dann gilt er bis zum Belag.
  // Was er zulässt, läuft bis 3.00 m neben dem Belag aus: dort endete es sonst mit einer Mauer von 0.45 m dicht vor dem Haus.
  if (nah > 1e-6) for (const f of gr.freiVor) if ((gr.hoch && danebenUm(f, p) + nah < GRUBE.schlitz) || liegtAn(f, p, 1e-6)) aus = Math.min(aus, Math.max(hier, gr.hoch ? Math.min(f.hoehe, hier + (ganz - nah) * GRUBE.steigung) : f.hoehe));
  // Beim Nachbarn wird nicht geböscht: dort bleibt das gewachsene Gelände, an der Grenze steht wo nötig die Mauer.
  if (nah > 1e-6 && graben[0].land && Math.abs(aus - z0) > 0.005 && !enthaelt(graben[0].land, p)) return z0;
  return aus;
}

/**
 * Das Gelände an einem Punkt über dem Erdgeschossboden eines Hauses, Meter: aus dem gemessenen Raster, sonst die Ebene
 * des Orts durch die Höhe in der Mitte des Hauses (`gelaendeUeberEg`), bergseitig abgegraben, wo das Haus es braucht
 * (`graben`; `gewachsen` ohne Abgrabung). Ansichten und Axonometrie lesen nur diese Funktion.
 */
export function gelaendeAmHaus(k: { mitte: Punkt; gelaendeUeberEg?: number; kote?: number | null; graben?: Graben[] }, g: GelaendeHier | null | undefined, gewachsen = false): (p: Punkt) => number {
  if (!g) return () => 0;
  const kote = k.kote, graben = !gewachsen && kote != null && k.graben?.length ? k.graben : null;
  const fx = g.fall == null ? 0 : Math.cos(g.fall) * g.neigung, fy = g.fall == null ? 0 : Math.sin(g.fall) * g.neigung, z0 = k.gelaendeUeberEg ?? 0;
  const roh = kote != null && gelaendeHoehe(g, k.mitte) != null ? (p: Punkt) => gelaendeHoehe(g, p)! - kote : (p: Punkt) => z0 - (p[0] - k.mitte[0]) * fx - (p[1] - k.mitte[1]) * fy;
  if (!graben) return roh;
  const rohMeer = (q: Punkt) => roh(q) + kote!, neu = (p: Punkt) => abgegraben(p, rohMeer, graben, gegraben(graben)) - kote!, glatt = graben[0].glatt;
  return glatt?.length ? p => geglaettet(p, neu, glatt, graben) : neu;
}
/** So weit neben einem kleinen Absatz mittelt die Böschung das Gelände, Meter. */
const GLATT = 0.6, STERN: Punkt[] = [0.25, 0.5, 0.75, 1].flatMap((r, k) => Array.from({ length: 6 }, (_, i): Punkt => [r * GLATT * Math.cos((i + k / 2) * Math.PI / 3), r * GLATT * Math.sin((i + k / 2) * Math.PI / 3)]));
/** Das Gelände um einen Absatz, der zu klein für eine Mauer ist, ausgezogen: das Mittel von 0.60 m ringsum, am Rand des Flecks wieder das Gelände selbst; der Belag bleibt. */
function geglaettet(p: Punkt, neu: (p: Punkt) => number, glatt: NonNullable<Graben['glatt']>, graben: Graben[]): number {
  const z = neu(p);
  let innen = 0;
  for (const g of glatt) { const dx = p[0] - g.mitte[0], dy = p[1] - g.mitte[1]; if (Math.abs(dx) < g.r && Math.abs(dy) < g.r) innen = Math.max(innen, (g.r - weite(dx, dy)) / GLATT); }
  if (innen <= 0) return z;
  const w = Math.min(1, innen);
  if (wegeBei(gegraben(graben), p).some(b => liegtAn(b, p, 1e-6)) || (graben[0].land && !enthaelt(graben[0].land, p))) return z;
  return z * (1 - w) + w * STERN.reduce((s, d) => s + neu([p[0] + d[0], p[1] + d[1]]), z) / (STERN.length + 1);
}

/** Punkte rund um einen Umriss, jede Ecke und dazwischen alle `schritt` Meter: wo das Gelände am Haus gemessen wird. */
export function umfangPunkte(ring: Punkt[], schritt = 0.5): Punkt[] {
  return ring.flatMap((a, i) => {
    const b = ring[(i + 1) % ring.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / schritt));
    return Array.from({ length: n }, (_, j): Punkt => [a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n]);
  });
}

/** Kürzester Abstand eines Punkts zur Grundstücksgrenze, Meter. */
export function zurGrenze(p: Punkt, f: Flaeche): number {
  let best = Infinity;
  for (const v of f) for (const r of v) for (let i = 0; i < r.length; i++) best = Math.min(best, abstandPunktStrecke(p, r[i], r[(i + 1) % r.length]));
  return best;
}
