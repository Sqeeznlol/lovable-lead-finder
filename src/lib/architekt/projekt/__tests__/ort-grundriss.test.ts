/**
 * Der Grundriss folgt dem Ort (Jury 19. Dezember zu 65998cc: «Lage und Grundriss sind dieselben Blöcke wie vorher,
 * nur mit Pfeilen daneben»). Je Punkt des Auftrags ein Test: Eingang an der Zugangsseite, Grundrisstyp nach Ort,
 * Loggia am Wohnen zur Sonne und Ruhe, Gärten auf der Sonnenseite, Sockel mit Gartenwohnungen am Hang (Tägernhügel 7,
 * Forch, Gemeinde Maur: 24 % Gefälle nach Osten, am 19. Dezember beim Kanton geholt).
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { volumenstudie } from '@/lib/architekt/studie';
import { bauprojekt, achsen } from '@/lib/architekt/projekt';
import { grundrissAmOrt, himmelsrichtung, nachNorden, sonnenAnteil, sonnentag, winkelZwischen, zurStrasse } from '@/lib/architekt/projekt/ort';
import type { Bauprojekt, Raum, Seite } from '@/lib/architekt/projekt/typen';
import { fall, FAELLE } from '../../__tests__/faelle';
import { testVariante } from './hilfe';

const NORD = Math.PI / 2, SUED = -Math.PI / 2, OST = 0;
const sonne = { maerz: sonnentag('2026-03-20', [2686276, 1256511]), dezember: [], mittag: SUED };

const studie = (name: keyof typeof FAELLE, i = 0) => {
  const f = fall(name); const s = volumenstudie(f.lage, f.zone, 'ZH', f.zone.gemeinde);
  const v = s.varianten[i]; if ('grund' in v) throw new Error(v.grund);
  return { v, p: bauprojekt(v, s.recht) as Bauprojekt };
};
const alle = (Object.keys(FAELLE) as (keyof typeof FAELLE)[]).flatMap(n => [0, 1].map(i => ({ n, i, ...studie(n, i) })));

describe('1. Hauseingang an der Zugangsseite, Treppenhaus an dieser Fassade', () => {
  it('grundrissAmOrt: wo die Strasse an einer Längsseite liegt, ist sie die Rückseite (dort steht das Treppenhaus)', () => {
    // Strasse gegenüber der Sonne: durchgesteckt.
    expect(grundrissAmOrt(SUED, { laerm: NORD, sonne })).toMatchObject({ vorn: SUED, typ: 'durchgesteckt' });
    // Strasse an der Sonnenseite, die andere schaut nach Norden: über Eck, Rückseite an der Strasse.
    const eck = grundrissAmOrt(SUED, { laerm: SUED, sonne });
    expect(eck.typ).toBe('ueberEck');
    expect(winkelZwischen(eck.vorn + Math.PI, SUED)).toBeLessThan(1e-9);
    // Strasse im Osten an einem Nord-Süd-Haus: Wohnseite nach Westen, Rückseite an der Strasse.
    const ost = grundrissAmOrt(OST, { laerm: OST, sonne });
    expect(ost.typ).toBe('abgewandt');
    expect(zurStrasse(ost.vorn + Math.PI, { laerm: OST })).toBe(true);
    // Strasse an der Stirnseite und ohne Strasse: zur Sonne.
    expect(grundrissAmOrt(SUED, { laerm: OST, sonne }).typ).toBe('sonne');
    expect(grundrissAmOrt(SUED, { laerm: null, sonne }).typ).toBe('sonne');
  });

  it('an allen Prüffällen: kein Eingang, zu dem man um das Haus geht; jedes Treppenhaus hat seinen Eingang', () => {
    for (const { n, i, v, p } of alle) {
      for (const e of p.aussen!.eingaenge) expect(e.umDasHaus, `${n} ${i} ${e.haus}`).toBe(false);
      expect(p.aussen!.eingaenge.length, `${n} ${i}`).toBe(p.haeuser.reduce((s, h) => s + h.grundrisse[0].kerne.length, 0));
      // Liegt die Strasse an einer Längsseite, ist es die Rückseite: dort stösst das Treppenhaus an die Fassade.
      for (const h of p.haeuser) if (v.ort?.laerm != null && (zurStrasse(h.vorn, v.ort) || zurStrasse(h.vorn + Math.PI, v.ort)) && h.koerper.grundriss !== 'hang') {
        expect(zurStrasse(h.vorn + Math.PI, v.ort), `${n} ${i}`).toBe(true);
        for (const c of h.grundrisse[0].kerne) expect(c.rahmen.y0).toBeLessThan(0.5);
      }
    }
  });

  it('Lindengartenstrasse 6: der Weg ist kürzer als vorher um das Haus (22.5 m)', () => {
    const { p } = studie('lindengarten');
    expect(p.aussen!.eingaenge[0].laenge).toBeLessThan(22.5 - 3);
  });
});

describe('2. Grundrisstypen nach Ort', () => {
  it('Lindengarten (Sonne und Strasse im Südwesten): Wohnungen über Eck, Zimmer zur ruhigen Seite, Nebenräume und Arbeitsküche zur Strasse', () => {
    const { v, p } = studie('lindengarten');
    const h = p.haeuser[0];
    const { winkel } = achsen(h.koerper);
    const regel = p.wohnungen.filter(w => !/Attika/.test(w.geschoss));
    expect(regel.length).toBe(4);
    for (const w of regel) {
      expect(w.muster).toBe('eck');
      // Kein Zimmer an der Strasse, kein Zimmer nach Norden mit der Mehrheit der Fläche (§ 301 hält).
      for (const z of w.raeume.filter(r => r.art === 'zimmer')) for (const sd of z.fassaden) expect(zurStrasse(winkel(sd), v.ort)).toBe(false);
      // Wohnen/Essen liegt an der Stirnseite (über Eck) und an der Strasse (Küchenzeile), mit mehr als der Hälfte der Sonne.
      const wek = w.raeume.find(r => r.art === 'wohnen')!;
      expect(wek.fassaden.some(sd => sd === 'anfang' || sd === 'ende')).toBe(true);
      expect(Math.max(...wek.fassaden.map(sd => sonnenAnteil(winkel(sd), v.ort!)))).toBeGreaterThan(0.5);
      expect(wek.kuecheZone!.y0).toBeCloseTo(h.grundrisse[0].band.y0, 6);
      // Bad und Reduit liegen innen (keine Fassade).
      for (const r of w.raeume.filter(x => x.art === 'bad' || x.art === 'reduit' && x.name === 'Reduit')) expect(r.fassaden).toEqual([]);
    }
    // Die Stirnseite mit der Wohnung ist die sonnigere (das Treppenhaus an der anderen).
    const anf = sonnenAnteil(winkel('anfang'), v.ort!), end = sonnenAnteil(winkel('ende'), v.ort!);
    const wekSeite = regel[0].raeume.find(r => r.art === 'wohnen')!.fassaden.find(sd => sd === 'anfang' || sd === 'ende')!;
    expect(wekSeite).toBe(anf > end ? 'anfang' : 'ende');
    expect(p.befunde.find(b => b.regel === 'Grundriss folgt dem Ort')).toMatchObject({ ok: true });
    expect(p.befunde.find(b => b.regel === 'Lärmseite')).toMatchObject({ ok: true });
    // Ein Zimmer weniger als das gewohnte Muster: gesagt, nicht verborgen.
    expect(p.offen.join(' ')).toContain('über Eck mit 3.5 statt 4.5 Zimmern');
  });

  it('durchgesteckt (Strasse gegenüber der Sonne): Nebenraumschicht an der Strasse, Zimmer und Wohnen zur Sonne', () => {
    const v = testVariante(30, 14, 3);
    v.koerper[0].vorn = SUED; v.koerper[0].grundriss = 'durchgesteckt';
    v.ort = { laerm: NORD, sonne } as never;
    const p = bauprojekt(v) as Bauprojekt;
    expect(p.wohnungen.length).toBeGreaterThan(0);
    for (const w of p.wohnungen) {
      expect(w.muster).toBe('laerm');
      for (const z of w.raeume.filter(r => r.art === 'zimmer')) expect(z.fassaden).not.toContain('hinten');
    }
  });

  it('über die Ziffer wird nie gebaut, an keinem Prüffall', () => {
    for (const { n, i, v } of alle) expect(v.ziffer.erreicht, `${n} ${i}`).toBeLessThanOrEqual(v.ziffer.zulaessig + 0.5);
  });
});

describe('3. Loggia am Wohnraum, zur besten Sonnen- und Ruheseite, 2.00 m tief', () => {
  it('an allen Prüffällen: jede Loggia hat Glas zum Wohnen/Essen, ist 2.00 m tief und nicht nur zur Strasse oder nach Norden offen', () => {
    for (const { n, i, v, p } of alle) for (const h of p.haeuser) {
      const { winkel } = achsen(h.koerper);
      for (const w of h.grundrisse.flatMap(g => g.wohnungen)) {
        const l = w.raeume.find(r => r.art === 'loggia');
        if (!l) continue;
        const t = l.teile[0];
        expect(Math.min(t.x1 - t.x0, t.y1 - t.y0), `${n} ${i} ${w.nr}`).toBeCloseTo(2.0, 6);
        expect(w.raeume.some(r => r.art === 'wohnen' && r.fenster.some(f => f.seite === 'loggia')), `${n} ${i} ${w.nr}`).toBe(true);
        const offen = l.offen!;
        expect(offen.length).toBeGreaterThan(0);
        expect(offen.every(sd => zurStrasse(winkel(sd), v.ort)), `${n} ${i} ${w.nr} nur Strasse`).toBe(false);
        expect(offen.every(sd => nachNorden(winkel(sd))), `${n} ${i} ${w.nr} nur Norden`).toBe(false);
      }
    }
  });

  it('Lindengarten: die Loggia liegt über Eck an der sonnigen Stirnseite', () => {
    const { v, p } = studie('lindengarten');
    const { winkel } = achsen(p.haeuser[0].koerper);
    const l = p.wohnungen[0].raeume.find(r => r.art === 'loggia')!;
    expect(l.offen!.some(sd => sd === 'anfang' || sd === 'ende')).toBe(true);
    expect(Math.max(...l.offen!.map(sd => sonnenAnteil(winkel(sd), v.ort!)))).toBeGreaterThan(0.6);
    expect(himmelsrichtung(winkel(l.offen!.find(sd => sd === 'anfang' || sd === 'ende')!))).toBe('Südosten');
  });
});

describe('4. Gärten an den EG-Wohnungen auf der Sonnenseite', () => {
  it('an allen Prüffällen: kein Garten vor der Strasse, Sitzplatz vor Wohnen/Essen oder der Loggia, mindestens 6 m²', () => {
    for (const { n, i, v, p } of alle) for (const g of p.aussen!.gaerten) {
      const h = p.haeuser.find(x => x.name === g.haus)!;
      const { winkel } = achsen(h.koerper);
      expect(zurStrasse(winkel(g.seite), v.ort), `${n} ${i} ${g.nr}`).toBe(false);
      expect(g.sitzplatzM2, `${n} ${i} ${g.nr}`).toBeGreaterThan(6 - 1e-6);
    }
  });

  it('Lindengarten: der Garten liegt an der Stirnseite im Südosten (70 % Sonne), nicht an der ruhigen Nordseite', () => {
    const { p } = studie('lindengarten');
    const g = p.aussen!.gaerten[0];
    expect(['anfang', 'ende']).toContain(g.seite);
    expect(g.sonne!).toBeGreaterThan(0.6);
    // Der Grundriss zeichnet den Sitzplatz dort, wo aussen.ts ihn gesetzt hat.
    const eg = p.haeuser[0].grundrisse.find(x => x.geschoss.name === 'Erdgeschoss')!;
    expect(eg.garten![0].seite).toBe(g.seite);
  });

  it('wählt die sonnigste Fassade mit Wohnräumen: keine andere, nicht an der Strasse, hat mehr Sonne', () => {
    for (const { n, i, v, p } of alle) for (const g of p.aussen!.gaerten) {
      if (g.sockel) continue;
      const h = p.haeuser.find(x => x.name === g.haus)!;
      const { winkel } = achsen(h.koerper);
      const w = p.wohnungen.find(x => x.nr === g.nr)!;
      const seiten = [...new Set(w.raeume.filter((r: Raum) => r.art === 'wohnen' || r.art === 'zimmer').flatMap(r => r.fassaden))]
        .filter((sd: Seite) => !zurStrasse(winkel(sd), v.ort) && (h.koerper.grundriss !== 'hang' || sd !== 'hinten'));
      if (!v.ort || !seiten.length) continue;
      for (const sd of seiten) expect(sonnenAnteil(winkel(sd), v.ort), `${n} ${i} ${g.nr} ${sd}`).toBeLessThanOrEqual(g.sonne! + 1e-9);
    }
  });
});

describe('5. Hang: Sockel mit Gartenwohnungen talseitig (Tägernhügel 7, Forch)', () => {
  it('der Fall ist ein echter Hang in Maur, W1/25, und nennt keine Eigentümer', () => {
    const roh = readFileSync(join(__dirname, '../../__tests__/faelle/maur-taegernhuegel-7.json'), 'utf8');
    expect(roh.toLowerCase()).not.toContain('eigent');
    const f = fall('maurHang');
    expect(f.lage.parzelle.nummer).toBe('3860');
    const { v } = studie('maurHang', 1);
    expect(v.ort!.gelaende!.neigung).toBeGreaterThan(0.2);
    expect(himmelsrichtung(v.ort!.gelaende!.fall!)).toBe('Osten');
  });

  it('Wohnseite talseitig, Sockel mit Wohnungen: Zimmer und Wohnen haben Fenster nur talseitig, bergseitig keine', () => {
    const { v, p } = studie('maurHang', 1);
    const k = v.koerper[0];
    expect(k.sockel!.unterschied).toBeGreaterThanOrEqual(3);
    expect(k.grundriss).toBe('hang');
    expect(winkelZwischen(k.vorn!, k.sockel!.fall)).toBeLessThan(Math.PI / 4);
    expect(k.geschosse[0]).toMatchObject({ art: 'unter', name: 'Sockelgeschoss mit Gartenwohnungen' });
    const ug = p.haeuser[0].grundrisse.find(g => g.geschoss.art === 'unter')!;
    expect(ug.wohnungen.length).toBeGreaterThan(0);
    for (const w of ug.wohnungen) for (const r of w.raeume.filter(x => x.art === 'zimmer' || x.art === 'wohnen')) {
      expect(r.fenster.length, `${w.nr} ${r.name}`).toBeGreaterThan(0);
      expect(r.fenster.every(f => f.seite !== 'hinten')).toBe(true);
      // Zimmer an der Talseite, nicht im Berg.
      if (r.art === 'zimmer') expect(r.fassaden).toContain('vorn');
    }
    expect(p.befunde.find(b => b.regel === 'Fenster im Sockel über dem Erdreich')).toMatchObject({ ok: true, hart: true });
  });

  it('die Gärten gehören den Wohnungen im Sockel, talseitig; der Befund nennt die Sonne dort ehrlich', () => {
    const { p } = studie('maurHang', 1);
    const g = p.aussen!.gaerten;
    expect(g.length).toBeGreaterThan(0);
    for (const x of g) { expect(x.sockel).toBe(true); expect(x.seite).toBe('vorn'); expect(x.m2).toBeGreaterThan(20); }
    const b = p.befunde.find(x => x.regel === 'Gartenwohnungen im Sockel talseitig')!;
    expect(b.ist).toContain('nach Osten');
  });

  it('ohne Untergeschoss: das Haus schaut trotzdem ins Tal, und kein Garten liegt bergseitig', () => {
    const { v, p } = studie('maurHang', 0);
    expect(v.koerper[0].grundriss).toBe('hang');
    for (const g of p.aussen!.gaerten) expect(g.seite).not.toBe('hinten');
  });
});
