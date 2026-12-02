import { describe, expect, it } from 'vitest';
import { gesuchZumProjekt, nenntAdresse, strasseUndNummern, strassenVon } from '@/lib/projekt-gesuch';
import { bauamtFuer, BAUAEMTER } from '@/lib/bauamt';
import type { Gesuch } from '@/lib/baugesuch-belege';

/**
 * Julian, 2. Dezember, zur Parzelle 6425 in Kloten (Dietlikerstrasse 51):
 * «ist Bau bewilligt, steht da; da muss auch der Link sein direkt in das
 * Bauamt mit der Ausschreibung». Die Ausschreibung ist die echte aus dem
 * offenen Datensatz des Kantons (BP-ZH01-0000054709); sie nennt Parzellen,
 * die es nicht mehr gibt, und hing darum an der Nachbarparzelle.
 */
const gesuch = (teil: Partial<Gesuch>): Gesuch => ({
  id: 'g', publiziert_am: '2025-07-25', gemeinde: 'Kloten', adresse: 'Dietlikerstrasse 49/51 und 53/55', parzelle_nr: '1943', egrid: 'CH970577700821',
  beschreibung: 'Abbruch 2 MFH / Neubau 2 MFH mit gemeinsamer Tiefgarage', bauherrschaft: null, parzelle_id: 'nachbar', nachbar_egrids: ['CH157008770579'],
  erfasst_am: '2025-07-25', quelle: 'zh-statistik', publikation_nr: 'BP-ZH01-0000054709', publikation_id: '9af63c78-bb8d-462e-b636-6b73d4a436f9', publiziert_bis: '2026-07-25', ...teil,
});
const hier = { parzelleId: 'p6425', egrid: 'CH157008770579', adressen: ['Dietlikerstrasse 51'] };

describe('Die Ausschreibung zum Projekt', () => {
  it('liest alle Hausnummern einer Ausschreibung', () => {
    expect(strasseUndNummern('Dietlikerstrasse 49/51 und 53/55')).toEqual({ strasse: 'dietlikerstrasse', nummern: ['49', '51', '53', '55'] });
    expect(strasseUndNummern('Dietlikerstrasse 57 - 73, 8302 Kloten')!.nummern).toContain('65');
    expect(strasseUndNummern('Alte Landstrasse 16a/b und 18 / 20')).toEqual({ strasse: 'alte landstrasse', nummern: ['16a', '16b', '18', '20'] });
    // Beide Enden ungerade: nur diese Strassenseite. Ein gerades und ein ungerades Ende: jede Nummer.
    expect(strasseUndNummern('Rebweg 1-13')!.nummern).toEqual(['1', '3', '5', '7', '9', '11', '13']);
    expect(strasseUndNummern('Hofmattweg 1-4')!.nummern).toEqual(['1', '2', '3', '4']);
    expect(strasseUndNummern('Dörflistrasse 21-28')!.nummern).toHaveLength(8);
    // Eine Liste mit Kommas ist eine Liste; abgeschnitten wird nur Postleitzahl mit Ort oder eine zweite Strasse.
    expect(strasseUndNummern('Kaiserstuhlstrasse 6, 8')).toEqual({ strasse: 'kaiserstuhlstrasse', nummern: ['6', '8'] });
    expect(strasseUndNummern('Musterstrasse 6, 8, 10, 12, 14, 16, 18')!.nummern).toHaveLength(7);
    expect(strasseUndNummern('Florhofstrasse 9/13, Kreuzstrasse 4a/4b')!.nummern).toEqual(['9', '13']);
    // Die Nummern einer zweiten Strasse gehören nicht zur ersten.
    expect(strasseUndNummern('Zürichstrasse 63/65 und Betpurstrasse 2/4')).toEqual({ strasse: 'zürichstrasse', nummern: ['63', '65'] });
    expect(strasseUndNummern('Felsenburgstrasse 7, 9, 11 und Seestrasse 13')!.nummern).toEqual(['7', '9', '11']);
    // Wiederholt das Gesuch die eigene Strasse, ist sie keine fremde (Kilchberg, BP-ZH01-0000055886).
    expect(strasseUndNummern('Musterweg 9 und Musterweg 11 (Inventarobjekt-Nr. 1)')).toEqual({ strasse: 'musterweg', nummern: ['9', '11'] });
    expect(strasseUndNummern('Musterstr. 9 / Musterstrasse 11a')!.nummern).toEqual(['9', '11a']);
    expect(strasseUndNummern('See 3 und Seeb 5')!.nummern).toEqual(['3']);
    expect(nenntAdresse(gesuch({ adresse: 'Musterweg 9 und Musterweg 11 (Inventarobjekt-Nr. 1)' }), ['Musterweg 11'])).toBe(true);
    expect(strasseUndNummern('Dorfstr. 7')).toEqual({ strasse: 'dorfstrasse', nummern: ['7'] });
    // Ohne Hausnummer gibt es nichts zu vergleichen.
    expect(strasseUndNummern('Hagenholzstrasse')).toBeNull();
    expect(strasseUndNummern(null)).toBeNull();
  });

  it('findet die Ausschreibung über die Hausnummer, wenn sie an der Nachbarparzelle hängt', () => {
    const g = gesuch({});
    expect(nenntAdresse(g, ['Dietlikerstrasse 51'])).toBe(true);
    expect(gesuchZumProjekt([g], hier)).toBe(g);
    // Eine andere Nummer oder eine andere Strasse ist ein anderes Projekt.
    expect(nenntAdresse(g, ['Dietlikerstrasse 52'])).toBe(false);
    expect(nenntAdresse(g, ['Lindenstrasse 51'])).toBe(false);
    expect(gesuchZumProjekt([gesuch({ adresse: 'Dietlikerstrasse 48', beschreibung: 'Mobilfunkanlage' })], hier)).toBeNull();
    // «51a» im Register und «51» in der Ausschreibung sind dasselbe Haus.
    expect(nenntAdresse(g, ['Dietlikerstrasse 51a'])).toBe(true);
    // Eine Liste mit Kommas nennt jede ihrer Nummern, ein Bereich nur seine Strassenseite.
    expect(nenntAdresse(gesuch({ adresse: 'Kaiserstuhlstrasse 6, 8' }), ['Kaiserstuhlstrasse 8'])).toBe(true);
    expect(nenntAdresse(gesuch({ adresse: 'Dietlikerstrasse 57 - 73, 8302 Kloten' }), ['Dietlikerstrasse 60'])).toBe(false);
    expect(nenntAdresse(gesuch({ adresse: 'Dietlikerstrasse 57 - 73, 8302 Kloten' }), ['Dietlikerstrasse 65'])).toBe(true);
    // Hausen am Albis, BP-ZH01-0000053623: Anlagen auf den ungeraden Nummern; gegenüber stehen andere Projekte.
    const pv = gesuch({ gemeinde: 'Hausen am Albis', adresse: 'Jakob-Zürrer-Strasse 1-29 (ungerade Nummern)', beschreibung: 'PV-Anlagen' });
    expect(nenntAdresse(pv, ['Jakob-Zürrer-Strasse 8a'])).toBe(false);
    expect(nenntAdresse(pv, ['Jakob-Zürrer-Strasse 7'])).toBe(true);
    expect(nenntAdresse(gesuch({ adresse: 'Dietlikerstrasse 51 / Lindenweg 3' }), ['Dietlikerstrasse 3'])).toBe(false);
  });

  it('ein Gesuch an der Parzelle selbst geht vor; von mehreren zählt das jüngste', () => {
    const nebenan = gesuch({ id: 'nebenan' });
    const eigen = gesuch({ id: 'eigen', egrid: 'CH157008770579', adresse: 'Dietlikerstrasse 51', publiziert_am: '2024-01-10' });
    expect(gesuchZumProjekt([nebenan, eigen], hier)!.id).toBe('eigen');
    const aelter = gesuch({ id: 'aelter', publiziert_am: '2023-03-01' });
    expect(gesuchZumProjekt([aelter, nebenan], { ...hier, egrid: 'CH000000000000', parzelleId: null })!.id).toBe('nebenan');
    expect(gesuchZumProjekt([], hier)).toBeNull();
  });

  it('gesucht wird in den Strassen des Projekts, höchstens zwei', () => {
    expect(strassenVon(['Dietlikerstrasse 51', 'Dietlikerstrasse 49', null, 'Rebweg 3', 'Thalstrasse 14'])).toEqual(['Dietlikerstrasse', 'Rebweg']);
    expect(strassenVon(['Hagenholzstrasse', ''])).toEqual([]);
  });

  it('das Bauamt: nur Gemeinden, deren Seite nachgesehen ist', () => {
    expect(bauamtFuer('ZH', 'Kloten')).toMatchObject({ stelle: 'Baupolizei der Stadt Kloten', ausschreibungen: 'https://www.kloten.ch/baupublikationen', auskunft: 'https://www.kloten.ch/bauen' });
    expect(bauamtFuer('ZH', 'Opfikon')).toBeNull();
    expect(bauamtFuer(null, 'Kloten')).toBeNull();
    for (const [k, b] of Object.entries(BAUAEMTER)) {
      expect(k).toBe(`${b.kanton}:${b.gemeinde.toLowerCase()}`);
      expect(b.ausschreibungen).toMatch(/^https:\/\//);
      expect(b.auskunft).toMatch(/^https:\/\//);
      expect(b.geprueft).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });
});
