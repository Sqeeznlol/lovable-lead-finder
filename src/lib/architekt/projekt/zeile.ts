/**
 * Das gezeichnete Haus in den Quartiererhaltungszonen der Stadt Zürich: dieselbe Hülle, die huelle-q.ts rechnet, mit
 * Grundrissen (zeile-spaenner.ts und zeile-wohnung.ts), Fenstern nur in Fassaden, die welche haben dürfen, und einem Dach für alle Zeichnungen
 * (zeile-bild.ts). Gelingt das nicht, gibt es kein Projekt, sondern einen Satz, warum: nie ein anderes Haus als das
 * gerechnete (Gegenprüfung vom 24. Dezember 2026 an Q22).
 */
import { abstandPunktStrecke, flaecheMass, gemeinsam, groesstesStueck, mitAbstand, nachInnen, ohneNah, type Flaeche, type Punkt } from '@/lib/architekt/geometrie';
import { dachHoeheAn, dachOffen, fassaden, LUKARNE } from '@/lib/architekt/form-q';
import { ANSTOSS } from '@/lib/architekt/huelle-q';
import { dichterRing, eckHoehen, fensterFrei, hoeheAn } from '@/lib/architekt/hang-q';
import { VOLUMEN_ANNAHMEN } from '@/lib/architekt/volumen';
import type { Baukoerper, Geschoss, Grenzstueck, Lage, Variante } from '@/lib/architekt/typen';
import { Q } from './katalog';
import type { Befund, Quelle } from './typen';
import { richtungText } from './himmel';
import { beschneiden, drinnen, mass, treppe, UEBLICH, WOHNEN_HOECHST, WOHNEN_NIE, ZM, zusammen, type ZFeld, type ZGrundriss, type ZRaum, type ZTuer } from './zeile-plan';
import { istBad, nasszelle, VOLL, type Stehen } from './zeile-bad';
import { badTueren, schaechteSetzen, treppeEntfernen, tuerenRichten } from './zeile-rest';
import { stiegeDrehen, stiegeRing, stiegeZiel, type ZStiege } from './zeile-stiege';
import { durchgangszimmer, GANG, gangPruefen, raumBegehen, raumGeht, spaltFlaeche, tuerZiele } from './zeile-gang';
import { eckePlanen, type EFassade } from './zeile-ecke';
import { podestHoehe, WAND_ZUM_KOPF, wendePlatz, stehflaeche, stehtFrei, tuerFrei, type Hoch } from './zeile-kopf';
import { fremdeHaeuser, freieSicht, SICHT, SICHT_QUELLE, SICHT_TUER, sichtVor } from './zeile-sicht';
import { STEHHOEHE } from './dachgeschoss';
import { spaennerPlanen, TH, TH_HOECHST, type SGeschoss, type SPlan, type Vorrat, type ZKern } from './zeile-spaenner';
import { GANG_ANTEIL, GANG_HOECHST, type Licht } from './zeile-wohnung';
import { moebel } from './zeile-moebel';
import { aussenraum, BALKON, balkoneSetzen, einschnitteSetzen, LOGGIA, loggienSetzen, mitteVon, treppenIm } from './zeile-aussen';
export { BALKON, balkonLage } from './zeile-aussen';

const de = (n: number, s = 0) => n.toLocaleString('de-CH', { maximumFractionDigits: s });
/** So viel der gerechneten Hauptnutzfläche müssen die Grundrisse mindestens zeigen, sonst gibt es keine Zeichnung. */
export const GEZEICHNET_AB = 0.85;
/**
 * In einem Geschoss unter 200 m² nimmt ein Treppenhaus mit Lift (rund 20 m²) so viel, dass die 77 % der Rechnung nicht zu
 * erreichen sind. Dort genügen 80 %, der Befund nennt den Grund, und die Seite nennt die gezeichnete Zahl (Annahme). Bis zum 24.
 * Dezember 2026 waren es 75 % ohne Grenze für das Treppenhaus (TH_HOECHST).
 */
export const GEZEICHNET_AB_KLEIN = 0.8;
/** Der Wert der Suche ist eine Schätzung vor dem Zeichnen: unter dem ersten guten Plan und so vielen danach gilt der mit der grössten Wohnfläche. */
const NACH_DEM_ERSTEN = 12;
/** So viele Wohnungen probiert die Suche je Haus höchstens durch: rund zehn Sekunden. */
export const SUCHE_HOECHST = 4000;
/** Dasselbe für die Suche rund um das Treppenhaus (zeile-ecke.ts): so viele Gänge probiert sie. */
export const ECKE_HOECHST = 20000;
const ECKE_FLUEGEL = 10000, ECKE_KNAPP = 4000;
/** Zeigt ein Grundriss weniger als diesen Anteil der gerechneten Hauptnutzfläche, sucht die Studie noch anders (Annahme). */
export const KNAPP_UNTER = 0.88;
/** Räume, die eine Lukarne bekommen: Wohnräume und Nebenräume einer Wohnung, nie Diele, Treppenhaus oder Estrich. */
const MIT_LUKARNE: ZRaum['art'][] = ['wohnen', 'zimmer', 'bad', 'dusche', 'reduit'];
const mindestAnteil = (innenEg: number) => (innenEg < 200 ? GEZEICHNET_AB_KLEIN : GEZEICHNET_AB);

/** `seite`: eine freie Stirnseite, weder zur Strasse noch hinten. */
export type ZSeite = 'S' | 'H' | 'L' | 'R';
export type KantenArt = 'brandmauer' | 'strasse' | 'hof';
export interface ZKante { a: Punkt; b: Punkt; art: KantenArt }
/** Ein Fenster: auf der Fassade von a nach b, oder in der Dachfläche (`dach`), Höhen über dem Erdgeschossboden. */
export interface ZFenster { a: Punkt; b: Punkt; z0: number; z1: number; m2: number; geschoss: number; whg: number | null; dach?: true; tuer?: true; raumhoch?: true; /** In der Vorderseite einer Lukarne. */ lukarne?: true; /** Hinter einer Loggia oder einem Dacheinschnitt: das Glas liegt um ihre Tiefe hinter der Fassade. */ innen?: true }
export interface ZGeschoss extends ZGrundriss {
  geschoss: Geschoss; kurz: string;
  /** Aussenrand im Achssystem der Strasse, mit der Art jeder Kante. */
  aussen: Punkt[]; kanten: ZKante[]; innen: Punkt[];
  fenster: ZFenster[];
  /** Vor der Fassade, nur in den Vollgeschossen; nicht in der Fläche. */
  balkone: { umriss: Punkt[]; whg: number; m2: number; art: 'hof' | 'strasse' | 'seite' }[];
  /** Aussenräume im Haus: Loggien in den Vollgeschossen, Dacheinschnitte im ersten Dachgeschoss; `a`, `b` ihre Öffnung auf der Fassade. */
  nischen?: { art: 'loggia' | 'einschnitt'; umriss: Punkt[]; whg: number; m2: number; a: Punkt; b: Punkt; tief: number }[];
  /** Oberes Geschoss von Wohnungen, die vom Geschoss darunter über eine eigene Treppe erreicht werden. */
  galerie?: true;
}
export interface ZDach { umriss: Punkt[]; traufen: [Punkt, Punkt][]; fuss: number; traufe: number; oben: number; dicke: number; /** Vorderkanten der Lukarnen auf der Fassade. */ lukarnen: { a: Punkt; b: Punkt }[]; /** Dacheinschnitte an der Stelle einer Lukarne: Öffnung auf der Fassade und Tiefe. */ einschnitte?: { a: Punkt; b: Punkt; tief: number; boden: number }[] }
export interface ZeilenProjekt {
  variante: Variante['art'];
  /** Richtung der Strassenfassade (u) im Landesnetz, Bogenmass, und der Ursprung des Achssystems. */
  richtung: number; ursprung: Punkt;
  geschosse: ZGeschoss[]; kerne: ZKern[];
  /** Woran jede Seite des Hauses liegt: S bei kleinem v, H bei grossem, L und R an den Enden. */
  seiten: Record<ZSeite, KantenArt>;
  dach: ZDach | null;
  /** Gelände an den Ecken des Erdgeschosses über dessen Boden, Meter; null ohne Höhen. */
  gelaende: number[] | null;
  /** Dasselbe rund um das Haus alle zwei Meter, im Achssystem: so zeichnen es die Ansichten. */
  gelaendeLinie: { q: Punkt; z: number }[] | null;
  kote: number | null;
  /** Der Keller am Hang, bis unter das Gelände: gezeichnet im Schnitt; null: eben, nicht gezeichnet. */
  keller: { von: number } | null;
  /** Wohnfläche, die Loggien und Dacheinschnitte ins Freie nehmen, m²: beim Vergleich zweier Grundrisse zählt sie mit. */
  insFreie: number;
  /** Davon Laden oder Büro im Erdgeschoss, m²: Hauptnutzfläche nach SIA 416, aber keine Wohnung. Wer Wohnungen nennt, nimmt `wohnHnf`. */
  laden: number;
  /** Was unter dem Dach nur Estrich ist, m² innerhalb der Aussenwand: keine Wohnfläche. */
  estrich: number;
  /** Nachbarhäuser in der Nähe, im Achssystem, mit der Höhe aus den Geschossen des Registers; `angebaut`: steht an der Brandmauer. */
  nachbarn: { umriss: Punkt[]; hoehe: number; angebaut: boolean; nummer: string | null; /** Kürzeste Entfernung zum Haus, Meter. */ abstand: number; egid: number | null }[];
  hnf: number; hnfGerechnet: number; innen: number;
  wohnungen: { nr: string; geschoss: string; zimmer: number; hnf: number; /** Balkon, Terrasse oder Sitzplatz; null: keiner. */ aussen: string | null }[];
  befunde: Befund[]; hinweise: string[];
}
/** Die Hauptnutzfläche der Wohnungen allein, ohne Laden oder Büro: 29 von 260 Grundrissen haben einen (25. Dezember 2026). */
export const wohnHnf = (p: Pick<ZeilenProjekt, 'hnf' | 'laden'>) => p.hnf - p.laden;
/** Die Hauptnutzfläche samt dem, was Loggien und Einschnitte ins Freie nehmen: daran misst sich ein Grundriss am andern. */
export const ganzeHnf = (p: Pick<ZeilenProjekt, 'hnf' | 'insFreie'>) => p.hnf + p.insFreie;
/**
 * Woran die Suche zwei Grundrisse misst: die Wohnfläche, weniger ein Abzug für ein Wohnen über 50 m² und für Zimmer, die mehr als
 * 2.2-mal so lang sind wie breit. Bringt eine andere Teilung fast gleich viel, gilt sie (Annahme).
 */
export function guete(p: Pick<ZeilenProjekt, 'hnf' | 'insFreie' | 'geschosse'>): number {
  let ab = 0;
  for (const g of p.geschosse) for (const r of g.raeume) {
    if (r.art === 'wohnen') ab += 1.5 * Math.max(0, r.m2 - WOHNEN_HOECHST);
    if (r.art === 'zimmer' && r.name !== 'Galerie') ab += 2 * Math.max(0, laenge(r.umriss) - 2.2);
  }
  return ganzeHnf(p) - ab;
}
/** Wie viel länger als breit: das kleinste umschliessende Rechteck an einer seiner Kanten. */
function laenge(r: Punkt[]): number {
  let best = Infinity, q = 1;
  r.forEach((a, i) => { const b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.5) return; let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity; for (const p of r) { const u = (p[0] * (b[0] - a[0]) + p[1] * (b[1] - a[1])) / l, v = (p[1] * (b[0] - a[0]) - p[0] * (b[1] - a[1])) / l; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); } const w = u1 - u0, h = v1 - v0; if (w * h < best) { best = w * h; q = Math.max(w / h, h / w); } });
  return q;
}
export type ZeilenErgebnis = ZeilenProjekt | { variante: Variante['art']; grund: string };

/** Lage im Achssystem: u entlang der Strasse, v in die Tiefe. */
export const insLand = (p: Pick<ZeilenProjekt, 'richtung' | 'ursprung'>, [u, v]: Punkt): Punkt => {
  const c = Math.cos(p.richtung), s = Math.sin(p.richtung);
  return [p.ursprung[0] + u * c - v * s, p.ursprung[1] + u * s + v * c];
};

const kurz = (g: Geschoss) => (g.name === 'Erdgeschoss' ? 'EG' : g.name === 'Attika' ? 'Attika' : g.name.replace('. Obergeschoss', '. OG').replace('. Dachgeschoss', '. DG'));

/** Steht eine Kante auf einer Grenze ohne Abstand zum Nachbarn, ist sie eine Brandmauer (§§ 289 und 290 PBG). */
function kantenArt(a: Punkt, b: Punkt, grenze: Grenzstueck[]): KantenArt {
  const m: Punkt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], w = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const parallel = (g: Grenzstueck) => Math.abs(Math.sin(w - Math.atan2(g.b[1] - g.a[1], g.b[0] - g.a[0]))) < 0.2;
  if (grenze.some(g => g.art === 'nachbar' && g.abstand < 0.05 && abstandPunktStrecke(m, g.a, g.b) < ANSTOSS && parallel(g))) return 'brandmauer';
  const nah = grenze.reduce<{ d: number; art: Grenzstueck['art'] } | null>((x, g) => { const d = abstandPunktStrecke(m, g.a, g.b); return parallel(g) && (!x || d < x.d) ? { d, art: g.art } : x; }, null);
  return nah && nah.art === 'strasse' && nah.d < 12 ? 'strasse' : 'hof';
}

/** Das Projekt, wenn es die Rechnung zeigt und keine Regel verletzt; sonst der Satz, warum nichts gezeichnet ist. */
export function zeilenprojekt(v: Variante, lage: Lage, gelaende: (p: Punkt) => number | null, vorrat?: Vorrat): ZeilenErgebnis {
  const p = zeileRechnen(v, lage, gelaende, vorrat);
  if (!('grund' in p)) return p;
  return { variante: v.art, grund: `Zu dieser Variante gibt es keine Grundrisse, Ansichten und keine Axonometrie: ${p.grund} Ein anderes Haus als das gerechnete zeichnet die Studie nicht.` };
}
/** Regeln, die erst am ganzen Haus gelten. */
const NUR_GANZ = ['Gezeichnet, was gerechnet ist', 'Weg von der Strasse in jedes Zimmer', 'Lift', 'Zweites Treppenhaus über 900 m²'];
const BAD_REGEL = 'Bad in jeder Wohnung';
const istGut = (p: ZeilenProjekt) => !p.befunde.some(b => b.hart && !b.ok);

/** Eine Gerade, die das Haus an der Strassenecke in Flügel teilt, im Achssystem des Hauses; das Stück liegt links von ihr. */
interface Schnittlinie { p: Punkt; w: number }
const links = (s: Schnittlinie, p: Punkt) => Math.cos(s.w) * (p[1] - s.p[1]) - Math.sin(s.w) * (p[0] - s.p[0]);
/** Die Innenkante mit scharfen Ecken: der Abstand nach innen liefert an einer einspringenden Ecke einen Bogen aus Stücken von 8 cm,
 * gemauert ist sie eine Ecke. Jede Folge kurzer Kanten wird zum Schnittpunkt der beiden langen daneben. */
function scharf(ring: Punkt[]): Punkt[] {
  const d = (a: Punkt, b: Punkt) => Math.hypot(b[0] - a[0], b[1] - a[1]), r = ring.filter((p, i) => d(p, ring[(i + 1) % ring.length]) > 1e-3), n = r.length;
  const kurz = r.map((p, i) => d(p, r[(i + 1) % n]) < 0.12), start = kurz.findIndex((k, i) => !k && kurz[(i + 1) % n]);
  if (start < 0) return r;
  const out: Punkt[] = [];
  for (let k = 1; k <= n; k++) {
    const i = (start + k) % n; // Anfang der Kante i; davor liegt eine lange
    if (!kurz[i]) { out.push(r[i]); continue; }
    let m = 1; while (kurz[(i + m) % n]) m++;
    const a = r[(i + n - 1) % n], b = r[i], c = r[(i + m) % n], e = r[(i + m + 1) % n], u: Punkt = [b[0] - a[0], b[1] - a[1]], v: Punkt = [e[0] - c[0], e[1] - c[1]], det = u[0] * v[1] - u[1] * v[0];
    const t = det ? ((c[0] - b[0]) * v[1] - (c[1] - b[1]) * v[0]) / det : -1, q: Punkt = [b[0] + u[0] * t, b[1] + u[1] * t];
    if (Math.abs(det) > 1e-6 && t >= -1e-6 && d(q, b) < 0.8 && d(q, c) < 0.8) out.push(q); else for (let j = 0; j <= m; j++) out.push(r[(i + j) % n]);
    k += m;
  }
  return out;
}
/** Was links einer Geraden liegt, um `ab` Meter zurück. */
function kappen(r: Punkt[], s: Schnittlinie, ab: number): Punkt[] {
  const out: Punkt[] = [];
  r.forEach((a, i) => { const b = r[(i + 1) % r.length], da = links(s, a) - ab, db = links(s, b) - ab; if (da >= -1e-9) out.push(a); if ((da >= -1e-9) !== (db >= -1e-9)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } });
  const o = out.filter((p, i) => { const q = out[(i + 1) % out.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-3; });
  return o.length >= 3 ? o : [];
}
/** Alle Arten, einen Umriss an seinen einspringenden Ecken zu teilen; die erste lässt ihn ganz. */
function teilungen(r: Punkt[], tiefe = 0): Schnittlinie[][][] {
  const out: Schnittlinie[][][] = [[[]]], n = r.length;
  if (tiefe >= 2) return out;
  for (let i = 0; i < n; i++) {
    const a = r[(i + n - 1) % n], q = r[i], b = r[(i + 1) % n], w1 = Math.atan2(q[1] - a[1], q[0] - a[0]), w2 = Math.atan2(b[1] - q[1], b[0] - q[0]), k = Math.atan2(Math.sin(w2 - w1), Math.cos(w2 - w1));
    if (k > -0.45) continue;
    for (const s of [{ p: q, w: w1 }, { p: q, w: w2 }]) {
      const g: Schnittlinie = { p: s.p, w: s.w + Math.PI }, x = kappen(r, s, 0), y = kappen(r, g, 0);
      if (mass(x) < 55 || mass(y) < 55) continue;
      for (const t1 of teilungen(x, tiefe + 1)) for (const t2 of teilungen(y, tiefe + 1)) if (t1.length + t2.length <= 3) out.push([...t1.map(l => [s, ...l]), ...t2.map(l => [g, ...l])]);
    }
  }
  return out.slice(0, 9);
}

/** Ein Treppenhaus trägt drei bis vier Wohnungen: darüber teilt die Studie das Haus in zwei oder mehr, jedes mit eigenem Eingang, m² (Annahme). */
const HAUS_BIS = 330, HAUS_AB = 85;
/**
 * Ein langes oder grosses Haus in Häuser mit je einem Treppenhaus: geschnitten im Lot zu einer Fassade zwischen zwei Fensterachsen
 * oder in der Flucht einer einspringenden Ecke. Gut ist ein kurzer Schnitt, der kein Fenster kostet und gleich grosse Häuser gibt.
 */
function hausTeilungen(r: Punkt[], eingang: (l: Schnittlinie[]) => boolean, ...lichter: ZLicht[][]): Schnittlinie[][][] {
  const n = r.length, linien: Schnittlinie[] = [];
  for (let i = 0; i < n; i++) {
    const a = r[(i + n - 1) % n], q = r[i], b = r[(i + 1) % n], w1 = Math.atan2(q[1] - a[1], q[0] - a[0]), w2 = Math.atan2(b[1] - q[1], b[0] - q[0]), k = Math.atan2(Math.sin(w2 - w1), Math.cos(w2 - w1));
    if (k < -0.35) linien.push({ p: q, w: w1 }, { p: q, w: w2 }, { p: q, w: (w1 + w2) / 2 + Math.PI / 2 });
    const auf = lichter[0].filter(l => abstandPunktStrecke(l.q, q, b) < 0.05).map(l => l.q).sort((x, y) => (x[0] - q[0]) * Math.cos(w2) + (x[1] - q[1]) * Math.sin(w2) - (y[0] - q[0]) * Math.cos(w2) - (y[1] - q[1]) * Math.sin(w2));
    for (let j = 0; j + 1 < auf.length; j++) linien.push({ p: [(auf[j][0] + auf[j + 1][0]) / 2, (auf[j][1] + auf[j + 1][1]) / 2], w: w2 + Math.PI / 2 });
  }
  const laenge = (x: Punkt[], s: Schnittlinie) => { const t = x.flatMap((a, i) => { const b = x[(i + 1) % x.length], da = links(s, a), db = links(s, b); if ((da >= 0) === (db >= 0)) return []; const u = da / (da - db); return [(a[0] + (b[0] - a[0]) * u - s.p[0]) * Math.cos(s.w) + (a[1] + (b[1] - a[1]) * u - s.p[1]) * Math.sin(s.w)]; }); return t.length === 2 ? Math.abs(t[0] - t[1]) : Infinity; };
  const teile = (x: Punkt[], tiefe: number): { l: Schnittlinie[][]; w: number }[] => {
    const m = mass(x), out: { l: Schnittlinie[][]; w: number }[] = m <= HAUS_BIS || tiefe >= 3 ? [{ l: [[]], w: 0 }] : [];
    if (m < 2 * HAUS_AB || m < 200 || tiefe >= 3) return out;
    const hier = linien.map(s => { const a = kappen(x, s, 0), g: Schnittlinie = { p: s.p, w: s.w + Math.PI }, b = kappen(x, g, 0), ma = mass(a), mb = mass(b), lang = laenge(x, s); if (Math.min(ma, mb) < HAUS_AB || lang > 19) return null; const weg = lichter.flat().filter(l => Math.abs(links(s, l.p)) < 0.95 && drinnen(x, [l.q[0] - l.n[0] * 0.1, l.q[1] - l.n[1] * 0.1])).length / lichter.length; return { s, g, a, b, w: -lang - 6 * weg - (30 * Math.abs(ma - mb)) / m }; }).filter(y => y !== null).sort((p, q) => q!.w - p!.w).filter((y, i, z) => z.findIndex(q => Math.abs(mass(q!.a) - mass(y!.a)) < 6 || Math.abs(mass(q!.b) - mass(y!.a)) < 6) === i).slice(0, tiefe ? 3 : 7);
    for (const y of hier) for (const p of teile(y!.a, tiefe + 1).slice(0, 2)) for (const q of teile(y!.b, tiefe + 1).slice(0, 2)) out.push({ w: y!.w + p.w + q.w - 12, l: [...p.l.map(z => [y!.s, ...z]), ...q.l.map(z => [y!.g, ...z])] });
    return out.sort((p, q) => q.w - p.w).slice(0, 10);
  };
  return teile(r, 0).map(x => x.l).filter(x => x.every(eingang));
}

/** Dasselbe ohne den ganzen Satz: für Tests und um zu sehen, woran ein Umriss scheitert. */
export function zeileRechnen(v: Variante, lage: Lage, gelaende: (p: Punkt) => number | null, vorrat: Vorrat = { rest: SUCHE_HOECHST }): ZeilenErgebnis {
  const nein = (grund: string): ZeilenErgebnis => ({ variante: v.art, grund });
  if (v.koerper.length > 1 && v.koerper.some(k => k.hofgebaeude)) return nein('Grundrisse für das Hofgebäude kann die Studie noch nicht zeichnen.');
  if (v.koerper.length !== 1) return nein(`Grundrisse zeichnet die Studie erst für ein Haus, gerechnet sind ${v.koerper.length}.`);
  const k = v.koerper[0], wand = VOLUMEN_ANNAHMEN.wand, grenze = v.baufeld.grenze;
  const eg = k.geschosse.find(g => g.art === 'voll')!;
  // Ein Dach mit einer Lücke wird nicht gezeichnet (Gegenprüfung vom 25. Dezember 2026: Q23, Q06).
  if (k.dach && dachOffen(k.dach) > 0.05) return nein('das gerechnete Dach ist nicht geschlossen.');

  // ---- Achssystem: die längste Kante zur Strasse; das Haus liegt auf der Seite mit positivem v.
  const ks = eg.umriss.map((a, i) => ({ a, b: eg.umriss[(i + 1) % eg.umriss.length] })).map(e => ({ ...e, l: Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]), art: kantenArt(e.a, e.b, grenze) }));
  // Ein Hinterlieger hat keine Fassade an der Strasse: dann gilt die längste freie.
  const nachLaenge = [...ks].sort((x, y) => y.l - x.l), front = nachLaenge.find(e => e.art === 'strasse') ?? nachLaenge.find(e => e.art === 'hof');
  if (!front) return nein('keine Fassade des Hauses ist frei.');
  const freistehend = ks.every(e => e.art !== 'brandmauer');
  // Der Umriss läuft gegen den Uhrzeigersinn: das Innere liegt links der Kante, also v nach links von u.
  const richtung = Math.atan2(front.b[1] - front.a[1], front.b[0] - front.a[0]), ursprung = front.a;
  const c = Math.cos(richtung), s = Math.sin(richtung);
  const uv = (p: Punkt): Punkt => [(p[0] - ursprung[0]) * c + (p[1] - ursprung[1]) * s, -(p[0] - ursprung[0]) * s + (p[1] - ursprung[1]) * c];
  const kantenVon = (r: Punkt[]): ZKante[] => r.map((a, i) => { const b = r[(i + 1) % r.length]; return { a: uv(a), b: uv(b), art: kantenArt(a, b, grenze) }; });

  // ---- Geschosse mit ihren Fensterachsen.
  const dachUv = k.dach && { umriss: k.dach.umriss.map(uv), traufen: k.dach.traufen.map(([a, b]): [Punkt, Punkt] => [uv(a), uv(b)]), traufe: k.dach.traufe, oben: k.dach.oben, dicke: k.dach.dicke };
  // Fenster nur, wo davor kein fremdes Haus steht (zeile-sicht.ts); eine Lukarne ohne freies Fenster gibt es nicht.
  const fremd = fremdeHaeuser(lage, v.baufeld.grundstueck).map(r => r.map(uv));
  let verbaut = 0;
  const lukFrei = (l: { a: Punkt; b: Punkt }) => sichtVor({ a: uv(l.a), b: uv(l.b) }, fremd) >= SICHT - 1e-6;
  const ueber = k.geschosse.filter(g => g.art !== 'unter').map((g): Geschoss => { const l = (g.lukarnen ?? []).filter(lukFrei), weg = (g.lukarnen?.length ?? 0) - l.length; verbaut += weg; return weg ? { ...g, lukarnen: l } : g; });
  const rand = kantenVon(ueber.filter(g => g.art === 'voll').at(-1)!.umriss), egAussen = eg.umriss.map(uv);
  // Am Hang: vor einem Fenster liegt kein Erdreich (hang-q.ts); wo der Boden höher steht als die Brüstung, gibt es keines.
  const hoehe = eckHoehen(eg.umriss, gelaende, k.kote), rand2 = dichterRing(eg.umriss), dicht = eckHoehen(rand2, gelaende, k.kote), rand2uv = rand2.map(uv);
  let achsenWeg = 0;
  const gs = ueber.map((g, nr) => {
    const kanten = kantenVon(g.umriss), dachraum = !!g.unterDach;
    const innen = dachraum ? g.umriss.map(uv) : scharf(groesstesStueck(nachInnen([[g.umriss]], wand))?.[0] ?? []).map(uv);
    return { g, kanten, innen, hoch: dachraum && k.dach ? stehflaeche(dachUv!, g.von) : undefined,
      lichter: (innen.length < 3 ? [] : lichterVon(g, innen, kanten, rand, egAussen, wand, richtung, uv)).filter(x => !dicht || g.unterDach || fensterFrei(rand2uv, dicht, x.q, g.von))
        // Vor dem Glas liegt kein Erdreich: es beginnt über ihm, so viel weniger Licht rechnet die Suche; bleibt zu wenig, gibt es dort kein Fenster.
        .flatMap((x): ZLicht[] => { if (!dicht || g.unterDach) return [x]; const glas = glasUeberErde(p => hoeheAn(rand2uv, dicht, p), x, FENSTER.breite, g.von, g.von + Math.min(g.bis - g.von - 0.35, 2.5), Math.min(FENSTER.hoehe, g.bis - g.von - 1.05)); return glas ? [{ ...x, m2: FENSTER.breite * (glas[1] - glas[0]) }] : []; })
        // Die Achse bleibt, ohne Glas: an ihr teilen Wände weiter, und dahinter kann ein Bad liegen.
        .map((x): ZLicht => { const frei = x.form === 'dach' || freieSicht(x.q, x.n, x.form === 'wand' ? SICHT_HALB : x.halb, fremd) >= SICHT - 1e-6; if (!frei && nr === 1) achsenWeg++; return frei ? x : { ...x, m2: 0, dunkel: true }; }) };
  });
  const steht = new Map(gs.map(x => [x.g.von, x.hoch] as const));
  if (gs.some(x => x.innen.length < 3)) return nein('ein Geschoss hat keine Fläche innerhalb der Aussenwand.');
  const boden = dicht ? (p: Punkt) => hoeheAn(rand2uv, dicht, p) : null;
  const wirklich: Wirklich = { fremd, steht: g => steht.get(g.von), dach: dachUv };
  // Zuerst mit dem Treppenhaus bis unter das Dach; ist das Dach dafür zu schmal, gehört es über eigene Treppen den Wohnungen darunter.
  const fertigGezeichnet = <T extends ZeilenErgebnis>(p: T): T => { if (!('grund' in p)) for (const g of p.geschosse) schaechteSetzen(g); return p; };
  const ganz = versuche(false);
  if (!('grund' in ganz) && ganzeHnf(ganz) >= KNAPP_UNTER * ganz.hnfGerechnet || ueber.filter(g => g.unterDach).length !== 1) return fertigGezeichnet(ganz);
  // Auch wo der erste Plan das Dach nur als Estrich zeigt (Z032): es gilt der mit mehr Wohnfläche.
  const oben = versuche(true);
  return fertigGezeichnet('grund' in oben || !('grund' in ganz) && ganzeHnf(ganz) >= ganzeHnf(oben) ? ganz : oben);

  function versuche(maisonette: boolean): ZeilenErgebnis {
  // Das zweite Dachgeschoss erreicht die Wohnung darunter über ihre eigene Treppe: das Treppenhaus endet im ersten.
  const galerie = maisonette || gs.filter(x => x.g.unterDach).length === 2 ? gs[gs.length - 1] : null, mitKern = galerie ? gs.slice(0, -1) : gs;
  // So hoch führt die Treppe aus einer Wohnung hinauf.
  const hinauf = galerie ? galerie.g.von - mitKern.at(-1)!.g.von : 0;
  const langster = Math.max(...mitKern.slice(0, -1).map(x => treppe(x.g.bis - x.g.von).lauf), treppe(2.7).lauf);
  // Der Lauf ins Dachgeschoss wendet unter der Traufe: reicht die Höhe dort nicht, ist das Treppenhaus so viel tiefer, bis sie reicht.
  const letzter = mitKern.at(-1)!, davor = mitKern.at(-2);
  const lauf = dachUv && davor && letzter.g.unterDach ? Math.max(langster, ...[wendePlatz(dachUv, wand, (davor.g.von + letzter.g.von) / 2)].filter(y => y > WAND_ZUM_KOPF).map(y => y + treppe(letzter.g.von - davor.g.von).lauf)) : langster;

  // ---- Flügel und Lagen des Treppenhauses.
  const seite = (n: Punkt): KantenArt => {
    const je = new Map<KantenArt, number>();
    for (const e of kantenVon(eg.umriss)) { const l = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]), q = ((e.b[1] - e.a[1]) * n[0] - (e.b[0] - e.a[0]) * n[1]) / (l || 1); if (q > 0.8) je.set(e.art, (je.get(e.art) ?? 0) + l); }
    return [...je].sort((x, y) => y[1] - x[1])[0]?.[0] ?? 'hof';
  };
  const seiten = { S: seite([0, -1]), H: seite([0, 1]), L: seite([-1, 0]), R: seite([1, 0]) };
  const zumGeschoss = (plan: ZGrundriss, i: number): ZGeschoss => ({ ...plan, raeume: plan.raeume.map(r => ({ ...r })), wohnungen: plan.wohnungen.map(w => ({ ...w })), geschoss: mitKern[i].g, kurz: kurz(mitKern[i].g), aussen: mitKern[i].g.umriss.map(uv), kanten: mitKern[i].kanten, innen: mitKern[i].innen, fenster: [], balkone: [] });
  const dachZeichnen = (): ZDach | null => (k.dach ? { umriss: k.dach.umriss.map(uv), traufen: k.dach.traufen.map(([a, b]) => [uv(a), uv(b)]), fuss: k.dach.fuss, traufe: k.dach.traufe, oben: k.dach.oben, dicke: k.dach.dicke, lukarnen: ueber.flatMap(g => (g.lukarnen ?? []).map(l => ({ a: uv(l.a), b: uv(l.b) }))) } : null);
  const merk = new Map<string, SPlan[]>(), NICHTS = 'Die Studie findet dafür noch keinen Grundriss';
  let erster: ZeilenProjekt | null = null;
  // Ist der halbe Vorrat gebraucht und hält ein Plan der ersten Fassaden alle Regeln, genügt er: an grossen Häusern kosten die
  // übrigen Fassaden mehr Zeit, als sie bringen.
  const geprueft = new Set<SPlan>();
  /** Mehr Wohnfläche kann das fertige Haus aus diesem Plan nicht haben: seine Räume, alle Lukarnen, das ganze Geschoss darüber. */
  const zusatz = ueber.reduce((t, g) => t + (g.lukarnen ?? []).reduce((s, l) => s + l.m2, 0), 0) + (galerie ? mass(galerie.innen) : 0);
  const hoechstensHnf = (plan: SPlan) => plan.geschosse.reduce((t, g) => t + g.hnf, 0) + zusatz;
  const schonGut = (linien: Schnittlinie[], out: SPlan[]): ZeilenProjekt | null => {
    if (linien.length) return null;
    let best: ZeilenProjekt | null = null, danach = 0;
    for (const plan of [...out].sort((x, y) => y.wert - x.wert).slice(0, 25).filter(x => !geprueft.has(x))) {
      if (best && danach++ >= NACH_DEM_ERSTEN) break;
      if (best && hoechstensHnf(plan) <= guete(best) + 0.5) continue;
      const p = fertig(plan);
      if (istGut(p)) { if (!best || guete(p) > guete(best) + 0.5) best = p; } else geprueft.add(plan);
    }
    // Bliebe das zweite Dachgeschoss leer, sucht die Studie weiter: vielleicht führt anderswo eine Treppe hinauf (Q22).
    return best && galerie && !best.geschosse[best.geschosse.length - 1].raeume.some(r => r.name === 'Galerie') ? null : best;
  };
  let sofort: ZeilenProjekt | null = null, knapp = null as ZeilenProjekt | null;

  // Zuerst das ganze Haus um ein oder mehrere Treppenhäuser in einer Flucht; an der Strassenecke danach Flügel für Flügel.
  for (const teilung of teilungen(egAussen)) {
    const plaene: SPlan[] = [];
    const je = teilung.map(l => { const key = l.map(x => `${x.p.map(q => q.toFixed(1))}|${x.w.toFixed(2)}`).join(';'); if (!merk.has(key)) merk.set(key, fluegelPlanen(l)); return merk.get(key)!; });
    if (sofort) { if (ganzeHnf(sofort) >= KNAPP_UNTER * (sofort as ZeilenProjekt).hnfGerechnet) return sofort; knapp = sofort; break; }
    if (je.some(x => !x.length)) continue;
    for (let i = 0; i < (teilung.length === 1 ? je[0].length : 3); i++) {
      const teile = je.map(x => x[Math.min(i, x.length - 1)]);
      plaene.push(verbinden(teile));
    }
    let best: ZeilenProjekt | null = null, danach = 0;
    for (const plan of plaene.sort((x, y) => y.wert - x.wert)) {
      if (best && danach++ >= NACH_DEM_ERSTEN) break;
      if (best && hoechstensHnf(plan) <= guete(best) + 0.5) continue;
      const p = fertig(plan);
      if (istGut(p)) { if (!best || guete(p) > guete(best) + 0.5) best = p; }
      else erster ??= p;
    }
    if (best && ganzeHnf(best) >= KNAPP_UNTER * best.hnfGerechnet) return best;
    if (best) { knapp = best; break; }
  }
  // Danach die Wohnungen rund um das Treppenhaus: für die Strassenecke und mehrkantige Häuser (zeile-ecke.ts).
  const rundum = eckeSuchen();
  if (rundum || knapp) return !knapp || rundum && ganzeHnf(rundum) > ganzeHnf(knapp) ? rundum : knapp;
  if (!erster) return nein(`${NICHTS}: ihr Verfahren setzt ein oder mehrere Treppenhäuser an eine Fassade und zwei Reihen Zimmer daneben. Das heisst nicht, dass es keinen gibt.`);
  return nein(`${NICHTS}, der alle ihre Regeln hält (${(erster as ZeilenProjekt).befunde.filter(b => b.hart && !b.ok).slice(0, 2).map(b => `${b.regel}: ${b.ist}`).join('; ')}).`);

  function eckeSuchen(): ZeilenProjekt | null {
    const aussen = kantenVon(eg.umriss), ohneStrasse = aussen.every(e => e.art !== 'strasse');
    const anteil = Math.min(vorrat.ecke ??= ECKE_HOECHST, knapp ? ECKE_KNAPP : maisonette ? Infinity : ECKE_HOECHST * 0.65);
    let gesamt = anteil; // Steht schon ein Grundriss, sucht die Studie nur kurz nach einem besseren.
    const fassaden: EFassade[] = aussen.map(e => ({ ...e, eingang: e.art === 'strasse' || freistehend || ohneStrasse || nebenStrasse(e, aussen) }));
    const planen = (linien: Schnittlinie[]): SPlan[] => {
      const schneiden = (r: Punkt[]) => linien.reduce((q, l) => (q.length ? kappen(q, l, ZM.trenn / 2) : q), r), auf = (p: Punkt) => linien.every(l => links(l, p) > 0.95);
      const felder = mitKern.map((x, i) => ({ ring: schneiden(x.innen), licht: x.lichter.filter(y => auf(y.p)), eg: i === 0, dach: !!x.g.unterDach, fassade: (m: Punkt) => aussenBei(x.kanten, m), hoch: x.hoch }));
      if (felder.some(f => mass(f.ring) < 25)) return [];
      // Jeder Flügel hat seinen Anteil: sonst bleibt für den zweiten nichts.
      const rest: Vorrat = { rest: Math.min(gesamt, ECKE_FLUEGEL) }, vorher = rest.rest;
      const out = eckePlanen(felder, lauf, fassaden.filter(e => linien.every(l => links(l, mitteVon(e)) > -0.5)), galerie ? { ring: schneiden(galerie.innen), hoch: galerie.hoch ?? [], hoehe: hinauf } : null, rest, (i, plan, kern) => {
        // Dieselben Regeln wie am ganzen Haus, an einem Geschoss allein; was ausserhalb des Flügels liegt, gehört nicht dazu.
        const g = geschossBauen(plan, i, [kern]);
        const offen = pruefen([g, g], [kern], 1, 1, 1, richtung, wirklich, rand, true).filter(b => !b.ok && b.hart && !NUR_GANZ.includes(b.regel));
        return !offen.length ? true : offen.every(b => b.regel === BAD_REGEL) ? 'bad' : false;
      });
      gesamt -= vorher - rest.rest; vorrat.ecke = Math.max(0, vorrat.ecke! - vorher + rest.rest);
      return out;
    };
    // Näher als eine Mauerstärke an einer Fassade, die keine Brandmauer ist.
    const aussenBei = (ks: ZKante[], m: Punkt) => { let d = Infinity, frei = false; for (const k of ks) { const x = abstandPunktStrecke(m, k.a, k.b); if (x < d) { d = x; frei = k.art !== 'brandmauer'; } } return d < wand + 0.15 && frei; };
    let best: ZeilenProjekt | null = null;
    const fluegel = new Map<Schnittlinie[], SPlan[]>(), hol = (l: Schnittlinie[]) => { const k = [...fluegel.keys()].find(q => q.length === l.length && q.every((x, i) => Math.abs(x.p[0] - l[i].p[0]) + Math.abs(x.p[1] - l[i].p[1]) + Math.abs(x.w - l[i].w) < 1e-6)); if (k) return fluegel.get(k)!; const x = planen(l); fluegel.set(l, x); return x; };
    const eingang = (l: Schnittlinie[]) => fassaden.some(e => e.eingang && [0.2, 0.5, 0.8].filter(t => l.every(q => links(q, [e.a[0] + (e.b[0] - e.a[0]) * t, e.a[1] + (e.b[1] - e.a[1]) * t]) > 0)).length * Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) > 9);
    for (const teilung of hausTeilungen(egAussen, eingang, gs[0].lichter, gs[Math.min(1, gs.length - 1)].lichter)) {
      if (gesamt <= 0) break;
      const je: SPlan[][] = []; for (const l of teilung) { const x = hol(l); if (!x.length) break; je.push(x); }
      if (je.length < teilung.length) continue;
      for (let i = 0; i < (je.length === 1 ? je[0].length : 3); i++) {
        const p = fertig(verbinden(je.map(x => x[Math.min(i, x.length - 1)])));
        if (istGut(p)) { if (!best || guete(p) > guete(best) + 0.5) best = p; } else erster ??= p;
      }
      if (best) break;
    }
    return best;
  }
  /** Die Pläne der Flügel nebeneinander als ein Haus. */
  function verbinden(teile: SPlan[]): SPlan {
    return { kerne: teile.flatMap(x => x.kerne), wert: teile.reduce((t, x) => t + x.wert, 0), geschosse: mitKern.map((_, g) => {
      const raeume: ZRaum[] = [], tueren: ZTuer[] = [], wohnungen: ZGrundriss['wohnungen'] = [];
      for (const t of teile) { const d = wohnungen.length, x = t.geschosse[g]; raeume.push(...x.raeume.map(r => ({ ...r, whg: r.whg == null ? null : r.whg + d }))); tueren.push(...x.tueren); wohnungen.push(...x.wohnungen); }
      return { raeume, tueren, wohnungen, hnf: raeume.filter(r => r.flaechenart === 'HNF').reduce((x, r) => x + r.m2, 0) };
    }) };
  }

  /** Die besten Pläne eines Flügels über alle Fassaden, an denen das Treppenhaus stehen kann. */
  function fluegelPlanen(linien: Schnittlinie[]): SPlan[] {
    const um = linien.reduce((r, l) => kappen(r, l, 0), egAussen), aussen = kantenVon(eg.umriss);
    const felder = mitKern.map(x => linien.reduce((r, l) => (r.length ? kappen(r, l, ZM.trenn / 2) : r), x.innen)), oben = galerie ? linien.reduce((r, l) => (r.length ? kappen(r, l, ZM.trenn / 2) : r), galerie.innen) : null;
    if (felder.some(r => mass(r) < 25)) return [];
    const auf = (p: Punkt) => linien.every(l => links(l, p) > 0.95), hier = aussen.filter(e => e.art !== 'brandmauer' && Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) >= 5 && linien.every(l => links(l, [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2]) > 0.1)).sort((x, y) => Number(y.art === 'strasse') - Number(x.art === 'strasse') || Math.hypot(y.b[0] - y.a[0], y.b[1] - y.a[1]) - Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1]));
    const out: SPlan[] = [];
    // Die Fassaden an der Strasse zuerst; reichen ihre Pläne, sucht die Studie nicht weiter.
    for (const e of hier) for (const an of ['S', 'H'] as const) {
      if (an === 'S' && out.length >= 10) break;
      if (vorrat.rest <= 0) break;
      const davor = out.length;
      // Die Fassade e liegt dem Treppenhaus gegenüber (S) oder trägt es (H).
      const w = Math.atan2(e.b[1] - e.a[1], e.b[0] - e.a[0]) + (an === 'H' ? Math.PI : 0), cw = Math.cos(w), sw = Math.sin(w), D = ([x, y]: Punkt): Punkt => [x * cw + y * sw, -x * sw + y * cw], Z = ([x, y]: Punkt): Punkt => [x * cw - y * sw, x * sw + y * cw];
      const us = um.map(D), l = Math.max(...us.map(p => p[0])) - Math.min(...us.map(p => p[0]));
      if (l < 7.5) continue;
      // Der Eingang: durch das Haus, wenn gegenüber die Strasse liegt; neben dem Lauf, wenn er an der Strasse oder an einer freien Seite steht.
      const nach = (x: ZKante) => { const n: Punkt = [x.b[1] - x.a[1], -(x.b[0] - x.a[0])], d = D(n), m = Math.hypot(n[0], n[1]); return d[1] / m; };
      const gegenueber = aussen.filter(x => x.art !== 'brandmauer' && nach(x) > 0.75 && linien.every(q => links(q, [(x.a[0] + x.b[0]) / 2, (x.a[1] + x.b[1]) / 2]) > 0.1));
      if (an === 'S' && !gegenueber.length) continue;
      const zugang = an === 'S' && e.art === 'strasse' ? 'S' as const : an === 'H' && (e.art === 'strasse' || freistehend || nebenStrasse(e, aussen)) ? 'H' as const : null;
      if (!zugang) continue;
      const g2 = felder.map((r, i): SGeschoss => ({ ring: r.map(D), eg: i === 0, dach: !!mitKern[i].g.unterDach, hoch: mitKern[i].hoch?.map(q => q.map(D)), licht: mitKern[i].lichter.filter(x => auf(x.p)).map(x => { const n = D(x.n), q: Licht['seite'] = Math.abs(n[1]) >= 0.7 ? (n[1] < 0 ? 'S' : 'H') : n[0] < 0 ? 'L' : 'R'; return { p: D(x.p), seite: q, m2: x.m2, nord: x.nord, halb: x.halb }; }) }));
      const obenD = oben && galerie && { ring: oben.map(D), hoch: (galerie.hoch ?? []).map(q => q.map(D)), hoehe: hinauf }, ringe = spaennerPlanen(g2, lauf, zugang, true, obenD, vorrat);
      if (!ringe.length || um.length <= 6 && mass(um) < 150) ringe.push(...spaennerPlanen(g2, lauf, zugang, false, obenD, vorrat));
      // Ein Eingang an der Strasse vor einem seitlichen, der vor einem hinter dem Haus.
      const weg = e.art === 'strasse' ? 0 : nebenStrasse(e, aussen) ? 6 : 14;
      for (const x of ringe) out.push({ wert: x.wert - weg, kerne: x.kerne.map(q => ({ ...q, o: Z(q.o), d: Z(q.d), n: Z(q.n), lift: q.lift?.map(Z) ?? null, mitte: Z(q.mitte) })), geschosse: x.geschosse.map(q => ({ ...q, raeume: q.raeume.map(r => ({ ...r, umriss: r.umriss.map(Z), ...(r.vorher ? { vorher: r.vorher.map(Z) } : {}), ...(r.stiege ? { stiege: stiegeDrehen(r.stiege, Z) } : {}) })), tueren: q.tueren.map(t => ({ ...t, a: Z(t.a), b: Z(t.b) })) })) });
      if (out.length > davor && vorrat.rest < SUCHE_HOECHST / 2 && (sofort = schonGut(linien, out))) return out;
    }
    return out.sort((x, y) => y.wert - x.wert).slice(0, 90);
  }

  /**
   * Lukarnen gehören dem Raum dahinter. Zurück kommen die, in die man hineingehen kann, mit 0.80 m wie durch jede Tür; nur sie werden
   * gezeichnet. Eine vor einer Trennwand, einer Diele, dem Treppenhaus oder dem Estrich gibt es nicht (46 von 235 Grundrissen, Abnahme
   * vom 25. Dezember 2026): braucht der Raum daneben Licht, liegt dort ein Fenster in der Dachfläche.
   */
  function lukarnenZuteilen(g: ZGeschoss): { a: Punkt; b: Punkt }[] {
    const offen: { a: Punkt; b: Punkt }[] = [];
    for (const l of g.geschoss.lukarnen ?? []) {
      const r = l.innen.map(uv), n: Punkt = [r[3][0] - r[0][0], r[3][1] - r[0][1]], nl = Math.hypot(n[0], n[1]) || 1, d: Punkt = [n[0] / nl, n[1] / nl], laengs: Punkt = [-d[1], d[0]], hinter = [0, 0.35, -0.35, 0.6, -0.6].flatMap(s => [0.15, 0.5].map(t => [(r[2][0] + r[3][0]) / 2 + d[0] * t + laengs[0] * s, (r[2][1] + r[3][1]) / 2 + d[1] * t + laengs[1] * s] as Punkt));
      const raeume = hinter.map(q => g.raeume.find(x => x.art !== 'entree' && x.art !== 'treppe' && drinnen(x.umriss, q))).filter(Boolean);
      // Der nächste Raum dahinter; eine Diele bekommt keine, sie würde nur grösser (Q22: 7.8 statt 6 m², und der Gang galt als zu lang).
      const raum = raeume.find(x => x!.whg != null && MIT_LUKARNE.includes(x!.art));
      if (!raum) continue;
      // Liegt eine Installationswand dazwischen, reicht die Lukarne durch sie hindurch bis in den Raum.
      const bis = (x: number): Punkt[] => [r[0], r[1], [r[2][0] + d[0] * x, r[2][1] + d[1] * x], [r[3][0] + d[0] * x, r[3][1] + d[1] * x]];
      // Stösst hinter der Lukarne eine Trennwand an, bleibt sie stehen: der Raum nimmt nur, was auf seiner Seite liegt.
      const seite = (x: Punkt[]): Punkt[] => groesstesStueck(g.raeume.filter(y => y !== raum && y.art !== 'treppe' && y.art !== 'entree').reduce<Flaeche>((f, y) => (f.length ? mitAbstand(ohneNah(f, y.umriss), y.umriss.map((a, i) => ({ a, b: y.umriss[(i + 1) % y.umriss.length], abstand: ZM.leicht }))) : f), [[x]]))?.[0] ?? [], mit = (x: Punkt[]) => (x.length ? zusammen([raum.umriss, x]) : raum.umriss);
      let q = seite(bis(0.03)), neu = mit(q), m = mass(neu) - mass(raum.umriss);
      if (m < 0.5 * l.m2) { q = seite(bis(0.25)); neu = mit(q); m = mass(neu) - mass(raum.umriss); }
      if (m < 0.5 * l.m2) continue;
      // Hinter einem Lift oder einer Wand kommt man nicht in sie hinein: dann gibt es sie nicht (Z065, 25. Dezember 2026).
      const treppen = treppenIm(g, raum), mitten: Punkt[] = [0.4, 0.45, 0.5, 0.6].flatMap(t => [0, 0.1, -0.1, 0.2, -0.2].map(s => [(r[0][0] + r[1][0]) / 2 + d[0] * t + laengs[0] * s, (r[0][1] + r[1][1]) / 2 + d[1] * t + laengs[1] * s] as Punkt));
      const weg = raumBegehen(neu, treppen.map(t => t.umriss), [...tuerZiele(neu, g.tueren), { name: 'Lukarne', orte: mitten }]);
      if (weg.verstellt.includes('Lukarne') || weg.stuecke.length > 1 && raumGeht(raum.umriss, [])) continue;
      offen.push({ a: uv(l.a), b: uv(l.b) });
      raum.umriss = neu; raum.m2 += m; g.innen = zusammen([g.innen, q]);
      if (raum.whg != null && raum.flaechenart === 'HNF') { g.wohnungen[raum.whg] = { ...g.wohnungen[raum.whg], hnf: g.wohnungen[raum.whg].hnf + m }; g.hnf += m; }
    }
    return offen;
  }
  function geschossBauen(plan: ZGrundriss, i: number, kerne: ZKern[]): ZGeschoss {
    const g = zumGeschoss(plan, i);
    fensterSetzen(g, i, gs[i].lichter, kerne, wand, dachZeichnen(), i === mitKern.length - 1, boden, fremd, lukarnenZuteilen(g));
    baederRichten(g, gs[i].hoch);
    return g;
  }
  /** Aus dem Plan das ganze Haus: zweites Dachgeschoss, Fenster, Balkone, Prüfungen, Umgebung. */
  function fertig(plan: SPlan): ZeilenProjekt {
    const geschosse: ZGeschoss[] = plan.geschosse.map(zumGeschoss);
    if (galerie) {
      // Am Giebel liegt dort kein Fenster (Art. 24d Abs. 3 BZO).
      const zweites = galerie.g.name.startsWith('2'), o = galerieSetzen(geschosse[geschosse.length - 1], { ring: galerie.innen }, galerie.lichter.filter(l => l.form !== 'giebel' || !zweites), zweites, galerie.hoch ?? [], letzter.hoch ?? null);
      geschosse.push({ ...o, geschoss: galerie.g, kurz: kurz(galerie.g), aussen: galerie.g.umriss.map(uv), kanten: galerie.kanten, innen: galerie.innen, fenster: [], balkone: [], galerie: true });
    }
    const lukarnen = geschosse.map(lukarnenZuteilen);
    geschosse.forEach((g, i) => { if (!g.galerie) baederRichten(g, gs[i].hoch); });
    const dach = dachZeichnen();
    geschosse.forEach((g, i) => fensterSetzen(g, i, gs[i].lichter, plan.kerne, wand, dach, g === geschosse.filter(x => !x.galerie).at(-1), boden, fremd, lukarnen[i]));
    // Eine Lukarne, in die kein Raum hineinreicht, bliebe blind: sie wird nicht gezeichnet, und der Hinweis nennt ihre Fläche.
    const luk = dach?.lukarnen ?? [], blind = luk.filter(l => !geschosse.some(g => g.fenster.some(x => x.lukarne && Math.hypot(mitteVon(x)[0] - mitteVon(l)[0], mitteVon(x)[1] - mitteVon(l)[1]) < 0.3)));
    if (dach) dach.lukarnen = luk.filter(l => !blind.includes(l));
    balkoneSetzen(geschosse, uv, v, boden);

    // ---- Zahlen und Befunde
    const estrich = geschosse.flatMap(g => g.raeume).filter(r => r.name === 'Estrich').reduce((t, r) => t + r.m2, 0);
    const soll = v.hnf - (v.innen > 0 ? (estrich * v.hnf) / v.innen : 0); // Der Estrich ist keine Wohnfläche: er zählt auch nicht im Soll.
    // Wer keinen Balkon hat, bekommt eine Loggia oder einen Dacheinschnitt, solange der Plan genug von der Rechnung zeigt.
    const vorher = geschosse.reduce((t, g) => t + g.hnf, 0);
    let frei = vorher - (mindestAnteil(eg.innen) + 0.03) * soll;
    frei -= einschnitteSetzen(geschosse, dach, wand, frei);
    loggienSetzen(geschosse, wand, frei, boden, i => aussenraum(geschosse, geschosse[i.g], i.w, hoehe) != null);
    const mitSpalten = geschosse.reduce((t, g) => t + g.hnf, 0), spalten = spaltenAbziehen(geschosse), hnf = mitSpalten - spalten;
    const keller = k.geschosse.find(g => g.nurNebenraeume);
    const wohnungen: ZeilenProjekt['wohnungen'] = geschosse.filter(g => !g.galerie).flatMap(g => g.wohnungen.map((w, i) => ({ nr: `${g.kurz.replace('. ', '.')}-${i + 1}`, geschoss: g.geschoss.name, zimmer: w.zimmer, hnf: w.hnf, aussen: aussenraum(geschosse, g, i, hoehe) })));
    if (galerie) {
      const oben = geschosse[geschosse.length - 1], unten = geschosse[geschosse.length - 2], erste = wohnungen.length - unten.wohnungen.length;
      oben.wohnungen.forEach((w, i) => { wohnungen[erste + i].hnf += w.hnf; if (w.hnf > 0) wohnungen[erste + i].zimmer += oben.raeume.filter(r => r.whg === i && r.flaechenart === 'HNF').length; });
    }
    const befunde = pruefen(geschosse, plan.kerne, wohnungen.length, hnf, soll, richtung, wirklich);

    // ---- Umgebung: Gelände an den Ecken, Nachbarhäuser mit den Geschossen des Registers.
    const haus = eg.umriss;
    const nachbarn = lage.boden.filter(b => b.art === 'gebaeude').flatMap(b => {
      const r = b.umriss[0]?.[0];
      if (!r || !lage.nachbarn.some(n => flaecheMass(n.umriss) > 0 && innerhalb(n.umriss[0]?.[0], schwer(r)))) return [];
      const reg = (lage.register ?? []).filter(x => innerhalb(r, x.punkt)).map(x => x.geschosse ?? 0);
      const abst = Math.min(...r.map(p => Math.min(...haus.map((a, i) => abstandPunktStrecke(p, a, haus[(i + 1) % haus.length])))), ...haus.map(p => Math.min(...r.map((a, i) => abstandPunktStrecke(p, a, r[(i + 1) % r.length])))));
      return abst > 30 ? [] : [{ umriss: r.map(uv), hoehe: Math.max(...reg, 0) * 3, angebaut: abst < ANSTOSS, abstand: abst, nummer: lage.nachbarn.find(n => innerhalb(n.umriss[0]?.[0], schwer(r)))?.nummer ?? null, egid: b.egid ?? null }];
    });
    const spaltHier = spalten > 0.5 ? [`${de(spalten, 1)} m² liegen in Nischen und Spalten, die schmaler sind als ${de(GANG.spalt, 1)} m: sie sind gezeichnet, zählen aber nicht zur Hauptnutzfläche (Annahme).`] : [];
    const ohneAussen = wohnungen.filter(w => !w.aussen).length;
    const ohneLicht = plan.kerne.filter(q => !geschosse[0].fenster.some(f => f.whg == null && f.z0 > 1.5 && Math.abs((mitteVon(f)[0] - q.o[0]) * q.n[0] + (mitteVon(f)[1] - q.o[1]) * q.n[1]) < 1.5 && Math.abs((mitteVon(f)[0] - q.mitte[0]) * q.d[0] + (mitteVon(f)[1] - q.mitte[1]) * q.d[1]) < TH.breite)).length;
    const hinweise = [
      ...spaltHier,
      ...(geschosse.some(g => g.balkone.length) ? [`Balkone je Fassade höchstens auf einem Drittel ihrer Länge: zum Hof ${de(BALKON.hof, 1)} m tief (§ 260 Abs. 3 PBG in der Fassung bis 28. Februar 2017; in QI, Gebiet b bis d, Art. 24g Abs. 5 lit. d BZO), zur Strasse und im seitlichen Bereich ${de(BALKON.strasse, 1)} m (Art. 24g Abs. 4, 24l Abs. 4 und 24o Abs. 6 BZO). Sie zählen nicht zur Hauptnutzfläche.`] : []),
      ...(geschosse.some(g => g.nischen?.some(x => x.art === 'loggia')) ? [`Loggien ${de(LOGGIA.breite, 1)} × ${de(LOGGIA.tief, 1)} m, wo kein Balkon Platz hat (Annahme): sie liegen im Haus und gehen von der Hauptnutzfläche ab.`] : []),
      ...(dach?.einschnitte?.length ? ['Dacheinschnitte nur im ersten Dachgeschoss (Art. 24d Abs. 2 BZO), jeder an der Stelle einer Lukarne: zusammen höchstens ein Drittel der Fassade (§ 292 PBG in der Fassung bis 28. Februar 2017). Dazu muss sich das Dach gut in die Dachlandschaft einfügen (Art. 24d Abs. 1 BZO); das beurteilt das Bauamt.'] : []),
      ...(ohneAussen ? [`${ohneAussen} von ${wohnungen.length} Wohnungen haben keinen eigenen Aussenraum: das Drittel ist vergeben, das Wohnen zu klein für eine Loggia, oder unter dem Dach liegt keine Lukarne davor.`] : []),
      (() => {
        // Dieselbe Fläche, die das Register als Wohnungsfläche führt: alles hinter der Wohnungstür, ohne die Treppe zur Galerie.
        const gr = mitKernGeschosse(geschosse).flatMap(g => g.wohnungen.map((w, i) => ({ z: Math.floor(w.zimmer), m: g.raeume.filter(r => r.whg === i && r.art !== 'treppe').reduce((t, r) => t + r.m2, 0) })));
        return `Wohnungsflächen im Mittel (in Klammern der übliche Wert neuer Wohnungen im Kanton Zürich, Median des Gebäude- und Wohnungsregisters seit 2010): ${[1, 2, 3, 4, 5].filter(q => gr.some(x => x.z === q)).map(q => { const y = gr.filter(x => x.z === q); return `${q}.5 Zimmer ${de(y.reduce((t, x) => t + x.m, 0) / y.length)} m²${q > 1 ? ` (${UEBLICH[q]})` : ''}`; }).join(', ')}.`;
      })(),
      ...(galerie && !geschosse[geschosse.length - 1].raeume.some(r => r.name === 'Galerie') ? [`Das ${geschosse[geschosse.length - 1].geschoss.name} ist als Estrich gezeichnet, ${estrichSatz(estrichWege(geschosse.slice(-1)))}: für eine Treppe aus einer Wohnung findet die Studie darunter keinen Platz. Die Rechnung zählt dort ${de(galerie.g.innen)} m² innerhalb der Aussenwand mit, die gezeichnete Hauptnutzfläche nicht.`] : []),
      ...geschosse.filter(g => !g.galerie && g.geschoss.unterDach && !g.raeume.some(r => r.flaechenart === 'HNF')).map(g => `Das ${g.geschoss.name} ist als Estrich gezeichnet, ${estrichSatz(estrichWege([g]))}: eine Wohnung mit ${de(STEHHOEHE, 2)} m Stehhöhe über jeder Tür und genug Fenstern findet die Studie dort nicht. Es zählt nicht zur Hauptnutzfläche.`),
      ...(blind.length ? [`${blind.length} von ${luk.length} gerechneten Lukarnen sind nicht gezeichnet: dahinter liegt eine Wand, eine Diele oder Estrich, man käme nicht hinein. Die Rechnung zählt dort ${de(ueber.flatMap(g => g.lukarnen ?? []).filter(l => blind.some(b => Math.hypot(uv(l.a)[0] - b.a[0], uv(l.a)[1] - b.a[1]) < 0.01)).reduce((x, l) => x + l.m2, 0), 1)} m² mit.`] : []),
      ...(achsenWeg || verbaut ? [`Kein Fenster, wo auf weniger als ${de(SICHT, 1)} m ein fremdes Haus steht: ${[achsenWeg ? `${achsenWeg} Fensterachsen je Geschoss bleiben Mauer` : '', verbaut ? `${verbaut} gerechnete Lukarnen sind nicht gezeichnet` : ''].filter(Boolean).join(', ')}; dort liegen Bad, Treppe oder Reduit. ${SICHT_QUELLE}.`] : []),
      keller ? 'Keller, Veloraum und Technik liegen im Untergeschoss unter dem ganzen Haus: im Schnitt gezeichnet, im Grundriss nicht eingeteilt; die Treppe dorthin liegt unter dem ersten Lauf und fehlt in der Zeichnung.' : 'Keller, Veloraum und Technik liegen im Untergeschoss; es ist nicht gezeichnet.',
      ...(nachbarn.some(n => n.hoehe > 0) ? ['Höhe der Nachbarhäuser: Geschosse des Gebäuderegisters zu 3 m (Annahme), bis die Messung aus swissBUILDINGS3D da ist. Der Abstand in den Ansichten ist die kürzeste Entfernung im Grundriss, gemessen in der Amtlichen Vermessung.'] : []),
      `${plan.kerne.length === 1 ? 'Das Treppenhaus liegt' : `${plan.kerne.length} Treppenhäuser liegen`} an der Fassade, ${ohneLicht ? `${ohneLicht === plan.kerne.length ? 'ohne' : `${ohneLicht} davon ohne`} Fenster, weil davor ein fremdes Haus steht oder die Hausecke zu nah ist: Licht und Rauchabzug künstlich (§ 302 Abs. 4 PBG)` : 'mit Fenster am Zwischenpodest (Annahme)'}.${plan.kerne.some(x => !x.lift) ? ' Kein Lift: bis vier Wohnungen verlangt das Gesetz keinen (§ 239b PBG).' : ''}`,
    ];
    return {
      variante: v.art, richtung, ursprung, seiten, geschosse, kerne: plan.kerne, dach, kote: k.kote, laden: geschosse.flatMap(g => g.raeume).filter(r => r.art === 'laden').reduce((t, r) => t + r.m2, 0),
      gelaende: hoehe, gelaendeLinie: dicht && rand2uv.map((q, i) => ({ q, z: dicht[i] })), keller: keller ? { von: keller.von } : null, estrich, nachbarn, hnf, insFreie: vorher - mitSpalten, hnfGerechnet: v.hnf, innen: v.innen, wohnungen, befunde, hinweise,
    };
  }
}
}
/** Die Badtüren dorthin, wo daneben alles Platz hat; was danach kein ganzes Bad ist, heisst, was es ist: WC oder Reduit. */
function baederRichten(g: ZGeschoss, hoch: Hoch | undefined): void {
  const fassade = (m: Punkt) => kanteOffen(g, m);
  const wohnen = g.raeume.filter(r => r.art === 'wohnen').length;
  const stehen: Stehen = g.geschoss.unterDach ? { key: `dach ${(hoch ?? []).map(r => r.map(p => p.map(x => x.toFixed(1))).join(' '))}`, frei: u => stehtFrei(u, hoch ?? []) } : VOLL;
  g.tueren = badTueren(g.raeume, g.tueren, fassade, hoch ?? null, ts => moebel(g.raeume, ts, fassade, { nurKueche: true }).filter(m => m.art === 'kueche').length >= wohnen, stehen);
  g.raeume = g.raeume.map(r => {
    if (r.whg == null || r.art !== 'bad' && r.art !== 'dusche') return r;
    const x = nasszelle(r, g.tueren, fassade, stehen);
    return istBad(x) ? { ...r, apparate: x } : x.some(y => y.art === 'wc') ? { ...r, art: 'dusche', name: 'WC', apparate: x } : { ...r, art: 'reduit', name: 'Reduit' };
  });
}
/** Eine freie Seite, die man von der Strasse aus dem Haus entlang erreicht: die nächste Fassade liegt an der Strasse. */
const nebenStrasse = (e: ZKante, alle: ZKante[]) => { const i = alle.indexOf(e), n = alle.length; return e.art === 'hof' && [alle[(i + 1) % n], alle[(i + n - 1) % n]].some(x => x.art === 'strasse'); };

/** Was schmaler ist als 1.00 m, zählt nicht als Wohnfläche: von Raum, Wohnung und Geschoss abgezogen. Zurück kommt die Summe, m². */
function spaltenAbziehen(gs: ZGeschoss[]): number {
  let weg = 0;
  for (const g of gs) for (const r of g.raeume) {
    if (r.flaechenart !== 'HNF') continue;
    const m = spaltFlaeche(r.umriss);
    if (!m) continue;
    r.m2 -= m; r.spalt = m; g.hnf -= m; weg += m;
    if (r.whg != null) g.wohnungen[r.whg] = { ...g.wohnungen[r.whg], hnf: g.wohnungen[r.whg].hnf - m };
  }
  return weg;
}
const mitKernGeschosse = (gs: ZGeschoss[]) => gs.filter(g => !g.galerie);
const schwer = (r: Punkt[]): Punkt => [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length];
const innerhalb = (r: Punkt[] | undefined, p: Punkt) => !!r && drinnen(r, p);

/**
 * Das zweite Dachgeschoss: je Wohnung darunter, die eine eigene Treppe hat, ein Raum. Haben zwei eine Treppe, teilt eine
 * Wand; wäre ein Stück kleiner als 12 m², gehört alles der grösseren.
 */
/** Ab hier teilt die Studie den Raum unter dem Dach in Zimmer; über dem zweiten Wert gibt es keinen Plan, m² (Annahme). */
const GALERIE_HOECHST = 45, GALERIE_NIE = 60;
interface GAchse { p: Punkt; d: Punkt; n: Punkt; m2: number; halb: number }
function galeriePlanen(unten: Pick<ZGeschoss, 'raeume' | 'wohnungen'>, feld: ZFeld, achsen: GAchse[], zweites: boolean, hoch: Hoch): ZGrundriss {
  const w = unten.wohnungen.map(() => ({ zimmer: 0, hnf: 0 }));
  // Nur Treppen, die oben ganz in das Geschoss münden.
  // Oben ist nur das Loch über den Läufen; der Platz vor der ersten Stufe liegt darunter.
  const treppen = unten.raeume.filter(r => r.art === 'treppe' && r.stiege).map(r => { const loch = stiegeRing(r.stiege!); return { r, s: { s: r.stiege!, oben: true }, loch, x: loch.map(p => p[0]), y: loch.map(p => p[1]), oben: groesstesStueck(gemeinsam([[feld.ring]], [[loch]]))?.[0] ?? [] }; })
    .filter(t => mass(t.oben) > mass(t.loch) * 0.97 && stehtFrei(t.loch, hoch)).sort((a, b) => a.x[0] - b.x[0]);
  const geht = (um: Punkt[], ts: { s: { s: ZStiege; oben: boolean } }[]) => raumGeht(um, [], ts.map(t => t.s));
  // Quer oder längs geteilt, bis jede Treppe ihr Stück hat; die Stücke möglichst gleich gross.
  // Gezählt wird nur ein Dachfenster, dessen Rahmen ganz vor dem Stück liegt; was auf eine Wand träfe, fällt weg.
  // Im ersten Dachgeschoss setzt fensterSetzen dazwischen noch Dachfenster dazu, wo das Glas nicht reicht.
  const glasGenug = (um: Punkt[]) => achsen.filter(a => [-1, 1].map(x => x * (a.halb - 0.08)).every(s => drinnen(um, [a.p[0] - a.n[0] * 0.15 + a.d[0] * s, a.p[1] - a.n[1] * 0.15 + a.d[1] * s]))).reduce((t, a) => t + a.m2, 0) >= mass(um) / (zweites ? 10 : 20);
  type Teil2 = { t: (typeof treppen)[number]; um: Punkt[] };
  const verteilen = (um: Punkt[], ts: typeof treppen): Teil2[] => {
    if (ts.length === 1) return [{ t: ts[0], um }];
    let b: { l: Punkt[]; r: Punkt[]; tl: typeof treppen; tr: typeof treppen } | null = null, m = 12;
    for (const k of [0, 1] as const) {
      const xs = [...ts].sort((x, y) => (k ? x.y : x.x)[0] - (k ? y.y : y.x)[0]);
      for (let i = 1; i < xs.length; i++) {
        const pe = Math.max(...xs.slice(0, i).flatMap(q => (k ? q.y : q.x))), qa = Math.min(...xs.slice(i).flatMap(q => (k ? q.y : q.x)));
        for (let g = pe + 0.2; g < qa - 0.2; g += 0.05) {
          const l = k ? beschneiden(um, -999, -999, 999, g - ZM.trenn / 2) : beschneiden(um, -999, -999, g - ZM.trenn / 2, 999), r = k ? beschneiden(um, -999, g + ZM.trenn / 2, 999, 999) : beschneiden(um, g + ZM.trenn / 2, -999, 999, 999), je = Math.min(mass(l) / i, mass(r) / (xs.length - i)) - 5;
          if (je > m && glasGenug(l) && glasGenug(r) && geht(l, xs.slice(0, i)) && geht(r, xs.slice(i))) { m = je; b = { l, r, tl: xs.slice(0, i), tr: xs.slice(i) }; }
        }
      }
    }
    return b ? [...verteilen(b.l, b.tl), ...verteilen(b.r, b.tr)] : [{ t: ts.find(t => geht(um, [t])) ?? ts[0], um }];
  };
  const teile = treppen.length ? verteilen(feld.ring, treppen) : [];
  const raeume: ZRaum[] = teile.flatMap(({ t, um }) => {
    // Über 45 m² ist es kein Raum mehr: links und rechts je ein Zimmer, dazwischen die Galerie mit der Treppe. Die Wände
    // treffen die Fassade zwischen zwei Fensterachsen.
    const stuecke = teilen(um, t), whg = t.r.whg;
    const rs: ZRaum[] = stuecke.map(x => { const m = mass(x.um) - (x.treppe ? mass(t.oben) : 0); return x.estrich ? { art: 'velo' as const, name: 'Estrich', umriss: x.um, m2: m, flaechenart: 'NNF' as const, whg } : { art: 'zimmer' as const, name: x.treppe ? 'Galerie' : 'Zimmer', umriss: x.um, m2: m, flaechenart: 'HNF' as const, whg }; });
    const wohn = rs.filter(r => r.flaechenart === 'HNF');
    w[whg!] = { zimmer: wohn.length, hnf: wohn.reduce((x, r) => x + r.m2, 0) };
    return [...rs, { art: 'treppe' as const, name: 'Treppe', umriss: t.oben, m2: mass(t.oben), flaechenart: 'VF' as const, whg, stiege: t.r.stiege }];
  });
  // Ohne Treppe aus einer Wohnung ist es ein Estrich: kein Raum zum Wohnen, aber eine Fläche mit Namen statt schwarzer Masse (Q02).
  if (!raeume.length) raeume.push({ art: 'velo', name: 'Estrich', umriss: feld.ring, m2: mass(feld.ring), flaechenart: 'NNF', whg: null });
  type Stueck = { um: Punkt[]; treppe: boolean; estrich?: true };
  function teilen(um: Punkt[], t: (typeof treppen)[number]): Stueck[] {
    const ganz: Stueck[] = [{ um, treppe: true }];
    if (mass(um) <= GALERIE_HOECHST) return ganz;
    // Zuerst Zimmer links und rechts. Geht das nicht auf und wäre der Raum allein zu gross, bleibt, was kein Zimmer gibt, Estrich.
    return suchen(um, t, false) ?? (mass(um) - mass(t.oben) > GALERIE_NIE ? suchen(um, t, true) : null) ?? ganz;
  }
  function suchen(um: Punkt[], t: (typeof treppen)[number], mitEstrich: boolean): Stueck[] | null {
    let b: { st: Stueck[]; wert: number } | null = null;
    for (const k of [0, 1] as const) {
      const xs = um.map(p => p[k]), lo = Math.min(...xs), hi = Math.max(...xs), tx = k ? t.y : t.x, t0 = Math.min(...tx), t1 = Math.max(...tx);
      const auf = (a: number, z: number) => (k ? beschneiden(um, -99, a, 99, z) : beschneiden(um, a, -99, z, 99)), frei = (x: number) => achsen.every(a => Math.abs(a.d[k]) < 0.7 || Math.abs(a.p[k] - x) > 0.78);
      const L = ZM.leicht / 2, orte = (a: number, z: number) => [null, ...Array.from({ length: Math.max(0, Math.floor((z - a) / 0.2)) }, (_, i) => a + i * 0.2).filter(frei)];
      for (const x0 of orte(lo + 2.4, t0 - 0.2)) for (const x1 of orte(t1 + 0.2, hi - 2.4)) {
        if (x0 == null && x1 == null) continue;
        const li = x0 == null ? null : auf(lo - 1, x0 - L), re = x1 == null ? null : auf(x1 + L, hi + 1), mi = auf(x0 == null ? lo - 1 : x0 + L, x1 == null ? hi + 1 : x1 - L);
        const ms = [li, re].filter(Boolean).map(r => mass(r!)), g = mass(mi) - mass(t.oben);
        if (g > GALERIE_HOECHST || g < 9 || !glasGenug(mi)) continue;
        const zimmer = (r: Punkt[]) => { const m = mass(r); return m >= 11 && m <= 37 && glasGenug(r) && raumGeht(r, []); };
        if (mitEstrich) {
          const st: Stueck[] = [li, re].filter((r): r is Punkt[] => !!r).map(r => (zimmer(r) ? { um: r, treppe: false } : { um: r, treppe: false, estrich: true })), wert = g + st.filter(x => !x.estrich).reduce((s, x) => s + mass(x.um), 0);
          if ((!b || wert > b.wert) && geht(mi, [t])) b = { wert, st: [{ um: mi, treppe: true }, ...st] };
          continue;
        }
        if (![li, re].every(r => !r || zimmer(r))) continue;
        const wert = -ms.reduce((s, m) => s + Math.abs(m - 20), 0) - 2 * Math.abs(g - 28); // Die Galerie hat die wenigsten Fenster: sie bleibt klein.
        if ((!b || wert > b.wert) && geht(mi, [t])) b = { wert, st: [{ um: mi, treppe: true }, ...[li, re].filter((r): r is Punkt[] => !!r).map(r => ({ um: r, treppe: false }))] };
      }
    }
    return b?.st ?? null;
  }
  return { raeume, tueren: tuerenRichten(raeume, [], hoch), hnf: w.reduce((s, x) => s + x.hnf, 0), wohnungen: w };
}

/** Das zweite Dachgeschoss planen; danach steht darunter keine Treppe mehr, die oben nicht ankommt. */
export function galerieSetzen(unten: Pick<ZGeschoss, 'raeume' | 'tueren' | 'wohnungen' | 'hnf'>, feld: ZFeld, achsen: GAchse[], zweites: boolean, hoch: Hoch, hochUnten: Hoch | null): ZGrundriss {
  const planen = () => galeriePlanen(unten, feld, achsen, zweites, hoch), leeren = (ts: ZRaum[]) => ts.map(t => { const m = treppeEntfernen(unten, t, hochUnten); if (m != null) { unten.hnf += m; unten.wohnungen[t.whg!].hnf += m; } return m != null; }).some(Boolean);
  let o = planen();
  // Ein Raum von 100 m² unter dem Dach, den keine Teilung kleiner macht, ist keiner: dann bleibt das Geschoss Estrich, und die Treppe
  // dorthin gehört wieder dem Raum, in dem sie stand (Q09).
  if (o.raeume.some(r => r.name === 'Galerie' && r.m2 > GALERIE_NIE) && leeren(unten.raeume.filter(r => r.art === 'treppe'))) o = planen();
  // Teilt sich das Geschoss darüber nicht, kommt nur eine Treppe oben an: jede andere kommt unten weg.
  leeren(unten.raeume.filter(t => t.art === 'treppe' && !o.raeume.some(x => x.art === 'treppe' && x.whg === t.whg)));
  return o;
}

/** Schaut eine Fassade (Kante gegen den Uhrzeigersinn, im Achssystem) zwischen Nordost und Nordwest? */
export const nachNord = (a: Punkt, b: Punkt, richtung: number): boolean => Math.sin(Math.atan2(-(b[0] - a[0]), b[1] - a[1]) + richtung) > Math.SQRT1_2 - 1e-6;

/** Halbe Breite, die vor einer Fensterachse frei sein muss: das breiteste Fenster, das auf ihr stehen kann (Laden, 2.0 m). */
const SICHT_HALB = 1.0;
/** Fensterformate, Meter: zur Strasse und in Zimmern, raumhoch vor dem Wohnen am Hof, im Bad, in der Lukarne, in der Dachfläche, dort über einem Estrich (Annahmen). */
export const FENSTER = { breite: 1.5, hoehe: 1.7, raumhoch: 1.8, bad: [0.8, 1.0], lukarne: [1.3, 1.55], dach: [1.34, 1.6], estrich: [0.78, 0.98], giebel: [1.3, 1.45] } as const;
/** Eine Fensterachse eines Geschosses: `p` am lichten Umriss, `q` auf der Fassade, `n` nach aussen. */
interface ZLicht { p: Punkt; q: Punkt; n: Punkt; d: Punkt; m2: number; halb: number; nord: boolean; art: KantenArt; form: 'wand' | 'lukarne' | 'dach' | 'giebel'; /** Davor steht ein fremdes Haus: kein Fenster (zeile-sicht.ts). */ dunkel?: true }

/**
 * Dieselbe Regel wie bei den übrigen Häusern (glas-gelaende.ts): liegt das Gelände irgendwo vor dem Fenster über dem Boden des Geschosses,
 * beginnt das Glas 0.15 m darüber; bleiben keine 0.60 m, gibt es kein Fenster. Gemessen über die ganze Breite: bis zum 25. Dezember 2026
 * galt die Mitte, und an einem Ende lag das Glas bis 0.50 m im Hang (39 von 235 Grundrissen). Zurück kommen Unter- und Oberkante.
 */
export const GLAS_ERDE = { ueber: 0.15, mindestens: 0.6, eben: 0.05 } as const;
export function glasUeberErde(boden: ((p: Punkt) => number) | null, l: Pick<ZLicht, 'q' | 'd'>, b: number, von: number, oben: number, h: number): [number, number] | null {
  const erde = boden ? Math.max(...[-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1].map(t => boden([l.q[0] + (l.d[0] * t * b) / 2, l.q[1] + (l.d[1] * t * b) / 2]))) : -Infinity, unten = oben - h;
  if (erde <= von + GLAS_ERDE.eben || unten >= erde + GLAS_ERDE.ueber - 1e-9) return [unten, oben];
  return oben - erde - GLAS_ERDE.ueber < GLAS_ERDE.mindestens - 1e-9 ? null : [erde + GLAS_ERDE.ueber, oben];
}
/** Die Achsen eines Geschosses: überall dieselben Mitten wie im Erdgeschoss, wo eine Fassade darüber steht (form-q.ts). */
function lichterVon(g: Geschoss, innen: Punkt[], kanten: ZKante[], rand: ZKante[], eg: Punkt[], wand: number, richtung: number, uv: (p: Punkt) => Punkt): ZLicht[] {
  const luk = (g.lukarnen ?? []).map(l => { const a = uv(l.a), b = uv(l.b); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as Punkt; });
  const h = Math.min(FENSTER.hoehe, g.bis - g.von - 1.05), out: ZLicht[] = [];
  if (!g.unterDach) {
    fassaden(kanten.map(k => k.a), eg).forEach((f, i) => {
      if (kanten[i].art === 'brandmauer') return;
      const d: Punkt = [(f.b[0] - f.a[0]) / f.l, (f.b[1] - f.a[1]) / f.l], n: Punkt = [d[1], -d[0]];
      for (const t of f.achsen) {
        const q: Punkt = [f.a[0] + d[0] * t, f.a[1] + d[1] * t], p: Punkt = [q[0] - n[0] * wand, q[1] - n[1] * wand];
        // Neben einer einspringenden Ecke liegt die Achse schon in der Wand daneben.
        if (!drinnen(innen, [p[0] - n[0] * 0.1, p[1] - n[1] * 0.1])) continue;
        out.push({ p, q, n, d, m2: FENSTER.breite * h, halb: FENSTER.breite / 2 + 0.08, nord: nachNord(f.a, f.b, richtung), art: kanten[i].art, form: 'wand' });
      }
    });
    return out;
  }
  // Unter dem Dach: der lichte Umriss selbst; hinter einer Traufe Lukarne oder Dachflächenfenster, am freien Giebel ein Fenster.
  // Im zweiten Dachgeschoss liegt nur Glas in der Dachfläche, enger gesetzt: über ihm steht nichts mehr.
  const oben = !luk.length && g.name.startsWith('2');
  fassaden(innen, eg).forEach(f => {
    if (f.l < 1.6) return;
    if (oben) { const n = Math.floor((f.l - 0.2) / 1.6); f.achsen = Array.from({ length: n }, (_, i) => (f.l * (i + 0.5)) / n); }
    const d: Punkt = [(f.b[0] - f.a[0]) / f.l, (f.b[1] - f.a[1]) / f.l], n: Punkt = [d[1], -d[0]], m: Punkt = [(f.a[0] + f.b[0]) / 2, (f.a[1] + f.b[1]) / 2];
    // Die Fassade darunter in derselben Richtung, die nächste Kante: nach der verlängerten Geraden gemessen stand an Q13 ein Giebelfenster 0.35 m in der Wand.
    const r = rand.filter(k => { const l = Math.hypot(k.b[0] - k.a[0], k.b[1] - k.a[1]); return ((k.b[0] - k.a[0]) * d[0] + (k.b[1] - k.a[1]) * d[1]) / l > 0.985; }).map(k => ({ k, ab: abstandGerade(m, k), nah: abstandPunktStrecke(m, k.a, k.b) })).sort((x, y) => x.nah - y.nah)[0];
    if (!r || r.k.art === 'brandmauer') return;
    const giebel = r.ab < wand + 0.1;
    for (const t of f.achsen) {
      const p: Punkt = [f.a[0] + d[0] * t, f.a[1] + d[1] * t], q: Punkt = [p[0] + n[0] * r.ab, p[1] + n[1] * r.ab];
      const l = luk.find(x => Math.hypot(x[0] - q[0], x[1] - q[1]) < 0.4), form = giebel ? 'giebel' as const : l ? 'lukarne' as const : 'dach' as const, mass2 = FENSTER[form];
      out.push({ p, q: l ?? q, n, d, m2: mass2[0] * mass2[1] - (form === 'lukarne' ? 0.18 : 0), halb: Math.max(form === 'lukarne' ? 0.76 : 0, mass2[0] / 2 + 0.06), nord: nachNord(f.a, f.b, richtung), art: r.k.art, form });
    }
  });
  return out;
}
const abstandGerade = (p: Punkt, k: { a: Punkt; b: Punkt }) => Math.abs((k.b[0] - k.a[0]) * (p[1] - k.a[1]) - (k.b[1] - k.a[1]) * (p[0] - k.a[0])) / (Math.hypot(k.b[0] - k.a[0], k.b[1] - k.a[1]) || 1);

/** Ein Fenster auf jeder Achse, in dem Raum, der dahinter liegt; dazu Haustür und Fenster des Treppenhauses. */
function fensterSetzen(g: ZGeschoss, nr: number, lichter: ZLicht[], kerne: ZKern[], wand: number, dach: ZDach | null, letztes: boolean, boden: ((p: Punkt) => number) | null, fremd: Punkt[][], /** Die Lukarnen, in die man hineingehen kann. */ lukarnen: { a: Punkt; b: Punkt }[]): void {
  const von = g.geschoss.von, hoehe = g.geschoss.bis - von;
  const raum = (p: Punkt) => g.raeume.find(r => r.art !== 'entree' && r.art !== 'treppe' && drinnen(r.umriss, p));
  // Neben den Wangen einer Lukarne auf derselben Traufseite, nie unter ihr.
  const nebenLukarne = (l: ZLicht, p: Punkt, b: number) => lukarnen.every(x => { const m = mitteVon(x), u = [m[0] - p[0], m[1] - p[1]]; return Math.abs(u[0] * l.d[0] + u[1] * l.d[1]) >= (LUKARNE.aussen + b) / 2 + 0.2 || Math.abs(u[0] * l.n[0] + u[1] * l.n[1]) > 3; });
  // Ohne Wohnraum ist das Geschoss Estrich: ein kleines Fenster in der Dachfläche genügt ihm, Lukarnen trägt es keine.
  const nurEstrich = !!g.geschoss.unterDach && !g.raeume.some(r => r.flaechenart === 'HNF'), estrichHell = new Set<ZRaum>();
  for (const l0 of lichter) {
    if (l0.dunkel) continue;
    const l: ZLicht = l0.form === 'lukarne' && !lukarnen.some(x => Math.hypot(mitteVon(x)[0] - l0.q[0], mitteVon(x)[1] - l0.q[1]) < 0.3) ? { ...l0, form: 'dach' } : l0;
    const setze = (b: number, z0: number, z1: number, x: Partial<ZFenster> = {}, q = l.q) => g.fenster.push({ a: [q[0] - l.d[0] * b / 2, q[1] - l.d[1] * b / 2], b: [q[0] + l.d[0] * b / 2, q[1] + l.d[1] * b / 2], z0, z1, m2: b * (z1 - z0), geschoss: nr, whg: r?.whg ?? null, ...x });
    // In der Lukarne zählt der Raum, der bis in sie hineinreicht: eine Wand dahinter nimmt ihr das Fenster nicht.
    const inLukarne = l.form === 'lukarne' ? raum([l.q[0] - l.n[0] * (wand + 0.15), l.q[1] - l.n[1] * (wand + 0.15)]) : undefined;
    const r = inLukarne ?? raum([l.p[0] - l.n[0] * 0.15, l.p[1] - l.n[1] * 0.15]);
    if (!r || !['wohnen', 'zimmer', 'bad', 'dusche', 'velo', 'diele', 'laden'].includes(r.art) && l.form !== 'lukarne') continue;
    // Der ganze Rahmen liegt vor diesem Raum: sonst stiesse eine Wand ans Glas.
    const frei = (b: number) => [-1, 1].every(s => drinnen(r.umriss, [l.p[0] - l.n[0] * 0.15 + (l.d[0] * s * b) / 2, l.p[1] - l.n[1] * 0.15 + (l.d[1] * s * b) / 2]));
    if (l.form === 'dach') {
      // Das Fenster reicht in der Schräge einen halben Meter in den Raum: in einem Zipfel läge es über der Wand daneben.
      const dachFrei = (b: number) => frei(b) && [-1, 1].every(s => drinnen(r.umriss, [l.p[0] - l.n[0] * 0.45 + (l.d[0] * s * b) / 2, l.p[1] - l.n[1] * 0.45 + (l.d[1] * s * b) / 2]));
      if (r.name === 'Estrich') {
        const [b, h] = FENSTER.estrich;
        if (!dachFrei(b) || estrichHell.has(r) || nurEstrich && estrichHell.size) continue;
        estrichHell.add(r); setze(b, von + 1.05, von + 1.05 + h * Math.SQRT1_2, { dach: true, m2: b * h }, l.p);
        continue;
      }
      const F = FENSTER.dach;
      let b: number = r.flaechenart === 'HNF' ? F[0] : 0.78;
      if (g.galerie && g.kurz.startsWith('2')) {
        // Im zweiten Dachgeschoss höchstens ein Achtel der Bodenfläche (Art. 24d Abs. 3 BZO), mindestens ein Zehntel (§ 302 PBG).
        // Nur Stellen, vor denen der ganze Rahmen in diesem Raum liegt.
        const hier = lichter.filter(x => x.form === 'dach' && [-0.68, 0, 0.68].every(s => raum([x.p[0] - x.n[0] * 0.15 + x.d[0] * s, x.p[1] - x.n[1] * 0.15 + x.d[1] * s]) === r)), zahl = Math.min(hier.length, Math.max(1, Math.ceil(r.m2 / 8 / (F[0] * F[1]) - 0.15))), i = hier.indexOf(l);
        if (i < 0 || Math.floor(((i + 1) * zahl) / hier.length + 1e-9) === Math.floor((i * zahl) / hier.length + 1e-9)) continue;
        b = Math.min(F[0], r.m2 / 8.1 / zahl / F[1]);
      }
      if (!dachFrei(b) || !nebenLukarne(l, l.p, b)) continue;
      const z0 = von + 1.05;
      setze(b, z0, z0 + F[1] * Math.SQRT1_2, { dach: true, m2: b * F[1] }, l.p);
      continue;
    }
    if (l.form === 'giebel' && g.kurz === '2. DG') continue;
    if (l.form !== 'wand') {
      const [b0, h] = FENSTER[l.form], b = inLukarne ? b0 : [b0, 0.8].find(frei), z0 = von + 0.75;
      // Am Giebel nur, wo das Dach über beiden Ecken des Fensters liegt.
      if (!b || l.form === 'giebel' && dach && ![-1, 1].every(s => dachHoeheAn(dach, [l.q[0] - l.n[0] * 0.05 + (l.d[0] * s * b) / 2, l.q[1] - l.n[1] * 0.05 + (l.d[1] * s * b) / 2]) >= z0 + h + 0.25)) continue;
      setze(b, z0, z0 + h, l.form === 'lukarne' ? { lukarne: true } : {});
      continue;
    }
    const oben = von + Math.min(hoehe - 0.35, 2.5);
    const glas = (b: number, z0: number, z1: number, x: Partial<ZFenster> = {}) => { const g2 = frei(b) && glasUeberErde(boden, l, b, von, z1, z1 - z0); if (g2) setze(b, g2[0], g2[1], g2[0] > z0 + 0.01 ? {} : x); };
    if (r.art === 'laden') { glas(frei(2.0) ? 2.0 : FENSTER.breite, von + 0.4, von + Math.min(hoehe - 0.4, 2.9)); continue; }
    if (r.flaechenart !== 'HNF') { glas(FENSTER.bad[0], oben - FENSTER.bad[1], oben); continue; }
    // Fehlen einem grossen Zimmer ein paar Zentimeter Glas, wird sein Fenster breiter, höchstens so breit wie die übrigen am Wohnen.
    const h1 = Math.min(FENSTER.hoehe, hoehe - 1.05), knapp = r.m2 / 10 > FENSTER.breite * h1 && r.m2 / 10 > FENSTER.breite * h1 * lichter.filter(x => !x.dunkel && raum([x.p[0] - x.n[0] * 0.15, x.p[1] - x.n[1] * 0.15]) === r).length;
    const hof = r.art === 'wohnen' && l.art === 'hof', b = (hof || knapp) && frei(FENSTER.raumhoch) ? FENSTER.raumhoch : FENSTER.breite;
    glas(b, hof ? von + 0.05 : oben - Math.min(FENSTER.hoehe, hoehe - 1.05), oben, hof && nr > 0 ? { raumhoch: true } : {});
  }
  if (g.geschoss.unterDach) {
    // Jede Lukarne hat ihr Fenster, auch wo die Wand dahinter keine Achse mehr frei lässt.
    for (const l of lukarnen) {
      const [b, h] = FENSTER.lukarne, w = Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]), d: Punkt = [(l.b[0] - l.a[0]) / w, (l.b[1] - l.a[1]) / w], q: Punkt = [(l.a[0] + l.b[0]) / 2, (l.a[1] + l.b[1]) / 2], r = raum([q[0] - d[1] * (wand + 0.15), q[1] + d[0] * (wand + 0.15)]);
      if (!r || g.fenster.some(f => f.lukarne && Math.hypot(mitteVon(f)[0] - q[0], mitteVon(f)[1] - q[1]) < 0.3)) continue;
      g.fenster.push({ a: [q[0] - d[0] * b / 2, q[1] - d[1] * b / 2], b: [q[0] + d[0] * b / 2, q[1] + d[1] * b / 2], z0: von + 0.75, z1: von + 0.75 + h, m2: b * h, geschoss: nr, whg: r.whg, lukarne: true });
    }
    // Reicht das Glas auf den Achsen nicht, kommt in der Dachfläche ein Fenster dazwischen dazu.
    if (g.kurz === '1. DG') for (const r of g.raeume.filter(x => x.flaechenart === 'HNF' && x.whg != null)) {
      const eigene = lichter.filter(l => l.form === 'dach' || l.form === 'lukarne').filter(l => [0, -1, 1].some(t => raum([l.p[0] + l.d[0] * t - l.n[0] * 0.15, l.p[1] + l.d[1] * t - l.n[1] * 0.15]) === r));
      let glas = g.fenster.filter(f => f.whg === r.whg && amRaum(f, r)).reduce((s, f) => s + f.m2, 0);
      const [b, h] = FENSTER.dach;
      for (const l of eigene) for (const t of [0, -0.5, 0.5, -1, 1, -1.5, 1.5, -2, 2]) {
        if (glas >= r.m2 / 10) break;
        const p: Punkt = [l.p[0] + l.d[0] * t, l.p[1] + l.d[1] * t], breit = [0, 0.9, 0.6].map(x => x || b).find(x => nebenLukarne(l, p, x) && [-x / 2 - 0.05, x / 2 + 0.05].every(q => raum([p[0] + l.d[0] * q - l.n[0] * 0.15, p[1] + l.d[1] * q - l.n[1] * 0.15]) === r && raum([p[0] + l.d[0] * q - l.n[0] * 0.45, p[1] + l.d[1] * q - l.n[1] * 0.45]) === r && !raum([p[0] + l.d[0] * q + l.n[0] * 0.15, p[1] + l.d[1] * q + l.n[1] * 0.15])));
        if (!breit || g.fenster.some(f => Math.hypot(mitteVon(f)[0] - p[0], mitteVon(f)[1] - p[1]) < 1.2)) continue;
        const z0 = von + 1.05;
        g.fenster.push({ a: [p[0] - l.d[0] * breit / 2, p[1] - l.d[1] * breit / 2], b: [p[0] + l.d[0] * breit / 2, p[1] + l.d[1] * breit / 2], z0, z1: z0 + h * Math.SQRT1_2, m2: breit * h, geschoss: nr, whg: r.whg, dach: true });
        glas += breit * h;
      }
    }
    return;
  }
  // Treppenhaus: die Achse des Laufs trifft die Fassade; das Fenster liegt am Zwischenpodest, ein halbes Geschoss höher.
  for (const k of kerne) {
    const z = von + hoehe / 2, q = aussenAuf(g.aussen, k.mitte, [-k.n[0], -k.n[1]]);
    if (!q || letztes) continue;
    // Neben einer Hausecke rückt es, bis es ganz in seiner Fassade liegt, oder wird schmaler (Z066: halb um die Ecke).
    const ort = [0.6, 0.45, 0.3].flatMap(h => { const u = Math.max(q.a + h + 0.1, Math.min(q.b - h - 0.1, 0)); return q.b - q.a >= 2 * h + 0.2 && Math.abs(u) <= TH.breite / 2 - h ? [{ h, u }] : []; })[0];
    if (!ort) continue;
    const P = (x: number): Punkt => [q.p[0] + q.d[0] * (ort.u + x), q.p[1] + q.d[1] * (ort.u + x)];
    if (sichtVor({ a: P(-ort.h), b: P(ort.h) }, fremd) < SICHT) continue;
    g.fenster.push({ a: P(-ort.h), b: P(ort.h), z0: z + 0.55, z1: Math.min(z + 1.55, von + hoehe - 0.12), m2: 2 * ort.h, geschoss: nr, whg: null });
  }
  // Haustür: in der Mitte der Fassade des Eingangs.
  for (const r of g.raeume.filter(x => x.art === 'zugang')) {
    const e = r.umriss.map((a, i) => ({ a, b: r.umriss[(i + 1) % r.umriss.length] })).map(x => ({ ...x, l: Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1]) })).filter(x => x.l > 1.1 && g.kanten.some(k => k.art !== 'brandmauer' && abstandPunktStrecke(x.a, k.a, k.b) < wand + 0.03 && abstandPunktStrecke(x.b, k.a, k.b) < wand + 0.03)).sort((x, y) => y.l - x.l)[0];
    if (!e) continue;
    const d: Punkt = [(e.b[0] - e.a[0]) / e.l, (e.b[1] - e.a[1]) / e.l], q: Punkt = [(e.a[0] + e.b[0]) / 2 + d[1] * wand, (e.a[1] + e.b[1]) / 2 - d[0] * wand];
    g.fenster.push({ a: [q[0] - d[0] * 0.6, q[1] - d[1] * 0.6], b: [q[0] + d[0] * 0.6, q[1] + d[1] * 0.6], z0: von, z1: von + 2.4, m2: 0, geschoss: nr, whg: null, tuer: true });
  }
}
/** Wo ein Strahl aus dem Haus die Fassade trifft, mit deren Richtung; `a`, `b`: ihre Enden, von der Stelle aus gemessen. */
function aussenAuf(r: Punkt[], p: Punkt, n: Punkt): { p: Punkt; d: Punkt; a: number; b: number } | null {
  let best: { t: number; d: Punkt; a: number; b: number } | null = null;
  r.forEach((a, i) => { const b = r[(i + 1) % r.length], x = b[0] - a[0], y = b[1] - a[1], det = n[0] * -y + x * n[1]; if (Math.abs(det) < 1e-9) return; const rx = a[0] - p[0], ry = a[1] - p[1], t = (rx * -y + x * ry) / det, u = (n[0] * ry - n[1] * rx) / det, l = Math.hypot(x, y); if (t > 0 && u >= 0 && u <= 1 && (!best || t < best.t)) best = { t, d: [x / l, y / l], a: -u * l, b: (1 - u) * l }; });
  const b = best as { t: number; d: Punkt; a: number; b: number } | null;
  return b && { p: [p[0] + n[0] * b.t, p[1] + n[1] * b.t], d: b.d, a: b.a, b: b.b };
}

/**
 * Der Weg durch das Haus: von der Strasse durch Haustür und Treppenhaus in jeden Raum jeder Wohnung, nur durch gezeichnete
 * Türen und Treppen. Zurück kommen die Räume, die man so nicht erreicht.
 */
export function wegPruefen(gs: ZGeschoss[], kerne: ZKern[]): string[] {
  const id = (g: number, r: number) => g * 1000 + r, gang = new Set<number>(), offen: number[] = [];
  const nachbarn = gs.map(g => {
    const rs = g.raeume, je = rs.map(() => new Set<number>());
    for (const t of g.tueren) { const an = rs.map((r, i) => (r.art !== 'entree' && r.art !== 'treppe' && anTuer(t, r) ? i : -1)).filter(i => i >= 0); for (const x of an) for (const y of an) if (x !== y) je[x].add(y); }
    // Offen im Raum liegende Treppen und Eingangsbereiche gehören zu ihm.
    rs.forEach((r, i) => { if (r.art !== 'entree' && r.art !== 'treppe') return; const m = schwer(r.umriss); rs.forEach((x, j) => { if (j !== i && x.whg === r.whg && (drinnen(x.umriss, m) || r.art === 'treppe' && g.tueren.some(t => anTuer(t, x) && anTuer(t, r)))) { je[i].add(j); je[j].add(i); } }); });
    return je;
  });
  const dazu = (x: number) => { if (!gang.has(x)) { gang.add(x); offen.push(x); } };
  gs[0]?.raeume.forEach((r, i) => { if (gs[0].fenster.some(f => f.tuer && amRaum({ ...f }, r))) dazu(id(0, i)); });
  while (offen.length) {
    const x = offen.pop()!, g = Math.floor(x / 1000), i = x % 1000, r = gs[g].raeume[i];
    for (const j of nachbarn[g][i]) dazu(id(g, j));
    for (const h of [g - 1, g + 1]) {
      if (!gs[h]) continue;
      if (r.art === 'treppenhaus') { const k = kerne.find(q => drinnen(r.umriss, q.mitte)); gs[h].raeume.forEach((y, j) => { if (k && y.art === 'treppenhaus' && drinnen(y.umriss, k.mitte)) dazu(id(h, j)); }); }
      if (r.art === 'treppe') { const m = schwer(r.umriss); gs[h].raeume.forEach((y, j) => { if (y.art === 'treppe' && drinnen(y.umriss, m)) dazu(id(h, j)); }); }
    }
  }
  return gs.flatMap((g, h) => g.raeume.flatMap((r, i) => (r.art === 'hohl' || r.art === 'schacht' || g.galerie && r.name === 'Estrich' || gang.has(id(h, i)) ? [] : [`${g.kurz} ${r.name}`])));
}

/**
 * Jede Treppe in einer Wohnung kommt im Geschoss darüber an derselben Stelle in derselben Wohnung an, und unter jeder Öffnung liegt eine
 * (Z012 und Z038, 25. Dezember 2026: eine von zweien endete unter der Decke). Zurück kommen die, bei denen es nicht so ist.
 */
export function treppenPruefen(gs: ZGeschoss[]): string[] {
  const loch = (r: ZRaum) => (r.stiege ? stiegeRing(r.stiege) : r.umriss), gleich = (a: ZRaum, b: ZRaum) => a.whg === b.whg && flaecheMass(gemeinsam([[loch(a)]], [[loch(b)]])) > 0.97 * Math.max(mass(loch(a)), mass(loch(b))), von = (g: ZGeschoss | undefined) => (g?.raeume ?? []).filter(r => r.art === 'treppe');
  return gs.flatMap((g, i) => (g.galerie
    ? von(g).flatMap(t => (von(gs[i - 1]).some(u => gleich(t, u)) ? drinnenRaum(g, t) ? [] : [`${g.kurz}: Treppe endet ausserhalb der Wohnung`] : [`${g.kurz}: Öffnung ohne Treppe darunter`]))
    : von(g).flatMap(t => (von(gs[i + 1]).some(o => gleich(t, o)) ? [] : [`${g.kurz}, Wohnung ${t.whg! + 1}: Treppe ohne Ankunft`]))));
}
/** Hinter der letzten Stufe steht man in einem Raum derselben Wohnung. */
const drinnenRaum = (g: ZGeschoss, t: ZRaum) => !!t.stiege && stiegeZiel(t.stiege, true).orte.some(p => g.raeume.some(r => r.whg === t.whg && r.art !== 'treppe' && r.name !== 'Estrich' && drinnen(r.umriss, p)));
const SCHMAL = new Map<string, boolean>();
/** Hat in diesem Zimmer nirgends ein Kreis von 2.00 m Platz (ein Zentimeter Luft)? */
function zuSchmal(r: Punkt[]): boolean {
  const key = r.map(p => `${Math.round(p[0] * 200)},${Math.round(p[1] * 200)}`).join(' ');
  let x = SCHMAL.get(key);
  if (x === undefined) { if (SCHMAL.size > 20000) SCHMAL.clear(); x = !nachInnen([[r]], 0.99).length; SCHMAL.set(key, x); }
  return x;
}
/** Liegt eine Haustür näher als 1.50 m an einer spitzen Ecke des Hauses? Dort steht man zwischen zwei Mauern (Q24, 25. Dezember 2026). */
function tuerImZwickel(g: ZGeschoss, f: ZFenster): boolean {
  const r = g.aussen, m = mitteVon(f);
  return r.some((q, i) => { const a = r[(i + r.length - 1) % r.length], b = r[(i + 1) % r.length], u = Math.atan2(a[1] - q[1], a[0] - q[0]), v = Math.atan2(b[1] - q[1], b[0] - q[0]), w = Math.abs(Math.atan2(Math.sin(u - v), Math.cos(u - v))); return w < 1.05 && Math.hypot(m[0] - q[0], m[1] - q[1]) < 1.5 + 0.6; });
}
/** Womit die Prüfung den Plan an der Wirklichkeit misst: fremde Häuser, das Dach, und wo man in einem Geschoss stehen kann. */
interface Wirklich { fremd: Punkt[][]; steht: (g: Geschoss) => Hoch | undefined; dach: Omit<ZDach, 'fuss' | 'lukarnen'> | null }
function pruefen(gs: ZGeschoss[], kerne: ZKern[], anzahl: number, hnf: number, soll: number, richtung: number, wirklich: Wirklich, oberste?: ZKante[], /** Ein Geschoss für sich, während der Suche. */ nurGeschoss = false): Befund[] {
  const b: Befund[] = [];
  const annahme = (text: string): Quelle => ({ art: 'Annahme', text });
  const mitKern = gs.filter(g => !g.galerie);
  const tr = mitKern.slice(0, -1).map(g => ({ kurz: g.kurz, ...treppe(g.geschoss.bis - g.geschoss.von) }));
  const steil = tr.reduce((x, y) => (y.steigung > x.steigung ? y : x)), flach = Math.min(...tr.map(t => t.auftritt));
  b.push({ regel: 'Steigung und Auftritt', hart: true, ok: steil.steigung <= 0.175 + 1e-9 && flach >= 0.28 - 1e-9, ist: `${[...new Set(tr.map(t => `${de(t.steigung * 100, 1)} / ${de(t.auftritt * 100, 1)} cm, ${t.steigungen} Steigungen`))].join('; ')}`, soll: '≤ 17.5 / ≥ 28 cm', quelle: Q.stufe });
  b.push({ regel: 'Treppe 1.20 m breit', hart: true, ok: true, ist: `zwei Läufe zu ${de(ZM.lauf, 2)} m`, soll: '≥ 1.20 m', quelle: Q.treppe });
  const rot: string[] = [];
  for (const g of gs) for (const f of g.fenster) {
    const kanten = g.geschoss.unterDach ? oberste ?? gs.filter(x => x.geschoss.art === 'voll').at(-1)!.kanten : g.kanten, m: Punkt = [(f.a[0] + f.b[0]) / 2, (f.a[1] + f.b[1]) / 2];
    const nah = kanten.map(k => ({ k, d: abstandPunktStrecke(m, k.a, k.b) })).sort((x, y) => x.d - y.d)[0];
    if (nah.k.art === 'brandmauer' && nah.d < 0.3) rot.push(g.kurz);
  }
  b.push({ regel: 'Keine Fenster in der Brandmauer', hart: true, ok: !rot.length, ist: rot.length ? `Fenster an der Grenze: ${[...new Set(rot)].join(', ')}` : 'alle Fenster zur Strasse, zum Hof oder zur freien Seite', soll: 'Grenzfassade ohne Öffnungen', quelle: { art: 'Gesetz', text: '§ 289 Abs. 1 und § 290 Abs. 1 PBG ZH' } });
  const nah = gs.flatMap(g => g.fenster.filter(f => !f.dach).map(f => ({ g, f, s: sichtVor(f, wirklich.fremd) })).filter(x => x.s < (x.f.tuer ? SICHT_TUER : SICHT) - 0.005));
  b.push({ regel: 'Freie Sicht vor den Fenstern', hart: true, ok: !nah.length, ist: nah.length ? nah.slice(0, 3).map(x => `${x.g.kurz}: ${de(x.s, 2)} m bis zum Haus gegenüber${x.f.tuer ? ' (Haustür)' : ''}`).join('; ') : wirklich.fremd.length ? 'vor jedem Fenster bis zum nächsten fremden Haus' : 'kein fremdes Haus in der Nähe', soll: `≥ ${de(SICHT, 1)} m im Lot zur Fassade`, quelle: annahme(SICHT_QUELLE) });
  const niedrig: string[] = [];
  for (const g of gs) {
    const hoch = g.geschoss.unterDach ? wirklich.steht(g.geschoss) : undefined;
    if (!hoch) continue;
    if (g.tueren.some(t => !tuerFrei(t, hoch))) niedrig.push(`${g.kurz} Tür`);
    if (g.galerie && g.raeume.some(r => r.art === 'treppe' && !stehtFrei(r.umriss, hoch))) niedrig.push(`${g.kurz} Treppe`);
  }
  // Der Lauf ins erste Dachgeschoss wendet an der Traufe: auch auf seinem Zwischenpodest steht man aufrecht.
  const letztes = mitKern.at(-1)!, davor = mitKern.at(-2);
  if (!nurGeschoss && wirklich.dach && letztes.geschoss.unterDach && davor) for (const k of kerne) { const h = podestHoehe(wirklich.dach, k, TH.breite, k.lauf - treppe(letztes.geschoss.von - davor.geschoss.von).lauf, (davor.geschoss.von + letztes.geschoss.von) / 2); if (h < STEHHOEHE - 0.005) niedrig.push(`Zwischenpodest zum ${letztes.kurz} ${de(h, 2)} m`); }
  b.push({ regel: 'Stehhöhe über Tür und Treppe', hart: true, ok: !niedrig.length, ist: niedrig.length ? [...new Set(niedrig)].slice(0, 3).join('; ') : 'unter der Schräge über jeder Tür in ganzer Breite und über jeder Stufe', soll: `≥ ${de(STEHHOEHE, 2)} m`, quelle: annahme('Annahme: übliches lichtes Türmass, wie bei den übrigen Häusern der Studie') });
  const dunkel: string[] = [], klein: string[] = [], zuviel: string[] = [];
  gs.forEach(g => g.raeume.filter(r => r.flaechenart === 'HNF').forEach(r => {
    const glas = g.fenster.filter(f => f.whg === r.whg && amRaum(f, r)).reduce((s, f) => s + f.m2, 0);
    const boden = r.m2 + (r.spalt ?? 0); // Licht braucht der ganze Boden, auch der schmale.
    if (glas < boden / 10 - 0.05) dunkel.push(`${g.kurz} ${r.name} ${de(glas, 1)} von ${de(boden / 10, 1)} m²`);
    // Höchstens ein Achtel je Raum: gezählt wird, was in ihm liegt, nicht das Fenster hinter der Wand daneben (`amRaum` nimmt beide).
    const eigen = g.fenster.filter(f => { const l = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]) || 1, m = mitteVon(f); return drinnen(r.umriss, [m[0] - ((f.b[1] - f.a[1]) / l) * 0.15, m[1] + ((f.b[0] - f.a[0]) / l) * 0.15]); }).reduce((s, f) => s + f.m2, 0);
    if (g.kurz.startsWith('2. DG') && eigen > r.m2 / 8 + 0.05) zuviel.push(g.kurz);
    if (r.m2 < 10 - 0.05) klein.push(`${g.kurz} ${de(r.m2, 1)} m²`);
  }));
  // § 301 PBG: gezählt wird ein Raum nach Norden, wenn ihm ohne die Fenster zwischen Nordost und Nordwest das Zehntel fehlt.
  const nord: string[] = [];
  for (const g of gs.filter(x => !x.galerie)) g.wohnungen.forEach((_, i) => {
    const rs = g.raeume.filter(r => r.whg === i && r.flaechenart === 'HNF');
    const n = rs.filter(r => g.fenster.filter(f => f.whg === i && amRaum(f, r) && !nachNord(f.a, f.b, richtung)).reduce((s, f) => s + f.m2, 0) < r.m2 / 10 - 0.05).length;
    if (rs.length > 1 && n > rs.length / 2) nord.push(`${g.kurz}, Wohnung ${i + 1}: ${n} von ${rs.length}`);
  });
  b.push({ regel: 'Wohnräume nicht mehrheitlich nach Norden', hart: true, ok: !nord.length, ist: nord.length ? nord.slice(0, 4).join('; ') : 'in jeder Wohnung höchstens die Hälfte der Räume', soll: 'höchstens die Hälfte zwischen Nordost und Nordwest', quelle: Q.nord });
  // Ein freistehendes Haus an Q03 bekam zwei Reihen Zimmer übereinander gezeichnet (24. Dezember 2026): dann keine Zeichnung.
  const doppelt = gs.flatMap(g => {
    const rs = g.raeume.filter(r => r.art !== 'entree' && r.art !== 'treppe');
    return rs.flatMap((r, i) => rs.slice(i + 1).filter(x => flaecheMass(gemeinsam([[r.umriss]], [[x.umriss]])) > 0.05).map(x => `${g.kurz} ${r.name} und ${x.name}`));
  });
  b.push({ regel: 'Räume überlappen nicht', hart: true, ok: !doppelt.length, ist: doppelt.length ? doppelt.slice(0, 2).join('; ') : 'jede Fläche gehört zu einem Raum', soll: 'keine Fläche in zwei Räumen', quelle: annahme('Prüfung der Zeichnung') });
  const ohneTuer = gs.flatMap(g => g.raeume.filter(r => !['entree', 'treppe', 'treppenhaus', 'lift', 'hohl', 'schacht'].includes(r.art) && !(g.galerie && (r.name === 'Galerie' || r.name === 'Estrich'))
    && !g.tueren.some(t => anTuer(t, r) && (r.art === 'zugang' || g.raeume.some(x => x !== r && x.art !== 'treppe' && !(x.art === 'entree' && x.whg === r.whg && r.art === 'wohnen') && anTuer(t, x))))).map(r => `${g.kurz} ${r.name}`));
  b.push({ regel: 'Jeder Raum hat eine Tür', hart: true, ok: !ohneTuer.length, ist: ohneTuer.length ? ohneTuer.slice(0, 3).join('; ') : 'alle', soll: 'jeder Raum von Diele, Gang oder Wohnen aus', quelle: annahme('Prüfung der Zeichnung') });
  b.push({ regel: 'Fensterfläche', hart: true, ok: !dunkel.length, ist: dunkel.length ? dunkel.slice(0, 3).join('; ') : 'jeder Wohn- und Schlafraum mindestens ein Zehntel seiner Bodenfläche', soll: '≥ 1/10 der Bodenfläche', quelle: Q.fenster });
  if (gs.some(g => g.kurz === '2. DG')) b.push({ regel: 'Fenster im zweiten Dachgeschoss', hart: true, ok: !zuviel.length, ist: zuviel.length ? 'mehr als ein Achtel Glas' : 'nur Dachflächenfenster', soll: 'nur Dachflächenfenster, höchstens 1/8 der Bodenfläche', quelle: { art: 'Gesetz', text: 'BZO Stadt Zürich, Art. 24d Abs. 3 (S. 24)' } });
  // Zwei Meter: darunter hat neben dem Bett niemand Platz (ein Grundriss zeigte 15.6 m² mit 1.9 m Breite).
  const schmal = gs.flatMap(g => g.raeume.filter(r => r.art === 'zimmer' && zuSchmal(r.umriss)).map(r => `${g.kurz} ${r.name} ${de(r.m2, 1)} m²`));
  b.push({ regel: 'Zimmer ab 2.00 m Breite', hart: true, ok: !schmal.length, ist: schmal.length ? schmal.slice(0, 3).join('; ') : 'alle', soll: '≥ 2.00 m an der breitesten Stelle', quelle: annahme('Annahme') });
  const ohneBad = mitKern.flatMap(g => g.wohnungen.flatMap((_, i) => (g.raeume.some(r => r.whg === i && (r.art === 'bad' || r.art === 'dusche') && istBad(r.apparate ?? nasszelle(r, g.tueren, m => kanteOffen(g, m)))) ? [] : [`${g.kurz}, Wohnung ${i + 1}`])));
  b.push({ regel: BAD_REGEL, hart: true, ok: !ohneBad.length, ist: ohneBad.length ? `kein ganzes Bad: ${ohneBad.slice(0, 4).join('; ')}` : 'WC, Lavabo und Dusche oder Wanne gezeichnet', soll: 'WC, Lavabo und Dusche oder Wanne mit 0.60 m Platz davor', quelle: annahme('Annahme, in Anlehnung an DIN 18022') });
  if (!nurGeschoss) {
    const nichts = treppenPruefen(gs);
    if (gs.some(g => g.raeume.some(r => r.art === 'treppe'))) b.push({ regel: 'Jede Wohnungstreppe kommt oben an', hart: true, ok: !nichts.length, ist: nichts.length ? nichts.join('; ') : 'in derselben Wohnung, an derselben Stelle', soll: 'unter jeder Öffnung eine Treppe, über jeder Treppe eine Öffnung', quelle: annahme('Prüfung der Zeichnung') });
  }
  b.push({ regel: 'Zimmer ab 10 m²', hart: true, ok: !klein.length, ist: klein.length ? klein.slice(0, 3).join('; ') : 'alle', soll: '≥ 10 m²', quelle: Q.zimmer });
  // ---- Was ein Architekt zuerst ansieht (Prüfung vom 24. Dezember 2026 an Z099 und Q22).
  const unerreicht = wegPruefen(gs, kerne);
  b.push({ regel: 'Weg von der Strasse in jedes Zimmer', hart: true, ok: !unerreicht.length, ist: unerreicht.length ? unerreicht.slice(0, 3).join('; ') : 'durch Haustür, Treppenhaus, Diele und Gang', soll: 'jeder Raum durch gezeichnete Türen erreichbar', quelle: annahme('Prüfung der Zeichnung') });
  // Die Tür allein genügt nicht: man muss mit 0.80 m Breite hindurch und davor stehen können (zeile-gang.ts). Das ist die teuerste
  // Prüfung, darum läuft sie nur, wo sonst alles hält; ein Plan mit einem anderen Fehler wird ohnehin verworfen.
  const gang = () => { const x = gs.flatMap(g => [...durchgangszimmer(g, anTuer), ...gangPruefen(g, VOLUMEN_ANNAHMEN.wand)]); b.push({ regel: 'Durchgang 0.80 m in jedem Raum', hart: true, ok: !x.length, ist: x.length ? x.slice(0, 3).join('; ') : 'von jeder Tür zu jeder anderen, in jeden Teil des Raums und auf jeden Aussenraum, nach Loggien, Einschnitten und Treppen', soll: `≥ ${de(GANG.breit, 2)} m; kein Zimmer nur durch ein anderes`, quelle: annahme('Annahme; nachgelaufen im gezeichneten Grundriss, Felder von 5 cm') }); };
  const th = gs.filter(g => g.geschoss.art === 'voll').map(g => { const m = g.raeume.filter(r => r.art === 'treppenhaus' || r.art === 'lift').reduce((s, r) => s + r.m2, 0); return { m: m / kerne.length, a: m / mass(g.innen) }; });
  const zwickel = gs[0].fenster.filter(f => f.tuer).filter(f => tuerImZwickel(gs[0], f)).length;
  b.push({ regel: 'Haustür nicht im spitzen Zwickel', hart: true, ok: !zwickel, ist: zwickel ? 'neben einer Ecke unter 60°' : 'mit Platz davor und dahinter', soll: 'ab 1.50 m neben einer Ecke unter 60°', quelle: annahme('Prüfung der Zeichnung') });
  const thM = Math.max(...th.map(x => x.m)), thA = Math.max(...th.map(x => x.a));
  b.push({ regel: 'Treppenhaus nicht zu gross', hart: true, ok: thM <= TH_HOECHST.m2 + 0.05 && thA <= TH_HOECHST.anteil + 0.001, ist: `höchstens ${de(thM, 1)} m² mit Lift, ${de(thA * 100)} % des Geschosses`, soll: `≤ ${TH_HOECHST.m2} m² und ≤ ${de(TH_HOECHST.anteil * 100)} %`, quelle: annahme('Annahme der Volumenstudie') });
  const weit = gs.flatMap(g => g.raeume.filter(r => r.art === 'zimmer' && r.m2 > (r.name === 'Galerie' ? GALERIE_NIE : 38)).map(r => `${g.kurz} ${r.name} ${de(r.m2)} m²`));
  weit.push(...gs.flatMap(g => g.raeume.filter(r => r.art === 'wohnen' && r.m2 > WOHNEN_NIE).map(r => `${g.kurz} Wohnen ${de(r.m2)} m²`)));
  b.push({ regel: 'Keine übergrossen Zimmer', hart: true, ok: !weit.length, ist: weit.length ? weit.slice(0, 3).join('; ') : 'alle', soll: `Wohnen ≤ ${WOHNEN_NIE} m², Zimmer ≤ 38 m², Galerie ≤ ${GALERIE_NIE} m²`, quelle: annahme('Annahme der Volumenstudie') });
  const hohl = gs.flatMap(g => g.raeume.filter(r => r.art === 'hohl' && r.m2 > 1).map(r => `${g.kurz} ${de(r.m2, 1)} m²`));
  b.push({ regel: 'Keine Hohlräume', hart: true, ok: !hohl.length, ist: hohl.length ? hohl.slice(0, 3).join('; ') : 'jede Fläche gehört zu einem Raum', soll: 'keine über 1 m²', quelle: annahme('Prüfung der Zeichnung') });
  const anteile = mitKern.flatMap(g => g.wohnungen.map((_, i) => { const rs = g.raeume.filter(r => r.whg === i && r.art !== 'treppe'), d = rs.filter(r => r.art === 'diele').reduce((s, r) => s + r.m2, 0); return { g: g.kurz, d, a: d / rs.reduce((s, r) => s + r.m2, 0) }; }));
  const lang = anteile.filter(x => x.a > GANG_HOECHST + 0.02 && x.d > 6.5);
  b.push({ regel: 'Diele und Gang', hart: true, ok: !lang.length, ist: `im Mittel ${de((anteile.reduce((s, x) => s + x.a, 0) / anteile.length) * 100, 1)} % der Wohnung, höchstens ${de(Math.max(...anteile.map(x => x.a)) * 100)} %`, soll: `rund ${de(GANG_ANTEIL * 100)} %, höchstens ${de((GANG_HOECHST + 0.02) * 100)} % (kleine Wohnungen bis 6.5 m²)`, quelle: annahme('Annahme der Volumenstudie') });
  const mitten = mitKern.flatMap(g => g.tueren.filter(t => g.raeume.some(r => r.art === 'treppenhaus' && anTuer(t, r)) && g.raeume.some(r => r.whg != null && r.art !== 'diele' && r.art !== 'entree' && anTuer(t, r))).map(() => g.kurz));
  b.push({ regel: 'Wohnungstür in die Diele', hart: true, ok: !mitten.length, ist: mitten.length ? `ins Zimmer oder Wohnen: ${[...new Set(mitten)].join(', ')}` : 'jede', soll: 'nie mitten ins Wohnen', quelle: annahme('Prüfung der Zeichnung') });
  const ohneKueche = mitKern.flatMap(g => { const ms = moebel(g.raeume, g.tueren, m => kanteOffen(g, m), { nurKueche: true }); return g.raeume.filter(r => r.art === 'wohnen' && !ms.some(x => x.art === 'kueche' && drinnen(r.umriss, schwer(x.umriss)))).map(() => g.kurz); });
  b.push({ regel: 'Platz für die Küche', hart: true, ok: !ohneKueche.length, ist: ohneKueche.length ? `keine Wand frei: ${[...new Set(ohneKueche)].join(', ')}` : 'mindestens 2.40 m an einer Wand, nie vor einer Tür', soll: '≥ 2.40 m ohne Tür', quelle: annahme('Prüfung der Zeichnung') });
  const ab = mindestAnteil(gs[0].geschoss.innen);
  const gross = Math.max(...gs.map(g => g.geschoss.gf));
  b.push({ regel: 'Zweites Treppenhaus über 900 m²', hart: true, ok: gross <= 900 * kerne.length, ist: `grösstes Geschoss ${de(gross)} m², ${kerne.length} ${kerne.length === 1 ? 'Treppenhaus' : 'Treppenhäuser'}`, soll: '≤ 900 m² je Treppenhaus', quelle: Q.fluchtwegZwei });
  b.push({ regel: 'Lift', hart: true, ok: kerne.every(k => k.lift) || anzahl <= 4, ist: kerne.every(k => k.lift) ? `Lift in jedem Treppenhaus bis ins ${mitKern[mitKern.length - 1].geschoss.name}` : `kein Lift, ${anzahl} Wohnungen`, soll: anzahl <= 4 ? 'erst ab 5 Wohnungen' : anzahl > 8 ? 'alle Wohnungen zugänglich (mehr als 8)' : 'ab 5 Wohnungen ein Geschoss zugänglich', quelle: anzahl > 8 ? Q.zugang : Q.zugang5 });
  b.push({ regel: 'Gezeichnet, was gerechnet ist', hart: true, ok: hnf / soll >= ab, ist: `${de(hnf)} von ${de(soll)} m² Hauptnutzfläche (${de((hnf / soll) * 100)} %), dieselben ${gs.length} Geschosse${ab < GEZEICHNET_AB && hnf / soll < GEZEICHNET_AB ? '; das Treppenhaus mit Lift nimmt im kleinen Geschoss mehr weg, als die 77 % annehmen' : ''}`, soll: `≥ ${de(ab * 100)} %`, quelle: annahme('Annahme: die Rechnung zählt 77 % der Fläche innerhalb der Aussenwand') });
  if (b.every(x => x.ok || !x.hart || nurGeschoss && NUR_GANZ.includes(x.regel))) gang();
  return b;
}
/** Liegt diese Stelle des lichten Umrisses an einer Fassade mit Öffnungen? Dort stehen keine Möbel. */
export function kanteOffen(g: ZGeschoss, m: Punkt): boolean {
  // Auch die Glaswand einer Loggia ist eine Fassade.
  if (g.fenster.some(f => f.innen && abstandPunktStrecke(m, f.a, f.b) < 0.35)) return true;
  if (!g.innen.some((a, i) => abstandPunktStrecke(m, a, g.innen[(i + 1) % g.innen.length]) < 0.05)) return false;
  return g.kanten.map(x => ({ x, d: abstandPunktStrecke(m, x.a, x.b) })).sort((a, b) => a.d - b.d)[0].x.art !== 'brandmauer';
}
/** Führt eine Tür in diesen Raum? Quer zu ihrer Wand gemessen, auf der einen oder der anderen Seite. */
export function anTuer(t: ZTuer, r: ZRaum): boolean {
  const l = Math.hypot(t.b[0] - t.a[0], t.b[1] - t.a[1]) || 1, n: Punkt = [-(t.b[1] - t.a[1]) / l, (t.b[0] - t.a[0]) / l], m: Punkt = [(t.a[0] + t.b[0]) / 2, (t.a[1] + t.b[1]) / 2];
  return [0.25, -0.25].some(x => innerhalb(r.umriss, [m[0] + n[0] * x, m[1] + n[1] * x]));
}
/** Wie man in einen Estrich kommt, aus der gezeichneten Tür: vom Treppenhaus, von der Galerie oder einem Raum daneben; ohne Tür bleibt die Klapptreppe. */
export type EstrichWeg = 'über das Treppenhaus' | 'von der Galerie' | 'aus der Wohnung' | 'über eine Klapptreppe';
export function estrichWege(geschosse: Pick<ZGeschoss, 'raeume' | 'tueren'>[]): { weg: EstrichWeg; m2: number }[] {
  const m2 = new Map<EstrichWeg, number>();
  for (const g of geschosse) for (const r of g.raeume.filter(x => x.name === 'Estrich')) {
    const neben = g.raeume.filter(x => x !== r && x.name !== 'Estrich' && g.tueren.some(t => anTuer(t, r) && anTuer(t, x)));
    const weg: EstrichWeg = neben.some(x => x.art === 'treppenhaus') ? 'über das Treppenhaus' : neben.some(x => x.name === 'Galerie') ? 'von der Galerie' : neben.length ? 'aus der Wohnung' : 'über eine Klapptreppe';
    m2.set(weg, (m2.get(weg) ?? 0) + r.m2);
  }
  return [...m2].map(([weg, m]) => ({ weg, m2: m })).sort((a, b) => b.m2 - a.m2);
}
/** Derselbe Weg in Worten, für den Satz oben und den Hinweis unten: «erreichbar über das Treppenhaus», gemischt mit den Flächen. */
export function estrichSatz(wege: { weg: EstrichWeg; m2: number }[]): string {
  const nur = (w: EstrichWeg) => (w === 'über eine Klapptreppe' ? `nur ${w}` : w);
  return wege.length === 1 ? `${nur(wege[0].weg)} erreichbar` : `${wege.map((w, i) => `${de(w.m2)} m² ${nur(w.weg)}${i ? '' : ' erreichbar'}`).join(', ')}`;
}
/** Liegt ein Fenster vor diesem Raum? Aussen auf der Fassade, höchstens eine Wandstärke entfernt. */
export function amRaum(f: ZFenster, r: ZRaum): boolean {
  const m: Punkt = [(f.a[0] + f.b[0]) / 2, (f.a[1] + f.b[1]) / 2];
  // Jeder Punkt für sich: an einer gebogenen Fassade liegt ein Fenster vor mehr als einer kurzen Kante.
  const nah = (p: Punkt) => r.umriss.some((a, i) => abstandPunktStrecke(p, a, r.umriss[(i + 1) % r.umriss.length]) < 0.45);
  return nah(m) && nah(f.a) && nah(f.b);
}
