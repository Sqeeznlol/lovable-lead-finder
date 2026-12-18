import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: async () => ({ data: [], error: null }) } }));
import { Ergebnis } from '@/components/calc/Ergebnis';
import { bewerten, CALC_ANNAHMEN, type CalcEingabe } from '@/lib/calc';
import type { ZonenRegeln } from '@/lib/machbarkeit';

/**
 * Wie CALC sein Ergebnis zeigt (2. Dezember, Julian: «studiere auch das
 * Design mit den Auflistungen, was macht Sinn und was nicht», «welche
 * Parzelle zu welchem Preis, damit Tim auch sieht, von wo was und BZO
 * eingelesen ist»). Der Anlass: an der Neubrunnenstrasse 15 in Kloten stand
 * in der Kachel «Landwert CHF 4.03 Mio.» aus dem Verkaufen, während die
 * Empfehlung auf CHF 8.99 Mio. aus dem Vermieten ruhte.
 */
const w4: ZonenRegeln = {
  bezeichnung: 'Wohnzone, 4-geschossig', abkuerzung: 'W4', gemeinde: 'Kloten', az: 1, bmz: null, uez: null, vollgeschosse: 4, dachgeschosse: 1, untergeschosse: 1,
  hoehe: null, hoeheArt: null, wohnanteilMin: null, rechtsstatus: 'inKraft', dokument: 'https://oerebdocs.zh.ch/documents?docid=5484', quelle: 'kanton', bauzone: true,
};
const haus = { grundflaeche: 95, geschosse: 3, baujahr: 1952, wohnungen: 3 };
const neubrunnen: CalcEingabe = {
  grundlage: { flaeche: 1889, bebaubarM2: null, zone: w4, gebaeude: [haus, haus, haus, haus, haus], registerVollstaendig: true },
  annahmen: { ...CALC_ANNAHMEN, erloes: 11250 }, kanton: 'ZH', hand: {}, jahr: 2026, parzelleNr: '1766',
  umfeld: { gemeinde: 'Kloten', land: { m: 2171, q25: 2027, q75: 2460 }, zuerichKm: 8 },
};
const zeigen = (e: CalcEingabe) => render(<Ergebnis b={bewerten(e)} annahmen={e.annahmen} />);

describe('CALC: das Ergebnis', () => {
  it('der Weg, der den Preis bestimmt, steht zuerst; jede Zahl steht einmal, bei ihrem Weg', () => {
    zeigen(neubrunnen);
    const wege = within(screen.getByText('Drei Wege, der höchste zählt').closest('section')!).getAllByText(/^(Neubau zum Verkaufen|Neubau zum Vermieten|Bestand) ?(massgebend)?$/).map(x => x.textContent!.replace('massgebend', '').trim());
    expect(wege).toEqual(['Neubau zum Vermieten', 'Bestand', 'Neubau zum Verkaufen']);
    // Vorher zweimal: als Kachel und in der Tafel des Wegs. (Die aufklappbare Herkunft nennt jede Zahl noch einmal mit ihrer Quelle.)
    // Seit Paket 6 stehen die anderen Wege eingeklappt; gezählt wird alles ausser der Herkunft jeder Zahl.
    const sichtbar = document.body.cloneNode(true) as HTMLElement;
    sichtbar.querySelectorAll('details').forEach(d => { if (d.querySelector('summary')!.textContent!.startsWith('Herkunft')) d.remove(); });
    const wie_oft = (text: string) => sichtbar.textContent!.split(text).length - 1;
    for (const zahl of ['CHF 4.47 Mio.', 'CHF 6.95 Mio.', 'CHF 20.97 Mio.', 'CHF 27.06 Mio.']) expect(wie_oft(zahl), zahl).toBe(1);
    // Der Wert, der den Preis bestimmt, steht im Satz oben und bei seinem Weg.
    expect(wie_oft('CHF 9.93 Mio.')).toBe(2);
    // Die Kacheln zeigen nur, was für jeden Weg gilt: keine Kachel «Landwert» oder «Gewinn» mehr.
    expect(screen.queryByText('Landwert')).toBeNull();
    expect(screen.getAllByRole('term').slice(0, 4).map(x => x.textContent)).toEqual(['Grundstück', 'Mögliche Hauptnutzfläche', 'Kubatur', 'Wohnungen']);
    // Neben jedem Landwert steht, was er je m² Grundstück heisst, und was in der Gemeinde bezahlt wird.
    expect(document.body.textContent).toContain("CHF 5'250 je m² Grundstück");
    expect(document.body.textContent).toContain("Bezahlt wird für Bauland in der Gemeinde CHF 2'171 je m²");
  });

  it('die Bauordnung steht da: Erlass mit Stand und Adresse, Boni mit Artikel, die Nutzfläche Stufe um Stufe', () => {
    zeigen(neubrunnen);
    expect(document.body.textContent).toContain('Eingelesen: Bau- und Zonenordnung der Stadt Kloten vom 15. Juni 2013, Stand 2. Februar 2019.');
    expect(screen.getByRole('link', { name: 'Erlass öffnen' })).toHaveAttribute('href', 'https://oerebdocs.zh.ch/getDoc?docid=5484');
    expect(document.body.textContent).toContain('Bonus Familienwohnungen: +10 % Ausnützung');
    expect(document.body.textContent).toContain('Art. 23: mehr als die Hälfte der Wohnungen hat mindestens 4 Zimmer');
    expect(document.body.textContent).toContain("nicht erfüllt: 1'889 m²");
    const stufen = within(screen.getByText('Nutzfläche, Stufe um Stufe').parentElement!).getAllByRole('listitem').map(x => x.textContent!);
    expect(stufen[0]).toMatch(/^Praxisformel1'695 m²/);
    // Der Familienbonus rechnet in Kloten von selbst mit: die zweite Stufe ist die gerechnete.
    expect(stufen[1]).toMatch(/^mit Familienbonus \(\+10 %\) · gerechnet1'864 m²/);
    expect(stufen[3]).toMatch(/dazu ein anrechenbares Untergeschoss2'400 m²/);
    expect(stufen[4]).toMatch(/^in Projekten erreicht2'286 bis 2'475 m²/);
  });

  it('ohne eingelesene Bauordnung sagt die Seite das, statt einen Bonus zu zeigen', () => {
    zeigen({ ...neubrunnen, umfeld: { gemeinde: 'Opfikon' }, grundlage: { ...neubrunnen.grundlage, zone: { ...w4, gemeinde: 'Opfikon' } } });
    expect(document.body.textContent).toContain('Die Bauordnung von Opfikon ist nicht eingelesen');
    expect(document.body.textContent).not.toContain('Bonus Familienwohnungen');
    expect(screen.getByRole('link', { name: 'Rechtsvorschriften im ÖREB-Kataster' })).toHaveAttribute('href', 'https://oerebdocs.zh.ch/documents?docid=5484');
  });

  it('mit Nachbar: welche Parzelle zu welchem Preis, und alle Zahlen gelten für das gemeinsame Projekt', () => {
    const e: CalcEingabe = { ...neubrunnen, parzelleNr: '2056', grundlage: { ...neubrunnen.grundlage, flaeche: 739, gebaeude: [{ ...haus, wohnungen: 6 }] },
      nachbarn: [{ egrid: 'CH357008770511', nummer: '2055', flaeche: 833, zone: w4, gebaeude: [{ ...haus, wohnungen: 6 }] }] };
    const b = bewerten(e);
    render(<Ergebnis b={b} annahmen={e.annahmen} />);
    const tafel = screen.getByText('Welche Parzelle zu welchem Preis').parentElement!;
    const zeilen = within(tafel).getAllByRole('listitem').map(x => x.textContent!);
    expect(zeilen.map(z => z.split(/\d/)[0].trim())).toEqual(['Parzelle', 'Parzelle', 'Zusammen']);
    expect(zeilen[0]).toContain('Parzelle 2056 · diese');
    expect(zeilen[1]).toContain('Parzelle 2055');
    // Die Summe der Empfehlungen steht in der letzten Zeile.
    const summe = b.zusammen!.parzellen!.reduce((s, p) => s + (p.empfehlung ?? 0), 0);
    expect(zeilen[2]).toContain(`CHF ${summe.toLocaleString('de-CH')}`);
    // Die Kacheln und die Bauordnung gelten für beide Parzellen: 1 572 m².
    expect(document.body.textContent).toContain("1'572 m²2 Parzellen zusammen");
    expect(document.body.textContent).toContain("nicht erfüllt: 1'572 m²");
    // Ohne laufende Rechnung lässt sich nichts ankreuzen: Tim sieht, was eingereicht wurde.
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  it('ein Entwurf von vor dem 2. Dezember geht weiter auf: ohne Bauordnung und ohne Preis je Parzelle', () => {
    const b = bewerten({ ...neubrunnen, nachbarn: [{ egrid: 'CH357008770511', nummer: '2055', flaeche: 833, zone: w4, gebaeude: [] }] });
    const alt = JSON.parse(JSON.stringify(b));
    delete alt.bauordnung; delete alt.zusammen.gesamt; delete alt.zusammen.parzellen; delete alt.zusammen.chancen; delete alt.zusammen.risiken; delete alt.neubauMiete.rendite;
    render(<Ergebnis b={alt} annahmen={neubrunnen.annahmen} />);
    expect(screen.queryByRole('heading', { name: 'Bauordnung' })).toBeNull();
    expect(screen.queryByText('Welche Parzelle zu welchem Preis')).toBeNull();
    expect(document.body.textContent).toContain('Kaufpreisempfehlung CHF');
    expect(document.body.textContent).not.toContain('NaN');
  });

  it('gemischtes Projekt ab der Arealfläche: bei der Summe steht, worauf der Arealbonus nicht liegt', () => {
    const nachbar = { egrid: 'CH357008770511', nummer: '2055', flaeche: 1500, zone: w4, gebaeude: [] };
    const ohneFamilie = { ...neubrunnen, annahmen: { ...neubrunnen.annahmen, familieAus: true }, nachbarn: [nachbar] };
    const hand = bewerten({ ...ohneFamilie, hand: { projektHnf: 2100 } });
    // 2 100 m² von Hand bleiben, der Nachbar nach Formel bekommt den Bonus: nicht 10 % auf die Summe.
    expect(hand.zusammen!.hnf).toBeCloseTo(2100 + 1500 / 4 * 4.66 * 0.77 * 1.1, 6);
    const erste = render(<Ergebnis b={hand} annahmen={ohneFamilie.annahmen} />);
    expect(erste.container.textContent).toContain('Summe der Parzellen, +10 % Arealüberbauung, nicht auf Parzellen mit eigenem ProjektKubatur');
    erste.unmount();
    // Mit einem Nachbarn ohne Ziffer daneben: er rechnet mit der Dichte des Projekts und trägt den Bonus auch nicht.
    const kern = { egrid: 'CH000000000007', nummer: '7', flaeche: 1000, zone: { ...w4, bezeichnung: 'Kernzone', abkuerzung: 'K', az: null }, gebaeude: [] };
    const mitKern = bewerten({ ...ohneFamilie, hand: { projektHnf: 2100 }, nachbarn: [nachbar, kern] });
    expect(mitKern.zusammen!.hnf).toBeCloseTo(2100 + 1500 / 4 * 4.66 * 0.77 * 1.1 + 1000 * 2100 / 1889, 6);
    const dritte = render(<Ergebnis b={mitKern} annahmen={ohneFamilie.annahmen} />);
    expect(dritte.container.textContent).toContain('Summe der Parzellen, +10 % Arealüberbauung, nicht auf Parzellen mit eigenem Projekt und nicht auf Parzelle 7 mit der Dichte des ProjektsKubatur');
    dritte.unmount();
    // Ein Entwurf von vor dem 2. Dezember kennt das Feld nicht: dort lag der Bonus auf der ganzen Summe, kein Zusatz.
    const alt = JSON.parse(JSON.stringify(hand)) as typeof hand;
    delete alt.zusammen!.bonusNicht;
    const vierte = render(<Ergebnis b={alt} annahmen={ohneFamilie.annahmen} />);
    expect(vierte.container.textContent).toContain('Summe der Parzellen, +10 % ArealüberbauungKubatur');
    vierte.unmount();
    // Beide nach Formel: der Bonus liegt auf der ganzen Summe, kein Zusatz.
    const zweite = zeigen(ohneFamilie);
    expect(zweite.container.textContent).toContain('Summe der Parzellen, +10 % ArealüberbauungKubatur');
  });

  it('bestimmt der Bestand den Preis, zeigen die Kennzahlen das Haus, nicht den Neubau (Langstrasse 191)', () => {
    const whg = [73, 73, 70, 65, 73].map((f, i) => ({ id: `l-${i}`, nr: String(i), geschoss: `${i === 4 ? 1 : i < 2 ? i + 2 : 4}. Stock`, zimmer: 3, flaeche: f }));
    const e: CalcEingabe = { ...neubrunnen, umfeld: { gemeinde: 'Zürich' }, annahmen: { ...neubrunnen.annahmen, erloes: 21_000 },
      grundlage: { ...neubrunnen.grundlage, flaeche: 237, bebaubarM2: 32, zone: { ...w4, gemeinde: 'Zürich', abkuerzung: 'QI/4c', az: null },
        gebaeude: [{ grundflaeche: 120, geschosse: 7, baujahr: 1911, wohnungen: 5, kategorie: 1030, wohnungsliste: whg }] } };
    const b = bewerten(e);
    expect(b.massgebend).toBe('bestand');
    const t = zeigen(e).container.textContent!;
    expect(t).toContain("Vermietbare Fläche heute446 m²354 m² Wohnungen laut Register, dazu Gewerbe");
    expect(t).toContain("Geschossfläche heute840 m²");
    expect(t).toContain('Wohnungen5laut Gebäuderegister');
    expect(t).not.toMatch(/Mögliche Hauptnutzfläche|rund 0/);
  });

  it('der Satz zu den Baugesuchen im Umkreis führt zur Liste (15. Dezember, Julian: «wo ist das Baugesuch zum Klicken?»)', () => {
    const e: CalcEingabe = { ...neubrunnen, umfeld: { ...neubrunnen.umfeld, baugesuche: 3, baugesucheMeter: 300 } };
    const { container } = render(<Ergebnis b={bewerten(e)} annahmen={e.annahmen} ort={null} />);
    expect(container.querySelector('a[href="#baugesuche-umkreis"]')).toBeNull();
    const mit = render(<QueryClientProvider client={new QueryClient()}><Ergebnis b={bewerten(e)} annahmen={e.annahmen} ort={{ punkt: [2687000, 1256000], kanton: 'ZH' }} /></QueryClientProvider>);
    const link = mit.container.querySelector('a[href="#baugesuche-umkreis"]')!;
    expect(link.textContent).toBe('Ansehen');
    expect(link.closest('li')!.textContent).toMatch(/^3 Baugesuche im Umkreis von 300 m in zwölf Monaten/);
  });

  it('bestimmt der Preis ganzer Liegenschaften den Wert, sagt der Satz oben woher (Langstrasse 191)', () => {
    const whg = [73, 73, 70, 65, 73].map((f, i) => ({ id: `l-${i}`, nr: String(i), geschoss: `${i === 4 ? 1 : i < 2 ? i + 2 : 4}. Stock`, zimmer: 3, flaeche: f }));
    const e: CalcEingabe = { ...neubrunnen, umfeld: { gemeinde: 'Zürich', liegenschaft: { jeM2: 39015, zone: 'QU', text: 'Ganze Liegenschaften in der Quartiererhaltungszone im Quartier Gewerbeschule' } },
      annahmen: { ...neubrunnen.annahmen, erloes: 21_000 },
      grundlage: { ...neubrunnen.grundlage, flaeche: 237, bebaubarM2: 32, zone: { ...w4, gemeinde: 'Zürich', abkuerzung: 'QI/4c', az: null },
        gebaeude: [{ grundflaeche: 120, geschosse: 7, baujahr: 1911, wohnungen: 5, kategorie: 1030, wohnungsliste: whg }] } };
    const t = zeigen(e).container.textContent!;
    expect(t).toContain("Massgebend ist das Haus, wie ganze Liegenschaften hier gehandelt werden: 237 m² Grundstück zu CHF 39'015 je m² sind CHF 9.25 Mio.");
    expect(t).toContain("Ganze Liegenschaften, 237 m² Grundstück zu CHF 39'015 je m²");
  });

  it('ein Haus mit zwei Wohnungen steht mit seinem Wert, wie es dasteht (Kehlhofstrasse 22, Maur)', () => {
    const whg = [{ id: 'k-0', nr: '0', geschoss: '1. Stock', zimmer: 3, flaeche: 75 }, { id: 'k-1', nr: '1', geschoss: '2. Stock', zimmer: 3, flaeche: 69 }];
    const e: CalcEingabe = { ...neubrunnen, umfeld: { gemeinde: 'Maur', efh: { m: 2_420_000 } },
      grundlage: { ...neubrunnen.grundlage, flaeche: 800, bebaubarM2: 400, zone: { ...w4, gemeinde: 'Maur', abkuerzung: 'W2/35', az: 0.35, vollgeschosse: 2 },
        gebaeude: [{ grundflaeche: 401, geschosse: 3, baujahr: 1810, wohnungen: 2, kategorie: 1030, wohnungsliste: whg }] } };
    expect(bewerten(e).massgebend).toBe('bestand');
    const t = zeigen(e).container.textContent!;
    expect(t).toContain('Massgebend ist das Haus, wie es dasteht: Einfamilienhäuser in Maur gehen im Median für CHF 2.42 Mio. weg');
    expect(t).toContain('Einfamilienhäuser in Maur, Median, amtlichCHF 2.42 Mio.');
    expect(t).toContain('Wohnfläche heute144 m²');
  });
});

/**
 * Roter Faden, Paket 5 (CALC Entwurf): oben der Satz mit dem Preis, direkt
 * darunter «Für das Angebot» und «Zur Prüfung einreichen»; die Tafeln
 * Nachbarn, Annahmen, Bestand und Zone eingeklappt mit einer Zeile; ist der
 * Knopf gesperrt, steht der Grund daneben; auf dem Handy eine Fusszeile.
 */
describe('CALC: der Entwurf', async () => {
  const { readFileSync } = await import('node:fs');
  const entwurf = await import('@/lib/calc-entwurf');
  const rechnung = readFileSync('src/components/calc/Rechnung.tsx', 'utf8');

  it('was unter den Satz gehört, steht direkt nach dem Preis, vor den drei Wegen', () => {
    render(<Ergebnis b={bewerten(neubrunnen)} annahmen={neubrunnen.annahmen} unterSatz={<button type="button">Zur Prüfung einreichen</button>} />);
    const text = document.body.textContent!;
    const satz = text.indexOf('Kaufpreisempfehlung');
    const knopf = text.indexOf('Zur Prüfung einreichen');
    expect(satz).toBeGreaterThanOrEqual(0);
    expect(knopf).toBeGreaterThan(satz);
    expect(knopf).toBeLessThan(text.indexOf('Drei Wege, der höchste zählt'));
  });

  it('in der Rechnung kommen Angebot und Einreichen vor jeder Tafel, die Tafeln eingeklappt', () => {
    const an = (t: string) => rechnung.indexOf(t);
    expect(an('unterSatz={<>')).toBeGreaterThan(0);
    for (const t of ['<Empfaenger ', 'Zur Prüfung einreichen</button>']) {
      expect(an(t)).toBeGreaterThan(an('unterSatz={<>'));
      expect(an(t)).toBeLessThan(an('<Klappe titel="Nachbarn dazunehmen"'));
    }
    const reihe = ['Nachbarn dazunehmen', 'Annahmen', 'Bestand und Mieten', 'Zone von Hand'].map(t => an(`<Klappe titel="${t}"`));
    expect(reihe.every(i => i > 0)).toBe(true);
    expect([...reihe].sort((x, y) => x - y)).toEqual(reihe);
    // Keine dieser Tafeln steht mehr offen als eigener Abschnitt.
    expect(rechnung).not.toMatch(/<h3 className="text-lg">(Nachbarn dazunehmen|Annahmen|Bestand und Mieten|Zone von Hand)<\/h3>/);
    // Der Knopf ist einmal da, auf dem Handy als feste Fusszeile, und gesperrt nur mit Grund.
    expect(rechnung.split('Zur Prüfung einreichen</button>').length - 1).toBe(1);
    expect(rechnung).toMatch(/fixed inset-x-0 bottom-0[^"]*sm:static/);
    // <Seite> blendet mit transform ein: ohne Portal klebte «fixed» am Inhalt statt am Bildschirm.
    expect(rechnung).toMatch(/<Fusszeile>\s*<div data-einreichen/);
    expect(rechnung).toContain('createPortal(children, document.body)');
    expect(rechnung).toContain('disabled={gesperrt != null}');
    expect(rechnung).toContain('{gesperrt && <p id="calc-einreichen-grund"');
  });

  it('die Zeilen der eingeklappten Tafeln', () => {
    expect(entwurf.annahmenKurz(CALC_ANNAHMEN, {}, { art: 'amtlich', text: '' })).toBe('Standard');
    // Der Erlös des Orts ist keine Änderung, einer von Hand schon.
    expect(entwurf.annahmenKurz({ ...CALC_ANNAHMEN, erloes: 12000 }, {}, { art: 'amtlich', text: '' })).toBe('Standard');
    expect(entwurf.annahmenKurz({ ...CALC_ANNAHMEN, erloes: 12000, marge: 0.15 }, {}, { art: 'hand', text: '' })).toBe('2 geändert');
    expect(entwurf.nachbarnKurz(0)).toBe('keine dazugenommen');
    expect(entwurf.nachbarnKurz(2)).toBe('2 Parzellen dazugenommen');
    expect(entwurf.bestandKurz({}, false, false)).toBe('nichts eingetragen');
    expect(entwurf.bestandKurz({ mietertragJahr: 80000 }, true, false)).toBe('Gutachten, Mietertrag');
    expect(entwurf.zoneKurz({}, false)).toBe('keine Ziffer: bitte eintragen');
    expect(entwurf.zoneKurz({ az: 0.6 }, true)).toBe('von Hand eingetragen');
  });

  it('ein gesperrter Knopf nennt seinen Grund', () => {
    const z = { laeuft: false, umfeldLaedt: false, nachbarnLaden: false, empfehlung: 1_000_000 };
    expect(entwurf.einreichenGesperrt(z)).toBeNull();
    expect(entwurf.einreichenGesperrt({ ...z, umfeldLaedt: true })).toBe('Lage und Gelände werden noch geladen …');
    expect(entwurf.einreichenGesperrt({ ...z, nachbarnLaden: true })).toMatch(/Nachbarparzellen/);
    expect(entwurf.einreichenGesperrt({ ...z, empfehlung: null })).toMatch(/^Noch keine Kaufpreisempfehlung/);
  });
});

/**
 * Roter Faden, Paket 6 (CALC Ergebnis): offen steht nur der Weg, der den
 * Preis bestimmt; die anderen in einer Zeile mit ihrem Wert, aufklappbar.
 * Werte je m² nur aufgeklappt, die Bauordnung kurz, die Preise der letzten
 * Jahre auf dem Handy als Liste statt Tabelle.
 */
describe('CALC: das Ergebnis, nur der massgebende Weg offen', () => {
  const zu = (el: Element | null) => !!el?.closest('details');

  it('nicht massgebende Wege eingeklappt, ihr Wert steht einmal in der Zeile', () => {
    zeigen(neubrunnen);
    const abschnitt = screen.getByText('Drei Wege, der höchste zählt').closest('section')!;
    // Der massgebende Weg (Vermieten) steht offen, die anderen nur in eingeklappten Tafeln.
    expect(zu(within(abschnitt).getByText('Neubau zum Vermieten'))).toBe(false);
    expect(zu(within(abschnitt).getByText('Neubau zum Verkaufen'))).toBe(true);
    expect(zu(within(abschnitt).getByText('Bestand'))).toBe(true);
    const zeile = [...abschnitt.querySelectorAll('details > summary')].map(x => x.textContent!).find(x => x.includes('·'));
    expect(zeile).toBe('Bestand CHF 6.95 Mio. · Verkaufen CHF 4.47 Mio.');
    for (const zahl of ['CHF 4.47 Mio.', 'CHF 6.95 Mio.']) expect(abschnitt.textContent!.split(zahl).length - 1, zahl).toBe(1);
  });

  it('je m² nur einmal und nur aufgeklappt', () => {
    zeigen(neubrunnen);
    const t = document.body.textContent!;
    expect(t.split("CHF 5'250 je m² Grundstück").length - 1).toBe(1);
    for (const el of screen.getAllByText(/je m² Grundstück ·/)) expect(zu(el), el.textContent!).toBe(true);
  });

  it('Bauordnung kurz: Erlass und Boni offen, Masse und Stufen eingeklappt', () => {
    zeigen(neubrunnen);
    expect(zu(screen.getByText(/^Eingelesen: Bau- und Zonenordnung/))).toBe(false);
    for (const el of screen.getAllByText(/^Bonus .*Ausnützung$/)) expect(zu(el)).toBe(false);
    expect(zu(screen.getByText('Nutzfläche, Stufe um Stufe'))).toBe(true);
  });

  it('die Preise der letzten Jahre: auf dem Handy eine Liste, die Tabelle erst ab sm', () => {
    const quelle = readFileSync('src/components/calc/Ergebnis.tsx', 'utf8');
    const tabelle = quelle.indexOf('<table');
    expect(tabelle).toBeGreaterThan(0);
    // Der Behälter der Tabelle ist auf dem Handy verborgen, die Liste davor nur dort sichtbar.
    expect(quelle.lastIndexOf('overflow-x-auto border-t max-sm:hidden', tabelle)).toBeGreaterThan(0);
    expect(quelle.lastIndexOf('sm:hidden', tabelle)).toBeGreaterThan(quelle.indexOf('Auf dem Handy keine Tabelle'));
  });
});
