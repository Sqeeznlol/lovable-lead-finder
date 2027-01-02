/**
 * Zu grosses Wohnen aufteilen (Abnahme 25. Dezember: 117 m² Wohnen in 4.5 Zimmern in Maur, 78 m² in 2.5 Zimmern in Lachen,
 * 67 bis 75 m² mit dunkler Mitte in Kloten). Die Muster (raeume.ts) stellen höchstens drei Zimmer nebeneinander; was
 * übrig blieb, war Wohnen, wie tief und wie dunkel auch immer.
 *
 *   Zimmer        solange das Wohnen grösser ist als `WOHNEN_MAX`: ein Zimmer von 12 bis 17.5 m² an eine Fassade, dort, wo
 *                 am wenigsten Sonne für das Wohnen verloren geht und keine Ecke bleibt, in der niemand steht.
 *   Nebenraum     was danach mehr als 6 m von jedem Glas liegt, wird zuerst ein Reduit, höchstens 8 m².
 *   Kleinwohnung  ist die Wohnung auch so noch über `WOHNUNG_MAX`, bekommt der Bereich vor dem Treppenhaus eine eigene
 *                 Wohnung mit 1.5 Zimmern, mit ihrer Tür vom Geschosspodest (index.ts).
 *
 * Die Grenzen sind Annahmen (Praxis, nicht gelesen); jeder neue Raum hat Tür und Fenster und geht durch dieselben
 * Prüfungen wie jeder andere (regeln.ts, begehbar.ts).
 */
import { weite } from '@/lib/architekt/geometrie';
import type { Hoch } from './dachgeschoss';
import { MASSE, WEK_MIN } from './katalog';
import { drin, gemerkt, raumText } from './kueche';
import { raum, rechteckM2 } from './raum';
import { schneidet, tuerRechteck } from './raster';
import type { Raum, Rechteck, Seite, Tuer } from './typen';
import type { WohnungsPlan } from './raeume';
import { anwenden, schneiden, tot, type Kandidat } from './vorraum';

const { wandTragend: WT } = MASSE;
/** Entrée 1.30 m, Wand und 0.90 m davor (vorraum.ts). */
const ENTREE_FREI = 2.3;
/** So gross darf Wohnen/Essen/Küche je Zimmerzahl sein, m² (Annahme: Mindestmass und die Hälfte dazu). */
export const WOHNEN_MAX: Record<number, number> = { 1.5: 40, 2.5: 42, 3.5: 47, 4.5: 52, 5.5: 58 };
/** Mehr als so viel Mal `WOHNEN_MAX` ist kein Wohnen, sondern ein Saal: eine solche Wohnung wird nicht geplant und nie empfohlen (Annahme). */
export const SAAL = 1.5;
export const saalAb = (zimmer: number) => SAAL * (WOHNEN_MAX[Math.min(5.5, zimmer)] ?? WOHNEN_MAX[5.5]);
/** Ab so viel Hauptnutzfläche gibt eine Wohnung den Bereich vor dem Treppenhaus als eigene Wohnung ab, m² (Annahme: Mitte von 5.5 Zimmern). */
export const WOHNUNG_MAX = 122;
/** Dasselbe, wo die Variante grosse Wohnungen will, und ab hier kostet jede Wohnung die Belegung mehr als ein weiteres Treppenhaus (Annahme). */
export const WOHNUNG_GROSS = 150;
/** Weiter weg vom Glas ist es dunkel, Meter (Annahme: rund zweieinhalbmal die Höhe des Glases). */
export const HELL_BIS = 6;
export const TEILEN_QUELLE = 'Annahme: Wohnen/Essen/Küche höchstens 42, 47, 52 und 58 m² für 2.5 bis 5.5 Zimmer, darüber ein Zimmer mehr; mehr als 6 m vom Glas zuerst Nebenräume (Praxis, nicht gelesen)';

const an = (t: Rechteck, sd: Seite, b: Rechteck) => Math.abs(sd === 'vorn' ? t.y1 - b.y1 : sd === 'hinten' ? t.y0 - b.y0 : sd === 'ende' ? t.x1 - b.x1 : t.x0 - b.x0) < 0.01;
const lang = (s: Seite) => s === 'vorn' || s === 'hinten';

/** Fläche des Wohnens, die weiter als `HELL_BIS` von seinen Fassaden und seiner Loggia liegt, m². */
export const dunkel = (teile: Rechteck[], band: Rechteck, offen: Seite[], loggien: Rechteck[]) => { let n = 0; dunkleFelder(teile, band, offen, loggien, () => { n++; }); return n * F * F; };
const F = 0.5;
/** Ruft `da` für jedes Feld von 0.50 m, das weiter als `HELL_BIS` von jedem Glas liegt. */
function dunkleFelder(teile: Rechteck[], band: Rechteck, offen: Seite[], loggien: Rechteck[], da: (x: number, y: number) => void): void {
  const glas = [...teile.flatMap(t => offen.filter(s => an(t, s, band)).map((s): Rechteck => (s === 'vorn' ? { ...t, y0: t.y1 } : s === 'hinten' ? { ...t, y1: t.y0 } : s === 'ende' ? { ...t, x0: t.x1 } : { ...t, x1: t.x0 }))), ...loggien];
  for (const t of teile) for (let x = t.x0 + F / 2; x < t.x1; x += F) for (let y = t.y0 + F / 2; y < t.y1; y += F)
    if (!glas.some(g => weite(Math.max(0, g.x0 - x, x - g.x1), Math.max(0, g.y0 - y, y - g.y1)) <= HELL_BIS)) da(x, y);
}

/** Die Strecken, auf denen das Wohnen an einer Fassade liegt: was aneinanderstösst, ist eine. */
function strecken(teile: Rechteck[], sd: Seite, band: Rechteck): [number, number][] {
  const aus: [number, number][] = [];
  for (const [a, z] of teile.filter(t => an(t, sd, band)).map((t): [number, number] => (lang(sd) ? [t.x0, t.x1] : [t.y0, t.y1])).sort((p, q) => p[0] - q[0])) {
    const l = aus[aus.length - 1];
    if (l && a <= l[1] + 0.01) l[1] = Math.max(l[1], z); else aus.push([a, z]);
  }
  return aus;
}

const ZIMMER = new Map<string, Kandidat | null>(), NEBEN = new Map<string, Kandidat | null>();

/**
 * Schneidet Zimmer und Nebenraum aus dem Wohnen des Plans, bis es zur Zimmerzahl passt. `gut`: wie viel die Fassade dem Wohnen
 * wert ist (Sonne, Ruhe, 0 bis 1), null, wo keine Fenster sein dürfen; `laut`: an der Strasse nur, wo keine andere Lage geht. Ändert den Plan; false, wenn nichts zu teilen war. `reduit`: ein Reduit auch, wo es überall hell ist (Wohnung über `WOHNUNG_GROSS` im Haus mit Flügel). `was`: 3 beides, 2 nur Zimmer, 1 nur der Nebenraum.
 */
export function wohnenTeilen(p: WohnungsPlan, band: Rechteck, gut: (s: Seite) => number | null, zimmerMax: number, hoch?: Hoch, was: 1 | 2 | 3 = 3, laut: (s: Seite) => boolean = () => false, reduit = false): boolean {
  const wek = p.raeume.find(r => r.art === 'wohnen');
  if (!wek) return false;
  const n0 = p.raeume.length;
  const offen = (['vorn', 'hinten', 'anfang', 'ende'] as Seite[]).filter(s => gut(s) != null && strecken(wek.teile, s, band).length), werte = offen.map(s => `${s}${gut(s)!.toFixed(2)}${laut(s) ? '!' : ''}`).join() + p.muster;
  const loggien = p.raeume.filter(r => r.art === 'loggia').flatMap(r => r.teile), gaenge = p.raeume.filter(r => r.art === 'korridor');
  // Hinter der Wohnungstür bleibt Platz für das Entrée und den Schritt daraus ins Wohnen: vorher nahm ihn das neue Zimmer, und die ganze
  // Wohnung fiel weg (tiefes Dachgeschoss in Kloten: 136 m² Estrich).
  const et = tuerRechteck(p.tueren[p.tueren.length - 1]), vorn = [{ x0: et.x1, x1: et.x1 + ENTREE_FREI, y0: et.y0 - 0.35, y1: et.y1 + 0.35 }, { x0: et.x0 - ENTREE_FREI, x1: et.x0, y0: et.y0 - 0.35, y1: et.y1 + 0.35 }].filter(q => drin(q, wek.teile) > 0.3 * rechteckM2(q));
  const zone = () => JSON.stringify([hoch?.key, band, loggien, gaenge.map(r => r.teile)]);
  // Über 5.5 Zimmer nur, wo das Wohnen sonst weit über seinem Mass bliebe.
  while (was >= 2 && wek.m2 > WOHNEN_MAX[Math.min(5.5, p.zimmer + 1.5)] + (p.zimmer >= 4 ? 14 : 0) && p.zimmer < zimmerMax) {
    const min = WEK_MIN[Math.min(5.5, p.zimmer + 2.5)] ?? 40;
    const k = gemerkt(ZIMMER, `${min}|${werte}|${raumText(wek, p.tueren)}|${zone()}`, () => zimmerSuchen(min));
    if (!k) break;
    anwenden(wek, k);
    p.raeume.splice(p.raeume.findIndex(r => r.art === 'zimmer') + 1, 0, raum('zimmer', 'Zimmer', [k.q], 'HNF'));
    // Die Wohnungstür bleibt die letzte (index.ts sucht sie dort).
    p.tueren.splice(p.tueren.length - 1, 0, k.tuer);
    p.zimmer++;
  }
  if (was === 2 || p.raeume.some(r => r.art === 'reduit' && r.m2 >= 5) || (!reduit && dunkel(wek.teile, band, offen, loggien) < 6)) return p.raeume.length > n0;
  const min = WEK_MIN[Math.min(5.5, p.zimmer + 1.5)] ?? 36, k = gemerkt(NEBEN, `${reduit}|${min}|${werte}|${raumText(wek, p.tueren)}|${zone()}`, () => nebenSuchen(min + 4));
  if (!k) return p.raeume.length > n0;
  anwenden(wek, k);
  p.raeume.push(raum('reduit', 'Reduit', [k.q], 'NNF'));
  p.tueren.splice(p.tueren.length - 1, 0, k.tuer);
  return true;

  /** Was die verlorene Sonne kostet; unendlich, wenn das Wohnen Fassade oder Loggia verliert. Das steht fest, bevor jemand durch den Rest geht. */
  function verlust(rest: Rechteck[]): number {
    const front = (s: Seite) => Math.max(0, ...strecken(rest, s, band).map(([a, z]) => z - a));
    // Das Wohnen behält eine Front von 2.60 m; verliert es dabei seine beste Seite, kostet es so viel wie die Sonne dort.
    const best = Math.max(0, ...offen.map(s => gut(s)!)), bleibt = offen.filter(s => front(s) >= 2.6).map(s => gut(s)!);
    if (!loggien.length && !bleibt.length) return Infinity;
    const sonne = 15 * Math.max(0, 0.6 * best - Math.max(0, ...bleibt));
    if (loggien.some(l => Math.max(0, ...rest.map(t => { const x = Math.min(t.x1, l.x1) - Math.max(t.x0, l.x0), y = Math.min(t.y1, l.y1) - Math.max(t.y0, l.y0); return x > -0.13 && x < 0.01 ? y : y > -0.13 && y < 0.01 ? x : 0; })) < 1.6)) return Infinity;
    return sonne;
  }
  /** Was am Schnitt schlecht ist: dazu tote Ecken und dunkler Rest. */
  function schlecht({ rest }: Kandidat): number {
    return verlust(rest) + 6 * Math.max(0, tot(rest) - tot(wek!.teile)) + 0.5 * dunkel(rest, band, offen, loggien);
  }
  /** Prüft die Lagen in der Reihenfolge ihrer Güte; nach `genug` gültigen gilt die beste: jede Prüfung läuft durch den ganzen Raum. */
  function besteLage(lagen: { q: Rechteck; g: number }[], tuer: number, min: number, genug: number): Kandidat | null {
    let best: Kandidat | null = null, gueltig = 0, versucht = 0;
    for (const { q, g } of lagen.sort((x, y) => x.g - y.g)) {
      if (gueltig >= genug || versucht >= 90 || (best && g >= best.kosten)) break;
      versucht++;
      const k = schneiden(wek!, p.tueren, q, tuer, min, () => false, gaenge, 0, Infinity, hoch, rest => g + verlust(rest) < 60);
      if (!k) continue;
      k.kosten = g + schlecht(k);
      if (k.kosten >= 60) continue;
      gueltig++;
      if (!best || k.kosten < best.kosten - 1e-9) best = k;
    }
    return best;
  }
  /** Wie tief es hinter einer Fassade bis zur nächsten Kante ist: ein Zimmer bis dorthin lässt keinen Streifen übrig. */
  function tiefen(sd: Seite): number[] {
    const k = wek!.teile.flatMap(t => (sd === 'vorn' ? [band.y1 - t.y0] : sd === 'hinten' ? [t.y1 - band.y0] : sd === 'ende' ? [band.x1 - t.x0] : [t.x1 - band.x0]));
    return [...new Set(k.map(x => Math.round(x * 1000) / 1000))].filter(x => x >= 3 && x <= 5.4);
  }
  function zimmerSuchen(min: number): Kandidat | null {
    const lagen: { q: Rechteck; g: number }[] = [];
    // Liegen in diesem Muster alle Zimmer ruhig, kommt keines dazu, das an der Strasse liegt, auch nicht über Eck.
    const ruhig = p.muster === 'laerm' || p.muster === 'eck', lauteSeiten = (['vorn', 'hinten', 'anfang', 'ende'] as Seite[]).filter(laut);
    for (const sd of offen) for (const [a, z] of strecken(wek!.teile, sd, band)) {
      const d = lang(sd) ? band.y1 - band.y0 : band.x1 - band.x0;
      for (const b of new Set([3.0, 3.3, 3.6, 4.0, 4.4, ...(z - a >= 3 && z - a <= 4.7 ? [z - a] : [])])) for (const u of z - a - b < 0.01 ? [a] : [a, z - b]) for (const tief of new Set([...[3.4, 3.8, 4.2, 4.6].filter(x => x <= d + 1e-6), ...(d >= 3 && d <= 5.2 ? [d] : []), ...tiefen(sd)])) {
        const m2 = b * tief;
        if (u < a - 1e-6 || m2 < 12 || m2 > 17.5 || wek!.m2 - m2 < min) continue;
        const q: Rechteck = sd === 'vorn' ? { x0: u, x1: u + b, y0: band.y1 - tief, y1: band.y1 } : sd === 'hinten' ? { x0: u, x1: u + b, y0: band.y0, y1: band.y0 + tief } : sd === 'ende' ? { x0: band.x1 - tief, x1: band.x1, y0: u, y1: u + b } : { x0: band.x0, x1: band.x0 + tief, y0: u, y1: u + b };
        if (vorn.some(e => schneidet(e, q))) continue;
        const l = lauteSeiten.some(s => an(q, s, band));
        if (l && ruhig) continue;
        lagen.push({ q, g: 5 * gut(sd)! + (l ? 25 : 0) + Math.abs(m2 - 14.5) * 0.5 });
      }
    }
    return besteLage(lagen, MASSE.tuerZimmer, min, 8);
  }
  function nebenSuchen(min: number): Kandidat | null {
    const lagen: { q: Rechteck; g: number }[] = [], felder: number[] = [];
    dunkleFelder(wek!.teile, band, offen, loggien, (x, y) => { felder.push(x, y); });
    for (const t of wek!.teile) for (const b of [1.6, 2.0, 2.4, 3.0]) for (const d of [1.6, 2.0, 2.4, 3.0]) if (b * d >= 3.2 && b * d <= 8 && !(wek!.m2 - b * d < min)) for (const x of [t.x0, t.x1 - b]) for (const y of [t.y0, t.y1 - d]) {
      const q: Rechteck = { x0: x, x1: x + b, y0: y, y1: y + d };
      if (q.x0 < band.x0 + 0.6 || q.x1 > band.x1 - 0.6 || q.y0 < band.y0 + 0.6 || q.y1 > band.y1 - 0.6 || vorn.some(e => schneidet(e, q))) continue;
      let zahl = 0;
      for (let i = 0; i < felder.length; i += 2) if (felder[i] > q.x0 && felder[i] < q.x1 && felder[i + 1] > q.y0 && felder[i + 1] < q.y1) zahl++;
      const weg = zahl * F * F;
      if (weg > 2) lagen.push({ q, g: -weg }); else if (reduit && b * d >= 4) lagen.push({ q, g: Math.abs(b * d - 6) });
    }
    return besteLage(lagen, 0.7, min, 3);
  }
}

/** Die Kleinwohnung vor dem Treppenhaus: Wohnen mit Kochnische zur Fassade, das Bad am Treppenhaus, die Tür vom Geschosspodest. null, wo der Bereich zu klein ist. */
export function kleinwohnung(x0: number, breite: number, yKern: number, yb: number): WohnungsPlan | null {
  const y0 = yKern + WT, x1 = x0 + breite, V: Rechteck = { x0, y0, x1, y1: yb }, m2 = rechteckM2(V);
  if (breite < 5 || yb - y0 < 5.2 || m2 < 34 || m2 > 60) return null;
  const { badBreite: bb, badTiefe: bt, wandLeicht: WL } = MASSE, bad: Rechteck = { x0, y0, x1: x0 + bb, y1: y0 + bt };
  const wohn: Rechteck[] = [{ x0: bad.x1 + WL, x1, y0, y1: yb }, { x0, x1: bad.x1 + WL, y0: bad.y1 + WL, y1: yb }];
  const tueren: Tuer[] = [
    { achse: 'y', bei: y0 + bt - 0.6, wand: [bad.x1, bad.x1 + WL], breite: MASSE.tuerZimmer, auf: -1 },
    { achse: 'x', bei: x1 - 0.75, wand: [yKern, y0], breite: MASSE.tuer, auf: 1 },
  ];
  return { raeume: [raum('bad', 'Bad', [bad], 'NNF'), raum('wohnen', 'Wohnen/Essen/Küche', wohn, 'HNF')], tueren, zimmer: 0, muster: 'einbuendig', eingang: [x1 - 0.75, yKern + WT / 2], hinweise: [] };
}
