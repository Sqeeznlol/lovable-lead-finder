import { describe, expect, it } from 'vitest';
import { ansichtsBlicke, ortsmodell, type Koerper3d } from '../ortsmodell';

// Jury 24. Dezember, Stäfa: die Ansichten mischten Fassade, schräg verkürzte Seiten und Dachflächen.
const haus: Koerper3d = { art: 'bestand', mitte: [0, 0], laenge: 14, tiefe: 10, richtung: 23, traufe: 8.7, first: 11.6, hoehe: 'annahme' };

describe('Ansicht streng senkrecht auf die Fassade', () => {
  const [giebel, traufe] = ansichtsBlicke(haus);
  it('Giebelansicht zeigt nur die Giebelwand, kein Dach', () => {
    const f = ortsmodell([haus], { azimut: giebel.azimut, hoehe: 0 }).flaechen;
    expect(f.filter(x => x.art.startsWith('wand'))).toHaveLength(1);
    expect(f.filter(x => x.art.startsWith('dach'))).toHaveLength(0);
    const xs = f.find(x => x.art.startsWith('wand'))!.punkte.map(p => p[0]);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(10, 5);
  });
  it('Traufansicht zeigt eine Wand und ein Dachband in voller Länge', () => {
    const f = ortsmodell([haus], { azimut: traufe.azimut, hoehe: 0 }).flaechen;
    expect(f.filter(x => x.art.startsWith('wand'))).toHaveLength(1);
    expect(f.filter(x => x.art.startsWith('dach'))).toHaveLength(1);
    // Die Mauer 14 m; das Dach steht seit dem 24. Dezember an jedem Giebel 0.40 m vor (Ortgang, wie dach.ts).
    const breite = (art: string) => { const xs = f.filter(x => x.art.startsWith(art)).flatMap(x => x.punkte.map(p => p[0])); return Math.max(...xs) - Math.min(...xs); };
    expect(breite('wand')).toBeCloseTo(14, 5);
    expect(breite('dach')).toBeCloseTo(14.8, 5);
  });
  it('benennt nach der Himmelsrichtung des Blicks', () => {
    expect(giebel.titel).toMatch(/^Ansicht (Süd|West|Südwest)/);
    expect(traufe.titel).toMatch(/\(Traufe\)$/);
  });
});
