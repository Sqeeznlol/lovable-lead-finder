/**
 * Abnahme der Stadt Zürich, zweite Runde (25. Dezember 2026): Räume, in die man nicht kommt, ein Hofgebäude ohne Strasse, «angebaut»
 * ohne Berührung, ein Dachfenster in der Dachterrasse, die Höhe ab dem falschen Boden und ein Nachbarhaus, das niemand nannte.
 *
 * Gemessen wird am fertigen Ergebnis mit eigenen Rechnungen: ein Raster aus Punkten statt der Prüfung des Planers, das Gelände aus dem
 * Raster des Bundes, die Häuser aus der Vermessung.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { auftragRechnen, type Ergebnis } from '@/components/architekt/plan';
import { regelnAusZh } from '@/lib/machbarkeit-daten';
import { hoeheIm } from '@/lib/architekt/gelaende-raster';
import { entwurfsgrundlage } from '@/lib/architekt/grundlage';
import { abstandPunktStrecke, flaecheMass, gemeinsam, type Punkt } from '@/lib/architekt/geometrie';
import { axoTitel, dachHoehe, schraegblick, zeilenAnsichten, zeilenBild, zeilenSchnittB } from '@/lib/architekt/projekt/zeile-bild';
import { gangPruefen, raumBegehen, spaltFlaeche } from '@/lib/architekt/projekt/zeile-gang';
import type { ZeilenProjekt, ZGeschoss } from '@/lib/architekt/projekt/zeile';
import { pruefliste } from '@/lib/architekt/pruefliste';
import { kernzoneLesen } from '@/lib/architekt/schutz';
import type { Lage, Variante } from '@/lib/architekt/typen';
import { FAELLE_ABNAHME } from './faelle';

type Fall = keyof typeof FAELLE_ABNAHME;
type Art = 'realistisch' | 'maximal' | 'zustimmung';
const laden = (n: Fall) => JSON.parse(readFileSync(join(__dirname, 'faelle', `${FAELLE_ABNAHME[n]}.json`), 'utf8')) as { zone: Record<string, unknown>; lage: Lage };
const merk = new Map<string, Ergebnis>();
function ergebnis(n: Fall, art: Art = 'realistisch') {
  const k = `${n}|${art}`;
  if (!merk.has(k)) { const f = laden(n); merk.set(k, auftragRechnen({ lage: f.lage, zone: regelnAusZh(f.zone), dazu: [], nur: art })); }
  const e = merk.get(k)!, i = e.studie!.varianten.findIndex(x => x.art === art), v = e.studie!.varianten[i];
  if ('grund' in v) throw new Error(v.grund);
  return { v: v as Variante, z: e.zeilen[i], liste: pruefliste({ recht: e.studie!.recht, variante: v as Variante, projekt: null }) };
}
function projekt(n: Fall, art: Art = 'realistisch'): ZeilenProjekt { const { z } = ergebnis(n, art); if (!z || !('kerne' in z)) throw new Error(z && 'grund' in z ? z.grund : 'kein Projekt'); return z; }
const drin = (r: Punkt[], p: Punkt) => { let d = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < ((r[j][0] - r[i][0]) * (p[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) d = !d; return d; };
const mitte = (r: Punkt[]): Punkt => [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length];
const punkt = (liste: ReturnType<typeof pruefliste>, titel: string) => liste.find(p => p.titel === titel)!;

/**
 * Eigene Messung: Punkte alle 10 cm, die mindestens 0.35 m von jeder Wand und Treppe weg sind (0.80 m Breite weniger ein halbes Feld je
 * Seite), zu Stücken verbunden. Zurück kommt je Raum die Zahl der Stücke ab 40 Punkten und die Türen ohne Boden davor.
 */
function laufen(g: ZGeschoss): string[] {
  const out: string[] = [], S = 0.1, treppen = g.raeume.filter(r => r.art === 'treppe').map(r => r.umriss);
  for (const r of g.raeume) {
    if (!['wohnen', 'zimmer', 'diele', 'bad'].includes(r.art)) continue;
    const tr = treppen.filter(t => drin(r.umriss, mitte(t))), xs = r.umriss.map(p => p[0]), ys = r.umriss.map(p => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), ok = new Map<string, number>();
    const rand = (p: Punkt, u: Punkt[]) => Math.min(...u.map((a, i) => abstandPunktStrecke(p, a, u[(i + 1) % u.length])));
    for (let i = 0; x0 + i * S < Math.max(...xs); i++) for (let j = 0; y0 + j * S < Math.max(...ys); j++) { const p: Punkt = [x0 + i * S, y0 + j * S]; if (drin(r.umriss, p) && !tr.some(t => drin(t, p)) && [r.umriss, ...tr].every(u => rand(p, u) >= 0.35)) ok.set(`${i},${j}`, 0); }
    let nr = 0; const zahl: number[] = [];
    for (const k of ok.keys()) { if (ok.get(k)) continue; const offen = [k]; ok.set(k, ++nr); let z = 0; while (offen.length) { const [a, b] = offen.pop()!.split(',').map(Number); z++; for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const q = `${a + dx},${b + dy}`; if (ok.get(q) === 0) { ok.set(q, nr); offen.push(q); } } } zahl.push(z); }
    if (zahl.filter(z => z >= 40).length > 1) out.push(`${g.kurz} ${r.name}: ${zahl.join(' und ')} Punkte`);
    const haupt = zahl.indexOf(Math.max(...zahl)) + 1;
    for (const t of g.tueren) {
      const l = Math.hypot(t.b[0] - t.a[0], t.b[1] - t.a[1]), n: Punkt = [-(t.b[1] - t.a[1]) / l, (t.b[0] - t.a[0]) / l], m = mitte([t.a, t.b]);
      for (const s of [1, -1]) { const v: Punkt = [m[0] + n[0] * s * (t.wand / 2 + 0.45), m[1] + n[1] * s * (t.wand / 2 + 0.45)]; if (!drin(r.umriss, [m[0] + n[0] * s * (t.wand / 2 + 0.05), m[1] + n[1] * s * (t.wand / 2 + 0.05)])) continue;
        const i = Math.round((v[0] - x0) / S), j = Math.round((v[1] - y0) / S), da = [-2, -1, 0, 1, 2].some(q => [-2, -1, 0, 1, 2].some(w => ok.get(`${i + q},${j + w}`) === haupt && Math.hypot(x0 + (i + q) * S - v[0], y0 + (j + w) * S - v[1]) < 0.28));
        if (!da) out.push(`${g.kurz} ${r.name}: Tür ins Leere`); }
    }
  }
  return out;
}

describe('Begehbar: 0.80 m in jedem Raum', () => {
  it('ein Raum mit einem Hals von 0.5 m sind zwei, einer mit 1.0 m ist einer', () => {
    const hals = (b: number): Punkt[] => [[0, 0], [4, 0], [4, 1], [6, 1], [6, 0], [10, 0], [10, 3], [6, 3], [6, 1 + b], [4, 1 + b], [4, 3], [0, 3]];
    expect(raumBegehen(hals(0.5), [], []).stuecke).toHaveLength(2);
    expect(raumBegehen(hals(1.0), [], []).stuecke).toHaveLength(1);
    // Die Fläche der Stücke stimmt auf einen halben Quadratmeter: 12 m² je Seite.
    for (const m of raumBegehen(hals(0.5), [], []).stuecke) expect(Math.abs(m - 12)).toBeLessThan(0.5);
  });
  it('ein Spalt von 0.4 × 3 m zählt nicht als Wohnfläche, die Ecken eines Rechtecks schon', () => {
    expect(spaltFlaeche([[0, 0], [5, 0], [5, 4], [3.4, 4], [3.4, 7], [3, 7], [3, 4], [0, 4]])).toBeGreaterThan(1.0);
    expect(spaltFlaeche([[0, 0], [5, 0], [5, 4], [0, 4]])).toBe(0);
  });
  it('eine Tür in einer Nische von 0.5 m neben dem Dacheinschnitt ist verstellt (Q07)', () => {
    const r: Punkt[] = [[0, 0], [6, 0], [6, 4], [0.5, 4], [0.5, 6], [0, 6]], tuer = { a: [-0.06, 5.0] as Punkt, b: [-0.06, 5.8] as Punkt, auf: 1 as const, wand: 0.12 };
    const s = gangPruefen({ kurz: '1. DG', raeume: [{ art: 'wohnen', name: 'Wohnen', umriss: r, m2: 25, flaechenart: 'HNF', whg: 0 }], tueren: [tuer], fenster: [], balkone: [] }, 0.4);
    expect(s.join()).toContain('Tür nicht mit 0.80 m erreichbar');
  });
  for (const n of ['q19', 'q07'] as const) it(`an ${n.toUpperCase()} kommt man in jeden Teil jedes Raums, nachgelaufen mit eigenem Raster`, () => {
    const p = projekt(n);
    expect(p.geschosse.flatMap(laufen), n).toEqual([]);
    expect(p.befunde.find(b => b.regel === 'Durchgang 0.80 m in jedem Raum')?.ok, n).toBe(true);
    // Keine Fläche im Spalt steht in der Hauptnutzfläche.
    for (const g of p.geschosse) for (const r of g.raeume.filter(x => x.flaechenart === 'HNF')) expect(r.m2 + spaltFlaeche(r.umriss)).toBeLessThan(flaecheMass([[r.umriss]]) + 0.05);
    // Q07 ist eines der grössten Häuser: 37 s Rechenzeit auf einem freien Kern.
  }, 240_000);
  it('kein Wohnen über 50 m²; wo Fenster vor einer fremden Mauer wegfallen, höchstens 60 (Q19)', () => {
    // An Q19 hat eine Fassade seit dem 25. Dezember keine Fenster mehr (zeile-sicht.ts): die Fläche dahinter gibt kein eigenes Zimmer.
    for (const [n, m2] of [['q19', 60], ['q07', 50.5], ['q13', 50.5]] as const) for (const g of projekt(n).geschosse) for (const r of g.raeume) if (r.art === 'wohnen') expect(r.m2, `${n} ${g.kurz}`).toBeLessThanOrEqual(m2);
  });
});

describe('Hofgebäude ohne eigene Strassenfront (Q01)', () => {
  it('der Zugang ist offen, mit Fläche und Wortlaut unter «Mit dem Bauamt klären», nie ein Haken', () => {
    const { v, liste } = ergebnis('q01');
    expect(v.koerper.every(k => k.hofgebaeude)).toBe(true);
    expect(v.zugangOffen!.m2).toBeCloseTo(v.innen, 0);
    expect(v.zugangOffen!.strasse!).toBeGreaterThan(5);
    const k = v.klaeren!.find(x => /Zugang/.test(x.titel))!;
    expect(k.artikel).toContain('§§ 236 und 237 PBG');
    expect(k.satz).toContain('«Genügende Zugänglichkeit');
    expect(k.m2).toBeCloseTo(v.innen, 0);
    expect(punkt(liste, 'Zugang').stand).toBe('offen');
    expect(punkt(liste, 'Grenzabstand').stand).toBe('offen');
  });
  it('keine Ansicht heisst «Strasse», und um das Flachdach ohne Zugang steht kein Geländer', () => {
    const p = projekt('q01');
    for (const t of [...zeilenAnsichten(p).map(a => a.titel), axoTitel(p, 'strasse'), axoTitel(p, 'hof')]) expect(t).not.toMatch(/Strasse|Hof/);
    const oben = -p.geschosse.at(-1)!.geschoss.bis;
    for (const { blick } of zeilenAnsichten(p)) for (const f of zeilenBild(p, blick).flaechen) if (f.art === 'gelaender') expect(Math.min(...f.punkte.map(q => q[1]))).toBeGreaterThan(oben - 0.01);
    expect(zeilenBild(p, schraegblick(p, 'hof')).flaechen.length).toBeGreaterThan(5);
  });
});

describe('Nachbarn, wie sie dastehen', () => {
  it('Q12 steht 1.88 m neben dem Haus auf N1213: nicht «angebaut», und der Grenzabstand bleibt offen', () => {
    const { v, liste } = ergebnis('q12'), h = v.nachbarhaeuser!.filter(x => x.nachbar === 'N1213'), g = punkt(liste, 'Grenzabstand');
    expect(h.some(x => x.gemessen > 1.5 && x.gemessen < 2.2)).toBe(true);
    for (const x of v.nachbarhaeuser!) if (x.angebaut) expect(x.gemessen, String(x.nachbar)).toBeLessThan(0.6);
    expect(g.wert).not.toMatch(/angebaut an das Haus auf[^;]*N1213/);
    expect(g.stand).toBe('offen');
  });
  it('Q21: das Haus auf N2109 jenseits der Gasse steht in den Abständen und im Satz zum Brandschutz', () => {
    const { v, liste } = ergebnis('q21'), lage = laden('q21').lage;
    const haus = lage.boden.find(b => b.art === 'gebaeude' && b.egid === 1)!, eg = v.koerper[0].geschosse.find(g => g.art === 'voll')!.umriss;
    // Eigene Messung an den Ecken beider Umrisse.
    const r = haus.umriss[0][0], d = Math.min(...r.map(p => Math.min(...eg.map((a, i) => abstandPunktStrecke(p, a, eg[(i + 1) % eg.length])))), ...eg.map(p => Math.min(...r.map((a, i) => abstandPunktStrecke(p, a, r[(i + 1) % r.length])))));
    const h = v.nachbarhaeuser!.find(x => x.nachbar === 'N2109')!;
    expect(h.gemessen).toBeCloseTo(d, 1);
    expect(h.strasse).toBe('ohne');
    expect(punkt(liste, 'Grenzabstand').wert).toContain('N2109 jenseits der Strasse');
    expect(punkt(liste, 'Grenzabstand').stand).toBe('offen');
    expect(v.klaeren!.find(k => k.titel === 'Brandschutzabstand')!.satz).toContain('N2109');
  });
});

describe('Dach und Fassade', () => {
  it('kein Dachfenster liegt im Dacheinschnitt (Q07, Q08)', () => {
    let einschnitte = 0;
    for (const n of ['q07', 'q08'] as const) for (const g of projekt(n).geschosse) for (const x of g.nischen ?? []) {
      if (x.art !== 'einschnitt') continue;
      einschnitte++;
      for (const f of g.fenster.filter(q => q.dach)) {
        const l = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]), e: Punkt = [-(f.b[1] - f.a[1]) / l / 2, (f.b[0] - f.a[0]) / l / 2], kasten: Punkt[] = [[f.a[0] - e[0], f.a[1] - e[1]], [f.b[0] - e[0], f.b[1] - e[1]], [f.b[0] + e[0], f.b[1] + e[1]], [f.a[0] + e[0], f.a[1] + e[1]]];
        expect(flaecheMass(gemeinsam([[x.umriss]], [[kasten]])), `${n} ${g.kurz}`).toBeLessThan(0.03);
      }
    }
    expect(einschnitte).toBeGreaterThan(1);
  });
  it('jedes Fenster liegt ganz in seiner Fassade, keines halb um die Hausecke (Q23, «Maximal»)', () => {
    for (const p of [projekt('q23', 'maximal'), projekt('q19')]) for (const g of p.geschosse) if (!g.geschoss.unterDach) for (const f of g.fenster) if (!f.innen && !f.dach)
      for (const q of [f.a, f.b]) expect(Math.min(...g.aussen.map((a, i) => abstandPunktStrecke(q, a, g.aussen[(i + 1) % g.aussen.length]))), g.kurz).toBeLessThan(0.04);
  });
  it('jedes Haus hat einen Keller, auch in der Ebene; er zählt nicht zur Fläche', () => {
    for (const [n, art] of [['q19', 'realistisch'], ['q01', 'realistisch'], ['q08', 'maximal']] as [Fall, Art][]) {
      const { v } = ergebnis(n, art);
      for (const k of v.koerper) expect(k.geschosse.some(g => g.nurNebenraeume && g.anrechenbar === 0), n).toBe(true);
      expect(v.innen).toBeCloseTo(v.koerper.flatMap(k => k.geschosse).filter(g => !g.nurNebenraeume).reduce((t, g) => t + g.innen, 0), 1);
    }
  });
});

describe('Höhe ab dem tiefsten gewachsenen Boden (§ 280 Abs. 1 PBG in der Fassung bis 2017)', () => {
  it('die Prüfliste nennt die am Gelände gemessene Höhe, und kein Haus ist zu hoch, auch das Hofgebäude nicht', () => {
    for (const [n, art, zone] of [['q13', 'realistisch', 14.7], ['q19', 'realistisch', null], ['q08', 'maximal', 18]] as [Fall, Art, number | null][]) {
      const { v, liste } = ergebnis(n, art), ras = laden(n).lage.gelaendeRaster!;
      for (const k of v.koerper) {
        const eg = k.geschosse.find(g => g.art === 'voll')!.umriss, z = eg.flatMap((a, i) => { const b = eg[(i + 1) % eg.length]; return Array.from({ length: 60 }, (_, j) => hoeheIm(ras, [a[0] + ((b[0] - a[0]) * j) / 60, a[1] + ((b[1] - a[1]) * j) / 60])!); });
        const hoch = k.hoehe + Math.max(0, k.kote! - Math.min(...z));
        expect(k.hoehe + k.unterBoden!, n).toBeCloseTo(hoch, 1);
        if (k.hofgebaeude) expect(hoch, `${n} Hofgebäude`).toBeLessThanOrEqual(7.01); else if (zone) expect(hoch, n).toBeLessThanOrEqual(zone + 0.01);
      }
      if (n === 'q13') { const wert = Number(/^([\d.]+) von/.exec(punkt(liste, 'Höhe').wert)![1]); expect(wert).toBeGreaterThan(14); expect(wert).toBeCloseTo(v.koerper[0].hoehe + v.koerper[0].unterBoden!, 1); }
    }
  });
});

describe('Fällt ein Dienst aus', () => {
  it('steht der Ausfall da, nicht «kein Haus» und nicht «unbebaut»', () => {
    const f = laden('q19'), e = auftragRechnen({ lage: { ...f.lage, boden: [] }, zone: regelnAusZh(f.zone), dazu: [], nur: 'realistisch' }).studie!;
    expect(e.varianten[0]).toMatchObject({ ausfall: expect.stringContaining('Bodenbedeckung') });
    const g = entwurfsgrundlage({ lage: e.lage, recht: e.recht, ort: null, kern: kernzoneLesen(e.recht, e.lage) });
    expect(g.schritte[0].satz).not.toContain('unbebaut');
    const l = auftragRechnen({ lage: { ...f.lage, luecken: ['Baulinien des Kantons liessen sich nicht laden: sie sind nicht eingerechnet.'] }, zone: regelnAusZh(f.zone), dazu: [], nur: 'realistisch' }).studie!;
    expect(l.varianten[0]).toMatchObject({ ausfall: expect.stringContaining('Baulinien') });
  });
});

describe('Rechenzeit', () => {
  it('sind «Realistisch» und «Maximal» dasselbe Haus, wird der Grundriss einmal gesucht (Q24)', () => {
    const f = laden('q24'), e = auftragRechnen({ lage: f.lage, zone: regelnAusZh(f.zone), dazu: [] }), [a, b] = e.zeilen;
    if (!a || !b || 'grund' in a || 'grund' in b) throw new Error('kein Projekt');
    expect([a.variante, b.variante]).toEqual(['realistisch', 'maximal']);
    expect(b.geschosse).toBe(a.geschosse);
  });
});

describe('Schnitt B–B unter dem Dach (26. Dezember 2026)', () => {
  it('jede Hausseite steht vom Boden bis unter das Dach, und wo die Linie in einer Wand läuft, ist eine Wand gezeichnet (Q23 «Maximal», Q19, Q07)', () => {
    let hoch = 0;
    for (const p of [projekt('q23', 'maximal'), projekt('q19'), projekt('q07')]) {
      const s = zeilenSchnittB(p), dach = p.dach!, xs = s.dach!.map(q => q[0]), ua = Math.min(...xs), ub = Math.max(...xs), alle = [...s.schwarz, ...s.schraeg, ...s.stufen, s.dach!];
      const [a, b] = s.linie, l = Math.hypot(b[0] - a[0], b[1] - a[1]), t0 = s.rahmen[0] + 5 - 1.2, an = (x: number): Punkt => [a[0] + ((b[0] - a[0]) * (x - t0)) / l, a[1] + ((b[1] - a[1]) * (x - t0)) / l];
      const unten = (x: number) => dachHoehe(dach, an(x)) - dach.dicke * Math.SQRT2, da = (x: number, z: number) => alle.some(r => drin(r, [x, -z])), oben = p.geschosse.filter(g => g.geschoss.unterDach);
      for (const x of [ua + 0.1, ub - 0.1]) for (let z = oben[0].geschoss.von + 0.02; z < unten(x) - 0.02; z += 0.05) { hoch = Math.max(hoch, z - oben[0].geschoss.von); expect(da(x, z), `${x.toFixed(2)} / ${z.toFixed(2)}`).toBe(true); }
      // Ausserhalb jedes Raums und jedes Einschnitts ist der Grundriss schwarz: auf 1 m Höhe also auch der Schnitt, wo das Dach hoch genug ist.
      for (const g of oben) for (let x = ua + 0.42; x < ub - 0.42; x += 0.1) {
        if (unten(x) < g.geschoss.von + 1.55 || g.raeume.some(r => drin(r.umriss, an(x))) || (g.nischen ?? []).some(n => drin(n.umriss, an(x)))) continue;
        expect([-0.03, 0, 0.03].some(e => da(x + e, g.geschoss.von + 1)), `${g.kurz} bei ${x.toFixed(2)}`).toBe(true);
      }
    }
    expect(hoch).toBeGreaterThan(0.8);
  });
});
