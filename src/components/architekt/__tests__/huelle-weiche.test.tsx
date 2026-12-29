/**
 * Seit dem 29. Dezember ist die Weiche offen (zwölfte Abnahme); hier steht sie auf aus und zeigt, dass sie noch alles zurückhält.
 * Ist die Hülle nicht geprüft (huelle-weiche.ts), stehen Ansichten und Axonometrie auch in der Tafel
 * «Projektvarianten» nicht da, nur ein Satz (24. Dezember: im Planset und im Bericht waren sie weg, hier nicht).
 */
import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { variante } from '@/lib/architekt/volumen';
import { szenarien } from '@/lib/architekt/projekt/szenarien';
import { hausformAusUmgebung } from '@/lib/architekt/projekt/hausform';
import { VariantenMitWahl } from './varianten-hilfe';
import { fall, FAELLE_OHNE_ZIFFER } from '@/lib/architekt/__tests__/faelle';
import { readFileSync } from 'node:fs';
import { auftragRechnen } from '@/components/architekt/plan';
import { ZeilenHaus } from '@/components/architekt/ZeilenHaus';
import { regelnAusZh } from '@/lib/machbarkeit-daten';

vi.mock('@/lib/architekt/huelle-weiche', () => ({ HUELLE_GEPRUEFT: false, STADT_GEPRUEFT: false }));

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
Element.prototype.scrollTo ??= () => {};

describe('Varianten: Weiche der Hülle', () => {
  it('ist offen: jede Variante hängt nur noch an ihrer eigenen Freigabe', async () => {
    const w = await vi.importActual<{ HUELLE_GEPRUEFT: boolean; STADT_GEPRUEFT: boolean }>('@/lib/architekt/huelle-weiche');
    expect(w.HUELLE_GEPRUEFT).toBe(true);
    // Die Häuser der Quartiererhaltungszonen noch nicht: ihre Dächer mit Versprung sind nicht, was man baut.
    expect(w.STADT_GEPRUEFT).toBe(false);
  });
  it('auf aus: kein Bild, der Satz; der Fassadenschnitt trägt das Schrägdach, nicht das Flachdach', () => {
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
