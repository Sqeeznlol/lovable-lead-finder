/**
 * Bausteine der Grundrisse in den Quartiererhaltungszonen der Stadt Zürich (huelle-q.ts): Räume, Türen, Masse, und das Messen
 * eines Geschosses in Streifen. Die Wohnungen setzt zeile-wohnung.ts, Treppenhäuser und Eingänge zeile-spaenner.ts, das ganze
 * Haus mit Fenstern, Balkonen und Prüfungen zeile.ts. Alle füllen den Umriss, den die Rechnung je Geschoss hat.
 */
import { flaecheMass, ringMass, vereint, type Flaeche, type Punkt } from '@/lib/architekt/geometrie';
import type { ZApparat } from './zeile-bad';
import type { Hoch } from './zeile-kopf';
import type { ZStiege } from './zeile-stiege';
import { hatTuer, NEBENRAEUME, resteFuellen, treppeZurGalerie, tuerenRichten, waendeSichern } from './zeile-rest';

export type ZRaumArt = 'wohnen' | 'zimmer' | 'bad' | 'dusche' | 'reduit' | 'diele' | 'entree' | 'treppenhaus' | 'lift' | 'zugang' | 'treppe' | 'velo' | 'laden' | 'hohl' | 'schacht';
export interface ZRaum {
  art: ZRaumArt; name: string;
  /** Lichter Umriss, ohne Wände. */
  umriss: Punkt[];
  m2: number;
  flaechenart: 'HNF' | 'NNF' | 'VF';
  /** Nummer der Wohnung im Geschoss; null: gehört dem Haus. */
  whg: number | null;
  /** Fläche in Nischen und Spalten unter 1.00 m Breite, m²: gezeichnet, in `m2` nicht enthalten (zeile-gang.ts). */
  spalt?: number;
  /** Nur `treppe`: Lauf, Richtung und Stufen, wie sie gesetzt ist (zeile-stiege.ts). */
  stiege?: ZStiege;
  /** Nur Bad, Dusche und WC am fertigen Haus: was darin steht (zeile-bad.ts). Die Zeichnung malt genau das. */
  apparate?: ZApparat[];
  /** Nur `treppe`, aus einem Zimmer geschnitten: dessen Umriss davor, falls sie wieder wegkommt. */
  vorher?: Punkt[];
}
/** Eine Tür in der Mitte ihrer Wand: von a nach b, das Blatt schlägt auf die Seite `auf` (+1: links von a nach b). */
export interface ZTuer { a: Punkt; b: Punkt; auf: 1 | -1; wand: number; ohneBlatt?: true }
export interface ZGrundriss { raeume: ZRaum[]; tueren: ZTuer[]; hnf: number; wohnungen: { zimmer: number; hnf: number }[] }

export const ZM = {
  leicht: 0.12, trenn: 0.25, kernwand: 0.2,
  zwischenpodest: 1.25, lift: 1.6, lauf: 1.2, auge: 0.2,
  zimmerTiefe: 2.45, zimmerM2: 10,
} as const;

/** Grösser soll ein Wohnen mit Küche nicht werden: darüber gehört die Fläche einem Zimmer oder einer weiteren Wohnung. Über dem zweiten Wert gibt es keinen Plan, m² (Annahme). */
export const WOHNEN_HOECHST = 50, WOHNEN_NIE = 60;

/** Treppe je Geschoss: gerade Zahl Steigungen in zwei gleichen Läufen, höchstens 17.5 cm; Auftritt nach dem Schrittmass 63 cm. */
export function treppe(hoehe: number): { steigungen: number; steigung: number; auftritt: number; lauf: number } {
  const n = 2 * Math.ceil(hoehe / 0.175 / 2 - 1e-9), s = hoehe / n, a = Math.max(0.28, Math.round((0.63 - 2 * s) * 200) / 200);
  return { steigungen: n, steigung: s, auftritt: a, lauf: (n / 2 - 1) * a };
}

/** Ein Ring, auf ein Rechteck beschnitten (Sutherland-Hodgman). */
export function beschneiden(ring: Punkt[], u0: number, v0: number, u1: number, v1: number): Punkt[] {
  let r = ring;
  const halb = (k: 0 | 1, w: number, gr: boolean) => {
    const drin = (p: Punkt) => (gr ? p[k] >= w - 1e-9 : p[k] <= w + 1e-9);
    const out: Punkt[] = [];
    for (let i = 0; i < r.length; i++) {
      const a = r[i], b = r[(i + 1) % r.length], da = drin(a), db = drin(b);
      if (da) out.push(a);
      if (da !== db) { const t = (w - a[k]) / (b[k] - a[k]); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    }
    r = out.filter((p, i) => { const q = out[(i + out.length - 1) % out.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-6; });
  };
  halb(0, u0, true); if (r.length) halb(0, u1, false); if (r.length) halb(1, v0, true); if (r.length) halb(1, v1, false);
  return r.length >= 3 ? r : [];
}
export const mass = (r: Punkt[]) => (r.length < 3 ? 0 : Math.abs(ringMass(r)));

/** Der innere Umriss eines Geschosses. */
export interface ZFeld { ring: Punkt[] }

const DU = 0.1;
/** Das Geschoss als Tiefe über der Fassade: für die Suche, die Tausende Teilungen vergleicht. */
export interface Tab { u0: number; n: number; lo: Float64Array; hi: Float64Array; uL: number; uR: number; m2: number; summen: Map<number, Map<number, { m: Float64Array; d: Float64Array }>>; /** Der zuletzt gefragte Streifen: meist kommt er gleich wieder. */ zuletzt?: { va: number; vb: number; s: { m: Float64Array; d: Float64Array } } }
export function tabelle(ring: Punkt[]): Tab {
  const us = ring.map(p => p[0]), uL = Math.min(...us), uR = Math.max(...us), n = Math.max(1, Math.round((uR - uL) / DU));
  const t: Tab = { u0: uL, n, lo: new Float64Array(n), hi: new Float64Array(n), uL, uR, m2: mass(ring), summen: new Map() };
  for (let i = 0; i < n; i++) {
    const u = uL + (i + 0.5) * DU;
    let lo = Infinity, hi = -Infinity;
    ring.forEach((a, k) => {
      const b = ring[(k + 1) % ring.length];
      if ((a[0] <= u) === (b[0] <= u)) return;
      const v = a[1] + ((b[1] - a[1]) * (u - a[0])) / (b[0] - a[0]);
      lo = Math.min(lo, v); hi = Math.max(hi, v);
    });
    t.lo[i] = lo; t.hi[i] = hi;
  }
  return t;
}
/**
 * Fläche und Länge mit genug Tiefe in einem Rechteck. Die Streifen (va, vb) sind wenige und kommen tausendfach wieder: je
 * Streifen einmal aufsummiert, danach zwei Zugriffe.
 */
export function messen(t: Tab, ua: number, ub: number, va: number, vb: number): { m2: number; tief: number } {
  let s = t.zuletzt && t.zuletzt.va === va && t.zuletzt.vb === vb ? t.zuletzt.s : undefined;
  if (!s) {
    let je = t.summen.get(va);
    if (!je) { je = new Map(); t.summen.set(va, je); }
    s = je.get(vb);
    if (!s) {
      s = { m: new Float64Array(t.n + 1), d: new Float64Array(t.n + 1) };
      for (let i = 0; i < t.n; i++) {
        const h = Math.min(t.hi[i], vb) - Math.max(t.lo[i], va);
        s.m[i + 1] = s.m[i] + (h > 0 ? h : 0);
        s.d[i + 1] = s.d[i] + (h >= ZM.zimmerTiefe ? 1 : 0);
      }
      je.set(vb, s);
    }
    t.zuletzt = { va, vb, s };
  }
  const i0 = Math.min(t.n, Math.max(0, Math.round((Math.min(ua, ub) - t.u0) / DU))), i1 = Math.max(i0, Math.min(t.n, Math.round((Math.max(ua, ub) - t.u0) / DU)));
  return { m2: (s.m[i1] - s.m[i0]) * DU, tief: (s.d[i1] - s.d[i0]) * DU };
}

export type Teil = [number, number, number, number]; // u0, v0, u1, v1 im Lichten
/**
 * Übliche Wohnungsfläche neuer Häuser nach Zimmern (ohne halbe): Median des Gebäude- und Wohnungsregisters, Kanton Zürich,
 * Wohnungen seit 2010. Bis 10 % darüber und 25 % darunter
 * kostet nichts, danach zählt jeder Quadratmeter zu viel 0.5 und jeder zu wenig 1.5 gegen den Grundriss (Annahme; 1 Zimmer: Annahme): so teilt die Suche ein
 * grosses Geschoss in mehr Wohnungen statt in übergrosse (Q22: 5.5 Zimmer mit 148 m², Prüfung vom 24. Dezember 2026).
 */
export const UEBLICH: Record<number, number> = { 1: 40, 2: 63, 3: 90, 4: 115, 5: 141 };
export const uebergross = (zimmer: number, flaeche: number) => { const m = UEBLICH[Math.min(5, Math.floor(zimmer))]; return Math.max(0, flaeche - 1.1 * m) + 3 * Math.max(0, 0.75 * m - flaeche); };

/** Ab dieser Fläche bekommt das zweite Dachgeschoss eine zweite Treppe, m² (Annahme). */
const GALERIE_ZWEI = 70;
/** Das Geschoss unter dem Dach, das die Wohnungen über eine eigene Treppe erreichen: sein Umriss, wo man darin stehen kann, und wie hoch es hinaufgeht, Meter. */
export interface Oben { ring: Punkt[]; hoch: Hoch; hoehe: number }
/** Reste verteilen, Türen richten, die Treppe zur Galerie setzen. `hoch`: unter dem Dach die Fläche mit Stehhöhe, nur dort liegt eine Tür. */
export function abschliessen(ring: Punkt[], raeume: ZRaum[], tueren: ZTuer[], oben: Oben | null, hoch: Hoch | null = null): ZTuer[] {
  resteFuellen(ring, raeume);
  waendeSichern(raeume);
  let richtig = tuerenRichten(raeume, tueren, hoch);
  // Ein Nebenraum in der Schräge, in den keine Tür passt, gehört dem Raum daneben.
  // Das letzte Bad einer Wohnung bleibt: ohne Tür fällt der Grundriss durch, statt eine Wohnung ohne Bad zu zeigen (Z047).
  const bad = (r: ZRaum) => r.art === 'bad' || r.art === 'dusche', ohneTuer = raeume.filter(r => NEBENRAEUME.includes(r.art) && !hatTuer(raeume, richtig, r))
    .filter(r => !bad(r) || raeume.some(x => x !== r && x.whg === r.whg && bad(x) && hatTuer(raeume, richtig, x)));
  if (ohneTuer.length) {
    for (const r of ohneTuer) raeume.splice(raeume.indexOf(r), 1);
    resteFuellen(ring, raeume);
    waendeSichern(raeume);
    richtig = tuerenRichten(raeume, tueren, hoch);
  }
  if (!oben || raeume.some(r => r.art === 'treppe')) return richtig;
  richtig = treppeZurGalerie(raeume, richtig, oben, null, hoch);
  // Ein grosses zweites Dachgeschoss gehört zwei Wohnungen: jede hat ihre eigene Treppe hinauf.
  const erste = raeume.find(r => r.art === 'treppe');
  return erste && mass(oben.ring) > GALERIE_ZWEI ? treppeZurGalerie(raeume, richtig, oben, erste, hoch) : richtig;
}

/** Aneinanderstossende Teile eines Raums als ein Umriss; stossen sie nicht aneinander, zählt der grösste. */
export function zusammen(st: Punkt[][]): Punkt[] {
  const f = vereint(...st.map(r => [[r]] as Flaeche));
  let b: Punkt[] = [], m = 0;
  for (const v of f) { const x = flaecheMass([[v[0]]]); if (x > m) { m = x; b = v[0]; } }
  return b;
}
/** Liegt ein Punkt im Ring? */
export function drinnen(r: Punkt[], p: Punkt): boolean {
  let d = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < ((r[j][0] - r[i][0]) * (p[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) d = !d;
  return d;
}
