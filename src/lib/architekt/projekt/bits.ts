/**
 * Felder eines Rasters als Bits, 32 je Wort: was der Planer hunderttausendmal fragt (hat ein Quadrat Platz, wohin kommt es, wie viel bestreicht es), rechnet
 * damit ein Wort auf einmal statt Feld um Feld. Bit `i % 32` im Wort `i >> 5` ist die Spalte `i`; jede Zeile hat `nw` Wörter. Alle Funktionen schreiben in
 * das Feld, das sie bekommen, und lesen nie über `nx` und `ny` hinaus: die Bits neben dem Raster sind null.
 */
export interface Bitfeld { nx: number; ny: number; nw: number; z: Uint32Array }

/** Viele kleine Felder aus einem Block: jedes für sich anzulegen kostete ein Fünftel der Zeit beim Aufräumen. Ein voller Block wird frei, sobald niemand mehr ein Feld daraus hält. */
const BLOCK = 1 << 15;
let block = new Uint32Array(0), voll = 0;
function platz(n: number): Uint32Array {
  if (n > BLOCK >> 2) return new Uint32Array(n);
  if (voll + n > block.length) { block = new Uint32Array(BLOCK); voll = 0; }
  return block.subarray(voll, (voll += n));
}
export const bitfeld = (nx: number, ny: number): Bitfeld => { const nw = (nx + 31) >> 5; return { nx, ny, nw, z: platz(nw * ny) }; };
export const kopie = (f: Bitfeld): Bitfeld => { const z = platz(f.z.length); z.set(f.z); return { nx: f.nx, ny: f.ny, nw: f.nw, z }; };

/** Die Bits `a` bis `c` einer Zeile, die im Wort `w` liegen. */
const maske = (w: number, a: number, c: number): number => { const von = Math.max(0, a - (w << 5)), bis = Math.min(31, c - (w << 5)); return von > bis ? 0 : ((0xffffffff >>> (31 - bis + von)) << von) >>> 0; };
/** Setzt oder löscht die Spalten `a` bis `c` in den Zeilen `b` bis `d`. */
export function fuellen({ nw, z }: Bitfeld, a: number, b: number, c: number, d: number, wert: 0 | 1): void {
  if (c < a || d < b) return;
  for (let w = a >> 5; w <= c >> 5; w++) { const m = maske(w, a, c); for (let j = b, k = b * nw + w; j <= d; j++, k += nw) if (wert) z[k] |= m; else z[k] &= ~m; }
}
export const gesetzt = ({ nx, ny, nw, z }: Bitfeld, i: number, j: number): boolean => i >= 0 && j >= 0 && i < nx && j < ny && ((z[j * nw + (i >> 5)] >>> (i & 31)) & 1) === 1;
/** Ob in den Spalten `a` bis `c` der Zeilen `b` bis `d` etwas gesetzt ist. */
export function etwas({ nw, z }: Bitfeld, a: number, b: number, c: number, d: number): boolean {
  if (c < a || d < b) return false;
  for (let w = a >> 5; w <= c >> 5; w++) { const m = maske(w, a, c); for (let j = b, k = b * nw + w; j <= d; j++, k += nw) if (z[k] & m) return true; }
  return false;
}
const einsen = (v: number): number => { v -= (v >>> 1) & 0x55555555; v = (v & 0x33333333) + ((v >>> 2) & 0x33333333); return Math.imul((v + (v >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24; };
/** Wie viele Felder gesetzt sind, im ganzen Feld oder in den Spalten `a` bis `c` der Zeilen `b` bis `d`. */
export function zahl({ nx, ny, nw, z }: Bitfeld, a = 0, b = 0, c = nx - 1, d = ny - 1): number {
  let s = 0;
  if (c >= a && d >= b) for (let w = a >> 5; w <= c >> 5; w++) { const m = maske(w, a, c); for (let j = b, k = b * nw + w; j <= d; j++, k += nw) s += einsen(z[k] & m); }
  return s;
}

/**
 * Jede Zeile mit sich selbst verknüpft, um `s` Spalten verschoben (1 bis 31): `und` lässt Bit i nur, wo auch Bit i + s steht; sonst bekommt Bit i dazu, was bei
 * i + s (`nachLinks`) oder bei i − s steht.
 */
function zeilen({ ny, nw, z }: Bitfeld, s: number, was: 'und' | 'nachLinks' | 'nachRechts'): void {
  const t = 32 - s, l = nw - 1;
  for (let j = 0, k = 0; j < ny; j++) {
    if (was === 'nachRechts') { for (let q = k + l; q > k; q--) z[q] |= (z[q] << s) | (z[q - 1] >>> t); z[k] |= z[k] << s; k += nw; }
    else if (was === 'und') { for (let q = 0; q < l; q++, k++) z[k] &= (z[k] >>> s) | (z[k + 1] << t); z[k] &= z[k] >>> s; k++; }
    else { for (let q = 0; q < l; q++, k++) z[k] |= (z[k] >>> s) | (z[k + 1] << t); z[k] |= z[k] >>> s; k++; }
  }
}
/** Wo ein Rechteck von `w` × `d` Feldern mit der linken unteren Ecke ganz auf gesetzten Feldern steht: das Feld selbst wird dazu. In Schritten, die sich verdoppeln. */
export function schrumpfen(f: Bitfeld, w: number, d: number): Bitfeld {
  const { nw, z } = f;
  for (let l = 1; l < w;) { const s = Math.min(l, w - l, 31); zeilen(f, s, 'und'); l += s; }
  for (let l = 1; l < d;) { const um = Math.min(l, d - l), s = um * nw, bis = Math.max(0, z.length - s); for (let k = 0; k < bis; k++) z[k] &= z[k + s]; z.fill(0, bis); l += um; }
  return f;
}
/** Die Umkehrung: jedes gesetzte Feld belegt `w` × `d` Felder nach rechts und nach oben, dazu `davor` Felder links von sich. Was neben `nx` hinausragt, zählt nicht. */
export function wachsen(f: Bitfeld, w: number, d: number, davor = 0): Bitfeld {
  const { nx, ny, nw, z } = f, rand = maske(nw - 1, 0, nx - 1);
  for (let l = 1; l <= davor;) { const s = Math.min(l, davor + 1 - l, 31); zeilen(f, s, 'nachLinks'); l += s; }
  for (let l = 1; l < w;) { const s = Math.min(l, w - l, 31); zeilen(f, s, 'nachRechts'); l += s; }
  for (let j = 0, k = nw - 1; j < ny; j++, k += nw) z[k] &= rand;
  for (let l = 1; l < d;) { const um = Math.min(l, d - l), s = um * nw; for (let k = z.length - 1; k >= s; k--) z[k] |= z[k - s]; l += um; }
  return f;
}

/** Füllt eine Zeile von `da` innerhalb von `ok` nach beiden Seiten, in Schritten von `st` Feldern (1 oder 2). */
function zeileFuellen(da: Uint32Array, ok: Uint32Array, k: number, nw: number, st: 1 | 2): void {
  for (let w = 0, ueber = 0; w < nw; w++) {
    let p = ok[k + w], g = (da[k + w] | (ueber & p)) >>> 0;
    if (g) for (let s: number = st; s < 32; s <<= 1) { g |= p & (g << s); p &= p << s; }
    da[k + w] = g; ueber = st === 1 ? da[k + w] >>> 31 : da[k + w] >>> 30;
  }
  for (let w = nw - 1, ueber = 0; w >= 0; w--) {
    let p = ok[k + w], g = (da[k + w] | (ueber & p)) >>> 0;
    if (g) for (let s: number = st; s < 32; s <<= 1) { g |= p & (g >>> s); p &= p >>> s; }
    da[k + w] = g; ueber = st === 1 ? (da[k + w] & 1) << 31 : (da[k + w] & 3) << 30;
  }
}
/**
 * Alles in `ok`, was von den gesetzten Feldern von `da` aus in die vier Richtungen zu erreichen ist, in Schritten von `st` Feldern: `da` wird dazu. Zeile um
 * Zeile hinauf und hinunter, bis sich nichts mehr ändert; die Zeilen ausserhalb des erreichten Streifens kosten nichts.
 */
export function fluten(da: Bitfeld, ok: Bitfeld, st: 1 | 2): Bitfeld {
  const { ny, nw } = ok, d = da.z, o = ok.z;
  const leer = (j: number) => { for (let w = 0, k = j * nw; w < nw; w++) if (d[k + w]) return false; return true; };
  let lo = 0, hi = ny - 1;
  while (lo < ny && leer(lo)) lo++;
  while (hi >= lo && leer(hi)) hi--;
  if (lo > hi) return da;
  /** Nimmt aus der Zeile `v`, was in Zeile `j` weitergeht; ob etwas dazukam. */
  const von = (j: number, v: number): boolean => { let neu = false; for (let w = 0, k = j * nw, q = v * nw; w < nw; w++) { const x = (d[q + w] & o[k + w] & ~d[k + w]) >>> 0; if (x) { d[k + w] |= x; neu = true; } } if (neu) zeileFuellen(d, o, j * nw, nw, st); return neu; };
  for (let j = lo; j <= hi; j++) zeileFuellen(d, o, j * nw, nw, st);
  for (let neu = true; neu;) {
    neu = false;
    for (let j = lo + st; j < ny && j <= hi + st; j++) if (von(j, j - st)) { neu = true; if (j > hi) hi = j; }
    for (let j = hi - st; j >= 0 && j >= lo - st; j--) if (von(j, j + st)) { neu = true; if (j < lo) lo = j; }
  }
  return da;
}

/** Wie viele Schritte in die vier Richtungen es von den gesetzten Feldern von `da` bis ins letzte Feld von `ok` braucht, das von dort zu erreichen ist. */
export function schritte(da: Bitfeld, ok: Bitfeld): number {
  const { nw } = ok, o = ok.z, n = o.length;
  let d = kopie(da).z, neu = platz(n);
  for (let zahl = 0; ; zahl++) {
    let mehr = 0;
    for (let k = 0; k < n; k++) {
      const x = d[k], w = k % nw;
      const v = (x | (x << 1) | (x >>> 1) | (w ? d[k - 1] >>> 31 : 0) | (w < nw - 1 ? d[k + 1] << 31 : 0) | (k >= nw ? d[k - nw] : 0) | (k + nw < n ? d[k + nw] : 0)) & o[k];
      neu[k] = v | x; mehr |= v & ~x;
    }
    if (!mehr) return zahl;
    [d, neu] = [neu, d];
  }
}
