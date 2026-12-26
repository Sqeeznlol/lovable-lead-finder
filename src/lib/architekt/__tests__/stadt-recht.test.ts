/**
 * Gegenprüfung vom 24. Dezember 2026 an den Quartiererhaltungszonen der Stadt Zürich: je Befund ein Test. Die Zahlen
 * sind von Hand gerechnet (Rechtecke) oder mit eigenem Programm nachgemessen (Q14, Q22), nicht übernommen.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { regelnAusZh } from '@/lib/machbarkeit-daten';
import { baurecht } from '@/lib/architekt/baurecht';
import { baufeld } from '@/lib/architekt/baufeld';
import { variante } from '@/lib/architekt/volumen';
import { pruefliste } from '@/lib/architekt/pruefliste';
import { enthaelt, flaecheMass, gemeinsam, type Punkt } from '@/lib/architekt/geometrie';
import type { Baulinie, Lage, Variante } from '@/lib/architekt/typen';
import { FAELLE_OHNE_ZIFFER, fall } from './faelle';

function laden(name: keyof typeof FAELLE_OHNE_ZIFFER) {
  const f = JSON.parse(readFileSync(join(__dirname, 'faelle', `${FAELLE_OHNE_ZIFFER[name]}.json`), 'utf8')) as { zone: Record<string, unknown>; lage: Lage };
  return { lage: f.lage, recht: baurecht(regelnAusZh(f.zone), 'ZH') };
}
const rechne = (lage: Lage, recht: ReturnType<typeof baurecht>, art: Variante['art'] = 'realistisch'): Variante => {
  const v = variante(lage, recht, art);
  if ('grund' in v) throw new Error(v.grund);
  return v;
};
const reserve = (v: Variante, art: string) => v.reserven!.find(r => r.art === art) ?? null;
const abzug = (f: ReturnType<typeof baufeld>, titel: RegExp) => f.abzuege.find(a => titel.test(a.titel))?.m2 ?? 0;

type Rechteck = [number, number, number, number];
const r = ([x0, y0, x1, y1]: Rechteck) => [[[[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as Punkt[]]];
const linie = (l: Punkt[], wirkseite: 'links' | 'rechts'): Baulinie => ({ linie: l, wirkseite, typ: 'Baulinie.Verkehr', verkehr: true, zustaendigkeit: 'kommunal', datum: null, dokument: null });
/** 20 m Front im Süden, 40 m tief, Nachbarn rundum, Strasse 12 m breit; QI/5b, wo nichts anderes steht. */
function reihe(zone: Record<string, unknown> = {}, o: { baulinien?: Baulinie[]; boden?: Lage['boden']; nachbarn?: [string, Rechteck][]; gelaende?: Lage['gelaende'] } = {}) {
  const p = (nummer: string, x: Rechteck) => ({ nummer, egrid: null, bfs: null, flaeche: (x[2] - x[0]) * (x[3] - x[1]), umriss: r(x) });
  const lage: Lage = {
    stand: '2026-12-24', umkreis: 40, parzelle: p('1', [0, 0, 20, 40]),
    nachbarn: (o.nachbarn ?? [['2', [-20, 0, 0, 40]], ['3', [20, 0, 40, 40]], ['4', [-20, 40, 40, 80]], ['5', [-20, -12, 40, 0]]]).map(([n, x]) => p(n, x)),
    boden: o.boden ?? [{ art: 'strasse', text: 'Strasse', egid: null, umriss: r([-20, -12, 40, 0]) }],
    unterirdisch: [], baulinien: o.baulinien ?? [], abstandslinien: [], sperrflaechen: [], festlegungen: [], gelaende: o.gelaende ?? [], luecken: [],
  };
  const recht = baurecht(regelnAusZh({ typ_gemeindename: 'Zürich', typ_zh_code: 'C1306', typ_gde_abkuerzung: 'QI/5b', typ_gde_bezeichnung: 'Quartiererhaltungszone I', vollgeschosse_max: 5, dachgeschosse_max: 2, untergeschosse_max: 1, gebaeudehoehe_max: 18, firsthoehe_max: 5, wohnanteil_min: 80, ...zone }), 'ZH');
  return { lage, recht };
}

describe('Befund 1: jede Verkehrsbaulinie, deren Raum das Grundstück schneidet, sperrt', () => {
  it('Q14: die Linie von 2008 läuft quer durch die Parzelle, 384 von 484 m² sind gesperrt, kein Haus', () => {
    const { lage, recht } = laden('q14');
    const f = baufeld(lage, recht);
    // Eigene Rechnung des Prüfers mit Shapely: 384 m² im Baulinienraum, rund 100 m² dahinter.
    expect(abzug(f, /Vor der Verkehrsbaulinie/)).toBeCloseTo(384, 0);
    expect(f.m2).toBeLessThan(100);
    for (const art of ['realistisch', 'maximal'] as const) {
      const v = variante(lage, recht, art);
      expect('grund' in v && v.grund).toMatch(/384 von 484 m² liegen im Baulinienraum.*§ 99 PBG/);
    }
  });

  it('die private Strasse auf der eigenen Parzelle ist kein Bauland: hinter der Linie bleiben 42 statt 100 m²', () => {
    const { lage, recht } = laden('q14');
    const f = baufeld(lage, recht);
    const strasse = lage.boden.filter(b => b.art === 'strasse' || b.art === 'trottoir');
    for (const b of strasse) expect(flaecheMass(gemeinsam(f.flaeche, b.umriss))).toBeLessThan(0.05);
  });

  it('schräg zur Front, in jeder Zone und Gemeinde: gesperrt ist die Wirkseite, gleich in welchem Winkel', () => {
    // Von (0, 30) nach (20, 5) quer durch die Parzelle, 51° zur Front: südlich davon liegen 20 × (30 + 5) / 2 = 350 m².
    // Und 74°: von (4, 40) nach (15, 0), Wirkseite Westen: 40 × (4 + 15) / 2 = 380 m².
    for (const [l, m2] of [[[[-8, 40], [32, -10]], 350], [[[1.25, 50], [17.75, -10]], 380]] as [Punkt[], number][]) {
      for (const recht of [reihe().recht, fall('neubrunnen').recht, fall('maur').recht]) {
        const { lage } = reihe({}, { baulinien: [linie(l, 'rechts')] });
        expect(abzug(baufeld(lage, recht), /Vor der Verkehrsbaulinie/)).toBeCloseTo(m2, 0);
      }
    }
  });

  it('es zählt die Wirkseite des Kantons: umgekehrt ist die andere Seite gesperrt', () => {
    const { lage, recht } = reihe({}, { baulinien: [linie([[-20, 10], [40, 10]], 'links')] });
    // Wirkseite Norden, Strasse im Norden gibt es hier keine: 20 × 30 = 600 m² liegen in ihrem Raum.
    expect(abzug(baufeld(lage, recht), /Vor der Verkehrsbaulinie/)).toBeCloseTo(600, 0);
  });

  it('die Linie der anderen Strassenseite sperrt nichts (Dietlikerstrasse 50, Kloten)', () => {
    const { lage, recht } = reihe({}, { baulinien: [linie([[-20, -12], [40, -12]], 'links')] });
    expect(abzug(baufeld(lage, recht), /Vor der Verkehrsbaulinie/)).toBe(0);
    const k = fall('dietliker50');
    expect(abzug(baufeld(k.lage, k.recht), /Vor der Verkehrsbaulinie/)).toBeCloseTo(205.9, 0);
    // Auch ohne die eigene Linie sperrt die gegenüber nicht.
    const eigene = k.lage.baulinien.filter(b => b.linie.some((p, i) => i > 0 && [0.25, 0.5, 0.75].some(t => enthaelt(k.lage.parzelle.umriss, [b.linie[i - 1][0] + (p[0] - b.linie[i - 1][0]) * t, b.linie[i - 1][1] + (p[1] - b.linie[i - 1][1]) * t]))));
    expect(abzug(baufeld({ ...k.lage, baulinien: k.lage.baulinien.filter(b => !eigene.includes(b)) }, k.recht), /Vor der Verkehrsbaulinie/)).toBe(0);
  });

  it('der Raum endet an der Linie, nicht 40 m dahinter: Q10 hat 312 statt 29 m² Baufeld', () => {
    // An der spitzen Strassenecke sperrte die Linie der einen Strasse auch, was hinter ihr lag (593 von 622 m²).
    const { lage, recht } = laden('q10');
    const f = baufeld(lage, recht);
    expect(abzug(f, /Vor der Verkehrsbaulinie/)).toBeGreaterThan(235);
    expect(abzug(f, /Vor der Verkehrsbaulinie/)).toBeLessThan(250);
    expect(f.m2).toBeGreaterThan(300);
  });

  it('die Bautiefe zählt ab der eigenen Linie, nicht ab der einer Querstrasse gegenüber (Q05: 12 m)', () => {
    const { lage, recht } = laden('q05');
    const f = baufeld(lage, recht);
    // 18.6 m Front; die Linie nimmt 25 m²; dahinter höchstens 12 m: rund 17 × 12 = 202 m². Seitlich steht kein Haus auf der
    // Grenze: beidseits 3.5 m, rund 10 × 12 = 118 m² (stadt-gebaeudeabstand.test.ts).
    expect(abzug(f, /Vor der Verkehrsbaulinie/)).toBeCloseTo(25.2, 0);
    expect(f.m2).toBeGreaterThan(112);
    expect(f.m2).toBeLessThan(123);
  });
});

describe('Befund 3: eine schmale Gasse ist ohne Beleg keine Strasse', () => {
  it('Q03: nur die Strasse N0307 zählt, die Gasse N0313 (4 m) steht mit Zahl als Frage da', () => {
    const { lage, recht } = laden('q03');
    const v = rechne(lage, recht);
    const gasse = v.baufeld.grenze.filter(g => g.nachbar === 'N0313');
    expect(gasse.length).toBeGreaterThan(0);
    expect(gasse.every(g => g.abstand === 3.5 && /nicht als Strasse belegt/.test(g.grund))).toBe(true);
    // Der Prüfer mass 471 m² für 15 m Tiefe an N0307 allein; mit 3.5 m zur Gasse (3.5 × 15 = 52 m²) bleiben rund 420,
    // mit 7 m zum Haus auf N0322, das 3.37 m von der Grenze steht, (7 − 3.37) × 15 = 54 m² weniger: rund 366.
    const eg = v.koerper[0].geschosse.find(g => g.art === 'voll')!.gf;
    expect(eg).toBeGreaterThan(355);
    expect(eg).toBeLessThan(372);
    expect(v.innen).toBeLessThan(1950);
    const s = reserve(v, 'strasse')!;
    expect(s.m2).toBeGreaterThan(1000);
    expect(s.satz).toMatch(/Mit dem Bauamt klären \(Art\. 24o Abs\. 1 BZO.*Gasse N0313 \(4 m breit/);
    expect(v.pruefen).toContain(s.satz);
  });

  it('eine Strasse von 12 m ohne Baulinie bleibt eine Strasse', () => {
    const { lage, recht } = reihe();
    expect(baufeld(lage, recht).grenze.filter(g => g.art === 'strasse').every(g => g.abstand === 0)).toBe(true);
    expect(reserve(rechne(lage, recht), 'strasse')).toBeNull();
  });

  it('liegt das Grundstück nur an einer Gasse, gibt es kein Randgebäude', () => {
    const { lage, recht } = reihe({ typ_gde_abkuerzung: 'QI/5d' }, { boden: [{ art: 'strasse', text: 'Strasse', egid: null, umriss: r([-20, -4, 40, 0]) }] });
    const v = variante(lage, recht, 'realistisch');
    expect('grund' in v).toBe(true);
  });

  it('QII misst ab der Strassenabstandslinie: ohne Baulinie 6 m hinter der Strasse (Art. 24l Abs. 3)', () => {
    const { lage, recht } = reihe({ typ_gde_abkuerzung: 'QII/3', vollgeschosse_max: 3, dachgeschosse_max: 1, gebaeudehoehe_max: 11.5 });
    const f = baufeld(lage, recht);
    // Von y = 6 bis 22; auf keiner Grenze steht ein Haus, also beidseits 3.5 m: 13 × 16 = 208 m².
    expect(f.m2).toBeCloseTo(208, 0);
    expect(Math.min(...f.flaeche[0][0].map(p => p[1]))).toBeCloseTo(6, 6);
  });
});

describe('Befund 4: das Untergeschoss zählt nicht mit, solange die Belichtung nicht nachgewiesen ist (§ 302 Abs. 2 PBG)', () => {
  it('Q22 «Maximal»: ohne Untergeschoss, der Zusatz steht als eigener Satz mit Fensterfläche da', () => {
    const { lage, recht } = laden('q22');
    const v = rechne(lage, recht, 'maximal');
    expect(v.koerper.flatMap(k => k.geschosse).some(g => g.art === 'unter' && !g.nurNebenraeume)).toBe(false);
    expect(v.satz).not.toMatch(/Untergeschoss/);
    // Hofseitig ohne kantonalen Abstand rechnete der Prüfer rund 2'639 m² (vorher 2'827 mit Untergeschoss); das Hofgebäude
    // hält seither 7 m zu den Häusern nebenan und ist rund 45 m² kleiner.
    expect(v.innen).toBeGreaterThan(2550);
    expect(v.innen).toBeLessThan(2639);
    const u = reserve(v, 'untergeschoss')!;
    expect(u.m2).toBeGreaterThan(250);
    expect(u.m2).toBeLessThan(430);
    expect(u.satz).toMatch(/§ 302 Abs\. 2 PBG/);
    // Ein Zehntel von 77 % der 389 m²: rund 30 m², wie der Prüfer.
    expect(u.satz).toMatch(/also rund 30 m²/);
    // Hinten liegt weniger frei als verlangt: das Hofgebäude verdeckt 14 von 36 m (der Prüfer: höchstens 28 m²).
    expect(Number(/höchstens (\d+) m² Fassade frei/.exec(u.satz)![1])).toBeLessThan(30);
    expect(u.satz).toMatch(/nicht nachgewiesen/);
  });
});

describe('Befund 5: Reserven mit Zahl und Artikel, nie mitgezählt', () => {
  it('Q22: ohne kantonalen Abstand im Gebiet b rund 450 m² mehr, steileres Dach rund 20, Erker 72', () => {
    const { lage, recht } = laden('q22');
    const v = rechne(lage, recht);
    // Der Prüfer rechnete ohne kantonale Abstände 2'398 m² («Realistisch» lag bei 2'149, mit § 274 zu N2211 bei 2'053); Dach 2'201 statt 2'164; Erker rund 18 m² je Obergeschoss.
    // Seither sind Lukarnen mitgerechnet (1.75 m² je Stück, rund 36 m²); gerechnet ist beidseits das baubare Haus (form-q.ts).
    expect(v.innen + reserve(v, 'abstand')!.m2).toBeCloseTo(2398 + 36, -1);
    expect(reserve(v, 'abstand')!.satz).toMatch(/Art\. 24g Abs\. 5 lit\. b BZO.*Gebiet b/);
    // Von Hand (25. Dezember, seit das Dach bei zwei einspringenden Ecken ganz ist): Traufe 0.61 m höher, 1. DG +21, 2. DG +12 m², das 4. OG springt dafür um 16 m² mehr zurück.
    expect(reserve(v, 'dach')!.m2).toBeCloseTo(21 + 12 - 16, 0);
    expect(reserve(v, 'dach')!.m2).toBeLessThan(50);
    expect(reserve(v, 'dach')!.satz).toMatch(/§ 281 Abs\. 2 PBG/);
    expect(reserve(v, 'erker')!.m2).toBeCloseTo(72, 0);
    expect(reserve(v, 'erker')!.satz).toMatch(/Art\. 24g Abs\. 4 BZO/);
    // Die Fläche der Variante ist die Summe ihrer Geschosse, ohne eine Reserve und ohne den Keller, der seit dem 25. Dezember am Hang dabei steht.
    expect(v.innen).toBeCloseTo(v.koerper.flatMap(k => k.geschosse).filter(g => !g.nurNebenraeume).reduce((s, g) => s + g.innen, 0), 6);
    for (const x of v.reserven!) { expect(x.satz).toMatch(/^Mit dem Bauamt klären \(.*\): .*Nicht mitgezählt\.$/); expect(v.pruefen).toContain(x.satz); }
  });

  it('Erker von Hand: 20 m Front, vier Obergeschosse, 20 ÷ 3 × 1.5 × 4 = 40 m²', () => {
    const { lage, recht } = reihe();
    expect(reserve(rechne(lage, recht), 'erker')!.m2).toBeCloseTo(40, 1);
  });

  it('die Höhe aus den Baulinien gilt nur 15 m tief: hinten bis zur Höhe der Zone (§ 278 Abs. 2)', () => {
    // QI/5a, 20 m Bautiefe, 12 m zwischen den Baulinien: 13.33 m Höhe statt 18 m. Hinter 15 m liegen 20 × 5 = 100 m².
    const bl = [linie([[-20, 0], [40, 0]], 'rechts'), linie([[-20, -12], [40, -12]], 'links')];
    const { lage, recht } = reihe({ typ_gde_abkuerzung: 'QI/5a' }, { baulinien: bl });
    const v = rechne(lage, recht, 'maximal');
    expect(v.vollgeschosse).toBe(4);
    const t = reserve(v, 'tiefe')!;
    expect(t.m2).toBeCloseTo(100, 0);
    expect(t.satz).toMatch(/§ 278 Abs\. 2 PBG.*13\.3 m/);
    // 12 m tief (Gebiet b) gibt es dahinter nichts.
    const b = reihe({}, { baulinien: bl });
    expect(reserve(rechne(b.lage, b.recht, 'maximal'), 'tiefe')).toBeNull();
  });
});

describe('Befund 6: laufende Änderung mit Vorwirkung', () => {
  it('Q22: kein Haken an der Zone, solange der Quartiererhaltungszonenplan aufliegt', () => {
    const { lage, recht } = laden('q22');
    const v = rechne(lage, recht);
    const zone = (festlegungen: Lage['festlegungen']) => pruefliste({ recht, variante: v, projekt: null, festlegungen }).find(p => p.titel === 'Zone')!;
    const p = zone(lage.festlegungen);
    expect(p.stand).toBe('offen');
    expect(p.annahme).toBe(false);
    expect(p.wert).toMatch(/laufende Änderung mit Vorwirkung: Quartiererhaltungszonenplan/);
    expect(p.quelle).toMatch(/ÖREB/);
    expect(zone(lage.festlegungen.filter(f => f.rechtsstatus === 'inKraft')).stand).toBe('erfuellt');
    // Ein Splitter am Rand betrifft die Parzelle nicht.
    expect(zone([{ text: 'Neue Zone Oe5', anteil: 0.001, rechtsstatus: 'laufendeAenderung.oeffentliche_Auflage', dokument: null }]).stand).toBe('erfuellt');
  });
});
