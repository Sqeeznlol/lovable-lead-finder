/**
 * Abnahme der Stadt Zürich vom 25. Dezember 2026, vierte Runde: Treppen, die niemand steigen kann, ein Gestaltungsplan in Auflage als
 * geltendes Recht, eine Kote über dem First, Lukarnen hinter Wänden, zwei Wohnflächen auf einer Seite, Betten über Wänden und vor Türen,
 * Glas im Hang, ein Mauerblock neben dem Podest, ein leerer Raum im Schnitt A–A. Gemessen wird am gezeichneten Bild oder am fertigen
 * Grundriss mit eigenen Rechnungen, nie mit denen der Studie.
 */
import { readFileSync } from 'node:fs';
import { render, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { auftragRechnen, type Ergebnis } from '@/components/architekt/plan';
import { Schnitt } from '@/components/architekt/Schnitt';
import { ZeilenGrundriss } from '@/components/architekt/ZeilenHaus';
import { FAELLE_ABNAHME, FAELLE_ECKE, FAELLE_OHNE_ZIFFER, FAELLE_RECHNUNG, fall } from '@/lib/architekt/__tests__/faelle';
import { abstandPunktStrecke, flaecheMass, gemeinsam, mitAbstand, ohne, type Punkt } from '@/lib/architekt/geometrie';
import { entwurfsgrundlage, statusWort } from '@/lib/architekt/grundlage';
import { kernzoneLesen } from '@/lib/architekt/schutz';
import { hnfFuerSeite } from '@/lib/architekt/studie';
import type { Lage, Variante } from '@/lib/architekt/typen';
import { kanteOffen, type ZeilenProjekt, type ZGeschoss } from '@/lib/architekt/projekt/zeile';
import { achseDurch, huellenDach } from '../schnitt-daten';
import { zeilenAnsichten, zeilenBild, zeilenSchnittB } from '@/lib/architekt/projekt/zeile-bild';
import { moebel } from '@/lib/architekt/projekt/zeile-moebel';
import * as rest from '@/lib/architekt/projekt/zeile-rest';
import { regelnAusZh } from '@/lib/machbarkeit-daten';

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
Element.prototype.scrollTo ??= () => {};

const DATEI = { ...FAELLE_OHNE_ZIFFER, ...FAELLE_RECHNUNG, ...FAELLE_ECKE, ...FAELLE_ABNAHME };
type Fall = keyof typeof DATEI;
const lesen = (n: Fall) => { const f = JSON.parse(readFileSync(`src/lib/architekt/__tests__/faelle/${DATEI[n]}.json`, 'utf8')) as { zone: Record<string, unknown>; lage: Lage }; return { lage: f.lage, zone: regelnAusZh(f.zone) }; };
const merk = new Map<string, { e: Ergebnis; v: Variante; p: ZeilenProjekt; lage: Lage }>();
function haus(n: Fall, art: 'realistisch' | 'maximal' = 'realistisch') {
  const k = `${n}|${art}`;
  if (!merk.has(k)) {
    const f = lesen(n), e = auftragRechnen({ ...f, dazu: [], nur: art, ohneSzenarien: true }), i = e.studie!.varianten.findIndex(x => x.art === art), z = e.zeilen[i];
    if (!z || !('kerne' in z)) throw new Error(`${k}: kein Grundriss`);
    merk.set(k, { e, v: e.studie!.varianten[i] as Variante, p: z, lage: f.lage });
  }
  return merk.get(k)!;
}
/** Jede dieser Zeichnungen hatte vorher mindestens einen der Fehler; Q06 trägt zwei Treppen in Wohnungen, die an Q21 seit der fünften Runde fehlen. */
const HAEUSER: [Fall, 'realistisch' | 'maximal'][] = [['q21', 'realistisch'], ['q05', 'maximal'], ['q03', 'maximal'], ['q17', 'realistisch'], ['q19', 'realistisch'], ['q13', 'maximal'], ['q24', 'maximal'], ['q06', 'realistisch']];

const mass = (r: Punkt[]) => flaecheMass([[r]]), drin = (r: Punkt[], p: Punkt) => { let d = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < ((r[j][0] - r[i][0]) * (p[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) d = !d; return d; };
const rundum = (r: Punkt[], d: number) => r.map((a, i) => ({ a, b: r[(i + 1) % r.length], abstand: d }));
/** Ein Raum, wie ihn die Mitte eines Kreises von 0.80 m begehen kann: eingerückt, ohne die Hindernisse; das grösste Stück. */
const begehbar = (r: Punkt[], weg: Punkt[][]) => weg.reduce((f, w) => mitAbstand(ohne(f, [[w]]), rundum(w, 0.37)), mitAbstand([[r]], rundum(r, 0.37))).map(v => v[0]).sort((a, b) => mass(b) - mass(a));
const zahlen = (s: string) => [...s.matchAll(/-?\d+(?:\.\d+)?/g)].map(x => Number(x[0]));

// Jedes Haus für sich: eine Rechnung von über einer Minute am Stück bricht vitest die Verbindung ab.
describe('Prüfhäuser', () => { it.each(HAEUSER)('%s, %s: hat einen Grundriss ohne harte Verletzung', (n, art) => { expect(haus(n, art).p.befunde.filter(b => b.hart && !b.ok)).toEqual([]); }, 240_000); });

describe('Treppe in der Wohnung', () => {
  it('gezeichnet sind Lauf, Richtung und Stufen der gesetzten Treppe: Auftritt 26 bis 30 cm, Pfeil und Schnittlinie', () => {
    let treppen = 0;
    const formen = new Set<string>();
    for (const [n, art] of HAEUSER) for (const g of haus(n, art).p.geschosse) {
      const soll = g.raeume.filter(r => r.art === 'treppe');
      if (!soll.length) continue;
      const { container, unmount } = render(<ZeilenGrundriss p={haus(n, art).p} g={g} breite={900} />);
      // Bildpunkte je Meter aus dem Massstab der Zeichnung selbst.
      const rect = [...container.querySelectorAll('svg > g > rect')].find(r => r.getAttribute('height') === '3')!, k = Number(rect.getAttribute('width')) / Number(/^(\d+) m$/.exec(rect.parentElement!.querySelector('text')!.textContent!)![1]);
      const teile = [...container.querySelectorAll('[data-teil="wohnungstreppe"]')];
      expect(teile.length, `${n} ${g.kurz}`).toBe(soll.length);
      for (const t of teile) {
        treppen++;
        const stufen = [...t.querySelectorAll('[data-teil="stufe"] line')].map(l => (['x1', 'y1', 'x2', 'y2'] as const).map(a => Number(l.getAttribute(a)) / k)), feld = zahlen(t.querySelector('path')!.getAttribute('d')!).map(z => z / k), us = feld.filter((_, i) => i % 2 === 0), vs = feld.filter((_, i) => i % 2 === 1);
        // Die Stufen liegen quer zum Lauf; ihre Abstände in jedem Lauf sind der Auftritt.
        const waag = stufen.every(s => Math.abs(s[1] - s[3]) < 0.03), lot = stufen.every(s => Math.abs(s[0] - s[2]) < 0.03);
        expect(waag || lot || n !== 'q21', `${n} ${g.kurz}`).toBe(true);
        const d = [(stufen[0][2] - stufen[0][0]), (stufen[0][3] - stufen[0][1])], l = Math.hypot(d[0], d[1]), auf = (s: number[]) => (-(s[0] * d[1]) + s[1] * d[0]) / l, laengs = (s: number[]) => ((s[0] + s[2]) * d[0] + (s[1] + s[3]) * d[1]) / 2 / l;
        const laeufe = new Map<number, number[]>(); for (const s of stufen) { const q = [...laeufe.keys()].find(x => Math.abs(x - laengs(s)) < 0.2) ?? laengs(s); laeufe.set(q, [...(laeufe.get(q) ?? []), auf(s)]); }
        formen.add(`${laeufe.size}`);
        for (const a of laeufe.values()) a.sort((x, y) => x - y).slice(1).forEach((x, i) => { expect(x - a[i], `${n} ${g.kurz} Auftritt`).toBeGreaterThan(0.25); expect(x - a[i], `${n} ${g.kurz} Auftritt`).toBeLessThan(0.31); });
        // So viele Stufen, dass man oben ankommt: höchstens 18.5 cm je Steigung, nie ausserhalb des Felds.
        const oben = haus(n, art).p.geschosse.indexOf(g), h = g.galerie ? g.geschoss.von - haus(n, art).p.geschosse[oben - 1].geschoss.von : haus(n, art).p.geschosse[oben + 1].geschoss.von - g.geschoss.von;
        expect(h / stufen.length).toBeLessThanOrEqual(0.186);
        for (const s of stufen) { expect(Math.min(s[0], s[2])).toBeGreaterThan(Math.min(...us) - 0.02); expect(Math.max(s[0], s[2])).toBeLessThan(Math.max(...us) + 0.02); expect(Math.min(s[1], s[3])).toBeGreaterThan(Math.min(...vs) - 0.02); expect(Math.max(s[1], s[3])).toBeLessThan(Math.max(...vs) + 0.02); }
        expect(t.querySelector('[data-teil="lauflinie"]')).toBeTruthy();
        expect(t.querySelector('[data-teil="pfeil"]')).toBeTruthy();
      }
      unmount();
    }
    expect(treppen).toBeGreaterThanOrEqual(6);
    expect(formen.size).toBe(2);
  }, 400_000);
  it('unten steht man vor der ersten, oben hinter der letzten Stufe, mit 0.80 m Breite', () => {
    let geprueft = 0;
    for (const [n, art] of HAEUSER) for (const g of haus(n, art).p.geschosse) for (const t of g.raeume.filter(r => r.art === 'treppe')) {
      const s = t.stiege!, l = (s.steigungen / s.laeufe - 1) * s.auftritt, quer: Punkt = [-s.auf[1], s.auf[0]], m: Punkt = [t.umriss.reduce((x, p) => x + p[0], 0) / t.umriss.length, t.umriss.reduce((x, p) => x + p[1], 0) / t.umriss.length];
      const r = g.raeume.find(x => x.art !== 'treppe' && x.whg === t.whg && drin(x.umriss, m));
      if (!r) continue; // zwischen Wänden: davor liegt ihr eigener Platz mit der Tür
      geprueft++;
      // Zwei Läufe: hinauf rechts, an links; ein Lauf: an hinter seinem Ende.
      const q = s.laeufe === 2 ? (g.galerie ? 0.5 : -0.5) : 0, y = s.laeufe === 1 && g.galerie ? l + 0.48 : -0.48;
      const p: Punkt = [s.fuss[0] + quer[0] * q + s.auf[0] * y, s.fuss[1] + quer[1] * q + s.auf[1] * y], f = begehbar(r.umriss, [t.umriss])[0];
      expect(f && (drin(f, p) || Math.min(...f.map((a, i) => abstandPunktStrecke(p, a, f[(i + 1) % f.length]))) < 0.2), `${n} ${art} ${g.kurz}`).toBe(true);
    }
    expect(geprueft).toBeGreaterThanOrEqual(6);
  }, 400_000);
});

describe('Gestaltungsplan in Auflage (Maur, Kehlhofstrasse 22)', () => {
  const satz = (f: ReturnType<typeof fall>, lage = f.lage) => entwurfsgrundlage({ lage, recht: f.recht, ort: null, kern: kernzoneLesen(f.recht, lage) });
  it('heisst nie «Es gilt», sondern in öffentlicher Auflage, noch nicht rechtskräftig, beim Bauamt klären', () => {
    const f = fall('maur'), g = satz(f), s = g.schritte[2].satz;
    expect(f.lage.festlegungen.find(x => /GP Kehlhof/.test(x.text))!.rechtsstatus).toBe('laufendeAenderung.oeffentliche_Auflage');
    expect(s).toMatch(/GP Kehlhof \(in öffentlicher Auflage\)/);
    expect(s).toMatch(/Noch nicht rechtskräftig/);
    expect(s).toMatch(/Vor dem Projekt beim Bauamt klären/);
    expect(s).not.toMatch(/Es gilt|stehen im Plan/);
    expect(g.plan.gilt).toBe(false);
  });
  it('neben einem Plan in Kraft bleiben beide, jeder mit seinem Stand; auch ein projektierter Quartierplan gilt nicht', () => {
    const f = fall('lindengarten'), mit = (...x: [string, string][]) => satz(f, { ...f.lage, festlegungen: [...f.lage.festlegungen, ...x.map(([text, rechtsstatus]) => ({ text, anteil: 1, rechtsstatus, dokument: null }))] }).schritte[2].satz;
    const s = mit(['Gestaltungsplan: GP Alt', 'inKraft'], ['Gestaltungsplan: GP Neu', 'laufendeAenderung.Festsetzung']);
    expect(s).toMatch(/Es gilt: Gestaltungsplan: GP Alt\./);
    expect(s).toMatch(/Noch nicht rechtskräftig: Gestaltungsplan: GP Neu \(festgesetzt\)/);
    expect(mit(['Quartierplan: QP Probe', 'projektiert'])).not.toMatch(/Es gilt/);
    expect(statusWort('inKraft')).toBe('');
    expect(statusWort('projektiert')).toBe('in Änderung, noch nicht rechtskräftig');
  });
});

describe('Schnitte', () => {
  it('B–B: die oberste Kote steht am gezeichneten First', () => {
    for (const [n, art] of HAEUSER) {
      const s = zeilenSchnittB(haus(n, art).p);
      if (!s.dach) continue;
      expect(Math.max(...s.koten.map(k => k.z)), `${n} ${art}`).toBeCloseTo(Math.max(...s.dach.map(q => -q[1])), 2);
    }
  }, 400_000);
  it('A–A: die oberste Kote ebenso, und der leere Raum darüber heisst Estrich', () => {
    let leer = 0;
    for (const [n, art] of HAEUSER) {
      const { v, e, lage } = haus(n, art), { container, unmount } = render(<Schnitt koerper={v.koerper} lage={lage} grundstueck={v.baufeld.grundstueck} recht={e.studie!.recht} wand={0.4} grenze={v.baufeld.grenze} gelaende={v.ort?.gelaende} />);
      const dach = container.querySelector('[data-teil="schraegdach"] path');
      if (dach) {
        const first = Math.min(...zahlen(dach.getAttribute('d')!).filter((_, i) => i % 2 === 1)), kote = Math.min(...[...container.querySelectorAll('[data-teil="kote"] line')].map(l => Number(l.getAttribute('y1'))));
        expect(Math.abs(first - kote), `${n} ${art}`).toBeLessThan(8);
      }
      // Gemessen, wo die Linie liegt: seit sie dem Treppenhaus ausweicht, trifft sie das Dach oft neben seiner höchsten Stelle.
      const text = [...container.querySelectorAll('svg text')].map(t => t.textContent), hoch = Math.max(...huellenDach(achseDurch(v.koerper[0]), v.koerper[0])!.aussen.map(q => q[1])) - Math.max(...v.koerper[0].geschosse.filter(g => g.unterDach).map(g => g.bis));
      if (hoch > 1.5) { leer++; expect(text.includes('Estrich') || /Unter dem First Estrich/.test(container.textContent!), `${n} ${art}: ${hoch.toFixed(2)} m leer`).toBe(true); }
      unmount();
    }
    expect(leer).toBeGreaterThan(0);
  }, 400_000);
});

describe('Lukarnen', () => {
  it('in jede gezeichnete kommt man hinein: ein Raum der Wohnung reicht ohne Wand bis an ihr Fenster', () => {
    let lukarnen = 0;
    for (const [n, art] of HAEUSER) {
      const { p } = haus(n, art);
      for (const l of p.dach?.lukarnen ?? []) {
        lukarnen++;
        const b = Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]), d: Punkt = [(l.b[0] - l.a[0]) / b, (l.b[1] - l.a[1]) / b], innen: Punkt = [-d[1], d[0]], m: Punkt = [(l.a[0] + l.b[0]) / 2, (l.a[1] + l.b[1]) / 2], q: Punkt = [m[0] + innen[0] * 0.95, m[1] + innen[1] * 0.95];
        const g = p.geschosse.find(x => x.fenster.some(f => f.lukarne && Math.hypot((f.a[0] + f.b[0]) / 2 - m[0], (f.a[1] + f.b[1]) / 2 - m[1]) < 0.1)), r = g?.raeume.find(x => x.whg != null && x.art !== 'treppe' && drin(x.umriss, q));
        expect(r, `${n} ${art} Lukarne bei ${m.map(x => x.toFixed(1))}`).toBeTruthy();
        const f = begehbar(r!.umriss, g!.raeume.filter(x => x.art === 'treppe').map(x => x.umriss))[0];
        expect(drin(f, q) || Math.min(...f.map((a, i) => abstandPunktStrecke(q, a, f[(i + 1) % f.length]))) < 0.2, `${n} ${art} ${g!.kurz} ${r!.name}`).toBe(true);
      }
      // Ansicht und Axonometrie zeichnen genau diese: dieselbe Liste.
      const bild = zeilenAnsichten(p).flatMap(a => zeilenBild(p, a.blick).flaechen).filter(f => f.art === 'lukarne').length;
      if (!(p.dach?.lukarnen ?? []).length) expect(bild).toBe(0);
    }
    expect(lukarnen).toBeGreaterThan(8);
  }, 400_000);
  it('kein Dachfenster liegt in einer Lukarne', () => {
    for (const [n, art] of HAEUSER) for (const g of haus(n, art).p.geschosse) for (const l of haus(n, art).p.dach?.lukarnen ?? []) {
      const kasten = (a: Punkt, b: Punkt, von: number, bis: number): Punkt[] => { const w = Math.hypot(b[0] - a[0], b[1] - a[1]), i: Punkt = [-(b[1] - a[1]) / w, (b[0] - a[0]) / w]; return [[a, von], [b, von], [b, bis], [a, bis]].map(([p, y]) => [(p as Punkt)[0] + i[0] * (y as number), (p as Punkt)[1] + i[1] * (y as number)] as Punkt); };
      for (const f of g.fenster.filter(x => x.dach)) expect(flaecheMass(gemeinsam([[kasten(l.a, l.b, 0, 1.9)]], [[kasten(f.a, f.b, -0.5, 0.5)]])), `${n} ${art} ${g.kurz}`).toBeLessThan(0.03);
    }
  }, 400_000);
  it('wo der Raum dahinter Licht braucht, hat er es weiterhin', () => {
    for (const [n, art] of HAEUSER) expect(haus(n, art).p.befunde.find(b => b.regel === 'Fensterfläche')).toMatchObject({ ok: true });
  }, 400_000);
  it('ein Dachgeschoss, das ganz Estrich ist, trägt keine und höchstens ein kleines Dachfenster (Q19)', () => {
    let estrich = 0;
    for (const [n, art] of HAEUSER) for (const g of haus(n, art).p.geschosse) {
      if (!g.geschoss.unterDach || g.raeume.some(r => r.flaechenart === 'HNF')) continue;
      estrich++;
      expect(g.fenster.filter(f => f.lukarne)).toEqual([]);
      const dach = g.fenster.filter(f => f.dach);
      expect(dach.length, `${n} ${g.kurz}`).toBeLessThanOrEqual(1);
      for (const f of dach) expect(f.m2).toBeLessThan(1);
    }
    expect(estrich).toBeGreaterThan(0);
  }, 400_000);
});

describe('Möbel', () => {
  it('kein Bett über einer Wand, vor einer Tür oder in ihrem Flügel, und keines versperrt den Weg ins Zimmer', () => {
    let betten = 0;
    for (const [n, art] of HAEUSER) for (const g of haus(n, art).p.geschosse) for (const m of moebel(g.raeume, g.tueren, q => kanteOffen(g, q), { oben: !!g.galerie })) {
      const c: Punkt = [(m.umriss[0][0] + m.umriss[2][0]) / 2, (m.umriss[0][1] + m.umriss[2][1]) / 2], r = g.raeume.find(x => x.art !== 'treppe' && drin(x.umriss, c)), wo = `${n} ${art} ${g.kurz} ${m.art} in ${r?.name} ${r?.m2.toFixed(1)} m²`;
      expect(r, wo).toBeTruthy();
      expect(mass(m.umriss) - flaecheMass(gemeinsam([[m.umriss]], [[r!.umriss]])), `${wo} über einer Wand`).toBeLessThan(0.004);
      const tueren = g.tueren.map(t => { const l = Math.hypot(t.b[0] - t.a[0], t.b[1] - t.a[1]), d: Punkt = [(t.b[0] - t.a[0]) / l, (t.b[1] - t.a[1]) / l], q: Punkt = [-d[1], d[0]], w = t.wand / 2, M: Punkt = [(t.a[0] + t.b[0]) / 2, (t.a[1] + t.b[1]) / 2]; return { t, l, d, q, w, M, s: [1, -1].find(s => drin(r!.umriss, [M[0] + q[0] * s * (w + 0.1), M[1] + q[1] * s * (w + 0.1)])) }; }).filter(x => x.s);
      for (const { t, l, d, q, w, s } of tueren) {
        const E = (p: Punkt, y: number): Punkt => [p[0] + q[0] * s! * y, p[1] + q[1] * s! * y];
        expect(flaecheMass(gemeinsam([[m.umriss]], [[[t.a, t.b, E(t.b, w + 0.3), E(t.a, w + 0.3)]]])), `${wo} vor einer Tür`).toBeLessThan(0.004);
        const fluegel: Punkt[] = [t.a, ...Array.from({ length: 9 }, (_, i): Punkt => { const x = (i * Math.PI) / 16; return [t.a[0] + l * (d[0] * Math.cos(x) + q[0] * t.auf * Math.sin(x)), t.a[1] + l * (d[1] * Math.cos(x) + q[1] * t.auf * Math.sin(x))]; })];
        if (!t.ohneBlatt) expect(flaecheMass(gemeinsam([[m.umriss]], gemeinsam([[fluegel]], [[r!.umriss]]))), `${wo} im Türflügel`).toBeLessThan(0.004);
      }
      if (m.art !== 'bett') continue;
      betten++;
      const f = begehbar(r!.umriss, [m.umriss])[0];
      for (const { M, q, s, w } of tueren) { const p: Punkt = [M[0] + q[0] * s! * (w + 0.45), M[1] + q[1] * s! * (w + 0.45)]; expect(drin(f, p) || Math.min(...f.map((a, i) => abstandPunktStrecke(p, a, f[(i + 1) % f.length]))) < 0.25, `${wo} versperrt die Tür`).toBe(true); }
    }
    expect(betten).toBeGreaterThan(60);
  }, 400_000);
});

describe('Glas und Erdreich', () => {
  it('Q13 am Hang: vor keinem Fenster liegt Gelände über der Unterkante, gemessen über seine ganze Breite', () => {
    let nah = 0;
    for (const [n, art] of [['q13', 'maximal'], ['q17', 'realistisch'], ['q13', 'realistisch']] as [Fall, 'realistisch' | 'maximal'][]) {
      const { p } = haus(n, art), G = p.gelaendeLinie!, z = (q: Punkt) => { let b = { d: Infinity, z: 0 }; G.forEach((x, i) => { const y = G[(i + 1) % G.length], d = abstandPunktStrecke(q, x.q, y.q); if (d < b.d) { const l = Math.hypot(y.q[0] - x.q[0], y.q[1] - x.q[1]) || 1, t = Math.max(0, Math.min(1, ((q[0] - x.q[0]) * (y.q[0] - x.q[0]) + (q[1] - x.q[1]) * (y.q[1] - x.q[1])) / l / l)); b = { d, z: x.z + (y.z - x.z) * t }; } }); return b.z; };
      for (const g of p.geschosse.filter(x => !x.geschoss.unterDach)) for (const f of g.fenster.filter(x => !x.tuer && !x.innen)) {
        const erde = Math.max(...[0, 0.25, 0.5, 0.75, 1].map(t => z([f.a[0] + (f.b[0] - f.a[0]) * t, f.a[1] + (f.b[1] - f.a[1]) * t])));
        if (erde > g.geschoss.von + 0.05) nah++;
        expect(erde > g.geschoss.von + 0.02 ? f.z0 - erde : 1, `${n} ${g.kurz}: Glas ab ${f.z0.toFixed(2)}, Gelände ${erde.toFixed(2)}`).toBeGreaterThan(0.14);
        expect(f.z1 - f.z0).toBeGreaterThanOrEqual(0.59);
      }
    }
    expect(nah).toBeGreaterThan(3);
  }, 400_000);
});

describe('Wände', () => {
  it('zwischen zwei Räumen steht immer eine: nirgends stossen sie aneinander oder an eine halbe Wand', () => {
    for (const [n, art] of HAEUSER) for (const g of haus(n, art).p.geschosse) {
      const rs = g.raeume.filter(r => r.art !== 'treppe' && r.art !== 'entree');
      rs.forEach((a, i) => rs.slice(i + 1).forEach(b => {
        if (['treppenhaus', 'zugang', 'lift'].includes(a.art) && ['treppenhaus', 'zugang', 'lift'].includes(b.art)) return; // der Eingang geht offen in das Podest über
        const d = Math.min(...[[a, b], [b, a]].flatMap(([x, y]) => x.umriss.flatMap(p => y.umriss.map((q, j) => abstandPunktStrecke(p, q, y.umriss[(j + 1) % y.umriss.length])))));
        expect(d, `${n} ${art} ${g.kurz}: ${a.name} und ${b.name}`).toBeGreaterThan(0.09);
      }));
    }
  }, 400_000);
});

describe('Kein Mauerblock', () => {
  it('ein Zwickel neben dem Podest, den kein Raum nimmt, ist ein Schacht', () => {
    // Nachgestellt an Z081: oben eine Fassade, die auf das Podest zuläuft, darunter das Podest.
    const innen: Punkt[] = [[0, 0], [6, 0], [6, 4], [3, 2.65], [0, 4]], podest: Punkt[] = [[0, 0], [6, 0], [6, 2.4], [0, 2.4]];
    const raum = (art: 'treppenhaus' | 'zimmer', umriss: Punkt[], whg: number | null) => ({ art, name: art, umriss, m2: mass(umriss), flaechenart: 'VF' as const, whg });
    const g = { innen, raeume: [raum('treppenhaus', podest, null)] } as unknown as ZGeschoss;
    (rest as unknown as { schaechteSetzen: (g: ZGeschoss) => void }).schaechteSetzen(g);
    const s = g.raeume.filter(r => (r.art as string) === 'schacht');
    expect(s.length).toBe(2);
    for (const x of s) { expect(x.m2).toBeGreaterThan(0.5); expect(flaecheMass(gemeinsam([[x.umriss]], [[podest]]))).toBe(0); }
  });
  it('an den Prüfhäusern bleibt nirgends mehr als 0.3 m² Mauer, dicker als 0.50 m', () => {
    for (const [n, art] of HAEUSER) for (const g of haus(n, art).p.geschosse.filter(x => !x.geschoss.unterDach)) {
      const voll = [...g.raeume.map(r => r.umriss), ...(g.nischen ?? []).map(x => x.umriss)].reduce((f, r) => mitAbstand(ohne(f, [[r]]), rundum(r, 0.25)), [[g.innen]] as Punkt[][][]);
      for (const v of voll) expect(mass(v[0]), `${n} ${art} ${g.kurz}`).toBeLessThan(0.3);
    }
  }, 400_000);
});

const seite = vi.hoisted(() => ({ ergebnis: null as unknown, lage: null as unknown, zone: null as unknown }));
vi.mock('@/lib/architekt/studie-daten', async o => ({ ...(await o<object>()), grundlageLaden: async () => ({ lage: seite.lage, zone: seite.zone, zonen: [] }) }));
vi.mock('@/components/architekt/umgebung-am-ort', async o => ({ ...(await o<object>()), useUmgebung: () => ({ laedt: false, umgebung: null, gebaeude: null, ausfall: null, stand: 0, nochmals: () => undefined }) }));
vi.mock('@/lib/preis-herleitung', async o => ({ ...(await o<object>()), reihenLaden: async () => null }));
vi.mock('@/components/architekt/rechnen', () => ({ studieRechnen: (_: unknown, fertig: (e: unknown) => void) => { fertig(seite.ergebnis); return () => undefined; } }));
describe('Eine Wohnfläche je Seite', () => {
  it('ist ein Grundriss gezeichnet, gilt seine Fläche, auch wo er mehr als 90 % der Schätzung zeigt', () => {
    const v = { hnf: 1000, planKoerper: [] } as unknown as Variante;
    for (const g of [800, 899, 901, 960, 1010]) expect(hnfFuerSeite(v, g)).toMatchObject({ wert: g, gezeichnet: true });
    expect(hnfFuerSeite(v, null)).toMatchObject({ wert: 1000, gezeichnet: false });
  });
  it('Titel, Tafel und Bauprojekt nennen dieselbe Zahl (Q02: gezeichnet sind 95 % der Schätzung)', async () => {
    const f = lesen('q02'), e = auftragRechnen({ ...f, dazu: [] }), i = e.studie!.varianten.findIndex(x => x.art === 'realistisch'), v = e.studie!.varianten[i] as Variante, p = e.zeilen[i] as ZeilenProjekt;
    Object.assign(seite, { ergebnis: e, ...f });
    expect(p.hnf / v.hnf).toBeGreaterThan(0.9);
    const { Studie } = await import('@/components/architekt/Studie');
    const { container, unmount } = render(<MemoryRouter><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Studie wert="2682500,1249500" onZurueck={() => undefined} /></QueryClientProvider></MemoryRouter>);
    await waitFor(() => expect(container.textContent).toMatch(/Was die Form bestimmt/), { timeout: 60_000 });
    const m2 = (n: number) => Math.round(n).toLocaleString('de-CH'), ist = m2(p.hnf);
    expect(ist).not.toBe(m2(v.hnf));
    expect(container.querySelector('h1, h2')!.textContent).toContain(`${ist} m² Hauptnutzfläche`);
    // Die Schätzung steht nur noch als Vergleich da, immer beim Namen genannt.
    for (const t of [...container.querySelectorAll('p, dt, dd, h1, h2, span')].filter(x => !x.children.length && x.textContent!.includes(`${m2(v.hnf)} m²`))) expect(t.closest('div, p, li, section')!.textContent).toMatch(/Schätzung|Rechnung nennt|gerechnet/);
    unmount();
  }, 400_000);
});
