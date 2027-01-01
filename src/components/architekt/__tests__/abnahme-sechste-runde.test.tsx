/**
 * Sechste unabhängige Abnahme (26. Dezember 2026, Stand 7026a4d: Nein). Je Befund ein Test, der dort rot ist: der gemalte Plan des
 * Dachgeschosses, leere Vollgeschosse, die Loggia im Giebel, Böschungen ohne Mauer, der Wegrand, der Schnitt durch das Vordach einer Lukarne,
 * Eingangspfeil, Estrich, Blick der Axonometrie, 390 px, Holzfassade im Planset und der Satz der Empfehlung.
 */
import { kleidAus, wandArtVon } from '@/lib/architekt/projekt/kleid';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { auftragRechnen, type Ergebnis } from '@/components/architekt/plan';
import { Grundriss } from '@/components/architekt/Grundriss';
import { Lageplan } from '@/components/architekt/Lageplan';
import { planset } from '@/components/architekt/planset';
import { Schnitt } from '@/components/architekt/Schnitt';
import { SchnittTreppe } from '@/components/architekt/SchnittTreppe';
import { freigabe } from '@/lib/architekt/freigabe';
import { axoWidersprueche, dachplanWidersprueche, messstand } from '@/lib/architekt/bildpruefung';
import { steileBoeschungen } from '@/lib/architekt/aussenpruefung';
import { bauprojekt, leereGeschosse } from '@/lib/architekt/projekt';
import { fassadeLage } from '@/lib/architekt/projekt/ansicht';
import { axonometrie, blicke, blickWahl } from '@/lib/architekt/projekt/axonometrie';
import { dachgeschossPlan } from '@/lib/architekt/projekt/bauteile';
import { dachmodell } from '@/lib/architekt/projekt/dach';
import { ESTRICH, estrichZugang } from '@/lib/architekt/projekt/estrich';
import { kern } from '@/lib/architekt/projekt/kern';
import { gelaendeAmHaus } from '@/lib/architekt/projekt/ort';
import { raum } from '@/lib/architekt/projekt/raum';
import { schnittB } from '@/lib/architekt/projekt/schnitt-b';
import { MAUER, mauernImSchnitt, mauernVon, mitSpruengen, stuetzmauern } from '@/lib/architekt/projekt/stuetzmauer';
import { versatzVon } from '@/lib/architekt/projekt/sprache';
import { offenText } from '@/lib/architekt/projekt/szenarien';
import { WEG, wegprofil } from '@/lib/architekt/projekt/weg';
import { tuerRechteck } from '@/lib/architekt/projekt/raster';
import type { Bauprojekt, Tuer } from '@/lib/architekt/projekt/typen';
import type { Baukoerper, Graben, Lage } from '@/lib/architekt/typen';
import type { Punkt } from '@/lib/architekt/geometrie';
import { regelnAusZh } from '@/lib/machbarkeit-daten';
import { zuerich, type Pruefling } from '@/lib/architekt/projekt/__tests__/begehbar-faelle';
import { fall } from '@/lib/architekt/__tests__/faelle';

// Nur hier offen: das Planset druckt Ansichten erst, wenn die Weiche offen ist.
vi.mock('@/lib/architekt/huelle-weiche', () => ({ HUELLE_GEPRUEFT: true, STADT_GEPRUEFT: true }));

let merk: Pruefling[] | null = null;
/** Kehlhofstrasse 22, Maur, mit gemessenen Nachbarn und Gelände: empfohlen ist das Doppelhaus aus Holz unter einem Schrägdach. */
const kehlhof = () => (merk ??= zuerich('maur', 'maur', 'kehlhof', true)().filter(x => x.recht));
const doppel = () => kehlhof().find(x => / doppel /.test(x.name) && x.p.freigabe!.frei && x.p.haeuser.some(h => h.dachraum))!;

describe('Kehlhofstrasse 22, Maur', () => {
  it('B1: der gemalte Plan des Dachgeschosses zeigt die Lukarnen des Dachs, die Freigabe misst ihn', () => {
    const { p, v } = doppel(), m = messstand(p, v.ort?.gelaende ?? null);
    expect(p.haeuser.length).toBe(2);
    expect(dachplanWidersprueche(m)).toEqual([]);
    // Was die Seite malt, ist dieser Plan: so viele Gläser, so viele Umrisse darüber.
    let lukarnen = 0;
    for (const h of p.haeuser) for (const g of h.grundrisse.filter(x => x.dachraum)) {
      const { container, unmount } = render(<Grundriss haus={h} geschoss={g} titel="DG" breite={700} />);
      const am = dachmodell(p, p.wand ?? 0.4, versatzVon(p.haeuser)).teile.filter(t => t.haus === p.haeuser.indexOf(h) && t.art === 'lukarneFenster').length;
      expect(container.querySelectorAll('[data-teil="lukarnenglas"]')).toHaveLength(am);
      lukarnen += am; unmount();
    }
    expect(lukarnen).toBeGreaterThan(0);
    // Der alte Plan, jede Hälfte mit dem Dach eines Einzelhauses, wird jetzt gemeldet.
    const k = structuredClone({ p, v });
    for (const h of k.p.haeuser) for (const g of h.grundrisse) if (g.dachraum) g.dachplan = dachgeschossPlan(h, g, [h])!;
    const f = freigabe(k.p, k.v);
    expect(f.frei).toBe(false);
    expect(f.gruende.map(g => g.satz).join(' ')).toMatch(/im gemalten Plan/);
  }, 600_000);

  it('Schnitt B–B läuft nie nur durch das Vordach einer Lukarne', () => {
    for (const { p, v, name } of kehlhof()) for (const h of p.haeuser) {
      const s = schnittB(h, v.ort?.gelaende ?? null, undefined, p.haeuser);
      if (!s) continue;
      const dach = s.bild.teile.filter(t => t.haus === s.haus && t.art === 'lukarneDach').length, glas = s.bild.teile.filter(t => t.haus === s.haus && t.art === 'glas' && t.von === 'lukarne').length;
      if (dach) expect(glas, `${name} ${h.name}`).toBeGreaterThan(0);
    }
  }, 600_000);

  it('Stützmauern: jeder Sprung im Gelände hat eine, in Lageplan, Axonometrie und Schnitt; ohne sie ist nichts frei', () => {
    const { p, v } = doppel(), mauern = mauernVon(p.haeuser[0].koerper), f = fall('maur');
    expect(mauern.length).toBeGreaterThan(0);
    expect(steileBoeschungen(p, v).anzahl).toBe(0);
    const { container, unmount } = render(<Lageplan lage={f.lage} feld={v.baufeld} koerper={v.koerper} aussen={p.aussen} titel="Lage" />);
    expect(container.querySelectorAll('path[data-teil="stuetzmauer"]')).toHaveLength(mauern.length);
    expect(container.textContent).toContain(`Stützmauer, höchstens ${Math.max(...mauern.map(m => m.hoehe)).toFixed(2)} m`);
    unmount();
    expect(axonometrie(p, p.wand, v.baufeld.grundstueck, v.ort!.gelaende).flaechen.some(q => q.art === 'mauerKrone')).toBe(true);
    const k = structuredClone({ p, v });
    for (const h of k.p.haeuser) h.koerper.graben![0].mauern = [];
    expect(freigabe(k.p, k.v).gruende.map(g => g.regel)).toContain('boeschung');
  }, 600_000);

  it('390 px: die Schrift der Erdarbeit steht beim Mass, der Balkon ist ganz zu lesen', () => {
    const { p, v, recht } = doppel(), f = fall('maur');
    const { container, unmount } = render(<Schnitt koerper={v.koerper} projekt={p} lage={f.lage} grundstueck={v.baufeld.grundstueck} recht={recht!} wand={p.wand!} grenze={v.baufeld.grenze} gelaende={v.ort!.gelaende} druck={{ breite: 333, massstaebe: [500] }} />);
    for (const g of container.querySelectorAll('[data-teil="erdarbeit"]')) {
      const t = g.querySelector('text'), ys = [...g.querySelectorAll('line')].flatMap(l => [Number(l.getAttribute('y1')), Number(l.getAttribute('y2'))]);
      if (t && ys.length) expect(Math.min(...ys.map(y => Math.abs(y - Number(t.getAttribute('y')))))).toBeLessThan(35);
    }
    unmount();
    let n = 0;
    for (const x of kehlhof()) for (const h of x.p.haeuser) for (const g of h.grundrisse) if (g.plaetze?.some(q => q.art === 'balkon') && n < 3) {
      const r = render(<Grundriss haus={h} geschoss={g} titel="OG" />), html = r.container.innerHTML;
      // Nach den Wänden gemalt, und jede Zeile so kurz wie der Platz: vorher deckte die Aussenwand die halbe Zahl.
      expect(html.indexOf('data-teil="platzname"')).toBeGreaterThan(html.indexOf('data-teil="aussenwand"'));
      n++; r.unmount();
    }
    expect(n).toBeGreaterThan(0);
  }, 600_000);

  it('Planset: die Holzfassade ist aus Holz', () => {
    const { p, v } = doppel();
    // Seit dem 1. Januar 2027 trägt jedes Haus sein Kleid (kleid.ts), gesetzt beim Planen: die Ansichten im Planset malen dessen Wandton (jsPDF schreibt Farben
    // als Anteile von 255).
    const holz = kleidAus('holz', 0, 2), farbe = (wand: number) => {
      const haeuser = p.haeuser.map(h => ({ ...h, gestalt: h.gestalt && { ...h.gestalt, kleid: kleidAus(wandArtVon(wand), 0, 2) } }));
      return [...planset({ ...p, haeuser, wand }, v, 'Test').output().matchAll(/([\d.]+) ([\d.]+) ([\d.]+) rg/g)].some(m => holz.toene.wand.every((c, i) => Math.abs(Number(m[i + 1]) - c / 255) < 0.006));
    };
    expect(farbe(0.479)).toBe(true);
    expect(farbe(0.47)).toBe(false);
  }, 600_000);

  it('ein Haus 45° zu Nord zeigt in der Axonometrie zwei Fassaden', () => {
    for (const grad of [0, 20, 33, 45, 57, 80]) {
      const { p } = structuredClone({ p: doppel().p });
      for (const h of p.haeuser) { const um = (grad * Math.PI) / 180 - h.vorn; h.vorn += um; h.koerper.richtung += um; h.koerper.vorn = h.vorn; }
      const b = blickWahl(p), n = (['vorn', 'hinten', 'anfang', 'ende'] as const).map(s => fassadeLage(p.haeuser[0], s).n).map(q => q[0] * b.e + q[1] * b.n).filter(x => x > 1e-6);
      expect(blicke(p)).toContain(b);
      // Von der Länge √2 der Blickrichtung mindestens ein gutes Drittel auf jede der zwei Seiten.
      expect(n).toHaveLength(2);
      expect(Math.min(...n) / Math.SQRT2, `${grad}°`).toBeGreaterThan(0.38);
    }
  }, 600_000);

  it('der Pfeil zum Eingang steht auch ohne Garten', () => {
    const { p } = doppel(), h = p.haeuser[0], g = h.grundrisse.find(x => x.eingaenge?.length)!;
    const { container } = render(<Grundriss haus={h} geschoss={{ ...g, garten: undefined }} titel="EG" breite={700} sitzplaetze={false} />);
    expect(container.querySelectorAll('[data-teil="eingang"]')).toHaveLength(g.eingaenge!.length);
    expect(container.querySelector('text')?.textContent).not.toBe('Sitzplatz');
  }, 600_000);
});

it('B3: die Loggia im Giebel hat in der Axonometrie Tiefe, Geländer und Glas, und die Freigabe merkt es, wenn nicht', () => {
  const alle = zuerich('neubrunnen', 'kloten', undefined, true)().filter(x => x.recht);
  const sichtbar = alle.find(({ p }) => { const b = blickWahl(p); return dachmodell(p, p.wand ?? 0.4, versatzVon(p.haeuser)).teile.some(t => t.art === 'giebelLoggia' && t.normale[0] * b.e + t.normale[1] * b.n > 0.1); })!;
  const { p, v } = sichtbar, gel = v.ort?.gelaende ?? null, a = axonometrie(p, p.wand, v.baufeld.grundstueck, gel);
  expect(axoWidersprueche(p, gel, a)).toEqual([]);
  expect(axoWidersprueche(p, gel, { ...a, flaechen: a.flaechen.filter(f => f.art !== 'gelaender') }).join()).toMatch(/Loggia im Giebel fehlt das Geländer/);
  expect(axoWidersprueche(p, gel, { ...a, flaechen: a.flaechen.filter(f => f.art !== 'fenster') }).join()).toMatch(/hinter der Loggia im Giebel fehlt das Glas/);
}, 900_000);

it('B2: ein tiefes Haus von 18.55 × 15 m hat auch im Erdgeschoss eine Wohnung; ein leeres Geschoss sperrt', () => {
  const f = JSON.parse(readFileSync(join(__dirname, '../../../lib/architekt/__tests__/faelle/horgen-rainweg-3.json'), 'utf8')) as { zone: Record<string, unknown>; lage: Lage };
  const e = auftragRechnen({ lage: f.lage, zone: regelnAusZh(f.zone), dazu: [] }) as Extract<Ergebnis, { fehler: null }>;
  // «Maximal» hat wie damals zwei Vollgeschosse; «Realistisch» steht seit dem 27. Dezember schmaler mit dreien.
  const v = e.studie.varianten.find(x => x.art === 'maximal')!;
  if ('grund' in v) throw new Error(v.grund);
  const k0 = v.koerper[0], c = Math.cos(k0.richtung), s = Math.sin(k0.richtung), l = 18.55, t = 15;
  const umriss = ([[-l / 2, -t / 2], [l / 2, -t / 2], [l / 2, t / 2], [-l / 2, t / 2]] as Punkt[]).map(([a, b]): Punkt => [k0.mitte[0] + a * c - b * s, k0.mitte[1] + a * s + b * c]);
  // Das gerechnete Haus ist seit dem 27. Dezember kürzer (§ 293 PBG): die Abgrabung am Haus gilt hier für das grosse, sonst stünde Erde vor seinem Glas.
  const k: Baukoerper = { ...k0, graben: k0.graben?.map(g => ({ ...g, laenge: l, tiefe: t })), sockel: null, hang: null, grundriss: 'sonne', laenge: l, tiefe: t, geschosse: k0.geschosse.map(g => ({ ...g, umriss })) } as Baukoerper;
  const p = bauprojekt({ ...v, koerper: [k] }, { ...e.studie.recht, kanton: 'ZH', hausform: { dach: 'sattel', neigung: 25, satz: '', quelle: '' } } as never, {});
  if ('grund' in p) throw new Error(p.grund);
  // Am Stand 7026a4d: Erdgeschoss 0 Wohnungen, 212 m² «nicht geplant», empfohlen.
  for (const g of p.haeuser[0].grundrisse) if (g.geschoss.art === 'voll') expect(g.wohnungen.length, g.kurz).toBeGreaterThan(0);
  expect(leereGeschosse(p.haeuser)).toEqual([]);
  // Ein leeres Geschoss ist ein harter Befund, und die Freigabe misst es am gezeichneten Plan.
  const eg = p.haeuser[0].grundrisse.find(g => g.kurz === 'EG')!, w = eg.wohnungen;
  eg.frei = [...eg.frei, raum('frei', 'nicht geplant', w.flatMap(x => x.raeume).flatMap(x => x.teile), 'AF')];
  eg.wohnungen = [];
  expect(leereGeschosse(p.haeuser)[0]).toMatch(/^Haus, EG: keine Wohnung, \d+ m² nicht geplant$/);
  expect(freigabe(p, { ...v, koerper: [p.haeuser[0].koerper] }).gruende.filter(g => g.regel === 'leer').map(g => g.satz).join(' ')).toMatch(/EG: keine Wohnung, \d+ m² «nicht geplant»/);
}, 900_000);

describe('Gelände von Hand', () => {
  /** Ein Hang nach Süden, `n` Anteil Gefälle, 500 m ü. M. bei y = 0. */
  const hang = (n: number) => ({ neigung: n, fall: -Math.PI / 2, ebene: { mitte: [0, 0] as Punkt, hoehe: 500, steigung: [0, n] as Punkt } });
  it('neben einem Parkfeld im steilen Hang steht eine Mauer, Böschungen sind höchstens 1:1', () => {
    for (const n of [0.2, 0.45, 0.85, 1.3]) {
      const g = hang(n), k = { mitte: [0, 20] as Punkt, kote: 500 + 20 * n, gelaendeUeberEg: 0 };
      const graben: Graben[] = [{ mitte: k.mitte, laenge: 1, tiefe: 1, richtung: 0, boden: k.kote, nurZugang: true, wege: [{ mitte: [0, 0], laenge: 8, tiefe: 5, richtung: 0, za: 500, zb: 500 }] }];
      const m = stuetzmauern(k, graben, g, []), neu = gelaendeAmHaus({ ...k, graben }, g), alt = gelaendeAmHaus(k, g, true);
      const profil = mitSpruengen(Array.from({ length: 81 }, (_, i) => -10 + i * 0.25), y => neu([0.1, y])), im = mauernImSchnitt(profil);
      // Zwischen den Sprüngen ist nichts steiler als 1:1 oder als der Hang selbst.
      profil.slice(1).forEach(([y, z], i) => { const [y0, z0] = profil[i]; if (y - y0 > 0.01) expect(Math.abs(z - z0) / (y - y0), `${n} bei ${y}`).toBeLessThanOrEqual(Math.max(1, n) + 0.02); });
      // Jeder Sprung im Schnitt liegt auf einer Mauer des Plans, mit derselben Höhe.
      for (const q of im) expect(m.some(w => w.punkte.some(r => Math.abs(r.p[1] - q.t) < 0.35 && Math.abs(r.o - r.u - (q.o - q.u)) < 0.1)), `${n}: ${q.t}`).toBe(true);
      if (n <= 0.2) expect(m).toEqual([]); else expect(im.length).toBeGreaterThan(0);
      expect(neu([0, 12]) - alt([0, 12])).toBeCloseTo(0, 6);
      // Bei 130 % steht sie am Rand des Felds: 2.5 m hinter der Mitte liegt der Hang 3.25 m höher, am Ende der Böschung wären es noch mehr.
      if (n === 1.3) expect(Math.max(...m.map(w => w.hoehe))).toBeCloseTo(3.25, 0);
    }
    expect(MAUER.ab).toBeLessThan(0.3);
  });
  it('beim Nachbarn bleibt das gewachsene Gelände: die Mauer steht an der Grenze', () => {
    const g = hang(0.4), k = { mitte: [0, 20] as Punkt, kote: 508, gelaendeUeberEg: 0 }, land = [[[[-20, -20], [20, -20], [20, 3], [-20, 3]] as Punkt[]]];
    const graben: Graben[] = [{ mitte: k.mitte, laenge: 1, tiefe: 1, richtung: 0, boden: k.kote, nurZugang: true, land, wege: [{ mitte: [0, 0], laenge: 8, tiefe: 5, richtung: 0, za: 500, zb: 500 }] }];
    const neu = gelaendeAmHaus({ ...k, graben }, g), alt = gelaendeAmHaus(k, g, true);
    for (const y of [3.1, 3.5, 4.2]) expect(neu([0, y])).toBeCloseTo(alt([0, y]), 9);
    expect(neu([0, 2.9])).toBeLessThan(alt([0, 2.9]) - 0.5);
    expect(stuetzmauern(k, graben, g, []).some(m => m.punkte.every(q => Math.abs(q.p[1] - 3) < 0.35))).toBe(true);
  });
  it('am talseitigen Wegrand liegt der Weg höchstens 1.50 m über dem Gelände', () => {
    // Ein Weg quer zum Hang von 40 %, dessen Haustür 1.45 m über dem Gelände liegt: am Rand, 0.90 m talwärts, wären es 1.81 m.
    const boden = ([, y]: Punkt) => 500 + 0.4 * y, zug: Punkt[] = [[0, 0], [12, 0], [12, 14]];
    const p = wegprofil(zug, boden, 501.1, boden([12, 14]), WEG, true, 1.8)!;
    expect(p).not.toBeNull();
    for (const [i, q] of p.punkte.entries()) if (i) for (const v of [-0.9, 0, 0.9]) expect(q.z - Math.min(boden(q.p), q.tief ?? Infinity, q.p[0] < 11 ? boden([q.p[0], q.p[1] + v]) : Infinity)).toBeLessThanOrEqual(1.5 + 0.03);
    expect(p.aufschuetten).toBeGreaterThan(1.1);
    expect(wegprofil(zug, boden, 501.45, boden([12, 14]), { ...WEG, neigung: 0.001 }, false, 1.8)).toBeNull();
  });
});

describe('Estrich', () => {
  const leer = (x0: number, x1: number, y0: number, y1: number) => raum('frei', 'Estrich', [{ x0, x1, y0, y1 }], 'AF');
  const hochAb = (y: number) => ({ key: 't', bei: (_: number, v: number) => (v >= y ? 2.5 : 1.4), hoch: (r: { y0: number }) => r.y0 >= y });
  it('hat eine Tür vom Podest, sonst eine aus dem Estrich daneben, sonst eine Luke', () => {
    const c = kern(6, 0.5, 5.76, 3, false), a = leer(0.5, 5.75, 0.5, 12), b = leer(0.5, 5.75, 12.25, 14), tueren: Tuer[] = [];
    estrichZugang([a, b], [c], [], tueren, hochAb(1), []);
    expect(tueren).toHaveLength(2);
    const r = tuerRechteck(tueren[0]);
    // In der Wand neben dem Podest, nicht neben den Stufen.
    expect(r.x0).toBeCloseTo(5.75, 6); expect(r.x1).toBeCloseTo(6, 6);
    expect(r.y0).toBeGreaterThan(Math.max(...c.laeufe[0].stufen.map(s => s[0][1])));
    expect([a.luke, b.luke]).toEqual([undefined, undefined]);
    // Überall zu niedrig für eine Tür: die Luke liegt über dem Gang darunter.
    const d = leer(0.5, 5.75, 0.5, 12), ohne: Tuer[] = [], gang = raum('korridor', 'Korridor', [{ x0: 0.5, x1: 9, y0: 6, y1: 7.5 }], 'VF');
    estrichZugang([d], [c], [], ohne, { key: 'n', bei: () => 1.6, hoch: () => false }, [gang]);
    expect(ohne).toEqual([]);
    expect(d.luke).toBeDefined();
    expect(d.luke!.y0).toBeGreaterThanOrEqual(6); expect(d.luke!.y1).toBeLessThanOrEqual(7.5);
    expect((d.luke!.x1 - d.luke!.x0) * (d.luke!.y1 - d.luke!.y0)).toBeCloseTo(ESTRICH.luke.breit * ESTRICH.luke.lang, 6);
  });
});

it('die Empfehlung sagt im selben Satz, was offen ist, mit Zahl', () => {
  const p = (plaetze: number, noetig: number, stufen: number, weich: number) => ({ garage: { plaetze, noetig }, aussen: { eingaenge: [{ profil: { treppen: stufen ? [{ stufen }] : [] } }] }, befunde: [{ regel: 'Parkplätze', ok: plaetze >= noetig }, ...Array.from({ length: weich }, (_, i) => ({ regel: `R${i}`, ok: false }))] }) as unknown as Bauprojekt;
  expect(offenText(p(0, 16, 0, 0))).toBe('aber offen: keiner der 16 verlangten Parkplätze gelöst');
  expect(offenText(p(3, 5, 12, 1))).toBe('aber offen: erst 3 von 5 Parkplätzen gelöst, 12 Stufen bis zur Haustür, 1 weiterer Punkt unter «Noch offen»');
  expect(offenText(p(5, 5, 0, 7))).toBe('aber offen: 7 Punkte unter «Noch offen»');
  expect(offenText(p(5, 5, 0, 0))).toBe('und nichts offen');
});

it('der Schnitt B–B zeichnet die Mauer schwarz, mit ihrem Mass', () => {
  const { p, v } = doppel(), h = p.haeuser[0], s = schnittB(h, v.ort!.gelaende, undefined, p.haeuser)!, z = s.gelaende!.neu[4][1];
  const { container } = render(<SchnittTreppe titel="B" s={{ ...s, gelaende: { ...s.gelaende!, mauern: [{ t: s.t0 - 2, u: z - 1.2, o: z, s: 1 }] } }} />);
  expect(container.querySelectorAll('rect[data-teil="stuetzmauer"]')).toHaveLength(1);
  expect(container.textContent).toContain('Stützmauer 1.20');
}, 600_000);
