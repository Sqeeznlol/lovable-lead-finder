/**
 * Abnahme der Stadt Zürich vom 25. Dezember 2026, fünfte Runde: Wohnungen ohne Bad, Bäder ohne WC, eine Wohnungstreppe, die nirgends
 * ankommt, ein Laden als Wohnfläche, eine Schrift im Dach und der Nordpfeil über der Schrift. Gemessen wird am gezeichneten Bild und an
 * den Umrissen der Räume, nie mit den Rechnungen, die sie setzen.
 */
import { readFileSync } from 'node:fs';
import { fireEvent, render, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { auftragRechnen, type Ergebnis } from '@/components/architekt/plan';
import { ZeilenGrundriss, ZeilenHaus, ZeilenSchnitt } from '@/components/architekt/ZeilenHaus';
import { FAELLE_ABNAHME, FAELLE_ECKE, FAELLE_OHNE_ZIFFER, FAELLE_RECHNUNG } from '@/lib/architekt/__tests__/faelle';
import { flaecheMass, gemeinsam, mitAbstand, type Punkt } from '@/lib/architekt/geometrie';
import type { Lage, Variante } from '@/lib/architekt/typen';
import * as zeile from '@/lib/architekt/projekt/zeile';
import type { ZeilenProjekt, ZGeschoss } from '@/lib/architekt/projekt/zeile';
import { abschliessen, type ZRaum, type ZTuer } from '@/lib/architekt/projekt/zeile-plan';
import { stiegeMasse, stiegeRing, type ZStiege } from '@/lib/architekt/projekt/zeile-stiege';
import { berichtModell } from '@/lib/bericht';
import { eingabeAusStudie } from '@/lib/bericht/eingabe';
import { regelnAusZh } from '@/lib/machbarkeit-daten';

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
Element.prototype.scrollTo ??= () => {};

const DATEI = { ...FAELLE_OHNE_ZIFFER, ...FAELLE_RECHNUNG, ...FAELLE_ECKE, ...FAELLE_ABNAHME };
type Fall = keyof typeof DATEI;
type Art = Variante['art'];
const lesen = (n: Fall) => { const f = JSON.parse(readFileSync(`src/lib/architekt/__tests__/faelle/${DATEI[n]}.json`, 'utf8')) as { zone: Record<string, unknown>; lage: Lage }; return { lage: f.lage, zone: regelnAusZh(f.zone) }; };
const merk = new Map<string, { e: Ergebnis; v: Variante; p: ZeilenProjekt }>();
function haus(n: Fall, art: Art) {
  const k = `${n}|${art}`;
  if (!merk.has(k)) {
    const f = lesen(n), e = auftragRechnen({ ...f, dazu: [], nur: art, ohneSzenarien: true }), i = e.studie!.varianten.findIndex(x => x.art === art), z = e.zeilen[i];
    if (!z || !('kerne' in z)) throw new Error(`${k}: kein Grundriss`);
    merk.set(k, { e, v: e.studie!.varianten[i] as Variante, p: z });
  }
  return merk.get(k)!;
}
const HAEUSER: [Fall, Art][] = [['q19', 'realistisch'], ['q21', 'zustimmung'], ['q03', 'maximal'], ['q17', 'realistisch'], ['q24', 'zustimmung'], ['q16', 'maximal'], ['q06', 'realistisch'], ['q13', 'maximal'], ['q02', 'zustimmung']];
/** Mit einem Laden im Erdgeschoss. */
const MIT_LADEN: [Fall, Art][] = [['q16', 'maximal'], ['q24', 'zustimmung'], ['q02', 'zustimmung']];

const mass = (r: Punkt[]) => flaecheMass([[r]]), drin = (r: Punkt[], p: Punkt) => { let d = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < ((r[j][0] - r[i][0]) * (p[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) d = !d; return d; };
const beide = (a: Punkt[], b: Punkt[]) => flaecheMass(gemeinsam([[a]], [[b]]));
const zahlen = (s: string) => [...s.matchAll(/-?\d+(?:\.\d+)?/g)].map(x => Number(x[0]));
const eckenVon = (d: string): Punkt[] => { const z = zahlen(d); return z.filter((_, i) => i % 2 === 0).map((x, i) => [x, z[2 * i + 1]] as Punkt); };
/** Der gezeichnete Grundriss in Metern des Bilds: Räume, Apparate und Türen, wie sie dastehen. */
function bild(p: ZeilenProjekt, g: ZGeschoss) {
  const { container, unmount } = render(<ZeilenGrundriss p={p} g={g} breite={900} />);
  const rect = [...container.querySelectorAll('svg > g > rect')].find(r => r.getAttribute('height') === '3')!, k = Number(rect.getAttribute('width')) / Number(/^(\d+) m$/.exec(rect.parentElement!.querySelector('text')!.textContent!)![1]);
  const m = (r: Punkt[]) => r.map(([x, y]) => [x / k, y / k] as Punkt), pfade = (w: string) => [...container.querySelectorAll(w)];
  const raeume = pfade('[data-raum]').map(e => ({ art: e.getAttribute('data-raum')!, r: m(eckenVon(e.getAttribute('d')!)) }));
  const apparate = pfade('[data-moebel]').map(e => ({ art: e.getAttribute('data-moebel')!, r: m(eckenVon(e.getAttribute('d')!)) }));
  // Eine Tür: die Öffnung in der Wand, und wo sie ein Blatt hat, dessen Viertelkreis.
  const tueren = pfade('[data-teil="tuer"]').map(e => {
    const oeffnung = m(eckenVon(e.querySelector('path')!.getAttribute('d')!)), l = e.querySelector('line');
    if (!l) return { oeffnung, fluegel: null };
    const [x1, y1, x2, y2] = ['x1', 'y1', 'x2', 'y2'].map(a => Number(l.getAttribute(a)) / k), bogen = eckenVon(e.querySelectorAll('path')[1].getAttribute('d')!.replace(/A[^Z]*?0 0 [01] /, 'L')).map(q => [q[0] / k, q[1] / k] as Punkt), z = bogen[bogen.length - 1];
    const a0 = Math.atan2(y2 - y1, x2 - x1), a1 = Math.atan2(z[1] - y1, z[0] - x1), d = Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0)), r = Math.hypot(x2 - x1, y2 - y1);
    return { oeffnung, fluegel: [[x1, y1] as Punkt, ...Array.from({ length: 9 }, (_, i): Punkt => [x1 + r * Math.cos(a0 + (d * i) / 8), y1 + r * Math.sin(a0 + (d * i) / 8)])] };
  });
  unmount();
  return { raeume, apparate, tueren };
}
const mitte = (r: Punkt[]): Punkt => [(r[0][0] + r[2][0]) / 2, (r[0][1] + r[2][1]) / 2];

// Jedes Haus für sich: eine Rechnung von über einer Minute am Stück bricht vitest die Verbindung ab.
describe('Prüfhäuser', () => { it.each(HAEUSER)('%s, %s: hat einen Grundriss ohne harte Verletzung', (n, art) => { expect(haus(n, art).p.befunde.filter(b => b.hart && !b.ok)).toEqual([]); }, 240_000); });

describe('Bad', () => {
  it('jede Wohnung hat gezeichnet WC, Lavabo und Dusche oder Wanne in einem Raum, keines vor einer Tür oder in ihrem Flügel, jedes mit 0.55 m Platz davor', () => {
    let wohnungen = 0;
    for (const [n, art] of HAEUSER) for (const g of haus(n, art).p.geschosse.filter(x => !x.galerie && x.wohnungen.length)) {
      const b = bild(haus(n, art).p, g), fest = g.raeume.filter(r => r.art !== 'entree' && r.art !== 'treppe'), wo = `${n} ${art} ${g.kurz}`;
      expect(b.raeume.length, wo).toBe(fest.length);
      const nass = b.raeume.map((x, i) => ({ ...x, whg: fest[i].whg, da: b.apparate.filter(a => ['wc', 'lavabo', 'dusche', 'wanne'].includes(a.art) && drin(x.r, mitte(a.r))) }));
      g.wohnungen.forEach((_, w) => {
        wohnungen++;
        const ganz = nass.filter(x => x.whg === w && ['wc', 'lavabo'].every(a => x.da.some(y => y.art === a)) && x.da.some(y => y.art === 'dusche' || y.art === 'wanne'));
        expect(ganz.length, `${wo}, Wohnung ${w + 1}: ${nass.filter(x => x.whg === w && x.da.length).map(x => x.da.map(y => y.art))}`).toBeGreaterThan(0);
      });
      for (const x of nass) for (const a of x.da) {
        const s = `${wo} ${a.art}`;
        expect(mass(a.r) - beide(a.r, x.r), `${s} über einer Wand`).toBeLessThan(0.02);
        for (const t of b.tueren) { expect(beide(a.r, t.oeffnung), `${s} vor einer Tür`).toBeLessThan(0.01); if (t.fluegel) expect(beide(a.r, t.fluegel), `${s} im Türflügel`).toBeLessThan(0.02); }
        for (const y of x.da) if (y !== a) expect(beide(a.r, y.r), `${s} über ${y.art}`).toBeLessThan(0.01);
        // Vor einer der vier Seiten liegt ein Streifen von 0.55 m Tiefe frei: im Raum, ohne anderen Apparat.
        const seiten = a.r.map((p, i): Punkt[] => { const q = a.r[(i + 1) % 4], m = mitte(a.r), l = Math.hypot(q[0] - p[0], q[1] - p[1]), n: Punkt = [(q[1] - p[1]) / l, -(q[0] - p[0]) / l], z = (n[0] * (p[0] - m[0]) + n[1] * (p[1] - m[1]) > 0 ? 1 : -1) * 0.55; return [p, q, [q[0] + n[0] * z, q[1] + n[1] * z], [p[0] + n[0] * z, p[1] + n[1] * z]]; });
        expect(seiten.some(v => beide(v, x.r) > 0.96 * mass(v) && x.da.every(y => y === a || beide(v, y.r) < 0.015)), `${s} ohne Platz davor`).toBe(true);
      }
    }
    expect(wohnungen).toBeGreaterThan(80);
  }, 400_000);
  it('das einzige Bad fällt nie weg, auch wenn keine Tür hineinpasst: dann hält der Grundriss die Regeln nicht', () => {
    const R = (x0: number, y0: number, x1: number, y1: number): Punkt[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    const raum = (art: ZRaum['art'], umriss: Punkt[]): ZRaum => ({ art, name: art, umriss, m2: mass(umriss), flaechenart: 'NNF', whg: 0 });
    // Ein Splitter von 0.3 m² neben der Diele: 0.3 m breit, für keine Tür breit genug.
    const raeume = [raum('diele', R(0, 0, 3, 1.5)), raum('zimmer', R(0, 1.62, 3.42, 5)), raum('bad', R(3.12, 0, 3.42, 1.5))];
    abschliessen(R(0, 0, 3.42, 5), raeume, [], null);
    expect(raeume.filter(r => r.art === 'bad').length).toBe(1);
    const zwei = [raum('diele', R(0, 0, 3, 1.5)), raum('zimmer', R(-2, 1.62, 3.42, 5)), raum('bad', R(3.12, 0, 3.42, 1.5)), raum('bad', R(-2, 0, -0.12, 1.5))];
    abschliessen(R(-2, 0, 3.42, 5), zwei, [], null);
    expect(zwei.filter(r => r.art === 'bad').length).toBe(1);
  });
  it('kein Bad mit WC ist ein harter Befund', () => {
    for (const [n, art] of HAEUSER) expect(haus(n, art).p.befunde.find(b => b.regel === 'Bad in jeder Wohnung'), `${n} ${art}`).toMatchObject({ hart: true, ok: true });
  }, 400_000);
});

describe('Wohnungstreppe', () => {
  const gleich = (a: Punkt[], b: Punkt[]) => beide(a, b) / Math.max(mass(a), mass(b));
  it('an allen Prüfhäusern: jede kommt oben an derselben Stelle in derselben Wohnung an, unter jeder Öffnung liegt eine', () => {
    let treppen = 0;
    for (const [n, art] of HAEUSER) { const gs = haus(n, art).p.geschosse; gs.forEach((g, i) => g.raeume.filter(r => r.art === 'treppe').forEach(t => {
      treppen++;
      const da = (g.galerie ? gs[i - 1] : gs[i + 1])?.raeume.filter(r => r.art === 'treppe' && r.whg === t.whg) ?? [];
      // Zwischen Wänden gehört unten der Platz vor der ersten Stufe dazu: 0.9 m auf 0.95 m.
      expect(da.some(o => beide(o.umriss, t.umriss) > 0.97 * Math.min(mass(o.umriss), mass(t.umriss)) && Math.abs(mass(o.umriss) - mass(t.umriss)) < 0.9), `${n} ${art} ${g.kurz}`).toBe(true);
    })); }
    expect(treppen).toBeGreaterThanOrEqual(8);
  }, 400_000);
  it('teilt sich das Geschoss darüber nicht, bleibt unten nur die Treppe, die ankommt, und die andere Wohnung bekommt ihre Fläche zurück', () => {
    // Zwei Wohnungen, die Treppen 0.5 m auseinander an der Trennwand; oben liegt Glas nur an einer Seite.
    const R = (x0: number, y0: number, x1: number, y1: number): Punkt[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], M = stiegeMasse(2.7, 1);
    const treppe = (x: number, whg: number): ZRaum => { const s: ZStiege = { ...M, fuss: [x, 1.5], auf: [0, 1] }, u = stiegeRing(s); return { art: 'treppe', name: 'Treppe', umriss: u, m2: mass(u), flaechenart: 'VF', whg, stiege: s }; };
    const t0 = treppe(4.2, 0), t1 = treppe(5.65, 1), wohnen = (x0: number, x1: number, whg: number, t: ZRaum): ZRaum => ({ art: 'wohnen', name: 'Wohnen', umriss: R(x0, 0, x1, 7), m2: (x1 - x0) * 7 - t.m2, flaechenart: 'HNF', whg });
    const a = wohnen(0, 4.8, 0, t0), b = wohnen(5.05, 10, 1, t1), unten = { raeume: [a, b, t0, t1], tueren: [] as ZTuer[], wohnungen: [{ zimmer: 1.5, hnf: a.m2 }, { zimmer: 1.5, hnf: b.m2 }], hnf: a.m2 + b.m2 };
    const achsen = [3.3, 3.35, 3.4].map(x => ({ p: [x, 0] as Punkt, d: [1, 0] as Punkt, n: [0, -1] as Punkt, m2: 2.1, halb: 0.7 })), vorher = unten.hnf;
    const oben = zeile.galerieSetzen(unten, { ring: R(2.5, 0, 8, 6.8) }, achsen, true, [R(0, 0, 10, 7)], null), da = oben.raeume.filter(r => r.art === 'treppe'), hier = unten.raeume.filter(r => r.art === 'treppe');
    expect(da.length).toBe(1);
    expect(hier.length).toBe(1);
    expect(hier[0].whg).toBe(da[0].whg);
    expect(gleich(hier[0].umriss, da[0].umriss)).toBeGreaterThan(0.97);
    const weg = hier[0] === t0 ? { r: b, t: t1, w: 1 } : { r: a, t: t0, w: 0 };
    expect(unten.raeume.find(r => r.art === 'wohnen' && r.whg === weg.w)!.m2).toBeCloseTo(mass(weg.r.umriss), 3);
    expect(unten.hnf - vorher).toBeCloseTo(weg.t.m2, 3);
    expect(unten.wohnungen.reduce((s, w) => s + w.hnf, 0)).toBeCloseTo(unten.hnf, 3);
  });
  it('ein Grundriss mit einer Treppe unter der Decke hält die Regeln nicht', () => {
    const { p } = haus('q06', 'realistisch');
    expect(zeile.treppenPruefen(p.geschosse)).toEqual([]);
    const ohne = p.geschosse.map(g => (g.galerie ? { ...g, raeume: g.raeume.filter((r, i, alle) => r.art !== 'treppe' || alle.findIndex(x => x.art === 'treppe') === i) } : g)), zwei = p.geschosse.at(-1)!.raeume.filter(r => r.art === 'treppe').length;
    expect(zeile.treppenPruefen(ohne).length).toBe(zwei - 1);
    expect(p.befunde.find(b => b.regel === 'Jede Wohnungstreppe kommt oben an')).toMatchObject({ hart: true, ok: true });
  }, 240_000);
});

const m2 = (n: number) => Math.round(n).toLocaleString('de-CH');
/** Aus den Räumen gezählt: die Wohnungen und der Laden. */
const summen = (p: ZeilenProjekt) => { const rs = p.geschosse.flatMap(g => g.raeume).filter(r => r.flaechenart === 'HNF'); return { wohnen: rs.filter(r => r.art !== 'laden').reduce((s, r) => s + r.m2, 0), laden: rs.filter(r => r.art === 'laden').reduce((s, r) => s + r.m2, 0) }; };
const seite = vi.hoisted(() => ({ ergebnis: null as unknown, lage: null as unknown, zone: null as unknown }));
vi.mock('@/lib/architekt/studie-daten', async o => ({ ...(await o<object>()), grundlageLaden: async () => ({ lage: seite.lage, zone: seite.zone, zonen: [] }) }));
vi.mock('@/components/architekt/umgebung-am-ort', async o => ({ ...(await o<object>()), useUmgebung: () => ({ laedt: false, umgebung: null, gebaeude: null, ausfall: null, stand: 0, nochmals: () => undefined }) }));
vi.mock('@/lib/preis-herleitung', async o => ({ ...(await o<object>()), reihenLaden: async () => null }));
vi.mock('@/components/architekt/rechnen', () => ({ studieRechnen: (_: unknown, fertig: (e: unknown) => void) => { fertig(seite.ergebnis); return () => undefined; } }));
describe('Laden oder Büro ist keine Wohnfläche', () => {
  it('im Bauprojekt steht er neben den Wohnungen, im Plan mit seiner Fläche', () => {
    let laeden = 0;
    for (const [n, art] of MIT_LADEN) {
      const { p } = haus(n, art), s = summen(p);
      if (s.laden < 1) continue;
      laeden++;
      const { container, unmount } = render(<ZeilenHaus projekt={p} titel="Probe" />), satz = [...container.querySelectorAll('p')].find(x => /Hauptnutzfläche nach SIA 416/.test(x.textContent!))!.textContent!;
      expect(satz, n).toContain(`mit ${m2(s.wohnen)} m² Hauptnutzfläche`);
      expect(satz, n).toContain(`${m2(s.laden)} m² Laden oder Büro`);
      expect(p.wohnungen.reduce((x, w) => x + w.hnf, 0)).toBeCloseTo(s.wohnen, 0);
      unmount();
      const eg = p.geschosse[0], plan = render(<ZeilenGrundriss p={p} g={eg} breite={900} />);
      for (const r of eg.raeume.filter(x => x.art === 'laden')) expect([...plan.container.querySelectorAll('g')].some(t => t.children.length === 2 && t.textContent === `Laden oder Büro${r.m2.toLocaleString('de-CH', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} m²`), `${n} Plan`).toBe(true);
      plan.unmount();
    }
    expect(laeden).toBeGreaterThanOrEqual(2);
  }, 400_000);
  it('der Bericht nennt in Kernsatz und Kennzahl die Wohnungen und den Laden getrennt', () => {
    const [n, art] = MIT_LADEN[0], { e, p, v } = haus(n, art), f = lesen(n), s = summen(p), x = eingabeAusStudie({ studie: e.studie!, variante: v, zone: f.zone, reihen: null });
    const b = berichtModell({ wahl: art, studie: e.studie!, projekte: e.projekte, szenarien: e.szenarien, zeilen: e.zeilen, eingabe: x.eingabe, luecken: x.luecken, kalkulation: null, datum: new Date(2026, 11, 25) });
    expect(s.laden).toBeGreaterThan(1);
    expect(b.kernsatz).toContain(`${m2(s.wohnen)} m² Hauptnutzfläche in Wohnungen und ${m2(s.laden)} m² Laden oder Büro`);
    expect(b.kennzahlen.find(k => k.titel === 'Hauptnutzfläche')!.wert).toBeCloseTo(s.wohnen, 1);
  }, 240_000);
  it('Titel und Tafel der Seite ebenso, und die «Summe der gezeichneten Wohnungen» ist sie', async () => {
    const [n, art] = MIT_LADEN[0], { e, p, v } = haus(n, art), s = summen(p);
    Object.assign(seite, { ergebnis: e, ...lesen(n) });
    const { Studie } = await import('@/components/architekt/Studie');
    const { container, unmount } = render(<MemoryRouter><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Studie wert="2682500,1249500" onZurueck={() => undefined} /></QueryClientProvider></MemoryRouter>);
    await waitFor(() => expect(container.textContent).toMatch(/Was die Form bestimmt/), { timeout: 60_000 });
    const knopf = [...container.querySelectorAll('button')].find(x => x.textContent === v.titel); if (knopf) fireEvent.click(knopf);
    await waitFor(() => expect(container.querySelector('h1, h2')!.textContent).toContain(`${m2(s.wohnen)} m² Hauptnutzfläche in Wohnungen und ${m2(s.laden)} m² Laden oder Büro`));
    const zeileVon = (t: string) => [...container.querySelectorAll('dl > div')].find(x => x.querySelector('dt')?.textContent?.startsWith(t))?.textContent ?? '';
    expect(zeileVon('Hauptnutzfläche der Wohnungen')).toMatch(new RegExp(`${m2(s.wohnen)} m².*Summe der gezeichneten Wohnungen`));
    expect(zeileVon('Laden oder Büro im Erdgeschoss')).toContain(`${m2(s.laden)} m²`);
    unmount();
  }, 400_000);
});

describe('Zimmer', () => {
  it('in jedem hat ein Kreis von 2.00 m Platz', () => {
    for (const [n, art] of HAEUSER) for (const g of haus(n, art).p.geschosse) for (const r of g.raeume.filter(x => x.art === 'zimmer')) expect(mitAbstand([[r.umriss]], r.umriss.map((a, i) => ({ a, b: r.umriss[(i + 1) % r.umriss.length], abstand: 0.98 }))).length, `${n} ${art} ${g.kurz} ${r.m2.toFixed(1)} m²`).toBeGreaterThan(0);
    for (const [n, art] of HAEUSER) expect(haus(n, art).p.befunde.find(b => b.regel === 'Zimmer ab 2.00 m Breite')).toMatchObject({ hart: true, ok: true });
  }, 400_000);
});

describe('Schrift', () => {
  it('im Schnitt B–B liegt kein Raumname im gezeichneten Dach', () => {
    // Dazu dieselben Häuser mit einem 1.2 m tieferen Dach: der Schnitt trifft im Dachgeschoss nur die niedrige Schräge.
    const tiefer = (p: ZeilenProjekt): ZeilenProjekt => ({ ...p, dach: p.dach && { ...p.dach, traufe: p.dach.traufe - 1.2, oben: p.dach.oben - 1.2 } });
    for (const [n, art, p] of HAEUSER.flatMap(([n, art]) => [haus(n, art).p, tiefer(haus(n, art).p)].map(p => [n, art, p] as const))) {
      const { container, unmount } = render(<ZeilenSchnitt p={p} />), dach = container.querySelector('[data-teil="dach"]');
      if (dach) { const d = eckenVon(dach.getAttribute('d')!); for (const t of container.querySelectorAll('svg > text:not([data-teil])')) { const x = Number(t.getAttribute('x')), y = Number(t.getAttribute('y')), b = t.textContent!.length * 2.7; expect(beide([[x - b, y - 8], [x + b, y - 8], [x + b, y], [x - b, y]], d), `${n} ${art} «${t.textContent}»`).toBeLessThan(1); } }
      unmount();
    }
  }, 400_000);
  it('auf 390 px berührt der Nordpfeil keine Schrift und keine Masskette', () => {
    for (const [n, art] of HAEUSER.slice(0, 4)) for (const g of haus(n, art).p.geschosse) {
      const { container, unmount } = render(<ZeilenGrundriss p={haus(n, art).p} g={g} breite={390} />), [, cx, cy] = /translate\((-?[\d.]+)[ ,](-?[\d.]+)\)/.exec(container.querySelector('[data-teil="nord"]')!.getAttribute('transform')!)!.map(Number);
      const abst = (x0: number, y0: number, x1: number, y1: number) => Math.hypot(Math.max(x0 - cx, 0, cx - x1), Math.max(y0 - cy, 0, cy - y1)), wo = `${n} ${g.kurz}`;
      for (const t of container.querySelectorAll('svg text')) { if (t.closest('[data-teil="nord"]') || t.getAttribute('x') == null) continue; const x = Number(t.getAttribute('x')), y = Number(t.getAttribute('y')), w = t.textContent!.length * 5.3, an = t.getAttribute('text-anchor') ?? t.parentElement!.getAttribute('text-anchor') ?? 'start'; if (t.getAttribute('transform') || t.parentElement!.getAttribute('transform')) continue; const x0 = an === 'end' ? x - w : an === 'middle' ? x - w / 2 : x; expect(abst(x0, y - 9, x0 + w, y + 2), `${wo} «${t.textContent}»`).toBeGreaterThan(14); }
      for (const l of container.querySelectorAll('svg > g > line')) { const [x1, y1, x2, y2] = ['x1', 'y1', 'x2', 'y2'].map(a => Number(l.getAttribute(a))); if (Math.hypot(x2 - x1, y2 - y1) > 60) expect(abst(Math.min(x1, x2), Math.min(y1, y2), Math.max(x1, x2), Math.max(y1, y2)), `${wo} Masskette`).toBeGreaterThan(14); }
      unmount();
    }
  }, 400_000);
});
