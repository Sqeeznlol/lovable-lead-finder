/**
 * Zusammenführung vom 25. Dezember 2026: auch das Haus der Quartiererhaltungszonen liest Höhe, Gelände und Stand aus derselben
 * Quelle wie jedes andere (projekt/hoehe.ts, projekt/stand.ts). Geprüft an Q04.
 */
import { readFileSync } from 'node:fs';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { auftragRechnen } from '@/components/architekt/plan';
import { Schnitt } from '@/components/architekt/Schnitt';
import { FAELLE_OHNE_ZIFFER } from '@/lib/architekt/__tests__/faelle';
import { pruefliste } from '@/lib/architekt/pruefliste';
import { hoechstesHaus, hoeheText } from '@/lib/architekt/projekt/hoehe';
import { gehtNichtAuf, standVon } from '@/lib/architekt/projekt/stand';
import { regelnAusZh } from '@/lib/machbarkeit-daten';

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;

describe('Stadt Zürich, Q04: eine Höhe, ein Stand', () => {
  const f = JSON.parse(readFileSync(`src/lib/architekt/__tests__/faelle/${FAELLE_OHNE_ZIFFER.q04}.json`, 'utf8'));
  const e = auftragRechnen({ lage: f.lage, zone: regelnAusZh(f.zone), dazu: [] });
  const st = standVon(e as never)!, v = st.variante!, recht = { ...e.studie!.recht, kanton: 'ZH' };

  it('Prüfliste und Schnitt A–A nennen die Zahl aus hoehe.ts, ab dem tiefsten gewachsenen Gelände', () => {
    const mass = hoechstesHaus(v.koerper, null, v.ort?.gelaende, recht)!, text = hoeheText(mass);
    expect(mass.ist).toBeCloseTo(v.koerper[0].hoehe + v.koerper[0].unterBoden!, 6);
    expect(pruefliste({ recht, variante: v, projekt: null }).find(x => x.titel === 'Höhe')!.wert.startsWith(text)).toBe(true);
    const { container } = render(<Schnitt koerper={v.koerper} lage={f.lage} grundstueck={v.baufeld.grundstueck} recht={recht} wand={0.4} grenze={v.baufeld.grenze} gelaende={v.ort?.gelaende} />);
    expect(container.querySelector('[data-teil="hoehe-mass"]')!.textContent).toContain(text);
  }, 180_000);

  it('empfohlen ist «Realistisch»; verletzt sein Haus eine harte Regel, rückt «Maximal» nach, nie «Mit Zustimmung»', () => {
    expect(st.basis.art).toBe('realistisch');
    expect(gehtNichtAuf(e as never)).toBeNull();
    const rot = { regel: 'Probe', hart: true, ok: false, ist: 'x', soll: 'y', quelle: { art: 'Annahme', text: 'Probe' } };
    const kaputt = (arten: string[]) => ({ ...e, zeilen: e.zeilen.map(z => (z && arten.includes(z.variante) ? { ...z, befunde: [rot] } : z)) }) as never;
    expect(standVon(kaputt(['realistisch']))!.basis.art).toBe('maximal');
    expect(gehtNichtAuf(kaputt(['realistisch', 'maximal']))).toContain('keine ist empfohlen');
    expect(standVon(kaputt(['realistisch', 'maximal']))!.basis.art).not.toBe('zustimmung');
  }, 180_000);
});
