/** Julians PDF von Lachen (19. Dezember): was in Zeichnung und Leiste falsch war, je Fehler ein Test. */
import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { Grundriss, seitenText } from '@/components/architekt/Grundriss';
import { Kennzahlen } from '@/components/rahmen';
import { bauprojekt } from '@/lib/architekt/projekt';
import { schnittmarken } from '@/lib/architekt/projekt/schnitt-b';
import type { Bauprojekt as Projekt } from '@/lib/architekt/projekt/typen';
import { testVariante } from '@/lib/architekt/projekt/__tests__/hilfe';

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;

describe('Lachen: Zeichnung und Kennzahlen', () => {
  it('Kennzahlen als eine Leiste: drei Zahlen in einer Reihe im Druck, kein leeres Feld', () => {
    const { container } = render(<Kennzahlen werte={[{ titel: 'Grundstück', wert: "6'820 m²" }, { titel: 'Baufeld', wert: "4'551 m²" }, { titel: 'Flächennutzungsziffer', wert: '0.30' }]} />);
    const leiste = container.firstElementChild as HTMLElement;
    expect(leiste.className).toMatch(/print:grid-cols-3/);
    expect(leiste.className).toMatch(/lg:grid-cols-3/);
    const zellen = [...leiste.children] as HTMLElement[];
    expect(zellen[2].className).toMatch(/col-span-2/);
    expect(zellen[2].className).toMatch(/print:col-span-1/);
    expect(zellen[2].className).toMatch(/print:border-t-0/);
  });

  it('jeder Lift steht einmal im Plan («Lift Lift» war die Textausgabe zweier Lifte)', () => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ width: 1100, height: 600, x: 0, y: 0, top: 0, left: 0, right: 1100, bottom: 600, toJSON: () => ({}) } as DOMRect);
    const p = bauprojekt(testVariante(36.9, 13.3, 3, 3)) as Projekt;
    const haus = p.haeuser[0], g = haus.grundrisse[0];
    const { container } = render(<Grundriss haus={haus} geschoss={g} marken={schnittmarken(haus, true)} titel="Test" />);
    const lifte = g.kerne.filter(c => c.lift).length;
    expect(lifte).toBeGreaterThan(0);
    expect([...container.querySelectorAll('text')].filter(t => t.textContent === 'Lift')).toHaveLength(lifte);
    vi.restoreAllMocks();
  });

  it('über Eck heisst die untere Planseite Zimmerseite, nicht Wohnseite', () => {
    expect(seitenText('ueberEck', 'N')).toBe('Zimmerseite N, Wohnen über Eck zur Sonne');
    expect(seitenText('durchgesteckt', 'S')).toBe('Wohnseite S');
    expect(seitenText(undefined, 'S')).toBe('Wohnseite S');
  });
});
