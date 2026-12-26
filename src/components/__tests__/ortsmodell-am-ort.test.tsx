/**
 * Das Ortsmodell auf der Seite holt die Nachbarn bei swissBUILDINGS3D (24. Dezember 2026). Bis sie da sind und
 * wenn der Bund nicht antwortet, stehen die Nachbarn als Fussabdruck da und ein Satz sagt es; mit der Messung
 * stehen sie mit Höhe und Dach da. Geholt wird hier nicht: umgebung-holen ist nachgestellt (die Messung selbst
 * prüft umgebung-kacheln.test.ts an echten Kacheln).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
vi.mock('@/lib/architekt/umgebung-holen', () => ({ umgebungHolen: vi.fn() }));
// Nur das Holen ist nachgestellt; Raster, Stufen und Hang rechnen wie auf der Seite (gelaende-raster.test.ts).
vi.mock('@/lib/architekt/gelaende-raster', async orig => ({ ...(await orig<typeof import('@/lib/architekt/gelaende-raster')>()), rasterHolen: vi.fn() }));
import { umgebungHolen } from '@/lib/architekt/umgebung-holen';
import { rasterHolen, type GelaendeRaster } from '@/lib/architekt/gelaende-raster';
import { fehlerGrund } from '@/components/architekt/umgebung-am-ort';
import { AnbauProjekt } from '@/components/architekt/AnbauProjekt';
import { gelaendeSatzOhne, messSatz, OrtsmodellAmOrt } from '@/components/architekt/OrtsmodellAmOrt';
import { regelnAusZh } from '@/lib/machbarkeit-daten';
import { baurecht } from '@/lib/architekt/baurecht';
import { bestandMitAnbauFuer } from '@/lib/architekt/bestand-anbau';
import { kernzoneLesen } from '@/lib/architekt/schutz';
import type { Lage } from '@/lib/architekt/typen';
import type { UmgebungRoh } from '@/lib/architekt/umgebung';

const D = 'src/lib/architekt/__tests__';
const f = JSON.parse(readFileSync(`${D}/faelle/staefa-bergstrasse-12.json`, 'utf8')) as { zone: Record<string, unknown>; lage: Lage };
const roh = JSON.parse(readFileSync(`${D}/umgebung/staefa.json`, 'utf8')) as UmgebungRoh;
const recht = baurecht(regelnAusZh(f.zone), 'ZH');
const kern = kernzoneLesen(recht, f.lage);
const anbau = bestandMitAnbauFuer(recht, f.lage, kern, 30, null, roh.gebaeude)!;
const holen = vi.mocked(umgebungHolen);
const rasterHolenM = vi.mocked(rasterHolen);
const raster = JSON.parse(readFileSync(`${D}/umgebung/staefa-gelaende.json`, 'utf8')) as GelaendeRaster;

const zeigen = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <OrtsmodellAmOrt lage={f.lage} kern={kern} anbau={anbau} neigung={30} hoeheAnbau={7.5} annahmen={[]} />
  </QueryClientProvider>,
);
const axo = () => document.querySelector('svg[data-bild="ortsmodell"][aria-label*="mit Nachbarn"]')!;
const teile = (art: string) => axo().querySelectorAll(`[data-teil^="${art}"]`).length;

describe('OrtsmodellAmOrt', () => {
  beforeEach(() => {
    holen.mockReset();
    rasterHolenM.mockReset();
    rasterHolenM.mockReturnValue(new Promise(() => {}));
  });

  it('mit Messung: Nachbarn mit Wänden und Dächern, Fassung genannt; erst vorher der Satz «werden geholt»', async () => {
    let fertig!: (x: Awaited<ReturnType<typeof umgebungHolen>>) => void;
    holen.mockReturnValue(new Promise(r => { fertig = r; }));
    zeigen();
    expect(screen.getByText(messSatz('laedt'))).toBeTruthy();
    expect(teile('umgebung-fussabdruck')).toBeGreaterThan(10);
    expect(teile('nachbar-')).toBe(0);
    fertig({ gebaeude: roh.gebaeude, stand: 'swissBUILDINGS3D 3.0, Fassung 20261116', kacheln: 9 });
    await waitFor(() => expect(screen.getByText(/Gemessen: swissBUILDINGS3D 3\.0, Fassung 20261116/)).toBeTruthy());
    expect(teile('nachbar-dach')).toBeGreaterThan(10);
    expect(teile('umgebung-fussabdruck')).toBe(0);
    expect(screen.getByText(/17 Nachbarn mit Höhe und Dach/)).toBeTruthy();
    // Gefragt wird um die Mitte der Parzelle, so weit, dass jeder Nachbar bis 60 m ganz darin liegt.
    expect(holen.mock.calls[0][1]).toBe(80);
  }, 30000);

  it('fällt die Messung aus: Satz mit dem Grund, Nachbarn als Fussabdruck; nach der Frist kein zweiter Versuch', async () => {
    holen.mockImplementation(async () => { throw Object.assign(new Error('The operation was aborted.'), { name: 'AbortError' }); });
    zeigen();
    await waitFor(() => expect(screen.getByText(messSatz('fehler', 'keine Antwort in 15 Sekunden'))).toBeTruthy());
    expect(teile('umgebung-fussabdruck')).toBeGreaterThan(10);
    expect(teile('nachbar-')).toBe(0);
    expect(holen).toHaveBeenCalledTimes(1);
  });

  it('antwortet der Bund mit einem Fehler: ein zweiter Versuch, dann der Satz', async () => {
    holen.mockImplementation(async () => { throw new Error('swissBUILDINGS3D antwortet mit 503'); });
    zeigen();
    await waitFor(() => expect(screen.getByText(messSatz('fehler', 'Fehler 503'))).toBeTruthy(), { timeout: 5000 });
    expect(holen).toHaveBeenCalledTimes(2);
  });

  it('mit Gelände: glatte Axonometrie, Geländelinie, Koten und Massstab in den Ansichten, Hang im Satz; vorher und bei Ausfall eben', async () => {
    holen.mockResolvedValue({ gebaeude: roh.gebaeude, stand: 'swissBUILDINGS3D 3.0, Fassung 20261116', kacheln: 9 });
    let fertig!: (r: GelaendeRaster) => void;
    rasterHolenM.mockReturnValue(new Promise(r => { fertig = r; }));
    zeigen();
    expect(screen.getByText(gelaendeSatzOhne('laedt'))).toBeTruthy();
    expect(teile('gelaende-')).toBe(0);
    fertig({ x0: raster.x0, y0: raster.y0, schritt: raster.schritt, nx: raster.nx, ny: raster.ny, z: raster.z });
    await waitFor(() => expect(screen.getByText(/Hang 6\.5 % nach Süden/)).toBeTruthy());
    expect(screen.queryByText(gelaendeSatzOhne('laedt'))).toBeNull();
    // Glatt mit Höhenlinien statt in Platten von 1 m (Abnahme vom 24. Dezember: Zacken am Sockel).
    expect(axo().querySelectorAll('[data-teil="gelaende-gelaende"]')).toHaveLength(1);
    expect(teile('gelaende-hoehenlinie')).toBeGreaterThan(8);
    expect(teile('parzelle-grund')).toBe(1);
    const ansichten = [...document.querySelectorAll('svg[data-bild="ortsmodell"]')].slice(0, 4);
    expect(ansichten.map(a => a.getAttribute('aria-label')!.split(' ')[1])).toEqual(['Süd', 'West', 'Nord', 'Ost']);
    // Die Haustür steht im Treppenhaus zwischen Alt und Neu: von Norden und in der Axonometrie auf der Eingangsseite sichtbar.
    expect(document.querySelector('svg[aria-label^="Ansicht Nord"] [data-teil="treppenhaus-tuer"]')).toBeTruthy();
    expect(document.querySelector('svg[aria-label*="Eingang in der Fuge"] [data-teil="treppenhaus-tuer"]')).toBeTruthy();
    expect(document.querySelectorAll('[data-teil="fugentreppe"] [data-teil="lauf"]')).toHaveLength(4);
    for (const a of ansichten) {
      expect(a.querySelector('[data-teil="gelaendelinie"]')).toBeTruthy();
      // Koten beider Häuser und Massstab in jeder Ansicht.
      const text = a.textContent ?? '';
      for (const z of ['±0.00', '+7.37', '+11.37', '+0.30', '+3.05', '+5.80']) expect(text).toContain(z);
      expect(a.querySelector('[data-teil="massstab"]')).toBeTruthy();
    }
    // Um die Mitte der Parzelle, so weit wie die Nachbarn.
    expect(rasterHolenM.mock.calls[0][1]).toBe(80);
  }, 30000);

  it('antwortet der Höhendienst nicht: eben gezeichnet und gesagt', async () => {
    holen.mockReturnValue(new Promise(() => {}));
    rasterHolenM.mockImplementation(async () => { throw new Error('Der Höhendienst des Bundes antwortet mit 503.'); });
    zeigen();
    await waitFor(() => expect(screen.getByText(gelaendeSatzOhne('fehler'))).toBeTruthy(), { timeout: 5000 });
    expect(teile('gelaende-')).toBe(0);
    expect(document.querySelector('[data-teil="gelaendelinie"]')).toBeNull();
  });

  it('Gründe auf Deutsch', () => {
    expect(fehlerGrund(new Error('swissBUILDINGS3D antwortet mit 503'))).toBe('Fehler 503');
    expect(fehlerGrund(new Error('swissBUILDINGS3D: keine Kachel am Ort'))).toBe('keine Kachel am Ort');
    expect(fehlerGrund(new TypeError('Failed to fetch'))).toBeUndefined();
    expect(messSatz('fehler')).toBe('swissBUILDINGS3D antwortet nicht: Nachbarn nur als Fussabdruck, ohne Höhe und Dach.');
  });
});

describe('AnbauProjekt: der Vorschlag als Hauptzeichnung', () => {
  const e = bestandMitAnbauFuer(recht, f.lage, kern, 30, null, roh.gebaeude, [], raster)!;
  it('Lageplan mit Bestand, Treppenhaus, Anbau, Grenzabständen und Weg, ohne Neubau; Schnitt und drei Grundrisse', () => {
    render(<AnbauProjekt lage={f.lage} recht={recht} anbau={e} feld={e.baufeld!} gelaende={raster} unter="" />);
    const plan = document.querySelector('svg[aria-label^="Lageplan"]')!;
    for (const teil of ['bestand-bleibt', 'treppenhaus', 'anbau', 'zugangsweg', 'haustuer', 'schnittlinie', 'massstab']) expect(plan.querySelector(`[data-teil="${teil}"]`), teil).toBeTruthy();
    // «haus» wäre der Neubau der Volumenstudie.
    expect(plan.querySelector('[data-teil="haus"]')).toBeNull();
    expect([...plan.querySelectorAll('[data-teil="grenzabstand"]')].map(x => x.textContent)).toEqual([expect.stringMatching(/\(3\.5\)$/), expect.stringMatching(/\(3\.5\)$/), expect.stringMatching(/\(5\.0\)$/)]);
    const schnitt = document.querySelector('[data-teil="anbau-schnitt"] svg')!;
    for (const teil of ['bestand', 'treppenhaus', 'anbau', 'innentreppe', 'grenze', 'gebaeudehoehe', 'masskette']) expect(schnitt.querySelector(`[data-teil="${teil}"]`), teil).toBeTruthy();
    const plaene = [...document.querySelectorAll('[data-teil="anbau-grundriss"]')];
    expect(plaene).toHaveLength(3);
    for (const [g, wohnungen, aussen] of [[0, 2, 2], [1, 2, 2]]) {
      expect(plaene[g].querySelectorAll('[data-teil="wohnungstuer"]')).toHaveLength(wohnungen);
      expect(plaene[g].querySelectorAll('[data-teil="aussenraum"]')).toHaveLength(aussen);
      for (const m of ['kueche', 'wc', 'tisch', 'sofa']) expect(plaene[g].querySelectorAll(`[data-moebel="${m}"]`).length).toBeGreaterThanOrEqual(2);
    }
    expect(document.body.textContent).toMatch(/Aufnahme vor Ort/);
  });
});
