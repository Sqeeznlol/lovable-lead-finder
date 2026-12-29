/**
 * Achte unabhängige Abnahme (27. Dezember 2026, Stand 821caa9: mit offener Weiche Nein, sehr knapp). Je Befund ein Test, der dort rot ist: ein Graben vor einer Haustür,
 * den es nicht gibt, ein Schlitz zwischen zwei Stützmauern, ein Schnitt A–A in der Wand des anderen Flügels, ein Planset ohne Aussentreppen, eine gesperrte Variante
 * im Bericht ohne ihren Grund, ein Zugang auf der falschen Seite, eine Mauer dicht vor raumhohem Glas und ein Wohnen, das jenseits des Korridors weiterzählte.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { auftragRechnen, type Ergebnis } from '@/components/architekt/plan';
import { planset } from '@/components/architekt/planset';
import { AnsichtBild } from '@/components/architekt/Varianten';
import { Seiten } from '@/components/bericht/Seiten';
import { aussenPruefen } from '@/lib/architekt/aussenpruefung';
import { mauernInAnsicht } from '@/lib/architekt/bildpruefung';
import { fall, ohneHauptseite } from '@/lib/architekt/__tests__/faelle';
import { freigabe } from '@/lib/architekt/freigabe';
import type { Punkt } from '@/lib/architekt/geometrie';
import { achsen, bauprojekt } from '@/lib/architekt/projekt';
import { ansicht, ansichtenVon, fassadeLage, profilBei, type Ansicht } from '@/lib/architekt/projekt/ansicht';
import { gelaendeGestalten } from '@/lib/architekt/projekt/gelaende-neu';
import { himmelsrichtung, type Ort } from '@/lib/architekt/projekt/ort';
import { raum } from '@/lib/architekt/projekt/raum';
import * as Raum from '@/lib/architekt/projekt/raum';
import { mauernVon } from '@/lib/architekt/projekt/stuetzmauer';
import type { Bauprojekt, Haus } from '@/lib/architekt/projekt/typen';
import type { Baukoerper, Stuetzmauer, Variante } from '@/lib/architekt/typen';
import { variante } from '@/lib/architekt/volumen';
import { WANDAUFBAUTEN } from '@/lib/architekt/projekt/wand';
import { berichtModell } from '@/lib/bericht';
import { eingabeAusStudie } from '@/lib/bericht/eingabe';
import { regelnAusZh } from '@/lib/machbarkeit-daten';

vi.mock('@/lib/architekt/huelle-weiche', () => ({ HUELLE_GEPRUEFT: true, STADT_GEPRUEFT: true }));

const horgenFall = () => { const f = JSON.parse(readFileSync(join(__dirname, '../../../lib/architekt/__tests__/faelle/horgen-rainweg-3.json'), 'utf8')); return { ...f, zone: regelnAusZh(f.zone) }; };
let merk: Ergebnis | null = null;
const horgen = (): Ergebnis => { const f = horgenFall(); return (merk ??= auftragRechnen({ lage: f.lage, zone: f.zone, dazu: [] }) as Ergebnis); };
const varianten = (e: Ergebnis): { p: Bauprojekt; v: Variante; name: string }[] => e.szenarien.flatMap((s, i) => (s?.szenarien ?? []).flatMap(x => x.fassaden.slice(0, 1).map(f => ({ p: f.projekt, v: f.variante, name: `${e.studie!.varianten[i].art} ${x.id}` }))));
/** Der Winkel vom Tägernhügel, eben gestellt; `schieben`: der zweite Flügel so weit entlang des ersten verschoben, Meter. */
function winkel(schieben = 0): { p: Bauprojekt; v: Variante } {
  // Ohne die Regel zur Hauptwohnseite, wie in hang-winkel.test.ts: mit ihr hat dort kein Winkel Platz; geprüft ist die Zeichnung.
  const f = ohneHauptseite('maurHang'), v0 = variante(f.lage, f.recht, 'realistisch', { figuren: true });
  if ('grund' in v0) throw new Error(v0.grund);
  const zwei = v0.figuren!.find(x => x.art === 'winkel')!.koerper.map(({ versatz: _v, graben: _g, ...k }) => ({ ...k, kote: 600, gelaendeUeberEg: 0 })) as Baukoerper[], r = zwei[0].richtung, d: Punkt = [Math.cos(r) * schieben, Math.sin(r) * schieben];
  const koerper = zwei.map((k, i) => (i ? { ...k, mitte: [k.mitte[0] + d[0], k.mitte[1] + d[1]] as Punkt, geschosse: k.geschosse.map(g => ({ ...g, umriss: g.umriss.map((q): Punkt => [q[0] + d[0], q[1] + d[1]]) })) } : k));
  const v = { ...v0, koerper, ort: { ...v0.ort!, gelaende: null } } as unknown as Variante, p = bauprojekt(v, f.recht);
  if ('grund' in p) throw new Error(p.grund);
  return { p, v };
}
const lichtZwischen = (m: Stuetzmauer[]) => {
  // Zwei Schenkel laufen gegeneinander, der tiefere Boden liegt links von beiden: der kürzeste Abstand der Achsen ohne die Dicke von 0.25 m.
  const st = m.flatMap(w => w.punkte.slice(1).map((q, i) => ({ a: w.punkte[i].p, b: q.p }))).filter(s => Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) > 0.2); let eng = Infinity;
  for (const x of st) for (const y of st) {
    const l = Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1]), t: Punkt = [(x.b[0] - x.a[0]) / l, (x.b[1] - x.a[1]) / l], k = Math.hypot(y.b[0] - y.a[0], y.b[1] - y.a[1]);
    if (((y.b[0] - y.a[0]) * t[0] + (y.b[1] - y.a[1]) * t[1]) / k > -0.7) continue;
    for (const q of [y.a, y.b]) { const dx = q[0] - x.a[0], dy = q[1] - x.a[1], s = dx * t[0] + dy * t[1], d = -dx * t[1] + dy * t[0]; if (s > 0 && s < l && d > 0.05) eng = Math.min(eng, d - 0.25); }
  }
  return eng;
};

describe('S1: kein Graben vor einer Haustür, die weiter hinten liegt', () => {
  it('fällt das Gelände von der vordersten Fassade zum zurückliegenden Flügel, läuft die Linie dort an seinem Fuss: keine Tür steckt in der Erde, und neben ihr springt nichts', () => {
    const { p } = winkel(), [a0] = p.haeuser, mitte = a0.koerper.mitte;
    // Die Haustür des langen Flügels an die Fassade hinter dem kurzen: dort, wo man neben ihm vorbei auf sie schaut.
    const L = a0.koerper.laenge, bild = ansichtenVon(p, a0, null).find(a => a.nebenan?.some(n => n.tiefe > 3 && n.a.breite > a.breite + 3 && Math.abs(n.a.breite - L) < 0.01))!, n0 = bild.nebenan!.find(n => n.tiefe > 3)!, frei = n0.du < -1 ? (n0.du + 0) / 2 : (bild.breite + n0.du + n0.a.breite) / 2, u0 = frei - n0.du;
    a0.grundrisse.find(g => g.geschoss.name === 'Erdgeschoss')!.eingaenge = [{ kern: 0, seite: n0.a.seite, bei: n0.a.seite === 'hinten' ? L - u0 : u0, breite: 1 }];
    p.haeuser[1].grundrisse.find(g => g.geschoss.name === 'Erdgeschoss')!.eingaenge = [];
    // Zum Betrachter hin 12 % steigend: am Fuss der Tür liegt der Boden 0.15 m unter der Schwelle, 10 m weiter vorn 1.05 m darüber.
    const l = fassadeLage(a0, n0.a.seite), gel = { neigung: 0.12, fall: Math.atan2(-l.n[1], -l.n[0]), spanne: 2, punkte: 9, ebene: { mitte: l.o, hoehe: a0.koerper.kote! - 0.15, steigung: [0.12 * l.n[0], 0.12 * l.n[1]] } } as unknown as Ort['gelaende'];
    let tueren = 0;
    for (const a of ansichtenVon(p, a0, gel)) for (const n of a.nebenan ?? []) if (n.tiefe > 3) for (const e of n.a.eingaenge) {
      const u = n.du + (e.u0 + e.u1) / 2;
      tueren++;
      for (let x = u - 2.4; x <= u + 2.4; x += 0.1) expect(Math.abs(profilBei(a, x) - profilBei(a, x + 0.1)), `Ansicht ${a.richtung}, ${x.toFixed(1)} m`).toBeLessThan(0.1);
      // Die Linie ist das Gelände am Fuss dieser Fassade, nicht jenes weiter vorn; gemessen wird auch nur dort.
      expect(profilBei(a, u) - e.z0, `Ansicht ${a.richtung}`).toBeCloseTo(-0.15, 1);
      for (const q of a.erdarbeit ?? []) expect(q.mass).toBeLessThan(0.3);
    }
    expect(mauernInAnsicht(p, gel)).toEqual([]);
    expect(tueren).toBeGreaterThan(0);
  }, 600_000);
});

describe('S2: kein Schlitz zwischen zwei Stützmauern', () => {
  /** Eine Aussentreppe entlang eines Bords: `hoch` Meter Gefälle auf `ab` Meter, ab `x0`, der Rand schräg zum Weg. Zwölf Lagen, an denen der alte Stand einen Schlitz von höchstens 0.61 m baute. */
  const bord = (hoch: number, ab: number, x0: number, schraeg: number) => {
    const z = Array.from({ length: 144 }, (_, n) => 100 - hoch * Math.max(0, Math.min(1, (-20 + 4 * (n % 12) + schraeg * (-20 + 4 * Math.floor(n / 12)) - x0) / ab)));
    const haus = { name: 'Haus', vorn: Math.PI / 2, grundrisse: [], koerper: { mitte: [-14, -14], laenge: 4, tiefe: 4, richtung: 0, kote: 100, geschosse: [{ name: 'Erdgeschoss', art: 'voll', von: 0, bis: 3, umriss: [[-16, -16], [-12, -16], [-12, -12], [-16, -12]] }] } } as unknown as Haus;
    const wege = Array.from({ length: 12 }, (_, i) => ({ mitte: [0, 5.5 - i] as Punkt, laenge: 1.02, tiefe: 1.8, richtung: -Math.PI / 2, za: 100 - 0.45 * Math.max(0, i - 3), zb: 100 - 0.45 * Math.max(0, i - 2) }));
    gelaendeGestalten({ ort: { gelaende: { neigung: 0.1, fall: 0, raster: { x0: -20, y0: -20, schritt: 4, nx: 12, ny: 12, z } } }, baufeld: { grundstueck: [[[[-19, -19], [8, -19], [8, 19], [-19, 19]]]] } } as never, [haus], () => ({ inLandesnetz: q => q, ex: [1, 0], ey: [0, 1] }), { eingaenge: [], park: { gelaende: wege } } as never);
    return mauernVon(haus.koerper);
  };
  it.each([[3.54, 4.1, 0.04, 0.57], [3.8, 3.33, 0.91, 1.4], [2.98, 1.73, -3.47, -1.26], [4.48, 5.07, -0.01, 1.1], [4.41, 4.23, -3.98, -0.47], [3.95, 2.98, 1.47, 0.76], [3.77, 2.89, 1.6, 0.63], [4.18, 4.66, -1.23, -0.97], [4.05, 4.67, 2.88, 0.55], [4.44, 5.54, -1.24, 0.94], [3.48, 2.24, 0.57, 0.57], [2.95, 1.18, -1.93, -0.84]])('ein Bord von %d m auf %d m ab %d m, %d schräg: der Streifen neben der Treppe ist aufgefüllt', (a, b, c, d) => {
    const m = bord(a, b, c, d);
    expect(m.length).toBeGreaterThan(0);
    expect(lichtZwischen(m)).toBeGreaterThan(0.8);
  });
  it('zwei Mauern 0.45 m auseinander sperren die Variante; 1.10 m auseinander nicht', () => {
    const { p, v } = varianten(horgen())[0], h = p.haeuser[0], gel = v.ort!.gelaende!, k = h.koerper, z = 500;
    // Eine Ebene auf 500 m, daneben zwei Mauern von 1.20 m Höhe, die sich gegenüberstehen.
    const mit = (d: number) => { const o: Punkt = [k.mitte[0] + 60, k.mitte[1]], zug = (a: Punkt, b: Punkt): Stuetzmauer => ({ punkte: [a, b].map(q => ({ p: q, u: z, o: z + 1.2 })), laenge: 2, hoehe: 1.2 }), mauern = [zug(o, [o[0] + 2, o[1]]), zug([o[0] + 2, o[1] + d], [o[0], o[1] + d])];
      const ort = { ...v.ort!, gelaende: { ...gel, raster: undefined, ebene: { mitte: k.mitte, hoehe: z, steigung: [0, 0] } } } as unknown as Ort; return aussenPruefen({ ...p, aussen: { ...p.aussen!, eingaenge: [], park: null }, haeuser: [{ ...h, koerper: { ...k, kote: z, graben: [{ mitte: k.mitte, laenge: 1, tiefe: 1, richtung: 0, boden: z, nurZugang: true, mauern }] } }] }, { ...v, ort }).map(g => g.satz).join(); };
    expect(mit(0.45)).toMatch(/nur 0\.20 m gegenüber/);
    expect(mit(1.1)).not.toMatch(/gegenüber/);
  }, 600_000);
});

describe('S3: der Schnitt A–A läuft in keinem Haus in einer Wand', () => {
  it('liegt die Fassade des anderen Flügels in der Linie, weicht sie aus; bliebe sie dort, sperrte die Freigabe', () => {
    const gerade = winkel(), a = gerade.p.haeuser[0], b = gerade.p.haeuser[1], { ex } = achsen(a.koerper), quer = Math.abs(ex[0] * Math.cos(b.koerper.richtung) + ex[1] * Math.sin(b.koerper.richtung)) < 0.5;
    // Wo die beiden Fassaden des zweiten Flügels im Achssystem des ersten liegen; er rückt so, dass eine in der Linie steht.
    const mitte = (b.koerper.mitte[0] - a.koerper.mitte[0]) * ex[0] + (b.koerper.mitte[1] - a.koerper.mitte[1]) * ex[1] + a.koerper.laenge / 2, halb = (quer ? b.koerper.tiefe : b.koerper.laenge) / 2, linie = a.koerper.schnittA!;
    const r = a.koerper.richtung, vz = Math.sign(ex[0] * Math.cos(r) + ex[1] * Math.sin(r));
    const weg = [mitte - halb + 0.2, mitte + halb - 0.2].map(x => linie - x).sort((x, y) => Math.abs(x) - Math.abs(y))[0], { p, v } = winkel(weg * vz);
    const satz = (q: Bauprojekt) => freigabe(q, v).gruende.map(g => g.satz).join(' ');
    expect(satz(p)).not.toMatch(/in einer Wand entlang|in der Wand eines anderen Hauses/);
    expect(Math.abs(p.haeuser[0].koerper.schnittA! - linie)).toBeGreaterThan(0.1);
    const dort = { ...p, haeuser: p.haeuser.map((h, i) => (i ? h : { ...h, koerper: { ...h.koerper, schnittA: linie } })) };
    expect(freigabe(dort, { ...v, koerper: v.koerper.map((k, i) => (i ? k : { ...k, schnittA: linie })) }).gruende.map(g => g.satz).join(' ')).toMatch(/Schnitt A–A: die Linie läuft \d+\.\d\d m in/);
  }, 600_000);
});

it('P1: Situation und Umgebung zeichnen die Aussentreppen mit ihrer Stufenzahl, der Pfeil liegt neben dem Haus, und das Blatt sagt, dass der Zugang nicht stufenlos ist', () => {
  const { p, v } = varianten(horgen()).find(x => x.p.aussen!.eingaenge.some(e => e.profil?.treppen.length))!, stufen = p.aussen!.eingaenge.flatMap(e => e.profil!.treppen.map(t => t.stufen));
  const seiten = (planset(p, v, 'Test').internal as unknown as { pages: string[][] }).pages.slice(1).map(s => s.join('\n')), lage = seiten.filter(s => /\(Test · (Situation|Umgebung)\)|\(Situation: Grund|\(Umgebung: G/.test(s) || /Umgebung: G|Situation: Grund/.test(s));
  expect(lage).toHaveLength(2);
  for (const s of lage) {
    for (const n of stufen) expect(s).toContain(`(${n} Stufen)`);
    expect(s.replace(/\) Tj[\s\S]*?\(/g, ' ')).toMatch(/nicht stufenlos/);
    // Der Pfeil ist das letzte gefüllte Dreieck; keine seiner Ecken liegt im Haus (dem grössten dunklen Viereck davor).
    const wege = [...s.matchAll(/(-?[\d.]+) (-?[\d.]+) m\n((?:-?[\d.]+ -?[\d.]+ l\n)+)h\n(f|B)/g)].map(m => [[+m[1], +m[2]], ...[...m[3].matchAll(/(-?[\d.]+) (-?[\d.]+) l/g)].map(q => [+q[1], +q[2]])] as Punkt[]), dreieck = wege.filter(w => w.length === 3).pop()!;
    const flaeche = (w: Punkt[]) => Math.abs(w.reduce((t, a, i) => { const b = w[(i + 1) % w.length]; return t + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2, haus = wege.filter(w => w.length === 4).sort((x, y) => flaeche(y) - flaeche(x))[0];
    expect(dreieck).toBeTruthy();
    const drin = (q: Punkt) => { let d = false; for (let i = 0, j = haus.length - 1; i < haus.length; j = i++) if ((haus[i][1] > q[1]) !== (haus[j][1] > q[1]) && q[0] < ((haus[j][0] - haus[i][0]) * (q[1] - haus[i][1])) / (haus[j][1] - haus[i][1]) + haus[i][0]) d = !d; return d; };
    for (const q of dreieck) expect(drin(q)).toBe(false);
  }
  // Auf dem Blatt mit den Befunden steht der Zugang, bevor der Platz ausgeht.
  expect(seiten.some(s => /Befunde\) Tj/.test(s) && /Hinweis: (Weg zum Hauseingang|Stufenloser Zugang)|VERLETZT: Stufenloser Zugang/.test(s))).toBe(true);
}, 600_000);

describe('Bericht und Text Horgen', () => {
  it('das Blatt «Varianten» nennt bei einer gesperrten Variante den Grund', () => {
    const satz = 'Haus A: zur Haustür führt kein Weg.', e0 = horgen(), e = { ...e0, szenarien: e0.szenarien.map((s, i) => (s && (e0.studie!.varianten[i] as Variante).art === 'maximal' ? { ...s, szenarien: s.szenarien.map(x => ({ ...x, fassaden: x.fassaden.map(f => ({ ...f, projekt: { ...f.projekt, freigabe: { frei: false, gruende: [{ regel: 'weg' as const, satz }] } } })) })) } : s)) } as Ergebnis, { eingabe, luecken } = eingabeAusStudie({ studie: e.studie!, variante: null, zone: horgenFall().zone, reihen: null });
    const b = berichtModell({ studie: e.studie!, projekte: e.projekte, szenarien: e.szenarien, eingabe, luecken, datum: new Date('2026-12-27'), kalkulation: null }), div = document.createElement('div');
    div.innerHTML = renderToStaticMarkup(<Seiten b={b} ort="Ort" fassung="investoren" />);
    const blatt = div.querySelector('[data-kapitel="Varianten"]')!, kopf = blatt.querySelector('tbody')!.textContent!;
    expect(kopf).toContain('Maximal · gesperrt');
    expect(blatt.textContent).toContain(`«Maximal»: ${satz}`);
    // Wo nichts gesperrt ist, steht auch nichts da.
    // «Realistisch» ist hier seit dem 27. Dezember ebenfalls gesperrt (ohne gemessene Nachbarn: Keller 2.33 m über dem Boden, § 293 PBG): gleich viele Wörter wie gesperrte Projekte.
    const zu = (e.studie!.varianten as Variante[]).filter(y => b.gezeichnet[y.art]?.gesperrt);
    expect(zu.length).toBeGreaterThan(0);
    expect(kopf.match(/gesperrt/g)).toHaveLength(zu.length);
    for (const y of zu) expect(blatt.textContent).toContain(`«${y.titel}»: ${b.gezeichnet[y.art]!.gesperrt}`);
  }, 600_000);
  it('der Text zum Zugang nennt die Seite, an der der gezeichnete Weg beginnt', () => {
    let n = 0;
    for (const { p, v, name } of varianten(horgen())) {
      const satz = v.setzung!.find(s => s.startsWith('Zugang '))!, m = v.baufeld.grundstueck[0][0].reduce<Punkt>((s, q, _i, l) => [s[0] + q[0] / l.length, s[1] + q[1] / l.length], [0, 0]);
      for (const e of p.aussen!.eingaenge) if (e.weg && !e.an) {
        n++;
        const ende = e.weg[e.weg.length - 1], g = v.baufeld.grenze.filter(x => x.art !== 'nachbar').map(x => { const l = Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1]), t = Math.max(0, Math.min(1, ((ende[0] - x.a[0]) * (x.b[0] - x.a[0]) + (ende[1] - x.a[1]) * (x.b[1] - x.a[1])) / l ** 2)), d = Math.hypot(x.a[0] + (x.b[0] - x.a[0]) * t - ende[0], x.a[1] + (x.b[1] - x.a[1]) * t - ende[1]); return { x, d }; }).sort((a, b) => a.d - b.d)[0].x;
        const w = Math.atan2(g.b[1] - g.a[1], g.b[0] - g.a[0]) - Math.PI / 2, aussen = Math.cos(w) * ((g.a[0] + g.b[0]) / 2 - m[0]) + Math.sin(w) * ((g.a[1] + g.b[1]) / 2 - m[1]) >= 0 ? w : w + Math.PI;
        expect(satz, name).toContain(`im ${himmelsrichtung(aussen)}`);
        expect(satz, name).toContain(g.art === 'strasse' ? 'von der Strasse' : 'von einem Weg');
        expect(satz).not.toMatch(/\(0 m Grenze\)/);
      }
    }
    expect(n).toBeGreaterThan(0);
  }, 600_000);
});

describe('Mauer vor raumhohem Glas', () => {
  /** Lindengartenstrasse 6 auf ebenem Boden, daneben ein Feld auf seiner ganzen Länge 1.60 m vor der Fassade mit raumhohem Glas und 1.00 m höher als der Boden. */
  const feld = () => {
    const f = fall('lindengarten'), v0 = variante(f.lage, f.recht, 'realistisch');
    if ('grund' in v0) throw new Error(v0.grund);
    const p = bauprojekt(v0, f.recht);
    if ('grund' in p) throw new Error(p.grund);
    const h = p.haeuser[0], kote = h.koerper.kote!, v = { ...v0, ort: { ...v0.ort!, gelaende: { neigung: 0, fall: null, spanne: 0, punkte: 9, ebene: { mitte: h.koerper.mitte, hoehe: kote - 0.15, steigung: [0, 0] } } } } as unknown as Variante, gel = v.ort!.gelaende!;
    const seite = (['vorn', 'hinten', 'anfang', 'ende'] as const).find(s => ansicht(h, s, p.wand ?? 0.4, gel).fenster.some(x => x.raumhoch && x.z0 < 0.1 && x.z0 > -0.5))!, l = fassadeLage(h, seite), L = ansicht(h, seite, p.wand ?? 0.4, gel).breite, d = 1.6 + 2.5;
    const m: Punkt = [l.o[0] + (l.d[0] * L) / 2 + l.n[0] * d, l.o[1] + (l.d[1] * L) / 2 + l.n[1] * d];
    delete h.koerper.graben;
    gelaendeGestalten(v, p.haeuser, x => achsen(x.koerper), { eingaenge: [], park: { gelaende: [{ mitte: m, laenge: L, tiefe: 5, richtung: Math.atan2(l.d[1], l.d[0]), za: kote + 1, zb: kote + 1 }] } } as never);
    return { p, v, h, gel, seite, l };
  };
  it('sie steht licht mindestens 0.80 m davor und nie höher über der Unterkante, als sie davor steht', () => {
    const { p, v, h, gel, seite, l } = feld(), a = ansicht(h, seite, p.wand ?? 0.4, gel);
    let davor = 0;
    for (const w of mauernVon(h.koerper)) for (const q of w.punkte) {
      const u = (q.p[0] - l.o[0]) * l.d[0] + (q.p[1] - l.o[1]) * l.d[1], weit = (q.p[0] - l.o[0]) * l.n[0] + (q.p[1] - l.o[1]) * l.n[1] - 0.125;
      for (const x of a.fenster.filter(y => y.z0 < 1 && u > y.u0 && u < y.u1)) { const hoch = q.o - h.koerper.kote! - x.z0; if (hoch < 0.15 || weit > 3) continue; davor++; expect(weit).toBeGreaterThan(0.75); expect(hoch).toBeLessThan(Math.max(0.2, weit + 0.06)); }
    }
    expect(davor).toBeGreaterThan(0);
    expect(aussenPruefen(p, v).filter(g => /Fenster/.test(g.satz))).toEqual([]);
  }, 600_000);
  it('und sie steht in jeder Ansicht: vor der Fassade gestrichelt', () => {
    const { p, gel, h } = feld(), bilder = ansichtenVon(p, h, gel), mit = bilder.filter(a => (a as Ansicht & { mauernDavor?: unknown[] }).mauernDavor?.length);
    expect(mit.length).toBeGreaterThan(0);
    const { container } = render(<AnsichtBild a={mit[0]} wand={WANDAUFBAUTEN.putz} />);
    expect(container.querySelectorAll('[data-teil="stuetzmauer-davor"]').length).toBeGreaterThan(0);
    expect(container.textContent).toContain('Stützmauer davor gestrichelt');
    expect(mauernInAnsicht(p, gel)).toEqual([]);
    // Steht in der Ansicht ein Absatz, den der Lageplan nicht hat, sagt es die Freigabe: hier liegen dieselben Mauern 40 m daneben.
    const weg = { ...h, koerper: { ...h.koerper, graben: h.koerper.graben!.map(g => ({ ...g, mauern: g.mauern?.map(w => ({ ...w, punkte: w.punkte.map(q => ({ ...q, p: [q.p[0] + 40, q.p[1]] as Punkt })) })) })) } };
    expect(mauernInAnsicht({ ...p, haeuser: [weg] }, gel).join()).toMatch(/Absatz von \d\.\d\d m, den der Lageplan nicht hat/);
  }, 600_000);
  it('steht sie 0.38 m davor, sperrt die Freigabe', () => {
    const { p, v, h, l } = feld(), g = h.koerper.graben!, nah = g.map(x => ({ ...x, mauern: x.mauern?.map(w => ({ ...w, punkte: w.punkte.map(q => { const t = (q.p[0] - l.o[0]) * l.n[0] + (q.p[1] - l.o[1]) * l.n[1]; return t > 0.4 && t < 3 ? { ...q, p: [q.p[0] - (t - 0.38) * l.n[0], q.p[1] - (t - 0.38) * l.n[1]] as Punkt } : q; }) })) }));
    expect(aussenPruefen({ ...p, haeuser: p.haeuser.map(x => (x === h ? { ...x, koerper: { ...x.koerper, graben: nah } } : { ...x, koerper: { ...x.koerper, graben: nah } })) }, v).map(q => q.satz).join()).toMatch(/vor einem Fenster steht eine Stützmauer 0\.2\d m davor/);
  }, 600_000);
});

it('Lachen: was nur über den Korridor am Wohnen hängt, zählt nicht dazu und bekommt weder Küche noch Balkon', () => {
  // Haus A, Erdgeschoss: 7.6 m² neben dem Treppenhaus, dazwischen der Korridor.
  const teile = [{ x0: 3.32, x1: 4.82, y0: 0.47, y1: 4.38 }, { x0: 3.32, x1: 4.82, y0: 6.81, y1: 8.01 }, { x0: 11.4, x1: 14.38, y0: 3.57, y1: 5.49 }, { x0: 4.82, x1: 14.38, y0: 0.47, y1: 3.57 }, { x0: 0.47, x1: 3.07, y0: 5.98, y1: 8.01 }, { x0: 3.07, x1: 3.32, y0: 5.98, y1: 8.01 }];
  const trennen = (Raum as { nischenTrennen?: typeof Raum.nischenTrennen }).nischenTrennen;
  expect(trennen).toBeTypeOf('function');
  const [w, n] = trennen([raum('wohnen', 'Wohnen/Essen/Küche', teile, 'HNF')], t => t.x0 < 0.48);
  expect(w.m2).toBeCloseTo(41.2, 0);
  expect(n.m2).toBeCloseTo(7.6, 1);
  expect([n.art, n.name, n.flaechenart]).toEqual(['korridor', 'Arbeiten', 'HNF']);
  // Zwei grosse Teile, die sich gegenüberliegen, bleiben ein Wohnen.
  expect(trennen([raum('wohnen', 'Wohnen/Essen/Küche', [{ x0: 0, x1: 5, y0: 0, y1: 4 }, { x0: 0, x1: 5, y0: 5.2, y1: 9 }], 'HNF')], () => true)).toHaveLength(1);
});
