/**
 * Prüffall Uster (Gegenprüfung 19. Dezember 2026): Gschwaderstrasse 60, Parzelle F1305, 3'318 m², ganz in der W3/50.
 * Lage und Zone am 19. Dezember beim Kanton geholt und gekürzt (lageKuerzen), ohne Eigentümer. Die Sollwerte stehen
 * in Art. 29 der Bauordnung (docid 9309, S. 12), nicht aus dem Programm übernommen.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { regelnAusZh } from '@/lib/machbarkeit-daten';
import { baurecht } from '@/lib/architekt/baurecht';
import { variante } from '@/lib/architekt/volumen';
import type { Lage } from '@/lib/architekt/typen';
import { FAELLE_GEGENPRUEFT } from './faelle';

const f = JSON.parse(readFileSync(join(__dirname, 'faelle', `${FAELLE_GEGENPRUEFT.uster}.json`), 'utf8')) as { adresse: string; zone: Record<string, unknown>; lage: Lage };
const zone = regelnAusZh(f.zone);
const recht = baurecht(zone, 'ZH');

describe('Uster, Gschwaderstrasse 60 (W3/50)', () => {
  it('rechnet mit der gegengeprüften Bauordnung', () => {
    expect(f.lage.parzelle).toMatchObject({ nummer: 'F1305', flaeche: 3318 });
    expect(recht.erlass?.url).toBe('https://oerebdocs.zh.ch/getDoc?docid=9309');
    expect(recht.fassung).toBe('alt');
    expect(recht.abstaendeGelesen).toBe(true);
    expect(recht.ziffer).toMatchObject({ art: 'AZ', wert: 0.5 });
    expect(recht.vollgeschosse?.wert).toBe(3);
    expect(recht.dachgeschosse?.wert).toBe(2);
    expect(recht.untergeschosse?.wert).toBe(1);
    expect(recht.grundabstand.wert).toBe(5);
    expect(recht.grundabstand.herkunft.quelle).toContain('Art. 29');
    expect(recht.gebaeudelaenge?.wert).toBe(40);
    expect(recht.mehrlaenge).toHaveLength(1);
    expect(recht.mehrlaenge[0]).toMatchObject({ ab: 12, anteil: 1 / 3, hoechstens: 10 });
    // Unter 4'000 m² keine Arealüberbauung (Art. 40), W3/50 ohne G keine Gewerbeerleichterung (Art. 33).
    expect(recht.bonus).toBeNull();
    // Die Bauordnung nennt keine Gebäudehöhe: dann rechnet § 279 Abs. 1 PBG (alte Fassung) 3 × 3.3 m + 1.5 m.
    expect(recht.hoehe).toMatchObject({ wert: 11.4, name: 'Gebäudehöhe' });
  });
  it('die Studie bleibt unter der Ziffer: 0.5 × 3318 = 1659 m²', () => {
    for (const art of ['realistisch', 'maximal'] as const) {
      const v = variante(f.lage, recht, art);
      if ('grund' in v) throw new Error(v.grund);
      // Angerechnet wird die Fläche innerhalb der Aussenwand in den Vollgeschossen (innen ohne innenFrei).
      expect(v.innen - v.innenFrei).toBeLessThanOrEqual(1659 + 0.5);
      expect(v.vollgeschosse).toBe(3);
      if (art === 'maximal') expect(v.innen - v.innenFrei).toBeGreaterThan(1600);
    }
  });
});
