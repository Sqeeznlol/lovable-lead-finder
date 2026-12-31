import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Lead } from '@/components/LeadDetail';

vi.mock('@/integrations/supabase/client', () => ({ supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'TEST' } } }) }, from: () => ({ select: () => ({ order: () => ({ order: () => ({ limit: async () => ({ data: [{ id: 'p', name: 'Anna Muster', email: 'anna@example.com', rollen: [] }], error: null }) }) }) }) }) } }));
vi.mock('@/lib/lead-ort', async o => ({ ...(await o<object>()), leadOrtHolen: async () => { throw new Error('aus'); } }));
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
import { LeadMail } from '@/components/LeadMail';

const tag = (n: number) => new Date(Date.now() - n * 864e5).toISOString();
const lead = (id: string, n: number): Lead => ({ id, name: `Muster ${id}`, email: null, telefon: '079 000 00 00', adresse: 'Musterweg 1, 6417 Sattel', egrid: null, angaben: {}, erstellt_am: tag(n), bearbeitet: false, bemerkung: null });
afterEach(() => { cleanup(); localStorage.clear(); });

describe('PDF für den Anruf, bedient', () => {
  it('neue Leads sind angekreuzt; ein Tipp erstellt ein PDF für alle, dazu der Entwurf fürs Mail', async () => {
    const blobs: Blob[] = []; const namen: string[] = [];
    URL.createObjectURL = (b: Blob) => { blobs.push(b); return 'blob:x'; }; URL.revokeObjectURL = () => {};
    const klick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { namen.push(this.download); });
    render(<QueryClientProvider client={new QueryClient()}><LeadMail leads={[lead('A', 1), lead('B', 2), lead('C', 20)]} /></QueryClientProvider>);
    fireEvent.click(screen.getByText('PDF für den Anruf'));
    fireEvent.click(await screen.findByText('Anna Muster'));
    expect(screen.getAllByRole('checkbox').map(x => (x as HTMLInputElement).checked)).toEqual([true, true, false]);
    fireEvent.click(screen.getByText('Nur PDF erstellen'));
    await waitFor(() => expect(screen.getByText('Mail als Entwurf öffnen')).toBeTruthy(), { timeout: 15_000 });
    expect(document.querySelector('[data-pruefung="lead-mail-fertig"]')!.textContent).toMatch(/Hallo Anna[\s\S]*1\. Muster A[\s\S]*2\. Muster B/);
    // Antwortet der Bund nicht, entsteht das Mail trotzdem und sagt, was fehlt.
    expect(screen.getByText(/Muster A \(Parzelle und ÖREB-Kataster\); Muster B/)).toBeTruthy();
    fireEvent.click(screen.getByText('PDF laden'));
    fireEvent.click(screen.getByText('Mail als Entwurf öffnen'));
    expect(namen[0]).toMatch(/^2 Leads zum Anrufen \d{4}-\d\d-\d\d\.pdf$/);
    expect(namen[1]).toBe('2 neue Leads zum Anrufen.eml');
    expect(blobs[0].size).toBeGreaterThan(5000);
    expect(blobs[1].size).toBeGreaterThan(blobs[0].size);
    klick.mockRestore();
  }, 30_000);

  it('«PDF an mich mailen» erstellt und sendet in einem Tipp; scheitert der Versand, bleibt das PDF da', async () => {
    const posts: { url: string; body: Record<string, string>; schluessel: string }[] = []; let gut = false;
    vi.stubGlobal('fetch', vi.fn(async (url: string, o?: { body: string; headers: Record<string, string> }) => {
      if (url !== '/api/anruf-mail') throw new Error('aus');
      posts.push({ url, body: JSON.parse(o!.body), schluessel: o!.headers.Authorization });
      return gut ? { ok: true } : { ok: false, status: 503, json: async () => ({ fehler: 'Fehlt bei Vercel: MELDUNG_AN' }) };
    }));
    render(<QueryClientProvider client={new QueryClient()}><LeadMail leads={[lead('A', 1)]} /></QueryClientProvider>);
    fireEvent.click(screen.getByText('PDF für den Anruf'));
    fireEvent.click(await screen.findByText('PDF an mich mailen'));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Fehlt bei Vercel: MELDUNG_AN'), { timeout: 15_000 });
    expect(screen.getByText('PDF laden')).toBeTruthy();
    gut = true;
    fireEvent.click(screen.getByText('An mich mailen'));
    await waitFor(() => expect(screen.getByText(/Gesendet an dein Postfach/)).toBeTruthy());
    expect(posts[1]).toMatchObject({ schluessel: 'Bearer TEST', body: { id: 'A', betreff: 'Ein neuer Lead zum Anrufen' } });
    expect(posts[1].body.pdf.startsWith('JVBERi')).toBe(true);
    expect(posts[1].body.text).toMatch(/Kampagne: nicht mitgegeben/);
    vi.unstubAllGlobals();
  }, 30_000);

  it('ohne offenen Lead steht kein Knopf da', () => {
    const { container } = render(<QueryClientProvider client={new QueryClient()}><LeadMail leads={[{ ...lead('A', 1), bearbeitet: true }]} /></QueryClientProvider>);
    expect(container.textContent).toBe('');
  });
});
