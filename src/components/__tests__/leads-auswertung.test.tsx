import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';

// Roter Faden, Paket 4: Auswertung zusammengeführt und eingeklappt, Besucher steht einmal, keine Tafel läuft über.
const TRICHTER = [
  { marke: 'a', domain: 'hauschecker.ch', ereignis: 'aufruf', sitzungen: 4321, quelle: 'google' },
  { marke: 'a', domain: 'hauschecker.ch', ereignis: 'lead', sitzungen: 7, quelle: 'google' },
  { marke: 'b', domain: 'zonen-check.ch', ereignis: 'aufruf', sitzungen: 1000, quelle: 'direkt' },
];
const WERBUNG = [{ tag: '2026-12-17', kampagne: 'steuer', besuche: 98, ergebnisse: 5, kontakte: 3, leads: 2, schlechte: 1, kosten_chf: 120.6, klicks: 90 }];
const kette: Record<string, unknown> = {};
for (const f of ['select', 'gte', 'order', 'eq']) kette[f] = () => kette;
kette.limit = async () => ({ data: [], error: null });
kette.maybeSingle = async () => ({ data: null, error: null });
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: async (name: string) => ({ data: name === 'check_trichter' ? TRICHTER : name === 'werbung_tage' ? WERBUNG : [], error: null }),
    from: () => kette,
  },
}));

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
window.matchMedia ??= (() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;

Element.prototype.scrollTo ??= function () {};
import { Leads } from '@/components/Leads';


function zeigen() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter><Leads /></MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Leads-Auswertung', () => {
  it('Besucher stehen genau einmal, in der eingeklappten Auswertung, nicht als Kennzahl', async () => {
    zeigen();
    await waitFor(() => expect(document.querySelector('[data-pruefung="leads-besucher"]')).toBeTruthy());
    const auswertung = document.querySelector('[data-pruefung="leads-auswertung"]') as HTMLDetailsElement;
    expect(auswertung.tagName).toBe('DETAILS');
    expect(auswertung.open).toBe(false);
    expect(document.querySelector('[data-pruefung="leads-besucher"]')!.textContent).toMatch(/^5\D?321 Besucher/);
    // Die Gesamtzahl aller Webseiten steht genau einmal; als Kennzahl nicht mehr.
    expect((document.body.textContent ?? '').match(/5\D?321/g)?.length).toBe(1);
    expect(screen.queryByText('Besucher', { selector: 'span' })).toBeNull();
    expect(screen.queryByText('Abschluss', { selector: 'span.text-sm' })).toBeNull();
  });

  it('Google Ads, Webseiten und Quellen liegen in der Auswertung, nach der Liste der Leads', async () => {
    zeigen();
    await waitFor(() => expect(screen.getByText('Quellen')).toBeTruthy());
    const auswertung = document.querySelector('[data-pruefung="leads-auswertung"]')!;
    for (const t of ['Google Ads', 'Webseiten', 'Quellen']) expect(auswertung.contains(screen.getByText(t))).toBe(true);
    const leads = screen.getByRole('heading', { name: 'Leads' });
    expect(leads.compareDocumentPosition(auswertung) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('Ads-Tafel: gute Leads und Kosten in ganzen Franken, Besuche erst aufgeklappt, kein «Seiten öffnen»', async () => {
    zeigen();
    await waitFor(() => expect(document.body.textContent).toContain('CHF 121'));
    expect(document.body.textContent).toContain('CHF 121');
    expect(document.body.textContent).not.toContain('120.60');
    expect(screen.queryByText('Seiten öffnen')).toBeNull();
    expect(screen.getAllByText('Gute Leads').length).toBe(1);
    expect(screen.queryByText('Besuche')).toBeNull();
    screen.getAllByText('Steuer')[0].closest('button')!.click();
    await waitFor(() => expect(screen.getAllByText('Besuche').length).toBeGreaterThan(0));
  });

  it('Handy: Kosten stehen aufgeklappt, wenn die Zeile nur «je gutem Lead» nennt', async () => {
    zeigen();
    await waitFor(() => expect(document.querySelector('[data-pruefung="werbung-liste"]')).toBeTruthy());
    const liste = document.querySelector('[data-pruefung="werbung-liste"]')!;
    const knopf = liste.querySelector('button')!;
    knopf.click();
    await waitFor(() => expect(liste.textContent).toContain('Kosten'));
  });

  it('Facebook-Leads nachtragen steht unter «Mehr»', async () => {
    zeigen();
    const mehr = document.querySelector('[data-pruefung="leads-mehr"]')!;
    expect(mehr.tagName).toBe('DETAILS');
    expect(mehr.textContent).toContain('Facebook-Leads nachtragen');
  });

  it('kein Überlaufen: keine Mindestbreite in der Ads-Tafel, Tabellen mit Mindestbreite erst ab lg', () => {
    expect(readFileSync('src/components/WerbungTafel.tsx', 'utf8')).not.toMatch(/min-w-\[/);
    const q = readFileSync('src/components/Leads.tsx', 'utf8');
    for (const m of q.matchAll(/<div className="([^"]*)">\s*<table className="[^"]*min-w-\[/g)) expect(m[1]).toContain('lg:block');
  });
});
