import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ProjektHinweis } from '@/components/ProjektHinweis';
import { projektAus } from '@/lib/bauprojekt';
import type { Gesuch } from '@/lib/baugesuch-belege';

/** Der Knopf aufs Projekt: Amtsblatt, solange es zeigt, sonst Gebäuderegister. */
const projekt = projektAus([{ featureId: '192104376_0', attributes: { egid: '192104376', gstat: 1002, gastw: 5, ganzwhg: 2, warea: [60, 96], gexpdat: '16.11.2026' } }]);
const gesuch = (bis: string): Gesuch => ({
  id: 'g', publiziert_am: '2025-07-25', gemeinde: 'Kloten', adresse: 'Dietlikerstrasse 49', parzelle_nr: '6424', egrid: 'CH970577700821',
  beschreibung: 'Neubau MFH', bauherrschaft: null, parzelle_id: 'p', nachbar_egrids: null, erfasst_am: '2025-07-25', quelle: 'zh-statistik',
  publikation_nr: 'BP-ZH01-0000054709', publikation_id: '9af63c78-bb8d-462e-b636-6b73d4a436f9', publiziert_bis: bis,
});
const ziel = () => screen.getByRole('link', { name: /Projekt ansehen/ }).getAttribute('href');

describe('Hinweis aufs Projekt', () => {
  it('ohne Projekt und ohne Gesuch: nichts', () => {
    const { container } = render(<ProjektHinweis projekt={null} gesuch={null} />);
    expect(container.innerHTML).toBe('');
  });
  it('Publikation noch öffentlich: Knopf aufs Amtsblatt, dazu PDF und Register', () => {
    render(<ProjektHinweis projekt={projekt} gesuch={gesuch('2099-01-01')} wo="Die Machbarkeit" />);
    expect(ziel()).toBe('https://amtsblatt.zh.ch/#!/search/publications/detail/9af63c78-bb8d-462e-b636-6b73d4a436f9');
    expect(screen.getByRole('link', { name: 'Im Gebäuderegister' })).toBeTruthy();
    expect(screen.getByText(/Die Machbarkeit rechnet mit diesen Zahlen/)).toBeTruthy();
  });
  it('Publikation abgelaufen: Knopf auf den Bau im Register, Hinweis auf die Gemeinde', () => {
    render(<ProjektHinweis projekt={projekt} gesuch={gesuch('2025-07-25')} />);
    expect(ziel()).toMatch(/^https:\/\/map\.geo\.admin\.ch\/.*features=192104376_0/);
    expect(screen.queryByRole('link', { name: 'Publikation als PDF' })).toBeNull();
    expect(screen.getByText(/liegen bei der Gemeinde Kloten/)).toBeTruthy();
  });
  // Julian, 2. Dezember, zur Parzelle 6425 in Kloten: «ist Bau bewilligt, steht da; da muss auch der Link sein
  // direkt in das Bauamt mit der Ausschreibung».
  it('die Ausschreibung steht mit Datum, Nummer, Wortlaut und Adresse da', () => {
    render(<ProjektHinweis projekt={projekt} gesuch={{ ...gesuch('2025-07-25'), adresse: 'Dietlikerstrasse 49/51 und 53/55', beschreibung: 'Abbruch 2 MFH / Neubau 2 MFH mit gemeinsamer Tiefgarage' }} kanton="ZH" gemeinde="Kloten" />);
    expect(screen.getByText('Ausschreibung vom 25.07.2025 (Amtsblatt BP-ZH01-0000054709): Abbruch 2 MFH / Neubau 2 MFH mit gemeinsamer Tiefgarage, Dietlikerstrasse 49/51 und 53/55.')).toBeTruthy();
  });
  it('zeigt das Amtsblatt die Ausschreibung nicht mehr, führt der Weg ins Bauamt der Gemeinde', () => {
    render(<ProjektHinweis projekt={projekt} gesuch={gesuch('2025-07-25')} kanton="ZH" gemeinde="Kloten" />);
    expect(screen.getByRole('link', { name: 'Bauamt Kloten' })).toHaveAttribute('href', 'https://www.kloten.ch/bauen');
    expect(screen.getByRole('link', { name: 'Baupublikationen Kloten' })).toHaveAttribute('href', 'https://www.kloten.ch/baupublikationen');
    expect(screen.getByText(/Das Amtsblatt zeigte die Ausschreibung bis 25\.07\.2025; Pläne und Bewilligung liegen bei der Baupolizei der Stadt Kloten\./)).toBeTruthy();
  });
  it('solange das Amtsblatt sie zeigt, führt der Knopf dorthin, ohne Umweg übers Bauamt', () => {
    render(<ProjektHinweis projekt={projekt} gesuch={gesuch('2099-01-01')} kanton="ZH" gemeinde="Kloten" />);
    expect(ziel()).toMatch(/^https:\/\/amtsblatt\.zh\.ch\//);
    expect(screen.queryByRole('link', { name: 'Bauamt Kloten' })).toBeNull();
  });
  it('ein bewilligtes Projekt ohne geladene Ausschreibung: das steht da, mit dem Bauamt', () => {
    render(<ProjektHinweis projekt={projekt} gesuch={null} kanton="ZH" gemeinde="Kloten" />);
    expect(screen.getByText(/Zu diesem Projekt ist keine Ausschreibung geladen; Auskunft gibt die Baupolizei der Stadt Kloten\./)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Bauamt Kloten' })).toBeTruthy();
  });
  it('solange gesucht wird, steht kein Urteil über die Ausschreibung da', () => {
    render(<ProjektHinweis projekt={projekt} gesuch={null} suche="laeuft" kanton="ZH" gemeinde="Kloten" />);
    expect(screen.queryByText(/Ausschreibung geladen/)).toBeNull();
  });
  it('ist die Suche gescheitert, sagt die Seite das und nicht «keine geladen»', () => {
    render(<ProjektHinweis projekt={projekt} gesuch={null} suche="gescheitert" kanton="ZH" gemeinde="Kloten" />);
    expect(screen.queryByText(/keine Ausschreibung geladen/)).toBeNull();
    expect(screen.getByText(/Ob zu diesem Projekt eine Ausschreibung geladen ist, liess sich nicht nachsehen; Auskunft gibt die Baupolizei der Stadt Kloten\./)).toBeTruthy();
  });
  it('eine Gemeinde, deren Bauamt nicht nachgesehen ist, bekommt keinen geratenen Verweis', () => {
    render(<ProjektHinweis projekt={projekt} gesuch={gesuch('2025-07-25')} kanton="ZH" gemeinde="Opfikon" />);
    expect(screen.queryByRole('link', { name: /Bauamt/ })).toBeNull();
    expect(screen.getByText(/liegen bei der Gemeinde Kloten/)).toBeTruthy();
  });
  it('nur ein abgelaufenes Gesuch: Knopf auf die Parzelle im Register', () => {
    render(<ProjektHinweis projekt={null} gesuch={gesuch('2025-07-25')} />);
    expect(ziel()).toMatch(/swisssearch=CH970577700821/);
  });
});
