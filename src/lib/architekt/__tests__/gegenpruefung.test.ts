/**
 * Was die Gegenprüfung vom 18. Dezember 2026 an Baufeld und Volumen fand, je Fehler ein erfundenes Grundstück, an
 * dem er sich zeigte. Die Zahlen sind von Hand nachgerechnet (Rechtecke), nicht aus dem Programm übernommen.
 */
import { describe, expect, it } from 'vitest';
import { ausGeoJson, enthaelt, flaecheMass, groesstesRechteck, hauptrichtungen, ohne, type Punkt } from '@/lib/architekt/geometrie';
import { baufeld, grenzabstand, seiten, strassenseite } from '@/lib/architekt/baufeld';
import { variante } from '@/lib/architekt/volumen';
import { volumenstudie } from '@/lib/architekt/studie';
import { hauptzone, punktInParzelle, zonenAnteile } from '@/lib/architekt/studie-daten';
import { punktInGeoJson } from '@/lib/machbarkeit-daten';
import type { Abstandslinie, Baurecht, BodenArt, Lage, Variante } from '@/lib/architekt/typen';
import { fall } from './faelle';

const q = (x0: number, y0: number, x1: number, y1: number): Punkt[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
function lageAus(o: { parzelle: Punkt[]; boden?: [BodenArt, Punkt[]][]; baulinien?: Punkt[][]; linien?: [Abstandslinie['art'], Punkt[]][]; nachbarn?: [string, Punkt[]][]; gewaesserraum?: Punkt[][] }): Lage {
  const flaeche = (r: Punkt[]) => Math.round(flaecheMass([[r]]));
  return {
    stand: '2026-12-18', umkreis: 40,
    parzelle: { nummer: '1', egrid: null, bfs: null, flaeche: flaeche(o.parzelle), umriss: [[o.parzelle]] },
    nachbarn: (o.nachbarn ?? []).map(([nummer, r]) => ({ nummer, egrid: null, bfs: null, flaeche: flaeche(r), umriss: [[r]] })),
    boden: (o.boden ?? []).map(([art, r]) => ({ art, text: art, egid: null, umriss: [[r]] })),
    unterirdisch: [],
    // Die Wirkseite schaut zur Strasse, wie beim Kanton; sie hängt an der Laufrichtung der Punkte.
    baulinien: (o.baulinien ?? []).map(linie => ({ linie, wirkseite: strassenseite(linie, p => (o.boden ?? []).some(([art, r]) => art === 'strasse' && enthaelt([[r]], p))) > 0 ? 'links' as const : 'rechts' as const, typ: 'Baulinie.Verkehr', verkehr: true, zustaendigkeit: 'kommunal' as const, datum: null, dokument: null })),
    abstandslinien: (o.linien ?? []).map(([art, linie]) => ({ art, linie, wirkseite: null, dokument: null })),
    sperrflaechen: (o.gewaesserraum ?? []).map(r => ({ art: 'gewaesserraum' as const, text: 'Gewässerraum', umriss: [[r]], dokument: null })),
    festlegungen: [], gelaende: [], luecken: [],
  };
}
const SUED: [BodenArt, Punkt[]] = ['strasse', q(-20, -10, 120, 0)];
const maur = () => fall('maur').recht;
const kloten = () => fall('neubrunnen').recht;
const buelach = () => fall('buelach').recht;
const rechne = (lage: Lage, recht: Baurecht, art: Variante['art'] = 'realistisch') => {
  const v = variante(lage, recht, art);
  if ('grund' in v) throw new Error(v.grund);
  return v;
};
const frontMitBaulinie = (lage: Lage, recht: Baurecht) => seiten(baufeld(lage, recht).grenze).filter(s => s.baulinie).reduce((s, x) => s + x.laenge, 0);

describe('Baulinien', () => {
  it('eine Baulinie gilt nur, wo sie steht: daneben gelten die 6 m zur Strasse (vorher erbte die ganze Front die Linie)', () => {
    // 60 × 30 m, Strasse im Süden, Baulinie 4 m hinter der Grenze nur an 20 der 60 m. Nachbarn 4 m (Maur).
    for (const linie of [[[0, 4], [20, 4]], [[40, 4], [60, 4]]] as Punkt[][]) {
      const lage = lageAus({ parzelle: q(0, 0, 60, 30), boden: [SUED], baulinien: [linie] });
      expect(frontMitBaulinie(lage, maur())).toBeLessThanOrEqual(26);
      // 52 × 20 m hinter 6 m, dazu 2 m mehr Tiefe an den rund 20 m mit Baulinie: rund 1’075 m².
      const m2 = baufeld(lage, maur()).m2;
      expect(m2).toBeGreaterThan(1060);
      expect(m2).toBeLessThan(1090);
    }
  });

  it('die Baulinie der Hauptstrasse gilt nicht für die Querstrasse, auch wenn sie über die Mündung weiterläuft', () => {
    // Eckparzelle 30 × 30 m: im Süden Baulinie 4 m, im Osten Strasse ohne Baulinie (6 m), Nachbarn im Westen und Norden 4 m.
    const ost: [BodenArt, Punkt[]] = ['strasse', q(30, -10, 40, 50)];
    for (const bis of [45, 30, 27]) {
      const lage = lageAus({ parzelle: q(0, 0, 30, 30), boden: [SUED, ost], baulinien: [[[-5, 4], [bis, 4]]] });
      const f = baufeld(lage, maur());
      // x von 4 bis 24, y von 4 bis 26: 20 × 22 = 440 m².
      expect(f.m2, `Baulinie bis x = ${bis}`).toBeGreaterThan(436);
      expect(f.m2, `Baulinie bis x = ${bis}`).toBeLessThan(444);
    }
  });

  it('an der Strassenecke bleibt vor der Baulinie nichts stehen: ein Knick nach aussen, und zwei Linien, die sich treffen', () => {
    const ost: [BodenArt, Punkt[]] = ['strasse', q(30, -10, 40, 50)];
    const faelle: Punkt[][][] = [
      [[[0, 4], [26, 4], [26, 30]]],
      [[[0, 4], [26, 4]], [[26, 4], [26, 30]]],
      [[[0, 4], [26, 4]], [[26, 30], [26, 4]]],
    ];
    for (const baulinien of faelle) {
      const f = baufeld(lageAus({ parzelle: q(0, 0, 30, 30), boden: [SUED, ost], baulinien }), maur());
      expect(f.flaeche).toHaveLength(1);
      // Zwischen den Baulinien und 4 m zu den Nachbarn: 22 × 22 = 484 m².
      expect(f.m2).toBeGreaterThan(482);
      expect(f.m2).toBeLessThan(486);
    }
    // Am Prüffall blieb ein Rest von 0.26 m² an der Strassengrenze stehen.
    const n = fall('neubrunnen');
    expect(baufeld(n.lage, n.recht).flaeche).toHaveLength(1);
  });

  it('eine Strassenparzelle ist als Ganzes Strasse, auch wo vor der Grenze Rabatte liegt: die Front zerfällt nicht', () => {
    const b = fall('buelach');
    const front = seiten(baufeld(b.lage, b.recht, { dazu: ['7519', '2703'] }).grenze);
    expect(front.filter(s => s.art === 'nachbar' && s.laenge < 5)).toHaveLength(0);
    expect(front.length).toBeLessThanOrEqual(12);
  });
});

describe('Wald und Gewässer', () => {
  // 40 × 40 m, Strasse im Süden (6 m), Nachbarn 4 m: ohne Linie 32 × 30 = 960 m².
  it('die Waldabstandslinie liegt 30 m vor dem Wald und zählt trotzdem (Proben bis 9 m erreichten den Wald nie)', () => {
    for (const waldAb of [60, 45, 38]) {
      const lage = lageAus({ parzelle: q(0, 0, 40, 40), boden: [SUED, ['wald', q(-50, waldAb, 90, waldAb + 60)]], linien: [['waldabstand', [[-10, 30], [50, 30]]]] });
      const f = baufeld(lage, maur());
      // Hinter der Linie (y über 30) wird nicht gebaut: 32 × 24 = 768 m².
      expect(f.m2, `Wald ab y = ${waldAb}`).toBeCloseTo(768, 0);
      expect(f.abzuege.map(a => a.titel)).toContain('Vor der Waldabstandslinie');
    }
  });

  it('quert eine Abstandslinie das Grundstück und ist ihre Seite nicht erkennbar, steht es da: auch wenn kein Stützpunkt im Grundstück liegt', () => {
    const lage = lageAus({ parzelle: q(0, 0, 40, 40), boden: [SUED], linien: [['waldabstand', [[-10, 30], [50, 30]]]] });
    expect(baufeld(lage, maur()).offen.join(' ')).toContain('Waldabstandslinie quert das Grundstück');
  });

  it('die Gewässerabstandslinie des anderen Ufers sperrt nicht über den Bach hinweg', () => {
    // Parzelle y 10 bis 50, Strasse im Norden, Bach y 4 bis 8, eigene Linie y = 12, die des anderen Ufers y = -1.
    const boden: [BodenArt, Punkt[]][] = [['strasse', q(-20, 50, 60, 60)], ['gewaesser', q(-20, 4, 60, 8)]];
    const eigene: [Abstandslinie['art'], Punkt[]] = ['gewaesserabstand', [[-10, 12], [50, 12]]];
    const drueben: [Abstandslinie['art'], Punkt[]] = ['gewaesserabstand', [[-10, -1], [50, -1]]];
    for (const linien of [[eigene], [eigene, drueben]]) {
      // Der Gewässerraum ist festgelegt und liegt neben der Parzelle: so zählt hier nur die Abstandslinie.
      const f = baufeld(lageAus({ parzelle: q(0, 10, 40, 50), boden, linien, gewaesserraum: [q(-20, 2, 60, 10)] }), maur());
      expect(f.m2).toBeCloseTo(960, 0);
      expect(f.abzuege.filter(a => a.titel === 'Vor der Gewässerabstandslinie').map(a => Math.round(a.m2))).toEqual([80]);
    }
  });

  it('ein Bach ohne festgelegten Gewässerraum: der Uferstreifen von 8 m plus Breite der Gerinnesohle geht ab, und die Studie sagt es', () => {
    // Bach y 4 bis 8 über 80 m: Fläche 320 m², Umfang 168 m, geschätzte Breite 3.8 m, Streifen 11.8 m ab dem Ufer (bis y = 19.8).
    const boden: [BodenArt, Punkt[]][] = [['strasse', q(-20, 50, 60, 60)], ['gewaesser', q(-20, 4, 60, 8)]];
    const f = baufeld(lageAus({ parzelle: q(0, 10, 40, 50), boden }), maur());
    // x von 4 bis 36, y von 19.8 bis 44: 32 × 24.2 = 774 m².
    expect(f.m2).toBeGreaterThan(768);
    expect(f.m2).toBeLessThan(780);
    expect(f.abzuege.find(a => a.titel === 'Uferstreifen am Gewässer')!.herkunft.art).toBe('annahme');
    expect(f.offen.join(' ')).toContain('ohne festgelegten Gewässerraum');
  });

  it('der Gewässerraum heisst, wie der Kanton ihn nennt, nicht «Gewässerraum Gewässerraum …»', () => {
    const m = fall('maur');
    const titel = baufeld(m.lage, m.recht).abzuege.map(a => a.titel);
    expect(titel).toContain('Gewässerraum Dattenbach');
    expect(titel.join(' ')).not.toMatch(/Gewässerraum Gewässerraum/);
  });
});

describe('über 12 m Höhe (§ 270 Abs. 2 PBG)', () => {
  it('rückwärtig gilt die Mehrhöhe auch auf einem flachen Grundstück; ausgenommen ist nur die seitliche Grenze in den ersten 20 m', () => {
    // 30 m breit, 18 m tief, Baulinie auf der Strassengrenze: die hintere Grenze liegt keine 20 m hinter der Bauflucht.
    const lage = lageAus({ parzelle: q(0, 0, 30, 18), boden: [SUED], baulinien: [[[-5, 0], [35, 0]]] });
    const g = baufeld(lage, { ...kloten(), anStrasse: null }, { haus: { richtung: 0, laenge: 12, tiefe: 10, hoehe: 15 } }).grenze.filter(x => x.art === 'nachbar');
    const hinten = g.filter(x => Math.abs(x.a[1] - 18) < 1e-6 && Math.abs(x.b[1] - 18) < 1e-6);
    const seitlich = g.filter(x => !hinten.includes(x));
    expect(hinten.length).toBeGreaterThan(0);
    // 3.5 m + (15 m - 12 m) = 6.5 m.
    for (const x of hinten) expect(x.abstand).toBeCloseTo(6.5, 6);
    for (const x of seitlich) expect(x.abstand).toBeLessThan(6.5);
  });
});

describe('Volumen', () => {
  const GROESSEN: [number, number][] = [[18, 17], [19, 17], [20, 17], [20, 20], [18, 22], [18, 45], [24, 26], [30, 30], [40, 25], [26, 110]];

  it('nichts wird über die Ziffer hinaus gebaut, auch nicht das kleinste Haus auf einem kleinen Grundstück', () => {
    const rechte: [string, Baurecht][] = [['Maur', maur()], ['Kloten W4', kloten()], ['Kloten, 33 %', { ...kloten(), ziffer: { ...kloten().ziffer!, wert: 0.33 }, vollgeschosse: { ...kloten().vollgeschosse!, wert: 2 }, bonus: null }], ['Bülach', buelach()]];
    for (const [name, recht] of rechte) for (const [b, t] of GROESSEN) for (const art of ['realistisch', 'maximal'] as const) {
      const v = variante(lageAus({ parzelle: q(0, 0, b, t), boden: [SUED], baulinien: [[[-5, 0], [b + 5, 0]]] }), recht, art);
      if ('grund' in v) continue;
      expect(v.ziffer.erreicht, `${name} ${b} × ${t} m ${art}: ${v.satz}`).toBeLessThanOrEqual(v.ziffer.zulaessig + 0.5);
      for (const k of v.koerper) expect(k.tiefe, `${name} ${b} × ${t} m ${art}`).toBeGreaterThanOrEqual(9 - 1e-6);
    }
  }, 120000);

  it('18 × 17 m in Maur: zwei Vollgeschosse im kleinsten Haus wären 150.9 von 137.7 m²; die Studie baut eines und sagt es', () => {
    const v = rechne(lageAus({ parzelle: q(0, 0, 18, 17), boden: [SUED], baulinien: [[[-5, 0], [23, 0]]] }), maur());
    expect(v.ziffer.zulaessig).toBeCloseTo(137.7, 1);
    expect(v.vollgeschosse).toBe(1);
    expect(v.annahmen[0]).toMatchObject({ titel: 'Vollgeschosse' });
    expect(v.annahmen[0].wert).toContain('1 statt 2');
    expect(v.satz).not.toContain('ausgeschöpft');
  });

  it('zwischen zwei Häusern liegt vor einer Hauptwohnseite der grosse Grundabstand (Maur, Bülach)', () => {
    let geprueft = 0;
    for (const [recht, b, t] of [[maur(), 50, 70], [maur(), 60, 80], [buelach(), 75, 75]] as [Baurecht, number, number][]) {
      const v = rechne(lageAus({ parzelle: q(0, 0, b, t), boden: [SUED] }), recht);
      for (const a of v.koerper) for (const z of v.koerper) {
        if (a === z) continue;
        // Wohin die Hauptwohnseite von `a` schaut, und ob `z` davor steht.
        const quer = [-Math.sin(a.richtung), Math.cos(a.richtung)], laengs = [Math.cos(a.richtung), Math.sin(a.richtung)];
        const sued = quer[1] < -0.2 || (Math.abs(quer[1]) <= 0.2 && quer[0] < 0) ? quer : [-quer[0], -quer[1]];
        const ecken = z.geschosse[0].umriss.map(p => ({ vor: (p[0] - a.mitte[0]) * sued[0] + (p[1] - a.mitte[1]) * sued[1] - a.tiefe / 2, neben: Math.abs((p[0] - a.mitte[0]) * laengs[0] + (p[1] - a.mitte[1]) * laengs[1]) }));
        if (!ecken.every(e => e.vor > 0) || !ecken.some(e => e.neben < a.laenge / 2)) continue;
        const luecke = Math.min(...ecken.map(e => e.vor));
        expect(luecke).toBeGreaterThanOrEqual(grenzabstand(recht, a.laenge, { gross: true, hoehe: a.hoehe }) + recht.grundabstand.wert - 0.05);
        geprueft++;
      }
    }
    expect(geprueft).toBeGreaterThan(0);
  }, 120000);

  it('bei mehreren Häusern liegt jedes im Baufeld, das die Variante zeigt', () => {
    for (const [name, dazu] of [['buelach', ['2703']], ['dietliker50', ['2057']]] as const) {
      const f = fall(name);
      const v = variante(f.lage, f.recht, 'realistisch', { dazu: [...dazu] });
      if ('grund' in v) throw new Error(v.grund);
      for (const k of v.koerper) expect(flaecheMass(ohne([[k.geschosse.find(g => g.art === 'voll')!.umriss]], v.baufeld.flaeche)), `${name}: ${v.satz}`).toBeLessThan(0.05);
    }
  });

  it('der Satz sagt nicht «mehr hat keinen Platz», wenn nur die Annahmen der Studie begrenzen', () => {
    const v = rechne(lageAus({ parzelle: q(0, 0, 120, 100), boden: [SUED] }), maur());
    expect(v.koerper).toHaveLength(3);
    expect(v.begrenzt).toBe('baufeld');
    expect(v.satz).toContain('mehr bringt die Studie mit höchstens drei rechteckigen Häusern zwischen den Abständen nicht unter');
    expect(v.annahmen.find(a => a.titel === 'Grundriss der Häuser')!.wert).toContain('höchstens 3 Häuser');
  }, 120000);

  it('die Arealüberbauung zählt auch bei der Baumasse (Bülach: +10 % ab 5’000 m² in der WG 3.0A)', () => {
    const recht = buelach();
    const v = rechne(lageAus({ parzelle: q(0, 0, 75, 75), boden: [SUED] }), recht);
    const b = recht.bonus!;
    expect(b.areal).toBeGreaterThan(0);
    expect(v.ziffer.zulaessig).toBeCloseTo(recht.ziffer!.wert * 5625 * (5625 >= b.arealAb! ? 1 + b.areal : 1), 3);
    if (5625 >= b.arealAb!) expect(v.annahmen.map(a => a.titel)).toContain('Bonus auf die Baumasse');
  }, 120000);

  it('Maur W1/25: ohne anrechenbares Untergeschoss gelten 30 % (Art. 34); «maximal» auch, wo das Untergeschoss kein Licht hätte', () => {
    const recht: Baurecht = { ...maur(), ziffer: { ...maur().ziffer!, wert: 0.25, ohneUntergeschoss: { wert: 0.3, herkunft: { art: 'amtlich', quelle: 'Bauordnung Maur, Art. 34 (S. 12)' } } }, untergeschosse: { wert: 1, herkunft: { art: 'amtlich', quelle: 'Test' } } };
    const lage = lageAus({ parzelle: q(0, 0, 24, 26), boden: [SUED] });
    const real = rechne(lage, recht), max = rechne(lage, recht, 'maximal');
    expect(real.ziffer.zulaessig).toBeCloseTo(624 * 0.3, 6);
    expect(real.annahmen.find(a => a.titel === 'Ausnützungsziffer')!.wert).toContain('30 % statt 25 %');
    // Auf ebenem Land liegt das Untergeschoss im Erdreich: es ist Keller, nicht anrechenbar, also gilt die höhere Ziffer.
    expect(max.ziffer.zulaessig).toBeCloseTo(624 * 0.3, 6);
    expect(max.koerper[0].geschosse[0].nurNebenraeume).toBe(true);
  });

  it('unter einer Gesamthöhe muss auch das Attika Platz haben', () => {
    const k = kloten();
    const lage = lageAus({ parzelle: q(0, 0, 40, 40), boden: [SUED] });
    const mit = rechne(lage, k);
    expect(mit.koerper[0].geschosse.some(g => g.art === 'attika')).toBe(true);
    const ohneDach = rechne(lage, { ...k, hoehe: { ...k.hoehe!, name: 'Gesamthöhe', wert: 12 } });
    expect(ohneDach.koerper[0].geschosse.some(g => g.art === 'attika')).toBe(false);
    expect(ohneDach.satz).not.toContain('Attika');
  });

  it('«und Attika» steht nur ohne Einschränkung da, wenn jedes Haus eine hat', () => {
    const f = fall('buelach');
    const v = variante(f.lage, f.recht, 'realistisch', { dazu: ['7519', '2703'] });
    if ('grund' in v) throw new Error(v.grund);
    const mit = v.koerper.filter(k => k.geschosse.some(g => g.art === 'attika')).length;
    if (mit === v.koerper.length) expect(v.satz).toContain('und Attika');
    else if (mit > 0) expect(v.satz).toContain('und Attika, wo das Haus tief genug ist');
    else expect(v.satz).not.toContain('Attika');
  });
});

describe('die Zone über die ganze Parzelle', () => {
  const zone = (abk: string, code: string, az: number | null, ring: Punkt[], rechtsstatus = 'inKraft') => ({
    properties: { typ_gde_abkuerzung: abk, typ_gde_bezeichnung: abk, typ_zh_code: code, ausnuetzungsziffer_max: az, rechtsstatus },
    geometry: { type: 'Polygon', coordinates: [[...ring, ring[0]]] },
  });
  const bauzone = fall('maur').zone;
  // «C11» bis «C14» sind beim Kanton die Bauzonen (istBauzoneZh); «C21» ist Landwirtschaft.

  it('gewinkelte Parzelle: gerechnet wird die Zone mit dem grössten Anteil, nicht die am Schwerpunkt', () => {
    // Ein L: 40 × 5 m und 5 × 55 m. Der Schwerpunkt liegt daneben; ein Punkt in der Parzelle wird trotzdem gefunden.
    const l: Punkt[] = [[0, 0], [40, 0], [40, 5], [5, 5], [5, 60], [0, 60]];
    const p = punktInParzelle({ parzelle: { nummer: '1', egrid: null, bfs: null, flaeche: 475, umriss: [[l]] } });
    expect(enthaelt([[l]], p)).toBe(true);
    const ja = 'C11', nein = 'C21';
    // Drei Zonen: 54 % Wohnzone, 36 % zweite Bauzone, 10 % keine Bauzone; dazu eine Fassung in Revision über allem.
    const parzelle = [[q(0, 0, 10, 10)]];
    const z = zonenAnteile(parzelle, [zone('Lk', nein, null, q(0, 9, 10, 20)), zone('W2', ja, 35, q(-5, -5, 6, 9)), zone('WG2', ja, 45, q(6, -5, 20, 9)), zone('neu', ja, 60, q(-5, -5, 20, 20), 'AenderungMitVorwirkung')]);
    expect(z.map(x => [x.regeln.abkuerzung, Math.round(x.anteil * 100)])).toEqual([['W2', 54], ['WG2', 36], ['Lk', 10]]);
    expect(hauptzone(z)!.abkuerzung).toBe('W2');
    // Liegt die Parzelle fast ganz ausserhalb der Bauzone, gilt die grösste Zone: dann wird nicht gebaut.
    expect(hauptzone([{ regeln: { ...bauzone, bauzone: false, abkuerzung: 'Lk' }, anteil: 0.95 }, { regeln: bauzone, anteil: 0.05 }])!.abkuerzung).toBe('Lk');
  });

  it('nur der Teil in der gerechneten Zone zählt für die Ziffer, und die Studie nennt alle Zonen', () => {
    const f = fall('maur');
    const ganz = volumenstudie(f.lage, f.zone, 'ZH', null, { zonen: [{ name: 'WG2/45', anteil: 1, gerechnet: true }] });
    const teil = volumenstudie(f.lage, f.zone, 'ZH', null, { zonen: [{ name: 'WG2/45', anteil: 0.6, gerechnet: true }, { name: 'W2/35', anteil: 0.3, gerechnet: false }, { name: 'Lk', anteil: 0.1, gerechnet: false }] });
    const v = (s: typeof ganz) => s.varianten[0] as Variante;
    expect(v(teil).ziffer.flaeche).toBeCloseTo(f.lage.parzelle.flaeche * 0.6, 6);
    expect(v(teil).ziffer.zulaessig).toBeCloseTo(v(ganz).ziffer.zulaessig * 0.6, 3);
    expect(v(teil).grundstueckM2).toBe(f.lage.parzelle.flaeche);
    expect(teil.offen.join(' ')).toContain('Die Parzelle liegt in mehreren Zonen: 60 % WG2/45, 30 % W2/35, 10 % Lk.');
    // Ist die ganze Parzelle in einer Zone, steht weder dieser Satz da noch der vom einen Punkt.
    expect(ganz.offen.join(' ')).not.toMatch(/mehreren Zonen|an einem Punkt/);
    expect(volumenstudie(f.lage, f.zone, 'ZH').offen.join(' ')).toContain('an einem Punkt der Parzelle gelesen');
  });

  it('an einem Punkt gelesen (Rückfall): es gilt die Zone, in der der Punkt liegt, nicht die erste im Rahmen', () => {
    const quadrat = { type: 'Polygon', coordinates: [[[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]], [[4, 4], [6, 4], [6, 6], [4, 6], [4, 4]]] };
    expect(punktInGeoJson(quadrat, 2, 2)).toBe(true);
    expect(punktInGeoJson(quadrat, 5, 5)).toBe(false);
    expect(punktInGeoJson(quadrat, 12, 2)).toBe(false);
    expect(punktInGeoJson({ type: 'MultiPolygon', coordinates: [[[[20, 0], [30, 0], [30, 10], [20, 10], [20, 0]]], quadrat.coordinates] }, 25, 5)).toBe(true);
    expect(punktInGeoJson(null, 1, 1)).toBe(false);
    expect(punktInGeoJson({ type: 'Polygon', coordinates: [] }, 1, 1)).toBe(false);
  });

  it('ohne Bodenbedeckung ist die Strasse nicht erkennbar: kein Haus, sondern ein Satz', () => {
    const f = fall('dietliker50');
    const s = volumenstudie({ ...f.lage, boden: [] }, f.zone, 'ZH');
    for (const v of s.varianten) expect('grund' in v && v.grund).toContain('Bodenbedeckung der Amtlichen Vermessung liess sich nicht laden');
    expect(s.offen.join(' ')).toContain('Ohne Bodenbedeckung ist nicht erkennbar, welche Grenze an der Strasse liegt');
  });
});

describe('die Studie als Ganzes', () => {
  it('dazu kommt nur, was angrenzt, und jede Parzelle einmal', () => {
    const f = fall('dietliker50');
    const fern = f.lage.nachbarn.map(n => n.nummer).filter(nr => !['2054', '2056', '2057'].includes(nr));
    expect(fern.length).toBeGreaterThan(0);
    const s = volumenstudie(f.lage, f.zone, 'ZH', null, { dazu: ['2056', '2056', 'gibt-es-nicht', fern[fern.length - 1]] });
    expect(s.dazu[0]).toBe('2056');
    expect(new Set(s.dazu).size).toBe(s.dazu.length);
    // Was dazukam, hängt mit dem Grundstück zusammen: ein Stück.
    expect(s.feld.grundstueck).toHaveLength(1);
  });
});

describe('Geometrie', () => {
  it('ein Polygon ohne Ring ist keine Fläche und wirft nicht', () => {
    expect(ausGeoJson({ type: 'Polygon', coordinates: [] })).toEqual([]);
    expect(ausGeoJson({ type: 'Polygon', coordinates: [[]] })).toEqual([]);
  });

  it('ein Umriss nur aus kurzen Sehnen hat trotzdem Richtungen', () => {
    const rund: Punkt[] = Array.from({ length: 400 }, (_, i) => [28 * Math.cos((i / 400) * 2 * Math.PI), 26 * Math.sin((i / 400) * 2 * Math.PI)]);
    expect(hauptrichtungen(rund).length).toBeGreaterThan(0);
  });

  it('ein Einschnitt schmaler als der Suchschritt: das grösste Rechteck wird trotzdem gefunden', () => {
    for (const y of [10.01, 10.2, 10.26]) {
      const feld = ohne([[q(0, 0, 40, 30)]], [[q(25, y, 41, y + 0.1)]]);
      const r = groesstesRechteck(feld, 0, 60, 22, 9);
      expect(r, `Einschnitt bei y = ${y}`).not.toBeNull();
      expect(r!.laenge * r!.tiefe).toBeGreaterThan(700);
    }
  });
});
