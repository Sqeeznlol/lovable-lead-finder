/**
 * Prüft die Malreihenfolge des Ortsmodells: an jedem Punkt eines Rasters muss die zuletzt gemalte Fläche, die den
 * Punkt deckt, die dem Betrachter nächste sein. Liefert die Punkte, an denen eine fernere Fläche obenauf liegt.
 */
import type { OrtsFlaeche } from '../ortsmodell';
import type { Punkt } from '../geometrie';

type P3 = [number, number, number];
const dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

function innen(r: Punkt[], p: Punkt): boolean {
  let x = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) x = !x;
  }
  return x;
}

export function verdecktFalsch(m: { flaechen: OrtsFlaeche[]; rahmen: [number, number, number, number] }, blick: { azimut: number; hoehe: number }, schritt = 0.2): { punkt: Punkt; oben: string; naeher: string; um: number }[] {
  const a = (blick.azimut * Math.PI) / 180, e = (blick.hoehe * Math.PI) / 180;
  const d: P3 = [Math.cos(e) * Math.cos(a), Math.cos(e) * Math.sin(a), Math.sin(e)];
  const r: P3 = [-Math.sin(a), Math.cos(a), 0];
  const up: P3 = [-Math.sin(e) * Math.cos(a), -Math.sin(e) * Math.sin(a), Math.cos(e)];
  const nah = (f: OrtsFlaeche, q: Punkt): number => {
    // Ebene nach Newell: steht die Wand auf dem Gelände, liegen ihre ersten Ecken oft auf einer Geraden.
    const ps = f.raum!, a0 = ps[0], n: P3 = [0, 0, 0];
    for (let i = 0; i < ps.length; i++) {
      const c = ps[i], w = ps[(i + 1) % ps.length];
      n[0] += (c[1] - w[1]) * (c[2] + w[2]); n[1] += (c[2] - w[2]) * (c[0] + w[0]); n[2] += (c[0] - w[0]) * (c[1] + w[1]);
    }
    const X0: P3 = [q[0] * r[0] - q[1] * up[0], q[0] * r[1] - q[1] * up[1], q[0] * r[2] - q[1] * up[2]];
    return dot(n, [a0[0] - X0[0], a0[1] - X0[1], a0[2] - X0[2]]) / dot(n, d);
  };
  const koerper = m.flaechen.filter(f => f.koerper !== 'parzelle' && f.koerper !== 'umgebung' && f.koerper !== 'gelaende' && f.raum);
  const aus: { punkt: Punkt; oben: string; naeher: string; um: number }[] = [];
  const [x0, y0, x1, y1] = m.rahmen;
  for (let x = x0 + schritt / 2; x < x1; x += schritt) for (let y = y0 + schritt / 2; y < y1; y += schritt) {
    const q: Punkt = [x, y];
    const decken = koerper.map((f, i) => ({ f, i })).filter(({ f }) => innen(f.punkte, q));
    if (decken.length < 2) continue;
    const oben = decken[decken.length - 1];
    const best = decken.reduce((b, c) => (nah(c.f, q) > nah(b.f, q) ? c : b));
    const um = nah(best.f, q) - nah(oben.f, q);
    if (um > 0.05) aus.push({ punkt: q, oben: `${oben.f.koerper}-${oben.f.art}#${oben.i}`, naeher: `${best.f.koerper}-${best.f.art}#${best.i}`, um });
  }
  return aus;
}
