/**
 * Die Belegung eines Geschosses entlang der Fassade: wo die Treppenhäuser
 * stehen und wie breit jede Wohnung ist.
 *
 * Muster: Zweispänner (je Treppenhaus links und rechts eine Wohnung) mit
 * einem oder mehreren Treppenhäusern, oder ein Einspänner (eine Wohnung
 * neben dem Treppenhaus). Die Breiten folgen dem Ausbauraster von 0.30 m;
 * gewählt wird mit dynamischer Programmierung die Teilung, deren Wohnungen
 * am besten in die Grössen ihrer Zimmerzahl passen (Halter/BWO 2012) und
 * dem Mix nahekommen. Jede Wohnung wird dafür wirklich geplant
 * (raeume.ts): eine Breite, die keinen Grundriss ergibt, gibt es nicht.
 *
 * Verglichen werden die Muster an den Kosten je Wohnung; jedes
 * Treppenhaus kostet dazu 0.3 (Annahme: es braucht Fläche und Geld). Über 900 m²
 * Geschossfläche verlangt die VKF zwei Treppenhäuser.
 */
import { GROESSEN, KERN_BREITE, MASSE, MIX } from './katalog';
import { WOHNUNG_GROSS } from './teilen';
import { planeWohnung, type Lage, type WohnungsPlan } from './raeume';
import { tuerInDenTrakt, type TraktTuer } from './trakt';

const { wandTragend: WT, raster } = MASSE;

export type Teil = { art: 'kern' } | { art: 'wohnung'; vorKern: number; s: 1 | -1 };
export interface Belegung {
  muster: 'zweispaenner' | 'einspaenner';
  kerne: number;
  /** Die Teile von x = innen links an, mit ihrer Breite; zwischen zwei Teilen je eine tragende Wand. */
  teile: (Teil & { x0: number; breite: number })[];
  kosten: number;
}

/** Was die Wohnung an einer Stirn im Trakt daneben hat (trakt.ts). */
interface ImTrakt { plan: { zimmer: number }; hnf: number; /** Seine Tür im Haus der Wohnung. */ tuer: TraktTuer; /** An einer Längsseite: wie weit die Tür von der Innenkante der Stirn liegt, an der die Wohnung endet, Meter. */ abStirn: number }
/** Trakte an den Enden des Hauses: an der Stirn, oder an der Längsseite daneben. */
export interface AnStirn { anfang?: ImTrakt; ende?: ImTrakt }

const hnfVon = (p: WohnungsPlan) => p.raeume.filter(r => r.flaechenart === 'HNF').reduce((s, r) => s + r.m2, 0);

/** Die breiteste Wohnung entlang der Fassade, Meter; wo sonst nichts aufgeht, 2 m mehr. */
const BREITEST = 14.0;
/** Wie schlecht eine Wohnung in ihre Grösse und den Mix passt; unendlich, wenn sie sich nicht planen lässt. */
export function wohnungsKosten(p: WohnungsPlan | { grund: string }, mix: Record<number, number> = MIX, gewicht = 0.5, trakt?: ImTrakt): number {
  if ('grund' in p) return Infinity;
  const zi = Math.min(5.5, p.zimmer + (trakt?.plan.zimmer ?? 0) + 1.5);
  const g = GROESSEN[zi] ?? GROESSEN[4.5];
  const hnf = hnfVon(p) + (trakt?.hnf ?? 0);
  return (Math.max(0, g.von - hnf) + Math.max(0, hnf - g.bis)) / 10 + (1 - (mix[zi] ?? 0)) * gewicht
    // Über 150 m² sucht niemand eine Wohnung im Mehrfamilienhaus: lieber eine mehr (Abnahme 25. Dezember; Annahme).
    + Math.max(0, hnf - WOHNUNG_GROSS) / 4;
}

/** Die Muster, die für diese Länge in Frage kommen: Zweispänner mit 1 bis 6 Kernen, dann der Einspänner. */
function muster(kerneMin: number, kb: number, spiegeln: boolean, nurEinspaenner = false, vorKern = kb): Teil[][] {
  const aus: Teil[][] = [];
  if (nurEinspaenner) return [spiegeln ? [{ art: 'wohnung', vorKern, s: -1 }, { art: 'kern' }] : [{ art: 'kern' }, { art: 'wohnung', vorKern, s: 1 }]];
  for (let nk = Math.max(1, kerneMin); nk <= 6; nk++) {
    const t: Teil[] = [];
    for (let i = 0; i < nk; i++) t.push({ art: 'wohnung', vorKern, s: -1 }, { art: 'kern' }, { art: 'wohnung', vorKern: 0, s: 1 });
    aus.push(t);
  }
  // Der Einspänner gespiegelt: das Treppenhaus am Ende, die Wohnung läuft zum Anfang (über Eck zur sonnigeren Stirnseite).
  if (kerneMin <= 1) aus.push(spiegeln ? [{ art: 'wohnung', vorKern, s: -1 }, { art: 'kern' }] : [{ art: 'kern' }, { art: 'wohnung', vorKern, s: 1 }]);
  return aus;
}

/**
 * Die beste Belegung für ein Geschoss von `x0` bis `x1` (innen). `lage` ist das Regelgeschoss, an dem geplant
 * wird. `kerneMin`: so viele Treppenhäuser mindestens (VKF, 900 m²). `vorKern`: Breite vor dem Treppenhaus, die eine Wohnung
 * dazunimmt; 0 im tiefen Haus, wo dort der Gang liegt (tiefhaus.ts).
 */
export function belegen(x0: number, x1: number, lage: Lage, kerneMin = 1, kb: number = KERN_BREITE, spiegeln = false, mix: Record<number, number> = MIX, gewicht = 0.5, zimmerMax = 4, kernKosten = 0.3, nurEinspaenner = false, breitest = BREITEST, schmalst = 3.0, vorKern = kb, trakte?: AnStirn): Belegung | null {
  const Li = x1 - x0;
  const merk = new Map<string, number>();
  const kosten = (B: number, vk: number, trakt?: ImTrakt) => {
    const key = `${B.toFixed(2)}|${vk}${trakt ? `|${trakt === trakte!.anfang ? 'a' : 'e'}` : ''}`;
    let c = merk.get(key);
    if (c === undefined) {
      const plane = (muster: Lage['muster'], zm: number) => planeWohnung({ xE: 0, s: 1, B, vorKern: vk }, { ...lage, muster }, zm);
      // An einem Trakt kommen alle Muster in Frage (index.ts), solange ihr Korridor oder Wohnen an seiner Tür liegt.
      if (!trakt) c = wohnungsKosten(plane(lage.muster, zimmerMax), mix, gewicht);
      else c = Math.min(...(['korridor', 'ohne', 'laerm', 'einbuendig'] as const).map(m => { for (let zm = Math.max(0, zimmerMax - trakt.plan.zimmer); zm >= 0; zm--) { const p = plane(m, zm); const { seite, bei } = trakt.tuer, laengs = seite === 'vorn' || seite === 'hinten'; if (!('grund' in p) && tuerInDenTrakt(p, laengs ? { seite, bei: B - trakt.abStirn } : { seite: 'ende', bei }, laengs ? (seite === 'vorn' ? lage.yb : lage.ya) : B, 0.1)) return wohnungsKosten(p, mix, gewicht, trakt); } return Infinity; }));
      merk.set(key, c);
    }
    return c;
  };
  const MIN = schmalst, MAX = breitest;
  let beste: Belegung | null = null;
  for (const t of muster(kerneMin, kb, spiegeln, nurEinspaenner, vorKern)) {
    const nk = t.filter(x => x.art === 'kern').length;
    const wohnungen = t.filter((x): x is Extract<Teil, { art: 'wohnung' }> => x.art === 'wohnung');
    const R = Li - nk * kb - (t.length - 1) * WT;
    if (R < wohnungen.length * MIN - 1e-6) continue;
    // Dynamische Programmierung über die Wohnungen: Schritte von 0.30 m, der Rest unter einem Schritt geht an die letzte.
    const S = Math.floor(R / raster + 1e-6), rest = R - S * raster;
    const lo = Math.ceil(MIN / raster - 1e-6), hi = Math.floor(MAX / raster + 1e-6);
    const n = wohnungen.length;
    const best: number[][] = Array.from({ length: n + 1 }, () => new Array(S + 1).fill(Infinity));
    const wahl: number[][] = Array.from({ length: n + 1 }, () => new Array(S + 1).fill(-1));
    best[0][0] = 0;
    for (let i = 0; i < n; i++) for (let s = 0; s <= S; s++) {
      if (best[i][s] === Infinity) continue;
      for (let b = lo; b <= hi && s + b <= S; b++) {
        const breite = b * raster + (i === n - 1 ? rest : 0);
        if (i === n - 1 && s + b !== S) continue;
        const c = best[i][s] + kosten(breite, wohnungen[i].vorKern, i === 0 && wohnungen[i].s === -1 ? trakte?.anfang : i === n - 1 && wohnungen[i].s === 1 ? trakte?.ende : undefined);
        if (c < best[i + 1][s + b]) { best[i + 1][s + b] = c; wahl[i + 1][s + b] = b; }
      }
    }
    if (best[n][S] === Infinity) continue;
    const breiten: number[] = [];
    for (let i = n, s = S; i > 0; i--) { const b = wahl[i][s]; breiten.unshift(b * raster + (i === n ? rest : 0)); s -= b; }
    const total = best[n][S] / n + nk * kernKosten;
    if (beste && total >= beste.kosten - 1e-9) continue;
    let x = x0, w = 0;
    const teile = t.map(teil => {
      const breite = teil.art === 'kern' ? kb : breiten[w++];
      const r = { ...teil, x0: x, breite };
      x += breite + WT;
      return r;
    });
    beste = { muster: nk === 1 && t.length === 2 ? 'einspaenner' : 'zweispaenner', kerne: nk, teile, kosten: total };
  }
  // Mit Lift geht zwischen einem und zwei Treppenhäusern eine Länge verloren (35 bis 36 m: zwei Wohnungen wären breiter als
  // 14 m, vier schmaler als 6 m), und das Haus stand mit 20 Wohnungen ohne Lift da (Zufallsprüfung 25. Dezember).
  if (!beste && breitest < BREITEST + 2) return belegen(x0, x1, lage, kerneMin, kb, spiegeln, mix, gewicht, zimmerMax, kernKosten, nurEinspaenner, BREITEST + 2, schmalst, vorKern, trakte);
  return beste;
}
