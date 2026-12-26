/**
 * Ein Haus, das man baut, und Grundrisse, durch die man gehen kann (Quartiererhaltungszonen der Stadt Zürich, 24. Dezember 2026).
 *
 * Vorher folgte der Umriss jedem Knick der Hülle (Q22: 14 Kanten am Hof, Dach in Wellen), jedes Geschoss hatte seine eigenen
 * Fensterachsen, und an Z099 galt ein Treppenhaus von 41 m² als Plan. Gemessen wird hier am Ergebnis, mit eigenen Rechnungen.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { regelnAusZh } from '@/lib/machbarkeit-daten';
import { auftragRechnen, type Ergebnis } from '@/components/architekt/plan';
import { abstandPunktStrecke, flaecheMass, type Punkt } from '@/lib/architekt/geometrie';
import { dachHoehe, zeilenAnsichten, zeilenBild, zeilenSchnittB } from '@/lib/architekt/projekt/zeile-bild';
import type { ZeilenProjekt, ZGeschoss } from '@/lib/architekt/projekt/zeile';
import type { Lage, Variante } from '@/lib/architekt/typen';
import { FAELLE_OHNE_ZIFFER } from './faelle';

type Fall = keyof typeof FAELLE_OHNE_ZIFFER;
const merk = new Map<Fall, Ergebnis>();
function rechnen(n: Fall): Ergebnis {
  if (!merk.has(n)) {
    const f = JSON.parse(readFileSync(join(__dirname, 'faelle', `${FAELLE_OHNE_ZIFFER[n]}.json`), 'utf8')) as { zone: Record<string, unknown>; lage: Lage };
    merk.set(n, auftragRechnen({ lage: f.lage, zone: regelnAusZh(f.zone), dazu: [] }));
  }
  return merk.get(n)!;
}
const varianten = (n: Fall) => rechnen(n).studie!.varianten.filter((v): v is Variante => !('grund' in v) && v.koerper.length > 0);
function projekt(n: Fall): { v: Variante; p: ZeilenProjekt } {
  const e = rechnen(n), i = e.studie!.varianten.findIndex(x => x.art === 'realistisch'), p = e.zeilen[i];
  if (!p || !('kerne' in p)) throw new Error(p && 'grund' in p ? p.grund : 'kein Projekt');
  return { v: e.studie!.varianten[i] as Variante, p };
}
const laenge = (a: Punkt, b: Punkt) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const mitte = (f: { a: Punkt; b: Punkt }): Punkt => [(f.a[0] + f.b[0]) / 2, (f.a[1] + f.b[1]) / 2];
const drin = (r: Punkt[], p: Punkt) => { let d = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < ((r[j][0] - r[i][0]) * (p[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) d = !d; return d; };
const EINFACH = ['q22', 'q02', 'q04', 'q03', 'q05', 'q10'] as const;
const GEZEICHNET = ['q22', 'q02', 'q04', 'q03', 'q05'] as const;

describe('Form: wenige gerade Fassaden statt der Hülle', () => {
  it('höchstens acht Kanten, keine unter 1.40 m, höchstens zwei verschiedene Umrisse übereinander; Q10 «Maximal» zehn und drei', () => {
    // Mit acht verschenkte Q10 «Maximal» 12 % der Hülle: über einem Zehntel sucht die Studie seit dem 25. Dezember weiter (KANTEN_REICH).
    for (const n of EINFACH) for (const v of varianten(n)) for (const k of v.koerper.filter(x => !x.hofgebaeude)) {
      const reich = n === 'q10' && v.art === 'maximal';
      const voll = k.geschosse.filter(g => g.art === 'voll');
      for (const g of voll) {
        expect(g.umriss.length, `${n} ${v.art} ${g.name}`).toBeLessThanOrEqual(reich ? 10 : 8);
        g.umriss.forEach((a, i) => expect(laenge(a, g.umriss[(i + 1) % g.umriss.length]), `${n} ${v.art} ${g.name}`).toBeGreaterThan(1.39));
      }
      expect(new Set(voll.map(g => JSON.stringify(g.umriss))).size, `${n} ${v.art}`).toBeLessThanOrEqual(reich ? 3 : 2);
    }
  }, 900_000); // Rechnet als Erster alle sechs Fälle mit Grundrissen; die übrigen Tests lesen das Ergebnis.
  it('die Hülle steht als theoretisches Mass daneben, mit dem Verlust als Zahl; im Mittel unter 5 %', () => {
    const verlust: number[] = [];
    for (const n of EINFACH) for (const v of varianten(n)) {
      if (!v.huelle) continue;
      expect(v.huelle.haus).toBeCloseTo(v.innen, 6);
      expect(v.huelle.innen).toBeGreaterThan(v.innen);
      const weg = 1 - v.innen / v.huelle.innen;
      expect(v.satz).toContain('die Hülle selbst ergäbe theoretisch');
      expect(v.satz).toContain(`${(weg * 100).toLocaleString('de-CH', { maximumFractionDigits: 1 })} % weniger`);
      verlust.push(weg);
    }
    expect(verlust.length).toBeGreaterThan(5);
    expect(verlust.reduce((s, x) => s + x, 0) / verlust.length).toBeLessThan(0.05);
  });
  it('das Dach besteht aus wenigen ebenen Flächen unter 45°, oben waagrecht', () => {
    for (const n of GEZEICHNET) {
      const { p } = projekt(n), d = p.dach!, bild = zeilenBild(p, { d: [0, 1], hoehe: 89 });
      expect(bild.flaechen.filter(f => f.art === 'dach').length, n).toBeLessThanOrEqual(12);
      // Auf einer Ebene liegt die Mitte dreier Punkte auf der Höhe ihres Mittels: gemessen quer zu jeder Traufe.
      for (const [a, b] of d.traufen) {
        const l = laenge(a, b), q = (t: number, v: number): Punkt => [a[0] + ((b[0] - a[0]) * t) / l - ((b[1] - a[1]) * v) / l, a[1] + ((b[1] - a[1]) * t) / l + ((b[0] - a[0]) * v) / l];
        for (const v of [0.4, 0.8, 1.2]) expect(dachHoehe(d, q(l / 2, v)) - d.traufe, n).toBeCloseTo(Math.min(v, d.oben - d.traufe), 2);
      }
    }
  });
});

describe('Fassade: Achsen durch alle Geschosse, Lukarnen und Balkone', () => {
  it('jedes Fenster der Vollgeschosse steht auf einer Achse des Erdgeschosses, wo die Fassade dieselbe ist', () => {
    for (const n of GEZEICHNET) {
      const { p } = projekt(n), voll = p.geschosse.filter(g => !g.geschoss.unterDach), eg = voll[0];
      // Alle Achsen der Fassade, auch wo unten eine Haustür oder ein Bad liegt: die Mitten jedes Fensters irgendeines Geschosses.
      const wohn = (g: ZGeschoss) => g.fenster.filter(f => f.whg != null && !f.tuer).map(mitte);
      for (const k of eg.kanten) {
        const auf = voll.map(g => wohn(g).filter(m => abstandPunktStrecke(m, k.a, k.b) < 0.02).map(m => laenge(k.a, m)));
        const je = [...new Set(auf.flat().map(t => Math.round(t * 20) / 20))].sort((x, y) => x - y);
        // Zwei Achsen liegen nie näher als 2 m: sonst ständen Fenster gegeneinander versetzt.
        je.forEach((t, i) => { if (i) expect(t - je[i - 1] < 0.11 || t - je[i - 1] > 2, `${n} ${je.join(' ')}`).toBe(true); });
      }
    }
  });
  it('jede gezeichnete Lukarne hat ein Fenster, je Traufe höchstens ein Drittel, keine auf der Grenze', () => {
    let zahl = 0;
    for (const n of GEZEICHNET) {
      const { v, p } = projekt(n), d = p.dach!, luk = d.lukarnen;
      zahl += luk.length;
      const fenster = p.geschosse.flatMap(g => g.fenster.filter(f => f.lukarne)).map(mitte);
      for (const l of luk) expect(fenster.some(m => laenge(m, mitte(l)) < 0.3), n).toBe(true);
      for (const [a, b] of d.traufen) expect(luk.filter(l => abstandPunktStrecke(mitte(l), a, b) < 0.05).reduce((s, l) => s + laenge(l.a, l.b), 0), n).toBeLessThanOrEqual(laenge(a, b) / 3 + 0.01);
      const grenze = v.baufeld.grenze.filter(g => g.art === 'nachbar' && g.abstand === 0), c = Math.cos(p.richtung), s = Math.sin(p.richtung);
      for (const l of luk) { const m = mitte(l), q: Punkt = [p.ursprung[0] + m[0] * c - m[1] * s, p.ursprung[1] + m[0] * s + m[1] * c]; expect(grenze.some(g => abstandPunktStrecke(q, g.a, g.b) < 0.5), n).toBe(false); }
    }
    expect(zahl).toBeGreaterThan(15);
  });
  it('Balkone: je Fassade höchstens ein Drittel, vor dem Fenster der eigenen Wohnung, und die meisten Wohnungen haben Aussenraum', () => {
    let mit = 0, alle = 0;
    for (const n of GEZEICHNET) {
      const { p } = projekt(n);
      for (const g of p.geschosse) for (const k of g.kanten) {
        const vor = g.balkone.filter(b => abstandPunktStrecke(b.umriss[0], k.a, k.b) < 0.02 && abstandPunktStrecke(b.umriss[3], k.a, k.b) < 0.02);
        expect(vor.reduce((s, b) => s + laenge(b.umriss[0], b.umriss[3]), 0), `${n} ${g.kurz}`).toBeLessThanOrEqual(laenge(k.a, k.b) / 3 + 0.01);
        for (const b of vor) expect(g.fenster.some(f => f.whg === b.whg && laenge(mitte(f), mitte({ a: b.umriss[0], b: b.umriss[3] })) < 0.05), `${n} ${g.kurz}`).toBe(true);
      }
      mit += p.wohnungen.filter(w => w.aussen).length; alle += p.wohnungen.length;
    }
    expect(mit / alle).toBeGreaterThan(0.7);
  });
});

/** Ein Raster von 10 cm über ein Geschoss: begehbar sind Räume und Türöffnungen. Welche Räume erreicht man von hier aus? */
function gehen(g: ZGeschoss, start: Punkt[]): Set<number> {
  const xs = g.aussen.map(p => p[0]), ys = g.aussen.map(p => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), S = 0.1, nx = Math.ceil((Math.max(...xs) - x0) / S), ny = Math.ceil((Math.max(...ys) - y0) / S);
  const tueren = [...g.tueren, ...g.fenster.filter(f => f.tuer).map(f => ({ a: f.a, b: f.b, wand: 0.9 }))].map(t => { const l = laenge(t.a, t.b), d: Punkt = [(t.b[0] - t.a[0]) / l, (t.b[1] - t.a[1]) / l], h = t.wand / 2 + 0.12; return ([[0, -h], [l, -h], [l, h], [0, h]] as Punkt[]).map(([u, v]): Punkt => [t.a[0] + d[0] * u - d[1] * v, t.a[1] + d[1] * u + d[0] * v]); });
  const raum = (p: Punkt) => g.raeume.findIndex(r => r.art !== 'entree' && r.art !== 'treppe' && drin(r.umriss, p));
  const P = (i: number, j: number): Punkt => [x0 + (i + 0.5) * S, y0 + (j + 0.5) * S], frei = new Map<number, number>();
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const p = P(i, j), r = raum(p); if (r >= 0 || tueren.some(t => drin(t, p))) frei.set(i * ny + j, r); }
  const da = new Set<number>(), offen = start.map(p => Math.floor((p[0] - x0) / S) * ny + Math.floor((p[1] - y0) / S)).filter(k => frei.has(k)), aus = new Set<number>();
  while (offen.length) { const k = offen.pop()!; if (da.has(k)) continue; da.add(k); if (frei.get(k)! >= 0) aus.add(frei.get(k)!); for (const m of [k - ny, k + ny, ...(k % ny ? [k - 1] : []), ...(k % ny < ny - 1 ? [k + 1] : [])]) if (frei.has(m) && !da.has(m)) offen.push(m); }
  return aus;
}

describe.each(GEZEICHNET)('Grundriss %s', n => {
  it('von der Strasse durch die Haustür in jedes Zimmer', () => {
    const { p } = projekt(n), eg = p.geschosse[0], haustuer = eg.fenster.filter(f => f.tuer);
    expect(haustuer.length).toBeGreaterThan(0);
    const unten = gehen(eg, haustuer.map(mitte).map(m => { const z = eg.raeume.find(r => r.art === 'zugang')!; const s: Punkt = [z.umriss.reduce((t, q) => t + q[0], 0) / z.umriss.length, z.umriss.reduce((t, q) => t + q[1], 0) / z.umriss.length], l = laenge(m, s); return [m[0] + ((s[0] - m[0]) * 0.3) / l, m[1] + ((s[1] - m[1]) * 0.3) / l] as Punkt; }));
    eg.raeume.forEach((r, i) => { if (!['entree', 'treppe'].includes(r.art)) expect(unten.has(i), `EG ${r.name}`).toBe(true); });
    for (const g of p.geschosse.slice(1)) {
      // Weiter oben kommt man auf dem Podest an, in der Galerie auf ihrer Treppe.
      const an = g.galerie ? g.raeume.filter(r => r.name === 'Galerie').map(r => { const t = g.raeume.find(x => x.art === 'treppe' && x.whg === r.whg)!; return [t.umriss.reduce((s, q) => s + q[0], 0) / t.umriss.length, t.umriss.reduce((s, q) => s + q[1], 0) / t.umriss.length] as Punkt; }) : p.kerne.map(k => k.mitte);
      const da = gehen(g, an);
      g.raeume.forEach((r, i) => { if (!['entree', 'treppe'].includes(r.art) && r.name !== 'Estrich') expect(da.has(i), `${g.kurz} ${r.name}`).toBe(true); });
    }
  });
  it('Treppenhaus höchstens 27 m² und ein Fünftel, kein Hohlraum, die Wohnungstür in die Diele, kurze Gänge', () => {
    const { p } = projekt(n);
    const anteile: number[] = [];
    for (const g of p.geschosse) {
      expect(g.raeume.filter(r => r.name === 'Hohlraum' && r.m2 > 1), g.kurz).toEqual([]);
      if (g.galerie) continue;
      if (!g.geschoss.unterDach) { const m = g.raeume.filter(r => r.art === 'treppenhaus' || r.art === 'lift').reduce((s, r) => s + r.m2, 0); expect(m / p.kerne.length).toBeLessThanOrEqual(27.05); expect(m / flaecheMass([[g.innen]])).toBeLessThanOrEqual(0.201); }
      expect(g.raeume.some(r => r.art === 'entree'), `${g.kurz}: Tür mitten ins Wohnen`).toBe(false);
      g.wohnungen.forEach((_, i) => { const rs = g.raeume.filter(r => r.whg === i && r.art !== 'treppe'), d = rs.filter(r => r.art === 'diele').reduce((s, r) => s + r.m2, 0); expect(d, `${g.kurz} ohne Diele`).toBeGreaterThan(1); anteile.push(d / rs.reduce((s, r) => s + r.m2, 0)); });
    }
    expect(anteile.reduce((s, x) => s + x, 0) / anteile.length).toBeLessThan(0.11);
    expect(Math.max(...anteile)).toBeLessThan(0.2);
  });
  it('kein Geschoss ist schwarz, und der Schnitt B–B hat neben dem Zwischenpodest keine zweite Decke', () => {
    const { p } = projekt(n), s = zeilenSchnittB(p);
    for (const g of p.geschosse) expect(g.raeume.length, g.kurz).toBeGreaterThan(0);
    const kasten = s.schwarz.map(r => ({ x0: Math.min(...r.map(q => q[0])), x1: Math.max(...r.map(q => q[0])), z0: Math.min(...r.map(q => -q[1])), z1: Math.max(...r.map(q => -q[1])) }));
    // Über dem Lauf (x von 0.5 bis 1.0 m hinter der Fassade) liegt auf Geschosshöhe keine Decke, solange die Treppe weitergeht.
    const mitKern = p.geschosse.filter(g => !g.galerie);
    for (const g of mitKern.slice(1, -1)) expect(kasten.some(k => k.x0 < 0.5 && k.x1 > 1 && Math.abs(k.z1 - g.geschoss.von) < 0.01), g.kurz).toBe(false);
    expect(zeilenAnsichten(p).length).toBeGreaterThanOrEqual(2);
  });
});
