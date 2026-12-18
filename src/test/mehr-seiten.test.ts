import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Paket 11 des roten Fadens: jede Mehr-Seite steht in <Seite>, auf dem
// Handy keine Tabelle ohne Liste daneben, keine Tippfläche unter 44 px.
const lies = (d: string) => readFileSync(resolve(__dirname, '..', d), 'utf8');

const SEITEN = {
  Admin: 'components/Admin.tsx',
  Zentrale: 'components/Zentrale.tsx',
  Auswertung: 'components/Auswertung.tsx',
  ParzellenNachWunsch: 'components/ParzellenNachWunsch.tsx',
};
const TEILE = ['AdminSettings', 'Teams', 'Protokoll', 'Anmeldungen'].map(n => `components/${n}.tsx`);

describe('Mehr-Seiten', () => {
  it.each(Object.entries(SEITEN))('%s nutzt <Seite>', (_n, d) => {
    expect(lies(d)).toMatch(/<Seite\b/);
  });

  it('der Reiter Admin zeigt die Seite Admin mit allen Teilen', () => {
    const index = lies('pages/Index.tsx');
    expect(index).toMatch(/<Admin \/>/);
    const admin = lies('components/Admin.tsx');
    for (const t of ['Anmeldungen', 'Teams', 'AblaufPersonen', 'AdminSettings', 'Protokoll']) expect(admin).toContain(`<${t} />`);
  });

  it.each([...Object.values(SEITEN), ...TEILE])('%s: keine Tippfläche unter h-11', d => {
    expect(lies(d)).not.toMatch(/<(button|input|select)[^>]*className="[^"]*\bh-(8|9|10)\b/);
    expect(lies(d)).not.toMatch(/\bklein\b className/);
  });

  it.each([...Object.values(SEITEN), ...TEILE])('%s: jede Tabelle ist auf dem Handy verborgen', d => {
    const s = lies(d);
    const tabellen = s.match(/<table[^>]*>/g) ?? [];
    for (const t of tabellen) {
      const davor = s.slice(Math.max(0, s.indexOf(t) - 80), s.indexOf(t) + t.length);
      expect(davor, t).toMatch(/hidden[^"]*sm:(block|table)/);
    }
  });

  it('kein min-w über 320 px', () => {
    for (const d of [...Object.values(SEITEN), ...TEILE]) {
      for (const m of lies(d).matchAll(/min-w-\[(\d+)px\]/g)) expect(Number(m[1]), d).toBeLessThanOrEqual(320);
    }
  });
});

describe('Protokoll auf dem Handy', () => {
  it('die Liste zeigt jede Zahl der Tabelle, auch die Schritte', () => {
    const s = lies('components/Protokoll.tsx');
    const liste = s.slice(s.indexOf('sm:hidden'), s.indexOf('<table'));
    for (const f of ['t.von', 't.bis', 't.minuten', 't.abfragen', 't.eintraege', 't.email']) expect(liste).toContain(f);
  });
});
