/**
 * Umgebung der Prüffälle, gemessen am 24. Dezember 2026 mit tools/umgebung_messen.py
 * (swissBUILDINGS3D 3.0, Fassung 20261116; GWR; swissALTI3D; swissTLM3D), 80 m um die Parzelle.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { dachformSchaetzen, umgebungMessen, typMessen, achsenWinkel, type UmgebungRoh } from '../umgebung';

const lesen = (f: string): UmgebungRoh => JSON.parse(readFileSync(join(__dirname, 'umgebung', f + '.json'), 'utf8'));

describe('Dachform aus Dachflächen', () => {
  it('Flach, Sattel, Walm, Pult, gemischt', () => {
    expect(dachformSchaetzen([{ flaeche: 100, neigung: 0, azimut: null }], 0).form).toBe('Flachdach');
    const s = dachformSchaetzen([{ flaeche: 80, neigung: 35, azimut: 90 }, { flaeche: 80, neigung: 35, azimut: 270 }], 0);
    expect(s).toMatchObject({ form: 'Satteldach', neigung: 35, firstRichtung: 0, annahme: true });
    expect(dachformSchaetzen([{ flaeche: 60, neigung: 30, azimut: 90 }, { flaeche: 60, neigung: 30, azimut: 270 },
      { flaeche: 20, neigung: 30, azimut: 0 }, { flaeche: 20, neigung: 30, azimut: 180 }], 0).form).toBe('Walmdach');
    expect(dachformSchaetzen([{ flaeche: 90, neigung: 15, azimut: 90 }, { flaeche: 5, neigung: 15, azimut: 270 }], 0).form).toBe('Pultdach');
    expect(dachformSchaetzen([{ flaeche: 50, neigung: 0, azimut: null }, { flaeche: 50, neigung: 30, azimut: 90 }], 0).form).toBe('gemischt');
  });
});

describe('Bergstrasse 12, Stäfa (Kernzone A)', () => {
  const roh = lesen('staefa');
  it('das Haus selbst: Satteldach 35°, Traufe 7.4 m, First 11.4 m, First quer zur Gasse am Hang', () => {
    const t = typMessen(roh.gebaeude.find((g) => g.egid === 76957)!);
    expect(t).toMatchObject({ traufhoehe: 7.4, firsthoehe: 11.4, geschosse: 3 });
    expect(t.dach).toMatchObject({ form: 'Satteldach', neigung: 35, firstRichtung: 75 });
    expect(achsenWinkel(t.dach.firstRichtung!, roh.hang!.richtung)).toBeLessThan(30);
  });
  it('Umgebung: kleine Körnung, geschlossen, geneigte Dächer', () => {
    const u = umgebungMessen(roh, [76957]);
    expect(u).toMatchObject({ hauptbauten: 38, laenge: 16.8, tiefe: 11.9, koernung: 147.1, geschosse: 3, abstand: 0 });
    expect(u.angebaut).toBeGreaterThan(u.hauptbauten / 2);
    expect(u.dachformen.Flachdach).toBe(6);
    expect(u.dachformen.Satteldach + u.dachformen.Walmdach).toBe(23);
  });
});

describe('Lindengartenstrasse 6, Kloten', () => {
  it('Satteldach überwiegt, grössere Körnung, offene Bauweise', () => {
    const u = umgebungMessen(lesen('kloten'));
    expect(u).toMatchObject({ hauptbauten: 22, koernung: 354.7, abstand: 5.2, geschosse: 3.5 });
    expect(u.dachformen).toMatchObject({ Satteldach: 14, Flachdach: 6, Walmdach: 0 });
  });
});

describe('Lachen 151', () => {
  it('Flach- und Walmdächer, grosse Körnung', () => {
    const u = umgebungMessen(lesen('lachen'));
    expect(u).toMatchObject({ hauptbauten: 15, koernung: 349.4, abstand: 5.8 });
    expect(u.dachformen).toMatchObject({ Flachdach: 7, Walmdach: 4, Satteldach: 3 });
  });
});

it('Fixtures ohne Namen: nur Masse, EGID und Register-Angaben', () => {
  for (const f of ['staefa', 'kloten', 'lachen']) {
    const t = readFileSync(join(__dirname, 'umgebung', f + '.json'), 'utf8');
    expect(t).not.toMatch(/NAME_KOMPLETT|eigent|besitz/i);
  }
});
