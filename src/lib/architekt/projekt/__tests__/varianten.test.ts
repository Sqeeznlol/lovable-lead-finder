/**
 * Varianten, Aussenwand und Aussehen (Julian, 19. Dezember: «drei, vier Pläne verschiedene ... zu verschiedenen
 * Szenarien, auch die Aussenwand und wie das Haus aussehen sollte»). Je Punkt Tests an den Prüffällen
 * Lindengartenstrasse 6 (Kloten), Neubrunnenstrasse 15 und Tägernhügel 7 (Maur).
 */
import { describe, expect, it } from 'vitest';
import { volumenstudie } from '@/lib/architekt/studie';
import { VOLUMEN_ANNAHMEN } from '@/lib/architekt/volumen';
import { unterMindestwert } from '@/lib/architekt/bewertung';
import { szenarien } from '@/lib/architekt/projekt/szenarien';
import { uWert, wandBefunde, wandDicke, WANDAUFBAUTEN, U_SOLL, hoehenklasse } from '@/lib/architekt/projekt/wand';
import { ansichten } from '@/lib/architekt/projekt/ansicht';
import { eingaengeVon } from '@/lib/architekt/projekt/eingang';
import { axonometrie } from '@/lib/architekt/projekt/axonometrie';
import { glb } from '@/lib/architekt/projekt/gltf';
import { fall, FAELLE } from '../../__tests__/faelle';

const rechnen = (name: keyof typeof FAELLE, i = 0) => {
  const f = fall(name); const s = volumenstudie(f.lage, f.zone, 'ZH', f.zone.gemeinde);
  const v = s.varianten[i]; if ('grund' in v) throw new Error(v.grund);
  const e = szenarien(v, s.recht); if (!e) throw new Error('keine Szenarien');
  return { v, e };
};

describe('Varianten je Parzelle', () => {
  it('Lindengarten und Neubrunnen: jedes Szenario steht als Variante oder als «nicht erreichbar» da, keine gleich wie eine andere', () => {
    for (const name of ['lindengarten', 'neubrunnen'] as const) {
      const { e } = rechnen(name);
      expect(e.szenarien.length).toBeGreaterThanOrEqual(2);
      // Vier Szenarien des Mix und drei Figuren (figuren.ts): jede steht als Variante oder mit Grund da.
      expect(e.szenarien.length + e.nichtErreicht.length).toBe(7);
      for (const x of e.nichtErreicht) expect(x.grund.length).toBeGreaterThan(10);
      for (const a of e.szenarien) for (const b of e.szenarien) if (a !== b)
        expect(a.mixText === b.mixText && Math.abs(a.hnf - b.hnf) <= 0.02 * a.hnf).toBe(false);
    }
  });
  it('3.5 gegen 4.5 Zimmer: beide stehen als Varianten da (Lindengarten)', () => {
    const { e } = rechnen('lindengarten');
    expect(e.szenarien.some(s => s.projekt.mix.some(m => m.zimmer === 3.5))).toBe(true);
    expect(e.szenarien.some(s => s.projekt.mix.some(m => m.zimmer === 4.5))).toBe(true);
  });
  it('über die Ziffer wird nie gebaut: keine Variante über der Ausnützung der Studie', () => {
    for (const name of ['lindengarten', 'neubrunnen', 'maurHang'] as const) {
      const { v, e } = rechnen(name);
      for (const s of e.szenarien) {
        // Eine andere Figur kann mehr der Ziffer nutzen als das Haus der Studie, nie mehr als zulässig.
        expect(s.ausnuetzung * v.ziffer.flaeche).toBeLessThanOrEqual((s.figur.art === 'studie' ? v.ziffer.erreicht : v.ziffer.zulaessig) + 1e-6);
        expect(s.dicke).toBeGreaterThanOrEqual(VOLUMEN_ANNAHMEN.wand);
        expect(s.projekt.wand).toBeCloseTo(s.dicke, 6);
      }
    }
  });
  it('genau eine Empfehlung mit Satz; die Regel: wenigste Verstösse, dann alle Mindestwerte der Jury, dann ruhige Zimmer, dann Fläche', () => {
    // Kehlhofstrasse 22: hier wird ohne `nachRecht` (plan.ts) und ohne Nachbarn gerechnet, und so sperrt am Haus der Neubrunnenstrasse eine Böschung.
    const { e } = rechnen('maur');
    expect(e.szenarien.length).toBeGreaterThanOrEqual(2);
    const em = e.szenarien.find(s => s.id === e.empfohlen)!;
    expect(e.grund).toContain(`«${em.name}»`);
    // Seit der elften Abnahme gehen die Mindestwerte vor: das Doppelhaus mit Freiraum 0 hat zwei Zimmer weniger an der Strasse, empfohlen ist das Einzelhaus.
    const verfehlt = (s: typeof em) => unterMindestwert(s.fassaden[0].variante)?.length ?? 0, wenigste = Math.min(...e.szenarien.map(verfehlt));
    expect(verfehlt(em)).toBe(wenigste); expect(e.szenarien.some(s => verfehlt(s) > wenigste)).toBe(true);
    for (const s of e.szenarien.filter(x => verfehlt(x) === wenigste)) expect(em.rot.length * 1e6 + em.zimmerStrasse * 1e3 - em.hnf / 1e3).toBeLessThanOrEqual(s.rot.length * 1e6 + s.zimmerStrasse * 1e3 - s.hnf / 1e3 + 1e-9);
  });
  it('«Ruhig» heisst nur so, wenn es die wenigsten Zimmer an der Strasse hat', () => {
    for (const name of ['lindengarten', 'neubrunnen'] as const) {
      const { e } = rechnen(name);
      const r = e.szenarien.find(s => s.name === 'Ruhig');
      if (r) for (const s of e.szenarien) expect(r.zimmerStrasse).toBeLessThanOrEqual(s.zimmerStrasse);
    }
  });
  it('keine Namen von Eigentümern im Ergebnis', () => {
    const { e } = rechnen('lindengarten');
    expect(JSON.stringify(e)).not.toMatch(/eigent(ü|ue)mer/i);
  });
});

describe('Jury 19. Dezember: Varianten unterscheiden sich wirklich', () => {
  it('ein Szenario, das sein Ziel verfehlt, steht nicht als Variante da (Lindengarten: «Viele Wohnungen» mit 5 wie der Grundmix)', () => {
    const { e } = rechnen('lindengarten');
    const basis = e.szenarien.find(s => s.id === 'ruhig')!;
    const viele = e.szenarien.find(s => s.id === 'maximal');
    if (viele) expect(viele.wohnungen).toBeGreaterThan(basis.wohnungen);
    else expect(e.nichtErreicht.some(x => x.id === 'maximal')).toBe(true);
    const fam = e.szenarien.find(s => s.id === 'familien');
    if (fam) expect(fam.projekt.mix.filter(m => m.zimmer >= 4.5).reduce((t, m) => t + m.anzahl, 0) * 2).toBeGreaterThanOrEqual(fam.wohnungen);
    const z = e.szenarien.find(s => s.id === 'zimmer');
    const summe = (x: typeof basis) => x.projekt.mix.reduce((t, m) => t + m.anzahl * m.zimmer, 0);
    if (z) expect(summe(z)).toBeGreaterThan(summe(basis));
  });
  it('jede Variante nennt ihren Unterschied zur Empfehlung; der Satz nennt den Tausch in m²', () => {
    const { e } = rechnen('lindengarten');
    for (const s of e.szenarien) {
      if (s.id === e.empfohlen) expect(s.gegen).toBe('');
      else expect(s.gegen).toMatch(/m² HNF/);
    }
    const mehr = e.szenarien.find(s => s.hnf > e.szenarien.find(x => x.id === e.empfohlen)!.hnf);
    if (mehr) expect(e.grund).toContain(`«${mehr.name}» brächte`);
  });
  it('die Aussenwand ist eine eigene Wahl: dieselben Wohnungen mit Putz, Holz und Klinker, keine über der Ziffer', () => {
    const { v, e } = rechnen('lindengarten');
    for (const s of e.szenarien) {
      expect(s.fassaden.map(f => f.art).sort()).toEqual(['holz', 'klinker', 'putz']);
      expect(s.fassaden[0].art).toBe(s.wand.art);
      for (const f of s.fassaden) {
        expect(f.ausnuetzung * v.ziffer.flaeche).toBeLessThanOrEqual(v.ziffer.erreicht + 1e-6);
        expect(f.projekt.wand).toBeCloseTo(f.dicke, 6);
      }
    }
  });
});

describe('Aussenwand', () => {
  it('Annahmen am Aufbau stehen da: Dämmplatte bis 24 cm, Maueranker im Klinker', () => {
    expect(WANDAUFBAUTEN.putz.annahme).toMatch(/24 cm/);
    expect(WANDAUFBAUTEN.klinker.schichten.some(x => /Maueranker/.test(x.name))).toBe(true);
  });
  it('U-Wert nach EN ISO 6946 von Hand nachgerechnet (verputzte Aussendämmung)', () => {
    // 1 / (0.13 + 0.015/0.7 + 0.2/2.3 + 0.24/0.035 + 0.015/0.87 + 0.04)
    const r = 0.13 + 0.015 / 0.7 + 0.2 / 2.3 + 0.24 / 0.035 + 0.015 / 0.87 + 0.04;
    expect(uWert(WANDAUFBAUTEN.putz)).toBeCloseTo(1 / r, 3);
  });
  it('jeder Aufbau hält WDV § 9 (0.15) und ist mindestens so dick wie die Wand der Studie', () => {
    for (const w of Object.values(WANDAUFBAUTEN)) {
      expect(uWert(w)).toBeLessThanOrEqual(U_SOLL);
      expect(wandDicke(w)).toBeGreaterThanOrEqual(VOLUMEN_ANNAHMEN.wand);
    }
  });
  it('Höhenklasse nach VKF und Brandriegel bei Holz über 11 m', () => {
    expect(hoehenklasse(11)).toBe('gering');
    expect(hoehenklasse(14)).toBe('mittel');
    expect(wandBefunde(WANDAUFBAUTEN.holz, 9).find(b => b.regel === 'Brandschutz der Fassade')!.ok).toBe(true);
    const m = wandBefunde(WANDAUFBAUTEN.holz, 15).find(b => b.regel === 'Brandschutz der Fassade')!;
    expect(m.ok).toBe(false);
    expect(m.ist).toMatch(/Brandriegel/);
    expect(wandBefunde(WANDAUFBAUTEN.klinker, 15).find(b => b.regel === 'Brandschutz der Fassade')!.ok).toBe(true);
  });
  it('die Wanddicke im Grundriss ist die des Aufbaus', () => {
    const { e } = rechnen('lindengarten');
    for (const s of e.szenarien) {
      const g = s.projekt.haeuser[0].grundrisse[0], k = s.projekt.haeuser[0].koerper;
      expect(g.band.x1 - g.band.x0).toBeCloseTo(k.laenge - 2 * s.dicke, 6);
    }
  });
});

describe('Aussehen', () => {
  it('vier Ansichten je Haus, Fenster in der Fassade und unter dem Dachrand', () => {
    const { e } = rechnen('lindengarten');
    for (const s of e.szenarien) {
      const a = ansichten(s.projekt.haeuser[0], s.dicke);
      expect(a).toHaveLength(4);
      expect(new Set(a.map(x => x.richtung)).size).toBe(4);
      for (const x of a) for (const f of x.fenster) {
        expect(f.u0).toBeGreaterThanOrEqual(-1e-6); expect(f.u1).toBeLessThanOrEqual(x.breite + 1e-6);
        expect(f.z1).toBeLessThan(x.dach);
        expect(f.z1 - f.z0).toBeGreaterThan(0.5);
      }
      expect(a.reduce((t, x) => t + x.fenster.length, 0)).toBeGreaterThan(4);
    }
  });
  it('Fensterachsen übereinander: in Regelgeschossen stehen die Fenster an derselben Stelle', () => {
    const { e } = rechnen('neubrunnen');
    const s = e.szenarien[0];
    const a = ansichten(s.projekt.haeuser[0], s.dicke).find(x => x.fenster.length > 8)!;
    const og = a.geschosse.filter(g => /OG/.test(g.name));
    const lage = (g: typeof og[number]) => a.fenster.filter(f => f.z0 >= g.z0 && f.z1 <= g.z1).map(f => f.u0.toFixed(2)).sort().join();
    expect(og.length).toBeGreaterThanOrEqual(2);
    expect(lage(og[0])).toBe(lage(og[1]));
  });
  it('Loggien mit Geländer 1.00 m, Attika auf den Längsseiten zurückgesetzt', () => {
    const { e } = rechnen('neubrunnen');
    const a = ansichten(e.szenarien[0].projekt.haeuser[0], e.szenarien[0].dicke);
    const l = a.flatMap(x => x.loggien);
    expect(l.length).toBeGreaterThan(0);
    for (const x of l) expect(x.gelaender - x.z0).toBeCloseTo(1, 6);
    const attika = a.flatMap(x => x.geschosse).filter(g => g.name === 'Attika');
    expect(attika.some(g => g.zurueck)).toBe(true);
    const seitlich = a.find(x => x.seite === 'ende')!;
    const at = seitlich.geschosse.find(g => g.name === 'Attika')!, eg = seitlich.geschosse.find(g => g.name === 'EG')!;
    expect(at.u1 - at.u0).toBeLessThan(eg.u1 - eg.u0);
  });
  it('Hauseingang mit Vordach an der Zugangsseite, Treppenhausfenster am Podest versetzt (Lindengarten)', () => {
    const { e } = rechnen('lindengarten');
    const h = e.szenarien[0].projekt.haeuser[0];
    const a = ansichten(h, e.szenarien[0].dicke);
    // Seit der Abnahme vom 24. Dezember an der Stirnseite auf das Geschosspodest: an der Rückseite lag das Zwischenpodest.
    const seite = eingaengeVon(h)[0].seite, dort = a.find(x => x.seite === seite)!;
    expect(seite).toBe('ende');
    expect(dort.eingaenge.length).toBe(h.grundrisse.find(g => g.kurz === 'EG')!.kerne.length);
    for (const t of dort.eingaenge) { expect(t.u1 - t.u0).toBeCloseTo(1, 6); expect(t.vordach.z0).toBeGreaterThan(t.z1); }
    for (const x of a.filter(x => x.seite !== seite)) expect(x.eingaenge).toHaveLength(0);
  });
  it('Attika: auf den Längsseiten steht die Dachterrasse mit Geländer vor dem Rücksprung', () => {
    const { e } = rechnen('lindengarten');
    const a = ansichten(e.szenarien[0].projekt.haeuser[0], e.szenarien[0].dicke);
    const lang = a.filter(x => x.seite === 'vorn' || x.seite === 'hinten');
    expect(lang.some(x => x.terrasse && x.terrasse.rueck > 1)).toBe(true);
    for (const x of a.filter(x => x.seite === 'ende' || x.seite === 'anfang')) expect(x.terrasse).toBeNull();
  });
  it('Axonometrie zeigt Wände, Dächer und Fenster; 3D-Modell mit Geländern der Loggien', () => {
    const { e } = rechnen('neubrunnen');
    const s = e.szenarien[0];
    const { flaechen } = axonometrie(s.projekt);
    for (const art of ['dach', 'fenster', 'loggia'] as const) expect(flaechen.some(f => f.art === art)).toBe(true);
    const ohne = glb({ ...s.projekt, haeuser: s.projekt.haeuser.map(h => ({ ...h, grundrisse: h.grundrisse.map(g => ({ ...g, wohnungen: g.wohnungen.map(w => ({ ...w, raeume: w.raeume.map(r => ({ ...r, offen: [] })) })) })) })) });
    expect(glb(s.projekt).byteLength).toBeGreaterThan(ohne.byteLength);
  });
});
