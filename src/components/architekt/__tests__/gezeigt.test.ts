/** Welches Haus dasteht (gezeigt.ts): es wechselt nur durch einen Tipp oder mit einem Satz, und «noch kein Ergebnis» ist nie «geht nicht». */
import { describe, expect, it } from 'vitest';
import { andereEmpfehlung, andereFlaeche, naechstes, neueForm, ohneNeubau, wahlName, wahlStand, type Gezeigt, type Rechnung } from '@/components/architekt/gezeigt';
import { gehtNichtAuf, standVon } from '@/lib/architekt/projekt/stand';
import { pruefliste } from '@/lib/architekt/pruefliste';

type V = Rechnung['studie']['varianten'][number];
const hausVon = (art: string, mehr: object = {}): V => ({ art, titel: art[0].toUpperCase() + art.slice(1), koerper: [{}], hnf: 400, ...mehr }) as unknown as V;
const laeuft = (art: string): V => ({ art, titel: art[0].toUpperCase() + art.slice(1), grund: 'Diese Variante rechnet noch …', laeuft: true }) as V;
const sz = (ids: string[], waende: string[], empfohlen: string | null, stufe?: 'varianten' | 'waende') => ({ szenarien: ids.map(id => ({ id, name: id, hnf: 400, fassaden: waende.map(art => ({ art, variante: hausVon('x'), projekt: { befunde: [] } })) })), empfohlen, zuerst: empfohlen ?? ids[0], grund: '', nichtErreicht: [{ id: 'winkel', name: 'Winkel', grund: 'kein Platz' }], ...(stufe ? { laeuft: stufe } : {}) });
const e = (varianten: V[], szenarien: unknown[], mehr: object = {}) => ({ studie: { varianten }, projekte: varianten.map(v => ({ variante: v.art, grund: '' })), szenarien, zeilen: varianten.map(() => null), ...mehr }) as unknown as Rechnung;
const erstes = e([hausVon('realistisch'), laeuft('maximal')], [sz(['ruhig'], ['putz'], null, 'varianten'), null], { vorlaeufig: true, fehlt: 'varianten' });
const waende = e([hausVon('realistisch'), hausVon('maximal')], [sz(['ruhig', 'doppel'], ['putz'], 'doppel', 'waende'), sz(['ruhig'], ['putz'], 'ruhig', 'waende')], { vorlaeufig: true, fehlt: 'waende' });
const schluss = e([hausVon('realistisch'), hausVon('maximal')], [sz(['ruhig', 'doppel'], ['putz', 'holz'], 'doppel'), sz(['ruhig'], ['putz', 'holz'], 'ruhig')]);
/** Die Seite spielt: jede Zeile ist ein Zwischenstand oder eine neue Wahl. */
const spielen = (schritte: { wahl: string | null; e: Rechnung; frage?: string }[]) => { let g: Gezeigt | null = null; return schritte.map(s => { const ein = { frage: s.frage ?? 'p|', wahl: s.wahl, e: s.e }; g = naechstes(g, ein); expect(naechstes(g, ein)).toBe(g); return [g!.haus, g!.wartet ? 'wartet' : g!.satz].filter(Boolean).join(' '); }); };

describe('Was eine Wahl nennt', () => {
  it('gerechnet, noch in Rechnung oder nicht zu haben', () => {
    const stand = (x: Rechnung) => ['realistisch', 'realistisch.ruhig.putz', 'maximal', 'realistisch.doppel', 'realistisch.doppel.holz', 'realistisch.winkel', 'quer'].map(w => wahlStand(x, w));
    expect(stand(erstes)).toEqual(['da', 'da', 'rechnet', 'rechnet', 'rechnet', 'rechnet', 'nie']);
    expect(stand(waende)).toEqual(['da', 'da', 'da', 'da', 'rechnet', 'nie', 'nie']);
    expect(stand(schluss)).toEqual(['da', 'da', 'da', 'da', 'da', 'nie', 'nie']);
  });
  it('und wie sie heisst', () => {
    expect(['maximal', 'realistisch.doppel', 'realistisch.doppel.holz', 'maximal.zimmer.klinker'].map(w => wahlName(erstes, w))).toEqual(['«Maximal»', '«Doppelhaus»', '«Doppelhaus» mit Aussenwand Holz', '«Mehr Zimmer» mit Aussenwand Klinker in der Variante «Maximal»']);
  });
});

describe('Das Haus, das dasteht', () => {
  const durch = (wahl: string | null) => spielen([erstes, waende, schluss].map(x => ({ wahl, e: x })));
  it('ohne Wahl und mit dem Reiter, der schon dasteht, bleibt es', () => {
    for (const wahl of [null, 'realistisch', 'realistisch.ruhig']) expect(durch(wahl)).toEqual(Array(3).fill('realistisch.ruhig.putz'));
  });
  it('was noch rechnet, kommt genau einmal, und mit Satz', () => {
    expect(durch('maximal')).toEqual(['realistisch.ruhig.putz wartet', 'maximal.ruhig.putz da', 'maximal.ruhig.putz da']);
    expect(durch('realistisch.doppel')).toEqual(['realistisch.ruhig.putz wartet', 'realistisch.doppel.putz da', 'realistisch.doppel.putz da']);
    expect(durch('realistisch.doppel.holz')).toEqual(['realistisch.ruhig.putz wartet', 'realistisch.ruhig.putz wartet', 'realistisch.doppel.holz da']);
    expect(durch('realistisch.winkel')).toEqual(['realistisch.ruhig.putz wartet', 'realistisch.ruhig.putz nie', 'realistisch.ruhig.putz nie']);
  });
  it('ein Tipp auf etwas Gerechnetes zeigt es sofort, ohne Satz; zurück, während «Maximal» rechnet, bleibt das erste', () => {
    expect(spielen([{ wahl: null, e: erstes }, { wahl: 'maximal', e: erstes }, { wahl: 'realistisch', e: erstes }, { wahl: 'realistisch', e: waende }, { wahl: 'realistisch.doppel', e: waende }, { wahl: 'realistisch.doppel', e: schluss }]))
      .toEqual(['realistisch.ruhig.putz', 'realistisch.ruhig.putz wartet', 'realistisch.ruhig.putz', 'realistisch.ruhig.putz', 'realistisch.doppel.putz', 'realistisch.doppel.putz']);
  });
  it('dieselbe Frage neu gerechnet lässt es stehen, eine andere beginnt von vorn', () => {
    expect(spielen([{ wahl: null, e: erstes }, { wahl: null, e: schluss }, { wahl: null, e: structuredClone(schluss) }, { wahl: null, e: schluss, frage: 'p|2' }])).toEqual(['realistisch.ruhig.putz', 'realistisch.ruhig.putz', 'realistisch.ruhig.putz', 'realistisch.doppel.putz']);
  });
  it('die Empfehlung nennt ein Satz, solange das erste Haus dasteht', () => {
    const g = naechstes(null, { frage: 'p|', wahl: 'realistisch', e: erstes })!;
    expect(andereEmpfehlung(erstes, g)).toBeNull();
    expect(andereEmpfehlung(schluss, naechstes(g, { frage: 'p|', wahl: 'realistisch', e: schluss })!)?.szenario?.id).toBe('doppel');
    // Wer sie selbst gewählt hat, braucht den Satz nicht.
    expect(andereEmpfehlung(schluss, naechstes(g, { frage: 'p|', wahl: 'realistisch.ruhig', e: schluss })!)).toBeNull();
  });
  it('wer das Haus selbst gewählt hat, liest nicht «das zuerst fertig war» (Langstrasse 191: ein Tipp auf «Maximal», dessen Volumen schon stand)', () => {
    const r = hausVon('realistisch', { planKoerper: [{}] }), m = hausVon('maximal', { planKoerper: [{}] }), volumen = e([r, m], [null, null], { vorlaeufig: true }), fertig = e([r, m], [null, null]);
    const durch = (wahlen: (string | null)[]) => { let g: Gezeigt | null = null; for (const wahl of wahlen) g = naechstes(g, { frage: 'q|', wahl, e: volumen }); g = naechstes(g, { frage: 'q|', wahl: wahlen[wahlen.length - 1], e: fertig })!; return [g.haus, andereEmpfehlung(fertig, g)?.basis.art ?? null]; };
    expect(durch([null, 'maximal'])).toEqual(['maximal', null]);
    expect(durch(['maximal'])).toEqual(['maximal', null]);
    expect(durch([null])).toEqual(['realistisch', null]);
    expect(naechstes(null, { frage: 'p|', wahl: 'realistisch.ruhig', e: erstes })!.erstes).toBe(false);
    // Ein Tipp auf den Reiter, der schon dasteht, nimmt den Satz nicht weg.
    const g = naechstes(null, { frage: 'p|', wahl: null, e: erstes })!;
    expect(naechstes(g, { frage: 'p|', wahl: 'realistisch', e: erstes })!.erstes).toBe(true);
  });
  it('Quartiererhaltungszone: das Haus bleibt, und was der Grundriss an der Fläche ändert, sagt ein Satz', () => {
    const r = hausVon('realistisch', { planKoerper: [{}], hnf: 830 }), m = hausVon('maximal', { planKoerper: [{}], hnf: 900 });
    const volumen = e([r, laeuft('maximal')], [null, null], { vorlaeufig: true }), fertig = { ...e([r, m], [null, null]), zeilen: [{ variante: 'realistisch', hnf: 812, laden: 0, befunde: [] }, { variante: 'maximal', hnf: 880, laden: 0, befunde: [] }] } as unknown as Rechnung;
    const g = naechstes(null, { frage: 'q|', wahl: null, e: volumen })!, h = naechstes(g, { frage: 'q|', wahl: null, e: fertig })!;
    expect([g.haus, h.haus]).toEqual(['realistisch', 'realistisch']);
    expect(andereFlaeche(volumen, g)).toBeNull();
    expect(andereFlaeche(fertig, h)).toEqual({ vorher: 830, jetzt: 812 });
  });
});

describe('«Noch kein Ergebnis» ist nie «geht nicht»', () => {
  it('im Lageplan', () => {
    const satz = (x: Rechnung, wahl: string, rechnet: boolean) => ohneNeubau(x, standVon(x, wahl)!.basis, rechnet);
    expect(satz(erstes, 'maximal', true)).toBe('Bestand; ob ein Neubau Platz hat, rechnet die Studie noch');
    const grund = (mehr: object): Rechnung => e([{ art: 'realistisch', titel: 'Realistisch', grund: 'g', ...mehr } as V], [null]);
    expect(satz(grund({}), 'realistisch', false)).toBe('Bestand, bleibt: ein Neubau hat hier keinen Platz');
    expect(satz(grund({}), 'realistisch', true)).toMatch(/rechnet die Studie noch/);
    // Ein Dienst antwortete nicht, oder die Seite der Baulinie ist offen: auch das heisst nicht «kein Platz».
    for (const x of [{ ausfall: 'x' }, { offen: true }]) expect(satz(grund(x), 'realistisch', false)).toMatch(/ist offen$/);
    // Eine andere Variante hat ein Haus.
    expect(satz(e([hausVon('realistisch'), { art: 'zustimmung', titel: 'Z', grund: 'g' } as V], [null, null]), 'zustimmung', false)).toMatch(/in dieser Variante/);
  });
  it('im roten Satz oben: erst, wenn keine Variante mehr rechnet', () => {
    const rot = { variante: 'realistisch', hnf: 1, laden: 0, befunde: [{ regel: 'Probe', hart: true, ok: false, ist: 'a', soll: 'b' }] };
    const bis = (andere: V) => ({ ...e([hausVon('realistisch', { planKoerper: [{}] }), andere], [null, null]), zeilen: [rot, null] }) as unknown as Rechnung;
    expect(gehtNichtAuf(bis(laeuft('maximal')))).toBeNull();
    expect(gehtNichtAuf(bis({ art: 'maximal', titel: 'M', grund: 'g' } as V))).toMatch(/^Keine Variante geht auf/);
  });
  it('in der Prüfliste', () => {
    const recht = { zone: 'W2', kuerzel: 'W2', gemeinde: 'X', ziffer: { art: 'AZ', wert: 0.4, herkunft: { art: 'amtlich', quelle: 'BZO' } }, grundabstand: { wert: 5, herkunft: { art: 'amtlich', quelle: 'BZO' } } } as unknown as Parameters<typeof pruefliste>[0]['recht'];
    const text = (rechnet: boolean) => JSON.stringify(pruefliste({ recht, variante: null, projekt: null, rechnet }));
    expect(text(true)).not.toMatch(/kein Projekt gezeichnet|keine Variante gerechnet/);
    expect(text(true)).toMatch(/der Grundriss rechnet noch/);
    expect(text(false)).toMatch(/kein Projekt gezeichnet/);
  });
});

describe('Ein Haus mit einer Form kommt nach allen Varianten', () => {
  const sucht = e([hausVon('realistisch'), hausVon('maximal')], [sz(['ruhig', 'doppel'], ['putz'], 'ruhig'), sz(['ruhig'], ['putz'], 'ruhig')], { vorlaeufig: true, fehlt: 'formen' });
  const form = { ...sz(['ruhig', 'doppel', 'versatz'], ['putz'], 'versatz') } as { szenarien: { id: string; hnf: number; name: string }[] };
  form.szenarien = form.szenarien.map(s => (s.id === 'versatz' ? { ...s, name: 'Versetztes Haus', hnf: 432 } : s));
  const da = e([hausVon('realistisch'), hausVon('maximal')], [form, sz(['ruhig'], ['putz'], 'ruhig')]);
  const lauf = (wahl: string | null, e1: Rechnung, e2: Rechnung) => { const g = naechstes(null, { frage: 'p|', wahl, e: e1 })!; return naechstes(g, { frage: 'p|', wahl, e: e2 })!; };
  it('ohne eigene Wahl steht es da, einmal, mit beiden Zahlen', () => {
    const g = lauf(null, sucht, da);
    expect(g).toMatchObject({ haus: 'realistisch.versatz.putz', form: 'gezeigt', statt: 400 });
    expect(neueForm(da, g)).toEqual({ name: 'Versetztes Haus', hnf: 432, statt: 400 });
    expect(andereEmpfehlung(da, g)).toBeNull();
    expect(naechstes(g, { frage: 'p|', wahl: null, e: da })).toBe(g);
    // Der nächste Tipp nimmt den Satz weg, und niemand sagt es noch einmal.
    const danach = naechstes(g, { frage: 'p|', wahl: 'realistisch.ruhig', e: da })!;
    expect([danach.haus, neueForm(da, danach), andereEmpfehlung(da, danach)]).toEqual(['realistisch.ruhig.putz', null, null]);
    expect(naechstes(danach, { frage: 'p|', wahl: 'realistisch.ruhig', e: da })).toBe(danach);
  });
  it('wer selbst gewählt hat, behält sein Haus und bekommt den Knopf', () => {
    const g = lauf('realistisch.doppel', sucht, da);
    expect(g).toMatchObject({ haus: 'realistisch.doppel.putz', form: 'offen' });
    expect(andereEmpfehlung(da, g)?.szenario?.id).toBe('versatz');
    expect(neueForm(da, g)).toBeNull();
  });
  it('wer es in der Adresse nennt, wartet darauf; findet die Studie keines, steht der Grund', () => {
    expect(wahlStand(sucht, 'realistisch.versatz')).toBe('rechnet');
    expect(lauf('realistisch.versatz', sucht, da)).toMatchObject({ haus: 'realistisch.versatz.putz', satz: 'da' });
    expect(lauf('realistisch.versatz', sucht, { ...sucht, vorlaeufig: undefined, fehlt: undefined })).toMatchObject({ haus: 'realistisch.ruhig.putz', satz: 'nie' });
  });
  it('steht schon das fertige Ergebnis da, beginnt die Seite gleich mit ihm, ohne Satz', () => {
    const g = naechstes(null, { frage: 'p|', wahl: null, e: da })!;
    expect([g.haus, neueForm(da, g)]).toEqual(['realistisch.versatz.putz', null]);
  });
});
