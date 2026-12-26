/**
 * Wo die Küche steht (Abnahme 24. Dezember: in Kloten und Maur stand die Zeile quer vor dem einzigen Zugang zum Wohnen,
 * in Lachen vor der Balkontür, und eine 4.5-Zimmer-Wohnung hatte 1.40 m Küche neben 12.5 m² Reduit).
 *
 * Die Zeile sucht sich ihre Wand im fertigen Raum: an keiner Tür und keinem Glas, mit 1.20 m Arbeitsgang davor, so dass
 * jede Tür und jedes Fenster zum Boden erreichbar bleibt; nahe an Bad oder WC (Steigzone), lieber innen als an der
 * Fassade, lieber gerade als über Eck. Wie lang sie ist, hängt an der Wohnung: `ZEILE`.
 */
import type { Hoch } from './dachgeschoss';
import { gangFuer } from './gang';
import { rechteckM2 } from './raum';
import { Raster, schneidet, tuerRechteck } from './raster';
import type { Fenster, KuechenZeile, Quelle, Raum, Rechteck, Tuer } from './typen';

/** Länge der Küchenzeile in Metern je Zimmerzahl: Spüle, Herd, Kühlschrank und je Person mehr Ablage, im Raster von 0.60 m. */
export const ZEILE: Record<number, number> = { 1.5: 2.7, 2.5: 3.0, 3.5: 3.6, 4.5: 4.2, 5.5: 4.8 };
export const ZEILE_QUELLE: Quelle = { art: 'Annahme', text: 'Annahme: Küchenzeile 2.70, 3.00, 3.60, 4.20 und 4.80 m für 1.5 bis 5.5 Zimmer, 0.60 m tief, 1.20 m Arbeitsgang davor (Praxis, nicht gelesen)' };
export const ZEILE_TIEFE = 0.6, ARBEITSGANG = 1.2;
/** Kürzer geht keine Küche einer Wohnung (Annahme). */
const KUERZESTE = 2.5;
/** Kleinste Küche in m² einer Wohnung mit 1.5 Zimmern (Annahme; die 6 m² der BBV I § 36 gelten für Mehrzimmerwohnungen). */
export const KUECHE_KLEIN = 4.5;
/** Ein Fenster über der Küchenzeile: 1.40 m hoch, Brüstung 1.10 m. */
const KUECHENFENSTER = 1.4;

/** Wo ein Raum ohne Wand an einen anderen stösst (Korridor offen zum Wohnen), als Öffnung ohne Blatt. */
export function offeneKanten(r: Raum, alle: Raum[]): Tuer[] {
  const aus: Tuer[] = [], E = 0.01;
  // Beim Schneiden bleiben Streifen von Bruchteilen eines Millimeters stehen: durch sie geht niemand (Winterthur: das Entrée galt als
  // offen zum Wohnen, und der bessere Grundriss fiel weg).
  const breit = (t: Rechteck) => t.x1 - t.x0 > 0.05 && t.y1 - t.y0 > 0.05;
  for (const o of alle) if (o !== r && o.art !== 'loggia') for (const a of r.teile.filter(breit)) for (const b of o.teile.filter(breit)) {
    const x0 = Math.max(a.x0, b.x0), x1 = Math.min(a.x1, b.x1), y0 = Math.max(a.y0, b.y0), y1 = Math.min(a.y1, b.y1);
    if (Math.abs(x1 - x0) < E && y1 - y0 > 0.3) aus.push({ achse: 'y', bei: (y0 + y1) / 2, wand: [x0, x0], breite: y1 - y0, auf: 1, ohneBlatt: true });
    if (Math.abs(y1 - y0) < E && x1 - x0 > 0.3) aus.push({ achse: 'x', bei: (x0 + x1) / 2, wand: [y0, y0], breite: x1 - x0, auf: 1, ohneBlatt: true });
  }
  return aus;
}

/** Die Teile der Räume, die ohne Wand an `r` stossen. */
export const offeneNachbarn = (r: Raum, alle: Raum[]): Rechteck[] => alle.filter(o => o !== r && offeneKanten(r, [o]).length).flatMap(o => o.teile);

/** Dasselbe Geschoss kommt in einem Haus drei- bis fünfmal, und jede Variante fragt dieselben Räume: gerechnet wird je Form einmal. */
export function gemerkt<T>(platz: Map<string, T>, schluessel: string, rechnen: () => T): T {
  const da = platz.get(schluessel);
  if (da !== undefined) return da;
  const neu = rechnen();
  if (platz.size > 4000) platz.clear();
  platz.set(schluessel, neu);
  return neu;
}
const z3 = (x: number) => Math.round(x * 1000);
const teileText = (t: Rechteck[]) => t.map(q => `${z3(q.x0)},${z3(q.y0)},${z3(q.x1)},${z3(q.y1)}`).join(';');
/** Alles, wovon die Lage von Küche und Möbeln abhängt. */
export const raumText = (r: Raum, tueren: Tuer[]) => `${r.art}|${teileText(r.teile)}|${r.fenster.map(f => `${f.seite}${f.tuer ?? ''}${z3(f.a[0])},${z3(f.a[1])},${z3(f.b[0])},${z3(f.b[1])},${bisBoden(f) ? 1 : 0}`).join(';')}|${teileText(tueren.map(tuerRechteck))}`;

type Kante = KuechenZeile['front'];
interface Stueck { front: Kante; linie: number; a: number; b: number; fassade: boolean }

/** Ob ein Glas bis zum Boden reicht: davor steht nichts. */
export const bisBoden = (f: Fenster) => !!f.tuer || f.flaeche / Math.max(0.01, Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1])) >= 2.0;

/** Die freien Wandstücke eines Raums: Kanten seiner Teile, die nicht an einen anderen Teil stossen, ohne Türen und Fenster. */
export function wandstuecke(r: Raum, tueren: Tuer[]): Stueck[] {
  const aus: Stueck[] = [], E = 0.005;
  for (const t of r.teile) for (const front of ['y1', 'y0', 'x1', 'x0'] as Kante[]) {
    // `front` y1: die Zeile steht an y0 und wird von vorn (y wächst) bedient.
    const quer = front === 'y0' || front === 'y1', linie = front === 'y1' ? t.y0 : front === 'y0' ? t.y1 : front === 'x1' ? t.x0 : t.x1;
    let st: [number, number][] = [quer ? [t.x0, t.x1] : [t.y0, t.y1]];
    const weg = (a: number, b: number) => { st = st.flatMap(([p, q]) => [[p, Math.min(q, a)], [Math.max(p, b), q]] as [number, number][]).filter(([p, q]) => q - p > 0.05); };
    for (const o of r.teile) if (o !== t) {
      const an = front === 'y1' ? o.y1 >= linie - E && o.y0 < linie - E : front === 'y0' ? o.y0 <= linie + E && o.y1 > linie + E : front === 'x1' ? o.x1 >= linie - E && o.x0 < linie - E : o.x0 <= linie + E && o.x1 > linie + E;
      if (an) weg(quer ? o.x0 : o.y0, quer ? o.x1 : o.y1);
    }
    for (const d of tueren) {
      const q = tuerRechteck(d);
      if ((d.achse === 'x') === quer && Math.min(Math.abs(d.wand[0] - linie), Math.abs(d.wand[1] - linie)) < 0.03) weg((quer ? q.x0 : q.y0) - 0.1, (quer ? q.x1 : q.y1) + 0.1);
    }
    let fassade = false;
    for (const f of r.fenster) {
      const laengs = Math.abs(f.a[1] - f.b[1]) < E;
      // Glas zur Loggia steht auf deren Kante, 0.12 m vor der Kante des Raums.
      if (laengs !== quer || Math.abs((quer ? f.a[1] : f.a[0]) - linie) > 0.14) continue;
      fassade ||= f.seite !== 'loggia';
      const [p, q] = quer ? [Math.min(f.a[0], f.b[0]), Math.max(f.a[0], f.b[0])] : [Math.min(f.a[1], f.b[1]), Math.max(f.a[1], f.b[1])];
      weg(p - 0.13, q + 0.13);
    }
    for (const [a, b] of st) aus.push({ front, linie, a, b, fassade });
  }
  // Ein Wandstück geht über die Grenze zweier Teile hinweg, wo keine Wand dazwischen steht.
  aus.sort((p, q) => p.front.localeCompare(q.front) || p.linie - q.linie || p.a - q.a);
  const eins: Stueck[] = [];
  for (const x of aus) {
    const l = eins[eins.length - 1];
    if (l && l.front === x.front && Math.abs(l.linie - x.linie) < E && x.a - l.b < 0.01) { l.b = Math.max(l.b, x.b); l.fassade ||= x.fassade; } else eins.push({ ...x });
  }
  return eins;
}

const zeile = (s: Stueck, a: number, b: number, t = ZEILE_TIEFE): Rechteck => (s.front === 'y1' ? { x0: a, x1: b, y0: s.linie, y1: s.linie + t } : s.front === 'y0' ? { x0: a, x1: b, y0: s.linie - t, y1: s.linie } : s.front === 'x1' ? { x0: s.linie, x1: s.linie + t, y0: a, y1: b } : { x0: s.linie - t, x1: s.linie, y0: a, y1: b });
/** Der Streifen vor der Zeile, `t` tief. */
export const vorZeile = (z: KuechenZeile, t: number): Rechteck => (z.front === 'y1' ? { ...z.r, y0: z.r.y1, y1: z.r.y1 + t } : z.front === 'y0' ? { ...z.r, y1: z.r.y0, y0: z.r.y0 - t } : z.front === 'x1' ? { ...z.r, x0: z.r.x1, x1: z.r.x1 + t } : { ...z.r, x1: z.r.x0, x0: z.r.x0 - t });
const schnitt = (p: Rechteck, q: Rechteck): Rechteck => ({ x0: Math.max(p.x0, q.x0), y0: Math.max(p.y0, q.y0), x1: Math.max(p.x0, q.x0, Math.min(p.x1, q.x1)), y1: Math.max(p.y0, q.y0, Math.min(p.y1, q.y1)) });
/** Fläche von `r` innerhalb der Teile (sie überlappen sich nicht). */
export const drin = (r: Rechteck, teile: Rechteck[]) => teile.reduce((s, t) => s + rechteckM2(schnitt(r, t)), 0);
const mitte = (r: Rechteck): [number, number] => [(r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2];

/** Die Schwellen eines Raums: hinter jeder Tür und vor jedem Glas bis zum Boden ein Platz von `t` Tiefe, der frei bleibt. */
export function schwellen(r: Raum, tueren: Tuer[], t = 0.7): Rechteck[] {
  const aus: Rechteck[] = [];
  const nimm = (q: Rechteck) => { const teile = r.teile.map(x => schnitt(q, x)).filter(x => rechteckM2(x) > 0.02); if (teile.reduce((s, x) => s + rechteckM2(x), 0) > 0.5 * rechteckM2(q)) aus.push(q); };
  for (const d of tueren) {
    const q = tuerRechteck(d);
    if (d.achse === 'x') { nimm({ ...q, y0: q.y1, y1: q.y1 + t }); nimm({ ...q, y1: q.y0, y0: q.y0 - t }); } else { nimm({ ...q, x0: q.x1, x1: q.x1 + t }); nimm({ ...q, x1: q.x0, x0: q.x0 - t }); }
  }
  for (const f0 of r.fenster) if (bisBoden(f0)) {
    // Vor breitem Glas bleibt die Mitte frei, mindestens 0.90 m: der Flügel zum Hinausgehen.
    const lf = Math.hypot(f0.b[0] - f0.a[0], f0.b[1] - f0.a[1]), k = Math.min(0.3, Math.max(0, (lf - 0.9) / 2)) / Math.max(lf, 0.01), auf = (u: number): [number, number] => [f0.a[0] + (f0.b[0] - f0.a[0]) * u, f0.a[1] + (f0.b[1] - f0.a[1]) * u];
    const f = { ...f0, a: auf(k), b: auf(1 - k) };
    const x0 = Math.min(f.a[0], f.b[0]), x1 = Math.max(f.a[0], f.b[0]), y0 = Math.min(f.a[1], f.b[1]), y1 = Math.max(f.a[1], f.b[1]), s = f.seite === 'loggia' ? f.zu ?? 'vorn' : f.seite, w = f.seite === 'loggia' ? 0.12 : 0;
    nimm(s === 'vorn' ? { x0, x1, y0: y0 - w - t, y1: y0 - w } : s === 'hinten' ? { x0, x1, y0: y0 + w, y1: y0 + w + t } : s === 'ende' ? { x0: x0 - w - t, x1: x0 - w, y0, y1 } : { x0: x0 + w, x1: x0 + w + t, y0, y1 });
  }
  return aus;
}

/** Ein Raum im Raster von 10 cm. */
function rasterAus(teile: Rechteck[]): Raster {
  const R = new Raster(Math.min(...teile.map(t => t.x0)) - 0.2, Math.min(...teile.map(t => t.y0)) - 0.2, Math.max(...teile.map(t => t.x1)) + 0.2, Math.max(...teile.map(t => t.y1)) + 0.2, 0.1);
  for (const t of teile) R.fuellen(t, 1);
  return R;
}

/** Ob man im Raum von jeder Schwelle zu jeder kommt, mit der Breite `b`, wenn `weg` verstellt ist. */
export function durchgehend(teile: Rechteck[], sw: Rechteck[], weg: Rechteck[], b = 0.8): boolean {
  if (sw.length < 1) return true;
  const R = rasterAus(teile);
  for (const w of weg) R.fuellen(w, 0);
  // Eine Schwelle gilt als erreicht, wenn man in ihr steht oder bis 0.25 m an sie heran: sie ist schmaler als der Raster grob, und gelaufen wird in Schritten von zwei Feldern.
  const um = sw.map(s => ({ x0: s.x0 - 0.25, y0: s.y0 - 0.25, x1: s.x1 + 0.25, y1: s.y1 + 0.25 })), w = R.gehen(um.slice(0, 1), Math.min(b, 0.8));
  return um.every(s => R.erreicht(w, [s]));
}

/** Wie `durchgehend`, für viele Türen auf einmal: gelaufen wird einmal, dann nur noch gefragt, ob auch ihre Schwelle erreicht ist. null, wenn schon die Schwellen `sw` nicht zusammenhängen. */
export function gangNetz(teile: Rechteck[], sw: Rechteck[], b = 0.8): ((s: Rechteck[]) => boolean) | null {
  if (!sw.length) return s => durchgehend(teile, s, [], b);
  const R = rasterAus(teile), um = (s: Rechteck) => ({ x0: s.x0 - 0.25, y0: s.y0 - 0.25, x1: s.x1 + 0.25, y1: s.y1 + 0.25 }), w = R.gehen([um(sw[0])], Math.min(b, 0.8));
  const da = (s: Rechteck) => R.erreicht(w, [um(s)]);
  return sw.every(da) ? s => s.every(da) : null;
}

interface Lage { zeilen: KuechenZeile[]; kosten: number }

/** Zimmerzahl auf die Tabelle: 1.5 bis 5.5. */
export const zeileSoll = (zimmer: number) => ZEILE[Math.max(1.5, Math.min(5.5, zimmer))] ?? 3.6;
export const zeileLaenge = (r: Raum) => (r.kuecheZeilen ?? []).reduce((s, z) => s + Math.max(z.r.x1 - z.r.x0, z.r.y1 - z.r.y0), 0);

/**
 * Stellt die Küchenzeile in den Wohnraum `wek`: setzt `kuecheZeilen`, `kuecheZone` und `kueche` (Fläche der Küche: Zeile
 * mit Bedienfläche, 2.40 m tief). `meiden`: Zuschlag für eine Lage, etwa unter der Dachschräge. false, wenn nirgends eine Küche Platz hat, ohne einen Weg zu verstellen.
 */
export function kuecheStellen(wek: Raum, alle: Raum[], tueren: Tuer[], zimmer: number, meiden: (r: Rechteck) => number = () => 0, hoch?: Hoch): boolean {
  const zeilen = gemerkt(KUECHEN, `${hoch?.key ?? ''}|${zimmer}|${raumText(wek, tueren)}|${teileText(alle.filter(r => r.art === 'bad' || r.art === 'dusche' || (r !== wek && r.art === 'korridor')).flatMap(r => r.teile))}|${teileText(wek.teile.filter(t => meiden(t) > 0))}`, () => kuecheSuchen(wek, alle, tueren, zimmer, meiden, hoch));
  if (!zeilen) return false;
  setzen(wek, zeilen);
  // Glas, vor dem die Zeile steht, wird ein Fenster mit Brüstung darüber.
  for (const f of verstellt(wek, zeilen)) { f.kueche = true; f.flaeche = Math.min(f.flaeche, Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]) * KUECHENFENSTER); }
  return wek.kueche! >= (zimmer < 2 ? KUECHE_KLEIN : 6) - 1e-6;
}

/**
 * Findet die Küche keine Wand, weil die Badtür mitten in der einzigen sitzt, geht das Bad an einer anderen Seite auf
 * (Dietlikerstrasse 52, Attika: 2.62 m Wand zum Bad, die Tür darin). Ändert `tueren` nur, wenn es damit geht.
 */
export function badTuerVersetzen(wek: Raum, alle: Raum[], tueren: Tuer[], zimmer: number, meiden?: (r: Rechteck) => number, hoch?: Hoch): boolean {
  const bad = alle.find(r => r.art === 'bad')?.teile[0];
  const i = bad ? tueren.findIndex(t => { const q = tuerRechteck(t); return schneidet(q, bad, 0.02) && t.breite < 0.9; }) : -1;
  if (!bad || i < 0) return false;
  const alt = tueren[i], b = alt.breite, WL = 0.12, r = b / 2 + 0.1;
  const seiten: Tuer[] = [
    ...[bad.y0 + r, bad.y1 - r].flatMap(y => [{ achse: 'y' as const, bei: y, wand: [bad.x0 - WL, bad.x0] as [number, number], breite: b, auf: 1 as const }, { achse: 'y' as const, bei: y, wand: [bad.x1, bad.x1 + WL] as [number, number], breite: b, auf: -1 as const }]),
    ...[bad.x0 + r, bad.x1 - r].flatMap(x => [{ achse: 'x' as const, bei: x, wand: [bad.y1, bad.y1 + WL] as [number, number], breite: b, auf: -1 as const }]),
  ];
  for (const t of seiten) {
    // Vor der neuen Tür liegt das Wohnen, 0.80 m tief.
    const q = tuerRechteck(t), vor = t.achse === 'y' ? (t.auf > 0 ? { ...q, x0: q.x0 - 0.8, x1: q.x0 } : { ...q, x0: q.x1, x1: q.x1 + 0.8 }) : { ...q, y0: q.y1, y1: q.y1 + 0.8 };
    if (drin(vor, wek.teile) < rechteckM2(vor) - 0.01 || (hoch && !hoch.hoch(q))) continue;
    tueren[i] = t;
    if (kuecheStellen(wek, alle, tueren, zimmer, meiden, hoch)) return true;
  }
  tueren[i] = alt;
  return false;
}

const verstellt = (wek: Raum, zeilen: KuechenZeile[]) => wek.fenster.filter(f => f.seite !== 'loggia' && zeilen.some(z => schneidet(z.r, { x0: Math.min(f.a[0], f.b[0]) - 0.13, x1: Math.max(f.a[0], f.b[0]) + 0.13, y0: Math.min(f.a[1], f.b[1]) - 0.13, y1: Math.max(f.a[1], f.b[1]) + 0.13 })));
const KUECHEN = new Map<string, KuechenZeile[] | null>();

/** Erst mit jedem Glas frei; findet sich so keine Wand, darf die Zeile vor ein Nebenfenster (nie vor das grösste und nie vor die Loggia). */
function kuecheSuchen(wek: Raum, alle: Raum[], tueren: Tuer[], zimmer: number, meiden: (r: Rechteck) => number, hoch?: Hoch): KuechenZeile[] | null {
  const soll = zeileSoll(zimmer), lang = (z: KuechenZeile[] | null) => (z ? z.reduce((s, q) => s + Math.max(q.r.x1 - q.r.x0, q.r.y1 - q.r.y0), 0) : 0);
  const frei = kuecheMit(wek, alle, tueren, zimmer, meiden, hoch);
  if (lang(frei) >= soll - 0.01) return frei;
  const aussen = wek.fenster.filter(f => f.seite !== 'loggia').sort((a, b) => b.flaeche - a.flaeche), haupt = aussen.slice(0, 1);
  const zweite = kuecheMit({ ...wek, fenster: wek.fenster.filter(f => f.seite === 'loggia' || haupt.includes(f)) }, alle, tueren, zimmer, meiden, hoch);
  if (!zweite || lang(zweite) <= lang(frei) + 0.25) return frei;
  // Die Fenster genügen auch so (§ 302 Abs. 2 PBG ZH: ein Zehntel der Bodenfläche).
  const weg = verstellt(wek, zweite), licht = wek.fenster.reduce((s, f) => s + (weg.includes(f) ? Math.min(f.flaeche, Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]) * KUECHENFENSTER) : f.flaeche), 0);
  return licht >= wek.m2 / 10 ? zweite : frei;
}

function kuecheMit(wek: Raum, alle: Raum[], tueren0: Tuer[], zimmer: number, meiden: (r: Rechteck) => number, hoch?: Hoch): KuechenZeile[] | null {
  const tueren = [...tueren0, ...offeneKanten(wek, alle)];
  // Wo der Korridor offen ans Wohnen stösst, geht man auch durch ihn von der Küche zum Tisch.
  const wege = [...wek.teile, ...offeneNachbarn(wek, alle)];
  const st = wandstuecke(wek, tueren), sw = schwellen(wek, tueren), nass = alle.filter(r => r.art === 'bad' || r.art === 'dusche').flatMap(r => r.teile);
  const soll = zeileSoll(zimmer), geht = gangFuer(wek, alle, tueren0);
  const zumNass = (r: Rechteck) => (nass.length ? Math.min(...nass.map(n => Math.hypot(Math.max(0, n.x0 - r.x1, r.x0 - n.x1), Math.max(0, n.y0 - r.y1, r.y0 - n.y1)))) : 0);
  // Die Stirn der Zeile bleibt 0.12 m vor jedem Glas bis zum Boden weg, auch wo dessen Mitte frei wäre.
  const glas = wek.fenster.filter(bisBoden).map(f => ({ x0: Math.min(f.a[0], f.b[0]), x1: Math.max(f.a[0], f.b[0]), y0: Math.min(f.a[1], f.b[1]), y1: Math.max(f.a[1], f.b[1]) }));
  // Dasselbe neben jeder Tür: die Stirn stand in Uster bündig an der Zimmertür der Wand quer dazu (Abnahme 25. Dezember).
  // Das Stück der Wand, in dem die Tür sitzt, spart `wandstuecke` aus, nicht aber die Wand, auf die die Zeile zuläuft.
  const oeffnungen = [...glas, ...tueren0.map(tuerRechteck)];
  const vorGlas = (q: Rechteck) => oeffnungen.some(g => schneidet(q, g, 0.13));
  const gut = (z: KuechenZeile) => {
    if (drin(z.r, wek.teile) < rechteckM2(z.r) - 0.01 || vorGlas(z.r)) return false;
    // Unter der Schräge: wo man an der Zeile steht, ist es 2.00 m hoch.
    if (hoch && !hoch.hoch(vorZeile(z, 0.6))) return false;
    const g = vorZeile(z, ARBEITSGANG);
    return drin(g, wek.teile) >= 0.98 * rechteckM2(g) && !sw.some(s => schneidet(s, z.r));
  };
  const kosten = (z: KuechenZeile, s: Stueck) => zumNass(z.r) + (s.fassade ? 1.5 : 0) + meiden(z.r);
  // In Schritten von 0.30 m kürzer, zuletzt mit der kürzesten.
  for (const L of [...Array.from({ length: Math.floor((soll - KUERZESTE) / 0.3 + 1 - 1e-6) }, (_, i) => soll - 0.3 * i), KUERZESTE]) {
    const lagen: Lage[] = [];
    // Gerade: an beiden Enden des Wandstücks und dazwischen alle 0.30 m.
    for (const s of st) if (s.b - s.a >= L - 1e-6) for (const a of stellen(s.a, s.b - L, 0.13)) {
      const z: KuechenZeile = { r: zeile(s, a, a + L), front: s.front };
      // Nicht mitten an der Wand: wer an einem Ende steht, lässt ein brauchbares Stück frei.
      const rand = Math.min(a - s.a, s.b - L - a);
      if (gut(z)) lagen.push({ zeilen: [z], kosten: kosten(z, s) + Math.min(rand, 0.6) });
    }
    // Gerade mit freiem Ende: die Zeile steht mindestens zu zwei Dritteln an der Wand und ragt als Halbinsel darüber hinaus.
    for (const s of st) for (const e of [-1, 1]) {
      const an = Math.min(s.b - s.a, L - 0.3);
      if (an < (2 / 3) * L - 1e-6 || s.b - s.a >= L - 1e-6) continue;
      const a = e > 0 ? s.b - an : s.a - (L - an), z: KuechenZeile = { r: zeile(s, a, a + L), front: s.front };
      if (gut(z)) lagen.push({ zeilen: [z], kosten: kosten(z, s) + 0.5 });
    }
    // Über Eck: zwei Wandstücke, die sich in einer Ecke treffen.
    for (const s of st) if (s.front === 'y0' || s.front === 'y1') for (const t of st) if (t.front === 'x0' || t.front === 'x1') {
      const xE = t.linie, yE = s.linie;
      const amS = Math.abs(s.a - xE) < 0.03 && t.front === 'x1' ? 1 : Math.abs(s.b - xE) < 0.03 && t.front === 'x0' ? -1 : 0;
      const amT = Math.abs(t.a - yE) < 0.03 && s.front === 'y1' ? 1 : Math.abs(t.b - yE) < 0.03 && s.front === 'y0' ? -1 : 0;
      if (!amS || !amT) continue;
      for (const ls of [2.5, 1.9, 3.1, 1.6]) {
        const lt = L - ls + ZEILE_TIEFE;
        if (ls > s.b - s.a + 1e-6 || lt > t.b - t.a + 1e-6 || lt < ZEILE_TIEFE + 0.6) continue;
        const a: KuechenZeile = { front: s.front, r: amS > 0 ? zeile(s, s.a, s.a + ls) : zeile(s, s.b - ls, s.b) };
        const b: KuechenZeile = { front: t.front, r: amT > 0 ? zeile(t, t.a + ZEILE_TIEFE, t.a + lt) : zeile(t, t.b - lt, t.b - ZEILE_TIEFE) };
        if (!gutEck(a, b)) continue;
        lagen.push({ zeilen: [a, b], kosten: (kosten(a, s) + kosten(b, t)) / 2 + 0.8 });
      }
    }
    // Die billigste Lage, neben der noch ein Esstisch steht; sonst die billigste überhaupt.
    // Ab zwei Räumen mindestens 6 m² Küche (BBV I § 36), mit der Bedienfläche.
    // Und man kommt überall hin: an die ganze Zeile, vor jede Tür, in jeden Teil des Raums (gang.ts).
    let frei: Lage | null = null;
    for (const l of lagen.filter(l => kuechenFlaeche(l.zeilen, wek.teile) >= (zimmer < 2 ? KUECHE_KLEIN : 6) - 1e-6).sort((a, b) => a.kosten - b.kosten).slice(0, 12)) {
      const mitTisch = tischPlatz(l.zeilen);
      if ((frei && !mitTisch) || !durchgehend(wege, sw, l.zeilen.map(z => z.r), 0.8) || !geht([], l.zeilen)) continue;
      frei = l;
      if (mitTisch) break;
    }
    if (frei) return frei.zeilen;
  }
  return null;

  function gutEck(a: KuechenZeile, b: KuechenZeile): boolean {
    const voll = (z: KuechenZeile) => drin(z.r, wek.teile) >= rechteckM2(z.r) - 0.01 && !vorGlas(z.r) && !sw.some(s => schneidet(s, z.r)) && (!hoch || hoch.hoch(vorZeile(z, 0.6)));
    // Der Arbeitsgang gilt ausserhalb der Ecke: vor dem einen Schenkel steht in der Ecke der andere.
    const gang = (z: KuechenZeile, o: KuechenZeile) => { const g = vorZeile(z, ARBEITSGANG); return drin(g, wek.teile) - rechteckM2(schnitt(g, o.r)) >= rechteckM2(g) - ZEILE_TIEFE * ARBEITSGANG - 0.02; };
    return voll(a) && voll(b) && gang(a, b) && gang(b, a);
  }
  /** Neben der Küche bleibt Platz für den Esstisch mit Stühlen (3.00 × 2.10 m, moebel.ts). */
  function tischPlatz(z: KuechenZeile[]): boolean {
    const R = rasterAus(wek.teile);
    for (const x of z) { R.fuellen(x.r, 0); R.fuellen(vorZeile(x, ARBEITSGANG), 0); }
    return R.hatPlatz(3.0, 2.1);
  }
}

const stellen = (a: number, b: number, vor: number) => { const aus = [a, b, ...(b - a > vor ? [a + vor, b - vor] : [])]; for (let x = a + 0.3; x < b - 0.05; x += 0.3) aus.push(x); return aus; };

/** Fläche der Küche: jede Zeile mit ihrer Bedienfläche 2.40 m tief, im Raum, das Doppelte in der Ecke nur einmal. */
function kuechenFlaeche(zeilen: KuechenZeile[], teile: Rechteck[]): number {
  const zonen = zeilen.map(z => { const v = vorZeile(z, 2.4 - ZEILE_TIEFE); return { x0: Math.min(z.r.x0, v.x0), y0: Math.min(z.r.y0, v.y0), x1: Math.max(z.r.x1, v.x1), y1: Math.max(z.r.y1, v.y1) }; });
  const doppelt = zonen.length > 1 ? drin(schnitt(zonen[0], zonen[1]), teile) : 0;
  return zonen.reduce((s, z) => s + drin(z, teile), 0) - doppelt;
}

function setzen(r: Raum, zeilen: KuechenZeile[]) {
  r.kuecheZeilen = zeilen;
  r.kueche = kuechenFlaeche(zeilen, r.teile);
  // Die Zone, die Möbel frei lassen: Zeile und Arbeitsgang.
  const eng = zeilen.map(z => { const v = vorZeile(z, ARBEITSGANG); return [z.r, v]; }).flat();
  r.kuecheZone = { x0: Math.min(...eng.map(e => e.x0)), y0: Math.min(...eng.map(e => e.y0)), x1: Math.max(...eng.map(e => e.x1)), y1: Math.max(...eng.map(e => e.y1)) };
}

/** Freie Rechtecke von l × b (in beiden Lagen) in den Teilen, die `weg` nicht berühren, das nächste an `bei` zuerst. */
export function freieRechtecke(teile: Rechteck[], weg: Rechteck[], l: number, b: number, bei: [number, number]): Rechteck[] {
  const aus: { r: Rechteck; k: number }[] = [];
  const x0 = Math.min(...teile.map(t => t.x0)), x1 = Math.max(...teile.map(t => t.x1)), y0 = Math.min(...teile.map(t => t.y0)), y1 = Math.max(...teile.map(t => t.y1));
  for (const [w, d] of l === b ? [[l, b]] : [[l, b], [b, l]]) {
    const xs = lagenAuf(x0, x1 - w, [...teile, ...weg].flatMap(t => [t.x0, t.x1, t.x0 - w, t.x1 - w])), ys = lagenAuf(y0, y1 - d, [...teile, ...weg].flatMap(t => [t.y0, t.y1, t.y0 - d, t.y1 - d]));
    for (const x of xs) for (const y of ys) {
      const r: Rechteck = { x0: x, y0: y, x1: x + w, y1: y + d };
      if (weg.some(q => schneidet(q, r)) || drin(r, teile) < w * d - 0.005) continue;
      const m = mitte(r);
      aus.push({ r, k: Math.hypot(m[0] - bei[0], m[1] - bei[1]) });
    }
  }
  return aus.sort((p, q) => p.k - q.k).map(x => x.r);
}
const lagenAuf = (a: number, b: number, extra: number[]) => { if (b < a - 1e-6) return []; const s = [a, b, ...extra.filter(x => x >= a - 1e-9 && x <= b + 1e-9)]; for (let x = a + 0.3; x < b; x += 0.3) s.push(x); return [...new Set(s.map(x => Math.round(x * 1000) / 1000))].sort((p, q) => p - q); };

