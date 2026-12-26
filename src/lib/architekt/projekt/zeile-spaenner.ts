/**
 * Treppenhäuser und Wohnungen eines Flügels (Quartiererhaltungszonen der Stadt Zürich).
 *
 * Das Treppenhaus steht quer zum Haus an einer Fassade mit Öffnungen, üblich am Hof: zwei Läufe, das Zwischenpodest am Fenster,
 * das Podest im Inneren, der Lift daneben. Am Podest liegen links und rechts je eine Wohnung und, wo das Haus tief genug ist,
 * eine kleine in der Mitte zur Strasse; steht es an einer Brandmauer, eine je Geschoss. Lange Häuser bekommen mehrere
 * Treppenhäuser. An einer Strassenecke ist jeder Flügel für sich ein solches Haus (zeile.ts teilt sie).
 *
 * Achsen: u entlang der Fassade gegenüber dem Treppenhaus, v von ihr in die Tiefe.
 */
import type { Punkt } from '@/lib/architekt/geometrie';
import type { Hoch } from './zeile-kopf';
import { abschliessen, beschneiden, mass, messen, tabelle, zusammen, ZM, type Oben, type Tab, type Teil, type ZGrundriss, type ZRaum, type ZRaumArt, type ZTuer } from './zeile-plan';
import { mitteSuchen, wohnungSuchen, type Licht, type Wohnung } from './zeile-wohnung';

/** Masse des Treppenhauses im Lichten, Meter. */
export const TH = {
  /** Zwei Läufe zu 1.20 m und das Auge. */
  breite: 2 * ZM.lauf + ZM.auge,
  podest: 1.4, zwischen: 1.2, lift: ZM.lift, wand: ZM.kernwand,
  /** Eingang von der Strasse bis zum Podest. */
  eingang: 1.5,
} as const;
/** Obergrenze des Treppenhauses mit Lift: Fläche und Anteil am Geschoss innerhalb der Aussenwand (Annahme; Z099 hatte 41 m² und 23 %). */
export const TH_HOECHST = { m2: 27, anteil: 0.2 } as const;

/** Ein Treppenhaus, in beliebiger Lage: `o` die Ecke an der Fassade, `d` quer über die Läufe, `n` von der Fassade ins Haus. */
export interface ZKern {
  o: Punkt; d: Punkt; n: Punkt;
  /** Von der Fassade bis zum Ende des Podests, Länge eines Laufs. */
  tiefe: number; lauf: number;
  /** Lichter Umriss des Lifts; null ohne Lift. */
  lift: Punkt[] | null;
  /** Mitte des Podests vor den Wohnungen. */
  mitte: Punkt;
}
export interface SGeschoss { ring: Punkt[]; licht: Licht[]; eg: boolean; dach: boolean; /** Unter dem Dach: wo man stehen kann (zeile-kopf.ts). */ hoch?: Hoch }
export interface SPlan { kerne: ZKern[]; geschosse: ZGrundriss[]; wert: number }

interface Kern { uc: number; s: 1 | -1 | 0; vP: number; vF: number; vK: number; li: number; re: number; nische: number }

const W = ZM.trenn / 2, KW = TH.wand;
/** Schaufenster je Fensterachse im Erdgeschoss, m². */
const LADEN_GLAS = 4.2;

/**
 * Wie viele Wohnungen die Suche noch durchprobieren darf. Ist der Vorrat leer, bleibt es bei dem, was gefunden ist: ohne ihn
 * suchte sie an einem Haus ohne guten Grundriss bis zu 80 Sekunden weiter (Z054, Z046; 25. Dezember 2026). Gezählt statt
 * gemessen, damit dasselbe Haus auf jedem Gerät denselben Grundriss hat.
 */
export interface Vorrat { rest: number; /** Dasselbe für die Suche rund um das Treppenhaus (zeile-ecke.ts), über alle Versuche an einem Haus zusammen. */ ecke?: number }
/** Ein Geschoss fertig zu zeichnen dauert so lange wie so viele Wohnungen zu suchen (gemessen). */
const ZEICHNEN_KOSTET = 12;
/** So viel vom Vorrat bleibt für die Grundrisse der besten Lagen. */
const ZUM_PLANEN = 1200;

/**
 * Die besten Pläne eines Flügels, der beste zuerst. `zugang`: die Strasse liegt gegenüber dem Treppenhaus («S», ein Eingang durch
 * das Erdgeschoss) oder auf seiner Seite («H», ein Eingang neben dem Lauf). `mitLift`: ohne nur bis vier Wohnungen.
 */
export function spaennerPlanen(gs: SGeschoss[], lauf: number, zugang: 'S' | 'H', mitLift: boolean, galerie: Oben | null, vorrat: Vorrat = { rest: Infinity }): SPlan[] {
  const tabs = gs.map(g => tabelle(g.ring)), voll = gs.map((g, i) => ({ g, i })).filter(x => !x.g.dach).map(x => x.i), norm = voll[Math.min(1, voll.length - 1)];
  const uL = Math.max(...voll.map(i => tabs[i].uL)), uR = Math.min(...voll.map(i => tabs[i].uR)), l = uR - uL;
  if (l < 7.5) return [];
  const TIEF = TH.zwischen + lauf + TH.podest, LB = mitLift ? KW + TH.lift : 0;
  const bei = (t: Tab, u: number) => Math.max(0, Math.min(t.n - 1, Math.floor((u - t.u0) / 0.1)));
  const kernAn = (uc: number, s: 1 | -1 | 0): Kern | null => {
    const a = uc - TH.breite / 2, b = uc + TH.breite / 2;
    if (a < uL - 0.06 || b > uR + 0.06) return null;
    let vF = Infinity;
    for (const i of voll) for (let u = a + 0.05; u < b; u += 0.1) vF = Math.min(vF, tabs[i].hi[bei(tabs[i], u)]);
    const vP = vF - TIEF, li = a - (s === -1 ? LB : 0) - KW, re = b + (s === 1 ? LB : 0) + KW;
    if (li + KW < uL - 0.06 || re - KW > uR + 0.06) return null;
    // Podest und Lift stehen in jedem Geschoss im Umriss, auch unter dem Dach.
    if (!tabs.every(t => { for (let u = Math.max(uL, li + KW) + 0.1; u < Math.min(uR, re - KW); u += 0.3) { const k = bei(t, u); if (u < t.uL - 0.05 || u > t.uR + 0.05 || t.lo[k] > vP + 0.05 || t.hi[k] < vP + TH.podest + (u > a && u < b ? 0.3 : LB + 0.1)) return false; } return true; })) return null;
    return { uc, s, vP, vF, vK: vP - KW, li, re, nische: vP + TH.podest + KW + TH.lift + KW };
  };
  const achsenVon = (i: number, s: Licht['seite']) => gs[i].licht.filter(x => x.seite === s).map(x => x.p[0]).sort((x, y) => x - y);
  const aH = achsenVon(norm, 'H'), aS = achsenVon(norm, 'S'), luft = (u: number, as: number[], d = 0.83) => as.every(a => Math.abs(a - u) >= d);
  // Mögliche Wände: zwischen zwei Achsen der Strassenfassade, je in der Mitte und einen halben Meter daneben.
  const wandS = aS.slice(1).flatMap((x, i) => { const m = (x + aS[i]) / 2; return [m - 0.4, m, m + 0.4]; }).filter(u => luft(u, aS));

  // ---- Lagen der Treppenhäuser, zuerst nur am Normalgeschoss verglichen.
  const seiten: (1 | -1 | 0)[] = mitLift ? [1, -1] : [0], einzeln: Kern[] = [];
  for (const u of [uL + TH.breite / 2, uR - TH.breite / 2, ...aH]) for (const s of seiten) { const k = kernAn(u, s); if (k && !einzeln.some(x => Math.abs(x.uc - k.uc) < 0.05 && x.s === s)) einzeln.push(k); }
  const merk = new Map<string, Wohnung | null>();
  // Die Suche nach der Lage der Treppenhäuser lässt genug übrig, um die besten Lagen auch zu planen.
  let sperre = Math.min(vorrat.rest * 0.4, ZUM_PLANEN);
  interface Loesung { ws: Wohnung[]; wert: number; /** Wo neben dem Treppenhaus keine Wohnung Platz hat: im Erdgeschoss ein Raum für Laden oder Büro, unter dem Dach ein Estrich. */ laden: { teile: Teil[]; tuer: ZTuer }[]; zu: { teil: Teil; tuer: ZTuer[]; neben: Teil | null } | null }
  /** Die Wohnungen eines Geschosses um ein Treppenhaus zwischen zwei Wänden. */
  const um = (i: number, k: Kern, a: number, b: number): Loesung | null => alleUm(i, k, a, b)[0] ?? null;
  /** Dieselben, die besten drei: hält eine die Regeln am gebauten Plan nicht, kommt die nächste. */
  const alleUm = (i: number, k: Kern, a: number, b: number): Loesung[] => {
    const g = gs[i], t = tabs[i], links = Math.max(a, t.uL), rechts = Math.min(b, t.uR);
    let li = k.li, re = k.re, zu: Loesung['zu'] = null;
    const pl = k.uc - TH.breite / 2 - (k.s === -1 ? LB : 0), pr = k.uc + TH.breite / 2 + (k.s === 1 ? LB : 0);
    const ganzL = li - links < 2.6, ganzR = rechts - re < 2.6;
    if (ganzL && li + KW - links > 0.45 || ganzR && rechts - re + KW > 0.45 || ganzL && ganzR) return [];
    const hol = (dir: 1 | -1, xs: number, u0: number, neben: boolean, tK?: number): Wohnung | null => {
      const key = `${i}|${dir}|${k.uc.toFixed(2)}|${k.s}|${u0.toFixed(2)}|${(dir === 1 ? rechts : links).toFixed(2)}|${xs.toFixed(2)}|${tK ?? ''}`;
      if (!merk.has(key)) merk.set(key, vorrat.rest-- <= sperre ? null : wohnungSuchen(t, g.licht, { dir, u0, ende: dir === 1 ? rechts : links, xs, xh: neben ? -(TH.lift + KW) : 0, vNische: k.nische, vK: k.vK, podest: [k.vP, k.vP + TH.podest], ...(tK != null ? { tK } : {}) }, g.dach));
      return merk.get(key)!;
    };
    const nischeL = k.s === -1, nischeR = k.s === 1;
    const wahl: Loesung[] = [];
    const nimm = (ws: (Wohnung | null)[]) => { if (ws.every(Boolean)) wahl.push({ ws: ws as Wohnung[], wert: ws.reduce((x, w) => x + w!.wert, 0), zu, laden: [] }); };
    /** Wo auf einer Seite keine Wohnung aufgeht: im Erdgeschoss ein Raum für Laden, Büro oder Atelier über die ganze Tiefe, unter dem Dach ein Estrich. */
    const mitLaden = (seiten2: { w: Wohnung | null; dir: 1 | -1; u0: number; xs: number; neben: boolean }[]) => {
      const laden: Loesung['laden'] = []; let wert = 0; const ws: Wohnung[] = [];
      for (const x of seiten2) {
        if (x.w) { ws.push(x.w); wert += x.w.wert; continue; }
        const e = x.dir === 1 ? rechts : links, U = (q: number) => x.u0 + x.dir * q, quer = (q0: number, q1: number, v0: number, v1: number): Teil => [Math.min(q0, q1), v0, Math.max(q0, q1), v1];
        const teile = [quer(x.u0, e, -99, 99), ...(x.xs < -0.05 ? [quer(U(x.xs), U(0.01), -99, k.vK)] : []), ...(x.neben ? [quer(U(-(TH.lift + KW)), U(0.01), k.nische, 99)] : [])];
        const m = teile.reduce((q, y) => q + messen(t, y[0], y[2], y[1], y[3]).m2, 0), glas = g.licht.filter(y => (y.p[0] - U(Math.min(0, x.xs))) * x.dir > 0 && (e - y.p[0]) * x.dir > -0.1 && y.m2 > 0).length * LADEN_GLAS;
        if (Math.abs(e - x.u0) < 1.6 || (g.dach ? m > 45 : m < 14 || glas < m / 10)) return;
        laden.push({ teile, tuer: { a: [x.u0 - x.dir * KW / 2, k.vP + 0.25], b: [x.u0 - x.dir * KW / 2, k.vP + 1.15], auf: (x.dir === 1 ? -1 : 1) as 1 | -1, wand: KW } }); wert += g.dach ? -0.6 * m : 0.7 * m - 25;
      }
      if (ws.length) wahl.push({ ws, wert, zu, laden });
    };
    if (g.eg && zugang === 'S') {
      // Der Eingang läuft von der Strasse gerade auf das Podest zu, die Haustür auf einer Fensterachse, wo eine davor liegt.
      const m0 = pl + TH.eingang / 2, m1 = pr - TH.eingang / 2, as = achsenVon(i, 'S').filter(x => x >= m0 - 0.05 && x <= m1 + 0.05), mitte = (m0 + m1) / 2, m = as.sort((x, y) => Math.abs(x - mitte) - Math.abs(y - mitte))[0] ?? mitte;
      const z0 = m - TH.eingang / 2, z1 = m + TH.eingang / 2;
      zu = { teil: [z0, -99, z1, k.vK + 0.01], tuer: [{ a: [m - 0.6, k.vK + KW / 2], b: [m + 0.6, k.vK + KW / 2], auf: 1, wand: KW, ohneBlatt: true }], neben: null };
      const xl = ganzL ? null : hol(-1, li - (z0 - ZM.trenn), li, nischeL), xr = ganzR ? null : hol(1, z1 + ZM.trenn - re, re, nischeR);
      // Eine Wohnung je Geschoss: was jenseits des Eingangs an der Strasse bleibt, ist ein Raum des Hauses.
      if (ganzL || ganzR) { const x: Teil = ganzL ? [links, -99, z0 - ZM.trenn, k.vK] : [z1 + ZM.trenn, -99, rechts, k.vK]; if (x[2] - x[0] > 0.6) zu.neben = x; else zu.teil = ganzL ? [links, -99, z1, k.vK + 0.01] : [z0, -99, rechts, k.vK + 0.01]; }
      nimm([xl, xr].filter((_, j) => (j ? !ganzR : !ganzL)));
      if (!wahl.length && !ganzL && !ganzR) mitLaden([{ w: xl, dir: -1, u0: li, xs: li - (z0 - ZM.trenn), neben: nischeL }, { w: xr, dir: 1, u0: re, xs: z1 + ZM.trenn - re, neben: nischeR }]);
      return wahl;
    }
    if (g.eg) {
      // Der Eingang neben dem Lauf, an derselben Fassade: auf der Seite ohne Lift, wo dort Platz ist.
      const alleH: Loesung[] = [];
      for (const q of [1, -1] as const) {
        const basis = q === 1 ? k.re : k.li, ende = q === 1 ? rechts : links;
        if ((ende - basis) * q < 3.6) continue;
        const e0 = basis, e1 = basis + q * TH.eingang, lift = k.s === q;
        zu = { teil: [Math.min(e0, e1), k.vP, Math.max(e0, e1), 99], tuer: [{ a: [basis - q * KW / 2, k.vP + 0.2], b: [basis - q * KW / 2, k.vP + TH.podest - 0.2], auf: 1, wand: KW, ohneBlatt: true }], neben: lift ? [Math.min(basis, basis - q * (TH.lift + KW)), k.nische, Math.max(basis, basis - q * (TH.lift + KW)), 99] : null };
        if (lift && zu.neben) { zu.neben = q === 1 ? [basis - TH.lift - KW, k.nische, basis - KW, 99] : [basis + KW, k.nische, basis + TH.lift + KW, 99]; zu.tuer.push({ a: [basis - q * KW / 2, k.nische + 0.5], b: [basis - q * KW / 2, k.nische + 1.4], auf: q === 1 ? 1 : -1, wand: KW }); }
        li = q === -1 ? e1 - KW : k.li; re = q === 1 ? e1 + KW : k.re;
        wahl.length = 0;
        verteilen();
        if (!wahl.length && !ganzL && !ganzR) for (const z of wandS.filter(u => u > li - 1.5 && u < re + 1.5)) {
          const nl = nischeL && li === k.li, nr = nischeR && re === k.re;
          mitLaden([{ w: hol(-1, li - (z - W), li, nl), dir: -1, u0: li, xs: li - (z - W), neben: nl }, { w: hol(1, z + W - re, re, nr), dir: 1, u0: re, xs: z + W - re, neben: nr }]);
        }
        alleH.push(...beste(wahl));
      }
      return beste(alleH);
    }
    verteilen();
    return beste(wahl);

    function verteilen() {
      const nl = nischeL && li === k.li, nr = nischeR && re === k.re;
      if (ganzR) { nimm([hol(-1, li - rechts, li, nl)]); return; }
      if (ganzL) { nimm([hol(1, links - re, re, nr)]); return; }
      // Eine Wohnung um das ganze Treppenhaus, wo für zwei zu wenig Platz ist.
      if (Math.min(li - links, rechts - re) < 5.5) { nimm([hol(1, links - re, re, nr, li - re)]); nimm([hol(-1, li - rechts, li, nl, li - re)]); }
      const hier = achsenVon(i, 'S'), wande = (g.dach ? hier.slice(1).flatMap((x, j) => { const m = (x + hier[j]) / 2; return [m - 0.4, m, m + 0.4]; }) : wandS).filter(u => luft(u, hier, 0.78));
      for (const z of wande.filter(u => u > li - 1.5 && u < re + 1.5)) nimm([hol(-1, li - (z - W), li, nl), hol(1, z + W - re, re, nr)]);
      if (g.dach) {
        if (!wahl.length) for (const z of wande.filter(u => u > li - 1.5 && u < re + 1.5)) mitLaden([{ w: hol(-1, li - (z - W), li, nl), dir: -1, u0: li, xs: li - (z - W), neben: nl }, { w: hol(1, z + W - re, re, nr), dir: 1, u0: re, xs: z + W - re, neben: nr }]);
        return;
      }
      // Eine kleine Wohnung in der Mitte, wo das Podest bis an ihre Tür reicht.
      for (const m0 of wande.filter(u => u > li - 5 && u < k.uc)) for (const m1 of wande.filter(u => u - m0 > 5.4 && u - m0 < 11.5 && u < re + 5)) {
        const mi = mitteFuer(i, m0 + W, m1 - W, k, Math.max(pl, m0 + W), Math.min(pr, m1 - W));
        if (mi) nimm([hol(-1, li - (m0 - W), li, nl), hol(1, m1 + W - re, re, nr), mi]);
      }
    }
  };
  const beste = (x: Loesung[]) => [...x].sort((p, q) => q.wert - p.wert).slice(0, 3);
  const mitten = new Map<string, Wohnung | null>();
  function mitteFuer(i: number, m0: number, m1: number, k: Kern, p0: number, p1: number): Wohnung | null {
    const key = `${i}|${m0.toFixed(2)}|${m1.toFixed(2)}|${k.vK.toFixed(2)}|${p0.toFixed(2)}`;
    if (!mitten.has(key)) mitten.set(key, p1 - p0 < 1.2 ? null : mitteSuchen(tabs[i], gs[i].licht, m0, m1, k.vK, [p0, p1]));
    return mitten.get(key)!;
  }
  const geschoss = (i: number, ks: Kern[], wande: number[], rang = 0): Loesung[] | null => {
    const out: Loesung[] = [];
    for (let j = 0; j < ks.length; j++) { const x = alleUm(i, ks[j], j ? wande[j - 1] + W : -1e6, j < wande.length ? wande[j] - W : 1e6); if (!x.length) return null; out.push(x[Math.min(rang, x.length - 1)]); }
    return out;
  };
  const summe = (x: Loesung[]) => x.reduce((s, y) => s + y.wert, 0);

  const gleich = gs.map((g, i) => gs.findIndex((h, j) => j <= i && h.eg === g.eg && h.dach === g.dach && h.ring.length === g.ring.length && h.ring.every((p, q) => Math.hypot(p[0] - g.ring[q][0], p[1] - g.ring[q][1]) < 1e-3)));

  // ---- Wie viele Treppenhäuser: eines je 11 bis 27 m.
  const wahl: { ks: Kern[]; w: number[]; wert: number }[] = [];
  const probiere = (ks: Kern[], w: number[]) => { const x = geschoss(norm, ks, w); if (x) wahl.push({ ks, w, wert: summe(x) - 14 * ks.length }); };
  if (l < 34) for (const k of einzeln) probiere([k], []);
  const nMin = Math.max(2, Math.ceil(l / 30)), nMax = Math.floor(l / 13);
  const wandBeide = wandS.filter(u => luft(u, aH, 0.78));
  for (let n = nMin; n <= Math.min(nMax, nMin + 1, 5); n++) {
    // Gleich lange Häuser, die Wände darum herum verschoben; je Abschnitt das beste Treppenhaus für sich.
    const ziel = Array.from({ length: n - 1 }, (_, i) => uL + (l * (i + 1)) / n), nah = ziel.map(z => [...wandBeide].sort((x, y) => Math.abs(x - z) - Math.abs(y - z)).slice(0, n === 2 ? 7 : 3));
    if (nah.some(x => !x.length)) continue;
    const abschnitt = new Map<string, { k: Kern; wert: number } | null>();
    const bester = (a: number, b: number) => { const key = `${a.toFixed(2)}|${b.toFixed(2)}`; if (!abschnitt.has(key)) { let best: { k: Kern; wert: number } | null = null; 
      // Die besten vier am Normalgeschoss, dann über alle Geschosse: am Eingang und unter dem Dach scheitern sonst alle.
      const mi = (Math.max(a, uL) + Math.min(b, uR)) / 2, hier = einzeln.filter(x => x.li > a - 0.3 && x.re < b + 0.3).sort((x, y) => Math.abs(x.uc - mi) - Math.abs(y.uc - mi));
      // Die zwölf nächsten an der Mitte des Abschnitts und die zwei an seinen Enden.
      const vier = [...new Set([...hier.slice(0, 12), ...hier.slice(-2)])].map(k => ({ k, x: um(norm, k, a, b) })).filter(y => y.x).sort((y, z) => z.x!.wert - y.x!.wert).slice(0, 4);
      for (const { k } of vier) { let w = 0; for (let i = 0; i < gs.length && w > -Infinity; i++) { if (gleich[i] < i) continue; const x = um(i, k, a, b); w = x ? w + x.wert * gleich.filter(q => q === i).length : -Infinity; } if (w > -Infinity && (!best || w > best.wert)) best = { k, wert: w / gs.length }; }  abschnitt.set(key, best); } return abschnitt.get(key)!; };
    const rek = (i: number, w: number[]) => {
      if (i === n - 1) { const ks = Array.from({ length: n }, (_, j) => bester(j ? w[j - 1] + W : -1e6, j < w.length ? w[j] - W : 1e6)); if (ks.every(Boolean)) wahl.push({ ks: ks.map(x => x!.k), w, wert: ks.reduce((s, x) => s + x!.wert, 0) - 14 * n }); return; }
      for (const z of nah[i]) if (!i || z > w[i - 1] + 8) rek(i + 1, [...w, z]);
    };
    rek(0, []);
  }
  const gebaut = new Map<string, ZGrundriss>(), loesungNr = new Map<Loesung, number>();
  const plaene: SPlan[] = [];
  const dazu = (x: (typeof wahl)[number], je: Loesung[][]) => {
    if (!mitLift && je.reduce((s, y) => s + y.reduce((q, z) => q + z.ws.length, 0), 0) / x.ks.length > 4) return;
    const plan = bauen(gs, x.ks, x.w, je);
    // Obergrenze des Treppenhauses, gemessen am gebauten Grundriss jedes Vollgeschosses.
    if (plan.geschosse.some((p, i) => { if (gs[i].dach) return false; const m = p.raeume.filter(r => r.art === 'treppenhaus' || r.art === 'lift').reduce((s, r) => s + r.m2, 0); return m > TH_HOECHST.m2 * x.ks.length || m > TH_HOECHST.anteil * tabs[i].m2; })) return;
    // Führt eine Treppe in das zweite Dachgeschoss, zählt auch dessen Fläche.
    const hinauf = !!galerie && plan.geschosse[gs.length - 1].raeume.some(r => r.art === 'treppe');
    plaene.push({ ...plan, wert: je.reduce((s, y) => s + summe(y), 0) + (hinauf ? 0.8 * mass(galerie!.ring) : 0) });
  };
  sperre = 0;
  let nr = 0;
  for (const x of wahl.sort((p, q) => q.wert - p.wert).slice(0, 60)) {
    const je: Loesung[][] = [];
    for (let i = 0; i < gs.length; i++) { const y = gleich[i] < i ? je[gleich[i]] : geschoss(i, x.ks, x.w); if (!y) break; je[i] = y; }
    if (je.length < gs.length) continue;
    dazu(x, je);
    // An den besten Lagen dazu je Geschoss die zweite und dritte Lösung.
    if (nr++ < 3) for (const i of gleich.filter((q, j) => q === j)) for (const rang of [1, 2]) {
      const y = geschoss(i, x.ks, x.w, rang);
      if (y && summe(y) < summe(je[i]) - 1e-9) dazu(x, je.map((z, j) => (gleich[j] === i ? y : z)));
    }
    if (nr >= 12 || vorrat.rest <= 0 && plaene.length) break;
  }
  return plaene.sort((p, q) => q.wert - p.wert);

  function bauen(felder: SGeschoss[], ks: Kern[], w: number[], je: Loesung[][]): Omit<SPlan, 'wert'> {
    const kerne: ZKern[] = ks.map(k => {
      const a = k.uc - TH.breite / 2, b = k.uc + TH.breite / 2, y0 = k.vP + TH.podest + KW, x0 = k.s === 1 ? b + KW : a - KW - TH.lift;
      return { o: [b, k.vF], d: [-1, 0], n: [0, -1], tiefe: TIEF, lauf, lift: k.s ? [[x0, y0], [x0 + TH.lift, y0], [x0 + TH.lift, y0 + TH.lift], [x0, y0 + TH.lift]] : null, mitte: [k.uc, k.vP + TH.podest / 2] };
    });
    // Dieselbe Lösung im selben Geschoss ist derselbe Grundriss: die Varianten eines Plans ändern je nur ein Geschoss.
    const geschosse = felder.map((f, i): ZGrundriss => {
      const key = `${gleich[i]}|${i === felder.length - 1 && !!galerie}|${w.map(x => x.toFixed(2))}|${ks.map(k => `${k.uc.toFixed(2)},${k.s}`)}|${je[i].map(x => { if (!loesungNr.has(x)) loesungNr.set(x, loesungNr.size); return loesungNr.get(x); })}`;
      let g = gebaut.get(key);
      if (!g) { vorrat.rest -= ZEICHNEN_KOSTET; g = zeichnen(f, i); gebaut.set(key, g); }
      return g;
    });
    return { kerne, geschosse };
    function zeichnen(f: SGeschoss, i: number): ZGrundriss {
      const ring = f.ring, raeume: ZRaum[] = [], tueren: ZTuer[] = [];
      const fuege = (art: ZRaumArt, name: string, teile: Teil[], fl: ZRaum['flaechenart'], whg: number | null) => {
        const st = teile.map(t => beschneiden(ring, t[0], t[1], t[2], t[3])).filter(r => mass(r) > 0.02);
        if (!st.length) return;
        const u = st.length === 1 ? st[0] : zusammen(st);
        raeume.push({ art, name, umriss: u, m2: mass(u), flaechenart: fl, whg });
      };
      let nr = 0; const wohnungen: ZGrundriss['wohnungen'] = [];
      ks.forEach((k, j) => {
        const a = k.uc - TH.breite / 2, b = k.uc + TH.breite / 2, x = je[i][j], t = tabs[i];
        // Reicht der Lauf bis auf wenige Zentimeter an die Brandmauer, füllt er sie.
        const li0 = Math.max(t.uL, j ? w[j - 1] + W : -1e6), re0 = Math.min(t.uR, j < w.length ? w[j] - W : 1e6), a0 = a - li0 < 0.45 ? li0 : a, b0 = re0 - b < 0.45 ? re0 : b;
        const pl = k.s === -1 ? a - LB : a0, pr = k.s === 1 ? b + LB : b0;
        fuege('treppenhaus', 'Treppenhaus', [[a0, k.vP, b0, 99], [pl, k.vP, pr, k.vP + TH.podest]], 'VF', null);
        const l = kerne[j].lift;
        if (l) { fuege('lift', 'Lift', [[l[0][0], l[0][1], l[2][0], l[2][1]]], 'VF', null); const m = (l[0][0] + l[2][0]) / 2; tueren.push({ a: [m - 0.45, l[0][1] - KW / 2], b: [m + 0.45, l[0][1] - KW / 2], auf: 1, wand: KW, ohneBlatt: true }); }
        if (x.zu) { fuege('zugang', 'Eingang', [x.zu.teil], 'VF', null); tueren.push(...x.zu.tuer); if (x.zu.neben) { fuege('velo', 'Veloraum', [x.zu.neben], 'NNF', null); if (zugang === 'S') { const n = x.zu.neben, z = x.zu.teil, u = n[2] < z[0] ? (n[2] + z[0]) / 2 : (z[2] + n[0]) / 2; tueren.push({ a: [u, k.vK - 1.3], b: [u, k.vK - 0.4], auf: n[2] < z[0] ? 1 : -1, wand: ZM.trenn }); } } }
        for (const y of x.laden) { if (f.dach) fuege('velo', 'Estrich', y.teile, 'NNF', null); else fuege('laden', 'Laden oder Büro', y.teile, 'HNF', null); tueren.push(y.tuer); }
        for (const y of x.ws) { for (const r of y.raeume) fuege(r.art, r.name, r.teile, r.fl, nr); tueren.push(...y.tueren); wohnungen.push({ zimmer: y.zimmer, hnf: 0 }); nr++; }
      });
      const richtig = abschliessen(ring, raeume, tueren, i === felder.length - 1 ? galerie : null, f.hoch ?? null);
      wohnungen.forEach((w, n) => { w.hnf = raeume.filter(r => r.whg === n && r.flaechenart === 'HNF').reduce((s, r) => s + r.m2, 0); });
      return { raeume, tueren: richtig, wohnungen, hnf: raeume.filter(r => r.flaechenart === 'HNF').reduce((s, r) => s + r.m2, 0) };
    }
  }
}
