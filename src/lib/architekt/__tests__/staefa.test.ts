/**
 * Prüffall Stäfa (Gegenprüfung 19. Dezember 2026): Stationsstrasse 32, Uerikon, Parzelle 11192, 574 m², ganz in der
 * W2/1.4. Lage und Zone am 19. Dezember beim Kanton geholt und gekürzt (lageKuerzen), ohne Eigentümer. Die Sollwerte
 * stehen in Art. 13, 14a und 22 bis 24 der Bauordnung (docid 6111, S. 16, 17, 19 und 20), nicht aus dem Programm übernommen.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { regelnAusZh } from '@/lib/machbarkeit-daten';
import { baurecht } from '@/lib/architekt/baurecht';
import { variante } from '@/lib/architekt/volumen';
import type { Lage } from '@/lib/architekt/typen';
import { FAELLE_GEGENPRUEFT } from './faelle';

const f = JSON.parse(readFileSync(join(__dirname, 'faelle', `${FAELLE_GEGENPRUEFT.staefa}.json`), 'utf8')) as { adresse: string; zone: Record<string, unknown>; lage: Lage };
const zone = regelnAusZh(f.zone);
const recht = baurecht(zone, 'ZH');

describe('Stäfa, Stationsstrasse 32 (W2/1.4)', () => {
  it('rechnet mit der gegengeprüften Bauordnung', () => {
    expect(f.lage.parzelle).toMatchObject({ nummer: '11192', flaeche: 574 });
    expect(recht.erlass?.url).toBe('https://oerebdocs.zh.ch/getDoc?docid=6111');
    // Harmonisierte BZO genehmigt (5. Oktober 2026), aber nicht in Kraft: alte Fassung.
    expect(recht.fassung).toBe('alt');
    expect(recht.abstaendeGelesen).toBe(true);
    expect(recht.ziffer).toMatchObject({ art: 'BMZ', wert: 1.4 });
    expect(recht.vollgeschosse?.wert).toBe(2);
    // Art. 13 Abs. 2: ein Untergeschoss ODER ein Dachgeschoss; eingetragen die Fassung mit Untergeschoss.
    expect(recht.untergeschosse?.wert).toBe(1);
    expect(recht.dachgeschosse?.wert).toBe(0);
    expect(recht.grundabstand.wert).toBe(5);
    expect(recht.grundabstand.herkunft.quelle).toContain('Art. 13');
    expect(recht.gebaeudelaenge?.wert).toBe(25);
    expect(recht.mehrlaenge).toHaveLength(1);
    expect(recht.mehrlaenge[0]).toMatchObject({ ab: 25, anteil: 0.5, hoechstens: 10 });
    // In W2/1.4 Arealbonus ein Zwanzigstel der BZ(G), erst ab 3'000 m² (Art. 23, 24): hier nicht erreicht.
    expect(recht.bonus).toMatchObject({ familie: 0, areal: 0.05, arealAb: 3000 });
    expect(f.lage.parzelle.flaeche).toBeLessThan(3000);
    expect(recht.offen).toEqual([]);
  });
  it('die Studie setzt ein Haus mit zwei Vollgeschossen', () => {
    for (const art of ['realistisch', 'maximal'] as const) {
      const v = variante(f.lage, recht, art);
      if ('grund' in v) throw new Error(v.grund);
      expect(v.vollgeschosse).toBe(2);
      expect(v.innen - v.innenFrei).toBeGreaterThan(0);
    }
  });
});
