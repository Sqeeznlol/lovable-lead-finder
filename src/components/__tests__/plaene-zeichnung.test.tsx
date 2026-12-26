/**
 * Die Zeichnungen zu den Lücken 1 bis 8 (docs/smart-architekt.md): was die Seite davon zeichnet, je Lücke geprüft.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { Grundriss } from '@/components/architekt/Grundriss';
import { SchnittTreppe } from '@/components/architekt/SchnittTreppe';
import { Fassadenschnitt } from '@/components/architekt/Fassadenschnitt';
import { bauprojekt } from '@/lib/architekt/projekt';
import { schnittB, schnittmarken } from '@/lib/architekt/projekt/schnitt-b';
import { WANDAUFBAUTEN } from '@/lib/architekt/projekt/wand';
import type { Bauprojekt as Projekt } from '@/lib/architekt/projekt/typen';
import { testVariante } from '@/lib/architekt/projekt/__tests__/hilfe';

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
const p = bauprojekt(testVariante(30, 14, 4, 3)) as Projekt;
const haus = p.haeuser[0];
afterEach(() => vi.restoreAllMocks());

const breit = () => vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ width: 1100, height: 600, x: 0, y: 0, top: 0, left: 0, right: 1100, bottom: 600, toJSON: () => ({}) } as DOMRect);

describe('Grundriss: Möbel, Stempel, Schnittmarken, Ketten, Kote', () => {
  it('auf dem breiten Schirm: Betten und Tische, Stempel mit Nummer, FF und RH, Marken A und B, Öffnungs- und Innenkette', () => {
    breit();
    const g = haus.grundrisse[1];
    const { container } = render(<Grundriss haus={haus} geschoss={g} marken={schnittmarken(haus, true)} titel="Test" />);
    expect(container.querySelectorAll('[data-moebel="bett"]').length).toBeGreaterThanOrEqual(g.wohnungen.length);
    expect(container.querySelectorAll('[data-moebel="tisch"]').length).toBeGreaterThan(0);
    expect(container.querySelector('[data-marke="A"]')).not.toBeNull();
    expect(container.querySelector('[data-marke="B"]')).not.toBeNull();
    expect(container.querySelector('[data-teil="kette-oeffnungen"]')).not.toBeNull();
    expect(container.querySelector('[data-teil="kette-innen"]')).not.toBeNull();
    const t = container.textContent!;
    expect(t).toMatch(/1\.OG-1\.\d\d/);
    expect(t).toMatch(/FF \d+\.\d\d · RH 2\.70/);
    expect(t).toMatch(/\d+ % ≥ 10 %/);
    expect(t).toMatch(/\d+\.\d\d m²/);
    expect(t).toContain('FB +3.00 = 453.00 m ü. M.');
    for (const x of container.querySelectorAll('text')) expect(Number(x.getAttribute('font-size') ?? 11)).toBeGreaterThanOrEqual(10);
  });
  it('die Marke B steht auf jedem Geschoss an derselben Stelle', () => {
    breit();
    const lage = haus.grundrisse.map(g => {
      const { container, unmount } = render(<Grundriss haus={haus} geschoss={g} marken={schnittmarken(haus, true)} titel="x" />);
      const d = container.querySelector('[data-marke="B"] line')!.getAttribute('x1');
      unmount();
      return d;
    });
    expect(new Set(lage).size).toBe(1);
  });
});

describe('Schnitt B–B und Fassadenschnitt', () => {
  it('Schnitt B–B: geschnittener Lauf je Treppe, Koten mit m ü. M., lichte Höhe', () => {
    const s = schnittB(haus)!;
    const { container } = render(<SchnittTreppe s={s} titel="Schnitt B–B" />);
    // Der geschnittene Lauf ist gefüllt, je Geschoss einer; der andere steht dahinter als Linie.
    expect(new Set([...container.querySelectorAll('[data-teil="treppe"]')].map(e => e.getAttribute('data-geschoss'))).size).toBe(s.laeufe.filter(l => l.geschnitten).length);
    expect(container.querySelectorAll('[data-lauf="ansicht"]').length).toBe(s.laeufe.filter(l => !l.geschnitten).length);
    expect(container.textContent).toContain('±0.00 = 450.00 m ü. M.');
    expect(container.textContent).toMatch(/RH 2\.70/);
  });
  it('Fassadenschnitt 1:20: alle vier Aufbauten, Legende mit Beton und Dämmung', () => {
    const { container } = render(<Fassadenschnitt w={WANDAUFBAUTEN.putz} geschosshoehe={3} geschosse={3} kote={450} />);
    for (const t of ['Fassadenschnitt 1:20', 'Geschossdecke', 'Flachdach', 'Boden über Terrain', 'Storenkasten', 'm ü. M.', 'Stahlbeton', 'Wärmedämmung', 'Erdreich']) expect(container.textContent, t).toContain(t);
    for (const teil of ['wand', 'decke', 'dach', 'erdreich', 'fenster', 'sockel', 'rand']) expect(container.querySelector(`[data-schicht="${teil}"]`), teil).not.toBeNull();
  });
});
