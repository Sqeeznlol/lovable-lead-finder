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
 * Nur zum Ansehen: die Masse stehen in den Plänen und im 3D-Modell.
 */
import { gemeinsam, type Flaeche, type Punkt } from '@/lib/architekt/geometrie';
import { rasterVon, stufenRinge } from '@/lib/architekt/gelaende-raster';
import { ansicht, fassadeLage } from './ansicht';
import { terrassenGelaender } from './aussenplatz';
import { eingaengeVon } from './eingang';
import { band } from './garage';
import { achsen, fugenVon } from './index';
import { gelaendeAmHaus, GRUBE, mitGelaende, type Gelaende } from './ort';
import { versatzVon } from './sprache';
import { dachmodell, type DachTeil } from './dach';
import type { Bauprojekt, Grundriss, Seite } from './typen';

/**
 * Von wo man schaut: aus einer der vier Ecken des Himmels, Vorgabe Südwesten. `blickWahl` nimmt die Richtung, aus der man am
 * meisten von Hauseingang, Lukarnen, Einschnitten und Loggien sieht (Abnahme 24. Dezember: der Eingang lag abgewandt, und
 * Lukarnen der Rückseite standen wie Hütten über dem First). Was auf einer abgewandten Dachseite steht, bleibt weg.
 */
export const BLICKE = [{ name: 'Südwesten', e: -1, n: -1 }, { name: 'Südosten', e: 1, n: -1 }, { name: 'Nordosten', e: 1, n: 1 }, { name: 'Nordwesten', e: -1, n: 1 }] as const;
export type Blick = (typeof BLICKE)[number];
export function blickWahl(p: Pick<Bauprojekt, 'haeuser'>): Blick {
  const wert = (b: Blick) => p.haeuser.reduce((s, h) => {
    const n = Object.fromEntries((['vorn', 'hinten', 'anfang', 'ende'] as Seite[]).map(x => [x, fassadeLage(h, x).n])) as Record<Seite, Punkt>, da = (x: Seite) => n[x][0] * b.e + n[x][1] * b.n > 0.1;
    const raeume = h.grundrisse.flatMap(g => g.wohnungen).flatMap(w => w.raeume);
    return s + 10 * eingaengeVon(h).filter(e => da(e.seite)).length + 2 * raeume.flatMap(r => r.fenster).filter(q => q.dach === 'lukarne' && q.seite !== 'loggia' && da(q.seite)).length
      + raeume.filter(r => r.art === 'loggia').reduce((t, r) => t + (r.einschnitt ? 2 : 0.5) * Number((r.offen ?? []).some(da)), 0) + 0.5 * h.grundrisse.flatMap(g => g.plaetze ?? []).filter(q => da(q.seite)).length;
  }, 0);
  return BLICKE.reduce((a, b) => (wert(b) > wert(a) + 1e-9 ? b : a), BLICKE[0] as Blick);
}
/** Sonne aus Süden, steil: Dachflächen und Wände, die nach Süden schauen, sind hell (Annahme fürs Bild). */
const hell = (n: readonly number[]) => -n[1] * 0.8 + n[2] * 0.6 + 0.15 * -n[0] > 0.35;
/** Gesims: 8 cm hoch an jedem Vollgeschoss ausser dem obersten (sprache.ts, wie die Ansicht). Haustür 1.00 × 2.30 m, Vordach 2.40 × 1.20 m. */
const STUFE_TIEF = 0.32, GESIMS = 0.08, TUER = { hoehe: 2.3 }, VORDACH = { tiefe: 1.2, unten: 2.55, dicke: 0.15 };

export interface AxoFlaeche { punkte: Punkt[]; /** Alle Umrisse, wo die Fläche Löcher hat oder aus mehreren Stücken besteht. */ ringe?: Punkt[][]; art: 'gelaende' | 'hoehenlinie' | 'zugangWand' | 'gelaendeKante' | 'gelaendeKanteSchatten' | 'sockel' | 'sockelSchatten' | 'treppe' | 'treppeOben' | 'grenze' | 'grundstueck' | 'schatten' | 'dach' | 'ziegel' | 'ziegelSchatten' | 'wand' | 'wandSchatten' | 'fenster' | 'loggia' | 'laibung' | 'gesims' | 'tuer' | 'vordach' | 'kamin' | 'blech' | 'blechSchatten' | 'einschnitt' | 'balkon' | 'balkonSchatten' | 'gelaender' | 'platz' | 'weg' | 'parkfeld' | 'rampe' | 'stufen' }
/** Rand des Geländes um die Häuser und Dicke der Scholle, Meter: das Haus gross im Bild (die Umgebung zeigt das Ortsmodell). */
export const GELAENDE_BILD = { rand: 5, dicke: 0.8 } as const;
/** Sonne für den Schatten: Höhe über dem Horizont (Annahme fürs Bild). */
export const SONNE_HOEHE = (35 * Math.PI) / 180;
const C = Math.cos(Math.PI / 6), S = Math.sin(Math.PI / 6);

export function axonometrie(p: Bauprojekt, wand = p.wand ?? 0.4, grundstueck?: Flaeche, gel?: Pick<Gelaende, 'neigung' | 'fall' | 'raster' | 'ebene'> | null, blick: Blick = blickWahl(p)): { flaechen: AxoFlaeche[]; rahmen: [number, number, number, number]; blick: Blick } {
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
  const hausEcken = [...p.haeuser.flatMap(h => h.koerper.geschosse[0].umriss), ...(p.aussen?.park?.felder ?? []).flat()], R = GELAENDE_BILD.rand;
  const [ax, ay, bx, by] = [Math.floor(Math.min(...hausEcken.map(q => q[0])) - R), Math.floor(Math.min(...hausEcken.map(q => q[1])) - R), Math.ceil(Math.max(...hausEcken.map(q => q[0])) + R), Math.ceil(Math.max(...hausEcken.map(q => q[1])) + R)];
  const ausschnitt: Flaeche = [[[[ax - m[0], ay - m[1]], [bx - m[0], ay - m[1]], [bx - m[0], by - m[1]], [ax - m[0], by - m[1]]]]];
  /** Eine Fläche auf dem Gelände, am Rand des Ausschnitts abgeschnitten. */
  const aufBoden = (ring: Punkt[]): Punkt[][] => gemeinsam([[ring]], ausschnitt).flatMap(v => v.map(r => r.flatMap((q, i) => entlang(q, r[(i + 1) % r.length])).map(q => bild(q[0], q[1], zB(q)))));
  const modell = dachmodell(p, wand, versatz);
  for (const [hi, h] of p.haeuser.entries()) {
    const { inLandesnetz } = achsen(h.koerper), vs = versatz[hi];
    // Wo ein anderes Haus der Figur ganz anliegt (Brandmauer), ist die Fassade innen: nicht zeichnen.
    const fugen = fugenVon(h.koerper, p.haeuser.filter(x => x !== h).map(x => x.koerper));
    const innenSeite = (s: Seite) => { const L = s === 'vorn' || s === 'hinten' ? h.koerper.laenge : h.koerper.tiefe; return fugen.filter(f => f.seite === s).reduce((t, f) => t + f.bis - f.von, 0) >= 0.95 * L; };
    const W = (x: number, y: number): Punkt => { const q = inLandesnetz([x, y]); return [q[0] - m[0], q[1] - m[1]]; };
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
        const r = p.rechteck, e = ([[r.x0, r.y0], [r.x1, r.y0], [r.x1, r.y1], [r.x0, r.y1]] as Punkt[]).map(q => W(q[0], q[1]));
        const g3 = terrassenGelaender(p).map(([a, c]) => [W(...a), W(...c)]).map(([a, c]): AxoFlaeche => ({ punkte: [bild(a[0], a[1], z0), bild(c[0], c[1], z0), bild(c[0], c[1], z0 + 1), bild(a[0], a[1], z0 + 1)], art: 'gelaender' }));
        f.push({ punkte: e.map(q => bild(q[0], q[1], z0)), art: 'platz' });
        // Schaut die Terrasse zum Betrachter, steht ihr Geländer vor den Wänden des Attikas.
        const nT = fassadeLage(h, p.seite).n; if (zu(nT[0], nT[1]) > 0) davor.push(...g3); else f.push(...g3);
      }
      const raeume = [...g.kerne.map(c => c.treppenhaus), ...g.wohnungen.flatMap(w => w.raeume)];
      for (const [seite, a, c] of ecken) {
        const A = W(a[0], a[1]), B = W(c[0], c[1]);
        // Sichtbar ist eine Fassade, deren Normale nach Südwesten zeigt (zum Betrachter: e + n nimmt ab).
        // Der Ring läuft im Landesnetz im Uhrzeigersinn (ex × ey = −1): aussen liegt links der Kante.
        const nx = -(B[1] - A[1]), ny = B[0] - A[0];
        if (zu(nx, ny) <= 1e-9 || innenSeite(seite)) continue;
        const istEG = g.geschoss.name === 'Erdgeschoss';
        // Am Hang steht das Erdgeschoss bergseitig auf der Stufe; talseitig reicht der Sockel (die Wand des Kellers) hinunter.
        const bildSeite = ansicht(h, seite, wand, hang, vs), an = hang && istEG ? bildSeite : null;
        const lage = fassadeLage(h, seite);
        const D3 = (u: number, z: number, vor = 0) => bild(lage.o[0] + u * lage.d[0] + vor * lage.n[0] - m[0], lage.o[1] + u * lage.d[1] + vor * lage.n[1] - m[1], z);
        const unten = an ? fuss(A, B) : ([[A, z0], [B, z0]] as [Punkt, number][]);
        const P3 = ([q, z]: [Punkt, number]) => bild(q[0], q[1], z);
        f.push({ punkte: [...unten.map(([q, z]) => P3([q, Math.max(z, z0)])), bild(B[0], B[1], z1), bild(A[0], A[1], z1)], art: sonnig(nx, ny) ? 'wand' : 'wandSchatten' });
        if (an) {
          const zs = h.koerper.gelaendeSpanne && h.grundrisse.some(x => x.geschoss.nurNebenraeume) ? an.sockel[2][1] : z0 + 0.3;
          // Die Kellerwand zuerst voll im Ton der Fassade, darauf der Sockel als Schleier.
          const kw = [...unten.map(P3), ...[...unten].reverse().map(([q, z]) => P3([q, Math.max(z, zs)]))];
          if (unten.some(([, z]) => z < zs - 0.01)) f.push({ punkte: kw, art: sonnig(nx, ny) ? 'wand' : 'wandSchatten' }, { punkte: kw, art: sonnig(nx, ny) ? 'sockel' : 'sockelSchatten' });
          const tief = (u: number, vor = 0) => zB([lage.o[0] + u * lage.d[0] + vor * lage.n[0] - m[0], lage.o[1] + u * lage.d[1] + vor * lage.n[1] - m[1]]);
          for (const k of [...(an.kellerfenster ?? []), ...an.fenster.filter(x => x.treppe && x.z1 <= z0 + 0.01)]) {
            if (k.z0 < Math.max(tief(k.u0), tief(k.u1)) + 0.05) continue;
            f.push({ punkte: [D3(k.u0, k.z0), D3(k.u1, k.z0), D3(k.u1, k.z1), D3(k.u0, k.z1)], art: 'fenster' });
          }
          // Aussentreppe: der Block vor der Tür bis auf die Stufe, so tief wie das Vordach.
          for (const t of an.treppen ?? []) {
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
        const auf = (x: number, y: number): Punkt => seite === 'hinten' ? [x, y0] : seite === 'vorn' ? [x, y1] : seite === 'anfang' ? [x0, y] : [x1, y];
        // Gesims an der Oberkante jedes Vollgeschosses ausser dem obersten (wie die Ansicht).
        if (h.gestalt?.gesims && g.geschoss.art === 'voll' && z1 < oberstes - 0.01) f.push({ punkte: [bild(A[0], A[1], z1 - GESIMS / 2), bild(B[0], B[1], z1 - GESIMS / 2), bild(B[0], B[1], z1 + GESIMS / 2), bild(A[0], A[1], z1 + GESIMS / 2)], art: 'gesims' });
        // Haustür und Vordach, wo Grundriss und Ansicht sie zeichnen (eingang.ts).
        if (g.geschoss.name === 'Erdgeschoss') for (const t of bildSeite.eingaenge) {
          f.push({ punkte: [D3(t.u0, z0), D3(t.u1, z0), D3(t.u1, z0 + TUER.hoehe), D3(t.u0, z0 + TUER.hoehe)], art: 'tuer' });
          const { u0, u1 } = t.vordach, za = z0 + VORDACH.unten, zb = za + VORDACH.dicke, vt = VORDACH.tiefe;
          f.push({ punkte: [D3(u0, za, vt), D3(u1, za, vt), D3(u1, zb, vt), D3(u0, zb, vt)], art: 'vordach' });
          for (const u of [u0, u1]) f.push({ punkte: [D3(u, za), D3(u, za, vt), D3(u, zb, vt), D3(u, zb)], art: 'vordach' });
          f.push({ punkte: [D3(u0, zb), D3(u1, zb), D3(u1, zb, vt), D3(u0, zb, vt)], art: 'dach' });
        }
        // Treppenhausfenster am Podest, wie in der Ansicht (keines über der Haustür; vorher lag eines im Vordach).
        for (const k of bildSeite.fenster.filter(x => x.treppe && x.z0 >= z0 - 0.01 && x.z1 <= z1 + 0.01)) f.push({ punkte: [D3(k.u0, k.z0), D3(k.u1, k.z0), D3(k.u1, k.z1), D3(k.u0, k.z1)], art: 'fenster' });
        // Dieselben Fenster wie in der Ansicht: raumhoch bis zum Boden, über dem Gelände. Das Attika liegt zurück.
        const zurueck = seite === 'vorn' ? y1 - h.koerper.tiefe : seite === 'hinten' ? -y0 : seite === 'ende' ? x1 - h.koerper.laenge : -x0;
        for (const k of bildSeite.fenster.filter(x => !x.treppe && x.z0 >= z0 - 0.01 && x.z1 <= z1 + 0.01)) {
          // Hinter dem Geländer der Dachterrasse blendet die Ansicht das Glas aus; hier steht es bis zum Boden.
          const zb = k.raumhoch ? Math.min(k.z0, zurueck < -0.5 ? z0 : k.z0) : k.z0;
          f.push({ punkte: [D3(k.u0, zb, zurueck), D3(k.u1, zb, zurueck), D3(k.u1, k.z1, zurueck), D3(k.u0, k.z1, zurueck)], art: 'fenster' });
          if (k.mitGelaender) f.push({ punkte: [D3(k.u0, k.z0, zurueck), D3(k.u1, k.z0, zurueck), D3(k.u1, k.z0 + 1, zurueck), D3(k.u0, k.z0 + 1, zurueck)], art: 'gelaender' });
        }
        for (const r of raeume.filter(r => r.art === 'loggia' && r.offen?.includes(seite))) {
          // Eingeschnitten: Öffnung dunkel, dahinter der Boden der Loggia (hell) und die Rückwand in ihrer Tiefe.
          const t = r.teile[0];
          const laengs = seite === 'vorn' || seite === 'hinten';
          const [pa, pb] = laengs ? [auf(t.x0, 0), auf(t.x1, 0)] : [auf(0, t.y0), auf(0, t.y1)];
          const tief = laengs ? t.y1 - t.y0 : t.x1 - t.x0;
          const n: Punkt = seite === 'hinten' ? [0, tief] : seite === 'vorn' ? [0, -tief] : seite === 'anfang' ? [tief, 0] : [-tief, 0];
          const P = W(...pa), Q = W(...pb), Pi = W(pa[0] + n[0], pa[1] + n[1]), Qi = W(pb[0] + n[0], pb[1] + n[1]);
          const zb = z0;
          f.push({ punkte: [bild(P[0], P[1], zb), bild(Q[0], Q[1], zb), bild(Q[0], Q[1], z1 - 0.3), bild(P[0], P[1], z1 - 0.3)], art: 'loggia' });
          // Boden und Seitenwand sieht man nur durch die Öffnung: ungeschnitten standen sie wie Platten vor der Fassade (24. Dezember).
          const loch = f[f.length - 1].punkte, drin = (pk: Punkt[], art: AxoFlaeche['art']) => { for (const v of gemeinsam([[pk]], [[loch]])) f.push({ punkte: v[0], art }); };
          drin([bild(P[0], P[1], zb), bild(Q[0], Q[1], zb), bild(Qi[0], Qi[1], zb), bild(Pi[0], Pi[1], zb)], 'platz');
          for (const [A2, B2] of [[P, Pi], [Q, Qi]]) if (zu(A2 === P ? Q[0] - P[0] : P[0] - Q[0], A2 === P ? Q[1] - P[1] : P[1] - Q[1]) > 0) drin([bild(A2[0], A2[1], zb), bild(B2[0], B2[1], zb), bild(B2[0], B2[1], z1 - 0.3), bild(A2[0], A2[1], z1 - 0.3)], 'laibung');
          f.push({ punkte: [bild(P[0], P[1], zb), bild(Q[0], Q[1], zb), bild(Q[0], Q[1], zb + 1), bild(P[0], P[1], zb + 1)], art: 'gelaender' });
        }
        for (const k of bildSeite.sitzplaetze ?? []) if (Math.abs(k.z1 - z0) < 0.01) platte(f, D3, k.u0, k.u1, Math.min(z0 - 0.12, ...(hang ? [k.u0, k.u1].flatMap(u => [0, 2].map(vor => zB([lage.o[0] + u * lage.d[0] + vor * lage.n[0] - m[0], lage.o[1] + u * lage.d[1] + vor * lage.n[1] - m[1]]))) : [z0])), z0, 2, 'platz');
        for (const k of bildSeite.balkone ?? []) if (!k.profil && Math.abs(k.z1 - z0) < 0.01) balkonBild(f, D3, k, tiefeVon(g, seite));
      }
      // Treppenhausaufbau über dem Rücksprung (wie die Ansicht): vor dem Attika, wo die Rückseite zum Betrachter schaut, sonst dahinter.
      for (const q of g.aufbauten ?? []) {
        const e = ([[q.x0, q.y0], [q.x1, q.y0], [q.x1, q.y1], [q.x0, q.y1]] as Punkt[]).map(p => W(...p)), teil: AxoFlaeche[] = [];
        for (const i of [0, 1, 3]) {
          const A = e[i], B = e[(i + 1) % 4], nx = -(B[1] - A[1]), ny = B[0] - A[0];
          if (zu(nx, ny) > 1e-9) teil.push({ punkte: [bild(A[0], A[1], z0), bild(B[0], B[1], z0), bild(B[0], B[1], z1), bild(A[0], A[1], z1)], art: sonnig(nx, ny) ? 'wand' : 'wandSchatten' });
        }
        teil.push({ punkte: e.map(p => bild(p[0], p[1], z1)), art: 'dach' });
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
        const eigene = modell.teile.map((t, i) => ({ t, i })).filter(x => x.t.haus === hi);
        const sicht = (t: DachTeil) => t.normale[0] * ZUM_BETRACHTER[0] + t.normale[1] * ZUM_BETRACHTER[1] + t.normale[2] * ZUM_BETRACHTER[2] > 1e-6;
        const tief = (t: DachTeil) => t.punkte.reduce((u, q) => u - zu(q[0] - m[0], q[1] - m[1]) - q[2], 0) / t.punkte.length;
        // Der Kniestock zuerst: das Dach steht 0.40 m vor und deckt seine Oberkante.
        const flaechen = eigene.filter(x => x.t.auf == null && x.t.art !== 'kamin').sort((a, b) => Number(b.t.art === 'knie') - Number(a.t.art === 'knie') || tief(b.t) - tief(a.t));
        const reihe = [...flaechen.flatMap(x => [x, ...eigene.filter(y => y.t.auf === x.i).sort((a, b) => GLAS(a.t) - GLAS(b.t) || tief(b.t) - tief(a.t))]), ...eigene.filter(y => y.t.auf != null && !flaechen.some(x => x.i === y.t.auf)), ...eigene.filter(y => y.t.art === 'kamin').sort((a, b) => tief(b.t) - tief(a.t))];
        for (const { t } of reihe) {
          if (!sicht(t)) continue;
          // Aufbauten der abgewandten Dachseite ragten über den First: sie bleiben weg.
          const traeger = t.auf != null ? modell.teile[t.auf] : null;
          if (traeger?.art === 'ziegel' && zu(traeger.normale[0], traeger.normale[1]) <= 0) continue;
          if (t.in != null) {
            const loch = [modell.teile[t.in].punkte.map(q => bild(q[0] - m[0], q[1] - m[1], q[2]))];
            for (const v of gemeinsam([[t.punkte.map(q => bild(q[0] - m[0], q[1] - m[1], q[2]))]], [loch])) f.push({ punkte: v[0], art: t.art === 'einschnittGlas' ? 'fenster' : t.art === 'einschnittBoden' ? 'platz' : 'laibung' });
            continue;
          }
          const art: AxoFlaeche['art'] = t.art === 'einschnitt' ? 'einschnitt' : t.art === 'aufbau' || t.art === 'aufbauDach' ? (hell(t.normale) ? 'blech' : 'blechSchatten') : t.art === 'lukarneDach' || t.art === 'lukarneWand' ? (hell(t.normale) ? 'blech' : 'blechSchatten') : t.art === 'ziegel' ? (hell(t.normale) ? 'ziegel' : 'ziegelSchatten') : t.art === 'giebel' || t.art === 'knie' ? (hell(t.normale) ? 'wand' : 'wandSchatten') : t.art === 'lukarneFenster' || t.art === 'giebelLoggia' ? 'loggia' : t.art === 'giebelFenster' || t.art === 'dachFenster' ? 'fenster' : 'kamin';
          f.push({ punkte: t.punkte.map(q => bild(q[0] - m[0], q[1] - m[1], q[2])), art });
        }
        // Balkone am Giebel des Dachgeschosses, vor der Giebelwand.
        for (const dg of h.grundrisse.filter(x => x.dachraum)) for (const seite of ['vorn', 'ende', 'hinten', 'anfang'] as const) {
          const lage = fassadeLage(h, seite), D3 = (u: number, z: number, vor = 0) => bild(lage.o[0] + u * lage.d[0] + vor * lage.n[0] - m[0], lage.o[1] + u * lage.d[1] + vor * lage.n[1] - m[1], z);
          if (zu(lage.n[0], lage.n[1]) <= 1e-9) continue;
          for (const k of ansicht(h, seite, wand, hang, vs).balkone ?? []) if (!k.profil && Math.abs(k.z1 - dg.geschoss.von - vs) < 0.01) balkonBild(f, D3, k, tiefeVon(dg, seite));
        }
        const zf = Math.max(z1, ...eigene.flatMap(x => x.t.punkte.map(q => q[2])));
        if (z1 >= (hoechst.get(h.name) ?? -Infinity)) { schattenJe.set(h.name, schattenBild(zf)); hoechst.set(h.name, Infinity); }
      } else f.push({ punkte: D.map(q => bild(q[0], q[1], z1)), art: 'dach' });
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
  // Ein Parkfeld liegt eben auf seiner Höhe (garage.ts), nicht über der Böschung daneben.
  const eben = (r: Punkt[]): AxoFlaeche[] => {
    const mf: Punkt = [r.reduce((s, q) => s + q[0], 0) / r.length, r.reduce((s, q) => s + q[1], 0) / r.length], w = hang && p.aussen?.park?.gelaende?.find(x => Math.hypot(x.mitte[0] - mf[0], x.mitte[1] - mf[1]) < 0.05);
    return w ? gemeinsam([[um(r)]], ausschnitt).map(v => ({ punkte: v[0].map(q => bild(q[0], q[1], w.za - kote0)), art: 'parkfeld' as const })) : flach(r, 'parkfeld');
  };
  const drin = (q: Punkt) => q[0] >= ax && q[0] <= bx && q[1] >= ay && q[1] <= by;
  const land = grundstueck ?? [], aufLand = (f: Flaeche) => (land.length ? f.flatMap(v => gemeinsam([v], land)) : f).map(v => v[0]);
  const belag: AxoFlaeche[] = [
    ...aufLand((p.aussen?.park?.zufahrt ?? []).map(z => [z])).flatMap(r => flach(r, 'weg')),
    ...(p.aussen?.eingaenge ?? []).flatMap(e => [...(e.weg ? band(e.weg, e.breite) : []), ...e.vorplatz]).flatMap(v => aufLand([v])).flatMap(r => flach(r, 'weg')),
    ...(p.aussen?.park?.rampe.ring && p.aussen.park.unterirdisch ? flach(p.aussen.park.rampe.ring, 'rampe') : []),
    ...(p.aussen?.park?.felder ?? []).flatMap(eben),
    ...(p.aussen?.eingaenge ?? []).flatMap(e => (e.profil?.treppen ?? []).map((t): AxoFlaeche => {
      const pk = e.profil!.punkte.filter(q => q.s >= t.von - 1e-6 && q.s <= t.bis + 1e-6 && drin(q.p)), h = e.breite / 2;
      return { punkte: [], art: 'stufen', ringe: pk.map((q, i) => { const r = pk[Math.min(pk.length - 1, i + 1)], o = pk[Math.max(0, i - 1)], l = Math.hypot(r.p[0] - o.p[0], r.p[1] - o.p[1]) || 1, nx = (-(r.p[1] - o.p[1]) / l) * h, ny = ((r.p[0] - o.p[0]) / l) * h; return [1, -1].map(s => bild(q.p[0] - m[0] + s * nx, q.p[1] - m[1] + s * ny, q.z - kote0)); }) };
    })),
  ];
  const grund: AxoFlaeche[] = hang ? amHang() : (grundstueck ?? []).map(v => ({ punkte: v[0].map(q => bild(q[0] - m[0], q[1] - m[1], 0)), art: 'grundstueck' as const }));
  const flaechen = [...grund, ...belag, ...schattenJe.values(), ...boxen.flatMap(b => b.f)];
  const alle = flaechen.flatMap(f => (f.ringe ? f.ringe.flat() : f.punkte));
  const xs = alle.map(q => q[0]), ys = alle.map(q => q[1]);
  return { flaechen, rahmen: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], blick };

  /** Das Gelände um die Häuser: Schnittflächen der Scholle, Oberfläche, Grundstück, Höhenlinien und Hauszugänge. */
  function amHang(): AxoFlaeche[] {
    const [[oben]] = ausschnitt, ecke = blick.e < 0 ? (blick.n < 0 ? 0 : 3) : blick.n < 0 ? 1 : 2, sw = oben[ecke], so = oben[(ecke + 1) % 4], nw = oben[(ecke + 3) % 4], B = (q: Punkt, um = 0) => bild(q[0], q[1], zB(q) - um);
    const schnitt = (A: Punkt, C: Punkt, art: AxoFlaeche['art']): AxoFlaeche => { const q = [...entlang(A, C), C]; return { punkte: [...q.map(x => B(x)), ...[...q].reverse().map(x => B(x, GELAENDE_BILD.dicke))], art }; };
    const out: AxoFlaeche[] = [schnitt(nw, sw, 'gelaendeKanteSchatten'), schnitt(sw, so, 'gelaendeKante'), { punkte: aufBoden(oben)[0], art: 'gelaende' }];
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
    // Hauszugänge, die in den Hang geschnitten sind: das Podest vor der Tür und die Mauer, die zum Betrachter schaut.
    for (const g of k0.graben ?? []) for (const { o, n } of g.zugaenge ?? []) {
      const P = (a: number, q: number): Punkt => [o[0] - m[0] + n[0] * a - n[1] * q, o[1] - m[1] + n[1] * a + n[0] * q], b = GRUBE.zugang / 2;
      if (zB(P(0.6, b + 0.1)) - (g.boden - kote0) < 0.1 && zB(P(0.6, -b - 0.1)) - (g.boden - kote0) < 0.1) continue;
      const as = Array.from({ length: 9 }, (_, i) => i * 0.5);
      for (const s of [-1, 1]) {
        // Die Mauer auf der Seite s schaut nach −s quer zum Weg.
        if (s * zu(n[1], -n[0]) <= 0) continue;
        const kante = as.map(a => ({ u: P(a, s * (b - 0.05)), o: P(a, s * (b + 0.05)) }));
        out.push({ punkte: [...kante.map(x => B(x.u)), ...[...kante].reverse().map(x => bild(x.u[0], x.u[1], Math.max(zB(x.o), zB(x.u))))], art: 'zugangWand' });
      }
      out.push({ punkte: [P(0, -b + 0.05), P(1.2, -b + 0.05), P(1.2, b - 0.05), P(0, b - 0.05)].map(x => B(x)), art: 'platz' });
    }
    return out;
  }
}

/** Das Glas einer Lukarne liegt in ihrer Stirnwand: nach ihr malen (gleiche Tiefe; sonst deckte die Wand das Fenster). */
const GLAS = (t: DachTeil) => (t.art === 'einschnitt' ? -1 : t.art === 'einschnittGlas' ? 3 : t.in != null ? 2 : t.art === 'lukarneFenster' || t.art === 'dachFenster' || t.art === 'giebelFenster' || t.art === 'giebelLoggia' ? 1 : 0);
type Bild3 = (u: number, z: number, vor?: number) => Punkt;
/** Ausladung der Balkone eines Geschosses an einer Fassade, Meter. */
const tiefeVon = (g: Grundriss, s: Seite) => { const r = (g.plaetze ?? []).find(p => p.art === 'balkon' && p.seite === s)?.rechteck; return !r ? 0 : s === 'vorn' || s === 'hinten' ? r.y1 - r.y0 : r.x1 - r.x0; };
/** Eine Platte vor der Fassade: die zwei Seiten, die Stirn, dann die Oberseite. */
function platte(f: AxoFlaeche[], D: Bild3, u0: number, u1: number, z0: number, z1: number, t: number, art: 'balkon' | 'platz') {
  for (const u of [u0, u1]) f.push({ punkte: [D(u, z0), D(u, z0, t), D(u, z1, t), D(u, z1)], art: art === 'balkon' ? 'balkonSchatten' : 'treppe' });
  f.push({ punkte: [D(u0, z0, t), D(u1, z0, t), D(u1, z1, t), D(u0, z1, t)], art: art === 'balkon' ? 'balkonSchatten' : 'treppe' }, { punkte: [D(u0, z1), D(u1, z1), D(u1, z1, t), D(u0, z1, t)], art });
}
function balkonBild(f: AxoFlaeche[], D: Bild3, k: { u0: number; u1: number; z0: number; z1: number; gelaender: number }, t: number) {
  platte(f, D, k.u0, k.u1, k.z0, k.z1, t, 'balkon');
  for (const u of [k.u0, k.u1]) f.push({ punkte: [D(u, k.z1), D(u, k.z1, t), D(u, k.gelaender, t), D(u, k.gelaender)], art: 'gelaender' });
  f.push({ punkte: [D(k.u0, k.z1, t), D(k.u1, k.z1, t), D(k.u1, k.gelaender, t), D(k.u0, k.gelaender, t)], art: 'gelaender' });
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
