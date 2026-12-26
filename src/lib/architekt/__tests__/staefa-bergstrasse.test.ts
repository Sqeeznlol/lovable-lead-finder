/**
 * Prüffall Kernzone und Schutz (24. Dezember 2026, Julian: «Bergstrasse 12, Stäfa … Kernzone aufpassen. ISOS,
 * Heimatschutz: alles klären»). Parzelle 7214, 841 m², ganz in der Kernzone A; das Haus (109 m²) ist im
 * Kernzonenplan Ötikon/Oberhausen bezeichnet. Lage, Zone, Denkmalschutzobjekte und ISOS am 24. Dezember beim
 * Kanton und beim Bund geholt und gekürzt (lageKuerzen), ohne Eigentümer. Sollwerte aus dem ÖREB-Auszug und der
 * Bauordnung (docid 6111, Art. 3, 4, 8, 9), nicht aus dem Programm übernommen.
 *
 * Vorher: Zone, Grenzabstand, Höhe, Ziffer «erfüllt» an einem freien Neubau mit Flachdach und Attika, der Bestand
 * «würde abgebrochen», kein Wort zu ISOS und Denkmalschutz.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { regelnAusZh } from '@/lib/machbarkeit-daten';
import { baurecht } from '@/lib/architekt/baurecht';
import { variante } from '@/lib/architekt/volumen';
import { pruefliste } from '@/lib/architekt/pruefliste';
import { bestandKennzahl, ortsbilderNah, denkmaelerAus, kernzoneLesen, kernzoneWarnung, ortsbilderAus, schutzOffen, zweiWege } from '@/lib/architekt/schutz';
import type { Lage } from '@/lib/architekt/typen';

const f = JSON.parse(readFileSync(join(__dirname, 'faelle', 'staefa-bergstrasse-12.json'), 'utf8')) as { adresse: string; zone: Record<string, unknown>; lage: Lage };
const recht = baurecht(regelnAusZh(f.zone), 'ZH');
const kern = kernzoneLesen(recht, f.lage);

describe('Stäfa, Bergstrasse 12 (Kernzone A, bezeichnetes Gebäude)', () => {
  it('liest Kernzone, Kernzonenplan und das bezeichnete Gebäude aus dem ÖREB', () => {
    expect(f.lage.parzelle).toMatchObject({ nummer: '7214', flaeche: 841 });
    expect(recht.kuerzel).toBe('KA');
    expect(kern.kernzone).toBe(true);
    expect(kern.kernzonenplan?.text).toMatch(/Ötikon\/Oberhausen/);
    // ÖREB: «Bezeichnete Gebäude gem. Art. 4 BZO (KP)» auf 108.5 m², genau der Fussabdruck des Hauses.
    expect(kern.bezeichnet?.anteil).toBeCloseTo(108.5 / 841, 2);
    expect(kern.bestand?.m2).toBeGreaterThan(107);
    expect(kern.bestand?.m2).toBeLessThan(110);
    // Gebäuderegister EGID 76957: 3 Geschosse.
    expect(kern.bestand?.geschosse).toBe(3);
    // Neuer Kernzonenplan genehmigt am 5. Oktober 2026, nicht in Kraft: Vorwirkung.
    expect(kern.kernzonenplanNeu).not.toBeNull();
  });

  it('nimmt den Wortlaut der Bauordnung mit Fundstelle', () => {
    const art = (a: string) => kern.regeln?.regeln.find(r => r.art === a);
    expect(art('bezeichnet')).toMatchObject({ fundstelle: 'Art. 4 Abs. 1 (S. 12)' });
    expect(art('bezeichnet')?.wortlaut).toBe('Für die bezeichneten Gebäude ist nur der Umbau oder Ersatzbau gemäss Artikel 3 Absätze 1 und 2 zugelassen.');
    expect(art('abbruch')?.fundstelle).toBe('Art. 9 Abs. 2 (S. 14)');
    expect(art('bestand')?.fundstelle).toBe('Art. 3 Abs. 1 (S. 11)');
    // Ohne zweiten Leser nicht «gegengeprüft».
    expect(kern.regeln?.stufe).toBe('eingelesen');
  });

  it('die Prüfliste hakt am Neubau nichts ab, was die Kernzone ausschliesst', () => {
    const v = variante(f.lage, recht, 'realistisch');
    if ('grund' in v) throw new Error(v.grund);
    const p = pruefliste({ recht, variante: v, projekt: null, kernzone: kern, schutz: f.lage.schutz });
    const punkt = (t: string) => p.find(x => x.titel === t)!;
    expect(punkt('Zone').stand).toBe('verletzt');
    expect(punkt('Zone').quelle).toMatch(/Art\. 4 Abs\. 1/);
    expect(punkt('Höhe').stand).toBe('offen');
    expect(punkt('Ziffer').stand).toBe('offen');
    expect(punkt('Ziffer').wert).toMatch(/gilt nicht für den Bestand/);
    // Ohne die Zahl des Neubaus (24. Dezember).
    expect(punkt('Ziffer').wert).not.toMatch(/\d/);
    expect(punkt('Höhe').wert).not.toMatch(/\d/);
    // Gegenprüfung 24. Dezember: auch Grenzabstand, Parkplätze und Lift messen den unzulässigen Neubau, nie ein Haken.
    expect(p.filter(x => x.titel !== 'Zone' && x.stand === 'erfuellt').map(x => x.titel)).toEqual([]);
    expect(punkt('Grenzabstand').wert).toMatch(/gilt nicht für den Bestand/);
    // Ohne Neubau (die Seite reicht keinen mehr hinein) dieselben Sätze, nie «kein Projekt gezeichnet» neben dem Vorschlag.
    const ohne = pruefliste({ recht, variante: null, projekt: null, kernzone: kern, schutz: f.lage.schutz });
    expect(ohne.map(x => x.wert).join(' ')).not.toMatch(/kein Projekt gezeichnet|keine Variante gerechnet/);
    expect(ohne.find(x => x.titel === 'Lift')!.wert).toMatch(/kein Neubau zugelassen/);
    // Ortsbild und Schutz: nie ein Haken.
    expect(punkt('Ortsbild und Schutz').stand).toBe('offen');
    expect(punkt('Ortsbild und Schutz').wert).toMatch(/Nr\. 6210/);
    expect(punkt('Ortsbild und Schutz').wert).toMatch(/nicht im Datensatz der Denkmalschutzobjekte/);
    expect(p.some(x => x.stand === 'erfuellt' && /Zone|Ortsbild|Höhe|Ziffer/.test(x.titel))).toBe(false);
  });

  it('nennt zwei Wege aus dem Bestand und ohne Preis', () => {
    const w = zweiWege(kern);
    expect(w.map(x => x.titel)).toEqual(['Erhalt und Umbau des Bestands', 'Ersatzbau im bisherigen Profil']);
    // 108.5 m² × 3 Geschosse.
    expect(w[0].satz).toMatch(/× 3 Geschosse, rund 32[56] m² Geschossfläche/);
    expect(w.map(x => x.satz).join(' ')).not.toMatch(/CHF/);
    expect(kernzoneWarnung(kern)).toMatch(/freier Neubau ist nicht zugelassen/);
  });

  it('ISOS und Denkmalschutz aus den Diensten, offen bis zur Abklärung', () => {
    const s = f.lage.schutz!;
    expect(s.ortsbilder?.[0]).toMatchObject({ nummer: 6210, titel: 'Stäfa' });
    // Bergstrasse 12 (EGID 76957) steht nicht im Datensatz; die geschützten Nachbarn schon.
    expect(s.denkmaeler?.some(d => d.egid === '76957' || d.abstand === 0)).toBe(false);
    expect(s.denkmaeler?.some(d => /Bergstrasse 19/.test(d.strasse))).toBe(true);
    const o = schutzOffen(kern, s);
    expect(o.join(' ')).toMatch(/kommunales Inventar/i);
    expect(o.join(' ')).toMatch(/Erhaltungsziel/);
    expect(o.join(' ')).toMatch(/neuer Kernzonenplan/i);
  });

  it('Kennzahl oben: Bestand statt Baumassenziffer; ISOS nur das Ortsbild der Gemeinde (Mutzmalen 942 m fällt weg)', () => {
    expect(bestandKennzahl(kern.bestand!)).toBe('109 m², 3 Geschosse, 1902');
    expect(ortsbilderNah(f.lage.schutz!.ortsbilder, recht.gemeinde)?.map(o => o.nummer)).toEqual([6210]);
    expect(ortsbilderNah([{ nummer: 1, titel: 'Weiler', kategorie: null, url: null, abstand: 250 }], 'Stäfa')).toHaveLength(1);
  });

  it('liest die Antworten der Dienste ohne Ausfall', () => {
    expect(ortsbilderAus({ results: [{ attributes: { nummer: 1, name: 'A' } }, { attributes: { nummer: 1, name: 'A' } }] })).toHaveLength(1);
    expect(() => ortsbilderAus({ fehler: 1 })).toThrow();
    const umriss = [[[[0, 0], [10, 0], [10, 10], [0, 10]]]] as Lage['parzelle']['umriss'];
    const d = denkmaelerAus([{ properties: { strasse: 'X' }, geometry: { type: 'Point', coordinates: [5, 5] } }, { properties: { strasse: 'Y' }, geometry: { type: 'Point', coordinates: [500, 5] } }], umriss);
    expect(d).toEqual([expect.objectContaining({ strasse: 'X', abstand: 0 })]);
  });

  it('ohne bezeichnetes Gebäude bleibt alles wie vorher (Stationsstrasse 32, W2)', () => {
    const w2 = JSON.parse(readFileSync(join(__dirname, 'faelle', 'staefa-stationsstrasse-32.json'), 'utf8')) as { zone: Record<string, unknown>; lage: Lage };
    const r2 = baurecht(regelnAusZh(w2.zone), 'ZH');
    const k2 = kernzoneLesen(r2, w2.lage);
    expect(k2.kernzone).toBe(false);
    expect(k2.bezeichnet).toBeNull();
    expect(kernzoneWarnung(k2)).toBeNull();
    expect(pruefliste({ recht: r2, variante: null, projekt: null, kernzone: k2 }).find(x => x.titel === 'Zone')?.stand).toBe('erfuellt');
  });
});
