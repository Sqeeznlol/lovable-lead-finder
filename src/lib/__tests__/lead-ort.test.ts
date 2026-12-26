import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { eineStelle, fundstelle, gefundenSatz, kantonAngabe, kantonKuerzel, ortZumLead, passende, zerlegt } from '../../../api/_lib/lead-ort.js';
import { mitOrt } from '@/lib/lead-ort';

/**
 * Der ÖREB-Kataster zur Adresse eines Leads (26. Dezember, Julian: «im richtigen GIS, also pro Kanton den richtigen»).
 * Die Adressen sind öffentliche Gebäude; Antworten wie der Bund sie am 26. Dezember lieferte, gekürzt.
 */
const ZUG = { number: '255', gemeindename: 'Zug', kanton: 'Zug', egris_egrid: 'CH790674706564', realestate_type: 'Liegenschaft', firmenname: 'Amt für Grundbuch und Geoinformation Kanton Zug ',
  oereb_webservice: 'https://oereb.zg.ch/oereb/extract/xml?EGRID=CH790674706564&GEOMETRY=true', oereb_extract_pdf: 'https://oereb.zg.ch/ors/extract/pdf/?EGRID=CH790674706564', oereb_extract_url: 'https://oereb.zg.ch/ors/extract/url/?EGRID=CH790674706564' };
const adr = (s: string, plz: string, ort: string, kt: string, y = 2681270, x = 1225378) => ({ label: `${s} <b>${plz} ${ort}</b>`, detail: `${s} ${plz} ${ort} 1 ${ort} ch ${kt}`.toLowerCase(), y, x });
const bund = (a: unknown = ZUG) => vi.fn(async () => ({ ok: true, json: async () => ({ results: a ? [{ attributes: a }] : [] }) })) as never;

describe('ÖREB zur Adresse', () => {
  it('nimmt den Einstieg, den der Bund für die Parzelle nennt, mit der EGRID des Leads', () => {
    expect(fundstelle(ZUG)).toMatchObject({ kanton: 'ZG', parzelle: '255', gis: 'https://oereb.zg.ch/ors/extract/url/?EGRID=CH790674706564', pdf: 'https://oereb.zg.ch/ors/extract/pdf/?EGRID=CH790674706564' });
    const andere = fundstelle(ZUG, 'CH000000000000');
    expect(andere).toMatchObject({ parzelle: null, pdf: 'https://oereb.zg.ch/ors/extract/pdf/?EGRID=CH000000000000' });
    expect(fundstelle({ ...ZUG, oereb_extract_url: 'javascript:alert(1)' })!.gis).toBeNull();
  });

  it('kennt jeden Kanton, wie Menschen, Meta und der Bund ihn schreiben', () => {
    for (const [t, k] of [['Zürich', 'ZH'], ['zuerich', 'ZH'], ['ZH', 'ZH'], ['Kanton Zug', 'ZG'], ['st._gallen', 'SG'], ['Fribourg', 'FR'], ['Genève', 'GE'], ['Vaud', 'VD'], ['Ticino', 'TI'], ['Graubünden', 'GR'], ['graubuenden', 'GR'], ['anderer', null], ['', null]]) expect([t, kantonKuerzel(t)]).toEqual([t, k]);
    expect(kantonAngabe({ formular: { 'in_welchem_kanton?': 'luzern' } })).toBe('LU');
  });

  it('liest die getippte Adresse', () => {
    expect(zerlegt('Bergstr. 12a, 8712 Stäfa')).toMatchObject({ strasse: 'bergstrasse', nummer: '12a', plz: '8712', ort: ['stafa'] });
    expect(zerlegt('Bahnhofstrasse Nr. 9 Schwyz')).toMatchObject({ nummer: '9', plz: null, ort: ['schwyz'] });
    expect(zerlegt('8712 Stäfa, Bahnhofstrasse 12')).toMatchObject({ strasse: 'bahnhofstrasse', nummer: '12', plz: '8712', ort: ['stafa'] });
    expect(zerlegt('Bahnhofstrasse 12-14, 8001 Zürich')).toMatchObject({ nummer: '12', bereich: '12-14', plz: '8001' });
    expect(zerlegt('Bergstrasse 12, Stäfa, Kanton Zürich')).toMatchObject({ kanton: 'ZH', ort: ['stafa'] });
    expect(zerlegt('Marktgasse 58, Wil SG')).toMatchObject({ kanton: 'SG', ort: ['wil'] });
    expect(zerlegt('Dorfstrasse, Kloten')).toBeNull();
    expect(zerlegt('8302 Kloten')).toBeNull();
  });

  it('nimmt nur, was zu Strasse, Nummer, Ort und Kanton passt', () => {
    const t = [adr('Hauptstrasse 12', '5000', 'Aarau', 'ag'), adr('Hauptstrasse 12', '7432', 'Zillis', 'gr'), adr('Hauptstrasse 120', '5000', 'Aarau', 'ag')];
    expect(passende(t, zerlegt('Hauptstrasse 12'), null)).toHaveLength(2);
    expect(passende(t, zerlegt('Hauptstrasse 12'), 'AG')).toHaveLength(1);
    expect(passende(t, zerlegt('Hauptstrasse 12 Zillis'), null)[0].kanton).toBe('GR');
    expect(passende(t, zerlegt('Hauptstrasse 12 Bern'), null)).toHaveLength(0);
  });

  // Befunde der unabhängigen Prüfung vom 26. Dezember, mit echten Adressen nachgestellt.
  it('der Ort im Strassennamen ist nicht der Ort der Liegenschaft', () => {
    const t = [adr('Avenue de Morges 88', '1004', 'Lausanne', 'vd')];
    expect(passende(t, zerlegt('Avenue de Morges 88, Morges'), 'VD')).toEqual([]);
    expect(passende(t, zerlegt('Avenue de Morges 88, Lausanne'), 'VD')).toHaveLength(1);
  });

  it('Postleitzahl und Ort widersprechen sich: beide stehen da, keine gilt still', async () => {
    const t = [adr('Dorfstrasse 5', '8712', 'Stäfa', 'zh'), adr('Dorfstrasse 5', '8703', 'Erlenbach', 'zh')];
    expect(passende(t, zerlegt('Dorfstrasse 5, 8703 Stäfa'), 'ZH')).toHaveLength(2);
    const eine = await ortZumLead({ adresse: 'Bahnhofstrasse 1, 8000 Zürich', egrid: null, angaben: {} }, async () => [adr('Bahnhofstrasse 1', '8001', 'Zürich', 'zh')], bund());
    expect(eine.stand).toBe('unsicher');
    expect(gefundenSatz(eine)).toBe('Gefunden zur Adresse Bahnhofstrasse 1, 8001 Zürich. Die Postleitzahl 8000 passt nicht dazu. Bitte klären.');
    expect(eineStelle(eine)).toBeTruthy();
    const bereich = await ortZumLead({ adresse: 'Bahnhofstrasse 1-3, 8001 Zürich', egrid: null, angaben: {} }, async () => [adr('Bahnhofstrasse 1', '8001', 'Zürich', 'zh')], bund());
    expect(bereich.hinweis).toBe('Gesucht ist nur Nummer 1 von 1-3.');
  });

  it('wo jedes Wort des Orts passt, zählt nur das', () => {
    const t = [adr('Dorfstrasse 1', '8915', 'Hausen am Albis', 'zh'), adr('Dorfstrasse 1', '8910', 'Affoltern am Albis', 'zh')];
    expect(passende(t, zerlegt('Dorfstrasse 1, Hausen am Albis'), null).map((x: { plz: string }) => x.plz)).toEqual(['8915']);
  });

  it('Punkt und E-GRID der Check-Seite gehen vor, ohne Adresssuche', async () => {
    const suchen = vi.fn();
    const o = await ortZumLead({ adresse: 'Testweg 1, 6300 Zug', egrid: 'CH790674706564', angaben: { lv95: [2681270, 1225378] } }, suchen, bund());
    expect(o).toMatchObject({ stand: 'lead', kanton: 'ZG' });
    expect(suchen).not.toHaveBeenCalled();
  });

  it('eine getippte Adresse gilt nur, wenn sie eindeutig ist', async () => {
    const lead = (adresse: string | null, kanton?: string) => ({ adresse, egrid: null, angaben: { formular: { kanton } } });
    const suche = (...t: unknown[]) => async () => t;
    const zug = adr('Aabachstrasse 5', '6300', 'Zug', 'zg');
    expect(await ortZumLead(lead('Aabachstrasse 5, Zug', 'zug'), suche(zug), bund())).toMatchObject({ stand: 'gefunden', hinweis: null });
    // Im falschen Kanton: gezeigt, aber gekennzeichnet und nicht übernommen.
    const anders = await ortZumLead(lead('Aabachstrasse 5, Zug', 'bern'), suche(zug), bund());
    expect(anders).toMatchObject({ stand: 'unsicher', hinweis: 'Der genannte Kanton Bern passt nicht dazu.', kanton: 'ZG' });
    expect(mitOrt({ id: '1', ...lead('x') }, anders as never).egrid).toBeNull();
    expect(await ortZumLead(lead('Aabachstrasse 5'), suche(zug), bund())).toMatchObject({ stand: 'unsicher', hinweis: 'Der Ort wurde nicht genannt.' });
    const viele = Array.from({ length: 9 }, (_, i) => adr('Hauptstrasse 12', String(5000 + i), `Ort${'abcdefghi'[i]}`, 'ag'));
    expect(await ortZumLead(lead('Hauptstrasse 12', 'aargau'), suche(...viele), bund())).toMatchObject({ stand: 'mehrere', anzahl: 9, stellen: [] });
    expect((await ortZumLead(lead('Dorfstrasse, Kloten'), suche(), bund())).stand).toBe('nummer');
    expect((await ortZumLead(lead(null), suche(), bund())).stand).toBe('ohne');
    expect((await ortZumLead(lead('Nirgendweg 3, Zug'), suche(zug), bund())).stand).toBe('nicht');
  });

  it('kein ÖREB-Link wird mehr selbst zusammengesetzt', () => {
    for (const d of ['api/lead-meldung.js', 'src/lib/parzelle-zusatz.ts', 'src/components/LeadDetail.tsx', 'src/lib/lead-vorbereitung.ts']) expect([d, /extract\/(pdf|url)\//.test(readFileSync(d, 'utf8'))]).toEqual([d, false]);
  });
});
