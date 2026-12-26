/**
 * Was nach dem Setzen der Räume übrig bleibt, und die Türen, die dabei nicht aufgehen.
 *
 * Der Umriss hat schräge Kanten, die Räume sind Rechtecke: dazwischen blieben Flächen, die der Grundriss schwarz zeichnete,
 * als wären sie Mauer (Q22 im 4. Obergeschoss und im Dachgeschoss, Prüfung vom 24. Dezember 2026). Sie gehören hier dem
 * Raum daneben. Wo keiner daneben liegt, ist es ein Hohlraum, und so steht es im Plan.
 */
import { abstandPunktStrecke, flaecheMass, gemeinsam, mitAbstand, ohne, ohneNah, vereint, vieleckMass, type Flaeche, type Punkt } from '@/lib/architekt/geometrie';
import { istBad, nasszelle, tuerPlatz, ueberdeckt, type Stehen } from './zeile-bad';
import { raumGeht } from './zeile-gang';
import { stehtFrei, tuerFrei, type Hoch } from './zeile-kopf';
import { beschneiden, drinnen, mass, WOHNEN_HOECHST, zusammen, ZM, type Oben, type ZRaum, type ZRaumArt, type ZTuer } from './zeile-plan';
import { STIEGE, stiegeBreite, stiegeLaenge, stiegeMasse, type ZStiege } from './zeile-stiege';

const schwer = (r: Punkt[]): Punkt => [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length];
const kanten = (r: Punkt[]) => r.map((a, i) => ({ a, b: r[(i + 1) % r.length] }));
const dicker = (r: Punkt[], d: number) => kanten(r).map(k => ({ ...k, abstand: d }));
const imKern = (r: ZRaum) => r.art === 'treppenhaus' || r.art === 'lift' || r.art === 'zugang' || r.art === 'velo';
/** Wer Restflächen zuerst bekommt: Wohnräume vor Dielen, Dielen vor Nebenräumen. Eine Treppe wächst nie. */
const RANG: ZRaumArt[] = ['wohnen', 'laden', 'zimmer', 'reduit', 'diele', 'bad', 'dusche'];
// Eine Funktion, kein Wert: zeile-plan.ts lädt diese Datei, und im Browser steht WOHNEN_HOECHST beim Laden noch nicht da.
const hoechst = (): Partial<Record<ZRaumArt, number>> => ({ wohnen: WOHNEN_HOECHST, laden: 200, zimmer: 34, reduit: 9, diele: 22, bad: 9, dusche: 6 });

export function resteFuellen(ring: Punkt[], raeume: ZRaum[]): void {
  // Ein Dielenzipfel unter 1.5 m², den die Schräge übrig liess, ist kein Raum: er gehört dem Zimmer daneben.
  for (let i = raeume.length - 1; i >= 0; i--) if (raeume[i].art === 'diele' && raeume[i].m2 < 1.5) raeume.splice(i, 1);
  const feste = raeume.filter(r => r.art !== 'entree');
  // Ein Estrich oder Veloraum weicht der Wohnung daneben samt der Wand dazwischen (Q22: 6 cm zu breit, und kein Plan galt).
  for (const r of feste) if (r.art === 'velo') {
    const an = feste.filter(x => x.whg != null && gemeinsam([[x.umriss]], [[r.umriss]]).length);
    if (!an.length) continue;
    const frei2 = an.reduce<Flaeche>((f, x) => mitAbstand(ohneNah(f, x.umriss), dicker(x.umriss, ZM.trenn)), [[r.umriss]]).sort((x, y) => vieleckMass(y) - vieleckMass(x))[0];
    if (frei2 && vieleckMass(frei2) > r.m2 * 0.8) { r.umriss = frei2[0]; r.m2 = mass(frei2[0]); }
  }
  const wand = (x: ZRaum | null, y: ZRaum) => (imKern(y) ? ZM.kernwand + 0.01 : x && x.whg === y.whg ? ZM.leicht : ZM.trenn);
  const frei = (x: ZRaum | null, y: ZRaum[]): Flaeche => y.reduce<Flaeche>((f, r) => (f.length ? mitAbstand(ohneNah(f, r.umriss), dicker(r.umriss, wand(x, r))) : f), [[ring]]);
  // Übrig ist, was weiter als eine Wand von jedem Raum liegt und mindestens 0.30 m breit ist.
  const rest: Flaeche = feste.reduce<Flaeche>((f, r) => (f.length ? mitAbstand(ohneNah(f, r.umriss), dicker(r.umriss, (imKern(r) ? ZM.kernwand : ZM.trenn / 2) + 0.02)) : f), [[ring]]);
  const stuecke = rest.filter(v => vieleckMass(v) > 0.25 && mitAbstand([v], dicker(v[0], 0.15)).length).sort((a, b) => vieleckMass(b) - vieleckMass(a));
  for (const v of stuecke) {
    const s = v[0], m0 = mass(s);
    // Wie lang ein Raum an der Restfläche liegt: Punkte entlang seiner Kanten, eine Wand weiter aussen.
    const beruehrt = (r: ZRaum) => {
      let l = 0;
      for (const { a, b } of kanten(r.umriss)) {
        const d = Math.hypot(b[0] - a[0], b[1] - a[1]), n: Punkt = [(b[1] - a[1]) / (d || 1), -(b[0] - a[0]) / (d || 1)];
        for (let t = 0.05; t < d; t += 0.1) if (drinnen(s, [a[0] + ((b[0] - a[0]) * t) / d + n[0] * 0.2, a[1] + ((b[1] - a[1]) * t) / d + n[1] * 0.2])) l += 0.1;
      }
      return l;
    };
    const an = feste.filter(r => RANG.includes(r.art) && (r.whg != null || r.art === 'laden')).map(r => ({ r, l: beruehrt(r) }))
      // An einer Schräge berührt ihn ein Zwickel nur mit seiner kurzen Seite (Z081: 0.5 m an 0.4 m²).
      .filter(x => x.l >= Math.min(0.85, 0.6 * Math.sqrt(m0)) && mass(x.r.umriss) + m0 <= (hoechst()[x.r.art] ?? 0))
      .sort((x, y) => RANG.indexOf(x.r.art) - RANG.indexOf(y.r.art) || y.l - x.l).map(x => x.r);
    let zu = false;
    for (const wer of an) {
      const vor = mass(wer.umriss), teile = ohne(frei(wer, feste.filter(r => r !== wer)), [[wer.umriss]]).filter(x => flaecheMass(ohne([x], [[s]])) < flaecheMass([x]) - 0.05);
      const neu = zusammen([wer.umriss, ...teile.map(x => x[0])]);
      // Ein Raum, der dabei in zwei Stücke zerfiele, bekommt sie nicht; dann der nächste daneben.
      if (mass(neu) > vor + 0.1 && (!raumGeht(wer.umriss, []) || raumGeht(neu, []))) { wer.umriss = neu; wer.m2 += mass(neu) - vor; zu = true; break; }
    }
    if (!zu && m0 > 0.6) raeume.push({ art: 'hohl', name: 'Hohlraum', umriss: s, m2: m0, flaechenart: 'VF', whg: null });
  }
}

/** Kürzeste Entfernung zweier Umrisse, die sich nicht überdecken; ab `genug` hört die Suche auf. */
function entfernt(a: Punkt[], b: Punkt[], genug: number): number {
  const box = (r: Punkt[]) => [Math.min(...r.map(p => p[0])), Math.min(...r.map(p => p[1])), Math.max(...r.map(p => p[0])), Math.max(...r.map(p => p[1]))], x = box(a), y = box(b);
  if (x[0] > y[2] + genug || y[0] > x[2] + genug || x[1] > y[3] + genug || y[1] > x[3] + genug) return genug;
  let m = genug;
  for (const [r, s] of [[a, b], [b, a]]) for (const p of r) for (let i = 0; i < s.length; i++) m = Math.min(m, abstandPunktStrecke(p, s[i], s[(i + 1) % s.length]));
  return m;
}
/** Wer von zwei Räumen der Wand weicht: der grössere Wohnraum vor dem Zimmer, eine Diele vor dem Bad; was zum Treppenhaus gehört, weicht nie. */
const WEICHT: ZRaumArt[] = ['velo', 'laden', 'wohnen', 'zimmer', 'reduit', 'diele', 'dusche', 'bad'];
/**
 * Zwischen zwei Räumen steht immer eine Wand. Die Suche rechnet in Streifen, und wo ein Raum neben der Diele weiter in die Tiefe reicht,
 * stiess er an sie ohne Wand oder mit einer halben (174 von 235 Grundrissen, gefunden am 25. Dezember 2026 an Z061). Hier weicht der
 * weniger empfindliche der beiden um ihre Stärke.
 */
export function waendeSichern(raeume: ZRaum[]): void {
  const alle = raeume.filter(r => r.art !== 'entree' && r.art !== 'treppe');
  alle.forEach((x, i) => alle.slice(i + 1).forEach(y => {
    if (imKern(x) && imKern(y)) return;
    const soll = imKern(x) || imKern(y) ? ZM.kernwand : x.whg === y.whg ? ZM.leicht : ZM.trenn;
    if (entfernt(x.umriss, y.umriss, soll) > soll - 0.02) return;
    const rang = (r: ZRaum) => (imKern(r) ? 99 : WEICHT.indexOf(r.art)), wer = rang(x) <= rang(y) ? x : y, rest = mitAbstand(ohneNah([[wer.umriss]], (wer === x ? y : x).umriss), dicker((wer === x ? y : x).umriss, soll)).map(v => v[0]).sort((a, b) => mass(b) - mass(a))[0];
    if (rest) { wer.m2 += mass(rest) - mass(wer.umriss); wer.umriss = rest; }
  }));
}
/**
 * Was am fertigen Geschoss zwischen Wänden noch voll wäre, dicker als jede Wand: ein Schacht für Leitungen, kein Mauerblock (Z081, 1.5 m²
 * neben dem Podest; Abnahme vom 25. Dezember 2026). Klein und schräg, wie er ist, gibt er keinen Raum mehr her; das hat `resteFuellen` versucht.
 */
export function schaechteSetzen(g: { innen: Punkt[]; raeume: ZRaum[]; nischen?: { umriss: Punkt[] }[] }): void {
  const fest = g.raeume.filter(r => r.art !== 'entree' && r.art !== 'treppe'), nischen = (g.nischen ?? []).map(x => x.umriss);
  // Zuerst reicht der Eingang bis an die Aussenwand: neben ihm blieb ein Streifen von 0.36 m als doppelte Mauer stehen (Z098).
  for (const e of fest.filter(r => r.art === 'zugang')) {
    const luft = [...fest.filter(r => r !== e).map(r => r.umriss), ...nischen].reduce<Flaeche>((f, r) => (f.length ? mitAbstand(ohneNah(f, r), dicker(r, ZM.kernwand + 0.01)) : f), [[g.innen]]);
    if (!ohne(luft, [[e.umriss]]).some(v => vieleckMass(v) > 0.25 && mitAbstand([v], dicker(v[0], 0.1)).length)) continue;
    // Das Stück, das ihn schon überdeckt: zwei Flächen, die sich nur an einer Kante berühren, bleiben beim Vereinen getrennt.
    const neu = zusammen([e.umriss, ...luft.filter(v => flaecheMass(gemeinsam([v], [[e.umriss]])) > 0.1).map(v => v[0])]);
    if (mass(neu) > mass(e.umriss) + 0.2 && raumGeht(neu, [])) { e.umriss = neu; e.m2 = mass(neu); }
  }
  // Ein Hohlraum unter einem Quadratmeter ist im Plan dasselbe.
  for (const r of fest) if (r.art === 'hohl') { r.art = 'schacht'; r.name = 'Schacht'; }
  const da = [...fest.map(r => r.umriss), ...(g.nischen ?? []).map(x => x.umriss), ...g.raeume.filter(r => r.art === 'treppe').map(r => r.umriss)];
  const rest = da.reduce<Flaeche>((f, r) => (f.length ? mitAbstand(ohneNah(f, r), dicker(r, ZM.leicht)) : f), [[g.innen]]);
  for (const v of rest) {
    // Nur, was mindestens 0.24 m breit ist: die Fuge in einer Wand, die daran anschliesst, bleibt Wand.
    const kern = mitAbstand([v], dicker(v[0], 0.12));
    if (!kern.length) continue;
    const schmal = kern.reduce<Flaeche>((f, k) => (f.length ? mitAbstand(ohne(f, [k]), dicker(k[0], 0.125)) : f), [v]);
    for (const x of ohne([v], schmal)) if (vieleckMass(x) > 0.12) g.raeume.push({ art: 'schacht', name: 'Schacht', umriss: x[0], m2: vieleckMass(x), flaechenart: 'VF', whg: null });
  }
}

export const NEBENRAEUME: ZRaumArt[] = ['bad', 'dusche', 'reduit'];
/** Die beiden Räume an einer Tür; null, wo sie auf einer Seite gegen eine Wand oder in eine Ecke ginge. */
function anbei(raeume: ZRaum[], t: ZTuer): [ZRaum, ZRaum] | null {
  const raum = (p: Punkt) => raeume.find(r => r.art !== 'entree' && r.art !== 'treppe' && drinnen(r.umriss, p));
  const l = Math.hypot(t.b[0] - t.a[0], t.b[1] - t.a[1]) || 1, d: Punkt = [(t.b[0] - t.a[0]) / l, (t.b[1] - t.a[1]) / l], n: Punkt = [-d[1], d[0]];
  // Beidseits auf der ganzen Breite, dicht an der Wand und 0.5 m davor: sonst steht man hinter der Tür an der Fassade.
  const an = (s: number) => { const r = [0.05, l / 2, l - 0.05].flatMap(x => [t.wand / 2 + 0.06, 0.5].map(w => raum([t.a[0] + d[0] * x + n[0] * s * w, t.a[1] + d[1] * x + n[1] * s * w]))); return r[0] && r.every(x => x === r[0]) ? r[0] : null; };
  const x = an(1), y = an(-1);
  return x && y && x !== y ? [x, y] : null;
}
export const hatTuer = (raeume: ZRaum[], tueren: ZTuer[], r: ZRaum) => tueren.some(t => !!anbei(raeume, t)?.includes(r));
/**
 * Türen, die an der Fassade oder in einer Ecke enden, fallen weg, unter dem Dach auch jede ohne Stehhöhe (`hoch`); jeder Raum ohne
 * Tür bekommt eine zum nächsten Raum seiner Wohnung, wo sie Platz hat.
 */
export function tuerenRichten(raeume: ZRaum[], tueren: ZTuer[], hoch: Hoch | null = null): ZTuer[] {
  const seiten = (t: ZTuer) => (hoch && !tuerFrei(t, hoch) ? null : anbei(raeume, t));
  // Hauseingang und Wohnungstüren sitzen in dickeren Wänden: die setzt der Plan selbst.
  const gut = tueren.filter(t => t.wand > ZM.leicht + 1e-6 || seiten(t));
  const hat = (r: ZRaum) => gut.some(t => { const s = seiten(t); return !!s && s.includes(r); });
  for (const r of [...raeume].filter(x => x.whg != null && (x.art === 'zimmer' && x.name !== 'Galerie' || x.name === 'Estrich' || x.art === 'wohnen' || x.art === 'diele' || NEBENRAEUME.includes(x.art))).sort((a, b) => Number(b.art === 'diele') - Number(a.art === 'diele'))) {
    if (hat(r)) continue;
    let best: { t: ZTuer; wert: number } | null = null;
    for (const { a, b } of kanten(r.umriss)) {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]), breite = NEBENRAEUME.includes(r.art) ? 0.7 : 0.8;
      if (l < breite + 0.1) continue;
      const d: Punkt = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n: Punkt = [d[1] * (ZM.leicht / 2), -d[0] * (ZM.leicht / 2)];
      for (let x = 0.1; x + breite <= l - 0.05; x += 0.1) {
        const t: ZTuer = { a: [a[0] + d[0] * x + n[0], a[1] + d[1] * x + n[1]], b: [a[0] + d[0] * (x + breite) + n[0], a[1] + d[1] * (x + breite) + n[1]], auf: 1, wand: ZM.leicht };
        const s = seiten(t);
        if (!s) continue;
        const zu = s.find(y => y !== r)!;
        if (zu.whg !== r.whg || NEBENRAEUME.includes(zu.art)) continue;
        // Von der Diele zuerst, dann vom Wohnen, nur ein Bad auch vom Zimmer; am liebsten nahe einer Ecke.
        const wert = (zu.art === 'diele' || zu.name === 'Galerie' ? 0 : zu.art === 'wohnen' ? 10 : r.art === 'zimmer' ? 40 : 20) + Math.min(x, l - x - breite);
        if (!best || wert < best.wert) best = { t, wert };
      }
    }
    if (best) gut.push(best.t);
  }
  return gut;
}

/**
 * Die Tür eines Bads sitzt, wo daneben WC, Lavabo und Dusche oder Wanne Platz haben: in der Mitte einer kurzen Wand nimmt sie beide
 * Ecken (509 von 2'475 Wohnungen ohne ganzes Bad, 25. Dezember 2026). Sie rückt an derselben Wand, sonst an eine andere desselben
 * Nachbarn, sonst zu einem anderen Raum der Wohnung; das einzige Bad nie an ein Zimmer, durch das man sonst müsste. `fassade`: wo kein
 * Lavabo steht. Geht es nur so, geht sie in die Diele auf statt ins Bad, wo sie dort keiner anderen Tür in die Quere kommt. `kueche`: hat mit diesen Türen noch jede Küche ihre Wand?
 */
export function badTueren(raeume: ZRaum[], tueren: ZTuer[], fassade: (m: Punkt) => boolean, hoch: Hoch | null = null, kueche: (tueren: ZTuer[]) => boolean = () => true, stehen: Stehen | null = null): ZTuer[] {
  // Dieselben Geschosse kommen in der Suche hundertfach wieder.
  const text = (r: Punkt[]) => r.map(p => `${Math.round(p[0] * 200)},${Math.round(p[1] * 200)}`).join(' '), key = `${raeume.map(r => `${r.art}${r.whg}${text(r.umriss)}`).join('|')}|${tueren.map(t => `${text([t.a, t.b])}${t.auf}`).join('|')}|${hoch ? hoch.map(text).join('/') : ''}|${stehen?.key ?? ''}|${raeume.filter(r => r.art === 'bad' || r.art === 'dusche').map(r => kanten(r.umriss).map(k => Number(fassade([(k.a[0] + k.b[0]) / 2, (k.a[1] + k.b[1]) / 2]))).join('')).join('|')}`;
  let x = BADTUEREN.get(key);
  if (!x) { if (BADTUEREN.size > 5000) BADTUEREN.clear(); x = badTuerenSuchen(raeume, tueren, fassade, hoch, kueche, stehen); BADTUEREN.set(key, x); }
  return x;
}
const BADTUEREN = new Map<string, ZTuer[]>();
function badTuerenSuchen(raeume: ZRaum[], tueren: ZTuer[], fassade: (m: Punkt) => boolean, hoch: Hoch | null, kueche: (tueren: ZTuer[]) => boolean, stehen: Stehen | null): ZTuer[] {
  let out = tueren;
  for (const r of raeume.filter(x => x.whg != null && (x.art === 'bad' || x.art === 'dusche'))) {
    if (istBad(nasszelle(r, out, fassade, stehen))) continue;
    const eigene = out.filter(t => anbei(raeume, t)?.includes(r));
    if (eigene.length !== 1) continue;
    const alt = eigene[0], zuvor = anbei(raeume, alt)!.find(y => y !== r)!, andere = out.filter(t => t !== alt), am: Punkt = [(alt.a[0] + alt.b[0]) / 2, (alt.a[1] + alt.b[1]) / 2];
    const kann: { t: ZTuer; wert: number }[] = [], einzig = !raeume.some(x => x !== r && x.whg === r.whg && x.art === 'bad');
    for (const breite of [Math.hypot(alt.b[0] - alt.a[0], alt.b[1] - alt.a[1]), 0.7]) for (const { a, b } of kanten(r.umriss)) {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l < breite + 0.1) continue;
      const d: Punkt = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n: Punkt = [d[1] * (ZM.leicht / 2), -d[0] * (ZM.leicht / 2)], N = Math.max(1, Math.ceil((l - breite - 0.1) / 0.1));
      for (let i = 0; i <= N; i++) for (const [dreh, hinaus] of [[false, false], [true, false], [false, true], [true, true]] as const) {
        const x = 0.05 + ((l - breite - 0.1) * i) / N, p: Punkt = [a[0] + d[0] * x + n[0], a[1] + d[1] * x + n[1]], q: Punkt = [p[0] + d[0] * breite, p[1] + d[1] * breite], t: ZTuer = dreh ? { a: q, b: p, auf: hinaus ? 1 : -1, wand: ZM.leicht } : { a: p, b: q, auf: hinaus ? -1 : 1, wand: ZM.leicht };
        const s = anbei(raeume, t);
        if (!s || !s.includes(r) || hoch && !tuerFrei(t, hoch)) continue;
        const zu = s.find(y => y !== r)!;
        if (zu.whg !== r.whg || NEBENRAEUME.includes(zu.art) || zu.art === 'zimmer' && zu.name !== 'Galerie' && zu !== zuvor && einzig) continue;
        if (hinaus) {
          const frei = zu.art === 'diele' ? tuerPlatz(zu.umriss, t) : null;
          if (!frei || !frei.every(e => drinnen(zu.umriss, e) || zu.umriss.some((w, j) => abstandPunktStrecke(e, w, zu.umriss[(j + 1) % zu.umriss.length]) < 0.1)) || andere.some(o => { const x = tuerPlatz(zu.umriss, o); return !!x && ueberdeckt(x, frei, 0.03); })) continue;
        }
        // Nie in oder dicht neben einer anderen Tür.
        if (andere.some(o => Math.min(abstandPunktStrecke(o.a, p, q), abstandPunktStrecke(o.b, p, q), abstandPunktStrecke(p, o.a, o.b), abstandPunktStrecke(q, o.a, o.b)) < 0.1)) continue;
        kann.push({ t, wert: (zu === zuvor ? 0 : zu.art === 'diele' ? 5 : zu.art === 'wohnen' ? 20 : 40) + Math.hypot((p[0] + q[0]) / 2 - am[0], (p[1] + q[1]) / 2 - am[1]) + (dreh ? 0.01 : 0) + (hinaus ? 10 : 0) + (breite < 0.75 ? 0.02 : 0) });
      }
    }
    const neu = kann.sort((x, y) => x.wert - y.wert).find(({ t }) => { const alle = [...andere, t], zu = anbei(raeume, t)!.find(y => y !== r)!; return istBad(nasszelle(r, alle, fassade, stehen)) && raumGeht(r.umriss, alle) && (raumGeht(zu.umriss, alle) || !raumGeht(zu.umriss, out)) && (zu.art !== 'wohnen' || kueche(alle) || !kueche(out)); });
    if (neu) out = out.map(t => (t === alt ? neu.t : t));
  }
  return out;
}

const kasten = ([a, b, c, d]: [number, number, number, number]): Punkt[] => [[a, b], [c, b], [c, d], [a, d]];
const RICHTUNGEN: Punkt[] = [[0, 1], [0, -1], [1, 0], [-1, 0]];
/**
 * Eine Treppe, die oben nirgends ankommt, kommt weg, und ihre Fläche geht zurück an den Raum, in dem oder aus dem sie geschnitten war. Bis
 * zum 25. Dezember 2026 blieb sie stehen und führte gegen die Decke (Z012 und Z038, «Mit Zustimmung»). Zurück kommt die Wohnfläche, m²;
 * null, wo der Raum nicht zu finden ist.
 */
export function treppeEntfernen(g: { raeume: ZRaum[]; tueren: ZTuer[] }, t: ZRaum, hoch: Hoch | null): number | null {
  const m = schwer(t.umriss), r = t.vorher
    ? g.raeume.filter(x => x.whg === t.whg && x.flaechenart === 'HNF').map(x => ({ x, f: flaecheMass(gemeinsam([[x.umriss]], [[t.vorher!]])) })).filter(y => y.f > 0.9 * mass(y.x.umriss)).sort((a, b) => b.f - a.f)[0]?.x
    : g.raeume.find(x => x.whg === t.whg && x.flaechenart === 'HNF' && drinnen(x.umriss, m));
  if (!r) return null;
  const mehr = t.vorher ? mass(t.vorher) - mass(r.umriss) : t.m2;
  if (t.vorher) r.umriss = t.vorher;
  r.m2 += mehr;
  g.raeume = g.raeume.filter(x => x !== t);
  // Ihr eigener Zugang vom Gang fällt mit ihr weg: er führte sonst durch die Wand in das Zimmer.
  if (t.vorher) g.tueren = tuerenRichten(g.raeume, g.tueren.filter(q => !q.ohneBlatt || !anbeiTreppe(q, t)), hoch);
  return mehr;
}
const anbeiTreppe = (q: ZTuer, t: ZRaum) => t.umriss.some((a, i) => abstandPunktStrecke([(q.a[0] + q.b[0]) / 2, (q.a[1] + q.b[1]) / 2], a, t.umriss[(i + 1) % t.umriss.length]) < q.wand);
/**
 * Eine Treppe zur Galerie, wo im mittleren Streifen keine Platz hat, die oben mündet: zuerst frei im Wohnen an einer Wand,
 * sonst als gerader Lauf aus einem Zimmer am Gang geschnitten. Ohne sie wäre das zweite Dachgeschoss gerechnet und nicht erreichbar.
 * Gesetzt wird die Treppe mit Lauf, Richtung und Stufen (zeile-stiege.ts): unten kommt man vor die erste, oben hinter die letzte Stufe.
 */
export function treppeZurGalerie(raeume: ZRaum[], tueren: ZTuer[], { ring: oben, hoch: stehen, hoehe }: Oben, neben: ZRaum | null = null, hoch: Hoch | null = null): ZTuer[] {
  type K = [number, number, number, number];
  /** `k`: die Läufe, und wo die Treppe zwischen Wänden liegt, der Platz davor; `wege`: die Richtungen, die es dort gibt. */
  type Ort = { r: ZRaum; k: K; wert: number; wege: ZStiege[]; tuer?: ZTuer; rest?: Punkt[] };
  // Die besten Lagen zuerst; genommen wird die erste, neben der man noch überall hinkommt (zeile-gang.ts).
  const orte: Ort[] = [], nimm = (o: Ort) => { if (orte.length > 4000) { orte.sort((x, y) => y.wert - x.wert); orte.length = 400; } orte.push(o); };
  const A = STIEGE.antritt, quer = (ts: ZTuer[], k: K) => ts.some(t => { const m: Punkt = [(t.a[0] + t.b[0]) / 2, (t.a[1] + t.b[1]) / 2]; return m[0] > k[0] - 1 && m[0] < k[2] + 1 && m[1] > k[1] - 1 && m[1] < k[3] + 1; });
  const ou = oben.map(p => p[0]), ov = oben.map(p => p[1]), o4: K = [Math.min(...ou), Math.min(...ov), Math.max(...ou), Math.max(...ov)];
  // Mit einer zweiten Treppe liegt jede auf ihrer Seite, möglichst weit von der ersten.
  const gross = mass(oben) > 80 && !neben, weit = (k: K) => { if (!neben) return 0; const m = schwer(neben.umriss); return Math.hypot((k[0] + k[2]) / 2 - m[0], (k[1] + k[3]) / 2 - m[1]); };
  const innen = (r: Punkt[], k: K, e = 0.02) => [[k[0] + e, k[1] + e], [k[2] - e, k[1] + e], [k[2] - e, k[3] - e], [k[0] + e, k[3] - e]].every(q => drinnen(r, q as Punkt));
  // Erst die Ecken und das umschliessende Rechteck, dann die Flächen: das Beschneiden kostet hundertmal mehr. `l`: nur die Läufe, sie allein brauchen oben ein Loch.
  const passt = (r: ZRaum, k: K, l: K) => { const m = (k[2] - k[0]) * (k[3] - k[1]), n = (l[2] - l[0]) * (l[3] - l[1]); if ((Math.min(l[2], o4[2]) - Math.max(l[0], o4[0])) * (Math.min(l[3], o4[3]) - Math.max(l[1], o4[1])) < 0.98 * n || l[0] > o4[2] || l[1] > o4[3]) return false; return innen(r.umriss, k) && innen(oben, l) && stehtFrei(kasten(l), stehen) && mass(beschneiden(r.umriss, ...k)) > m - 0.02 && mass(beschneiden(oben, ...l)) > 0.98 * n; };
  // Die Mitte der Seite, an der die erste Stufe liegt.
  const fuss = (l: K, d: Punkt): Punkt => [d[0] ? (d[0] > 0 ? l[0] : l[2]) : (l[0] + l[2]) / 2, d[1] ? (d[1] > 0 ? l[1] : l[3]) : (l[1] + l[3]) / 2];
  const formen = ([2, 1] as const).map(n => { const m = stiegeMasse(hoehe, n); return { m, b: stiegeBreite(m), l: stiegeLaenge(m) }; });
  for (const r of raeume.filter(x => x.whg != null && x.whg !== neben?.whg && (x.art === 'wohnen' && x.m2 >= 24 || x.art === 'zimmer' && x.m2 >= 16))) {
    const us = r.umriss.map(p => p[0]), vs = r.umriss.map(p => p[1]), frei = r.art === 'wohnen';
    for (const f of frei ? formen : formen.slice(1)) for (const lang of [false, true]) {
      // Frei im Raum sind es nur die Läufe; aus einem Zimmer geschnitten kommt der Platz vor der ersten Stufe dazu.
      const b = lang ? f.l + (frei ? 0 : A) : f.b, t = lang ? f.b : f.l + (frei ? 0 : A);
      for (let u = Math.min(...us); u + b <= Math.max(...us) + 1e-6; u += 0.05) for (let v = Math.min(...vs); v + t <= Math.max(...vs) + 1e-6; v += 0.05) {
        const k: K = [u, v, u + b, v + t];
        if (frei) {
          if (!passt(r, k, k) || quer(tueren, k) || raeume.some(e => e.art === 'entree' && mass(beschneiden(e.umriss, ...k)) > 0.05)) continue;
          const an = [[u - 0.06, v + t / 2], [u + b + 0.06, v + t / 2], [u + b / 2, v - 0.06], [u + b / 2, v + t + 0.06]].filter(p => !drinnen(r.umriss, p as Punkt)).length;
          // Unter einem grossen Dach mündet sie in der Mitte: nur dann hat oben auf beiden Seiten ein Zimmer Platz.
          const mitten = gross && (k[0] - o4[0] > 2.7 && o4[2] - k[2] > 2.7 || k[1] - o4[1] > 2.7 && o4[3] - k[3] > 2.7);
          const wert = 100 + an * 10 + (mitten ? 15 : 0) + r.m2 / 10 + 3 * weit(k);
          if (an) nimm({ r, k, wert, wege: RICHTUNGEN.filter(d => !!d[0] === lang).map(d => ({ ...f.m, fuss: fuss(k, d), auf: d })) });
          continue;
        }
        if (orte.length && orte[orte.length - 1].wert >= 50) continue;
        // Aus dem Zimmer geschnitten: ein Ende der langen Seite liegt am Gang, dort ist der Antritt.
        const w = ZM.leicht;
        for (const ende of [0, 1]) {
          const lauf: K = lang ? [ende ? u : u + A, v, ende ? u + b - A : u + b, v + t] : [u, ende ? v : v + A, u + b, ende ? v + t - A : v + t], d: Punkt = lang ? [ende ? -1 : 1, 0] : [0, ende ? -1 : 1];
          if (!passt(r, k, lauf)) continue;
          for (const seite of [-1, 1]) {
            const m = ende ? (lang ? u + b : v + t) - A / 2 : (lang ? u : v) + A / 2, x = lang ? (seite < 0 ? v : v + t) : (seite < 0 ? u : u + b);
            const aussen: Punkt = lang ? [m, x + seite * (w + 0.1)] : [x + seite * (w + 0.1), m];
            if (!raeume.some(y => y.art === 'diele' && y.whg === r.whg && drinnen(y.umriss, aussen))) continue;
            const rest = ohne([[r.umriss]], [[[[u - w, v - w], [u + b + w, v - w], [u + b + w, v + t + w], [u - w, v + t + w]]]]).sort((p, q) => vieleckMass(q) - vieleckMass(p));
            if (!rest.length || vieleckMass(rest[0]) < 11 || flaecheMass(rest) - vieleckMass(rest[0]) > 0.6) continue;
            const wert = vieleckMass(rest[0]) - 0.5 * Math.max(0, rest[0][0].length - 6) + weit(k);
            const c = x + seite * (w / 2), tuer: ZTuer = lang ? { a: [m - 0.4, c], b: [m + 0.4, c], auf: 1, wand: w, ohneBlatt: true } : { a: [c, m - 0.4], b: [c, m + 0.4], auf: 1, wand: w, ohneBlatt: true };
            if (hoch && !tuerFrei(tuer, hoch)) continue;
            nimm({ r, k, wert, tuer, rest: rest[0][0], wege: [{ ...f.m, fuss: fuss(lauf, d), auf: d }] });
          }
        }
      }
    }
  }
  // Neben einer Lage, die nicht geht, geht es einen halben Meter weiter auch nicht: so reichen vierzig Versuche für das ganze Geschoss.
  const nicht: Ort[] = []; let best: (Ort & { s: ZStiege }) | null = null;
  suche: for (const o of orte.sort((x, y) => y.wert - x.wert)) {
    if (nicht.some(x => x.r === o.r && Math.abs(x.k[2] - x.k[0] - o.k[2] + o.k[0]) < 0.01 && Math.abs(x.k[0] - o.k[0]) + Math.abs(x.k[1] - o.k[1]) < 0.4)) continue;
    for (const s of o.wege) if ((o.rest ? raumGeht(o.rest, []) : raumGeht(o.r.umriss, tueren, [{ s, oben: false }])) && raumGeht(oben, [], [{ s, oben: true }])) { best = { ...o, s }; break suche; }
    if (nicht.push(o) >= 40) break;
  }
  if (!best) return tueren;
  const { r, k, tuer, rest, s: stiege } = best, um = beschneiden(r.umriss, ...k), m = mass(um), vorher = r.umriss;
  if (rest) { r.m2 = mass(rest); r.umriss = rest; } else r.m2 -= m;
  raeume.push({ art: 'treppe', name: 'Treppe', umriss: um, m2: m, flaechenart: 'VF', whg: r.whg, stiege, ...(rest ? { vorher } : {}) });
  // Die Tür des Zimmers kann in der Treppe gelegen haben: neu gesetzt.
  return tuer ? [...tuerenRichten(raeume, tueren, hoch), tuer] : tueren;
}
