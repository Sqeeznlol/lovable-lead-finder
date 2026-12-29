import { describe, expect, it } from 'vitest';
import { BZO } from '@/lib/bzo';
import type { ZonenRegeln } from '@/lib/machbarkeit';
import { grenzabstand, mehrlaengenzuschlag } from '@/lib/architekt/baufeld';
import { baurecht, baurechtZeilen } from '@/lib/architekt/baurecht';
import { fall } from './faelle';

const zone = (o: Partial<ZonenRegeln>): ZonenRegeln => ({
  bezeichnung: 'Wohnzone', abkuerzung: 'W4', gemeinde: 'Kloten', az: 1, bmz: null, uez: null, vollgeschosse: 4, dachgeschosse: 1, untergeschosse: 1,
  hoehe: 14.7, hoeheArt: 'Gebäudehöhe', firsthoehe: 5, wohnanteilMin: null, rechtsstatus: 'inKraft', dokument: null, bauzone: true, quelle: 'kanton', ...o,
});

describe('Baurecht: was die Zone für die Hülle verlangt, mit Fundstelle', () => {
  it('Kloten W4: ein Grundabstand von 5 m, Mehrlänge ab 12 m, höchstens 10 m, 3.5 m im Streifen an der Strasse', () => {
    const r = fall('neubrunnen').recht;
    expect(r.kuerzel).toBe('W4');
    expect(r.fassung).toBe('alt');
    expect(r.abstaendeGelesen).toBe(true);
    expect(r.grundabstand).toMatchObject({ wert: 5, herkunft: { art: 'amtlich', quelle: 'Bauordnung Kloten, Art. 19 lit. h (S. 10)', url: 'https://oerebdocs.zh.ch/getDoc?docid=5484' } });
    expect(r.grundabstandGross).toBeNull();
    expect(r.mehrlaenge).toHaveLength(1);
    expect(r.mehrlaenge[0]).toMatchObject({ ab: 12, hoechstens: 10, zuschlagHoechstens: null, abHoehe: null });
    expect(r.mehrlaenge[0].anteil).toBeCloseTo(1 / 3, 9);
    expect(r.mehrlaenge[0].herkunft.quelle).toBe('Bauordnung Kloten, Art. 54 (S. 17)');
    expect(r.anStrasse).toMatchObject({ abstand: 3.5, tiefe: 14 });
    expect(r.nichtbauzone?.wert).toBe(3.5);
    // Strassenabstand und Gebäudelänge regelt Kloten nicht: kantonales Recht bzw. kein Höchstmass.
    expect(r.strasse).toMatchObject({ wert: 6, herkunft: { quelle: '§ 265 Abs. 1 PBG' } });
    expect(r.weg.wert).toBe(3.5);
    expect(r.gebaeudelaenge).toBeNull();
    expect(r.ziffer).toMatchObject({ art: 'AZ', wert: 1 });
    expect(r.vollgeschosse?.wert).toBe(4);
    expect(r.hoehe).toMatchObject({ wert: 14.7, name: 'Gebäudehöhe' });
    expect(r.dachhoehe).toMatchObject({ wert: 5, name: 'Firsthöhe' });
    expect(r.bonus).toMatchObject({ familie: 0.1, areal: 0.1, arealAb: 3000 });
    // Vor der Harmonisierung springt das Attika um seine ganze Höhe zurück (Dachprofil unter 45°).
    expect(r.attikaRuecksprung.wert).toBe(1);
    expect(r.offen).toEqual([]);
  });

  it('Kloten: L2 hat 4.5 m und höchstens 9 m, die Wohnzonen mit Gewerbe ab drei Geschossen rechnen die Mehrlänge ab 14 m', () => {
    const l2 = baurecht(zone({ abkuerzung: 'L2', az: 0.33, vollgeschosse: 2, hoehe: 8.1 }), 'ZH');
    expect(l2.grundabstand.wert).toBe(4.5);
    expect(l2.mehrlaenge[0]).toMatchObject({ ab: 12, hoechstens: 9 });
    expect(l2.anStrasse).toBeNull();
    const wg4 = baurecht(zone({ abkuerzung: 'WG4' }), 'ZH');
    expect(wg4.mehrlaenge[0].ab).toBe(14);
    expect(wg4.anStrasse?.abstand).toBe(3.5);
  });

  it('Bülach WG 3.0A: Baumasse ohne Vollgeschosse, kleiner und grosser Grundabstand, Mehrlänge erst ab 10.5 m Höhe', () => {
    const r = fall('buelach').recht;
    expect(r.ziffer).toMatchObject({ art: 'BMZ', wert: 3 });
    expect(r.vollgeschosse).toBeNull();
    expect(r.hoehe).toMatchObject({ wert: 10.5, name: 'Gebäudehöhe' });
    expect(r.grundabstand.wert).toBe(5);
    expect(r.grundabstandGross?.wert).toBe(10);
    expect(r.hauptseite).toContain('nach Süden gerichteten Gebäudeseite');
    expect(r.gebaeudelaenge?.wert).toBe(60);
    expect(r.mehrlaenge.map(m => [m.ab, m.abHoehe, !!m.hoeher, m.zuschlagHoechstens])).toEqual([[25, 10.5, false, 5], [20, 13.5, true, 5]]);
    expect(r.grundabstand.herkunft.quelle).toBe('Bauordnung Bülach, Ziff. 4.1.1 und 5.1.1 (S. 21 und 23)');
    expect(r.fassung).toBe('alt');
  });

  it('Maur WG2/45: harmonisierte Begriffe, Fassadenhöhe, 6 m zur Strasse aus der Bauordnung, Attika um die halbe Höhe zurück', () => {
    const r = fall('maur').recht;
    expect(r.fassung).toBe('neu');
    expect(r.hoehe).toMatchObject({ wert: 8.1, name: 'Fassadenhöhe' });
    expect(r.grundabstand.wert).toBe(4);
    expect(r.grundabstandGross?.wert).toBe(8);
    expect(r.gebaeudelaenge?.wert).toBe(45);
    expect(r.mehrlaenge[0]).toMatchObject({ ab: 18, zuschlagHoechstens: 6, hoechstens: null });
    expect(r.strasse).toMatchObject({ wert: 6, herkunft: { quelle: 'Bauordnung Maur, Art. 28 Abs. 1 (S. 11)' } });
    expect(r.attikaRuecksprung).toMatchObject({ wert: 0.5, herkunft: { quelle: '§ 275 Abs. 4 PBG' } });
    expect(r.bonus).toMatchObject({ familie: 0, areal: 0.1, arealAb: 4000 });
  });

  it('eine Gemeinde, deren Bauordnung nicht gelesen ist: kantonales Mindestmass, als Annahme, und die Studie sagt es', () => {
    const r = baurecht(zone({ gemeinde: 'Dübendorf', abkuerzung: 'W3', az: 0.7, vollgeschosse: 3 }), 'ZH');
    expect(r.erlass).toBeNull();
    expect(r.abstaendeGelesen).toBe(false);
    expect(r.grundabstand).toMatchObject({ wert: 3.5, herkunft: { art: 'annahme' } });
    expect(r.grundabstand.herkunft.quelle).toContain('§ 270 Abs. 1 PBG');
    expect(r.mehrlaenge).toEqual([]);
    expect(r.offen.join(' ')).toContain('nicht eingelesen');
    expect(r.offen.join(' ')).toContain('eher zu gross');
    expect(r.bonus).toBeNull();
    // Die Fassung liest sie am Zonenplan ab: eine Fassadenhöhe gibt es nur nach der Harmonisierung.
    expect(r.fassung).toBe('alt');
    expect(baurecht(zone({ gemeinde: 'Dübendorf', hoeheArt: 'Fassadenhöhe' }), 'ZH').fassung).toBe('neu');
  });

  it('eine Zone der gelesenen Gemeinde, deren Abstände fehlen (Kernzone): ebenfalls nicht eingelesen', () => {
    const r = baurecht(zone({ abkuerzung: 'K2', az: null, bmz: null }), 'ZH');
    expect(r.erlass?.titel).toContain('Kloten');
    expect(r.abstaendeGelesen).toBe(false);
    expect(r.ziffer).toBeNull();
    expect(r.offen.some(o => o.includes('Zone K2') && o.includes('nicht eingelesen'))).toBe(true);
  });

  it('jede Zone mit Abständen ist auch mit ihren Grundmassen eingelesen, und umgekehrt', () => {
    for (const b of Object.values(BZO)) {
      expect(b.huelle, b.gemeinde).toBeTruthy();
      expect(Object.keys(b.huelle!.zonen).sort(), b.gemeinde).toEqual(Object.keys(b.zonen).sort());
      for (const [k, z] of Object.entries(b.huelle!.zonen)) {
        expect(z.klein, `${b.gemeinde} ${k}`).toBeGreaterThanOrEqual(3.5);
        if (z.gross != null) expect(z.gross).toBeGreaterThan(z.klein);
      }
    }
  });

  it('die Liste für die Anzeige nennt jedes Mass einmal, mit Herkunft', () => {
    // Seit der elften Abnahme mit der Freiflächenziffer (Kloten Art. 19 lit. i) und dem Drittel für Treppenhaus und Lift im Attika (Art. 20).
    const z = baurechtZeilen(fall('neubrunnen').recht);
    expect(z.map(x => x.titel)).toEqual([
      'Ausnützungsziffer', 'Freiflächenziffer, mindestens', 'Vollgeschosse', 'Dachgeschosse', 'Attikageschoss', 'Anrechenbare Untergeschosse', 'Gebäudehöhe', 'Abgrabung am Haus', 'Firsthöhe (Dach über der Gebäudehöhe)', 'Treppenhaus und Lift im Rücksprung des Attikas',
      'Rücksprung des Attikageschosses an den Traufseiten', 'Grundabstand', 'Mehrlängenzuschlag', 'Grundabstand entlang der Strasse, bis 14 m Bautiefe',
      'Zu Strassen und Plätzen ohne Baulinie', 'Zu Wegen ohne Baulinie', 'Zur Grenze einer Nichtbauzone', 'Kantonales Recht',
    ]);
    expect(z.find(x => x.titel === 'Mehrlängenzuschlag')!.wert).toBe('ein Drittel der Fassadenlänge über 12 m, Grenzabstand höchstens 10 m');
    expect(z.every(x => x.herkunft.quelle.length > 5)).toBe(true);
    expect(baurechtZeilen(fall('buelach').recht).map(x => x.titel)).toContain('Mehrlängenzuschlag, Gebäude über 13.5 m Höhe');
  });
});

describe('Grenzabstand: Grundabstand und Mehrlängenzuschlag', () => {
  it('Kloten W4: 12 m Fassade 5 m, 18 m Fassade 7 m, ab 27 m das Höchstmass von 10 m', () => {
    const r = fall('neubrunnen').recht;
    expect(grenzabstand(r, 12)).toBe(5);
    expect(grenzabstand(r, 18)).toBeCloseTo(7, 9);
    expect(grenzabstand(r, 27)).toBeCloseTo(10, 9);
    expect(grenzabstand(r, 40)).toBe(10);
    // Im Streifen an der Strasse beginnt die Rechnung bei 3.5 m.
    expect(grenzabstand(r, 15, { grund: 3.5 })).toBeCloseTo(4.5, 9);
  });

  it('Bülach: unter 10.5 m Höhe kein Zuschlag; bei 10.5 m ein Viertel über 25 m, höchstens 5 m; der grosse Grundabstand bekommt ihn auch', () => {
    const r = fall('buelach').recht;
    expect(mehrlaengenzuschlag(r, 45, 9)).toBe(0);
    expect(mehrlaengenzuschlag(r, 45, 10.5)).toBe(5);
    expect(mehrlaengenzuschlag(r, 33, 10.5)).toBe(2);
    expect(mehrlaengenzuschlag(r, 60, 10.5)).toBe(5);
    // Über 13.5 m gilt die strengere Schwelle von 20 m; genau 13.5 m gehört noch zur ersten Stufe.
    expect(mehrlaengenzuschlag(r, 24, 13.5)).toBe(0);
    expect(mehrlaengenzuschlag(r, 24, 14)).toBe(1);
    expect(grenzabstand(r, 45, { hoehe: 10.5 })).toBe(10);
    expect(grenzabstand(r, 45, { hoehe: 10.5, gross: true })).toBe(15);
  });

  it('Maur: ein Drittel über 18 m, höchstens 6 m Zuschlag', () => {
    const r = fall('maur').recht;
    expect(grenzabstand(r, 30)).toBeCloseTo(8, 9);
    expect(grenzabstand(r, 60)).toBe(10);
    expect(grenzabstand(r, 60, { gross: true })).toBe(14);
  });

  it('nie unter dem kantonalen Mindestmass von 3.5 m', () => {
    const r = fall('neubrunnen').recht;
    expect(grenzabstand(r, 10, { grund: 2 })).toBe(3.5);
  });
});
