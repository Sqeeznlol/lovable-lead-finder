/**
 * Jury 24. Dezember: in der Axonometrie Kloten lag das Walmdach schief über der Fassade, weil die abgewandten
 * Dachflächen über die zugewandten gemalt wurden. Gezeichnet wird nur, was zum Betrachter schaut, und der First
 * bleibt bei der verlangten Neigung über der kürzeren Seite. Seit dem Dachmodell (dach.ts) gehören dazu auch Lukarnen
 * und Kamin; gezählt werden hier die Dachflächen des Hauses selbst.
 */
import { describe, expect, it } from 'vitest';
import { variante } from '@/lib/architekt/volumen';
import { fall } from '@/lib/architekt/__tests__/faelle';
import { bauprojekt } from '@/lib/architekt/projekt';
import { axonometrie } from '@/lib/architekt/projekt/axonometrie';
import { dachmodell } from '@/lib/architekt/projekt/dach';
import type { Bauprojekt } from '@/lib/architekt/projekt/typen';

const projekt = (): Bauprojekt => {
  const f = fall('lindengarten');
  const v = variante(f.lage, f.recht, 'realistisch', {});
  if ('grund' in v) throw new Error(v.grund);
  const p = bauprojekt(v, f.recht);
  if ('grund' in p) throw new Error(p.grund);
  return p;
};
const mitDach = (p: Bauprojekt, dach: 'walm' | 'sattel'): Bauprojekt =>
  ({ ...p, haeuser: p.haeuser.map(h => ({ ...h, gestalt: { ...(h.gestalt ?? {}), dach, neigung: 30 } as NonNullable<typeof h.gestalt> })) });
const flaeche = (q: [number, number][]) => q.reduce((u, a, i) => { const b = q[(i + 1) % q.length]; return u + a[0] * b[1] - b[0] * a[1]; }, 0);

describe('Axonometrie: Dach liegt auf seinen Mauern', () => {
  for (const dach of ['walm', 'sattel'] as const) it(`${dach}: nur zugewandte Dachflächen, alle gleich umlaufen`, () => {
    const p = mitDach(projekt(), dach);
    const d = axonometrie(p).flaechen.filter(f => f.art === 'ziegel' || f.art === 'ziegelSchatten');
    expect(d.length).toBeGreaterThan(0);
    // Je Haus höchstens vier Dachflächen (die Axonometrie blickt steiler als 30° Neigung auf das Dach): zwei beim Sattel.
    const haupt = dachmodell(p).teile.filter(t => t.art === 'ziegel');
    expect(haupt.length).toBe((dach === 'walm' ? 4 : 2) * p.haeuser.length);
    const sinn = new Set(d.map(f => Math.sign(flaeche(f.punkte))));
    expect(sinn.size).toBe(1);
  });
});
