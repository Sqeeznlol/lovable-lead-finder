/**
 * Misst Wege, Zufahrt, Rampe und Tiefgarage eines fertigen Projekts nach (26. Dezember), ohne die Funktionen zu fragen, die sie gelegt
 * haben (wegnetz.ts, weg.ts, garage.ts): nur an den Linien, Flächen und Höhen, die der Lageplan zeichnet, am Grundstück und am Gelände des
 * Bundes. Für die Freigabe (freigabe.ts).
 *
 *   weg     jeder gezeichnete Weg liegt in seiner ganzen Breite auf dem eigenen Land, ausser auf den letzten Metern vor der Strasse, läuft durch kein
 *           Haus, hat ein Höhenprofil, steigt neben den Treppen höchstens 6 % und liegt höchstens 1.00 m unter und, über seine ganze Breite, 1.50 m
 *           über dem gewachsenen Gelände; jede Stufe ist höchstens 17.5 cm hoch; keine Stützmauer steht auf ihm, auf dem Vorplatz, in einem
 *           Parkfeld oder auf einem Sitzplatz; wo zwei Wege übereinanderliegen, liegen sie gleich hoch; neben der Haustür ist höchstens 1.50 m aufgeschüttet
 *   rampe   Zufahrt und Rampe liegen auf dem eigenen Land und in keinem Haus, steigen höchstens 15 % (auf den ersten 5 m 8 %), gehen ohne Knick
 *           und ohne Stufe ineinander über, biegen nirgends enger als mit 5.35 m Radius in der Mitte, und über der Fahrbahn bleiben am Tor 2.30 m;
 *           die Decke der Garage liegt unter dem Boden
 *
 *   boeschung  wo das neue Gelände steiler als 1:1 und steiler als das gewachsene ist, steht eine gezeichnete Stützmauer
 *              zwei Mauern stehen sich über dem tieferen Boden nie näher als licht 0.80 m gegenüber, eine Mauer und eine Hauswand auch nicht;
 *              keine Mauer steht als Ring von weniger als 1.20 m Weite da, und keine bricht ab, solange der Boden daneben noch um 0.40 m springt
 *   erde       vor den Fenstern und Loggien einer Wohnung steht keine Stützmauer licht näher als 0.80 m und keine höher über der Unterkante, als sie davor steht;
 *              dasselbe gilt für alles Aufgeschüttete
 *
 * Toleranzen: 5 cm, wie in der Freigabe; Flächen 0.15 m² (ein Streifen von 1 cm auf 15 m).
 */
import { enthaelt, flaecheMass, gemeinsam, ohne, weite, type Flaeche, type Punkt } from './geometrie';
import { ansicht, fassadeLage } from './projekt/ansicht';
import { gelaendeAmHaus, gelaendeHoehe } from './projekt/ort';
import type { Bauprojekt } from './projekt/typen';
import type { Eingang } from './projekt/aussen';
import type { Stuetzmauer, Variante } from './typen';

export interface AussenGrund { regel: 'weg' | 'rampe' | 'boeschung' | 'erde'; satz: string }
/** Dieselben Grenzen wie im Text der Studie, hier von Hand geschrieben: eine geänderte Zahl dort soll auffallen. */
const SOLL = { weg: 0.06, stufe: 0.175, ab: 1.0, auf: 1.5, breite: 1.2, fahrt: 0.15, einfahrt: { bis: 5, neigung: 0.08 }, radius: 5.35, licht: 2.3, vorStrasse: 2.5, mauer: 0.25, schlitz: 0.8, glas: 0.8, luecke: 0.15, absatz: 0.4, ring: 1.2 } as const;
const TOL = 0.05, FLAECHE = 0.15, /** Auf 0.25 m gemessen: 1:1 und ein Stellriemen von 8 cm. */ STEIL = 1.32;
const zahl = (n: number) => n.toFixed(2), l2 = (a: Punkt, b: Punkt) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** Ein Streifen je Abschnitt eines Linienzugs, ohne die Ecken aussen: die prüft ein Kreis aus zwölf Punkten. */
function streifen(zug: Punkt[], b: number): Flaeche {
  return zug.slice(1).flatMap((q, i): Flaeche => { const p = zug[i], l = l2(p, q); if (l < 1e-6) return []; const n: Punkt = [(-(q[1] - p[1]) / l) * (b / 2), ((q[0] - p[0]) / l) * (b / 2)]; return [[[[p[0] - n[0], p[1] - n[1]], [q[0] - n[0], q[1] - n[1]], [q[0] + n[0], q[1] + n[1]], [p[0] + n[0], p[1] + n[1]]]]]; });
}
const quadrat = (p: Punkt, r: number): Flaeche => [[[[p[0] - r, p[1] - r], [p[0] + r, p[1] - r], [p[0] + r, p[1] + r], [p[0] - r, p[1] + r]]]];
const winkel = (a: Punkt, b: Punkt) => Math.atan2(b[1] - a[1], b[0] - a[0]), diff = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

/**
 * Wo eine Böschung steiler als 1:1 ohne Mauer steht: alle 0.50 m um Wege, Felder und Häuser je ein Schritt von 0.25 m nach Osten und nach
 * Norden. Zurück kommen die steilste Stelle und ihre Zahl.
 */
export function steileBoeschungen(p: Bauprojekt, v: Variante): { neigung: number; anzahl: number } {
  const k = p.haeuser[0]?.koerper, gel = v.ort?.gelaende, graben = k?.graben ?? [];
  if (!k || k.kote == null || !gel || !graben.length) return { neigung: 0, anzahl: 0 };
  const ohne: { q: Punkt; m: number }[] = [];
  const neu = gelaendeAmHaus(k, gel), alt = gelaendeAmHaus(k, gel, true), ring = p.garage?.unterirdisch ? p.garage.rampe.ring : null, zu: Flaeche = [...p.haeuser.map(h => [h.koerper.geschosse[0].umriss]), ...(ring ? [[ring]] : [])];
  const strecken = graben.flatMap(g => g.mauern ?? []).flatMap(w => w.punkte.slice(1).map((q, i): [Punkt, Punkt] => [w.punkte[i].p, q.p])), mauerBei = (q: Punkt) => strecken.some(([a, b]) => { const l = l2(a, b) || 1, t = Math.max(0, Math.min(1, ((q[0] - a[0]) * (b[0] - a[0]) + (q[1] - a[1]) * (b[1] - a[1])) / l ** 2)); return Math.hypot(a[0] + (b[0] - a[0]) * t - q[0], a[1] + (b[1] - a[1]) * t - q[1]) < 0.6; });
  // Auf einer Treppe sind Stufen kein Absatz, auch gewendelte nicht.
  const stufen = (p.aussen?.eingaenge ?? []).flatMap(e => (e.profil?.treppen ?? []).map(t => ({ zug: e.profil!.punkte.filter(x => x.s >= t.von - 0.35 && x.s <= t.bis + 0.35).map(x => x.p), h: e.breite / 2 + TOL }))), aufStufen = (q: Punkt) => stufen.some(t => t.zug.slice(1).some((b, i) => strecke(q, t.zug[i], b).d <= t.h));
  const da = new Set<number>(), S = 0.25, REIHE = 2 ** 24;
  for (const f of [...graben.flatMap(g => g.wege ?? []), ...p.haeuser.map(h => h.koerper)]) {
    const r = Math.hypot(f.laenge, f.tiefe) / 2 + 3.5;
    for (let x = Math.ceil((f.mitte[0] - r) * 2); x <= (f.mitte[0] + r) * 2; x++) for (let y = Math.ceil((f.mitte[1] - r) * 2); y <= (f.mitte[1] + r) * 2; y++) da.add(x * REIHE + y);
  }
  for (const n of da) {
    const zeile = Math.round(n / REIHE), x = zeile / 2, y = (n - zeile * REIHE) / 2, q: Punkt = [x, y], z = neu(q), nb = ([[x + S, y], [x, y + S]] as Punkt[]).map(o => ({ o, z: neu(o) })).filter(k => Math.abs(k.z - z) / S > STEIL);
    if (!nb.length || enthaelt(zu, q)) continue;
    const z0 = alt(q);
    for (const { o, z: z1 } of nb) {
      if (enthaelt(zu, o)) continue;
      const m = Math.abs(z1 - z) / S;
      if (m > Math.abs(alt(o) - z0) / S + 0.4 && !(aufStufen(q) && aufStufen(o)) && !mauerBei([(q[0] + o[0]) / 2, (q[1] + o[1]) / 2])) ohne.push({ q: [(q[0] + o[0]) / 2, (q[1] + o[1]) / 2], m });
    }
  }
  // Eine einzelne Stelle ist das Ende einer Mauer oder ein Stellriemen; zwei nebeneinander sind eine Böschung. Beide Schritte vom selben Punkt
  // sind eine Stelle.
  const da2 = ohne.filter(a => ohne.some(b => l2(a.q, b.q) > 0.2 && l2(a.q, b.q) < 0.8));
  return { neigung: Math.max(0, ...da2.map(a => a.m)), anzahl: da2.length };
}

const strecke = (q: Punkt, a: Punkt, b: Punkt): { d: number; t: number } => { const l = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2, t = l < 1e-9 ? 0 : Math.max(0, Math.min(1, ((q[0] - a[0]) * (b[0] - a[0]) + (q[1] - a[1]) * (b[1] - a[1])) / l)); return { d: weite(a[0] + (b[0] - a[0]) * t - q[0], a[1] + (b[1] - a[1]) * t - q[1]), t }; };
/** Die engste Stelle eines Wegs zwischen den Stützmauern, die auf ihm stehen, über seine ganze gezeichnete Breite, alle 0.10 m gemessen. */
export function freieBreite(zug: Punkt[], breite: number, mauern: Stuetzmauer[]): number {
  const stuecke = mauern.flatMap(w => w.punkte.slice(1).map((q, i): [Punkt, Punkt] => [w.punkte[i].p, q.p])), steht = (q: Punkt) => stuecke.some(([a, b]) => strecke(q, a, b).d < SOLL.mauer / 2);
  let eng = breite;
  zug.slice(1).forEach((b, i) => {
    const a = zug[i], l = l2(a, b);
    for (let s = 0; l > 0.01 && s <= l; s += 0.1) {
      let lauf = 0, best = 0;
      for (let t = -breite / 2 + 0.01; t <= breite / 2 - 0.01 + 1e-9; t += 0.02) { const q: Punkt = [a[0] + ((b[0] - a[0]) * s - (b[1] - a[1]) * t) / l, a[1] + ((b[1] - a[1]) * s + (b[0] - a[0]) * t) / l]; if (steht(q)) lauf = 0; else best = Math.max(best, lauf += 0.02); }
      eng = Math.min(eng, best);
    }
  });
  return eng;
}
/** Der engste Schlitz zwischen zwei Stützmauern: vom Rand der einen quer über den tieferen Boden zur anderen, alle 0.10 m gefragt; null, wo keiner 0.40 m lang ist. */
export function schlitz(mauern: Stuetzmauer[], boden: (q: Punkt) => number): { licht: number; tief: number; lang: number } | null {
  const st = mauern.flatMap(w => w.punkte.slice(1).map((q, i) => ({ a: w.punkte[i], b: q, l: l2(w.punkte[i].p, q.p) }))).filter(s => s.l > 0.05);
  let licht = Infinity, tief = 0, n = 0;
  for (const s of st) for (let t = 0.05; t < s.l; t += 0.1) {
    const e: Punkt = [(s.b.p[0] - s.a.p[0]) / s.l, (s.b.p[1] - s.a.p[1]) / s.l], p: Punkt = [s.a.p[0] + e[0] * t, s.a.p[1] + e[1] * t], o = s.a.o + ((s.b.o - s.a.o) * t) / s.l;
    let eng: { d: number; tief: number } | null = null;
    for (const v of [1, -1]) for (let d = SOLL.mauer; !eng && d < SOLL.schlitz + SOLL.mauer; d += 0.05) for (const r of st) {
      const bei = (x: number): Punkt => [p[0] - v * e[1] * x, p[1] + v * e[0] * x], k = strecke(bei(d), r.a.p, r.b.p);
      if (r === s || k.d > 0.04 || Math.abs((r.b.p[0] - r.a.p[0]) * e[0] + (r.b.p[1] - r.a.p[1]) * e[1]) < 0.7 * r.l) continue;
      const m = boden(bei(d / 2)), hoch = Math.min(o, r.a.o + (r.b.o - r.a.o) * k.t) - m;
      if (hoch > 0.28) { eng = { d, tief: hoch }; break; }
    }
    if (eng) { n++; licht = Math.min(licht, eng.d - SOLL.mauer); tief = Math.max(tief, eng.tief); }
  }
  // Jede Stelle zählt von beiden Mauern her.
  return n >= 8 ? { licht, tief, lang: n / 20 } : null;
}
/**
 * Wo eine Stützmauer abbricht, während der Boden weiter springt (neunte Abnahme, 27. Dezember: neben der Ecke eines Parkfelds stand die Erde auf 0.2 bis 0.65 m bis 1.84 m
 * hoch ohne Mauer; `steileBoeschungen` lässt jede Mauer in 0.60 m Umkreis gelten). Um jedes Ende einer Mauer alle 0.10 m gefragt: ein Absatz über 0.40 m gilt nur als
 * gehalten, wenn quer zu ihm eine Mauer steht, längs höchstens 5 cm weit weg. `zaehlt`: ob der Schritt von a nach b gefragt ist. Zurück kommt die längste Lücke, null ohne.
 */
export function mauerLuecke(mauern: Stuetzmauer[], boden: (q: Punkt) => number, gewachsen: (q: Punkt) => number, zaehlt: (a: Punkt, b: Punkt) => boolean): { lang: number; hoch: number; wo: Punkt } | null {
  const S = 0.1, UM = 1.4, stuecke = mauern.flatMap(w => w.punkte.slice(1).map((q, i): [Punkt, Punkt] => [w.punkte[i].p, q.p])).filter(([a, b]) => l2(a, b) > 0.02);
  // An einem Knick derselben Mauer steht ihre Ecke, auch auf der Aussenseite.
  const knicke = mauern.flatMap(w => w.punkte.slice(1, -1).map(q => q.p));
  const gehalten = (q: Punkt, n: Punkt) => knicke.some(k => l2(k, q) < 0.3) || stuecke.some(([a, b]) => {
    const l = l2(a, b), e: Punkt = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], s = (q[0] - a[0]) * e[0] + (q[1] - a[1]) * e[1], quer = Math.abs((q[0] - a[0]) * e[1] - (q[1] - a[1]) * e[0]);
    // Dicht daneben hält jede Mauer; weiter weg (die Linie ist geglättet) nur eine, die dem Absatz entlangläuft.
    return s > -TOL && s < l + TOL && quer < (Math.abs(n[0] * e[1] - n[1] * e[0]) > 0.7 ? 0.45 : SOLL.luecke + SOLL.mauer / 2);
  });
  const hoehen = new Map<string, number>(), z = (i: number, j: number) => { const n = `${i} ${j}`; let h = hoehen.get(n); if (h === undefined) hoehen.set(n, h = boden([i * S, j * S])); return h; };
  const offen = new Map<string, { q: Punkt; d: number }>();
  for (const w of mauern) for (const e of [w.punkte[0].p, w.punkte[w.punkte.length - 1].p]) {
    const r = Math.ceil(UM / S), ci = Math.round(e[0] / S), cj = Math.round(e[1] / S);
    for (let i = ci - r; i <= ci + r; i++) for (let j = cj - r; j <= cj + r; j++) for (const [di, dj] of [[1, 0], [0, 1]] as const) {
      const name = `${i} ${j} ${di}`, a: Punkt = [i * S, j * S], b: Punkt = [(i + di) * S, (j + dj) * S], q: Punkt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      if (offen.has(name) || Math.abs(z(i + di, j + dj) - z(i, j)) < SOLL.absatz || !zaehlt(a, b) || Math.abs(gewachsen(b) - gewachsen(a)) > SOLL.absatz / 2) continue;
      // Die Richtung quer zum Absatz, aus dem Gefälle über 0.40 m ringsum.
      const gx = z(i + 2, j) - z(i - 2, j) + z(i + 2, j + dj) - z(i - 2, j + dj), gy = z(i, j + 2) - z(i, j - 2) + z(i + di, j + 2) - z(i + di, j - 2), l = Math.hypot(gx, gy) || 1;
      if (!gehalten(q, [gx / l, gy / l])) offen.set(name, { q, d: Math.abs(z(i + di, j + dj) - z(i, j)) });
    }
  }
  // Stellen, die sich berühren, sind eine Lücke; so lang wie ihre grösste Ausdehnung.
  const rest = [...offen.values()], aus: { lang: number; hoch: number; wo: Punkt }[] = [];
  while (rest.length) {
    const teil = [rest.pop()!];
    for (let n = 0; n < teil.length; n++) for (let k = rest.length - 1; k >= 0; k--) if (l2(teil[n].q, rest[k].q) < 0.16) teil.push(...rest.splice(k, 1));
    aus.push({ lang: Math.max(...teil.map(a => Math.max(...teil.map(b => l2(a.q, b.q))))), hoch: Math.max(...teil.map(q => q.d)), wo: teil[0].q });
  }
  const best = aus.sort((a, b) => b.lang - a.lang)[0];
  return best && best.lang >= SOLL.luecke ? best : null;
}
/** Der engste Spalt zwischen einer Stützmauer und einer Hauswand, der tiefere Boden dazwischen (neunte Abnahme: 0.1 bis 0.34 m breit, bis 1.36 m tief), alle 0.10 m gefragt; null, wo keiner 0.40 m lang ist. */
export function spaltAmHaus(mauern: Stuetzmauer[], haeuser: Flaeche, boden: (q: Punkt) => number): { licht: number; tief: number; lang: number } | null {
  const waende = haeuser.flatMap(v => v[0].map((a, i): [Punkt, Punkt] => [a, v[0][(i + 1) % v[0].length]])).filter(([a, b]) => l2(a, b) > 0.1);
  let licht = Infinity, tief = 0, n = 0;
  for (const w of mauern) w.punkte.slice(1).forEach((b, i) => {
    const a = w.punkte[i], l = l2(a.p, b.p);
    for (let s = 0.05; s < l; s += 0.1) {
      const p: Punkt = [a.p[0] + ((b.p[0] - a.p[0]) * s) / l, a.p[1] + ((b.p[1] - a.p[1]) * s) / l], o = a.o + ((b.o - a.o) * s) / l;
      if (enthaelt(haeuser, p)) continue;
      const nah = waende.map(([c, e]) => ({ c, e, ...strecke(p, c, e) })).filter(x => x.t > 0 && x.t < 1 && x.d > SOLL.mauer / 2 + 0.03 && x.d < SOLL.schlitz + SOLL.mauer / 2 && Math.abs((x.e[0] - x.c[0]) * (b.p[0] - a.p[0]) + (x.e[1] - x.c[1]) * (b.p[1] - a.p[1])) > 0.7 * l * l2(x.c, x.e)).sort((x, y) => x.d - y.d)[0];
      if (!nah) continue;
      const f: Punkt = [nah.c[0] + (nah.e[0] - nah.c[0]) * nah.t, nah.c[1] + (nah.e[1] - nah.c[1]) * nah.t], m = o - boden([f[0] + (p[0] - f[0]) * 0.3, f[1] + (p[1] - f[1]) * 0.3]);
      if (m > 0.28) { n++; licht = Math.min(licht, nah.d - SOLL.mauer / 2); tief = Math.max(tief, m); }
    }
  });
  return n >= 4 ? { licht, tief, lang: n / 10 } : null;
}
/** Was den Fenstern und Loggien eines Hauses zu nahe steht: Stützmauern und Aufgeschüttetes, gemessen von der gezeichneten Ansicht aus. Je Fassade die ärgste Stelle. */
export function vorDenFenstern(p: Bauprojekt, v: Variante): { haus: string; seite: string; was: 'eine Stützmauer' | 'Aufschüttung'; weit: number; hoch: number }[] {
  const gel = v.ort?.gelaende, aus: ReturnType<typeof vorDenFenstern> = [];
  if (!gel) return aus;
  const punkte = (p.haeuser[0]?.koerper.graben ?? []).flatMap(g => g.mauern ?? []).flatMap(w => w.punkte.slice(1).flatMap((b, i) => { const a = w.punkte[i], n = Math.max(1, Math.ceil(l2(a.p, b.p) / 0.1)); return Array.from({ length: n + 1 }, (_, k) => ({ p: [a.p[0] + ((b.p[0] - a.p[0]) * k) / n, a.p[1] + ((b.p[1] - a.p[1]) * k) / n] as Punkt, o: a.o + ((b.o - a.o) * k) / n })); }));
  for (const h of p.haeuser) if (h.koerper.kote != null) {
    const neu = gelaendeAmHaus(h.koerper, gel), alt = gelaendeAmHaus(h.koerper, gel, true), eg = h.grundrisse.find(g => g.geschoss.name === 'Erdgeschoss')?.geschoss.von ?? 0;
    for (const s of ['vorn', 'hinten', 'anfang', 'ende'] as const) {
      const a = ansicht(h, s, p.wand ?? 0.4, gel), l = fassadeLage(h, s);
      let best: (typeof aus)[number] | null = null;
      const zu = (was: 'eine Stützmauer' | 'Aufschüttung', weit: number, hoch: number) => { if (!best || hoch - weit > best.hoch - best.weit) best = { haus: h.name, seite: a.richtung, was, weit, hoch }; };
      for (const f of [...a.fenster.filter(x => !x.treppe), ...a.loggien]) {
        for (const { p: q, o } of punkte) { const u = (q[0] - l.o[0]) * l.d[0] + (q[1] - l.o[1]) * l.d[1], w = (q[0] - l.o[0]) * l.n[0] + (q[1] - l.o[1]) * l.n[1] - SOLL.mauer / 2, hoch = o - h.koerper.kote! - eg - f.z0; if (u > f.u0 && u < f.u1 && w > -SOLL.mauer && w < 3 && hoch > (w < SOLL.glas - TOL ? 0.15 + TOL : Math.max(0.15, w) + TOL)) zu('eine Stützmauer', w, hoch); }
        for (let u = f.u0 + 0.1; u < f.u1; u += 0.4) for (let w = 0.25; w < 3; w += 0.25) { const q: Punkt = [l.o[0] + u * l.d[0] + w * l.n[0], l.o[1] + u * l.d[1] + w * l.n[1]], z = neu(q), hoch = z - eg - f.z0; if (hoch > w + TOL && z > alt(q) + TOL && !p.haeuser.some(k => k !== h && enthaelt([[k.koerper.geschosse[0].umriss]], q))) zu('Aufschüttung', w, hoch); }
      }
      if (best) aus.push(best);
    }
  }
  return aus;
}
/** Wie viel zwei Wege in ihrer Breite auf verschiedener Höhe übereinanderliegen, m² und Meter, in Feldern von 0.10 m aus ihren Höhenprofilen. */
export function wegeUebereinander(a: Eingang, b: Eingang): { m2: number; hoch: number } {
  const teile = (e: Eingang) => (e.profil?.punkte ?? []).slice(1).map((q, i) => { const o = e.profil!.punkte[i], r = e.breite / 2; return { a: o.p, b: q.p, l: (q.p[0] - o.p[0]) ** 2 + (q.p[1] - o.p[1]) ** 2, za: o.z, zb: q.z, x0: Math.min(o.p[0], q.p[0]) - r, x1: Math.max(o.p[0], q.p[0]) + r, y0: Math.min(o.p[1], q.p[1]) - r, y1: Math.max(o.p[1], q.p[1]) + r }; });
  type Teil = ReturnType<typeof teile>[number];
  const bei = (l: Teil[], breite: number, q: Punkt): number | null => { let d = breite / 2 - TOL, z: number | null = null; for (const t of l) { if (q[1] < t.y0 || q[1] > t.y1) continue; const bx = t.b[0] - t.a[0], by = t.b[1] - t.a[1], s = t.l < 1e-9 ? 0 : Math.max(0, Math.min(1, ((q[0] - t.a[0]) * bx + (q[1] - t.a[1]) * by) / t.l)), m = weite(t.a[0] + bx * s - q[0], t.a[1] + by * s - q[1]); if (m < d) { d = m; z = t.za + (t.zb - t.za) * s; } } return z; };
  const A = teile(a), B = teile(b);
  let n = 0, hoch = 0;
  if (!A.length || !B.length) return { m2: 0, hoch };
  // Nur, wo beide liegen können (Lachen, acht Eingänge: über den ganzen Weg gefragt brauchte das zwei Drittel der Rechenzeit der Studie).
  const von = (P: Teil[], Q: Teil[], x: 'x0' | 'y0') => Math.max(Math.min(...P.map(t => t[x])), Math.min(...Q.map(t => t[x]))), bis = (P: Teil[], Q: Teil[], x: 'x1' | 'y1') => Math.min(Math.max(...P.map(t => t[x])), Math.max(...Q.map(t => t[x])));
  for (let x = von(A, B, 'x0'), x1 = bis(A, B, 'x1'); x <= x1; x += 0.1) {
    const la = A.filter(t => x >= t.x0 && x <= t.x1), lb = la.length ? B.filter(t => x >= t.x0 && x <= t.x1) : [];
    if (lb.length) for (let y = von(la, lb, 'y0'), y1 = bis(la, lb, 'y1'); y <= y1; y += 0.1) { const za = bei(la, a.breite, [x, y]), zb = za == null ? null : bei(lb, b.breite, [x, y]); if (za != null && zb != null && Math.abs(za - zb) > SOLL.stufe + 0.025) { n++; hoch = Math.max(hoch, Math.abs(za - zb)); } }
  }
  return { m2: n / 100, hoch };
}

export function aussenPruefen(p: Bauprojekt, v: Variante): AussenGrund[] {
  const aus: AussenGrund[] = [], a = p.aussen, land = v.baufeld.grundstueck, haeuser: Flaeche = v.koerper.map(k => [k.geschosse.find(g => g.art === 'voll')?.umriss ?? k.geschosse[0].umriss]);
  if (!a) return aus;
  const gel = v.ort?.gelaende, roh = (q: Punkt) => gelaendeHoehe(gel, q);
  const weg = (satz: string) => aus.push({ regel: 'weg', satz }), rampe = (satz: string) => aus.push({ regel: 'rampe', satz });
  // Wie viel einer Fläche neben dem eigenen Land liegt, m²; vor der Strasse darf sie hinaus.
  const daneben = (f: Flaeche, enden: Punkt[]) => f.reduce((s, t) => s + flaecheMass(ohne([t], land, ...enden.map(e => quadrat(e, SOLL.vorStrasse)))), 0);

  for (const e of a.eingaenge) {
    if (!e.weg) { if (e.ohne) weg(`${e.haus}: zur Haustür führt kein Weg.`); continue; }
    const ziel = e.weg[e.weg.length - 1], f = streifen(e.weg, e.breite), neben = daneben(f, [ziel]) + e.weg.slice(1, -1).filter(q => l2(q, ziel) > SOLL.vorStrasse).reduce((s, q) => s + Array.from({ length: 12 }, (_, i): Punkt => [q[0] + (e.breite / 2 - TOL) * Math.cos((i * Math.PI) / 6), q[1] + (e.breite / 2 - TOL) * Math.sin((i * Math.PI) / 6)]).filter(x => !enthaelt(land, x)).length, 0);
    if (e.breite < SOLL.breite - 1e-6) weg(`${e.haus}: der Weg ist nur ${zahl(e.breite)} m breit, verlangt sind ${zahl(SOLL.breite)} m.`);
    if (neben > FLAECHE) weg(`${e.haus}: der Weg liegt nicht in seiner ganzen Breite auf dem eigenen Land.`);
    // Vor der Haustür beginnt er am eigenen Haus: dort darf sein Rand die Fassade berühren.
    const imHaus = flaecheMass(gemeinsam(streifen(e.weg, Math.min(1.2, e.breite)), haeuser));
    if (imHaus > FLAECHE) weg(`${e.haus}: der Weg läuft durch ein Haus.`);
    if (!gel || roh(ziel) == null) continue;
    const z = e.profil?.punkte ?? [];
    if (z.length < 2 && e.laenge > 1) { weg(`${e.haus}: der Weg hat kein Höhenprofil.`); continue; }
    const treppe = (s0: number, s1: number) => e.profil!.treppen.some(t => s1 > t.von + 1e-6 && s0 < t.bis - 1e-6);
    let steil = 0, ab = 0, auf = 0;
    z.forEach((q, i) => {
      const g = roh(q.p); if (g != null) { ab = Math.max(ab, g - q.z); auf = Math.max(auf, q.z - g); }
      // Am talseitigen Rand liegt das Gelände am tiefsten: aufgeschüttet wird dort am meisten.
      for (const o of [z[i - 1], z[i + 1]]) if (o && l2(o.p, q.p) > 0.05) for (const v of [1, -1]) { const l = l2(o.p, q.p), h = roh([q.p[0] - (v * (o.p[1] - q.p[1]) * e.breite) / 2 / l, q.p[1] + (v * (o.p[0] - q.p[0]) * e.breite) / 2 / l]); if (h != null) auf = Math.max(auf, q.z - h); }
      // Um eine Ecke des gezeichneten Wegs ist er länger als die Luftlinie zwischen zwei Punkten, um eine spitze viel länger.
      if (i && !treppe(z[i - 1].s, q.s)) { const o = z[i - 1], l = Math.max(l2(o.p, q.p), ...e.weg!.slice(1, -1).map(c => l2(o.p, c) + l2(c, q.p)).filter(x => x <= 1.02 * (q.s - o.s))); if (l > 0.05) steil = Math.max(steil, Math.abs(q.z - z[i - 1].z) / l); }
    });
    if (steil > SOLL.weg + 0.003) weg(`${e.haus}: der Weg steigt neben den Treppen bis ${Math.round(steil * 100)} %, höchstens ${SOLL.weg * 100} %.`);
    if (ab > SOLL.ab + TOL) weg(`${e.haus}: der Weg liegt bis ${zahl(ab)} m unter dem Gelände, höchstens ${zahl(SOLL.ab)} m.`);
    if (auf > SOLL.auf + TOL) weg(`${e.haus}: der Weg liegt bis ${zahl(auf)} m über dem Gelände, höchstens ${zahl(SOLL.auf)} m.`);
    for (const t of e.profil?.treppen ?? []) if (t.hoehe / t.stufen > SOLL.stufe + 0.002) weg(`${e.haus}: die Stufen der Aussentreppe sind ${Math.round((t.hoehe / t.stufen) * 1000) / 10} cm hoch, höchstens ${SOLL.stufe * 100} cm.`);
  }

  // Stützmauern stehen neben Weg, Vorplatz und Parkfeld, nie darauf (siebte Abnahme: 0.70 von 1.20 m frei vor der Haustür).
  const k0m = p.haeuser[0]?.koerper, mauern = (k0m?.graben ?? []).flatMap(q => q.mauern ?? []), aufMauer = mauern.flatMap(w => w.punkte.slice(1).flatMap((q, i): Punkt[] => { const o = w.punkte[i].p, n = Math.max(1, Math.ceil(l2(o, q.p) / 0.1)); return Array.from({ length: n + 1 }, (_, j): Punkt => [o[0] + ((q.p[0] - o[0]) * j) / n, o[1] + ((q.p[1] - o[1]) * j) / n]); }));
  if (mauern.length) {
    for (const e of a.eingaenge) if (e.weg) {
      const eng = freieBreite(e.weg, e.breite, mauern);
      if (eng < e.breite - 0.08) weg(`${e.haus}: eine Stützmauer steht im Weg, frei bleiben ${zahl(eng)} von ${zahl(e.breite)} m.`);
      if (aufMauer.some(q => enthaelt(e.vorplatz, q))) weg(`${e.haus}: auf dem Vorplatz steht eine Stützmauer.`);
    }
    if ((a.park?.felder ?? []).some(f => aufMauer.filter(q => enthaelt([[f]], q)).length > 2)) weg('In einem Parkfeld steht eine Stützmauer.');
    // Alle 0.10 m ein Punkt, 5 cm vom Rand: ab drei davon steht sie darauf (zehnte Abnahme).
    for (const g of a.gaerten) { const n = aufMauer.filter(q => enthaelt(g.sitzplatz, q) && !randNah(g.sitzplatz, q)).length; if (n > 2) weg(`${g.nr}: auf dem Sitzplatz steht eine Stützmauer, ${zahl(n / 10)} m lang.`); }
  }
  a.eingaenge.forEach((e, i) => { for (const o of a.eingaenge.slice(0, i)) { const u = wegeUebereinander(o, e); if (u.m2 > 0.1) weg(`Die Wege zu ${o.haus} und ${e.haus} liegen auf ${zahl(u.m2)} m² übereinander, bis ${zahl(u.hoch)} m verschieden hoch.`); } });
  if (k0m?.kote != null && gel && k0m.graben?.length) {
    const neu = gelaendeAmHaus(k0m, gel), alt = gelaendeAmHaus(k0m, gel, true);
    for (const e of a.eingaenge) { let auf = 0; for (let x = -3; x <= 3; x += 0.25) for (let y = -3; y <= 3; y += 0.25) { const q: Punkt = [e.tuer[0] + x, e.tuer[1] + y]; if (Math.hypot(x, y) <= 3 && enthaelt(land, q) && !enthaelt(haeuser, q)) auf = Math.max(auf, neu(q) - alt(q)); } if (auf > SOLL.auf + TOL) weg(`${e.haus}: neben der Haustür ist ${zahl(auf)} m aufgeschüttet, höchstens ${zahl(SOLL.auf)} m.`); }
  }

  const hang = steileBoeschungen(p, v);
  if (hang.anzahl) aus.push({ regel: 'boeschung', satz: `Neben Wegen und Feldern steht eine Böschung mit ${Math.round(hang.neigung * 100)} % ohne Stützmauer, höchstens 100 %.` });

  // Eine Mauer, die sich auf weniger als 1.20 m Weite schliesst, umfasst ein Loch oder einen Haufen (zehnte Abnahme: 0.56 m weit, 0.85 m hoch).
  for (const w of mauern) { const d = Math.max(...w.punkte.map(a => Math.max(...w.punkte.map(b => l2(a.p, b.p))))); if (d < SOLL.ring && w.laenge > 1.6 * d) aus.push({ regel: 'boeschung', satz: `Eine Stützmauer steht als Ring von ${zahl(d)} m Weite im Garten, ${zahl(w.hoehe)} m hoch.` }); }
  if (k0m?.kote != null && gel && mauern.length > 0) { const s = schlitz(mauern, q => gelaendeAmHaus(k0m, gel)(q) + k0m.kote!); if (s) aus.push({ regel: 'boeschung', satz: `Zwei Stützmauern stehen sich auf ${zahl(s.lang)} m nur ${zahl(s.licht)} m gegenüber, dazwischen ${zahl(s.tief)} m tief: ein Schlitz unter ${zahl(SOLL.schlitz)} m.` }); }
  if (k0m?.kote != null && gel && mauern.length > 0) {
    const kote = k0m.kote, neu = gelaendeAmHaus(k0m, gel), alt = gelaendeAmHaus(k0m, gel, true), fuss: Flaeche = p.haeuser.map(h => [h.koerper.geschosse[0].umriss]), ring = a.park?.unterirdisch ? a.park.rampe.ring : null, zu: Flaeche = [...fuss, ...(ring ? [[ring]] : [])];
    const stufen = a.eingaenge.flatMap(e => (e.profil?.treppen ?? []).map(t => ({ zug: e.profil!.punkte.filter(x => x.s >= t.von - 0.35 && x.s <= t.bis + 0.35).map(x => x.p), h: e.breite / 2 + TOL })));
    // Zwei Stellen auf derselben Treppe sind Stufen. Neben ihr zählt der Absatz: dort war ein Loch in der Mauer nicht zu sehen (zehnte Abnahme).
    const aufStufen = (q: Punkt) => stufen.some(t => t.zug.slice(1).some((b, i) => strecke(q, t.zug[i], b).d <= t.h));
    const l = mauerLuecke(mauern, neu, alt, (a, b) => !enthaelt(zu, a) && !enthaelt(zu, b) && !(aufStufen(a) && aufStufen(b)));
    if (l) aus.push({ regel: 'boeschung', satz: `Eine Stützmauer bricht ab, der Boden springt daneben auf ${zahl(l.lang)} m ohne Mauer um ${zahl(l.hoch)} m.` });
    const s = spaltAmHaus(mauern, fuss, q => neu(q) + kote);
    if (s) aus.push({ regel: 'boeschung', satz: `Zwischen einer Stützmauer und der Hauswand bleibt auf ${zahl(s.lang)} m ein Spalt von ${zahl(s.licht)} m, ${zahl(s.tief)} m tief: verlangt sind ${zahl(SOLL.schlitz)} m, sonst aufgefüllt.` });
  }
  for (const f of vorDenFenstern(p, v)) aus.push({ regel: 'erde', satz: `${f.haus}, ${f.seite}: vor einem Fenster steht ${f.was} ${zahl(Math.max(0, f.weit))} m davor und ${zahl(f.hoch)} m über seiner Unterkante, verlangt sind ${zahl(SOLL.glas)} m Abstand und nie mehr Höhe als Abstand.` });

  const g = a.park, r = g?.rampe.koerper, zug = g?.zufahrtProfil ?? [];
  if (!g) return aus;
  if (g.zufahrt.length) {
    const f = g.zufahrt.map((q): Flaeche[number] => [q]), enden = zug.length && v.baufeld.grenze.some(x => x.art !== 'nachbar' && strecke(zug[0].p, x.a, x.b).d < SOLL.vorStrasse) ? [zug[0].p] : [];
    // In den Strassenraum darf ihre schräge Kante hinaus, über die Zufahrt eines Nachbarn nicht: dort endet sie an der Grenze (Maur, 1.3 m²).
    // Vorplätze vor Feldern an der Strasse gehören dazu und liegen ganz auf dem Land.
    if (daneben(f, enden) > 0.4) rampe('Die Zufahrt liegt nicht ganz auf dem eigenen Land.');
    if (flaecheMass(gemeinsam(f, haeuser)) > FLAECHE) rampe('Die Zufahrt läuft durch ein Haus.');
  }
  let s = 0;
  zug.slice(1).forEach((q, i) => {
    const l = l2(zug[i].p, q.p), n = l > 0.05 ? Math.abs(q.z - zug[i].z) / l : 0, hoechst = s < SOLL.einfahrt.bis - 0.6 ? SOLL.einfahrt.neigung : SOLL.fahrt;
    if (n > hoechst + 0.005) rampe(`Die Zufahrt steigt ${zahl(s)} m nach der Strasse ${Math.round(n * 100)} %, höchstens ${Math.round(hoechst * 100)} %.`);
    s += l;
  });
  // Enger als ein Auto fährt: über je 2.5 m Weg davor und danach der Radius des Kreises durch drei Punkte.
  const bogen = (i: number) => { let j = i, k = i; while (j > 0 && l2(zug[j].p, zug[i].p) < 2.5) j--; while (k < zug.length - 1 && l2(zug[k].p, zug[i].p) < 2.5) k++; const [A, B, C] = [zug[j].p, zug[i].p, zug[k].p], q = Math.abs((B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0])); return q < 1e-6 || l2(A, B) < 1.5 || l2(B, C) < 1.5 ? Infinity : (l2(A, B) * l2(B, C) * l2(A, C)) / (2 * q); };
  const eng = Math.min(Infinity, ...zug.map((_, i) => bogen(i)));
  if (eng < SOLL.radius - 0.6) rampe(`Die Zufahrt biegt mit ${zahl(eng)} m Radius, ein Auto braucht ${zahl(SOLL.radius)} m.`);
  if (!g.unterirdisch) return dedupe(aus);

  if (!r || !g.rampe.ring) { rampe('Die Tiefgarage hat keine gezeichnete Rampe.'); return dedupe(aus); }
  if (daneben([[g.rampe.ring]], []) > FLAECHE) rampe('Die Rampe liegt nicht ganz auf dem eigenen Land.');
  if (flaecheMass(gemeinsam([[g.rampe.ring]], haeuser)) > FLAECHE) rampe('Die Rampe läuft durch ein Haus.');
  for (const e of a.eingaenge) if (e.weg && flaecheMass(gemeinsam([[g.rampe.ring]], streifen(e.weg, e.breite))) > 4 * FLAECHE) rampe(`${e.haus}: der Weg zur Haustür läuft über die offene Rampe.`);
  const pk = r.punkte, steil = Math.max(...pk.slice(1).map((q, i) => Math.abs(q.z - pk[i].z) / (l2(pk[i].p, q.p) || 1)));
  if (steil > SOLL.fahrt + 0.005) rampe(`Die Rampe steigt ${Math.round(steil * 100)} %, höchstens ${SOLL.fahrt * 100} %.`);
  const sohle = v.koerper[0]?.kote != null ? p.haeuser[0]?.koerper.garage?.sohle : null, unten = pk[pk.length - 1].z;
  if (Math.abs(unten - r.tor.unten) > TOL || (sohle != null && Math.abs(unten - sohle) > TOL)) rampe('Die Rampe endet nicht auf dem Boden der Garage.');
  if (r.tor.licht < SOLL.licht - 1e-6) rampe(`Das Tor der Garage ist ${zahl(r.tor.licht)} m hoch, verlangt sind ${zahl(SOLL.licht)} m.`);
  // Am Kopf: gleiche Höhe, gleiche Richtung.
  const ende = zug[zug.length - 1];
  if (ende && l2(ende.p, r.kopf) > 0.3) rampe('Zwischen Zufahrt und Rampe liegt eine Lücke.');
  else if (ende) {
    if (Math.abs(ende.z - pk[0].z) > TOL) rampe(`Zwischen Zufahrt und Rampe liegt eine Stufe von ${zahl(Math.abs(ende.z - pk[0].z))} m.`);
    if (zug.length > 1 && diff(winkel(zug[zug.length - 2].p, ende.p), winkel(r.kopf, r.fuss)) > (14 * Math.PI) / 180) rampe('Die Zufahrt stösst mit einem Knick auf die Rampe.');
  }
  // Die Decke der Garage liegt unter dem neuen Gelände, neben den Häusern alle rund 2 m gemessen.
  const k0 = p.haeuser[0]?.koerper;
  if (gel && sohle != null && k0?.kote != null && g.umriss.length) {
    const neu = gelaendeAmHaus(k0, gel), [A, B, , D] = g.umriss, nx = Math.max(2, Math.ceil(l2(A, B) / 2)), ny = Math.max(2, Math.ceil(l2(A, D) / 2)), decke = sohle + SOLL.licht + 0.25;
    let frei = 0;
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) { const q: Punkt = [A[0] + ((B[0] - A[0]) * i) / nx + ((D[0] - A[0]) * j) / ny, A[1] + ((B[1] - A[1]) * i) / nx + ((D[1] - A[1]) * j) / ny]; if (enthaelt(haeuser, q) || enthaelt([[g.rampe.ring]], q)) continue; frei = Math.max(frei, decke - neu(q) - k0.kote); }
    if (frei > TOL) rampe(`Die Decke der Tiefgarage liegt bis ${zahl(frei)} m über dem Boden.`);
  }
  return dedupe(aus);
}
const randNah = (f: Flaeche, q: Punkt) => f.some(v => v.some(r => r.some((a, i) => strecke(q, a, r[(i + 1) % r.length]).d < TOL)));
const dedupe = (l: AussenGrund[]) => l.filter((g, i) => l.findIndex(x => x.satz === g.satz) === i);
