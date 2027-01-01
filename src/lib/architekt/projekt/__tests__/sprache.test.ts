/**
 * Architektursprache (Julian, 19. Dezember: «die Häuser sehen immer gleich aus, gleiche Form, gleiches Dings»):
 * Haustyp nach Ort, Zone und Grösse; mehrere Häuser nie alle gleich ohne Grund; Varianten mit eigener Aussenwand;
 * Fenster in Ansicht, Axonometrie und 3D-Modell dieselben wie im Grundriss.
 */
import { describe, expect, it } from 'vitest';
import { volumenstudie } from '@/lib/architekt/studie';
import { szenarien } from '@/lib/architekt/projekt/szenarien';
import { bauprojekt } from '@/lib/architekt/projekt';
import { ansicht, ansichten } from '@/lib/architekt/projekt/ansicht';
import { architektursprache, FENSTER_ORDNUNG } from '@/lib/architekt/projekt/sprache';
import type { Bauprojekt, Seite } from '@/lib/architekt/projekt/typen';
import { testVariante } from './hilfe';
import { fall } from '../../__tests__/faelle';

const projektVon = (name: Parameters<typeof fall>[0]) => {
  const f = fall(name); const s = volumenstudie(f.lage, f.zone, 'ZH', f.zone.gemeinde);
  const v = s.varianten[0]; if ('grund' in v) throw new Error(v.grund);
  const e = szenarien(v, s.recht); if (!e) throw new Error('keine Szenarien');
  return e;
};

describe('Haustyp nach Ort, Zone und Grösse', () => {
  it('Maur Tägernhügel 7 (W1, zwei Geschosse): Villa mit Dachterrassen und raumhohem Wohnen', () => {
    const g = projektVon('maurHang').szenarien[0].projekt.haeuser[0].gestalt!;
    expect(g.typ).toBe('villa'); expect(g.aussenraum).toBe('terrassen'); expect(g.wohnenRaumhoch).toBe(true);
    expect(g.quellen.length).toBeGreaterThan(0);
  });
  it('Lindengarten (vier Geschosse): Stadthaus mit Loggien und Gesims, nie Villa; der Satz nennt den gezeichneten Aussenraum', () => {
    const g = projektVon('lindengarten').szenarien[0].projekt.haeuser[0].gestalt!;
    expect(g.typ).toBe('stadthaus'); expect(g.aussenraum).toBe('loggien');
    expect(g.grund).toMatch(/Aussenraum: 1 Sitzplatz, 3 Loggien/); expect(g.gesims).toBe(true);
  });
  it('Neubrunnenstrasse 15 (lang): Zeile; der nicht gezeichnete Laubengang steht als offen da', () => {
    const p = projektVon('neubrunnen').szenarien[0].projekt;
    expect(p.haeuser[0].gestalt!.typ).toBe('zeile');
    expect(p.sprache!.offen.join(' ')).toMatch(/Laubengang/);
  });
  it('Kernzone: Satteldach als Annahme, kein Attika, Lochfenster; Ansicht zeigt Giebel an der Stirnseite', () => {
    const v = testVariante(16, 12, 3);
    const p = bauprojekt(v, { zone: 'Kernzone K', kuerzel: 'K' }) as Bauprojekt;
    const g = p.haeuser[0].gestalt!;
    expect(g.dach).toBe('sattel'); expect(g.attika).toBe('keins'); expect(g.wohnenRaumhoch).toBe(false);
    expect(g.quellen.some(q => q.art === 'Annahme')).toBe(true);
    const stirn = ansicht(p.haeuser[0], 'anfang', 0.4), lang = ansicht(p.haeuser[0], 'vorn', 0.4);
    expect(stirn.dachform).toMatchObject({ art: 'sattel', giebel: true });
    expect(lang.dachform).toMatchObject({ art: 'sattel', giebel: false });
    if (stirn.dachform.art === 'sattel') expect(stirn.dachform.first).toBeGreaterThan(stirn.dach);
    expect(stirn.fenster.some(f => f.raumhoch)).toBe(false);
  });
});

describe('Mehrere Häuser: mindestens zwei Haustypen oder ein begründeter Grund', () => {
  it('zwei gleich kleine Häuser ausserhalb der Kernzone: eines wird Villa', () => {
    const v = testVariante(14, 12, 2); v.koerper = [v.koerper[0], { ...v.koerper[0] }];
    const p = bauprojekt(v, { zone: 'Wohnzone W2', kuerzel: 'W2' }) as Bauprojekt;
    expect(p.haeuser.length).toBe(2);
    const typen = new Set(p.sprache!.haeuser.map(g => g.typ));
    expect(typen.size >= 2 || (p.sprache!.ausnahme ?? '').length > 20).toBe(true);
  });
  it('jede Regel prüft: gleicher Typ nur mit Ausnahme', () => {
    const v = testVariante(16, 12, 5); v.koerper = [v.koerper[0], { ...v.koerper[0] }];
    for (const zone of ['Wohnzone W4', 'Kernzone K']) {
      const p = bauprojekt(v, { zone, kuerzel: zone.split(' ')[1] }) as Bauprojekt;
      const sp = architektursprache(p.haeuser, { zone }, null);
      if (new Set(sp.haeuser.map(g => g.typ)).size < 2) expect(sp.ausnahme).toBeTruthy();
    }
  });
});

describe('Varianten unterscheiden sich in der Fassade', () => {
  it('Lindengarten und Neubrunnen: keine zwei Varianten mit derselben Aussenwand, solange eine frei ist', () => {
    for (const name of ['lindengarten', 'neubrunnen', 'maurHang'] as const) {
      const arten = projektVon(name).szenarien.map(s => s.wand.art);
      expect(new Set(arten).size).toBe(Math.min(arten.length, 3));
    }
  });
});

describe('Fassadenordnung: Fenster aus den Räumen, in jeder Zeichnung dieselben', () => {
  it('Fenster in der Ansicht = Fenster im Grundriss (Zahl und Lage je Seite)', () => {
    const p = projektVon('lindengarten').szenarien[0].projekt, h = p.haeuser[0];
    for (const seite of ['vorn', 'hinten', 'anfang', 'ende'] as Seite[]) {
      const a = ansicht(h, seite, p.wand ?? 0.4);
      const grundriss = h.grundrisse.flatMap(g => g.wohnungen.flatMap(w => w.raeume).flatMap(r => r.fenster)).filter(f => f.seite === seite);
      expect(a.fenster.filter(f => !f.treppe).length).toBe(grundriss.length);
    }
  });
  it('Wohnen raumhoch mit Geländer, Zimmer je Haus in einer Höhe, Bad klein', () => {
    const p = projektVon('lindengarten').szenarien[0].projekt, h = p.haeuser[0];
    const raeume = h.grundrisse.flatMap(g => g.wohnungen.flatMap(w => w.raeume));
    const hoehe = (art: string) => raeume.filter(r => r.art === art).flatMap(r => r.fenster.filter(f => f.seite !== 'loggia').map(f => f.flaeche / Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1])));
    for (const x of hoehe('wohnen')) expect(x).toBeCloseTo(FENSTER_ORDNUNG.wohnen, 5);
    // Seit dem 1. Januar 2027 je Haus eine Höhe in den Zimmern (kleid.ts): raumhoch mit Geländer, oder als Lochfenster nie niedriger als bisher.
    const raumhoch = !!h.gestalt?.kleid?.zimmerRaumhoch;
    for (const x of hoehe('zimmer')) if (raumhoch) expect(x).toBeCloseTo(FENSTER_ORDNUNG.wohnen, 5); else { expect(x).toBeGreaterThanOrEqual(FENSTER_ORDNUNG.zimmer - 1e-6); expect(x).toBeLessThan(FENSTER_ORDNUNG.wohnen - 0.5); }
    const alle = ansichten(h, p.wand ?? 0.4).flatMap(a => a.fenster);
    expect(alle.some(f => f.raumhoch)).toBe(true);
    expect(alle.filter(f => f.raum === 'zimmer').every(f => !!f.raumhoch === raumhoch)).toBe(true);
  });
  it('Stadthaus: Gesims über dem Erdgeschoss in jeder Ansicht', () => {
    const p = projektVon('lindengarten').szenarien[0].projekt;
    for (const a of ansichten(p.haeuser[0], p.wand ?? 0.4)) expect(a.gesimse.length).toBeGreaterThan(0);
  });
});
