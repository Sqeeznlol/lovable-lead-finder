/**
 * Der Winkel am Hang in Maur, Tägernhügel 7 (24 % nach Osten; Jury 24. Dezember: «so baut kein Schwein»): das Haus
 * schwebte in der Südansicht talseitig über dem Gelände, der Sockel lief schräg durch die Fassade, ein Podestfenster
 * lag im Kellerfenster, gemeinsame Hausecken hatten je Ansicht andere Höhen (und jede Ansicht stand spiegelverkehrt),
 * und die Axonometrie stand auf einer Ebene.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AnsichtBild, kotenLage } from '@/components/architekt/Varianten';
import { variante } from '@/lib/architekt/volumen';
import { ansicht, ansichten, bodenBei, fassadeLage, type Ansicht } from '@/lib/architekt/projekt/ansicht';
import { eingaengeVon, eingangPunkt } from '@/lib/architekt/projekt/eingang';
import { axonometrie, BLICKE, GELAENDE_BILD } from '@/lib/architekt/projekt/axonometrie';
import { dachmodell } from '@/lib/architekt/projekt/dach';
import { achsen, bauprojekt } from '@/lib/architekt/projekt/index';
import { gelaendeAmHaus } from '@/lib/architekt/projekt/ort';
import { versatzVon } from '@/lib/architekt/projekt/sprache';
import { WANDAUFBAUTEN, wandDicke } from '@/lib/architekt/projekt/wand';
import type { Haus, Seite } from '@/lib/architekt/projekt/typen';
import { fall, ohneHauptseite } from './faelle';

const SEITEN: Seite[] = ['vorn', 'hinten', 'anfang', 'ende'];

// Mit den gemessenen Höhen (Raster aus swissALTI3D, wie die Seite lädt) und ohne: dann gilt die Ebene durch die Ecken der Parzelle.
describe.each([['gemessenes Gelände', true], ['Ebene', false]] as const)('Maur, Winkel am Hang (%s)', (_name, gemessen) => {
const roh = ohneHauptseite('maurHang');
// Auf der Ebene stünde das Haus über den 5.40 m Fassadenhöhe: seit dem 25. Dezember (zufall.test.ts) setzt die Studie dort ein
// kleineres ohne Winkel. Geprüft ist hier die Zeichnung: darum für diesen Fall 7.50 m, die der Winkel hält; so liegt der
// Flügel nur ein halbes statt ein ganzes Geschoss tiefer.
const f = gemessen ? roh : { ...roh, recht: { ...roh.recht, hoehe: { ...roh.recht.hoehe!, wert: 7.5 } }, lage: { ...roh.lage, gelaendeRaster: undefined } };
const v = variante(f.lage, f.recht, 'realistisch', { figuren: true });
if ('grund' in v) throw new Error(v.grund);
const gel = v.ort!.gelaende!, tiefer = gemessen ? 3 : 1.5;
// Der Winkel, unmittelbar geplant: auf der Ebene bleibt in ihm ein Feld ohne Grundriss, und als Variante steht er seit dem 25.
// Dezember dann nur als Satz da. Geprüft ist hier die Zeichnung.
const figur = v.figuren!.find(x => x.art === 'winkel')!, wand = WANDAUFBAUTEN.putz, dicke = wandDicke(wand);
const projekt = bauprojekt({ ...v, koerper: figur.koerper, ziffer: { ...v.ziffer, erreicht: figur.erreicht } }, f.recht, { wand: dicke });
if ('grund' in projekt) throw new Error(projekt.grund);
const fa = { wand, dicke, projekt };
// Das Dach des Falls (Satteldach 30°, aus den Nachbarn in hausform.ts), hier fest gesetzt.
const mitDach = (h: Haus): Haus => ({ ...h, gestalt: { ...h.gestalt!, dach: 'sattel', neigung: 30 } });
const p = { ...fa.projekt, haeuser: fa.projekt.haeuser.map(mitDach) };
const alle = ansichten(p.haeuser[0], fa.dicke, gel, p.haeuser);
const teile = alle.flatMap(a => [a, ...(a.nebenan ?? []).map(n => n.a)].map(b => ({ a, b })));
const g = (a: Ansicht, u: number) => bodenBei(a, u);

describe('Ansichten', () => {
  it('der Flügel steht tiefer, und jede Ansicht zeichnet ihn dort', () => {
    expect(versatzVon(p.haeuser)).toEqual([0, -tiefer]);
    const sued = alle.find(a => a.richtung === 'Süd')!;
    expect([sued.eg, ...sued.nebenan!.map(n => n.a.eg)].sort((x, y) => x - y)).toEqual([-tiefer, 0]);
    // Beide Böden als Koten, gegen dasselbe ±0.00.
    expect(sued.koten.map(k => k.text)).toEqual(expect.arrayContaining([expect.stringMatching(/^±0\.00 = /), expect.stringMatching(new RegExp(`^−${tiefer.toFixed(2)} = `))]));
  });
  it('kein Haus schwebt: Wand und Fundament reichen an jeder Ecke jeder Fassade bis ins Gelände, auch im Bild', () => {
    for (const { a, b } of teile) expect(b.fuss, a.richtung).toBeLessThanOrEqual(Math.min(...b.gelaende) + 1e-9);
    for (const a of alle) {
      const html = renderToStaticMarkup(createElement(AnsichtBild, { a, wand: fa.wand }));
      const unterkanten = [...html.matchAll(/data-teil="umriss" d="M([^"]+)Z"/g)].map(m => Math.max(...m[1].split('L').map(q => +q.split(',')[1])));
      const b = [a, ...(a.nebenan ?? []).map(n => n.a)];
      expect(unterkanten).toHaveLength(b.length);
      for (const x of b) expect(unterkanten.some(y => y >= -Math.min(...x.gelaende) - 0.011), a.richtung).toBe(true);
    }
  });
  it('gemeinsame Hausecken: in allen vier Ansichten und an beiden Häusern dieselbe Höhe über Meer', () => {
    const vs = versatzVon(p.haeuser), jeEcke = new Map<string, number[]>();
    const null0 = p.haeuser[0].koerper.kote!;
    p.haeuser.forEach((h, i) => { for (const seite of SEITEN) {
      const a = ansicht(h, seite, fa.dicke, gel, vs[i]), l = fassadeLage(h, seite);
      [0, a.breite].forEach((u, k) => {
        const q = [l.o[0] + u * l.d[0], l.o[1] + u * l.d[1]], id = q.map(x => (Math.round(x * 10) / 10).toFixed(1)).join('|');
        jeEcke.set(id, [...(jeEcke.get(id) ?? []), null0 + a.gelaende[k]]);
      });
    } });
    expect([...jeEcke.values()].some(z => z.length >= 4)).toBe(true);
    for (const [id, z] of jeEcke) expect(Math.max(...z) - Math.min(...z), id).toBeLessThan(0.02);
    // Und dieselben Höhen stehen in den gezeichneten Ansichten der Figur.
    const hoehen = [...jeEcke.values()].map(z => z[0] - null0);
    for (const { a, b } of teile) for (const z of b.gelaende) expect(hoehen.some(x => Math.abs(x - z) < 0.02), a.richtung).toBe(true);
  });
  it('nicht spiegelverkehrt: vor der Südfassade liegt Osten rechts; der Hang fällt dort nach rechts, die Tür sitzt an ihrem Treppenhaus', () => {
    for (const h of p.haeuser) {
      const { inLandesnetz } = achsen(h.koerper);
      for (const seite of SEITEN) {
        const { n, d } = fassadeLage(h, seite);
        // Rechts vom Betrachter, der gegen die Fassade schaut (Blick = −n): (Blick_y, −Blick_x).
        expect(d[0]).toBeCloseTo(-n[1], 9);
        expect(d[1]).toBeCloseTo(n[0], 9);
      }
      // Die Tür dort, wo der Grundriss sie zeichnet (eingang.ts), nicht in der Mitte des Treppenhauses.
      const e = eingaengeVon(h)[0], a = ansicht(h, e.seite, fa.dicke, gel), l = fassadeLage(h, e.seite);
      const t = a.eingaenge[0], u = (t.u0 + t.u1) / 2, soll = inLandesnetz(eingangPunkt(e, h.koerper).p);
      expect(l.o[0] + u * l.d[0]).toBeCloseTo(soll[0], 6);
      expect(l.o[1] + u * l.d[1]).toBeCloseTo(soll[1], 6);
    }
    const sued = alle.find(a => a.richtung === 'Süd')!, nord = alle.find(a => a.richtung === 'Nord')!;
    expect(sued.gelaende[1]).toBeLessThan(sued.gelaende[0] - 1);
    expect(nord.gelaende[1]).toBeGreaterThan(nord.gelaende[0] + 1);
  });
  it('der Sockel endet waagrecht, an jeder Fassade eines Hauses auf derselben Höhe', () => {
    const jeHaus = new Map<number, Set<number>>();
    for (const { b } of teile) {
      const oben = b.sockel.slice(2).map(q => Math.round(q[1] * 1000) / 1000);
      expect(new Set(oben).size, b.richtung).toBe(1);
      jeHaus.set(b.eg, (jeHaus.get(b.eg) ?? new Set()).add(oben[0]));
    }
    for (const x of jeHaus.values()) expect(x.size).toBe(1);
  });
  it('kein Kellerfenster an der Stelle eines Podestfensters, und beide nur über dem Gelände', () => {
    let podest = 0;
    for (const { b } of teile) {
      const imKeller = b.fenster.filter(x => x.treppe && x.z1 <= b.eg + 0.01);
      podest += imKeller.length;
      for (const k of b.kellerfenster ?? []) for (const x of imKeller) expect(k.u0 >= x.u1 || k.u1 <= x.u0, b.richtung).toBe(true);
      for (const x of [...imKeller, ...(b.kellerfenster ?? [])]) expect(x.z0).toBeGreaterThan(Math.max(g(b, x.u0), g(b, x.u1)));
    }
    // Seit das Haus tiefer steht, liegt das Podest des Kellers im Erdreich: kein Fenster dort.
    expect(podest).toBe(0);
  });
});

describe('Der Hang im Bild', () => {
  it('Ansicht Ost: vor dem zurückliegenden Haus steigt der Hang Schicht um Schicht, mit Linie an seinem Fuss (es schwebte 3 m über der Geländelinie)', () => {
    const ost = alle.find(a => a.richtung === 'Ost')!, hinten = ost.nebenan!.find(n => n.tiefe > 5)!;
    const davor = ost.schichten!.filter(x => x.tiefe < hinten.tiefe);
    expect(davor.length).toBeGreaterThan(3);
    const fuss = davor.find(x => x.fuss)!, u = hinten.du + hinten.a.breite - 1;
    const bei = (ps: [number, number][]) => { const i = ps.findIndex(q => q[0] >= u); return ps[i][1]; };
    // Die Schicht am Fuss liegt auf dem Gelände der Fassade, über ihrer Unterkante; nach vorn fällt der Hang bis zur Linie.
    expect(Math.abs(bei(fuss.punkte) - bodenBei(hinten.a, hinten.a.breite - 1))).toBeLessThan(0.3);
    expect(bei(fuss.punkte)).toBeGreaterThan(hinten.a.fuss);
    expect(bei(fuss.punkte) - bei(ost.profil!)).toBeGreaterThan(1.5);
    // Der Hang läuft neben dem Haus weiter, bis zum Bildrand.
    expect(fuss.punkte[fuss.punkte.length - 1][0]).toBeGreaterThan(hinten.du + hinten.a.breite + 5);
    const html = renderToStaticMarkup(createElement(AnsichtBild, { a: ost, wand: fa.wand }));
    expect(html).toContain('data-teil="hausfuss"');
    // Die Schicht vor dem Haus kommt nach seiner Fassade: sie deckt den Fuss.
    expect(html.indexOf('data-teil="hausfuss"')).toBeGreaterThan(html.indexOf('data-teil="fassade"'));
  });
  it('kein heller Keil unter einer zurückliegenden Wand: die Geländelinie liegt an ihrem Fuss, wo der Hang nur wenig steigt', () => {
    for (const a of alle) for (const n of (a.nebenan ?? []).filter(x => x.tiefe > 0.05)) {
      // Die höchste Schicht bis zum Fuss: seit der Weg auf seinem Belag im Gelände liegt (weg.ts), deckt seine Böschung davor den Keil.
      const am = a.schichten?.find(x => x.fuss), fuss = am?.punkte.map(([u], i): [number, number] => [u, Math.max(...a.schichten!.filter(x => x.tiefe <= am.tiefe + 1e-6).map(x => x.punkte[i][1]))]);
      for (const [u, z] of a.profil!) if (u > n.du + 0.3 && u < n.du + n.a.breite - 0.3 && !(u > -0.1 && u < a.breite + 0.1)) {
        const f = fuss?.find(q => Math.abs(q[0] - u) < 1e-6)?.[1];
        if (f != null) expect(f - z < 0.01 || f - z >= 0.35, `${a.richtung} ${u.toFixed(2)}: ${(f - z).toFixed(2)}`).toBe(true);
      }
    }
  });
  it('Koten: nie auf der Geländelinie, nie übereinander, rechts kein Baum dahinter', () => {
    expect(kotenLage([0, 3, 6], 1, -0.1, 0.1)[0]).toBeCloseTo(0.7, 6);
    const lage = kotenLage([0, 0.2, 0.4, -3], 1, -5, -5);
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) expect(Math.abs(lage[i] - lage[j])).toBeGreaterThanOrEqual(1 - 1e-9);
    for (const a of alle) {
      const html = renderToStaticMarkup(createElement(AnsichtBild, { a, wand: fa.wand })), breite = Number(html.match(/viewBox="[^ ]+ [^ ]+ ([^ ]+)/)![1]);
      expect((html.match(/<ellipse/g) ?? []).length).toBe(1);
      // Auf dem Handy ist das Bild rund 358 px breit: die Schrift mindestens 10 px.
      const schmal = html.match(/data-breite="schmal"[^]*?font-size="([\d.]+)"/)!;
      expect((Number(schmal[1]) / breite) * 358).toBeGreaterThan(10);
    }
  });
  it('Flachdach: das Attika des hinteren Hauses liegt ganz im Bild', () => {
    const flach = fa.projekt.haeuser.map(h => ({ ...h, gestalt: { ...h.gestalt!, dach: 'flach' as const, neigung: undefined } }) as Haus);
    for (const a of ansichten(flach[0], fa.dicke, gel, flach)) {
      const oben = -Number(renderToStaticMarkup(createElement(AnsichtBild, { a, wand: fa.wand })).match(/viewBox="[^ ]+ ([^ ]+)/)![1]);
      for (const b of [a, ...(a.nebenan ?? []).map(n => n.a)]) expect(oben, a.richtung).toBeGreaterThan(b.dach + 0.5);
    }
  });
  it.runIf(gemessen)('Axonometrie: das Glas jeder Lukarne liegt über ihrer Stirnwand', () => {
    // An der Kehlhofstrasse: am Tägernhügel liegt seit der fünften Abnahme keine Lukarne mehr auf der sichtbaren Seite.
    const li = fall('maur'), w = variante(li.lage, li.recht, 'realistisch', {});
    if ('grund' in w) throw new Error(w.grund);
    const q = bauprojekt(w, { ...li.recht, hausform: { dach: 'sattel', neigung: 25, satz: '', quelle: '' } as never });
    if ('grund' in q) throw new Error(q.grund);
    const fl = axonometrie(q, 0.4, w.baufeld.grundstueck, w.ort?.gelaende).flaechen;
    const glas = fl.map((x, i) => ({ x, i })).filter(({ x, i }) => x.art === 'loggia' && ['blech', 'blechSchatten'].includes(fl[i - 1].art) );
    expect(glas.length).toBeGreaterThan(0);
    for (const { x, i } of glas) {
      const m = [0, 1].map(k => x.punkte.reduce((s, p) => s + p[k], 0) / x.punkte.length), drin = (r: number[][]) => r.reduce((c, p, k) => { const o = r[(k + r.length - 1) % r.length]; return (p[1] > m[1]) !== (o[1] > m[1]) && m[0] < ((o[0] - p[0]) * (m[1] - p[1])) / (o[1] - p[1]) + p[0] ? !c : c; }, false);
      expect(fl.slice(i + 1).some(y => ['blech', 'blechSchatten', 'ziegel', 'ziegelSchatten'].includes(y.art) && drin(y.punkte))).toBe(false);
    }
  });
});

describe('Dach und Axonometrie', () => {
  it('jeder Teil hat sein Dach auf seiner Höhe; der tiefere Flügel stösst an die Wand, ohne Vorstand vor der Fassade', () => {
    const m = dachmodell(p, fa.dicke);
    expect(m.fluegel.map(x => x.traufe).sort((a, b) => a - b).map(x => Math.round(x * 100) / 100)).toEqual([Math.round(367 - 100 * tiefer) / 100, 3.67]); // je 0.90 m − 0.40 m × tan 30° Kniestock über der Decke
    // Neben dem Haupthaus her (vor dessen Fassade) läuft keine Traufe des Flügels.
    const h = p.haeuser[0], { ex, ey } = achsen(h.koerper), k = h.koerper;
    for (const t of m.teile.filter(x => x.haus === 1 && x.art === 'ziegel')) for (const q of t.punkte) {
      const x = (q[0] - k.mitte[0]) * ex[0] + (q[1] - k.mitte[1]) * ex[1] + k.laenge / 2, y = (q[0] - k.mitte[0]) * ey[0] + (q[1] - k.mitte[1]) * ey[1] + k.tiefe / 2;
      if (y > 0.05 && y < k.tiefe - 0.05) { expect(x).toBeGreaterThan(-0.01); expect(x).toBeLessThan(k.laenge + 0.01); }
    }
  });
  it('steht der angebaute Teil höher, endet sein Dach an einer Giebelwand bis auf das tiefere Dach', () => {
    const m = dachmodell(p, fa.dicke, [0, 1.5]);
    const giebel = m.teile.filter(t => t.art === 'giebel' && t.haus === 1);
    expect(giebel).toHaveLength(2);
    expect(Math.min(...giebel.map(t => Math.min(...t.punkte.map(q => q[2]))))).toBeCloseTo(3 + 0.9 - 0.4 * Math.tan(Math.PI / 6), 6);
  });
  it('das Gelände ist eine glatte Scholle mit Höhenlinien, nicht höher als das Haus; die Wände stehen genau darauf', () => {
    const a = axonometrie(p, fa.dicke, v.baufeld.grundstueck, gel, BLICKE[0]); // aus Südwesten: die Westecke unten ist die gemessene
    const von = (art: string) => a.flaechen.filter(x => x.art === art), zahl = (art: string) => von(art).length;
    // Vorher Platten zu 1 m auf einem Sockel bis zum tiefsten Punkt des Grundstücks: ein Klotz von 10 m unter dem Haus.
    expect(zahl('gelaende')).toBe(1);
    expect(von('hoehenlinie')[0].ringe!.length).toBeGreaterThan(4);
    for (const x of [...von('gelaendeKante'), ...von('gelaendeKanteSchatten')]) {
      const n = x.punkte.length / 2;
      for (let i = 0; i < n; i++) expect(x.punkte[2 * n - 1 - i][1] - x.punkte[i][1]).toBeCloseTo(GELAENDE_BILD.dicke, 6);
    }
    // Das Haus füllt das Bild: das Gelände reicht 7 bis 8 m um die Häuser, nicht um das Grundstück.
    // Seit der Weg zu Haus B in den anderen mündet (aussen.ts, 25. Dezember), hat an der Strasse ein Parkfeld Platz, und das Bild
    // reicht bis zu ihm: 0.42 statt über 0.45.
    const breit = (q: number[][]) => Math.max(...q.map(x => x[0])) - Math.min(...q.map(x => x[0]));
    expect(breit(von('ziegel').flatMap(x => x.punkte)) / breit(von('gelaende')[0].punkte)).toBeGreaterThan(0.4);
    expect(zahl('grundstueck')).toBeGreaterThan(0);
    // Haupthaus West und Süd, Flügel Süd (seine Westseite ist die Fuge).
    expect(zahl('sockel') + zahl('sockelSchatten')).toBe(3);
    expect(zahl('grenze')).toBe(1);
    const eben = axonometrie(p, fa.dicke, v.baufeld.grundstueck);
    expect(eben.flaechen.some(x => x.art === 'gelaende' || x.art === 'sockel')).toBe(false);
    // Der Fuss der Westwand liegt auf dem Gelände der Ansichten (vorher auf der Stufe, bis 0.50 m daneben).
    const boden = gelaendeAmHaus(p.haeuser[0].koerper, gel), m = p.haeuser[0].koerper.mitte, C = Math.cos(Math.PI / 6), S = 0.5;
    const west = p.haeuser[0].koerper.geschosse[0].umriss.reduce((x, q) => (q[0] < x[0] ? q : x));
    const bild = [(west[0] - m[0] - (west[1] - m[1])) * C, -(west[0] - m[0] + west[1] - m[1]) * S];
    const fuesse = [...von('sockel'), ...von('sockelSchatten')].flatMap(x => x.punkte).filter(q => Math.abs(q[0] - bild[0]) < 0.02).map(q => bild[1] - q[1]);
    expect(fuesse.length).toBeGreaterThan(0);
    expect(Math.min(...fuesse.map(z => Math.abs(z - boden(west))))).toBeLessThan(0.01);
  });
  it('Axonometrie: kein Treppenhausfenster über der Haustür (es lag im Vordach)', () => {
    const a = axonometrie(p, fa.dicke, v.baufeld.grundstueck, gel);
    const kasten = (q: number[][]) => [Math.min(...q.map(x => x[0])), Math.min(...q.map(x => x[1])), Math.max(...q.map(x => x[0])), Math.max(...q.map(x => x[1]))];
    const tueren = a.flaechen.filter(x => x.art === 'tuer').map(x => kasten(x.punkte));
    expect(tueren.length).toBeGreaterThan(0);
    for (const t of tueren) for (const x of a.flaechen.filter(y => y.art === 'fenster').map(y => kasten(y.punkte))) expect(x[2] < t[0] + 0.1 || x[0] > t[2] - 0.1 || x[3] < t[1] - 1.5 || x[1] > t[3]).toBe(true);
  });
});
});

describe('Maur: gemessenes Gelände statt der Ebene', () => {
  it('die Hausecken lesen die Höhe des Bundes (am 24. Dezember 2026 beim Höhendienst abgefragt)', () => {
    const lage = ohneHauptseite('maurHang').lage;
    const w = variante(lage, ohneHauptseite('maurHang').recht, 'realistisch', { figuren: true });
    if ('grund' in w) throw new Error(w.grund);
    const k = w.figuren!.find(x => x.art === 'winkel')!.koerper[0], g = gelaendeAmHaus(k, w.ort!.gelaende, true);
    for (const [e, n, soll] of [[2692395.3, 1242418.6, 650.5], [2692400.3, 1242403.0, 649.4], [2692409.8, 1242406.0, 648.3], [2692416.3, 1242418.6, 645.4]])
      expect(Math.abs(k.kote! + g([e, n]) - soll), `${e}/${n}`).toBeLessThan(0.4);
    // Die Ebene durch die acht Punkte der Parzelle setzt den Boden über einen halben Meter daneben (als gemittelte Höhen
    // 0.7 m zu hoch, seit dem 24. Dezember als eine Ebene für alle Zeichnungen 1.3 m zu tief).
    const eben = variante({ ...lage, gelaendeRaster: undefined }, { ...ohneHauptseite('maurHang').recht, hoehe: { ...ohneHauptseite('maurHang').recht.hoehe!, wert: 7.5 } }, 'realistisch', { figuren: true });
    if ('grund' in eben) throw new Error(eben.grund);
    expect(Math.abs(eben.figuren!.find(x => x.art === 'winkel')!.koerper[0].kote! - k.kote!)).toBeGreaterThan(0.5);
  });
});
