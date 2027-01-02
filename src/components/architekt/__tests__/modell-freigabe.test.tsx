/**
 * Das 3D-Modell in der Freigabe, und neue Bauteile in jeder Zeichnung (26. Dezember, nach dem Zusammenführen der zwei Arbeiten zur sechsten
 * Abnahme): Stützmauern und Loggia im Giebel standen im Plan, in den Schnitten und in der Axonometrie, aber nicht im 3D-Modell, die Mauern
 * nicht in den Ansichten, Glas und Geländer der Giebelloggia nicht im Planset. Je Punkt ein Test, der am Stand davor rot ist.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AnsichtBild } from '@/components/architekt/Varianten';
import { kleidVon } from '@/lib/architekt/projekt/kleid';
import { auftragRechnen, type Ergebnis } from '@/components/architekt/plan';
import { planset } from '@/components/architekt/planset';
import { mauernInAnsicht } from '@/lib/architekt/bildpruefung';
import { freigabe } from '@/lib/architekt/freigabe';
import { glbLesen, modellWidersprueche } from '@/lib/architekt/modellpruefung';
import { bauprojekt } from '@/lib/architekt/projekt';
import { ansichtenVon } from '@/lib/architekt/projekt/ansicht';
import { glb } from '@/lib/architekt/projekt/gltf';
import { mauernVon } from '@/lib/architekt/projekt/stuetzmauer';
import { WANDAUFBAUTEN } from '@/lib/architekt/projekt/wand';
import type { Lage } from '@/lib/architekt/typen';
import { regelnAusZh } from '@/lib/machbarkeit-daten';
import { zuerich, type Pruefling } from '@/lib/architekt/projekt/__tests__/begehbar-faelle';

vi.mock('@/lib/architekt/huelle-weiche', () => ({ HUELLE_GEPRUEFT: true, STADT_GEPRUEFT: true }));
/** Was die Datei weglässt: je Test gesetzt, sonst die echte. */
const weg = vi.hoisted(() => ({ art: null as string | null }));
vi.mock('@/lib/architekt/projekt/gltf', async original => {
  const echt = await original<typeof import('@/lib/architekt/projekt/gltf')>();
  return { ...echt, glb: (...a: Parameters<typeof echt.glb>) => (weg.art ? ohne(echt.glb(...a), weg.art) : echt.glb(...a)) };
});
afterEach(() => { weg.art = null; });

/** Dieselbe Datei ohne die Knoten einer Art. */
function ohne(b: ArrayBuffer, art: string): ArrayBuffer {
  const n = new DataView(b).getUint32(12, true), json = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 20, n))), neu = b.slice(0), u = new Uint8Array(neu, 20, n);
  u.fill(0x20); u.set(new TextEncoder().encode(JSON.stringify({ ...json, nodes: json.nodes.filter((k: { extras?: { art?: string } }) => k.extras?.art !== art) })));
  return neu;
}

const merken = (f: () => Pruefling[]) => { let r: Pruefling[] | undefined; return () => (r ??= f().filter(x => x.recht)); };
const kehlhof = merken(zuerich('maur', 'maur', 'kehlhof', true)), neubrunnen = merken(zuerich('neubrunnen', 'kloten', undefined, true)), maurHang = merken(zuerich('maurHang', 'maur')), hangFlach = merken(zuerich('maurHang', null, 'maurHang flach'));
const gelVon = (x: Pruefling) => x.v.ort?.gelaende ?? null, datei = (x: Pruefling) => glb(x.p, { gel: gelVon(x), grundstueck: x.v.baufeld.grundstueck });
const frei = (l: Pruefling[]) => l.filter(x => x.p.freigabe!.frei);

describe('Stützmauern', () => {
  it.each([['Kehlhofstrasse 22, Maur', kehlhof], ['Tägernhügel 7, Maur', () => [...maurHang(), ...hangFlach()]]] as const)('%s: jede Mauer steht im 3D-Modell, mit ihrer Höhe; fehlt eine, ist es ein Widerspruch', (_, f) => {
    // Am Tägernhügel stand in der freien Variante nur die Mauer 0.3 m vor der Hauswand; seit dort aufgefüllt wird (mauer-haus.ts), hat nur noch eine gesperrte eine Mauer,
    // und seit das Haus wegen der Abgrabung höher steht (28. Dezember), nur noch die mit Flachdach.
    const x = [...frei(f()), ...f()].find(y => mauernVon(y.p.haeuser[0].koerper).length)!, k = x.p.haeuser[0].koerper, b = datei(x), oben = glbLesen(b).filter(d => d.art === 'stuetzmauer').flatMap(d => d.p.map(q => q[1]));
    expect(Math.max(...oben)).toBeCloseTo(Math.max(...mauernVon(k).flatMap(w => w.punkte.map(q => q.o))) - k.kote!, 2);
    expect(modellWidersprueche(b, x.p, gelVon(x))).toEqual([]);
    expect(modellWidersprueche(ohne(b, 'stuetzmauer'), x.p, gelVon(x)).join()).toMatch(/fehlt eine Stützmauer/);
  }, 900_000);

  it('neben dem Haus steht die Mauer in der Ansicht, das Gelände läuft nicht als Steilböschung daran vorbei', () => {
    let n = 0;
    // Mit Dach steht am Tägernhügel seit dem 27. Dezember ein kleineres Haus, vor dem keine Mauer mehr zu sehen ist; mit Flachdach ist eine da.
    for (const x of [...frei(maurHang()), ...frei(kehlhof()), ...frei(hangFlach())]) {
      expect(mauernInAnsicht(x.p, gelVon(x)), x.name).toEqual([]);
      for (const a of ansichtenVon(x.p, x.p.haeuser[0], gelVon(x))) {
        // Kein Stück der Geländelinie steiler als 1.6 auf mehr als 0.40 m, ausser an einer Mauer.
        a.profil!.slice(1).forEach((q, i) => { const p = a.profil![i], d = Math.abs(q[1] - p[1]); if (d > 0.4 && d > 1.6 * (q[0] - p[0])) expect(a.mauern!.some(m => m.t > p[0] - 0.05 && m.t < q[0] + 0.05), `${x.name}, Ansicht ${a.richtung} bei ${q[0].toFixed(1)} m`).toBe(true); });
        if (!a.mauern?.length) continue;
        const { container, unmount } = render(<AnsichtBild a={a} />);
        expect(container.querySelectorAll('[data-teil="stuetzmauer"]')).toHaveLength(a.mauern.length);
        n += a.mauern.length; unmount();
      }
    }
    expect(n).toBeGreaterThan(1);
  }, 900_000);
});

describe('Neubrunnenstrasse 15, Kloten', () => {
  it('die Loggia im Giebel zeigt in der Ansicht das Glas des Grundrisses, im Planset Glas und Geländer', () => {
    const x = frei(neubrunnen()).find(y => ansichtenVon(y.p, y.p.haeuser[0], gelVon(y)).some(a => a.dachTeile?.some(t => t.art === 'giebelLoggia')))!, raeume = x.p.haeuser[0].grundrisse.find(g => g.dachraum)!.wohnungen.flatMap(w => w.raeume);
    const breiten = raeume.flatMap(r => r.fenster).filter(f => f.seite === 'loggia').map(f => Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]));
    let n = 0;
    for (const a of ansichtenVon(x.p, x.p.haeuser[0], gelVon(x))) for (const t of a.dachTeile ?? []) if (t.art === 'giebelLoggia' && Math.max(...t.punkte.map(q => q[0])) - Math.min(...t.punkte.map(q => q[0])) > 0.3) {
      expect(breiten.some(b => Math.abs(b - (t.glas!.u1 - t.glas!.u0)) < 0.01), `${a.richtung}: Glas ${(t.glas!.u1 - t.glas!.u0).toFixed(2)} m`).toBe(true); n++;
    }
    expect(n).toBeGreaterThan(0);
    const { container, unmount } = render(<>{ansichtenVon(x.p, x.p.haeuser[0], gelVon(x)).map(a => <AnsichtBild key={a.richtung} a={a} />)}</>);
    expect(container.querySelectorAll('[data-teil="giebelloggiaglas"]')).toHaveLength(n);
    unmount();
    // Im Planset hat jedes Geländer die Farbe aus dem Kleid des Hauses: so viele wie Fenster und Loggien mit Geländer, dazu die im Giebel.
    const farbe = kleidVon(x.p.haeuser[0]).toene.gelaender.map(c => `${Number((c / 255).toFixed(2))}\\d?`).join(' ');
    const hell = (planset(x.p, x.v, 'Test').output().match(new RegExp(`${farbe} RG`, 'g')) ?? []).length;
    const ohneGiebel = ansichtenVon(x.p, x.p.haeuser[0], gelVon(x)).reduce((s, a) => s + a.loggien.length + a.fenster.filter(f => f.mitGelaender).length, 0);
    expect(hell).toBeGreaterThanOrEqual(ohneGiebel + n);
  }, 900_000);

  it.each([['vordach', /Vordach/], ['gelaender', /Geländer/]] as const)('Freigabe: ein Modell ohne %s sperrt die Variante', (art, satz) => {
    const x = frei(neubrunnen())[0];
    expect(freigabe(x.p, x.v).gruende).toEqual([]);
    weg.art = art;
    const f = freigabe(x.p, x.v);
    expect(f.frei).toBe(false);
    expect(f.gruende.map(g => g.regel)).toEqual(expect.arrayContaining(['modell']));
    expect(f.gruende.map(g => g.satz).join(' ')).toMatch(satz);
  }, 900_000);
});

it('die Messung des Modells schlägt an der Traufe nicht falsch an: Horgen, Rainweg 3, unter 37°', () => {
  // Ein Strahl des Rasters trifft dort die Unterseite des Dachs, einen Zentimeter unter dem Anschluss an die Wand: davor «in der Fassade ein Loch».
  const f = JSON.parse(readFileSync(join(__dirname, '../../../lib/architekt/__tests__/faelle/horgen-rainweg-3.json'), 'utf8')) as { zone: Record<string, unknown>; lage: Lage };
  const e = auftragRechnen({ lage: f.lage, zone: regelnAusZh(f.zone), dazu: [] }) as Extract<Ergebnis, { fehler: null }>, v = e.studie.varianten.find(x => !('grund' in x))!;
  if ('grund' in v) throw new Error(v.grund);
  const p = bauprojekt(v, { ...e.studie.recht, kanton: 'ZH', hausform: { dach: 'sattel', neigung: 37, satz: '', quelle: '' } } as never, {});
  if ('grund' in p) throw new Error(p.grund);
  const gel = v.ort?.gelaende ?? null, b = glb(p, { gel, grundstueck: v.baufeld.grundstueck });
  expect(modellWidersprueche(b, p, gel)).toEqual([]);
  expect(modellWidersprueche(ohne(b, 'aussenwand'), p, gel).join()).toMatch(/in der Fassade ein Loch/);
}, 900_000);
