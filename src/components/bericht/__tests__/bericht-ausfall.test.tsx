/**
 * Fällt eine Abfrage beim Kanton aus, nennt der Bericht den Ausfall mit einem Knopf zum Neuladen (26. Dezember; sechste Abnahme: er druckte
 * «Hier lässt die Studie kein Haus zu», 18 fast leere Blätter und eine Kaufpreisempfehlung).
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { auftragRechnen, type Ergebnis } from '@/components/architekt/plan';
import { fall } from '@/lib/architekt/__tests__/faelle';
import { LUECKE } from '@/lib/architekt/lage';
import type { Lage } from '@/lib/architekt/typen';
import { berichtAusfall, berichtLuecken } from '@/lib/bericht/ausfall';

const f = fall('lindengarten'), laden = vi.fn();
const auftraege: Parameters<typeof auftragRechnen>[0][] = [];
let lage: Lage = f.lage, ergebnis: ((e: Ergebnis) => Ergebnis) | null = null;
vi.mock('@/lib/architekt/studie-daten', async o => ({ ...(await o<object>()), grundlageLaden: async () => { laden(); return { lage, zone: f.zone, zonen: [] }; } }));
vi.mock('@/lib/preis-herleitung', async o => ({ ...(await o<object>()), reihenLaden: async () => null }));
vi.mock('@/components/architekt/umgebung-am-ort', async o => ({ ...(await o<object>()), useUmgebung: () => ({ umgebung: null, gebaeude: null, laedt: false, ausfall: null, stand: 'test', nochmals: () => undefined }) }));
vi.mock('@/components/architekt/rechnen', () => ({ studieRechnen: (a: Parameters<typeof auftragRechnen>[0], fertig: (e: Ergebnis) => void) => { auftraege.push(a); const e = auftragRechnen({ ...a, ohneSzenarien: true }); fertig(ergebnis ? ergebnis(e) : e); return () => undefined; } }));
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;

async function oeffnen(suche = '') {
  const { Bericht } = await import('@/components/bericht/Bericht');
  return render(<MemoryRouter initialEntries={[`/${suche}`]}><QueryClientProvider client={new QueryClient()}><Bericht wert="CH123456789012" onZurueck={() => undefined} /></QueryClientProvider></MemoryRouter>);
}
const ohneBericht = () => { expect(document.querySelectorAll('.aui-blatt')).toHaveLength(0); expect(document.body.textContent).not.toMatch(/Kaufpreisempfehlung|CHF|Drucken|Entwurf drucken/); };
beforeEach(() => { laden.mockClear(); lage = f.lage; ergebnis = null; });

describe('Bericht ohne Antwort des Kantons', () => {
  it.each([
    ['Bodenbedeckung', { boden: [], luecken: [LUECKE.boden] }, 'Die Bodenbedeckung der Vermessung liess sich beim Kanton nicht laden'],
    ['Nachbarparzellen', { nachbarn: [], luecken: [LUECKE.liegenschaften] }, 'Die Nachbarparzellen liessen sich beim Kanton nicht laden'],
    ['Baulinien (ein Haus liesse sich rechnen, aber am falschen Ort)', { baulinien: [], luecken: [LUECKE.baulinien] }, 'Die Baulinien liessen sich beim Kanton nicht laden'],
  ] as const)('%s: der Ausfall ist der Titel, ein Knopf lädt neu, kein Blatt und kein Preis', async (_, mehr, titel) => {
    lage = { ...f.lage, ...mehr } as unknown as Lage;
    await oeffnen();
    expect(await screen.findByText(titel)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/kein Haus zu/);
    ohneBericht();
    const vorher = laden.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: 'Nochmals laden' }));
    await waitFor(() => expect(laden.mock.calls.length).toBe(vorher + 1));
  }, 60_000);

  it('ist alles geladen und keines möglich, steht der Grund da, ohne leere Blätter und ohne Preis', async () => {
    ergebnis = e => { if (e.fehler === null) e.studie.varianten = e.studie.varianten.map(v => ({ art: v.art, titel: v.titel, grund: 'Das Baufeld ist zu schmal für ein Haus.' })); return e; };
    await oeffnen();
    expect(await screen.findByText('Hier lässt die Studie kein Haus zu')).toBeTruthy();
    expect(screen.getByText('Das Baufeld ist zu schmal für ein Haus.')).toBeTruthy();
    ohneBericht();
  }, 60_000);

  it('mit dazugenommenem Nachbarn rechnet der Bericht das gemeinsame Projekt wie die Studie, nicht die Hauptparzelle allein (28. Dezember)', async () => {
    const nr = f.lage.nachbarn[0].nummer;
    ergebnis = e => { if (e.fehler === null) e.studie.varianten = e.studie.varianten.map(v => ({ art: v.art, titel: v.titel, grund: 'Probe.' })); return e; };
    auftraege.length = 0;
    await oeffnen(`?bericht=CH123456789012&dazu=${nr}`);
    expect(await screen.findByText('Hier lässt die Studie kein Haus zu')).toBeTruthy();
    expect(auftraege.at(-1)!.dazu).toEqual([nr]);
  }, 60_000);

  it('was das Haus nicht bestimmt, ist ein Hinweis mit Knopf, kein Ausfall', () => {
    const e = auftragRechnen({ lage: { ...f.lage, luecken: [LUECKE.quartierplaene] }, zone: f.zone, dazu: [], ohneSzenarien: true });
    expect(berichtAusfall(e.studie!)).toBeNull();
    expect(berichtLuecken(e.studie!)).toEqual([LUECKE.quartierplaene]);
  }, 60_000);
});
