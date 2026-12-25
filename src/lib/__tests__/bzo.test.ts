import { describe, expect, it } from 'vitest';
import { BZO, bmzNachKanton, bzoAbgleich, bzoArealMin, bzoFuer, bzoHoechstens, bzoZone } from '@/lib/bzo';
import { bewerten, CALC_ANNAHMEN, type CalcEingabe } from '@/lib/calc';
import type { ZonenRegeln } from '@/lib/machbarkeit';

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

  it('jede Zone jeder eingelesenen Gemeinde rechnet, auch ohne Höhe in Metern (Uster stürzte ab, 25. Dezember)', () => {
    for (const b of Object.values(BZO)) for (const [abkuerzung, z] of Object.entries(b.zonen)) {
      const zone = { bezeichnung: 'Wohnzone', abkuerzung, gemeinde: b.gemeinde, az: z.az, bmz: z.bmz ?? null, uez: null,
        vollgeschosse: z.vollgeschosse, dachgeschosse: z.dachgeschosse, untergeschosse: z.untergeschosse, hoehe: null, firsthoehe: null, quelle: 'kanton' } as unknown as ZonenRegeln;
      const o = bewerten({ grundlage: { flaeche: 900, bebaubarM2: null, zone, gebaeude: [], registerVollstaendig: true },
        annahmen: CALC_ANNAHMEN, kanton: 'ZH', hand: {}, jahr: 2026, umfeld: { gemeinde: b.gemeinde } }).bauordnung!;
      expect(o.eingelesen, `${b.gemeinde} ${abkuerzung}`).toBe(true);
      expect(JSON.stringify(o), `${b.gemeinde} ${abkuerzung}`).not.toMatch(/null m|NaN|undefined/);
      if (z.gebaeudehoehe == null) expect(o.masse!.find(m => m.titel === 'Gebäudehöhe')?.wert).toBe('keine Zahl in der Bauordnung');
    }
  });

  it('eingetragen ist nur, was gelesen ist: mit Erlass, Stand, Datum und amtlicher Adresse', () => {
    for (const [schluessel, b] of Object.entries(BZO)) {
      expect(schluessel).toBe(`${b.kanton}:${b.gemeinde.toLowerCase()}`);
      expect(b.titel.length, schluessel).toBeGreaterThan(20);
      expect(b.stand, schluessel).toMatch(/\d{4}$/);
      expect(b.gelesen, schluessel).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      // Zürcher Bauordnungen kommen aus dem ÖREB-Kataster: dort steht, welche Fassung gilt.
      if (b.kanton === 'ZH') expect(b.url, schluessel).toMatch(/^https:\/\/oerebdocs\.zh\.ch\/getDoc\?docid=\d+$/);
      expect(b.artikel.grundmasse, schluessel).toMatch(/^(Art|Ziff)\. \d+/);
      for (const z of Object.values(b.zonen)) {
        if (z.familie > 0) expect(b.artikel.familie && b.familieBedingung, schluessel).toBeTruthy();
        if (z.areal > 0) expect(b.artikel.areal && bzoArealMin(b, z), schluessel).toBeTruthy();
        // Jede Zone rechnet mit einer Ziffer: Ausnützung oder Baumasse.
        expect(z.az ?? z.bmz, schluessel).toBeGreaterThan(0);
        if (z.gewerbe > 0) expect(b.artikel.gewerbe && b.gewerbeBedingung, schluessel).toBeTruthy();
      }
    }
  });

  // 10. Dezember, Julian zur Alten Winterthurerstrasse 5 (Parzelle 374, WG 3.0A): «warum nicht eingelesen die BZO?».
  // Die Wohn- und Wohn-Gewerbezonen von Bülach, wie der Zonenplan des Kantons sie am 10. Dezember 2026 führt
  // (maps.zh.ch, alle Zonenflächen der Gemeinde ausgezählt): Kürzel, Baumassenziffer, Gebäudehöhe bzw. Gesamthöhe.
  const BUELACH: [string, number, number][] = [
    ['W 1.3', 1.3, 4.5], ['W 1.6', 1.6, 7.5], ['W 1.9', 1.9, 7.5], ['W 2.2', 2.2, 7.5], ['W 3.0', 3.0, 10.5],
    ['WG 2.2', 2.2, 7.5], ['WG 3.0A', 3.0, 10.5], ['WG 3.0B', 3.0, 10.5], ['WG 4.0', 4.0, 13.5],
  ];
  const buelach = bzoFuer('ZH', 'Bülach')!;

  it('Bülach: jede Wohnzone der Bauordnung stimmt mit dem Zonenplan des Kantons überein', () => {
    expect(buelach.url).toBe('https://oerebdocs.zh.ch/getDoc?docid=6576');
    expect(Object.keys(buelach.zonen).sort()).toEqual(BUELACH.map(z => z[0]).sort());
    for (const [kuerzel, bmz, hoehe] of BUELACH) {
      const z = bzoZone(buelach, kuerzel)!;
      expect(z.az, kuerzel).toBeNull();
      expect(z.vollgeschosse, kuerzel).toBeNull();
      expect(bzoAbgleich(z, { bmz, hoehe }), kuerzel).toEqual([]);
    }
    expect(bzoAbgleich(bzoZone(buelach, 'WG 3.0A')!, { bmz: 2.2, hoehe: 10.5 })).toEqual(['Baumassenziffer: Zonenplan 2.2 m³/m², Bauordnung 3 m³/m²']);
  });

  it('Bülach: kein Familienbonus, Arealüberbauung +10 % Baumasse ab 3 000 oder 5 000 m², in manchen Zonen gar nicht (Art. 13)', () => {
    expect(Object.values(buelach.zonen).every(z => z.familie === 0 && z.gewerbe === 0)).toBe(true);
    const areal = Object.entries(buelach.zonen).map(([k, z]) => `${k} ${z.areal > 0 ? bzoArealMin(buelach, z) : '-'}`);
    expect(areal).toEqual(['W 1.3 -', 'W 1.6 3000', 'W 1.9 3000', 'W 2.2 3000', 'W 3.0 5000', 'WG 2.2 5000', 'WG 3.0A 5000', 'WG 3.0B -', 'WG 4.0 -']);
    // Ohne Ausnützung und Vollgeschosse gibt es keine Stufen über der Formel.
    expect(bzoHoechstens(538, bzoZone(buelach, 'WG 3.0A')!, 0, 0.77)).toBeNull();
  });

  it('Bülach in CALC: Parzelle 374 bekommt keinen Bonus, die Tafel nennt Baumasse und Höhen', () => {
    const wg3: ZonenRegeln = { bezeichnung: 'Wohn- und Gewerbezone', abkuerzung: 'WG 3.0A', gemeinde: 'Bülach', az: null, bmz: 3, uez: null,
      vollgeschosse: null, dachgeschosse: null, untergeschosse: null, hoehe: 10.5, hoeheArt: 'Gebäudehöhe', firsthoehe: 7, wohnanteilMin: null, rechtsstatus: 'inKraft', dokument: null, quelle: 'kanton', bauzone: true };
    const e: CalcEingabe = { grundlage: { flaeche: 538, bebaubarM2: null, zone: wg3, gebaeude: [], registerVollstaendig: true },
      annahmen: CALC_ANNAHMEN, kanton: 'ZH', hand: {}, jahr: 2026, umfeld: { gemeinde: 'Bülach' } };
    const b = bewerten(e), o = b.bauordnung!;
    expect(o.eingelesen).toBe(true);
    expect(o.masse).toEqual([
      { titel: 'Baumassenziffer, Hauptgebäude', wert: '3 m³/m²' }, { titel: 'Vollgeschosse', wert: 'frei im Rahmen der Höhen' },
      { titel: 'Gebäudehöhe', wert: '10.5 m' }, { titel: 'Firsthöhe', wert: '7 m' }, { titel: 'Freiflächenziffer, mindestens', wert: '25 %' },
    ]);
    expect(o.boni).toEqual([expect.objectContaining({ titel: 'Arealüberbauung', stand: 'nicht', bedingung: "ab 5'000 m² Arealfläche" })]);
    expect(o.abweichungen).toEqual([]);
    // Beides steht da (Julian, 10. Dezember: «beides machen»): CALC mit 3.2 m Geschosshöhe, gerechnet, und das Modell
    // des Kantons. 538 × 3 = 1 614 m³. Kleinste Grundfläche: 1 614 ÷ (3.3 × 3 + 0.71 × 3.3) = 131.8 m², davon 85 % je
    // Vollgeschoss und 65 % im Attika = 421.9 m². Grösste: 1 614 ÷ (2.7 × 3 + 0.29 × 2.7) = 181.7 m², davon 85 % je
    // Vollgeschoss und 15 % im Attika = 490.6 m². So paart das Dokument (Kap. 9.1), nicht 0.29 mit beiden Attika-Anteilen.
    const k = bmzNachKanton(1614, 10.5);
    expect(k.vollgeschosse).toBe(3);
    expect(k.von).toBeCloseTo(1614 / (3.3 * 3 + 0.71 * 3.3) * (0.85 * 3 + 0.65), 6);
    expect(k.bis).toBeCloseTo(1614 / (2.7 * 3 + 0.29 * 2.7) * (0.85 * 3 + 0.15), 6);
    expect(Math.round(k.von)).toBe(422);
    expect(Math.round(k.bis)).toBe(491);
    expect(o.stufen.map(x => [x.titel, Math.round(x.hnf), x.bis != null ? Math.round(x.bis) : null, !!x.gerechnet])).toEqual([
      ['Baumasse ÷ Geschosshöhe', 388, null, true], ['Modell des Kantons', Math.round(k.von * 0.77), Math.round(k.bis * 0.77), false],
    ]);
    // Mit Nachbarn auf 3 500 m² zählt die Arealüberbauung nicht: WG 3.0A verlangt 5 000 m², die Annahme von 3 000 gilt hier nicht.
    const n = { egrid: 'CH000000000375', nummer: '375', flaeche: 3000, zone: wg3, gebaeude: [] };
    expect(bewerten({ ...e, nachbarn: [n] }).zusammen!.bonus).toBe(0);
    expect(bewerten({ ...e, nachbarn: [{ ...n, flaeche: 4500 }] }).zusammen!.bonus).toBe(0.1);
  });

  // 15. Dezember, Julian zur Kehlhofstrasse 22: «lies die BZO Maur ein». Die Wohnzonen von Maur, wie der Zonenplan des
  // Kantons sie am 15. Dezember 2026 führt (maps.zh.ch, alle 180 Zonenflächen der Gemeinde ausgezählt).
  it('Maur: jede Wohnzone stimmt mit dem Zonenplan des Kantons überein, Areal ab 4 000 m², nicht in W1', () => {
    const maur = bzoFuer('ZH', 'Maur')!;
    expect(maur.url).toBe('https://oerebdocs.zh.ch/getDoc?docid=7860');
    const KANTON_MAUR: [string, number, number, number, number][] = [
      ['W1/25', 25, 1, 1, 1], ['W2/35', 35, 2, 1, 1], ['W2/45', 45, 2, 2, 1], ['W3/60', 60, 3, 2, 1], ['WG2/45', 45, 2, 2, 1], ['WG3/60', 60, 3, 2, 1],
    ];
    expect(Object.keys(maur.zonen).sort()).toEqual(KANTON_MAUR.map(z => z[0]).sort());
    for (const [k, az, vg, dg, ug] of KANTON_MAUR) expect(bzoAbgleich(bzoZone(maur, k)!, { az: az / 100, vollgeschosse: vg, dachgeschosse: dg, untergeschosse: ug }), k).toEqual([]);
    expect(Object.values(maur.zonen).every(z => z.familie === 0 && z.gewerbe === 0)).toBe(true);
    expect(Object.entries(maur.zonen).filter(([, z]) => z.areal > 0).map(([k]) => k)).toEqual(['W2/35', 'W2/45', 'W3/60', 'WG2/45', 'WG3/60']);
    expect(bzoArealMin(maur, bzoZone(maur, 'WG2/45'))).toBe(4000);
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
