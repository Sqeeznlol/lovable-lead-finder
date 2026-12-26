/**
 * Zonen ohne Ziffer in der Stadt Zürich (19. Dezember 2026, Julian zur Schöneggstrasse 18: «Nicht rechenbar», Baufeld
 * 19 m² mit Grenzabständen rundum). Quartiererhaltungszonen rechnen über die Hülle; die Ausnützung ist ein Ergebnis.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { regelnAusZh } from '@/lib/machbarkeit-daten';
import { baurecht, baurechtZeilen } from '@/lib/architekt/baurecht';
import { baufeld } from '@/lib/architekt/baufeld';
import { variante } from '@/lib/architekt/volumen';
import { bauweiseZuerich, istKernzoneZuerich, quartierZone } from '@/lib/architekt/zuerich-q';
import { attikaRuecksprungQ } from '@/lib/architekt/huelle-q';
import { abstandPunktStrecke } from '@/lib/architekt/geometrie';
import { bauprojekt } from '@/lib/architekt/projekt';
import { hnfFuerSeite } from '@/lib/architekt/studie';
import { achseDurch, huellenDach, geschosseImSchnitt } from '@/components/architekt/schnitt-daten';
import type { Geschoss, Lage } from '@/lib/architekt/typen';

function laden(name: string) {
  const f = JSON.parse(readFileSync(join(__dirname, 'faelle', `${name}.json`), 'utf8')) as { adresse: string; zone: Record<string, unknown>; lage: Lage };
  const zone = regelnAusZh(f.zone);
  return { ...f, zone, recht: baurecht(zone, 'ZH') };
}

describe('Quartiererhaltungszonen der Stadt Zürich', () => {
  it('liest Kürzel und Gebiet', () => {
    expect(quartierZone('QIII/5a')).toEqual({ typ: 'QIII', geschosse: 5, gebiet: 'a' });
    expect(quartierZone('QII/4')).toEqual({ typ: 'QII', geschosse: 4, gebiet: null });
    expect(quartierZone('W4')).toBeNull();
    expect(bauweiseZuerich('QIII/5a', 'Kloten')).toBeNull();
    expect(istKernzoneZuerich('K', 'Zürich')).toBe(true);
    expect(istKernzoneZuerich('K', 'Kloten')).toBe(false);
  });

  it('QIII/5a: Bautiefe 16 m (Art. 24o Abs. 5), geschlossen (Abs. 4), Grenzabstand 3.5 m (Abs. 2)', () => {
    const b = bauweiseZuerich('QIII/5a', 'Zürich')!;
    expect(b.bautiefe!.wert).toBe(16);
    expect(b.bautiefe!.herkunft.quelle).toMatch(/Art\. 24o Abs\. 5 \(S\. 29\)/);
    expect(b.geschlossen.erlaubt).toBe(true);
    expect(b.grenzabstand.wert).toBe(3.5);
    expect(bauweiseZuerich('QIII/4b', 'Zürich')!.bautiefe!.wert).toBe(12);
    expect(bauweiseZuerich('QII/4', 'Zürich')!.bautiefe!.wert).toBe(16);
  });

  it('Schöneggstrasse 18: Werte des Kantons in den Regeln, keine Ziffer, aber rechenbar', () => {
    const { recht, lage: echt } = laden('zuerich-schoeneggstrasse-18');
    // Das Haus auf AU1345 steht 1.86 m von der Grenze: ohne Zustimmung bleibt auf 10 m Breite kein Haus, die Studie nennt, was
    // mit Näherbaurecht oder gemeinsamem Bau ginge (stadt-gebaeudeabstand.test.ts). Hier stünden die Häuser auf der Grenze.
    const wirklich = variante(echt, recht, 'realistisch');
    expect('grund' in wirklich && wirklich.grund).toMatch(/Art\. 24o Abs\. 3 BZO.*AU1345 \(1\.86 m von der Grenze\).*Art\. 24o Abs\. 4 BZO/);
    const lage: Lage = { ...echt, boden: [...echt.boden.filter(b => b.egid !== 148726 && b.egid !== 2366122), ...['AU1345', 'AU1348'].map(nr => ({ art: 'gebaeude' as const, text: 'angenommen', egid: null, umriss: echt.nachbarn.find(n => n.nummer === nr)!.umriss }))] };
    expect(lage.parzelle.nummer).toBe('AU1346');
    expect(recht.ziffer).toBeNull();
    expect(recht.bauweise?.typ).toBe('QIII');
    expect(recht.vollgeschosse?.wert).toBe(5);
    expect(recht.dachgeschosse?.wert).toBe(2);
    expect(recht.untergeschosse?.wert).toBe(1);
    expect(recht.hoehe?.wert).toBe(18);
    expect(recht.dachhoehe?.wert).toBe(5);
    expect(recht.offen.join(' ')).not.toMatch(/weder Ausnützungs- noch Baumassenziffer: wie viel/);
    expect(baurechtZeilen(recht).some(z => z.titel === 'Bautiefe ab der Bauflucht')).toBe(true);

    const f = baufeld(lage, recht);
    // Vorher 19 m² mit Grenzabständen rundum: in geschlossener Bauweise an die seitlichen Grenzen, auf die Flucht.
    expect(f.m2).toBeGreaterThan(50);
    expect(f.grenze.some(g => g.art === 'nachbar' && g.abstand === 0)).toBe(true);
    expect(f.grenze.filter(g => g.art === 'strasse').every(g => g.abstand === 0)).toBe(true);

    const v = variante(lage, recht, 'realistisch');
    if ('grund' in v) throw new Error(v.grund);
    expect(v.ziffer.huelle).toBe(true);
    expect(v.ziffer.zulaessig).toBe(v.ziffer.erreicht);
    // Alle 5 Vollgeschosse: rückwärtig steht das Haus auf AU1349 an der Grenze (Gebäude 148729), der Grenzbau ist
    // erlaubt (Art. 24o Abs. 4 BZO, § 287 lit. c PBG), und wo er erlaubt ist, gilt § 270 nicht, auch nicht die Mehrhöhe
    // nach Abs. 2 (Fassung bis 28. Februar 2017: «sofern nicht der Grenzbau vorgeschrieben oder erlaubt ist»).
    // Vorher 4 statt 5, weil der Abstand rückwärtig mit 15 m Höhe auf 6.5 m wuchs.
    const hinten = f.grenze.filter(g => g.nachbar === 'AU1349');
    expect(hinten.length).toBeGreaterThan(0);
    expect(hinten.every(g => g.abstand === 0 && /§ 287 lit\. c/.test(g.herkunft.quelle))).toBe(true);
    expect(v.vollgeschosse).toBe(5);
    expect(v.annahmen.some(a => /statt 5/.test(a.wert))).toBe(false);
    expect(v.satz).toMatch(/keine Ziffer/);
    expect(v.pruefen.join(' ')).toMatch(/Bestand: /);
    // Hinten steht die Brandmauer an der Grenze, das Haus füllt die ganze Parzelle (vorher 10.5 × 8.5 m); unter dem Schrägdach ein Dachgeschoss.
    expect(v.koerper[0].geschosse.find(g => g.art === 'voll')!.gf).toBeCloseTo(f.m2, 0);
    expect(v.koerper[0].geschosse.filter(g => g.unterDach)).toHaveLength(1);
  });

  it('rückwärtig ohne angebauten Nachbarn: Grenzabstand und Mehrhöhe bleiben (§ 270 Abs. 2 PBG)', () => {
    const { recht, lage } = laden('zuerich-schoeneggstrasse-18');
    // Ohne das Gebäude auf AU1349 ist nicht belegt, dass der Nachbar anbauen kann: dann gilt der kantonale Abstand.
    const ohne = { ...lage, boden: lage.boden.filter(b => b.egid !== 148729) };
    const f = baufeld(ohne, recht);
    const hinten = f.grenze.filter(g => g.nachbar === 'AU1349');
    expect(hinten.every(g => g.abstand >= 3.5)).toBe(true);
    // QII: Art. 24l Abs. 2 verbietet die geschlossene Bauweise rückwärtig.
    expect(bauweiseZuerich('QII/4', 'Zürich')!.geschlossen.rueckwaertig).toBe(false);
    expect(bauweiseZuerich('QI/5b', 'Zürich')!.geschlossen.rueckwaertig).toBe(false);
    expect(bauweiseZuerich('QIII/5a', 'Zürich')!.geschlossen.rueckwaertig).toBe(true);
  });

  it('QIII/5a, Parzelle Q03 (1045 m²): ohne Ziffer gerechnet, Bautiefe 16 m', () => {
    const { recht, lage } = laden('zuerich-q03');
    expect(recht.bauweise?.typ).toBe('QIII');
    expect(recht.vollgeschosse?.wert).toBe(5);
    const v = variante(lage, recht, 'realistisch');
    if ('grund' in v) throw new Error(v.grund);
    expect(v.ziffer.huelle).toBe(true);
    // Realistisch 15 m tief (Modell des Kantons), maximal die 16 m der Zone.
    expect(v.baufeld.abzuege.some(x => /Bautiefe von 15 m/.test(x.titel))).toBe(true);
    expect(vonHand(lage, recht, 'maximal').baufeld.abzuege.some(x => /Bautiefe von 16 m/.test(x.titel))).toBe(true);
    // Nur die Strasse N0307 trägt eine Bautiefe. Die Gasse N0313 (4 m) ist nicht als Strasse belegt; mit ihr wären es über
    // 300 % Ausnützung (stadt-recht.test.ts).
    expect(v.vollgeschosse).toBe(5);
    expect(v.koerper).toHaveLength(1);
    // 1.84, solange 7 m zum Haus auf N0322 fehlten.
    expect(v.ziffer.erreicht / v.ziffer.flaeche).toBeCloseTo(1.56, 1);
  });

  it('Kernzone: Befund statt Volumen', () => {
    const { lage, zone } = laden('zuerich-schoeneggstrasse-18');
    const recht = baurecht({ ...zone, abkuerzung: 'K', bezeichnung: 'Kernzone' }, 'ZH');
    expect(recht.kernzone).toBe(true);
    const v = variante(lage, recht, 'realistisch');
    expect('grund' in v && v.grund).toMatch(/Kernzone: Ortsbild, Bewilligung offen/);
  });
});

/** Ein Grundstück im Blockrand, von Hand nachrechenbar: 20 m Front im Süden, 40 m tief, Nachbarn links und rechts. */
function reihe(zone: Partial<Record<string, unknown>> = {}, baulinien: Lage['baulinien'] = []) {
  const r = (x0: number, y0: number, x1: number, y1: number) => [[[[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as [number, number][]]];
  const p = (nummer: string, x0: number, y0: number, x1: number, y1: number) => ({ nummer, egrid: null, flaeche: (x1 - x0) * (y1 - y0), umriss: r(x0, y0, x1, y1) });
  const lage = {
    stand: '2026-12-24', umkreis: 40, parzelle: p('1', 0, 0, 20, 40), nachbarn: [p('2', -20, 0, 0, 40), p('3', 20, 0, 40, 40), p('4', -20, 40, 40, 80), p('5', -20, -12, 40, 0)],
    boden: [{ art: 'strasse', text: 'Strasse', umriss: r(-20, -12, 40, 0) }], baulinien, abstandslinien: [], sperrflaechen: [], gelaende: [], luecken: [], festlegungen: [], unterirdisch: [], register: [],
  } as unknown as Lage;
  const recht = baurecht(regelnAusZh({ typ_gemeindename: 'Zürich', typ_zh_code: 'C1306', typ_gde_abkuerzung: 'QI/5b', typ_gde_bezeichnung: 'Quartiererhaltungszone I', vollgeschosse_max: 5, dachgeschosse_max: 2, untergeschosse_max: 1, gebaeudehoehe_max: 18, firsthoehe_max: 5, wohnanteil_min: 80, ...zone }), 'ZH');
  return { lage, recht };
}
const vonHand = (lage: Lage, recht: ReturnType<typeof baurecht>, art: 'realistisch' | 'maximal' = 'realistisch') => {
  const v = variante(lage, recht, art);
  if ('grund' in v) throw new Error(v.grund);
  return v;
};
/** Ohne den Keller: seit dem 25. Dezember 2026 hat ihn jedes Haus; gezählt wird er nirgends. */
const bewohnt = (k: { geschosse: Geschoss[] }) => k.geschosse.filter(g => !g.nurNebenraeume);
const verkehr = (y: number) => ({ linie: [[-20, y], [40, y]], wirkseite: y < 0 ? 'links' : 'rechts', typ: 'Baulinie.Verkehr', verkehr: true }) as unknown as Lage['baulinien'][number];

describe('Hülle der Quartiererhaltungszonen, von Hand gerechnet', () => {
  it('QI/5b, 20 m Front: 5 Vollgeschosse und 2 Dachgeschosse unter dem Schrägdach', () => {
    const { lage, recht } = reihe();
    const v = vonHand(lage, recht);
    const g = bewohnt(v.koerper[0]);
    expect(v.koerper[0].geschosse).toHaveLength(g.length + 1);
    expect(g.map(x => x.name)).toEqual(['Erdgeschoss', '1. Obergeschoss', '2. Obergeschoss', '3. Obergeschoss', '4. Obergeschoss', '1. Dachgeschoss', '2. Dachgeschoss']);
    // Von Brandmauer zu Brandmauer, 12 m tief: innen (20 − 0.8) × (12 − 0.8) = 215.04 m².
    for (const x of g.slice(0, 5)) expect(x.innen).toBeCloseTo(215.04, 1);
    // Unter 45° sind 1.50 m Höhe 1.5 + 0.4·√2 − 0.5 = 1.566 m hinter der Traufe erreicht: (12 − 3.131) × 19.2 = 170.3 m². Dazu je Traufe drei Lukarnen
    // (3 × 1.9 = 5.7 m, ein Drittel sind 6.67 m), innen 1.50 m breit und 1.566 − 0.4 = 1.166 m tief: 6 × 1.75 = 10.5 m².
    expect(g[5].innen).toBeCloseTo(170.28 + 10.49, 1);
    // Im zweiten Dachgeschoss 2.7 m weiter innen: (12 − 8.531) × 19.2 = 66.6 m²; 2.40 m hoch sind 2 × 19.2 = 38.4 m², mehr als die Hälfte.
    expect(g[6].innen).toBeCloseTo(66.6, 0);
    expect(v.innen).toBeCloseTo(5 * 215.04 + 170.28 + 10.49 + 66.6, 0);
    // Erdgeschoss 3.60 m (Wohnanteil 80 %), vier Geschosse zu 3 m, Kniestock 0.50 m.
    expect(v.koerper[0].hoehe).toBeCloseTo(16.1, 6);
    expect(v.koerper[0].dach!.oben).toBeCloseTo(21.1, 6);
  });

  it('das geringere Mass gilt: 12 m zwischen den Baulinien lassen 13.33 m zu, also 4 Vollgeschosse (§§ 278 und 279 PBG)', () => {
    const { lage, recht } = reihe({}, [verkehr(0), verkehr(-12)]);
    const v = vonHand(lage, recht);
    expect(v.vollgeschosse).toBe(4);
    expect(v.koerper[0].hoeheMax!.wert).toBeCloseTo(13.333, 2);
    // 3.6 + 3 × 3 + 0.5 = 13.1 m; das fünfte ginge auch mit 2.70 m nicht: 3.3 + 4 × 2.7 = 14.1 m.
    expect(v.koerper[0].hoehe).toBeCloseTo(13.1, 6);
    expect(v.pruefen.join(' ')).toMatch(/4 statt 5 Vollgeschosse: der Abstand der Baulinien von 12 m lässt 13\.3 m Gebäudehöhe zu/);
  });

  it('ein Dachgeschoss (QII): Schrägdach gegen Attika nach Art. 7a, 2 m statt 3 m zurück', () => {
    expect(attikaRuecksprungQ(3, 2)).toBe(2);
    expect(attikaRuecksprungQ(3, 0.4)).toBeCloseTo(2.6, 9);
    expect(attikaRuecksprungQ(3, 0)).toBe(3);
    const { lage, recht } = reihe({ typ_gde_abkuerzung: 'QII/3', vollgeschosse_max: 3, dachgeschosse_max: 1, gebaeudehoehe_max: 11.5, wohnanteil_min: 90 });
    const g = bewohnt(vonHand(lage, recht).koerper[0]);
    // Seitlich 3.5 m (kein Haus auf der Grenze), also 13 m breit, 15 m tief: Attika innen (15 − 4 − 0.8) × 12.2 = 124.4 m²,
    // unter dem Schrägdach (15 − 3.131) × 12.2 = 144.8 m²; dazu je Traufe zwei Lukarnen (3.8 von höchstens 4.33 m), zusammen 7.0 m².
    expect(g.map(x => x.art)).toEqual(['voll', 'voll', 'voll', 'attika']);
    expect(g[3].innen).toBeCloseTo(144.8 + 6.99, 1);
  });

  it('Hofgebäude nur in «Maximal»: höchstens ein Drittel des Hofs, zwei Vollgeschosse (Art. 24h Abs. 3)', () => {
    const { lage, recht } = reihe();
    expect(vonHand(lage, recht).koerper.some(k => k.hofgebaeude)).toBe(false);
    const h = vonHand(lage, recht, 'maximal').koerper.filter(k => k.hofgebaeude);
    expect(h.length).toBeGreaterThan(0);
    // Der Hof misst 20 × 28 = 560 m²; ein Drittel sind 186.7 m². Zu jeder Grenze 3.5 m.
    expect(h.reduce((s, k) => s + k.geschosse[0].gf, 0)).toBeLessThanOrEqual(186.7);
    for (const k of h) { expect(bewohnt(k)).toHaveLength(2); for (const [x, y] of k.geschosse[0].umriss) { expect(x).toBeGreaterThan(3.49); expect(x).toBeLessThan(16.51); expect(y).toBeLessThan(36.51); expect(y).toBeGreaterThan(11.99); } }
  });
});

describe('Prüfparzelle Q22, Stadt Zürich (24. Dezember 2026)', () => {
  it('5 Vollgeschosse und 2 Dachgeschosse von Brandmauer zu Brandmauer, vorher 4 und ein Attika', () => {
    const { lage, recht } = laden('zuerich-q22');
    const v = vonHand(lage, recht);
    // Vorher 27.6 × 11.6 m mit 1'293 m² innen: die Flucht der Brandmauer hinter 12 m Tiefe trug einen Grenzabstand.
    expect(v.vollgeschosse).toBe(5);
    expect(v.koerper[0].geschosse.filter(g => g.unterDach)).toHaveLength(2);
    expect(v.koerper[0].hoeheMax!.wert).toBeCloseTo((15.03 * 10) / 9, 1);
    const voll = v.koerper[0].geschosse.filter(g => g.art === 'voll');
    // Front 36.1 m; kein Geschoss ragt über das darunter hinaus, jedes hält zur rückwärtigen Grenze den Abstand für seine Höhe.
    const xs = voll[0].umriss.map(p => p[0]);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(36);
    for (let i = 1; i < voll.length; i++) expect(voll[i].gf).toBeLessThanOrEqual(voll[i - 1].gf + 1e-6);
    const n2211 = [[2683737.885, 1249852.36], [2683732.516, 1249850.154]] as [number, number][];
    const zu = (g: (typeof voll)[number]) => Math.min(...g.umriss.map(p => abstandPunktStrecke(p, n2211[0], n2211[1])));
    expect(zu(voll[0])).toBeGreaterThan(3.48);
    expect(zu(voll[4])).toBeGreaterThan(3.48 + 16.1 - 12);
    // Seit dem 25. Dezember: zuerst der Keller (der Boden fällt unter dem Haus, HANG_Q), dann eine Form, die mehr der Hülle nutzt (vorher 1'977 m²).
    // Gleichentags 1'997 auf 1'987 m²: der tiefste Boden am Haus liegt zwischen den Punkten, die vorher zählten; mit ihm wächst der Abstand über 12 m um Zentimeter.
    expect({ innen: Math.round(v.innen), geschosse: v.koerper[0].geschosse.map(g => Math.round(g.innen)) }).toMatchInlineSnapshot(`
      {
        "geschosse": [
          359,
          359,
          359,
          359,
          359,
          288,
          219,
          43,
        ],
        "innen": 1987,
      }
    `);
  });

  it('der Schnitt zeigt dieselben Geschosse wie die Rechnung, mit dem Dachprofil unter 45°', () => {
    const { lage, recht } = laden('zuerich-q22');
    const v = vonHand(lage, recht), k = v.koerper[0], a = achseDurch(k);
    expect(geschosseImSchnitt(a, [k]).map(g => g.name)).toEqual(k.geschosse.map(g => g.name));
    const d = huellenDach(a, k)!;
    expect(d.aussen[0][1]).toBeCloseTo(k.dach!.traufe, 6);
    expect(Math.max(...d.aussen.map(p => p[1]))).toBeCloseTo(k.dach!.oben, 6);
    // 2 m hinter der Traufe ist das Dach 2 m höher.
    const bei = d.aussen.find(p => p[0] >= d.von + 2)!;
    expect(bei[1] - k.dach!.traufe).toBeCloseTo(bei[0] - d.von, 1);
  });

  it('ein Projekt aus Rechtecken gibt es nicht mehr; oben steht die Fläche der Hülle, bis ein Grundriss gezeichnet ist', () => {
    const { lage, recht } = laden('zuerich-q22');
    const v = vonHand(lage, recht);
    // Vorher zeichnete es 907 von 1'656 m² in einem Rechteck von 25.2 × 9.4 m; das gerechnete Haus zeichnet zeile.test.ts.
    expect('grund' in bauprojekt(v, { ...recht, kanton: 'ZH' })).toBe(true);
    expect(hnfFuerSeite(v, null)).toMatchObject({ wert: v.hnf, gezeichnet: false });
    // Ist er gezeichnet, gilt seine Fläche, gleich wie nah er der Schätzung kommt (Abnahme vom 25. Dezember 2026: vorher erst unter 90 %).
    for (const g of [1300, 1500]) expect(hnfFuerSeite(v, g)).toMatchObject({ wert: g, gezeichnet: true });
    expect(hnfFuerSeite(v, 1500).herkunft).toMatch(/9[78] % der Schätzung von 1.530 m²/);
  });
});
