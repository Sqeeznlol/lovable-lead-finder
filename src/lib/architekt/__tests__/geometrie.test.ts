import { describe, expect, it } from 'vitest';
import {
  abstandPunktStrecke, abstandStrecken, ausGeoJson, enthaelt, flaecheMass, groesstesRechteck, groesstesStueck, hauptrichtungen,
  kanten, mitAbstand, nachInnen, ohne, rahmen, ringMass, ringOrdnen, ringUmfang, schwerpunkt, streifen, vereint, verschieben,
  type Flaeche, type Ring,
} from '@/lib/architekt/geometrie';

const rechteck = (x0: number, y0: number, x1: number, y1: number): Ring => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const F = (r: Ring): Flaeche => [[r]];

describe('messen', () => {
  it('Fläche, Umfang und Schwerpunkt eines Rechtecks von 30 × 20 m', () => {
    const r = rechteck(0, 0, 30, 20);
    expect(ringMass(r)).toBe(600);
    expect(ringUmfang(r)).toBe(100);
    expect(schwerpunkt(F(r))).toEqual([15, 10]);
    expect(rahmen(F(r))).toEqual([0, 0, 30, 20]);
  });

  it('ordnet einen Umriss aus GeoJSON: Schlusspunkt weg, gegen den Uhrzeigersinn', () => {
    const imUhrzeigersinn = [[0, 0], [0, 20], [30, 20], [30, 0], [0, 0]];
    const r = ringOrdnen(imUhrzeigersinn);
    expect(r).toHaveLength(4);
    expect(ringMass(r)).toBe(600);
    const f = ausGeoJson({ type: 'Polygon', coordinates: [imUhrzeigersinn, [[10, 5], [20, 5], [20, 15], [10, 15], [10, 5]]] });
    expect(flaecheMass(f)).toBe(500);
    // Das Loch liegt in der Mitte: der Schwerpunkt bleibt dort.
    expect(schwerpunkt(f)[0]).toBeCloseTo(15, 9);
    expect(schwerpunkt(f)[1]).toBeCloseTo(10, 9);
  });

  it('rechnet mit den siebenstelligen Zahlen des Landesnetzes so genau wie am Ursprung', () => {
    const f = verschieben(F(rechteck(0, 0, 30, 20)), 2_686_000, 1_256_000);
    expect(flaecheMass(f)).toBeCloseTo(600, 6);
    expect(flaecheMass(nachInnen(f, 5))).toBeCloseTo(20 * 10, 6);
    const s = schwerpunkt(f);
    expect(s[0]).toBeCloseTo(2_686_015, 6);
    expect(s[1]).toBeCloseTo(1_256_010, 6);
  });

  it('Abstand Punkt zu Strecke und Strecke zu Strecke', () => {
    expect(abstandPunktStrecke([5, 3], [0, 0], [10, 0])).toBe(3);
    expect(abstandPunktStrecke([13, 4], [0, 0], [10, 0])).toBe(5);
    expect(abstandStrecken([0, 0], [10, 0], [0, 4], [10, 4])).toBe(4);
    expect(abstandStrecken([0, 0], [10, 10], [0, 10], [10, 0])).toBe(0);
  });

  it('weiss, ob ein Punkt in der Fläche liegt, auch mit Loch', () => {
    const f = ausGeoJson({ type: 'Polygon', coordinates: [[[0, 0], [30, 0], [30, 20], [0, 20]], [[10, 5], [20, 5], [20, 15], [10, 15]]] });
    expect(enthaelt(f, [5, 5])).toBe(true);
    expect(enthaelt(f, [15, 10])).toBe(false);
    expect(enthaelt(f, [0, 10])).toBe(true);
    expect(enthaelt(f, [31, 10])).toBe(false);
  });
});

describe('Baufeld: Parzelle ohne die Abstände', () => {
  it('rundum 5 m in einem Rechteck von 30 × 20 m lassen 20 × 10 m', () => {
    const innen = nachInnen(F(rechteck(0, 0, 30, 20)), 5);
    expect(innen).toHaveLength(1);
    expect(flaecheMass(innen)).toBeCloseTo(200, 6);
    expect(rahmen(innen).map(x => Math.round(x * 1000) / 1000)).toEqual([5, 5, 25, 15]);
  });

  it('je Kante ein eigener Abstand: 6 m zur Strasse im Süden, 3.5 m sonst', () => {
    const r = rechteck(0, 0, 30, 20);
    const sperren = kanten(r).map(k => ({ a: k.a, b: k.b, abstand: k.nr === 0 ? 6 : 3.5 }));
    const innen = mitAbstand(F(r), sperren);
    // 30 − 3.5 − 3.5 = 23 m breit, 20 − 6 − 3.5 = 10.5 m tief.
    expect(flaecheMass(innen)).toBeCloseTo(23 * 10.5, 6);
    expect(rahmen(innen).map(x => Math.round(x * 1000) / 1000)).toEqual([3.5, 6, 26.5, 16.5]);
  });

  it('Abstand 0 sperrt nichts (Grenzbau)', () => {
    const r = rechteck(0, 0, 30, 20);
    const innen = mitAbstand(F(r), kanten(r).map(k => ({ a: k.a, b: k.b, abstand: k.nr === 1 ? 0 : 4 })));
    expect(flaecheMass(innen)).toBeCloseTo((30 - 4) * (20 - 8), 6);
  });

  it('an der einspringenden Ecke gilt der Abstand zur Ecke, nicht nur zu den Kanten', () => {
    // Ein L: 30 × 30 m, oben rechts fehlen 15 × 15 m. Die einspringende Ecke liegt bei (15, 15).
    const l: Ring = [[0, 0], [30, 0], [30, 15], [15, 15], [15, 30], [0, 30]];
    const innen = nachInnen(F(l), 5);
    // Kein Punkt des Baufelds ist der Grenze näher als 5 m.
    for (const v of innen) for (const p of v[0]) {
      const d = Math.min(...kanten(l).map(k => abstandPunktStrecke(p, k.a, k.b)));
      expect(d).toBeGreaterThan(5 - 1e-6);
    }
    // Zwei Arme von je 5 m Breite, zusammen 175 m². Dazu das Feld zwischen Armen und Ecke: 5 × 5 m ohne den
    // Viertelkreis um die Ecke (25 − 25π/4 = 5.37 m²). Das umschliessende Vieleck nimmt eine Spur mehr weg.
    const m = flaecheMass(innen);
    expect(m).toBeLessThan(180.37);
    expect(m).toBeGreaterThan(180.37 - 0.5);
    // Und umgekehrt: jeder Punkt der Parzelle, der weiter als 5.1 m von der Grenze liegt, gehört zum Baufeld.
    for (let x = 0.5; x < 30; x += 0.5) for (let y = 0.5; y < 30; y += 0.5) {
      const d = Math.min(...kanten(l).map(k => abstandPunktStrecke([x, y], k.a, k.b)));
      if (enthaelt(F(l), [x, y]) && d > 5.1) expect(enthaelt(innen, [x, y])).toBe(true);
      if (d < 4.999) expect(enthaelt(innen, [x, y])).toBe(false);
    }
  });

  it('ein schmales Grundstück hat kein Baufeld', () => {
    expect(nachInnen(F(rechteck(0, 0, 40, 9)), 5)).toEqual([]);
    expect(groesstesStueck([])).toBeNull();
  });

  it('eine Engstelle teilt das Baufeld in Stücke; das grösste zählt', () => {
    // Zwei Felder, verbunden durch einen Hals von 6 m Breite: mit 4 m Abstand bleibt im Hals nichts.
    const hantel: Ring = [[0, 0], [20, 0], [20, 7], [30, 7], [30, 0], [60, 0], [60, 20], [30, 20], [30, 13], [20, 13], [20, 20], [0, 20]];
    const innen = nachInnen(F(hantel), 4);
    expect(innen).toHaveLength(2);
    const gross = groesstesStueck(innen)!;
    // Das rechte Feld: 22 × 12 m, dazu die Ausbuchtung zum Hals hin zwischen den Bögen um seine beiden Ecken.
    expect(flaecheMass([gross])).toBeGreaterThan(22 * 12);
    expect(flaecheMass([gross])).toBeLessThan(22 * 12 + 4);
    for (const p of gross[0]) expect(Math.min(...kanten(hantel).map(k => abstandPunktStrecke(p, k.a, k.b)))).toBeGreaterThan(4 - 1e-6);
  });

  it('der Streifen umschliesst den Kreis: nie zu wenig Abstand', () => {
    const s = streifen([0, 0], [10, 0], 5);
    for (const p of s) expect(abstandPunktStrecke(p, [0, 0], [10, 0])).toBeGreaterThanOrEqual(5 - 1e-9);
    expect(Math.max(...s.map(p => abstandPunktStrecke(p, [0, 0], [10, 0])))).toBeLessThan(5.1);
  });

  it('schneidet und vereint', () => {
    const a = F(rechteck(0, 0, 10, 10)), b = F(rechteck(5, 0, 15, 10));
    expect(flaecheMass(ohne(a, b))).toBeCloseTo(50, 9);
    expect(flaecheMass(vereint(a, b))).toBeCloseTo(150, 9);
  });
});

describe('Vereinen im Landesnetz', () => {
  // Drei Stücke der Zufahrt in Lachen: polygon-clipping brach mit «Unable to complete output ring» ab, und die Seite zeigte kein Szenario.
  const a: Flaeche = [[[[2706794.7520710104, 1227757.2603622137], [2706798.5008807047, 1227751.7169854566], [2706801.4001448764, 1227753.6776657621], [2706797.651335182, 1227759.2210425192]]]];
  const b: Flaeche = [[[[2706799.9505127906, 1227752.6973256094], [2706798.5008807047, 1227751.7169854566], [2706798.876110512, 1227751.3159640552]]]];
  const c: Flaeche = [[[[2706798.876110512, 1227751.3159640552], [2706801.431541179, 1227749.328388446], [2706803.5803457364, 1227752.0911115543], [2706801.0249150693, 1227754.0786871635]]]];
  it('drei Stücke, die sich an einer Ecke treffen: die Fläche ist die Summe ohne das doppelt Gedeckte', () => {
    // Von Hand: im Raster von 2 cm gezählt, was in mindestens einem Stück liegt.
    let n = 0; for (let x = 2706794.01; x < 2706804; x += 0.02) for (let y = 1227749.01; y < 1227760; y += 0.02) if ([a, b, c].some(f => enthaelt(f, [x, y]))) n++;
    expect(Math.abs(flaecheMass(vereint(a, b, c)) - n * 0.0004)).toBeLessThan(0.05);
  });
});

describe('ein Haus ins Baufeld setzen', () => {
  it('findet im Rechteck von 40 × 30 m das Haus von 40 × 14 m, wenn 14 m die grösste Tiefe ist', () => {
    const h = groesstesRechteck(F(rechteck(0, 0, 40, 30)), 0, 60, 14)!;
    expect(h.laenge).toBeCloseTo(40, 6);
    expect(h.tiefe).toBeCloseTo(14, 6);
    expect(Math.abs(ringMass(h.ring))).toBeCloseTo(560, 4);
  });

  it('begrenzt die Länge (Gebäudelänge der Bauordnung)', () => {
    const h = groesstesRechteck(F(rechteck(0, 0, 80, 30)), 0, 50, 14)!;
    expect(h.laenge).toBeCloseTo(50, 6);
    expect(h.mitte[0]).toBeCloseTo(40, 6);
  });

  it('dreht mit: ein um 30° gedrehtes Feld bekommt ein um 30° gedrehtes Haus, ganz im Feld', () => {
    const w = Math.PI / 6;
    const c = Math.cos(w), s = Math.sin(w);
    const feld: Ring = rechteck(0, 0, 40, 20).map(([x, y]) => [x * c - y * s + 100, x * s + y * c + 50]);
    const h = groesstesRechteck(F(feld), w, 60, 14)!;
    expect(h.laenge).toBeCloseTo(40, 1);
    expect(h.tiefe).toBeCloseTo(14, 1);
    expect(flaecheMass(ohne([[h.ring]], F(feld)))).toBeLessThan(0.01);
  });

  it('im L steht das Haus in einem Arm, nicht über der fehlenden Ecke', () => {
    const l: Ring = [[0, 0], [30, 0], [30, 15], [15, 15], [15, 30], [0, 30]];
    const h = groesstesRechteck(F(l), 0, 60, 14)!;
    expect(flaecheMass(ohne([[h.ring]], F(l)))).toBeLessThan(0.01);
    expect(h.laenge * h.tiefe).toBeCloseTo(30 * 14, 0);
  });

  it('ein Feld, das schmaler ist als die Mindesttiefe, bekommt kein Haus', () => {
    expect(groesstesRechteck(F(rechteck(0, 0, 40, 6)), 0, 60, 14, 8)).toBeNull();
  });

  it('nennt die Richtungen der langen Grenzen zuerst', () => {
    const r = hauptrichtungen(rechteck(0, 0, 40, 20));
    expect(r[0].laenge).toBe(80);
    expect(r[0].richtung % Math.PI).toBeCloseTo(0, 6);
    expect(r[1].richtung).toBeCloseTo(Math.PI / 2, 6);
  });
});
