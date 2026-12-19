import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AUSSENRAUM, ERSCHLIESSUNG, Grundriss, LEGENDE, massstabTeile } from '@/components/architekt/Grundriss';
import { Lageplan, situationsMassstab } from '@/components/architekt/Lageplan';
import { kacheln, Uebersicht, UEBERSICHT } from '@/components/architekt/Uebersicht';
import { Seiten } from '@/components/bericht/Seiten';
import { AUI_CSS } from '@/components/bericht/stil';
import { auftragRechnen } from '@/components/architekt/plan';
import { schnittmarken } from '@/lib/architekt/projekt/schnitt-b';
import { bauprojekt } from '@/lib/architekt/projekt';
import type { Bauprojekt as Projekt } from '@/lib/architekt/projekt/typen';
import { testVariante } from '@/lib/architekt/projekt/__tests__/hilfe';
import { namenSetzen, strassenAusAntwort } from '@/lib/architekt/strassennamen';
import { fall } from '@/lib/architekt/__tests__/faelle';
import { berichtModell } from '@/lib/bericht';
import { eingabeAusStudie } from '@/lib/bericht/eingabe';

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;

/**
 * Lücken 6 und 8 aus docs/aui-learnings.md: Grundriss nach Plansprache (Regeln 39–48), Situation und
 * Übersicht 1:10'000 (Regeln 50–51).
 */
const p = bauprojekt(testVariante(30, 14, 4, 3)) as Projekt;
const haus = p.haeuser[0];

describe('Grundriss wie im Büro', () => {
  const g = haus.grundrisse[1];
  const zeichnen = () => render(<Grundriss haus={haus} geschoss={g} marken={schnittmarken(haus, true)} titel="Test" breite={900} />).container;

  it('Farbe nur für Erschliessung und Aussenraum, Wohnräume weiss', () => {
    const container = zeichnen();
    const fills = [...container.querySelectorAll('[data-teil="raeume"] path')].map(x => x.getAttribute('fill'));
    expect(fills).toContain(ERSCHLIESSUNG);
    expect(fills).toContain('hsl(var(--card))');
    const farbig = new Set(fills.filter(f => f && /^rgb/.test(f)));
    for (const f of farbig) expect([ERSCHLIESSUNG, AUSSENRAUM]).toContain(f);
    if (g.wohnungen.some(w => w.raeume.some(r => r.art === 'loggia'))) expect(container.querySelector('[data-teil="loggia"] path[fill="' + AUSSENRAUM + '"]')).not.toBeNull();
  });

  it('Legende vollständig, Fehlendes grau statt weggelassen', () => {
    const container = zeichnen();
    const li = [...container.querySelectorAll('[data-teil="legende"] li')];
    expect(li.map(x => x.textContent)).toEqual(LEGENDE.map(l => l.was));
    expect(li.find(x => x.textContent === 'Erschliessung')!.getAttribute('data-da')).toBe('ja');
    for (const x of li.filter(x => x.getAttribute('data-da') === 'nein')) expect(x.className).toMatch(/opacity-40/);
  });

  it('Geschosskürzel gross, Schlüsselschnitt mit genau dem gezeigten Geschoss', () => {
    const container = zeichnen();
    expect(container.querySelector('[data-teil="geschosskuerzel"]')!.textContent).toBe(`${haus.name} · ${g.kurz}`);
    const s = container.querySelector('[data-teil="schluesselschnitt"]')!;
    expect(s.querySelectorAll('rect').length).toBe(haus.grundrisse.length);
    expect(s.querySelectorAll('rect[data-ich="ja"]').length).toBe(1);
  });

  it('Massstabsbalken 0-1-5-10 m, Schnittmarken und Türaufschläge', () => {
    const container = zeichnen();
    expect(massstabTeile(10)).toEqual({ felder: [[0, 1], [1, 5], [5, 10]], marken: [0, 1, 5, 10] });
    expect(container.querySelectorAll('[data-teil="massstab-feld"]').length).toBe(3);
    expect(container.querySelector('[data-teil="schnittmarken"]')!.textContent).toContain('A');
    expect(container.querySelectorAll('[data-teil="tueren"] path[stroke-dasharray]').length).toBeGreaterThan(3);
  });
});

describe('Situation und Übersicht', () => {
  it('Strassennamen nur aus dem Verzeichnis, längs auf der Achse im Bild', () => {
    const s = strassenAusAntwort({ results: [
      { geometry: { type: 'MultiLineString', coordinates: [[[0, 50], [100, 50]]] }, properties: { stn_label: 'Teststrasse', str_status: 'bestehend' } },
      { geometry: { type: 'LineString', coordinates: [[0, 0], [5, 0]] }, properties: { stn_label: 'Kurzweg' } },
      { geometry: null, properties: { stn_label: 'Ohne' } },
      { geometry: { type: 'LineString', coordinates: [[0, 10], [100, 10]] }, properties: { stn_label: 'Geplant', str_status: 'projektiert' } },
    ] });
    expect(s.map(x => x.name)).toEqual(['Teststrasse', 'Kurzweg']);
    const n = namenSetzen(s, [-10, -10, 110, 110], 2, 20);
    expect(n).toEqual([{ name: 'Teststrasse', mitte: [50, 50], grad: -0 }]);
  });

  it('Massstab des Situationsplans: 1:500, wo er passt, sonst gröber; nie geraten', () => {
    expect(situationsMassstab(80, 50, { b: 185, h: 130 })).toBe(500);
    expect(situationsMassstab(150, 90, { b: 185, h: 130 })).toBe(1000);
    expect(situationsMassstab(5000, 5000, { b: 185, h: 130 })).toBeNull();
  });

  it('Situationsplan: Perimeter rot, Eingänge als Dreiecke, Kote EG, Strassenname, Balken 0-5-10-25', () => {
    const f = fall('lindengarten');
    const r = auftragRechnen({ lage: f.lage, zone: f.zone, dazu: [] });
    const v = r.studie!.varianten.find(x => 'baufeld' in x) as import('@/lib/architekt/typen').Variante;
    const pr = (r.projekte ?? []).find(x => 'aussen' in x) as Projekt | undefined;
    const [a, c] = v.baufeld.grundstueck[0][0][0];
    const strassen = [{ name: 'Probestrasse', linien: [[[a - 200, c - 3], [a + 200, c - 3]] as [number, number][]] }];
    const { container } = render(<Lageplan lage={f.lage} feld={v.baufeld} koerper={v.koerper} aussen={pr?.aussen} titel="Situation" situation={{ druck: { b: 185, h: 130 }, strassen }} />);
    expect(container.querySelector('[data-teil="grundstueck"]')!.getAttribute('class')).toMatch(/destructive/);
    expect(container.querySelectorAll('[data-teil="massstab-feld"]').length).toBe(3);
    if (v.koerper.some(k => k.kote != null)) expect(container.querySelector('[data-teil="kote-eg"]')!.textContent).toMatch(/^EG \d+\.\d\d$/);
    if (pr?.aussen?.eingaenge.length) expect(container.querySelector('path[data-teil="eingang"]')).not.toBeNull();
    expect(container.querySelector('[data-teil="strassenname"]')?.textContent).toBe('Probestrasse');
    expect(container.textContent).toContain('Amtliches Strassenverzeichnis');
  });

  it('Übersicht: Kacheln der Landeskarte decken den Ausschnitt, gedruckt genau 1:10\'000, Perimeter rot', () => {
    const k = kacheln([2686000, 1256000, 2687600, 1257100]);
    expect(k.length).toBeGreaterThanOrEqual(6);
    expect(k[0].url).toMatch(/pixelkarte-grau\/default\/current\/2056\/22\/\d+\/\d+\.jpeg$/);
    expect(Math.min(...k.map(x => x.e))).toBeLessThanOrEqual(2686000);
    expect(Math.max(...k.map(x => x.e + x.m))).toBeGreaterThanOrEqual(2687600);
    const perim = [[[[[2686800, 1256500], [2686840, 1256500], [2686840, 1256540], [2686800, 1256540]]]]] as never;
    const { container } = render(<Uebersicht perimeter={perim} titel="Ü" />);
    const svg = container.querySelector('svg')!;
    expect(svg.getAttribute('style')).toMatch(/--druck-b: 160mm/);
    expect(svg.getAttribute('data-massstab')).toBe(String(UEBERSICHT.massstab));
    expect(container.querySelector('[data-teil="perimeter"]')!.getAttribute('stroke')).toBe('rgb(220 38 38)');
    expect(AUI_CSS).toMatch(/svg\.aui-massstaeblich \{ width: var\(--druck-b\) !important; height: var\(--druck-h\) !important/);
  });

  it('im Bericht: Übersicht auf «Lage», Situation auf «Umgebung», Grundrisse mit Legende und Schnittmarke', () => {
    const f = fall('lindengarten');
    const r = auftragRechnen({ lage: f.lage, zone: f.zone, dazu: [] });
    const { eingabe, luecken } = eingabeAusStudie({ studie: r.studie!, variante: null, zone: f.zone, reihen: null });
    const b = berichtModell({ studie: r.studie!, projekte: r.projekte, szenarien: r.szenarien, eingabe, luecken, datum: new Date('2026-12-19'), kalkulation: null });
    const d = document.createElement('div');
    d.innerHTML = renderToStaticMarkup(<Seiten b={b} ort="Ort" fassung="investoren" />);
    expect(d.querySelector('[data-kapitel="Lage"] [data-teil="landeskarte"]')).not.toBeNull();
    const regel = d.querySelector('[data-kapitel="Regelgeschoss"]')!;
    expect(regel.querySelector('[data-teil="legende"]')).not.toBeNull();
    expect(regel.querySelector('[data-teil="geschosskuerzel"]')).not.toBeNull();
    expect(regel.querySelector('[data-teil="schnittmarken"]')).not.toBeNull();
    const v = document.createElement('div');
    v.innerHTML = renderToStaticMarkup(<Seiten b={b} ort="Ort" fassung="verkauf" />);
    expect(v.querySelector('[data-kapitel="Umgebung"] [data-teil="grundstueck"]')!.getAttribute('class')).toMatch(/destructive/);
  });
});
