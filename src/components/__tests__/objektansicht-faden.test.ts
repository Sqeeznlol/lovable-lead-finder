import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { merkmalGruppen } from '@/components/PropertyDetailDialog';

// Paket 9 aus docs/roter-faden.md: Knopfreihe kurz, fremde Links eingeklappt,
// Merkmale in zwei Gruppen, HNF und Reserve nur bei der Machbarkeit.
const t = readFileSync('src/components/PropertyDetailDialog.tsx', 'utf8');
const zahl = (v: number | null | undefined, e = '') => (v ? `${Math.round(v).toLocaleString('de-CH')}${e}` : '–');

describe('Objektansicht nach dem roten Faden', () => {
  it('Knopfreihe in der Reihenfolge Kalkulieren, Auitekt, 3D, Karte, Anrufen', () => {
    const reihe = t.slice(t.indexOf('data-teil="knopfreihe"'), t.indexOf('data-teil="weitere-quellen"'));
    const pos = ['Kaufpreis kalkulieren', '>Auitekt</button>', ' 3D</button>', ' Karte</button>', 'telLink(data.owner_phone)']
      .map(x => reihe.indexOf(x));
    expect(pos.every(p => p >= 0)).toBe(true);
    expect([...pos].sort((a, b) => a - b)).toEqual(pos);
    for (const fremd of ['Maps</a>', 'Satellit</a>', 'GIS</a>', 'Kataster</a>', 'Grundbuch</a>', 'Tel.search</a>']) {
      expect(reihe).not.toContain(fremd);
    }
  });

  it('fremde Quellen stehen eingeklappt unter «Weitere Quellen», mit Tippfläche ab 44 px', () => {
    const quellen = t.slice(t.indexOf('data-teil="weitere-quellen"'));
    expect(t).toMatch(/<details className="group" data-teil="weitere-quellen">/);
    expect(quellen).toMatch(/<summary className="[^"]*min-h-11/);
    for (const fremd of ['Maps</a>', 'Satellit</a>', 'GIS</a>', 'Kataster</a>', 'Grundbuch</a>', 'Tel.search</a>']) {
      expect(quellen).toContain(fremd);
    }
  });

  it('Merkmale in zwei Gruppen mit je höchstens sechs Feldern, ohne HNF und Reserve', () => {
    const data = {
      zone: 'W2', area: 812, gebaeudeflaeche: 140, kategorie: 'Einfamilienhaus', baujahr: 1965,
      geschosse: 2, wohnungen: 1, hnf_schaetzung: 300, hnf_delta: 120,
    } as never;
    const gruppen = merkmalGruppen(data, undefined, undefined, zahl);
    expect(gruppen.map(g => g.titel)).toEqual(['Grundstück', 'Gebäude']);
    for (const g of gruppen) expect(g.felder.length).toBeLessThanOrEqual(6);
    const titel = gruppen.flatMap(g => g.felder.map(([x]) => x));
    expect(titel).not.toContain('HNF geschätzt');
    expect(titel).not.toContain('Reserve HNF');
    // Jede Angabe genau einmal.
    expect(new Set(titel).size).toBe(titel.length);
    // HNF und Reserve gehen nicht verloren: eingeklappt bei der Machbarkeit.
    expect(t.indexOf('data-teil="gespeicherte-schaetzung"')).toBeLessThan(t.indexOf('<Machbarkeit parzelle={data} />'));
    expect(t.match(/HNF geschätzt/g)).toHaveLength(1);
  });

  it('leere Angaben fallen weg, eine leere Gruppe auch', () => {
    const gruppen = merkmalGruppen({ zone: 'W2' } as never, undefined, undefined, zahl);
    expect(gruppen).toEqual([{ titel: 'Grundstück', felder: [['Zone', 'W2']] }]);
  });
});
