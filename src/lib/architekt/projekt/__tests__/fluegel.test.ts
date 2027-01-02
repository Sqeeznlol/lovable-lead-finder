/**
 * Haupthaus und Flügel um ein Treppenhaus (docs/hausformen.md, Schritt B), an festen Körpern. Zu jeder Messung ein Gegenfall, der rot wird:
 * ohne ihn sagt ein grüner Test nur, dass niemand gefragt hat.
 */
import { describe, expect, it } from 'vitest';
import { freigabe } from '@/lib/architekt/freigabe';
import { glasWidersprueche } from '@/lib/architekt/bildpruefung';
import { modellWidersprueche } from '@/lib/architekt/modellpruefung';
import { achsen, fugenVon } from '..';
import { wegeImHaus } from '../begehbar';
import { dachmodell } from '../dach';
import { imWirt, insHaus, podestFuer, treppenVon, wohnungenJeTreppe } from '../gast';
import { glb } from '../gltf';
import { schnittA, schnittB } from '../schnitt-b';
import { balkon, sitzplatz, type PlatzOrt } from '../aussenplatz';
import { gebaeudeText, hausName, namenZusammen } from '../namen';
import { planfolge } from '../plankopf';
import { raum } from '../raum';
import { wohnenTeilen } from '../teilen';
import type { WohnungsPlan } from '../raeume';
import { gebaut, LINDENGARTEN } from './form-hilfe';
import type { Bauprojekt } from '../typen';

/** Eine Kopie zum Verändern; die Mitte bleibt dieselbe, an ihr erkennt die Prüfung das eigene Haus. */
const kopie = (p: Bauprojekt): Bauprojekt => { const q = structuredClone(p); q.haeuser.forEach((h, i) => { h.koerper.mitte = p.haeuser[i].koerper.mitte; }); return q; };
const { p: P, v: V, f: F } = gebaut(), W = P.wand!, GEL = V.ort!.gelaende;
const wege = (p: Bauprojekt) => p.haeuser.flatMap(h => wegeImHaus(h, W, V, achsen(h.koerper).inLandesnetz, p.haeuser));

describe('Haupthaus und Flügel um ein Treppenhaus', () => {
  it('der Flügel hat kein Treppenhaus und in jedem Vollgeschoss eine Wohnung', () => {
    const [a, b] = P.haeuser;
    expect([a.name, b.name]).toEqual(['Flügel A', 'Flügel B']);
    expect(b.grundrisse.every(g => !g.kerne.length)).toBe(true);
    expect(a.grundrisse.every(g => g.kerne.length === 1)).toBe(true);
    for (const h of P.haeuser) for (const g of h.grundrisse) if (g.geschoss.art === 'voll') expect(g.wohnungen.length, `${h.name} ${g.kurz}`).toBe(1);
    expect(b.grundrisse.flatMap(g => g.eingaenge ?? [])).toHaveLength(0);
  });

  it('Lift, Zugänglichkeit und 900 m² zählen je Treppe: fünf und vier Wohnungen sind neun', () => {
    expect(treppenVon(P.haeuser)).toHaveLength(1);
    expect(wohnungenJeTreppe(P.haeuser, P.haeuser[1])).toBe(9);
    expect(P.haeuser[0].grundrisse.every(g => g.kerne[0].lift)).toBe(true);
    const lift = P.befunde.find(b => b.regel === 'Lift')!, zugang = P.befunde.filter(b => b.regel === 'Stufenloser Zugang');
    // Der Zugang zählte nur das Haupthaus (Abnahme 1. Januar 2027: «ab 5 Wohnungen ein Geschoss», § 239b, neben neun Wohnungen an der Tür).
    expect(zugang).toHaveLength(1); expect(zugang[0]).toMatchObject({ hart: true, soll: 'ab 9 Wohnungen alle zugänglich' }); expect(zugang[0].quelle.text).toMatch(/239a/);
    expect(lift.ok).toBe(true);
    expect(lift.ist).toContain('Flügel A und B (9 Wohnungen)');
  });

  it('die Tür durch die Fuge liegt in beiden Mauern auf den Zentimeter gleich, in jedem Geschoss, auch im Keller', () => {
    const [a, b] = P.haeuser;
    for (const g of b.grundrisse) {
      const t = g.vomPodest!, ga = a.grundrisse.find(x => x.geschoss.von === g.geschoss.von)!, q = ga.zuGaesten![0];
      expect(t, g.kurz).toBeTruthy();
      const A = achsen(a.koerper).inLandesnetz([a.koerper.laenge, q.bei]), B = achsen(b.koerper).inLandesnetz([0, t.bei]);
      expect(Math.hypot(A[0] - B[0], A[1] - B[1])).toBeLessThan(0.01);
      // Sie liegt auf dem Podest, nicht neben ihm.
      const podest = podestFuer(b.koerper, P.haeuser.map(h => h.koerper), W)!;
      expect(t.bei - 0.45).toBeGreaterThan(podest.vorplatz[0]); expect(t.bei + 0.45).toBeLessThan(podest.vorplatz[1]);
    }
    expect(b.grundrisse.length).toBe(5);
  });

  it('man kommt vom Gelände durch das Haupthaus in jeden Raum des Flügels', () => expect(wege(P)).toEqual([]));

  it('Gegenfälle: zugemauert, 10 cm daneben, ohne Weg und ohne Haupthaus bricht der Weg ab', () => {
    const zu = kopie(P), eg = zu.haeuser[0].grundrisse.find(g => g.kurz === '1.OG')!, t = eg.zuGaesten![0];
    eg.tueren = eg.tueren.filter(x => !(x.ohneBlatt && Math.abs(x.bei - t.bei) < 0.01 && Math.abs(x.wand[0] - t.wand[0]) < 0.01));
    expect(wege(zu).map(u => `${u.geschoss} ${u.grund}`)).toEqual([expect.stringMatching(/^1\.OG .*eine Mauer/)]);
    const neben = kopie(P), g1 = neben.haeuser[0].grundrisse.find(g => g.kurz === '2.OG')!;
    for (const x of g1.tueren) if (x.ohneBlatt && Math.abs(x.bei - g1.zuGaesten![0].bei) < 0.01) x.bei += 0.1;
    expect(wege(neben).map(u => `${u.geschoss} ${u.grund}`)).toEqual([expect.stringMatching(/^2\.OG .*0\.10 m nebeneinander/)]);
    const ohne = kopie(P); delete ohne.haeuser[1].grundrisse.find(g => g.kurz === '3.OG')!.vomPodest;
    expect(wege(ohne).some(u => u.geschoss === '3.OG' && /keine Tür durch die Fuge/.test(u.grund))).toBe(true);
    const allein = P.haeuser[1];
    expect(wegeImHaus(allein, W, V, achsen(allein.koerper).inLandesnetz).some(u => /Haupthaus/.test(u.grund))).toBe(true);
  });

  it('B–B gibt es je Treppe, nicht je Haus; die Freigabe verlangt ihn vom Haupthaus', () => {
    const [a, b] = P.haeuser;
    expect(schnittB(a, GEL, undefined, P.haeuser)).toBeTruthy();
    expect(schnittB(b, GEL, undefined, P.haeuser)).toBeNull();
    expect(schnittA(b, GEL, P.haeuser)!.geschosse.length).toBe(5);
    // Gegenfall: ohne Haupthaus im Projekt steht der Flügel mit seiner Treppe allein, und der Schnitt fehlt.
    const ohne = { ...kopie(P), haeuser: [kopie(P).haeuser[1]] };
    expect(freigabe(ohne, { ...V, koerper: [V.koerper[1]] }).gruende.some(g => /der Schnitt B–B durch das Treppenhaus fehlt/.test(g.satz))).toBe(true);
  });

  it('im Planset hat nur das Haupthaus ein Blatt B–B; das des Flügels wäre leer (so gesehen im ersten Druck)', () => {
    const bb = planfolge(P).filter(b => b.schnitt === 'B');
    expect(bb.map(b => b.haus)).toEqual([0]);
    for (const b of bb) expect(schnittB(P.haeuser[b.haus!], GEL, undefined, P.haeuser)).not.toBeNull();
    expect(schnittB(P.haeuser[1], GEL, undefined, P.haeuser)).toBeNull();
  });

  it('ist freigegeben: Dach, Schnitte, Ansichten, Axonometrie und 3D-Modell zeigen dasselbe Haus', () => expect(freigabe(P, V).gruende).toEqual([]));

  it('3D-Modell: die Tür durch die Fuge ist durch beide Mauern offen; zugemauert oder 10 cm daneben fällt auf', () => {
    const o = { gel: GEL, grundstueck: V.baufeld.grundstueck };
    expect(modellWidersprueche(glb(P, o), P, GEL)).toEqual([]);
    // Das Modell eines Hauses, dessen Haupthaus die Öffnung nicht oder anderswo hat, gegen die richtigen Zeichnungen.
    const falsch = (aendern: (x: Bauprojekt['haeuser'][number]['grundrisse'][number]) => void) => { const q = kopie(P); q.haeuser[0].grundrisse.filter(g => g.zuGaesten).forEach(aendern); return modellWidersprueche(glb(q, o), P, GEL); };
    const an = (g: Bauprojekt['haeuser'][number]['grundrisse'][number]) => (x: { ohneBlatt?: boolean; bei: number }) => !!x.ohneBlatt && Math.abs(x.bei - g.zuGaesten![0].bei) < 0.01;
    expect(falsch(g => { g.tueren = g.tueren.filter(x => !an(g)(x)); }).join(' ')).toMatch(/Flügel B: im Modell ist die Wohnungstür zum Treppenhaus zugemauert/);
    expect(falsch(g => { for (const x of g.tueren) if (an(g)(x)) x.bei += 0.1; }).join(' ')).toMatch(/Wohnungstür zum Treppenhaus zugemauert/);
  });

  it('zwei Dächer Stirn an Stirn: jedes mit eigenem First und ganzem Giebel, an der Fuge steht keines vor', () => {
    const m = dachmodell(P, W), [a, b] = P.haeuser;
    expect(m.fluegel).toHaveLength(2);
    expect(m.fluegel.every(f => f.enden.every(e => e === 'giebel'))).toBe(true);
    const inA = insHaus(a.koerper), inB = insHaus(b.koerper), ziegel = (i: number) => m.teile.filter(t => t.haus === i && t.art === 'ziegel').flatMap(t => t.punkte);
    expect(Math.max(...ziegel(0).map(q => inA([q[0], q[1]])[0]))).toBeCloseTo(a.koerper.laenge, 2);
    expect(Math.min(...ziegel(1).map(q => inB([q[0], q[1]])[0]))).toBeCloseTo(0, 2);
    // Gegenfall: an den freien Stirnen steht der Ortgang 0.40 m vor.
    expect(Math.min(...ziegel(0).map(q => inA([q[0], q[1]])[0]))).toBeCloseTo(-0.4, 2);
    // Im Giebel an der Fuge kein Fenster hinter dem anderen Haus.
    const fu = fugenVon(a.koerper, [b.koerper]);
    for (const g of a.grundrisse) for (const f of g.wohnungen.flatMap(w => w.raeume).flatMap(r => r.fenster)) for (const q of fu) if (f.seite === q.seite) expect(Math.min(f.a[1], f.b[1]) > q.bis - 0.05 || Math.max(f.a[1], f.b[1]) < q.von + 0.05).toBe(true);
  });

  it('liegt das Podest nicht an der gemeinsamen Wand, geht die Form nicht, und der Grund steht da', () => {
    const [w, g] = LINDENGARTEN.teile, d = 7, n: [number, number] = [Math.cos(LINDENGARTEN.richtung - Math.PI / 2), Math.sin(LINDENGARTEN.richtung - Math.PI / 2)];
    // Der Flügel rückt so weit quer zum Haus, dass er nur noch eine Ecke des Haupthauses berührt.
    for (const s of [1, -1]) expect(() => gebaut({ teile: [w, { ...g, mitte: [g.mitte[0] + s * d * n[0], g.mitte[1] + s * d * n[1]] }] })).toThrow(/Podest|Treppenhaus/);
  });

  it('die Öffnung im Haupthaus ist die des Flügels, nicht eine eigene Rechnung', () => {
    const [a, b] = P.haeuser, t = b.grundrisse[1].vomPodest!;
    expect(imWirt(a.koerper, b.koerper, t, W)!.bei).toBeCloseTo(a.grundrisse[1].zuGaesten![0].bei, 2);
    expect(imWirt(a.koerper, b.koerper, { ...t, bei: t.bei + 0.1 }, W)!.bei).not.toBeCloseTo(a.grundrisse[1].zuGaesten![0].bei, 2);
  });

  it('bringt mehr Hauptnutzfläche als ein Haus ohne Flügel und hält die Masse des Plans', () => {
    expect(P.flaechen.HNF).toBeGreaterThan(420);
    expect(P.befunde.filter(b => b.hart && !b.ok).map(b => b.regel)).toEqual([]);
    expect(P.wohnungen.every(w => w.aussenplatz)).toBe(true);
    expect(F.adresse).toMatch(/Lindengartenstrasse/);
  });
});

/** Fenster, Loggien und Balkone, die an einer Fuge liegen: dort steht das andere Haus davor. Eigene Rechnung, nicht die des Planers. */
function inDerFuge(p: Bauprojekt): string[] {
  const alle = p.haeuser.map(h => h.koerper), aus: string[] = [];
  for (const h of p.haeuser) for (const f of fugenVon(h.koerper, alle.filter(k => k !== h.koerper))) for (const g of h.grundrisse) {
    const i = f.seite === 'vorn' || f.seite === 'hinten' ? 0 : 1, trifft = (a: number, b: number) => Math.min(b, f.bis) - Math.max(a, f.von) > 0.05;
    for (const r of [...g.wohnungen.flatMap(w => w.raeume), ...g.frei]) for (const x of r.fenster) if (x.seite === f.seite && trifft(Math.min(x.a[i], x.b[i]), Math.max(x.a[i], x.b[i]))) aus.push(`${h.name} ${g.kurz} ${r.name}`);
    for (const w of g.wohnungen) { const a = w.aussenplatz; if (a && a.seite === f.seite && trifft(i ? a.rechteck.y0 : a.rechteck.x0, i ? a.rechteck.y1 : a.rechteck.x1)) aus.push(`${h.name} ${w.nr} ${a.art}`); }
  }
  return aus;
}

describe('Wohnungen neben der Fuge', () => {
  const EX = [Math.cos(LINDENGARTEN.richtung), Math.sin(LINDENGARTEN.richtung)], M = LINDENGARTEN.teile[0].mitte;
  /** Zwei versetzte Teile von 14 × 11 und 13 × 13 m mit je einem Treppenhaus; die Bauordnung nennt keinen Dacheinschnitt. */
  const versetzt = gebaut({ zwei: true, teile: [{ mitte: M, laenge: 14, tiefe: 11, oben: 7 }, { mitte: [M[0] + 13.5 * EX[0], M[1] + 13.5 * EX[1]], laenge: 13, tiefe: 13, oben: 9 }],
    regeln: { dachaufbau: { wert: 1 / 3, einschnitt: false, herkunft: { art: 'annahme', quelle: 'Annahme für den Test' } } } });

  it('kein Fenster und kein Aussenraum liegt an der Fuge, auch unter dem Dach nicht; Gegenfall: eines hineingesetzt', () => {
    expect(inDerFuge(P)).toEqual([]);
    expect(inDerFuge(versetzt.p)).toEqual([]);
    const q = kopie(P), b = q.haeuser[1], f = fugenVon(b.koerper, [q.haeuser[0].koerper])[0], x = f.seite === 'anfang' ? 0 : b.koerper.laenge, m = (f.von + f.bis) / 2;
    b.grundrisse[1].wohnungen[0].raeume[0].fenster.push({ a: [x, m - 0.5], b: [x, m + 0.5], seite: f.seite, flaeche: 1.5 });
    expect(inDerFuge(q)).toHaveLength(1);
  });

  it('vor keinem Fenster die Mauer des anderen Teils, das Ende eines Balkons oder eine Stütze; je ein Gegenfall', () => {
    for (const p of [P, versetzt.p]) expect(glasWidersprueche(p)).toEqual([]);
    const mit = (tun: (q: Bauprojekt) => void) => { const q = kopie(P); tun(q); return glasWidersprueche(q).join(' '); };
    const fuge = fugenVon(P.haeuser[0].koerper, [P.haeuser[1].koerper])[0], x = fuge.seite === 'anfang' ? 0 : P.haeuser[0].koerper.laenge, raum = (q: Bauprojekt) => q.haeuser[0].grundrisse.find(g => g.kurz === '1.OG')!.wohnungen[0].raeume[0];
    expect(mit(q => raum(q).fenster.push({ a: [x, fuge.bis - 0.1], b: [x, fuge.bis + 1.7], seite: fuge.seite, flaeche: 4 }))).toMatch(/0\.(09|10) m des Fensters liegen hinter der Mauer von Flügel B/);
    const balkon = (q: Bauprojekt) => { const g = q.haeuser.flatMap(h => h.grundrisse).find(y => y.plaetze?.some(z => z.art === 'balkon'))!, w = g.plaetze!.find(z => z.art === 'balkon')!; return { g, w, i: w.seite === 'vorn' || w.seite === 'hinten' ? 0 : 1 }; };
    expect(mit(q => { const { g, w, i } = balkon(q), r = g.wohnungen.find(y => y.nr === w.nr)!.raeume.find(y => y.fenster.some(f => f.tuer === 'balkon'))!, f = r.fenster.find(y => y.tuer === 'balkon')!, e = i ? w.rechteck.y1 : w.rechteck.x1, um = (p: [number, number], z: number): [number, number] => (i ? [p[0], z] : [z, p[1]]); r.fenster.push({ ...f, tuer: undefined, a: um(f.a, e - 0.2), b: um(f.b, e + 1.6) }); })).toMatch(/die Balkonplatte endet mitten im Fenster/);
    expect(mit(q => { const { w, i } = balkon(q), f = q.haeuser.flatMap(h => h.grundrisse).find(y => y.plaetze?.includes(w))!.wohnungen.find(y => y.nr === w.nr)!.raeume.flatMap(r => r.fenster).find(y => y.tuer === 'balkon')!, m = (f.a[i] + f.b[i]) / 2, r = w.rechteck; w.stuetzen = [i ? { x: (r.x0 + r.x1) / 2, y: m, unten: -20 } : { x: m, y: (r.y0 + r.y1) / 2, unten: -20 }]; })).toMatch(/eine Balkonstütze steht vor dem Fenster/);
  });
  it('ist die eine Stirn angebaut, hat die Dachwohnung ihre Loggia im Giebel am Treppenhaus (Uster: ohne Aussenraum)', () => {
    const b = versetzt.p.haeuser[1], dach = b.grundrisse.find(g => g.dachraum)!, fuge = fugenVon(b.koerper, [versetzt.p.haeuser[0].koerper])[0];
    const a = dach.wohnungen[0].aussenplatz!;
    expect(a.art).toBe('loggia');
    expect(a.seite).toBe(fuge.seite === 'anfang' ? 'ende' : 'anfang');
    // Unter der Schräge ist die Öffnung mindestens 2.10 m hoch.
    expect(dach.wohnungen[0].raeume.find(r => r.art === 'loggia')!.oben!).toBeGreaterThanOrEqual(2.1);
    expect(freigabe(versetzt.p, versetzt.v).gruende).toEqual([]);
  });

  it('die Gartenwohnung im Flügel hat ihren Sitzplatz vor Wohnen und Zimmer; nur vor dem Wohnen hätte er keinen Platz', () => {
    const b = P.haeuser[1], g = b.grundrisse.find(x => x.kurz === 'EG')!, w = g.wohnungen[0], k = b.koerper;
    expect(w.aussenplatz?.art).toBe('sitzplatz');
    const netz = achsen(k).inLandesnetz;
    const ort: PlatzOrt = { L: k.laenge, T: k.tiefe, netz, gelaende: () => 0, gewachsen: () => 0, grund: V.baufeld.grundstueck, baufeld: V.baufeld.flaeche, andere: [], abstand: null, seiten: [w.aussenplatz!.seite] };
    const neu = () => { const q = structuredClone(w); for (const r of q.raeume) for (const f of r.fenster) delete f.tuer; return q; };
    expect(sitzplatz(neu(), g.band, ort, [])).toBeNull();
    expect(sitzplatz(neu(), g.band, { ...ort, auchZimmer: true }, [])?.m2).toBeGreaterThanOrEqual(6);
    // Ohne gelesene Abstände gibt es keinen Balkon, auch im Flügel nicht.
    expect(balkon(neu(), g.band, ort)).toBeNull();
  });

  it('das Bad an der Rückseite ist nicht tiefer als nötig; was davor bleibt, gehört zum Wohnen', () => {
    const w = P.haeuser[0].grundrisse.find(x => x.kurz === 'EG')!.wohnungen[0], bad = w.raeume.find(r => r.art === 'bad')!;
    expect(bad.teile[0].y1 - bad.teile[0].y0).toBeLessThanOrEqual(2.55);
    const t = bad.teile[0], wohnen = w.raeume.find(r => r.art === 'wohnen')!;
    expect(wohnen.teile.some(q => q.x0 < t.x1 && q.x1 > t.x0 && q.y0 > t.y1 && q.y0 - t.y1 < 0.2)).toBe(true);
  });

  it('neben dem Bad bleibt keine halbe Mauer: ist der Rest für ein Reduit zu schmal, gehört er zum Bad (10.75 m langes Haupthaus)', () => {
    const t = LINDENGARTEN.teile, d = [t[0].mitte[0] - t[1].mitte[0], t[0].mitte[1] - t[1].mitte[1]], s = Math.sign(d[0] * EX[0] + d[1] * EX[1]) * 0.125;
    const { p } = gebaut({ teile: [{ ...t[0], laenge: 10.75, mitte: [t[0].mitte[0] + s * EX[0], t[0].mitte[1] + s * EX[1]] }, t[1]] }), g = p.haeuser[0].grundrisse.find(x => x.kurz === 'EG')!, bad = g.wohnungen[0].raeume.find(r => r.art === 'bad')!;
    // Gegenfall im ersten Druck: das Bad 2.20 m breit und 0.50 m Mauer bis zur Fassade.
    expect(Math.min(Math.abs(bad.teile[0].x0 - g.band.x0), Math.abs(g.band.x1 - bad.teile[0].x1))).toBeLessThan(0.01);
  });

  it('eine Wohnung über 150 m² bekommt im gegliederten Haus ein Reduit, auch wo es überall hell ist; sonst bleibt sie, wie sie ist', () => {
    // Ein Wohnen über Eck, 13 × 10 m ohne das Feld der Zimmer, mit Fenstern nach allen Seiten.
    const band = { x0: 0, y0: 0, x1: 13, y1: 10 }, plan = (): WohnungsPlan => ({ raeume: [raum('wohnen', 'Wohnen/Essen/Küche', [{ x0: 0, x1: 13, y0: 5, y1: 10 }, { x0: 8, x1: 13, y0: 0, y1: 5 }], 'HNF')],
      tueren: [{ achse: 'y', bei: 8, wand: [-0.25, 0], breite: 0.9, auf: 1 }], zimmer: 3, muster: 'korridor', eingang: [-0.12, 8], hinweise: [] });
    const ohne = plan(), mit = plan();
    wohnenTeilen(ohne, band, () => 1, 3, undefined, 1);
    wohnenTeilen(mit, band, () => 1, 3, undefined, 1, () => false, true);
    expect(ohne.raeume.some(r => r.art === 'reduit')).toBe(false);
    expect(mit.raeume.find(r => r.art === 'reduit')?.m2).toBeGreaterThanOrEqual(4);
  });

  it('heisst für den Leser ein Haus mit zwei Flügeln, versetzt ein Haus aus zwei Teilen, nie zwei Häuser', () => {
    const fl = V.koerper, ve = versetzt.v.koerper;
    expect(gebaeudeText(fl)).toBe('1 Haus mit zwei Flügeln');
    expect(gebaeudeText(ve)).toBe('1 Haus aus zwei versetzten Teilen');
    // Gegenfall: gleich tief in einer Flucht bleibt es ein Doppelhaus, zwei Häuser wie bisher.
    expect(gebaeudeText([ve[0], { ...ve[0], mitte: [M[0] + 14 * EX[0], M[1] + 14 * EX[1]], geschosse: ve[0].geschosse }])).toBe('2 Häuser');
    expect([hausName(fl, 1), hausName(ve, 1), hausName([fl[0]], 0)]).toEqual(['Flügel B', 'Haus B', 'Haus']);
    expect(P.sprache?.ausnahme).toContain('Die Flügel teilen sich ein Treppenhaus');
    expect(versetzt.p.sprache?.ausnahme).toContain('versetzt zusammengebaut');
    expect(namenZusammen(['Flügel A', 'Flügel B', 'Haus C'])).toBe('Flügel A und B und Haus C');
  });

  it('unter dem Flachdach geht die Form ebenso auf und ist freigegeben', () => {
    const flach = gebaut({ flach: true });
    expect(flach.p.haeuser.every(h => h.grundrisse.filter(g => g.geschoss.art === 'voll').every(g => g.wohnungen.every(w => w.aussenplatz)))).toBe(true);
    expect(freigabe(flach.p, flach.v).gruende).toEqual([]);
  });
});
