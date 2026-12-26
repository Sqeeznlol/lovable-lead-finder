/**
 * Das Haus der Quartiererhaltungszonen am Hang: Boden des Erdgeschosses, was im Erdreich steckt, Keller bis auf das Gelände.
 *
 * Bis zum 25. Dezember 2026 stand das Haus auf dem Mittel der Strassenseite, und mehr sagte die Studie nicht: an Q13 (16 %)
 * schwebte es im Schnitt 1.3 bis 2.6 m über dem Boden, seitlich lagen Fenster im Hang; an Z043 liegt das Gelände bis 5.6 m über
 * dem Erdgeschossboden, und alle Geschosse zählten voll. Vorbild ist `bodenAmHang` in volumen.ts; hier legt die Bauordnung
 * den Boden fast fest (Wortlaut gelesen, ÖREB-Dokument 6):
 *
 *   Art. 24cbis Abs. 1  Der Boden des Erdgeschosses «darf nicht unter dem gewachsenen Boden, gemessen in der Mitte der
 *                       strassenseitigen Gebäudeaussenseite, und höchstens 1 m über dem tiefsten Punkt des gewachsenen Bodens
 *                       entlang der strassenseitigen Gebäudeaussenseite liegen».
 *   Abs. 2              In steilem Gelände richtet er sich nach den gebietstypischen Bauten im näheren Umfeld.
 *   Abs. 4              «Erdgeschoss und darüber liegende Geschosse» zählen als Vollgeschosse, auch wenn sie im Hang stecken.
 *   Art. 10             Ausser für Zugänge und Gartenausgänge «nur geringfügige Abgrabungen»; ein Mass nennt der Artikel nicht.
 *   § 276 Abs. 1 PBG    Ein Untergeschoss ohne Wohnräume zählt, wenn es «mehrheitlich über dem gewachsenen Boden» liegt.
 */
import { abstandPunktStrecke, kanten, type Punkt, type Ring } from '@/lib/architekt/geometrie';

export const HANG_Q = {
  /** Brüstung über dem Boden: so hoch darf das Gelände vor einem Fenster liegen, Meter. */
  bruestung: 0.9,
  /** «Geringfügige» Abgrabung vor einem Fenster (Art. 10 Abs. 2 BZO, ohne Mass): Annahme, Meter. */
  abgraben: 0.5,
  /** So weit hinter einer Wand im Erdreich ist ein Raum ohne Tageslicht, wenn keine freie Fassade näher liegt: eine Raumtiefe, Meter (Annahme). */
  raumtiefe: 6,
  /** Ab so viel Gefälle unter dem Boden zeichnet die Studie den Keller bis auf das Gelände, Meter. */
  kellerAb: 0.3,
  /** Höhe eines Kellers von Boden zu Boden, Meter. */
  keller: 2.7,
} as const;

/** Der Boden des Erdgeschosses, m ü. M.: in der Mitte der Strassenseite; steigt der Hang dahinter, so hoch, wie die Bauordnung ihn lässt. */
export function bodenQ(strasse: number[], alle: number[]): { kote: number; steil: boolean } {
  const mitte = strasse.reduce((t, x) => t + x, 0) / strasse.length, tiefst = Math.min(...strasse), berg = Math.max(...alle);
  return { kote: Math.max(mitte, Math.min(tiefst + 1, berg - HANG_Q.bruestung)), steil: mitte > tiefst + 1 };
}

/** So weit liegt der tiefste gewachsene Boden rund um das Haus unter dem Erdgeschossboden, Meter; 0, wo er nirgends tiefer liegt oder nicht geladen ist. */
export function unterBoden(ring: Ring, boden: (p: Punkt) => number | null, kote: number | null): number {
  if (kote == null) return 0;
  const z = dichterRing(ring, 0.2).map(boden).filter((x): x is number => x != null);
  return z.length ? Math.max(0, kote - Math.min(...z)) : 0;
}
/**
 * Die Gebäudehöhe, wie das Gesetz sie misst: «von der jeweiligen Schnittlinie zwischen Fassade und Dachfläche auf den
 * darunterliegenden gewachsenen Boden» (§ 280 Abs. 1 PBG in der Fassung bis 28. Februar 2017), an der tiefsten Stelle. Prüfliste und
 * Schnitt lesen dieselbe Zahl. Bis zum 25. Dezember 2026 stand dort die Höhe ab dem Erdgeschossboden: an Z056 12.5 statt 14.7 m.
 */
export const gebaeudehoehe = (k: { hoehe: number; unterBoden?: number }): number => k.hoehe + (k.unterBoden ?? 0);

/** Der Umriss mit einem Punkt alle zwei Meter: zwischen den Ecken fällt das Gelände oft tiefer (Q13: vorn in der Mitte 2.3 m unter den Ecken). */
export const dichterRing = (ring: Ring, schritt = 2): Ring => kanten(ring).flatMap(k => { const n = Math.max(1, Math.ceil(k.laenge / schritt)); return Array.from({ length: n }, (_, i): Punkt => (i ? [k.a[0] + ((k.b[0] - k.a[0]) * i) / n, k.a[1] + ((k.b[1] - k.a[1]) * i) / n] : k.a)); });

/**
 * Gelände an den Ecken des Hauses über dem Erdgeschossboden, Meter, wie es gestaltet ist: wo eine geringfügige Abgrabung
 * genügt, liegt es auf der Brüstung. Null ohne Höhen.
 */
export function eckHoehen(ring: Ring, boden: (p: Punkt) => number | null, kote: number | null): number[] | null {
  if (kote == null) return null;
  const z = ring.map(boden);
  if (z.some(x => x == null)) return null;
  return z.map(x => { const h = x! - kote; return h > HANG_Q.bruestung && h <= HANG_Q.bruestung + HANG_Q.abgraben ? HANG_Q.bruestung : h; });
}
/** Dieselbe Linie an einem Punkt der Fassade: zwischen den Punkten des Rings gerade, so wie die Ansichten sie zeichnen. */
export function hoeheAn(ring: Ring, ecken: number[], p: Punkt): number {
  const k = kanten(ring).map(e => ({ e, d: abstandPunktStrecke(p, e.a, e.b) })).sort((x, y) => x.d - y.d)[0].e;
  const t = Math.max(0, Math.min(1, ((p[0] - k.a[0]) * (k.b[0] - k.a[0]) + (p[1] - k.a[1]) * (k.b[1] - k.a[1])) / (k.laenge * k.laenge || 1)));
  return ecken[k.nr] + (ecken[(k.nr + 1) % ring.length] - ecken[k.nr]) * t;
}
/** Hat ein Fenster an dieser Stelle eines Geschosses Licht? */
export const fensterFrei = (ring: Ring, ecken: number[], p: Punkt, von: number) => hoeheAn(ring, ecken, p) <= von + HANG_Q.bruestung + 1e-6;

/** Fläche eines Geschosses, die nur hinter Wänden im Erdreich liegt, m²: Keller, kein Wohnraum. */
export function imErdreich(geschoss: Ring, von: number, wand: number, eg: Ring, ecken: number[], brandmauer: (m: Punkt) => boolean): number {
  if (Math.max(...ecken) <= von + HANG_Q.bruestung) return 0;
  const S = 0.5, stuecke = kanten(geschoss).flatMap(k => {
    const n = Math.max(1, Math.round(k.laenge));
    return Array.from({ length: n }, (_, i) => {
      const auf = (t: number): Punkt => [k.a[0] + (k.b[0] - k.a[0]) * t, k.a[1] + (k.b[1] - k.a[1]) * t], m = auf((i + 0.5) / n);
      return { a: auf(i / n), b: auf((i + 1) / n), frei: brandmauer(m) ? null : fensterFrei(eg, ecken, m, von) };
    });
  });
  if (stuecke.every(s => s.frei !== false)) return 0;
  const xs = geschoss.map(p => p[0]), ys = geschoss.map(p => p[1]);
  const drin = (p: Punkt) => { let d = false; for (let i = 0, j = geschoss.length - 1; i < geschoss.length; j = i++) if ((geschoss[i][1] > p[1]) !== (geschoss[j][1] > p[1]) && p[0] < ((geschoss[j][0] - geschoss[i][0]) * (p[1] - geschoss[i][1])) / (geschoss[j][1] - geschoss[i][1]) + geschoss[i][0]) d = !d; return d; };
  let m2 = 0;
  for (let x = Math.min(...xs) + S / 2; x < Math.max(...xs); x += S) for (let y = Math.min(...ys) + S / 2; y < Math.max(...ys); y += S) {
    const p: Punkt = [x, y];
    if (!drin(p)) continue;
    let rand = Infinity, frei = Infinity, zu = Infinity;
    for (const s of stuecke) { const d = abstandPunktStrecke(p, s.a, s.b); if (d < rand) rand = d; if (s.frei === true && d < frei) frei = d; if (s.frei === false && d < zu) zu = d; }
    if (rand >= wand && zu < frei && zu <= HANG_Q.raumtiefe) m2 += S * S;
  }
  return m2;
}
