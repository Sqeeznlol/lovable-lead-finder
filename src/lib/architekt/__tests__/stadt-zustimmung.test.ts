/**
 * Quartiererhaltungszonen der Stadt Zürich, zweite Gegenprüfung vom 24. Dezember 2026: kein Haus ohne eigene Strassenfront
 * (Q15), die Baulinie belegt die Strasse (Q18), das Haus jenseits der Gasse steht seitlich (Q03), Sätze nach
 * gemessenen Abständen (Z014), ohne Nachbarparzellen keine Rechnung, und die Variante «Mit Zustimmung». Wortlaut in
 * zuerich-q.ts und huelle-q.ts; die Zahlen an Rechtecken sind von Hand gerechnet.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { regelnAusZh } from '@/lib/machbarkeit-daten';
import { baurecht } from '@/lib/architekt/baurecht';
import { variante } from '@/lib/architekt/volumen';
import { pruefliste } from '@/lib/architekt/pruefliste';
import { hauptvariante, volumenstudie } from '@/lib/architekt/studie';
import { abstandStrecken, flaecheMass, gemeinsam, kanten, type Flaeche, type Punkt } from '@/lib/architekt/geometrie';
import type { Lage, OhneHaus, Variante } from '@/lib/architekt/typen';
import { FAELLE_OHNE_ZIFFER, FAELLE_STRASSE } from './faelle';

type R = [number, number, number, number];
const r = ([x0, y0, x1, y1]: R): Flaeche => [[[[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as Punkt[]]];
const recht = (kuerzel: string) => baurecht(regelnAusZh({ typ_gemeindename: 'Zürich', typ_zh_code: 'C1306', typ_gde_bezeichnung: 'Quartiererhaltungszone', untergeschosse_max: 1, firsthoehe_max: 5, wohnanteil_min: 90,
  typ_gde_abkuerzung: kuerzel, ...(kuerzel.startsWith('QII/') ? { vollgeschosse_max: 3, dachgeschosse_max: 1, gebaeudehoehe_max: 11.5 } : { vollgeschosse_max: 5, dachgeschosse_max: 2, gebaeudehoehe_max: 18 }) }), 'ZH');
interface Ding { ort?: R; umriss?: Flaeche; art?: Lage['boden'][number]['art']; text?: string }
/** Parzelle 20 × 40 m, Nachbar 2 westlich, 3 östlich, 4 dahinter, 5 davor; `strasse`: 5 ist eine Strasse. */
function platz(haeuser: Ding[], o: { strasse?: boolean; tiefe?: number; baulinien?: Lage['baulinien']; boden?: Ding[] } = {}): Lage {
  const t = o.tiefe ?? 40, p = (nummer: string, x: R) => ({ nummer, egrid: null, bfs: null, flaeche: (x[2] - x[0]) * (x[3] - x[1]), umriss: r(x) });
  const b = (d: Ding, i: number, art: Lage['boden'][number]['art']) => ({ art: d.art ?? art, text: d.text ?? 'Gebäude Wohnen', egid: art === 'gebaeude' ? i + 1 : null, umriss: d.umriss ?? r(d.ort!) });
  return {
    stand: '2026-12-24', umkreis: 40, parzelle: p('1', [0, 0, 20, t]),
    nachbarn: [p('2', [-20, 0, 0, t]), p('3', [20, 0, 40, t]), p('4', [-20, t, 40, t + 40]), p('5', [-20, -12, 40, 0])],
    boden: [...(o.strasse === false ? [] : [b({ ort: [-20, -12, 40, 0], text: 'Strasse' }, 0, 'strasse')]), ...(o.boden ?? []).map((d, i) => b(d, i, 'befestigt')), ...haeuser.map((d, i) => b(d, i, 'gebaeude'))],
    register: haeuser.map((d, i) => ({ egid: i + 1, punkt: (d.umriss ? d.umriss[0][0][0] : [d.ort![0] + 1, d.ort![1] + 1]) as Punkt, geschosse: 5 })),
    unterirdisch: [], baulinien: o.baulinien ?? [], abstandslinien: [], sperrflaechen: [], festlegungen: [], gelaende: [], luecken: [],
  };
}
function laden(datei: string) {
  const f = JSON.parse(readFileSync(join(__dirname, 'faelle', `${datei}.json`), 'utf8')) as { zone: Record<string, unknown>; lage: Lage };
  return { lage: f.lage, zone: regelnAusZh(f.zone), recht: baurecht(regelnAusZh(f.zone), 'ZH') };
}
const haus = (l: Lage, re: ReturnType<typeof recht>, art: Variante['art'] = 'realistisch'): Variante => { const v = variante(l, re, art); if ('grund' in v) throw new Error(v.grund); return v; };
const keins = (l: Lage, re: ReturnType<typeof recht>, art: Variante['art'] = 'realistisch'): OhneHaus => { const v = variante(l, re, art); if (!('grund' in v)) throw new Error(`Haus mit ${v.innen} m²`); return v; };
const eg = (v: Variante) => v.koerper[0].geschosse.find(g => g.art === 'voll')!;
const zum = (u: Punkt[], h: Flaeche) => Math.min(...kanten(u).flatMap(e => h.flatMap(f => kanten(f[0])).map(k => abstandStrecken(e.a, e.b, k.a, k.b))));
const abstandPunkt = (re: ReturnType<typeof recht>, v: Variante) => pruefliste({ recht: re, variante: v, projekt: null }).find(p => p.titel === 'Grenzabstand')!;
const AN: Ding = { ort: [-12, 0, 0, 12] };

describe('Ohne eigene Strassenfront kein Haus an der Strasse (Art. 24g und 24o Abs. 1 BZO)', () => {
  const rundum: Ding[] = [{ ort: [-12, 0, -2, 38] }, { ort: [22, 0, 34, 38] }, { ort: [0, 42, 20, 52] }, { ort: [0, -11, 20, -2] }];
  it('Gebiet d: weder Randgebäude noch Hofgebäude, in keiner Variante (Art. 24h Abs. 4)', () => {
    for (const art of ['realistisch', 'maximal', 'zustimmung'] as const) {
      const k = keins(platz(rundum, { strasse: false }), recht('QI/5d'), art);
      expect(k.grund).toMatch(/keine eigene Front.*«entlang von Strassen und Plätzen» \(Art\. 24g Abs\. 1 BZO\)\. «Im Gebiet d darf der Hofbereich nicht weiter überbaut werden» \(Art\. 24h Abs\. 4 BZO\)/);
    }
  });
  it('Gebiet b und QIII: nur Hofgebäude, in b höchstens ein Drittel und zwei Vollgeschosse, 7 m zu jedem Haus; QII: keines', () => {
    const l = platz(rundum, { strasse: false });
    for (const art of ['realistisch', 'maximal'] as const) {
      const v = haus(l, recht('QI/5b'), art);
      expect(v.koerper.every(k => k.hofgebaeude)).toBe(true);
      expect(v.grundflaeche).toBeLessThanOrEqual(800 / 3 + 0.5);
      expect(v.vollgeschosse).toBe(2);
      for (const k of v.koerper) for (const b of l.boden) expect(zum(k.geschosse[0].umriss, b.umriss)).toBeGreaterThanOrEqual(6.99);
      expect(haus(l, recht('QIII/5b'), art).koerper.every(k => k.hofgebaeude)).toBe(true);
      expect(keins(l, recht('QII/3'), art).grund).toMatch(/Art\. 24l Abs\. 3 BZO/);
    }
  });
  it('Q15 (QI/5d), Innenhof mit acht Häusern: vorher 2’754 m² von Grenze zu Grenze', () => {
    const x = laden(FAELLE_STRASSE.q15);
    for (const art of ['realistisch', 'maximal'] as const) expect(keins(x.lage, x.recht, art).grund).toMatch(/^Hier kann kein Neubau stehen\./);
  });
  it('eine Zufahrt von 4 m ist keine Front für ein Randgebäude', () => {
    const l = platz([], { strasse: false, boden: [{ ort: [0, -12, 4, 0], art: 'strasse', text: 'Strasse' }] });
    l.nachbarn = [...l.nachbarn.filter(n => n.nummer !== '5'), { nummer: '5', egrid: null, bfs: null, flaeche: 60, umriss: r([0, -12, 4, 0]) }, { nummer: '6', egrid: null, bfs: null, flaeche: 420, umriss: r([4, -12, 40, 0]) }];
    expect(keins(l, recht('QI/5d')).grund).toMatch(/nur 4 m eigene Strassenfront/);
    // QII misst die Tiefe ab der Strassenabstandslinie und nennt keine Randgebäude: gerechnet, aber als Frage mit der ganzen Fläche.
    const v = haus(l, recht('QII/3')), f = v.klaeren!.find(k => /schmaler Strassenfront/.test(k.titel))!;
    expect(f.m2).toBeCloseTo(v.innen, 0);
    expect(f.wenn).toBe('weniger');
  });
});

describe('Woran die Grenze liegt', () => {
  it('eine Verkehrsbaulinie auf der Grenze belegt die Strasse, auch wo davor «befestigte Fläche» liegt', () => {
    // Die Strasse beginnt erst 4 m vor der Grenze; die Linie wirkt nach Süden (rechts der Laufrichtung nach Osten).
    const o = { strasse: false, boden: [{ ort: [-20, -4, 40, 0] as R, text: 'befestigte Fläche' }, { ort: [-20, -12, 40, -4] as R, art: 'strasse' as const, text: 'Strasse' }] };
    const linie = { linie: [[-20, 0], [40, 0]] as Punkt[], wirkseite: 'rechts' as const, typ: 'Baulinie.Verkehr', verkehr: true, zustaendigkeit: 'kommunal' as const, datum: null, dokument: null };
    const mit = haus(platz([AN, { ort: [20, 0, 32, 12] }], { ...o, baulinien: [linie] }), recht('QI/5b'));
    expect(eg(mit).gf).toBeCloseTo(20 * 12, 0);
    expect(mit.baufeld.grenze.filter(g => g.nachbar === '5').every(g => g.art === 'strasse' && g.baulinie)).toBe(true);
    // Wirkt sie zur Parzelle hin, belegt sie davor nichts.
    // Die Vermessung zeigt hier keine Strasse: sonst drehte die Studie die Linie (baulinien.ts, stadt-rechnung.test.ts).
    expect(variante(platz([AN], { strasse: false, boden: [{ ort: [-20, -12, 40, 0] as R, text: 'befestigte Fläche' }], baulinien: [{ ...linie, wirkseite: 'links' }] }), recht('QI/5d'), 'realistisch')).toHaveProperty('grund');
  });
  it('Q18 (QIII/5b): zwei Fronten statt einer, 296 statt 162 m² Grundfläche (Nachrechnung des Prüfers: 296)', () => {
    const x = laden(FAELLE_STRASSE.q18);
    expect(eg(haus(x.lage, x.recht)).gf).toBeCloseTo(296, 0);
  });
  it('Q03: das Haus jenseits der Gasse steht seitlich und verlangt keine Mehrhöhe: 1’907 und 2’083 m² (Prüfer)', () => {
    const x = laden(FAELLE_OHNE_ZIFFER.q03), v = haus(x.lage, x.recht);
    // Der Prüfer rechnete die Hülle, bei «Realistisch» ohne Lukarnen (34 m²); gerechnet ist seither das baubare Haus darin (stadt-form.test.ts).
    const m = haus(x.lage, x.recht, 'maximal');
    expect(Math.abs(m.huelle!.innen - 2083)).toBeLessThan(1);
    expect(Math.abs(v.huelle!.innen - 34 - 1907)).toBeLessThan(1.5);
    expect(v.innen / v.huelle!.innen).toBeGreaterThan(0.98);
    expect(v.pruefen.join(' ')).not.toMatch(/über 12 m wächst der Abstand/);
  });
  it('ein Nachbarhaus, das auf die Parzelle ragt, wird nicht überbaut (Z102 auf Z078)', () => {
    const ragt: R = [-12, 0, 2, 12], v = haus(platz([{ ort: ragt }, { ort: [20, 0, 32, 12] }]), recht('QI/5b'));
    expect(eg(v).gf).toBeCloseTo(18 * 12, 0);
    for (const g of v.koerper[0].geschosse) expect(flaecheMass(gemeinsam([[g.umriss]], r(ragt)))).toBeLessThan(0.1);
  });
  it('kein schräger Rest zwischen Grenze und 3.5 m, wo das Haus nebenan erst hinter der Bautiefe am nächsten steht (Z019)', () => {
    const schraeg: Flaeche = [[[[27.5, 0], [34, 0], [34, 20], [22, 20]] as Punkt[]]], v = haus(platz([AN, { umriss: schraeg }]), recht('QI/5b'));
    expect(Math.max(...eg(v).umriss.map(p => p[0]))).toBeLessThanOrEqual(16.51);
    expect(v.nachbarhaeuser!.find(h => h.nachbar === '3')!.seitlich).toBe(true);
    expect(v.reserven!.find(x => x.art === 'grenzbau')!.satz).toMatch(/neben dem Haus auf 3 \(/);
  });
});

describe('Sätze nach den gemessenen Abständen, Brandschutz (VKF 15-15, Ziffer 2.2)', () => {
  it('«Maximal» 13 m tiefe Parzelle: 1 m zur Grenze, 3 m zum Haus dahinter, kein «3.5 m» für diese Grenze', () => {
    const re = recht('QI/5b'), l = platz([AN, { ort: [20, 0, 32, 12] }, { ort: [0, 15, 20, 25] }], { tiefe: 13 }), v = haus(l, re, 'maximal'), p = abstandPunkt(re, v);
    expect(p.wert).toMatch(/1\.00 m zur Grenze 4 \(dort ist kein Abstand verlangt\)/);
    expect(p.wert).not.toMatch(/sonst 3\.5 m|Grenzen mindestens 3\.5 m/);
    const b = v.klaeren!.find(k => k.titel === 'Brandschutzabstand')!;
    expect(b.satz).toMatch(/^3 m zum Haus auf 4: verlangt sind zwischen Häusern 5 m.*7\.5 m, wenn eine, 10 m/);
    expect(b.artikel).toMatch(/VKF-Brandschutzrichtlinie 15-15, Ziffern 2\.2 und 2\.4/);
    // Das Hofurteil steht als Frage mit der Fläche, die sonst wegfällt.
    const h = v.klaeren!.find(k => k.titel === 'Hofseitig kein kantonaler Abstand')!;
    expect(h.wenn).toBe('weniger');
    expect(h.m2!).toBeGreaterThan(5 * 4 * 19.2 - 1);
    expect(haus(l, re).klaeren!.some(k => k.titel === 'Brandschutzabstand')).toBe(false);
  });
});

describe('Fehlen die Nachbarparzellen, wird nicht gerechnet', () => {
  it('jede Variante sagt es (Q18: sonst 711 statt 557 m² im Titel)', () => {
    const x = laden(FAELLE_STRASSE.q18), s = volumenstudie({ ...x.lage, nachbarn: [] }, x.zone, 'ZH', 'Zürich');
    expect(s.varianten).toHaveLength(3);
    for (const v of s.varianten) expect('grund' in v && v.grund).toMatch(/^Die Nachbarparzellen liessen sich beim Kanton nicht laden.*Nochmals laden\.$/);
  });
});

describe('Variante «Mit Zustimmung»', () => {
  const zwei: Ding = { ort: [22, 0, 34, 12] };
  it('QI: bis an die Grenze, nennt die Parzelle, beide Abstände, die Fläche und was bei 5 m bliebe; nie erlaubt', () => {
    const re = recht('QI/5b'), l = platz([AN, zwei]), real = haus(l, re), v = haus(l, re, 'zustimmung');
    expect(eg(v).gf).toBeCloseTo(240, 0);
    expect(v.zustimmungen).toHaveLength(1);
    expect(v.zustimmungen![0]).toMatchObject({ parzelle: '3', grenze: { soll: 3.5 }, haus: { soll: 7 } });
    expect(v.zustimmungen![0].haus!.ist).toBeCloseTo(2, 1);
    expect(v.vorbehalt).toMatch(/^Nur mit Zustimmung der Eigentümerschaft von Parzelle 3 \(auf der Grenze statt 3\.5 m davor, 2 statt 7 m zu ihrem Haus\).*Bauamt.*Verlangt es 5 m/);
    const k = v.klaeren!.find(x => x.titel === 'Zustimmung von 3')!;
    expect(k.m2).toBeCloseTo(v.innen - real.innen, 0);
    expect(k.wenn).toBe('weniger');
    // Dieselbe Zahl, die «Realistisch» als Reserve nennt.
    expect(real.reserven!.find(x => x.art === 'grenzbau')!.m2).toBeCloseTo(k.m2!, 0);
    const p = abstandPunkt(re, v);
    expect(p.stand).toBe('offen');
    expect(p.wert).toMatch(/mit Zustimmung, ohne sie 7\.0 m.*nur mit Zustimmung der Eigentümerschaft von 3/);
  });
  it('QIII: nie näher als 5 m an das Haus (Art. 24o Abs. 3)', () => {
    const v = haus(platz([AN, zwei]), recht('QIII/5b'), 'zustimmung');
    expect(eg(v).gf).toBeCloseTo(17 * 12, 0);
    for (const g of v.koerper[0].geschosse) expect(zum(g.umriss, r(zwei.ort!))).toBeGreaterThanOrEqual(4.99);
  });
  it('bringt die Zustimmung nichts, steht das da statt desselben Hauses', () => {
    expect(keins(platz([AN, { ort: [20, 0, 32, 12] }]), recht('QI/5b'), 'zustimmung').grund).toMatch(/nicht mehr Fläche als «Realistisch»/);
  });
  it('Q04: drei Parzellen, dritte Variante, nie Empfehlung', () => {
    const x = laden(FAELLE_OHNE_ZIFFER.q04), s = volumenstudie(x.lage, x.zone, 'ZH', 'Zürich');
    expect(s.varianten.map(v => v.art)).toEqual(['realistisch', 'maximal', 'zustimmung']);
    const v = s.varianten[2] as Variante;
    expect(v.zustimmungen!.map(z => z.parzelle)).toEqual(['N0404', 'N0407', 'N0408']);
    expect(v.klaeren!.some(k => k.titel === 'Brandschutzabstand')).toBe(true);
    expect(hauptvariante(s)!.art).toBe('realistisch');
  });
  it('Schöneggstrasse 18 (AU1346): ohne Zustimmung kein Neubau, mit ihr eines; dazu, was das bestehende Haus zulässt', () => {
    const x = laden(FAELLE_OHNE_ZIFFER.schoenegg), s = volumenstudie(x.lage, x.zone, 'ZH', 'Zürich');
    expect(hauptvariante(s)).toBeNull();
    const [real, , zust] = s.varianten as [OhneHaus, OhneHaus, Variante];
    expect(zust.innen).toBeGreaterThan(300);
    expect(zust.satz).toMatch(/Nur mit Zustimmung der Eigentümerschaft von Parzelle AU1345.*ohne sie steht hier kein Neubau/);
    expect(real.bestand!.join(' ')).toMatch(/«Bestehende Bauten und Anlagen, die Bauvorschriften widersprechen, dürfen umgebaut.*\(§ 357 Abs\. 1 PBG\).*sagt die Bauordnung für diese Zone nicht/);
    expect(real.klaeren!.map(k => k.titel)).toEqual(expect.arrayContaining(['Näherbaurecht mit dem Nachbarn', 'Umbau im bestehenden Profil', 'Ersatzbau im bisherigen Profil']));
    for (const k of real.klaeren!) expect(k.artikel).toMatch(/§|Art\./);
  });
});
