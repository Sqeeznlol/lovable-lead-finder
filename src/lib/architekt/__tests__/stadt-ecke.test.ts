/**
 * Geschlossene Dächer, Grundrisse an der Strassenecke und ein Aussenraum für die Wohnungen (Quartiererhaltungszonen der Stadt
 * Zürich, 25. Dezember 2026).
 *
 * Die Gegenprüfung an 30 zufälligen Parzellen sah durch offene Dächer hindurch (Q23, Q06), fand an der Hälfte der Häuser keinen
 * Grundriss, vor allem an der Strassenecke, und eine Haustür im spitzen Zwickel neben der Brandmauer (Q24). Gemessen wird am
 * Ergebnis, mit eigenen Rechnungen.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { auftragRechnen, type Ergebnis } from '@/components/architekt/plan';
import { regelnAusZh } from '@/lib/machbarkeit-daten';
import { dachFlaechen, dachHoeheAn, dachOffen, dachWaende, teileVon } from '@/lib/architekt/form-q';
import { abstandPunktStrecke, flaecheMass, gemeinsam, type Punkt } from '@/lib/architekt/geometrie';
import type { Lage, Variante } from '@/lib/architekt/typen';
import { wohnungUmGang } from '@/lib/architekt/projekt/zeile-ecke';
import { malFolge, schraegblick, zeilenAnsichten, zeilenBild, zeilenSchnittB } from '@/lib/architekt/projekt/zeile-bild';
import type { ZeilenProjekt } from '@/lib/architekt/projekt/zeile';
import { FAELLE_ECKE } from './faelle';

type Fall = keyof typeof FAELLE_ECKE;
const merk = new Map<Fall, Ergebnis>();
function projekt(n: Fall): { v: Variante; p: ZeilenProjekt } {
  if (!merk.has(n)) {
    const f = JSON.parse(readFileSync(join(__dirname, 'faelle', `${FAELLE_ECKE[n]}.json`), 'utf8')) as { zone: Record<string, unknown>; lage: Lage };
    merk.set(n, auftragRechnen({ lage: f.lage, zone: regelnAusZh(f.zone), dazu: [], nur: 'realistisch' }));
  }
  const e = merk.get(n)!, i = e.studie!.varianten.findIndex(x => x.art === 'realistisch'), p = e.zeilen[i];
  if (!p || !('kerne' in p)) throw new Error(p && 'grund' in p ? p.grund : 'kein Projekt');
  return { v: e.studie!.varianten[i] as Variante, p };
}
const drin = (r: Punkt[], p: Punkt) => { let d = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < ((r[j][0] - r[i][0]) * (p[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) d = !d; return d; };
const rahmen = (r: Punkt[]) => [Math.min(...r.map(p => p[0])), Math.min(...r.map(p => p[1])), Math.max(...r.map(p => p[0])), Math.max(...r.map(p => p[1]))];
const mitte = (f: { a: Punkt; b: Punkt }): Punkt => [(f.a[0] + f.b[0]) / 2, (f.a[1] + f.b[1]) / 2];

interface Dach { nr: string; umriss: Punkt[]; traufen: [Punkt, Punkt][]; traufe: number; oben: number }
/** Alle gerechneten Schrägdächer der 84 Prüfparzellen (bis zu drei Varianten), um ihre erste Ecke verschoben. */
const DAECHER = JSON.parse(readFileSync(join(__dirname, 'faelle', 'stadt-daecher.json'), 'utf8')) as Dach[];

describe('Dach: überall geschlossen', () => {
  it('an allen Dächern der 84 Prüfparzellen deckt es den Umriss, und zwischen zwei Höhen steht eine Wand', () => {
    expect(new Set(DAECHER.map(d => d.nr)).size).toBeGreaterThan(70);
    let mitWand = 0;
    for (const d of DAECHER) {
      const teile = teileVon(d), h = d.oben - d.traufe, f = dachFlaechen(teile, h), waende = dachWaende(teile, h);
      const gedeckt = f.schraeg.reduce((s, x) => s + flaecheMass([[x.ring, ...(x.loecher ?? [])]]), 0) + f.oben.reduce((s, x) => s + flaecheMass([[x]]), 0);
      expect(Math.abs(gedeckt - flaecheMass([[d.umriss]])), `${d.nr}: Fläche`).toBeLessThan(0.3);
      if (waende.length) mitWand++;
      // Eigenes Raster von 25 cm: springt die Höhe zwischen zwei Nachbarpunkten, liegt dazwischen eine Wand, die den Sprung füllt.
      const [x0, y0, x1, y1] = rahmen(d.umriss), S = 0.25;
      for (let x = x0 + 0.13; x < x1; x += S) for (let y = y0 + 0.13; y < y1; y += S) {
        if (!drin(d.umriss, [x, y])) continue;
        const z = dachHoeheAn(d, [x, y]);
        for (const q of [[x + S, y], [x, y + S]] as Punkt[]) {
          if (!drin(d.umriss, q) || Math.abs(dachHoeheAn(d, q) - z) < 0.6) continue;
          const m = mitte({ a: [x, y], b: q });
          expect(waende.some(w => abstandPunktStrecke(m, w.a, w.b) < 0.2 && Math.max(w.oben[0] - w.unten[0], w.oben[1] - w.unten[1]) > 0.3), `${d.nr}: Stufe ohne Wand bei ${m.map(t => t.toFixed(1))}`).toBe(true);
        }
      }
      expect(dachOffen(d), d.nr).toBeLessThan(0.05);
    }
    expect(mitWand).toBeGreaterThan(15);
  });
  it('in keiner Ansicht sieht man durch das Haus: hinter jedem Punkt unter dem Dach liegt eine gezeichnete Fläche', () => {
    for (const n of ['q23', 'q06', 'q09'] as const) {
      const { p } = projekt(n), d = p.dach!;
      for (const { titel, blick } of zeilenAnsichten(p)) {
        const bild = zeilenBild(p, blick), eigen = bild.flaechen.filter(f => !f.offen && !f.art.startsWith('nachbar') && f.art !== 'grund').map(f => f.punkte);
        // Der höchste Dachpunkt auf jedem Sehstrahl, aus der Rechnung und nicht aus dem Bild.
        const l = Math.hypot(blick.d[0], blick.d[1]), e: Punkt = [blick.d[0] / l, blick.d[1] / l], r: Punkt = [e[1], -e[0]], q = d.umriss.map(x => [x[0] * r[0] + x[1] * r[1], x[0] * e[0] + x[1] * e[1]] as Punkt), [u0, v0, u1, v1] = rahmen(q);
        for (let u = u0 + 0.4; u < u1 - 0.3; u += 0.5) {
          let hoch = 0;
          for (let v = v0; v <= v1; v += 0.2) { const x: Punkt = [u * r[0] + v * e[0], u * r[1] + v * e[1]]; if (drin(d.umriss, x)) hoch = Math.max(hoch, dachHoeheAn(d, x)); }
          for (let z = d.fuss + 0.2; z < hoch - 0.25; z += 0.4) expect(eigen.some(x => drin(x, [u, -z])), `${n} ${titel}: Loch bei ${u.toFixed(1)} / ${z.toFixed(1)}`).toBe(true);
        }
      }
    }
  }, 180_000);
  it('gemalt wird von hinten nach vorn, auch wo die Mitte einer langen Fläche näher liegt', () => {
    // Blick nach oben (v): die lange Fläche liegt überall hinter der kurzen Wand, ihre Mitte aber nicht hinter deren Mitte.
    const lang: Punkt[] = [[0, 0.5], [10, 0.5], [10, 9], [0, 9]], wand: Punkt[] = [[8, 0.4], [9.5, 0.4]], fern: Punkt[] = [[0, 12], [10, 12]];
    expect(malFolge([wand, lang, fern], [0, 1], [1, 0])).toEqual([2, 1, 0]);
  });
});

describe('Grundriss an der Strassenecke', () => {
  it('eine Wohnung im Winkel: Diele am Podest, alle Räume an ihr, das Wohnen an der Ecke mit Fenstern nach zwei Seiten', () => {
    const licht = [1.5, 4.5, 7.5, 10.5].map(x => ({ p: [x, 0] as Punkt, n: [0, -1] as Punkt, m2: 2.55, nord: false, halb: 0.83 })).concat([1.5, 4.5, 7.5].map(y => ({ p: [12, y] as Punkt, n: [1, 0] as Punkt, m2: 2.55, nord: false, halb: 0.83 })));
    const w = wohnungUmGang({ ring: [[0, 0], [12, 0], [12, 9], [4.6, 9], [4.6, 5], [0, 5]], tuer: [[[4.6, 8], [4.6, 5]]], licht, dach: false, fassade: m => m[1] < 0.05 || m[0] > 11.95 }, 300, { rest: 1000 })!;
    expect(w.raeume.reduce((s, r) => s + r.m2, 0)).toBeGreaterThan(78);
    const wohnen = w.raeume.find(r => r.art === 'wohnen')!;
    expect(new Set(licht.filter(l => drin(wohnen.umriss, [l.p[0] - l.n[0] * 0.2, l.p[1] - l.n[1] * 0.2])).map(l => l.n.join())).size).toBe(2);
    expect(w.raeume.some(r => r.art === 'bad')).toBe(true);
    // Dieselbe Frage gibt dieselbe Antwort: gesucht wird mit festen Zufallszahlen.
    expect(wohnungUmGang({ ring: [[0, 0], [12, 0], [12, 9], [4.6, 9], [4.6, 5], [0, 5]], tuer: [[[4.6, 8], [4.6, 5]]], licht, dach: false, fassade: m => m[1] < 0.05 || m[0] > 11.95 }, 300, { rest: 1000 })).toEqual(w);
  });
  it('Q18 und Q09 haben einen Grundriss, der alle Regeln hält und mindestens 85 % der gerechneten Fläche zeigt', () => {
    for (const n of ['q18', 'q09'] as const) {
      const { p } = projekt(n);
      expect(p.befunde.filter(b => b.hart && !b.ok), n).toEqual([]);
      expect(p.hnf / p.hnfGerechnet, n).toBeGreaterThan(0.85);
      // Mindestens ein Wohnen je Haus schaut nach zwei Seiten: der Raum an der Hausecke.
      const ecken = p.geschosse.flatMap(g => g.raeume.filter(r => r.art === 'wohnen').map(r => new Set(g.fenster.filter(f => f.whg === r.whg && !f.dach && drin(r.umriss, [mitte(f)[0] + ((f.a[1] - f.b[1]) / Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1])) * (f.innen ? 0.4 : 0.6), mitte(f)[1] + ((f.b[0] - f.a[0]) / Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1])) * (f.innen ? 0.4 : 0.6)])).map(f => Math.round(Math.atan2(f.b[1] - f.a[1], f.b[0] - f.a[0]) / 0.8))).size));
      expect(Math.max(...ecken), n).toBeGreaterThan(1);
    }
  }, 180_000);
  it('kein Raum reicht über die Innenkante der Aussenwand hinaus oder in einen anderen Raum', () => {
    // Q23, 25. Dezember: das Wohnen lief als Sehne über die Kerbe, die Wand fehlte im Plan, und 2.2 m² im Freien zählten mit.
    for (const n of Object.keys(FAELLE_ECKE) as Fall[]) for (const g of projekt(n).p.geschosse) {
      const rs = g.raeume.filter(r => r.art !== 'entree' && r.art !== 'treppe');
      for (const r of rs) {
        expect(flaecheMass([[r.umriss]]) - flaecheMass(gemeinsam([[r.umriss]], [[g.innen]])), `${n} ${g.kurz} ${r.name}`).toBeLessThan(0.05);
        for (const x of rs) if (x !== r) expect(flaecheMass(gemeinsam([[r.umriss]], [[x.umriss]])), `${n} ${g.kurz} ${r.name} und ${x.name}`).toBeLessThan(0.05);
      }
    }
  }, 180_000);
  it('die Haustür liegt nie im spitzen Zwickel (Q24)', () => {
    for (const n of ['q24', 'q23', 'q18'] as const) {
      const { p } = projekt(n), r = p.geschosse[0].aussen;
      for (const f of p.geschosse[0].fenster.filter(x => x.tuer)) r.forEach((q, i) => {
        const a = r[(i + r.length - 1) % r.length], b = r[(i + 1) % r.length], w = Math.acos(((a[0] - q[0]) * (b[0] - q[0]) + (a[1] - q[1]) * (b[1] - q[1])) / (Math.hypot(a[0] - q[0], a[1] - q[1]) * Math.hypot(b[0] - q[0], b[1] - q[1])));
        if (w < 1.05) expect(Math.hypot(mitte(f)[0] - q[0], mitte(f)[1] - q[1]), n).toBeGreaterThan(2);
      });
    }
  }, 180_000);
});

describe('Aussenraum', () => {
  it('mindestens vier Fünftel der Wohnungen haben einen, immer am Wohnen; Lukarnen und Einschnitte zusammen höchstens ein Drittel der Traufe', () => {
    let mit = 0, alle = 0, nischen = 0;
    for (const n of ['q23', 'q06', 'q09', 'q18'] as const) {
      const { p } = projekt(n);
      mit += p.wohnungen.filter(w => w.aussen).length; alle += p.wohnungen.length;
      for (const g of p.geschosse) for (const x of [...g.balkone.map(b => ({ whg: b.whg, m: mitte({ a: b.umriss[0], b: b.umriss[3] }), d: [b.umriss[0][0] - b.umriss[1][0], b.umriss[0][1] - b.umriss[1][1]] as Punkt, tief: 0 })), ...(g.nischen ?? []).map(b => ({ whg: b.whg, m: mitte(b), d: [b.a[1] - b.b[1], b.b[0] - b.a[0]] as Punkt, tief: b.tief }))]) {
        const l = Math.hypot(x.d[0], x.d[1]), innen: Punkt = [x.m[0] + (x.d[0] / l) * (x.tief + 0.7), x.m[1] + (x.d[1] / l) * (x.tief + 0.7)];
        expect(g.raeume.find(r => r.whg === x.whg && drin(r.umriss, innen))?.art, `${n} ${g.kurz}`).toBe('wohnen');
        if (x.tief) nischen++;
      }
      // Eine Loggia und ein Dacheinschnitt liegen im Freien: kein Raum darf sie mitzählen.
      for (const g of p.geschosse) for (const x of g.nischen ?? []) { const m: Punkt = [(x.umriss[0][0] + x.umriss[2][0]) / 2, (x.umriss[0][1] + x.umriss[2][1]) / 2]; expect(g.raeume.some(r => drin(r.umriss, m)), `${n} ${g.kurz}`).toBe(false); }
      // Dacheinschnitte nur im ersten Dachgeschoss (Art. 24d Abs. 2 BZO).
      expect(p.geschosse.filter(g => g.kurz !== '1. DG').some(g => g.nischen?.some(x => x.art === 'einschnitt')), n).toBe(false);
      for (const [a, b] of p.dach!.traufen) expect([...p.dach!.lukarnen, ...(p.dach!.einschnitte ?? [])].filter(l => abstandPunktStrecke(mitte(l), a, b) < 0.05).reduce((s, l) => s + Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]), 0), n).toBeLessThanOrEqual(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3 + 0.01);
    }
    expect(nischen).toBeGreaterThan(3);
    expect(mit / alle).toBeGreaterThan(0.8);
  }, 180_000);
  it('Bilder und Schnitt lassen sich an jedem Fall zeichnen', () => {
    for (const n of Object.keys(FAELLE_ECKE) as Fall[]) { const { p } = projekt(n); expect(zeilenBild(p, schraegblick(p, 'hof')).flaechen.length, n).toBeGreaterThan(40); expect(zeilenSchnittB(p).schwarz.length, n).toBeGreaterThan(5); }
  }, 180_000);
});
