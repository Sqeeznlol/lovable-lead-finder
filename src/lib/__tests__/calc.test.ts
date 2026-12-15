import { describe, expect, it } from 'vitest';
import { vi } from 'vitest';
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
import { baukostenNachErloes, bestandSumme, bewerten, CALC_ANNAHMEN, TOPLAGE, flaechenAnteil, hangZuschlag, kleinZuschlag, hnfPraxis, median, mieteStatistik, nachbarArt, zoneMitHand, zuerichKm, zuerichZuschlag, type CalcEingabe } from '@/lib/calc';
import { angebotEntwurf, betrag, uhr } from '@/lib/calc-ablauf';
import { gebaeudeAusRegister } from '@/lib/calc-daten';
import { REGISTER_MFH_2019 } from './register-beispiel';
import type { Gebaeude, ZonenRegeln } from '@/lib/machbarkeit';

/**
 * CALC YOU LATER rechnet zwei Bewertungen und empfiehlt einen Preis.
 * Die Zahlen hier sind von Hand nachgerechnet: stimmt eine nicht mehr,
 * hat sich die Rechnung geändert, nicht nur ihr Wortlaut.
 */
const zone: ZonenRegeln = {
  bezeichnung: 'Wohnzone 2', abkuerzung: 'W2', gemeinde: 'Muster', az: 0.6, bmz: null, uez: null, vollgeschosse: 2, dachgeschosse: 1,
  untergeschosse: null, hoehe: null, hoeheArt: null, wohnanteilMin: null, rechtsstatus: 'inKraft', dokument: null, quelle: 'kanton',
};
// Die Rechenwege hier sind ohne den Zuschlag für kleine Projekte von Hand
// nachgerechnet; er hat seine eigenen Tests (YOMORI, weiter unten).
const leer: CalcEingabe = {
  grundlage: { flaeche: 1000, bebaubarM2: 500, zone, gebaeude: [], registerVollstaendig: true },
  annahmen: { ...CALC_ANNAHMEN, klein: 0 }, kanton: 'ZH', hand: {}, umfeld: {}, jahr: 2026,
};
const mfh = { grundflaeche: 200, geschosse: 3, baujahr: 1965, wohnungen: 6 };

describe('CALC YOU LATER: Neubau', () => {
  const b = bewerten(leer);

  it('rechnet Fläche, Kubatur, Baukosten, Erlös, Gewinn und Landwert', () => {
    // Ziffer: 0.6 × 1000 = 600 m². Hülle: 500 × 2 = 1000 m². Die Ziffer begrenzt.
    // Dach: 600 ÷ 2 × 0.66 = 198 m². Zusammen 798 m².
    expect(b.neubau!.gf).toBeCloseTo(798, 6);
    expect(b.neubau!.hnf).toBeCloseTo(614.46, 6);
    expect(b.neubau!.kubatur).toBeCloseTo(2553.6, 6);
    expect(b.neubau!.wohnungen).toBe(6);
    // Verkaufspreis 9'500 je m²: unter 15'000, also CHF 6'000 je m² Nutzfläche.
    expect(b.neubau!.baukostenJeM2).toBe(6000);
    expect(b.neubau!.baukosten).toBeCloseTo(3_686_760, 3);
    expect(b.neubau!.abbruch).toBe(0);
    expect(b.neubau!.erloes).toBeCloseTo(5_837_370, 3);
    // Gewinn 20 % des Erlöses.
    expect(b.neubau!.gewinn).toBeCloseTo(1_167_474, 3);
    expect(b.neubau!.landwert).toBeCloseTo(983_136, 3);
    expect(b.neubau!.jeM2).toBeCloseTo(983.136, 3);
    expect(b.neubau!.jeM3).toBeCloseTo(1443.75, 2);
  });

  it('Erlös minus Baukosten, Abbruch und Gewinn ist der Landwert', () => {
    const n = bewerten({ ...leer, grundlage: { ...leer.grundlage, gebaeude: [mfh] } }).neubau!;
    expect(n.abbruch).toBe(150_000);
    expect(n.erloes - n.baukosten - n.abbruch - n.gewinn).toBeCloseTo(n.landwert, 3);
  });

  it('empfiehlt den Wert minus Abschlag, auf 10 000 abgerundet', () => {
    expect(b.massgebend).toBe('neubau');
    expect(b.wert).toBeCloseTo(983_136, 3);
    expect(b.empfehlung).toBe(880_000);
    expect(b.bestand).toBeNull();
    expect(b.chancen).toContain('Unbebaut: kein Abbruch und keine Mieter.');
  });

  it('ohne Zone gibt es keinen Neubauwert und keine Empfehlung', () => {
    const o = bewerten({ ...leer, grundlage: { ...leer.grundlage, zone: null } });
    expect(o.studie.rechenbar).toBe(false);
    expect(o.neubau).toBeNull();
    expect(o.empfehlung).toBeNull();
  });

  it('rechnet mit Ziffer und Geschossen von Hand und sagt das als Risiko', () => {
    const o = bewerten({ ...leer, grundlage: { ...leer.grundlage, zone: null, bebaubarM2: null }, hand: { az: 0.6, vollgeschosse: 2 } });
    expect(o.studie.rechenbar).toBe(true);
    expect(o.neubauMiete).not.toBeNull();
    // Praxisformel mit Attika: 1000 × 0.6 ÷ 2 × 2.66 × 0.77 = 614.46 m² Nutzfläche, 798 m² Geschossfläche.
    expect(o.neubau!.hnf).toBeCloseTo(614.46, 6);
    expect(o.neubau!.gf).toBeCloseTo(798, 6);
    expect(o.risiken.some(r => r.includes('von Hand eingegeben'))).toBe(true);
    expect(o.risiken.some(r => r.includes('Ohne Umriss'))).toBe(true);
  });

  it('eine Eingabe von Hand geht dem Zonenplan vor, der Rest bleibt', () => {
    const z = zoneMitHand(zone, { az: 0.8 })!;
    expect(z.az).toBe(0.8);
    expect(z.vollgeschosse).toBe(2);
    expect(z.quelle).toBe('hand');
    expect(zoneMitHand(zone, {})).toBe(zone);
  });

  it('ein Landwert unter null gibt keine Empfehlung, aber ein Risiko', () => {
    const o = bewerten({ ...leer, annahmen: { ...CALC_ANNAHMEN, erloes: 3000 } });
    expect(o.neubau!.landwert).toBeLessThan(0);
    expect(o.empfehlung).toBeNull();
    expect(o.risiken).toContain('Mit diesen Annahmen bleibt nach Baukosten und Gewinn nichts für das Land.');
  });
});

describe('CALC YOU LATER: Bestand', () => {
  const e: CalcEingabe = { ...leer, grundlage: { ...leer.grundlage, gebaeude: [mfh] } };
  const b = bewerten(e);

  it('macht sich aus dem Fussabdruck ein Bild und rechnet mit der Miete des Kantons', () => {
    // 200 m² × 3 Geschosse = 600 m², davon 77 % vermietbar = 462 m².
    expect(b.bestand!.flaeche).toBeCloseTo(462, 6);
    expect(b.bestand!.flaecheArt).toBe('fussabdruck');
    // Kanton Zürich, Baujahre 1961 bis 1970: CHF 20.20 je m² und Monat (BFS 2024).
    expect(b.bestand!.mieteHeute).toBe(20.2);
    expect(b.bestand!.mieteArt).toBe('statistik');
    expect(b.bestand!.ertragHeute).toBeCloseTo(111_988.8, 3);
    expect(b.bestand!.wert).toBeCloseTo(2_799_720, 2);
    expect(b.risiken.some(r => r.includes('Mieterspiegel verlangen'))).toBe(true);
    expect(b.risiken).toContain('6 Wohnungen im Haus: Kündigungen und Erstreckungen brauchen Zeit.');
  });

  it('die höchste der drei Bewertungen bestimmt die Empfehlung', () => {
    // Land: 983 136 minus 150 000 Abbruch (600 m² × 250) = 833 136; das Haus ist mehr wert.
    expect(b.neubau!.landwert).toBeCloseTo(833_136, 3);
    expect(b.massgebend).toBe('bestand');
    expect(b.empfehlung).toBe(2_510_000);
    expect(b.risiken.some(r => r.includes('ein Abbruch lohnt sich nicht'))).toBe(true);
  });

  it('der Mietertrag laut Mieterspiegel geht jeder Annahme vor', () => {
    // Den Flächenwert (Tim, 20. November) gibt es nur in der Stadt Zürich; hier zählt die Miete.
    const o = bewerten({ ...e, hand: { mietertragJahr: 20_000 } });
    expect(o.bestand!.wertFlaeche).toBeNull();
    expect(o.bestand!.mieteArt).toBe('ertrag');
    expect(o.bestand!.wert).toBe(500_000);
    expect(o.massgebend).toBe('neubau');
    expect(o.risiken.some(r => r.includes('Mieterspiegel verlangen'))).toBe(false);
    expect(o.chancen.some(c => c.startsWith('Als Bauland ist die Liegenschaft'))).toBe(true);
  });

  it('Inserate zeigen die Marktmiete: der Median je m² zählt', () => {
    const o = bewerten({ ...e, hand: { vergleiche: [{ flaeche: 80, miete: 2400 }, { flaeche: 100, miete: 2600 }, { flaeche: 60, miete: 1680 }, { flaeche: 0, miete: 900 }] } });
    // 30, 26 und 28 CHF je m²: Median 28. Die Zeile ohne Fläche zählt nicht.
    expect(o.bestand!.marktmiete).toBe(28);
    expect(o.bestand!.vergleiche).toBe(3);
    expect(o.bestand!.wertMarkt).toBeCloseTo((462 * 28 * 12) / 0.04, 2);
    // Empfohlen wird mit der heutigen Miete, das Mehr ist eine Chance.
    expect(o.bestand!.wert).toBeCloseTo(2_799_720, 2);
    expect(o.chancen.some(c => c.startsWith('Die Inserate liegen 39 % über der heutigen Miete'))).toBe(true);
  });

  // Bis zum 15. Dezember bekam ein Einfamilienhaus keinen Wert als Bestand; seither (Julian: «auch Ist-Preis») den
  // Ertragswert mit der Miete des Kantons, wo kein amtlicher Vergleich vorliegt.
  it('ein Einfamilienhaus hat ohne amtlichen Vergleich seinen Ertragswert', () => {
    const o = bewerten({ ...leer, grundlage: { ...leer.grundlage, gebaeude: [{ grundflaeche: 120, geschosse: 2, baujahr: 1990, wohnungen: 1 }] } });
    expect(o.bestand!.wertArt).not.toBe('vergleich');
    expect(o.bestand!.wert).toBe(Math.max(o.bestand!.wertMiete, o.bestand!.wertFlaeche ?? 0));
  });
});

describe('CALC YOU LATER: Chancen und Risiken', () => {
  it('misst den Landwert an dem, was in der Gemeinde bezahlt wird', () => {
    // Die Rechnung gibt CHF 983 je m² Land her.
    const teuer = bewerten({ ...leer, umfeld: { gemeinde: 'Muster', land: { m: 500, q25: 400, q75: 600 } } });
    expect(teuer.risiken.some(r => r.includes('liegt deutlich über dem, was in Muster für Bauland bezahlt wird'))).toBe(true);
    const guenstig = bewerten({ ...leer, umfeld: { gemeinde: 'Muster', land: { m: 4000, q25: 3500, q75: 5000 } } });
    expect(guenstig.risiken.some(r => r.includes('zu diesem Preis verkauft kaum jemand'))).toBe(true);
    // 4 000 000 für das Land: 614.46 × (0.8 E − (6000 + 0.2 (E − 12 500))) = 4 000 000, also E ≈ 16 683.
    expect(guenstig.erloesLand).toBe(16_700);
    expect(guenstig.risiken.some(r => /Zum Landpreis passt ein Erlös um CHF 16.700 je m² Nutzfläche, gerechnet ist mit CHF 9.500\.$/.test(r))).toBe(true);
    const passt = bewerten({ ...leer, umfeld: { gemeinde: 'Muster', land: { m: 1000, q25: 800, q75: 1200 } } });
    expect(passt.chancen.some(c => c.includes('liegt im Rahmen dessen'))).toBe(true);
    // Der Massstab des Marktes: 1000 m² zum Median der Gemeinde.
    expect(passt.landMarkt).toEqual({ jeM2: 1000, wert: 1_000_000 });
    expect(bewerten(leer).landMarkt).toBeNull();
  });

  it('misst den Erlös an den Eigentumswohnungen der Gemeinde', () => {
    // Die Rechnung verkauft 90 m² für 855 000.
    const hoch = bewerten({ ...leer, umfeld: { gemeinde: 'Muster', stwe: { m: 600_000, q25: 500_000, q75: 700_000 } } });
    expect(hoch.risiken.some(r => r.includes('Drei Viertel der Eigentumswohnungen in Muster'))).toBe(true);
    const vorsichtig = bewerten({ ...leer, umfeld: { gemeinde: 'Muster', stwe: { m: 935_500, q25: 850_000, q75: 1_290_000 } } });
    expect(vorsichtig.chancen.some(c => c.startsWith('Vorsichtig gerechnet'))).toBe(true);
    // Zürich, 2025: Median 1.745 Mio., unteres Viertel bis 1.34 Mio. -- 855 000 ist dort zu tief.
    const tief = bewerten({ ...leer, umfeld: { gemeinde: 'Zürich', stwe: { m: 1_745_000, q25: 1_340_000, q75: 2_323_750 } } });
    expect(tief.chancen.some(c => c.startsWith('Tief gerechnet') && c.endsWith('wie gross sie waren, sagt die Statistik nicht.'))).toBe(true);
    // Endet der Betrag auf «Mio.», steht kein zweiter Punkt dahinter.
    const mio = bewerten({ ...leer, annahmen: { ...CALC_ANNAHMEN, erloes: 25_000 }, umfeld: { gemeinde: 'Kilchberg', stwe: { m: 2_920_000, q25: 2_520_000, q75: 3_776_800 } } });
    expect(mio.chancen.some(c => /^Tief gerechnet: eine Wohnung von 90 m² kostet hier CHF 2.25 Mio\. Drei Viertel/.test(c))).toBe(true);
  });

  it('nennt Schutz, Belastung, Alter und Bautätigkeit', () => {
    const o = bewerten({ ...leer, grundlage: { ...leer.grundlage, gebaeude: [{ grundflaeche: 100, geschosse: 2, baujahr: 1961, wohnungen: 1 }] },
      umfeld: { denkmal: true, isos: true, belastet: 1, baugesuche: 5, baugesucheMeter: 300, oev: 'B', efh: { m: 2_500_000 }, gemeinde: 'Muster' } });
    expect(o.risiken.some(r => r.startsWith('Denkmalschutz'))).toBe(true);
    expect(o.risiken.some(r => r.startsWith('Ortsbild'))).toBe(true);
    expect(o.risiken.some(r => r.startsWith('Im Kataster der belasteten Standorte'))).toBe(true);
    expect(o.risiken.some(r => r.startsWith('Der Wert des Hauses ist der Median der Einfamilienhäuser in Muster'))).toBe(true);
    expect(o.chancen).toContain('5 Baugesuche im Umkreis von 300 m in zwölf Monaten: hier wird gebaut.');
    expect(o.chancen).toContain('Baujahr 1961: bei einem Haus dieses Alters steht eine grosse Sanierung an.');
    expect(o.chancen).toContain('Öffentlicher Verkehr: Güteklasse B.');
    // So schreibt es der Bund; im Satz steht es ohne Strich.
    const bund = bewerten({ ...leer, umfeld: { oev: 'A - sehr gute Erschliessung' } });
    expect(bund.chancen).toContain('Öffentlicher Verkehr: Güteklasse A, sehr gute Erschliessung.');
    expect(bewerten({ ...leer, umfeld: { oev: 'C - mittelmässige Erschliessung' } }).chancen.some(c => c.startsWith('Öffentlicher'))).toBe(false);
    // 200 von 798 m² gebaut.
    expect(o.chancen.some(c => c.startsWith('Erst 25 % ausgenützt'))).toBe(true);
  });

  it('schreibt ohne Eszett und ohne Gedankenstrich', () => {
    const o = bewerten({ ...leer, grundlage: { ...leer.grundlage, gebaeude: [mfh], bauzoneM2: 700 },
      umfeld: { denkmal: true, isos: true, belastet: 2, baugesuche: 9, oev: 'A', gemeinde: 'Muster', land: { m: 900 }, stwe: { m: 500_000, q75: 600_000 } },
      hand: { vergleiche: [{ flaeche: 50, miete: 2000 }] } });
    const hang = bewerten({ ...leer, umfeld: { neigung: 15.4 } });
    expect(hang.risiken).toContain('Hanglage: das Gelände steigt um 15 %, die Baukosten sind 10 % höher gerechnet.');
    for (const satz of [...o.chancen, ...o.risiken, ...hang.risiken]) {
      expect(satz).not.toMatch(/ß|–|—| - /);
      // «CHF 1.75 Mio.» am Satzende: ein Punkt, nicht zwei.
      expect(satz).not.toMatch(/\.\./);
      expect(satz).toMatch(/\.$/);
    }
    const mio = bewerten({ ...leer, umfeld: { gemeinde: 'Muster', stwe: { m: 1_000_000, q25: 800_000 } } });
    expect(mio.chancen.some(c => /^Vorsichtig gerechnet: eine Wohnung von 90 m² für CHF 855.000, der Median in Muster liegt bei CHF 1 Mio\.$/.test(c))).toBe(true);
    expect(o.chancen.length + o.risiken.length).toBeGreaterThan(8);
  });
});

describe('CALC YOU LATER: Mieten der Statistik', () => {
  it('liefert den Wert der Bauperiode, sonst den des Kantons', () => {
    expect(mieteStatistik('ZH', 1961)!.wert).toBe(20.2);
    expect(mieteStatistik('ZH', 1961)!.text).toBe('Durchschnitt Kanton ZH für Baujahre 1961 bis 1970, BFS 2024');
    expect(mieteStatistik('ZH', 1900)!.text).toContain('bis 1918');
    expect(mieteStatistik('ZH', 2023)!.wert).toBe(27.1);
    expect(mieteStatistik('ZH', 2023)!.text).toContain('ab 2021');
    expect(mieteStatistik('TG')!.wert).toBe(14.9);
    expect(mieteStatistik('tg', null)!.text).toBe('Durchschnitt Kanton TG, BFS 2024');
    expect(mieteStatistik('XX', 1961)).toBeNull();
    expect(mieteStatistik(null)).toBeNull();
  });

  it('der Median', () => {
    expect(median([])).toBeNull();
    expect(median([3])).toBe(3);
    expect(median([4, 1, 3])).toBe(3);
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });
});

describe('CALC YOU LATER: ein Tag', () => {
  const start = '2026-11-16T08:00:00Z', ende = '2026-11-17T08:00:00Z';
  const k = { zustand: 'pruefung' as const, eingereicht_am: start, frist_am: ende, gesendet_am: null };

  it('zeigt, wie viel Zeit bleibt', () => {
    const u = uhr(k, Date.parse('2026-11-16T14:00:00Z'))!;
    expect(u.anteil).toBeCloseTo(0.25, 6);
    expect(u.text).toBe('noch 18 Std.');
    expect(u.ueberfaellig).toBe(false);
    expect(uhr(k, Date.parse('2026-11-17T07:15:00Z'))!.text).toBe('noch 45 Min.');
  });

  it('meldet, was überfällig ist', () => {
    const u = uhr({ ...k, zustand: 'angebot' }, Date.parse('2026-11-17T10:30:00Z'))!;
    expect(u.ueberfaellig).toBe(true);
    expect(u.text).toBe('seit 2 Std. 30 Min. überfällig');
  });

  it('hält nach dem Versand an', () => {
    const u = uhr({ ...k, zustand: 'gesendet', gesendet_am: '2026-11-16T17:20:00Z' }, Date.parse('2026-12-01T00:00:00Z'))!;
    expect(u.text).toBe('gesendet nach 9 Std. 20 Min.');
    expect(u.ueberfaellig).toBe(false);
    expect(u.laeuft).toBe(false);
  });

  it('läuft erst nach dem Einreichen', () => {
    expect(uhr({ zustand: 'entwurf', eingereicht_am: null, frist_am: null, gesendet_am: null })).toBeNull();
    expect(uhr({ ...k, zustand: 'abgelehnt' })).toBeNull();
  });
});

describe('CALC YOU LATER: Angebot', () => {
  it('der Entwurf nennt Adresse, Betrag und Frist', () => {
    const t = angebotEntwurf({ kontakt: 'Frau Muster', adresse: 'Teststrasse 1', ort: '8000 Zürich', preis: 2_160_000, absender: 'Julian' }, new Date('2026-11-16T10:00:00Z'));
    expect(t).toContain('Guten Tag Frau Muster');
    expect(t).toContain('Liegenschaft an der Teststrasse 1 in 8000 Zürich');
    // Das Tausenderzeichen ist je nach Umgebung ' oder ’.
    expect(t).toMatch(/CHF 2['’]160['’]000\./);
    expect(t).toContain('gilt bis am 30. November 2026');
    expect(t.endsWith('Freundliche Grüsse\nJulian')).toBe(true);
    expect(t).not.toMatch(/ß|–|—/);
  });

  it('ohne Namen bleibt die Anrede neutral', () => {
    expect(angebotEntwurf({ adresse: 'Teststrasse 1', preis: 500_000 }).startsWith('Guten Tag\n\n')).toBe(true);
    expect(betrag(1234.4)).toMatch(/^CHF 1['’]234$/);
  });
});

describe('CALC YOU LATER: Baukosten nach Julians Vorgaben (16. November)', () => {
  it('je m² Nutzfläche nach Verkaufspreis, gleitend durch die Mitte jeder Stufe', () => {
    // «unter 15k 6000, über 15k 7000, über 20k 8000, über 25k 9000»
    expect(baukostenNachErloes(9_500)).toBe(6000);
    expect(baukostenNachErloes(12_500)).toBe(6000);
    expect(baukostenNachErloes(15_000)).toBe(6500);
    expect(baukostenNachErloes(17_500)).toBe(7000);
    expect(baukostenNachErloes(20_000)).toBe(7500);
    expect(baukostenNachErloes(22_500)).toBe(8000);
    expect(baukostenNachErloes(25_000)).toBe(8500);
    expect(baukostenNachErloes(27_500)).toBe(9000);
    expect(baukostenNachErloes(40_000)).toBe(9000);
    // Stadt Zürich, Neubauten 2025: CHF 18 229 je m².
    expect(baukostenNachErloes(18_229)).toBe(7150);
  });

  it('Hanglage: ab 10 % Steigung +10 %, ab 20 % +20 %', () => {
    expect(hangZuschlag(null)).toBe(0);
    expect(hangZuschlag(7.9)).toBe(0);
    expect(hangZuschlag(10)).toBe(0.1);
    expect(hangZuschlag(19.9)).toBe(0.1);
    expect(hangZuschlag(20)).toBe(0.2);
  });

  it('Nähe zu Zürich: +10 % am Hauptbahnhof, 0 % ab 25 km', () => {
    expect(zuerichZuschlag(0)).toBe(0.1);
    expect(zuerichZuschlag(12.5)).toBe(0.05);
    expect(zuerichZuschlag(25)).toBe(0);
    expect(zuerichZuschlag(40)).toBe(0);
    // Hochweidstrasse 9, Kilchberg: 6.7 km vom Hauptbahnhof.
    expect(zuerichKm(2683174, 1241352)).toBeCloseTo(6.714, 3);
    expect(zuerichZuschlag(6.7)).toBe(0.073);
  });

  it('Gewinn 20 %, Zuschläge auf die Baukosten, von Hand ohne Zuschläge', () => {
    expect(CALC_ANNAHMEN.marge).toBe(0.2);
    // Kilchberg: Verkaufspreis 25 000, eben (7.9 %), 6.7 km von Zürich.
    const k = bewerten({ ...leer, annahmen: { ...leer.annahmen, erloes: 25_000 }, umfeld: { neigung: 7.9, zuerichKm: 6.7 } }).neubau!;
    expect(k.kosten).toEqual({ grund: 8500, hang: 0, zuerich: 0.073, klein: 0, jeM2: 9120, vonHand: false });
    const hang = bewerten({ ...leer, annahmen: { ...leer.annahmen, erloes: 25_000 }, umfeld: { neigung: 22, zuerichKm: 6.7 } }).neubau!;
    // 8 500 × 1.2 × 1.073 = 10 944.6
    expect(hang.baukostenJeM2).toBe(10_940);
    const hand = bewerten({ ...leer, annahmen: { ...CALC_ANNAHMEN, baukostenHnf: 7000 }, umfeld: { neigung: 22, zuerichKm: 1 } }).neubau!;
    expect(hand.kosten).toEqual({ grund: 7000, hang: 0, zuerich: 0, klein: 0, jeM2: 7000, vonHand: true });
  });
});

describe('CALC YOU LATER: Neubau zum Vermieten', () => {
  it('Ertragswert der neuen Wohnungen minus Baukosten 6 500 je m², Abbruch und Gewinn', () => {
    const m = bewerten(leer).neubauMiete!;
    // Zürich, Baujahre ab 2021: CHF 27.10 je m² und Monat (BFS 2024).
    expect(m.miete).toBe(27.1);
    expect(m.mieteQuelle).toBe('Durchschnitt Kanton ZH für Baujahre ab 2021, BFS 2024');
    expect(m.ertrag).toBeCloseTo(199_822.392, 3);
    expect(m.wert).toBeCloseTo(4_995_559.8, 1);
    expect(m.baukostenJeM2).toBe(6500);
    expect(m.baukosten).toBeCloseTo(3_993_990, 3);
    expect(m.gewinn).toBeCloseTo(999_111.96, 2);
    expect(m.landwert).toBeCloseTo(2_457.84, 2);
  });

  it('mit Inseraten gilt deren Miete, und er kann massgebend werden', () => {
    const o = bewerten({ ...leer, hand: { vergleiche: [{ flaeche: 100, miete: 4000 }] } });
    expect(o.neubauMiete!.miete).toBe(40);
    expect(o.neubauMiete!.mieteQuelle).toBe('Median der eingetragenen Inserate');
    // 614.46 × 40 × 12 ÷ 0.04 = 7 373 520; minus 3 993 990 Bau und 1 474 704 Gewinn.
    expect(o.neubauMiete!.landwert).toBeCloseTo(1_904_826, 0);
    expect(o.massgebend).toBe('miete');
    expect(o.empfehlung).toBe(1_710_000);
  });
});

describe('CALC YOU LATER: Julians Praxisformel', () => {
  const a = CALC_ANNAHMEN;
  it('Grundstück × Ausnützung ÷ VG × (VG + 0.66) × 0.77', () => {
    expect(hnfPraxis(1000, zone, a)!.hnf).toBeCloseTo(614.46, 6);
    // Wie im Test der Potenzialrechnung: 720 ÷ 2 × 2.66 × 0.77 = 737.
    expect(Math.round(hnfPraxis(1200, { ...zone, az: 0.6, vollgeschosse: 2 }, a)!.hnf)).toBe(737);
  });

  it('Baumassenziffer über die Geschosshöhe; Hochweidstrasse 9 in Kilchberg', () => {
    // W2B: BMZ 1.8, 2 Vollgeschosse, 1 411 m². 1.8 ÷ 3.2 = 0.5625.
    const p = hnfPraxis(1411, { ...zone, az: null, bmz: 1.8, vollgeschosse: 2, dachgeschosse: 2 }, a)!;
    expect(p.az).toBe(0.5625);
    expect(p.hnf).toBeCloseTo(812.815, 3);
    expect(p.text).toMatch(/^1.411 m² × BMZ 1,8|^1.411 m² × BMZ 1.8/);
  });

  it('ohne Attika, wo die Zone kein Dachgeschoss erlaubt; ohne Ziffer keine Formel', () => {
    expect(hnfPraxis(1000, { ...zone, dachgeschosse: 0 }, a)!.hnf).toBeCloseTo(462, 6);
    expect(hnfPraxis(1000, { ...zone, az: null, bmz: null }, a)).toBeNull();
    expect(hnfPraxis(1000, { ...zone, vollgeschosse: null }, a)).toBeNull();
  });

  it('sagt, wenn die Grenzabstände weniger zulassen als die Formel', () => {
    // Hülle: 200 m² × 2 VG + Dach 132 = 532 m² Geschossfläche, 409.64 m² Nutzfläche.
    const o = bewerten({ ...leer, grundlage: { ...leer.grundlage, bebaubarM2: 200 } });
    expect(o.neubau!.hnf).toBeCloseTo(614.46, 6);
    expect(o.risiken).toContain('Mit 5 m Grenzabstand rundum haben nur 410 m² Nutzfläche Platz; gerechnet ist nach der Praxisformel mit 614 m².');
    expect(o.herkunft.some(h => h.titel === 'Hauptnutzfläche nach Praxisformel (gerechnet)')).toBe(true);
  });
});

describe('CALC YOU LATER: Nachbarparzelle dazukaufen', () => {
  const nachbar = (flaeche: number) => ({ egrid: 'CH000000000001', nummer: '99', flaeche, zone, gebaeude: [] });

  it('ohne Arealbonus ist jede Parzelle im Projekt wert, was sie allein wert ist', () => {
    const o = bewerten({ ...leer, nachbarn: [nachbar(1000)] });
    const z = o.zusammen!;
    expect(z.flaeche).toBe(2000);
    expect(z.bonus).toBe(0);
    expect(z.nachbarWert).toBeCloseTo(983_136, 3);
    expect(z.mehr).toBeCloseTo(0, 3);
    expect(z.lohnt).toBe(false);
    expect(o.empfehlung).toBe(880_000);
    // Kein Mehrwert, also weder Chance noch Risiko: die Tafel der Parzellen sagt es.
    expect([...o.chancen, ...o.risiken].some(r => r.startsWith('Mit Parzelle 99'))).toBe(false);
    expect(z.parzellen!.map(p => Math.round(p.wertProjekt))).toEqual([983_136, 983_136]);
    expect(z.parzellen!.map(p => p.empfehlung)).toEqual([880_000, 880_000]);
  });

  it('ab 3 000 m² zusammen: Arealüberbauung +10 %, der Mehrwert teilt sich nach Nutzfläche', () => {
    const o = bewerten({ ...leer, nachbarn: [nachbar(2500)] });
    const z = o.zusammen!;
    expect(z.flaeche).toBe(3500);
    expect(z.bonus).toBe(0.1);
    // (614.46 + 1 536.15) × 1.1 = 2 365.671 m²; × (9 500 × 0.8 − 6 000) = 3 785 073.6.
    expect(z.hnf).toBeCloseTo(2365.671, 3);
    expect(z.landwert).toBeCloseTo(3_785_073.6, 1);
    expect(z.nachbarWert).toBeCloseTo(2_457_840, 1);
    expect(z.mehr).toBeCloseTo(344_097.6, 1);
    expect(z.lohnt).toBe(true);
    // Diese Parzelle trägt 614.46 von 2 150.61 m² bei, also 28.57 %: 983 136 + 98 313.6.
    expect(z.parzellen![0].anteil).toBeCloseTo(614.46 / 2150.61, 9);
    expect(z.fuerUns).toBeCloseTo(1_081_449.6, 1);
    expect(z.parzellen![1].wertProjekt).toBeCloseTo(2_703_624, 1);
    // Die Preise gehen auf: zusammen der Wert des Landes als ein Projekt.
    expect(z.parzellen!.reduce((s, p) => s + p.wertProjekt, 0)).toBeCloseTo(z.landwert, 3);
    // Bis zum 2. Dezember ging der ganze Mehrwert an diese Parzelle: das bleibt als Spielraum sichtbar.
    expect(z.spielraum).toBeCloseTo(1_327_233.6, 1);
    expect(o.empfehlungAllein).toBe(880_000);
    expect(o.empfehlung).toBe(970_000);
    expect(z.parzellen!.map(p => p.empfehlung)).toEqual([970_000, 2_430_000]);
    expect(o.chancen.some(c => /^Mit Parzelle 99 als ein Projekt, mit Arealüberbauung \(\+10 % ab 3.000 m²\): CHF 344.000 mehr als alle Parzellen einzeln, geteilt nach Nutzfläche; für diese Parzelle CHF 98.000 mehr\.$/.test(c))).toBe(true);
  });

  it('gehört der Nachbar demselben Eigentümer, gilt der Preis für beide Parzellen', () => {
    const o = bewerten({ ...leer, nachbarn: [{ ...nachbar(2500), angebot: true }] });
    // Beide im selben Angebot: der ganze Wert des Projekts, minus Abschlag, auf 10 000 abgerundet.
    expect(o.zusammen!.angebotWert).toBeCloseTo(3_785_073.6, 1);
    expect(o.empfehlung).toBe(3_400_000);
    // Auch ohne Mehrwert: zwei Parzellen kosten, was beide allein kosten.
    const ohne = bewerten({ ...leer, nachbarn: [{ ...nachbar(1000), angebot: true }] });
    expect(ohne.zusammen!.lohnt).toBe(false);
    expect(ohne.empfehlung).toBe(1_760_000);
  });

  it('mehrere Nachbarn im Satz', () => {
    const o = bewerten({ ...leer, nachbarn: [{ ...nachbar(1500), nummer: '3947' }, { ...nachbar(600), egrid: 'CH000000000002', nummer: '4903' }, { ...nachbar(600), egrid: 'CH000000000003', nummer: '4902' }] });
    expect(o.chancen.some(c => c.startsWith('Mit Parzellen 3947, 4903 und 4902 als ein Projekt, mit Arealüberbauung'))).toBe(true);
    expect(o.zusammen!.parzellen!.map(p => p.nummer)).toEqual([null, '3947', '4903', '4902']);
  });

  it('ein bebauter Nachbar mit Mieten kostet mehr, als er bringt', () => {
    const o = bewerten({ ...leer, nachbarn: [{ ...nachbar(2500), gebaeude: [{ grundflaeche: 400, geschosse: 4, baujahr: 2015, wohnungen: 16 }] }] });
    expect(o.zusammen!.lohnt).toBe(false);
    expect(o.empfehlung).toBe(o.empfehlungAllein);
    // Sein Haus bleibt wert, was es allein wert ist: der Bestand des Projekts ist die Summe der Häuser.
    const allein = bewerten({ ...leer, grundlage: { flaeche: 2500, bebaubarM2: null, zone, gebaeude: [{ grundflaeche: 400, geschosse: 4, baujahr: 2015, wohnungen: 16 }], registerVollstaendig: true } });
    expect(o.zusammen!.gesamt!.bestand!.wert).toBeCloseTo(allein.bestand!.wert, 3);
    expect(o.zusammen!.parzellen![1].wertAllein).toBeCloseTo(allein.wert!, 3);
  });

  it('die Häuser mehrerer Parzellen zählen zusammen, jedes mit seinem Wert', () => {
    const a = bewerten({ ...leer, grundlage: { ...leer.grundlage, gebaeude: [mfh] } }).bestand!;
    const b = bewerten({ ...leer, grundlage: { ...leer.grundlage, gebaeude: [{ ...mfh, grundflaeche: 300, wohnungen: 9 }] } }).bestand!;
    const s = bestandSumme([a, b]);
    expect(s.haeuser).toBe(2);
    expect(s.wohnungen).toBe(15);
    expect(s.wert).toBeCloseTo(a.wert + b.wert, 3);
    expect(s.ertragHeute).toBeCloseTo(a.ertragHeute + b.ertragHeute, 3);
    expect(bestandSumme([a])).toBe(a);
  });

  it('eine Miete von Hand gehört zum eigenen Haus, nicht zum ganzen Projekt', () => {
    // Bis zum 2. Dezember rechnete das gemeinsame Projekt beide Häuser mit dem Mietertrag dieser Parzelle.
    const haus = { ...leer.grundlage, gebaeude: [mfh] };
    const o = bewerten({ ...leer, grundlage: haus, hand: { mietertragJahr: 120_000 }, nachbarn: [{ ...nachbar(1000), gebaeude: [{ ...mfh, wohnungen: 8 }] }] });
    expect(o.bestand!.ertragHeute).toBe(120_000);
    expect(o.zusammen!.gesamt!.bestand!.ertragHeute).toBeGreaterThan(120_000);
    expect(o.zusammen!.gesamt!.bestand!.wohnungen).toBe(14);
  });
});

/**
 * Julian, 17. November, Zürich Aussersihl: alle Nachbarn gesperrt, «keine
 * Bauzone mit Ziffer». Die Quartiererhaltungszone QI/5a nennt laut
 * Zonenplan des Kantons fünf Vollgeschosse und keine Ziffer.
 */
describe('CALC YOU LATER: Nachbar in einer Bauzone ohne Ziffer', () => {
  const quartier: ZonenRegeln = { ...zone, bezeichnung: 'Quartiererhaltungszone I', abkuerzung: 'QI/5a', az: null, vollgeschosse: 5, dachgeschosse: 2 };
  const strasse: ZonenRegeln = { ...zone, bezeichnung: 'Strassen', abkuerzung: null, az: null, vollgeschosse: null, bauzone: false };
  const nachbar = (flaeche: number, z: ZonenRegeln | null, nummer = 'AU1344') => ({ egrid: `CH${nummer}`, nummer, flaeche, zone: z, gebaeude: [] });

  it('unterscheidet eigene Ziffer, Bauzone ohne Ziffer und keine Bauzone', () => {
    expect(nachbarArt(1000, zone, CALC_ANNAHMEN)).toBe('ziffer');
    expect(nachbarArt(358, quartier, CALC_ANNAHMEN)).toBe('dichte');
    expect(nachbarArt(358, strasse, CALC_ANNAHMEN)).toBe('keine');
    expect(nachbarArt(358, null, CALC_ANNAHMEN)).toBe('keine');
    expect(nachbarArt(0, quartier, CALC_ANNAHMEN)).toBe('keine');
    // Quartiererhaltungszone III: laut Zonenplan Bauzone, aber ohne Ziffer und ohne Geschosse.
    expect(nachbarArt(2563, { ...quartier, abkuerzung: 'QIII', vollgeschosse: null, bauzone: true }, CALC_ANNAHMEN)).toBe('dichte');
    // Schulhaus nebenan: die Zone für öffentliche Bauten nennt eine Ziffer, zu kaufen ist es nicht.
    expect(nachbarArt(3000, { ...zone, bezeichnung: 'Zone für öffentliche Bauten', bauzone: false }, CALC_ANNAHMEN)).toBe('keine');
    // Ein älterer Entwurf kennt die Angabe nicht: Geschosse genügen, ohne sie nichts.
    expect(nachbarArt(358, { ...quartier, bauzone: undefined, vollgeschosse: null }, CALC_ANNAHMEN)).toBe('keine');
  });

  it('rechnet mit der Dichte der Hauptparzelle und sagt es', () => {
    const o = bewerten({ ...leer, nachbarn: [nachbar(500, quartier)] });
    const z = o.zusammen!;
    // Hauptparzelle: 614.46 m² Nutzfläche auf 1 000 m² Land, also 0.61446 je m². Der Nachbar: 500 × 0.61446 = 307.23 m².
    expect(z.dichte).toBeCloseTo(0.61446, 6);
    expect(z.teile[0].hnf).toBeCloseTo(307.23, 6);
    expect(z.teile[0].geliehen).toBe(true);
    // Sein eigener Wert: 307.23 × (9 500 × 0.8 − 6 000) = 491 568. Zusammen 921.69 × 1 600 = 1 474 704.
    expect(z.nachbarWert).toBeCloseTo(491_568, 3);
    expect(z.landwert).toBeCloseTo(1_474_704, 3);
    // Ohne Arealbonus bleibt für diese Parzelle dasselbe wie allein.
    expect(z.fuerUns).toBeCloseTo(983_136, 3);
    expect(z.lohnt).toBe(false);
    expect(o.risiken).toContain('Für Parzelle AU1344 nennt die Zone keine Ziffer: gerechnet mit der Dichte dieser Parzelle (0.61 m² Nutzfläche je m² Land), eine Annahme.');
  });

  it('mit Arealbonus wird das Angebot besser, der Mehrwert teilt sich nach Nutzfläche', () => {
    const o = bewerten({ ...leer, nachbarn: [nachbar(2500, quartier)] });
    const z = o.zusammen!;
    // Wie mit eigener Ziffer bei gleicher Dichte: (614.46 + 1 536.15) × 1.1 × 1 600 = 3 785 073.6.
    expect(z.bonus).toBe(0.1);
    expect(z.landwert).toBeCloseTo(3_785_073.6, 1);
    expect(z.nachbarWert).toBeCloseTo(2_457_840, 1);
    expect(o.empfehlung).toBe(970_000);
  });

  it('mehrere Nachbarn ohne Ziffer in einem Satz; wer eine eigene Ziffer hat, rechnet damit', () => {
    const o = bewerten({ ...leer, nachbarn: [nachbar(358, quartier, 'AU1344'), nachbar(358, quartier, 'AU6598'), nachbar(1000, zone, 'AU1')] });
    expect(o.zusammen!.teile.map(t => !!t.geliehen)).toEqual([true, true, false]);
    expect(o.zusammen!.teile[2].hnf).toBeCloseTo(614.46, 6);
    expect(o.risiken.some(r => r.startsWith('Für Parzellen AU1344 und AU6598 nennt die Zone keine Ziffer:'))).toBe(true);
  });

  it('ohne Bauzone zählt die Parzelle nicht mit', () => {
    const o = bewerten({ ...leer, nachbarn: [nachbar(800, strasse)] });
    expect(o.zusammen).toBeNull();
    expect(o.empfehlung).toBe(880_000);
  });

  it('ist die Hauptparzelle selbst nicht rechenbar, gibt es keine gemeinsame Rechnung', () => {
    const o = bewerten({ ...leer, grundlage: { ...leer.grundlage, zone: quartier, bebaubarM2: null }, nachbarn: [nachbar(358, quartier)] });
    expect(o.neubau).toBeNull();
    expect(o.zusammen).toBeNull();
  });

  it('von Hand eingetragene Ausnützung der Hauptparzelle gilt auch für den Nachbarn in derselben Zone', () => {
    const o = bewerten({ ...leer, grundlage: { ...leer.grundlage, zone: quartier, bebaubarM2: null }, hand: { az: 2 }, nachbarn: [nachbar(500, quartier)] });
    // Praxisformel: 1 000 × 2 ÷ 5 × 5.66 × 0.77 = 1 743.28 m², also 1.74328 je m² Land; der Nachbar 871.64 m².
    expect(o.neubau!.hnf).toBeCloseTo(1743.28, 6);
    expect(o.zusammen!.teile[0].hnf).toBeCloseTo(871.64, 6);
  });
});

/**
 * Julian, 18. November, am Projekt YOMORI (Wallisellerstrasse 9, Kloten,
 * Parzelle 6315, 711 m², W4): «Bei Projekten unter 10 Mio. Baukosten sind
 * die Baukosten 30 % höher», und die Zahlen des Projekts: 724 m²
 * Nutzfläche, CHF 5.5 Mio. Baukosten, CHF 2.4 Mio. Landwert.
 */
describe('CALC YOU LATER: kleine Projekte und Zahlen eines Projekts (YOMORI)', () => {
  const w4: ZonenRegeln = { ...zone, bezeichnung: 'Wohnzone 4', abkuerzung: 'W4', gemeinde: 'Kloten', az: 1.0, vollgeschosse: 4 };
  const yomori: CalcEingabe = {
    grundlage: { flaeche: 711, bebaubarM2: 400, zone: w4, gebaeude: [{ grundflaeche: 110, geschosse: 2, baujahr: 1958, wohnungen: 1 }], registerVollstaendig: true },
    annahmen: { ...CALC_ANNAHMEN, erloes: 11_250 }, kanton: 'ZH', hand: {}, umfeld: { neigung: 7.7, zuerichKm: 8.1 }, jahr: 2026,
  };

  it('unter CHF 10 Mio. Baukosten 30 % mehr, ab 10 Mio. nicht', () => {
    expect(CALC_ANNAHMEN.klein).toBe(0.3);
    expect(kleinZuschlag(9_999_999)).toBe(0.3);
    expect(kleinZuschlag(10_000_000)).toBe(0);
    expect(kleinZuschlag(0)).toBe(0);
    // Eine Kalkulation von vor dem 18. November kennt die Felder nicht: dann gilt die Vorgabe.
    expect(kleinZuschlag(5_000_000, {})).toBe(0.3);
    expect(kleinZuschlag(5_000_000, { klein: 0.2, kleinGrenze: 4_000_000 })).toBe(0);
  });

  it('YOMORI nach der Formel: 638 m², CHF 8 330 je m², 5.31 Mio. statt 5.5 Mio.', () => {
    const n = bewerten(yomori).neubau!;
    // 711 × 1.0 ÷ 4 × 4.66 × 0.77 = 637.8 m²
    expect(n.hnf).toBeCloseTo(637.80, 1);
    // 6 000 × 1.068 (8.1 km von Zürich) × 1.3 = 8 330.4
    expect(n.kosten).toEqual({ grund: 6000, hang: 0, zuerich: 0.068, klein: 0.3, jeM2: 8330, vonHand: false });
    expect(n.baukosten).toBeCloseTo(637.8 * 8330, -2);
    expect(n.abbruch).toBe(55_000);
    expect(bewerten(yomori).risiken.some(r => r.startsWith('Kleines Projekt: unter CHF 10 Mio. Baukosten, darum 30 %'))).toBe(true);
  });

  it('ein grosses Projekt bekommt keinen Zuschlag', () => {
    const gross = bewerten({ ...yomori, grundlage: { ...yomori.grundlage, flaeche: 7110, bebaubarM2: 4000 } }).neubau!;
    // 6 378 m² × 6 410 = 40.9 Mio.
    expect(gross.kosten.klein).toBe(0);
    expect(gross.baukostenJeM2).toBe(6410);
  });

  it('die Zahlen des Projekts gehen der Formel vor und ersetzen alle Zuschläge', () => {
    const b = bewerten({ ...yomori, hand: { projektHnf: 724, projektBaukosten: 5_500_000 } });
    const n = b.neubau!;
    expect(n.hnf).toBe(724);
    expect(n.projektHand).toBe(true);
    expect(n.hnfFormel).toBeCloseTo(637.80, 1);
    expect(n.baukosten).toBe(5_500_000);
    expect(n.baukostenJeM2).toBe(7597);
    expect(n.kosten.vonHand).toBe(true);
    // 724 × 11 250 × 0.8 − 5 500 000 − 55 000 = 961 000
    expect(n.landwert).toBeCloseTo(961_000, -1);
    expect(b.chancen[0]).toContain('Gerechnet mit den Zahlen des Projekts, von Hand eingegeben: 724 m² Nutzfläche');
    expect(b.herkunft[0].titel).toBe('Projekt, von Hand eingegeben');
  });

  it('der Landwert von CHF 2.4 Mio. verlangt einen Erlös von CHF 13 735 je m²', () => {
    // (2 400 000 + 5 500 000 + 55 000) ÷ (724 × 0.8) = 13 734.5
    const n = bewerten({ ...yomori, annahmen: { ...yomori.annahmen, erloes: 13_735 }, hand: { projektHnf: 724, projektBaukosten: 5_500_000 } }).neubau!;
    expect(n.landwert).toBeCloseTo(2_400_000, -3);
  });
});

describe('CALC YOU LATER: Mieterspiegel aus dem Register (Tim, 20. November)', () => {
  const haus = gebaeudeAusRegister(REGISTER_MFH_2019)!;
  const e: CalcEingabe = { ...leer, grundlage: { ...leer.grundlage, gebaeude: [haus] } };

  it('rechnet mit der Wohnfläche des Registers statt mit dem Fussabdruck', () => {
    const b = bewerten(e);
    expect(b.bestand!.flaecheArt).toBe('register');
    expect(b.bestand!.flaeche).toBe(526);
    expect(b.bestand!.spiegel).toHaveLength(5);
    // Kanton Zürich, Baujahr 2019: CHF 23.00 je m² und Monat (BFS 2024). 526 × 23 × 12 = 145'176; ÷ 4 % = 3'629'400.
    expect(b.bestand!.mieteHeute).toBe(23);
    expect(b.bestand!.ertragHeute).toBeCloseTo(145_176, 6);
    expect(b.bestand!.wert).toBeCloseTo(3_629_400, 4);
  });

  it('eingetragene Mieten je Wohnung gehen der Statistik vor, die übrigen bleiben gerechnet', () => {
    const id = (nr: string) => haus.wohnungsliste!.find(w => w.nr === nr)!.id;
    const eine = bewerten({ ...e, hand: { wohnungMiete: { [id('101')]: 2300 } } });
    // 2'300 + (526 − 96) × 23 = 12'190 im Monat; × 12 = 146'280.
    expect(eine.bestand!.mieteArt).toBe('spiegel');
    expect(eine.bestand!.ertragHeute).toBeCloseTo(146_280, 6);
    expect(eine.bestand!.mieteQuelle).toMatch(/^1 von 5 Wohnungen laut Eingabe, die übrigen mit/);
    const alle = bewerten({ ...e, hand: { wohnungMiete: { [id('101')]: 2300, [id('201')]: 2900, [id('202')]: 2400, [id('301')]: 3000, [id('302')]: 2450 } } });
    // 13'050 im Monat; × 12 = 156'600; ÷ 4 % = 3'915'000.
    expect(alle.bestand!.ertragHeute).toBe(156_600);
    expect(alle.bestand!.wert).toBeCloseTo(3_915_000, 4);
    expect(alle.bestand!.mieteQuelle).toBe('5 von 5 Wohnungen laut Eingabe');
  });

  it('ein eingegebener Jahresertrag geht auch dem Spiegel vor', () => {
    const o = bewerten({ ...e, hand: { mietertragJahr: 150_000, wohnungMiete: { [haus.wohnungsliste![0].id]: 2000 } } });
    expect(o.bestand!.mieteArt).toBe('ertrag');
    expect(o.bestand!.ertragHeute).toBe(150_000);
  });
});

/**
 * Schöneggstrasse 18 (Tim, 20. November: «eher 4.58 Mio ... 10k/m² HNF ...
 * manchmal ist der Bestand mehr wert als die zu günstig kapitalisierte
 * Miete»). Die Zahlen des Hauses stehen so im Gebäuderegister: 85 m²
 * Grundfläche, 7 Geschosse, Kategorie 1040 (teilweise Wohnnutzung),
 * 13 Studios mit zusammen 242 m². Erlös 19'000 je m², Stockwerkeigentum im
 * Kreis 4 (Quartier Langstrasse hat zu wenige Verkäufe; seit dem 21. November
 * je Quartier statt der ganzen Stadt).
 */
describe('CALC YOU LATER: Bestand nach Fläche (Tim)', () => {
  const studios = [18, 18, 20, 18, 18, 20, 18, 18, 20, 18, 18, 20, 18].map((f, i) => ({ id: `148727-${i}`, nr: String(i), geschoss: null, zimmer: 1, flaeche: f }));
  const haus = { grundflaeche: 85, geschosse: 7, baujahr: 1877, wohnungen: 13, kategorie: 1040, wohnungsliste: studios };
  const e: CalcEingabe = {
    ...leer, kanton: 'ZH', annahmen: { ...leer.annahmen, erloes: 19_000 }, umfeld: { ...leer.umfeld, gemeinde: 'Zürich' },
    grundlage: { ...leer.grundlage, flaeche: 101, gebaeude: [haus] },
  };

  it('nur in der Stadt Zürich (Julian, 20. November): in Schlieren zählt allein die Miete', () => {
    const b = bewerten({ ...e, umfeld: { ...e.umfeld, gemeinde: 'Schlieren' } });
    expect(b.bestand!.wertFlaeche).toBeNull();
    expect(b.bestand!.wert).toBe(b.bestand!.wertMiete);
    expect(b.bestand!.flaecheArt).toBe('gemischt');
  });

  it('Haus mit Gewerbe: die ganze Fläche zählt, nicht nur die Wohnungen', () => {
    const b = bewerten(e);
    expect(b.bestand!.flaecheArt).toBe('gemischt');
    expect(b.bestand!.flaeche).toBeCloseTo(85 * 7 * 0.77, 6);
    expect(b.bestand!.flaecheWohnungen).toBe(242);
  });

  it('nahe an Tims 10’000 je m², weil die Fläche mehr wert ist als die kapitalisierte Miete', () => {
    const b = bewerten(e);
    // 56.9 % von 19'000: der Mittelwert aus Tims zwei Urteilen in der Stadt (10'000 hier, 12'000 in Wollishofen).
    expect(b.bestand!.jeM2).toBe(10_800);
    expect(b.bestand!.wertArt).toBe('flaeche');
    expect(b.bestand!.wertFlaeche).toBeCloseTo(458.15 * 10_800, 0);
    expect(b.bestand!.wertFlaeche!).toBeGreaterThan(b.bestand!.wertMiete);
    expect(b.massgebend).toBe('bestand');
    expect(b.empfehlung).toBe(4_450_000);
  });

  it('ein reines Wohnhaus bleibt bei den Wohnungen; 0 % schaltet den Flächenwert ab', () => {
    const rein = bewerten({ ...e, grundlage: { ...e.grundlage, gebaeude: [{ ...haus, kategorie: 1025 }] } });
    expect(rein.bestand!.flaecheArt).toBe('register');
    expect(rein.bestand!.flaeche).toBe(242);
    const aus = bewerten({ ...e, annahmen: { ...e.annahmen, bestandAnteil: 0 } });
    expect(aus.bestand!.wertFlaeche).toBeNull();
    expect(aus.bestand!.wert).toBe(aus.bestand!.wertMiete);
  });
});

/**
 * Tims Prüfung vom 20. November, Rietwisstrasse 7 in Uitikon (Baujahr 2019,
 * 526 m² Wohnungen laut Register, Erlös 16'700): «alle Gebäude, welche nach
 * 1970 gebaut wurden, haben noch eine lange Lebensdauer ... da muss man den
 * Bestand rechnen ... über m² HNF ... 12000/m²». Ab 1970 gilt der
 * Flächenwert überall, nicht nur in der Stadt Zürich.
 */
describe('CALC YOU LATER: Bestand ab 1970 (Tim)', () => {
  const wohnungen = [100, 110, 106, 100, 110].map((f, i) => ({ id: `x-${i}`, nr: String(i), geschoss: null, zimmer: 4.5, flaeche: f }));
  const haus = { grundflaeche: 302, geschosse: 3, baujahr: 2019, wohnungen: 5, kategorie: 1025, wohnungsliste: wohnungen };
  const e: CalcEingabe = {
    ...leer, kanton: 'ZH', annahmen: { ...leer.annahmen, erloes: 16_700 }, umfeld: { ...leer.umfeld, gemeinde: 'Uitikon' },
    grundlage: { ...leer.grundlage, flaeche: 1332, gebaeude: [haus] },
  };

  it('ein Haus von 2019 in Uitikon: 12’000 je m², wie Tim', () => {
    const b = bewerten(e);
    expect(b.bestand!.flaeche).toBe(526);
    expect(b.bestand!.jeM2).toBe(12_000);
    expect(b.bestand!.wertFlaeche).toBe(526 * 12_000);
    expect(b.bestand!.wertArt).toBe('flaeche');
  });

  it('ein Haus von 1911 ausserhalb der Stadt bleibt bei der Miete', () => {
    const alt = bewerten({ ...e, grundlage: { ...e.grundlage, gebaeude: [{ ...haus, baujahr: 1911 }] } });
    expect(alt.bestand!.wertFlaeche).toBeNull();
  });

  it('das Feld der Annahmen folgt dem Alter', () => {
    expect(flaechenAnteil(e, 2019)).toEqual({ anteil: 0.719, feld: 'bestandAnteilJung' });
    expect(flaechenAnteil(e, 1911)).toBeNull();
    expect(flaechenAnteil({ ...e, umfeld: { gemeinde: 'Zürich' } }, 1908)).toEqual({ anteil: 0.569, feld: 'bestandAnteil' });
  });
});

/**
 * Lagezuschlag für Toplagen (Julian, 22. November). Aus Tims Urteil zur
 * Mutschellenstrasse 49: +19 % auf die Rechnung, gerundet 20 %.
 */
describe('CALC YOU LATER: Toplage', () => {
  // Unbebaut: der Neubau zählt. Bei einem Altbau, der über die Miete zählt,
  // ändert die Toplage nichts; dort hebt sie den Flächenwert, wo er gilt.
  const e: CalcEingabe = leer;
  it('hebt den Verkaufspreis je m², und damit Neubau und Empfehlung', () => {
    const ohne = bewerten(e), mit = bewerten({ ...e, annahmen: { ...e.annahmen, lage: TOPLAGE } });
    expect(TOPLAGE).toBe(0.2);
    expect(mit.neubau!.erloes / ohne.neubau!.erloes).toBeCloseTo(1.2, 2);
    expect(mit.empfehlung).toBeGreaterThan(ohne.empfehlung!);
    expect(mit.chancen.some(c => c.startsWith('Toplage: Verkaufspreis 20 %'))).toBe(true);
    expect(ohne.chancen.some(c => c.startsWith('Toplage'))).toBe(false);
  });
  it('ohne Angabe keine Toplage: Aurora rät nicht', () => {
    expect(CALC_ANNAHMEN.lage).toBeUndefined();
  });
});

// Julian, 2. Dezember, Dietlikerstrasse 52 in Kloten: «450 pro m² vermieten»,
// «Investoren kaufen das zu 3.1 % Bruttorendite», «6500 Baukosten», «Gewinn 2500»,
// dazu der Familienwohnungsbonus der BZO Kloten (Art. 23, +10 %).
// Die Wohnzone W4 in Kloten, wie der Zonenplan des Kantons sie nennt (abgerufen am 2. Dezember).
const w4: ZonenRegeln = {
  ...zone, bezeichnung: 'Wohnzone, 4-geschossig', abkuerzung: 'W4', gemeinde: 'Kloten', az: 1, vollgeschosse: 4, dachgeschosse: 1, untergeschosse: 1,
  dokument: 'https://oerebdocs.zh.ch/documents?docid=2664,2283,2284,2285,2286,2287,2288,2293,5484', bauzone: true,
};

describe('CALC YOU LATER: Anlegerrechnung Kloten und Familienbonus', () => {
  const kloten: CalcEingabe = { ...leer, grundlage: { ...leer.grundlage, zone: w4 }, umfeld: { gemeinde: 'Kloten' } };

  it('rechnet je m² Nutzfläche 450 ÷ 3.1 % minus 6 500 Bau und 2 500 Gewinn', () => {
    const m = bewerten(kloten).neubauMiete!;
    expect(m.miete).toBeCloseTo(37.5, 6);
    expect(m.rendite).toBe(0.031);
    expect(m.baukostenJeM2).toBe(6500);
    expect(m.gewinnJeM2).toBe(2500);
    // 450 ÷ 0.031 = 14 516.13; minus 6 500 und 2 500 = 5 516.13 je m² Nutzfläche.
    expect(m.landwert / m.hnf).toBeCloseTo(450 / 0.031 - 6500 - 2500, 6);
    expect(m.mieteQuelle).toMatch(/Julian, 2\. Dezember/);
  });

  it('ausserhalb von Kloten bleibt die bisherige Rechnung', () => {
    const m = bewerten(leer).neubauMiete!;
    expect(m.rendite).toBe(0.04);
    expect(m.gewinnJeM2).toBeNull();
  });

  it('wo die Bauordnung ihn kennt, rechnet der Familienbonus von selbst mit: 10 % mehr Nutzfläche', () => {
    // Julian, 2. Dezember: «unsere Formel dann auch anpassen mit den anderen, da muss auch das rein».
    const mit = bewerten(kloten);
    const ohne = bewerten({ ...kloten, annahmen: { ...kloten.annahmen, familieAus: true } });
    // 1 000 × 1.0 ÷ 4 × 4.66 × 0.77 = 897.05 m²; mit Bonus 986.76 m².
    expect(ohne.neubau!.hnf).toBeCloseTo(897.05, 6);
    expect(mit.neubau!.hnf).toBeCloseTo(897.05 * 1.1, 6);
    expect(mit.chancen).toContain('Familienbonus gerechnet: 10 % mehr Nutzfläche (Art. 23); die Bedingungen stehen unter «Bauordnung».');
    expect(ohne.chancen).toContain('Familienbonus nicht gerechnet: 10 % mehr Ausnützung wären 90 m² mehr Nutzfläche (Art. 23).');
    expect(mit.bauordnung!.boni.find(x => x.titel === 'Familienwohnungen')!.stand).toBe('gerechnet');
    expect(ohne.bauordnung!.boni.find(x => x.titel === 'Familienwohnungen')!.stand).toBe('moeglich');
    // Von Hand gesetzt gilt dasselbe; Projektzahlen kennen ihren eigenen Bonus, dort zählt er nicht dazu.
    expect(bewerten({ ...kloten, annahmen: { ...kloten.annahmen, familienBonus: 0.1 } }).neubau!.hnf).toBeCloseTo(mit.neubau!.hnf, 6);
    const projekt = bewerten({ ...kloten, hand: { projektHnf: 2000 } });
    expect(projekt.neubau!.hnf).toBe(2000);
    expect(projekt.bauordnung!.boni.find(x => x.titel === 'Familienwohnungen')!.text).toBe('offen: Nutzfläche laut Projekt');
    // Ausserhalb einer eingelesenen Bauordnung rechnet kein Bonus von selbst.
    expect(bewerten({ ...kloten, umfeld: { gemeinde: 'Opfikon' } }).neubau!.hnf).toBeCloseTo(897.05, 6);
  });

  it('ab 3 000 m² zählt die Arealüberbauung auch für eine Parzelle; von zwei Boni rechnet einer', () => {
    const gross: CalcEingabe = { ...kloten, grundlage: { ...kloten.grundlage, flaeche: 3804 } };
    const basis = 3804 / 4 * 4.66 * 0.77;
    // Familien- und Arealbonus je 10 %: gerechnet sind 10 %, nicht 21 %. Ob beide gelten, sagt die Bauordnung nicht.
    const o = bewerten(gross);
    expect(o.neubau!.hnf).toBeCloseTo(basis * 1.1, 6);
    expect(o.bauordnung!.boni.map(x => `${x.titel}: ${x.text}`)).toEqual(['Familienwohnungen: gerechnet', 'Arealüberbauung: nicht zusätzlich gerechnet']);
    expect(o.chancen).toContain('Familien- und Arealbonus zusammen wären 341 m² mehr Nutzfläche: gerechnet ist einer, ob beide zusammen gelten, sagt die Bauordnung nicht.');
    // Ohne Familienbonus zählt der Arealbonus, mit Artikel.
    const areal = bewerten({ ...gross, annahmen: { ...gross.annahmen, familieAus: true } });
    expect(areal.neubau!.hnf).toBeCloseTo(basis * 1.1, 6);
    expect(areal.chancen).toContain("Arealüberbauung gerechnet: 10 % mehr Nutzfläche (Art. 39 bis 41), das Grundstück misst 3'804 m².");
    expect(areal.bauordnung!.stufen[1]).toMatchObject({ titel: 'mit Arealbonus (+10 %)', gerechnet: true });
    // Zwei Parzellen zusammen über 3 000 m²: derselbe Massstab wie bei einer.
    const z = bewerten({ ...kloten, grundlage: { ...kloten.grundlage, flaeche: 1889 }, nachbarn: [{ egrid: 'CH000000000077', nummer: '77', flaeche: 1500, zone: w4, gebaeude: [] }] }).zusammen!;
    expect(z.bonus).toBe(0);
    expect(z.hnf).toBeCloseTo(3389 / 4 * 4.66 * 0.77 * 1.1, 6);
    expect(z.chancen![0]).toBe("Mit Parzelle 77 sind es 3'389 m²: eine Arealüberbauung wäre möglich. Gerechnet ist der Familienbonus; ob beide Boni zusammen gelten, sagt die Bauordnung nicht.");
  });

  it('wo die Bauordnung nicht gelesen ist, steht der Familienbonus als Risiko da', () => {
    const o = bewerten({ ...leer, umfeld: { gemeinde: 'Muster' }, annahmen: { ...leer.annahmen, familienBonus: 0.1 } });
    expect(o.bauordnung!.eingelesen).toBe(false);
    expect(o.bauordnung!.boni).toEqual([]);
    expect(o.bauordnung!.hinweise[0]).toMatch(/^Die Bauordnung von Muster ist nicht eingelesen/);
    expect(o.risiken).toContain('Familienbonus gerechnet (10 % mehr Nutzfläche): ob die Bauordnung von Muster ihn kennt, ist nicht geprüft.');
    // Kloten kennt ihn in der Zone L2 nicht (Art. 19).
    const l2 = bewerten({ ...kloten, grundlage: { ...kloten.grundlage, zone: { ...w4, abkuerzung: 'L2', az: 0.33, vollgeschosse: 2 } }, annahmen: { ...kloten.annahmen, familienBonus: 0.1 } });
    expect(l2.risiken).toContain('Familienbonus gerechnet (10 % mehr Nutzfläche): die Zone L2 kennt ihn laut Bauordnung nicht.');
  });
});

/**
 * Julian, 2. Dezember, zur Neubrunnenstrasse 15 in Kloten (Parzelle 1766,
 * 1'889 m², W4): «CHF 4.03 Mio., CHF 2'130 je m² Grundstück: stimmt der
 * Landwert?» und «Tim kommt auf 2'100 HNF, du auf 1'694 m² Praxisformel:
 * erkläre das».
 */
describe('CALC YOU LATER: was die Bauordnung zulässt (Neubrunnenstrasse 15, Kloten)', () => {
  const haus = { grundflaeche: 95, geschosse: 3, baujahr: 1952, wohnungen: 3 };
  const e: CalcEingabe = {
    grundlage: { flaeche: 1889, bebaubarM2: null, zone: w4, gebaeude: [haus, haus, haus, haus, haus], registerVollstaendig: true },
    annahmen: { ...CALC_ANNAHMEN, erloes: 11250 }, kanton: 'ZH', hand: {}, jahr: 2026,
    umfeld: { gemeinde: 'Kloten', land: { m: 2171, q25: 2027, q75: 2460 }, zuerichKm: 8 },
  };
  const o = bewerten(e);
  // Was Julian am 2. Dezember auf der Seite sah, bevor der Familienbonus von selbst mitrechnete.
  const ohne = bewerten({ ...e, annahmen: { ...e.annahmen, familieAus: true } });

  it('nennt den Erlass, die Masse der Zone und die Boni mit Artikel', () => {
    const b = o.bauordnung!;
    expect(b.eingelesen).toBe(true);
    expect(b.titel).toBe('Bau- und Zonenordnung der Stadt Kloten vom 15. Juni 2013');
    expect(b.url).toBe('https://oerebdocs.zh.ch/getDoc?docid=5484');
    expect(b.masse.map(x => `${x.titel} ${x.wert}`)).toEqual(['Ausnützung 100 %', 'Vollgeschosse 4', 'Dachgeschosse, anrechenbar 1', 'Attikageschoss 1', 'Untergeschosse, anrechenbar 1', 'Gebäudehöhe 14.7 m']);
    expect(b.boni.map(x => `${x.titel} ${x.artikel} ${x.stand}`)).toEqual(['Familienwohnungen Art. 23 gerechnet', 'Arealüberbauung Art. 39 bis 41 nicht']);
    // Der Zonenplan des Kantons sagt dasselbe wie die Bauordnung.
    expect(b.abweichungen).toEqual([]);
  });

  it('zeigt Stufe um Stufe, warum Tim auf 2 100 m² kommt und die Formel auf 1 695', () => {
    const s = ohne.bauordnung!.stufen;
    // 1 889 × 1.0 ÷ 4 = 472.25 m² je Vollgeschoss. Formel: × 4.66 × 0.77 = 1 694.5.
    expect(s[0]).toMatchObject({ titel: 'Praxisformel', gerechnet: true });
    expect(s[0].hnf).toBeCloseTo(1694.527, 2);
    // Mit Familienbonus 10 % mehr; mit ganzem Attika 472.25 × 1.1 × 5 × 0.77; mit Untergeschoss × 6.
    expect(s.slice(1, 4).map(x => Math.round(x.hnf))).toEqual([1864, 2000, 2400]);
    // Die Studien an der Dietlikerstrasse: 1.21 bis 1.31 m² je m² Land.
    expect([Math.round(s[4].hnf), Math.round(s[4].bis!)]).toEqual([2286, 2475]);
    expect(ohne.chancen).toContain("Die Bauordnung lässt mehr zu, als gerechnet ist: bis 2'400 m² Nutzfläche statt 1'695 m²; Stufe um Stufe unter «Bauordnung».");
    // Seit der Familienbonus von selbst mitrechnet, steht die Marke auf der zweiten Stufe: 1 864 m².
    expect(o.bauordnung!.stufen.map(x => !!x.gerechnet)).toEqual([false, true, false, false, false]);
    expect(o.neubau!.hnf).toBeCloseTo(1694.527 * 1.1, 2);
    expect(o.chancen).toContain("Die Bauordnung lässt mehr zu, als gerechnet ist: bis 2'400 m² Nutzfläche statt 1'864 m²; Stufe um Stufe unter «Bauordnung».");
  });

  it('misst den Landwert am Markt, der den Preis bestimmt: beim Vermieten dessen Landwert', () => {
    expect(ohne.massgebend).toBe('miete');
    // Dieselben Zahlen wie auf der Seite: Verkaufen CHF 4.03 Mio. (2 130 je m², im Rahmen des Bezahlten),
    // Vermieten CHF 8.99 Mio. (4 760 je m², mehr als das Doppelte), Bestand CHF 6.95 Mio.; Empfehlung 8.09 Mio.
    expect(Math.round(ohne.neubau!.landwert)).toBe(4_032_576);
    expect(Math.round(ohne.neubau!.jeM2 / 10) * 10).toBe(2130);
    expect(Math.round(ohne.neubauMiete!.landwert)).toBe(8_990_982);
    expect(ohne.empfehlung).toBe(8_090_000);
    // Mit dem Familienbonus in der Formel: 1 864 m², Verkaufen 4.47 Mio., Vermieten 9.93 Mio., Empfehlung 8.93 Mio.
    expect(Math.round(o.neubau!.landwert)).toBe(4_471_459);
    expect(Math.round(o.neubauMiete!.landwert)).toBe(9_925_705);
    expect(o.empfehlung).toBe(8_930_000);
    expect(o.risiken).toContain("Der Landwert von CHF 5'250 je m² aus dem Neubau zum Vermieten liegt deutlich über dem, was in Kloten für Bauland bezahlt wird (Median CHF 2'171): Miete, Rendite und Baukosten prüfen.");
    expect(ohne.risiken.some(r => /^Der Landwert von CHF 4.760 je m² aus dem Neubau zum Vermieten liegt deutlich über dem, was in Kloten für Bauland bezahlt wird \(Median CHF 2.171\): Miete, Rendite und Baukosten prüfen\.$/.test(r))).toBe(true);
    expect(ohne.chancen.some(c => c.startsWith('Der Landwert'))).toBe(false);
    // Drei Zehntel mehr Rendite: 762 537 ÷ 0.031 − 762 537 ÷ 0.034 = 2.17 Mio. weniger.
    expect(ohne.risiken).toContain('Der Preis hängt an der Rendite des Anlegers: bei 3.4 statt 3.1 % bleiben CHF 2.17 Mio. weniger für das Land.');
  });
});

describe('CALC YOU LATER: Nachbarn mit der Anlegerrechnung', () => {
  const kloten: CalcEingabe = { ...leer, grundlage: { ...leer.grundlage, flaeche: 739, zone: w4 }, umfeld: { gemeinde: 'Kloten' }, parzelleNr: '2056' };
  const n2055 = { egrid: 'CH000000002055', nummer: '2055', flaeche: 833, zone: w4, gebaeude: [] };

  // Julian, 2. Dezember: «Nachbar 2055 dazunehmen ... er nimmt ihn nicht an». Zusammen
  // rechnete nur das Verkaufen; allein war das Vermieten höher, also lohnte kein Nachbar.
  it('zusammen gilt Verkaufen oder Vermieten, was mehr bringt', () => {
    const allein = bewerten(kloten);
    expect(allein.massgebend).toBe('miete');
    const o = bewerten({ ...kloten, nachbarn: [n2055] });
    expect(o.zusammen!.gesamt!.massgebend).toBe('miete');
    // Gleiche Zone, gleiche Dichte, kein Bonus: zusammen, was beide allein bringen.
    expect(o.zusammen!.landwert).toBeCloseTo(allein.wert! + o.zusammen!.nachbarWert, 3);
  });

  it('angewählt zeigt die ganze Rechnung beide Parzellen als ein Projekt, und die Zahlen gehen auf', () => {
    const o = bewerten({ ...kloten, nachbarn: [n2055] });
    const g = o.zusammen!.gesamt!;
    expect(g.studie.flaeche).toBe(1572);
    expect(g.neubau!.hnf).toBeCloseTo(o.zusammen!.hnf, 6);
    expect(g.neubauMiete!.hnf).toBeCloseTo(o.zusammen!.hnf, 6);
    expect(o.zusammen!.landwert).toBe(g.wert);
    // Welche Parzelle zu welchem Preis: die grössere kostet mehr, zusammen der Wert des Projekts.
    const [p52, p50] = o.zusammen!.parzellen!;
    expect([p52.nummer, p50.nummer]).toEqual(['2056', '2055']);
    expect(p50.wertProjekt).toBeGreaterThan(p52.wertProjekt);
    expect(p52.wertProjekt + p50.wertProjekt).toBeCloseTo(g.wert!, 3);
    // Die Bauordnung des Projekts gilt für beide Parzellen: 1 572 m², noch keine Arealüberbauung.
    expect(g.bauordnung!.boni.find(x => x.titel === 'Arealüberbauung')!.text).toBe("nicht erfüllt: 1'572 m²");
    expect(o.herkunft.map(h => h.titel)).toContain('Parzellen im Projekt');
  });

  it('die Nutzfläche eines gemeinsamen Projekts gilt für beide Parzellen, nicht für eine', () => {
    // Die Studienaufträge zur Dietlikerstrasse 50 und 52 kamen auf rund 2 000 m² für beide Parzellen.
    const o = bewerten({ ...kloten, hand: { projektHnfZusammen: 2000 }, nachbarn: [n2055] });
    const z = o.zusammen!;
    expect(z.projektHand).toBe(true);
    expect(z.hnf).toBe(2000);
    // Allein rechnet diese Parzelle weiter mit ihrer Formel (mit dem Familienbonus der Bauordnung).
    expect(o.neubau!.hnf).toBeCloseTo(739 / 4 * 4.66 * 0.77 * 1.1, 6);
    expect(z.lohnt).toBe(true);
    const [p52, p50] = z.parzellen!;
    // Gleiche Zone: der Preis je m² Land ist für beide derselbe.
    expect(p52.wertProjekt / 739).toBeCloseTo(p50.wertProjekt / 833, 3);
    expect(p52.wertProjekt + p50.wertProjekt).toBeCloseTo(2000 * (450 / 0.031 - 6500 - 2500), 3);
    expect(o.empfehlung).toBe(p52.empfehlung);
    expect(o.chancen.some(c => c.startsWith("Mit Parzelle 2055 als ein Projekt, gerechnet mit dessen Nutzfläche von Hand: 2'000 m²"))).toBe(true);
  });
});

/**
 * 2. Dezember, aus der Gegenprüfung zur Parzelle 6425: bestimmt der Bestand den Preis, bewertet doch ein Neubau das
 * Land (wN), und zwar das Vermieten, sobald es mehr bringt als das Verkaufen. Die Sätze zum Land kamen trotzdem aus
 * dem Verkaufen: «bleibt nichts für das Land» stand neben CHF 3.05 Mio. Land aus dem Vermieten.
 */
describe('CALC YOU LATER: der Bestand bestimmt den Preis, das Vermieten bewertet das Land', () => {
  // Mehrfamilienhaus von 1985, 8 Wohnungen zu 80 m²: nach seiner Fläche mehr wert als das Land.
  const haus = { egid: '1', baujahr: 1985, grundflaeche: 220, geschosse: 4, wohnungen: 8, kategorie: 1020,
    wohnungsliste: Array.from({ length: 8 }, (_, i) => ({ id: `w${i}`, nr: String(i + 1), geschoss: null, zimmer: 3, flaeche: 80 })) } as unknown as Gebaeude;
  const e: CalcEingabe = {
    grundlage: { flaeche: 600, bebaubarM2: null, zone: w4, gebaeude: [haus], registerVollstaendig: true },
    annahmen: { ...CALC_ANNAHMEN, erloes: 11250 }, kanton: 'ZH', hand: {}, jahr: 2026, parzelleNr: '1',
    umfeld: { gemeinde: 'Kloten', neigung: 14.8, zuerichKm: 8.3 },
  };

  it('Sätze und Zuschläge kommen aus dem Vermieten, nicht aus dem Verkaufen', () => {
    const b = bewerten(e);
    expect(b.massgebend).toBe('bestand');
    expect(b.neubau!.landwert).toBeLessThan(0);
    expect(b.neubauMiete!.landwert).toBeGreaterThan(3_000_000);
    const alle = b.risiken.join('\n');
    expect(alle).not.toMatch(/bleibt nach Baukosten und Gewinn nichts für das Land/);
    // Im Landwert aus dem Vermieten steckt kein Zuschlag: was er kosten würde, steht als Zahl da.
    expect(alle).not.toMatch(/Kleines Projekt|höher gerechnet/);
    expect(alle).toMatch(/Die Anlegerrechnung rechnet CHF 6.500 Baukosten je m² ohne Zuschläge\. .*wären es CHF 9.920 je m²: CHF 2[.,]02 Mio\. weniger für das Land\./);
    expect(alle).toMatch(/ist das Haus CHF 2[.,]14 Mio\. mehr wert als das Land/);
    // Der Hebel «Rendite des Anlegers» gehört zum Preis: den bestimmt hier der Bestand.
    expect(alle).not.toMatch(/Der Preis hängt an der Rendite des Anlegers/);
  });

  it('der Landpreis der Gemeinde wird am Landwert aus dem Vermieten gemessen', () => {
    const b = bewerten({ ...e, umfeld: { ...e.umfeld, land: { m: 2171, q25: 1500, q75: 2800 } } as CalcEingabe['umfeld'] });
    const alle = b.risiken.join('\n');
    expect(alle).not.toMatch(/als die Rechnung hergibt \(CHF -/);
    expect(alle).toMatch(/Der Landwert von CHF 5.080 je m² aus dem Neubau zum Vermieten liegt deutlich über dem/);
  });
});

/**
 * Langstrasse 191 (15. Dezember, Julian: «kann nicht sein, dass Hauptnutzfläche 75 m² ist, weil es ja vier
 * Wohnungen hat ... chegge auch die Stöcke»). So steht das Haus am 15. Dezember im Gebäuderegister: Kategorie 1030
 * (Wohngebäude mit Nebennutzung), Baujahr 1911, 120 m² Grundfläche, 7 Geschosse, fünf Wohnungen im 1. bis
 * 4. Stock (73, 73, 70, 65 und 73 m²), keine im Parterre. Quartiererhaltungszone ohne Ziffer, 237 m² Land.
 */
describe('CALC YOU LATER: Wohnhaus mit Laden im Parterre (Langstrasse 191)', () => {
  const stock = ['2. Stock', '3. Stock', '4. Stock', '4. Stock', '1. Stock'];
  const whg = [73, 73, 70, 65, 73].map((f, i) => ({ id: `l-${i}`, nr: String(i), geschoss: stock[i], zimmer: i === 2 || i === 3 ? 2 : 4, flaeche: f }));
  const haus = { grundflaeche: 120, geschosse: 7, baujahr: 1911, wohnungen: 5, kategorie: 1030, wohnungsliste: whg };
  const qi: ZonenRegeln = { ...zone, bezeichnung: 'Quartiererhaltungszone I', abkuerzung: 'QI/4c', az: null, vollgeschosse: 4, dachgeschosse: 1 };
  const e: CalcEingabe = {
    ...leer, kanton: 'ZH', annahmen: { ...leer.annahmen, erloes: 21_000 }, umfeld: { ...leer.umfeld, gemeinde: 'Zürich' },
    grundlage: { ...leer.grundlage, flaeche: 237, bebaubarM2: 32, zone: qi, gebaeude: [haus] },
  };

  it('das Parterre ohne Wohnung zählt als Gewerbe mit: Wohnungen 354 m² und 120 × 0.77 m² darunter', () => {
    const b = bewerten(e);
    expect(b.bestand!.flaecheWohnungen).toBe(354);
    expect(b.bestand!.flaecheArt).toBe('gemischt');
    expect(b.bestand!.flaeche).toBeCloseTo(354 + 120 * 0.77, 6);
    expect(b.bestand!.wohnungen).toBe(5);
    expect(b.massgebend).toBe('bestand');
  });

  it('mit einer Wohnung im Parterre oder einem anderen Haustyp bleibt es bei den Wohnungen', () => {
    const parterre = whg.map((w, i) => (i === 4 ? { ...w, geschoss: 'Parterre' } : w));
    expect(bewerten({ ...e, grundlage: { ...e.grundlage, gebaeude: [{ ...haus, wohnungsliste: parterre }] } }).bestand!.flaeche).toBe(354);
    expect(bewerten({ ...e, grundlage: { ...e.grundlage, gebaeude: [{ ...haus, kategorie: 1025 }] } }).bestand!.flaeche).toBe(354);
    // Ohne Angabe zum Stock wird nichts dazugezählt.
    expect(bewerten({ ...e, grundlage: { ...e.grundlage, gebaeude: [{ ...haus, wohnungsliste: whg.map(w => ({ ...w, geschoss: null })) }] } }).bestand!.flaeche).toBe(354);
  });
});

/**
 * Ist-Wert (15. Dezember, Julian: «nicht nur auf den Neubau, sondern auch Ist-Preis ... Objekte, die können wir nicht
 * neu bauen, was der Wert einfach so ist»). Kehlhofstrasse 22 in Maur, wie das Gebäuderegister sie am 15. Dezember
 * führt: Kategorie 1030, Baujahr 1810, 401 m² Grundfläche, 3 Geschosse, zwei Wohnungen im 1. und 2. Stock (75 und
 * 69 m²). Einfamilienhäuser in Maur: Median CHF 2.42 Mio. (amtlich). Vorher rechnete CALC hier nur den Neubau.
 */
describe('CALC YOU LATER: Ist-Wert eines Hauses mit zwei Wohnungen (Kehlhofstrasse 22, Maur)', () => {
  const whg = [{ id: 'k-0', nr: '0', geschoss: '1. Stock', zimmer: 3, flaeche: 75 }, { id: 'k-1', nr: '1', geschoss: '2. Stock', zimmer: 3, flaeche: 69 }];
  const haus = { grundflaeche: 401, geschosse: 3, baujahr: 1810, wohnungen: 2, kategorie: 1030, wohnungsliste: whg };
  const e: CalcEingabe = {
    ...leer, kanton: 'ZH', umfeld: { ...leer.umfeld, gemeinde: 'Maur', efh: { m: 2_420_000 } },
    grundlage: { ...leer.grundlage, gebaeude: [haus] },
  };

  it('das Haus hat einen Wert, wie es dasteht: der Median der Einfamilienhäuser, wo er mehr ist als Ertrag und Fläche', () => {
    const h = bewerten(e).bestand!;
    expect(h.wertVergleich).toBe(2_420_000);
    expect(h.wertArt).toBe('vergleich');
    expect(h.wert).toBe(2_420_000);
    expect(h.vergleichOrt).toBe('Maur');
    // Die Scheune im Parterre ist kein Laden: gezählt werden die Wohnungen.
    expect(h.flaeche).toBe(144);
    expect(bewerten(e).risiken.some(r => r.includes('Median der Einfamilienhäuser in Maur') && r.includes('Haus besichtigen'))).toBe(true);
  });

  it('ohne amtlichen Vergleich zählen Ertrag und Fläche; ohne Haus gibt es keinen Bestand', () => {
    const ohne = bewerten({ ...e, umfeld: { ...e.umfeld, efh: null } }).bestand!;
    expect(ohne.wertVergleich).toBeNull();
    expect(ohne.wertArt).not.toBe('vergleich');
    expect(bewerten({ ...e, grundlage: { ...e.grundlage, gebaeude: [] } }).bestand).toBeNull();
  });

  it('ein Haus mit Gewerbe (1040) wird nicht wie ein Einfamilienhaus bewertet', () => {
    const h = bewerten({ ...e, grundlage: { ...e.grundlage, gebaeude: [{ ...haus, kategorie: 1040 }] } }).bestand;
    expect(h?.wertVergleich ?? null).toBeNull();
  });
});
