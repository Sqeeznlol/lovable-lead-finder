/**
 * Zonen ohne Ziffer in der Stadt Zürich (19. Dezember 2026, Julian zur Schöneggstrasse 18: «Nicht rechenbar», Baufeld
 * 19 m² mit Grenzabständen rundum). Quartiererhaltungszonen rechnen über die Hülle; die Ausnützung ist ein Ergebnis.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { regelnAusZh } from '@/lib/machbarkeit-daten';
import { baurecht, baurechtZeilen } from '@/lib/architekt/baurecht';
import { baufeld } from '@/lib/architekt/baufeld';
import { variante } from '@/lib/architekt/volumen';
import { bauweiseZuerich, istKernzoneZuerich, quartierZone } from '@/lib/architekt/zuerich-q';
import type { Lage } from '@/lib/architekt/typen';

function laden(name: string) {
  const f = JSON.parse(readFileSync(join(__dirname, 'faelle', `${name}.json`), 'utf8')) as { adresse: string; zone: Record<string, unknown>; lage: Lage };
  const zone = regelnAusZh(f.zone);
  return { ...f, zone, recht: baurecht(zone, 'ZH') };
}

describe('Quartiererhaltungszonen der Stadt Zürich', () => {
  it('liest Kürzel und Gebiet', () => {
    expect(quartierZone('QIII/5a')).toEqual({ typ: 'QIII', geschosse: 5, gebiet: 'a' });
    expect(quartierZone('QII/4')).toEqual({ typ: 'QII', geschosse: 4, gebiet: null });
    expect(quartierZone('W4')).toBeNull();
    expect(bauweiseZuerich('QIII/5a', 'Kloten')).toBeNull();
    expect(istKernzoneZuerich('K', 'Zürich')).toBe(true);
    expect(istKernzoneZuerich('K', 'Kloten')).toBe(false);
  });

  it('QIII/5a: Bautiefe 16 m (Art. 24o Abs. 5), geschlossen (Abs. 4), Grenzabstand 3.5 m (Abs. 2)', () => {
    const b = bauweiseZuerich('QIII/5a', 'Zürich')!;
    expect(b.bautiefe!.wert).toBe(16);
    expect(b.bautiefe!.herkunft.quelle).toMatch(/Art\. 24o Abs\. 5 \(S\. 29\)/);
    expect(b.geschlossen.erlaubt).toBe(true);
    expect(b.grenzabstand.wert).toBe(3.5);
    expect(bauweiseZuerich('QIII/4b', 'Zürich')!.bautiefe!.wert).toBe(12);
    expect(bauweiseZuerich('QII/4', 'Zürich')!.bautiefe!.wert).toBe(16);
  });

  it('Schöneggstrasse 18: Werte des Kantons in den Regeln, keine Ziffer, aber rechenbar', () => {
    const { recht, lage } = laden('zuerich-schoeneggstrasse-18');
    expect(lage.parzelle.nummer).toBe('AU1346');
    expect(recht.ziffer).toBeNull();
    expect(recht.bauweise?.typ).toBe('QIII');
    expect(recht.vollgeschosse?.wert).toBe(5);
    expect(recht.dachgeschosse?.wert).toBe(2);
    expect(recht.untergeschosse?.wert).toBe(1);
    expect(recht.hoehe?.wert).toBe(18);
    expect(recht.dachhoehe?.wert).toBe(5);
    expect(recht.offen.join(' ')).not.toMatch(/weder Ausnützungs- noch Baumassenziffer: wie viel/);
    expect(baurechtZeilen(recht).some(z => z.titel === 'Bautiefe ab der Bauflucht')).toBe(true);

    const f = baufeld(lage, recht);
    // Vorher 19 m² mit Grenzabständen rundum: in geschlossener Bauweise an die seitlichen Grenzen, auf die Flucht.
    expect(f.m2).toBeGreaterThan(50);
    expect(f.grenze.some(g => g.art === 'nachbar' && g.abstand === 0)).toBe(true);
    expect(f.grenze.filter(g => g.art === 'strasse').every(g => g.abstand === 0)).toBe(true);

    const v = variante(lage, recht, 'realistisch');
    if ('grund' in v) throw new Error(v.grund);
    expect(v.ziffer.huelle).toBe(true);
    expect(v.ziffer.zulaessig).toBe(v.ziffer.erreicht);
    // Alle 5 Vollgeschosse: rückwärtig steht das Haus auf AU1349 an der Grenze (Gebäude 148729), der Grenzbau ist
    // erlaubt (Art. 24o Abs. 4 BZO, § 287 lit. c PBG), und wo er erlaubt ist, gilt § 270 nicht, auch nicht die Mehrhöhe
    // nach Abs. 2 (Fassung bis 28. Februar 2017: «sofern nicht der Grenzbau vorgeschrieben oder erlaubt ist»).
    // Vorher 4 statt 5, weil der Abstand rückwärtig mit 15 m Höhe auf 6.5 m wuchs.
    const hinten = f.grenze.filter(g => g.nachbar === 'AU1349');
    expect(hinten.length).toBeGreaterThan(0);
    expect(hinten.every(g => g.abstand === 0 && /§ 287 lit\. c/.test(g.herkunft.quelle))).toBe(true);
    expect(v.vollgeschosse).toBe(5);
    expect(v.annahmen.some(a => /statt 5/.test(a.wert))).toBe(false);
    expect(v.satz).toMatch(/keine Ziffer/);
    expect(v.pruefen.join(' ')).toMatch(/Bestand: /);
    // Festgehalten, damit eine bessere Setzung messbar wird.
    expect({ baufeld: Math.round(f.m2), vg: v.vollgeschosse, haus: v.koerper.map(k => `${k.laenge.toFixed(1)}×${k.tiefe.toFixed(1)}`), az: Math.round((v.ziffer.erreicht / v.ziffer.flaeche) * 100) })
      .toMatchInlineSnapshot(`
        {
          "az": 366,
          "baufeld": 102,
          "haus": [
            "10.5×8.5",
          ],
          "vg": 5,
        }
      `);
  });

  it('rückwärtig ohne angebauten Nachbarn: Grenzabstand und Mehrhöhe bleiben (§ 270 Abs. 2 PBG)', () => {
    const { recht, lage } = laden('zuerich-schoeneggstrasse-18');
    // Ohne das Gebäude auf AU1349 ist nicht belegt, dass der Nachbar anbauen kann: dann gilt der kantonale Abstand.
    const ohne = { ...lage, boden: lage.boden.filter(b => b.egid !== 148729) };
    const f = baufeld(ohne, recht);
    const hinten = f.grenze.filter(g => g.nachbar === 'AU1349');
    expect(hinten.every(g => g.abstand >= 3.5)).toBe(true);
    // QII: Art. 24l Abs. 2 verbietet die geschlossene Bauweise rückwärtig.
    expect(bauweiseZuerich('QII/4', 'Zürich')!.geschlossen.rueckwaertig).toBe(false);
    expect(bauweiseZuerich('QI/5b', 'Zürich')!.geschlossen.rueckwaertig).toBe(false);
    expect(bauweiseZuerich('QIII/5a', 'Zürich')!.geschlossen.rueckwaertig).toBe(true);
  });

  it('QIII/5a, Parzelle IQ5373 (1045 m²): ohne Ziffer gerechnet, Bautiefe 16 m', () => {
    const { recht, lage } = laden('zuerich-industrie-iq5373');
    expect(recht.bauweise?.typ).toBe('QIII');
    expect(recht.vollgeschosse?.wert).toBe(5);
    const v = variante(lage, recht, 'realistisch');
    if ('grund' in v) throw new Error(v.grund);
    expect(v.ziffer.huelle).toBe(true);
    expect(v.baufeld.abzuege.some(x => /Bautiefe von 16 m/.test(x.titel))).toBe(true);
    expect({ baufeld: Math.round(v.baufeld.m2), haeuser: v.koerper.length, vg: v.vollgeschosse, az: Math.round((v.ziffer.erreicht / v.ziffer.flaeche) * 100) }).toMatchInlineSnapshot(`
      {
        "az": 160,
        "baufeld": 700,
        "haeuser": 1,
        "vg": 5,
      }
    `);
  });

  it('Kernzone: Befund statt Volumen', () => {
    const { lage, zone } = laden('zuerich-schoeneggstrasse-18');
    const recht = baurecht({ ...zone, abkuerzung: 'K', bezeichnung: 'Kernzone' }, 'ZH');
    expect(recht.kernzone).toBe(true);
    const v = variante(lage, recht, 'realistisch');
    expect('grund' in v && v.grund).toMatch(/Kernzone: Ortsbild, Bewilligung offen/);
  });
});
