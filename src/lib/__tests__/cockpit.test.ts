import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { cockpitZiele } from '@/components/Cockpit';

// Roter Faden, Paket 2: das Cockpit führt jede Zahl in die gefilterte Liste.
const quelle = readFileSync('src/components/Cockpit.tsx', 'utf8');

describe('Cockpit', () => {
  it('Weg-Ziele tragen Filter', () => {
    const z = cockpitZiele(['a', 'b']);
    expect(z.leads).toBe('/leads?filter=offen');
    expect(z.preise).toBe('/calc?liste=pruefen');
    expect(z.entwuerfe).toContain('liste=entwuerfe');
    expect(z.gesendet).toContain('liste=gesendet');
  });

  it('eine wartende Kalkulation öffnet direkt (Cockpit bis Preis festlegen höchstens 2 Klicks)', () => {
    expect(cockpitZiele(['k1']).preise).toBe('/calc?calc=k1');
  });

  it('ein Hauptknopf: nur «Neue Kalkulation», keine Prioritätsbalken, Ideen eingeklappt', () => {
    const aktionen = quelle.slice(quelle.indexOf('const aktionen'), quelle.indexOf('const preisWartend'));
    expect((aktionen.match(/<button/g) ?? []).length).toBe(1);
    expect(aktionen).toContain('Neue Kalkulation');
    expect(quelle).not.toContain('Strichbalken');
    expect(quelle).toMatch(/<details[^>]*aria-label="Ideen"/);
    expect(quelle.indexOf('Grösstes Potenzial')).toBeGreaterThan(quelle.indexOf('aria-label="Ideen"'));
    // Höchstens drei Kennzahlen.
    const k = quelle.slice(quelle.indexOf('kennzahlen={['), quelle.indexOf(']}', quelle.indexOf('kennzahlen={[')));
    expect((k.match(/titel:/g) ?? []).length).toBe(3);
  });
});

describe('Cockpit, Gegenprüfung', () => {
  it('die Zahl der Anrufe steht nur in der Kennzahl, nicht nochmals beim Abschnitt', () => {
    expect(quelle).not.toMatch(/titel="Anrufen" zahl=/);
  });
});
