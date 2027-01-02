/**
 * Kommt man überall hin? Eine eigene Prüfung, die dem Planer nichts glaubt (Abnahme 24. Dezember: an vier Prüffällen
 * stand die Haustür vor einer Wand oder unter dem Zwischenpodest, und die Küchenzeile verstellte das Wohnen).
 *
 * Sie liest nur, was gezeichnet ist: Räume, Türen, Fenstertüren, Treppenläufe, Lift, Küchenzeilen, Sanitärapparate und
 * Möbel. Jeder Grundriss wird in Felder von 5 cm zerlegt; begehbar ist ein Feld in einem Raum, in einer Öffnung oder auf
 * einem Aussenraum, das nichts verstellt. Dann läuft ein Quadrat mit der verlangten Breite vom Gelände durch die
 * Haustür zum Treppenhaus, über die Läufe in jedes Geschoss, durch jede Wohnungstür in jeden Raum und auf jeden
 * Aussenraum. Das Treppenloch ist kein Boden: unter dem Zwischenpodest auf halber Höhe bleiben 1.30 m, unter den Läufen
 * weniger. Die lichte Höhe über Läufen und Podesten rechnet `kopfhoehen` auf ihrer wirklichen Höhe.
 *
 *   Haustür 1.00 m, Wege im Haus bis zur Wohnungstür 0.90 m (Breite der Wohnungstür), durch die Türen der Wohnung 0.70 m
 *   (schmalste Tür), in ihren Räumen auch zwischen Möbeln 0.80 m, an die ganze Küchenzeile, vor jede Fenstertür zum
 *   Aussenraum und in jeden Teil des Raums (gang.ts); Läufe 1.20 m (VKF 16-15); 2.10 m über Treppen (bfu 2.007).
 *   Unter der Schräge 2.00 m über jeder Tür und vor jeder Küchenzeile (dachgeschoss.ts, Annahme).
 *   Der Raster rundet auf 5 cm.
 */
import { enthaelt, type Punkt } from '@/lib/architekt/geometrie';
import type { Variante } from '@/lib/architekt/typen';
import { hochVon, lichtBei, STEHHOEHE } from './dachgeschoss';
import { eingangRechteck, vorEingang } from './eingang';
import { istHalb, imWirt, istGast, istTrakt, vorFuge, wirtVon } from './gast';
import { ESTRICH, istEstrich } from './estrich';
import { GANG, gangPruefen, sackstreifen } from './gang';
import { kernRaeume, treppenloch } from './kern';
import { gemerkt, vorZeile } from './kueche';
import { ausstattung, wohnungMoebel } from './moebel';
import { gelaendeAmHaus } from './ort';
import { FELD, Raster, schneidet, tuerOeffnung, tuerRechteck } from './raster';
import { ring } from './raum';
import type { Befund, Fenster, Grundriss, Haus, Kern, Quelle, Raum, Rechteck, Seite, Tuer } from './typen';

export const BREITEN = { haustuer: 1.0, haus: 0.9, wohnung: 0.7, moebel: 0.6, gang: GANG.breit, lauf: 1.2, kopf: 2.1, kueche: 1.1 } as const;
/** Zwischen zwei Geschossen: Dicke von Lauf und Podest, Meter (wie schnitt-b.ts zeichnet). */
const PLATTE = 0.2, DECKE = 0.3, WAND_ZUM_KOPF = 0.3;
export const BEGEHBAR_QUELLE: Quelle = { art: 'Norm', text: 'Weg vom Gelände in jeden Raum: Haustür 1.00 m und Gänge 1.20 m (§ 305 Abs. 1 PBG ZH), Läufe 1.20 m (VKF 16-15 Ziff. 2.4.5), 2.10 m über Treppen (bfu 2.007); in der Wohnung 0.80 m, auch zwischen Möbeln, durch Nebentüren 0.70 m (Annahme)' };

export const BEGEHBAR_REGEL = 'Jeder Raum ist begehbar';

/** Tiefer als so viel Meter läuft kein Streifen eines Raums, der schmaler als ein Durchgang ist (Annahme: eine Nische neben dem Schacht ist keiner). */
export const STREIFEN_AB = 1.0;
/** Eine Stelle, an der der Weg abbricht. */
export interface Unterbruch { haus: string; geschoss: string; ziel: string; grund: string }

/** Die Öffnung einer Fenstertür durch die Wand: aussen durch die Aussenwand, zur Loggia durch die leichte Wand. */
export function fensterRechteck(f: Fenster, wand: number): Rechteck {
  const s: Seite = f.seite === 'loggia' ? f.zu ?? 'vorn' : f.seite, d = f.seite === 'loggia' ? 0.12 : wand;
  const x0 = Math.min(f.a[0], f.b[0]), x1 = Math.max(f.a[0], f.b[0]), y0 = Math.min(f.a[1], f.b[1]), y1 = Math.max(f.a[1], f.b[1]);
  // Das Glas zur Loggia steht auf deren Kante, die Wand liegt davor zum Raum hin: beide Seiten zählen zur Öffnung.
  const v = f.seite === 'loggia' ? d + 0.01 : 0.01;
  return s === 'vorn' ? { x0, x1, y0: y0 - v, y1: y0 + d } : s === 'hinten' ? { x0, x1, y0: y0 - d, y1: y0 + v } : s === 'ende' ? { x0: x0 - v, x1: x0 + d, y0, y1 } : { x0: x0 - d, x1: x0 + v, y0, y1 };
}

/** Ein Estrich, in den eine Tür führen muss, wird begangen (estrich.ts); mit Luke steigt man hinauf. */
const mitTuer = (r: Raum) => istEstrich(r) && r.m2 >= ESTRICH.ab && !r.luke;
const ohneBoden = (r: Raum) => r.art === 'lift' || r.art === 'schacht' || r.art === 'technik' || (r.art === 'frei' && !mitTuer(r));

/**
 * Beide Prüfungen (Wohnung beim Planen, Haus danach) legen ihre Felder auf dasselbe Netz: mit eigenem Ursprung zählte dieselbe
 * Lücke von 0.65 m einmal als 0.70 m und einmal nicht (Zufallsprüfung 25. Dezember: «5 Wege brechen ab» in einer Wohnung, die
 * der Planer geprüft hatte). Auf zwei Felder, weil die Suche in Schritten von zwei Feldern geht (raster.ts).
 */
const aufFeld = (v: number) => Math.floor(v / (2 * FELD) + 1e-6) * 2 * FELD;

/** `dazu`: Boden neben dem Haus, der mitzählt (hinter der Fuge). `draussen`: auch Loggia, Balkon und Terrasse mit ihren Fenstertüren. Zu einem Zimmer führt der Weg nie über sie (siebte Abnahme: eine Zimmertür ging auf einen Spalt von 8 cm, gezählt war der Weg über die Loggia). */
function rasterVon(h: Haus, g: Grundriss, wand: number, moebel: boolean, draussen = false, dazu: Rechteck[] = []): Raster {
  // Nur so weit, wie gezeichnet ist: vor der Fassade liegen Vorplätze und Aussenräume.
  // Beim Flügel ohne Treppenhaus beginnt der Weg auf dem Podest nebenan, hinter der Fuge.
  const neben = [...(g.vomPodest ? [vorFuge(h.koerper, g.vomPodest)] : []), ...dazu];
  const vor = [...neben, ...(g.eingaenge ?? []).map(e => vorEingang(e, h.koerper)), ...g.wohnungen.flatMap(w => (w.aussenplatz ? [w.aussenplatz.rechteck] : []))];
  const R = new Raster(aufFeld(Math.min(0, ...vor.map(q => q.x0))), aufFeld(Math.min(0, ...vor.map(q => q.y0))), Math.max(h.koerper.laenge, ...vor.map(q => q.x1)), Math.max(h.koerper.tiefe, ...vor.map(q => q.y1)));
  const raeume = [...g.kerne.flatMap(kernRaeume), ...g.wohnungen.flatMap(w => w.raeume), ...g.frei];
  for (const r of raeume) if (!ohneBoden(r) && (draussen || r.art !== 'loggia')) for (const t of r.teile) R.fuellen(t, 1);
  // Teile eines Raums, die sich nur durch eine leichte Wand trennen, sind im Umriss verbunden: nichts zu tun.
  for (const c of g.kerne) R.fuellen(treppenloch(c), 0);
  for (const t of g.tueren) R.fuellen(tuerOeffnung(t), 1);
  for (const w of g.wohnungen) {
    if (draussen) for (const f of w.raeume.flatMap(r => r.fenster)) if (f.tuer) R.fuellen(fensterRechteck(f, wand), 1);
    if (draussen && w.aussenplatz && w.aussenplatz.art !== 'loggia') R.fuellen(w.aussenplatz.rechteck, 1);
    for (const r of w.raeume) for (const z of ausstattung(r, g.tueren)) if (z.fest) R.fuellen(z.r, 0);
    if (moebel) for (const m of wohnungMoebel(w)) for (const x of m.moebel) R.fuellen(x.r, 0);
  }
  // Nur auf dem Geschoss der Haustür: der Vorplatz davor.
  for (const e of g.eingaenge ?? []) R.fuellen(vorEingang(e, h.koerper), 1);
  for (const q of neben) R.fuellen(q, 1);
  return R;
}

/** Was hinter einer Haustür liegt, die nicht ins Treppenhaus führt. */
function hinterDerTuer(g: Grundriss, r: Rechteck, hoehe: number): string {
  for (const c of g.kerne) {
    const l = treppenloch(c);
    if (schneidet(r, l)) return `Zwischenpodest auf ${(hoehe / 2).toFixed(2)} m, darunter ${(hoehe / 2 - PLATTE).toFixed(2)} m licht`;
    for (const x of kernRaeume(c)) if (ohneBoden(x) && x.teile.some(t => schneidet(r, t))) return `dahinter liegt ${x.name}`;
  }
  return 'dahinter liegt eine Wand';
}

/** Die lichte Höhe über den Läufen und Podesten von `g` nach `oben`, an der engsten Stelle. */
export function kopfhoehen(g: Grundriss, oben: Grundriss, dritter: Grundriss | undefined, c: Kern, haus?: { laenge: number; tiefe: number }): { min: number; wo: string } {
  const H = oben.geschoss.von - g.geschoss.von, l = treppenloch(c), ys = c.laeufe[0].stufen.map(s => s[0][1]), yP = Math.min(...ys), yL = Math.max(...ys);
  // Höhe der Auftritte über dem Boden von g: Lauf 1 von vorn (0) nach hinten (H/2), Podest, Lauf 2 nach vorn (H).
  const hP = H * (c.podestAnteil ?? 0.5), yL2 = Math.max(...c.laeufe[1].stufen.map(s => s[0][1]));
  const lauf1 = (y: number) => (y <= yP ? hP : y >= yL ? 0 : hP * (1 - (y - yP) / (yL - yP))), lauf2 = (y: number) => (y <= yP ? hP : hP + (H - hP) * Math.min(1, (y - yP) / (yL2 - yP)));
  let min = Infinity, wo = '';
  // An der Aussenwand geht niemand: gemessen wird ab 0.30 m davor (halbe Breite eines Menschen, Annahme). Die Höhe direkt
  // an der Wand nennt der Befund «Treppe unter der Schräge».
  for (let i = 0; i <= 24; i++) {
    const y = l.y0 + WAND_ZUM_KOPF + ((l.y1 - l.y0 - WAND_ZUM_KOPF) * i) / 24;
    for (const [name, z] of [['Lauf 1', lauf1(y)], ['Lauf 2', lauf2(y)]] as [string, number][]) {
      // Über dem Loch: die nächste Treppe gleicher Bahn, sonst Decke oder Dach des Geschosses darüber.
      let decke: number;
      if (dritter?.kerne.length) decke = z + (dritter.geschoss.von - oben.geschoss.von) - PLATTE;
      // Am Walm fällt das Dach auch zur Stirnseite: gemessen an beiden Rändern der Treppe, 0.30 m vor der Wand.
      else if (oben.dachraum) decke = H + (haus ? Math.min(...[l.x0 + WAND_ZUM_KOPF, l.x1 - WAND_ZUM_KOPF].map(x => hochVon(oben.dachraum!, haus).bei(x, y))) : lichtBei(oben.dachraum, y));
      else if (inFlaeche(oben, [(l.x0 + l.x1) / 2, y])) decke = H + (oben.geschoss.bis - oben.geschoss.von) - DECKE;
      else decke = H - DECKE;
      const kopf = decke - z;
      if (kopf < min) { min = kopf; wo = `${y <= yP ? 'Zwischenpodest' : name} nach ${oben.kurz}`; }
    }
  }
  return { min, wo };
}
const inFlaeche = (g: Grundriss, p: Punkt) => enthaelt(g.innen, [p[0], p[1] + 1e-3]);

const mitte = (r: Rechteck): Punkt => [(r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2];

interface ImGeschoss { wohnung: number; ziel: string; grund: string }
const GELAUFEN = new Map<string, ImGeschoss[]>();
/** Alles, was der Weg durch ein Geschoss braucht: gleiche Geschosse (1. bis 3. Obergeschoss) werden einmal gelaufen. */
const geschossText = (h: Haus, g: Grundriss, wand: number, start: number[]) => JSON.stringify([h.koerper.laenge, h.koerper.tiefe, wand, start, g.kerne.map(c => [c.rahmen, treppenloch(c), kernRaeume(c).map(r => [r.art, r.teile])]), g.frei.map(r => [r.art, r.name, r.luke, r.teile]), g.tueren,
  g.wohnungen.map(w => [w.aussenplatz?.art, w.aussenplatz?.rechteck, w.raeume.map(r => [r.art, r.name, r.teile, r.fenster, r.kuecheZeilen, r.moebel])]), g.eingaenge, g.vomPodest]);

/** Durch ein Geschoss, vom Podest der Treppenhäuser `ab0` aus. */
function imGeschoss(h: Haus, g: Grundriss, wand: number, ab0: number[]): ImGeschoss[] {
  const aus: ImGeschoss[] = [];
  const roh = rasterVon(h, g, wand, false), voll = rasterVon(h, g, wand, true), rohAuf = rasterVon(h, g, wand, false, true), vollAuf = rasterVon(h, g, wand, true, true);
  const alle = g.kerne.map(c => { const l = treppenloch(c); return { x0: l.x0, x1: l.x1, y0: l.y1, y1: c.rahmen.y1 }; }), start = ab0.map(i => alle[i]);
  // Ist das Treppenhaus schon unterbrochen, prüft der Rest ab seinem Podest: ein Befund soll den nächsten nicht verdecken.
  const ab = start.length ? start : g.vomPodest ? [vorFuge(h.koerper, g.vomPodest)] : alle;
  const wege = (R: Raster, b: number) => R.gehen(ab, b), erreicht = (R: Raster, w: ReturnType<typeof wege>, t: Rechteck[]) => R.erreicht(w, t);
  const wHaus = wege(roh, BREITEN.haus), wRoh = wege(roh, BREITEN.wohnung), wVoll = wege(voll, BREITEN.moebel), wRohAuf = wege(rohAuf, BREITEN.wohnung), wVollAuf = wege(vollAuf, BREITEN.moebel);
  for (const r of g.frei) if (!ohneBoden(r) && r.m2 > 1 && !erreicht(roh, wRoh, r.teile)) aus.push({ wohnung: -1, ziel: r.name, grund: 'keine Tür dorthin' });
  for (const [wi, w] of g.wohnungen.entries()) {
    const nein = (ziel: string, grund: string) => aus.push({ wohnung: wi, ziel, grund });
    const erste = w.raeume.filter(r => r.art === 'korridor' || r.art === 'wohnen' || (w.teil && r.art === 'zimmer'));
    if (!erste.some(r => erreicht(roh, wHaus, r.teile))) nein('', 'die Wohnungstür ist vom Treppenhaus aus nicht mit 0.90 m erreichbar');
    for (const r of w.raeume) {
      const name = r.name, aussen = r.art === 'loggia';
      if (!(aussen ? erreicht(rohAuf, wRohAuf, r.teile) : erreicht(roh, wRoh, r.teile))) nein(name, `nicht erreichbar: Wände oder ${w.raeume.some(x => ausstattung(x, g.tueren).some(z => z.art === 'kueche')) ? 'Küchenzeile' : 'Einbauten'} verstellen den Weg`);
      else if (!(aussen ? erreicht(vollAuf, wVollAuf, r.teile) : erreicht(voll, wVoll, r.teile))) nein(name, 'nur ohne Möbel erreichbar');
      const tief = r.art === 'wohnen' || r.art === 'zimmer' ? sackstreifen(r.teile, STREIFEN_AB) : 0;
      if (tief > STREIFEN_AB) nein(name, `ein Streifen unter ${BREITEN.gang.toFixed(2)} m Breite läuft ${tief.toFixed(1)} m ins Leere`);
    }
    // In Wohnen, Zimmern und Korridor mit 0.80 m überall hin, mit allem, was darin steht.
    for (const x of gangPruefen(w.raeume, g.tueren, r => wohnungMoebel(w)[w.raeume.indexOf(r)].moebel.map(m => m.r))) if (!aus.some(y => y.wohnung === wi && y.ziel === x.raum)) nein(x.raum, x.grund);
    const ap = w.aussenplatz;
    if (ap && ap.art !== 'loggia' && !erreicht(vollAuf, wVollAuf, [ap.rechteck])) nein(ap.art, 'die Fenstertür ist verstellt oder zu schmal');
    // Vor jeder Küchenzeile bleibt der Arbeitsgang frei, und sie steht vor keiner Öffnung.
    for (const r of w.raeume) for (const [zi, z] of ausstattung(r, g.tueren).entries()) if (z.art === 'kueche') {
      const f = z.front!, t = BREITEN.kueche;
      const gang: Rechteck = f === 'y1' ? { ...z.r, y0: z.r.y1, y1: z.r.y1 + t } : f === 'y0' ? { ...z.r, y1: z.r.y0, y0: z.r.y0 - t } : f === 'x1' ? { ...z.r, x0: z.r.x1, x1: z.r.x1 + t } : { ...z.r, x1: z.r.x0, x0: z.r.x0 - t };
      // In der Ecke steht der andere Schenkel: dort ist kein Gang.
      const ecke = ausstattung(r, g.tueren).filter((x, i) => i !== zi && x.art === 'kueche').reduce((s, x) => s + Math.max(0, Math.min(gang.x1, x.r.x1) - Math.max(gang.x0, x.r.x0)) * Math.max(0, Math.min(gang.y1, x.r.y1) - Math.max(gang.y0, x.r.y0)), 0), m2 = (gang.x1 - gang.x0) * (gang.y1 - gang.y0);
      if ((voll.anteil(gang) * m2) / Math.max(0.01, m2 - ecke) < 0.85) nein('Küche', `vor der Zeile fehlt der Arbeitsgang von ${t.toFixed(2)} m`);
      if (oeffnungenVon(r, g.tueren, wand).some(x => schneidet(z.r, x, 0.1))) nein('Küche', 'die Zeile steht vor einer Öffnung');
    }
  }
  return aus;
}

/**
 * Eine Wohnung für sich, bevor sie ins Haus kommt: von ihrer Wohnungstür in jeden Raum, und keine Küchenzeile vor einer
 * Öffnung. Der Planer (index.ts) verwirft damit einen Grundriss, statt ihn als verletzt abzuliefern.
 */
export function wohnungBegehbar(raeume: Raum[], tueren: Tuer[], wohnungstuer: Tuer, wand: number): string | null {
  // Dieselbe Wohnung kommt in jedem Geschoss: gelaufen wird sie einmal.
  return gemerkt(GEPRUEFT, JSON.stringify([wand, wohnungstuer.bei, wohnungstuer.wand, tueren.map(tuerRechteck), raeume.map(r => [r.art, r.teile, r.fenster.map(f => [f.seite, f.a, f.b, f.tuer, Math.round(f.flaeche * 100)]), r.kuecheZeilen])]), () => ({ grund: wegInWohnung(raeume, tueren, wohnungstuer, wand) })).grund;
}
const GEPRUEFT = new Map<string, { grund: string | null }>();
function wegInWohnung(raeume: Raum[], tueren: Tuer[], wohnungstuer: Tuer, wand: number): string | null {
  const alle = raeume.flatMap(r => r.teile), t0 = tuerRechteck(wohnungstuer);
  const R = new Raster(aufFeld(Math.min(t0.x0, ...alle.map(q => q.x0)) - 1.05), aufFeld(Math.min(t0.y0, ...alle.map(q => q.y0)) - 1.05), Math.max(t0.x1, ...alle.map(q => q.x1)) + 1.05, Math.max(t0.y1, ...alle.map(q => q.y1)) + 1.05);
  // Erst ohne die Loggia: über sie führt kein Weg in ein Zimmer.
  for (const r of raeume) if (r.art !== 'loggia') for (const q of r.teile) R.fuellen(q, 1);
  for (const t of tueren) R.fuellen(tuerOeffnung(t), 1);
  for (const r of raeume) for (const z of ausstattung(r, tueren)) if (z.fest) R.fuellen(z.r, 0);
  // Der Platz gleich hinter der Tür, auf der Seite der Wohnung.
  const s = 0.75, seiten: Rechteck[] = wohnungstuer.achse === 'y' ? [{ ...t0, x0: t0.x0 - s }, { ...t0, x1: t0.x1 + s }] : [{ ...t0, y0: t0.y0 - s }, { ...t0, y1: t0.y1 + s }];
  // Vom Treppenhaus her mit 0.90 m durch die Wohnungstür: dahinter darf nicht gleich eine Loggia oder eine Wand vorstehen.
  const aussen = seiten.map(q => (wohnungstuer.achse === 'y' ? (q.x0 < t0.x0 ? { ...t0, x0: t0.x0 - 1, x1: t0.x0 } : { ...t0, x0: t0.x1, x1: t0.x1 + 1 }) : q.y0 < t0.y0 ? { ...t0, y0: t0.y0 - 1, y1: t0.y0 } : { ...t0, y0: t0.y1, y1: t0.y1 + 1 })).find(q => !alle.some(x => schneidet(q, x, -0.02)));
  if (aussen && wohnungstuer.breite >= BREITEN.haus - 1e-6) {
    R.fuellen(aussen, 1); R.fuellen(tuerOeffnung(wohnungstuer), 1);
    const wHaus = R.gehen([aussen], BREITEN.haus);
    if (!raeume.some(r => (r.art === 'korridor' || r.art === 'wohnen') && R.erreicht(wHaus, r.teile))) return 'hinter der Wohnungstür bliebe weniger als 0.90 m';
    R.fuellen(aussen, 0);
  }
  const w = R.gehen(seiten, BREITEN.wohnung);
  const zu = raeume.find(r => !ohneBoden(r) && r.art !== 'loggia' && !R.erreicht(w, r.teile));
  if (zu) return `${zu.name} wäre nicht erreichbar`;
  if (raeume.some(r => r.art === 'loggia')) {
    for (const r of raeume) { if (r.art === 'loggia') for (const q of r.teile) R.fuellen(q, 1); for (const f of r.fenster) if (f.tuer) R.fuellen(fensterRechteck(f, wand), 1); }
    for (const r of raeume) for (const z of ausstattung(r, tueren)) if (z.fest) R.fuellen(z.r, 0);
    const auf = R.gehen(seiten, BREITEN.wohnung);
    if (raeume.some(r => r.art === 'loggia' && !R.erreicht(auf, r.teile))) return 'Loggia wäre nicht erreichbar';
  }
  const schmal = raeume.find(r => (r.art === 'wohnen' || r.art === 'zimmer') && sackstreifen(r.teile, STREIFEN_AB) > STREIFEN_AB);
  if (schmal) return `${schmal.name}: ein Streifen unter ${BREITEN.gang.toFixed(2)} m führt ins Leere`;
  for (const r of raeume) for (const z of ausstattung(r, tueren)) if (z.art === 'kueche' && oeffnungenVon(r, tueren, wand).some(x => schneidet(z.r, x, 0.1))) return 'die Küchenzeile stünde vor einer Öffnung';
  // Auch ohne Möbel muss jeder Raum mit 0.80 m ein Stück sein: was die Zeile oder ein Einschnitt abtrennt, holt kein Möbel zurück.
  const eng = gangPruefen(raeume, tueren, () => [])[0];
  if (eng) return `${eng.raum}: ${eng.grund}`;
  return null;
}
/** Türen und Glas bis zum Boden eines Raums: davor steht keine Küchenzeile. */
/** Ob ein Fenster in diesem Raum hinter der gezeichneten Küchenzeile läge (raumhohes Glas und Fenstertüren). */
export const hinterKueche = (r: Raum, f: Fenster, wand: number): boolean => !!r.kuecheZeilen?.some(z => oeffnungenVon({ ...r, fenster: [f] }, [], wand).some(x => schneidet(z.r, x, 0.1)));
const oeffnungenVon = (r: Raum, tueren: Tuer[], wand: number) => [...tueren.map(tuerRechteck), ...r.fenster.filter(x => x.tuer || x.flaeche / Math.max(0.01, Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1])) >= 2.4).map(x => fensterRechteck(x, wand))];

/**
 * Vom Podest des Haupthauses durch die Fuge in den Flügel, je Geschoss: das Haupthaus zeichnet dort dieselbe Öffnung (auf den Zentimeter), und
 * man kommt auf seinem Podest mit 0.90 m bis in sie hinein. Der Weg bis auf das Podest selbst ist der des Haupthauses.
 */
function durchDieFuge(h: Haus, wand: number, alle: Haus[], nein: (geschoss: string, ziel: string, grund: string) => void): void {
  const wk = wirtVon(h.koerper, alle.map(x => x.koerper)), wirt = alle.find(x => x.koerper === wk), trakt = istTrakt(h.koerper), ziel = trakt ? 'Tür in den Trakt' : 'Wohnungstür';
  if (!wirt) { nein('EG', 'Treppenhaus', trakt ? 'die Wohnung, zu der die Zimmer gehören, ist nicht gezeichnet' : 'das Haupthaus, an dessen Treppe der Flügel hängt, ist nicht gezeichnet'); return; }
  for (const g of h.grundrisse) {
    const t = g.vomPodest, halb = istHalb(h.koerper), gw = wirt.grundrisse.find(x => Math.abs((halb ? x.geschoss.bis : x.geschoss.von) - g.geschoss.von) < 0.01);
    if (!t) { nein(g.kurz, ziel, 'keine Tür durch die Fuge zum Treppenhaus gezeichnet'); continue; }
    if (!gw || !(gw.kerne.length || gw.vomPodest)) { nein(g.kurz, ziel, 'auf diesem Geschoss hat das Haupthaus kein Treppenhaus'); continue; }
    // In einen Trakt geht es durch die Wohnung nebenan, mit ihren Zimmertüren und zwischen ihren Einbauten, und nur durch die, der er gehört.
    if (trakt && g.wohnungen.length && !gw.wohnungen.some(w => w.trakt === h.name && w.nr === g.wohnungen[0].nr)) { nein(g.kurz, ziel, 'die Wohnung nebenan nimmt diese Zimmer nicht mit'); continue; }
    const soll = imWirt(wirt.koerper, h.koerper, t, wand), selbst = g.tueren.find(x => x.achse === 'y' && Math.abs(x.bei - t.bei) < 0.01 && Math.abs(x.wand[0] - t.wand[0]) < 0.01 && Math.abs(x.wand[1] - t.wand[1]) < 0.01);
    const da = soll && gw.tueren.find(x => x.achse === (soll.seite === 'anfang' || soll.seite === 'ende' ? 'y' : 'x') && Math.abs(x.wand[0] - soll.wand[0]) < 0.01 && Math.abs(x.wand[1] - soll.wand[1]) < 0.01 && Math.abs(x.bei - soll.bei) < 0.5);
    if (!selbst) { nein(g.kurz, ziel, 'die Tür zum Treppenhaus steht nicht im Grundriss des Flügels'); continue; }
    if (!da) { nein(g.kurz, ziel, `im Haupthaus steht vor der Wohnungstür des Flügels eine Mauer`); continue; }
    if (Math.abs(da.bei - soll!.bei) > 0.01 || Math.abs(da.breite - selbst.breite) > 0.01) { nein(g.kurz, ziel, `die Öffnungen in beiden Mauern der Fuge liegen ${Math.abs(da.bei - soll!.bei).toFixed(2)} m nebeneinander`); continue; }
    if (halb) {
      // Auf das Zwischenpodest: die Öffnung liegt ganz vor ihm, auf seiner Höhe, und das Podest reicht bis an die Mauer der Fuge.
      const c = gw.kerne[0], l = treppenloch(c), zP = (gw.geschoss.bis - gw.geschoss.von) * (c.podestAnteil ?? 0.5), stufe = Math.min(...c.laeufe.flatMap(x => x.stufen.map(s => s[0][1])));
      const q = tuerRechteck(da), dz = (wirt.koerper.kote ?? 0) + gw.geschoss.von + zP - (h.koerper.kote ?? 0) - g.geschoss.von;
      if (Math.min(Math.abs(q.x0 - l.x1), Math.abs(q.x1 - l.x0)) > 0.05) nein(g.kurz, 'Wohnungstür', 'zwischen Zwischenpodest und Flügel liegt etwas anderes als die Mauer der Fuge');
      else if (q.y0 < l.y0 - 0.01 || q.y1 > stufe + 0.01) nein(g.kurz, 'Wohnungstür', 'die Wohnungstür des Flügels liegt nicht vor dem Zwischenpodest');
      else if (Math.abs((da.hoehe ?? 0) - zP) > 0.02) nein(g.kurz, 'Wohnungstür', `die Öffnung im Haupthaus beginnt ${Math.abs((da.hoehe ?? 0) - zP).toFixed(2)} m neben der Höhe des Zwischenpodests`);
      else if (Math.abs(dz) > 0.02) nein(g.kurz, 'Wohnungstür', `Zwischenpodest und Flügel liegen ${Math.abs(dz).toFixed(2)} m verschieden hoch`);
      continue;
    }
    // Hinter der Fuge ein Meter Boden, so breit wie die Öffnung: dort muss man ganz ankommen.
    const q = tuerRechteck(da), dahinter: Rechteck = soll!.seite === 'ende' ? { ...q, x0: q.x1, x1: q.x1 + 1 } : soll!.seite === 'anfang' ? { ...q, x0: q.x0 - 1, x1: q.x0 } : soll!.seite === 'vorn' ? { ...q, y0: q.y1, y1: q.y1 + 1 } : { ...q, y0: q.y0 - 1, y1: q.y0 }, R = rasterVon(wirt, gw, wand, false, false, [dahinter]);
    const ab = gw.kerne.length ? gw.kerne.map(c => { const l = treppenloch(c); return { x0: l.x0, x1: l.x1, y0: l.y1, y1: c.rahmen.y1 }; }) : [vorFuge(wirt.koerper, gw.vomPodest!)];
    if (!R.erreicht(R.gehen(ab, trakt ? BREITEN.wohnung : BREITEN.haus), [dahinter])) nein(g.kurz, ziel, trakt ? 'durch die Wohnung kommt man nicht bis zu dieser Tür' : 'vom Podest des Haupthauses kommt man nicht mit 0.90 m durch die Fuge');
  }
}

/** Der Weg durch ein Haus; leer, wenn man überall hinkommt. `alle`: die Häuser des Projekts, ein Flügel ohne Treppenhaus braucht sein Haupthaus (gast.ts). */
export function wegeImHaus(h: Haus, wand: number, v?: Pick<Variante, 'baufeld' | 'ort' | 'koerper'>, inNetz?: (p: Punkt) => Punkt, alle: Haus[] = [h]): Unterbruch[] {
  const aus: Unterbruch[] = [];
  const nein = (geschoss: string, ziel: string, grund: string) => aus.push({ haus: h.name, geschoss, ziel, grund });
  const gs = [...h.grundrisse].sort((a, b) => a.geschoss.von - b.geschoss.von);
  const eg = gs.find(g => g.geschoss.name === 'Erdgeschoss');
  if (!eg) { nein('EG', 'Haus', 'kein Erdgeschoss gezeichnet'); return aus; }
  // 1. Vom Gelände durch die Haustür ins Treppenhaus. Welche Treppenhäuser man so erreicht.
  const offen = new Set<number>();
  const gast = istGast(h.koerper);
  if (gast) durchDieFuge(h, wand, alle, nein);
  else if (!eg.eingaenge?.length) nein('EG', 'Hauseingang', 'im Grundriss ist keine Haustür gezeichnet');
  const Reg = rasterVon(h, eg, wand, false);
  for (const e of eg.eingaenge ?? []) {
    const c = eg.kerne[e.kern], tuer = eingangRechteck(e, h.koerper, wand), vor = vorEingang(e, h.koerper);
    if (e.breite < BREITEN.haustuer - 1e-6) nein('EG', 'Hauseingang', `Haustür ${e.breite.toFixed(2)} m breit, verlangt 1.00 m`);
    if (!eg.tueren.some(t => { const r = tuerRechteck(t); return Math.abs(mitte(r)[0] - mitte(tuer)[0]) < 0.02 && Math.abs(mitte(r)[1] - mitte(tuer)[1]) < 0.02; })) nein('EG', 'Hauseingang', 'die Haustür ist im Grundriss nicht gezeichnet');
    const loch = treppenloch(c), landung: Rechteck = { x0: loch.x0, x1: loch.x1, y0: loch.y1, y1: c.rahmen.y1 };
    if (e.hoehe) {
      // Auf das Zwischenpodest: die Tür liegt ganz vor ihm, auf seiner Höhe, und hinter ihr bleiben 1.20 m bis zur ersten Stufe. Beide Läufe beginnen dort.
      const oben = gs[gs.indexOf(eg) + 1], zP = (eg.geschoss.bis - eg.geschoss.von) * (c.podestAnteil ?? 0.5), tief = Math.min(...c.laeufe.flatMap(l => l.stufen.map(s => s[0][1]))) - loch.y0;
      if (!oben?.kerne.length) nein('EG', 'Hauseingang', 'über dem Zwischenpodest geht keine Treppe weiter');
      else if (e.seite !== 'hinten' || tuer.x0 < loch.x0 - 0.01 || tuer.x1 > loch.x1 + 0.01 || Math.abs(e.hoehe - zP) > 0.02) nein('EG', 'Hauseingang', 'die Haustür liegt nicht vor dem Zwischenpodest');
      else if (tief < BREITEN.lauf - 0.01) nein('EG', 'Hauseingang', `das Zwischenpodest hinter der Haustür ist ${tief.toFixed(2)} m tief, verlangt 1.20 m`);
      else offen.add(e.kern);
    } else if (Reg.erreicht(Reg.gehen([vor], BREITEN.haus), [landung])) offen.add(e.kern);
    else nein('EG', 'Treppenhaus', `von der Haustür kommt man nicht an den Antritt: ${hinterDerTuer(eg, e.seite === 'hinten' ? { ...tuer, y1: tuer.y1 + 0.3 } : e.seite === 'vorn' ? { ...tuer, y0: tuer.y0 - 0.3 } : e.seite === 'anfang' ? { ...tuer, x1: tuer.x1 + 0.3 } : { ...tuer, x0: tuer.x0 - 0.3 }, eg.geschoss.bis - eg.geschoss.von)}`);
    if (v && inNetz) {
      const ecken = ring(vor).map(inNetz);
      if (ecken.some(p => !enthaelt(v.baufeld.grundstueck, p))) nein('EG', 'Hauseingang', 'der Vorplatz liegt nicht auf dem Grundstück');
      for (const o of v.koerper) if (o.mitte !== h.koerper.mitte) { const u = o.geschosse.find(x => x.art === 'voll')?.umriss; if (u && ecken.some(p => enthaelt([[u]], p))) nein('EG', 'Hauseingang', 'vor der Haustür steht ein anderes Haus'); }
      const z = gelaendeAmHaus(h.koerper, v.ort?.gelaende)(inNetz(mitte(vor))) - (e.hoehe ?? 0);
      // Tiefer liegt es ohne Schaden: dort zeichnet die Ansicht eine Aussentreppe (`treppen`).
      if (z > 0.1) nein('EG', 'Hauseingang', `das Gelände vor der Tür liegt ${z.toFixed(2)} m über der Schwelle`);
    }
  }
  // 2. Über die Treppe in jedes Geschoss: gleiche Kerne übereinander, Laufbreite, lichte Höhe.
  const da = new Map<Grundriss, Set<number>>([[eg, offen]]);
  const i0 = gs.indexOf(eg);
  for (const [von, bis, schritt] of [[i0, gs.length - 1, 1], [i0, 0, -1]] as [number, number, 1 | -1][]) for (let i = von; i !== bis; i += schritt) {
    const g = gs[i], n = gs[i + schritt], unten = schritt === 1 ? g : n, oben = schritt === 1 ? n : g, set = new Set<number>();
    for (const [ki, c] of unten.kerne.entries()) {
      const o = oben.kerne.findIndex(x => Math.abs(x.rahmen.x0 - c.rahmen.x0) < 0.01 && Math.abs(x.rahmen.y0 - c.rahmen.y0) < 0.01);
      if (o < 0) { nein(oben.kurz, 'Geschoss', 'das Treppenhaus geht hier nicht weiter'); continue; }
      const breit = Math.min(...c.laeufe.map(l => Math.abs(l.stufen[0][1][0] - l.stufen[0][0][0])));
      if (breit < BREITEN.lauf - 1e-6) nein(oben.kurz, 'Treppe', `Lauf ${breit.toFixed(2)} m breit, verlangt 1.20 m`);
      const k = kopfhoehen(unten, oben, gs[gs.indexOf(oben) + 1], c, h.koerper);
      if (k.min < BREITEN.kopf - 0.005) { nein(oben.kurz, 'Treppe', `${k.wo}: nur ${k.min.toFixed(2)} m lichte Höhe, verlangt 2.10 m`); continue; }
      if (da.get(g)!.has(schritt === 1 ? ki : o)) set.add(schritt === 1 ? o : ki);
    }
    da.set(n, set);
  }
  // Unter dem Dach: jede Tür hat ihre lichte Höhe, vor jeder Küchenzeile steht man aufrecht.
  for (const g of gs) if (g.dachraum) {
    const d = hochVon(g.dachraum, h.koerper), tief = (r: Rechteck) => Math.min(d.bei(r.x0, r.y0), d.bei(r.x1, r.y0), d.bei(r.x0, r.y1), d.bei(r.x1, r.y1));
    for (const t of g.tueren) { const r = tuerRechteck(t); if (!d.hoch(r)) nein(g.kurz, g.wohnungen.find(w => w.raeume.some(x => x.teile.some(q => schneidet(q, r, 0.05))))?.nr ?? 'Tür', `Tür unter der Schräge: ${tief(r).toFixed(2)} m lichte Höhe, verlangt ${STEHHOEHE.toFixed(2)} m`); }
    for (const w of g.wohnungen) for (const z of w.raeume.flatMap(r => r.kuecheZeilen ?? [])) { const v = vorZeile(z, 0.6); if (!d.hoch(v)) nein(g.kurz, `${w.nr} Küche`, `vor der Zeile ${tief(v).toFixed(2)} m lichte Höhe, verlangt ${STEHHOEHE.toFixed(2)} m`); }
  }
  // 3. In jedem Geschoss vom Podest durch jede Wohnungstür in jeden Raum und auf jeden Aussenraum.
  for (const g of gs) {
    const start = g.kerne.flatMap((_, i) => (da.get(g)?.has(i) ? [i] : []));
    if (!start.length && g.kerne.length && !aus.length) nein(g.kurz, 'Geschoss', 'kein Treppenhaus führt hierher');
    for (const x of gemerkt(GELAUFEN, geschossText(h, g, wand, start), () => imGeschoss(h, g, wand, start))) nein(g.kurz, x.wohnung < 0 ? x.ziel : `${g.wohnungen[x.wohnung].nr}${x.ziel ? ` ${x.ziel}` : ''}`, x.grund);
  }
  return aus;
}

/** Ein harter Befund über das Projekt, mit Ort und Grund. */
export function begehbarBefund(u: Unterbruch[]): Befund {
  const text = (x: Unterbruch) => `${x.haus}, ${x.geschoss}, ${x.ziel}: ${x.grund}`;
  return {
    regel: BEGEHBAR_REGEL, hart: true, ok: !u.length,
    ist: u.length ? `${u.length} ${u.length === 1 ? 'Weg bricht' : 'Wege brechen'} ab, z. B. ${u.slice(0, 3).map(text).join('; ')}` : 'vom Gelände durch die Haustür über die Treppe in jeden Raum und auf jeden Aussenraum, nachgelaufen im Grundriss',
    soll: 'Haustür 1.00 m, im Haus 0.90 m, in der Wohnung mit Möbeln 0.80 m bis an die Küche, vor jede Fenstertür und in jeden Teil jedes Raums, über der Treppe 2.10 m',
    quelle: BEGEHBAR_QUELLE, wo: u.length ? [...new Set(u.map(x => `${x.haus} ${x.geschoss}`))].join(', ') : undefined,
  };
}
