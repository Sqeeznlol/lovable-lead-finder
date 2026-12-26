/**
 * Hausform aus der gemessenen Umgebung (swissBUILDINGS3D 3.0, Fixtures umgebung/*.json, 24. Dezember 2026).
 * Zahlen aus `umgebungMessen` dieser Fixtures, nicht geschätzt.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { umgebungMessen, type UmgebungRoh } from '@/lib/architekt/umgebung';
import { dachFuerHaus, hausformAusUmgebung } from '@/lib/architekt/projekt/hausform';

const u = (n: string, ohne: number[] = []) => umgebungMessen(JSON.parse(readFileSync(join(__dirname, '..', '..', '__tests__', 'umgebung', `${n}.json`), 'utf8')) as UmgebungRoh, ohne);

describe('Hausform aus der Umgebung', () => {
  it('Stäfa (ohne das eigene Haus, EGID 76957): Satteldach 30°, First parallel zum Hang wie 15 von 27', () => {
    const f = hausformAusUmgebung(u('staefa', [76957]), true);
    expect(f.dach).toBe('sattel');
    expect(f.neigung).toBe(30);
    expect(f.first).toBe('hang');
    expect(f.satz).toMatch(/14 von 34 Nachbarn/);
    expect(f.satz).toMatch(/15 von 27 Firsten/);
  });
  it('Kloten: Satteldach wie 14 von 20; keine Firstregel aus 2 von 16', () => {
    const f = hausformAusUmgebung(u('kloten'));
    expect(f.dach).toBe('sattel');
    expect(f.first).toBe('laengs');
    expect(f.satz).not.toMatch(/wie 2 von 16/);
  });
  it('Lachen: 7 geneigte gegen 7 flache, keine Mehrheit: Flachdach mit Attika bleibt', () => {
    const f = hausformAusUmgebung(u('lachen'));
    expect(f.dach).toBe('flach');
    expect(f.neigung).toBeNull();
  });
  it('ohne Messung: Kernzone Satteldach 40° als Annahme, sonst flach', () => {
    expect(hausformAusUmgebung(null, true)).toMatchObject({ dach: 'sattel', neigung: 40, annahme: true });
    expect(hausformAusUmgebung(null).dach).toBe('flach');
  });
  it('Kloten ohne Walmdach unter den Nachbarn: auch das gedrungene Haus bekommt das Satteldach wie der Satz sagt', () => {
    const f = hausformAusUmgebung(u('kloten'));
    expect(f.walmAnteil).toBe(0);
    expect(dachFuerHaus(f, 15, 12)).toBe('sattel');
    expect(dachFuerHaus(f, 30, 12)).toBe('sattel');
    expect(f.satz).toMatch(/Satteldach 30°/);
    expect(dachFuerHaus(hausformAusUmgebung(u('lachen')), 15, 12)).toBe('flach');
  });
  it('gedrungenes Haus Walmdach nur, wo ein Viertel der geneigten Nachbardächer Walmdächer sind', () => {
    const f = { ...hausformAusUmgebung(u('kloten')), walmAnteil: 0.3 };
    expect(dachFuerHaus(f, 15, 12)).toBe('walm');
    expect(dachFuerHaus(f, 30, 12)).toBe('sattel');
    expect(dachFuerHaus({ ...f, walmAnteil: 0.2 }, 15, 12)).toBe('sattel');
  });
});
