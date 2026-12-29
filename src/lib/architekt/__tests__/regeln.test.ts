/**
 * Jede Regel mit Zahl in den Bauordnungsdateien ist gemessen, gerechnet, offen geführt oder ausdrücklich nur eine Angabe (elfte Abnahme, 28. Dezember 2026:
 * vier Ursachen, die die Seite sperrten, standen als Zahl in der Datei, und niemand las sie). Kommt eine Zahl oder ein Hinweis mit Zahl dazu, ohne dass
 * regeln.ts sie führt, wird dieser Test rot.
 */
import { describe, expect, it } from 'vitest';
import { baurecht } from '@/lib/architekt/baurecht';
import { FELDER, HINWEISE, offeneRegeln, regelnDerDatei } from '@/lib/architekt/regeln';
import { BAUORDNUNGEN } from '@/lib/bauordnungen-daten';
import type { ZonenRegeln } from '@/lib/machbarkeit';

const dateien = BAUORDNUNGEN as unknown as Record<string, unknown>[];
const zone = (gemeinde: string, abkuerzung: string): ZonenRegeln => ({ bezeichnung: 'Wohnzone', abkuerzung, gemeinde, az: null, bmz: null, uez: null, vollgeschosse: null, dachgeschosse: null, untergeschosse: null, hoehe: null, hoeheArt: null, firsthoehe: null, wohnanteilMin: null, rechtsstatus: 'inKraft', dokument: null, bauzone: true, quelle: 'kanton' }) as ZonenRegeln;

describe('Regeln mit Zahl', () => {
  it('keine Zahl und kein Hinweis mit Zahl steht ungelesen in einer Datei', () => {
    const alle = dateien.flatMap(d => regelnDerDatei(d).map(r => ({ ...r, gemeinde: d.gemeinde as string })));
    expect(alle.filter(r => !r.regel).map(r => `${r.gemeinde}: ${r.pfad}`)).toEqual([]);
    expect(dateien.length).toBe(8);
    // Von Hand gezählt am 29. Dezember 2026: 113 Hinweise mit Zahl (Stäfa 21, Maur 12, Uster 15, Winterthur 17, Zürich 10, Horgen 12, Bülach 13, Kloten 13); eine neue Zahl in einer Datei hebt die Summe, und jemand sieht hin.
    expect(alle.filter(r => /^(hinweise|huelle|gestaltung): /.test(r.pfad)).length).toBe(113);
    for (const r of alle) if (r.regel!.stand === 'gemessen') expect(r.regel!.regel, r.pfad).toBeTruthy(); else expect(r.regel!.wo.length, r.pfad).toBeGreaterThan(3);
  });
  it('eine neue Zahl ohne Eintrag fällt auf, und ein Eintrag ohne Hinweis in der Datei auch', () => {
    const maur = structuredClone(dateien.find(d => d.gemeinde === 'Maur')!) as { huelle: Record<string, unknown>; hinweise: string[] };
    maur.huelle.gebaeudebreite = 12; maur.hinweise.push('Balkone höchstens 3 m tief (Art. 99).');
    expect(regelnDerDatei(maur as never).filter(r => !r.regel).map(r => r.pfad)).toEqual(['huelle.gebaeudebreite', 'hinweise: Balkone höchstens 3 m tief (Art. 99).']);
    for (const d of dateien) {
      const { hinweise = [], huelle, gestaltung } = d as { hinweise?: string[]; huelle?: { hinweise?: string[] }; gestaltung?: { regeln: { wortlaut: string }[] } }, da = { hinweise, huelle: huelle?.hinweise ?? [], gestaltung: gestaltung?.regeln.map(r => r.wortlaut) ?? [] };
      for (const h of HINWEISE[d.bfs as number]) expect(da[h.liste].filter(t => t.startsWith(h.beginn)), `${d.gemeinde as string}: ${h.beginn}`).toHaveLength(1);
    }
  });
  it('was niemand prüft, steht für die Zone des Hauses in der Prüfliste', () => {
    const offen = (g: string, z: string) => offeneRegeln(baurecht(zone(g, z), 'ZH', g)).join(' | ');
    expect(offen('Kloten', 'W4')).toMatch(/Nichtbauzone.*Sicherheitszonenplan.*Parkplatzreglement/);
    expect(offen('Stäfa', 'W2/1.0')).toMatch(/Aussichtsschutz/);
    expect(offen('Stäfa', 'W3/2.4')).not.toMatch(/Aussichtsschutz|Kernzone/);
    expect(offen('Horgen', 'W 1.6')).not.toMatch(/Verkehrsbaulinien/);
    expect(offen('Winterthur', 'W2/1.2')).toMatch(/Sonderbauvorschriften/);
    expect(offeneRegeln(baurecht(zone('Nirgends', 'W2'), 'ZH', 'Nirgends'))).toEqual([]);
  });
  it('die Zahlen, die in der elften Abnahme niemand las, sind gemessen', () => {
    for (const f of ['schraegdach.hoehe', 'schraegdach.neigung', 'huelle.unterirdisch.**', 'huelle.hang.sichtbarAnteil', 'huelle.erdgeschossHoch.ueber', 'zonen.*.gruenflaeche', 'huelle.begruenung.unbebaut', 'attikaaufbau.anteil']) expect(FELDER[f].stand, f).toBe('gemessen');
  });
});
