/**
 * Geometrie der Rechtsprüfung (rechtspruefung.ts, regelpruefung.ts): Masse, Ringe, Strecken und Umrisse des gezeichneten Hauses, mit eigener
 * Rechnung. Nichts davon kommt aus dem Baufeld oder der Suche. Eigene Datei, damit beide Prüfungen sie lesen, ohne sich gegenseitig einzubinden.
 */
import type { Punkt } from './geometrie';
import type { Baurecht, Lage, Variante } from './typen';
import { achsen } from './projekt';
import type { Bauprojekt, Haus } from './projekt/typen';

export type RechtRegel = 'Ausnützung' | 'Baumasse' | 'Familienbonus' | 'Wohnanteil' | 'Grenzabstand' | 'Gebäudeabstand' | 'Höhe über Boden' | 'Firsthöhe' | 'Baubereich' | 'Untergeschoss' | 'Abgrabung' | 'Erdgeschossboden' | 'Überbauungsziffer' | 'Dach- oder Untergeschoss'
  | 'Dachneigung' | 'Dachaufbauten' | 'Treppenhaus im Attika' | 'Geschosse' | 'Gebäudelänge' | 'Strassenabstand' | 'Unterirdische Bauten' | 'Frei- und Grünfläche' | 'Spiel- und Erholungsfläche' | 'Wohnen im Untergeschoss';
export interface RechtMass {
  regel: RechtRegel;
  ist: number;
  soll: number;
  einheit: 'm²' | 'm³' | 'm' | '%' | '°' | 'Geschoss';
  /** Muss das Mass mindestens oder darf es höchstens so gross sein. */
  art: 'mindestens' | 'hoechstens';
  ok: boolean;
  /** «845 von 866 m²», mit dem, womit gerechnet ist. */
  satz: string;
  quelle: string;
  /** Der Erlass nennt kein Mass: gemessen ist gegen eine Annahme der Studie, sie sperrt nichts. */
  annahme?: true;
  /** Parzelle des Hauses nebenan und die kürzeste Strecke dorthin, wo ein Abstand gemessen ist. */
  nachbar?: string | null;
  strecke?: [Punkt, Punkt];
  /** Bei der Ausnützung: was jedes Geschoss dazu beiträgt, m²; zusammen `ist` (Nachweis im Bericht). */
  jeGeschoss?: { haus: number; geschoss: string; m2: number }[];
}

/** Zeichnungen und Umrisse sind auf wenige Zentimeter genau: so viel darf ein Abstand oder eine Höhe daneben liegen, Meter; Flächen und Volumen 0.5 %. */
export const RECHT_GENAU = { abstand: 0.08, hoehe: 0.05, anteil: 0.005 } as const;
export const KANTON = 3.5, FLACHDACH = 0.2, SCHRITT = 0.5;
export const de = (n: number, s = 0) => n.toLocaleString('de-CH', { minimumFractionDigits: s, maximumFractionDigits: s });
export const hypot = Math.hypot, GRAD = 180 / Math.PI;

// ---- eigene Geometrie: nur Ringe und Strecken
export const mass = (r: Punkt[]) => Math.abs(r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
export const links = (r: Punkt[]) => (r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) > 0 ? r : [...r].reverse());
/** Ecken eines Rings gegen den Uhrzeigersinn, ohne Doppelpunkte und Punkte auf der Geraden. */
export function ecken(r0: Punkt[]): Punkt[] {
  const r = links(r0).filter((p, i, a) => { const q = a[(i + a.length - 1) % a.length]; return hypot(p[0] - q[0], p[1] - q[1]) > 0.02; });
  return r.filter((p, i) => { const a = r[(i + r.length - 1) % r.length], b = r[(i + 1) % r.length], l = hypot(b[0] - a[0], b[1] - a[1]); return Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / (l || 1) > 0.02; });
}
export const drin = (r: Punkt[], p: Punkt) => { let d = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [a, b] = r[i], [c, e] = r[j]; if (b > p[1] !== e > p[1] && p[0] < ((c - a) * (p[1] - b)) / (e - b) + a) d = !d; } return d; };
/** Fläche innerhalb einer Wand der Dicke w, aus Fläche, Umfang und Ecken: je ausspringende Ecke einmal w² zu viel abgezogen, je einspringende einmal zu wenig. */
export function innenflaeche(r0: Punkt[], w: number): number {
  const r = ecken(r0); let umfang = 0, eck = 0;
  r.forEach((p, i) => {
    const a = r[(i + r.length - 1) % r.length], b = r[(i + 1) % r.length], u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]];
    umfang += hypot(v[0], v[1]); eck += Math.tan(Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]) / 2);
  });
  return Math.max(0, mass(r) - umfang * w + w * w * eck);
}
export interface Naechste { d: number; p: Punkt; q: Punkt }
export const fuss = (p: Punkt, a: Punkt, b: Punkt): Punkt => { const x = b[0] - a[0], y = b[1] - a[1], l = x * x + y * y, t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / l)) : 0; return [a[0] + t * x, a[1] + t * y]; };
/** Kürzeste Strecke zwischen zwei Ringen, die sich nicht schneiden. */
export function naechste(r: Punkt[], s: Punkt[]): Naechste {
  let best: Naechste = { d: Infinity, p: r[0], q: s[0] };
  const pruefe = (p: Punkt, q: Punkt) => { const d = hypot(p[0] - q[0], p[1] - q[1]); if (d < best.d) best = { d, p, q }; };
  r.forEach((p, i) => s.forEach((q, j) => { pruefe(p, fuss(p, q, s[(j + 1) % s.length])); pruefe(fuss(q, p, r[(i + 1) % r.length]), q); }));
  return best;
}
/** Kürzester Abstand rechtwinklig vor einer Fassade [a, b] mit Normale n bis zu einer Strecke [c, d]; unendlich, wo sie nicht davor liegt. */
export function davor(a: Punkt, b: Punkt, n: Punkt, c: Punkt, d: Punkt): number {
  const L = hypot(b[0] - a[0], b[1] - a[1]), t: Punkt = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
  const uv = (p: Punkt): Punkt => [(p[0] - a[0]) * t[0] + (p[1] - a[1]) * t[1], (p[0] - a[0]) * n[0] + (p[1] - a[1]) * n[1]];
  const [p, q] = [uv(c), uv(d)], lo = Math.max(0, Math.min(p[0], q[0])), hi = Math.min(L, Math.max(p[0], q[0]));
  if (hi - lo < 0.02) return Infinity;
  const v = (u: number) => (Math.abs(q[0] - p[0]) < 1e-9 ? Math.min(p[1], q[1]) : p[1] + ((q[1] - p[1]) * (u - p[0])) / (q[0] - p[0]));
  const w = [v(lo), v(hi)].filter(x => x > -0.05);
  return w.length ? Math.min(...w) : Infinity;
}

export type RechtHier = Baurecht & { kanton?: string };
export interface Fassade { a: Punkt; b: Punkt; n: Punkt; front: number; t: Punkt }
export interface Gebaeude { namen: string[]; haeuser: Haus[]; ringe: Punkt[][]; fassaden: Fassade[] }

/** Der äussere Umriss jedes Hauses, wie der Grundriss ihn zeichnet, im Landesnetz. */
export const umrisse = (h: Haus, art: 'voll' | 'attika' | 'unter'): { ring: Punkt[]; von: number; bis: number; neben: boolean; g: Haus['grundrisse'][number] }[] => {
  const { inLandesnetz } = achsen(h.koerper);
  return h.grundrisse.filter(g => g.geschoss.art === art).flatMap(g => g.aussen.map(v => ({ ring: v[0].map(inLandesnetz), von: g.geschoss.von, bis: g.geschoss.bis, neben: !!g.geschoss.nurNebenraeume, g })));
};

/** Häuser, die sich berühren, sind ein Gebäude: ihre Fassaden zählen zusammen, zwischen ihnen gilt kein Abstand. */
export function gebaeudeAus(p: Bauprojekt): Gebaeude[] {
  const einzeln = p.haeuser.map(h => { const v = umrisse(h, 'voll'); return { h, ring: ecken((v.find(x => x.g.geschoss.name === 'Erdgeschoss') ?? v[0]).ring) }; });
  const gruppen: (typeof einzeln)[] = [];
  for (const e of einzeln) {
    const zu = gruppen.filter(g => g.some(x => naechste(x.ring, e.ring).d < 0.1));
    const neu = [e, ...zu.flat()];
    for (const z of zu) gruppen.splice(gruppen.indexOf(z), 1);
    gruppen.push(neu);
  }
  return gruppen.map(g => {
    const ringe = g.map(x => x.ring), fassaden = ringe.flatMap((r, ri) => r.flatMap((a, i): Fassade[] => {
      const b = r[(i + 1) % r.length], L = hypot(b[0] - a[0], b[1] - a[1]), t: Punkt = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n: Punkt = [t[1], -t[0]];
      if (L < 0.3) return [];
      // An der Brandmauer zwischen zwei Teilen liegt keine Fassade; was daneben frei bleibt, ist eine (am Winkel fiel die ganze Längsseite weg, wenn der Trakt
      // mehr als die halbe deckt, und mit ihr ihr Abstand).
      const bei = (u: number, um = 0.05): Punkt => [a[0] + t[0] * u + n[0] * um, a[1] + t[1] * u + n[1] * um], andere = ringe.filter((_, qi) => qi !== ri);
      const schnitte = andere.flatMap(q => q.flatMap((c, k) => { const d = q[(k + 1) % q.length], sc = (c[0] - bei(0)[0]) * n[0] + (c[1] - bei(0)[1]) * n[1], sd = (d[0] - bei(0)[0]) * n[0] + (d[1] - bei(0)[1]) * n[1]; if ((sc > 0) === (sd > 0)) return []; const f = sc / (sc - sd), x: Punkt = [c[0] + (d[0] - c[0]) * f, c[1] + (d[1] - c[1]) * f]; return [(x[0] - a[0]) * t[0] + (x[1] - a[1]) * t[1]]; })).filter(u => u > 0 && u < L);
      const grenzen = [0, ...schnitte.sort((x, y) => x - y), L], frei: [number, number][] = [];
      for (let k = 0; k + 1 < grenzen.length; k++) { const [u, w] = [grenzen[k], grenzen[k + 1]]; if (w - u < 1e-6 || andere.some(q => drin(q, bei((u + w) / 2)))) continue; const l = frei[frei.length - 1]; if (l && Math.abs(l[1] - u) < 1e-6) l[1] = w; else frei.push([u, w]); }
      return frei.filter(([u, w]) => w - u >= 0.3).map(([u, w]): Fassade => ({ a: u ? bei(u, 0) : a, b: w < L ? bei(w, 0) : b, n, t, front: a[0] * n[0] + a[1] * n[1] }));
    }));
    return { namen: g.map(x => x.h.name), haeuser: g.map(x => x.h), ringe, fassaden };
  });
}

/** Gewachsener Boden an einem Punkt, m ü. M.: das Raster des Bundes, sonst die Ebene durch die gemessenen Höhen; null ohne beides. */
export function bodenHier(lage: Pick<Lage, 'gelaendeRaster' | 'gelaende'>, v: Variante): (p: Punkt) => number | null {
  const r = lage.gelaendeRaster ?? v.ort?.gelaende?.raster;
  if (r) return p => {
    const x = Math.min(r.nx - 1.0001, Math.max(0, (p[0] - r.x0) / r.schritt)), y = Math.min(r.ny - 1.0001, Math.max(0, (p[1] - r.y0) / r.schritt)), i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j;
    return (r.z[j * r.nx + i] * (1 - a) + r.z[j * r.nx + i + 1] * a) * (1 - b) + (r.z[(j + 1) * r.nx + i] * (1 - a) + r.z[(j + 1) * r.nx + i + 1] * a) * b;
  };
  const e = v.ort?.gelaende?.ebene;
  return e ? p => e.hoehe + e.steigung[0] * (p[0] - e.mitte[0]) + e.steigung[1] * (p[1] - e.mitte[1]) : () => null;
}

/** Abstand eines Punkts zu einem Rechteck, Meter; 0 darin. */
export const vorRechteck = (w: { mitte: Punkt; laenge: number; tiefe: number; richtung: number }, q: Punkt) => { const dx = q[0] - w.mitte[0], dy = q[1] - w.mitte[1], c = Math.cos(w.richtung), s = Math.sin(w.richtung); return hypot(Math.max(0, Math.abs(dx * c + dy * s) - w.laenge / 2), Math.max(0, Math.abs(dy * c - dx * s) - w.tiefe / 2)); };

/** Punkte am Umriss alle 0.5 m. */
export const rand = (r: Punkt[]) => r.flatMap((a, i) => { const b = r[(i + 1) % r.length], n = Math.max(1, Math.ceil(hypot(b[0] - a[0], b[1] - a[1]) / SCHRITT)); return Array.from({ length: n }, (_, k): Punkt => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]); });
