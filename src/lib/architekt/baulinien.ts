/**
 * Auf welcher Seite einer Verkehrsbaulinie die Strasse liegt, nachgesehen an der Amtlichen Vermessung.
 *
 * Der Kanton führt je Linie eine Wirkseite («wirksam links» oder «rechts» der Laufrichtung). Bis zum 25. Dezember 2026 galt
 * sie ungeprüft. An Q20, Q07 und Q21 in Zürich führt er «rechts», die Strasse liegt aber links: die Studie sperrte
 * die ganze Bauseite («435 von 435 m² liegen im Baulinienraum») und sagte «kein Haus», wo eines mit Baujahr 2016 steht.
 *
 * Gemessen wird quer zur Linie, alle zwei Meter, auf beiden Seiten: was kommt zuerst, die Strasse oder ein Haus? Dazu die
 * nächste andere Verkehrsbaulinie: schaut sie zurück, liegt der Baulinienraum zwischen den beiden.
 */
import { abstandStrecken, enthaelt, kanten, rahmen, type Flaeche, type Punkt } from '@/lib/architekt/geometrie';
import type { Baulinie, Boden } from '@/lib/architekt/typen';

export interface Wirkseite {
  /** +1 links der Laufrichtung, -1 rechts: damit wird gerechnet. */
  seite: 1 | -1;
  /** `belegt`: die Vermessung zeigt dort die Strasse. `gedreht`: sie zeigt sie auf der anderen Seite. `unklar`: weder noch. */
  stand: 'belegt' | 'gedreht' | 'unklar';
  /** Anteil der Linie, an dem auf dieser Seite zuerst die Strasse kommt, für die Wirkseite des Kantons und die andere. */
  strasse: { kanton: number; andere: number };
  /** Anteil, an dem auf der Wirkseite des Kantons eine Baulinie gegenüberliegt, die zurückschaut. */
  gegenueber: number;
}

/** So weit neben der Linie wird nach Strasse oder Haus gesucht, Meter (Vorgärten in Zürich sind bis rund 6 m tief). */
const SUCHEN = 8;
/** So weit weg liegt die Linie der anderen Strassenseite höchstens, Meter. */
const GEGENUEBER = 45;
/** Kommt nahe an der Linie weder Strasse noch Baulücke (sie läuft durch ein Haus), zählt, auf welcher Seite die Strasse näher liegt, Meter. */
const WEITER = 30;
const VERKEHR = new Set<Boden['art']>(['strasse', 'trottoir', 'verkehrsinsel', 'bahn']);

const seiteVon = (b: Baulinie): 1 | -1 => (b.wirkseite === 'links' ? 1 : -1);

/** Strahl von p in Richtung n: Abstand zur Strecke, null: trifft sie nicht. */
function treffer(p: Punkt, n: Punkt, a: Punkt, b: Punkt): number | null {
  const dx = b[0] - a[0], dy = b[1] - a[1], det = n[1] * dx - n[0] * dy;
  if (Math.abs(det) < 1e-9) return null;
  const wx = a[0] - p[0], wy = a[1] - p[1], t = (wy * dx - wx * dy) / det, u = (n[0] * wy - n[1] * wx) / det;
  return u >= 0 && u <= 1 ? t : null;
}

const merk = new WeakMap<Boden[], { linien: Baulinie[]; out: Map<Baulinie, Wirkseite> }>();
/** Jede Verkehrsbaulinie mit ihrer geprüften Seite, in der Reihenfolge des Kantons. Je Lage einmal gerechnet. */
export function wirkseitenPruefen(linien: Baulinie[], boden: Boden[]): Map<Baulinie, Wirkseite> {
  const da = merk.get(boden);
  if (da?.linien === linien) return da.out;
  const alle = boden.filter(b => b.umriss.length).map(b => ({ b, f: b.umriss as Flaeche, r: rahmen(b.umriss) }));
  const am = (p: Punkt) => alle.filter(x => p[0] >= x.r[0] && p[0] <= x.r[2] && p[1] >= x.r[1] && p[1] <= x.r[3] && enthaelt(x.f, p));
  const verkehr = linien.filter(l => l.verkehr);
  const out = new Map<Baulinie, Wirkseite>();
  for (const l of verkehr) {
    const k = seiteVon(l);
    let summe = 0, gegen = 0;
    const strasse = { 1: 0, [-1]: 0 } as Record<1 | -1, number>, naeher = { 1: 0, [-1]: 0 } as Record<1 | -1, number>;
    for (let i = 0; i + 1 < l.linie.length; i++) {
      const a = l.linie[i], b = l.linie[i + 1], lang = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (lang < 0.05) continue;
      const teile = Math.ceil(lang / 2);
      for (let j = 0; j < teile; j++) {
        const t = (j + 0.5) / teile, p: Punkt = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], w = lang / teile;
        const n = (s: 1 | -1): Punkt => [(-(b[1] - a[1]) / lang) * s, ((b[0] - a[0]) / lang) * s];
        const erste = { 1: null, [-1]: null } as Record<1 | -1, 'strasse' | 'haus' | null>;
        let daten = false;
        for (const s of [1, -1] as const) for (let d = 0.5; d <= SUCHEN && !erste[s]; d += 0.5) {
          const hier = am([p[0] + n(s)[0] * d, p[1] + n(s)[1] * d]);
          if (hier.length) daten = true;
          if (hier.some(x => VERKEHR.has(x.b.art))) erste[s] = 'strasse';
          else if (hier.some(x => x.b.art === 'gebaeude' && !/nebengeb/i.test(x.b.text))) erste[s] = 'haus';
        }
        // Ausserhalb des geholten Umkreises sagt die Vermessung nichts.
        if (!daten) continue;
        summe += w;
        for (const s of [1, -1] as const) if (erste[s] === 'strasse') strasse[s] += w;
        const bis = ([1, -1] as const).map(s => { for (let d = 0.5; d <= WEITER; d += 1) if (am([p[0] + n(s)[0] * d, p[1] + n(s)[1] * d]).some(x => VERKEHR.has(x.b.art))) return d; return Infinity; });
        if (Math.abs(bis[0] - bis[1]) >= 3 || Number.isFinite(bis[0]) !== Number.isFinite(bis[1])) naeher[bis[0] < bis[1] ? 1 : -1] += w;
        let nah = Infinity, zurueck = false;
        for (const g of verkehr) if (g !== l) for (let m = 0; m + 1 < g.linie.length; m++) {
          const c = g.linie[m], e = g.linie[m + 1], q = treffer(p, n(k), c, e), len = Math.hypot(e[0] - c[0], e[1] - c[1]);
          if (q == null || q < 1 || q > GEGENUEBER || q >= nah || len < 0.05) continue;
          nah = q;
          zurueck = ((-(e[1] - c[1]) * n(k)[0] + (e[0] - c[0]) * n(k)[1]) / len) * seiteVon(g) < -0.7;
        }
        if (zurueck) gegen += w;
      }
    }
    const anteil = (x: number) => (summe ? x / summe : 0);
    const kanton = anteil(strasse[k]), andere = anteil(strasse[-k as 1 | -1]), gegenueber = anteil(gegen);
    const gedreht = andere >= 0.5 && andere - kanton >= 0.5 && gegenueber < 0.3;
    const belegt = !gedreht && (gegenueber >= 0.5 || (kanton >= 0.6 && kanton >= andere) || (kanton >= 0.3 && kanton >= andere + 0.1) || (anteil(naeher[k]) >= 0.5 && andere < 0.3));
    out.set(l, { seite: gedreht ? (-k as 1 | -1) : k, stand: gedreht ? 'gedreht' : belegt ? 'belegt' : 'unklar', strasse: { kanton, andere }, gegenueber });
  }
  merk.set(boden, { linien, out });
  return out;
}

/** Läuft die Linie über das Grundstück oder näher als so viele Meter an ihm vorbei? */
export function linieNahe(b: Baulinie, grundstueck: Flaeche, meter: number): boolean {
  return b.linie.some(p => enthaelt(grundstueck, p)) || b.linie.slice(1).some((q, i) => grundstueck.some(v => v.some(r => kanten(r).some(k => abstandStrecken(b.linie[i], q, k.a, k.b) <= meter))));
}
/** Welche Linie gemeint ist: Festsetzung und Dokument im ÖREB-Kataster. */
export function baulinieText(b: Baulinie): string {
  const [j, m, t] = (b.datum ?? '').split('-').map(Number), nr = b.dokument?.match(/docid=(\d+)/)?.[1];
  return `Verkehrsbaulinie${j ? ` vom ${t}. ${['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'][m - 1]} ${j}` : ''}${nr ? ` (ÖREB-Dokument ${nr})` : ''}`;
}
