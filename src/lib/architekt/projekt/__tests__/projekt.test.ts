import { describe, expect, it } from 'vitest';
import { enthaelt, flaecheMass, ringMass, vereint, type Flaeche } from '@/lib/architekt/geometrie';
import { variante } from '@/lib/architekt/volumen';
import { fall, FAELLE } from '@/lib/architekt/__tests__/faelle';
import { achsen, bauprojekt, nasszellenVersetzt } from '@/lib/architekt/projekt';
import { belegen } from '@/lib/architekt/projekt/belegung';
import { KERN_BREITE, MASSE } from '@/lib/architekt/projekt/katalog';
import { kern, kernRaeume, kernTiefeMin } from '@/lib/architekt/projekt/kern';
import { musterFuer, planeWohnung, type Lage } from '@/lib/architekt/projekt/raeume';
import { befundeWohnung, fensterSetzen, nordAnteil, SAAL_REGEL } from '@/lib/architekt/projekt/regeln';
import { raum } from '@/lib/architekt/projekt/raum';
import { felder } from '@/lib/architekt/projekt/garage';
import type { Bauprojekt, Befund, Raum, Wohnung } from '@/lib/architekt/projekt/typen';
import { testVariante } from './hilfe';
import { KUECHE_KLEIN } from '@/lib/architekt/projekt/kueche';

const projekt = (name: keyof typeof FAELLE, art: 'realistisch' | 'maximal' = 'realistisch', dazu: string[] = []): Bauprojekt => {
  const f = fall(name);
  const v = variante(f.lage, f.recht, art, { dazu });
  if ('grund' in v) throw new Error(v.grund);
  const p = bauprojekt(v, f.recht);
  if ('grund' in p) throw new Error(p.grund);
  return p;
};
const alleRaeume = (p: Bauprojekt) => p.haeuser.flatMap(h => h.grundrisse.flatMap(g => [...g.kerne.flatMap(c => kernRaeume(c)), ...g.wohnungen.flatMap(w => w.raeume), ...g.frei]));
const W = 0.4;
const regel = (lage: Partial<Lage> & { T: number }): Lage => {
  const yK = W + MASSE.zimmerTiefe + MASSE.wandLeicht + MASSE.korridor;
  return { ya: W, yb: lage.T - W, vorplatz: [yK - MASSE.vorplatz, yK], kernVorn: yK, muster: musterFuer(lage.T - 2 * W, false), ...lage };
};

describe('Treppenhaus (Schritt 1)', () => {
  it('Läufe 1.20 m, Steigung höchstens 17.5 cm, Auftritt 29 cm, Vorplatz 1.40 × 1.70 m, Lift 1.60 × 2.10 m', () => {
    const c = kern(0.4, 0.4, 5.66, 3, false);
    expect(c.steigung).toBeLessThanOrEqual(0.175);
    expect(c.auftritt).toBeGreaterThanOrEqual(0.28);
    expect(2 * c.steigung + c.auftritt).toBeGreaterThanOrEqual(0.62);
    expect(c.rahmen.x1 - c.rahmen.x0).toBeCloseTo(KERN_BREITE, 6);
    const l = c.lift.teile[0];
    expect(l.x1 - l.x0).toBeCloseTo(1.6, 6); expect(l.y1 - l.y0).toBeCloseTo(2.1, 6);
    const vorplatz = c.treppenhaus.teile[1];
    expect(vorplatz.y1 - vorplatz.y0).toBeGreaterThanOrEqual(1.4); expect(vorplatz.x1 - vorplatz.x0).toBeGreaterThanOrEqual(1.7);
    for (const lauf of c.laeufe) expect(Math.abs(lauf.stufen[0][1][0] - lauf.stufen[0][0][0])).toBeCloseTo(MASSE.laufBreite, 6);
    expect(kernTiefeMin(3)).toBeLessThanOrEqual(5.26 + 1e-6);
  });
  it('über fünf Geschossen der Lift für die Krankentrage (BBV I § 40)', () => {
    const t = kern(0.4, 0.4, 5.66, 3, true).lift.teile[0];
    expect(t.y1 - t.y0).toBeCloseTo(MASSE.liftTiefeTrage, 6);
    const p = bauprojekt(testVariante(30, 14, 7)) as Bauprojekt;
    expect(p.haeuser[0].grundrisse[0].kerne[0].lift.teile[0].y1 - p.haeuser[0].grundrisse[0].kerne[0].lift.teile[0].y0).toBeCloseTo(MASSE.liftTiefeTrage, 6);
  });
});

describe('Belegung (Schritt 1)', () => {
  it('die Teile ergeben zusammen die Lichtlänge (±1 cm), in jedem Muster', () => {
    for (const L of [13, 18.6, 24, 30, 37.36, 52, 66]) {
      const b = belegen(W, L - W, regel({ T: 14 }));
      expect(b, `L = ${L}`).not.toBeNull();
      const summe = b!.teile.reduce((s, t) => s + t.breite, 0) + (b!.teile.length - 1) * MASSE.wandTragend;
      expect(Math.abs(summe - (L - 2 * W))).toBeLessThan(0.01);
    }
  });
  it('Haus 30 × 14 m: ein Treppenhaus, je Geschoss zwei Wohnungen, dazu höchstens eine Kleinwohnung; 60 m: mehr Treppenhäuser', () => {
    const p = bauprojekt(testVariante(30, 14, 4)) as Bauprojekt;
    expect(p.haeuser[0].typ).toBe('zweispaenner');
    expect(p.haeuser[0].grundrisse[0].kerne).toHaveLength(1);
    // 25. Dezember: über 122 m² HNF gibt eine Wohnung den Bereich vor dem Treppenhaus als eigene ab (teilen.ts).
    expect(p.haeuser[0].grundrisse.every(g => g.wohnungen.length === 2 || (g.wohnungen.length === 3 && g.wohnungen.filter(w => w.zimmer < 2).length === 1))).toBe(true);
    const lang = bauprojekt(testVariante(60, 14, 4)) as Bauprojekt;
    expect(lang.haeuser[0].grundrisse[0].kerne.length).toBeGreaterThanOrEqual(2);
  });
  // Bis zum 25. Dezember 8 m; seither plant die Studie auf kleinen Parzellen schmale Häuser ab 7.20 m (SCHMALHAUS, volumen.ts).
  it('ein Haus unter 7 m Tiefe ergibt keinen Grundriss, mit Grund; eines von 7.5 m schon', () => {
    expect('grund' in bauprojekt(testVariante(30, 7.5, 3))).toBe(false);
    const p = bauprojekt(testVariante(30, 6.9, 3));
    expect('grund' in p && p.grund).toMatch(/zu wenig tief/);
  });
  it('über 900 m² Geschossfläche zwei Treppenhäuser (VKF 16-15 Ziff. 2.4.2)', () => {
    const p = bauprojekt(testVariante(66, 14, 3)) as Bauprojekt;
    expect(p.haeuser[0].grundrisse[0].kerne.length).toBeGreaterThanOrEqual(2);
    expect(p.befunde.find(b => b.regel.startsWith('Zweites Treppenhaus'))!.ok).toBe(true);
  });
});

describe('Wohnungen und Räume (Schritt 2)', () => {
  // Das Muster allein, vor dem Teilen (teilen.ts): ein zu grosses Wohnen ist hier noch keines, das bleibt.
  const rot = (b: Befund) => b.hart && !b.ok && b.regel !== SAAL_REGEL;
  // Wie bauprojekt(): verletzt ein Plan eine harte Regel, wird es mit einem Zimmer weniger versucht.
  const pruefe = (lage: Lage, B: number, vk: number) => {
    let letzter: ReturnType<typeof pruefeEinmal> = 'nichts';
    for (let zm = 4; zm >= 0; zm--) {
      const r = pruefeEinmal(lage, B, vk, zm);
      if (typeof r !== 'string' && !r.befunde.some(rot)) return r;
      if (typeof r !== 'string' || typeof letzter === 'string') letzter = r;
    }
    return letzter;
  };
  const pruefeEinmal = (lage: Lage, B: number, vk: number, zm: number) => {
    const p = planeWohnung({ xE: 6, s: 1, B, vorKern: vk }, lage, zm);
    if ('grund' in p) return p.grund;
    const band = { x0: W, y0: lage.ya, x1: 100, y1: lage.yb };
    const loggien = p.raeume.filter(r => r.art === 'loggia').flatMap(r => r.teile);
    for (const r of p.raeume) fensterSetzen(r, band, loggien);
    const w: Wohnung = { nr: 'T', haus: 'Haus', geschoss: 'Erdgeschoss', zimmer: p.zimmer + 1.5, raeume: p.raeume, hnf: 0, nnf: 0, vf: 0, balkon: 0, ausrichtung: [], fluchtweg: 10 };
    return { p, befunde: befundeWohnung(w, s => (s === 'vorn' ? -Math.PI / 2 : s === 'hinten' ? Math.PI / 2 : 0)) };
  };
  it('jedes Muster besteht an seiner kleinsten und grössten Breite: alle harten Regeln eingehalten', () => {
    for (const [T, attika] of [[14, false], [15.8, false], [9.2, false], [10.5, false]] as const) for (const vk of [0, KERN_BREITE]) {
      const lage = regel({ T, muster: musterFuer(T - 2 * W, attika) });
      const gehen: number[] = [];
      for (let B = 3; B <= 14.001; B += 0.3) { const r = pruefe(lage, B, vk); if (typeof r !== 'string' && !r.befunde.some(rot)) gehen.push(B); }
      expect(gehen.length, `T ${T} vk ${vk}`).toBeGreaterThan(0);
      for (const B of [Math.min(...gehen), Math.max(...gehen)]) {
        const r = pruefe(lage, B, vk);
        if (typeof r === 'string') throw new Error(r);
        expect(r.befunde.filter(rot).map(b => `${b.regel}: ${b.ist}`).join(" | "), `T ${T}, B ${B.toFixed(2)}, vor Kern ${vk}`).toBe("");
      }
    }
  });
  it('an allen Prüffällen: kein Raum unter seinem Mindestmass, jeder Wohn- und Schlafraum an der Fassade mit Fenster', () => {
    for (const name of Object.keys(FAELLE) as (keyof typeof FAELLE)[]) for (const art of ['realistisch', 'maximal'] as const) {
      const p = projekt(name, art);
      for (const w of p.wohnungen) for (const r of w.raeume) {
        if (r.art === 'zimmer') expect(r.m2, `${name} ${w.nr}`).toBeGreaterThanOrEqual(10);
        if (r.art === 'zimmer' || r.art === 'wohnen') {
          expect(r.fassaden.length, `${name} ${w.nr} ${r.name}`).toBeGreaterThan(0);
          expect(r.fenster.reduce((s, f) => s + f.flaeche, 0)).toBeGreaterThanOrEqual(r.m2 / 10);
        }
        if (r.art === 'bad') { const t = r.teile[0]; expect(Math.max(t.x1 - t.x0, t.y1 - t.y0)).toBeGreaterThanOrEqual(2.5 - 1e-6); expect(Math.min(t.x1 - t.x0, t.y1 - t.y0)).toBeGreaterThanOrEqual(1.8 - 1e-6); }
        if (r.art === 'korridor') { const t = r.teile[0]; expect(Math.min(t.x1 - t.x0, t.y1 - t.y0)).toBeGreaterThanOrEqual(1.2 - 1e-6); }
        if (r.art === 'wohnen') expect(r.kueche ?? 0).toBeGreaterThanOrEqual((w.zimmer < 2 ? KUECHE_KLEIN : 6) - 1e-6);
      }
      expect(p.befunde.filter(b => b.hart && !b.ok)).toEqual([]);
    }
  });
  it('Gegenbeispiele: je Regel wird ein Verstoss rot', () => {
    const r = pruefeEinmal(regel({ T: 14 }), 8, 0, 4);
    if (typeof r === 'string') throw new Error(r);
    const w: Wohnung = { nr: 'X', haus: 'Haus', geschoss: 'EG', zimmer: r.p.zimmer + 1.5, raeume: r.p.raeume.map(x => ({ ...x })), hnf: 0, nnf: 0, vf: 0, balkon: 0, ausrichtung: [], fluchtweg: 10 };
    const nach = (f: (w: Wohnung) => void, s: (x: 'vorn' | 'hinten' | 'anfang' | 'ende') => number = x => (x === 'vorn' ? -Math.PI / 2 : Math.PI / 2)) => {
      const k: Wohnung = { ...w, raeume: w.raeume.map(x => ({ ...x, fenster: [...x.fenster] })) };
      f(k); return befundeWohnung(k, s);
    };
    const rot = (b: ReturnType<typeof befundeWohnung>, name: string) => b.find(x => x.regel === name)!.ok;
    expect(rot(nach(() => {}), 'Zimmer mindestens 10 m²')).toBe(true);
    expect(rot(nach(k => { const z = k.raeume.find(x => x.art === 'zimmer') as Raum; z.m2 = 9.5; }), 'Zimmer mindestens 10 m²')).toBe(false);
    expect(rot(nach(k => { const z = k.raeume.find(x => x.art === 'zimmer') as Raum; z.fenster = []; }), 'Fenster 1/10 der Bodenfläche')).toBe(false);
    expect(rot(nach(k => { (k.raeume.find(x => x.art === 'wohnen') as Raum).kueche = 5; }), 'Küche mindestens 6 m²')).toBe(false);
    expect(rot(nach(k => { k.fluchtweg = 36; }), 'Fluchtweg in der Wohnung')).toBe(false);
    // Dreht man das Haus, dass die Wohnseite nach Norden schaut, wird § 301 rot.
    expect(rot(nach(() => {}, x => (x === 'vorn' ? Math.PI / 2 : -Math.PI / 2)), 'Wohnräume nicht mehrheitlich nach Norden')).toBe(false);
    expect(rot(nach(k => { const b = k.raeume.find(x => x.art === 'bad') as Raum; b.teile = [{ ...b.teile[0], y1: b.teile[0].y0 + 1.6 }]; }), 'Bad 2.50 × 1.80 m')).toBe(false);
  });
});

describe('Flächen und Geometrie (Schritt 3 und 4)', () => {
  it('Flächenprobe: Räume plus Wände ergeben die Innenfläche (±0.5 %), die Räume überlappen nicht, die Wände sind dünn', () => {
    for (const name of Object.keys(FAELLE) as (keyof typeof FAELLE)[]) {
      const p = projekt(name);
      for (const h of p.haeuser) for (const g of h.grundrisse) {
        const raeume = [...g.kerne.flatMap(c => kernRaeume(c)), ...g.wohnungen.flatMap(w => w.raeume), ...g.frei];
        const summe = raeume.reduce((s, r) => s + r.m2, 0);
        for (const r of raeume) expect(Math.abs(Math.abs(ringMass(r.umriss)) - r.m2), `${name} ${g.kurz} ${r.name}: Umriss zerfallen`).toBeLessThan(0.05);
        const vereinigt = flaecheMass(vereint(...raeume.map(r => [[r.umriss]] as Flaeche)));
        expect(Math.abs(vereinigt - summe), `${name} ${g.kurz}: Räume überlappen`).toBeLessThan(0.05);
        const innen = flaecheMass(g.innen), waende = flaecheMass(g.waende);
        expect(Math.abs(summe + waende - innen) / innen, `${name} ${g.kurz}`).toBeLessThan(0.005);
        // Kein vergessener Raum: was zwischen den Räumen bleibt, ist im Mittel höchstens 0.30 m dick.
        const umfang = g.waende.flatMap(v => v).reduce((s, r) => s + r.reduce((u, q, i) => u + Math.hypot(r[(i + 1) % r.length][0] - q[0], r[(i + 1) % r.length][1] - q[1]), 0), 0);
        expect((2 * waende) / umfang, `${name} ${g.kurz}`).toBeLessThan(0.3);
      }
      const f = p.flaechen;
      expect(f.HNF + f.NNF + f.VF + f.FF + f.KF + f.AF).toBeCloseTo(f.GF, 6);
    }
  });
  it('jeder Raum liegt im Umriss seines Geschosses im Landesnetz (Treppenhaus im Attika: über den Rücksprung, und gesagt)', () => {
    for (const name of Object.keys(FAELLE) as (keyof typeof FAELLE)[]) {
      const p = projekt(name);
      for (const h of p.haeuser) {
        const { inLandesnetz } = achsen(h.koerper);
        for (const g of h.grundrisse) {
          const umriss: Flaeche = [[g.geschoss.umriss]];
          for (const w of g.wohnungen) for (const r of w.raeume) for (const t of r.teile) {
            const mitte = inLandesnetz([(t.x0 + t.x1) / 2, (t.y0 + t.y1) / 2]);
            expect(enthaelt(umriss, mitte), `${name} ${g.kurz} ${w.nr} ${r.name}`).toBe(true);
          }
          const ueber = g.kerne.some(c => !enthaelt(umriss, inLandesnetz([(c.rahmen.x0 + c.rahmen.x1) / 2, c.rahmen.y0 + 0.2])));
          if (ueber) expect(g.hinweise.join(' ')).toMatch(/als Aufbau von [\d.]+ m Breite [\d.]+ m vor dem Attika/);
        }
      }
    }
  });
  it('Fluchtweg höchstens 35 m, Treppenhaus mit Lift in jedem Geschoss am selben Ort, jede Wohnung am Treppenhaus', () => {
    for (const name of Object.keys(FAELLE) as (keyof typeof FAELLE)[]) {
      const p = projekt(name, 'maximal');
      for (const h of p.haeuser) {
        const lagen = h.grundrisse.map(g => JSON.stringify(g.kerne.map(c => c.rahmen)));
        expect(new Set(lagen).size).toBe(1);
        const anzahl = h.grundrisse.reduce((s, g) => s + g.wohnungen.length, 0);
        // Lift ab fünf Wohnungen (§ 239b PBG), darunter keiner. Keine allgemeine Ausnahme (Jury 19. Dezember): wo ein
        // Haus mit Lift unter fünf Wohnungen hat, steht es als eigener Fall unten, mit Begründung.
        for (const g of h.grundrisse) { expect(g.kerne.every(c => (anzahl >= 5 ? (c.lift?.m2 ?? 0) > 3 : c.lift === null)), `${name} ${anzahl} Wohnungen`).toBe(true); for (const w of g.wohnungen) expect(w.fluchtweg).toBeLessThanOrEqual(35); }
      }
    }
  });
  // Bis zum 24. Dezember 300 ms; seither sucht die Küche ihre Wand, und jeder Weg wird nachgelaufen. Gemessen am grössten
  // Haus (Neubrunnenstrasse, 24 Wohnungen) warm 270 ms, beim ersten Mal 440 ms, neben der Seite im Worker.
  // 25. Dezember: zu grosses Wohnen wird aufgeteilt (teilen.ts); jede Lage eines Zimmers läuft durch die Wege: kalt 1070 ms.
  it('rechnet je Haus unter 1500 ms', () => {
    for (const name of Object.keys(FAELLE) as (keyof typeof FAELLE)[]) {
      const f = fall(name); const v = variante(f.lage, f.recht, 'maximal');
      if ('grund' in v) continue;
      const t = performance.now(); bauprojekt(v, f.recht);
      expect((performance.now() - t) / v.koerper.length, name).toBeLessThan(1500);
    }
  });
});

describe('Prüffälle, festgehalten', () => {
  // Gemessen am 18. Dezember 2026, neu am 19. Dezember. Eine bessere Planung soll diese Zahlen heben; sinken sie, ist etwas kaputt.
  const erwartet: [keyof typeof FAELLE, number, number][] = [
    // 19. Dezember nach der Jury: Treppenhaus ohne Lift unter fünf Wohnungen (Bülach 115 → 197, Dietlikerstrasse 50
    // 243 → 317), Ankleide statt Zimmer über 4.60 m und WC ab 4.5 Zimmern (Neubrunnenstrasse 1617 → 1579).
    // 19. Dezember, zweite Jury: im Erdgeschoss ersetzt der Sitzplatz die Loggia, ihre Fläche gehört dem Wohnen
    // (Neubrunnenstrasse 1579 → 1610, Dietlikerstrasse 52 298 → 305, Maur 479 → 494).
    // 24. Dezember: jede Wohnung hat einen gezeichneten Aussenraum. Wo der Erdgeschossboden nicht auf dem Gelände liegt
    // (Neubrunnenstrasse talseitig 2.3 m darüber) und ohne Balkon, nimmt die Loggia Wohnfläche: 1610 → 1586, 317 → 312,
    // 305 → 298, 197 → 182.
    // 24. Dezember, Begehbarkeit: der Eingangsraum neben der Treppe nimmt im Erdgeschoss 5.7 m² je Treppenhaus, wovon ein
    // Teil zurückkommt (1586 → 1580, 494 → 491); das Entrée ab 3.5 Zimmern ist Verkehrsfläche, rund 2 m² je Wohnung
    // (312 → 306, 298 → 293). Bülach: die Haustür an der Stirnseite kostet nichts.
    // 25. Dezember: Wohnen über seinem Mass (bis 75 m² in 2.5 Zimmern, die Mitte über 6 m vom Fenster) gibt ein Zimmer oder in der
    // dunklen Mitte ein Reduit ab; das Reduit ist Nebennutzfläche: 1580 → 1521 (davon rund ein Drittel Entrées, die der Wohnung mit einem Zimmer mehr zustehen), 306 → 303, 182 → 179, 491 → 463, so viele Wohnungen wie vorher.
    // 25. Dezember, vierte Abnahme: geplant wird mit dem abgegrabenen Gelände, das gezeichnet wird. Vor dem Wohnen im Erdgeschoss
    // liegt es eben, ein Sitzplatz ersetzt die Loggia: 303 → 309, 293 → 301.
    // 25. Dezember, vierte Abnahme: mit 0.80 m Durchgang bis an die ganze Küche und ohne Sitzplatz vor dem Schlafzimmer liegen an der
    // Neubrunnenstrasse zwei Loggien mehr im Haus: 1521 → 1506; die übrigen bleiben.
    // 26. Dezember, sechste Abnahme: gehen nicht alle neuen Zimmer auf, probiert der Planer eines weniger; im Erdgeschoss 1506 → 1514.
    // 27. Dezember, das Recht am gezeichneten Haus (recht-am-haus.test.ts): ohne den Familienbonus, den der Mix nicht verdient, 1514 → 1356;
    // an der Dietlikerstrasse 7 m statt 5 m zum Haus nebenan (§§ 271 und 274 PBG), 309 → 230 und 301 → 228, eine Wohnung weniger.
    // 28. Dezember, Abgrabung nach der Bauordnung: Maur lässt bei 6 % Neigung 0.50 statt 1.00 m zu (Art. 36), der Boden steht 0.14 m höher, und eine Wohnung
    // im Erdgeschoss hat eine Loggia statt des Sitzplatzes: 463 → 455.
    ['neubrunnen', 20, 1356], ['dietliker50', 4, 230], ['dietliker52', 4, 228], ['buelach', 3, 179], ['maur', 6, 455],
  ];
  for (const [name, n, hnf] of erwartet) it(`${name}: ${n} Wohnungen, rund ${hnf} m² HNF`, () => {
    const p = projekt(name);
    expect(p.wohnungen).toHaveLength(n);
    expect(p.flaechen.HNF).toBeGreaterThan(hnf - 2);
    expect(p.flaechen.HNF).toBeLessThan(hnf + 2);
    expect(p.flaechen.HNF / p.flaechen.innen).toBeGreaterThan(0.4);
  });
  it('HALO Dietlikerstrasse 50 und 52: die Rechteckstudie bleibt unter den 1’895 bis 2’058 m² der Studienaufträge (gesagt, nicht verborgen)', () => {
    const real = projekt('dietliker50', 'realistisch', ['2056']), max = projekt('dietliker50', 'maximal', ['2056']);
    expect(real.flaechen.HNF).toBeGreaterThan(1000);
    expect(real.flaechen.HNF).toBeLessThan(1895);
    expect(max.flaechen.HNF).toBeLessThan(1895);
    expect(max.flaechen.HNF).toBeGreaterThan(real.flaechen.HNF);
  });
});

describe('Tiefgarage (Schritt 6)', () => {
  it('Felder 2.50 × 5.00 m an 6.50 m Fahrgasse: 16.5 m Tiefe sind zwei Reihen, 11.5 m eine', () => {
    expect(felder(25, 16.5)).toEqual({ plaetze: 20, reihen: 2 });
    expect(felder(25, 11.5)).toEqual({ plaetze: 10, reihen: 1 });
    expect(felder(25, 11)).toEqual({ plaetze: 0, reihen: 0 });
  });
  it('die Plätze passen in die Garage, jeder mit mindestens 25 m² samt Gasse; Abstellräume nach BBV I § 39', () => {
    // Mit gezeichnetem Keller und 12 m Strasse vor dem Grundstück: Zufahrt und Rampe sind geprüft (garage.ts). An der ganzen Front von
    // 70 m hätten alle Plätze oberirdisch Platz (seit der fünften Abnahme auch längs und zurückgesetzt).
    const v = testVariante(30, 14, 4), k = v.koerper[0], [r] = v.baufeld.grundstueck[0], e = k.geschosse[0];
    k.geschosse.unshift({ ...e, name: 'Untergeschoss mit Keller und Technik', art: 'unter', von: -3, bis: 0, anrechenbar: 0, nurNebenraeume: true });
    v.baufeld.grenze = [{ a: r[0], b: [r[0][0] + 12, r[0][1]], laenge: 12, art: 'strasse', nachbar: null, baulinie: false, abstand: 6, grund: '', herkunft: { art: 'annahme', quelle: '' } }];
    const p = bauprojekt(v) as Bauprojekt;
    const g = p.garage!;
    expect(g.unterirdisch).toBeGreaterThan(0);
    // Ohne Strasse keine Zufahrt, also keine Garage; ohne gezeichneten Keller kein Platz für Abstellräume.
    const ohne = (bauprojekt(testVariante(30, 14, 4)) as Bauprojekt).garage!;
    expect([ohne.plaetze, ohne.keller.gezeichnet, ohne.keller.platz]).toEqual([0, false, 0]);
    expect(ohne.satz).toContain('Plätze bleiben offen');
    expect(g.noetig).toBe(Math.ceil(p.wohnungen.length * 1.1));
    const m2 = Math.abs(ringMass(g.umriss));
    expect(g.unterirdisch * 25).toBeLessThanOrEqual(m2);
    expect(g.keller.m2).toBe(p.wohnungen.reduce((s, w) => s + (w.zimmer < 3 ? 5 : 8), 0));
    expect(g.keller.platz).toBeGreaterThanOrEqual(g.keller.m2);
    void alleRaeume;
  });
});

describe('Jury vom 18. Dezember: Befunde, je einer ein Test', () => {
  it('1. unter fünf Wohnungen kein Lift, das Treppenhaus 2.60 m breit; Bülach HNF/innen der Wohngeschosse ≥ 0.65', () => {
    const p = projekt('buelach');
    expect(p.wohnungen.length).toBeLessThan(5);
    for (const g of p.haeuser[0].grundrisse) for (const c of g.kerne) { expect(c.lift).toBeNull(); expect(c.rahmen.x1 - c.rahmen.x0).toBeCloseTo(2 * MASSE.laufBreite + MASSE.auge, 6); }
    // Ohne den Keller, den seit dem 24. Dezember jedes Haus hat.
    const innen = p.haeuser[0].grundrisse.filter(g => !g.geschoss.nurNebenraeume).reduce((s, g) => s + flaecheMass(g.innen), 0);
    expect(p.flaechen.HNF / innen).toBeGreaterThanOrEqual(0.65);
    expect(p.befunde.find(b => b.regel === 'Lift')!.ok).toBe(true);
    // Ab fünf Wohnungen wieder mit Lift.
    const n = projekt('neubrunnen');
    expect(n.haeuser[0].grundrisse.every(g => g.kerne.every(c => c.lift))).toBe(true);
  });
  it('2. Bad und Reduit nicht an der Fassade, Reduit klein, Wohnen/Essen/Küche mehr als 15 % zu klein ist hart', () => {
    for (const name of ['buelach', 'dietliker50'] as const) {
      const p = projekt(name);
      for (const w of p.wohnungen) for (const r of w.raeume) if (r.art === 'bad' || r.art === 'reduit') expect(r.fassaden, `${name} ${w.nr} ${r.name}`).toEqual([]);
    }
    const r = planeWohnung({ xE: 6, s: 1, B: 7.2, vorKern: 0 }, regel({ T: 14 }), 4);
    if ('grund' in r) throw new Error(r.grund);
    const w: Wohnung = { nr: 'X', haus: 'Haus', geschoss: 'EG', zimmer: r.zimmer + 1.5, raeume: r.raeume, hnf: 0, nnf: 0, vf: 0, balkon: 0, ausrichtung: [], fluchtweg: 10 };
    const wek = r.raeume.find(x => x.art === 'wohnen')!;
    const ost = (x: string) => (x === 'vorn' ? -Math.PI / 2 : Math.PI / 2);
    wek.m2 = 0.84 * 36;
    w.zimmer = 4.5;
    expect(befundeWohnung(w, ost).find(b => b.regel === 'Wohnen/Essen/Küche höchstens 15 % zu klein')!.ok).toBe(false);
    wek.m2 = 0.86 * 36;
    expect(befundeWohnung(w, ost).find(b => b.regel === 'Wohnen/Essen/Küche höchstens 15 % zu klein')!.ok).toBe(true);
  });
  it('3. tragende Wände übereinander: jede Wohnungsgrenze jedes Geschosses liegt auf einer Achse des Hauses (±0.30 m); Nasszellen geprüft', () => {
    for (const name of Object.keys(FAELLE) as (keyof typeof FAELLE)[]) {
      const p = projekt(name);
      for (const h of p.haeuser) for (const g of h.grundrisse) for (const w of g.wohnungen) {
        const xs = w.raeume.flatMap(r => r.teile.flatMap(t => [t.x0, t.x1]));
        const lo = Math.min(...xs), hi = Math.max(...xs);
        for (const x of [lo, hi]) expect(h.achsen.some(a => Math.abs(a - x) <= 0.3) || g.kerne.some(c => Math.abs(c.rahmen.x0 - x) <= 0.3 || Math.abs(c.rahmen.x1 - x) <= 0.3), `${name} ${w.nr} ${x.toFixed(2)}`).toBe(true);
      }
      expect(p.befunde.some(b => b.regel === 'Nasszelle über Nasszelle oder an der Steigzone')).toBe(true);
    }
    // Die Regelgeschosse sind gleich: dort liegt jede Nasszelle über der darunter. Das Erdgeschoss hat Eingang und Gärten und seit dem
    // 27. Dezember (kleineres Haus ohne Familienbonus) eine andere Teilung: darüber ist ein Bad versetzt, und der Befund sagt es.
    const n = projekt('neubrunnen'), versetzt = nasszellenVersetzt(n.haeuser);
    expect(versetzt.filter(s => !/Attika/.test(s))).toEqual(['A 1.OG-1 Bad']);
    expect(n.befunde.find(b => b.regel === 'Nasszelle über Nasszelle oder an der Steigzone')!.ok).toBe(false);
  });
  it('4. kein Zimmer über 4.90 m Breite ausser vor dem Treppenhaus; Zimmer vor dem Treppenhaus höchstens 16.5 m²; Loggia an der Wohnungstrennwand; Küche gezeichnet', () => {
    for (const name of Object.keys(FAELLE) as (keyof typeof FAELLE)[]) {
      const p = projekt(name);
      for (const h of p.haeuser) for (const g of h.grundrisse) for (const w of g.wohnungen) {
        const xs = w.raeume.flatMap(r => r.teile.flatMap(t => [t.x0, t.x1]));
        const lo = Math.min(...xs), hi = Math.max(...xs);
        const vorKern = (r: Raum) => g.kerne.some(c => r.teile[0].x0 >= c.rahmen.x0 - 0.01 && r.teile[0].x1 <= c.rahmen.x1 + 0.01);
        for (const r of w.raeume.filter(x => x.art === 'zimmer')) {
          if (vorKern(r)) expect(r.m2, `${name} ${w.nr}`).toBeLessThanOrEqual(16.5 + 1e-6);
          else expect(r.teile[0].x1 - r.teile[0].x0, `${name} ${w.nr}`).toBeLessThanOrEqual(MASSE.zimmerBreiteMax + 0.3 + 1e-6);
        }
        for (const l of w.raeume.filter(x => x.art === 'loggia')) {
          const t = l.teile[0];
          // Eine Ausnahme, namentlich: im kleineren Haus an der Neubrunnenstrasse (27. Dezember, ohne Familienbonus) hat das Wohnen der
          // Eckwohnung an keiner Trennwand Fassade. Die Loggia liegt dort an der Wand zum Zimmer, nicht mitten im Wohnen.
          const anWand = w.raeume.some(x => x.art === 'zimmer' && x.teile.some(z => Math.abs(z.x0 - t.x1) < 0.2 && z.y0 < t.y1 && z.y1 > t.y0));
          if (name === 'neubrunnen' && /^A [123]\.OG-1$/.test(w.nr)) expect(anWand, `${w.nr} Loggia an der Wand zum Zimmer`).toBe(true);
          else expect(Math.abs(t.x0 - lo) < 0.01 || Math.abs(t.x1 - hi) < 0.01, `${name} ${w.nr} Loggia an der Trennwand`).toBe(true);
        }
        expect(w.raeume.find(r => r.art === 'wohnen')!.kuecheZone, `${name} ${w.nr} Küche`).toBeTruthy();
      }
    }
  });
  it('5. ab 4.5 Zimmern Bad und separates WC (Neubrunnenstrasse); die Regel steht als Befund', () => {
    const p = projekt('neubrunnen');
    const gross = p.wohnungen.filter(w => w.zimmer >= 4.5);
    expect(gross.length).toBeGreaterThan(0);
    for (const w of gross) expect(w.raeume.some(r => r.art === 'dusche'), w.nr).toBe(true);
    expect(p.befunde.find(b => b.regel === 'Bad und separates WC ab 4.5 Zimmern')!.ok).toBe(true);
  });
  it('7. § 301 nach Fensterfläche: ein Nordraum mit kleinem Seitenfenster bleibt nördlich; Wohnen nur nach Norden ist rot', () => {
    const r = raum('zimmer', 'Zimmer', [{ x0: 0, y0: 0, x1: 4, y1: 4 }], 'HNF');
    r.fenster = [{ a: [0, 0], b: [3, 0], seite: 'hinten', flaeche: 6 }, { a: [0, 0], b: [0, 1], seite: 'anfang', flaeche: 2 }];
    const nordHinten = (s: string) => (s === 'hinten' ? Math.PI / 2 : s === 'vorn' ? -Math.PI / 2 : 0);
    expect(nordAnteil(r, nordHinten)).toBeCloseTo(0.75, 6);
    const pl = planeWohnung({ xE: 6, s: 1, B: 9, vorKern: 0 }, regel({ T: 14 }), 4);
    if ('grund' in pl) throw new Error(pl.grund);
    const band = { x0: W, y0: W, x1: 100, y1: 14 - W };
    const loggien = pl.raeume.filter(x => x.art === 'loggia').flatMap(x => x.teile);
    for (const x of pl.raeume) fensterSetzen(x, band, loggien);
    const w: Wohnung = { nr: 'X', haus: 'Haus', geschoss: 'EG', zimmer: pl.zimmer + 1.5, raeume: pl.raeume, hnf: 0, nnf: 0, vf: 0, balkon: 0, ausrichtung: [], fluchtweg: 10 };
    const wohnNord = (s: string) => (s === 'vorn' ? Math.PI / 2 : -Math.PI / 2);
    expect(befundeWohnung(w, wohnNord).find(b => b.regel === 'Wohnen/Essen/Küche nicht nur nach Norden')!.ok).toBe(false);
    expect(befundeWohnung(w, s => -wohnNord(s)).find(b => b.regel === 'Wohnen/Essen/Küche nicht nur nach Norden')!.ok).toBe(true);
  });
});
