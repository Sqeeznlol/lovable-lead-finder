/**
 * Stützmauern im neuen Gelände (sechste Abnahme, 26. Dezember: Böschungen bis 2:1 ohne gezeichnete Mauer, im Text «mit Mauern zu lösen»).
 * Böschungen sind höchstens 1:1 (ort.ts, GRUBE); wo das Gelände danach noch springt (neben Weg, Parkfeld, Hauszugang und Grube), steht eine
 * Mauer. Gesucht wird sie im fertigen Gelände selbst, Punkt für Punkt in einem Netz von 0.25 m: so hat jeder Sprung seine Mauer, woher er auch
 * kommt, und Lageplan, Schnitte und Axonometrie zeichnen dieselbe Liste (`graben.mauern`).
 */
import { enthaelt, type Flaeche, type Punkt } from '@/lib/architekt/geometrie';
import type { Baukoerper, Graben, Stuetzmauer, Wegstueck } from '@/lib/architekt/typen';
import { umDieEcken } from './mauer-ecken';
import { gelaendeAmHaus, GRUBE } from './ort';

type Gel = Parameters<typeof gelaendeAmHaus>[1];
/** Ab diesem Sprung steht eine Mauer (darunter ein Stellriemen oder eine Stufe im Rasen), so dick und so tief unter dem tieferen Boden ist sie gezeichnet; ihr Mass steht im Lageplan ab `schrift`, die Legende nennt die höchste. Meter (Annahme). */
export const MAUER = { ab: 0.28, dick: 0.25, fuss: 0.4, schrift: 0.5 } as const;
const NETZ = 0.25, NEBEN = 0.45;
/** Ein einzelner Absatz bis so lang und so hoch wird geböscht statt gemauert, Meter (Annahme). */
const KLEIN = { lang: 1.6, hoch: 0.6, /** Ein Zug, der sich auf so engem Raum schliesst, ist ein Loch oder ein Haufen neben einem Feld, keine Mauer (zehnte Abnahme: 0.56 m weit, 0.85 m hoch). */ ring: 1.2 } as const;
const weite = (w: Stuetzmauer) => Math.max(...w.punkte.map(a => Math.max(...w.punkte.map(b => Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1])))));
export const istRing = (w: Stuetzmauer) => { const d = weite(w); return d <= KLEIN.ring && w.laenge > 1.6 * d; };
/** Welche Mauern zu klein sind (`stuetzmauern` danach nochmals gefragt, mit diesen Flecken im Gelände). */
export const zuKlein = (m: Stuetzmauer[]): NonNullable<Graben['glatt']> => m.filter(w => (w.laenge <= KLEIN.lang && w.hoehe <= KLEIN.hoch) || istRing(w)).map(w => { const p = w.punkte.map(q => q.p), a = p[0], b = p[p.length - 1], x = p.map(q => q[0]), y = p.map(q => q[1]), mitte: Punkt = istRing(w) ? [(Math.min(...x) + Math.max(...x)) / 2, (Math.min(...y) + Math.max(...y)) / 2] : [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; return { mitte, r: Math.max(...p.map(q => Math.hypot(q[0] - mitte[0], q[1] - mitte[1]))) + 1.3 }; });
/** So nah stehen zwei Mauern über demselben tieferen Boden nie, licht, Meter: darunter ist es ein Schlitz, in den niemand kommt. Bis `fuellen` wird aufgefüllt (Annahme). */
export const SCHLITZ = { licht: 0.8, fuellen: 1.3 } as const;
/**
 * Wo sich zwei Mauern (oder zwei Schenkel derselben) über den tieferen Boden hinweg gegenüberstehen: die Mitte dazwischen, der lichte Abstand und die
 * Tiefe (achte Abnahme, 27. Dezember: neben einer Aussentreppe 0.20 m breit und bis 1.31 m tief). Der tiefere Boden liegt links jeder Mauer.
 */
export function schlitze(m: Stuetzmauer[], licht: number = SCHLITZ.licht): { mitte: Punkt; licht: number; tief: number }[] {
  const st = m.flatMap(w => w.punkte.slice(1).flatMap((q, i) => { const a = w.punkte[i], l = Math.hypot(q.p[0] - a.p[0], q.p[1] - a.p[1]); return l < 0.05 ? [] : [{ a: a.p, l, t: [(q.p[0] - a.p[0]) / l, (q.p[1] - a.p[1]) / l] as Punkt, hoch: Math.max(a.o - a.u, q.o - q.u) }]; }));
  return st.flatMap(x => Array.from({ length: Math.ceil(x.l / 0.2) }, (_, k) => Math.min(x.l, 0.1 + 0.2 * k)).flatMap(s => {
    const p: Punkt = [x.a[0] + x.t[0] * s, x.a[1] + x.t[1] * s], n: Punkt = [-x.t[1], x.t[0]];
    const nah = st.flatMap(y => {
      if (y === x || y.t[0] * x.t[0] + y.t[1] * x.t[1] > -0.7) return [];
      // Wo die Senkrechte die andere Mauer trifft.
      const k = n[0] * y.t[1] - n[1] * y.t[0], dx = y.a[0] - p[0], dy = y.a[1] - p[1], d = (dx * y.t[1] - dy * y.t[0]) / k, r = (dx * n[1] - dy * n[0]) / k;
      return d > 0.05 && d - MAUER.dick < licht && r >= -0.05 && r <= y.l + 0.05 ? [{ mitte: [p[0] + (n[0] * d) / 2, p[1] + (n[1] * d) / 2] as Punkt, licht: Math.max(0, d - MAUER.dick), tief: Math.min(x.hoch, y.hoch) }] : [];
    });
    return nah.length ? [nah.reduce((q, r) => (r.licht < q.licht ? r : q))] : [];
  }));
}
export const mauernVon = (k: Pick<Baukoerper, 'graben'> | null | undefined): Stuetzmauer[] => (k?.graben ?? []).flatMap(g => g.mauern ?? []);
/** Die Mauern, wie Lageplan und Planset sie als Linien malen: beide lesen nur das, und die Freigabe misst es (mauerpruefung.ts). */
export const mauerLinien = (k: Pick<Baukoerper, 'graben'> | null | undefined): { linie: Punkt[]; hoehe: number }[] => mauernVon(k).map(w => ({ linie: w.punkte.map(q => q.p), hoehe: w.hoehe }));
export const mauerText = (m: number) => `Stützmauer ${m.toFixed(2)}`;

/** Vereinfacht einen Linienzug: kein Punkt liegt danach mehr als `tol` daneben. */
function glaetten(z: Punkt[], tol: number): Punkt[] {
  if (z.length < 3) return z;
  const [a, b] = [z[0], z[z.length - 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  let weit = 0, n = 0;
  z.forEach((p, i) => { const d = l < 1e-9 ? Math.hypot(p[0] - a[0], p[1] - a[1]) : Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / l; if (d > weit) { weit = d; n = i; } });
  return weit <= tol ? [a, b] : [...glaetten(z.slice(0, n + 1), tol).slice(0, -1), ...glaetten(z.slice(n), tol)];
}

/** Ein Rechteck Belag (Weg mit Vorplatz und Stufen, Parkfeld, Zufahrt), wie es im Gelände liegt. */
type Belag = Pick<Wegstueck, 'mitte' | 'laenge' | 'tiefe' | 'richtung'>;
/** So weit neben jedem Belag liegt die Mitte einer Mauer: sie steht mit ihrer ganzen Dicke daneben, als Wange. */
const NEBEN_BELAG = MAUER.dick / 2 + 0.01, /** Weiter rückt sie nicht, Meter: dann endet sie dort. */ RUECKEN = 0.6;
/**
 * Hält den Belag frei: ein Punkt darauf rückt an den nächsten Rand, `null`, wo keiner nah ist (siebte Abnahme: das Ende einer Mauer ragte bis
 * 0.32 m hoch in die Aussentreppe, frei blieben 0.70 von 1.20 m).
 */
function neben(belaege: Belag[]) {
  const l = belaege.map(b => ({ b, c: Math.cos(b.richtung), s: Math.sin(b.richtung), r: Math.hypot(b.laenge, b.tiefe) / 2 + NEBEN_BELAG }));
  const auf = (p: Punkt, luft = NEBEN_BELAG) => l.filter(({ b, c, s, r }) => { const dx = p[0] - b.mitte[0], dy = p[1] - b.mitte[1]; return Math.abs(dx) < r && Math.abs(dy) < r && Math.abs(dx * c + dy * s) < b.laenge / 2 + luft - 1e-4 && Math.abs(dy * c - dx * s) < b.tiefe / 2 + luft - 1e-4; });
  const raender = (p: Punkt) => auf(p).flatMap(({ b, c, s }): Punkt[] => { const dx = p[0] - b.mitte[0], dy = p[1] - b.mitte[1], u = dx * c + dy * s, v = dy * c - dx * s, a = b.laenge / 2 + NEBEN_BELAG, t = b.tiefe / 2 + NEBEN_BELAG; return ([[a, v], [-a, v], [u, t], [u, -t]] as Punkt[]).map(([x, y]) => [b.mitte[0] + x * c - y * s, b.mitte[1] + x * s + y * c]); });
  const weit = (p: Punkt, q: Punkt) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  return {
    auf: (p: Punkt) => auf(p, NEBEN_BELAG - 0.04).length > 0,
    rand: (p: Punkt): Punkt | null => {
      if (!auf(p).length) return p;
      let kand = raender(p).filter(q => weit(p, q) < RUECKEN);
      for (let i = 0; i < 3; i++) {
        const frei = kand.filter(q => !auf(q).length).sort((a, b) => weit(p, a) - weit(p, b));
        if (frei.length) return frei[0];
        kand = kand.flatMap(raender).filter(q => weit(p, q) < RUECKEN).slice(0, 40);
      }
      return null;
    },
  };
}
/** Ein Absatz ab dieser Höhe, für eine Mauer zu kurz, wird ausgezogen, statt ohne Mauer stehenzubleiben (Stäfa: 0.51 m hoch an der Hausecke), Meter. */
const STUMMEL = 0.4;
/** Die Mauern um die Häuser; `stummel` sammelt, was zu kurz für eine ist. `zu`: wo kein Gelände liegt, die Häuser und die offene Rampe (sie hat ihre eigenen Mauern, garage-teile.ts). */
export function stuetzmauern(k: Pick<Baukoerper, 'mitte' | 'kote' | 'gelaendeUeberEg'>, graben: Graben[], g: Gel, zu: Flaeche, stummel?: NonNullable<Graben['glatt']>): Stuetzmauer[] {
  const flaechen = graben.flatMap(x => [...(x.nurZugang ? [] : [x]), ...(x.wege ?? []), ...(x.auffuellung ?? []), ...(x.abtrag ?? []), ...(x.zugaenge ?? []).map(z => ({ mitte: z.o, laenge: 6, tiefe: 6, richtung: 0 }))]);
  if (!flaechen.length || k.kote == null) return [];
  const neu = gelaendeAmHaus({ ...k, graben }, g), roh = gelaendeAmHaus(k, g, true), kote = k.kote, rand = GRUBE.breit + GRUBE.boeschung + 2 * NETZ, zuK = zu.map(v => ({ v, x0: Math.min(...v[0].map(p => p[0])), x1: Math.max(...v[0].map(p => p[0])), y0: Math.min(...v[0].map(p => p[1])), y1: Math.max(...v[0].map(p => p[1])) }));
  // Nur Felder des Netzes, die an etwas Gebautem liegen; jede Höhe einmal gerechnet.
  const o: Punkt = [Math.floor(k.mitte[0]), Math.floor(k.mitte[1])], P = (i: number, j: number): Punkt => [o[0] + i * NETZ, o[1] + j * NETZ], nah = new Set<number>(), BREIT = 1 << 14, nr = (i: number, j: number) => (i + BREIT / 2) * BREIT + j + BREIT / 2;
  // Zuerst Felder von 1 m, dann ihre Punkte: die Stücke eines Wegs liegen dicht übereinander.
  const felder = new Set<number>(), J = Math.round(1 / NETZ);
  for (const f of flaechen) {
    const c = Math.cos(f.richtung), s = Math.sin(f.richtung), a = f.laenge / 2 + rand, b = f.tiefe / 2 + rand, hx = Math.abs(a * c) + Math.abs(b * s), hy = Math.abs(a * s) + Math.abs(b * c);
    for (let i = Math.floor(f.mitte[0] - hx - o[0]); i <= f.mitte[0] + hx - o[0]; i++) for (let j = Math.floor(f.mitte[1] - hy - o[1]); j <= f.mitte[1] + hy - o[1]; j++) {
      const dx = o[0] + i + 0.5 - f.mitte[0], dy = o[1] + j + 0.5 - f.mitte[1];
      if (Math.abs(dx * c + dy * s) <= a + 0.7 && Math.abs(dy * c - dx * s) <= b + 0.7) felder.add(nr(i, j));
    }
  }
  for (const n of felder) { const i = Math.floor(n / BREIT) - BREIT / 2, j = (n % BREIT) - BREIT / 2; for (let x = 0; x < J; x++) for (let y = 0; y < J; y++) nah.add(nr(i * J + x, j * J + y)); }
  const hoehe = new Map<number, { z: number; r: number } | null>(), bei = (i: number, j: number) => {
    const n = nr(i, j); let h = hoehe.get(n);
    if (h === undefined) { const p = P(i, j), da = nah.has(n) && !zuK.some(q => p[0] >= q.x0 && p[0] <= q.x1 && p[1] >= q.y0 && p[1] <= q.y1 && enthaelt([q.v], p)); h = da ? { z: neu(p), r: roh(p) } : null; hoehe.set(n, h); }
    return h;
  };
  /** Das Gelände dicht vor und hinter dem grössten Sprung zwischen zwei Punkten. */
  const sprungAn = (a: Punkt, b: Punkt): [number, number] => {
    let s = 0, t = 1; const f = (u: number) => neu([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]); let za = f(0), zb = f(1);
    for (let i = 0; i < 6; i++) { const m = (s + t) / 2, z = f(m); if (Math.abs(z - za) > Math.abs(zb - z)) { t = m; zb = z; } else { s = m; za = z; } }
    return [za, zb];
  };
  // Zwischen zwei Netzpunkten mit einem Sprung liegt ein Stück Mauer: die halbe Masche quer dazu. `links`: der tiefere Boden liegt links davon.
  const stuecke: { a: Punkt; b: Punkt; name: [string, string]; hoch: number }[] = [], ecke = (i: number, j: number) => `${2 * i} ${2 * j}`;
  for (const n of nah) {
    const i = Math.floor(n / BREIT) - BREIT / 2, j = (n % BREIT) - BREIT / 2, p = bei(i, j);
    if (!p) continue;
    for (const [di, dj] of [[1, 0], [0, 1]] as const) {
      const q = bei(i + di, j + dj);
      if (!q || Math.abs(q.z - p.z) < MAUER.ab || Math.abs(q.z - p.z) < Math.abs(q.r - p.r) + 0.1) continue;
      // Ein Sprung, nicht nur ein steiles Stück.
      const [zp, zq] = sprungAn(P(i, j), P(i + di, j + dj));
      if (Math.abs(zq - zp) < 0.75 * MAUER.ab) continue;
      const m: [number, number] = [i + di / 2, j + dj / 2], A: [number, number] = [m[0] - dj / 2, m[1] + di / 2], B: [number, number] = [m[0] + dj / 2, m[1] - di / 2], tiefLinks = q.z < p.z;
      // Von A nach B liegt q links (quer zu (di, dj)); gedreht, damit der tiefere Boden immer links liegt.
      const [u, v] = tiefLinks ? [A, B] : [B, A];
      stuecke.push({ a: P(...u), b: P(...v), name: [ecke(...u), ecke(...v)], hoch: Math.abs(zq - zp) });
    }
  }
  // Stücke zu Zügen: jedes beginnt, wo ein anderes endet.
  const ab = new Map<string, number[]>(); stuecke.forEach((s, n) => ab.set(s.name[0], [...(ab.get(s.name[0]) ?? []), n]));
  const bis = new Map<string, number[]>(); stuecke.forEach((s, n) => bis.set(s.name[1], [...(bis.get(s.name[1]) ?? []), n]));
  const zuEnde = new Set(stuecke.map(s => s.name[1])), weg = new Set<number>(), zuege: { zug: Punkt[]; sprung: number }[] = [];
  for (const n0 of [...stuecke.keys()].sort((x, y) => Number(zuEnde.has(stuecke[x].name[0])) - Number(zuEnde.has(stuecke[y].name[0])))) {
    if (weg.has(n0)) continue;
    // Zweigt eine Mauer von einer anderen ab, hat sie kein eigenes erstes Stück: zurück, soweit ihre Stücke noch frei sind (Stäfa: eine Mauer von 8 m
    // zerfiel in 46 Stücke von 0.25 m, und jedes zweite blieb neben der Linie stehen).
    let erst = n0;
    for (const da = new Set([n0]); ;) { const v = (bis.get(stuecke[erst].name[0]) ?? []).find(x => !weg.has(x) && !da.has(x)); if (v == null) break; da.add(v); erst = v; }
    const zug: Punkt[] = [stuecke[erst].a];
    let sprung = 0;
    for (let n: number | undefined = erst; n != null;) { weg.add(n); zug.push(stuecke[n].b); sprung = Math.max(sprung, stuecke[n].hoch); n = (ab.get(stuecke[n].name[1]) ?? []).find(x => !weg.has(x)); }
    zuege.push({ zug, sprung });
  }
  const belag = neben(graben.flatMap(x => x.wege ?? [])), kurz = (a: Punkt, b: Punkt) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  const auf = (a: Punkt, b: Punkt, n: number) => Array.from({ length: n }, (_, i): Punkt => [a[0] + ((b[0] - a[0]) * (i + 0.5)) / n, a[1] + ((b[1] - a[1]) * (i + 0.5)) / n]), frei = (a: Punkt, b: Punkt) => !auf(a, b, Math.max(5, Math.ceil(kurz(a, b) / 0.08))).some(p => belag.auf(p) || enthaelt(zu, p));
  // Rechts des Zugs liegt der höhere Boden, alle 0.10 m gefragt; dicht an einer Ecke liegt er quer dazu nicht mehr (mauer-ecken.ts).
  const springt = (zug: Punkt[]) => { const z = zug.slice(1).flatMap((b, i) => { const a = zug[i], d = kurz(a, b) || 1, t: Punkt = [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; return auf(a, b, Math.max(1, Math.round(d / 0.1))).map(m => { const [l, r] = sprungAn([m[0] - t[1] * NEBEN, m[1] + t[0] * NEBEN], [m[0] + t[1] * NEBEN, m[1] - t[0] * NEBEN]); return r - l; }); }); let eben = 0, lang = 0; for (const d of z) lang = Math.max(lang, eben = d > 0.1 ? 0 : eben + 1); return Math.max(...z) >= MAUER.ab && lang <= 3 && z.filter(d => d > 0.1).length >= 0.6 * z.length; };
  // Jeder Zug alle 0.5 m ein Punkt, neben dem Belag; wo er ihn quert, endet er davor.
  const linien = zuege.flatMap(({ zug, sprung }): { l: Punkt[]; sprung: number }[] => {
    const e = glaetten(zug, 0.32), dicht = e.slice(1).flatMap((b, i) => { const a = e[i], n = Math.max(1, Math.round(kurz(a, b) / 0.5)); return Array.from({ length: n + (i ? 0 : 1) }, (_, k): Punkt => { const s = (k + (i ? 1 : 0)) / n; return [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s]; }); });
    const aus: Punkt[][] = [[]];
    for (const p of dicht) {
      const q = belag.rand(p), l = aus[aus.length - 1], v = l[l.length - 1];
      if (!q) { if (l.length) aus.push([]); continue; }
      if (v && kurz(v, q) < 0.12) continue;
      if (v && auf(v, q, Math.ceil(kurz(v, q) / 0.06)).some(z => belag.auf(z))) aus.push([q]); else l.push(q);
    }
    return aus.map(l => ({ l: ohneHaken(l, springt), sprung }));
  });
  return umDieEcken([...verbunden(linien, frei), ...linien.filter(x => x.l.length === 1)], graben.flatMap(x => x.wege ?? []), NEBEN_BELAG, frei, springt).flatMap(({ l, sprung }): Stuetzmauer[] => {
    if (l.length < 2) return [];
    if (stummel && sprung >= STUMMEL && l.slice(1).reduce((s, q, i) => s + kurz(l[i], q), 0) < 0.45) { const m = l[Math.floor(l.length / 2)]; stummel.push({ mitte: m, r: 1.3 }); return []; }
    const punkte = l.map((p, i): Stuetzmauer['punkte'][number] => {
      const [a, b] = [l[Math.max(0, i - 1)], l[Math.min(l.length - 1, i + 1)]], d = kurz(a, b) || 1, t: Punkt = [(b[0] - a[0]) / d, (b[1] - a[1]) / d], m: Punkt = !i ? [p[0] + t[0] * 0.1, p[1] + t[1] * 0.1] : i === l.length - 1 ? [p[0] - t[0] * 0.1, p[1] - t[1] * 0.1] : p;
      const [links, rechts] = sprungAn([m[0] - t[1] * NEBEN, m[1] + t[0] * NEBEN], [m[0] + t[1] * NEBEN, m[1] - t[0] * NEBEN]).map(z => z + kote);
      return { p, u: Math.min(links, rechts), o: Math.max(links, rechts) };
    });
    // Ein Haken dazwischen, an dem beide Seiten gleich hoch liegen, ist keine Mauer (in einer Ecke des Netzes); an der Ecke eines Belags bleibt der Punkt.
    const steht = punkte.filter((q, i) => !i || i === punkte.length - 1 || q.o - q.u >= 0.1 || !frei(punkte[i - 1].p, punkte[i + 1].p));
    const lang = steht.slice(1).reduce((s, b, i) => s + kurz(steht[i].p, b.p), 0), hoch = Math.max(...steht.map(q => q.o - q.u));
    return lang < 0.45 || hoch < 0.1 ? [] : [{ punkte: steht, laenge: lang, hoehe: Math.max(hoch, Math.min(sprung, hoch + 0.15)) }];
  });
}
/** Wie weit ein Zug bei `b` abbiegt, 0 bis π. */
const knick = (a: Punkt, b: Punkt, c: Punkt) => Math.abs(Math.atan2((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]), (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1])));
/** Ein Stummel bis 0.8 m, der am Ende abbiegt, ist aus dem Netz, keine Mauer; ausser der Boden springt dort wirklich (Stäfa, 27. Dezember: 0.53 m an der Hausecke blieben ohne). */
function ohneHaken(l: Punkt[], springt: (zug: Punkt[]) => boolean): Punkt[] {
  const vorn = (p: Punkt[], ist: (zug: Punkt[]) => boolean): Punkt[] => { let s = 0; for (let i = 1; i + 1 < p.length; i++) { s += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); if (s > 0.8) break; if (knick(p[i - 1], p[i], p[i + 1]) > 0.8 && !ist(p.slice(0, i + 1))) return vorn(p.slice(i), ist); } return p; };
  return vorn([...vorn(l, springt)].reverse(), z => springt([...z].reverse())).reverse();
}
/** Mauern, deren Enden bis 1.50 m auseinanderliegen und in dieselbe Richtung laufen, sind eine (`frei`: nichts dazwischen). */
function verbunden(linien: { l: Punkt[]; sprung: number }[], frei: (a: Punkt, b: Punkt) => boolean): { l: Punkt[]; sprung: number }[] {
  const aus = linien.filter(x => x.l.length > 1);
  for (let i = 0; i < aus.length; i++) for (let j = 0; j < aus.length; j++) {
    if (i === j) continue;
    const [A, B] = [aus[i].l, aus[j].l], a = A[A.length - 1], b = B[0], d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (d > 1.5 || (d > 0.05 && (knick(A[A.length - 2], a, b) > 0.8 || knick(a, b, B[1]) > 0.8 || !frei(a, b)))) continue;
    aus[i] = { l: [...A, ...(d > 0.05 ? B : B.slice(1))], sprung: Math.max(aus[i].sprung, aus[j].sprung) };
    aus.splice(j, 1); return verbunden(aus, frei);
  }
  return aus;
}

/**
 * Höhen entlang einer Linie mit ihren Sprüngen: wo das Gelände zwischen zwei Stellen springt, stehen beide Höhen dicht nebeneinander, statt
 * einer schrägen Linie von 0.25 m.
 */
export function mitSpruengen(ts: number[], z: (t: number) => number): [number, number][] {
  const aus: [number, number][] = [];
  ts.forEach((t, i) => {
    const b: [number, number] = [t, z(t)];
    if (i) {
      let l = aus[aus.length - 1], r = b;
      if (Math.abs(r[1] - l[1]) > 1.05 * (t - l[0]) + 0.05) {
        while (r[0] - l[0] > 0.002) { const m: [number, number] = [(l[0] + r[0]) / 2, z((l[0] + r[0]) / 2)]; if (Math.abs(m[1] - l[1]) > Math.abs(r[1] - m[1])) r = m; else l = m; }
        if (Math.abs(r[1] - l[1]) > 0.1) aus.push(l, r);
      }
    }
    aus.push(b);
  });
  return aus;
}
/** Die Mauern, die eine Schnittlinie quert: wo das Profil springt, vom tieferen zum höheren Boden; `s`: nach welcher Seite der höhere liegt. */
export interface MauerImSchnitt { t: number; u: number; o: number; s: 1 | -1 }
export const mauernImSchnitt = (profil: [number, number][]): MauerImSchnitt[] => profil.slice(1).flatMap((q, i) => { const p = profil[i], d = q[1] - p[1]; return q[0] - p[0] < 0.01 && Math.abs(d) >= MAUER.ab ? [{ t: (p[0] + q[0]) / 2, u: Math.min(p[1], q[1]), o: Math.max(p[1], q[1]), s: d > 0 ? 1 as const : -1 as const }] : []; });
/** Ihr Körper um die Linie, mit dem Fuss unter dem tieferen Boden. */
export const mauerKoerper = (m: Pick<MauerImSchnitt, 't' | 'u' | 'o'>): { t0: number; t1: number; z0: number; z1: number } => ({ t0: m.t - MAUER.dick / 2, t1: m.t + MAUER.dick / 2, z0: m.u - MAUER.fuss, z1: m.o });
