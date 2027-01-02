/**
 * Welche Fenster Treppenhaus und Keller wirklich haben: einmal bestimmt, wenn Grundriss, Haustüren und Gelände feststehen, und
 * dann in den Grundriss eingetragen. Plan, Ansicht, Axonometrie, Schnitt und Planset lesen nur diese Liste (Abnahme
 * 25. Dezember: der Plan zeigte Podestfenster im Erdreich und im obersten Geschoss, die Ansicht nicht; die Kellerfenster
 * der Ansicht fehlten im Plan).
 *
 *   Zwischenpodest   Fenster in der Rückwand, 0.20 m über dem Podest auf halber Höhe: nur, wo die Treppe weitergeht. Darunter, vom
 *                    Geschossboden bis unter das Podest, ein zweites: der Raum über dem Podest des Geschosses darunter ist offen. Zusammen sind
 *                    sie ein senkrechtes Band (1. Januar 2027: bis dahin je Geschoss ein Loch von 0.90 × 0.80 m). Im obersten Geschoss ohne
 *                    Treppe darüber reicht das Glas vom Boden bis zum Sturz.
 *   Geschosspodest   Fenster an der Stirnseite, auf der Höhe des Geschosses: in jedem Geschoss.
 *   Achsen           Fenster, deren Mitten bis 0.60 m auseinander liegen, stehen auf einer Achse (ansicht.ts, `achsLage`), auch im
 *                    Plan. Bis zum 25. Dezember rückte nur die Ansicht sie, jedes zwanzigste stand im Plan bis 0.30 m daneben.
 *   Haustür          über und unter ihr (Vordach, Aussentreppe) keines.
 *   Erdreich         was nicht 0.15 m über dem neuen Gelände beginnt, gibt es nicht.
 *   Keller           0.80 × 0.60 m unter der Decke, auf den Achsen der Fenster darüber, wo der Keller über dem Gelände liegt.
 */
import { achsLage, ansicht, bodenBei, PODEST_OBEN, PODEST_UNTEN, STURZ_UNTER_DECKE } from './ansicht';
import { hinterKueche } from './begehbar';
import { aufbauBreite, DACHFENSTER, LUKARNE, vomGrat } from './dachgeschoss';
import { fassadenOrdnen } from './fassadenordnung';
import { imGlas, spanneVon } from './vor-glas';
import { achsen, fugenVon } from './index';
import type { Gelaende } from './ort';
import type { Fenster, Haus, Raum, Seite } from './typen';
import type { Punkt } from '@/lib/architekt/geometrie';

const SEITEN: Seite[] = ['vorn', 'hinten', 'anfang', 'ende'];
/** So weit bleibt ein Fenster von der Mauer eines angebauten Hauses weg, wie in fassadenordnung.ts, Meter. */
const FUGE_RAND = 0.2;
/** So hoch über dem Geschossboden beginnt das untere Glas des Treppenhauses, und so dick ist das Zwischenpodest (bauteile.ts). */
const TREPPE_UNTEN = 0.1, PODEST_DICKE = 0.2;

/**
 * Rückt die Fenster jeder Fassade auf die gemeinsamen Achsen, soweit ihr Raum und die Fenster daneben es zulassen; der Balkon folgt seiner Tür. Nie hinter die Mauer
 * eines angebauten Hauses (Abnahme 1. Januar 2027, Kehlhofstrasse 22: das Zimmer im Erdgeschoss nahm die Achse darüber und stand 0.09 m dahinter), und
 * nie so, dass eine Balkonplatte mitten im Glas endet.
 */
function aufAchsen(h: Haus, wand: number, alleHaeuser: Haus[], geordnet: Set<Fenster> = new Set()): void {
  const fugen = fugenVon(h.koerper, alleHaeuser.filter(x => x !== h).map(x => x.koerper));
  for (const s of SEITEN) {
    const i = s === 'vorn' || s === 'hinten' ? 0 : 1, alle = h.grundrisse.filter(g => !g.dachraum).flatMap(g => [...g.wohnungen.flatMap(w => w.raeume.map(r => ({ g, w: w as typeof w | null, r }))), ...g.kerne.map(c => ({ g, w: null, r: c.treppenhaus })), ...g.frei.filter(r => r.art === 'reduit' && !g.geschoss.nurNebenraeume).map(r => ({ g, w: null, r }))]
      .flatMap(x => x.r.fenster.filter(f => f.seite === s).map(f => ({ ...x, f }))));
    const m = alle.map(x => (x.f.a[i] + x.f.b[i]) / 2), spanneF = (f: Fenster): [number, number] => [Math.min(f.a[i], f.b[i]), Math.max(f.a[i], f.b[i])];
    /** Der Balkon, der mit dieser Tür rückt. */
    const balkonVon = (n: number) => { const { g, w, f } = alle[n]; return f.tuer === 'balkon' ? g.plaetze?.find(q => q.nr === w?.nr && q.art === 'balkon') ?? null : null; };
    /** Ob das Fenster `n` mit seiner Mitte bei `z` in seinem Raum bleibt und keines daneben berührt. */
    const passt = (n: number, z: number) => {
      const { g, r, f } = alle[n], d = z - m[n], a = Math.min(f.a[i], f.b[i]) + d, b = Math.max(f.a[i], f.b[i]) + d;
      if (Math.abs(d) < 1e-3) return true;
      if (f.tuer && f.tuer !== 'balkon') return false;
      const p = balkonVon(n), q = p && spanneVon(p, s), mit = q && ([q[0] + d, q[1] + d] as [number, number]);
      if (fugen.some(x => x.seite === s && ((a < x.bis + FUGE_RAND && b > x.von - FUGE_RAND) || (mit && mit[0] < x.bis && mit[1] > x.von)))) return false;
      if (mit ? alle.some((y, k) => k !== n && y.g === g && imGlas(mit, spanneF(y.f))) : (g.plaetze ?? []).some(x => x.art === 'balkon' && x.seite === s && imGlas(spanneVon(x, s), [a, b]))) return false;
      // Die Küche hat ihre Wand schon: raumhohes Glas rückt nicht hinter ihre Zeile (26. Dezember, Tägernhügel 7 mit Attika).
      if (hinterKueche(r, { ...f, a: i ? [f.a[0], f.a[1] + d] : [f.a[0] + d, f.a[1]], b: i ? [f.b[0], f.b[1] + d] : [f.b[0] + d, f.b[1]] }, wand)) return false;
      // Nur Stücke des Raums, die an dieser Fassade liegen: in einem Raum um die Ecke stünde das Fenster sonst vor der Loggia daneben (Horgen, 1. Januar 2027).
      const hier = r.teile.filter(t => Math.abs((s === 'vorn' ? t.y1 : s === 'hinten' ? t.y0 : s === 'ende' ? t.x1 : t.x0) - (s === 'vorn' ? g.band.y1 : s === 'hinten' ? g.band.y0 : s === 'ende' ? g.band.x1 : g.band.x0)) < 0.05);
      return (hier.length ? hier : r.teile).some(t => a >= (i ? t.y0 : t.x0) + 0.05 && b <= (i ? t.y1 : t.x1) - 0.05) && !alle.some((y, k) => k !== n && y.g === g && Math.min(y.f.a[i], y.f.b[i]) < b + 0.1 && Math.max(y.f.a[i], y.f.b[i]) > a - 0.1);
    };
    const ruecken = (nr: number[], z: number) => {
      for (const n of nr) {
        const { w, f } = alle[n], d = z - m[n];
        if (Math.abs(d) < 1e-6) continue;
        const p = balkonVon(n);
        f.a = i ? [f.a[0], f.a[1] + d] : [f.a[0] + d, f.a[1]]; f.b = i ? [f.b[0], f.b[1] + d] : [f.b[0] + d, f.b[1]];
        if (p) { const q = p.rechteck; p.rechteck = i ? { ...q, y0: q.y0 + d, y1: q.y1 + d } : { ...q, x0: q.x0 + d, x1: q.x1 + d }; if (w?.aussenplatz) w.aussenplatz.rechteck = p.rechteck; }
      }
    };
    // Die Mitte der Gruppe; kann eines nicht dorthin, rücken die anderen zu ihm. Geht auch das nicht, steht nur das Fenster für sich, das nicht
    // passt, und die übrigen suchen ihre Achse neu (sonst hielt ein Fenster im Erdgeschoss die ganze Fassade darüber neben der Achse).
    for (let rest = alle.map((_, n) => n); rest.length;) {
      const lage = achsLage(rest.map(n => m[n])), nr = rest.filter((_, k) => lage[k] === lage[0]), ziele = [...nr.filter(n => geordnet.has(alle[n].f)).map(n => m[n]), lage[0], ...nr.map(n => m[n])], z = ziele.find(q => nr.every(n => passt(n, q)));
      // Gleich eingetragen: die nächste Gruppe misst sich an den Fenstern und Balkonen, wie sie jetzt stehen.
      if (z != null) { ruecken(nr, z); rest = rest.filter(n => !nr.includes(n)); continue; }
      const best = ziele.map(q => nr.filter(n => !passt(n, q))).reduce((x, y) => (y.length < x.length ? y : x));
      rest = rest.filter(n => !best.includes(n));
    }
  }
}

/** Die Achsen der Öffnungen im obersten Vollgeschoss an einer Traufseite, von x = 0 aus: nach ihnen richten sich die Lukarnen. */
export function traufAchsen(h: Haus, seite: 'vorn' | 'hinten'): number[] {
  const g = h.grundrisse.filter(x => x.geschoss.art === 'voll').reduce((a, b) => (b.geschoss.bis > a.geschoss.bis ? b : a)), raeume = g.wohnungen.flatMap(w => w.raeume);
  return [...raeume.flatMap(r => r.fenster).filter(f => f.seite === seite).map(f => (f.a[0] + f.b[0]) / 2), ...raeume.filter(r => r.art === 'loggia' && r.offen?.includes(seite)).map(r => (r.teile[0].x0 + r.teile[0].x1) / 2)].sort((a, b) => a - b);
}
/**
 * Die Lukarnen auf die Achsen der Fenster darunter, wo ihr Raum, die Aufbauten daneben und der Grat es zulassen. Ihre Zahl und Grösse bestimmt das Dachgeschoss
 * (dachgeschoss.ts), und zwar bevor die Fassade geordnet ist: darum rücken sie erst hier, höchstens `LUKARNE_RUECKT`.
 */
const LUKARNE_RUECKT = 1.6;
function lukarnenAufAchsen(h: Haus): void {
  const dr = h.dachraum, dg = h.grundrisse.find(g => g.dachraum);
  if (!dr || !dg) return;
  const raeume = dg.wohnungen.flatMap(w => w.raeume), L = h.koerper.laenge, halb = LUKARNE.breite / 2, mitte = (f: Fenster) => (f.a[0] + f.b[0]) / 2;
  const rand = dr.walmEnden.map(w => (w ? Math.max(1, vomGrat(dr, 'lukarne')) : 1) + halb);
  for (const seite of ['vorn', 'hinten'] as const) {
    const ziele = traufAchsen(h, seite), y = seite === 'vorn' ? dg.band.y1 : dg.band.y0, alle = raeume.flatMap(r => r.fenster.filter(f => f.dach === 'lukarne' && !f.quergiebel && f.seite === seite).map(f => ({ r, f })));
    // Was sonst im Dach sitzt: Dachflächenfenster, Einschnitte und der Schachtkopf des Lifts.
    const sitz: [number, number][] = [...raeume.flatMap(r => r.fenster).filter(f => f.quergiebel && f.seite === seite).map((f): [number, number] => [mitte(f), aufbauBreite(f) / 2 + LUKARNE.abstand]), ...raeume.flatMap(r => r.fenster).filter(f => f.dach === 'dachfenster' && f.seite === seite).map((f): [number, number] => [mitte(f), DACHFENSTER.breite / 2 + 0.4]), ...raeume.filter(r => r.einschnitt === seite).map((r): [number, number] => [(r.teile[0].x0 + r.teile[0].x1) / 2, (r.teile[0].x1 - r.teile[0].x0) / 2 + 0.4]),
      ...(seite === 'hinten' ? dg.kerne.flatMap(c => (c.lift ? [[(c.lift.teile[0].x0 + c.lift.teile[0].x1) / 2, (c.lift.teile[0].x1 - c.lift.teile[0].x0) / 2 + 0.6] as [number, number]] : [])) : [])];
    const wand = (r: Raum): [number, number][] => r.teile.filter(t => Math.abs((seite === 'vorn' ? t.y1 : t.y0) - y) < 0.01).map((t): [number, number] => [t.x0, t.x1]).sort((p, q) => p[0] - q[0]).reduce<[number, number][]>((l, q) => { const v = l[l.length - 1]; if (v && q[0] <= v[1] + 0.3) v[1] = Math.max(v[1], q[1]); else l.push([...q]); return l; }, []);
    const paare = alle.flatMap(({ r, f }) => ziele.map(z => ({ r, f, z, d: Math.abs(z - mitte(f)) }))).filter(p => p.d <= LUKARNE_RUECKT && p.d > 1e-4).sort((p, q) => p.d - q.d), fertig = new Set<Fenster>(alle.filter(x => ziele.some(z => Math.abs(z - mitte(x.f)) < 1e-4)).map(x => x.f));
    for (const { r, f, z } of paare) {
      if (fertig.has(f) || z < rand[0] || z > L - rand[1] || !wand(r).some(([a, b]) => z - halb - 0.1 >= a - 1e-6 && z + halb + 0.1 <= b + 1e-6)) continue;
      if (sitz.some(([x, b]) => Math.abs(x - z) < b + halb - 1e-6) || alle.some(x => x.f !== f && Math.abs(mitte(x.f) - z) < LUKARNE.breite + LUKARNE.abstand - 1e-6)) continue;
      const d = z - mitte(f);
      f.a = [f.a[0] + d, f.a[1]]; f.b = [f.b[0] + d, f.b[1]]; fertig.add(f);
    }
  }
}

export function hausFensterSetzen(h: Haus, wand: number, gel?: Pick<Gelaende, 'neigung' | 'fall' | 'raster' | 'ebene'> | null, alle: Haus[] = [h]): void {
  const eg = h.grundrisse.find(g => g.geschoss.name === 'Erdgeschoss')?.geschoss.von ?? 0;
  for (const g of h.grundrisse) for (const c of g.kerne) {
    // Unter dem Schrägdach kommen sie aus dem Giebel (dachgeschoss.ts).
    if (g.dachraum) continue;
    const hoehe = g.geschoss.bis - g.geschoss.von, weiter = h.grundrisse.some(x => Math.abs(x.geschoss.von - g.geschoss.bis) < 0.01 && x.kerne.length);
    c.treppenhaus.fenster = c.treppenhaus.fenster.flatMap((f): Fenster[] => {
      const b = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]);
      if (f.seite !== 'hinten') return [{ ...f, unten: hoehe - STURZ_UNTER_DECKE - f.flaeche / Math.max(0.01, b), oben: hoehe - STURZ_UNTER_DECKE }];
      // Über dem Podest des Geschosses darunter ist die Decke offen (kern.ts, `treppenloch`): dort steht das Glas bis zum Geschossboden.
      const unterem = g.geschoss.art === 'voll' && h.grundrisse.some(x => Math.abs(x.geschoss.bis - g.geschoss.von) < 0.01 && !x.dachraum && x.kerne.some(k => Math.abs(k.rahmen.x0 - c.rahmen.x0) < 0.1)) && g.geschoss.von > eg + 0.01;
      const voll = { ...f, unten: TREPPE_UNTEN, oben: hoehe - STURZ_UNTER_DECKE, flaeche: b * (hoehe - STURZ_UNTER_DECKE - TREPPE_UNTEN) };
      if (!weiter) return unterem && !h.grundrisse.some(x => x.geschoss.von > g.geschoss.von && x.kerne.length) ? [voll] : [];
      const unten = hoehe * (c.podestAnteil ?? 0.5) + PODEST_UNTEN, oben = hoehe - PODEST_OBEN;
      const bis = hoehe * (c.podestAnteil ?? 0.5) - PODEST_DICKE - 0.05;
      return [{ ...f, unten, oben, flaeche: b * (oben - unten) }, ...(unterem && bis - TREPPE_UNTEN > 0.5 ? [{ ...f, unten: TREPPE_UNTEN, oben: bis, flaeche: b * (bis - TREPPE_UNTEN) }] : [])];
    });
  }
  // Türen, Balkone und Treppenhaus zuerst auf ihre Achsen; dann ordnet sich der Rest der Fassade um sie (fassadenordnung.ts), und was übrig ist, folgt.
  aufAchsen(h, wand, alle);
  aufAchsen(h, wand, alle, fassadenOrdnen(h, { zimmerRaumhoch: !!h.gestalt?.kleid?.zimmerRaumhoch, gel, alle, nord: achsen(h.koerper).winkel, hinterKueche: (r, f) => hinterKueche(r, f, wand) }));
  lukarnenAufAchsen(h);
  // Die Lage zum Gelände und zur Haustür liest die Ansicht jeder Fassade: dort ist das Gelände gezeichnet.
  for (const s of SEITEN) {
    const a = ansicht(h, s, wand, gel), laengs = s === 'vorn' || s === 'hinten', L = h.koerper.laenge, T = h.koerper.tiefe;
    const u = (p: Punkt) => (s === 'hinten' ? L - p[0] : s === 'vorn' ? p[0] : s === 'ende' ? T - p[1] : p[1]);
    for (const g of h.grundrisse) for (const c of g.kerne) {
      const von = g.geschoss.von - eg;
      c.treppenhaus.fenster = c.treppenhaus.fenster.filter(f => {
        if (f.seite !== s || f.unten == null) return true;
        const us = [u(f.a), u(f.b)], u0 = Math.min(...us), u1 = Math.max(...us);
        // Führt die Haustür auf das Zwischenpodest, reicht sie mit ihrem Vordach bis ins Geschoss darüber.
        if (a.eingaenge.some(e => u0 < e.vordach.u1 && u1 > e.vordach.u0 && (g.geschoss.bis - eg <= g.geschoss.bis - g.geschoss.von + 0.01 || (e.z0 > 0.5 && von + f.unten! < e.vordach.z1 + 0.05)))) return false;
        const boden = Math.max(...Array.from({ length: 5 }, (_, i) => bodenBei(a, u0 + ((u1 - u0) * i) / 4)));
        return von + f.unten >= boden + 0.15 - 1e-9;
      });
    }
    for (const g of h.grundrisse) if (g.geschoss.nurNebenraeume) for (const k of a.kellerfenster ?? []) {
      const m = (k.u0 + k.u1) / 2, x = s === 'hinten' ? L - m : m, y = s === 'ende' ? T - m : m, rand = s === 'vorn' ? g.band.y1 : s === 'hinten' ? g.band.y0 : s === 'ende' ? g.band.x1 : g.band.x0;
      const p: Punkt = laengs ? [x, rand] : [rand, y], b2 = (k.u1 - k.u0) / 2;
      const r = g.frei.find(q => q.art === 'reduit' && q.teile.some(t => (laengs ? p[0] - b2 >= t.x0 - 0.01 && p[0] + b2 <= t.x1 + 0.01 : p[1] - b2 >= t.y0 - 0.01 && p[1] + b2 <= t.y1 + 0.01) && p[0] >= t.x0 - 0.02 && p[0] <= t.x1 + 0.02 && p[1] >= t.y0 - 0.02 && p[1] <= t.y1 + 0.02));
      if (!r) continue;
      const boden = g.geschoss.von - eg;
      r.fenster.push({ a: laengs ? [p[0] - b2, p[1]] : [p[0], p[1] - b2], b: laengs ? [p[0] + b2, p[1]] : [p[0], p[1] + b2], seite: s, flaeche: (k.u1 - k.u0) * (k.z1 - k.z0), unten: k.z0 - boden, oben: k.z1 - boden });
      if (!r.fassaden.includes(s)) r.fassaden.push(s);
    }
  }
  h.fensterFest = true;
}
