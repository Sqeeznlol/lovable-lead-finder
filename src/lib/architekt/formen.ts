/**
 * Häuser mit einer Form statt Blöcke (docs/hausformen.md). Eine Form ist eine Figur aus mehreren Häusern, jedes ein Rechteck, zusammengebaut: `versatz` mit je einem
 * Treppenhaus, `fluegel` um ein gemeinsames, `trakt` mit Zimmern der Wohnungen nebenan, `winkelhaus` mit einem Trakt quer, `dreiteilig` mit einem dritten Teil. Hier steht die Suche: sie findet im Baufeld die
 * Umrisse, die Platz haben, unter der Ziffer bleiben und sichtbar gegliedert sind. Ob darin gute Wohnungen liegen, sagt erst der Plan
 * (projekt/formen-wahl.ts); darum liefert sie viele verschiedene statt einer besten.
 *
 * Gesucht wird im Raster von 25 cm, in dem eine Zelle nur zählt, wenn sie ganz im Baufeld liegt. Die Suche zählt ihre Felder und Zellen,
 * nie die Zeit: derselbe Auftrag gibt auf jedem Gerät dasselbe Haus.
 */
import { drehen, flaecheMass, ohne, rahmen, rechteckMit, type Flaeche, type Punkt, type Rechteck } from '@/lib/architekt/geometrie';
import { mitTrakt, type FigurSuche, type FormArt } from '@/lib/architekt/figuren';
import { traktHnf } from '@/lib/architekt/projekt/trakt';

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
  /** Trakt ohne Wohnungstür (projekt/trakt.ts): zwei bis vier Zimmer einer Wohnung nebenan. */
  traktTiefen: [6.5, 7.5, 8.5, 9.5, 10.5, 11.5], traktMin: 5, traktBis: 10.5,
  /** Längen und Tiefen der ganzen Figur, für die das Baufeld gerechnet wird (Mehrlängenzuschlag). */
  laengen: [14, 16, 18, 20, 23, 26, 30, 35, 40, 48, 60], querMasse: [13, 15, 17, 19],
  /** Winkel: Längen und Tiefen der ganzen Figur, so weit ragt der Trakt mindestens vor, und so weit rückt er höchstens von der Stirn weg. */
  winkelLaengen: [13, 15, 17, 20, 23, 27, 32, 40], winkelQuer: [16, 18, 20, 22, 25], winkelTiefen: [8, 9, 10, 11, 12, 13],
  /** So weit rückt die Fuge beim Feinabstimmen, Meter. */
  rucke: [-1, -0.5, -0.25, 0.25, 0.5, 1],
  quelle: 'Annahme der Volumenstudie: zwei Teile Stirn an Stirn, quer um mindestens 1.5 m an beiden oder 2.5 m an einer Längsseite versetzt, je ab 9 m lang, der Flügel ohne Treppenhaus ab 7 m, der Trakt mit Zimmern der Wohnung nebenan ab 5 m, auch quer an der Längsseite oder als dritter Teil',
};
/** Der gezählte Vorrat einer Lage: Felder und Zellen der Suche, Schritte beim Kürzen, Pläne und Freigaben (volumen.ts, projekt/formen-wahl.ts). */
export const FORM_GRENZEN = { felder: 40, zellen: 8e6, kandidaten: 30, /** Flügel ein halbes Geschoss tiefer, dazu, nur am Hang. */ halbe: 8, kuerzen: 40, proben: 38, feiner: 3, genauer: 12, plaene: 14, geschosse: 96, nachgestellt: 5, nachGeschosse: 40, freigaben: 8 };
/** Was davon je Familie von Formen gilt (projekt/formen-wahl.ts). */
export type Vorrat = Pick<typeof FORM_GRENZEN, 'proben' | 'feiner' | 'genauer' | 'plaene' | 'geschosse' | 'nachgestellt' | 'nachGeschosse'>;
/** Der eigene Vorrat der Häuser mit Trakt: meist klein, darum wenige Pläne. */
export const FORM_GRENZEN_TRAKT: Vorrat & { kandidaten: number; winkel: number; dritte: number; freigaben: number } = { freigaben: 4, kandidaten: 16, winkel: 12, dritte: 8, proben: 28, feiner: 2, genauer: 8, plaene: 8, geschosse: 48, nachgestellt: 4, nachGeschosse: 24 };

/** Der Vorrat der dreiteiligen Häuser: nur, wo zwei Teile die Ziffer nicht ausschöpfen. */
export const FORM_GRENZEN_DREI: Vorrat = { proben: 8, feiner: 0, genauer: 6, plaene: 4, geschosse: 90, nachgestellt: 2, nachGeschosse: 32 };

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
  /** Der grosse Grundabstand liegt vor der längeren Seite des ganzen Hauses: eine Form mit Trakt, die quer weiter reicht als längs, hätte ihn auf der anderen. */
  laengsSued?: boolean;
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
  /** Bei `dreiteilig`: was der zweite und der dritte Teil sind und an welchem Teil sie hängen; ein Haus hat sein eigenes Treppenhaus. */
  teile?: { rolle: 'haus' | 'gast' | 'trakt'; an: number }[];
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
  // Steht ein Teil quer an der Längsseite, liegen beide über demselben Stück der Länge: der Winkel ragt dort vor, und man sieht ihn von dieser Seite und von beiden Stirnen.
  const [a0, b0] = m;
  if (m.length === 2 && Math.min(a0.u1, b0.u1) - Math.max(a0.u0, b0.u0) > 0.5) {
    const ganz = (Math.max(a0.u1, b0.u1) - Math.min(a0.u0, b0.u0)) * (Math.max(a0.v1, b0.v1) - Math.min(a0.v0, b0.v0)), fl = (r: Mass) => (r.u1 - r.u0) * (r.v1 - r.v0);
    const [haus, arm] = a0.v1 - a0.v0 > 0 && (b0.v0 >= a0.v1 - 0.05 || b0.v1 <= a0.v0 + 0.05) && b0.u1 - b0.u0 <= a0.u1 - a0.u0 + 1e-6 ? [a0, b0] : [b0, a0], oben = arm.v0 >= haus.v1 - 0.05, vor = arm.v1 - arm.v0, laengs = strasse == null ? 0 : Math.cos(strasse), quer = strasse == null ? -1 : Math.sin(strasse);
    const fuellt = (fl(a0) + fl(b0)) / ganz, sicht = Math.abs(quer) >= Math.abs(laengs) ? (quer > 0 === oben ? vor : 0) : vor;
    return { strasse: sicht, garten: sicht ? 0 : vor, fuellt, ok: vor >= FORM_ANNAHMEN.versatzAllein && fuellt <= FORM_ANNAHMEN.fuelltBis + 1e-6 };
  }
  if (m.length > 2) return ausUmriss(m, strasse);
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

/** Dasselbe für drei und mehr Teile: je Seite die Flucht, die man dort sieht, und der grösste Sprung darin. */
function ausUmriss(m: Mass[], strasse: number | null): Gliederung {
  const sprung = (lo: (r: Mass) => number, hi: (r: Mass) => number, vorn: (r: Mass) => number): number => {
    const ks = [...new Set(m.flatMap(r => [lo(r), hi(r)]))].sort((a, b) => a - b), flucht = ks.slice(1).flatMap((k, i) => { const da = m.filter(r => lo(r) < k - 0.01 && hi(r) > ks[i] + 0.01); return k - ks[i] > 0.05 && da.length ? [Math.max(...da.map(vorn))] : []; });
    return flucht.slice(1).reduce((t, x, i) => Math.max(t, Math.abs(x - flucht[i])), 0);
  };
  const laengs = (vorn: (r: Mass) => number) => sprung(r => r.u0, r => r.u1, vorn), stirn = (vorn: (r: Mass) => number) => sprung(r => r.v0, r => r.v1, vorn);
  const oben = laengs(r => r.v1), unten = laengs(r => -r.v0), A = FORM_ANNAHMEN, eps = 1e-6;
  const fuellt = m.reduce((t, r) => t + (r.u1 - r.u0) * (r.v1 - r.v0), 0) / ((Math.max(...m.map(r => r.u1)) - Math.min(...m.map(r => r.u0))) * (Math.max(...m.map(r => r.v1)) - Math.min(...m.map(r => r.v0))));
  const l = strasse == null ? 0 : Math.cos(strasse), q = strasse == null ? -1 : Math.sin(strasse), vorLaengs = Math.abs(q) >= Math.abs(l);
  return { strasse: vorLaengs ? (q > 0 ? oben : unten) : l > 0 ? stirn(r => r.u1) : stirn(r => -r.u0), garten: vorLaengs ? (q > 0 ? unten : oben) : Math.max(oben, unten), fuellt, ok: (Math.min(oben, unten) >= A.versatzVon - eps || Math.max(oben, unten) >= A.versatzAllein - eps) && fuellt <= A.fuelltBis + eps };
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
  // Der Trakt zählt für sich: was er sucht, nimmt Versatz und Flügel keine Felder weg (Messung 2. Januar 2027: in Horgen fehlte sonst der Sieger).
  let felder = 0, zellen = 0, fuerTrakt = 0, abgebrochen = false;
  const gruppen: FormKandidat[][] = [];
  for (const o of auftraege) {
    const A = FORM_ANNAHMEN, W = 2 * o.wand;
    // Die Ziffer wächst gerade mit der Länge: zwei Werte je Tiefe genügen für alle.
    const gerade = new Map([...new Set([...A.tiefen, ...A.gastTiefen, ...A.traktTiefen])].map(T => { const a = o.bedarf(10, T), b = o.bedarf(20, T); return [T, { je: (b - a) / 10, fest: 2 * a - b }]; }));
    const traktTiefen = [...new Set([...A.tiefen, ...A.traktTiefen])].filter(T => T <= o.tMax + 1e-9).sort((a, b) => a - b);
    const arten: { art: FormArt; kern: number; tiefen: number[]; /** Welche Tiefen der erste und der zweite Teil haben darf; ohne: alle. */ erste?: number[]; zweite?: number[]; min: number[]; max: number[]; bis: number }[] = [
      { art: 'versatz' as const, kern: 0, tiefen: A.tiefen.filter(T => T <= o.tMax + 1e-9), min: [A.teilMin, A.teilMin], max: [60, 60], bis: A.versatzBis },
      ...o.kernBreiten.map(kern => ({ art: 'fluegel' as const, kern, tiefen: A.gastTiefen.filter(T => T <= o.tMax + 1e-9), min: [kern + A.wohnungMin + W, A.gastMin], max: [kern + A.wohnungBis + W, A.gastBis], bis: A.fluegelBis })),
      { art: 'trakt', kern: 0, tiefen: traktTiefen, erste: A.tiefen, zweite: A.traktTiefen, min: [A.teilMin, A.traktMin], max: [60, A.traktBis], bis: A.fluegelBis },
    ];
    const kuerzeste = Math.min(...arten.map(a => a.min[0] + a.min[1])), ohneTrakt = Math.min(...arten.filter(a => a.art !== 'trakt').map(a => a.min[0] + a.min[1]));
    type Fund = { wert: number; sicht: number; art: number; gl: Gliederung; m: [Mass, Mass]; R: Zellen; feld: Flaeche };
    // Je Art, Tiefen, Seiten des Versatzes, Seite des Wirts und Verteilung der Längen (gleich, links länger, rechts länger) nur der beste.
    const beste = new Map<number, Fund>();
    // Ein Feld für längere Fassaden ist nie grösser als eines für kürzere; gleiche Felder rechnen nur mit der grössten Länge.
    const gesehen = new Set<Flaeche>(), gesehenKurz = new Set<Flaeche>();
    const strasse = o.strasse == null ? null : o.strasse - o.richtung;
    // Die grösste Länge eines Trakts dieser Tiefe bis `l` Zellen, in der seine Zimmer mindestens 60 % der Fläche nehmen (Annahme); 0: keine.
    const laengen = new Map<number, number[]>();
    const traktBis = (T: number, l: number): number => {
      let da = laengen.get(T);
      if (!da) { da = [0]; for (let c = 1; c * Z <= A.traktBis + 1e-9; c++) da.push(c * Z >= A.traktMin - 1e-9 && traktHnf(c * Z, T, o.wand) >= 0.6 * (c * Z - W) * (T - W) ? c : da[c - 1]); laengen.set(T, da); }
      return da[Math.min(l, da.length - 1)];
    };
    for (const Q of [...A.querMasse].reverse()) for (const L of [...A.laengen].reverse()) {
      if (L > o.lMax + 1e-9 || L < kuerzeste - 1e-9 || abgebrochen) continue;
      const feld = o.feldFuer(L, Q);
      // Unter dieser Länge hat nur ein Haus mit Trakt Platz.
      const kurz = L < ohneTrakt - 1e-9;
      if (!feld.length || gesehen.has(feld) || (kurz && gesehenKurz.has(feld))) continue;
      (kurz ? gesehenKurz : gesehen).add(feld);
      const voll = kurz || felder >= vorrat.felder || zellen >= vorrat.zellen, vollTrakt = fuerTrakt >= vorrat.zellen / 2;
      abgebrochen ||= voll && !kurz;
      if (voll && vollTrakt) continue;
      const R = zellenVon(feld, o.richtung, o.vorFassade?.map(x => ({ a: x.a, b: x.b, abstand: [x.abstand(0, L, Q), x.abstand(1, L, Q), x.abstand(2, L, Q), x.abstand(3, L, Q)] })));
      if (!voll) felder++;
      if (!R) continue;
      if (voll) fuerTrakt += R.nu * R.nv; else zellen += R.nu * R.nv;
      let hier = 0;
      const Lz = Math.round(L / Z), kuerzestesTeil = Math.ceil(Math.min(...arten.flatMap(x => x.min)) / Z - 1e-9);
      const baender = (tiefen: number[]): { liste: Band[]; bei: Map<number, Band> } => {
        const liste: Band[] = [], bei = new Map<number, Band>();
        for (const T of tiefen) { const t = Math.round(T / Z); for (let j = 0; j + t <= R.nv; j += REIHE) {
          const laeufe: [number, number][] = []; let von = -1; hier += R.nu;
          for (let i = 0, ab = j * R.nu; i <= R.nu; i++) { const ok = i < R.nu && R.frei[ab + i] >= t; if (ok && von < 0) von = i; if (!ok && von >= 0) { if (i - von >= kuerzestesTeil) laeufe.push([von, i]); von = -1; } }
          if (laeufe.length) { const b = { T, t, j, laeufe }; liste.push(b); bei.set(t * 4096 + j, b); }
        } }
        return { liste, bei };
      };
      const jeTiefen = new Map<number[], ReturnType<typeof baender>>();
      arten.forEach((a, art) => {
        if (a.art === 'trakt' ? vollTrakt : voll) return;
        hier = 0;
        const B = jeTiefen.get(a.tiefen) ?? baender(a.tiefen), bis = Math.round(a.bis / Z), minA = Math.ceil(a.min[0] / Z - 1e-9), minB = Math.ceil(a.min[1] / Z - 1e-9), maxA = Math.floor(a.max[0] / Z + 1e-9), maxB = Math.floor(a.max[1] / Z + 1e-9);
        jeTiefen.set(a.tiefen, B);
        for (const x of B.liste) { if ((a.art === 'fluegel' && x.T < A.wirtTiefe) || (a.erste && !a.erste.includes(x.T))) continue; for (let ti = 0; ti < a.tiefen.length; ti++) {
          const Tb = a.tiefen[ti], tb = Math.round(Tb / Z);
          if (a.zweite && !a.zweite.includes(Tb)) continue;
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
                  hier++;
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
                    // Ein Trakt nur in Längen, in denen seine Zimmer aufgehen: sonst das nächstkürzere Mass.
                    if (a.art === 'trakt') { const t = traktBis(Tb, aLinks ? q : p); if (!t) continue; if (aLinks) q = t; else p = t; if (o.laengsSued && p + q < Math.max(jb + tb, x.j + x.t) - Math.min(jb, x.j) + 2) continue; }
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
        if (a.art === 'trakt') fuerTrakt += hier; else zellen += hier;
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

/**
 * Winkel: an einer Längsseite des Hauses, bündig mit einer Stirn oder bis zu vier Meter daneben, steht ein Trakt quer dazu (projekt/trakt.ts). Je Auftrag, Tiefe
 * des Hauses, Breite und Länge des Trakts, Seite und Ende nur der grösste; die Liste beginnt mit den grössten.
 */
export function winkelSuchen(auftraege: FormSuche[], vorrat: { felder: number; zellen: number } = { felder: 24, zellen: 3e6 }): FormFunde {
  const A = FORM_ANNAHMEN, kandidaten: FormKandidat[][] = [];
  let felder = 0, zellen = 0, abgebrochen = false;
  for (const o of auftraege) {
    const W = 2 * o.wand, strasse = o.strasse == null ? null : o.strasse - o.richtung, c = Math.cos(o.richtung), sn = Math.sin(o.richtung), gesehen = new Set<Flaeche>();
    const beste = new Map<string, { wert: number; m: [Mass, Mass]; gl: Gliederung; R: Zellen; feld: Flaeche }>();
    const arme = A.traktTiefen.flatMap(t => { const l = [5.5, 6.5, 7.5, 8.5, 10].filter(x => traktHnf(x, t, o.wand) >= 0.6 * (x - W) * (t - W)); return l.map(x => ({ t, l: x })); });
    for (const Q of [...A.winkelQuer].reverse()) for (const L of [...A.winkelLaengen].reverse()) {
      if (L > o.lMax + 1e-9 || Q > o.lMax + 1e-9) continue;
      const feld = o.feldFuer(L, Q);
      if (!feld.length || gesehen.has(feld)) continue;
      gesehen.add(feld);
      if (felder >= vorrat.felder || zellen >= vorrat.zellen) { abgebrochen = true; continue; }
      const R = zellenVon(feld, o.richtung, o.vorFassade?.map(x => ({ a: x.a, b: x.b, abstand: [x.abstand(0, L, Q), x.abstand(1, L, Q), x.abstand(2, L, Q), x.abstand(3, L, Q)] })));
      felder++;
      if (!R) continue;
      const { nu, nv, frei } = R, runter = new Uint16Array((nv + 1) * nu);
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) runter[(j + 1) * nu + i] = frei[j * nu + i] ? runter[j * nu + i] + 1 : 0;
      zellen += 2 * nu * nv;
      const Lz = Math.round(L / Z), minL = Math.ceil(A.teilMin / Z);
      for (const T of A.winkelTiefen) { if (T > o.tMax + 1e-9) continue; const t = Math.round(T / Z), je = (o.bedarf(20, T) - o.bedarf(10, T)) / 10, fest = 2 * o.bedarf(10, T) - o.bedarf(20, T);
        for (let j = 0; j + t <= nv; j += REIHE) for (let von = 0; von < nu;) {
          if (frei[j * nu + von] < t) { von++; continue; }
          let bis = von; while (bis < nu && frei[j * nu + bis] >= t) bis++;
          zellen += bis - von;
          if (bis - von >= minL) for (const arm of arme) { const at = Math.round(arm.t / Z), al = Math.round(arm.l / Z), ab = o.bedarf(arm.l, arm.t);
            if ((t + al) * Z > Q + 1e-9 || at * Z > (bis - von) * Z - 2) continue;
            for (const oben of [true, false]) { if (oben ? j + t + al > nv : j - al < 0) continue;
              for (const rechts of [true, false]) for (let weg = 0; weg <= 16; weg += 4) {
                // Der Arm steht bündig an der Stirn: rückt er hinein, endet dort das Haus.
                const e = rechts ? bis - weg : von + weg, a0 = rechts ? e - at : e, [h0, h1] = rechts ? [von, e] : [e, bis];
                if (h1 - h0 < Math.max(minL, at + 10)) break;
                let passt = true; for (let i = a0; i < a0 + at && passt; i++) passt = oben ? frei[(j + t) * nu + i] >= al : runter[j * nu + i] >= al;
                zellen += at;
                if (!passt) continue;
                let l = Math.min(h1 - h0, Lz, Math.floor((o.zulaessig - ab - fest) / je / Z + 1e-6));
                if (l < Math.max(minL, at + 10)) break;
                if (l * Z > 60) l = Math.round(60 / Z);
                const wert = ab + fest + je * l * Z;
                if (wert < o.mindest || (o.laengsSued && l < t + al + 2)) break;
                const u0 = rechts ? e - l : e, m: [Mass, Mass] = [{ u0: u0 * Z, u1: (u0 + l) * Z, v0: j * Z, v1: (j + t) * Z }, { u0: a0 * Z, u1: (a0 + at) * Z, v0: (oben ? j + t : j - al) * Z, v1: (oben ? j + t + al : j) * Z }], gl = ausMassen(m, strasse);
                if (!gl.ok) break;
                const name = `${T}|${arm.t}|${arm.l > 7 ? 2 : 1}|${oben}|${rechts}`, da = beste.get(name);
                if (!da || wert > da.wert + 0.5) beste.set(name, { wert, m, gl, R, feld });
                break;
              } } }
          von = bis + 1;
        } }
    }
    const mach = (m: Mass, R: Zellen, quer: boolean): Rechteck => { const u = R.u0 + (m.u0 + m.u1) / 2, v = R.v0 + (m.v0 + m.v1) / 2, mitte: Punkt = [u * c - v * sn, u * sn + v * c], richtung = o.richtung + (quer ? Math.PI / 2 : 0), lu = m.u1 - m.u0, lv = m.v1 - m.v0; return rechteckMit({ mitte, laenge: 0, tiefe: 0, richtung, ring: [] }, quer ? lv : lu, quer ? lu : lv, mitte); };
    kandidaten.push([...beste.values()].map(x => ({ x, rechtecke: [mach(x.m[0], x.R, false), mach(x.m[1], x.R, true)] })).filter(({ x, rechtecke }) => rechtecke.every(r => flaecheMass(ohne([[r.ring]], x.feld)) <= UEBERSTAND))
      .map(({ x, rechtecke }): FormKandidat => ({ art: 'winkelhaus', kern: 0, wert: x.wert, hoehe: o.hoehe, gliederung: x.gl, rechtecke })).sort((x, y) => y.wert - x.wert || y.gliederung.strasse - x.gliederung.strasse));
  }
  const aus: FormKandidat[] = [];
  for (let i = 0; kandidaten.some(g => g[i]); i++) for (const g of kandidaten) if (g[i]) aus.push(g[i]);
  return { kandidaten: aus, felder, zellen, abgebrochen };
}

/** So weit stehen zwei Teile auseinander, die sich über einen Hof ansehen, mindestens, Meter (Annahme). */
const HOF = 6;
/**
 * Ein dritter Teil: an eine Form aus zweien ein Trakt, an der freien Stirn eines Teils oder quer an seiner Längsseite (zwei Flügel um ein Treppenhaus
 * bekommen so einen dritten Arm, ein Haus mit Trakt einen zweiten). Nur, was mindestens `mehr` der Ziffer bringt: sonst stehen drei Teile da, wo zwei
 * genügen. `basis` sind die Funde zu diesem Auftrag.
 */
export function dritterTeil(o: FormSuche, basis: FormKandidat[], mehr: number, vorrat: { felder: number; basis: number } = { felder: 24, basis: 40 }): FormFunde {
  const A = FORM_ANNAHMEN, W = 2 * o.wand, strasse = o.strasse == null ? null : o.strasse - o.richtung, c = Math.cos(o.richtung), sn = Math.sin(o.richtung);
  const arme = A.traktTiefen.flatMap(t => [5.5, 7, 8.5, 10].filter(x => traktHnf(x, t, o.wand) >= 0.6 * (x - W) * (t - W)).map(l => ({ t, l, wert: o.bedarf(l, t) })));
  const raster = new Map<Flaeche, { R: Zellen; summe: Uint32Array } | null>(), beste = new Map<string, FormKandidat>();
  let zellen = 0, abgebrochen = false;
  const rasterVon = (feld: Flaeche, L: number, Q: number) => {
    let da = raster.get(feld);
    if (da === undefined) {
      if (raster.size >= vorrat.felder) { abgebrochen = true; return null; }
      const R = zellenVon(feld, o.richtung, o.vorFassade?.map(x => ({ a: x.a, b: x.b, abstand: [x.abstand(0, L, Q), x.abstand(1, L, Q), x.abstand(2, L, Q), x.abstand(3, L, Q)] })));
      da = null;
      if (R) { const { nu, nv, frei } = R, summe = new Uint32Array((nu + 1) * (nv + 1)); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) summe[(j + 1) * (nu + 1) + i + 1] = summe[j * (nu + 1) + i + 1] + summe[(j + 1) * (nu + 1) + i] - summe[j * (nu + 1) + i] + (frei[j * nu + i] ? 1 : 0); da = { R, summe }; zellen += nu * nv; }
      raster.set(feld, da);
    }
    return da;
  };
  /** Ob das Rechteck in freien Zellen liegt; `rand`: so viele Zellen am Rand zählen nicht (die Teile der Basis stehen auf einem anderen Raster). */
  const passt = ({ R, summe }: { R: Zellen; summe: Uint32Array }, m: Mass, rand: number): boolean => {
    const i0 = Math.floor((m.u0 - R.u0) / Z + 1e-3) + rand, i1 = Math.ceil((m.u1 - R.u0) / Z - 1e-3) - rand, j0 = Math.floor((m.v0 - R.v0) / Z + 1e-3) + rand, j1 = Math.ceil((m.v1 - R.v0) / Z - 1e-3) - rand, n = R.nu + 1;
    return i0 >= 0 && j0 >= 0 && i1 <= R.nu && j1 <= R.nv && summe[j1 * n + i1] - summe[j0 * n + i1] - summe[j1 * n + i0] + summe[j0 * n + i0] === (i1 - i0) * (j1 - j0);
  };
  for (const k of [...basis].sort((a, b) => b.wert - a.wert).slice(0, vorrat.basis)) {
    const ms = k.rechtecke.map((r): Mass => { const u = r.ring.map(p => p[0] * c + p[1] * sn), v = r.ring.map(p => p[1] * c - p[0] * sn); return { u0: Math.min(...u), u1: Math.max(...u), v0: Math.min(...v), v1: Math.max(...v) }; });
    const imFeld = new Map<Flaeche, boolean>();
    for (const an of mitTrakt(k.art) ? [0] : [0, 1]) for (const arm of arme) {
      const wert = k.wert + arm.wert, P = ms[an], D = P.v1 - P.v0;
      if (wert > o.zulaessig || wert < Math.max(mehr, o.mindest)) continue;
      const lagen: { m: Mass; quer: boolean }[] = [];
      for (const ende of [true, false]) for (const weg of new Set([0, -3, -1.5, D - arm.t, D - arm.t + 1.5, D - arm.t + 3])) {
        const v0 = P.v0 + weg, v1 = v0 + arm.t, oben = Math.abs(v1 - P.v1), unten = Math.abs(weg);
        if ((unten > 0.01 && unten < A.versatzVon) || (oben > 0.01 && oben < A.versatzVon) || Math.max(oben, unten) < A.versatzVon || Math.min(v1, P.v1) - Math.max(v0, P.v0) < A.beruehrung) continue;
        lagen.push({ quer: false, m: ende ? { u0: P.u1, u1: P.u1 + arm.l, v0, v1 } : { u0: P.u0 - arm.l, u1: P.u0, v0, v1 } });
      }
      for (const oben of [true, false]) for (const weg of [0, 2, 4]) for (const rechts of [true, false]) {
        const u0 = rechts ? P.u1 - arm.t - weg : P.u0 + weg;
        if (u0 < P.u0 - 1e-6 || u0 + arm.t > P.u1 + 1e-6) continue;
        lagen.push({ quer: true, m: { u0, u1: u0 + arm.t, v0: oben ? P.v1 : P.v0 - arm.l, v1: oben ? P.v1 + arm.l : P.v0 } });
      }
      for (const { m, quer } of lagen) {
        // Nicht ineinander, und wo sich zwei Teile über einen Hof ansehen, nicht zu nah.
        if (ms.some((q, i) => i !== an && Math.min(q.u1, m.u1) - Math.max(q.u0, m.u0) > -HOF && Math.min(q.v1, m.v1) - Math.max(q.v0, m.v0) > -HOF && (Math.min(q.u1, m.u1) - Math.max(q.u0, m.u0) > 0.01 || Math.min(q.v1, m.v1) - Math.max(q.v0, m.v0) > 0.01))) continue;
        const name = `${k.art}|${an}|${quer}|${Math.round(ms[0].u1 - ms[0].u0)}|${arm.t}|${arm.l > 7.5}`, da = beste.get(name);
        if (da && da.wert >= wert - 0.5) continue;
        const alle = [...ms, m], gl = ausMassen(alle, strasse), L = Math.max(...alle.map(x => x.u1)) - Math.min(...alle.map(x => x.u0)), Q = Math.max(...alle.map(x => x.v1)) - Math.min(...alle.map(x => x.v0));
        if (!gl.ok || Math.max(L, Q) > o.lMax + 1e-9 || (o.laengsSued && L < Q + 0.5)) continue;
        const feld = o.feldFuer(Math.ceil(L), Math.ceil(Q)), r = feld.length ? rasterVon(feld, L, Q) : null;
        zellen += 4;
        if (!r || !passt(r, m, 0)) continue;
        if (!imFeld.has(feld)) imFeld.set(feld, ms.every(x => passt(r, x, 1)) && k.rechtecke.every(x => flaecheMass(ohne([[x.ring]], feld)) <= UEBERSTAND));
        if (!imFeld.get(feld)) continue;
        const u = (m.u0 + m.u1) / 2, v = (m.v0 + m.v1) / 2, mitte: Punkt = [u * c - v * sn, u * sn + v * c];
        beste.set(name, { ...k, art: 'dreiteilig', wert, gliederung: gl, teile: [{ rolle: k.art === 'versatz' ? 'haus' : k.art === 'fluegel' ? 'gast' : 'trakt', an: 0 }, { rolle: 'trakt', an }], rechtecke: [...k.rechtecke, rechteckMit({ mitte, laenge: 0, tiefe: 0, richtung: o.richtung + (quer ? Math.PI / 2 : 0), ring: [] }, arm.l, arm.t, mitte)] });
      }
    }
  }
  return { kandidaten: [...beste.values()].sort((a, b) => b.wert - a.wert || b.gliederung.strasse - a.gliederung.strasse), felder: raster.size, zellen, abgebrochen };
}

/** Ob sich zwei Teile an einer Seite berühren, auf mindestens `breit` Meter. */
export function stossenAn(a: Rechteck, b: Rechteck, breit: number): boolean {
  const c = Math.cos(a.richtung), s = Math.sin(a.richtung), m = [a, b].map(r => { const u = r.ring.map(p => p[0] * c + p[1] * s), v = r.ring.map(p => p[1] * c - p[0] * s); return [Math.min(...u), Math.max(...u), Math.min(...v), Math.max(...v)]; });
  const u = Math.min(m[0][1], m[1][1]) - Math.max(m[0][0], m[1][0]), v = Math.min(m[0][3], m[1][3]) - Math.max(m[0][2], m[1][2]);
  return (Math.abs(u) < 0.01 && v >= breit - 1e-6) || (Math.abs(v) < 0.01 && u >= breit - 1e-6);
}

/** Ob die Teile einer Figur quer zueinander stehen (Winkel). */
export const stehtQuer = (rs: Pick<Rechteck, 'richtung'>[]) => rs.some(r => Math.abs(Math.sin(r.richtung - rs[0].richtung)) > 0.5);

/** Dieselbe Figur mit verschobener Fuge: der erste Teil um `um` Meter länger, der zweite kürzer; die äusseren Stirnen bleiben stehen. */
export function fugeRuecken(rs: Rechteck[], um: number): Rechteck[] {
  // Am Winkel gibt es nichts zu verschieben: das Haus wird am freien Ende länger oder kürzer.
  if (stehtQuer(rs.slice(0, 2))) { const [a, b] = rs, c = Math.cos(a.richtung), s = Math.sin(a.richtung), weg = (b.mitte[0] - a.mitte[0]) * c + (b.mitte[1] - a.mitte[1]) * s > 0 ? -1 : 1; return [rechteckMit(a, a.laenge + um, a.tiefe, [a.mitte[0] + (c * weg * um) / 2, a.mitte[1] + (s * weg * um) / 2]), ...rs.slice(1)]; }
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
