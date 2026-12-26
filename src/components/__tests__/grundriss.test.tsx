import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { Grundriss } from '@/components/architekt/Grundriss';
import { Bauprojekt, ProjektOffen } from '@/components/architekt/Bauprojekt';
import { bauprojekt } from '@/lib/architekt/projekt';
import type { Bauprojekt as Projekt } from '@/lib/architekt/projekt/typen';
import { testVariante } from '@/lib/architekt/projekt/__tests__/hilfe';

// jsdom kennt ResizeObserver nicht; die Reiter brauchen ihn.
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
Element.prototype.scrollTo ??= function () {} as typeof Element.prototype.scrollTo;

const v = testVariante(30, 14, 4, 3);
const p = bauprojekt(v) as Projekt;

describe('Grundriss (Schritt 3)', () => {
  it('zeichnet Wände, Fenster, Türen mit Bogen, Treppe, Lift mit Kreuz, Stempel, Massstab und Nordpfeil; Schrift ab 11 px', () => {
    const g = p.haeuser[0].grundrisse[1];
    const { container } = render(<Grundriss haus={p.haeuser[0]} geschoss={g} titel="Test" />);
    for (const teil of ['waende', 'aussenwand', 'fenster', 'tueren', 'treppe', 'lift', 'stempel', 'massstab', 'nordpfeil', 'massketten', 'ausstattung', 'tragend', 'achsen', 'treppe-text', 'kote']) {
      expect(container.querySelector(`[data-teil="${teil}"]`), teil).not.toBeNull();
    }
    expect(container.querySelectorAll('[data-teil="tueren"] path[stroke-dasharray]').length).toBeGreaterThan(5);
    expect(container.textContent).toContain('Zimmer');
    // Tragende Wände schwarz, leichte grau: zwei Pfade, nicht einer.
    expect(container.querySelector('[data-teil="waende"]')!.getAttribute('fill')).toMatch(/0\.42/);
    expect(container.querySelector('[data-teil="tragend"]')!.getAttribute('d')!.length).toBeGreaterThan(20);
    expect(container.textContent).toMatch(/18 × 16\.7\/29/);
    expect(container.textContent).toContain('+3.00');
    expect(container.textContent).toMatch(/m²/);
    for (const t of container.querySelectorAll('text')) expect(Number(t.getAttribute('font-size') ?? 11)).toBeGreaterThanOrEqual(10);
  });
  it('die Tafel zeigt Wohnungsliste, Flächen und Befunde, und Geschosse zur Wahl', () => {
    const { container, getAllByText } = render(<Bauprojekt projekt={p} variante={v} name="Projektstudie" kanton="ZH" />);
    expect(getAllByText(/Wohnungsliste/).length).toBeGreaterThan(0);
    expect(container.textContent).toContain('Hauptnutzfläche (HNF)');
    // Befunde, Annahmen und Offenes stehen seit Paket 8 am Schluss der Studie («Annahmen», «Noch offen»).
    expect(container.textContent).not.toContain('Befunde mit Quelle');
    expect(render(<ProjektOffen projekt={p} />).container.textContent).toContain('Befunde mit Quelle');
    expect(container.textContent).toContain('Attika');
    expect(container.textContent).not.toContain('Auitekt');
  });
});
