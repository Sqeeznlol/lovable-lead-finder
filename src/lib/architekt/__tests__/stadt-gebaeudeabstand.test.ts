/**
 * Gebäudeabstand zu bestehenden Häusern nebenan und Abstand im Hof, Quartiererhaltungszonen der Stadt Zürich (Gegenprüfung
 * vom 24. Dezember 2026, Befunde 1 bis 3). Q04: eine 18 m hohe Grenzwand stand 1.7 m vor dem Nachbarhaus, mit Haken
 * «Grenzabstand erfüllt». Je Regel ein Test, die Zahlen an Rechtecken von Hand gerechnet; der Wortlaut steht in zuerich-q.ts.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { regelnAusZh } from '@/lib/machbarkeit-daten';
import { baurecht } from '@/lib/architekt/baurecht';
import { baufeld } from '@/lib/architekt/baufeld';
import { variante } from '@/lib/architekt/volumen';
import { pruefliste } from '@/lib/architekt/pruefliste';
import { pfeileFuer } from '@/lib/architekt/zuerich-q';
import { abstandStrecken, kanten, type Flaeche, type Punkt } from '@/lib/architekt/geometrie';
import type { Lage, Variante } from '@/lib/architekt/typen';
import { FAELLE_OHNE_ZIFFER } from './faelle';

type R = [number, number, number, number];
const r = ([x0, y0, x1, y1]: R): Flaeche => [[[[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as Punkt[]]];
interface Haus { ort: R; egid?: number; geschosse?: number; text?: string }
const ZONEN = {
  QI: { typ_gde_abkuerzung: 'QI/5b', vollgeschosse_max: 5, dachgeschosse_max: 2, gebaeudehoehe_max: 18 },
  QII: { typ_gde_abkuerzung: 'QII/3', vollgeschosse_max: 3, dachgeschosse_max: 1, gebaeudehoehe_max: 11.5 },
  QIII: { typ_gde_abkuerzung: 'QIII/5b', vollgeschosse_max: 5, dachgeschosse_max: 2, gebaeudehoehe_max: 18 },
};
/** Parzelle 20 × 40 m, Strasse im Süden, Nachbar 2 westlich, 3 östlich, 4 dahinter; Häuser auf den Nachbarparzellen. */
function reihe(zone: keyof typeof ZONEN, haeuser: Haus[], tiefe = 40) {
  const p = (nummer: string, x: R) => ({ nummer, egrid: null, bfs: null, flaeche: (x[2] - x[0]) * (x[3] - x[1]), umriss: r(x) });
  const lage: Lage = {
    stand: '2026-12-24', umkreis: 40, parzelle: p('1', [0, 0, 20, tiefe]),
    nachbarn: [p('2', [-20, 0, 0, tiefe]), p('3', [20, 0, 40, tiefe]), p('4', [-20, tiefe, 40, tiefe + 40]), p('5', [-20, -12, 40, 0])],
    boden: [{ art: 'strasse', text: 'Strasse', egid: null, umriss: r([-20, -12, 40, 0]) }, ...haeuser.map((h, i) => ({ art: 'gebaeude' as const, text: h.text ?? 'Gebäude Wohnen', egid: h.egid ?? i + 1, umriss: r(h.ort) }))],
    register: haeuser.map((h, i) => ({ egid: h.egid ?? i + 1, punkt: [h.ort[0] + 1, h.ort[1] + 1] as Punkt, geschosse: h.geschosse ?? 6 })),
    unterirdisch: [], baulinien: [], abstandslinien: [], sperrflaechen: [], festlegungen: [], gelaende: [], luecken: [],
  };
  const recht = baurecht(regelnAusZh({ typ_gemeindename: 'Zürich', typ_zh_code: 'C1306', typ_gde_bezeichnung: 'Quartiererhaltungszone', untergeschosse_max: 1, firsthoehe_max: 5, wohnanteil_min: 90, ...ZONEN[zone] }), 'ZH');
  return { lage, recht };
}
function laden(name: keyof typeof FAELLE_OHNE_ZIFFER) {
  const f = JSON.parse(readFileSync(join(__dirname, 'faelle', `${FAELLE_OHNE_ZIFFER[name]}.json`), 'utf8')) as { zone: Record<string, unknown>; lage: Lage };
  return { lage: f.lage, recht: baurecht(regelnAusZh(f.zone), 'ZH') };
}
const rechne = (x: ReturnType<typeof laden>, art: Variante['art'] = 'realistisch'): Variante => {
  const v = variante(x.lage, x.recht, art);
  if ('grund' in v) throw new Error(v.grund);
  return v;
};
const eg = (v: Variante) => v.koerper[0].geschosse.find(g => g.art === 'voll')!;
const reserve = (v: Variante, art: string) => v.reserven!.find(x => x.art === art) ?? null;
const punkt = (x: ReturnType<typeof laden>, v: Variante) => pruefliste({ recht: x.recht, variante: v, projekt: null }).find(p => p.titel === 'Grenzabstand')!;
/** Kleinster Abstand eines Geschosses zu einem Haus, selbst gemessen. */
const zum = (umriss: Punkt[], haus: Flaeche) => Math.min(...kanten(umriss).flatMap(e => haus.flatMap(f => kanten(f[0])).map(k => abstandStrecken(e.a, e.b, k.a, k.b))));

/** Westlich ein Haus auf der Grenze, 12 m tief. */
const AN: Haus = { ort: [-12, 0, 0, 12] };

describe('QI: ein Haus nebenan, das nicht auf der Grenze steht (§§ 271, 274, 287 lit. a PBG)', () => {
  it('2 m von der Grenze: 7 m zum Haus, also 5 m zur Grenze: (20 − 5) × 12 = 180 m²', () => {
    const x = reihe('QI', [AN, { ort: [22, 0, 34, 12] }]), v = rechne(x);
    expect(eg(v).gf).toBeCloseTo(180, 0);
    for (const g of v.koerper[0].geschosse) expect(zum(g.umriss, r([22, 0, 34, 12]))).toBeGreaterThanOrEqual(6.99);
    // Nicht mitgezählt, aber mit Zahl genannt: bis an die Grenze sind es 5 m × 12 m je Geschoss mehr.
    const s = reserve(v, 'grenzbau')!;
    expect(s.m2).toBeGreaterThan(5 * 5 * 11.2 - 1);
    expect(s.satz).toMatch(/^Mit dem Bauamt klären \(Art\. 24g Abs\. 2 und 3 BZO, §§ 271, 274 und 287 lit\. a PBG\).*auf 3 \(2 m von der Grenze\).*84 und 85\/2008, E\. 8\.5.*Nicht mitgezählt\.$/);
    expect(v.pruefen).toContain(s.satz);
    const p = punkt(x, v);
    expect(p.stand).toBe('erfuellt');
    expect(p.wert).toMatch(/angebaut an das Haus auf 2; 7\.02 m zum Haus auf 3, das 2\.00 m von der Grenze steht \(verlangt 7\.0 m\)/);
  });
  it('5 m von der Grenze: 3.5 m zur Grenze, dann 8.5 m zum Haus: 16.5 × 12 = 198 m²', () => {
    expect(eg(rechne(reihe('QI', [AN, { ort: [25, 0, 37, 12] }]))).gf).toBeCloseTo(198, 0);
  });
  it('8 m von der Grenze, oder gar kein Haus: der Grenzbau ist zustimmungsfrei (Art. 24g Abs. 3): 20 × 12 = 240 m²', () => {
    for (const h of [[AN, { ort: [28, 0, 38, 12] as R }], [AN]]) {
      const v = rechne(reihe('QI', h));
      expect(eg(v).gf).toBeCloseTo(240, 0);
      expect(reserve(v, 'grenzbau')).toBeNull();
    }
  });
  it('auf der Grenze: angebaut, kein Abstand; zum Haus dahinter im Hof trotzdem 7 m', () => {
    const an3: Haus = { ort: [20, 0, 32, 12] };
    expect(eg(rechne(reihe('QI', [AN, an3]))).gf).toBeCloseTo(240, 0);
    // Haus im Hof von Nachbar 3, 2 m von der Grenze, ab y = 15: in der Ecke fehlen 7 m Abstand von (22, 15).
    const hof: R = [22, 15, 30, 25], v = rechne(reihe('QI', [AN, an3, { ort: hof }]));
    expect(eg(v).gf).toBeLessThan(230);
    expect(zum(eg(v).umriss, r(hof))).toBeGreaterThanOrEqual(6.99);
  });
  it('ein eingeschossiges Nebengebäude verlangt 3.5 m (§ 273 PBG) und verhindert den Grenzbau nicht', () => {
    const v = rechne(reihe('QI', [AN, { ort: [21, 9, 25, 12], text: 'Nebengebäude', geschosse: 1 }]));
    expect(eg(v).gf).toBeGreaterThan(210);
    expect(eg(v).gf).toBeLessThan(240);
    expect(zum(eg(v).umriss, r([21, 9, 25, 12]))).toBeCloseTo(3.52, 1);
  });
});

describe('QII: Grenzbau nur innerhalb des Profils des Nachbarhauses (Art. 7 Abs. 2 BZO)', () => {
  it('ohne Haus auf der Grenze 3.5 m, die Mehrfläche nur mit Zustimmung', () => {
    // 15 m tief ab 6 m hinter der Strasse; 13 statt 20 m breit.
    const x = reihe('QII', []), v = rechne(x);
    expect(eg(v).gf).toBeCloseTo(13 * 15, 0);
    expect(reserve(v, 'grenzbau')!.artikel).toMatch(/Art\. 7 Abs\. 2 und Art\. 24l Abs\. 2 BZO/);
    expect(reserve(v, 'grenzbau')!.m2).toBeGreaterThan(3 * 7 * 14.2 - 1);
    expect(punkt(x, v).stand).toBe('erfuellt');
  });
  it('an ein Haus mit 5 Geschossen (15 m) wird angebaut, an eines mit 2 (6 m) nicht über 6 m; kein Haken', () => {
    const haus = (geschosse: number): Haus => ({ ort: [-12, 6, 0, 24], geschosse });
    const hoch = reihe('QII', [haus(5)]), v = rechne(hoch);
    expect(eg(v).gf).toBeCloseTo(16.5 * 15, 0);
    const p = punkt(hoch, v);
    expect(p.stand).toBe('offen');
    expect(p.wert).toMatch(/Art\. 7 Abs\. 2 BZO.*Geschosse im Register mal 3 m/);
    const f = (h: number) => baufeld(reihe('QII', [haus(2)]).lage, hoch.recht, { haus: { richtung: 0, laenge: 10, tiefe: 10, hoehe: h } }).grenze.filter(g => g.nachbar === '2' && g.a[1] > 8 && g.a[1] < 20 && g.b[1] > 8);
    expect(f(5.9).every(g => g.abstand === 0)).toBe(true);
    expect(f(6.1).every(g => g.abstand === 3.5)).toBe(true);
  });
});

describe('QIII: angebaut nur, wo schon ein Haus auf der Grenze steht (Art. 24o Abs. 4 BZO)', () => {
  it('2 m von der Grenze: 15 × 12 = 180 m²; mit Näherbaurecht 5 m zum Haus (Abs. 3), also 3 m zur Grenze', () => {
    const x = reihe('QIII', [AN, { ort: [22, 0, 34, 12] }]), v = rechne(x);
    expect(eg(v).gf).toBeCloseTo(180, 0);
    const n = reserve(v, 'naeherbau')!, z = reserve(v, 'grenzbau')!;
    // 2 m mehr Breite auf 11.2 m innen, in mindestens fünf Geschossen; gemeinsam gebaut 5 m.
    expect(n.m2).toBeGreaterThan(5 * 2 * 11.2 - 1);
    expect(n.satz).toMatch(/Art\. 24o Abs\. 3 BZO.*von 7 auf 5 m sinken, nicht tiefer/);
    expect(z.m2 / n.m2).toBeCloseTo(2.5, 1);
    expect(z.satz).toMatch(/nur, wenn beide Gebäude gleichzeitig erstellt werden/);
    // Auf der Grenze zu 2 gebaut, der Ergänzungsplan offen: kein Haken, der Vorbehalt steht da.
    const p = punkt(x, v);
    expect(p.stand).toBe('offen');
    expect(p.wert).toMatch(/Vorbehalt Art\. 24o Abs\. 4.*nicht nachgesehen/);
  });
});

describe('QI, Gebiet b: «Maximal» rechnet hofseitig ohne § 270 PBG (Verwaltungsgericht VB.2003.00340, E. 4.2 und 4.3)', () => {
  const an3: Haus = { ort: [20, 0, 32, 12] };
  it('Parzelle 13 m tief: «Realistisch» 9.5 m, «Maximal» bis zur Parallele in 12 m; der Unterschied steht mit Zahl da', () => {
    // Hinten stehen Häuser, 2 m hinter der Grenze.
    const x = reihe('QI', [AN, an3, { ort: [0, 15, 20, 25] }], 13);
    const v = rechne(x), m = rechne(x, 'maximal');
    // Vorsichtig zählt auch § 274: 7 m zum Haus bei y = 15, also 8 m tief statt 9.5.
    expect(eg(v).gf).toBeCloseTo(20 * 8, 0);
    expect(eg(m).gf).toBeCloseTo(20 * 12, 0);
    expect(reserve(v, 'abstand')!.satz).toMatch(/VB\.2003\.00340, E\. 4\.2 und 4\.3.*zur früheren Bauordnung/);
    expect(v.satz).not.toMatch(/VB\.2003/);
    expect(m.satz).toMatch(/VB\.2003\.00340, zur früheren Bauordnung.*das Bauamt muss es bestätigen/);
    const s = m.pruefen.find(t => /«Maximal» rechnet hofseitig ohne kantonalen Abstand/.test(t))!;
    expect(s).toMatch(/3\. Dezember 2003.*«einen bewussten Ausschluss».*früheren Bauordnung.*Das Bauamt muss es bestätigen/);
    // Jedes der fünf Vollgeschosse verliert mindestens 4 × 19.2 m².
    expect(Number(/sonst sind es ([\d'’]+) m² weniger/.exec(s)![1].replace(/\D/g, ''))).toBeGreaterThan(5 * 4 * 19.2 - 1);
    expect(reserve(m, 'abstand')).toBeNull();
    expect(punkt(x, m).stand).toBe('offen');
    expect(punkt(x, v).stand).toBe('erfuellt');
  });
  it('im Gebiet a gelten die kantonalen Abstände auch in «Maximal» (Art. 24g Abs. 5 lit. a)', () => {
    const x = reihe('QI', [AN, an3], 13), a = { ...x, recht: baurecht(regelnAusZh({ typ_gemeindename: 'Zürich', typ_zh_code: 'C1306', typ_gde_bezeichnung: 'Quartiererhaltungszone', untergeschosse_max: 1, firsthoehe_max: 5, wohnanteil_min: 90, ...ZONEN.QI, typ_gde_abkuerzung: 'QI/5a' }), 'ZH') };
    expect(eg(rechne(a, 'maximal')).gf).toBeCloseTo(20 * 9.5, 0);
    expect(rechne(a, 'maximal').hofFrei).toBe(false);
  });
});

describe('Prüffälle, am Kataster gemessen', () => {
  it('Q04 (QII/4): das Haus auf N0404 steht 1.69 m von der Grenze; jedes Geschoss hält 7 m zu ihm', () => {
    const x = laden('q04');
    for (const art of ['realistisch', 'maximal'] as const) {
      const v = rechne(x, art), haus = x.lage.boden.find(b => b.egid === 3)!.umriss;
      for (const g of v.koerper[0].geschosse) expect(zum(g.umriss, haus)).toBeGreaterThanOrEqual(6.99);
      expect(v.nachbarhaeuser!.find(h => h.nachbar === 'N0404')!.zurGrenze).toBeCloseTo(1.69, 2);
      expect(punkt(x, v).wert).toMatch(/m zum Haus auf N0404, das 1\.69 m von der Grenze steht \(verlangt 7\.0 m\)/);
    }
    // Der Prüfer rechnete bei 7 m nur zu diesem Haus 670 statt 1'244 m²; seitlich zu N0408 gelten dazu 3.5 m.
    const v = rechne(x);
    expect(v.innen).toBeGreaterThan(600);
    expect(v.innen).toBeLessThan(670);
    expect(reserve(v, 'grenzbau')!.m2).toBeGreaterThan(500);
  });
  it('Q03 (QIII/5a): das Haus auf N0322 steht 3.37 m von der Grenze, der Ergänzungsplan bezeichnet sie', () => {
    const x = laden('q03'), v = rechne(x), haus = x.lage.boden.find(b => b.egid === 26)!.umriss;
    for (const g of v.koerper[0].geschosse) expect(zum(g.umriss, haus)).toBeGreaterThanOrEqual(6.99);
    const p = punkt(x, v);
    expect(p.wert).toMatch(/N0322, das 3\.37 m von der Grenze steht.*Vorbehalt Art\. 24o Abs\. 4.*Ergänzungsplan Musterstrasse bezeichnet die Grenze zu N0322 und N0313/);
    expect(pfeileFuer(['AU1346'])).toEqual([{ nachbar: 'AU1345', plan: 'Langstrasse' }]);
    expect(pfeileFuer(['Q03', 'N0322'])).toEqual([{ nachbar: 'N0313', plan: 'Musterstrasse' }]);
  });
  it('Q22 (QI/5b): «Realistisch» hält § 274 auch zum Haus auf N2211, je Geschoss mit der Mehrhöhe', () => {
    const x = laden('q22'), v = rechne(x), haus = x.lage.boden.find(b => b.egid === 12)!.umriss;
    for (const g of v.koerper[0].geschosse.filter(q => q.art === 'voll')) {
      // Grenzabstand des Geschosses (über 12 m plus Mehrhöhe) und 3.5 m; vorher 5.41 m am Erdgeschoss. Das oberste zählt bis zur Traufe.
      const h = g.name === '4. Obergeschoss' ? v.koerper[0].dach!.traufe : g.bis;
      expect(zum(g.umriss, haus)).toBeGreaterThanOrEqual(3.5 + 3.5 + Math.max(0, h - 12) - 0.03);
    }
    const m = rechne(x, 'maximal');
    // Der Prüfer: ohne kantonale Abstände 2'398 m² im Haus an der Strasse (mit 5 Vollgeschossen und 2 Dachgeschossen).
    expect(m.koerper[0].geschosse.filter(g => g.art === 'voll').every(g => Math.abs(g.gf - eg(m).gf) < 1)).toBe(true);
    expect(m.innen).toBeGreaterThan(2550);
  });
  it('ein Haus, dessen Ecken auf der Grenze liegen, gilt als Haus nebenan (Z064 an Z048)', () => {
    const v = rechne({ ...reihe('QIII', [AN, { ort: [20, 0, 32, 12] }]) });
    expect(eg(v).gf).toBeCloseTo(240, 0);
    expect(v.nachbarhaeuser!.every(h => h.angebaut)).toBe(true);
  });
});
