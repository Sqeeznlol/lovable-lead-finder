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
import { DECKE_DICKE } from './wand';
import { DACH_AUFBAU } from '../anbau-raeume';
import { aufbauBreite, kniestockVon, lichtBei, LUKARNE, QUERGIEBEL } from './dachgeschoss';
import { VORDACH_DACH } from './dach';
import { achsen } from './index';
import { bauteile, type Bauteilliste } from './bauteile';
import { abschnitteVon, amBildrand, imHaus, schnittbild, type Ebene, type Schnittbild } from './schnittbild';
import { mitGarage } from './garage-teile';
import { gruppenVon, versatzVon } from './sprache';
import { tiefWo, type TiefWo } from './gelaende-neu';
import { gelaendeAmHaus, mitGelaende, type Ort } from './ort';
import { mauernImSchnitt, mitSpruengen, type MauerImSchnitt } from './stuetzmauer';
import type { Haus } from './typen';

export interface Schnittmarke { buchstabe: 'A' | 'B'; x: number; /** Blick: wohin der Betrachter schaut (−1: zur Stirnseite am Anfang). */ blick: -1 | 1 }
export interface SchnittBGeschoss { name: string; von: number; bis: number; t0: number; t1: number; kern: boolean; /** Treppenauge: wo die Decke unter diesem Geschoss offen ist (t von, bis), weil die Treppe von unten kommt. */ auge?: [number, number]; /** Unter dem Schrägdach: keine Decke darüber, Abseitenwände bis an die Schräge. */ dach?: true; /** Jede geschnittene Wand dieses Geschosses. */ waende: WandStueck[]; /** Glas in der Schnittebene: Lage, Unter- und Oberkante. */ glas: { t: number; z0: number; z1: number }[] }
/** Ein Stück Wand in der Schnittebene: t von, bis; unten z0, oben an beiden Kanten (unter der Schräge verschieden hoch). */
export interface WandStueck { t0: number; t1: number; z0: number; za: number; zb: number; tragend: boolean }

/** Das Schrägdach quer zum First, wie es ohne Lukarnen und Einschnitte läge: Höhen für Koten und Freigabe. Gezeichnet wird `bild`. */
export interface SchnittDach { band: Punkt[]; knie: { t0: number; t1: number; z0: number; z1: number }[]; abseiten: { t: number; z0: number; z1: number }[]; traufe: number; first: number; hoehe: string }
export interface SchnittB {
  x: number;
  /** Blick: −1 schaut zur Stirnseite am Anfang, dann steht die Wohnseite links im Bild (t = Tiefe − y). */
  blick: -1 | 1;
  tiefe: number;
  /** Von wo bis wo Häuser in der Schnittebene stehen: das Haus und, in einer Figur, was daran gebaut ist. */
  t0: number; t1: number;
  /** Was die Zeichnung malt: der Schnitt der Ebene mit den Bauteilen (bauteile.ts, schnittbild.ts). */
  bild: Schnittbild;
  /** Sein Index in `bild`. */
  haus: number;
  geschosse: SchnittBGeschoss[];
  /** Treppenläufe als Stufenlinie (t, z): `geschnitten` liegt in der Schnittebene, sonst dahinter in Ansicht. */
  laeufe: { geschnitten: boolean; punkte: Punkt[] }[];
  /** Zwischenpodeste als geschnittene Platte (Jury 19. Dezember: «die Läufe enden ohne Zwischenpodest»): t von, bis, Oberkante z. */
  podeste: { t0: number; t1: number; z: number }[];
  /** Wände des Treppenhauses (t von, bis); beide null, wo das Haus keines hat. */
  kern: [number, number];
  wand: number;
  decke: number;
  eg: number;
  kote: number | null;
  /** Schrägdach (dachgeschoss.ts); ohne: Flachdach. */
  dach?: SchnittDach;
  /** Neues und gewachsenes Gelände in der Schnittebene (t, z über dem EG-Boden), `SCHNITT_B_RAND` vor und hinter dem Haus; ohne: nicht geladen. */
  gelaende?: { neu: [number, number][]; gewachsen: [number, number][]; /** Je Stelle, warum dort tiefer als 1.00 m gegraben sein kann (gelaende-neu.ts). */ wo: TiefWo[]; /** So tief lässt die Bauordnung am Haus abgraben, Meter. */ tief?: number; /** Stützmauern, die die Ebene neben den Häusern quert (stuetzmauer.ts). */ mauern: MauerImSchnitt[] };
}
/** Die Bauteile je Haus eines Projekts, einmal gerechnet für mehrere Schnitte. */
export type Bauteillisten = Map<Haus, Bauteilliste>;
export const bauteillisten = (haeuser: Haus[], gel?: Ort['gelaende']): Bauteillisten => new Map(haeuser.map(h => [h, bauteile(h, gel, haeuser)]));
/** Eine geschnittene Decke: t von, bis, Oberkante z. */
export interface DeckenStueck { t0: number; t1: number; z: number; art: 'decke' | 'dachplatte' }
/** Jede Decke des Hauses, die der Querschnitt zeichnet (freigabe.ts misst sie). */
export const deckenVon = (s: Pick<SchnittB, 'bild' | 'haus'>): DeckenStueck[] => s.bild.teile.filter(t => t.haus === s.haus && (t.art === 'decke' || t.art === 'dachplatte')).map(t => ({ t0: t.t0, t1: t.t1, z: t.o0, art: t.art as DeckenStueck['art'] }));
/** So weit zeigt der Schnitt B–B das Gelände neben dem Haus, Meter. */
export const SCHNITT_B_RAND = 4;

/**
 * Wo der Schnitt A–A das Haus quert: in der Mitte, ausser die Ebene liefe dort in einer Wand entlang oder durch das Treppenhaus. Dann die
 * nächste Stelle daneben, an der jede Wand quer geschnitten ist und Wohnräume liegen: das Treppenhaus zeigt der Schnitt B–B (Abnahmen
 * 25. Dezember, Winterthur: eine schwarze Fläche; Tägernhügel: zweimal dieselbe Treppe). Grundriss, Lageplan und beide Schnitte lesen
 * `koerper.schnittA`. `alle`: die Häuser des Projekts; auch durch die anderen läuft die Linie quer zu jeder Wand (achte Abnahme, 27. Dezember: im
 * Winkel lief sie 13.5 m in der Aussenwand des anderen Flügels, eine schwarze Fläche mit Löchern).
 */
export function schnittAStelle(h: Haus, alle: Haus[] = [h]): number {
  const L = h.koerper.laenge;
  const kerne = h.grundrisse.flatMap(g => g.kerne.map(c => c.rahmen)), wohnen = (x: number, ab: number) => kerne.every(r => x < r.x0 - ab || x > r.x1 + ab);
  // Eine Handbreite neben jeder Wand, nicht hart an ihr.
  const frei = (x: number) => [x - 0.15, x, x + 0.15].every(q => freiBei(h, q)), ueberall = (x: number) => frei(x) && [x - 0.15, x, x + 0.15].every(q => freiDurch(h, q, alle));
  // Zuerst mit Abstand zum Treppenhaus: hart daneben lägen die Marken A und B im Grundriss übereinander.
  for (const [bis, gut] of [[L / 2 - 1.5, (x: number) => wohnen(x, 1.5) && ueberall(x)], [L / 2 - 1.5, (x: number) => wohnen(x, 0.3) && ueberall(x)], [L / 2 - 1.5, ueberall], [L / 2 - 1.5, (x: number) => frei(x) && wohnen(x, 1.5)], [L / 2 - 1.5, (x: number) => frei(x) && wohnen(x, 0.3)], [L / 4, frei]] as const)
    for (let i = 0; i * 0.05 <= bis; i++) for (const s of i ? [1, -1] : [1]) if (gut(L / 2 + s * i * 0.05)) return L / 2 + s * i * 0.05;
  return L / 2;
}
const beiA = (h: Haus) => h.koerper.schnittA ?? h.koerper.laenge / 2;
/** Der Schnitt A–A schaut wie auf der Seite nach Norden, liegt er Nord-Süd nach Osten (schnitt-daten.ts, `achseDurch`). */
const blickA = (h: Haus): -1 | 1 => { const { ex } = achsen(h.koerper); return ex[1] > 1e-9 || (Math.abs(ex[1]) <= 1e-9 && ex[0] > 0) ? 1 : -1; };
/**
 * Ob ein Querschnitt bei x in keiner Wand, keiner Wange einer Lukarne (1.40 m breit um ihr Fenster) und nicht nur durch ihr Vordach
 * läuft: dort stand ein schwarzes Stück über dem geschlossenen Dach (sechste Abnahme).
 */
const freiBei = (h: Haus, x: number) => h.grundrisse.every(g => linieDurch(g.waende, x).every(([a, b]) => b - a <= 0.6))
  && h.grundrisse.flatMap(g => [...g.wohnungen.flatMap(w => w.raeume), ...g.kerne.map(c => c.treppenhaus)]).flatMap(r => r.fenster).every(f => { const d = Math.abs(x - (f.a[0] + f.b[0]) / 2) - aufbauBreite(f) / 2, [rahmen, vor] = f.quergiebel ? [QUERGIEBEL.neben + 0.3, QUERGIEBEL.vorstand] : [LUKARNE.rahmen, LUKARNE.vorstand]; return f.dach !== 'lukarne' || d < -rahmen - 0.03 || d > vor + 0.03; });
/** Ob die Linie bei x auch durch jedes andere Haus quer zu seinen Wänden läuft: kein Stück Wand über 1 m (dieselbe Zahl sperrt die Freigabe). */
const freiDurch = (h: Haus, x: number, alle: Haus[]): boolean => { const { ex, ey, inLandesnetz } = achsen(h.koerper), e: Ebene = { o: inLandesnetz([x, 0]), u: ey, n: ex }; return alle.every(k => { if (k === h) return true; const l = imHaus(e, k.koerper); return k.grundrisse.every(g => [...abschnitteVon(g.waende, l), ...ohneStrecken(abschnitteVon(g.aussen, l), abschnitteVon(g.innen, l))].every(([a, b]) => b - a <= WAND_LAENGS)); }); };
/** Strecken ohne die Teile, die `weg` deckt: die Aussenwand auf einer Linie ist der äussere Umriss ohne den inneren. */
const ohneStrecken = (l: [number, number][], weg: [number, number][]) => weg.reduce<[number, number][]>((r, [a, b]) => r.flatMap(([x, y]): [number, number][] => ([[x, Math.min(y, a)], [Math.max(x, b), y]] as [number, number][]).filter(q => q[1] - q[0] > 1e-3)), l);
/** So lang läuft ein Schnitt höchstens in einer Wand, Meter: darüber liegt er in ihr, statt sie zu queren. */
export const WAND_LAENGS = 1;
/** Wo B–B liegt, wenn auch die anderen Häuser gefragt sind (index.ts, `koerper.schnittB`). */
export const schnittBStelle = (h: Haus, alle: Haus[]): number | undefined => stelleB(h, alle)?.x;
/** B–B liegt durch den ersten Lauf, so nah an seiner Mitte, wie jede Wand quer geschnitten ist, und schaut zum zweiten. */
function stelleB(h: Haus, alle?: Haus[]): { x: number; blick: -1 | 1 } | null {
  const c = h.grundrisse.find(g => g.kerne.length)?.kerne[0];
  if (!c) return null;
  const m = c.laeufe[0]?.lauflinie[0]?.[0] ?? (c.rahmen.x0 + c.rahmen.x1) / 2, zweiter = c.laeufe[1]?.lauflinie[0]?.[0] ?? m + 1;
  const lagen = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6].map(i => m + i * 0.08);
  const x = (alle ? lagen.find(q => freiBei(h, q) && freiDurch(h, q, alle)) : h.koerper.schnittB) ?? lagen.find(q => freiBei(h, q)) ?? m;
  return { x, blick: zweiter < m ? -1 : 1 };
}
/** Der Querschnitt A–A durch dieses Haus, mit allem, was dort steht (Planset). `alle`: die Häuser des Projekts. */
export const schnittA = (h: Haus, gel?: Ort['gelaende'], alle?: Haus[], listen?: Bauteillisten) => schnittB(h, gel, beiA(h), alle, listen, blickA(h));

/** Die Schnittmarken eines Hauses: A–A nur durch das erste Haus (wie der Schnitt der Studie), B–B durch die Treppe. */
export function schnittmarken(h: Haus, erstes: boolean): Schnittmarke[] {
  const b = stelleB(h);
  return [...(erstes ? [{ buchstabe: 'A' as const, x: beiA(h), blick: blickA(h) }] : []), ...(b ? [{ buchstabe: 'B' as const, ...b }] : [])];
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
      first: traufe + (t * Math.min(T, h.koerper.laenge)) / 2, hoehe: h.dachraum ? `RH ${h.dachraum.lichtRand.toFixed(2)} bis ${h.dachraum.lichtFirst.toFixed(2)}` : 'Estrich' };
  }
  const wand = h.grundrisse[0].band.x0, dg = h.grundrisse.find(g => g.dachraum), d = dg?.dachraum, walm = h.gestalt.walmEnden ?? [false, false];
  /** Abstand der Ebene von der nächsten abgewalmten Stirnseite. */
  const bisWalm = Math.min(walm[0] ? x : Infinity, walm[1] ? h.koerper.laenge - x : Infinity);
  const abseiten = dg && d ? [dg.band.y0, dg.band.y1].filter(y => !imTreppenhaus(y)).map(y => ({ t: y, z0: boden, z1: boden + lichtBei(d, Math.min(y, T - y, bisWalm)) })) : [];
  // Neben dem First schneidet die Ebene die Walmfläche: das Dach ist dort oben waagrecht abgeschnitten (Zufallsprüfung 25. Dezember,
  // Winterthur: das Treppenhaus lag unter dem Walm, der Schnitt zeigte das volle Dreieck bis zum First).
  const spitz: Punkt[] = [[-v, traufe - t * v], [T / 2, first], [T + v, traufe - t * v]];
  const oben: Punkt[] = bisWalm < T / 2 - 0.02 ? [spitz[0], [bisWalm, traufe + t * bisWalm], [T - bisWalm, traufe + t * bisWalm], spitz[2]] : spitz;
  return {
    band: [...oben, ...[...oben].reverse().map(([p, q]) => [p, q - a] as Punkt)],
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

/** Dasselbe Dach von der anderen Seite gesehen. */
function gespiegelt(d: SchnittDach, T: number): SchnittDach {
  const n = d.band.length / 2, m = ([t, z]: Punkt): Punkt => [T - t, z], r = <Q extends { t0: number; t1: number }>(q: Q): Q => ({ ...q, t0: T - q.t1, t1: T - q.t0 });
  return { ...d, band: [...d.band.slice(0, n).reverse().map(m), ...d.band.slice(n).reverse().map(m)], knie: d.knie.map(r).reverse(), abseiten: d.abseiten.map(a => ({ ...a, t: T - a.t })).reverse() };
}

/**
 * Der Querschnitt eines Hauses: durch die Treppe (B–B), oder bei `bei` (A–A, `schnittA`). Alles darin ist der Schnitt der Ebene mit den
 * Bauteilen (bauteile.ts). `alle`: die Häuser des Projekts; was an das Haus gebaut ist, steht mit im Bild. `listen`: die Bauteile, wo
 * sie schon gerechnet sind (`bauteillisten`).
 */
export function schnittB(h: Haus, gel?: Ort['gelaende'], bei?: number, alle: Haus[] = [h], listen?: Bauteillisten, blickRichtung?: -1 | 1): SchnittB | null {
  // Ein Flügel ohne Treppenhaus hat keinen Schnitt B–B: den zeichnet sein Haupthaus. A–A geht durch jedes Haus.
  const stelle = stelleB(h) ?? (bei != null ? { x: bei, blick: 1 as const } : null);
  if (!stelle) return null;
  const x = bei ?? stelle.x, blick = blickRichtung ?? (bei == null ? stelle.blick : 1), T = h.koerper.tiefe, { ex, ey, inLandesnetz } = achsen(h.koerper);
  const Y = (t: number) => (blick < 0 ? T - t : t), spanne = (a: number, b: number): [number, number] => (blick < 0 ? [T - b, T - a] : [a, b]);
  const eg = h.grundrisse.find(g => g.geschoss.name === 'Erdgeschoss')?.geschoss.von ?? 0, wand = h.grundrisse[0].band.x0;
  const ebene: Ebene = { o: inLandesnetz([x, blick < 0 ? T : 0]), u: [ey[0] * blick, ey[1] * blick], n: [ex[0] * blick, ex[1] * blick] };
  const haeuser = alle.includes(h) ? alle : [h], gruppe = gruppenVon(haeuser)[haeuser.indexOf(h)], versatz = versatzVon(haeuser), listeVon = (k: Haus) => listen?.get(k) ?? bauteile(k, gel, haeuser), eigene = listeVon(h);
  const roh0 = schnittbild(gruppe.map(i => ({ liste: haeuser[i] === h ? eigene : listeVon(haeuser[i]), koerper: haeuser[i].koerper, dz: versatz[i] - versatz[haeuser.indexOf(h)], index: i })), ebene);
  const haus = haeuser.indexOf(h), meine = roh0.teile.filter(t => t.haus === haus), da = roh0.teile.filter(t => t.art === 'aussenwand' || t.art === 'raum');
  const folge = [...h.grundrisse].sort((a, b) => a.geschoss.von - b.geschoss.von), nach = <Q extends { t0: number }>(q: Q[]) => q.sort((a, b) => a.t0 - b.t0);
  const geschosse = folge.map((g): SchnittBGeschoss => {
    const teile = meine.filter(t => t.geschoss === g.kurz), luft = teile.filter(t => t.art === 'raum'), a = eigene.augen.find(q => q.geschoss === g.kurz && q.r.x0 - 0.05 <= x && q.r.x1 + 0.05 >= x);
    const [t0, t1] = g.dachraum || !luft.length ? spanne(g.band.y0 - wand, g.band.y1 + wand) : [Math.min(...luft.map(t => t.t0)), Math.max(...luft.map(t => t.t1))];
    return {
      ...(a ? { auge: spanne(a.r.y0, a.r.y1) } : {}), name: g.kurz, von: g.geschoss.von - eg, bis: g.geschoss.bis - eg, t0, t1,
      kern: g.kerne.some(c => c.rahmen.x0 <= x && c.rahmen.x1 >= x), ...(g.dachraum ? { dach: true as const } : {}),
      waende: nach(teile.filter(t => t.art === 'aussenwand' || t.art === 'tragwand' || t.art === 'wand').map(t => ({ t0: t.t0, t1: t.t1, z0: t.u0, za: t.o0, zb: t.o1, tragend: t.art !== 'wand' }))),
      glas: teile.filter(t => t.art === 'glas' && t.von !== 'lukarne' && t.von !== 'dachfenster').map(t => ({ t: (t.t0 + t.t1) / 2, z0: t.u0, z1: t.o0 })),
    };
  });
  const roh = dachSchnitt(h, x), dach = roh && blick < 0 ? gespiegelt(roh, T) : roh, inKern = (r: { x0: number; x1: number }) => r.x0 <= x && r.x1 >= x;
  const c0 = folge.find(g => g.kerne.length)?.kerne[0], t0 = Math.min(0, ...da.map(t => t.t0)), t1 = Math.max(T, ...da.map(t => t.t1));
  // Die Tiefgarage und ihre offene Rampe, so weit das Bild reicht.
  const bild = mitGarage(amBildrand(roh0, t0 - SCHNITT_B_RAND, t1 + SCHNITT_B_RAND), h.koerper, gel, haeuser.map(k => k.koerper.geschosse[0].umriss), ebene, (h.koerper.kote ?? 0) + eg, [t0 - SCHNITT_B_RAND, t1 + SCHNITT_B_RAND]);
  // Dieselbe Höhe an jedem Punkt wie in Schnitt A–A, Ansichten und Axonometrie.
  const netz = (t: number) => inLandesnetz([x, Y(t)]), linie = (): [number, number][] => {
    const z = gelaendeAmHaus(h.koerper, gel), von = t0 - SCHNITT_B_RAND, lang = t1 - t0 + 2 * SCHNITT_B_RAND, n = Math.ceil(lang / 0.25);
    return mitSpruengen([...Array.from({ length: n + 1 }, (_, i) => von + (lang * i) / n), 0, T].sort((a, b) => a - b), t => z(netz(t)) - eg);
  };
  const neu = mitGelaende(gel) ? linie() : null, zRoh = gelaendeAmHaus(h.koerper, gel, true);
  return {
    x, blick, tiefe: T, t0, t1, bild, haus, geschosse,
    laeufe: eigene.laeufe.filter(l => inKern(l.kern) && (geschosse.find(g => g.name === l.geschoss)?.kern ?? false)).map(l => ({ geschnitten: x > l.x0 - 1e-6 && x < l.x1 + 1e-6, punkte: l.punkte.map(([y, z]): Punkt => [Y(y), z]) })),
    podeste: eigene.podeste.filter(p => inKern(p.r)).map(p => { const [a, b] = spanne(p.r.y0, p.r.y1); return { t0: a, t1: b, z: p.z }; }),
    kern: c0 ? spanne(c0.rahmen.y0, c0.rahmen.y1) : [0, 0], wand, decke: DECKE_DICKE, eg, kote: h.koerper.kote, ...(dach ? { dach } : {}),
    ...(neu ? { gelaende: { neu, gewachsen: neu.map(([t]): [number, number] => [t, zRoh(netz(t)) - eg]), wo: neu.map(([t]) => tiefWo(h.koerper, netz(t))), tief: h.koerper.abgraben, mauern: mauernImSchnitt(neu).filter(m => m.t < t0 - 0.02 || m.t > t1 + 0.02) } } : {}),
  };
}
