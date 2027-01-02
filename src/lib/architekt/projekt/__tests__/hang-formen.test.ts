/**
 * Häuser mit einer Form am Hang (docs/hausformen.md, Abschnitt 6), am Prüffall Tägernhügel 7 in Maur mit 24 % Gefälle: der Flügel steht ein halbes
 * Geschoss tiefer und hängt an den Zwischenpodesten, die Haustür kann auf dem Zwischenpodest liegen. Zu jeder Messung ein Gegenfall.
 */
import { describe, expect, it, vi } from 'vitest';
import { fall } from '@/lib/architekt/__tests__/faelle';
import { wegeImHaus } from '@/lib/architekt/projekt/begehbar';
import { gelaendeAmHaus, GRUBE } from '@/lib/architekt/projekt/ort';
import { glb } from '@/lib/architekt/projekt/gltf';
import { bodenVersetzt, freigabeMessen, hausPlanen, SZENARIEN } from '@/lib/architekt/projekt/szenarien';
import { modellWidersprueche } from '@/lib/architekt/modellpruefung';
import { rechtMessen } from '@/lib/architekt/rechtspruefung';
import { volumenstudie } from '@/lib/architekt/studie';
import type { Punkt } from '@/lib/architekt/geometrie';
import type { FormFigur, Graben, Variante } from '@/lib/architekt/typen';
import { achsen } from '..';
import { eingaengeVon, schwelleVon } from '../eingang';
import type { Bauprojekt } from '../typen';
import { SATTEL } from './form-hilfe';

vi.setConfig({ testTimeout: 240_000 });

// Satteldachquartier wie dort gemessen, ohne die Umgebung zu laden.
const hausform = { ...SATTEL, satz: 'Annahme für den Test: Satteldach 25°.', neigung: 25 };
const f = fall('maurHang'), s = volumenstudie(f.lage, f.zone, 'ZH', f.zone.gemeinde, { nur: 'realistisch', formen: true, schraegdach: true, hausform }), v = s.varianten[0] as Variante;
const grund = { ...s.recht, kanton: 'ZH', hausform }, recht = { ...grund, rechtPruefen: (p: Parameters<typeof rechtMessen>[0], x: Variante) => rechtMessen(p, x, grund, s.lage) };
const halb = (q: FormFigur) => q.koerper.some(k => k.erschliessung?.rolle === 'gast' && k.erschliessung.halb);
const planen = (q: FormFigur) => { const h = hausPlanen(v, recht, SZENARIEN[0], 'putz', q); if (h) freigabeMessen(h, recht); return h; };
const kopie = (p: Bauprojekt): Bauprojekt => { const q = structuredClone(p); q.haeuser.forEach((h, i) => { h.koerper.mitte = p.haeuser[i].koerper.mitte; }); return q; };
const halbe = v.formen!.filter(halb), plaene = halbe.map(planen).filter(h => h && !h.rot.length && h.projekt.freigabe?.frei).sort((a, b) => b!.hnf - a!.hnf), bestes = plaene[0]!;
const wege = (p: Bauprojekt) => p.haeuser.flatMap(h => wegeImHaus(h, p.wand!, bestes.variante, achsen(h.koerper).inLandesnetz, p.haeuser));

describe('Ein Flügel, der ein halbes Geschoss tiefer steht', () => {
  it('am Hang schlägt die Suche solche vor: genau ein halbes Geschoss, ohne eigenen Keller und ohne Treppenhaus', () => {
    expect(halbe.length).toBeGreaterThan(0);
    for (const q of halbe) {
      const [a, b] = q.koerper, eg = a.geschosse.find(g => g.name === 'Erdgeschoss')!;
      expect(a.kote! - b.kote!).toBeCloseTo((eg.bis - eg.von) / 2, 2);
      expect(b.geschosse.some(g => g.art === 'unter')).toBe(false);
    }
  });
  it('geht auf: mehr als 200 m² in drei Wohnungen, im Recht und freigegeben', () => {
    expect(bestes.hnf).toBeGreaterThan(200);
    expect(bestes.projekt.recht!.filter(y => !y.ok)).toEqual([]);
    expect(bestes.projekt.freigabe).toEqual({ frei: true, gruende: [] });
    expect(bestes.projekt.haeuser[1].grundrisse.every(g => !g.kerne.length)).toBe(true);
  });
  it('die Tür zum Flügel liegt auf dem Zwischenpodest, auf der Höhe seines Bodens; daneben oder auf dem Geschoss bricht der Weg ab', () => {
    const p = bestes.projekt, [a, b] = p.haeuser;
    for (const g of b.grundrisse) {
      const ga = a.grundrisse.find(x => x.zuGaesten?.some(q => q.hoehe && Math.abs(a.koerper.kote! + x.geschoss.von + q.hoehe - b.koerper.kote! - g.geschoss.von) < 0.01));
      expect(ga, g.kurz).toBeTruthy();
    }
    expect(wege(p)).toEqual([]);
    const eben = kopie(p);
    for (const g of eben.haeuser[0].grundrisse) { for (const q of g.zuGaesten ?? []) delete q.hoehe; for (const t of g.tueren) if (t.ohneBlatt) delete t.hoehe; }
    expect(wege(eben).length).toBeGreaterThan(0);
    const daneben = kopie(p);
    for (const g of daneben.haeuser[0].grundrisse) for (const q of g.zuGaesten ?? []) for (const t of g.tueren) if (t.ohneBlatt && Math.abs(t.bei - q.bei) < 0.01) t.bei += 0.3;
    expect(wege(daneben).length).toBeGreaterThan(0);
  });
  it('im 3D-Modell ist diese Öffnung offen; auf die Höhe des Geschosses gesetzt fällt sie auf', () => {
    const p = bestes.projekt, gel = bestes.variante.ort!.gelaende, o = { gel, grundstueck: bestes.variante.baufeld.grundstueck };
    expect(modellWidersprueche(glb(p, o), p, gel)).toEqual([]);
    const q = kopie(p);
    for (const g of q.haeuser[0].grundrisse) g.tueren = g.tueren.filter(t => !(t.ohneBlatt && t.hoehe));
    expect(modellWidersprueche(glb(q, o), p, gel).join(' ')).toMatch(/zugemauert/);
  });
  it('sein Sockel steht höchstens 1.50 m frei und braucht höchstens 1.50 m Auftrag; 1.80 m höher gestellt misst das Recht den Flügel (Horgen: 1.85 m)', () => {
    const q = halbe.find(x => Math.abs(x.rechtecke[0].laenge - bestes.projekt.haeuser[0].koerper.laenge) < 0.01)!, h = hausPlanen(v, recht, SZENARIEN[0], 'putz', { ...q, koerper: q.koerper.map(k => bodenVersetzt(k, 1.8)) })!;
    expect(bestes.projekt.recht!.some(y => y.regel === 'Untergeschoss' && y.ok)).toBe(true);
    expect(h.projekt.recht!.filter(y => y.regel === 'Untergeschoss' && !y.ok).map(y => y.satz).join()).toMatch(/Flügel B: (der Sockel steht|am Sockel)/);
  });
  it('wer fünf Wohnungen oder einen Lift an der Treppe hat, bekommt kein halbes Geschoss: der Lift hielte nicht am Zwischenpodest', () => {
    for (const h of plaene) { expect(h!.projekt.wohnungen.length).toBeLessThan(5); expect(h!.projekt.haeuser[0].grundrisse.every(g => g.kerne.every(k => !k.lift))).toBe(true); }
  });
});

describe('In der Innenecke behält der höhere Teil seinen Boden', () => {
  it('die Grube des tieferen Teils reicht nicht an seine Wand; ohne diese Regel läge sie frei', () => {
    const [a, b] = bestes.projekt.haeuser.map(h => h.koerper), g = bestes.variante.ort!.gelaende;
    expect(a.graben!.find(x => Math.abs(x.boden - b.kote!) < 0.01)?.hoeher?.length).toBe(1);
    const ohne = { ...a, graben: a.graben!.map(({ hoeher: _h, ...x }) => x) }, neu = gelaendeAmHaus(a, g), alt = gelaendeAmHaus(ohne, g);
    // Rund um das Haupthaus, 0.30 m vor der Wand: nirgends tiefer als ohne Regel.
    const c = Math.cos(a.richtung), si = Math.sin(a.richtung);
    for (let u = -a.laenge / 2; u <= a.laenge / 2; u += 0.5) for (const w of [-1, 1]) { const y = w * (a.tiefe / 2 + 0.3), p: [number, number] = [a.mitte[0] + u * c - y * si, a.mitte[1] + u * si + y * c]; expect(neu(p)).toBeGreaterThanOrEqual(alt(p) - 1e-6); }
    expect(GRUBE.ecke).toBeLessThan(1);
  });
});

describe('Die Haustür auf dem Zwischenpodest', () => {
  // Dasselbe Grundstück, der Boden 1.40 m tiefer: vor einer ebenen Haustür wären über 1.00 m abzugraben, das Zwischenpodest liegt am Gelände.
  const h = halbe.map(q => hausPlanen(v, recht, SZENARIEN[0], 'putz', { ...q, koerper: q.koerper.map(k => bodenVersetzt(k, -1.4)) })).find(x => x && eingaengeVon(x.projekt.haeuser[0]).some(e => e.hoehe))!;
  const gehen = (p: Bauprojekt) => p.haeuser.flatMap(x => wegeImHaus(x, p.wand!, h.variante, achsen(x.koerper).inLandesnetz, p.haeuser));
  it('ihre Schwelle liegt ein halbes Geschoss über dem Erdgeschoss, der Weg führt bis dorthin, und kein Lift hält daneben', () => {
    const p = h.projekt, eg = p.haeuser[0].grundrisse.find(x => x.geschoss.name === 'Erdgeschoss')!, e = eingaengeVon(p.haeuser[0])[0];
    expect(e.hoehe).toBeCloseTo((eg.geschoss.bis - eg.geschoss.von) / 2, 2);
    expect(schwelleVon(e)).toBe(e.hoehe);
    expect(eg.kerne[0].lift).toBeFalsy();
    const weg = p.aussen!.eingaenge[0].profil!;
    expect(weg.punkte[0].z).toBeCloseTo(p.haeuser[0].koerper.kote! + e.hoehe! - 0.02, 1);
    expect(gehen(p)).toEqual([]);
  });
  it('Gegenfall: eine Tür auf einer Höhe, auf der kein Podest liegt, sperrt', () => {
    const q = kopie(h.projekt);
    for (const g of q.haeuser[0].grundrisse) for (const e of g.eingaenge ?? []) if (e.hoehe) e.hoehe -= 0.5;
    expect(gehen(q).map(u => u.grund).join(' ')).toMatch(/Zwischenpodest/);
  });
});

describe('Aussen, an erfundenen Flächen', () => {
  const k = { mitte: [0, 0] as Punkt, kote: 500 };
  it('unter dem Streifen am Keller wird nirgends über 1.50 m aufgeschüttet, auch wo der Hang davor weiter fällt; ein Sitzplatz bleibt eben', () => {
    const hang = { neigung: 0.3, fall: 0, ebene: { hoehe: 498.5, mitte: [0, 0], steigung: [-0.3, 0] } } as never, haus = { mitte: [0, 0] as Punkt, laenge: 10, tiefe: 10, richtung: 0, boden: 500 };
    const mit = (mitte: Punkt): Graben[] => [{ ...haus, auffuellung: [{ mitte, laenge: 10.6, tiefe: 10.6, richtung: 0, hoehe: 498.5 }] }], roh = gelaendeAmHaus(k, hang, true);
    const keller = gelaendeAmHaus({ ...k, graben: mit([0, 0]) }, hang);
    for (let x = 5; x < 8; x += 0.1) expect(keller([x, 0]) - roh([x, 0]), `${x}`).toBeLessThanOrEqual(1.5 + 1e-6);
    // An der Wand selbst steht die Erde bis auf die verlangte Höhe.
    expect(keller([5, 0])).toBeCloseTo(-1.5, 2);
    const platz = gelaendeAmHaus({ ...k, graben: mit([0, 0.5]) }, hang);
    expect(platz([5.2, 0])).toBeCloseTo(-1.5, 2);
  });
});
