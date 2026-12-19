import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ALLE_ZIELE, HAUPTREITER, MEHR_ZIELE, TABS, UNTERANSICHT, eintragVon, hauptVon, zielVon } from '@/lib/navigation';

/**
 * Der rote Faden, Paket 1 (docs/roter-faden.md): fünf Hauptreiter, jeder
 * Bereich genau einmal, «Mehr» ohne Doppel, jeder Bereich mit höchstens
 * zwei Tipps erreichbar.
 */
describe('Navigation mit fünf Hauptreitern', () => {
  const index = readFileSync('src/pages/Index.tsx', 'utf8');

  it('genau fünf Hauptreiter in der Reihenfolge des Wegs', () => {
    expect(HAUPTREITER.map(h => h.label)).toEqual(['Cockpit', 'Finden', 'Rechnen', 'Leads', 'Mehr']);
  });

  it('jeder Bereich steht genau einmal und keiner fehlt', () => {
    const ids = ALLE_ZIELE.map(z => z.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect([...ids, ...Object.keys(UNTERANSICHT)].sort()).toEqual([...TABS].sort());
  });

  it('Karte und 3D-Karte sind ein Eintrag mit Umschalter', () => {
    expect(ALLE_ZIELE.map(z => z.label)).not.toContain('3D-Karte');
    expect(eintragVon('karte3d')).toBe('karte');
    expect(index).toContain('<KartenUmschalter');
  });

  it('«Mehr» zeigt kein Ziel, das unten schon steht', () => {
    const unten = HAUPTREITER.filter(h => h.id !== 'mehr').flatMap(h => h.eintraege.map(e => e.id));
    for (const z of MEHR_ZIELE) expect(unten).not.toContain(z.id);
    // Das Blatt baut nur aus MEHR_ZIELE, nicht mehr aus allen Gruppen.
    expect(index).toContain('{MEHR_ZIELE.map(mitSymbol).map(t => (');
    expect(index).not.toMatch(/\bgruppen\.map\(/);
  });

  it('unten auf dem Handy genau die fünf Felder', () => {
    const unten = index.match(/aria-label="Hauptreiter">\s*<div className="([^"]*)">\s*\{HAUPTREITER\.map/);
    expect(unten).not.toBeNull();
    expect(unten![1]).toContain('grid-cols-5');
    expect(index).not.toContain('grid-cols-6');
  });

  it('die Gruppen des Plans', () => {
    const von = (id: string) => hauptVon(id as never).id;
    for (const t of ['karte', 'karte3d', 'wunsch', 'gelegenheiten', 'leadlisten', 'baugesuche']) expect(von(t)).toBe('finden');
    expect(von('calc')).toBe('rechnen');
    expect(von('auitekt')).toBe('rechnen');
    for (const t of ['auswertung', 'zentrale', 'admin', 'kalender']) expect(von(t)).toBe('mehr');
  });

  it('jeder Bereich mit höchstens zwei Tipps: Hauptreiter, dann Unterreiter oder Blatt', () => {
    for (const z of ALLE_ZIELE) {
      const h = hauptVon(z.id);
      const klicks = h.eintraege.length === 1 ? 1 : zielVon(h) === z.id ? 1 : 2;
      expect(klicks).toBeLessThanOrEqual(2);
    }
    // Ein Hauptreiter mit mehreren Bereichen zeigt sie oben als Unterreiter.
    expect(index).toContain('haupt.eintraege.length > 1 && <Unterreiter');
  });

  it('ein Hauptreiter führt dorthin zurück, wo man zuletzt war', () => {
    const finden = HAUPTREITER.find(h => h.id === 'finden')!;
    expect(zielVon(finden)).toBe('suche');
    expect(zielVon(finden, { finden: 'karte' })).toBe('karte');
    expect(zielVon(finden, { finden: 'calc' })).toBe('suche');
  });

  it('«Neue Kalkulation» im Kopf nur unter «Rechnen»', () => {
    expect(index.match(/\/> Neue Kalkulation/g)).toHaveLength(1);
    expect(index).toMatch(/haupt\.id === 'rechnen' && <button[^>]*onClick=\{\(\) => gehe\('calc'\)\}/);
  });

  it('die Leiste am Computer zeigt ab 1280 px Text', () => {
    expect(index).toMatch(/<aside className="[^"]*xl:w-60/);
    expect(index).toContain('hidden min-w-0 truncate text-sm font-medium xl:inline');
  });
});
