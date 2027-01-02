/**
 * Was ein Haus von seinem Nachbarn unterscheidet (docs/hausformen.md, Abschnitt 9): der Kopfbau mit dem Giebel zur Strasse, der Quergiebel über dem
 * Wohnen unter dem Dach, und die Gliederung der Fassade. Zu jeder Messung ein Gegenfall.
 */
import { describe, expect, it } from 'vitest';
import { freigabe } from '@/lib/architekt/freigabe';
import { modellWidersprueche } from '@/lib/architekt/modellpruefung';
import { achsen } from '..';
import { ansicht, ansichtenVon, laedenPruefen } from '../ansicht';
import { dachmodell } from '../dach';
import { aufbauBreite, QUERGIEBEL } from '../dachgeschoss';
import { glb } from '../gltf';
import { kleidSatz, kleidVon, oberKleid } from '../kleid';
import { kopfbau } from '../sprache';
import type { Bauprojekt } from '../typen';
import { zierTafeln, zierVon } from '../zier';
import { gebaut, KOPFBAU } from './form-hilfe';

const giebelFenster = (p: Bauprojekt) => p.haeuser.flatMap(h => h.grundrisse.flatMap(g => g.wohnungen.flatMap(w => w.raeume.flatMap(r => r.fenster.filter(f => f.quergiebel).map(f => ({ f, g, r, h }))))));

describe('Kopfbau mit dem Giebel zur Strasse', () => {
  // Drei Vollgeschosse: mit sieben Wohnungen muss der Lift nicht bis unter das Dach (§ 239a PBG, neun an der Lindengartenstrasse 6).
  const { p, v } = gebaut({ voll: 3, teile: KOPFBAU, schlicht: true }), [a, b] = p.haeuser, gel = v.ort!.gelaende;

  it('der First des Teils, der tiefer ist als lang, steht quer; der andere stösst an seine Seite', () => {
    expect(a.gestalt?.firstQuer).toBe(true); expect(b.gestalt?.firstQuer).toBeFalsy();
    expect(kopfbau(p.haeuser.map(h => h.koerper), [0, 1])).toBe(0);
  });
  it('das Dachgeschoss ist gedreht geplant: niedrig an den Stirnen, hoch an den Traufseiten des Hauses', () => {
    const g = a.grundrisse.find(x => x.dachraum)!;
    expect(g.dachraum!.quer).toBe(true); expect(g.wohnungen.length).toBeGreaterThan(0);
    for (const w of g.wohnungen) for (const r of w.raeume) for (const f of r.fenster) if (f.seite === 'vorn' || f.seite === 'hinten') expect(f.dach, `${r.name}: vorn und hinten steht der Giebel`).toBe('giebel');
  });
  it('Plan, Ansichten, Schnitte, Axonometrie und Modell zeigen dieselbe Firstrichtung, und jede Zeichnung ist freigegeben', () => {
    const { inLandesnetz } = achsen(a.koerper), T = a.koerper.tiefe, L = a.koerper.laenge, giebel = dachmodell(p, p.wand).teile.filter(t => t.art === 'giebel' && t.haus === 0);
    expect(giebel.length).toBeGreaterThan(0);
    const [q, r] = [inLandesnetz([L / 2, 0]), inLandesnetz([L / 2, T])], l = Math.hypot(r[0] - q[0], r[1] - q[1]), n = [(r[0] - q[0]) / l, (r[1] - q[1]) / l];
    for (const t of giebel) expect(Math.abs(t.normale[0] * n[0] + t.normale[1] * n[1])).toBeGreaterThan(0.99);
    expect(ansicht(a, 'vorn', p.wand!, gel, 0).dachform).toMatchObject({ art: 'sattel' });
    expect(freigabe(p, v).gruende.map(x => x.satz)).toEqual([]);
    expect(modellWidersprueche(glb(p, { gel, grundstueck: v.baufeld.grundstueck }), p, gel)).toEqual([]);
  });
  it('Gegenfall: bringt das Dach längs mit seinem Quergiebel über 1 % mehr Hauptnutzfläche, bleibt der First längs, und der Quergiebel steht zur Strasse', () => {
    const q = gebaut({ voll: 3, teile: KOPFBAU }).p;
    expect(q.haeuser.some(h => h.gestalt?.firstQuer)).toBe(false); expect(giebelFenster(q).length).toBe(1); expect(q.flaechen.HNF).toBeGreaterThan(p.flaechen.HNF * 1.01);
  });
  it('Gegenfall: muss der Lift bis unter das Dach (neun Wohnungen), ist unter der gedrehten Schräge kein Platz für ihn, und der First bleibt längs', () => {
    const q = gebaut({ teile: KOPFBAU, schlicht: true }).p;
    expect(q.wohnungen.length).toBe(9); expect(q.haeuser.some(h => h.gestalt?.firstQuer)).toBe(false);
  });
});

describe('Quergiebel über dem Wohnen', () => {
  const { p, v } = gebaut(), da = giebelFenster(p);
  it('steht an der Traufe vor einem Wohnen, mit Masse und Anteil der Aufbauten', () => {
    expect(da.length).toBeGreaterThan(0);
    for (const { f, r, h } of da) {
      expect(r.art).toBe('wohnen'); expect(['vorn', 'hinten']).toContain(f.seite);
      expect(f.quergiebel![1] - f.quergiebel![0]).toBeLessThanOrEqual(QUERGIEBEL.breiten[0] + 0.01);
      expect(f.quergiebel![0]).toBeGreaterThan(0); expect(f.quergiebel![1]).toBeLessThan(h.koerper.laenge);
    }
    for (const h of p.haeuser) for (const s of ['vorn', 'hinten'] as const) expect(h.grundrisse.flatMap(g => (g.dachraum ? g.wohnungen.flatMap(w => w.raeume.flatMap(r => r.fenster.filter(f => f.seite === s && f.dach === 'lukarne'))) : [])).reduce((t, f) => t + aufbauBreite(f), 0)).toBeLessThanOrEqual(h.koerper.laenge / 3 + 0.05);
  });
  it('das Dach trägt ihn an derselben Stelle wie der Plan, und die Freigabe misst ihn', () => {
    const teile = dachmodell(p, p.wand).teile.filter(t => t.quer);
    expect(teile.some(t => t.art === 'lukarneWand')).toBe(true); expect(teile.some(t => t.art === 'lukarneDach')).toBe(true);
    expect(freigabe(p, v).frei).toBe(true);
  });
  it('vor seinem Glas liegt kein Feld und keine Gliederung, auch nicht im Modell', () => {
    const gel = v.ort!.gelaende;
    for (const { f, g, h } of da) {
      const a = ansichtenVon(p, h, gel).find(x => x.seite === f.seite)!, [x0, x1] = f.quergiebel!, [u0, u1] = f.seite === 'vorn' ? [x0, x1] : [h.koerper.laenge - x1, h.koerper.laenge - x0];
      for (const q of [...ansicht(h, a.seite, p.wand!, gel, 0).zier, ...ansicht(h, a.seite, p.wand!, gel, 0).ruhefelder]) if (q.u0 < u1 - 0.01 && q.u1 > u0 + 0.01) expect(q.z1).toBeLessThanOrEqual(g.geschoss.von + 0.01);
    }
    expect(modellWidersprueche(glb(p, { gel, grundstueck: v.baufeld.grundstueck }), p, gel)).toEqual([]);
  });
  it('ohne ihn (`ohneQuergiebel`), und in der Kernzone, steht keiner; er kostet nie Wohnfläche', () => {
    const { p: q } = gebaut({ regeln: { zone: 'Kernzone', kuerzel: 'K' } as never });
    expect(giebelFenster(q)).toHaveLength(0);
    const hnf = (x: Bauprojekt) => x.haeuser.flatMap(h => h.grundrisse.filter(g => g.dachraum).flatMap(g => g.wohnungen)).reduce((t, w) => t + w.hnf, 0);
    expect(hnf(p)).toBeGreaterThanOrEqual(hnf(q) - 0.05);
  });
});

describe('Gliederung der Fassade', () => {
  const { p, v } = gebaut({ flach: true }), gel = v.ort!.gelaende;
  it('jedes Haus trägt ein Motiv, und der Satz nennt es mit dem Grund', () => {
    const k = kleidVon(p.haeuser[0], p.wand);
    expect(k.bild).toBeTruthy(); expect(k.bildSatz).toMatch(/weil|wie am/);
    expect(kleidSatz(p.haeuser, p.wand)).toContain(k.bildSatz!);
  });
  it('kein Feld liegt über einem Fenster, und keines im obersten Geschoss mit eigenem Stoff', () => {
    for (const h of p.haeuser) for (const a of ansichtenVon(p, h, gel)) {
      const oben = a.geschosse.find(g => g.attika)?.z0 ?? Infinity;
      for (const z of a.zier) {
        expect(z.z1, `${h.name} ${a.seite} ${z.art}`).toBeLessThanOrEqual(oben + 0.01);
        if (z.art === 'fasche' || z.art === 'eingang' || z.art === 'turm') continue;
        for (const f of a.fenster) expect(z.u0 < f.u1 - 0.02 && z.u1 > f.u0 + 0.02 && z.z0 < f.z1 - 0.02 && z.z1 > f.z0 + 0.02, `${h.name} ${a.seite} ${z.art}`).toBe(false);
      }
    }
  });
  it('unter dem Flachdach trägt das Attika oder das oberste Geschoss einen eigenen Stoff, unter dem Schrägdach nicht', () => {
    for (const h of p.haeuser) expect(oberKleid(h, { ...kleidVon(h, p.wand), stoff: 'putz' })).toBe([...h.grundrisse].sort((x, y) => y.geschoss.bis - x.geschoss.bis)[0].kurz);
    const s = gebaut().p; for (const h of s.haeuser) expect(oberKleid(h, kleidVon(h, s.wand))).toBeUndefined();
  });
  it('Schiebeläden hängen beidseits und an zwei Dritteln der Fenster einer Fassade, oder gar nicht', () => {
    const k = { ...kleidVon(p.haeuser[0], p.wand), bild: 'laden' as const }, f = (u0: number, u1: number) => ({ u0, u1, z0: 0.9, z1: 2.5, raum: 'zimmer' as const, raumhoch: false });
    const laeden = (fenster: ReturnType<typeof f>[]) => zierVon({ seite: 'vorn', richtung: 'Ansicht Süd', breite: 12, geschosse: [{ u0: 0, u1: 12, z0: 0, z1: 3 }], fenster, loggien: [], balkone: [], eingaenge: [], eg: 0 } as never, p.haeuser[0], k).filter(q => q.art === 'laden');
    expect(laeden([f(2, 3.8), f(7, 8.8)]).map(q => q.u1 - q.u0).every(b => Math.abs(b - 0.9) < 1e-9)).toBe(true); expect(laeden([f(2, 3.8), f(7, 8.8)])).toHaveLength(4);
    // Gegenfälle: am Fenster neben der Hausecke ist links kein Platz (vorher hing dort einer rechts), und von dreien hat nur eines Platz.
    expect(laeden([f(0.2, 2), f(4.1, 5.9)])).toHaveLength(0); expect(laeden([f(0.2, 2), f(2.3, 4.1), f(6, 7.8)])).toHaveLength(0);
  });
  it('wer Schiebeläden nennt, zeigt mindestens zwei Paare; sonst trägt das Haus Einfassungen, und der Satz sagt es', () => {
    const q = gebaut({ voll: 2 }), zahl = (x: Bauprojekt) => x.haeuser.map(h => ansichtenVon(x, h, q.v.ort!.gelaende).flatMap(a => a.zier).filter(z => z.art === 'laden').length);
    q.p.haeuser.forEach((h, i) => { if (h.gestalt!.kleid!.bild === 'laden') expect(zahl(q.p)[i]).toBeGreaterThanOrEqual(4); else expect(h.gestalt!.kleid!.bildSatz ?? '').not.toMatch(/^Schiebeläden/); });
    // Gegenfall: ohne ein Fenster, neben dem Platz ist, bleibt kein Satz über Läden stehen.
    const x = structuredClone(q.p); x.haeuser[0].gestalt!.kleid = { ...x.haeuser[0].gestalt!.kleid!, bild: 'laden', bildSatz: 'Schiebeläden' };
    for (const r of x.haeuser[0].grundrisse.flatMap(g => g.wohnungen.flatMap(w => w.raeume))) r.fenster = [];
    laedenPruefen(x.haeuser, x.wand!, q.v.ort!.gelaende);
    expect(x.haeuser[0].gestalt!.kleid!.bild).toBe('fasche'); expect(kleidSatz(x.haeuser, x.wand)).not.toContain('Schiebeläden an');
  });
  it('ein Trakt hat keinen eigenen Kamin, das Haus daneben schon', () => {
    const q = structuredClone(gebaut().p), zahl = () => new Set(dachmodell(q, q.wand).teile.filter(t => t.art === 'kamin').map(t => t.haus)).size, vorher = zahl();
    expect(vorher).toBe(2); q.haeuser[1].koerper.erschliessung = { rolle: 'trakt', wirt: q.haeuser[0].koerper.mitte };
    expect(zahl()).toBe(1);
  });
  it('als Tafel im Modell bleibt jede Öffnung offen', () => {
    const q = { u0: 0, u1: 4, z0: 0, z1: 3 }, f = { u0: 1, u1: 2, z0: 1, z1: 2 }, l = zierTafeln(q, [f]);
    expect(l.reduce((t, r) => t + (r.u1 - r.u0) * (r.z1 - r.z0), 0)).toBeCloseTo(11, 6);
    for (const r of l) expect(r.u0 < 2 && r.u1 > 1 && r.z0 < 2 && r.z1 > 1).toBe(false);
  });
});
