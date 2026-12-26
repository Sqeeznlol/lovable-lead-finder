/**
 * Parkierung und Keller: Abstellplätze oberirdisch, wo sie Platz haben, sonst eine Tiefgarage unter dem Hof mit
 * geprüfter Rampe; Abstellräume im gezeichneten Keller. Geht beides nicht, bleibt es offen, mit Zahl (Abnahme
 * 24. Dezember: «0 von 6 Parkplätzen gelöst», «37 m² Abstellräume im Untergeschoss», und kein Schnitt zeigte eines).
 *
 *   - Abstellraum je Wohnung 8 m², bis zwei Zimmer 5 m² (BBV I § 39). Platz dafür: die Kellerräume, die der Grundriss des
 *     Untergeschosses zeichnet, davon 70 % (Annahme: der Rest sind Gänge); was bleibt, ist für Velos und Technik.
 *   - Zahl der Plätze: 1 je Wohnung und 10 % für Besuche (Annahme, bis die Parkplatzverordnung der Gemeinde gelesen ist);
 *     Lachen 1.5 je Wohnung (Art. 34 Abs. 1 lit. a PBR).
 *   - Felder 2.50 × 5.00 m an einer Fahrgasse von 6.50 m (VSS 40 291 Tab. 4), Rampe höchstens 15 % (Ziff. 20.5).
 *   - Oberirdisch erst quer an der Strasse, höchstens über die halbe Strassenfront (Annahme: Vorgarten und Zugang
 *     bleiben), dann ein Parkhof mit Fahrgasse und Zufahrt. Ab acht verlangten Plätzen kommt die Tiefgarage zuerst. Nie auf Häusern (1.50 m Abstand, Annahme), Gärten,
 *     Vorplätzen und Wegen, und nie auf der verlangten Spielfläche.
 *   - Felder und Höfe sind eben: dafür wird bis 1.00 m abgegraben oder aufgeschüttet (Annahme wie die Zufahrt, weg.ts). Braucht
 *     ein Feld mehr, zählt es nicht. An der Strasse liegt es auf deren Höhe.
 *   - Reicht es so nicht: ein zweiter Durchgang mit Feldern bis zu zwei Dritteln der Front, und Gärten geben ausserhalb des
 *     Sitzplatzes Boden ab (aussen.ts). Ab acht Plätzen eine Tiefgarage unter Hof und Häusern: sie weicht nur Treppenhäusern
 *     und dem Keller aus, der für die Abstellräume nötig ist; die Rampe liegt ausserhalb und beginnt an der Strasse.
 *   - Zufahrt 3.50 m breit, eine Spur, höchstens 35 m lang (Annahmen: Autos bleiben an der Strasse, der Freiraum gehört
 *     den Wohnungen; in Lachen führte sie sonst zwischen den Häusern bis ans Ufer). Sie liegt ganz auf dem Grundstück und durch kein Haus.
 *   - Die Tiefgarage liegt unter dem Hof: 1.00 m von der Grenze, ohne die Häuser (Annahme: wie nahe unterirdische Bauten
 *     an die Grenze dürfen, ist nicht gelesen). Ihre Rampe liegt in der Garage und nimmt einer Reihe die Länge weg; sie
 *     beginnt auf dem neuen Gelände, und die Zufahrt von der Strasse dorthin wird gesucht.
 */
import { flaecheMass, gemeinsam, groesstesRechteck, nachInnen, ohne, type Flaeche, type Punkt } from '@/lib/architekt/geometrie';
import type { Variante, Wegstueck } from '@/lib/architekt/typen';
import { gelaendeHoehe } from './ort';
import type { Haus, Rechteck, Tiefgarage, Wohnung } from './typen';
import { wegGelaende, wegprofil, ZUFAHRT, type Wegprofil } from './weg';

export const FELD = { breite: 2.5, laenge: 5.0, gasse: 6.5 };
/** Abstand der Tiefgarage zur Grenze, Meter (Annahme, bis die Bauordnung dazu gelesen ist). */
export const GRENZ = 1.0;
export const RAMPE = { hoehe: 3.0, neigung: 0.15, breite: 3.5 };
/** Zufahrt, Abstand der Felder zum Haus und Anteil der Strassenfront, den Parkfelder belegen dürfen (Annahmen). */
export const PARK = { zufahrt: 3.5, zufahrtHoechstens: 35, zumHaus: 1.5, front: 0.5, frontMehr: 2 / 3 };

/** Ab so vielen verlangten Plätzen lohnt eine Tiefgarage (Annahme); darunter ein kleiner Hof. */
export const TG_AB = 8;

/** Wie viele Felder ein Rechteck von `laenge` × `tiefe` fasst: doppelte Reihen an einer Gasse, wo es reicht. */
export function felder(laenge: number, tiefe: number, abzug = 0): { plaetze: number; reihen: number } {
  const doppel = 2 * FELD.laenge + FELD.gasse, einfach = FELD.laenge + FELD.gasse;
  const d = Math.floor(tiefe / doppel), rest = tiefe - d * doppel;
  const reihen = 2 * d + (rest >= einfach ? 1 : 0);
  const jeReihe = Math.floor(laenge / FELD.breite);
  return { plaetze: Math.max(0, reihen * jeReihe - abzug), reihen };
}

/** Das grösste Rechteck, das nach der genauen Prüfung noch mindestens `tiefe` tief ist (die Suche macht es bis 0.3 m enger). */
function mindestRechteck(f: Flaeche, richtung: number, l: number, t: number, tiefe: number) {
  for (const [mehr, schritt] of [[0, 0.5], [0.3, 0.25], [0.6, 0.25]]) { const r = groesstesRechteck(f, richtung, l, t + mehr, tiefe + mehr, schritt); if (r && r.tiefe >= tiefe - 1e-6) return r; }
  return null;
}
const auf = (a: Punkt, u: Punkt, x: number, v: Punkt, y: number): Punkt => [a[0] + u[0] * x + v[0] * y, a[1] + u[1] * x + v[1] * y];
/** Ein Streifen von `b` Metern um einen Linienzug, je Abschnitt ein Rechteck, an den Knicken um die halbe Breite verlängert. */
export function band(zug: Punkt[], b: number): Flaeche {
  return zug.slice(1).map((q, i) => {
    const p = zug[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, u: Punkt = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], n: Punkt = [-u[1], u[0]], v0 = i ? b / 2 : 0, v1 = i + 2 < zug.length ? b / 2 : 0;
    return [[auf(p, u, -v0, n, -b / 2), auf(q, u, v1, n, -b / 2), auf(q, u, v1, n, b / 2), auf(p, u, -v0, n, b / 2)]];
  });
}
/** Ein Umriss, rundum um `d` Meter grösser (Häuser sind Rechtecke). */
const groesser = (r: Punkt[], d: number): Punkt[] => r.map((p, i) => {
  const e = (x: Punkt): Punkt => { const l = Math.hypot(p[0] - x[0], p[1] - x[1]) || 1; return [(p[0] - x[0]) / l, (p[1] - x[1]) / l]; };
  const a = e(r[(i + 1) % r.length]), b = e(r[(i + r.length - 1) % r.length]);
  return [p[0] + d * (a[0] + b[0]), p[1] + d * (a[1] + b[1])];
});
const passt = (r: Punkt[], frei: Flaeche, luft = 0.06) => flaecheMass(ohne([[r]], frei)) < luft;

/** Wo die Plätze liegen: «oberirdisch», «in der Tiefgarage» oder beides. */
export const parkText = (g: Pick<Tiefgarage, 'oberirdisch' | 'unterirdisch'>) => (g.oberirdisch && g.unterirdisch ? `${g.oberirdisch} oberirdisch, ${g.unterirdisch} in der Tiefgarage` : g.unterirdisch ? 'in der Tiefgarage' : 'oberirdisch');

export interface Umfeld { gaerten: Flaeche; /** Sitzplätze: über sie fährt niemand. */ sitze?: Flaeche; vorplaetze: Flaeche; wege: Flaeche; /** Aussentreppen in den Wegen: darüber fährt niemand. */ treppen?: Flaeche; /** Höhe des Fusswegs, wo er näher liegt als die halbe Breite beider; dort gilt sie auch für die Zufahrt. */ wegHoehe?: (p: Punkt) => number | null; /** So viel Boden dürfen Parkplätze höchstens nehmen, m² (Spielfläche bleibt frei). */ budget: number; weg: (a: Punkt, b: Punkt, abstand: number) => Punkt[] | null; /** Zweiter Durchgang: mehr Front, und die Tiefgarage unter den Häusern. */ mehr?: boolean; /** Ein Rechteck des Hauses ins Landesnetz. */ netz?: (h: Haus, r: Rechteck) => Punkt[]; proWohnung?: { zahl: number; quelle: string } | null }

export function parkierung(v: Variante, haeuser: Haus[], wohnungen: Wohnung[], u: Umfeld): Tiefgarage | null {
  if (!wohnungen.length) return null;
  const je = u.proWohnung ?? { zahl: 1.1, quelle: 'Annahme 1 je Wohnung und 10 % Besuche' };
  const noetig = Math.ceil(wohnungen.length * je.zahl - 1e-9);
  const keller = haeuser.flatMap(h => h.grundrisse.filter(g => g.geschoss.art === 'unter').flatMap(g => g.frei.filter(r => r.flaechenart === 'NNF')));
  const kellerM2 = wohnungen.reduce((s, w) => s + (w.zimmer < 3 ? 5 : 8), 0), kellerPlatz = keller.reduce((s, r) => s + r.m2, 0) * 0.7;
  // In Gewässerraum und Uferschutz liegt weder ein Platz noch eine Zufahrt noch eine Garage.
  const grund = v.baufeld.gesperrt?.length ? ohne(v.baufeld.grundstueck, v.baufeld.gesperrt) : v.baufeld.grundstueck, haeuserF: Flaeche = v.koerper.map(k => [k.geschosse[0].umriss]);
  const nahHaus: Flaeche = v.koerper.map(k => [groesser(k.geschosse[0].umriss, PARK.zumHaus)]);
  const frei0 = ohne(grund, nahHaus, u.gaerten, u.vorplaetze, u.wege);
  const strasse = v.baufeld.grenze.filter(g => g.art === 'strasse'), front = strasse.reduce((s, g) => s + g.laenge, 0);
  const schwer = v.baufeld.grundstueck[0]?.[0].reduce((a, p, _i, r) => [a[0] + p[0] / r.length, a[1] + p[1] / r.length] as Punkt, [0, 0] as Punkt) ?? [0, 0];

  const plaetzeF: Punkt[][] = [], zufahrt: Punkt[][] = [];
  let budget = u.budget, hof = false, zuSteil = false, profil: Wegprofil | null = null;
  const richtung = v.koerper[0]?.richtung ?? 0;
  const zBei = (p: Punkt) => gelaendeHoehe(v.ort?.gelaende, p);
  const hoehen = (r: Punkt[]) => r.map(zBei).filter((q): q is number => q != null);
  /** Höhe eines ebenen Felds: im Mittel des Geländes; null, wenn dafür mehr als 1.00 m Erde bewegt wird. Ohne Gelände 0. */
  const niveau = (r: Punkt[], bei = hoehen(r).reduce((t, q, _i, l) => t + q / l.length, 0)): number | null => (hoehen(r).every(z => Math.abs(z - bei) <= ZUFAHRT.ab + 1e-9) ? bei : null);
  const erde: Wegstueck[] = [];
  let bewegt = 0;
  const einebnen = (r: Punkt[], z: number | null) => {
    if (z == null || !hoehen(r).length) return;
    bewegt = Math.max(bewegt, ...hoehen(r).map(q => Math.abs(q - z)));
    erde.push({ mitte: [(r[0][0] + r[2][0]) / 2, (r[0][1] + r[2][1]) / 2], laenge: Math.hypot(r[1][0] - r[0][0], r[1][1] - r[0][1]), tiefe: Math.hypot(r[2][0] - r[1][0], r[2][1] - r[1][1]), richtung: Math.atan2(r[1][1] - r[0][1], r[1][0] - r[0][0]), za: z, zb: z });
  };
  // 1. Sind viele Plätze verlangt, zuerst unter den Hof (Parkfelder an der Strasse verstellten in Lachen ihre Zufahrt): das grösste Rechteck neben den Häusern, die Rampe darin, ihre Zufahrt gesucht.
  let umriss: Punkt[] = [], reihen: Tiefgarage['reihen'] = [], rampe: Tiefgarage['rampe'] = { laenge: RAMPE.hoehe / RAMPE.neigung, neigung: RAMPE.neigung }, unter = 0, warum = '';
  const mind = FELD.laenge + FELD.gasse;
  if (noetig >= TG_AB && strasse.length) {
    // Unter dem ganzen Hof, oder nur dort, wo keine Wege liegen (die Rampe ist offen): die mit den meisten Plätzen gilt.
    const hofF = ohne(nachInnen(grund, GRENZ), haeuserF);
    for (const [flaeche, w] of [[hofF, richtung], [hofF, richtung + Math.PI / 2], [ohne(hofF, u.wege, u.vorplaetze, u.gaerten), richtung], [ohne(hofF, u.wege, u.vorplaetze, u.gaerten), richtung + Math.PI / 2]] as [Flaeche, number][]) {
    const r = mindestRechteck(flaeche, w, 200, 60, mind);
    if (!r) warum ||= `neben den Häusern hat keine Tiefgarage mit Fahrgasse Platz (mindestens ${mind.toFixed(1)} m breit)`;
    else {
      const e: Punkt = [Math.cos(r.richtung), Math.sin(r.richtung)], n: Punkt = [-e[1], e[0]], ecke = auf(r.mitte, e, -r.laenge / 2, n, -r.tiefe / 2);
      const sohle = (v.koerper[0]?.kote ?? 0) - RAMPE.hoehe, g = v.ort?.gelaende;
      let best: { ring: Punkt[]; weg: NonNullable<ReturnType<typeof zufahrtZu>>; laenge: number; w: number } | null = null, ohneWeg = false;
      // Jede Lage entlang der beiden Längsseiten, in beide Richtungen; die nächste zur Strasse zuerst.
      const lagen: { y: number; x: number; ende: boolean; laenge: number; kopf: Punkt; d: number }[] = [];
      for (const y of [0, r.tiefe - RAMPE.breite]) for (const ende of [false, true]) for (let x = 0; x <= r.laenge; x += FELD.breite) {
        const kopf = auf(ecke, e, ende ? r.laenge - x : x, n, y + RAMPE.breite / 2), z = v.koerper[0]?.kote != null ? gelaendeHoehe(g, kopf) : null;
        const laenge = Math.max(2.4, z == null ? RAMPE.hoehe : z - sohle) / RAMPE.neigung;
        // Unten braucht die Rampe noch eine Gassenbreite, um zu wenden.
        if (x + laenge + FELD.gasse <= r.laenge) lagen.push({ y, x: ende ? r.laenge - x - laenge : x, ende, laenge, kopf, d: Math.min(...strasse.map(q => Math.hypot((q.a[0] + q.b[0]) / 2 - kopf[0], (q.a[1] + q.b[1]) / 2 - kopf[1]))) });
      }
      const weg2 = [u.wege, u.vorplaetze, u.gaerten, plaetzeF.map(p => [p])] as Flaeche[];
      for (const { y, x, laenge, kopf } of lagen.sort((p, q) => p.d - q.d)) {
        const ring = [auf(ecke, e, x, n, y), auf(ecke, e, x + laenge, n, y), auf(ecke, e, x + laenge, n, y + RAMPE.breite), auf(ecke, e, x, n, y + RAMPE.breite)];
        // Die Rampe ist offen: über sie führt kein Weg, und sie nimmt keinen Garten und kein Parkfeld.
        if (flaecheMass(ohne([[ring]], ...weg2)) < laenge * RAMPE.breite - 0.5) { ohneWeg = true; continue; }
        const weg = zufahrtZu(kopf);
        if (!weg) { ohneWeg = true; continue; }
        best = { w: 0, laenge, weg, ring };
        break;
      }
      const f = best ? felder(r.laenge, r.tiefe, Math.ceil(best.laenge / FELD.breite)) : null;
      if (!best) warum ||= ohneWeg ? 'für die offene Rampe der Tiefgarage findet sich neben Haustüren, Wegen und Gärten keine Lage mit einer Zufahrt von 3.50 m Breite und höchstens 35 m Länge' : `der Hof ist für die Rampe zu kurz (${r.laenge.toFixed(1)} m, nötig rund ${(RAMPE.hoehe / RAMPE.neigung + FELD.gasse).toFixed(0)} m)`;
      else if (!f!.plaetze) warum ||= `neben der Rampe von ${best.laenge.toFixed(0)} m bleibt im Hof (${r.laenge.toFixed(1)} × ${r.tiefe.toFixed(1)} m) kein Feld`;
      else if (f!.plaetze > unter) {
        umriss = r.ring; unter = f!.plaetze;
        reihen = [{ a: r.ring[0], b: r.ring[1], felder: Math.floor(r.laenge / FELD.breite) }];
        rampe = { laenge: best.laenge, neigung: RAMPE.neigung, ring: best.ring };
        zufahrt.splice(0, zufahrt.length, ...band(best.weg.zug, PARK.zufahrt).map(x => x[0])); profil = best.weg.profil;
      }
    }
    }
  }
  // 1b. Unter Hof und Häusern: frei gehalten werden die Treppenhäuser und so viel Keller, wie die Abstellräume brauchen. Die Rampe
  // liegt ausserhalb, von der Strasse her neben den Häusern hinunter.
  let unterHaus: string[] = [];
  if (unter < noetig && u.mehr && u.netz && noetig >= TG_AB && strasse.length && v.koerper[0]?.kote != null) {
    const jeHaus = haeuser.map(h => ({ h, platz: h.grundrisse.filter(g => g.geschoss.art === 'unter').flatMap(g => g.frei.filter(r => r.flaechenart === 'NNF')).reduce((s, r) => s + r.m2, 0) * 0.7, m2: h.koerper.laenge * h.koerper.tiefe })).sort((a, b) => a.platz - b.platz);
    let rest = kellerPlatz;
    const offen = new Set<Haus>();
    for (const x of jeHaus) if (rest - x.platz >= kellerM2) { rest -= x.platz; offen.add(x.h); }
    const zu: Flaeche = haeuser.flatMap(h => (offen.has(h) ? (h.grundrisse[0].kerne.map(c => [u.netz!(h, { x0: c.rahmen.x0 - 0.45, y0: 0, x1: c.rahmen.x1 + 0.45, y1: c.rahmen.y1 + 0.45 })])) : [[h.koerper.geschosse[0].umriss]]));
    const feld = offen.size ? ohne(nachInnen(grund, GRENZ), zu) : [], sohle = v.koerper[0].kote! - RAMPE.hoehe, luft: Flaeche = v.koerper.map(k => [groesser(k.geschosse[0].umriss, 0.4)]);
    const erlaubt = ohne(grund, luft, u.vorplaetze, u.gaerten);
    let best: { ring: Punkt[]; r: { laenge: number; tiefe: number }; rampe: Punkt[]; laenge: number; weg: NonNullable<ReturnType<typeof zufahrtZu>>; n: number } | null = null;
    for (const w of [richtung, richtung + Math.PI / 2]) {
      const r = mindestRechteck(feld, w, 200, 60, mind);
      if (!r) continue;
      const n = felder(r.laenge, r.tiefe, 2).plaetze, e: Punkt = [Math.cos(w), Math.sin(w)], q: Punkt = [-e[1], e[0]];
      if (n <= (best?.n ?? unter)) continue;
      // Von jeder Seite der Garage nach aussen, alle 1.25 m; die kürzeste Zufahrt gilt.
      let da: typeof best = null;
      for (const [a, b, halb, lang] of [[e, q, r.tiefe / 2, r.laenge], [e, [-q[0], -q[1]] as Punkt, r.tiefe / 2, r.laenge], [q, e, r.laenge / 2, r.tiefe], [q, [-e[0], -e[1]] as Punkt, r.laenge / 2, r.tiefe]] as [Punkt, Punkt, number, number][]) for (let x = -lang / 2 + RAMPE.breite / 2; x <= lang / 2 - RAMPE.breite / 2 + 1e-6; x += 1.25) {
        const fuss = auf(r.mitte, a, x, b, halb);
        let laenge = RAMPE.hoehe / RAMPE.neigung;
        for (let i = 0; i < 3; i++) laenge = Math.max(4, ((zBei(auf(fuss, b, laenge, a, 0)) ?? sohle + RAMPE.hoehe) - sohle) / RAMPE.neigung);
        const ring = [auf(fuss, a, -RAMPE.breite / 2, b, 0), auf(fuss, a, RAMPE.breite / 2, b, 0), auf(fuss, a, RAMPE.breite / 2, b, laenge), auf(fuss, a, -RAMPE.breite / 2, b, laenge)];
        if (!passt(ring, erlaubt)) continue;
        const weg = zufahrtZu(auf(fuss, b, laenge, a, 0));
        if (weg && (!da || weg.l < da.weg.l)) da = { ring: r.ring, r, rampe: ring, laenge, weg, n };
      }
      if (da) best = da; else if (!unter) warum = `eine Tiefgarage mit ${n} Plätzen hätte unter Hof und Häusern Platz, aber für ihre offene Rampe von rund ${(RAMPE.hoehe / RAMPE.neigung).toFixed(0)} m findet sich neben Häusern, Haustüren und Sitzplätzen keine Lage mit Zufahrt`;
    }
    if (best) {
      umriss = best.ring; unter = best.n; reihen = [{ a: best.ring[0], b: best.ring[1], felder: Math.floor(best.r.laenge / FELD.breite) }];
      rampe = { laenge: best.laenge, neigung: RAMPE.neigung, ring: best.rampe }; profil = best.weg.profil; warum = '';
      zufahrt.splice(0, zufahrt.length, ...band(best.weg.zug, PARK.zufahrt).map(x => x[0]));
      unterHaus = [...offen].filter(h => flaecheMass(gemeinsam([[best!.ring]], [[h.koerper.geschosse[0].umriss]])) > 2).map(h => h.name);
    }
  }
  // 2. Der Rest quer an der Strasse, Feld um Feld, bis die halbe Front belegt ist.
  const freiS = ohne(frei0, zufahrt.map(z => [z]), rampe.ring ? [[rampe.ring]] : []);
  const maxFront = Math.floor((front * (u.mehr ? PARK.frontMehr : PARK.front)) / FELD.breite + 1e-9);
  // Die Strassenfront als Linienzug: an einer Kurve liefert der Kanton viele kurze Sehnen, jedes Feld steht auf seiner eigenen.
  const zuege: Punkt[][] = [];
  for (const g of strasse) { const z = zuege.find(x => Math.hypot(x[x.length - 1][0] - g.a[0], x[x.length - 1][1] - g.a[1]) < 0.05); if (z) z.push(g.b); else zuege.push([g.a, g.b]); }
  for (const zug of zuege) {
    const lg = zug.slice(1).map((q, i) => Math.hypot(q[0] - zug[i][0], q[1] - zug[i][1])), l = lg.reduce((x, y) => x + y, 0);
    const bei = (s: number): Punkt => { let i = 0; while (i < lg.length - 1 && s > lg[i]) s -= lg[i++]; const f = Math.min(1, s / (lg[i] || 1)); return [zug[i][0] + (zug[i + 1][0] - zug[i][0]) * f, zug[i][1] + (zug[i + 1][1] - zug[i][1]) * f]; };
    for (let x = 0; x + FELD.breite <= l + 1e-9 && plaetzeF.length < Math.min(Math.max(0, noetig - unter), maxFront);) {
      const A = bei(x), E = bei(x + FELD.breite), s = Math.hypot(E[0] - A[0], E[1] - A[1]) || 1, e: Punkt = [(E[0] - A[0]) / s, (E[1] - A[1]) / s];
      let n: Punkt = [-e[1], e[0]];
      if ((schwer[0] - A[0]) * n[0] + (schwer[1] - A[1]) * n[1] < 0) n = [-n[0], -n[1]];
      const r = [A, auf(A, e, FELD.breite, n, 0), auf(A, e, FELD.breite, n, FELD.laenge), auf(A, e, 0, n, FELD.laenge)], flaeche = FELD.breite * FELD.laenge;
      const zF = zBei(A) == null ? 0 : niveau(r, (zBei(A)! + (zBei(E) ?? zBei(A)!)) / 2);
      if (budget >= flaeche && s > FELD.breite - 0.05 && zF != null && passt(r, freiS, 0.25) && plaetzeF.every(p => flaecheMass(gemeinsam([[r]], [[p]])) < 0.05)) { plaetzeF.push(r); einebnen(r, zF); budget -= flaeche; x += FELD.breite; } else x += 0.25;
    }
  }

  // 3. Ein Parkhof, wo keine Tiefgarage geht: eine oder zwei Reihen an einer Fahrgasse, mit einer Zufahrt, die wirklich hinkommt.
  if (!unter && plaetzeF.length < noetig && strasse.length) {
    const frei = ohne(frei0, plaetzeF.map(p => [p]));
    let best: { z: number | null; felder: Punkt[][]; weg: NonNullable<ReturnType<typeof zufahrtZu>>; hof: Punkt[]; m2: number } | null = null;
    // Auch parallel zur Strasse: neben einem schräg stehenden Haus ist das oft der längere Hof.
    const quer = strasse.reduce<(typeof strasse)[number] | null>((a, g) => (!a || g.laenge > a.laenge ? g : a), null), wS = quer ? Math.atan2(quer.b[1] - quer.a[1], quer.b[0] - quer.a[0]) : richtung;
    for (const w of [richtung, richtung + Math.PI / 2, ...(Math.abs(Math.sin(2 * (wS - richtung))) > 0.05 ? [wS, wS + Math.PI / 2] : [])]) {
      const r = mindestRechteck(frei, w, 60, 2 * FELD.laenge + FELD.gasse, FELD.laenge + FELD.gasse);
      if (!r) continue;
      const doppel = r.tiefe >= 2 * FELD.laenge + FELD.gasse - 1e-6, offen = noetig - plaetzeF.length;
      const e: Punkt = [Math.cos(w), Math.sin(w)], n: Punkt = [-e[1], e[0]], ecke = auf(r.mitte, e, -r.laenge / 2, n, -r.tiefe / 2);
      // Die Reihe liegt gegenüber der Strasse, die Gasse zur Zufahrt hin.
      for (const s of doppel ? [0] : [0, 1]) for (const ende of [0, 1]) {
        const reihen = doppel ? [0, FELD.laenge + FELD.gasse] : [s ? FELD.gasse : 0], yG = doppel ? FELD.laenge + FELD.gasse / 2 : s ? FELD.gasse / 2 : FELD.laenge + FELD.gasse / 2;
        const anzahl = Math.min(Math.floor(r.laenge / FELD.breite), Math.ceil(offen / reihen.length)), L = anzahl * FELD.breite, x0 = ende ? r.laenge - L : 0;
        const tor = auf(ecke, e, ende ? r.laenge : 0, n, yG);
        const f = reihen.flatMap(y => Array.from({ length: anzahl }, (_, i) => { const x = x0 + i * FELD.breite; return [auf(ecke, e, x, n, y), auf(ecke, e, x + FELD.breite, n, y), auf(ecke, e, x + FELD.breite, n, y + FELD.laenge), auf(ecke, e, x, n, y + FELD.laenge)]; })).slice(0, offen);
        const platte = [auf(ecke, e, x0, n, yG - FELD.gasse / 2), auf(ecke, e, x0 + L, n, yG - FELD.gasse / 2), auf(ecke, e, x0 + L, n, yG + FELD.gasse / 2), auf(ecke, e, x0, n, yG + FELD.gasse / 2)];
        // Hof und Felder liegen auf einer Ebene; an ihr endet die Zufahrt.
        const zH = niveau([...f.flat(), ...platte]);
        if (zH == null) continue;
        const weg = zufahrtZu(tor, hoehen([tor]).length ? zH : null);
        if (!weg) continue;
        const m2 = f.length * FELD.breite * FELD.laenge + L * FELD.gasse + flaecheMass(band(weg.zug, PARK.zufahrt));
        if (m2 > budget || (best && (best.felder.length > f.length || (best.felder.length === f.length && best.m2 <= m2)))) continue;
        best = { z: zH, felder: f, weg, hof: platte, m2 };
      }
    }
    if (best) { hof = true; for (const f of [...best.felder, best.hof]) einebnen(f, best.z); plaetzeF.push(...best.felder); profil = best.weg.profil; zufahrt.push(best.hof, ...band(best.weg.zug, PARK.zufahrt).map(x => x[0])); budget -= best.m2; }
  }

  const oben = plaetzeF.length, plaetze = oben + unter;
  const teile = [oben ? `${oben} ${oben === 1 ? 'Parkplatz' : 'Parkplätze'} oberirdisch${hof ? ' mit Zufahrt 3.50 m' : ' an der Strasse'}` : '',
    unter ? `Tiefgarage unter ${unterHaus.length ? `Hof und ${unterHaus.length === 1 ? unterHaus[0] : `${unterHaus.length} Häusern`}` : 'dem Hof'} (1.00 m von der Grenze, Annahme) mit ${unter} Plätzen, Rampe ${rampe.laenge.toFixed(0)} m bei 15 % und Zufahrt 3.50 m geprüft${unterHaus.length ? '; Stützen und Decke darüber nicht bemessen' : ''}` : ''].filter(Boolean);
  if (zuSteil && !profil && plaetze < noetig) warum ||= 'eine Zufahrt mit höchstens 15 % findet auf dem Gelände keinen Weg, auch nicht bis 1.00 m abgegraben oder aufgeschüttet (Annahme)';
  const gefaelle = profil ? ` Die Zufahrt steigt höchstens ${Math.round(profil.neigung * 100)} % (Gelände darunter bis ${Math.round(profil.gelaende * 100)} %; ${profil.abgraben > 0.3 || profil.aufschuetten > 0.3 ? `bis ${Math.max(profil.abgraben, profil.aufschuetten).toFixed(1)} m abgegraben oder aufgeschüttet` : 'ohne grosse Erdarbeit'}).` : '';
  const misch = zufahrt.length ? flaecheMass(gemeinsam(zufahrt.map((z): Flaeche[number] => [z]), u.wege)) : 0;
  const satz = `${teile.length ? `${teile.join('; ')}: ` : ''}${plaetze} von ${noetig} verlangten Plätzen (${je.quelle})${plaetze < noetig ? `. ${noetig - plaetze} ${noetig - plaetze === 1 ? 'Platz bleibt' : 'Plätze bleiben'} offen: ${oben ? 'oberirdisch hat nicht mehr Platz' : 'oberirdisch hat keiner Platz'} neben Häusern, Gärten und Wegen, auf Land, das sich mit höchstens 1.00 m Erdarbeit einebnen lässt${warum ? `, und ${warum}` : ''}; auf einem anderen Grundstück lösen oder ablösen, mit der Gemeinde klären` : ''}.${bewegt > 0.15 ? ` Felder eben, dafür bis ${bewegt.toFixed(1)} m abgegraben oder aufgeschüttet.` : ''}${gefaelle}${misch > 6 ? ' Fussweg und Zufahrt teilen sich ein Stück: als Mischfläche gestalten.' : ''}`;
  return {
    umriss, unterHaus, plaetze, oberirdisch: oben, unterirdisch: unter, felder: plaetzeF, zufahrt, noetig, reihen, rampe, quelle: je.quelle, belegt: u.budget - budget,
    keller: { anzahl: wohnungen.length, m2: kellerM2, platz: kellerPlatz, gezeichnet: keller.length > 0 }, satz,
    ...(erde.length || profil ? { gelaende: [...erde, ...(profil ? wegGelaende(profil, PARK.zufahrt) : [])] } : {}), ...(profil ? { zufahrtNeigung: { belag: profil.neigung, gelaende: profil.gelaende }, zufahrtProfil: profil.punkte.map(q => ({ p: q.p, z: q.z })) } : {}),
  };

  /** Die kürzeste Zufahrt von der Strasse zu einem Punkt: ganz auf dem Grundstück, 0.30 m neben jedem Haus. */
  function zufahrtZu(ziel: Punkt, zZiel: number | null = zBei(ziel)): { zug: Punkt[]; profil: Wegprofil | null; l: number } | null {
    const land = ohne(grund, v.koerper.map(k => [groesser(k.geschosse[0].umriss, 0.3)]), u.vorplaetze, u.sitze ?? [], u.treppen ?? [], plaetzeF.map(p => [p]));
    let best: { zug: Punkt[]; l: number; profil: Wegprofil | null } | null = null;
    for (const g of strasse) {
      const l = Math.hypot(g.b[0] - g.a[0], g.b[1] - g.a[1]);
      if (l < 1) continue;
      for (const t of l < PARK.zufahrt + 0.4 ? [0.5] : [(PARK.zufahrt / 2 + 0.2) / l, 0.5, 1 - (PARK.zufahrt / 2 + 0.2) / l]) {
        const s: Punkt = [g.a[0] + (g.b[0] - g.a[0]) * t, g.a[1] + (g.b[1] - g.a[1]) * t], d0 = Math.hypot(ziel[0] - s[0], ziel[1] - s[1]);
        if (d0 > PARK.zufahrtHoechstens || (best && d0 >= best.l)) continue;
        const zug = u.weg(ziel, s, PARK.zufahrt / 2 + 0.35);
        if (!zug) continue;
        const l2 = zug.slice(1).reduce((x, q, i) => x + Math.hypot(q[0] - zug[i][0], q[1] - zug[i][1]), 0);
        // An der Strasse darf die schräge Kante des Streifens in den Strassenraum ragen, sonst nirgends hinaus.
        if (l2 > PARK.zufahrtHoechstens || (best && l2 >= best.l)) continue;
        const streifen = band(zug, PARK.zufahrt);
        if (flaecheMass(gemeinsam(streifen, haeuserF)) > 0.02 || flaecheMass(ohne(streifen, land)) > 3) continue;
        // Höhe um Höhe entlang der ganzen Zufahrt, nicht nur an ihren Enden (Dietlikerstrasse 50: eine Senke dazwischen, bis 60 %).
        const zs = zBei(s), zz = zZiel, zug2 = [...zug].reverse(), profil = zs != null && zz != null ? wegprofil(zug2, p => zBei(p)!, zs, zz, { ...ZUFAHRT, fest: u.wegHoehe }, false) : null;
        if (zs != null && zz != null && !profil) { zuSteil = true; continue; }
        best = { zug: zug2, l: l2, profil };
      }
    }
    return best;
  }
}
