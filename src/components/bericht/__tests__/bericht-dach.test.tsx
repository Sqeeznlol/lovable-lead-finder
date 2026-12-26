/** Der Bericht holt dieselben gemessenen Nachbarn wie die Studie und zeigt dasselbe Dach (24. Dezember). */
import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: async () => ({ data: [], error: null }) } }));
vi.mock('@/lib/architekt/studie-daten', async echt => ({ ...(await echt<typeof import('@/lib/architekt/studie-daten')>()), grundlageLaden: vi.fn() }));
vi.mock('@/lib/architekt/umgebung-holen', () => ({ umgebungHolen: vi.fn() }));
vi.mock('@/lib/preis-herleitung', async echt => ({ ...(await echt<typeof import('@/lib/preis-herleitung')>()), reihenLaden: vi.fn(async () => null) }));
import { Bericht } from '@/components/bericht/Bericht';
import { grundlageLaden } from '@/lib/architekt/studie-daten';
import { umgebungHolen } from '@/lib/architekt/umgebung-holen';
import { fall } from '@/lib/architekt/__tests__/faelle';

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;

it('Lindengartenstrasse 6: Schnitt A–A mit Satteldach, Dachgeschoss statt Attika', async () => {
  const f = fall('lindengarten');
  vi.mocked(grundlageLaden).mockResolvedValue({ lage: f.lage, zone: f.zone, ohneZone: null });
  vi.mocked(umgebungHolen).mockResolvedValue({ gebaeude: JSON.parse(readFileSync('src/lib/architekt/__tests__/umgebung/kloten.json', 'utf8')).gebaeude, stand: 'Test', kacheln: 9 });
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><Bericht wert="CH510508087723" onZurueck={() => {}} /></MemoryRouter></QueryClientProvider>);
  await waitFor(() => expect(document.querySelector('[data-kapitel="Schnitt A–A"]')).toBeTruthy(), { timeout: 30000 });
  const blatt = document.querySelector('[data-kapitel="Schnitt A–A"]')!;
  expect(blatt.querySelector('[data-teil="dachflaeche"]')).toBeTruthy();
  expect(blatt.textContent).toMatch(/4 Vollgeschosse und Dachgeschoss/);
  expect(blatt.textContent).not.toMatch(/Attika/);
}, 60000);
