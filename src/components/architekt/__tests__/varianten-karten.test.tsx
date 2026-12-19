/**
 * Variantenkarten (19. Dezember, nach cubarc.at): Marge und Landpreis nur aus CALC übernommen; ohne Kalkulation
 * keine Zahl, sondern «aus CALC laden». Ein Tipp wählt die Variante.
 */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { volumenstudie } from '@/lib/architekt/studie';
import { szenarien } from '@/lib/architekt/projekt/szenarien';
import { VariantenKarten } from '@/components/architekt/Varianten';
import { calcWerte } from '@/lib/architekt/calc-werte';
import type { Variante } from '@/lib/architekt/typen';
import type { Bewertung } from '@/lib/calc';
import { fall } from '@/lib/architekt/__tests__/faelle';

const f = fall('lindengarten');
const s = volumenstudie(f.lage, f.zone, 'ZH', f.zone.gemeinde);
const v = s.varianten.find((x): x is Variante => !('grund' in x))!;
const e = szenarien(v, s.recht)!;

describe('Variantenkarten', () => {
  it('ohne CALC: keine Zahl für Marge und Land, sondern «aus CALC laden»', () => {
    render(<VariantenKarten e={e} wahl={e.empfohlen} setWahl={() => {}} geschosse="3" calc={null} />);
    for (const k of screen.getAllByRole('button')) {
      expect(within(k).getAllByText('aus CALC laden')).toHaveLength(2);
      expect(k.querySelector('[data-teil="marge"]')!.textContent).not.toMatch(/CHF/);
    }
  });
  it('mit CALC: die Zahlen der Kalkulation, unverändert', () => {
    const ergebnis = { massgebend: 'neubau', wert: 4_240_000, neubau: { gewinn: 1_230_000 }, neubauMiete: null } as unknown as Bewertung;
    const calc = calcWerte({ ergebnis, geaendert_am: '2026-12-19T10:00:00Z' });
    expect(calc).toMatchObject({ marge: 1_230_000, landHoechst: 4_240_000 });
    render(<VariantenKarten e={e} wahl={e.empfohlen} setWahl={() => {}} geschosse="3" calc={calc} />);
    expect(screen.getAllByText('CHF 1.23 Mio.').length).toBe(e.szenarien.length);
    expect(screen.getAllByText('CHF 4.24 Mio.').length).toBe(e.szenarien.length);
    expect(screen.getByText(/nicht je Variante/)).toBeTruthy();
  });
  it('Empfehlung markiert, Tipp wählt', () => {
    const setWahl = vi.fn();
    render(<VariantenKarten e={e} wahl={e.empfohlen} setWahl={setWahl} geschosse="3" calc={null} />);
    const knoepfe = screen.getAllByRole('button');
    expect(knoepfe).toHaveLength(e.szenarien.length);
    expect(screen.getAllByText(/empfohlen/)).toHaveLength(1);
    const andere = e.szenarien.find(x => x.id !== e.empfohlen);
    if (andere) { fireEvent.click(knoepfe[e.szenarien.indexOf(andere)]); expect(setWahl).toHaveBeenCalledWith(andere.id); }
  });
  it('ohne gespeicherte Kalkulation: null', () => {
    expect(calcWerte(null)).toBeNull();
  });
});
