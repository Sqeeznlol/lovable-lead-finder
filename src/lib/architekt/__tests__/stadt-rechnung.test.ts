/**
 * Die Gegenprüfung vom 25. Dezember 2026 an 30 zufälligen Parzellen der Stadt Zürich: fünfmal zu Unrecht «kein Haus», Balkone zu
 * tief, eine Brandmauer neben der Grenze, Häuser, die schweben, und Zahlen, die mehr nannten, als bewohnbar ist. Gemessen wird am
 * Ergebnis, mit eigener Rechnung, wo es geht.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { regelnAusZh } from '@/lib/machbarkeit-daten';
import { baurecht } from '@/lib/architekt/baurecht';
import { baufeldVorbereiten } from '@/lib/architekt/baufeld';
import { variante } from '@/lib/architekt/volumen';
import { wirkseitenPruefen } from '@/lib/architekt/baulinien';
import { baubareFormen, dachHoeheAn, KANTE_AB } from '@/lib/architekt/form-q';
import { bodenQ, eckHoehen, imErdreich } from '@/lib/architekt/hang-q';
import { abstandPunktStrecke, abstandStrecken, flaecheMass, gemeinsam, kanten, ohne, ringMass, type Punkt, type Ring } from '@/lib/architekt/geometrie';
import { zeilenBild, zeilenAnsichten, zeilenSchnittB } from '@/lib/architekt/projekt/zeile-bild';
import { estrichSatz, estrichWege, type ZeilenProjekt } from '@/lib/architekt/projekt/zeile';
import type { ZRaum } from '@/lib/architekt/projekt/zeile-plan';
import { auftragRechnen, type Ergebnis, type Meldung } from '@/components/architekt/plan';
import { zusammenfuehren } from '@/components/architekt/rechnen';
import type { Baulinie, Boden, Lage, Variante } from '@/lib/architekt/typen';
import { fall, FAELLE_ECKE, FAELLE_OHNE_ZIFFER, FAELLE_RECHNUNG } from './faelle';

const ALLE = { ...FAELLE_RECHNUNG, ...FAELLE_OHNE_ZIFFER, q09: FAELLE_ECKE.q09 };
type Fall = keyof typeof ALLE;
const holen = (n: Fall) => { const f = JSON.parse(readFileSync(join(__dirname, 'faelle', `${ALLE[n]}.json`), 'utf8')) as { zone: Record<string, unknown>; lage: Lage }; return { lage: f.lage, zone: regelnAusZh(f.zone), recht: baurecht(regelnAusZh(f.zone), 'ZH') }; };
const merk = new Map<string, ReturnType<typeof variante>>();
const v = (n: Fall, art: Variante['art'] = 'realistisch') => { const k = `${n}|${art}`; if (!merk.has(k)) { const f = holen(n); merk.set(k, variante(f.lage, f.recht, art)); } return merk.get(k)!; };
const haus = (n: Fall, art: Variante['art'] = 'realistisch'): Variante => { const x = v(n, art); if ('grund' in x) throw new Error(`${n} ${art}: ${x.grund}`); return x; };
const voll = (x: Variante) => x.koerper[0].geschosse.filter(g => g.art === 'voll');
const zeilen = new Map<Fall, Ergebnis>();
const projekt = (n: Fall): { x: Variante; p: ZeilenProjekt } => {
  if (!zeilen.has(n)) { const f = holen(n); zeilen.set(n, auftragRechnen({ lage: f.lage, zone: f.zone, dazu: [], nur: 'realistisch' })); }
  const e = zeilen.get(n)!, p = e.zeilen[0];
  if (!p || 'grund' in p) throw new Error(p ? (p as { grund: string }).grund : 'kein Projekt');
  return { x: e.studie!.varianten[0] as Variante, p };
};

describe('Baulinien: die Seite der Strasse kommt aus der Vermessung', () => {
  it('Q21 und Q20: der Kanton führt sie verkehrt, die Studie dreht sie und sagt es', () => {
    expect(haus('q21').innen).toBeGreaterThan(1400);
    expect(haus('q20').innen).toBeGreaterThan(900);
    expect(haus('q20', 'maximal').innen).toBeGreaterThan(1250);
    for (const n of ['q21', 'q20'] as const) {
      expect(haus(n).baufeld.offen.join(' ')).toMatch(/der Kanton führt sie als «wirksam rechts», nach der Amtlichen Vermessung liegt die Strasse auf der anderen Seite/);
      // Das Haus steht nicht auf der Strasse und nicht vor der gedrehten Linie.
      const f = holen(n), strasse = f.lage.boden.filter(b => b.art === 'strasse' || b.art === 'trottoir');
      for (const b of strasse) expect(flaecheMass(gemeinsam([[voll(haus(n))[0].umriss]], b.umriss)), n).toBeLessThan(0.5);
    }
  });
  it('an den übrigen Prüffällen bleibt jede Linie an der Parzelle, wie der Kanton sie führt', () => {
    for (const n of ['q22', 'q02', 'q04', 'q03', 'q05', 'q10', 'schoenegg', 'q14', 'q11', 'q13', 'q12'] as const) {
      const f = holen(n), ks = kanten(f.lage.parzelle.umriss[0][0]);
      for (const [b, w] of wirkseitenPruefen(f.lage.baulinien, f.lage.boden)) {
        const nah = Math.min(...b.linie.slice(1).flatMap((q, i) => ks.map(k => abstandStrecken(b.linie[i], q, k.a, k.b))));
        if (nah < 6) expect(w.stand, `${n} ${b.datum}`).toBe('belegt');
      }
    }
  });
  it('Q16: die Linie jenseits der hinteren Gasse sperrt nur bis zur Linie gegenüber', () => {
    const f = holen('q16'), vor = baufeldVorbereiten(f.lage, f.recht).fuer().abzuege.find(a => a.titel === 'Vor der Verkehrsbaulinie')!;
    expect(vor.m2).toBeGreaterThan(35); expect(vor.m2).toBeLessThan(55);
    expect(haus('q16').innen).toBeGreaterThan(580);
  });

  // Ein erfundenes Grundstück an einer Strasse, um den unklaren Fall zu prüfen.
  const recht4 = (x0: number, y0: number, x1: number, y1: number): Ring => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const linie = (y: number, wirkseite: 'links' | 'rechts'): Baulinie => ({ linie: [[-40, y], [60, y]], wirkseite, typ: 'Baulinie.Verkehr', verkehr: true, zustaendigkeit: 'kommunal', datum: '1950-06-21', dokument: null });
  const boden = (art: Boden['art'], r: Ring): Boden => ({ art, text: art, egid: null, umriss: [[r]] });
  it('zeigt weder Strasse noch Linie gegenüber eine Seite, ist sie unklar; mit Strasse auf der anderen Seite gedreht', () => {
    const l = linie(0, 'links');
    expect(wirkseitenPruefen([l], [boden('gruen', recht4(-40, -30, 60, 30))]).get(l)!.stand).toBe('unklar');
    const m = linie(0, 'links');
    expect(wirkseitenPruefen([m], [boden('strasse', recht4(-40, -10, 60, -1)), boden('gebaeude', recht4(-40, 1, 60, 12))]).get(m)).toMatchObject({ stand: 'gedreht', seite: -1 });
    const o = linie(0, 'links'), g = linie(14, 'rechts');
    expect(wirkseitenPruefen([o, g], [boden('gruen', recht4(-40, -30, 60, 30))]).get(o)!.stand).toBe('belegt');
  });
  it('hängt «kein Haus» an einer Linie mit unklarer Seite, steht «offen» da, mit der Zahl der anderen Seite', () => {
    // Kloten mit einer erfundenen Linie 16 m hinter der Strasse, ausser Reichweite von Fahrbahn und Trottoir: der Kanton zeigt
    // vom Haus weg ins Grundstück. Gilt das, ist der hintere Teil gesperrt und vorn zu wenig Platz.
    const f = fall('lindengarten'), P = f.lage.parzelle.umriss[0][0], weg = (q: Punkt) => Math.min(...f.lage.boden.filter(b => b.art === 'strasse' || b.art === 'trottoir').flatMap(b => b.umriss.flatMap(u => kanten(u[0]))).map(k => abstandPunktStrecke(q, k.a, k.b)));
    const front = kanten(P).filter(k => k.laenge > 8).sort((a, b) => weg([(a.a[0] + a.b[0]) / 2, (a.a[1] + a.b[1]) / 2]) - weg([(b.a[0] + b.b[0]) / 2, (b.a[1] + b.b[1]) / 2]))[0], d: Punkt = [(front.b[0] - front.a[0]) / front.laenge, (front.b[1] - front.a[1]) / front.laenge];
    const auf = (t: number): Punkt => [front.a[0] + d[0] * t - d[1] * 16, front.a[1] + d[1] * t + d[0] * 16];
    const mitLinie: Lage = { ...f.lage, baulinien: [{ ...linie(0, 'rechts'), linie: [auf(-60), auf(front.laenge + 60)], dokument: 'https://oerebdocs.zh.ch/documents?docid=99999' }], boden: f.lage.boden.filter(b => b.art !== 'gebaeude') };
    const x = variante(mitLinie, f.recht, 'realistisch');
    expect('grund' in x).toBe(true);
    if ('grund' in x) { expect(x.offen, x.grund).toBe(true); expect(x.grund).toMatch(/^Offen, nicht «kein Haus».*ÖREB-Dokument 99999.*sind es [\d']+ m² innerhalb der Aussenwand/); }
  });
});

describe('Geschlossene Bauweise', () => {
  it('Q11: eingeschossige Anbauten hinter dem Haus auf der Grenze schalten den Grenzbau nicht ab', () => {
    const x = haus('q11');
    expect(x.aufGrenze!.sort()).toEqual(['N1112', 'N1124']);
    expect(x.innen).toBeGreaterThan(600);
  });
  it('beim Ersatz ist sie in QI vorgeschrieben, wo beide Hauptgebäude auf der Grenze stehen; in QII und QIII sagt es niemand', () => {
    const wer = (n: Fall) => { const f = holen(n); return baufeldVorbereiten(f.lage, f.recht).vorgeschrieben.sort(); };
    expect(wer('q11')).toEqual(['N1112', 'N1124']);
    expect(wer('q16')).toEqual(['N1617', 'N1618']);
    for (const n of ['q04', 'q13', 'q21', 'q03'] as const) expect(wer(n)).toEqual([]);
  });
  it('Q17: jede Wand steht auf der Brandmauer oder hält 3.5 m, in jedem Vollgeschoss', () => {
    for (const art of ['realistisch', 'maximal'] as const) {
      const x = haus('q17', art), nachbar = x.baufeld.grenze.filter(g => g.art === 'nachbar' && g.abstand === 0);
      for (const g of voll(x)) for (const k of kanten(g.umriss)) {
        const m: Punkt = [(k.a[0] + k.b[0]) / 2, (k.a[1] + k.b[1]) / 2];
        const d = Math.min(...nachbar.filter(b => Math.abs(Math.sin(k.richtung - Math.atan2(b.b[1] - b.a[1], b.b[0] - b.a[0]))) < 0.2).map(b => abstandPunktStrecke(m, b.a, b.b)));
        // «Maximal» hält hofseitig keinen kantonalen Abstand (VB.2003.00340), aber auch dort keine Wand gut einen Meter neben der Grenze.
        expect(d < 0.6 || d > (art === 'maximal' ? 1.5 : 3.4), `${art} ${g.name}: ${d.toFixed(2)} m`).toBe(true);
      }
    }
  });
  it('Q12: «Realistisch» und «Maximal» bauen an dieselben Nachbarn an', () => {
    const f = holen('q12'), an = (tief: number) => { const bw = f.recht.bauweise!; return baufeldVorbereiten(f.lage, { ...f.recht, bauweise: { ...bw, tiefeZone: bw.bautiefe!.wert, bautiefe: { ...bw.bautiefe!, wert: tief } } }).nachbarhaeuser.filter(h => h.angebaut).map(h => h.nachbar).sort(); };
    expect(an(15)).toEqual(an(20));
    expect(haus('q12').reserven!.map(r => r.titel).join()).not.toContain('nicht auf der Grenze steht');
  });
});

describe('Form: das Haus füllt die Hülle', () => {
  it('kein Prüffall verschenkt mehr als ein Zehntel; Q12 weniger als 3 %', () => {
    for (const n of ['q12', 'q17', 'q11', 'q21', 'q10', 'q02', 'q13'] as const) {
      const x = haus(n), weg = x.huelle ? 1 - x.innen / x.huelle.innen : 0;
      expect(weg, n).toBeLessThan(n === 'q12' ? 0.03 : 0.1);
      expect(x.huelle?.ohneForm, n).toBeUndefined();
    }
  });
  it('die Form liegt in der Hülle, hat höchstens so viele Kanten wie verlangt, und keine ist zu kurz', () => {
    // Ein Winkel mit zwei runden Rücksprüngen, wie ihn die Abstände zu den Nachbarhäusern schneiden.
    const bogen = (cx: number, cy: number, r: number, a: number, b: number): Punkt[] => Array.from({ length: 9 }, (_, i) => { const w = a + ((b - a) * i) / 8; return [cx + r * Math.cos(w), cy + r * Math.sin(w)]; });
    const huelle: Ring = [[0, 0], [40, 0], [40, 15], ...bogen(22, 22, 8, -1.3, -2.88), [14.27, 30], [0, 30]];
    for (const n of [8, 10]) {
      const [r] = baubareFormen(huelle, n);
      expect(r.length).toBeLessThanOrEqual(n);
      for (const k of kanten(r)) expect(k.laenge).toBeGreaterThanOrEqual(KANTE_AB - 1e-6);
      expect(flaecheMass(ohne([[r]], [[huelle]]))).toBeLessThan(0.3);
      expect(ringMass(r) / ringMass(huelle)).toBeGreaterThan(0.95);
    }
  });
});

describe('Haus am Hang (Q13, 16 %)', () => {
  it('der Boden steht so, wie Art. 24cbis ihn verlangt', () => {
    expect(bodenQ([410, 411, 412], [410, 411, 412])).toEqual({ kote: 411, steil: false });
    // Steigt der Hang hinter dem Haus, bis 1 m über den tiefsten Punkt der Strassenseite, nicht höher.
    expect(bodenQ([410, 410.2], [410, 413]).kote).toBeCloseTo(411, 6);
    expect(bodenQ([410, 414], [410, 414]).steil).toBe(true);
  });
  it('kein Fenster liegt im Boden, und der Keller reicht unter das tiefste Gelände', () => {
    const { x, p } = projekt('q13'), g = p.gelaende!;
    expect(Math.min(...g)).toBeLessThan(-1);
    // Gemessen am Gelände alle zwei Meter rund um das Haus, nicht an der Geraden zwischen den Ecken.
    const l2 = p.gelaendeLinie!, linie = (q: Punkt) => { const k = l2.map((e, i) => ({ e, w: l2[(i + 1) % l2.length], d: abstandPunktStrecke(q, e.q, l2[(i + 1) % l2.length].q) })).sort((x, y) => x.d - y.d)[0], t = Math.hypot(q[0] - k.e.q[0], q[1] - k.e.q[1]) / Math.hypot(k.w.q[0] - k.e.q[0], k.w.q[1] - k.e.q[1]); return k.e.z + (k.w.z - k.e.z) * t; };
    for (const e of p.geschosse) for (const f of e.fenster.filter(q => !q.dach && !q.lukarne && !q.tuer)) expect(f.z0, `${e.kurz}`).toBeGreaterThan(linie([(f.a[0] + f.b[0]) / 2, (f.a[1] + f.b[1]) / 2]) - 0.01);
    expect(p.keller!.von).toBeLessThan(Math.min(...g));
    const s = zeilenSchnittB(p), tiefst = Math.max(...s.schwarz.flat().map(q => q[1]));
    expect(tiefst).toBeGreaterThan(-Math.min(...s.gelaende.map(q => -q[1])));
    const keller = x.koerper[0].geschosse[0];
    expect(keller).toMatchObject({ art: 'unter', nurNebenraeume: true, anrechenbar: 0 });
    // Er zählt nirgends mit.
    expect(x.innen).toBeCloseTo(x.koerper[0].geschosse.filter(q => !q.nurNebenraeume).reduce((t, q) => t + q.innen, 0), 3);
    for (const a of zeilenAnsichten(p)) expect(zeilenBild(p, a.blick).gelaende).not.toBeNull();
  });
  it('das Haus schwebt in keiner Ansicht: unter jeder Fassade reicht der Sockel bis auf die Geländelinie, auch zwischen den Ecken', () => {
    // Vorn liegt das Gelände in der Mitte 2.3 m tiefer als an den Ecken; die Strassenansicht zeigte darunter Luft und den Hang hinter dem Haus.
    const { p } = projekt('q13');
    for (const a of zeilenAnsichten(p)) {
      const b = zeilenBild(p, a.blick), auf = (l: Punkt[], x: number) => { const i = l.findIndex((q, j) => j + 1 < l.length && q[0] <= x && l[j + 1][0] >= x && l[j + 1][0] > q[0]); return i < 0 ? null : l[i][1] + ((l[i + 1][1] - l[i][1]) * (x - l[i][0])) / (l[i + 1][0] - l[i][0]); };
      const waende = b.flaechen.filter(f => f.art === 'wand' && Math.max(...f.punkte.map(q => q[1])) > -1), breit = waende.map(f => f.punkte.map(q => q[0])).map(x => Math.max(...x) - Math.min(...x));
      const w = waende[breit.indexOf(Math.max(...breit))], unten = w.punkte.slice(0, -2).sort((q, r) => q[0] - r[0]);
      for (const f of [0.1, 0.3, 0.5, 0.7, 0.9]) { const x = unten[0][0] + (unten.at(-1)![0] - unten[0][0]) * f, g = auf(b.gelaende!, x)!; expect(auf(unten, x)!, `${a.titel} ${f}`).toBeGreaterThan(Math.min(g, 100) - 0.05); }
    }
    // Vor der Haustür führt eine Treppe hinauf.
    const strasse = zeilenBild(p, zeilenAnsichten(p)[0].blick), tuer = strasse.flaechen.find(f => f.art === 'tuer')!, tx = (tuer.punkte[0][0] + tuer.punkte[1][0]) / 2;
    expect(strasse.flaechen.filter(f => f.art === 'gesims' && Math.abs((f.punkte[0][0] + f.punkte.at(-1)![0]) / 2 - tx) < 0.05 && f.punkte[0][1] > 0.1).length).toBeGreaterThan(5);
  });
  it('was nur hinter Wänden im Erdreich liegt, zählt nicht als Wohnfläche', () => {
    const r: Ring = [[0, 0], [20, 0], [20, 12], [0, 12]], hang = (p: Punkt) => 400 + p[1] / 3;
    const e = eckHoehen(r, hang, 400)!;
    expect(e).toEqual([0, 0, 4, 4]);
    // Hinten 4 m im Hang: das Erdgeschoss verliert seine hintere Hälfte bis 6 m tief, das zweite nichts mehr.
    expect(imErdreich(r, 0, 0.4, r, e, () => false)).toBeGreaterThan(60);
    expect(imErdreich(r, 3.4, 0.4, r, e, () => false)).toBe(0);
    expect(imErdreich(r, 0, 0.4, r, [0, 0, 0.5, 0.5], () => false)).toBe(0);
    // Eine geringfügige Abgrabung legt das Gelände auf die Brüstung.
    expect(eckHoehen(r, p => 400 + p[1] * 0.1, 400)).toEqual([0, 0, 0.9, 0.9]);
  });
});

describe('Dach', () => {
  it('bei zwei einspringenden Ecken hintereinander steigt es an jeder Traufe an, kein Stück bleibt ohne Dach', () => {
    // Q22 mit acht Kanten: 0.4 m hinter der vierten Traufe lag das Dach auf 0, weil das Stück zu keinem Teil gehörte.
    const u: Punkt[] = [[26.9, 12], [14.6, 12], [12.62, 8.76], [6.8, 4.54], [0, 2.99], [0, 0], [36.11, 0], [36.13, 8.05]];
    const traufen = u.map((a, i) => [a, u[(i + 1) % u.length]] as [Punkt, Punkt]).filter((_, i) => i !== 4 && i !== 6), d = { umriss: u, traufen, traufe: 0, oben: 5 };
    for (const [a, b] of traufen) {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (const x of [0.4, 1.2]) expect(dachHoeheAn(d, [(a[0] + b[0]) / 2 - ((b[1] - a[1]) * x) / l, (a[1] + b[1]) / 2 + ((b[0] - a[0]) * x) / l])).toBeCloseTo(x, 2);
    }
  });
});

describe('Estrich und Zwischenstand', () => {
  it('wie man in den Estrich kommt, sagt seine Tür: Treppenhaus, Galerie, sonst die Klapptreppe, gemischt mit den Flächen', () => {
    const q = (x0: number, x1: number): Punkt[] => [[x0, 0], [x1, 0], [x1, 5], [x0, 5]];
    const raum = (art: ZRaum['art'], name: string, x0: number, x1: number): ZRaum => ({ art, name, umriss: q(x0, x1), m2: (x1 - x0) * 5, flaechenart: 'NNF', whg: null });
    const tuer = (x: number) => ({ a: [x, 2] as Punkt, b: [x, 2.9] as Punkt, auf: 1 as const, wand: 0.2 });
    const estrich = raum('velo', 'Estrich', 0, 8), kern = raum('treppenhaus', 'Treppenhaus', 8.2, 11), galerie = raum('zimmer', 'Galerie', 8.2, 14);
    const satz = (gs: Parameters<typeof estrichWege>[0]) => estrichSatz(estrichWege(gs));
    expect(satz([{ raeume: [estrich, kern], tueren: [tuer(8.1)] }])).toBe('über das Treppenhaus erreichbar');
    expect(satz([{ raeume: [estrich, kern], tueren: [] }])).toBe('nur über eine Klapptreppe erreichbar');
    expect(satz([{ raeume: [estrich, galerie], tueren: [tuer(8.1)] }])).toBe('von der Galerie erreichbar');
    expect(satz([{ raeume: [estrich, kern], tueren: [tuer(8.1)] }, { raeume: [raum('velo', 'Estrich', 0, 5)], tueren: [] }])).toBe('40 m² über das Treppenhaus erreichbar, 25 m² nur über eine Klapptreppe');
  });
  it('Q09: der Estrich ist keine Wohnfläche und geht von der Hauptnutzfläche ab', () => {
    // Q02 und Z020, wo die Gegenprüfung ihn fand, und Q11 haben seither eine Treppe ins zweite Dachgeschoss.
    const { x, p } = projekt('q09');
    const estrich = p.geschosse.flatMap(g => g.raeume).filter(r => r.name === 'Estrich').reduce((t, r) => t + r.m2, 0);
    expect(estrich).toBeGreaterThan(20);
    expect(x.hnf).toBeCloseTo((x.innen - estrich) * 0.77, 0);
    // Der Weg kommt aus dem Grundriss: liegt eine Tür am Estrich, ist es keine Klapptreppe (bis zum 26. Dezember stand sie an 38 von 289 Grundrissen falsch).
    expect(x.satz).toMatch(/m² Estrich, von der Galerie erreichbar: keine Wohnfläche/);
  });
  it('das Volumen kommt vor den Grundrissen, und die Varianten fügen sich zu einem Ergebnis', () => {
    const f = holen('q11'), teile = new Map<Variante['art'], Meldung>(), stufen: Ergebnis[] = [];
    for (const art of ['realistisch', 'maximal', 'zustimmung'] as const) {
      teile.set(art, { ergebnis: auftragRechnen({ lage: f.lage, zone: f.zone, dazu: [], nur: art }, z => { teile.set(art, { ergebnis: z, letzte: false }); stufen.push(zusammenfuehren(teile, ['realistisch', 'maximal', 'zustimmung'])); }), letzte: true });
      stufen.push(zusammenfuehren(teile, ['realistisch', 'maximal', 'zustimmung']));
    }
    expect(stufen[0].vorlaeufig).toBe(true);
    expect(stufen[0].zeilen[0]).toBeNull();
    expect('grund' in stufen[0].studie!.varianten[0]).toBe(false);
    expect(stufen[0].studie!.varianten[1]).toMatchObject({ laeuft: true });
    const letzte = stufen.at(-1)!;
    expect(letzte.vorlaeufig).toBeUndefined();
    expect(letzte.studie!.varianten.map(x => x.art)).toEqual(['realistisch', 'maximal', 'zustimmung']);
    expect(letzte.studie!.varianten.some(x => 'laeuft' in x)).toBe(false);
    expect(letzte.zeilen[0]).not.toBeNull();
  });
});

describe('Balkone', () => {
  it('nur zum Hof 2 m tief, zur Strasse und zur Seite höchstens 1.5 m (Art. 24g Abs. 4, 24l Abs. 4, 24o Abs. 6)', () => {
    let seite = 0;
    for (const n of ['q13', 'q04', 'q03', 'q02'] as const) {
      const { p } = projekt(n), ks = p.geschosse[0].kanten, normal = (a: Punkt, b: Punkt): Punkt => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; };
      for (const g of p.geschosse) for (const b of g.balkone) {
        const tief = Math.hypot(b.umriss[1][0] - b.umriss[0][0], b.umriss[1][1] - b.umriss[0][1]), u = normal(b.umriss[0], b.umriss[3]);
        const gegenueber = ks.some(k => { const s = normal(k.a, k.b); return k.art === 'strasse' && s[0] * u[0] + s[1] * u[1] < -0.7; });
        if (!gegenueber) { seite++; expect(tief, `${n} ${g.kurz}`).toBeLessThanOrEqual(1.501); }
      }
      expect(p.hinweise.join(' ')).not.toContain('zur freien Seite 2');
    }
    expect(seite).toBeGreaterThan(0);
  });
});
