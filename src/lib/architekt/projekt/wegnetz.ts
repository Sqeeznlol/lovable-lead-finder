/**
 * Wo ein Weg oder eine Zufahrt durchgeht: der kürzeste Linienzug um Häuser, Sitzplätze und Gärten, in seiner ganzen Breite auf dem
 * eigenen Land.
 *
 * Bis zur fünften Abnahme (25. Dezember) galt nur die Mittellinie: am Rainweg 3 in Horgen lagen 9.8 von 40.2 m Weg zum Teil beim
 * Nachbarn, an der engsten Stelle blieben 0.90 m. Seither bleibt die Mitte überall die halbe Breite von jeder Grenze weg, auch
 * von der Strasse; erst auf den letzten Metern läuft sie über die Strassengrenze hinaus (`EINLAUF`).
 */
import { abstandStrecken, enthaelt, type Flaeche, type Punkt } from '@/lib/architekt/geometrie';
import type { Baufeld } from '@/lib/architekt/typen';

type Strecke = [Punkt, Punkt];
/** Das eigene Land mit seinen Grenzen: zu den Nachbarn, zu Strasse und Weg. */
export interface WegLand { grund: Flaeche; nachbar: Strecke[]; strasse: Strecke[] }
/** So nah an seinem Ziel darf ein Weg die Strassengrenze streifen, Meter: flacher als rund 30° läuft er nicht hinaus. */
export const EINLAUF = 1.8;
/** So weit bleibt der Rand eines Wegs von jeder Hauswand, Meter (Annahme). */
export const WAND_FREI = 0.3;

const LAND = new WeakMap<Baufeld['grenze'], Map<string, WegLand>>();
/** Das Land eines Baufelds. `tor`: wo eine hinterliegende Parzelle über den Nachbarn erreicht wird; dort ist die Grenze `weit` Meter links und rechts offen. */
export function wegLand(b: Pick<Baufeld, 'grenze' | 'grundstueck'>, tor: Punkt | null = null, weit = 1.3): WegLand {
  const m = LAND.get(b.grenze) ?? new Map<string, WegLand>(), name = tor ? `${tor.join()} ${weit}` : '', da = m.get(name);
  if (da) return da;
  const fern = (g: { a: Punkt; b: Punkt }) => !tor || abstandStrecken(g.a, g.b, tor, tor) > weit;
  // Stücke in einer Geraden zu einer Strecke: die Prüfung fragt jede.
  const zug = (gs: { a: Punkt; b: Punkt }[]) => gs.reduce<Strecke[]>((l, g) => {
    const v = l[l.length - 1], w = (p: Punkt, q: Punkt) => Math.atan2(q[1] - p[1], q[0] - p[0]);
    if (v && Math.hypot(v[1][0] - g.a[0], v[1][1] - g.a[1]) < 1e-6 && Math.abs(Math.sin(w(v[0], v[1]) - w(g.a, g.b))) < 1e-4) v[1] = g.b; else l.push([g.a, g.b]);
    return l;
  }, []);
  const land: WegLand = { grund: b.grundstueck, nachbar: zug(b.grenze.filter(g => g.art === 'nachbar' && fern(g))), strasse: zug(b.grenze.filter(g => g.art !== 'nachbar' || !fern(g))) };
  m.set(name, land); LAND.set(b.grenze, m);
  return land;
}

/** Der Abstand einer Strecke von den Grenzen, höchstens `bis`. */
function abstandZu(p: Punkt, q: Punkt, liste: Strecke[], bis: number): number {
  const x0 = Math.min(p[0], q[0]) - bis, x1 = Math.max(p[0], q[0]) + bis, y0 = Math.min(p[1], q[1]) - bis, y1 = Math.max(p[1], q[1]) + bis;
  let d = bis;
  for (const [a, b] of liste) if (Math.max(a[0], b[0]) >= x0 && Math.min(a[0], b[0]) <= x1 && Math.max(a[1], b[1]) >= y0 && Math.min(a[1], b[1]) <= y1) d = Math.min(d, abstandStrecken(p, q, a, b));
  return d;
}

/** Ob ein Streifen von 2 × `halb` um die Strecke auf dem Land liegt; `ziel`: sie endet auf der Strasse. */
export function streckeFrei(land: WegLand, p: Punkt, q: Punkt, halb: number, ziel: boolean): boolean {
  if (abstandZu(p, q, land.nachbar, halb) < halb - 0.01) return false;
  const l = Math.hypot(q[0] - p[0], q[1] - p[1]), weg = halb * (EINLAUF / 0.9);
  if (ziel && l <= weg) return enthaelt(land.grund, [p[0] + (q[0] - p[0]) * 0.02, p[1] + (q[1] - p[1]) * 0.02]);
  const e: Punkt = ziel ? [q[0] + ((p[0] - q[0]) * weg) / l, q[1] + ((p[1] - q[1]) * weg) / l] : q;
  // Vom Vorplatz an der Strasse weg darf der Anfang näher liegen als die halbe Breite, wo der Vorplatz selbst es tut.
  return abstandZu(p, e, land.strasse, halb) >= halb - 0.01 && enthaelt(land.grund, p) && enthaelt(land.grund, e);
}
/** Die Mitte des Wegs an einem Punkt: auf dem Land, die halbe Breite von jeder Grenze. */
const punktFrei = (land: WegLand, p: Punkt, halb: number) => abstandZu(p, p, land.nachbar, halb) >= halb - 0.01 && abstandZu(p, p, land.strasse, halb) >= halb - 0.01 && enthaelt(land.grund, p);

/** Punkte um die einspringenden Ecken des Grundstücks, um die ein Weg biegt; je Land und Breite einmal. */
const ECKEN = new WeakMap<WegLand, Map<number, Punkt[]>>();
function landEcken(land: WegLand, halb: number): Punkt[] {
  const m = ECKEN.get(land) ?? new Map<number, Punkt[]>(), da = m.get(halb);
  if (da) return da;
  const aus: Punkt[] = [], r = halb * 1.09;
  for (const v of land.grund) for (const ring of v) ring.forEach((p, i) => {
    const a = ring[(i + ring.length - 1) % ring.length], b = ring[(i + 1) % ring.length], ab = Math.hypot(p[0] - a[0], p[1] - a[1]), pb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    // Umrisse laufen gegen den Uhrzeigersinn: rechts herum ist die Ecke einspringend.
    if (((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) > -0.05 * ab * pb) return;
    for (let k = 0; k < 12; k++) { const w = (k * Math.PI) / 6, q: Punkt = [p[0] + r * Math.cos(w), p[1] + r * Math.sin(w)]; if (punktFrei(land, q, halb)) aus.push(q); }
  });
  m.set(halb, aus); ECKEN.set(land, m);
  return aus;
}

/** `sicht`: von Ecke zu Ecke 0 ungeprüft, 1 frei, 2 verstellt; `ziele`: dasselbe von jeder Ecke zu einem Punkt, den mehrere Wege fragen. */
interface Netz { ecken: Punkt[]; sperren: Punkt[][]; sicht: Uint8Array; ziele: Map<string, Uint8Array> }
const NETZE = new WeakMap<Punkt[][], { land: WegLand; halb: number; abstand: number; netz: Netz }[]>();
const weiter = (u: Punkt[], d: number): Punkt[] => u.map((p, i) => { const q = u[(i + 1) % u.length], o = u[(i + u.length - 1) % u.length], e = (x: Punkt): Punkt => { const l = Math.hypot(p[0] - x[0], p[1] - x[1]) || 1; return [(p[0] - x[0]) / l, (p[1] - x[1]) / l]; }, e1 = e(q), e2 = e(o); return [p[0] + d * (e1[0] + e2[0]), p[1] + d * (e1[1] + e2[1])]; });
/** Wie weit ein Punkt vor der nächsten Seite eines konvexen Vielecks liegt, in den Achsen der Seiten; negativ: darin. */
function davor(p: Punkt, u: Punkt[]): number {
  let s = 0;
  for (let i = 0; i < u.length; i++) { const a = u[i], b = u[(i + 1) % u.length]; s += a[0] * b[1] - b[0] * a[1]; }
  return Math.max(...u.map((a, i) => { const b = u[(i + 1) % u.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return ((s >= 0 ? 1 : -1) * ((b[1] - a[1]) * (p[0] - a[0]) - (b[0] - a[0]) * (p[1] - a[1]))) / l; }));
}
/** Ein Vieleck mit seinem Rechteck und je Kante Anfang, Normale und Länge: gefragt wird es von jeder Ecke des Netzes aus. */
const SEITEN = new WeakMap<Punkt[], Float64Array>();
function seitenVon(u: Punkt[]): Float64Array {
  let f = SEITEN.get(u);
  if (f) return f;
  f = new Float64Array(4 + 5 * u.length);
  let s = 0;
  for (let i = 0; i < u.length; i++) { const a = u[i], b = u[(i + 1) % u.length]; s += a[0] * b[1] - b[0] * a[1]; }
  const dreh = s >= 0 ? 1 : -1;
  f[0] = Math.min(...u.map(p => p[0])); f[1] = Math.max(...u.map(p => p[0])); f[2] = Math.min(...u.map(p => p[1])); f[3] = Math.max(...u.map(p => p[1]));
  for (let i = 0; i < u.length; i++) { const a = u[i], b = u[(i + 1) % u.length], nx = -(b[1] - a[1]) * dreh, ny = (b[0] - a[0]) * dreh; f.set([a[0], a[1], nx, ny, Math.hypot(nx, ny) || 1], 4 + 5 * i); }
  SEITEN.set(u, f);
  return f;
}
/** Ob eine Strecke durch ein konvexes Vieleck läuft (Cyrus und Beck): die Rechtecke der Häuser und Sitzplätze. */
function schneidet(p: Punkt, q: Punkt, u: Punkt[]): boolean {
  const f = seitenVon(u), px = p[0], py = p[1], qx = q[0], qy = q[1];
  if ((px < f[0] && qx < f[0]) || (px > f[1] && qx > f[1]) || (py < f[2] && qy < f[2]) || (py > f[3] && qy > f[3])) return false;
  let t0 = 0, t1 = 1;
  for (let k = 4; k < f.length; k += 5) {
    const ax = f[k], ay = f[k + 1], nx = f[k + 2], ny = f[k + 3], l = f[k + 4];
    const n0 = ((px - ax) * nx + (py - ay) * ny) / l - 1e-3, n1 = ((qx - ax) * nx + (qy - ay) * ny) / l - 1e-3;
    if (n0 < 0 && n1 < 0) return false;
    if (n0 < 0) t0 = Math.max(t0, n0 / (n0 - n1)); else if (n1 < 0) t1 = Math.min(t1, n0 / (n0 - n1));
    if (t0 >= t1) return false;
  }
  return true;
}
function netzUm(hind: Punkt[][], land: WegLand, halb: number, abstand: number): Netz {
  const liste = NETZE.get(hind) ?? [], da = liste.find(x => x.land === land && x.halb === halb && x.abstand === abstand);
  if (da) return da.netz;
  const sperren = hind.map(u => weiter(u, abstand - 0.05));
  const ecken = [...hind.flatMap(u => weiter(u, abstand)), ...landEcken(land, halb)].filter(p => punktFrei(land, p, halb) && !sperren.some(u => schneidet(p, p, u)));
  const netz: Netz = { ecken, sperren, sicht: new Uint8Array(ecken.length * ecken.length), ziele: new Map() };
  NETZE.set(hind, [...liste, { land, halb, abstand, netz }]);
  return netz;
}

/**
 * Der kürzeste Weg von `a` bis `b` auf der Strasse, 2 × `halb` breit, um die Hindernisse (Rechtecke) mit `abstand` von der Mitte;
 * null, wenn es auf dem Land keinen gibt. `zurStrasse` aus: `b` liegt auf dem Land statt auf der Grenze.
 */
export const wegSuchen = (a: Punkt, b: Punkt, hind: Punkt[][], land: WegLand, halb: number, abstand = halb + WAND_FREI, zurStrasse = true): Punkt[] | null => wegeZu(a, [b], hind, land, halb, abstand, zurStrasse)[0];

/** Dasselbe zu mehreren Zielen in einem Lauf; die Ecken werden dafür nur einmal abgesucht. */
export function wegeZu(a: Punkt, ziele: Punkt[], hind: Punkt[][], land: WegLand, halb: number, abstand = halb + WAND_FREI, zurStrasse = true): (Punkt[] | null)[] {
  const n = netzUm(hind, land, halb, abstand), E = n.ecken.length, Z = ziele.length;
  // Liegt der Anfang im Streifen um ein Hindernis (der Vorplatz neben dem eigenen Sitzplatz), kommt der Weg dort nur nicht näher.
  const nah = (p: Punkt) => n.sperren.map((u, i) => (schneidet(p, p, u) ? weiter(hind[i], Math.max(0, davor(p, hind[i]) - 0.02)) : u));
  const amAnfang = nah(a), amEnde = ziele.map(nah);
  const zuZiel = ziele.map((b, i) => { const name = `${zurStrasse}${b[0].toFixed(3)} ${b[1].toFixed(3)}`; if (!n.ziele.has(name)) n.ziele.set(name, new Uint8Array(E)); return { b, sp: amEnde[i], m: n.ziele.get(name)! }; });
  const frei = (p: Punkt, q: Punkt, sp: Punkt[][], ziel: boolean) => !sp.some(u => schneidet(p, q, u)) && streckeFrei(land, p, q, halb, ziel);
  // 0: Anfang, 1 bis Z: Ziele, danach die Ecken.
  const N = 1 + Z + E, ort = (i: number) => (i === 0 ? a : i <= Z ? ziele[i - 1] : n.ecken[i - 1 - Z]);
  const geht = (i: number, j: number): boolean => {
    if (j <= Z) {
      const z = zuZiel[j - 1];
      if (!i) return !amAnfang.some((u, k) => schneidet(a, z.b, u === n.sperren[k] ? z.sp[k] : u)) && streckeFrei(land, a, z.b, halb, zurStrasse);
      const e = i - 1 - Z; if (!z.m[e]) z.m[e] = frei(n.ecken[e], z.b, z.sp, zurStrasse) ? 1 : 2; return z.m[e] === 1;
    }
    const f = j - 1 - Z;
    if (!i) return frei(a, n.ecken[f], amAnfang, false);
    const e = i - 1 - Z, k = e * E + f; if (!n.sicht[k]) n.sicht[k] = n.sicht[f * E + e] = frei(n.ecken[e], n.ecken[f], n.sperren, false) ? 1 : 2; return n.sicht[k] === 1;
  };
  const weit = new Float64Array(N).fill(Infinity), von = new Int32Array(N).fill(-1), fertig = new Uint8Array(N);
  weit[0] = 0;
  let offen = Z;
  while (offen) {
    let i = -1;
    for (let j = 0; j < N; j++) if (!fertig[j] && weit[j] < Infinity && (i < 0 || weit[j] < weit[i])) i = j;
    if (i < 0) break;
    fertig[i] = 1;
    // Durch ein Ziel hindurch geht kein Weg.
    if (i && i <= Z) { offen--; continue; }
    const p = ort(i);
    for (let j = 1; j < N; j++) if (!fertig[j]) { const q = ort(j), d = weit[i] + Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < weit[j] - 1e-9 && geht(i, j)) { weit[j] = d; von[j] = i; } }
  }
  return ziele.map((_, z) => {
    if (weit[z + 1] === Infinity) return null;
    const aus: Punkt[] = [];
    for (let i = z + 1; i >= 0; i = von[i]) aus.unshift(ort(i));
    return aus;
  });
}

/** Weg `a` bis dorthin, wo er `b` kreuzt, dann auf `b` weiter zur Strasse; null, wo sie sich nicht kreuzen. */
export function einmuenden(a: Punkt[], b: Punkt[]): Punkt[] | null {
  const kreuz = (o: Punkt, p: Punkt, q: Punkt) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]);
  for (let i = 1; i < a.length; i++) {
    let best: { t: number; p: Punkt; j: number } | null = null;
    for (let j = 1; j < b.length; j++) {
      const [p, q, r, s] = [a[i - 1], a[i], b[j - 1], b[j]], n = kreuz(p, q, s) - kreuz(p, q, r);
      if (kreuz(p, q, r) * kreuz(p, q, s) >= 0 || kreuz(r, s, p) * kreuz(r, s, q) >= 0 || Math.abs(n) < 1e-9) continue;
      const u = -kreuz(p, q, r) / n, x: Punkt = [r[0] + (s[0] - r[0]) * u, r[1] + (s[1] - r[1]) * u], t = Math.hypot(x[0] - p[0], x[1] - p[1]);
      if (!best || t < best.t) best = { t, p: x, j };
    }
    if (best) return [...a.slice(0, i), best.p, ...b.slice(best.j)];
  }
  return null;
}
