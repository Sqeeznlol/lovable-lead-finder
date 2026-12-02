import { describe, expect, it } from 'vitest';
import { BZO, bzoAbgleich, bzoFuer, bzoHoechstens, bzoZone } from '@/lib/bzo';

/**
 * Julian, 2. Dezember: «auch die BZO lesen und dann verstehen», «achte, dass
 * überall andere BZO ist», «damit Tim auch sieht, von wo was und BZO
 * eingelesen ist». Eingetragen ist nur, was im rechtskräftigen Erlass
 * gelesen ist; dieser Test hält es gegen den Zonenplan des Kantons.
 */
describe('Bauordnungen', () => {
  // Die zwölf Wohnzonen von Kloten, wie der Zonenplan des Kantons sie am 2. Dezember 2026 führt
  // (maps.zh.ch, alle 239 Zonenflächen der Gemeinde ausgezählt): Kürzel, Ausnützung in Prozent,
  // Voll-, Dach- und Untergeschosse. Alle rechtskräftig.
  const KANTON: [string, number, number, number, number][] = [
    ['L2', 33, 2, 1, 1], ['W2a', 40, 2, 2, 1], ['W2b', 50, 2, 2, 1], ['W2c', 50, 2, 0, 1], ['W3', 65, 3, 2, 1], ['W4', 100, 4, 1, 1], ['W5', 120, 5, 1, 1],
    ['WG2a', 40, 2, 2, 1], ['WG2b', 50, 2, 2, 1], ['WG3', 65, 3, 2, 1], ['WG4', 100, 4, 1, 2], ['WG5', 120, 5, 1, 2],
  ];
  const kloten = bzoFuer('ZH', 'Kloten')!;

  it('Kloten: jede Wohnzone der Bauordnung stimmt mit dem Zonenplan des Kantons überein', () => {
    expect(Object.keys(kloten.zonen).sort()).toEqual(KANTON.map(z => z[0]).sort());
    for (const [kuerzel, az, vg, dg, ug] of KANTON) {
      const z = bzoZone(kloten, kuerzel)!;
      expect(bzoAbgleich(z, { az: az / 100, vollgeschosse: vg, dachgeschosse: dg, untergeschosse: ug }), kuerzel).toEqual([]);
    }
    // Eine Abweichung steht da, mit beiden Zahlen.
    expect(bzoAbgleich(bzoZone(kloten, 'W4')!, { az: 0.9, vollgeschosse: 4, dachgeschosse: 1, untergeschosse: 1 })).toEqual(['Ausnützung: Zonenplan 90 %, Bauordnung 100 %']);
  });

  it('Kloten: Boni nach Art. 19, 22, 23 und 39 bis 41 der Bauordnung vom 15. Juni 2013', () => {
    expect(kloten.titel).toBe('Bau- und Zonenordnung der Stadt Kloten vom 15. Juni 2013');
    expect(kloten.stand).toBe('2. Februar 2019');
    // Familienbonus in allen Wohnzonen ausser L2; Gewerbebonus nur in WG; Arealbonus überall, ab 3 000 m².
    expect(Object.entries(kloten.zonen).filter(([, z]) => z.familie === 0).map(([k]) => k)).toEqual(['L2']);
    expect(Object.entries(kloten.zonen).filter(([, z]) => z.gewerbe > 0).map(([k, z]) => `${k} ${z.gewerbe * 100}`)).toEqual(['WG2a 20', 'WG2b 20', 'WG3 20', 'WG4 10', 'WG5 10']);
    expect(Object.values(kloten.zonen).every(z => z.areal === 0.1 && z.attika === 1)).toBe(true);
    expect(kloten.arealMin).toBe(3000);
  });

  it('Dach- und Untergeschoss zählen nicht zur Ausnützung: die Obergrenze der Geschossfläche', () => {
    // W4, 1 000 m², mit 10 % Bonus: 1 100 m² auf 4 Vollgeschosse, also 275 m² je Geschoss; dazu Attika und Untergeschoss.
    const h = bzoHoechstens(1000, bzoZone(kloten, 'W4')!, 0.1, 0.77);
    expect(h.geschosse).toBe(6);
    expect(h.gf).toBeCloseTo(1650, 6);
    expect(h.hnf).toBeCloseTo(1270.5, 6);
    // W2c erlaubt kein anrechenbares Dachgeschoss, aber ein Attikageschoss.
    expect(bzoHoechstens(1000, bzoZone(kloten, 'W2c')!, 0, 0.77).geschosse).toBe(4);
    // Die Studien an der Dietlikerstrasse (1 572 m², W4, mit Familienbonus) kamen auf 1 895 bis 2 058 m²: die Obergrenze liegt bei 1 997 m².
    expect(Math.round(bzoHoechstens(1572, bzoZone(kloten, 'W4')!, 0.1, 0.77).hnf)).toBe(1997);
  });

  it('eingetragen ist nur, was gelesen ist: mit Erlass, Stand, Datum und amtlicher Adresse', () => {
    for (const [schluessel, b] of Object.entries(BZO)) {
      expect(schluessel).toBe(`${b.kanton}:${b.gemeinde.toLowerCase()}`);
      expect(b.titel.length, schluessel).toBeGreaterThan(20);
      expect(b.stand, schluessel).toMatch(/\d{4}$/);
      expect(b.gelesen, schluessel).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      // Zürcher Bauordnungen kommen aus dem ÖREB-Kataster: dort steht, welche Fassung gilt.
      if (b.kanton === 'ZH') expect(b.url, schluessel).toMatch(/^https:\/\/oerebdocs\.zh\.ch\/getDoc\?docid=\d+$/);
      expect(b.artikel.grundmasse, schluessel).toMatch(/^Art\. \d+/);
      for (const z of Object.values(b.zonen)) {
        if (z.familie > 0) expect(b.artikel.familie && b.familieBedingung, schluessel).toBeTruthy();
        if (z.areal > 0) expect(b.artikel.areal && b.arealMin, schluessel).toBeTruthy();
        if (z.gewerbe > 0) expect(b.artikel.gewerbe && b.gewerbeBedingung, schluessel).toBeTruthy();
      }
    }
  });

  it('jede Gemeinde hat ihre eigene Bauordnung: ohne Eintrag gibt es keine', () => {
    expect(bzoFuer('ZH', 'kloten')).toBe(kloten);
    expect(bzoFuer('ZH', 'Opfikon')).toBeNull();
    // Gleicher Name in einem anderen Kanton ist eine andere Gemeinde.
    expect(bzoFuer('AG', 'Kloten')).toBeNull();
    expect(bzoFuer(null, 'Kloten')).toBeNull();
    expect(bzoZone(kloten, 'W9')).toBeNull();
  });
});
