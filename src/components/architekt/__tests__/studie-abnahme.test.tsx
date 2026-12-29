/** Was gross über der Studie steht (Abnahme Stadt Zürich, 25. Dezember 2026): ein Hofgebäude ohne Strasse und ein Dienst, der ausfällt. */
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: async () => ({ data: [], error: null }) } }));
vi.mock('@/lib/architekt/huelle-weiche', () => ({ HUELLE_GEPRUEFT: true, STADT_GEPRUEFT: true }));
vi.mock('@/lib/architekt/studie-daten', async echt => ({ ...(await echt<typeof import('@/lib/architekt/studie-daten')>()), grundlageLaden: vi.fn() }));
import { Studie } from '@/components/architekt/Studie';
import { grundlageLaden } from '@/lib/architekt/studie-daten';
import type { Lage } from '@/lib/architekt/typen';
import { regelnAusZh } from '@/lib/machbarkeit-daten';

beforeAll(() => { globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver; Element.prototype.scrollTo ??= () => {}; });
async function titel(name: string, wert: string, aendern: (l: Lage) => Lage = l => l): Promise<string> {
  const f = JSON.parse(readFileSync(`src/lib/architekt/__tests__/faelle/${name}.json`, 'utf8')) as { zone: Record<string, unknown>; lage: Lage };
  vi.mocked(grundlageLaden).mockResolvedValue({ lage: aendern(f.lage), zone: regelnAusZh(f.zone), ohneZone: null });
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={[`/calc?studie=${wert}`]}><Studie wert={wert} onZurueck={() => {}} /></MemoryRouter></QueryClientProvider>);
  await screen.findByText(/Volumenstudie, ersetzt kein Baugesuch\. Grundlagen:/, {}, { timeout: 30_000 });
  await waitFor(() => expect(document.body.textContent).not.toMatch(/Rechnet …|rechnet noch/), { timeout: 40_000 });
  return screen.getByRole('heading', { level: 1 }).textContent!;
}

describe('Der Titel der Studie', () => {
  it('ein Hofgebäude ohne Strassenfront: die Erschliessung zuerst, nie «in 0 Häusern» (Q01)', async () => {
    const t = await titel('zuerich-q01', 'CH000000000001');
    expect(t).toMatch(/^Erschliessung nicht geklärt/);
    expect(t).toContain('in einem Hofgebäude');
    expect(document.body.textContent).not.toMatch(/0 Häusern|Ansicht Strasse|Axonometrie von der Strasse|an der Strassenseite \(Art\. 24cbis/);
  });
  it('antwortet die Vermessung nicht, steht das im Titel, nicht «kein Haus»', async () => {
    const t = await titel('zuerich-q19', 'CH000000000002', l => ({ ...l, boden: [], luecken: ['Die Bodenbedeckung des Kantons (Gebäude, Strassen, Gewässer, Wald) liess sich nicht laden: sie ist nicht eingerechnet.'] }));
    expect(t).toContain('Bodenbedeckung der Vermessung antwortet nicht');
    expect(document.body.textContent).not.toMatch(/Kein Haus lässt|unbebaut/);
  });
});
