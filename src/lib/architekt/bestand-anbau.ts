/**
 * Bestand mit Anbau (24. Dezember, Julian zur Bergstrasse 12 in Stäfa, mit dem
 * Vorprojekt eines Architekten «Variante Kernzone»): das bezeichnete Haus
 * bleibt, daneben ein Anbau, das Treppenhaus in der Fuge zwischen Alt und Neu.
 *
 * Gerechnet wird mit den Grundmassen der Zone für den Neubauteil (Stäfa KA,
 * Art. 3 Abs. 3 BZO: 2 Vollgeschosse, 1 Dachgeschoss, Gebäudehöhe 7.5 m,
 * Baumassenziffer 3.5) und dem Baufeld der Studie ohne die Fläche des
 * Bestands. Der Bestand selbst zählt ohne Ausnützungsbeschränkung (Art. 3
 * Abs. 1). Dass neben einem bezeichneten Gebäude überhaupt gebaut werden darf,
 * sagt die Bauordnung nicht ausdrücklich: das steht als Annahme da.
 *
 * Der Anbau steht frei und berührt das Haus nur über das Treppenhaus quer in der Fuge (Prüfbericht vom 24. Dezember:
 * «der kurze Flügel liegt ohne Abstand am Südgiebel, die Fenster dahinter sind zugemauert, ihre Wohnungen zählen
 * unverändert weiter»). Vor jedem anderen Fenster des Bestands bleibt der Himmel ab 45° über der Brüstung frei
 * (`belichtungBestand`); wo nicht, geht die Fläche des Raums dahinter ab. Die Treppe steht in fuge-treppe.ts.
 *
 * Alles ist Studie: Fläche aus der Vermessung, Geschosse aus dem Register, Anbau als ein Haus im freien Baufeld (Tiefe der
 * Nachbarn als Rahmen). Wohnungen und Fläche des Anbaus kommen aus seinem Grundriss (anbau-raeume.ts), nicht aus Fläche ×
 * 0.77; am Bestand gilt der Faktor, weil seine Räume nicht bekannt sind. Die Traufe folgt aus den Geschossen und dem
 * Kniestock, nicht aus der zulässigen Gebäudehöhe: mit der Traufe auf 7.37 m zeigte die Zeichnung drei volle Fensterreihen.
 */
import { abstandPunktStrecke, enthaelt, flaecheMass, gemeinsam, type Flaeche, type Punkt } from './geometrie';
import { rechteckMasse, type GemessenesGebaeude } from './umgebung';
import { baufeld } from './baufeld';
import { anbauPlan, dachRand, DACH_AUFBAU, TIEFE_MIN, TIEFE_SCHRITT, WOHNUNG_MAX_BREITE, WOHNUNG_MIN_BREITE, type AnbauPlan } from './anbau-raeume';
import { kniestockAnFassade } from './projekt/dachgeschoss';
import { treppeInFuge, TREPPE, TREPPE_BREITE, type FugenTreppe } from './fuge-treppe';
import { FASSADE, gemessenerKoerper, GESCHOSS_M } from './ortsmodell';
import type { Kernzone } from './schutz';
import { hoeheIm, type GelaendeRaster } from './gelaende-raster';
import type { Baufeld, Baurecht, Lage } from './typen';

/** HNF je m² Grundfläche (Julians Praxisformel, ×0.77). */
export const HNF_FAKTOR = 0.77;
/** Ab dieser lichten Höhe zählt die Dachfläche als Hauptnutzfläche (SIA 416: unter 1.50 m nicht anrechenbar; Annahme). */
export const DG_LICHT = 1.5;

/** Boden des Erdgeschosses über ±0.00 (Boden des Bestands), m: zwei Stufen. */
export const EG_BODEN = 0.3;
/**
 * Geschosshöhe im Anbau, Boden zu Boden, m (Annahme): 0.35 m Decke, licht 2.40 m. In Kernzonen genügten 2.30 m (§ 304
 * Abs. 1 PBG, Fassung bis 28. Februar 2017). Was die Geschosse sparen, bekommt der Kniestock im Dachgeschoss.
 */
export const ANBAU_GESCHOSS = 2.75;
export const ANBAU_DECKE = 0.35;
/** Verlangte lichte Höhe über der halben Bodenfläche im Dachgeschoss, Kernzone, m (§ 304 Abs. 1 und 3 PBG, alte Fassung). */
export const RAUMHOEHE_KERNZONE = 2.3;
/** So tief liegt das Gelände am Anbau höchstens unter ±0.00, solange es nicht gemessen ist, m (Annahme). */
export const HANG_RESERVE = 1;

export interface Grundmasse {
  vollgeschosse: number;
  dachgeschosse: number;
  /** Gebäudehöhe, m. */
  hoehe: number;
  /** Baumassenziffer m³/m²; null ohne. */
  bmz: number | null;
  /** Dachneigung, Grad (aus der Umgebung, hausform.ts). */
  neigung: number;
  quelle: string;
}

/**
 * Ein Bauteil des Anbaus in Metern der Landeskoordinaten. `richtung` (Grad, 0 = Ost) ist die Firstrichtung, beim
 * Treppenhaus die Richtung vom Bestand zum Anbau; `laenge` entlang davon. Das Treppenhaus hat zwei Teile mit Flachdach:
 * hoch am Bestand, niedriger über dem Podest am Anbau (`traufe`), damit dessen Traufe frei entwässert.
 */
export interface AnbauTeil {
  art: 'fluegel' | 'treppenhaus';
  mitte: Punkt; laenge: number; tiefe: number; richtung: number;
  m2: number;
  ring: Punkt[];
  traufe?: number;
  /** Längsseite mit der Haustür (rechts oder links der Richtung), am hohen Teil des Treppenhauses. */
  eingang?: 'l-' | 'l+';
}

/** Fenster des Bestands nach dem Schema der Zeichnung (FASSADE): wie viele frei bleiben und was abgeht. */
export interface Belichtung {
  /** Je Geschoss: Fensterachsen, davon frei, vom Treppenhaus belegt (Eingang der Wohnung) und verstellt. */
  achsen: number; frei: number; eingang: number; verstellt: number;
  /** Freie Fensterfläche und ein Zehntel der Wohnfläche (§ 302 Abs. 2 PBG), m² je Geschoss (das ungünstigste). */
  fensterM2: number; noetigM2: number;
  /** Fläche der Räume, die ihr einziges Fenster verlieren, m² HNF über alle Geschosse. */
  abzug: number;
  /** Kürzester Abstand vor einem Fenster und steilster Winkel über seiner Brüstung bis zum Anbau; null: nichts davor. */
  abstand: number | null; winkel: number | null;
}

export interface BestandAnbau {
  bestand: { m2: number; geschosse: number; hnf: number; wohnungen: number; baujahr: number | null; /** Geschosshöhe, m, und ob die Traufe gemessen ist. */ geschossH: number; gemessen: boolean };
  /** Nur mit Anbau. */
  belichtung: Belichtung | null;
  treppe: FugenTreppe | null;
  anbau: { teile: AnbauTeil[]; seite: string; m2: number;
    /** Wohnfläche aus dem Grundriss (alle Räume der Wohnungen, m²): Vollgeschosse zusammen, Dachgeschoss, Summe; davon Wohnen und Zimmer. */
    hnfVoll: number; hnfDach: number; hnf: number; wohnZimmer: number; wohnungen: number; baumasse: number; baumasseZulaessig: number | null; firstMax: number;
    /** Traufe (Schnittlinie von Fassade und Dachfläche) über ±0.00, Geschosshöhe, Boden des Dachgeschosses und Kniestock darüber, m. */
    traufe: number; geschossH: number; vollgeschosse: number; dachboden: number; kniestock: number;
    /** Tangens der Dachneigung. */
    firstNeigung: number; plan: AnbauPlan | null };
  /** Bewohnbarer Dachraum des Bestands, m² Wohnfläche (bestandsDach); null, wo er nicht reicht. */
  dachBestand: number;
  hnf: number;
  wohnungen: number;
  satz: string;
  annahmen: string[];
  /** Das Baufeld des Anbaus (nur bestandMitAnbauFuer) und ±0.00 in m ü. M., wo gemessen. */
  baufeld?: Baufeld;
  null0?: number | null;
}

const de = (n: number) => Math.round(n).toLocaleString('de-CH');

/** Frei ist ein Fenster, wenn über diesem Winkel ab der Brüstung Himmel steht (Annahme; das PBG nennt keinen). */
export const LICHTWINKEL = 45;
/** So weit neben der Fenstermitte darf nichts davor stehen, m (halbes Fenster und der offene Laden). */
const FENSTER_FREI = 1;

/** Ein Baukörper vor dem Bestand: Umriss, Traufe und First (dieser `zumFirst` hinter der Vorderkante). */
export interface Hindernis { ring: Punkt[]; traufe: number; first?: number; zumFirst?: number; treppenhaus?: boolean }

/** Wie weit ist es von p in Richtung n (Länge 1) bis zum Umriss? Null: daran vorbei. */
function weite(p: Punkt, n: Punkt, ring: Punkt[]): number | null {
  let best: number | null = null;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length], ex = b[0] - a[0], ey = b[1] - a[1], det = ex * n[1] - ey * n[0];
    if (Math.abs(det) < 1e-9) continue;
    const dx = a[0] - p[0], dy = a[1] - p[1], w = (ex * dy - ey * dx) / det, u = (n[0] * dy - n[1] * dx) / det;
    if (u >= 0 && u <= 1 && w > -0.3 && (best === null || w < best)) best = Math.max(0, w);
  }
  return best;
}

/**
 * Welche Fenster des Bestands bleiben frei? Seine Räume sind nicht bekannt; gezählt wird am Schema der Zeichnung: je
 * 3.60 m Fassade eine Achse, auf jedem Geschoss. Die Fassaden stehen im Umlauf, damit ein Eckraum das Fenster um die Ecke
 * behält. Verliert ein Raum sein einziges Fenster, geht er ab (Achsbreite × ein Drittel der Haustiefe × 0.77).
 */
export function belichtungBestand(o: { fassaden: { mitte: Punkt; n: Punkt; e: Punkt; breite: number; tiefe: number }[]; geschosse: number; geschossH: number; hnfJeGeschoss: number; hindernisse: Hindernis[] }): Belichtung {
  const F = FASSADE;
  const achsen = o.fassaden.flatMap((f, seite) => { const n = Math.max(1, Math.round(f.breite / F.zimmer)); return Array.from({ length: n }, (_, i) => ({ seite, i, n, feld: f.breite / n, f, u: f.breite * ((i + 0.5) / n - 0.5) })); });
  const aus: Belichtung = { achsen: achsen.length, frei: achsen.length, eingang: 0, verstellt: 0, fensterM2: Infinity, noetigM2: o.hnfJeGeschoss / 10, abzug: 0, abstand: null, winkel: null };
  for (let g = 0; g < o.geschosse; g++) {
    const sims = g * o.geschossH + F.bruestung + (g === 0 ? F.sockel / 2 : 0);
    const stand = achsen.map(a => {
      let s: 'frei' | 'eingang' | 'verstellt' = 'frei';
      for (const h of o.hindernisse) for (const q of [-FENSTER_FREI, 0, FENSTER_FREI]) {
        const p: Punkt = [a.f.mitte[0] + a.f.e[0] * (a.u + q), a.f.mitte[1] + a.f.e[1] * (a.u + q)];
        const w = weite(p, a.f.n, h.ring);
        if (w === null) continue;
        if (h.treppenhaus && w < 0.3) { s = 'eingang'; continue; }
        const steil = Math.max(Math.atan2(h.traufe - sims, w), h.first != null ? Math.atan2(h.first - sims, w + (h.zumFirst ?? 0)) : 0) * 180 / Math.PI;
        if (steil > LICHTWINKEL && s !== 'eingang') s = 'verstellt';
        if (s === 'frei' || s === 'verstellt') { aus.abstand = Math.min(aus.abstand ?? Infinity, w); aus.winkel = Math.max(aus.winkel ?? 0, steil); }
      }
      return s;
    });
    for (let k = 0; k < achsen.length; k++) {
      if (stand[k] === 'frei') continue;
      const a = achsen[k], ecke = a.i === 0 ? (k + achsen.length - 1) % achsen.length : a.i === a.n - 1 ? (k + 1) % achsen.length : null;
      if (ecke === null || stand[ecke] !== 'frei') aus.abzug += a.feld * (a.f.tiefe / 3) * HNF_FAKTOR;
    }
    const frei = stand.filter(s => s === 'frei').length;
    if (frei <= aus.frei) { aus.frei = frei; aus.eingang = stand.filter(s => s === 'eingang').length; aus.verstellt = stand.filter(s => s === 'verstellt').length; }
    aus.fensterM2 = Math.min(aus.fensterM2, frei * F.fensterB * F.fensterH);
  }
  return { ...aus, abzug: Math.round(aus.abzug) };
}

// Liegt das Rechteck ganz in der Fläche? Ecken und Ränder alle 0.25 m (das Baufeld hat einspringende Ecken).
function drin(f: Flaeche, ring: Punkt[]): boolean {
  for (let i = 0; i < 4; i++) {
    const p = ring[i], q = ring[(i + 1) % 4], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.25));
    for (let k = 0; k < n; k++) if (!enthaelt(f, [p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n])) return false;
  }
  return true;
}

const HIMMEL = ['Osten', 'Nordosten', 'Norden', 'Nordwesten', 'Westen', 'Südwesten', 'Süden', 'Südosten'];
const himmel = (x: number, y: number) => HIMMEL[Math.round((((Math.atan2(y, x) * 180) / Math.PI + 360) % 360) / 45) % 8];

/**
 * `baufeld`: das Baufeld der Studie (Abstände der Zone). `bestandUmriss`: Gebäude auf der Parzelle (Vermessung).
 * `rahmen`: Länge und Tiefe der Nachbarn (Median, umgebung.ts), als Obergrenze der Flügeltiefe; ohne 12 m.
 *
 * Der Anbau ist ein Haus gegenüber einer Fassade des Bestands, das Treppenhaus steht quer dazwischen auf einer
 * Fensterachse. Gesucht wird über alle vier Fassaden, jede Achse und jede Tiefe; es zählt die grösste Hauptnutzfläche von
 * Alt und Neu zusammen, abzüglich der Räume des Bestands, die ihr Fenster verlieren, im Baufeld, innerhalb der
 * Baumassenziffer und mit dem First nicht über dem des Bestands.
 */
export function bestandMitAnbau(o: {
  grundstueckM2: number; baufeld: Flaeche; bestandUmriss: Flaeche; bestandM2: number; geschosse: number; baujahr?: number | null;
  /** Ring des Hauses (Vermessung). */
  bestandRing: Punkt[]; grund: Grundmasse; rahmen?: { laenge: number | null; tiefe: number | null } | null;
  /** Gemessene Traufe und gemessener First des Bestands über Boden, m; ohne: Geschosse × 2.90 m und Dach mit der Neigung. */
  traufeBestand?: number | null; firstBestand?: number | null;
  /** Strassen und Wege: die Haustür liegt auf der Seite, die näher daran ist. */
  strassen?: Flaeche[];
  /** Satz zum grossen Grundabstand, wenn einer gilt. */
  hauptseite?: string | null;
  /** So tief liegt das Gelände an der tiefsten Ecke des Anbaus unter ±0.00, m (Gebäudehöhe, § 280 Abs. 1 PBG alt). */
  tief?: number | null;
  /** Gemessenes Satteldach des Bestands, m: Länge am First, Tiefe quer dazu, Höhe über der Traufe. */
  dachBestand?: { laenge: number; tiefe: number; hoehe: number } | null;
}): BestandAnbau {
  const g = o.grund;
  const tan = Math.tan((g.neigung * Math.PI) / 180);
  // Traufe aus den Geschossen; ist die zulässige Gebäudehöhe kleiner, werden die Geschosse niedriger.
  // Gemessen wird sie ab dem gewachsenen Boden darunter, also ab der tiefsten Ecke (§ 280 Abs. 1 PBG alt).
  const traufeMax = g.hoehe - (o.tief ?? HANG_RESERVE);
  const geschossH = Math.min(ANBAU_GESCHOSS, (traufeMax - EG_BODEN - DACH_AUFBAU) / g.vollgeschosse);
  const dachboden = EG_BODEN + g.vollgeschosse * geschossH;
  // Kniestock: 0.90 m, gemessen 0.40 m hinter der Fassade (§ 275 Abs. 2 PBG alt), soweit die Gebäudehöhe reicht. Die
  // Traufe ist die Schnittlinie von Fassade und Dachfläche; bisher lag das Dach auf der Decke, und unter 30° war es nur
  // über zwei Fünfteln der Räume 2.30 m hoch.
  const kniestock = g.dachgeschosse ? Math.max(DACH_AUFBAU, Math.min(kniestockAnFassade(g.neigung, true), traufeMax - dachboden)) : DACH_AUFBAU;
  const traufe = dachboden + kniestock;
  const traufeB = o.traufeBestand ?? o.geschosse * GESCHOSS_M, geschossB = traufeB / o.geschosse;
  const treppe = treppeInFuge({ bestand: Array.from({ length: o.geschosse }, (_, i) => i * geschossB), anbau: Array.from({ length: g.vollgeschosse }, (_, i) => EG_BODEN + i * geschossH), traufe: { bestand: traufeB, anbau: traufe } });
  const bHnf = o.bestandM2 * HNF_FAKTOR;
  const k = rechteckMasse(o.bestandRing);
  const w = (k.richtung * Math.PI) / 180;
  const e1: Punkt = [Math.cos(w), Math.sin(w)], e2: Punkt = [-Math.sin(w), Math.cos(w)];
  const c: Punkt = [o.bestandRing.reduce((s, p) => s + p[0], 0) / o.bestandRing.length, o.bestandRing.reduce((s, p) => s + p[1], 0) / o.bestandRing.length];
  // Ausdehnung des Hauses entlang e1/e2 um die Mitte.
  const pr = (p: Punkt, e: Punkt) => (p[0] - c[0]) * e[0] + (p[1] - c[1]) * e[1];
  const ext = (e: Punkt) => { const v = o.bestandRing.map(p => pr(p, e)); return [Math.min(...v), Math.max(...v)]; };
  const [a0, a1] = ext(e1), [b0, b1] = ext(e2);
  const firstMax = o.firstBestand ?? traufeB + (tan * Math.min(a1 - a0, b1 - b0)) / 2;
  const tMax = Math.min(14, Math.max(TIEFE_MIN, o.rahmen?.tiefe ?? 12), (2 * (firstMax - traufe)) / tan);
  const zul = g.bmz != null ? g.bmz * o.grundstueckM2 : null;
  const jeM2 = (t: number) => traufe + (tan * t) / 4;
  const anteil = (t: number) => (g.dachgeschosse ? dachRand(t, tan, DG_LICHT, kniestock).breite / t : 0);
  const punkt = (x: number, y: number): Punkt => [c[0] + e1[0] * x + e2[0] * y, c[1] + e1[1] * x + e2[1] * y];
  // Die vier Fassaden im Umlauf: Normale nach aussen, e entlang der Fassade, Mitte.
  const neg = (p: Punkt): Punkt => [-p[0], -p[1]];
  const xm = (a0 + a1) / 2, ym = (b0 + b1) / 2;
  const fassaden = [
    { n: e1, e: e2, mitte: punkt(a1, ym), breite: b1 - b0, tiefe: a1 - a0 }, { n: e2, e: neg(e1), mitte: punkt(xm, b1), breite: a1 - a0, tiefe: b1 - b0 },
    { n: neg(e1), e: neg(e2), mitte: punkt(a0, ym), breite: b1 - b0, tiefe: a1 - a0 }, { n: neg(e2), e: e1, mitte: punkt(xm, b0), breite: a1 - a0, tiefe: b1 - b0 },
  ];
  type Kandidat = { A: (typeof fassaden)[number]; s0: number; s1: number; T: number; st: [number, number]; m2: number; masse: number; wert: number; licht: Belichtung };
  let best: Kandidat | null = null;
  const weltIn = (A: (typeof fassaden)[number]) => (s: number, t: number): Punkt => [A.mitte[0] + A.e[0] * s + A.n[0] * t, A.mitte[1] + A.e[1] * s + A.n[1] * t];
  const rectIn = (A: (typeof fassaden)[number], s0: number, s1: number, t0: number, t1: number): Punkt[] => { const p = weltIn(A); return [p(s0, t0), p(s1, t0), p(s1, t1), p(s0, t1)]; };
  if (treppe) for (const A of fassaden) {
    const L = treppe.laenge, n = Math.max(1, Math.round(A.breite / FASSADE.zimmer));
    // Vor einer Fensterachse; ein Stück daneben, wo die beiden Wohnungen so gleichmässiger werden (die Tür braucht nur 0.90 m).
    for (const u of Array.from({ length: n }, (_, i) => A.breite * ((i + 0.5) / n - 0.5)).flatMap(x => [x, x - 0.34, x + 0.34])) {
      const st: [number, number] = [u - TREPPE_BREITE / 2, u + TREPPE_BREITE / 2];
      // Jede Wohnung braucht neben der Mitte des Treppenhauses genug Breite für ihren Grundriss (anbau-raeume.ts).
      const genug = (a: number, b: number) => u - a >= WOHNUNG_MIN_BREITE - 1e-9 && b - u >= WOHNUNG_MIN_BREITE - 1e-9;
      if (st[0] < -A.breite / 2 || st[1] > A.breite / 2 || !drin(o.baufeld, rectIn(A, st[0], st[1], 0.05, L))) continue;
      // Mindestens so breit wie das Treppenhaus; bei 8 m Tiefe nach beiden Seiten, so weit das Baufeld reicht. Jede
      // weitere Tiefe kann nur schmaler werden: geprüft wird dann nur der neue Streifen (die Seite rechnet bei jedem Bild).
      const frei = (s0: number, s1: number, t0: number, t1: number) => drin(o.baufeld, rectIn(A, s0, s1, L + t0, L + t1));
      let weit0 = st[0] - 0.3, weit1 = st[1] + 0.3;
      if (!frei(weit0, weit1, 0, TIEFE_MIN)) continue;
      while (frei(weit0 - 0.1, weit0, 0, TIEFE_MIN)) weit0 -= 0.1;
      while (frei(weit1, weit1 + 0.1, 0, TIEFE_MIN)) weit1 += 0.1;
      for (let T = TIEFE_MIN; T <= tMax + 1e-9; T += TIEFE_SCHRITT) {
        if (T > TIEFE_MIN) {
          while (weit0 < st[0] - 0.3 && !frei(weit0, weit0 + 0.1, T - TIEFE_SCHRITT, T)) weit0 += 0.1;
          while (weit1 > st[1] + 0.3 && !frei(weit1 - 0.1, weit1, T - TIEFE_SCHRITT, T)) weit1 -= 0.1;
          if (!frei(weit0, weit1, T - TIEFE_SCHRITT, T)) break;
        }
        let s0 = Math.max(weit0, u - WOHNUNG_MAX_BREITE), s1 = Math.min(weit1, u + WOHNUNG_MAX_BREITE);
        const masse = () => (s1 - s0) * T * jeM2(T) + TREPPE_BREITE * L * treppe.dach.hoch;
        while (zul != null && masse() > zul && s1 - s0 > 2 * WOHNUNG_MIN_BREITE) { if (s1 - st[1] > st[0] - s0) s1 -= 0.5; else s0 += 0.5; }
        if ((zul != null && masse() > zul) || !genug(s0, s1)) continue;
        const m2 = (s1 - s0) * T, neu = m2 * HNF_FAKTOR * (g.vollgeschosse + anteil(T)) + 0.5 * Math.min(u - s0, s1 - u);
        if (best && neu <= best.wert) continue;
        const licht = belichtungBestand({ fassaden, geschosse: o.geschosse, geschossH: geschossB, hnfJeGeschoss: bHnf, hindernisse: [
          { ring: rectIn(A, s0, s1, L, L + T), traufe, first: traufe + (tan * T) / 2, zumFirst: T / 2 },
          { ring: rectIn(A, st[0], st[1], 0, L), traufe: treppe.dach.hoch, treppenhaus: true }] });
        if (best && neu - licht.abzug <= best.wert) continue;
        best = { A, s0, s1, T, st, m2, masse: masse(), wert: neu - licht.abzug, licht };
      }
    }
  }
  const teile: AnbauTeil[] = [];
  let plan: AnbauPlan | null = null;
  if (best && treppe) {
    const { A, s0, s1, T, st } = best, L = treppe.laenge, p = weltIn(A);
    const grad = (v: Punkt) => (Math.atan2(v[1], v[0]) * 180) / Math.PI, sm = (st[0] + st[1]) / 2;
    // Rechts der Richtung vom Bestand weg liegt −ay (l-); die Haustür schaut zur näheren Strasse.
    const rechts = A.e[0] * A.n[1] - A.e[1] * A.n[0] > 0 ? 1 : -1;
    const zurStrasse = (s: number) => { const q = p(s, 2); return Math.min(...(o.strassen ?? []).flatMap(f => f.flatMap(v => v.flatMap(r => r.map((x, i) => abstandPunktStrecke(q, x, r[(i + 1) % r.length]))))), Infinity); };
    const eingang = zurStrasse(sm + rechts * (TREPPE_BREITE / 2 + 1)) <= zurStrasse(sm - rechts * (TREPPE_BREITE / 2 + 1)) ? 'l-' as const : 'l+' as const;
    const stueck = (t0: number, t1: number, h: number, tuer?: 'l-' | 'l+'): AnbauTeil => ({ art: 'treppenhaus', mitte: p(sm, (t0 + t1) / 2), laenge: t1 - t0, tiefe: TREPPE_BREITE, richtung: grad(A.n), m2: (t1 - t0) * TREPPE_BREITE, ring: rectIn(A, st[0], st[1], t0, t1), traufe: h, ...(tuer ? { eingang: tuer } : {}) });
    teile.push(
      { art: 'fluegel', mitte: p((s0 + s1) / 2, L + T / 2), laenge: s1 - s0, tiefe: T, richtung: grad(A.e), m2: best.m2, ring: rectIn(A, s0, s1, L, L + T) },
      stueck(0, treppe.dach.stufe, treppe.dach.hoch, eingang), stueck(treppe.dach.stufe, L, treppe.dach.tief),
    );
    plan = anbauPlan({ L: s1 - s0, T, mitte: sm - s0, welt: (x, y) => p(s0 + x, L + y), egBoden: EG_BODEN, geschossH, vollgeschosse: g.vollgeschosse, dachgeschosse: g.dachgeschosse, tan, licht: DG_LICHT, hoch: RAUMHOEHE_KERNZONE, kniestock,
      blick: { anfang: grad(neg(A.e)), ende: grad(A.e), garten: grad(A.n) } });
  }
  const licht = best?.licht ?? null;
  const bestand = { m2: o.bestandM2, geschosse: o.geschosse, hnf: Math.round(bHnf * o.geschosse - (licht?.abzug ?? 0)), wohnungen: o.geschosse, baujahr: o.baujahr ?? null, geschossH: geschossB, gemessen: o.traufeBestand != null };
  // Die Fläche kommt aus dem Grundriss: jeder Raum innerhalb der Wohnungen, ohne Wände, innere Treppen und Aussenraum.
  const summe = (f: (r: AnbauPlan['raeume'][number]) => boolean) => (plan?.raeume ?? []).filter(f).reduce((s, r) => s + r.m2, 0);
  const hnfVoll = Math.round(summe(r => r.geschoss < g.vollgeschosse)), hnfDach = Math.round(summe(r => r.geschoss >= g.vollgeschosse));
  const hnfAnbau = hnfVoll + hnfDach, wohnZimmer = Math.round(summe(r => r.art === 'wohnen' || r.art === 'zimmer'));
  const wohnAnbau = plan?.wohnungen.length ?? 0;
  const seite = best ? himmel(best.A.n[0], best.A.n[1]) : '';
  const anbau = { teile, seite, m2: Math.round(best?.m2 ?? 0), hnfVoll, hnfDach, hnf: hnfAnbau, wohnZimmer, wohnungen: wohnAnbau, baumasse: Math.round(best?.masse ?? 0), baumasseZulaessig: zul == null ? null : Math.round(zul), firstMax, traufe, geschossH, vollgeschosse: g.vollgeschosse, dachboden, kniestock, firstNeigung: tan, plan };
  const hnf = bestand.hnf + hnfAnbau, wohnungen = bestand.wohnungen + wohnAnbau;
  const dachBestand = bestandsDach(o.dachBestand ?? null);
  const mitDach = dachBestand ? ` Mit dem Ausbau des Dachraums im Bestand kämen rund ${de(dachBestand)} m² dazu (Annahme, nicht mitgezählt).` : '';
  const satz = best && treppe
    ? `Bestand mit Anbau: das Haus bleibt (${de(o.bestandM2)} m², ${o.geschosse} Geschosse, rund ${de(bestand.hnf)} m² HNF), im ${seite} steht ${treppe.laenge.toFixed(2)} m davor ein Anbau von ${best.T.toFixed(1)} × ${(best.s1 - best.s0).toFixed(1)} m mit ${g.vollgeschosse} Vollgeschossen${hnfDach ? ' und Dachgeschoss' : ''} (${de(hnfAnbau)} m² HNF aus dem Grundriss${hnfDach ? `, davon ${de(hnfDach)} m² unter dem Dach, als Teil der Wohnungen darunter` : ''}); dazwischen nur das Treppenhaus: zusammen rund ${de(hnf)} m² HNF in ${wohnungen} Wohnungen (${g.quelle}).${mitDach}`
    : `Bestand mit Anbau: im Baufeld bleibt neben dem Haus kein Platz für einen Anbau mit Treppenhaus in der Fuge und zwei Wohnungen je Geschoss.`;
  const annahmen = [
    'Neben dem bezeichneten Gebäude ist ein Anbau nach den Grundmassen zulässig: die Bauordnung sagt es nicht ausdrücklich, mit dem Bauamt klären.',
    ...(licht && treppe ? [lichtSatz(licht, bestand.hnf / o.geschosse), treppenSatz(treppe, wohnungen, bestand.gemessen)] : []),
    ...(best ? [`HNF im Anbau: Summe der gezeichneten Räume, ohne Wände, innere Treppen und Aussenraum; davon Wohnen und Zimmer ${de(wohnZimmer)} m². Unter dem Dach zählt, was mindestens ${DG_LICHT.toFixed(2)} m hoch ist${plan?.dach ? `; ${RAUMHOEHE_KERNZONE.toFixed(2)} m hoch sind ${Math.round(plan.dach.anteilHoch * 100)} % davon (verlangt die Hälfte, § 304 PBG)` : ''}.`] : []),
    `HNF im Bestand: Grundfläche × ${HNF_FAKTOR} (Praxisformel), eine Wohnung je Geschoss. Seine Räume sind nicht bekannt, sein Grundriss bleibt ein Schema: Aufnahme vor Ort nötig.`,
    ...(dachBestand ? [`Dachraum des Bestands: rund ${de(dachBestand)} m² ab ${DG_LICHT.toFixed(2)} m Höhe unter dem gemessenen Dach, über eine innere Treppe zur Wohnung darunter. Art. 3 Abs. 1 der Bauordnung lässt den Umbau im heutigen Profil ohne Ausnützungsgrenze zu; ob der Raum heute schon bewohnt ist, zeigt erst die Aufnahme. Nicht mitgezählt.`] : []),
    ...(o.hauptseite ? [o.hauptseite] : []),
    `Traufe des Anbaus ${traufe.toFixed(2)} m über ±0.00: Boden Erdgeschoss ${EG_BODEN.toFixed(2)} m, ${g.vollgeschosse} Vollgeschosse zu ${geschossH.toFixed(2)} m, Kniestock bis Oberkante Dach ${kniestock.toFixed(2)} m (0.90 m, gemessen 0.40 m hinter der Fassade, § 275 Abs. 2 PBG alt). Ab dem Gelände an der tiefsten Ecke ${(traufe + (o.tief ?? HANG_RESERVE)).toFixed(2)} m von ${g.hoehe.toFixed(1)} m Gebäudehöhe${o.tief == null ? ` (Gelände ${HANG_RESERVE.toFixed(1)} m tiefer angenommen)` : ''}; Satteldach ${g.neigung}°.`,
    ...(plan ? ['Balkone 2.00 m tief auf höchstens einem Drittel der Fassade, im Abstandsbereich zulässig nach § 260 Abs. 3 PBG (Fassung bis 28. Februar 2017); im Erdgeschoss an derselben Stelle eine Terrasse. Ob das Ortsbild Balkone verträgt (Art. 8 Abs. 1), entscheidet die Gemeinde.'] : []),
  ];
  return { bestand, belichtung: licht, treppe: best ? treppe : null, anbau, dachBestand, hnf, wohnungen, satz, annahmen };
}

/**
 * Was der Dachraum des Bestands hergibt, m² HNF: ab 1.50 m lichter Höhe, wenn 2.30 m über der Hälfte vorhanden sind.
 * Das gemessene Dach liegt auf der obersten Decke (ohne Kniestock, die vorsichtige Lesart).
 */
export function bestandsDach(d: { laenge: number; tiefe: number; hoehe: number } | null): number {
  if (!d || d.hoehe <= 0) return 0;
  const tan = d.hoehe / (d.tiefe / 2), b = dachRand(d.tiefe, tan, DG_LICHT, 0).breite, hoch = dachRand(d.tiefe, tan, RAUMHOEHE_KERNZONE, 0).breite;
  return b >= 2.4 && hoch >= b / 2 ? Math.round(d.laenge * b * HNF_FAKTOR) : 0;
}

/** Der Nachweis der Belichtung in Worten. */
function lichtSatz(l: Belichtung, hnf: number): string {
  const verstellt = l.verstellt ? `, ${l.verstellt} sind verstellt` : '';
  return `Fenster des Bestands: je Geschoss bleiben ${l.frei} von ${l.achsen} Achsen frei; vor ${l.eingang === 1 ? 'einer steht' : `${l.eingang} stehen`} das Treppenhaus, dort liegt der Eingang der Wohnung${verstellt}. `
    + (l.abstand != null ? `Der Anbau steht ${l.abstand.toFixed(2)} m vor den übrigen, höchstens ${Math.round(l.winkel!)}° über der untersten Brüstung (frei bis ${LICHTWINKEL}°, Annahme). ` : '')
    + `Freie Fenster ${l.fensterM2.toFixed(1)} m² je Geschoss, nötig ist ein Zehntel der Fläche, ${(hnf / 10).toFixed(1)} m² (§ 302 Abs. 2 PBG). `
    + (l.abzug ? `Räume ohne Fenster sind abgezogen: ${de(l.abzug)} m² HNF. ` : 'Kein Raum verliert sein einziges Fenster, darum ist nichts abgezogen. ')
    + 'Achsen und Fenstermass sind ein Schema (je 3.60 m ein Fenster von 1.00 × 1.30 m): am Haus aufnehmen.';
}

/** Die Treppe in Worten: Läufe, Podeste, Kopfhöhe, was offen bleibt. */
function treppenSatz(t: FugenTreppe, wohnungen: number, gemessen: boolean): string {
  const laeufe = t.laeufe.map(l => `${l.von.toFixed(2)} auf ${l.bis.toFixed(2)} m (${l.steigungen} × ${(l.steigung * 100).toFixed(1)} cm)`).join(', ');
  return `Treppenhaus quer in der Fuge, ${t.laenge.toFixed(2)} × ${t.breite.toFixed(2)} m, mit versetzten Podesten: jeder Lauf geht von einem Haus zum anderen, ${laeufe}; Auftritt ${(TREPPE.auftritt * 100).toFixed(0)} cm, Läufe und Podeste ${TREPPE.lauf.toFixed(2)} m, lichte Höhe mindestens ${t.kopf.toFixed(2)} m. `
    + `Böden des Bestands aus ${gemessen ? 'der gemessenen Traufe' : `${GESCHOSS_M.toFixed(2)} m je Geschoss`} gleichmässig geteilt, am Haus aufnehmen. `
    + (wohnungen >= 5 ? `Ohne Lift: bei ${wohnungen} Wohnungen muss ein Geschoss hindernisfrei zugänglich sein (§ 239b PBG), das ist das Erdgeschoss des Bestands, wenn sein Boden auf 0.00 liegt.` : 'Ohne Lift.');
}

/** Der Teil der Parzelle, auf dem das Haus steht (Vermessung), als Fläche. */
export function bestandUmriss(parzelle: Flaeche, gebaeude: Flaeche[]): Flaeche {
  return gebaeude.flatMap(b => gemeinsam(parzelle, b)).filter(v => flaecheMass([v]) > 5);
}

/** Die Fassade eines Hauses dieser Richtung (Grad), die am nächsten nach `ziel` (Grad) schaut: Aussennormale, Bogenmass. */
function fassadeGegen(richtung: number, ziel: number): number {
  const ab = (g: number) => Math.abs(((g - ziel) % 360 + 540) % 360 - 180);
  return ([0, 90, 180, 270].map(d => richtung + d).reduce((a, b) => (ab(b) < ab(a) ? b : a)) * Math.PI) / 180;
}

/** Bis so weit von der Strassengrenze gilt ein Haus als an die Strasse angrenzend, m (Annahme). */
const AN_STRASSE = 15;

/**
 * Vor welcher Fassade der grosse Grundabstand liegt. Kernzone Stäfa, Art. 5 BZO: für die von Strasse, Platz oder Weg
 * abgekehrte, rückwärtige Seite (Abs. 1); nur für Bauten ohne Strasse für die südlichste Hauptfassade (Abs. 2). Bis zum
 * 24. Dezember galt hier immer Abs. 2, obwohl die Parzelle an der Strasse liegt. Wo die Bauordnung den Satz nicht
 * führt, bleibt es bei der südlichsten Fassade.
 */
export function grosseSeite(recht: Pick<Baurecht, 'hinweise'>, lage: Pick<Lage, 'boden'>, ring: Punkt[], richtung: number): { seite: number; satz: string } {
  const c: Punkt = [ring.reduce((s, p) => s + p[0], 0) / ring.length, ring.reduce((s, p) => s + p[1], 0) / ring.length];
  let nah: { d: number; p: Punkt } | null = null;
  if (recht.hinweise.some(h => /Kernzonen: der grosse Grundabstand gilt für die von Strasse/.test(h))) {
    for (const b of lage.boden) {
      if (!['strasse', 'weg', 'trottoir'].includes(b.art)) continue;
      for (const v of b.umriss) for (const r of v) for (let i = 0; i < r.length; i++) {
        const a = r[i], z = r[(i + 1) % r.length], l2 = (z[0] - a[0]) ** 2 + (z[1] - a[1]) ** 2;
        const f = l2 ? Math.min(1, Math.max(0, ((c[0] - a[0]) * (z[0] - a[0]) + (c[1] - a[1]) * (z[1] - a[1])) / l2)) : 0;
        const p: Punkt = [a[0] + (z[0] - a[0]) * f, a[1] + (z[1] - a[1]) * f], d = Math.min(...ring.map((q, k) => abstandPunktStrecke(p, q, ring[(k + 1) % ring.length])));
        if (!nah || d < nah.d) nah = { d, p };
      }
    }
  }
  if (nah && nah.d <= AN_STRASSE) return { seite: fassadeGegen(richtung, (Math.atan2(c[1] - nah.p[1], c[0] - nah.p[0]) * 180) / Math.PI), satz: 'die von der Strasse abgekehrte, rückwärtige Seite, Art. 5 Abs. 1 der Bauordnung' };
  return { seite: fassadeGegen(richtung, 270), satz: 'die am meisten gegen Süden gerichtete Hauptfassade' };
}

/** Je Lage das letzte Ergebnis: die Seite fragt bei jedem Bild neu, die Suche braucht rund eine Viertelsekunde. */
const gemerkt = new WeakMap<Lage, { von: unknown[]; wert: BestandAnbau | null }>();

/**
 * Für die Studie: nur bei einem bezeichneten Gebäude mit Geschossen aus dem Register. Grundmasse aus dem Baurecht der
 * Zone, Dachneigung aus der Hausform (hausform.ts), Richtung des Anbaus wie das Haus. `gemessen`: Gebäude aus
 * swissBUILDINGS3D. Das Baufeld ist das des Anbaus: der grosse Grundabstand liegt vor seiner Südfassade. Bis zum
 * 24. Dezember nahm die Seite das Baufeld des verworfenen Neubaus und die Prüfung eines ohne den grossen Abstand.
 */
export function bestandMitAnbauFuer(recht: Baurecht, lage: Lage, kern: Kernzone, neigung: number, rahmen?: { laenge: number | null; tiefe: number | null } | null, gemessen?: GemessenesGebaeude[] | null, dazu: string[] = [], gelaende: GelaendeRaster | null = null): BestandAnbau | null {
  const von = [gelaende, recht.kuerzel, recht.gemeinde, neigung, rahmen?.tiefe ?? null, gemessen ?? null, dazu.join(',')], alt = gemerkt.get(lage);
  if (alt && alt.von.every((x, i) => x === von[i])) return alt.wert;
  const wert = anbauRechnen(recht, lage, kern, neigung, rahmen, gemessen, dazu, gelaende);
  gemerkt.set(lage, { von, wert });
  return wert;
}

function anbauRechnen(recht: Baurecht, lage: Lage, kern: Kernzone, neigung: number, rahmen: { laenge: number | null; tiefe: number | null } | null | undefined, gemessen: GemessenesGebaeude[] | null | undefined, dazu: string[], gelaende: GelaendeRaster | null): BestandAnbau | null {
  if (!kern.bezeichnet || !kern.bestand?.geschosse) return null;
  const haus = bestandUmriss(lage.parzelle.umriss, lage.boden.filter(b => b.art === 'gebaeude').map(b => b.umriss));
  const ring = haus.sort((a, b) => flaecheMass([b]) - flaecheMass([a]))[0]?.[0];
  if (!ring) return null;
  // Traufe und First des Hauses aus swissBUILDINGS3D, wie das Ortsmodell sie zeichnet: daraus die Höhe seiner Böden.
  const mass = gemessen?.find(g => enthaelt([[ring]], g.mitte));
  const k = mass ? gemessenerKoerper(ring, 'bestand', mass) : null;
  const quelle = [recht.vollgeschosse?.herkunft, recht.hoehe?.herkunft].map(h => h?.quelle).filter(Boolean)[0] ?? 'Grundmasse der Zone';
  const hoehe = recht.hoehe?.wert ?? 7.5, richtung = rechteckMasse(ring).richtung;
  const gross = grosseSeite(recht, lage, ring, richtung);
  // ±0.00: das Gelände der Messung am Bestand, sonst das Mittel seiner Ecken (wie ortsmodell.ts).
  const null0 = mass?.gelaende ?? (gelaende ? ring.reduce((s, p) => s + hoeheIm(gelaende, p), 0) / ring.length : null);
  const tiefAn = (e: BestandAnbau): number | null => {
    const r = e.anbau.teile[0]?.ring;
    return gelaende && null0 != null && r ? Math.max(0, ...r.map(p => null0 - hoeheIm(gelaende, p))) : null;
  };
  const rechnen = (laenge: number, tiefe: number, tief: number | null) => {
    const bf = baufeld(lage, recht, { dazu, haus: { richtung: (richtung * Math.PI) / 180, laenge, tiefe, hoehe, hauptseite: gross.seite } });
    const e = bestandMitAnbau({
      tief, dachBestand: k && k.first != null && !k.dach ? { laenge: k.laenge, tiefe: k.tiefe, hoehe: k.first - k.traufe } : null,
      grundstueckM2: lage.parzelle.flaeche, baufeld: bf.flaeche, bestandUmriss: haus, bestandM2: kern.bestand.m2, geschosse: kern.bestand.geschosse, baujahr: kern.bestand.baujahr ?? null,
      bestandRing: ring, rahmen, traufeBestand: k?.traufe ?? null, firstBestand: k?.first ?? null,
      hauptseite: recht.grundabstandGross ? `Baufeld des Anbaus: ${recht.grundabstandGross.wert.toFixed(1)} m grosser Grundabstand vor seiner Fassade gegen ${himmel(Math.cos(gross.seite), Math.sin(gross.seite))} (${gross.satz}; ${recht.grundabstandGross.herkunft.quelle}), zu den Nachbarn sonst ${recht.grundabstand.wert.toFixed(1)} m.` : null,
      strassen: lage.boden.filter(b => b.art === 'strasse' || b.art === 'weg').map(b => b.umriss),
      grund: { vollgeschosse: recht.vollgeschosse?.wert ?? 2, dachgeschosse: recht.dachgeschosse?.wert ?? 1, hoehe: recht.hoehe?.wert ?? 7.5, bmz: recht.ziffer?.art === 'BMZ' ? recht.ziffer.wert : null, neigung, quelle: `Grundmasse ${recht.kuerzel}, ${quelle}` },
    });
    return { ...e, baufeld: bf, null0 };
  };
  // Der Mehrlängenzuschlag hängt an der Länge der Fassade, die Traufe am Gelände unter dem Anbau: beides kennt erst das
  // erste Ergebnis, darum nochmals. Liegt eine Ecke dann tiefer als gerechnet, gilt sie im dritten Durchgang.
  let e = rechnen(12, 12, null), tief: number | null = null;
  for (let i = 0; i < 3; i++) {
    const fl = e.anbau.teile[0];
    if (!fl) return e;
    const t = tiefAn(e), quer = Math.abs(Math.cos(((fl.richtung - richtung) * Math.PI) / 180)) < 0.5;
    if ((t == null || (tief != null && t <= tief + 1e-6)) && (i > 0 || !recht.mehrlaenge.length)) break;
    tief = t == null ? null : Math.max(t, tief ?? 0);
    e = rechnen(quer ? fl.tiefe : fl.laenge, quer ? fl.laenge : fl.tiefe, tief);
  }
  return e;
}
