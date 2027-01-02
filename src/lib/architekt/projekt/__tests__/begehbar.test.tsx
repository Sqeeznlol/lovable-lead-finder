/**
 * Begehbarkeit (Abnahme 24. Dezember: «Der Hauseingang ist nicht begehbar», «die Küchenzeile steht quer vor der einzigen
 * Öffnung ins Wohnen»). Die Prüfung läuft in jedem Prüffall und jeder Variante vom Gelände bis in jeden Raum; dazu
 * Gegenproben, dass sie einen verstellten Weg auch findet, und dass jede Zeichnung dieselbe Haustür zeigt.
 */
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { SchnittTreppe } from '@/components/architekt/SchnittTreppe';
import { flaecheMass, gemeinsam, ringMass, type Punkt } from '@/lib/architekt/geometrie';
import { ansicht, fassadeLage } from '../ansicht';
import { AUSSEN } from '../aussen';
import { axonometrie } from '../axonometrie';
import { BREITEN, kopfhoehen, wegeImHaus } from '../begehbar';
import { eingaengeVon, eingangPunkt, HAUSTUER } from '../eingang';
import { achsen } from '../index';
import { kern, kernRaeume, treppenloch } from '../kern';
import { zeileLaenge } from '../kueche';
import { ausstattung } from '../moebel';
import { Raster } from '../raster';
import { gesetzt, zahl } from '../bits';
import { rechteckM2, ring, ringe } from '../raum';
import { schnittB } from '../schnitt-b';
import type { Haus } from '../typen';
import { PRUEFFAELLE, type Pruefling } from './begehbar-faelle';

const gemerkt = new Map<string, Pruefling[]>();
const holen = (n: string) => { if (!gemerkt.has(n)) gemerkt.set(n, PRUEFFAELLE.find(p => p[0] === n)![1]()); return gemerkt.get(n)!; };
const wege = (h: Haus, wand = 0.4) => wegeImHaus(h, wand);
const kopie = (h: Haus): Haus => structuredClone(h);

describe.each(PRUEFFAELLE.map(p => p[0]))('%s', name => {
  it('vom Gelände durch die Haustür in jeden Raum und auf jeden Aussenraum, in jeder Variante', () => {
    const alle = holen(name);
    expect(alle.length).toBeGreaterThan(1);
    for (const { name: n, p } of alle) {
      expect(p.wohnungen.length, n).toBeGreaterThan(0);
      expect(p.haeuser.flatMap(h => wege(h, p.wand)).map(u => `${n}: ${u.haus} ${u.geschoss} ${u.ziel}: ${u.grund}`)).toEqual([]);
      // Im Projekt dazu das Gelände vor der Tür und die anderen Häuser: ein harter Befund, eingehalten.
      const b = p.befunde.filter(x => x.regel === 'Jeder Raum ist begehbar');
      expect(b).toHaveLength(1);
      expect(b[0], `${n}: ${b[0].ist}`).toMatchObject({ hart: true, ok: true });
    }
  }, 900_000);

  it('eine Haustür für alle Zeichnungen: Grundriss, Ansicht, Axonometrie und Lageplan', () => {
    for (const { name: n, v, p } of holen(name)) for (const h of p.haeuser) {
      const eg = h.grundrisse.find(g => g.kurz === 'EG')!, { inLandesnetz } = achsen(h.koerper);
      expect(eingaengeVon(h).length, n).toBe(eg.kerne.length);
      for (const e of eingaengeVon(h)) {
        const q = inLandesnetz(eingangPunkt(e, h.koerper).p), nah = (x: Punkt) => Math.hypot(x[0] - q[0], x[1] - q[1]) < 1e-6;
        expect(eg.tueren.filter(t => t.haus && Math.abs(t.bei - e.bei) < 1e-9 && t.breite === HAUSTUER.breite), n).toHaveLength(1);
        expect(p.aussen!.eingaenge.filter(x => nah(x.tuer)), n).toHaveLength(1);
        const lage = fassadeLage(h, e.seite), a = ansicht(h, e.seite, p.wand ?? 0.4, v.ort?.gelaende);
        expect(a.eingaenge.some(t => { const u = (t.u0 + t.u1) / 2; return nah([lage.o[0] + u * lage.d[0], lage.o[1] + u * lage.d[1]]); }), `${n} Ansicht`).toBe(true);
        // Nie auf Podest, Lift oder Technik: hinter der Tür liegt das Geschosspodest oder der Eingangsraum.
        const c = eg.kerne[e.kern];
        if (e.raum) expect(c.nebenraeume.find(r => r.name === 'Eingang')!.teile[0]).toEqual(e.raum);
        else expect(e.bei).toBeGreaterThan(treppenloch(c).y1 + 0.3);
      }
      for (const s of ['vorn', 'hinten', 'anfang', 'ende'] as const) if (!eingaengeVon(h).some(e => e.seite === s)) expect(ansicht(h, s, p.wand ?? 0.4, null).eingaenge).toHaveLength(0);
    }
    const { p, v } = holen(name)[0], axo = axonometrie(p, p.wand, undefined, v.ort?.gelaende), schauen = p.haeuser.flatMap(h => eingaengeVon(h).map(e => fassadeLage(h, e.seite).n)).filter(n => n[0] * axo.blick.e + n[1] * axo.blick.n > 1e-6);
    // Seit die Richtung gewählt ist, sieht man mindestens einen Eingang.
    expect(schauen.length).toBeGreaterThan(0);
    expect(axo.flaechen.filter(f => f.art === 'tuer').length).toBe(schauen.length);
  }, 900_000);

  it('Küche nach Wohnungsgrösse, Entrée ab 3.5 Zimmern, WC ab 4.5 Zimmern, kein Reduit über 8 m²', () => {
    for (const { name: n, p } of holen(name)) for (const w of p.wohnungen) {
      const wek = w.raeume.find(r => r.art === 'wohnen')!;
      expect(zeileLaenge(wek), `${n} ${w.nr} Zeile`).toBeGreaterThanOrEqual(2.5 - 1e-6);
      if (w.zimmer >= 4.5) expect(zeileLaenge(wek), `${n} ${w.nr} Zeile`).toBeGreaterThanOrEqual(3.6 - 1e-6);
      if (w.zimmer >= 4.5) expect(w.raeume.some(r => r.art === 'dusche'), `${n} ${w.nr} WC`).toBe(true);
      if (w.zimmer >= 3.5 && !/UG/.test(w.nr)) expect(w.raeume.some(r => r.art === 'korridor'), `${n} ${w.nr} Entrée`).toBe(true);
      for (const r of w.raeume.filter(x => x.name === 'Reduit')) expect(r.m2, `${n} ${w.nr} Reduit`).toBeLessThanOrEqual(8);
    }
  }, 900_000);

  it('keine graue Fläche ohne Namen: zwischen den Räumen ist nirgends mehr als eine Wand', () => {
    for (const { name: n, p } of holen(name)) for (const h of p.haeuser) for (const g of h.grundrisse) {
      const R = new Raster(g.band.x0 - 0.4, 0, g.band.x1 + 0.4, h.koerper.tiefe, 0.05), raeume = [...g.kerne.flatMap(kernRaeume), ...g.wohnungen.flatMap(w => w.raeume), ...g.frei];
      R.fuellen(g.band, 1);
      for (const c of g.kerne) R.fuellen(c.rahmen, 1);
      for (const r of raeume) for (const t of r.teile) R.fuellen(t, 0);
      const { n: k, ok } = R.platz(0.45);
      const i = zahl(ok) ? Array.from({ length: R.nx * R.ny }, (_, q) => q).findIndex(q => gesetzt(ok, q % R.nx, Math.floor(q / R.nx))) : -1;
      expect(i < 0 ? '' : `${n} ${h.name} ${g.kurz} bei ${(R.x0 + (i % R.nx) * 0.05).toFixed(1)}/${(Math.floor(i / R.nx) * 0.05).toFixed(1)} (${k})`).toBe('');
    }
  }, 900_000);

  it('Attika: der Aufbau über der Treppe steht in Grundriss, Ansicht und Schnitt B–B', () => {
    for (const { name: n, p } of holen(name)) for (const h of p.haeuser) for (const g of h.grundrisse.filter(x => x.geschoss.art === 'attika' && !x.dachraum)) {
      const ueber = g.kerne.filter(c => c.rahmen.y0 < g.band.y0 - 0.01);
      expect(g.aufbauten?.length ?? 0, n).toBe(ueber.length);
      expect(ansicht(h, 'hinten', p.wand ?? 0.4, null).aufbauten?.length ?? 0, n).toBe(ueber.length);
      if (ueber.length) expect(schnittB(h)!.geschosse.find(x => x.name === g.kurz)!.t0).toBeCloseTo(0, 6);
    }
  }, 900_000);

  it('kein Weg im Lageplan läuft durch ein Haus', () => {
    for (const { name: n, p } of holen(name)) for (const e of p.aussen!.eingaenge) for (let i = 1; i < (e.weg?.length ?? 0); i++) {
      const [a, b] = [e.weg![i - 1], e.weg![i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, q: Punkt = [(-(b[1] - a[1]) / l) * 0.05, ((b[0] - a[0]) / l) * 0.05];
      for (const h of p.haeuser) expect(flaecheMass(gemeinsam([[[a, b, [b[0] + q[0], b[1] + q[1]], [a[0] + q[0], a[1] + q[1]]]]], [[h.koerper.geschosse.find(g => g.art === 'voll')!.umriss]])), `${n} ${e.haus} durch ${h.name}`).toBeLessThan(0.02);
    }
    expect(AUSSEN.hauptweg).toBe(1.8);
  }, 900_000);
});

describe('Gegenproben: die Prüfung findet den verstellten Weg', () => {
  const haus = () => kopie(holen('Neubrunnenstrasse 15, Kloten')[0].p.haeuser[0]);
  it('ohne gezeichnete Haustür kommt niemand hinein', () => {
    const h = haus(), eg = h.grundrisse.find(g => g.kurz === 'EG')!;
    delete eg.eingaenge;
    expect(wege(h).map(u => u.grund)).toContain('im Grundriss ist keine Haustür gezeichnet');
  });
  it('die Tür in der Mitte des Treppenhauses trifft auf das Zwischenpodest oder die Technik (der Stand vom 24. Dezember)', () => {
    const h = haus(), eg = h.grundrisse.find(g => g.kurz === 'EG')!, e = eg.eingaenge![0], c = eg.kerne[0], t = eg.tueren.find(x => x.haus && x.bei === e.bei)!;
    for (const [bei, grund] of [[c.rahmen.x0 + 1.3, /Zwischenpodest auf 1\.50 m, darunter 1\.30 m licht/], [(c.lift!.teile[0].x0 + c.lift!.teile[0].x1) / 2, /dahinter liegt (Technik|Lift)/]] as const) {
      e.bei = bei; t.bei = bei; delete e.raum;
      expect(wege(h).filter(u => u.ziel === 'Treppenhaus').map(u => u.grund).join()).toMatch(grund);
    }
  });
  it('eine Küchenzeile vor der einzigen Öffnung ins Wohnen', () => {
    // Die erste Wohnung dieser Parzelle, in die es nur durch eine Öffnung ohne Türblatt geht: welche Variante das ist, sagt die Studie.
    const { h, w, wek, t } = holen('Neubrunnenstrasse 15, Kloten').map(x => kopie(x.p.haeuser[0])).flatMap(h => h.grundrisse.filter(x => x.kurz === 'EG').flatMap(g => g.wohnungen.flatMap(w => {
      const wek = w.raeume.find(r => r.art === 'wohnen'), t = wek && g.tueren.find(x => x.ohneBlatt && x.achse === 'x' && wek.teile.some(q => x.bei > q.x0 && x.bei < q.x1 && Math.abs(x.wand[1] - q.y0) < 0.02));
      return wek && t && !wege(h).length ? [{ h, w, wek, t }] : [];
    })))[0];
    wek.kuecheZeilen = [{ front: 'y1', r: { x0: t.bei - 1.2, x1: t.bei + 1.2, y0: t.wand[1], y1: t.wand[1] + 0.6 } }];
    wek.moebel = [];
    const u = wege(h).filter(x => x.ziel.startsWith(w.nr));
    expect(u.map(x => x.grund).join()).toContain('Küchenzeile');
    expect(u.map(x => x.grund).join()).toContain('vor einer Öffnung');
  });
  it('ein Bett vor der Tür, eine Wand statt der Wohnungstür', () => {
    const { h, g, w, z } = holen('Neubrunnenstrasse 15, Kloten').map(x => kopie(x.p.haeuser[0])).flatMap(h => h.grundrisse.filter(x => x.kurz === '1.OG').flatMap(g => g.wohnungen.flatMap(w => {
      const z = w.raeume.find(r => r.art === 'zimmer' && g.tueren.some(t => t.achse === 'x' && t.bei > r.teile[0].x0 && t.bei < r.teile[0].x1 && Math.abs(t.wand[0] - r.teile[0].y1) < 0.02));
      return z ? [{ h, g, w, z }] : [];
    })))[0], q = z.teile[0];
    z.moebel = [{ art: 'bett', r: { x0: q.x0, x1: q.x1, y0: q.y1 - 1, y1: q.y1 } }];
    expect(wege(h).map(u => u.grund)).toContain('nur ohne Möbel erreichbar');
    g.tueren = g.tueren.filter(t => !(t.achse === 'y' && t.breite === 0.9 && g.kerne.some(c => Math.abs(t.wand[1] - c.rahmen.x0) < 0.02 || Math.abs(t.wand[0] - c.rahmen.x1) < 0.02)));
    expect(wege(h).some(u => u.ziel === w.nr && /Wohnungstür/.test(u.grund))).toBe(true);
  });
  it('unter der Terrasse fehlt über dem Podest der Kopf, wenn der Aufbau fehlt; unter dem Schrägdach hilft die Stufe', () => {
    const h = haus(), at = h.grundrisse.find(x => x.kurz === 'Attika')!;
    at.innen = [[[[at.band.x0, at.band.y0], [at.band.x1, at.band.y0], [at.band.x1, at.band.y1], [at.band.x0, at.band.y1]]]];
    expect(wege(h).filter(u => u.ziel === 'Treppe').map(u => u.grund).join()).toMatch(/nach Attika: nur [01]\.\d\d m lichte Höhe/);
    // Acht statt neun Steigungen bis zum Podest: eine Steigung mehr Höhe, der zweite Lauf hat zehn.
    const a = kern(0, 0, 5.26, 3, false, false), b = kern(0, 0, 5.26, 3, false, false, 8);
    expect(b.podestAnteil).toBeCloseTo(8 / 18, 9);
    expect(b.laeufe.map(l => l.stufen.length)).toEqual([8, 10]);
    expect(b.laeufe[1].stufen[9][0][1]).toBeLessThanOrEqual(5.26 - BREITEN.lauf);
    const dach = holen('Tägernhügel 7, Maur').find(x => x.name === 'maurHang realistisch')!.p.haeuser[0], gs = dach.grundrisse, eg = gs.find(g => g.kurz === 'EG')!, dg = gs.find(g => g.kurz === 'DG')!;
    expect(kopfhoehen(eg, dg, undefined, { ...eg.kerne[0], laeufe: a.laeufe.map(l => ({ ...l, stufen: l.stufen.map(s => s.map(q => [q[0], q[1] + eg.kerne[0].rahmen.y0]) as [Punkt, Punkt]) })), podestAnteil: undefined }).min).toBeLessThan(kopfhoehen(eg, dg, undefined, eg.kerne[0]).min - 0.1);
    expect(kopfhoehen(eg, dg, undefined, eg.kerne[0]).min).toBeGreaterThanOrEqual(2.1);
  });
});

describe('Schnitt B–B', () => {
  it('jede Decke über einer Treppe ist im Treppenauge offen, das Geschosspodest bleibt', () => {
    for (const { p } of [holen('Lindengartenstrasse 6, Kloten')[0], holen('Kehlhofstrasse 22, Maur')[0], holen('Tägernhügel 7, Maur')[0]]) {
      const s = schnittB(p.haeuser[0])!;
      s.geschosse.forEach((g, i) => {
        if (i === 0) expect(g.auge).toBeUndefined();
        else { expect(g.auge![1] - g.auge![0]).toBeGreaterThan(3); expect(g.auge![1]).toBeLessThan(s.kern[1] - 1.2); }
      });
      expect(s.laeufe).toHaveLength(2 * (s.geschosse.length - 1));
      const { container } = render(<SchnittTreppe s={s} titel="B–B" />);
      // Im Auge liegt keine Decke.
      const decken = [...container.querySelectorAll('[data-teil="decke"]')];
      expect(decken.length).toBeGreaterThan(s.geschosse.length);
      for (const r of decken) {
        const q = [...r.getAttribute('d')!.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map(m => [Number(m[1]), Number(m[2])]), x0 = Math.min(...q.map(a => a[0])), x1 = Math.max(...q.map(a => a[0])), oben = -Math.min(...q.map(a => a[1]));
        const g = s.geschosse.find(k => Math.abs(k.von - oben) < 0.01);
        if (!g) continue;
        if (g.auge) expect(x0 >= g.auge[1] - 0.01 || x1 <= g.auge[0] + 0.01).toBe(true);
      }
    }
  });
});

it('Einbauten stehen in ihrem Raum und übereinander nichts', () => {
  for (const { p } of holen('Kehlhofstrasse 22, Maur')) for (const g of p.haeuser.flatMap(h => h.grundrisse)) for (const w of g.wohnungen) for (const r of w.raeume) {
    const e = ausstattung(r, g.tueren);
    if (r.art === 'bad') expect(e.map(x => x.art).sort()).toEqual(['lavabo', 'wanne', 'wc']);
    if (r.name === 'WC') expect(e.map(x => x.art).sort()).toEqual(['lavabo', 'wc']);
    for (const x of e) expect(rechteckM2(x.r)).toBeGreaterThan(0);
  }
});

it('gezeichnet ist jeder Raum ganz: kein Teil bleibt als graue Fläche ohne Namen stehen', () => {
  // Lachen, Haus B: der Korridor bis zur Wohnungstür teilt das Wohnen, und 24 m² davon standen als Wand im Plan.
  const fehlt = PRUEFFAELLE.flatMap(([n]) => holen(n).flatMap(x => x.p.haeuser.flatMap(h => h.grundrisse.flatMap(g => [...g.wohnungen.flatMap(w => w.raeume), ...g.frei].flatMap(r => {
    const m2 = ringe(r).reduce((s, u) => s + Math.abs(ringMass(u)), 0), wand = flaecheMass(gemeinsam(g.waende, ...[r.teile.map(t => [ring(t)])]));
    return Math.abs(m2 - r.m2) > 0.05 || wand > 0.05 ? [`${n}, ${x.name}, ${h.name} ${g.kurz} ${r.name}: ${m2.toFixed(1)} von ${r.m2.toFixed(1)} m², Wand ${wand.toFixed(1)} m²`] : [];
  })))));
  expect(fehlt).toEqual([]);
}, 120_000);
