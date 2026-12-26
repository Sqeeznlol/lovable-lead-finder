/**
 * Schnitt B–B durch das Treppenhaus (Lücke 2, docs/smart-architekt.md; architekt-wissen «Aus echten Plänen»:
 * echte Pläne haben mindestens zwei Schnitte, einer durch die Treppe). Der Schnitt A–A der Studie liegt quer durch die
 * Mitte des ersten Hauses (schnitt-daten.ts); B–B liegt parallel dazu durch die Lauflinie des ersten Laufs, so zeigt er
 * die Treppe geschnitten (Lauf 1) und in Ansicht (Lauf 2), die Decken und die Höhen.
 *
 * Koordinaten im Schnitt: t quer zum Haus von der Rückseite (0) zur Wohnseite (Tiefe), z über dem EG-Boden.
 * Schnittmarken im Grundriss: Linie bei x, Blickpfeile zur Stirnseite am Anfang, auf jedem Geschoss gleich.
 */
import type { Flaeche, Punkt } from '@/lib/architekt/geometrie';
import { MASSE } from './katalog';
import { DECKE_DICKE } from './wand';
import { DACH_AUFBAU } from '../anbau-raeume';
import { kniestockVon, lichtBei } from './dachgeschoss';
import { VORDACH_DACH } from './dach';
import { achsen } from './index';
import { tiefWo, type TiefWo } from './gelaende-neu';
import { kernRaeume, treppenloch } from './kern';
import { gelaendeAmHaus, mitGelaende, type Ort } from './ort';
import type { Grundriss, Haus } from './typen';

export interface Schnittmarke { buchstabe: 'A' | 'B'; x: number; /** Blick: wohin der Betrachter schaut (−1: zur Stirnseite am Anfang). */ blick: -1 | 1 }
export interface SchnittBGeschoss { name: string; von: number; bis: number; t0: number; t1: number; kern: boolean; /** Treppenauge: wo die Decke unter diesem Geschoss offen ist (t von, bis), weil die Treppe von unten kommt. */ auge?: [number, number]; /** Unter dem Schrägdach: keine Decke darüber, Abseitenwände bis an die Schräge. */ dach?: true; /** Jede geschnittene Wand dieses Geschosses (`wandStuecke`). */ waende: WandStueck[]; /** Glas in der Schnittebene: Lage, Unter- und Oberkante. */ glas: { t: number; z0: number; z1: number }[] }
/** Ein Stück Wand in der Schnittebene: t von, bis; unten z0, oben an beiden Kanten (unter der Schräge verschieden hoch). */
export interface WandStueck { t0: number; t1: number; z0: number; za: number; zb: number; tragend: boolean }

/** Das Schrägdach quer zum First geschnitten: die Dachfläche als Band (t, z), die Wand des Kniestocks je Traufseite. */
export interface SchnittDach { band: Punkt[]; knie: { t0: number; t1: number; z0: number; z1: number }[]; abseiten: { t: number; z0: number; z1: number }[]; traufe: number; first: number; hoehe: string }
export interface SchnittB {
  x: number;
  tiefe: number;
  geschosse: SchnittBGeschoss[];
  /** Treppenläufe als Stufenlinie (t, z): `geschnitten` liegt in der Schnittebene, sonst dahinter in Ansicht. */
  laeufe: { geschnitten: boolean; punkte: Punkt[] }[];
  /** Zwischenpodeste als geschnittene Platte (Jury 19. Dezember: «die Läufe enden ohne Zwischenpodest»): t von, bis, Oberkante z. */
  podeste: { t0: number; t1: number; z: number }[];
  /** Wände des Treppenhauses (t von, bis). */
  kern: [number, number];
  wand: number;
  decke: number;
  eg: number;
  kote: number | null;
  /** Schrägdach (dachgeschoss.ts); ohne: Flachdach. */
  dach?: SchnittDach;
  /** Neues und gewachsenes Gelände in der Schnittebene (t, z über dem EG-Boden), `SCHNITT_B_RAND` vor und hinter dem Haus; ohne: nicht geladen. */
  gelaende?: { neu: [number, number][]; gewachsen: [number, number][]; /** Je Stelle, warum dort tiefer als 1.00 m gegraben sein kann (gelaende-neu.ts). */ wo: TiefWo[] };
}
/** So weit zeigt der Schnitt B–B das Gelände neben dem Haus, Meter. */
export const SCHNITT_B_RAND = 4;

/**
 * Wo der Schnitt A–A das Haus quert: in der Mitte, ausser die Ebene liefe dort in einer Wand entlang. Dann die nächste Stelle
 * daneben, an der jede Wand quer geschnitten ist (Abnahme 25. Dezember, Winterthur: die Mitte lag in der tragenden Wand neben
 * dem Treppenhaus, der Schnitt war eine schwarze Fläche). Grundriss, Lageplan und beide Schnitte lesen `koerper.schnittA`.
 */
export function schnittAStelle(h: Haus): number {
  const L = h.koerper.laenge, quer = (x: number) => h.grundrisse.every(g => linieDurch(g.waende, x).every(([a, b]) => b - a <= 0.6));
  // Eine Handbreite neben jeder Wand, nicht hart an ihr.
  const frei = (x: number) => [x - 0.15, x, x + 0.15].every(quer);
  for (let i = 0; i * 0.05 <= L / 4; i++) for (const s of i ? [1, -1] : [1]) if (frei(L / 2 + s * i * 0.05)) return L / 2 + s * i * 0.05;
  return L / 2;
}
const beiA = (h: Haus) => h.koerper.schnittA ?? h.koerper.laenge / 2;
/** Der Querschnitt A–A durch dieses Haus, mit allem, was dort steht (Planset). */
export const schnittA = (h: Haus, gel?: Ort['gelaende']) => schnittB(h, gel, beiA(h));

/** Die Schnittmarken eines Hauses: A–A nur durch das erste Haus (wie der Schnitt der Studie), B–B durch die Treppe. */
export function schnittmarken(h: Haus, erstes: boolean): Schnittmarke[] {
  const out: Schnittmarke[] = [];
  if (erstes) out.push({ buchstabe: 'A', x: beiA(h), blick: -1 });
  const b = schnittB(h);
  if (b) out.push({ buchstabe: 'B', x: b.x, blick: -1 });
  return out;
}

/** Der Querschnitt durch das Schrägdach eines Hauses, z über dem EG-Boden; null beim Flachdach. Dieselben Masse wie dach.ts. */
export function dachSchnitt(h: Haus, x = beiA(h)): SchnittDach | null {
  // Über dem Treppenhaus steht keine Abseitenwand: es ist bis unter die Schräge offen.
  const imTreppenhaus = (y: number) => h.grundrisse.some(g => g.dachraum && g.kerne.some(c => c.rahmen.x0 <= x && c.rahmen.x1 >= x && c.rahmen.y0 < y - 0.05 && c.rahmen.y1 > y + 0.05));
  if (!h.gestalt || h.gestalt.dach === 'flach' || !h.gestalt.neigung) return null;
  const eg = h.grundrisse.find(g => g.geschoss.name === 'Erdgeschoss')?.geschoss.von ?? 0;
  const T = h.koerper.tiefe, t = Math.tan((h.gestalt.neigung * Math.PI) / 180), v = VORDACH_DACH, a = DACH_AUFBAU;
  const boden = Math.max(...h.grundrisse.filter(g => g.geschoss.art === 'voll').map(g => g.geschoss.bis)) - eg, k = kniestockVon(h), traufe = boden + k, first = traufe + (t * T) / 2;
  if (h.gestalt.firstQuer) {
    // Der First liegt in der Schnittebene: die Dachfläche erscheint waagrecht, beim Walm an den Enden abfallend.
    const w0 = h.grundrisse[0].band.x0, z = traufe + t * Math.min(x, h.koerper.laenge - x), zb = Math.min(z, traufe + (t * T) / 2);
    const oben: Punkt[] = h.gestalt.dach === 'walm' ? [[-v, traufe - t * v], [(zb - traufe) / t, zb], [T - (zb - traufe) / t, zb], [T + v, traufe - t * v]] : [[-v, z], [T + v, z]];
    const zw = h.gestalt.dach === 'walm' ? traufe : z - a / 2;
    return { band: [...oben, ...[...oben].reverse().map(([p, q]) => [p, q - a] as Punkt)], knie: [{ t0: 0, t1: w0, z0: boden, z1: zw }, { t0: T - w0, t1: T, z0: boden, z1: zw }], abseiten: [], traufe,
      // Die Kote nennt den First des Hauses, auch wo die Ebene neben ihm liegt (schnittAStelle).
      first: traufe + (t * Math.min(T, h.koerper.laenge)) / 2, hoehe: 'Estrich' };
  }
  const wand = h.grundrisse[0].band.x0, dg = h.grundrisse.find(g => g.dachraum), d = dg?.dachraum;
  const abseiten = dg && d ? [dg.band.y0, dg.band.y1].filter(y => !imTreppenhaus(y)).map(y => ({ t: y, z0: boden, z1: boden + lichtBei(d, Math.min(y, T - y)) })) : [];
  return {
    band: [[-v, traufe - t * v], [T / 2, first], [T + v, traufe - t * v], [T + v, traufe - t * v - a], [T / 2, first - a], [-v, traufe - t * v - a]],
    // Die Wand reicht bis unter das Dach (an ihrer Innenkante höher als aussen).
    knie: [{ t0: 0, t1: wand, z0: boden, z1: traufe }, { t0: T - wand, t1: T, z0: boden, z1: traufe }],
    abseiten, traufe, first,
    hoehe: d ? `RH ${d.lichtRand.toFixed(2)} bis ${d.lichtFirst.toFixed(2)}` : 'Estrich',
  };
}

/** Wo die Linie x eine Fläche schneidet: t von, bis. */
function linieDurch(f: Flaeche, x: number): [number, number][] {
  const ts: number[] = [], q = x + 1e-4;
  for (const v of f) for (const r of v) for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; if ((a[0] > q) !== (b[0] > q)) ts.push(a[1] + ((b[1] - a[1]) * (q - a[0])) / (b[0] - a[0])); }
  ts.sort((a, b) => a - b);
  return Array.from({ length: Math.floor(ts.length / 2) }, (_, i): [number, number] => [ts[2 * i], ts[2 * i + 1]]).filter(([a, b]) => b - a > 0.02);
}
/** Lichte Höhe einer Tür und der Haustür im Schnitt, Meter (Annahme). */
const TUER_HOCH = 2.1;

/**
 * Jede Wand, durch die der Schnitt geht, bis unter die Decke oder die Schräge, mit ihren Öffnungen: aus demselben Grundriss
 * (Abnahme 25. Dezember: gezeichnet waren nur zwei Aussenwände und eine Wand am Treppenhaus; im Dachgeschoss fehlte sie, und in Uster
 * endete eine unter der Decke in der Luft).
 */
function wandStuecke(h: Haus, g: Grundriss, x: number, eg: number): Pick<SchnittBGeschoss, 'waende' | 'glas'> {
  const von = g.geschoss.von - eg, T = h.koerper.tiefe, d = g.dachraum, waende: WandStueck[] = [], glas: SchnittBGeschoss['glas'] = [];
  const oben = (t: number) => von + (d ? lichtBei(d, Math.min(t, T - t)) : g.geschoss.bis - g.geschoss.von - DECKE_DICKE), hoehe = g.geschoss.bis - g.geschoss.von;
  const raeume = [...g.kerne.flatMap(kernRaeume), ...g.wohnungen.flatMap(w => w.raeume), ...g.frei];
  // Öffnungen in der Schnittebene: t von, bis, Unter- und Oberkante über dem Boden.
  const auf: { t0: number; t1: number; u: number; o: number; glas?: boolean }[] = [
    ...g.tueren.filter(t => t.achse === 'x' && Math.abs(t.bei - x) < t.breite / 2).map(t => ({ t0: t.wand[0], t1: t.wand[1], u: 0, o: TUER_HOCH })),
    ...raeume.flatMap(r => r.fenster).filter(f => Math.min(f.a[0], f.b[0]) < x && Math.max(f.a[0], f.b[0]) > x && Math.abs(f.a[1] - f.b[1]) < 0.01).map(f => {
      const s = f.seite === 'loggia' ? f.zu : f.seite, w = f.seite === 'loggia' ? 0.12 : h.grundrisse[0].band.x0, t = f.a[1], hF = f.flaeche / Math.max(0.01, Math.abs(f.a[0] - f.b[0]));
      const o = f.oben ?? hoehe - 0.5, u = f.unten ?? Math.max(0, o - hF);
      return { t0: f.seite === 'loggia' ? t - (s === 'vorn' ? w : 0) : s === 'hinten' ? t - w : t, t1: f.seite === 'loggia' ? t + (s === 'vorn' ? 0 : w) : s === 'hinten' ? t : t + w, u, o, glas: true };
    }),
    ...raeume.filter(r => r.art === 'loggia' && !r.einschnitt).flatMap(r => { const q = r.teile[0], w = h.grundrisse[0].band.x0; return x > q.x0 && x < q.x1 ? (r.offen ?? []).filter(s => s === 'vorn' || s === 'hinten').map(s => ({ t0: s === 'vorn' ? q.y1 : q.y0 - w, t1: s === 'vorn' ? q.y1 + w : q.y0, u: 0, o: Infinity })) : []; }),
  ];
  const setzen = (a: number, b: number, tragend: boolean) => {
    // Eine Tür oder ein Fenster nimmt dem Stück die Höhe von u bis o; darüber bleibt der Sturz, darunter die Brüstung.
    const da = auf.filter(q => q.t0 < b - 0.02 && q.t1 > a + 0.02);
    if (!da.length) { waende.push({ t0: a, t1: b, z0: von, za: oben(a), zb: oben(b), tragend }); return; }
    const q = da[0], a1 = Math.max(a, q.t0), b1 = Math.min(b, q.t1);
    if (a1 - a > 0.02) setzen(a, a1, tragend);
    if (b - b1 > 0.02) setzen(b1, b, tragend);
    if (q.u > 0.02) waende.push({ t0: a1, t1: b1, z0: von, za: von + q.u, zb: von + q.u, tragend });
    if (von + q.o < Math.min(oben(a1), oben(b1)) - 0.02) waende.push({ t0: a1, t1: b1, z0: von + q.o, za: oben(a1), zb: oben(b1), tragend });
    if (q.glas) glas.push({ t: (a1 + b1) / 2, z0: von + q.u, z1: Math.min(von + q.o, oben(a1), oben(b1)) });
  };
  const aussen = linieDurch(g.aussen, x), innen = linieDurch(g.innen, x);
  if (!d && aussen.length && innen.length) for (const [a, b] of [[aussen[0][0], innen[0][0]], [innen[innen.length - 1][1], aussen[aussen.length - 1][1]]] as [number, number][]) if (b - a > 0.02) setzen(a, b, true);
  const trag = linieDurch(g.tragend, x);
  for (const [a, b] of linieDurch(g.waende, x)) if (!d || oben((a + b) / 2) > von + 0.3) {
    // Tragend ist, was der Grundriss schwarz zeichnet; ein Stück kann beides haben.
    const t = trag.map(([p, q]): [number, number] => [Math.max(a, p), Math.min(b, q)]).filter(([p, q]) => q - p > 0.02);
    let von2 = a;
    for (const [p, q] of t) { if (p - von2 > 0.02) setzen(von2, p, false); setzen(p, q, true); von2 = q; }
    if (b - von2 > 0.02) setzen(von2, b, false);
  }
  return { waende, glas };
}

/** Der Querschnitt eines Hauses: durch die Treppe (B–B), oder bei `bei` (A–A, `schnittA`). */
export function schnittB(h: Haus, gel?: Ort['gelaende'], bei?: number): SchnittB | null {
  const mitKern = h.grundrisse.filter(g => g.kerne.length);
  if (!mitKern.length) return null;
  const c0 = mitKern[0].kerne[0];
  const x = bei ?? c0.laeufe[0]?.lauflinie[0]?.[0] ?? (c0.rahmen.x0 + c0.rahmen.x1) / 2;
  const eg = h.grundrisse.find(g => g.geschoss.name === 'Erdgeschoss')?.geschoss.von ?? 0;
  const wand = h.grundrisse[0].band.x0;
  const folge = [...h.grundrisse].sort((a, b) => a.geschoss.von - b.geschoss.von);
  const kernBei = (g: Grundriss | undefined) => g?.kerne.find(c => c.rahmen.x0 <= x && c.rahmen.x1 >= x);
  // Offen ist die Decke über Läufen und Zwischenpodest; davor liegt das Geschosspodest (Abnahme 24. Dezember: «es fehlt das Treppenauge»).
  // Geht die Ebene durch den Liftschacht (Schnitt A–A), ist die Decke dort offen, und die Treppe liegt hinter der Schachtwand.
  const schacht = (c: NonNullable<ReturnType<typeof kernBei>>) => c.lift?.teile.find(t => t.x0 - 0.05 <= x && t.x1 + 0.05 >= x);
  const augeVon = (g: Grundriss, i: number): { auge?: [number, number] } => { const c = kernBei(folge[i - 1]), l = c && schacht(c); return l ? (kernBei(g)?.lift ? { auge: [l.y0, l.y1] } : {}) : c && kernBei(g) ? { auge: [c.rahmen.y0, treppenloch(c).y1] } : {}; };
  const geschosse = folge.map((g, i) => ({ ...augeVon(g, i),
    name: g.kurz, von: g.geschoss.von - eg, bis: g.geschoss.bis - eg, t0: g.aufbauten?.some(a => a.x0 <= x && a.x1 >= x) ? 0 : g.band.y0 - wand, t1: g.band.y1 + wand,
    kern: g.kerne.some(c => c.rahmen.x0 <= x && c.rahmen.x1 >= x), ...(g.dachraum ? { dach: true as const } : {}), ...wandStuecke(h, g, x, eg),
  }));
  const dach = dachSchnitt(h, x);
  const laeufe: SchnittB['laeufe'] = [];
  const podeste: SchnittB['podeste'] = [];
  // Treppen von jedem Geschoss mit Kern zum nächsten: Lauf 1 bis zum Zwischenpodest, Lauf 2 weiter.
  for (let i = 0; i + 1 < geschosse.length; i++) {
    const g = geschosse[i];
    if (!g.kern || !geschosse[i + 1].kern) continue;
    const gr = [...h.grundrisse].sort((a, b) => a.geschoss.von - b.geschoss.von)[i];
    const c = gr.kerne.find(k => k.rahmen.x0 <= x && k.rahmen.x1 >= x) ?? gr.kerne[0];
    if (schacht(c)) continue;
    const hoehe = g.bis - g.von;
    // Das Zwischenpodest liegt an der Rückwand des Kerns (kern.ts: Podest, dann Lauf), auf halber Geschosshöhe.
    const anteil = c.podestAnteil ?? 0.5;
    podeste.push({ t0: c.rahmen.y0, t1: c.rahmen.y0 + MASSE.podest, z: g.von + hoehe * anteil });
    c.laeufe.forEach((l, j) => {
      const ys = l.stufen.map(s => s[0][1]);
      const lo = Math.min(...ys), hi = Math.max(...ys);
      const steigt = l.lauflinie[0][1] > l.lauflinie[l.lauflinie.length - 1][1];
      const n = Math.max(1, l.stufen.length - 1);
      const z0 = g.von + j * hoehe * anteil, dz = (hoehe * (j ? 1 - anteil : anteil)) / n;
      const punkte: Punkt[] = [];
      for (let s = 0; s < n; s++) {
        const ta = steigt ? hi - (s * (hi - lo)) / n : lo + (s * (hi - lo)) / n;
        const tb = steigt ? hi - ((s + 1) * (hi - lo)) / n : lo + ((s + 1) * (hi - lo)) / n;
        punkte.push([ta, z0 + s * dz], [ta, z0 + (s + 1) * dz], [tb, z0 + (s + 1) * dz]);
      }
      // Geschnitten ist der Lauf, durch den die Ebene geht; der andere steht dahinter in Ansicht.
      const xs = l.stufen.flat().map(q => q[0]);
      laeufe.push({ geschnitten: x > Math.min(...xs) - 1e-6 && x < Math.max(...xs) + 1e-6, punkte });
    });
  }
  // Dieselbe Höhe an jedem Punkt wie in Schnitt A–A, Ansichten und Axonometrie.
  const linie = (gewachsen: boolean): [number, number][] => {
    const z = gelaendeAmHaus(h.koerper, gel, gewachsen), { inLandesnetz } = achsen(h.koerper), T = h.koerper.tiefe, n = Math.ceil((T + 2 * SCHNITT_B_RAND) / 0.25);
    return [...Array.from({ length: n + 1 }, (_, i) => -SCHNITT_B_RAND + ((T + 2 * SCHNITT_B_RAND) * i) / n), 0, T].sort((a, b) => a - b).map(t => [t, z(inLandesnetz([x, t])) - eg]);
  };
  return { x, tiefe: h.koerper.tiefe, geschosse, laeufe, podeste, kern: [c0.rahmen.y0, c0.rahmen.y1], wand, decke: DECKE_DICKE, eg, kote: h.koerper.kote, ...(dach ? { dach } : {}), ...(mitGelaende(gel) ? { gelaende: { neu: linie(false), gewachsen: linie(true), wo: linie(false).map(([t]) => tiefWo(h.koerper, achsen(h.koerper).inLandesnetz([x, t]))) } } : {}) };
}
