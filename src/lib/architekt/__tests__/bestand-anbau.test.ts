/**
 * Bestand mit Anbau an der Bergstrasse 12, Stäfa (24. Dezember 2026). Vergleich mit dem Vorprojekt eines Architekten
 * («Variante Kernzone», 1:200): Bestand 3 × 85 m² HNF, Anbau EG 130, 1. und 2. OG je 135, Dach 90 m² HNF, zusammen
 * rund 10 Wohnungen. Das Vorprojekt ist ein Plausibilitätsband, kein Sollwert: es legt drei Geschosse in den Anbau,
 * die Grundmasse (Art. 3 Abs. 3) nennen zwei Vollgeschosse und ein Dachgeschoss.
 *
 * Stand nach der Abnahme vom 24. Dezember: Bestand 251 m² in 3 Wohnungen, 5.50 m davor im Osten ein Anbau von
 * 12.3 × 10.4 m mit 254 m² in 4 gezeichneten Wohnungen, zusammen 505 m² in 7. Vorher 517 m²: Fläche × 0.77 auf
 * 12.0 × 11.8 m, mit dem grossen Grundabstand auf der falschen Seite (Art. 5 Abs. 1 legt ihn an die von der Strasse
 * abgekehrte Seite; dort stand der Anbau 3.52 statt 5 m von der Grenze).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { regelnAusZh } from '@/lib/machbarkeit-daten';
import { baurecht } from '@/lib/architekt/baurecht';
import { baufeld } from '@/lib/architekt/baufeld';
import { abstandStrecken, enthaelt, type Punkt } from '@/lib/architekt/geometrie';
import { TREPPE, treppeInFuge } from '@/lib/architekt/fuge-treppe';
import { FASSADE } from '@/lib/architekt/ortsmodell';
import { abstaende, schnittLinie, zugang } from '@/lib/architekt/anbau-lage';
import type { GelaendeRaster } from '@/lib/architekt/gelaende-raster';
import { belichtungBestand, bestandMitAnbau, bestandsDach, grosseSeite, bestandMitAnbauFuer, bestandUmriss, HNF_FAKTOR, LICHTWINKEL } from '@/lib/architekt/bestand-anbau';
import { kernzoneLesen } from '@/lib/architekt/schutz';
import { umgebungMessen, type UmgebungRoh } from '@/lib/architekt/umgebung';
import { hausformAusUmgebung } from '@/lib/architekt/projekt/hausform';
import type { Lage } from '@/lib/architekt/typen';

const f = JSON.parse(readFileSync(join(__dirname, 'faelle', 'staefa-bergstrasse-12.json'), 'utf8')) as { zone: Record<string, unknown>; lage: Lage };
const roh = JSON.parse(readFileSync(join(__dirname, 'umgebung', 'staefa.json'), 'utf8')) as UmgebungRoh;
const recht = baurecht(regelnAusZh(f.zone), 'ZH');
const kern = kernzoneLesen(recht, f.lage);
const u = umgebungMessen(roh, [76957]);
const form = hausformAusUmgebung(u, true);
const haus = bestandUmriss(f.lage.parzelle.umriss, f.lage.boden.filter(b => b.art === 'gebaeude').map(b => b.umriss));
const ring = haus[0][0];
// Das Feld des Anbaus: grosser Grundabstand (5 m) vor der Fassade, die von der Strasse abgekehrt ist (337.9°, Art. 5 Abs. 1).
const feld = baufeld(f.lage, recht, { haus: { richtung: (67.884 * Math.PI) / 180, laenge: 12, tiefe: 12, hoehe: 7.5, hauptseite: (337.884 * Math.PI) / 180 } });
// Wie auf der Seite: mit den gemessenen Gebäuden (Studie.tsx, umgebung-am-ort.ts).
const gel = JSON.parse(readFileSync(join(__dirname, 'umgebung', 'staefa-gelaende.json'), 'utf8')) as GelaendeRaster;
const e = bestandMitAnbauFuer(recht, f.lage, kern, form.neigung!, u, roh.gebaeude, [], gel)!;

describe('Bergstrasse 12: Bestand mit Anbau', () => {
  it('Dach aus der Umgebung: Satteldach wie die Mehrheit der Nachbarn', () => {
    expect(form.dach).toBe('sattel');
    expect(form.satz).toMatch(/Dach wie 14 von 34 Nachbarn mit klarer Dachform/);
  });
  it('Bestand: 3 Geschosse, rund 85 m² HNF je Geschoss wie im Vorprojekt', () => {
    expect(e.bestand.geschosse).toBe(3);
    expect(e.bestand.hnf / 3).toBeGreaterThan(75);
    expect(e.bestand.hnf / 3).toBeLessThan(95);
  });
  it('Anbau und Summe im Band des Vorprojekts (Anbau 490 m² in 3 Geschossen und Dach; hier 2 VG und DG)', () => {
        // Je Vollgeschoss 60 bis 150 % der 135 m² des Vorprojekts.
    expect(e.anbau.hnfVoll / 2).toBeGreaterThan(0.6 * 135);
    expect(e.anbau.hnfVoll / 2).toBeLessThan(1.5 * 135);
    // Zusammen 60 bis 120 % der 745 m² des Vorprojekts (255 + 130 + 2 × 135 + 90), Wohnungen 6 bis 11.
    expect(e.hnf).toBeGreaterThan(0.6 * 745);
    expect(e.hnf).toBeLessThan(1.2 * 745);
    expect(e.wohnungen).toBeGreaterThanOrEqual(6);
    expect(e.wohnungen).toBeLessThanOrEqual(11);
    expect(e.annahmen[0]).toMatch(/nicht ausdrücklich/);
  });
  const strecken = (r: Punkt[]) => r.map((p, i) => [p, r[(i + 1) % r.length]] as const);
  const abstand = (a: Punkt[], b: Punkt[]) => Math.min(...strecken(a).flatMap(([p, q]) => strecken(b).map(([r, s]) => abstandStrecken(p, q, r, s))));
  it('der Anbau berührt den Bestand nur über das Treppenhaus, und das nimmt genau eine Fensterachse', () => {
    const fl = e.anbau.teile.filter(t => t.art === 'fluegel'), th = e.anbau.teile.filter(t => t.art === 'treppenhaus');
    expect(fl).toHaveLength(1);
    expect(th).toHaveLength(2);
    expect(abstand(fl[0].ring, ring as Punkt[])).toBeGreaterThan(5.4);
    // Der hohe Teil steht am Haus, der niedrige am Anbau.
    expect(abstand(th[0].ring, ring as Punkt[])).toBeLessThan(0.1);
    expect(abstand(th[1].ring, ring as Punkt[])).toBeGreaterThan(4);
    expect(abstand(th[1].ring, fl[0].ring)).toBeLessThan(1e-6);
    expect(th[0].tiefe).toBeCloseTo(2.9, 6);
    for (const t of e.anbau.teile) for (const p of t.ring) expect(enthaelt(feld.flaeche, p) || abstand([p, p], ring as Punkt[]) < 0.1).toBe(true);
    // Seine Dächer bleiben unter beiden Traufen.
    expect(th[0].traufe!).toBeLessThanOrEqual(e.bestand.geschossH * 3 + 1e-9);
    expect(th[1].traufe!).toBeLessThan(e.anbau.traufe);
  });
  it('grosser Grundabstand vor der rückwärtigen Seite (Art. 5 Abs. 1): 5 m im Osten, sonst 3.5 m', () => {
    const g = grosseSeite(recht, f.lage, ring as Punkt[], 67.884);
    expect((g.seite * 180) / Math.PI % 360).toBeCloseTo(337.884, 2);
    // Ohne Strasse gälte Abs. 2: die südlichste Fassade.
    expect((grosseSeite(recht, { boden: [] }, ring as Punkt[], 67.884).seite * 180) / Math.PI).toBeCloseTo(247.884, 2);
    const p = f.lage.parzelle.umriss[0][0] as Punkt[], a = abstaende(e, e.baufeld!);
    expect(a.map(x => [x.seite, x.soll])).toEqual([['anfang', 3.5], ['ende', 3.5], ['garten', 5]]);
    for (const x of a) expect(x.mass).toBeGreaterThanOrEqual(x.soll - 1e-6);
    // Von Hand: die Gartenfassade gegen die rückwärtige Grenze, das Stück zwischen den zwei östlichsten Ecken.
    const ost = strecken(p).filter(([q, z]) => Math.min(q[0], z[0]) > 2697123 + 20);
    expect(ost.length).toBeGreaterThan(0);
    const plan = e.anbau.plan!, garten: [Punkt, Punkt] = [plan.welt(0, plan.T), plan.welt(plan.L, plan.T)];
    expect(a[2].mass).toBeCloseTo(Math.min(...ost.map(([q, z]) => abstandStrecken(garten[0], garten[1], q, z))), 6);
    expect(e.annahmen.join(' ')).toMatch(/5\.0 m grosser Grundabstand vor seiner Fassade gegen Osten/);
  });
  it('Lageplan: der Weg führt von der Strasse um das Haus zur Haustür, der Schnitt A–A trifft Bestand, Treppe und Anbau', () => {
    const w = zugang(e, e.baufeld!, ring as Punkt[])!;
    expect(w.length).toBeGreaterThanOrEqual(3);
    for (const [a, b] of w.slice(1).map((q, i) => [w[i], q] as const)) for (let k = 0.05; k < 1; k += 0.05) {
      const q: Punkt = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
      for (const h of [ring as Punkt[], ...e.anbau.teile.map(t => t.ring)]) expect(enthaelt([[h]], q)).toBe(false);
      expect(enthaelt(e.baufeld!.grundstueck, q)).toBe(true);
    }
    const s = schnittLinie(e, e.baufeld!.grundstueck, ring as Punkt[])!, plan = e.anbau.plan!;
    for (const [t, r] of [[-5, ring as Punkt[]], [2, e.anbau.teile[1].ring], [5.5 + plan.T / 2, e.anbau.teile[0].ring]] as [number, Punkt[]][]) expect(enthaelt([[r]], s.bei(t))).toBe(true);
    // Er geht durch eine Wohnungstür und durch die innere Treppe.
    expect(plan.tueren.some(t => t.haupt && Math.abs(t.bei - s.x) < 0.1)).toBe(true);
    expect(plan.treppen.some(t => s.x > t.r.x0 && s.x < t.r.x1)).toBe(true);
  });
  it('Dachraum des Bestands: 10.89 × 5.25 m ab 1.50 m Höhe, 44 m² HNF; ein flaches Dach gibt nichts her', () => {
    // Von Hand: tan = 4.0 / 5.0 = 0.80; 1.90 / 0.80 = 2.37 m je Seite, 10.0 − 4.75 = 5.25 m; 2.30 m auf 3.25 m (62 %).
    expect(e.dachBestand).toBe(44);
    expect(bestandsDach({ laenge: 10.9, tiefe: 10, hoehe: 2.5 })).toBe(0);
    expect(e.satz).toMatch(/nicht mitgezählt/);
  });
  it('Belichtung: 11 von 12 Achsen je Geschoss frei, unter 45°, Fensterfläche über einem Zehntel, nichts abgezogen', () => {
    const l = e.belichtung!;
    expect([l.achsen, l.frei, l.eingang, l.verstellt]).toEqual([12, 11, 1, 0]);
    expect(l.winkel!).toBeLessThanOrEqual(LICHTWINKEL);
    // Von Hand: Traufe des Anbaus über ±0.00, Brüstung 1.10 m, 5.50 m davor; der Kniestock hebt sie auf 6.36 m: 43.8°.
    expect(l.winkel!).toBeCloseTo((Math.atan2(e.anbau.traufe - 1.1, 5.5) * 180) / Math.PI, 1);
    expect(l.winkel!).toBeCloseTo(43.8, 0);
    expect(l.fensterM2).toBeCloseTo(11 * 1.3, 6);
    expect(l.fensterM2).toBeGreaterThan(l.noetigM2);
    expect(l.abzug).toBe(0);
    expect(e.annahmen.join(' ')).toMatch(/je Geschoss bleiben 11 von 12 Achsen frei/);
  });
  it('steht ein Flügel am Giebel (wie bis zum 24. Dezember), gehen die Räume dahinter ab', () => {
    // Haus 10.84 × 10 m um null; Flügel 6 m tief vor zwei Dritteln des Südgiebels (y = −5.42), ohne Abstand.
    const fassaden = [
      { mitte: [5, 0], n: [1, 0], e: [0, 1], breite: 10.84, tiefe: 10 }, { mitte: [0, 5.42], n: [0, 1], e: [-1, 0], breite: 10, tiefe: 10.84 },
      { mitte: [-5, 0], n: [-1, 0], e: [0, -1], breite: 10.84, tiefe: 10 }, { mitte: [0, -5.42], n: [0, -1], e: [1, 0], breite: 10, tiefe: 10.84 },
    ] as { mitte: Punkt; n: Punkt; e: Punkt; breite: number; tiefe: number }[];
    const fluegel = { ring: [[-1, -5.42], [9, -5.42], [9, -11.42], [-1, -11.42]] as Punkt[], traufe: 6.2 };
    const l = belichtungBestand({ fassaden, geschosse: 3, geschossH: 7.37 / 3, hnfJeGeschoss: 83.5, hindernisse: [fluegel] });
    expect(l.verstellt).toBe(2);
    expect(l.abstand).toBe(0);
    // Der Eckraum behält sein Fenster um die Ecke, der mittlere (3.33 × 3.61 m) keines, in den zwei unteren Geschossen:
    // im dritten liegt die Brüstung (5.81 m) nur 0.39 m unter der Traufe, der Abstand null verstellt auch dort.
    expect(l.abzug).toBe(Math.round(3 * (10 / 3) * (10.84 / 3) * HNF_FAKTOR));
  });
  it('Treppe: jeder Boden beider Häuser liegt an einem Podest, jeder Lauf steigt höchstens 18 cm, 2.10 m licht', () => {
    const t = e.treppe!;
    const hB = e.bestand.geschossH;
    expect(e.bestand.gemessen).toBe(true);
    expect(hB).toBeCloseTo((428.58 - 421.21) / 3, 6);
    const boeden = (an: string) => t.podeste.filter(p => p.an === an && p.geschoss != null).map(p => p.z);
    expect(boeden('bestand')).toEqual([0, hB, 2 * hB]);
    expect(boeden('anbau')).toHaveLength(2);
    boeden('anbau').forEach((z, i) => expect(z).toBeCloseTo(0.3 + i * 2.75, 9));
    for (const [i, l] of t.laeufe.entries()) {
      // Von einem Haus zum anderen, von Podest zu Podest, die Bahnen im Wechsel.
      expect(t.podeste[i].an).not.toBe(t.podeste[i + 1].an);
      expect([l.von, l.bis]).toEqual([t.podeste[i].z, t.podeste[i + 1].z]);
      expect(l.bahn).toBe(i % 2);
      expect(l.steigungen * l.steigung).toBeCloseTo(l.bis - l.von, 9);
      expect(l.steigung).toBeLessThanOrEqual(0.18);
      expect(Math.abs(l.x1 - l.x0)).toBeCloseTo((l.steigungen - 1) * TREPPE.auftritt, 9);
      for (const x of [l.x0, l.x1]) { expect(x).toBeGreaterThanOrEqual(TREPPE.podest - 1e-9); expect(x).toBeLessThanOrEqual(t.laenge - TREPPE.podest + 1e-9); }
    }
    expect(t.kopf).toBeGreaterThanOrEqual(2.1);
    // Die Haustür (1.10 m, in der Mitte des hohen Teils) steht vor dem ersten Lauf.
    expect(t.dach.stufe / 2 + FASSADE.tuerB / 2).toBeLessThan(t.laeufe[0].x0);
  });
  it('Treppe mit zwei Böden desselben Hauses nacheinander: Podest auf halber Höhe am anderen; zu niedrig: keine', () => {
    const t = treppeInFuge({ bestand: [0, 2.9, 5.8], anbau: [0.4], traufe: { bestand: 8.7, anbau: 8.7 } })!;
    expect(t.podeste.map(p => p.an)).toEqual(['bestand', 'anbau', 'bestand', 'anbau', 'bestand']);
    expect(t.podeste[3]).toMatchObject({ geschoss: null, z: 4.35 });
    expect(treppeInFuge({ bestand: [0, 2, 4], anbau: [0.4, 3.3], traufe: { bestand: 6, anbau: 6.2 } })).toBeNull();
  });
  it('Grundmasse Art. 3 Abs. 3: Baumasse unter der Ziffer, First nicht über dem Bestand', () => {
    expect(e.anbau.baumasse).toBeLessThanOrEqual(e.anbau.baumasseZulaessig!);
    const tan = Math.tan((form.neigung! * Math.PI) / 180);
    for (const t of e.anbau.teile.filter(x => x.art === 'fluegel')) expect(e.anbau.traufe + (tan * t.tiefe) / 2).toBeLessThanOrEqual(e.anbau.firstMax + 1e-9);
  });
  it('gegen das Vorprojekt (745 m² HNF, 10 Wohnungen): 68 % der Fläche, 7 Wohnungen: ein Geschoss weniger im Anbau', () => {
    expect(e.hnf).toBe(e.bestand.hnf + e.anbau.hnf);
    expect(e.hnf / 745).toBeCloseTo(0.68, 2);
    expect(e.wohnungen).toBe(7);
    expect(e.satz).toMatch(/im Osten steht 5\.50 m davor ein Anbau/);
    expect(e.satz).toMatch(/dazwischen nur das Treppenhaus/);
  });
});
