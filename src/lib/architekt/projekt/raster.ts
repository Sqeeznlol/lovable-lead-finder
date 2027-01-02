/**
 * Ein Raster über einen Grundriss: welche Felder begehbar sind und wohin ein Quadrat mit einer verlangten Breite kommt.
 * Die Prüfung (begehbar.ts) läuft damit 5 cm fein durch das ganze Haus, der Planer (kueche.ts, moebel.ts) gröber durch
 * einzelne Räume.
 */
import { bitfeld, etwas, fluten, fuellen, kopie, schrumpfen, wachsen, zahl, type Bitfeld } from './bits';
import type { Rechteck, Tuer } from './typen';

export const FELD = 0.05;

/** Felder eines Geschosses, gesetzt: begehbar (bits.ts). */
export class Raster {
  readonly nx: number; readonly ny: number; readonly frei: Bitfeld;
  constructor(readonly x0: number, readonly y0: number, x1: number, y1: number, readonly f: number = FELD) {
    this.nx = Math.ceil((x1 - x0) / this.f); this.ny = Math.ceil((y1 - y0) / this.f);
    this.frei = bitfeld(this.nx, this.ny);
  }
  /** Die Felder, deren Mitte im Rechteck liegt. */
  felder(r: Rechteck): [number, number, number, number] {
    const a = (v: number, o: number) => Math.ceil((v - o) / this.f - 0.5 - 1e-6), b = (v: number, o: number) => Math.floor((v - o) / this.f - 0.5 - 1e-6);
    return [Math.max(0, a(r.x0, this.x0)), Math.max(0, a(r.y0, this.y0)), Math.min(this.nx - 1, b(r.x1, this.x0)), Math.min(this.ny - 1, b(r.y1, this.y0))];
  }
  fuellen(r: Rechteck, wert: 0 | 1) { const [a, b, c, d] = this.felder(r); fuellen(this.frei, a, b, c, d, wert); }
  /** Wie viele Felder ein Quadrat der Breite `b` braucht: eines Toleranz für den Raster. */
  private breit(b: number): number { return Math.max(1, Math.round(b / this.f) - 1); }
  /** Wo ein Quadrat der Breite `b` Platz hat: das Feld ist seine linke untere Ecke. */
  platz(b: number): { n: number; ok: Bitfeld } { const n = this.breit(b); return { n, ok: schrumpfen(kopie(this.frei), n, n) }; }
  /** Ob irgendwo ein Rechteck von l × b (in einer der beiden Lagen) ganz auf begehbaren Feldern liegt. */
  hatPlatz(l: number, b: number): boolean {
    const a = Math.round(l / this.f), c = Math.round(b / this.f);
    return [[a, c], [c, a]].some(([w, d]) => schrumpfen(kopie(this.frei), w, d).z.some(x => x !== 0));
  }
  /** Begehbare Felder, auf denen ein Quadrat der Breite `b` nirgends steht. */
  unbestrichen(b: number): number {
    const { n, ok } = this.platz(b), da = wachsen(ok, n, n), z = this.frei.z;
    for (let k = 0; k < z.length; k++) da.z[k] = z[k] & ~da.z[k];
    return zahl(da);
  }
  /** Von `start` aus gehen: welche Lagen des Quadrats erreichbar sind (das Feld ist seine linke untere Ecke). */
  gehen(start: Rechteck[], b: number): { n: number; da: Bitfeld } {
    const { n, ok } = this.platz(b), { nx, ny } = this, da = bitfeld(nx, ny), st = 2, { nw, z } = ok;
    // In Schritten von zwei Feldern: das Quadrat ist um ein Feld schmaler als die Öffnung, eine der beiden Lagen passt immer.
    for (let j = 0, k = 0; j < ny; j++) for (let w = 0; w < nw; w++, k++) z[k] = j % st ? 0 : z[k] & 0x55555555;
    for (const r of start) { const [a, c, d, e] = this.felder(r); fuellen(da, a, c, d - n + 1, e - n + 1, 1); }
    for (let k = 0; k < z.length; k++) da.z[k] &= z[k];
    return { n, da: fluten(da, ok, st) };
  }
  /** Ob das Quadrat irgendwo ganz in einem der Rechtecke steht. */
  erreicht(w: { n: number; da: Bitfeld }, teile: Rechteck[]): boolean {
    return teile.some(t => { const [a, b, c, d] = this.felder(t); return etwas(w.da, a, b, c - w.n + 1, d - w.n + 1); });
  }
  /** Anteil der begehbaren Felder eines Rechtecks. */
  anteil(r: Rechteck): number { const [a, b, c, d] = this.felder(r); return zahl(this.frei, a, b, c, d) / Math.max(1, (c - a + 1) * (d - b + 1)); }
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
