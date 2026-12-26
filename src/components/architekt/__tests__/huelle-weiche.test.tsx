/**
 * Solange die Hülle nicht geprüft ist (huelle-weiche.ts), stehen Ansichten und Axonometrie auch in der Tafel
 * «Projektvarianten» nicht da, nur ein Satz (24. Dezember: im Planset und im Bericht waren sie weg, hier nicht).
 */
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { HUELLE_GEPRUEFT } from '@/lib/architekt/huelle-weiche';
import { variante } from '@/lib/architekt/volumen';
import { szenarien } from '@/lib/architekt/projekt/szenarien';
import { hausformAusUmgebung } from '@/lib/architekt/projekt/hausform';
import { VariantenMitWahl } from './varianten-hilfe';
import { fall, FAELLE_OHNE_ZIFFER } from '@/lib/architekt/__tests__/faelle';
import { readFileSync } from 'node:fs';
import { auftragRechnen } from '@/components/architekt/plan';
import { ZeilenHaus } from '@/components/architekt/ZeilenHaus';
import { regelnAusZh } from '@/lib/machbarkeit-daten';

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
Element.prototype.scrollTo ??= () => {};

describe('Varianten: Weiche der Hülle', () => {
  it('steht auf aus: kein Bild, der Satz; der Fassadenschnitt trägt das Schrägdach, nicht das Flachdach', () => {
    expect(HUELLE_GEPRUEFT).toBe(false);
    const f = fall('lindengarten'), v = variante(f.lage, f.recht, 'realistisch', {});
    if ('grund' in v) throw new Error(v.grund);
    const e = szenarien(v, { ...f.recht, hausform: { ...hausformAusUmgebung(null, true), neigung: 30 } })!;
    const { container } = render(<MemoryRouter><VariantenMitWahl ergebnis={e} /></MemoryRouter>);
    expect(container.querySelector('[data-teil="ansichten-in-arbeit"]')!.textContent).toBe('Ansichten und Axonometrie sind in Überarbeitung.');
    expect(container.querySelector('[data-teil="ansichten"]')).toBeNull();
    expect(container.querySelector('[data-art]')).toBeNull();
    expect(container.textContent).toContain('Schrägdach, hinterlüftet');
    expect(container.textContent).not.toMatch(/Flachdach|OK Dachrand/);
  });
  it('gilt auch für das Haus der Stadt Zürich: Grundriss und Schnitt B–B, keine Ansicht (Q04)', () => {
    const f = JSON.parse(readFileSync(`src/lib/architekt/__tests__/faelle/${FAELLE_OHNE_ZIFFER.q04}.json`, 'utf8'));
    const z = auftragRechnen({ lage: f.lage, zone: regelnAusZh(f.zone), dazu: [], nur: 'realistisch' }).zeilen[0];
    if (!z || 'grund' in z) throw new Error('keine Zeichnung');
    const { container } = render(<MemoryRouter><ZeilenHaus projekt={z} titel="Realistisch" /></MemoryRouter>);
    expect(container.querySelector('[data-bild="zeilengrundriss"]')).toBeTruthy();
    expect(container.querySelector('[data-bild="zeilenschnitt"]')).toBeTruthy();
    expect(container.querySelector('[data-bild="zeile"]')).toBeNull();
    expect(container.querySelector('[data-teil="ansichten-in-arbeit"]')).toBeTruthy();
  }, 180_000);
});
