/** Das Raster in Bits (bits.ts) gegen dieselben Fragen Feld um Feld, an erfundenen Räumen: schneller darf es sein, anders nicht. */
import { describe, expect, it } from 'vitest';
import { bitfeld, etwas, fluten, fuellen, gesetzt, kopie, schritte, schrumpfen, wachsen, zahl, type Bitfeld } from '../bits';
import { begehen, GANG, netzAusTeilen, sackstreifen, type Ziel } from '../gang';
import { rasterUm } from '../raster';
import type { Rechteck } from '../typen';

let s = 7;
const zufall = (a: number, b: number) => { s = (s * 1103515245 + 12345) % 2147483648; return a + ((b - a) * s) / 2147483648; }, ganz = (a: number, b: number) => Math.floor(zufall(a, b + 1));
const rechteck = (W: number, H: number, k = 1): Rechteck => { const x0 = zufall(0, W - 0.3), y0 = zufall(0, H - 0.3); return { x0, y0, x1: Math.min(W, x0 + zufall(0.2, W * k)), y1: Math.min(H, y0 + zufall(0.2, H * k)) }; };
const felder = (f: Bitfeld) => Array.from({ length: f.ny }, (_, j) => Array.from({ length: f.nx }, (_, i) => gesetzt(f, i, j)));
const feld = (nx: number, ny: number) => { const f = bitfeld(nx, ny); for (let k = ganz(2, 6); k; k--) { const a = ganz(0, nx - 1), b = ganz(0, ny - 1); fuellen(f, a, b, ganz(a, nx - 1), ganz(b, ny - 1), k % 4 ? 1 : 0); } return f; };
/** Erreichbar in Schritten von `st`, mit der Zahl der Schritte; eine Warteschlange, wie man sie von Hand schreibt. */
function laufen(start: boolean[][], ok: boolean[][], st: number): number[][] {
  const weit: number[][] = start.map(z => z.map(x => (x ? 0 : -1))), q = start.flatMap((z, j) => z.flatMap((x, i) => (x ? [[i, j]] : [])));
  for (const [i, j] of q) for (const [di, dj] of [[st, 0], [-st, 0], [0, st], [0, -st]]) if (ok[j + dj]?.[i + di] && weit[j + dj][i + di] < 0) { weit[j + dj][i + di] = weit[j][i] + 1; q.push([i + di, j + dj]); }
  return weit;
}

describe('Felder als Bits', () => {
  it('füllen, zählen, schrumpfen, wachsen: wie Feld um Feld, auch über die Wortgrenze', () => {
    for (let n = 0; n < 60; n++) {
      const nx = ganz(3, 100), ny = ganz(2, 40), f = feld(nx, ny), da = felder(f), w = ganz(1, 40), d = ganz(1, 12), davor = ganz(0, 9);
      expect(zahl(f)).toBe(da.flat().filter(Boolean).length);
      const [a, b] = [ganz(0, nx - 1), ganz(0, ny - 1)], [c, e] = [ganz(a, nx - 1), ganz(b, ny - 1)];
      expect(etwas(f, a, b, c, e)).toBe(da.slice(b, e + 1).some(z => z.slice(a, c + 1).some(Boolean)));
      expect(felder(schrumpfen(kopie(f), w, d))).toEqual(da.map((z, j) => z.map((_, i) => j + d <= ny && i + w <= nx && da.slice(j, j + d).every(y => y.slice(i, i + w).every(Boolean)))));
      expect(felder(wachsen(kopie(f), w, d, davor))).toEqual(da.map((z, j) => z.map((_, i) => da.slice(Math.max(0, j - d + 1), j + 1).some(y => y.slice(Math.max(0, i - w + 1), i + davor + 1).some(Boolean)))));
      // Die Vorlage bleibt, wie sie war: eine Kopie teilt nichts mit ihr.
      expect(felder(f)).toEqual(da);
    }
  });
  it('fluten und Schritte zählen: wie mit einer Warteschlange', () => {
    for (let n = 0; n < 60; n++) {
      const nx = ganz(5, 90), ny = ganz(4, 40), ok = feld(nx, ny), st = n % 2 ? 1 : 2, o = felder(ok), start = bitfeld(nx, ny);
      if (st === 2) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (i % 2 || j % 2) { o[j][i] = false; fuellen(ok, i, j, i, j, 0); }
      const ab = o.flatMap((z, j) => z.flatMap((x, i) => (x ? [[i, j]] : [])));
      if (!ab.length) continue;
      const [i, j] = ab[ganz(0, ab.length - 1)];
      fuellen(start, i, j, i, j, 1);
      const weit = laufen(felder(start), o, st);
      if (st === 1) expect(schritte(start, ok)).toBe(Math.max(...weit.flat()));
      expect(felder(fluten(start, ok, st as 1 | 2))).toEqual(weit.map(z => z.map(x => x >= 0)));
    }
  });
});

describe('Die Fragen des Planers', () => {
  it('ein Raum zerfällt, und ein Ziel ist verstellt, genau wo ein Kreis von 0.80 m es sagt', () => {
    for (let n = 0; n < 25; n++) {
      const W = zufall(2, 9), H = zufall(2, 7), teile = [rechteck(W, H), rechteck(W, H), rechteck(W, H)], weg = Array.from({ length: ganz(0, 4) }, () => rechteck(W, H, 0.3));
      const netz = netzAusTeilen(teile, weg), frei = felder(netz.boden), F = GANG.feld;
      // Der Kreis steht, wo kein volles Feld näher als acht Felder liegt; je Zeile auf ganze Felder gerundet wie im Planer.
      const steht = frei.map((z, j) => z.map((_, i) => { for (let v = -7; v <= 7; v++) { const h = Math.ceil(Math.sqrt(64 - v * v)); for (let u = -h + 1; u < h; u++) if (!frei[j + v]?.[i + u]) return false; } return true; }));
      const ziele: Ziel[] = Array.from({ length: ganz(1, 4) }, (_, k) => ({ name: `z${k}`, orte: Array.from({ length: 5 }, () => [zufall(0, W), zufall(0, H)] as [number, number]) }));
      const bei = ([x, y]: [number, number]): [number, number] => [Math.floor((x - netz.x0) / F), Math.floor((y - netz.y0) / F)], start = ziele[0].orte.map(bei).find(([i, j]) => steht[j]?.[i]);
      const da = laufen(steht.map((z, j) => z.map((_, i) => !!start && start[0] === i && start[1] === j)), steht, 1);
      const soll = ziele.filter(z => !start || !z.orte.map(bei).some(([i, j]) => (da[j]?.[i] ?? -1) >= 0)).map(z => z.name);
      expect(begehen(netz, ziele, true).verstellt).toEqual(soll);
    }
  });
  it('ein Spalt von 0.50 m zählt mit seiner Länge, ein breiter Raum gar nicht; ein Rest neben einem Einschnitt ist tot', () => {
    expect(sackstreifen([{ x0: 0, y0: 0, x1: 4, y1: 4 }])).toBe(0);
    expect(sackstreifen([{ x0: 0, y0: 0, x1: 4, y1: 4 }, { x0: 4, y0: 0, x1: 6, y1: 0.5 }])).toBeCloseTo(2, 1);
    expect(rasterUm([{ x0: 0, y0: 0, x1: 4, y1: 4 }], 0.1).unbestrichen(1)).toBe(0);
    expect(rasterUm([{ x0: 0, y0: 0, x1: 4, y1: 4 }, { x0: 4, y0: 0, x1: 6, y1: 0.5 }], 0.1).unbestrichen(1)).toBe(100);
  });
});
