/**
 * Formfindung (19. Dezember, Julian zu Lachen 151: «warum sehen die alle so aus? ist das optisch schön?»): eine Anlage
 * hat eine Ordnung, das Attika eine Terrasse, und jede Variante eine Bewertung nach den fünf Kriterien der Jury.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { baurecht } from '@/lib/architekt/baurecht';
import { variante } from '@/lib/architekt/volumen';
import { bewerten, ausgewogenste, bewertungsBefund, parkAmStueck, MINDEST, PARK_BREITE } from '@/lib/architekt/bewertung';
import { auftragRechnen } from '@/components/architekt/plan';
import { hauptvariante } from '@/lib/architekt/studie';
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

  // ---- Jury zu c50fbe6 (19. Dezember): je Befund ein Test.
  const studie = (() => {
    let e: ReturnType<typeof auftragRechnen> | null = null;
    return () => (e ??= auftragRechnen({ lage: f.lage, zone: f.zonen[0].regeln, dazu: [], ohneSzenarien: true,
      zonen: f.zonen.map(z => ({ name: z.regeln.abkuerzung ?? '', anteil: z.anteil, gerechnet: z.regeln.bezeichnung === f.zonen[0].regeln.bezeichnung, regeln: z.regeln, umriss: (z as { umriss?: never }).umriss })) } as Parameters<typeof auftragRechnen>[0]));
  })();
  const varianten = () => studie().studie!.varianten.filter((v): v is Variante => !('grund' in v));

  it('Befund 3: eine Richtung für die ganze Parzelle, W2 und WG3 parallel oder rechtwinklig', () => {
    for (const v of varianten()) {
      for (const k of v.koerper) expect(parallel(k.richtung, v.koerper[0].richtung)).toBe(true);
      expect(v.setzung!.join(' ')).toMatch(/eine Richtung für die ganze Parzelle|nicht in der Richtung der ganzen Anlage/);
    }
  }, 120000);

  it('Befund 2: die Reihen stehen in gemeinsamen Querfluchten oder um genau einen halben Abstand versetzt', () => {
    const v = varianten().find(x => x.art === 'realistisch')!;
    expect(v.setzung!.join(' ')).toMatch(/in Reihen mit gleichen Abständen/);
    const r = v.koerper[v.koerper.length - 1].richtung;
    const klein = v.koerper.filter(k => k.laenge <= 15 + 1e-6 && Math.abs(k.richtung - r) < 1e-6);
    expect(klein.length).toBeGreaterThanOrEqual(6);
    const ux = Math.cos(r), uy = Math.sin(r);
    const u = (k: Variante['koerper'][number]) => k.mitte[0] * ux + k.mitte[1] * uy;
    const w = (k: Variante['koerper'][number]) => -k.mitte[0] * uy + k.mitte[1] * ux;
    // Abstand der Spalten: der kleinste Abstand zweier Häuser derselben Reihe.
    const gleicheReihe = klein.flatMap((a, i) => klein.slice(i + 1).filter(b => Math.abs(w(a) - w(b)) < 0.05).map(b => Math.abs(u(a) - u(b))));
    expect(gleicheReihe.length).toBeGreaterThan(0);
    const du = Math.min(...gleicheReihe);
    for (const a of klein) for (const b of klein) {
      const x = ((u(a) - u(b)) / du) % 1, rest = Math.min(Math.abs(x), 1 - Math.abs(x));
      // Ganze Spalte oder genau ein halber Abstand.
      expect(Math.min(rest, Math.abs(rest - 0.5))).toBeLessThan(0.01);
    }
  }, 120000);

  it('Befund 1: der Freiraum ist ein Park am Stück, mindestens 15 m breit, gemessen am Baufeld; ein Haus hat einen Garten', () => {
    // Ein Quadrat von 60 m mit zwei Häusern an den Rändern: dazwischen ein Park von 60 × 30 m.
    const g = [[[[0, 0], [60, 0], [60, 60], [0, 60], [0, 0]]]] as unknown as Parameters<typeof parkAmStueck>[0];
    const haus = (y: number) => [[5, y], [55, y], [55, y + 10], [5, y + 10], [5, y]] as [number, number][];
    expect(parkAmStueck(g, [haus(2), haus(48)], 0)).toBeCloseTo(60 * 36, -1);
    // Ein Haus mitten drin: zwei Streifen von 25 m, je 60 m lang.
    expect(parkAmStueck(g, [haus(25)], 0)).toBeCloseTo(60 * 25, -1);
    // Streifen unter 15 m zählen nicht.
    expect(parkAmStueck(g, [haus(10), haus(24), haus(38)], 0)).toBe(0);
    expect(PARK_BREITE).toBe(15);
    // Ein einzelnes Haus in Zürich: der Garten zählt, nicht der Park (sonst stünde jede kleine Parzelle rot da).
    const n = fall('neubrunnen');
    const real = variante(n.lage, n.recht, 'realistisch') as Variante;
    expect(bewerten(real).werte.freiraum).toBe(100);
  }, 60000);

  it('Befund 5: hält die Empfehlung einen Mindestwert nicht, steht das als roter Befund da; wer alle hält, geht vor', () => {
    const vs = varianten();
    const haupt = hauptvariante(studie().studie!)!;
    expect(haupt.art).toBe('realistisch');
    // Lachen: die sechs W2-Häuser füllen das Baufeld, ein Park von 25 % hat daneben keinen Platz. Die Studie sagt es.
    expect(haupt.bewertung!.unter).toContain('freiraum');
    expect(bewertungsBefund(haupt)).toMatch(/^Keine Variante ohne Vorbehalt hält alle Mindestwerte der Jury.*Freiraum \d+ statt mindestens 63/);
    // Durchgesteckte kleine Häuser haben Sonne von Süden und Blick zum See im Norden.
    expect(haupt.bewertung!.werte.wohnwert).toBeGreaterThanOrEqual(MINDEST.wohnwert);
    // Eine Variante, die alle Mindestwerte hält, geht einer ausgewogeneren vor, die einen verfehlt.
    const a = { ...vs[0], bewertung: { ...vs[0].bewertung!, unter: ['freiraum' as const], gesamt: 80 } };
    const b = { ...vs[1], art: 'villen' as const, bewertung: { ...vs[1].bewertung!, unter: [], gesamt: 50 } };
    expect(ausgewogenste([a, b])).toBe(b);
    expect(bewertungsBefund(b)).toBeNull();
  }, 120000);

  it('Befund 4: bei Villen liegt der Spielraum des Attikas ganz an einer Längsseite (tiefe Terrasse), nicht als zwei Streifen', () => {
    const v = varianten().find(x => x.art === 'villen')!;
    let geprueft = 0;
    for (const k of v.koerper) {
      const a = k.geschosse.find(g => g.art === 'attika');
      if (!a) continue;
      const ta = Math.hypot(a.umriss[2][0] - a.umriss[1][0], a.umriss[2][1] - a.umriss[1][1]);
      const gh = a.bis - a.von;
      const spiel = k.tiefe - 2 * gh - ta;
      if (spiel <= 0.25) continue;
      const c = a.umriss.reduce((s, p) => [s[0] + p[0] / 4, s[1] + p[1] / 4], [0, 0]);
      const quer = (c[0] - k.mitte[0]) * -Math.sin(k.richtung) + (c[1] - k.mitte[1]) * Math.cos(k.richtung);
      // Eine Längsseite springt um die Geschosshöhe zurück (§ 60 Abs. 3 lit. c PBG), die andere um die Höhe und das Spiel.
      expect(Math.abs(quer)).toBeCloseTo(spiel / 2, 6);
      geprueft++;
    }
    expect(geprueft).toBeGreaterThan(0);
  }, 120000);
});
