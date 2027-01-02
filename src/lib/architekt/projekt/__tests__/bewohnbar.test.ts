/**
 * Wohnungen, die man bewohnen kann (Abnahme 25. Dezember, Commit 18577d1): Sofa und Küchenzeile verstellten Durchgänge, die als
 * begehbar galten; ein Haus von 22 × 30 m hatte zwei Wohnungen mit 151 bis 182 m² Wohnen je Geschoss; der einzige Balkon lag vor
 * einem Schlafzimmer; ein Zimmer hatte 32 m²; Wege kreuzten sich und liefen durch Gärten; «0 % Sonne» stand über Wohnungen, deren
 * Wohnen nach Süden liegt. Gemessen wird an allen Prüffällen und Varianten, unabhängig vom Planer (bewohnbar-messen.ts).
 */
import { describe, expect, it } from 'vitest';
import { bewerten } from '@/lib/architekt/bewertung';
import { enthaelt, type Punkt } from '@/lib/architekt/geometrie';
import { bauprojekt } from '../index';
import { sonnentag } from '../ort';
import { SAAL_REGEL } from '../regeln';
import type { Bauprojekt, Grundriss, Haus, Wohnung } from '../typen';
import { PRUEFFAELLE_GEMESSEN, type Pruefling } from './begehbar-faelle';
import { verstellt } from './bewohnbar-messen';
import { testVariante } from './hilfe';

const merk = new Map<string, Pruefling[]>();
const holen = (n: string) => { if (!merk.has(n)) merk.set(n, PRUEFFAELLE_GEMESSEN.find(p => p[0] === n)![1]()); return merk.get(n)!; };
const wohnungen = (p: Bauprojekt): { h: Haus; g: Grundriss; w: Wohnung }[] => p.haeuser.flatMap(h => h.grundrisse.flatMap(g => g.wohnungen.map(w => ({ h, g, w }))));
const wohnen = (w: Wohnung) => w.raeume.find(r => r.art === 'wohnen')!.m2;
/** Anderthalbmal die übliche Grösse je Zimmerzahl (teilen.ts, WOHNEN_MAX), hier von Hand: 40, 42, 47, 52, 58 m². */
const SAAL: Record<number, number> = { 1.5: 60, 2.5: 63, 3.5: 70.5, 4.5: 78, 5.5: 87 };

describe.each(PRUEFFAELLE_GEMESSEN.map(p => p[0]))('%s', name => {
  it('mit Möbeln kommt man mit 0.80 m an die ganze Küche, vor jede Tür und Fenstertür und in jeden Teil jedes Raums', () => {
    for (const { name: n, p } of holen(name)) expect(wohnungen(p).flatMap(({ g, w }) => verstellt(w, g)).map(t => `${n} ${t}`)).toEqual([]);
  }, 900000);

  it('kein Saal, kein Zimmer über 24 m² (hell bis 28); der Aussenraum liegt am Wohnen', () => {
    for (const { name: n, p } of holen(name)) for (const { h, w } of wohnungen(p)) {
      // Im Trakt liegen nur Zimmer: das Wohnen steht im Haus nebenan.
      if (w.teil) { for (const r of w.raeume) if (r.art === 'zimmer') expect(r.m2, `${n} ${w.nr} Zimmer im Trakt`).toBeLessThanOrEqual(24 + 1e-6); continue; }
      // Wo die Zone die Zahl der Wohnungen je Baute begrenzt (Lachen W2: drei) oder ein tiefes Haus nicht aufgeht (ab 18 m;
      // Lachen «Verdichtet», 57 × 20 und 24 × 19 m), bleibt der Plan stehen, aber rot und nie empfohlen.
      if ((h.koerper.wohnungenHoechstens || h.koerper.tiefe >= 18) && wohnen(w) > SAAL[Math.min(5.5, w.zimmer)]) { expect(p.befunde.some(b => b.regel === SAAL_REGEL && b.hart && !b.ok), `${n} ${w.nr} Saal ohne roten Befund`).toBe(true); continue; }
      expect(wohnen(w), `${n} ${w.nr} Wohnen in ${w.zimmer} Zimmern`).toBeLessThanOrEqual(SAAL[Math.min(5.5, w.zimmer)]);
      for (const r of w.raeume) if (r.art === 'zimmer') expect(r.m2, `${n} ${w.nr} Zimmer`).toBeLessThanOrEqual(r.fenster.reduce((s, f) => s + f.flaeche, 0) >= 0.15 * r.m2 ? 28 : 24);
      if (w.aussenplatz) expect(w.raeume.some(r => r.art === 'wohnen' && r.fenster.some(f => f.tuer)), `${n} ${w.nr} ${w.aussenplatz.art}`).toBe(true);
    }
  }, 900000);

  it('kein Weg kreuzt einen anderen', () => {
    const kreuz = (o: Punkt, p: Punkt, q: Punkt) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]);
    // Auf beiden Seiten mindestens 1 cm: wo ein Weg in den anderen mündet, liegt sein Ende auf ihm.
    const beide = (a: Punkt, b: Punkt, c: Punkt, d: Punkt) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = kreuz(a, b, c) / l, v = kreuz(a, b, d) / l; return Math.min(u, v) < -0.01 && Math.max(u, v) > 0.01; };
    const schneiden = (a: Punkt, b: Punkt, c: Punkt, d: Punkt) => beide(a, b, c, d) && beide(c, d, a, b);
    for (const { name: n, p } of holen(name)) {
      const e = p.aussen!.eingaenge;
      for (let i = 0; i < e.length; i++) for (let j = i + 1; j < e.length; j++) for (let a = 1; a < (e[i].weg?.length ?? 0); a++) for (let b = 1; b < (e[j].weg?.length ?? 0); b++) expect(schneiden(e[i].weg![a - 1], e[i].weg![a], e[j].weg![b - 1], e[j].weg![b]), `${n}: ${e[i].haus} und ${e[j].haus}`).toBe(false);
    }
  }, 900000);
});

describe('Tiefe Häuser', () => {
  const recht = { zone: 'Wohnzone W4', kuerzel: 'W4' };
  it('22 × 29.7 m: vier bis sechs Wohnungen je Geschoss, keine mit einem Saal, jede an einer Fassade', () => {
    const p = bauprojekt(testVariante(29.7, 22, 4), recht, { wand: 0.47 }) as Bauprojekt;
    for (const g of p.haeuser[0].grundrisse) {
      expect(g.wohnungen.length, g.kurz).toBeGreaterThanOrEqual(4);
      expect(g.wohnungen.length, g.kurz).toBeLessThanOrEqual(6);
      expect(g.frei.filter(r => r.name === 'nicht geplant'), g.kurz).toEqual([]);
      for (const w of g.wohnungen) {
        expect(wohnen(w), w.nr).toBeLessThanOrEqual(SAAL[Math.min(5.5, w.zimmer)]);
        expect(verstellt(w, g)).toEqual([]);
        for (const r of w.raeume) if (r.art === 'wohnen' || r.art === 'zimmer') expect(r.fenster.reduce((s, f) => s + f.flaeche, 0), `${w.nr} ${r.name}`).toBeGreaterThanOrEqual(r.m2 / 10);
      }
    }
    expect(p.befunde.filter(b => b.hart && !b.ok && b.regel !== 'Abstellräume im Untergeschoss')).toEqual([]);
  }, 120000);
  it.each([[20, 19.5], [22.6, 18], [18, 22], [24, 17], [17.7, 17.3]])('%s × %s m: keine Wohnung mit einem Saal, kein leeres Feld', (L, T) => {
    const p = bauprojekt(testVariante(L, T, 2), recht) as Bauprojekt;
    expect(p.haeuser[0].grundrisse.flatMap(g => g.frei).filter(r => r.name === 'nicht geplant')).toEqual([]);
    for (const w of p.wohnungen) expect(wohnen(w), w.nr).toBeLessThanOrEqual(SAAL[Math.min(5.5, w.zimmer)]);
  }, 120000);
});

it('Lachen: kein Weg läuft durch den Garten einer Wohnung', () => {
  // Gemessen in der Hülle des Gartens: der Streifen des Wegs ist aus dem Garten selbst schon geschnitten.
  const huelle = (ps: Punkt[]): Punkt[] => { const s = [...ps].sort((a, b) => a[0] - b[0] || a[1] - b[1]), halb = (x: Punkt[]) => { const r: Punkt[] = []; for (const p of x) { while (r.length > 1 && (r[r.length - 1][0] - r[r.length - 2][0]) * (p[1] - r[r.length - 2][1]) - (r[r.length - 1][1] - r[r.length - 2][1]) * (p[0] - r[r.length - 2][0]) <= 0) r.pop(); r.push(p); } r.pop(); return r; }; return [...halb(s), ...halb([...s].reverse())]; };
  for (const { name: n, p } of holen('Parzelle 151, Lachen')) for (const e of p.aussen!.eingaenge) for (const g of p.aussen!.gaerten) if (e.weg && g.garten.length) {
    const r = [huelle(g.garten.flatMap(v => v[0]))], drin = e.weg.slice(1).reduce((s, q, i) => { const a = e.weg![i], l = Math.hypot(q[0] - a[0], q[1] - a[1]), k = Math.max(1, Math.ceil(l / 0.25)); let m = 0; for (let t = 0; t < k; t++) if (enthaelt([r], [a[0] + ((q[0] - a[0]) * (t + 0.5)) / k, a[1] + ((q[1] - a[1]) * (t + 0.5)) / k])) m += l / k; return s + m; }, 0);
    expect(drin, `${n}: ${e.haus} durch ${g.nr}`).toBeLessThan(3);
  }
}, 900000);

it('Sonne: Wohnen über Eck zählt an der Stirnseite und an der Sonnenseite, nicht an der ruhigen Seite der Zimmer', () => {
  const v = testVariante(20, 15, 2), m: Punkt = [2_690_000, 1_250_000];
  // Zimmer nach Norden, Strasse und Sonne im Süden.
  v.koerper[0].vorn = Math.PI / 2; v.koerper[0].grundriss = 'ueberEck';
  v.ort = { zugang: null, laerm: -Math.PI / 2, gelaende: null, aussicht: null, sonne: { maerz: sonnentag('2026-03-20', m), dezember: [], mittag: -Math.PI / 2 }, nachbarhaeuser: [], ohneHoehe: 0, saetze: [], luecken: [], quellen: [] };
  expect(bewerten(v).werte.wohnwert).toBeGreaterThanOrEqual(80);
  expect(bewerten(v).saetze.wohnwert).not.toMatch(/Mittel 0 %/);
});
