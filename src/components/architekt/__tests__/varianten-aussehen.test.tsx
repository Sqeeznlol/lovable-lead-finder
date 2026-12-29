/**
 * Die Tafel «Aussehen» der Varianten (24. Dezember): Ansichten und Axonometrie stehen wieder da, seit sie aus dem
 * Dachmodell gezeichnet werden (Traufe und Walm oder Giebel, Lukarnen, Kamin, Vordach, Gesimse). Jede Variante nennt
 * ihre Figur; zusammengebaute Häuser haben eine Wahl je Gebäude, nicht je Haus.
 */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
// Hier die Zeichnung selbst; dass die Seite sie bis zur Prüfung nicht zeigt: huelle-weiche.test.tsx.
vi.mock('@/lib/architekt/huelle-weiche', () => ({ HUELLE_GEPRUEFT: true, STADT_GEPRUEFT: true }));
import { variante } from '@/lib/architekt/volumen';
import { szenarien } from '@/lib/architekt/projekt/szenarien';
import { hausformAusUmgebung } from '@/lib/architekt/projekt/hausform';
import { VariantenMitWahl } from './varianten-hilfe';
import { fall } from '@/lib/architekt/__tests__/faelle';

// jsdom kennt weder ResizeObserver noch Rollen; die Pläne des Bauprojekts darunter brauchen beides.
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
Element.prototype.scrollTo ??= () => {};

const rechnen = (name: Parameters<typeof fall>[0]) => {
  const f = fall(name);
  const v = variante(f.lage, f.recht, 'realistisch', { figuren: true });
  if ('grund' in v) throw new Error(v.grund);
  return { v, e: szenarien(v, { ...f.recht, hausform: { ...hausformAusUmgebung(null, true), neigung: 30 } })! };
};

describe('Varianten: Aussehen', () => {
  it('Lindengarten: Axonometrie und vier Ansichten mit Dach, kein Hinweis «in Überarbeitung»', () => {
    const { e } = rechnen('lindengarten');
    const { container } = render(<MemoryRouter><VariantenMitWahl ergebnis={e} /></MemoryRouter>);
    expect(container.querySelector('[data-teil="ansichten-in-arbeit"]')).toBeNull();
    expect(container.querySelectorAll('[data-teil="ansichten"] figure')).toHaveLength(4);
    expect(container.querySelectorAll('[data-art="ziegel"], [data-art="ziegelSchatten"]').length).toBeGreaterThan(0);
    // Satteldach: Traufe an den zwei Längsseiten, Giebel aus Mauerwerk mit Ortgang an den zwei Stirnseiten.
    expect(container.querySelectorAll('[data-teil="ansichten"] [data-teil="traufe"]').length).toBeGreaterThanOrEqual(2);
    expect(container.querySelectorAll('[data-teil="ansichten"] [data-teil="giebelwand"]').length).toBe(2);
    expect(container.querySelector('[data-teil="figur"]')!.textContent).toMatch(/Einzelhaus/);
    // Die anderen Figuren stehen mit Grund unter «Hier nicht erreichbar».
    expect(screen.getByText(/Hier nicht erreichbar/).textContent).toMatch(/«Winkel»/);
  });
  // Bis zur fünften Abnahme der Winkel am Tägernhügel 7: dort wären vor dem Flügel 1.9 m aufzuschütten, und er steht nur noch als Satz da.
  it('Maur, Kehlhofstrasse 22: das Doppelhaus ist eine Variante; seine Ansichten zeigen beide Häuser, eine Wahl für das Gebäude', () => {
    const { e } = rechnen('maur');
    const { container } = render(<MemoryRouter><VariantenMitWahl ergebnis={e} /></MemoryRouter>);
    const knopf = container.querySelector('[data-szenario="doppel"]') as HTMLButtonElement;
    expect(knopf).toBeTruthy();
    fireEvent.click(knopf);
    expect(container.querySelector('[data-teil="figur"]')!.textContent).toMatch(/Doppelhaus/);
    expect(container.querySelectorAll('[data-teil="ansichten"] figure')).toHaveLength(4);
    // Zwei Fassaden in mindestens einer Ansicht (die Figur), und keine Wahl «Haus A» / «Haus B» einzeln.
    expect([...container.querySelectorAll('[data-teil="ansichten"] figure')].some(f => f.querySelectorAll('[data-teil="fassade"]').length >= 2)).toBe(true);
    expect(screen.queryByRole('button', { name: 'Haus A' })).toBeNull();
  });
});
