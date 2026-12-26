/**
 * Bergstrasse 12 in Stäfa (25. Dezember, Julian mit dem Schnitt aus dem Bericht): das Haus ist im Kernzonenplan
 * bezeichnet, zugelassen sind nur Umbau oder Ersatz im Profil. Der Bericht zeichnete trotzdem einen Neubau mit Attika.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { regelnAusZh } from '@/lib/machbarkeit-daten';
import { baurecht } from '@/lib/architekt/baurecht';
import type { Lage } from '@/lib/architekt/typen';

const f = JSON.parse(readFileSync(join(__dirname, '../../../lib/architekt/__tests__/faelle/staefa-bergstrasse-12.json'), 'utf8')) as { zone: Record<string, unknown>; lage: Lage };
const zone = regelnAusZh(f.zone);

vi.mock('@/lib/architekt/studie-daten', async o => ({ ...(await o<object>()), grundlageLaden: async () => ({ lage: f.lage, zone, zonen: [] }) }));
vi.mock('@/lib/preis-herleitung', async o => ({ ...(await o<object>()), reihenLaden: async () => new Promise(() => undefined) }));
// Die Messung der Nachbarn holt der Browser beim Bund; hier ist sie schon da.
vi.mock('@/components/architekt/umgebung-am-ort', async o => ({ ...(await o<object>()), useUmgebung: () => ({ umgebung: null, gebaeude: null, laedt: false, ausfall: null, stand: 'test', nochmals: () => undefined }) }));
vi.mock('@/components/architekt/rechnen', () => ({
  studieRechnen: (_: unknown, fertig: (e: unknown) => void) => { fertig({ studie: { recht: baurecht(zone, 'ZH'), varianten: [] }, projekte: {}, szenarien: {} }); return () => undefined; },
}));

it('für ein bezeichnetes Gebäude gibt es keinen Bericht mit Neubau', async () => {
  const { Bericht } = await import('@/components/bericht/Bericht');
  render(<MemoryRouter><QueryClientProvider client={new QueryClient()}><Bericht wert="CH123456789012" onZurueck={() => undefined} /></QueryClientProvider></MemoryRouter>);
  expect(await screen.findByText('Hier ist kein freier Neubau zugelassen')).toBeTruthy();
  expect(screen.getByText(/Für die bezeichneten Gebäude ist nur der Umbau oder Ersatzbau/)).toBeTruthy();
  expect(document.body.textContent).not.toMatch(/Attika|Entwurf drucken|unten gilt nur zum Vergleich/);
});
