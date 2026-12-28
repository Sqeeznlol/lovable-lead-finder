import { describe, expect, it } from 'vitest';
import { baufeld, seiten } from '@/lib/architekt/baufeld';
import { abstandPunktStrecke, flaecheMass, gemeinsam } from '@/lib/architekt/geometrie';
import type { Baufeld, Lage } from '@/lib/architekt/typen';
import { fall } from './faelle';

const strassenfront = (b: Baufeld) => b.grenze.filter(g => g.art !== 'nachbar').reduce((s, g) => s + g.laenge, 0);
const abzug = (b: Baufeld, titel: string) => b.abzuege.find(a => a.titel.startsWith(titel))?.m2 ?? 0;
/** Kein Punkt des Baufelds liegt einer Grenze näher, als ihr Abstand verlangt. */
function haeltAbstand(b: Baufeld) {
  for (const v of b.flaeche) for (const p of v[0]) for (const g of b.grenze) {
    if (g.abstand > 0) expect(abstandPunktStrecke(p, g.a, g.b)).toBeGreaterThan(g.abstand - 0.02);
  }
}

describe('Baufeld an den fünf Prüffällen (Lage vom 18. Dezember 2026)', () => {
  it('Dietlikerstrasse 50: 29.5 m an der Strasse, die Baulinie liegt 7 m dahinter und nimmt 206 m²', () => {
    const { lage, recht } = fall('dietliker50');
    const b = baufeld(lage, recht);
    expect(b.grundstueckM2).toBeCloseTo(833.9, 0);
    expect(strassenfront(b)).toBeCloseTo(29.5, 0);
    // An der Strasse steht eine Verkehrsbaulinie: sie tritt an die Stelle des Strassenabstands (§ 264 PBG).
    expect(b.grenze.filter(g => g.art !== 'nachbar').every(g => g.baulinie && g.abstand === 0)).toBe(true);
    expect(abzug(b, 'Vor der Verkehrsbaulinie')).toBeGreaterThan(200);
    expect(abzug(b, 'Vor der Verkehrsbaulinie')).toBeLessThan(212);
    expect(abzug(b, 'Abstand zu Strassen')).toBe(0);
    // Die Baulinie der anderen Strassenseite gilt für dieses Grundstück nicht: sonst blieben nur 58 m².
    // Freistehend bleiben 245 m²: das Haus nebenan steht auf der Grenze, zu ihm gelten 3.5 + 3.5 m im Streifen an der Strasse und
    // 5 + 3.5 m dahinter (§§ 271 und 274 PBG). Ohne sie waren es 313 m², und das Haus stand 4.9 m vor dem Nachbarhaus.
    expect(abzug(b, 'Gebäudeabstand zu Nachbarhäusern')).toBeGreaterThan(60);
    expect(b.m2).toBeGreaterThan(235);
    expect(b.m2).toBeLessThan(255);
    haeltAbstand(b);
  });

  it('Kloten Art. 56: im Streifen von 14 m hinter der Baulinie gelten zum Nachbarn 3.5 m, dahinter 5 m', () => {
    const { lage, recht } = fall('dietliker50');
    const zu2054 = baufeld(lage, recht).grenze.filter(g => g.nachbar === '2054');
    const vorn = zu2054.filter(g => g.abstand === 3.5).reduce((s, g) => s + g.laenge, 0);
    const hinten = zu2054.filter(g => g.abstand === 5).reduce((s, g) => s + g.laenge, 0);
    expect(vorn + hinten).toBeCloseTo(40.1, 0);
    expect(vorn).toBeGreaterThan(18);
    expect(hinten).toBeGreaterThan(3);
    expect(zu2054.find(g => g.abstand === 3.5)!.herkunft.quelle).toBe('Bauordnung Kloten, Art. 56 Abs. 1 (S. 17)');
    // Ohne diese Regel (L2 kennt sie nicht) gelten überall die 5 m bzw. 4.5 m.
    const ohne = baufeld(lage, { ...recht, anStrasse: null });
    expect(ohne.grenze.filter(g => g.art === 'nachbar').every(g => g.abstand === 5)).toBe(true);
    expect(ohne.m2).toBeLessThan(baufeld(lage, recht).m2);
  });

  it('der Mehrlängenzuschlag trifft die Grenzen, denen die lange Fassade zugewandt ist', () => {
    const { lage, recht } = fall('neubrunnen');
    const ohne = baufeld(lage, recht);
    const mit = baufeld(lage, recht, { haus: { richtung: (65 * Math.PI) / 180, laenge: 30, tiefe: 12, hoehe: 12 } });
    expect(mit.m2).toBeLessThan(ohne.m2 - 50);
    const abstaende = new Set(mit.grenze.filter(g => g.art === 'nachbar').map(g => Math.round(g.abstand * 100) / 100));
    // 30 m Fassade: 5 + 18 ÷ 3 = 11, begrenzt auf 10 m; im Streifen an der Strasse 3.5 + 6 = 9.5 m; die Schmalseite von 12 m bleibt bei 5 bzw. 3.5 m.
    expect([...abstaende].sort((a, b) => a - b).every(a => [3.5, 5, 9.5, 10].includes(a))).toBe(true);
    expect(abstaende.has(10) || abstaende.has(9.5)).toBe(true);
    expect(mit.grenze.some(g => g.grund.includes('Mehrlänge'))).toBe(true);
    haeltAbstand(mit);
  });

  it('Neubrunnenstrasse 15: an zwei Strassen, beide mit Baulinie', () => {
    const { lage, recht } = fall('neubrunnen');
    const b = baufeld(lage, recht);
    expect(strassenfront(b)).toBeCloseTo(87.3, 0);
    const s = seiten(b.grenze).filter(x => x.art === 'strasse');
    expect(s.map(x => x.nachbar).sort()).toEqual(['1767', '5653']);
    expect(s.every(x => x.baulinie)).toBe(true);
    expect(abzug(b, 'Vor der Verkehrsbaulinie')).toBeCloseTo(444, -1);
    expect(b.offen.join(' ')).toContain('Bahngebiet');
    haeltAbstand(b);
  });

  it('Bülach: die Baulinie von 1910 liegt 4.5 bis 4.7 m hinter der Strasse, näher als die 6 m des Kantons', () => {
    const { lage, recht } = fall('buelach');
    const b = baufeld(lage, recht);
    expect(strassenfront(b)).toBeCloseTo(22.7, 0);
    const tief = abzug(b, 'Vor der Verkehrsbaulinie') / strassenfront(b);
    expect(tief).toBeGreaterThan(4.3);
    expect(tief).toBeLessThan(4.8);
    haeltAbstand(b);
  });

  it('Maur: keine Baulinie an der Strasse, also 6 m nach der Bauordnung; der Gewässerraum bleibt frei', () => {
    const { lage, recht } = fall('maur');
    const b = baufeld(lage, recht);
    expect(strassenfront(b)).toBeCloseTo(44.7, 0);
    const strasse = b.grenze.filter(g => g.art === 'strasse');
    expect(strasse.every(g => !g.baulinie && g.abstand === 6)).toBe(true);
    expect(strasse[0].herkunft.quelle).toBe('Bauordnung Maur, Art. 28 Abs. 1 (S. 11)');
    expect(abzug(b, 'Vor der Verkehrsbaulinie')).toBe(0);
    expect(abzug(b, 'Abstand zu Strassen')).toBeGreaterThan(240);
    expect(lage.sperrflaechen).toHaveLength(1);
    expect(flaecheMass(gemeinsam(b.flaeche, lage.sperrflaechen[0].umriss))).toBeLessThan(0.01);
    haeltAbstand(b);
  });

  it('gemeinsames Projekt: die Grenze zwischen den Parzellen fällt weg, auch wenn ihre Ecken nur auf Zentimeter zusammenpassen', () => {
    const { lage, recht } = fall('dietliker50');
    const b = baufeld(lage, recht, { dazu: ['2056'] });
    expect(b.grundstueck).toHaveLength(1);
    expect(b.grundstueck[0]).toHaveLength(1);
    expect(b.grundstueckM2).toBeCloseTo(833.9 + 738.8, 0);
    expect(b.grenze.some(g => g.nachbar === '2056' || g.nachbar === '2055')).toBe(false);
    expect(strassenfront(b)).toBeCloseTo(29.5 + 20.4, 0);
    expect(b.flaeche).toHaveLength(1);
    // Zusammen ist das Feld viel grösser als die beiden einzeln (316 + 286 m²).
    expect(b.m2).toBeGreaterThan(780);
    haeltAbstand(b);
  });

  it('was nicht geladen ist, steht als Satz da und wird nicht geraten', () => {
    const { lage, recht } = fall('maur');
    const ohne: Lage = { ...lage, baulinien: [], luecken: ['Baulinien des Kantons liessen sich nicht laden: sie sind nicht eingerechnet.'] };
    expect(baufeld(ohne, recht).offen).toContain('Baulinien des Kantons liessen sich nicht laden: sie sind nicht eingerechnet.');
  });

  it('ohne eingelesene Abstände: 3.5 m rundum, das Feld ist grösser', () => {
    const { lage, recht } = fall('dietliker52');
    const knapp = baufeld(lage, { ...recht, grundabstand: { wert: 3.5, herkunft: { art: 'annahme', quelle: 'Kantonales Mindestmass' } }, anStrasse: null, mehrlaenge: [] });
    expect(knapp.grenze.filter(g => g.art === 'nachbar').every(g => g.abstand === 3.5)).toBe(true);
    expect(knapp.m2).toBeGreaterThan(baufeld(lage, recht).m2);
  });
});
