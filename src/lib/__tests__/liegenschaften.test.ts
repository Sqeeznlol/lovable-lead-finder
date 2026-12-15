import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { liegenschaftPreis, verkaeufe, zoneSpalte, type LiegenschaftenZh } from '@/lib/liegenschaften';
import { bewerten, CALC_ANNAHMEN, type CalcEingabe } from '@/lib/calc';
import { liegenschaftUmfeld } from '@/lib/liegenschaften';

/**
 * Was ganze Liegenschaften in der Stadt Zürich kosten (15. Dezember, Julian zur Langstrasse 191: «viel zu tief, müsste
 * so zwischen 9 und 13 Mio. sein»). Geprüft an der Datei, die die Seite lädt, und an Tims Urteilen vom November.
 */
const d: LiegenschaftenZh = JSON.parse(readFileSync('public/liegenschaften-zh.json', 'utf8'));

describe('Liegenschaften Stadt Zürich', () => {
  it('kennt die Spalten der Statistik zu den Zonen des Zonenplans (BZO 2016)', () => {
    expect(['QI/4c', 'QIII/5a', 'W5', 'W4b', 'W3', 'W2bI', 'K', 'Z5', 'IHD', 'Oe5F'].map(zoneSpalte)).toEqual(['QU', 'QU', 'W45', 'W34', 'W23', 'W2', 'KE', 'ZE', null, null]);
    expect([verkaeufe('1–3'), verkaeufe('2-4'), verkaeufe('6'), verkaeufe(null)]).toEqual([2, 3, 6, 0]);
  });

  it('Langstrasse 191: Quartier Gewerbeschule, Quartiererhaltungszone, 9.25 Mio. auf 237 m²', () => {
    expect(d.stand).toBe(2025);
    const p = liegenschaftPreis(d, { qname: 'Gewerbeschule', knr: 5 }, 'QI/4c')!;
    expect(p.gebiet).toBe('Gewerbeschule');
    expect(p.jahre.map(j => j.preis)).toEqual([50086, 33221, 39015]);
    expect(p.jeM2).toBe(39015);
    expect(Math.round(237 * p.jeM2)).toBe(9_246_555);
    expect(p.text).toContain("gerechnet mit dem mittleren Wert CHF 39'015 (Statistik Stadt Zürich)");
  });

  it('Mutschellenstrasse 49: in Wollishofen zu wenige Verkäufe in der W5, darum der Kreis 2: 5.22 Mio. gegen Tims 5.4 Mio.', () => {
    const p = liegenschaftPreis(d, { qname: 'Wollishofen', knr: 2 }, 'W5')!;
    expect(p.gebiet).toBe('Kreis 2');
    expect(p.jeM2).toBe(20139);
    expect(Math.round(259 * p.jeM2 / 10000) * 10000).toBe(5_220_000);
    expect(p.text).toContain('Wollishofen: zu wenige Verkäufe');
  });

  it('Schöneggstrasse 18: 3.06 Mio., unter dem Flächenwert, den Tim bestätigt hat', () => {
    const p = liegenschaftPreis(d, { qname: 'Langstrasse', knr: 4 }, 'QIII/5a')!;
    expect(p.gebiet).toBe('Langstrasse');
    expect(Math.round(102 * p.jeM2)).toBe(3_062_142);
  });

  it('ohne Quartier gilt die ganze Stadt; Industriezonen kennt die Statistik nicht', () => {
    expect(liegenschaftPreis(d, null, 'QI/4c')!.gebiet).toBe('Ganze Stadt');
    expect(liegenschaftPreis(d, { qname: 'Gewerbeschule', knr: 5 }, 'IHD')).toBeNull();
  });

  it('in der Rechnung: Langstrasse 191 kommt auf 9.25 Mio., Empfehlung nach Abschlag 8.32 Mio.', () => {
    const stock = ['2. Stock', '3. Stock', '4. Stock', '4. Stock', '1. Stock'];
    const whg = [73, 73, 70, 65, 73].map((f, i) => ({ id: `l-${i}`, nr: String(i), geschoss: stock[i], zimmer: 3, flaeche: f }));
    const zone = { bezeichnung: 'Quartiererhaltungszone I', abkuerzung: 'QI/4c', gemeinde: 'Zürich', az: null, bmz: null, uez: null, vollgeschosse: 4, dachgeschosse: 1, untergeschosse: null, hoehe: null, hoeheArt: null, wohnanteilMin: null, rechtsstatus: 'inKraft', dokument: null, quelle: 'kanton' as const };
    const e: CalcEingabe = { kanton: 'ZH', hand: {}, jahr: 2026, annahmen: { ...CALC_ANNAHMEN, erloes: 21_100 },
      umfeld: { gemeinde: 'Zürich', liegenschaft: liegenschaftUmfeld(d, { qname: 'Gewerbeschule', knr: 5 }, 'QI/4c') },
      grundlage: { flaeche: 237, bebaubarM2: 32, registerVollstaendig: true, zone, gebaeude: [{ grundflaeche: 120, geschosse: 7, baujahr: 1911, wohnungen: 5, kategorie: 1030, wohnungsliste: whg }] } };
    const b = bewerten(e);
    expect(b.massgebend).toBe('bestand');
    expect(b.bestand!.wertArt).toBe('liegenschaft');
    expect(b.wert).toBeCloseTo(9_246_555, 0);
    expect(b.empfehlung).toBe(8_320_000);
    expect(b.risiken.some(r => r.startsWith('Der Wert des Hauses ist der Preis, zu dem ganze Liegenschaften hier gehandelt werden'))).toBe(true);
    // Ausserhalb der Stadt, ohne Haus oder in einer anderen Zone zählt der Preis nicht.
    expect(bewerten({ ...e, umfeld: { ...e.umfeld, gemeinde: 'Kloten' } }).bestand?.wertLiegenschaft ?? null).toBeNull();
    expect(bewerten({ ...e, grundlage: { ...e.grundlage, gebaeude: [] } }).bestand).toBeNull();
    expect(bewerten({ ...e, grundlage: { ...e.grundlage, zone: { ...zone, abkuerzung: 'W5' } } }).bestand!.wertLiegenschaft).toBeNull();
  });
});
