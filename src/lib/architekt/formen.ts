/**
 * Häuser mit einer Form statt Blöcke (docs/hausformen.md). Eine Form ist eine Figur aus mehreren Häusern, jedes ein Rechteck, Stirn an
 * Stirn zusammengebaut: `versatz` mit je einem Treppenhaus, `fluegel` um ein gemeinsames. Hier steht die Suche: sie findet im Baufeld die
 * Umrisse, die Platz haben, unter der Ziffer bleiben und sichtbar gegliedert sind. Ob darin gute Wohnungen liegen, sagt erst der Plan
 * (projekt/formen-wahl.ts); darum liefert sie viele verschiedene statt einer besten.
 *
 * Gesucht wird im Raster von 25 cm, in dem eine Zelle nur zählt, wenn sie ganz im Baufeld liegt. Die Suche zählt ihre Felder und Zellen,
 * nie die Zeit: derselbe Auftrag gibt auf jedem Gerät dasselbe Haus.
 */
import { drehen, flaecheMass, ohne, rahmen, rechteckMit, type Flaeche, type Punkt, type Rechteck } from '@/lib/architekt/geometrie';
import type { FigurSuche, FormArt } from '@/lib/architekt/figuren';

/**
 * Wie weit ein Umriss vom Block entfernt ist, Meter: der Versatz, den man von der Strasse aus sieht, der an der anderen Seite, und der
 * Anteil, den das Haus von seinem kleinsten umschliessenden Rechteck füllt. `ok`: sichtbar kein Block (Annahme, Abschnitt 2 des Bauplans).
 */
export interface Gliederung { strasse: number; garten: number; fuellt: number; ok: boolean }

/** Masse der Formen; Annahmen der Studie, keine Normen. */
export const FORM_ANNAHMEN = {
  /** Ein Versatz ab 1.5 m an beiden Längsseiten, oder ab 2.5 m an einer, höchstens 90 % des umschliessenden Rechtecks: sonst ist es ein Block. */
  versatzVon: 1.5, versatzAllein: 2.5, versatzBis: 4, fluegelBis: 6, fuelltBis: 0.9,
  /** So breit stossen die Teile mindestens aneinander. */
  beruehrung: 4,
  /** Kleinster Teil mit eigenem Treppenhaus; der Wirt ist mindestens so tief (Treppenhaus und Vorplatz). */
  teilMin: 9, wirtTiefe: 10,
  tiefen: [9, 10, 11, 12, 13, 14, 15], gastTiefen: [7.5, 8.5, 9.5, 10.5, 11.5, 12.5, 13.5, 15],
  /** Flügel ohne Treppenhaus: eine Wohnung je Geschoss. Der Wirt hat neben dem Treppenhaus ebenfalls eine: mindestens 3 m, höchstens 14 m breit. */
  gastMin: 7, gastBis: 15, wohnungMin: 3.25, wohnungBis: 14.25,
  /** Längen und Tiefen der ganzen Figur, für die das Baufeld gerechnet wird (Mehrlängenzuschlag). */
  laengen: [14, 16, 18, 20, 23, 26, 30, 35, 40, 48, 60], querMasse: [13, 15, 17, 19],
  /** So weit rückt die Fuge beim Feinabstimmen, Meter. */
  rucke: [-1, -0.5, -0.25, 0.25, 0.5, 1],
  quelle: 'Annahme der Volumenstudie: zwei Teile Stirn an Stirn, quer um mindestens 1.5 m an beiden oder 2.5 m an einer Längsseite versetzt, je ab 9 m lang, der Flügel ohne Treppenhaus ab 7 m',
};
/** Der gezählte Vorrat einer Lage: Felder und Zellen der Suche, Schritte beim Kürzen, Pläne und Freigaben (volumen.ts, projekt/formen-wahl.ts). */
export const FORM_GRENZEN = { felder: 40, zellen: 8e6, kandidaten: 30, /** Flügel ein halbes Geschoss tiefer, dazu, nur am Hang. */ halbe: 8, kuerzen: 40, proben: 38, feiner: 3, genauer: 12, plaene: 14, geschosse: 96, nachgestellt: 5, nachGeschosse: 40, freigaben: 8 };

export interface FormSuche extends FigurSuche {
  /** Breiten des Treppenhauses, die in Frage kommen, Meter. */
  kernBreiten: number[];
  /** Winkel vom Haus zur Strasse; null, wo keine anliegt. */
  strasse: number | null;
  /** Dicke der Aussenwand, mit der geplant wird, Meter. */
  wand: number;
  /**
   * Was vor den Fassaden frei bleibt: je Stück der Nachbargrenze der Abstand, der rechtwinklig vor einer Fassade gilt (§§ 21 bis 24 ABV), für eine
   * Figur dieser Länge und Tiefe; `seite`: 0 quer zur Richtung (+90°), 1 gegenüber, 2 in der Richtung, 3 gegenüber. Das Baufeld misst jede Grenze
   * nur gegen die Fassade, der sie am meisten zugewandt ist: schräg vor einer langen fehlten an Bülach bis 4.5 m.
   */
  vorFassade?: { a: Punkt; b: Punkt; abstand: (seite: 0 | 1 | 2 | 3, laenge: number, tiefe: number) => number }[];
  /** Höhe über Boden, für die das Feld gilt, Meter: von ihr hängen Abstände ab. */
  hoehe: number;
  /** Was weniger von der Ziffer braucht, ist keine Wahl (m² oder m³). */
  mindest: number;
}

export interface FormKandidat {
  art: FormArt;
  /** Die Teile, bei `fluegel` der Wirt zuerst. Eine Liste ohne feste Länge: drei Flügel folgen gleich nach der ersten Etappe. */
  rechtecke: Rechteck[];
  /** Breite des Treppenhauses, mit der gesucht ist (aus `kernBreiten`), Meter. */
  kern: number;
  /** Was die Form von der Ziffer braucht (m² oder m³). */
  wert: number;
  /** Höhe über Boden, für die ihr Feld gilt (`FormSuche.hoehe`). */
  hoehe: number;
  gliederung: Gliederung;
}

export interface FormFunde { kandidaten: FormKandidat[]; felder: number; zellen: number; abgebrochen: boolean }

const Z = 0.25;
/** Nur jede zweite Reihe: die Lage quer auf einen halben Meter. */
const REIHE = 2;
/** So viel darf ein Umriss über sein Feld ragen, m²: wie die Studie selbst prüft (volumen.ts, `UEBERSTAND`). */
const UEBERSTAND = 0.0025;

/**
 * Der Umriss gegen den Block. Steht die Strasse vor einer Längsseite, sieht man dort den Versatz ihrer Fassaden; steht sie vor einer Stirn,
 * sieht man, was der hintere Teil neben dem vorderen hervorschaut.
 */
export function gliederung(rs: Rechteck[], strasse: number | null = null): Gliederung {
  const w = rs[0].richtung, c = Math.cos(w), s = Math.sin(w);
  const m = rs.map(r => { const u = r.ring.map(p => (p[0] - rs[0].mitte[0]) * c + (p[1] - rs[0].mitte[1]) * s), v = r.ring.map(p => (p[1] - rs[0].mitte[1]) * c - (p[0] - rs[0].mitte[0]) * s); return { u0: Math.min(...u), u1: Math.max(...u), v0: Math.min(...v), v1: Math.max(...v) }; }).sort((a, b) => a.u0 - b.u0);
  return ausMassen(m, strasse == null ? null : strasse - w);
}
interface Mass { u0: number; u1: number; v0: number; v1: number }
function ausMassen(m: Mass[], strasse: number | null): Gliederung {
  let oben = 0, unten = 0, vorAnfang = 0, vorEnde = 0;
  for (let i = 0; i + 1 < m.length; i++) {
    const a = m[i], b = m[i + 1];
    oben = Math.max(oben, Math.abs(a.v1 - b.v1)); unten = Math.max(unten, Math.abs(a.v0 - b.v0));
    // Von der Stirn des ersten aus schaut hervor, was der zweite breiter ist; von der anderen umgekehrt.
    vorAnfang = Math.max(vorAnfang, b.v1 - a.v1, a.v0 - b.v0); vorEnde = Math.max(vorEnde, a.v1 - b.v1, b.v0 - a.v0);
  }
  const flaeche = m.reduce((t, r) => t + (r.u1 - r.u0) * (r.v1 - r.v0), 0);
  const fuellt = flaeche / ((Math.max(...m.map(r => r.u1)) - Math.min(...m.map(r => r.u0))) * (Math.max(...m.map(r => r.v1)) - Math.min(...m.map(r => r.v0))));
  const A = FORM_ANNAHMEN, eps = 1e-6, ok = (Math.min(oben, unten) >= A.versatzVon - eps || Math.max(oben, unten) >= A.versatzAllein - eps) && fuellt <= A.fuelltBis + eps;
  const laengs = strasse == null ? 0 : Math.cos(strasse), quer = strasse == null ? -1 : Math.sin(strasse);
  const sicht = Math.abs(quer) >= Math.abs(laengs) ? (quer > 0 ? oben : unten) : laengs > 0 ? vorEnde : vorAnfang;
  return { strasse: Math.max(0, sicht), garten: Math.abs(quer) >= Math.abs(laengs) ? (quer > 0 ? unten : oben) : Math.max(oben, unten), fuellt, ok };
}

/** Das Baufeld in Zellen, nur ganze: `frei[j * nu + i]` zählt, wie viele Zellen ab Reihe j nach oben frei sind. */
interface Zellen { u0: number; v0: number; nu: number; nv: number; frei: Uint16Array }
function zellenVon(feld: Flaeche, richtung: number, vor: { a: Punkt; b: Punkt; abstand: [number, number, number, number] }[] = []): Zellen | null {
  if (!feld.length) return null;
  const g = drehen(feld, -richtung), [x0, y0, x1, y1] = rahmen(g), nu = Math.floor((x1 - x0) / Z + 1e-6), nv = Math.floor((y1 - y0) / Z + 1e-6);
  if (nu < 4 || nv < 4) return null;
  // Was eine waagrechte Linie im Feld lässt: eine Zelle liegt ganz darin, wenn ihre Ober-, Mittel- und Unterkante es tun.
  const linie = (y: number): Uint8Array => {
    const xs: number[] = [], aus = new Uint8Array(nu);
    for (const v of g) for (const r of v) for (let i = 0; i < r.length; i++) { const [ax, ay] = r[i], [bx, by] = r[(i + 1) % r.length]; if ((ay > y) !== (by > y)) xs.push(ax + ((y - ay) * (bx - ax)) / (by - ay)); }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) for (let i = Math.max(0, Math.ceil((xs[k] - x0) / Z - 1e-3)), bis = Math.min(nu, Math.floor((xs[k + 1] - x0) / Z + 1e-3)); i < bis; i++) aus[i] = 1;
    return aus;
  };
  const zu = new Uint8Array(nu * nv), c = Math.cos(-richtung), s = Math.sin(-richtung);
  // Rechtwinklig vor einer Fassade: gesperrt ist der Streifen von der Grenze bis zum Abstand, gegen die Blickrichtung der Fassade.
  for (const x of vor) {
    const [pu, pv, qu, qv] = [x.a[0] * c - x.a[1] * s - x0, x.a[0] * s + x.a[1] * c - y0, x.b[0] * c - x.b[1] * s - x0, x.b[0] * s + x.b[1] * c - y0].map(w => w / Z);
    for (const quer of [true, false]) {
      // `quer`: Spalten durchgehen, gesperrt wird nach oben und unten; sonst Reihen, nach links und rechts.
      const [a0, a1, b0, b1, na, nb] = quer ? [pu, qu, pv, qv, nu, nv] : [pv, qv, pu, qu, nv, nu], lo = Math.min(a0, a1), hi = Math.max(a0, a1);
      if (hi - lo < 1e-3) continue;
      for (let i = Math.max(0, Math.floor(lo + 1e-3)); i < Math.min(na, Math.ceil(hi - 1e-3)); i++) {
        const bei = (w: number) => b0 + ((Math.max(lo, Math.min(hi, w)) - a0) * (b1 - b0)) / (a1 - a0), e = bei(i), f = bei(i + 1), tief = Math.min(e, f), hoch = Math.max(e, f);
        const vorn = x.abstand[quer ? 0 : 2] / Z, hinten = x.abstand[quer ? 1 : 3] / Z;
        for (let j = Math.max(0, Math.floor(tief - vorn + 1e-3)); j < Math.min(nb, Math.ceil(hoch + hinten - 1e-3)); j++) zu[quer ? j * nu + i : i * nu + j] = 1;
      }
    }
  }
  const frei = new Uint16Array((nv + 1) * nu);
  let oben = linie(y0 + nv * Z - 1e-4);
  for (let j = nv - 1; j >= 0; j--) {
    const unten = linie(y0 + j * Z + (j ? 0 : 1e-4)), mitte = linie(y0 + (j + 0.5) * Z);
    for (let i = 0; i < nu; i++) frei[j * nu + i] = oben[i] && mitte[i] && unten[i] && !zu[j * nu + i] ? frei[(j + 1) * nu + i] + 1 : 0;
    oben = unten;
  }
  return { u0: x0, v0: y0, nu, nv, frei };
}

/** Ein Streifen der Tiefe `t` ab Reihe `j` (Zellen) mit den Stücken, die frei sind: je [von, bis]. */
interface Band { T: number; t: number; j: number; laeufe: [number, number][] }

/**
 * Die Formen, die in den Feldern Platz haben, die verschiedensten zuerst: je Auftrag eine Richtung (die des heutigen Hauses und quer dazu). Je
 * Art, Tiefen, Seite des Versatzes und Verteilung der Längen gilt nur die beste; die Liste wechselt zwischen den Gruppen ab.
 */
export function formenSuchen(auftraege: FormSuche[], vorrat: { felder: number; zellen: number } = FORM_GRENZEN): FormFunde {
  let felder = 0, zellen = 0, abgebrochen = false;
  const gruppen: FormKandidat[][] = [];
  for (const o of auftraege) {
    const A = FORM_ANNAHMEN, W = 2 * o.wand;
    // Die Ziffer wächst gerade mit der Länge: zwei Werte je Tiefe genügen für alle.
    const gerade = new Map([...new Set([...A.tiefen, ...A.gastTiefen])].map(T => { const a = o.bedarf(10, T), b = o.bedarf(20, T); return [T, { je: (b - a) / 10, fest: 2 * a - b }]; }));
    const arten = [
      { art: 'versatz' as const, kern: 0, tiefen: A.tiefen.filter(T => T <= o.tMax + 1e-9), min: [A.teilMin, A.teilMin], max: [60, 60], bis: A.versatzBis },
      ...o.kernBreiten.map(kern => ({ art: 'fluegel' as const, kern, tiefen: A.gastTiefen.filter(T => T <= o.tMax + 1e-9), min: [kern + A.wohnungMin + W, A.gastMin], max: [kern + A.wohnungBis + W, A.gastBis], bis: A.fluegelBis })),
    ];
    const kuerzeste = Math.min(...arten.map(a => a.min[0] + a.min[1]));
    type Fund = { wert: number; sicht: number; art: number; gl: Gliederung; m: [Mass, Mass]; R: Zellen; feld: Flaeche };
    // Je Art, Tiefen, Seiten des Versatzes, Seite des Wirts und Verteilung der Längen (gleich, links länger, rechts länger) nur der beste.
    const beste = new Map<number, Fund>();
    // Ein Feld für längere Fassaden ist nie grösser als eines für kürzere; gleiche Felder rechnen nur mit der grössten Länge.
    const gesehen = new Set<Flaeche>();
    const strasse = o.strasse == null ? null : o.strasse - o.richtung;
    for (const Q of [...A.querMasse].reverse()) for (const L of [...A.laengen].reverse()) {
      if (L > o.lMax + 1e-9 || L < kuerzeste - 1e-9 || abgebrochen) continue;
      const feld = o.feldFuer(L, Q);
      if (!feld.length || gesehen.has(feld)) continue;
      gesehen.add(feld);
      if (felder >= vorrat.felder || zellen >= vorrat.zellen) { abgebrochen = true; continue; }
      const R = zellenVon(feld, o.richtung, o.vorFassade?.map(x => ({ a: x.a, b: x.b, abstand: [x.abstand(0, L, Q), x.abstand(1, L, Q), x.abstand(2, L, Q), x.abstand(3, L, Q)] })));
      felder++;
      if (!R) continue;
      zellen += R.nu * R.nv;
      const Lz = Math.round(L / Z), kuerzestesTeil = Math.ceil(Math.min(...arten.flatMap(x => x.min)) / Z - 1e-9);
      const baender = (tiefen: number[]): { liste: Band[]; bei: Map<number, Band> } => {
        const liste: Band[] = [], bei = new Map<number, Band>();
        for (const T of tiefen) { const t = Math.round(T / Z); for (let j = 0; j + t <= R.nv; j += REIHE) {
          const laeufe: [number, number][] = []; let von = -1; zellen += R.nu;
          for (let i = 0, ab = j * R.nu; i <= R.nu; i++) { const ok = i < R.nu && R.frei[ab + i] >= t; if (ok && von < 0) von = i; if (!ok && von >= 0) { if (i - von >= kuerzestesTeil) laeufe.push([von, i]); von = -1; } }
          if (laeufe.length) { const b = { T, t, j, laeufe }; liste.push(b); bei.set(t * 4096 + j, b); }
        } }
        return { liste, bei };
      };
      const jeTiefen = new Map<number[], ReturnType<typeof baender>>();
      arten.forEach((a, art) => {
        const B = jeTiefen.get(a.tiefen) ?? baender(a.tiefen), bis = Math.round(a.bis / Z), minA = Math.ceil(a.min[0] / Z - 1e-9), minB = Math.ceil(a.min[1] / Z - 1e-9), maxA = Math.floor(a.max[0] / Z + 1e-9), maxB = Math.floor(a.max[1] / Z + 1e-9);
        jeTiefen.set(a.tiefen, B);
        for (const x of B.liste) { if (a.art === 'fluegel' && x.T < A.wirtTiefe) continue; for (let ti = 0; ti < a.tiefen.length; ti++) {
          const Tb = a.tiefen[ti], tb = Math.round(Tb / Z);
          for (let jb = Math.max(0, x.j - bis, x.j + x.t - tb - bis), e = Math.min(x.j + bis, x.j + x.t - tb + bis); jb <= e; jb++) {
            if (jb % REIHE) continue;
            const y = B.bei.get(tb * 4096 + jb);
            if (!y) continue;
            const s0 = jb - x.j, s1 = jb + tb - x.j - x.t, d0 = Math.abs(s0) * Z, d1 = Math.abs(s1) * Z;
            // Ein Absatz unter 1.5 m liest sich als Fehler, nicht als Form.
            if ((s0 && d0 < A.versatzVon) || (s1 && d1 < A.versatzVon) || (Math.min(d0, d1) < A.versatzVon && Math.max(d0, d1) < A.versatzAllein)) continue;
            if ((Math.max(jb + tb, x.j + x.t) - Math.min(jb, x.j)) * Z > Q + 1e-9 || (Math.min(jb + tb, x.j + x.t) - Math.max(jb, x.j)) * Z < A.beruehrung - 1e-9) continue;
            const ga = gerade.get(x.T)!, gb = gerade.get(Tb)!;
            for (let seite = a.art === 'versatz' ? 1 : 0; seite < 2; seite++) {
              const aLinks = seite === 1, va = { v0: x.j * Z, v1: (x.j + x.t) * Z }, vb = { v0: jb * Z, v1: (jb + tb) * Z };
              const sichtbar = ausMassen(aLinks ? [{ u0: 0, u1: 1, ...va }, { u0: 1, u1: 2, ...vb }] : [{ u0: 0, u1: 1, ...vb }, { u0: 1, u1: 2, ...va }], strasse), sicht = sichtbar.strasse + 0.1 * sichtbar.garten;
              const gruppe = (((((art * 64 + x.t) * 128 + tb) * 3 + Math.sign(s0) + 1) * 3 + Math.sign(s1) + 1) * 2 + seite) * 3, da = [beste.get(gruppe), beste.get(gruppe + 1), beste.get(gruppe + 2)];
              const gl = aLinks ? ga : gb, gr = aLinks ? gb : ga, [minL, minR, maxL, maxR] = aLinks ? [minA, minB, maxA, maxB] : [minB, minA, maxB, maxA];
              for (const la of (aLinks ? x : y).laeufe) for (const lb of (aLinks ? y : x).laeufe) {
                // Die Fuge: links und rechts von ihr je ein Teil. Die Fläche wächst zwischen den Knicken gerade, nur dort wird gefragt.
                const lo = Math.max(la[0] + minL, lb[0]), hi = Math.min(la[1], lb[1] - minR);
                if (lo > hi) continue;
                for (let nr = 0; nr < 7; nr++) {
                  const f = nr === 0 ? lo : nr === 1 ? hi : nr === 2 ? (lo + hi) >> 1 : nr === 3 ? la[0] + maxL : nr === 4 ? lb[1] - maxR : nr === 5 ? la[0] + (Lz >> 1) : lb[1] - (Lz >> 1);
                  if (f < lo || f > hi || (nr && f === lo) || (nr > 1 && f === hi)) continue;
                  zellen++;
                  const p0 = Math.min(f - la[0], maxL), q0 = Math.min(lb[1] - f, maxR);
                  // Mehr als das gibt diese Fuge nicht her: steht in jeder Verteilung schon so viel da, ebenso gegliedert, ist sie geprüft.
                  const hoechstens = Math.min(o.zulaessig, gl.fest + gr.fest + (gl.je * p0 + gr.je * q0) * Z);
                  if (hoechstens < o.mindest || da.every(d => d && (d.wert > hoechstens + 0.5 || (d.wert > hoechstens - gl.je * Z - gr.je * Z && d.sicht >= sicht - 1e-9)))) continue;
                  // Zu lang oder über der Ziffer: gleichmässig, nur links oder nur rechts kürzer. Welche Länge gute Wohnungen gibt, weiss die Suche nicht.
                  for (let wie = 0; wie < 3; wie++) {
                    let p = p0, q = q0;
                    const zuViel = () => p + q > Lz || gl.fest + gr.fest + (gl.je * p + gr.je * q) * Z > o.zulaessig + 0.01;
                    if (zuViel()) {
                      // Um wie viel: aus der Geraden, dann auf die Zelle genau.
                      const um = Math.max(p + q - Lz, (gl.fest + gr.fest + (gl.je * p + gr.je * q) * Z - o.zulaessig) / (Math.max(gl.je, gr.je) * Z));
                      if (wie === 1) p -= Math.min(Math.max(0, Math.floor(um)), Math.max(0, p - minL)); else if (wie === 2) q -= Math.min(Math.max(0, Math.floor(um)), Math.max(0, q - minR));
                      while (zuViel() && (p > minL || q > minR)) { if (wie === 0 ? p >= q && p > minL || q <= minR : wie === 1 ? p > minL : q <= minR) p--; else q--; }
                      if (zuViel()) continue;
                    } else if (wie) break;
                    const wert = gl.fest + gr.fest + (gl.je * p + gr.je * q) * Z, lang = p * Z > q * Z + 2 ? 1 : q * Z > p * Z + 2 ? 2 : 0, alt = da[lang];
                    if (wert < o.mindest || (alt && (wert < alt.wert - 0.5 || (wert <= alt.wert + 0.5 && sicht <= alt.sicht + 1e-9)))) continue;
                    const m: [Mass, Mass] = [{ u0: (f - p) * Z, u1: f * Z, ...(aLinks ? va : vb) }, { u0: f * Z, u1: (f + q) * Z, ...(aLinks ? vb : va) }], g = ausMassen(m, strasse);
                    if (!g.ok) continue;
                    da[lang] = { wert, sicht, art, gl: g, m: aLinks ? m : [m[1], m[0]], R, feld };
                    beste.set(gruppe + lang, da[lang]!);
                  }
                }
              }
            }
          }
        } }
      });
    }
    const c = Math.cos(o.richtung), sn = Math.sin(o.richtung);
    const mach = (m: Mass, R: Zellen): Rechteck => { const u = R.u0 + (m.u0 + m.u1) / 2, v = R.v0 + (m.v0 + m.v1) / 2, mitte: Punkt = [u * c - v * sn, u * sn + v * c]; return rechteckMit({ mitte, laenge: 0, tiefe: 0, richtung: o.richtung, ring: [] }, m.u1 - m.u0, m.v1 - m.v0, mitte); };
    // Am Schluss genau gegen das Feld geprüft, wie jedes Haus der Studie.
    const gut = [...beste.values()].map(x => ({ x, rechtecke: x.m.map(m => mach(m, x.R)) })).filter(({ x, rechtecke }) => rechtecke.every(r => flaecheMass(ohne([[r.ring]], x.feld)) <= UEBERSTAND))
      .map(({ x, rechtecke }): FormKandidat => ({ art: arten[x.art].art, kern: arten[x.art].kern, wert: x.wert, hoehe: o.hoehe, gliederung: x.gl, rechtecke }));
    for (const a of arten) gruppen.push(gut.filter(k => k.art === a.art && k.kern === a.kern).sort((x, y) => y.wert - x.wert || y.gliederung.strasse - x.gliederung.strasse));
  }
  // Reihum je Gruppe die nächste: so steht jede Art und Richtung auch dann zur Wahl, wenn eine andere überall mehr Fläche hat.
  const kandidaten: FormKandidat[] = [];
  for (let i = 0; gruppen.some(g => g[i]); i++) for (const g of gruppen) if (g[i]) kandidaten.push(g[i]);
  return { kandidaten, felder, zellen, abgebrochen };
}

/** Dieselbe Figur mit verschobener Fuge: der erste Teil um `um` Meter länger, der zweite kürzer; die äusseren Stirnen bleiben stehen. */
export function fugeRuecken(rs: Rechteck[], um: number): Rechteck[] {
  const [a, b] = rs, c = Math.cos(a.richtung), s = Math.sin(a.richtung), zu = (b.mitte[0] - a.mitte[0]) * c + (b.mitte[1] - a.mitte[1]) * s > 0 ? 1 : -1;
  const neu = (x: Rechteck, laenger: number): Rechteck => rechteckMit(x, x.laenge + laenger, x.tiefe, [x.mitte[0] + (c * zu * um) / 2, x.mitte[1] + (s * zu * um) / 2]);
  return [neu(a, um), neu(b, -um), ...rs.slice(2)];
}

/** Der längere von zwei Teilen wird an seiner freien Stirn kürzer, bis die Grundfläche beider um `anteil` kleiner ist, auf 0.25 m; die Fuge bleibt stehen. */
export function stirnKuerzen(rs: Rechteck[], anteil: number): Rechteck[] {
  const i = rs[1].laenge > rs[0].laenge ? 1 : 0, x = rs[i], o = rs[1 - i], c = Math.cos(x.richtung), s = Math.sin(x.richtung), zu = (o.mitte[0] - x.mitte[0]) * c + (o.mitte[1] - x.mitte[1]) * s > 0 ? 1 : -1;
  const um = Math.ceil((anteil * (rs[0].laenge * rs[0].tiefe + rs[1].laenge * rs[1].tiefe)) / x.tiefe / 0.25) * 0.25;
  return rs.map((r, j) => (j === i ? rechteckMit(x, x.laenge - um, x.tiefe, [x.mitte[0] + (c * zu * um) / 2, x.mitte[1] + (s * zu * um) / 2]) : r));
}

/** Aus vielen Funden höchstens `anzahl`, möglichst verschiedene: je Gruppe (Art, Treppenhaus, Richtung) reihum, und je ähnliche Masse nur einer. */
export function formenMischen(k: FormKandidat[], anzahl: number): FormKandidat[] {
  const r1 = (x: number) => Math.round(x), name = (x: FormKandidat) => `${x.art}|${x.kern}|${x.rechtecke[0].richtung.toFixed(2)}|${x.rechtecke.map(q => `${r1(q.tiefe)}x${r1(q.laenge / 3)}`).join('+')}|${x.gliederung.strasse >= FORM_ANNAHMEN.versatzVon}`;
  const da = new Set<string>();
  return k.filter(x => { const n = name(x); if (da.has(n)) return false; da.add(n); return true; }).slice(0, anzahl);
}
