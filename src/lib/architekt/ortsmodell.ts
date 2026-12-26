/**
 * Ortsmodell (24. Dezember, Julian zu den Bildern von Stäfa: «so baut kein Schwein ... Zeichnungen, die nicht der
 * Realität entsprechen»): das bezeichnete Haus an der Bergstrasse 12 bleibt, also zeigt die Zeichnung das Haus, wie
 * es steht, den Anbau daneben und die Nachbarn, statt eines Neubaus, den die Kernzone nicht zulässt.
 *
 * Jeder Körper ist das kleinste Rechteck seines Umrisses (Vermessung) mit Traufe und First. Wo die Höhen gemessen
 * sind (swissBUILDINGS3D, umgebung.ts), gelten sie; sonst Geschosse × 2.90 m als Annahme, Nachbarn ohne Messung
 * nur als Fussabdruck (keine geratene Höhe). Ansicht (Blickhöhe 0°) und Axonometrie sind dieselbe Parallelprojektion.
 */
import { flaecheMass, gemeinsam, type Punkt } from './geometrie';
import { gartenstufen, type AnbauPlan } from './anbau-raeume';
import { ausschnitt, hangIm, hoeheIm, stufenRinge, type GelaendeRaster } from './gelaende-raster';

/** Geschosshöhe für Häuser ohne gemessene Traufe (Annahme). */
export const GESCHOSS_M = 2.9;

export interface Koerper3d {
  art: 'bestand' | 'anbau' | 'treppenhaus' | 'nachbar';
  mitte: Punkt;
  laenge: number;
  tiefe: number;
  /** Richtung der Längsseite, Grad, 0 = Ost. */
  richtung: number;
  /** Traufe und First über dem Boden, Meter; First null: Flachdach. */
  traufe: number;
  first: number | null;
  /** Woher die Höhe kommt (gemessen oder Annahme). */
  hoehe: 'gemessen' | 'annahme';
  /**
   * Höhe über Meer, von der aus Traufe und First zählen (Boden am Haus). Mit Gelände (ortsmodell(), `gelaende`)
   * steht der Körper auf dieser Höhe; die Wände reichen unten bis auf das Gelände. Fehlt: auf der des ersten Körpers.
   */
  basis?: number;
  /**
   * Dach, wo es nicht Sattel- (First gesetzt) oder Flachdach (First null) ist: Walmdach mit First über der Länge
   * und Walmen gleicher Neigung an den Stirnseiten; Pultdach mit der Traufe an der Seite −t, dem First an +t.
   */
  dach?: 'walm' | 'pult';
  /**
   * Das Ende bei +laenge/2 läuft in das Dach eines quer stehenden Körpers gleicher Traufe (L): dort keine Giebelwand,
   * die Wände enden eine halbe Tiefe vor dem Ende, die Dachflächen schliessen mit der Kehle bis zum First.
   */
  anschluss?: boolean;
  /** Der Grundriss (Anbau, anbau-raeume.ts): Geschosse, Fenster und Balkone kommen daraus, nicht aus einem Raster. */
  plan?: AnbauPlan;
  /** Wo die Haustür steht, wenn es bekannt ist; null: an diesem Teil keine. Fehlt: eingangVon() sucht die Wand. */
  eingang?: 'l-' | 'l+' | null;
}

export type DetailArt = 'fenster' | 'glas' | 'laden' | 'tuer' | 'vordach' | 'sockel' | 'lukarne' | 'lukarnenDach' | 'kamin' | 'rinne' | 'ortgang' | 'platte' | 'gelaender';
export interface OrtsFlaeche {
  punkte: Punkt[];
  /** Ecken im Raum (Meter um den Ursprung), für die Prüfung der Verdeckung. */
  raum?: [number, number, number][];
  /** Mehrere Umrisse, als ein Pfad gefüllt («nonzero»: Löcher laufen andersherum); dann ist `punkte` der erste. */
  ringe?: Punkt[][];
  /** Eine Dachfläche, zum Malen geteilt: nur diese Kanten sind echte, die Naht wird nicht gezeichnet. */
  kanten?: Punkt[];
  /** Höhe über Meer einer Geländestufe (Oberseite); nur bei den Teilen des Geländes. */
  stufe?: number;
  art: 'grund' | 'hoehenlinie' | 'fussabdruck' | 'wand' | 'wandSchatten' | 'dach' | 'dachSchatten' | 'gelaende' | 'gelaendeKante' | 'gelaendeKanteSchatten' | DetailArt;
  koerper: Koerper3d['art'] | 'parzelle' | 'umgebung' | 'gelaende';
}

/**
 * Fassaden wie gebaut (24. Dezember, Julian: «so baut kein Schwein»): Bestand und Anbau zeigten nackte Kisten.
 * Annahmen: Zimmer 3.60 m breit, je Zimmer eine Fensterachse, Fenster 1.00 × 1.30 m, Brüstung 0.90 m, auf allen
 * Geschossen auf derselben Achse; Leibung 0.15 m; Fensterläden je halbe Fensterbreite, weil die Mauer verputzt ist
 * (Bestand und Anbau; das Treppenhaus ist verglast); Sockel 0.40 m; Haustür 1.10 × 2.30 m mit Vordach 1.20 m;
 * Lukarnen 1.40 m breit auf den Fensterachsen, zusammen höchstens ein Drittel der Fassadenlänge (Art. 8 Abs. 3
 * BZO Stäfa); wo Räume bekannt sind (`plan`), kommen die Fenster aus Wohnen, Zimmer und Bad; Kamin 0.60 × 0.60 m, 0.50 m über dem First.
 */
export const FASSADE = { zimmer: 3.6, fensterB: 1.0, fensterH: 1.3, bruestung: 0.9, leibung: 0.15, sockel: 0.4, tuerB: 1.1, tuerH: 2.3, vordach: 1.2, lukarneB: 1.4, lukarneH: 1.4, lukarnenAnteil: 1 / 3, kamin: 0.6 };

export interface Rechteck2 { u0: number; u1: number; z0: number; z1: number }
export interface FassadenBild {
  /** Wand: 'l-' und 'l+' an den Längsseiten (−y, +y), 'g-' und 'g+' an den Stirnseiten (−x, +x). */
  wand: 'l-' | 'l+' | 'g-' | 'g+';
  /** u läuft entlang der Wand von ihrem Anfang (Länge: s = −1; Stirn: t = −1), Meter. */
  breite: number;
  geschosse: number;
  achsen: number[];
  /** `fluegel`: so viele Glasflügel nebeneinander (Fenstertür: zwei). */
  fenster: (Rechteck2 & { fluegel?: number })[];
  laeden: Rechteck2[];
  tuer: Rechteck2 | null;
  vordach: Rechteck2 | null;
  /** Lukarnen in der Dachfläche über dieser Längswand (u wie die Wand). */
  lukarnen: Rechteck2[];
}

/** Liegt der Punkt im Körper (unter seinem Dach)? Mit 0.3 m Rand um den Grundriss. */
function imKoerper(a: Koerper3d, p: [number, number, number]): boolean {
  if (a.art === 'nachbar') return false;
  const w = (a.richtung * Math.PI) / 180, dx = p[0] - a.mitte[0], dy = p[1] - a.mitte[1];
  const s = dx * Math.cos(w) + dy * Math.sin(w), t = -dx * Math.sin(w) + dy * Math.cos(w);
  if (Math.abs(s) > a.laenge / 2 + 0.3 || Math.abs(t) > a.tiefe / 2 + 0.3) return false;
  const flach = a.first == null || a.first - a.traufe < 0.3;
  const h = flach ? 0 : a.first! - a.traufe;
  const anteil = a.dach === 'pult' ? (1 - t / (a.tiefe / 2)) / 2
    : a.dach === 'walm' ? Math.max(Math.abs(t) / (a.tiefe / 2), Math.max(0, Math.abs(s) - (a.laenge - a.tiefe) / 2) / (a.tiefe / 2))
      : Math.abs(t) / (a.tiefe / 2);
  const dach = flach ? a.traufe : a.first! - h * Math.min(1, Math.max(0, anteil));
  return p[2] < dach + 0.3;
}

/** Wie die Fassaden eines Körpers aussehen (Annahmen in FASSADE). `eingang`: an welcher Wand die Haustür steht. */
export function fassade(k: Koerper3d, eingang: FassadenBild['wand'] | null = null, andere: Koerper3d[] = []): FassadenBild[] {
  const F = FASSADE;
  if (k.art === 'nachbar') return [];
  const flach = k.first == null || k.first - k.traufe < 0.3;
  const sE = k.anschluss && !flach ? 1 - k.tiefe / k.laenge : 1;
  const geschosse = k.plan?.vollgeschosse ?? Math.max(1, Math.round(k.traufe / 2.9));
  const gh = k.traufe / geschosse;
  const glas = k.art === 'treppenhaus';
  const aus: FassadenBild[] = [];
  const waende: [FassadenBild['wand'], number][] = [['l-', (k.laenge * (1 + sE)) / 2], ['l+', (k.laenge * (1 + sE)) / 2], ['g-', k.tiefe]];
  if (!(k.anschluss && !flach)) waende.push(['g+', k.tiefe]);
  for (const [wand, breite] of waende) {
    if (k.plan) { aus.push(fassadeAusRaeumen(k, k.plan, wand, breite, sE)); continue; }
    const n = Math.max(1, Math.round(breite / F.zimmer));
    const feld = breite / n;
    // Eine Achse je Zimmer, in der Mitte des Feldes: auf jedem Geschoss dieselbe (übereinander).
    const achsen = feld >= F.fensterB + 0.6 ? Array.from({ length: n }, (_, i) => feld * (i + 0.5)) : [];
    const fenster: Rechteck2[] = [], laeden: Rechteck2[] = [];
    let tuer: Rechteck2 | null = null, vordach: Rechteck2 | null = null;
    const tuerAchse = wand === eingang ? (glas ? breite / 2 : achsen.reduce((b, u) => (Math.abs(u - breite / 2) < Math.abs(b - breite / 2) ? u : b), achsen[0] ?? breite / 2)) : null;
    if (tuerAchse != null) {
      tuer = { u0: tuerAchse - F.tuerB / 2, u1: tuerAchse + F.tuerB / 2, z0: 0, z1: Math.min(F.tuerH, k.traufe - 0.3) };
      vordach = { u0: tuerAchse - F.tuerB / 2 - 0.4, u1: tuerAchse + F.tuerB / 2 + 0.4, z0: tuer.z1 + 0.2, z1: tuer.z1 + 0.35 };
    }
    for (let g = 0; g < geschosse; g++) {
      const z0 = g * gh + F.bruestung + (g === 0 ? F.sockel / 2 : 0);
      const z1 = Math.min(z0 + F.fensterH, (g + 1) * gh - 0.35);
      if (z1 - z0 < 0.6) continue;
      for (const u of achsen) {
        if (g === 0 && tuerAchse != null && Math.abs(u - tuerAchse) < 0.01) continue;
        fenster.push({ u0: u - F.fensterB / 2, u1: u + F.fensterB / 2, z0, z1 });
        if (!glas && feld >= 2 * F.fensterB + 0.4) laeden.push({ u0: u - F.fensterB, u1: u - F.fensterB / 2, z0, z1 }, { u0: u + F.fensterB / 2, u1: u + F.fensterB, z0, z1 });
      }
    }
    // Im Giebel ein Fenster des Dachgeschosses, auf der mittleren Achse.
    if (!flach && !k.dach && wand[0] === 'g' && k.first! - k.traufe > 2.6) {
      const z0 = k.traufe + 0.6, z1 = Math.min(z0 + F.fensterH, k.first! - 1.2);
      if (z1 - z0 > 0.6) fenster.push({ u0: breite / 2 - F.fensterB / 2, u1: breite / 2 + F.fensterB / 2, z0, z1 });
    }
    // Lukarnen über einer Längswand: auf den Fensterachsen, von der Mitte aus, bis ein Drittel der Länge belegt ist.
    const lukarnen: Rechteck2[] = [];
    // Lukarnen setzt das Modell nur ins Satteldach; Walm- und Pultdach zeigt es ohne Aufbauten.
    if (!flach && !glas && !k.dach && wand[0] === 'l' && k.first! - k.traufe > 2.6) {
      const frei = achsen.filter(u => u > 1.2 && u < breite - 1.2).sort((a, b) => Math.abs(a - breite / 2) - Math.abs(b - breite / 2));
      // Wo ein anderer Teil des Hauses anstösst (Kehle des L), stäke die Lukarne in dessen Dach: dort keine.
      const seite = wand === 'l-' ? -1 : 1, sE0 = wand === 'l-' ? -1 : sE, ru = wand === 'l-' ? 1 : -1;
      const welt = (u: number, t: number, z: number): [number, number, number] => {
        const w = (k.richtung * Math.PI) / 180, s0 = (sE0 + (ru * 2 * u) / k.laenge) * k.laenge / 2, t0 = t * k.tiefe / 2;
        return [k.mitte[0] + Math.cos(w) * s0 - Math.sin(w) * t0, k.mitte[1] + Math.sin(w) * s0 + Math.cos(w) * t0, z];
      };
      const tv = seite * (1 - 1.8 / k.tiefe), zf = k.traufe + 0.9 * (k.first! - k.traufe) / (k.tiefe / 2);
      for (const u of frei) {
        if ((lukarnen.length + 1) * F.lukarneB > breite * F.lukarnenAnteil + 1e-9) break;
        if ([u - F.lukarneB / 2 - 0.3, u + F.lukarneB / 2 + 0.3].some(x => andere.some(a => a !== k && imKoerper(a, welt(x, tv, zf + F.lukarneH / 2)) || andere.some(a => a !== k && imKoerper(a, welt(x, tv, zf)))))) continue;
        lukarnen.push({ u0: u - F.lukarneB / 2, u1: u + F.lukarneB / 2, z0: 0, z1: F.lukarneH });
      }
      lukarnen.sort((a, b) => a.u0 - b.u0);
    }
    aus.push({ wand, breite, geschosse, achsen, fenster, laeden, tuer, vordach, lukarnen });
  }
  return aus;
}

/**
 * Eine Wand, deren Grundriss bekannt ist: jedes Fenster, jede Fenstertür und jede Lukarne steht dort, wo der Plan sie
 * zeichnet (anbau-raeume.ts). Die Vollgeschosse haben dieselben Achsen, darum stehen die Fenster übereinander.
 */
function fassadeAusRaeumen(k: Koerper3d, plan: AnbauPlan, wand: FassadenBild['wand'], breite: number, sE: number): FassadenBild {
  const F = FASSADE, w = (k.richtung * Math.PI) / 180, l = k.laenge / 2, t = k.tiefe / 2;
  // Anfang der Wand und ihre Richtung, wie in ortsmodell() gezeichnet.
  const [s0, t0, ds, dt] = wand === 'l-' ? [-l, -t, 1, 0] : wand === 'l+' ? [sE * l, t, -1, 0] : wand === 'g+' ? [l, -t, 0, 1] : [-l, t, 0, -1];
  const inWand = (p: Punkt) => {
    const dx = p[0] - k.mitte[0], dy = p[1] - k.mitte[1];
    const s = dx * Math.cos(w) + dy * Math.sin(w) - s0, q = -dx * Math.sin(w) + dy * Math.cos(w) - t0;
    return { u: s * ds + q * dt, quer: Math.abs(s * dt - q * ds) };
  };
  const fenster: FassadenBild['fenster'] = [], laeden: Rechteck2[] = [], lukarnen: Rechteck2[] = [];
  const achsen = new Set<number>();
  for (const f of plan.fenster) {
    const q = inWand(f.seite === 'fuge' ? plan.welt(f.bei, 0) : f.seite === 'garten' ? plan.welt(f.bei, plan.T) : f.seite === 'anfang' ? plan.welt(0, f.bei) : plan.welt(plan.L, f.bei));
    if (q.quer > 0.05 || q.u < 0 || q.u > breite) continue;
    // Ein Eckpunkt gehört zu zwei Wänden: die Seite des Fensters entscheidet über seine Richtung.
    const nx = f.seite === 'fuge' || f.seite === 'garten', laengs = wand[0] === 'l';
    if (nx !== laengs) continue;
    if (f.art === 'lukarne') { lukarnen.push({ u0: q.u - F.lukarneB / 2, u1: q.u + F.lukarneB / 2, z0: 0, z1: F.lukarneH }); continue; }
    if (f.geschoss < plan.vollgeschosse) achsen.add(Math.round(q.u * 1e6) / 1e6);
    fenster.push({ u0: q.u - f.b / 2, u1: q.u + f.b / 2, z0: f.z0, z1: f.z1, ...(f.art === 'fenstertuer' ? { fluegel: 2 } : {}) });
    if (f.laden) laeden.push({ u0: q.u - f.b, u1: q.u - f.b / 2, z0: f.z0, z1: f.z1 }, { u0: q.u + f.b / 2, u1: q.u + f.b, z0: f.z0, z1: f.z1 });
  }
  return { wand, breite, geschosse: plan.vollgeschosse, achsen: [...achsen].sort((a, b) => a - b), fenster, laeden, tuer: null, vordach: null, lukarnen: lukarnen.sort((a, b) => a.u0 - b.u0) };
}

/** Körper aus einem Umriss (Ring der Vermessung oder Rechteck aus der Messung). */
export function koerperAus(ring: Punkt[], art: Koerper3d['art'], traufe: number, first: number | null, hoehe: Koerper3d['hoehe']): Koerper3d {
  // Kleinstes umschreibendes Rechteck: eine Seite liegt auf einer Kante des Umrisses.
  let best: { f: number; w: number; s: [number, number]; t: [number, number] } | null = null;
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i], q = ring[(i + 1) % ring.length];
    if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.2) continue;
    const w = Math.atan2(q[1] - p[1], q[0] - p[0]), c = Math.cos(w), sn = Math.sin(w);
    const ss = ring.map(x => x[0] * c + x[1] * sn), ts = ring.map(x => -x[0] * sn + x[1] * c);
    const s: [number, number] = [Math.min(...ss), Math.max(...ss)], t: [number, number] = [Math.min(...ts), Math.max(...ts)];
    const f = (s[1] - s[0]) * (t[1] - t[0]);
    if (!best || f < best.f - 1e-9) best = { f, w, s, t };
  }
  const b = best!;
  const sm = (b.s[0] + b.s[1]) / 2, tm = (b.t[0] + b.t[1]) / 2, c = Math.cos(b.w), sn = Math.sin(b.w);
  const mitte: Punkt = [sm * c - tm * sn, sm * sn + tm * c];
  const l = b.s[1] - b.s[0], t = b.t[1] - b.t[0];
  const grad = (b.w * 180) / Math.PI;
  return { art, mitte, laenge: Math.max(l, t), tiefe: Math.min(l, t), richtung: l >= t ? grad : grad + 90, traufe, first, hoehe };
}

/** Satteldach über der kürzeren Seite: First = Traufe + tan(Neigung) × Tiefe / 2. */
export function firstAus(traufe: number, tiefe: number, neigung: number): number {
  return traufe + Math.tan((neigung * Math.PI) / 180) * tiefe / 2;
}

type P3 = [number, number, number];

/**
 * Wo die Haustür steht, ohne Plan des Eingangs (Annahme): am Treppenhaus, sonst am Bestand, an der Wand, die am
 * weitesten von den übrigen Teilen des Hauses wegschaut (dort ist sie von aussen erreichbar). Der Anbau hat keine
 * eigene, wenn ein Treppenhaus ihn erschliesst.
 */
export function eingangVon(k: Koerper3d, alle: Koerper3d[]): FassadenBild['wand'] | null {
  if (k.eingang !== undefined) return k.eingang;
  const haus = alle.filter(x => x.art !== 'nachbar' && x !== k);
  if (k.art === 'nachbar' || k.art === 'anbau' || (k.art === 'bestand' && haus.some(x => x.art === 'treppenhaus'))) return null;
  const w = (k.richtung * Math.PI) / 180;
  const n: Record<FassadenBild['wand'], Punkt> = { 'l-': [Math.sin(w), -Math.cos(w)], 'l+': [-Math.sin(w), Math.cos(w)], 'g+': [Math.cos(w), Math.sin(w)], 'g-': [-Math.cos(w), -Math.sin(w)] };
  if (!haus.length) return 'l-';
  const m: Punkt = [haus.reduce((s, x) => s + x.mitte[0], 0) / haus.length - k.mitte[0], haus.reduce((s, x) => s + x.mitte[1], 0) / haus.length - k.mitte[1]];
  const flach = k.first == null || k.first - k.traufe < 0.3;
  const waende = (Object.keys(n) as FassadenBild['wand'][]).filter(x => !(x === 'g+' && k.anschluss && !flach));
  return waende.reduce((b, x) => (n[x][0] * m[0] + n[x][1] * m[1] < n[b][0] * m[0] + n[b][1] * m[1] ? x : b), waende[0]);
}

const ringFlaeche = (r: Punkt[]) => r.reduce((s, p, i) => s + p[0] * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * p[1], 0) / 2;

/** Schnitt zweier konvexer Vielecke (Sutherland–Hodgman); jede Fläche eines Körpers ist konvex. */
function schnittKonvex(a: Punkt[], b: Punkt[]): Punkt[] {
  const ccw = (r: Punkt[]) => (ringFlaeche(r) < 0 ? [...r].reverse() : r);
  let aus = ccw(a);
  const clip = ccw(b);
  for (let i = 0; i < clip.length && aus.length; i++) {
    const p = clip[i], q = clip[(i + 1) % clip.length];
    const innen = (x: Punkt) => (q[0] - p[0]) * (x[1] - p[1]) - (q[1] - p[1]) * (x[0] - p[0]) > 1e-9;
    const schnitt = (s: Punkt, e: Punkt): Punkt => {
      const dx = e[0] - s[0], dy = e[1] - s[1], ex = q[0] - p[0], ey = q[1] - p[1];
      const t = (ex * (s[1] - p[1]) - ey * (s[0] - p[0])) / (ey * dx - ex * dy);
      return [s[0] + t * dx, s[1] + t * dy];
    };
    const ein = aus; aus = [];
    for (let k = 0; k < ein.length; k++) {
      const c = ein[k], vorher = ein[(k + ein.length - 1) % ein.length];
      if (innen(c)) { if (!innen(vorher)) aus.push(schnitt(vorher, c)); aus.push(c); }
      else if (innen(vorher)) aus.push(schnitt(vorher, c));
    }
  }
  return aus;
}

/** Konvexe Hülle (Andrew): für die Prüfung der Überdeckung, wo eine Wand unten dem Gelände folgt und nicht konvex ist. */
function huelle(ps: Punkt[]): Punkt[] {
  const q = [...ps].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (q.length < 3) return q;
  const kreuz = (o: Punkt, a: Punkt, b: Punkt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const unten: Punkt[] = [], oben: Punkt[] = [];
  for (const p of q) { while (unten.length >= 2 && kreuz(unten[unten.length - 2], unten[unten.length - 1], p) <= 1e-12) unten.pop(); unten.push(p); }
  for (const p of q.reverse()) { while (oben.length >= 2 && kreuz(oben[oben.length - 2], oben[oben.length - 1], p) <= 1e-12) oben.pop(); oben.push(p); }
  return [...unten.slice(0, -1), ...oben.slice(0, -1)];
}

/** Dachvorsprung an Traufe und Giebel (wie VORSPRUNG in dach.ts), Höhe von Rinne und Ortgang, Meter. Annahme. */
export const VORSPRUNG = 0.4, RINNE = 0.14, ORTGANG = 0.2;
/** Rand um die Häuser, bis zu dem das Gelände im Modell reicht, Meter (Annahme: wie die Platte eines Einsatzmodells). */
export const GELAENDE_RAND = 8;
/** In der Ansicht reicht die Geländelinie so weit über das Haus hinaus, Meter. */
export const ANSICHT_RAND = 6;

/**
 * `gelaende`: das Raster aus swissALTI3D (gelaende-raster.ts). Dann steht jeder Körper auf seiner `basis`, die Wände
 * reichen unten bis auf das Gelände (der Sockel folgt ihm), und das Gelände selbst ist gezeichnet: in der
 * Axonometrie als glatte Scholle mit Höhenlinien, in der Ansicht als
 * Profil entlang der Ansicht, an der vordersten Ecke des Hauses (`gelaendeLinie`, darunter Erdreich).
 * Das Gelände liegt zuunterst: steigt es zum Betrachter hin, verdeckt es den Fuss der Häuser dahinter nicht. Die
 * Axonometrie blickt von Südwesten; in Stäfa fällt der Hang zu ihm hin, dort tritt das nicht auf.
 */
export function ortsmodell(koerper: Koerper3d[], blick: { azimut: number; hoehe: number }, o: { parzelle?: Punkt[]; fussabdruecke?: Punkt[][]; ursprung?: Punkt; /** Wand mit der Haustür je Körperart (fassade()). */ eingang?: Partial<Record<Koerper3d['art'], FassadenBild['wand']>>; gelaende?: GelaendeRaster | null } = {}): { flaechen: OrtsFlaeche[]; rahmen: [number, number, number, number]; gelaendeLinie?: Punkt[]; gelaendeHinten?: Punkt[] } {
  const u0 = o.ursprung ?? koerper[0]?.mitte ?? [0, 0];
  const a = (blick.azimut * Math.PI) / 180, e = (blick.hoehe * Math.PI) / 180;
  // d zeigt vom Ort zum Betrachter; rechts und oben spannen das Bild auf.
  const d: P3 = [Math.cos(e) * Math.cos(a), Math.cos(e) * Math.sin(a), Math.sin(e)];
  const r: P3 = [-Math.sin(a), Math.cos(a), 0];
  const up: P3 = [-Math.sin(e) * Math.cos(a), -Math.sin(e) * Math.sin(a), Math.cos(e)];
  const dot = (p: P3, q: P3) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const proj = (p: P3): Punkt => [dot(p, r), -dot(p, up)];
  const lokal = (p: Punkt, z = 0): P3 => [p[0] - u0[0], p[1] - u0[1], z];
  const ansicht = blick.hoehe < 1;
  const gel = o.gelaende ?? null;
  // Null der Zeichnung: der Boden des ersten Körpers (des Bestands); ohne Gelände alles auf einer Ebene wie bisher.
  const zNull = gel ? (koerper[0]?.basis ?? hoeheIm(gel, u0)) : 0;
  /** Gelände an einem Punkt (LV95) über dem Null, wie gemessen. */
  const bodenZ = (p: Punkt) => (gel ? hoeheIm(gel, p) - zNull : 0);
  /** n: wohin das Teil schaut (nur wenn es nicht in seiner Wand liegt); vom Betrachter weg wird es nicht gemalt. */
  type Detail = { p: P3[]; art: DetailArt; n?: P3 };
  const roh: { p: P3[]; art: OrtsFlaeche['art']; koerper: OrtsFlaeche['koerper']; tiefe: number; ebene?: boolean; kanten?: P3[]; /** Ein Teil der Fassade oder Lukarne: gemalt nach seiner Fläche, sonst sortiert wie jede Fläche. */ auf?: object }[] = [];
  const mittel = (ps: P3[]) => dot(ps.reduce<P3>((s, p) => [s[0] + p[0] / ps.length, s[1] + p[1] / ps.length, s[2] + p[2] / ps.length], [0, 0, 0]), d);
  if (o.parzelle && !gel) { const ps = o.parzelle.map(p => lokal(p)); roh.push({ p: ps, art: 'grund', koerper: 'parzelle', tiefe: -Infinity, ebene: true }); }
  if (!gel) for (const f of o.fussabdruecke ?? []) { const ps = f.map(p => lokal(p)); roh.push({ p: ps, art: 'fussabdruck', koerper: 'umgebung', tiefe: -1e9 + mittel(ps), ebene: true }); }
  // Licht von Südwesten (Abendlicht wie die Visualisierung): Flächen davon weg im Schatten.
  const licht: P3 = [-0.6, -0.5, 0.62];
  for (const k of koerper) {
    const w = (k.richtung * Math.PI) / 180;
    const ax: P3 = [Math.cos(w), Math.sin(w), 0], ay: P3 = [-Math.sin(w), Math.cos(w), 0];
    const m = lokal(k.mitte);
    const bk = gel ? (k.basis ?? zNull) - zNull : 0;
    const eben = (s: number, t: number): Punkt => [m[0] + ax[0] * s * k.laenge / 2 + ay[0] * t * k.tiefe / 2, m[1] + ax[1] * s * k.laenge / 2 + ay[1] * t * k.tiefe / 2];
    const pt = (s: number, t: number, z: number): P3 => [...eben(s, t), z + bk];
    /**
     * Der Fuss einer Wand von (s0, t0) nach (s1, t1): auf dem Gelände, alle 0.5 m gemessen. Bis zum
     * 24. Dezember stand die Axonometrie auf Stufen von 1 m, und der Sockel sprang an jeder Höhenlinie als Zacken.
     */
    const fuss = (s0: number, t0: number, s1: number, t1: number): P3[] => {
      if (!gel) return [pt(s0, t0, 0), pt(s1, t1, 0)];
      const A = eben(s0, t0), B = eben(s1, t1);
      const n = Math.max(1, Math.ceil(Math.hypot(B[0] - A[0], B[1] - A[1]) / 0.5));
      return Array.from({ length: n + 1 }, (_, i): P3 => {
        const q: Punkt = [A[0] + ((B[0] - A[0]) * i) / n, A[1] + ((B[1] - A[1]) * i) / n];
        return [...q, bodenZ([q[0] + u0[0], q[1] + u0[1]])];
      });
    };
    const flach = k.first == null || k.first - k.traufe < 0.3;
    const fz = flach ? k.traufe : k.first!;
    const neu = (ps: P3[], art: 'wand' | 'dach' | 'kamin' | 'rinne' | 'ortgang' | 'platte' | 'gelaender', n: P3, details0: Detail[] = [], kanten?: P3[]) => {
      // In der Axonometrie bleiben die Lukarnen einer abgewandten Dachfläche weg: über dem First standen sie wie graue Hütten.
      if (!ansicht && art === 'dach' && dot(n, d) <= 0) return;
      const details = details0.filter(x => x.p.length >= 3 && (!x.n || dot(x.n, d) > 1e-6));
      // Genau von der Kante gesehen (Giebelansicht) hat eine Dachfläche keine Fläche, ihre Lukarnen stehen aber darüber.
      // Auf gut ein Grad: der Anbau folgt dem mittleren Rechteck des Hauses, die Ansicht seiner Fassade.
      const kante = Math.abs(dot(n, d)) <= (art === 'dach' ? 0.02 : 1e-6);
      if (!kante && dot(n, d) < 0) return;
      const sch = dot(n, licht) < 0.15;
      const eltern = { p: ps, art: sch && art === 'wand' ? 'wandSchatten' as const : sch && art === 'dach' ? 'dachSchatten' as const : art, koerper: k.art, tiefe: mittel(ps), ...(kanten ? { kanten } : {}) };
      if (!kante) roh.push(eltern);
      for (const x of details) roh.push({ p: x.p, art: x.art, koerper: k.art, tiefe: eltern.tiefe, auf: eltern });
    };
    // Fassaden (fassade()): jedes Teil liegt 2 cm vor seiner Wand und wird gleich nach ihr gemalt.
    const bilder = new Map(fassade(k, o.eingang ? o.eingang[k.art] ?? null : eingangVon(k, koerper), koerper).map(b => [b.wand, b]));
    /** `unten`: der Fuss der Wand (fuss()); darauf steht der Sockel, darunter liegende Fenster entfallen. */
    const wandDetails = (wand: FassadenBild['wand'], a0: P3, ux: P3, n: P3, unten: P3[]): Detail[] => {
      const b = bilder.get(wand);
      if (!b) return [];
      const at = (u: number, z: number, aus = 0.02): P3 => [a0[0] + ux[0] * u + n[0] * aus, a0[1] + ux[1] * u + n[1] * aus, z + aus * n[2]];
      const re = (r: Rechteck2, aus = 0.02) => [at(r.u0, r.z0, aus), at(r.u1, r.z0, aus), at(r.u1, r.z1, aus), at(r.u0, r.z1, aus)];
      const L = FASSADE.leibung;
      // Der Fuss in der Wand: u längs der Wand, z über dem Boden des Hauses.
      const fu = unten.map(p => [(p[0] - a0[0]) * ux[0] + (p[1] - a0[1]) * ux[1], p[2] - a0[2]] as Punkt);
      const bodenBei = (u: number) => { for (let i = 1; i < fu.length; i++) if (u <= fu[i][0] + 1e-9) { const f = (u - fu[i - 1][0]) / ((fu[i][0] - fu[i - 1][0]) || 1); return fu[i - 1][1] + (fu[i][1] - fu[i - 1][1]) * Math.min(1, Math.max(0, f)); } return fu[fu.length - 1][1]; };
      const bodenUnter = (u0: number, u1: number) => Math.max(bodenBei(u0), bodenBei(u1), ...fu.filter(p => p[0] > u0 && p[0] < u1).map(p => p[1]));
      // Sockel vom Gelände bis 0.40 m über dem Boden des Hauses: am Hang talseitig höher, bergseitig im Erdreich.
      const oben = fu.map(([u, z]) => [u, Math.max(z, FASSADE.sockel)] as Punkt);
      const sockel = fu.some(([, z]) => z < FASSADE.sockel - 0.01) ? [{ p: [...fu.map(([u, z]) => at(u, z)), ...oben.reverse().map(([u, z]) => at(u, z))], art: 'sockel' as const }] : [];
      const det: Detail[] = [...sockel];
      const frei = (r: Rechteck2) => r.z0 > bodenUnter(r.u0, r.u1) + 0.05;
      for (const f of b.fenster.filter(frei)) {
        det.push({ p: re(f), art: 'fenster' });
        const m = f.fluegel ?? 1, b = (f.u1 - f.u0 - L) / m;
        for (let i = 0; i < m; i++) det.push({ p: re({ u0: f.u0 + L + i * b + (i ? 0.06 : 0), u1: f.u0 + L + (i + 1) * b, z0: f.z0, z1: f.z1 - L }, 0.03), art: 'glas' });
      }
      for (const l of b.laeden.filter(frei)) det.push({ p: re(l), art: 'laden' });
      if (b.tuer) det.push({ p: re(b.tuer), art: 'tuer' });
      if (b.vordach) { const v = b.vordach; det.push({ p: [at(v.u0, v.z1, 0.02), at(v.u1, v.z1, 0.02), at(v.u1, v.z1, FASSADE.vordach), at(v.u0, v.z1, FASSADE.vordach)], art: 'vordach' }, { p: [at(v.u0, v.z0, FASSADE.vordach), at(v.u1, v.z0, FASSADE.vordach), at(v.u1, v.z1, FASSADE.vordach), at(v.u0, v.z1, FASSADE.vordach)], art: 'vordach' }); }
      return det;
    };
    /** Eine Wand: Fuss auf dem Gelände von (s0, t0) nach (s1, t1), oben die Punkte `oben` (vom Ende zum Anfang). */
    const wand = (s0: number, t0: number, s1: number, t1: number, oben: P3[], n: P3, bild?: FassadenBild['wand']) => {
      const unten = fuss(s0, t0, s1, t1);
      const ux: P3 = [(unten[unten.length - 1][0] - unten[0][0]), (unten[unten.length - 1][1] - unten[0][1]), 0];
      const l = Math.hypot(ux[0], ux[1]) || 1;
      neu([...unten, ...oben], 'wand', n, bild ? wandDetails(bild, pt(s0, t0, 0), [ux[0] / l, ux[1] / l, 0], n, unten) : []);
    };
    // Mit Anschluss enden die Wände bei sE (Traufecke der Kehle); die Dachflächen reichen bis zum Ende am First.
    const sE = k.anschluss && !flach ? 1 - k.tiefe / k.laenge : 1;
    const nAy: P3 = [-ay[0], -ay[1], 0], nAx: P3 = [-ax[0], -ax[1], 0];
    const pult = !flach && k.dach === 'pult', walm = !flach && k.dach === 'walm';
    if (pult) {
      // Pultdach: Traufe an der Seite −t, First an +t; die Wand an +t reicht bis zum First, die Stirnwände sind Trapeze.
      const zl = (tt: number) => (tt < 0 ? k.traufe : fz);
      wand(-1, -1, 1, -1, [pt(1, -1, k.traufe), pt(-1, -1, k.traufe)], nAy, 'l-');
      wand(1, 1, -1, 1, [pt(-1, 1, fz), pt(1, 1, fz)], ay, 'l+');
      wand(1, -1, 1, 1, [pt(1, 1, zl(1)), pt(1, -1, zl(-1))], ax);
      wand(-1, 1, -1, -1, [pt(-1, -1, zl(-1)), pt(-1, 1, zl(1))], nAx);
      const h = fz - k.traufe, l = Math.hypot(h, k.tiefe);
      neu([pt(-1, -1, k.traufe), pt(1, -1, k.traufe), pt(1, 1, fz), pt(-1, 1, fz)], 'dach', [-ay[0] * h / l, -ay[1] * h / l, k.tiefe / l]);
      continue;
    }
    wand(-1, -1, sE, -1, [pt(sE, -1, k.traufe), pt(-1, -1, k.traufe)], nAy, 'l-');
    wand(sE, 1, -1, 1, [pt(-1, 1, k.traufe), pt(sE, 1, k.traufe)], ay, 'l+');
    if (walm) {
      // Walmdach: alle Mauern auf der Traufe; der First endet eine halbe Tiefe vor jeder Stirn (gleiche Neigung).
      const sR = Math.max(0, 1 - k.tiefe / k.laenge), h = fz - k.traufe, t = k.tiefe / 2, l = Math.hypot(h, t);
      wand(1, -1, 1, 1, [pt(1, 1, k.traufe), pt(1, -1, k.traufe)], ax, 'g+');
      wand(-1, 1, -1, -1, [pt(-1, -1, k.traufe), pt(-1, 1, k.traufe)], nAx, 'g-');
      // Ist das Haus so tief wie lang (Zeltdach), fällt der First auf einen Punkt: doppelte Ecken weg.
      const eins = (ps: P3[]) => ps.filter((p, i) => i === 0 || Math.hypot(p[0] - ps[i - 1][0], p[1] - ps[i - 1][1], p[2] - ps[i - 1][2]) > 1e-9);
      neu(eins([pt(-1, -1, k.traufe), pt(1, -1, k.traufe), pt(sR, 0, fz), pt(-sR, 0, fz)]), 'dach', [-ay[0] * h / l, -ay[1] * h / l, t / l]);
      neu(eins([pt(1, 1, k.traufe), pt(-1, 1, k.traufe), pt(-sR, 0, fz), pt(sR, 0, fz)]), 'dach', [ay[0] * h / l, ay[1] * h / l, t / l]);
      neu([pt(1, -1, k.traufe), pt(1, 1, k.traufe), pt(sR, 0, fz)], 'dach', [ax[0] * h / l, ax[1] * h / l, t / l]);
      neu([pt(-1, 1, k.traufe), pt(-1, -1, k.traufe), pt(-sR, 0, fz)], 'dach', [-ax[0] * h / l, -ax[1] * h / l, t / l]);
      continue;
    }
    if (!(k.anschluss && !flach)) wand(1, -1, 1, 1, [pt(1, 1, k.traufe), ...(flach ? [] : [pt(1, 0, fz)]), pt(1, -1, k.traufe)], ax, 'g+');
    wand(-1, 1, -1, -1, [pt(-1, -1, k.traufe), ...(flach ? [] : [pt(-1, 0, fz)]), pt(-1, 1, k.traufe)], nAx, 'g-');
    if (flach) neu([pt(-1, -1, fz), pt(1, -1, fz), pt(1, 1, fz), pt(-1, 1, fz)], 'dach', [0, 0, 1]);
    else {
      const h = fz - k.traufe, t = k.tiefe / 2, l = Math.hypot(h, t);
      // Lukarne: Stirn 0.9 m hinter der Traufe, senkrecht, mit Giebel; liegt in der Dachfläche und wird nach ihr gemalt.
      const lukarnen = (wand: 'l-' | 'l+', seite: -1 | 1, s0: number, richtungU: 1 | -1): Detail[] => (bilder.get(wand)?.lukarnen ?? []).flatMap(r => {
        const zurueck = 0.9, zf = k.traufe + (zurueck * h) / t;
        const tv = seite * (1 - (2 * zurueck) / k.tiefe);
        const s = (u: number) => s0 + (richtungU * 2 * u) / k.laenge;
        const z1 = Math.min(zf + r.z1, fz - 0.5);
        if (z1 - zf < 0.8) return [];
        const m = (r.u0 + r.u1) / 2, zg = z1 + 0.55;
        // Nach hinten trifft die Lukarne das Dach dort, wo es so hoch ist wie sie: Seitenwangen und Satteldach bis dahin.
        const tb = (z: number) => tv - (seite * (z - zf)) / h;
        const sx: P3 = [ax[0] * richtungU, ax[1] * richtungU, 0], vorn: P3 = [ay[0] * seite, ay[1] * seite, 0];
        const a0 = s(r.u0 - 0.15), a1 = s(r.u1 + 0.15);
        return [
          { p: [pt(s(r.u0), tv, zf), pt(s(r.u0), tv, z1), pt(s(r.u0), tb(z1), z1)], art: 'lukarne' as const, n: [-sx[0], -sx[1], 0] as P3 },
          { p: [pt(s(r.u1), tv, zf), pt(s(r.u1), tv, z1), pt(s(r.u1), tb(z1), z1)], art: 'lukarne' as const, n: sx },
          { p: [pt(a0, tv, z1), pt(s(m), tv, zg), pt(s(m), tb(zg), zg), pt(a0, tb(z1), z1)], art: 'lukarnenDach' as const, n: [-sx[0], -sx[1], 1] as P3 },
          { p: [pt(a1, tv, z1), pt(s(m), tv, zg), pt(s(m), tb(zg), zg), pt(a1, tb(z1), z1)], art: 'lukarnenDach' as const, n: [sx[0], sx[1], 1] as P3 },
          { p: [pt(s(r.u0), tv, zf), pt(s(r.u1), tv, zf), pt(s(r.u1), tv, z1), pt(s(r.u0), tv, z1)], art: 'lukarne' as const, n: vorn },
          { p: [pt(s(r.u0 + 0.15), tv, zf + 0.15), pt(s(r.u1 - 0.15), tv, zf + 0.15), pt(s(r.u1 - 0.15), tv, z1 - 0.15), pt(s(r.u0 + 0.15), tv, z1 - 0.15)], art: 'glas' as const, n: vorn },
          { p: [pt(a0, tv, z1), pt(a1, tv, z1), pt(s(m), tv, zg)], art: 'lukarne' as const, n: vorn },
        ];
      });
      /**
       * Läuft der andere Flügel in diese Dachfläche, liegt sie auf der einen Seite hinter dessen Dach und auf der
       * anderen vor dem Treppenhaus, das höher ist als die Traufe: ganz lässt sie sich nicht richtig malen. Darum
       * geteilt in der Flucht des Flügels, ohne die Naht zu zeichnen.
       */
      const teilung = (seite: -1 | 1): number | null => {
        const a = k.anschluss ? undefined : koerper.find(x => x !== k && x.anschluss && x.art === k.art);
        if (!a) return null;
        const wa = (a.richtung * Math.PI) / 180, dx = a.mitte[0] - k.mitte[0], dy = a.mitte[1] - k.mitte[1];
        if ((-dx * Math.sin(w) + dy * Math.cos(w)) * seite <= 0) return null;
        const s = [-1, 1].map(v => ((dx - (Math.sin(wa) * v * a.tiefe) / 2) * Math.cos(w) + (dy + (Math.cos(wa) * v * a.tiefe) / 2) * Math.sin(w)) / (k.laenge / 2));
        return s.find(x => Math.abs(x) < 0.98) ?? null;
      };
      const dachSeite = (seite: -1 | 1, wand: 'l-' | 'l+', details: Detail[]) => {
        const n: P3 = [seite * ay[0] * h / l, seite * ay[1] * h / l, t / l];
        const s = teilung(seite);
        if (s == null || details.length) {
          neu(wand === 'l-' ? [pt(-1, -1, k.traufe), pt(sE, -1, k.traufe), pt(1, 0, fz), pt(-1, 0, fz)] : [pt(sE, 1, k.traufe), pt(-1, 1, k.traufe), pt(-1, 0, fz), pt(1, 0, fz)], 'dach', n, details);
          return;
        }
        for (const e of [-1, 1]) { const ps = [pt(s, seite, k.traufe), pt(e, seite, k.traufe), pt(e, 0, fz), pt(s, 0, fz)]; neu(ps, 'dach', n, [], ps); }
      };
      /**
       * Dachvorsprung wie bei den anderen Häusern (dach.ts): 0.40 m an Traufe und Giebel, mit Rinne und Ortgang. Bis zum
       * 24. Dezember endete das Dach bündig mit der Mauer. Wo das Treppenhaus höher an die Fassade stösst als der
       * Vorsprung, ist er dort unterbrochen: sonst stiesse er durch dessen Dach.
       */
      const mitVorsprung = (seite: -1 | 1, details: Detail[]) => {
        const V = VORSPRUNG, sv = 1 + (2 * V) / k.laenge, tv = seite * (1 + (2 * V) / k.tiefe), ze = k.traufe - (V * h) / t;
        const n: P3 = [seite * ay[0] * h / l, seite * ay[1] * h / l, t / l], aussen: P3 = [seite * ay[0], seite * ay[1], 0];
        const cut = koerper.flatMap(x => {
          if (x.art !== 'treppenhaus' || x.traufe + (x.basis ?? 0) - (k.basis ?? 0) < ze - 0.25) return [];
          const wx = (x.richtung * Math.PI) / 180, dx = x.mitte[0] - k.mitte[0], dy = x.mitte[1] - k.mitte[1];
          const e4 = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => { const px = dx + (Math.cos(wx) * a * x.laenge - Math.sin(wx) * b * x.tiefe) / 2, py = dy + (Math.sin(wx) * a * x.laenge + Math.cos(wx) * b * x.tiefe) / 2; return [px * Math.cos(w) + py * Math.sin(w), (-px * Math.sin(w) + py * Math.cos(w)) * seite]; });
          const nah = Math.min(...e4.map(q => q[1]));
          return Math.abs(nah - t) < 0.35 ? [[Math.min(...e4.map(q => q[0])) / (k.laenge / 2), Math.max(...e4.map(q => q[0])) / (k.laenge / 2)] as const] : [];
        })[0];
        const stuecke: [number, number][] = cut ? ([[-sv, Math.max(-sv, cut[0])], [Math.min(sv, cut[1]), sv]] as [number, number][]).filter(([a, b]) => b - a > 1e-3) : [[-sv, sv]];
        if (!cut) neu([pt(-sv, tv, ze), pt(sv, tv, ze), pt(sv, 0, fz), pt(-sv, 0, fz)], 'dach', n, details);
        else {
          neu([pt(-sv, seite, k.traufe), pt(sv, seite, k.traufe), pt(sv, 0, fz), pt(-sv, 0, fz)], 'dach', n, details, [pt(-sv, seite, k.traufe), pt(-sv, 0, fz), pt(sv, 0, fz), pt(sv, seite, k.traufe)]);
          // Der Streifen greift 0.15 m in die Dachfläche: sonst bliebe die Mauerkrone als Strich darin stehen.
          const ti = seite * (1 - 0.3 / k.tiefe), zi = k.traufe + (0.15 * h) / t;
          for (const [a, b] of stuecke) neu([pt(a, tv, ze), pt(b, tv, ze), pt(b, ti, zi), pt(a, ti, zi)], 'dach', n, [], [a === -sv ? pt(a, ti, zi) : pt(a, seite, k.traufe), pt(a, tv, ze), pt(b, tv, ze), b === sv ? pt(b, ti, zi) : pt(b, seite, k.traufe)]);
        }
        for (const [a, b] of stuecke) neu([pt(a, tv, ze - RINNE), pt(b, tv, ze - RINNE), pt(b, tv, ze), pt(a, tv, ze)], 'rinne', aussen);
        for (const e of [-1, 1]) neu([pt(e * sv, tv, ze - ORTGANG), pt(e * sv, 0, fz - ORTGANG), pt(e * sv, 0, fz), pt(e * sv, tv, ze)], 'ortgang', [e * ax[0], e * ax[1], 0]);
      };
      if (k.art !== 'nachbar' && !k.anschluss && !koerper.some(x => x.anschluss)) { mitVorsprung(-1, lukarnen('l-', -1, -1, 1)); mitVorsprung(1, lukarnen('l+', 1, sE, -1)); }
      else { dachSeite(-1, 'l-', lukarnen('l-', -1, -1, 1)); dachSeite(1, 'l+', lukarnen('l+', 1, sE, -1)); }
      // Balkone und Terrassen aus dem Grundriss: Platte, darunter im Erdgeschoss die Mauer bis auf das Gelände, Geländer ab 1 m Höhe.
      if (k.plan) {
        const P = k.plan;
        const ort = (x: number, y: number): Punkt => { const q = P.welt(x, y); return [q[0] - u0[0], q[1] - u0[1]]; };
        const block = (r: { x0: number; y0: number; x1: number; y1: number }, z1: number, dicke: number | null, haus: string | null, gelaender: boolean) => {
          const e = [ort(r.x0, r.y0), ort(r.x1, r.y0), ort(r.x1, r.y1), ort(r.x0, r.y1)], seite = ['fuge', 'ende', 'garten', 'anfang'];
          const mi: Punkt = [(e[0][0] + e[2][0]) / 2, (e[0][1] + e[2][1]) / 2], zo = z1 + bk;
          const unten = (q: Punkt) => (dicke != null ? zo - dicke : Math.min(zo - 0.05, bodenZ([q[0] + u0[0], q[1] + u0[1]])));
          neu(e.map(q => [...q, zo] as P3), 'platte', [0, 0, 1]);
          for (let i = 0; i < 4; i++) {
            if (seite[i] === haus) continue;
            const a = e[i], b = e[(i + 1) % 4], nx = (a[0] + b[0]) / 2 - mi[0], ny = (a[1] + b[1]) / 2 - mi[1], nl = Math.hypot(nx, ny), n: P3 = [nx / nl, ny / nl, 0];
            neu([[...a, unten(a)], [...b, unten(b)], [...b, zo], [...a, zo]], 'platte', n);
            if (gelaender) neu([[...a, zo], [...b, zo], [...b, zo + 1], [...a, zo + 1]], 'gelaender', n);
          }
        };
        for (const p of P.plaetze) {
          const amHaus = p.seite === 'garten' ? 'fuge' : p.seite === 'anfang' ? 'ende' : 'anfang', eg = p.geschoss === 0;
          const tief = gel ? Math.max(0, ...[[p.r.x0, p.r.y0], [p.r.x1, p.r.y0], [p.r.x1, p.r.y1], [p.r.x0, p.r.y1]].map(([x, y]) => p.z + bk - bodenZ(P.welt(x, y)))) : p.z;
          block(p.r, p.z, eg ? null : 0.2, amHaus, !eg || tief >= 1);
          const st = eg ? gartenstufen(p, tief, P.L) : null;
          st?.tritte.forEach((r, i) => block(r, p.z - ((i + 1) * tief) / (st.tritte.length + 1), null, null, false));
        }
      }
      // Kamin am Bestand: auf zwei Dritteln der Länge, neben dem First, 0.50 m darüber.
      if (k.art === 'bestand') {
        // Ganz auf einer Dachseite (konvexe Flächen für den Maler), Unterkante auf der Dachfläche.
        const c = FASSADE.kamin, sm = 1 / 3, ds = c / k.laenge, t0 = 0.12, t1 = t0 + (2 * c) / k.tiefe;
        const zt = fz + 0.5, zb = (t: number) => fz - h * Math.abs(t);
        neu([pt(sm - ds, t0, zb(t0)), pt(sm + ds, t0, zb(t0)), pt(sm + ds, t0, zt), pt(sm - ds, t0, zt)], 'kamin', nAy);
        neu([pt(sm + ds, t1, zb(t1)), pt(sm - ds, t1, zb(t1)), pt(sm - ds, t1, zt), pt(sm + ds, t1, zt)], 'kamin', ay);
        neu([pt(sm + ds, t0, zb(t0)), pt(sm + ds, t1, zb(t1)), pt(sm + ds, t1, zt), pt(sm + ds, t0, zt)], 'kamin', ax);
        neu([pt(sm - ds, t1, zb(t1)), pt(sm - ds, t0, zb(t0)), pt(sm - ds, t0, zt), pt(sm - ds, t1, zt)], 'kamin', nAx);
        neu([pt(sm - ds, t0, zt), pt(sm + ds, t0, zt), pt(sm + ds, t1, zt), pt(sm - ds, t1, zt)], 'kamin', [0, 0, 1]);
      }
    }
  }
  // Maler: Fernes zuerst; der Boden immer zuunterst. Nach der mittleren Tiefe allein schob sich die Dachfläche
  // eines langen Flügels über das Dach des Hauses davor (Stäfa, Blick von Nordosten): darum entscheidet für jedes
  // Paar sich überdeckender Flächen die Tiefe an einem Punkt, den beide decken (topologisch sortiert).
  roh.sort((x, y) => x.tiefe - y.tiefe);
  const boden = roh.filter(f => f.ebene), koerperF = roh.filter(f => !f.ebene);
  // Eine Wand, die unten dem Gelände folgt, ist nicht konvex: für die Überdeckung zählt ihre Hülle.
  const flaechen2d = koerperF.map(f => { const ps = f.p.map(proj); return ps.length > 4 ? huelle(ps) : ps; });
  const nah = (f: (typeof roh)[number], q: Punkt): number | null => {
    // Punkt der Fläche, der auf q abgebildet wird: X = q0·r − q1·up + λ·d; grösseres λ liegt näher.
    // Ebene nach Newell: mit dem Fuss auf dem Gelände liegen die ersten drei Ecken oft auf einer Geraden.
    const n: P3 = [0, 0, 0];
    for (let i = 0; i < f.p.length; i++) {
      const c = f.p[i], nx = f.p[(i + 1) % f.p.length];
      n[0] += (c[1] - nx[1]) * (c[2] + nx[2]); n[1] += (c[2] - nx[2]) * (c[0] + nx[0]); n[2] += (c[0] - nx[0]) * (c[1] + nx[1]);
    }
    const a0 = f.p[0];
    const nd = dot(n, d);
    if (Math.abs(nd) < 1e-9 * (Math.hypot(...n) || 1)) return null;
    const X0: P3 = [q[0] * r[0] - q[1] * up[0], q[0] * r[1] - q[1] * up[1], q[0] * r[2] - q[1] * up[2]];
    return dot(n, [a0[0] - X0[0], a0[1] - X0[1], a0[2] - X0[2]]) / nd;
  };
  const kasten = flaechen2d.map(ps => [Math.min(...ps.map(p => p[0])), Math.min(...ps.map(p => p[1])), Math.max(...ps.map(p => p[0])), Math.max(...ps.map(p => p[1]))]);
  const vor: number[][] = koerperF.map(() => []);
  const grad = koerperF.map(() => 0);
  for (let i = 0; i < koerperF.length; i++) { const e = koerperF[i].auf; if (e) { const j = koerperF.indexOf(e as (typeof roh)[number]); if (j >= 0) { vor[j].push(i); grad[i]++; } } }
  for (let i = 0; i < koerperF.length; i++) for (let j = i + 1; j < koerperF.length; j++) {
    const A = kasten[i], B = kasten[j];
    if (A[2] <= B[0] + 1e-6 || B[2] <= A[0] + 1e-6 || A[3] <= B[1] + 1e-6 || B[3] <= A[1] + 1e-6) continue;
    const ueber = schnittKonvex(flaechen2d[i], flaechen2d[j]);
    if (ueber.length < 3 || Math.abs(ringFlaeche(ueber)) < 1e-4) continue;
    const m: Punkt = [ueber.reduce((s2, p) => s2 + p[0], 0) / ueber.length, ueber.reduce((s2, p) => s2 + p[1], 0) / ueber.length];
    const li = nah(koerperF[i], m), lj = nah(koerperF[j], m);
    if (li == null || lj == null || Math.abs(li - lj) < 1e-6) continue;
    // Teil und eigene Fläche: die Kante oben genügt (sonst doppelt gezählt).
    if (koerperF[i].auf === koerperF[j] || koerperF[j].auf === koerperF[i]) continue;
    const [fern, vorn] = li < lj ? [i, j] : [j, i];
    vor[fern].push(vorn); grad[vorn]++;
  }
  // Kahn; bei einem Kreis die fernste offene Fläche zuerst.
  const fertig: number[] = [], offen = new Set(koerperF.map((_, i) => i));
  while (offen.size) {
    let next = -1;
    for (const i of offen) if (grad[i] === 0) { next = i; break; }
    if (next < 0) next = Math.min(...offen);
    offen.delete(next); fertig.push(next);
    for (const k of vor[next]) grad[k]--;
  }
  roh.splice(0, roh.length, ...boden, ...fertig.map(i => koerperF[i]));
  // In der Ansicht (0°) liegt der Boden als Linie: dann zeigt er nichts.
  // Ein Teil, das man von der Kante sieht (Lukarne in der Giebelansicht), wäre nur ein Strich: weg damit.
  const flaechen: OrtsFlaeche[] = roh.filter(f => !(f.ebene && ansicht)).filter(f => !f.auf || Math.abs(ringFlaeche(f.p.map(proj))) > 0.01)
    .map(f => ({ punkte: f.p.map(proj), raum: f.p, art: f.art, koerper: f.koerper, ...(f.kanten ? { kanten: f.kanten.map(proj) } : {}) }));
  const gelaendeTeile: OrtsFlaeche[] = gel && !ansicht ? gelaendeFlaechen(gel, koerper, o, { u0, zNull, d, licht, proj, lokal }) : [];
  let gelaendeLinie: Punkt[] | undefined, gelaendeHinten: Punkt[] | undefined;
  if (gel && ansicht && koerper.length) {
    // Profil entlang der Ansicht: auf der Linie quer zum Blick durch die vorderste Ecke des Hauses.
    const dh: Punkt = [d[0] / Math.hypot(d[0], d[1]), d[1] / Math.hypot(d[0], d[1])];
    const ecken = koerper.flatMap(k => { const w = (k.richtung * Math.PI) / 180, c = Math.cos(w), s = Math.sin(w); return [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, y]) => [k.mitte[0] - u0[0] + (c * x * k.laenge - s * y * k.tiefe) / 2, k.mitte[1] - u0[1] + (s * x * k.laenge + c * y * k.tiefe) / 2] as Punkt); });
    const vorne = Math.max(...ecken.map(p => p[0] * dh[0] + p[1] * dh[1])), hinten = Math.min(...ecken.map(p => p[0] * dh[0] + p[1] * dh[1]));
    const quer = ecken.map(p => p[0] * r[0] + p[1] * r[1]);
    const von = Math.min(...quer) - ANSICHT_RAND, bis = Math.max(...quer) + ANSICHT_RAND;
    const n = Math.ceil((bis - von) / 0.5);
    const bei = (x: number, t: number) => bodenZ([u0[0] + r[0] * x + dh[0] * t, u0[1] + r[1] * x + dh[1] * t]);
    const stellen = Array.from({ length: n + 1 }, (_, i) => von + ((bis - von) * i) / n);
    gelaendeLinie = stellen.map(x => [x, -bei(x, vorne)] as Punkt);
    // Dahinter, bis zur Rückseite des Hauses: steigt das Gelände von vorn zum Haus an, sieht man es zwischen der
    // vorderen Linie und dem Fuss der Wand (Bergstrasse 12, Ansicht Süd: sonst schwebte der Bestand).
    const tiefen = Array.from({ length: Math.ceil((vorne - hinten) / 0.5) + 1 }, (_, i) => Math.min(vorne, hinten + i * 0.5));
    gelaendeHinten = stellen.map(x => [x, -Math.max(...tiefen.map(t => bei(x, t)))] as Punkt);
  }
  const alle = [...gelaendeTeile, ...flaechen];
  const xs = [...alle.flatMap(f => f.punkte.map(p => p[0])), ...(gelaendeLinie ?? []).map(p => p[0])];
  const ys = [...alle.flatMap(f => f.punkte.map(p => p[1])), ...(gelaendeHinten ?? []).map(p => p[1]), ...(gelaendeLinie ?? []).map(p => p[1] + ERDREICH)];
  return { flaechen: alle, rahmen: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], ...(gelaendeLinie ? { gelaendeLinie, gelaendeHinten } : {}) };
}

/** Wie tief das Erdreich unter der Geländelinie der Ansicht gezeichnet ist, Meter. */
export const ERDREICH = 1.2;

/** Abstand der Höhenlinien im Modell, Meter. */
export const HOEHENLINIE_M = 1;

/**
 * Das Gelände der Axonometrie als glatte Scholle, wie bei den Neubauten (axonometrie.ts): die Schnittkanten zum
 * Betrachter, die Oberfläche, darauf die Parzelle, die Fussabdrücke und die Höhenlinien auf ganzen Metern über Meer.
 * Bis zum 24. Dezember lag es in Platten von 1 m: jede Wand sprang an der Höhenlinie als Zacken.
 */
export function gelaendeFlaechen(gel: GelaendeRaster, koerper: Pick<Koerper3d, 'mitte' | 'laenge' | 'tiefe'>[], o: { parzelle?: Punkt[]; fussabdruecke?: Punkt[][] }, z: { u0: Punkt; zNull: number; d: P3; licht: P3; proj: (p: P3) => Punkt; lokal: (p: Punkt, z?: number) => P3 }, R = GELAENDE_RAND): OrtsFlaeche[] {
  const pts = [
    ...koerper.flatMap(k => { const h = Math.hypot(k.laenge, k.tiefe) / 2; return [[k.mitte[0] - h, k.mitte[1] - h], [k.mitte[0] + h, k.mitte[1] + h]] as Punkt[]; }),
    ...(o.parzelle ?? []), ...(o.fussabdruecke ?? []).flat(),
  ];
  if (!pts.length) return [];
  const r = ausschnitt(gel, [Math.min(...pts.map(p => p[0])) - R, Math.min(...pts.map(p => p[1])) - R, Math.max(...pts.map(p => p[0])) + R, Math.max(...pts.map(p => p[1])) + R]);
  const x1 = r.x0 + (r.nx - 1) * r.schritt, y1 = r.y0 + (r.ny - 1) * r.schritt, tief = Math.min(...r.z) - 1.5 - z.zNull;
  const auf = (p: Punkt) => z.proj(z.lokal(p, hoeheIm(r, p) - z.zNull));
  /** Eine Linie auf dem Gelände, alle 1 m ein Punkt. */
  const dicht = (ring: Punkt[], zu = true): Punkt[] => ring.flatMap((a, i) => {
    if (!zu && i === ring.length - 1) return [a];
    const b = ring[(i + 1) % ring.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])));
    return Array.from({ length: n }, (_, k): Punkt => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  });
  const dot = (p: P3, q: P3) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const out: OrtsFlaeche[] = [];
  const e: Punkt[] = [[r.x0, r.y0], [x1, r.y0], [x1, y1], [r.x0, y1]];
  e.forEach((a, i) => {
    const b = e[(i + 1) % 4], n: P3 = [[0, -1, 0], [1, 0, 0], [0, 1, 0], [-1, 0, 0]][i] as P3;
    if (dot(n, z.d) <= 1e-6) return;
    out.push({ punkte: [...dicht([a, b], false).map(auf), z.proj(z.lokal(b, tief)), z.proj(z.lokal(a, tief))], art: dot(n, z.licht) < 0.15 ? 'gelaendeKanteSchatten' : 'gelaendeKante', koerper: 'gelaende' });
  });
  out.push({ punkte: dicht(e).map(auf), art: 'gelaende', koerper: 'gelaende' });
  if (o.parzelle) out.push({ punkte: dicht(o.parzelle).map(auf), art: 'grund', koerper: 'parzelle' });
  for (const f of o.fussabdruecke ?? []) out.push({ punkte: dicht(f).map(auf), art: 'fussabdruck', koerper: 'umgebung' });
  const amRand = (p: Punkt, q: Punkt) => [[0, r.x0], [0, x1], [1, r.y0], [1, y1]].some(([k, w]) => Math.abs(p[k] - w) < 1e-6 && Math.abs(q[k] - w) < 1e-6);
  for (let L = Math.ceil(Math.min(...r.z) / HOEHENLINIE_M) * HOEHENLINIE_M; L <= Math.max(...r.z); L += HOEHENLINIE_M) for (const ring of stufenRinge(r, L)) {
    // Der Umriss schliesst am Rand der Scholle: dort ist keine Höhenlinie.
    const start = ring.findIndex((p, i) => amRand(p, ring[(i + 1) % ring.length]));
    const q = start < 0 ? [...ring, ring[0]] : [...ring.slice(start + 1), ...ring.slice(0, start + 1)];
    let zug: Punkt[] = [q[0]];
    // Was hinter einer Böschung liegt, sieht man nicht: der Strahl zum Betrachter trifft auf Gelände.
    const sicht = (p: Punkt) => { for (let l = 1; l <= 24; l++) if (hoeheIm(r, [p[0] + z.d[0] * l, p[1] + z.d[1] * l]) > L + z.d[2] * l + 0.05) return false; return true; };
    const fertig = () => { if (zug.length > 2) out.push({ punkte: zug.map(p => z.proj(z.lokal(p, L - z.zNull))), art: 'hoehenlinie', koerper: 'gelaende', stufe: L }); };
    for (let i = 1; i < q.length; i++) { if (amRand(q[i - 1], q[i]) || !sicht(q[i])) { fertig(); zug = [q[i]]; } else zug.push(q[i]); }
    fertig();
  }
  return out;
}

import type { BestandAnbau } from './bestand-anbau';
import { achsenWinkel, dachformSchaetzen, type Dachform, type GemessenesGebaeude } from './umgebung';
import type { Kernzone } from './schutz';
import type { Lage } from './typen';

/** Nachbarn im Modell bis zu diesem Abstand von der Parzellenmitte, Meter. */
export const MODELL_RADIUS = 60;

/** Weicht die Neigung aus Traufe und First mehr als so viele Grad von der gemessenen ab, gilt die Traufe nicht. Annahme. */
export const NEIGUNG_TOLERANZ = 10;

/**
 * Ein gemessenes Gebäude (swissBUILDINGS3D, umgebung.ts) als Körper: Rechteck aus dem Umriss der Vermessung,
 * First = DACH_MAX, Dachform aus den Dachflächen geschätzt (dachformSchaetzen, Annahme). Gemischte Dächer zählen
 * nach dem grösseren Teil (flach oder geneigt). Die Traufe ist DACH_MIN, der tiefste Punkt des Dachs; liegt der an
 * einem Schleppdach oder Vorbau, ergäbe er eine viel zu steile Fläche (Stäfa, EGID 76960: Traufe 2.0 m, First
 * 13.7 m bei 30 bis 40°). Weicht die Neigung daraus mehr als NEIGUNG_TOLERANZ von der gemessenen ab, gilt
 * First − tan(Neigung) × halbe Tiefe (Pultdach: ganze Tiefe). Ein Flachdach liegt auf der mittleren Höhe seiner
 * flachen Flächen, wo sie gemessen ist, sonst auf DACH_MIN. Der First liegt quer zur grössten Dachfläche.
 */
export function gemessenerKoerper(ring: Punkt[], art: Koerper3d['art'], g: GemessenesGebaeude): (Koerper3d & { form: Exclude<Dachform, 'gemischt'> }) | null {
  if (g.gelaende == null || g.first == null) return null;
  const k = koerperAus(ring, art, 0, null, 'gemessen');
  const total = g.dach.reduce((x, d) => x + d.flaeche, 0);
  const flache = g.dach.filter(d => d.azimut === null || d.neigung <= 5);
  const geneigt = g.dach.filter(d => d.azimut !== null && d.neigung > 5);
  const flach = flache.reduce((x, d) => x + d.flaeche, 0);
  let sch = dachformSchaetzen(g.dach, k.richtung);
  if (sch.form === 'gemischt') sch = flach >= total / 2 ? { ...sch, form: 'Flachdach', neigung: null, firstRichtung: null } : dachformSchaetzen(geneigt, k.richtung);
  const first = g.first - g.gelaende, tiefst = (g.traufe ?? g.first) - g.gelaende;
  // Traufe und First zählen vom Gelände der Messung: im Mittel der Ecken (geprüft in gelaende-raster.test.ts).
  k.basis = g.gelaende;
  if (sch.form === 'Flachdach' || sch.neigung === null || first - tiefst < 0.3) {
    const mitHoehe = flache.filter(d => d.hoehe != null);
    const fl = mitHoehe.reduce((x, d) => x + d.flaeche, 0);
    const z = fl > 0 ? mitHoehe.reduce((x, d) => x + d.hoehe! * d.flaeche, 0) / fl - g.gelaende : tiefst;
    return { ...k, traufe: Math.max(0.5, z), first: null, form: 'Flachdach' };
  }
  const tan = Math.tan((sch.neigung * Math.PI) / 180);
  let { laenge, tiefe, richtung } = k;
  const quer = () => { [laenge, tiefe] = [tiefe, laenge]; richtung += 90; };
  if (sch.form === 'Satteldach' && sch.firstRichtung !== null && achsenWinkel(sch.firstRichtung, richtung) > 45) quer();
  let dach: Koerper3d['dach'];
  if (sch.form === 'Pultdach') {
    // Die grösste Fläche schaut zur Traufe (−t): ay = Ausrichtung + 180°, also Länge längs Ausrichtung + 90°.
    const az = geneigt.reduce((a, b) => (b.flaeche > a.flaeche ? b : a)).azimut!;
    if (achsenWinkel(az + 90, richtung) > 45) quer();
    const w = ((richtung - (az + 90)) % 360 + 360) % 360;
    if (w > 90 && w < 270) richtung += 180;
    dach = 'pult';
  } else if (sch.form === 'Walmdach') dach = 'walm';
  const lauf = dach === 'pult' ? tiefe : tiefe / 2;
  const steil = (Math.atan((first - tiefst) / lauf) * 180) / Math.PI;
  const traufe = Math.abs(steil - sch.neigung) > NEIGUNG_TOLERANZ ? Math.max(tiefst, first - tan * lauf) : tiefst;
  return { ...k, laenge, tiefe, richtung: ((richtung % 360) + 360) % 360, traufe: Math.max(0.5, traufe), first, ...(dach ? { dach } : {}), form: sch.form as Exclude<Dachform, 'gemischt'> /* nur geneigte Flächen: nie gemischt */ };
}

/**
 * Das Modell für ein bezeichnetes Gebäude: Bestand, Anbau (bestand-anbau.ts), Nachbarn. `gemessen`: Gebäude aus
 * swissBUILDINGS3D (umgebung.ts) mit Traufe und First; ohne sie hat nur der Bestand eine Höhe (Register, Annahme).
 */
export function ortsmodellBestand(o: { lage: Lage; kern: Kernzone; anbau: BestandAnbau; neigung: number; hoeheAnbau: number; gemessen?: GemessenesGebaeude[] | null; /** swissALTI3D (gelaende-raster.ts): dann steht jedes Haus auf seiner Höhe. */ gelaende?: GelaendeRaster | null }): { koerper: Koerper3d[]; fussabdruecke: Punkt[][]; annahmen: string[] } {
  const { lage } = o;
  const annahmen: string[] = [];
  const gem = new Map((o.gemessen ?? []).filter(g => g.egid != null).map(g => [g.egid!, g]));
  // Ohne EGID in den Kacheln (Lachen SZ) oder in der Vermessung: das gemessene Gebäude, dessen Dachmitte im Umriss liegt.
  const genutzt = new Set<GemessenesGebaeude>();
  const imRing = (r: Punkt[], p: Punkt) => { let innen = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) innen = !innen; } return innen; };
  const messungFuer = (b: { egid: number | null; umriss: Punkt[][][] }): GemessenesGebaeude | null => {
    const g = (b.egid != null ? gem.get(b.egid) : undefined) ?? (o.gemessen ?? []).find(x => !genutzt.has(x) && (x.egid == null || b.egid == null) && imRing(b.umriss[0][0], x.mitte));
    if (g) genutzt.add(g);
    return g ?? null;
  };
  const formen: Record<string, number> = {};
  const pRing = lage.parzelle.umriss[0][0];
  const n = pRing.length;
  const pm: Punkt = [pRing.reduce((s, p) => s + p[0], 0) / n, pRing.reduce((s, p) => s + p[1], 0) / n];
  const koerper: Koerper3d[] = [];
  const fussabdruecke: Punkt[][] = [];
  const gebaeude = lage.boden.filter(b => b.art === 'gebaeude');
  // Der Bestand: das Gebäude mit dem grössten Teil auf der Parzelle (wie bestandUmriss).
  const auf = gebaeude.map(b => ({ b, f: flaecheMass(gemeinsam(lage.parzelle.umriss, b.umriss)) })).filter(x => x.f > 5).sort((x, y) => y.f - x.f).map(x => x.b);
  const haupt = auf[0];
  if (haupt) {
    const g = messungFuer(haupt);
    const m = g ? gemessenerKoerper(haupt.umriss[0][0], 'bestand', g) : null;
    if (m) { const { form: _f, ...k } = m; koerper.push(k); }
    else {
      const gs = o.kern.bestand?.geschosse ?? 2;
      const k = koerperAus(haupt.umriss[0][0], 'bestand', gs * GESCHOSS_M, null, 'annahme');
      k.first = firstAus(k.traufe, k.tiefe, o.neigung);
      // Ohne Messung: Boden im Mittel des Geländes an den Ecken, wie swissBUILDINGS3D ihn führt.
      if (o.gelaende) k.basis = eckenMittel(o.gelaende, k);
      koerper.push(k);
      annahmen.push(`Bestand: ${gs} Geschosse (Gebäuderegister) × ${GESCHOSS_M.toFixed(2)} m, Satteldach ${o.neigung}°; nicht gemessen.`);
    }
  }
  // Der Anbau trägt die Geschosse, die die Rechnung zählt (bestand-anbau.ts): Traufe daraus, nie über dem Bestand.
  const b0 = koerper.find(k => k.art === 'bestand');
  const an = o.anbau.anbau;
  const tr = an.traufe;
  // Anbau und Treppenhaus auf dem Boden des Bestands: das Treppenhaus in der Fuge erschliesst beide Häuser.
  const basis = b0?.basis != null ? { basis: b0.basis } : {};
  for (const t of an.teile) {
    if (t.art === 'treppenhaus') { koerper.push({ art: 'treppenhaus', mitte: t.mitte, laenge: t.laenge, tiefe: t.tiefe, richtung: t.richtung, traufe: t.traufe ?? b0?.traufe ?? tr, first: null, hoehe: 'annahme', eingang: t.eingang ?? null, ...basis }); continue; }
    koerper.push({ art: 'anbau', mitte: t.mitte, laenge: t.laenge, tiefe: t.tiefe, richtung: t.richtung, traufe: tr, first: firstAus(tr, t.tiefe, o.neigung), hoehe: 'annahme', ...(an.plan ? { plan: an.plan } : {}), ...basis });
  }
  let ohneHoehe = 0;
  for (const b of gebaeude) {
    if (b === haupt) continue;
    const ring = b.umriss[0][0];
    if (Math.hypot(ring[0][0] - pm[0], ring[0][1] - pm[1]) > MODELL_RADIUS) continue;
    const g = messungFuer(b);
    const m = g ? gemessenerKoerper(ring, 'nachbar', g) : null;
    if (m && m.traufe > 1) { const { form, ...k } = m; koerper.push(k); formen[form] = (formen[form] ?? 0) + 1; }
    else { fussabdruecke.push(ring); ohneHoehe++; }
  }
  if (an.teile.length) {
    const [fa] = an.teile;
    const nachbarn = Object.values(formen).reduce((x, n) => x + n, 0);
    const wieBestand = b0?.hoehe === 'gemessen' && b0.first != null && !b0.dach ? 'Satteldach wie am Bestand' : 'Satteldach (Annahme)';
    const dach = nachbarn
      ? `${wieBestand}, Neigung ${o.neigung}° (Annahme); die gemessenen Nachbarn im Modell sind gemischt: ${dachListe(formen)}`
      : `Satteldach ${o.neigung}° (Annahme, die Dächer der Nachbarn sind nicht gemessen)`;
    annahmen.push(`Anbau im ${an.seite}: ${fa.laenge.toFixed(1)} × ${fa.tiefe.toFixed(1)} m, ${an.vollgeschosse} Vollgeschosse und Dachraum, Traufe ${tr.toFixed(2)} m (zulässige Gebäudehöhe ${o.hoeheAnbau} m). ${dach}. Das Treppenhaus in der Fuge hat ein Flachdach: am Bestand unter dessen Traufe, über dem Podest am Anbau niedriger, damit auch dessen Traufe frei bleibt.`);
    annahmen.push('Fenster des Anbaus aus seinen Räumen (Wohnen, Zimmer, Bad); am Bestand sind Fenster und Lukarnen ein Schema, weil seine Räume nicht bekannt sind.');
  }
  const mitHoehe = Object.values(formen).reduce((x, n) => x + n, 0);
  if (mitHoehe) {
    annahmen.push(`${mitHoehe} ${mitHoehe === 1 ? 'Nachbar' : 'Nachbarn'} mit Höhe und Dach aus swissBUILDINGS3D (${dachListe(formen)}); die Dachform ist aus den Dachflächen geschätzt, der Körper ist das Rechteck um den Umriss der Vermessung.`);
  }
  if (ohneHoehe) annahmen.push(`${ohneHoehe} Gebäude ohne gemessene Höhe nur als Fussabdruck.`);
  if (o.gelaende && b0?.basis != null) annahmen.push(gelaendeSatz(o.gelaende, koerper, pm));
  return { koerper, fussabdruecke, annahmen };
}

/** «5 Satteldach, 5 Walmdach, …»: gezählt, was im Modell steht. */
const dachListe = (formen: Record<string, number>) => (['Satteldach', 'Walmdach', 'Pultdach', 'Flachdach'] as const).filter(f => formen[f]).map(f => `${formen[f]} ${f}`).join(', ');

/** Gelände im Mittel der vier Ecken eines Körpers, m ü. M. */
export function eckenMittel(r: GelaendeRaster, k: Pick<Koerper3d, 'mitte' | 'laenge' | 'tiefe' | 'richtung'>): number {
  return eckenVon(k).reduce((s, p) => s + hoeheIm(r, p), 0) / 4;
}

function eckenVon(k: Pick<Koerper3d, 'mitte' | 'laenge' | 'tiefe' | 'richtung'>): Punkt[] {
  const w = (k.richtung * Math.PI) / 180, c = Math.cos(w), s = Math.sin(w);
  return [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([x, y]) => [k.mitte[0] + (c * x * k.laenge - s * y * k.tiefe) / 2, k.mitte[1] + (s * x * k.laenge + c * y * k.tiefe) / 2] as Punkt);
}

/** Radius, über den der Hang gemessen wird, Meter: das Haus und sein Garten, nicht der ganze Hang. Annahme. */
export const HANG_RADIUS = 30;

/** Der Satz zum Gelände: Quelle, Hang, Boden des Hauses und wie hoch der Sockel talseitig wird. */
export function gelaendeSatz(r: GelaendeRaster, koerper: Koerper3d[], mitte: Punkt): string {
  const hang = hangIm(r, mitte, HANG_RADIUS);
  const haus = koerper.filter(k => k.art !== 'nachbar');
  const b = haus[0]?.basis ?? 0;
  const zs = haus.flatMap(eckenVon).map(p => hoeheIm(r, p));
  const sockel = (z: number) => (Math.max(FASSADE.sockel, b + FASSADE.sockel - z)).toFixed(2);
  return `Gelände: swissALTI3D (Höhendienst des Bundes), Raster ${r.schritt} m, im Modell mit Höhenlinien alle ${HOEHENLINIE_M} m; `
    + `Hang ${hang.prozent.toFixed(1)} % nach ${hang.richtung} (Ebene über ${HANG_RADIUS} m um die Parzelle). `
    + `Bestand, Anbau und Treppenhaus auf ${b.toFixed(2)} m ü. M. (Gelände am Bestand im Mittel seiner Ecken); `
    + `der Sockel folgt dem Gelände: ${sockel(Math.max(...zs))} m bergseitig bis ${sockel(Math.min(...zs))} m talseitig.`;
}

/**
 * Ansichten wie ein Architekt sie zeichnet: streng senkrecht auf die Fassaden des Bestands, nicht nach der
 * Himmelsrichtung. Steht das Haus schräg zum Netz, zeigte eine Ansicht «West» sonst Seitenwände und Dachflächen
 * schräg verkürzt (Jury 24. Dezember, Stäfa): so ist kein Dach eindeutig auf seinen Mauern.
 * Liefert alle vier Seiten: zuerst Giebel (Dreieck) und Traufe (Rechteck mit Dachband) gegen Süden und Westen, dann die
 * beiden Rückseiten, benannt nach der nächsten Himmelsrichtung, aus der man blickt.
 */
export function ansichtsBlicke(k: Pick<Koerper3d, 'richtung'>): { titel: string; azimut: number }[] {
  const norm = (g: number) => ((g % 360) + 360) % 360;
  // azimut zeigt vom Ort zum Betrachter (0 = Osten, 90 = Norden), wie in ortsmodell().
  const naeher = (a: number, b: number, ziel: number) => {
    const ab = (x: number) => Math.min(Math.abs(norm(x) - ziel), 360 - Math.abs(norm(x) - ziel));
    return ab(a) <= ab(b) ? norm(a) : norm(b);
  };
  const giebel = naeher(k.richtung, k.richtung + 180, 225);
  const traufe = naeher(k.richtung + 90, k.richtung - 90, 225);
  const namen = ['Ost', 'Nordost', 'Nord', 'Nordwest', 'West', 'Südwest', 'Süd', 'Südost'];
  const name = (a: number) => namen[Math.round(norm(a) / 45) % 8];
  return [[giebel, 'Giebel'], [traufe, 'Traufe'], [norm(giebel + 180), 'Giebel'], [norm(traufe + 180), 'Traufe']]
    .map(([a, art]) => ({ titel: `Ansicht ${name(a as number)} (${art})`, azimut: a as number }));
}

/**
 * Von wo sieht man das Projekt neben den Nachbarn? Bis zum 24. Dezember fest von Südwesten; in Stäfa verdeckte dort ein
 * Nachbarhaus die untere Hälfte des Anbaus. Gezählt wird, wie viele Punkte auf Mauern und Dächern des Projekts hinter
 * einem Nachbarn liegen; es gilt die Richtung mit den wenigsten, bei Gleichstand die nächste bei Südwesten.
 */
export function freierBlick(koerper: Koerper3d[], hoehen = [30, 38]): { azimut: number; hoehe: number; verdeckt: number } {
  const haus = koerper.filter(k => k.art !== 'nachbar'), nachbarn = koerper.filter(k => k.art === 'nachbar');
  const lokal = (k: Koerper3d, p: [number, number, number]) => { const w = (k.richtung * Math.PI) / 180, dx = p[0] - k.mitte[0], dy = p[1] - k.mitte[1]; return [dx * Math.cos(w) + dy * Math.sin(w), -dx * Math.sin(w) + dy * Math.cos(w)]; };
  const drin = (k: Koerper3d, p: [number, number, number]) => { const [s, t] = lokal(k, p); return Math.abs(s) < k.laenge / 2 && Math.abs(t) < k.tiefe / 2 && p[2] < (k.basis ?? 0) + (k.first ?? k.traufe) - (k.first != null ? (k.first - k.traufe) * (Math.abs(t) / (k.tiefe / 2)) : 0); };
  let best = { azimut: 225, hoehe: hoehen[0], verdeckt: Infinity }, wert = Infinity;
  for (const hoehe of hoehen) for (let i = 0; i < 24; i++) {
    const azimut = (225 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 15 + 360) % 360, a = (azimut * Math.PI) / 180, e = (hoehe * Math.PI) / 180;
    let zu = 0, alle = 0;
    for (const k of haus) {
      const w = (k.richtung * Math.PI) / 180;
      const punkte = [-1, 0, 1].flatMap(s => [-1, 0, 1].flatMap(t => [0.1, 0.5, 1].map((z): [number, number, number] => [k.mitte[0] + (Math.cos(w) * s * k.laenge - Math.sin(w) * t * k.tiefe) / 2, k.mitte[1] + (Math.sin(w) * s * k.laenge + Math.cos(w) * t * k.tiefe) / 2, (k.basis ?? 0) + z * k.traufe])));
      for (const x of k.plan?.plaetze ?? []) for (const [u, v] of [[x.r.x0, x.r.y0], [x.r.x1, x.r.y0], [x.r.x1, x.r.y1], [x.r.x0, x.r.y1]]) punkte.push([...k.plan!.welt(u, v), (k.basis ?? 0) + x.z]);
      for (const q of punkte) {
        alle++;
        for (let l = 1; l < 45; l += 0.75) if (nachbarn.some(n => drin(n, [q[0] + Math.cos(a) * l, q[1] + Math.sin(a) * l, q[2] + Math.tan(e) * l]))) { zu++; break; }
      }
    }
    const v = zu / Math.max(1, alle), m = v + i * 1e-4 + (hoehe - hoehen[0]) * 1e-3;
    if (m < wert - 1e-9) { wert = m; best = { azimut, hoehe, verdeckt: v }; }
  }
  return best;
}
