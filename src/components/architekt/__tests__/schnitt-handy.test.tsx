/**
 * Stäfa auf dem Handy (25. Dezember, Julian mit dem Bild): «mind. 5.00» und «mind. 3.50» standen übereinander, weil
 * beide neben ihrem kurzen Mass nach innen rücken und das Haus dazwischen zu schmal ist.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render } from '@testing-library/react';
import { expect, it } from 'vitest';
import { Schnitt } from '@/components/architekt/Schnitt';
import { regelnAusZh } from '@/lib/machbarkeit-daten';
import { baurecht } from '@/lib/architekt/baurecht';
import { variante } from '@/lib/architekt/volumen';
import type { Lage } from '@/lib/architekt/typen';

const f = JSON.parse(readFileSync(join(__dirname, '../../../lib/architekt/__tests__/faelle/staefa-bergstrasse-12.json'), 'utf8')) as { zone: Record<string, unknown>; lage: Lage };

it('zwei verlangte Abstände stehen nie übereinander', () => {
  const recht = baurecht(regelnAusZh(f.zone), 'ZH'), v = variante(f.lage, recht, 'realistisch');
  if ('grund' in v) throw new Error(v.grund);
  const { container } = render(<Schnitt koerper={v.koerper} lage={f.lage} grundstueck={v.baufeld.grundstueck} recht={recht} wand={0.4} grenze={v.baufeld.grenze}
    profilLaden={() => Promise.reject(new Error('ohne Netz'))} druck={{ breite: 333, massstaebe: [400, 500] }} />);
  const texte = [...container.querySelectorAll('[data-teil="verlangt"] text')].map(t => {
    const x = Number(t.getAttribute('x')), breite = t.textContent!.length * 5.5, art = t.getAttribute('text-anchor');
    const von = art === 'end' ? x - breite : art === 'middle' ? x - breite / 2 : x;
    return { von, bis: von + breite, y: Number(t.getAttribute('y')) };
  });
  expect(texte).toHaveLength(2);
  const [a, b] = texte;
  expect(a.bis <= b.von || b.bis <= a.von || Math.abs(a.y - b.y) >= 12).toBe(true);
});
