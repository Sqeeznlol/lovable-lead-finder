/**
 * Ein Raster über einen Grundriss: welche Felder begehbar sind und wohin ein Quadrat mit einer verlangten Breite kommt.
 * Die Prüfung (begehbar.ts) läuft damit 5 cm fein durch das ganze Haus, der Planer (kueche.ts, moebel.ts) gröber durch
 * einzelne Räume.
 */
import type { Rechteck, Tuer } from './typen';

export const FELD = 0.05;

/** Arbeitsspeicher der Suche, wiederverwendet: sie fragt hunderttausend Mal, und jedes Mal neu anlegen kostete ein Achtel der Zeit. */
let SUMME = new Uint32Array(1 << 16), SCHLANGE = new Int32Array(1 << 16), OK = new Uint8Array(1 << 16), HOCH = new Uint16Array(1 << 10);
/** Summentafel über `nx` × `ny` Felder; Zeile und Spalte null sind leer. Gilt bis zur nächsten Anfrage. */
function summenTafel(nx: number, ny: number): Uint32Array {
  const n = (nx + 1) * (ny + 1);
  if (SUMME.length < n) SUMME = new Uint32Array(2 * n);
  SUMME.fill(0, 0, nx + 1);
  for (let j = 1; j <= ny; j++) SUMME[j * (nx + 1)] = 0;
  return SUMME;
}

/** Felder eines Geschosses: `frei` 1 begehbar, 0 nicht. */
export class Raster {
  readonly nx: number; readonly ny: number; readonly frei: Uint8Array;
  constructor(readonly x0: number, readonly y0: number, x1: number, y1: number, readonly f: number = FELD) {
    this.nx = Math.ceil((x1 - x0) / this.f); this.ny = Math.ceil((y1 - y0) / this.f);
    this.frei = new Uint8Array(this.nx * this.ny);
  }
  /** Die Felder, deren Mitte im Rechteck liegt. */
  felder(r: Rechteck): [number, number, number, number] {
    const a = (v: number, o: number) => Math.ceil((v - o) / this.f - 0.5 - 1e-6), b = (v: number, o: number) => Math.floor((v - o) / this.f - 0.5 - 1e-6);
    return [Math.max(0, a(r.x0, this.x0)), Math.max(0, a(r.y0, this.y0)), Math.min(this.nx - 1, b(r.x1, this.x0)), Math.min(this.ny - 1, b(r.y1, this.y0))];
  }
  fuellen(r: Rechteck, wert: 0 | 1) { const [a, b, c, d] = this.felder(r); if (c >= a) for (let j = b; j <= d; j++) this.frei.fill(wert, j * this.nx + a, j * this.nx + c + 1); }
  /**
   * Wo ein Quadrat der Breite `b` Platz hat: das Feld ist seine linke untere Ecke. Ein Feld Toleranz für den Raster. In einem
   * Durchgang von oben rechts: wie viele freie Felder rechts folgen, und wie viele Zeilen darüber breit genug sind. `st`: nur
   * jede wievielte Spalte gefragt ist. Das Ergebnis gilt bis zur nächsten Anfrage (OK), ausser mit `eigen`.
   */
  platz(b: number, st = 1, eigen = true): { n: number; ok: Uint8Array } {
    const n = Math.max(1, Math.round(b / this.f) - 1), { nx, ny, frei } = this;
    if (!eigen && OK.length < nx * ny) OK = new Uint8Array(2 * nx * ny);
    if (HOCH.length < nx) HOCH = new Uint16Array(2 * nx);
    const ok = eigen ? new Uint8Array(nx * ny) : OK, hoch = HOCH;
    hoch.fill(0, 0, nx);
    for (let j = ny - 1; j >= 0; j--) for (let i = nx - 1, z = 0, k = j * nx + i; i >= 0; i--, k--) {
      z = frei[k] ? z + 1 : 0;
      if (st > 1 && i % st) continue;
      const h = z >= n ? hoch[i] + 1 : 0;
      hoch[i] = h; ok[k] = h >= n ? 1 : 0;
    }
    return { n, ok };
  }
  /** Ob irgendwo ein Rechteck von l × b (in einer der beiden Lagen) ganz auf begehbaren Feldern liegt. */
  hatPlatz(l: number, b: number): boolean {
    const { nx, ny, frei } = this, s = summenTafel(nx, ny), a = Math.round(l / this.f), c = Math.round(b / this.f);
    for (let j = 0; j < ny; j++) for (let i = 0, z = 0; i < nx; i++) { z += frei[j * nx + i]; s[(j + 1) * (nx + 1) + i + 1] = s[j * (nx + 1) + i + 1] + z; }
    for (const [w, d] of [[a, c], [c, a]]) for (let j = 0; j + d <= ny; j++) for (let i = 0; i + w <= nx; i++) if (s[(j + d) * (nx + 1) + i + w] - s[j * (nx + 1) + i + w] - s[(j + d) * (nx + 1) + i] + s[j * (nx + 1) + i] === w * d) return true;
    return false;
  }
  /** Von `start` aus gehen: welche Lagen des Quadrats erreichbar sind. */
  gehen(start: Rechteck[], b: number): { n: number; da: Uint8Array } {
    const { n, ok } = this.platz(b, 2, false), { nx, ny } = this, da = new Uint8Array(nx * ny);
    if (SCHLANGE.length < nx * ny) SCHLANGE = new Int32Array(2 * nx * ny);
    const q = SCHLANGE;
    // In Schritten von zwei Feldern: das Quadrat ist um ein Feld schmaler als die Öffnung, eine der beiden Lagen passt
    // immer. Viermal weniger Arbeit.
    const st = 2, zeile = st * nx, letzte = nx * ny;
    let e = 0;
    for (const [a0, b0, c0, d0] of start.map(r => this.felder(r))) for (let j = Math.ceil(b0 / st) * st; j + n - 1 <= d0; j += st) for (let i = Math.ceil(a0 / st) * st; i + n - 1 <= c0; i += st) { const k = j * nx + i; if (ok[k] && !da[k]) { da[k] = 1; q[e++] = k; } }
    for (let h = 0; h < e; h++) {
      const k = q[h];
      // Der Rand der Zeile zuletzt: die Teilung kostet mehr als alles andere hier, und fast immer war das Feld schon da.
      let m = k - st;
      if (ok[m] && !da[m] && k % nx >= st) { da[m] = 1; q[e++] = m; }
      m = k + st;
      if (ok[m] && !da[m] && (k % nx) + st < nx) { da[m] = 1; q[e++] = m; }
      m = k - zeile;
      if (m >= 0 && ok[m] && !da[m]) { da[m] = 1; q[e++] = m; }
      m = k + zeile;
      if (m < letzte && ok[m] && !da[m]) { da[m] = 1; q[e++] = m; }
    }
    return { n, da };
  }
  /** Ob das Quadrat irgendwo ganz in einem der Rechtecke steht. */
  erreicht(w: { n: number; da: Uint8Array }, teile: Rechteck[]): boolean {
    return teile.some(t => { const [a, b, c, d] = this.felder(t); for (let j = b; j + w.n - 1 <= d; j++) for (let i = a; i + w.n - 1 <= c; i++) if (w.da[j * this.nx + i]) return true; return false; });
  }
  /** Anteil der begehbaren Felder eines Rechtecks. */
  anteil(r: Rechteck): number { const [a, b, c, d] = this.felder(r); let s = 0; for (let j = b; j <= d; j++) for (let i = a; i <= c; i++) s += this.frei[j * this.nx + i]; return s / Math.max(1, (c - a + 1) * (d - b + 1)); }
}

/** Ein Raum aus Rechtecken im Raster, `rand` Meter frei darum herum. */
export function rasterUm(teile: Rechteck[], f: number, rand = 0): Raster {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const t of teile) { if (t.x0 < x0) x0 = t.x0; if (t.y0 < y0) y0 = t.y0; if (t.x1 > x1) x1 = t.x1; if (t.y1 > y1) y1 = t.y1; }
  const R = new Raster(x0 - rand, y0 - rand, x1 + rand, y1 + rand, f);
  for (const t of teile) R.fuellen(t, 1);
  return R;
}

export const tuerRechteck = (t: Tuer): Rechteck => (t.achse === 'x' ? { x0: t.bei - t.breite / 2, x1: t.bei + t.breite / 2, y0: t.wand[0], y1: t.wand[1] } : { x0: t.wand[0], x1: t.wand[1], y0: t.bei - t.breite / 2, y1: t.bei + t.breite / 2 });
/**
 * Die Öffnung einer Tür, 1 cm in beide Räume hinein: ihre Masse sind auf Zentimeter gerundet, und zwischen Türrahmen und Raum
 * blieb ein Spalt von Millimetern, in dem eine Spalte des Rasters liegen kann (Zufallsprüfung 25. Dezember, Attika: ein Zimmer
 * mit freier Tür «nicht erreichbar»).
 */
export const tuerOeffnung = (t: Tuer): Rechteck => { const r = tuerRechteck(t); return t.achse === 'x' ? { ...r, y0: r.y0 - 0.01, y1: r.y1 + 0.01 } : { ...r, x0: r.x0 - 0.01, x1: r.x1 + 0.01 }; };
export const schneidet = (a: Rechteck, b: Rechteck, um = 0) => a.x0 < b.x1 + um - 1e-6 && b.x0 < a.x1 + um - 1e-6 && a.y0 < b.y1 + um - 1e-6 && b.y0 < a.y1 + um - 1e-6;
