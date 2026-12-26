/**
 * Misst eine Wohnung unabhängig vom Planer (kein Aufruf von gang.ts oder begehbar.ts): ein Kreis von 0.80 m in Feldern von
 * 5 cm (das Raster rundet ihn auf 0.75 m) steht überall, wo er keine Wand, kein Möbel und keine Küchenzeile berührt.
 */
import type { Grundriss, Rechteck, Tuer, Wohnung } from '../typen';

const F = 0.05, R = (0.8 / 2 - F / 2) / F;
const UM: [number, number][] = [];
for (let v = -8; v <= 8; v++) for (let u = -8; u <= 8; u++) if (Math.hypot(u, v) <= R - 0.02) UM.push([u, v]);
type Q = Rechteck;
const oeffnung = (t: Tuer): Q => (t.achse === 'x' ? { x0: t.bei - t.breite / 2, x1: t.bei + t.breite / 2, y0: t.wand[0], y1: t.wand[1] } : { x0: t.wand[0], x1: t.wand[1], y0: t.bei - t.breite / 2, y1: t.bei + t.breite / 2 });
const nah = (a: Q, b: Q, d: number) => a.x0 < b.x1 + d && a.x1 > b.x0 - d && a.y0 < b.y1 + d && a.y1 > b.y0 - d;

/** Die Stücke eines Raums: Fläche je Stück und welche Stücke in einem Fleck stehen. */
function stuecke(teile: Q[], weg: Q[]) {
  const x0 = Math.min(...teile.map(t => t.x0)), y0 = Math.min(...teile.map(t => t.y0)), nx = Math.ceil((Math.max(...teile.map(t => t.x1)) - x0) / F), ny = Math.ceil((Math.max(...teile.map(t => t.y1)) - y0) / F), f = new Uint8Array(nx * ny);
  const setze = (q: Q, v: number) => { for (let j = Math.max(0, Math.round((q.y0 - y0) / F)); j < Math.min(ny, Math.round((q.y1 - y0) / F)); j++) for (let i = Math.max(0, Math.round((q.x0 - x0) / F)); i < Math.min(nx, Math.round((q.x1 - x0) / F)); i++) f[j * nx + i] = v; };
  for (const t of teile) setze(t, 1);
  for (const w of weg) setze(w, 0);
  const steht = (i: number, j: number) => UM.every(([u, v]) => i + u >= 0 && j + v >= 0 && i + u < nx && j + v < ny && f[(j + v) * nx + i + u]);
  const nr = new Int32Array(nx * ny).fill(-1), m2 = [0];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (f[j * nx + i] && steht(i, j)) nr[j * nx + i] = 0;
  for (let a = 0; a < nr.length; a++) if (nr[a] === 0) {
    const k = m2.length, offen = [a], belegt = new Uint8Array(nx * ny);
    nr[a] = k;
    while (offen.length) {
      const q = offen.pop()!, i = q % nx, j = (q - i) / nx;
      for (const [u, v] of UM) belegt[(j + v) * nx + i + u] = 1;
      for (const [r, geht] of [[q - 1, i > 0], [q + 1, i + 1 < nx], [q - nx, j > 0], [q + nx, j + 1 < ny]] as [number, boolean][]) if (geht && nr[r] === 0) { nr[r] = k; offen.push(r); }
    }
    m2.push(belegt.reduce((s, x) => s + x, 0) * F * F);
  }
  const bei = (q: Q) => { const da = new Set<number>(); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = x0 + (i + 0.5) * F, y = y0 + (j + 0.5) * F; if (nr[j * nx + i] > 0 && x > q.x0 - 1e-6 && x < q.x1 + 1e-6 && y > q.y0 - 1e-6 && y < q.y1 + 1e-6) da.add(nr[j * nx + i]); } return da; };
  return { m2, bei };
}
/** Der Fleck 0.30 bis 0.65 m vor einer Kante, `s`: in welche Richtung. */
const davor = (achse: 'x' | 'y', a: number, b: number, kante: number, s: number): Q => { const p = kante + s * 0.3, q = kante + s * 0.65; return achse === 'x' ? { x0: a, x1: b, y0: Math.min(p, q), y1: Math.max(p, q) } : { y0: a, y1: b, x0: Math.min(p, q), x1: Math.max(p, q) }; };
const inTeil = (q: Q, teile: Q[]) => teile.some(t => (q.x0 + q.x1) / 2 > t.x0 && (q.x0 + q.x1) / 2 < t.x1 && (q.y0 + q.y1) / 2 > t.y0 && (q.y0 + q.y1) / 2 < t.y1);

/** Was in Wohnen, Zimmern und Korridor mit 0.80 m nicht zu erreichen ist, je ein Satz. */
export function verstellt(w: Wohnung, g: Pick<Grundriss, 'tueren'>, mitMoebeln = true): string[] {
  const aus: string[] = [], offen = (r: Wohnung['raeume'][number]) => r.art === 'wohnen' || r.art === 'korridor';
  // Splitter unter 5 cm, die beim Zuschneiden bleiben, öffnen keinen Raum zum anderen.
  const ganz = (r: Wohnung['raeume'][number]) => r.teile.filter(t => t.x1 - t.x0 > 0.05 && t.y1 - t.y0 > 0.05);
  for (const r of w.raeume.filter(x => x.art === 'zimmer' || offen(x))) {
    const gruppe = [r], luecken = g.tueren.filter(t => t.ohneBlatt).map(oeffnung);
    if (offen(r)) for (let i = 0; i < gruppe.length; i++) for (const o of w.raeume) if (offen(o) && !gruppe.includes(o) && (ganz(gruppe[i]).some(a => ganz(o).some(b => nah(a, b, 0.001) && Math.max(Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0)) > 0.3)) || luecken.some(q => gruppe[i].teile.some(t => nah(t, q, 0.02)) && o.teile.some(t => nah(t, q, 0.02))))) gruppe.push(o);
    if (r.art === 'korridor' && gruppe.some(x => x.art === 'wohnen')) continue;
    const teile = gruppe.flatMap(x => x.teile), zeilen = gruppe.flatMap(x => x.kuecheZeilen ?? []);
    const s = stuecke([...teile, ...luecken.filter(q => teile.filter(t => nah(t, q, 0.02)).length > 1).map(q => ({ x0: q.x0 - 0.01, y0: q.y0 - 0.01, x1: q.x1 + 0.01, y1: q.y1 + 0.01 }))], [...zeilen.map(z => z.r), ...(mitMoebeln ? gruppe.flatMap(x => (x.moebel ?? []).map(m => m.r)) : [])]);
    const ziele: [string, Q][] = [];
    for (const t of g.tueren) if (!t.ohneBlatt) { const v = [davor(t.achse, t.bei - 0.2, t.bei + 0.2, t.wand[1], 1), davor(t.achse, t.bei - 0.2, t.bei + 0.2, t.wand[0], -1)].find(q => inTeil(q, teile) && teile.some(x => nah(x, oeffnung(t), 0.03))); if (v) ziele.push(['Tür', v]); }
    for (const f of gruppe.flatMap(x => x.fenster)) if (f.tuer) {
      const sd = f.seite === 'loggia' ? f.zu ?? 'vorn' : f.seite, d = f.seite === 'loggia' ? 0.12 : 0, quer = sd === 'vorn' || sd === 'hinten', i = quer ? 0 : 1, a = Math.min(f.a[i], f.b[i]) + 0.3, b = Math.max(f.a[i], f.b[i]) - 0.3, innen = sd === 'vorn' || sd === 'ende' ? -1 : 1;
      ziele.push([f.tuer, davor(quer ? 'x' : 'y', a, b, f.a[1 - i] + innen * d, innen)]);
    }
    for (const z of zeilen) {
      const quer = z.front === 'y0' || z.front === 'y1', a = quer ? z.r.x0 : z.r.y0, b = quer ? z.r.x1 : z.r.y1;
      for (const u of [a + 0.4, (a + b) / 2, b - 0.4]) {
        const q = davor(quer ? 'x' : 'y', u - 0.1, u + 0.1, z.r[z.front], z.front === 'y1' || z.front === 'x1' ? 1 : -1);
        // In der Ecke steht der andere Schenkel.
        if (!zeilen.some(o => o !== z && nah(o.r, { x0: (q.x0 + q.x1) / 2, x1: (q.x0 + q.x1) / 2, y0: (q.y0 + q.y1) / 2, y1: (q.y0 + q.y1) / 2 }, 0.3))) ziele.push(['Küche', q]);
      }
    }
    const da = ziele.map(([n, q]) => ({ n, s: s.bei(q) })), haupt = [...(da.find(x => x.s.size)?.s ?? [])].sort((p, q) => da.filter(x => x.s.has(q)).length - da.filter(x => x.s.has(p)).length)[0];
    if (haupt == null) { aus.push(`${w.nr} ${r.name}: kein Platz vor einer Tür`); continue; }
    for (const n of new Set(da.filter(x => !x.s.has(haupt)).map(x => x.n))) aus.push(`${w.nr} ${r.name}: ${n} nicht erreichbar`);
    const rest = s.m2.filter((m, k) => k && k !== haupt && m >= 1);
    if (rest.length) aus.push(`${w.nr} ${r.name}: ${rest.map(m => m.toFixed(1)).join(' und ')} m² abgeschnitten`);
  }
  return aus;
}
