import { describe, expect, it } from 'vitest';
import { gespraechsfragen, kantonName, objektArt, registerBau, vorbereitung } from '@/lib/lead-vorbereitung';
import { vorbereitungPdf } from '@/lib/lead-vorbereitung-pdf';

/**
 * Julian, 1. Dezember, zu einem Lead aus Sempach: «Zürich ist falsch, das
 * bitte kontrollieren ... Vorbereitung PDF für David ... ist es ein Haus,
 * Wohnung etc.». Die Daten hier sind erfunden und als TEST gekennzeichnet.
 */
const LEAD = {
  name: 'TEST Muster', email: 'test@example.com', telefon: '+41 79 000 00 00', adresse: 'Testweg 1, 6204 Sempach',
  egrid: 'CH000000000000', erstellt_am: '2026-12-01T08:15:00Z', bemerkung: null,
  angaben: { quelle: 'test', domain: 'hauschecker.ch', gemeinde: 'Sempach', kanton: 'LU', parzelle: '123', flaeche: 812, zone: 'Wohnzone',
    eigentuemer: 'erbengemeinschaft', absicht: 'verkaufen', zeitraum: '12', kaufangebot: true, utm_source: 'google', utm_campaign: 'verkaeufer' },
};
const EFH = registerBau({ gklas: 1110, gkat: 1020, gbauj: 1968, ganzwhg: 1, gastw: 2, garea: 120, gstat: 1004 });
const MFH = registerBau({ gklas: 1122, gkat: 1030, gbauj: 1985, ganzwhg: 6, gstat: 1004 });

describe('Gesprächsvorbereitung', () => {
  it('nennt den Kanton beim Namen, nie Zürich für Luzern', () => {
    expect(kantonName('LU')).toBe('Luzern');
    expect(kantonName('ZH')).toBe('Zürich');
    const v = vorbereitung(LEAD, [EFH]);
    const alles = JSON.stringify(v);
    expect(alles).toContain('Luzern');
    expect(alles).not.toMatch(/Zürich/);
  });

  it('sagt, was für ein Objekt es ist: Haus, Mehrfamilienhaus, Wohnung, unbebaut', () => {
    expect(objektArt([EFH], null)).toBe('Einfamilienhaus, 1 Wohnung, Baujahr 1968');
    expect(objektArt([MFH], null)).toBe('Mehrfamilienhaus, 6 Wohnungen, Baujahr 1985');
    expect(objektArt([MFH], { stock: '2. Stock', zimmer: 4.5, flaeche: 110 })).toMatch(/^Eigentumswohnung \(Stockwerkeigentum\): 2\. Stock/);
    expect(objektArt([], null)).toMatch(/^Unbebautes Grundstück/);
    // Projektierte Bauten zählen nicht als bestehend.
    expect(objektArt([registerBau({ gklas: 1110, gstat: 1001 })], null)).toMatch(/^Unbebautes/);
  });

  it('leitet die Fragen aus den Antworten ab', () => {
    const f = gespraechsfragen(LEAD.angaben, [MFH]);
    expect(f.join(' ')).toMatch(/Erbengemeinschaft/);
    expect(f.join(' ')).toMatch(/Kaufangebot/);
    expect(f.join(' ')).toMatch(/Mieterspiegel/);
  });

  it('das PDF trägt Kurzfassung, Fragen und alle Angaben als echten Text', () => {
    const doc = vorbereitungPdf(vorbereitung(LEAD, [EFH]));
    const roh = doc.output();
    for (const t of ['Gesprächsvorbereitung', 'Für das Gespräch', 'Einfamilienhaus', 'Luzern', 'Grundbuch', 'TEST Muster']) {
      // Die Standardschrift kodiert Latin-1: Umlaute stehen so im Datenstrom, wie sie hier stehen.
      expect(roh).toContain(t);
    }
    expect(doc.getNumberOfPages()).toBeLessThanOrEqual(2);
  });

  // 26. Dezember: eine Frage aus dem Formular lag im PDF über der Antwort.
  it('lange Fragen brechen um, und der ÖREB-Link führt zum Kataster des Kantons', () => {
    const l = { ...LEAD, angaben: { domain: 'Facebook-Formular', formular: { 'um_welche_liegenschaft_geht_es_und_wie_viele_wohnungen_hat_sie?': 'mehrfamilienhaus' } } };
    const ort = { stand: 'unsicher' as const, hinweis: 'Der Ort wurde nicht genannt.', kanton: 'LU', anzahl: 1, stellen: [{ egrid: 'CH468850358944', parzelle: '7', gemeinde: 'Luzern', kanton: 'LU', gis: 'https://svc.geo.lu.ch/oereb/extract/url/?EGRID=CH468850358944', pdf: null, stelle: null, adresse: 'Testweg 1, 6204 Sempach', e: 1, n: 1 }] };
    const roh = vorbereitungPdf(vorbereitung(l, null, new Date(), ort)).output();
    expect(roh).toContain('ÖREB-Kataster Kanton Luzern, Parzelle 7 Luzern');
    expect(roh).toContain('https://svc.geo.lu.ch/oereb/extract/url/?EGRID=CH468850358944');
    expect(roh).not.toContain('Um welche Liegenschaft geht es und wie viele Wohnungen hat sie?');
    expect(roh).toContain('Der Ort wurde nicht genannt. Bitte klären.');
    expect(roh).not.toContain('Unbebautes');
    // Eine Adresse mit Hausnummer ist nie «unbebaut», auch wenn das Register an der Parzelle nichts führt.
    expect(vorbereitung(LEAD, []).objekt).toContain('Kein Gebäude im Register');
  });
});
