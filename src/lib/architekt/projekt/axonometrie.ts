/**
 * Eine Vorschau des Projekts als Axonometrie über Eck (Isometrie, 30°), aus der Richtung, die am meisten zeigt,
 * wie sie im Wettbewerb neben den Plänen steht: je Geschoss ein Quader mit
 * Aussenwand, auf den zwei sichtbaren Fassaden die Fenster und Loggien.
 * Gezeichnet wird von hinten nach vorn (Maleralgorithmus); bei Rechtecken
 * ohne Durchdringung reicht das.
 *
 * Dazu (19. Dezember, nach den Lücken zu echten Plänen): das Grundstück als
 * Fläche, der Schatten der Häuser auf dem Boden (Sonne aus Süden, 35° hoch:
 * Mittag zur Tag-und-Nacht-Gleiche bei 47° Nord, 90° − 47° = 43°, gerundet
 * flacher, damit der Schatten zu sehen ist; Annahme fürs Bild) und Loggien
 * als Einschnitt mit Boden und Rückwand statt als Fläche auf der Fassade.
 *
 * Am Hang (24. Dezember, Jury Maur: die Neubauten standen auf einer Ebene)
 * steht alles auf dem gemessenen Gelände: eine glatte Fläche mit Höhenlinien
 * alle Meter, 7 m um die Häuser, als Scholle von 0.80 m abgeschnitten, darauf
 * das Grundstück, jedes Haus auf seiner Höhe, die Wände bis auf den Boden,
 * der freie Keller mit seinen Fenstern, Aussentreppen, eingeschnittene
 * Hauszugänge und der Schatten auf dem Hang. (Die Platten zu 1 m wie im
 * Ortsmodell machten daraus einen Klotz, höher als das Haus, und in Lachen
 * verschwand der Sockel in einer Stufe.) Das Gelände ist dasselbe wie in den
 * Ansichten (`gelaendeAmHaus`).
 *
 * Fenster, Türen, Loggien, Balkone, Geländer, Vordach und jede Dachfläche mit ihren Aufbauten kommen aus der Liste der Bauteile
 * (bauteile.ts), die auch die Schnitte schneiden. Ob eine Fläche zu sehen ist, sagt ihre Normale im Raum: auch auf der vom
 * Betrachter abgewandten Dachseite stehen die Aufbauten da, soweit der First sie nicht deckt (Abnahme 25. Dezember: an 19 von 72
 * Varianten fehlten sie).
 *
 * Seit dem 1. Januar 2027 trägt jede Fläche die Farbe ihres Hauses (kleid.ts), Fenster sitzen 16 cm tief in ihrer Öffnung mit Rahmen und Flügeln, das
 * Dach hat Rinne und Ortgang, und Traufe und Balkone werfen Schatten: vorher waren Fenster blaue Flächen auf einer Kiste mit Strichen an jeder Decke.
 *
 * Nur zum Ansehen: die Masse stehen in den Plänen und im 3D-Modell.
 */
import { gemeinsam, type Flaeche, type Punkt } from '@/lib/architekt/geometrie';
import { rasterVon, stufenRinge } from '@/lib/architekt/gelaende-raster';
import { ansicht, fassadeLage, FLUEGEL, ruhefelderFrei, STOREN, VORDACH, zierFrei } from './ansicht';
import { zierTon } from './zier';
import { anFassade, bauteile, kasten, type Bauteilliste } from './bauteile';
import { STUETZE } from './balkonstuetzen';
import { eingaengeVon } from './eingang';
import { band } from './garage';
import { fahrbahnHoehe, GARAGE_BAU, garageTeile } from './garage-teile';
import { achsen, fugenVon } from './index';
import { gesimsUeber, hellerTon, imSchatten, kleidVon, mischTon, oberKleid, type Ton } from './kleid';
import { gelaendeAmHaus, GRUBE, mitGelaende, type Gelaende } from './ort';
import { gruppenVon, versatzVon } from './sprache';
import { MAUER, mauernVon } from './stuetzmauer';
import { stueckHoehe } from './weg';
import type { DachTeil, P3 } from './dach';
import type { Bauprojekt, Haus, Seite } from './typen';

/**
 * Von wo man schaut: aus einer der vier Ecken des Himmels, Vorgabe Südwesten. `blickWahl` nimmt die Richtung, aus der man am
 * meisten von Hauseingang, Lukarnen, Einschnitten und Loggien sieht (Abnahme 24. Dezember: der Eingang lag abgewandt).
 */
export const BLICKE = [{ name: 'Südwesten', e: -1, n: -1 }, { name: 'Südosten', e: 1, n: -1 }, { name: 'Nordosten', e: 1, n: 1 }, { name: 'Nordwesten', e: -1, n: 1 }] as const;
export interface Blick { name: string; e: number; n: number }
/**
 * Dieselben vier Richtungen um 45° gedreht: für ein Haus, das selbst 45° zu Nord steht. Aus den Ecken sah man dort genau auf eine Fassade
 * (sechste Abnahme: ein Haus wie ein Brett).
 */
export const BLICKE_GERADE: readonly Blick[] = [{ name: 'Süden', e: 0, n: -Math.SQRT2 }, { name: 'Osten', e: Math.SQRT2, n: 0 }, { name: 'Norden', e: 0, n: Math.SQRT2 }, { name: 'Westen', e: -Math.SQRT2, n: 0 }];
/** Von wo aus man zwei Fassaden sieht: nach dem grössten Haus, die Richtungen, die seinen Ecken näher liegen. */
export function blicke(p: Pick<Bauprojekt, 'haeuser'>): readonly Blick[] {
  const h = p.haeuser.reduce((a, b) => (b.koerper.laenge * b.koerper.tiefe > a.koerper.laenge * a.koerper.tiefe ? b : a)), n = fassadeLage(h, 'vorn').n, w = (((Math.atan2(n[1], n[0]) * 180) / Math.PI) % 90 + 90) % 90;
  return Math.abs(w - 45) < 22.5 ? BLICKE_GERADE : BLICKE;
}
/** So viele Punkte zählt ein Blick von der Sonnenseite, neben 10 für jeden Hauseingang und 16 für einen Quergiebel. */
const SONNENSEITE = 8;
export function blickWahl(p: Pick<Bauprojekt, 'haeuser'>): Blick {
  const wert = (b: Blick) => p.haeuser.reduce((s, h) => {
    const n = Object.fromEntries((['vorn', 'hinten', 'anfang', 'ende'] as Seite[]).map(x => [x, fassadeLage(h, x).n])) as Record<Seite, Punkt>, da = (x: Seite) => n[x][0] * b.e + n[x][1] * b.n > 0.1;
    const raeume = h.grundrisse.flatMap(g => g.wohnungen).flatMap(w => w.raeume);
    return s + 10 * eingaengeVon(h).filter(e => da(e.seite)).length + 2 * raeume.flatMap(r => r.fenster).filter(q => q.dach === 'lukarne' && q.seite !== 'loggia' && da(q.seite)).reduce((t, q) => t + (q.quergiebel ? 8 : 2), 0)
      + raeume.filter(r => r.art === 'loggia').reduce((t, r) => t + (r.einschnitt ? 2 : 0.5) * Number((r.offen ?? []).some(da)), 0) + 0.5 * h.grundrisse.flatMap(g => g.plaetze ?? []).filter(q => da(q.seite)).length;
  }, 0);
  const alle = blicke(p);
  // Wie weit die Häuser einer Figur auf dieser Seite gegeneinander vor- und zurückspringen, 5 Punkte je Meter: das Bild zeigt die gegliederte Seite.
  const sprung = (b: Blick) => {
    if (p.haeuser.length < 2) return 0;
    const lagen = p.haeuser.map(h => h.koerper.geschosse[0].umriss), spanne = (r: Punkt[], e: Punkt): [number, number] => { const w = r.map(q => q[0] * e[0] + q[1] * e[1]); return [Math.min(...w), Math.max(...w)]; }, gruppen = gruppenVon(p.haeuser);
    let summe = 0;
    for (const [i, h] of p.haeuser.entries()) for (const x of ['vorn', 'hinten', 'anfang', 'ende'] as Seite[]) {
      const n = fassadeLage(h, x).n; if (n[0] * b.e + n[1] * b.n <= 0.1) continue;
      for (const j of gruppen[i]) if (j > i) {
        // Steht das eine hinter dem anderen, ist das kein Versatz dieser Seite: er zeigt sich nur, wo sie nebeneinander liegen.
        const a = spanne(lagen[i], [-n[1], n[0]]), c = spanne(lagen[j], [-n[1], n[0]]), deckt = Math.min(a[1], c[1]) - Math.max(a[0], c[0]), d = Math.abs(spanne(lagen[i], n)[1] - spanne(lagen[j], n)[1]);
        if (deckt >= 0.5 * Math.min(a[1] - a[0], c[1] - c[0]) || d <= 0.3) continue;
        // Schaut man schräg über den vorderen Teil, deckt er vom hinteren ein Stück: steht der am fernen Ende, sieht man ihn kürzer oder gar nicht. Es zählt nur, was
        // zu sehen ist (2. Januar 2027: ein Haus mit Trakt stand im ersten Bild als Schachtel da, der Trakt ganz dahinter).
        const vorn = spanne(lagen[i], n)[1] > spanne(lagen[j], n)[1], [v, z] = vorn ? [a, c] : [c, a], weg = (z[0] + z[1] - v[0] - v[1]) * (-n[1] * b.e + n[0] * b.n) < 0, schraeg = Math.abs(-n[1] * b.e + n[0] * b.n) / (n[0] * b.e + n[1] * b.n);
        summe += 5 * Math.min(d, 6) * (weg ? Math.max(0, 1 - (d * schraeg) / (z[1] - z[0])) : 1);
      }
    }
    return summe;
  };
  // Von der Sonnenseite liegt der Schatten hinter dem Haus statt auf dem Platz davor, und man sieht, wohin die Wohnungen schauen.
  const sonne = (b: Blick) => (b.n < -0.1 ? SONNENSEITE : b.n < 0.1 ? SONNENSEITE / 2 : 0), summe = (b: Blick) => wert(b) + sprung(b) + sonne(b);
  // Der Hauseingang des ersten Hauses ist im Bild (Abnahme 24. Dezember), ausser nur die andere Seite zeigt, wie das Haus gegliedert ist; unter diesen
  // Richtungen entscheidet die Summe. Sonne und Quergiebel allein drehen das Bild nie vom Eingang weg.
  const tueren = eingaengeVon(p.haeuser[0]).map(e => fassadeLage(p.haeuser[0], e.seite).n), tuer = (b: Blick) => tueren.some(n => n[0] * b.e + n[1] * b.n > 0.1), sprungTuer = Math.max(0, ...alle.filter(tuer).map(sprung)), mitTuer = alle.filter(b => tuer(b) || sprung(b) > sprungTuer + 1), wahl = mitTuer.length ? mitTuer : alle;
  return wahl.reduce((a, b) => (summe(b) > summe(a) + 1e-9 ? b : a), wahl[0]);
}
/** Der Blick auf die andere Seite: er zeigt genau die Fassaden, die im ersten Bild abgewandt sind. */
export const gegenueber = (b: Blick): Blick => [...BLICKE, ...BLICKE_GERADE].find(x => Math.abs(x.e + b.e) < 0.01 && Math.abs(x.n + b.n) < 0.01) ?? b;
/** Sonne aus Süden, steil: Dachflächen und Wände, die nach Süden schauen, sind hell (Annahme fürs Bild). */
const hell = (n: readonly number[]) => -n[1] * 0.8 + n[2] * 0.6 + 0.15 * -n[0] > 0.35;
/** Gesims: 8 cm hoch an jedem Vollgeschoss ausser dem obersten (sprache.ts, wie die Ansicht). Haustür 1.00 × 2.30 m, Vordach 2.40 × 1.20 m. */
const STUFE_TIEF = 0.32, GESIMS = 0.1;
/** So tief sitzt das Glas in der Wand, so hoch ist die Stirn von Traufe und Ortgang, so weit fällt der Schatten eines Vorsprungs (Annahmen fürs Bild). */
const GLAS_TIEF = 0.16, STIRN = 0.16, SCHATTEN_TIEF = 0.55;

export interface AxoFlaeche { punkte: Punkt[]; /** Farbe aus dem Kleid des Hauses, und wie dicht sie deckt; bei «linie» die des Strichs. */ ton?: Ton; deckt?: number; /** Nur «linie»: Strichstärke in Metern. */ strich?: number; /** Alle Umrisse, wo die Fläche Löcher hat oder aus mehreren Stücken besteht. */ ringe?: Punkt[][]; /** Nur Dachflächen: welches Haus, und die Ecken im Raum, z über seinem Erdgeschossboden (freigabe.ts misst sie). */ dach?: { haus: number; punkte: P3[] }; art: 'gelaende' | 'hoehenlinie' | 'gelaendeKante' | 'gelaendeKanteSchatten' | 'sockel' | 'sockelSchatten' | 'treppe' | 'treppeOben' | 'grenze' | 'grundstueck' | 'schatten' | 'dach' | 'ziegel' | 'ziegelSchatten' | 'wand' | 'wandSchatten' | 'fenster' | 'loggia' | 'laibung' | 'gesims' | 'tuer' | 'vordach' | 'kamin' | 'blech' | 'blechSchatten' | 'einschnitt' | 'balkon' | 'balkonSchatten' | 'gelaender' | 'platz' | 'weg' | 'parkfeld' | 'rampe' | 'rampeMauer' | 'rampeTor' | 'stufen' | 'stuetzmauer' | 'mauerKrone' | 'glas' | 'bank' | 'linie' | 'schlagschatten' | 'stirn' }
/** Rand des Geländes um die Häuser und Dicke der Scholle, Meter: das Haus gross im Bild (die Umgebung zeigt das Ortsmodell). */
export const GELAENDE_BILD = { rand: 5, dicke: 0.8 } as const;
/** Sonne für den Schatten: Höhe über dem Horizont (Annahme fürs Bild). */
export const SONNE_HOEHE = (35 * Math.PI) / 180;
const C = Math.cos(Math.PI / 6), S = Math.sin(Math.PI / 6);

export function axonometrie(p: Bauprojekt, wand = p.wand ?? 0.4, grundstueck?: Flaeche, gel?: Pick<Gelaende, 'neigung' | 'fall' | 'raster' | 'ebene'> | null, blick: Blick = blickWahl(p), /** Die Bauteile je Haus, wo sie schon gerechnet sind (`bauteillisten`). */ listen?: Map<Haus, Bauteilliste>): { flaechen: AxoFlaeche[]; rahmen: [number, number, number, number]; blick: Blick } {
  // Vom Betrachter weg und nach rechts: aus Südwesten geht Ost nach rechts oben, Nord nach links oben.
  const bild = (e: number, n: number, z: number): Punkt => [(e * -blick.n + n * blick.e) * C, (e * blick.e + n * blick.n) * S - z];
  /** Ob eine Fläche mit dieser Normalen zum Betrachter schaut. */
  const zu = (e: number, n: number) => e * blick.e + n * blick.n;
  /** Von den zwei sichtbaren Fassaden steht die rechte im Schatten, damit die Kante lesbar bleibt (Annahme fürs Bild). */
  const sonnig = (e: number, n: number) => e * -blick.n + n * blick.e < 0;
  const ZUM_BETRACHTER = [blick.e, blick.n, 1] as const;
  const m = p.haeuser[0].koerper.mitte;
  type Box = { tiefe: number; z: number; f: AxoFlaeche[] };
  const boxen: Box[] = [];
  const schattenJe = new Map<string, AxoFlaeche>(), hoechst = new Map<string, number>();
  // Am Hang jedes Haus auf seiner Höhe über dem ersten, ohne Gelände nur die versetzten Teile einer Figur.
  const hang = mitGelaende(gel) ? gel : null;
  const k0 = p.haeuser[0].koerper, kote0 = k0.kote ?? 0;
  const versatz = hang ? p.haeuser.map(h => (h.koerper.kote ?? kote0) - kote0) : versatzVon(p.haeuser);
  const boden = gelaendeAmHaus(k0, hang);
  /** Das Gelände an einem Punkt (um die Mitte des ersten Hauses), über dessen Erdgeschossboden. */
  const zB = (q: Punkt) => (hang ? boden([q[0] + m[0], q[1] + m[1]]) : 0);
  /** Punkte entlang einer Strecke, höchstens `d` Meter auseinander, ohne den letzten. */
  const entlang = (A: Punkt, B: Punkt, d = 0.5): Punkt[] => { const n = Math.max(1, Math.ceil(Math.hypot(B[0] - A[0], B[1] - A[1]) / d)); return Array.from({ length: n }, (_, i) => [A[0] + ((B[0] - A[0]) * i) / n, A[1] + ((B[1] - A[1]) * i) / n]); };
  /** Der Fuss einer Wand von A nach B auf dem Gelände. */
  const fuss = (A: Punkt, B: Punkt): [Punkt, number][] => [...entlang(A, B), B].map(q => [q, zB(q)]);
  // Der Ausschnitt des Geländes: auf ganze Meter des Landesnetzes, für die Höhenlinien.
  // Parkfelder gehören ins Bild: am Rand des Ausschnitts abgeschnitten, bricht ihr Einschnitt im Hang als Zacke ab (Winterthur).
  const hausEcken = [...p.haeuser.flatMap(h => h.koerper.geschosse[0].umriss), ...(p.aussen?.park?.felder ?? []).flat(), ...(k0.garage?.rampe ? p.aussen?.park?.rampe.ring ?? [] : [])], R = GELAENDE_BILD.rand;
  const [ax, ay, bx, by] = [Math.floor(Math.min(...hausEcken.map(q => q[0])) - R), Math.floor(Math.min(...hausEcken.map(q => q[1])) - R), Math.ceil(Math.max(...hausEcken.map(q => q[0])) + R), Math.ceil(Math.max(...hausEcken.map(q => q[1])) + R)];
  const ausschnitt: Flaeche = [[[[ax - m[0], ay - m[1]], [bx - m[0], ay - m[1]], [bx - m[0], by - m[1]], [ax - m[0], by - m[1]]]]];
  /** Eine Fläche auf dem Gelände, am Rand des Ausschnitts abgeschnitten. */
  const aufBoden = (ring: Punkt[]): Punkt[][] => gemeinsam([[ring]], ausschnitt).flatMap(v => v.map(r => r.flatMap((q, i) => entlang(q, r[(i + 1) % r.length])).map(q => bild(q[0], q[1], zB(q)))));
  const je = p.haeuser.map(h => listen?.get(h) ?? bauteile(h, hang, p.haeuser));
  // Kanten, die zwei Dachflächen teilen, auch über die Fuge eines Doppelhauses: liegen beide in einer Ebene, ist dort kein Strich; sonst First, Grat oder Kehle.
  const kanten = new Map<string, P3[]>(), kante = (a: P3, b: P3, dz: number) => [0, 1, 2].map(i => Math.round(((a[i] + b[i]) / 2 + (i === 2 ? dz : 0) - (i < 2 ? m[i] : 0)) * 20)).join();
  je.forEach((l, hi) => { for (const t of l.dachTeile) if (t.art === 'ziegel') t.punkte.forEach((a, i) => { const k = kante(a, t.punkte[(i + 1) % t.punkte.length], versatz[hi]); kanten.set(k, [...(kanten.get(k) ?? []), t.normale]); }); });
  for (const [hi, h] of p.haeuser.entries()) {
    const kleid = kleidVon(h, wand), oben = oberKleid(h, kleid), toene = kleid.toene, licht = (t: Ton, sonne: boolean): Ton => (sonne ? t : imSchatten(t, 0.78));
    const { inLandesnetz } = achsen(h.koerper), vs = versatz[hi], liste = je[hi], bilder = Object.fromEntries((['vorn', 'hinten', 'anfang', 'ende'] as Seite[]).map(s => [s, ansicht(h, s, wand, hang, vs)])) as Record<Seite, ReturnType<typeof ansicht>>;
    const lang = (s: Seite) => s === 'vorn' || s === 'hinten', an = (r: ReturnType<typeof kasten>, s: Seite) => anFassade(r, s, h.koerper);
    // Wo ein anderes Haus der Figur ganz anliegt (Brandmauer), ist die Fassade innen: nicht zeichnen.
    const fugen = fugenVon(h.koerper, p.haeuser.filter(x => x !== h).map(x => x.koerper));
    const innenSeite = (s: Seite) => { const L = s === 'vorn' || s === 'hinten' ? h.koerper.laenge : h.koerper.tiefe; return fugen.filter(f => f.seite === s).reduce((t, f) => t + f.bis - f.von, 0) >= 0.95 * L; };
    const W = (x: number, y: number): Punkt => { const q = inLandesnetz([x, y]); return [q[0] - m[0], q[1] - m[1]]; };
    type Bild2 = (u: number, z: number, vor?: number) => Punkt;
    /**
     * Ein Fenster in seiner Öffnung: die Fläche der Öffnung (Leibung), darin die Bank und das Glas 16 cm dahinter mit Rahmen und Flügeln. Ein Punkt hinter
     * der Fassade erscheint um (du, dz) verschoben in ihr: damit ist ohne Flächenrechnung bekannt, was man vom Glas durch die Öffnung sieht.
     */
    const fensterBild = (D: Bild2, u0: number, u1: number, z0: number, z1: number, vor: number, sonne: boolean, o: { blende?: boolean; wand?: Ton } = {}): AxoFlaeche[] => {
      const O = D(0, 0, vor), U = D(1, 0, vor), H = D(0, 0, vor - GLAS_TIEF), ux = U[0] - O[0], uy = U[1] - O[1], du = Math.abs(ux) < 1e-6 ? 0 : (H[0] - O[0]) / ux, dz = du * uy - (H[1] - O[1]);
      const tafel = (a: number, b: number, c: number, d: number): Punkt[] => [D(a, c, vor), D(b, c, vor), D(b, d, vor), D(a, d, vor)], a = Math.min(u1, u0 + Math.max(0, du)), b = Math.max(u0, u1 + Math.min(0, du)), c = Math.min(z1, z0 + Math.max(0, dz)), w = o.wand ?? toene.wand;
      const aus: AxoFlaeche[] = [{ punkte: tafel(u0, u1, z0, z1), art: 'fenster', ton: imSchatten(w, sonne ? 0.72 : 0.58) }];
      if (c > z0 + 0.01) aus.push({ punkte: [D(u0, z0, vor), D(u1, z0, vor), D(b, c, vor), D(a, c, vor)], art: 'bank', ton: licht(hellerTon(toene.blech, 0.35), sonne) });
      aus.push({ punkte: tafel(a, b, c, z1), art: 'glas', ton: sonne ? [104, 121, 132] : [84, 99, 110] });
      // Die Flügel teilen die Öffnung, nicht das Stück, das man davon sieht; der Rahmen läuft am Rand des Glases.
      const n = Math.max(1, Math.ceil((u1 - u0) / FLUEGEL - 1e-9)), sprossen = Array.from({ length: n - 1 }, (_, i) => u0 + du + ((u1 - u0) * (i + 1)) / n).filter(u => u > a + 0.05 && u < b - 0.05);
      aus.push({ punkte: [], art: 'linie', strich: 0.06, ton: toene.rahmen, ringe: [[...tafel(a + 0.03, b - 0.03, c + 0.03, z1 - 0.03), D(a + 0.03, c + 0.03, vor)], ...sprossen.map(u => [D(u, c, vor), D(u, z1, vor)])] });
      if (o.blende) aus.push({ punkte: tafel(u0, u1, z1, z1 + STOREN), art: 'bank', ton: licht(hellerTon(toene.rahmen, 0.12), sonne) });
      return aus;
    };
    /** Ein Geländer: seine Strecke als durchscheinende Tafel mit Handlauf. */
    const gelaenderBild = (b: (typeof liste.teile)[number]): AxoFlaeche => {
      const r = kasten(b.flaeche), quer = r.x1 - r.x0 < r.y1 - r.y0, [P, Q] = quer ? [W((r.x0 + r.x1) / 2, r.y0), W((r.x0 + r.x1) / 2, r.y1)] : [W(r.x0, (r.y0 + r.y1) / 2), W(r.x1, (r.y0 + r.y1) / 2)], a = (b.unten as number) + vs, o = (b.oben as number) + vs;
      return { punkte: [bild(P[0], P[1], a), bild(Q[0], Q[1], a), bild(Q[0], Q[1], o), bild(P[0], P[1], o)], art: 'gelaender', ton: toene.gelaender, deckt: 0.34 };
    };
    /** Balkone und Sitzplätze vor einer Fassade: Platte mit Stirn und Seiten, darauf das Geländer. */
    const vorFassade = (geschoss: string, seite: Seite, f: AxoFlaeche[]) => {
      const lage = fassadeLage(h, seite), D = (u: number, z: number, vor = 0) => bild(lage.o[0] + u * lage.d[0] + vor * lage.n[0] - m[0], lage.o[1] + u * lage.d[1] + vor * lage.n[1] - m[1], z);
      for (const b of liste.teile) if (b.geschoss === geschoss && b.seite === seite && (b.art === 'balkon' || b.art === 'sitzplatz')) {
        const r = kasten(b.flaeche), [u0, u1] = an(r, seite), tiefe = lang(seite) ? r.y1 - r.y0 : r.x1 - r.x0, zo = (b.oben as number) + vs, boden = (u: number, vor: number) => (hang ? zB([lage.o[0] + u * lage.d[0] + vor * lage.n[0] - m[0], lage.o[1] + u * lage.d[1] + vor * lage.n[1] - m[1]]) : zo);
        // Die Stützen stehen an der Aussenkante, vor der Wand und unter der Platte.
        if (b.art === 'balkon') for (const x of liste.teile) if (x.art === 'stuetze' && x.geschoss === geschoss && x.nr === b.nr) { const q = kasten(x.flaeche), [s0, s1] = an(q, seite), vor = tiefe - STUETZE.innen + STUETZE.dick / 2, sonne = sonnig(lage.n[0], lage.n[1]), z0 = Math.max((x.unten as number) + vs, boden((s0 + s1) / 2, vor)), z1 = (x.oben as number) + vs; f.push({ punkte: [D(s0, z0, vor), D(s1, z0, vor), D(s1, z1, vor), D(s0, z1, vor)], art: 'bank', ton: licht(toene.gelaender, sonne) }); }
        platte(f, D, u0, u1, b.art === 'balkon' ? (b.unten as number) + vs : Math.min((b.unten as number) + vs, ...[u0, u1].flatMap(u => [boden(u, 0), boden(u, tiefe)])), zo, tiefe, b.art === 'balkon' ? 'balkon' : 'platz');
        for (const x of liste.teile) if (x.art === 'gelaender' && x.von === 'balkon' && x.geschoss === geschoss && x.nr === b.nr) f.push(gelaenderBild(x));
      }
    };
    /** Loggien einer Fassade, auch im Giebel des Dachgeschosses: Öffnung, Boden, Seitenwand, Rückwand mit Glas in ihrer Tiefe, Geländer. */
    const loggien = (geschoss: string, seite: Seite, f: AxoFlaeche[], /** Im Giebel: der Umriss der Öffnung unter der Schräge (dach.ts). */ giebel?: Punkt[]) => {
      const lage = fassadeLage(h, seite), D3 = (u: number, z: number, vor = 0) => bild(lage.o[0] + u * lage.d[0] + vor * lage.n[0] - m[0], lage.o[1] + u * lage.d[1] + vor * lage.n[1] - m[1], z);
      const tafel = (u0: number, u1: number, a0: number, a1: number, vor: number): Punkt[] => [D3(u0, a0, vor), D3(u1, a0, vor), D3(u1, a1, vor), D3(u0, a1, vor)];
      const hier = liste.teile.filter(b => b.geschoss === geschoss && b.seite === seite && b.von === 'loggia'), zs = (b: { unten: unknown; oben: unknown }): [number, number] => [(b.unten as number) + vs, (b.oben as number) + vs];
      for (const o of liste.oeffnungen) if (o.geschoss === geschoss && o.seite === seite && o.art === 'loggia') {
        // Eingeschnitten: Öffnung dunkel, dahinter der Boden, die Seitenwand und die Rückwand mit ihrem Glas in der Tiefe der Loggia.
        const [u0, u1] = an(o.r, seite), za = o.z0 + vs, zb = o.z1 + vs, tt = -(o.tief ?? 0), loch = giebel ?? tafel(u0, u1, za, zb, 0);
        const sonne = sonnig(lage.n[0], lage.n[1]);
        f.push({ punkte: loch, art: 'loggia', ton: imSchatten(toene.loggia, sonne ? 0.6 : 0.5) });
        // Man sieht sie nur durch die Öffnung: ungeschnitten standen sie wie Platten vor der Fassade (24. Dezember).
        const drin = (pk: Punkt[], art: AxoFlaeche['art'], ton?: Ton) => { for (const v of gemeinsam([[pk]], [[loch]])) f.push({ punkte: v[0], art, ...(ton ? { ton } : {}) }); };
        drin([D3(u0, za, tt), D3(u1, za, tt), D3(u1, zb, tt), D3(u0, zb, tt)], 'laibung', imSchatten(toene.loggia, sonne ? 0.8 : 0.66));
        drin([D3(u0, za), D3(u1, za), D3(u1, za, tt), D3(u0, za, tt)], 'platz');
        for (const [u, s2] of [[u0, 1], [u1, -1]] as const) if (s2 * zu(lage.d[0], lage.d[1]) > 0) drin([D3(u, za), D3(u, za, tt), D3(u, zb, tt), D3(u, zb)], 'laibung', imSchatten(toene.loggia, 0.9));
        for (const b of hier) if (b.art === 'glas') { const [a, c] = an(kasten(b.flaeche), seite), [ga, gb] = zs(b); if (a > u0 - 0.2 && c < u1 + 0.2) { drin(tafel(a, c, ga, gb, tt), 'fenster', [84, 99, 110]); const n = Math.max(1, Math.ceil((c - a) / FLUEGEL - 1e-9)); for (let i = 0; i <= n; i++) { const q = a + ((c - a) * i) / n; drin(tafel(q - 0.03, q + 0.03, ga, gb, tt), 'bank', toene.rahmen); } } }
        for (const b of hier) if (b.art === 'gelaender' && Math.abs(an(kasten(b.flaeche), seite)[0] - u0) < 0.01) f.push({ punkte: tafel(u0, u1, ...zs(b), 0), art: 'gelaender', ton: toene.gelaender, deckt: 0.34 });
      }
    };
    /** Giebel und Kniestock stehen in der Flucht einer Fassade: hell und dunkel wie sie. */
    const sonneDort = (n: readonly number[]) => sonnig(n[0], n[1]);
    /** Lagen der Ziegel, Rinne und Ortgang mit ihrer Stirn, First und Grate. */
    const dachDetail = (t: DachTeil, sonne: boolean): AxoFlaeche[] => {
      const B3 = (q: P3, um = 0) => bild(q[0] - m[0], q[1] - m[1], q[2] - um), lagen: Punkt[][] = [], aussen: Punkt[][] = [], innen: Punkt[][] = [], stirn: AxoFlaeche[] = [], n = t.punkte.length, zs = t.punkte.map(q => q[2]), lo = Math.min(...zs), hi2 = Math.max(...zs), c = [0, 1].map(j => t.punkte.reduce((s, q) => s + q[j], 0) / n);
      for (let z = lo + 0.3; z < hi2 - 0.1; z += 0.3) {
        const x = t.punkte.flatMap((a, i): P3[] => { const b = t.punkte[(i + 1) % n]; if ((a[2] > z) === (b[2] > z)) return []; const s = (z - a[2]) / (b[2] - a[2]); return [[a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s, z]]; }).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
        for (let i = 0; i + 1 < x.length; i += 2) lagen.push([B3(x[i]), B3(x[i + 1])]);
      }
      t.punkte.forEach((a, i) => {
        const b = t.punkte[(i + 1) % n], da = (kanten.get(kante(a, b, 0)) ?? []).filter(q => q !== t.normale && Math.hypot(q[0] - t.normale[0], q[1] - t.normale[1]) > 0.01), teilt = (kanten.get(kante(a, b, 0)) ?? []).length > 1;
        if (da.length) { innen.push([B3(a), B3(b)]); return; }
        if (teilt) return;
        aussen.push([B3(a), B3(b)]);
        let q: Punkt = [b[1] - a[1], a[0] - b[0]];
        if (q[0] * ((a[0] + b[0]) / 2 - c[0]) + q[1] * ((a[1] + b[1]) / 2 - c[1]) < 0) q = [-q[0], -q[1]];
        if (zu(q[0], q[1]) > 1e-6) stirn.push({ punkte: [B3(a), B3(b), B3(b, STIRN), B3(a, STIRN)], art: 'stirn', ton: Math.abs(a[2] - b[2]) < 0.02 ? licht(toene.blech, sonnig(q[0], q[1])) : imSchatten(toene.dach, sonnig(q[0], q[1]) ? 0.72 : 0.58) });
      });
      return [{ punkte: [], ringe: lagen, art: 'linie', strich: 0.025, ton: imSchatten(toene.dach, sonne ? 0.8 : 0.58) }, ...stirn, { punkte: [], ringe: [...aussen, ...innen], art: 'linie', strich: 0.04 }];
    };
    /** Das Flachdach: die Brüstung mit ihrem Blech, darin das begrünte Dach (wand.ts), und der Schatten der Brüstung. */
    const flachdach = (D: Punkt[], z: number, L: typeof licht): AxoFlaeche[] => {
      const mi = [0, 1].map(j => D.reduce((s, q) => s + q[j], 0) / 4), breit = Math.min(Math.hypot(D[1][0] - D[0][0], D[1][1] - D[0][1]), Math.hypot(D[2][0] - D[1][0], D[2][1] - D[1][1]));
      // Nach innen um 0.30 m, entlang der zwei Achsen des Hauses.
      const x = [D[1][0] - D[0][0], D[1][1] - D[0][1]], y = [D[3][0] - D[0][0], D[3][1] - D[0][1]], lx = Math.hypot(x[0], x[1]), ly = Math.hypot(y[0], y[1]), ein = (q: Punkt): Punkt => { const a = Math.sign((q[0] - mi[0]) * x[0] + (q[1] - mi[1]) * x[1]), b = Math.sign((q[0] - mi[0]) * y[0] + (q[1] - mi[1]) * y[1]); return [q[0] - (a * 0.3 * x[0]) / lx - (b * 0.3 * y[0]) / ly, q[1] - (a * 0.3 * x[1]) / lx - (b * 0.3 * y[1]) / ly]; };
      const aus: AxoFlaeche[] = [{ punkte: D.map(q => bild(q[0], q[1], z)), art: 'stirn', ton: hellerTon(toene.blech, 0.3) }];
      if (breit > 1.2) aus.push({ punkte: D.map(ein).map(q => bild(q[0], q[1], z)), art: 'bank', ton: L([202, 200, 187], true) });
      return [...aus, { punkte: [], ringe: [[...D, D[0]].map(q => bild(q[0], q[1], z))], art: 'linie', strich: 0.04 }];
    };
    // Schrägdach (hausform.ts): das Dachgeschoss liegt im Dach; gezeichnet wird das Dach über dem obersten Vollgeschoss.
    const schraeg = h.gestalt && h.gestalt.dach !== 'flach' && h.gestalt.neigung ? h.gestalt : null;
    const oberstes = Math.max(...h.grundrisse.filter(g => g.geschoss.art === 'voll').map(g => g.geschoss.bis)) + vs;
    for (const g of h.grundrisse) {
      if (g.geschoss.art === 'unter' && g.geschoss.bis <= 0.01) continue;
      if (schraeg && g.geschoss.art === 'attika') continue;
      const b = g.band;
      const x0 = b.x0 - wand, x1 = b.x1 + wand, y0 = b.y0 - wand, y1 = b.y1 + wand;
      const z0 = Math.max(0, g.geschoss.von) + vs, z1 = g.geschoss.bis + vs;
      const ecken: [Seite, Punkt, Punkt][] = [['hinten', [x0, y0], [x1, y0]], ['ende', [x1, y0], [x1, y1]], ['vorn', [x1, y1], [x0, y1]], ['anfang', [x0, y1], [x0, y0]]];
      const f: AxoFlaeche[] = [], davor: AxoFlaeche[] = [];
      // Dachterrassen vor dem Attika: Belag auf dem Dach darunter und Geländer an der Aussenkante, vor den Wänden gemalt.
      for (const p of (g.plaetze ?? []).filter(x => x.art === 'terrasse')) {
        const r = p.rechteck, e = ([[r.x0, r.y0], [r.x1, r.y0], [r.x1, r.y1], [r.x0, r.y1]] as Punkt[]).map(q => W(q[0], q[1])), nT = fassadeLage(h, p.seite).n;
        f.push({ punkte: e.map(q => bild(q[0], q[1], z0)), art: 'platz' });
        // Schaut die Terrasse zum Betrachter, steht ihr Geländer vor den Wänden des Attikas.
        (zu(nT[0], nT[1]) > 0 ? davor : f).push(...liste.teile.filter(b => b.art === 'gelaender' && b.von === 'terrasse' && b.geschoss === g.kurz && b.nr === p.nr).map(gelaenderBild));
      }
      for (const [seite, a, c] of ecken) {
        const A = W(a[0], a[1]), B = W(c[0], c[1]);
        // Sichtbar ist eine Fassade, deren Normale nach Südwesten zeigt (zum Betrachter: e + n nimmt ab).
        // Der Ring läuft im Landesnetz im Uhrzeigersinn (ex × ey = −1): aussen liegt links der Kante.
        const nx = -(B[1] - A[1]), ny = B[0] - A[0];
        if (zu(nx, ny) <= 1e-9 || innenSeite(seite)) continue;
        const istEG = g.geschoss.name === 'Erdgeschoss';
        // Am Hang steht das Erdgeschoss bergseitig auf der Stufe; talseitig reicht der Sockel (die Wand des Kellers) hinunter.
        const bildSeite = bilder[seite], hangBild = hang && istEG ? bildSeite : null;
        const lage = fassadeLage(h, seite);
        const D3 = (u: number, z: number, vor = 0) => bild(lage.o[0] + u * lage.d[0] + vor * lage.n[0] - m[0], lage.o[1] + u * lage.d[1] + vor * lage.n[1] - m[1], z);
        // Bis dorthin reicht die Wand: Bodenplatte oder Fundamentmauer aus der Liste der Bauteile. Fehlte die Mauer dort, stünde hier ein Spalt.
        const unterkante = (q: Punkt) => { const u = (q[0] + m[0] - lage.o[0]) * lage.d[0] + (q[1] + m[1] - lage.o[1]) * lage.d[1]; return vs + Math.min(...liste.teile.flatMap(b => (b.art === 'decke' ? [b.unten as number] : b.art === 'fundament' && b.seite === seite && (([a, c]) => u > a - 0.01 && u < c + 0.01)(an(kasten(b.flaeche), seite)) ? [b.unten as number] : []))); };
        const unten = hangBild ? fuss(A, B).map(([q, z]): [Punkt, number] => [q, Math.max(z, unterkante(q))]) : ([[A, z0], [B, z0]] as [Punkt, number][]);
        const P3 = ([q, z]: [Punkt, number]) => bild(q[0], q[1], z);
        const sonne = sonnig(nx, ny), basis = kleid.sockelgeschoss && istEG, wandTon = licht(basis ? toene.basis : g.kurz === oben ? zierTon(kleid, 'attika') : toene.wand, sonne);
        f.push({ punkte: [...unten.map(([q, z]) => P3([q, Math.max(z, z0)])), bild(B[0], B[1], z1), bild(A[0], A[1], z1)], art: sonne ? 'wand' : 'wandSchatten', ton: wandTon });
        if (hangBild) {
          const zs = h.koerper.gelaendeSpanne && h.grundrisse.some(x => x.geschoss.nurNebenraeume) ? hangBild.sockel[2][1] : z0 + 0.3;
          // Die Kellerwand zuerst voll im Ton der Fassade, darauf der Sockel als Schleier.
          const kw = [...unten.map(P3), ...[...unten].reverse().map(([q, z]) => P3([q, Math.max(z, zs)]))];
          if (unten.some(([, z]) => z < zs - 0.01)) f.push({ punkte: kw, art: sonne ? 'wand' : 'wandSchatten', ton: wandTon }, { punkte: kw, art: sonne ? 'sockel' : 'sockelSchatten', ton: licht(toene.sockel, sonne) });
          const tief = (u: number, vor = 0) => zB([lage.o[0] + u * lage.d[0] + vor * lage.n[0] - m[0], lage.o[1] + u * lage.d[1] + vor * lage.n[1] - m[1]]);
          for (const b of liste.teile) if (b.art === 'glas' && b.von === 'fenster' && b.seite === seite && (b.oben as number) + vs <= z0 + 0.01) {
            const [u0, u1] = an(kasten(b.flaeche), seite), [a0, a1] = [(b.unten as number) + vs, (b.oben as number) + vs];
            if (a0 >= Math.max(tief(u0), tief(u1)) + 0.05) f.push(...fensterBild(D3, u0, u1, a0, a1, 0, sonne, { wand: toene.sockel }));
          }
          // Aussentreppe: der Block vor der Tür bis auf die Stufe, so tief wie das Vordach.
          for (const t of hangBild.treppen ?? []) {
            const T = VORDACH.tiefe, uk = Math.min(tief(t.u0, T), tief(t.u1, T), tief(t.u0), tief(t.u1));
            if (t.z1 - uk < 0.05) continue;
            for (const u of [t.u0, t.u1]) f.push({ punkte: [D3(u, tief(u)), D3(u, uk, T), D3(u, t.z1, T), D3(u, t.z1)], art: 'treppe' });
            f.push({ punkte: [D3(t.u0, uk, T), D3(t.u1, uk, T), D3(t.u1, t.z1, T), D3(t.u0, t.z1, T)], art: 'treppe' });
            f.push({ punkte: [D3(t.u0, t.z1), D3(t.u1, t.z1), D3(t.u1, t.z1, T), D3(t.u0, t.z1, T)], art: 'treppeOben' });
            // Die Stufen vor dem Podest, so viele wie in der Ansicht (vorher ein Klotz ohne Stufen).
            for (let i = 1; i < t.stufen; i++) {
              const z = t.z1 - i * ((t.z1 - uk) / t.stufen), a = T + (i - 1) * STUFE_TIEF, b = T + i * STUFE_TIEF;
              for (const u of [t.u0, t.u1]) f.push({ punkte: [D3(u, uk, a), D3(u, uk, b), D3(u, z, b), D3(u, z, a)], art: 'treppe' });
              f.push({ punkte: [D3(t.u0, z, a), D3(t.u1, z, a), D3(t.u1, z, b), D3(t.u0, z, b)], art: 'treppeOben' }, { punkte: [D3(t.u0, uk, b), D3(t.u1, uk, b), D3(t.u1, z, b), D3(t.u0, z, b)], art: 'treppe' });
            }
          }
        }
        // Das Feld des Treppenhauses fasst seine Fenster zu einem Band, und das Gesims über dem Sockelgeschoss (wie die Ansicht).
        const zurueck = seite === 'vorn' ? y1 - h.koerper.tiefe : seite === 'hinten' ? -y0 : seite === 'ende' ? x1 - h.koerper.laenge : -x0;
        for (const q of zierFrei(bildSeite, h, p.haeuser.filter(x => x !== h))) { const [a0, a1] = [Math.max(q.z0, z0), Math.min(q.z1, z1)]; if (a1 > a0 + 0.02) f.push({ punkte: [D3(q.u0, a0, zurueck), D3(q.u1, a0, zurueck), D3(q.u1, a1, zurueck), D3(q.u0, a1, zurueck)], art: 'bank', ton: licht(zierTon(kleid, q.art), sonne) }); }
        for (const q of ruhefelderFrei(bildSeite, h, p.haeuser.filter(x => x !== h))) { const [a0, a1] = [Math.max(q.z0, z0), Math.min(q.z1, z1)]; if (a1 > a0 + 0.02) f.push({ punkte: [D3(q.u0, a0), D3(q.u1, a0), D3(q.u1, a1), D3(q.u0, a1)], art: 'bank', ton: licht(mischTon(toene.wand, mischTon(toene.wand, toene.feld)), sonne) }); }
        for (const q of bildSeite.treppenfelder) { const [a0, a1] = [Math.max(q.z0, z0), Math.min(q.z1, z1)]; if (a1 > a0 + 0.02) f.push({ punkte: [D3(q.u0, a0), D3(q.u1, a0), D3(q.u1, a1), D3(q.u0, a1)], art: 'bank', ton: licht(q.band ? hellerTon(toene.rahmen, 0.12) : toene.feld, sonne) }); }
        if (gesimsUeber(h, g.geschoss)) f.push({ punkte: [bild(A[0], A[1], z1 - GESIMS / 2), bild(B[0], B[1], z1 - GESIMS / 2), bild(B[0], B[1], z1 + GESIMS / 2), bild(A[0], A[1], z1 + GESIMS / 2)], art: 'gesims', ton: licht(istEG && kleid.sockelgeschoss ? hellerTon(toene.basis, 0.35) : toene.blech, sonne) });
        // Was in dieser Fassade sitzt und vor ihr steht, aus der Liste der Bauteile. Das Attika liegt zurück.
        const hier = liste.teile.filter(b => b.geschoss === g.kurz && b.seite === seite), zs = (b: { unten: unknown; oben: unknown }): [number, number] => [(b.unten as number) + vs, (b.oben as number) + vs];
        const tafel = (u0: number, u1: number, a0: number, a1: number, vor: number): Punkt[] => [D3(u0, a0, vor), D3(u1, a0, vor), D3(u1, a1, vor), D3(u0, a1, vor)];
        for (const o of liste.oeffnungen) if (o.geschoss === g.kurz && o.seite === seite && o.art === 'haustuer') f.push({ punkte: tafel(...an(o.r, seite), o.z0 + vs, o.z1 + vs, 0), art: 'tuer', ton: licht(toene.tuer, sonne) });
        for (const b of hier) if (b.art === 'vordach') {
          const [u0, u1] = an(kasten(b.flaeche), seite), [za, zb] = zs(b), vt = VORDACH.tiefe;
          f.push({ punkte: tafel(u0, u1, za - 0.6, za, 0), art: 'schlagschatten' });
          const blech = licht(toene.blech, sonne);
          f.push({ punkte: tafel(u0, u1, za, zb, vt), art: 'vordach', ton: blech });
          for (const u of [u0, u1]) f.push({ punkte: [D3(u, za), D3(u, za, vt), D3(u, zb, vt), D3(u, zb)], art: 'vordach', ton: imSchatten(blech, 0.85) });
          f.push({ punkte: [D3(u0, zb), D3(u1, zb), D3(u1, zb, vt), D3(u0, zb, vt)], art: 'vordach', ton: hellerTon(toene.blech, 0.25) });
        }
        for (const b of hier) if (b.art === 'glas' && b.von === 'fenster') { const [u0, u1] = an(kasten(b.flaeche), seite), [a, c] = zs(b); f.push(...fensterBild(D3, u0, u1, a, c, zurueck, sonne, { blende: !bildSeite.treppenfelder.some(q => u0 > q.u0 - 0.05 && u1 < q.u1 + 0.05) && c + STOREN < z1, wand: basis ? toene.basis : toene.wand })); }
        for (const b of hier) if (b.art === 'gelaender' && b.von === 'fenster') f.push({ punkte: tafel(...an(kasten(b.flaeche), seite), ...zs(b), zurueck), art: 'gelaender', ton: toene.gelaender, deckt: 0.34 });
        loggien(g.kurz, seite, f);
        // Auf der hellen Fassade der Schatten der Traufe und unter jedem Balkon; die andere liegt ganz im Schatten.
        if (sonne && schraeg && Math.abs(z1 - oberstes) < 0.01 && !liste.dachTeile.some(t => t.art === 'giebel' && t.normale[0] * lage.n[0] + t.normale[1] * lage.n[1] > 0.99)) f.push({ punkte: tafel(0, lang(seite) ? h.koerper.laenge : h.koerper.tiefe, z1 - SCHATTEN_TIEF, z1, 0), art: 'schlagschatten' });
        for (const b of liste.teile) if (sonne && b.art === 'balkon' && b.seite === seite && Math.abs((b.oben as number) + vs - z1) < 0.02) { const [u0, u1] = an(kasten(b.flaeche), seite); f.push({ punkte: tafel(u0, u1, z1 - 1.3, z1 - 0.2, 0), art: 'schlagschatten' }); }
        // Kanten nur am Umriss des Hauses: an den Ecken, am Fuss und wo darüber nichts mehr steht.
        const drauf = h.grundrisse.some(x => x !== g && !x.dachraum && Math.abs(x.geschoss.von - g.geschoss.bis) < 0.02 && Math.abs((seite === 'vorn' ? x.band.y1 - b.y1 : seite === 'hinten' ? x.band.y0 - b.y0 : seite === 'ende' ? x.band.x1 - b.x1 : x.band.x0 - b.x0)) < 0.02) || !!schraeg;
        f.push({ punkte: [], art: 'linie', strich: 0.045, ringe: [[bild(A[0], A[1], unten[0][1]), bild(A[0], A[1], z1)], [bild(B[0], B[1], unten[unten.length - 1][1]), bild(B[0], B[1], z1)], ...(istEG || g.geschoss.nurNebenraeume ? [unten.map(P3)] : []), ...(drauf ? [] : [[bild(A[0], A[1], z1), bild(B[0], B[1], z1)]])] });
        vorFassade(g.kurz, seite, f);
      }
      // Treppenhausaufbau über dem Rücksprung (wie die Ansicht): vor dem Attika, wo die Rückseite zum Betrachter schaut, sonst dahinter.
      for (const q of g.aufbauten ?? []) {
        const e = ([[q.x0, q.y0], [q.x1, q.y0], [q.x1, q.y1], [q.x0, q.y1]] as Punkt[]).map(p => W(...p)), teil: AxoFlaeche[] = [];
        for (const i of [0, 1, 3]) {
          const A = e[i], B = e[(i + 1) % 4], nx = -(B[1] - A[1]), ny = B[0] - A[0];
          if (zu(nx, ny) > 1e-9) teil.push({ punkte: [bild(A[0], A[1], z0), bild(B[0], B[1], z0), bild(B[0], B[1], z1), bild(A[0], A[1], z1)], art: sonnig(nx, ny) ? 'wand' : 'wandSchatten', ton: licht(zierTon(kleid, 'attika'), sonnig(nx, ny)) });
        }
        teil.push(...flachdach(e, z1, licht));
        const n = W(0, -1), o = W(0, 0);
        if (zu(n[0] - o[0], n[1] - o[1]) > 0) f.push(...teil); else f.unshift(...teil);
      }
      f.push(...davor);
      const D = [W(x0, y0), W(x1, y0), W(x1, y1), W(x0, y1)];
      // Schatten auf dem Boden: die Grundfläche und ihr Bild in der Höhe z, nach Norden geworfen; die Hülle der acht Punkte.
      // Am Hang trifft der Strahl das Gelände, wo es so hoch liegt wie er: bergauf kürzer, bergab länger.
      const nordwaerts = zB([0, 1]) - zB([0, 0]);
      const schatten = (z: number) => huelle([...D, ...D.map(q => [q[0], q[1] + Math.max(0, z - zB(q)) / (Math.tan(SONNE_HOEHE) + nordwaerts)] as Punkt)]);
      const schattenBild = (z: number): AxoFlaeche => { const r = hang ? aufBoden(schatten(z)) : [schatten(z).map(q => bild(q[0], q[1], 0))]; return { punkte: r[0] ?? [], ringe: r, art: 'schatten' }; };
      // Je Haus ein Schatten, der des höchsten Geschosses (sonst dunkeln sich die Geschosse übereinander ab).
      if (z1 >= (hoechst.get(h.name) ?? -Infinity)) { hoechst.set(h.name, z1); schattenJe.set(h.name, schattenBild(z1)); }
      if (schraeg && Math.abs(z1 - oberstes) < 0.01) {
        // Das Dach aus dem Dachmodell (dach.ts), dasselbe wie in der Ansicht: zugewandte Flächen von hinten nach vorn,
        // jeder Aufbau gleich nach seiner Dachfläche, der Kamin zuletzt.
        const eigene = liste.dachTeile.map((t, i) => ({ t: { ...t, punkte: t.punkte.map((q): P3 => [q[0], q[1], q[2] + vs]) }, i }));
        const sicht = (t: DachTeil) => t.normale[0] * ZUM_BETRACHTER[0] + t.normale[1] * ZUM_BETRACHTER[1] + t.normale[2] * ZUM_BETRACHTER[2] > 1e-6;
        const tief = (t: DachTeil) => t.punkte.reduce((u, q) => u - zu(q[0] - m[0], q[1] - m[1]) - q[2], 0) / t.punkte.length;
        // Kniestock und Giebel zuerst: das Dach steht 0.40 m vor und deckt ihre Oberkante.
        const flaechen = eigene.filter(x => x.t.auf == null && x.t.art !== 'kamin').sort((a, b) => WAND_ZUERST(a.t) - WAND_ZUERST(b.t) || tief(b.t) - tief(a.t));
        const reihe = [...flaechen.flatMap(x => [x, ...eigene.filter(y => y.t.auf === x.i).sort((a, b) => GLAS(a.t) - GLAS(b.t) || tief(b.t) - tief(a.t))]), ...eigene.filter(y => y.t.auf != null && !flaechen.some(x => x.i === y.t.auf)), ...eigene.filter(y => y.t.art === 'kamin').sort((a, b) => tief(b.t) - tief(a.t))];
        for (const { t } of reihe) {
          if (!sicht(t)) continue;
          // Eine Lukarne auf der verdeckten Dachseite ragt so weit über den First, wie man sie wirklich sieht: die vordere Dachfläche
          // wird nach ihr gemalt und deckt den Rest. Was in einem Einschnitt liegt, sieht man nur durch seine sichtbare Öffnung.
          if (t.in != null) {
            if (!sicht(eigene[t.in].t)) continue;
            const loch = [eigene[t.in].t.punkte.map(q => bild(q[0] - m[0], q[1] - m[1], q[2]))];
            for (const v of gemeinsam([[t.punkte.map(q => bild(q[0] - m[0], q[1] - m[1], q[2]))]], [loch])) f.push({ punkte: v[0], art: t.art === 'einschnittGlas' ? 'fenster' : t.art === 'einschnittBoden' ? 'platz' : 'laibung', ...(t.art === 'einschnittGlas' ? { ton: [104, 121, 132] as Ton } : t.art === 'einschnittWand' ? { ton: imSchatten(toene.loggia, hell(t.normale) ? 0.95 : 0.8) } : {}) });
            continue;
          }
          // Eine Loggia im Giebel ist ein Raum, keine Fläche (sechste Abnahme: schwarz, ohne Geländer, Glas und Tiefe).
          if (t.art === 'giebelLoggia') { const seite = (['anfang', 'ende', 'vorn', 'hinten'] as const).find(x => { const n = fassadeLage(h, x).n; return n[0] * t.normale[0] + n[1] * t.normale[1] > 0.99; }); if (seite) loggien(h.grundrisse.find(x => x.dachraum)!.kurz, seite, f, t.punkte.map(q => bild(q[0] - m[0], q[1] - m[1], q[2]))); continue; }
          const art: AxoFlaeche['art'] = t.art === 'einschnitt' ? 'einschnitt' : t.art === 'aufbau' || t.art === 'aufbauDach' ? (hell(t.normale) ? 'blech' : 'blechSchatten') : t.art === 'lukarneDach' || t.art === 'lukarneWand' ? (hell(t.normale) ? 'blech' : 'blechSchatten') : t.art === 'ziegel' ? (hell(t.normale) ? 'ziegel' : 'ziegelSchatten') : t.art === 'giebel' || t.art === 'knie' ? (hell(t.normale) ? 'wand' : 'wandSchatten') : t.art === 'lukarneFenster' ? 'loggia' : t.art === 'giebelFenster' || t.art === 'dachFenster' ? 'fenster' : 'kamin';
          const sonneD = hell(t.normale), pk = t.punkte.map(q => bild(q[0] - m[0], q[1] - m[1], q[2]));
          // Im Quergiebel sitzt ein Fenster wie in der Fassade darunter, mit Leibung und Geländer.
          if (t.quer && t.art === 'lukarneFenster') {
            const seite = (['vorn', 'hinten', 'anfang', 'ende'] as const).find(x => { const n = fassadeLage(h, x).n; return n[0] * t.normale[0] + n[1] * t.normale[1] > 0.99; })!, l = fassadeLage(h, seite), D3 = (u: number, z: number, vor = 0) => bild(l.o[0] + u * l.d[0] + vor * l.n[0] - m[0], l.o[1] + u * l.d[1] + vor * l.n[1] - m[1], z);
            const us = t.punkte.map(q => (q[0] - l.o[0]) * l.d[0] + (q[1] - l.o[1]) * l.d[1]), zs = t.punkte.map(q => q[2]), [u0, u1, z0, z1] = [Math.min(...us), Math.max(...us), Math.min(...zs), Math.max(...zs)], sonne = sonneDort(t.normale);
            f.push(...fensterBild(D3, u0, u1, z0, z1, 0, sonne, { blende: true }), { punkte: [D3(u0, z0), D3(u1, z0), D3(u1, z0 + 1), D3(u0, z0 + 1)], art: 'gelaender', ton: toene.gelaender, deckt: 0.34 });
            continue;
          }
          // Was in Giebel und Lukarne sitzt, hat denselben Rahmen wie die Fenster der Fassade.
          if (t.art === 'giebelFenster' || t.art === 'lukarneFenster' || t.art === 'dachFenster') { f.push({ punkte: pk, art, ton: t.art === 'dachFenster' ? [112, 129, 140] : sonneD ? [104, 121, 132] : [84, 99, 110] }, { punkte: [], art: 'linie', strich: 0.08, ton: toene.rahmen, ringe: [[...pk, pk[0]], ...(Math.hypot(t.punkte[0][0] - t.punkte[1][0], t.punkte[0][1] - t.punkte[1][1]) > FLUEGEL && pk.length === 4 ? [[[(pk[0][0] + pk[1][0]) / 2, (pk[0][1] + pk[1][1]) / 2], [(pk[2][0] + pk[3][0]) / 2, (pk[2][1] + pk[3][1]) / 2]] as Punkt[]] : [])] }); continue; }
          const blech = t.art.startsWith('aufbau') || t.art.startsWith('lukarne') || t.art === 'kamin', ton = t.art === 'ziegel' || (t.quer && t.art === 'lukarneDach') ? (sonneD ? toene.dach : imSchatten(toene.dach, 0.74)) : t.quer ? licht(toene.wand, sonneDort(t.normale)) : blech ? licht(t.art.endsWith('Dach') || t.normale[2] > 0.5 ? hellerTon(toene.blech, 0.14) : toene.blech, sonneD) : t.art === 'giebel' || t.art === 'knie' ? licht(toene.wand, sonneDort(t.normale)) : undefined;
          f.push({ punkte: pk, art, ...(ton ? { ton } : {}), ...(t.art === 'ziegel' ? { dach: { haus: hi, punkte: t.punkte.map((q): P3 => [q[0], q[1], q[2] - vs]) } } : {}) });
          if (t.art === 'ziegel' || (t.quer && t.art === 'lukarneDach')) f.push(...dachDetail(t, sonneD));
          // Der Schatten des Ortgangs auf dem Giebel.
          if (t.art === 'giebel' && sonneDort(t.normale)) { const o = t.punkte.reduce((a, b) => (b[2] > a[2] ? b : a)), i = t.punkte.indexOf(o), B3 = (q: P3, um = 0) => bild(q[0] - m[0], q[1] - m[1], q[2] - um); for (const q of [t.punkte[(i + 1) % t.punkte.length], t.punkte[(i + t.punkte.length - 1) % t.punkte.length]]) f.push({ punkte: [B3(o), B3(q), B3(q, 0.4), B3(o, 0.4)], art: 'schlagschatten' }); }
        }
        // Balkone am Giebel des Dachgeschosses, vor der Giebelwand.
        for (const dg of h.grundrisse.filter(x => x.dachraum)) for (const seite of ['vorn', 'ende', 'hinten', 'anfang'] as const) { const n = fassadeLage(h, seite).n; if (zu(n[0], n[1]) > 1e-9) vorFassade(dg.kurz, seite, f); }
        const zf = Math.max(z1, ...eigene.flatMap(x => x.t.punkte.map(q => q[2])));
        if (z1 >= (hoechst.get(h.name) ?? -Infinity)) { schattenJe.set(h.name, schattenBild(zf)); hoechst.set(h.name, Infinity); }
      } else f.push(...(h.grundrisse.some(x => x !== g && !x.dachraum && Math.abs(x.geschoss.von - g.geschoss.bis) < 0.02 && x.band.x1 - x.band.x0 > b.x1 - b.x0 - 0.02 && x.band.y1 - x.band.y0 > b.y1 - b.y0 - 0.02) ? [] : flachdach(D, z1, licht)), { punkte: D.map(q => bild(q[0], q[1], z1)), art: 'dach', deckt: 0, dach: { haus: hi, punkte: D.map((q): P3 => [q[0] + m[0], q[1] + m[1], z1 - vs]) } });
      // Je Haus eine Tiefe (Mitte des Hauses): sonst kommt ein schmaleres Attika vor die Geschosse darunter.
      const mi = W(h.koerper.laenge / 2, h.koerper.tiefe / 2);
      boxen.push({ tiefe: -zu(mi[0], mi[1]), z: z0, f });
    }
  }
  // Hinten (grosses e + n) zuerst, innerhalb gleicher Lage von unten nach oben.
  boxen.sort((a, b) => b.tiefe - a.tiefe || a.z - b.z);
  // Wege, Vorplätze, Zufahrt und Parkplätze liegen auf dem Gelände, wie im Lageplan (aussen.ts, garage.ts).
  const um = (r: Punkt[]) => r.map((q): Punkt => [q[0] - m[0], q[1] - m[1]]);
  const flach = (r: Punkt[], art: AxoFlaeche['art']): AxoFlaeche[] => (hang ? aufBoden(um(r)) : gemeinsam([[um(r)]], ausschnitt).map(v => v[0].map(q => bild(q[0], q[1], 0)))).map(punkte => ({ punkte, art }));
  // Ein Parkfeld liegt auf seiner Höhe, eben oder längs mit der Strasse (garage.ts), nicht über der Böschung daneben.
  const eben = (r: Punkt[]): AxoFlaeche[] => {
    const mf: Punkt = [r.reduce((s, q) => s + q[0], 0) / r.length, r.reduce((s, q) => s + q[1], 0) / r.length], w = hang && p.aussen?.park?.gelaende?.find(x => Math.hypot(x.mitte[0] - mf[0], x.mitte[1] - mf[1]) < 0.05);
    return w ? gemeinsam([[um(r)]], ausschnitt).map(v => ({ punkte: v[0].map(q => bild(q[0], q[1], stueckHoehe(w, [q[0] + m[0], q[1] + m[1]]) - kote0)), art: 'parkfeld' as const })) : flach(r, 'parkfeld');
  };
  const drin = (q: Punkt) => q[0] >= ax && q[0] <= bx && q[1] >= ay && q[1] <= by;
  const land = grundstueck ?? [], aufLand = (f: Flaeche) => (land.length ? f.flatMap(v => gemeinsam([v], land)) : f).map(v => v[0]);
  const belag: AxoFlaeche[] = [
    ...aufLand((p.aussen?.park?.zufahrt ?? []).map(z => [z])).flatMap(r => flach(r, 'weg')),
    ...(p.aussen?.eingaenge ?? []).flatMap(e => [...(e.weg ? band(e.weg, e.breite) : []), ...e.vorplatz]).flatMap(v => aufLand([v])).flatMap(r => flach(r, 'weg')),
    ...(p.aussen?.park?.felder ?? []).flatMap(eben),
    ...(p.aussen?.eingaenge ?? []).flatMap(e => (e.profil?.treppen ?? []).map((t): AxoFlaeche => {
      const pk = e.profil!.punkte.filter(q => q.s >= t.von - 1e-6 && q.s <= t.bis + 1e-6 && drin(q.p)), h = e.breite / 2;
      return { punkte: [], art: 'stufen', ringe: pk.map((q, i) => { const r = pk[Math.min(pk.length - 1, i + 1)], o = pk[Math.max(0, i - 1)], l = Math.hypot(r.p[0] - o.p[0], r.p[1] - o.p[1]) || 1, nx = (-(r.p[1] - o.p[1]) / l) * h, ny = ((r.p[0] - o.p[0]) / l) * h; return [1, -1].map(s => bild(q.p[0] - m[0] + s * nx, q.p[1] - m[1] + s * ny, q.z - kote0)); }) };
    })),
  ];
  const grund: AxoFlaeche[] = hang ? amHang() : (grundstueck ?? []).map(v => ({ punkte: v[0].map(q => bild(q[0] - m[0], q[1] - m[1], 0)), art: 'grundstueck' as const }));
  const flaechen = [...grund, ...belag, ...rampenBild(), ...mauernBild(), ...schattenJe.values(), ...boxen.flatMap(b => b.f)];
  const alle = flaechen.flatMap(f => (f.ringe ? f.ringe.flat() : f.punkte));
  const xs = alle.map(q => q[0]), ys = alle.map(q => q[1]);
  return { flaechen, rahmen: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], blick };

  /**
   * Die Rampe der Tiefgarage als Einschnitt im Boden, aus demselben Körper wie in den Schnitten: durch die Öffnung sieht man die Fahrbahn,
   * das Tor und die Mauern, die zum Betrachter schauen; um die Tiefe das Geländer.
   */
  function rampenBild(): AxoFlaeche[] {
    const r = k0.garage?.rampe, g = r ? garageTeile(k0, gel) : null, e = g?.einschnitt;
    if (!r || !e) return [];
    const [kl, fl, fr, kr] = um(e), l = Math.hypot(fl[0] - kl[0], fl[1] - kl[1]), aufKante = (A: Punkt, B: Punkt, s: number): Punkt => [A[0] + ((B[0] - A[0]) * s) / l, A[1] + ((B[1] - A[1]) * s) / l];
    const n = Math.ceil(l / 0.5), ss = Array.from({ length: n + 1 }, (_, i) => (l * i) / n), z = (s: number) => fahrbahnHoehe(r, s) - kote0, O = (q: Punkt) => bild(q[0], q[1], Math.max(zB(q), z(0) - 9));
    const links = ss.map(s => aufKante(kl, fl, s)), rechts = ss.map(s => aufKante(kr, fr, s)), offen = [...links, ...[...rechts].reverse()].map(O);
    const aus: AxoFlaeche[] = [], drin = (pk: Punkt[], art: AxoFlaeche['art']) => { for (const v of gemeinsam([[pk]], [[offen]])) aus.push({ punkte: v[0], art }); };
    aus.push({ punkte: offen, art: 'rampe' });
    drin([...links.map((q, i) => bild(q[0], q[1], z(ss[i]))), ...rechts.map((q, i) => bild(q[0], q[1], z(ss[i]))).reverse()], 'rampe');
    // Eine Mauer sieht man, wenn ihre Innenseite zum Betrachter schaut.
    const quer: Punkt = [(kr[0] - kl[0]) / r.breite, (kr[1] - kl[1]) / r.breite];
    for (const [kante, s] of [[links, 1], [rechts, -1]] as const) if (s * zu(quer[0], quer[1]) > 1e-6) drin([...kante.map(O), ...kante.map((q, i) => bild(q[0], q[1], z(ss[i]))).reverse()], 'rampeMauer');
    if (zu(kl[0] - fl[0], kl[1] - fl[1]) > 1e-6) {
      drin([O(fl), O(fr), bild(fr[0], fr[1], z(l)), bild(fl[0], fl[1], z(l))], 'rampeMauer');
      drin([bild(fl[0], fl[1], z(l)), bild(fr[0], fr[1], z(l)), bild(fr[0], fr[1], z(l) + r.tor.licht), bild(fl[0], fl[1], z(l) + r.tor.licht)], 'rampeTor');
    }
    const ab = ss.findIndex((s, i) => zB(links[i]) - z(s) > GARAGE_BAU.gelaenderAb), H = GARAGE_BAU.gelaender, tafel = (q: Punkt[]): AxoFlaeche => ({ punkte: [...q.map(x => bild(x[0], x[1], zB(x))), ...[...q].reverse().map(x => bild(x[0], x[1], zB(x) + H))], art: 'gelaender' });
    if (ab >= 0) aus.push(tafel(links.slice(ab)), tafel(rechts.slice(ab)), tafel([fl, fr]));
    return aus.filter(f => f.punkte.length > 2);
  }

  /** Stützmauern (stuetzmauer.ts), so weit sie im Ausschnitt liegen: die Krone, 0.25 m breit, und die Wand, wo der tiefere Boden zum Betrachter liegt. */
  function mauernBild(): AxoFlaeche[] {
    return !hang ? [] : mauernVon(k0).flatMap(w => w.punkte.slice(1).flatMap((b, i): AxoFlaeche[] => {
      const a = w.punkte[i], l = Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1]);
      if (l < 1e-6 || !drin(a.p) || !drin(b.p)) return [];
      // Links der Linie liegt der tiefere Boden.
      const n: Punkt = [-(b.p[1] - a.p[1]) / l, (b.p[0] - a.p[0]) / l], P = (q: Punkt, quer: number, z: number) => bild(q[0] - m[0] + n[0] * quer, q[1] - m[1] + n[1] * quer, z - kote0), d = MAUER.dick / 2;
      return [...(zu(n[0], n[1]) > 1e-6 ? [{ punkte: [P(a.p, d, a.u), P(b.p, d, b.u), P(b.p, d, b.o), P(a.p, d, a.o)], art: 'stuetzmauer' as const }] : []), { punkte: [P(a.p, d, a.o), P(b.p, d, b.o), P(b.p, -d, b.o), P(a.p, -d, a.o)], art: 'mauerKrone' as const }];
    }));
  }

  /** Das Gelände um die Häuser: Schnittflächen der Scholle, Oberfläche, Grundstück, Höhenlinien und Hauszugänge. */
  function amHang(): AxoFlaeche[] {
    const [[oben]] = ausschnitt, B = (q: Punkt, um = 0) => bild(q[0], q[1], zB(q) - um);
    const schnitt = (A: Punkt, C: Punkt, art: AxoFlaeche['art']): AxoFlaeche => { const q = [...entlang(A, C), C]; return { punkte: [...q.map(x => B(x)), ...[...q].reverse().map(x => B(x, GELAENDE_BILD.dicke))], art }; };
    // Die Schnittflächen, die zum Betrachter schauen: über Eck zwei, aus Süden, Osten, Norden oder Westen eine.
    const out: AxoFlaeche[] = [...oben.flatMap((A, i) => { const C = oben[(i + 1) % 4], nx = C[1] - A[1], ny = A[0] - C[0]; return zu(nx, ny) > 1e-6 ? [schnitt(A, C, sonnig(nx, ny) ? 'gelaendeKanteSchatten' : 'gelaendeKante')] : []; }), { punkte: aufBoden(oben)[0], art: 'gelaende' }];
    for (const v of grundstueck ?? []) for (const punkte of aufBoden(v[0].map(q => [q[0] - m[0], q[1] - m[1]]))) out.push({ punkte, art: 'grundstueck' });
    // Höhenlinien auf ganzen Metern über Meer, ohne die Stücke, die dem Rand entlanglaufen.
    const raster = rasterVon(q => kote0 + boden(q), [ax, ay, bx, by], 1), lo = Math.min(...raster.z), hi = Math.max(...raster.z), linien: Punkt[][] = [];
    const amRand = (q: Punkt) => q[0] < ax + 1e-3 || q[1] < ay + 1e-3 || q[0] > bx - 1e-3 || q[1] > by - 1e-3;
    for (let L = Math.ceil(lo + 0.02); L < hi - 0.02; L++) for (const ring of stufenRinge(raster, L)) {
      const start = Math.max(0, ring.findIndex((q, i) => amRand(q) && amRand(ring[(i + ring.length - 1) % ring.length])));
      let zug: Punkt[] = [];
      for (let k = 0; k <= ring.length; k++) {
        const q = ring[(start + k) % ring.length], vor = zug[zug.length - 1];
        if (vor && amRand(vor) && amRand(q)) { if (zug.length > 1) linien.push(zug); zug = [q]; } else zug.push(q);
      }
      if (zug.length > 1) linien.push(zug);
    }
    if (linien.length) out.push({ punkte: [], ringe: linien.map(l => l.map(q => { const r: Punkt = [q[0] - m[0], q[1] - m[1]]; return B(r); })), art: 'hoehenlinie' });
    // Die Grenze einmal, so weit sie im Ausschnitt liegt.
    const drin = (q: Punkt) => q[0] >= ax - m[0] && q[0] <= bx - m[0] && q[1] >= ay - m[1] && q[1] <= by - m[1], zuege: Punkt[][] = [];
    for (const v of grundstueck ?? []) for (const [i, q] of v[0].entries()) {
      const r = v[0][(i + 1) % v[0].length], st = [...entlang([q[0] - m[0], q[1] - m[1]], [r[0] - m[0], r[1] - m[1]]), [r[0] - m[0], r[1] - m[1]] as Punkt].filter(drin);
      if (st.length > 1) zuege.push(st.map(x => B(x)));
    }
    if (zuege.length) out.push({ punkte: [], ringe: zuege, art: 'grenze' });
    // Hauszugänge, die in den Hang geschnitten sind: das Podest vor der Tür; seine Mauern stehen in `mauernBild`.
    for (const g of k0.graben ?? []) for (const { o, n } of g.zugaenge ?? []) {
      const P = (a: number, q: number): Punkt => [o[0] - m[0] + n[0] * a - n[1] * q, o[1] - m[1] + n[1] * a + n[0] * q], b = GRUBE.zugang / 2;
      if (zB(P(0.6, b + 0.1)) - (g.boden - kote0) < 0.1 && zB(P(0.6, -b - 0.1)) - (g.boden - kote0) < 0.1) continue;
      out.push({ punkte: [P(0, -b + 0.05), P(1.2, -b + 0.05), P(1.2, b - 0.05), P(0, b - 0.05)].map(x => B(x)), art: 'platz' });
    }
    return out;
  }
}

const WAND_ZUERST = (t: DachTeil) => (t.art === 'knie' ? 0 : t.art === 'giebel' ? 1 : 2);
/** Das Glas einer Lukarne liegt in ihrer Stirnwand: nach ihr malen (gleiche Tiefe; sonst deckte die Wand das Fenster). */
const GLAS = (t: DachTeil) => (t.art === 'einschnitt' ? -1 : t.art === 'einschnittGlas' ? 3 : t.in != null ? 2 : t.art === 'lukarneFenster' || t.art === 'dachFenster' || t.art === 'giebelFenster' || t.art === 'giebelLoggia' ? 1 : 0);
type Bild3 = (u: number, z: number, vor?: number) => Punkt;
/** Eine Platte vor der Fassade: die zwei Seiten, die Stirn, dann die Oberseite. */
function platte(f: AxoFlaeche[], D: Bild3, u0: number, u1: number, z0: number, z1: number, t: number, art: 'balkon' | 'platz') {
  for (const u of [u0, u1]) f.push({ punkte: [D(u, z0), D(u, z0, t), D(u, z1, t), D(u, z1)], art: art === 'balkon' ? 'balkonSchatten' : 'treppe' });
  f.push({ punkte: [D(u0, z0, t), D(u1, z0, t), D(u1, z1, t), D(u0, z1, t)], art: art === 'balkon' ? 'balkonSchatten' : 'treppe' }, { punkte: [D(u0, z1), D(u1, z1), D(u1, z1, t), D(u0, z1, t)], art });
}
/** Konvexe Hülle (Andrew), gegen den Uhrzeigersinn. */
function huelle(pk: Punkt[]): Punkt[] {
  const p = [...pk].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const kreuz = (o: Punkt, a: Punkt, b: Punkt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const u: Punkt[] = [], l: Punkt[] = [];
  for (const q of p) { while (l.length >= 2 && kreuz(l[l.length - 2], l[l.length - 1], q) <= 0) l.pop(); l.push(q); }
  for (const q of [...p].reverse()) { while (u.length >= 2 && kreuz(u[u.length - 2], u[u.length - 1], q) <= 0) u.pop(); u.push(q); }
  return [...l.slice(0, -1), ...u.slice(0, -1)];
}
