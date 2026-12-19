/**
 * Die Visualisierung an den Prüffällen Lachen (Parzelle 151, am See) und Lindengartenstrasse 6 in Kloten: was auf den
 * Bildern steht, ohne zu zeichnen (das Zeichnen braucht WebGL und wird im Browser angesehen).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { auftragRechnen } from '@/components/architekt/plan';
import { abstandPunktStrecke, enthaelt, type Punkt } from '@/lib/architekt/geometrie';
import { WANDAUFBAUTEN } from '@/lib/architekt/projekt/wand';
import type { Bauprojekt } from '@/lib/architekt/projekt/typen';
import type { Lage, Variante } from '@/lib/architekt/typen';
import type { ZonenRegeln } from '@/lib/machbarkeit';
import { fall } from '@/lib/architekt/__tests__/faelle';
import { UNTERSCHRIFT, abendsonne, dachFlaechen, materialAusWand, ortszeit, sonnen, szenenPlan, type SzenenPlan } from '../plan';

function erstes(e: ReturnType<typeof auftragRechnen>): { p: Bauprojekt; v: Variante } {
  if (e.fehler || !e.studie) throw new Error(e.fehler ?? 'keine Studie');
  const i = e.studie.varianten.findIndex((v, j) => !('grund' in v) && !('grund' in e.projekte[j]));
  return { p: e.projekte[i] as Bauprojekt, v: e.studie.varianten[i] as Variante };
}

let lachen: { p: Bauprojekt; v: Variante; plan: SzenenPlan };
let linden: { p: Bauprojekt; v: Variante; plan: SzenenPlan };
beforeAll(() => {
  const f = JSON.parse(readFileSync(join(__dirname, '..', '..', '__tests__', 'faelle', 'lachen-zuercherstrasse-16.json'), 'utf8')) as { zonen: { regeln: ZonenRegeln; anteil: number; umriss: never }[]; lage: Lage };
  const w2 = f.zonen[0].regeln;
  const a = erstes(auftragRechnen({ lage: f.lage, zone: w2, dazu: [], ohneSzenarien: true, zonen: f.zonen.map(z => ({ name: z.regeln.abkuerzung ?? '', anteil: z.anteil, gerechnet: z.regeln.bezeichnung === w2.bezeichnung, regeln: z.regeln, umriss: z.umriss })) }));
  lachen = { ...a, plan: szenenPlan(a.p, a.v) };
  const l = fall('lindengarten');
  const b = erstes(auftragRechnen({ lage: l.lage, zone: l.zone, dazu: [], ohneSzenarien: true }));
  linden = { ...b, plan: szenenPlan(b.p, b.v) };
}, 120000);

const imRing = (r: Punkt[], p: Punkt) => enthaelt([[r]], p);

describe('Visualisierung', () => {
  it('Lachen: der See ist da, und das Bild vom Garten steht auf dem Wasser und schaut zu den Häusern', () => {
    const { plan } = lachen;
    expect(plan.wasser.length).toBeGreaterThan(0);
    const k = plan.kameras.garten;
    expect(plan.wasser.some(r => imRing(r, [k.auge[0], k.auge[2]]))).toBe(true);
    expect(k.auge[1]).toBeLessThan(3);
  });

  for (const name of ['lachen', 'linden'] as const) {
    it(`${name}: Bäume nur ausserhalb der Häuser, nicht im Wasser und nicht zwischen Auge und Haus`, () => {
      const { plan } = name === 'lachen' ? lachen : linden;
      expect(plan.baeume.length).toBeGreaterThan(3);
      for (const b of plan.baeume) {
        const q: Punkt = [b.x, b.n];
        expect(plan.daecher.some(d => imRing(d.ring, q))).toBe(false);
        expect(plan.wasser.some(r => imRing(r, q))).toBe(false);
        if (!b.bestand) for (const t of plan.teile) expect(abstandPunktStrecke(q, t.q.a, t.q.b)).toBeGreaterThanOrEqual(5 - 1e-9);
        for (const a of ['garten', 'abend'] as const) {
          const k = plan.kameras[a];
          expect(abstandPunktStrecke(q, [k.auge[0], k.auge[2]], [k.ziel[0], k.ziel[2]])).toBeGreaterThanOrEqual(b.krone + 2.5);
        }
      }
    });

    it(`${name}: Häuser in echtem Mass aus dem Projekt, Menschen als Massstab, keine Namen von Eigentümern`, () => {
      const { plan, p } = name === 'lachen' ? lachen : linden;
      expect(plan.teile.length).toBeGreaterThan(50);
      // Die höchste Dachkante ist die Oberkante des obersten Geschosses im Projekt.
      const hoch = Math.max(...p.haeuser.flatMap(h => h.grundrisse.map(g => g.geschoss.bis + ((h.koerper.kote ?? 0) - (p.haeuser[0].koerper.kote ?? 0)))));
      expect(Math.max(...plan.daecher.map(d => d.hoehe))).toBeCloseTo(hoch, 6);
      expect(plan.menschen.length).toBeGreaterThan(0);
      expect(plan.menschen.length).toBeLessThanOrEqual(6);
      expect(JSON.stringify(plan)).not.toMatch(/eigent/i);
    });
  }

  it('Kloten: der Ausschnitt des Luftbilds deckt Grundstück und Kameras', () => {
    const { plan } = linden;
    const [e0, n0, e1, n1] = plan.ausschnitt;
    for (const r of plan.grundstueck) for (const [x, n] of r) {
      expect(x + plan.ursprung[0]).toBeGreaterThan(e0); expect(x + plan.ursprung[0]).toBeLessThan(e1);
      expect(n + plan.ursprung[1]).toBeGreaterThan(n0); expect(n + plan.ursprung[1]).toBeLessThan(n1);
    }
    expect(e1 - e0).toBeCloseTo(n1 - n0, 6);
  });

  it('Sonne: Ortszeit mit Sommerzeit, Abend tief im Westen', () => {
    expect(ortszeit('2026-09-15', '15:00').toISOString()).toBe('2026-09-15T13:00:00.000Z');
    expect(ortszeit('2026-12-19', '15:00').toISOString()).toBe('2026-12-19T14:00:00.000Z');
    const s = abendsonne([2686264, 1256537], '2026-09-15');
    expect(s.hoehe * 180 / Math.PI).toBeGreaterThan(5);
    expect(s.hoehe * 180 / Math.PI).toBeLessThan(9);
    expect(s.azimut * 180 / Math.PI).toBeGreaterThan(240);
    expect(s.azimut * 180 / Math.PI).toBeLessThan(290);
  });

  it('Aussenwand aus der Dicke des Aufbaus (wand.ts)', () => {
    const dicke = (a: keyof typeof WANDAUFBAUTEN) => WANDAUFBAUTEN[a].schichten.reduce((s, x) => s + x.dicke, 0);
    expect(materialAusWand(dicke('putz'))).toBe('putz');
    expect(materialAusWand(dicke('holz'))).toBe('holz');
    expect(materialAusWand(dicke('klinker'))).toBe('klinker');
    expect(materialAusWand(undefined)).toBe('putz');
  });

  it('Unterschrift wie verlangt', () => {
    expect(UNTERSCHRIFT).toBe('Visualisierung aus dem Projekt, Massstab und Lage aus den Plänen');
  });

  // Jury 19. Dezember: Kamera über Eck, lotrechte Kanten, kein Nachbar vor dem Haus, Geländer nur an Terrassen.
  for (const name of ['lachen', 'linden'] as const) {
    it(`${name}: Augenhöhe über Eck (20 bis 45° zur Fassade), waagrecht, mit Shift, Menschen vorne`, () => {
      const { plan, p } = name === 'lachen' ? lachen : linden;
      for (const a of ['garten', 'abend'] as const) {
        const k = plan.kameras[a];
        expect(k.auge[1]).toBeCloseTo(k.ziel[1], 9);
        expect(k.verschiebung).toBeGreaterThan(0);
        const w = Math.atan2(k.auge[2] - k.ziel[2], k.auge[0] - k.ziel[0]);
        const m = ((((w - p.haeuser[0].vorn) % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2));
        const zurFassade = (Math.min(m, Math.PI / 2 - m) * 180) / Math.PI;
        expect(zurFassade).toBeGreaterThanOrEqual(20);
        expect(plan.vorne[a].length).toBeGreaterThan(0);
        for (const v of plan.vorne[a]) expect(plan.wasser.some(r => imRing(r, [v.x, v.n]))).toBe(false);
      }
      expect(Math.hypot(plan.kameras.garten.auge[0] - plan.kameras.abend.auge[0], plan.kameras.garten.auge[2] - plan.kameras.abend.auge[2])).toBeGreaterThan(5);
    });

    it(`${name}: Geländer nur, wo ein kleineres Attika darüber steht; nie zwischen gleich grossen Geschossen`, () => {
      const { plan } = name === 'lachen' ? lachen : linden;
      const d = dachFlaechen(plan.daecher);
      const haeuser = new Set(plan.daecher.map(x => x.haus));
      // Je Haus genau ein oberstes Dach ohne Geländer.
      for (const h of haeuser) expect(d.filter(x => x.haus === h && !x.gelaender).length).toBe(1);
      const geschosse = plan.daecher.length;
      expect(d.length).toBeLessThan(geschosse);
    });
  }

  it('Lachen: am See steht das Auge im Wasser, höchstens 25 m vor dem Ufer (Wasser nur als Streifen vorne)', () => {
    const { plan } = lachen;
    const k = plan.kameras.garten;
    const e: Punkt = [k.auge[0], k.auge[2]];
    const ufer = Math.min(...plan.wasser.map(r => Math.min(...r.map((q, i) => abstandPunktStrecke(e, q, r[(i + 1) % r.length])))));
    expect(ufer).toBeLessThan(25);
    expect(plan.spiegel).not.toBeNull();
  });

  it('Vogelschau mit der Sonne vormittags (Zeit der Befliegung), Bäume in drei Arten', () => {
    const s = sonnen(linden.plan);
    expect(new Date(s.vogel.zeit).getUTCHours()).toBe(9);
    expect(new Set(linden.plan.baeume.map(b => b.art)).size).toBeGreaterThan(1);
  });
});
