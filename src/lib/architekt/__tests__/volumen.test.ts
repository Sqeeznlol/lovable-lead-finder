import { describe, expect, it } from 'vitest';
import { flaecheMass, ohne, abstandStrecken } from '@/lib/architekt/geometrie';
import { grenzabstand } from '@/lib/architekt/baufeld';
import { bonusFuer, gelaendeBei, hauptseiteFuer, variante } from '@/lib/architekt/volumen';
import { volumenstudie, hauptvariante, HINWEIS } from '@/lib/architekt/studie';
import type { Baurecht, Lage, Variante } from '@/lib/architekt/typen';
import { fall } from './faelle';

const rechne = (name: Parameters<typeof fall>[0], art: Variante['art'], dazu: string[] = []) => {
  const f = fall(name);
  const v = variante(f.lage, f.recht, art, { dazu });
  if ('grund' in v) throw new Error(v.grund);
  return { ...f, v };
};
/** Jedes Haus steht ganz im Baufeld, das für seine Fassadenlängen gilt. */
function imFeld(v: Variante) {
  for (const k of v.koerper) expect(flaecheMass(ohne([[k.geschosse.find(g => g.art === 'voll')!.umriss]], v.baufeld.flaeche))).toBeLessThan(0.05);
}

describe('Volumen an den Prüffällen', () => {
  it('Neubrunnenstrasse 15 (1’888 m², W4): die Ausnützung hat Platz; Tims 2’100 m² erreicht sie ohne bewohntes Untergeschoss nicht', () => {
    const real = rechne('neubrunnen', 'realistisch').v, max = rechne('neubrunnen', 'maximal').v;
    expect(real.grundstueckM2).toBe(1888);
    expect(real.vollgeschosse).toBe(4);
    // Ausnützung 100 % ohne Bonus; mit dem Familienbonus (Art. 23) sind es als eigene Variante 1’888 × 1.1. Bis zum 27. Dezember rechnete ihn
    // jede Variante, und kein Wohnungsmix verdiente ihn.
    expect(real.ziffer.zulaessig).toBeCloseTo(1888, 1);
    expect(real.ziffer.bonusText).toBeNull();
    const familien = rechne('neubrunnen', 'familien').v;
    expect(familien.ziffer.zulaessig).toBeCloseTo(2076.8, 1);
    expect(familien.ziffer.bonusText).toContain('Familienwohnungen +10 %');
    expect(real.begrenzt).toBe('ziffer');
    expect(real.ziffer.erreicht).toBeCloseTo(1888, 0);
    expect(real.koerper).toHaveLength(1);
    expect(real.koerper[0].tiefe).toBeLessThanOrEqual(15);
    // Attika und Untergeschoss zählen nicht an die Ausnützung (§ 255 PBG): darum mehr Fläche als Ausnützung mal Grundstück.
    expect(real.innen).toBeGreaterThan(real.ziffer.erreicht);
    expect(real.innenFrei).toBeCloseTo(real.innen - real.ziffer.erreicht, 6);
    expect(real.hnf).toBeGreaterThan(1695 / 1.1);
    expect(real.hnf).toBeLessThan(1888);
    // Bis zum 24. Dezember zählte «maximal» ein Untergeschoss als Wohnraum (2'230 m²), das niemand belichtet hatte: das
    // Gelände fällt unter dem Haus nicht um ein Geschoss. Jetzt ist es Keller.
    expect(max.hnf).toBeCloseTo(real.hnf, 0);
    expect(max.koerper[0].geschosse[0]).toMatchObject({ art: 'unter', von: -3, bis: 0, anrechenbar: 0, nurNebenraeume: true });
    expect(max.satz).not.toContain('Untergeschoss');
    expect(max.pruefen.join(' ')).toContain('Gerechnet ist darin kein Wohnraum');
    imFeld(real); imFeld(max);
  });

  it('die Geschosse stehen als Körper da: Vollgeschosse übereinander, das Attika an den Längsseiten um seine Höhe zurück (altes Recht)', () => {
    const k = rechne('neubrunnen', 'realistisch').v.koerper[0];
    // Das Gelände fällt unter dem Haus um über 2 m: darunter ein Keller ohne Wohnräume (HANG in volumen.ts).
    expect(k.geschosse.map(g => g.name)).toEqual(['Untergeschoss mit Keller und Technik', 'Erdgeschoss', '1. Obergeschoss', '2. Obergeschoss', '3. Obergeschoss', 'Attika']);
    expect(k.geschosse.map(g => [g.von, g.bis])).toEqual([[-3, 0], [0, 3], [3, 6], [6, 9], [9, 12], [12, 15]]);
    expect(k.geschosse[0]).toMatchObject({ nurNebenraeume: true, anrechenbar: 0 });
    expect(k.hoehe).toBe(12);
    const voll = k.geschosse[1], attika = k.geschosse[5];
    expect(voll.gf).toBeCloseTo(k.laenge * k.tiefe, 6);
    expect(voll.innen).toBeCloseTo((k.laenge - 0.8) * (k.tiefe - 0.8), 6);
    expect(attika.gf).toBeCloseTo(k.laenge * (k.tiefe - 6), 6);
    expect(attika.anrechenbar).toBe(0);
    // Das Gelände unter dem Haus: zwischen dem tiefsten und dem höchsten Punkt der Parzelle (453.6 bis 458.8 m).
    expect(k.kote).toBeGreaterThan(453.6);
    expect(k.kote).toBeLessThan(458.8);
  });

  it('Maur (neues Recht): das Attika springt nur um die halbe Höhe zurück, zwei Geschosse bleiben unter 8.1 m Fassadenhöhe', () => {
    const { v, recht } = rechne('maur', 'realistisch');
    expect(recht.fassung).toBe('neu');
    expect(v.vollgeschosse).toBe(2);
    expect(v.koerper[0].hoehe).toBeLessThanOrEqual(8.1);
    const k = v.koerper[0], attika = k.geschosse.find(g => g.art === 'attika')!;
    expect(attika.gf).toBeCloseTo(k.laenge * (k.tiefe - 3), 6);
    expect(v.begrenzt).toBe('ziffer');
    expect(v.ziffer.zulaessig).toBeCloseTo(1127 * 0.45, 6);
    expect(v.ziffer.bonusText).toBeNull();
    expect(k.laenge).toBeLessThanOrEqual(45);
    expect(v.annahmen.find(a => a.titel === 'Hauptwohnseite')!.herkunft.quelle).toContain('Sektor Südost bis Südwest');
    imFeld(v);
  });

  it('Bülach (Baumasse, keine Vollgeschosse in der Bauordnung): drei Geschosse passen in 10.5 m; auf 538 m² begrenzt das Baufeld', () => {
    const { v } = rechne('buelach', 'realistisch');
    expect(v.ziffer.art).toBe('BMZ');
    expect(v.ziffer.zulaessig).toBeCloseTo(538 * 3, 6);
    expect(v.vollgeschosse).toBe(3);
    expect(v.annahmen[0]).toMatchObject({ titel: 'Vollgeschosse', herkunft: { art: 'annahme' } });
    expect(v.ziffer.erreicht).toBeCloseTo(v.volumen, 6);
    expect(v.volumen).toBeLessThanOrEqual(538 * 3 + 0.5);
    expect(v.begrenzt).toBe('baufeld');
    expect(v.satz).toContain('mehr bringt die Studie mit rechteckigen Häusern zwischen den Abständen nicht unter');
    imFeld(v);
  });

  it('eine kleine Parzelle allein schöpft die Ausnützung nicht aus: darum das gemeinsame Projekt', () => {
    const allein50 = rechne('dietliker50', 'realistisch').v, allein52 = rechne('dietliker52', 'realistisch').v;
    const zusammen = rechne('dietliker50', 'realistisch', ['2056']).v;
    expect(allein50.begrenzt).toBe('baufeld');
    expect(allein52.begrenzt).toBe('baufeld');
    expect(zusammen.parzellen).toEqual(['2055', '2056']);
    expect(zusammen.grundstueckM2).toBe(834 + 739);
    expect(zusammen.ziffer.zulaessig).toBeCloseTo(1573, 6);
    expect(zusammen.hnf).toBeGreaterThan((allein50.hnf + allein52.hnf) * 1.4);
    imFeld(zusammen);
  });

  it('Dietlikerstrasse 50 und 52 gegen die vier Studienaufträge (1’895 bis 2’058 m²): die Studie setzt Rechtecke und bleibt darunter', () => {
    const real = rechne('dietliker50', 'realistisch', ['2056']).v, max = rechne('dietliker50', 'maximal', ['2056']).v;
    // Festgehalten, nicht beschönigt: realistisch rund drei Viertel der Ausnützung, im Höchstfall rund neun Zehntel.
    expect(real.ziffer.erreicht / real.ziffer.zulaessig).toBeGreaterThan(0.7);
    expect(real.ziffer.erreicht / real.ziffer.zulaessig).toBeLessThan(0.85);
    expect(max.ziffer.erreicht / max.ziffer.zulaessig).toBeGreaterThan(0.85);
    // Ohne das unbelichtete Untergeschoss 1'399 statt über 1'600 m² (24. Dezember).
    expect(max.hnf).toBeGreaterThan(1350);
    expect(max.hnf).toBeLessThan(1895);
    expect(real.hnf).toBeLessThan(max.hnf);
  });

  it('nichts wird über die Ziffer hinaus gebaut, in keinem Fall und keiner Variante', () => {
    for (const name of ['dietliker50', 'dietliker52', 'neubrunnen', 'buelach', 'maur'] as const) for (const art of ['realistisch', 'maximal'] as const) {
      const { v, recht } = rechne(name, art);
      expect(v.ziffer.erreicht, `${name} ${art}`).toBeLessThanOrEqual(v.ziffer.zulaessig + 0.5);
      for (const k of v.koerper) {
        expect(k.hoehe).toBeLessThanOrEqual(recht.hoehe!.wert + 1e-9);
        if (recht.gebaeudelaenge) expect(k.laenge).toBeLessThanOrEqual(recht.gebaeudelaenge.wert + 1e-9);
        expect(k.tiefe).toBeLessThanOrEqual(art === 'maximal' ? 22 : 15);
        expect(k.laenge).toBeGreaterThanOrEqual(k.tiefe - 1e-9);
      }
    }
  });
});

describe('mehrere Häuser', () => {
  // Ein erfundenes Grundstück von 80 × 40 m an einer Strasse im Süden, ohne Baulinie.
  const rechteck = (x0: number, y0: number, x1: number, y1: number): [number, number][] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const lage: Lage = {
    stand: '2026-12-18', umkreis: 40,
    parzelle: { nummer: '1', egrid: null, bfs: null, flaeche: 3200, umriss: [[rechteck(0, 0, 80, 40)]] },
    nachbarn: [], boden: [{ art: 'strasse', text: 'Strasse, Weg', egid: null, umriss: [[rechteck(-20, -10, 100, 0)]] }],
    unterirdisch: [], baulinien: [], abstandslinien: [], sperrflaechen: [], festlegungen: [], gelaende: [], luecken: [],
  };
  const recht: Baurecht = { ...fall('neubrunnen').recht, anStrasse: null, bonus: null, gebaeudelaenge: { wert: 25, herkunft: { art: 'annahme', quelle: 'Test' } } };

  it('wo ein Haus die Ziffer nicht fasst, kommen weitere dazu, im Abstand der Summe beider Grenzabstände (§ 271 PBG)', () => {
    const v = variante(lage, recht, 'realistisch');
    if ('grund' in v) throw new Error(v.grund);
    expect(v.koerper.length).toBeGreaterThanOrEqual(2);
    for (const k of v.koerper) expect(k.laenge).toBeLessThanOrEqual(25 + 1e-9);
    for (let i = 0; i < v.koerper.length; i++) for (let j = i + 1; j < v.koerper.length; j++) {
      const a = v.koerper[i].geschosse[0].umriss, b = v.koerper[j].geschosse[0].umriss;
      let d = Infinity;
      for (let p = 0; p < 4; p++) for (let q = 0; q < 4; q++) d = Math.min(d, abstandStrecken(a[p], a[(p + 1) % 4], b[q], b[(q + 1) % 4]));
      // Mindestens zweimal der Grundabstand von 5 m.
      expect(d).toBeGreaterThanOrEqual(2 * grenzabstand(recht, 12) - 0.05);
    }
    expect(v.pruefen.join(' ')).toContain('§ 271 PBG');
    expect(v.koerper.every(k => k.kote === null)).toBe(true);
  });

  it('eine Zone ohne Ziffer oder ein Grundstück ohne Platz: ein Satz statt einer Zahl', () => {
    expect(variante(lage, { ...recht, ziffer: null }, 'realistisch')).toEqual({ grund: 'Die Zone nennt weder Ausnützungs- noch Baumassenziffer.' });
    const schmal: Lage = { ...lage, parzelle: { ...lage.parzelle, flaeche: 640, umriss: [[rechteck(0, 0, 80, 8)]] } };
    const v = variante(schmal, recht, 'realistisch');
    expect('grund' in v && v.grund).toBe('Zwischen den Abständen bleibt kein Baufeld.');
  });
});

describe('Helfer und die Studie als Ganzes', () => {
  it('von zwei Boni zählt der grössere; der Arealbonus erst ab der Arealfläche', () => {
    const r = fall('neubrunnen').recht;
    // Den Familienbonus gibt es nur für die Variante, deren Mix ihn verdienen muss (Art. 23, rechtspruefung.ts).
    expect(bonusFuer(r, 1888)).toEqual({ wert: 0, text: null });
    expect(bonusFuer(r, 1888, true)).toMatchObject({ wert: 0.1 });
    expect(bonusFuer(r, 1888, true).text).toContain('Familienwohnungen');
    const maur = fall('maur').recht;
    expect(bonusFuer(maur, 1127)).toEqual({ wert: 0, text: null });
    expect(bonusFuer(maur, 4200).text).toMatch(/^Arealüberbauung \+10 % \(ab 4.000 m²; Bauordnung Maur/);
  });

  it('die Hauptwohnseite ist die Längsseite, die mehr nach Süden schaut', () => {
    // Haus in Ost-West-Richtung: die Südseite, Normale zeigt nach Süden (−90°).
    expect(Math.sin(hauptseiteFuer(0))).toBeCloseTo(-1, 9);
    expect(Math.sin(hauptseiteFuer(Math.PI / 6))).toBeLessThan(0);
    // Haus in Nord-Süd-Richtung: nach Westen.
    expect(Math.cos(hauptseiteFuer(Math.PI / 2))).toBeCloseTo(-1, 9);
  });

  it('das Gelände an einem Punkt liegt zwischen den geladenen Höhen', () => {
    const { lage } = fall('dietliker50');
    const h = gelaendeBei(lage, lage.gelaende[lage.gelaende.length - 1].punkt);
    expect(h).toBe(475.9);
    expect(gelaendeBei({ gelaende: [] }, [0, 0])).toBeNull();
  });

  it('die Studie: Baurecht, Baufeld, zwei Varianten, Nachbarn zum Dazunehmen, und der Satz, was sie ist', () => {
    const f = fall('dietliker50');
    const s = volumenstudie(f.lage, f.zone, 'ZH');
    expect(HINWEIS).toBe('Volumenstudie, ersetzt kein Baugesuch.');
    expect(s.varianten.map(v => v.art)).toEqual(['realistisch', 'maximal']);
    expect(hauptvariante(s)?.art).toBe('realistisch');
    // Wer angrenzt, ohne die Strasse: die vier Nachbarn, der mit der längsten gemeinsamen Grenze zuerst.
    expect(s.nachbarn.map(n => n.nummer).sort()).toEqual(['2054', '2056', '2057']);
    expect(s.nachbarn[0].nummer).toBe('2054');
    expect(s.nachbarn.find(n => n.nummer === '2056')).toMatchObject({ flaeche: 739 });
    expect(s.grundlagen.join('; ')).toContain('Bau- und Zonenordnung der Stadt Kloten vom 15. Juni 2013, Stand 2. Februar 2019');
    expect(s.grundlagen.join('; ')).toContain('in der Fassung bis 28. Februar 2017');
    expect(s.grundlagen.join('; ')).toContain('Stand 18.12.2026');
    const zusammen = volumenstudie(f.lage, f.zone, 'ZH', null, { dazu: ['2056', '9999'] });
    expect(zusammen.dazu).toEqual(['2056']);
    expect(hauptvariante(zusammen)!.grundstueckM2).toBe(1573);
    // Kein Feld und kein Wort für Eigentümer, nirgends im Ergebnis.
    expect(JSON.stringify(s)).not.toMatch(/eigent|owner|besitzer/i);
  });
});
