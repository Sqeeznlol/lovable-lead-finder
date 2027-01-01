/** Wann ein Haus mit einer Form das heutige ersetzt (formen-wahl.ts): je Bedingung ein Gegenfall, und einmal ganz an der Kehlhofstrasse 22. */
import { describe, expect, it } from 'vitest';
import { FORM_GRENZEN } from '@/lib/architekt/formen';
import { formenPruefen, formErsetzt, formWaende, massstabVon, mitForm, woranEsFehlt, type Massstab } from '@/lib/architekt/projekt/formen-wahl';
import type { Fassade, Szenario, SzenarienErgebnis } from '@/lib/architekt/projekt/szenarien';
import { rechtMessen } from '@/lib/architekt/rechtspruefung';
import { volumenstudie } from '@/lib/architekt/studie';
import type { Variante } from '@/lib/architekt/typen';
import { fall } from './faelle';

const heute: Massstab = { hnf: 400, offenePlaetze: 1, ohneAussenraum: 0, unterMindestwert: 0, groessteWohnung: 120, wand: 'putz', vorbehalt: false, wahl: 'realistisch.ruhig' };
type Wohnung = { hnf: number; aussenplatz?: object | null; balkon: number };
const fassade = (o: { hnf?: number; whg?: Wohnung[]; park?: [number, number]; rot?: object[]; unter?: string[]; frei?: boolean } = {}): Fassade => ({
  art: 'putz', hnf: o.hnf ?? 410, rot: o.rot ?? [], variante: { bewertung: { unter: o.unter ?? [], werte: { freiraum: 40 }, mindest: { freiraum: 63 }, saetze: {} } },
  projekt: { wohnungen: o.whg ?? [{ hnf: 100, aussenplatz: {}, balkon: 0 }], garage: { plaetze: (o.park ?? [6, 6])[0], noetig: (o.park ?? [6, 6])[1] }, befunde: [], freigabe: { frei: o.frei ?? true, gruende: o.frei === false ? [{ regel: 'bild', satz: 'Zwei Zeichnungen widersprechen sich.' }] : [] } },
}) as unknown as Fassade;
const szenario = (f: Fassade): Szenario => ({ id: 'versatz', name: 'Versetztes Haus', ziel: 'zwei Häuser; 410 m²', projekt: f.projekt, hnf: f.hnf, wohnungen: 1, rot: f.rot, fassaden: [f] }) as unknown as Szenario;

describe('Die Regel', () => {
  it('ersetzt mit mindestens gleich viel Fläche, auch mit einem offenen Parkplatz mehr', () => {
    expect(formErsetzt(szenario(fassade()), heute)).toEqual({ ja: true, warum: null });
    expect(formErsetzt(szenario(fassade({ hnf: 400, park: [7, 9] })), heute).ja).toBe(true);
  });
  it.each([
    ['weniger Fläche, auch wenig', { hnf: 399 }, /399 statt 400 m²/],
    ['eine verletzte Regel', { rot: [{ regel: 'Grenzabstand', ist: '4.2 m' }] }, /Grenzabstand \(4\.2 m\)/],
    ['zwei offene Parkplätze mehr', { park: [6, 9] as [number, number] }, /3 Parkplätze bleiben offen/],
    ['eine Wohnung ohne Aussenraum mehr', { whg: [{ hnf: 90, aussenplatz: null, balkon: 0 }] }, /1 Wohnung ohne Aussenraum/],
    ['ein verfehlter Mindestwert mehr', { unter: ['freiraum'] }, /Freiraum 40 statt mindestens 63/],
    ['eine Wohnung über 150 m²', { whg: [{ hnf: 163, aussenplatz: {}, balkon: 0 }] }, /eine Wohnung mit 163 m²/],
    ['gesperrte Zeichnungen', { frei: false }, /widersprechen sich/],
  ] as const)('nicht: %s', (_, o, satz) => {
    const x = formErsetzt(szenario(fassade(o as Parameters<typeof fassade>[0])), heute);
    expect(x.ja).toBe(false);
    expect(x.warum).toMatch(satz);
  });
  it('ein Vorbehalt, den das heutige Haus nicht hat, hält sie auf; hat es ihn auch, nicht', () => {
    expect(woranEsFehlt(fassade(), heute, 'Vorbehalt: nicht gelesen.')).toMatch(/Vorbehalt/);
    expect(woranEsFehlt(fassade(), { ...heute, vorbehalt: true }, 'Vorbehalt: nicht gelesen.')).toBeNull();
  });
  it('der Massstab: die Empfehlung, und die Fläche von «Maximal», wo es mehr bringt; ohne aufgehendes Haus nur die Regeln', () => {
    const sz = (f: Fassade, empfohlen: string | null) => ({ szenarien: [{ ...szenario(f), id: 'ruhig', figur: { art: 'studie' } }], empfohlen, zuerst: 'ruhig', grund: '', nichtErreicht: [] }) as unknown as SzenarienErgebnis;
    const v = (art: string) => ({ art, titel: art, koerper: [{}] }) as unknown as Variante, e = (a: Fassade, b: Fassade, ja = true) => ({ studie: { varianten: [v('realistisch'), v('maximal')] }, projekte: [], szenarien: [sz(a, ja ? 'ruhig' : null), sz(b, ja ? 'ruhig' : null)] }) as unknown as Parameters<typeof massstabVon>[0];
    expect(massstabVon(e(fassade({ hnf: 300, park: [3, 5] }), fassade({ hnf: 290 })))).toMatchObject({ hnf: 300, offenePlaetze: 2, wahl: 'realistisch.ruhig', wand: 'putz' });
    expect(massstabVon(e(fassade({ hnf: 300 }), fassade({ hnf: 320 }))).hnf).toBe(320);
    expect(massstabVon(e(fassade({ hnf: 300, rot: [{ regel: 'x' }] }), fassade({ hnf: 320, rot: [{ regel: 'x' }] }), false))).toMatchObject({ hnf: 0, offenePlaetze: Infinity, wahl: null });
  });
});

describe('Maur, Kehlhofstrasse 22: ein versetztes Haus statt des Blocks', () => {
  const f = fall('maur'), s = volumenstudie(f.lage, f.zone, 'ZH', f.zone.gemeinde, { nur: 'realistisch', formen: true }), v = s.varianten[0] as Variante;
  const recht = { ...s.recht, kanton: 'ZH', rechtPruefen: (p: Parameters<typeof rechtMessen>[0], x: Variante) => rechtMessen(p, x, { ...s.recht, kanton: 'ZH' }, s.lage) };
  const m: Massstab = { ...heute, hnf: 390, offenePlaetze: 0 };
  it('hält Recht und Freigabe, der Vorrat ist gezählt, und gegen ein grösseres Haus gewinnt es nicht', () => {
    const e = formenPruefen(v, recht, m), x = e.szenario!;
    expect(x.hnf).toBeGreaterThanOrEqual(390);
    expect(x.fassaden).toHaveLength(1);
    expect(x.fassaden[0].projekt.recht!.filter(y => !y.ok)).toEqual([]);
    expect(x.fassaden[0].projekt.freigabe).toEqual({ frei: true, gruende: [] });
    expect(x.fassaden[0].variante.bewertung!.unter).toEqual([]);
    expect(formErsetzt(x, m)).toEqual({ ja: true, warum: null });
    expect(e.gezaehlt.plaene).toBeLessThanOrEqual(FORM_GRENZEN.plaene + FORM_GRENZEN.nachgestellt);
    expect(e.gezaehlt.freigaben).toBeLessThanOrEqual(FORM_GRENZEN.freigaben);
    const mitWaenden = formWaende(v, recht, e).szenario!;
    expect(mitWaenden.fassaden.map(y => y.art).sort()).toEqual(['holz', 'klinker', 'putz']);
    const gross = formenPruefen(v, recht, { ...m, hnf: 5000 });
    expect(gross.szenario).toBeNull();
    expect(gross.nicht.map(y => y.id).sort()).toEqual(['fluegel', 'versatz']);
    for (const y of gross.nicht) expect(y.grund.length).toBeGreaterThan(20);
    // Ins Ergebnis gesetzt ist sie empfohlen, mit beiden Zahlen; ohne Sieger bleibt alles, und der Grund steht dabei.
    const da = { szenarien: [{ ...x, id: 'ruhig', name: 'Ruhig', hnf: 390, gegen: '' }], empfohlen: 'ruhig', zuerst: 'ruhig', grund: 'vorher', nichtErreicht: [] } as unknown as SzenarienErgebnis;
    const neu = mitForm(da, e, m);
    expect([neu.empfohlen, neu.zuerst]).toEqual([x.id, x.id]);
    expect(neu.grund).toMatch(/statt 390 m² Hauptnutzfläche \(«Ruhig»\)/);
    expect(neu.szenarien.map(y => y.id)).toEqual(['ruhig', x.id]);
    expect(mitForm(da, gross, m)).toMatchObject({ empfohlen: 'ruhig', grund: 'vorher', nichtErreicht: gross.nicht });
  });
});
