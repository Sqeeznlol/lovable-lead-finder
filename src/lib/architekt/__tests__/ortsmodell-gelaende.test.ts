/**
 * Ortsmodell auf dem Gelände (24. Dezember 2026, Julian: «jede Zeichnung zeigt ein Haus, wie es gebaut wird»): an
 * der Bergstrasse 12 in Stäfa fällt der Hang rund 6 % nach Süden, das Modell stand bis dahin auf einer Ebene.
 * Gelände aus swissALTI3D (umgebung/staefa-gelaende.json), Häuser aus swissBUILDINGS3D (umgebung/staefa.json).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { regelnAusZh } from '@/lib/machbarkeit-daten';
import { baurecht } from '@/lib/architekt/baurecht';
import { bestandMitAnbauFuer } from '@/lib/architekt/bestand-anbau';
import { kernzoneLesen } from '@/lib/architekt/schutz';
import { ansichtsBlicke, eckenMittel, FASSADE, ortsmodell, ortsmodellBestand, type OrtsFlaeche, freierBlick } from '@/lib/architekt/ortsmodell';
import { hoeheIm, STUFE_M, stufeVon, type GelaendeRaster } from '@/lib/architekt/gelaende-raster';
import { verdecktFalsch } from './maler-hilfe';
import type { UmgebungRoh } from '@/lib/architekt/umgebung';
import type { Lage } from '@/lib/architekt/typen';

const f = JSON.parse(readFileSync(join(__dirname, 'faelle', 'staefa-bergstrasse-12.json'), 'utf8')) as { zone: Record<string, unknown>; lage: Lage };
const roh = JSON.parse(readFileSync(join(__dirname, 'umgebung', 'staefa.json'), 'utf8')) as UmgebungRoh;
const g = JSON.parse(readFileSync(join(__dirname, 'umgebung', 'staefa-gelaende.json'), 'utf8')) as GelaendeRaster;
const gel: GelaendeRaster = { x0: g.x0, y0: g.y0, schritt: g.schritt, nx: g.nx, ny: g.ny, z: g.z };
const recht = baurecht(regelnAusZh(f.zone), 'ZH');
const kern = kernzoneLesen(recht, f.lage);
// Wie auf der Seite: mit Messung und Gelände gerechnet.
const anbau = bestandMitAnbauFuer(recht, f.lage, kern, 30, null, roh.gebaeude, [], gel)!;
const parzelle = f.lage.parzelle.umriss[0][0];

const m = ortsmodellBestand({ lage: f.lage, kern, anbau, neigung: 30, hoeheAnbau: 7.5, gemessen: roh.gebaeude, gelaende: gel });
const haus = m.koerper.filter(k => k.art !== 'nachbar');
const bestand = haus.find(k => k.art === 'bestand')!;
const zNull = bestand.basis!;
const blicke = ansichtsBlicke(bestand);
/** Punkt im Raum (um den Ursprung der Zeichnung, den Bestand) zurück ins Landesnetz. */
const lv = (p: [number, number, number]): [number, number] => [p[0] + bestand.mitte[0], p[1] + bestand.mitte[1]];
/** Die Ecken am Fuss einer Wand: alles unter 3 m über dem Boden des Hauses (Traufe 7.37 m und mehr). */
const fussVon = (x: OrtsFlaeche) => x.raum!.filter(p => p[2] < 3);

describe('Ortsmodell Bergstrasse 12 auf dem Gelände', () => {
  it('jedes Haus steht auf seiner Höhe: gemessen auf dem Gelände von swissBUILDINGS3D, Anbau und Treppenhaus auf dem des Bestands', () => {
    expect(bestand.basis).toBe(421.21);
    for (const k of haus) expect(k.basis).toBe(421.21);
    const nachbarn = m.koerper.filter(k => k.art === 'nachbar');
    expect(nachbarn.length).toBe(17);
    for (const k of nachbarn) expect(roh.gebaeude.some(x => x.gelaende === k.basis)).toBe(true);
    // Ohne Messung: Gelände im Mittel der Ecken.
    const o = ortsmodellBestand({ lage: f.lage, kern, anbau, neigung: 30, hoeheAnbau: 7.5, gelaende: gel });
    const b = o.koerper.find(k => k.art === 'bestand')!;
    expect(b.basis).toBeCloseTo(eckenMittel(gel, b), 9);
    expect(b.basis!).toBeGreaterThan(420.5);
    expect(b.basis!).toBeLessThan(422);
  });

  it('der Satz nennt Quelle, Hang nach Süden und den Sockel', () => {
    const s = m.annahmen.find(a => a.startsWith('Gelände: swissALTI3D'))!;
    expect(s).toMatch(/Hang 6\.5 % nach Süden/);
    expect(s).toMatch(/auf 421\.21 m ü\. M\./);
    expect(s).toMatch(/der Sockel folgt dem Gelände: 0\.40 m bergseitig bis 1\.\d\d m talseitig/);
  });

  it('Ansichten: jede Wand reicht bis auf das Gelände, wie gemessen; der Sockel folgt ihm', () => {
    for (const b of blicke) {
      const a = ortsmodell(haus, { azimut: b.azimut, hoehe: 0 }, { parzelle, gelaende: gel });
      const waende = a.flaechen.filter(x => x.art === 'wand' || x.art === 'wandSchatten');
      expect(waende.length).toBeGreaterThan(2);
      for (const w of waende) for (const p of fussVon(w)) expect(p[2]).toBeCloseTo(hoeheIm(gel, lv(p)) - zNull, 6);
      // Sockel: unten auf dem Gelände, oben 0.40 m über dem Boden des Hauses, wo das Gelände tiefer liegt.
      const sockel = a.flaechen.filter(x => x.art === 'sockel');
      expect(sockel.length).toBeGreaterThan(1);
      let hoch = 0;
      for (const s of sockel) {
        const z = s.raum!.map(p => p[2]);
        expect(Math.max(...z)).toBeCloseTo(FASSADE.sockel, 6);
        hoch = Math.max(hoch, Math.max(...z) - Math.min(...z));
      }
      // Am Anbau, talseitig, über einen Meter hoch.
      expect(hoch).toBeGreaterThan(1);
    }
  });

  it('Ansicht West: die Geländelinie fällt nach Süden (rechts), wie der Hang', () => {
    const west = blicke.find(b => b.titel.startsWith('Ansicht West'))!;
    const a = ortsmodell(haus, { azimut: west.azimut, hoehe: 0 }, { parzelle, gelaende: gel });
    const l = a.gelaendeLinie!;
    expect(l.length).toBeGreaterThan(20);
    // Bildkoordinate y zeigt nach unten: talwärts nimmt sie zu.
    const fallProMeter = (l[l.length - 1][1] - l[0][1]) / (l[l.length - 1][0] - l[0][0]);
    expect(fallProMeter).toBeGreaterThan(0.03);
    expect(fallProMeter).toBeLessThan(0.1);
    // Dahinter liegt das Gelände nirgends tiefer als vorn (es ist das Höchste bis zur Rückseite des Hauses).
    for (let i = 0; i < l.length; i++) expect(a.gelaendeHinten![i][1]).toBeLessThanOrEqual(l[i][1] + 1e-9);
  });

  it('Axonometrie: glattes Gelände mit Höhenlinien, die Wände enden darauf, der Sockel hat keine Zacken', () => {
    // Bis zum 24. Dezember lag das Gelände in Platten von 1 m, und jede Wand sprang an der Höhenlinie um 1 m (Abnahme
    // zu Stäfa: «springt der Sockel an beiden Häusern in Zacken»).
    const blick = { azimut: 225, hoehe: 30 };
    const a = ortsmodell(m.koerper, blick, { parzelle, fussabdruecke: m.fussabdruecke, gelaende: gel });
    expect(a.flaechen.filter(x => x.art === 'gelaende')).toHaveLength(1);
    const linien = [...new Set(a.flaechen.filter(x => x.art === 'hoehenlinie').map(x => x.stufe!))].sort((x, y) => x - y);
    expect(linien.length).toBeGreaterThan(8);
    for (const l of linien) expect(Number.isInteger(l)).toBe(true);
    // Das Gelände liegt zuunterst.
    const letzte = a.flaechen.map(x => x.koerper).lastIndexOf('gelaende'), erste = a.flaechen.findIndex(x => x.koerper !== 'gelaende' && x.koerper !== 'parzelle' && x.koerper !== 'umgebung');
    expect(letzte).toBeLessThan(erste);
    expect(a.flaechen.filter(x => x.art === 'grund')).toHaveLength(1);
    const waende = a.flaechen.filter(x => (x.art === 'wand' || x.art === 'wandSchatten') && x.koerper !== 'nachbar');
    let punkte = 0;
    for (const w of waende) {
      const fuss = fussVon(w);
      for (const p of fuss) { expect(p[2]).toBeCloseTo(hoeheIm(gel, lv(p)) - zNull, 6); punkte++; }
      // Von einem Punkt zum nächsten (0.5 m) steigt der Fuss nie um mehr als 0.25 m: kein Absatz.
      for (let i = 1; i < fuss.length; i++) if (Math.hypot(fuss[i][0] - fuss[i - 1][0], fuss[i][1] - fuss[i - 1][1]) < 0.6) expect(Math.abs(fuss[i][2] - fuss[i - 1][2])).toBeLessThan(0.25);
    }
    expect(punkte).toBeGreaterThan(40);
  });

  it('Ansichten: eine Geländelinie, keine zweite, die sie kreuzt', () => {
    for (const b of blicke) {
      const a = ortsmodell(haus, { azimut: b.azimut, hoehe: 0 }, { parzelle, gelaende: gel });
      expect(a.flaechen.some(x => (x.art as string) === 'fuss')).toBe(false);
      const l = a.gelaendeLinie!;
      for (let i = 1; i < l.length; i++) expect(l[i][0]).toBeGreaterThan(l[i - 1][0]);
    }
  });

  it('Blick mit Nachbarn: kein Nachbarhaus vor dem Projekt; von Südwesten verdeckte eines den Anbau', () => {
    const frei = freierBlick(m.koerper);
    expect(frei.verdeckt).toBeLessThan(0.02);
    // Kontrolle: rückt das Nachbarhaus vor jede Richtung ausser einer, findet die Suche diese.
    const nahe = haus[0].mitte, ring = [45, 90, 135, 180, 225, 270, 0].map(g => ({ art: 'nachbar' as const, mitte: [nahe[0] + 5 + 34 * Math.cos((g * Math.PI) / 180), nahe[1] - 4 + 34 * Math.sin((g * Math.PI) / 180)] as [number, number], laenge: 26, tiefe: 10, richtung: g + 90, traufe: 45, first: null, hoehe: 'annahme' as const, basis: 421 }));
    expect(freierBlick([...haus, ...ring]).azimut).toBe(315);
  });

  it('Malreihenfolge auf dem Gelände: an keinem Punkt liegt eine fernere Fläche über einer näheren', () => {
    for (const blick of [45, 135, 225, 315].map(azimut => ({ azimut, hoehe: 30 })).concat(blicke.map(b => ({ azimut: b.azimut, hoehe: 0 })))) {
      expect(verdecktFalsch(ortsmodell(haus, blick, { gelaende: gel }), blick)).toEqual([]);
    }
    const b = { azimut: 225, hoehe: 30 };
    expect(verdecktFalsch(ortsmodell(m.koerper, b, { gelaende: gel }), b, 0.5).filter(x => !(x.oben.startsWith('nachbar') && x.naeher.startsWith('nachbar')))).toEqual([]);
  }, 180000);

  it('ohne Gelände wie bisher: alles auf einer Ebene, kein Gelände gezeichnet', () => {
    const a = ortsmodell(m.koerper, { azimut: 225, hoehe: 30 }, { parzelle, fussabdruecke: m.fussabdruecke });
    expect(a.flaechen.some(x => x.koerper === 'gelaende')).toBe(false);
    expect(a.gelaendeLinie).toBeUndefined();
    for (const w of a.flaechen.filter(x => x.art === 'wand' && x.koerper !== 'nachbar')) for (const p of fussVon(w)) expect(p[2]).toBe(0);
  });
});
