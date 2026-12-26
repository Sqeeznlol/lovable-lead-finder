/**
 * Aus der zulässigen Hülle ein Haus, das man baut (Quartiererhaltungszonen der Stadt Zürich, huelle-q.ts).
 *
 * Bis zum 24. Dezember 2026 war der Umriss die Hülle selbst: jeder Knick der Nachbargrenze und jede Rundung eines Abstands
 * stand als Fassade da, das Dach lief in Wellen (Q22: 14 Kanten an der Hofseite). Hier wird in die Hülle ein Haus aus
 * wenigen geraden Fassaden gelegt, immer ganz in ihr drin, darum nie näher an einer Grenze oder höher als sie. Was dabei
 * verloren geht, steht als Zahl bei der Variante.
 *
 * Dazu das Dach aus ebenen Flächen und das Raster der Fensterachsen: beides lesen Rechnung und Zeichnung hier.
 */
import { abstandPunktStrecke, ohne as ohneFlaeche, ringMass, vereint, type Flaeche, type Punkt, type Ring } from '@/lib/architekt/geometrie';

/** Kürzer wird keine Fassade: ein Versatz ist mindestens so breit, Meter (Annahme). */
export const KANTE_AB = 1.4;
/** Eine Ecke mehr muss diesen Anteil der Fläche bringen, sonst bleibt sie weg (Annahme). */
export const ECKE_BRINGT = 0.015;
/** Mehr Kanten hat kein Haus: ein Rechteck mit zwei klaren Versätzen. */
export const KANTEN_MAX = 8;

/** So viele Kanten nur, wo ein Haus mit acht mehr als ein Zehntel der Hülle verschenkt (Z043: 30 %): ein Winkel mit abgeschrägter Ecke. */
export const KANTEN_REICH = 10;
/** Eine Ecke unter 50° kostet diesen Anteil der Fläche: dort steht kein Möbel, und kein Fenster hat Platz (Annahme). */
const SPITZ_KOSTET = 0.02;

interface Linie { p: Punkt; w: number }
const schnitt = (a: Linie, b: Linie): Punkt | null => {
  const ca = Math.cos(a.w), sa = Math.sin(a.w), cb = Math.cos(b.w), sb = Math.sin(b.w), det = ca * sb - sa * cb;
  if (Math.abs(det) < 0.05) return null;
  const t = ((b.p[0] - a.p[0]) * sb - (b.p[1] - a.p[1]) * cb) / det;
  return [a.p[0] + ca * t, a.p[1] + sa * t];
};
const TOL = 0.02, TOL2 = TOL * TOL;
/** Im Vieleck oder höchstens die Toleranz daneben. Zehntausendfach gefragt: ohne neue Felder und Wurzeln. */
function drinOderRand(r: Ring, px: number, py: number, tol2 = TOL2): boolean {
  let d = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const ax = r[j][0], ay = r[j][1], bx = r[i][0], by = r[i][1];
    if ((by > py) !== (ay > py) && px < ((ax - bx) * (py - by)) / (ay - by) + bx) d = !d;
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    let t = l2 < 1e-12 ? 0 : ((px - ax) * dx + (py - ay) * dy) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const ex = px - ax - t * dx, ey = py - ay - t * dy;
    if (ex * ex + ey * ey <= tol2) return true;
  }
  return d;
}
/** Im Vieleck und mehr als die Toleranz vom Rand. */
function tiefDrin(r: Ring, px: number, py: number, tol2 = TOL2): boolean {
  let d = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const ax = r[j][0], ay = r[j][1], bx = r[i][0], by = r[i][1];
    if ((by > py) !== (ay > py) && px < ((ax - bx) * (py - by)) / (ay - by) + bx) d = !d;
  }
  if (!d) return false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const ax = r[j][0], ay = r[j][1], dx = r[i][0] - ax, dy = r[i][1] - ay, l2 = dx * dx + dy * dy;
    let t = l2 < 1e-12 ? 0 : ((px - ax) * dx + (py - ay) * dy) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const ex = px - ax - t * dx, ey = py - ay - t * dy;
    if (ex * ex + ey * ey <= tol2) return false;
  }
  return true;
}
const randMerk = new WeakMap<Ring, Ring>();
/** Die Ecken der Hülle und Punkte alle zwei Meter dazwischen. */
function randPunkte(E: Ring): Ring {
  let r = randMerk.get(E);
  if (!r) { r = E.flatMap((a, i) => { const b = E[(i + 1) % E.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2)); return Array.from({ length: n }, (_, k): Punkt => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]); }); randMerk.set(E, r); }
  return r;
}
/** Liegt P in E? Schnell: jede Ecke von P in E, und der Rand von E läuft nirgends durch P. */
function liegtIn(P: Ring, E: Ring): boolean {
  for (const p of P) if (!drinOderRand(E, p[0], p[1])) return false;
  for (const e of randPunkte(E)) if (tiefDrin(P, e[0], e[1])) return false;
  return true;
}
/** Dasselbe entlang der Kanten geprüft: für die Form, die genommen wird. */
function ganzIn(P: Ring, E: Ring): boolean {
  if (!liegtIn(P, E)) return false;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.5);
    for (let k = 1; k < n; k++) if (!drinOderRand(E, a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n)) return false;
  }
  return true;
}
/** Keine Kante kreuzt eine andere, und keine ist ein Punkt. */
function einfach(r: Ring): boolean {
  const n = r.length;
  for (let i = 0; i < n; i++) {
    const a = r[i], b = r[(i + 1) % n], ux = b[0] - a[0], uy = b[1] - a[1];
    if (ux * ux + uy * uy < 1e-4) return false;
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const c = r[j], d = r[(j + 1) % n], s1 = ux * (c[1] - a[1]) - uy * (c[0] - a[0]), s2 = ux * (d[1] - a[1]) - uy * (d[0] - a[0]);
      if (s1 * s2 >= 0) continue;
      const vx = d[0] - c[0], vy = d[1] - c[1];
      if ((vx * (a[1] - c[1]) - vy * (a[0] - c[0])) * (vx * (b[1] - c[1]) - vy * (b[0] - c[0])) < 0) return false;
    }
  }
  return true;
}

type Topf = Map<number, { r: Ring; m: number }[]>;
/** Ein Schritt: jede Kette von Kanten durch eine Gerade oder durch nichts ersetzt (die Nachbarn verlängert). Die besten `breit` je Kantenzahl. */
function schritte(P: Ring, E: Ring, richtungen: number[], fein: boolean, topf: Topf, breit: number): void {
  const n = P.length, w = P.map((a, i) => { const b = P[(i + 1) % n]; return Math.atan2(b[1] - a[1], b[0] - a[0]); });
  const lauf = P.map((a, i) => Math.hypot(P[(i + 1) % n][0] - a[0], P[(i + 1) % n][1] - a[1]));
  const versuche = (r: Ring) => {
    if (r.length < 4) return;
    const m = ringMass(r), l = topf.get(r.length) ?? [];
    if (m <= 0 || l.length >= breit && m <= l[l.length - 1].m + 1e-6) return;
    if (l.some(x => Math.abs(x.m - m) < 1e-4)) return;
    if (!einfach(r) || !liegtIn(r, E)) return;
    l.push({ r, m }); l.sort((x, y) => y.m - x.m); if (l.length > breit) l.pop();
    topf.set(r.length, l);
  };
  for (let i = 0; i < n; i++) for (let k = 1; k <= Math.min(n - 2, fein ? 6 : 3); k++) {
    // Kanten i … i+k−1 weg; davor die Kante i−1, danach i+k.
    const vor = (i + n - 1) % n, nach = (i + k) % n;
    const rest: Ring = []; for (let j = nach; j !== i; j = (j + 1) % n) rest.push(P[j]);
    // rest beginnt mit der Ecke am Ende der Kette und endet mit der Ecke vor ihr (P[i] fehlt).
    if (k >= 2) versuche([...rest, P[i]]);
    const L0: Linie = { p: P[vor], w: w[vor] }, L1: Linie = { p: P[nach], w: w[nach] };
    if (vor !== nach) { const s = schnitt(L0, L1); if (s) versuche([...rest.slice(1), s]); }
    if (!fein || k < 2 || vor === nach) continue;
    let lang = i; for (let j = 0; j < k; j++) { const x = (i + j) % n; if (lauf[x] > lauf[lang]) lang = x; }
    const eck = Array.from({ length: k + 1 }, (_, j) => P[(i + j) % n]);
    for (const d of [w[lang], ...richtungen]) {
      const c = Math.cos(d), s = Math.sin(d), gesehen: number[] = [];
      for (const q of eck) {
        const o = -s * q[0] + c * q[1];
        if (gesehen.some(x => Math.abs(x - o) < 0.02)) continue;
        gesehen.push(o);
        const N: Linie = { p: q, w: d }, a = schnitt(L0, N), b = schnitt(N, L1);
        if (a && b) versuche([...rest.slice(1), a, b]);
      }
    }
  }
}

/**
 * Jede Fassade so weit hinaus, wie die Hülle reicht, auch leicht gedreht (nach einer Kante der Hülle oder einer der Haupt-
 * richtungen), reihum, bis nichts mehr dazukommt. Ohne diesen Schritt blieb das Haus dort stehen, wo die Vereinfachung der
 * Hülle aufhörte: an Z043 704 von 991 m² im Erdgeschoss.
 */
function ausreizen(P: Ring, E: Ring, richtungen: number[]): Ring {
  let r = P, m = ringMass(P);
  const rand = randPunkte(E);
  const eR = E.flatMap((a, i) => { const b = E[(i + 1) % E.length]; return Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.4 ? [Math.atan2(b[1] - a[1], b[0] - a[0])] : []; });
  for (let runde = 0; runde < 8; runde++) {
    const vorher = m;
    for (let i = 0; i < r.length; i++) {
      const n = r.length, a = r[i], b = r[(i + 1) % n], z = r[(i + n - 1) % n], y = r[(i + 2) % n], w = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const L0: Linie = { p: z, w: Math.atan2(a[1] - z[1], a[0] - z[0]) }, L1: Linie = { p: b, w: Math.atan2(y[1] - b[1], y[0] - b[0]) };
      const l0 = Math.hypot(a[0] - z[0], a[1] - z[1]), l1 = Math.hypot(y[0] - b[0], y[1] - b[1]);
      const nahe = [...richtungen, ...eR].map(d => w + Math.atan2(Math.sin(d - w), Math.cos(d - w))).map(d => (Math.abs(d - w) > Math.PI / 2 ? d - Math.sign(d - w) * Math.PI : d)).filter(d => Math.abs(d - w) < 0.4);
      const dreh: number[] = [w]; for (const d of nahe) if (dreh.every(x => Math.abs(x - d) > 0.012)) dreh.push(d);
      let neu: { r: Ring; m: number } | null = null;
      for (const d of dreh) for (const t of d === w ? [0.5] : [0, 0.5, 1]) {
        const q: Punkt = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], nx = Math.sin(d), ny = -Math.cos(d);
        const mit = (s: number): Ring | null => {
          const N: Linie = { p: [q[0] + nx * s, q[1] + ny * s], w: d }, u = schnitt(L0, N), v = schnitt(N, L1);
          if (!u || !v || (v[0] - u[0]) * Math.cos(d) + (v[1] - u[1]) * Math.sin(d) < KANTE_AB) return null;
          // Die Fassaden daneben werden dabei nicht kürzer als erlaubt.
          if (Math.hypot(u[0] - z[0], u[1] - z[1]) < Math.min(KANTE_AB, l0) || Math.hypot(y[0] - v[0], y[1] - v[1]) < Math.min(KANTE_AB, l1)) return null;
          const x = r.slice(); x[i] = u; x[(i + 1) % n] = v;
          // Das Haus lag schon in der Hülle: geprüft werden nur die zwei neuen Ecken und der Rand der Hülle dort, wo es wächst.
          if (!drinOderRand(E, u[0], u[1]) || !drinOderRand(E, v[0], v[1]) || !einfach(x) || ringMass(x) <= 0) return null;
          const x0 = Math.min(a[0], b[0], u[0], v[0]), x1 = Math.max(a[0], b[0], u[0], v[0]), y0 = Math.min(a[1], b[1], u[1], v[1]), y1 = Math.max(a[1], b[1], u[1], v[1]);
          for (const e of rand) if (e[0] > x0 && e[0] < x1 && e[1] > y0 && e[1] < y1 && tiefDrin(x, e[0], e[1])) return null;
          return x;
        };
        let lo = 0, x = mit(0);
        if (!x) { for (const s of [-0.3, -1, -2.5]) { x = mit(s); if (x) { lo = s; break; } } }
        if (!x) continue;
        let hi = lo + 8;
        for (let k = 0; k < 11; k++) { const s = (lo + hi) / 2, y2 = mit(s); if (y2) { lo = s; x = y2; } else hi = s; }
        const mx = ringMass(x);
        if (mx > (neu?.m ?? m) + 0.01) neu = { r: x, m: mx };
      }
      if (neu) { r = neu.r; m = neu.m; }
    }
    if (m < vorher * 1.002) break;
  }
  // Gesucht ist mit zwei Zentimetern Spiel; ausgereizt stünde jede Fassade so weit vor der Hülle. Darum rundum wieder zurück.
  const n = r.length, zurueck = r.map((a, i): Linie => { const b = r[(i + 1) % n], w = Math.atan2(b[1] - a[1], b[0] - a[0]); return { p: [a[0] - Math.sin(w) * 0.018, a[1] + Math.cos(w) * 0.018], w }; });
  const eng = zurueck.map((l, i) => schnitt(zurueck[(i + n - 1) % n], l));
  return eng.every(Boolean) && einfach(eng as Ring) ? eng as Ring : P;
}
const winkelIn = (r: Ring, i: number) => { const n = r.length, a = r[(i + n - 1) % n], q = r[i], b = r[(i + 1) % n]; const w = Math.atan2(a[1] - q[1], a[0] - q[0]) - Math.atan2(b[1] - q[1], b[0] - q[0]); return ((w % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI); };

const merk = new Map<string, Ring[]>();
/**
 * Das Haus in der Hülle: höchstens `kanten` gerade Fassaden, keine kürzer als KANTE_AB, jede Ecke muss ihre Fläche bringen.
 * Findet sich keines, bleibt die Hülle. Die beste Form zuerst, danach bis zu fünf andere, die fast gleich viel bringen: unter
 * dem Dach kann eine davon die bessere sein.
 */
export function baubareFormen(ring: Ring, kanten = KANTEN_MAX): Ring[] {
  if (ring.length <= 4) return [ring];
  const o = ring[0], key = `${kanten}|${ring.map(p => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(' ')}`;
  const da = merk.get(key);
  if (da) return da;
  const E = ring.map(p => [p[0] - o[0], p[1] - o[1]] as Punkt), mE = ringMass(E);
  let P: Ring = E;
  // Grob: Knicke weg, die fast nichts kosten.
  while (P.length > kanten + 4) {
    const topf: Topf = new Map();
    schritte(P, E, [], false, topf, 1);
    const naechste = [...topf.values()].flat().filter(x => x.r.length < P.length).sort((a, b) => (mE - a.m) / (P.length - a.r.length) - (mE - b.m) / (P.length - b.r.length))[0];
    if (naechste) { P = naechste.r; continue; }
    // Lauter Zacken, bei denen weder Weglassen noch Abkürzen in der Hülle bleibt: eine Gerade innen davor.
    schritte(P, E, [], true, topf, 1);
    const innen = [...topf.values()].flat().filter(x => x.r.length < P.length).sort((a, b) => b.m - a.m)[0];
    if (!innen) break;
    P = innen.r;
  }
  // Richtungen: die längsten Kanten und quer dazu.
  const lang = E.map((a, i) => { const b = E[(i + 1) % E.length]; return { l: Math.hypot(b[0] - a[0], b[1] - a[1]), w: Math.atan2(b[1] - a[1], b[0] - a[0]) }; }).sort((x, y) => y.l - x.l).slice(0, 2);
  const richtungen = lang.flatMap(x => [x.w, x.w + Math.PI / 2]);
  const topf: Topf = new Map([[P.length, [{ r: P, m: ringMass(P) }]]]);
  for (let n = P.length; n > 4; n--) for (const x of topf.get(n) ?? []) schritte(x.r, E, richtungen, true, topf, 5);
  const geht = (r: Ring) => r.length <= kanten && r.every((a, i) => { const b = r[(i + 1) % r.length]; return Math.hypot(b[0] - a[0], b[1] - a[1]) >= KANTE_AB; });
  const wert = (r: Ring) => ringMass(r) - mE * (ECKE_BRINGT * (r.length - 4) + SPITZ_KOSTET * r.filter((_, i) => winkelIn(r, i) < 0.87).length);
  // Je Kantenzahl die zwei besten, ausgereizt.
  const vorerst = [...topf.entries()].flatMap(([n, l]) => (n > kanten ? [] : l.slice(0, 2).map(x => ({ r: x.r, wert: wert(x.r) })))), spitze = Math.max(...vorerst.map(x => x.wert));
  // Das Ausreizen bringt höchstens wenige Prozent: was weiter zurückliegt, holt nicht auf.
  const alle = vorerst.filter(x => x.wert > spitze - 0.08 * mE).flatMap(x => [ausreizen(x.r, E, richtungen), x.r]).filter(r => geht(r) && ganzIn(r, E)).map(r => ({ r, wert: wert(r) })).sort((a, b) => b.wert - a.wert);
  const gut: typeof alle = [];
  for (const x of alle) if (gut.length < 6 && x.wert > alle[0].wert - 0.04 * mE && gut.every(y => y.r.length !== x.r.length || Math.abs(y.wert - x.wert) > 0.002 * mE)) gut.push(x);
  const aus = gut.length ? gut.map(x => x.r.map(p => [p[0] + o[0], p[1] + o[1]] as Punkt)) : [ring];
  if (merk.size > 400) merk.clear();
  merk.set(key, aus);
  return aus;
}
/**
 * Wo eine Fassade oben weniger als `bis` hinter der unteren läge, auf die untere legen, sofern die Hülle es zulässt: an der
 * Brandmauer von Q17 lag das 4. Obergeschoss wegen einiger Zentimeter 1.19 m zurück (25. Dezember 2026).
 */
export function aufUntere(oben: Ring, unten: Ring, huelle: Ring, bis: number): Ring {
  const o = unten[0], lokal = (r: Ring) => r.map(p => [p[0] - o[0], p[1] - o[1]] as Punkt), E = lokal(huelle), U = lokal(unten);
  let r = lokal(oben);
  for (let i = 0; i < r.length; i++) {
    const n = r.length, a = r[i], b = r[(i + 1) % n], z = r[(i + n - 1) % n], y = r[(i + 2) % n], m: Punkt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], w = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const k = U.map((p, j) => { const q = U[(j + 1) % U.length]; return { p, w: Math.atan2(q[1] - p[1], q[0] - p[0]), d: abstandPunktStrecke(m, p, q) }; }).filter(x => x.d < bis && Math.cos(x.w - w) > 0.97).sort((x, y2) => x.d - y2.d)[0];
    if (!k) continue;
    const N: Linie = { p: k.p, w: k.w }, u = schnitt({ p: z, w: Math.atan2(a[1] - z[1], a[0] - z[0]) }, N), v = schnitt(N, { p: b, w: Math.atan2(y[1] - b[1], y[0] - b[0]) });
    if (!u || !v) continue;
    const x = r.slice(); x[i] = u; x[(i + 1) % n] = v;
    if (einfach(x) && ringMass(x) > 0 && ganzIn(x, E)) r = x;
  }
  return r.map(p => [p[0] + o[0], p[1] + o[1]] as Punkt);
}
export const baubareForm = (ring: Ring): Ring => baubareFormen(ring)[0];

// --------------------------------------------------------------- Dach aus ebenen Flächen

interface Rand { a: Punkt; b: Punkt; giebel: boolean; /** Verlängerung einer Fassade durch das Haus: am einspringenden Winkel. */ innen?: true }
interface Eck { p: Punkt; k: Rand }
/** Ein konvexer Teil des Umrisses mit den Geraden, die ihn begrenzen. */
export type DachTeil = Eck[];

/** Abstand eines Punkts von der Geraden, positiv nach innen (Umriss gegen den Uhrzeigersinn). */
const vor = (k: Rand, p: Punkt) => ((k.b[0] - k.a[0]) * (p[1] - k.a[1]) - (k.b[1] - k.a[1]) * (p[0] - k.a[0])) / (Math.hypot(k.b[0] - k.a[0], k.b[1] - k.a[1]) || 1);
/** Was von einem Teil übrig bleibt, wo `wert` nicht negativ ist; die neue Kante gehört zu `k`. */
function kappen(t: DachTeil, wert: (p: Punkt) => number, k: Rand): DachTeil {
  const out: DachTeil = [];
  for (let i = 0; i < t.length; i++) {
    const a = t[i], b = t[(i + 1) % t.length], da = wert(a.p), db = wert(b.p);
    if (da >= -1e-9) out.push(a);
    if ((da >= -1e-9) !== (db >= -1e-9)) { const x = da / (da - db), p: Punkt = [a.p[0] + (b.p[0] - a.p[0]) * x, a.p[1] + (b.p[1] - a.p[1]) * x]; out.push({ p, k: da >= -1e-9 ? k : a.k }); }
  }
  const o = out.filter((x, i) => { const y = out[(i + 1) % out.length]; return Math.hypot(x.p[0] - y.p[0], x.p[1] - y.p[1]) > 1e-6; });
  return o.length >= 3 ? o : [];
}
const ringVon = (t: DachTeil): Ring => t.map(x => x.p);
const teilMass = (t: DachTeil) => (t.length < 3 ? 0 : ringMass(ringVon(t)));

/**
 * Der Umriss als konvexe Teile: am einspringenden Winkel läuft jede der beiden Fassaden einmal durch. Über jedem Teil liegt
 * ein gewöhnliches Walm- oder Satteldach, das Dach ist überall das höhere; so entstehen Kehlen statt runder Mulden. Kein
 * Punkt liegt höher als unter 45° ab der nächsten Traufe (§ 281 Abs. 1 PBG): der Abstand zur Geraden ist nie grösser als
 * der zur Fassade.
 */
export function dachTeile(ks: { a: Punkt; b: Punkt; giebel: boolean }[]): DachTeil[] {
  const teilen = (t: DachTeil, tiefe: number): DachTeil[] => {
    const n = t.length;
    for (let i = 0; tiefe < 7 && i < n; i++) {
      const v = t[(i + n - 1) % n], q = t[i], w = t[(i + 1) % n];
      if ((q.p[0] - v.p[0]) * (w.p[1] - q.p[1]) - (q.p[1] - v.p[1]) * (w.p[0] - q.p[0]) >= -1e-6) continue;
      const k1: Rand = { ...v.k, innen: true }, k2: Rand = { ...q.k, innen: true };
      // Geschnitten wird bis zum nächsten Rand, nicht mit der ganzen Halbebene: bei zwei einspringenden Ecken hintereinander (Q22) lag sonst ein Stück des Hauses in keinem Teil, ohne Dach.
      const nach = (d: Punkt): { j: number; h: Punkt } | null => {
        let best: { j: number; h: Punkt; s: number } | null = null;
        for (let j = 0; j < n; j++) {
          if (j === i || j === (i + n - 1) % n) continue;
          const a = t[j].p, b = t[(j + 1) % n].p, e: Punkt = [b[0] - a[0], b[1] - a[1]], nenner = d[0] * e[1] - d[1] * e[0];
          if (Math.abs(nenner) < 1e-12) continue;
          const s = ((a[0] - q.p[0]) * e[1] - (a[1] - q.p[1]) * e[0]) / nenner, u = ((a[0] - q.p[0]) * d[1] - (a[1] - q.p[1]) * d[0]) / nenner;
          if (s > 1e-6 && u > -1e-9 && u < 1 + 1e-9 && (!best || s < best.s)) best = { j, s, h: [q.p[0] + d[0] * s, q.p[1] + d[1] * s] };
        }
        return best;
      };
      const vorn = nach([q.p[0] - v.p[0], q.p[1] - v.p[1]]), hinten = nach([q.p[0] - w.p[0], q.p[1] - w.p[1]]);
      if (!vorn || !hinten) return [kappen(t, p => vor(v.k, p), k1), kappen(t, p => vor(q.k, p), k2)].filter(x => teilMass(x) > 0.5).flatMap(x => teilen(x, tiefe + 1));
      const lauf = (von: number, bis: number): DachTeil => { const r: DachTeil = []; for (let j = von; j !== bis; j = (j + 1) % n) r.push(t[j]); return r; };
      return [
        [{ p: vorn.h, k: t[vorn.j].k }, ...lauf((vorn.j + 1) % n, i), { p: q.p, k: k1 }],
        [...lauf(i, hinten.j), t[hinten.j], { p: hinten.h, k: k2 }],
      ].filter(x => teilMass(x) > 0.5).flatMap(x => teilen(x, tiefe + 1));
    }
    return [t];
  };
  return teilen(ks.map(k => ({ p: k.a, k: { a: k.a, b: k.b, giebel: k.giebel } })), 0);
}
/** Der Umriss, an den Traufen um `traufe` und an den Giebeln um `giebel` eingezogen, mit geraden Kehlen. */
export function dachEinzug(teile: DachTeil[], traufe: number, giebel: number): Flaeche {
  const rs = teile.map(t => { let r = t; for (const { k } of t) { const d = k.giebel ? (k.innen ? 0 : giebel) : traufe; if (d > 0 && r.length) r = kappen(r, p => vor(k, p) - d, k); } return r; }).filter(r => teilMass(r) > 0.01);
  return rs.length === 1 ? [[ringVon(rs[0])]] : rs.length ? vereint(...rs.map(r => [[ringVon(r)]] as Flaeche)) : [];
}
/** Wie hoch das Dach an einem Punkt über der Traufe liegt, höchstens `h`. */
export function dachUeberTraufe(teile: DachTeil[], h: number, p: Punkt): number {
  let hoch = 0;
  for (const t of teile) {
    if (t.some(({ k }) => vor(k, p) < -0.02)) continue;
    let m = h; for (const { k } of t) if (!k.giebel) m = Math.min(m, Math.max(0, vor(k, p)));
    hoch = Math.max(hoch, m);
  }
  return hoch;
}
/** Die Dachflächen als ebene Vielecke: je Ebene eine, und oben waagrecht die Fläche auf der Firsthöhe. */
export function dachFlaechen(teile: DachTeil[], h: number): { schraeg: Dachflaeche[]; oben: Ring[] } {
  const schraeg: Dachflaeche[] = [];
  teile.forEach((t, i) => {
    for (const { k } of t) {
      if (k.giebel || schraeg.length && t.findIndex(x => x.k.a === k.a) < t.findIndex(x => x.k === k)) continue;
      let z = kappen(t, p => h - vor(k, p), k);
      for (const { k: f } of t) if (f !== k && !f.giebel && f.a !== k.a && z.length) z = kappen(z, p => vor(f, p) - vor(k, p), k);
      if (teilMass(z) < 0.02) continue;
      // Wo ein anderer Teil höher liegt, gilt seine Fläche; bei gleicher Höhe zeichnet sie der erste.
      let st: Flaeche = [[ringVon(z)]];
      teile.forEach((u, j) => {
        if (j === i || !st.length) return;
        let hoeher: DachTeil = u;
        for (const { k: f } of u) if (!f.giebel && hoeher.length) hoeher = kappen(hoeher, p => vor(f, p) - vor(k, p) + (j < i ? 1e-4 : -1e-4), f);
        if (teilMass(hoeher) > 0.02) st = ohneFlaeche(st, [[ringVon(hoeher)]]);
      });
      for (const v of st) if (ringMass(v[0]) > 0.05) schraeg.push({ ring: v[0], a: k.a, b: k.b, ...(v.length > 1 ? { loecher: v.slice(1) } : {}) });
    }
  });
  return { schraeg: ebenen(schraeg), oben: dachEinzug(teile, h, 0).map(v => v[0]) };
}
type Dachflaeche = { ring: Ring; a: Punkt; b: Punkt; loecher?: Ring[] };
/**
 * Stücke derselben Ebene sind eine Dachfläche. An einem einspringenden Winkel gehört dieselbe Traufe zu zwei Teilen des Umrisses; bis
 * zum 25. Dezember 2026 lag die Fläche darum in zwei Stücken da, mit einer Kante, die es nicht gibt, und das zweite übermalte die
 * Lukarnen auf dem ersten (116 von 233 Grundrissen, an 41 davon sah man es an einer Lukarne).
 */
function ebenen(fs: Dachflaeche[]): Dachflaeche[] {
  const dieselbe = (x: Dachflaeche, y: Dachflaeche) => {
    const l = Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1]) || 1, m = Math.hypot(y.b[0] - y.a[0], y.b[1] - y.a[1]) || 1;
    return ((x.b[0] - x.a[0]) * (y.b[0] - y.a[0]) + (x.b[1] - x.a[1]) * (y.b[1] - y.a[1])) / (l * m) > 0.99999
      && [y.a, y.b].every(p => Math.abs((x.b[0] - x.a[0]) * (p[1] - x.a[1]) - (x.b[1] - x.a[1]) * (p[0] - x.a[0])) / l < 0.02);
  };
  const je: Dachflaeche[][] = [];
  for (const f of fs) { const g = je.find(x => dieselbe(x[0], f)); if (g) g.push(f); else je.push([f]); }
  return je.flatMap(g => (g.length === 1 ? g : vereint(...g.map(x => [[breiter(x.ring), ...(x.loecher ?? [])]] as Flaeche)).filter(v => ringMass(v[0]) > 0.05).map((v): Dachflaeche => {
    // Die Traufe, die an diesem Stück liegt.
    const n = (x: Dachflaeche) => Math.min(...v[0].map(p => abstandPunktStrecke(p, x.a, x.b))), k = [...g].sort((x, y) => n(x) - n(y))[0], loecher = v.slice(1).filter(r => Math.abs(ringMass(r)) > 0.02);
    return { ring: ohneGerade(v[0]), a: k.a, b: k.b, ...(loecher.length ? { loecher } : {}) };
  })));
}
/** Einen Millimeter breiter: zwischen zwei Stücken bleibt vom Rechnen ein Zehntel davon offen, und sie blieben zwei. */
const breiter = (r: Ring): Ring => { const n = r.length; return r.map((p, i): Punkt => { const a = r[(i + n - 1) % n], b = r[(i + 1) % n], l1 = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1, l2 = Math.hypot(b[0] - p[0], b[1] - p[1]) || 1, x = (p[1] - a[1]) / l1 + (b[1] - p[1]) / l2, y = -(p[0] - a[0]) / l1 - (b[0] - p[0]) / l2; return [p[0] + x * 1e-3, p[1] + y * 1e-3]; }); };
/** Ecken weg, an denen der Rand gerade weiterläuft: dort endete ein Stück. */
const ohneGerade = (r: Ring): Ring => {
  const o = r.filter((p, i) => { const q = r[(i + 1) % r.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-4; });
  for (let i = 0; i < o.length && o.length > 3;) { const p = o[i], a = o[(i + o.length - 1) % o.length], b = o[(i + 1) % o.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; if (Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / l > 3e-3) i++; else o.splice(i, 1); }
  return o;
};

/** Eine lotrechte Wand zwischen zwei Dachhöhen: von a nach b, das tiefere Dach liegt rechts davon. Höhen über der Traufe. */
export interface DachWand { a: Punkt; b: Punkt; unten: [number, number]; oben: [number, number] }
/**
 * Wo zwei Dächer verschieden hoch aneinanderstossen, steht eine Wand: am einspringenden Winkel endet das Dach des tieferen Hausteils
 * mit einem Giebel über dem Dach daneben. Bis zum 25. Dezember 2026 fehlte sie, und man sah durch das Dach (Q23, Q06).
 */
export function dachWaende(teile: DachTeil[], h: number): DachWand[] {
  const out: DachWand[] = [], ks = teile.flatMap(t => t.map(x => x.k));
  teile.forEach(t => t.forEach((e, i) => {
    if (!e.k.innen || !e.k.giebel) return;
    const a = e.p, b = t[(i + 1) % t.length].p, l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 0.02) return;
    const d: Punkt = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n: Punkt = [-d[1], d[0]], P = (s: number, v: number): Punkt => [a[0] + d[0] * s + n[0] * v, a[1] + d[1] * s + n[1] * v];
    // Entlang der Kante ist jede Höhe stückweise gerade: Knicke nur, wo zwei Abstände gleich sind, null oder die Firsthöhe.
    const f = ks.map(k => ({ c: vor(k, a), m: (vor(k, b) - vor(k, a)) / l })), knicke = new Set<number>([0, l]);
    const knick = (c: number, m: number) => { if (Math.abs(m) > 1e-9) { const s = -c / m; if (s > 0 && s < l) knicke.add(Math.round(s * 1e4) / 1e4); } };
    f.forEach((x, j) => { knick(x.c, x.m); knick(x.c - h, x.m); for (let q = j + 1; q < f.length; q++) knick(x.c - f[q].c, x.m - f[q].m); });
    const ss = [...knicke].sort((x, y) => x - y);
    for (let j = 0; j + 1 < ss.length; j++) {
      const s0 = ss[j], s1 = ss[j + 1]; if (s1 - s0 < 0.01) continue;
      const z = (s: number, v: number) => dachUeberTraufe(teile, h, P(s, v)), e0 = Math.min(0.004, (s1 - s0) / 4), bei = (v: number): [number, number] => { const x = z(s0 + e0, v), y = z(s1 - e0, v), m = (y - x) / (s1 - s0 - 2 * e0); return [x - m * e0, y + m * e0]; };
      const hier = bei(0.03), dort = bei(-0.03), um = Math.abs(hier[0] - dort[0]) + Math.abs(hier[1] - dort[1]);
      if (um < 0.16) continue;
      if (hier[0] + hier[1] > dort[0] + dort[1]) out.push({ a: P(s0, 0), b: P(s1, 0), unten: dort, oben: hier }); else out.push({ a: P(s1, 0), b: P(s0, 0), unten: [hier[1], hier[0]], oben: [dort[1], dort[0]] });
    }
  }));
  // Dieselbe Wand kann zwei Teile begrenzen: einmal genügt.
  return out.filter((w, i) => out.findIndex(x => Math.hypot(x.a[0] - w.a[0], x.a[1] - w.a[1]) < 0.02 && Math.hypot(x.b[0] - w.b[0], x.b[1] - w.b[1]) < 0.02) === i);
}
/** Was am Dach offen bliebe, m²: Fläche ohne Dach oder doppelt gedeckt, und Stufen ohne Wand. Null heisst geschlossen. */
export function dachOffen(d: { umriss: Punkt[]; traufen: [Punkt, Punkt][]; traufe: number; oben: number }): number {
  const teile = teileVon(d), h = d.oben - d.traufe, f = dachFlaechen(teile, h), waende = dachWaende(teile, h), ganz = ringMass(d.umriss);
  const summe = f.schraeg.reduce((s, x) => s + ringMass(x.ring) - (x.loecher ?? []).reduce((q, l) => q + Math.abs(ringMass(l)), 0), 0) + f.oben.reduce((s, x) => s + ringMass(x), 0);
  let offen = Math.max(0, Math.abs(ganz - summe) - 0.2);
  // Jede Kante jeder Dachfläche: links und rechts gleich hoch, am Rand des Hauses, oder eine Wand schliesst den Sprung.
  for (const r of [...f.schraeg.map(x => x.ring), ...f.oben]) r.forEach((a, i) => {
    const b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.1) return;
    const n: Punkt = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l];
    for (const t of [0.25, 0.5, 0.75]) {
      const m: Punkt = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      if (d.umriss.some((p, j) => abstandPunktStrecke(m, p, d.umriss[(j + 1) % d.umriss.length]) < 0.05)) continue;
      const sprung = Math.abs(dachUeberTraufe(teile, h, [m[0] - n[0] * 0.03, m[1] - n[1] * 0.03]) - dachUeberTraufe(teile, h, [m[0] + n[0] * 0.03, m[1] + n[1] * 0.03]));
      if (sprung > 0.12 && !waende.some(w => abstandPunktStrecke(m, w.a, w.b) < 0.05)) offen += (sprung * l) / 3;
    }
  });
  return offen;
}
/** Sprünge in einem Schnittprofil (alle fünf Zentimeter ein Punkt): dort steht die Wand zwischen den zwei Dächern; `hoch`: wo das höhere liegt. */
export const profilWaende = (ps: [number, number][]): { t: number; unten: number; oben: number; hoch: 1 | -1 }[] =>
  ps.slice(1).flatMap((q, i) => { const p = ps[i]; return Math.abs(q[1] - p[1]) > 0.3 ? [{ t: (p[0] + q[0]) / 2, unten: Math.min(p[1], q[1]), oben: Math.max(p[1], q[1]), hoch: q[1] > p[1] ? 1 as const : -1 as const }] : []; });

const dachMerk = new WeakMap<object, DachTeil[]>();
/** Die Teile eines gezeichneten Dachs: aus seinem Umriss und den Traufen, einmal je Dach. */
export function teileVon(d: { umriss: Punkt[]; traufen: [Punkt, Punkt][] }): DachTeil[] {
  let t = dachMerk.get(d);
  if (!t) {
    t = dachTeile(d.umriss.map((a, i) => { const b = d.umriss[(i + 1) % d.umriss.length], m: Punkt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; return { a, b, giebel: !d.traufen.some(([x, y]) => abstandPunktStrecke(m, x, y) < 0.02) }; }));
    dachMerk.set(d, t);
  }
  return t;
}
/** Höhe der Dachfläche über einem Punkt, in denselben Metern wie Traufe und First: für jede Zeichnung dieselbe. */
export const dachHoeheAn = (d: { umriss: Punkt[]; traufen: [Punkt, Punkt][]; traufe: number; oben: number }, p: Punkt): number => d.traufe + dachUeberTraufe(teileVon(d), d.oben - d.traufe, p);

// --------------------------------------------------------------- Fensterachsen

/** Raster der Fensterachsen: rund 3 m, ein Zimmer breit (Annahme). */
export const ACHSE = 3.0;
/** Von der Ecke bis zur ersten Achse mindestens, bis sie zählt: halbes Fenster, Leibung, Wand. */
const ACHSE_RAND = 1.25;
export interface Fassade { a: Punkt; b: Punkt; l: number; /** Mitten der Fenster, Meter ab a. */ achsen: number[] }
/** Die Achsen einer Fassade: gleich weit auseinander, Aussenwände abgezogen. */
export function achsen(a: Punkt, b: Punkt, wand = 0.4): number[] {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]), licht = l - 2 * wand;
  if (licht < 1.6) return [];
  const n = Math.max(1, Math.round(licht / ACHSE)), s = licht / n;
  return Array.from({ length: n }, (_, i) => wand + s * (i + 0.5));
}
/** Das Raster des Erdgeschosses gilt oben weiter, wo eine Fassade auf oder hinter der unteren liegt; sonst ihr eigenes. */
export function fassaden(ring: Ring, unten: Ring | null = null): Fassade[] {
  const basis = unten ? unten.map((a, i) => { const b = unten[(i + 1) % unten.length]; return { a, b, w: Math.atan2(b[1] - a[1], b[0] - a[0]), achsen: achsen(a, b) }; }) : [];
  return ring.map((a, i) => {
    const b = ring[(i + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), w = Math.atan2(b[1] - a[1], b[0] - a[0]), m: Punkt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const f = basis.filter(x => Math.abs(Math.sin(x.w - w)) < 0.09 && Math.cos(x.w - w) > 0).map(x => ({ x, d: abstandPunktStrecke(m, x.a, x.b) })).sort((x, y) => x.d - y.d)[0]?.x;
    if (!f) return { a, b, l, achsen: achsen(a, b) };
    const c = Math.cos(f.w), s = Math.sin(f.w), je = f.achsen.map(t => { const p: Punkt = [f.a[0] + c * t, f.a[1] + s * t]; return (p[0] - a[0]) * Math.cos(w) + (p[1] - a[1]) * Math.sin(w); }).filter(t => t >= ACHSE_RAND - 1e-6 && t <= l - ACHSE_RAND + 1e-6);
    return { a, b, l, achsen: je.length || l < 2.4 ? je : achsen(a, b) };
  });
}

/** Lukarnen im ersten Dachgeschoss: aussen 1.90 m breit, innen 1.50 m (Annahme). */
export const LUKARNE = { aussen: 1.9, innen: 1.5, hoehe: 2.3 } as const;
export interface Lukarne { /** Vorderkante auf der Fassade, gegen den Uhrzeigersinn. */ a: Punkt; b: Punkt; /** Boden im Lichten, von der Aussenwand bis zur gezählten Fläche. */ innen: Ring; m2: number }
/**
 * Lukarnen auf den Fensterachsen, je Traufe höchstens auf einem Drittel ihrer Länge (§ 292 PBG in der Fassung bis 28. Februar
 * 2017) und so weit von einer Ecke mit Walm weg, dass sie nicht in den Grat laufen. `bis`: so weit hinter der Fassade beginnt
 * die gezählte Fläche.
 */
export function lukarnenSetzen(ks: { a: Punkt; b: Punkt; laenge: number; giebel: boolean; brand?: boolean }[], unten: Ring, wand: number, bis: number): Lukarne[] {
  const fs = fassaden(ks.map(k => k.a), unten);
  return ks.flatMap((k, i) => {
    if (k.giebel || k.brand || bis - wand < 0.3) return [];
    const n = ks.length, frei = (x: { giebel: boolean }) => (x.giebel ? 1.4 : LUKARNE.aussen / 2 + LUKARNE.hoehe);
    const as = fs[i].achsen.filter(t => t >= frei(ks[(i + n - 1) % n]) && t <= k.laenge - frei(ks[(i + 1) % n])), zahl = Math.min(as.length, Math.floor(k.laenge / 3 / LUKARNE.aussen + 1e-6));
    const d: Punkt = [(k.b[0] - k.a[0]) / k.laenge, (k.b[1] - k.a[1]) / k.laenge], q: Punkt = [-d[1], d[0]];
    const P = (t: number, v: number): Punkt => [k.a[0] + d[0] * t + q[0] * v, k.a[1] + d[1] * t + q[1] * v];
    return [...new Set(Array.from({ length: zahl }, (_, j) => Math.round(((j + 0.5) * as.length) / zahl - 0.5)))].map(j => {
      const t = as[j], w = LUKARNE.innen / 2;
      return { a: P(t - LUKARNE.aussen / 2, 0), b: P(t + LUKARNE.aussen / 2, 0), innen: [P(t - w, wand), P(t + w, wand), P(t + w, bis), P(t - w, bis)] as Ring, m2: LUKARNE.innen * (bis - wand) };
    });
  });
}
