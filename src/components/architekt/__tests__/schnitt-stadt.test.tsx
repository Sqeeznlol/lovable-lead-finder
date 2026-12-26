/**
 * Schnitt A–A in den Quartiererhaltungszonen (26. Dezember 2026; sechste Abnahme: jedes Vollgeschoss trug erfundene Fenster ab 0.90 m
 * Brüstung). Mit Grundriss schneidet er das gezeichnete Haus, ohne steht nur die Hülle da, und es steht dabei.
 */
import { readFileSync } from 'node:fs';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { auftragRechnen } from '../plan';
import { Schnitt } from '../Schnitt';
import { StadtSchnittRahmen } from '../SchnittStadt';
import { achseDurch } from '../schnitt-daten';
import { regelnAusZh } from '@/lib/machbarkeit-daten';
import { zeilenSchnittA } from '@/lib/architekt/projekt/zeile-bild';

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;

describe('Schnitt A–A der Stadt Zürich', () => {
  it('schneidet den Grundriss; ohne Grundriss die Hülle ohne Fenster, und der Satz sagt es (Q01)', () => {
    const f = JSON.parse(readFileSync('src/lib/architekt/__tests__/faelle/zuerich-q01.json', 'utf8')), e = auftragRechnen({ lage: f.lage, zone: regelnAusZh(f.zone), dazu: [], nur: 'realistisch' });
    if (e.fehler !== null) throw new Error(e.fehler);
    const v = e.studie.varianten[0], p = e.zeilen[0];
    if ('grund' in v || !p || 'grund' in p) throw new Error('keine Zeichnung');
    const bild = (plan: typeof p | null, folgt = false) => render(<StadtSchnittRahmen plan={plan} stadt folgt={folgt}><Schnitt koerper={v.koerper} lage={f.lage} grundstueck={v.baufeld.grundstueck} recht={e.studie.recht} wand={0.4} grenze={v.baufeld.grenze} gelaende={v.ort?.gelaende} /></StadtSchnittRahmen>).container;
    const mit = bild(p), s = zeilenSchnittA(p, achseDurch(v.koerper[0]));
    expect(s.offen.glas.length).toBeGreaterThan(0);
    expect(mit.querySelectorAll('[data-teil="fenster"] path')).toHaveLength(s.offen.glas.length);
    expect(mit.querySelector('[data-teil="schnitt-woher"]')!.textContent).toMatch(/das gezeichnete Haus/);
    // Innenwände stehen darin, nicht nur zwei Aussenwände je Geschoss.
    expect(s.offen.oeffnungen.some(o => o.art === 'innentuer')).toBe(true);
    const ohne = bild(null);
    expect(ohne.querySelector('[data-teil="fenster"]')).toBeNull();
    expect(ohne.querySelector('[data-teil="schnitt-woher"]')!.textContent).toBe('Zu dieser Variante gibt es keinen Grundriss: der Schnitt zeigt nur die Hülle, die das Recht zulässt, ohne Fenster und Räume.');
    expect(bild(null, true).querySelector('[data-teil="schnitt-woher"]')!.textContent).toMatch(/Fenster und Räume kommen mit dem Grundriss/);
  }, 300_000);
});
