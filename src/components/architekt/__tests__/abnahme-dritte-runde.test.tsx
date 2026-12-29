/**
 * Abnahme vom 25. Dezember 2026, dritte Runde: ein halb leerer Bericht neben einer Kaufpreisempfehlung, ein roter Satz zum Freiraum über
 * jedem Haus im Blockrand, ein Quartierplan mit «Höhen und Dach», zwei Zahlen für dieselbe Aufschüttung und verdeckte Beschriftungen.
 */
import { readFileSync } from 'node:fs';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { auftragRechnen, type Ergebnis } from '@/components/architekt/plan';
import { Fassadenschnitt } from '@/components/architekt/Fassadenschnitt';
import { ZeilenSchnitt } from '@/components/architekt/ZeilenHaus';
import { ohneBericht } from '@/components/architekt/adresse';
import { bauweiseZuerich } from '@/lib/architekt/zuerich-q';
import { bewertungsBefund } from '@/lib/architekt/bewertung';
import { entwurfsgrundlage } from '@/lib/architekt/grundlage';
import { kernzoneLesen } from '@/lib/architekt/schutz';
import { ansichten, bodenBei } from '@/lib/architekt/projekt/ansicht';
import type { ZeilenProjekt } from '@/lib/architekt/projekt/zeile';
import { zeilenSchnittB } from '@/lib/architekt/projekt/zeile-bild';
import { WANDAUFBAUTEN } from '@/lib/architekt/projekt/wand';
import { regelnAusZh } from '@/lib/machbarkeit-daten';
import type { Lage, Variante } from '@/lib/architekt/typen';
import { FAELLE_OHNE_ZIFFER, fall, steiler } from '@/lib/architekt/__tests__/faelle';

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
Element.prototype.scrollTo ??= () => {};

const stadt = JSON.parse(readFileSync(`src/lib/architekt/__tests__/faelle/${FAELLE_OHNE_ZIFFER.q04}.json`, 'utf8')) as { zone: Record<string, unknown>; lage: Lage };
const zone = regelnAusZh(stadt.zone);
const gerechnet = vi.hoisted(() => ({ aufrufe: 0, ergebnis: null as unknown }));
vi.mock('@/lib/architekt/studie-daten', async o => ({ ...(await o<object>()), grundlageLaden: async () => ({ lage: stadt.lage, zone, zonen: [] }) }));
vi.mock('@/components/architekt/umgebung-am-ort', async o => ({ ...(await o<object>()), useUmgebung: () => ({ laedt: false, umgebung: null, gebaeude: null, ausfall: null, stand: 0, nochmals: () => undefined }) }));
vi.mock('@/lib/preis-herleitung', async o => ({ ...(await o<object>()), reihenLaden: async () => null }));
vi.mock('@/components/architekt/rechnen', () => ({ studieRechnen: (_: unknown, fertig: (e: unknown) => void) => { gerechnet.aufrufe++; fertig(gerechnet.ergebnis); return () => undefined; } }));

let e: Ergebnis | null = null;
const ergebnis = () => (e ??= auftragRechnen({ lage: stadt.lage, zone, dazu: [] }));
const seite = (was: JSX.Element) => render(<MemoryRouter><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{was}</QueryClientProvider></MemoryRouter>);

describe('Aui-Bericht in den Quartiererhaltungszonen', () => {
  it('die Adresse direkt geöffnet: ein Satz und der Weg zum Auitekt, keine Blätter und keine Kaufpreisempfehlung', async () => {
    gerechnet.ergebnis = ergebnis(); gerechnet.aufrufe = 0;
    const { Bericht } = await import('@/components/bericht/Bericht');
    const { container, unmount } = seite(<Bericht wert="2682500,1249500" onZurueck={() => undefined} />);
    expect(await screen.findByText('Hier gibt es noch keinen Bericht')).toBeTruthy();
    expect(container.textContent).toMatch(/Quartiererhaltungszonen der Stadt Zürich zeichnet der Aui-Bericht das Haus noch nicht/);
    expect(container.textContent).not.toMatch(/Kaufpreisempfehlung|Drucken|CHF/);
    expect(container.querySelector('.bericht-druck')).toBeNull();
    expect(gerechnet.aufrufe).toBe(0);
    unmount();
  }, 240_000);
  it('in der Studie fehlt der Knopf zum Bericht, und kein roter Satz zum Freiraum steht über dem Haus', async () => {
    gerechnet.ergebnis = ergebnis();
    const { Studie } = await import('@/components/architekt/Studie');
    const { container, unmount } = seite(<Studie wert="2682500,1249500" onZurueck={() => undefined} />);
    await waitFor(() => expect(container.textContent).toMatch(/Was die Form bestimmt/), { timeout: 60_000 });
    expect(screen.queryByRole('button', { name: /^PDF$/ })).toBeNull();
    expect(container.textContent).not.toMatch(/Mindestwerte der Jury/);
    unmount();
  }, 240_000);
  it('CALC zeigt den Knopf dort auch nicht', () => {
    const text = readFileSync('src/components/calc/Rechnung.tsx', 'utf8');
    expect(text).toMatch(/!ohneBericht\(zone\?\.abkuerzung, basis\.gemeinde\) && <button[^]{0,200}Aui-Bericht/);
    // Dieselben Zonen wie in der Rechnung der Studie.
    for (const g of ['Zürich', 'Winterthur', null]) for (const z of ['QI/5c', 'QI', 'QII/4', 'QIII/5a', 'QIII', 'Q', 'W5', 'KA', 'Z6', '', null]) expect(ohneBericht(z, g), `${z} ${g}`).toBe(!!bauweiseZuerich(z, g));
  });
});

describe('Mindestwerte der Jury', () => {
  const b = { werte: { setzung: 100, freiraum: 20, wohnwert: 80, wirtschaftlichkeit: 100, kompaktheit: 80 }, mindest: { setzung: 60, freiraum: 63, wohnwert: 40, wirtschaftlichkeit: 60, kompaktheit: 50 }, unter: ['freiraum'], gesamt: 50, saetze: { setzung: '', freiraum: 'Grösster Garten am Stück 12 m², 4 % des Grundstücks.', wohnwert: '', wirtschaftlichkeit: '', kompaktheit: '' } };
  it('im Blockrand kein roter Satz, sonst bleibt er', () => {
    expect(bewertungsBefund({ titel: 'Realistisch', bewertung: b } as unknown as Variante)).toMatch(/Freiraum 20 statt mindestens 63/);
    expect(bewertungsBefund({ titel: 'Realistisch', bewertung: b, planKoerper: [] } as unknown as Variante)).toBeNull();
  });
});

describe('Quartierplan und Gestaltungsplan', () => {
  const satz = (...texte: string[]) => {
    const f = fall('lindengarten'), lage = { ...f.lage, festlegungen: [...f.lage.festlegungen, ...texte.map(text => ({ text, anteil: 1, rechtsstatus: 'inKraft', dokument: null }))] };
    return entwurfsgrundlage({ lage, recht: f.recht, ort: null, kern: kernzoneLesen(f.recht, lage) }).schritte[2].satz;
  };
  it('ein Quartierplan regelt Landumlegung und Erschliessung, nicht Höhen und Dach (§§ 123 ff. PBG)', () => {
    const s = satz('Quartierplan: QP Probe');
    expect(s).toMatch(/Landumlegung und Erschliessung \(§§ 123 ff\. PBG\)/);
    expect(s).toMatch(/gilt die Grundordnung, ausser .* Gestaltungsplan .*§ 129 PBG/);
    expect(s).not.toMatch(/Baufelder, Höhen und Dach stehen im Plan/);
  });
  it('ein Gestaltungsplan bleibt, was er ist, auch neben einem Quartierplan', () => {
    expect(satz('Gestaltungsplan: GP Probe')).toMatch(/Baufelder, Höhen und Dach stehen im Plan, nicht in der Grundordnung/);
    expect(satz('Quartierplan: QP Probe', 'Gestaltungsplan: GP Probe')).toMatch(/Baufelder, Höhen und Dach stehen im Plan «Gestaltungsplan: GP Probe», nicht in der Grundordnung/);
  });
});

describe('Steilhang (Gelände von Tägernhügel 7 nachgestellt auf rund 54 %)', () => {
  it('kein Fenster unter dem neuen Gelände, und Ansicht und Prüfliste nennen dieselbe Aufschüttung', () => {
    let geprueft = 0;
    // Seit dem 28. Dezember auch 1.8-mal so steil: bei 54 % stehen die Häuser wegen der Abgrabung (Maur Art. 36) so hoch, dass kein Weg mehr zur Haustür führt, und es
    // gibt dort keine Aufschüttung am Zugang zu vergleichen.
    for (const steil of [2.2, 1.8]) { const f = steiler('maurHang', steil), x = auftragRechnen({ lage: f.lage, zone: f.zone, dazu: [], ohneSzenarien: true }); x.studie!.varianten.forEach((v, i) => {
      const p = x.projekte[i];
      if ('grund' in v || 'grund' in p) return;
      for (const h of p.haeuser) {
        const bilder = ansichten(h, p.wand ?? 0.4, v.ort?.gelaende, p.haeuser);
        const unten = bilder.flatMap(a => a.fenster.filter(w => Array.from({ length: Math.ceil((w.u1 - w.u0) / 0.1) + 1 }, (_, k) => Math.min(w.u1, w.u0 + k * 0.1)).some(u => bodenBei(a, u) > w.z0 + 0.2)).map(w => `${h.name} ${a.richtung} ${w.z0}`));
        // Wo sich eines nicht vermeiden lässt, ist es eine harte Verletzung, und die Variante steht nie als Vorschlag da.
        if (v.art === 'realistisch') expect(unten).toEqual([]);
        if (unten.length) expect(p.befunde.find(b => b.regel === 'Loggien und Fenster über dem Erdreich')).toMatchObject({ hart: true, ok: false });
        const auf = Math.max(0, ...bilder.flatMap(a => a.erdarbeit ?? []).filter(q => q.art === 'Aufschüttung' && q.wo === 'am Zugang').map(q => q.mass));
        const zugang = p.befunde.filter(b => /^(Weg zum Hauseingang|Stufenloser Zugang)$/.test(b.regel) && (!b.wo || b.wo === h.name)).map(b => /bis ([\d.]+) m aufgeschüttet/.exec(b.ist)).filter(Boolean);
        if (auf > 0.5 && zugang.length) { geprueft++; for (const z of zugang) expect(Number(z![1]), h.name).toBeGreaterThanOrEqual(Number(auf.toFixed(2)) - 0.005); }
      }
    }); }
    expect(geprueft).toBeGreaterThan(0);
  }, 240_000);
});

describe('Beschriftung der Schnitte', () => {
  it('Schnitt B–B: «Estrich» steht zwischen den Schrägen, nie im Dach', () => {
    const p = (ergebnis().zeilen as unknown as (ZeilenProjekt | null)[]).find(z => !!z && 'kerne' in z && !!z.dach);
    expect(p).toBeTruthy();
    // Dasselbe Haus mit einem niedrigen Dreieck unter dem First: die feste Höhe lag im Dach.
    for (const mehr of [0, 0.4, 0.8, 1.5, 3]) {
      const D = p!.dach!, q: ZeilenProjekt = { ...p!, geschosse: p!.geschosse.filter(g => !g.geschoss.unterDach || g.kurz === '1. DG'), dach: { ...D, oben: p!.geschosse.find(g => g.kurz === '1. DG')!.geschoss.bis + 1.21 + mehr } };
      const s = zeilenSchnittB(q), { container, unmount } = render(<ZeilenSchnitt p={q} />), t = container.querySelector('[data-teil="estrich"]') as SVGTextElement | null;
      const alle = [...container.querySelectorAll('svg text')].filter(x => /nicht gezählt|^Estrich$/.test(x.textContent!));
      for (const x of alle.filter(y => y === t)) {
        const innen = s.dach!.slice(s.dach!.length / 2), z = Number(x.getAttribute('data-z')), breite = Number(x.getAttribute('data-breite')), hoehe = Number(x.getAttribute('data-hoehe')), m = Number(x.getAttribute('data-x'));
        for (const c of innen.filter(y => Math.abs(y[0] - m) <= breite / 2)) expect(-c[1], `Dach über «${x.textContent}» bei ${mehr}`).toBeGreaterThanOrEqual(z + hoehe - 0.01);
      }
      if (!t || t.textContent === 'Estrich') expect(container.textContent).toMatch(/unter dem First Estrich, nicht gezählt/);
      unmount();
    }
  }, 240_000);
  it('Fassadenschnitt: keine Kote liegt auf einer anderen, auch wo Traufe und Dachboden nah beieinander liegen', () => {
    for (const [kniestock, gelaende] of [[0.9, -0.1], [0.5, -0.05], [0.2, -0.3], [1.4, -1.8]] as const) {
      const { container, unmount } = render(<Fassadenschnitt w={WANDAUFBAUTEN.putz} geschosshoehe={3} geschosse={3} kote={450} gelaende={gelaende} schraeg={{ neigung: 40, kniestock, bewohnt: true } as never} />);
      // Jede Schriftzeile als Streifen: Grundlinie und 0.11 m Höhe.
      const zeilen = [...container.querySelectorAll('[data-teil="kote"] text')].map(t => ({ y: Number(t.getAttribute('y')), text: t.textContent }));
      expect(zeilen.length).toBeGreaterThan(6);
      zeilen.forEach((a, i) => zeilen.slice(i + 1).forEach(b => expect(Math.abs(a.y - b.y), `«${a.text}» und «${b.text}» bei ${kniestock}`).toBeGreaterThanOrEqual(0.099)));
      unmount();
    }
  });
});
