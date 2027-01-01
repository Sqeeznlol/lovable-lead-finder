import { describe, expect, it, vi } from 'vitest';
import { auftragRechnen } from '@/components/architekt/plan';
import { fall } from '@/lib/architekt/__tests__/faelle';
import { berichtModell, type Bericht } from '@/lib/bericht';
import { eingabeAusStudie } from '@/lib/bericht/eingabe';
import { HNF_GF, huellzahl, kennwerte, ueberBoden, WUERDIGUNG_FOLGE } from '@/lib/bericht/zusammenfassung';

// Eine ganze Studie je Fall: neben anderen Läufen dauert sie länger als die fünf Sekunden, die vitest sonst lässt.
vi.setConfig({ testTimeout: 240_000 });

/** Lücken 2, 3 und 7 (docs/aui-learnings.md): Zusammenfassung, Kennzahlen, Würdigung und genau eine Empfehlung. */
const cache = new Map<string, Bericht>();
function bericht(name: 'lindengarten' | 'neubrunnen' | 'maurHang'): Bericht {
  if (!cache.has(name)) {
    const f = fall(name);
    const r = auftragRechnen({ lage: f.lage, zone: f.zone, dazu: [] });
    const { eingabe, luecken } = eingabeAusStudie({ studie: r.studie!, variante: null, zone: f.zone, reihen: null });
    cache.set(name, berichtModell({ studie: r.studie!, projekte: r.projekte, szenarien: r.szenarien, eingabe, luecken, datum: new Date('2026-12-19'), kalkulation: null }));
  }
  return cache.get(name)!;
}

describe('Zusammenfassung, Kennzahlen und Würdigung', () => {
  for (const name of ['lindengarten', 'neubrunnen', 'maurHang'] as const) {
    it(`${name}: endet mit Bezug und Kostenband, Steckbrief vollständig, Ziele mit erfüllt oder nicht`, () => {
      const z = bericht(name).zusammenfassung;
      expect(z.steckbrief.map(s => s.titel)).toEqual(['Objektart', 'Konstruktion', 'Standard', 'Konzept', 'Stufe']);
      expect(z.ziele.length).toBeGreaterThanOrEqual(3);
      expect(z.bezug).toMatch(/^\d\. Quartal 20\d\d$/);
      // Passen die Flächen nicht zusammen, steht kein Preis da und seit der zwölften Abnahme auch keine Baukosten dieser Fläche.
      expect(z.schluss).toMatch(bericht(name).ohnePreis ? /^Bezug frühestens .* ohne Einsprachen\.$/ : /Bezug frühestens .* ohne Einsprachen; Baukosten CHF .* bis .* \(Studie ±25 %\)\.$/);
      expect(z.bezugQuelle).toMatch(/^Annahme/);
    });
    it(`${name}: jede Kennzahl mit Herkunft; HNF/GF über 84 % ist rot`, () => {
      const b = bericht(name);
      expect(b.kennwerte.map(k => k.titel)).toEqual(['HNF zu GF', 'Hüllzahl', 'Bewohner', 'Kosten je m² HNF', 'Kosten je Wohnung']);
      for (const k of b.kennwerte) expect(k.quelle).toMatch(/^(berechnet|Annahme)/);
      const o = ueberBoden(b.projekt!); const q = o.hnf / o.gf;
      expect(!!b.kennwerte[0].rot).toBe(q > HNF_GF.guenstig);
    });
    it(`${name}: Würdigung in fester Folge, jede mit Schwachpunkt, genau eine Empfehlung mit 3 bis 5 Punkten`, () => {
      const b = bericht(name);
      expect(b.wuerdigungen.length).toBeGreaterThanOrEqual(1);
      expect(b.wuerdigungen.filter(w => w.empfohlen)).toHaveLength(1);
      expect(b.wuerdigungen[0].empfohlen).toBe(true);
      for (const w of b.wuerdigungen) {
        expect(w.punkte.map(p => p.titel)).toEqual([...WUERDIGUNG_FOLGE]);
        expect(w.punkte.some(p => p.schwach)).toBe(true);
        expect(w.punkte.at(-1)!.text).toMatch(/Schwachpunkt: /);
        expect(w.leitidee).toMatch(/\.$/);
      }
      expect(b.weiterbearbeitung.length).toBeGreaterThanOrEqual(3);
      expect(b.weiterbearbeitung.length).toBeLessThanOrEqual(5);
    });
  }

  it('Hüllzahl von Hand: ein Würfel 10 × 10 × 3 m, ein Geschoss: (4·30 + 100 + 100) / 100 = 3.2', () => {
    const q: [number, number][] = [[0, 0], [10, 0], [10, 10], [0, 10]];
    const v = { koerper: [{ geschosse: [{ name: 'Erdgeschoss', art: 'voll', umriss: q, von: 0, bis: 3, gf: 100, innen: 90, anrechenbar: 90 }] }] } as never;
    expect(huellzahl(v)!.wert).toBeCloseTo(3.2, 5);
  });

  it('zu gut um wahr: HNF/GF 90 % und Kosten unter CHF 2’090 je m² GF werden rot', () => {
    const g = { geschoss: { art: 'voll' }, aussen: [[[[0, 0], [100, 0], [100, 10], [0, 10]]]], wohnungen: [{ raeume: [{ flaechenart: 'HNF', m2: 900 }] }], frei: [] };
    const p = { flaechen: { HNF: 900, GF: 1000 }, haeuser: [{ grundrisse: [g] }], wohnungen: new Array(10).fill({}) } as never;
    const t = { summe: 1_000_000, total: 1_050_000 } as never;
    const k = kennwerte({ projekt: p, variante: null, tafel: t });
    expect(k.find(x => x.titel === 'HNF zu GF')!.rot).toMatch(/unrealistisch/);
    expect(k.find(x => x.titel === 'Kosten je m² HNF')!.rot).toMatch(/zu tief/);
  });
});
