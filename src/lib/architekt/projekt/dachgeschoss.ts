/**
 * Das Dachgeschoss unter dem Schrägdach (24. Dezember, Julian zu Kloten, Lindengartenstrasse 6: «so baut kein
 * Schwein»). Vorher plante das Projekt dort das zurückversetzte Attika mit senkrechten Wänden und 2.70 m Raumhöhe,
 * gezeichnet war ein Satteldach darüber: am Rand der gezählten Zimmer war es unter der Schräge 1.60 m hoch, und die
 * Fenster des Plans standen in keiner Ansicht. Seither gilt eine Rechnung für Plan, Fläche und Zeichnung.
 *
 *   Kniestock     0.90 m, gemessen 0.40 m hinter der Fassade: so viel lässt § 275 Abs. 2 PBG (Fassung bis 28. Februar
 *                 2017) einem Dachgeschoss, die neue Fassung 1.50 m in der Fassadenflucht. Das Mass bis Oberkante Dach
 *                 (Annahme, die vorsichtige Lesart), an der Fassade also 0.90 m weniger 0.40 m × tan der Neigung.
 *                 Ohne Wohnräume liegt das Dach auf der Decke: Kniestock gleich Dicke des Dachs.
 *   Dach          0.40 m dick, senkrecht gemessen (DACH_AUFBAU, Annahme).
 *   Räume         beginnen, wo es unter dem Dach 1.50 m hoch ist (Annahme wie bestand-anbau.ts), und reichen nur so
 *                 weit, dass 2.40 m (Kernzone 2.30 m) über der halben Bodenfläche vorhanden sind (§ 304 PBG).
 *   Fenster       im Giebel unter der Schräge, sonst Lukarnen; was zum Zehntel der Bodenfläche fehlt, als Dachflächenfenster.
 *   Aussenraum    Loggia im Giebel oder Dacheinschnitt an der Traufe (`EINSCHNITT`), nie ein Balkon vor dem Giebel.
 *   Aufbauten     Lukarnen und Einschnitte zusammen höchstens so breit, wie die Bauordnung es sagt (`baurecht.ts`,
 *                 `dachaufbau`): Kloten Art. 20 ein Drittel, in den zweigeschossigen Wohnzonen die Hälfte, Maur Art. 39
 *                 Abs. 4 die Hälfte; sonst ein Drittel (§ 292 PBG). Einschnitte nur, wo die Bauordnung sie nennt.
 */
import { DACH_AUFBAU } from '../anbau-raeume';
import { rechteckM2 } from './raum';
import type { Dachraum, Fenster, Haus, Quelle, Raum, Rechteck, Seite } from './typen';

export const DG = { kniestock: 0.9, hinter: 0.4, licht: 1.5, tiefeMin: 3.4 } as const;
/** Lukarne: Breite und Höhe der Front, Front über der Traufe, First über der Front, Vorstand des Dächleins, Anteil an der Fassade. */
export const LUKARNE = { breite: 1.4, hoehe: 1.35, ueberTraufe: 0.25, first: 0.45, vorstand: 0.12, anteil: 1 / 3, abstand: 0.8, rahmen: 0.12, bruestung: 0.15, sturz: 0.12 };
/**
 * Quergiebel (Zwerchhaus): die Fassade geht über die Traufe hinaus und endet in einem eigenen Giebel. Er steht über dem Wohnen an der besonnten Traufe und
 * ersetzt dort die einzelnen Lukarnen; der Raum reicht bis an die Fassade. Ein Dachaufbau: mit Lukarnen und Einschnitten zusammen höchstens so breit, wie die
 * Bauordnung es sagt. Breiten, Höhe seiner Wand über dem Boden, Höhe des Glases (bis zum Boden, mit Geländer), Mauer neben dem Glas, Vorstand und Dicke des
 * Dachs, Abstand unter dem First (Annahmen; ob ein Aufbau in der Flucht der Fassade stehen darf, ist mit dem Bauamt zu klären).
 */
export const QUERGIEBEL = { breiten: [4.2, 3.9, 3.6, 3.3, 3.0], wand: 2.45, glas: 2.1, glasBreit: 2.7, neben: 0.45, vorstand: 0.3, dicke: 0.25, unterFirst: 0.15, /** So viel Baumasse bringt einer höchstens, m³. */ m3: 18 } as const;
/** So breit steht ein Aufbau auf der Dachfläche, Meter. */
export const aufbauBreite = (f: Pick<Fenster, 'quergiebel'>) => (f.quergiebel ? f.quergiebel[1] - f.quergiebel[0] : LUKARNE.breite);
/** Dachflächenfenster: Breite und Länge in der Schräge, Unterkante so hoch über dem Boden (Annahme). */
export const DACHFENSTER = { breite: 1.14, laenge: 1.6, unten: 1.0 };
/**
 * Dacheinschnitt: das Dach steht vorne als Brüstung 1.00 m über dem Boden (SIA 358), hinten hat die Glastür 2.10 m unter
 * Sturz und Dach (0.50 m). Breite nach der Tür, Tiefe folgt aus der Neigung (Annahmen).
 */
export const EINSCHNITT = { bruestung: 1.0, tuer: 2.1, ueberTuer: 0.5, breiten: [3.3, 3.0, 2.7, 2.4] } as const;
/** Wo der Einschnitt beginnt und wo sein Glas steht, Meter hinter der Fassade. */
export const einschnittTiefe = (r: Pick<Dachraum, 'kniestock' | 'neigung'>): [number, number] => [Math.max(0.4, (EINSCHNITT.bruestung - r.kniestock) / tan(r.neigung)), (EINSCHNITT.tuer + EINSCHNITT.ueberTuer - r.kniestock) / tan(r.neigung)];
/** Schachtkopf des Lifts über seinem obersten Boden, wo er bis ins Dachgeschoss fährt: ein kleiner technischer Aufbau (Annahme 3.40 m). */
export const SCHACHTKOPF = 3.4;
const FENSTER_LUKARNE = { breite: LUKARNE.breite - 2 * LUKARNE.rahmen, hoehe: LUKARNE.hoehe - LUKARNE.bruestung - LUKARNE.sturz };

export const DG_QUELLE: Quelle = { art: 'Gesetz', text: '§ 275 Abs. 2 PBG ZH (Kniestock bis 0.90 m, 0.40 m hinter der Fassade; neue Fassung 1.50 m), § 281 (Firsthöhe unter 45°), § 292 (Dachaufbauten höchstens ein Drittel, neue Fassung die Hälfte, wo die Bauordnung nichts sagt), § 304 (2.40 m über der halben Bodenfläche)' };

const tan = (grad: number) => Math.tan((grad * Math.PI) / 180);

/** Kniestock an der Fassade: Oberkante Dach über dem Boden des Dachgeschosses, Meter. */
export function kniestockAnFassade(neigung: number, bewohnt: boolean): number {
  return bewohnt ? Math.max(DACH_AUFBAU, DG.kniestock - DG.hinter * tan(neigung)) : DACH_AUFBAU;
}

/** Kniestock eines Hauses: wie geplant; ohne geplanten Dachraum aus Neigung und Dachgeschoss. */
export function kniestockVon(h: Pick<Haus, 'grundrisse' | 'gestalt' | 'dachraum'>): number {
  if (!h.gestalt || h.gestalt.dach === 'flach' || !h.gestalt.neigung) return 0;
  return h.dachraum?.kniestock ?? h.gestalt.knie ?? kniestockAnFassade(h.gestalt.neigung, h.grundrisse.some(g => g.geschoss.art === 'attika'));
}

/** Lichte Höhe im Dachraum, `d` Meter hinter der Traufwand (aussen gemessen). */
export const lichtBei = (r: Pick<Dachraum, 'kniestock' | 'neigung'>, d: number) => r.kniestock + tan(r.neigung) * d - DACH_AUFBAU;

/** Abstand eines Orts von der nächsten Traufe (und vom Walm), aussen gemessen: quer zum First, ob er längs oder quer zum Haus läuft. */
export const vonTraufe = (r: Pick<Dachraum, 'quer' | 'walmEnden'>, haus: { laenge: number; tiefe: number }, x: number, y: number) => r.quer ? Math.min(x, haus.laenge - x) : Math.min(y, haus.tiefe - y, r.walmEnden[0] ? x : Infinity, r.walmEnden[1] ? haus.laenge - x : Infinity);
/** An welchen Seiten das Dach seine Traufen hat und an welchen seine Giebel. */
export const traufSeiten = (r: { quer?: true } | null | undefined): [Seite, Seite] => (r?.quer ? ['ende', 'anfang'] : ['vorn', 'hinten']);
export const giebelSeiten = (r: { quer?: true } | null | undefined): [Seite, Seite] => (r?.quer ? ['hinten', 'vorn'] : ['anfang', 'ende']);

/**
 * Stehhöhe unter der Schräge, Meter: so hoch ist es über jeder Tür in ihrer ganzen Breite und vor jeder Küchenzeile, 0.60 m tief
 * (Annahme: übliches lichtes Türmass; Abnahme 25. Dezember: Zimmertüren mit 1.55 m lichter Höhe an der Neubrunnenstrasse).
 */
export const STEHHOEHE = 2.0;
export interface Hoch { /** Für das Gedächtnis der Suche: dieselbe Schräge am selben Ort. */ key: string; bei: (x: number, y: number) => number; hoch: (r: Rechteck) => boolean }
export function hochVon(dr: Dachraum, haus: { laenge: number; tiefe: number }): Hoch {
  const bei = (x: number, y: number) => lichtBei(dr, vonTraufe(dr, haus, x, y));
  const hoch = (r: Rechteck) => Math.min(bei(r.x0, r.y0), bei(r.x1, r.y0), bei(r.x0, r.y1), bei(r.x1, r.y1)) >= STEHHOEHE - 1e-6;
  return { key: dr.quer ? [dr.neigung, dr.kniestock, 'quer', haus.laenge].join() : [dr.neigung, dr.kniestock, haus.tiefe, ...dr.walmEnden.map((w, i) => (w ? (i ? haus.laenge : 0) : 'g'))].join(), bei, hoch };
}

/**
 * Der Dachraum eines Hauses: wie weit hinter der Traufwand die Räume beginnen. `walm`: Zahl der abgewalmten Enden.
 * null, wenn unter der Schräge keine 3.40 m Tiefe bleiben (darunter gibt es keinen Grundriss, raeume.ts): dann ist es
 * ein Estrich und zählt nicht.
 */
export function dachraum(o: { neigung: number; art: 'sattel' | 'walm'; walmEnden: [boolean, boolean]; laenge: number; tiefe: number; raumhoehe: number; kniestockMax?: number | null; quer?: boolean }): Dachraum | null {
  // Liegt der First quer, spannt das Dach über die Länge des Hauses: dieselbe Rechnung mit vertauschten Seiten.
  if (o.quer) { const r = dachraum({ ...o, quer: false, laenge: o.tiefe, tiefe: o.laenge, art: 'sattel', walmEnden: [false, false] }); return r && { ...r, quer: true }; }
  const t = tan(o.neigung), n = Number(o.walmEnden[0]) + Number(o.walmEnden[1]);
  const kniestock = Math.min(kniestockAnFassade(o.neigung, true), o.kniestockMax ?? Infinity);
  if (kniestock < DACH_AUFBAU - 1e-9) return null;
  const d = (licht: number) => Math.max(0, (licht + DACH_AUFBAU - kniestock) / t);
  const flaeche = (x: number) => Math.max(0, o.laenge - n * x) * Math.max(0, o.tiefe - 2 * x);
  const hoch = flaeche(d(o.raumhoehe));
  let rand = d(DG.licht);
  while (o.tiefe - 2 * rand >= DG.tiefeMin && hoch < 0.5 * flaeche(rand) - 1e-3) rand += 0.02;
  if (o.tiefe - 2 * rand < DG.tiefeMin) return null;
  return { neigung: o.neigung, art: o.art, walmEnden: o.walmEnden, kniestock, rand, anteilHoch: hoch / flaeche(rand), raumhoehe: o.raumhoehe, lichtRand: kniestock + t * rand - DACH_AUFBAU, lichtFirst: kniestock + (t * o.tiefe) / 2 - DACH_AUFBAU };
}

/** Oberkante einer Öffnung im Giebel von y0 bis y1: 0.15 m unter dem Dach, höchstens 2.40 m. */
export const giebelOben = (dr: Dachraum, tiefe: number, y0: number, y1: number) =>
  Math.min(2.4, Math.floor((Math.min(...[y0, y1].map(y => lichtBei(dr, Math.min(y, tiefe - y)))) - 0.15) * 20) / 20);

/** Wo im Dachgeschoss schon Lukarnen, Einschnitte und Dachfenster sitzen, je Traufseite, und wie viele Meter Aufbau noch frei sind. */
export interface DachBelegung { sitz: Record<'vorn' | 'hinten', [mitte: number, halb: number][]>; frei: Record<'vorn' | 'hinten', number> }
/** `fugen`: wo an der Traufe ein anderer Teil quer ansteht (Winkel). Sein Dach läuft dort in dieses hinein, und was dahinter läge, sähe niemand. */
export const neueBelegung = (laenge: number, anteil: number = LUKARNE.anteil, fugen: { seite: Seite; von: number; bis: number }[] = []): DachBelegung => ({ sitz: { vorn: vorFuge(fugen, 'vorn'), hinten: vorFuge(fugen, 'hinten') }, frei: { vorn: laenge * anteil, hinten: laenge * anteil } });
export const kopieBelegung = (b: DachBelegung): DachBelegung => ({ sitz: { vorn: [...b.sitz.vorn], hinten: [...b.sitz.hinten] }, frei: { ...b.frei } });
const vorFuge = (fugen: { seite: Seite; von: number; bis: number }[], s: Seite): [number, number][] => fugen.filter(f => f.seite === s).map(f => [(f.von + f.bis) / 2, (f.bis - f.von) / 2]);
/** Zwischen zwei Lukarnen 0.80 m Dach, neben Einschnitt und Dachflächenfenster 0.40 m (Annahme). */
const abstandFrei = (bel: DachBelegung, s: 'vorn' | 'hinten', x: number, halb: number) => bel.sitz[s].every(([q, h]) => Math.abs(q - x) >= h + halb + (h === LUKARNE.breite / 2 && halb === h ? LUKARNE.abstand : 0.4) - 1e-9);

/**
 * Schneidet einen Dacheinschnitt an der Traufe `seite` aus dem Wohnen: aussen reicht er über die Abseitenwand hinaus bis
 * zur Brüstung im Dach, innen kostet er nur das Stück bis zum Glas. Bevorzugt über den Achsen darunter. Gibt die Räume
 * neu zurück, null, wo er keinen Platz hat (Front, Anteil der Fassade, Türen). `rest`: so viele Meter Aufbau bleiben.
 */
export function einschnittSetzen(raeume: Raum[], tueren: Rechteck[], minWohnen: number, band: Rechteck, seite: 'vorn' | 'hinten', dr: Dachraum, haus: { laenge: number; tiefe: number }, bel: DachBelegung, achsen: Record<'vorn' | 'hinten', number[]>): Raum[] | null {
  const wek = raeume.find(r => r.art === 'wohnen');
  if (!wek || raeume.some(r => r.art === 'loggia')) return null;
  const [t0, t1] = einschnittTiefe(dr), WL = 0.12, vorn = seite === 'vorn', q = (x0: number, x1: number, a: number, b: number): Rechteck => ({ x0, x1, y0: vorn ? haus.tiefe - b : a, y1: vorn ? haus.tiefe - a : b });
  const front = stuecke(wek.teile.filter(t => Math.abs(vorn ? t.y1 - band.y1 : t.y0 - band.y0) < 0.01).map(t => [t.x0, t.x1])), am = vorn ? haus.tiefe - band.y1 : band.y0;
  // Der Einschnitt muss bis hinter die Abseitenwand reichen; sonst läge das Glas vor dem Raum.
  if (t1 < am + 0.2) return null;
  // Ist die Front nur wenig breiter als eine Terrasse, nimmt sie die ganze: sonst bliebe daneben eine Nische ohne Nutzen.
  const lagenB = [...front.filter(([a, z]) => z - a >= 2.4 - 1e-6 && z - a <= 3.9).map(q => ({ b: q[1] - q[0], q })), ...EINSCHNITT.breiten.flatMap(b => front.map(q => ({ b, q })))];
  for (const { b, q: [a, z] } of lagenB) if (b <= bel.frei[seite] + 1e-9) {
    if (z - a < b - 1e-6) continue;
    const lagen = [...achsen[seite], a + b / 2, z - b / 2, (a + z) / 2].filter(m => m - b / 2 >= a - 1e-6 && m + b / 2 <= z + 1e-6);
    for (const m of lagen) {
      const x0 = m - b / 2, x1 = m + b / 2, vor = x0 - a, nach = z - x1;
      if ([vor, nach].some(l => l > 0.01 && l < 0.9 + WL) || x0 < 0.6 || x1 > haus.laenge - 0.6) continue;
      if (!abstandFrei(bel, seite, m, b / 2)) continue;
      const weg = q(vor > 0.01 ? x0 - WL : x0, nach > 0.01 ? x1 + WL : x1, am, t1 + WL), dahinter = q(x0, x1, t1 + WL, t1 + WL + 1.2);
      if (ueberdeckt(dahinter, wek.teile) < 0.99 || ueberdeckt(weg, wek.teile) < 0.99) continue;
      if (tueren.some(d => d.x0 < weg.x1 + 0.1 && d.x1 > weg.x0 - 0.1 && d.y0 < weg.y1 + 0.7 && d.y1 > weg.y0 - 0.7)) continue;
      const teile = wek.teile.flatMap(t => minus(t, weg)), m2 = teile.reduce((s, t) => s + rechteckM2(t), 0);
      if (m2 < minWohnen) continue;
      const l = q(x0, x1, t0, t1);
      bel.frei[seite] -= b;
      bel.sitz[seite].push([m, b / 2]);
      const gy = vorn ? l.y0 : l.y1, g = 0.3, oeffnung: Fenster = { a: [x0 + g, gy], b: [x1 - g, gy], seite: 'loggia', zu: seite, blick: seite, flaeche: (b - 2 * g) * EINSCHNITT.tuer, oben: EINSCHNITT.tuer, dach: 'einschnitt' };
      return [...raeume.filter(r => r !== wek), { ...wek, teile, m2, umriss: [], fenster: [oeffnung], fassaden: [] }, { art: 'loggia', name: 'Dachterrasse', umriss: [[l.x0, l.y0], [l.x1, l.y0], [l.x1, l.y1], [l.x0, l.y1]], teile: [l], m2: rechteckM2(l), flaechenart: 'AF', fassaden: [], fenster: [], offen: [seite], einschnitt: seite }];
    }
  }
  return null;
}
const ueberdeckt = (r: Rechteck, teile: Rechteck[]) => teile.reduce((s, t) => s + Math.max(0, Math.min(r.x1, t.x1) - Math.max(r.x0, t.x0)) * Math.max(0, Math.min(r.y1, t.y1) - Math.max(r.y0, t.y0)), 0) / rechteckM2(r);
const minus = (p: Rechteck, q: Rechteck): Rechteck[] => {
  const x0 = Math.max(p.x0, q.x0), x1 = Math.min(p.x1, q.x1), y0 = Math.max(p.y0, q.y0), y1 = Math.min(p.y1, q.y1);
  if (x1 - x0 < 1e-6 || y1 - y0 < 1e-6) return [p];
  return [{ ...p, x1: x0 }, { ...p, x0: x1 }, { ...p, x0, x1, y1: y0 }, { ...p, x0, x1, y0: y1 }].filter(r => r.x1 - r.x0 > 1e-6 && r.y1 - r.y0 > 1e-6);
};

/** Bis zu dieser Neigung trägt eine Lukarne ein flaches Blechdach von dieser Stärke, darüber ein Satteldächlein (dach.ts). */
export const LUKARNE_FLACH_BIS = 35, LUKARNE_BLECH = 0.14;
/**
 * So weit bleibt ein Aufbau von der Hausecke unter einem Walm: seine obere Kante liegt dann noch auf der Dachfläche der Traufseite. Mit festen 1.00 m
 * zeichnete der Plan fünf Dachfenster und das Dach vier (zehnte Abnahme): was über den Grat ragt, setzt dach.ts nicht.
 */
export function vomGrat(dr: Pick<Dachraum, 'neigung' | 'kniestock'>, art: 'lukarne' | 'dachfenster'): number {
  const t = tan(dr.neigung);
  return art === 'lukarne' ? (LUKARNE.ueberTraufe + LUKARNE.hoehe + (dr.neigung < LUKARNE_FLACH_BIS ? LUKARNE_BLECH : LUKARNE.first)) / t + LUKARNE.vorstand + 0.01
    : (DACHFENSTER.unten + 0.4 - dr.kniestock) / t + DACHFENSTER.laenge / Math.hypot(1, t) + 0.01;
}

/**
 * Die Fenster eines Raums unter dem Dach, statt der Fenster in einer senkrechten Aussenwand (regeln.ts `fensterSetzen`):
 * im Giebel mit beiden oberen Ecken unter der Schräge und nur neben einer Fuge (`fugen`: dort steht das andere Haus davor), an der Traufseite Lukarnen auf den Achsen der Fenster darunter.
 */
export function dachFenster(r: Raum, dr: Dachraum, band: Rechteck, haus: { laenge: number; tiefe: number }, bel: DachBelegung, achsen: Record<'vorn' | 'hinten', number[]>, fugen: { seite: Seite; von: number; bis: number }[] = []): void {
  if (dr.quer) return querFenster(r, dr, band, haus, bel, fugen);
  const wohn = r.art === 'wohnen' || r.art === 'zimmer', treppe = r.art === 'treppenhaus';
  // Das Glas zur Loggia im Giebel bleibt, so hoch, wie die Schräge es dort lässt.
  const aus: Fenster[] = r.fenster.filter(f => f.seite === 'loggia').map(f => {
    if (f.dach === 'einschnitt') return f;
    const w = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]), oben = giebelOben(dr, haus.tiefe, Math.min(f.a[1], f.b[1]), Math.max(f.a[1], f.b[1]));
    return { ...f, oben, flaeche: w * oben };
  });
  const licht = (y: number) => lichtBei(dr, Math.min(y, haus.tiefe - y));
  // Giebel: die Mitte so nah am First, wie die Wand des Raums es erlaubt; Brüstung 0.90 m, im Wohnen raumhoch.
  for (const seite of ['anfang', 'ende'] as const) {
    if (dr.walmEnden[seite === 'anfang' ? 0 : 1]) continue;
    const x = seite === 'anfang' ? band.x0 : band.x1;
    // Räume aus mehreren Rechtecken: zusammenhängende Wandstücke am Giebel gelten als eine Wand.
    const wand = stuecke(r.teile.filter(t => Math.abs((seite === 'anfang' ? t.x0 : t.x1) - x) < 0.01).map(t => [t.y0, t.y1]));
    // Wo das Haus an ein anderes stösst, hat der Raum hier kein Fenster (index.ts, Fuge).
    if (!r.fenster.some(f => f.seite === seite)) continue;
    for (const [y0, y1] of fugen.filter(f => f.seite === seite).reduce((l, f) => l.flatMap(([a, b]): [number, number][] => ([[a, Math.min(b, f.von - 0.1)], [Math.max(a, f.bis + 0.1), b]] as [number, number][]).filter(q => q[1] - q[0] > 1e-6)), wand)) {
      // Unter dem First breit, daneben höchstens 1.40 m: ein breites Glas stiesse dort an die Schräge.
      const first = y0 < haus.tiefe / 2 - 0.5 && y1 > haus.tiefe / 2 + 0.5;
      const breit = wohn ? (first ? 2.4 : 1.4) : treppe ? 0.9 : 0.6;
      // Das Treppenhaus am Geschosspodest (vorn), wie in den Geschossen darunter.
      const a0 = treppe ? Math.max(y0, y1 - 1.6) : y0;
      for (let w = Math.min(breit, y1 - a0 - 0.6); w >= 0.6 - 1e-9; w -= 0.1) {
        const m = treppe ? (a0 + y1) / 2 : Math.max(y0 + 0.3 + w / 2, Math.min(y1 - 0.3 - w / 2, haus.tiefe / 2));
        const oben = Math.min(2.4, Math.floor((Math.min(licht(m - w / 2), licht(m + w / 2)) - 0.15) * 20) / 20);
        // Raumhoch nur, wo das Glas auch hoch genug reicht; sonst mit Brüstung.
        const unten = r.art === 'wohnen' ? (oben >= 2.1 ? 0 : 0.6) : wohn || treppe ? 0.9 : 1.2;
        if (oben - unten < (wohn ? 1.1 : 0.6)) continue;
        aus.push({ a: [x, m - w / 2], b: [x, m + w / 2], seite, flaeche: w * (oben - unten), oben, dach: 'giebel' });
        break;
      }
    }
  }
  if (wohn) {
    // Zuerst Lukarnen über den Öffnungen darunter (gemeinsame Achsen), dann gleichmässig, dann in die Ecken des Raums, damit
    // daneben ein Dachflächenfenster Platz hat. Es gilt die erste Lage mit einem Zehntel der Bodenfläche (§ 302 PBG), sonst die hellste.
    const licht0 = aus.reduce((t, f) => t + f.flaeche, 0), soll = r.m2 / 10;
    let best: { neu: Fenster[]; bel: DachBelegung; m2: number } | null = null;
    for (const lage of ['achse', 'mitte', 'ecke'] as const) {
      const b = kopieBelegung(bel), neu: Fenster[] = [];
      const summe = () => licht0 + neu.reduce((t, f) => t + f.flaeche, 0);
      // An einer Traufe, an die ein anderes Haus stösst (nur bei querem First), liegt dessen Dach davor.
      const wand = (['vorn', 'hinten'] as const).filter(s => !fugen.some(f => f.seite === s)).flatMap(seite => { const y = seite === 'vorn' ? band.y1 : band.y0; return stuecke(r.teile.filter(t => Math.abs((seite === 'vorn' ? t.y1 : t.y0) - y) < 0.01).map(t => [t.x0, t.x1])).map(([x0, x1]) => ({ seite, x0, x1 })); });
      const stellen = (w: (typeof wand)[number], halb: number, art: 'achse' | 'mitte' | 'ecke' | 'raster'): number[] => {
        const h = halb + 0.1, len = w.x1 - w.x0, n = Math.max(1, Math.round(len / 3.6));
        const xs = art === 'achse' ? achsen[w.seite] : art === 'mitte' ? Array.from({ length: n }, (_, i) => w.x0 + (len * (i + 0.5)) / n) : art === 'ecke' ? [w.x0 + h, w.x1 - h] : Array.from({ length: Math.max(0, Math.floor((len - 2 * h) / 0.4)) }, (_, i) => w.x0 + h + 0.4 * (i + 1));
        // Unter einem Walm rückt die Ecke des Raums bis neben den Grat.
        if (art === 'ecke') { const g = vomGrat(dr, halb === LUKARNE.breite / 2 ? 'lukarne' : 'dachfenster') + halb; if (dr.walmEnden[0]) xs[0] = Math.max(xs[0], g); if (dr.walmEnden[1]) xs[1] = Math.min(xs[1], haus.laenge - g); }
        return xs.filter(x => x >= w.x0 + h - 1e-6 && x <= w.x1 - h + 1e-6);
      };
      const setzen = (seite: 'vorn' | 'hinten', x: number, art: 'lukarne' | 'dachfenster') => {
        const halb = art === 'lukarne' ? LUKARNE.breite / 2 : DACHFENSTER.breite / 2, y = seite === 'vorn' ? band.y1 : band.y0, br = art === 'lukarne' ? FENSTER_LUKARNE.breite : DACHFENSTER.breite;
        const [links, rechts] = dr.walmEnden.map(w => (w ? Math.max(1.0, vomGrat(dr, art)) : 1.0));
        if (!abstandFrei(b, seite, x, halb) || x - halb < links || x + halb > haus.laenge - rechts) return;
        if (art === 'lukarne') { if (b.frei[seite] < LUKARNE.breite - 1e-9) return; b.frei[seite] -= LUKARNE.breite; }
        b.sitz[seite].push([x, halb]);
        neu.push({ a: [x - br / 2, y], b: [x + br / 2, y], seite, flaeche: br * (art === 'lukarne' ? FENSTER_LUKARNE.hoehe : DACHFENSTER.laenge), dach: art });
      };
      for (const art of lage === 'achse' ? ['achse', 'mitte'] as const : [lage]) for (const w of wand) if (art === lage || !neu.some(f => f.dach === 'lukarne') || summe() < soll) for (const x of stellen(w, LUKARNE.breite / 2, art)) setzen(w.seite, x, 'lukarne');
      // Reicht es nicht: Dachflächenfenster in der Schräge.
      for (const art of ['mitte', 'ecke', 'achse', 'raster'] as const) for (const w of wand) for (const x of stellen(w, DACHFENSTER.breite / 2, art)) if (summe() < soll) setzen(w.seite, x, 'dachfenster');
      if (!best || summe() > best.m2 + 1e-9) best = { neu, bel: b, m2: summe() };
      if (summe() >= soll - 1e-9) { best = { neu, bel: b, m2: summe() }; break; }
    }
    aus.push(...best!.neu);
    bel.sitz = best!.bel.sitz; bel.frei = best!.bel.frei;
  }
  r.fenster = aus;
  r.fassaden = [...new Set(aus.filter(f => f.seite !== 'loggia').map(f => f.seite as Seite))];
}

/**
 * Dasselbe Dach, um 90° gedreht: der Raum wird gespiegelt (x und y getauscht), bekommt seine Fenster wie unter einem First längs des Hauses und
 * wird zurückgedreht. Lukarnen trägt ein Kopfbau keine: sein Licht kommt aus den zwei Giebeln, dazu Dachflächenfenster.
 */
function querFenster(r: Raum, dr: Dachraum, band: Rechteck, haus: { laenge: number; tiefe: number }, bel: DachBelegung, fugen: { seite: Seite; von: number; bis: number }[]): void {
  const D = (q: Rechteck): Rechteck => ({ x0: q.y0, x1: q.y1, y0: q.x0, y1: q.x1 }), S = { vorn: 'ende', hinten: 'anfang', anfang: 'hinten', ende: 'vorn' } as const, P = (p: [number, number]): [number, number] => [p[1], p[0]];
  const um = (f: Fenster): Fenster => ({ ...f, a: P(f.a), b: P(f.b), seite: f.seite === 'loggia' ? 'loggia' : S[f.seite], ...(f.zu ? { zu: S[f.zu] } : {}), ...(f.blick ? { blick: S[f.blick] } : {}) });
  const g: Raum = { ...r, teile: r.teile.map(D), fenster: r.fenster.map(um) }, b = kopieBelegung(bel);
  b.frei = { vorn: 0, hinten: 0 };
  dachFenster(g, { ...dr, quer: undefined }, D(band), { laenge: haus.tiefe, tiefe: haus.laenge }, b, { vorn: [], hinten: [] }, fugen.map(f => ({ ...f, seite: S[f.seite] })));
  bel.sitz = b.sitz;
  r.fenster = g.fenster.map(um);
  r.fassaden = [...new Set(r.fenster.filter(f => f.seite !== 'loggia').map(f => f.seite as Seite))];
}

/**
 * Ersetzt die Lukarnen des Wohnens an der Traufe `seite` durch einen Quergiebel, wo er Platz hat: breit genug im Anteil der Aufbauten, unter dem First, neben
 * Einschnitt, Dachfenster und Grat, und mit so viel Glas, wie der Raum verlangt. `wand`: Dicke der Aussenwand; `zuschlag`: so viele m² darf der Raum wachsen.
 * Gibt zurück, ob er steht.
 */
export function quergiebelSetzen(r: Raum, dr: Dachraum, band: Rechteck, haus: { laenge: number; tiefe: number }, bel: DachBelegung, achsen: Record<'vorn' | 'hinten', number[]>, seite: 'vorn' | 'hinten', wand: number, zuschlag: number, moebelFrei: (q: Rechteck) => boolean = () => true): boolean {
  if (dr.quer) return false;
  const vorn = seite === 'vorn', weg = r.fenster.filter(f => f.dach === 'lukarne' && f.seite === seite), t = tan(dr.neigung), first = dr.kniestock + (t * haus.tiefe) / 2;
  const mitte = (f: Fenster) => (f.a[0] + f.b[0]) / 2, front = stuecke(r.teile.filter(q => Math.abs((vorn ? q.y1 : q.y0) - (vorn ? band.y1 : band.y0)) < 0.01).map(q => [q.x0, q.x1]));
  const sitz = bel.sitz[seite].filter(([x]) => !weg.some(f => Math.abs(mitte(f) - x) < 1e-6)), frei = bel.frei[seite] + weg.length * LUKARNE.breite, W = 0.12;
  // Was vom Raum bis an die Fassade dazukommt, ohne die zwei Wangen.
  const nische = (m: number, b: number): Rechteck => ({ x0: m - b / 2 + W, x1: m + b / 2 - W, y0: vorn ? band.y1 : wand, y1: vorn ? haus.tiefe - wand : band.y0 }), tief = vorn ? haus.tiefe - wand - band.y1 : band.y0 - wand;
  if (tief < 0.3) return false;
  const rest = r.fenster.filter(f => !weg.includes(f)).reduce((s, f) => s + f.flaeche, 0);
  // Lieber schmaler und auf einer Achse der Fenster darunter als breiter daneben.
  for (const aufAchse of [true, false]) for (const b of QUERGIEBEL.breiten) {
    const wf = QUERGIEBEL.wand + (t * b) / 2, grat = (wf - dr.kniestock) / t + QUERGIEBEL.vorstand, glas = Math.min(QUERGIEBEL.glasBreit, b - 2 * QUERGIEBEL.neben), plus = (b - 2 * W) * tief;
    if (b > frei + 1e-9 || wf > first - QUERGIEBEL.unterFirst || plus > zuschlag || rest + glas * QUERGIEBEL.glas < (r.m2 + plus) / 10) continue;
    const rand = dr.walmEnden.map(w => (w ? Math.max(1, grat) : 1) + b / 2);
    for (const [a, z] of front) {
      const von = Math.max(a - W + b / 2, rand[0]), bis = Math.min(z + W - b / 2, haus.laenge - rand[1]);
      if (bis < von - 1e-9) continue;
      // Auf einer Achse der Fenster darunter, am liebsten nahe der Mitte des Hauses, sonst in der Mitte der Wand.
      const lagen = (aufAchse ? [...achsen[seite]].sort((p, q) => Math.abs(p - haus.laenge / 2) - Math.abs(q - haus.laenge / 2)) : [(von + bis) / 2]).filter(m => m >= von - 1e-6 && m <= bis + 1e-6);
      const m = lagen.find(x => sitz.every(([q, h]) => Math.abs(q - x) >= h + b / 2 + LUKARNE.abstand - 1e-9) && moebelFrei(nische(x, b)));
      if (m == null) continue;
      const n = nische(m, b), y = vorn ? haus.tiefe - wand : wand;
      bel.sitz[seite] = [...sitz, [m, b / 2]]; bel.frei[seite] = frei - b;
      r.teile = [...r.teile, n]; r.m2 += plus; r.umriss = [];
      r.fenster = [...r.fenster.filter(f => !weg.includes(f)), { a: [m - glas / 2, y], b: [m + glas / 2, y], seite, flaeche: glas * QUERGIEBEL.glas, unten: 0, oben: QUERGIEBEL.glas, dach: 'lukarne', quergiebel: [m - b / 2, m + b / 2] }];
      r.fassaden = [...new Set([...r.fassaden, seite])];
      return true;
    }
  }
  return false;
}

/** Zusammenhängende Strecken: was sich berührt oder nur durch eine leichte Wand getrennt ist, zählt als eine. */
function stuecke(roh: [number, number][]): [number, number][] {
  const aus: [number, number][] = [];
  for (const [a, b] of [...roh].sort((p, q) => p[0] - q[0])) {
    const l = aus[aus.length - 1];
    if (l && a <= l[1] + 0.3) l[1] = Math.max(l[1], b); else aus.push([a, b]);
  }
  return aus;
}

/** Bodenfläche des Dachgeschosses innerhalb seiner Wände, mit dem Treppenhaus (was § 255 PBG zählt). */
export const dgInnen = (band: Rechteck, kerne: Rechteck[]) => rechteckM2(band) + kerne.reduce((s, k) => s + Math.max(0, band.y0 - k.y0) * (k.x1 - k.x0), 0);
