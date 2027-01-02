/**
 * Figuren der Volumenstudie (24. Dezember, Julian: «jede Zeichnung zeigt ein
 * Haus, wie es gebaut wird»; Jury: die Varianten unterschieden sich nur in der
 * Aussenwand). Neben dem einzelnen Haus, das die Studie setzt, sucht sie im
 * selben Baufeld drei Figuren, wie sie ein Architekt in einer Variantenstudie
 * vergleicht:
 *
 *   Zeile       ein langes, schlankes Haus (Tiefe 9 bis 11 m, mindestens
 *               1.8-mal so lang wie tief)
 *   Doppelhaus  zwei gleiche Häuser, an einer Brandmauer zusammengebaut,
 *               je mit eigenem Treppenhaus und Eingang (je 8 bis 15 m lang)
 *   Winkel      ein Haus mit einem rechtwinkligen Flügel an einem Ende, gleich
 *               tief, an der Fuge zusammengebaut
 *
 * Alles in derselben Richtung wie das Haus der Studie (eine Ordnung), im
 * Baufeld für die längste Fassade der Figur (Mehrlängenzuschlag), und nie über
 * der Ziffer: wer mehr braucht, wird kürzer. Zusammengebaute Häuser halten
 * untereinander keinen Grenzabstand (§ 271 PBG gilt zwischen Gebäuden, nicht in
 * einem Gebäude). Ob eine Figur Platz hat, sagt das Raster; geprüft wird am
 * Schluss genau gegen das Baufeld.
 */
import { drehen, flaecheMass, ohne, rahmen, rechteckMit, type Flaeche, type Punkt, type Rechteck } from '@/lib/architekt/geometrie';

/** Häuser mit einer Form (formen.ts, docs/hausformen.md): zwei versetzte Häuser mit je einem Treppenhaus, ein Haus mit Flügel um eines, mit einem Trakt, der zu den Wohnungen nebenan gehört, mit einem Trakt quer an der Längsseite, oder zwei Teile mit einem Trakt als drittem. */
export type FormArt = 'versatz' | 'fluegel' | 'trakt' | 'winkelhaus' | 'dreiteilig';
export const FORM_ARTEN: readonly FormArt[] = ['versatz', 'fluegel', 'trakt', 'winkelhaus', 'dreiteilig'];
/** Formen mit einem Trakt (projekt/trakt.ts): kein Lift mehr wegen der Form, die Wohnungen werden grösser statt mehr. */
export const mitTrakt = (art: FormArt) => art === 'trakt' || art === 'winkelhaus' || art === 'dreiteilig';
export const istFormArt = (id: string | null | undefined): id is FormArt => (FORM_ARTEN as readonly string[]).includes(id ?? '');
export type FigurArt = 'zeile' | 'doppel' | 'winkel' | FormArt;

export const FIGUR_NAME: Record<FigurArt, string> = { zeile: 'Zeile', doppel: 'Doppelhaus', winkel: 'Winkel', versatz: 'Versetztes Haus', fluegel: 'Haus mit Flügel', trakt: 'Haus mit Trakt', winkelhaus: 'Haus mit Querbau', dreiteilig: 'Dreiteiliges Haus' };

/** Annahmen der Figuren (Praxis, nicht aus dem Recht): Tiefen und Längen, ab denen die Figur ihren Namen verdient. */
export const FIGUR_ANNAHMEN = {
  zeileTiefen: [9, 9.5, 10, 10.5, 11],
  zeileVerhaeltnis: 1.8,
  doppelTiefen: [9.5, 10, 10.5, 11, 11.5, 12, 12.5, 13],
  doppelHalb: { min: 8, max: 15 },
  winkelTiefen: [9.5, 10, 10.5, 11, 12],
  /** Der Flügel ragt mindestens so weit über das Haupthaus hinaus, sonst ist es ein Haus mit Erker. */
  fluegelMin: 6,
  quelle: 'Annahme der Volumenstudie: Zeile 9 bis 11 m tief und mindestens 1.8-mal so lang; Doppelhaus zwei Häuser von je 8 bis 15 m an einer Brandmauer; Winkel mit einem Flügel gleicher Tiefe, der mindestens 6 m vorsteht',
};

/** Eine Figur gilt als Variante, wenn sie mindestens so viel der Ziffer bringt wie 85 % des Hauses der Studie (Annahme). */
export const FIGUR_MINDEST = 0.85;

export interface FigurKandidat { art: FigurArt; rechtecke: Rechteck[] }

export interface FigurSuche {
  /** Richtung der Längsseite des Hauses der Studie. */
  richtung: number;
  /** Baufeld für eine Figur mit diesen Fassadenlängen längs (laenge) und quer (tiefe) zur Richtung. */
  feldFuer: (laenge: number, tiefe: number) => Flaeche;
  /** Anrechenbare Fläche (oder Baumasse), die ein Haus dieser Masse braucht. */
  bedarf: (laenge: number, tiefe: number) => number;
  zulaessig: number;
  tMax: number;
  lMax: number;
  mindestLaenge: number;
  /** Das Haus der Studie: eine Figur muss sich davon unterscheiden. */
  basis: Rechteck;
}

const ZELLE = 0.25;

/** Das Baufeld als Raster in Richtung der Häuser (u längs, v quer), mit Summen für die Prüfung eines Rechtecks in O(1). */
interface Raster { u0: number; v0: number; nu: number; nv: number; summe: Int32Array; feld: Flaeche }
function raster(feld: Flaeche, richtung: number): Raster | null {
  if (!feld.length) return null;
  const g = drehen(feld, -richtung);
  const [x0, y0, x1, y1] = rahmen(g);
  const nu = Math.ceil((x1 - x0) / ZELLE), nv = Math.ceil((y1 - y0) / ZELLE);
  if (nu < 4 || nv < 4) return null;
  const summe = new Int32Array((nu + 1) * (nv + 1));
  // Je Zeile die Schnitte der Mittellinie mit dem Umriss: innen ist, was zwischen zwei Schnitten liegt.
  for (let j = 0; j < nv; j++) {
    const y = y0 + (j + 0.5) * ZELLE;
    const xs: number[] = [];
    for (const v of g) for (const r of v) for (let i = 0; i < r.length; i++) {
      const [ax, ay] = r[i], [bx, by] = r[(i + 1) % r.length];
      if ((ay > y) !== (by > y)) xs.push(ax + ((y - ay) * (bx - ax)) / (by - ay));
    }
    xs.sort((a, b) => a - b);
    let zeile = 0;
    for (let i = 0; i < nu; i++) {
      const x = x0 + (i + 0.5) * ZELLE;
      let innen = false;
      for (let k = 0; k + 1 < xs.length; k += 2) if (x >= xs[k] && x <= xs[k + 1]) { innen = true; break; }
      zeile += innen ? 1 : 0;
      summe[(j + 1) * (nu + 1) + i + 1] = summe[j * (nu + 1) + i + 1] + zeile;
    }
  }
  return { u0: x0, v0: y0, nu, nv, summe, feld };
}

/** Liegt das Rechteck [u0, u1] × [v0, v1] (gedrehte Koordinaten) ganz im Raster? Geprüft mit einer halben Zelle Reserve. */
function drin(R: Raster, u0: number, u1: number, v0: number, v1: number): boolean {
  const i0 = Math.floor((u0 - R.u0) / ZELLE), i1 = Math.ceil((u1 - R.u0) / ZELLE);
  const j0 = Math.floor((v0 - R.v0) / ZELLE), j1 = Math.ceil((v1 - R.v0) / ZELLE);
  if (i0 < 0 || j0 < 0 || i1 > R.nu || j1 > R.nv || i1 <= i0 || j1 <= j0) return false;
  const W = R.nu + 1;
  const s = R.summe[j1 * W + i1] - R.summe[j0 * W + i1] - R.summe[j1 * W + i0] + R.summe[j0 * W + i0];
  return s === (i1 - i0) * (j1 - j0);
}

/** Rechteck aus gedrehten Koordinaten zurück ins Landesnetz. */
function rechteck(richtung: number, u0: number, u1: number, v0: number, v1: number): Rechteck {
  const c = Math.cos(richtung), s = Math.sin(richtung);
  const mu = (u0 + u1) / 2, mv = (v0 + v1) / 2;
  const mitte: Punkt = [mu * c - mv * s, mu * s + mv * c];
  return rechteckMit({ mitte, laenge: u1 - u0, tiefe: v1 - v0, richtung, ring: [] }, u1 - u0, v1 - v0, mitte);
}

/** Genau geprüft: liegt jedes Rechteck im Baufeld (wie die Studie prüft: höchstens 25 cm² draussen, an einer Ecke 5 cm; 0.05 m² waren 22 cm)? */
function genauDrin(rs: Rechteck[], feld: Flaeche): boolean {
  return rs.every(r => flaecheMass(ohne([[r.ring]], feld)) <= 0.0025);
}

/** Das längste Stück [u0, u1] einer Zeile der Tiefe T ab v0, das im Raster liegt; null ohne. */
function laengsterLauf(R: Raster, v0: number, T: number): [number, number] | null {
  let best: [number, number] | null = null, start: number | null = null;
  for (let i = 0; i <= R.nu; i++) {
    const u = R.u0 + i * ZELLE;
    const ok = i < R.nu && drin(R, u, u + ZELLE, v0, v0 + T);
    if (ok && start == null) start = u;
    if (!ok && start != null) { if (!best || u - start > best[1] - best[0]) best = [start, u]; start = null; }
  }
  return best;
}

/** Wie weit ein Streifen [u0, u1] ab v (Richtung s = ±1) im Raster reicht, Meter. */
function reicht(R: Raster, u0: number, u1: number, v: number, s: 1 | -1, bis: number): number {
  let d = 0;
  while (d + ZELLE <= bis + 1e-9 && drin(R, u0, u1, s > 0 ? v + d : v - d - ZELLE, s > 0 ? v + d + ZELLE : v - d)) d += ZELLE;
  return d;
}

/**
 * Eine Figur im Baufeld, das für ihre eigenen Fassadenlängen gilt (Mehrlängenzuschlag): je Stufe der Länge längs und
 * quer das Feld für diese Masse, darin die beste Figur, die nicht länger ist; ein Feld für kürzere Fassaden ist nie
 * kleiner, darum hält jede so gefundene Figur. Es gilt die mit dem grössten Wert über alle Stufen.
 */
type Fund = { rs: Rechteck[]; wert: number };
function mitFeld(o: FigurSuche, quer: number[], suchen: (R: Raster, maxL: number, maxT: number) => Fund | null, abLaenge = 0): Rechteck[] | null {
  const laengen = [...new Set([14, o.basis.laenge, 16, 18, 20, 23, 26, 30, 35, 40, 48, 60].filter(x => x <= o.lMax + 1e-9 && x >= abLaenge - 1e-9))].sort((x, y) => x - y);
  let best: Fund | null = null;
  for (const L of laengen) for (const T of quer) {
    const { feld, R } = feldUndRaster(o, L, T);
    if (!R) continue;
    const f = suchen(R, L, T);
    if (f && (!best || f.wert > best.wert + 0.5) && genauDrin(f.rs, feld)) best = f;
  }
  return best?.rs ?? null;
}

/** Feld und Raster je Fassadenlänge, einmal je Suche gerechnet (alle drei Figuren fragen dieselben Stufen). */
const ablage = new WeakMap<FigurSuche, Map<string, { feld: Flaeche; R: Raster | null }>>();
function feldUndRaster(o: FigurSuche, L: number, T: number) {
  let m = ablage.get(o);
  if (!m) { m = new Map(); ablage.set(o, m); }
  const k = `${L}|${T}`;
  let x = m.get(k);
  if (!x) { const feld = o.feldFuer(L, T); x = { feld, R: raster(feld, o.richtung) }; m.set(k, x); }
  return x;
}

/** Zeile und Doppelhaus prüfen im selben Feld: für die grösste Tiefe beider (ein Feld für tiefere Häuser ist nie grösser). */
const querLang = (o: FigurSuche) => Math.max(...[...FIGUR_ANNAHMEN.zeileTiefen, ...FIGUR_ANNAHMEN.doppelTiefen].filter(T => T <= o.tMax + 1e-9), 0);

/** Was eine Figur braucht, und wie weit sie gekürzt werden muss, damit sie unter der Ziffer bleibt. */
const summeBedarf = (o: FigurSuche, rs: { l: number; t: number }[]) => rs.reduce((s, r) => s + o.bedarf(r.l, r.t), 0);

function zeile(o: FigurSuche): FigurKandidat | null {
  const tiefen = FIGUR_ANNAHMEN.zeileTiefen.filter(T => T <= o.tMax + 1e-9);
  const rs = mitFeld(o, [querLang(o)], (R, maxL) => {
    let b: { u0: number; u1: number; v0: number; T: number; wert: number } | null = null;
    for (const T of tiefen) {
      for (let v0 = R.v0; v0 + T <= R.v0 + R.nv * ZELLE + 1e-9; v0 += 2 * ZELLE) {
        const lauf = laengsterLauf(R, v0, T);
        if (!lauf) continue;
        let L = Math.min(lauf[1] - lauf[0], o.lMax, maxL);
        if (L < FIGUR_ANNAHMEN.zeileVerhaeltnis * T) continue;
        // Unter der Ziffer: so lang, wie sie reicht.
        while (o.bedarf(L, T) > o.zulaessig + 0.01 && L > 0) L -= ZELLE;
        if (L < FIGUR_ANNAHMEN.zeileVerhaeltnis * T) continue;
        const wert = o.bedarf(L, T);
        // Mehr Fläche gewinnt; gleich viel: die schlankere (mehr Licht, eine Zeile).
        if (!b || wert > b.wert + 0.5 || (Math.abs(wert - b.wert) <= 0.5 && T < b.T)) {
          const mitte = (lauf[0] + lauf[1]) / 2;
          b = { u0: mitte - L / 2, u1: mitte + L / 2, v0, T, wert };
        }
      }
    }
    if (!b) return null;
    return { rs: [rechteck(o.richtung, b.u0, b.u1, b.v0, b.v0 + b.T)], wert: b.wert };
  }, o.basis.laenge + 4);
  if (!rs) return null;
  // Ein Haus, das kaum länger ist als das der Studie, ist keine eigene Figur.
  if (rs[0].laenge < o.basis.laenge + 4) return null;
  return { art: 'zeile', rechtecke: rs };
}

function doppel(o: FigurSuche): FigurKandidat | null {
  const { min, max } = FIGUR_ANNAHMEN.doppelHalb;
  const tiefen = FIGUR_ANNAHMEN.doppelTiefen.filter(T => T <= o.tMax + 1e-9);
  const rs = mitFeld(o, [querLang(o)], (R, maxL) => {
    let b: { u0: number; h: number; v0: number; T: number; wert: number } | null = null;
    for (const T of tiefen) {
      for (let v0 = R.v0; v0 + T <= R.v0 + R.nv * ZELLE + 1e-9; v0 += 2 * ZELLE) {
        const lauf = laengsterLauf(R, v0, T);
        if (!lauf) continue;
        let h = Math.min((lauf[1] - lauf[0]) / 2, max, o.lMax / 2, maxL / 2);
        h = Math.floor(h / ZELLE) * ZELLE;
        while (h >= min && summeBedarf(o, [{ l: h, t: T }, { l: h, t: T }]) > o.zulaessig + 0.01) h -= ZELLE;
        if (h < min) continue;
        const wert = 2 * o.bedarf(h, T);
        // Mehr Fläche gewinnt; gleich viel: näher an 12 m Tiefe (Zweispänner mit guten Grundrissen).
        if (!b || wert > b.wert + 0.5 || (Math.abs(wert - b.wert) <= 0.5 && Math.abs(T - 12) < Math.abs(b.T - 12))) {
          const mitte = (lauf[0] + lauf[1]) / 2;
          b = { u0: mitte - h, h, v0, T, wert };
        }
      }
    }
    if (!b) return null;
    const a = rechteck(o.richtung, b.u0, b.u0 + b.h, b.v0, b.v0 + b.T);
    const c = rechteck(o.richtung, b.u0 + b.h, b.u0 + 2 * b.h, b.v0, b.v0 + b.T);
    return { rs: [a, c], wert: b.wert };
  }, 2 * FIGUR_ANNAHMEN.doppelHalb.min);
  return rs ? { art: 'doppel', rechtecke: rs } : null;
}

function winkel(o: FigurSuche): FigurKandidat | null {
  const tiefen = FIGUR_ANNAHMEN.winkelTiefen.filter(T => T <= o.tMax + 1e-9);
  const quer = [16, 20, 26, 35].filter(x => x <= o.lMax + 1e-9);
  const rs = mitFeld(o, quer, (R, maxL, maxQ) => {
    let b: { a: [number, number, number, number]; f: [number, number, number, number]; wert: number } | null = null;
    for (const T of tiefen) {
      for (let v0 = R.v0; v0 + T <= R.v0 + R.nv * ZELLE + 1e-9; v0 += 2 * ZELLE) {
        const lauf = laengsterLauf(R, v0, T);
        if (!lauf) continue;
        const La0 = Math.min(lauf[1] - lauf[0], o.lMax, maxL);
        if (La0 < T + FIGUR_ANNAHMEN.fluegelMin) continue;
        // Der Flügel an einem Ende des Laufs, auf der einen oder anderen Seite, bündig mit der Stirn des Haupthauses.
        for (const ende of [0, 1] as const) for (const s of [1, -1] as const) {
          const ua0 = ende === 0 ? lauf[0] : lauf[1] - La0;
          const fu0 = ende === 0 ? ua0 : ua0 + La0 - T;
          const vKante = s > 0 ? v0 + T : v0;
          let Lb = reicht(R, fu0, fu0 + T, vKante, s, Math.min(o.lMax, maxQ) - T);
          if (Lb < FIGUR_ANNAHMEN.fluegelMin) continue;
          // Unter der Ziffer: zuerst der Flügel kürzer, dann das Haupthaus.
          let La = La0;
          while (Lb >= FIGUR_ANNAHMEN.fluegelMin && summeBedarf(o, [{ l: La, t: T }, { l: Lb, t: T }]) > o.zulaessig + 0.01) Lb -= ZELLE;
          while (Lb < FIGUR_ANNAHMEN.fluegelMin && La > T + FIGUR_ANNAHMEN.fluegelMin) {
            Lb = FIGUR_ANNAHMEN.fluegelMin;
            while (La > T + FIGUR_ANNAHMEN.fluegelMin && summeBedarf(o, [{ l: La, t: T }, { l: Lb, t: T }]) > o.zulaessig + 0.01) La -= ZELLE;
            if (summeBedarf(o, [{ l: La, t: T }, { l: Lb, t: T }]) > o.zulaessig + 0.01) Lb = 0;
          }
          if (Lb < FIGUR_ANNAHMEN.fluegelMin || La < T + FIGUR_ANNAHMEN.fluegelMin || La < o.mindestLaenge) continue;
          // Gekürzt bleibt das Haupthaus an der Stirn mit dem Flügel stehen.
          const a0 = ende === 0 ? ua0 : ua0 + La0 - La;
          const wert = summeBedarf(o, [{ l: La, t: T }, { l: Lb, t: T }]);
          if (!b || wert > b.wert + 0.5) {
            const fv0 = s > 0 ? vKante : vKante - Lb, fv1 = s > 0 ? vKante + Lb : vKante;
            b = { a: [a0, a0 + La, v0, v0 + T], f: [fu0, fu0 + T, fv0, fv1], wert };
          }
        }
      }
    }
    if (!b) return null;
    // Der Flügel hat seine Längsseite quer zum Haupthaus: als eigenes Haus mit eigener Richtung.
    const f = rechteck(o.richtung, ...b.f);
    const fluegel = rechteckMit({ ...f, richtung: o.richtung + Math.PI / 2 }, f.tiefe, f.laenge, f.mitte);
    return { rs: [rechteck(o.richtung, ...b.a), fluegel], wert: b.wert };
  }, Math.min(...tiefen, 99) + FIGUR_ANNAHMEN.fluegelMin);
  return rs ? { art: 'winkel', rechtecke: rs } : null;
}

/** Die Figuren, die im Baufeld Platz haben, in der Reihenfolge Winkel, Doppelhaus, Zeile; und warum die übrigen nicht. */
export function figurenSuchen(o: FigurSuche): { figuren: FigurKandidat[]; nicht: { art: FigurArt; grund: string }[] } {
  const figuren: FigurKandidat[] = [], nicht: { art: FigurArt; grund: string }[] = [];
  const w = winkel(o);
  if (w) figuren.push(w); else nicht.push({ art: 'winkel', grund: `im Baufeld kein Flügel von mindestens ${FIGUR_ANNAHMEN.fluegelMin} m an einem Haus gleicher Tiefe` });
  const d = doppel(o);
  if (d) figuren.push(d); else nicht.push({ art: 'doppel', grund: `im Baufeld keine zwei Häuser von je mindestens ${FIGUR_ANNAHMEN.doppelHalb.min} m nebeneinander` });
  const z = zeile(o);
  if (z) figuren.push(z); else nicht.push({ art: 'zeile', grund: `im Baufeld kein Haus von 9 bis 11 m Tiefe, das ${FIGUR_ANNAHMEN.zeileVerhaeltnis.toLocaleString('de-CH')}-mal so lang und 4 m länger ist als das der Studie` });
  return { figuren, nicht };
}
