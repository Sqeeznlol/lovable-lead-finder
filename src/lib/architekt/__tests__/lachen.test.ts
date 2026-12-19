/**
 * Prüffall Kanton Schwyz: Zürcherstrasse 16, Lachen, Parzelle 151 (EGRID CH667853931522), am 19. Dezember 2026 bei
 * geodienste.ch geholt und gekürzt. Abgeglichen mit dem ÖREB-Auszug des Kantons: 6'820 m², Wohnzone 2 5'352 m²
 * (78.5 %), Wohngewerbezone 3 1'199 m² (17.6 %), Uferschutzzone 269 m² (3.9 %).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { auftragRechnen } from '@/components/architekt/plan';
import { baurecht } from '@/lib/architekt/baurecht';
import { lcsfAlsZh, resfAlsZh } from '@/lib/architekt/schwyz-daten';
import { regelnAusSz, szKantonalerAbstand, szKuerzel } from '@/lib/architekt/schwyz';
import { bodenAus, parzelleAus } from '@/lib/architekt/lage';
import type { ZonenRegeln } from '@/lib/machbarkeit';
import type { Lage, Variante } from '@/lib/architekt/typen';
import { zielAdresse } from '../../../../api/oereb-sz.js';

const f = JSON.parse(readFileSync(join(__dirname, 'faelle', 'lachen-zuercherstrasse-16.json'), 'utf8')) as {
  kanton: string; gemeinde: string; zonen: { regeln: ZonenRegeln; anteil: number }[]; lage: Lage;
};
const w2 = f.zonen[0].regeln;
// Studie, Projekte und Szenarien zusammen brauchen einige Sekunden: einmal gerechnet für alle Tests.
let ergebnis: ReturnType<typeof auftragRechnen>;
const rechnen = () => ergebnis;
const rechnenJetzt = () => auftragRechnen({ lage: f.lage, zone: w2, dazu: [], zonen: f.zonen.map(z => ({ name: z.regeln.abkuerzung ?? '', anteil: z.anteil, gerechnet: z.regeln.bezeichnung === w2.bezeichnung })), ohneSzenarien: true });

describe('Lachen SZ, Parzelle 151', () => {
  beforeAll(() => { ergebnis = rechnenJetzt(); }, 120000);

  it('Parzelle und Zonen wie im ÖREB-Auszug', () => {
    expect(f.lage.kanton).toBe('SZ');
    expect(f.lage.parzelle.nummer).toBe('151');
    expect(f.lage.parzelle.egrid).toBe('CH667853931522');
    expect(f.lage.parzelle.flaeche).toBe(6820);
    expect(f.zonen.map(z => [z.regeln.bezeichnung, Math.round(z.anteil * 6820)])).toEqual([['Wohnzone 2', 5352], ['Wohngewerbezone 3', 1199], ['Uferschutzzone', 269]]);
    expect(f.zonen.map(z => z.regeln.bauzone)).toEqual([true, true, false]);
    expect(JSON.stringify(f)).not.toMatch(/eigent/i);
  });

  it('Zonenplan: Kürzel, BGZ und FNZ aus dem PBR, Verkehr und Gewässer keine Bauzone', () => {
    expect(szKuerzel('Wohnzone 2')).toBe('W2');
    expect(szKuerzel('Wohngewerbezone 3')).toBe('WG3');
    const wg3 = regelnAusSz({ typ_kommunal_bezeichnung: 'Wohngewerbezone 3', hauptnutzung_code: 13 }, 'Lachen');
    expect([wg3.vollgeschosse, wg3.uez, wg3.az]).toEqual([3, 0.4, 1.2]);
    expect(regelnAusSz({ typ_kommunal_bezeichnung: 'Verkehrsflächen innerhalb Bauzone', hauptnutzung_code: 17 }, 'Lachen').bauzone).toBe(false);
    expect(regelnAusSz({ typ_kommunal_bezeichnung: 'Gewässer', hauptnutzung_code: 19 }, 'Lachen').bauzone).toBe(false);
    // Andere Gemeinde: nicht eingelesen, keine Ziffer.
    expect(regelnAusSz({ typ_kommunal_bezeichnung: 'Wohnzone 2', hauptnutzung_code: 11 }, 'Altendorf').az).toBeNull();
  });

  it('Abstand: mindestens 5 m (Art. 7 PBR), kantonal halbe Gebäudehöhe, mindestens 3 m (§ 60 PBG)', () => {
    expect(szKantonalerAbstand(4)).toBe(3);
    expect(szKantonalerAbstand(9)).toBe(4.5);
    const r = baurecht(w2, 'SZ', 'Lachen');
    expect(r.grundabstand.wert).toBe(5);
    expect(r.grundabstandGross).toBeNull(); // 150 % von 3 m = 4.5 m < 5 m
    expect(r.mehrlaenge).toEqual([expect.objectContaining({ ab: 20, anteil: 0.25, zuschlagHoechstens: 4 })]);
    expect(r.ziffer).toMatchObject({ art: 'AZ', wert: 0.6 });
    expect(r.vollgeschosse?.wert).toBe(2);
    expect(r.strasse.herkunft.art).toBe('annahme');
    expect(r.offen.join(' ')).toMatch(/Strassengesetz/);
    const wg3 = baurecht(regelnAusSz({ typ_kommunal_bezeichnung: 'Wohngewerbezone 3', hauptnutzung_code: 13 }, 'Lachen'), 'SZ', 'Lachen');
    expect(wg3.grundabstand.wert).toBe(5);
    expect(wg3.grundabstandGross?.wert).toBe(6.75); // 150 % von 4.5 m bei 9 m Gebäudehöhe
    expect(wg3.grundabstandGross?.herkunft.art).toBe('annahme');
    expect(wg3.mehrlaenge).toEqual([]); // nur in den Wohnzonen
  });

  it('Zürich bleibt Zürich', () => {
    const r = baurecht({ ...w2, abkuerzung: 'W2', quelle: 'kanton' }, 'ZH', 'Kloten');
    expect(r.erlass?.titel ?? '').not.toMatch(/Lachen/);
  });

  it('Baufeld: Uferschutzzone mit 1.50 m gesperrt, kein Zürcher Uferstreifen', () => {
    const e = rechnen();
    expect(e.fehler).toBeNull();
    const s = e.studie!;
    const titel = s.feld.abzuege.map(a => a.titel);
    expect(titel).toContain('Uferschutzzone mit 1.50 m Zonengrenzabstand');
    expect(titel).not.toContain('Uferstreifen am Gewässer');
    expect(s.feld.m2).toBeGreaterThan(4500);
    expect(s.feld.m2).toBeLessThan(5200);
  });

  it('Ziffer: FNZ 0.3 × BGZ 2 auf dem Teil in der W2, nie überschritten', () => {
    const s = rechnen().studie!;
    const vs = s.varianten.filter((v): v is Variante => !('grund' in v));
    expect(vs).toHaveLength(2);
    for (const v of vs) {
      expect(v.ziffer.flaeche).toBeCloseTo(5352, 0);
      expect(v.ziffer.zulaessig).toBeCloseTo(3211.4, 0);
      expect(v.ziffer.erreicht).toBeLessThanOrEqual(v.ziffer.zulaessig + 0.5);
      expect(v.vollgeschosse).toBe(2);
    }
    expect(s.grundlagen[0]).toMatch(/Kantons Schwyz/);
    expect(s.grundlagen.join(' ')).not.toMatch(/Zürich/);
    expect(JSON.stringify(vs.map(v => v.pruefen))).not.toMatch(/§ 271 PBG\)/);
  });

  it('Befunde: W2 höchstens 3 Wohneinheiten je Baute, Gestaltungsplanpflicht', () => {
    const e = rechnen();
    for (const p of e.projekte) {
      if ('grund' in p) continue;
      const we = p.befunde.find(b => b.regel === 'In der Regel höchstens 3 Wohneinheiten je Baute');
      expect(we?.ok).toBe(false);
      expect(we?.quelle.text).toMatch(/Art\. 19 Abs\. 3/);
      expect(p.befunde.find(b => b.regel.startsWith('Gestaltungsplanpflicht'))?.ok).toBe(false);
      expect(p.befunde.some(b => b.regel === 'Abstellplätze 1.5 je Wohnung')).toBe(true);
    }
  });

  it('Felder von geodienste.ch werden übersetzt', () => {
    const p = parzelleAus(resfAlsZh({ properties: { Nummer: '151', EGRIS_EGRID: 'CH667853931522', BFSNr: 1344, Flaeche: 6820 }, geometry: { type: 'Polygon', coordinates: [[[0, 0], [10, 0], [10, 10], [0, 0]]] } }));
    expect(p).toMatchObject({ nummer: '151', egrid: 'CH667853931522', bfs: 1344, flaeche: 6820 });
    const b = bodenAus(lcsfAlsZh({ properties: { Art: 'Gewaesser_stehendes' }, geometry: { type: 'Polygon', coordinates: [[[0, 0], [10, 0], [10, 10], [0, 0]]] } }));
    expect(b?.art).toBe('gewaesser');
    expect(bodenAus(lcsfAlsZh({ properties: { Art: 'Strasse_Weg' }, geometry: { type: 'Polygon', coordinates: [[[0, 0], [10, 0], [10, 10], [0, 0]]] } }))?.art).toBe('strasse');
  });

  it('ÖREB über Vercel: nur map.geo.sz.ch, nur EGRID oder Punkt', () => {
    expect(zielAdresse({ egrid: 'CH667853931522' })).toBe('https://map.geo.sz.ch/oereb/extract/json/?EGRID=CH667853931522');
    expect(zielAdresse({ en: '2706845,1227748' })).toBe('https://map.geo.sz.ch/oereb/getegrid/json/?EN=2706845,1227748');
    expect(zielAdresse({ egrid: 'CH6678&x=1' })).toBeNull();
    expect(zielAdresse({ en: 'evil.com' })).toBeNull();
  });

  it('Gegenprüfung: Gestaltungsplanpflicht nur für eine Arealüberbauung über 4000 m² (Art. 4 Abs. 2 PBR)', () => {
    const r = baurecht(w2, 'SZ', 'Lachen');
    const h = r.hinweise.find(x => x.includes('Art. 4 Abs. 2'));
    expect(h).toMatch(/Arealüberbauung über insgesamt 4'000 m²/);
    expect(r.hinweise.some(x => /^Über 4'000 m² besteht Gestaltungsplanpflicht/.test(x))).toBe(false);
  });
});
