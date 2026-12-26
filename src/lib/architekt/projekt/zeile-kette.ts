/**
 * Eine Fläche rund um einen Kern in Räume teilen (Eckhäuser der Quartiererhaltungszonen der Stadt Zürich, zeile-ecke.ts).
 *
 * Neben einem Kern (Treppenhaus oder Gang mit Bädern) bleibt eine Fläche in einem Stück, die ihn umläuft. Ihr Rand besteht aus
 * einem äusseren Lauf (Fassaden, Brandmauern) und einem inneren (dem Kern). Jede Trennwand führt von aussen nach innen, im Lot zur
 * Fassade und zwischen zwei Fensterachsen, wo nötig mit einem Knick bis an die nächste Ecke des Kerns. Zwischen zwei Wänden liegt
 * ein Raum: er hat immer eine Aussenseite für das Licht und eine Seite am Kern für die Tür. Das gilt an jeder Ecke, auch einer
 * schrägen; die Streifen von zeile-wohnung.ts können das nicht.
 */
import { abstandPunktStrecke, type Punkt } from '@/lib/architekt/geometrie';

const L = (a: Punkt, b: Punkt) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const kreuz = (o: Punkt, a: Punkt, b: Punkt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
export const mitte = (a: Punkt, b: Punkt): Punkt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
/** Vorzeichenbehaftete Fläche um die erste Ecke. */
export const flaeche = (r: Punkt[]) => { let s = 0; const [x, y] = r[0] ?? [0, 0]; for (let i = 1; i + 1 < r.length; i++) s += (r[i][0] - x) * (r[i + 1][1] - y) - (r[i][1] - y) * (r[i + 1][0] - x); return s / 2; };
/** Kreuzen sich zwei Strecken im Inneren (Berühren zählt nicht)? */
export function kreuzen(a: Punkt, b: Punkt, c: Punkt, d: Punkt): boolean {
  const e = 1e-4, l1 = L(a, b) || 1, l2 = L(c, d) || 1, p = kreuz(a, b, c) / l1, q = kreuz(a, b, d) / l1, r = kreuz(c, d, a) / l2, s = kreuz(c, d, b) / l2;
  return (p > e && q < -e || p < -e && q > e) && (r > e && s < -e || r < -e && s > e);
}

/** Ein Fenster auf seiner Achse: `p` am lichten Umriss, `n` nach aussen, halbe Breite mit Leibung. */
export interface KLicht { p: Punkt; n: Punkt; m2: number; nord: boolean; halb: number }

/** Der Rand der Fläche: `aussen` von A nach B, `innen` von B zurück nach A, beide gegen den Uhrzeigersinn. */
export interface Kette { ring: Punkt[]; aussen: Punkt[]; innen: Punkt[]; sA: number[]; sI: number[]; /** Fenster auf dem äusseren Lauf mit ihrer Stelle, der Reihe nach. */ licht: { l: KLicht; s: number }[] }
/** Eine Trennwand von aussen (`pts[0]`) nach innen (letzter Punkt). */
export interface Wand { pts: Punkt[]; sA: number; sI: number }

const laufsumme = (r: Punkt[]) => { const s = [0]; for (let i = 1; i < r.length; i++) s.push(s[i - 1] + L(r[i - 1], r[i])); return s; };

/** `amKern`: liegt die Mitte einer Kante auf dem Kern? Null, wo der Rand nicht aus genau zwei Läufen besteht. */
export function kette(ring: Punkt[], amKern: (m: Punkt) => boolean, licht: KLicht[]): Kette | null {
  const n = ring.length, k = ring.map((a, i) => amKern(mitte(a, ring[(i + 1) % n])));
  if (!k.includes(true) || !k.includes(false)) return null;
  const start = k.findIndex((x, i) => !x && k[(i + n - 1) % n]);
  const aussen: Punkt[] = [ring[start]]; let i = start;
  while (!k[i % n]) { aussen.push(ring[(i + 1) % n]); i++; }
  const innen: Punkt[] = [ring[i % n]];
  while (k[i % n] && i < start + n) { innen.push(ring[(i + 1) % n]); i++; }
  if (i !== start + n) return null;
  const sA = laufsumme(aussen), sI = laufsumme(innen);
  const auf: Kette['licht'] = [];
  for (const l of licht) for (let j = 0; j + 1 < aussen.length; j++) {
    const a = aussen[j], b = aussen[j + 1], ll = L(a, b);
    if (ll < 0.5 || abstandPunktStrecke(l.p, a, b) > 0.03) continue;
    if (Math.abs((b[0] - a[0]) * l.n[0] + (b[1] - a[1]) * l.n[1]) / ll > 0.2) continue;
    auf.push({ l, s: sA[j] + L(a, l.p) }); break;
  }
  return { ring, aussen, innen, sA, sI, licht: auf.sort((x, y) => x.s - y.s) };
}
/** Liegt eine Strecke in der Fläche und nicht im Kern oder draussen? Ihre Enden dürfen den Rand berühren. */
const drin = (r: Punkt[], a: Punkt, b: Punkt) => [0.12, 0.5, 0.88].every(t => { const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t; let d = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) d = !d; return d; });
/** Der Punkt an der Stelle s eines Laufs. */
export function punktBei(r: Punkt[], s: number[], x: number): Punkt {
  let i = 1; while (i < r.length - 1 && s[i] < x) i++;
  const t = Math.max(0, Math.min(1, (x - s[i - 1]) / ((s[i] - s[i - 1]) || 1)));
  return [r[i - 1][0] + (r[i][0] - r[i - 1][0]) * t, r[i - 1][1] + (r[i][1] - r[i - 1][1]) * t];
}
/** Der Lauf zwischen zwei Stellen, mit beiden Enden. */
export function stueck(r: Punkt[], s: number[], a: number, b: number): Punkt[] {
  const out = [punktBei(r, s, a)];
  for (let i = 0; i < r.length; i++) if (s[i] > a + 1e-6 && s[i] < b - 1e-6) out.push(r[i]);
  out.push(punktBei(r, s, b));
  return out;
}
const innenBreite = (k: Kette) => k.sI[k.sI.length - 1];

/** Wo eine Wand von q in Richtung n auf den Kern trifft: gerade, oder mit einem Knick an seine nächste Ecke. */
function zumKern(k: Kette, q: Punkt, sA: number, n: Punkt, ecken: { p: Punkt; s: number }[], hoechstQuer: number): Wand[] {
  const out: Wand[] = [];
  let t = Infinity, s = 0;
  for (let i = 0; i + 1 < k.innen.length; i++) {
    const a = k.innen[i], b = k.innen[i + 1], ex = b[0] - a[0], ey = b[1] - a[1], det = n[0] * ey - n[1] * ex;
    if (Math.abs(det) < 1e-9) continue;
    const u = ((a[0] - q[0]) * ey - (a[1] - q[1]) * ex) / det, w = ((a[0] - q[0]) * n[1] - (a[1] - q[1]) * n[0]) / det;
    if (u > 0.3 && w >= -1e-6 && w <= 1 + 1e-6 && u < t) { t = u; s = k.sI[i] + w * L(a, b); }
  }
  const frei = (pts: Punkt[]) => {
    for (let i = 0; i + 1 < pts.length; i++) if (L(pts[i], pts[i + 1]) > 0.1 && !drin(k.ring, pts[i], pts[i + 1])) return false;
    for (let i = 0; i + 1 < pts.length; i++) for (const r of [k.aussen, k.innen]) for (let j = 0; j + 1 < r.length; j++) if (kreuzen(pts[i], pts[i + 1], r[j], r[j + 1])) return false;
    return true;
  };
  if (t < Infinity) { const c: Punkt = [q[0] + n[0] * t, q[1] + n[1] * t]; if (frei([q, c])) out.push({ pts: [q, c], sA, sI: s }); }
  if (!out.length) {
    const nah = ecken.map(e => ({ e, t: (e.p[0] - q[0]) * n[0] + (e.p[1] - q[1]) * n[1], quer: Math.abs((e.p[0] - q[0]) * n[1] - (e.p[1] - q[1]) * n[0]) })).filter(x => x.t > 1.5 && x.quer < hoechstQuer).sort((x, y) => x.quer - y.quer);
    for (const x of nah.slice(0, 3)) { const f: Punkt = [q[0] + n[0] * x.t, q[1] + n[1] * x.t], pts: Punkt[] = x.quer < 0.05 ? [q, x.e.p] : [q, f, x.e.p]; if (frei(pts)) { out.push({ pts, sA, sI: x.e.s }); break; } }
  }
  return out;
}

/**
 * Alle Wände, die in Frage kommen: von der Fassade zwischen zwei Achsen, dazu die Verlängerungen der Kanten des Kerns nach aussen.
 * Der Reihe nach von A nach B, mit den beiden Enden als erster und letzter.
 */
export function waende(k: Kette, wahl: { neben: number[]; quer: number; /** Weitere Stellen am Kern, von denen aus gerade nach aussen. */ kern?: number[] }): Wand[] {
  const out: Wand[] = [], ecken = k.innen.map((p, i) => ({ p, s: k.sI[i] }));
  const dazu = (w: Wand) => { if (!out.some(x => Math.abs(x.sA - w.sA) < 0.12 && Math.abs(x.sI - w.sI) < 0.12)) out.push(w); };
  const luft = (s: number) => k.licht.every(x => Math.abs(x.s - s) >= x.l.halb + 0.02);
  for (let i = 0; i + 1 < k.aussen.length; i++) {
    const a = k.aussen[i], b = k.aussen[i + 1], l = L(a, b);
    if (l < 1) continue;
    const n: Punkt = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], hier = k.licht.filter(x => x.s > k.sA[i] && x.s < k.sA[i + 1]).map(x => x.s);
    for (let j = 0; j + 1 < hier.length; j++) for (const d of wahl.neben) { const s = (hier[j] + hier[j + 1]) / 2 + d; if (luft(s)) for (const w of zumKern(k, punktBei(k.aussen, k.sA, s), s, n, ecken, wahl.quer)) dazu(w); }
    // Vor dem ersten und nach dem letzten Fenster einer Fassade: ein Raum an der Ecke, der nur auf einer Seite Licht hat.
    for (const s of hier.length ? [hier[0] - 0.95, hier[hier.length - 1] + 0.95] : []) if (s > k.sA[i] + 1.4 && s < k.sA[i + 1] - 1.4 && luft(s)) for (const w of zumKern(k, punktBei(k.aussen, k.sA, s), s, n, ecken, wahl.quer)) dazu(w);
  }
  // Vom Kern nach aussen: in der Flucht seiner Kanten, und von den gewünschten Stellen im Lot.
  const strahl = (p: Punkt, sI: number, d: Punkt) => {
    let t = Infinity, s = 0;
    for (let j = 0; j + 1 < k.aussen.length; j++) {
      const a = k.aussen[j], b = k.aussen[j + 1], ex = b[0] - a[0], ey = b[1] - a[1], det = d[0] * ey - d[1] * ex;
      if (Math.abs(det) < 1e-9) continue;
      const u = ((a[0] - p[0]) * ey - (a[1] - p[1]) * ex) / det, w = ((a[0] - p[0]) * d[1] - (a[1] - p[1]) * d[0]) / det;
      if (u > 0.3 && w >= 0 && w <= 1 && u < t) { t = u; s = k.sA[j] + w * L(a, b); }
    }
    if (t === Infinity || !luft(s)) return;
    const q: Punkt = [p[0] + d[0] * t, p[1] + d[1] * t];
    for (let j = 0; j + 1 < k.innen.length; j++) if (kreuzen(p, q, k.innen[j], k.innen[j + 1])) return;
    if (!drin(k.ring, q, p)) return;
    dazu({ pts: [q, p], sA: s, sI });
  };
  for (let i = 0; i + 1 < k.innen.length; i++) {
    const a = k.innen[i], b = k.innen[i + 1], l = L(a, b);
    if (l < 0.3) continue;
    const d: Punkt = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    if (i + 2 < k.innen.length) strahl(b, k.sI[i + 1], d);
    if (i > 0) strahl(a, k.sI[i], [-d[0], -d[1]]);
    for (const s of wahl.kern ?? []) if (s > k.sI[i] + 0.05 && s < k.sI[i + 1] - 0.05) strahl(punktBei(k.innen, k.sI, s), s, [-d[1], d[0]]);
  }
  out.sort((x, y) => x.sA - y.sA || y.sI - x.sI);
  const ende = k.sA[k.sA.length - 1];
  return [{ pts: [k.aussen[0]], sA: 0, sI: innenBreite(k) }, ...out.filter(w => w.sA > 0.05 && w.sA < ende - 0.05 || w.sI > 0.05 && w.sI < innenBreite(k) - 0.05), { pts: [k.aussen[k.aussen.length - 1]], sA: ende, sI: 0 }];
}
/** Das Feld zwischen zwei Wänden, gegen den Uhrzeigersinn; null, wo sie sich kreuzen. */
export function feld(k: Kette, a: Wand, b: Wand): Punkt[] | null {
  if (b.sA < a.sA + 1e-6 && b.sI > a.sI - 1e-6 || b.sA < a.sA - 1e-6 || b.sI > a.sI + 1e-6) return null;
  for (let i = 0; i + 1 < a.pts.length; i++) for (let j = 0; j + 1 < b.pts.length; j++) if (kreuzen(a.pts[i], a.pts[i + 1], b.pts[j], b.pts[j + 1])) return null;
  const r = [...stueck(k.aussen, k.sA, a.sA, b.sA), ...b.pts.slice(1), ...stueck(k.innen, k.sI, b.sI, a.sI).slice(b.pts.length > 1 ? 1 : 0), ...[...a.pts].reverse().slice(1)];
  return r.filter((p, i) => L(p, r[(i + 1) % r.length]) > 1e-5);
}
/** Wie viel Wand ein Feld an seinen beiden Trennwänden abgibt, Meter Länge. */
export const wandlaenge = (w: Wand) => { let s = 0; for (let i = 0; i + 1 < w.pts.length; i++) s += L(w.pts[i], w.pts[i + 1]); return s; };
/** Das längste gerade Stück des Kerns in einem Feld, auf dem eine Tür Platz haben darf (`offen`: Stücke des inneren Laufs). */
export function kontakt(k: Kette, a: Wand, b: Wand, offen: [number, number][]): { von: number; bis: number } | null {
  let best: { von: number; bis: number } | null = null;
  for (let i = 0; i + 1 < k.innen.length; i++) for (const [x, y] of offen) {
    const von = Math.max(b.sI, k.sI[i], x), bis = Math.min(a.sI, k.sI[i + 1], y);
    if (bis - von > (best ? best.bis - best.von : 0)) best = { von, bis };
  }
  return best;
}
