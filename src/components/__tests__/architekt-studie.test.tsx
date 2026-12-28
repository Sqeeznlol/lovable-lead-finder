import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { studieWert, useStudieInAdresse } from '@/components/architekt/adresse';
import { useUrlSetzen, useUrlWert } from '@/hooks/use-url-wert';
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: async () => ({ data: [], error: null }) } }));
// Geholt wird in der Studie nur an einer Stelle: sie ist hier nachgestellt, alles andere (auch der Wert der Adresse) bleibt echt.
// Das Profil des Bundes wird im Test nicht abgerufen: der Schnitt nimmt dann die Höhen an den Ecken, und sagt es.
vi.mock('@/lib/architekt/studie-daten', async echt => ({ ...(await echt<typeof import('@/lib/architekt/studie-daten')>()), grundlageLaden: vi.fn() }));
// Die Dächer der Nachbarn werden im Test nicht geholt: jeder Test sagt, was swissBUILDINGS3D antwortet.
vi.mock('@/lib/architekt/umgebung-holen', () => ({ umgebungHolen: vi.fn(async () => ({ gebaeude: [], stand: 'Test', kacheln: 1 })) }));
import { umgebungHolen } from '@/lib/architekt/umgebung-holen';
import { DAECHER_LAEDT } from '@/components/architekt/umgebung-am-ort';
import { Studie } from '@/components/architekt/Studie';
import { Lageplan } from '@/components/architekt/Lageplan';
import { auftragRechnen, LAGEPLAN_RAND, lageplanAusschnitt, lageZumRechnen } from '@/components/architekt/plan';
import { studieRechnen } from '@/components/architekt/rechnen';
import { Schnitt } from '@/components/architekt/Schnitt';
import { achseDurch, blickText, grundstueckAufAchse } from '@/components/architekt/schnitt-daten';
import { rahmen } from '@/lib/architekt/geometrie';
import { hauptvariante, hnfFuerSeite } from '@/lib/architekt/studie';
import { standVon } from '@/lib/architekt/projekt/stand';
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
// Fristen: ein Prüffall rechnet 10 bis 90 Sekunden, manche Tests rechnen ihn dreimal, und neben anderen Läufen dauert es doppelt so lang.
/** Die Hauptnutzfläche, die die Seite nennt: die des gezeichneten Projekts, sonst die Schätzung (Julians PDF von Lachen). */
const aufSeite = (name: string, art: Variante['art'], dazu: string[] = []) => {
  const g = fall(name), e = auftragRechnen({ lage: g.lage, zone: g.zone!, dazu });
  return standVon({ studie: e.studie!, projekte: e.projekte, szenarien: e.szenarien }, art)!;
};
const hnfAufSeite = (name: string, art: Variante['art'], dazu: string[] = []) => {
  const st = aufSeite(name, art, dazu);
  return hnfFuerSeite(st.variante!, st.projekt?.flaechen.HNF ?? null).wert;
};
const variante = (s: ReturnType<typeof rechnen>, art: Variante['art']) => s.varianten.find(x => x.art === art && !('grund' in x)) as Variante;
const laden = vi.mocked(grundlageLaden);
const messen = vi.mocked(umgebungHolen);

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

// Die ganze Seite in jsdom: seit den Plänen nach echtem Vorbild (Möbel, Stempel, Fassadenschnitt) gut 5 Sekunden je
// Durchgang, schon vorher 4.8; die Frist misst hier nicht das Tempo auf einem Gerät.
describe('Studie: die Seite', { timeout: 60_000 }, () => {
  it('Lindengartenstrasse 6: wartet ruhig auf die Dächer der Nachbarn, dann Satteldach in Titel, Schnitt und Grundriss', async () => {
    laden.mockResolvedValue(fall('kloten-lindengartenstrasse-6'));
    const roh = JSON.parse(readFileSync('src/lib/architekt/__tests__/umgebung/kloten.json', 'utf8'));
    let da!: (x: Awaited<ReturnType<typeof umgebungHolen>>) => void;
    messen.mockReturnValueOnce(new Promise(r => { da = r; }));
    zeigen('CH510508087723');
    await screen.findByText(DAECHER_LAEDT);
    expect(text()).not.toMatch(/Flachdach|Attika/);
    da({ gebaeude: roh.gebaeude, stand: 'swissBUILDINGS3D 3.0', kacheln: 9 });
    await fertig();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/4 Vollgeschossen und Dachgeschoss$/);
    expect(document.querySelector('[data-teil="dachflaeche"]')).toBeTruthy();
    expect(text()).toMatch(/Dach wie 13 von 19 Nachbarn/);
    expect(document.querySelector('[data-teil="ohne-umgebung"]')).toBeNull();
  });
  it('Lindengartenstrasse 6: antwortet swissBUILDINGS3D nicht, sagt ein Satz, warum ein Flachdach dasteht', async () => {
    laden.mockResolvedValue(fall('kloten-lindengartenstrasse-6'));
    messen.mockRejectedValueOnce(Object.assign(new Error('Frist'), { name: 'TimeoutError' }));
    zeigen('CH510508087723');
    await fertig();
    expect(document.querySelector('[data-teil="ohne-umgebung"]')!.textContent).toContain('swissBUILDINGS3D antwortet nicht (keine Antwort in 15 Sekunden). Flachdach mit Attika: die Dächer der Nachbarn sind nicht gemessen.');
    expect(screen.getByRole('button', { name: 'Nochmals messen' })).toBeTruthy();
  });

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
    expect(titel.startsWith(`${m2(hnfAufSeite(KLOTEN, haupt.art))} Hauptnutzfläche`)).toBe(true);
    expect(titel).toContain(`mit ${haupt.vollgeschosse} Vollgeschoss`);
    expect(text()).toContain(aufSeite(KLOTEN, haupt.art).variante!.satz);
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
  }, 600000);

  it('Satz und Zahlen folgen der gewählten Variante: «Maximal» ändert Satz, Ausnützung und Geschossfläche', async () => {
    laden.mockResolvedValue(fall(KLOTEN));
    zeigen('CH707705790812');
    await fertig();
    const kennzahl = (titel: string) => screen.getAllByText(titel)[0].parentElement!.textContent!.replace(titel, '');
    // Die Zeile der Variante: Wert ohne Balken; die Geschossfläche steht hinter «Wie gezählt».
    const zeile = (titel: string) => screen.getAllByText(titel)[0].parentElement!.querySelector('dd')!.textContent;
    // Gezeigt wird das gezeichnete Haus: seine am Plan gemessene Ziffer (rechtspruefung.ts), nicht die der Suche.
    const soll = rechnen(KLOTEN), real = aufSeite(KLOTEN, 'realistisch').variante!, max = aufSeite(KLOTEN, 'maximal').variante!;
    // In Kloten ist «Maximal» seit dem 24. Dezember gleich gross: das Untergeschoss ohne Licht zählt nicht als Wohnraum.
    expect(max.hnf).toBeGreaterThanOrEqual(real.hnf - 1);
    const anteil = (v: Variante) => `${de((v.ziffer.erreicht / v.ziffer.zulaessig) * 100)} % · ${de(v.ziffer.erreicht)} von ${de(v.ziffer.zulaessig)} m²`;
    expect(zeile('Ausnützung genutzt')).toBe(anteil(real));
    expect(text()).toContain(`Hauptnutzfläche${m2(hnfAufSeite(KLOTEN, 'realistisch'))}`);
    expect(kennzahl('Grundstück')).toBe(m2(soll.lage.parzelle.flaeche));
    expect(zeile('Geschossfläche über Boden nach SIA 416')).toBe(m2(real.gf));
    expect(screen.getByRole('tab', { name: 'Realistisch' })).toHaveAttribute('aria-selected', 'true');
    const mitUnter = (v: Variante) => v.koerper[0].geschosse.some(x => x.art === 'unter');
    expect(!!document.querySelector('[data-teil="unter"]')).toBe(mitUnter(real));

    fireEvent.click(screen.getByRole('tab', { name: 'Maximal' }));
    expect(text()).toContain(`Hauptnutzfläche${m2(hnfAufSeite(KLOTEN, 'maximal'))}`);
    expect(zeile('Ausnützung genutzt')).toBe(anteil(max));
    expect(zeile('Geschossfläche über Boden nach SIA 416')).toBe(m2(max.gf));
    expect(text()).toContain(max.satz);
    // Der Schnitt zeigt das Untergeschoss unter der Bodenlinie.
    expect(!!document.querySelector('[data-teil="unter"]')).toBe(mitUnter(max));
    // Der Satz oben gehört der gewählten Variante (roter Faden, Paket 8).
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain(m2(hnfAufSeite(KLOTEN, 'maximal')));
  }, 600000);

  it('Kehlhofstrasse 22, Maur: Lageplan, Schnitt A–A, Prüfliste und Grundriss zeigen dasselbe Haus, beim Öffnen und nach jedem Tipp', async () => {
    // Bis zum 25. Dezember stand im Lageplan das Grundprojekt mit einem Eingang, darunter das empfohlene Doppelhaus mit zweien.
    laden.mockResolvedValue(fall('maur-kehlhofstrasse-22'));
    zeigen('CH333077158559');
    await fertig();
    const gleich = (was: string) => {
      const plan = document.querySelector('svg[aria-label^="Lageplan"]')!;
      const haeuser = Math.max(1, screen.queryAllByRole('tab').filter(x => /^Haus [A-Z]$/.test(x.textContent!.trim())).length);
      expect(plan.querySelectorAll('[data-teil="haus"]').length, `${was}: Häuser im Lageplan`).toBe(haeuser);
      // Zweispänner und Einspänner haben hier je Haus ein Treppenhaus, also einen Eingang.
      expect(plan.querySelectorAll('[data-teil="eingang"]').length, `${was}: Eingänge`).toBe(haeuser);
      const hoehe = [...document.querySelectorAll('dt, span, p')].map(x => x.textContent ?? '').find(t => /^\d+\.\d\d von \d/.test(t));
      expect(hoehe, `${was}: Höhe in der Prüfliste`).toBeTruthy();
      expect(document.querySelector('[data-teil="hoehe-mass"]')?.textContent, `${was}: Höhe im Schnitt`).toContain(/^[\d.]+ von [\d.]+/.exec(hoehe!)![0]);
    };
    gleich('beim Öffnen');
    const karten = [...document.querySelectorAll('[data-szenario]')].map(x => x.getAttribute('data-szenario')!);
    expect(karten.length).toBeGreaterThan(1);
    for (const id of karten) {
      fireEvent.click(document.querySelector(`[data-szenario="${id}"]`)!);
      await waitFor(() => expect(screen.getByTestId('adresse').textContent).toContain(`variante=realistisch.${id}`));
      expect(document.querySelector(`[data-szenario="${id}"]`)!.getAttribute('aria-pressed')).toBe('true');
      gleich(id);
    }
  });
  it('roter Faden, Paket 8: drei Kennzahlen, die Geschossfläche einmal hinter «Wie gezählt», am Schluss drei Aufklapper', async () => {
    laden.mockResolvedValue(fall(KLOTEN));
    zeigen('CH707705790812');
    await fertig();
    const soll = rechnen(KLOTEN), real = variante(soll, 'realistisch');
    // Oben drei Kennzahlen, die für jede Variante gelten.
    const leiste = screen.getAllByText('Grundstück')[0].closest('div.grid')!;
    expect([...leiste.children].map(k => k.firstElementChild!.textContent)).toEqual(['Grundstück', expect.stringMatching(/^Baufeld · \d+ % des Grundstücks$/), 'Zulässige Ausnützungsziffer']);
    expect(leiste.textContent).toContain(`Zulässige Ausnützungsziffer${de(soll.recht.ziffer!.wert * 100)} %`);
    // Die Geschossfläche der Studie steht genau einmal, eingeklappt bei der Variante.
    expect(screen.getAllByText(/Geschossfläche über Boden/)).toHaveLength(1);
    expect(screen.getByText('Geschossfläche über Boden nach SIA 416').closest('details')!.querySelector('summary')!.textContent).toBe('Wie gezählt');
    // Offen je Variante: Hauptnutzfläche, Geschosse, Ausnützung mit Balken.
    const varianten = screen.getByRole('heading', { level: 2, name: 'Varianten' }).closest('section')!;
    const offen = varianten.querySelector(':scope dl:not(details dl)')!;
    expect([...offen.querySelectorAll(':scope > div > dt')].map(d => d.textContent)).toEqual(['Hauptnutzfläche', 'Vollgeschosse', 'Ausnützung genutzt']);
    expect(offen.textContent).toContain(`Hauptnutzfläche${m2(hnfAufSeite(KLOTEN, 'realistisch'))}`);
    // Eingeklappt: die Grenze Stück um Stück und der Erklärsatz der Nachbarn.
    expect(screen.getByText('Die Grenze, Stück um Stück').closest('details')).not.toBeNull();
    expect(screen.getByText(/^Rechnet, als gehörten die Parzellen zusammen/).closest('details')).not.toBeNull();
    // Am Schluss drei Aufklapper (Grobkosten seit Lücke 1, Annahmen, Noch offen); das Bauprojekt hat keinen eigenen mehr.
    const bauprojekt = screen.getByRole('heading', { level: 2, name: 'Bauprojekt' }).closest('section')!;
    expect(bauprojekt.querySelectorAll('details')).toHaveLength(0);
    const grenzen = screen.getByRole('heading', { level: 2, name: /^Grenzen und Abstände/ }).closest('section')!;
    const nachher = [...document.querySelectorAll('details')].filter(d => grenzen.compareDocumentPosition(d) & Node.DOCUMENT_POSITION_FOLLOWING && !grenzen.contains(d));
    expect(nachher.map(d => d.querySelector('summary')!.firstElementChild!.firstChild!.textContent)).toEqual(['Grobkosten', 'Annahmen', 'Noch offen']);
    expect(nachher[2].textContent).toContain('Befunde mit Quelle');
    expect(nachher[1].textContent).toMatch(/Volumen.*Projekt/);
    expect(nachher[0].textContent).toMatch(/Studie ±25 %|Lädt die Preise|keinen Neubau/);
  }, 600000);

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
    expect(screen.getByRole('heading', { level: 1 }).textContent!.startsWith(`${m2(hnfAufSeite('kloten-dietlikerstrasse-50', zusammen.art, ['2056']))} Hauptnutzfläche`)).toBe(true);
    expect(screen.getAllByText('Grundstück')[0].parentElement!.textContent).toBe(`Grundstück${m2(zusammen.grundstueckM2)}`);
    expect(text()).not.toMatch(/NaN|undefined|\[object Object\]/);
  }, 600000);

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
    // Offen steht die Zahl; hinter «Wie gezählt» derselbe Grund, nicht als amtlich.
    // Seit dem 25. Dezember nennt die Zeile auch den Keller, den jedes Haus gezeichnet hat (gelaende-neu.ts).
    expect(text()).toContain(`Vollgeschosse${v.vollgeschosse}, dazu der KellerBaumasse genutzt`);
    const gezaehlt = screen.getByText('Wie gezählt').closest('details')!;
    expect(gezaehlt.textContent).toContain(`VollgeschosseAnnahme: die Bauordnung legt keine Zahl fest; ${a.wert.replace(/^\d+, /, '')}`);
    // Baumasse statt Ausnützung, in Kubikmetern.
    expect(v.ziffer.art).toBe('BMZ');
    expect(text()).toContain(`Baumasse genutzt${de((v.ziffer.erreicht / v.ziffer.zulaessig) * 100)} % · ${de(v.ziffer.erreicht)} von ${de(v.ziffer.zulaessig)} m³`);
    expect(text()).not.toMatch(/NaN|undefined|\[object Object\]/);
  }, 600000);

  it('ohne Zone rechnet nichts: die Seite sagt es und bietet an, es nochmals zu versuchen', async () => {
    laden.mockResolvedValue({ lage: fall(KLOTEN).lage, zone: null, ohneZone: 'antwortet-nicht' });
    zeigen('CH707705790812');
    expect(await screen.findByText('Der Zonenplan des Kantons antwortet nicht: ohne Zone lässt sich nichts rechnen.')).toBeInTheDocument();
    expect(text()).not.toContain('Grundlagen:');
    fireEvent.click(screen.getByRole('button', { name: 'Nochmals versuchen' }));
    expect(laden).toHaveBeenCalledTimes(2);
  });

  it('fehlen die Nachbarparzellen, rechnet nichts: der Titel sagt es, «Nochmals laden» holt sie', async () => {
    const g = fall('zuerich-schoeneggstrasse-18');
    laden.mockResolvedValue({ ...g, lage: { ...g.lage, nachbarn: [] } });
    zeigen('CH781999917182');
    expect(await screen.findByRole('heading', { level: 1, name: 'Die Nachbarparzellen fehlen' })).toBeTruthy();
    expect(text()).not.toMatch(/Hauptnutzfläche/);
    fireEvent.click(screen.getByRole('button', { name: 'Nochmals laden' }));
    await waitFor(() => expect(laden).toHaveBeenCalledTimes(2));
  });

  it('Schöneggstrasse 18: ohne Zustimmung kein Neubau, das bestehende Haus und die Liste fürs Bauamt; «Mit Zustimmung» nie als erlaubt', async () => {
    laden.mockResolvedValue(fall('zuerich-schoeneggstrasse-18'));
    zeigen('CH781999917182');
    await fertig();
    const titel = () => screen.getByRole('heading', { level: 1 }).textContent!;
    // Je Variante ein eigener Programmteil: bis die erste da ist, steht «rechnet noch» im Titel.
    await waitFor(() => expect(titel()).toBe('Ohne Zustimmung der Nachbarn kein Neubau'), { timeout: 8000 });
    expect(document.querySelector('[data-teil="bestand-moeglich"]')!.textContent).toMatch(/§ 357 Abs\. 1 PBG/);
    const liste = () => document.querySelector('[data-teil="klaeren"]')!;
    expect(liste().textContent).toMatch(/Näherbaurecht mit dem Nachbarn\+ \d+ m²Art\. 24o Abs\. 3 BZO/);
    // Die Fragen stehen in der Liste, nicht noch einmal im Grund darüber.
    expect(text().split('mit einem Näherbaurecht der Nachbarn').length - 1).toBeLessThanOrEqual(1);
    fireEvent.click(screen.getAllByRole('tab', { name: 'Mit Zustimmung' })[0] ?? screen.getByRole('button', { name: 'Mit Zustimmung' }));
    await waitFor(() => expect(titel()).toMatch(/^Nur mit Zustimmung der Nachbarn: /), { timeout: 8000 });
    expect(document.querySelector('[data-teil="vorbehalt"]')!.textContent).toMatch(/^Keine Empfehlung\. Nur mit Zustimmung der Eigentümerschaft von Parzelle AU1345/);
    expect(liste().textContent).toMatch(/Zustimmung von AU1345[^−]*− \d+ m²/);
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
  }, 600000);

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
  }, 600000);

  it('wo der Kanton keine Parzelle führt, steht das da; «Zurück» ruft den Aufrufer', async () => {
    laden.mockResolvedValue(null);
    const { zurueck } = zeigen('2600000,1200000');
    expect(await screen.findByText(/Für diesen Ort führen weder der Kanton Zürich noch der Kanton Schwyz eine Parzelle\. Die Studie gibt es vorerst nur in diesen beiden Kantonen\./)).toBeInTheDocument();
    expect(laden).toHaveBeenCalledWith({ punkt: [2600000, 1200000] }, expect.anything());
    fireEvent.click(screen.getAllByRole('button', { name: 'Zurück' })[0]);
    expect(zurueck).toHaveBeenCalledTimes(1);
  });

  it('ein Wert, der weder EGRID noch Punkt ist, fragt den Kanton gar nicht', () => {
    zeigen('irgendwas');
    expect(text()).toContain('Für diesen Ort führen weder der Kanton Zürich noch der Kanton Schwyz eine Parzelle.');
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

  it('der Schnitt A–A geht quer durch Haus und Grundstück: Geschosse, Koten, Grenzen, Masskette, zulässige Höhe', () => {
    const { unmount } = render(<Schnitt koerper={v.koerper} lage={studie.lage} grundstueck={v.baufeld.grundstueck} recht={studie.recht} wand={0.4} gelaende={v.ort?.gelaende} />);
    const haus = v.koerper[0];
    const zahl = (art: string) => haus.geschosse.filter(x => x.art === art).length;
    expect(zahl('voll')).toBe(v.vollgeschosse);
    expect(document.querySelectorAll('rect[data-teil="voll"]')).toHaveLength(zahl('voll'));
    expect(document.querySelectorAll('rect[data-teil="attika"]')).toHaveLength(zahl('attika'));
    expect(document.querySelector('[data-teil="boden"]')).not.toBeNull();
    expect(document.querySelector('[data-teil="erdreich"]')).not.toBeNull();
    // Geschnitten ist schwarz: je Geschoss zwei Aussenwände und die Decke darunter, zuoberst die Dachdecke.
    expect(document.querySelectorAll('[data-teil="geschnitten"] [data-teil="wand"]')).toHaveLength(2 * haus.geschosse.length);
    expect(document.querySelectorAll('[data-teil="geschnitten"] [data-teil="decke"], [data-teil="geschnitten"] [data-teil="dachplatte"]')).toHaveLength(haus.geschosse.length + 1);
    // Koten von unten nach oben, ±0.00 ist der Erdgeschossboden, zuoberst der Dachrand,
    // 0.30 m über der obersten Decke wie in Ansicht und Schnitt B–B (bis zum 25. Dezember endete der Schnitt A–A an der Decke). Am Hang liegt
    // darunter der Keller (volumen.ts, HANG): dann ist die unterste Kote sein Boden.
    const koten = [...document.querySelectorAll('[data-teil="kote"] text')].map(t => t.textContent);
    const ug = haus.geschosse.find(x => x.art === 'unter');
    expect(koten[0]).toBe(ug ? `−${Math.abs(ug.von).toFixed(2)}` : '±0.00');
    expect(koten).toContain('±0.00');
    expect(koten[koten.length - 1]).toBe(`+${(Math.max(...haus.geschosse.map(x => x.bis)) + 0.3).toFixed(2)}`);
    // Die zulässige Höhe der Zone an beiden Fassaden, je ab dem Gelände dort, und der Rücksprung des Attikas.
    const hoehe = studie.recht.hoehe!;
    const hoehen = [...document.querySelectorAll('[data-teil="hoehe"]')];
    expect(hoehen).toHaveLength(2);
    for (const h of hoehen) expect(h.textContent).toMatch(new RegExp(`^(${hoehe.name} )?${hoehe.wert.toFixed(2).replace('.', '\\.')}$`));
    if (zahl('attika')) expect(document.querySelectorAll('[data-teil="dachprofil"] line')).toHaveLength(2);
    // Das Attika ist schmaler als das Haus: es springt zurück.
    const breite = (teil: string) => Number(document.querySelector(`rect[data-teil="${teil}"]`)!.getAttribute('width'));
    if (zahl('attika')) expect(breite('attika')).toBeLessThan(breite('voll'));
    // Beide Grenzen, und die Masskette von Grenze zu Grenze misst das Grundstück auf der Linie. Darunter der verlangte Abstand.
    expect(document.querySelectorAll('[data-teil="grenze"]')).toHaveLength(2);
    const a = achseDurch(haus), g = grundstueckAufAchse(a, v.baufeld.grundstueck)!;
    const masse = [...document.querySelectorAll('[data-teil="masskette"] text')].map(t => Number(t.textContent));
    expect(masse.reduce((x, y) => x + y, 0)).toBeCloseTo(g[1] - g[0], 1);
    expect(masse).toContain(Number(haus.tiefe.toFixed(2)));
    // Ohne das Raster des Bundes sagt die Legende, woher das Gelände kommt.
    expect(document.body.textContent).toContain('Ebene durch die Höhen an den Ecken der Parzelle');
    expect(document.body.textContent).toContain(`Schnitt A–A quer durch das Haus, ${blickText(a.blick)}`);
    expect(document.body.textContent).toContain('Decken 30 cm, Aussenwände 40 cm: Annahmen');
    expect([...document.querySelectorAll('[data-teil="verlangt"] text')].map(t => t.textContent).every(t => /^mind\. \d+\.\d\d$/.test(t!))).toBe(true);
    expect(document.querySelectorAll('[data-teil="massstab"]')).toHaveLength(1);
    expect(document.querySelectorAll('[data-teil="gelaendekote"]')).toHaveLength(2);
    unmount();

    // Ein Untergeschoss liegt unter der Bodenlinie, mit einer Kote unter null.
    const max = variante(studie, 'maximal');
    const unter = max.koerper[0].geschosse.filter(x => x.art === 'unter');
    render(<Schnitt koerper={max.koerper} lage={studie.lage} grundstueck={max.baufeld.grundstueck} recht={studie.recht} wand={0.4} />);
    expect(document.querySelectorAll('rect[data-teil="unter"]')).toHaveLength(unter.length);
    if (unter.length) expect([...document.querySelectorAll('[data-teil="kote"] text')][0].textContent).toBe(`−${Math.abs(unter[0].von).toFixed(2)}`);
  });

  it('am Hang steht die zulässige Höhe an jeder Fassade ab dem Gelände dort: talseitig tiefer als bergseitig', () => {
    const haus = v.koerper[0], a = achseDurch(haus);
    // Ein Gelände, das über die Linie gleichmässig um 10 % fällt, um die Kote des Hauses.
    const eben = [-0.1 * a.u[0], -0.1 * a.u[1]] as [number, number];
    const gelaende = { neigung: 0.1, fall: Math.atan2(a.u[1], a.u[0]), spanne: 4, punkte: 8, ebene: { mitte: haus.mitte, hoehe: 450, steigung: eben } };
    const flach = v.koerper.map((k, i) => ({ ...k, gelaendeSpanne: undefined, graben: undefined, kote: i ? k.kote : 450 }));
    render(<Schnitt koerper={flach} lage={studie.lage} grundstueck={v.baufeld.grundstueck} recht={studie.recht} wand={0.4} grenze={v.baufeld.grenze} gelaende={gelaende} />);
    // ±0.00 ist die Kote der Studie, nie im Bild neu gerechnet (vorher das Mittel eines eigenen Profils).
    expect(document.querySelector('[data-teil="meereshoehe"]')!.textContent).toBe('= 450.00');
    const koten = [...document.querySelectorAll('[data-teil="gelaendekote"] text')].map(t => t.textContent);
    const halb = (haus.tiefe / 2) * 0.1;
    expect(koten).toEqual([`+${halb.toFixed(2)}`, `−${halb.toFixed(2)}`]);
    // Die Masse der Höhe stehen je an ihrer Fassade: das bergseitige endet höher (kleineres y im Bild).
    const oben = [...document.querySelectorAll('[data-teil="hoehe"]')].map(g => Math.min(...[...g.querySelectorAll('line')].map(l => Number(l.getAttribute('y2')))));
    expect(oben[0]).toBeLessThan(oben[1]);
    expect(document.body.textContent).not.toContain('nicht geplant');
    expect(blickText(a.blick)).toMatch(/^Blick nach /);
  });

  it('A liegt links im Schnitt und im Lageplan am Ende, von dem aus die Linie zu B läuft; der Blick geht nach Norden oder Osten', () => {
    for (const richtung of [0, 0.4, Math.PI / 2, 2, Math.PI, 4, 5.5]) {
      const a = achseDurch({ mitte: [0, 0], richtung });
      // Quer zum Haus: die Linie steht senkrecht auf der Längsseite.
      expect(Math.abs(a.u[0] * Math.cos(richtung) + a.u[1] * Math.sin(richtung))).toBeLessThan(1e-9);
      // Wer in Blickrichtung schaut, hat B (Richtung u) rechts.
      expect(a.blick[0] * a.u[1] - a.blick[1] * a.u[0]).toBeCloseTo(-1, 9);
      expect(a.blick[1] > 1e-9 || (Math.abs(a.blick[1]) <= 1e-9 && a.blick[0] > 0)).toBe(true);
    }
    expect(blickText([0, 1])).toBe('Blick nach Norden');
    expect(blickText([1, 1])).toBe('Blick nach Nordosten');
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
    // Der Aui-Bericht steht wie die Studie allein (offen = bericht ?? studie).
    expect(index).toContain("{(!offen || active === 'calc') && (");
    expect(index).toContain("<div className={offen ? 'hidden' : 'contents'}>");
    expect(index).toContain("const karteAktiv = !offen && (active === 'karte' || active === 'karte3d');");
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
    // Mit der Kennung der Kalkulation: die Variantenkarten übernehmen Marge und Landpreis aus ihr.
    expect(calc).toContain('onClick={() => urlSetzen({ studie: studieZiel, kalkulation: entwurf?.id ?? null })}>Auitekt</button>');
    const objekt = readFileSync('src/components/PropertyDetailDialog.tsx', 'utf8');
    expect(objekt).toContain("data.kanton === 'ZH' && data.egrid &&");
    expect(objekt).toContain('setzen({ parzelle: null, studie: data.egrid })}>Auitekt</button>');
    // In der Knopfreihe des Wegs (roter Faden, Paket 9), nicht bei den fremden Links; schwarz bleibt «Kaufpreis kalkulieren».
    expect(objekt.indexOf('>Auitekt</button>')).toBeGreaterThan(objekt.indexOf('data-teil="knopfreihe"'));
    expect(objekt.indexOf('>Auitekt</button>')).toBeLessThan(objekt.indexOf('data-teil="weitere-quellen"'));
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
