/**
 * Das Dachmodell (24. Dezember, Julian: «jede Zeichnung zeigt ein Haus, wie es gebaut wird»): Ansicht und Axonometrie
 * lesen dasselbe Dach. Walmdach mit gleicher Neigung an allen Seiten, Satteldach mit Giebel aus Mauerwerk, Traufe und
 * Ortgang 0.40 m vor der Wand, Kamin auf dem First, Lukarnen auf ihrer Dachfläche; im Winkel ein Dach mit Kehlen.
 * Die Sollwerte sind aus Neigung und Massen von Hand gerechnet (tan 30° = 0.5774).
 */
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { variante } from '@/lib/architekt/volumen';
import { enthaelt } from '@/lib/architekt/geometrie';
import { zurGrenze } from '@/lib/architekt/projekt/ort';
import { ohneHauptseite, fall } from '@/lib/architekt/__tests__/faelle';
import { bauprojekt } from '@/lib/architekt/projekt';
import { dachmodell, KAMIN, VORDACH_DACH } from '@/lib/architekt/projekt/dach';
import { ansichten, fassadeLage } from '@/lib/architekt/projekt/ansicht';
import { eingaengeVon } from '@/lib/architekt/projekt/eingang';
import { axonometrie } from '@/lib/architekt/projekt/axonometrie';
import { hausformAusUmgebung } from '@/lib/architekt/projekt/hausform';
import { WANDAUFBAUTEN, wandDicke } from '@/lib/architekt/projekt/wand';
import { AnsichtBild } from '@/components/architekt/Varianten';
import type { Bauprojekt } from '@/lib/architekt/projekt/typen';

import { kniestockVon } from '@/lib/architekt/projekt/dachgeschoss';

const T30 = Math.tan(Math.PI / 6);
const lindengarten = (dach: 'walm' | 'sattel'): Bauprojekt => {
  const f = fall('lindengarten');
  const v = variante(f.lage, f.recht, 'realistisch', { figuren: true });
  if ('grund' in v) throw new Error(v.grund);
  const p = bauprojekt(v, f.recht);
  if ('grund' in p) throw new Error(p.grund);
  return { ...p, haeuser: p.haeuser.map(h => ({ ...h, gestalt: { ...h.gestalt!, dach, neigung: 30 } })) };
};
const oben = (p: Bauprojekt) => Math.max(...p.haeuser[0].grundrisse.filter(g => g.geschoss.art === 'voll').map(g => g.geschoss.bis)) + kniestockVon(p.haeuser[0]);

describe('Dachmodell: Walmdach', () => {
  const p = lindengarten('walm');
  const m = dachmodell(p, p.wand ?? 0.4);
  const fl = m.fluegel[0];
  const z = m.teile.filter(t => t.art === 'ziegel').flatMap(t => t.punkte.map(q => q[2]));
  it('vier Flächen gleicher Neigung; Traufe 0.40 m vor der Wand, entsprechend tiefer; First über der halben Tiefe', () => {
    expect(m.teile.filter(t => t.art === 'ziegel')).toHaveLength(4);
    expect(fl.art).toBe('walm');
    expect(Math.min(...z)).toBeCloseTo(oben(p) - T30 * VORDACH_DACH, 6);
    expect(Math.max(...z)).toBeCloseTo(oben(p) + (T30 * fl.tiefe) / 2, 6);
    for (const t of m.teile.filter(x => x.art === 'ziegel')) expect(t.normale[2]).toBeCloseTo(Math.cos(Math.PI / 6), 6);
  });
  it('der First ist um die Tiefe kürzer als das Haus (Walm an beiden Enden)', () => {
    const zf = Math.max(...z);
    const first = m.teile.filter(t => t.art === 'ziegel').flatMap(t => t.punkte.filter(q => Math.abs(q[2] - zf) < 1e-6));
    const ls = first.map(q => Math.hypot(q[0] - first[0][0], q[1] - first[0][1]));
    expect(Math.max(...ls)).toBeCloseTo(fl.laenge - fl.tiefe, 6);
  });
  it('Kamin auf dem First, 0.50 m darüber, nicht über einem Walm', () => {
    const k = m.teile.filter(t => t.art === 'kamin');
    expect(k.length).toBe(5);
    const kz = Math.max(...k.flatMap(t => t.punkte.map(q => q[2])));
    expect(kz).toBeCloseTo(fl.first + KAMIN.ueberFirst, 6);
    const mitte = k.flatMap(t => t.punkte).reduce((s, q) => [s[0] + q[0], s[1] + q[1]], [0, 0]).map(x => x / k.flatMap(t => t.punkte).length) as [number, number];
    expect(m.hoehe(mitte)).toBeCloseTo(fl.first, 2);
  });
  it('Ansicht: an der Längsseite ein Trapez, an der Stirnseite ein Dreieck, beide mit Traufe, kein Ortgang und kein Giebel', () => {
    const an = ansichten(p.haeuser[0], p.wand ?? 0.4);
    expect(an).toHaveLength(4);
    for (const a of an) {
      const flaechen = (a.dachTeile ?? []).filter(t => t.art === 'ziegel');
      expect(flaechen).toHaveLength(1);
      expect(flaechen[0].punkte.length).toBe(a.seite === 'vorn' || a.seite === 'hinten' ? 4 : 3);
      expect(flaechen[0].traufen.length).toBe(1);
      const { container } = render(<AnsichtBild a={a} wand={WANDAUFBAUTEN.putz} />);
      expect(container.querySelectorAll('[data-teil="traufe"]').length).toBe(1);
      expect(container.querySelectorAll('[data-teil="ortgang"], [data-teil="giebelwand"]').length).toBe(0);
    }
  });
});

describe('Dachmodell: Satteldach', () => {
  const p = lindengarten('sattel');
  const m = dachmodell(p, p.wand ?? 0.4);
  it('zwei Dachflächen, zwei Giebel aus Mauerwerk bis zum First', () => {
    expect(m.teile.filter(t => t.art === 'ziegel')).toHaveLength(2);
    const g = m.teile.filter(t => t.art === 'giebel');
    expect(g).toHaveLength(2);
    for (const t of g) expect(Math.max(...t.punkte.map(q => q[2]))).toBeCloseTo(m.fluegel[0].first, 6);
  });
  it('Lukarnen nur auf ihrer Dachfläche, unter dem First, zusammen höchstens ein Drittel der Länge', () => {
    expect(m.lukarnen.length).toBeGreaterThan(0);
    for (const l of m.lukarnen) expect(l.z1).toBeLessThan(m.fluegel[0].first);
    for (const s of ['vorn', 'hinten'] as const) expect(m.lukarnen.filter(l => l.seite === s).length * 1.4).toBeLessThanOrEqual(p.haeuser[0].koerper.laenge / 3 + 1e-9);
    for (const t of m.teile.filter(x => x.art.startsWith('lukarne'))) expect(t.auf).toBeGreaterThanOrEqual(0);
  });
  it('Axonometrie: Dach, Lukarnen, Kamin, Gesimse, Haustür und Vordach', () => {
    const axo = axonometrie(p), arten = new Set(axo.flaechen.map(f => f.art));
    for (const a of ['ziegel', 'kamin'] as const) expect(arten.has(a), a).toBe(true);
    // Die Haustür nur, wo ihre Fassade zum Betrachter schaut (eingang.ts, `blickWahl`).
    const n = p.haeuser.flatMap(h => eingaengeVon(h).map(e => fassadeLage(h, e.seite).n)), sichtbar = n.some(q => q[0] * axo.blick.e + q[1] * axo.blick.n > 1e-6);
    for (const a of ['tuer', 'vordach'] as const) expect(arten.has(a), a).toBe(sichtbar);
    if (p.haeuser[0].gestalt!.gesims) expect(arten.has('gesims')).toBe(true);
    // Lukarnen: Wand und Fenster der Lukarne auf der zugewandten Dachfläche.
    // Schaut keine Dachfläche mit Lukarnen zum Betrachter, bleiben ihre Fenster weg (25. Dezember: die Aussenräume der Wohnungen wählten eine andere Richtung).
    const vorn = m.lukarnen.filter(l => { const q = fassadeLage(p.haeuser[l.haus], l.seite).n; return q[0] * axo.blick.e + q[1] * axo.blick.n > 1e-6; }).length;
    if (vorn) expect(arten.has('blech') || arten.has('blechSchatten')).toBe(true);
    expect(arten.has('fenster')).toBe(true);
  });
});

describe('Dachmodell: Winkel (Maur, Tägernhügel 7)', () => {
  const f = ohneHauptseite('maurHang');
  const v = variante(f.lage, f.recht, 'realistisch', { figuren: true });
  if ('grund' in v) throw new Error(v.grund);
  // Unmittelbar geplant: als Variante steht der Winkel seit der fünften Abnahme nur als Satz da (vor dem Flügel wären 1.9 m aufzuschütten).
  const dicke = wandDicke(WANDAUFBAUTEN.putz), p = bauprojekt({ ...v, koerper: v.figuren!.find(x => x.art === 'winkel')!.koerper }, { ...f.recht, hausform: { ...hausformAusUmgebung(null, true), neigung: 30 } }, { wand: dicke });
  if ('grund' in p) throw new Error(p.grund);
  const s = { projekt: p, dicke };
  const m = dachmodell(s.projekt, s.dicke);
  it('zwei Flügel; der Flügel läuft mit offenem Ende in das Dach des Haupthauses bis zu dessen First', () => {
    expect(m.fluegel).toHaveLength(2);
    expect(m.fluegel.some(x => x.enden.includes('offen'))).toBe(true);
    // Gleich tief und gleich steil: beide Firste gleich hoch, bis auf den Versatz am Hang (Halbgeschoss).
    expect(s.projekt.haeuser[1].koerper.versatz).toBeCloseTo(3, 6);
    expect(m.fluegel[0].first - m.fluegel[1].first).toBeCloseTo(3, 6);
  });
  it('ein Dach ohne Lücke: über der ganzen Fuge liegt Dach, und keine Fläche liegt unter einer anderen', () => {
    const [a, b] = s.projekt.haeuser;
    const ring = (h: typeof a) => h.koerper.geschosse.find(g => g.art === 'voll')!.umriss;
    for (const h of [a, b]) for (const q of ring(h)) {
      const innen: [number, number] = [q[0] + (h.koerper.mitte[0] - q[0]) * 0.02, q[1] + (h.koerper.mitte[1] - q[1]) * 0.02];
      expect(m.hoehe(innen)).not.toBeNull();
    }
    // Je sichtbare Fläche Punkte in ihrem Inneren: dort ist sie das Dach (nichts liegt darüber).
    let geprueft = 0;
    for (const t of m.teile.filter(x => x.art === 'ziegel')) {
      const r = t.punkte.map(q => [q[0], q[1]] as [number, number]);
      const [n, p0] = [t.normale, t.punkte[0]];
      const zBei = (x: number, y: number) => p0[2] - (n[0] * (x - p0[0]) + n[1] * (y - p0[1])) / n[2];
      const xs = r.map(q => q[0]), ys = r.map(q => q[1]);
      for (let i = 1; i < 8; i++) for (let j = 1; j < 8; j++) {
        const x = Math.min(...xs) + ((Math.max(...xs) - Math.min(...xs)) * i) / 8, y = Math.min(...ys) + ((Math.max(...ys) - Math.min(...ys)) * j) / 8;
        let drin = false;
        for (let a = 0, b = r.length - 1; a < r.length; b = a++) if ((r[a][1] > y) !== (r[b][1] > y) && x < ((r[b][0] - r[a][0]) * (y - r[a][1])) / (r[b][1] - r[a][1]) + r[a][0]) drin = !drin;
        if (!drin) continue;
        const darueber = m.hoehe([x, y])! - zBei(x, y);
        // Der Vorstand der höheren Traufe steht frei über dem tieferen Dach: nur dort, 0.40 m vor der Wand des Haupthauses.
        if (t.haus === 1 && darueber > 0.5 && !enthaelt([[ring(a)]], [x, y])) { expect(zurGrenze([x, y], [[ring(a)]])).toBeLessThan(VORDACH_DACH + 0.01); continue; }
        expect(darueber).toBeLessThan(0.01);
        geprueft++;
      }
    }
    expect(geprueft).toBeGreaterThan(50);
  });
  it('die Ansicht zeigt die ganze Figur: Fassaden beider Häuser in derselben Richtung', () => {
    const an = ansichten(s.projekt.haeuser[0], s.dicke, null, s.projekt.haeuser);
    expect(an).toHaveLength(4);
    expect(an.filter(a => (a.nebenan ?? []).length > 0).length).toBeGreaterThanOrEqual(2);
  });
});
