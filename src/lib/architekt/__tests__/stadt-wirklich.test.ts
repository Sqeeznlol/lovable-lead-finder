/**
 * Abnahme der Stadt Zürich, dritte Runde (25. Dezember 2026): Fenster vor der Mauer eines fremden Hauses, Türen und Treppen unter der
 * Schräge, Dachflächen in zwei Stücken. Gemessen wird am fertigen Ergebnis mit eigenen Rechnungen: Punkte auf Sehstrahlen gegen die
 * Häuser der Vermessung, die Dachhöhe aus der Traufe.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { auftragRechnen } from '@/components/architekt/plan';
import { regelnAusZh } from '@/lib/machbarkeit-daten';
import { dachFlaechen, dachHoeheAn, teileVon } from '@/lib/architekt/form-q';
import { abstandPunktStrecke, flaecheMass, gemeinsam, type Punkt } from '@/lib/architekt/geometrie';
import { amRaum, insLand, type ZeilenProjekt } from '@/lib/architekt/projekt/zeile';
import type { Lage, Variante } from '@/lib/architekt/typen';
import { FAELLE_ABNAHME, FAELLE_ECKE, FAELLE_RECHNUNG } from './faelle';

const DATEI = { ...FAELLE_RECHNUNG, ...FAELLE_ECKE, ...FAELLE_ABNAHME };
type Fall = keyof typeof DATEI;
type Art = 'realistisch' | 'maximal';
const merk = new Map<string, { lage: Lage; v: Variante; p: ZeilenProjekt | null }>();
function haus(n: Fall, art: Art) {
  const k = `${n}|${art}`;
  if (!merk.has(k)) {
    const f = JSON.parse(readFileSync(join(__dirname, 'faelle', `${DATEI[n]}.json`), 'utf8')) as { zone: Record<string, unknown>; lage: Lage };
    const e = auftragRechnen({ lage: f.lage, zone: regelnAusZh(f.zone), dazu: [], nur: art, ohneSzenarien: true }), i = e.studie!.varianten.findIndex(x => x.art === art), z = e.zeilen[i];
    merk.set(k, { lage: f.lage, v: e.studie!.varianten[i] as Variante, p: z && 'kerne' in z ? z : null });
  }
  return merk.get(k)!;
}
const drin = (r: Punkt[], p: Punkt) => { let d = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < ((r[j][0] - r[i][0]) * (p[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) d = !d; return d; };
/** Fünf Strahlen über die Breite des Fensters, alle 5 cm ein Punkt: wie weit bis zum ersten fremden Haus? */
function sicht(p: ZeilenProjekt, f: { a: Punkt; b: Punkt }, fremd: Punkt[][]): number {
  const a = insLand(p, f.a), b = insLand(p, f.b), l = Math.hypot(b[0] - a[0], b[1] - a[1]), n: Punkt = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l];
  for (let t = 0.05; t < 6; t += 0.05) for (const s of [0.02, 0.25, 0.5, 0.75, 0.98]) { const q: Punkt = [a[0] + (b[0] - a[0]) * s + n[0] * t, a[1] + (b[1] - a[1]) * s + n[1] * t]; if (fremd.some(r => drin(r, q))) return t; }
  return Infinity;
}
const fremde = (lage: Lage) => lage.boden.filter(b => b.art === 'gebaeude').flatMap(b => b.umriss).filter(v => flaecheMass(gemeinsam([v], lage.parzelle.umriss)) < flaecheMass([v]) / 2).map(v => v[0]);
/** An diesen Parzellen stand vorher ein Fenster 0.09 m (Q17), 0.21 m (Q09), 1.03 m (Q19) und 1.57 m (Q06) vor einer fremden Mauer. */
const NAH: [Fall, Art][] = [['q17', 'realistisch'], ['q09', 'maximal'], ['q19', 'maximal'], ['q06', 'realistisch'], ['q20', 'realistisch']];

describe('Fenster vor fremder Wand', () => {
  for (const [n, art] of NAH) it(`${n.toUpperCase()}, ${art}: vor jedem Fenster 3.5 m frei, und nur solche Fenster zählen als Licht`, () => {
    const { lage, p } = haus(n, art);
    if (!p) return; // Ein Wohnraum, der nur dort Licht hätte: dann steht kein Plan da.
    const fremd = fremde(lage);
    expect(fremd.length).toBeGreaterThan(0);
    for (const g of p.geschosse) {
      const hell = g.fenster.filter(f => f.dach || f.tuer || sicht(p, f, fremd) >= 3.45);
      expect(g.fenster.filter(f => !hell.includes(f)).map(f => `${g.kurz} ${sicht(p, f, fremd).toFixed(2)} m`)).toEqual([]);
      for (const r of g.raeume.filter(x => x.flaechenart === 'HNF')) expect(hell.filter(f => f.whg === r.whg && amRaum(f, r)).reduce((s, f) => s + f.m2, 0), `${g.kurz} ${r.name}`).toBeGreaterThanOrEqual(r.m2 / 10 - 0.06);
    }
    expect(p.befunde.find(b => b.regel === 'Freie Sicht vor den Fenstern')).toMatchObject({ hart: true, ok: true });
    expect(p.befunde.find(b => b.regel === 'Freie Sicht vor den Fenstern')!.quelle.text).toMatch(/^Annahme.*§ 302 Abs\. 2 PBG/);
  }, 240000);
  it('mindestens drei der fünf Häuser haben trotzdem einen Grundriss', () => {
    expect(NAH.filter(([n, art]) => haus(n, art).p).length).toBeGreaterThanOrEqual(3);
  }, 240000);
});

describe('Stehhöhe unter der Schräge', () => {
  it('über jeder Tür in ganzer Breite und über jeder Stufe 2.00 m', () => {
    let tueren = 0;
    for (const [n, art] of NAH) {
      const { p } = haus(n, art);
      if (!p?.dach) continue;
      const D = p.dach, licht = (q: Punkt, boden: number) => Math.min(dachHoeheAn(D, q) - D.dicke * Math.SQRT2, D.oben - D.dicke) - boden;
      for (const g of p.geschosse.filter(x => x.geschoss.unterDach)) {
        for (const t of g.tueren) { tueren++; for (const s of [0, 0.5, 1]) expect(licht([t.a[0] + (t.b[0] - t.a[0]) * s, t.a[1] + (t.b[1] - t.a[1]) * s], g.geschoss.von), `${n} ${g.kurz} Tür`).toBeGreaterThanOrEqual(1.99); }
        // Die oberste Stufe liegt auf diesem Boden; darunter steigt das Dach steiler als die Treppe.
        if (g.galerie) for (const r of g.raeume.filter(x => x.art === 'treppe')) for (const q of r.umriss) expect(licht(q, g.geschoss.von), `${n} ${g.kurz} Treppe`).toBeGreaterThanOrEqual(1.98);
      }
    }
    expect(tueren).toBeGreaterThan(10);
  }, 240000);
});

type Dach = { nr: string; umriss: Punkt[]; traufen: [Punkt, Punkt][]; fuss: number; traufe: number; oben: number };
const DAECHER = JSON.parse(readFileSync(join(__dirname, 'faelle', 'stadt-daecher.json'), 'utf8')) as Dach[];
describe('Dachflächen', () => {
  it('an allen Dächern der Prüfparzellen: dieselbe Ebene liegt nie in zwei Stücken nebeneinander, keine zwei Flächen übereinander', () => {
    const geteilt: string[] = [];
    for (const d of DAECHER) {
      const fs = dachFlaechen(teileVon(d), d.oben - d.traufe).schraeg;
      fs.forEach((x, i) => fs.slice(i + 1).forEach(y => {
        expect(flaecheMass(gemeinsam([[x.ring]], [[y.ring]])), `${d.nr} übereinander`).toBeLessThan(0.05);
        const l = Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1]), m = Math.hypot(y.b[0] - y.a[0], y.b[1] - y.a[1]), gleich = ((x.b[0] - x.a[0]) * (y.b[0] - y.a[0]) + (x.b[1] - x.a[1]) * (y.b[1] - y.a[1])) / l / m > 0.99999
          && [y.a, y.b].every(p => Math.abs((x.b[0] - x.a[0]) * (p[1] - x.a[1]) - (x.b[1] - x.a[1]) * (p[0] - x.a[0])) / l < 0.02);
        if (!gleich) return;
        // Eine gemeinsame Kante von mehr als 0.3 m?
        const an = x.ring.some((a, j) => { const b = x.ring[(j + 1) % x.ring.length]; return Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.3 && [0.3, 0.7].every(t => { const q: Punkt = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; return y.ring.some((c, k) => abstandPunktStrecke(q, c, y.ring[(k + 1) % y.ring.length]) < 0.02); }); });
        if (an) geteilt.push(d.nr);
      }));
    }
    expect(geteilt).toEqual([]);
  });
  it('jede Lukarne sitzt auf einer Dachfläche, nicht auf der Kante zwischen zwei Stücken derselben Ebene', () => {
    let lukarnen = 0;
    for (const [n, art] of NAH) {
      const { p } = haus(n, art), D = p?.dach;
      if (!D) continue;
      const fs = dachFlaechen(teileVon(D), D.oben - D.traufe).schraeg;
      for (const l of D.lukarnen) {
        lukarnen++;
        // Ihr Grundriss, zwei Meter ab der Fassade; dazu die Flächen, deren Traufe unter ihr liegt.
        const b = Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]), h: Punkt = [-(l.b[1] - l.a[1]) / b * 2, (l.b[0] - l.a[0]) / b * 2], r: Punkt[] = [l.a, l.b, [l.b[0] + h[0], l.b[1] + h[1]], [l.a[0] + h[0], l.a[1] + h[1]]];
        const eigene = fs.filter(f => { const w = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]); return [l.a, l.b].every(q => Math.abs((f.b[0] - f.a[0]) * (q[1] - f.a[1]) - (f.b[1] - f.a[1]) * (q[0] - f.a[0])) / w < 0.05) && flaecheMass(gemeinsam([[f.ring]], [[r]])) > 0.15; });
        expect(eigene.length, `${n} ${art}`).toBe(1);
      }
    }
    expect(lukarnen).toBeGreaterThan(8);
  }, 240000);
});
