/**
 * Bericht zu einem im Kernzonenplan bezeichneten Gebäude (Stäfa, Bergstrasse 12): kein Neubau, in keiner Fassung (freigabe.ts,
 * Regel «schutz»). Bis zum 25. Dezember druckte der Bericht dort Grundrisse, Schnitt und Wohnungsliste des Neubaus, während die
 * Studie nur Umbau oder Ersatz im Profil zeigte.
 */
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { auftragRechnen, type Ergebnis } from '@/components/architekt/plan';
import { Seiten } from '@/components/bericht/Seiten';
import type { Lage } from '@/lib/architekt/typen';
import { berichtModell } from '@/lib/bericht';
import { eingabeAusStudie } from '@/lib/bericht/eingabe';
import { regelnAusZh } from '@/lib/machbarkeit-daten';

it('zeigt keinen Neubau und sagt, warum', () => {
  const f = JSON.parse(readFileSync('src/lib/architekt/__tests__/faelle/staefa-bergstrasse-12.json', 'utf8')) as { zone: Record<string, unknown>; lage: Lage }, zone = regelnAusZh(f.zone);
  const r = auftragRechnen({ lage: f.lage, zone, dazu: [] }) as Extract<Ergebnis, { fehler: null }>;
  expect(r.fehler).toBeNull();
  // Die Rechnung hat einen Neubau (die Studie nennt ihn zum Vergleich); der Bericht zeigt ihn nicht.
  expect(r.szenarien.some(s => s?.szenarien.length)).toBe(true);
  const { eingabe, luecken } = eingabeAusStudie({ studie: r.studie, variante: null, zone, reihen: null });
  const b = berichtModell({ studie: r.studie, projekte: r.projekte, szenarien: r.szenarien, eingabe, luecken, datum: new Date('2026-12-25'), kalkulation: null });
  expect(b.projekt).toBeNull();
  expect(b.variante).toBeNull();
  expect(b.istEmpfehlung).toBe(false);
  expect(b.kernsatz).toMatch(/im Kernzonenplan bezeichnetes Gebäude/);
  for (const fassung of ['investoren', 'verkauf', 'nachweise'] as const) {
    const d = document.createElement('div');
    d.innerHTML = renderToStaticMarkup(<Seiten b={b} ort="Ort" fassung={fassung} />);
    expect(d.querySelectorAll('.aui-blatt').length).toBeGreaterThan(5);
    expect(d.querySelector('svg[aria-label^="Grundriss"], [data-teil="haus"], [data-teil="ansichten"]'), fassung).toBeNull();
    expect(d.textContent, fassung).not.toMatch(/NaN|undefined/);
  }
}, 120_000);
