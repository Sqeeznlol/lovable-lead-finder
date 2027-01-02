/**
 * Das 3D-Modell zeigt das Haus der Ansichten (26. Dezember; sechste Abnahme: 66 von 66 Modellen ohne Haustür, Flachdachhäuser ohne Dach,
 * Loggien ohne Rückwand, Balkone 0.30 m zu hoch). Gemessen wird die fertige Datei; je Mangel der Abnahme ein Gegenfall, den die Prüfung findet.
 */
import { describe, expect, it } from 'vitest';
import { glb } from '../projekt/gltf';
import { ansicht } from '../projekt/ansicht';
import { zuerich, type Pruefling } from '../projekt/__tests__/begehbar-faelle';
import { glbLesen, modellWidersprueche } from '../modellpruefung';

const umfeld = (x: Pruefling) => ({ gel: x.v.ort?.gelaende ?? null, grundstueck: x.v.baufeld.grundstueck }), gelVon = (x: Pruefling) => x.v.ort?.gelaende ?? null;
const merken = (f: () => Pruefling[]) => { let r: Pruefling[] | undefined; return () => (r ??= f()); };
// Doppelhaus unter einem Satteldach, Flachdach mit Attika, Haus am Hang.
const dach = merken(zuerich('maur', 'maur', 'kehlhof', true)), flach = merken(zuerich('maur', null, undefined, true)), hang = merken(zuerich('maurHang', 'maur'));
// Dieselben Parzellen mit ihrem Haus mit einer Form (docs/hausformen.md): versetzt und mit Trakt.
const versetzt = merken(() => zuerich('maur', 'maur', 'kehlhof', true, true)().filter(x => / (versatz|fluegel|trakt|winkelhaus|dreiteilig) /.test(x.name))), trakt = merken(() => zuerich('lindengarten', 'kloten', undefined, true, true)().filter(x => / (versatz|fluegel|trakt|winkelhaus|dreiteilig) /.test(x.name)));

/** Dieselbe Datei mit veränderten Knoten: `knoten` gibt null (fällt weg) oder eine Verschiebung in der Höhe. */
function anders(b: ArrayBuffer, knoten: (e: Record<string, unknown>) => number | null): ArrayBuffer {
  const dv = new DataView(b), n = dv.getUint32(12, true), json = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 20, n))), neu = b.slice(0), pos = new DataView(neu, 28 + n);
  const bleibt = json.nodes.filter((k: { mesh: number; extras?: Record<string, unknown> }) => {
    const d = knoten(k.extras ?? {});
    if (d === null) return false;
    if (d) for (const t of json.meshes[k.mesh].primitives) { const a = json.accessors[t.attributes.POSITION]; for (let i = 0; i < a.count; i++) { const o = a.byteOffset + i * 12 + 4; pos.setFloat32(o, pos.getFloat32(o, true) + d, true); } }
    return true;
  });
  const text = new TextEncoder().encode(JSON.stringify({ ...json, nodes: bleibt }));
  const u = new Uint8Array(neu, 20, n); u.fill(0x20); u.set(text);
  return neu;
}

describe('3D-Modell aus der Liste der Bauteile', () => {
  it.each([['Doppelhaus mit Satteldach', dach], ['Flachdach mit Attika', flach], ['Haus am Hang', hang], ['versetztes Haus', versetzt], ['Haus mit Trakt', trakt]] as const)('%s: jede freigegebene Variante zeigt im Modell, was die Ansichten zeigen', (_, f) => {
    const frei = f().filter(x => x.p.freigabe?.frei);
    expect(frei.length).toBeGreaterThan(0);
    for (const x of frei) expect(modellWidersprueche(glb(x.p, umfeld(x)), x.p, gelVon(x)), x.name).toEqual([]);
  }, 300_000);

  it('Haustür, Vordach und Dach stehen in der Datei, der Balkon auf der Höhe der Ansicht', () => {
    for (const x of [dach().find(y => y.p.freigabe?.frei && y.p.haeuser.some(h => h.grundrisse.some(g => g.plaetze?.some(p => p.art === 'balkon')))) ?? dach()[0], flach().find(y => y.p.freigabe?.frei)!]) {
      const d = glbLesen(glb(x.p, umfeld(x)));
      for (const art of ['tuerblatt', 'vordach', 'gelaender', 'glas', 'gelaende', 'weg']) expect(d.some(q => q.art === art), `${x.name}: ${art}`).toBe(true);
      expect(d.some(q => q.art === 'dachplatte' || q.art === 'dach'), x.name).toBe(true);
      const h = x.p.haeuser[0], soll = (['vorn', 'hinten', 'anfang', 'ende'] as const).flatMap(s => (ansicht(h, s, x.p.wand ?? 0.4, gelVon(x)).balkone ?? []).map(b => b.z1));
      const oben = d.filter(q => q.haus === 0 && q.art === 'balkon').flatMap(q => q.p.map(p => p[1]));
      if (soll.length) expect(Math.max(...oben)).toBeCloseTo(Math.max(...soll), 2);
    }
  }, 300_000);

  it.each([
    ['ohne Haustür', 'tuerblatt', null, /Haustür/], ['ohne Vordach', 'vordach', null, /Vordach/], ['Geländer 0.30 m zu hoch', 'gelaender', 0.3, /Geländer/],
    ['ohne Glas', 'glas', null, /Fenster/], ['ohne Aussenwände', 'aussenwand', null, /Loch/],
  ] as const)('Gegenfall %s: die Prüfung findet es', (_, art, d, satz) => {
    const x = dach().find(y => y.p.freigabe?.frei)!, datei = anders(glb(x.p, umfeld(x)), e => (e.art === art ? d : 0));
    expect(modellWidersprueche(datei, x.p, gelVon(x)).join('\n')).toMatch(satz);
  }, 300_000);

  it('Gegenfälle am Flachdach: ohne Dachplatte schaut man hinein, ohne Dachrand fehlt er', () => {
    const x = flach().find(y => y.p.freigabe?.frei)!, b = glb(x.p, umfeld(x)), ohne = (art: string) => modellWidersprueche(anders(b, e => (e.art === art ? null : 0)), x.p, gelVon(x)).join('\n');
    expect(ohne('dachplatte')).toMatch(/Dach ist im Modell offen/);
    expect(ohne('dachrand')).toMatch(/fehlt der Dachrand/);
    expect(modellWidersprueche(new ArrayBuffer(64), x.p, gelVon(x))[0]).toMatch(/lässt sich nicht lesen/);
  }, 300_000);

  it('der Dachrand läuft in der Ansicht nicht über die bündige Wand des Attikas', () => {
    const x = flach().find(y => y.p.freigabe?.frei)!, h = x.p.haeuser[0], oben = h.grundrisse.find(g => g.geschoss.art === 'attika')!, voll = h.grundrisse.filter(g => g.geschoss.art === 'voll').pop()!;
    // Von der Stirnseite: das Attika steht dort bündig, der Rand liegt nur neben ihm.
    const a = ansicht(h, 'anfang', x.p.wand ?? 0.4, gelVon(x)), att = a.geschosse.find(g => g.name === oben.kurz)!, z = voll.geschoss.bis;
    const rand = a.dachraender!.filter(r => Math.abs(r.z0 - z) < 0.01);
    expect(rand.length).toBeGreaterThan(0);
    for (const r of rand) expect(Math.min(r.u1, att.u1) - Math.max(r.u0, att.u0)).toBeLessThan(0.05);
  }, 300_000);
});
