/**
 * Ein Aussenraum, der gebaut werden kann (fünfte Abnahme, 25. Dezember 2026): Wege in ihrer ganzen Breite auf dem eigenen Land, kein
 * glatter Weg, wo keiner geht, Erdarbeit auch am Zugang begrenzt, eine Rampe, die ein Auto fährt, Baulinien nur für ihre Strasse.
 * Gemessen wird an den gezeichneten Flächen, nicht an dem, was die Rechnung sich vornahm.
 */
import { describe, expect, it } from 'vitest';
import { auftragRechnen, type Ergebnis } from '@/components/architekt/plan';
import { aussenPruefen } from '@/lib/architekt/aussenpruefung';
import { baufeld } from '@/lib/architekt/baufeld';
import { enthaelt, flaecheMass, gemeinsam, ohne, type Flaeche, type Punkt } from '@/lib/architekt/geometrie';
import { regelnAusZh } from '@/lib/machbarkeit-daten';
import type { Baulinie, Baurecht, BodenArt, Lage, Variante } from '@/lib/architekt/typen';
import { variante } from '@/lib/architekt/volumen';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fall } from '../../__tests__/faelle';
import { bauprojekt } from '..';
import { wegBreiten } from '../aussen';
import { bodenOffen, ohneStrecken } from '../schnittbild';
import { FAHRT, fahrspur, rampenLaenge, rampenTiefe } from '../fahrt';
import { band, gassenMitten } from '../garage';
import { gelaendeAmHaus, gelaendeHoehe } from '../ort';
import { varianteZu } from '../stand';
import { szenarien } from '../szenarien';
import { WEG, wegprofil, ZUFAHRT } from '../weg';
import { wegLand, wegSuchen } from '../wegnetz';
import type { Bauprojekt } from '../typen';
import { PRUEFFAELLE_GEMESSEN, type Pruefling } from './begehbar-faelle';

const q = (x0: number, y0: number, x1: number, y1: number): Punkt[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const SUED: [BodenArt, Punkt[]] = ['strasse', q(-60, -12, 100, 0)];
/** Eine Parzelle mit ihrer Umgebung; `hang`: Höhe des Geländes an jedem Punkt. */
function lage(ring: Punkt[], o: { hang?: (p: Punkt) => number; boden?: [BodenArt, Punkt[]][]; baulinien?: Baulinie[] } = {}): Lage {
  const nx = 60, ny = 60, x0 = -80, y0 = -80, schritt = 4, hang = o.hang;
  return {
    stand: '2026-12-25', umkreis: 40, parzelle: { nummer: '1', egrid: null, bfs: null, flaeche: flaecheMass([[ring]]), umriss: [[ring]] },
    nachbarn: [], boden: (o.boden ?? [SUED]).map(([art, r]) => ({ art, text: art, egid: null, umriss: [[r]] })), unterirdisch: [], baulinien: o.baulinien ?? [], abstandslinien: [], sperrflaechen: [], festlegungen: [], luecken: [],
    gelaende: hang ? ring.map(punkt => ({ punkt, hoehe: hang(punkt) })) : [],
    ...(hang ? { gelaendeRaster: { x0, y0, schritt, nx, ny, z: Array.from({ length: nx * ny }, (_, i) => hang([x0 + (i % nx) * schritt, y0 + Math.floor(i / nx) * schritt])) } } : {}),
  };
}
const kloten = (): Baurecht => fall('neubrunnen').recht;
const rechne = (l: Lage, r = kloten()): { v: Variante; p: Bauprojekt } => { const v = variante(l, r, 'realistisch'); if ('grund' in v) throw new Error(v.grund); const p = bauprojekt(v, r); if ('grund' in p) throw new Error(p.grund); return { v, p }; };

/** Wie viel vom Weg neben dem eigenen Land liegt, m²; auf den letzten 2.5 m vor der Strasse darf er hinaus. */
function daneben(v: Variante, weg: Punkt[], breite: number): number {
  const ziel = weg[weg.length - 1], tor: Flaeche = [[q(ziel[0] - 2.5, ziel[1] - 2.5, ziel[0] + 2.5, ziel[1] + 2.5)]];
  return band(weg, breite).reduce((s, teil) => s + flaecheMass(ohne([teil], v.baufeld.grundstueck, tor)), 0);
}
/** Die Erdarbeit auf Vorplatz und Weg am Gelände, das jede Zeichnung liest. */
function erde(v: Variante, e: NonNullable<Bauprojekt['aussen']>['eingaenge'][number]) {
  const k = v.koerper[0], neu = gelaendeAmHaus(k, v.ort!.gelaende), alt = gelaendeAmHaus(k, v.ort!.gelaende, true);
  const d = [...(e.profil?.punkte ?? []).map(x => x.p), ...e.vorplatz.flatMap(x => x[0])].map(p => neu(p) - alt(p));
  return { ab: Math.max(0, ...d.map(x => -x)), auf: Math.max(0, ...d) };
}

describe('Der Weg zur Haustür', () => {
  // Horgen: zwischen Haus und einem einspringenden Nachbarn blieb der Weg nur mit seiner Mitte auf dem eigenen Land (0.90 m statt 1.80 m).
  it('liegt in seiner ganzen Breite auf dem eigenen Land, auch um einspringende Nachbarn', () => {
    // Die Strasse liegt nur an einem Stück im Osten; davor springt der Nachbar 14 m tief ein.
    const ring: Punkt[] = [[0, 0], [24, 0], [24, 12], [38, 12], [38, 30], [0, 30]];
    const { v, p } = rechne(lage(ring, { boden: [['strasse', q(38, -40, 48, 70)]] }));
    for (const e of p.aussen!.eingaenge) { expect(e.weg).not.toBeNull(); expect(daneben(v, e.weg!, e.breite)).toBeLessThan(0.1); }
  });
  it('ist zwischen zwei Nachbarn schmaler, wo 1.80 m nicht gehen, und unter 1.20 m gibt es keinen', () => {
    // Ein Stiel von 1.60 oder 1.00 m Breite führt zur Strasse.
    const land = (b: number) => wegLand(baufeld(lage([[0, 20], [10, 20], [10, 0], [10 + b, 0], [10 + b, 20], [30, 20], [30, 50], [0, 50]]), kloten())), a: Punkt = [15, 30];
    expect(wegSuchen(a, [10.8, 0], [], land(1.6), 0.9)).toBeNull();
    expect(wegSuchen(a, [10.8, 0], [], land(1.6), 0.75)).not.toBeNull();
    expect(wegSuchen(a, [10.5, 0], [], land(1), 0.6)).toBeNull();
  });
  it('kommt auch von einem Weg an der Grenze, wenn die Strasse nur eine Ecke berührt (Horgen, Rainweg)', () => {
    const { p } = rechne(lage(q(0, 0, 36, 34), { boden: [['weg', q(-20, -4, 60, 0)], ['strasse', q(36, 33, 50, 60)]] }));
    // Die Ecke an der Strasse liegt bei (36, 33): von dort wären es über 30 m um das Haus.
    for (const e of p.aussen!.eingaenge) { expect(e.weg![e.weg!.length - 1][1]).toBeLessThan(0.01); expect(e.stufenlos).not.toBe(false); }
  });
  it('ein Hang mit wechselnder Neigung bekommt mehrere Treppen, nie 30 % als glatten Weg', () => {
    const boden = (p: Punkt) => -0.29 * p[0] + Math.sin(p[0] / 4), w = wegprofil([[0, 0], [40, 0]], boden, 0, boden([40, 0]), WEG, true)!;
    expect(w.neigung).toBeLessThanOrEqual(WEG.neigung + 1e-6);
    expect(w.abgraben).toBeLessThanOrEqual(WEG.ab + 0.02); expect(w.aufschuetten).toBeLessThanOrEqual(WEG.auf + 0.02);
    // Von Hand: 0.29 × 40 − sin(10) = 12.14 m Höhe, davon höchstens 0.06 × 40 ohne Stufen.
    expect(w.treppen.reduce((s, t) => s + t.stufen, 0)).toBeGreaterThanOrEqual(Math.ceil((12.14 - 2.4) / 0.17));
    expect(w.punkte[w.punkte.length - 1].z).toBeCloseTo(boden([40, 0]), 6);
  });
  it('geht weder Weg noch Treppe, ist keiner gezeichnet, und keine Variante ist empfohlen', () => {
    // Hinter der Strasse eine Wand: 9 m Höhe auf 4 m, überall.
    const l = lage(q(0, 0, 36, 40), { hang: p => 450 + 9 * Math.max(0, Math.min(1, (p[1] - 1) / 4)) }), { p, v } = rechne(l);
    for (const e of p.aussen!.eingaenge) { expect(e.weg).toBeNull(); expect(e.ohne).toBe('steil'); }
    expect(p.befunde.find(b => b.regel === 'Zugang zum Haus')).toMatchObject({ hart: true, ok: false });
    expect(szenarien(v, kloten())?.empfohlen ?? null).toBeNull();
  }, 60000);
  it('gräbt auch vor der Haustür höchstens 1.00 m ab und schüttet höchstens 1.50 m auf, sonst ist die Variante nicht empfohlen', () => {
    for (const s of [0.12, 0.2, 0.28]) for (const ri of [1, -1]) {
      const l = lage(q(0, 0, 32, 34), { hang: p => 450 + ri * s * p[1] }), v = variante(l, kloten(), 'realistisch');
      if ('grund' in v) continue;
      const sz = szenarien(v, kloten());
      const f = sz?.szenarien.find(x => x.id === sz.empfohlen)?.fassaden[0];
      for (const e of f?.projekt.aussen?.eingaenge ?? []) { const m = erde(f!.variante, e); expect(m.ab, `${ri * s} ${e.haus}`).toBeLessThanOrEqual(1.08); expect(m.auf, `${ri * s} ${e.haus}`).toBeLessThanOrEqual(1.58); }
    }
  }, 900000);
});

describe('Zufahrt und Rampe', () => {
  it('die Legende nennt die gezeichneten Breiten; wo die Rampe offen ist, läuft keine Geländelinie und steht kein Mass', () => {
    const e = (breite: number, weg: Punkt[] | null = [[0, 0], [1, 0]]) => ({ breite, weg });
    expect(wegBreiten([e(1.8), e(1.8)])).toBe('Weg 1.80 m'); expect(wegBreiten([e(1.2), e(3.5)])).toBe('Wege 1.20 bis 3.50 m'); expect(wegBreiten([e(1.8, null)])).toBe('kein Weg gezeichnet');
    // Eine Linie von 0 bis 10 m, die 1 m steigt, offen von 4 bis 7.5 m: zwei Stücke, an den Rändern 0.40 und 0.75 m hoch.
    expect(ohneStrecken([[0, 0], [10, 1]], [[4, 7.5]])).toEqual([[[0, 0], [4, 0.4]], [[7.5, 0.75], [10, 1]]]);
    expect(ohneStrecken([[0, 0], [10, 1]], [[-2, 3]])).toHaveLength(1); expect(ohneStrecken([[0, 0], [10, 1]])).toEqual([[[0, 0], [10, 1]]]);
    expect([3, 5, 9].map(t => bodenOffen([[4, 7.5]], t))).toEqual([false, true, false]);
  });
  it('die Tiefgarage liegt mit 0.30 m Boden darüber im Gelände, auch wo es fällt', () => {
    for (const { name: n, v, p } of holen('Parzelle 151, Lachen')) {
      const g = p.garage!; if (!g.unterirdisch) continue;
      const [A, B, , D] = g.umriss, z = Array.from({ length: 121 }, (_, i): Punkt => { const s = (i % 11) / 10, t = Math.floor(i / 11) / 10; return [A[0] + (B[0] - A[0]) * s + (D[0] - A[0]) * t, A[1] + (B[1] - A[1]) * s + (D[1] - A[1]) * t]; }).filter(q => !v.koerper.some(k => enthaelt([[k.geschosse[0].umriss]], q))).map(q => gelaendeHoehe(v.ort!.gelaende, q)!);
      // 2.30 m Licht, 0.25 m Decke, 0.30 m Erde; die Rechnung misst alle 2 m, hier elf mal elf Punkte: 5 cm Toleranz.
      expect(Math.min(...z) - g.sohle!, n).toBeGreaterThanOrEqual(2.85 - 0.05);
      expect(g.sohle!).toBeLessThanOrEqual(v.koerper[0].kote! - 3 + 1e-9); expect(g.rampe.koerper!.tor.unten).toBeCloseTo(g.sohle!, 6);
      for (const h of p.haeuser) expect(h.koerper.garage!.sohle).toBe(g.sohle);
    }
  }, 900000);
  it('eine Kurve hat innen 3.20 m Radius und wird 4.30 m breit; ohne Platz dafür gibt es keine Spur', () => {
    const s = fahrspur([[0, 0], [20, 0], [20, 20]])!;
    // Von Hand: der Bogen ersetzt zweimal 5.35 m durch 5.35 × π ÷ 2.
    expect(s.laenge).toBeCloseTo(40 - 2 * 5.35 + (5.35 * Math.PI) / 2, 0);
    const c: Punkt = [20 - 5.35, 5.35];
    for (const v of s.flaeche) for (const p of v) if (p[0] > c[0] + 0.2 && p[1] < c[1] - 0.2) expect(Math.hypot(p[0] - c[0], p[1] - c[1])).toBeGreaterThan(3.1);
    expect(fahrspur([[0, 0], [4, 0], [4, 20]])).toBeNull();
  });
  it('die Rampe steigt höchstens 15 %, oben mit 20 m und unten mit 30 m ausgerundet', () => {
    const L = rampenLaenge(3);
    expect(L).toBeCloseTo(3 / 0.15 + 0.15 * 25, 6);
    const z = Array.from({ length: 101 }, (_, i) => rampenTiefe(3, (L * i) / 100)), d = L / 100, s = z.slice(1).map((x, i) => (x - z[i]) / d);
    expect(z[100]).toBeCloseTo(3, 6); expect(Math.max(...s)).toBeLessThanOrEqual(0.15 + 1e-6); expect(s[0]).toBeLessThan(0.01); expect(s[99]).toBeLessThan(0.01);
    for (let i = 1; i < s.length; i++) expect(Math.abs(s[i] - s[i - 1])).toBeLessThanOrEqual(d / FAHRT.kuppe + 1e-6);
  });
  it('die Zufahrt fällt auf den ersten 5 m höchstens 8 %', () => {
    const w = wegprofil([[0, 0], [30, 0]], p => -0.12 * p[0], 0, -3.4, ZUFAHRT, false)!;
    w.punkte.slice(1).forEach((x, i) => { if (x.s <= 5) expect(Math.abs(x.z - w.punkte[i].z) / (x.s - w.punkte[i].s)).toBeLessThanOrEqual(0.08 + 1e-6); });
    expect(w.neigung).toBeLessThanOrEqual(0.15 + 1e-6);
  });
  it('an der Schmalseite trifft die Rampe eine Fahrgasse', () => {
    expect(gassenMitten(16.5).map(x => Math.abs(x))).toEqual([0, 0]);
    expect(gassenMitten(11.5).map(x => +Math.abs(x).toFixed(2))).toEqual([2.5, 2.5, 2.5, 2.5]);
  });
});

describe('Parkplätze an der Strasse', () => {
  it('fehlt quer die Tiefe, stehen sie längs; an einem schmalen Weg rücken sie zurück', () => {
    // Das Haus steht 3 bis 4 m hinter der Baulinie der Strasse: 5 m tiefe Felder gehen davor nicht.
    const { p } = rechne(lage(q(0, 0, 40, 16), { baulinien: [{ linie: [[-60, 2.5], [100, 2.5]], verkehr: true, wirkseite: 'rechts' } as unknown as Baulinie] }));
    const g = p.garage!, tiefe = g.felder.map(f => Math.max(...f.map(x => x[1])) - Math.min(...f.map(x => x[1])));
    expect(g.plaetze).toBeGreaterThan(0);
    for (const t of tiefe) expect(t < 2.4 || t > 4.9).toBe(true);
  });
  it('was fehlt, steht mit Grund und mit dem, was das Gesetz dafür vorsieht', () => {
    const { p } = rechne(lage(q(0, 0, 36, 40), { hang: x => 450 + 0.33 * x[1] })), g = p.garage!;
    expect(g.plaetze).toBeLessThan(g.noetig); expect(g.satz).toContain('§ 243 PBG'); expect(g.satz).toContain('§§ 246 und 247 PBG');
  }, 60000);
});

describe('Parzelle zwischen zwei Strassen', () => {
  // Uster: die Linie der hinteren Strassenseite galt für den Weg auf der anderen Seite der Parzelle, und 554 von 554 m² gingen ab.
  it('eine Nische in der Strassenfront sperrt hinter der Baulinie nichts: das Baufeld bleibt ein Rechteck', () => {
    // Front an der Strasse mit einer Nische von 6 × 0.8 m, die Baulinie 2.5 m hinter der Front: die Nische liegt ganz davor, das Baufeld ist dasselbe
    // wie ohne sie, mindestens 30 × 17.5 m. Mit 6 m um ihre beiden kurzen Seiten fehlten zwei Halbkreise, rund 45 m².
    const ring: Punkt[] = [[0, 0], [17, 0], [17, 0.8], [23, 0.8], [23, 0], [40, 0], [40, 25], [0, 25]];
    const b = [{ linie: [[-60, 2.5], [100, 2.5]], verkehr: true, wirkseite: 'rechts' } as unknown as Baulinie];
    const f = baufeld(lage(ring, { boden: [['strasse', [[-60, -12], [100, -12], [100, 0], [23, 0], [23, 0.8], [17, 0.8], [17, 0], [-60, 0]]]], baulinien: b }), kloten());
    expect(f.grenze.filter(g => g.art === 'strasse').every(g => g.baulinie)).toBe(true);
    expect(f.m2).toBeGreaterThan(525); expect(f.m2).toBeCloseTo(baufeld(lage(q(0, 0, 40, 25), { baulinien: b }), kloten()).m2, 0);
  });
  it('eine Baulinie jenseits der Strasse gilt nicht für die Front am Weg gegenüber', () => {
    const linie = (y: number, wirkseite: string) => ({ linie: [[-60, y], [100, y]], verkehr: true, wirkseite } as unknown as Baulinie);
    // Weg im Süden, Strasse von y = 24 bis 32 im Norden; ihre Linien liegen 6 m davor (auf der Parzelle) und 6 m dahinter.
    const l = lage(q(0, 0, 30, 24), { boden: [['weg', q(-60, -3, 100, 0)], ['strasse', q(-60, 24, 100, 32)]], baulinien: [linie(18, 'links'), linie(38, 'rechts')] });
    const f = baufeld(l, kloten()), vor = f.abzuege.find(a => a.titel === 'Vor der Verkehrsbaulinie')!.m2;
    expect(vor).toBeCloseTo(6 * 30, 0);
    expect(f.m2).toBeGreaterThan(100);
    expect(f.grenze.filter(g => g.art === 'weg').every(g => !g.baulinie)).toBe(true);
  });
});

/** Die Prüffälle auf dem gemessenen Gelände, nur die Varianten ohne harte Verletzung, wie sie gezeigt werden. */
const merk = new Map<string, Pruefling[]>();
const holen = (n: string) => { if (!merk.has(n)) merk.set(n, PRUEFFAELLE_GEMESSEN.find(p => p[0] === n)![1]().filter(x => x.recht && !x.p.befunde.some(b => b.hart && !b.ok))); return merk.get(n)!; };
describe.each(PRUEFFAELLE_GEMESSEN.map(x => x[0]))('%s', name => {
  // Bricht das Projekt ab, fehlt es auf der Seite ohne ein Wort (plan.ts fängt den Fehler): dann mässen die Prüfungen unten nichts.
  it('mindestens ein Szenario hält jede harte Regel', () => { expect(holen(name).length).toBeGreaterThan(0); }, 900000);
  it('jeder Weg liegt ganz auf dem eigenen Land, höchstens 1.00 m tief und 1.50 m hoch', () => {
    for (const { name: n, v, p } of holen(name)) for (const e of p.aussen!.eingaenge) {
      expect(e.weg, `${n} ${e.haus}`).not.toBeNull();
      expect(e.breite).toBeGreaterThanOrEqual(1.2);
      expect(daneben(v, e.weg!, e.breite), `${n} ${e.haus} neben dem Land`).toBeLessThan(0.15);
      expect(e.profil, `${n} ${e.haus} ohne Höhen`).not.toBeNull();
      const m = erde(v, e); expect(m.ab, `${n} ${e.haus} abgegraben`).toBeLessThanOrEqual(1.1); expect(m.auf, `${n} ${e.haus} aufgeschüttet`).toBeLessThanOrEqual(1.6);
    }
  }, 900000);
  it('wo es eine Tiefgarage gibt, fährt ein Auto hinein: Zufahrt und Rampe ohne Knick, die Rampe nicht steiler als 15 %, frei von Häusern', () => {
    for (const { name: n, v, p } of holen(name)) {
      const g = p.garage!, r = g.rampe.koerper;
      if (!g.unterirdisch) continue;
      expect(r, n).toBeDefined();
      const zug = g.zufahrtProfil!.map(x => x.p), w = (a: Punkt, b: Punkt) => Math.atan2(b[1] - a[1], b[0] - a[0]), diff = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
      const k = zug.length - 1;
      expect(diff(w(zug[Math.max(0, k - 2)], zug[k]), w(r!.kopf, r!.fuss)), `${n}: Zufahrt und Rampe`).toBeLessThan((14 * Math.PI) / 180);
      r!.punkte.slice(1).forEach((x, i) => expect(Math.abs(x.z - r!.punkte[i].z) / Math.hypot(x.p[0] - r!.punkte[i].p[0], x.p[1] - r!.punkte[i].p[1])).toBeLessThanOrEqual(0.155));
      expect(r!.punkte[0].z - r!.tor.unten).toBeGreaterThan(1); expect(r!.tor.licht).toBeGreaterThanOrEqual(2.3);
      expect(flaecheMass(gemeinsam([[g.rampe.ring!]], v.koerper.map(x => [x.geschosse[0].umriss]))), n).toBeLessThan(0.05);
      for (const f of g.felder) expect(f.every(x => enthaelt(v.baufeld.grundstueck, [x[0] * 0.98 + 0.02 * f.reduce((s, y) => s + y[0], 0) / 4, x[1] * 0.98 + 0.02 * f.reduce((s, y) => s + y[1], 0) / 4]))).toBe(true);
    }
  }, 900000);
  it('hat das Wohnen eine freie Aussenwand, liegt der einzige Aussenraum dort, nicht vor einem Zimmer', () => {
    for (const { name: n, p } of holen(name)) for (const h of p.haeuser) for (const g of h.grundrisse) for (const w of g.wohnungen) {
      const tueren = w.raeume.filter(r => r.fenster.some(f => f.tuer));
      if (tueren.length && w.aussenplatz) expect(tueren.some(r => r.art === 'wohnen'), `${n} ${h.name} ${w.nr}`).toBe(true);
    }
  }, 900000);
});

it('Horgen, Rainweg 3: 1.80 m breit, stufenweise begehbar, vom Rainweg her (vorher 40 m mit 29 %, stellenweise 0.90 m)', () => {
  const f = JSON.parse(readFileSync(join(__dirname, '..', '..', '__tests__', 'faelle', 'horgen-rainweg-3.json'), 'utf8'));
  // Das empfohlene Haus der Seite: seit dem 27. Dezember sucht sie ein kleineres, wo der Keller zu weit aus dem Boden steht (plan.ts, `nachRecht`).
  // Seit dem 28. Dezember (Abgrabung bis 1.50 m, höchstens am halben Umfang) ist hier ohne die gemessenen Nachbarn keines empfohlen: neben der Aussentreppe steht der Keller 0.37 m zu
  // weit frei. Mit ihnen (Schrägdach) ist es eines. Geprüft wird der Weg des Hauses, das zuerst dasteht.
  const e0 = auftragRechnen({ lage: f.lage, zone: regelnAusZh(f.zone), dazu: [] }) as Extract<Ergebnis, { fehler: null }>, sz = e0.szenarien.find(x => x?.empfohlen) ?? e0.szenarien[0]!, { variante: v, projekt: p } = sz.szenarien.find(x => x.id === (sz.empfohlen ?? sz.zuerst))!.fassaden[0];
  for (const e of p.aussen!.eingaenge) {
    expect(e.weg).not.toBeNull(); expect(e.profil).not.toBeNull(); expect(e.breite).toBe(1.8); expect(daneben(v, e.weg!, 1.8)).toBeLessThan(0.1);
    expect(e.laenge).toBeLessThan(35);
    const z = e.profil!.punkte, ende = z[z.length - 1]; expect(Math.abs(ende.z - gelaendeHoehe(v.ort!.gelaende, ende.p)!)).toBeLessThan(0.02);
  }
}, 900000);

describe('Die Tiefgarage', () => {
  // Kloten, 1. Januar 2027, ein versetztes Haus neben einem anderen, das 0.37 m tiefer steht: das Gelände neben dem tieferen Haus wird bis unter seinen Boden
  // abgegraben, und die Decke der Garage schaute 0.07 bis 0.23 m heraus. Am Hang endete die Rampe zudem bis 0.21 m unter dem Boden der Garage.
  it('ihre Decke bleibt auch neben einem tiefer stehenden Haus im Boden, und die Rampe endet auf ihrem Boden', () => {
    const boden = (v: Variante, x: number, y: number, laenge: number, tiefe: number, kote: number, um: number): Variante['koerper'][number] => {
      const k = v.koerper[0], umriss = q(x - laenge / 2, y - tiefe / 2, x + laenge / 2, y + tiefe / 2);
      return { ...k, mitte: [x, y], laenge, tiefe, richtung: 0, vorn: Math.PI / 2, kote: kote - um, gelaendeUeberEg: um, geschosse: k.geschosse.filter(g => g.art !== 'attika').map(g => ({ ...g, umriss, gf: laenge * tiefe })) };
    };
    for (const [b, t, hang, tiefer, neben] of [[70, 48, 0, 0.4, true], [60, 42, 0.08, 0, false], [52, 46, -0.05, 0, false]] as const) {
      const r = kloten(), z = (x: number) => 450 + hang * x, l = lage(q(0, 0, b, t), { hang: p => z(p[0]), boden: [['strasse', q(-60, -12, 140, 0)]] }), v0 = variante(l, r, 'realistisch');
      if ('grund' in v0) throw new Error(v0.grund);
      const orte = neben ? [[b / 4, t - 13, b / 2 - 9, 14], [(3 * b) / 4, t - 13, b / 2 - 9, 14]] : [[b / 2 - 4, 15, b / 2, 12], [b / 2, t - 11, b / 2, 12]], v = { ...v0, koerper: orte.map(([x, y, la, ti], i) => boden(v0, x, y, la, ti, z(x), i ? tiefer : 0)) };
      const p = bauprojekt(v, r);
      if ('grund' in p) throw new Error(p.grund);
      expect(p.garage!.unterirdisch, `${b} × ${t} m`).toBeGreaterThan(5);
      expect(aussenPruefen(p, varianteZu(v, p)).map(x => x.satz).filter(x => /Decke der Tiefgarage|Rampe endet/.test(x)), `${b} × ${t} m`).toEqual([]);
    }
  });
});
