import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { render, screen, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { useState } from 'react';

vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: async () => ({ data: [], error: null }), from: () => ({}) } }));

import { LeadDetail, type Lead } from '@/components/LeadDetail';
import { filterAus, leadZustand } from '@/components/Leads';

// Roter Faden, Paket 3: Lead-Ansicht mit Kurzfassung oben, Kontakt nicht doppelt, Erledigt mit Rückgängig.
const LEAD: Lead = {
  id: 'l1', name: 'TEST Muster', email: 'test@example.org', telefon: '079 000 00 00', adresse: 'Teststrasse 1, 8000 Zürich', egrid: null,
  angaben: { absicht: 'verkaufen', zeitraum: '12', eigentuemer: 'allein', domain: 'hauschecker.ch', utm_source: 'test' },
  erstellt_am: '2026-12-18T08:00:00Z', bearbeitet: false, bemerkung: null,
};

// Ein öffentliches Gebäude, wie der Bund es am 26. Dezember lieferte.
const TREFFER = { label: 'Hirschengraben 17 <b>6003 Luzern</b>', detail: 'hirschengraben 17 6003 luzern 1061 luzern ch lu', origin: 'address', y: 2665900, x: 1211300 };
const STAND = { number: '7', gemeindename: 'Luzern', kanton: 'Luzern', egris_egrid: 'CH468850358944', realestate_type: 'Liegenschaft', firmenname: 'TEST Stelle',
  oereb_extract_pdf: 'https://svc.geo.lu.ch/oereb/extract/pdf/?EGRID=CH468850358944', oereb_extract_url: 'https://svc.geo.lu.ch/oereb/extract/url/?EGRID=CH468850358944' };
let treffer: unknown[] = [];
beforeEach(() => {
  treffer = [];
  vi.stubGlobal('fetch', vi.fn(async (u: string) => ({ ok: true, json: async () => (u.includes('SearchServer') ? { results: treffer.map(attrs => ({ attrs })) }
    : u.includes('stand-oerebkataster') ? { results: [{ attributes: STAND }] } : { results: [] }) })));
});
afterEach(() => vi.unstubAllGlobals());

function Rahmen({ lead = LEAD }: { lead?: Lead }) {
  const [l, setL] = useState<Lead>(lead);
  return (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <LeadDetail lead={l} onClose={() => {}} onErledigt={x => setL({ ...x, bearbeitet: !x.bearbeitet })} onNotiz={async () => {}} onNachfass={async () => {}} />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

const zaehle = (text: string) => (document.body.textContent ?? '').split(text).length - 1;

describe('Lead-Ansicht', () => {
  it('zeigt die Kurzfassung oben, vor den Knöpfen und der Notiz', () => {
    render(<Rahmen />);
    const kurz = document.querySelector('[data-pruefung="lead-kurzfassung"]')!;
    expect(kurz).toBeTruthy();
    expect(kurz.textContent).toContain('Fragen fürs Gespräch');
    const anrufen = screen.getByText('Anrufen');
    const notiz = screen.getByLabelText('Notiz');
    const herkunft = screen.getByText('Herkunft');
    const vor = (x: Node, y: Node) => !!(x.compareDocumentPosition(y) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(vor(kurz, anrufen)).toBe(true);
    expect(vor(anrufen, notiz)).toBe(true);
    expect(vor(notiz, herkunft)).toBe(true);
    expect(vor(herkunft, screen.getByText('Lead löschen'))).toBe(true);
  });

  it('Name, Telefon, E-Mail und Adresse stehen je genau einmal', () => {
    render(<Rahmen />);
    expect(zaehle('TEST Muster')).toBe(1);
    expect(zaehle('079 000 00 00')).toBe(1);
    expect(zaehle('test@example.org')).toBe(1);
    expect(zaehle('Teststrasse 1')).toBe(1);
  });

  it('Anruf bis erledigt in höchstens drei Klicks, mit Rückgängig', () => {
    render(<Rahmen />);
    // Klick 1 öffnet den Lead aus der Liste, Klick 2 ist «Anrufen», Klick 3 «Erledigt».
    expect(screen.getByText('Anrufen').closest('a')?.getAttribute('href')).toBe('tel:0790000000');
    fireEvent.click(screen.getByText('Erledigt'));
    expect(screen.getByText('Als erledigt markiert.')).toBeTruthy();
    fireEvent.click(screen.getByText('Rückgängig'));
    expect(screen.getByText('Erledigt')).toBeTruthy();
  });

  it('kein Knopf «Notiz speichern» mehr: die Notiz speichert von selbst', () => {
    render(<Rahmen />);
    expect(screen.queryByText('Notiz speichern')).toBeNull();
    expect(screen.getByText('Speichert von selbst')).toBeTruthy();
  });

  it('Nachweise sind eingeklappt', () => {
    const q = readFileSync('src/components/LeadDetail.tsx', 'utf8');
    for (const t of ['Liegenschaft im Detail', 'Baugesuche', 'Herkunft']) expect(q).toContain(`<Klappe titel="${t}"`);
  });
});

// 26. Dezember, Julian: «da muss alles zusammengefasst sein, was er da gemacht hat und geschrieben hat, und dann auch den
// ÖREB Link zu seiner Adresse ... pro Kanton den richtigen».
describe('Zusammenfassung und ÖREB', () => {
  const FACEBOOK: Lead = { id: 'f1', name: 'TEST Formular', email: null, telefon: '+41790000000', adresse: 'Hirschengraben 17, Luzern', egrid: null, bearbeitet: false, bemerkung: null,
    erstellt_am: '2026-12-26T09:00:00Z', nachricht: 'TEST Nachricht im Wortlaut',
    angaben: { domain: 'Facebook-Formular', utm_source: 'facebook', meta_formular: 'TEST v3', herkunft: { anzeige: 'TEST Anzeige', kampagne: 'TEST Kampagne' }, neues_feld: 'TEST neu',
      formular: { full_name: 'TEST Formular', 'welche_liegenschaft?': 'mehrfamilienhaus', kanton: 'luzern', adresse_der_liegenschaft: 'Hirschengraben 17, Luzern', 'wann?': 'in_12_monaten', liegenschaft: 'TEST Antwort Liegenschaft', nachricht: 'TEST bitte abends' } } };

  it('ein Lead aus Facebook: was er tat, jede Antwort, und das GIS seines Kantons', async () => {
    treffer = [TREFFER];
    render(<Rahmen lead={FACEBOOK} />);
    const gis = await screen.findByText('GIS Luzern');
    expect(gis.closest('a')?.getAttribute('href')).toBe('https://svc.geo.lu.ch/oereb/extract/url/?EGRID=CH468850358944');
    expect(screen.getByText('Auszug (PDF)').closest('a')?.getAttribute('href')).toContain('/extract/pdf/?EGRID=CH468850358944');
    const kurz = document.querySelector('[data-pruefung="lead-kurzfassung"]')!.textContent!;
    for (const t of ['das Formular «TEST v3» auf Facebook ausgefüllt', 'TEST Anzeige', 'TEST Nachricht im Wortlaut', 'TEST Antwort Liegenschaft', 'TEST bitte abends', 'Mehrfamilienhaus', 'In 12 Monaten', 'Parzelle 7, Luzern']) expect(kurz).toContain(t);
    expect(document.body.textContent).toContain('TEST neu');
    expect(document.body.innerHTML).not.toContain('maps.zh.ch');
    // Die gefundene Parzelle macht aus einem Formular keinen Bericht: der nächste Schritt bleibt der Anruf.
    expect(document.body.textContent).not.toContain('www.Facebook-Formular');
    expect(document.body.innerHTML).not.toContain('Facebook-Formular/?');
  });

  it('ist die Adresse nicht eindeutig, steht das da und kein Link', async () => {
    treffer = [];
    render(<Rahmen lead={FACEBOOK} />);
    expect(await screen.findByText(/Zu dieser Schreibweise fand sich keine Adresse im Kanton Luzern/)).toBeTruthy();
    expect(screen.queryByText('Auszug (PDF)')).toBeNull();
    // Ohne Parzelle weiss niemand, ob das Grundstück bebaut ist.
    expect(document.body.textContent).not.toContain('Unbebautes');
  });
});

describe('Lead-Liste', () => {
  it('Filter Offen | Erledigt | Alle, ohne Angabe offen', () => {
    expect(filterAus(null)).toBe('offen');
    expect(filterAus('offen')).toBe('offen');
    expect(filterAus('erledigt')).toBe('erledigt');
    expect(filterAus('alle')).toBe('alle');
  });

  it('höchstens ein Zustand je Zeile', () => {
    expect(leadZustand({ bearbeitet: true, angaben: { prioritaet: 'heiss' } })?.text).toBe('erledigt');
    expect(leadZustand({ bearbeitet: false, angaben: { prioritaet: 'heiss', kaufangebot: true } })?.text).toBe('heiss');
    expect(leadZustand({ bearbeitet: false, angaben: {} })).toBeNull();
  });

  it('Zeile ohne Abzeichen für Webseite und Quelle, auf dem Handy nur «Anrufen»', () => {
    const q = readFileSync('src/components/Leads.tsx', 'utf8');
    const zeile = q.slice(q.indexOf('data-pruefung="lead-liste"'), q.indexOf('</ul>', q.indexOf('data-pruefung="lead-liste"')));
    expect((zeile.match(/<Marke/g) ?? []).length).toBe(1);
    expect(zeile).not.toContain('a.domain');
    expect((zeile.match(/max-sm:hidden/g) ?? []).length).toBe(2);
    expect(zeile).not.toMatch(/<table/);
  });
});
