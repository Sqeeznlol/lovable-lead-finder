/**
 * Der private Aussenraum jeder Wohnung (24. Dezember, Prüfbericht): in Maur stand «Gärten im Erdgeschoss: erfüllt» 3.3 m
 * über dem Gelände, neben «Privater Aussenraum: keiner»; in Lachen versprach der Text Loggien und Terrassen, 24 von 32
 * Wohnungen hatten nichts. Gerechnet wird, was die Seite rechnen lässt (`auftragRechnen` mit den Nachbarn).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { auftragRechnen, type Auftrag } from '@/components/architekt/plan';
import { umgebungAus } from '@/components/architekt/umgebung-am-ort';
import { Grundriss } from '@/components/architekt/Grundriss';
import { AnsichtBild } from '@/components/architekt/Varianten';
import { flaecheMass, gemeinsam } from '@/lib/architekt/geometrie';
import { ansichten, bodenBei, type Ansicht } from '../ansicht';
import { balkon, doppelteWeg, EBEN, platzText } from '../aussenplatz';
import { axonometrie } from '../axonometrie';
import { achsen, bauprojekt } from '../index';
import { gelaendeAmHaus } from '../ort';
import { ring } from '../raum';
import { WANDAUFBAUTEN } from '../wand';
import type { Bauprojekt, Raum } from '../typen';
import type { Variante } from '@/lib/architekt/typen';
import { fall } from '../../__tests__/faelle';

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
const D = join(__dirname, '..', '..', '__tests__');
const json = (...p: string[]) => JSON.parse(readFileSync(join(D, ...p), 'utf8'));
const nachbarn = (ort: string, lage: Auftrag['lage']) => umgebungAus({ gebaeude: json('umgebung', `${ort}.json`).gebaeude, stand: 'Test', kacheln: 9 }, lage);
interface Fall { name: string; v: Variante; p: Bauprojekt }
const rechne = (a: Auftrag, name: string): Fall[] => {
  const e = auftragRechnen(a);
  if (e.fehler !== null) throw new Error(e.fehler);
  const i = e.studie.varianten.findIndex(v => v.art === 'realistisch'), v = e.studie.varianten[i] as Variante;
  return [{ name, v, p: e.projekte[i] as Bauprojekt }, ...(e.szenarien[i]?.szenarien ?? []).map(s => ({ name: `${name} ${s.id}`, v, p: s.projekt }))];
};
const zh = (n: 'lindengarten' | 'maurHang', ort: string | null) => { const f = fall(n); return rechne({ lage: f.lage, zone: f.zone, dazu: [], umgebung: ort ? nachbarn(ort, f.lage) : null }, `${n}${ort ? '' : ' flach'}`); };
const lachen = () => {
  const f = json('faelle', 'lachen-zuercherstrasse-16.json'), w2 = f.zonen[0].regeln;
  return rechne({ lage: f.lage, zone: w2, dazu: [], ohneSzenarien: true, umgebung: nachbarn('lachen', f.lage), zonen: f.zonen.map((z: { regeln: { abkuerzung?: string; bezeichnung: string }; anteil: number; umriss: never }) => ({ name: z.regeln.abkuerzung ?? '', anteil: z.anteil, gerechnet: z.regeln.bezeichnung === w2.bezeichnung, regeln: z.regeln, umriss: z.umriss })) }, 'lachen');
};
const alle = [...zh('lindengarten', 'kloten'), ...zh('maurHang', 'maur'), ...zh('maurHang', null), ...lachen()];
const bilder = (f: Fall): Ansicht[] => f.p.haeuser.flatMap(h => ansichten(h, f.p.wand ?? 0.4, f.v.ort?.gelaende ?? null, f.p.haeuser)).flatMap(a => [a, ...(a.nebenan ?? []).map(n => n.a)]);
const ueber = (a: { u0: number; u1: number; z0: number; z1: number }, b: typeof a) => a.u0 < b.u1 - 0.01 && a.u1 > b.u0 + 0.01 && a.z0 < b.z1 - 0.01 && a.z1 > b.z0 + 0.01;

describe('Jede Wohnung hat einen Aussenraum', () => {
  it.each(alle.map(f => [f.name, f] as const))('%s: gezeichnet mit Tür, und der Befund sagt dasselbe', (_, { p }) => {
    for (const w of p.wohnungen) {
      expect(w.aussenplatz, w.nr).toBeTruthy();
      expect(w.balkon).toBeCloseTo(w.aussenplatz!.m2, 6);
      expect(w.aussenplatz!.m2, w.nr).toBeGreaterThan(3 - 1e-6);
      expect(w.raeume.flatMap(r => r.fenster).some(f => f.tuer === w.aussenplatz!.art), `${w.nr} Tür`).toBe(true);
    }
    expect(p.befunde.find(b => b.regel === 'Privater Aussenraum')).toMatchObject({ ok: true });
  });
  it.each(alle.map(f => [f.name, f] as const))('%s: Sitzplatz nur ebenerdig; sonst steht «Gärten» nicht auf erfüllt', (_, { v, p }) => {
    for (const h of p.haeuser) {
      const { inLandesnetz } = achsen(h.koerper), z = gelaendeAmHaus(h.koerper, v.ort?.gelaende);
      for (const w of h.grundrisse.flatMap(g => g.wohnungen)) if (w.aussenplatz?.art === 'sitzplatz') for (const q of ring(w.aussenplatz.rechteck)) {
        expect(z(inLandesnetz(q)), w.nr).toBeGreaterThan(-EBEN.tiefer - 1e-6);
        expect(z(inLandesnetz(q)), w.nr).toBeLessThan(EBEN.hoeher + 1e-6);
      }
    }
    const garten = p.befunde.find(b => b.regel === 'Gärten im Erdgeschoss')!;
    if (!p.wohnungen.some(w => w.aussenplatz?.art === 'sitzplatz')) expect(garten.ok).toBe(false);
    expect(p.aussen!.gaerten.map(g => g.nr)).toEqual(p.wohnungen.filter(w => w.aussenplatz?.art === 'sitzplatz').map(w => w.nr));
  });
  it('Maur: kein Garten 3.3 m über dem Gelände, talseitig ein Balkon', () => {
    // Seit der fünften Abnahme liegt die Haustür an der Stirnseite, wo der Garten der zweiten Wohnung war: hinten wären 1.9 m abzugraben.
    // Seit dem 27. Dezember (Hauptwohnseite nach Art. 29, Keller nach § 293 PBG) misst das Haus mit Dach 13.4 × 13.1 m und steht flacher: der eine Garten
    // liegt ebenerdig (der Test oben misst es). Mit Flachdach, 17.9 × 12.7 m, bleibt es bei keinem Garten.
    // Seit dem 28. Dezember hält auch das Haus mit Dach die Abgrabung auf dem halben Umfang ein (Maur Art. 36) und steht dafür höher: Balkon statt Garten.
    const flach = alle.find(f => f.name === 'maurHang flach')!.p, dach = alle.find(f => f.name === 'maurHang')!.p;
    expect(flach.aussen!.gaerten).toHaveLength(0);
    expect(flach.wohnungen.filter(w => w.geschoss === 'Erdgeschoss').map(w => w.aussenplatz!.art)).toEqual(['loggia', 'balkon']);
    expect(dach.wohnungen.filter(w => w.geschoss === 'Erdgeschoss').map(w => w.aussenplatz!.art)).toEqual(['balkon']);
    expect(dach.aussen!.gaerten).toHaveLength(0);
  });
});

describe('Balkone nur, wo es zulässig ist', () => {
  it('jeder Balkon liegt ganz im Baufeld', () => {
    let n = 0;
    for (const { p, v, name } of alle.filter(f => !/ /.test(f.name) || f.name === 'lachen')) for (const h of p.haeuser) for (const b of h.grundrisse.flatMap(g => g.plaetze ?? []).filter(x => x.art === 'balkon')) {
      const e = ring(b.rechteck).map(achsen(h.koerper).inLandesnetz);
      expect(flaecheMass(gemeinsam([[e]], v.baufeld.flaeche)), `${name} ${b.nr}`).toBeGreaterThan(b.m2 - 0.03); n++;
    }
    expect(n).toBeGreaterThan(4);
  });
  it('ohne gelesene Abstände oder mit Überbauungsziffer kein Balkon, sondern eine Loggia', () => {
    const { v } = alle.find(f => f.name === 'lindengarten')!, r = fall('lindengarten').recht;
    for (const recht of [{ ...r, abstaendeGelesen: false }, { ...r, ueberbauung: { wert: 0.3, herkunft: r.grundabstand.herkunft } }]) {
      const p = bauprojekt(v, recht) as Bauprojekt;
      expect(p.wohnungen.some(w => w.aussenplatz?.art === 'balkon')).toBe(false);
      expect(p.wohnungen.every(w => w.aussenplatz)).toBe(true);
      expect(p.wohnungen.some(w => w.aussenplatz?.art === 'loggia')).toBe(true);
    }
  });
  it('zu nah am Nachbarhaus: keiner', () => {
    const w = { nr: 'X', raeume: [{ art: 'wohnen', teile: [{ x0: 0.4, y0: 5, x1: 7, y1: 9.6 }], fenster: [{ a: [2, 9.6], b: [5, 9.6], seite: 'vorn', flaeche: 7.5 }] }] } as never, band = { x0: 0.4, y0: 0.4, x1: 11.6, y1: 9.6 };
    const o = (y: number) => ({ L: 12, T: 10, netz: (q: [number, number]) => q, gelaende: () => -3, gewachsen: () => -3, grund: [], baufeld: [[[[-50, -50], [50, -50], [50, 50], [-50, 50]]]] as never, andere: [{ umriss: [[0, y], [12, y], [12, y + 10], [0, y + 10]] as [number, number][], figur: false }], abstand: 10, seiten: ['vorn' as const] });
    expect(balkon(w, band, o(23))).toMatchObject({ art: 'balkon', seite: 'vorn' });
    expect(balkon(w, band, o(21))).toBeNull();
  });
});

describe('Grundriss, Ansicht und Axonometrie zeigen denselben Aussenraum', () => {
  it.each(alle.filter(f => /^(lindengarten|maurHang|lachen)( winkel| flach)?$/.test(f.name)).map(f => [f.name, f] as const))('%s', (_, f) => {
    const { p, v } = f, n = (a: string) => p.wohnungen.filter(w => w.aussenplatz!.art === a).length;
    for (const h of p.haeuser.slice(0, 2)) for (const g of h.grundrisse) {
      const { container } = render(<Grundriss haus={h} geschoss={g} titel="T" sitzplaetze={!!g.garten?.length} breite={700} />);
      for (const art of ['balkon', 'terrasse'] as const) expect(container.querySelectorAll(`[data-teil="${art}"]`)).toHaveLength(g.wohnungen.filter(w => w.aussenplatz?.art === art).length);
      expect(container.querySelectorAll('[data-teil="loggia"]')).toHaveLength(g.wohnungen.filter(w => w.aussenplatz?.art === 'loggia').length);
      expect([...container.querySelectorAll('text')].filter(t => t.textContent === 'Sitzplatz')).toHaveLength(g.garten?.length ?? 0);
      expect(container.querySelectorAll('[data-tuer]').length).toBeGreaterThanOrEqual(g.wohnungen.length);
    }
    // Von vorn steht jeder Balkon einmal in den vier Ansichten seines Gebäudes, mit der Tür dahinter.
    const je = new Map(p.haeuser.map(h => [h, ansichten(h, p.wand ?? 0.4, v.ort?.gelaende ?? null)]));
    const vorn = [...je.values()].flat().flatMap(a => (a.balkone ?? []).filter(b => !b.profil).map(b => ({ a, b })));
    expect(vorn).toHaveLength(n('balkon'));
    for (const { a, b } of vorn) if (a.geschosse.some(g => Math.abs(g.z0 - b.z1) < 0.01)) expect(a.fenster.some(x => x.tuer === 'balkon' && Math.abs(x.z0 - b.z1) < 0.01 && x.u0 > b.u0 - 0.31 && x.u1 < b.u1 + 0.31), `${a.richtung} ${b.u0}`).toBe(true);
    expect([...je.values()].flat().flatMap(a => a.sitzplaetze ?? [])).toHaveLength(n('sitzplatz'));
    // Die Axonometrie malt die Oberseite jedes Balkons, dessen Fassade zum Betrachter schaut (Richtung nach `blickWahl`).
    const axo = axonometrie(p, p.wand ?? 0.4, v.baufeld.grundstueck, v.ort?.gelaende ?? null);
    const sicht = p.haeuser.flatMap(h => h.grundrisse.flatMap(g => g.plaetze ?? []).filter(b => b.art === 'balkon' && axo.blick.e * Math.cos(achsen(h.koerper).winkel(b.seite)) + axo.blick.n * Math.sin(achsen(h.koerper).winkel(b.seite)) > 1e-9));
    expect(axo.flaechen.filter(x => x.art === 'balkon')).toHaveLength(sicht.length);
  });
  it('die Ansicht zeichnet den Balkon mit Geländer', () => {
    const f = alle.find(x => x.name === 'maurHang flach')!, a = bilder(f).find(x => x.balkone?.some(b => !b.profil))!;
    const { container } = render(<AnsichtBild a={a} wand={WANDAUFBAUTEN.putz} />);
    expect(container.querySelectorAll('[data-teil="balkon"] [data-teil="gelaender"]').length).toBeGreaterThan(0);
    expect(container.textContent).toMatch(/Balkone/);
  });
  it.each(alle.map(f => [f.name, f] as const))('%s: der Text der Häuser nennt genau, was gezeichnet ist', (_, { p }) => {
    for (const h of p.haeuser) {
      const w = h.grundrisse.flatMap(g => g.wohnungen);
      expect(h.gestalt!.grund).toContain(`Aussenraum: ${platzText(w)}.`);
      expect(h.gestalt!.grund).not.toMatch(/gestaffelten Terrassen|Loggien am Wohnen|Attika über Eck|Laubengang/);
    }
  });
});

describe('Fenster', () => {
  it.each(alle.map(f => [f.name, f] as const))('%s: raumhoch heisst bis zum Boden, mit Geländer über 1.00 m; kein Fenster in einem anderen', (_, f) => {
    let n = 0;
    for (const a of bilder(f)) {
      // Jedes Glas am Wohnen beginnt am Boden; bergseitig 0.15 m über dem Gelände, hinter der Dachterrasse über dem Geländer.
      for (const x of a.fenster.filter(x => x.raum === 'wohnen')) {
        // Über der Küchenzeile hat das Fenster eine Brüstung von 1.10 m (kueche.ts).
        if (x.kueche) { expect(x.z1 - x.z0).toBeLessThan(1.41); continue; }
        const hoch = Math.max(...Array.from({ length: 41 }, (_, i) => bodenBei(a, x.u0 + ((x.u1 - x.u0) * i) / 40)));
        // Bis 0.10 m weniger, wo die Auffüllung am Keller (§ 293 PBG) das Gelände nach dem Planen des Fensters noch um Zentimeter hebt; nie im Erdreich.
        expect(x.raumhoch || (x.z0 - hoch > 0.05 && x.z0 - hoch < 0.2), `${a.richtung} ${x.u0.toFixed(2)} beginnt auf ${x.z0.toFixed(2)}`).toBe(true);
      }
      for (const x of a.fenster.filter(x => x.raumhoch)) {
        const boden = a.geschosse.some(g => Math.abs(g.z0 - x.z0) < 0.01), terrasse = (a.gelaender ?? []).some(t => Math.abs(x.z0 - t.z1) < 0.01 && x.u1 > t.u0 && x.u0 < t.u1);
        expect(boden || terrasse, `${a.richtung} ${x.u0.toFixed(2)} ${x.z0}`).toBe(true);
        const tief = Math.min(...[x.u0, x.u1].map(u => bodenBei(a, u)));
        if (x.z0 - tief > 1.01 && !terrasse && !(a.balkone ?? []).some(b => b.u0 < x.u0 + 0.1 && b.u1 > x.u1 - 0.1 && Math.abs(b.z1 - x.z0) < 0.1)) expect(x.mitGelaender, `${a.richtung} ${x.u0}`).toBe(true);
        n++;
      }
      for (const l of [a.fenster, a.kellerfenster ?? []]) for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) expect(ueber(l[i], l[j]), `${f.name} ${a.richtung} ${l[i].u0.toFixed(2)} und ${l[j].u0.toFixed(2)}`).toBe(false);
    }
    expect(n).toBeGreaterThan(0);
  });
  it('dasselbe Fenster zweimal erfasst: das grössere bleibt, die Fläche zählt einmal', () => {
    const r = { art: 'wohnen', fenster: [{ a: [12.14, 9.6], b: [13.7, 9.6], seite: 'vorn', flaeche: 3.12 }, { a: [10.3, 9.6], b: [15.55, 9.6], seite: 'vorn', flaeche: 10.5 }, { a: [2, 9.6], b: [4, 9.6], seite: 'vorn', flaeche: 4 }] } as unknown as Raum;
    doppelteWeg(r);
    expect(r.fenster.map(f => f.flaeche)).toEqual([10.5, 4]);
  });
});
