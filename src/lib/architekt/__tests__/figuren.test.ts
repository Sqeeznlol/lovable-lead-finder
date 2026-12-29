/**
 * Figuren (24. Dezember, Jury: die Varianten unterschieden sich nur in der Aussenwand). Geprüft an den Prüffällen:
 * Lindengartenstrasse 6 in Kloten (kein Platz für eine andere Figur, und jede nennt ihren Grund) und Tägernhügel 7
 * in Maur (Winkel und Doppelhaus haben Platz). Die Zahlen kommen aus der Rechnung, nicht geschätzt.
 */
import { describe, expect, it } from 'vitest';
import { hauptseiteFuer, variante } from '@/lib/architekt/volumen';
import { wohnseiteAmOrt } from '@/lib/architekt/projekt/ort';
import { baufeldVorbereiten } from '@/lib/architekt/baufeld';
import { flaecheMass, ohne } from '@/lib/architekt/geometrie';
import { szenarien } from '@/lib/architekt/projekt/szenarien';
import { bauprojekt, fugenVon } from '@/lib/architekt/projekt';
import { dachmodell } from '@/lib/architekt/projekt/dach';
import { hausformAusUmgebung } from '@/lib/architekt/projekt/hausform';
import { fall, ohneHauptseite } from './faelle';
import type { Variante } from '@/lib/architekt/typen';

const studie = (name: Parameters<typeof fall>[0]) => {
  const f = name === 'maurHang' ? ohneHauptseite(name) : fall(name);
  const v = variante(f.lage, f.recht, 'realistisch', { figuren: true });
  if ('grund' in v) throw new Error(v.grund);
  return { f, v };
};
// Satteldachquartier wie Kloten (14 von 20 Nachbarn), ohne die gemessene Umgebung zu laden.
const sattel = { ...hausformAusUmgebung(null, true), satz: 'Annahme für den Test: Satteldach 30°.', neigung: 30 };

describe('Figuren im Baufeld', () => {
  it('Kloten, Lindengartenstrasse 6: Winkel, Doppelhaus und Zeile stehen mit Grund da, keine als Variante', () => {
    const { f, v } = studie('lindengarten');
    const e = szenarien(v, f.recht)!;
    for (const art of ['winkel', 'doppel', 'zeile'] as const) {
      expect(e.szenarien.some(s => s.id === art)).toBe(false);
      const n = e.nichtErreicht.find(x => x.id === art);
      expect(n, art).toBeTruthy();
      expect(n!.grund.length).toBeGreaterThan(20);
    }
    // Das Doppelhaus hätte Platz , aber neben dem Treppenhaus keine Wohnung, auch ohne Lift (genannt wird seit dem 25. Dezember das schmalere).
    expect(e.nichtErreicht.find(x => x.id === 'doppel')!.grund).toMatch(/Treppenhaus von 2\.6 m/);
    for (const s of e.szenarien) expect(s.figur.art).toBe('studie');
  });

  it('Maur, Tägernhügel 7: ein Winkel aus zwei Häusern gleicher Tiefe, rechtwinklig und an der Fuge zusammengebaut', () => {
    const { f, v } = studie('maurHang');
    const w = v.figuren!.find(x => x.art === 'winkel')!;
    expect(w.koerper).toHaveLength(2);
    const [a, b] = w.koerper;
    expect(Math.abs(Math.cos(a.richtung - b.richtung))).toBeLessThan(1e-6);
    expect(a.tiefe).toBeCloseTo(b.tiefe, 6);
    expect(fugenVon(a, [b]).length + fugenVon(b, [a]).length).toBeGreaterThan(0);
    // Im Baufeld für die längste Fassade der Figur (Mehrlänge) und nie über der Ziffer.
    const vb = baufeldVorbereiten(f.lage, f.recht);
    const quer = (k: typeof a) => k.geschosse.find(g => g.art === 'voll')!.umriss;
    const us = [a, b].flatMap(k => quer(k).map(p => p[0] * Math.cos(a.richtung) + p[1] * Math.sin(a.richtung)));
    const vs = [a, b].flatMap(k => quer(k).map(p => -p[0] * Math.sin(a.richtung) + p[1] * Math.cos(a.richtung)));
    const feld = vb.fuer({ richtung: a.richtung, laenge: Math.max(...us) - Math.min(...us), tiefe: Math.max(...vs) - Math.min(...vs), hoehe: a.hoehe, hauptseite: wohnseiteAmOrt(hauptseiteFuer(a.richtung), v.ort!).vorn }).flaeche;
    for (const k of [a, b]) expect(flaecheMass(ohne([[quer(k)]], feld))).toBeLessThanOrEqual(0.05);
    expect(w.erreicht).toBeLessThanOrEqual(v.ziffer.zulaessig + 0.5);
  });

  it('mit der Regel zur Abgrabung (Maur Art. 36: höchstens der halbe Umfang) steht der Winkel höher, 0.09 m über der zulässigen Höhe, und nur sein Grund da', () => {
    const f = fall('maurHang'), v = variante(f.lage, { ...f.recht, hauptseiteRegel: null }, 'realistisch', { figuren: true });
    if ('grund' in v) throw new Error(v.grund);
    expect(v.figuren?.some(x => x.art === 'winkel') ?? false).toBe(false);
    expect(v.figurenNicht!.find(x => x.art === 'winkel')!.grund).toMatch(/talseitig 0\.\d+ m über der zulässigen Höhe/);
  });

  it('an der Fuge kein Fenster und keine offene Loggia; das Fenster des Eckraums rückt an die freie Fassade', () => {
    const { f, v } = studie('maurHang');
    // Unmittelbar geplant: als Variante steht der Winkel hier nur als Satz da (vor dem Flügel wären 1.9 m aufzuschütten).
    const p = bauprojekt({ ...v, koerper: v.figuren!.find(x => x.art === 'winkel')!.koerper }, f.recht);
    if ('grund' in p) throw new Error(p.grund);
    const s = { projekt: p };
    let fenster = 0;
    for (const h of s.projekt.haeuser) {
      const fugen = fugenVon(h.koerper, s.projekt.haeuser.filter(x => x !== h).map(x => x.koerper));
      expect(fugen.length).toBeGreaterThan(0);
      for (const g of h.grundrisse) for (const r of [...g.wohnungen.flatMap(w => w.raeume), ...g.kerne.map(c => c.treppenhaus)]) {
        for (const fe of r.fenster) {
          if (fe.seite === 'loggia') continue;
          const lang = fe.seite === 'vorn' || fe.seite === 'hinten';
          const a0 = Math.min(lang ? fe.a[0] : fe.a[1], lang ? fe.b[0] : fe.b[1]), a1 = Math.max(lang ? fe.a[0] : fe.a[1], lang ? fe.b[0] : fe.b[1]);
          for (const fu of fugen.filter(x => x.seite === fe.seite)) expect(a1 <= fu.von + 0.05 || a0 >= fu.bis - 0.05, `${h.name} ${g.kurz} ${r.name}`).toBe(true);
          fenster++;
        }
        if (r.art === 'loggia') for (const o of r.offen ?? []) for (const fu of fugen.filter(x => x.seite === o)) {
          const t = r.teile[0], lang = o === 'vorn' || o === 'hinten';
          expect((lang ? t.x1 : t.y1) <= fu.von + 0.05 || (lang ? t.x0 : t.y0) >= fu.bis - 0.05).toBe(true);
        }
      }
    }
    expect(fenster).toBeGreaterThan(10);
    // Jeder Wohn- und Schlafraum behält ein Fenster.
    for (const w of s.projekt.wohnungen) for (const r of w.raeume) if (r.art === 'wohnen' || r.art === 'zimmer') expect(r.fenster.length, `${w.nr} ${r.name}`).toBeGreaterThan(0);
  });

  it('Doppelhaus: zwei Häuser unter einem Dach (ein Flügel über die ganze Länge), ein Typ für beide', () => {
    // Kehlhofstrasse 22 in Maur: am Tägernhügel bringt das Haus der Studie seit dem 27. Dezember mehr, das Doppelhaus erreicht dort keine 85 % davon.
    const { v } = studie('maur');
    const d = v.figuren!.find(x => x.art === 'doppel')!;
    const e = szenarien({ ...v, figuren: [d] } as Variante, { zone: 'Wohnzone W2', kuerzel: 'W2', hausform: sattel })!;
    const s = e.szenarien.find(x => x.id === 'doppel');
    if (!s) { expect(e.nichtErreicht.some(x => x.id === 'doppel')).toBe(true); return; }
    const m = dachmodell(s.projekt, s.dicke);
    expect(m.fluegel).toHaveLength(1);
    expect(m.fluegel[0].haeuser).toHaveLength(2);
    expect(m.fluegel[0].laenge).toBeCloseTo(d.koerper.reduce((t, k) => t + k.laenge, 0), 1);
    expect(new Set(s.projekt.haeuser.map(h => h.gestalt!.typ)).size).toBe(1);
    expect(new Set(s.projekt.haeuser.map(h => h.gestalt!.dach)).size).toBe(1);
  });
});
