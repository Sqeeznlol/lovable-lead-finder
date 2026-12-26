/**
 * Bergstrasse 12 in Stäfa (25. Dezember, Julian mit Schnitt A–A und B–B aus der Studie: «immer dasselbe Haus»): der
 * Neubau, den die Kernzone nicht zulässt, stand «zum Vergleich» noch gezeichnet da, nachdem der Bericht gesperrt war.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { regelnAusZh } from '@/lib/machbarkeit-daten';
import type { Lage } from '@/lib/architekt/typen';

const f = JSON.parse(readFileSync(join(__dirname, '../../../lib/architekt/__tests__/faelle/staefa-bergstrasse-12.json'), 'utf8')) as { zone: Record<string, unknown>; lage: Lage };
const zone = regelnAusZh(f.zone);
vi.mock('@/lib/architekt/studie-daten', async o => ({ ...(await o<object>()), grundlageLaden: async () => ({ lage: f.lage, zone, zonen: [] }) }));

it('die Studie zeichnet für ein bezeichnetes Gebäude keinen Neubau', async () => {
  const { Studie } = await import('@/components/architekt/Studie');
  render(<MemoryRouter><QueryClientProvider client={new QueryClient()}><Studie wert="CH123456789012" onZurueck={() => undefined} /></QueryClientProvider></MemoryRouter>);
  expect(await screen.findByText(/Bezeichnetes Gebäude: Umbau oder Ersatz im Profil/, undefined, { timeout: 50_000 })).toBeTruthy();
  expect(screen.getByText('Lageplan')).toBeTruthy();
  // Die Wege, die offenstehen, bleiben da.
  expect(document.querySelector('[data-teil="kernzone-warnung"]')?.textContent).toMatch(/freier Neubau ist nicht zugelassen/);
  // Der einzige Schnitt gehört dem Vorschlag, Bestand mit Anbau; das Haus des Neubaus steht in keinem Lageplan.
  expect(screen.getAllByText(/^Schnitt A–A$/, { selector: 'p' })).toHaveLength(1);
  expect(document.querySelector('[data-teil="anbau-satz"]')).toBeTruthy();
  expect(document.querySelector('[data-teil="haus"]')).toBeNull();
  expect(document.body.textContent).not.toMatch(/Schnitt B–B|und Attika|Neubau nach Baumassenziffer|zum Vergleich|Grobkosten|Nicht rechenbar/);
}, 60_000);
