/**
 * Haupthaus und Flügel um ein Treppenhaus (docs/hausformen.md, Schritt B), an festen Körpern. Zu jeder Messung ein Gegenfall, der rot wird:
 * ohne ihn sagt ein grüner Test nur, dass niemand gefragt hat.
 */
import { describe, expect, it } from 'vitest';
import { freigabe } from '@/lib/architekt/freigabe';
import { modellWidersprueche } from '@/lib/architekt/modellpruefung';
import { achsen, fugenVon } from '..';
import { wegeImHaus } from '../begehbar';
import { dachmodell } from '../dach';
import { imWirt, insHaus, podestFuer, treppenVon, wohnungenJeTreppe } from '../gast';
import { glb } from '../gltf';
import { schnittA, schnittB } from '../schnitt-b';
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
    const lift = P.befunde.find(b => b.regel === 'Lift')!;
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
