/**
 * Siebte unabhängige Abnahme (26. Dezember 2026, Stand 26baf14: mit offener Weiche Nein). Je Befund ein Test, der dort rot ist: das Haus schwebte in
 * den Schnitten, Stützmauern standen in der Aussentreppe und im Parkfeld, ein Zimmer war nur über die Loggia erreichbar, der Giebel jeder Lukarne
 * fehlte im 3D-Modell, zwei Hauswege lagen übereinander, das Dach über der Kehle eines Winkels fehlte im Schnitt, und das Blatt «Varianten» des
 * Berichts nannte eine andere Wohnfläche als alle anderen.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { auftragRechnen, type Ergebnis } from '@/components/architekt/plan';
import { Lageplan } from '@/components/architekt/Lageplan';
import { SchnittTreppe } from '@/components/architekt/SchnittTreppe';
import { Seiten } from '@/components/bericht/Seiten';
import { regelnAusZh } from '@/lib/machbarkeit-daten';
import { berichtModell } from '@/lib/bericht';
import { eingabeAusStudie } from '@/lib/bericht/eingabe';
import { fall, ohneHauptseite } from '@/lib/architekt/__tests__/faelle';
import { zuerich, type Pruefling } from '@/lib/architekt/projekt/__tests__/begehbar-faelle';
import { aussenPruefen } from '@/lib/architekt/aussenpruefung';
import { bildAusTeilen, fundamentWidersprueche } from '@/lib/architekt/bildpruefung';
import { freigabe } from '@/lib/architekt/freigabe';
import { enthaelt, type Punkt } from '@/lib/architekt/geometrie';
import { glbLesen, modellWidersprueche } from '@/lib/architekt/modellpruefung';
import { achsen, bauprojekt } from '@/lib/architekt/projekt';
import { ansicht } from '@/lib/architekt/projekt/ansicht';
import { wohnungBegehbar } from '@/lib/architekt/projekt/begehbar';
import { dachmodell } from '@/lib/architekt/projekt/dach';
import { QUERGIEBEL } from '@/lib/architekt/projekt/dachgeschoss';
import { glb } from '@/lib/architekt/projekt/gltf';
import { hausformAusUmgebung } from '@/lib/architekt/projekt/hausform';
import { gelaendeAmHaus } from '@/lib/architekt/projekt/ort';
import { raum } from '@/lib/architekt/projekt/raum';
import { bauteillisten, schnittA, schnittB } from '@/lib/architekt/projekt/schnitt-b';
import { versatzVon } from '@/lib/architekt/projekt/sprache';
import { mauernVon, stuetzmauern } from '@/lib/architekt/projekt/stuetzmauer';
import { WEG, wegGelaende, wegprofil } from '@/lib/architekt/projekt/weg';
import type { Bauprojekt, Fenster, Raum, Tuer } from '@/lib/architekt/projekt/typen';
import type { Lage, Variante } from '@/lib/architekt/typen';
import { variante } from '@/lib/architekt/volumen';

vi.mock('@/lib/architekt/huelle-weiche', () => ({ HUELLE_GEPRUEFT: true, STADT_GEPRUEFT: true }));

let merk: { e: Ergebnis; lage: Lage; zone: ReturnType<typeof regelnAusZh> } | null = null;
/** Rainweg 3, Horgen, wie die Seite ihn rechnet: am Hang, mit Aussentreppen und Lukarnen. */
const horgen = () => {
  if (merk) return merk;
  const f = JSON.parse(readFileSync(join(__dirname, '../../../lib/architekt/__tests__/faelle/horgen-rainweg-3.json'), 'utf8')) as { zone: Record<string, unknown>; lage: Lage };
  const zone = regelnAusZh(f.zone); return (merk = { e: auftragRechnen({ lage: f.lage, zone, dazu: [] }) as Ergebnis, lage: f.lage, zone });
};
const varianten = (e: Ergebnis): { p: Bauprojekt; v: Variante; name: string }[] => e.szenarien.flatMap((s, i) => (s?.szenarien ?? []).flatMap(x => x.fassaden.slice(0, 1).map(f => ({ p: f.projekt, v: f.variante, name: `${e.studie!.varianten[i].art} ${x.id}` }))));
let doppelt: Pruefling[] | null = null;
/** Kehlhofstrasse 22, Maur, mit gemessenen Nachbarn und Gelände: Schrägdach mit Giebellukarnen, Stützmauern um Weg und Parkfelder. */
const kehlhof = () => (doppelt ??= zuerich('maur', 'maur', 'kehlhof', true)().filter(x => x.recht));
const strecke = (q: Punkt, a: Punkt, b: Punkt) => { const l = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1, t = Math.max(0, Math.min(1, ((q[0] - a[0]) * (b[0] - a[0]) + (q[1] - a[1]) * (b[1] - a[1])) / l)); return Math.hypot(a[0] + (b[0] - a[0]) * t - q[0], a[1] + (b[1] - a[1]) * t - q[1]); };

describe('N1: unter keinem Haus Luft', () => {
  /** Dasselbe Haus auf einem Gelände, das 1.60 m unter seiner Bodenplatte liegt. */
  const schwebend = () => { const x = varianten(horgen().e)[0], h = x.p.haeuser[0], uk = Math.min(...h.grundrisse.map(g => g.geschoss.von)) - 0.3, hoehe = h.koerper.kote! + uk - 1.6; return { x, h, uk, gel: { neigung: 0, fall: null, ebene: { hoehe, mitte: h.koerper.mitte, steigung: [0, 0] as Punkt } } as never }; };
  it('steht das Gelände tiefer als die Bodenplatte, reicht in beiden Schnitten eine Mauer bis hinein', () => {
    const { x, h, uk, gel } = schwebend(), k = { ...h, koerper: { ...h.koerper, graben: undefined } }, hs = x.p.haeuser.map(q => (q === h ? k : q));
    for (const s of [schnittB(k, gel, undefined, hs)!, schnittA(k, gel, hs)!]) {
      const bild = bildAusTeilen(s.bild);
      for (const t of [0.12, s.tiefe - 0.12]) for (const z of [uk - 0.1, uk - 0.8, uk - 1.55]) expect(bild.bei(t, z), `t ${t}, z ${z}`).toBe('dunkel');
      // Dazwischen ist aufgefüllt, nicht hohl: das Erdreich reicht bis an die Platte.
      const { container } = render(<SchnittTreppe s={s} titel="B" />), d = container.querySelector('[data-teil="erdreich"]')!.getAttribute('d')!, ring = d.slice(1, -1).split('L').map(q => q.split(',').map(Number) as Punkt);
      expect(enthaelt([[ring]], [s.tiefe / 2, -(uk - 0.6)])).toBe(true);
    }
    expect(ansicht(k, 'vorn', x.p.wand ?? 0.4, gel).fuss).toBeLessThanOrEqual(uk - 1.6);
  }, 600_000);
  it('fehlt sie in der Liste der Bauteile, sagt es die Freigabe', () => {
    const { x, h, gel } = schwebend(), k = { ...h, koerper: { ...h.koerper, graben: undefined } }, p = { ...x.p, haeuser: [k] }, l = bauteillisten([k], gel);
    expect(fundamentWidersprueche(p, gel, l)).toEqual([]);
    expect(fundamentWidersprueche(p, gel, new Map([[k, { teile: l.get(k)!.teile.filter(t => t.art !== 'fundament') }]])).join()).toMatch(/1\.60 m Luft ohne Fundamentmauer/);
  }, 600_000);
});

describe('N2: Stützmauern stehen neben dem Belag', () => {
  it('Maur: auf keinem Weg, keinem Vorplatz und in keinem Parkfeld eine Mauer, und die Zahlen des Lageplans liegen auf keinem Eingangspfeil', () => {
    let mauern = 0;
    const lage = fall('maur').lage;
    for (const { p, v, name } of kehlhof()) {
      const liste = mauernVon(p.haeuser[0].koerper), punkte = liste.flatMap(w => w.punkte.slice(1).flatMap((q, i) => [0.1, 0.3, 0.5, 0.7, 0.9].map((s): Punkt => [w.punkte[i].p[0] + (q.p[0] - w.punkte[i].p[0]) * s, w.punkte[i].p[1] + (q.p[1] - w.punkte[i].p[1]) * s])));
      mauern += liste.length;
      // Die Mauer ist 0.25 m dick: ihre Mitte bleibt die halbe Dicke neben dem Rand.
      for (const e of p.aussen!.eingaenge) if (e.weg) for (const q of punkte) { expect(Math.min(...e.weg.slice(1).map((b, i) => strecke(q, e.weg![i], b))), `${name}, ${e.haus}`).toBeGreaterThan(e.breite / 2 + 0.08); expect(enthaelt(e.vorplatz, q)).toBe(false); }
      for (const f of p.aussen!.park?.felder ?? []) expect(punkte.some(q => enthaelt([[f]], q))).toBe(false);
      const { container, unmount } = render(<Lageplan lage={lage} feld={v.baufeld} koerper={v.koerper} aussen={p.aussen} titel="L" />);
      const zahl = (el: Element, a: string) => Number(el.getAttribute(a)), tueren = p.aussen!.eingaenge.length;
      expect(tueren).toBeGreaterThan(0);
      const bild = [...container.querySelectorAll('[data-teil="mauertext"]')].map(t => ({ x: zahl(t, 'x'), y: zahl(t, 'y'), fs: zahl(t, 'font-size') }));
      // Der Pfeil: ein Dreieck an der Haustür; die Zahl hält eine Zeile Abstand oder steht seitlich daneben.
      const pfeile = [...container.querySelectorAll('[data-teil="eingang"] path, path[data-teil="eingang"]')].map(q => q.getAttribute('d')!.match(/-?[\d.]+/g)!.map(Number)).map(z => [z[0], z[1]]);
      for (const t of bild) for (const [x, y] of pfeile) expect(Math.abs(t.x - x) > 2.2 * t.fs || Math.abs(t.y - y) > 0.8 * t.fs, name).toBe(true);
      unmount();
    }
    expect(mauern).toBeGreaterThan(0);
  }, 600_000);

  it('solange ein Weg den Vorplatz überdeckt, liegt er auf dessen Höhe; die erste Stufe beginnt danach', () => {
    for (const { p, name } of varianten(horgen().e)) for (const e of p.aussen!.eingaenge) if (e.weg && e.profil) {
      const drin = (q: Punkt) => enthaelt(e.vorplatz, q), z = e.profil.punkte;
      z.slice(0, -1).forEach((q, i) => { const o = z[i + 1], l = Math.hypot(o.p[0] - q.p[0], o.p[1] - q.p[1]) || 1; if ([-0.4, -0.2, 0, 0.2, 0.4].some(s => drin([q.p[0] - ((o.p[1] - q.p[1]) / l) * s * e.breite, q.p[1] + ((o.p[0] - q.p[0]) / l) * s * e.breite]))) expect(Math.abs(q.z - z[0].z), `${name}, ${e.haus} bei ${q.s.toFixed(1)} m`).toBeLessThan(0.03); });
    }
  }, 600_000);

  it('ein Weg mit Stufen um die Ecke: dort liegt ein Podest, und zwischen den Läufen steht keine Mauer im Weg', () => {
    // 5.90 m hinunter auf 9 und 9 m, dazwischen ein rechter Winkel; bis zur Abnahme stand dort eine Mauer 0.13 m neben der Mitte des Wegs.
    const hang = (q: Punkt) => 100 - 0.33 * (q[0] + q[1]), zug: Punkt[] = [[0, 0], [9, 0], [9, 9]], w = wegprofil(zug, hang, 100, hang([9, 9]), WEG, true, 1.8)!;
    expect(w.treppen.length).toBeGreaterThan(0);
    const amEck = w.punkte.filter(q => q.s > 8.15 && q.s < 9.85).map(q => q.z);
    expect(Math.max(...amEck) - Math.min(...amEck)).toBeLessThan(0.13);
    const k = { mitte: [4, 4] as Punkt, kote: 100, gelaendeUeberEg: 0 }, graben = [{ mitte: [30, 30] as Punkt, laenge: 1, tiefe: 1, richtung: 0, boden: 100, nurZugang: true as const, wege: wegGelaende(w, 1.8) }];
    const m = stuetzmauern(k, graben, { neigung: 0, fall: null, ebene: { hoehe: 100, mitte: [0, 0], steigung: [-0.33, -0.33] } } as never, []);
    for (const q of m.flatMap(x => x.punkte)) expect(Math.min(strecke(q.p, zug[0], zug[1]), strecke(q.p, zug[1], zug[2]))).toBeGreaterThan(1.0);
  });

  it('neben der Haustür ist nirgends mehr als 1.50 m aufgeschüttet', () => {
    // Der Vorplatz 1.45 m über einem Hang mit 72 %: die Böschung von 60 % entfernte sich vom Boden, 1.63 m nach 1.50 m.
    const boden = 100, stueck = { mitte: [0, 0] as Punkt, laenge: 1.7, tiefe: 1.4, richtung: 0, za: boden, zb: boden }, gel = { neigung: 0.72, fall: 0, ebene: { hoehe: boden - 0.838, mitte: [0, 0], steigung: [-0.72, 0] } } as never;
    const k = { mitte: [0, 0] as Punkt, kote: boden, graben: [{ mitte: [30, 30] as Punkt, laenge: 1, tiefe: 1, richtung: 0, boden, nurZugang: true as const, wege: [stueck] }] }, neu = gelaendeAmHaus(k, gel), alt = gelaendeAmHaus(k, gel, true);
    for (let x = 0.86; x < 4; x += 0.1) expect(neu([x, 0]) - alt([x, 0]), `${x.toFixed(2)} m`).toBeLessThanOrEqual(1.5 + 1e-6);
  });
});

describe('N3: eine Loggia ist kein Durchgang', () => {
  const glas = (a: Punkt, b: Punkt, zu: 'vorn' | 'ende' | 'anfang'): Fenster => ({ a, b, seite: 'loggia', zu, tuer: 'loggia', flaeche: Math.hypot(b[0] - a[0], b[1] - a[1]) * 2.2 }) as Fenster;
  const tuer = (bei: number, wand: [number, number], achse: 'x' | 'y' = 'y'): Tuer => ({ achse, bei, wand, breite: 0.9, auf: 1 });
  const eingang = tuer(1, [-0.25, 0]), wohnen = (): Raum => ({ ...raum('wohnen', 'Wohnen/Essen/Küche', [{ x0: 0, x1: 5, y0: 0, y1: 4 }], 'HNF'), fenster: [glas([2, 4.12], [4, 4.12], 'vorn')] });
  const loggia = raum('loggia', 'Loggia', [{ x0: 2, x1: 6, y0: 4.12, y1: 6.2 }], 'NNF');
  it('ein Zimmer, zu dem man nur über die Loggia kommt, verwirft die Wohnung; mit einer Tür geht sie auf', () => {
    const zimmer = (): Raum => ({ ...raum('zimmer', 'Zimmer', [{ x0: 6.12, x1: 9.5, y0: 1, y1: 6 }], 'HNF'), fenster: [glas([6.12, 4.6], [6.12, 5.8], 'anfang')] });
    expect(wohnungBegehbar([wohnen(), zimmer(), loggia], [eingang], eingang, 0.4)).toMatch(/Zimmer wäre nicht erreichbar/);
    const breit = { ...wohnen(), teile: [{ x0: 0, x1: 6, y0: 0, y1: 4 }], m2: 24 };
    expect(wohnungBegehbar([breit, zimmer(), loggia], [eingang, tuer(2, [6, 6.12])], eingang, 0.4)).toBeNull();
  });
  it('kein Wohnstreifen unter 0.80 m, der ins Leere läuft', () => {
    const schmal: Raum = { ...raum('wohnen', 'Wohnen/Essen/Küche', [{ x0: 0, x1: 5, y0: 0, y1: 4 }, { x0: 4.6, x1: 5, y0: 4, y1: 7 }], 'HNF'), fenster: [] };
    expect(wohnungBegehbar([schmal], [eingang], eingang, 0.4)).toMatch(/Streifen unter 0\.80 m/);
  });
});

it('N4: im 3D-Modell ist der Giebel jeder Lukarne geschlossen, und die Prüfung tastet ihn ab', () => {
  let giebel = 0;
  // Ein Satteldach mit 40°: ab 35° trägt eine Lukarne ein Satteldächlein.
  const f = fall('lindengarten'), v = variante(f.lage, f.recht, 'realistisch');
  if ('grund' in v) throw new Error(v.grund);
  for (const neigung of [38, 45]) {
    const name = `${neigung}°`, p = bauprojekt(v, { ...f.recht, hausform: { ...hausformAusUmgebung(null, true), neigung } });
    if ('grund' in p) throw new Error(p.grund);
    const gel = v.ort?.gelaende ?? null, b = glb(p, { gel, grundstueck: v.baufeld.grundstueck }), mitte = p.haeuser[0].koerper.mitte, d = dachmodell(p, p.wand ?? 0.4, versatzVon(p.haeuser)), alle = glbLesen(b);
    for (const t of d.teile) if (t.art === 'lukarneWand' && t.punkte.length === 5) {
      giebel++;
      // Die Stirn eines Quergiebels ist die Aussenwand, bis unter die Dicke seines Dachs.
      // Unter dem First: 5 cm unter der Spitze des Giebels steht Wand, in ihrer Ebene.
      const spitze = t.punkte.reduce((x, q) => (q[2] > x[2] ? q : x)), nah = alle.filter(x => x.art === (t.quer ? 'aussenwand' : 'lukarneWand') && x.p.every(q => Math.hypot(q[0] - spitze[0] + mitte[0], -q[2] - spitze[1] + mitte[1]) < 1.6)), eg = p.haeuser[0].grundrisse.find(g => g.geschoss.name === 'Erdgeschoss')!.geschoss.von;
      expect(Math.max(...nah.flatMap(x => x.p.map(q => q[1]))), name).toBeGreaterThan(spitze[2] - eg - (t.quer ? 0.15 + QUERGIEBEL.dicke : 0.15));
    }
    expect(modellWidersprueche(b, p, gel).join()).not.toMatch(/Lukarne/);
  }
  expect(giebel).toBeGreaterThan(0);
}, 600_000);

it('N5: zwei Hauswege auf verschiedener Höhe übereinander sperren die Variante', () => {
  const { p, v } = varianten(horgen().e).find(x => x.p.aussen!.eingaenge[0].profil)!, e = p.aussen!.eingaenge[0], hoeher = { ...e, haus: 'Haus B', profil: { ...e.profil!, punkte: e.profil!.punkte.map(q => ({ ...q, z: q.z + 0.35 })) } };
  expect(aussenPruefen(p, v).map(g => g.satz).join()).not.toMatch(/übereinander/);
  expect(aussenPruefen({ ...p, aussen: { ...p.aussen!, eingaenge: [e, hoeher] } }, v).map(g => g.satz).join()).toMatch(/übereinander, bis 0\.35 m verschieden hoch/);
  // Denselben Weg benutzen dürfen beide.
  expect(aussenPruefen({ ...p, aussen: { ...p.aussen!, eingaenge: [e, { ...e, haus: 'Haus B' }] } }, v).map(g => g.satz).join()).not.toMatch(/übereinander/);
}, 600_000);

it('Winkel: über der Kehle zeigen Schnitt B–B und Modell das Dach, das darüberläuft; die Traufe bleibt die eigene', () => {
  // Der Winkel vom Tägernhügel, eben gestellt: beide Flügel auf einer Höhe.
  // Ohne die Hauptseite der Wohnzone: mit ihr steht dort kein Winkel im Baufeld (wie figuren.test.ts).
  const f = ohneHauptseite('maurHang'), v0 = variante(f.lage, f.recht, 'realistisch', { figuren: true });
  if ('grund' in v0) throw new Error(v0.grund);
  const koerper = v0.figuren!.find(x => x.art === 'winkel')!.koerper.map(({ versatz: _v, graben: _g, ...k }) => ({ ...k, kote: 600, gelaendeUeberEg: 0 })), v = { ...v0, koerper, ort: { ...v0.ort!, gelaende: null } } as unknown as Variante;
  const p = bauprojekt(v, { ...f.recht, hausform: { ...hausformAusUmgebung(null, true), neigung: 30 } });
  if ('grund' in p) throw new Error(p.grund);
  const m = dachmodell(p, p.wand ?? 0.4, versatzVon(p.haeuser));
  let ueber = 0;
  for (const h of p.haeuser) for (let x = 1; x < h.koerper.laenge - 0.5; x += 1.5) {
    const s = schnittB(h, null, x, p.haeuser)!, bild = bildAusTeilen(s.bild), { inLandesnetz } = achsen(h.koerper), T = h.koerper.tiefe, i = p.haeuser.indexOf(h), eg = h.grundrisse.find(g => g.geschoss.name === 'Erdgeschoss')!.geschoss.von;
    for (let t = 0.6; t < T - 0.5; t += 0.4) {
      const q = inLandesnetz([x, t]), alle = m.hoehe(q)! - eg, eigen = m.hoehe(q, i)! - eg;
      if (alle < eigen + 0.4) continue;
      ueber++;
      expect(bild.bei(t, alle - 0.1), `${h.name}, x ${x}, ${t.toFixed(1)} m`).toBe('dunkel');
      // Darunter Luft oder Wand, nie ein Loch zwischen den beiden Dächern.
      expect(bild.luft!(t, eigen + 0.05) || bild.bei(t, eigen + 0.05) === 'dunkel', `${h.name}, x ${x}, ${t.toFixed(1)} m darunter`).toBe(true);
    }
    expect(s.dach!.traufe).toBeCloseTo(Math.min(...m.fluegel.map(y => y.traufe)) - eg, 2);
  }
  expect(ueber).toBeGreaterThan(0);
  const satz = freigabe(p, v).gruende.map(g => g.satz).join(' ');
  expect(satz).not.toMatch(/neben dem der Dachaufsicht|Dach ist im Modell offen/);
}, 600_000);

describe('Bericht Horgen', () => {
  it('das Blatt «Varianten» nennt dieselbe Wohnfläche wie die anderen, und jeder Satz sagt, was wirklich fehlt', () => {
    const { e, zone } = horgen(), { eingabe, luecken } = eingabeAusStudie({ studie: e.studie!, variante: null, zone, reihen: null });
    const b = berichtModell({ studie: e.studie!, projekte: e.projekte, szenarien: e.szenarien, eingabe, luecken, datum: new Date('2026-12-26'), kalkulation: null }), div = document.createElement('div');
    div.innerHTML = renderToStaticMarkup(<Seiten b={b} ort="Ort" fassung="investoren" />);
    const zeile = [...div.querySelectorAll('[data-kapitel="Varianten"] tbody tr')].find(r => /Empfehlung|gewählt/.test(r.textContent!))!;
    expect(zeile.textContent).toContain(`${Math.round(b.projekt!.flaechen.HNF)} m²`);
    const nicht = e.szenarien.flatMap(s => s?.nichtErreicht ?? []).map(x => x.grund).join(' ');
    expect(nicht).not.toMatch(/nur 100 %/);
  }, 600_000);
});
