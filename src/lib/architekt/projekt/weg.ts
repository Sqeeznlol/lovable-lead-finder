/**
 * Wie ein Fussweg oder eine Zufahrt durch das Gelände geht: Höhe um Höhe entlang der ganzen Strecke, nicht nur aus der Höhe an
 * beiden Enden (Abnahme 25. Dezember: an der Dietlikerstrasse 50 führte die Zufahrt mit bis über 60 % durch eine Senke, in
 * Winterthur ein gerader Weg 8.5 m hoch auf 20 m, beides ohne Hinweis).
 *
 *   Fussweg    höchstens 6 % (WHA Kap. 1). Das Gelände wird dafür bis 1.00 m abgegraben und bis 1.50 m aufgeschüttet, auch vor der
 *              Haustür (Annahme wie am Haus: gelaende-neu.ts, HANG); aufgeschüttet gemessen über die ganze Breite, am talseitigen Rand
 *              liegt das Gelände am tiefsten (sechste Abnahme: 1.81 m am Rand bei 1.50 m auf der Achse). Geht es so nicht auf, so wenige Stufen wie möglich, in einer
 *              oder mehreren Treppen: 16 / 30 cm, nach 15 Stufen ein Podest von 1.20 m (Annahme; Schrittmass 2s + a = 62 cm,
 *              bfu 2.007). `WEG_NOT`: vor der Haustür bis 2.50 und 2.00 m; so wird ein Weg nur noch gezeichnet, wo es anders
 *              keinen gibt, mit einem harten Befund: empfohlen wird die Variante nicht.
 *   Zufahrt    höchstens 15 % (VSS 40 291 Ziff. 20.5), auf den ersten 5 m ab der Strassengrenze 8 % (Verkehrserschliessungsverordnung
 *              ZH, Anhang 2, Typ A), bis 1.00 m abgegraben und 1.50 m aufgeschüttet (Annahme). Geht es so nicht
 *              auf, ist sie nicht befahrbar, und die Plätze dahinter zählen nicht.
 *
 * Eine Linie ist überall höchstens so steil wie verlangt, wenn sie zwischen zwei Hüllkurven dieser Neigung liegt: von jeder
 * Stelle aus, an der sie gebunden ist, steigt und fällt sie höchstens so stark.
 */
import type { Punkt } from '@/lib/architekt/geometrie';
import type { Wegstueck } from '@/lib/architekt/typen';

export const WEG = { neigung: 0.06, ab: 1.0, auf: 1.5, stufe: 0.162, auftritt: 0.3, jePodest: 15, podest: 1.2 } as const;
export const WEG_NOT = { ...WEG, nah: { bis: 4, ab: 2.5, auf: 2 } } as const;
export const ZUFAHRT = { neigung: 0.15, ab: 1.0, auf: 1.5, einfahrt: { bis: 5, neigung: 0.08 } } as const;
const SCHRITT = 0.5;

export interface Aussentreppe { /** Meter vom Anfang der Strecke. */ von: number; bis: number; stufen: number; hoehe: number; a: Punkt; b: Punkt }
export interface Wegprofil {
  /** Punkte der Strecke mit der Höhe des Belags und des gewachsenen Geländes, m ü. M. */
  punkte: { s: number; p: Punkt; z: number; boden: number; /** Das tiefste gewachsene Gelände über die Breite des Wegs, wo es tiefer als auf der Achse liegt. */ tief?: number }[];
  /** Steilstes Stück des Belags ohne Treppe und des Geländes über 2 m, Anteil. */
  neigung: number;
  gelaende: number;
  abgraben: number;
  aufschuetten: number;
  /** Treppen von der Haustür zur Strasse; leer: stufenlos. */
  treppen: Aussentreppe[];
  /** Stufen um eine Ecke, weil für ein Podest dort kein Platz ist. */
  wendel?: true;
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
/** Das tiefste gewachsene Gelände quer zum Weg an jedem Punkt: auf der Achse und an beiden Rändern, an einer Ecke zu beiden Richtungen. */
function tiefstes(pk: { p: Punkt }[], boden: (p: Punkt) => number, breite: number): number[] {
  return pk.map(({ p }, i) => Math.min(boden(p), ...(breite ? [pk[i - 1], pk[i + 1]] : []).flatMap(q => {
    const l = q ? Math.hypot(q.p[0] - p[0], q.p[1] - p[1]) : 0;
    return l < 1e-6 ? [] : [1, -1].map(v => boden([p[0] - (v * (q.p[1] - p[1]) * breite) / 2 / l, p[1] + (v * (q.p[0] - p[0]) * breite) / 2 / l]));
  })));
}
/** Hüllkurve: `hoch` die höchste Linie mit Neigung `m` (je Stelle `s`) unter allen Werten, sonst die tiefste über allen. */
function huelle(s: number[], z: number[], neigung: (s: number) => number, hoch: boolean): number[] {
  const f = hoch ? Math.min : Math.max, v = hoch ? 1 : -1, aus = [...z];
  for (let i = 1; i < s.length; i++) aus[i] = f(aus[i], aus[i - 1] + v * neigung(s[i - 1]) * (s[i] - s[i - 1]));
  for (let i = s.length - 2; i >= 0; i--) aus[i] = f(aus[i], aus[i + 1] + v * neigung(s[i]) * (s[i + 1] - s[i]));
  return aus;
}
interface Mass { neigung: number; ab: number; auf: number; /** Flacher auf den ersten Metern (an der Strasse). */ einfahrt?: { bis: number; neigung: number }; nah?: { bis: number; ab: number; auf: number }; /** Höhe, die hier schon feststeht: die Zufahrt läuft auf dem Belag des Fusswegs, den sie mitbenutzt (höchstens 0.10 m daneben). */ fest?: (p: Punkt) => number | null; /** Höhe, die hier gut wäre: dort lag ein Fussweg, der in die Zufahrt münden soll. */ wunsch?: (p: Punkt) => number | null; /** Tiefer darf der Belag hier nicht liegen: neben einem Keller, der sonst zu weit aus dem Boden stünde. */ mindestens?: (p: Punkt) => number }
/** Eine Linie mit höchstens `m` Neigung vom ersten zum letzten Wert, zwischen `lo` und `hi`, so nah am Gelände wie möglich; null, wenn es keine gibt. */
function linie(s: number[], boden: number[], za: number, zb: number, mass: Mass, fest: boolean[] = [], nahe = boden, tief = boden, /** So weit vom Anfang bleibt sie auf `za`: auf dem Vorplatz. */ eben = 0, /** Untergrenze je Stelle (`Mass.mindestens`). */ unten?: number[]): number[] | null {
  const { nah, einfahrt } = mass, m = (x: number) => (einfahrt && x < einfahrt.bis - 1e-6 ? einfahrt.neigung : mass.neigung), ab = (i: number) => (fest[i] ? 0.1 : nah && s[i] <= nah.bis ? nah.ab : mass.ab), auf = (i: number) => (fest[i] ? 0.1 : nah && s[i] <= nah.bis ? nah.auf : mass.auf);
  const n = s.length - 1, vorn = (i: number) => i === 0 || (i < n && s[i] < eben - 1e-6);
  if (boden.some((b, i) => i > 0 && vorn(i) && (b - za > ab(i) + 0.01 || za - Math.min(b, tief[i]) > auf(i) + 0.01))) return null;
  const lo = boden.map((b, i) => (vorn(i) ? za : i === n ? zb : Math.max(b - ab(i), unten?.[i] ?? -Infinity))), hi = boden.map((b, i) => (vorn(i) ? za : i === n ? zb : Math.min(b, tief[i]) + auf(i)));
  const u = huelle(s, lo, m, false), o = huelle(s, hi, m, true);
  if (u.some((x, i) => x > o[i] + 1e-6)) return null;
  // Die Mitte der beiden Hüllen des Geländes ist selbst nirgends steiler als `m`; begrenzt durch die zwei Grenzen bleibt sie es.
  const x = huelle(s, nahe, m, true), y = huelle(s, nahe, m, false);
  return s.map((_, i) => Math.min(o[i], Math.max(u[i], (x[i] + y[i]) / 2)));
}

/**
 * Das Profil einer Strecke von `za` am Anfang bis auf das Gelände am Ende. `boden`: gewachsenes Gelände, m ü. M. Ohne `treppe` null, wo
 * die Neigung nicht zu halten ist; mit ihr null erst, wenn auch die Treppe keinen Platz hat. `breite`: aufgeschüttet wird über die ganze
 * Breite höchstens so viel, wie `mass` sagt; ohne sie gilt die Achse. `eben`: so weit deckt der Weg noch den Vorplatz und bleibt auf seiner Höhe
 * (siebte Abnahme: die ersten Stufen begannen unter dem Vorplatz, an seinem Rand stand quer im Lauf ein Absatz bis 0.32 m und darauf eine Stützmauer).
 * Geht es so nicht auf, steigt er dort schon mit höchstens 6 %, das sind neben dem Vorplatz einige Zentimeter; Stufen beginnen nie auf ihm.
 */
export function wegprofil(zug: Punkt[], boden: (p: Punkt) => number, za: number, zb: number, mass: Mass, treppe: boolean, breite = 0, eben = 0): Wegprofil | null {
  const pk = strecke(zug), s = pk.map(x => x.s), L = s[s.length - 1], b = pk.map(x => boden(x.p)), t0 = tiefstes(pk, boden, breite);
  if (pk.length < 2 || L < 0.5) return null;
  const gelaende = Math.max(0, ...s.map((x, i) => { let k = i; while (k < s.length - 1 && s[k] - x < 2) k++; return s[k] - x >= 1 ? Math.abs(b[k] - b[i]) / (s[k] - x) : 0; }));
  const fertig = (z: number[], t: Aussentreppe[], pk0 = pk): Wegprofil => {
    const bz = pk0 === pk ? b : pk0.map(x => boden(x.p)), tz = pk0 === pk ? t0 : tiefstes(pk0, boden, breite);
    return {
      punkte: pk0.map((x, i) => ({ s: x.s, p: x.p, z: z[i], boden: bz[i], ...(tz[i] < bz[i] - 1e-6 ? { tief: tz[i] } : {}) })), gelaende, treppen: t,
      neigung: Math.max(0, ...z.slice(1).map((q, i) => (t.some(x => pk0[i + 1].s > x.von + 1e-6 && pk0[i].s < x.bis - 1e-6) ? 0 : Math.abs(q - z[i]) / (pk0[i + 1].s - pk0[i].s)))),
      abgraben: Math.max(0, ...z.map((q, i) => bz[i] - q)), aufschuetten: Math.max(0, ...z.map((q, i) => q - tz[i])),
    };
  };
  const unten = mass.mindestens && pk.map(x => mass.mindestens!(x.p)), da = mass.fest && pk.map(x => mass.fest!(x.p)), nach = (m: Mass) => { const mit = (e: number) => linie(s, da ? b.map((q, i) => da[i] ?? q) : b, za, zb, m, da?.map(q => q != null), m.wunsch && pk.map((x, i) => m.wunsch!(x.p) ?? b[i]), breite && da ? t0.map((q, i) => da[i] ?? q) : t0, e, unten); return mit(eben) ?? (eben ? mit(0) : null); };
  // Soll ein Fussweg in die Zufahrt münden, ist sie, wo es geht, so flach wie er: sonst wäre er auf ihr nicht mehr stufenlos (Lachen: 8 % am Strassenrand).
  const flach = (mass.wunsch && mass.neigung > WEG.neigung && nach({ ...mass, neigung: WEG.neigung, einfahrt: undefined })) || nach(mass);
  if (flach) return fertig(flach, []);
  if (!treppe) return null;
  // Keine Stufe um eine Ecke: dort liegt ein Podest, so lang wie der Weg innen eng ist. Geht es nur mit gewendelten Stufen auf, diese.
  const ecken = eckpodeste(zug, breite), lauf = (e: typeof ecken) => treppenlauf(zug, boden, za, zb, mass, breite, eben, e) ?? (eben ? treppenlauf(zug, boden, za, zb, mass, breite, eben, e, true) : null), gerade = lauf(ecken), t = gerade ?? (ecken.length ? lauf([]) : null);
  return t && { ...fertig(t.z, t.treppen, t.pk), ...(gerade ? {} : { wendel: true as const }) };
}

/** Wo ein Weg um eine Ecke biegt, von bis: dort überdecken sich innen seine Stücke. */
function eckpodeste(zug: Punkt[], breite: number): [number, number][] {
  let s = 0;
  return zug.slice(1, -1).flatMap((p, i): [number, number][] => {
    const a = zug[i], b = zug[i + 2], w = Math.abs(Math.atan2((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0]), (p[0] - a[0]) * (b[0] - p[0]) + (p[1] - a[1]) * (b[1] - p[1])));
    s += Math.hypot(p[0] - a[0], p[1] - a[1]);
    const h = (breite / 2) * Math.tan(Math.min(w, 2.4) / 2);
    return h > 0.1 ? [[s - h, s + h]] : [];
  });
}
/** Höhenraster der Suche, Stufen darin und Länge eines Schritts: 1.8 cm auf 30 cm sind genau 6 %, neun davon eine Stufe. */
const RASTER = { hoehe: 0.018, stufe: 9, schritt: 0.3, podest: 4 };
/**
 * Wo 6 % nicht reichen: der Weg mit den wenigsten Stufen, der überall innerhalb der erlaubten Erdarbeit bleibt. Gerechnet Schritt
 * um Schritt über alle Höhen (dynamische Optimierung): so folgen mehrere Läufe einem Hang, der einmal steiler und einmal flacher
 * ist (Abnahme 25. Dezember, Horgen: mit einer einzigen Treppe ging auf 40 m nichts auf, und der Weg stand glatt da). Ein Lauf hat zwei bis 15
 * Stufen, danach folgt ein ebenes Podest von vier Schritten.
 */
function treppenlauf(zug: Punkt[], boden: (p: Punkt) => number, za: number, zb: number, mass: Mass, breite: number, eben = 0, podeste: [number, number][] = [], /** Auf dem Vorplatz mit Neigung, ohne Stufen. */ schraeg = false): { z: number[]; treppen: Aussentreppe[]; pk: { s: number; p: Punkt }[] } | null {
  const pk = gleichmaessig(zug), N = pk.length, { hoehe: U, stufe: S, podest: P } = RASTER, J = WEG.jePodest;
  const b = pk.map(x => boden(x.p)), t0 = tiefstes(pk, boden, breite), ab = (i: number) => (mass.nah && pk[i].s <= mass.nah.bis ? mass.nah.ab : mass.ab), auf = (i: number) => (mass.nah && pk[i].s <= mass.nah.bis ? mass.nah.auf : mass.auf);
  if (b[0] - za > ab(0) + 0.01 || za - t0[0] > auf(0) + 0.01) return null;
  const unten = mass.mindestens && pk.map(x => mass.mindestens!(x.p));
  // Steiler als eine Treppe geht nichts: das ist schnell geprüft und spart die Suche.
  if (!linie(pk.map(x => x.s), b, za, zb, { ...mass, neigung: (S * U) / RASTER.schritt }, undefined, undefined, t0, schraeg ? 0 : eben, unten)) return null;
  // Je Schritt ein Fenster von Höhen; 0: gehen, 1 bis P-1: auf dem Podest, dann Lauf hinauf und Lauf hinunter mit der Zahl seiner Stufen.
  const lo = b.map((q, i) => Math.ceil((Math.max(q - ab(i), i && i < N - 1 ? unten?.[i] ?? -Infinity : -Infinity) - za) / U - 1e-6)), W = Math.max(1, ...b.map((_, i) => Math.floor((t0[i] + auf(i) - za) / U + 1e-6) - lo[i] + 1)), M = P + 2 * J, ende = Math.round((zb - za) / U);
  const breit = b.map((_, i) => Math.floor((t0[i] + auf(i) - za) / U + 1e-6) - lo[i] + 1), kosten = new Float32Array(N * W * M).fill(Infinity), woher = new Int32Array(N * W * M).fill(-1);
  const platz = (i: number, l: number, m: number) => (i * W + l) * M + m;
  if (-lo[0] < 0 || -lo[0] >= breit[0]) return null;
  kosten[platz(0, -lo[0], 0)] = 0;
  // Welche Höhen überhaupt erreicht sind: die meisten bleiben leer.
  const erreicht = new Uint8Array(N * W); erreicht[-lo[0]] = 1;
  for (let i = 0; i + 1 < N; i++) {
    const um = lo[i] - lo[i + 1], nb = breit[i + 1], vorplatz = pk[i].s < eben - 1e-6, stufe = !podeste.some(([x, y]) => pk[i + 1].s > x + 0.02 && pk[i].s < y - 0.02);
    for (let l = 0; l < breit[i]; l++) if (erreicht[i * W + l]) for (let m = 0; m < M; m++) {
      const von = platz(i, l, m), k = kosten[von];
      if (k === Infinity) continue;
      const hin = (d: number, neu: number, preis: number) => {
        const l2 = l + um + d;
        if (l2 < 0 || l2 >= nb) return;
        const q = platz(i + 1, l2, neu), w = k + preis + 0.002 * Math.abs((l2 + lo[i + 1]) * U + za - b[i + 1]);
        if (w < kosten[q]) { kosten[q] = w; woher[q] = von; erreicht[(i + 1) * W + l2] = 1; }
      };
      if (m === 0) { hin(0, 0, 0); if (vorplatz && !schraeg) continue; hin(1, 0, 1e-4); hin(-1, 0, 1e-4); if (stufe && !vorplatz) { hin(S, P, 3); hin(-S, P + J, 3); } continue; }
      if (m < P) { hin(0, (m + 1) % P, 0); continue; }
      const runter = m >= P + J, c = m - P - (runter ? J : 0) + 1;
      if (c < J && stufe) hin(runter ? -S : S, m + 1, 1);
      if (c > 1) hin(0, 1, 0);
    }
  }
  let ziel = -1;
  for (const d of [0, 1, -1]) { const l = ende + d - lo[N - 1]; if (l >= 0 && l < breit[N - 1]) for (let m = 0; m < M; m++) if ((m < P || (m - P) % J > 0) && kosten[platz(N - 1, l, m)] < (ziel < 0 ? Infinity : kosten[ziel])) ziel = platz(N - 1, l, m); }
  if (ziel < 0) return null;
  const z = new Array<number>(N), art = new Array<number>(N);
  for (let i = N - 1, q = ziel; i >= 0; q = woher[q], i--) { art[i] = q % M; z[i] = za + (Math.floor(q / M) - i * W + lo[i]) * U; }
  // Den Rest von höchstens 1 cm trägt der erste Lauf, damit der Weg genau auf der Strasse endet.
  const laeufe: { i: number; e: number }[] = [];
  for (let i = 1; i < N; i++) if (art[i] >= P) { let e = i; while (e + 1 < N && art[e + 1] >= P && (art[e + 1] - P) % J > 0) e++; laeufe.push({ i: i - 1, e }); i = e; }
  if (!laeufe.length) return null;
  const rest = zb - z[N - 1], f = laeufe[0];
  for (let i = f.i + 1; i < N; i++) z[i] += rest * Math.min(1, (i - f.i) / (f.e - f.i));
  // Zwischen den Läufen so nah am Gelände, wie 6 % es zulassen, statt in Schritten von 1.8 cm; das Podest bleibt eben.
  const enden = [0, ...laeufe.flatMap(q => [q.i, Math.min(N - 1, q.e + P)]), N - 1];
  for (let k = 0; k < enden.length; k += 2) {
    const [x, y] = [enden[k], enden[k + 1]];
    if (y - x < 2) continue;
    const g = linie(pk.slice(x, y + 1).map(q => q.s), b.slice(x, y + 1), z[x], z[y], { neigung: mass.neigung, ab: mass.ab, auf: mass.auf }, undefined, undefined, t0.slice(x, y + 1), k || schraeg ? 0 : eben, unten?.slice(x, y + 1));
    if (g) g.forEach((q, i) => { z[x + i] = q; });
  }
  // Läufe, dazwischen nur ihr Podest: eine Treppe.
  const treppen: (Aussentreppe & { rauf: boolean })[] = [];
  for (const { i, e } of laeufe) {
    const rauf = z[e] > z[i], v = treppen[treppen.length - 1], n = e - i, hoehe = Math.abs(z[e] - z[i]);
    if (v && v.rauf === rauf && pk[i].s - v.bis < (P + 1.5) * RASTER.schritt) { v.bis = pk[e].s; v.stufen += n; v.hoehe += hoehe; v.b = pk[e].p; }
    else treppen.push({ von: pk[i].s, bis: pk[e].s, stufen: n, hoehe, a: pk[i].p, b: pk[e].p, rauf });
  }
  return { z, treppen: treppen.map(({ rauf: _, ...t }) => t), pk };
}
/** Die Strecke in gleichen Schritten von 30 cm oder etwas mehr. */
function gleichmaessig(zug: Punkt[]): { s: number; p: Punkt }[] {
  const lg = zug.slice(1).map((q, i) => Math.hypot(q[0] - zug[i][0], q[1] - zug[i][1])), L = lg.reduce((a, x) => a + x, 0), n = Math.max(1, Math.floor(L / RASTER.schritt + 1e-9));
  let k = 0, vor = 0;
  return Array.from({ length: n + 1 }, (_, i) => {
    const s = (L * i) / n;
    while (k < lg.length - 1 && s > vor + lg[k] + 1e-9) vor += lg[k++];
    const f = lg[k] ? Math.min(1, (s - vor) / lg[k]) : 0;
    return { s, p: [zug[k][0] + (zug[k + 1][0] - zug[k][0]) * f, zug[k][1] + (zug[k + 1][1] - zug[k][1]) * f] as Punkt };
  });
}

/**
 * Die Aussentreppen eines Wegs, wie Lageplan und Planset sie zeichnen: Stufen quer zum Weg in seiner Breite, die Mitte für die Schrift und die Zahl der Stufen (achte Abnahme: das Planset malte in
 * Winterthur trotz 44 Stufen einen glatten Belag).
 */
export const aussentreppen = (e: { profil: Wegprofil | null; breite: number }): { striche: [Punkt, Punkt][]; mitte: Punkt; stufen: number }[] => (e.profil?.treppen ?? []).map(t => {
  const pk = e.profil!.punkte.filter(q => q.s >= t.von - 1e-6 && q.s <= t.bis + 1e-6), h = e.breite / 2;
  const striche = pk.map((q, i): [Punkt, Punkt] => { const r = pk[Math.min(pk.length - 1, i + 1)], o = pk[Math.max(0, i - 1)], l = Math.hypot(r.p[0] - o.p[0], r.p[1] - o.p[1]) || 1, n: Punkt = [(-(r.p[1] - o.p[1]) / l) * h, ((r.p[0] - o.p[0]) / l) * h]; return [[q.p[0] + n[0], q.p[1] + n[1]], [q.p[0] - n[0], q.p[1] - n[1]]]; });
  return { striche, mitte: (pk[Math.floor(pk.length / 2)] ?? { p: t.a }).p, stufen: t.stufen };
});
/** Höhe eines Stücks Belag an einem Punkt darauf, m ü. M. */
export const stueckHoehe = (w: Wegstueck, p: Punkt): number => w.za + (w.zb - w.za) * Math.min(1, Math.max(0, 0.5 + ((p[0] - w.mitte[0]) * Math.cos(w.richtung) + (p[1] - w.mitte[1]) * Math.sin(w.richtung)) / w.laenge));
/** Ein Parkfeld läuft mit der Strasse, an der es liegt, höchstens so steil: längs, und quer zum Auto (Annahmen). */
export const LAENGSFELD_NEIGUNG = 0.1, QUERFELD_NEIGUNG = 0.05;
/** Das neue Gelände unter der Strecke, `breite` breit: Stücke von höchstens 1 m auf der Höhe des Belags, seitlich geböscht (ort.ts). */
export function wegGelaende(w: Wegprofil, breite: number): Wegstueck[] {
  return w.punkte.slice(1).flatMap((q, i): Wegstueck[] => {
    const p = w.punkte[i], l = Math.hypot(q.p[0] - p.p[0], q.p[1] - p.p[1]);
    if (l < 1e-6) return [];
    return [{ mitte: [(p.p[0] + q.p[0]) / 2, (p.p[1] + q.p[1]) / 2], laenge: l + 0.02, tiefe: breite, richtung: Math.atan2(q.p[1] - p.p[1], q.p[0] - p.p[0]), za: p.z, zb: q.z }];
  });
}
