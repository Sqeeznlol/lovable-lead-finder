/**
 * Jede Zeichnung zeigt ein Haus, wie es gebaut wird (24. Dezember, Julian), an Lachen 151 und Kloten
 * Lindengartenstrasse 6 mit der gemessenen Umgebung (umgebung/lachen.json, umgebung/kloten.json).
 *
 *  - Lachen: 7 flache gegen 7 geneigte Nachbardächer, also Flachdach mit Attika, und das steht als Grund beim Haus.
 *    In den Ansichten lag der Dachrand des Attikas über die ganze Fassade in der Luft (ein Strich 0.30 m über dem
 *    Attikadach, auch neben dem Attika); jetzt sitzt jeder Dachrand auf seinem Geschoss.
 *  - Kloten: Satteldach wie 14 von 20 Nachbarn. Die Visualisierung (Three.js) nimmt das Dach aus demselben Dachmodell
 *    wie Ansicht und Axonometrie; es liegt auf den Mauern (die Dachfläche geht an der Aussenwand durch die Oberkante
 *    des obersten Vollgeschosses), das Dachgeschoss steht nicht als Kiste darüber.
 */
import { kniestockVon } from '@/lib/architekt/projekt/dachgeschoss';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { volumenstudie } from '@/lib/architekt/studie';
import { variante } from '@/lib/architekt/volumen';
import { bauprojekt } from '@/lib/architekt/projekt';
import { ansichten } from '@/lib/architekt/projekt/ansicht';
import { umgebungMessen, type UmgebungRoh } from '@/lib/architekt/umgebung';
import { hausformAusUmgebung } from '@/lib/architekt/projekt/hausform';
import { VORDACH_DACH } from '@/lib/architekt/projekt/dach';
import { szenenPlan } from '@/lib/architekt/visualisierung/plan';
import type { Bauprojekt } from '@/lib/architekt/projekt/typen';
import type { Variante } from '@/lib/architekt/typen';
import { fall } from './faelle';

const lies = (n: string) => JSON.parse(readFileSync(join(__dirname, n), 'utf8'));
const umgebung = (n: string) => umgebungMessen(lies(`umgebung/${n}.json`) as UmgebungRoh);

let lachen: { p: Bauprojekt; v: Variante };
let kloten: { p: Bauprojekt; v: Variante };
beforeAll(() => {
  const f = lies('faelle/lachen-zuercherstrasse-16.json');
  const w2 = f.zonen[0].regeln;
  const zonen = f.zonen.map((z: { regeln: typeof w2; anteil: number; umriss: never }) => ({ name: z.regeln.abkuerzung ?? '', anteil: z.anteil, gerechnet: z.regeln.bezeichnung === w2.bezeichnung, regeln: z.regeln, umriss: z.umriss }));
  const st = volumenstudie(f.lage, w2, 'SZ', w2.gemeinde, { dazu: [], zonen });
  const v = st.varianten.find(x => !('grund' in x) && x.art === 'realistisch') as Variante;
  const p = bauprojekt(v, { ...st.recht, kanton: 'SZ', hausform: hausformAusUmgebung(umgebung('lachen')) });
  if ('grund' in p) throw new Error(p.grund);
  lachen = { p, v };
  const k = fall('lindengarten');
  const vk = variante(k.lage, k.recht, 'realistisch', { figuren: true });
  if ('grund' in vk) throw new Error(vk.grund);
  const pk = bauprojekt(vk, { ...k.recht, hausform: hausformAusUmgebung(umgebung('kloten')) });
  if ('grund' in pk) throw new Error(pk.grund);
  kloten = { p: pk, v: vk };
}, 120000);

describe('Lachen 151: Flachdach mit Attika, begründet und gebaut gezeichnet', () => {
  it('jedes Haus nennt den Grund: 7 flache gegen 7 geneigte Nachbardächer, keine Mehrheit für ein Schrägdach', () => {
    expect(lachen.p.haeuser.length).toBeGreaterThan(1);
    for (const h of lachen.p.haeuser) {
      expect(h.gestalt?.dach).toBe('flach');
      expect(h.gestalt?.grund).toMatch(/Flachdach mit Attika: 7 flache gegen 7 geneigte Dächer unter 14 Nachbarn/);
      expect(h.gestalt?.grund).toMatch(/Gleichstand, also keine Mehrheit für ein Schrägdach/);
      expect(h.gestalt?.quellen.map(q => q.text).join(' ')).toMatch(/swissBUILDINGS3D/);
    }
  });

  it('ohne gemessene Umgebung kein Satz über Nachbarn', () => {
    const p = bauprojekt(lachen.v, { zone: 'Wohnzone 2', kuerzel: 'W2', kanton: 'SZ', hausform: hausformAusUmgebung(null) });
    if ('grund' in p) throw new Error(p.grund);
    for (const h of p.haeuser) expect(h.gestalt?.grund).not.toMatch(/Nachbarn/);
  });

  it('jeder Dachrand sitzt auf einem Geschoss und ist nicht breiter als es; das Attika trägt seinen eigenen', () => {
    let attika = 0, seiten = 0;
    for (const h of lachen.p.haeuser) for (const a of ansichten(h, lachen.p.wand ?? 0.4, null, lachen.p.haeuser)) {
      const raender = a.dachraender ?? [];
      expect(raender.length).toBeGreaterThan(0);
      for (const r of raender) {
        const unter = a.geschosse.filter(g => Math.abs(g.z1 - r.z0) < 0.01 && g.u0 <= r.u0 + 0.01 && g.u1 >= r.u1 - 0.01);
        expect(unter.length).toBeGreaterThan(0);
        expect(r.z1 - r.z0).toBeCloseTo(0.3, 6);
      }
      // Der oberste Rand liegt auf dem obersten Geschoss und ist so breit wie es (vorher: ganze Fassade).
      const oben = a.geschosse.reduce((x, g) => (g.z1 > x.z1 ? g : x));
      const r = raender.find(x => Math.abs(x.z0 - oben.z1) < 0.01)!;
      expect(r.u1 - r.u0).toBeCloseTo(oben.u1 - oben.u0, 6);
      expect(r.z1).toBeCloseTo(a.dach, 6);
      if (h.grundrisse.some(g => g.geschoss.art === 'attika')) attika++;
      if (a.seite === 'anfang' || a.seite === 'ende') seiten += (a.gelaender ?? []).length;
    }
    expect(attika).toBeGreaterThan(0);
    // An der Stirnseite steht das Geländer der Terrasse neben dem schmaleren Attika.
    expect(seiten).toBeGreaterThan(0);
  });

  it('Visualisierung: Flachdach ohne Schrägdachflächen', () => {
    expect(szenenPlan(lachen.p, lachen.v).dachTeile).toEqual([]);
  });
});

describe('Kloten Lindengartenstrasse 6: Satteldach in der Visualisierung, auf den Mauern', () => {
  it('jedes Haus mit Schrägdach hat Ziegelflächen; Traufe unter der Mauerkrone, First darüber', () => {
    const plan = szenenPlan(kloten.p, kloten.v);
    const k0 = kloten.p.haeuser[0].koerper.kote ?? 0;
    kloten.p.haeuser.forEach((h, i) => {
      expect(h.gestalt?.dach).toBe('sattel');
      const dz = (h.koerper.kote ?? k0) - k0;
      const krone = Math.max(...h.grundrisse.filter(g => g.geschoss.art === 'voll').map(g => g.geschoss.bis)) + dz;
      const ziegel = plan.dachTeile.filter(t => t.haus === i && t.art === 'ziegel');
      expect(ziegel.length).toBeGreaterThanOrEqual(2);
      const z = ziegel.flatMap(t => t.punkte.map(q => q[2]));
      // Die Traufe hängt um den Vorstand mal die Neigung unter der Mauerkrone: das Dach liegt auf dem Kniestock, ohne Spalt.
      expect(Math.min(...z)).toBeCloseTo(krone + kniestockVon(h) - Math.tan((h.gestalt!.neigung! * Math.PI) / 180) * VORDACH_DACH, 2);
      expect(Math.max(...z)).toBeGreaterThan(krone + 2);
      // Kein Dachgeschoss als Kiste über der Mauerkrone.
      expect(plan.teile.filter(t => t.haus === i).every(t => t.q.bis <= krone + 0.01)).toBe(true);
      expect(plan.daecher.filter(d => d.haus === i).every(d => d.hoehe <= krone + 0.01)).toBe(true);
    });
    expect(plan.dachTeile.some(t => t.art === 'giebel')).toBe(true);
  });
});

describe('Maur Tägernhügel 7: am Hang steht das Haus in der Visualisierung auf dem Gelände', () => {
  it('Sockel unter dem untersten Geschoss bis unter das tiefste Gelände an den Ecken; kein Spalt mehr talseitig', () => {
    const m = fall('maurHang');
    const v = variante(m.lage, m.recht, 'realistisch', { figuren: true });
    if ('grund' in v) throw new Error(v.grund);
    const p = bauprojekt(v, { ...m.recht, hausform: hausformAusUmgebung(umgebung('maur')) });
    if ('grund' in p) throw new Error(p.grund);
    const plan = szenenPlan(p, v);
    expect(Math.hypot(...plan.hang)).toBeGreaterThan(0.05);
    // Seit das Haus nach der Fassadenhöhe tiefer steht (volumen.ts), reicht der Keller selbst bis unter das Gelände.
    for (const t of plan.teile.filter(x => Math.abs(x.q.von - Math.min(...plan.teile.map(y => y.q.von))) < 0.01)) for (const [x, n] of [t.q.a, t.q.b]) expect(plan.sockel.length > 0 || t.q.von < plan.hang[0] * x + plan.hang[1] * n).toBe(true);
    for (const k of plan.sockel) {
      const fuss = Math.min(...plan.teile.filter(t => t.haus === k.haus).map(t => t.q.von));
      expect(k.bis).toBeCloseTo(fuss, 6);
      for (const [x, n] of k.ring) expect(k.von).toBeLessThan(plan.hang[0] * x + plan.hang[1] * n - 0.15);
    }
  });
});
