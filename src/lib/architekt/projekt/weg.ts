/**
 * Wie ein Fussweg oder eine Zufahrt durch das Gelände geht: Höhe um Höhe entlang der ganzen Strecke, nicht nur aus der Höhe an
 * beiden Enden (Abnahme 25. Dezember: an der Dietlikerstrasse 50 führte die Zufahrt mit bis über 60 % durch eine Senke, in
 * Winterthur ein gerader Weg 8.5 m hoch auf 20 m, beides ohne Hinweis).
 *
 *   Fussweg    höchstens 6 % (WHA Kap. 1). Das Gelände wird dafür bis 1.00 m abgegraben und bis 1.50 m aufgeschüttet (Annahme
 *              wie am Haus: gelaende-neu.ts, HANG), auf den ersten 4 m vor der Haustür bis 2.50 und 2.00 m, mit Mauern (Annahme;
 *              Zugänge sind von der Grenze der Abgrabung ausgenommen, BZO Maur Art. 36 Abs. 1). Geht es so nicht auf, eine Treppe: Stufen 16 / 32 cm, nach 15 Stufen ein
 *              Podest von 1.20 m (Annahme; Schrittmass 2s + a = 64 cm, bfu 2.007), dort, wo am wenigsten gegraben wird.
 *   Zufahrt    höchstens 15 % (VSS 40 291 Ziff. 20.5), bis 1.00 m abgegraben oder aufgeschüttet (Annahme). Geht es so nicht
 *              auf, ist sie nicht befahrbar, und die Plätze dahinter zählen nicht.
 *
 * Eine Linie ist überall höchstens so steil wie verlangt, wenn sie zwischen zwei Hüllkurven dieser Neigung liegt: von jeder
 * Stelle aus, an der sie gebunden ist, steigt und fällt sie höchstens so stark.
 */
import type { Punkt } from '@/lib/architekt/geometrie';
import type { Wegstueck } from '@/lib/architekt/typen';

export const WEG = { neigung: 0.06, ab: 1.0, auf: 1.5, nah: { bis: 4, ab: 2.5, auf: 2 }, stufe: 0.16, auftritt: 0.32, jePodest: 15, podest: 1.2 } as const;
export const ZUFAHRT = { neigung: 0.15, ab: 1.0, auf: 1.0 } as const;
const SCHRITT = 0.5;

export interface Aussentreppe { /** Meter vom Anfang der Strecke. */ von: number; bis: number; stufen: number; hoehe: number; a: Punkt; b: Punkt }
export interface Wegprofil {
  /** Punkte der Strecke mit der Höhe des Belags und des gewachsenen Geländes, m ü. M. */
  punkte: { s: number; p: Punkt; z: number; boden: number }[];
  /** Steilstes Stück des Belags ohne Treppe und des Geländes über 2 m, Anteil. */
  neigung: number;
  gelaende: number;
  abgraben: number;
  aufschuetten: number;
  /** Treppen von der Haustür zur Strasse; leer: stufenlos. */
  treppen: Aussentreppe[];
}

/** Die Strecke in Schritten von höchstens 0.50 m, mit ihrer Länge bis dorthin. */
function strecke(zug: Punkt[]): { s: number; p: Punkt }[] {
  const aus: { s: number; p: Punkt }[] = [{ s: 0, p: zug[0] }];
  let s0 = 0;
  for (let i = 1; i < zug.length; i++) {
    const a = zug[i - 1], b = zug[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(l / SCHRITT));
    if (l < 1e-6) continue;
    for (let k = 1; k <= n; k++) aus.push({ s: s0 + (l * k) / n, p: [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n] });
    s0 += l;
  }
  return aus;
}
/** Hüllkurve: `hoch` die höchste Linie mit Neigung `m` unter allen Werten, sonst die tiefste über allen. */
function huelle(s: number[], z: number[], m: number, hoch: boolean): number[] {
  const f = hoch ? Math.min : Math.max, v = hoch ? 1 : -1, aus = [...z];
  for (let i = 1; i < s.length; i++) aus[i] = f(aus[i], aus[i - 1] + v * m * (s[i] - s[i - 1]));
  for (let i = s.length - 2; i >= 0; i--) aus[i] = f(aus[i], aus[i + 1] + v * m * (s[i + 1] - s[i]));
  return aus;
}
interface Mass { neigung: number; ab: number; auf: number; nah?: { bis: number; ab: number; auf: number }; /** Höhe, die hier schon feststeht: die Zufahrt läuft auf dem Belag des Fusswegs, den sie mitbenutzt (höchstens 0.10 m daneben). */ fest?: (p: Punkt) => number | null }
/** Eine Linie mit höchstens `m` Neigung vom ersten zum letzten Wert, zwischen `lo` und `hi`, so nah am Gelände wie möglich; null, wenn es keine gibt. */
function linie(s: number[], boden: number[], za: number, zb: number, mass: Mass, fest: boolean[] = []): number[] | null {
  const { neigung: m, nah } = mass, ab = (i: number) => (fest[i] ? 0.1 : nah && s[i] <= nah.bis ? nah.ab : mass.ab), auf = (i: number) => (fest[i] ? 0.1 : nah && s[i] <= nah.bis ? nah.auf : mass.auf);
  const n = s.length - 1, lo = boden.map((b, i) => (i === 0 ? za : i === n ? zb : b - ab(i))), hi = boden.map((b, i) => (i === 0 ? za : i === n ? zb : b + auf(i)));
  const u = huelle(s, lo, m, false), o = huelle(s, hi, m, true);
  if (u.some((x, i) => x > o[i] + 1e-6)) return null;
  // Die Mitte der beiden Hüllen des Geländes ist selbst nirgends steiler als `m`; begrenzt durch die zwei Grenzen bleibt sie es.
  const x = huelle(s, boden, m, true), y = huelle(s, boden, m, false);
  return s.map((_, i) => Math.min(o[i], Math.max(u[i], (x[i] + y[i]) / 2)));
}

/**
 * Das Profil einer Strecke von `za` am Anfang bis auf das Gelände am Ende. `boden`: gewachsenes Gelände, m ü. M. Ohne `treppe` null, wo
 * die Neigung nicht zu halten ist; mit ihr null erst, wenn auch die Treppe keinen Platz hat.
 */
export function wegprofil(zug: Punkt[], boden: (p: Punkt) => number, za: number, zb: number, mass: Mass, treppe: boolean, zweite = false): Wegprofil | null {
  const pk = strecke(zug), s = pk.map(x => x.s), L = s[s.length - 1], b = pk.map(x => boden(x.p));
  if (pk.length < 2 || L < 0.5) return null;
  const gelaende = Math.max(0, ...s.map((x, i) => { let k = i; while (k < s.length - 1 && s[k] - x < 2) k++; return s[k] - x >= 1 ? Math.abs(b[k] - b[i]) / (s[k] - x) : 0; }));
  const fertig = (z: number[], t: Aussentreppe[]): Wegprofil => ({
    punkte: pk.map((x, i) => ({ s: x.s, p: x.p, z: z[i], boden: b[i] })), gelaende, treppen: t,
    neigung: Math.max(0, ...z.slice(1).map((q, i) => (t.some(x => s[i + 1] > x.von + 1e-6 && s[i] < x.bis - 1e-6) ? 0 : Math.abs(q - z[i]) / (s[i + 1] - s[i])))),
    abgraben: Math.max(0, ...z.map((q, i) => b[i] - q)), aufschuetten: Math.max(0, ...z.map((q, i) => q - b[i])),
  });
  const da = mass.fest && pk.map(x => mass.fest!(x.p)), eben = linie(s, da ? b.map((q, i) => da[i] ?? q) : b, za, zb, mass, da?.map(q => q != null));
  if (eben) return fertig(eben, []);
  if (!treppe) return null;
  // Eine Treppe mit n Stufen ab der Stelle i: davor und danach je eine Linie, dazwischen steigt es gleichmässig.
  const v = Math.sign(zb - za) || 1;
  // Welche Höhen jede Stelle von der Haustür und von der Strasse her erreicht: nur wo sich beide mit der Treppe dazwischen treffen,
  // lohnt die ganze Rechnung (Bülach, 157 m Weg: ohne das über zehn Minuten).
  const spanne = (vor: boolean) => {
    const aus: [number, number][] = new Array(s.length), N = s.length;
    for (let j = 0; j < N; j++) {
      const i = vor ? j : N - 1 - j, nah = mass.nah && s[i] <= mass.nah.bis, lo = b[i] - (nah ? mass.nah!.ab : mass.ab) - 0.06, hi = b[i] + (nah ? mass.nah!.auf : mass.auf) + 0.06;
      if (!j) { aus[i] = vor ? [za, za] : [zb, zb]; continue; }
      const q = aus[vor ? i - 1 : i + 1], d = mass.neigung * Math.abs(s[i] - s[vor ? i - 1 : i + 1]) + 1e-4;
      aus[i] = q[0] > q[1] ? q : [Math.max(lo, q[0] - d), Math.min(hi, q[1] + d)];
    }
    return aus;
  };
  const her = spanne(true), hin = spanne(false);
  for (let n = 2; n <= 90; n++) {
    const h = n * WEG.stufe * v, l = (n - 1) * WEG.auftritt + Math.floor((n - 1) / WEG.jePodest) * WEG.podest;
    if (l > L) break;
    let best: { z: number[]; t: Aussentreppe; g: number } | null = null;
    for (let i = 0, k = 0; i < s.length; i++) {
      while (k < s.length && s[k] < s[i] + l - 1e-6) k++;
      if (k >= s.length) break;
      if (her[i][0] > her[i][1] || hin[k][0] > hin[k][1] || her[i][0] + h > hin[k][1] + 0.01 || her[i][1] + h < hin[k][0] - 0.01) continue;
      // Der Rest der Strecke, als läge er gleich hoch hinter der Treppe an.
      const idx = [...Array.from({ length: i + 1 }, (_, q) => q), ...Array.from({ length: s.length - k }, (_, q) => k + q)], ls = s[k] - s[i];
      const s2 = idx.map((q, j) => (j <= i ? s[q] : s[q] - ls + 1e-3)), b2 = idx.map((q, j) => (j <= i ? b[q] : b[q] - h));
      const z2 = linie(s2, b2, za, zb - h, mass);
      if (!z2) continue;
      const z = s.map((x, q) => (q <= i ? z2[q] : q >= k ? z2[i + 1 + q - k] + h : z2[i] + (h * (x - s[i])) / ls));
      // Auch auf der Treppe wird nicht tiefer gegraben und nicht höher geschüttet.
      if (z.some((q, j) => j > 0 && j < s.length - 1 && (b[j] - q > (mass.nah && s[j] <= mass.nah.bis ? mass.nah.ab : mass.ab) + 0.05 || q - b[j] > (mass.nah && s[j] <= mass.nah.bis ? mass.nah.auf : mass.auf) + 0.05))) continue;
      const g = z.reduce((t, q, j) => t + Math.abs(q - b[j]), 0);
      if (!best || g < best.g - 1e-9) best = { z, g, t: { von: s[i], bis: s[k], stufen: n, hoehe: Math.abs(h), a: pk[i].p, b: pk[k].p } };
    }
    if (best) return fertig(best.z, [best.t]);
  }
  // Hinter der Haustür fällt es, und danach steigt es (oder umgekehrt): zuerst eine Treppe gleich vor dem Vorplatz, dann der Rest.
  if (zweite) return null;
  const v1 = Math.sign(b[Math.min(b.length - 1, 6)] - za);
  for (let n = 2; n <= 24 && v1; n++) {
    const h = n * WEG.stufe * v1, l = (n - 1) * WEG.auftritt + Math.floor((n - 1) / WEG.jePodest) * WEG.podest, k = s.findIndex(x => x >= l - 1e-6);
    if (k < 1 || k > s.length - 4) break;
    const rest = wegprofil(pk.slice(k).map(x => x.p), boden, za + h, zb, mass, true, true);
    if (!rest) continue;
    // Der Rest rechnet seine Meter von sich aus.
    const vor = pk.slice(0, k).map((x, i) => ({ s: x.s, p: x.p, z: za + (h * x.s) / s[k], boden: b[i] })), nach = rest.punkte.map(x => ({ ...x, s: x.s + s[k] }));
    const alle = [...vor, ...nach], t1: Aussentreppe = { von: 0, bis: s[k], stufen: n, hoehe: Math.abs(h), a: pk[0].p, b: pk[k].p };
    return { punkte: alle, gelaende, neigung: rest.neigung, treppen: [t1, ...rest.treppen.map(t => ({ ...t, von: t.von + s[k], bis: t.bis + s[k] }))], abgraben: Math.max(rest.abgraben, ...vor.map(x => x.boden - x.z)), aufschuetten: Math.max(rest.aufschuetten, ...vor.map(x => x.z - x.boden)) };
  }
  return null;
}

/** Das neue Gelände unter der Strecke, `breite` breit: Stücke von höchstens 1 m auf der Höhe des Belags, seitlich geböscht (ort.ts). */
export function wegGelaende(w: Wegprofil, breite: number): Wegstueck[] {
  return w.punkte.slice(1).flatMap((q, i): Wegstueck[] => {
    const p = w.punkte[i], l = Math.hypot(q.p[0] - p.p[0], q.p[1] - p.p[1]);
    if (l < 1e-6) return [];
    return [{ mitte: [(p.p[0] + q.p[0]) / 2, (p.p[1] + q.p[1]) / 2], laenge: l + 0.02, tiefe: breite, richtung: Math.atan2(q.p[1] - p.p[1], q.p[0] - p.p[0]), za: p.z, zb: q.z }];
  });
}
