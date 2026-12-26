/**
 * Bad und Dusche in den Quartiererhaltungszonen der Stadt Zürich: ein Raum ist erst ein Bad, wenn WC, Lavabo und Dusche oder Wanne
 * darin stehen, mit Platz davor. Der Planer, die Prüfung und die Zeichnung fragen dieselbe Funktion: was als Bad gilt, ist auch so
 * gezeichnet.
 *
 * Abnahme vom 25. Dezember 2026: an Z047 hatte keine der vier Wohnungen ein Bad (ein Splitter von 0.3 m² galt als eines), und in 195 von
 * 2'475 Wohnungen fehlte das WC, weil die Wanne zuerst gestellt wurde.
 */
import type { Punkt } from '@/lib/architekt/geometrie';
import { drinnen, mass, type ZRaum, type ZTuer } from './zeile-plan';

export interface ZApparat { art: 'wc' | 'lavabo' | 'dusche' | 'wanne'; umriss: Punkt[] }
/**
 * Breite an der Wand und Tiefe je Apparat, das bequemste Mass zuerst; davor eine freie Fläche von 0.60 m Tiefe, vor WC und Lavabo
 * mindestens 0.60 m breit, und bis dorthin ein Weg von 0.55 m (Annahmen, in Anlehnung an DIN 18022).
 */
export const APPARAT = {
  wc: [[0.4, 0.6]], lavabo: [[0.8, 0.45], [0.6, 0.45], [0.5, 0.4]],
  wanne: [[1.7, 0.75], [1.6, 0.7]], dusche: [[0.9, 0.9], [0.8, 0.8]],
  davor: 0.6, breit: 0.6, weg: 0.55,
  /** Vor einer Tür, die nach aussen aufgeht. */
  tritt: 0.5,
} as const;
/** Kleiner ist kein Bad, m²; unter dieser Breite steht man nicht vor dem Apparat, Meter. */
export const BAD_MINDESTENS = { m2: 2.0, breite: 1.0 } as const;

/** Was eine Tür in diesem Raum freihält: ihre Breite, so tief wie ihr Flügel; auf der Seite, auf die er nicht schlägt, der Tritt davor (`tritt`). */
export function tuerPlatz(r: Punkt[], t: ZTuer, tritt = 0.7): Punkt[] | null {
  const l = Math.hypot(t.b[0] - t.a[0], t.b[1] - t.a[1]) || 1, d: Punkt = [(t.b[0] - t.a[0]) / l, (t.b[1] - t.a[1]) / l], m: Punkt = [(t.a[0] + t.b[0]) / 2, (t.a[1] + t.b[1]) / 2];
  const s = [1, -1].find(x => drinnen(r, [m[0] - d[1] * x * (t.wand / 2 + 0.1), m[1] + d[0] * x * (t.wand / 2 + 0.1)]));
  if (!s) return null;
  // Zwei Zentimeter Luft ringsum: `trifft` lässt einen durchgehen.
  const tief = (s === t.auf || tritt === 0.7 ? Math.max(t.ohneBlatt ? 0.5 : l, 0.7) : tritt) + 0.02, e = (q: Punkt, x: number, y: number): Punkt => [q[0] + d[0] * x - d[1] * s * y, q[1] + d[1] * x + d[0] * s * y];
  return [e(t.a, -0.02, 0), e(t.b, 0.02, 0), e(t.b, 0.02, tief), e(t.a, -0.02, tief)];
}

type Art = ZApparat['art'];
/** Ein Apparat an einer Wand: sein Umriss und die Fläche davor. */
interface Stelle { u: Punkt[]; vor: Punkt[]; wert: number }
interface Kasten4 { x0: number; y0: number; x1: number; y1: number }
const kasten4 = (r: Punkt[]): Kasten4 => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [x, y] of r) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return { x0, y0, x1, y1 }; };
/** Überdecken sich zwei konvexe Vielecke um mehr als `luft` (Trennachsen)? */
export function ueberdeckt(a: Punkt[], b: Punkt[], luft = 0.01): boolean {
  for (const r of [a, b]) for (let i = 0; i < r.length; i++) {
    const p = r[i], q = r[(i + 1) % r.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (l < 1e-6) continue;
    const nx = (q[1] - p[1]) / l, ny = (p[0] - q[0]) / l;
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const z of a) { const w = z[0] * nx + z[1] * ny; a0 = Math.min(a0, w); a1 = Math.max(a1, w); }
    for (const z of b) { const w = z[0] * nx + z[1] * ny; b0 = Math.min(b0, w); b1 = Math.max(b1, w); }
    if (a1 < b0 + luft || b1 < a0 + luft) return false;
  }
  return true;
}
/** Liegt ein Viereck ganz im Raum, auf einen halben Zentimeter? Seine Ecken innen, und keine Wand läuft hindurch. */
function imRaum(r: Punkt[], v: Punkt[], schritt = 0.005): boolean {
  const mx = (v[0][0] + v[2][0]) / 2, my = (v[0][1] + v[2][1]) / 2, k = v.map(([x, y]): Punkt => { const l = Math.hypot(mx - x, my - y) || 1; return [x + ((mx - x) / l) * schritt * Math.SQRT2, y + ((my - y) / l) * schritt * Math.SQRT2]; });
  if (!k.every(p => drinnen(r, p))) return false;
  const seite = (a: Punkt, b: Punkt, p: Punkt) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
  for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length];
    for (let j = 0; j < 4; j++) { const c = k[j], d = k[(j + 1) % 4]; if (seite(a, b, c) > 0 !== seite(a, b, d) > 0 && seite(c, d, a) > 0 !== seite(c, d, b) > 0) return false; }
  }
  return true;
}
/** Gerade Punkte weg: eine Wand in Stücken ist eine Wand. */
const gerade = (r: Punkt[]) => { const o = [...r]; for (let i = 0; i < o.length && o.length > 3;) { const p = o[i], a = o[(i + o.length - 1) % o.length], b = o[(i + 1) % o.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; if (Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / l < 0.004) o.splice(i, 1); else i++; } return o; };

/**
 * Alle Stellen eines Apparats rundum an den Wänden, an der Fassade zuletzt. Dort beginnt das Fenster über Kopfhöhe des Sitzenden; unter der
 * Schräge fehlt die Höhe zum Stehen, da bleiben es WC und Wanne (`Stehen`).
 */
function stellen(r: Punkt[], b: number, t: number, breit: number, gesperrt: Punkt[][], fassade: (m: Punkt) => boolean): Stelle[] {
  const out: Stelle[] = [];
  let ang = 0; r.forEach((a, i) => { const q = r[(i + 1) % r.length]; ang += a[0] * q[1] - q[0] * a[1]; });
  const s = ang > 0 ? 1 : -1; // innen liegt links der Kante, wo der Umriss gegen den Uhrzeigersinn läuft
  r.forEach((a, i) => {
    const q = r[(i + 1) % r.length], l = Math.hypot(q[0] - a[0], q[1] - a[1]);
    if (l < 0.35) return;
    const aussen = fassade([(a[0] + q[0]) / 2, (a[1] + q[1]) / 2]);
    const d: Punkt = [(q[0] - a[0]) / l, (q[1] - a[1]) / l], n: Punkt = [-d[1] * s, d[0] * s], P = (x: number, y: number): Punkt => [a[0] + d[0] * x + n[0] * y, a[1] + d[1] * x + n[1] * y];
    const lo = Math.min(0, l - b), hi = Math.max(0, l - b), N = Math.max(1, Math.ceil((hi - lo) / 0.1));
    for (let k = 0; k <= N; k++) {
      const x = lo + ((hi - lo) * k) / N, u = [P(x, 0), P(x + b, 0), P(x + b, t), P(x, t)];
      if (!imRaum(r, u) || gesperrt.some(g => ueberdeckt(u, g))) continue;
      // Die Fläche davor darf seitlich rücken, wo der Apparat in der Ecke steht.
      const m = Math.max(b, breit), rand = m - b;
      const vor = [0.5, 0, 1].map(z => { const y = x - rand * z; return [P(y, t), P(y + m, t), P(y + m, t + APPARAT.davor), P(y, t + APPARAT.davor)]; }).find(v => imRaum(r, v));
      if (vor) out.push({ u, vor, wert: (k === 0 || k === N ? 0 : 1) + (aussen ? 2 : 0) });
    }
  });
  return out.sort((x, y) => x.wert - y.wert);
}

/** Kommt man von der Tür vor jeden Apparat? Ein Weg von 0.55 m, in Feldern von 5 cm. */
function wegFrei(r: Punkt[], steht: Punkt[][], ziele: Punkt[], tueren: Punkt[][]): boolean {
  const F = 0.05, { x0, y0, x1, y1 } = kasten4(r), nx = Math.ceil((x1 - x0) / F), ny = Math.ceil((y1 - y0) / F), h2 = (APPARAT.weg / 2 - 0.01) ** 2, frei = new Int8Array(nx * ny);
  const kanten = [r, ...steht].flatMap(w => w.map((a, i) => [a, w[(i + 1) % w.length]] as const));
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const p: Punkt = [x0 + (i + 0.5) * F, y0 + (j + 0.5) * F];
    if (!drinnen(r, p) || steht.some(w => drinnen(w, p))) continue;
    let ok = 1;
    for (const [a, b] of kanten) { const ex = b[0] - a[0], ey = b[1] - a[1], l2 = ex * ex + ey * ey, t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * ex + (p[1] - a[1]) * ey) / l2)) : 0, dx = p[0] - a[0] - t * ex, dy = p[1] - a[1] - t * ey; if (dx * dx + dy * dy < h2) { ok = 0; break; } }
    frei[j * nx + i] = ok;
  }
  const bei = (p: Punkt): number[] => { const o: number[] = [], i0 = Math.floor((p[0] - x0) / F), j0 = Math.floor((p[1] - y0) / F); for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const i = i0 + di, j = j0 + dj; if (i >= 0 && j >= 0 && i < nx && j < ny && frei[j * nx + i]) o.push(j * nx + i); } return o; };
  const mitte = (v: Punkt[]): Punkt => [(v[0][0] + v[2][0]) / 2, (v[0][1] + v[2][1]) / 2];
  const offen = tueren.length ? tueren.flatMap(t => bei(mitte(t))) : bei(ziele[0]), da = new Uint8Array(nx * ny); for (const i of offen) da[i] = 1;
  while (offen.length) { const i = offen.pop()!, x = i % nx; for (const j of [x > 0 ? i - 1 : -1, x + 1 < nx ? i + 1 : -1, i - nx, i + nx]) if (j >= 0 && j < da.length && frei[j] && !da[j]) { da[j] = 1; offen.push(j); } }
  return ziele.every(z => bei(z).some(i => da[i]));
}

/**
 * Wo man an einer Fassade aufrecht steht: dort dürfen auch Lavabo und Dusche stehen, unter dem hohen Fenster des Bads. In den
 * Vollgeschossen überall (`VOLL`), unter dem Dach nur mit Stehhöhe; ohne Angabe nirgends.
 */
export interface Stehen { key: string; frei: (u: Punkt[]) => boolean }
export const VOLL: Stehen = { key: 'voll', frei: () => true };
const MERK = new Map<string, ZApparat[]>();
/**
 * WC, Lavabo und Dusche oder Wanne in diesem Raum. Zuerst alle drei zusammen, im Bad die Wanne vor der Dusche; geht das nicht auf, WC und
 * Lavabo, sonst das WC allein: es ist das letzte, was fehlen darf.
 */
export function nasszelle(raum: Pick<ZRaum, 'art' | 'umriss'>, tueren: ZTuer[], fassade: (m: Punkt) => boolean, stehen: Stehen | null = null): ZApparat[] {
  const r = gerade(raum.umriss);
  if (mass(r) < 0.9) return [];
  const zu = tueren.flatMap(t => { const p = tuerPlatz(r, t, APPARAT.tritt); return p ? [p] : []; }), aussen = r.map((a, i) => fassade([(a[0] + r[(i + 1) % r.length][0]) / 2, (a[1] + r[(i + 1) % r.length][1]) / 2]));
  const key = `${raum.art}|${stehen?.key ?? ''}|${[r, ...zu].map(x => x.map(p => `${Math.round(p[0] * 200)},${Math.round(p[1] * 200)}`).join(' ')).join('|')}|${aussen.map(Number).join('')}`;
  let x = MERK.get(key);
  if (!x) { if (MERK.size > 20000) MERK.clear(); x = suchen(r, raum.art, zu, fassade, stehen); MERK.set(key, x); }
  return x;
}
function suchen(r: Punkt[], art: ZRaum['art'], zu: Punkt[][], fassade: (m: Punkt) => boolean, stehen: Stehen | null): ZApparat[] {
  const je = (a: Art) => APPARAT[a].map(([b, t]) => { const x = stellen(r, b, t, a === 'wc' || a === 'lavabo' ? APPARAT.breit : 0, zu, fassade); return a === 'wc' || a === 'wanne' ? x : x.filter(y => !fassade([(y.u[0][0] + y.u[1][0]) / 2, (y.u[0][1] + y.u[1][1]) / 2]) || !!stehen?.frei(y.u)); }).filter(x => x.length);
  const wc = je('wc')[0] ?? [], lavabo = je('lavabo');
  const vertragen = (a: Stelle, b: Stelle) => !ueberdeckt(a.u, b.u) && !ueberdeckt(a.u, b.vor) && !ueberdeckt(a.vor, b.u);
  const mitte = (v: Punkt[]): Punkt => [(v[0][0] + v[2][0]) / 2, (v[0][1] + v[2][1]) / 2], aus = (...x: [Art, Stelle][]): ZApparat[] => x.map(([a, s]) => ({ art: a, umriss: s.u }));
  const geht = (...x: Stelle[]) => wegFrei(r, x.map(s => s.u), x.map(s => mitte(s.vor)), zu);
  const baden: [Art, Stelle[]][] = [...(art === 'bad' ? je('wanne').map((s): [Art, Stelle[]] => ['wanne', s]) : []), ...je('dusche').map((s): [Art, Stelle[]] => ['dusche', s])];
  for (const [a, ds] of baden) {
    let versuche = 0;
    for (const d of ds) {
      const ws = wc.filter(w => vertragen(d, w));
      if (!ws.length) continue;
      for (const ls of lavabo) for (const l of ls) {
        if (!vertragen(d, l)) continue;
        const w = ws.find(q => vertragen(q, l));
        if (!w) continue;
        if (geht(d, w, l)) return aus(['wc', w], ['lavabo', l], [a, d]);
        if (++versuche > 60) break;
      }
      if (versuche > 60) break;
    }
  }
  let n = 0;
  for (const ls of lavabo) for (const w of wc) for (const l of ls) if (vertragen(w, l) && n++ < 60 && geht(w, l)) return aus(['wc', w], ['lavabo', l]);
  const w = wc.find(q => geht(q));
  return w ? aus(['wc', w]) : [];
}
/** Ein ganzes Bad: WC, Lavabo und Dusche oder Wanne stehen, wo man sie brauchen kann. */
export const istBad = (x: ZApparat[]) => ['wc', 'lavabo'].every(a => x.some(y => y.art === a)) && x.some(y => y.art === 'dusche' || y.art === 'wanne');
