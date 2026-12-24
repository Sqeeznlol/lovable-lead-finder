import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { chf, preiseOben, preisZeilen, wohnbauland, type Preise } from '../preise';
import { MARKEN, WERT_MARKEN } from '../check-marken';

const daten = JSON.parse(readFileSync('public/preise.json', 'utf8')) as Preise;

describe('Preise je Gemeinde', () => {
  it('stimmen mit der amtlichen Datei überein (Uster 2025, am 15. November nachgesehen)', () => {
    const u = daten.gemeinden['198'];
    expect(u.name).toBe('Uster');
    expect(u.efh).toMatchObject({ m: 1630000, n: 47, z: '2025' });
    expect(u.stwe).toMatchObject({ m: 1100000, n: 123 });
    // Einfamilienhäuser kosten in Zürich mehr als Wohnungen; sonst sind die Dateien vertauscht.
    expect(daten.gemeinden['261'].efh!.m).toBeGreaterThan(daten.gemeinden['261'].stwe!.m);
  });
  it('nur ZH und BL, nur deutschsprachig', () => {
    expect(new Set(Object.values(daten.gemeinden).map(g => g.k))).toEqual(new Set(['ZH', 'BL']));
  });
  it('zeigt Median, Spanne, Fallzahl und den Boden als Richtwert', () => {
    expect(chf(1630000)).toBe('1.63 Mio.');
    expect(chf(825500)).toBe("826'000");
    const z = preisZeilen(daten.gemeinden['198'], 600);
    expect(z.map(x => x.titel)).toEqual(['Einfamilienhaus', 'Eigentums­wohnung', 'Bauland', 'Ihr Boden']);
    expect(z[0].zusatz).toBe('Median, mittlere Hälfte 1.41 Mio. bis 1.83 Mio. · 47 Verkäufe 2025');
    expect(z[3].wert).toBe('rund CHF 1.71 Mio.');
    expect(z[3].zusatz).toContain('keine Schätzung');
  });
  it('ohne Daten nichts, ohne Fläche kein Boden', () => {
    expect(preisZeilen(undefined, 600)).toEqual([]);
    expect(preisZeilen(daten.gemeinden['198'], null).map(x => x.titel)).not.toContain('Ihr Boden');
  });
});

describe('Wert-Seiten: Preise gleich unter den vier Zahlen (24. Dezember)', () => {
  const uster = preisZeilen(daten.gemeinden['198'], 600);
  it('jede Marke, deren Titel nach dem Wert fragt, gehört dazu', () => {
    const fragt = MARKEN.filter(m => /\bwert\b|Wert-Check/.test(m.titel)).map(m => m.id).sort();
    expect(fragt).toEqual([...WERT_MARKEN].sort());
  });
  it('Haus zeigt Haus und Boden, Land zeigt Boden und Bauland; keine Zahl doppelt', () => {
    expect(preiseOben(uster, true).oben.map(z => z.titel)).toEqual(['Einfamilienhaus', 'Ihr Boden, rund']);
    expect(preiseOben(uster, false).oben.map(z => z.titel)).toEqual(['Ihr Boden, rund', 'Bauland pro m²']);
    expect(preiseOben(uster, false).oben.map(z => z.wert)).toEqual(['CHF 1.71 Mio.', `CHF ${Math.round(daten.gemeinden['198'].land!.m).toLocaleString('de-CH')}`]);
    for (const haus of [true, false]) {
      const { oben, unten } = preiseOben(uster, haus);
      expect(oben.length + unten.length).toBe(uster.length);
      expect(unten.some(z => oben.some(o => o.titel.startsWith(z.titel)))).toBe(false);
      expect(oben.find(z => z.titel.startsWith('Ihr Boden'))?.zusatz).toBe('600 m² zum Baulandpreis der Gemeinde');
    }
    expect(preiseOben([], true)).toEqual({ oben: [], unten: [] });
  });
  it('Mehrfamilienhaus: Boden und Wohnung statt Einfamilienhaus', () => {
    const { oben, unten } = preiseOben(uster, true, true);
    expect(oben.map(z => z.titel.replace(/\u00ad/g, ''))).toEqual(['Ihr Boden, rund', 'Eigentumswohnung']);
    expect(unten.map(z => z.titel)).toEqual(['Einfamilienhaus', 'Bauland']);
  });
  it('Baulandpreis mal Fläche nur, wo gewohnt werden darf', () => {
    for (const z of ['Wohnzonen', 'Mischzonen', 'Zentrumszonen']) expect(wohnbauland(z)).toBe(true);
    for (const z of ['Zonen für öffentliche Nutzungen', 'Arbeitszonen', 'Verkehrszonen innerhalb der Bauzonen', null]) expect(wohnbauland(z)).toBe(false);
  });
  it('steht auf der Seite zwischen den vier Zahlen und dem nächsten Schritt', () => {
    const seite = readFileSync('src/pages/Check.tsx', 'utf8');
    expect(seite.indexOf('tafel kurz')).toBeLessThan(seite.indexOf('tafel preis-tafel'));
    expect(seite.lastIndexOf('tafel preis-tafel')).toBeLessThan(seite.indexOf('className={`tafel wegweiser'));
  });
});
