import { describe, expect, it } from 'vitest';
import { gekommen, gemacht, geschrieben, weitere } from '../../../api/_lib/lead-zusammenfassung.js';

/** Was ein Lead gemacht und geschrieben hat (26. Dezember). Alle Personen erfunden. */
const am = '2026-12-26T09:14:00Z';
describe('Zusammenfassung eines Leads', () => {
  it('Check-Seite: Schritte, Wohnung, Herkunft', () => {
    const l = { erstellt_am: am, angaben: { quelle: 'check', domain: 'hauschecker.ch', absicht: 'verkaufen', zeitraum: 12, eigentuemer: 'allein', kaufangebot: true, utm_source: 'google', utm_term: 'haus verkaufen', utm_campaign: 'verkaeufer',
      wohnung: { stock: '2. Stock', zimmer: 4.5, flaeche: 110 }, wohnadresse: 'TEST-Gasse 3, 8000 Zürich' } };
    expect(gemacht(l)).toBe('Am 26. Dezember 2026 um 10:14 Uhr auf hauschecker.ch die Liegenschaft geöffnet und das Ergebnis erhalten, die Wohnung 2. Stock · 4,5 Zi. · 110 m² gewählt, die Fragen beantwortet und die Kontaktangaben gesendet. Gekommen über Google, Suchbegriff «haus verkaufen», Kampagne «verkaeufer».');
    expect(geschrieben(l)).toEqual([['Will', 'Verkaufen'], ['Zeitraum', 'In den nächsten 12 Monaten'], ['Eigentümer', 'Ja, allein'], ['Kaufangebot', 'gewünscht'], ['Gewählte Wohnung', '2. Stock · 4,5 Zi. · 110 m²'], ['Wohnadresse', 'TEST-Gasse 3, 8000 Zürich']]);
  });

  it('Facebook: jede eigene Frage, Freitext im Wortlaut, Kontaktfelder nicht doppelt', () => {
    const l = { erstellt_am: am, adresse: 'Testweg 1, Zug', email: 'x@example.ch', telefon: '1', nachricht: 'Zeile 1\nZeile 2', angaben: { domain: 'Facebook-Formular', utm_source: 'instagram', meta_formular: '1072664232515232', herkunft: { kampagne: 'K', anzeige: 'A' },
      formular: { full_name: 'TEST', 'e-mail': 'x@example.ch', phone_number: '1', kanton: 'zug', adresse: 'Testweg 1, Zug', 'was_möchten_sie_uns_sagen?': 'Haus der Eltern_TEST, 3 Geschwister' } } };
    // Eine blosse Nummer ist kein Name eines Formulars.
    expect(gemacht(l)).toBe('Am 26. Dezember 2026 um 10:14 Uhr das Formular auf Instagram ausgefüllt und gesendet (Anzeige «A», Kampagne «K»).');
    expect(geschrieben(l)).toEqual([['Nachricht', 'Zeile 1\nZeile 2'], ['Kanton', 'Zug'], ['Was möchten sie uns sagen?', 'Haus der Eltern_TEST, 3 Geschwister']]);
  });

  it('sagt nichts, was der Lead nicht sagt', () => {
    expect(gekommen({})).toBeNull();
    expect(gemacht({ art: 'bewertung', angaben: {} })).toBe('Über die Webseite eine Bewertung angefragt.');
    expect(geschrieben({ angaben: {} })).toEqual([]);
    expect(geschrieben({ adresse: 'Testweg 1', angaben: { wohnadresse: 'testweg 1' } })).toEqual([['Wohnadresse', 'gleich wie die Liegenschaft']]);
  });

  it('was wie ein Kontaktfeld heisst, aber eine Antwort ist, bleibt; ebenso eine E-Mail, die nicht taugte', () => {
    expect(geschrieben({ telefon: '1', angaben: { formular: { 'telefonisch_erreichbar_ab?': 'ab 18 Uhr', email: 'ohne at', phone_number: '1' } } })).toEqual([['Telefonisch erreichbar ab?', 'ab 18 Uhr'], ['Email', 'ohne at']]);
  });

  it('Seite «Bewertung»: was die Person zum Haus einträgt', () => {
    expect(geschrieben({ art: 'bewertung', angaben: { objektart: 'Einfamilienhaus', wohnflaeche: '140', baujahr: '1968' } })).toEqual([['Objektart', 'Einfamilienhaus'], ['Wohnfläche', '140 m²'], ['Baujahr laut Eigentümer', '1968']]);
  });

  it('eine unbekannte Angabe wird gezeigt, Kennungen der Werbung nicht', () => {
    expect(weitere({ neu_hier: 'x', gclid: 'abc', meta_lead: '1', leer: '', ja: true })).toEqual([['Neu hier', 'x'], ['Ja', 'ja']]);
  });
});
