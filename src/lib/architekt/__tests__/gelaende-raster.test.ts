/**
 * Das Gelände aus swissALTI3D (24. Dezember 2026, gelaende-raster.ts). Das Raster von Stäfa ist am 24. Dezember beim
 * Höhendienst des Bundes abgefragt (umgebung/staefa-gelaende.json, um die Mitte der Parzelle Bergstrasse 12).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  HOECHSTENS_PUNKTE, RASTER_SCHRITT, hangIm, hoeheIm, rasterAufbau, rasterAus, rasterHolen, rasterPunkte, stufenRinge, type GelaendeRaster,
} from '@/lib/architekt/gelaende-raster';
import type { Punkt } from '@/lib/architekt/geometrie';
import type { UmgebungRoh } from '@/lib/architekt/umgebung';
import type { Lage } from '@/lib/architekt/typen';

const D = join(__dirname, 'umgebung');
const fix = JSON.parse(readFileSync(join(D, 'staefa-gelaende.json'), 'utf8')) as GelaendeRaster & { rohAnfang: { alts: { COMB: number }; easting: number; northing: number }[] };
const raster: GelaendeRaster = { x0: fix.x0, y0: fix.y0, schritt: fix.schritt, nx: fix.nx, ny: fix.ny, z: fix.z };
const roh = JSON.parse(readFileSync(join(D, 'staefa.json'), 'utf8')) as UmgebungRoh;
const fall = JSON.parse(readFileSync(join(__dirname, 'faelle', 'staefa-bergstrasse-12.json'), 'utf8')) as { lage: Lage };
const ring = fall.lage.parzelle.umriss[0][0];
const mitte: Punkt = [ring.reduce((s, p) => s + p[0], 0) / ring.length, ring.reduce((s, p) => s + p[1], 0) / ring.length];
const antwortAus = (r: GelaendeRaster) => rasterPunkte(r).map(([e, n]) => ({ alts: { COMB: r.z[Math.round((n - r.y0) / r.schritt) * r.nx + Math.round((e - r.x0) / r.schritt)], DTM2: 0 }, easting: e, northing: n }));

/** Umlaufzahl der Ringe um p (Fläche links jedes Rings): 1 innen, 0 aussen. */
function umlauf(ringe: Punkt[][], p: Punkt): number {
  let w = 0;
  for (const r of ringe) for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length];
    const k = (b[0] - a[0]) * (p[1] - a[1]) - (p[0] - a[0]) * (b[1] - a[1]);
    if (a[1] <= p[1] && b[1] > p[1] && k > 0) w++;
    else if (a[1] > p[1] && b[1] <= p[1] && k < 0) w--;
  }
  return w;
}

describe('Raster beim Höhendienst', () => {
  it('Stäfa: 41 × 41 Punkte zu 4 m um die Mitte der Parzelle, unter der Grenze des Dienstes, die Linie springt nie quer', () => {
    const a = rasterAufbau(mitte, 80);
    expect(a).toEqual({ x0: fix.x0, y0: fix.y0, schritt: RASTER_SCHRITT, nx: 41, ny: 41 });
    const p = rasterPunkte(a);
    expect(p.length).toBe(1681);
    expect(p.length).toBeLessThanOrEqual(HOECHSTENS_PUNKTE);
    for (let i = 1; i < p.length; i++) expect(Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])).toBeCloseTo(4, 6);
  });

  it('liest die Antwort: genau die verlangten Punkte, sonst nichts', () => {
    const a = rasterAufbau(mitte, 80);
    // Die ersten drei Punkte, wie der Bund sie geliefert hat.
    for (const x of fix.rohAnfang) expect(hoeheIm(raster, [x.easting, x.northing])).toBe(x.alts.COMB);
    expect(rasterAus(antwortAus(raster), a)!.z).toEqual(fix.z);
    const daneben = antwortAus(raster); daneben[7] = { ...daneben[7], easting: daneben[7].easting + 0.5 };
    expect(rasterAus(daneben, a)).toBeNull();
    expect(rasterAus(antwortAus(raster).slice(1), a)).toBeNull();
    expect(rasterAus({ error: { code: 413 } }, a)).toBeNull();
  });

  afterEach(() => { vi.unstubAllGlobals(); });

  it('fragt in einer Abfrage (POST, nur die verlangten Punkte); antwortet der Bund mit einem Fehler, sagt es das', async () => {
    const holen = vi.fn(async (_u: string, _init?: RequestInit) => new Response(JSON.stringify(antwortAus(raster)), { status: 200 }));
    vi.stubGlobal('fetch', holen);
    const r = await rasterHolen(mitte, 80);
    expect(r.z).toEqual(fix.z);
    expect(holen).toHaveBeenCalledTimes(1);
    const [url, init] = holen.mock.calls[0];
    expect(url).toBe('https://api3.geo.admin.ch/rest/services/profile.json?sr=2056&only_requested_points=true');
    expect(init!.method).toBe('POST');
    expect(JSON.parse(init!.body as string).coordinates).toHaveLength(1681);
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 413 })));
    await expect(rasterHolen(mitte, 80)).rejects.toThrow('Der Höhendienst des Bundes antwortet mit 413.');
  });
});

describe('Gelände an der Bergstrasse 12', () => {
  it('Höhe bilinear: an einem Rasterpunkt seine Höhe, dazwischen das Mittel', () => {
    const p: Punkt = [raster.x0 + 20 * 4, raster.y0 + 20 * 4];
    expect(hoeheIm(raster, p)).toBe(raster.z[20 * 41 + 20]);
    const m = hoeheIm(raster, [p[0] + 2, p[1] + 2]);
    expect(m).toBeCloseTo((raster.z[20 * 41 + 20] + raster.z[20 * 41 + 21] + raster.z[21 * 41 + 20] + raster.z[21 * 41 + 21]) / 4, 9);
  });

  it('der Hang fällt rund 6 % nach Süden (Ebene über 30 m um die Parzelle)', () => {
    const h = hangIm(raster, mitte, 30);
    // Gemessen: 6.5 %, Fallrichtung 256° (0 = Ost), also nach Süden mit einem Zug nach Westen.
    expect(h.prozent).toBeGreaterThan(5.5);
    expect(h.prozent).toBeLessThan(7.5);
    expect(h.richtung).toBe('Süden');
    expect(h.fall).toBeGreaterThan(247.5);
    expect(h.fall).toBeLessThan(292.5);
  });

  it('das Gelände von swissBUILDINGS3D liegt im Mittel der Ecken (nicht an der tiefsten oder höchsten)', () => {
    const imRaster = roh.gebaeude.filter(g => g.gelaende != null && g.umriss.every(p => p[0] > raster.x0 && p[1] > raster.y0 && p[0] < raster.x0 + 160 && p[1] < raster.y0 + 160));
    expect(imRaster.length).toBe(36);
    const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
    const ab = (f: (zs: number[]) => number) => median(imRaster.map(g => Math.abs(g.gelaende! - f(g.umriss.map(p => hoeheIm(raster, p))))));
    const mittel = ab(zs => zs.reduce((s, z) => s + z, 0) / zs.length), tiefst = ab(zs => Math.min(...zs)), hoechst = ab(zs => Math.max(...zs));
    expect(mittel).toBeLessThan(0.15);
    expect(tiefst).toBeGreaterThan(2 * mittel);
    expect(hoechst).toBeGreaterThan(2 * mittel);
  });
});

describe('Stufen (Marching Squares)', () => {
  it('jeder Rasterpunkt über der Höhe liegt in einem Umriss, jeder darunter ausserhalb', () => {
    for (const h of [414.05, 418.55, 421.55, 425.05, 430.55]) {
      const ringe = stufenRinge(raster, h);
      // Etwas nach innen geschoben: ein Punkt am Rand des Modells liegt sonst auf dem Umriss.
      for (let j = 0; j < raster.ny; j++) for (let i = 0; i < raster.nx; i++) {
        const p: Punkt = [raster.x0 + Math.min(159.99, Math.max(0.01, i * 4)), raster.y0 + Math.min(159.99, Math.max(0.01, j * 4))];
        expect(umlauf(ringe, p)).toBe(raster.z[j * 41 + i] >= h ? 1 : 0);
      }
    }
  });

  it('unter der tiefsten Stelle ist der Umriss der Rand des Modells; über der höchsten gibt es keinen', () => {
    const ringe = stufenRinge(raster, Math.min(...raster.z) - 0.5);
    expect(ringe).toHaveLength(1);
    const f = ringe[0].reduce((s, p, i) => s + p[0] * ringe[0][(i + 1) % ringe[0].length][1] - ringe[0][(i + 1) % ringe[0].length][0] * p[1], 0) / 2;
    expect(f).toBeCloseTo(160 * 160, 3);
    expect(stufenRinge(raster, Math.max(...raster.z) + 0.5)).toEqual([]);
  });

  it('Sattel: die Mitte der Zelle entscheidet, ob zwei Ecken zusammenhängen; ein Loch läuft andersherum', () => {
    // Zwei hohe Ecken auf der Diagonalen (10), zwei tiefe (0): Mitte 5.
    const sattel: GelaendeRaster = { x0: 0, y0: 0, schritt: 1, nx: 2, ny: 2, z: [10, 0, 0, 10] };
    // Auf 4 liegt die Mitte darüber: eine Fläche quer durch die Zelle.
    expect(stufenRinge(sattel, 4)).toHaveLength(1);
    expect(umlauf(stufenRinge(sattel, 4), [0.5, 0.5])).toBe(1);
    // Auf 6 liegt sie darunter: zwei Ecken für sich.
    expect(stufenRinge(sattel, 6)).toHaveLength(2);
    expect(umlauf(stufenRinge(sattel, 6), [0.5, 0.5])).toBe(0);
    // Mulde in der Mitte: Aussenring gegen den Uhrzeigersinn, Loch im Uhrzeigersinn.
    const mulde: GelaendeRaster = { x0: 0, y0: 0, schritt: 1, nx: 3, ny: 3, z: [5, 5, 5, 5, 0, 5, 5, 5, 5] };
    const r = stufenRinge(mulde, 2.5);
    const flaeche = (q: Punkt[]) => q.reduce((s, p, i) => s + p[0] * q[(i + 1) % q.length][1] - q[(i + 1) % q.length][0] * p[1], 0) / 2;
    expect(r.map(flaeche).sort((a, b) => a - b).map(x => Math.sign(x))).toEqual([-1, 1]);
    expect(umlauf(r, [1, 1])).toBe(0);
    expect(umlauf(r, [0.2, 0.2])).toBe(1);
  });
});
