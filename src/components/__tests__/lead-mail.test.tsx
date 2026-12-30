import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Lead } from '@/components/LeadDetail';

vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: () => ({ select: () => ({ order: () => ({ order: () => ({ limit: async () => ({ data: [{ id: 'p', name: 'Anna Muster', email: 'anna@example.com', rollen: [] }], error: null }) }) }) }) }) } }));
vi.mock('@/lib/lead-ort', async o => ({ ...(await o<object>()), leadOrtHolen: async () => { throw new Error('aus'); } }));
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
import { LeadMail } from '@/components/LeadMail';

const tag = (n: number) => new Date(Date.now() - n * 864e5).toISOString();
const lead = (id: string, n: number): Lead => ({ id, name: `Muster ${id}`, email: null, telefon: '079 000 00 00', adresse: 'Musterweg 1, 6417 Sattel', egrid: null, angaben: {}, erstellt_am: tag(n), bearbeitet: false, bemerkung: null });
afterEach(() => { cleanup(); localStorage.clear(); });

describe('Mail für den Anruf, bedient', () => {
  it('neue Leads sind angekreuzt; nach dem Erstellen lädt ein Entwurf mit allen PDFs', async () => {
    const blobs: Blob[] = []; const namen: string[] = [];
    URL.createObjectURL = (b: Blob) => { blobs.push(b); return 'blob:x'; }; URL.revokeObjectURL = () => {};
    const klick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { namen.push(this.download); });
    render(<QueryClientProvider client={new QueryClient()}><LeadMail leads={[lead('A', 1), lead('B', 2), lead('C', 20)]} /></QueryClientProvider>);
    fireEvent.click(screen.getByText('Mail für den Anruf'));
    fireEvent.click(await screen.findByText('Anna Muster'));
    expect(screen.getAllByRole('checkbox').map(x => (x as HTMLInputElement).checked)).toEqual([true, true, false]);
    fireEvent.click(screen.getByText('Mail und 2 PDFs erstellen'));
    await waitFor(() => expect(screen.getByText('Mail als Entwurf öffnen')).toBeTruthy(), { timeout: 15_000 });
    expect(document.querySelector('[data-pruefung="lead-mail-fertig"]')!.textContent).toMatch(/Hallo Anna[\s\S]*1\. Muster A[\s\S]*2\. Muster B/);
    // Antwortet der Bund nicht, entsteht das Mail trotzdem und sagt, was fehlt.
    expect(screen.getByText(/antwortete nicht für Muster A, Muster B/)).toBeTruthy();
    fireEvent.click(screen.getByText('Mail als Entwurf öffnen'));
    expect(namen).toEqual(['2 neue Leads zum Anrufen.eml']);
    expect(blobs[0].size).toBeGreaterThan(5000);
    klick.mockRestore();
  }, 30_000);

  it('ohne offenen Lead steht kein Knopf da', () => {
    const { container } = render(<QueryClientProvider client={new QueryClient()}><LeadMail leads={[{ ...lead('A', 1), bearbeitet: true }]} /></QueryClientProvider>);
    expect(container.textContent).toBe('');
  });
});
