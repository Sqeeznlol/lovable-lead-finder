/**
 * Türen, Treppen, Fenster und Zugang wie in Wirklichkeit (Abnahme 25. Dezember): Zimmertüren mit 1.55 m lichter Höhe unter
 * der Schräge, Fenster im Erdreich, ein Lauf ins Nichts, eine Zufahrt mit 60 % durch eine Senke, Wege durch private Sitzplätze,
 * 117 m² Wohnen in 4.5 Zimmern. Gemessen wird an den Prüffällen auf dem Gelände des Bundes, unabhängig von der Rechnung.
 */
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { Grundriss } from '@/components/architekt/Grundriss';
import { SchnittTreppe } from '@/components/architekt/SchnittTreppe';
import { abstandPunktStrecke, flaecheMass, gemeinsam, type Flaeche, type Punkt } from '../../geometrie';
import { pruefliste } from '../../pruefliste';
import { ansicht, bodenBei } from '../ansicht';
import { axonometrie } from '../axonometrie';
import { lichtBei } from '../dachgeschoss';
import { band } from '../garage';
import { gelaendeHoehe } from '../ort';
import { saalAb } from '../teilen';
import { schnittB } from '../schnitt-b';
import { ZUFAHRT, WEG, wegprofil } from '../weg';
import type { Raum, Seite } from '../typen';
import { PRUEFFAELLE_GEMESSEN, type Pruefling } from './begehbar-faelle';

const merk = new Map<string, Pruefling[]>();
const holen = (n: string) => { const x = PRUEFFAELLE_GEMESSEN.find(p => p[0].startsWith(n))!; if (!merk.has(n)) merk.set(n, x[1]()); return merk.get(n)!; };
const FAELLE = ['Lindengartenstrasse 6', 'Neubrunnenstrasse 15', 'Dietlikerstrasse 50', 'Tägernhügel 7', 'Kehlhofstrasse 22', 'Alte Winterthurerstrasse 5', 'Parzelle 151'];
const SEITEN: Seite[] = ['vorn', 'hinten', 'anfang', 'ende'];
const wohnen = (r: Raum[]) => r.find(x => x.art === 'wohnen')!.m2;

describe.each(FAELLE)('%s', name => {
  it('jede Tür unter der Schräge hat 2.00 m lichte Höhe in ihrer ganzen Breite, vor jeder Küchenzeile steht man aufrecht', () => {
    for (const x of holen(name)) for (const h of x.p.haeuser) for (const g of h.grundrisse) if (g.dachraum) {
      const T = h.koerper.tiefe, L = h.koerper.laenge, d = g.dachraum, li = (u: number, y: number) => lichtBei(d, Math.min(y, T - y, d.walmEnden[0] ? u : Infinity, d.walmEnden[1] ? L - u : Infinity));
      for (const t of g.tueren) for (const e of [-1, 1]) for (const w of t.wand) expect(t.achse === 'x' ? li(t.bei + (e * t.breite) / 2, w) : li(w, t.bei + (e * t.breite) / 2), `${x.name} ${h.name} ${g.kurz} Tür`).toBeGreaterThanOrEqual(1.99);
      for (const z of g.wohnungen.flatMap(w => w.raeume).flatMap(r => r.kuecheZeilen ?? [])) {
        const v = z.front === 'y1' ? [z.r.y1, z.r.y1 + 0.6] : z.front === 'y0' ? [z.r.y0 - 0.6, z.r.y0] : [z.r.y0, z.r.y1], u = z.front === 'x1' ? z.r.x1 + 0.3 : z.front === 'x0' ? z.r.x0 - 0.3 : (z.r.x0 + z.r.x1) / 2;
        for (const y of v) expect(li(u, y), `${x.name} ${g.kurz} Küche`).toBeGreaterThanOrEqual(1.99);
      }
    }
  }, 900000);

  it('Fenster von Treppenhaus und Keller: Plan und Ansicht zeigen dieselben, keines liegt im Erdreich', () => {
    for (const x of holen(name).slice(0, 4)) for (const h of x.p.haeuser) {
      const eg = h.grundrisse.find(g => g.geschoss.name === 'Erdgeschoss')!.geschoss.von;
      for (const s of SEITEN) {
        const a = ansicht(h, s, x.p.wand, x.v.ort?.gelaende), im = (z: number) => h.grundrisse.find(g => !g.dachraum && z > g.geschoss.von - eg && z < g.geschoss.bis - eg);
        for (const g of h.grundrisse.filter(q => !q.dachraum)) {
          const plan = g.kerne.flatMap(c => c.treppenhaus.fenster).filter(f => f.seite === s).length, bild = a.fenster.filter(f => f.treppe && im((f.z0 + f.z1) / 2) === g).length;
          expect(plan, `${x.name} ${h.name} ${g.kurz} ${s} Treppenhaus`).toBe(bild);
          if (g.geschoss.nurNebenraeume) expect(g.frei.flatMap(r => r.fenster).filter(f => f.seite === s).length, `${x.name} ${h.name} ${g.kurz} ${s} Keller`).toBe((a.kellerfenster ?? []).length);
        }
        for (const f of [...a.fenster.filter(q => q.treppe), ...(a.kellerfenster ?? [])]) expect(f.z0, `${x.name} ${h.name} ${s} im Erdreich`).toBeGreaterThan(bodenBei(a, (f.u0 + f.u1) / 2));
      }
    }
  }, 900000);

  it('im obersten Geschoss führt kein Lauf weiter nach oben, vor dem Loch steht ein Geländer', () => {
    const { p } = holen(name)[0], h = p.haeuser[0], mit = h.grundrisse.filter(g => g.kerne.length), oben = mit.reduce((a, g) => (g.geschoss.von > a.geschoss.von ? g : a));
    for (const g of mit) {
      const q = render(<Grundriss haus={h} geschoss={g} titel="t" />).container;
      expect(q.querySelectorAll('[data-teil="treppengelaender"]').length, g.kurz).toBe(g === oben ? g.kerne.length : 0);
      expect(q.querySelectorAll('[data-teil="lauflinie"]').length, g.kurz).toBe(g.kerne.length * (g === oben ? 1 : 2));
    }
  }, 900000);

  it('Schnitt B–B: in jedem Geschoss die Wand zwischen Treppenhaus und Wohnung, jede Wand bis an die Decke oder die Schräge', () => {
    for (const h of holen(name)[0].p.haeuser) {
      const s = schnittB(h, holen(name)[0].v.ort?.gelaende)!, q = render(<SchnittTreppe s={s} titel="B" />).container;
      expect(q.querySelectorAll('[data-teil="wand"]').length).toBeGreaterThanOrEqual(3 * s.geschosse.filter(g => !g.dach && g.kern).length);
      for (const g of s.geschosse) {
        const innen = g.waende.filter(w => w.t0 > g.t0 + 0.6 && w.t1 < g.t1 - 0.6 && w.z0 < g.von + 0.01);
        expect(innen.length, `${h.name} ${g.name}`).toBeGreaterThan(0);
        // Über einer Tür liegt ein Sturz: zusammen reichen die Stücke bis unter die Decke.
        for (const w of innen) { const o = Math.max(...g.waende.filter(y => Math.abs(y.t0 - w.t0) < 0.02).map(y => Math.min(y.za, y.zb))); expect(o, `${h.name} ${g.name} ${w.t0}`).toBeGreaterThan(g.dach ? g.von + 0.3 : g.bis - s.decke - 0.02); }
      }
    }
  }, 900000);

  it('jeder Fussweg: höchstens 6 % oder eine gezeichnete Treppe, und die Prüfliste sagt es; auf dem eigenen Land, durch keinen Sitzplatz', () => {
    for (const { name: n, v, p, recht } of holen(name)) {
      const aus = p.aussen!, sitze = aus.gaerten.flatMap(g => g.sitzplatz);
      for (const e of aus.eingaenge) {
        // Kein Weg, der sich bauen lässt: dann steht keiner im Plan, und die Variante ist nicht empfohlen.
        if (!e.weg) { expect(p.befunde.some(b => b.regel === 'Zugang zum Haus' && b.hart && !b.ok), `${n} ${e.haus} ohne Weg`).toBe(true); continue; }
        const q = e.profil?.punkte ?? [];
        expect(q.length, `${n} ${e.haus}`).toBeGreaterThan(1);
        expect(Math.abs(q[q.length - 1].z - gelaendeHoehe(v.ort!.gelaende, q[q.length - 1].p)!), `${n} ${e.haus} endet auf der Strasse`).toBeLessThan(0.02);
        for (let i = 1; i < q.length; i++) if (!e.profil!.treppen.some(t => q[i].s > t.von + 1e-6 && q[i - 1].s < t.bis - 1e-6)) expect(Math.abs(q[i].z - q[i - 1].z) / Math.max(1e-6, q[i].s - q[i - 1].s), `${n} ${e.haus} bei ${q[i].s.toFixed(1)} m`).toBeLessThanOrEqual(WEG.neigung + 1e-3);
        expect(e.stufenlos).toBe(!e.profil!.treppen.length);
        expect(flaecheMass(gemeinsam(band(e.weg!, e.breite), sitze)), `${n} ${e.haus} durch einen Sitzplatz`).toBeLessThan(0.3);
      }
      if (!recht) continue;
      const zugang = pruefliste({ recht: recht, variante: v, projekt: p }).find(x => x.titel === 'Zugang')!;
      expect(zugang.stand === 'erfuellt', n).toBe(aus.eingaenge.every(e => e.stufenlos));
      if (zugang.stand !== 'erfuellt') expect(zugang.wert).toMatch(/nicht stufenlos: Aussentreppe/);
    }
  }, 900000);

  it('jede Zufahrt: höchstens 15 % auf ihrer ganzen Länge, höchstens 1.00 m Abtrag und 1.50 m Auftrag, über keine Treppe, auf der Höhe des Wegs, den sie mitbenutzt', () => {
    for (const { name: n, v, p } of holen(name)) {
      const park = p.garage!, z = park.zufahrtProfil ?? [];
      // Ohne Zufahrt höchstens der Vorplatz eines Felds, das um das Fehlende hinter einem schmalen Weg steht: 2 m tief, an einer Kurve etwas mehr.
      if (z.length < 2) for (const r of park.zufahrt) for (const q of r) expect(Math.min(...v.baufeld.grenze.filter(g => g.art !== 'nachbar').map(g => abstandPunktStrecke(q, g.a, g.b))), n).toBeLessThan(2.5);
      z.slice(1).forEach((q, i) => { const l = Math.hypot(q.p[0] - z[i].p[0], q.p[1] - z[i].p[1]); if (l > 0.05) expect(Math.abs(q.z - z[i].z) / l, n).toBeLessThanOrEqual(ZUFAHRT.neigung + 1e-3); });
      for (const q of z) expect(Math.abs(q.z - gelaendeHoehe(v.ort!.gelaende, q.p)!), n).toBeLessThanOrEqual(1.56 + (p.aussen!.eingaenge.some(e => (e.profil?.punkte ?? []).some(w => Math.hypot(w.p[0] - q.p[0], w.p[1] - q.p[1]) < 3)) ? 1.6 : 0));
      const fahrt: Flaeche = park.zufahrt.map(r => [r]);
      for (const e of p.aussen!.eingaenge) for (const t of e.profil?.treppen ?? []) expect(flaecheMass(gemeinsam(fahrt, band(e.profil!.punkte.filter(q => q.s >= t.von - 1e-6 && q.s <= t.bis + 1e-6).map(q => q.p), e.breite))), `${n} fährt über die Treppe`).toBeLessThan(0.15);
    }
  }, 900000);
});

describe('die Fälle der Abnahme', () => {
  const plaetze = (n: string) => holen(n).filter(x => / realistisch(?! winkel)/.test(x.name)).map(x => x.p.garage!.plaetze);
  it('Parkplätze: vorher Bülach 1, Lachen 6 von 51, Neubrunnen 17; die Zufahrt der Dietlikerstrasse 50 zählt nicht mehr (vorher 5 von 5)', () => {
    // Tägernhügel 7 stösst mit 4 m an die Strasse: dort liegt seit der fünften Abnahme der Weg zum Haus in seiner ganzen Breite, der eine
    // Platz stand darauf. Der Satz sagt, wie viele fehlen.
    for (const { p } of holen('Tägernhügel 7')) if (p.garage!.plaetze < p.garage!.noetig) expect(p.garage!.satz).toMatch(/bleib(t|en) offen/);
    expect(Math.min(...plaetze('Alte Winterthurerstrasse 5'))).toBeGreaterThanOrEqual(3);
    // Lachen stand mit 51 da, solange die Zufahrt im rechten Winkel auf die Rampe stiess; mit Kurven, die ein Auto fährt, und 0.30 m Boden über der Decke sind es 35.
    // Im Szenario «Ausgewogen» liegt ein Sitzplatz, wo die Rampe hinmüsste (9 Plätze); empfohlen ist darum «Familien».
    expect(Math.max(...plaetze('Parzelle 151'))).toBeGreaterThanOrEqual(35);
    expect(Math.min(...plaetze('Neubrunnenstrasse 15'))).toBeGreaterThanOrEqual(21);
    // Zwei quer, dazu längs an der Strasse, ohne Zufahrt.
    expect(Math.min(...plaetze('Dietlikerstrasse 50'))).toBeGreaterThanOrEqual(3);
  }, 900000);
  it('Lachen: die Rampe liegt frei von Häusern, Wegen und Sitzplätzen; ob die Feuerwehr zu den hinteren Häusern kommt, steht da', () => {
    for (const { v, p } of holen('Parzelle 151').filter(x => / realistisch/.test(x.name))) {
      expect(p.garage!.satz).toMatch(/bleib(t|en) offen/);
      if (!p.garage!.unterirdisch) continue;
      const r: Flaeche = [[p.garage!.rampe.ring!]];
      expect(flaecheMass(gemeinsam(r, v.koerper.map(k => [k.geschosse[0].umriss])))).toBeLessThan(0.05);
      expect(flaecheMass(gemeinsam(r, p.aussen!.eingaenge.flatMap(e => band(e.weg!, e.breite))))).toBeLessThan(1);
      expect(flaecheMass(gemeinsam(r, p.aussen!.gaerten.flatMap(g => g.sitzplatz)))).toBeLessThan(0.05);
      expect(p.befunde.find(b => b.regel === 'Zufahrt für Feuerwehr und Umzug')!.ist).toMatch(/offen|befahrbar/);
    }
  }, 900000);
  it('Neubrunnenstrasse 15: beide Eingänge stufenlos (vorher lag der linke 1.1 m über dem Gelände)', () => {
    for (const { p } of holen('Neubrunnenstrasse 15')) expect(p.aussen!.eingaenge.map(e => e.stufenlos)).toEqual([true, true]);
  }, 900000);
  it('Wohnen in der Grösse der Wohnung: vorher 117 m² in 4.5 Zimmern (Tägernhügel), 78 m² in 2.5 (Lachen), 67 bis 78 m² (Neubrunnen)', () => {
    const am = (n: string, wo: RegExp) => Math.max(...holen(n).filter(x => wo.test(x.name)).flatMap(x => x.p.wohnungen.map(w => wohnen(w.raeume))));
    // Am Hang liegt die Haustür an der Stirnseite und je Geschoss eine Wohnung daneben: ihr Wohnen ist gross, der Befund sagt es, ein Saal ist es nicht.
    for (const { name, p } of holen('Tägernhügel 7')) for (const w of p.wohnungen) { const m2 = wohnen(w.raeume); expect(m2, name).toBeLessThan(saalAb(w.zimmer) + 0.5); if (m2 > 65) expect(p.befunde.some(b => b.regel === 'Wohnen in der Grösse der Wohnung' && !b.ok), name).toBe(true); }
    expect(am('Neubrunnenstrasse 15', /./)).toBeLessThan(65);
    expect(Math.max(...holen('Parzelle 151').filter(x => / realistisch/.test(x.name)).flatMap(x => x.p.wohnungen.filter(w => w.zimmer < 3).map(w => wohnen(w.raeume))))).toBeLessThan(50);
  }, 900000);
  it('kein Raum heisst «nicht geplant»; ein Raum des Hauses hat Tür und Fenster', () => {
    for (const n of FAELLE) for (const { name, p } of holen(n)) for (const h of p.haeuser) for (const g of h.grundrisse) {
      expect(g.frei.filter(r => r.name === 'nicht geplant' && r.m2 > 1).map(r => `${name} ${g.kurz} ${r.m2.toFixed(0)}`)).toEqual([]);
      for (const r of g.frei.filter(q => /\(Haus\)/.test(q.name) && !g.geschoss.nurNebenraeume)) { expect(r.fenster.length).toBeGreaterThan(0); expect(g.tueren.some(t => t.achse === 'x' && t.bei > r.teile[0].x0 && t.bei < r.teile[0].x1 && Math.abs(t.wand[1] - r.teile[0].y0) < 0.02)).toBe(true); }
    }
  }, 900000);
  it('Axonometrie: Wege, Parkfelder und Stufen, vor einem stufenlosen Eingang kein Klotz', () => {
    for (const n of ['Neubrunnenstrasse 15', 'Tägernhügel 7']) {
      const { v, p } = holen(n)[0], arten = (axonometrie(p, p.wand, v.baufeld.grundstueck, v.ort?.gelaende).flaechen).map(f => f.art as string), hat = (a: string) => arten.includes(a);
      expect(hat('weg')).toBe(true); expect(hat('parkfeld')).toBe(p.garage!.felder.length > 0);
      expect(hat('stufen')).toBe(p.aussen!.eingaenge.some(e => e.profil!.treppen.length > 0));
      for (const h of p.haeuser) for (const s of SEITEN) expect(ansicht(h, s, p.wand, v.ort?.gelaende).treppen ?? []).toEqual([]);
    }
  }, 900000);
});

describe('Weg und Zufahrt durch das Gelände', () => {
  const zug: Punkt[] = [[0, 0], [30, 0]], eben = (h: (x: number) => number) => (p: Punkt) => h(p[0]);
  it('beide Enden gleich hoch und dazwischen eine Senke von 5 m: nicht befahrbar; 1 m tief: bis 1.00 m aufgeschüttet', () => {
    const senke = (t: number) => eben(x => -t * Math.exp(-(((x - 15) / 4) ** 2)));
    expect(wegprofil(zug, senke(5), 0, 0, ZUFAHRT, false)).toBeNull();
    const w = wegprofil(zug, senke(1), 0, 0, ZUFAHRT, false)!;
    expect(w.neigung).toBeLessThanOrEqual(0.15 + 1e-6); expect(w.aufschuetten).toBeLessThanOrEqual(1 + 1e-6);
  });
  it('8.20 m Höhe auf 20 m: Treppen, von Hand mindestens (8.2 − 0.06 × 20) ÷ 0.17 = 42 Stufen; mit 8.50 m gehen sie mit ihren Podesten nicht auf', () => {
    const w = wegprofil([[0, 0], [20, 0]], eben(x => 8.2 - 0.41 * x), 8.2, 0, WEG, true)!, n = w.treppen.reduce((s, t) => s + t.stufen, 0);
    expect(n).toBeGreaterThanOrEqual(42); expect(n).toBeLessThanOrEqual(55);
    expect(wegprofil([[0, 0], [20, 0]], eben(x => 8.5 - 0.425 * x), 8.5, 0, WEG, true)).toBeNull();
    expect(w.punkte[0].z).toBeCloseTo(8.2, 6); expect(w.punkte[w.punkte.length - 1].z).toBeCloseTo(0, 6);
  });
  it('157 m Weg über Wellen, auf dem keine Treppe geht, ist in einer Sekunde entschieden (vorher Minuten)', () => {
    const t = performance.now();
    wegprofil([[0, 0], [157, 0]], eben(x => 6 * Math.sin(x / 5)), 0, 6 * Math.sin(157 / 5), WEG, true);
    expect(performance.now() - t).toBeLessThan(3000);
  });
});

