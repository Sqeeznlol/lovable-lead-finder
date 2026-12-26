/**
 * Körper als Dreiecksnetz, für das 3D-Modell (gltf.ts): eine Grundfläche mit Löchern (even-odd über alle Ringe) zwischen einer Unter- und
 * einer Oberkante, jede fest oder von Ort zu Ort verschieden, wie die Bauteile sie führen (bauteile.ts).
 *
 * Die Fläche wird in Trapeze entlang x zerlegt, nicht über Brücken und Ohren: das geht mit jeder Zahl von Löchern und mit Ringen, die
 * sich an einer Kante berühren (Wände neben einer Öffnung). Eine Höhe, die von Ort zu Ort wechselt, ist zwischen den `knicke` eben.
 */
import type { Flaeche, Punkt } from '@/lib/architekt/geometrie';

export type V3 = [number, number, number];
export type Hoehenwert = number | ((p: Punkt) => number);
export interface Netz { pos: number[]; nor: number[]; idx: number[] }
export const leeresNetz = (): Netz => ({ pos: [], nor: [], idx: [] });

/** Ein ebenes, konvexes Vieleck; `aussen`: wohin es schauen soll. */
export function flaecheInsNetz(n: Netz, p: V3[], aussen: V3): void {
  if (p.length < 3) return;
  let x = 0, y = 0, z = 0;
  p.forEach((a, i) => { const b = p[(i + 1) % p.length]; x += (a[1] - b[1]) * (a[2] + b[2]); y += (a[2] - b[2]) * (a[0] + b[0]); z += (a[0] - b[0]) * (a[1] + b[1]); });
  const l = Math.hypot(x, y, z);
  if (l < 1e-9) return;
  const um = x * aussen[0] + y * aussen[1] + z * aussen[2] < 0, q = um ? [...p].reverse() : p, s = (um ? -1 : 1) / l, b = n.pos.length / 3;
  for (const v of q) { n.pos.push(v[0], v[1], v[2]); n.nor.push(x * s, y * s, z * s); }
  for (let i = 1; i + 1 < q.length; i++) n.idx.push(b, b + i, b + i + 1);
}

type Kante = [Punkt, Punkt];
const kantenVon = (f: Flaeche): Kante[] => f.flatMap(v => v.flatMap(r => r.map((a, i): Kante => [a, r[(i + 1) % r.length]])));
const yBei = ([a, b]: Kante, x: number) => a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);

/** Eine Fläche als Trapeze zwischen zwei Lotrechten; wo dieselben zwei Kanten weiterlaufen, ein Stück. */
export function trapeze(f: Flaeche): Punkt[][] {
  const ks = kantenVon(f).filter(([a, b]) => Math.abs(a[0] - b[0]) > 1e-7), aus: Punkt[][] = [], offen = new Map<string, { u: number; o: number; x0: number; x1: number }>();
  const xs = ks.flatMap(([a, b]) => [a[0], b[0]]).sort((a, b) => a - b).filter((x, i, l) => !i || x - l[i - 1] > 1e-6);
  const ablegen = (t: { u: number; o: number; x0: number; x1: number }) => {
    const [u, o] = [ks[t.u], ks[t.o]], p: Punkt[] = [[t.x0, yBei(u, t.x0)], [t.x1, yBei(u, t.x1)], [t.x1, yBei(o, t.x1)], [t.x0, yBei(o, t.x0)]];
    const q = p.filter((a, i) => { const b = p[(i + 1) % 4]; return Math.hypot(a[0] - b[0], a[1] - b[1]) > 1e-6; });
    if (q.length > 2) aus.push(q);
  };
  for (let i = 0; i + 1 < xs.length; i++) {
    const m = (xs[i] + xs[i + 1]) / 2, quer = ks.map((k, j) => ({ j, y: (k[0][0] > m) !== (k[1][0] > m) ? yBei(k, m) : NaN })).filter(q => !Number.isNaN(q.y)).sort((a, b) => a.y - b.y), da = new Set<string>();
    for (let k = 0; k + 1 < quer.length; k += 2) {
      if (quer[k + 1].y - quer[k].y < 1e-6) continue;
      const s = `${quer[k].j} ${quer[k + 1].j}`, t = offen.get(s);
      da.add(s);
      if (t) t.x1 = xs[i + 1]; else offen.set(s, { u: quer[k].j, o: quer[k + 1].j, x0: xs[i], x1: xs[i + 1] });
    }
    for (const [s, t] of offen) if (!da.has(s)) { ablegen(t); offen.delete(s); }
  }
  for (const t of offen.values()) ablegen(t);
  return aus;
}

/** Ein konvexes Vieleck an einer Geraden geteilt: links und rechts davon. */
export function teilen(p: Punkt[], a: Punkt, b: Punkt): Punkt[][] {
  const s = p.map(q => (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  if (s.every(x => x > -1e-5 * l) || s.every(x => x < 1e-5 * l)) return [p];
  return [1, -1].map(v => p.flatMap((q, i): Punkt[] => { const j = (i + 1) % p.length, [x, y] = [s[i] * v, s[j] * v]; return [...(x >= 0 ? [q] : []), ...((x > 0 && y < 0) || (x < 0 && y > 0) ? [[q[0] + ((p[j][0] - q[0]) * x) / (x - y), q[1] + ((p[j][1] - q[1]) * x) / (x - y)] as Punkt] : [])]; })).filter(q => q.length > 2);
}
/** Wo ein Knick eine Strecke a–b kreuzt, als Anteil 0 bis 1. */
function kreuzung(a: Punkt, b: Punkt, [p, q]: Kante): number | null {
  const u = [b[0] - a[0], b[1] - a[1]], v = [q[0] - p[0], q[1] - p[1]], n = u[0] * v[1] - u[1] * v[0];
  if (Math.abs(n) < 1e-9) return null;
  const s = ((p[0] - a[0]) * v[1] - (p[1] - a[1]) * v[0]) / n, t = ((p[0] - a[0]) * u[1] - (p[1] - a[1]) * u[0]) / n;
  return s > 1e-4 && s < 1 - 1e-4 && t > -1e-6 && t < 1 + 1e-6 ? s : null;
}

export interface KoerperNetze { oben: Netz; unten: Netz; seite: Netz }
/**
 * Ein Körper ins Netz. `welt`: ein Punkt der Grundfläche auf einer Höhe im Modell (y nach oben). Flächen zwischen zwei Stücken derselben
 * Fläche entstehen nicht; wo die Oberkante unter die Unterkante fällt, endet der Körper. `ohne`: diese Seiten bleiben weg (Stäbe).
 */
export function koerperInsNetz(z: KoerperNetze, f: Flaeche, unten: Hoehenwert, oben: Hoehenwert, welt: (p: Punkt, h: number) => V3, knicke: Kante[] = [], nurSeiten = false): void {
  const fest = typeof unten === 'number' && typeof oben === 'number', aufwaerts: V3 = [0, 1, 0], abwaerts: V3 = [0, -1, 0];
  if (fest && (oben as number) - (unten as number) < 1e-3) return;
  // Ein konvexes Viereck fester Höhe (Wandstück, Platte, Stab) braucht keine Zerlegung: die meisten Körper eines Hauses, und je Freigabe Tausende.
  const v = fest && f.length === 1 && f[0].length === 1 && f[0][0].length === 4 ? f[0][0] : null, dreh = v?.map((q, i) => { const b = v[(i + 1) % 4], c = v[(i + 2) % 4]; return (b[0] - q[0]) * (c[1] - b[1]) - (b[1] - q[1]) * (c[0] - b[0]); });
  if (v && dreh && (dreh.every(x => x > 1e-9) || dreh.every(x => x < -1e-9))) {
    const u = v.map(q => welt(q, unten as number)), o = v.map(q => welt(q, oben as number)), s = dreh[0] > 0 ? 1 : -1;
    if (!nurSeiten) { flaecheInsNetz(z.oben, o, aufwaerts); flaecheInsNetz(z.unten, u, abwaerts); }
    v.forEach((a, i) => { const j = (i + 1) % 4, b = v[j], w = welt([a[0] + s * (b[1] - a[1]), a[1] - s * (b[0] - a[0])], unten as number); flaecheInsNetz(z.seite, [u[i], u[j], o[j], o[i]], [w[0] - u[i][0], w[1] - u[i][1], w[2] - u[i][2]]); });
    return;
  }
  if (!nurSeiten) for (const t of trapeze(f)) {
    const stuecke = fest ? [t] : knicke.reduce((l, [a, b]) => l.flatMap(p => (p.some((q, i) => kreuzung(q, p[(i + 1) % p.length], [a, b]) != null) || innenIn(p, a) || innenIn(p, b) ? teilen(p, a, b) : [p])), [t]);
    for (const p of stuecke) {
      const c: Punkt = [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];
      // Kurz innerhalb der Ecken gemessen und bis zu ihnen verlängert: genau auf einer Kante gälte die Nachbarfläche.
      const an = (h: Hoehenwert) => { if (typeof h === 'number') return p.map(() => h); const m = h(c); return p.map(q => m + (h([c[0] + (q[0] - c[0]) * 0.98, c[1] + (q[1] - c[1]) * 0.98]) - m) / 0.98); };
      const u = an(unten), o = an(oben);
      if (![...u, ...o].every(Number.isFinite)) continue;
      const e = kappen(p.map((q, i) => ({ q, u: u[i], o: o[i] })));
      if (e.length < 3) continue;
      flaecheInsNetz(z.oben, e.map(x => welt(x.q, x.o)), aufwaerts);
      flaecheInsNetz(z.unten, e.map(x => welt(x.q, x.u)), abwaerts);
    }
  }
  // Stossen Ringe an ein Stück einer Kante, ist nur dieses Stück innen: jede Kante wird an den Ecken geteilt, die auf ihr liegen.
  const roh = kantenVon(f), ecken = roh.map(k => k[0]), ks = roh.length < 5 ? roh : roh.flatMap(([a, b]): Kante[] => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, s = ecken.filter(q => Math.abs((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])) / l < 1e-5).map(q => ((q[0] - a[0]) * (b[0] - a[0]) + (q[1] - a[1]) * (b[1] - a[1])) / l ** 2).filter(x => x > 1e-5 && x < 1 - 1e-5).sort((x, y) => x - y);
    const p = [a, ...s.map((x): Punkt => [a[0] + (b[0] - a[0]) * x, a[1] + (b[1] - a[1]) * x]), b];
    return p.slice(1).map((q, i): Kante => [p[i], q]);
  }), drin = (q: Punkt) => { let d = false; for (const [a, b] of ks) if ((a[1] > q[1]) !== (b[1] > q[1]) && q[0] < ((b[0] - a[0]) * (q[1] - a[1])) / (b[1] - a[1]) + a[0]) d = !d; return d; };
  for (const [a, b] of ks) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 1e-6) continue;
    const n: Punkt = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], P = (s: number, d = 0): Punkt => [a[0] + (b[0] - a[0]) * s + n[0] * d, a[1] + (b[1] - a[1]) * s + n[1] * d];
    // An einer Kante, die zwei Ringe teilen, liegt auf beiden Seiten Fläche: dort steht keine Seite.
    const links = drin(P(0.5, 1e-3)), rechts = drin(P(0.5, -1e-3));
    if (links === rechts) continue;
    const rein = links ? 1 : -1, stellen = fest ? [0, 1] : [0, ...knicke.map(k => kreuzung(a, b, k)).filter((s): s is number => s != null).sort((x, y) => x - y), 1], w0 = welt(a, 0), w1 = welt(P(0, -rein), 0), aussen: V3 = [w1[0] - w0[0], w1[1] - w0[1], w1[2] - w0[2]];
    for (let i = 0; i + 1 < stellen.length; i++) {
      const [s0, s1] = [stellen[i], stellen[i + 1]];
      if ((s1 - s0) * l < 1e-4) continue;
      const an = (h: Hoehenwert): [number, number] => { if (typeof h === 'number') return [h, h]; const d = Math.min(0.002, ((s1 - s0) * l) / 4), va = h(P(s0 + d / l, rein * 0.002)), vb = h(P(s1 - d / l, rein * 0.002)), st = (vb - va) / ((s1 - s0) * l - 2 * d); return [va - st * d, vb + st * d]; };
      const [u0, u1] = an(unten), [o0, o1] = an(oben);
      if (![u0, u1, o0, o1].every(Number.isFinite) || (o0 - u0 < 1e-3 && o1 - u1 < 1e-3)) continue;
      const cut = Math.max(0, Math.min(1, (o0 - u0) / (o0 - u0 - (o1 - u1) || 1))), ecke = (s: number, u: number, o: number): V3[] => (o - u < 1e-6 ? [welt(P(s), (o + u) / 2)] : [welt(P(s), u), welt(P(s), o)]);
      const [e0, e1] = [o0 < u0 ? cut : 0, o1 < u1 ? cut : 1], bei = (x: number, p: number, q: number) => p + (q - p) * x;
      const A = ecke(bei(e0, s0, s1), bei(e0, u0, u1), bei(e0, o0, o1)), B = ecke(bei(e1, s0, s1), bei(e1, u0, u1), bei(e1, o0, o1));
      flaecheInsNetz(z.seite, [...A, ...B.reverse()], aussen);
    }
  }
}
const innenIn = (p: Punkt[], q: Punkt) => { const s = p.map((a, i) => { const b = p[(i + 1) % p.length]; return (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]); }); return s.every(x => x > 1e-7) || s.every(x => x < -1e-7); };
/** Der Teil eines Stücks, in dem die Oberkante über der Unterkante liegt. */
function kappen(p: { q: Punkt; u: number; o: number }[]): { q: Punkt; u: number; o: number }[] {
  if (p.every(x => x.o - x.u >= -1e-6)) return p.every(x => x.o - x.u < 1e-4) ? [] : p;
  return p.flatMap((a, i) => {
    const b = p[(i + 1) % p.length], x = a.o - a.u, y = b.o - b.u, m = (s: number) => ({ q: [a.q[0] + (b.q[0] - a.q[0]) * s, a.q[1] + (b.q[1] - a.q[1]) * s] as Punkt, u: a.u + (b.u - a.u) * s, o: a.o + (b.o - a.o) * s });
    return [...(x >= 0 ? [a] : []), ...((x > 0 && y < 0) || (x < 0 && y > 0) ? [m(x / (x - y))] : [])];
  });
}

/**
 * Eine Fläche in Zellen von `d` Metern, für das Gelände und was darauf liegt: ganze Zellen als Quadrat, am Rand auf die Fläche
 * geschnitten. Jede Zelle ist konvex.
 */
export function rastern(f: Flaeche, d: number): Punkt[][] {
  const ks = kantenVon(f).filter(([a, b]) => Math.hypot(a[0] - b[0], a[1] - b[1]) > 1e-9), aus: Punkt[][] = [];
  if (!ks.length) return aus;
  const X = ks.map(k => k[0][0]), Y = ks.map(k => k[0][1]), i0 = Math.floor(Math.min(...X) / d), i1 = Math.ceil(Math.max(...X) / d), j0 = Math.floor(Math.min(...Y) / d), j1 = Math.ceil(Math.max(...Y) / d), B = j1 - j0;
  const amRand = new Map<number, Kante[]>();
  for (const k of ks) {
    const [a, b] = k, x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]);
    for (let i = Math.max(i0, Math.floor(x0 / d - 1e-9)); i <= Math.min(i1 - 1, Math.floor(x1 / d + 1e-9)); i++) {
      // So hoch läuft die Kante in dieser Spalte.
      const [p, q] = x1 - x0 < 1e-9 ? [y0, y1] : [yBei(k, Math.max(x0, i * d)), yBei(k, Math.min(x1, (i + 1) * d))].sort((s, t) => s - t);
      for (let j = Math.max(j0, Math.floor(p / d - 1e-9)); j <= Math.min(j1 - 1, Math.floor(q / d + 1e-9)); j++) { const s = (i - i0) * B + j - j0, l = amRand.get(s); if (l) l.push(k); else amRand.set(s, [k]); }
    }
  }
  const drin = (q: Punkt) => { let r = false; for (const [a, b] of ks) if ((a[0] > q[0]) !== (b[0] > q[0]) && q[1] < yBei([a, b], q[0])) r = !r; return r; };
  for (let i = i0; i < i1; i++) {
    let zuletzt: boolean | null = null;
    for (let j = j0; j < j1; j++) {
      const x0 = i * d, x1 = x0 + d, y0 = j * d, y1 = y0 + d, l = amRand.get((i - i0) * B + j - j0);
      if (!l) { zuletzt ??= drin([x0 + d / 2, y0 + d / 2]); if (zuletzt) aus.push([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]); continue; }
      zuletzt = null;
      // In der Zelle: Streifen zwischen allen Stellen, an denen eine Kante beginnt, endet oder den oberen oder unteren Rand quert.
      const xs = [x0, x1, ...l.flatMap(([a, b]) => [a[0], b[0], ...(Math.abs(a[1] - b[1]) > 1e-9 ? [y0, y1].map(y => a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1])) : [])])].filter(x => x >= x0 && x <= x1).sort((a, b) => a - b).filter((x, n, m) => !n || x - m[n - 1] > 1e-6);
      for (let n = 0; n + 1 < xs.length; n++) {
        const m = (xs[n] + xs[n + 1]) / 2, quer = l.filter(([a, b]) => (a[0] > m) !== (b[0] > m)).filter(k => { const y = yBei(k, m); return y > y0 + 1e-9 && y < y1 - 1e-9; }).sort((p, q) => yBei(p, m) - yBei(q, m));
        const raender: (Kante | number)[] = [...(drin([m, y0 + 1e-6]) ? [y0] : []), ...quer, y1];
        for (let k = 0; k + 1 < raender.length; k += 2) {
          const h = (r: Kante | number, x: number) => (typeof r === 'number' ? r : Math.max(y0, Math.min(y1, yBei(r, x)))), p: Punkt[] = [[xs[n], h(raender[k], xs[n])], [xs[n + 1], h(raender[k], xs[n + 1])], [xs[n + 1], h(raender[k + 1], xs[n + 1])], [xs[n], h(raender[k + 1], xs[n])]];
          const q = p.filter((a, t) => { const b = p[(t + 1) % 4]; return Math.hypot(a[0] - b[0], a[1] - b[1]) > 1e-6; });
          if (q.length > 2) aus.push(q);
        }
      }
    }
  }
  return aus;
}
