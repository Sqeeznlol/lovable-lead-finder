/**
 * Kloten, Lindengartenstrasse 6 (24. Dezember, Auftraggeber: «so baut kein Schwein»): das Dach schnitt die Fenster des
 * obersten Vollgeschosses an, der Giebel hatte kein Fenster, neben ihm stand ein Kasten mit rotem Band, Läden nur an
 * einer Fensterreihe, das Treppenhausfenster klebte an der Decke, und die Fläche im Dach war die eines Attikas mit
 * senkrechten Wänden. Je Befund ein Test; die Sollwerte von Hand: tan 30° = 0.5774, Haus 16.00 × 10.50 m.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { regelnAusZh } from '@/lib/machbarkeit-daten';
import { baurecht } from '@/lib/architekt/baurecht';
import { variante } from '@/lib/architekt/volumen';
import { szenarien } from '@/lib/architekt/projekt/szenarien';
import { ansichten } from '@/lib/architekt/projekt/ansicht';
import { dachmodell } from '@/lib/architekt/projekt/dach';
import { dachraum, lichtBei, aufbauBreite } from '@/lib/architekt/projekt/dachgeschoss';
import { achsen, bauprojekt } from '@/lib/architekt/projekt';
import { schnittB } from '@/lib/architekt/projekt/schnitt-b';
import { umgebungMessen } from '@/lib/architekt/umgebung';
import { hausformAusUmgebung } from '@/lib/architekt/projekt/hausform';
import { AnsichtBild } from '@/components/architekt/Varianten';

const D = join(__dirname, '..', '..', '__tests__');
const f = JSON.parse(readFileSync(join(D, 'faelle', 'kloten-lindengartenstrasse-6.json'), 'utf8'));
const recht = baurecht(regelnAusZh(f.zone), 'ZH');
const form = hausformAusUmgebung(umgebungMessen(JSON.parse(readFileSync(join(D, 'umgebung', 'kloten.json'), 'utf8')), []), false);
const v = variante(f.lage, recht, 'realistisch', { figuren: true });
if ('grund' in v) throw new Error(v.grund);
const e = szenarien(v, { ...recht, hausform: form })!;
const T30 = Math.tan(Math.PI / 6);

for (const s of e.szenarien.filter(x => x.figur.art === 'studie')) describe(`Kloten, «${s.name}»`, () => {
  const fa = s.fassaden[0], p = fa.projekt, h = p.haeuser[0], dg = h.grundrisse.find(g => g.dachraum)!, d = dg.dachraum!;
  const as = ansichten(h, fa.dicke, v.ort?.gelaende ?? null, p.haeuser), m = dachmodell(p, fa.dicke);
  const boden = dg.geschoss.von;
  const fenster = dg.wohnungen.flatMap(w => w.raeume).flatMap(r => r.fenster);

  it('kein Dach über einem Fenster, Storenkasten oder einer Loggia des obersten Vollgeschosses', () => {
    for (const a of as) {
      const traufen = (a.dachTeile ?? []).filter(t => t.art === 'ziegel').flatMap(t => t.traufen.flat().map(q => q[1]));
      const tief = Math.min(...traufen, a.dach - 0.3 - 0.4 * T30) - 0.08; // Unterkante Stirnbrett
      for (const o of [...a.fenster, ...a.storen.filter(x => !!x), ...a.loggien]) expect(o!.z1, a.richtung).toBeLessThanOrEqual(tief + 1e-6);
    }
  });
  it('Kniestock 0.90 m, 0.40 m hinter der Fassade; Traufe 12.67 m, First 3.03 m darüber', () => {
    expect(d.kniestock + 0.4 * T30).toBeCloseTo(0.9, 9);
    expect(m.fluegel[0].traufe).toBeCloseTo(12.669, 3);
    expect(m.fluegel[0].first - m.fluegel[0].traufe).toBeCloseTo(5.25 * T30, 6);
    for (const a of as) expect(a.koten.filter(k => /Traufe \+12\.67|First \+15\.70/.test(k.text))).toHaveLength(2);
  });
  it('die Nutzfläche liegt unter der gezeichneten Schräge: ab 1.50 m, 2.40 m über der halben Fläche', () => {
    const { inLandesnetz } = achsen(h.koerper), giebel = fenster.flatMap(f => (f.quergiebel ? [f.quergiebel] : []));
    // Im Quergiebel reicht der Raum bis an die Fassade: dort gilt sein eigenes Dach, mindestens 2.45 m (gestalt.test.ts).
    for (const r of dg.wohnungen.flatMap(w => w.raeume).filter(x => !x.einschnitt)) for (const t of r.teile) if (!giebel.some(([a, b]) => t.x0 >= a - 0.01 && t.x1 <= b + 0.01)) for (const q of [[t.x0, t.y0], [t.x1, t.y1]] as [number, number][])
      expect(m.hoehe(inLandesnetz(q))! - 0.4 - boden, r.name).toBeGreaterThanOrEqual(1.5 - 0.01);
    expect(d.anteilHoch).toBeGreaterThanOrEqual(0.5 - 1e-3);
    expect(dg.kurz).toBe('DG');
    expect(dg.wohnungen).toHaveLength(1);
  });
  it('zulässig nach der Klotener Bauordnung, mit Artikel; die Fläche ist frei nach § 255 PBG', () => {
    const b = p.befunde.find(x => x.regel === 'Dachgeschoss unter dem Schrägdach')!;
    expect(b.ok).toBe(true);
    expect(b.soll).toMatch(/höchstens 1 Dachgeschoss, Gebäudehöhe 14\.7 m, Firsthöhe 5\.0 m/);
    expect(b.quelle.text).toMatch(/Bauordnung Kloten, Art\. 19/);
    expect(p.befunde.find(x => x.regel === 'Dachgeschoss und Ausnützung')!.ok).toBe(true);
  });
  it('jeder Giebel hat das Fenster des Raums dahinter, beide oberen Ecken unter der Schräge', () => {
    for (const a of as.filter(x => x.seite === 'anfang' || x.seite === 'ende')) {
      const g = (a.dachTeile ?? []).filter(t => t.art === 'giebelFenster'), loggia = (a.dachTeile ?? []).filter(t => t.art === 'giebelLoggia');
      // Eine Loggia im Giebel ist auch eine Öffnung (seit dem 24. Dezember statt des Balkons davor).
      expect(g.length + loggia.length, a.richtung).toBeGreaterThan(0);
      for (const t of g) for (const [u, z] of t.punkte) expect(z - 12).toBeLessThanOrEqual(lichtBei(d, Math.min(u, a.breite - u)) + 1e-6);
      const { container } = render(<AnsichtBild a={a} />);
      expect(container.querySelectorAll('[data-teil="giebelfenster"]').length).toBe(g.length);
    }
  });
  it('jede Lukarne gehört zu einem Raum, steht hinter der Traufe und endet vor dem First; höchstens ein Drittel', () => {
    const luk = fenster.filter(x => x.dach === 'lukarne');
    expect(luk.length).toBeGreaterThan(0);
    expect(m.lukarnen).toHaveLength(luk.length);
    const { inLandesnetz, ey } = achsen(h.koerper), o = inLandesnetz([0, 0]);
    const y = (q: number[]) => (q[0] - o[0]) * ey[0] + (q[1] - o[1]) * ey[1];
    for (const t of m.teile.filter(x => x.art.startsWith('lukarne') && !x.quer)) for (const q of t.punkte) {
      expect(Math.min(y(q), 10.5 - y(q))).toBeGreaterThan(0.2);
      expect(q[2]).toBeLessThan(m.fluegel[0].first - 0.5);
    }
    for (const seite of ['vorn', 'hinten']) expect(luk.filter(x => x.seite === seite).reduce((t, x) => t + aufbauBreite(x), 0)).toBeLessThanOrEqual(16 / 3);
  });
  it('die Lukarne ist ein Körper in Blech, nicht ein zweites Ziegeldach', () => {
    for (const a of as) {
      const { container } = render(<AnsichtBild a={a} />);
      for (const x of container.querySelectorAll('[data-teil="lukarne"]')) expect(x.getAttribute('fill')).not.toMatch(/url/);
    }
  });
  it('Fensterläden nirgends', () => {
    for (const a of as) expect(render(<AnsichtBild a={a} />).container.querySelectorAll('[data-teil="laden"]').length).toBe(0);
  });
  it('Treppenhausfenster: der Sturz auf der Höhe aller Fenster; an der Stirnseite am Geschosspodest', () => {
    const tr = as.flatMap(a => a.fenster.filter(x => x.treppe).map(x => ({ x, a })));
    expect(tr.length).toBeGreaterThan(0);
    for (const { x, a } of tr) {
      // Unter dem Zwischenpodest liegt das zweite Glas des Bands (hausfenster.ts): 0.10 bis 1.25 m über dem Geschossboden.
      if (!x.geschosspodest && x.z0 % 3 < 1) { expect(x.z0 % 3).toBeCloseTo(0.1, 6); expect(x.z1 % 3).toBeCloseTo(1.25, 6); continue; }
      expect(3 - (x.z1 % 3), a.richtung).toBeCloseTo(0.5, 6);
      expect(!!x.geschosspodest).toBe(a.seite !== 'hinten');
      if (!x.geschosspodest) expect(x.z0 % 3).toBeCloseTo(1.7, 6);
    }
  });
  it('jeder Wohnraum im Dach hat ein Zehntel Fenster, und nur Fenster, die gezeichnet werden', () => {
    for (const r of dg.wohnungen.flatMap(w => w.raeume).filter(r => r.art === 'wohnen' || r.art === 'zimmer')) expect(r.fenster.reduce((t, x) => t + x.flaeche, 0)).toBeGreaterThanOrEqual(r.m2 / 10 - 1e-6);
    expect(fenster.filter(x => x.seite !== 'loggia').every(x => x.dach)).toBe(true);
    expect(m.teile.filter(t => t.art === 'dachFenster')).toHaveLength(fenster.filter(x => x.dach === 'dachfenster').length);
  });
  it('Lift bis ins oberste Vollgeschoss, der Schnitt zeigt das Schrägdach', () => {
    expect(dg.kerne.every(c => !c.lift)).toBe(true);
    const b = schnittB(h)!;
    expect(b.dach!.first).toBeCloseTo(m.fluegel[0].first, 6);
    expect(b.geschosse.at(-1)!.dach).toBe(true);
  });
});

describe('Wo das Dachgeschoss nicht geht', () => {
  it('Zone ohne Dachgeschoss (Kloten W2c): Flachdach mit Attika und dem Grund', () => {
    const p = bauprojekt(v, { ...recht, dachgeschosse: { ...recht.dachgeschosse!, wert: 0 }, hausform: form });
    if ('grund' in p) throw new Error(p.grund);
    expect(p.haeuser[0].gestalt!.dach).toBe('flach');
    expect(p.haeuser[0].gestalt!.grund).toMatch(/lässt kein Dachgeschoss zu/);
    expect(p.haeuser[0].grundrisse.some(g => g.kurz === 'Attika')).toBe(true);
  });
  it('schmales Haus unter flacher Schräge: Estrich, keine Räume', () => {
    // 8 m tief, 25°: am First 0.71 + 1.87 − 0.40 = 2.18 m, nirgends 2.40 m.
    expect(dachraum({ neigung: 25, art: 'sattel', walmEnden: [false, false], laenge: 12, tiefe: 8, raumhoehe: 2.4 })).toBeNull();
  });
});
