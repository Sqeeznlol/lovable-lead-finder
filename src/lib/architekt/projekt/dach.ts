/**
 * Das Schrägdach als Körper (24. Dezember, Jury zur Axonometrie Kloten: «das
 * Walmdach liegt schief über der Fassade», Julian: «jede Zeichnung zeigt ein
 * Haus, wie es gebaut wird»). Ansicht und Axonometrie lesen dasselbe Dach;
 * vorher rechnete jede Zeichnung ihr eigenes Dreieck.
 *
 * Ein Dach besteht aus Flügeln: je Haus ein Rechteck über der Aussenwand des
 * obersten Vollgeschosses, Häuser in einer Flucht und gleich tief (Doppelhaus)
 * zu einem Flügel zusammengelegt. Jede Dachfläche ist eine Ebene mit der
 * Neigung aus der Hausform; sie geht an der Aussenwand durch die Oberkante des
 * obersten Vollgeschosses plus Kniestock und steht 0.40 m vor (Traufe und
 * Ortgang, Annahme). Ohne Kniestock schnitt das Dach die Fenster des obersten
 * Vollgeschosses an (24. Dezember, Kloten); wie hoch er ist: dachgeschoss.ts.
 *
 *   Satteldach  zwei Flächen von den Traufen zum First; an den Enden Giebel
 *               aus Mauerwerk
 *               aus Mauerwerk; Stirn an Stirn mit einem Haus anderer Tiefe oder
 *               Flucht steht an der Fuge kein Ortgang vor
 *   Walmdach    dazu an jedem freien Ende eine Walmfläche gleicher Neigung:
 *               der First ist um die halbe Tiefe kürzer als das Haus
 *
 * Wo ein Flügel an ein anderes Haus angebaut ist (Winkel), läuft sein Dach in
 * das andere bis zu dessen First; was dort tiefer liegt als das andere Dach,
 * ist verdeckt. So entstehen die Kehlen, ohne dass sie einzeln gerechnet
 * werden: das Dach ist überall das Höchste der Flügel darüber.
 *
 * Dazu Lukarnen, Dachflächenfenster und Giebelfenster aus den Räumen des
 * Dachgeschosses (dachgeschoss.ts; ohne geplantes Dachgeschoss Lukarnen auf den
 * Fensterachsen der Fassade), und ein Kamin je Flügel, 0.50 m über dem First
 * (Annahme).
 *
 * Stehen die Teile einer Figur auf verschiedenen Höhen (Halbgeschosse am Hang, volumen.ts), hat jeder sein Dach auf
 * seiner Höhe: das tiefere stösst an die Wand des höheren, und dessen Giebelwand reicht dort bis auf das tiefere Dach.
 *
 * Koordinaten: x und y im Landesnetz, z über dem Erdgeschossboden des ersten Hauses der Figur (`versatzVon`).
 */
import { ohne, type Punkt } from '@/lib/architekt/geometrie';
import { achsen } from './index';
import { gruppenVon, versatzVon } from './sprache';
import { DACHRAND } from './hoehe';
import { DACHFENSTER, einschnittTiefe, giebelSeiten, kniestockVon, LUKARNE, QUERGIEBEL, LUKARNE_BLECH, LUKARNE_FLACH_BIS, SCHACHTKOPF } from './dachgeschoss';
import type { Bauprojekt, Fenster, Haus, Raum, Seite } from './typen';

export type P3 = [number, number, number];
/** Vorstand von Traufe und Ortgang, Meter (Annahme, wie ansicht.ts). */
export const VORDACH_DACH = 0.4;
export { LUKARNE };
/** Kamin: 0.60 m im Quadrat, 0.50 m über dem First, auf zwei Dritteln der Länge (Annahme). */
export const KAMIN = { seite: 0.6, ueberFirst: 0.5, bei: 0.66 };
/** Was die Zeichnung des Dachs annimmt, in einem Satz (Fussnote der Ansichten). */
export const DACH_QUELLE = 'Dach: Neigung aus den Nachbarn, Kniestock 0.90 m, 0.40 m hinter der Fassade gemessen (§ 275 Abs. 2 PBG), Traufe und Ortgang 0.40 m vorstehend; Walm mit gleicher Neigung; Fenster des Dachgeschosses aus seinen Räumen: im Giebel, in Lukarnen von 1.40 m und im Quergiebel von 3.00 bis 4.20 m über dem Wohnen, mit den Dacheinschnitten zusammen höchstens so breit, wie die Bauordnung es sagt (sonst ein Drittel); Dacheinschnitt mit 1.00 m Brüstung im Dach; Schachtkopf des Lifts 3.40 m über dem obersten Boden; Kamin 0.50 m über dem First (Annahmen)';

/** `knie`: die Aussenwand zwischen dem obersten Vollgeschoss und der Traufe (Kniestock); `giebelFenster`, `dachFenster`: Glas des Dachgeschosses. */
/** `einschnitt`: die Öffnung eines Dacheinschnitts in der Dachfläche; `einschnittWand`, `einschnittBoden`, `einschnittGlas` liegen darin (`in`). `aufbau`, `aufbauDach`: Schachtkopf des Lifts. */
/** Bis zu dieser Dachneigung trägt eine Lukarne ein flaches Dach statt eines Satteldächleins, Grad, und dessen Dicke, Meter (Annahmen). */
export { LUKARNE_FLACH_BIS };
export type DachArt = 'einschnitt' | 'einschnittWand' | 'einschnittBoden' | 'einschnittGlas' | 'aufbau' | 'aufbauDach' | 'ziegel' | 'giebel' | 'knie' | 'giebelFenster' | 'giebelLoggia' | 'dachFenster' | 'lukarneWand' | 'lukarneFenster' | 'lukarneDach' | 'kamin';
/**
 * Kanten, an denen zwei Ziegelflächen verschiedener Häuser in derselben Ebene aneinanderliegen (Doppelhaus): das Dach läuft durch, dort steht kein Strich.
 * Kehlen und Grate liegen in zwei Ebenen und bleiben. Jede Kante steht bei beiden Flächen: gemalt wird eine nach der anderen.
 */
export function dachNaehte(teile: Pick<DachTeil, 'punkte' | 'art' | 'haus' | 'normale'>[]): { teil: number; kante: [P3, P3] }[] {
  const nah = (a: P3, b: P3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 0.05, aus: { teil: number; kante: [P3, P3] }[] = [], kanten = (r: P3[]) => r.map((a, i): [P3, P3] => [a, r[(i + 1) % r.length]]);
  teile.forEach((t, i) => { if (t.art === 'ziegel') teile.forEach((x, j) => {
    if (j <= i || x.art !== 'ziegel' || x.haus === t.haus || t.normale.reduce((s, n, k) => s + n * x.normale[k], 0) < 0.9999) return;
    for (const [a, b] of kanten(t.punkte)) if (kanten(x.punkte).some(([c, d]) => (nah(a, d) && nah(b, c)) || (nah(a, c) && nah(b, d)))) aus.push({ teil: i, kante: [a, b] }, { teil: j, kante: [a, b] });
  }); });
  return aus;
}

export interface DachTeil {
  punkte: P3[];
  art: DachArt;
  /** Index des Hauses im Projekt, dem der Teil gehört (für die Malreihenfolge). */
  haus: number;
  /** Aussennormale (Länge 1). */
  normale: P3;
  /** Zu welcher Dachfläche ein Aufbau gehört (Index in `teile`): er wird gleich nach ihr gemalt. */
  auf?: number;
  /** Teil eines Quergiebels (dachgeschoss.ts): seine Stirn ist Fassade, sein Dach Ziegel, nicht Blech. */
  quer?: true;
  /** Liegt in dieser Öffnung (Index in `teile`): die Zeichnung schneidet ihn auf sie zu. */
  in?: number;
  /** Nur Loggia im Giebel: die Glastür in ihrer Rückwand, in die Ebene der Öffnung gezogen (Ansicht und Planset zeichnen sie). */
  glas?: P3[];
}

export interface Lukarne {
  haus: number; seite: Seite; /** Lage entlang der Seite im Haus (x), Meter. */ x0: number; x1: number; z0: number; z1: number;
  /** Grundfläche von der Front bis hinter ihren First, Landesnetz; darüber ihre Dachflächen (Oberkante). */
  fuss: Punkt[]; dach: P3[][];
  /** Rahmen neben dem Glas, Brüstung über `z0`, Sturz unter `z1`, Dicke des Dächleins. */
  rahmen: number; bruestung: number; sturz: number; dicke: number;
  /** Ein Quergiebel: er steht in der Flucht der Fassade und reicht bis auf den Boden des Dachgeschosses. */
  quer?: true;
}

export interface Dachmodell {
  teile: DachTeil[];
  lukarnen: Lukarne[];
  /** Höhe des Dachs an einem Punkt (über dem EG-Boden), null ausserhalb; `haus`: nur das Dach dieses Hauses. */
  hoehe: (p: Punkt, haus?: number) => number | null;
  /** Das Dach über einem Punkt dieses Hauses: sein eigenes oder das eines Flügels gleicher Höhe, wo es bis zur Kehle darüberläuft; null neben seinem eigenen. */
  ueber: (p: Punkt, haus: number) => number | null;
  /** First je Flügel (Höhe) und Traufe (Höhe an der Aussenwand). */
  fluegel: { haeuser: number[]; first: number; traufe: number; art: 'sattel' | 'walm'; enden: Ende[]; laenge: number; tiefe: number }[];
}

type Ende = 'walm' | 'giebel' | 'offen';
interface Fluegel {
  O: Punkt; ex: Punkt; ey: Punkt; L: number; T: number; /** Oberkante Dach an der Aussenwand (mit Kniestock `knie`). */ top: number; knie: number; t: number;
  art: 'sattel' | 'walm';
  enden: [Ende, Ende];
  /** Wie weit das Dach an einem offenen Ende in das andere Haus läuft (bis zu dessen First). */
  hinein: [number, number];
  /** Wo ein tieferes Dach anstösst: bis zu dieser Höhe hinunter reicht die Giebelwand (sonst null). */
  stoss: [number | null, number | null];
  /** Offenes Ende, das an ein höheres Haus stösst. */
  tiefer: [boolean, boolean];
  /** Häuser im Flügel mit ihrer Lage entlang x. */
  haeuser: { i: number; x0: number; x1: number }[];
}

const sub = (a: Punkt, b: Punkt): Punkt => [a[0] - b[0], a[1] - b[1]];
const dot = (a: Punkt, b: Punkt) => a[0] * b[0] + a[1] * b[1];
const EPS = 0.05;

/** Das Rechteck über der Aussenwand des obersten Vollgeschosses, im Landesnetz: Ursprung, Achsen, Länge, Tiefe. */
function hausRechteck(h: Haus, wand: number) {
  const { inLandesnetz, ex, ey } = achsen(h.koerper);
  const voll = h.grundrisse.filter(g => g.geschoss.art === 'voll');
  const g = voll.reduce((a, x) => (x.geschoss.bis > a.geschoss.bis ? x : a), voll[0]);
  const b = g.band;
  const x0 = b.x0 - wand, x1 = b.x1 + wand, y0 = b.y0 - wand, y1 = b.y1 + wand;
  const knie = kniestockVon(h);
  return { O: inLandesnetz([x0, y0]), ex, ey, L: x1 - x0, T: y1 - y0, top: g.geschoss.bis + knie, knie };
}

/** Konvexes Vieleck (2D) an einer Halbebene a·x + b·y + c ≤ 0 abschneiden (Sutherland-Hodgman). */
function schneiden(p: Punkt[], a: number, b: number, c: number): Punkt[] {
  const out: Punkt[] = [];
  const f = (q: Punkt) => a * q[0] + b * q[1] + c;
  for (let i = 0; i < p.length; i++) {
    const P = p[i], Q = p[(i + 1) % p.length], fp = f(P), fq = f(Q);
    if (fp <= 1e-9) out.push(P);
    if ((fp < -1e-9 && fq > 1e-9) || (fp > 1e-9 && fq < -1e-9)) { const s = fp / (fp - fq); out.push([P[0] + (Q[0] - P[0]) * s, P[1] + (Q[1] - P[1]) * s]); }
  }
  return out;
}

const flaeche2 = (q: Punkt[]) => q.reduce((u, a, i) => { const b = q[(i + 1) % q.length]; return u + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;

/** Normale nach Newell, Länge 1. */
export function normaleVon(p: P3[]): P3 {
  let x = 0, y = 0, z = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length];
    x += (a[1] - b[1]) * (a[2] + b[2]); y += (a[2] - b[2]) * (a[0] + b[0]); z += (a[0] - b[0]) * (a[1] + b[1]);
  }
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}

/** Eine Ebene eines Flügels: Abstand d(x, y) im Flügel, z = top + t·d. Als Funktion im Landesnetz: z = A·X + B·Y + C. */
type Ebene = { A: number; B: number; C: number };
function ebene(f: Fluegel, welche: 'vorn' | 'hinten' | 'anfang' | 'ende'): Ebene {
  // d im Flügel: vorn (Traufe y = 0) y, hinten T − y, anfang x, ende L − x; x = (P − O)·ex, y = (P − O)·ey.
  const [ux, uy] = welche === 'vorn' ? f.ey : welche === 'hinten' ? [-f.ey[0], -f.ey[1]] : welche === 'anfang' ? f.ex : [-f.ex[0], -f.ex[1]];
  const k = welche === 'hinten' ? f.T : welche === 'ende' ? f.L : 0;
  // d = u·(P − O) + k
  return { A: f.t * ux, B: f.t * uy, C: f.top + f.t * (k - ux * f.O[0] - uy * f.O[1]) };
}
const zVon = (e: Ebene, p: Punkt) => e.A * p[0] + e.B * p[1] + e.C;

/**
 * Das Dach eines Projekts. `neigung` und Dachform kommen aus der Gestalt jedes Hauses (sprache.ts); Häuser mit
 * Flachdach haben kein Dach hier. `wand`: Dicke der Aussenwand. `versatz`: Höhe des Bodens je Haus (Vorgabe: in der Figur).
 */
export function dachmodell(p: Pick<Bauprojekt, 'haeuser'>, wand = 0.4, versatz: number[] = versatzVon(p.haeuser)): Dachmodell {
  const v = VORDACH_DACH;
  const roh = p.haeuser.map((h, i) => ({ h, i, r: (r => ({ ...r, top: r.top + versatz[i] }))(hausRechteck(h, wand)), g: h.gestalt })).filter(x => x.g && x.g.dach !== 'flach' && x.g.neigung);
  /** Ein Kopfbau (sprache.ts): sein First läuft quer, auch wenn ein anderes Haus an seine Stirn stösst. */
  const kopf = (i: number) => !!p.haeuser[i].gestalt?.firstQuer && p.haeuser[i].gestalt!.dach === 'sattel';
  // ---- Flügel: Häuser in einer Flucht, gleich tief und aneinander, werden ein Flügel.
  const fluegel: Fluegel[] = [];
  for (const x of roh) {
    const t = Math.tan((x.g!.neigung! * Math.PI) / 180);
    const art = x.g!.dach === 'walm' ? 'walm' : 'sattel', quer = kopf(x.i);
    const { O, ex, ey, L, T } = x.r;
    const neu: Fluegel = { O, ex, ey, L, T, top: x.r.top, knie: x.r.knie, t, art, enden: [art === 'walm' ? 'walm' : 'giebel', art === 'walm' ? 'walm' : 'giebel'], hinein: [0, 0], stoss: [null, null], tiefer: [false, false], haeuser: [{ i: x.i, x0: 0, x1: L }] };
    const passt = quer ? undefined : fluegel.find(f => {
      if (kopf(f.haeuser[0].i)) return false;
      if (Math.abs(f.ex[0] * neu.ex[1] - f.ex[1] * neu.ex[0]) > 0.01 || Math.abs(f.T - neu.T) > EPS || Math.abs(f.top - neu.top) > EPS || f.art !== neu.art) return false;
      // Gleiche Flucht quer und Enden aneinander, in der Richtung des Flügels f.
      const oy = dot(sub(neu.O, f.O), f.ey) + (dot(neu.ey, f.ey) < 0 ? -neu.T : 0);
      if (Math.abs(oy) > EPS) return false;
      const a0 = dot(sub(neu.O, f.O), f.ex), a1 = a0 + neu.L * Math.sign(dot(neu.ex, f.ex));
      const lo = Math.min(a0, a1), hi = Math.max(a0, a1);
      return Math.abs(lo - f.L) < EPS || Math.abs(hi) < EPS;
    });
    if (!passt) { fluegel.push(neu); continue; }
    const a0 = dot(sub(neu.O, passt.O), passt.ex), a1 = a0 + neu.L * Math.sign(dot(neu.ex, passt.ex));
    const lo = Math.min(a0, a1), hi = Math.max(a0, a1);
    if (Math.abs(hi) < EPS) {
      // Davor angebaut: der Ursprung rückt an den Anfang des neuen Hauses.
      passt.O = [passt.O[0] + passt.ex[0] * lo, passt.O[1] + passt.ex[1] * lo];
      passt.haeuser = [{ i: x.i, x0: 0, x1: -lo }, ...passt.haeuser.map(q => ({ ...q, x0: q.x0 - lo, x1: q.x1 - lo }))];
      passt.L += -lo;
    } else { passt.haeuser.push({ i: x.i, x0: passt.L, x1: passt.L + (hi - lo) }); passt.L += hi - lo; }
  }
  // ---- Der First läuft längs der längeren Seite: ein Flügel, der tiefer als lang ist, wird gedreht (Rechtssystem
  // bleibt), ausser er ist mit einem Ende an ein anderes Haus angebaut (Winkel): dann läuft sein First vom anderen weg.
  const amAnderen = (f: Fluegel, e: 0 | 1) => {
    const mitte: Punkt = [f.O[0] + f.ex[0] * (e ? f.L : 0) + f.ey[0] * f.T / 2, f.O[1] + f.ex[1] * (e ? f.L : 0) + f.ey[1] * f.T / 2];
    return fluegel.some(g => g !== f && (() => { const y = dot(sub(mitte, g.O), g.ey), x = dot(sub(mitte, g.O), g.ex); return x >= -EPS && x <= g.L + EPS && y >= -EPS && y <= g.T + EPS; })());
  };
  // Stirn an Stirn mit einem Haus anderer Tiefe oder in einer anderen Flucht (versetztes Haus, Flügel): jedes behält seinen First und seinen ganzen
  // Giebel, und an der Fuge steht kein Dach vor. Mit dem Ortgang von 0.40 m steckte das höhere Dach sonst im tieferen daneben.
  const stirnAn = (f: Fluegel, e: 0 | 1) => fluegel.some(g => {
    if (g === f || Math.abs(f.ex[0] * g.ex[1] - f.ex[1] * g.ex[0]) > 0.01) return false;
    const P: Punkt = [f.O[0] + f.ex[0] * (e ? f.L : 0), f.O[1] + f.ex[1] * (e ? f.L : 0)], x = dot(sub(P, g.O), g.ex), a = dot(sub(P, g.O), g.ey), b = a + f.T * Math.sign(dot(f.ey, g.ey));
    if (Math.abs(x) > EPS && Math.abs(x - g.L) > EPS) return false;
    return Math.min(Math.max(a, b), g.T) - Math.max(Math.min(a, b), 0) > 0.3 && (Math.abs(f.T - g.T) > EPS || Math.abs(Math.min(a, b)) > EPS);
  });
  const vorher = new Map(fluegel.map(f => [f, stirnAn(f, 0) || stirnAn(f, 1)])), kopfbauten = fluegel.filter(f => kopf(f.haeuser[0].i));
  for (const f of [...kopfbauten, ...fluegel.filter(x => !kopfbauten.includes(x))]) {
    if (!kopfbauten.includes(f) && (vorher.get(f) || f.T <= f.L + 1e-6 || amAnderen(f, 0) || amAnderen(f, 1) || f.haeuser.length > 1)) continue;
    f.O = [f.O[0] + f.ex[0] * f.L, f.O[1] + f.ex[1] * f.L];
    [f.ex, f.ey] = [f.ey, [-f.ex[0], -f.ex[1]]];
    [f.L, f.T] = [f.T, f.L];
    f.haeuser = f.haeuser.map(q => ({ ...q, x0: 0, x1: f.L }));
  }
  const frontal = new Map(fluegel.map(f => [f, [stirnAn(f, 0), stirnAn(f, 1)]]));
  // ---- Offene Enden: ein Ende, das auf der Längsseite eines anderen Flügels steht, läuft in dessen Dach bis zum First.
  for (const f of fluegel) for (const e of [0, 1] as const) {
    if (frontal.get(f)![e]) { f.enden[e] = 'giebel'; continue; }
    const mitte: Punkt = [f.O[0] + f.ex[0] * (e ? f.L : 0) + f.ey[0] * f.T / 2, f.O[1] + f.ex[1] * (e ? f.L : 0) + f.ey[1] * f.T / 2];
    for (const g of fluegel) {
      if (g === f) continue;
      const y = dot(sub(mitte, g.O), g.ey), x = dot(sub(mitte, g.O), g.ex);
      // Ein Dach, das höher liegt, läuft nicht ins tiefere, sondern endet an seiner Giebelwand.
      const hoeher = f.top > g.top + EPS, gleich = Math.abs(f.top - g.top) <= EPS;
      const anStirn = (Math.abs(x) < EPS || Math.abs(x - g.L) < EPS) && y > EPS && y < g.T - EPS && Math.abs(dot(f.ex, g.ey)) < 0.01;
      if (anStirn && !gleich) {
        if (hoeher) { f.enden[e] = 'giebel'; f.stoss[e] = g.top; } else { f.enden[e] = 'offen'; f.hinein[e] = 0; }
        continue;
      }
      if (x < -EPS || x > g.L + EPS) continue;
      if (Math.abs(y) < EPS || Math.abs(y - g.T) < EPS) {
        if (hoeher) { f.enden[e] = 'giebel'; f.stoss[e] = g.top; } else { f.enden[e] = 'offen'; f.hinein[e] = g.T / 2; f.tiefer[e] = !gleich; }
      }
    }
  }
  // ---- Flächen je Flügel: jede Ebene dort, wo sie die tiefste des Flügels ist, über dem Grundriss mit Vorstand.
  type Stueck = { f: Fluegel; welche: 'vorn' | 'hinten' | 'anfang' | 'ende'; e: Ebene; poly: Punkt[]; haus: number };
  const stuecke: Stueck[] = [];
  const welt = (f: Fluegel, x: number, y: number): Punkt => [f.O[0] + f.ex[0] * x + f.ey[0] * y, f.O[1] + f.ex[1] * x + f.ey[1] * y];
  for (const f of fluegel) {
    const an = frontal.get(f)!, xs = f.enden[0] === 'offen' ? -f.hinein[0] : f.stoss[0] != null || an[0] ? 0 : -v, xe = f.enden[1] === 'offen' ? f.L + f.hinein[1] : f.stoss[1] != null || an[1] ? f.L : f.L + v;
    const grund: Punkt[] = [[xs, -v], [xe, -v], [xe, f.T + v], [xs, f.T + v]];
    const aktiv: ('vorn' | 'hinten' | 'anfang' | 'ende')[] = ['vorn', 'hinten', ...(f.enden[0] === 'walm' ? ['anfang' as const] : []), ...(f.enden[1] === 'walm' ? ['ende' as const] : [])];
    // d im Flügel als a·x + b·y + c
    const d = (w: string): [number, number, number] => w === 'vorn' ? [0, 1, 0] : w === 'hinten' ? [0, -1, f.T] : w === 'anfang' ? [1, 0, 0] : [-1, 0, f.L];
    for (const w of aktiv) {
      let poly = grund;
      for (const k of aktiv) if (k !== w) { const [a1, b1, c1] = d(w), [a2, b2, c2] = d(k); poly = schneiden(poly, a1 - a2, b1 - b2, c1 - c2); }
      if (poly.length < 3 || Math.abs(flaeche2(poly)) < 1e-4) continue;
      // Je Haus des Flügels ein Stück (Malreihenfolge je Haus); das erste und letzte Haus nehmen den Vorstand mit.
      f.haeuser.forEach((hq, n) => {
        let q = poly;
        if (n > 0) q = schneiden(q, -1, 0, hq.x0);
        if (n < f.haeuser.length - 1) q = schneiden(q, 1, 0, -hq.x1);
        // Läuft das Dach tiefer in die Wand eines höheren Teils, endet sein Vorstand an dessen Wand (sonst lief die
        // Traufe des Flügels vor der Fassade des Haupthauses weiter): im anderen Haus nur die eigene Breite.
        const teileQ = [q];
        for (const e of [0, 1] as const) if (f.tiefer[e]) {
          const [a, c] = e ? [1, -f.L] : [-1, 0];
          const rest = teileQ.pop()!;
          teileQ.push(schneiden(schneiden(schneiden(rest, -a, 0, -c), 0, -1, 0), 0, 1, -f.T), schneiden(rest, a, 0, c));
        }
        for (const x of teileQ) if (x.length >= 3 && Math.abs(flaeche2(x)) > 1e-4) stuecke.push({ f, welche: w, e: ebene(f, w), poly: x.map(([x, y]) => welt(f, x, y)), haus: hq.i });
      });
    }
  }
  // ---- Verdeckt: was unter einer Fläche eines anderen Flügels liegt.
  const teile: DachTeil[] = [];
  for (const s of stuecke) {
    const decken: Punkt[][] = [];
    for (const o of stuecke) {
      if (o.f === s.f) continue;
      // Wo o höher liegt als s: (o − s)(P) > 0  ⇔  (s − o)(P) < 0.
      // Liegen die Dächer verschieden hoch, deckt nur, was über dem Haus liegt: der Vorstand der höheren Traufe steht frei
      // über dem tieferen Dach, das darunter bis an die Wand reicht.
      let deckt = o.poly;
      if (Math.abs(o.f.top - s.f.top) > EPS) {
        const { O, ex, ey, L, T, hinein } = o.f, ax = dot(O, ex), ay = dot(O, ey);
        // Samt dem Stück, das über das andere Haus bis zur Kehle läuft.
        for (const [n, c] of [[ex, -ax - L - hinein[1]], [[-ex[0], -ex[1]], ax - hinein[0]], [ey, -ay - T], [[-ey[0], -ey[1]], ay]] as [Punkt, number][]) deckt = schneiden(deckt, n[0], n[1], c);
        if (deckt.length < 3) continue;
      }
      const q = schneiden(deckt, s.e.A - o.e.A, s.e.B - o.e.B, s.e.C - o.e.C + 1e-3);
      if (q.length >= 3 && Math.abs(flaeche2(q)) > 1e-4) decken.push(q);
    }
    const sicht = decken.length ? ohne([[s.poly]], ...decken.map(q => [[q]])) : [[s.poly]];
    for (const vi of sicht) {
      const ring = vi[0];
      if (!ring || ring.length < 3 || Math.abs(flaeche2(ring)) < 0.01) continue;
      const pk: P3[] = ring.map(q => [q[0], q[1], zVon(s.e, q)]);
      let n = normaleVon(pk);
      if (n[2] < 0) { pk.reverse(); n = normaleVon(pk); }
      teile.push({ punkte: pk, art: 'ziegel', haus: s.haus, normale: n });
    }
  }
  const hoehe = (pt: Punkt, haus?: number): number | null => {
    let z: number | null = null;
    for (const s of stuecke) if ((haus == null || s.haus === haus) && innen(s.poly, pt)) { const h = zVon(s.e, pt); if (z == null || h > z) z = h; }
    return z;
  };
  const ueber = (pt: Punkt, haus: number): number | null => {
    const eigen = hoehe(pt, haus), top = fluegel.find(f => f.haeuser.some(q => q.i === haus))?.top;
    if (eigen == null || top == null) return eigen;
    // Liegt das andere Dach höher oder tiefer, zählt nur das Stück über seinem Haus und bis zur Kehle, nicht sein Vorstand: wie oben beim Verdecken.
    const ueberIhm = (f: Fluegel) => { const x = dot(sub(pt, f.O), f.ex), y = dot(sub(pt, f.O), f.ey); return x >= -f.hinein[0] - EPS && x <= f.L + f.hinein[1] + EPS && y >= -EPS && y <= f.T + EPS; };
    return stuecke.reduce((z, s) => ((Math.abs(s.f.top - top) < EPS || ueberIhm(s.f)) && innen(s.poly, pt) ? Math.max(z, zVon(s.e, pt)) : z), eigen);
  };
  // ---- Giebel aus Mauerwerk an den Enden des Satteldachs.
  for (const f of fluegel) for (const e of [0, 1] as const) {
    if (f.enden[e] !== 'giebel') continue;
    const x = e ? f.L : 0, zf = f.top + f.t * f.T / 2;
    const a = welt(f, x, 0), b = welt(f, x, f.T), c = welt(f, x, f.T / 2);
    // Stösst ein tieferes Dach an, reicht die Wand bis auf dieses hinunter; der Kniestock hat seine eigene Fläche.
    const zu = f.stoss[e] == null ? null : Math.min(f.stoss[e]!, f.top);
    const pk: P3[] = zu == null ? [[a[0], a[1], f.top], [b[0], b[1], f.top], [c[0], c[1], zf]]
      : [[a[0], a[1], zu], [b[0], b[1], zu], [b[0], b[1], f.top], [c[0], c[1], zf], [a[0], a[1], f.top]];
    let n = normaleVon(pk);
    const aussen: Punkt = e ? f.ex : [-f.ex[0], -f.ex[1]];
    if (n[0] * aussen[0] + n[1] * aussen[1] < 0) { pk.reverse(); n = normaleVon(pk); }
    const haus = e ? f.haeuser[f.haeuser.length - 1].i : f.haeuser[0].i;
    teile.push({ punkte: pk, art: 'giebel', haus, normale: n });
  }
  // ---- Kniestock: die Aussenwand über dem obersten Vollgeschoss bis zur Traufe, rundum, ausser wo ein Haus anstösst.
  for (const f of fluegel) {
    const { L, T, top, knie } = f, u = top - knie;
    const wand = (a: [number, number], b: [number, number], haus: number, aus: Punkt) => {
      const A = welt(f, a[0], a[1]), B = welt(f, b[0], b[1]);
      const pk: P3[] = [[A[0], A[1], u], [B[0], B[1], u], [B[0], B[1], top], [A[0], A[1], top]];
      let n = normaleVon(pk);
      if (n[0] * aus[0] + n[1] * aus[1] < 0) { pk.reverse(); n = normaleVon(pk); }
      teile.push({ punkte: pk, art: 'knie', haus, normale: n });
    };
    for (const hq of f.haeuser) { wand([hq.x0, 0], [hq.x1, 0], hq.i, [-f.ey[0], -f.ey[1]]); wand([hq.x0, T], [hq.x1, T], hq.i, f.ey); }
    if (f.enden[0] !== 'offen') wand([0, 0], [0, T], f.haeuser[0].i, [-f.ex[0], -f.ex[1]]);
    if (f.enden[1] !== 'offen') wand([L, 0], [L, T], f.haeuser[f.haeuser.length - 1].i, f.ex);
  }
  // ---- Lukarnen: nur im Dachgeschoss, an den Traufseiten, auf Fensterachsen; nur wo die ganze Lukarne auf derselben
  // Dachfläche steht (nicht über einem Walm oder einer Kehle).
  const lukarnen: Lukarne[] = [];
  /**
   * Ein Quergiebel: die Fassade geht über die Traufe hinaus und endet in einem Giebel mit der Neigung des Dachs; dahinter läuft sein Satteldach bis zur Kehle
   * in die Dachfläche. Davor steht keine Traufe vor: das Dach ist dort bis an die Fassade ausgeschnitten.
   */
  function quergiebelSetzen(f: Fluegel, haus: number, fe: Fenster, seite: Seite, vorneF: boolean, xm: number) {
    const b = fe.quergiebel![1] - fe.quergiebel![0], a = xm - b / 2, e = xm + b / 2, boden = f.top - f.knie, z1 = boden + QUERGIEBEL.wand, zf = z1 + (f.t * b) / 2, vs = QUERGIEBEL.vorstand, ins = (y: number) => (vorneF ? y : f.T - y);
    const W = (x: number, y: number, z: number): P3 => { const q = welt(f, x, ins(y)); return [q[0], q[1], z]; }, hinten = (z: number) => (z - f.top) / f.t, zl = z1 - f.t * vs, wo = z1 - QUERGIEBEL.dicke, go = zf - QUERGIEBEL.dicke;
    const raus: P3 = vorneF ? [-f.ey[0], -f.ey[1], 0] : [f.ey[0], f.ey[1], 0], links: P3 = [-f.ex[0], -f.ex[1], 0], rechts: P3 = [f.ex[0], f.ex[1], 0];
    // Die Ziegelfläche dahinter verliert ihren Vorstand vor dem Giebel.
    const weg: Punkt[] = [[a - vs, -2], [e + vs, -2], [e + vs, 0], [a - vs, 0]].map(([x, y]) => welt(f, x, ins(y)));
    for (const t of [...teile]) if (t.art === 'ziegel' && t.haus === haus) {
      const rest = ohne([[t.punkte.map(q => [q[0], q[1]] as Punkt)]], [[weg]]).map(v => v[0]).filter(r => Math.abs(flaeche2(r)) > 0.01);
      if (rest.length === 1 && Math.abs(Math.abs(flaeche2(rest[0])) - Math.abs(flaeche2(t.punkte.map(q => [q[0], q[1]] as Punkt)))) < 1e-4) continue;
      const z = (q: Punkt) => t.punkte[0][2] - (t.normale[0] * (q[0] - t.punkte[0][0]) + t.normale[1] * (q[1] - t.punkte[0][1])) / t.normale[2];
      const neu = rest.map((r): DachTeil => { let pk = r.map((q): P3 => [q[0], q[1], z(q)]); if (normaleVon(pk)[2] < 0) pk = pk.reverse(); return { ...t, punkte: pk }; });
      teile.splice(teile.indexOf(t), 1, neu[0]); teile.push(...neu.slice(1));
    }
    const auf = teile.findIndex(t => t.art === 'ziegel' && t.haus === haus && innen(t.punkte.map(q => [q[0], q[1]] as Punkt), welt(f, xm, ins(0.5))));
    const push = (pk: P3[], art: DachArt, aussen: P3) => { let n = normaleVon(pk); if (n[0] * aussen[0] + n[1] * aussen[1] + n[2] * aussen[2] < 0) { pk.reverse(); n = normaleVon(pk); } teile.push({ punkte: pk, art, haus, normale: n, quer: true, ...(auf >= 0 ? { auf } : {}) }); };
    // Die Mauern enden unter seinem Dach.
    push([W(a, 0, f.top), W(e, 0, f.top), W(e, 0, wo), W(xm, 0, go), W(a, 0, wo)], 'lukarneWand', raus);
    const g0 = xm - Math.hypot(fe.b[0] - fe.a[0], fe.b[1] - fe.a[1]) / 2, g1 = 2 * xm - g0;
    push([W(g0, 0, boden), W(g1, 0, boden), W(g1, 0, boden + fe.oben!), W(g0, 0, boden + fe.oben!)], 'lukarneFenster', raus);
    push([W(a, 0, f.top), W(a, 0, wo), W(a, hinten(wo), wo)], 'lukarneWand', links);
    push([W(e, 0, f.top), W(e, 0, wo), W(e, hinten(wo), wo)], 'lukarneWand', rechts);
    const d1 = (): P3[] => [W(a - vs, -vs, zl), W(xm, -vs, zf), W(xm, hinten(zf), zf), W(a - vs, hinten(zl), zl)], d2 = (): P3[] => [W(xm, -vs, zf), W(e + vs, -vs, zl), W(e + vs, hinten(zl), zl), W(xm, hinten(zf), zf)];
    push(d1(), 'lukarneDach', [0, 0, 1]); push(d2(), 'lukarneDach', [0, 0, 1]);
    lukarnen.push({ haus, seite, x0: fe.quergiebel![0], x1: fe.quergiebel![1], z0: f.top, z1, rahmen: g0 - a, bruestung: boden - f.top, sturz: z1 - boden - fe.oben!, dicke: QUERGIEBEL.dicke, quer: true,
      fuss: [[a, 0], [e, 0], [e, hinten(zf)], [a, hinten(zf)]].map(([x, y]) => welt(f, x, ins(y))), dach: [d1(), d2()] });
  }
  for (const f of fluegel) for (const hq of f.haeuser) {
    const h = p.haeuser[hq.i];
    if (!h.grundrisse.some(g => g.geschoss.art === 'attika')) continue;
    const ha = achsen(h.koerper);
    const lokal = (q: Punkt): Punkt => [dot(sub(q, f.O), f.ex), dot(sub(q, f.O), f.ey)];
    const voll = h.grundrisse.filter(g => g.geschoss.art === 'voll');
    const oben = voll.reduce((a, x) => (x.geschoss.bis > a.geschoss.bis ? x : a), voll[0]);
    for (const seite of ['vorn', 'hinten'] as const) {
      // Das geplante Dachgeschoss sagt selbst, wo seine Lukarnen und Dachfenster sitzen (dachgeschoss.ts).
      const dgFenster = h.dachraum ? h.grundrisse.filter(g => g.dachraum).flatMap(g => g.wohnungen).flatMap(w => w.raeume).flatMap(r => r.fenster).filter(fe => fe.seite === seite) : null;
      // Die Traufe dieser Seite im Flügel: y = 0 (vorn im Flügel) oder y = T.
      const schema = [...oben.wohnungen.flatMap(w => w.raeume), ...oben.kerne.map(c => c.treppenhaus)].flatMap(r => r.fenster).filter(fe => fe.seite === seite);
      const fenster = dgFenster ?? schema;
      if (!fenster.length) continue;
      const mitten = fenster.map(fe => lokal(ha.inLandesnetz([(fe.a[0] + fe.b[0]) / 2, (fe.a[1] + fe.b[1]) / 2])));
      const traufeY = mitten[0][1] < f.T / 2 ? 0 : f.T;
      const host: 'vorn' | 'hinten' = traufeY === 0 ? 'vorn' : 'hinten';
      const ins = (yy: number) => (traufeY === 0 ? yy : f.T - yy);
      const mitteVon = (fe: (typeof fenster)[number]) => lokal(ha.inLandesnetz([(fe.a[0] + fe.b[0]) / 2, (fe.a[1] + fe.b[1]) / 2]))[0];
      const xs = dgFenster ? dgFenster.filter(fe => fe.dach === 'lukarne' && !fe.quergiebel).map(mitteVon) : [...new Set(mitten.map(m => Math.round(m[0] * 10) / 10))].sort((a, b) => Math.abs(a - (hq.x0 + hq.x1) / 2) - Math.abs(b - (hq.x0 + hq.x1) / 2));
      const z0 = f.top + LUKARNE.ueberTraufe, z1 = z0 + LUKARNE.hoehe;
      // Auf flachen Dächern sähe das Satteldächlein von oben wie eine Pfeilspitze aus, weil es weit in die Dachfläche hineinläuft:
      // dort trägt die Lukarne ein flaches Blechdach (Abnahme 25. Dezember).
      const flach = f.t < Math.tan((LUKARNE_FLACH_BIS * Math.PI) / 180), firstL = flach ? LUKARNE_BLECH : LUKARNE.first;
      for (const fe of dgFenster ?? []) if (fe.dach === 'lukarne' && fe.quergiebel) quergiebelSetzen(f, hq.i, fe, seite, traufeY === 0, mitteVon(fe));
      if (f.top + f.t * f.T / 2 - firstL < z1) continue;
      const yf = (z0 - f.top) / f.t, yr = (z1 + firstL - f.top) / f.t;
      const e = ebene(f, host);
      const gesetzt: number[] = [];
      for (const xm of xs) {
        // Den zulässigen Anteil kennt die Planung aus der Bauordnung (Maur: die Hälfte); hier gilt er nur für das Schema ohne geplantes
        // Dachgeschoss. Sonst liess das Dach eine Lukarne weg, die der Grundriss zeichnet (26. Dezember, Tägernhügel 7: 6 im Plan, 5 im Dach).
        if (!dgFenster && (gesetzt.length + 1) * LUKARNE.breite > (hq.x1 - hq.x0) * LUKARNE.anteil + 1e-9) break;
        if (gesetzt.some(g => Math.abs(g - xm) < LUKARNE.breite + LUKARNE.abstand - 1e-6)) continue;
        const x0 = xm - LUKARNE.breite / 2 - LUKARNE.vorstand, x1 = xm + LUKARNE.breite / 2 + LUKARNE.vorstand;
        if (x0 < hq.x0 + 0.5 || x1 > hq.x1 - 0.5) continue;
        const ecken: Punkt[] = [[x0, ins(yf)], [x1, ins(yf)], [x0, ins(yr)], [x1, ins(yr)]].map(([x, y]) => welt(f, x, y));
        if (!ecken.every(q => { const z = hoehe(q); return z != null && Math.abs(z - zVon(e, q)) < 1e-3; })) continue;
        gesetzt.push(xm);
      }
      for (const xm of gesetzt) {
        const a = xm - LUKARNE.breite / 2, b = xm + LUKARNE.breite / 2;
        const W = (x: number, y: number, z: number): P3 => { const q = welt(f, x, ins(y)); return [q[0], q[1], z]; };
        const auf = teile.findIndex(t => t.art === 'ziegel' && t.haus === hq.i && innen(t.punkte.map(q => [q[0], q[1]] as Punkt), welt(f, xm, ins(yf + 0.5))));
        const yb = (z1 - f.top) / f.t;
        const zf = z1 + firstL;
        const push = (pk: P3[], art: DachArt, aussen?: P3) => {
          let n = normaleVon(pk);
          if (aussen && n[0] * aussen[0] + n[1] * aussen[1] + n[2] * aussen[2] < 0) { pk.reverse(); n = normaleVon(pk); }
          teile.push({ punkte: pk, art, haus: hq.i, normale: n, ...(auf >= 0 ? { auf } : {}) });
        };
        const raus3: P3 = (() => { const q = traufeY === 0 ? [-f.ey[0], -f.ey[1]] : f.ey; return [q[0], q[1], 0]; })();
        const links3: P3 = [-f.ex[0], -f.ex[1], 0], rechts3: P3 = [f.ex[0], f.ex[1], 0];
        // Front mit Giebeldreieck, Fenster, Wangen, Dach.
        push(flach ? [W(a, yf, z0), W(b, yf, z0), W(b, yf, z1), W(a, yf, z1)] : [W(a, yf, z0), W(b, yf, z0), W(b, yf, z1), W(xm, yf, zf - 0.05), W(a, yf, z1)], 'lukarneWand', raus3);
        const lr = LUKARNE.rahmen, lu = z0 + LUKARNE.bruestung, lo = z1 - LUKARNE.sturz;
        push([W(a + lr, yf, lu), W(b - lr, yf, lu), W(b - lr, yf, lo), W(a + lr, yf, lo)], 'lukarneFenster', raus3);
        push([W(a, yf, z0), W(a, yf, z1), W(a, yb, z1)], 'lukarneWand', links3);
        push([W(b, yf, z0), W(b, yb, z1), W(b, yf, z1)], 'lukarneWand', rechts3);
        const yv = yf - LUKARNE.vorstand;
        const zl = z1 - LUKARNE.vorstand * (LUKARNE.first / (LUKARNE.breite / 2)), v = LUKARNE.vorstand;
        if (flach) {
          push([W(a - v, yv, zf), W(b + v, yv, zf), W(b + v, yr, zf), W(a - v, yr, zf)], 'lukarneDach', [0, 0, 1]);
          push([W(a - v, yv, z1), W(b + v, yv, z1), W(b + v, yv, zf), W(a - v, yv, zf)], 'lukarneDach', raus3);
          for (const [x, r] of [[a - v, links3], [b + v, rechts3]] as [number, P3][]) push([W(x, yv, z1), W(x, yb, z1), W(x, yr, zf), W(x, yv, zf)], 'lukarneDach', r);
        } else {
        push([W(a - LUKARNE.vorstand, yv, zl), W(xm, yv, zf), W(xm, yr, zf), W(a - LUKARNE.vorstand, (zl - f.top) / f.t, zl)], 'lukarneDach', [0, 0, 1]);
        push([W(xm, yv, zf), W(b + LUKARNE.vorstand, yv, zl), W(b + LUKARNE.vorstand, (zl - f.top) / f.t, zl), W(xm, yr, zf)], 'lukarneDach', [0, 0, 1]);
        }
        // In der Lage des Hauses (für die Ansicht).
        const hl = (x: number) => { const q = welt(f, x, ins(yf)); const ex = ha.ex; return dot(sub(q, h.koerper.mitte), ex) + h.koerper.laenge / 2; };
        const xa = hl(a), xb = hl(b);
        const hinten = (zl - f.top) / f.t;
        lukarnen.push({ haus: hq.i, seite, x0: Math.min(xa, xb), x1: Math.max(xa, xb), z0, z1, rahmen: lr, bruestung: LUKARNE.bruestung, sturz: LUKARNE.sturz, dicke: LUKARNE_BLECH,
          fuss: [[a, yf], [b, yf], [b, yr], [a, yr]].map(([x, y]) => welt(f, x, ins(y))),
          dach: flach ? [[W(a - v, yv, zf), W(b + v, yv, zf), W(b + v, yr, zf), W(a - v, yr, zf)]] : [[W(a - v, yv, zl), W(xm, yv, zf), W(xm, yr, zf), W(a - v, hinten, zl)], [W(xm, yv, zf), W(b + v, yv, zl), W(b + v, hinten, zl), W(xm, yr, zf)]] });
      }
    }
  }
  // ---- Fenster des Dachgeschosses in der Dachfläche und im Giebel, aus seinen Räumen; 3 cm vor der Fläche.
  for (const f of fluegel) for (const hq of f.haeuser) {
    const h = p.haeuser[hq.i];
    if (!h.dachraum) continue;
    const ha = achsen(h.koerper), boden = f.top - f.knie;
    // Eine Loggia im Giebel ist eine Öffnung in der Giebelwand bis zum Boden (aussenplatz.ts), sonst wie ein Giebelfenster.
    const raeume = h.grundrisse.filter(g => g.dachraum).flatMap(g => [...g.kerne.map(c => c.treppenhaus), ...g.wohnungen.flatMap(w => w.raeume)]);
    type Oeffnung = Fenster & { loggia?: true; glas?: Fenster };
    const amGiebel = giebelSeiten(h.dachraum);
    const oeffnung = (r: Raum): Oeffnung[] => (r.offen ?? []).filter(s => amGiebel.includes(s)).map(s => {
      const t = r.teile[0], x = s === 'anfang' ? t.x0 : t.x1, y = s === 'hinten' ? t.y0 : t.y1, quer = s === 'vorn' || s === 'hinten', glas = raeume.flatMap(q => q.fenster).find(q => q.seite === 'loggia' && q.zu === s && [q.a, q.b].every(e => e[0] > t.x0 - 0.2 && e[0] < t.x1 + 0.2 && e[1] > t.y0 - 0.2 && e[1] < t.y1 + 0.2));
      return { a: quer ? [t.x0, y] : [x, t.y0], b: quer ? [t.x1, y] : [x, t.y1], seite: s, dach: 'giebel', oben: r.oben, flaeche: (quer ? t.x1 - t.x0 : t.y1 - t.y0) * (r.oben ?? 0), loggia: true, ...(glas?.oben != null ? { glas } : {}) };
    });
    for (const fe of [...raeume.flatMap(r => r.fenster), ...raeume.filter(r => r.art === 'loggia' && r.oben).flatMap(oeffnung)] as Oeffnung[]) {
      const q = ([fe.a, fe.b] as Punkt[]).map(x => { const w = sub(ha.inLandesnetz(x), f.O); return [dot(w, f.ex), dot(w, f.ey)] as Punkt; });
      if (fe.dach === 'dachfenster') {
        const xm = (q[0][0] + q[1][0]) / 2, vorn = q[0][1] < f.T / 2, cos = 1 / Math.hypot(1, f.t);
        const y0 = (boden + DACHFENSTER.unten + 0.4 - f.top) / f.t, y1 = y0 + DACHFENSTER.laenge * cos, e = ebene(f, vorn ? 'vorn' : 'hinten');
        const ecke = (x: number, y: number): P3 => { const w = welt(f, x, vorn ? y : f.T - y); return [w[0], w[1], zVon(e, w) + 0.03]; };
        const b = DACHFENSTER.breite / 2, pk = [ecke(xm - b, y0), ecke(xm + b, y0), ecke(xm + b, y1), ecke(xm - b, y1)];
        if (!pk.every(x => { const z = hoehe([x[0], x[1]]); return z != null && Math.abs(z + 0.03 - x[2]) < 1e-3; })) continue;
        const m = welt(f, xm, vorn ? (y0 + y1) / 2 : f.T - (y0 + y1) / 2), auf = teile.findIndex(t => t.art === 'ziegel' && t.haus === hq.i && innen(t.punkte.map(x => [x[0], x[1]] as Punkt), m));
        let n = normaleVon(pk);
        if (n[2] < 0) { pk.reverse(); n = normaleVon(pk); }
        teile.push({ punkte: pk, art: 'dachFenster', haus: hq.i, normale: n, ...(auf >= 0 ? { auf } : {}) });
      }
      if (fe.dach === 'giebel' && fe.oben != null) {
        const ende = q[0][0] > f.L / 2 ? 1 : 0;
        if (f.enden[ende] !== 'giebel') continue;
        const hoch = fe.flaeche / Math.max(0.01, Math.abs(q[1][1] - q[0][1])), x = ende ? f.L + 0.03 : -0.03, aus: Punkt = ende ? f.ex : [-f.ex[0], -f.ex[1]];
        const A = welt(f, x, q[0][1]), B = welt(f, x, q[1][1]), zo = boden + fe.oben, zu = zo - hoch;
        const pk: P3[] = [[A[0], A[1], zu], [B[0], B[1], zu], [B[0], B[1], zo], [A[0], A[1], zo]];
        let n = normaleVon(pk);
        if (n[0] * aus[0] + n[1] * aus[1] < 0) { pk.reverse(); n = normaleVon(pk); }
        const tuer = fe.glas && ((g): P3[] => { const [y0, y1] = [g.a, g.b].map(e => dot(sub(ha.inLandesnetz(e), f.O), f.ey)), o = boden + g.oben!, u = boden + (g.unten ?? Math.max(0, g.oben! - g.flaeche / Math.max(0.01, Math.abs(y1 - y0)))), [P, Q] = [welt(f, x, y0), welt(f, x, y1)]; return [[P[0], P[1], u], [Q[0], Q[1], u], [Q[0], Q[1], o], [P[0], P[1], o]]; })(fe.glas);
        const auf = teile.findIndex(t => t.art === 'giebel' && t.normale[0] * aus[0] + t.normale[1] * aus[1] > 0.99 && Math.abs((t.punkte[0][0] - A[0]) * aus[0] + (t.punkte[0][1] - A[1]) * aus[1]) < 0.1);
        teile.push({ punkte: pk, art: fe.loggia ? 'giebelLoggia' : 'giebelFenster', haus: hq.i, normale: n, ...(auf >= 0 ? { auf } : {}), ...(tuer ? { glas: tuer } : {}) });
      }
    }
  }
  // ---- Dacheinschnitte und der Schachtkopf des Lifts aus dem Grundriss des Dachgeschosses.
  for (const f of fluegel) for (const hq of f.haeuser) {
    const h = p.haeuser[hq.i], dr = h.dachraum;
    if (!dr) continue;
    const ha = achsen(h.koerper), boden = f.top - f.knie, T = h.koerper.tiefe, quer = !!dr.quer;
    const W = (x: number, y: number, z: number): P3 => { const q = ha.inLandesnetz([x, y]); return [q[0], q[1], z]; };
    const oben = (y: number) => f.top + f.t * Math.min(y, T - y);
    const push = (pk: P3[], art: DachArt, aus: P3, mehr: Partial<DachTeil>) => { let n = normaleVon(pk); if (n[0] * aus[0] + n[1] * aus[1] + n[2] * aus[2] < 0) { pk.reverse(); n = normaleVon(pk); } teile.push({ punkte: pk, art, haus: hq.i, normale: n, ...mehr }); return teile.length - 1; };
    const flaecheBei = (x: number, y: number) => { const q = ha.inLandesnetz([x, y]); return teile.findIndex(t => t.art === 'ziegel' && t.haus === hq.i && innen(t.punkte.map(r => [r[0], r[1]] as Punkt), q)); };
    const ex: P3 = [ha.ex[0], ha.ex[1], 0], ey: P3 = [ha.ey[0], ha.ey[1], 0], neg = (v: P3): P3 => [-v[0], -v[1], -v[2]];
    for (const g of h.grundrisse.filter(x => x.dachraum)) {
      for (const r of g.wohnungen.flatMap(w => w.raeume).filter(x => x.einschnitt)) {
        const { x0, x1 } = r.teile[0], [t0, t1] = einschnittTiefe(dr), vorn = r.einschnitt === 'vorn', Y = (t: number) => (vorn ? T - t : t), aus = vorn ? ey : neg(ey);
        const auf = flaecheBei((x0 + x1) / 2, Y((t0 + t1) / 2)), a = auf >= 0 ? { auf } : {};
        const oeffnung = push([W(x0, Y(t0), oben(t0) + 0.02), W(x1, Y(t0), oben(t0) + 0.02), W(x1, Y(t1), oben(t1) + 0.02), W(x0, Y(t1), oben(t1) + 0.02)], 'einschnitt', [0, 0, 1], a), drin = { ...a, in: oeffnung };
        push([W(x0, Y(t0), boden), W(x1, Y(t0), boden), W(x1, Y(t1), boden), W(x0, Y(t1), boden)], 'einschnittBoden', [0, 0, 1], drin);
        push([W(x0, Y(t1), boden), W(x1, Y(t1), boden), W(x1, Y(t1), oben(t1)), W(x0, Y(t1), oben(t1))], 'einschnittWand', aus, drin);
        push([W(x0, Y(t0), boden), W(x0, Y(t1), boden), W(x0, Y(t1), oben(t1)), W(x0, Y(t0), oben(t0))], 'einschnittWand', ex, drin);
        push([W(x1, Y(t0), boden), W(x1, Y(t1), boden), W(x1, Y(t1), oben(t1)), W(x1, Y(t0), oben(t0))], 'einschnittWand', neg(ex), drin);
        for (const w of g.wohnungen.flatMap(q => q.raeume).flatMap(q => q.fenster).filter(q => q.dach === 'einschnitt' && q.zu === r.einschnitt && q.a[0] >= x0 - 0.01 && q.b[0] <= x1 + 0.01)) {
          const v = vorn ? 0.02 : -0.02;
          push([W(w.a[0], Y(t1) + v, boden), W(w.b[0], Y(t1) + v, boden), W(w.b[0], Y(t1) + v, boden + w.oben!), W(w.a[0], Y(t1) + v, boden + w.oben!)], 'einschnittGlas', aus, drin);
        }
      }
      for (const c of g.kerne) if (c.lift) {
        // Der Schachtkopf ragt an der Traufseite über die Dachfläche; seine Wände beginnen in ihr.
        const q = c.lift.teile[0], x0 = q.x0 - 0.2, x1 = q.x1 + 0.2, y0 = q.y0 - 0.2, y1 = q.y1 + 0.2, z = boden + SCHACHTKOPF;
        // Die Dachfläche an einer Ecke des Schachts: quer zum First, längs oder quer zum Haus.
        const auf = flaecheBei((x0 + x1) / 2, (y0 + y1) / 2), a = auf >= 0 ? { auf } : {}, u = (x: number, y: number) => Math.min(z, quer ? f.top + f.t * Math.min(x, h.koerper.laenge - x) : oben(y));
        for (const [xa, ya, xb, yb, aus] of [[x0, y0, x1, y0, neg(ey)], [x0, y1, x1, y1, ey], [x0, y0, x0, y1, neg(ex)], [x1, y0, x1, y1, ex]] as [number, number, number, number, P3][])
          if (Math.max(z - u(xa, ya), z - u(xb, yb)) > 0.02) push([W(xa, ya, u(xa, ya)), W(xb, yb, u(xb, yb)), W(xb, yb, z), W(xa, ya, z)], 'aufbau', aus, a);
        push([W(x0, y0, z), W(x1, y0, z), W(x1, y1, z), W(x0, y1, z)], 'aufbauDach', [0, 0, 1], a);
      }
    }
  }
  // ---- Kamin je Flügel auf dem First, auf zwei Dritteln der Länge.
  for (const f of fluegel) {
    // Ein Trakt ist ein Zimmerteil der Wohnung nebenan: keine Küche, keine Heizung, kein Kamin.
    if (f.haeuser.every(q => p.haeuser[q.i].koerper.erschliessung?.rolle === 'trakt')) continue;
    const zf = f.top + f.t * f.T / 2, s = KAMIN.seite / 2, ym = f.T / 2;
    // Auf dem First: beim Walm nur zwischen den Walmen, und nur wo das Dach dort wirklich den First hat (nicht in einer
    // Kehle oder unter dem Dach des anderen Flügels); sonst in der Mitte des Firsts.
    const fa = f.enden[0] === 'walm' ? f.T / 2 + s : 0, fe = f.enden[1] === 'walm' ? f.L - f.T / 2 - s : f.L;
    const aufFirst = (x: number) => { const z = hoehe(welt(f, x, ym)); return z != null && Math.abs(z - zf) < 0.02; };
    const kand = [f.L * KAMIN.bei, (fa + fe) / 2, f.L * (1 - KAMIN.bei)].filter(x => x >= fa - 1e-6 && x <= fe + 1e-6);
    const xm = kand.find(aufFirst);
    if (xm == null) continue;
    const zk = zf + KAMIN.ueberFirst;
    const haus = (f.haeuser.find(q => xm >= q.x0 && xm <= q.x1) ?? f.haeuser[0]).i;
    const Q = (x: number, y: number, z: number): P3 => { const q = welt(f, x, y); return [q[0], q[1], z]; };
    const unten = zf - f.t * s - 0.05;
    for (const [pk, aus] of [
      [[Q(xm - s, ym - s, unten), Q(xm + s, ym - s, unten), Q(xm + s, ym - s, zk), Q(xm - s, ym - s, zk)], [-f.ey[0], -f.ey[1], 0]],
      [[Q(xm + s, ym + s, unten), Q(xm - s, ym + s, unten), Q(xm - s, ym + s, zk), Q(xm + s, ym + s, zk)], [f.ey[0], f.ey[1], 0]],
      [[Q(xm - s, ym + s, unten), Q(xm - s, ym - s, unten), Q(xm - s, ym - s, zk), Q(xm - s, ym + s, zk)], [-f.ex[0], -f.ex[1], 0]],
      [[Q(xm + s, ym - s, unten), Q(xm + s, ym + s, unten), Q(xm + s, ym + s, zk), Q(xm + s, ym - s, zk)], [f.ex[0], f.ex[1], 0]],
      [[Q(xm - s, ym - s, zk), Q(xm + s, ym - s, zk), Q(xm + s, ym + s, zk), Q(xm - s, ym + s, zk)], [0, 0, 1]],
    ] as [P3[], P3][]) {
      let n = normaleVon(pk);
      if (n[0] * aus[0] + n[1] * aus[1] + n[2] * aus[2] < 0) { pk.reverse(); n = normaleVon(pk); }
      teile.push({ punkte: pk, art: 'kamin', haus, normale: n });
    }
  }
  return {
    teile, lukarnen, hoehe, ueber,
    fluegel: fluegel.map(f => ({ haeuser: f.haeuser.map(q => q.i), first: f.top + f.t * f.T / 2, traufe: f.top, art: f.art, enden: [...f.enden], laenge: f.L, tiefe: f.T })),
  };
}

/**
 * Was die Dachaufsicht des Plansets zeichnet, je Gebäude (zusammengebaute Häuser haben ein Dach): das Dachmodell seiner Häuser,
 * ohne Schrägdach die Oberkante des Dachrands. Die Freigabe misst dasselbe (freigabe.ts).
 */
export function dachaufsicht(p: Pick<Bauprojekt, 'haeuser' | 'wand'>, haus: Haus): { indizes: number[]; gruppe: Haus[]; modell: Dachmodell | null; dachrand: number } {
  const indizes = gruppenVon(p.haeuser)[p.haeuser.indexOf(haus)], gruppe = indizes.map(i => p.haeuser[i]);
  return { indizes, gruppe, modell: gruppe.some(h => h.gestalt && h.gestalt.dach !== 'flach') ? dachmodell({ haeuser: gruppe }, p.wand ?? 0.4, versatzVon(gruppe)) : null,
    dachrand: Math.max(...haus.koerper.geschosse.map(g => g.bis)) + DACHRAND };
}

function innen(r: Punkt[], p: Punkt): boolean {
  let drin = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) drin = !drin;
  }
  return drin;
}
