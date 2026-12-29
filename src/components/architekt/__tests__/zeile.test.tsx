/**
 * Das gezeichnete Haus der Quartiererhaltungszonen ist das gerechnete (Befund 2 der Gegenprüfung vom 24. Dezember 2026,
 * Q22: gezeichnet waren 907 von 1'656 m², 11 m Lücke zum Nachbarn, Fenster in der Brandmauer, drei verschiedene Dächer,
 * 20 cm Steigung). Gemessen wird gegen die Variante und die Grenze selbst, nicht gegen die Angaben des Projekts.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { regelnAusZh } from '@/lib/machbarkeit-daten';
import { auftragRechnen, type Ergebnis } from '@/components/architekt/plan';
import { achseDurch, huellenDach } from '@/components/architekt/schnitt-daten';
import { ZeilenHaus } from '@/components/architekt/ZeilenHaus';
import { Lageplan } from '@/components/architekt/Lageplan';
import { abstandPunktStrecke, flaecheMass, gemeinsam, mitAbstand, ohne, type Punkt } from '@/lib/architekt/geometrie';
import { traufenUndGiebel } from '@/lib/architekt/huelle-q';
import { amRaum, insLand, type ZeilenErgebnis, type ZeilenProjekt } from '@/lib/architekt/projekt/zeile';
import { dachHoehe, zeilenAnsichten, zeilenBild, zeilenSchnittB } from '@/lib/architekt/projekt/zeile-bild';
import { drinnen, treppe, UEBLICH } from '@/lib/architekt/projekt/zeile-plan';
import type { Lage, Variante } from '@/lib/architekt/typen';
import { berichtModell } from '@/lib/bericht';
import { eingabeAusStudie } from '@/lib/bericht/eingabe';
import { Seiten } from '@/components/bericht/Seiten';
import { FAELLE_OHNE_ZIFFER } from '@/lib/architekt/__tests__/faelle';
// Die Bilder werden hier geprüft, auch solange die Weiche sie auf der Seite zurückhält (huelle-weiche.test.tsx).
vi.mock('@/lib/architekt/huelle-weiche', () => ({ HUELLE_GEPRUEFT: true, STADT_GEPRUEFT: true }));

type Fall = keyof typeof FAELLE_OHNE_ZIFFER;
/**
 * Die Zeichnung wird an Häusern zwischen Brandmauern geprüft. Seit der Gebäudeabstand zu den Häusern nebenan gerechnet ist
 * (stadt-gebaeudeabstand.test.ts), sind drei der vier Parzellen in Wirklichkeit freistehend oder schmaler. Darum hier mit
 * angenommenen Nachbarn: `an` steht auf der ganzen Parzelle bis an die Grenze, `weg` (Nummer im Register) fehlt.
 */
const NEBENAN: Partial<Record<Fall, { an?: string[]; weg?: number[] }>> = {
  q22: { weg: [12] }, q02: { weg: [3, 20, 14, 22] },
  q04: { an: ['N0404', 'N0408', 'N0407'], weg: [3, 13, 9, 12, 17] }, q03: { an: ['N0322'], weg: [26, 11] },
  q05: { an: ['N0514', 'N0513'], weg: [19] },
};
function mitNachbarn(lage: Lage, n: Fall): Lage {
  const { an = [], weg = [] } = NEBENAN[n] ?? {};
  return {
    ...lage,
    boden: [...lage.boden.filter(b => b.art !== 'gebaeude' || b.egid == null || !weg.includes(b.egid)), ...an.map((nr, i) => ({ art: 'gebaeude' as const, text: 'angenommen', egid: -1 - i, umriss: lage.nachbarn.find(x => x.nummer === nr)!.umriss }))],
    register: [...(lage.register ?? []), ...an.map((nr, i) => ({ egid: -1 - i, punkt: lage.nachbarn.find(x => x.nummer === nr)!.umriss[0][0][0], geschosse: 6 }))],
  };
}
const merk = new Map<Fall, Ergebnis>();
/** Dieselbe Parzelle mit den Häusern, die wirklich nebenan stehen. */
const merkWirklich = new Map<Fall, Ergebnis>();
function wirklich(n: Fall): Ergebnis {
  const da = merkWirklich.get(n);
  if (da) return da;
  const f = JSON.parse(readFileSync(join(__dirname, '../../../lib/architekt/__tests__/faelle', `${FAELLE_OHNE_ZIFFER[n]}.json`), 'utf8')) as { zone: Record<string, unknown>; lage: Lage };
  const e = auftragRechnen({ lage: f.lage, zone: regelnAusZh(f.zone), dazu: [] });
  merkWirklich.set(n, e);
  return e;
}
function rechnen(n: Fall): Ergebnis {
  if (!merk.has(n)) {
    const f = JSON.parse(readFileSync(join(__dirname, '../../../lib/architekt/__tests__/faelle', `${FAELLE_OHNE_ZIFFER[n]}.json`), 'utf8')) as { zone: Record<string, unknown>; lage: Lage };
    merk.set(n, auftragRechnen({ lage: mitNachbarn(f.lage, n), zone: regelnAusZh(f.zone), dazu: [] }));
  }
  return merk.get(n)!;
}
function haus(n: Fall): { v: Variante; p: ZeilenProjekt; e: Ergebnis } {
  const e = rechnen(n), i = e.studie!.varianten.findIndex(x => x.art === 'realistisch'), v = e.studie!.varianten[i], p = e.zeilen[i];
  if ('grund' in v) throw new Error(v.grund);
  if (!p || !('kerne' in p)) throw new Error(p && 'grund' in p ? p.grund : 'keine Zeile');
  return { v, p, e };
}
/** Q02 zwischen zwei angenommenen Brandmauern (Ecke mit zwei tiefen Flügeln) hat seit dem Treppenhaus an der Fassade keinen Plan: eigener Test unten. */
const GEZEICHNET = ['q22', 'q04', 'q03'] as const;

describe.each(GEZEICHNET)('%s: gezeichnet ist das gerechnete Haus', n => {
  it('dieselben Geschosse mit demselben Umriss, mindestens 85 % der gerechneten Hauptnutzfläche', () => {
    const { v, p, e } = haus(n), k = v.koerper[0];
    expect(p.geschosse.map(g => g.geschoss.name)).toEqual(k.geschosse.filter(g => !g.nurNebenraeume).map(g => g.name)); // Der Keller steht im Schnitt, nicht als Grundriss.
    p.geschosse.forEach((g, i) => g.aussen.forEach((q, j) => { const l = insLand(p, q), s = k.geschosse.filter(x => !x.nurNebenraeume)[i].umriss[j]; expect(Math.hypot(l[0] - s[0], l[1] - s[1])).toBeLessThan(1e-3); }));
    const hnf = p.geschosse.flatMap(g => g.raeume).filter(r => r.flaechenart === 'HNF').reduce((s, r) => s + r.m2, 0);
    expect(hnf).toBeCloseTo(p.hnf, 3);
    expect(hnf / v.hnf).toBeGreaterThanOrEqual(0.85);
    expect(hnf / v.hnf).toBeLessThan(1.05);
    // Aus Rechtecken entsteht daneben nichts mehr.
    expect(e.szenarien.every(x => x === null)).toBe(true);
    expect(e.projekte.every(x => 'grund' in x)).toBe(true);
  });

  it('Räume liegen im Umriss, überlappen nicht und füllen ihn', () => {
    const { p } = haus(n);
    for (const g of p.geschosse) {
      const rs = g.raeume.filter(r => r.art !== 'entree' && r.art !== 'treppe');
      const f = (r: Punkt[]) => flaecheMass([[r]]);
      for (const r of rs) expect(f(r.umriss) - flaecheMass(gemeinsam([[r.umriss]], [[g.innen]]))).toBeLessThan(0.05);
      for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) expect(flaecheMass(gemeinsam([[rs[i].umriss]], [[rs[j].umriss]]))).toBeLessThan(0.05);
      if (!g.galerie) expect(rs.reduce((s, r) => s + f(r.umriss), 0) / f(g.innen)).toBeGreaterThan(0.85);
    }
  });

  it('kein Fenster auf der Grenze zum Nachbarn, jeder Wohnraum mit einem Zehntel Fensterfläche', () => {
    const { v, p } = haus(n);
    const brand = v.baufeld.grenze.filter(g => g.art === 'nachbar' && g.abstand === 0);
    expect(brand.length).toBeGreaterThan(0);
    for (const g of p.geschosse) {
      for (const f of g.fenster) {
        const m = insLand(p, [(f.a[0] + f.b[0]) / 2, (f.a[1] + f.b[1]) / 2]), w = Math.atan2(f.b[1] - f.a[1], f.b[0] - f.a[0]) + p.richtung;
        expect(brand.some(b => abstandPunktStrecke(m, b.a, b.b) < 0.3 && Math.abs(Math.sin(w - Math.atan2(b.b[1] - b.a[1], b.b[0] - b.a[0]))) < 0.2)).toBe(false);
      }
      for (const r of g.raeume.filter(x => x.flaechenart === 'HNF')) expect(g.fenster.filter(f => f.whg === r.whg && amRaum(f, r)).reduce((s, f) => s + f.m2, 0)).toBeGreaterThanOrEqual(r.m2 / 10 - 0.05);
    }
    expect(p.befunde.filter(b => b.hart && !b.ok)).toEqual([]);
  });

  it('ein Dach: Ansichten, Axonometrie, Schnitt B–B und Schnitt A–A enden auf derselben Höhe', () => {
    const { v, p } = haus(n), k = v.koerper[0], oben = k.dach!.oben;
    for (const a of zeilenAnsichten(p)) {
      const b = zeilenBild(p, a.blick);
      const zs = b.flaechen.filter(f => f.art === 'dach').flatMap(f => f.punkte.map(q => -q[1]));
      expect(Math.max(...zs)).toBeCloseTo(oben, 3);
      expect(Math.min(...zs)).toBeCloseTo(k.dach!.traufe, 3);
    }
    // Ein spitzer First liegt zwischen zwei Messpunkten des Schnitts (alle 5 cm).
    const b = Math.max(...zeilenSchnittB(p).dach!.map(q => -q[1]));
    expect(b).toBeLessThanOrEqual(oben + 1e-6);
    expect(b).toBeGreaterThan(oben - 0.05);
    expect(Math.max(...huellenDach(achseDurch(k), k)!.aussen.map(q => q[1]))).toBeCloseTo(oben, 3);
    // Zwei Meter hinter der Mitte der längsten Traufe liegt das Dach zwei Meter höher (45°).
    const [a, c] = [...p.dach!.traufen].sort((x, y) => Math.hypot(y[1][0] - y[0][0], y[1][1] - y[0][1]) - Math.hypot(x[1][0] - x[0][0], x[1][1] - x[0][1]))[0], l = Math.hypot(c[0] - a[0], c[1] - a[1]);
    const q: Punkt = [(a[0] + c[0]) / 2 - ((c[1] - a[1]) / l) * 2, (a[1] + c[1]) / 2 + ((c[0] - a[0]) / l) * 2];
    expect(dachHoehe(p.dach!, q)).toBeCloseTo(p.dach!.traufe + 2, 2);
  });

  it('Treppe höchstens 17.5 cm steil, mindestens 28 cm Auftritt, und sie hat im Treppenhaus Platz', () => {
    const { p } = haus(n), gs = p.geschosse.filter(g => !g.galerie);
    for (const g of gs.slice(0, -1)) {
      const t = treppe(g.geschoss.bis - g.geschoss.von);
      expect(t.steigung).toBeLessThanOrEqual(0.175);
      expect(t.auftritt).toBeGreaterThanOrEqual(0.28);
      expect(t.steigungen * t.steigung).toBeCloseTo(g.geschoss.bis - g.geschoss.von, 6);
      for (const c of p.kerne) expect(c.lauf).toBeGreaterThanOrEqual(t.lauf - 1e-6);
    }
  });

  it('die Tafel zeigt Grundriss, Ansichten, zwei Axonometrien und den Schnitt B–B', () => {
    const { p } = haus(n), html = renderToStaticMarkup(<ZeilenHaus projekt={p} titel="Realistisch" />);
    expect(html).toContain('data-bild="zeilengrundriss"');
    expect(html).toContain('data-bild="zeilenschnitt"');
    expect(html.match(/data-bild="zeile"/g)!.length).toBe(zeilenAnsichten(p).length + 2);
    expect(html).not.toMatch(/NaN|undefined|Infinity/);
  });
});

describe('wo das Haus sich nicht zeichnen lässt, steht ein Satz', () => {
  const satz = (n: Fall, art: Variante['art']) => { const z = (rechnen(n).zeilen as (ZeilenErgebnis | null)[]).find(x => x?.variante === art); return z && 'grund' in z ? z.grund : null; };
  it('Hofgebäude: keine Zeichnung ohne es; die Ecke zwischen zwei Brandmauern (Q02) hat seit dem 25. Dezember 2026 einen Grundriss, der alle Regeln hält', () => {
    expect(satz('q22', 'maximal')).toMatch(/keine Grundrisse.*Hofgebäude.*Ein anderes Haus als das gerechnete zeichnet die Studie nicht/);
    const z = (rechnen('q02').zeilen as (ZeilenErgebnis | null)[]).find(x => x?.variante === 'realistisch');
    if (!z || 'grund' in z) throw new Error('kein Grundriss');
    expect(z.befunde.filter(b => b.hart && !b.ok)).toEqual([]);
    expect(z.hnf / z.hnfGerechnet).toBeGreaterThan(0.85);
  }, 180_000);
  it('mit den wirklichen Häusern nebenan: gezeichnet ohne Überlappung oder ein Satz, nie ein falscher Plan', () => {
    for (const n of ['q22', 'q02', 'q04', 'q03'] as const) {
      const e = wirklich(n), i = e.studie!.varianten.findIndex(x => x.art === 'realistisch'), p = e.zeilen[i];
      if (p && 'kerne' in p) expect(p.befunde.filter(b => b.hart && !b.ok)).toEqual([]);
      else expect(p && 'grund' in p && p.grund).toMatch(/Ein anderes Haus als das gerechnete zeichnet die Studie nicht/);
    }
  }, 900_000); // Rechnet vier Parzellen mit je drei Varianten; die übrigen Tests lesen das Ergebnis.
  it('Q10, Ecke im Bogen: der Satz spricht über die Studie, nicht über das Haus', () => {
    const e = wirklich('q10'), z = e.zeilen[e.studie!.varianten.findIndex(x => x.art === 'realistisch')];
    expect(z && 'grund' in z && z.grund).toMatch(/Die Studie findet dafür noch keinen Grundriss/);
  });
});

/**
 * Mit den Häusern, die wirklich nebenan stehen: die Umrisse rücken von der Grenze ab, und die Zeichnung folgt ihnen
 * (24. Dezember 2026: Q04 und Q05 hatten danach keinen Plan, Q03 zwei Reihen Zimmer übereinander, Q22 schwarze Blöcke).
 */
describe.each(['q22', 'q02', 'q04', 'q03', 'q05'] as const)('%s mit den bestehenden Nachbarhäusern', n => {
  const hol = () => { const e = wirklich(n), i = e.studie!.varianten.findIndex(x => x.art === 'realistisch'), v = e.studie!.varianten[i] as Variante, p = e.zeilen[i]; if (!p || !('kerne' in p)) throw new Error(p && 'grund' in p ? p.grund : 'keine Zeile'); return { v, p, e }; };
  const mass = (r: Punkt[]) => flaecheMass([[r]]);

  it('ist gezeichnet, in jedem Geschoss mit dem gerechneten Umriss und ohne harten Befund', () => {
    const { v, p } = hol();
    expect(p.befunde.filter(b => b.hart && !b.ok)).toEqual([]);
    p.geschosse.forEach((g, i) => g.aussen.forEach((q, j) => { const l = insLand(p, q), s = v.koerper[0].geschosse.filter(x => !x.nurNebenraeume)[i].umriss[j]; expect(Math.hypot(l[0] - s[0], l[1] - s[1])).toBeLessThan(1e-3); }));
  });
  it('Fenster nur, wo sie sein dürfen: lotrecht davor liegt keine Nachbargrenze näher als 3.5 m', () => {
    const { v, p } = hol(), grenzen = v.baufeld.grenze.filter(g => g.art === 'nachbar');
    for (const f of p.geschosse.flatMap(g => g.fenster.filter(x => !x.dach))) {
      const m = insLand(p, [(f.a[0] + f.b[0]) / 2, (f.a[1] + f.b[1]) / 2]), w = Math.atan2(f.b[1] - f.a[1], f.b[0] - f.a[0]) + p.richtung - Math.PI / 2, c = Math.cos(w), s = Math.sin(w);
      for (const g of grenzen) {
        // Schnitt des Strahls aus dem Fenster mit dem Grenzstück.
        const dx = g.b[0] - g.a[0], dy = g.b[1] - g.a[1], det = c * -dy + dx * s;
        if (Math.abs(det) < 1e-9) continue;
        const rx = g.a[0] - m[0], ry = g.a[1] - m[1], t = (rx * -dy + dx * ry) / det, u = (c * ry - s * rx) / det;
        if (t > -0.05 && u >= 0 && u <= 1) expect(t).toBeGreaterThan(3.44);
      }
    }
  });
  it('keine schwarzen Restflächen: was weder Raum noch Wand ist, ist kleiner als ein halber Quadratmeter', () => {
    const { p } = hol();
    for (const g of p.geschosse) {
      let rest: ReturnType<typeof ohne> = [[g.innen]];
      // Eine Loggia und ein Dacheinschnitt sind gezeichnete Aussenräume, keine Restflächen.
      for (const r of [...g.raeume, ...(g.nischen ?? [])]) rest = mitAbstand(ohne(rest, [[r.umriss]]), r.umriss.map((a, i) => ({ a, b: r.umriss[(i + 1) % r.umriss.length], abstand: 0.22 })));
      for (const v of rest) expect(mass(v[0]), `${g.kurz}`).toBeLessThan(0.5);
    }
  });
  it('jede Tür führt auf beiden Seiten in einen Raum, kein Raum ist ein Splitter', () => {
    const { p } = hol();
    for (const g of p.geschosse) {
      for (const t of g.tueren) {
        const l = Math.hypot(t.b[0] - t.a[0], t.b[1] - t.a[1]), k: Punkt = [-(t.b[1] - t.a[1]) / l, (t.b[0] - t.a[0]) / l], m: Punkt = [(t.a[0] + t.b[0]) / 2, (t.a[1] + t.b[1]) / 2];
        for (const x of [1, -1]) expect(g.raeume.some(r => drinnen(r.umriss, [m[0] + k[0] * x * (t.wand / 2 + 0.1), m[1] + k[1] * x * (t.wand / 2 + 0.1)])), `${g.kurz} Tür ${m.map(z => z.toFixed(1))}`).toBe(true);
      }
      for (const r of g.raeume.filter(x => x.whg != null && x.art !== 'entree')) expect(r.m2, `${g.kurz} ${r.name}`).toBeGreaterThan(1.2);
    }
  });
  it('das Dach hat an jeder Ecke seiner Flächen die gerechnete Höhe', () => {
    const { p } = hol(), b = zeilenBild(p, zeilenAnsichten(p)[0].blick);
    for (const f of b.flaechen.filter(x => x.art === 'dach')) for (const q of f.punkte) { expect(-q[1]).toBeGreaterThan(p.dach!.traufe - 0.01); expect(-q[1]).toBeLessThan(p.dach!.oben + 0.01); }
  });
});

describe('Nachbarhäuser, Wohnungsgrössen und Bestand', () => {
  const real = (n: Fall) => { const e = wirklich(n), i = e.studie!.varianten.findIndex(x => x.art === 'realistisch'); return { e, v: e.studie!.varianten[i] as Variante, p: e.zeilen[i] as ZeilenProjekt }; };
  it('Q04: Ansicht und Lageplan zeigen die Häuser nebenan mit dem gemessenen Abstand', () => {
    const { v, p, e } = real('q04');
    const masse = zeilenAnsichten(p).flatMap(a => zeilenBild(p, a.blick).masse);
    // Die Zahl kommt aus der gewählten Form; die beiden Häuser stehen knapp über den verlangten 7.0 m.
    const gemessen = (n: string) => v.nachbarhaeuser!.find(h => h.nachbar === n)!.gemessen;
    for (const n of ['N0404', 'N0408']) { expect(gemessen(n)).toBeGreaterThanOrEqual(7); expect(gemessen(n)).toBeLessThan(7.1); }
    expect(masse.map(m => `${m.nummer} ${m.text}`)).toEqual(expect.arrayContaining(['N0404', 'N0408'].map(n => `${n} ${gemessen(n).toFixed(2)} m`)));
    for (const h of v.nachbarhaeuser!) if (h.strecke) expect(Math.hypot(h.strecke[0][0] - h.strecke[1][0], h.strecke[0][1] - h.strecke[1][1])).toBeCloseTo(h.gemessen, 6);
    const html = renderToStaticMarkup(<Lageplan lage={e.studie!.lage} feld={v.baufeld} koerper={v.koerper} titel="x" abstaende={v.nachbarhaeuser!.filter(h => h.strecke).map(h => ({ text: `${h.gemessen.toFixed(2)} m`, strecke: h.strecke! }))} />);
    expect(html).toContain('data-teil="abstand"');
    expect(html).toContain(`${gemessen('N0404').toFixed(2)} m`);
    // Das Treppenhaus an der Fassade: eine Haustür und Fenster am Zwischenpodest.
    expect(p.geschosse[0].fenster.filter(f => f.tuer)).toHaveLength(1);
    // Bis zum 25. Dezember 2026 eine Wohnung je Geschoss, die oberste mit 187 m²; seit kein Wohnen über 50 m² gross sein soll, sind es zwei.
    expect(p.wohnungen.length).toBeGreaterThanOrEqual(p.geschosse.length - 1);
    for (const g of p.geschosse) for (const r of g.raeume) if (r.art === 'wohnen') expect(r.m2).toBeLessThanOrEqual(60);
  });
  it('Q22: mehr Wohnungen (20 statt 16), keine mehr als 45 % über der üblichen Grösse, unter dem First Galerie oder Estrich', () => {
    const { p } = real('q22');
    // 1'266 statt 1'331 m²: im Dachgeschoss lief ein Wohnen in eine Spitze unter 0.80 m Breite; der Zipfel ist jetzt Estrich und zählt nicht.
    expect(p.hnf).toBeGreaterThan(1250);
    expect(p.wohnungen.length).toBeGreaterThanOrEqual(20);
    for (const g of p.geschosse.filter(x => !x.galerie)) g.wohnungen.forEach((w, i) => { const wf = g.raeume.filter(r => r.whg === i && r.art !== 'treppe').reduce((s, r) => s + r.m2, 0); expect(wf / UEBLICH[Math.floor(w.zimmer)]).toBeLessThan(1.45); });
    // Bis zum 25. Dezember 2026 immer eine Galerie; seit neben jeder Treppe 0.80 m frei bleiben, findet sich hier keine Lage mehr: dann ist es
    // Estrich, ohne Fläche in der Hauptnutzfläche, und der Hinweis sagt es.
    const oben = p.geschosse.at(-1)!;
    if (!oben.raeume.some(r => r.name === 'Galerie')) { expect(oben.hnf).toBe(0); expect(oben.raeume.map(r => r.name)).toEqual(['Estrich']); expect(p.hinweise.join(' ')).toContain('als Estrich gezeichnet'); }
  });
  it('Q22: der Schnitt B–B zeigt das ganze Haus und keinen Mauerblock', () => {
    const { p } = real('q22'), s = zeilenSchnittB(p), xs = s.haus.flat().map(q => q[0]);
    expect(s.rahmen[0]).toBeLessThan(Math.min(...xs));
    expect(s.rahmen[2]).toBeGreaterThan(Math.max(...xs));
    for (const r of s.schwarz) { const b = Math.max(...r.map(q => q[0])) - Math.min(...r.map(q => q[0])), h = Math.max(...r.map(q => q[1])) - Math.min(...r.map(q => q[1])); expect(Math.min(b, h)).toBeLessThan(0.65); }
  });
  it('Q14: ohne Neubau heisst es nicht, der Bestand werde abgebrochen', () => {
    const e = wirklich('q14');
    expect(e.studie!.varianten.every(v => 'grund' in v)).toBe(true);
    const html = renderToStaticMarkup(<Lageplan lage={e.studie!.lage} feld={{ ...real('q04').v.baufeld, grundstueck: e.studie!.lage.parzelle.umriss }} koerper={[]} titel="x" />);
    expect(html).toContain('Bestand, bleibt');
    expect(html).not.toContain('würde abgebrochen');
  });
});

describe('Traufe und Giebel an der Strassenecke (Q02)', () => {
  it('die Brandmauern sind Giebel, die Hofseiten beider Flügel Traufen', () => {
    // Vorher trug die westliche Brandmauer eine Traufe und die Hofseite dieses Flügels einen Giebel: eine lotrechte Wand
    // bis zum First, über der Gebäudehöhe. Massgebend war das nächste, zwei Meter kurze Stück der Strassengrenze.
    const v = rechnen('q02').studie!.varianten.find(x => x.art === 'realistisch') as Variante, k = v.koerper[0];
    const ks = traufenUndGiebel(k.dach!.umriss, v.baufeld.grenze);
    const brand = v.baufeld.grenze.filter(g => g.art === 'nachbar' && g.abstand === 0);
    for (const x of ks) expect(x.giebel).toBe(brand.some(g => abstandPunktStrecke([(x.a[0] + x.b[0]) / 2, (x.a[1] + x.b[1]) / 2], g.a, g.b) < 0.1));
    expect(ks.filter(x => x.giebel)).toHaveLength(2);
    // Alles andere ist Traufe, wie viele Kanten die gefundene Form auch hat (bis zum 24. Dezember vier).
    expect(k.dach!.traufen).toHaveLength(ks.length - 2);
  });
});

describe('Aui-Bericht in der Quartiererhaltungszone', () => {
  it('jede Fassung entsteht ohne das alte Rechteck-Projekt und sagt, warum kein Plan darin steht', () => {
    const e = rechnen('q22');
    const f = JSON.parse(readFileSync(join(__dirname, '../../../lib/architekt/__tests__/faelle/zuerich-q22.json'), 'utf8')) as { zone: Record<string, unknown> };
    const { eingabe, luecken } = eingabeAusStudie({ studie: e.studie!, variante: null, zone: regelnAusZh(f.zone), reihen: null });
    const b = berichtModell({ studie: e.studie!, projekte: e.projekte, szenarien: e.szenarien, eingabe, luecken, kalkulation: null, datum: new Date('2026-12-24') });
    expect(b.projekt).toBeNull();
    expect(b.ohneProjekt).toMatch(/in der Studie gezeichnet/);
    for (const fassung of ['investoren', 'nachweise', 'verkauf'] as const) {
      const html = renderToStaticMarkup(<Seiten b={b} ort="Zürich" fassung={fassung} />);
      expect(html).toContain('aui-blatt');
      expect(html).not.toMatch(/NaN|undefined/);
    }
  });
});
