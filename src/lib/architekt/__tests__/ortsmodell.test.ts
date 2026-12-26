/**
 * Ortsmodell an der Bergstrasse 12, Stäfa (24. Dezember 2026, Julian zu Ansicht West und Axonometrie: «Zeichnungen, die
 * nicht der Realität entsprechen»). Gezeichnet wird das bezeichnete Haus, wie es steht (swissBUILDINGS3D EGID 76957:
 * Gelände 421.21, Traufe 428.58, First 432.58 m ü. M.), der Anbau daneben und die gemessenen Nachbarn, kein Neubau.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { regelnAusZh } from '@/lib/machbarkeit-daten';
import { baurecht } from '@/lib/architekt/baurecht';
import { bestandMitAnbauFuer } from '@/lib/architekt/bestand-anbau';
import { kernzoneLesen } from '@/lib/architekt/schutz';
import { ansichtsBlicke, ortsmodell, ortsmodellBestand } from '@/lib/architekt/ortsmodell';
import { verdecktFalsch } from './maler-hilfe';
import type { UmgebungRoh } from '@/lib/architekt/umgebung';
import type { Lage } from '@/lib/architekt/typen';

const f = JSON.parse(readFileSync(join(__dirname, 'faelle', 'staefa-bergstrasse-12.json'), 'utf8')) as { zone: Record<string, unknown>; lage: Lage };
const roh = JSON.parse(readFileSync(join(__dirname, 'umgebung', 'staefa.json'), 'utf8')) as UmgebungRoh;
const recht = baurecht(regelnAusZh(f.zone), 'ZH');
const kern = kernzoneLesen(recht, f.lage);
const anbau = bestandMitAnbauFuer(recht, f.lage, kern, 30)!;

describe('Ortsmodell Bergstrasse 12', () => {
  const m = ortsmodellBestand({ lage: f.lage, kern, anbau, neigung: 30, hoeheAnbau: 7.5, gemessen: roh.gebaeude });

  it('zeigt den Bestand mit gemessener Höhe, den Anbau und Nachbarn, keinen Neubau', () => {
    const b = m.koerper.find(k => k.art === 'bestand')!;
    expect(b.hoehe).toBe('gemessen');
    expect(b.traufe).toBeCloseTo(428.58 - 421.21, 2);
    expect(b.first).toBeCloseTo(432.58 - 421.21, 2);
    expect(m.koerper.filter(k => k.art === 'anbau')).toHaveLength(1);
    expect(m.koerper.filter(k => k.art === 'treppenhaus')).toHaveLength(2);
    expect(m.koerper.filter(k => k.art === 'nachbar').length).toBeGreaterThan(3);
    // Der Anbau ist nicht höher als der Bestand (Kernzone: er tritt zurück).
    for (const a of m.koerper.filter(k => k.art === 'anbau')) {
      expect(a.first!).toBeLessThanOrEqual(b.first!);
      expect(a.traufe).toBeLessThanOrEqual(b.traufe);
    }
  });

  it('ohne Messung hat nur der Bestand eine Höhe, als Annahme; Nachbarn nur als Fussabdruck', () => {
    const o = ortsmodellBestand({ lage: f.lage, kern, anbau, neigung: 30, hoeheAnbau: 7.5 });
    expect(o.koerper.map(k => k.art).sort()).toEqual(['anbau', 'bestand', 'treppenhaus', 'treppenhaus']);
    expect(o.koerper.find(k => k.art === 'bestand')!.hoehe).toBe('annahme');
    expect(o.fussabdruecke.length).toBeGreaterThan(3);
    expect(o.annahmen.join(' ')).toMatch(/3 Geschosse \(Gebäuderegister\)/);
  });

  it('Malreihenfolge: an keinem Punkt liegt eine fernere Fläche über einer näheren (vier Seiten, Ansichten)', () => {
    const haus = m.koerper.filter(k => k.art !== 'nachbar');
    for (const blick of [45, 135, 225, 315].map(azimut => ({ azimut, hoehe: 30 })).concat([{ azimut: 158, hoehe: 0 }, { azimut: 248, hoehe: 0 }])) {
      expect(verdecktFalsch(ortsmodell(haus, blick), blick)).toEqual([]);
    }
    // Mit den Nachbarn von Südwesten, wie auf der Seite: Haus und Anbau stimmen gegen jeden Nachbarn (Nachbarn
    // untereinander durchdringen sich teils, ihre Rechtecke aus der Vermessung überlappen).
    const b = { azimut: 225, hoehe: 30 };
    expect(verdecktFalsch(ortsmodell(m.koerper, b), b, 0.5).filter(x => !(x.oben.startsWith('nachbar') && x.naeher.startsWith('nachbar')))).toEqual([]);
  // Mit Fenstern, Läden und Lukarnen sind es rund viermal so viele Flächen: im vollen Lauf über 5 s.
  }, 30000);

  it('Giebelansicht zeigt die Lukarnen auf beiden Dachseiten, aus beiden Richtungen gleich viele', () => {
    const haus = m.koerper.filter(k => k.art !== 'nachbar');
    const [s, , n] = ansichtsBlicke(haus[0]);
    const zahl = (azimut: number) => ortsmodell(haus, { azimut, hoehe: 0 }).flaechen.filter(x => x.art === 'lukarnenDach').length;
    expect(zahl(s.azimut)).toBeGreaterThan(0);
    expect(zahl(s.azimut)).toBe(zahl(n.azimut));
  });

  it('jedes Dach liegt auf seinen Mauern und steht 0.40 m vor, mit Rinne und Ortgang', () => {
    // Bis zum 24. Dezember endete es bündig mit der Mauer; die Abnahme verlangte den Vorsprung der anderen Häuser.
    const haus = m.koerper.filter(k => k.art !== 'nachbar'), blick = { azimut: 225, hoehe: 30 };
    const a = ortsmodell(haus, blick), u = haus[0].mitte;
    for (const k of haus.filter(x => x.art !== 'treppenhaus')) {
      const w = (k.richtung * Math.PI) / 180, t = k.tiefe / 2, tan = (k.first! - k.traufe) / t;
      const lokal = (p: [number, number, number]) => { const dx = p[0] + u[0] - k.mitte[0], dy = p[1] + u[1] - k.mitte[1]; return [dx * Math.cos(w) + dy * Math.sin(w), -dx * Math.sin(w) + dy * Math.cos(w), p[2]]; };
      const punkte = a.flaechen.filter(x => x.koerper === k.art && x.art.startsWith('dach')).flatMap(x => x.raum!.map(lokal));
      expect(punkte.length).toBeGreaterThan(3);
      // Jede Ecke liegt in der Ebene durch die Mauerkrone: kein Dach schwebt, keines schneidet in die Wand.
      for (const [, q, z] of punkte) expect(z).toBeCloseTo(k.first! - tan * Math.abs(q), 6);
      expect(Math.max(...punkte.map(p => Math.abs(p[1])))).toBeCloseTo(t + 0.4, 6);
      expect(Math.max(...punkte.map(p => Math.abs(p[0])))).toBeCloseTo(k.laenge / 2 + 0.4, 6);
      for (const art of ['rinne', 'ortgang']) expect(a.flaechen.some(x => x.koerper === k.art && x.art === art)).toBe(true);
    }
  });
});
