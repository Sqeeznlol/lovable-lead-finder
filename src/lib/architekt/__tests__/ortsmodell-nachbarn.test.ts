/**
 * Nachbarn mit Höhe und Dachform (24. Dezember 2026, Auftrag: «Nachbarn mit Höhe und Dachform auf der Seite»).
 * Vorher zeichnete das Ortsmodell jedes gemessene Haus mit First als Satteldach von DACH_MIN bis DACH_MAX: ein
 * Flachdach mit Aufbau wurde ein flaches Satteldach, ein Haus mit Schleppdach (Stäfa, EGID 76960: Traufe 2.0 m,
 * First 13.7 m) ein Dach von 68°. Geprüft an der Messung von Stäfa (staefa.json, tools/umgebung_messen.py).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { regelnAusZh } from '@/lib/machbarkeit-daten';
import { baurecht } from '@/lib/architekt/baurecht';
import { bestandMitAnbauFuer } from '@/lib/architekt/bestand-anbau';
import { kernzoneLesen } from '@/lib/architekt/schutz';
import { gemessenerKoerper, NEIGUNG_TOLERANZ, ortsmodell, ortsmodellBestand, type Koerper3d } from '@/lib/architekt/ortsmodell';
import { achsenWinkel, dachformSchaetzen, type GemessenesGebaeude, type UmgebungRoh } from '@/lib/architekt/umgebung';
import { verdecktFalsch } from './maler-hilfe';
import type { Lage } from '@/lib/architekt/typen';

const f = JSON.parse(readFileSync(join(__dirname, 'faelle', 'staefa-bergstrasse-12.json'), 'utf8')) as { zone: Record<string, unknown>; lage: Lage };
const roh = JSON.parse(readFileSync(join(__dirname, 'umgebung', 'staefa.json'), 'utf8')) as UmgebungRoh;
const recht = baurecht(regelnAusZh(f.zone), 'ZH');
const kern = kernzoneLesen(recht, f.lage);
const anbau = bestandMitAnbauFuer(recht, f.lage, kern, 30)!;
const gebaeude = f.lage.boden.filter(b => b.art === 'gebaeude' && b.egid != null);
const ringVon = (egid: number) => gebaeude.find(b => b.egid === egid)!.umriss[0][0];
const messung = (egid: number) => roh.gebaeude.find(g => g.egid === egid)!;
const neigungGezeichnet = (k: Koerper3d) => (Math.atan((k.first! - k.traufe) / (k.dach === 'pult' ? k.tiefe : k.tiefe / 2)) * 180) / Math.PI;

describe('gemessenerKoerper: Höhe und Dach aus swissBUILDINGS3D', () => {
  it('Flachdach (EGID 210261618, ganz flach): kein First, Traufe auf DACH_MIN', () => {
    const k = gemessenerKoerper(ringVon(210261618), 'nachbar', messung(210261618))!;
    expect(k).toMatchObject({ form: 'Flachdach', first: null, hoehe: 'gemessen' });
    expect(k.traufe).toBeCloseTo(428.36 - messung(210261618).gelaende!, 2);
  });

  it('Schleppdach (EGID 76960): Traufe aus First und gemessener Neigung, nicht der tiefste Punkt', () => {
    const g = messung(76960), k = gemessenerKoerper(ringVon(76960), 'nachbar', g)!;
    expect(g.traufe! - g.gelaende!).toBeCloseTo(2.0, 1);
    expect(k.form).toBe('Satteldach');
    expect(k.first).toBeCloseTo(g.first! - g.gelaende!, 2);
    expect(k.traufe).toBeGreaterThan(8);
    const n = dachformSchaetzen(g.dach, k.richtung).neigung!;
    expect(Math.abs(neigungGezeichnet(k) - n)).toBeLessThan(0.5);
  });

  it('jeder Nachbar bis 60 m: Form wie geschätzt, Neigung nah der gemessenen, First quer zur grössten Fläche', () => {
    let geneigt = 0;
    for (const b of gebaeude) {
      const g = roh.gebaeude.find(x => x.egid === b.egid);
      if (!g || g.dachaufsicht < 20) continue;
      const k = gemessenerKoerper(b.umriss[0][0], 'nachbar', g)!;
      if (k.first == null) continue;
      geneigt++;
      const sch = dachformSchaetzen(g.dach.filter(d => d.azimut !== null && d.neigung > 5), k.richtung);
      expect(Math.abs(neigungGezeichnet(k) - sch.neigung!), `EGID ${b.egid}`).toBeLessThanOrEqual(NEIGUNG_TOLERANZ + 1e-6);
      if (k.form === 'Satteldach') expect(achsenWinkel(sch.firstRichtung!, k.richtung), `EGID ${b.egid}`).toBeLessThanOrEqual(45);
      if (k.form === 'Pultdach') {
        // Die grösste Fläche schaut zur Traufe: −ay ist die Richtung ihrer Normalen.
        const az = g.dach.filter(d => d.azimut !== null && d.neigung > 5).reduce((a, x) => (x.flaeche > a.flaeche ? x : a)).azimut!;
        const d = Math.abs(((k.richtung - 90 - az) % 360 + 540) % 360 - 180);
        expect(d, `EGID ${b.egid}`).toBeLessThanOrEqual(45);
      }
    }
    expect(geneigt).toBeGreaterThan(10);
  });

  it('Flachdach mit gemessener Höhe der Flächen (Messung im Browser): mittlere Höhe der flachen Flächen', () => {
    const g: GemessenesGebaeude = { ...messung(210261618), dach: [{ flaeche: 400, neigung: 0, azimut: null, hoehe: 430 }, { flaeche: 100, neigung: 0, azimut: null, hoehe: 435 }] };
    const k = gemessenerKoerper(ringVon(210261618), 'nachbar', g)!;
    expect(k.traufe).toBeCloseTo((400 * 430 + 100 * 435) / 500 - g.gelaende!, 6);
  });

  it('gemischt: nach dem grösseren Teil', () => {
    const g = messung(78020); // 41 % flach
    expect(gemessenerKoerper(ringVon(78020), 'nachbar', g)!.form).not.toBe('Flachdach');
    const g2 = messung(76908); // 51 % flach
    expect(gemessenerKoerper(ringVon(76908), 'nachbar', g2)!.form).toBe('Flachdach');
  });
});

describe('Ortsmodell Bergstrasse 12 mit gemessenen Nachbarn', () => {
  const m = ortsmodellBestand({ lage: f.lage, kern, anbau, neigung: 30, hoeheAnbau: 7.5, gemessen: roh.gebaeude });
  it('17 Nachbarn mit Höhe; Satz nennt die Dachformen und dass sie geschätzt sind', () => {
    const n = m.koerper.filter(k => k.art === 'nachbar');
    expect(n).toHaveLength(17);
    expect(n.every(k => k.hoehe === 'gemessen')).toBe(true);
    expect(m.fussabdruecke).toHaveLength(0);
    expect(m.annahmen.join(' ')).toContain('17 Nachbarn mit Höhe und Dach aus swissBUILDINGS3D (5 Satteldach, 5 Walmdach, 2 Pultdach, 5 Flachdach); die Dachform ist aus den Dachflächen geschätzt');
  });

  it('ohne EGID in der Messung (wie Lachen SZ): zugeordnet über die Dachmitte im Umriss', () => {
    const ohne = roh.gebaeude.map(g => ({ ...g, egid: null }));
    const o = ortsmodellBestand({ lage: f.lage, kern, anbau, neigung: 30, hoeheAnbau: 7.5, gemessen: ohne });
    expect(o.koerper.filter(k => k.art === 'nachbar').length).toBe(17);
    expect(o.koerper.find(k => k.art === 'bestand')!.hoehe).toBe('gemessen');
  });
});

describe('Walm- und Pultdach gezeichnet', () => {
  const k = (x: number, dach: Koerper3d['dach'], richtung = 20): Koerper3d => ({ art: 'nachbar', mitte: [x, 0], laenge: 16, tiefe: 10, richtung, traufe: 6, first: 10, hoehe: 'gemessen', ...(dach ? { dach } : {}) });
  const koerper = [k(0, undefined), k(25, 'walm'), k(50, 'pult'), k(75, 'pult', 200), k(100, 'walm', 110)];
  const blicke = [45, 135, 225, 315].map(azimut => ({ azimut, hoehe: 30 })).concat([{ azimut: 200, hoehe: 0 }, { azimut: 290, hoehe: 0 }]);

  it('Malreihenfolge stimmt von allen Seiten', () => {
    for (const b of blicke) expect(verdecktFalsch(ortsmodell(koerper, b), b)).toEqual([]);
  });

  it('jedes Dach liegt auf seinen Mauern; Walm ohne Giebel, Pult mit hoher Wand am First', () => {
    for (const b of blicke) {
      const o = ortsmodell(koerper, b);
      const dach = o.flaechen.filter(x => x.art.startsWith('dach')), wand = o.flaechen.filter(x => x.art.startsWith('wand'));
      for (const d of dach) expect(d.punkte.some(p => wand.some(w => w.punkte.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 1e-6)))).toBe(true);
    }
    // Im Raum: keine Wandecke des Walmdachs über der Traufe; am Pultdach reicht eine Wand bis zum First.
    const z = (kk: Koerper3d, art: 'wand' | 'dach') => ortsmodell([kk], { azimut: 225, hoehe: 30 }).flaechen.filter(x => x.art.startsWith(art)).flatMap(x => x.raum!.map(p => p[2]));
    expect(Math.max(...z(k(0, 'walm'), 'wand'))).toBeCloseTo(6, 9);
    expect(Math.max(...z(k(0, 'walm'), 'dach'))).toBeCloseTo(10, 9);
    const pultVonNorden = ortsmodell([k(0, 'pult')], { azimut: 110, hoehe: 30 }).flaechen.filter(x => x.art.startsWith('wand'));
    expect(Math.max(...pultVonNorden.flatMap(x => x.raum!.map(p => p[2])))).toBeCloseTo(10, 9);
    // Walmdach: vier Dachflächen, zwei davon Dreiecke über den Stirnseiten.
    const walmDach = (b: { azimut: number; hoehe: number }) => ortsmodell([k(0, 'walm')], b).flaechen.filter(x => x.art.startsWith('dach'));
    const alle = new Set([45, 135, 225, 315].flatMap(a => walmDach({ azimut: a, hoehe: 60 }).map(x => x.raum!.length)));
    expect([...alle].sort()).toEqual([3, 4]);
  });

  it('Zeltdach (so tief wie lang): Flächen ohne doppelte Ecken', () => {
    const zelt: Koerper3d = { ...k(0, 'walm'), laenge: 10 };
    for (const x of ortsmodell([zelt], { azimut: 225, hoehe: 30 }).flaechen) {
      const r = x.raum!;
      for (let i = 0; i < r.length; i++) expect(Math.hypot(...r[i].map((v, j) => v - r[(i + 1) % r.length][j]))).toBeGreaterThan(1e-6);
    }
  });
});

