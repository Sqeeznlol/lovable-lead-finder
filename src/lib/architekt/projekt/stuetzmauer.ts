/**
 * Stützmauern im neuen Gelände (sechste Abnahme, 26. Dezember: Böschungen bis 2:1 ohne gezeichnete Mauer, im Text «mit Mauern zu lösen»).
 * Böschungen sind höchstens 1:1 (ort.ts, GRUBE); wo das Gelände danach noch springt (neben Weg, Parkfeld, Hauszugang und Grube), steht eine
 * Mauer. Gesucht wird sie im fertigen Gelände selbst, Punkt für Punkt in einem Netz von 0.25 m: so hat jeder Sprung seine Mauer, woher er auch
 * kommt, und Lageplan, Schnitte und Axonometrie zeichnen dieselbe Liste (`graben.mauern`).
 */
import { enthaelt, type Flaeche, type Punkt } from '@/lib/architekt/geometrie';
import type { Baukoerper, Graben, Stuetzmauer } from '@/lib/architekt/typen';
import { gelaendeAmHaus, GRUBE } from './ort';

type Gel = Parameters<typeof gelaendeAmHaus>[1];
/** Ab diesem Sprung steht eine Mauer (darunter ein Stellriemen oder eine Stufe im Rasen), so dick und so tief unter dem tieferen Boden ist sie gezeichnet; ihr Mass steht im Lageplan ab `schrift`, die Legende nennt die höchste. Meter (Annahme). */
export const MAUER = { ab: 0.28, dick: 0.25, fuss: 0.4, schrift: 0.5 } as const;
const NETZ = 0.25, NEBEN = 0.45;
export const mauernVon = (k: Pick<Baukoerper, 'graben'> | null | undefined): Stuetzmauer[] => (k?.graben ?? []).flatMap(g => g.mauern ?? []);
export const mauerText = (m: number) => `Stützmauer ${m.toFixed(2)}`;

/** Vereinfacht einen Linienzug: kein Punkt liegt danach mehr als `tol` daneben. */
function glaetten(z: Punkt[], tol: number): Punkt[] {
  if (z.length < 3) return z;
  const [a, b] = [z[0], z[z.length - 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  let weit = 0, n = 0;
  z.forEach((p, i) => { const d = l < 1e-9 ? Math.hypot(p[0] - a[0], p[1] - a[1]) : Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / l; if (d > weit) { weit = d; n = i; } });
  return weit <= tol ? [a, b] : [...glaetten(z.slice(0, n + 1), tol).slice(0, -1), ...glaetten(z.slice(n), tol)];
}

/** Die Mauern um die Häuser. `zu`: wo kein Gelände liegt, die Häuser und die offene Rampe (sie hat ihre eigenen Mauern, garage-teile.ts). */
export function stuetzmauern(k: Pick<Baukoerper, 'mitte' | 'kote' | 'gelaendeUeberEg'>, graben: Graben[], g: Gel, zu: Flaeche): Stuetzmauer[] {
  const flaechen = graben.flatMap(x => [...(x.nurZugang ? [] : [x]), ...(x.wege ?? []), ...(x.auffuellung ?? []), ...(x.abtrag ?? []), ...(x.zugaenge ?? []).map(z => ({ mitte: z.o, laenge: 6, tiefe: 6, richtung: 0 }))]);
  if (!flaechen.length || k.kote == null) return [];
  const neu = gelaendeAmHaus({ ...k, graben }, g), roh = gelaendeAmHaus(k, g, true), kote = k.kote, rand = GRUBE.breit + GRUBE.boeschung + 2 * NETZ, zuK = zu.map(v => ({ v, x0: Math.min(...v[0].map(p => p[0])), x1: Math.max(...v[0].map(p => p[0])), y0: Math.min(...v[0].map(p => p[1])), y1: Math.max(...v[0].map(p => p[1])) }));
  // Nur Felder des Netzes, die an etwas Gebautem liegen; jede Höhe einmal gerechnet.
  const o: Punkt = [Math.floor(k.mitte[0]), Math.floor(k.mitte[1])], P = (i: number, j: number): Punkt => [o[0] + i * NETZ, o[1] + j * NETZ], nah = new Set<number>(), BREIT = 1 << 14, nr = (i: number, j: number) => (i + BREIT / 2) * BREIT + j + BREIT / 2;
  // Zuerst Felder von 1 m, dann ihre Punkte: die Stücke eines Wegs liegen dicht übereinander.
  const felder = new Set<number>(), J = Math.round(1 / NETZ);
  for (const f of flaechen) {
    const c = Math.cos(f.richtung), s = Math.sin(f.richtung), a = f.laenge / 2 + rand, b = f.tiefe / 2 + rand, hx = Math.abs(a * c) + Math.abs(b * s), hy = Math.abs(a * s) + Math.abs(b * c);
    for (let i = Math.floor(f.mitte[0] - hx - o[0]); i <= f.mitte[0] + hx - o[0]; i++) for (let j = Math.floor(f.mitte[1] - hy - o[1]); j <= f.mitte[1] + hy - o[1]; j++) {
      const dx = o[0] + i + 0.5 - f.mitte[0], dy = o[1] + j + 0.5 - f.mitte[1];
      if (Math.abs(dx * c + dy * s) <= a + 0.7 && Math.abs(dy * c - dx * s) <= b + 0.7) felder.add(nr(i, j));
    }
  }
  for (const n of felder) { const i = Math.floor(n / BREIT) - BREIT / 2, j = (n % BREIT) - BREIT / 2; for (let x = 0; x < J; x++) for (let y = 0; y < J; y++) nah.add(nr(i * J + x, j * J + y)); }
  const hoehe = new Map<number, { z: number; r: number } | null>(), bei = (i: number, j: number) => {
    const n = nr(i, j); let h = hoehe.get(n);
    if (h === undefined) { const p = P(i, j), da = nah.has(n) && !zuK.some(q => p[0] >= q.x0 && p[0] <= q.x1 && p[1] >= q.y0 && p[1] <= q.y1 && enthaelt([q.v], p)); h = da ? { z: neu(p), r: roh(p) } : null; hoehe.set(n, h); }
    return h;
  };
  /** Das Gelände dicht vor und hinter dem grössten Sprung zwischen zwei Punkten. */
  const sprungAn = (a: Punkt, b: Punkt): [number, number] => {
    let s = 0, t = 1; const f = (u: number) => neu([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]); let za = f(0), zb = f(1);
    for (let i = 0; i < 6; i++) { const m = (s + t) / 2, z = f(m); if (Math.abs(z - za) > Math.abs(zb - z)) { t = m; zb = z; } else { s = m; za = z; } }
    return [za, zb];
  };
  // Zwischen zwei Netzpunkten mit einem Sprung liegt ein Stück Mauer: die halbe Masche quer dazu. `links`: der tiefere Boden liegt links davon.
  const stuecke: { a: Punkt; b: Punkt; name: [string, string]; hoch: number }[] = [], ecke = (i: number, j: number) => `${2 * i} ${2 * j}`;
  for (const n of nah) {
    const i = Math.floor(n / BREIT) - BREIT / 2, j = (n % BREIT) - BREIT / 2, p = bei(i, j);
    if (!p) continue;
    for (const [di, dj] of [[1, 0], [0, 1]] as const) {
      const q = bei(i + di, j + dj);
      if (!q || Math.abs(q.z - p.z) < MAUER.ab || Math.abs(q.z - p.z) < Math.abs(q.r - p.r) + 0.1) continue;
      // Ein Sprung, nicht nur ein steiles Stück.
      const [zp, zq] = sprungAn(P(i, j), P(i + di, j + dj));
      if (Math.abs(zq - zp) < 0.75 * MAUER.ab) continue;
      const m: [number, number] = [i + di / 2, j + dj / 2], A: [number, number] = [m[0] - dj / 2, m[1] + di / 2], B: [number, number] = [m[0] + dj / 2, m[1] - di / 2], tiefLinks = q.z < p.z;
      // Von A nach B liegt q links (quer zu (di, dj)); gedreht, damit der tiefere Boden immer links liegt.
      const [u, v] = tiefLinks ? [A, B] : [B, A];
      stuecke.push({ a: P(...u), b: P(...v), name: [ecke(...u), ecke(...v)], hoch: Math.abs(zq - zp) });
    }
  }
  // Stücke zu Zügen: jedes beginnt, wo ein anderes endet.
  const ab = new Map<string, number[]>(); stuecke.forEach((s, n) => ab.set(s.name[0], [...(ab.get(s.name[0]) ?? []), n]));
  const zuEnde = new Set(stuecke.map(s => s.name[1])), weg = new Set<number>(), zuege: { zug: Punkt[]; sprung: number }[] = [];
  for (const n0 of [...stuecke.keys()].sort((x, y) => Number(zuEnde.has(stuecke[x].name[0])) - Number(zuEnde.has(stuecke[y].name[0])))) {
    if (weg.has(n0)) continue;
    const zug: Punkt[] = [stuecke[n0].a];
    let sprung = 0;
    for (let n: number | undefined = n0; n != null;) { weg.add(n); zug.push(stuecke[n].b); sprung = Math.max(sprung, stuecke[n].hoch); n = (ab.get(stuecke[n].name[1]) ?? []).find(x => !weg.has(x)); }
    zuege.push({ zug, sprung });
  }
  return zuege.flatMap(({ zug, sprung }): Stuetzmauer[] => {
    const e = glaetten(zug, 0.32), punkte: Stuetzmauer['punkte'] = [];
    e.slice(1).forEach((b, i) => {
      const a = e[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), t: Punkt = [(b[0] - a[0]) / (l || 1), (b[1] - a[1]) / (l || 1)], n = Math.max(1, Math.round(l / 0.5));
      for (let s = i ? 1 : 0; s <= n; s++) {
        const p: Punkt = [a[0] + ((b[0] - a[0]) * s) / n, a[1] + ((b[1] - a[1]) * s) / n], m: Punkt = s === 0 ? [p[0] + t[0] * 0.1, p[1] + t[1] * 0.1] : s === n ? [p[0] - t[0] * 0.1, p[1] - t[1] * 0.1] : p;
        const [links, rechts] = sprungAn([m[0] - t[1] * NEBEN, m[1] + t[0] * NEBEN], [m[0] + t[1] * NEBEN, m[1] - t[0] * NEBEN]).map(z => z + kote);
        punkte.push({ p, u: Math.min(links, rechts), o: Math.max(links, rechts) });
      }
    });
    // Ein Haken dazwischen, an dem beide Seiten gleich hoch liegen, ist keine Mauer (in einer Ecke des Netzes).
    const steht = punkte.filter((q, i) => !i || i === punkte.length - 1 || q.o - q.u >= 0.1);
    const lang = steht.slice(1).reduce((s, b, i) => s + Math.hypot(b.p[0] - steht[i].p[0], b.p[1] - steht[i].p[1]), 0), hoch = Math.max(...steht.map(q => q.o - q.u));
    return lang < 0.45 ? [] : [{ punkte: steht, laenge: lang, hoehe: Math.max(hoch, sprung) }];
  });
}

/**
 * Höhen entlang einer Linie mit ihren Sprüngen: wo das Gelände zwischen zwei Stellen springt, stehen beide Höhen dicht nebeneinander, statt
 * einer schrägen Linie von 0.25 m.
 */
export function mitSpruengen(ts: number[], z: (t: number) => number): [number, number][] {
  const aus: [number, number][] = [];
  ts.forEach((t, i) => {
    const b: [number, number] = [t, z(t)];
    if (i) {
      let l = aus[aus.length - 1], r = b;
      if (Math.abs(r[1] - l[1]) > 1.05 * (t - l[0]) + 0.05) {
        while (r[0] - l[0] > 0.002) { const m: [number, number] = [(l[0] + r[0]) / 2, z((l[0] + r[0]) / 2)]; if (Math.abs(m[1] - l[1]) > Math.abs(r[1] - m[1])) r = m; else l = m; }
        if (Math.abs(r[1] - l[1]) > 0.1) aus.push(l, r);
      }
    }
    aus.push(b);
  });
  return aus;
}
/** Die Mauern, die eine Schnittlinie quert: wo das Profil springt, vom tieferen zum höheren Boden; `s`: nach welcher Seite der höhere liegt. */
export interface MauerImSchnitt { t: number; u: number; o: number; s: 1 | -1 }
export const mauernImSchnitt = (profil: [number, number][]): MauerImSchnitt[] => profil.slice(1).flatMap((q, i) => { const p = profil[i], d = q[1] - p[1]; return q[0] - p[0] < 0.01 && Math.abs(d) >= MAUER.ab ? [{ t: (p[0] + q[0]) / 2, u: Math.min(p[1], q[1]), o: Math.max(p[1], q[1]), s: d > 0 ? 1 as const : -1 as const }] : []; });
/** Ihr Körper um die Linie, mit dem Fuss unter dem tieferen Boden. */
export const mauerKoerper = (m: Pick<MauerImSchnitt, 't' | 'u' | 'o'>): { t0: number; t1: number; z0: number; z1: number } => ({ t0: m.t - MAUER.dick / 2, t1: m.t + MAUER.dick / 2, z0: m.u - MAUER.fuss, z1: m.o });
