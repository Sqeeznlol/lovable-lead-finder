/**
 * Der Aussenraum der Wohnungen in den Quartiererhaltungszonen der Stadt Zürich: Balkone vor dem Wohnen, Loggien in der Fassade,
 * Dacheinschnitte im ersten Dachgeschoss, dazu Terrassen und Sitzplätze, die das Haus ohnehin hergibt. Immer am Wohnen, nie am
 * Zimmer (Auftrag vom 25. Dezember 2026: an Q22 hatten 13 von 20 Wohnungen einen, einige davon vor dem Schlafzimmer).
 */
import { abstandPunktStrecke, ohne, type Punkt } from '@/lib/architekt/geometrie';
import type { Variante } from '@/lib/architekt/typen';
import { raumGeht } from './zeile-gang';
import { drinnen, mass, type ZRaum } from './zeile-plan';
import { amRaum, anTuer, type ZDach, type ZFenster, type ZGeschoss, type ZKante } from './zeile';

const de = (n: number, s = 0) => n.toLocaleString('de-CH', { maximumFractionDigits: s });
export const mitteVon = (f: { a: Punkt; b: Punkt }): Punkt => [(f.a[0] + f.b[0]) / 2, (f.a[1] + f.b[1]) / 2];
/**
 * Balkone, Meter: Tiefe zum Hof, zur Strasse und im seitlichen Bereich, Breite. «Die gleichen Einschränkungen gelten für
 * Vorsprünge im seitlichen Bereich» (Art. 24g Abs. 4, 24l Abs. 4 und 24o Abs. 6 BZO): dort also höchstens 1.5 m wie zur
 * Strasse. Bis zum 25. Dezember 2026 galt jede freie Seite als Hof (2.0 m, an 11 von 16 gezeichneten Häusern).
 */
export const BALKON = { hof: 2.0, strasse: 1.5, seite: 1.5, breite: 2.8, schmal: 2.2 } as const;
/** Schaut diese freie Fassade zum Hof oder zur Seite? Zum Hof nur, wenn sie der nächsten Strassenfassade gegenüberliegt. */
export function balkonLage(k: ZKante, alle: ZKante[]): 'hof' | 'strasse' | 'seite' {
  if (k.art === 'strasse') return 'strasse';
  const n = (e: ZKante): Punkt => { const l = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) || 1; return [(e.b[1] - e.a[1]) / l, -(e.b[0] - e.a[0]) / l]; }, m = mitteVon(k);
  const st = alle.filter(e => e.art === 'strasse' && Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) > 1.4).sort((x, y) => abstandPunktStrecke(m, x.a, x.b) - abstandPunktStrecke(m, y.a, y.b));
  // Ein Haus ohne eigene Strassenfassade steht im Hof.
  if (!st.length) return 'hof';
  const s = n(st[0]);
  return s[0] * n(k)[0] + s[1] * n(k)[1] < -0.7 ? 'hof' : 'seite';
}
/**
 * Balkone vor dem Wohnen, übereinander auf einer Fensterachse; je Fassade zusammen höchstens auf einem Drittel ihrer Länge
 * (§ 260 Abs. 3 PBG alt, Art. 24g Abs. 4 und 5 lit. d BZO) und ganz auf dem eigenen Grundstück. Zuerst am Hof.
 */
export function balkoneSetzen(gs: ZGeschoss[], uv: (p: Punkt) => Punkt, v: Variante, boden: ((p: Punkt) => number) | null = null): void {
  const land = v.baufeld.grundstueck.map(p => p[0].map(uv)), ogs = gs.filter((g, i) => i > 0 && !g.geschoss.unterDach && g.geschoss.art === 'voll');
  if (!ogs.length) return;
  for (const art of ['hof', 'seite', 'strasse'] as const) ogs[0].kanten.forEach(k => {
    if (k.art === 'brandmauer' || balkonLage(k, ogs[0].kanten) !== art) return;
    const l = Math.hypot(k.b[0] - k.a[0], k.b[1] - k.a[1]), d: Punkt = [(k.b[0] - k.a[0]) / l, (k.b[1] - k.a[1]) / l], n: Punkt = [d[1], -d[0]], tief = BALKON[art];
    let rest = l / 3;
    // Je Fensterachse der Fassade: vor wie vielen Wohnungen ohne Balkon steht sie?
    const achsen = ogs[0].fenster.filter(f => f.whg != null && abstandPunktStrecke(mitteVon(f), k.a, k.b) < 0.05).map(f => { const m = mitteVon(f); return (m[0] - k.a[0]) * d[0] + (m[1] - k.a[1]) * d[1]; });
    // Schmaler nur, wo auf dem Drittel der Fassade sonst eine Reihe weniger Platz hätte.
    const breite = Math.floor(l / 3 / BALKON.schmal + 1e-6) > Math.floor(l / 3 / BALKON.breite + 1e-6) ? Math.min(BALKON.breite, Math.floor((l / 3 / Math.floor(l / 3 / BALKON.schmal + 1e-6)) * 10) / 10) : BALKON.breite;
    const kasten = (t: number): Punkt[] => [[t - breite / 2, 0], [t - breite / 2, tief], [t + breite / 2, tief], [t + breite / 2, 0]].map(([x, y]) => [k.a[0] + d[0] * x + n[0] * y, k.a[1] + d[1] * x + n[1] * y] as Punkt);
    const setzbar = achsen.filter(t => t >= breite / 2 && t <= l - breite / 2 && kasten(t).every(p => land.some(r => drinnen(r, p) || r.some((a, i) => abstandPunktStrecke(p, a, r[(i + 1) % r.length]) < 0.05))));
    const treffer = (t: number) => ogs.flatMap(g => {
      const m: Punkt = [k.a[0] + d[0] * t, k.a[1] + d[1] * t], f = g.fenster.find(x => x.whg != null && Math.hypot(mitteVon(x)[0] - m[0], mitteVon(x)[1] - m[1]) < 0.12), r = f && g.raeume.find(x => x.whg === f.whg && x.art === 'wohnen' && amRaum(f, x));
      // Am Hang geht auf einen Balkon keine Tür auf, vor der Erdreich liegt.
      if (!r || g.balkone.some(b => b.whg === r.whg) || boden && [f!.a, m, f!.b].some(q => boden(q) > g.geschoss.von + 0.05)) return [];
      // Das Drittel gilt in jedem Geschoss: springt es zurück, ist seine Fassade kürzer (Q22, 4. Obergeschoss: 4.8 statt 3.2 m).
      const e = g.kanten.filter(x => abstandPunktStrecke(m, x.a, x.b) < 0.05).map(x => ({ x, l: Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1]) }))[0];
      if (!e || g.balkone.filter(b => abstandPunktStrecke(b.umriss[0], e.x.a, e.x.b) < 0.05).length * breite + breite > e.l / 3 + 1e-6) return [];
      return [{ g, r, f: f! }];
    });
    for (;;) {
      const t = rest >= breite - 1e-6 ? setzbar.map(x => ({ x, tr: treffer(x) })).filter(x => x.tr.length).sort((x, y) => y.tr.length - x.tr.length)[0] : null;
      if (!t) break;
      // Vor den Balkon führt eine Tür: das Fenster reicht bis zum Boden.
      for (const { g, r, f } of t.tr) { g.balkone.push({ umriss: kasten(t.x), whg: r.whg!, m2: breite * tief, art }); f.m2 = (f.z1 - g.geschoss.von - 0.05) * Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]); f.z0 = g.geschoss.von + 0.05; delete f.raumhoch; }
      rest -= breite; setzbar.splice(setzbar.indexOf(t.x), 1);
    }
  });
}
/** Der Aussenraum einer Wohnung, wie er gezeichnet ist: Balkon, Terrasse über einem grösseren Geschoss, Sitzplatz am Boden; null: keiner. */
export function aussenraum(gs: ZGeschoss[], g: ZGeschoss, i: number, gelaende: number[] | null): string | null {
  const b = g.balkone.find(x => x.whg === i);
  if (b) return `Balkon ${de(b.m2, 1)} m²`;
  const n0 = g.nischen?.find(x => x.whg === i);
  if (n0) return `${n0.art === 'loggia' ? 'Loggia' : 'Dacheinschnitt'} ${de(n0.m2, 1)} m²`;
  const unten = gs[gs.indexOf(g) - 1], vor2 = g.fenster.filter(f => f.whg === i && !f.dach && g.raeume.some(r => r.whg === i && r.art === 'wohnen' && amRaum(f, r))).map(f => { const m = mitteVon(f), l = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]); return { m, tuer: f.z0 <= g.geschoss.von + 0.2, n: [(f.b[1] - f.a[1]) / l, -(f.b[0] - f.a[0]) / l] as Punkt }; });
  if (unten && !g.geschoss.unterDach && vor2.some(({ m, n }) => drinnen(unten.aussen, [m[0] + n[0] * 1.1, m[1] + n[1] * 1.1]))) return 'Terrasse';
  // Auf den Sitzplatz tritt man durch eine Fenstertür: liegt das Glas über einer Brüstung, ist es keine.
  if (!unten && gelaende) for (const { m, tuer } of vor2) {
    if (!tuer) continue;
    const e = g.kanten.map((k, j) => ({ k, j, d: abstandPunktStrecke(m, k.a, k.b) })).sort((x, y) => x.d - y.d)[0], z = (gelaende[e.j] + gelaende[(e.j + 1) % gelaende.length]) / 2;
    if (e.k.art === 'hof' && Math.abs(z) <= 0.5) return 'Sitzplatz';
  }
  return null;
}

/** Loggia: Breite und Tiefe im Freien, Stärke der Glaswand dahinter, Meter (Annahme). */
export const LOGGIA = { breite: 2.4, tief: 1.5, wand: 0.2 } as const;
/** So gross bleibt das Wohnen mindestens, m² (Annahme). */
const WOHNEN_BLEIBT = 20;
/** Aus einem Raum ein Rechteck hinter der Fassade schneiden; null, wo es nicht ganz im Raum liegt oder der Raum zu klein würde. */
function ausschneiden(r: ZRaum, m: Punkt, d: Punkt, n: Punkt, halb: number, von: number, bis: number, bleibt: number): Punkt[] | null {
  const P = (t: number, v: number): Punkt => [m[0] + d[0] * t - n[0] * v, m[1] + d[1] * t - n[1] * v];
  // Dahinter muss man noch wohnen können: zwei Meter frei über die ganze Breite.
  for (const t of [-halb + 0.03, -halb / 2, 0, halb / 2, halb - 0.03]) for (const v of [von + 0.05, bis, bis + 1, bis + 2]) if (!drinnen(r.umriss, P(t, v))) return null;
  const rest = ohne([[r.umriss]], [[[P(-halb, von - 0.6), P(halb, von - 0.6), P(halb, bis), P(-halb, bis)]]]).map(v => v[0]).sort((x, y) => mass(y) - mass(x));
  if (!rest.length || mass(rest[0]) < bleibt || rest.slice(1).some(x => mass(x) > 0.3)) return null;
  return rest[0];
}
/** Die Treppen, die offen in einem Raum liegen. */
export const treppenIm = (g: Pick<ZGeschoss, 'raeume'>, r: ZRaum): ZRaum[] => g.raeume.filter(x => x.art === 'treppe' && x.whg === r.whg && !!x.stiege && drinnen(r.umriss, x.umriss.reduce((s, p) => [s[0] + p[0] / x.umriss.length, s[1] + p[1] / x.umriss.length], [0, 0] as Punkt)));
/** Kommt man neben dem neuen Aussenraum noch überall hin (zeile-gang.ts)? Q07: der Einschnitt liess vor der einzigen Zimmertür 0.5 m. */
const bleibtGanz = (g: ZGeschoss, r: ZRaum, neu: Punkt[]) => raumGeht(neu, g.tueren.filter(t => anTuer(t, r)), treppenIm(g, r).map(x => ({ s: x.stiege!, oben: !!g.galerie })));
const kleiner = (g: ZGeschoss, r: ZRaum, neu: Punkt[]): number => { const weg = mass(r.umriss) - mass(neu); r.umriss = neu; r.m2 -= weg; // Eine Treppe im Raum ist in m2 schon abgezogen.
  g.hnf -= weg; g.wohnungen[r.whg!] = { ...g.wohnungen[r.whg!], hnf: g.wohnungen[r.whg!].hnf - weg }; return weg; };
const achse = (f: { a: Punkt; b: Punkt }) => { const l = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]) || 1, d: Punkt = [(f.b[0] - f.a[0]) / l, (f.b[1] - f.a[1]) / l], n: Punkt = [d[1], -d[0]]; return { m: mitteVon(f), d, n }; };

/**
 * Loggien für die Wohnungen der Vollgeschosse ohne Aussenraum: eine Fensterachse des Wohnens springt ein, zuerst am Hof, die grossen
 * Wohnungen zuerst. Am Hang nur, wo das Gelände davor nicht über dem Boden liegt. Sie kosten Wohnfläche, darum nur, solange `frei` reicht (die Zeichnung muss die Rechnung zeigen).
 */
export function loggienSetzen(gs: ZGeschoss[], wand: number, frei: number, boden: ((p: Punkt) => number) | null, hat: (i: { g: number; w: number }) => boolean): void {
  const bis = LOGGIA.tief + LOGGIA.wand, halb = LOGGIA.breite / 2;
  const offen = gs.flatMap((g, gi) => (g.geschoss.unterDach || g.galerie || g.geschoss.bis - g.geschoss.von < 2.6 ? [] : g.wohnungen.map((_, w) => ({ g: gi, w })).filter(x => !hat(x)))).sort((x, y) => gs[y.g].wohnungen[y.w].zimmer - gs[x.g].wohnungen[x.w].zimmer);
  for (const o of offen) {
    const g = gs[o.g], r = g.raeume.find(x => x.whg === o.w && x.art === 'wohnen');
    if (!r || frei < (bis - wand) * (LOGGIA.breite + 0.4)) continue;
    const orte = g.fenster.filter(f => f.whg === o.w && !f.dach && !f.tuer && !f.innen && amRaum(f, r)).map(f => { const k = g.kanten.map(x => ({ x, d: abstandPunktStrecke(mitteVon(f), x.a, x.b) })).sort((x, y) => x.d - y.d)[0].x, t = Math.min(Math.hypot(mitteVon(f)[0] - k.a[0], mitteVon(f)[1] - k.a[1]), Math.hypot(mitteVon(f)[0] - k.b[0], mitteVon(f)[1] - k.b[1])); return { f, k, t, rang: { hof: 0, seite: 1, strasse: 2 }[balkonLage(k, g.kanten)] }; })
      .filter(x => x.k.art !== 'brandmauer' && x.t > halb + 0.35 && (!boden || [x.f.a, mitteVon(x.f), x.f.b].every(q => boden(q) <= g.geschoss.von + 0.05))).sort((x, y) => x.rang - y.rang);
    for (const { f } of orte) {
      const { m, d, n } = achse(f), neu = ausschneiden(r, m, d, n, halb + 0.12, wand, bis, WOHNEN_BLEIBT);
      if (!neu || !bleibtGanz(g, r, neu)) continue;
      frei -= kleiner(g, r, neu);
      const P = (t: number, v: number): Punkt => [m[0] + d[0] * t - n[0] * v, m[1] + d[1] * t - n[1] * v], b = halb - 0.1, z0 = g.geschoss.von + 0.05, z1 = Math.min(g.geschoss.bis - 0.4, g.geschoss.von + 2.45);
      (g.nischen ??= []).push({ art: 'loggia', umriss: [P(-halb, 0), P(halb, 0), P(halb, LOGGIA.tief), P(-halb, LOGGIA.tief)], whg: o.w, m2: LOGGIA.breite * LOGGIA.tief, a: P(-halb, 0), b: P(halb, 0), tief: LOGGIA.tief });
      Object.assign(f, { a: P(-b, LOGGIA.tief), b: P(b, LOGGIA.tief), z0, z1, m2: 2 * b * (z1 - z0), innen: true } satisfies Partial<ZFenster>); delete f.raumhoch;
      break;
    }
  }
}

/** Dacheinschnitt: so tief ab der Fassade, bis eine Tür unter die Schräge passt; Breite wie die Lukarne, an deren Stelle er tritt. */
export const EINSCHNITT = { tief: 2.3, wand: 0.2 } as const;
/**
 * Dacheinschnitte im ersten Dachgeschoss (nur dort zulässig: Art. 24d Abs. 2 BZO), je Wohnung ohne Aussenraum einer am Wohnen, an der
 * Stelle einer Lukarne: Lukarnen und Einschnitte zusammen brauchen so nicht mehr von der Fassade als vorher. Zurück kommt die Fläche,
 * die sie kosten.
 */
export function einschnitteSetzen(gs: ZGeschoss[], dach: ZDach | null, wand: number, frei: number): number {
  if (!dach) return 0;
  let weg = 0;
  for (const g of gs) {
    if (g.kurz !== '1. DG') continue;
    g.wohnungen.forEach((_, w) => {
      const r = g.raeume.find(x => x.whg === w && x.art === 'wohnen');
      if (!r || frei - weg < 4) return;
      const lagen = g.fenster.filter(f => f.lukarne && f.whg === w && amRaum(f, r) || f.lukarne && f.whg === w && r.umriss.some((p, i) => abstandPunktStrecke(mitteVon(f), p, r.umriss[(i + 1) % r.umriss.length]) < 0.5)).map(f => { const k = g.kanten.map(x => ({ x, d: abstandPunktStrecke(mitteVon(f), x.a, x.b) })).sort((x, y) => x.d - y.d)[0]?.x; return { f, rang: k?.art === 'strasse' ? 1 : 0 }; }).sort((x, y) => x.rang - y.rang);
      for (const { f } of lagen) {
        const { m, d, n } = achse(f), l = dach.lukarnen.find(x => Math.hypot(mitteVon(x)[0] - m[0], mitteVon(x)[1] - m[1]) < 0.3);
        if (!l) continue;
        const halb = Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]) / 2, P = (t: number, v: number): Punkt => [m[0] + d[0] * t - n[0] * v, m[1] + d[1] * t - n[1] * v];
        // Der Raum reicht in die Lukarne hinein: geschnitten wird von der Fassade an; geprüft, dass dahinter Platz bleibt.
        if (![-halb, 0, halb].every(t => [EINSCHNITT.tief + EINSCHNITT.wand + 0.05, EINSCHNITT.tief + 1.6].every(v => drinnen(r.umriss, P(t, v))))) continue;
        const rest = ohne([[r.umriss]], [[[P(-halb - 0.05, -1), P(halb + 0.05, -1), P(halb + 0.05, EINSCHNITT.tief + EINSCHNITT.wand), P(-halb - 0.05, EINSCHNITT.tief + EINSCHNITT.wand)]]]).map(v => v[0]).sort((x, y) => mass(y) - mass(x));
        // Ein Dachfenster, das in den Einschnitt fiele, gibt es nicht mehr (Gegenprüfung vom 25. Dezember 2026: Q07, Q08).
        const drin = (x: ZFenster) => !!x.dach && [-0.5, 0, 0.5].some(y => [x.a, mitteVon(x), x.b].some(q => { const e = achse(x), z: Punkt = [q[0] - m[0] - e.n[0] * y, q[1] - m[1] - e.n[1] * y], t = z[0] * d[0] + z[1] * d[1], v = -z[0] * n[0] - z[1] * n[1]; return Math.abs(t) < halb + 0.1 && v < EINSCHNITT.tief + EINSCHNITT.wand && v > -1; }));
        const glas = g.fenster.filter(x => x !== f && !drin(x) && x.whg === w && amRaum(x, r)).reduce((s, x) => s + x.m2, 0), b = halb - 0.15, hoch = 2.1;
        if (!rest.length || mass(rest[0]) < WOHNEN_BLEIBT || rest.slice(1).some(x => mass(x) > 0.3) || glas + 2 * b * hoch < mass(rest[0]) / 10 || !bleibtGanz(g, r, rest[0])) continue;
        g.fenster = g.fenster.filter(x => !drin(x));
        weg += kleiner(g, r, rest[0]);
        dach.lukarnen = dach.lukarnen.filter(x => x !== l);
        (dach.einschnitte ??= []).push({ a: P(-halb, 0), b: P(halb, 0), tief: EINSCHNITT.tief, boden: g.geschoss.von });
        (g.nischen ??= []).push({ art: 'einschnitt', umriss: [P(-halb, wand), P(halb, wand), P(halb, EINSCHNITT.tief), P(-halb, EINSCHNITT.tief)], whg: w, m2: 2 * halb * (EINSCHNITT.tief - wand), a: P(-halb, 0), b: P(halb, 0), tief: EINSCHNITT.tief });
        Object.assign(f, { a: P(-b, EINSCHNITT.tief), b: P(b, EINSCHNITT.tief), z0: g.geschoss.von + 0.05, z1: g.geschoss.von + 0.05 + hoch, m2: 2 * b * hoch, innen: true } satisfies Partial<ZFenster>); delete f.lukarne;
        break;
      }
    });
  }
  return weg;
}
