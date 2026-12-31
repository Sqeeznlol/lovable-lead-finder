import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
import { registerBau, vorbereitung } from '@/lib/lead-vorbereitung';
import { tafeln, anrufPdf, knoepfe, telUrl } from '@/lib/lead-vorbereitung-pdf';
import { herkunft, telText } from '@/lib/lead-mail';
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
    expect([telText('+41790000001'), telText('0790000001'), telText('+49 30 1234')]).toEqual(['+41 79 000 00 01', '+41 79 000 00 01', '+49 30 1234']);
    // Ohne Nummer steht der Weg zur Nummer da, ohne Adresse keine Karte. Ein Grundbuch-Link nur in Zürich und im Thurgau.
    const ohne = { ...paket(2, { telefon: null, adresse: null, egrid: null }, { lv95: null, kanton: null }), ort: null };
    expect(knoepfe(ohne, SEITE).map(x => x.titel.split('  ')[0])).toEqual(['Nummer suchen', 'E-Mail', 'In Aurora öffnen']);
    expect(JSON.stringify(knoepfe(ohne, SEITE))).not.toMatch(/null|undefined/);
  });

  it('lässt keine Angabe weg, auch keine ohne eigene Zeile', () => {
    const t = JSON.stringify([tafeln(paket(1)), paket(1).v.antworten, herkunft(paket(1).lead)]);
    for (const w of ['Verkaufen', 'In den nächsten 12 Monaten', 'gemeinsam', 'Einfamilienhaus', '1968', '812 m²', 'in keiner Bauzone', 'Ablagerung', 'https://example.com/kbs/12', 'Mittelmässige', 'Neubau Einfamilienhaus', 'nebenan', 'haus geerbt verkaufen', '"Erbe"', 'Gaeste wc', 'vorhanden', 'Abends besser.', EGRID]) expect(t, w).toContain(w);
  });

  it('Übersicht vorne, je Lead eigene Seiten, jede Verknüpfung im PDF und auf der richtigen Seite', async () => {
    const pakete = [1, 2, 3].map(n => paket(n));
    const roh = (await anrufPdf(pakete, SEITE, new Date('2026-12-30T12:00:00Z'), ohneNetz)).output();
    const n = (roh.match(/\/URI \(/g) ?? []).length;
    expect(n).toBeGreaterThan(3 * 9);
    expect(roh).toContain('tel:+41790000000');
    // Die Übersicht springt auf drei verschiedene Seiten, und jede Seite führt zurück.
    expect((roh.match(/\/Dest \[/g) ?? []).length).toBeGreaterThanOrEqual(6);
    // Keine Gesprächstipps (31. Dezember, Julian: «Tipps braucht David nicht»).
    expect(roh).not.toMatch(/Fragen f|Preisvorstellung|Bei Verkauf: Wohnrecht/);
    // Keine Formularfelder: manche Programme zeigten die Eingabe nicht.
    expect(roh).not.toContain('/AcroForm');
    for (const n of [1, 2, 3]) expect(roh.split(`leads?lead=id-${n}`).length - 1).toBeGreaterThanOrEqual(1);
  });

  it('mit der Hausschrift gesetzt, auch mit fremden Buchstaben im Namen', async () => {
    const doc = await anrufPdf([paket(1, { name: 'Zoé Müller-Jovanović mit einem sehr langen Doppelnamen aus Hinterschellenberg' }), ...Array.from({ length: 11 }, (_, i) => paket(i + 2))], SEITE, new Date('2026-12-30T12:00:00Z'), laden);
    // Zwölf Leads: zwei Seiten Übersicht, dann je Kontakt genau eine.
    expect(doc.getNumberOfPages()).toBe(2 + 12);
    if (process.env.PDF_NACH) writeFileSync(process.env.PDF_NACH, Buffer.from(doc.output('arraybuffer')));
  }, 40_000);

  it('pro Kontakt eine Seite, auch mit langer Nachricht, vielen Antworten und Baugesuchen; ohne Adresse steht nichts Erfundenes', async () => {
    const lang = paket(1, { nachricht: 'Unser Haus steht seit vielen Jahren in der Familie und wir überlegen uns einen Verkauf. '.repeat(40) }, { formular: Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`sehr_lange_frage_nummer_${i}_zur_liegenschaft_und_ihrem_zustand?`, 'ja, vor einigen Jahren'])) });
    lang.gesuche = Array.from({ length: 9 }, () => lang.gesuche![0]);
    const ohne = { ...paket(2, { telefon: null, adresse: null, egrid: null, nachricht: null }, { lv95: null, parzelle: null, gemeinde: null, kanton: null }), ort: null, zusatz: null, gesuche: null, parzelle: null };
    const doc = await anrufPdf([lang, ohne], SEITE, new Date('2026-12-30T12:00:00Z'), laden);
    expect(doc.getNumberOfPages()).toBe(3);
    // Von einer langen Werbeadresse bleibt die Seite; die Startseite von Google sagt nichts Neues.
    const kam = (referrer: string) => JSON.stringify(tafeln(paket(4, {}, { referrer })).rechts);
    expect(kam('https://www.hauschecker.ch/ratgeber/liegenschaft-geerbt?utm_source=google&gbraid=0AAAA')).toContain('"hauschecker.ch/ratgeber/liegenschaft-geerbt"');
    expect(kam('https://www.google.com/')).not.toContain('google');
    expect(tafeln(ohne).eckdaten.reihen).toContainEqual(['Parzelle', 'ohne Adresse nicht bestimmt']);
    expect(JSON.stringify(tafeln(ohne))).not.toMatch(/ahrscheinlich|undefined|null/);
    // Ein Areal mit sieben Gebäuden: je Gebäude eine Zeile, nie über die Seite hinaus.
    const areal = paket(3); areal.v = vorbereitung(areal.lead, Array.from({ length: 7 }, () => EFH), new Date(), ORT);
    expect(tafeln(areal).eckdaten.reihen.filter(([t]) => t.startsWith('Gebäude'))).toHaveLength(5);
    expect(tafeln(areal).eckdaten.reihen).toContainEqual(['Weitere', '2 Gebäude']);
    if (process.env.PDF_LANG) writeFileSync(process.env.PDF_LANG, Buffer.from(doc.output('arraybuffer')));
  }, 40_000);
});
