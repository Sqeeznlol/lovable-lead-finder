/**
 * Der Trakt (docs/hausformen.md, Etappe 3): Zimmer einer Wohnung in einem angebauten Teil ohne Treppenhaus und ohne Wohnungstür, an der Stirn oder quer
 * an der Längsseite. An festen Körpern, zu jeder Messung ein Gegenfall, der rot wird.
 */
import { describe, expect, it } from 'vitest';
import { freigabe } from '@/lib/architekt/freigabe';
import { modellWidersprueche } from '@/lib/architekt/modellpruefung';
import { achsen } from '..';
import { wegeImHaus } from '../begehbar';
import { ganzeWohnungen, treppenVon, wohnungenIn, wohnungenJeTreppe } from '../gast';
import { glb } from '../gltf';
import { traktHnf, traktPlaene, tuerInDenTrakt } from '../trakt';
import { raum } from '../raum';
import { raumLauf } from '../stempel';
import { daneben, gebaut, MIT_TRAKT } from './form-hilfe';
import type { Bauprojekt, Rechteck } from '../typen';

const kopie = (p: Bauprojekt): Bauprojekt => { const q = structuredClone(p); q.haeuser.forEach((h, i) => { h.koerper.mitte = p.haeuser[i].koerper.mitte; }); return q; };
const wege = (p: Bauprojekt, v: ReturnType<typeof gebaut>['v']) => p.haeuser.flatMap(h => wegeImHaus(h, p.wand!, v, achsen(h.koerper).inLandesnetz, p.haeuser));
const m2 = (r: Rechteck) => (r.x1 - r.x0) * (r.y1 - r.y0);

describe('Der Plan eines Trakts allein', () => {
  const band: Rechteck = { x0: 0.47, y0: 0.47, x1: 6.28, y1: 9.03 };
  it('Räume überlappen nicht, liegen im Rechteck, und an jedes Zimmer führt eine Tür', () => {
    const plaene = traktPlaene(band, 1, 4.6);
    expect(plaene.length).toBeGreaterThan(1);
    for (const p of plaene) {
      const teile = p.raeume.flatMap(r => r.teile.map(t => ({ r, t })));
      for (const { t } of teile) { expect(t.x0).toBeGreaterThanOrEqual(band.x0 - 1e-6); expect(t.x1).toBeLessThanOrEqual(band.x1 + 1e-6); expect(t.y0).toBeGreaterThanOrEqual(band.y0 - 1e-6); expect(t.y1).toBeLessThanOrEqual(band.y1 + 1e-6); }
      teile.forEach((a, i) => teile.slice(i + 1).forEach(b => expect(Math.min(a.t.x1, b.t.x1) - Math.max(a.t.x0, b.t.x0) > 1e-6 && Math.min(a.t.y1, b.t.y1) - Math.max(a.t.y0, b.t.y0) > 1e-6).toBe(false)));
      expect(p.zimmer).toBe(p.raeume.filter(r => r.art === 'zimmer').length);
      expect(p.tueren).toHaveLength(p.raeume.length - (p.raeume.some(r => r.art === 'korridor') ? 1 : 0) - (p.tueren.length ? 0 : 1));
      for (const r of p.raeume) if (r.art === 'zimmer') expect(r.m2).toBeGreaterThanOrEqual(10 - 1e-6);
    }
    // Gespiegelt dieselben Flächen.
    expect(traktPlaene(band, -1, 4.6).map(p => p.raeume.reduce((s, r) => s + r.m2, 0).toFixed(2))).toEqual(plaene.map(p => p.raeume.reduce((s, r) => s + r.m2, 0).toFixed(2)));
  });
  it('ein kurzer Trakt ist ein einziges Zimmer; was für ein Zimmer zu schmal ist, geht nicht', () => {
    expect(traktPlaene({ x0: 0, y0: 0, x1: 3.4, y1: 6 }, 1, 2).map(p => [p.zimmer, p.tueren.length])).toContainEqual([1, 0]);
    expect(traktPlaene({ x0: 0, y0: 0, x1: 2.4, y1: 6 }, 1, 2)).toEqual([]);
    expect(traktHnf(3, 6.5, 0.47)).toBe(0);
    expect(traktHnf(6.75, 9.5, 0.47)).toBeGreaterThan(0.6 * (6.75 - 0.94) * (9.5 - 0.94));
  });
  it('die Tür sitzt nur, wo dahinter Korridor oder Wohnen der Wohnung liegt', () => {
    const wohnen = raum('wohnen', 'Wohnen', [{ x0: 0.47, y0: 5, x1: 8, y1: 9 }], 'HNF'), bad = raum('bad', 'Bad', [{ x0: 5, y0: 0.47, x1: 8, y1: 4.9 }], 'NNF'), p = { raeume: [wohnen, bad] };
    expect(tuerInDenTrakt(p, { seite: 'ende', bei: 7 }, 8, 0.47)).toMatchObject({ achse: 'y', bei: 7, wand: [8, 8.47] });
    expect(tuerInDenTrakt(p, { seite: 'ende', bei: 2.5 }, 8, 0.47)).toBeNull();
    expect(tuerInDenTrakt(p, { seite: 'vorn', bei: 3 }, 9, 0.47)).toMatchObject({ achse: 'x', bei: 3, wand: [9, 9.47] });
    expect(m2(bad.teile[0])).toBeGreaterThan(0);
  });
});

describe('Haus mit Trakt an der Stirn (Lindengartenstrasse 6, 9.25 × 13 und 6.75 × 9.5 m)', () => {
  const { p: P, v: V } = gebaut({ teile: MIT_TRAKT }), [A, B] = P.haeuser, GEL = V.ort!.gelaende;
  it('vier Wohnungen an einer Treppe ohne Lift; jede hat Zimmer auf beiden Seiten der Fuge und zählt einmal', () => {
    expect(treppenVon(P.haeuser)).toHaveLength(1);
    expect([wohnungenIn(A), wohnungenIn(B), wohnungenJeTreppe(P.haeuser, B)]).toEqual([4, 0, 4]);
    expect(B.grundrisse.every(g => !g.kerne.length)).toBe(true);
    expect(A.grundrisse.some(g => g.kerne.some(c => c.lift))).toBe(false);
    expect(P.wohnungen).toHaveLength(4);
    expect(P.mix).toEqual([{ zimmer: 4.5, anzahl: 4 }].map(x => expect.objectContaining(x)));
    const teile = B.grundrisse.flatMap(g => g.wohnungen), ganz = ganzeWohnungen(P.haeuser);
    expect(teile.length).toBeGreaterThanOrEqual(3);
    for (const t of teile) {
      expect(t.teil).toBe(true);
      const w = A.grundrisse.flatMap(g => g.wohnungen).find(x => x.nr === t.nr)!, g = ganz.find(x => x.nr === t.nr)!;
      expect(w.trakt).toBe(B.name);
      expect(g.hnf).toBeCloseTo(w.hnf + t.hnf, 6);
      // Die Zimmerzahl stimmt mit den gezeichneten Zimmern: Wohnen zählt 1.5.
      expect(g.raeume.filter(r => r.art === 'zimmer').length + 1.5).toBe(g.zimmer);
    }
    expect(P.flaechen.HNF).toBeCloseTo(ganz.reduce((s, w) => s + w.hnf, 0), 3);
  });
  it('bringt mehr Hauptnutzfläche als Flügel und Rechteck auf derselben Parzelle, ohne verletzte Regel, und jede Zeichnung zeigt dasselbe Haus', () => {
    expect(P.flaechen.HNF).toBeGreaterThan(455);
    expect(P.befunde.filter(b => b.hart && !b.ok).map(b => b.regel)).toEqual([]);
    expect(P.wohnungen.every(w => w.aussenplatz)).toBe(true);
    expect(freigabe(P, V).gruende).toEqual([]);
  });
  it('man kommt von der Haustür durch die Wohnung in jedes Zimmer des Trakts; zugemauert oder 10 cm daneben nicht', () => {
    expect(wege(P, V)).toEqual([]);
    const tuer = (q: Bauprojekt, kurz: string) => { const g = q.haeuser[0].grundrisse.find(x => x.kurz === kurz)!, t = g.zuGaesten![0]; return { g, ist: (x: { ohneBlatt?: boolean; bei: number; wand: [number, number] }) => !!x.ohneBlatt && Math.abs(x.bei - t.bei) < 0.01 && x.wand[1] > A.koerper.laenge - 0.05 }; };
    const zu = kopie(P), a = tuer(zu, '1.OG'); a.g.tueren = a.g.tueren.filter(x => !a.ist(x));
    expect(wege(zu, V).some(u => u.geschoss === '1.OG')).toBe(true);
    const neben = kopie(P), b = tuer(neben, '2.OG'); for (const x of b.g.tueren) if (b.ist(x)) x.bei += 0.1;
    expect(wege(neben, V).some(u => u.geschoss === '2.OG')).toBe(true);
  });
  it('keine Raumnummer steht im selben Haus zweimal', () => {
    const nr = P.haeuser.flatMap(h => h.grundrisse.flatMap(g => g.wohnungen.flatMap(w => w.raeume.map((_, i) => `${w.nr}.${raumLauf(w, i)}`))));
    expect(new Set(nr).size).toBe(nr.length);
  });
  it('3D-Modell: die Tür in den Trakt ist durch beide Mauern offen, und zugemauert fällt auf', () => {
    const o = { gel: GEL, grundstueck: V.baufeld.grundstueck }, q = kopie(P);
    expect(modellWidersprueche(glb(P, o), P, GEL)).toEqual([]);
    for (const g of q.haeuser[0].grundrisse) g.tueren = g.tueren.filter(x => !(x.ohneBlatt && g.zuGaesten?.some(t => Math.abs(x.bei - t.bei) < 0.01)));
    expect(modellWidersprueche(glb(q, o), P, GEL).join(' ')).toMatch(/zugemauert/);
  });
});

describe('Ein Trakt quer und ein dritter Teil', () => {
  it('Winkel: quer an der Längsseite, bündig mit der Stirn, jede Wohnung hat ihre Zimmer und ihren Weg', () => {
    const { p, v } = gebaut({ teile: [daneben(0, 0, { laenge: 18, tiefe: 10 }), daneben(-4.75, -8.75, { laenge: 7.5, tiefe: 8.5, quer: true, traktAn: 0 })] }), [a, b] = p.haeuser;
    for (const g of b.grundrisse.filter(x => x.geschoss.art === 'voll')) expect(g.wohnungen.length, g.kurz).toBe(1);
    expect(a.grundrisse.flatMap(g => g.zuGaesten ?? []).every(t => t.seite === 'vorn' || t.seite === 'hinten')).toBe(true);
    expect(wege(p, v)).toEqual([]);
    expect(p.wohnungen.length).toBe(wohnungenIn(a));
  });
  it('drei Teile: Flügel am Podest und Trakt an der anderen Stirn hängen an einer Treppe', () => {
    const teile = [daneben(0, 0, { laenge: 13, tiefe: 11.5 }), daneben(10.25, 1.5, { laenge: 7.5, tiefe: 8.5 }), daneben(-10, 1.5, { laenge: 7, tiefe: 8.5, traktAn: 0 })];
    for (const um of [teile, [teile[0], daneben(-10.25, 1.5, { laenge: 7.5, tiefe: 8.5 }), daneben(10, 1.5, { laenge: 7, tiefe: 8.5, traktAn: 0 })]]) {
      const { p, v } = gebaut({ teile: um });
      expect(p.haeuser).toHaveLength(3);
      expect(treppenVon(p.haeuser)).toHaveLength(1);
      expect(wohnungenIn(p.haeuser[2])).toBe(0);
      expect(wege(p, v)).toEqual([]);
    }
  });
});
