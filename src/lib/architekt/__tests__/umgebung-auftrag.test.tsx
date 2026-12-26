/**
 * Die gemessenen Nachbarn kommen bis zum Projekt (24. Dezember, Prüfbericht: «Im Code übergibt keine Stelle ausser den
 * Tests die Hausform an das Projekt»). Gerechnet wird, was die Seite rechnen lässt: `auftragRechnen` mit der Umgebung
 * aus `umgebungAus`. Maur mit den Nachbarn von Maur (umgebung/maur.json, am 24. Dezember 2026 gemessen).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { auftragRechnen } from '@/components/architekt/plan';
import { umgebungAus } from '@/components/architekt/umgebung-am-ort';
import { achseDurch, daecherImSchnitt, hausZu } from '@/components/architekt/schnitt-daten';
import { Schnitt } from '@/components/architekt/Schnitt';
import { enthaelt } from '@/lib/architekt/geometrie';
import { dachmodell } from '@/lib/architekt/projekt/dach';
import { ansichten } from '@/lib/architekt/projekt/ansicht';
import { dachSchnitt } from '@/lib/architekt/projekt/schnitt-b';
import { fassadenschnitt, schraegVon } from '@/lib/architekt/projekt/fassadenschnitt';
import { WANDAUFBAUTEN } from '@/lib/architekt/projekt/wand';
import { hausformAusUmgebung } from '@/lib/architekt/projekt/hausform';
import { geschosseText } from '@/lib/bericht/geschosse';
import { dachflaechen } from '@/lib/bericht/energie';
import type { Bauprojekt } from '@/lib/architekt/projekt/typen';
import type { Variante } from '@/lib/architekt/typen';
import type { UmgebungRoh } from '../umgebung';
import { fall } from './faelle';

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;

const roh = (n: string) => JSON.parse(readFileSync(join(__dirname, 'umgebung', `${n}.json`), 'utf8')) as UmgebungRoh;
const rechnen = (name: 'lindengarten' | 'maurHang', ort: string) => {
  const f = fall(name), u = umgebungAus({ gebaeude: roh(ort).gebaeude, stand: 'Test', kacheln: 9 }, f.lage);
  const e = auftragRechnen({ lage: f.lage, zone: f.zone, dazu: [], umgebung: u });
  if (e.fehler !== null) throw new Error(e.fehler);
  const i = e.studie.varianten.findIndex(v => v.art === 'realistisch');
  return { f, u, e, v: e.studie.varianten[i] as Variante, p: e.projekte[i] as Bauprojekt, sz: e.szenarien[i]! };
};
const kloten = rechnen('lindengarten', 'kloten'), maur = rechnen('maurHang', 'maur');

describe('Umgebung bis zum Projekt', () => {
  it('Nachbarn ohne die Häuser auf der eigenen Parzelle', () => {
    const eigene = roh('kloten').gebaeude.filter(g => enthaelt(kloten.f.lage.parzelle.umriss, g.mitte)).length;
    expect(eigene).toBeGreaterThan(0);
    expect(kloten.u.hauptbauten + kloten.u.nebenbauten).toBe(roh('kloten').gebaeude.length - eigene);
  });
  it.each([['Kloten', kloten, 30], ['Maur', maur, 25]] as const)('%s: Satteldach der Nachbarn in Projekt und jeder Variante, nirgends mehr Attika', (_, r, neigung) => {
    for (const p of [r.p, ...r.sz.szenarien.map(s => s.projekt)]) for (const h of p.haeuser) expect(h.gestalt).toMatchObject({ dach: 'sattel', neigung });
    expect(r.v.koerper[0].schraegdach).toMatchObject({ art: 'sattel', neigung });
    expect(`${r.v.satz} ${r.v.pruefen.join(' ')} ${geschosseText(r.v.koerper)}`).not.toMatch(/Attika/);
  });
  it('Maur: die Zahl der Nachbarn im Satz ist die von Maur, nicht die von Kloten', () => {
    expect(maur.e.hausform.satz).toMatch(/Dach wie (6|7) von (7|8) Nachbarn/);
    expect(maur.p.haeuser[0].gestalt!.grund).not.toMatch(/Villa|Terrassen/);
    expect(maur.e.hausform.satz).not.toBe(kloten.e.hausform.satz);
  });
  it('nicht gemessen: Flachdach mit Attika, und die Hausform sagt es; zu wenige Nachbarn nennt sie anders', () => {
    const f = fall('lindengarten'), e = auftragRechnen({ lage: f.lage, zone: f.zone, dazu: [], umgebung: null });
    expect(e.hausform!.gemessen).toBeFalsy();
    expect(e.hausform!.satz).toBe('Flachdach mit Attika: die Dächer der Nachbarn sind nicht gemessen.');
    expect((e.projekte[0] as Bauprojekt).haeuser[0].gestalt!.dach).toBe('flach');
    expect(hausformAusUmgebung({ ...kloten.u, hauptbauten: 2 }).satz).toMatch(/im Umkreis von 80 m stehen nur 2 Häuser/);
  });
});

describe('Schnitt A–A: dasselbe Dach wie Ansicht und Rechnung', () => {
  it.each([['Kloten', kloten], ['Maur', maur]] as const)('%s: Traufe und First wie Dachmodell, Giebelansicht und Schnitt im Planset', (_, { v, p }) => {
    const h = hausZu(p, v.koerper[0])!.haus, d = daecherImSchnitt(achseDurch(v.koerper[0]), v.koerper, p, () => 0, p.wand ?? 0.4)[0];
    const m = dachmodell(p, p.wand ?? 0.4).fluegel[0], sd = dachSchnitt(h)!;
    const eg = h.koerper.geschosse.find(g => g.name === 'Erdgeschoss')!.von;
    expect(d.first).toBeCloseTo(m.first, 2);
    expect(d.traufe[0]).toBeCloseTo(m.traufe, 2);
    expect(d.traufe[1]).toBeCloseTo(m.traufe, 2);
    expect(sd.first + eg).toBeCloseTo(m.first, 2);
    const a = ansichten(h, p.wand ?? 0.4, v.ort?.gelaende ?? null, p.haeuser)[0];
    expect(a.dachform.art === 'sattel' && a.dachform.first).toBeCloseTo(m.first - eg, 1);
    // Vorstand 0.40 m an beiden Traufen.
    expect(d.von - d.oben[0].t).toBeCloseTo(0.4, 1);
    expect(d.oben[d.oben.length - 1].t - d.bis).toBeCloseTo(0.4, 1);
  });
  it('die Zeichnung zeigt Dachfläche und Kniestock, kein Attika und keinen Rücksprung', () => {
    const { v, p, f } = kloten;
    const { container } = render(<Schnitt koerper={v.koerper} projekt={p} lage={f.lage} grundstueck={v.baufeld.grundstueck} recht={f.recht} wand={0.4} gelaende={v.ort?.gelaende} />);
    // Beide Dachseiten, und die Aussenwand darunter bis unter das Dach.
    expect(container.querySelectorAll('[data-teil="dachflaeche"]').length).toBeGreaterThanOrEqual(2);
    expect(container.querySelectorAll('[data-teil="wand"][data-geschoss="DG"][data-tragend="ja"]').length).toBeGreaterThanOrEqual(2);
    expect(container.querySelector('[data-teil="attika"], [data-teil="dachprofil"]')).toBeNull();
    expect(container.textContent).toMatch(/Satteldach 30°/);
    expect(container.textContent).not.toMatch(/Attika/);
  });
  it('tiefer als lang: der First liegt in der Schnittebene, das Dach ist im Schnitt waagrecht', () => {
    const h = kloten.p.haeuser[0], k = { ...h.koerper, laenge: h.koerper.tiefe, tiefe: h.koerper.laenge };
    const sd = dachSchnitt({ ...h, koerper: k, dachraum: undefined, gestalt: { ...h.gestalt!, firstQuer: true } })!;
    expect(new Set(sd.band.slice(0, 2).map(q => q[1])).size).toBe(1);
    expect(sd.first).toBeCloseTo(sd.traufe + Math.tan(Math.PI / 6) * k.laenge / 2, 6);
  });
  it('Fassadenschnitt und Energie rechnen mit dem Schrägdach', () => {
    const f = fassadenschnitt(WANDAUFBAUTEN.putz, 3, { geschosse: 4, attika: true, schraeg: schraegVon(kloten.p.haeuser[0]) });
    expect(f.aufbauten.map(a => a.titel)).toContain('Schrägdach, hinterlüftet');
    expect(f.koten.map(k => k.text).join()).toMatch(/Traufe \+12\.6/);
    expect(f.koten.map(k => k.text).join()).not.toMatch(/Attika|Dachrand/);
    const k = kloten.v.koerper[0], e = dachflaechen(kloten.v);
    expect(e.dach).toBeCloseTo((k.laenge * k.tiefe) / 2 / Math.cos(Math.PI / 6), 3);
    expect(e.terrasse).toBe(0);
  });
});
