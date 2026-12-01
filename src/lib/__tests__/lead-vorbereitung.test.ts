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
});
