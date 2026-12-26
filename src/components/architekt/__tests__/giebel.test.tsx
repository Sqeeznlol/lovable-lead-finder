/** Jury 24. Dezember: am Giebel des Satteldachs ist das Dreieck Mauer (Putz, Holz, Klinker), nicht Ziegel. */
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { variante } from '@/lib/architekt/volumen';
import { fall } from '@/lib/architekt/__tests__/faelle';
import { bauprojekt } from '@/lib/architekt/projekt';
import { ansichten } from '@/lib/architekt/projekt/ansicht';
import { WANDAUFBAUTEN } from '@/lib/architekt/projekt/wand';
import { AnsichtBild } from '@/components/architekt/Varianten';
import type { Bauprojekt } from '@/lib/architekt/projekt/typen';

describe('Ansicht: Giebel ist Wand', () => {
  for (const dach of ['sattel', 'walm'] as const) it(dach, () => {
    const f = fall('lindengarten');
    const v = variante(f.lage, f.recht, 'realistisch', {});
    if ('grund' in v) throw new Error(v.grund);
    const p0 = bauprojekt(v, f.recht);
    if ('grund' in p0) throw new Error(p0.grund);
    const p: Bauprojekt = { ...p0, haeuser: p0.haeuser.map(h => ({ ...h, gestalt: { ...(h.gestalt ?? {}), dach, neigung: 30 } as NonNullable<typeof h.gestalt> })) };
    const an = ansichten(p.haeuser[0], 0.4);
    const wand = WANDAUFBAUTEN.putz;
    const stirn = an.filter(a => a.dachform.art === 'sattel' && a.dachform.giebel);
    expect(stirn.length).toBeGreaterThan(0);
    for (const a of stirn) {
      const { container } = render(<AnsichtBild a={a} wand={wand} />);
      expect(container.querySelectorAll(`[data-teil="${dach === 'sattel' ? 'giebelwand' : 'dachflaeche'}"]`).length).toBe(1);
    }
  });
});
