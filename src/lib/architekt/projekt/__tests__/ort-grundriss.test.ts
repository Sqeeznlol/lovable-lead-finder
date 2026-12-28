/**
 * Der Grundriss folgt dem Ort (Jury 19. Dezember zu 65998cc: «Lage und Grundriss sind dieselben Blöcke wie vorher,
 * nur mit Pfeilen daneben»). Je Punkt des Auftrags ein Test: Eingang an der Zugangsseite, Grundrisstyp nach Ort,
 * Loggia am Wohnen zur Sonne und Ruhe, Gärten auf der Sonnenseite, Sockel mit Gartenwohnungen am Hang (Tägernhügel 7,
 * Forch, Gemeinde Maur: 24 % Gefälle nach Osten, am 19. Dezember beim Kanton geholt).
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { abstandPunktStrecke } from '@/lib/architekt/geometrie';
import { volumenstudie } from '@/lib/architekt/studie';
import { variante } from '@/lib/architekt/volumen';
import { bauprojekt, achsen } from '@/lib/architekt/projekt';
import { grundrissAmOrt, himmelsrichtung, nachNorden, sonnenAnteil, sonnentag, winkelZwischen, zurStrasse } from '@/lib/architekt/projekt/ort';
import { EBEN } from '../aussenplatz';
import { gelaendeAmHaus } from '../ort';
import type { Bauprojekt, Haus, Raum, Seite } from '@/lib/architekt/projekt/typen';
import type { Variante } from '@/lib/architekt/typen';
import { MASSE } from '@/lib/architekt/projekt/katalog';
import { fall, FAELLE, ohneHauptseite, steiler } from '../../__tests__/faelle';
import { testVariante } from './hilfe';

const NORD = Math.PI / 2, SUED = -Math.PI / 2, OST = 0;
const sonne = { maerz: sonnentag('2026-03-20', [2686276, 1256511]), dezember: [], mittag: SUED };

const studie = (name: keyof typeof FAELLE, i = 0) => {
  const f = fall(name); const s = volumenstudie(f.lage, f.zone, 'ZH', f.zone.gemeinde);
  const v = s.varianten[i]; if ('grund' in v) throw new Error(v.grund);
  return { v, p: bauprojekt(v, s.recht) as Bauprojekt };
};
/**
 * Seit dem 27. Dezember 2026 halten die Häuser der Studie Ziffer, Gebäudeabstand und Hauptwohnseite: am Tägernhügel 7 ist es kleiner und hat weniger
 * Gefälle darunter. Was die Muster am Hang tun, prüfen diese Tests weiter an einem Haus, an dem sie gelten: `amHang` ohne die Regel zur
 * Hauptwohnseite (faelle.ts).
 */
const plan = (v: Variante | { grund: string }, recht: Parameters<typeof bauprojekt>[1]) => { if ('grund' in v) throw new Error(v.grund); return { v, p: bauprojekt(v, recht) as Bauprojekt }; };
const amHang = (art: 'realistisch' | 'maximal') => { const f = ohneHauptseite('maurHang'); return plan(variante(f.lage, f.recht, art), f.recht); };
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
      // Die Küche liegt im Streifen an der Strasse (die Zeile selbst steht am Bad, Test 6).
      expect(wek.teile.some(t => Math.abs(t.y0 - h.grundrisse[0].band.y0) < 1e-6 && wek.kuecheZeilen!.every(z => z.r.x0 < t.x1 && z.r.y1 <= t.y1 + 1e-6))).toBe(true);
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
    // Gleiche Sätze stehen seit Julians PDF von Lachen zusammengefasst, dann gross am Anfang.
    expect(p.offen.join(' ')).toMatch(/[üÜ]ber Eck mit 3\.5 statt 4\.5 Zimmern/);
  });

  it('durchgesteckt (Strasse gegenüber der Sonne): Nebenraumschicht an der Strasse, Zimmer und Wohnen zur Sonne', () => {
    const v = testVariante(30, 14, 3);
    v.koerper[0].vorn = SUED; v.koerper[0].grundriss = 'durchgesteckt';
    v.ort = { laerm: NORD, sonne } as never;
    const p = bauprojekt(v) as Bauprojekt;
    expect(p.wohnungen.length).toBeGreaterThan(0);
    // Die Kleinwohnung vor dem Treppenhaus (25. Dezember, teilen.ts) liegt nur an der Sonnenseite und hat kein Zimmer.
    for (const w of p.wohnungen.filter(x => x.zimmer >= 2)) {
      expect(w.muster).toBe('laerm');
      for (const z of w.raeume.filter(r => r.art === 'zimmer')) expect(z.fassaden).not.toContain('hinten');
    }
  });

  it('über die Ziffer wird nie gebaut, an keinem Prüffall', () => {
    for (const { n, i, v } of alle) expect(v.ziffer.erreicht, `${n} ${i}`).toBeLessThanOrEqual(v.ziffer.zulaessig + 0.5);
  });
});

describe('3. Loggia am Wohnraum, zur besten Sonnen- und Ruheseite, 2.00 m tief', () => {
  it('an allen Prüffällen: jede Loggia hat Glas zum Wohnen/Essen, ist 2.00 m, mindestens 1.40 m tief und nicht nur zur Strasse oder nach Norden offen', () => {
    for (const { n, i, v, p } of alle) for (const h of p.haeuser) {
      const { winkel } = achsen(h.koerper);
      for (const w of h.grundrisse.flatMap(g => g.wohnungen)) {
        const l = w.raeume.find(r => r.art === 'loggia');
        if (!l) continue;
        const t = l.teile[0];
        // 2.00 m, wo es geht; am Wohnen lieber 1.40 m (WBS 2015) als ein Balkon von 2.00 m vor dem Schlafzimmer (25. Dezember, Winterthur).
        expect(Math.min(t.x1 - t.x0, t.y1 - t.y0), `${n} ${i} ${w.nr}`).toBeGreaterThanOrEqual(1.4 - 1e-6);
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
    const l = p.wohnungen.find(w => /1\. Obergeschoss/.test(w.geschoss))!.raeume.find(r => r.art === 'loggia')!;
    expect(l.offen!.some(sd => sd === 'anfang' || sd === 'ende')).toBe(true);
    expect(Math.max(...l.offen!.map(sd => sonnenAnteil(winkel(sd), v.ort!)))).toBeGreaterThan(0.6);
    expect(himmelsrichtung(winkel(l.offen!.find(sd => sd === 'anfang' || sd === 'ende')!))).toBe('Südosten');
  });
});

/** Ob das Gelände 1 m vor einer Fassade überall auf der Höhe des Erdgeschossbodens liegt (aussenplatz.ts, EBEN). */
const eben = (h: Haus, sd: Seite, v: Variante) => {
  const { inLandesnetz } = achsen(h.koerper), T = h.koerper.tiefe, L = h.koerper.laenge, z = gelaendeAmHaus(h.koerper, v.ort?.gelaende);
  const p = (t: number): [number, number] => (sd === 'vorn' ? [L * t, T + 1] : sd === 'hinten' ? [L * t, -1] : sd === 'ende' ? [L + 1, T * t] : [-1, T * t]);
  return [0, 0.5, 1].every(t => { const q = z(inLandesnetz(p(t))); return q >= -EBEN.tiefer && q <= EBEN.hoeher; });
};

/** Ob der Weg zum Haus dort liegt: sein Belag macht das Gelände eben, ein Garten hat daneben keinen Platz. */
const belegt = (h: Haus, sd: Seite, p: Bauprojekt) => {
  const { inLandesnetz } = achsen(h.koerper), T = h.koerper.tiefe, L = h.koerper.laenge;
  return p.aussen!.eingaenge.some(e => e.weg && [0, 0.25, 0.5, 0.75, 1].some(t => { const q = inLandesnetz(sd === 'vorn' ? [L * t, T + 1] : sd === 'hinten' ? [L * t, -1] : sd === 'ende' ? [L + 1, T * t] : [-1, T * t]); return e.weg!.slice(1).some((b, k) => abstandPunktStrecke(q, e.weg![k], b) < e.breite / 2 + 1); }));
};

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

  it('wählt die sonnigste ebenerdige Fassade am Wohnen: keine andere, nicht an der Strasse, hat mehr Sonne', () => {
    for (const { n, i, v, p } of alle) for (const g of p.aussen!.gaerten) {
      if (g.sockel) continue;
      const h = p.haeuser.find(x => x.name === g.haus)!;
      const { winkel } = achsen(h.koerper);
      const w = p.wohnungen.find(x => x.nr === g.nr)!;
      const seiten = [...new Set(w.raeume.filter((r: Raum) => r.art === 'wohnen').flatMap(r => r.fassaden))]
        .filter((sd: Seite) => !zurStrasse(winkel(sd), v.ort) && (h.koerper.grundriss !== 'hang' || sd !== 'hinten') && eben(h, sd, v) && !belegt(h, sd, p));
      if (!v.ort || !seiten.length) continue;
      for (const sd of seiten) expect(sonnenAnteil(winkel(sd), v.ort), `${n} ${i} ${g.nr} ${sd}`).toBeLessThanOrEqual(g.sonne! + 1e-9);
    }
  });
});

describe('5. Hang: Sockel nur, wo er talseitig frei liegt (Tägernhügel 7, Forch; Jury 19. Dezember)', () => {
  // Der echte Hang (24 %) und dasselbe Grundstück mit nachgestelltem Gelände (Abweichung vom Mittel × 2.5, rund 60 %).
  const steil = () => {
    const f = steiler('maurHang', 2.5), recht = { ...f.recht, hauptseiteRegel: null };
    return plan(variante(f.lage, recht, 'maximal'), recht);
  };

  it('der Fall ist ein echter Hang in Maur, W1/25, und nennt keine Eigentümer', () => {
    const roh = readFileSync(join(__dirname, '../../__tests__/faelle/maur-taegernhuegel-7.json'), 'utf8');
    expect(roh.toLowerCase()).not.toContain('eigent');
    const f = fall('maurHang');
    expect(f.lage.parzelle.nummer).toBe('3860');
    const { v } = studie('maurHang', 1);
    expect(v.ort!.gelaende!.neigung).toBeGreaterThan(0.2);
    expect(himmelsrichtung(v.ort!.gelaende!.fall!)).toBe('Osten');
  });

  it('1. echter Hang (24 %): das Gelände an der Talfassade liegt über dem Boden des Untergeschosses, also kein Sockel, keine Wohnung im Untergeschoss', () => {
    const { v, p } = amHang('maximal');
    const k = v.koerper[0];
    expect(k.grundriss).toBe('hang');
    // Der Keller steht, wie das Recht das Haus talseitig zulässt (`bodenAmHang`): auch dort im Erdreich.
    expect(k.hang!.talGelaende!).toBeGreaterThan(1.0);
    expect(k.sockel).toBeNull();
    expect(k.geschosse[0]).toMatchObject({ art: 'unter', name: 'Untergeschoss mit Keller und Technik' });
    const ug = p.haeuser[0].grundrisse.find(g => g.geschoss.art === 'unter')!;
    expect(ug.wohnungen).toEqual([]);
    expect(ug.frei.some(r => r.name === 'Keller und Technik (Haus)')).toBe(true);
    expect(p.befunde.find(b => b.regel === 'Fenster im Sockel über dem Erdreich')).toBeUndefined();
    expect(v.pruefen.join(' ')).toContain('Gerechnet ist darin kein Wohnraum');
    for (const g of p.aussen!.gaerten) { expect(g.sockel).toBe(false); expect(g.seite).not.toBe('hinten'); }
  });

  it('1. steiler Hang: der Befund vergleicht am Fusspunkt der Talfassade Boden und Gelände', () => {
    const { v, p } = steil();
    const k = v.koerper[0];
    expect(k.hang!.talGelaende!).toBeLessThanOrEqual(0);
    expect(k.geschosse[0]).toMatchObject({ art: 'unter', name: 'Sockelgeschoss mit Gartenwohnungen' });
    const b = p.befunde.find(x => x.regel === 'Fenster im Sockel über dem Erdreich')!;
    expect(b).toMatchObject({ ok: true, hart: true });
    expect(b.ist).toMatch(/Gelände [\d.]+ m unter dem Boden/);
    const ug = p.haeuser[0].grundrisse.find(g => g.geschoss.art === 'unter')!;
    expect(ug.wohnungen.length).toBeGreaterThan(0);
    for (const w of ug.wohnungen) for (const r of w.raeume.filter(x => x.art === 'zimmer' || x.art === 'wohnen')) {
      expect(r.fenster.length, `${w.nr} ${r.name}`).toBeGreaterThan(0);
      expect(r.fenster.every(f => f.seite !== 'hinten')).toBe(true);
      if (r.art === 'zimmer') expect(r.fassaden).toContain('vorn');
    }
  });

  it('2. die Gartenwohnung hat keinen Keller und keinen langen Gang: Keller und Technik gehören dem Haus, vom Treppenhaus aus', () => {
    const { p } = steil();
    const ug = p.haeuser[0].grundrisse.find(g => g.geschoss.art === 'unter')!;
    for (const w of ug.wohnungen) {
      expect(w.raeume.some(r => /Keller|Entrée/.test(r.name)), w.nr).toBe(false);
      // Nebenfläche und Verkehr zusammen höchstens ein Drittel der Hauptnutzfläche (vorher 77 zu 98 m²).
      expect(w.nnf + w.vf, w.nr).toBeLessThan(w.hnf / 3);
    }
    expect(ug.frei.some(r => r.name === 'Keller und Technik (Haus)')).toBe(true);
    expect(ug.frei.some(r => r.name === 'Gang (Haus)')).toBe(true);
  });

  it('3. der Sitzplatz liegt vor dem Wohnen an der Wohnseite der Wohnung, nicht neben den Zimmern', () => {
    for (const { v, p } of [steil(), studie('lindengarten'), studie('neubrunnen')]) for (const g of p.aussen!.gaerten) {
      const h = p.haeuser.find(x => x.name === g.haus)!;
      const gr = h.grundrisse.find(x => x.garten?.some(y => y.nr === g.nr))!;
      const w = gr.wohnungen.find(x => x.nr === g.nr)!;
      const wek = w.raeume.find(r => r.art === 'wohnen')!;
      // Die Seite des Sitzplatzes ist eine Fassade des Wohnens.
      expect(wek.fassaden, `${v.titel} ${g.nr}`).toContain(g.seite);
      // Und der Sitzplatz liegt der Länge nach vor dem Wohnen: seine Spanne liegt in der des Wohnens an dieser Fassade.
      const s = gr.garten!.find(y => y.nr === g.nr)!.sitzplatz;
      const quer = g.seite === 'vorn' || g.seite === 'hinten';
      const an = wek.teile.filter(t => g.seite === 'vorn' ? Math.abs(t.y1 - gr.band.y1) < 0.01 : g.seite === 'hinten' ? Math.abs(t.y0 - gr.band.y0) < 0.01 : g.seite === 'ende' ? Math.abs(t.x1 - gr.band.x1) < 0.01 : Math.abs(t.x0 - gr.band.x0) < 0.01);
      const lo = Math.min(...an.map(t => (quer ? t.x0 : t.y0))), hi = Math.max(...an.map(t => (quer ? t.x1 : t.y1)));
      expect(quer ? s.x0 : s.y0, g.nr).toBeGreaterThanOrEqual(lo - 0.01);
      expect(quer ? s.x1 : s.y1, g.nr).toBeLessThanOrEqual(hi + 0.01);
    }
  });

  it('ohne Untergeschoss: das Haus schaut trotzdem ins Tal, und kein Garten liegt bergseitig', () => {
    const { v, p } = amHang('realistisch');
    expect(v.koerper[0].grundriss).toBe('hang');
    for (const g of p.aussen!.gaerten) expect(g.seite).not.toBe('hinten');
  });
});

describe('Jury 19. Dezember, Lindengartenstrasse 6', () => {
  it('4. im Geschoss mit den Gärten keine Loggia: der Sitzplatz ersetzt sie, ihre Fläche gehört dem Wohnen', () => {
    for (const { n, i, p } of alle) for (const g of p.aussen!.gaerten) {
      const w = p.wohnungen.find(x => x.nr === g.nr)!;
      expect(w.raeume.some(r => r.art === 'loggia'), `${n} ${i} ${g.nr}`).toBe(false);
    }
    // Darüber bleibt die Loggia.
    const { p } = studie('lindengarten');
    expect(p.wohnungen.find(w => /1\. Obergeschoss/.test(w.geschoss))!.raeume.some(r => r.art === 'loggia')).toBe(true);
  });

  it('6. die Küchenzeile steht an der Innenwand zum Bad, nicht vor den Fenstern', () => {
    const { p } = studie('lindengarten');
    for (const w of p.wohnungen.filter(x => x.muster === 'eck')) {
      const wek = w.raeume.find(r => r.art === 'wohnen')!;
      const bad = w.raeume.find(r => r.art === 'bad')!.teile[0];
      // Die Zeile mit dem Rücken eine Wand vor dem Bad; an y0 liegt die Fassade mit den Fenstern (Lage: kueche.ts).
      expect(wek.kuecheZeilen).toHaveLength(1);
      expect(wek.kuecheZeilen![0].front).toBe('y0');
      expect(bad.y0 - wek.kuecheZeilen![0].r.y1).toBeCloseTo(MASSE.wandLeicht, 6);
      const fensterAnY0 = wek.fenster.some(f => f.seite === 'hinten');
      expect(fensterAnY0).toBe(true);
    }
  });

  it('7. «3.5 statt 4.5 Zimmer» steht als Frage an Tim und Julian, nicht als Entscheid', () => {
    const { p } = studie('lindengarten');
    expect(p.offen.join(' ')).toContain('Tim und Julian entscheiden');
  });
});
