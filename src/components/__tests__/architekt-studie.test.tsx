import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { studieWert, useStudieInAdresse } from '@/components/architekt/adresse';
import { useUrlSetzen, useUrlWert } from '@/hooks/use-url-wert';
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: async () => ({ data: [], error: null }) } }));
// Geholt wird in der Studie nur an einer Stelle: sie ist hier nachgestellt, alles andere (auch der Wert der Adresse) bleibt echt.
vi.mock('@/lib/architekt/studie-daten', async echt => ({ ...(await echt<typeof import('@/lib/architekt/studie-daten')>()), grundlageLaden: vi.fn() }));
import { Studie } from '@/components/architekt/Studie';
import { Lageplan } from '@/components/architekt/Lageplan';
import { auftragRechnen, LAGEPLAN_RAND, lageplanAusschnitt, lageZumRechnen } from '@/components/architekt/plan';
import { studieRechnen } from '@/components/architekt/rechnen';
import { Schnitt } from '@/components/architekt/Schnitt';
import { rahmen } from '@/lib/architekt/geometrie';
import { hauptvariante } from '@/lib/architekt/studie';
import { grundlageLaden, umkreisFuer, zielAus, zielText, type StudieGrundlage } from '@/lib/architekt/studie-daten';
import type { Lage, Variante } from '@/lib/architekt/typen';
import { FENSTER } from '@/lib/fenster';
import { m2 } from '@/lib/machbarkeit';
import { regelnAusZh } from '@/lib/machbarkeit-daten';

/**
 * Die Oberfläche der Studie (18. Dezember, Auftrag «Smart-Architekt»): was
 * der Kanton zur Parzelle liefert, steht als Lageplan mit Baufeld und
 * Häusern da, in zwei Varianten, jede Zahl mit ihrer Fundstelle, und
 * zuunterst der Satz, was die Studie ist und worauf sie steht.
 *
 * Die Fälle sind die Antworten des Kantons vom 18. Dezember 2026, wie sie
 * lage-daten.ts geholt hat; gerechnet wird hier wirklich. Geprüft wird die
 * Seite, nicht die Rechnung: jede erwartete Zahl kommt aus studie.ts, damit
 * dieser Test nicht bricht, wenn die Rechnung genauer wird.
 */
const fall = (name: string): StudieGrundlage => {
  const f = JSON.parse(readFileSync(`src/lib/architekt/__tests__/faelle/${name}.json`, 'utf8')) as { zone: Record<string, unknown>; lage: Lage };
  return { lage: f.lage, zone: regelnAusZh(f.zone), ohneZone: null };
};
const KLOTEN = 'kloten-neubrunnenstrasse-15', BUELACH = 'buelach-alte-winterthurerstrasse-5';
/** Was die Seite rechnen lässt: dieselbe Lage, dieselbe Zone, dieselben Nachbarn. */
const rechnen = (name: string, dazu: string[] = []) => { const g = fall(name); return auftragRechnen({ lage: g.lage, zone: g.zone!, dazu }).studie!; };
const de = (n: number) => n.toLocaleString('de-CH', { maximumFractionDigits: 0 });
const variante = (s: ReturnType<typeof rechnen>, art: Variante['art']) => s.varianten.find(x => x.art === art && !('grund' in x)) as Variante;
const laden = vi.mocked(grundlageLaden);

beforeAll(() => {
  // jsdom kennt ihn nicht; die Reiter und der Lageplan messen damit ihre Breite.
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  // Die Reiter rollen den gewählten ins Bild; jsdom kann nicht rollen.
  Element.prototype.scrollTo ??= () => {};
});
// Mit Klammern: gäbe die Funktion den Nachsteller zurück, riefe vitest ihn nach jedem Test zum Aufräumen auf.
beforeEach(() => { laden.mockReset(); });

function Adresse() {
  const o = useLocation();
  return <output data-testid="adresse">{o.search}</output>;
}
function zeigen(wert: string, suche = '') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const zurueck = vi.fn();
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[`/calc?studie=${wert}${suche}`]}>
        <Studie wert={wert} onZurueck={zurueck} />
        <Adresse />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { zurueck };
}
/** Bis die Studie gerechnet ist: sie rechnet erst nach dem ersten Bild. */
const fertig = () => screen.findByText(/Volumenstudie, ersetzt kein Baugesuch\. Grundlagen:/, {}, { timeout: 8000 });
const text = () => document.body.textContent ?? '';
/** Die Überzeile, wie sie auf dem Schirm steht: ohne das, was nur gedruckt wird. */
const ueberzeile = () => {
  const p = screen.getByRole('heading', { level: 1 }).parentElement!.querySelector('p')!.cloneNode(true) as HTMLElement;
  p.querySelectorAll('.print\\:inline').forEach(x => x.remove());
  return p.textContent;
};

describe('Studie: die Seite', () => {
  it('Neubrunnenstrasse 15 in Kloten: Satz mit Zahl, vier Tafeln in ihrer Reihenfolge, jede Zahl mit Fundstelle', async () => {
    laden.mockResolvedValue(fall(KLOTEN));
    zeigen('CH707705790812');
    // Zuerst steht, was geholt wird: die Seite wartet nicht leer.
    expect(text()).toContain('Holt Vermessung, Zonenplan und Baulinien beim Kanton');
    const schluss = await fertig();
    expect(schluss.textContent).toContain('Amtliche Vermessung und ÖREB-Kataster des Kantons Zürich');
    expect(schluss.textContent).toContain('Bau- und Zonenordnung der Stadt Kloten');
    expect(laden).toHaveBeenCalledWith({ egrid: 'CH707705790812' }, expect.anything());

    expect(ueberzeile()).toBe('Auitekt · Parzelle 1766 · Kloten');
    // Der Titel ist ein Satz mit der Zahl der Variante, die zählt.
    const soll = rechnen(KLOTEN), haupt = hauptvariante(soll)!;
    const titel = screen.getByRole('heading', { level: 1 }).textContent!;
    expect(titel).toMatch(/^[\d']+ m² Hauptnutzfläche in (einem Haus|zwei Häusern|drei Häusern) mit \d+ Vollgeschoss(en)?( und Attika)?$/);
    expect(titel.startsWith(`${m2(haupt.hnf)} Hauptnutzfläche`)).toBe(true);
    expect(titel).toContain(`mit ${haupt.vollgeschosse} Vollgeschoss`);
    expect(text()).toContain(haupt.satz);
    expect(text()).not.toMatch(/NaN|undefined|\[object Object\]/);

    const tafeln = screen.getAllByRole('heading', { level: 2 }).map(h => h.textContent);
    expect(tafeln.filter(t => ['Lageplan', 'Varianten', 'Baurecht', 'Grenzen und Abstände'].includes(t ?? ''))).toEqual(['Lageplan', 'Varianten', 'Baurecht', 'Grenzen und Abstände']);
    // Dazwischen die Nachbarn, die sich dazunehmen lassen.
    expect(tafeln.indexOf('Nachbarn dazunehmen')).toBe(tafeln.indexOf('Varianten') + 1);

    // Die Fundstellen: Grundmasse aus Art. 19, Abstände aus Art. 54 der Bauordnung Kloten.
    const baurecht = screen.getByRole('heading', { level: 2, name: /^Baurecht/ }).closest('section')!;
    expect(baurecht.textContent).toContain('amtlich · Bauordnung Kloten, Art. 19');
    expect(baurecht.textContent).toMatch(/amtlich · Bauordnung Kloten, Art\. 54/);
    expect(within(baurecht).getAllByText(/^(Dichte|Geschosse und Höhe|Abstände|Recht)$/).map(x => x.textContent)).toEqual(['Dichte', 'Geschosse und Höhe', 'Abstände', 'Recht']);
    // Ein Verweis je Erlass, nicht einer je Zeile.
    const verweise = within(baurecht).getAllByRole('link', { name: /Erlass öffnen/ });
    expect(verweise).toHaveLength(1);
    expect(verweise[0]).toHaveAttribute('href', 'https://oerebdocs.zh.ch/getDoc?docid=5484');

    // Was vom Grundstück abgeht, bis zum Baufeld; die Grenze Stück um Stück.
    const grenzen = screen.getByRole('heading', { level: 2, name: /^Grenzen und Abstände/ }).closest('section')!;
    expect(haupt.baufeld.abzuege.map(a => a.titel)).toContain('Vor der Verkehrsbaulinie');
    for (const a of haupt.baufeld.abzuege) expect(grenzen.textContent).toContain(`${a.titel}− ${m2(a.m2)}`);
    expect(grenzen.textContent).toContain(`Bleibt als Baufeld${m2(haupt.baufeld.m2)}`);
    expect(grenzen.textContent).toMatch(/Strasse \(Parzelle \d+\) · [\d.]+ m lang/);
    expect(grenzen.textContent).toContain('Verkehrsbaulinie');

    // Jeder Link nach aussen geht in einen neuen Tab, über FENSTER.
    const links = [...document.querySelectorAll('a[target]')];
    expect(links.length).toBeGreaterThan(0);
    for (const a of links) expect(Object.values(FENSTER)).toContain(a.getAttribute('target'));
  });

  it('die Kennzahlen folgen der gewählten Variante: «Maximal» ändert Geschossfläche und Hauptnutzfläche', async () => {
    laden.mockResolvedValue(fall(KLOTEN));
    zeigen('CH707705790812');
    await fertig();
    // Die Kennzahl steht zuerst; weiter unten nennt die Liste dieselbe Grösse mit ihrer Herkunft.
    const kennzahl = (titel: string) => screen.getAllByText(titel)[0].parentElement!.textContent!.replace(titel, '');
    const soll = rechnen(KLOTEN), real = variante(soll, 'realistisch'), max = variante(soll, 'maximal');
    expect(m2(max.hnf)).not.toBe(m2(real.hnf));
    // Die Hauptnutzfläche steht im Satz oben und in der Liste der Variante, nicht noch als Kennzahl; dort steht, wie weit die Ziffer genutzt ist.
    const anteil = (v: Variante) => `${de((v.ziffer.erreicht / v.ziffer.zulaessig) * 100)} %`;
    expect(kennzahl('Ausnützung genutzt')).toBe(anteil(real));
    expect(text()).toContain(`Hauptnutzfläche${m2(real.hnf)}`);
    expect(kennzahl('Grundstück')).toBe(m2(soll.lage.parzelle.flaeche));
    expect(kennzahl('Geschossfläche über Boden (SIA 416)')).toBe(m2(real.gf));
    expect(screen.getByRole('tab', { name: 'Realistisch' })).toHaveAttribute('aria-selected', 'true');
    const mitUnter = (v: Variante) => v.koerper[0].geschosse.some(x => x.art === 'unter');
    expect(!!document.querySelector('[data-teil="unter"]')).toBe(mitUnter(real));

    fireEvent.click(screen.getByRole('tab', { name: 'Maximal' }));
    expect(text()).toContain(`Hauptnutzfläche${m2(max.hnf)}`);
    expect(kennzahl('Ausnützung genutzt')).toBe(anteil(max));
    expect(kennzahl('Geschossfläche über Boden (SIA 416)')).toBe(m2(max.gf));
    expect(text()).toContain(max.satz);
    // Der Schnitt zeigt das Untergeschoss unter der Bodenlinie.
    expect(!!document.querySelector('[data-teil="unter"]')).toBe(mitUnter(max));
    // Der Satz oben bleibt bei der Variante, die zählt.
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain(m2(real.hnf));
  });

  it('ein angekreuzter Nachbar steht in der Adresse, und die Studie rechnet das gemeinsame Projekt', async () => {
    laden.mockResolvedValue(fall('kloten-dietlikerstrasse-50'));
    zeigen('CH357008770511');
    await fertig();
    expect(ueberzeile()).toBe('Auitekt · Parzelle 2055 · Kloten');
    const kreuz = screen.getByRole('checkbox', { name: /^Parzelle 2056 · 739 m² · \d+ m gemeinsame Grenze$/ });
    // Die Zeile ist die Tippfläche: das Kästchen steht in seiner Beschriftung, 44 px hoch.
    expect(kreuz.closest('label')!.className).toContain('min-h-11');
    fireEvent.click(kreuz);
    expect(screen.getByTestId('adresse').textContent).toContain('dazu=2056');
    await screen.findByRole('heading', { level: 2, name: 'Gemeinsames Projekt mit Parzelle 2056' }, { timeout: 8000 });
    expect(ueberzeile()).toBe('Auitekt · Parzellen 2055 und 2056 · Kloten');
    expect(text()).toContain('Rechnet, als gehörten die Parzellen zusammen: die Grenze dazwischen fällt weg.');
    // Titel und Grundstück gelten jetzt für beide Parzellen zusammen.
    const zusammen = hauptvariante(rechnen('kloten-dietlikerstrasse-50', ['2056']))!;
    expect(screen.getByRole('heading', { level: 1 }).textContent!.startsWith(`${m2(zusammen.hnf)} Hauptnutzfläche`)).toBe(true);
    expect(screen.getAllByText('Grundstück')[0].parentElement!.textContent).toBe(`Grundstück${m2(zusammen.grundstueckM2)}`);
    expect(text()).not.toMatch(/NaN|undefined|\[object Object\]/);
  }, 20000);

  it('Bülach nennt keine Vollgeschosse: ihre Zahl steht als Annahme da', async () => {
    laden.mockResolvedValue(fall(BUELACH));
    zeigen('CH819998497739');
    await fertig();
    expect(ueberzeile()).toBe('Auitekt · Parzelle 374 · Bülach');
    const annahmen = screen.getByText('Annahmen').closest('details')!;
    const soll = rechnen(BUELACH), v = hauptvariante(soll)!;
    expect(soll.recht.vollgeschosse).toBeNull();
    const a = v.annahmen.find(x => x.titel === 'Vollgeschosse')!;
    expect(a.wert).toMatch(/^\d+, so viele passen in [\d.]+ m Gebäudehöhe$/);
    expect(annahmen.textContent).toContain(`Vollgeschosse${a.wert}`);
    expect(annahmen.textContent).toContain('Annahme: die Bauordnung legt keine Zahl fest');
    // In der Liste der Variante steht die Zahl mit demselben Grund, nicht als amtlich.
    expect(text()).toContain(`Vollgeschosse${v.vollgeschosse}Annahme: die Bauordnung legt keine Zahl fest; ${a.wert.replace(/^\d+, /, '')}`);
    // Baumasse statt Ausnützung, in Kubikmetern.
    expect(v.ziffer.art).toBe('BMZ');
    expect(text()).toContain(`Anrechenbar an die Baumasse${de(v.ziffer.erreicht)} von ${de(v.ziffer.zulaessig)} m³`);
    expect(text()).not.toMatch(/NaN|undefined|\[object Object\]/);
  });

  it('ohne Zone rechnet nichts: die Seite sagt es und bietet an, es nochmals zu versuchen', async () => {
    laden.mockResolvedValue({ lage: fall(KLOTEN).lage, zone: null, ohneZone: 'antwortet-nicht' });
    zeigen('CH707705790812');
    expect(await screen.findByText('Der Zonenplan des Kantons antwortet nicht: ohne Zone lässt sich nichts rechnen.')).toBeInTheDocument();
    expect(text()).not.toContain('Grundlagen:');
    fireEvent.click(screen.getByRole('button', { name: 'Nochmals versuchen' }));
    expect(laden).toHaveBeenCalledTimes(2);
  });

  it('führt der Zonenplan am Ort keine Zone, sagt die Seite das, nicht «antwortet nicht»', async () => {
    laden.mockResolvedValue({ lage: fall(KLOTEN).lage, zone: null, ohneZone: 'keine' });
    zeigen('CH707705790812');
    expect(await screen.findByText('An diesem Ort führt der Zonenplan des Kantons keine Zone: ohne Zone lässt sich nichts rechnen.')).toBeInTheDocument();
  });

  it('reicht ein dazugenommener Nachbar über den geholten Umkreis hinaus, holt die Seite die Umgebung weiter', async () => {
    const g = fall(KLOTEN);
    // Ein Nachbar, dessen fernes Ende 70 m von der Parzelle liegt: der Umkreis von 40 m reicht dafür nicht.
    const [x0, y0, x1] = (() => { const r = g.lage.parzelle.umriss[0][0]; const xs = r.map(p => p[0]), ys = r.map(p => p[1]); return [Math.max(...xs), Math.min(...ys), Math.max(...xs) + 70]; })();
    const fern = { nummer: '9999', egrid: null, bfs: null, flaeche: 700, umriss: [[[[x0, y0], [x1, y0], [x1, y0 + 10], [x0, y0 + 10]]]] } as Lage['nachbarn'][number];
    expect(umkreisFuer(g.lage, [])).toBeNull();
    expect(umkreisFuer({ ...g.lage, nachbarn: [...g.lage.nachbarn, fern] }, ['9999'])).toBeGreaterThanOrEqual(110);
    laden.mockResolvedValue({ ...g, lage: { ...g.lage, nachbarn: [...g.lage.nachbarn, fern] } });
    zeigen('CH707705790812', '&dazu=9999');
    await fertig();
    await waitFor(() => expect(laden.mock.calls.some(c => typeof c[2] === 'number' && c[2] >= 110)).toBe(true));
  });

  it('«Auitekt» heisst es nur auf dem Schirm: das gedruckte PDF heisst «Volumenstudie»', async () => {
    laden.mockResolvedValue(fall(KLOTEN));
    zeigen('CH707705790812');
    await fertig();
    const zeile = screen.getByRole('heading', { level: 1 }).parentElement!.querySelector('p')!;
    const schirm = zeile.querySelector('.print\\:hidden')!, druck = zeile.querySelector('.print\\:inline')!;
    expect(schirm.textContent).toBe('Auitekt');
    expect(druck.textContent).toBe('Volumenstudie');
    expect(druck.className).toContain('hidden');
    // Ausser in der Überzeile steht der Name nirgends: der Satz am Schluss und der Name der Datei bleiben «Volumenstudie».
    expect(text().split('Auitekt').length - 1).toBe(1);
    expect(text()).toContain('Volumenstudie, ersetzt kein Baugesuch.');
  });

  it('wo der Kanton keine Parzelle führt, steht das da; «Zurück» ruft den Aufrufer', async () => {
    laden.mockResolvedValue(null);
    const { zurueck } = zeigen('2600000,1200000');
    expect(await screen.findByText(/Für diesen Ort führt der Kanton Zürich keine Parzelle\. Die Studie gibt es vorerst nur im Kanton Zürich\./)).toBeInTheDocument();
    expect(laden).toHaveBeenCalledWith({ punkt: [2600000, 1200000] }, expect.anything());
    fireEvent.click(screen.getAllByRole('button', { name: 'Zurück' })[0]);
    expect(zurueck).toHaveBeenCalledTimes(1);
  });

  it('ein Wert, der weder EGRID noch Punkt ist, fragt den Kanton gar nicht', () => {
    zeigen('irgendwas');
    expect(text()).toContain('Für diesen Ort führt der Kanton Zürich keine Parzelle.');
    expect(laden).not.toHaveBeenCalled();
  });

  it('ein Fehler beim Laden ist rot und lässt sich wiederholen', async () => {
    laden.mockRejectedValue(new Error('Die Parzelle liess sich beim Kanton Zürich nicht laden (Amtliche Vermessung).'));
    zeigen('CH707705790812');
    const meldung = await screen.findByText(/Die Grundlagen liessen sich nicht laden\./);
    expect(meldung.className).toContain('text-destructive');
    expect(screen.getByRole('button', { name: 'Nochmals versuchen' })).toBeInTheDocument();
  });
});

describe('Studie: Lageplan und Schnitt', () => {
  const studie = rechnen(KLOTEN);
  const v = hauptvariante(studie)!;

  it('der Lageplan zeichnet Grundstück, Baufeld und Haus, und sein Ausschnitt umfasst das Grundstück', () => {
    render(<Lageplan lage={studie.lage} feld={v.baufeld} koerper={v.koerper} titel="Lageplan" />);
    const bild = screen.getByRole('img', { name: 'Lageplan' });
    for (const teil of ['grundstueck', 'baufeld', 'haus', 'baulinie', 'strassen', 'massstab', 'nord']) {
      expect(bild.querySelector(`[data-teil="${teil}"]`), teil).not.toBeNull();
    }
    for (const teil of ['grundstueck', 'baufeld', 'haus']) expect(bild.querySelector(`path[data-teil="${teil}"]`)!.getAttribute('d')).toMatch(/^M[\d.,-]+L/);
    // Die Häuser auf dem Grundstück würden abgebrochen: gestrichelt.
    expect(bild.querySelectorAll('[data-teil="bestand"]').length).toBeGreaterThan(0);
    expect(bild.querySelector('[data-teil="bestand"]')!.getAttribute('stroke-dasharray')).toBeTruthy();
    // Der Ausschnitt in Metern: das Grundstück mit zwölf Metern Rand, Norden oben.
    const [x0, y0, x1, y1] = rahmen(v.baufeld.grundstueck);
    expect(lageplanAusschnitt(v.baufeld.grundstueck)).toEqual([x0 - LAGEPLAN_RAND, y0 - LAGEPLAN_RAND, x1 + LAGEPLAN_RAND, y1 + LAGEPLAN_RAND]);
    const [links, oben, breite, hoehe] = bild.getAttribute('viewBox')!.split(' ').map(Number);
    expect(links).toBeLessThanOrEqual(0);
    expect(oben).toBeLessThanOrEqual(0);
    expect(links + breite).toBeGreaterThanOrEqual(x1 - x0 + 2 * LAGEPLAN_RAND - 0.01);
    expect(oben + hoehe).toBeGreaterThanOrEqual(y1 - y0 + 2 * LAGEPLAN_RAND - 0.01);
    expect(bild.getAttribute('preserveAspectRatio')).toBe('xMidYMid meet');
    // Jeder Punkt des Grundstücks liegt im Bild.
    const punkte = bild.querySelector('path[data-teil="grundstueck"]')!.getAttribute('d')!.match(/-?[\d.]+,-?[\d.]+/g)!.map(p => p.split(',').map(Number));
    for (const [x, y] of punkte) {
      expect(x).toBeGreaterThanOrEqual(links); expect(x).toBeLessThanOrEqual(links + breite);
      expect(y).toBeGreaterThanOrEqual(oben); expect(y).toBeLessThanOrEqual(oben + hoehe);
    }
    expect(bild.querySelectorAll('path[data-teil="haus"]')).toHaveLength(v.koerper.length);
    expect(document.body.textContent).toContain('Quelle: Amtliche Vermessung, Kanton Zürich');
    for (const zeichen of ['Grundstück', 'Baufeld', 'Verkehrsbaulinie']) expect(document.body.textContent).toContain(zeichen);
  });

  it('der Schnitt stapelt die Geschosse, nennt die Koten und zeigt die zulässige Höhe', () => {
    const { unmount } = render(<Schnitt koerper={v.koerper[0]} hoehe={studie.recht.hoehe} />);
    const haus = v.koerper[0];
    const zahl = (art: string) => haus.geschosse.filter(x => x.art === art).length;
    expect(zahl('voll')).toBe(v.vollgeschosse);
    expect(document.querySelectorAll('[data-teil="voll"]')).toHaveLength(zahl('voll'));
    expect(document.querySelectorAll('[data-teil="attika"]')).toHaveLength(zahl('attika'));
    expect(document.querySelector('[data-teil="boden"]')).not.toBeNull();
    // Je Geschossdecke eine Kote ab Erdgeschossboden, von unten nach oben.
    const koten = [...document.querySelectorAll('[data-teil="kote"] text')].map(t => t.textContent);
    expect(koten[0]).toBe('±0.00');
    expect(koten).toHaveLength(haus.geschosse.length + 1);
    expect(koten[koten.length - 1]).toBe(`+${Math.max(...haus.geschosse.map(x => x.bis)).toFixed(2)}`);
    // Die zulässige Höhe der Zone, mit ihrem Namen.
    const hoehe = studie.recht.hoehe!;
    expect(document.querySelector('[data-teil="hoehe"] line')!.getAttribute('stroke-dasharray')).toBeTruthy();
    expect(document.querySelector('[data-teil="hoehe"]')!.textContent!.replace(/\s/g, '')).toBe(`${hoehe.name}${hoehe.wert.toLocaleString('de-CH', { maximumFractionDigits: 1 })}m`);
    // Das Attika ist schmaler als das Haus: es springt zurück.
    const breite = (teil: string) => Number(document.querySelector(`[data-teil="${teil}"] rect`)!.getAttribute('width'));
    if (zahl('attika')) expect(breite('attika')).toBeLessThan(breite('voll'));
    unmount();

    // Ein Untergeschoss liegt unter der Bodenlinie, mit einer Kote unter null.
    const max = variante(studie, 'maximal');
    const unter = max.koerper[0].geschosse.filter(x => x.art === 'unter');
    render(<Schnitt koerper={max.koerper[0]} hoehe={studie.recht.hoehe} />);
    expect(document.querySelectorAll('[data-teil="unter"]')).toHaveLength(unter.length);
    if (unter.length) {
      expect([...document.querySelectorAll('[data-teil="kote"] text')][0].textContent).toBe(`−${Math.abs(unter[0].von).toFixed(2)}`);
      const y = (wahl: string) => Number(document.querySelector(wahl)!.getAttribute(wahl.includes('rect') ? 'y' : 'y1'));
      expect(y('[data-teil="unter"] rect')).toBeGreaterThanOrEqual(y('[data-teil="boden"]') - 0.01);
    }
  });
});

describe('Studie: wie gerechnet wird', () => {
  it('ein dazugenommener Nachbar behält seinen ganzen Umriss, alle anderen werden gekürzt', () => {
    const { lage } = fall('kloten-dietlikerstrasse-50');
    // Der Nachbar mit vielen Zwischenpunkten, wie ihn der Kanton liefert: ein Bogen aus Sehnen von einem Zentimeter Pfeilhöhe.
    const roh: Lage = { ...lage, nachbarn: lage.nachbarn.map(n => ({ ...n, umriss: n.umriss.map(v => v.map(r => r.flatMap((p, i) => {
      const q = r[(i + 1) % r.length];
      return [p, [(p[0] + q[0]) / 2 + 0.001, (p[1] + q[1]) / 2 + 0.001] as [number, number]];
    }))) })) };
    const punkte = (l: Lage, nr: string) => l.nachbarn.find(n => n.nummer === nr)!.umriss.flat(2).length;
    const kurz = lageZumRechnen(roh, ['2056']);
    expect(punkte(kurz, '2056')).toBe(punkte(roh, '2056'));
    expect(punkte(kurz, '2054')).toBeLessThan(punkte(roh, '2054'));
    // Die Hauptparzelle bleibt, wie sie ist: an ihr hängt die Rechnung.
    expect(kurz.parzelle).toEqual(roh.parzelle);
  });

  it('ein Fehler der Rechnung kommt als Meldung zurück, nicht als Absturz', () => {
    const g = fall(KLOTEN);
    const kaputt = { ...g.lage, parzelle: { ...g.lage.parzelle, umriss: null as never } };
    const e = auftragRechnen({ lage: kaputt, zone: g.zone!, dazu: [] });
    expect(e.studie).toBeNull();
    expect(typeof e.fehler).toBe('string');
  });

  it('wer abbricht, bekommt kein Ergebnis mehr; sonst kommt es genau einmal', async () => {
    const g = fall('maur-kehlhofstrasse-22');
    const fertig = vi.fn();
    studieRechnen({ lage: g.lage, zone: g.zone!, dazu: [] }, fertig)();
    const zweites = vi.fn();
    studieRechnen({ lage: g.lage, zone: g.zone!, dazu: [] }, zweites);
    await vi.waitFor(() => expect(zweites).toHaveBeenCalledTimes(1), { timeout: 8000 });
    expect(zweites.mock.calls[0][0].studie.lage.parzelle.nummer).toBe(g.lage.parzelle.nummer);
    expect(fertig).not.toHaveBeenCalled();
  });

  it('gerechnet wird neben der Seite, und der Programmteil dafür ruft sich nicht selbst', () => {
    const rechnen = readFileSync('src/components/architekt/rechnen.ts', 'utf8');
    expect(rechnen).toContain("new Worker(new URL('./rechnen.worker.ts', import.meta.url), { type: 'module' })");
    // Fällt der Programmteil aus, rechnet die Seite selbst.
    expect(rechnen).toMatch(/neben\.onerror = ersatz/);
    const neben = readFileSync('src/components/architekt/rechnen.worker.ts', 'utf8');
    expect(neben).toContain("from '@/components/architekt/plan'");
    expect(neben).not.toMatch(/rechnen'|new Worker/);
  });
});

describe('Studie: wie sie geöffnet wird', () => {
  const index = readFileSync('src/pages/Index.tsx', 'utf8');
  it('sie kommt erst mit ihrem Aufruf und steht an der Stelle des Reiters', () => {
    expect(index).toContain("nachladen(() => import('@/components/architekt/Studie'), 'Studie')");
    expect(index).toContain('const { studie, schliessen: studieSchliessen } = useStudieInAdresse();');
    expect(index).toMatch(/<Auffang key=\{studie\} bereich="Auitekt">\s*<Suspense[^]*?<Studie wert=\{studie\} onZurueck=\{studieSchliessen\} \/>/);
    // Unter der Studie bleibt nur CALC bestehen (Eingaben von Hand), unsichtbar; die Karten füllen den Schirm nicht mehr.
    expect(index).toContain("{(!studie || active === 'calc') && (");
    expect(index).toContain("<div className={studie ? 'hidden' : 'contents'}>");
    expect(index).toContain("const karteAktiv = !studie && (active === 'karte' || active === 'karte3d');");
    // Der Rahmen der Seite zieht die Rechnung nicht nach: sie hängt nur an der Studie.
    // (Kommentare dürfen sie nennen; importiert wird von dort nichts.)
    expect(readFileSync('src/components/architekt/adresse.ts', 'utf8')).not.toMatch(/from '[^']*(lib\/architekt|polygon)/);
  });

  // Ein kleiner Rahmen wie Index: öffnen, Nachbarn an- und abwählen, schliessen; die Adresse steht daneben.
  function Probe() {
    const { studie, schliessen } = useStudieInAdresse();
    const setzen = useUrlSetzen();
    const [dazu, setDazu] = useUrlWert('dazu', '');
    const ort = useLocation();
    return (
      <div>
        <output data-testid="ort">{ort.pathname}{ort.search}</output>
        <button type="button" onClick={() => setzen({ studie: 'CH707705790812' })}>öffnen</button>
        <button type="button" onClick={() => setDazu(dazu ? '' : '2056')}>Nachbar</button>
        {studie && <button type="button" onClick={schliessen}>schliessen</button>}
      </div>
    );
  }
  const probe = (start: string) => render(<MemoryRouter initialEntries={[start]}><Probe /></MemoryRouter>);
  const ort = () => screen.getByTestId('ort').textContent;
  const tippen = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

  it('«Zurück» schliesst die Studie in einem Schritt, auch nach an- und abgewählten Nachbarn', async () => {
    // In der Seite geöffnet, nichts gewählt: ein Schritt zurück.
    const a = probe('/calc?neu=Musterweg+1');
    tippen('öffnen');
    expect(ort()).toBe('/calc?neu=Musterweg+1&studie=CH707705790812');
    tippen('schliessen');
    await vi.waitFor(() => expect(ort()).toBe('/calc?neu=Musterweg+1'));
    a.unmount();

    // Einen Nachbarn gewählt: beide Werte gehen, der Rest der Adresse bleibt.
    const b = probe('/calc?neu=Musterweg+1');
    tippen('öffnen'); tippen('Nachbar');
    await vi.waitFor(() => expect(ort()).toBe('/calc?neu=Musterweg+1&studie=CH707705790812&dazu=2056'));
    tippen('schliessen');
    await vi.waitFor(() => expect(ort()).toBe('/calc?neu=Musterweg+1'));
    b.unmount();

    // Gewählt und wieder abgewählt: ein Schritt zurück führte zum Kreuz zurück, und die Studie bliebe offen.
    const c = probe('/calc');
    tippen('öffnen'); tippen('Nachbar');
    await vi.waitFor(() => expect(ort()).toContain('dazu=2056'));
    tippen('Nachbar');
    await vi.waitFor(() => expect(ort()).toBe('/calc?studie=CH707705790812'));
    tippen('schliessen');
    await vi.waitFor(() => expect(ort()).toBe('/calc'));
    c.unmount();

    // Über einen Link direkt geöffnet, mit und ohne Nachbarn.
    const d = probe('/calc?studie=CH357008770511&dazu=2056');
    tippen('schliessen');
    await vi.waitFor(() => expect(ort()).toBe('/calc'));
    d.unmount();
    probe('/karte?studie=CH357008770511');
    tippen('schliessen');
    await vi.waitFor(() => expect(ort()).toBe('/karte'));
  });

  it('der Knopf steht in CALC und in der Objektansicht, nur im Kanton Zürich', () => {
    const calc = readFileSync('src/components/calc/Rechnung.tsx', 'utf8');
    expect(calc).toContain("basis.kanton === 'ZH' ? studieWert({ egrid: basis.egrid, punkt: lage?.punkt }) : null");
    // CALC lädt die Flächenrechnung der Studie nicht mit: weder direkt noch über einen Helfer von dort.
    expect(calc).not.toMatch(/from '@\/lib\/architekt/);
    expect(calc).toContain('onClick={() => setStudie(studieZiel)}>Auitekt</button>');
    const objekt = readFileSync('src/components/PropertyDetailDialog.tsx', 'utf8');
    expect(objekt).toContain("data.kanton === 'ZH' && data.egrid &&");
    expect(objekt).toContain('setzen({ parzelle: null, studie: data.egrid })}>Auitekt</button>');
    // Bei der Machbarkeit, nicht in der Reihe der fremden Links; schwarz bleibt «Kaufpreis kalkulieren».
    expect(objekt.indexOf('>Auitekt</button>')).toBeGreaterThan(objekt.indexOf('<Machbarkeit parzelle={data} />'));
    expect(objekt).toMatch(/className=\{KNOPF\} onClick=\{\(\) => setzen\(\{ parzelle: null, studie/);
  });

  it('was der Knopf in die Adresse schreibt, liest die Studie wieder', () => {
    expect(zielAus(zielText({ egrid: 'CH707705790812' })!)).toEqual({ egrid: 'CH707705790812' });
    expect(zielAus(zielText({ egrid: null, punkt: [2685858.2, 1255488.7] })!)).toEqual({ punkt: [2685858, 1255489] });
    expect(zielText({ egrid: null, punkt: null })).toBeNull();
    // Der Knopf in CALC schreibt den Wert mit seinem eigenen Helfer: er muss genau dasselbe schreiben.
    for (const z of [{ egrid: 'CH707705790812' }, { egrid: 'CH707705790812', punkt: [2685858.2, 1255488.7] as [number, number] }, { egrid: null, punkt: [2685858.5, 1255488.4] as [number, number] }, { egrid: null, punkt: null }, {}]) {
      expect(studieWert(z)).toBe(zielText(z));
    }
  });

  it('die Studie kennt keine Eigentümer', () => {
    for (const datei of ['Studie', 'Lageplan', 'Schnitt']) {
      expect(readFileSync(`src/components/architekt/${datei}.tsx`, 'utf8')).not.toMatch(/owner|eigentuemer|Eigentümer/i);
    }
  });
});
