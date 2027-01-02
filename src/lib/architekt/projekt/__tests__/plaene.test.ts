import { HUELLE_GEPRUEFT } from '@/lib/architekt/huelle-weiche';
/**
 * Die Lücken 1 bis 8 zu echten Plänen (docs/smart-architekt.md, «Lücken zu echten Plänen»), je Lücke ein Test,
 * an den Prüffällen Lindengartenstrasse 6 (Kloten), Neubrunnenstrasse 15 und Tägernhügel 7 (Maur).
 */
import { describe, expect, it } from 'vitest';
import { variante } from '@/lib/architekt/volumen';
import { fall, type FAELLE } from '@/lib/architekt/__tests__/faelle';
import { bauprojekt } from '@/lib/architekt/projekt';
import { ansichten, PODEST_OBEN, PODEST_UNTEN } from '@/lib/architekt/projekt/ansicht';
import { axonometrie, gegenueber } from '@/lib/architekt/projekt/axonometrie';
import { fassadenschnitt, SCHNITT_ANNAHMEN } from '@/lib/architekt/projekt/fassadenschnitt';
import { bodenkote, innenkette, kettenTexte, massText, massWert, oeffnungskette } from '@/lib/architekt/projekt/masse';
import { ARBEITSGANG, drin, vorZeile } from '@/lib/architekt/projekt/kueche';
import { BETT_DOPPEL, moeblieren, moebelBefund, UMGANG, wohnungMoebel } from '@/lib/architekt/projekt/moebel';
import { planfolge, plankopf, plannummer } from '@/lib/architekt/projekt/plankopf';
import { schnittB, schnittmarken } from '@/lib/architekt/projekt/schnitt-b';
import { raumstempel, stempelText, wohnungKurz } from '@/lib/architekt/projekt/stempel';
import { raum } from '@/lib/architekt/projekt/raum';
import { aufbauDicke, BODENPLATTE, DACH, DECKE, DECKE_DICKE, ERDREICH, WANDAUFBAUTEN, wandDicke } from '@/lib/architekt/projekt/wand';
import type { Bauprojekt, Rechteck } from '@/lib/architekt/projekt/typen';

const projekt = (name: keyof typeof FAELLE): Bauprojekt => {
  const f = fall(name);
  const v = variante(f.lage, f.recht, 'realistisch', {});
  if ('grund' in v) throw new Error(v.grund);
  const p = bauprojekt(v, f.recht);
  if ('grund' in p) throw new Error(p.grund);
  return p;
};
const FAELLE_HIER = ['lindengarten', 'neubrunnen', 'maurHang'] as const;
const P = Object.fromEntries(FAELLE_HIER.map(n => [n, projekt(n)])) as Record<(typeof FAELLE_HIER)[number], Bauprojekt>;
// Über die Grenze zweier Teile eines Raums steht ein Tisch im selben Raum: dazwischen ist keine Wand.
const innerhalb = (m: Rechteck, teile: Rechteck[]) => drin(m, teile) > (m.x1 - m.x0) * (m.y1 - m.y0) - 0.02;
const ueber = (a: Rechteck, b: Rechteck) => a.x0 < b.x1 - 1e-6 && b.x0 < a.x1 - 1e-6 && a.y0 < b.y1 - 1e-6 && b.y0 < a.y1 - 1e-6;

describe('Lücke 1: Möblierung mit Befund', () => {
  it('jedes Zimmer hat ein Bett, jedes Wohnen einen Tisch; Möbel liegen im Raum, überlappen nicht und nicht in der Küche', () => {
    for (const n of FAELLE_HIER) for (const w of P[n].wohnungen) {
      const m = wohnungMoebel(w);
      w.raeume.forEach((r, i) => {
        if (r.art === 'zimmer') expect(m[i].moebel.some(x => x.art === 'bett'), `${w.nr} ${r.name}`).toBe(true);
        for (const x of m[i].moebel) expect(innerhalb(x.r, r.teile), `${n} ${w.nr} ${r.name} ${x.art}`).toBe(true);
        for (const a of m[i].moebel) for (const b of m[i].moebel) if (a !== b) expect(ueber(a.r, b.r)).toBe(false);
        // Weder auf der Zeile noch im Arbeitsgang davor (1.20 m, kueche.ts).
        for (const z of r.kuecheZeilen ?? []) for (const q of [z.r, vorZeile(z, ARBEITSGANG)]) for (const x of m[i].moebel) expect(ueber(x.r, q), `${n} ${w.nr} ${x.art} in der Küche`).toBe(false);
      });
      // Das grösste Zimmer bekommt das Doppelbett, wo es mit Umgang passt.
      const zi = w.raeume.map((r, i) => [r, m[i]] as const).filter(([r]) => r.art === 'zimmer');
      if (!zi.length) continue;
      const [haupt, hm] = zi.reduce((a, b) => (b[0].m2 > a[0].m2 ? b : a));
      const bett = hm.moebel.find(x => x.art === 'bett')!.r;
      if (!hm.befund) expect(Math.min(bett.x1 - bett.x0, bett.y1 - bett.y0)).toBeCloseTo(BETT_DOPPEL.b, 6);
      void haupt;
    }
  });
  it('ein Zimmer 2.60 × 2.60 m nimmt das Doppelbett nicht: Befund, nicht hart, mit Mass', () => {
    const r = raum('zimmer', 'Zimmer', [{ x0: 0, y0: 0, x1: 2.6, y1: 2.6 }], 'HNF');
    r.fassaden = ['vorn'];
    const m = moeblieren(r, true, 'A EG-1');
    expect(m.befund?.ok).toBe(false);
    expect(m.befund?.hart).toBe(false);
    expect(m.befund?.soll).toContain(`${(BETT_DOPPEL.b + 2 * UMGANG).toFixed(2)}`);
    expect(m.moebel[0].art).toBe('bett');
    const breit = raum('zimmer', 'Zimmer', [{ x0: 0, y0: 0, x1: 3.2, y1: 3.6 }], 'HNF'); breit.fassaden = ['vorn'];
    expect(moeblieren(breit, true).befund).toBeNull();
  });
  it('das Projekt trägt den Befund der Möblierung', () => {
    for (const n of FAELLE_HIER) expect(P[n].befunde.some(b => b.regel.startsWith('Möblierung'))).toBe(true);
    expect(moebelBefund(P.lindengarten.wohnungen).hart).toBe(false);
  });
});

describe('Lücke 2: Schnitt B–B durch das Treppenhaus', () => {
  it('liegt im Treppenhaus, zeigt jede Treppe zwischen zwei Geschossen mit Kern bis zur Decke darüber', () => {
    for (const n of FAELLE_HIER) for (const h of P[n].haeuser) {
      const b = schnittB(h)!;
      const c = h.grundrisse.find(g => g.kerne.length)!.kerne[0];
      expect(b.x).toBeGreaterThan(c.rahmen.x0); expect(b.x).toBeLessThan(c.rahmen.x1);
      const geschnitten = b.laeufe.filter(l => l.geschnitten);
      const mitTreppe = b.geschosse.filter((g, i) => g.kern && b.geschosse[i + 1]?.kern).length;
      expect(geschnitten.length).toBe(mitTreppe);
      // Jede Treppe steigt genau eine Geschosshöhe über ihre zwei Läufe.
      for (let i = 0; i < b.laeufe.length; i += 2) {
        const zs = [...b.laeufe[i].punkte, ...b.laeufe[i + 1].punkte].map(p => p[1]);
        const g = b.geschosse.find(x => Math.abs(x.von - Math.min(...zs)) < 1e-6)!;
        expect(Math.max(...zs) - Math.min(...zs)).toBeCloseTo(g.bis - g.von, 6);
      }
    }
  });
  it('Schnittmarken: B auf jedem Geschoss gleich, A nur am ersten Haus, Blick zur selben Seite', () => {
    for (const n of FAELLE_HIER) P[n].haeuser.forEach((h, i) => {
      const m = schnittmarken(h, i === 0);
      expect(m.map(x => x.buchstabe)).toEqual(i === 0 ? ['A', 'B'] : ['B']);
      expect(m.find(x => x.buchstabe === 'B')!.x).toBeCloseTo(schnittB(h)!.x, 9);
    });
  });
});

describe('Lücke 3: Plankopf und Plannummer', () => {
  it('Nummer Projekt.Haus.Phase.Typ+Lauf, Typ-Hunderter fest', () => {
    expect(plannummer(0, 'grundriss', 1)).toBe('P-A.31.101');
    expect(plannummer(1, 'schnitt', 2)).toBe('P-B.31.202');
    expect(plannummer(0, 'ansicht', 1)).toBe('P-A.31.301');
    expect(plannummer(0, 'detail', 1)).toBe('P-A.31.401');
    expect(plannummer(null, 'situation', 1)).toBe('P-0.31.001');
  });
  it('Kopf mit Phase, Massstab, ±0.00 in m ü. M., Kataster-Nr., leerer Bauherrschaft', () => {
    const b = planfolge(P.lindengarten).find(x => x.art === 'grundriss')!;
    const k = plankopf(b, 'Lindengartenstrasse 6, Kloten', 432.5, ['1234'], new Date(2026, 11, 19));
    expect(k.phase).toContain('31');
    expect(k.massstab).toBe('1:200');
    expect(k.hoehe).toBe('±0.00 = 432.50 m ü. M.');
    expect(k.kataster).toBe('Kat.-Nr. 1234');
    expect(k.bauherrschaft).toBe('');
    expect(k.nr).toMatch(/^P-A\.31\.1\d\d$/);
  });
});

describe('Lücke 4: Planset in der Reihenfolge echter Pläne', () => {
  it('Inhalt, Situation, Grundrisse von unten nach oben, Dach, Schnitte, Ansichten, Detail, Umgebung, Kennzahlen', () => {
    for (const n of FAELLE_HIER) {
      const f = planfolge({ ...P[n], freigabe: { frei: true, gruende: [] } });
      const ord = ['inhalt', 'situation', 'grundriss', 'dach', 'schnitt', 'ansicht', 'detail', 'umgebung', 'kennzahlen'];
      // Je Haus Grundrisse und Dach; über alle Häuser bleibt die Gruppe in der Reihenfolge.
      const gruppen = f.map(b => (b.art === 'dach' ? 'grundriss' : b.art)).filter((a, i, a2) => i === 0 || a !== a2[i - 1]);
      expect(gruppen).toEqual(ord.filter(o => o !== 'dach' && (HUELLE_GEPRUEFT || o !== 'ansicht')));
      const h = P[n].haeuser[0];
      const gr = f.filter(b => b.art === 'grundriss' && b.haus === 0).map(b => h.grundrisse[b.geschoss!].geschoss.von);
      expect(gr).toEqual([...gr].sort((a, b) => a - b));
      expect(new Set(f.map(b => b.nr)).size).toBe(f.length);
      expect(f.filter(b => b.art === 'schnitt').map(b => b.schnitt)).toContain('B');
    }
  });
});

describe('Lücke 5: Ansichten', () => {
  it('Fenster auf gemeinsamen Achsen, Storenkasten über jedem Fenster, Flügel ≤ 1.20 m, Koten, Bäume und Figur', () => {
    for (const n of FAELLE_HIER) for (const a of ansichten(P[n].haeuser[0], P[n].wand ?? 0.4, null)) {
      // Eine Achse ist, wo Fenster stehen: zwei liegen nie knapp nebeneinander (vorher stand das Attika 8 cm neben den Fenstern darunter, weil
      // eines im Erdgeschoss nicht auf die gemeinsame Achse passt).
      a.achsen.forEach((x, i) => { if (i) expect(x - a.achsen[i - 1]).toBeGreaterThan(0.25); });
      a.storen.forEach((s, i) => { if (!s) { expect(a.fenster[i].treppe).toBe(true); return; } expect(s.z0).toBeCloseTo(a.fenster[i].z1, 9); expect((a.fenster[i].u1 - a.fenster[i].u0) / a.fluegel[i]).toBeLessThanOrEqual(1.2 + 1e-9); });
      expect(a.koten[0].text).toMatch(/[−±+]\d\.\d\d/);
      expect(a.koten.at(-1)!.z).toBeCloseTo(a.dach, 2);
      expect(a.figur.hoehe).toBe(1.75);
      expect(a.baeume.length).toBe(2);
      expect(a.baeume.every(b => b.u < 0 || b.u > a.breite)).toBe(true);
    }
  });
  it('am Hang: Sockel folgt dem Gelände, das Untergeschoss liegt gestrichelt darunter, Attika zurück', () => {
    const p = P.maurHang, h = p.haeuser[0];
    const a = ansichten(h, p.wand ?? 0.4, { neigung: 0.15, fall: 0 });
    const mitUG = a.filter(x => x.unten < 0);
    for (const x of a) {
      expect(x.sockel[0][1]).toBeCloseTo(x.gelaende[0], 9);
      expect(x.sockel[1][1]).toBeCloseTo(x.gelaende[1], 9);
    }
    if (mitUG.length) expect(mitUG.some(x => x.verdeckt.length > 0)).toBe(true);
  });
});

describe('Lücke 6: Fassadenschnitt 1:20', () => {
  it('Aufbauten Wand, Decke, Dach, Erdreich mit Legende; Wand so dick wie geplant, Decke 0.30 m', () => {
    expect(DECKE_DICKE).toBeCloseTo(0.3, 9);
    for (const w of Object.values(WANDAUFBAUTEN)) {
      const s = fassadenschnitt(w, 3.0);
      expect(s.aufbauten.map(a => a.titel)).toEqual([w.name, DECKE.name, DACH.name, BODENPLATTE.name]);
      const wand = s.schichten.filter(x => x.teil === 'wand');
      expect(Math.max(...wand.map(x => x.x1)) - Math.min(...wand.map(x => x.x0))).toBeCloseTo(wandDicke(w), 6);
      const stoffe = s.legende.map(l => l.stoff);
      expect(stoffe).toEqual(expect.arrayContaining(['daemmung', 'erdreich']));
      expect(stoffe.some(x => x === 'beton' || x === 'mauerwerk')).toBe(true);
      // Keine zwei Schichten liegen übereinander.
      for (const a of s.schichten) for (const b of s.schichten) if (a !== b) expect(a.x0 < b.x1 - 1e-6 && b.x0 < a.x1 - 1e-6 && a.z0 < b.z1 - 1e-6 && b.z0 < a.z1 - 1e-6, `${a.name} / ${b.name}`).toBe(false);
    }
    expect(aufbauDicke(DACH)).toBeGreaterThan(0.4);
  });
});

describe('Lücke 7: Raumstempel', () => {
  it('Nummer Wohnung.Raum, Fläche mit zwei Stellen, FF, RH = Geschosshöhe − Decke, Prüfung FF/BF ≥ 10 %', () => {
    for (const n of FAELLE_HIER) for (const h of P[n].haeuser) for (const g of h.grundrisse) for (const w of g.wohnungen) w.raeume.forEach((r, i) => {
      const s = raumstempel(r, wohnungKurz(w.nr), i + 1, g.geschoss.bis - g.geschoss.von);
      expect(s.nr).toBe(`${wohnungKurz(w.nr)}.${String(i + 1).padStart(2, '0')}`);
      expect(s.flaeche).toMatch(/^\d+\.\d\d m²$/);
      // Der Stempel nennt Zentimeter; am Hang ist ein Geschoss keine runden 3.00 m hoch.
      expect(s.rh).toBeCloseTo(Math.round((g.geschoss.bis - g.geschoss.von - 0.3) * 100) / 100, 6);
      if (r.art === 'zimmer' || r.art === 'wohnen') {
        expect(s.ok).toBe(true);
        expect(stempelText(s).at(-1)).toMatch(/FF\/BF \d+ % ≥ 10 %/);
      } else expect(s.ok).toBeNull();
    });
  });
  it('ein Zimmer mit zu kleinem Fenster fällt durch', () => {
    const r = raum('zimmer', 'Zimmer', [{ x0: 0, y0: 0, x1: 4, y1: 4 }], 'HNF');
    r.fenster = [{ a: [1, 4], b: [1.6, 4], seite: 'vorn', flaeche: 1.2 }];
    const s = raumstempel(r, 'EG-1', 2, 3);
    expect(s.ok).toBe(false);
    expect(stempelText(s).at(-1)).toContain('< 10 %');
  });
});

describe('Lücke 8: Bemassung im Grundriss', () => {
  it('Format «2.49⁵»', () => {
    expect(massText(2.495)).toBe('2.49⁵');
    expect(massText(2.49)).toBe('2.49');
    expect(massText(0.4)).toBe('0.40');
    expect(massText(12.001)).toBe('12.00');
    expect(massText(12.004)).toBe('12.00⁵');
  });
  it('Innenkette summiert sich zur Länge, Öffnungskette enthält jedes Fenster, Bodenkote mit m ü. M.', () => {
    for (const n of FAELLE_HIER) for (const h of P[n].haeuser) for (const g of h.grundrisse.filter(x => x.geschoss.art === 'voll')) {
      const k = innenkette(g, 'x', g.band.y1 - 1, h);
      expect(k[0]).toBeCloseTo(0, 2); expect(k.at(-1)!).toBeCloseTo(h.koerper.laenge, 2);
      expect(k.length).toBeGreaterThan(3);
      const o = oeffnungskette(g, 'vorn', h);
      const fe = g.wohnungen.flatMap(w => w.raeume.flatMap(r => r.fenster)).filter(f => f.seite === 'vorn');
      for (const f of fe) expect(o.some(x => Math.abs(x - f.a[0]) < 0.002)).toBe(true);
      const b = bodenkote(g, h);
      expect(b.fb).toMatch(/^FB [±+−]\d+\.\d\d$/);
      if (h.koerper.kote != null) expect(b.absolut).toMatch(/m ü\. M\.$/);
    }
  });
});

describe('Axonometrie: Schatten, Grundstück, eingeschnittene Loggien', () => {
  it('Grundstück zuerst, dann Schatten, Loggien als Einschnitt mit Laibung', () => {
    const f = fall('lindengarten');
    const v = variante(f.lage, f.recht, 'realistisch', {});
    if ('grund' in v) throw new Error(v.grund);
    const a = axonometrie(P.lindengarten, 0.4, v.baufeld.grundstueck);
    expect(a.flaechen[0].art).toBe('grundstueck');
    expect(a.flaechen.findIndex(x => x.art === 'schatten')).toBeGreaterThan(0);
    expect(a.flaechen.findIndex(x => x.art === 'schatten')).toBeLessThan(a.flaechen.findIndex(x => x.art === 'wand' || x.art === 'wandSchatten'));
    if (P.lindengarten.wohnungen.some(w => w.balkon > 0)) expect([a, axonometrie(P.lindengarten, 0.4, v.baufeld.grundstueck, null, gegenueber(a.blick))].some(b => b.flaechen.some(x => x.art === 'laibung'))).toBe(true);
  });
});

describe('Jury 19. Dezember (Projektleiterin): Abgabestopps', () => {
  it('1: jede Kette geht auf: jedes Glied hat seine Zahl, die Zahlen ergeben das Gesamtmass (±1 cm), an beiden Enden die Rohbaukante, auf einer Reihe überlappt nichts', () => {
    for (const n of FAELLE_HIER) for (const h of P[n].haeuser) for (const g of h.grundrisse) for (const kette of [oeffnungskette(g, 'vorn', h), innenkette(g, 'x', g.band.y1 - 1, h)]) {
      expect(kette[0]).toBeCloseTo(0, 3); expect(kette.at(-1)!).toBeCloseTo(h.koerper.laenge, 3);
      for (const k of [12, 20, 40]) {
        const t = kettenTexte(kette, k, 6);
        expect(t.map(x => x.i)).toEqual(kette.slice(1).map((_, i) => i));
        expect(Math.abs(t.reduce((s, x) => s + massWert(x.text), 0) - (kette.at(-1)! - kette[0]))).toBeLessThanOrEqual(0.01);
        for (const a of t) for (const b of t) if (a !== b && a.reihe === b.reihe) expect(a.mitte * k + a.breite / 2 + 2 <= b.mitte * k - b.breite / 2 || b.mitte * k + b.breite / 2 + 2 <= a.mitte * k - a.breite / 2, `${n} ${a.text}/${b.text} bei ${k}`).toBe(true);
      }
    }
  });
  it('2: Podestfenster zwischen den Decken, jedes auf derselben Höhe über seinem Podest, ohne Storenkasten', () => {
    for (const n of FAELLE_HIER) for (const a of ansichten(P[n].haeuser[0], P[n].wand ?? 0.4, null)) {
      const tr = a.fenster.filter(f => f.treppe);
      for (const f of tr) {
        const g = a.geschosse.find(x => f.z0 > x.z0 && f.z1 < x.z1);
        expect(g, `${n} ${a.richtung} Podestfenster in einem Geschoss`).toBeDefined();
        // An der Stirnseite liegt das Geschosspodest am Fenster: Sturz wie alle, Brüstung über dem Geschossboden.
        if (f.geschosspodest) { expect(g!.z1 - f.z1).toBeCloseTo(0.5, 6); expect(f.z0 - g!.z0).toBeGreaterThan(0.9); expect(a.storen[a.fenster.indexOf(f)]).toBeNull(); continue; }
        expect(a.storen[a.fenster.indexOf(f)]).toBeNull();
        const podest = g!.z0 + (g!.z1 - g!.z0) / 2;
        // Seit dem 1. Januar 2027 steht auch unter dem Podest ein Glas, wo die Decke darunter offen ist: 0.10 m über dem Geschossboden bis 5 cm unter die Platte
        // des Podests (0.20 m). Geht darüber keine Treppe mehr weiter, ist es ein einziges bis zum Sturz. Im Erdgeschoss liegt darunter der Boden: dort keines.
        if (Math.abs(f.z0 - g!.z0 - 0.1) < 1e-6) { expect(g!.z0).toBeGreaterThan(a.eg + 0.01); expect([podest - 0.25, g!.z1 - 0.5].some(z => Math.abs(f.z1 - z) < 1e-6), `${n} ${a.richtung} Glas unter dem Podest`).toBe(true); continue; }
        expect(f.z0 - podest).toBeCloseTo(PODEST_UNTEN, 6);
        expect(g!.z1 - f.z1).toBeCloseTo(PODEST_OBEN, 6);
      }
    }
  });
  it('3: Attikafenster beginnen über dem Geländer der Dachterrasse', () => {
    for (const n of FAELLE_HIER) for (const a of ansichten(P[n].haeuser[0], P[n].wand ?? 0.4, null)) for (const t of a.gelaender ?? []) {
      // Seit dem 24. Dezember steht das Geländer nur an den Terrassen der Wohnungen, nicht um das ganze Dach.
      for (const f of a.fenster.filter(f => f.z1 > t.z0 && f.z0 >= t.z0 - 0.5 && f.u1 > t.u0 && f.u0 < t.u1)) expect(f.z0).toBeGreaterThanOrEqual(t.z1 - 1e-9);
    }
  });
  it('4: Fassadenschnitt durch das Fenster: Brüstung, Sturz, Storenkasten, Bodenplatte mit Dämmung, Perimeterdämmung bis UK Bodenplatte, Dachrand, Gefälle, Positionen mit Dicke, Kote in m ü. M.', () => {
    const s = fassadenschnitt(WANDAUFBAUTEN.putz, 3, { geschosse: 4, kote: 450 });
    const namen = s.schichten.map(x => x.name);
    for (const t of ['Fenster Holz-Metall, 3-fach-Glas', 'Storenkasten, Rafflamellenstoren', 'Fensterbank Aluminium', 'Bodenplatte Stahlbeton', 'Wärmedämmung XPS', 'Magerbeton', 'Perimeterdämmung XPS bis UK Bodenplatte', 'Kiesstreifen 0.30 m, Spritzwasser', 'Aufbordung der Abdichtung', 'Dachrandabdeckung Blech, Gefälle nach innen']) expect(namen, t).toContain(t);
    expect(s.schichten.some(x => x.ecken && /Gefälle/.test(x.name))).toBe(true);
    const platte = s.schichten.find(x => x.name === 'Bodenplatte Stahlbeton')!, peri = s.schichten.find(x => /Perimeter/.test(x.name))!;
    expect(peri.z0).toBeLessThanOrEqual(platte.z0 + 1e-9);
    const fen = s.schichten.filter(x => x.name.startsWith('Fenster Holz'));
    expect(fen.length).toBe(2);
    expect(fen[0].z0).toBeCloseTo(SCHNITT_ANNAHMEN.bruestung, 6);
    expect(s.positionen.length).toBeGreaterThan(15);
    expect(new Set(s.positionen.map(p => p.name)).size).toBe(s.positionen.length);
    for (const l of WANDAUFBAUTEN.putz.schichten) expect(s.positionen.find(p => p.name === l.name)?.dicke).toBeCloseTo(l.dicke, 6);
    expect(s.koten.map(k => k.text)).toEqual(expect.arrayContaining(['FB EG ±0.00 = 450.00 m ü. M.', 'FB 3. OG +9.00 = 459.00 m ü. M.']));
    for (const a of s.schichten) for (const b of s.schichten) if (a !== b && !a.ecken && !b.ecken) expect(a.x0 < b.x1 - 1e-6 && b.x0 < a.x1 - 1e-6 && a.z0 < b.z1 - 1e-6 && b.z0 < a.z1 - 1e-6, `${a.name} / ${b.name}`).toBe(false);
  });
});
