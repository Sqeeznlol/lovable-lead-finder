import { describe, expect, it } from 'vitest';
import { variante } from '@/lib/architekt/volumen';
import { bzoFuer, bzoZone } from '@/lib/bzo';
import { fall } from './faelle';

/**
 * Winterthur (BFS 230), gegengeprüft am 19. Dezember 2026 (Dokument 8208, Stand 15. Oktober 2026). Prüffall ist eine
 * echte Parzelle in der Wohnzone W2/2.0, beim Kanton geholt: Strittackerstrasse 29, Kat.-Nr. TO2696, 1'922 m², ohne Eigentümer.
 */
describe('Winterthur: Bauordnung gegengeprüft, Prüffall Strittackerstrasse 29', () => {
  const f = fall('winterthur');

  it('der Zonenplan nennt die Zone der Bauordnung, und beide sagen dasselbe', () => {
    expect(f.lage.parzelle.egrid).toBe('CH532077086808');
    expect(f.lage.parzelle.flaeche).toBe(1922);
    expect(f.zone.abkuerzung).toBe('W2/2.0');
    expect(f.zone.bmz).toBe(2);
    expect(f.zone.vollgeschosse).toBe(2);
    const z = bzoZone(bzoFuer('ZH', 'Winterthur'), 'W2/2.0')!;
    expect(z).toMatchObject({ bmz: 2.0, vollgeschosse: 2, dachgeschosse: 1, attika: 1, untergeschosse: 1, gebaeudehoehe: 8.1 });
  });

  it('das Baurecht kommt aus Art. 54: Baumassenziffer 2.0, 4 m Grenzabstand, 70 m Länge, neues Recht, kein Mehrlängenzuschlag', () => {
    const r = f.recht;
    expect(r.erlass?.titel).toContain('Winterthur');
    expect(r.abstaendeGelesen).toBe(true);
    expect(r.fassung).toBe('neu');
    expect(r.ziffer).toMatchObject({ art: 'BMZ', wert: 2 });
    expect(r.grundabstand.wert).toBe(4);
    expect(r.mehrlaenge).toEqual([]);
    expect(r.gebaeudelaenge?.wert).toBe(70);
    expect(r.hoehe?.wert).toBe(8.1);
  });

  it('die Studie baut nicht über die Baumasse und nicht über 8.1 m Fassadenhöhe; kein Arealbonus unter 3000 m²', () => {
    for (const art of ['realistisch', 'maximal'] as const) {
      const v = variante(f.lage, f.recht, art);
      if ('grund' in v) throw new Error(v.grund);
      expect(v.ziffer.zulaessig).toBeCloseTo(1922 * 2.0, 6);
      expect(v.ziffer.erreicht).toBeLessThanOrEqual(v.ziffer.zulaessig + 0.5);
      expect(v.ziffer.bonusText).toBeNull();
      // Gemessen am 19. Dezember 2026: ein Haus, 2 Vollgeschosse, 3'799 von 3'844 m³ Baumasse, rund 885 m² HNF.
      expect(v.ziffer.erreicht / v.ziffer.zulaessig).toBeGreaterThan(0.95);
      for (const k of v.koerper) {
        expect(k.hoehe).toBeLessThanOrEqual(8.1 + 1e-9);
        expect(k.laenge).toBeLessThanOrEqual(70 + 1e-9);
      }
    }
  });
});
