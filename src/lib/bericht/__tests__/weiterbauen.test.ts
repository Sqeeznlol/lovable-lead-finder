import { describe, expect, it } from 'vitest';
import { auftragRechnen } from '@/components/architekt/plan';
import { fall } from '@/lib/architekt/__tests__/faelle';
import { hauptvariante } from '@/lib/architekt/studie';
import { BESTAND_JUNG, eingepasst, weiterbauen } from '@/lib/bericht/weiterbauen';

/** Lücke 10 (docs/aui-learnings.md, Regeln 21 bis 25): eingepasst, stille Reserve, Weiterbauen gegen Ersatzneubau. */
const variante = (name: 'lindengarten' | 'neubrunnen' | 'maurHang') => {
  const f = fall(name);
  const r = auftragRechnen({ lage: f.lage, zone: f.zone, dazu: [] });
  return hauptvariante(r.studie!)!;
};

describe('Eingepasst und Bestand', () => {
  for (const name of ['lindengarten', 'neubrunnen', 'maurHang'] as const) {
    it(`${name}: eingepasst ist je Haus das oberste Vollgeschoss, nie mehr als vorher`, () => {
      const v = variante(name);
      const e = eingepasst(v);
      // Ein Haus mit einem einzigen Vollgeschoss bleibt (Maur am Hang): dann gibt es keine eingepasste Variante.
      if (v.koerper.every(k => k.geschosse.filter(g => g.art === 'voll').length < 2)) { expect(e).toBeNull(); return; }
      if (!e) throw new Error('eingepasst fehlt');
      const oben = v.koerper.map(k => k.geschosse.filter(g => g.art === 'voll').sort((a, b) => b.von - a.von)).filter(g => g.length >= 2).map(g => g[0]);
      expect(e.verlust).toBeCloseTo(oben.reduce((s, g) => s + g.innen, 0), 6);
      expect(e.gf).toBeCloseTo(v.gf - oben.reduce((s, g) => s + g.gf, 0), 6);
      expect(e.hnf).toBeLessThan(v.hnf);
      expect(e.anteil).toBeGreaterThan(0); expect(e.anteil).toBeLessThan(1);
      expect(e.reserveHoehe).toBeGreaterThan(2.5);
      expect(e.quelle).toMatch(/^berechnet/);
    });
  }
  it('ohne Register kein Vergleich, und das steht da', () => {
    const w = weiterbauen({ variante: variante('neubrunnen'), gebaeude: [], jahr: 2026, geschosshoehe: 3.2 });
    expect(w.bestand).toBeNull();
    expect(w.ohneBestand).toMatch(/Kein Bestand im Gebäuderegister/);
  });
  it('junger, niedriger Bestand: Aufstockung bis zur Ziffer, von Hand gerechnet', () => {
    const v = variante('neubrunnen');
    const g = { grundflaeche: 100, geschosse: 1, baujahr: 2010, wohnungen: 1 };
    const w = weiterbauen({ variante: v, gebaeude: [g], jahr: 2026, geschosshoehe: 3.2 })!.bestand!;
    expect(w.gf).toBe(100);
    const rest = v.ziffer.art === 'AZ' ? v.ziffer.zulaessig - 100 : (v.ziffer.zulaessig - 320) / 3.2;
    expect(w.aufstockung).toBeCloseTo(Math.min(100, rest), 6);
    // 200 m² gegen den Ersatzneubau: weit unter 80 %, also Ersatzneubau trotz jungem Bau.
    expect(w.weg).toBe('ersatzneubau');
  });
  it('junger Bestand, der fast die ganze Fläche bringt: Weiterbauen zuerst prüfen', () => {
    const v = variante('neubrunnen');
    const gf = v.gf;
    const w = weiterbauen({ variante: v, gebaeude: [{ grundflaeche: gf / v.vollgeschosse, geschosse: v.vollgeschosse, baujahr: 2026 - BESTAND_JUNG, wohnungen: 8 }], jahr: 2026, geschosshoehe: 3.2 }).bestand!;
    expect(w.weg).toBe('weiterbauen');
    expect(w.grund).toMatch(/Tragwerk, Raumhöhe und Nutzlast/);
  });
  it('alter Bestand: Ersatzneubau, mit Grund', () => {
    const v = variante('neubrunnen');
    const w = weiterbauen({ variante: v, gebaeude: [{ grundflaeche: v.gf / v.vollgeschosse, geschosse: v.vollgeschosse, baujahr: 1960, wohnungen: 8 }], jahr: 2026, geschosshoehe: 3.2 }).bestand!;
    expect(w.weg).toBe('ersatzneubau');
    expect(w.grund).toMatch(/älter als 30 Jahre/);
  });
});
