/**
 * Eine Variante, ein Haus (Abnahme 25. Dezember): Lageplan, Schnitt A–A, Prüfliste und Ansichten zeigen in jedem Prüffall,
 * jeder Variante und jeder Aussenwand dasselbe Haus: Umriss, Eingänge, ±0.00, First, Höhe. Bis dahin hingen Lageplan und
 * Schnitt am Grundprojekt; in Maur stand oben ein Haus mit einem Eingang, empfohlen war das Doppelhaus mit zweien.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Lageplan } from '@/components/architekt/Lageplan';
import { lageplanAusschnitt } from '@/components/architekt/plan';
import { Schnitt } from '@/components/architekt/Schnitt';
import { fall, FAELLE } from '@/lib/architekt/__tests__/faelle';
import { pruefliste } from '@/lib/architekt/pruefliste';
import { ansichten } from '@/lib/architekt/projekt/ansicht';
import { eingaengeVon } from '@/lib/architekt/projekt/eingang';
import { achsen } from '@/lib/architekt/projekt';
import { hoeheNachRecht, hoechstesHaus } from '@/lib/architekt/projekt/hoehe';
import { empfohleneVariante, gehtNichtAuf, standVon } from '@/lib/architekt/projekt/stand';
import { szenarien } from '@/lib/architekt/projekt/szenarien';
import { kuecheStellen } from '@/lib/architekt/projekt/kueche';
import { raum } from '@/lib/architekt/projekt/raum';
import { schneidet, tuerRechteck } from '@/lib/architekt/projekt/raster';
import { testVariante } from '@/lib/architekt/projekt/__tests__/hilfe';
import type { Befund, Fenster, Tuer } from '@/lib/architekt/projekt/typen';
import { PRUEFFAELLE_GEMESSEN, type Pruefling } from '@/lib/architekt/projekt/__tests__/begehbar-faelle';
import { volumenstudie } from '@/lib/architekt/studie';
import type { Lage, Variante } from '@/lib/architekt/typen';
import { variante } from '@/lib/architekt/volumen';
import { VariantenMitWahl } from './varianten-hilfe';
import lachenFall from '@/lib/architekt/__tests__/faelle/lachen-zuercherstrasse-16.json';

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
Element.prototype.scrollTo ??= () => {};
afterEach(cleanup);

const KURZ: Record<string, keyof typeof FAELLE> = { 'Lindengartenstrasse 6, Kloten': 'lindengarten', 'Neubrunnenstrasse 15, Kloten': 'neubrunnen', 'Dietlikerstrasse 50, Kloten': 'dietliker50', 'Tägernhügel 7, Maur': 'maurHang', 'Kehlhofstrasse 22, Maur': 'maur', 'Alte Winterthurerstrasse 5, Bülach': 'buelach' };
const lageVon = (n: string): Lage => (KURZ[n] ? fall(KURZ[n]).lage : (lachenFall as unknown as { lage: Lage }).lage);
const rund = (n: number) => Math.round(n * 100) / 100;
const punkte = (d: string) => [...d.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map(m => `${rund(+m[1])},${rund(+m[2])}`).sort();

const merk = new Map<string, Pruefling[]>();
const gerechnet = (n: string) => { if (!merk.has(n)) merk.set(n, PRUEFFAELLE_GEMESSEN.find(x => x[0] === n)![1]()); return merk.get(n)!; };

describe.each(PRUEFFAELLE_GEMESSEN.map(x => x[0]))('%s', name => {
  it('dasselbe Haus in jeder Zeichnung, in jeder Variante und Aussenwand', () => {
    const alle = gerechnet(name).filter((x): x is Pruefling & { recht: NonNullable<Pruefling['recht']> } => !!x.recht);
    expect(alle.length).toBeGreaterThan(2);
    const lage = lageVon(name);
    for (const { name: n, v, p, recht } of alle) {
      // Dieselben Körper, nicht nur gleich grosse.
      for (const h of p.haeuser) expect(v.koerper, n).toContain(h.koerper);
      const g = v.ort!.gelaende, wand = p.wand ?? 0.4;
      const lp = render(<Lageplan lage={lage} feld={v.baufeld} koerper={v.koerper} aussen={p.aussen} titel="" situation={{ strassen: [] }} />).container;
      const [x0, , , y1] = lageplanAusschnitt(v.baufeld.grundstueck);
      // Umriss: aus dem Achssystem des Grundrisses ins Landesnetz gerechnet.
      const soll = p.haeuser.map(h => { const { inLandesnetz } = achsen(h.koerper), { laenge: L, tiefe: T } = h.koerper; return ([[0, 0], [L, 0], [L, T], [0, T]] as [number, number][]).map(inLandesnetz).map(q => `${rund(q[0] - x0)},${rund(y1 - q[1])}`).sort().join(' '); });
      const ist = [...lp.querySelectorAll('[data-teil="haus"]')].map(e => punkte((e.getAttribute('d') ?? e.querySelector('path')!.getAttribute('d'))!));
      expect(ist.length, `${n} Häuser im Lageplan`).toBe(v.koerper.length);
      for (const s of soll) expect(ist.some(i => { const a = s.split(' '); return a.every(q => i.some(r => { const [qx, qy] = q.split(',').map(Number), [rx, ry] = r.split(',').map(Number); return Math.hypot(qx - rx, qy - ry) < 0.03; })); }), `${n} Umriss`).toBe(true);
      expect(lp.querySelectorAll('[data-teil="eingang"]').length, `${n} Eingänge`).toBe(p.haeuser.reduce((s, h) => s + eingaengeVon(h).length, 0));
      const koten = [...lp.querySelectorAll('[data-teil="kote-eg"]')].map(e => e.textContent!.replace('EG ', ''));
      expect(koten, n).toEqual(v.koerper.map(k => k.kote!.toFixed(2)));

      const a = render(<Schnitt koerper={v.koerper} projekt={p} lage={lage} grundstueck={v.baufeld.grundstueck} recht={recht} wand={wand} grenze={v.baufeld.grenze} gelaende={g} />).container, text = a.textContent!;
      const bild = ansichten(p.haeuser[0], wand, g, p.haeuser)[0];
      expect(a.querySelector('[data-teil="meereshoehe"]')!.textContent, `${n} ±0.00`).toBe(`= ${v.koerper[0].kote!.toFixed(2)}`);
      expect(bild.koten.find(q => q.text.startsWith('±0.00'))!.text, `${n} ±0.00`).toContain(v.koerper[0].kote!.toFixed(2));
      if (bild.dachform.art === 'sattel') {
        const h0 = p.haeuser[0].koerper, first = Number(/First \+(\d+\.\d\d)/.exec(text)?.[1]);
        // Zusammengebaute Häuser tragen ein Dach: sein First kann über dem Nachbarn liegen, auf der Linie ist er nie höher.
        if (p.haeuser.length === 1 && h0.laenge >= h0.tiefe) expect(first, `${n} First`).toBeCloseTo(bild.dachform.first - bild.eg, 1);
        else expect(first, `${n} First`).toBeLessThanOrEqual(Math.max(...(bild.dachTeile ?? []).flatMap(t => t.punkte.map(q => q[1])), bild.dachform.first) + 0.02);
      } else expect(a.querySelectorAll('[data-teil="dachrand"]').length, `${n} Dachrand`).toBeGreaterThan(1);

      // Koten des Geländes und Masse der Höhe stehen an den Enden des Gebäudes, nie an einer Fuge mitten darin.
      const kx = [...a.querySelectorAll('[data-teil="gelaendekote"] path')].map(e => Number(/^M(-?[\d.]+)/.exec(e.getAttribute('d')!)![1])), waende = [...a.querySelectorAll('rect[data-teil="voll"]')].map(e => [Number(e.getAttribute('x')), Number(e.getAttribute('x')) + Number(e.getAttribute('width'))]);
      for (const x of kx) expect(waende.some(([l, r]) => x + 3 > l + 8 && x + 3 < r - 8), `${n}: Gelände mitten im Haus`).toBe(false);

      // Die Höhe: eine Zahl in Prüfliste, Schnitt und Befund, und an der Fassade des Schnitts nie mehr.
      const punkt = pruefliste({ recht, variante: v, projekt: p }).find(x => x.titel === 'Höhe')!, mass = hoechstesHaus(v.koerper, p, g, recht);
      if (mass) {
        const zahl = /^([\d.]+) von/.exec(punkt.wert)![1];
        expect(a.querySelector('[data-teil="hoehe-mass"]')!.textContent, n).toContain(`${zahl} von`);
        expect(p.befunde.some(b => b.regel === mass.name && b.ist.includes(zahl)), `${n} Befund`).toBe(true);
        const rot = [...a.querySelectorAll('[data-teil="hoehe"]')].some(e => /destructive/.test(e.getAttribute('class') ?? ''));
        if (rot) expect(mass.ok, `${n}: der Schnitt ist rot, die Prüfliste nicht`).toBe(false);
        expect(mass.ok, `${n} ${punkt.wert}`).toBe(true);
      }
      cleanup();
    }
  }, 900000);
});

describe('Empfehlung', () => {
  const f = fall('dietliker50');
  const v = variante(f.lage, f.recht, 'realistisch', { figuren: true }) as Variante;
  const hart: Befund = { regel: 'Probe', hart: true, ok: false, ist: 'verletzt', soll: 'eingehalten', quelle: { art: 'Gesetz', text: 'Probe' } };
  const namen = szenarien(v, f.recht)!;

  it('eine Variante mit harter Verletzung wird nie empfohlen, solange eine ohne da ist', () => {
    const erste = namen.szenarien.find(s => s.id === namen.empfohlen)!;
    // Die Empfehlung bekommt in jeder Aussenwand eine Verletzung: erkannt an ihrem Mix und ihrer Zahl Häuser.
    const e = szenarien(v, f.recht, (x, p) => { if (p.wohnungen.length === erste.wohnungen && p.haeuser.length === erste.projekt.haeuser.length && p.mix.map(m => m.anzahl).join() === erste.projekt.mix.map(m => m.anzahl).join()) p.befunde.push(hart); })!;
    const sauber = e.szenarien.filter(s => !s.rot.length);
    if (sauber.length) { expect(sauber.map(s => s.id)).toContain(e.empfohlen); expect(e.grund).toContain('keine verletzte Regel'); } else expect(e.empfohlen).toBeNull();
    expect(e.szenarien.find(s => s.id === erste.id)!.rot.map(b => b.regel)).toContain('Probe');
  });
  it('verletzt nur eine Aussenwand die Regel, steht das Haus mit einer anderen da', () => {
    const dicke = namen.szenarien[0].fassaden[0].dicke;
    const e = szenarien(v, f.recht, (_, p) => { if (Math.abs((p.wand ?? 0) - dicke) < 1e-9) p.befunde.push(hart); })!;
    expect(e.empfohlen).not.toBeNull();
    for (const s of e.szenarien) expect(s.rot, s.id).toHaveLength(0);
    for (const s of e.szenarien) expect(s.projekt).toBe(s.fassaden[0].projekt);
  });
  it('geht keine Variante auf, ist keine empfohlen, und oben steht der Satz mit der Regel', () => {
    const studie = volumenstudie(f.lage, f.zone, 'ZH', f.zone.gemeinde);
    const e = { studie, projekte: [], szenarien: studie.varianten.map(x => ('grund' in x ? null : szenarien(x, f.recht, (_, p) => { p.befunde.push(hart); }))) };
    expect(e.szenarien[0]!.empfohlen).toBeNull();
    expect(e.szenarien[0]!.grund).toMatch(/^Keine Variante geht auf, keine ist empfohlen/);
    expect(gehtNichtAuf(e)).toMatch(/^Keine Variante geht auf; keine ist empfohlen\..*Probe \(verletzt; verlangt eingehalten\)/);
    expect(standVon(e)!.projekt).toBeTruthy();
    // Geht nur «Maximal» auf, zählt sie statt der realistischen.
    const nur = { ...e, szenarien: studie.varianten.map(x => ('grund' in x ? null : szenarien(x, f.recht, (_, p) => { if (x.art !== 'maximal') p.befunde.push(hart); }))) };
    expect(empfohleneVariante(nur)!.art).toBe('maximal');
    expect(gehtNichtAuf(nur)).toBeNull();
  });
  it('die Wahl aus der Adresse: Variante und Aussenwand, eine unbekannte fällt auf die Empfehlung', () => {
    const studie = volumenstudie(f.lage, f.zone, 'ZH', f.zone.gemeinde);
    const e = { studie, projekte: [], szenarien: studie.varianten.map(x => ('grund' in x ? null : szenarien(x, f.recht))) };
    const s = e.szenarien[0]!, letzte = s.szenarien[s.szenarien.length - 1], wand = letzte.fassaden[1];
    const st = standVon(e, `realistisch.${letzte.id}.${wand.art}`)!;
    expect(st.projekt).toBe(wand.projekt);
    expect(st.variante).toBe(wand.variante);
    expect(standVon(e, 'gibtesnicht.x.y')!.szenario!.id).toBe(s.empfohlen);
  });
});

describe('Höhe nach Recht', () => {
  // Ein Haus von 20 × 12 m mit zwei Geschossen, das Gelände fällt mit 10 % nach Süden (Ebene durch die Mitte).
  const v = testVariante(20, 12, 2), k = { ...v.koerper[0], gelaendeUeberEg: 0 };
  const g = { fall: -Math.PI / 2, neigung: 0.1 } as NonNullable<NonNullable<Variante['ort']>['gelaende']>;
  const hoehe = { wert: 7, name: 'Fassadenhöhe' as const, herkunft: { art: 'amtlich' as const, quelle: 'Probe' } };
  it('ab dem gewachsenen Gelände an der tiefsten Stelle: 6.00 + 0.60 m Gefälle, dazu Dachrand oder Dachfläche', () => {
    expect(hoeheNachRecht(k, null, g, { hoehe, fassung: 'neu' })).toMatchObject({ ist: expect.closeTo(6.9, 6), ok: true, bis: 'zum Dachrand', wo: expect.stringMatching(/^im S/) });
    expect(hoeheNachRecht(k, null, g, { hoehe: { ...hoehe, name: 'Gebäudehöhe', wert: 6.7 }, fassung: 'alt' })).toMatchObject({ ist: expect.closeTo(6.8, 6), ok: false, bis: 'zur Dachfläche' });
  });
  it('eben: Geschosse und Dachrand; unter dem Schrägdach bis zur Traufe', () => {
    const haus = { name: 'Haus', grundrisse: [], gestalt: { dach: 'sattel', neigung: 30 } } as unknown as Parameters<typeof hoeheNachRecht>[1];
    expect(hoeheNachRecht(k, null, null, { hoehe, fassung: 'neu' })!.ist).toBeCloseTo(6.3, 6);
    expect(hoeheNachRecht(k, haus, null, { hoehe, fassung: 'neu' })).toMatchObject({ ist: expect.closeTo(6.4, 6), bis: 'zur Traufe' });
  });
});

it('die Küchenzeile endet nie an einer Tür der Wand, auf die sie zuläuft (nachgestellt, Uster 25. Dezember)', () => {
  const fenster = (a: [number, number], b: [number, number], seite: Fenster['seite'], flaeche: number, mehr = {}) => ({ a, b, seite, flaeche, ...mehr }) as Fenster;
  const wek = raum('wohnen', 'Wohnen/Essen/Küche', [{ x0: 2.59, x1: 7.37, y0: 4.59, y1: 9.33 }, { x0: 0.47, x1: 2.59, y0: 4.59, y1: 6.81 }], 'HNF');
  wek.fenster = [fenster([4.48, 9.33], [5.48, 9.33], 'vorn', 2.5), fenster([2.47, 7.41], [2.47, 8.85], 'loggia', 3.6, { tuer: true, zu: 'anfang' }), fenster([0.47, 5.0], [0.47, 6.4], 'anfang', 3.5), fenster([0.77, 6.93], [2.17, 6.93], 'loggia', 3.5, { tuer: true, zu: 'vorn' })];
  const bad = raum('bad', 'Bad', [{ x0: 5.17, x1: 7.37, y0: 1.97, y1: 4.47 }], 'NNF'), zimmer = raum('zimmer', 'Zimmer', [{ x0: 7.62, x1: 13.02, y0: 5.98, y1: 9.33 }], 'HNF');
  const tueren: Tuer[] = [{ achse: 'x', bei: 6.72, wand: [4.47, 4.59], breite: 0.8, auf: -1 }, { achse: 'x', bei: 4.1, wand: [4.47, 4.59], breite: 0.8, auf: -1 }, { achse: 'y', bei: 8.33, wand: [7.37, 7.62], breite: 0.8, auf: 1 }, { achse: 'y', bei: 5.16, wand: [7.37, 7.62], breite: 0.9, auf: -1 }];
  expect(kuecheStellen(wek, [wek, bad, zimmer], tueren, 3.5)).toBe(true);
  for (const z of wek.kuecheZeilen!) for (const t of tueren) expect(schneidet(z.r, tuerRechteck(t), 0.1), JSON.stringify(z)).toBe(false);
});

it('Lachen (SZ): unter keinem Grundriss steht ein Zürcher Paragraf', () => {
  // Die Quelle steht im breiten Grundriss; jsdom misst sonst 0.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ width: 900, height: 600, x: 0, y: 0, top: 0, left: 0, right: 900, bottom: 600, toJSON: () => ({}) });
  const v = gerechnet('Parzelle 151, Lachen').find(x => !x.recht)!.v;
  const e = szenarien(v, { zone: 'W2', kuerzel: 'W2', kanton: 'SZ' })!;
  const { container } = render(<MemoryRouter><VariantenMitWahl ergebnis={e} kanton="SZ" /></MemoryRouter>);
  const plan = container.querySelector('svg[aria-label^="Grundriss"]')!.closest('div,figure')!;
  expect(container.textContent).toContain('Mindestmass SZ nicht eingelesen, Annahme');
  expect(plan.textContent).not.toMatch(/PBG ZH|§ 304/);
  expect(container.textContent).not.toMatch(/PBG ZH § 304/);
  vi.restoreAllMocks();
}, 600_000);
