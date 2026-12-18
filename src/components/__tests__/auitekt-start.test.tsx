import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';

vi.mock('@/lib/ortsabfrage', () => ({
  adressVorschlaege: vi.fn(async (text: string) => (/neubrunnen/i.test(text) ? [{ label: 'Neubrunnenstrasse 15, 8302 Kloten', e: 2685910.4, n: 1255480.6 }] : [])),
}));
import { AuitektStart } from '@/components/architekt/AuitektStart';

/**
 * Der Reiter «Auitekt» (18. Dezember, Julian: «wo finde ich auitekt»): eine Adresse oder eine EGRID genügt, und der
 * Auitekt öffnet sich wie aus CALC über `?studie=`.
 */
function Adresse() {
  const o = useLocation();
  return <output data-testid="adresse">{o.search}</output>;
}
const zeigen = () => render(<MemoryRouter initialEntries={['/auitekt']}><AuitektStart /><Adresse /></MemoryRouter>);
const suche = () => decodeURIComponent(screen.getByTestId('adresse').textContent ?? '');

describe('Reiter «Auitekt»', () => {
  it('eine Adresse: der Vorschlag öffnet den Auitekt am Punkt der Adresse', async () => {
    zeigen();
    const feld = screen.getByLabelText('Adresse oder EGRID');
    // Eingaben ab 16 px (iPhone vergrössert sonst die Seite).
    expect(feld.className).toContain('text-base');
    fireEvent.change(feld, { target: { value: 'Neubrunnenstrasse 15 Kloten' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Neubrunnenstrasse 15, 8302 Kloten' }, { timeout: 3000 }));
    expect(suche()).toBe('?studie=2685910,1255481');
  });

  it('eine EGRID öffnet die Parzelle direkt, ohne Adresssuche', () => {
    zeigen();
    fireEvent.change(screen.getByLabelText('Adresse oder EGRID'), { target: { value: 'ch707705790812' } });
    fireEvent.click(screen.getByRole('button', { name: 'Parzelle mit EGRID CH707705790812 öffnen' }));
    expect(suche()).toBe('?studie=CH707705790812');
  });

  it('findet der Bund nichts, sagt die Seite es', async () => {
    zeigen();
    fireEvent.change(screen.getByLabelText('Adresse oder EGRID'), { target: { value: 'Gibtesnichtweg 9' } });
    expect(await screen.findByText(/Keine Adresse gefunden/, {}, { timeout: 3000 })).toBeInTheDocument();
  });

  it('steht in der Navigation unter «Rechnen», nach CALC, und «Reiter prüfen» öffnet ihn', () => {
    const index = readFileSync('src/pages/Index.tsx', 'utf8');
    expect(readFileSync('src/lib/navigation.ts', 'utf8')).toMatch(/\{ id: 'rechnen', label: 'Rechnen'[^]*?\{ id: 'calc', label: 'Calc You Later'[^\n]*\n[^\n]*\n\s*\{ id: 'auitekt', label: 'Auitekt'/);
    expect(index).toContain("nachladen(() => import('@/components/architekt/AuitektStart'), 'AuitektStart')");
    expect(readFileSync('tools/reiter-pruefen.cjs', 'utf8')).toMatch(/const REITER = \[[^\]]*'auitekt'/);
  });
});
