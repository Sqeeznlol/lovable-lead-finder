/**
 * Jury zu 51fe119 (19. Dezember): die Befunde, die behoben sind, je einer ein Test. Was offen bleibt, steht in
 * docs/smart-architekt.md und als roter Befund im Projekt, nie als «gut».
 */
import { describe, expect, it } from 'vitest';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { volumenstudie } from '@/lib/architekt/studie';
import { bauprojekt } from '@/lib/architekt/projekt';
import { planeWohnung } from '@/lib/architekt/projekt/raeume';
import type { Bauprojekt } from '@/lib/architekt/projekt/typen';
import { Grundriss } from '@/components/architekt/Grundriss';
import { fall } from '../../__tests__/faelle';

const real = (name: Parameters<typeof fall>[0]) => {
  const f = fall(name); const s = volumenstudie(f.lage, f.zone, 'ZH', f.zone.gemeinde);
  const v = s.varianten[0]; if ('grund' in v) throw new Error(v.grund);
  return { v, p: bauprojekt(v, s.recht) as Bauprojekt };
};

describe('Jury zu 51fe119', () => {
  it('1. Lindengarten: der Eingang liegt seit dem 19. Dezember an der Strasse (vorher um das Haus, rot)', () => {
    const { p } = real('lindengarten');
    expect(p.aussen!.eingaenge[0].umDasHaus).toBe(false);
    const b = p.befunde.find(x => x.regel === 'Hauseingang mit Vorplatz')!;
    expect(b.ok).toBe(true);
    expect(b.soll).toContain('Zugangsseite');
  });

  it('3. Nebenraumschicht an der Strasse: Bad und Reduit am Korridor, Essen/Küche zur Strasse, alle Zimmer an der ruhigen Seite', () => {
    const ya = 0.35, yb = 12.65;
    const p = planeWohnung({ xE: 0, s: 1, B: 10, vorKern: 0 }, { ya, yb, vorplatz: [4.2, 5.6], kernVorn: 5.6, muster: 'laerm' }, 3);
    if ('grund' in p) throw new Error(p.grund);
    const zimmer = p.raeume.filter(r => r.art === 'zimmer');
    expect(zimmer.length).toBeGreaterThanOrEqual(2);
    for (const z of zimmer) { expect(z.teile[0].y1).toBeCloseTo(yb, 6); expect(z.teile[0].y0).toBeGreaterThan(yb - 4.7); }
    for (const r of p.raeume.filter(x => x.art === 'bad' || x.art === 'reduit')) {
      expect(r.teile[0].y0).toBeGreaterThan(ya + 2.3);
      expect(r.teile[0].y1).toBeLessThan(yb - 4.6);
    }
    const wek = p.raeume.find(r => r.art === 'wohnen')!;
    expect(wek.teile.some(t => Math.abs(t.y0 - ya) < 1e-6)).toBe(true);
    expect(wek.teile.some(t => Math.abs(t.y1 - yb) < 1e-6)).toBe(true);
    expect(wek.kuecheZone!.y0).toBeCloseTo(ya, 6);
    // Die Loggia liegt an der ruhigen Seite; fehlt sie, sagt ein Hinweis warum.
    const loggia = p.raeume.find(r => r.art === 'loggia');
    if (loggia) expect(loggia.teile[0].y1).toBeCloseTo(yb, 6); else expect(p.hinweise.join(' ')).toContain('ohne Loggia');
    const breit = planeWohnung({ xE: 0, s: 1, B: 12, vorKern: 0 }, { ya, yb, vorplatz: [4.2, 5.6], kernVorn: 5.6, muster: 'laerm' }, 2);
    if ('grund' in breit) throw new Error(breit.grund);
    expect(breit.raeume.find(r => r.art === 'loggia')!.teile[0].y1).toBeCloseTo(yb, 6);
  });

  it('3. ohne Küche als Puffer stiesse das Bad an die Strasse: dann nicht dieses Muster', () => {
    const p = planeWohnung({ xE: 0, s: 1, B: 10, vorKern: 0 }, { ya: 0.35, yb: 9.65, vorplatz: [4.2, 5.6], kernVorn: 5.6, muster: 'laerm' }, 3);
    expect('grund' in p).toBe(true);
  });

  it('3. Neubrunnen: Zimmer an der Strasse und 35 % Sonne auf der Wohnseite stehen als eigene rote Befunde', () => {
    const { p } = real('neubrunnen');
    const laerm = p.befunde.find(b => b.regel === 'Lärmseite')!;
    expect(laerm.ok).toBe(false);
    expect(laerm.ist).toMatch(/\d+ von \d+ Zimmern/);
    const sonne = p.befunde.find(b => b.regel === 'Sonne auf der Wohnseite')!;
    expect(sonne.ok).toBe(false);
    expect(sonne.ist).toContain('nach Nordwesten 35 %');
    expect(sonne.ist).toContain('57 %');
  });

  it('10. «Sitzplatz» steht ganz im Bild', () => {
    const { p } = real('neubrunnen');
    const haus = p.haeuser[0];
    const eg = haus.grundrisse.find(g => g.geschoss.name === 'Erdgeschoss')!;
    const svg = renderToStaticMarkup(h(Grundriss, { haus, geschoss: eg, titel: 'EG', sitzplaetze: true }));
    const breite = Number(/viewBox="0 0 ([\d.]+)/.exec(svg)![1]);
    const xs = [...svg.matchAll(/<text x="([\d.-]+)"[^>]*>Sitzplatz</g)].map(m => Number(m[1]));
    expect(xs.length).toBeGreaterThan(0);
    for (const x of xs) { expect(x).toBeGreaterThanOrEqual(25); expect(x).toBeLessThanOrEqual(breite - 25); }
  });
});
