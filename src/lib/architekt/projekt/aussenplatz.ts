/**
 * Der private Aussenraum jeder Wohnung (24. Dezember, Prüfbericht: in Maur stand «Gärten im Erdgeschoss: erfüllt» 3.3 m
 * über dem Gelände, in Lachen hatten 24 von 32 Wohnungen keinen). Er wird einmal bestimmt, beim Planen der Wohnung, und
 * Grundriss, Ansicht, Axonometrie, 3D-Modell, Befunde und Sätze lesen ihn alle hier:
 *
 *   Sitzplatz  vor dem Wohnen, wo der Boden auf der Höhe des Geländes liegt (EBEN), 2.00 m tief, mit Fenstertür
 *   Terrasse   im Rücksprung des Attikas, ab 1.40 m Tiefe
 *   Loggia     im Haus, aus dem Grundriss (raeume.ts) oder aus dem Wohnen geschnitten (`loggiaSchneiden`)
 *   Balkon     vor dem Wohnen, nur wo die Abstände der Bauordnung gelesen sind, der ganze Balkon im Baufeld liegt und
 *              zu den anderen Häusern der Gebäudeabstand bleibt. Erleichterungen für vorspringende Bauteile sind nicht
 *              gerechnet; darum hält der Balkon den vollen Abstand.
 */
import { abstandStrecken, enthaelt, flaecheMass, gemeinsam, ohne, type Flaeche, type Punkt } from '@/lib/architekt/geometrie';
import { MASSE, WEK_MIN } from './katalog';
import { GRUBE } from './ort';
import { rechteckM2, ring } from './raum';
import type { Aussenplatz, Fenster, Raum, Rechteck, Seite, Tuer, Wohnung } from './typen';

/** So weit darf das Gelände vor dem Sitzplatz unter oder über dem Boden liegen, Meter (Annahme: der Platz wird so weit
 * angeschüttet oder abgegraben, höchstens 0.50 m; darüber stützte ihn eine Mauer). */
export const EBEN = { tiefer: 0.5, hoeher: 0.4 } as const;
/** Tiefe des Aussenraums: 2.00 m (HFA, Unteraffoltern III), wo das nicht geht mindestens 1.40 m (WBS 2015). */
const TIEFEN = [2.0, 1.6, 1.4];
const SITZ_M2 = 6, KLEINSTE_M2 = 3;
/** Raumhohes Glas: vom Boden bis zum Sturz, 0.50 m unter der nächsten Decke (Geschoss 3.00 m). */
export const TUER_HOEHE = 2.5;
/** Kleinste lichte Höhe einer Tür unter der Schräge (Annahme). */
const TUER_LICHT = 2.0;

const lang = (s: Seite) => s === 'vorn' || s === 'hinten';

export interface PlatzOrt {
  L: number; T: number;
  /** Achssystem ins Landesnetz. */
  netz: (p: Punkt) => Punkt;
  /** Gelände über dem Boden dieses Geschosses, Meter. */
  gelaende: (p: Punkt) => number;
  /** Dasselbe vor dem Abgraben: tiefer als zulässig wird auch für einen Sitzplatz nicht gegraben. */
  gewachsen: (p: Punkt) => number;
  /** So tief lässt die Gemeinde abgraben, Meter; fehlt: 1.00 m. */
  tief?: number;
  grund: Flaeche;
  baufeld: Flaeche;
  /** Fussabdrücke der anderen Häuser; `figur`: mit diesem zusammengebaut. */
  andere: { umriss: Punkt[]; figur: boolean }[];
  /** Gebäudeabstand, den ein Balkon zu den anderen Häusern hält, Meter; null: Bauordnung nicht gelesen, kein Balkon. */
  abstand: number | null;
  /** Im Haus mit Flügel: der Sitzplatz darf auch vor den eigenen Zimmern daneben liegen. Ein schmaler Flügel hat selten 3.00 m Wohnen an einer Fassade (Lindengartenstrasse 6: 2.20 und 2.40 m), und die Gartenwohnung bekam statt des Gartens eine Loggia zur Strasse. */
  auchZimmer?: boolean;
  /** Die Seiten nach Güte: ruhig vor laut, dann nach Sonne. */
  seiten: Seite[];
}

/** Ein Streifen vor einer Fassade des Hauses, `von` bis `bis` entlang der Fassade, `tiefe` nach aussen. */
export function vorFassade(sd: Seite, von: number, bis: number, tiefe: number, L: number, T: number): Rechteck {
  if (sd === 'vorn') return { x0: von, y0: T, x1: bis, y1: T + tiefe };
  if (sd === 'hinten') return { x0: von, y0: -tiefe, x1: bis, y1: 0 };
  if (sd === 'ende') return { x0: L, y0: von, x1: L + tiefe, y1: bis };
  return { x0: -tiefe, y0: von, x1: 0, y1: bis };
}
const an = (t: Rechteck, sd: Seite, band: Rechteck) => Math.abs(sd === 'vorn' ? t.y1 - band.y1 : sd === 'hinten' ? t.y0 - band.y0 : sd === 'ende' ? t.x1 - band.x1 : t.x0 - band.x0) < 0.01;
const entlang = (f: Pick<Fenster, 'a' | 'b'>, sd: Seite): [number, number] => { const i = lang(sd) ? 0 : 1; return [Math.min(f.a[i], f.b[i]), Math.max(f.a[i], f.b[i])]; };
/** Das Stück Fassade, an dem die Räume liegen. */
export function fassadenstueck(raeume: Raum[], sd: Seite, band: Rechteck): [number, number] | null {
  const ts = raeume.flatMap(r => r.teile).filter(t => an(t, sd, band));
  return ts.length ? [Math.min(...ts.map(t => (lang(sd) ? t.x0 : t.y0))), Math.max(...ts.map(t => (lang(sd) ? t.x1 : t.y1)))] : null;
}

/** Die Fenster des Wohnens (oder `art`) an einer Fassade, das breiteste zuerst; im Dachgeschoss nur im Giebel und hoch genug für eine Tür. */
const tuerFenster = (w: Pick<Wohnung, 'raeume'>, sd: Seite, art: 'wohnen' | 'zimmer' = 'wohnen') => w.raeume.filter(r => r.art === art).flatMap(r => r.fenster)
  .filter(f => f.seite === sd && !f.kueche && (!f.dach || (f.dach === 'giebel' && (f.oben ?? 0) >= TUER_LICHT - 1e-9))).map(f => ({ f, s: entlang(f, sd) }))
  .filter(x => x.s[1] - x.s[0] >= 0.9 - 1e-9).sort((a, b) => b.s[1] - b.s[0] - a.s[1] + a.s[0]);

function platz(w: Wohnung, art: Aussenplatz['art'], seite: Seite, r: Rechteck, f: Fenster): Aussenplatz {
  f.tuer = art;
  // Die Tür reicht bis zum Boden, auch wo das Fenster eine Brüstung hätte (Kernzone).
  f.flaeche = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]) * (f.dach ? f.oben! : TUER_HOEHE);
  return { nr: w.nr, art, seite, rechteck: r, m2: rechteckM2(r) };
}

/** Was vor einer Tür Platz braucht: erst das ganze Wohnen, sonst um das Fenster herum 3.00 bis 4.00 m. */
function spannen(st: [number, number] | null, f: [number, number]): [number, number][] {
  if (!st) return [];
  const m = (f[0] + f[1]) / 2, aus: [number, number][] = [st];
  for (const b of [4, 3]) if (st[1] - st[0] > b) { const a = Math.max(st[0], Math.min(st[1] - b, m - b / 2)); aus.push([a, a + b]); }
  return aus;
}

/** Sitzplatz vor dem Wohnen: ebenerdig, auf dem Grundstück, mindestens 6 m² frei von Häusern und Hauseingängen. */
export function sitzplatz(w: Wohnung, band: Rechteck, o: PlatzOrt, eingaenge: Rechteck[]): Aussenplatz | null {
  const wohnen = w.raeume.filter(r => r.art === 'wohnen');
  for (const vor of o.auchZimmer ? [wohnen, w.raeume.filter(r => r.art === 'wohnen' || r.art === 'zimmer')] : [wohnen]) for (const sd of o.seiten) for (const { f, s } of tuerFenster(w, sd)) for (const [a, b] of spannen(fassadenstueck(vor, sd, band), s)) {
    const r = vorFassade(sd, a, b, TIEFEN[0], o.L, o.T);
    const punkte: Punkt[] = [0, 0.5, 1].flatMap(u => [0, 1].map(v => [r.x0 + (r.x1 - r.x0) * (lang(sd) ? u : v), r.y0 + (r.y1 - r.y0) * (lang(sd) ? v : u)] as Punkt));
    if (punkte.some(p => { const z = o.gelaende(o.netz(p)); return z < -EBEN.tiefer || z > EBEN.hoeher || o.gewachsen(o.netz(p)) > (o.tief ?? GRUBE.tief) - 0.02; })) continue;
    const eingang = eingaenge.map(e => [[ring(e).map(o.netz)]] as Flaeche);
    const frei = ohne(gemeinsam([[ring(r).map(o.netz)]], o.grund), ...o.andere.map(h => [[h.umriss]] as Flaeche), ...eingang);
    if (flaecheMass(frei) < Math.max(SITZ_M2, 0.9 * rechteckM2(r)) - 1e-6) continue;
    return platz(w, 'sitzplatz', sd, r, f);
  }
  return null;
}

/** Balkon vor dem Wohnen, so breit wie das Glas und mindestens 3.00 m, 0.50 m über dem Gelände. `art`: notfalls vor einem Zimmer. */
export function balkon(w: Wohnung, band: Rechteck, o: PlatzOrt, art: 'wohnen' | 'zimmer' = 'wohnen'): Aussenplatz | null {
  if (o.abstand == null) return null;
  const wohnen = w.raeume.filter(r => r.art === art);
  for (const tiefe of TIEFEN) for (const sd of o.seiten) for (const { f, s } of tuerFenster(w, sd, art)) {
    // Im Giebel steht der Balkon mittig vor dem Glas; die Wand reicht dort weiter als der Raum.
    const st = f.dach ? [0.3, (lang(sd) ? o.L : o.T) - 0.3] as [number, number] : fassadenstueck(wohnen, sd, band);
    if (!st) continue;
    // Er sitzt auf der Achse seiner Tür und schneidet kein anderes Fenster an (Abnahme 24. Dezember, Lachen: schief zu den
    // Achsen, das Nachbarfenster halb verdeckt): schmaler oder breiter, bis jedes ganz daneben oder ganz davor liegt.
    const m = (s[0] + s[1]) / 2, glas = s[1] - s[0], hoechst = 2 * Math.min(m - st[0], st[1] - m) + 0.6;
    const andereF = w.raeume.flatMap(r => r.fenster).filter(g => g !== f && g.seite === sd).map(g => entlang(g, sd));
    const passt = (b: number) => andereF.every(([p, q]) => p >= m + b / 2 + 0.1 || q <= m - b / 2 - 0.1 || (p >= m - b / 2 + 0.05 && q <= m + b / 2 - 0.05));
    const soll = Math.max(3.0, glas + 0.4);
    const breit = [soll, ...[1, 2, 3, 4, 5, 6].flatMap(i => [soll - 0.2 * i, soll + 0.2 * i])].find(b => b >= Math.max(2.4, glas + 0.2) - 1e-9 && b <= hoechst + 1e-9 && passt(b));
    if (!breit) continue;
    const a = m - breit / 2;
    const r = vorFassade(sd, a, a + breit, tiefe, o.L, o.T), e = ring(r).map(o.netz);
    if (e.some(p => o.gelaende(p) > -0.5)) continue;
    if (flaecheMass(gemeinsam([[e]], o.baufeld)) < rechteckM2(r) - 0.02) continue;
    if (o.andere.some(h => zuNah(e, h.umriss, h.figur ? 1.5 : o.abstand!))) continue;
    return platz(w, 'balkon', sd, r, f);
  }
  return null;
}
function zuNah(a: Punkt[], b: Punkt[], d: number): boolean {
  if (enthaelt([[b]], a[0]) || enthaelt([[a]], b[0])) return true;
  return a.some((p, i) => b.some((q, j) => abstandStrecken(p, a[(i + 1) % a.length], q, b[(j + 1) % b.length]) < d - 1e-6));
}

/** So weit muss das Attika mindestens zurückspringen, damit davor eine Dachterrasse Platz hat: 1.40 m und 0.10 m zum Geländer. */
export const TERRASSE_MIN = TIEFEN[2] - 0.01 + 0.1;

/** Dachterrasse im Rücksprung des Attikas, vor dem Wohnen; `aussen`: Aussenrand des Attikas. */
export function terrasse(w: Wohnung, band: Rechteck, aussen: Rechteck, o: PlatzOrt): Aussenplatz | null {
  // Das Geländer steht 0.10 m innerhalb der Fassade: vom Rücksprung der neuen Fassung (1.50 m) bleiben die 1.40 m.
  const RAND = 0.1, wohnen = w.raeume.filter(r => r.art === 'wohnen');
  const r = (sd: Seite, [a, b]: [number, number]): Rechteck => sd === 'vorn' ? { x0: a, x1: b, y0: aussen.y1, y1: o.T - RAND } : sd === 'hinten' ? { x0: a, x1: b, y0: RAND, y1: aussen.y0 } : sd === 'ende' ? { x0: aussen.x1, x1: o.L - RAND, y0: a, y1: b } : { x0: RAND, x1: aussen.x0, y0: a, y1: b };
  const kand = o.seiten.flatMap(sd => tuerFenster(w, sd).slice(0, 1).flatMap(({ f }) => { const st = fassadenstueck(wohnen, sd, band); return st ? [{ sd, f, r: r(sd, st) }] : []; }))
    .filter(k => k.r.x1 > k.r.x0 && k.r.y1 > k.r.y0 && Math.min(lang(k.sd) ? k.r.y1 - k.r.y0 : k.r.x1 - k.r.x0) >= TIEFEN[2] - 0.01 && rechteckM2(k.r) >= KLEINSTE_M2);
  const k = kand[0];
  return k ? platz(w, 'terrasse', k.sd, k.r, k.f) : null;
}

/**
 * Wo das Geländer einer Dachterrasse steht: an der Aussenkante und an ihren beiden Enden, je als Strecke. Eine Quelle für
 * Grundriss, Ansicht und Axonometrie (Abnahme 24. Dezember: die Ansicht zog es um das ganze Dach, die Axonometrie um eine
 * kleine Terrasse). Was keiner Wohnung gehört, ist Dach ohne Zutritt.
 */
export function terrassenGelaender(p: Aussenplatz): [Punkt, Punkt][] {
  const r = p.rechteck, e: Record<Seite, [Punkt, Punkt]> = { hinten: [[r.x0, r.y0], [r.x1, r.y0]], vorn: [[r.x0, r.y1], [r.x1, r.y1]], anfang: [[r.x0, r.y0], [r.x0, r.y1]], ende: [[r.x1, r.y0], [r.x1, r.y1]] };
  const innen: Record<Seite, Seite> = { vorn: 'hinten', hinten: 'vorn', anfang: 'ende', ende: 'anfang' };
  return (['hinten', 'vorn', 'anfang', 'ende'] as Seite[]).filter(s => s !== innen[p.seite]).map(s => e[s]);
}

/** Die Loggia des Grundrisses, offen ins Freie. */
export function loggia(w: Wohnung): Aussenplatz | null {
  const l = w.raeume.find(r => r.art === 'loggia' && r.offen?.length);
  if (!l) return null;
  for (const f of w.raeume.flatMap(r => r.fenster)) if (f.seite === 'loggia') f.tuer = 'loggia';
  return { nr: w.nr, art: 'loggia', seite: l.offen![0], rechteck: l.teile[0], m2: l.m2 };
}

/**
 * Eine Loggia aus dem Wohnen schneiden, wo das Muster keine vorsieht: an einer Wohnungstrennwand oder Hausecke, nie
 * mitten im Raum; dahinter bleiben 1.20 m. Der Raum hält 85 % seiner Fläche (WEK_MIN, wie regeln.ts). `art` 'zimmer': notfalls aus dem
 * grössten Zimmer, dem 12 m² und 2.40 m Tiefe bleiben. null, wenn es nirgends geht.
 * `giebel` (Dachgeschoss): so nah am First wie möglich und nur, wo die Öffnung unter der Schräge 2.10 m hoch ist
 * (`oben`). `neben`: wie breit ein Rest neben der Loggia mindestens bleibt. `frei`: ob vor dem Stück Fassade kein Erdreich liegt (glas-gelaende.ts). Gibt die Räume neu zurück, die alten bleiben, wie sie sind.
 */
export function loggiaSchneiden(raeume: Raum[], tueren: Tuer[], zimmer: number, band: Rechteck, seiten: Seite[], art: 'wohnen' | 'zimmer', giebel?: { first: number; oben: (y0: number, y1: number) => number }, frei: (s: Seite, a: number, b: number) => boolean = () => true, neben = 1.2): Raum[] | null {
  const wek = raeume.filter(r => r.art === art).sort((a, b) => b.m2 - a.m2)[0];
  if (!wek || raeume.some(r => r.art === 'loggia')) return null;
  const WL = MASSE.wandLeicht, min = art === 'zimmer' ? 12 : 0.85 * (WEK_MIN[Math.min(5.5, zimmer + 1.5)] ?? 36), dahinter = art === 'zimmer' ? 2.4 : 1.2;
  for (const tiefe of TIEFEN) for (const sd of seiten) {
    const st = fassadenstueck([wek], sd, band);
    if (!st) continue;
    const [a, b] = st;
    // In der Lage der Seite: p entlang der Fassade, v von ihr nach innen.
    const Q = (p0: number, p1: number, v0: number, v1: number): Rechteck => sd === 'vorn' ? { x0: p0, x1: p1, y0: band.y1 - v1, y1: band.y1 - v0 } : sd === 'hinten' ? { x0: p0, x1: p1, y0: band.y0 + v0, y1: band.y0 + v1 } : sd === 'ende' ? { x0: band.x1 - v1, x1: band.x1 - v0, y0: p0, y1: p1 } : { x0: band.x0 + v0, x1: band.x0 + v1, y0: p0, y1: p1 };
    const voll = b - a <= MASSE.loggiaBreite + 1e-6 ? [b - a] : [];
    for (const br of [...voll, 3.6, 3.3, 3.0, 2.7, 2.4]) for (const u0 of giebel ? raster(a, b - br, giebel.first - br / 2) : [b - br, a]) {
      // An der Trennwand oder Hausecke (dort beginnt und endet `st`); im Giebel unter dem First.
      const u1 = u0 + br, vor = u0 - a, nach = b - u1;
      if (br < 2.4 - 1e-6 || [vor, nach].some(x => x < -1e-6 || (x > 0.01 && x < neben + WL)) || wek.m2 - (br + WL) * (tiefe + WL) < min) continue;
      if (giebel && giebel.oben(u0, u1) < 2.1) continue;
      // Vor der Öffnung liegt kein Erdreich, auch nicht vor der Stirn, zu der eine Loggia in der Hausecke offen ist.
      if (!frei(sd, u0, u1)) continue;
      const m0 = vor > 0.01 ? u0 - WL : u0, m1 = nach > 0.01 ? u1 + WL : u1;
      const l = Q(u0, u1, 0, tiefe), weg = Q(m0, m1, 0, tiefe + WL);
      // Loggia, Wände und der Durchgang dahinter liegen ganz im Wohnen, auch wo es aus mehreren Rechtecken besteht.
      const flur = Q(m0, m1, 0, tiefe + WL + dahinter);
      if (wek.teile.reduce((t, x) => t + rechteckM2(schnitt(x, flur)), 0) < rechteckM2(flur) - 0.01) continue;
      if (wek.kuecheZone && rechteckM2(schnitt(wek.kuecheZone, weg)) > 0.01) continue;
      // Keine Tür geht in die Loggia auf oder steht hart davor.
      const r = WL + 0.05, nah = { x0: weg.x0 - r, y0: weg.y0 - r, x1: weg.x1 + r, y1: weg.y1 + r };
      if (tueren.some(x => rechteckM2(schnitt(x.achse === 'x' ? { x0: x.bei - x.breite / 2, x1: x.bei + x.breite / 2, y0: x.wand[0], y1: x.wand[1] } : { x0: x.wand[0], x1: x.wand[1], y0: x.bei - x.breite / 2, y1: x.bei + x.breite / 2 }, nah)) > 1e-3)) continue;
      const teile = wek.teile.flatMap(x => abziehen(x, weg));
      const neu: Raum = { ...wek, teile, umriss: [], fenster: [], fassaden: [], m2: teile.reduce((t, x) => t + rechteckM2(x), 0) };
      return [...raeume.filter(x => x !== wek), neu, { art: 'loggia', name: 'Loggia', umriss: ring(l), teile: [l], m2: rechteckM2(l), flaechenart: 'AF', fassaden: [], fenster: [], ...(giebel ? { oben: giebel.oben(u0, u1) } : {}) }];
    }
  }
  return null;
}
/** Lagen von a bis b, von `m` aus nach aussen, in Schritten von 0.30 m, dazu die beiden Enden. */
const raster = (a: number, b: number, m: number) => [m, ...Array.from({ length: 30 }, (_, i) => [m + 0.3 * (i + 1), m - 0.3 * (i + 1)]).flat(), a, b].filter(x => x >= a - 1e-6 && x <= b + 1e-6);
const schnitt = (p: Rechteck, q: Rechteck): Rechteck => ({ x0: Math.max(p.x0, q.x0), y0: Math.max(p.y0, q.y0), x1: Math.min(p.x1, q.x1), y1: Math.min(p.y1, q.y1) });
/** Was von `p` bleibt, wenn `q` wegfällt: höchstens vier Rechtecke. */
export function abziehen(p: Rechteck, q: Rechteck): Rechteck[] {
  const s = schnitt(p, q);
  if (s.x1 - s.x0 < 1e-6 || s.y1 - s.y0 < 1e-6) return [p];
  return [{ ...p, x1: s.x0 }, { ...p, x0: s.x1 }, { ...p, x0: s.x0, x1: s.x1, y1: s.y0 }, { ...p, x0: s.x0, x1: s.x1, y0: s.y1 }].filter(r => r.x1 - r.x0 > 1e-6 && r.y1 - r.y0 > 1e-6);
}

/** Fenster eines Raums, die an derselben Fassade übereinander liegen, sind eines: das grössere bleibt (Maur, Winkel, Haus A). */
export function doppelteWeg(r: Raum): void {
  const bleibt: Fenster[] = [];
  for (const f of [...r.fenster].sort((a, b) => b.flaeche - a.flaeche)) {
    const s = f.seite;
    if (s !== 'loggia' && bleibt.some(g => { if (g.seite !== s) return false; const p = entlang(f, s), q = entlang(g, s); return p[0] < q[1] + 0.2 && p[1] > q[0] - 0.2; })) continue;
    bleibt.push(f);
  }
  if (bleibt.length < r.fenster.length) r.fenster = r.fenster.filter(f => bleibt.includes(f));
}

const NAME: Record<Aussenplatz['art'], [string, string]> = { sitzplatz: ['Sitzplatz', 'Sitzplätze'], loggia: ['Loggia', 'Loggien'], balkon: ['Balkon', 'Balkone'], terrasse: ['Dachterrasse', 'Dachterrassen'] };
export const platzName = (a: Aussenplatz['art'], n = 1) => NAME[a][n === 1 ? 0 : 1];
/** Wie der Aussenraum einer Wohnung heisst: ein Dacheinschnitt ist im Plan eine Dachterrasse, nicht eine Loggia (Abnahme 25. Dezember). */
const artVon = (w: Pick<Wohnung, 'aussenplatz'> & { raeume?: Raum[] }): Aussenplatz['art'] | undefined => (w.aussenplatz?.art === 'loggia' && w.raeume?.some(r => r.einschnitt) ? 'terrasse' : w.aussenplatz?.art);
export const wohnungPlatz = (w: Pick<Wohnung, 'aussenplatz'> & { raeume?: Raum[] }): string => { const a = artVon(w); return a ? platzName(a) : ''; };
/** «4 Sitzplätze, 8 Loggien und 2 Dachterrassen»: was gezeichnet ist; leer ohne. */
export function platzText(wohnungen: (Pick<Wohnung, 'aussenplatz'> & { raeume?: Raum[] })[]): string {
  const t = (['sitzplatz', 'loggia', 'balkon', 'terrasse'] as const).map(a => ({ a, n: wohnungen.filter(w => artVon(w) === a).length })).filter(x => x.n).map(x => `${x.n} ${platzName(x.a, x.n)}`);
  return t.length > 1 ? `${t.slice(0, -1).join(', ')} und ${t[t.length - 1]}` : t[0] ?? '';
}
