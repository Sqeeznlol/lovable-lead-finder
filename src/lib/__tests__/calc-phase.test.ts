import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { beiMir, inWahl, phase, phaseText, startWahl, type Zustand } from '@/lib/calc-ablauf';
import { cockpitZiele } from '@/components/Cockpit';

/**
 * Julian, 22. November: «man muss auch sehen, in welcher Phase die
 * Rechnung ist ... wo ist sie aktuell?». Die Namen kommen aus «Wer was
 * tut» (angebot_person); hier stehen nur Testnamen.
 */
const personen = [
  { name: 'TEST Entscheid', rollen: ['visum', 'unterschrift'] },
  { name: 'TEST Unterschrift', rollen: ['unterschrift'] },
];
const am = '2026-11-22T10:00:00Z';

describe('Phase einer Kalkulation', () => {
  it('Entwurf liegt bei dem, der ihn angelegt hat', () => {
    const p = phase({ zustand: 'entwurf', verlauf: [], von: 'TEST Ersteller' }, personen);
    expect(p).toEqual({ nr: 1, titel: 'Rechnen und einreichen', bei: 'TEST Ersteller' });
    expect(phaseText(p)).toBe('Phase 1 von 3 · Rechnen und einreichen · bei TEST Ersteller');
  });

  it('Preis festlegen und Verschicken liegen bei wem entscheidet, nicht bei allen Eingetragenen', () => {
    expect(phaseText(phase({ zustand: 'pruefung', verlauf: [] }, personen))).toBe('Phase 2 von 3 · Preis festlegen · bei TEST Entscheid');
    expect(phaseText(phase({ zustand: 'angebot', verlauf: [] }, personen))).toBe('Phase 3 von 3 · Verschicken · bei TEST Entscheid');
  });

  it('Stände des alten Wegs zählen als Phase 2', () => {
    for (const zustand of ['visum', 'kontrolle', 'bestaetigung'] as const) {
      expect(phase({ zustand, verlauf: [] }, personen).nr).toBe(2);
    }
  });

  it('ohne eingetragene Person steht kein erfundener Name', () => {
    expect(phaseText(phase({ zustand: 'pruefung', verlauf: [] }, []))).toBe('Phase 2 von 3 · Preis festlegen');
  });

  it('Verschickt und Abgelehnt nennen, wer es tat', () => {
    const verlauf = [{ schritt: 'einreichen', name: 'TEST Ersteller', am }, { schritt: 'senden', name: 'TEST Entscheid', am }];
    expect(phaseText(phase({ zustand: 'gesendet', verlauf }, personen))).toBe('Verschickt · von TEST Entscheid');
    expect(phaseText(phase({ zustand: 'abgelehnt', verlauf: [{ schritt: 'ablehnen', name: 'TEST Entscheid', am }] }, personen))).toBe('Abgelehnt · von TEST Entscheid');
  });
});

/**
 * Roter Faden, Paket 7: die Liste zeigt zuerst, was bei dir liegt; die
 * Phasen 1, 2 und 3 filtern getrennt; Tim sieht in Phase 2 oben die
 * Entscheidung. Cockpit bis «Preis festlegen» höchstens zwei Klicks.
 */
describe('Liste der Kalkulationen', () => {
  const k = (zustand: Zustand, von?: string) => ({ zustand, verlauf: von ? [{ schritt: 'einreichen', name: von, am }] : [] });
  const liste = [k('entwurf', 'TEST Ersteller'), k('pruefung'), k('kontrolle'), k('angebot'), k('gesendet'), k('abgelehnt')];

  it('«bei dir» zählt für wen entscheidet Phase 2 und 3, für den Ersteller seinen Entwurf', () => {
    expect(liste.filter(x => inWahl(x, 'bei-dir', 'test entscheid', personen)).map(x => x.zustand)).toEqual(['pruefung', 'kontrolle', 'angebot']);
    expect(liste.filter(x => inWahl(x, 'bei-dir', 'TEST Ersteller', personen)).map(x => x.zustand)).toEqual(['entwurf']);
    expect(liste.filter(x => inWahl(x, 'bei-dir', '', personen))).toEqual([]);
    expect(beiMir({ nr: 2, titel: 'Preis festlegen', bei: 'TEST A oder TEST B' }, 'TEST B')).toBe(true);
    expect(beiMir({ nr: null, titel: 'Verschickt', bei: 'TEST B' }, 'TEST B')).toBe(false);
  });

  it('die Phasen filtern getrennt, jede Kalkulation steht in genau einer Liste', () => {
    for (const x of liste) {
      const treffer = ([1, 2, 3, 'gesendet', 'abgelehnt'] as const).filter(w => inWahl(x, w, '', personen));
      expect(treffer).toHaveLength(1);
    }
    expect(liste.filter(x => inWahl(x, 2, '', personen)).map(x => x.zustand)).toEqual(['pruefung', 'kontrolle']);
  });

  it('das Cockpit führt in die richtige Liste, sonst steht «bei dir» zuerst', () => {
    expect(startWahl('pruefen', 'TEST')).toBe(2);
    expect(startWahl('entwuerfe', 'TEST')).toBe(1);
    expect(startWahl('gesendet', '')).toBe('gesendet');
    expect(startWahl(null, 'TEST')).toBe('bei-dir');
    expect(startWahl(null, '')).toBe(2);
  });

  it('Cockpit bis «Preis festlegen» höchstens zwei Klicks', () => {
    // Eine wartend: der Tipp im Cockpit öffnet sie (1 Klick).
    expect(cockpitZiele(['a'])).toMatchObject({ preise: '/calc?calc=a' });
    // Mehrere: Tipp im Cockpit zeigt nur Phase 2 (1), dann die Zeile (2).
    const ziel = new URL(cockpitZiele(['a', 'b']).preise, 'https://x.ch');
    expect(startWahl(ziel.searchParams.get('liste'), 'TEST')).toBe(2);
    // Die offene Kalkulation zeigt in Phase 2 die Entscheidung oben, vor Nachricht und Verlauf.
    const ablauf = readFileSync('src/components/calc/Ablauf.tsx', 'utf8');
    const oben = ablauf.indexOf("{k.zustand === 'pruefung' && naechster}");
    expect(oben).toBeGreaterThan(0);
    expect(oben).toBeLessThan(ablauf.indexOf('Bescheid geben'));
    expect(oben).toBeLessThan(ablauf.indexOf('<Aufklapper titel={`Verlauf'));
    const tafel = ablauf.slice(ablauf.indexOf('const naechster'));
    expect(tafel.indexOf('<GutachtenVergleich')).toBeLessThan(tafel.indexOf('Vorschlag von Aurora'));
    expect(tafel.indexOf("preisfeld('Kaufpreis im Angebot')")).toBeLessThan(tafel.indexOf('Vorschlag von Aurora'));
  });

  it('keine Reiter mehr über der Liste: die Phasen sind die Auswahl', () => {
    const seite = readFileSync('src/components/CalcYouLater.tsx', 'utf8');
    expect(seite).not.toMatch(/<Reiter/);
    expect(seite).not.toMatch(/unterwegs`/);
  });
});
