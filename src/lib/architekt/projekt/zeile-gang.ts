/**
 * Kommt man in den gezeichneten Räumen wirklich herum? (Quartiererhaltungszonen der Stadt Zürich)
 *
 * Bis zum 25. Dezember 2026 fragte die Prüfung nur, welche Räume eine Tür verbindet. An Q19 zerfiel ein Wohnen von 28 m² hinter
 * dem Bad in zwei Stücke, an Q07 lag die einzige Tür zu zwei Zimmern in einer Nische von 0.5 m neben dem Dacheinschnitt, und
 * beide standen als «erreichbar» da. Seither läuft die Prüfung jeden Raum nach, wie er nach Loggien, Einschnitten und Treppen
 * gezeichnet ist: ein Kreis von 0.80 m Durchmesser in Feldern von 5 cm (wie projekt/begehbar.ts der übrigen Häuser), von der Tür zu
 * jeder anderen Tür, zu jedem Aussenraum, zur Treppe und in jeden Teil des Raums.
 *
 * Was schmaler ist als 1.00 m, ist kein Wohnraum: es zählt nicht zur Hauptnutzfläche (`spalten`).
 */
import { abstandPunktStrecke, type Punkt } from '@/lib/architekt/geometrie';
import type { ZFenster, ZGeschoss } from './zeile';
import { drinnen, mass, type ZRaum, type ZTuer } from './zeile-plan';
import { stiegeRing, stiegeZiel, type ZStiege } from './zeile-stiege';

/** Durchgang in jedem Raum, schmalste gezählte Wohnfläche, Feld des Rasters, Meter (Annahmen; der Raster rundet auf 5 cm). */
export const GANG = { breit: 0.8, spalt: 1.0, feld: 0.05 } as const;
/** Ein abgeschnittenes Stück unter dieser Fläche ist ein Winkel, kein zweiter Raum; ein Spalt darunter eine Ecke, m² (Annahme). */
const STUECK_AB = 1.0, SPALT_AB = 0.35;

/** Wohin man in einem Raum kommen muss: Stellen vor einer Öffnung (eine genügt), oder der Rand einer Treppe. */
export interface Ziel { name: string; orte: Punkt[]; treppe?: Punkt[] }
export interface Gegangen { /** Fläche der Stücke, in die der Raum zerfällt, m², das grösste zuerst; mehr als eines: nicht verbunden. */ stuecke: number[]; /** Ziele, die vom Hauptstück aus nicht zu erreichen sind. */ verstellt: string[] }

const abst2 = (x: number, y: number, r: Punkt[]) => {
  let m = Infinity;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const ax = r[j][0], ay = r[j][1], ex = r[i][0] - ax, ey = r[i][1] - ay, l2 = ex * ex + ey * ey;
    let t = l2 ? ((x - ax) * ex + (y - ay) * ey) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const dx = x - ax - t * ex, dy = y - ay - t * ey, d = dx * dx + dy * dy;
    if (d < m) m = d;
  }
  return m;
};
interface Netz { x0: number; y0: number; nx: number; ny: number; /** Quadrat des Abstands zur nächsten Wand oder Treppe; −1: draussen. */ d: Float32Array }
function netz(r: Punkt[], weg: Punkt[][]): Netz {
  const F = GANG.feld;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of r) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const nx = Math.max(1, Math.ceil((x1 - x0) / F)), ny = Math.max(1, Math.ceil((y1 - y0) / F)), d = new Float32Array(nx * ny).fill(-1);
  for (let j = 0; j < ny; j++) {
    // Zeile für Zeile: innen liegt, was zwischen zwei Schnitten mit dem Umriss liegt.
    const y = y0 + (j + 0.5) * F, xs: number[] = [];
    for (let i = 0, k = r.length - 1; i < r.length; k = i++) if ((r[i][1] > y) !== (r[k][1] > y)) xs.push(r[k][0] + ((r[i][0] - r[k][0]) * (y - r[k][1])) / (r[i][1] - r[k][1]));
    xs.sort((a, b) => a - b);
    for (let q = 0; q + 1 < xs.length; q += 2) for (let i = Math.max(0, Math.ceil((xs[q] - x0) / F - 0.5)); i < nx; i++) {
      const x = x0 + (i + 0.5) * F; if (x > xs[q + 1]) break;
      if (weg.some(w => drinnen(w, [x, y]))) continue;
      let m = abst2(x, y, r); for (const w of weg) m = Math.min(m, abst2(x, y, w));
      d[j * nx + i] = m;
    }
  }
  return { x0, y0, nx, ny, d };
}
/** Halbe Breite, die an der besten Stelle eines Felds gerade noch gemessen wird. */
const halb = (breit: number) => { const h = breit / 2 - GANG.feld / 2 - 0.001; return h * h; };
/** Zusammenhängende Stücke der Felder, die `gilt`; 0: keines. */
function stuecke(n: Netz, gilt: (i: number) => boolean): { nr: Int32Array; zahl: number[] } {
  const nr = new Int32Array(n.d.length), zahl: number[] = [0], offen: number[] = [];
  for (let s = 0; s < nr.length; s++) {
    if (nr[s] || !gilt(s)) continue;
    const k = zahl.length; zahl.push(0); nr[s] = k; offen.push(s);
    while (offen.length) {
      const i = offen.pop()!, x = i % n.nx; zahl[k]++;
      for (const j of [x > 0 ? i - 1 : -1, x + 1 < n.nx ? i + 1 : -1, i - n.nx, i + n.nx]) if (j >= 0 && j < nr.length && !nr[j] && gilt(j)) { nr[j] = k; offen.push(j); }
    }
  }
  return { nr, zahl };
}
/** Quadrat der Entfernung jedes Felds zum nächsten, das `da` ist, in Feldern (Felzenszwalb und Huttenlocher, erst Spalten, dann Zeilen). */
function entfernung(n: Netz, da: (i: number) => boolean): Float64Array {
  const f = new Float64Array(n.d.length); for (let i = 0; i < f.length; i++) f[i] = da(i) ? 0 : 1e12;
  const m = Math.max(n.nx, n.ny), v = new Int32Array(m), z = new Float64Array(m + 1), g = new Float64Array(m);
  const lauf = (start: number, schritt: number, l: number) => {
    for (let i = 0; i < l; i++) g[i] = f[start + i * schritt];
    let k = 0; v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
    for (let q = 1; q < l; q++) {
      let s = (g[q] + q * q - g[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]);
      while (s <= z[k]) { k--; s = (g[q] + q * q - g[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]); }
      v[++k] = q; z[k] = s; z[k + 1] = Infinity;
    }
    for (let q = 0, j = 0; q < l; q++) { while (z[j + 1] < q) j++; f[start + q * schritt] = (q - v[j]) * (q - v[j]) + g[v[j]]; }
  };
  for (let x = 0; x < n.nx; x++) lauf(x, n.nx, n.ny);
  for (let y = 0; y < n.ny; y++) lauf(y * n.nx, 1, n.nx);
  return f;
}
const konvex = (r: Punkt[]) => { let p = false, m = false; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], c = r[(i + 2) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) * Math.hypot(c[0] - b[0], c[1] - b[1]) || 1, k = ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])) / l; if (k > 0.01) p = true; if (k < -0.01) m = true; } return !(p && m); };

/** Die Suche baut denselben Raum hundertmal: gemerkt wird je Umriss (auf den Zentimeter) und Zielen. */
function gemerkt<T>(m: Map<string, T>, key: string, rechne: () => T): T { let x = m.get(key); if (x === undefined) { if (m.size > 20000) m.clear(); x = rechne(); m.set(key, x); } return x; }
const ringText = (r: Punkt[]) => { let s = ''; for (const p of r) s += `${Math.round(p[0] * 100)},${Math.round(p[1] * 100)} `; return s; };
const GEGANGEN = new Map<string, Gegangen>(), SPALTEN = new Map<string, number>();
/** Einen Raum nachlaufen: zerfällt er, und kommt man vor jedes Ziel? */
export const raumBegehen = (r: Punkt[], treppen: Punkt[][], ziele: Ziel[]): Gegangen => gemerkt(GEGANGEN, `${ringText(r)}|${treppen.map(ringText)}|${ziele.map(z => z.name + (z.orte.length ? ringText([z.orte[0]]) + ringText([z.orte[z.orte.length - 1]]) : ringText(z.treppe ?? [])))}`, () => nachlaufen(r, treppen, ziele));
function nachlaufen(r: Punkt[], treppen: Punkt[][], ziele: Ziel[]): Gegangen {
  const g2 = halb(GANG.breit);
  // Ohne einspringende Ecke und ohne Treppe ist der Raum ein Stück: es genügt, vor jede Tür zu stehen.
  if (!treppen.length && konvex(r)) {
    const da = (p: Punkt) => drinnen(r, p) && abst2(p[0], p[1], r) >= g2;
    return { stuecke: [mass(r)], verstellt: ziele.filter(z => !z.orte.some(da)).map(z => z.name) };
  }
  const n = netz(r, treppen), s = stuecke(n, i => n.d[i] >= g2);
  // Haupt ist das Stück, vor dem die erste Tür liegt; gemessen wird mit dem Rand, den der Kreis bestreicht.
  const bei = (p: Punkt) => { const i = Math.floor((p[0] - n.x0) / GANG.feld), j = Math.floor((p[1] - n.y0) / GANG.feld); return i < 0 || j < 0 || i >= n.nx || j >= n.ny ? 0 : s.nr[j * n.nx + i]; };
  const rand = (GANG.breit / 2 / GANG.feld + 0.5) ** 2, m2 = s.zahl.map((_, k) => { if (!k) return 0; if (s.zahl.length === 2) return mass(r); const e = entfernung(n, i => s.nr[i] === k); let z = 0; for (let i = 0; i < e.length; i++) if (n.d[i] >= 0 && e[i] <= rand) z++; return z * GANG.feld * GANG.feld; });
  const haupt = ziele.map(z => z.orte.map(bei).find(x => x > 0)).find(x => x) ?? m2.indexOf(Math.max(...m2));
  const amRand = (t: Punkt[]) => { const w = (GANG.breit / 2 + 0.05) ** 2; for (let i = 0; i < s.nr.length; i++) if (s.nr[i] === haupt && abst2(n.x0 + ((i % n.nx) + 0.5) * GANG.feld, n.y0 + (Math.floor(i / n.nx) + 0.5) * GANG.feld, t) <= w) return true; return false; };
  return {
    stuecke: [m2[haupt] ?? 0, ...m2.filter((m, k) => k && k !== haupt && m >= STUECK_AB).sort((a, b) => b - a)],
    verstellt: ziele.filter(z => (z.treppe ? !amRand(z.treppe) : !z.orte.some(p => bei(p) === haupt && haupt > 0))).map(z => z.name),
  };
}
/** Fläche eines Raums in Spalten, die schmaler sind als 1.00 m, m²: dort steht kein Bett und kein Tisch. */
export const spaltFlaeche = (r: Punkt[], treppen: Punkt[][] = []): number => gemerkt(SPALTEN, `${ringText(r)}|${treppen.map(ringText)}`, () => spaltMessen(r, treppen));
function spaltMessen(r: Punkt[], treppen: Punkt[][]): number {
  // Ein konvexer Raum hat nur an spitzen Ecken einen Zwickel.
  if (!treppen.length && konvex(r) && r.every((q, i) => { const a = r[(i + r.length - 1) % r.length], b = r[(i + 1) % r.length], w = Math.abs(Math.atan2(a[1] - q[1], a[0] - q[0]) - Math.atan2(b[1] - q[1], b[0] - q[0])), v = w > Math.PI ? 2 * Math.PI - w : w; return v > 0.8; }) && enge(r) >= GANG.spalt) return 0;
  const n = netz(r, treppen), g2 = halb(GANG.spalt), e = entfernung(n, i => n.d[i] >= g2), rand = (GANG.spalt / 2 / GANG.feld + 0.8) ** 2;
  const s = stuecke(n, i => n.d[i] >= 0 && e[i] > rand);
  return s.zahl.map(z => z * GANG.feld * GANG.feld).filter(z => z >= SPALT_AB).reduce((t, z) => t + z, 0);
}
/** Kleinste Breite eines konvexen Raums. */
const enge = (r: Punkt[]) => Math.min(...r.map((a, i) => { const b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return l < 0.05 ? Infinity : Math.max(...r.map(p => Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / l)); }));

/** Stellen, auf denen man vor einer Öffnung steht: `tiefe` hinter ihrer Mitte in Richtung `n`, auch 15 cm daneben. */
const davor = (m: Punkt, d: Punkt, n: Punkt, tiefe: number): Punkt[] => [0.38, 0.43, 0.48, 0.53, 0.6].flatMap(t => [0, 0.05, -0.05, 0.1, -0.1, 0.15, -0.15].map(q => [m[0] + n[0] * (tiefe + t) + d[0] * q, m[1] + n[1] * (tiefe + t) + d[1] * q] as Punkt));
/** Die Türen eines Raums als Ziele: jede, auf deren einer Seite er liegt. */
export function tuerZiele(r: Punkt[], tueren: ZTuer[]): Ziel[] {
  return tueren.flatMap(t => {
    const l = Math.hypot(t.b[0] - t.a[0], t.b[1] - t.a[1]) || 1, d: Punkt = [(t.b[0] - t.a[0]) / l, (t.b[1] - t.a[1]) / l], m: Punkt = [(t.a[0] + t.b[0]) / 2, (t.a[1] + t.b[1]) / 2];
    const s = [1, -1].find(x => drinnen(r, [m[0] - d[1] * x * (t.wand / 2 + 0.1), m[1] + d[0] * x * (t.wand / 2 + 0.1)]));
    return s ? [{ name: 'Tür', orte: davor(m, d, [-d[1] * s, d[0] * s], t.wand / 2) }] : [];
  });
}
/** Bleibt dieser Umriss mit seinen Türen und Treppen ein Raum, in dem man überall hinkommt? Für den Planer, bevor er sich festlegt. */
export function raumGeht(umriss: Punkt[], tueren: ZTuer[], treppen: { s: ZStiege; oben: boolean }[] = []): boolean {
  const x = raumBegehen(umriss, treppen.map(t => stiegeRing(t.s)), [...tuerZiele(umriss, tueren), ...treppen.map(t => stiegeZiel(t.s, t.oben))]);
  return x.stuecke.length < 2 && !x.verstellt.length;
}
const istRaum = (r: ZRaum) => !['entree', 'treppe', 'lift', 'hohl', 'schacht', 'treppenhaus'].includes(r.art);
/** Die Fenstertür, durch die man auf einen Aussenraum tritt, als Ziel im Raum dahinter. */
function aussenZiel(f: ZFenster, wand: number, name: string): Ziel {
  const l = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]) || 1, d: Punkt = [(f.b[0] - f.a[0]) / l, (f.b[1] - f.a[1]) / l];
  return { name, orte: davor([(f.a[0] + f.b[0]) / 2, (f.a[1] + f.b[1]) / 2], d, [-d[1], d[0]], wand) };
}
/** Alles, was in einem Geschoss den Weg unterbricht, als Sätze; leer: man kommt überall hin. */
export function gangPruefen(g: Pick<ZGeschoss, 'kurz' | 'raeume' | 'tueren' | 'fenster' | 'balkone' | 'nischen' | 'galerie'>, wand: number): string[] {
  const treppen = g.raeume.filter(r => r.art === 'treppe'), out: string[] = [];
  const mitte = (r: Punkt[]): Punkt => [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length];
  for (const r of g.raeume) {
    if (!istRaum(r) || g.galerie && r.name === 'Estrich') continue;
    const hier = treppen.filter(t => drinnen(r.umriss, mitte(t.umriss))), tr = hier.map(t => t.umriss), ziele: Ziel[] = tuerZiele(r.umriss, g.tueren);
    // Gemessen wird vor der ersten Stufe, oben hinter der letzten: am Rand der Treppe zu stehen genügt nicht.
    for (const t of hier) ziele.push(t.stiege ? stiegeZiel(t.stiege, !!g.galerie) : { name: 'Treppe', orte: [], treppe: t.umriss });
    if (r.art === 'wohnen') {
      for (const b of g.balkone) if (b.whg === r.whg) {
        const [q0, , , q3] = b.umriss, f = g.fenster.filter(x => x.whg === r.whg && !x.dach).map(x => ({ x, d: Math.hypot((x.a[0] + x.b[0] - q0[0] - q3[0]) / 2, (x.a[1] + x.b[1] - q0[1] - q3[1]) / 2) })).sort((x, y) => x.d - y.d)[0];
        if (f && f.d < 0.3) ziele.push(aussenZiel(f.x, wand, 'Balkon'));
      }
      for (const x of g.nischen ?? []) if (x.whg === r.whg) {
        const m = mitte([x.umriss[2], x.umriss[3]]), f = g.fenster.find(y => y.innen && y.whg === r.whg && abstandPunktStrecke(m, y.a, y.b) < 0.1);
        if (f) ziele.push(aussenZiel(f, 0.2, x.art === 'loggia' ? 'Loggia' : 'Dacheinschnitt'));
      }
    }
    const x = raumBegehen(r.umriss, tr, ziele), s = [...(x.stuecke.length > 1 ? [`zerfällt in ${x.stuecke.map(m => m.toFixed(1)).join(' und ')} m²`] : []), ...[...new Set(x.verstellt)].map(z => `${z} nicht mit ${GANG.breit.toFixed(2)} m erreichbar`)];
    out.push(...s.map(t => `${g.kurz} ${r.name}: ${t}`));
  }
  return out;
}
/** Räume, die man nur durch ein Schlafzimmer oder ein Bad erreicht. */
export function durchgangszimmer(g: Pick<ZGeschoss, 'kurz' | 'raeume' | 'tueren'>, an: (t: ZTuer, r: ZRaum) => boolean): string[] {
  const out: string[] = [], frei = (r: ZRaum) => r.name === 'Galerie' || ['diele', 'wohnen', 'entree', 'treppe', 'treppenhaus', 'zugang'].includes(r.art);
  for (const r of g.raeume) {
    if (r.whg == null || r.art !== 'zimmer' && r.art !== 'bad' && r.art !== 'wohnen' || r.name === 'Galerie') continue;
    const zu = g.tueren.filter(t => an(t, r)).flatMap(t => g.raeume.filter(x => x !== r && an(t, x)));
    if (!zu.length || zu.some(frei)) continue;
    // Ein zweites Bad am Zimmer ist üblich; das einzige nicht.
    if (r.art === 'bad' && g.raeume.some(x => x !== r && x.whg === r.whg && x.art === 'bad')) continue;
    out.push(`${g.kurz} ${r.name} nur durch ein ${zu[0].name}`);
  }
  return out;
}
