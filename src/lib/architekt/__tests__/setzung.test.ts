/**
 * Formfindung (19. Dezember, Julian zu Lachen 151: «warum sehen die alle so aus? ist das optisch schön?»): eine Anlage
 * hat eine Ordnung, das Attika eine Terrasse, und jede Variante eine Bewertung nach den fünf Kriterien der Jury.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { baurecht } from '@/lib/architekt/baurecht';
import { variante } from '@/lib/architekt/volumen';
import { bewerten, ausgewogenste, MINDEST } from '@/lib/architekt/bewertung';
import type { Lage, Variante } from '@/lib/architekt/typen';
import type { ZonenRegeln } from '@/lib/machbarkeit';
import { fall } from './faelle';

const f = JSON.parse(readFileSync(join(__dirname, 'faelle', 'lachen-zuercherstrasse-16.json'), 'utf8')) as { zonen: { regeln: ZonenRegeln; anteil: number }[]; lage: Lage };
const w2 = () => {
  const v = variante(f.lage, baurecht(f.zonen[0].regeln, 'SZ', 'Lachen'), 'realistisch', { anteilInZone: f.zonen[0].anteil });
  if ('grund' in v) throw new Error(v.grund);
  return v;
};
const parallel = (a: number, b: number) => Math.abs(Math.sin(2 * (a - b))) < 0.035;

describe('Setzung wie ein Architekt', () => {
  it('Lachen W2: alle Häuser parallel oder rechtwinklig, nie über die Ziffer', () => {
    const v = w2();
    expect(v.koerper.length).toBeGreaterThanOrEqual(6);
    for (const k of v.koerper) expect(parallel(k.richtung, v.koerper[0].richtung)).toBe(true);
    expect(v.ziffer.erreicht).toBeLessThanOrEqual(v.ziffer.zulaessig + 0.5);
    expect(v.setzung!.join(' ')).toMatch(/in Reihen mit gleichen Abständen|parallel oder rechtwinklig zueinander, wo möglich/);
    const b = bewerten(v);
    expect(b.werte.setzung).toBeGreaterThanOrEqual(MINDEST.setzung);
    expect(b.werte.freiraum).toBeGreaterThanOrEqual(MINDEST.freiraum);
  }, 60000);

  it('Lachen W2: das Attika springt an einer Schmalseite um seine Höhe zurück (Terrasse), an den Längsseiten wie bisher', () => {
    const v = w2();
    for (const k of v.koerper) {
      const a = k.geschosse.find(g => g.art === 'attika');
      if (!a) continue;
      const la = Math.hypot(a.umriss[1][0] - a.umriss[0][0], a.umriss[1][1] - a.umriss[0][1]);
      const gh = a.bis - a.von;
      expect(la).toBeCloseTo(k.laenge - gh, 6);
      // Bündig an der anderen Schmalseite: die Mitte ist um die halbe Geschosshöhe verschoben.
      const c = a.umriss.reduce((s, p) => [s[0] + p[0] / 4, s[1] + p[1] / 4], [0, 0]);
      expect(Math.hypot(c[0] - k.mitte[0], c[1] - k.mitte[1])).toBeCloseTo(gh / 2, 6);
    }
    expect(v.pruefen.join(' ')).toMatch(/an einer Schmalseite ebenfalls um seine Höhe \(Terrasse\)/);
  }, 60000);

  it('Zürich: ein Haus, Attika bündig wie bisher; Bewertung mit fünf Kriterien, Empfehlung bleibt «realistisch»', () => {
    const n = fall('neubrunnen');
    const real = variante(n.lage, n.recht, 'realistisch') as Variante, max = variante(n.lage, n.recht, 'maximal') as Variante;
    const a = real.koerper[0].geschosse.find(g => g.art === 'attika')!;
    expect(Math.hypot(a.umriss[1][0] - a.umriss[0][0], a.umriss[1][1] - a.umriss[0][1])).toBeCloseTo(real.koerper[0].laenge, 6);
    real.bewertung = bewerten(real); max.bewertung = bewerten(max);
    expect(Object.keys(real.bewertung.werte).sort()).toEqual(['freiraum', 'kompaktheit', 'setzung', 'wirtschaftlichkeit', 'wohnwert']);
    expect(real.bewertung.werte.setzung).toBe(100);
    expect(real.bewertung.werte.wirtschaftlichkeit).toBe(100);
    // «Maximal» ist die obere Grenze mit Vorbehalten, nie die Empfehlung aus der Bewertung.
    expect(ausgewogenste([real, max])).toBe(real);
  }, 60000);
});
