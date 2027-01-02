/**
 * Die Seite, während noch gerechnet wird: das erste geprüfte Haus steht ohne Empfehlung da und bleibt stehen, auch wenn danach eine andere
 * Variante empfohlen ist. Ein Satz nennt sie, ein Tipp zeigt sie (28. Dezember 2026).
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Ergebnis, Meldung } from '@/components/architekt/plan';
import type { Ausfall } from '@/components/architekt/rechnen';
import type { Szenario } from '@/lib/architekt/projekt/szenarien';

vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: async () => ({ data: [], error: null }) } }));
vi.mock('@/components/architekt/umgebung-am-ort', async o => ({ ...(await o<object>()), useUmgebung: () => ({ umgebung: null, gebaeude: null, laedt: false, ausfall: null, stand: 0, nochmals: () => undefined }) }));
vi.mock('@/lib/architekt/studie-daten', async o => ({ ...(await o<object>()), grundlageLaden: async () => { const { fall } = await import('@/lib/architekt/__tests__/faelle'); const f = fall('buelach'); return { lage: f.lage, zone: f.zone, ohneZone: null }; } }));
const melden: { fertig?: (e: Ergebnis) => void; zwischen?: (e: Ergebnis) => void; ausfall?: (x: Ausfall) => void } = {};
vi.mock('@/components/architekt/rechnen', async o => ({ ...(await o<object>()), studieRechnen: (_: unknown, fertig: (e: Ergebnis) => void, zwischen: (e: Ergebnis) => void, ausfall: (x: Ausfall) => void) => { Object.assign(melden, { fertig, zwischen, ausfall }); return () => undefined; } }));
vi.mock('@/lib/preis-herleitung', async o => ({ ...(await o<object>()), reihenLaden: async () => null }));
beforeAll(() => { globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver; Element.prototype.scrollTo ??= () => {}; });
vi.setConfig({ testTimeout: 120_000 });

beforeEach(() => { delete melden.fertig; delete melden.zwischen; delete melden.ausfall; });

it('das erste Haus steht ohne Empfehlung da, bleibt danach stehen, und ein Satz nennt die empfohlene Variante', async () => {
  const { auftragRechnen } = await import('@/components/architekt/plan'), { Studie } = await import('@/components/architekt/Studie'), { fall } = await import('@/lib/architekt/__tests__/faelle');
  const f = fall('buelach'), stufen: Ergebnis[] = [];
  auftragRechnen({ lage: f.lage, zone: f.zone, dazu: [], umgebung: null, planen: 'erste' }, e => stufen.push(structuredClone(e)));
  const [, erstes, alle] = stufen, ort = { suche: '' };
  const Ort = () => { ort.suche = useLocation().search; return null; };
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={['/calc?studie=CH000000000001']}><Ort /><Studie wert="CH000000000001" onZurueck={() => undefined} /></MemoryRouter></QueryClientProvider>);
  await waitFor(() => expect(melden.zwischen).toBeDefined());
  // Solange nichts geprüft ist, steht kein Haus da.
  expect(document.querySelector('svg[aria-label^="Lageplan"]')).toBeNull();

  act(() => melden.zwischen!(erstes));
  const teil = (n: string) => document.querySelector(`[data-teil="${n}"]`), karten = () => [...document.querySelectorAll('[data-szenario]')].map(k => k.getAttribute('data-szenario')), titel = () => screen.getByRole('heading', { level: 1 }).textContent;
  expect(document.querySelector('svg[aria-label^="Lageplan"]')).toBeTruthy();
  expect(teil('rechnet')?.textContent).toMatch(/nachgemessen und geprüft.*übrigen Varianten rechnen noch/);
  expect(teil('varianten-karten')?.textContent).not.toContain('empfohlen');
  expect(teil('geht-nicht-auf')).toBeNull();
  // Die anderen Aussenwände haben ihren Platz schon, und das PDF wartet.
  expect([...document.querySelectorAll('[aria-label="Aussenwand"] button:disabled')].map(b => b.textContent)).toEqual(['Holz folgt', 'Klinker folgt']);
  expect((screen.getByRole('button', { name: /PDF folgt/ }) as HTMLButtonElement).disabled).toBe(true);
  const vorher = titel();

  // Danach ist eine andere Variante empfohlen: die Seite springt nicht um.
  const sz = alle.szenarien[0]!, eins = sz.szenarien[0], zwei: Szenario = { ...eins, id: 'zimmer', name: 'Mehr Zimmer', hnf: eins.hnf + 100 };
  const e = { ...alle, szenarien: [{ ...sz, szenarien: [eins, zwei], empfohlen: 'zimmer', zuerst: 'zimmer' }, ...alle.szenarien.slice(1)] } as Ergebnis;
  act(() => melden.zwischen!(e));
  expect(teil('rechnet')?.textContent).toMatch(/Nur die anderen Aussenwände rechnen noch/);
  expect(karten()).toEqual(['ruhig', 'zimmer']);
  expect(document.querySelector('[data-szenario="ruhig"]')?.getAttribute('aria-pressed')).toBe('true');
  expect(titel()).toBe(vorher);
  expect(teil('andere-empfehlung')?.textContent).toMatch(/Empfohlen ist «Mehr Zimmer» mit .* Hauptnutzfläche\. Hier steht noch das Haus, das zuerst fertig war\./);
  expect(ort.suche).not.toContain('variante');

  const { vorlaeufig: _, fehlt: __, ...schluss } = e;
  act(() => melden.fertig!({ ...schluss, szenarien: schluss.szenarien.map(s => s && { ...s, laeuft: undefined }) } as Ergebnis));
  expect(teil('rechnet')).toBeNull();
  // Ein Tipp zeigt die Empfehlung; danach ist der Satz weg.
  fireEvent.click(screen.getByRole('button', { name: 'Empfehlung zeigen' }));
  expect(document.querySelector('[data-szenario="zimmer"]')?.getAttribute('aria-pressed')).toBe('true');
  expect(teil('andere-empfehlung')).toBeNull();
});

/**
 * Die Zwischenstände, wie die Seite sie bekommt (Gegenprobe vom 28. Dezember an der Kehlhofstrasse 22 in Maur): das erste Haus; alle Varianten in
 * ihrer Aussenwand, empfohlen ist ein anderes, «Doppelhaus»; am Schluss alle Aussenwände.
 */
interface Stufen { erstes: Ergebnis; waende: Ergebnis; schluss: Ergebnis }
let stufen: Stufen | null = null;
async function stufenVon(): Promise<Stufen> {
  if (stufen) return stufen;
  const { auftragRechnen } = await import('@/components/architekt/plan'), { zusammenfuehren } = await import('@/components/architekt/rechnen'), { fall } = await import('@/lib/architekt/__tests__/faelle');
  const f = fall('buelach'), a = { lage: f.lage, zone: f.zone, dazu: [], umgebung: null }, da: Ergebnis[] = [];
  const real = auftragRechnen({ ...a, planen: 'erste' }, e => da.push(structuredClone(e)));
  const volumen = { studie: da[0].studie!, hausform: da[0].hausform! }, max: Ergebnis[] = [];
  const maximal = auftragRechnen({ ...a, planen: 'maximal', volumen }, e => max.push(structuredClone(e)));
  // Eine zweite Variante mit eigener Fläche: dasselbe Haus unter anderem Namen, damit der Test nicht an einer Parzelle hängt.
  const mitDoppel = (e: Ergebnis): Ergebnis => { const sz = e.szenarien[0]!, eins = sz.szenarien[0]; return { ...e, szenarien: [{ ...sz, szenarien: [eins, { ...eins, id: 'doppel', name: 'Doppelhaus', hnf: eins.hnf + 100 } as Szenario], empfohlen: 'doppel', zuerst: 'doppel' }, ...e.szenarien.slice(1)] } as Ergebnis; };
  const arten = ['realistisch', 'maximal'] as ('realistisch' | 'maximal')[], teile = (r: Ergebnis, m: Ergebnis | null, letzte: boolean) => zusammenfuehren(new Map<'realistisch' | 'maximal', Meldung>([['realistisch', { ergebnis: r, letzte }], ...(m ? [['maximal', { ergebnis: m, letzte }] as const] : [])]), arten);
  expect(da[1].fehlt).toBe('varianten'); expect(da[2].fehlt).toBe('waende');
  return (stufen = { erstes: teile(da[1], null, false), waende: teile(mitDoppel(da[2]), max[max.length - 1], false), schluss: teile(mitDoppel(real), maximal, true) });
}
const teil = (n: string) => document.querySelector(`[data-teil="${n}"]`)?.textContent ?? null;
const ort = { suche: '' };
/** Öffnet die Studie mit dieser Wahl in der Adresse; `verlauf`: was die Seite nacheinander zeigt. */
async function oeffnen(wahl = '') {
  const { Studie } = await import('@/components/architekt/Studie');
  const Ort = () => { ort.suche = useLocation().search; return null; };
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={[`/calc?studie=CH000000000001${wahl && `&variante=${wahl}`}`]}><Ort /><Studie wert="CH000000000001" onZurueck={() => undefined} /></MemoryRouter></QueryClientProvider>);
  await waitFor(() => expect(melden.zwischen).toBeDefined());
  return stufenVon();
}
/** Welches Haus dasteht: Reiter, Karte und Aussenwand. */
const haus = () => [document.querySelector('[role="tab"][aria-selected="true"]')?.textContent, document.querySelector('[data-szenario][aria-pressed="true"]')?.getAttribute('data-szenario'), document.querySelector('[aria-label="Aussenwand"] [aria-pressed="true"]')?.textContent?.split(' ')[0]].join(' ');
/** Was aus «noch kein Ergebnis» ein «geht nicht» macht. */
const GEHT_NICHT = /keinen Platz|lässt sich kein Haus|Kein Haus|Nicht rechenbar|bringt hier nicht mehr|kein Projekt gezeichnet|Kein Grundriss|Keine Variante|nicht erreichbar|gibt es hier nicht/;

describe('Während gerechnet wird', () => {
  it('ein Tipp auf «Maximal», bevor es gerechnet ist: das Haus bleibt stehen, der Satz nennt «Maximal», und dann steht genau dieses da', async () => {
    const s = await oeffnen();
    act(() => melden.zwischen!(s.erstes));
    const vorher = haus(), titel = screen.getByRole('heading', { level: 1 }).textContent;
    expect(vorher).toBe('Realistisch ruhig Putz');
    fireEvent.click(screen.getByRole('tab', { name: 'Maximal' }));
    expect(ort.suche).toContain('variante=maximal');
    expect(haus()).toBe(vorher);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(titel);
    // Oben und dort, wo man tippt.
    for (const wo of ['wahl-satz', 'wahl-satz-hier']) expect(teil(wo)).toBe('Gewählt ist «Maximal»: das rechnet noch und steht hier, sobald es da ist.');
    expect(document.body.textContent).not.toMatch(GEHT_NICHT);
    expect(teil('rechnet')).toMatch(/^ Das erste Haus steht/);
    act(() => melden.zwischen!(s.waende));
    expect(haus()).toMatch(/^Maximal /);
    expect(teil('wahl-satz')).toBe('Jetzt steht hier «Maximal», wie gewählt. Vorher war es das Haus, das zuerst fertig war.');
    const jetzt = haus();
    act(() => melden.fertig!(s.schluss));
    expect(haus()).toBe(jetzt);
    expect(document.body.textContent).not.toMatch(/ein Neubau hat hier keinen Platz/);
  });
  it('ein Link auf den Reiter, der schon dasteht, oder ein Tipp darauf: das Haus wechselt nicht, der Satz nennt die Empfehlung', async () => {
    for (const wahl of ['realistisch', '']) {
      const s = await oeffnen(wahl);
      act(() => melden.zwischen!(s.erstes));
      if (!wahl) fireEvent.click(screen.getByRole('tab', { name: 'Realistisch' }));
      const vorher = haus();
      expect(teil('wahl-satz')).toBeNull();
      act(() => melden.zwischen!(s.waende));
      expect(haus()).toBe(vorher);
      expect(teil('andere-empfehlung')).toMatch(/Empfohlen ist «Doppelhaus» mit .* Hier steht noch das Haus, das zuerst fertig war\./);
      act(() => melden.fertig!(s.schluss));
      expect(haus()).toBe(vorher);
      // Gedruckt wird das Haus, das dasteht, nicht die Empfehlung.
      fireEvent.click(screen.getByRole('button', { name: 'PDF' }));
      expect(ort.suche).toMatch(/variante=realistisch\.ruhig\.putz.*bericht=CH000000000001/);
      cleanup(); delete melden.zwischen;
    }
  });
  it('«Empfehlung zeigen» zeigt sie auch, wenn die Adresse schon eine Wahl trug', async () => {
    const s = await oeffnen('realistisch');
    act(() => melden.zwischen!(s.erstes));
    act(() => melden.fertig!(s.schluss));
    fireEvent.click(screen.getByRole('button', { name: 'Empfehlung zeigen' }));
    expect(haus()).toMatch(/^Realistisch doppel /);
    expect(teil('andere-empfehlung')).toBeNull();
    expect(ort.suche).not.toContain('variante');
  });
  it('ein Link auf ein Haus in einer Aussenwand, die zuletzt kommt: ein Wechsel, nicht zwei, und mit Satz', async () => {
    const s = await oeffnen('realistisch.doppel.holz'), gesehen: string[] = [];
    const merken = () => { if (gesehen[gesehen.length - 1] !== haus()) gesehen.push(haus()); };
    act(() => melden.zwischen!(s.erstes)); merken();
    expect(teil('wahl-satz')).toBe('Gewählt ist «Doppelhaus» mit Aussenwand Holz: das rechnet noch und steht hier, sobald es da ist.');
    act(() => melden.zwischen!(s.waende)); merken();
    expect(teil('wahl-satz')).toMatch(/^Gewählt ist «Doppelhaus» mit Aussenwand Holz: das rechnet noch/);
    act(() => melden.fertig!(s.schluss)); merken();
    expect(gesehen).toEqual(['Realistisch ruhig Putz', 'Realistisch doppel Holz']);
    expect(teil('wahl-satz')).toBe('Jetzt steht hier «Doppelhaus» mit Aussenwand Holz, wie gewählt. Vorher war es das Haus, das zuerst fertig war.');
  });
  it('gibt es das Gewählte hier nicht, bleibt das Haus stehen, und der Satz sagt es erst am Schluss', async () => {
    const s = await oeffnen('realistisch.winkel');
    act(() => melden.zwischen!(s.erstes));
    expect(teil('wahl-satz')).toMatch(/«Winkel»: das rechnet noch/);
    act(() => melden.fertig!(s.schluss));
    expect(haus()).toBe('Realistisch ruhig Putz');
    expect(teil('wahl-satz')).toMatch(/^«Winkel», wie in der Adresse gewählt, gibt es hier nicht/);
  });
  it('Planset, PDF und Strg+P erst, wenn alles gerechnet ist', async () => {
    const s = await oeffnen(), strgP = () => fireEvent.keyDown(window, { key: 'p', ctrlKey: true });
    // Auch bevor ein Haus dasteht.
    strgP();
    expect(teil('druck-hinweis')).toMatch(/Das PDF gibt es, sobald alles gerechnet ist/);
    for (const e of [s.erstes, s.waende]) {
      act(() => melden.zwischen!(e));
      expect((screen.getByRole('button', { name: 'PDF folgt' }) as HTMLButtonElement).disabled).toBe(true);
      expect((screen.getByRole('button', { name: 'Planset folgt' }) as HTMLButtonElement).disabled).toBe(true);
      expect(screen.queryByRole('button', { name: 'Planset als PDF' })).toBeNull();
      strgP();
      expect(ort.suche).not.toContain('bericht');
      expect(teil('druck-hinweis')).toMatch(/Die Studie rechnet noch/);
      // Wer über das Menü des Browsers druckt, liest auf dem Blatt, was es ist.
      expect(teil('druck-zwischenstand')).toMatch(/Zwischenstand, kein fertiges Dokument/);
    }
    act(() => melden.fertig!(s.schluss));
    expect(teil('druck-hinweis')).toBeNull();
    expect(teil('druck-zwischenstand')).toBeNull();
    expect((screen.getByRole('button', { name: 'Planset als PDF' }) as HTMLButtonElement).disabled).toBe(false);
    strgP();
    expect(ort.suche).toMatch(/variante=realistisch\.ruhig\.putz.*bericht=CH000000000001/);
  });
  it('ein Haus mit einer Form kommt nach allen Varianten: die Seite sagt, dass sie sucht, wechselt einmal mit beiden Zahlen, und das PDF wartet darauf', async () => {
    const s = await oeffnen(), eins = s.schluss.szenarien[0]!.szenarien[0], HNF = Math.round(eins.hnf);
    const ohne = { ...s.schluss, szenarien: s.schluss.szenarien.map((x, i) => (x && !i ? { ...x, szenarien: [eins], empfohlen: 'ruhig', zuerst: 'ruhig' } : x)) } as Ergebnis;
    const sucht = { ...ohne, vorlaeufig: true, fehlt: 'formen' } as Ergebnis;
    const form = { ...eins, id: 'versatz', name: 'Versetztes Haus', hnf: HNF + 30 } as Szenario;
    const mit = (e: Ergebnis) => ({ ...e, szenarien: e.szenarien.map((x, i) => (x && !i ? { ...x, szenarien: [eins, form], empfohlen: 'versatz', zuerst: 'versatz' } : x)) }) as Ergebnis;
    act(() => melden.zwischen!(s.erstes));
    act(() => melden.zwischen!(sucht));
    expect(haus()).toBe('Realistisch ruhig Putz');
    expect(teil('rechnet')).toMatch(/Alle Varianten stehen, die Empfehlung auch\. Gesucht wird noch ein gegliedertes Haus/);
    expect((screen.getByRole('button', { name: 'PDF folgt' }) as HTMLButtonElement).disabled).toBe(true);
    act(() => melden.fertig!(mit(ohne)));
    expect(haus()).toBe('Realistisch versatz Putz');
    for (const wo of ['wahl-satz', 'wahl-satz-hier']) expect(teil(wo)).toBe(`Neu empfohlen: Versetztes Haus, ${(HNF + 30).toLocaleString('de-CH')} statt ${HNF.toLocaleString('de-CH')} m² Hauptnutzfläche.`);
    expect([teil('andere-empfehlung'), teil('rechnet')]).toEqual([null, null]);
    expect(screen.queryByRole('button', { name: 'PDF folgt' })).toBeNull();
    // Wer vorher selbst gewählt hat, behält sein Haus; die neue Empfehlung nennt ein Satz mit Knopf.
    cleanup(); delete melden.zwischen;
    await oeffnen('realistisch.ruhig');
    act(() => melden.zwischen!(sucht));
    act(() => melden.fertig!(mit(ohne)));
    expect(haus()).toBe('Realistisch ruhig Putz');
    expect(teil('wahl-satz') ?? '').not.toMatch(/Neu empfohlen/);
    expect(teil('andere-empfehlung')).toMatch(/«Versetztes Haus»/);
    fireEvent.click(screen.getByRole('button', { name: 'Empfehlung zeigen' }));
    expect(haus()).toBe('Realistisch versatz Putz');
  });
  it('der rote Satz zu den Mindestwerten steht schon beim ersten Haus, und am Schluss derselbe', async () => {
    const s = await oeffnen(), unten = (e: Ergebnis): Ergebnis => { const x = structuredClone(e); for (const sz of x.szenarien) for (const q of sz?.szenarien ?? []) for (const f of q.fassaden) { const b = f.variante.bewertung!; b.unter = ['freiraum']; b.werte.freiraum = 0; } return x; };
    const satz = () => [...document.querySelectorAll('[role="alert"]')].map(x => x.textContent).filter(x => /Mindestwerte der Jury/.test(x ?? ''));
    act(() => melden.zwischen!(unten(s.erstes)));
    const erst = satz();
    expect(erst).toEqual([expect.stringMatching(/^Dieses Haus hält nicht alle Mindestwerte der Jury: Freiraum 0 statt mindestens 63/)]);
    act(() => melden.zwischen!(unten(s.waende)));
    expect(satz()).toEqual(erst);
    act(() => melden.fertig!(unten(s.schluss)));
    expect(satz()).toEqual(erst);
  });
  it('hält nur die Empfehlung einen Mindestwert nicht, steht es bei ihr, nicht rot über dem Haus, das ihn hält (Kehlhofstrasse 22)', async () => {
    const s = await oeffnen(), e = structuredClone(s.schluss), zwei = (e.szenarien[0]!.szenarien[1] = structuredClone(e.szenarien[0]!.szenarien[1])), b = zwei.fassaden[0].variante.bewertung!;
    b.unter = ['freiraum']; b.werte.freiraum = 0;
    act(() => melden.zwischen!(s.erstes));
    act(() => melden.fertig!(e));
    expect([...document.querySelectorAll('[role="alert"]')].map(x => x.textContent).join()).not.toMatch(/Mindestwerte/);
    expect(teil('andere-empfehlung')).toMatch(/Es hält nicht alle Mindestwerte der Jury: Freiraum 0 statt mindestens 63\. Hier steht noch/);
    fireEvent.click(screen.getByRole('button', { name: 'Empfehlung zeigen' }));
    expect([...document.querySelectorAll('[role="alert"]')].map(x => x.textContent).join()).toMatch(/Dieses Haus hält nicht alle Mindestwerte der Jury: Freiraum 0/);
  });
  it('fällt ein Programmteil aus, sagt es der Satz, und das Haus bleibt', async () => {
    const s = await oeffnen();
    act(() => melden.zwischen!(s.erstes));
    const vorher = haus();
    act(() => melden.ausfall!({ arten: ['maximal'], hier: false }));
    expect(teil('rechnet')).toMatch(/Ein Teil der Rechnung ist ausgefallen; nur «Maximal» rechnet noch einmal, was dasteht, bleibt\.$/);
    act(() => melden.ausfall!({ arten: ['maximal'], hier: true }));
    expect(teil('rechnet')).toMatch(/Das rechnet zum Schluss die Seite selbst; so lange steht sie still\./);
    expect(haus()).toBe(vorher);
    // Steht «Maximal» inzwischen da, widerspricht der Satz dem nicht.
    act(() => melden.zwischen!(s.waende));
    expect(teil('rechnet')).not.toMatch(/ausgefallen/);
    act(() => melden.fertig!(s.schluss));
    expect(document.body.textContent).not.toMatch(/ausgefallen/);
  });
  it('steht noch kein Haus da, sagt die Seite nirgends «geht nicht» und nie «Das erste Haus steht»', async () => {
    const s = await oeffnen('zustimmung'), ohne = structuredClone(s.erstes);
    // Eine Hülle, von der erst die Frage nach der Zustimmung rechnet: kein Haus, kein Grund.
    ohne.studie!.varianten = ohne.studie!.varianten.map(v => ({ art: v.art, titel: v.titel, grund: 'Diese Variante rechnet noch …', laeuft: true as const }));
    ohne.studie!.varianten.push({ art: 'zustimmung', titel: 'Mit Zustimmung', grund: 'Diese Variante rechnet noch …', laeuft: true });
    ohne.projekte = ohne.studie!.varianten.map(v => ({ variante: v.art, grund: 'Diese Variante rechnet noch …' })); ohne.szenarien = ohne.studie!.varianten.map(() => null); ohne.zeilen = ohne.szenarien.map(() => null);
    act(() => melden.zwischen!(ohne));
    expect(document.body.textContent).not.toMatch(GEHT_NICHT);
    expect(document.body.textContent).not.toMatch(/Das erste Haus steht/);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/rechnet/);
  });
});
