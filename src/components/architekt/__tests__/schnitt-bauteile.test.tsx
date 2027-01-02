/**
 * Schnitte, Axonometrie, Ansicht und Grundriss zeigen dasselbe Haus (fünfte Abnahme, 25. Dezember 2026): alle Prüffälle mit allen
 * Varianten, gemessen an den gemalten Bildern (schnitt-messen.tsx). Am Stand davor war jede Variante rot.
 */
import { createElement as h } from 'react';
import { renderToStaticMarkup as mal } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { fall } from '@/lib/architekt/__tests__/faelle';
import type { Punkt } from '@/lib/architekt/geometrie';
import { achsen } from '@/lib/architekt/projekt';
import { lachenMit, zuerich, type Pruefling } from '@/lib/architekt/projekt/__tests__/begehbar-faelle';
import { bauteile, type Bauteil } from '@/lib/architekt/projekt/bauteile';
import { abschnitteVon, schnittbild } from '@/lib/architekt/projekt/schnittbild';
import type { Lage } from '@/lib/architekt/typen';
import { Grundriss } from '../Grundriss';
import { planset } from '../planset';
import { Schnitt } from '../Schnitt';
import { widersprueche } from './schnitt-messen';

const merken = <T,>(f: () => T) => { let x: T | undefined; return () => (x ??= f()); };
/** Mit dem gemessenen Gelände, wie die Seite rechnet; `lage`: für den Schnitt A–A der Seite. Lindengartenstrasse mit Flügel, Kehlhofstrasse auch versetzt. */
const FAELLE: [string, () => Pruefling[], (() => Lage) | null][] = [
  ['Lindengartenstrasse 6, Kloten', merken(zuerich('lindengarten', 'kloten', undefined, true, true)), () => fall('lindengarten').lage],
  ['Neubrunnenstrasse 15, Kloten', merken(zuerich('neubrunnen', 'kloten', undefined, true)), () => fall('neubrunnen').lage],
  ['Dietlikerstrasse 50, Kloten', merken(zuerich('dietliker50', null, undefined, true)), () => fall('dietliker50').lage],
  ['Tägernhügel 7, Maur', merken(zuerich('maurHang', 'maur')), () => fall('maurHang').lage],
  ['Tägernhügel 7, Maur, Flachdach', merken(zuerich('maurHang', null, 'maurHang flach')), () => fall('maurHang').lage],
  ['Kehlhofstrasse 22, Maur', merken(zuerich('maur', 'maur', 'kehlhof', true, true)), () => fall('maur').lage],
  ['Alte Winterthurerstrasse 5, Bülach', merken(zuerich('buelach', null, undefined, true)), () => fall('buelach').lage],
  ['Parzelle 151, Lachen', merken(lachenMit(true)), null],
];

describe('Dasselbe Haus in jeder Zeichnung', () => {
  it.each(FAELLE)('%s: jede Öffnung, jeder Balkon, jede Loggia und jedes Dachteil auf der Schnittlinie steht im Schnitt, jedes Dachteil in der Axonometrie', (_, holen, lage) => {
    const l = lage?.(), rot = holen().filter(x => !/ (holz|klinker)$/.test(x.name)).flatMap(x => widersprueche({ name: x.name, p: x.p, v: x.v, ...(l && x.recht ? { lage: l, recht: x.recht } : {}) }));
    expect(rot).toEqual([]);
  }, 600_000);
});

describe('Der Schnitt der Bauteile', () => {
  const eben = { knicke: [], oeffnungen: [], laeufe: [], podeste: [], augen: [], dach: null, dachTeile: [] };
  const koerper = { mitte: [0, 0] as Punkt, laenge: 10, tiefe: 8, richtung: 0 } as Parameters<typeof achsen>[0];
  it('rechnet mit beliebigen Umrissen: ein Haus in L-Form ist über dem Hof offen', () => {
    // 10 × 8 m, der Hof 6 × 4 m an der Ecke; von Hand: bei x = 2 geht die Linie durch 8 m, bei x = 7 durch 4 m.
    const f = [[[[0, 0], [10, 0], [10, 4], [4, 4], [4, 8], [0, 8]] as Punkt[]]], { ex, ey, inLandesnetz } = achsen(koerper);
    const bei = (x: number) => schnittbild([{ liste: { ...eben, teile: [{ art: 'decke', flaeche: f, unten: -0.3, oben: 0 }] as Bauteil[] }, koerper: koerper as never, dz: 0, index: 0 }], { o: inLandesnetz([x, 0]), u: ey, n: ex }).teile;
    expect(bei(2)).toMatchObject([{ t0: 0, t1: 8, u0: -0.3, o0: 0 }].map(q => ({ ...q, t0: expect.closeTo(0, 3), t1: expect.closeTo(8, 3) })));
    expect(bei(7).map(q => q.t1 - q.t0)).toEqual([expect.closeTo(4, 3)]);
    // Schräg durch das L: die Linie verlässt es und kommt wieder hinein.
    const w = Math.SQRT1_2;
    expect(abschnitteVon(f, { o: [0, 10], u: [w, -w], n: [w, w] })).toHaveLength(2);
  });
  it('eine schräge Oberkante wird an jedem Knick geteilt, und wo sie unter die Unterkante fällt, endet das Teil', () => {
    const { ex, ey, inLandesnetz } = achsen(koerper), dach = (p: Punkt) => 3 - Math.abs(p[1] - 4);
    const t = schnittbild([{ liste: { ...eben, knicke: [[[0, 4], [10, 4]]], teile: [{ art: 'tragwand', flaeche: [[[[0, 0], [10, 0], [10, 8], [0, 8]]]], unten: 0, oben: dach }] as Bauteil[] }, koerper: koerper as never, dz: 0, index: 0 }], { o: inLandesnetz([5, 0]), u: ey, n: ex }).teile;
    expect(t.map(q => [q.t0, q.t1, q.o0, q.o1].map(n => Math.round(n * 100) / 100 + 0))).toEqual([[1, 4, 0, 3], [4, 7, 3, 0]]);
  });
  it('jede Wand mit Fenster besteht aus Wand, Brüstung, Sturz und Glas: zusammen so gross wie die ganze Wand', () => {
    const p = FAELLE[2][1]()[0].p.haeuser[0], l = bauteile(p), og = p.grundrisse.find(g => g.kurz === '1.OG')!, f = og.wohnungen.flatMap(w => w.raeume).flatMap(r => r.fenster).find(q => q.seite === 'vorn')!;
    const x = (f.a[0] + f.b[0]) / 2, da = l.teile.filter(b => b.geschoss === '1.OG' && (b.art === 'aussenwand' || b.art === 'glas') && b.flaeche.some(v => { const xs = v[0].map(q => q[0]), ys = v[0].map(q => q[1]); return Math.min(...xs) < x && Math.max(...xs) > x && Math.min(...ys) > og.band.y1 - 0.05; }) && abschnitteVon(b.flaeche, { o: [x, og.band.y1], u: [0, 1], n: [1, 0] }).length);
    const hoch = da.reduce((s, b) => s + (b.oben as number) - (b.unten as number), 0);
    expect(hoch).toBeCloseTo(og.geschoss.bis - og.geschoss.von - 0.3, 6);
  }, 120_000);
});

describe('Lesbar auf dem Handy und auf Papier', () => {
  /** Kasten jeder Schrift einer Zeichnung, geschätzt aus Zeichenzahl und Grösse. */
  const kaesten = (svg: string, teil: string) => [...new DOMParser().parseFromString(svg, 'text/html').querySelectorAll(`[data-teil="${teil}"] text`)].map(t => { const fs = Number(t.getAttribute('font-size')), b = t.textContent!.length * fs * 0.5, a = t.getAttribute('text-anchor'), x = Number(t.getAttribute('x')) - (a === 'end' ? b : a === 'middle' ? b / 2 : 0), y = Number(t.getAttribute('y')); return { x0: x, x1: x + b, y0: y - 0.75 * fs, y1: y, text: t.textContent }; });
  it('Schnitt A–A auf 326 Bildpunkten: die verlangten Abstände stehen nie übereinander', () => {
    // Jeder Fall mit beiden Abständen, dazu ein enges Grundstück: 3.50 und 10.23 m lagen in Horgen aufeinander.
    let zwei = 0;
    for (const [, holen, lage] of FAELLE) if (lage) for (const x of holen().filter(q => q.recht && / putz$/.test(q.name))) for (const gross of [0, 10]) {
      const grenze = x.v.baufeld.grenze.map((g, i) => ({ ...g, baulinie: false, abstand: gross && i % 2 ? gross : Math.max(3.5, g.abstand) })), t = kaesten(mal(h(Schnitt, { koerper: x.v.koerper, projekt: x.p, lage: lage(), grundstueck: x.v.baufeld.grundstueck, recht: x.recht, wand: 0.4, grenze, gelaende: x.v.ort?.gelaende } as never)), 'verlangt');
      if (t.length > 1) { zwei++; expect(t[0].x1 < t[1].x0 || t[1].x1 < t[0].x0 || t[0].y1 < t[1].y0 || t[1].y1 < t[0].y0, `${x.name}: ${t.map(q => q.text)}`).toBe(true); }
    }
    expect(zwei).toBeGreaterThan(0);
  }, 600_000);
  it('Grundriss auf 350 Bildpunkten: keine Fusszeile läuft unter den Nordpfeil', () => {
    for (const [, holen] of FAELLE.slice(0, 4)) for (const x of holen().filter(q => / putz$/.test(q.name))) for (const k of x.p.haeuser) for (const g of k.grundrisse) {
      const s = mal(h(Grundriss, { haus: k, geschoss: g, titel: '', breite: 350 } as never)), d = new DOMParser().parseFromString(s, 'text/html'), b = Number(/viewBox="0 0 ([\d.]+)/.exec(s)![1]);
      for (const t of [...d.querySelectorAll('[data-teil="kote"] tspan'), ...[...d.querySelectorAll('[data-teil="massstab"] text')]]) { const x0 = Number(t.getAttribute('x')); expect(x0 + (t.getAttribute('text-anchor') === 'middle' ? 0 : t.textContent!.trim().length * 11 * 0.5), `${x.name} ${g.kurz}: ${t.textContent}`).toBeLessThan(b - 44); }
    }
  }, 300_000);
  it('an einem Trakt von 4 m Länge läuft der Massstabsbalken nicht in den Nordpfeil', () => {
    const k = structuredClone(FAELLE[0][1]()[0].p.haeuser[0]), g = { ...k.grundrisse[1], plaetze: [], eingaenge: [] }; k.koerper.laenge = 4;
    const s = mal(h(Grundriss, { haus: k, geschoss: g, titel: '', breite: 700 } as never)), d = new DOMParser().parseFromString(s, 'text/html'), b = Number(/viewBox="0 0 ([\d.]+)/.exec(s)![1]), felder = [...d.querySelectorAll('[data-teil="massstab-feld"]')];
    expect(felder.length).toBeGreaterThan(1);
    for (const f of felder) expect(Number(f.getAttribute('x')) + Number(f.getAttribute('width'))).toBeLessThan(b - 52);
  }, 300_000);
  it('Schnitt B–B: auf dem Handy ist jede Schrift mindestens 9 px hoch', async () => {
    const { SchnittTreppe } = await import('../SchnittTreppe'), { schnittB } = await import('@/lib/architekt/projekt/schnitt-b');
    for (const [, holen] of FAELLE) for (const x of holen()) { const s = mal(h(SchnittTreppe, { s: schnittB(x.p.haeuser[0], x.v.ort?.gelaende)!, titel: '' })), b = Number(/viewBox="[-\d.]+ [-\d.]+ ([\d.]+)/.exec(s)![1]), d = new DOMParser().parseFromString(s, 'text/html'); for (const t of d.querySelectorAll('[data-breite="schmal"] text')) expect((Number(t.getAttribute('font-size')) * 345) / b, x.name).toBeGreaterThanOrEqual(9); }
  }, 300_000);
  it('Planset: das Dachgeschoss nennt seine Raumhöhe unter der Schräge, und ein Dacheinschnitt heisst überall Dachterrasse', () => {
    const x = FAELLE[5][1]().find(q => q.p.haeuser.some(k => k.grundrisse.some(g => g.dachraum && g.wohnungen.some(w => w.raeume.some(r => r.einschnitt)))))!, dg = x.p.haeuser.flatMap(k => k.grundrisse).find(g => g.dachraum)!;
    const text = [...(planset(x.p, x.v, 'Test').output() as string).matchAll(/\(((?:[^()\\]|\\.)*)\) Tj/g)].map(m => m[1]), kote = text.find(t => t.startsWith('FB') && t.includes(dg.dachraum!.lichtFirst.toFixed(2)));
    expect(kote).toMatch(/RH 1\.\d\d bis \d\.\d\d m/);
    const w = dg.wohnungen.find(q => q.raeume.some(r => r.einschnitt))!, zeile = text.find(t => t.startsWith(`${w.nr}: `))!;
    expect(zeile).toContain('Dachterrasse');
    expect(zeile).not.toContain('Loggia');
  }, 300_000);
});
