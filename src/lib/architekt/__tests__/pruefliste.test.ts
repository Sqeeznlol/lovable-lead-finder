/**
 * Prüfliste oben in der Studie (19. Dezember, nach cubarc.at): Lindengartenstrasse 6, Kloten (Bauordnung
 * gegengeprüft) und derselbe Fall ohne eingelesene Bauordnung: dann nie «erfüllt» an Abstand, Höhe und Ziffer.
 */
import { describe, expect, it } from 'vitest';
import { volumenstudie } from '@/lib/architekt/studie';
import { bauprojekt } from '@/lib/architekt/projekt';
import { rechtMessen } from '@/lib/architekt/rechtspruefung';
import { pruefliste } from '@/lib/architekt/pruefliste';
import type { Variante } from '@/lib/architekt/typen';
import { fall } from './faelle';

const f = fall('lindengarten');
const s = volumenstudie(f.lage, f.zone, 'ZH', f.zone.gemeinde);
const v = s.varianten.find((x): x is Variante => !('grund' in x))!;
const p = bauprojekt(v, s.recht);
const projekt = 'grund' in p ? null : p;

describe('Prüfliste', () => {
  it('nennt seine Punkte in fester Reihenfolge, seit dem 27. Dezember mit Wohnanteil und, wo sie gemessen sind, Gebäudeabstand und (28. Dezember) Abgrabung, dazu weitere Masse und was offen bleibt', () => {
    expect(pruefliste({ recht: s.recht, variante: v, projekt }).map(x => x.titel)).toEqual(['Zone', 'Ortsbild und Schutz', 'Grenzabstand', 'Höhe', 'Ziffer', 'Wohnanteil', 'Parkplätze', 'Zugang', 'Lift', 'Übrige Regeln']);
    const gemessen = { ...projekt!, recht: rechtMessen(projekt!, v, s.recht, f.lage) };
    expect(pruefliste({ recht: s.recht, variante: v, projekt: gemessen }).map(x => x.titel)).toEqual(['Zone', 'Ortsbild und Schutz', 'Grenzabstand', 'Gebäudeabstand', 'Höhe', 'Abgrabung', 'Ziffer', 'Wohnanteil', 'Parkplätze', 'Zugang', 'Lift', 'Weitere Masse', 'Übrige Regeln']);
  });
  it('Kloten eingelesen: Abstand und Ziffer erfüllt, mit Artikel der Bauordnung', () => {
    const l = pruefliste({ recht: s.recht, variante: v, projekt });
    const ziffer = l.find(x => x.titel === 'Ziffer')!;
    expect(ziffer.stand).toBe('erfuellt');
    expect(ziffer.wert).toMatch(/von/);
    expect(l.find(x => x.titel === 'Grenzabstand')!.quelle).toMatch(/Art\./);
  });
  it('nicht eingelesen: kein Haken an Abstand, Höhe, Ziffer, sondern «offen, Annahme»', () => {
    const recht = { ...s.recht, erlass: null, abstaendeGelesen: false };
    const l = pruefliste({ recht, variante: v, projekt });
    for (const t of ['Grenzabstand', 'Höhe', 'Ziffer'] as const) {
      const x = l.find(y => y.titel === t)!;
      expect(x.stand).toBe('offen');
      expect(x.annahme).toBe(true);
    }
  });
  it('Parkplätze nach Annahme bleiben offen, nie erfüllt', () => {
    const x = pruefliste({ recht: s.recht, variante: v, projekt }).find(y => y.titel === 'Parkplätze')!;
    expect(x.stand).toBe('offen');
  });
  it('ohne Projekt: Lift offen, nicht erfüllt', () => {
    const x = pruefliste({ recht: s.recht, variante: v, projekt: null }).find(y => y.titel === 'Lift')!;
    expect(x.stand).toBe('offen');
  });
  it('Höhe über dem Höchstmass ist nicht erfüllt', () => {
    if (!s.recht.hoehe) return;
    // Seit dem 25. Dezember zählt das gerechnete Mass bis zur Traufe (hoehe.ts), nicht `koerper.hoehe`: das Haus steht
    // darum 3 m höher über demselben Gelände.
    const hoch = { ...v, koerper: v.koerper.map(k => ({ ...k, kote: k.kote! + 3, gelaendeUeberEg: (k.gelaendeUeberEg ?? 0) - 3 })) };
    expect(pruefliste({ recht: s.recht, variante: hoch, projekt }).find(y => y.titel === 'Höhe')!.stand).toBe('verletzt');
  });
});
