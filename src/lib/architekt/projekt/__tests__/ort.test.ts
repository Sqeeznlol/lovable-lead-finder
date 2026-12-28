/**
 * Der Ort vor dem Entwurf (projekt/ort.ts, projekt/aussen.ts): Sonne, Gelände, Zugang, Lärm, Setzung, Eingang,
 * Gärten, Hang. Julian, 18. Dezember: «er macht nur Blöcke, überlegt nicht ob Balkon, ob das Terrain anders ist,
 * wo man das Treppenhaus hinbaut, den Garten».
 */
import { hoechstesHaus } from '../hoehe';
import { describe, expect, it } from 'vitest';
import { flaecheMass, type Punkt } from '@/lib/architekt/geometrie';
import { variante } from '@/lib/architekt/volumen';
import { volumenstudie } from '@/lib/architekt/studie';
import { bauprojekt } from '@/lib/architekt/projekt';
import type { Bauprojekt } from '@/lib/architekt/projekt/typen';
import {
  besonnung, gelaendeEbene, hangUnterHaus, himmelsrichtung, lv95ZuWgs, nachNorden, sonnenstand, sonnentag, wohnseiteAmOrt, zurStrasse,
} from '@/lib/architekt/projekt/ort';
import { fall, steiler } from '../../__tests__/faelle';

const grad = (r: number) => (r * 180) / Math.PI;
const NORD = Math.PI / 2, SUED = -Math.PI / 2, OST = 0, WEST = Math.PI;

describe('Sonne und Landesnetz', () => {
  it('LV95 nach WGS84: der Nullpunkt in Bern liegt bei 46.951° N, 7.439° E (swisstopo)', () => {
    const b = lv95ZuWgs([2600000, 1200000]);
    expect(b.breite).toBeCloseTo(46.9511, 3);
    expect(b.laenge).toBeCloseTo(7.4386, 3);
  });

  it('Kloten am 20. März mittags: Sonne im Süden, 90° − Breite hoch (rund 42.5°); am 21. Dezember höchstens 90° − Breite − 23.44°', () => {
    const ort: Punkt = [2686276, 1256511];
    const { breite } = lv95ZuWgs(ort);
    const maerz = sonnentag('2026-03-20', ort), dez = sonnentag('2026-12-21', ort);
    const mittag = maerz.reduce((a, b) => (b.hoehe > a.hoehe ? b : a));
    expect(grad(mittag.hoehe)).toBeGreaterThan(90 - breite - 1.5);
    expect(grad(mittag.hoehe)).toBeLessThan(90 - breite + 1.5);
    // Richtung zur Sonne: Süden (−90°), auf eine halbe Stunde genau.
    expect(Math.abs(grad(mittag.richtung) - 270)).toBeLessThan(9);
    expect(grad(Math.max(...dez.map(s => s.hoehe)))).toBeCloseTo(90 - breite - 23.44, 0);
    // Tag- und Nachtgleiche: rund zwölf Stunden über dem Horizont (über 2°), in halben Stunden.
    expect(maerz.length).toBeGreaterThanOrEqual(21);
    expect(maerz.length).toBeLessThanOrEqual(24);
  });

  it('Sonnenstand: Azimut im Uhrzeigersinn ab Norden, morgens im Osten', () => {
    const s = sonnenstand(new Date('2026-06-21T05:00:00Z'), 47.45, 8.58);
    expect(grad(s.azimut)).toBeGreaterThan(60);
    expect(grad(s.azimut)).toBeLessThan(110);
  });

  it('Besonnung: ein Haus von 15 m, 10 m südlich, nimmt einer Südfassade im März die Mittagssonne; eine Nordfassade hat keine', () => {
    const p: Punkt = [2686276, 1256511];
    const tag = sonnentag('2026-03-20', p);
    const wand = { umriss: [[[[p[0] - 30, p[1] - 20], [p[0] + 30, p[1] - 20], [p[0] + 30, p[1] - 10], [p[0] - 30, p[1] - 10]] as Punkt[]]], hoehe: 15, geschosse: 5, egid: 1 };
    const frei = besonnung(p, SUED, tag, []), verdeckt = besonnung(p, SUED, tag, [wand]);
    expect(frei.anteil).toBeGreaterThan(0.6);
    expect(verdeckt.anteil).toBeLessThan(frei.anteil - 0.3);
    expect(verdeckt.ohneSchatten).toBe(frei.anteil);
    expect(besonnung(p, NORD, tag, []).anteil).toBe(0);
  });
});

describe('Gelände, Zugang, Wohnseite', () => {
  it('Ebene durch die Punkte: 10 % nach Osten fallend; eben unter 1 %', () => {
    const pkt = (x: number, y: number) => ({ punkt: [2686000 + x, 1256000 + y] as Punkt, hoehe: 450 - 0.1 * x });
    const g = gelaendeEbene([pkt(0, 0), pkt(20, 0), pkt(20, 20), pkt(0, 20), pkt(10, 10)])!;
    expect(g.neigung).toBeCloseTo(0.1, 6);
    expect(g.fall).toBeCloseTo(OST, 6);
    expect(g.spanne).toBeCloseTo(2, 6);
    expect(gelaendeEbene([pkt(0, 0), pkt(1, 0)])).toBeNull();
    const eben = gelaendeEbene([0, 1, 2, 3].map(i => ({ punkt: [i * 10, (i % 2) * 10] as Punkt, hoehe: 400 })))!;
    expect(eben.fall).toBeNull();
  });

  it('Hang unter dem Haus: 10 % über 15 m Tiefe sind 1.5 m; ohne Gefälle nichts', () => {
    const g = { neigung: 0.1, fall: SUED, spanne: 3, punkte: 5 };
    const ring: Punkt[] = [[0, 0], [30, 0], [30, 15], [0, 15]];
    expect(hangUnterHaus(g, ring)!.unterschied).toBeCloseTo(1.5, 6);
    expect(hangUnterHaus({ ...g, fall: null }, ring)).toBeNull();
  });

  it('Wohnseite: weg von der Strasse, ausser die andere Seite schaut nach Norden (±60°, WBS 2015) oder hat nicht halb so viel Sonne', () => {
    const sonne = { maerz: sonnentag('2026-03-20', [2686276, 1256511]), dezember: [], mittag: SUED };
    // Strasse im Süden: die Wohnseite bliebe an der Strasse, weil Norden kein Ersatz ist.
    expect(wohnseiteAmOrt(SUED, { laerm: SUED, sonne }).vorn).toBe(SUED);
    expect(wohnseiteAmOrt(SUED, { laerm: SUED, sonne }).grund).toContain('nach Norden');
    // Strasse im Osten, Haus Nord-Süd: Wohnseite nach Westen (gleich viel Sonne wie Osten).
    expect(wohnseiteAmOrt(OST, { laerm: OST, sonne }).vorn).toBeCloseTo(WEST, 9);
    // Ohne Strasse bleibt alles, wie es war.
    expect(wohnseiteAmOrt(SUED, { laerm: null, sonne })).toEqual({ vorn: SUED, grund: null });
    expect(nachNorden(NORD + Math.PI / 3)).toBe(true);
    expect(nachNorden(NORD + Math.PI / 3 + 0.05)).toBe(false);
    expect(zurStrasse(OST + 0.7, { laerm: OST })).toBe(true);
    expect(zurStrasse(OST + 0.8, { laerm: OST })).toBe(false);
    expect(himmelsrichtung(SUED)).toBe('Süden');
    expect(himmelsrichtung(Math.PI / 4)).toBe('Nordosten');
  });
});

describe('Ort an den Prüffällen', () => {
  const studie = (name: Parameters<typeof fall>[0]) => { const f = fall(name); return volumenstudie(f.lage, f.zone, 'ZH', f.zone.gemeinde); };
  const real = (name: Parameters<typeof fall>[0]) => { const s = studie(name); const v = s.varianten[0]; if ('grund' in v) throw new Error(v.grund); return { s, v, p: bauprojekt(v, s.recht) as Bauprojekt }; };

  it('Lindengartenstrasse 6, Kloten (Parzelle 5983, 866 m², WG4): Zugang, Lärm und Sonne liegen im Südwesten', () => {
    const { v, p } = real('lindengarten');
    expect(v.grundstueckM2).toBe(866);
    const ort = v.ort!;
    expect(himmelsrichtung(ort.zugang!.richtung)).toBe('Südwesten');
    expect(ort.laerm).toBe(ort.zugang!.richtung);
    // Fast eben: 1.3 % nach Norden, keine Talseite.
    expect(ort.gelaende!.neigung).toBeGreaterThan(0.01);
    expect(ort.gelaende!.neigung).toBeLessThan(0.02);
    expect(ort.aussicht).toBeNull();
    expect(ort.nachbarhaeuser.length).toBeGreaterThanOrEqual(9);
    // Sonne und Strasse liegen beide im Südwesten (die andere Seite schaut nach Norden): seit dem 19. Dezember (Jury:
    // «dieselben Blöcke wie vorher») kommt das Treppenhaus an die Strasse, die Zimmer zur ruhigen Seite im Nordosten,
    // und Wohnen/Essen geht über Eck an die Stirnseite zur Sonne (grundrissAmOrt «ueberEck»).
    expect(v.koerper[0].grundriss).toBe('ueberEck');
    expect(himmelsrichtung(v.koerper[0].vorn!)).toBe('Nordosten');
    expect(v.setzung!.join(' ')).toContain('Wohnen/Essen über Eck');
    expect(p.befunde.find(b => b.regel === 'Lärmseite')).toMatchObject({ ok: true });
    // Der Eingang liegt am Treppenhaus an der Strasse: kein Weg um das Haus.
    expect(p.aussen!.eingaenge[0].umDasHaus).toBe(false);
    // Gleich viel Volumen wie vor dem Ort, 590 m² und 5 Wohnungen (über Eck je 3.5 statt 4.5 Zimmer); zulässig sind seit dem 27. Dezember 866
    // statt 953 m²: den Familienbonus verdient dieser Mix nicht.
    expect(v.ziffer.erreicht).toBeCloseTo(0.619 * 952.6, 0);
    expect(v.ziffer.zulaessig).toBeCloseTo(866, 0);
    expect(p.wohnungen).toHaveLength(5);
  });

  it('Neubrunnenstrasse 15: die Strasse im Osten, darum Wohnseite nach Nordwesten (nicht innerhalb ±60° von Norden, mehr als halb so viel Sonne); Ausnützung ausgeschöpft', () => {
    const { v, p } = real('neubrunnen');
    expect(himmelsrichtung(v.ort!.laerm!)).toBe('Osten');
    expect(himmelsrichtung(v.koerper[0].vorn!)).toBe('Nordwesten');
    // Ohne den Familienbonus, den kein Wohnungsmix verdiente (bis zum 27. Dezember 2'076.8 und 1'830).
    expect(v.ziffer.erreicht).toBeCloseTo(1888, 0);
    expect(Math.round(v.hnf)).toBe(1652);
    // Kloten Art. 24: ab acht Wohnungen 20 % der Wohnfläche für Spiel und Erholung.
    const spiel = p.befunde.find(b => b.regel === 'Spiel- und Erholungsflächen')!;
    expect(spiel).toMatchObject({ hart: true, ok: true });
    expect(p.aussen!.frei.soll).toBeCloseTo(0.2 * p.flaechen.HNF, 6);
    // Erdgeschoss: Garten nur, wo der Boden vor dem Wohnen auf dem Gelände liegt (talseitig liegt es bis 2.3 m tiefer);
    // die anderen Wohnungen haben eine Loggia (24. Dezember). Jeder Garten im Grundstück.
    const eg = p.haeuser[0].grundrisse.find(g => g.geschoss.name === 'Erdgeschoss')!;
    expect(p.aussen!.gaerten.map(g => g.nr)).toEqual(eg.wohnungen.filter(w => w.aussenplatz?.art === 'sitzplatz').map(w => w.nr));
    expect(eg.wohnungen.every(w => w.aussenplatz)).toBe(true);
    for (const g of p.aussen!.gaerten) {
      expect(g.sitzplatzM2).toBeGreaterThan(6);
      expect(g.m2).toBeGreaterThan(g.sitzplatzM2);
      expect(flaecheMass(g.garten)).toBeCloseTo(g.m2, 6);
    }
  });

  it('Dietlikerstrasse 52: zur Haustür an der Stirnseite stufenlos mit höchstens 6 % (WHA); am steilen Hang steht eine Treppe im Weg, und der Befund sagt es', () => {
    // Bis zum 24. Dezember lag die Tür an der Rückseite (vor dem Zwischenpodest), der Weg dorthin hatte 8 %.
    const { p } = real('dietliker52');
    const e = p.aussen!.eingaenge[0];
    // Seit dem 25. Dezember zählt das steilste Stück des Belags (weg.ts), nicht die Höhe an beiden Enden (4.6 %).
    expect(e.gefaelle!).toBeLessThanOrEqual(0.06 + 1e-6);
    expect(e.stufenlos).toBe(true);
    expect(p.befunde.find(b => b.regel === 'Weg zum Hauseingang')).toMatchObject({ ok: true });
    // Geht es nicht mit 6 %, steht eine Treppe im Weg (vorher stand da eine gerechnete Rampe, die niemand zeichnete). Am
    // dreimal steiler nachgestellten Hang (nur Test).
    const s = steiler('maurHang', 3), sv = variante(s.lage, s.recht, 'realistisch');
    if ('grund' in sv) throw new Error(sv.grund);
    const sp = bauprojekt(sv, s.recht) as Bauprojekt, steil = sp.aussen!.eingaenge.filter(x => !x.stufenlos);
    expect(steil.length).toBeGreaterThan(0);
    for (const x of steil) if (x.profil) expect(x.profil.treppen.length).toBeGreaterThan(0);
    // Geht auch keine Treppe auf, steht kein Weg im Plan, und der Befund ist hart (fünfte Abnahme).
    const ohneWeg = sp.aussen!.eingaenge.filter(x => !x.weg);
    if (ohneWeg.length) expect(sp.befunde.filter(b => b.regel === 'Zugang zum Haus')).toEqual(ohneWeg.map(() => expect.objectContaining({ hart: true, ok: false })));
    else expect(sp.befunde.find(b => b.regel === 'Weg zum Hauseingang')!.ok && sp.befunde.find(b => b.regel === 'Stufenloser Zugang')!.ok).toBe(false);
    // Der Vorplatz: 1.40 × 1.70 m (HFA).
    expect(flaecheMass(e.vorplatz)).toBeCloseTo(1.4 * 1.7, 6);
  });

  it('die alte Lücke «Hauseingang nicht gezeichnet» ist weg; Velo- und Kinderwagenraum stehen als offen da', () => {
    const { p } = real('maur');
    expect(p.befunde.find(b => b.regel === 'Hauseingang mit Vorplatz')).toMatchObject({ ok: true });
    expect(p.befunde.find(b => b.regel === 'Velo- und Kinderwagenraum beim Eingang')).toMatchObject({ ok: false });
  });

  it('am Hang: ein Sockel mit Gartenwohnungen nur, wo das Gelände an der Talfassade nicht über seinem Boden liegt', () => {
    const f = fall('neubrunnen');
    // Dasselbe Grundstück, das Gelände fällt nach Osten (nachgestellt): mit 25 % und mit 50 %.
    const [e0] = f.lage.gelaende[0].punkt;
    const steil = (n: number) => ({ ...f.lage, gelaende: f.lage.gelaende.map(h => ({ ...h, hoehe: 450 - n * (h.punkt[0] - e0) })) });
    const eben = variante(f.lage, f.recht, 'maximal');
    if ('grund' in eben) throw new Error(eben.grund);
    // 25 %: das Haus schaut ins Tal, aber an der Talfassade liegt das Gelände über dem Boden des Untergeschosses
    // (Jury 19. Dezember): kein Sockel, das Untergeschoss hat Keller und Technik, keine Wohnungen.
    const mittel = variante(steil(0.25), f.recht, 'maximal');
    if ('grund' in mittel) throw new Error(mittel.grund);
    const km = mittel.koerper[0];
    expect(km.hang!.unterschied).toBeGreaterThanOrEqual(3);
    // Mit Wohnräumen läge es dort im Erdreich; als Keller steht das Haus tiefer (bodenAmHang).
    expect(km.sockel).toBeNull();
    expect(km.geschosse[0]).toMatchObject({ art: 'unter', name: 'Untergeschoss mit Keller und Technik' });
    expect(km.geschosse[0].nurNebenraeume).toBe(true);
    expect(mittel.pruefen.join(' ')).toContain('Gerechnet ist darin kein Wohnraum');
    const pm = bauprojekt(mittel, f.recht) as Bauprojekt;
    expect(pm.haeuser[0].grundrisse.find(g => g.geschoss.art === 'unter')!.wohnungen).toEqual([]);
    // Von der Zufahrt einer Tiefgarage spricht ein Befund nur, wo eine geplant ist.
    expect(!!pm.befunde.find(b => b.regel === 'Zufahrt der Tiefgarage am Hang')).toBe(pm.garage!.unterirdisch > 0);
    // 50 %: der Boden des Sockels liegt talseitig über dem Gelände.
    const max = variante(steil(0.5), f.recht, 'maximal');
    if ('grund' in max) throw new Error(max.grund);
    const k = max.koerper[0];
    expect(k.hang!.talGelaende!).toBeLessThanOrEqual(0);
    expect(himmelsrichtung(k.sockel!.fall)).toBe('Osten');
    expect(k.geschosse[0]).toMatchObject({ art: 'unter', name: 'Sockelgeschoss mit Gartenwohnungen' });
    expect(max.pruefen.join(' ')).toContain('talseitig liegt ein Geschoss frei');
    // Der Sockel zählt wie das Untergeschoss (§ 255 PBG). Weniger gebaut wird nur, wo das Haus talseitig über der zulässigen
    // Höhe stünde: seit dem 25. Dezember verliert es dann ein Geschoss (hoehe.ts; vorher stand es dort bis 11 m zu hoch).
    for (const x of [max, mittel]) {
      expect(x.ziffer.erreicht).toBeLessThanOrEqual(eben.ziffer.erreicht + 0.5);
      expect(x.vollgeschosse === 1 || hoechstesHaus(x.koerper, null, x.ort?.gelaende, f.recht)!.ok).toBe(true);
    }
    // Auf ebenem Boden kein Sockel und kein Hang.
    expect(eben.koerper[0].sockel).toBeNull();
    expect(eben.koerper[0].hang).toBeNull();
  });

  it('Setzung: jede Variante nennt ihre Wohnseite mit den Sonnenstunden am 20. März; ohne Register fehlt nur der Schatten', () => {
    for (const name of ['dietliker50', 'dietliker52', 'neubrunnen', 'buelach', 'maur', 'lindengarten'] as const) {
      const v = real(name).v;
      expect(v.setzung!.some(x => /Sonnenstunden/.test(x))).toBe(true);
      expect(v.ort!.saetze.length).toBeGreaterThan(2);
    }
    const f = fall('buelach');
    const ohne = variante({ ...f.lage, register: undefined }, f.recht, 'realistisch');
    if ('grund' in ohne) throw new Error(ohne.grund);
    expect(ohne.ort!.nachbarhaeuser).toEqual([]);
    expect(ohne.ort!.luecken.join(' ')).toContain('Gebäuderegister ist nicht geladen');
  });
});
