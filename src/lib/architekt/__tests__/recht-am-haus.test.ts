/**
 * «Kein Haus wird empfohlen, das die Baubehörde aus einem Grund ablehnt, den wir lesen können» (26. Dezember 2026, Abnahme des Zweigs
 * «formen»). Je Grund ein Test, die Zahlen von Hand gerechnet, nicht aus dem Programm übernommen.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { baurecht } from '@/lib/architekt/baurecht';
import { regelnAusZh } from '@/lib/machbarkeit-daten';
import { enthaelt, flaecheMass, type Punkt } from '@/lib/architekt/geometrie';
import { baufeld, strassenseite } from '@/lib/architekt/baufeld';
import { bonusFuer, variante } from '@/lib/architekt/volumen';
import { volumenstudie } from '@/lib/architekt/studie';
import { baumasse, dachVolumen } from '@/lib/architekt/baumasse';
import { azimut, hauptseiteNachRecht } from '@/lib/architekt/hauptseite';
import { wohnanteilLesen } from '@/lib/architekt/wohnanteil';
import { familienMix, rechtMessen, type RechtMass } from '@/lib/architekt/rechtspruefung';
import { freigabe } from '@/lib/architekt/freigabe';
import { NICHT_GEMESSEN, pruefliste } from '@/lib/architekt/pruefliste';
import { rechtTitel } from '@/lib/architekt/recht-satz';
import { auftragRechnen } from '@/components/architekt/plan';
import type { Baukoerper, BodenArt, Lage, Variante } from '@/lib/architekt/typen';
import type { Bauprojekt } from '@/lib/architekt/projekt/typen';
import { fall, type FAELLE } from './faelle';

const q = (x0: number, y0: number, x1: number, y1: number): Punkt[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const SUED: [BodenArt, Punkt[]] = ['strasse', q(-20, -10, 120, 0)];
function lageAus(o: { parzelle: Punkt[]; boden: [BodenArt, Punkt[]][]; baulinien?: Punkt[][]; nachbarn?: [string, Punkt[]][] }): Lage {
  const m2 = (r: Punkt[]) => Math.round(flaecheMass([[r]]));
  return {
    stand: '2026-12-26', umkreis: 40, parzelle: { nummer: '1', egrid: null, bfs: null, flaeche: m2(o.parzelle), umriss: [[o.parzelle]] },
    nachbarn: (o.nachbarn ?? []).map(([nummer, r]) => ({ nummer, egrid: null, bfs: null, flaeche: m2(r), umriss: [[r]] })),
    boden: o.boden.map(([art, r]) => ({ art, text: art === 'gebaeude' ? 'Gebäude Wohnen' : art, egid: null, umriss: [[r]] })), unterirdisch: [],
    baulinien: (o.baulinien ?? []).map(linie => ({ linie, wirkseite: strassenseite(linie, p => o.boden.some(([art, r]) => art === 'strasse' && enthaelt([[r]], p))) > 0 ? 'links' as const : 'rechts' as const, typ: 'Baulinie.Verkehr', verkehr: true, dokument: null, zustaendigkeit: null, datum: null })),
    abstandslinien: [], sperrflaechen: [], festlegungen: [], gelaende: [], luecken: [],
  };
}
const gerechnet = (name: keyof typeof FAELLE, ohneSzenarien = true) => {
  const f = fall(name), e = auftragRechnen({ lage: f.lage, zone: f.zone, dazu: [], ohneSzenarien } as never);
  if (e.fehler !== null) throw new Error(e.fehler);
  return { ...f, e };
};
const erste = (e: ReturnType<typeof gerechnet>['e']): { v: Variante; p: Bauprojekt } => {
  const i = e.studie.varianten.findIndex((v, k) => !('grund' in v) && !('grund' in e.projekte[k]));
  return { v: e.studie.varianten[i] as Variante, p: e.projekte[i] as Bauprojekt };
};

describe('Wohnanteil (Kloten Art. 16 und 18)', () => {
  it('der Kataster nennt die Zahl, die Bauordnung sagt, worauf sie sich bezieht', () => {
    const f = fall('lindengarten');
    expect(f.recht.wohnanteil).toMatchObject({ min: null, max: 0.77 });
    expect(f.recht.wohnanteil!.herkunft.quelle).toMatch(/Art\. 18 Abs\. 4/);
    expect(wohnanteilLesen([{ text: 'Abw Wohnanteil (min.0%/max.77%)', anteil: 1, rechtsstatus: 'laufendeAenderung.Festsetzung', dokument: null }], null)).toBeNull();
    expect(wohnanteilLesen([{ text: 'Parkplatzbedarfsgebiet I', anteil: 1, rechtsstatus: 'inKraft', dokument: null }], null)).toBeNull();
  });
  it('Lindengartenstrasse 6: zum Wohnen höchstens 77 % von 866 m² = 667 m²; die Grundrisse zeichnen kein Gewerbe, also ist das Haus so klein', () => {
    const { e, recht, lage } = gerechnet('lindengarten'), { v, p } = erste(e), wohnen = rechtMessen(p, v, recht, lage).find(m => m.regel === 'Wohnanteil')!;
    expect(wohnen.soll).toBeCloseTo(0.77 * 866, 0);
    expect(wohnen.ist).toBeLessThanOrEqual(667 * 1.005);
    expect(wohnen.ok).toBe(true);
    // Mit einem engeren Wohnanteil begrenzt er das Haus, und der Satz sagt es, statt «die Ausnützung ist ausgeschöpft».
    const eng = variante(lage, { ...recht, wohnanteil: { min: null, max: 0.5, herkunft: recht.ziffer!.herkunft } }, 'realistisch') as Variante;
    expect(eng.ziffer.erreicht).toBeLessThanOrEqual(433.5);
    expect(eng.begrenzt).toBe('wohnanteil');
    expect(eng.satz).toMatch(/mehr Wohnfläche lässt der Wohnanteil nicht zu, 50 % der Ausnützung sind genutzt/);
  }, 300_000);
});

describe('Familienbonus (Kloten Art. 23)', () => {
  it('ohne Mix kein Bonus: Neubrunnenstrasse 15 hat 1’888 m², nicht 2’076', () => {
    const f = fall('neubrunnen');
    expect(bonusFuer(f.recht, 1888).wert).toBe(0);
    expect(bonusFuer(f.recht, 1888, true).wert).toBeCloseTo(0.1, 6);
    const s = volumenstudie(f.lage, f.zone, 'ZH');
    for (const v of s.varianten) if (!('grund' in v) && v.art !== 'familien') { expect(v.ziffer.zulaessig).toBeCloseTo(1888, 0); expect(v.ziffer.erreicht).toBeLessThanOrEqual(1888 * 1.005); }
  }, 300_000);
  it('der Mix zählt Wohnungen und Fläche: 9 von 19 genügen nicht, 10 von 19 schon, wenn sie über 40 % der Fläche haben', () => {
    const regel = fall('neubrunnen').recht.familieRegel!;
    const mix = (gross: number, m2: number) => familienMix({ haeuser: [], wohnungen: [...Array(gross)].map(() => ({ zimmer: 4.5, hnf: m2 })).concat([...Array(19 - gross)].map(() => ({ zimmer: 2.5, hnf: 60 }))) } as never, regel)!;
    expect(mix(9, 100).ok).toBe(false);
    expect(mix(10, 100)).toMatchObject({ ok: true, gross: 10, alle: 19 });
    // 10 × 30 von 840 m² sind 36 %: die Wohnungen genügen, die Fläche nicht.
    expect(mix(10, 30).ok).toBe(false);
  });
});

describe('Gebäudeabstand (§§ 271 und 274 PBG)', () => {
  // 40 × 40 m in der W4 von Kloten, Strasse im Süden, Grundabstand 5 m. Nebenan im Norden steht ein Haus 1 m hinter der Grenze.
  const recht = fall('neubrunnen').recht, ohneGrenzbau = { ...recht, grenzbau: null };
  const nebenan = (y: number): Lage => lageAus({ parzelle: q(0, 0, 40, 40), boden: [SUED, ['gebaeude', q(0, y, 40, y + 10)]], nachbarn: [['2', q(0, 40, 40, 80)]] });
  it('das Haus nebenan steht 1 m hinter der Grenze: 5 + 3.5 m bis zu ihm, also 7.5 statt 5 m zur Grenze', () => {
    const haus = { richtung: 0, laenge: 12, tiefe: 10, hoehe: 12 };
    const hoechstes = (l: Lage) => Math.max(...baufeld(l, ohneGrenzbau, { haus }).flaeche.flat(2).map(p => p[1]));
    expect(hoechstes(nebenan(60))).toBeCloseTo(35, 1);
    expect(hoechstes(nebenan(41))).toBeCloseTo(41 - 8.5, 1);
    // Steht es selbst 3.5 m von der Grenze oder weiter, ändert es nichts.
    expect(hoechstes(nebenan(43.5))).toBeCloseTo(35, 1);
  });
  it('Dietlikerstrasse 52: das Haus nebenan steht auf der Grenze, 7 statt 3.64 m bis zu ihm', () => {
    const { e, recht, lage } = gerechnet('dietliker52'), { v, p } = erste(e), ms = rechtMessen(p, v, recht, lage), g = ms.find(m => m.regel === 'Gebäudeabstand')!;
    expect(ms.filter(m => !m.ok).map(m => m.satz)).toEqual([]);
    // Im Streifen an der Strasse 3.5 + 3.5 m, dahinter 5 + 3.5 m.
    expect([7, 8.5]).toContain(Math.round(g.soll * 10) / 10);
    expect(g.ist).toBeGreaterThanOrEqual(g.soll - 0.08);
  }, 300_000);
});

describe('Baumasse (§ 258 PBG)', () => {
  const haus = (kote: number | null): Baukoerper => ({ mitte: [0, 0], laenge: 12, tiefe: 10, richtung: 0, hoehe: 6, kote, geschosse: [
    { name: 'Untergeschoss', art: 'unter', umriss: q(-6, -5, 6, 5), von: -3, bis: 0, gf: 120, innen: 100, anrechenbar: 0, nurNebenraeume: true },
    { name: 'Erdgeschoss', art: 'voll', umriss: q(-6, -5, 6, 5), von: 0, bis: 3, gf: 120, innen: 100, anrechenbar: 100 },
    { name: '1. Obergeschoss', art: 'voll', umriss: q(-6, -5, 6, 5), von: 3, bis: 6, gf: 120, innen: 100, anrechenbar: 100 } ] } as unknown as Baukoerper);
  it('eben: 12 × 10 × 6 m und 0.20 m Dachaufbau sind 744 m³', () => {
    expect(baumasse(haus(400), null, () => 400).m3).toBeCloseTo(744, 0);
  });
  it('am Hang zählt, was vom Untergeschoss über dem gewachsenen Boden steht: 2 m Gefälle unter dem Erdgeschoss sind 120 m³ mehr', () => {
    // Boden bergseitig auf dem Erdgeschoss, talseitig 2 m darunter: im Mittel 1 m unter 120 m².
    const m = baumasse(haus(400), null, p => 400 - (5 - p[1]) * 0.2);
    expect(m.m3).toBeCloseTo(744 + 120, 0);
    expect(m.unter).toBeCloseTo(120, 0);
  });
  it('unter dem Satteldach: 45° über 10 m Tiefe sind 5 m First, 12 × 10 × 5 ÷ 2 = 300 m³', () => {
    // Lukarnen zählen mit 3 % (Annahme), der Kniestock dazu.
    expect(dachVolumen(12, 10, { art: 'sattel', neigung: 45, knie: 0 })).toBeCloseTo(300 * 1.03, 0);
    expect(dachVolumen(12, 10, { art: 'sattel', neigung: 45, knie: 0.5 })).toBeCloseTo(300 * 1.03 + 60, 0);
  });
  it('Bülach, Alte Winterthurerstrasse 5: das gezeichnete Haus hält 3.0 m³/m², mit Dach und Untergeschoss', () => {
    const f = fall('buelach'), { v, p } = erste(gerechnet('buelach').e), m = rechtMessen(p, v, f.recht, f.lage).find(x => x.regel === 'Baumasse')!;
    expect(m.ok).toBe(true);
    expect(m.soll).toBeCloseTo(3 * f.lage.parzelle.flaeche, 0);
    expect(m.ist).toBeLessThanOrEqual(m.soll * 1.005);
    // Was oben steht, ist das gemessene Haus.
    expect(v.ziffer.erreicht).toBeCloseTo(m.ist, 0);
  }, 300_000);
});

describe('Baulinie der anderen Strassenseite', () => {
  it('sperrt die Parzelle nie, auch bei versetzter Lage: das Baufeld ist mit ihr und ohne sie dasselbe', () => {
    // Strasse 10 m breit im Süden, eigene Baulinie 4 m hinter der Grenze, die andere 4 m hinter der Grenze gegenüber.
    const recht = fall('maur').recht, eigene: Punkt[] = [[-20, 4], [70, 4]];
    for (const andere of [[[-20, -14], [70, -14]], [[70, -14], [-20, -14]], [[5, -14], [30, -14], [30, -40]]] as Punkt[][]) {
      const ein = (baulinien: Punkt[][]) => baufeld(lageAus({ parzelle: q(0, 0, 50, 30), boden: [SUED], baulinien }), recht).m2;
      // 42 m zwischen den Nachbarn, von 4 bis 26 m Tiefe.
      expect(ein([eigene])).toBeCloseTo(42 * 22, 0);
      expect(ein([eigene, andere])).toBeCloseTo(42 * 22, 0);
    }
  });
});

describe('Hauptwohnseite nach der Bauordnung', () => {
  const rad = (az: number) => ((90 - az) * Math.PI) / 180;
  it('Maur Art. 29: der grosse Grundabstand gilt im Sektor Südost bis Südwest, auch vor der Schmalseite', () => {
    const regel = fall('maur').recht.hauptseiteRegel!;
    expect(regel).toMatchObject({ art: 'sektor', von: 135, bis: 225 });
    // Tägernhügel 7: Längsseiten nach 72° und 252°, Schmalseiten nach 162° und 342°. Vorher galt 252° (West).
    expect(azimut(hauptseiteNachRecht(regel, rad(162), rad(252)))).toBeCloseTo(162, 3);
    // Längsseite nach 200°: sie liegt im Sektor.
    expect(azimut(hauptseiteNachRecht(regel, rad(110), rad(20)))).toBeCloseTo(200, 3);
  });
  it('Bülach Ziff. 11.2: die Längsseite, die mehr nach Süden schaut; ohne Regel bleibt die Wahl des Orts', () => {
    expect(azimut(hauptseiteNachRecht(fall('buelach').recht.hauptseiteRegel, rad(162), rad(72)))).toBeCloseTo(252, 3);
    expect(hauptseiteNachRecht(null, rad(162), rad(72))).toBe(rad(72));
  });
});

describe('Höhe, wo die Bauordnung schweigt (§§ 279 und 281 PBG, Fassung bis 2017)', () => {
  it('Uster W3/50: drei Vollgeschosse zu 3.3 m und 1.5 m sind 11.4 m, der First höchstens 7 m darüber', () => {
    const j = JSON.parse(readFileSync(join(__dirname, 'faelle', 'uster-gschwaderstrasse-60.json'), 'utf8')), r = baurecht(regelnAusZh(j.zone), 'ZH');
    expect(r.hoehe).toMatchObject({ wert: 11.4, name: 'Gebäudehöhe' });
    expect(r.hoehe!.herkunft.quelle).toMatch(/§ 279 Abs\. 1 PBG/);
    expect(r.dachhoehe).toMatchObject({ wert: 7, name: 'Firsthöhe' });
    // Wo die Bauordnung eine Höhe nennt, gilt sie.
    expect(fall('neubrunnen').recht.hoehe!.wert).toBe(14.7);
  });
});

describe('Freigabe und Prüfliste messen das gezeichnete Haus selbst', () => {
  const { e, lage, recht } = gerechnet('neubrunnen'), { v, p } = erste(e);
  const mass = (ms: RechtMass[], regel: RechtMass['regel']) => ms.find(m => m.regel === regel)!;
  it('hält das Haus alles, sind alle Masse in Ordnung, und sie stehen am Projekt', () => {
    expect(p.recht!.length).toBeGreaterThanOrEqual(3);
    expect(p.recht!.filter(m => !m.ok).map(m => m.satz)).toEqual([]);
  });
  it.each([
    ['Ausnützung', () => rechtMessen(p, { ...v, ziffer: { ...v.ziffer, flaeche: 1200 } }, recht, lage)],
    ['Wohnanteil', () => rechtMessen(p, v, { ...recht, wohnanteil: { min: null, max: 0.5, herkunft: recht.ziffer!.herkunft } }, lage)],
    ['Höhe über Boden', () => rechtMessen(p, v, { ...recht, hoehe: { ...recht.hoehe!, wert: 9 } }, lage)],
    ['Grenzabstand', () => rechtMessen(p, v, { ...recht, grundabstand: { ...recht.grundabstand, wert: 15 }, anStrasse: null, mehrlaenge: [] }, lage)],
  ] as const)('%s: ein Haus, das zu gross oder zu nah steht, fällt durch', (regel, messen) => {
    const m = mass(messen(), regel);
    expect(m.ok).toBe(false);
    // Und mit ihm die Freigabe: nie empfohlen.
    const f = freigabe({ ...p, recht: messen() } as never, v as never, { lage, recht } as never);
    expect(f.frei).toBe(false);
  });
  it('ein Haus nebenan, 2 m vor der Fassade: der Gebäudeabstand fällt durch', () => {
    const k = p.haeuser[0].koerper, r = k.geschosse.find(g => g.name === 'Erdgeschoss')!.umriss, a = r[0], b = r[1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    const mitte: Punkt = [r.reduce((s, x) => s + x[0], 0) / r.length, r.reduce((s, x) => s + x[1], 0) / r.length], n = (mitte[0] - a[0]) * -t[1] + (mitte[1] - a[1]) * t[0] > 0 ? [t[1], -t[0]] : [-t[1], t[0]];
    const weg = (x: Punkt, d: number): Punkt => [x[0] + n[0] * d, x[1] + n[1] * d], ring = [weg(a, 2), weg(b, 2), weg(b, 12), weg(a, 12)];
    // Das Grundstück reicht nur bis zur Fassade, damit das Haus auf fremdem Boden steht.
    const eng = { ...v, baufeld: { ...v.baufeld, grundstueck: [[r]] } };
    const m = mass(rechtMessen(p, eng as Variante, recht, { ...lage, boden: [{ art: 'gebaeude', text: 'Gebäude Wohnen', egid: null, umriss: [[ring]] }] } as never), 'Gebäudeabstand');
    expect(m.ist).toBeCloseTo(2, 1);
    expect(m.ok).toBe(false);
  });
  it('die Prüfliste nennt, womit gerechnet ist, und hakt nichts ab, was die Messung verletzt sieht', () => {
    const zeile = (x: Bauprojekt, titel: string) => pruefliste({ recht, variante: v, projekt: x }).find(z => z.titel === titel)!;
    expect(zeile(p, 'Ziffer')).toMatchObject({ stand: 'erfuellt' });
    expect(zeile(p, 'Ziffer').wert).toMatch(/von 1.888 m² anrechenbar \(100 % von 1.888 m², ohne Familienbonus\)/);
    const schlecht = { ...p, recht: p.recht!.map(m => ({ ...m, ok: false })) } as Bauprojekt;
    for (const t of ['Ziffer', 'Grenzabstand', 'Höhe']) expect(zeile(schlecht, t).stand).toBe('verletzt');
  });
});

describe('Keller ohne Wohnräume (§ 293 Abs. 1 PBG)', () => {
  it('Neubrunnenstrasse 15: 1.98 m über dem Boden, darum aufgeschüttet auf höchstens 1.5 m', () => {
    const { e, recht, lage } = gerechnet('neubrunnen'), { v, p } = erste(e), k = p.haeuser[0].koerper;
    const messen = (x: Bauprojekt) => rechtMessen(x, v, recht, lage).filter(m => m.regel === 'Untergeschoss');
    expect(messen(p).every(m => m.ok)).toBe(true);
    expect(messen(p)[0].satz).toMatch(/aufgeschüttet/);
    // Ohne die Aufschüttung fällt es durch.
    const ohne = { ...p, haeuser: p.haeuser.map(h => ({ ...h, koerper: { ...k, graben: undefined } })) } as Bauprojekt;
    expect(messen(ohne).some(m => !m.ok)).toBe(true);
  }, 300_000);
});

describe('Was die Seite sagt', () => {
  const m = (regel: RechtMass['regel'], ist: number, soll: number, einheit: RechtMass['einheit'], art: RechtMass['art']): RechtMass => ({ regel, ist, soll, einheit, art, ok: false, satz: '', quelle: '' });
  it('der Titel nennt Mass und Zahl statt der Fläche', () => {
    expect(rechtTitel({ recht: [m('Baumasse', 5201, 4511, 'm³', 'hoechstens')] }, true)).toMatch(/^Kein zulässiger Vorschlag: Baumasse 5.201 statt höchstens 4.511 m³$/);
    expect(rechtTitel({ recht: [m('Gebäudeabstand', 3.64, 7, 'm', 'mindestens')] }, false)).toBe('So nicht zulässig: Gebäudeabstand 3.64 statt mindestens 7.00 m');
    expect(rechtTitel({ recht: [{ ...m('Baumasse', 1, 2, 'm³', 'hoechstens'), ok: true }] }, true)).toBeNull();
    expect(rechtTitel({ recht: [] }, true)).toBeNull();
  });
  it('wo nichts nachgemessen ist, steht es bei der Zahl', () => {
    const { e, recht } = gerechnet('neubrunnen'), { v, p } = erste(e), zeilen = pruefliste({ recht, variante: v, projekt: { ...p, recht: [] } });
    for (const t of ['Grenzabstand', 'Ziffer']) expect(zeilen.find(z => z.titel === t)!.quelle).toContain(NICHT_GEMESSEN);
  });
});
