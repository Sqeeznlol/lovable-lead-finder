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
 *   - Tiefgarage und Rampe liegen hinter der Verkehrsbaulinie (§ 99 PBG) und dem Strassenabstand unterirdischer Bauten (`Baufeld.tiefbau`).
 *   - Die Tiefgarage liegt unter dem Hof: 1.00 m von der Grenze, ohne die Häuser (Annahme: wie nahe unterirdische Bauten
 *     an die Grenze dürfen, ist nicht gelesen). Ihre Rampe liegt in der Garage und nimmt einer Reihe die Länge weg; sie
 *     beginnt auf dem neuen Gelände, und die Zufahrt von der Strasse dorthin wird gesucht.
 *   - Ihr Boden liegt 3.00 m unter dem Erdgeschoss, oder tiefer, wo das Gelände darüber fällt: über der Decke bleiben 0.30 m Boden
 *     (Annahme). Bis zum 26. Dezember lag sie am Hang bis 3.5 m aus dem Boden (Uster). Unter einem Haus liegt sie auf der Höhe seines
 *     Kellers; reicht der Boden daneben dafür nicht, geht diese Lage nicht.
 */
import { abstandPunktStrecke, enthaelt, fastGanzIn, flaecheMass, gemeinsam, groesstesRechteck, kaumGemeinsam, nachInnen, ohne, type Flaeche, type Punkt } from '@/lib/architekt/geometrie';
import type { Variante, Wegstueck } from '@/lib/architekt/typen';
import { gelaendeHoehe, GRUBE } from './ort';
import type { Haus, Rampenkoerper, Rechteck, Tiefgarage, Wohnung } from './typen';
import { FAHRT, fahrspur, rampenLaenge, rampenTiefe } from './fahrt';
import { LAENGSFELD_NEIGUNG, QUERFELD_NEIGUNG, wegGelaende, wegprofil, ZUFAHRT, type Wegprofil } from './weg';

export const FELD = { breite: 2.5, laenge: 5.0, gasse: 6.5 };
/** Abstand der Tiefgarage zur Grenze, Meter (Annahme, bis die Bauordnung dazu gelesen ist). */
export const GRENZ = 1.0;
/** Boden und Decke der Tiefgarage und die Erde darüber, Meter (Annahmen, nicht bemessen). */
export const DECKEL = { platte: 0.25, erde: 0.3 } as const;
export const RAMPE = { hoehe: 3.0, neigung: FAHRT.neigung, breite: FAHRT.breite };
/** Zufahrt, Abstand der Felder zum Haus und Anteil der Strassenfront, den Parkfelder belegen dürfen (Annahmen). */
export const PARK = { zufahrt: 3.5, zufahrtHoechstens: 35, zumHaus: 1.5, front: 0.5, frontMehr: 0.8, /** So steil quer zur Strasse darf eine Einfahrt höchstens stehen: mindestens 45° zur Grenze (Annahme). */ einfahrt: 0.7 };
/**
 * Felder mit schmalerer Gasse sind breiter: bei 5.00 m Gasse 2.80 m (VSS 40 291 Tab. 4). Längsfeld neben der Fahrbahn 2.30 × 6.00 m
 * (Annahme). Ein Weg ab 3.00 m Belag gilt als befahrbar (Breite einer Zufahrt nach der Verkehrserschliessungsverordnung ZH,
 * Anhang 2); ob er befahren werden darf, klärt die Gemeinde.
 */
export const FELD_ENG = { breite: 2.8, laenge: 5.0, gasse: 5.0 }, LAENGSFELD = { laenge: 6.0, tiefe: 2.3 }, FAHRWEG_AB = 3.0;

/** So viel bleibt zwischen einem Feld oder dem Parkhof und einem Feld auf anderer Höhe frei, Meter: eine Mauer und die Erde daran (Annahme). */
const HOF_RAND = 0.5;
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
/** Ein Streifen von `b` Metern um einen Linienzug: je Abschnitt ein Rechteck, an jedem Knick aussen gerundet. */
export function band(zug: Punkt[], b: number): Flaeche {
  const h = b / 2, r = zug.slice(1).map((q, i): Punkt => { const p = zug[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; });
  return zug.slice(1).flatMap((q, i): Flaeche => {
    const p = zug[i], u = r[i], n: Punkt = [-u[1], u[0]], v = r[i + 1], teile: Flaeche = [[[auf(p, u, 0, n, -h), auf(q, u, 0, n, -h), auf(q, u, 0, n, h), auf(p, u, 0, n, h)]]];
    const w = v ? Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]) : 0;
    if (Math.abs(w) > 0.02) {
      const s = w > 0 ? -1 : 1, k = Math.max(1, Math.ceil(Math.abs(w) / 0.35)), a0 = Math.atan2(s * n[1], s * n[0]);
      const bogen = Array.from({ length: k + 1 }, (_, j): Punkt => [q[0] + h * Math.cos(a0 + (w * j) / k), q[1] + h * Math.sin(a0 + (w * j) / k)]);
      teile.push([s < 0 ? [q, ...bogen] : [q, ...bogen.reverse()]]);
    }
    return teile;
  });
}
/** Ein Umriss, rundum um `d` Meter grösser (Häuser sind Rechtecke). */
const groesser = (r: Punkt[], d: number): Punkt[] => r.map((p, i) => {
  const e = (x: Punkt): Punkt => { const l = Math.hypot(p[0] - x[0], p[1] - x[1]) || 1; return [(p[0] - x[0]) / l, (p[1] - x[1]) / l]; };
  const a = e(r[(i + 1) % r.length]), b = e(r[(i + r.length - 1) % r.length]);
  return [p[0] + d * (a[0] + b[0]), p[1] + d * (a[1] + b[1])];
});
const passt = (r: Punkt[], frei: Flaeche, luft = 0.06) => fastGanzIn(r, frei, luft);
/** Das Grundstück mit dem Abstand der Garage zur Grenze, hinter Baulinien und Strassenabstand (`Baufeld.tiefbau`): für alle Projekte einer Variante dasselbe. */
const HOF = new WeakMap<Flaeche, Flaeche>();
const hofIn = (grund: Flaeche, tief: Flaeche | undefined): Flaeche => { const da = HOF.get(grund) ?? (tief ? gemeinsam(nachInnen(grund, GRENZ), tief) : nachInnen(grund, GRENZ)); HOF.set(grund, da); return da; };

/** Wo die Plätze liegen: «oberirdisch», «in der Tiefgarage» oder beides. */
export const parkText = (g: Pick<Tiefgarage, 'oberirdisch' | 'unterirdisch'>) => (g.oberirdisch && g.unterirdisch ? `${g.oberirdisch} oberirdisch, ${g.unterirdisch} in der Tiefgarage` : g.unterirdisch ? 'in der Tiefgarage' : 'oberirdisch');

export interface Umfeld { gaerten: Flaeche; /** Sitzplätze: über sie fährt niemand. */ sitze?: Flaeche; vorplaetze: Flaeche; wege: Flaeche; /** Aussentreppen in den Wegen: darüber fährt niemand. */ treppen?: Flaeche; /** Höhe des Fusswegs, wo er näher liegt als die halbe Breite beider; dort gilt sie auch für die Zufahrt. */ wegHoehe?: (p: Punkt) => number | null; /** Ob ein Feld auf dieser Höhe hart neben einem Fussweg auf anderer Höhe läge: dazwischen fehlte der Platz für Böschung oder Mauer. */ amWeg?: (r: Punkt[], z: (p: Punkt) => number) => boolean; /** Ob ein Feld auf dieser Höhe den Fenstern einer Wohnung zu nahe stünde (vor-glas.ts). */ vorGlas?: (r: Punkt[], z: (p: Punkt) => number) => boolean; /** Höhe der Wege, die sich danach neu suchen: nahe daran liegt die Zufahrt gut. */ wunsch?: (p: Punkt) => number | null; /** So viel Boden dürfen Parkplätze höchstens nehmen, m² (Spielfläche bleibt frei). */ budget: number; /** Kürzeste Fahrwege von einem Punkt zu mehreren Stellen an der Strasse. */ fahren: (a: Punkt, ziele: Punkt[], luft: number) => (Punkt[] | null)[]; /** Wo eine Strasse oder ein Weg des Nachbarn bis an die Grenze einer hinterliegenden Parzelle reicht: Einfahrt mit Fahrrecht. */ tor?: Punkt | null; /** Kanton, für den Satz, was das Recht bei fehlenden Plätzen vorsieht. */ kanton?: string; /** Zweiter Durchgang: mehr Front, und die Tiefgarage unter den Häusern. */ mehr?: boolean; /** Ein Rechteck des Hauses ins Landesnetz. */ netz?: (h: Haus, r: Rechteck) => Punkt[]; proWohnung?: { zahl: number; quelle: string } | null }

/** Wo ein Auto von der Grenze weg fährt: an einer Strasse, oder an einem Weg, der breit genug ist. */
const befahrbar = (g: Variante['baufeld']['grenze'][number]) => g.art === 'strasse' || (g.art === 'weg' && (g.belag ?? 0) >= FAHRWEG_AB);

export function parkierung(v: Variante, haeuser: Haus[], wohnungen: Wohnung[], u: Umfeld): Tiefgarage | null {
  if (!wohnungen.length) return null;
  const je = u.proWohnung ?? { zahl: 1.1, quelle: 'Annahme 1 je Wohnung und 10 % Besuche' };
  const noetig = Math.ceil(wohnungen.length * je.zahl - 1e-9);
  const keller = haeuser.flatMap(h => h.grundrisse.filter(g => g.geschoss.art === 'unter').flatMap(g => g.frei.filter(r => r.flaechenart === 'NNF')));
  const kellerM2 = wohnungen.reduce((s, w) => s + (w.zimmer < 3 ? 5 : 8), 0), kellerPlatz = keller.reduce((s, r) => s + r.m2, 0) * 0.7;
  // In Gewässerraum und Uferschutz liegt weder ein Platz noch eine Zufahrt noch eine Garage.
  const grund = v.baufeld.gesperrt?.length ? ohne(v.baufeld.grundstueck, v.baufeld.gesperrt) : v.baufeld.grundstueck, haeuserF: Flaeche = v.koerper.map(k => [k.geschosse[0].umriss]);
  const tiefbau = v.baufeld.tiefbau;
  const nahHaus: Flaeche = v.koerper.map(k => [groesser(k.geschosse[0].umriss, PARK.zumHaus)]);
  const frei0 = ohne(grund, nahHaus, u.gaerten, u.vorplaetze, u.wege);
  const strasse = v.baufeld.grenze.filter(befahrbar), front = strasse.reduce((s, g) => s + g.laenge, 0);
  const schwer = v.baufeld.grundstueck[0]?.[0].reduce((a, p, _i, r) => [a[0] + p[0] / r.length, a[1] + p[1] / r.length] as Punkt, [0, 0] as Punkt) ?? [0, 0];

  // Wo ein Auto einbiegt: alle zwei Meter; stösst nur ein schmaler Fahrweg an die Parzelle, in seiner Mitte; bei einer hinterliegenden
  // Parzelle dort, wo Strasse oder Weg des Nachbarn an die Grenze reichen.
  const stuecke: { a: Punkt; b: Punkt; laenge: number }[][] = [];
  for (const g of strasse) { const v = stuecke[stuecke.length - 1], l = v?.[v.length - 1]; if (l && Math.hypot(l.b[0] - g.a[0], l.b[1] - g.a[1]) < 0.05) v.push(g); else stuecke.push([g]); }
  const einfahrten = stuecke.flatMap(v => { const l = v.reduce((x, g) => x + g.laenge, 0), a = v[0].a, b = v[v.length - 1].b; return l < 2 ? [] : l < PARK.zufahrt + 0.6 ? [{ a, b, laenge: Math.hypot(b[0] - a[0], b[1] - a[1]) }] : v.filter(g => g.laenge >= 0.9); }).map(g => ({ g, s: [(g.a[0] + g.b[0]) / 2, (g.a[1] + g.b[1]) / 2] as Punkt }));
  if (u.tor && !einfahrten.length) { const t = u.tor, g = [...v.baufeld.grenze].sort((x, y) => abstandPunktStrecke(t, x.a, x.b) - abstandPunktStrecke(t, y.a, y.b))[0]; if (g) einfahrten.push({ g, s: t }); }
  const plaetzeF: Punkt[][] = [], zufahrt: Punkt[][] = [];
  let budget = u.budget, hof = false, laengsN = 0, zuSteil = false, profil: Wegprofil | null = null;
  const richtung = v.koerper[0]?.richtung ?? 0;
  const zBei = (p: Punkt) => gelaendeHoehe(v.ort?.gelaende, p);
  /** Höhe am Kopf der Rampe: das Gelände, oder die der Wege daneben, soweit die Erdarbeit reicht. */
  const zKopf = (p: Punkt): number | null => { const g = zBei(p), w = u.wunsch?.(p); return g == null || w == null ? g : Math.max(g - ZUFAHRT.ab, Math.min(g + ZUFAHRT.auf, w)); };
  const hoehen = (r: Punkt[]) => r.map(zBei).filter((q): q is number => q != null);
  /** Höhe eines ebenen Felds: im Mittel des Geländes; null, wenn dafür mehr als 1.00 m Erde bewegt wird. Ohne Gelände 0. */
  const niveau = (r: Punkt[], bei = hoehen(r).reduce((t, q, _i, l) => t + q / l.length, 0)): number | null => (hoehen(r).every(z => z - bei <= ZUFAHRT.ab + 1e-9 && bei - z <= ZUFAHRT.auf + 1e-9) ? bei : null);
  const erde: Wegstueck[] = [];
  let fahrland: { n: number; f: Flaeche } | null = null;
  let bewegt = 0;
  /** Ob ein Feld mit der Strasse von `za` nach `zb` laufen kann, damit zwischen zwei Feldern kein Absatz steht (siebte Abnahme: Stützmauern quer durch die Felder); nicht, wo es zu steil ist oder zu viel Erde bewegt. */
  const mitStrasse = (r: Punkt[], za: number, zb: number, hoechst: number): boolean => { const l = Math.hypot(r[1][0] - r[0][0], r[1][1] - r[0][1]); return Math.abs(zb - za) <= hoechst * l + 1e-9 && r.every((q, i) => { const z = zBei(q), s = i === 0 || i === 3 ? za : zb; return z == null || (z - s <= ZUFAHRT.ab + 1e-9 && s - z <= ZUFAHRT.auf + 1e-9); }); };
  const einebnen = (r: Punkt[], z: number | null, zb = z) => {
    if (z == null || zb == null || !hoehen(r).length) return;
    bewegt = Math.max(bewegt, ...r.map((q, i) => Math.abs((zBei(q) ?? z) - (i === 0 || i === 3 ? z : zb))));
    erde.push({ mitte: [(r[0][0] + r[2][0]) / 2, (r[0][1] + r[2][1]) / 2], laenge: Math.hypot(r[1][0] - r[0][0], r[1][1] - r[0][1]), tiefe: Math.hypot(r[2][0] - r[1][0], r[2][1] - r[1][1]), richtung: Math.atan2(r[1][1] - r[0][1], r[1][0] - r[0][0]), za: z, zb });
  };
  /** Das tiefste Gelände über einer Garage, neben den Häusern alle rund 2 m gemessen; null ohne Gelände. */
  const tiefstesUeber = (r: Punkt[]): number | null => {
    const [A, B, , D] = r, nx = Math.ceil(Math.hypot(B[0] - A[0], B[1] - A[1]) / 2), ny = Math.ceil(Math.hypot(D[0] - A[0], D[1] - A[1]) / 2);
    let t: number | null = null;
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) { const q: Punkt = [A[0] + ((B[0] - A[0]) * i) / nx + ((D[0] - A[0]) * j) / ny, A[1] + ((B[1] - A[1]) * i) / nx + ((D[1] - A[1]) * j) / ny], z = zBei(q); if (z != null && (t == null || z < t) && !enthaelt(haeuserF, q)) t = z; }
    return t;
  };
  /**
   * So tief wird das Gelände über einer Garage höchstens abgegraben: neben einem Haus liegt es nachher unter dessen Erdgeschossboden. Steht
   * ein anderes Haus tiefer als das erste, schaute die Decke dort sonst aus dem Boden (Kloten, 1. Januar 2027: 0.07 und 0.23 m).
   */
  const tiefstesNebenHaus = (r: Punkt[]): number => {
    const [A, B, , D] = r, nx = Math.ceil(Math.hypot(B[0] - A[0], B[1] - A[1]) / 2), ny = Math.ceil(Math.hypot(D[0] - A[0], D[1] - A[1]) / 2);
    let t = Infinity;
    for (const k of v.koerper) {
      const boden = (k.kote ?? kote0) - GRUBE.unterBoden, u = k.geschosse[0].umriss;
      // Nur ein Haus, das tiefer steht als das erste: unter den übrigen reicht der Boden über der Decke immer.
      if (boden >= kote0 - RAMPE.hoehe + hoch) continue;
      for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) { const q: Punkt = [A[0] + ((B[0] - A[0]) * i) / nx + ((D[0] - A[0]) * j) / ny, A[1] + ((B[1] - A[1]) * i) / nx + ((D[1] - A[1]) * j) / ny]; if (u.some((a, n) => abstandPunktStrecke(q, a, u[(n + 1) % u.length]) < GRUBE.breit + 1)) t = Math.min(t, boden); }
    }
    return t;
  };
  const kote0 = v.koerper[0]?.kote ?? 0, hoch = FAHRT.licht + DECKEL.platte;
  let sohleG: number = kote0 - RAMPE.hoehe;
  // 1. Sind viele Plätze verlangt, zuerst unter den Hof (Parkfelder an der Strasse verstellten in Lachen ihre Zufahrt): das grösste Rechteck neben den Häusern, die Rampe darin, ihre Zufahrt gesucht.
  let umriss: Punkt[] = [], reihen: Tiefgarage['reihen'] = [], rampe: Tiefgarage['rampe'] = { laenge: RAMPE.hoehe / RAMPE.neigung, neigung: RAMPE.neigung }, unter = 0, warum = '';
  const mind = FELD.laenge + FELD.gasse;
  if (noetig >= TG_AB && einfahrten.length) {
    // Unter dem ganzen Hof, oder nur dort, wo keine Wege liegen (die Rampe ist offen): die mit den meisten Plätzen gilt.
    const hofF = ohne(hofIn(grund, tiefbau), haeuserF), hofFrei = ohne(hofF, u.wege, u.vorplaetze, u.gaerten);
    for (const [flaeche, w] of [[hofF, richtung], [hofF, richtung + Math.PI / 2], [hofFrei, richtung], [hofFrei, richtung + Math.PI / 2]] as [Flaeche, number][]) {
    const r = mindestRechteck(flaeche, w, 200, 60, mind);
    if (!r) warum ||= `neben den Häusern hat keine Tiefgarage mit Fahrgasse Platz (mindestens ${mind.toFixed(1)} m breit)`;
    else {
      const e: Punkt = [Math.cos(r.richtung), Math.sin(r.richtung)], n: Punkt = [-e[1], e[0]], ecke = auf(r.mitte, e, -r.laenge / 2, n, -r.tiefe / 2);
      const tief = tiefstesUeber(r.ring), sohle = Math.min(kote0 - RAMPE.hoehe, tief == null ? Infinity : tief - DECKEL.erde - hoch, tiefstesNebenHaus(r.ring) - hoch);
      let best: { ring: Punkt[]; weg: Fahrt; laenge: number; h: number; kopf: Punkt; fuss: Punkt } | null = null, ohneWeg = false;
      // Jede Lage entlang der beiden Längsseiten, in beide Richtungen; die nächste zur Strasse zuerst.
      const lagen: { y: number; x: number; ende: boolean; laenge: number; h: number; kopf: Punkt; d: number }[] = [];
      for (const y of [0, r.tiefe - RAMPE.breite]) for (const ende of [false, true]) for (let x = 0; x <= r.laenge; x += FELD.breite) {
        const kopf = auf(ecke, e, ende ? r.laenge - x : x, n, y + RAMPE.breite / 2), z = v.koerper[0]?.kote != null ? zKopf(kopf) : null;
        const h = Math.max(1, z == null ? RAMPE.hoehe : z - sohle), laenge = rampenLaenge(h);
        // Unten schwenkt das Auto neben die Rampe in die Fahrgasse.
        if (x + laenge + SCHWENK <= r.laenge) lagen.push({ y, x: ende ? r.laenge - x - laenge : x, ende, laenge, h, kopf, d: Math.min(...einfahrten.map(q => Math.hypot(q.s[0] - kopf[0], q.s[1] - kopf[1]))) });
      }
      const weg2 = [u.wege, u.vorplaetze, u.gaerten, plaetzeF.map(p => [p])] as Flaeche[];
      for (const { y, x, ende, laenge, h, kopf } of lagen.sort((p, q) => p.d - q.d)) {
        const W = FAHRT.wand, ring = [auf(ecke, e, x, n, y), auf(ecke, e, x + laenge, n, y), auf(ecke, e, x + laenge, n, y + RAMPE.breite), auf(ecke, e, x, n, y + RAMPE.breite)];
        const mitWand = [auf(ecke, e, x, n, y - W), auf(ecke, e, x + laenge, n, y - W), auf(ecke, e, x + laenge, n, y + RAMPE.breite + W), auf(ecke, e, x, n, y + RAMPE.breite + W)];
        // Die Rampe ist offen: über sie führt kein Weg, und sie nimmt keinen Garten und kein Parkfeld.
        if (flaecheMass(ohne([[ring]], ...weg2)) < laenge * RAMPE.breite - 0.5 || flaecheMass(gemeinsam([[mitWand]], haeuserF)) > 0.05) { ohneWeg = true; continue; }
        const hinaus: Punkt = ende ? e : [-e[0], -e[1]], weg = zufahrtZu(kopf, hinaus, zKopf(kopf));
        if (!weg) { ohneWeg = true; continue; }
        best = { laenge, h, weg, ring, kopf, fuss: auf(kopf, hinaus, -laenge, n, 0) };
        break;
      }
      const f = best ? felder(r.laenge, r.tiefe, Math.ceil((best.laenge + SCHWENK / 2) / FELD.breite)) : null;
      if (!best) warum ||= ohneWeg ? 'für die offene Rampe der Tiefgarage findet sich neben Haustüren, Wegen und Gärten keine Lage mit einer Zufahrt, die ein Auto fahren kann (3.50 m breit, innen 3.20 m Radius, höchstens 35 m lang)' : `der Hof ist für die Rampe zu kurz (${r.laenge.toFixed(1)} m, nötig rund ${(rampenLaenge(RAMPE.hoehe) + SCHWENK).toFixed(0)} m)`;
      else if (!f!.plaetze) warum ||= `neben der Rampe von ${best.laenge.toFixed(0)} m bleibt im Hof (${r.laenge.toFixed(1)} × ${r.tiefe.toFixed(1)} m) kein Feld`;
      else if (f!.plaetze > unter) {
        umriss = r.ring; unter = f!.plaetze; sohleG = sohle;
        reihen = [{ a: r.ring[0], b: r.ring[1], felder: Math.floor(r.laenge / FELD.breite) }];
        rampe = { laenge: best.laenge, neigung: RAMPE.neigung, ring: best.ring, koerper: rampenKoerper(best.kopf, best.fuss, best.h) };
        zufahrt.splice(0, zufahrt.length, ...best.weg.flaeche); profil = best.weg.profil;
      }
    }
    }
  }
  // 1b. Unter Hof und Häusern: frei gehalten werden die Treppenhäuser und so viel Keller, wie die Abstellräume brauchen. Die Rampe
  // liegt ausserhalb, von der Strasse her neben den Häusern hinunter.
  let unterHaus: string[] = [];
  if (unter < noetig && u.mehr && u.netz && noetig >= TG_AB && einfahrten.length && v.koerper[0]?.kote != null) {
    const jeHaus = haeuser.map(h => ({ h, platz: h.grundrisse.filter(g => g.geschoss.art === 'unter').flatMap(g => g.frei.filter(r => r.flaechenart === 'NNF')).reduce((s, r) => s + r.m2, 0) * 0.7, m2: h.koerper.laenge * h.koerper.tiefe })).sort((a, b) => a.platz - b.platz);
    let rest = kellerPlatz;
    const offen = new Set<Haus>();
    for (const x of jeHaus) if (Math.abs((x.h.koerper.kote ?? kote0) - kote0) < 0.02 && rest - x.platz >= kellerM2) { rest -= x.platz; offen.add(x.h); }
    const zu: Flaeche = haeuser.flatMap(h => (offen.has(h) ? (h.grundrisse[0].kerne.map(c => [u.netz!(h, { x0: c.rahmen.x0 - 0.45, y0: 0, x1: c.rahmen.x1 + 0.45, y1: c.rahmen.y1 + 0.45 })])) : [[h.koerper.geschosse[0].umriss]]));
    const feld = offen.size ? ohne(hofIn(grund, tiefbau), zu) : [], sohle = kote0 - RAMPE.hoehe, luft: Flaeche = v.koerper.map(k => [groesser(k.geschosse[0].umriss, 0.4)]);
    // Auch die offene Rampe ist ein Bauwerk: ganz hinter Baulinie und Strassenabstand; davor liegt nur die Zufahrt.
    const erlaubt = ohne(tiefbau ? gemeinsam(grund, tiefbau) : grund, luft, u.vorplaetze, u.gaerten);
    let best: { ring: Punkt[]; r: { laenge: number; tiefe: number }; rampe: Punkt[]; laenge: number; h: number; kopf: Punkt; fuss: Punkt; weg: Fahrt; n: number } | null = null;
    // Das grösste Rechteck, und kürzere daraus: oft braucht die Rampe das Ende des Hofs für sich.
    const kand = [richtung, richtung + Math.PI / 2].flatMap(w => {
      const r = mindestRechteck(feld, w, 200, 60, mind);
      if (!r) return [];
      const e: Punkt = [Math.cos(w), Math.sin(w)], q: Punkt = [-e[1], e[0]];
      // Auch weniger tief, an die eine oder andere Seite gerückt: ganze Doppelreihen, dann eine einfache.
      const doppel = 2 * FELD.laenge + FELD.gasse, tiefen = [r.tiefe, ...[2, 1].map(i => i * doppel), mind].filter((t, i, l) => t <= r.tiefe && l.indexOf(t) === i);
      return tiefen.flatMap((tiefe, ti) => (ti ? [-1, 1] : [1]).flatMap(oben => Array.from({ length: 13 }, (_, i) => 2.5 * i).flatMap(t => (t ? [-1, 1] : [1]).map(sd => {
        const laenge = r.laenge - t, mitte = auf(r.mitte, e, (sd * t) / 2, q, (oben * (r.tiefe - tiefe)) / 2), ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => auf(mitte, e, (x * laenge) / 2, q, (y * tiefe) / 2));
        return { r: { laenge, tiefe, mitte, ring }, w, e, q, n: felder(laenge, tiefe, 2).plaetze };
      }))));
    }).filter(k => k.r.laenge >= 15 && k.n > unter && (t => t == null || t >= sohle + hoch)(tiefstesUeber(k.r.ring)) && tiefstesNebenHaus(k.r.ring) >= sohle + hoch).sort((x, y) => Math.min(y.n, noetig) - Math.min(x.n, noetig) || x.r.laenge * x.r.tiefe - y.r.laenge * y.r.tiefe);
    const meist = Math.max(0, ...kand.map(k => k.n));
    for (const { r, e, q, n } of kand) {
      if (best) break;
      // Von jeder Seite der Garage nach aussen, alle 1.25 m; die kürzeste Zufahrt gilt. An der Schmalseite kommt die Rampe in eine
      // Fahrgasse, an der Längsseite durch eine Lücke von zwei Feldern.
      const gassen = gassenMitten(r.tiefe);
      let da: typeof best = null;
      for (const [a, b, halb, lang, schmal] of [[e, q, r.tiefe / 2, r.laenge, false], [e, [-q[0], -q[1]] as Punkt, r.tiefe / 2, r.laenge, false], [q, e, r.laenge / 2, r.tiefe, true], [q, [-e[0], -e[1]] as Punkt, r.laenge / 2, r.tiefe, true]] as [Punkt, Punkt, number, number, boolean][]) for (let x = -lang / 2 + RAMPE.breite / 2; x <= lang / 2 - RAMPE.breite / 2 + 1e-6; x += 1.25) {
        if (schmal && !gassen.some(m => Math.abs(m - x) < 1.3)) continue;
        const fuss = auf(r.mitte, a, x, b, halb);
        let h: number = RAMPE.hoehe, laenge = rampenLaenge(h);
        for (let i = 0; i < 3; i++) { h = Math.max(1, (zKopf(auf(fuss, b, laenge, a, 0)) ?? sohle + RAMPE.hoehe) - sohle); laenge = rampenLaenge(h); }
        // Wo das Gelände am Kopf fällt, verschiebt jede neue Länge den Kopf: weiter, bis die Rampe auf dem Boden der Garage endet (gemessen wird auf 5 cm).
        for (let i = 0; i < 12 && Math.abs((zKopf(auf(fuss, b, laenge, a, 0)) ?? sohle + h) - sohle - h) > 0.04; i++) { h = Math.max(1, (zKopf(auf(fuss, b, laenge, a, 0)) ?? sohle + RAMPE.hoehe) - sohle); laenge = rampenLaenge(h); }
        const eck = (w: number) => [auf(fuss, a, -w, b, 0), auf(fuss, a, w, b, 0), auf(fuss, a, w, b, laenge), auf(fuss, a, -w, b, laenge)], ring = eck(RAMPE.breite / 2);
        const kopf = auf(fuss, b, laenge, a, 0);
        // Das Schnelle zuerst: liegt schon eine Ecke auf einem Haus, oder die Strasse zu weit weg, lohnt der genaue Schnitt nicht.
        if (!eck(RAMPE.breite / 2).every(p => enthaelt(erlaubt, p)) || Math.min(...einfahrten.map(q => Math.hypot(q.s[0] - kopf[0], q.s[1] - kopf[1]))) > PARK.zufahrtHoechstens || !passt(eck(RAMPE.breite / 2 + FAHRT.wand), erlaubt)) continue;
        const weg = zufahrtZu(kopf, b, zKopf(kopf), da?.weg.l);
        if (weg && (!da || weg.l < da.weg.l)) da = { ring: r.ring, r, rampe: ring, laenge, h, kopf, fuss, weg, n };
      }
      if (da) best = da; else if (!unter) warum = `eine Tiefgarage mit ${meist} Plätzen hätte unter Hof und Häusern Platz, aber für ihre offene Rampe von rund ${rampenLaenge(RAMPE.hoehe).toFixed(0)} m findet sich neben Häusern, Haustüren und Sitzplätzen keine Lage, an die ein Auto mit 3.20 m Innenradius heranfährt`;
    }
    if (best) {
      umriss = best.ring; unter = best.n; sohleG = sohle; reihen = [{ a: best.ring[0], b: best.ring[1], felder: Math.floor(best.r.laenge / FELD.breite) }];
      rampe = { laenge: best.laenge, neigung: RAMPE.neigung, ring: best.rampe, koerper: rampenKoerper(best.kopf, best.fuss, best.h) }; profil = best.weg.profil; warum = '';
      zufahrt.splice(0, zufahrt.length, ...best.weg.flaeche);
      unterHaus = [...offen].filter(h => flaecheMass(gemeinsam([[best!.ring]], [[h.koerper.geschosse[0].umriss]])) > 2).map(h => h.name);
    }
  }
  // 2. Der Rest quer an der Strasse, Feld um Feld, bis die halbe Front belegt ist (im zweiten Durchgang vier Fünftel); danach
  // längs, wo quer die Tiefe fehlt oder das Gelände zu steil ist: ein Längsfeld braucht nur 2.30 m Tiefe eben.
  const freiS = ohne(frei0, zufahrt.map(z => [z]), rampe.ring ? [[rampe.ring]] : []);
  let belegt = 0;
  /** Die Felder an der Strasse mit ihrer Höhe an jedem Punkt. */
  const felderZ: { r: Punkt[]; z: (q: Punkt) => number }[] = [];
  // Die Strassenfront als Linienzug: an einer Kurve liefert der Kanton viele kurze Sehnen, jedes Feld steht auf seiner eigenen.
  const zuege: { zug: Punkt[]; belag: number }[] = [];
  for (const g of strasse) { const b = g.belag || 9, z = zuege.find(x => Math.hypot(x.zug[x.zug.length - 1][0] - g.a[0], x.zug[x.zug.length - 1][1] - g.a[1]) < 0.05); if (z) { z.zug.push(g.b); z.belag = Math.min(z.belag, b); } else zuege.push({ zug: [g.a, g.b], belag: b }); }
  for (const laengs of u.mehr ? [false, true] : [false]) for (const { zug, belag } of zuege) {
    const lg = zug.slice(1).map((q, i) => Math.hypot(q[0] - zug[i][0], q[1] - zug[i][1])), l = lg.reduce((x, y) => x + y, 0);
    const bei = (s: number): Punkt => { let i = 0; while (i < lg.length - 1 && s > lg[i]) s -= lg[i++]; const f = Math.min(1, s / (lg[i] || 1)); return [zug[i][0] + (zug[i + 1][0] - zug[i][0]) * f, zug[i][1] + (zug[i + 1][1] - zug[i][1]) * f]; };
    // Ist die Fahrbahn schmaler als eine Gasse, steht das Feld um das Fehlende zurück, mit Vorplatz davor.
    const gasse = laengs ? FAHRWEG_AB : FELD_ENG.gasse, rueck = Math.max(0, gasse - belag), breit = laengs ? LAENGSFELD.laenge : FELD_ENG.breite - Math.min(1, (Math.max(gasse, belag) - gasse) / (FELD.gasse - gasse)) * (FELD_ENG.breite - FELD.breite), tief = laengs ? LAENGSFELD.tiefe : FELD.laenge;
    for (let x = 0; x + breit <= l + 1e-9 && plaetzeF.length < noetig - unter && belegt + breit <= front * (u.mehr ? PARK.frontMehr : PARK.front) + 1e-9;) {
      const A = bei(x), E = bei(x + breit), s = Math.hypot(E[0] - A[0], E[1] - A[1]) || 1, e: Punkt = [(E[0] - A[0]) / s, (E[1] - A[1]) / s];
      let n: Punkt = [-e[1], e[0]];
      if ((schwer[0] - A[0]) * n[0] + (schwer[1] - A[1]) * n[1] < 0) n = [-n[0], -n[1]];
      const feld = (y0: number, y1: number) => [auf(A, e, 0, n, y0), auf(A, e, breit, n, y0), auf(A, e, breit, n, y1), auf(A, e, 0, n, y1)], r = feld(rueck, rueck + tief), vor = rueck > 0.1 ? feld(0, rueck) : null, flaeche = breit * (tief + (vor ? rueck : 0));
      const zA = zBei(A), zE = zBei(E), ganz = vor ? feld(0, rueck + tief) : r;
      // Mit der Strasse, längs bis 10 %, quer bis 5 %; quer daneben eben, auf der Höhe des Felds nebenan, wo es an eines stösst.
      let hoehe: [number, number] | null = zA == null ? [0, 0] : null;
      if (zA != null && zE != null && mitStrasse(ganz, zA, zE, laengs ? LAENGSFELD_NEIGUNG : QUERFELD_NEIGUNG)) hoehe = [zA, zE];
      else if (zA != null && !laengs) { const z = niveau(ganz, (zA + (zE ?? zA)) / 2); if (z != null) hoehe = [z, z]; }
      const auf2 = (h: [number, number]) => (q: Punkt) => h[0] + (h[1] - h[0]) * Math.max(0, Math.min(1, ((q[0] - A[0]) * e[0] + (q[1] - A[1]) * e[1]) / breit));
      /** Höhen der Felder daneben, an die es mit mehr als 0.25 m Absatz stiesse. */
      const absatz = (h: [number, number]) => felderZ.flatMap(f => [...r.filter(q => f.r.some((x, i) => abstandPunktStrecke(q, x, f.r[(i + 1) % 4]) < HOF_RAND)), ...f.r.filter(q => r.some((x, i) => abstandPunktStrecke(q, x, r[(i + 1) % 4]) < HOF_RAND))].flatMap(q => (Math.abs(auf2(h)(q) - f.z(q)) > 0.25 ? [f.z(q)] : [])));
      if (hoehe && zA != null) { const st = absatz(hoehe); if (st.length) { const z = laengs ? null : niveau(ganz, st[0]); hoehe = z != null && !absatz([z, z]).length ? [z, z] : null; } }
      if (budget >= flaeche && s > breit - 0.05 && hoehe != null && passt(r, freiS, 0.25) && (!vor || passt(vor, freiS, 0.25)) && plaetzeF.every(p => kaumGemeinsam(r, p, 0.05)) && !u.amWeg?.(r, auf2(hoehe)) && !u.vorGlas?.(r, auf2(hoehe))) {
        plaetzeF.push(r); felderZ.push({ r, z: auf2(hoehe) }); einebnen(r, ...hoehe); if (vor) { zufahrt.push(vor); einebnen(vor, ...hoehe); }
        if (laengs) laengsN++;
        budget -= flaeche; belegt += breit; x += breit;
      } else x += 0.25;
    }
  }

  // 3. Ein Parkhof, wo keine Tiefgarage geht: eine oder zwei Reihen an einer Fahrgasse, mit einer Zufahrt, die wirklich hinkommt. Passt
  // die Gasse von 6.50 m nicht, eine von 5.00 m mit breiteren Feldern.
  if (!unter && plaetzeF.length < noetig && einfahrten.length) {
    // Neben einem Feld an der Strasse auf anderer Höhe braucht der Hof Platz für eine Mauer (Uster: 0.10 m daneben, 0.97 m tiefer, nichts dazwischen).
    const daneben = (r: Punkt[], z: number) => felderZ.some(f => f.r.some((a, i) => r.some((q, j) => Math.min(abstandPunktStrecke(q, a, f.r[(i + 1) % 4]), abstandPunktStrecke(a, q, r[(j + 1) % r.length])) < HOF_RAND && Math.abs(z - f.z(abstandPunktStrecke(a, q, r[(j + 1) % r.length]) < HOF_RAND ? a : q)) > 0.25)));
    const freiHof = [ohne(frei0, plaetzeF.map(p => [p])), ...(felderZ.length ? [ohne(frei0, plaetzeF.map(p => [groesser(p, HOF_RAND + 0.02)]))] : [])];
    let best: { z: number | null; felder: Punkt[][]; weg: Fahrt; hof: Punkt[]; m2: number } | null = null;
    // Auch parallel zur Strasse: neben einem schräg stehenden Haus ist das oft der längere Hof.
    const quer = strasse.reduce<(typeof strasse)[number] | null>((a, g) => (!a || g.laenge > a.laenge ? g : a), null), wS = quer ? Math.atan2(quer.b[1] - quer.a[1], quer.b[0] - quer.a[0]) : richtung;
    for (const frei of freiHof) for (const F of [FELD, FELD_ENG]) for (const w of [richtung, richtung + Math.PI / 2, ...(Math.abs(Math.sin(2 * (wS - richtung))) > 0.05 ? [wS, wS + Math.PI / 2] : [])]) {
      if (best && best.felder.length >= noetig - plaetzeF.length) break;
      const r = mindestRechteck(frei, w, 60, 2 * F.laenge + F.gasse, F.laenge + F.gasse);
      if (!r) continue;
      const doppel = r.tiefe >= 2 * F.laenge + F.gasse - 1e-6, offen = noetig - plaetzeF.length;
      const e: Punkt = [Math.cos(w), Math.sin(w)], n: Punkt = [-e[1], e[0]], ecke = auf(r.mitte, e, -r.laenge / 2, n, -r.tiefe / 2);
      // Die Reihe liegt gegenüber der Strasse, die Gasse zur Zufahrt hin.
      for (const s of doppel ? [0] : [0, 1]) for (const ende of [0, 1]) {
        const reihen = doppel ? [0, F.laenge + F.gasse] : [s ? F.gasse : 0], yG = doppel ? F.laenge + F.gasse / 2 : s ? F.gasse / 2 : F.laenge + F.gasse / 2;
        const anzahl = Math.min(Math.floor(r.laenge / F.breite), Math.ceil(offen / reihen.length)), L = anzahl * F.breite, x0 = ende ? r.laenge - L : 0;
        const tor = auf(ecke, e, ende ? r.laenge : 0, n, yG);
        const f = reihen.flatMap(y => Array.from({ length: anzahl }, (_, i) => { const x = x0 + i * F.breite; return [auf(ecke, e, x, n, y), auf(ecke, e, x + F.breite, n, y), auf(ecke, e, x + F.breite, n, y + F.laenge), auf(ecke, e, x, n, y + F.laenge)]; })).slice(0, offen);
        if (best && best.felder.length > f.length) continue;
        const platte = [auf(ecke, e, x0, n, yG - F.gasse / 2), auf(ecke, e, x0 + L, n, yG - F.gasse / 2), auf(ecke, e, x0 + L, n, yG + F.gasse / 2), auf(ecke, e, x0, n, yG + F.gasse / 2)];
        // Hof und Felder liegen auf einer Ebene; an ihr endet die Zufahrt.
        const zH = niveau([...f.flat(), ...platte]);
        if (zH == null || [...f, platte].some(r => u.vorGlas?.(r, () => zH) || daneben(r, zH))) continue;
        const weg = zufahrtZu(tor, ende ? e : [-e[0], -e[1]], hoehen([tor]).length ? zH : null, undefined, platte);
        if (!weg) continue;
        const m2 = f.length * F.breite * F.laenge + L * F.gasse + flaecheMass(weg.flaeche.map((q): Flaeche[number] => [q]));
        if (m2 > budget || (best && (best.felder.length > f.length || (best.felder.length === f.length && best.m2 <= m2)))) continue;
        best = { z: zH, felder: f, weg, hof: platte, m2 };
      }
    }
    if (best) { hof = true; for (const f of [...best.felder, best.hof]) einebnen(f, best.z); plaetzeF.push(...best.felder); profil = best.weg.profil; zufahrt.push(best.hof, ...best.weg.flaeche); budget -= best.m2; }
  }

  if (unter && plaetzeF.length + unter < noetig) warum = 'die Tiefgarage fasst neben ihrer Rampe nicht mehr';
  const ueberWeg = strasse.length > 0 && !strasse.some(g => g.art === 'strasse'), recht = plaetzeF.length + unter > 0 && !strasse.length ? ' Die Einfahrt führt über Nachbarland: dafür braucht es ein Fahrrecht im Grundbuch.' : '';
  if (!einfahrten.length) warum = 'die Parzelle stösst an keine Strasse und an keinen Weg, der sich befahren lässt (ab 3.00 m)';
  const oben = plaetzeF.length, plaetze = oben + unter;
  const teile = [oben ? `${oben} ${oben === 1 ? 'Parkplatz' : 'Parkplätze'} oberirdisch${hof ? ' mit Zufahrt 3.50 m' : ' an der Strasse'}${laengsN ? `, davon ${laengsN} längs` : ''}` : '',
    unter ? `Tiefgarage unter ${unterHaus.length ? `Hof und ${unterHaus.length === 1 ? unterHaus[0] : `${unterHaus.length} Häusern`}` : 'dem Hof'} (1.00 m von der Grenze, Annahme) mit ${unter} Plätzen, Rampe ${rampe.laenge.toFixed(0)} m bei höchstens 15 %, oben und unten ausgerundet, 2.30 m lichte Höhe, Zufahrt 3.50 m mit Kurven von 3.20 m Innenradius (VSS 40 291)${unterHaus.length ? '; Stützen und Decke darüber nicht bemessen' : ''}` : ''].filter(Boolean);
  if (zuSteil && !profil && plaetze < noetig) warum ||= 'eine Zufahrt mit höchstens 15 % findet auf dem Gelände keinen Weg, auch nicht mit 1.00 m Abtrag und 1.50 m Auftrag (Annahme)';
  const gefaelle = profil ? ` Die Zufahrt steigt höchstens ${Math.round(profil.neigung * 100)} % (Gelände darunter bis ${Math.round(profil.gelaende * 100)} %; ${profil.abgraben > 0.3 || profil.aufschuetten > 0.3 ? `bis ${Math.max(profil.abgraben, profil.aufschuetten).toFixed(1)} m abgegraben oder aufgeschüttet` : 'ohne grosse Erdarbeit'}).` : '';
  const misch = zufahrt.length ? flaecheMass(gemeinsam(zufahrt.map((z): Flaeche[number] => [z]), u.wege)) : 0;
  const satz = `${teile.length ? `${teile.join('; ')}: ` : ''}${plaetze} von ${noetig} verlangten Plätzen (${je.quelle})${plaetze < noetig ? `. ${noetig - plaetze} ${noetig - plaetze === 1 ? 'Platz bleibt' : 'Plätze bleiben'} offen: ${oben ? 'oberirdisch hat nicht mehr Platz' : 'oberirdisch hat keiner Platz'} neben Häusern, Gärten und Wegen, auf Land, das sich mit höchstens 1.00 m Abtrag und 1.50 m Auftrag einebnen lässt${warum ? `, und ${warum}` : ''}. ${u.kanton === 'SZ' ? 'Auf einem anderen Grundstück lösen oder ablösen, mit der Gemeinde klären' : 'Das Gesetz lässt eine tiefere Zahl nur auf Antrag zu (§ 243 PBG) und verlangt für fehlende Plätze eine Abgabe an die Gemeinde (§§ 246 und 247 PBG)'}` : ''}.${recht}${oben && ueberWeg ? ' Die Plätze liegen an einem Weg: ob er befahren werden darf, ist mit der Gemeinde zu klären.' : ''}${oben && !hof && u.kanton !== 'SZ' ? ' Pflichtplätze im Strassenabstand nur, wenn eine spätere Verlegung gesichert ist (§ 244 PBG).' : ''}${bewegt > 0.15 ? ` Felder eben, dafür bis ${bewegt.toFixed(1)} m abgegraben oder aufgeschüttet.` : ''}${gefaelle}${misch > 6 ? ' Fussweg und Zufahrt teilen sich ein Stück: als Mischfläche gestalten.' : ''}`;
  return {
    umriss, unterHaus, ...(unter ? { sohle: sohleG } : {}), plaetze, oberirdisch: oben, unterirdisch: unter, felder: plaetzeF, zufahrt, noetig, reihen, rampe, quelle: je.quelle, belegt: u.budget - budget,
    keller: { anzahl: wohnungen.length, m2: kellerM2, platz: kellerPlatz, gezeichnet: keller.length > 0 }, satz,
    ...(erde.length || profil ? { gelaende: [...erde, ...(profil ? wegGelaende(profil, PARK.zufahrt) : [])] } : {}), ...(profil ? { zufahrtNeigung: { belag: profil.neigung, gelaende: profil.gelaende }, zufahrtProfil: profil.punkte.map(q => ({ p: q.p, z: q.z })) } : {}),
  };

  /**
   * Die kürzeste Zufahrt von der Strasse zu einem Punkt, den das Auto in der Gegenrichtung von `hinaus` erreicht (Kopf der Rampe, Tor des
   * Hofs): mit befahrbaren Kurven (fahrt.ts), ganz auf dem Grundstück, 0.30 m neben jedem Haus. In `platte` darf es noch einlenken.
   */
  function zufahrtZu(ziel: Punkt, hinaus: Punkt, zZiel: number | null = zBei(ziel), hoechst = Infinity, platte: Punkt[] | null = null): Fahrt | null {
    if (!fahrland || fahrland.n !== plaetzeF.length) fahrland = { n: plaetzeF.length, f: ohne(grund, v.koerper.map(k => [groesser(k.geschosse[0].umriss, 0.3)]), u.vorplaetze, u.sitze ?? [], u.treppen ?? [], plaetzeF.map(p => [p])) };
    let best: Fahrt | null = null;
    const grenze = () => Math.min(hoechst, best?.l ?? Infinity, PARK.zufahrtHoechstens + 1e-6);
    // Geradeaus zur Strasse, oder erst ein Stück geradeaus und dann um die Kurve; im Hof darf die Kurve in der Gasse liegen.
    for (const vor of platte ? [0, 2.7, FAHRT.kurve.radius] : [0, 2.7, FAHRT.kurve.radius, 8]) {
      const z1 = auf(ziel, hinaus, vor, hinaus, 0);
      const orte = einfahrten.map(x => ({ ...x, d: Math.hypot(x.s[0] - z1[0], x.s[1] - z1[1]) })).sort((x, y) => x.d - y.d)
        .filter(({ s, d }) => d + vor < grenze() && (vor || platte || (d > 1e-6 && ((s[0] - ziel[0]) * hinaus[0] + (s[1] - ziel[1]) * hinaus[1]) / d >= Math.cos((FAHRT.kurve.abGrad * Math.PI) / 180)))).slice(0, 12);
      if (!orte.length) continue;
      // Mit etwas mehr Luft zuerst: der Bogen schneidet die Ecke, um die der Linienzug knickt.
      for (const luft of !vor && !platte ? [0.3] : [0.7, 0.3]) for (const [oi, w] of (!vor && !platte ? orte.map((x): Punkt[] => [ziel, x.s]) : u.fahren(z1, orte.map(x => x.s), luft)).entries()) {
        if (!w) continue;
        const { g, s } = orte[oi];
        const zug = (vor ? ohneKnick(w, ziel, hinaus) : [...w]).reverse(), ein = Math.hypot(zug[1][0] - zug[0][0], zug[1][1] - zug[0][1]) || 1;
        if (vor) zug.push(ziel);
        // Nicht streifend von der Strasse: das Auto biegt ein.
        if (Math.abs((zug[1][0] - zug[0][0]) * (g.b[1] - g.a[1]) - (zug[1][1] - zug[0][1]) * (g.b[0] - g.a[0])) / (ein * g.laenge) < PARK.einfahrt) continue;
        const spur = fahrspur(platte ? [...zug, auf(ziel, hinaus, -FAHRT.kurve.radius, hinaus, 0)] : zug);
        if (!spur) continue;
        const l = spur.laenge - (platte ? FAHRT.kurve.radius : 0);
        if (l >= grenze() || (!platte && l < FAHRT.einfahrt.bis)) continue;
        // Höhe um Höhe entlang der ganzen Zufahrt, nicht nur an ihren Enden (Dietlikerstrasse 50: eine Senke dazwischen, bis 60 %).
        const mitte = platte ? bisLaenge(spur.mitte, l) : spur.mitte, zs = zBei(s), profil = zs != null && zZiel != null ? wegprofil(mitte, p => zBei(p)!, zs, zZiel, { ...ZUFAHRT, fest: u.wegHoehe, wunsch: u.wunsch }, false) : null;
        if (zs != null && zZiel != null && !profil) { zuSteil = true; continue; }
        // An der Strasse darf die schräge Kante des Streifens in den Strassenraum ragen, sonst nirgends hinaus.
        const e1: Punkt = [2.6, 2.6], amRand: Flaeche = [[[[s[0] - e1[0], s[1] - e1[1]], [s[0] + e1[0], s[1] - e1[1]], [s[0] + e1[0], s[1] + e1[1]], [s[0] - e1[0], s[1] + e1[1]]]]];
        const flaeche = spur.flaeche.map((q): Flaeche[number] => [q]);
        if (flaecheMass(gemeinsam(flaeche, haeuserF)) > 0.02 || flaecheMass(ohne(flaeche, fahrland.f, amRand, ...(platte ? [[[platte]] as Flaeche] : []))) > 0.4) continue;
        // Führt die Zufahrt über die Strasse des Nachbarn, endet sie an der Grenze: ihre schräge Kante lag dort bis 0.50 m auf seinem Land (Maur, 1.3 m²).
        const gezeichnet = platte ? spur.flaeche.filter(q => flaecheMass(ohne([[q]], [[platte]])) > 0.05) : spur.flaeche;
        best = { flaeche: 'art' in g && g.art === 'nachbar' ? gezeichnet.flatMap(q => gemeinsam([[q]], v.baufeld.grundstueck).map(t => t[0])) : gezeichnet, l, profil };
      }
    }
    return best;
  }
  /** Die Rampe als Körper: Fahrbahn, Mauern bis zum Gelände, Tor am Fuss. */
  function rampenKoerper(kopf: Punkt, fuss: Punkt, h: number): Rampenkoerper {
    const l = Math.hypot(fuss[0] - kopf[0], fuss[1] - kopf[1]), n = Math.ceil(l), z0 = zKopf(kopf) ?? 0;
    const punkte = Array.from({ length: n + 1 }, (_, i) => { const p: Punkt = [kopf[0] + ((fuss[0] - kopf[0]) * i) / n, kopf[1] + ((fuss[1] - kopf[1]) * i) / n], z = z0 - rampenTiefe(h, (l * i) / n); return { p, z, oben: Math.max(z, zBei(p) ?? z0) }; });
    return { kopf, fuss, breite: RAMPE.breite, wand: FAHRT.wand, punkte, tor: { mitte: fuss, breite: RAMPE.breite, unten: z0 - h, licht: FAHRT.licht } };
  }
}
/**
 * Liegen zwei Knicke hinter dem Kopf so nah beieinander, dass zwei Bögen nicht hineinpassen, fährt das Auto einen: der erste rückt dorthin,
 * wo die Verlängerung des nächsten geraden Stücks die Achse der Rampe trifft.
 */
function ohneKnick(w: Punkt[], ziel: Punkt, hinaus: Punkt): Punkt[] {
  if (w.length < 3 || Math.hypot(w[1][0] - w[0][0], w[1][1] - w[0][1]) > 8) return [...w];
  const d: Punkt = [w[1][0] - w[2][0], w[1][1] - w[2][1]], n = hinaus[0] * d[1] - hinaus[1] * d[0];
  if (Math.abs(n) < 0.2 * Math.hypot(d[0], d[1])) return [...w];
  const t = ((w[2][0] - ziel[0]) * d[1] - (w[2][1] - ziel[1]) * d[0]) / n;
  return t > 1 && t < 12 ? [auf(ziel, hinaus, t, hinaus, 0), ...w.slice(2)] : [...w];
}
/** Eine geprüfte Zufahrt: ihre Fläche, Länge und Höhen von der Strasse her. */
interface Fahrt { flaeche: Punkt[][]; l: number; profil: Wegprofil | null }
/** Ein Linienzug, nach `l` Metern abgeschnitten. */
function bisLaenge(zug: Punkt[], l: number): Punkt[] {
  const aus = [zug[0]];
  for (let i = 1; i < zug.length; i++) { const d = Math.hypot(zug[i][0] - zug[i - 1][0], zug[i][1] - zug[i - 1][1]); if (d >= l) { aus.push([zug[i - 1][0] + ((zug[i][0] - zug[i - 1][0]) * l) / d, zug[i - 1][1] + ((zug[i][1] - zug[i - 1][1]) * l) / d]); break; } aus.push(zug[i]); l -= d; }
  return aus;
}
/** Nach dem Fuss einer Rampe längs der Garage: so weit schwenkt das Auto in die Fahrgasse daneben, Meter (Annahme: zwei Bögen mit dem Radius der Kurve). */
const SCHWENK = 9;
/** Mitten der Fahrgassen quer durch eine Garage dieser Tiefe, von ihrer Mitte aus; einreihige Garagen gespiegelt auch. */
export function gassenMitten(tiefe: number): number[] {
  const doppel = 2 * FELD.laenge + FELD.gasse, d = Math.floor(tiefe / doppel + 1e-9), y = Array.from({ length: d }, (_, i) => i * doppel + doppel / 2);
  if (tiefe - d * doppel >= FELD.laenge + FELD.gasse - 1e-9) y.push(d * doppel + FELD.laenge + FELD.gasse / 2, d * doppel + FELD.gasse / 2);
  return y.flatMap(x => [x - tiefe / 2, tiefe / 2 - x]);
}
