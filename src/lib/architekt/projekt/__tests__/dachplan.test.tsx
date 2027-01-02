/**
 * Dachgeschoss und Attika ganz genutzt (Abnahme 24. Dezember: Neubrunnenstrasse 254 m², Maur 59 m² «nicht geplant», ein
 * Treppenhaus ins Nichts, ein Balkon vor dem Giebel, Geländer in jeder Zeichnung anders, Lukarnen wie Hütten über dem
 * First). Je Befund ein Test an den Prüffällen.
 */
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { Grundriss } from '@/components/architekt/Grundriss';
import { AnsichtBild } from '@/components/architekt/Varianten';
import { regelnAusZh } from '@/lib/machbarkeit-daten';
import { baurecht } from '../../baurecht';
import { fall } from '../../__tests__/faelle';
import { ansicht, ansichten, fassadeLage } from '../ansicht';
import { axonometrie, BLICKE } from '../axonometrie';
import { dachmodell } from '../dach';
import { DG, einschnittTiefe, LUKARNE } from '../dachgeschoss';
import { eingaengeVon } from '../eingang';
import { WANDAUFBAUTEN } from '../wand';
import type { Seite } from '../typen';
import { PRUEFFAELLE, type Pruefling } from './begehbar-faelle';

const merk = new Map<string, Pruefling[]>();
const holen = (n: string) => { if (!merk.has(n)) merk.set(n, PRUEFFAELLE.find(p => p[0] === n)![1]()); return merk.get(n)!; };
const LINDEN = 'Lindengartenstrasse 6, Kloten', NEU = 'Neubrunnenstrasse 15, Kloten, Schrägdach', MAUR = 'Tägernhügel 7, Maur', LACHEN = 'Parzelle 151, Lachen', KEHL = 'Kehlhofstrasse 22, Maur';
const oben = (p: Pruefling) => p.p.haeuser.flatMap(h => h.grundrisse.filter(g => g.geschoss.art === 'attika').map(g => ({ h, g })));

describe.each([LINDEN, NEU, 'Neubrunnenstrasse 15, Kloten', MAUR, KEHL, LACHEN])('%s', name => {
  it('im obersten Geschoss ist jeder Streifen eine Wohnung mit Aussenraum, an jedem Treppenhaus', () => {
    for (const x of holen(name)) for (const { h, g } of oben(x)) {
      expect(g.frei.filter(r => r.m2 > 1).map(r => `${x.name} ${h.name} ${g.kurz} ${r.name} ${r.m2.toFixed(0)}`)).toEqual([]);
      for (const c of g.kerne) expect(g.wohnungen.some(w => g.tueren.some(t => t.achse === 'y' && t.breite === 0.9 && (Math.abs(t.wand[1] - c.rahmen.x0) < 0.02 || Math.abs(t.wand[0] - c.rahmen.x1) < 0.02) && w.raeume.some(r => r.teile.some(q => t.bei > q.y0 && t.bei < q.y1 && (Math.abs(q.x1 - t.wand[0]) < 0.02 || Math.abs(q.x0 - t.wand[1]) < 0.02))))), `${x.name} ${h.name}`).toBe(true);
      for (const w of g.wohnungen) expect(w.aussenplatz, `${x.name} ${w.nr}`).toBeTruthy();
    }
  }, 900_000);
});

it('Hauptnutzfläche der Variante «realistisch», berechnet: vorher 1399 und 234 m²', () => {
  // 25. Dezember: 1590 → 1560; die dunkle Mitte der tiefen Wohnungen ist seither Reduit und Entrée (teilen.ts), also Neben- und Verkehrsfläche.
  // Vierte Abnahme: 1567 → 1552; im Erdgeschoss zwei Loggien am Wohnen statt Sitzplätze vor dem Schlafzimmer und an der Stirnseite.
  // 27. Dezember, das Recht am gezeichneten Haus (recht-am-haus.test.ts): ohne den nicht verdienten Familienbonus 1552 → 1304 (1'888 statt 2'077 m²
  // Ausnützung); am Tägernhügel 10 m vor der Hauptwohnseite (Art. 29) und der Keller höchstens 1.5 m sichtbar (§ 293 PBG): 276 → 190.
  // 28. Dezember: am Tägernhügel höchstens am halben Umfang abgegraben (Maur Art. 36), das Haus steht höher und wird darum kleiner: 190 → 171.
  expect(holen(NEU)[0].p.flaechen.HNF).toBeGreaterThan(1300);
  expect(holen(MAUR)[0].p.flaechen.HNF).toBeGreaterThan(169);
  // Über die Ziffer geht das Dachgeschoss nicht (§ 255 PBG).
  for (const n of [LINDEN, NEU, MAUR]) for (const { p } of holen(n)) for (const b of p.befunde.filter(q => q.regel === 'Dachgeschoss und Ausnützung')) expect(b.ok, b.ist).toBe(true);
}, 900_000);

describe('Aussenraum unter dem Dach', () => {
  it('nie ein Balkon vor dem Giebel; Loggia im Giebel oder Dacheinschnitt am Wohnen', () => {
    let einschnitte = 0;
    for (const n of [LINDEN, NEU, MAUR]) for (const x of holen(n)) for (const { g } of oben(x).filter(o => o.g.dachraum)) for (const w of g.wohnungen) {
      expect(w.aussenplatz!.art, `${x.name} ${w.nr}`).toBe('loggia');
      if (w.raeume.some(r => r.einschnitt)) { einschnitte++; expect(w.raeume.find(r => r.art === 'wohnen')!.fenster.some(f => f.dach === 'einschnitt')).toBe(true); }
    }
    expect(einschnitte).toBeGreaterThan(5);
  }, 900_000);
  it('Lukarnen und Einschnitte zusammen höchstens so breit, wie die Bauordnung es sagt', () => {
    for (const [n, anteil] of [[LINDEN, 1 / 3], [NEU, 1 / 3], [MAUR, 1 / 2]] as const) for (const x of holen(n)) for (const { h, g } of oben(x).filter(o => o.g.dachraum)) for (const s of ['vorn', 'hinten'] as const) {
      const r = g.wohnungen.flatMap(w => w.raeume), b = r.flatMap(q => q.fenster).filter(f => f.dach === 'lukarne' && f.seite === s).length * LUKARNE.breite + r.filter(q => q.einschnitt === s).reduce((t, q) => t + q.teile[0].x1 - q.teile[0].x0, 0);
      expect(b, `${x.name} ${s}`).toBeLessThanOrEqual(h.koerper.laenge * anteil + 1e-6);
    }
    const f = fall('lindengarten');
    expect(f.recht.dachaufbau).toMatchObject({ einschnitt: true, herkunft: { art: 'amtlich' } });
    expect(f.recht.dachaufbau!.wert).toBeCloseTo(1 / 3, 9);
    // Zweigeschossige Wohnzone in Kloten: die Hälfte (Art. 20); ohne gelesene Bauordnung ein Drittel und kein Einschnitt.
    expect(baurecht({ ...regelnAusZh(f.zone as never), abkuerzung: 'W2a' }, 'ZH', 'Kloten').dachaufbau!.wert).toBe(0.5);
    expect(baurecht({ ...regelnAusZh(f.zone as never), abkuerzung: 'W9' }, 'ZH', 'Kloten').dachaufbau).toMatchObject({ einschnitt: false, herkunft: { art: 'annahme' } });
  }, 900_000);
  it('der Einschnitt: Brüstung 1.00 m im Dach, Tür 2.10 m; Ansicht und Axonometrie zeigen ihn', () => {
    const [a, b] = einschnittTiefe({ kniestock: DG.kniestock - 0.4 * Math.tan(Math.PI / 6), neigung: 30 });
    // Von Hand: (1.00 − 0.669) ÷ 0.5774 = 0.573 m und (2.60 − 0.669) ÷ 0.5774 = 3.344 m hinter der Fassade.
    expect(a).toBeCloseTo(0.573, 3); expect(b).toBeCloseTo(3.344, 3);
    const { p, v } = holen(NEU)[0], h = p.haeuser[0], n = p.wohnungen.flatMap(w => w.raeume).filter(r => r.einschnitt).length;
    expect(ansichten(h, p.wand ?? 0.4, v.ort?.gelaende ?? null, p.haeuser).flatMap(q => q.dachTeile ?? []).filter(t => t.art === 'einschnitt')).toHaveLength(n);
    expect(dachmodell(p, p.wand).teile.filter(t => t.art === 'aufbauDach')).toHaveLength(h.grundrisse.find(g => g.dachraum)!.kerne.filter(c => c.lift).length);
    // Bei 30° ist aus jeder Richtung auch die abgewandte Dachseite zu sehen: jede Axonometrie zeigt jeden Einschnitt (Abnahme 25. Dezember).
    for (const k of BLICKE) expect(axonometrie(p, p.wand, undefined, null, k).flaechen.filter(f => f.art === 'einschnitt')).toHaveLength(n);
  }, 900_000);
});

describe('Eine Zeichnung wie die andere', () => {
  it('das Geländer der Dachterrasse steht in der Ansicht genau vor den Terrassen der Wohnungen', () => {
    for (const n of [LACHEN, KEHL]) { const { p } = holen(n)[0]; for (const h of p.haeuser) for (const s of ['vorn', 'hinten', 'anfang', 'ende'] as Seite[]) {
      const a = ansicht(h, s, p.wand ?? 0.4, null), davor = h.grundrisse.flatMap(g => g.plaetze ?? []).filter(q => q.art === 'terrasse' && q.seite === s);
      for (const t of davor) { const b = s === 'vorn' || s === 'hinten' ? t.rechteck.x1 - t.rechteck.x0 : t.rechteck.y1 - t.rechteck.y0; expect((a.gelaender ?? []).some(g => Math.abs(g.u1 - g.u0 - b) < 1e-6), `${h.name} ${s}`).toBe(true); }
      // Nie um das ganze Dach.
      for (const g of a.gelaender ?? []) expect(g.u1 - g.u0).toBeLessThan(a.breite - 0.3);
    } }
  }, 900_000);
  it('Eckloggien: der Grundriss zeichnet die Stütze, die in der Ansicht 0.40 m breit steht', () => {
    const { p } = holen(NEU)[0], h = p.haeuser[0], g = h.grundrisse.find(q => q.kurz === '1.OG')!, eck = g.wohnungen.flatMap(w => w.raeume).filter(r => r.art === 'loggia' && r.offen!.length === 2);
    // Wie viele es sind, sagt der Plan (seit dem 2. Januar 2027 ist das Haus hier einen Meter länger und hat eine).
    expect(eck.length).toBeGreaterThan(0);
    const { container } = render(<Grundriss haus={h} geschoss={g} titel="" breite={900} />);
    expect(container.querySelectorAll('[data-teil="stuetze"]')).toHaveLength(eck.length);
    const a = ansicht(h, 'vorn', p.wand ?? 0.4, null);
    expect(Math.min(...a.loggien.flatMap(l => [l.u0, h.koerper.laenge - l.u1]))).toBeCloseTo(p.wand ?? 0.4, 6);
  }, 900_000);
  it('Balkone sitzen auf der Achse ihrer Tür und schneiden kein Fenster an', () => {
    let zahl = 0;
    for (const x of holen(LACHEN)) for (const h of x.p.haeuser) for (const s of ['vorn', 'hinten', 'anfang', 'ende'] as Seite[]) {
      const a = ansicht(h, s, x.p.wand ?? 0.4, null);
      for (const b of (a.balkone ?? []).filter(q => !q.profil)) {
        const t = a.fenster.find(f => f.tuer === 'balkon' && Math.abs(f.z0 - b.z1) < 0.01 && f.u0 > b.u0 && f.u1 < b.u1)!;
        expect((t.u0 + t.u1) / 2, `${x.name} ${h.name} ${s}`).toBeCloseTo((b.u0 + b.u1) / 2, 3);
        for (const f of a.fenster.filter(q => q !== t && q.z1 > b.z1 && q.z0 < b.gelaender)) expect(f.u0 >= b.u1 - 1e-6 || f.u1 <= b.u0 + 1e-6 || (f.u0 >= b.u0 && f.u1 <= b.u1), `${x.name} ${h.name} ${s}`).toBe(true);
        zahl++;
      }
    }
    expect(zahl).toBeGreaterThan(0);
  }, 900_000);
  it('die Axonometrie schaut zum Hauseingang; Lukarnen der abgewandten Dachseite bleiben weg', () => {
    for (const n of [LINDEN, NEU, MAUR]) {
      const { p } = holen(n)[0], a = axonometrie(p, p.wand), da = (s: Seite, b: { e: number; n: number }) => { const q = fassadeLage(p.haeuser[0], s).n; return q[0] * b.e + q[1] * b.n > 1e-6; };
      expect(eingaengeVon(p.haeuser[0]).some(e => da(e.seite, a.blick)), n).toBe(true);
      const luk = p.wohnungen.flatMap(w => w.raeume).flatMap(r => r.fenster).filter(f => f.dach === 'lukarne');
      // Je Lukarne das Glas ihrer Stirn: nur die der zugewandten Seite.
      for (const b of BLICKE) {
        const fl = axonometrie(p, p.wand, undefined, null, b).flaechen, blech = fl.filter(f => f.art === 'blech' || f.art === 'blechSchatten').length;
        if (!luk.some(f => da(f.seite as Seite, b)) && !p.haeuser[0].grundrisse.some(g => g.dachraum && g.kerne.some(c => c.lift))) expect(blech, `${n} ${b.name}`).toBe(0);
        else if (luk.some(f => da(f.seite as Seite, b))) expect(blech).toBeGreaterThan(0);
      }
    }
  }, 900_000);
  it('der Schachtkopf steht in der Ansicht der Traufseite', () => {
    const { p } = holen(NEU)[0], a = ansichten(p.haeuser[0], p.wand ?? 0.4, null, p.haeuser);
    const { container } = render(<>{a.map(q => <AnsichtBild key={q.seite} a={q} />)}</>);
    expect(container.querySelectorAll('[data-teil="schachtkopf"]').length).toBeGreaterThan(0);
    expect(container.querySelectorAll('[data-teil="dacheinschnitt"]').length).toBeGreaterThan(0);
  }, 900_000);
});
