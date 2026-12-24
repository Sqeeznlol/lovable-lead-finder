/**
 * Prüfliste oben in der Studie (19. Dezember, nach cubarc.at): Lindengartenstrasse 6, Kloten (Bauordnung
 * gegengeprüft) und derselbe Fall ohne eingelesene Bauordnung: dann nie «erfüllt» an Abstand, Höhe und Ziffer.
 */
import { describe, expect, it } from 'vitest';
import { volumenstudie } from '@/lib/architekt/studie';
import { bauprojekt } from '@/lib/architekt/projekt';
import { pruefliste } from '@/lib/architekt/pruefliste';
import type { Variante } from '@/lib/architekt/typen';
import { fall } from './faelle';

const f = fall('lindengarten');
const s = volumenstudie(f.lage, f.zone, 'ZH', f.zone.gemeinde);
const v = s.varianten.find((x): x is Variante => !('grund' in x))!;
const p = bauprojekt(v, s.recht);
const befunde = 'grund' in p ? null : p.befunde;

describe('Prüfliste', () => {
  it('nennt sieben Punkte in fester Reihenfolge', () => {
    expect(pruefliste({ recht: s.recht, variante: v, befunde }).map(x => x.titel)).toEqual(['Zone', 'Ortsbild und Schutz', 'Grenzabstand', 'Höhe', 'Ziffer', 'Parkplätze', 'Lift']);
  });
  it('Kloten eingelesen: Abstand und Ziffer erfüllt, mit Artikel der Bauordnung', () => {
    const l = pruefliste({ recht: s.recht, variante: v, befunde });
    const ziffer = l.find(x => x.titel === 'Ziffer')!;
    expect(ziffer.stand).toBe('erfuellt');
    expect(ziffer.wert).toMatch(/von/);
    expect(l.find(x => x.titel === 'Grenzabstand')!.quelle).toMatch(/Art\./);
  });
  it('nicht eingelesen: kein Haken an Abstand, Höhe, Ziffer, sondern «offen, Annahme»', () => {
    const recht = { ...s.recht, erlass: null, abstaendeGelesen: false };
    const l = pruefliste({ recht, variante: v, befunde });
    for (const t of ['Grenzabstand', 'Höhe', 'Ziffer'] as const) {
      const x = l.find(y => y.titel === t)!;
      expect(x.stand).toBe('offen');
      expect(x.annahme).toBe(true);
    }
  });
  it('Parkplätze nach Annahme bleiben offen, nie erfüllt', () => {
    const x = pruefliste({ recht: s.recht, variante: v, befunde }).find(y => y.titel === 'Parkplätze')!;
    expect(x.stand).toBe('offen');
  });
  it('ohne Projekt: Lift offen, nicht erfüllt', () => {
    const x = pruefliste({ recht: s.recht, variante: v, befunde: null }).find(y => y.titel === 'Lift')!;
    expect(x.stand).toBe('offen');
  });
  it('Höhe über dem Höchstmass ist nicht erfüllt', () => {
    if (!s.recht.hoehe) return;
    const hoch = { ...v, koerper: v.koerper.map(k => ({ ...k, hoehe: s.recht.hoehe!.wert + 2 })) };
    expect(pruefliste({ recht: s.recht, variante: hoch, befunde }).find(y => y.titel === 'Höhe')!.stand).toBe('verletzt');
  });
});
