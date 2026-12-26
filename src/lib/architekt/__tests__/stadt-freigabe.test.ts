/**
 * Freigabe der Häuser in den Quartiererhaltungszonen (26. Dezember 2026; sechste Abnahme: Schnitt A–A gegen die Ansicht falsch an 17 von 17
 * Häusern, und nichts prüfte es): an den Prüfparzellen sagen Grundriss, Schnitte, Ansichten und Axonometrie dasselbe, und jeder Mangel der
 * Abnahme, nachgestellt, sperrt die Bilder.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { auftragRechnen } from '@/components/architekt/plan';
import { achseDurch } from '@/components/architekt/schnitt-daten';
import { abstandPunktStrecke } from '../geometrie';
import { regelnAusZh } from '@/lib/machbarkeit-daten';
import { stadtBilder, stadtFreigabe, stadtWidersprueche, unerreicht } from '../freigabe-stadt';
import { DACHRAND } from '../projekt/hoehe';
import type { ZeilenProjekt } from '../projekt/zeile';
import { geradeA } from '../projekt/zeile-bild';
import { abschnitteIn } from '../projekt/zeile-schnitt';
import type { Variante } from '../typen';

const merk = new Map<string, { p: ZeilenProjekt; v: Variante; achse: ReturnType<typeof achseDurch> }>();
function haus(n: string, art: 'realistisch' | 'maximal' = 'realistisch') {
  const k = `${n} ${art}`, da = merk.get(k);
  if (da) return da;
  const f = JSON.parse(readFileSync(join(__dirname, 'faelle', `zuerich-${n}.json`), 'utf8'));
  const e = auftragRechnen({ lage: f.lage, zone: regelnAusZh(f.zone), dazu: [], nur: art });
  if (e.fehler !== null) throw new Error(e.fehler);
  const i = e.studie.varianten.findIndex(v => v.art === art), v = e.studie.varianten[i], p = e.zeilen[i];
  if ('grund' in v || !p || 'grund' in p) throw new Error(`${k}: kein Grundriss`);
  const neu = { p, v, achse: achseDurch(v.koerper[0]) };
  merk.set(k, neu);
  return neu;
}
// Flachdach; Lukarnen und Loggia; Loggien, Lukarne und Einschnitt am Winkel; Giebelfenster an einer geknickten Seite.
const FAELLE = ['q01', 'q24', 'q06', 'q13', 'q23'] as const;

describe('Freigabe der Stadt Zürich', () => {
  it.each(FAELLE)('%s: Grundriss, Schnitte, Ansichten und Axonometrie zeigen dasselbe Haus', n => {
    const { p, achse } = haus(n);
    expect(stadtFreigabe(p, achse)).toEqual({ frei: true, gruende: [] });
  }, 300_000);

  it.each(FAELLE)('%s: A–A quert Fenster und kein Treppenhaus', n => {
    const { p, achse } = haus(n), g = geradeA(p, achse), a = stadtBilder(p, achse).schnitte[0].s;
    for (const x of p.geschosse) for (const r of x.raeume) if (r.art === 'treppenhaus' || r.art === 'lift') expect(abschnitteIn(g, r.umriss), `${x.kurz} ${r.name}`).toHaveLength(0);
    expect(a.offen.oeffnungen.filter(o => o.art === 'fenster' || o.art === 'loggia' || o.art === 'einschnitt').length).toBeGreaterThan(0);
  }, 300_000);

  it('A–A liegt quer zur Strasse, auch wo das Haus tiefer ist als breit (Q11: zwischen zwei Brandmauern kein Fenster)', () => {
    const { p, achse } = haus('q11'), a = stadtBilder(p, achse).schnitte[0].s;
    expect(Math.abs(achse.u[0] * Math.cos(p.richtung) + achse.u[1] * Math.sin(p.richtung))).toBeLessThan(1e-6);
    expect(a.offen.oeffnungen.filter(o => o.art === 'fenster').length).toBeGreaterThan(4);
    expect(stadtFreigabe(p, achse).gruende).toEqual([]);
  }, 300_000);

  it('Flachdach: Dachrand in beiden Schnitten und in jeder Ansicht auf derselben Höhe (Q01: +6.30 gegen +6.00)', () => {
    const { p, achse } = haus('q01'), b = stadtBilder(p, achse), oben = Math.max(...p.geschosse.map(g => g.geschoss.bis)) + DACHRAND;
    for (const { titel, s } of b.schnitte) { expect(Math.max(...s.offen.schwarz.flat().map(q => -q[1])), titel).toBeCloseTo(oben, 6); expect(Math.max(...s.koten.map(k => k.z)), titel).toBeCloseTo(oben, 6); }
    for (const { titel, bild } of b.ansichten) expect(Math.max(...bild.flaechen.filter(f => f.art === 'dachrand').flatMap(f => f.punkte.map(q => -q[1]))), titel).toBeCloseTo(oben, 6);
  }, 300_000);

  it('Gegenfall: der alte Schnitt mit Fenstern ab 0.90 m Brüstung in jeder Fassade fällt durch', () => {
    const { p, achse } = haus('q13'), b = stadtBilder(p, achse), s = b.schnitte[0].s;
    // Wie bis zum 26. Dezember: alle Wände roh, dazu je Geschoss dieselbe Öffnung an beiden Seiten.
    const alt = { ...s, offen: { ...s.offen, schwarz: s.schwarz, glas: [] } };
    const g = stadtWidersprueche(p, { ...b, schnitte: [{ ...b.schnitte[0], s: alt }, b.schnitte[1]] });
    expect(g.some(x => /^Schnitt A–A: an der Fassade im .* Wand, in der Ansicht Glas/.test(x))).toBe(true);
    expect(g.some(x => /zugemauert/.test(x)) || !p.geschosse.some(x => x.tueren.length)).toBe(true);
  }, 300_000);

  it('Gegenfälle: fehlendes Fenster in der Ansicht, falscher Dachrand, falsche Kote, zugemauerter Raum', () => {
    const { p, achse } = haus('q01'), b = stadtBilder(p, achse), a = b.ansichten[0], ohne = a.bild.flaechen.findIndex(f => f.art === 'fenster');
    expect(stadtWidersprueche(p, { ...b, ansichten: [{ ...a, bild: { ...a.bild, flaechen: a.bild.flaechen.filter((_, i) => i !== ohne) } }] }).join()).toMatch(/Fenster aus dem Grundriss .* fehlt/);
    const rand = { ...a.bild, flaechen: a.bild.flaechen.map(f => (f.art === 'dachrand' ? { ...f, punkte: f.punkte.map(q => [q[0], q[1] - 0.3] as [number, number]) } : f)) };
    expect(stadtWidersprueche(p, { ...b, ansichten: [{ ...a, bild: rand }] }).join()).toMatch(/das Haus endet auf/);
    const s = b.schnitte[1], falsch = { ...s, s: { ...s.s, koten: s.s.koten.map((k, i, l) => (i === l.length - 1 ? { ...k, z: k.z - 0.3 } : k)) } };
    expect(stadtWidersprueche(p, { ...b, schnitte: [b.schnitte[0], falsch] }).join()).toMatch(/oberste Kote/);
    const g = p.geschosse.find(x => x.raeume.some(r => r.art === 'zimmer'))!, r = g.raeume.find(x => x.art === 'zimmer')!, an = (t: { a: [number, number]; b: [number, number] }) => r.umriss.some((q, i) => abstandPunktStrecke([(t.a[0] + t.b[0]) / 2, (t.a[1] + t.b[1]) / 2], q, r.umriss[(i + 1) % r.umriss.length]) < 0.3);
    expect(unerreicht(p, g)).toEqual([]);
    expect(unerreicht(p, { ...g, tueren: g.tueren.filter(t => !an(t)) })).toContain(r.name);
  }, 300_000);

  it('am Winkel deckt keine Wand und kein Dach ein Fenster zu, das davor liegt (Q06: Lukarne unter dem Dach)', () => {
    const { p, achse } = haus('q06');
    expect(stadtWidersprueche(p, stadtBilder(p, achse)).filter(x => /^(Axonometrie|Ansicht)/.test(x))).toEqual([]);
  }, 300_000);
});
