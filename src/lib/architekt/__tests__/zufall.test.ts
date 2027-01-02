/**
 * Was die Zufallsprüfung vom 25. Dezember 2026 an gezogenen Parzellen fand (je Gemeinde sechs, live beim Kanton geholt; das
 * Skript und die Parzellen stehen nicht im Repository): je Ursache ein erfundenes Grundstück, an dem sie sich zeigt.
 */
import { describe, expect, it } from 'vitest';
import type { Punkt } from '@/lib/architekt/geometrie';
import { flaecheMass, ohne, ringMass } from '@/lib/architekt/geometrie';
import { bauprojekt, KERN_TIEFE, ungeplant, type Bauprojekt } from '@/lib/architekt/projekt';
import { belegen } from '@/lib/architekt/projekt/belegung';
import { KERN_BREITE } from '@/lib/architekt/projekt/katalog';
import { musterFuer } from '@/lib/architekt/projekt/raeume';
import { wohnungBegehbar } from '@/lib/architekt/projekt/begehbar';
import { testVariante } from '@/lib/architekt/projekt/__tests__/hilfe';
import { hoechstesHaus } from '@/lib/architekt/projekt/hoehe';
import { raum, umrisseVon } from '@/lib/architekt/projekt/raum';
import { Raster } from '@/lib/architekt/projekt/raster';
import { gesetzt, zahl } from '@/lib/architekt/projekt/bits';
import { szenarien } from '@/lib/architekt/projekt/szenarien';
import type { Baurecht, BodenArt, Lage, Variante } from '@/lib/architekt/typen';
import { variante } from '@/lib/architekt/volumen';
import { fall } from './faelle';

const q = (x0: number, y0: number, x1: number, y1: number): Punkt[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
/** Ein Rechteck von b × t mit Strasse im Süden; `hang`: Höhe des Geländes an jedem Punkt. */
function lage(b: number, t: number, hang?: (p: Punkt) => number, boden: [BodenArt, Punkt[]][] = [['strasse', q(-60, -12, b + 60, 0)]]): Lage {
  const nx = 60, ny = 60, x0 = -80, y0 = -80, schritt = 4;
  return {
    stand: '2026-12-25', umkreis: 40, parzelle: { nummer: '1', egrid: null, bfs: null, flaeche: b * t, umriss: [[q(0, 0, b, t)]] },
    nachbarn: [], boden: boden.map(([art, r]) => ({ art, text: art, egid: null, umriss: [[r]] })), unterirdisch: [], baulinien: [], abstandslinien: [], sperrflaechen: [], festlegungen: [], luecken: [],
    gelaende: hang ? [...q(0, 0, b, t), [b / 2, t / 2] as Punkt].map(punkt => ({ punkt, hoehe: hang(punkt) })) : [],
    ...(hang ? { gelaendeRaster: { x0, y0, schritt, nx, ny, z: Array.from({ length: nx * ny }, (_, i) => hang([x0 + (i % nx) * schritt, y0 + Math.floor(i / nx) * schritt])) } } : {}),
  };
}
const maur = (): Baurecht => fall('maur').recht;
const kloten = (): Baurecht => fall('neubrunnen').recht;
const rechne = (l: Lage, r: Baurecht, art: Variante['art'] = 'realistisch') => { const v = variante(l, r, art); if ('grund' in v) throw new Error(v.grund); return v; };
const wohnungen = (v: Variante, r: Baurecht) => { const p = bauprojekt(v, r); if ('grund' in p) throw new Error(p.grund); return p; };

describe('Kleine Parzelle', () => {
  // Maur WG2/45: 4 m Grundabstand, 6 m zur Strasse. 28 × 18 m lassen 20 × 8 m frei: kein Haus von 10 × 9 m, aber eines von 7.2 m Tiefe.
  it('hat ein Haus von 10 × 9 m keinen Platz, steht ein schmales da, im Baufeld und mit Wohnungen', () => {
    const v = rechne(lage(28, 18), maur());
    expect(v.koerper).toHaveLength(1);
    const k = v.koerper[0];
    expect(Math.min(k.laenge, k.tiefe)).toBeGreaterThanOrEqual(7.2 - 1e-6);
    expect(Math.min(k.laenge, k.tiefe)).toBeLessThan(9);
    expect(flaecheMass(ohne([[k.geschosse.find(g => g.art === 'voll')!.umriss]], v.baufeld.flaeche))).toBeLessThan(0.1);
    expect(v.annahmen[0].titel).toBe('Schmales Haus');
    expect(wohnungen(v, maur()).wohnungen.length).toBeGreaterThan(0);
  });
  it('wo das übliche Haus Platz hat, bleibt es dabei', () => {
    const v = rechne(lage(40, 30), maur());
    expect(v.annahmen.some(a => a.titel === 'Schmales Haus')).toBe(false);
  });
  it('hat auch das schmale keinen Platz, steht da, was frei ist und welche Wege es gibt', () => {
    // 6 × 21 m frei: ein Einfamilienhaus, kein Haus mit Treppenhaus.
    const v = variante(lage(14, 31), maur(), 'realistisch') as { grund: string };
    expect(v.grund).toMatch(/Frei ist höchstens ein Rechteck von rund (1\d\.\d|1\d|20) × (5\.\d|6) m/);
    expect(v.grund).toContain('Einfamilienhaus');
    expect(v.grund).toContain('Näherbaurecht');
    expect(v.grund).toContain('§ 270 Abs. 3 PBG');
  });
  it('eine Parzelle, die selbst Strasse ist, sagt es', () => {
    const v = variante(lage(60, 6, undefined, [['strasse', q(-60, -12, 120, 6)]]), kloten(), 'realistisch') as { grund: string };
    expect(v.grund).toContain('100 % Strasse oder Weg');
  });
});

describe('Am Hang', () => {
  it('statt eines langen Hauses stehen zwei gestaffelte am Hang, eben bleibt es eines', () => {
    // 34 × 60 m: eben ein Haus von 43 × 14 m; mit 18 % Gefälle in der Länge läge darunter ein Unterschied von fast 8 m.
    expect(rechne(lage(34, 60), kloten()).koerper).toHaveLength(1);
    const v = rechne(lage(34, 60, p => 450 - 0.18 * p[1]), kloten());
    expect(v.koerper).toHaveLength(2);
    expect(v.setzung.join(' ')).toContain('Zwei gestaffelte Häuser');
    expect(v.ziffer.erreicht).toBeGreaterThan(0.95 * v.ziffer.zulaessig);
    // Jedes auf seiner Höhe.
    expect(Math.abs(v.koerper[0].kote! - v.koerper[1].kote!)).toBeGreaterThan(2);
  });
  it('verlöre das lange Haus am Hang Geschosse, behalten sie die gestaffelten', () => {
    // 34 × 70 m, 18 %: ein Haus von 58 m stand mit zwei statt vier Geschossen da und nutzte 58 % der Ziffer.
    const v = rechne(lage(34, 70, p => 450 - 0.18 * p[1]), kloten());
    expect(v.koerper.length).toBeGreaterThan(1);
    expect(v.ziffer.erreicht).toBeGreaterThan(0.75 * v.ziffer.zulaessig);
    const h = hoechstesHaus(v.koerper, null, v.ort!.gelaende, kloten())!;
    expect(h.ist).toBeLessThanOrEqual(h.hoechstens + 0.005);
  });
  it('steht ein Geschoss talseitig zu hoch, wird das Haus kleiner, bis die Höhe hält', () => {
    // Maur W1/25: ein Vollgeschoss, 5.40 m Fassadenhöhe; 36 × 36 m mit 34 % Gefälle.
    const r = fall('maurHang').recht, l = lage(36, 36, p => 500 - 0.34 * p[1]), v = rechne(l, r);
    expect(v.vollgeschosse).toBe(1);
    const p = wohnungen(v, r), h = hoechstesHaus(v.koerper, p, v.ort!.gelaende, r)!;
    expect(h.ist).toBeLessThanOrEqual(h.hoechstens + 0.005);
    expect(v.annahmen.some(a => a.titel === 'Kleineres Haus am Hang')).toBe(true);
  });
});

it('ohne Lift, wo erst der Lift die Wohnungen so klein macht, dass keiner nötig ist', () => {
  // 17 × 12 m, vier Geschosse: zwei Wohnungen je Geschoss verlangen einen Lift, mit ihm bleibt eine, und vier brauchen keinen.
  const p = bauprojekt(testVariante(17, 12, 4)) as Bauprojekt;
  expect(p.wohnungen).toHaveLength(4);
  for (const h of p.haeuser) for (const g of h.grundrisse) for (const c of g.kerne) expect(c.lift).toBeFalsy();
});

describe('Stufenloser Zugang', () => {
  // 34 × 34 m, die Strasse liegt 1.20 oder 1.50 m höher oder tiefer als das Land: zwei oder drei Stufen, und keine von zehn Wohnungen war zugänglich.
  for (const h of [1.5, -1.5]) it(`die Strasse ${Math.abs(h).toFixed(2)} m ${h > 0 ? 'höher' : 'tiefer'}: das Haus rückt oder der Weg macht einen Bogen, bis kein Tritt bleibt`, () => {
    const l = lage(34, 34, p => 450 + h * Math.max(0, Math.min(1, (7 - p[1]) / 7))), v = rechne(l, kloten()), s = szenarien(v, kloten())!;
    expect(s.empfohlen).not.toBeNull();
    const fa = s.szenarien.find(x => x.id === s.empfohlen)!.fassaden[0];
    expect(fa.projekt.wohnungen.length).toBeGreaterThanOrEqual(5);
    for (const e of fa.projekt.aussen!.eingaenge) { expect(e.stufenlos).toBe(true); expect(e.aufLand).toBe(true); }
    // Die Höhe hält auch nach dem Rücken.
    const m = hoechstesHaus(fa.variante.koerper, fa.projekt, fa.variante.ort!.gelaende, kloten())!;
    expect(m.ist).toBeLessThanOrEqual(m.hoechstens + 0.005);
  });
});

it('vier Vollgeschosse und ein Attika mit je einer Wohnung: ohne die fünfte braucht das Haus keinen Lift, und kein Feld bleibt leer', () => {
  // 36 × 20 m: im 11 × 10.5 m grossen Haus ging neben dem Treppenhaus mit Lift in drei Geschossen keine Wohnung auf (156 m² leer).
  const p = wohnungen(rechne(lage(36, 20), kloten()), kloten());
  expect(ungeplant(p)).toBe(0);
  for (const h of p.haeuser) if (h.grundrisse.reduce((n, g) => n + g.wohnungen.length, 0) >= 5) expect(h.grundrisse.some(g => g.kerne.some(c => c.lift))).toBe(true);
});

it('liegt die Strasse zu hoch für 6 %, bleibt das oberste Geschoss weg: vier Wohnungen verlangen keinen stufenlosen Zugang, und Zahlen wie Sätze folgen', () => {
  // 36 × 36 m in der WG2, die Strasse 2.60 m höher: mit Attika mehr als vier Wohnungen an neun und mehr Stufen, ohne vier.
  const r = { ...maur(), hoehe: undefined } as unknown as Baurecht, v = rechne(lage(36, 36, p => 450 + 2.6 * Math.max(0, Math.min(1, (7 - p[1]) / 7))), r), s = szenarien(v, r)!;
  expect(s.empfohlen).not.toBeNull();
  const fa = s.szenarien.find(x => x.id === s.empfohlen)!.fassaden[0], attika = fa.variante.koerper.some(k => k.geschosse.some(g => g.art === 'attika'));
  expect(fa.rot).toHaveLength(0);
  expect(fa.variante.gf).toBeLessThan(v.gf); expect(fa.variante.satz).toContain('ohne Dachgeschoss und Attika'); expect(fa.projekt.offen.join(' ')).toContain('Ohne Dachgeschoss und Attika gerechnet');
  expect(attika).toBe(false);
});

it('das Attika mit niedrigeren Geschossen springt so weit zurück, dass davor eine Terrasse Platz hat', () => {
  // 5.90 m Fassadenhöhe für zwei Geschosse: 2.95 m je Geschoss, die halbe Höhe wären 1.475 m, der Terrasse fehlten 2 cm.
  const v = rechne(lage(40, 34), { ...maur(), hoehe: { ...maur().hoehe!, wert: 5.9 } } as Baurecht), k = v.koerper[0], att = k.geschosse.find(g => g.art === 'attika')!;
  const tief = Math.hypot(att.umriss[2][0] - att.umriss[1][0], att.umriss[2][1] - att.umriss[1][1]);
  expect((k.tiefe - tief) / 2).toBeCloseTo(1.5, 6);
});

it('eine Tür, deren Rahmen durch Runden Millimeter vor dem Raum endet, ist offen', () => {
  // Der Rahmen endet bei 3.523, das Zimmer beginnt bei 3.527: die Mitte einer Spalte des Rasters (3.525) lag dazwischen.
  const wohnen = raum('wohnen', 'Wohnen/Essen/Küche', [{ x0: 0, x1: 3.403, y0: 0, y1: 4 }], 'HNF'), zimmer = raum('zimmer', 'Zimmer', [{ x0: 3.527, x1: 7, y0: 0, y1: 4 }], 'HNF');
  const tuer = { achse: 'y' as const, bei: 1, wand: [3.403, 3.523] as [number, number], breite: 0.8, auf: 1 as const }, eingang = { achse: 'y' as const, bei: 3, wand: [-0.25, 0] as [number, number], breite: 0.9, auf: 1 as const };
  expect(wohnungBegehbar([wohnen, zimmer], [tuer, eingang], eingang, 0.4)).toBeNull();
});

it('die schnelle Suche im Raster findet dieselben Plätze wie die Summentafel', () => {
  // Erfundener Grundriss mit Löchern; nachgezählt Feld um Feld.
  const R = new Raster(0, 0, 4, 3); R.fuellen({ x0: 0, y0: 0, x1: 4, y1: 3 }, 1);
  R.fuellen({ x0: 1, y0: 1, x1: 1.6, y1: 2.2 }, 0); R.fuellen({ x0: 2.9, y0: 0, x1: 3, y1: 1.7 }, 0);
  const { n, ok } = R.platz(0.7);
  for (let j = 0; j < R.ny; j++) for (let i = 0; i < R.nx; i++) {
    let frei = i + n <= R.nx && j + n <= R.ny;
    for (let b = 0; frei && b < n; b++) for (let a = 0; a < n; a++) if (!gesetzt(R.frei, i + a, j + b)) { frei = false; break; }
    if (gesetzt(ok, i, j) !== frei) throw new Error(`${i}, ${j}`);
  }
  expect(zahl(ok)).toBeGreaterThan(0);
});

it('mit Lift geht jede Hauslänge auf: keine Lücke zwischen einem und zwei Treppenhäusern', () => {
  const w = 0.48, T = 12, y = w + KERN_TIEFE, lageRegel = { ya: w, yb: T - w, vorplatz: [y - 1.6, y] as [number, number], kernVorn: y, muster: musterFuer(T - 2 * w, false) };
  for (let L = 18; L <= 50; L++) expect(belegen(w, L - w, lageRegel, 1, KERN_BREITE), `${L} m`).not.toBeNull();
});

it('«mindestens vor einer Fassade» (Horgen): das schmale Haus wählt, vor welcher Seite der grosse Grundabstand liegt', () => {
  // 5 m klein, 12 m gross; 20 × 24 m, Strasse im Süden (6 m): vor der langen Südseite ginge es nur an der Strasse, vor der Stirnseite nie.
  const basis = maur(), r = { ...basis, grundabstand: { ...basis.grundabstand, wert: 5 }, grundabstandGross: { ...basis.grundabstandGross!, wert: 12 }, hauptseite: 'vor der Hauptwohnseite; bei jedem Hauptgebäude mindestens vor einer Fassade' } as Baurecht;
  // Strasse im Norden statt im Süden: die Südseite schaut zum Nachbarn, 12 m wären dort zu viel.
  const l = lage(26, 19, undefined, [['strasse', q(-60, 19, 90, 31)]]);
  expect('grund' in variante(l, { ...r, hauptseite: 'für die am meisten gegen Süden gerichtete Hauptfassade' } as Baurecht, 'realistisch')).toBe(true);
  const v = rechne(l, r);
  expect(v.koerper).toHaveLength(1);
  expect(v.annahmen.find(a => a.titel === 'Hauptwohnseite')!.wert).toMatch(/^die Fassade nach /);
});

it('ein Raum um einen anderen herum lässt ihn frei: der Umriss hat ein Loch, die Wände darum bleiben stehen', () => {
  // 6 × 6 m Wohnen um ein Reduit von 2 × 2 m.
  const [u, ...mehr] = umrisseVon([{ x0: 0, x1: 6, y0: 0, y1: 2 }, { x0: 0, x1: 6, y0: 4, y1: 6 }, { x0: 0, x1: 2, y0: 2, y1: 4 }, { x0: 4, x1: 6, y0: 2, y1: 4 }]);
  expect(mehr).toHaveLength(0);
  expect(Math.abs(ringMass(u))).toBeCloseTo(32, 6);
  expect(flaecheMass(ohne([[[[0, 0], [6, 0], [6, 6], [0, 6]]]], [[u]]))).toBeCloseTo(4, 6);
});

it('hinterliegende Parzelle: der Weg führt bis an die Grenze zur nächsten Strasse, und das Wegrecht steht als Befund da', () => {
  // 40 × 34 m, die Strasse liegt 20 m weiter südlich hinter einer anderen Parzelle.
  const v = rechne(lage(40, 34, p => 450 + 0.01 * p[1], [['strasse', q(-60, -32, 100, -20)]]), kloten()), p = wohnungen(v, kloten());
  expect(v.ort!.zugang).toMatchObject({ ueber: 20, art: 'strasse' });
  expect(p.aussen!.eingaenge.length).toBeGreaterThan(0);
  for (const e of p.aussen!.eingaenge) { expect(e.weg).not.toBeNull(); expect(e.weg![e.weg!.length - 1][1]).toBeCloseTo(0, 6); }
  expect(p.befunde.find(b => b.regel === 'Zugang über Nachbarland')!.ist).toContain('20 m über Nachbarland');
});

it('ohne Strasse in der geladenen Umgebung sagt ein Befund, dass der Weg zum Haus fehlt', () => {
  const v = rechne(lage(40, 34, p => 450 + 0.01 * p[1], []), kloten()), p = wohnungen(v, kloten());
  expect(v.ort!.zugang).toBeNull();
  const b = p.befunde.find(x => x.regel === 'Zugang über Nachbarland')!;
  expect(b.ok).toBe(false);
  expect(b.ist).toContain('nicht gezeichnet');
});
