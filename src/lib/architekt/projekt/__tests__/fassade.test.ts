/**
 * Die Fassade (Bauplan hausformen.md, Abschnitt 9; 1. Januar 2027): bis dahin standen an einer Fassade bis zu neun Fensterbreiten nebeneinander, jede an
 * ihrer eigenen Stelle, jedes Haus war creme, und neben dem Treppenhaus blieb die Wand über mehrere Geschosse leer.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { regelnAusZh } from '@/lib/machbarkeit-daten';
import { baurecht } from '@/lib/architekt/baurecht';
import { variante } from '@/lib/architekt/volumen';
import { enthaelt, rechteckMit } from '@/lib/architekt/geometrie';
import { szenarien } from '@/lib/architekt/projekt/szenarien';
import { stuetzenSetzen } from '@/lib/architekt/projekt/balkonstuetzen';
import { ansichten, ruhefelderFrei } from '@/lib/architekt/projekt/ansicht';
import { achsen } from '@/lib/architekt/projekt';
import { bauteile } from '@/lib/architekt/projekt/bauteile';
import { blickWahl } from '@/lib/architekt/projekt/axonometrie';
import { FORMATE } from '@/lib/architekt/projekt/fassadenordnung';
import { traufAchsen } from '@/lib/architekt/projekt/hausfenster';
import { kennzahl, kleiderSetzen, kleidVon } from '@/lib/architekt/projekt/kleid';
import { umgebungMessen } from '@/lib/architekt/umgebung';
import { hausformAusUmgebung } from '@/lib/architekt/projekt/hausform';
import { testVariante } from './hilfe';
import type { Bauprojekt, Haus } from '@/lib/architekt/projekt/typen';

const D = join(__dirname, '..', '..', '__tests__');
function projekte(name: string, umgebung?: string): Bauprojekt[] {
  const f = JSON.parse(readFileSync(join(D, 'faelle', `${name}.json`), 'utf8')), recht = baurecht(regelnAusZh(f.zone), 'ZH');
  const v = variante(f.lage, recht, 'realistisch', { figuren: true });
  if ('grund' in v) throw new Error(v.grund);
  const form = umgebung ? hausformAusUmgebung(umgebungMessen(JSON.parse(readFileSync(join(D, 'umgebung', `${umgebung}.json`), 'utf8')), []), false) : undefined;
  return szenarien(v, { ...recht, ...(form ? { hausform: form } : {}) })!.szenarien.map(s => s.projekt);
}
const P = { lindengarten: projekte('kloten-lindengartenstrasse-6', 'kloten'), winterthur: projekte('winterthur-strittackerstrasse-29'), maur: projekte('maur-taegernhuegel-7', 'maur') };
const alle = Object.entries(P).flatMap(([n, ps]) => ps.map((p, i) => ({ n: `${n} ${i}`, p })));
const raeumeVon = (h: Haus) => h.grundrisse.filter(g => !g.dachraum && !g.geschoss.nurNebenraeume).flatMap(g => g.wohnungen.flatMap(w => w.raeume));
const breite = (f: { a: number[]; b: number[] }) => Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]);

describe('Ordnung', () => {
  it('Fenster von Wohnen und Zimmer in vier Breiten (0.90, 1.80, 2.70, 3.60 m); wo Nordlicht, Hang oder Küche es nicht zulassen, bleibt das alte', () => {
    // Gezählt am 1. Januar 2027: Lindengarten 66 von 66, Winterthur 81 von 92, Maur am Hang 12 von 18.
    for (const [n, mindestens] of [['lindengarten', 1], ['winterthur', 0.85], ['maur', 0.6]] as const) {
      const fs = P[n].flatMap(p => p.haeuser).flatMap(raeumeVon).filter(r => r.art === 'wohnen' || r.art === 'zimmer').flatMap(r => r.fenster).filter(f => !f.tuer && !f.kueche && f.seite !== 'loggia');
      expect(fs.length, n).toBeGreaterThan(10);
      expect(fs.filter(f => Object.values(FORMATE).some(w => Math.abs(w - breite(f)) < 0.01)).length / fs.length, n).toBeGreaterThanOrEqual(mindestens);
    }
  });
  it('gleiche Räume übereinander haben ihre Fenster an derselben Stelle (Lindengarten, 1. bis 3. Obergeschoss)', () => {
    for (const p of P.lindengarten) for (const a of p.haeuser.flatMap(h => ansichten(h, p.wand ?? 0.4))) {
      const og = a.geschosse.filter(g => /OG/.test(g.name)).map(g => a.fenster.filter(f => !f.treppe && f.z0 >= g.z0 - 0.01 && f.z1 <= g.z1).map(f => `${f.u0.toFixed(2)}/${f.u1.toFixed(2)}`).sort().join());
      expect(new Set(og).size, a.richtung).toBe(1);
    }
  });
  it('kein Wandstück über 4 m ohne Öffnung oder Feld über dem Erdgeschoss', () => {
    for (const { n, p } of alle) for (const h of p.haeuser) for (const a of ansichten(h, p.wand ?? 0.4)) {
      const og = a.geschosse.filter(g => !g.keller && !g.zurueck && g.z0 > a.eg + 0.01);
      if (!og.length || p.haeuser.length > 1) continue;
      const z0 = Math.min(...og.map(g => g.z0)), z1 = Math.max(...og.map(g => g.z1)), zu = [...a.fenster, ...a.loggien, ...(a.balkone ?? []), ...a.ruhefelder, ...a.zier.filter(q => q.art === 'turm'), ...a.eingaenge.map(e => e.vordach)].filter(q => q.z1 > z0 + 0.05 && q.z0 < z1 - 0.05).sort((x, y) => x.u0 - y.u0);
      if (!zu.length) continue;
      let bis = Math.min(...og.map(g => g.u0)), leer = 0;
      for (const q of [...zu, { u0: Math.max(...og.map(g => g.u1)), u1: 99 }]) { leer = Math.max(leer, q.u0 - bis); bis = Math.max(bis, q.u1); }
      expect(leer, `${n} ${a.richtung}`).toBeLessThanOrEqual(4.01);
      for (const q of a.ruhefelder) expect(a.fenster.some(f => f.u0 < q.u1 && f.u1 > q.u0 && f.z0 < q.z1 && f.z1 > q.z0), `${n} ${a.richtung}: Feld über einem Fenster`).toBe(false);
    }
  });
  it('im Erdgeschoss nie ein Feld: neben der Haustür sah es aus wie ein Garagentor (Tägernhügel 7, ein Vollgeschoss)', () => {
    let eines = 0;
    for (const { n, p } of alle) for (const h of p.haeuser) {
      if (h.koerper.geschosse.filter(g => g.art === 'voll').length === 1) eines++;
      for (const a of ansichten(h, p.wand ?? 0.4)) for (const q of a.ruhefelder) expect(q.z0, `${n} ${a.richtung}`).toBeGreaterThan(a.eg + 2);
    }
    expect(eines).toBeGreaterThan(0);
  });
  it('kein Feld, wo ein anderes Haus der Figur angebaut ist', () => {
    const [h] = P.lindengarten[0].haeuser, k = h.koerper, { ex } = achsen(k), a = ansichten(h, 0.4).find(x => x.ruhefelder.length && (x.seite === 'anfang' || x.seite === 'ende'))!, s = a.seite === 'ende' ? 1 : -1;
    expect(a).toBeDefined(); expect(ruhefelderFrei(a, h, [])).toEqual(a.ruhefelder);
    const mitte: [number, number] = [k.mitte[0] + s * ex[0] * k.laenge, k.mitte[1] + s * ex[1] * k.laenge], b = structuredClone(h);
    b.koerper.mitte = mitte; b.koerper.geschosse = k.geschosse.map(g => ({ ...g, umriss: rechteckMit({ ...k, mitte, ring: [] }, k.laenge, k.tiefe).ring }));
    expect(ruhefelderFrei(a, h, [b])).toEqual([]);
  });
  // Der Quergiebel steht mit dem Raum fest, bevor die Fenster darunter geordnet sind: er bleibt höchstens 0.20 m daneben.
  it('Lukarnen auf den Achsen der Fenster darunter (Lindengarten: alle)', () => {
    let da = 0;
    for (const h of P.lindengarten.flatMap(p => p.haeuser)) for (const s of ['vorn', 'hinten'] as const) for (const f of h.grundrisse.filter(g => g.dachraum).flatMap(g => g.wohnungen).flatMap(w => w.raeume).flatMap(r => r.fenster)) if (f.dach === 'lukarne' && f.seite === s) {
      da++; expect(Math.min(...traufAchsen(h, s).map(x => Math.abs(x - (f.a[0] + f.b[0]) / 2)))).toBeLessThan(f.quergiebel ? 0.2 : 0.02);
    }
    expect(da).toBeGreaterThanOrEqual(4);
  });
});

describe('Treppenhaus', () => {
  it('über und unter dem Zwischenpodest je ein Glas; in der Wand bleibt dazwischen das Stück vor dem Podest', () => {
    const h = P.lindengarten[0].haeuser[0], g = h.grundrisse.find(x => x.geschoss.name === '1. Obergeschoss')!, zwei = g.kerne[0].treppenhaus.fenster.filter(f => f.seite === 'hinten').sort((a, b) => a.unten! - b.unten!);
    expect(zwei).toHaveLength(2);
    expect(zwei[0].unten).toBeCloseTo(0.1, 6); expect(zwei[1].unten! - zwei[0].oben!).toBeGreaterThan(0.2);
    const x = (zwei[0].a[0] + zwei[0].b[0]) / 2;
    const stuecke = bauteile(h, null, [h]).teile.filter(t => t.art === 'aussenwand' && t.geschoss === g.kurz && t.flaeche.some(v => enthaelt([v], [x, 0.2]))).map(t => [t.unten, t.oben].map(z => (typeof z === 'number' ? z : NaN)) as [number, number]).sort((a, b) => a[0] - b[0]);
    // Brüstung 0.10 m, Stück vor dem Podest, Sturz: drei Stücke, die sich nicht überdecken.
    expect(stuecke).toHaveLength(3);
    for (let i = 1; i < 3; i++) expect(stuecke[i][0]).toBeGreaterThan(stuecke[i - 1][1] + 0.3);
  });
});

describe('Kleid', () => {
  const grund = (x: number): [number, number][][][] => [[[[x, 0], [x + 40, 0], [x + 40, 30], [x, 30]]]];
  it('derselbe Ort gibt immer dasselbe Haus, verschiedene Orte verschiedene', () => {
    expect(kennzahl(grund(0))).toBe(kennzahl(grund(0)));
    const namen = Array.from({ length: 12 }, (_, i) => { const h = structuredClone(P.lindengarten[0].haeuser.slice(0, 1)); kleiderSetzen(h, [[0]], grund(i * 7), P.lindengarten[0].wand, false); return h[0].gestalt!.kleid!.name; });
    expect(new Set(namen).size).toBeGreaterThanOrEqual(4);
  });
  it('ein Flügel, der aus der Flucht springt, ist eigen gekleidet; derselbe Bau in einer Flucht bleibt einer', () => {
    const [h] = P.lindengarten[0].haeuser, k = h.koerper, { ex, ey } = achsen(k);
    for (const [quer, eigen] of [[0, false], [2, true]] as const) {
      const neben = structuredClone(h); neben.koerper.mitte = [k.mitte[0] + ex[0] * k.laenge + ey[0] * quer, k.mitte[1] + ex[1] * k.laenge + ey[1] * quer]; neben.koerper.laenge = k.laenge - 1;
      const zwei = [structuredClone(h), neben]; kleiderSetzen(zwei, [[0, 1], [0, 1]], grund(0), P.lindengarten[0].wand, false);
      expect(kleidVon(zwei[1]).stoff === 'holz', `${quer} m versetzt`).toBe(eigen);
      expect(kleidVon(zwei[0]).stoff).toBe('putz');
      expect(kleidVon(zwei[1]).toene.dach).toEqual(kleidVon(zwei[0]).toene.dach);
    }
  });
});

describe('Balkonstützen', () => {
  // Zwei Balkone übereinander vor der Längsseite eines erfundenen Hauses von 16 × 11 m.
  const bau = () => {
    const v = testVariante(16, 11, 3), h = structuredClone(P.lindengarten[0].haeuser[0]); h.koerper = v.koerper[0];
    h.grundrisse = h.grundrisse.filter(g => g.geschoss.art === 'voll').slice(0, 3);
    // Die Fenster sind die eines anderen Hauses: hier zählen nur, die der Test setzt.
    for (const g of h.grundrisse) for (const q of [...g.wohnungen.flatMap(y => y.raeume), ...g.kerne.map(k => k.treppenhaus)]) q.fenster = [];
    h.grundrisse.forEach((g, i) => { g.geschoss = v.koerper[0].geschosse[i]; g.plaetze = i ? [{ nr: '1', art: 'balkon', seite: 'vorn', rechteck: { x0: 4, x1: 8, y0: 11, y1: 13 }, m2: 8 } satisfies NonNullable<typeof g.plaetze>[number]] : []; });
    return { h, v };
  };
  it('stehen unter den äusseren Ecken von Platte zu Platte bis auf den Boden', () => {
    const { h, v } = bau(); stuetzenSetzen([h], undefined, v.baufeld.grundstueck, null);
    const s = h.grundrisse.slice(1).map(g => g.plaetze![0].stuetzen!);
    expect(s.map(x => x.length)).toEqual([2, 2]);
    expect(s[0].map(q => [q.x, q.y].map(z => Math.round(z * 100) / 100))).toEqual([[4.12, 12.88], [7.88, 12.88]]);
    expect(s[0][0].unten).toBeLessThanOrEqual(0); expect(s[1][0].unten).toBeCloseTo(3, 6);
  });
  it('stehen nie vor dem Glas darunter: sie rücken unter der Platte nach innen, und wo kein Platz bleibt, kragt sie aus', () => {
    const glas = (x0: number, x1: number) => { const { h, v } = bau(), w = h.grundrisse[0].wohnungen[0], r = structuredClone(w.raeume.find(q => q.art === 'wohnen')!); r.fenster = [{ a: [x0, 11], b: [x1, 11], seite: 'vorn', flaeche: 4 }]; w.raeume = [r]; stuetzenSetzen([h], undefined, v.baufeld.grundstueck, null); return h.grundrisse[1].plaetze![0].stuetzen?.map(q => Math.round(q.x * 100) / 100); };
    expect(glas(5, 7)).toEqual([4.12, 7.88]);
    expect(glas(3.5, 4.3)).toEqual([4.42, 7.58]);
    expect(glas(3.5, 6)).toBeUndefined();
  });
  it('stehen nie auf fremdem Land: reicht das Grundstück nicht so weit, kragen die Balkone aus', () => {
    const { h, v } = bau(), eng = [[rechteckMit({ ...v.koerper[0], ring: [] }, 17, 12).ring]]; stuetzenSetzen([h], undefined, eng, null);
    expect(h.grundrisse.some(g => g.plaetze!.some(q => q.stuetzen))).toBe(false);
  });
});

describe('Axonometrie', () => {
  it('zeigt die Seite, auf der zwei Häuser gegeneinander versetzt stehen', () => {
    const v = testVariante(14, 11, 3), a = structuredClone(P.lindengarten[0].haeuser[0]); a.koerper = v.koerper[0]; a.grundrisse = [];
    const b = structuredClone(a); b.koerper = { ...v.koerper[0], laenge: 11, tiefe: 8, mitte: [a.koerper.mitte[0] + 1.5, a.koerper.mitte[1] + 5.5 + 4], geschosse: v.koerper[0].geschosse.map(g => ({ ...g, umriss: rechteckMit({ ...v.koerper[0], ring: [], mitte: [a.koerper.mitte[0] + 1.5, a.koerper.mitte[1] + 9.5] }, 11, 8).ring })) };
    expect(blickWahl({ haeuser: [a] }).name).toBe('Südwesten');
    // Das zweite Haus steht im Norden; von Osten schliessen beide bündig ab (7.0 und 1.5 + 5.5 m), auf der Westseite springt es 3 m zurück.
    expect(blickWahl({ haeuser: [a, b] }).name).toMatch(/west/);
  });
  it('zählt einen Versatz nicht, den das Haus davor verdeckt', () => {
    const v = testVariante(14, 11, 3), a = structuredClone(P.lindengarten[0].haeuser[0]); a.koerper = v.koerper[0]; a.grundrisse = [];
    // Ein kurzer Teil am Nordende, 6 m hinter der Westfassade: von Südwesten steht er ganz hinter dem Haus, von Nordwesten sieht man die Ecke.
    const mitte: [number, number] = [a.koerper.mitte[0] + 3, a.koerper.mitte[1] + 5.5 + 2.5], b = structuredClone(a); b.koerper = { ...v.koerper[0], laenge: 8, tiefe: 5, mitte, geschosse: v.koerper[0].geschosse.map(g => ({ ...g, umriss: rechteckMit({ ...v.koerper[0], ring: [], mitte }, 8, 5).ring })) };
    expect(blickWahl({ haeuser: [a, b] }).name).toBe('Nordwesten');
  });
});
