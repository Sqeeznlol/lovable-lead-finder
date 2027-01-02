/** Die Suche nach Häusern mit einer Form (formen.ts) und ihr Körper (volumen.ts): an erfundenen Feldern und an den Prüffällen. */
import { describe, expect, it } from 'vitest';
import { dritterTeil, FORM_ANNAHMEN, FORM_GRENZEN, FORM_GRENZEN_TRAKT, formenMischen, formenSuchen, fugeRuecken, gliederung, stossenAn, winkelSuchen, type FormSuche } from '@/lib/architekt/formen';
import { mitTrakt } from '@/lib/architekt/figuren';
import { baufeldVorbereiten } from '@/lib/architekt/baufeld';
import { drehen, flaecheMass, ohne, rechteckMit, verschieben, type Flaeche, type Punkt, type Rechteck } from '@/lib/architekt/geometrie';
import { variante } from '@/lib/architekt/volumen';
import { bewerten, gebaeudeZahl } from '@/lib/architekt/bewertung';
import { fugenVon } from '@/lib/architekt/projekt';
import { fall } from './faelle';
import type { Variante } from '@/lib/architekt/typen';

const r = (u0: number, u1: number, v0: number, v1: number): Rechteck => rechteckMit({ mitte: [0, 0], laenge: 0, tiefe: 0, richtung: 0, ring: [] }, u1 - u0, v1 - v0, [(u0 + u1) / 2, (v0 + v1) / 2]);
const W = 0.3;
/** Ein Feld um einen erfundenen Ursprung, um 20° gedreht; 100 m² je Meter Tiefe zählen einmal. */
const auftrag = (ecken: Punkt[], mehr: Partial<FormSuche> = {}): FormSuche => {
  const feld: Flaeche = verschieben(drehen([[ecken]], W), 2_000_000, 1_000_000);
  return { richtung: W, zulaessig: 1e4, tMax: 15, lMax: 60, mindestLaenge: 10, basis: r(0, 20, 0, 12), bedarf: (l, t) => 3 * (l - 0.8) * (t - 0.8), feldFuer: () => feld, kernBreiten: [5.4], strasse: null, wand: 0.47, hoehe: 10, mindest: 0, ...mehr };
};
const L: Punkt[] = [[0, 0], [34, 0], [34, 12.2], [18, 12.2], [18, 18.1], [0, 18.1]];

describe('Wie weit ein Haus vom Block entfernt ist', () => {
  it('ein Versatz von 1.5 m an beiden Seiten oder 2.5 m an einer, und höchstens 90 % des umschliessenden Rechtecks', () => {
    expect(gliederung([r(0, 15, 0, 12), r(15, 30, 1.5, 13.5)])).toMatchObject({ ok: true });
    expect(gliederung([r(0, 15, 0, 12), r(15, 30, 1.25, 13.25)]).ok).toBe(false);
    expect(gliederung([r(0, 15, 0, 12), r(15, 30, 0, 9.5)])).toMatchObject({ ok: true });
    expect(gliederung([r(0, 15, 0, 12), r(15, 30, 0, 10)]).ok).toBe(false);
    // Ein kurzer Absatz am Ende eines langen Hauses füllt 97 %.
    expect(gliederung([r(0, 40, 0, 12), r(40, 47, 0, 9)]).ok).toBe(false);
    expect(gliederung([r(0, 15, 0, 12), r(15, 30, 0, 12)])).toEqual({ strasse: 0, garten: 0, fuellt: 1, ok: false });
  });
  it('was die Strasse davon sieht: ihre Längsseite, oder was hinten neben der Stirn hervorschaut', () => {
    const rs = [r(0, 15, 0, 12), r(15, 30, 3, 12)], oben = Math.PI / 2;
    expect(gliederung(rs, -oben)).toMatchObject({ strasse: 3, garten: 0 });
    expect(gliederung(rs, oben)).toMatchObject({ strasse: 0, garten: 3 });
    // Von Osten steht der schmale Teil vorn, der breite schaut 3 m hervor; von Westen verdeckt der breite den schmalen.
    expect(gliederung(rs, 0).strasse).toBeCloseTo(3, 6);
    expect(gliederung(rs, Math.PI).strasse).toBe(0);
  });
});

describe('Die Suche im Feld', () => {
  it('findet im Winkelfeld versetzte Häuser, die ganz darin liegen, gegliedert sind und sich an der Fuge berühren', () => {
    const o = auftrag(L), e = formenSuchen([o]);
    expect(e.kandidaten.length).toBeGreaterThan(10);
    expect(new Set(e.kandidaten.map(k => k.art))).toEqual(new Set(['versatz', 'fluegel', 'trakt']));
    for (const k of e.kandidaten) {
      const [a, b] = k.rechtecke;
      for (const x of [a, b]) expect(flaecheMass(ohne([[x.ring]], o.feldFuer(0, 0)))).toBeLessThanOrEqual(0.0025);
      expect(k.gliederung.ok).toBe(true);
      // Stirn an Stirn: entlang der Richtung liegen die Mitten genau die halben Längen auseinander.
      const du = Math.abs((b.mitte[0] - a.mitte[0]) * Math.cos(W) + (b.mitte[1] - a.mitte[1]) * Math.sin(W)), dv = Math.abs((b.mitte[1] - a.mitte[1]) * Math.cos(W) - (b.mitte[0] - a.mitte[0]) * Math.sin(W));
      expect(du).toBeCloseTo((a.laenge + b.laenge) / 2, 4);
      expect((a.tiefe + b.tiefe) / 2 - dv).toBeGreaterThanOrEqual(FORM_ANNAHMEN.beruehrung - 1e-6);
      if (k.art === 'fluegel') { expect(a.tiefe).toBeGreaterThanOrEqual(FORM_ANNAHMEN.wirtTiefe); expect(b.laenge).toBeLessThanOrEqual(FORM_ANNAHMEN.gastBis + 1e-6); }
      else if (k.art === 'trakt') { expect(b.laenge).toBeGreaterThanOrEqual(FORM_ANNAHMEN.traktMin - 1e-6); expect(b.laenge).toBeLessThanOrEqual(FORM_ANNAHMEN.traktBis + 1e-6); expect(a.laenge).toBeGreaterThanOrEqual(FORM_ANNAHMEN.teilMin - 1e-6); }
      else expect(Math.min(a.laenge, b.laenge)).toBeGreaterThanOrEqual(FORM_ANNAHMEN.teilMin - 1e-6);
    }
  });
  it('nutzt das Feld besser als ein Rechteck darin, zählt ihre Arbeit und findet zweimal dasselbe', () => {
    const e = formenSuchen([auftrag(L)]), beste = Math.max(...e.kandidaten.map(k => k.wert));
    // Das grösste Rechteck im Winkelfeld ist 34 × 12.2 m.
    expect(beste).toBeGreaterThan(3 * (34 - 0.8) * (12.2 - 0.8));
    expect(e).toMatchObject({ felder: 1, abgebrochen: false });
    expect(e.zellen).toBeLessThan(FORM_GRENZEN.zellen);
    expect(formenSuchen([auftrag(L)])).toEqual(e);
  });
  it('bleibt unter der Ziffer und unter der Länge, für die das Feld gilt; ohne Vorrat rechnet sie nicht', () => {
    const e = formenSuchen([auftrag(L, { zulaessig: 900, lMax: 30 })]);
    expect(e.kandidaten.length).toBeGreaterThan(0);
    for (const k of e.kandidaten) { expect(k.wert).toBeLessThanOrEqual(900.5); expect(k.rechtecke[0].laenge + k.rechtecke[1].laenge).toBeLessThanOrEqual(30 + 1e-6); }
    expect(formenSuchen([auftrag(L)], { felder: 0, zellen: 0 })).toEqual({ kandidaten: [], felder: 0, zellen: 0, abgebrochen: true });
    // Der Trakt hat seinen eigenen Vorrat: ist der für Versatz und Flügel aufgebraucht, sucht nur noch er.
    expect(new Set(formenSuchen([auftrag(L)], { felder: 0, zellen: 1e6 }).kandidaten.map(k => k.art))).toEqual(new Set(['trakt']));
  });
  it('hält vor jeder Fassade den Abstand, der rechtwinklig vor ihr gilt, auch zu einer schrägen Grenze', () => {
    // Die Grenze läuft unter dem Feld schräg von 9 auf 1 m heran; verlangt sind 8 m vor der Längsseite.
    const feld: Punkt[] = [[0, 0], [40, 0], [40, 19], [0, 19]], g = (v: number, x: number) => -9 + (8 * x) / 40 + v, netz = (p: Punkt): Punkt => verschieben(drehen([[[p, p, p]]], W), 2_000_000, 1_000_000)[0][0][0];
    const e = formenSuchen([auftrag(feld, { vorFassade: [{ a: netz([0, g(0, 0)]), b: netz([40, g(0, 40)]), abstand: seite => (seite === 1 ? 8 : 0) }] })]);
    const im = (q: Punkt): Punkt => { const x = q[0] - 2_000_000, y = q[1] - 1_000_000; return [x * Math.cos(W) + y * Math.sin(W), y * Math.cos(W) - x * Math.sin(W)]; };
    expect(e.kandidaten.length).toBeGreaterThan(10);
    for (const k of e.kandidaten) for (const x of k.rechtecke) for (const q of x.ring.map(im)) expect(q[1] - g(0, q[0])).toBeGreaterThanOrEqual(8 - 0.01);
    // Ohne diese Grenze steht das eine oder andere näher.
    expect(formenSuchen([auftrag(feld)]).kandidaten.some(k => k.rechtecke.some(x => x.ring.map(im).some(q => q[1] - g(0, q[0]) < 7)))).toBe(true);
  });
  it('rückt die Fuge, und die äusseren Stirnen bleiben stehen', () => {
    for (const rs of [[r(0, 15, 0, 12), r(15, 30, 3, 12)], [r(15, 30, 3, 12), r(0, 15, 0, 12)]]) {
      const neu = fugeRuecken(rs, 0.5), us = (xs: Rechteck[]) => xs.flatMap(x => x.ring.map(p => p[0]));
      expect(neu[0].laenge).toBeCloseTo(15.5, 6);
      expect(neu[1].laenge).toBeCloseTo(14.5, 6);
      expect([Math.min(...us(neu)), Math.max(...us(neu))].map(x => Math.round(x * 1000) / 1000)).toEqual([0, 30]);
      expect(Math.abs(neu[1].mitte[0] - neu[0].mitte[0])).toBeCloseTo(15, 6);
    }
  });
  it('im schmalen Streifen hat keine Form Platz, und gemischt bleiben verschiedene', () => {
    expect(formenSuchen([auftrag([[0, 0], [40, 0], [40, 8.9], [0, 8.9]])]).kandidaten).toEqual([]);
    // In 10.4 m Breite hat nur ein Trakt Platz, der schmaler ist als das Haus.
    expect(new Set(formenSuchen([auftrag([[0, 0], [40, 0], [40, 10.4], [0, 10.4]])]).kandidaten.map(k => k.art))).toEqual(new Set(['trakt']));
    const k = formenMischen(formenSuchen([auftrag(L)]).kandidaten, 12);
    expect(k).toHaveLength(12);
    expect(new Set(k.map(x => x.art)).size).toBe(3);
  });
});

describe('Der Trakt quer und der dritte Teil', () => {
  // Ein L-förmiges Feld: ein Streifen von 30 × 11 m, am Ende 9 m breit noch 10 m weiter.
  const ecke: Punkt[] = [[0, 0], [30, 0], [30, 21], [21, 21], [21, 11.1], [0, 11.1]], imFeld = (o: FormSuche, x: Rechteck) => flaecheMass(ohne([[x.ring]], o.feldFuer(0, 0)));
  it('findet im L-Feld einen Winkel: der Trakt steht quer, ganz im Feld, an der Längsseite des Hauses', () => {
    const o = auftrag(ecke), e = winkelSuchen([o]);
    expect(e.kandidaten.length).toBeGreaterThan(0);
    for (const k of e.kandidaten) {
      const [a, b] = k.rechtecke;
      expect(k.art).toBe('winkelhaus');
      expect(Math.abs(Math.cos(a.richtung - b.richtung))).toBeLessThan(1e-6);
      for (const x of [a, b]) expect(imFeld(o, x)).toBeLessThanOrEqual(0.0025);
      expect(stossenAn(a, b, b.tiefe - 0.01)).toBe(true);
      expect(k.gliederung.ok).toBe(true);
      expect(Math.max(k.gliederung.strasse, k.gliederung.garten)).toBeCloseTo(b.laenge, 6);
    }
    // Im geraden Streifen nicht, und ohne Vorrat rechnet sie nicht.
    expect(winkelSuchen([auftrag([[0, 0], [30, 0], [30, 12], [0, 12]])]).kandidaten).toEqual([]);
    expect(winkelSuchen([o], { felder: 0, zellen: 1e6 })).toEqual({ kandidaten: [], felder: 0, zellen: 0, abgebrochen: true });
  });
  it('liegt der grosse Grundabstand vor der längeren Seite, reicht kein Haus mit Trakt quer weiter als längs', () => {
    const quer = (k: { rechtecke: Rechteck[] }) => { const u = k.rechtecke.flatMap(x => x.ring.map(p => p[0] * Math.cos(W) + p[1] * Math.sin(W))), v = k.rechtecke.flatMap(x => x.ring.map(p => p[1] * Math.cos(W) - p[0] * Math.sin(W))); return Math.max(...v) - Math.min(...v) - (Math.max(...u) - Math.min(...u)); };
    const feld: Punkt[] = [[0, 0], [22, 0], [22, 21], [13, 21], [13, 11.1], [0, 11.1]];
    expect(winkelSuchen([auftrag(feld)]).kandidaten.some(k => quer(k) > 0)).toBe(true);
    for (const e of [winkelSuchen([auftrag(feld, { laengsSued: true })]), formenSuchen([auftrag(feld, { laengsSued: true })])]) for (const k of e.kandidaten) if (mitTrakt(k.art)) expect(quer(k)).toBeLessThan(0);
  });
  it('ein dritter Teil hängt an einem der zwei, überlappt keinen, bleibt im Feld und bringt mehr als zwei', () => {
    const feld: Punkt[] = [[0, 0], [44, 0], [44, 21], [35, 21], [35, 12.2], [18, 12.2], [18, 18.1], [0, 18.1]], o = auftrag(feld, { zulaessig: 2200 }), zwei = formenSuchen([o]).kandidaten, mehr = 1.02 * Math.max(...zwei.map(k => k.wert)), e = dritterTeil(o, zwei, mehr);
    expect(e.kandidaten.length).toBeGreaterThan(0);
    for (const k of e.kandidaten) {
      expect(k.rechtecke).toHaveLength(3);
      expect(k.teile).toHaveLength(2);
      expect(k.wert).toBeGreaterThanOrEqual(mehr); expect(k.wert).toBeLessThanOrEqual(2200);
      k.teile!.forEach((t, i) => expect(stossenAn(k.rechtecke[t.an], k.rechtecke[i + 1], 4)).toBe(true));
      for (const [i, x] of k.rechtecke.entries()) { expect(imFeld(o, x)).toBeLessThanOrEqual(0.0025); for (const y of k.rechtecke.slice(i + 1)) expect(flaecheMass([[x.ring]]) - flaecheMass(ohne([[x.ring]], [[y.ring]]))).toBeLessThan(0.01); }
    }
    // Schöpfen zwei Teile die Ziffer aus, kommt keiner dazu.
    expect(dritterTeil({ ...o, zulaessig: mehr }, zwei, mehr).kandidaten).toEqual([]);
  });
  it('drei Teile: was man von einer Seite sieht, ist der grösste Sprung ihrer Flucht', () => {
    expect(gliederung([r(0, 12, 0, 12), r(12, 20, 3, 12), r(20, 28, 3, 15)], -Math.PI / 2)).toMatchObject({ strasse: 3, garten: 3, ok: true });
    expect(gliederung([r(0, 12, 0, 12), r(12, 24, 0, 12), r(24, 36, 0, 12)]).ok).toBe(false);
  });
});

describe('Der Körper einer Form an den Prüffällen', () => {
  const mit = (name: Parameters<typeof fall>[0]) => { const f = fall(name), v = variante(f.lage, f.recht, 'realistisch', { formen: true }); if ('grund' in v) throw new Error(v.grund); return { f, v: v as Variante }; };
  it('Maur, Kehlhofstrasse 22: im Baufeld für die ganze Länge, unter der Ziffer, an der Fuge zusammen, mit Grund, wo keine geht', () => {
    const { f, v } = mit('maur'), vb = baufeldVorbereiten(f.lage, f.recht);
    expect(v.formen!.length).toBeGreaterThan(5);
    expect(v.formen!.filter(x => !mitTrakt(x.art)).length).toBeLessThanOrEqual(FORM_GRENZEN.kandidaten);
    expect(v.formen!.filter(x => mitTrakt(x.art)).length).toBeLessThanOrEqual(FORM_GRENZEN_TRAKT.kandidaten + FORM_GRENZEN_TRAKT.winkel + FORM_GRENZEN_TRAKT.dritte);
    for (const x of v.formen!) {
      const [a, b] = x.koerper;
      expect(x.erreicht).toBeLessThanOrEqual(v.ziffer.zulaessig + 0.5);
      expect(fugenVon(a, [b]).length).toBe(1);
      for (const k of x.koerper) expect(flaecheMass(ohne([[k.geschosse.find(g => g.art === 'voll')!.umriss]], x.werte.baufeld.flaeche))).toBeLessThanOrEqual(0.01);
      if (x.art === 'fluegel') { expect(a.erschliessung).toEqual({ rolle: 'wirt' }); expect(b.erschliessung).toEqual({ rolle: 'gast', wirt: a.mitte }); expect(a.kote).toBe(b.kote); }
      else if (mitTrakt(x.art)) { expect(a.erschliessung).toEqual({ rolle: 'wirt' }); expect(b.erschliessung).toEqual({ rolle: 'trakt', wirt: a.mitte }); expect(a.kote).toBe(b.kote); }
      else expect(a.erschliessung ?? b.erschliessung).toBeUndefined();
    }
    expect(vb.fuer().m2).toBeGreaterThan(0);
  });
  it('ohne den Auftrag sucht das Volumen keine, und die Variante ist sonst dieselbe', () => {
    const f = fall('maur'), ohneFormen = variante(f.lage, f.recht, 'realistisch', {}) as Variante, { formen: _f, formenNicht: _n, ...rest } = mit('maur').v;
    expect('formen' in ohneFormen).toBe(false);
    expect(JSON.parse(JSON.stringify(rest))).toEqual(JSON.parse(JSON.stringify(ohneFormen)));
  });
  it('Dietlikerstrasse 50: keine zwei Teile haben Platz, und das steht da', () => {
    const { v } = mit('dietliker50');
    expect(v.formen).toEqual([]);
    expect(v.formenNicht!.map(x => x.art).sort()).toEqual(['fluegel', 'trakt', 'versatz', 'winkelhaus']);
  });
  it('zusammengebaute Teile sind ein Gebäude: Garten statt Park; ohne das Wort bleibt das Doppelhaus eine Anlage', () => {
    const { v } = mit('maur'), x = v.formen![0], vx: Variante = { ...v, ...x.werte, koerper: x.koerper };
    expect(gebaeudeZahl(x.koerper)).toBe(1);
    expect(bewerten(vx, { alsGebaeude: true }).saetze.freiraum).toMatch(/^Grösster Garten/);
    expect(bewerten(vx).saetze.freiraum).toMatch(/Park|Freiraum am Stück/);
    const weg = { ...x.koerper[1], geschosse: x.koerper[1].geschosse.map(g => ({ ...g, umriss: g.umriss.map(([a, b]): Punkt => [a + 40, b]) })) };
    expect(gebaeudeZahl([x.koerper[0], weg])).toBe(2);
  });
});
