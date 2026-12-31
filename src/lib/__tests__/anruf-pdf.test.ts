import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
import { registerBau, vorbereitung } from '@/lib/lead-vorbereitung';
import { abschnitte, anrufPdf, knoepfe, telUrl } from '@/lib/lead-vorbereitung-pdf';
import { herkunft } from '@/lib/lead-mail';
import type { LeadPaket } from '@/lib/lead-paket';
import type { LeadOrt } from '@/lib/lead-ort';

/**
 * Julian, 30. Dezember, zum PDF für den Anruf: «nein alles, jede Info, dass er
 * auch klicken kann». Alle Personen, Nummern und Parzellen hier sind erfunden.
 */
const SEITE = 'https://www.wohntraums.life';
const EGRID = 'CH000000000000';
const ORT: LeadOrt = { stand: 'gefunden', kanton: 'SZ', anzahl: 1, hinweis: null, stellen: [{ egrid: EGRID, parzelle: '7', gemeinde: 'Sattel', kanton: 'SZ', gis: `https://map.geo.sz.ch/oereb/?EGRID=${EGRID}`, pdf: `https://map.geo.sz.ch/oereb/pdf?EGRID=${EGRID}`, stelle: null, adresse: 'Musterweg 1, 6417 Sattel', e: 2690000, n: 1215000 }] };
const EFH = registerBau({ gklas: 1110, gkat: 1020, gbauj: 1968, ganzwhg: 1, gastw: 2, garea: 120, gstat: 1004 });
function paket(nr: number, mehr: Record<string, unknown> = {}, angaben: Record<string, unknown> = {}): LeadPaket {
  const lead = { id: `id-${nr}`, name: `Muster Person ${nr}`, email: `person${nr}@example.com`, telefon: '+41 (0)79 000 00 00', adresse: 'Musterweg 1, 6417 Sattel', egrid: EGRID, erstellt_am: '2026-12-29T09:00:00Z', bearbeitet: false,
    bemerkung: 'Abends besser.', nachricht: 'Wir möchten wissen, was unser Haus wert ist.\nBitte erst nach 18 Uhr anrufen.',
    angaben: { domain: 'hauschecker.ch', quelle: 'check', gemeinde: 'Sattel', kanton: 'SZ', parzelle: '7', flaeche: 812, lv95: [2690000, 1215000], absicht: 'verkaufen', zeitraum: '12', eigentuemer: 'gemeinsam', utm_source: 'google', utm_campaign: 'erbe', utm_term: 'haus geerbt verkaufen', gaeste_wc: 'vorhanden',
      formular: { 'um_welche_liegenschaft_geht_es_und_wie_viele_wohnungen_hat_sie_genau_im_moment?': 'einfamilienhaus' }, ...angaben } as Record<string, unknown>, ...mehr };
  return { lead, ort: ORT, v: vorbereitung(lead, [EFH], new Date('2026-12-30T12:00:00Z'), ORT), fehlt: [], bild: null,
    parzelle: { nummer: '7', egrid: EGRID, flaeche: 812, zone: null, gemeinde: 'Sattel' },
    zusatz: { oereb: null, belastet: [{ typ: 'Ablagerung', status: 'überwachungsbedürftig', behoerde: 'Kanton', nummer: '12', link: 'https://example.com/kbs/12' }], oev: 'Mittelmässige Erschliessung', radon: 7, baugrund: 'C', solar: { kwh: 9000, flaeche: 60, eignung: 'sehr gut' } },
    gesuche: [{ id: 'g', publiziert_am: '2026-10-02', gemeinde: 'Sattel', adresse: 'Musterweg 3', parzelle_nr: '8', egrid: 'CH111111111111', beschreibung: 'Neubau Einfamilienhaus', bauherrschaft: null, parzelle_id: null, nachbar_egrids: [EGRID], erfasst_am: '', quelle: 'amtsblatt', publikation_id: 'abc', quelle_url: 'https://amtsblatt.sz.ch/#!/x/abc', publiziert_bis: '2099-01-01' }] };
}
const laden = async (p: string) => { const b = readFileSync(`public/${p}`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; };
const ohneNetz = async () => { throw new Error('aus'); };

describe('PDF für den Anruf', () => {
  it('jeder Weg ist ein Knopf: Anruf, E-Mail, Karten, Kataster des Kantons, Aurora, CALC', () => {
    const k = Object.fromEntries(knoepfe(paket(1), SEITE).map(x => [x.titel.split('  ')[0], x.url]));
    expect(k).toEqual({ Anrufen: 'tel:+41790000000', 'E-Mail': expect.stringMatching(/^mailto:person1@example\.com\?subject=/), 'In Aurora öffnen': `${SEITE}/leads?lead=id-1`, 'Google Maps': expect.stringContaining('Musterweg%201'),
      'Karte des Bundes': expect.stringContaining('E=2690000&N=1215000'), 'ÖREB Schwyz': ORT.stellen[0].gis, 'ÖREB-Auszug (PDF)': ORT.stellen[0].pdf, 'Kalkulieren in CALC': `${SEITE}/calc?anfrage=id-1` });
    expect(telUrl('076 123-45 67')).toBe('tel:0761234567');
    // Ohne Nummer steht der Weg zur Nummer da, ohne Adresse keine Karte. Ein Grundbuch-Link nur in Zürich und im Thurgau.
    const ohne = { ...paket(2, { telefon: null, adresse: null, egrid: null }, { lv95: null, kanton: null }), ort: null };
    expect(knoepfe(ohne, SEITE).map(x => x.titel.split('  ')[0])).toEqual(['Nummer suchen', 'E-Mail', 'In Aurora öffnen']);
    expect(JSON.stringify(knoepfe(ohne, SEITE))).not.toMatch(/null|undefined/);
  });

  it('lässt keine Angabe weg, auch keine ohne eigene Zeile', () => {
    const t = JSON.stringify([abschnitte(paket(1)), paket(1).v.antworten, herkunft(paket(1).lead)]);
    for (const w of ['Verkaufen', 'In den nächsten 12 Monaten', 'gemeinsam', 'Einfamilienhaus', '1968', '812 m²', 'in keiner Bauzone', 'Ablagerung', 'https://example.com/kbs/12', 'Mittelmässige', 'sehr gut', 'Neubau Einfamilienhaus', 'nebenan', 'haus geerbt verkaufen', '"Erbe"', 'Gaeste wc', 'vorhanden', 'Abends besser.', EGRID, 'Grundbuchamt']) expect(t, w).toContain(w);
  });

  it('Übersicht vorne, je Lead eigene Seiten, jede Verknüpfung im PDF und auf der richtigen Seite', async () => {
    const pakete = [1, 2, 3].map(n => paket(n));
    const roh = (await anrufPdf(pakete, SEITE, new Date('2026-12-30T12:00:00Z'), ohneNetz)).output();
    const n = (roh.match(/\/URI \(/g) ?? []).length;
    expect(n).toBeGreaterThan(3 * 12);
    expect(roh).toContain('tel:+41790000000');
    // Die Übersicht springt auf drei verschiedene Seiten, und jede Seite führt zurück.
    expect((roh.match(/\/Dest \[/g) ?? []).length).toBeGreaterThanOrEqual(6);
    // Keine Gesprächstipps (31. Dezember, Julian: «Tipps braucht David nicht»).
    expect(roh).not.toMatch(/Fragen f|Preisvorstellung|Bei Verkauf: Wohnrecht/);
    // Keine Formularfelder: manche Programme zeigten die Eingabe nicht.
    expect(roh).not.toContain('/AcroForm');
    for (const n of [1, 2, 3]) expect(roh.split(`leads?lead=id-${n}`).length - 1).toBeGreaterThanOrEqual(2);
  });

  it('mit der Hausschrift gesetzt, auch mit fremden Buchstaben im Namen', async () => {
    const doc = await anrufPdf([paket(1, { name: 'Zoé Müller-Jovanović mit einem sehr langen Doppelnamen aus Hinterschellenberg' }), ...Array.from({ length: 11 }, (_, i) => paket(i + 2))], SEITE, new Date('2026-12-30T12:00:00Z'), laden);
    // Zwölf Leads brauchen zwei Seiten Übersicht.
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(2 + 12);
    if (process.env.PDF_NACH) writeFileSync(process.env.PDF_NACH, Buffer.from(doc.output('arraybuffer')));
  }, 40_000);
});
