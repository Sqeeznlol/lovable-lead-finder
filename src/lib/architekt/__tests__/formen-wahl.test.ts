/** Wann ein Haus mit einer Form das heutige ersetzt (formen-wahl.ts): je Bedingung ein Gegenfall, und einmal ganz an der Kehlhofstrasse 22. */
import { describe, expect, it, vi } from 'vitest';
import { FORM_GRENZEN, FORM_GRENZEN_DREI, FORM_GRENZEN_TRAKT, stirnKuerzen } from '@/lib/architekt/formen';
import { rechteckMit } from '@/lib/architekt/geometrie';
import { formenPruefen, formErsetzt, formWaende, massstabVon, mitForm, mixFehler, nachgestellt, naechsteForm, schlechtererMix, verschiedene, woranEsFehlt, type Massstab } from '@/lib/architekt/projekt/formen-wahl';
import type { Fassade, Szenario, SzenarienErgebnis } from '@/lib/architekt/projekt/szenarien';
import { rechtMessen } from '@/lib/architekt/rechtspruefung';
import { volumenstudie } from '@/lib/architekt/studie';
import type { FormFigur, Variante } from '@/lib/architekt/typen';
import { fall } from './faelle';

// Eine ganze Studie je Fall: neben anderen Läufen dauert sie länger als die fünf Sekunden, die vitest sonst lässt.
vi.setConfig({ testTimeout: 240_000 });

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

describe('Der Wohnungsmix in der Wahl', () => {
  const mix = (t: string) => t.split(' ').map(x => { const [anzahl, zimmer] = x.split('x').map(Number); return { anzahl, zimmer, hnf: 0 }; }) as unknown as Fassade['projekt']['mix'];
  const form = (name: string, hnf: number, m: string, neu = false) => ({ name, neu, f: { hnf, projekt: { mix: mix(m) } } as unknown as Fassade }), ordnung = () => 0;
  it('misst Kleinstwohnungen, riesige Wohnungen und den Abstand zum Mix des heutigen Hauses', () => {
    expect(mixFehler(mix('1x2.5 4x3.5'), mix('1x2.5 4x3.5'))).toBe(0);
    expect(mixFehler(mix('5x1.5 1x2.5 3x3.5'), mix('1x2.5 4x3.5'))).toBeGreaterThan(mixFehler(mix('4x4.5'), mix('1x2.5 4x3.5')));
    expect(mixFehler(mix('2x6.5'), undefined)).toBe(1);
  });
  it('bis 3 % weniger Fläche gewinnt der bessere Mix, darüber die Fläche', () => {
    const klein = form('klein', 500, '6x1.5 2x3.5'), gut = form('gut', 486, '4x3.5 1x4.5'), heute = mix('5x3.5');
    expect(naechsteForm([klein, gut], heute, ordnung).name).toBe('gut');
    expect(naechsteForm([klein, form('gut', 484, '4x3.5 1x4.5')], heute, ordnung).name).toBe('klein');
  });
  it('was ohne Rücksicht auf den Mix gewonnen hätte, kostet er keine Fläche: nur Formen, die mindestens so gross sind, kommen dafür in Frage', () => {
    const bisher = form('bisher', 287.2, '1x1.5 1x4.5 1x5.5'), besser = form('besser', 281.8, '3x3.5'), trakt = form('trakt', 290, '2x3.5 1x4.5', true), heute = mix('3x3.5');
    expect(naechsteForm([bisher, besser], heute, ordnung, x => !x.neu).name).toBe('bisher');
    expect(naechsteForm([bisher, besser, trakt], heute, ordnung, x => !x.neu).name).toBe('trakt');
  });
  it('ein Trakt, der kaum Fläche bringt und nur die Wohnungen vergrössert, ersetzt das heutige Haus nicht', () => {
    const m: Massstab = { ...heute, hnf: 381, mix: mix('1x4.5 2x5.5') };
    expect(schlechtererMix(form('', 382.7, '1x3.5 2x6.5').f, m)).toMatch(/kaum mehr Fläche, aber 2 × 6\.5 Zimmer/);
    expect(schlechtererMix(form('', 382.7, '1x3.5 2x4.5').f, m)).toBeNull();
    expect(schlechtererMix(form('', 420, '1x3.5 2x6.5').f, m)).toBeNull();
  });
});

describe('Die Suche', () => {
  const figur = (x = 0, tiefe = 12): FormFigur => ({ art: 'versatz', satz: '', rechtecke: [{ mitte: [x, 0], laenge: 15, tiefe }, { mitte: [x + 15, 2], laenge: 15, tiefe }], koerper: [0, 1].map(() => ({ richtung: 0, vorn: 1, kote: 400, geschosse: [] })) }) as unknown as FormFigur;
  it('nimmt von fast gleichen Formen erst je eine, und keine, die nicht aufgeht', () => {
    const xs = [[0, 12, 9], [0.5, 12, 8], [4, 12, 7], [0, 13, 6], [0, 12, 0]].map(([x, t, wert]) => ({ f: figur(x, t), wert }));
    expect(verschiedene(xs).map(x => x.wert)).toEqual([9, 7, 6, 8]);
  });
  it('stellt nur nach, was sich so löst: Boden und Treppenhausseite am Gelände, grössere Wohnungen bei Parkplätzen', () => {
    const tief = { regel: 'Erdarbeit am Zugang', ist: 'Haus B: 1.40 m' }, f = fassade({ rot: [tief] });
    (f.projekt as unknown as { aussen: object }).aussen = { eingaenge: [{ erde: { ab: 1.4, auf: 0 } }] };
    const w = nachgestellt(figur(), f, heute), koten = w.map(x => x.figur.koerper.map(k => k.kote)), vorn = w.map(x => x.figur.koerper.map(k => Math.round(k.vorn! - 1)));
    // Der Boden rückt an beiden Teilen gleich viel: eine Figur hat ein ±0.00.
    expect(koten[0][0]).toBeCloseTo(400.42, 2);
    expect(koten[0][1]).toBe(koten[0][0]);
    expect(vorn).toEqual([[0, 0], [0, 3], [3, 3]]);
    (f.projekt as unknown as { aussen: object }).aussen = { eingaenge: [{ erde: { ab: 2.4, auf: 0 } }] };
    expect(nachgestellt(figur(), f, heute), 'mehr, als der Boden rücken darf').toEqual([]);
    expect(nachgestellt(figur(), fassade({ rot: [{ regel: 'Grenzabstand', ist: '3 m' }] }), heute)).toEqual([]);
    // Baumasse: bis 6 % zu viel wird gekürzt (an einem Fall unten), mehr ist ein anderes Haus.
    const masse = (ist: number) => { const x = fassade({ rot: [{ regel: 'Baumasse', ist: '' }] }); (x.projekt as unknown as { recht: object[] }).recht = [{ regel: 'Baumasse', ok: false, ist, soll: 1000 }]; return x; };
    expect(nachgestellt(figur(), masse(1100), heute)).toEqual([]);
    expect(nachgestellt(figur(), fassade({ park: [2, 9] }), heute).map(x => x.mix?.id)).toEqual(['familien', 'zimmer']);
  });
});

describe('Eine Stirn kürzer', () => {
  it('der längere Teil gibt ab, auf 0.25 m gerundet, und die Fuge bleibt stehen', () => {
    const teil = (x: number, laenge: number) => rechteckMit({ mitte: [x, 0], laenge, tiefe: 10, richtung: 0, ring: [] }, laenge, 10), rs = [teil(-7, 14), teil(5, 10)], neu = stirnKuerzen(rs, 0.04);
    expect(neu[1]).toBe(rs[1]);
    expect(neu[0].laenge).toBeCloseTo(13, 6);
    // Die Fuge liegt bei x = 0, vorher und nachher.
    expect(neu[0].mitte[0] + neu[0].laenge / 2).toBeCloseTo(0, 6);
    expect(stirnKuerzen([rs[1], rs[0]], 0.04)[1].laenge).toBeCloseTo(13, 6);
  });
});

describe('Maur, Kehlhofstrasse 22: ein versetztes Haus statt des Blocks', () => {
  const f = fall('maur'), s = volumenstudie(f.lage, f.zone, 'ZH', f.zone.gemeinde, { nur: 'realistisch', formen: true }), v = s.varianten[0] as Variante;
  const recht = { ...s.recht, kanton: 'ZH', rechtPruefen: (p: Parameters<typeof rechtMessen>[0], x: Variante) => rechtMessen(p, x, { ...s.recht, kanton: 'ZH' }, s.lage) };
  const m: Massstab = { ...heute, hnf: 390, offenePlaetze: 0 };
  it('eine Wohnung, die um ein, zwei Meter zu gross ist, nimmt die Fuge: ihr Teil wird kürzer, die Stirnen bleiben stehen', () => {
    const teile = (x: FormFigur) => x.koerper.slice(0, 2);
    for (const gross of [0, 1]) {
      const wege = v.formen!.map(x => ({ x, w: nachgestellt(x, { ...fassade(), projekt: { ...fassade().projekt, haeuser: teile(x).map((koerper, i) => ({ name: `Haus ${'AB'[i]}`, koerper, grundrisse: [] })), wohnungen: [{ haus: `Haus ${'AB'[gross]}`, hnf: 152, aussenplatz: {}, balkon: 0 }] } } as unknown as Fassade, m) }));
      for (const { w } of wege) expect(w[0].mix?.mixGewicht).toBe(3);
      const { x, w } = wege.find(y => y.w.length > 1)!, neu = w[1].figur, laenge = (q: FormFigur) => teile(q).map(k => k.laenge);
      expect(laenge(neu)[gross]).toBeLessThanOrEqual(laenge(x)[gross] - 0.24);
      expect(laenge(neu)[gross]).toBeGreaterThan(laenge(x)[gross] - 1.5);
      // Der andere wird länger, soweit die Ziffer es trägt; nie mehr, als die Fuge rückte.
      expect(laenge(neu)[1 - gross]).toBeLessThanOrEqual(laenge(x)[1 - gross] + 0.26);
    }
  });
  it('hält Recht und Freigabe, der Vorrat ist gezählt, und gegen ein grösseres Haus gewinnt es nicht', () => {
    const e = formenPruefen(v, recht, m), x = e.szenario!;
    expect(x.hnf).toBeGreaterThanOrEqual(390);
    expect(x.fassaden).toHaveLength(1);
    expect(x.fassaden[0].projekt.recht!.filter(y => !y.ok)).toEqual([]);
    expect(x.fassaden[0].projekt.freigabe).toEqual({ frei: true, gruende: [] });
    expect(x.fassaden[0].variante.bewertung!.unter).toEqual([]);
    expect(formErsetzt(x, m)).toEqual({ ja: true, warum: null });
    expect(e.gezaehlt.plaene).toBeLessThanOrEqual([FORM_GRENZEN, FORM_GRENZEN_TRAKT, FORM_GRENZEN_DREI].reduce((t, g) => t + g.plaene + g.nachgestellt, 0));
    expect(e.gezaehlt.freigaben).toBeLessThanOrEqual(FORM_GRENZEN.freigaben);
    const mitWaenden = formWaende(v, recht, e).szenario!;
    expect(mitWaenden.fassaden.map(y => y.art).sort()).toEqual(['holz', 'klinker', 'putz']);
    const gross = formenPruefen(v, recht, { ...m, hnf: 5000 });
    expect(gross.szenario).toBeNull();
    expect(gross.nicht.map(y => y.id).sort()).toEqual(['fluegel', 'trakt', 'versatz', 'winkelhaus']);
    for (const y of gross.nicht) expect(y.grund.length).toBeGreaterThan(20);
    // Ins Ergebnis gesetzt ist sie empfohlen, mit beiden Zahlen; ohne Sieger bleibt alles, und der Grund steht dabei.
    const da = { szenarien: [{ ...x, id: 'ruhig', name: 'Ruhig', hnf: 390, gegen: '' }], empfohlen: 'ruhig', zuerst: 'ruhig', grund: 'vorher', nichtErreicht: [] } as unknown as SzenarienErgebnis;
    const neu = mitForm(da, e, m);
    expect([neu.empfohlen, neu.zuerst]).toEqual([x.id, x.id]);
    expect(neu.grund).toMatch(/statt 390 m² Hauptnutzfläche \(«Ruhig»\)/);
    expect(neu.szenarien.map(y => y.id)).toEqual(['ruhig', x.id]);
    // Bringt «Maximal» etwas mehr als die Empfehlung, ist das der Massstab; der Satz nennt trotzdem die Fläche, die auf ihrer Karte steht.
    expect(mitForm(da, e, { ...m, hnf: 391, gezeigt: 390 }).grund).toMatch(/statt 390 m² Hauptnutzfläche \(«Ruhig»\)/);
    expect(mitForm(da, gross, m)).toMatchObject({ empfohlen: 'ruhig', grund: 'vorher', nichtErreicht: gross.nicht });
  });
  it('Ein Ziel, das die Form erreicht, steht nicht mehr unter «Hier nicht erreichbar» (Lindengartenstrasse 6: «nicht mehr als 5 Wohnungen» neben 9)', () => {
    const p = (n: number, zimmer: number) => ({ wohnungen: Array(n).fill({ hnf: 50 }), mix: [{ zimmer, anzahl: n }] }), m = { ...heute, hnf: 423 };
    const s = (n: number, zimmer: number, id: string) => ({ ...szenario(fassade({ hnf: 429 })), id, name: id, projekt: p(n, zimmer), wohnungen: n, gegen: '' });
    const nicht = [{ id: 'maximal', name: 'Viele Wohnungen', grund: 'nicht mehr als 5 Wohnungen; im Haus der Studie mit einem Treppenhaus passen nicht mehr' }, { id: 'familien', name: 'Familien', grund: 'nur 0 % der Wohnungen ab 4.5 Zimmern' }, { id: 'zeile', name: 'Zeile', grund: 'kein Platz' }];
    const da = { szenarien: [s(5, 3.5, 'ruhig')], empfohlen: 'ruhig', zuerst: 'ruhig', grund: '', nichtErreicht: nicht } as unknown as SzenarienErgebnis, mit = (n: number, z: number) => mitForm(da, { szenario: s(n, z, 'fluegel'), nicht: [], gezaehlt: {} } as never, m).nichtErreicht.map(x => x.id);
    expect(mit(9, 2.5)).toEqual(['familien', 'zeile']);
    expect(mit(5, 4.5)).toEqual(['maximal', 'zeile']);
    expect(mit(4, 2.5)).toEqual(['maximal', 'familien', 'zeile']);
  });
});
