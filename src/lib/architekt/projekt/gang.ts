/**
 * Kommt man in einem Raum mit 0.80 m Breite überall hin, auch zwischen den Möbeln? Eine Regel für Planer, Möbel, Küche und
 * Prüfung (Abnahme 25. Dezember: «jeder Raum ist begehbar» fragte nur, ob irgendeine Ecke des Raums erreichbar ist. An der
 * Dietlikerstrasse 50 liess das Sofa zur Küche 0.2 m, in Bülach stand die Küchenzeile im einzigen Durchgang ins Wohnen).
 *
 * Dieselbe Rechnung wie für die Quartiererhaltungszonen (zeile-gang.ts im Zweig «stadt», Stand 90fbcd4): ein Kreis von 0.80 m
 * in Feldern von 5 cm, von der Tür zu jeder anderen Tür, vor jede Fenstertür zum Aussenraum, an den Anfang, die Mitte und das
 * Ende jeder Küchenzeile, und kein Stück des Raums ab 1 m² ist abgeschnitten. Dort sind die Räume Vielecke, hier Rechtecke:
 * `netzAusTeilen` legt das Netz, `begehen` läuft es. Beim Zusammenführen legt zeile-gang.ts sein Netz über die
 * Vielecke und nimmt `GANG`, `Netz`, `Ziel` und `begehen` von hier.
 */
import { offeneKanten } from './kueche';
import { schneidet, tuerRechteck } from './raster';
import type { Fenster, KuechenZeile, Raum, Rechteck, Tuer } from './typen';

/** Durchgang in jedem Raum und Feld des Netzes, Meter (Annahmen; das Netz rundet auf 5 cm). */
export const GANG = { breit: 0.8, feld: 0.05 } as const;
/** Ein abgeschnittenes Stück unter dieser Fläche ist ein Winkel, kein Teil des Raums, m² (Annahme). */
const STUECK_AB = 1.0;

/** Wohin man kommen muss: eine der Stellen genügt. */
export interface Ziel { name: string; orte: [number, number][] }
export interface Gegangen { /** Stücke, in die der Raum zerfällt, m²; das erste ist das vor der ersten Tür. */ stuecke: number[]; /** Ziele, die von dort nicht zu erreichen sind. */ verstellt: string[] }
/** Felder eines Raums; `boden` 1: frei, 0: Wand, Möbel oder draussen. Aussen herum liegt überall mindestens ein volles Feld. Gilt bis zum nächsten Netz. */
export interface Netz { x0: number; y0: number; nx: number; ny: number; boden: Uint8Array }

/** Quadrat der Entfernung jedes Felds zum nächsten, das `da` ist, in Feldern (Felzenszwalb und Huttenlocher, erst Spalten, dann Zeilen). */
function entfernung(nx: number, ny: number, da: (i: number) => boolean): Float64Array {
  const f = new Float64Array(nx * ny); for (let i = 0; i < f.length; i++) f[i] = da(i) ? 0 : 1e12;
  const m = Math.max(nx, ny), v = new Int32Array(m), z = new Float64Array(m + 1), g = new Float64Array(m);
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
  for (let x = 0; x < nx; x++) lauf(x, nx, ny);
  for (let y = 0; y < ny; y++) lauf(y * nx, 1, nx);
  return f;
}

/** Das Netz über einen Raum aus Rechtecken, ohne was `weg` verstellt. */
export function netzAusTeilen(teile: Rechteck[], weg: Rechteck[]): Netz {
  const F = GANG.feld, x0 = Math.min(...teile.map(t => t.x0)) - F, y0 = Math.min(...teile.map(t => t.y0)) - F;
  const nx = Math.ceil((Math.max(...teile.map(t => t.x1)) - x0) / F) + 1, ny = Math.ceil((Math.max(...teile.map(t => t.y1)) - y0) / F) + 1;
  if (BODEN.length < nx * ny) BODEN = new Uint8Array(2 * nx * ny);
  const boden = BODEN.fill(0, 0, nx * ny), a = (v: number, o: number) => Math.max(0, Math.ceil((v - o) / F - 0.5 - 1e-6)), b = (v: number, o: number, n: number) => Math.min(n - 1, Math.floor((v - o) / F - 0.5 - 1e-6));
  const fuellen = (r: Rechteck, w: 0 | 1) => { const i1 = b(r.x1, x0, nx), j1 = b(r.y1, y0, ny); for (let j = a(r.y0, y0); j <= j1; j++) for (let i = a(r.x0, x0); i <= i1; i++) boden[j * nx + i] = w; };
  for (const t of teile) fuellen(t, 1);
  for (const w of weg) fuellen(w, 0);
  return { x0, y0, nx, ny, boden };
}

/** So viele Felder um seine Mitte belegt der Kreis: kein volles Feld näher als 8 Felder (0.40 m, mit dem halben Feld des Rasters). */
const RADIUS = 8, HALB = Array.from({ length: RADIUS }, (_, v) => Math.ceil(Math.sqrt(RADIUS * RADIUS - v * v)));
/** Arbeitsspeicher der Suche, wiederverwendet: sie fragt zehntausend Mal. */
let WAAGRECHT = new Uint8Array(1 << 16), STAPEL = new Int32Array(1 << 16), OK = new Uint8Array(1 << 16), NR = new Uint16Array(1 << 16), BODEN = new Uint8Array(1 << 16);
/** Wo die Mitte des Kreises stehen kann, als 1. Je Zeile der Weg bis zum nächsten vollen Feld, dann sieben Zeilen darüber und darunter. */
function stehen({ nx, ny, boden }: Netz): Uint8Array {
  const n = nx * ny;
  if (WAAGRECHT.length < n) { WAAGRECHT = new Uint8Array(2 * n); OK = new Uint8Array(2 * n); NR = new Uint16Array(2 * n); STAPEL = new Int32Array(2 * n); }
  const w = WAAGRECHT, ok = OK.fill(0, 0, n);
  for (let j = 0; j < ny; j++) {
    for (let i = 0, k = j * nx, z = 0; i < nx; i++, k++) { z = boden[k] ? (z < RADIUS ? z + 1 : z) : 0; w[k] = z; }
    for (let i = nx - 1, k = j * nx + i, z = 0; i >= 0; i--, k--) { z = boden[k] ? (z < RADIUS ? z + 1 : z) : 0; if (z < w[k]) w[k] = z; }
  }
  for (let j = RADIUS - 1; j <= ny - RADIUS; j++) for (let i = 0, k = j * nx; i < nx; i++, k++) {
    if (w[k] < RADIUS) continue;
    let v = 1;
    while (v < RADIUS && w[k - v * nx] >= HALB[v] && w[k + v * nx] >= HALB[v]) v++;
    if (v === RADIUS) ok[k] = 1;
  }
  return ok;
}

/**
 * Läuft das Netz ab: zerfällt der Raum, und kommt man vor jedes Ziel? Die Fläche eines Stücks ist, was der Kreis darin bestreicht;
 * ohne `genau` steht für grosse Stücke nur die Fläche seiner Mitten da (die Suche fragt nur, ob es 1 m² ist).
 */
export function begehen(n: Netz, ziele: Ziel[], genau = false): Gegangen {
  const F = GANG.feld, { nx } = n, felder = nx * n.ny, ok = stehen(n), nr = NR.fill(0, 0, felder), zahl = [0], q = STAPEL;
  // Am Rand liegt kein Boden: von einem Feld, auf dem der Kreis steht, geht es in jede der vier Richtungen ohne Prüfung.
  for (let s = 0; s < felder; s++) {
    if (!ok[s] || nr[s]) continue;
    const k = zahl.length;
    let e = 0, m = 0;
    nr[s] = k; q[e++] = s;
    while (e) {
      const i = q[--e]; m++;
      if (ok[i - 1] && !nr[i - 1]) { nr[i - 1] = k; q[e++] = i - 1; }
      if (ok[i + 1] && !nr[i + 1]) { nr[i + 1] = k; q[e++] = i + 1; }
      if (ok[i - nx] && !nr[i - nx]) { nr[i - nx] = k; q[e++] = i - nx; }
      if (ok[i + nx] && !nr[i + nx]) { nr[i + nx] = k; q[e++] = i + nx; }
    }
    zahl.push(m);
  }
  const bei = ([x, y]: [number, number]) => { const i = Math.floor((x - n.x0) / F), j = Math.floor((y - n.y0) / F); return i < 0 || j < 0 || i >= n.nx || j >= n.ny ? 0 : nr[j * n.nx + i]; };
  const haupt = ziele.length ? ziele[0].orte.map(bei).find(x => x > 0) ?? 0 : zahl.length > 1 ? zahl.indexOf(Math.max(...zahl)) : 0;
  const verstellt = [...new Set(ziele.filter(z => !haupt || !z.orte.some(p => bei(p) === haupt)).map(z => z.name))];
  // Schon ein verstelltes Ziel genügt der Suche.
  if (!genau && verstellt.length) return { stuecke: [0], verstellt };
  const rand = (GANG.breit / 2 / F + 0.5) ** 2;
  const m2 = zahl.map((m, k) => {
    if (!k || (!genau && (k === haupt || m * F * F >= STUECK_AB))) return m * F * F;
    const e = entfernung(n.nx, n.ny, i => nr[i] === k);
    let z = 0;
    for (let i = 0; i < e.length; i++) if (n.boden[i] && e[i] <= rand) z++;
    return z * F * F;
  });
  return { stuecke: [m2[haupt] ?? 0, ...m2.filter((m, k) => k && k !== haupt && m >= STUECK_AB).sort((p, q) => q - p)], verstellt };
}

/**
 * Wie tief der längste Streifen eines Raums läuft, der schmaler als ein Durchgang ist, Meter: was ein Quadrat von 0.80 m nicht bestreicht, und
 * wie weit es von dem Teil entfernt ist, den es bestreicht. Eine Nische zählt mit ihrer Tiefe, ein Spalt zwischen zwei Zimmern mit seiner Länge.
 */
export function sackstreifen(teile: Rechteck[], ab = 0): number {
  // Ein Streifen liegt nur in schmalen Teilen und ist nie länger als sie zusammen; was `ab` nicht erreicht, zählt als keiner. Die meisten Räume sind damit schon gefragt.
  if (teile.reduce((s, t) => s + (Math.min(t.x1 - t.x0, t.y1 - t.y0) < GANG.breit ? t.x1 - t.x0 + t.y1 - t.y0 : 0), 0) <= ab) return 0;
  // Der Planer fragt dieselben Räume in vielen Lagen wieder: je Form einmal gerechnet.
  const form = teile.map(t => `${t.x0.toFixed(3)} ${t.y0.toFixed(3)} ${t.x1.toFixed(3)} ${t.y1.toFixed(3)}`).join('|'), da = STREIFEN.get(form);
  if (da != null) return da;
  if (STREIFEN.size > 20000) STREIFEN.clear();
  const tief = streifenRechnen(teile);
  STREIFEN.set(form, tief);
  return tief;
}
const STREIFEN = new Map<string, number>();
function streifenRechnen(teile: Rechteck[]): number {
  const n = netzAusTeilen(teile, []), { nx, ny } = n, B = Math.round(GANG.breit / GANG.feld) - 1, voll = Uint8Array.from(n.boden.subarray(0, nx * ny)), sum = new Int32Array((nx + 1) * (ny + 1));
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) sum[(j + 1) * (nx + 1) + i + 1] = voll[j * nx + i] + sum[j * (nx + 1) + i + 1] + sum[(j + 1) * (nx + 1) + i] - sum[j * (nx + 1) + i];
  // Wo das Quadrat Platz hat, ist alles darunter breit genug.
  const weit = new Int32Array(nx * ny).fill(-1), q: number[] = [];
  for (let j = 0; j + B <= ny; j++) for (let i = 0; i + B <= nx; i++) if (sum[(j + B) * (nx + 1) + i + B] - sum[j * (nx + 1) + i + B] - sum[(j + B) * (nx + 1) + i] + sum[j * (nx + 1) + i] === B * B) for (let y = 0; y < B; y++) for (let x = 0; x < B; x++) { const k = (j + y) * nx + i + x; if (weit[k] < 0) { weit[k] = 0; q.push(k); } }
  if (!q.length) return 0;
  let best = 0;
  for (let a = 0; a < q.length; a++) { const k = q[a]; for (const o of [k - 1, k + 1, k - nx, k + nx]) if (voll[o] && weit[o] < 0) { weit[o] = weit[k] + 1; best = Math.max(best, weit[o]); q.push(o); } }
  return best * GANG.feld;
}
const drin = (teile: Rechteck[], [x, y]: [number, number]) => teile.some(t => x > t.x0 && x < t.x1 && y > t.y0 && y < t.y1);
/** Stellen, auf denen man vor einer Öffnung oder Zeile steht: die Mitte des Menschen 0.38 bis 0.60 m davor. */
const TIEFEN = [0.38, 0.43, 0.48, 0.53, 0.6];

/** Vor jeder Tür des Raums, auf seiner Seite. */
export function tuerZiele(teile: Rechteck[], tueren: Tuer[]): Ziel[] {
  return tueren.flatMap(t => {
    const [a, b] = t.wand, l = Math.max(0, t.breite / 2 - 0.3), q = [0, 0.05, -0.05, 0.1, -0.1, l, -l], ort = (tief: number, u: number): [number, number] => (t.achse === 'x' ? [t.bei + u, tief] : [tief, t.bei + u]);
    return ([[b, 1], [a, -1]] as const).filter(([w, s]) => drin(teile, ort(w + s * 0.1, 0))).slice(0, 1).map(([w, s]) => ({ name: 'Tür', orte: TIEFEN.flatMap(d => q.map(u => ort(w + s * d, u))) }));
  });
}
/** Vor jeder Fenstertür zum Aussenraum: irgendwo vor dem Glas, 0.30 m vom Rahmen weg. */
export function glasZiele(fenster: Fenster[]): Ziel[] {
  return fenster.filter(f => f.tuer).map(f => {
    const s = f.seite === 'loggia' ? f.zu ?? 'vorn' : f.seite, w = f.seite === 'loggia' ? 0.12 : 0, l = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]), n = Math.max(1, Math.round((l - 0.6) / 0.2));
    return { name: f.tuer === 'loggia' ? 'Loggia' : f.tuer === 'balkon' ? 'Balkon' : f.tuer === 'terrasse' ? 'Terrasse' : 'Sitzplatz', orte: Array.from({ length: n + 1 }, (_, i) => (l <= 0.6 ? 0.5 : (0.3 + ((l - 0.6) * i) / n) / l)).flatMap(u => TIEFEN.map((d): [number, number] => {
      const x = f.a[0] + (f.b[0] - f.a[0]) * u, y = f.a[1] + (f.b[1] - f.a[1]) * u, t = w + d;
      return s === 'vorn' ? [x, y - t] : s === 'hinten' ? [x, y + t] : s === 'ende' ? [x - t, y] : [x + t, y];
    })) };
  });
}
/** Am Anfang, in der Mitte und am Ende jeder Küchenzeile: der ganze Arbeitsgang, nicht nur eine Stelle davor. */
export function zeilenZiele(zeilen: KuechenZeile[]): Ziel[] {
  return zeilen.flatMap(({ r, front: f }) => {
    const quer = f === 'y0' || f === 'y1', a = quer ? r.x0 : r.y0, b = quer ? r.x1 : r.y1, h = Math.min(0.4, (b - a) / 2);
    return [a + h, (a + b) / 2, b - h].map(u => ({ name: 'Küche', orte: TIEFEN.flatMap(d => [0, 0.05, -0.05, 0.1, -0.1].map((q): [number, number] => (f === 'y1' ? [u + q, r.y1 + d] : f === 'y0' ? [u + q, r.y0 - d] : f === 'x1' ? [r.x1 + d, u + q] : [r.x0 - d, u + q]))) }));
  }).filter(z => !zeilen.some(o => z.orte.every(p => drin([o.r], p))));
}

/** Räume ohne Wand oder Tür dazwischen (Korridor offen zum Wohnen) sind ein Raum: `r` und alles, was offen daran stösst, mit den Öffnungen. */
export function offeneGruppe(r: Raum, alle: Raum[], tueren: Tuer[]): { raeume: Raum[]; teile: Rechteck[] } {
  const raeume = [r], offen = tueren.filter(t => t.ohneBlatt).map(tuerRechteck), art = (x: Raum) => x.art === 'wohnen' || x.art === 'korridor';
  const an = (x: Raum, q: Rechteck) => x.teile.some(t => schneidet(t, q, 0.02));
  if (art(r)) for (let i = 0; i < raeume.length; i++) for (const o of alle) if (!raeume.includes(o) && art(o) && (offeneKanten(raeume[i], [o]).length || offen.some(q => an(raeume[i], q) && an(o, q)))) raeume.push(o);
  return { raeume, teile: [...raeume.flatMap(x => x.teile), ...offen.filter(q => raeume.filter(x => an(x, q)).length > 1).map(q => ({ x0: q.x0 - 0.01, y0: q.y0 - 0.01, x1: q.x1 + 0.01, y1: q.y1 + 0.01 }))] };
}

/**
 * Ob neben dem, was dazukommt, noch jeder hinkommt, für Küche und Möbel eines Raums: einmal vorbereitet, dann je Lage gefragt.
 * Was schon ohne sie nicht geht, wird ihnen nicht angelastet.
 */
export function gangFuer(r: Raum, alle: Raum[], tueren: Tuer[], fest: (x: Raum) => Rechteck[] = () => []): (dazu: Rechteck[], zeilen?: KuechenZeile[]) => boolean {
  const g = offeneGruppe(r, alle, tueren), andere = g.raeume.filter(x => x !== r).flatMap(fest), eigen = r.kuecheZeilen ?? [];
  const ziele = [...tuerZiele(g.teile, tueren.filter(t => !t.ohneBlatt)), ...glasZiele(g.raeume.flatMap(q => q.fenster))];
  const gehe = (zeilen: KuechenZeile[], dazu: Rechteck[], genau = false) => begehen(netzAusTeilen(g.teile, [...zeilen.map(z => z.r), ...andere, ...dazu]), [...ziele, ...zeilenZiele(zeilen)], genau);
  let roh: Gegangen | null = null;
  return (dazu, zeilen = eigen) => {
    const x = gehe(zeilen, dazu);
    if (x.stuecke.length < 2 && !x.verstellt.length) return true;
    const r = (roh ??= gehe([], [], true));
    return x.verstellt.every(v => r.verstellt.includes(v)) && gehe(zeilen, dazu, true).stuecke.length <= Math.max(1, r.stuecke.length);
  };
}

/** Was in einer Wohnung den Weg unterbricht: je Raum die abgeschnittenen Stücke und die verstellten Ziele, `mit`: was im Raum steht. */
export function gangPruefen(raeume: Raum[], tueren: Tuer[], mit: (r: Raum) => Rechteck[]): { raum: string; grund: string }[] {
  const aus: { raum: string; grund: string }[] = [], da = new Set<Raum>();
  for (const r of [...raeume].sort((a, b) => Number(b.art === 'wohnen') - Number(a.art === 'wohnen'))) {
    if (da.has(r) || (r.art !== 'wohnen' && r.art !== 'zimmer' && r.art !== 'korridor')) continue;
    const g = offeneGruppe(r, raeume, tueren);
    for (const x of g.raeume) da.add(x);
    const zeilen = g.raeume.flatMap(x => x.kuecheZeilen ?? []);
    const x = begehen(netzAusTeilen(g.teile, [...zeilen.map(z => z.r), ...g.raeume.flatMap(mit)]), [...tuerZiele(g.teile, tueren.filter(t => !t.ohneBlatt)), ...glasZiele(g.raeume.flatMap(q => q.fenster)), ...zeilenZiele(zeilen)], true);
    if (x.stuecke.length > 1) aus.push({ raum: r.name, grund: `zerfällt in ${x.stuecke.map(m => m.toFixed(1)).join(' und ')} m²` });
    for (const z of x.verstellt) aus.push({ raum: r.name, grund: `${z} nicht mit ${GANG.breit.toFixed(2)} m erreichbar` });
  }
  return aus;
}
