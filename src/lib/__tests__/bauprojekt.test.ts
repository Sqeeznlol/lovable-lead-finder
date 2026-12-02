import { describe, expect, it, vi } from 'vitest';
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
import { projektAus, projektMix, projektSatz, projektZaehlt, registerLink } from '@/lib/bauprojekt';
import { bewerten, CALC_ANNAHMEN, type CalcEingabe } from '@/lib/calc';
import { belege, nichtMehrOeffentlich } from '@/lib/baugesuch-belege';
import type { ZonenRegeln } from '@/lib/machbarkeit';

/**
 * Ein bewilligtes Projekt geht jeder eigenen Rechnung vor (Julian,
 * 18. November). Die Einträge sind gekürzt aus der Antwort des Registers
 * vom 18. November für Kloten: Dietlikerstrasse 49 bewilligt (20
 * Wohnungen, 5 Geschosse), die Tiefgarage 49.1 ohne Wohnungen, Amselweg 7
 * projektiert, Dietlikerstrasse 52 bestehend.
 */
const wohnungen49 = [60, 96, 64, 96, 60, 96, 64, 96, 60, 96, 64, 96, 60, 96, 64, 96, 60, 96, 64, 96];
const d49 = { featureId: '192104376_0', attributes: { egid: '192104376', gstat: 1002, gastw: 5, ganzwhg: 20, garea: 412, warea: wohnungen49, strname_deinr: 'Dietlikerstrasse 49', gexpdat: '16.11.2026' } };
const garage = { featureId: '192105502_0', attributes: { egid: '192105502', gstat: 1002, gastw: 1, ganzwhg: null, garea: null, strname_deinr: 'Dietlikerstrasse 49.1', gexpdat: '16.11.2026' } };
const a7 = { featureId: '192064541_0', attributes: { egid: '192064541', gstat: 1001, gastw: 5, ganzwhg: 19, garea: 444,
  warea: [120, 66, 66, 108, 120, 66, 66, 120, 120, 66, 66, 120, 120, 66, 66, 120, 115, 66, 115], strname_deinr: 'Amselweg 7', gexpdat: '16.11.2026' } };
const d52 = { featureId: '21388_0', attributes: { egid: '21388', gstat: 1004, gastw: 3, ganzwhg: 6, garea: 164, gbauj: 1960 } };

describe('Projekt aus dem Gebäuderegister', () => {
  it('bestehende Gebäude sind kein Projekt', () => {
    expect(projektAus([d52])).toBeNull();
    expect(projektAus([{ attributes: { gstat: 1007 } }, { attributes: { gstat: 1008 } }])).toBeNull();
  });

  it('bewilligt: Wohnungen, Wohnfläche und Geschosse; die Tiefgarage zählt nicht als Neubau', () => {
    const p = projektAus([d49, garage, d52])!;
    expect(p.status).toBe('bewilligt');
    expect(p.gebaeude).toBe(1);
    expect(p.wohnungen).toBe(20);
    expect(p.wohnflaeche).toBe(1580);
    expect(p.geschosse).toBe(5);
    expect(p.stand).toBe('16.11.2026');
    expect(projektSatz(p)).toBe(`Bewilligt: ein Neubau mit 20 Wohnungen, rund ${(1580).toLocaleString('de-CH')} m² Wohnfläche, 5 Geschosse`);
  });

  it('ein Gebäude mit zwei Eingängen zählt einmal', () => {
    const p = projektAus([d49, { ...d49, featureId: '192104376_1' }])!;
    expect(p.wohnungen).toBe(20);
    expect(p.bauten).toHaveLength(1);
  });

  it('der weiteste Stand gilt; fehlt bei einem Bau die Fläche, keine halbe Summe', () => {
    const p = projektAus([a7, d49])!;
    expect(p.status).toBe('bewilligt');
    expect(p.wohnungen).toBe(39);
    expect(projektAus([d49, { ...a7, attributes: { ...a7.attributes, warea: undefined } }])!.wohnflaeche).toBeNull();
  });

  it('nur ein bewilligtes oder begonnenes Projekt mit Fläche ersetzt die Formel', () => {
    expect(projektZaehlt(projektAus([d49]))).toBe(true);
    expect(projektZaehlt(projektAus([a7]))).toBe(false);
    expect(projektZaehlt(projektAus([{ ...d49, attributes: { ...d49.attributes, gstat: 1003 } }]))).toBe(true);
    expect(projektZaehlt(null)).toBe(false);
  });

  it('der Link öffnet den Bau im Kartenviewer des Bundes mit seinen Angaben', () => {
    expect(registerLink('192104376_0')).toBe('https://map.geo.admin.ch/#/map?lang=de&z=12&bgLayer=ch.swisstopo.swissimage&layers=ch.bfs.gebaeude_wohnungs_register@features=192104376_0&featureInfo=bottomPanel');
  });
});

const zone: ZonenRegeln = {
  bezeichnung: 'Wohnzone 4', abkuerzung: 'W4', gemeinde: 'Kloten', az: 0.9, bmz: null, uez: null, vollgeschosse: 4, dachgeschosse: 1,
  untergeschosse: null, hoehe: null, hoeheArt: null, wohnanteilMin: null, rechtsstatus: 'inKraft', dokument: null, quelle: 'kanton',
};
const e: CalcEingabe = {
  grundlage: { flaeche: 1200, bebaubarM2: 600, zone, gebaeude: [], registerVollstaendig: true },
  annahmen: CALC_ANNAHMEN, kanton: 'ZH', hand: {}, umfeld: {}, jahr: 2026,
};

describe('Rechnung mit bewilligtem Projekt', () => {
  const ohne = bewerten(e).neubau!;
  const mit = bewerten({ ...e, projekt: projektAus([d49, garage]) }).neubau!;

  it('rechnet mit Wohnfläche und Wohnungen des Projekts, nicht mit der Formel', () => {
    expect(ohne.projekt).toBe(false);
    expect(mit.projekt).toBe(true);
    expect(mit.hnf).toBe(1580);
    expect(mit.wohnungen).toBe(20);
    expect(mit.hnfFormel).toBeCloseTo(ohne.hnf, 6);
    expect(mit.erloes).toBeCloseTo(1580 * CALC_ANNAHMEN.erloes, 3);
    expect(mit.hnfText).toMatch(/^Bewilligt: ein Neubau mit 20 Wohnungen.*Gebäuderegister, Stand 16\.11\.2026/);
  });

  it('nennt das Projekt mit Zahl als erste Chance und den Abschnitt in der Herkunft', () => {
    const b = bewerten({ ...e, projekt: projektAus([d49]) });
    expect(b.chancen[0]).toMatch(/^Bewilligt: ein Neubau mit 20 Wohnungen.*Gerechnet ist mit diesem Projekt .*die Formel ergäbe/);
    expect(b.herkunft[0].titel).toBe('Bewilligtes Projekt (Gebäuderegister)');
  });

  it('ein nur eingereichtes Projekt: die Formel rechnet, das Projekt steht bei den Risiken', () => {
    const b = bewerten({ ...e, projekt: projektAus([a7]) });
    expect(b.neubau!.projekt).toBe(false);
    expect(b.neubau!.hnf).toBeCloseTo(ohne.hnf, 6);
    expect(b.risiken[0]).toMatch(/^Eingereicht: ein Neubau mit 19 Wohnungen.*gerechnet ist nach der Formel/);
  });

  it('der Nachbar rechnet ohne das Projekt der Hauptparzelle', () => {
    const b = bewerten({ ...e, projekt: projektAus([d49]), nachbarn: [{ egrid: 'CH000000000001', nummer: '2', flaeche: 800, zone, gebaeude: [] }] });
    const allein = bewerten({ ...e, grundlage: { flaeche: 800, bebaubarM2: null, zone, gebaeude: [], registerVollstaendig: true } });
    expect(b.zusammen!.teile[0].wertAllein).toBeCloseTo(allein.wert!, 3);
  });
});

/**
 * Parzelle 6425 in Kloten (2. Dezember, Julian: «6425 Parzelle will ich
 * rechnen in Kloten»), aus der Antwort des Registers vom selben Tag:
 * Dietlikerstrasse 51 bewilligt, 16 Wohnungen mit Zimmern und Flächen.
 * Daneben Parzelle 6424 mit der Dietlikerstrasse 49 (oben). Eine
 * Gegenprüfung fand an diesem Fall, was hier festgehalten ist.
 */
const d51 = { featureId: '192104377_0', attributes: { egid: '192104377', gstat: 1002, gastw: 5, ganzwhg: 16, strname_deinr: 'Dietlikerstrasse 51', gexpdat: '02.12.2026',
  wazim: [3, 4, 2, 2, 3, 4, 4, 3, 4, 4, 3, 4, 4, 3, 4, 4], warea: [84, 103, 53, 47, 84, 103, 104, 84, 103, 104, 84, 103, 104, 84, 103, 104] } };
const w4: ZonenRegeln = { ...zone, az: 1, untergeschosse: 1, hoehe: 14.7, hoeheArt: 'Gebäudehöhe' };
const p6425: CalcEingabe = {
  grundlage: { flaeche: 1206, bebaubarM2: null, zone: w4, gebaeude: [], registerVollstaendig: true },
  annahmen: { ...CALC_ANNAHMEN, erloes: 11250 }, kanton: 'ZH', hand: {}, jahr: 2026, parzelleNr: '6425',
  umfeld: { gemeinde: 'Kloten', neigung: 14.8, zuerichKm: 8.3 }, projekt: projektAus([d51]),
};

describe('Parzelle 6425 in Kloten: bewilligtes Projekt, Vermieten bestimmt den Preis', () => {
  const b = bewerten(p6425);
  const alle = [...b.chancen, ...b.risiken].join('\n');

  it('das Register nennt jede Wohnung: 9 von 16 ab 4 Zimmern, 931 von 1 451 m²', () => {
    expect(projektMix(p6425.projekt, 4)).toEqual({ wohnungen: 16, gross: 9, flaeche: 1451, flaecheGross: 931 });
    // Fehlt eine Angabe oder eine Wohnung, wird nichts gemessen.
    expect(projektMix(projektAus([d49]), 4)).toBeNull();
    expect(projektMix(projektAus([{ ...d51, attributes: { ...d51.attributes, ganzwhg: 17 } }]), 4)).toBeNull();
    expect(projektMix(null, 4)).toBeNull();
  });

  it('rechnet mit dem Projekt; mit dem Hang kostet der Bau 7 040 je m², ohne Zuschlag für kleine Projekte', () => {
    expect(b.neubau!.hnf).toBe(1451);
    // 6 000 × 1.10 Hang × 1.067 Nähe zu Zürich = 7 042, gerundet 7 040; 10.2 Mio. liegen über der Grenze von 10 Mio.
    expect(b.neubau!.kosten).toMatchObject({ grund: 6000, hang: 0.1, klein: 0, jeM2: 7040 });
    expect(b.neubau!.landwert).toBeCloseTo(1451 * (11250 * 0.8 - 7040), 3);
    // Vermieten: 450 ÷ 3.1 % − 6 500 − 2 500 je m², ohne Zuschläge (Julians Kette).
    expect(b.neubauMiete!.landwert).toBeCloseTo(1451 * (450 / 0.031 - 9000), 3);
    expect(b.massgebend).toBe('miete');
    expect(b.empfehlung).toBe(7_200_000);
  });

  it('Zuschläge und Wohnungspreis stehen nur da, wo sie im Preis stecken', () => {
    // Bis zum 2. Dezember: «Kleines Projekt ... 30 % teurer gerechnet» unter einem Preis aus dem Vermieten.
    expect(alle).not.toMatch(/Kleines Projekt|höher gerechnet|Vorsichtig gerechnet|Tief gerechnet|Die Rechnung verkauft/);
    expect(b.neubauMiete!.zuschlaege).toMatchObject({ hang: 0.1, klein: 0, jeM2: 7630, gerechnet: false });
    const satz = b.risiken.find(x => x.startsWith('Die Anlegerrechnung'))!;
    expect(satz).toMatch(/^Die Anlegerrechnung rechnet CHF 6.500 Baukosten je m² ohne Zuschläge\. Mit den Zuschlägen, die sonst gelten \(\+10 % Hang, das Gelände steigt um 15 %; \+6[.,]7 % Nähe zu Zürich\), wären es CHF 7.630 je m²: CHF 1[.,]64 Mio\. weniger für das Land\.$/);
    // Wo das Vermieten die Zuschläge selbst rechnet (ausserhalb der Kette), stehen sie wie bisher da.
    const ohneKette = bewerten({ ...p6425, umfeld: { ...p6425.umfeld, gemeinde: 'Opfikon' }, annahmen: { ...p6425.annahmen, erloes: 6000, mieteNeubauJahr: 600, renditeNeubau: 0.031 } });
    expect(ohneKette.massgebend).toBe('miete');
    expect(ohneKette.neubauMiete!.zuschlaege).toMatchObject({ gerechnet: true, jeM2: 7630 });
    expect(ohneKette.neubauMiete!.baukostenJeM2).toBe(7630);
    expect(ohneKette.risiken.join('\n')).toMatch(/Hanglage: das Gelände steigt um 15 %, die Baukosten sind 10 % höher gerechnet/);
    expect(ohneKette.risiken.join('\n')).not.toMatch(/Die Anlegerrechnung/);
  });

  it('der Familienbonus ist am Projekt gemessen statt «offen»', () => {
    const f = b.bauordnung!.boni.find(x => x.titel === 'Familienwohnungen')!;
    expect(f).toMatchObject({ stand: 'erfuellt', text: 'im Projekt erfüllt', detail: 'Bewilligtes Projekt: 9 von 16 Wohnungen ab 4 Zimmern, 64 % der Wohnfläche (Gebäuderegister)' });
    // Genau die Hälfte genügt nicht: Art. 23 verlangt mehr als 50 %.
    const halb = { ...d51, attributes: { ...d51.attributes, wazim: [4, 4, 4, 4, 4, 4, 4, 4, 3, 3, 3, 3, 3, 3, 3, 3] } };
    expect(bewerten({ ...p6425, projekt: projektAus([halb]) }).bauordnung!.boni[0]).toMatchObject({ stand: 'nicht', text: 'im Projekt nicht erfüllt' });
    // Ein Entwurf von früher kennt die Wohnungen nicht: dort bleibt es offen.
    const alt = { ...p6425.projekt!, whg: undefined };
    expect(bewerten({ ...p6425, projekt: alt }).bauordnung!.boni[0]).toMatchObject({ stand: 'moeglich', text: 'offen: Nutzfläche laut Projekt' });
  });

  it('die Stufen nennen das Projekt, mit dem gerechnet ist, und keine «Obergrenze» unter dem Erreichten', () => {
    const s = b.bauordnung!.stufen;
    expect(s.map(x => x.titel)).toEqual(['Praxisformel', 'mit Familienbonus (+10 %)', 'mit ganzem Attika- oder Dachgeschoss', 'dazu ein anrechenbares Untergeschoss', 'in Projekten erreicht', 'Bewilligtes Projekt']);
    expect(s.filter(x => x.gerechnet)).toEqual([{ titel: 'Bewilligtes Projekt', hnf: 1451, text: 'Wohnfläche laut Gebäuderegister', gerechnet: true, projekt: true }]);
    expect(s[4].text).toMatch(/umgerechnet auf dieses Grundstück$/);
    expect(s[3].text).toMatch(/^rechnerisch das Höchste bei 77 % Nutzfläche/);
    expect(b.herkunft.map(x => x.titel)).toContain('Hauptnutzfläche nach Praxisformel (zum Vergleich: gerechnet ist das Projekt)');
  });

  it('ein Projekt auf der Nachbarparzelle steht als Risiko da: ein Gesuch, eine Tiefgarage', () => {
    expect(alle).not.toMatch(/Auch auf Parzelle/);
    const n = projektAus([d49, garage])!;
    const mit = bewerten({ ...p6425, projektNachbarn: [{ nummer: '6424', status: n.status, wohnungen: n.wohnungen, wohnflaeche: n.wohnflaeche }] });
    expect(mit.risiken.find(x => x.startsWith('Auch auf'))).toMatch(/^Auch auf Parzelle 6424 führt das Register ein Projekt \(bewilligt, 20 Wohnungen, 1.580 m² Wohnfläche\)\. Liegen beide in einem Gesuch, etwa mit gemeinsamer Tiefgarage, lässt sich diese Parzelle nicht ohne die andere bauen: Eigentümer und Dienstbarkeiten klären oder beide zusammen rechnen\.$/);
  });

  it('zusammen gerechnet zählt auch beim Nachbarn das bewilligte Projekt, nicht die Formel', () => {
    const nachbar = { egrid: 'CH000000006424', nummer: '6424', flaeche: 1284, zone: w4, gebaeude: [], projekt: projektAus([d49, garage]) };
    const z = bewerten({ ...p6425, nachbarn: [nachbar] }).zusammen!;
    expect(z.parzellen!.map(p => p.hnf)).toEqual([1451, 1580]);
    expect(z.hnf).toBe(3031);
    expect(z.gesamt!.neubau!.hnf).toBe(3031);
    expect(z.gesamt!.bauordnung!.stufen.find(x => x.gerechnet)).toMatchObject({ titel: 'Bewilligte Projekte aller Parzellen', hnf: 3031 });
    expect(z.chancen![0]).toMatch(/^Mit Parzelle 6424 als ein Projekt: gerechnet ist mit den bewilligten Projekten aller Parzellen, zusammen 3.031 m² Wohnfläche \(Gebäuderegister\)\.$/);
    // Bewilligte Projekte haben ihre Pläne: der Hinweis auf den fehlenden Umriss gehört nicht dazu.
    expect(z.risiken!.join('\n')).not.toMatch(/Ohne Umriss gerechnet/);
    // Hat nur der Nachbar ein Projekt, steht es bei ihm.
    const nur = bewerten({ ...p6425, projekt: null, nachbarn: [nachbar] }).zusammen!;
    expect(nur.chancen!.join('\n')).toMatch(/Parzelle 6424 rechnet mit ihrem bewilligten Projekt \(1.580 m² Wohnfläche, Gebäuderegister\), nicht mit der Formel\./);
    // Ohne Projekt rechnet derselbe Nachbar nach der Formel: 1 284 × 1.0 ÷ 4 × 4.66 × 0.77, mit Familienbonus.
    const ohne = bewerten({ ...p6425, nachbarn: [{ ...nachbar, projekt: null }] }).zusammen!;
    expect(ohne.parzellen![1].hnf).toBeCloseTo(1284 / 4 * 4.66 * 0.77 * 1.1, 6);
    // Diese Parzelle von Hand, der Nachbar aus dem Register: auch dann rechnet keine Formel und kein Familienbonus.
    const hand = bewerten({ ...p6425, projekt: null, hand: { projektHnf: 1500 }, nachbarn: [nachbar] }).zusammen!;
    expect(hand.hnf).toBe(3080);
    expect(hand.gesamt!.bauordnung!.boni.find(x => x.titel === 'Familienwohnungen')).toMatchObject({ stand: 'moeglich', text: 'offen: Nutzfläche laut Projekt' });
    expect(hand.chancen!.join('\n')).not.toMatch(/Familienbonus gerechnet/);
    expect(hand.gesamt!.bauordnung!.stufen.find(x => x.gerechnet)).toMatchObject({ titel: 'Projekte aller Parzellen', hnf: 3080, text: 'diese Parzelle von Hand, die übrigen laut Gebäuderegister' });
    // Eine gemeinsame Nutzfläche von Hand steht neben der Summe der Projekte, nicht neben «der Formel».
    const handZ = bewerten({ ...p6425, hand: { projektHnfZusammen: 3300 }, nachbarn: [nachbar] }).zusammen!;
    expect(handZ.chancen![0]).toMatch(/Nutzfläche von Hand: 3.300 m²; die Parzellen einzeln ergäben zusammen 3.031 m²\.$/);
  });

  // Ab der Arealfläche (3 000 m²) bekam auch bewilligte Wohnfläche 10 % Arealbonus: 3 334 m² standen als
  // «Gebäuderegister» da, wo das Register 3 031 m² führt, und die Empfehlung stieg um CHF 720 000.
  it('ab 3 000 m² zusammen bekommt die Wohnfläche eines Projekts keinen Arealbonus: die Summe bleibt die des Registers', () => {
    const nachbar = { egrid: 'CH000000006424', nummer: '6424', flaeche: 1900, zone: w4, gebaeude: [], projekt: projektAus([d49, garage]) };
    const b = bewerten({ ...p6425, nachbarn: [nachbar] }), z = b.zusammen!;
    expect(z.flaeche).toBe(3106);
    expect(z.hnf).toBe(3031);
    expect(z.bonus).toBe(0);
    expect(z.lohnt).toBe(false);
    expect(b.empfehlung).toBe(7_200_000);
    expect(z.gesamt!.bauordnung!.stufen.find(x => x.gerechnet)).toMatchObject({ titel: 'Bewilligte Projekte aller Parzellen', hnf: 3031 });
    expect(z.chancen!.join('\n')).not.toMatch(/Gerechnet ist der Familienbonus|mehr als alle Parzellen einzeln/);
    // Hat nur der Nachbar ein Projekt, zählt es mit den 1 580 m², die der Satz nennt; die Formel dieser Parzelle
    // trägt ihren einen Bonus (Familie und Areal sind in Kloten gleich hoch, gerechnet wird einer).
    const nur = bewerten({ ...p6425, projekt: null, nachbarn: [nachbar] });
    expect(nur.zusammen!.hnf).toBeCloseTo(nur.neubau!.hnf + 1580, 6);
    expect(nur.empfehlung).toBe(nur.empfehlungAllein);
    // Auch eine Nutzfläche von Hand kennt ihren eigenen Bonus: 1 500 + 1 580, nicht 1 650 + 1 580.
    const hand = bewerten({ ...p6425, projekt: null, hand: { projektHnf: 1500 }, nachbarn: [nachbar] }).zusammen!;
    expect(hand.hnf).toBe(3080);
    expect(hand.bonus).toBe(0);
    // Ein Nachbar nach Formel bekommt die Stufe des Projekts weiterhin; die Zahl von Hand bleibt, wie sie ist.
    const gemischt = bewerten({ ...p6425, projekt: null, hand: { projektHnf: 1500 }, nachbarn: [{ ...nachbar, projekt: null }] }).zusammen!;
    expect(gemischt.hnf).toBeCloseTo(1500 + 1900 / 4 * 4.66 * 0.77 * 1.1, 6);
  });

  // Ein Nachbar ohne eigene Ziffer rechnet mit der Dichte der Hauptparzelle. Ist die ein Projekt, trägt die Dichte
  // dessen Bonus schon: obendrauf kam trotzdem die Stufe, und es standen CHF 0.85 Mio. «mehr» da, die es nicht gibt.
  it('ein Nachbar ohne Ziffer neben einem Projekt rechnet mit dessen Dichte, ohne Bonus obendrauf', () => {
    const kern = { egrid: 'CH000000000007', nummer: '7', flaeche: 1000, zone: { ...w4, bezeichnung: 'Kernzone', abkuerzung: 'K', az: null }, gebaeude: [] };
    const b = bewerten({ ...p6425, nachbarn: [kern] }), z = b.zusammen!;
    expect(z.teile[0].geliehen).toBe(true);
    expect(z.hnf).toBeCloseTo(1451 + 1000 * 1451 / 1206, 6);
    expect(z.hnf).toBeCloseTo(z.hnfOhneBonus, 6);
    expect(z.bonus).toBe(0);
    expect(z.lohnt).toBe(false);
    expect(z.chancen!.join('\n')).not.toMatch(/Familienbonus gerechnet|mehr als alle Parzellen einzeln/);
    expect(z.gesamt!.bauordnung!.stufen.find(x => x.gerechnet)).toMatchObject({ titel: 'Projekt dieser Parzelle, Nachbarn mit dessen Dichte', text: 'Nachbarn ohne eigene Ziffer rechnen mit der Dichte des Projekts, eine Annahme' });
    expect(z.risiken!.join('\n')).toMatch(/Für Parzelle 7 nennt die Zone keine Ziffer: gerechnet mit der Dichte dieser Parzelle \(1[.,]2 m² Nutzfläche je m² Land\), eine Annahme\./);
    // Rechnet die Hauptparzelle nach Formel, trägt ihre Dichte den Bonus der Formel, und der gilt weiter für beide.
    const formel = bewerten({ ...p6425, projekt: null, nachbarn: [kern] }), f = formel.zusammen!;
    expect(f.hnf).toBeCloseTo(formel.neubau!.hnf * (1 + 1000 / 1206), 6);
  });

  // Der Bonus über den Knopf («Familienbonus» aus und wieder an) gilt in jeder Zone, auch in der des Nachbarn. Die
  // geliehene Dichte trägt ihn schon: auch allein rechnet der Nachbar ohne ihn obendrauf, sonst ist das gemeinsame
  // Projekt «weniger wert als die Parzellen einzeln» (CHF 664'000, die es nicht gibt).
  it('Familienbonus über den Knopf: der Nachbar ohne Ziffer zählt auch allein mit der Dichte, wie sie ist', () => {
    const kern = { egrid: 'CH000000000007', nummer: '7', flaeche: 1000, zone: { ...w4, bezeichnung: 'Kernzone', abkuerzung: 'K', az: null }, gebaeude: [] };
    const knopf = { ...p6425, annahmen: { ...p6425.annahmen, familienBonus: 0.1 } };
    const ohne = bewerten({ ...p6425, nachbarn: [kern] }).zusammen!;
    const z = bewerten({ ...knopf, nachbarn: [kern] }).zusammen!;
    expect(z.teile[0].hnf).toBeCloseTo(1000 * 1451 / 1206, 6);
    expect(z.teile[0].wertAllein).toBeCloseTo(ohne.teile[0].wertAllein, 3);
    expect(z.mehr).toBeCloseTo(0, 3);
    expect(z.parzellen!.reduce((s, p) => s + p.wertProjekt, 0)).toBeCloseTo(z.landwert, 3);
    expect(z.risiken!.join('\n')).not.toMatch(/weniger wert/);
    expect(bewerten({ ...knopf, nachbarn: [{ ...kern, angebot: true }] }).empfehlung).toBe(13_170_000);
    // Rechnet die Hauptparzelle nach Formel, trägt ihre Dichte den Bonus der Formel: auch dann nicht zweimal.
    expect(bewerten({ ...knopf, projekt: null, nachbarn: [kern] }).zusammen!.mehr).toBeCloseTo(0, 3);
  });

  // Steht neben dem Nachbarn ohne Ziffer einer mit eigenem Projekt, zählt der mit seiner Wohnfläche aus dem Register,
  // nicht mit der geliehenen Dichte: «Nachbarn mit dessen Dichte» stand über 4'234 m², in denen Parzelle 6424 mit
  // 1'580 m² steckt (mit der Dichte des Projekts wären es 2'286 m²).
  it('Nachbar ohne Ziffer und Nachbar mit eigenem Projekt: Titel und Text nennen beides', () => {
    const kern = { egrid: 'CH000000000007', nummer: '7', flaeche: 1000, zone: { ...w4, bezeichnung: 'Kernzone', abkuerzung: 'K', az: null }, gebaeude: [] };
    const nachbar = { egrid: 'CH000000006424', nummer: '6424', flaeche: 1900, zone: w4, gebaeude: [], projekt: projektAus([d49, garage]) };
    const z = bewerten({ ...p6425, nachbarn: [kern, nachbar] }).zusammen!;
    expect(z.teile.map(t => [t.geliehen, !!t.fest])).toEqual([[true, false], [false, true]]);
    expect(z.hnf).toBeCloseTo(1451 + 1000 * 1451 / 1206 + 1580, 6);
    expect(z.bonus).toBe(0);
    const stufe = z.gesamt!.bauordnung!.stufen.find(x => x.gerechnet)!;
    expect(stufe.titel).toBe('Projekte der Parzellen, Nachbarn ohne Ziffer mit der Dichte dieser Parzelle');
    expect(stufe.text).toBe('Projekte der Nachbarn laut Gebäuderegister; Nachbarn ohne eigene Ziffer rechnen mit der Dichte des Projekts dieser Parzelle, eine Annahme');
    // Ohne Nachbarn mit eigenem Projekt bleibt der Titel, wie er war.
    expect(bewerten({ ...p6425, nachbarn: [kern] }).zusammen!.gesamt!.bauordnung!.stufen.find(x => x.gerechnet)!.titel).toBe('Projekt dieser Parzelle, Nachbarn mit dessen Dichte');
  });

  it('Baukosten von Hand gelten für diese Parzelle allein: mit Nachbarn steht das als Risiko da', () => {
    const nachbar = { egrid: 'CH000000006424', nummer: '6424', flaeche: 1284, zone: w4, gebaeude: [], projekt: projektAus([d49, garage]) };
    const hand = { ...p6425, projekt: null, hand: { projektHnf: 1500, projektBaukosten: 12_000_000 } };
    const satz = /Die Baukosten von Hand \(CHF 12 Mio\.\) gelten für diese Parzelle allein\. Das gemeinsame Projekt rechnet ohne sie, mit den Baukosten je m² aus den Annahmen: für den Vergleich die «Baukosten des gemeinsamen Projekts» eintragen\./;
    expect(bewerten({ ...hand, nachbarn: [nachbar] }).zusammen!.risiken!.join('\n')).toMatch(satz);
    // Mit den Baukosten des gemeinsamen Projekts ist der Vergleich sauber, ohne Nachbarn gibt es nichts zu vergleichen.
    expect(bewerten({ ...hand, hand: { ...hand.hand, projektBaukostenZusammen: 25_000_000 }, nachbarn: [nachbar] }).zusammen!.risiken!.join('\n')).not.toMatch(satz);
    expect(bewerten(hand).risiken.join('\n')).not.toMatch(satz);
  });

  // Neben einem Projekt trägt auch der Nachbar ohne Ziffer keinen Arealbonus (er rechnet mit der Dichte des Projekts).
  // Der Satz nannte nur die «Parzellen mit eigenem Projekt»: 3 921 m² standen da, nach dem Satz wären es 4 041 m².
  it('Projekt, Nachbar ohne Ziffer und Nachbar nach Formel ab 3 000 m²: beim Arealbonus steht, auf welchen Parzellen er nicht liegt', () => {
    const kern = { egrid: 'CH000000000007', nummer: '7', flaeche: 1000, zone: { ...w4, bezeichnung: 'Kernzone', abkuerzung: 'K', az: null }, gebaeude: [] };
    const formelNachbar = { egrid: 'CH000000006424', nummer: '6424', flaeche: 1284, zone: w4, gebaeude: [] };
    const ohneFamilie = { ...p6425, annahmen: { ...p6425.annahmen, familieAus: true } };
    const zeile = (x: ReturnType<typeof bewerten>) => x.herkunft.flatMap(h => h.zeilen).find(r => r.titel === 'Nutzfläche zusammen')!.quelle;
    const b = bewerten({ ...ohneFamilie, nachbarn: [kern, formelNachbar] }), z = b.zusammen!;
    expect(z.flaeche).toBe(3490);
    expect(z.bonus).toBe(0.1);
    expect(z.hnf).toBeCloseTo(1451 + 1000 * 1451 / 1206 + 1284 / 4 * 4.66 * 0.77 * 1.1, 6);
    const nicht = 'nicht auf Parzellen mit eigenem Projekt und nicht auf Parzelle 7 mit der Dichte des Projekts';
    expect(z.bonusNicht).toBe(nicht);
    expect(zeile(b)).toMatch(new RegExp(`^Summe je Parzelle, \\+10 % Arealüberbauung ab 3.000 m², ${nicht}$`));
    expect(z.chancen!.join('\n')).toMatch(new RegExp(`Mit Parzellen 7 und 6424 als ein Projekt, mit Arealüberbauung \\(\\+10 % ab 3.000 m², ${nicht}\\): CHF`));
    // Rechnet diese Parzelle nach Formel, trägt ihre Dichte den Bonus weiter: der Nachbar ohne Ziffer ist nicht ausgenommen.
    const anders = bewerten({ ...ohneFamilie, projekt: null, nachbarn: [kern, { ...formelNachbar, flaeche: 1900, projekt: projektAus([d49, garage]) }] });
    expect(anders.zusammen!.hnf).toBeCloseTo(anders.neubau!.hnf * (1 + 1000 / 1206) * 1.1 + 1580, 6);
    expect(anders.zusammen!.bonusNicht).toBe('nicht auf Parzellen mit eigenem Projekt');
    // Liegt der Bonus auf der ganzen Summe oder ist keiner gerechnet, steht kein Zusatz da.
    expect(bewerten({ ...ohneFamilie, projekt: null, nachbarn: [formelNachbar, kern] }).zusammen!.bonusNicht).toBeNull();
    const nurKern = bewerten({ ...ohneFamilie, nachbarn: [{ ...kern, flaeche: 2000 }] }).zusammen!;
    expect([nurKern.flaeche, nurKern.bonus, nurKern.bonusNicht]).toEqual([3206, 0, null]);
  });

  it('gemischt ab 3 000 m²: beim Arealbonus steht, dass er nicht auf dem Projekt liegt', () => {
    const nachbar = { egrid: 'CH000000006424', nummer: '6424', flaeche: 1900, zone: w4, gebaeude: [] };
    const ohneFamilie = { ...p6425, annahmen: { ...p6425.annahmen, familieAus: true } };
    const zeile = (x: ReturnType<typeof bewerten>) => x.herkunft.flatMap(h => h.zeilen).find(r => r.titel === 'Nutzfläche zusammen')!.quelle;
    const formel = 1900 / 4 * 4.66 * 0.77;
    const b = bewerten({ ...ohneFamilie, nachbarn: [nachbar] }), z = b.zusammen!;
    expect(z.bonus).toBe(0.1);
    expect(z.hnfOhneBonus).toBeCloseTo(1451 + formel, 6);
    expect(z.hnf).toBeCloseTo(1451 + formel * 1.1, 6);
    expect(zeile(b)).toMatch(/^Summe je Parzelle, \+10 % Arealüberbauung ab 3.000 m², nicht auf Parzellen mit eigenem Projekt$/);
    expect(z.chancen!.join('\n')).toMatch(/als ein Projekt, mit Arealüberbauung \(\+10 % ab 3.000 m², nicht auf Parzellen mit eigenem Projekt\): CHF/);
    // Ebenso, wenn der Nachbar sein Projekt hat und diese Parzelle nach Formel rechnet.
    const anders = bewerten({ ...ohneFamilie, projekt: null, nachbarn: [{ ...nachbar, projekt: projektAus([d49, garage]) }] });
    expect(anders.zusammen!.hnf).toBeCloseTo(anders.neubau!.hnf * 1.1 + 1580, 6);
    expect(zeile(anders)).toMatch(/nicht auf Parzellen mit eigenem Projekt$/);
    // Rechnen alle nach Formel, liegt der Bonus auf der ganzen Summe: kein Zusatz.
    const alle = bewerten({ ...ohneFamilie, projekt: null, nachbarn: [nachbar] });
    expect(alle.zusammen!.hnf).toBeCloseTo(alle.zusammen!.hnfOhneBonus * 1.1, 6);
    expect(zeile(alle)).toMatch(/^Summe je Parzelle, \+10 % Arealüberbauung ab 3.000 m²$/);
    expect(alle.zusammen!.chancen!.join('\n')).toMatch(/mit Arealüberbauung \(\+10 % ab 3.000 m²\): CHF/);
  });
});

describe('Publikation im Amtsblatt nur bis zum Ablauf', () => {
  const g = { publikation_id: '9af63c78-bb8d-462e-b636-6b73d4a436f9', publikation_nr: 'BP-ZH01-0000054709', quelle_url: 'https://daten.statistik.zh.ch/q.csv', publiziert_bis: '2026-07-25' };
  it('vor dem Ablauf: Publikation und PDF', () => {
    expect(belege(g, new Date('2026-07-25T12:00:00Z')).map(x => x.titel)).toEqual(['Publikation im Amtsblatt', 'Publikation als PDF', 'Quelle']);
    expect(nichtMehrOeffentlich(g, new Date('2026-07-25T12:00:00Z'))).toBeNull();
  });
  it('danach keine Links, die auf eine Fehlermeldung führen', () => {
    expect(belege(g, new Date('2026-11-18T12:00:00Z')).map(x => x.titel)).toEqual(['Quelle']);
    expect(nichtMehrOeffentlich(g, new Date('2026-11-18T12:00:00Z'))).toBe('2026-07-25');
    expect(belege({ ...g, quelle: 'amtsblatt', quelle_url: 'https://amtsblatt.be.ch/#!/x' }, new Date('2026-11-18T12:00:00Z'))).toEqual([]);
  });
  it('ohne Ablaufdatum wie bisher', () => {
    expect(belege({ ...g, publiziert_bis: null }, new Date('2030-01-01')).map(x => x.titel)).toEqual(['Publikation im Amtsblatt', 'Publikation als PDF', 'Quelle']);
  });
});

describe('Der Hinweis aufs Projekt bleibt, wo gerechnet wird', () => {
  // Fehlt er, rechnet Aurora wieder still neben einem bewilligten Projekt (18. November).
  it('Machbarkeit und CALC zeigen ihn und geben das Projekt in die Rechnung', async () => {
    const { readFileSync } = await import('node:fs');
    const machbarkeit = readFileSync('src/components/Machbarkeit.tsx', 'utf8');
    const calc = readFileSync('src/components/calc/Rechnung.tsx', 'utf8');
    // Seit dem 2. Dezember steht der Hinweis mit der Ausschreibung des Gesuchs da (ProjektAusschreibung).
    expect(readFileSync('src/components/ProjektAusschreibung.tsx', 'utf8')).toMatch(/<ProjektHinweis /);
    expect(machbarkeit).toMatch(/<ProjektAusschreibung /);
    expect(machbarkeit).toMatch(/projekt: projekt\.data/);
    expect(calc).toMatch(/<ProjektAusschreibung /);
    expect(calc).toMatch(/projekt: basis\.projekt/);
    // Die Nachbarn in CALC rechnen ohne das Projekt der Hauptparzelle, aber mit ihrem eigenen.
    expect(calc).toMatch(/nachbarn: \[\], dichte, projekt: n\.projekt \?\? null/);
    // Gespeichert wird erst, wenn Lage, Gelände und die Nachbarn eines Projekts geladen sind.
    expect(calc).toMatch(/umfeld\.isLoading \|\| nachbarnOffen/);
    expect(readFileSync('src/lib/calc.ts', 'utf8')).toMatch(/nachbarn: \[\], dichte, projekt: n\.projekt \?\? null/);
  });

  it('nach dem Ablauf führt der Knopf auf die Parzelle mit dem Baustand im Register', async () => {
    const { parzelleLink } = await import('@/lib/bauprojekt');
    expect(parzelleLink('CH970577700821')).toBe('https://map.geo.admin.ch/#/map?lang=de&swisssearch=CH970577700821&layers=ch.bfs.gebaeude_wohnungs_register&bgLayer=ch.swisstopo.swissimage');
  });
});
