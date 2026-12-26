/**
 * Prüffall Horgen (Gegenprüfung 19. Dezember 2026): Rainweg 3, Parzelle HN10218, 982 m², ganz in der W 2.5.
 * Lage und Zone am 19. Dezember beim Kanton geholt und gekürzt (lageKuerzen), ohne Eigentümer. Die Sollwerte stehen
 * in Ziff. 5.1, 5.2.2 und 9.1 der Bauordnung (docid 1101, S. 14 und 21), nicht aus dem Programm übernommen.
 */
import { hoechstesHaus } from '@/lib/architekt/projekt/hoehe';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { regelnAusZh } from '@/lib/machbarkeit-daten';
import { baurecht } from '@/lib/architekt/baurecht';
import { variante } from '@/lib/architekt/volumen';
import type { Lage } from '@/lib/architekt/typen';
import { FAELLE_GEGENPRUEFT } from './faelle';

const f = JSON.parse(readFileSync(join(__dirname, 'faelle', `${FAELLE_GEGENPRUEFT.horgen}.json`), 'utf8')) as { adresse: string; zone: Record<string, unknown>; lage: Lage };
const recht = baurecht(regelnAusZh(f.zone), 'ZH');

describe('Horgen, Rainweg 3 (W 2.5)', () => {
  it('rechnet mit der gegengeprüften Bauordnung', () => {
    expect(f.lage.parzelle).toMatchObject({ nummer: 'HN10218', flaeche: 982 });
    expect(recht.erlass?.url).toBe('https://oerebdocs.zh.ch/getDoc?docid=1101');
    // Kanton AreIVHBZH: «Keine harmonisierte Bauordnung nach IVHB».
    expect(recht.fassung).toBe('alt');
    expect(recht.abstaendeGelesen).toBe(true);
    expect(recht.ziffer).toMatchObject({ art: 'BMZ', wert: 2.5 });
    // Horgen legt keine Vollgeschosse fest (Ziff. 5.1.1): die Studie nimmt sie an.
    expect(recht.vollgeschosse).toBeNull();
    expect(recht.grundabstand.wert).toBe(4);
    expect(recht.grundabstandGross?.wert).toBe(10);
    expect(recht.grundabstand.herkunft.quelle).toContain('Ziff. 5.1');
    expect(recht.gebaeudelaenge?.wert).toBe(30);
    expect(recht.mehrlaenge).toHaveLength(1);
    expect(recht.mehrlaenge[0]).toMatchObject({ ab: 15, anteil: 0.25, zuschlagHoechstens: 5 });
    // Arealüberbauung in W 2.5 erst ab 6'000 m² (Ziff. 9.1.2): 982 m² allein bekommen nichts.
    expect(recht.bonus).toMatchObject({ familie: 0, areal: 0.1, arealAb: 6000 });
  });
  it('die Studie bleibt unter der Baumasse: 2.5 × 982 = 2455 m³', () => {
    for (const art of ['realistisch', 'maximal'] as const) {
      const v = variante(f.lage, recht, art);
      if ('grund' in v) throw new Error(v.grund);
      expect(v.ziffer).toMatchObject({ art: 'BMZ', flaeche: 982, bonus: 0 });
      expect(v.ziffer.zulaessig).toBeCloseTo(2455, 6);
      expect(v.volumen).toBeLessThanOrEqual(2455 + 0.5);
      // Gebäudehöhe 10.5 m (Ziff. 5.1): drei Geschosse auf ebenem Land. Hier fällt das Gelände unter dem Haus um 5.7 m;
      // bis zum 25. Dezember standen drei da, talseitig 12.97 statt 10.5 m hoch.
      expect(v.vollgeschosse).toBe(2);
      expect(hoechstesHaus(v.koerper, null, v.ort?.gelaende, recht)!.ok).toBe(true);
      for (const k of v.koerper) expect(k.hoehe).toBeLessThanOrEqual(10.5);
    }
  });
});
