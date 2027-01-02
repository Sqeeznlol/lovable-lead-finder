/**
 * Die Ordnung einer Fassade (Bauplan hausformen.md, Abschnitt 9). Bis zum 1. Januar 2027 stand jedes Fenster in der Mitte seines Zimmers und war halb so breit
 * wie dessen Wand: an einer Fassade standen neun Breiten von 0.65 bis 7.38 m nebeneinander, jede an ihrer eigenen Stelle.
 *
 *   Formate    eine Flügelbreite von 0.90 m: schmal 0.90, üblich 1.80, breit 2.70, ganz 3.60 m. Ein langes Wohnen bekommt mehrere gleiche Fenster statt eines
 *              Glases über die halbe Fassade. Je Haus gilt eine Höhe im Zimmer: raumhoch mit Geländer, oder als Lochfenster mit Brüstung (kleid.ts).
 *   Achsen     Räume, die übereinander liegen, bekommen dieselben Fenster an derselben Stelle. Wo ein Geschoss anders geteilt ist, nimmt es die Achsen der
 *              Geschosse darüber, soweit sie vor seinem Raum liegen.
 *   Balkon     ein Fenster steht ganz hinter der Platte oder ganz daneben, nie halb vor ihrem Geländer.
 *   Rhythmus   jedes Fenster rückt in seinem Raum so, dass die Pfeiler links und rechts gleich breit werden; Balkontür, Loggia und Treppenhaus stehen fest.
 *
 * Kein Raum bekommt weniger Glas als vorher, keiner wird zum Nordzimmer (§ 301 PBG), und nirgends steht ein Fenster hinter der Küche, im Schrank, im Hang oder
 * hinter einer Stützmauer: dort bleibt das alte stehen. Grundriss, Ansicht, Schnitt, Axonometrie, 3D-Modell und Planset lesen dieselben Fenster.
 */
import { gelaendeAmHaus, mitGelaende, type Gelaende } from './ort';
import { achsen, fugenVon } from './index';
import { gelaendeVor } from './glas-gelaende';
import { nordAnteil } from './regeln';
import { davor, imGlas, insHaus, NEBEN_PLATTE, spanneVon, zuNah } from './vor-glas';
import type { Fenster, Grundriss, Haus, Raum, Seite } from './typen';
import type { Punkt } from '@/lib/architekt/geometrie';

/** Sturz unter der Decke (ansicht.ts). */
const STURZ = 0.5;
export const FORMATE = { schmal: 0.9, ueblich: 1.8, breit: 2.7, ganz: 3.6 } as const;
/** Höhe eines Lochfensters und seine Brüstung, der kleinste Pfeiler zwischen zwei Fenstern eines Raums, und der kleinste neben einer Wand (Annahmen). */
const LOCH = { hoch: 1.6, bruestung: 0.9, mindestens: 1.4 }, PFEILER = 0.5, RAND = 0.3, RAND_SCHMAL = 0.15;
const lang = (s: Seite) => s === 'vorn' || s === 'hinten';
const SEITEN: Seite[] = ['vorn', 'hinten', 'anfang', 'ende'];

/** Ein Stück Fassade vor einem Raum, frei von Türen, Küche und Schrank, mit den Fenstern, die darin standen. */
interface Stueck { g: Grundriss; r: Raum; a: number; b: number; alt: Fenster[]; /** Verlangtes Glas, m². */ soll: number; hoch: number; unten: number }
/** Gleiche Stücke übereinander bekommen dieselben Fenster. */
interface Stapel { a: number; b: number; stuecke: Stueck[]; breiten: number[]; x: number[] }

const cm = (x: number) => Math.round(x * 100) / 100;
const breiteVon = (f: Pick<Fenster, 'a' | 'b'>) => Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]);
/** Was man vom Glas wirklich sieht: nie höher als vom Boden bis zum Sturz. */
const glas = (f: Fenster, hoehe: number) => breiteVon(f) * Math.min(f.flaeche / Math.max(0.01, breiteVon(f)), hoehe - STURZ);
const ohneIntervalle = (st: [number, number][], weg: [number, number][]) => weg.reduce((l, [p, q]) => l.flatMap(([a, b]): [number, number][] => ([[a, Math.min(b, p)], [Math.max(a, q), b]] as [number, number][]).filter(([x, y]) => y - x > 0.3)), st);

/** Die Fenster für ein Stück der Länge `l`, das `soll` m² Glas braucht: das übliche Format zuerst, dann mehrere davon, dann ein breiteres. */
function breitenFuer(l: number, soll: number, hoch: number): number[] | null {
  const F = FORMATE, rand = (b: number[]) => 2 * (b[0] < 1 ? RAND_SCHMAL : RAND), summe = (b: number[]) => b.reduce((s, x) => s + x, 0);
  const wahl: [number[], number][] = [[[F.ueblich], 0], [[F.schmal], 0.6], [[F.breit], 0.5], [[F.ganz], 0.8], ...[2, 3, 4, 5, 6].map((n): [number[], number] => [Array(n).fill(F.ueblich), 0.2 * (n - 1)]), ...[2, 3, 4].map((n): [number[], number] => [Array(n).fill(F.breit), 0.5 + 0.2 * (n - 1)]), [[F.breit, F.ueblich], 1]];
  const geht = wahl.filter(([b]) => summe(b) + (b.length - 1) * PFEILER + rand(b) <= l + 1e-6 && summe(b) * hoch >= soll - 0.01).map(([b, k]) => ({ b, k: k + 0.25 * (summe(b) * hoch - soll) }));
  return geht.length ? geht.reduce((p, q) => (q.k < p.k - 1e-9 ? q : p)).b : null;
}

/** `zimmerRaumhoch`: auch in den Zimmern Glas bis zum Boden; `wohnenRaumhoch`: nicht in der Kernzone (sprache.ts). */
export function fassadenOrdnen(h: Haus, o: { zimmerRaumhoch: boolean; gel?: Pick<Gelaende, 'neigung' | 'fall' | 'raster' | 'ebene'> | null; alle?: Haus[]; nord: (s: Seite) => number; hinterKueche: (r: Raum, f: Fenster) => boolean }): Set<Fenster> {
  const geordnet = new Set<Fenster>(), k = h.koerper, L = k.laenge, T = k.tiefe, { inLandesnetz } = achsen(k), wohnenRaumhoch = h.gestalt?.wohnenRaumhoch !== false;
  const eg = h.grundrisse.find(g => g.geschoss.name === 'Erdgeschoss')?.geschoss.von ?? 0, boden = mitGelaende(o.gel) ? gelaendeAmHaus(k, o.gel) : null, roh = mitGelaende(o.gel) ? gelaendeAmHaus(k, o.gel, true) : null;
  const fugen = fugenVon(k, (o.alle ?? []).filter(x => x !== h).map(x => x.koerper));
  const insEigene = insHaus(inLandesnetz), mauern = (k.graben ?? []).flatMap(g => g.mauern ?? []).flatMap(w => w.punkte.slice(1).flatMap((b, i) => { const a = w.punkte[i], n = Math.max(1, Math.ceil(Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1]) / 0.2)); return Array.from({ length: n + 1 }, (_, j) => ({ q: insEigene([a.p[0] + ((b.p[0] - a.p[0]) * j) / n, a.p[1] + ((b.p[1] - a.p[1]) * j) / n]), z: a.o + ((b.o - a.o) * j) / n })); }));
  for (const s of SEITEN) {
    const i = lang(s) ? 0 : 1, l = lang(s) ? L : T, mitteVon = (f: Fenster) => (f.a[i] + f.b[i]) / 2, spanne = (f: Fenster): [number, number] => [Math.min(f.a[i], f.b[i]), Math.max(f.a[i], f.b[i])];
    const stuecke: Stueck[] = [];
    /** Was an dieser Fassade fest steht: Mitte und Breite von Türen, Loggien, Küchen- und Badfenstern, Treppenhaus. */
    const fest: { x: number; w: number }[] = [], stelle = (x: number, w: number) => { if (!fest.some(q => Math.abs(q.x - x) < 0.35)) fest.push({ x, w }); };
    for (const g of h.grundrisse) if (!g.dachraum && !g.geschoss.nurNebenraeume) {
      const hoehe = g.geschoss.bis - g.geschoss.von, rand = s === 'vorn' ? g.band.y1 : s === 'hinten' ? g.band.y0 : s === 'ende' ? g.band.x1 : g.band.x0;
      for (const f of [...g.kerne.map(c => c.treppenhaus), ...g.frei].flatMap(r => r.fenster)) if (f.seite === s) stelle(mitteVon(f), breiteVon(f));
      for (const r of g.wohnungen.flatMap(w => w.raeume)) {
        if (r.art === 'loggia' && r.offen?.includes(s)) { const t = r.teile[0], p = i ? [t.y0, t.y1] : [t.x0, t.x1]; stelle((p[0] + p[1]) / 2, p[1] - p[0]); }
        const hier = r.fenster.filter(f => f.seite === s && !f.dach), normal = r.art === 'wohnen' || r.art === 'zimmer' ? hier.filter(f => !f.tuer && !f.kueche) : [];
        for (const f of hier) if (!normal.includes(f)) stelle(mitteVon(f), breiteVon(f));
        if (!normal.length) continue;
        const am = r.teile.filter(t => Math.abs((s === 'vorn' ? t.y1 : s === 'hinten' ? t.y0 : s === 'ende' ? t.x1 : t.x0) - rand) < 0.01).map((t): [number, number] => (i ? [t.y0, t.y1] : [t.x0, t.x1])).sort((p, q) => p[0] - q[0]);
        const strecken = am.reduce<[number, number][]>((v, q) => { const z = v[v.length - 1]; if (z && q[0] - z[1] < 0.02) z[1] = Math.max(z[1], q[1]); else v.push([...q]); return v; }, []);
        // Was vor der Wand steht: die Küchenzeile und der Schrank reichen bis an sie heran.
        const nah = (q: { x0: number; x1: number; y0: number; y1: number }) => (s === 'vorn' ? rand - q.y1 : s === 'hinten' ? q.y0 - rand : s === 'ende' ? rand - q.x1 : q.x0 - rand) < 0.35, quer = (q: { x0: number; x1: number; y0: number; y1: number }, d: number): [number, number] => (i ? [q.y0 - d, q.y1 + d] : [q.x0 - d, q.x1 + d]);
        const belegt: [number, number][] = [...hier.filter(f => !normal.includes(f)).map((f): [number, number] => { const [p, q] = spanne(f); return [p - 0.2, q + 0.2]; }), ...(r.kuecheZeilen ?? []).filter(z => nah(z.r)).map(z => quer(z.r, 0)), ...fugen.filter(f => f.seite === s).map((f): [number, number] => [f.von - 0.2, f.bis + 0.2])];
        const schrank = (r.moebel ?? []).filter(m => m.art === 'schrank' && nah(m.r)).map(m => quer(m.r, 0));
        const raumhoch = r.art === 'wohnen' ? wohnenRaumhoch : o.zimmerRaumhoch && wohnenRaumhoch;
        const hoch = raumhoch ? hoehe - STURZ : Math.max(LOCH.mindestens, Math.min(LOCH.hoch, hoehe - STURZ - LOCH.bruestung));
        for (const [a, b] of ohneIntervalle(strecken, belegt)) {
          const alt = normal.filter(f => mitteVon(f) > a && mitteVon(f) < b);
          if (!alt.length) continue;
          const soll = alt.reduce((t, f) => t + glas(f, hoehe), 0);
          // Neben dem Schrank, wo dort noch genug Wand ist; sonst wie bisher auch davor.
          const frei = ohneIntervalle([[a, b]], schrank).sort((p, q) => q[1] - q[0] - p[1] + p[0])[0], [x0, x1] = frei && breitenFuer(frei[1] - frei[0], soll, hoch) ? frei : [a, b];
          stuecke.push({ g, r, a: x0, b: x1, alt, soll, hoch, unten: hoehe - STURZ - hoch });
        }
      }
    }
    if (!stuecke.length) continue;
    const platten = new Map(h.grundrisse.map(g => [g, (g.plaetze ?? []).filter(p => p.art === 'balkon' && p.seite === s).map(p => spanneVon(p, s))]));
    /**
     * Die Mitte, die `x` am nächsten liegt, von `lo` bis `hi`, an der in keinem dieser Geschosse eine Balkonplatte mitten im Glas endet, wo es geht auch keine
     * weiter oben: dort stehen die Stützen (balkonstuetzen.ts). `x`, wo es keine gibt.
     */
    const nebenPlatte = (gs: Grundriss[], x: number, w: number, lo: number, hi: number): number => {
      const hier = gs.flatMap(g => platten.get(g) ?? []), ueber = [...platten].flatMap(([g, ps]) => (gs.some(q => q.geschoss.von < g.geschoss.von - 0.1) ? ps : []));
      for (const ps of [[...hier, ...ueber], hier]) {
        const gut = (m: number) => !ps.some(p => imGlas(p, [m - w / 2, m + w / 2]));
        if (gut(x)) return x;
        const da = ps.flatMap(([p, q]) => [p + w / 2, q - w / 2, p - w / 2 - NEBEN_PLATTE, q + w / 2 + NEBEN_PLATTE]).filter(m => m >= lo - 1e-6 && m <= hi + 1e-6 && gut(m)).sort((m, n) => Math.abs(m - x) - Math.abs(n - x))[0];
        if (da != null) return da;
      }
      return x;
    };
    // ---- Gleiche Stücke übereinander sind ein Stapel; der höchste Stapel bestimmt die Achsen, die übrigen folgen ihm.
    const stapel: Stapel[] = [];
    for (const q of stuecke) { const da = stapel.find(t => Math.abs(t.a - q.a) < 0.1 && Math.abs(t.b - q.b) < 0.1 && t.stuecke[0].hoch === q.hoch && !t.stuecke.some(x => x.g === q.g)); if (da) da.stuecke.push(q); else stapel.push({ a: q.a, b: q.b, stuecke: [q], breiten: [], x: [] }); }
    stapel.sort((p, q) => q.stuecke.length - p.stuecke.length || p.a - q.a);
    const reihe: { t: Stapel; n: number; x: number; w: number }[] = [], folgt: Stapel[] = [];
    for (const t of stapel) {
      if (reihe.some(q => q.t.a < t.b - 0.3 && q.t.b > t.a + 0.3)) { folgt.push(t); continue; }
      const soll = Math.max(...t.stuecke.map(q => q.soll)), b = breitenFuer(t.b - t.a, soll, t.stuecke[0].hoch);
      if (!b) continue;
      const frei = t.b - t.a - b.reduce((u, x) => u + x, 0), rand = Math.max(b[0] < 1 ? RAND_SCHMAL : RAND, frei / (b.length + 1));
      t.breiten = b; let x = t.a + (b.length > 1 ? Math.min(rand, (frei - (b.length - 1) * PFEILER) / 2) : frei / 2); const p = b.length > 1 ? (frei - 2 * (x - t.a)) / (b.length - 1) : 0;
      b.forEach((w, n) => { reihe.push({ t, n, x: x + w / 2, w }); x += w + p; });
    }
    // Ist ein Geschoss anders geteilt (Erdgeschoss mit Haustür), rücken die Achsen dorthin, wo sie auch vor dessen Räumen Platz haben.
    const enger = new Map<(typeof reihe)[number], [number, number]>();
    for (const q of reihe) {
      const m = q.w < 1 ? RAND_SCHMAL : RAND;
      let v: [number, number] = [q.t.a + m + q.w / 2, q.t.b - m - q.w / 2];
      for (const t of folgt) { const u: [number, number] = [Math.max(v[0], t.a + m + q.w / 2), Math.min(v[1], t.b - m - q.w / 2)]; if (u[1] - u[0] > -1e-6 && Math.min(t.b, q.t.b) - Math.max(t.a, q.t.a) > 0.6 * (t.b - t.a) && reihe.filter(y => y.t === q.t).length === 1) v = u; }
      enger.set(q, v); q.x = Math.max(v[0], Math.min(v[1], q.x));
    }
    // ---- Rhythmus: gleiche Pfeiler, soweit jeder Raum es zulässt; an den Hausecken zählt die Ecke als Rand.
    reihe.sort((p, q) => p.x - q.x);
    for (let n = 0; n < 80; n++) for (const q of reihe) {
      const alle = [...reihe, ...fest] as { x: number; w: number }[];
      const links = Math.max(0, ...alle.filter(y => y !== q && y.x < q.x).map(y => y.x + y.w / 2)), rechts = Math.min(l, ...alle.filter(y => y !== q && y.x > q.x).map(y => y.x - y.w / 2));
      const imRaum = reihe.filter(y => y.t === q.t && y !== q), lo = Math.max(enger.get(q)![0], ...imRaum.filter(y => y.x < q.x).map(y => y.x + y.w / 2 + PFEILER + q.w / 2)), hi = Math.min(enger.get(q)![1], ...imRaum.filter(y => y.x > q.x).map(y => y.x - y.w / 2 - PFEILER - q.w / 2));
      q.x = nebenPlatte(q.t.stuecke.map(y => y.g), Math.max(lo, Math.min(hi, (links + rechts) / 2)), q.w, lo, hi);
    }
    // Auf ganze Zentimeter ab der Hausecke: die Masskette im Grundriss geht sonst nicht auf.
    for (const q of reihe) q.x = cm(q.x);
    for (const t of stapel) t.x = reihe.filter(q => q.t === t).sort((p, q) => p.x - q.x).map(q => q.x);
    for (const t of folgt) {
      const soll = Math.max(...t.stuecke.map(q => q.soll)), hoch = t.stuecke[0].hoch, da = reihe.filter(q => q.x - q.w / 2 >= t.a + RAND_SCHMAL - 1e-6 && q.x + q.w / 2 <= t.b - RAND_SCHMAL + 1e-6);
      if (da.length && da.reduce((u, q) => u + q.w, 0) * hoch >= soll - 0.01) { t.breiten = da.map(q => q.w); t.x = da.map(q => q.x); continue; }
      const b = breitenFuer(t.b - t.a, soll, hoch);
      if (!b) continue;
      // Eigene Breiten, doch auf der nächsten Achse, wo sie Platz hat.
      const summe = b.reduce((u, x) => u + x, 0), p = (t.b - t.a - summe) / (b.length + 1), x = b.map((w, n) => t.a + p * (n + 1) + b.slice(0, n).reduce((u, y) => u + y, 0) + w / 2);
      if (b.length === 1) { const n = [...reihe.map(q => q.x), ...fest.map(q => q.x)].filter(q => q - b[0] / 2 >= t.a + RAND - 1e-6 && q + b[0] / 2 <= t.b - RAND + 1e-6).sort((u, v) => Math.abs(u - x[0]) - Math.abs(v - x[0]))[0]; if (n != null) x[0] = n; }
      if (b.length === 1) x[0] = nebenPlatte(t.stuecke.map(q => q.g), x[0], b[0], t.a + RAND_SCHMAL + b[0] / 2, t.b - RAND_SCHMAL - b[0] / 2);
      t.breiten = b; t.x = x.map(cm);
    }
    // ---- Eintragen, Geschoss für Geschoss, wo es dort hält.
    for (const t of stapel) if (t.x.length) for (const q of t.stuecke) {
      const quer = q.alt[0].a[1 - i], punkt = (x: number): Punkt => (i ? [quer, x] : [x, quer]), lage = { L, T, netz: inLandesnetz, gelaende: (p: Punkt) => (boden ? boden(p) + eg - q.g.geschoss.von : -9) };
      const haelt = (f: Fenster) => {
        const [a, b] = spanne(f), unten = q.unten, z0 = (k.kote ?? 0) + q.g.geschoss.von + unten;
        if (o.hinterKueche(q.r, f) || platten.get(q.g)!.some(p => imGlas(p, [a, b]))) return false;
        if (!boden || !roh) return true;
        const z = gelaendeVor(lage, s, a, b);
        if (z > 0.02 && unten < z + 0.15) return false;
        // Keine Stützmauer und kein aufgeschütteter Boden näher oder höher, als ein Fenster es verträgt (vor-glas.ts).
        if (mauern.some(m => { const v = davor({ seite: s, a, b, unten: z0 }, m.q, L, T); return v != null && v < 3 && zuNah({ seite: s, a, b, unten: z0 }, v - 0.125, m.z); })) return false;
        if (z0 - (k.kote ?? 0) - eg > 3) return true;
        for (let x = a + 0.1; x < b; x += 0.5) for (const w of [0.25, 0.5, 1, 1.5, 2, 2.75]) { const p = inLandesnetz(s === 'vorn' ? [x, T + w] : s === 'hinten' ? [x, -w] : s === 'ende' ? [L + w, x] : [-w, x]), zb = boden(p); if (zb + eg - q.g.geschoss.von - unten > w && zb > roh(p) + 0.02) return false; }
        return true;
      };
      const vorher = q.r.fenster, hoehe = q.g.geschoss.bis - q.g.geschoss.von, licht = (fs: Fenster[]) => fs.reduce((u, f) => u + (f.dach ? f.flaeche : glas(f, hoehe)), 0), nordVorher = nordAnteil(q.r, o.nord);
      /** Trägt die Fenster ein, wenn sie an dieser Stelle halten und der Raum nichts verliert. */
      const eintragen = (xs: number[], breiten: number[]): boolean => {
        const neu = xs.map((x, n): Fenster => ({ a: punkt(x - breiten[n] / 2), b: punkt(x + breiten[n] / 2), seite: s, flaeche: breiten[n] * q.hoch }));
        if (!neu.every(haelt)) return false;
        const nachher = [...vorher.filter(f => !q.alt.includes(f)), ...neu];
        q.r.fenster = nachher;
        const nordNachher = nordAnteil(q.r, o.nord);
        if (licht(nachher) < licht(vorher) - 0.01 || (nordNachher > 0.5 + 1e-6 && nordVorher <= 0.5 + 1e-6) || (nordNachher >= 1 - 1e-6 && nordVorher < 1 - 1e-6)) { q.r.fenster = vorher; return false; }
        for (const f of neu) geordnet.add(f);
        return true;
      };
      if (eintragen(t.x, t.breiten)) continue;
      // Hält es auf diesem Geschoss nicht (mehr Glas nach Norden, eine Mauer davor): ein einzelnes Fenster im kleinsten Format, das genug Glas bringt, auf
      // derselben Achse; dann jedes alte an seiner Stelle im nächsten Format; sonst bleiben die alten, wie sie waren.
      const klemmen = (x: number, w: number) => cm(Math.max(q.a + RAND_SCHMAL + w / 2, Math.min(q.b - RAND_SCHMAL - w / 2, x))), formatFuer = (m2: number) => Object.values(FORMATE).find(w => w * q.hoch >= m2 - 0.01 && w + 2 * RAND_SCHMAL <= q.b - q.a);
      const einzeln = formatFuer(q.soll);
      if (einzeln && [...t.x, (q.a + q.b) / 2].some(x => eintragen([klemmen(nebenPlatte([q.g], klemmen(x, einzeln), einzeln, q.a + RAND_SCHMAL + einzeln / 2, q.b - RAND_SCHMAL - einzeln / 2), einzeln)], [einzeln]))) continue;
      const alt = [...q.alt].sort((f, y) => mitteVon(f) - mitteVon(y)), je = alt.map(f => formatFuer(glas(f, hoehe)));
      if (alt.length > 1 && je.every(w => w != null)) {
        const xs = alt.map((f, n) => klemmen(mitteVon(f), je[n]!));
        if (xs.every((x, n) => !n || x - je[n]! / 2 - xs[n - 1] - je[n - 1]! / 2 >= PFEILER - 1e-6)) eintragen(xs, je as number[]);
      }
    }
  }
  return geordnet;
}
