/**
 * Welche Fenster Treppenhaus und Keller wirklich haben: einmal bestimmt, wenn Grundriss, Haustüren und Gelände feststehen, und
 * dann in den Grundriss eingetragen. Plan, Ansicht, Axonometrie, Schnitt und Planset lesen nur diese Liste (Abnahme
 * 25. Dezember: der Plan zeigte Podestfenster im Erdreich und im obersten Geschoss, die Ansicht nicht; die Kellerfenster
 * der Ansicht fehlten im Plan).
 *
 *   Zwischenpodest   Fenster in der Rückwand, 0.20 m über dem Podest auf halber Höhe: nur, wo die Treppe weitergeht. Im
 *                    obersten Geschoss gibt es kein Podest und kein Fenster dort.
 *   Geschosspodest   Fenster an der Stirnseite, auf der Höhe des Geschosses: in jedem Geschoss.
 *   Achsen           Fenster, deren Mitten bis 0.60 m auseinander liegen, stehen auf einer Achse (ansicht.ts, `achsLage`), auch im
 *                    Plan. Bis zum 25. Dezember rückte nur die Ansicht sie, jedes zwanzigste stand im Plan bis 0.30 m daneben.
 *   Haustür          über und unter ihr (Vordach, Aussentreppe) keines.
 *   Erdreich         was nicht 0.15 m über dem neuen Gelände beginnt, gibt es nicht.
 *   Keller           0.80 × 0.60 m unter der Decke, auf den Achsen der Fenster darüber, wo der Keller über dem Gelände liegt.
 */
import { achsLage, ansicht, bodenBei, PODEST_OBEN, PODEST_UNTEN, STURZ_UNTER_DECKE } from './ansicht';
import { hinterKueche } from './begehbar';
import type { Gelaende } from './ort';
import type { Fenster, Haus, Seite } from './typen';
import type { Punkt } from '@/lib/architekt/geometrie';

const SEITEN: Seite[] = ['vorn', 'hinten', 'anfang', 'ende'];

/** Rückt die Fenster jeder Fassade auf die gemeinsamen Achsen, soweit ihr Raum und die Fenster daneben es zulassen; der Balkon folgt seiner Tür. */
function aufAchsen(h: Haus, wand: number): void {
  for (const s of SEITEN) {
    const i = s === 'vorn' || s === 'hinten' ? 0 : 1, alle = h.grundrisse.filter(g => !g.dachraum).flatMap(g => [...g.wohnungen.flatMap(w => w.raeume.map(r => ({ g, w: w as typeof w | null, r }))), ...g.kerne.map(c => ({ g, w: null, r: c.treppenhaus })), ...g.frei.filter(r => r.art === 'reduit' && !g.geschoss.nurNebenraeume).map(r => ({ g, w: null, r }))]
      .flatMap(x => x.r.fenster.filter(f => f.seite === s).map(f => ({ ...x, f }))));
    const m = alle.map(x => (x.f.a[i] + x.f.b[i]) / 2);
    /** Ob das Fenster `n` mit seiner Mitte bei `z` in seinem Raum bleibt und keines daneben berührt. */
    const passt = (n: number, z: number) => {
      const { g, r, f } = alle[n], d = z - m[n], a = Math.min(f.a[i], f.b[i]) + d, b = Math.max(f.a[i], f.b[i]) + d;
      if (Math.abs(d) < 1e-3) return true;
      if (f.tuer && f.tuer !== 'balkon') return false;
      // Die Küche hat ihre Wand schon: raumhohes Glas rückt nicht hinter ihre Zeile (26. Dezember, Tägernhügel 7 mit Attika).
      if (hinterKueche(r, { ...f, a: i ? [f.a[0], f.a[1] + d] : [f.a[0] + d, f.a[1]], b: i ? [f.b[0], f.b[1] + d] : [f.b[0] + d, f.b[1]] }, wand)) return false;
      return r.teile.some(t => a >= (i ? t.y0 : t.x0) + 0.05 && b <= (i ? t.y1 : t.x1) - 0.05) && !alle.some((y, k) => k !== n && y.g === g && Math.min(y.f.a[i], y.f.b[i]) < b + 0.1 && Math.max(y.f.a[i], y.f.b[i]) > a - 0.1);
    };
    // Die Mitte der Gruppe; kann eines nicht dorthin, rücken die anderen zu ihm. Geht auch das nicht, steht nur das Fenster für sich, das nicht
    // passt, und die übrigen suchen ihre Achse neu (sonst hielt ein Fenster im Erdgeschoss die ganze Fassade darüber neben der Achse).
    const gruppen: { nr: number[]; z: number }[] = [];
    for (let rest = alle.map((_, n) => n); rest.length;) {
      const lage = achsLage(rest.map(n => m[n])), nr = rest.filter((_, k) => lage[k] === lage[0]), ziele = [lage[0], ...nr.map(n => m[n])], z = ziele.find(q => nr.every(n => passt(n, q)));
      if (z != null) { gruppen.push({ nr, z }); rest = rest.filter(n => !nr.includes(n)); continue; }
      const best = ziele.map(q => nr.filter(n => !passt(n, q))).reduce((x, y) => (y.length < x.length ? y : x));
      rest = rest.filter(n => !best.includes(n));
    }
    for (const { nr, z } of gruppen) {
      for (const n of nr) {
        const { g, w, f } = alle[n], d = z - m[n];
        if (Math.abs(d) < 1e-6) continue;
        const p = f.tuer === 'balkon' ? g.plaetze?.find(q => q.nr === w?.nr && q.art === 'balkon') : null;
        f.a = i ? [f.a[0], f.a[1] + d] : [f.a[0] + d, f.a[1]]; f.b = i ? [f.b[0], f.b[1] + d] : [f.b[0] + d, f.b[1]];
        if (p) { const q = p.rechteck; p.rechteck = i ? { ...q, y0: q.y0 + d, y1: q.y1 + d } : { ...q, x0: q.x0 + d, x1: q.x1 + d }; if (w?.aussenplatz) w.aussenplatz.rechteck = p.rechteck; }
      }
    }
  }
}

export function hausFensterSetzen(h: Haus, wand: number, gel?: Pick<Gelaende, 'neigung' | 'fall' | 'raster' | 'ebene'> | null): void {
  const eg = h.grundrisse.find(g => g.geschoss.name === 'Erdgeschoss')?.geschoss.von ?? 0;
  for (const g of h.grundrisse) for (const c of g.kerne) {
    // Unter dem Schrägdach kommen sie aus dem Giebel (dachgeschoss.ts).
    if (g.dachraum) continue;
    const hoehe = g.geschoss.bis - g.geschoss.von, weiter = h.grundrisse.some(x => Math.abs(x.geschoss.von - g.geschoss.bis) < 0.01 && x.kerne.length);
    c.treppenhaus.fenster = c.treppenhaus.fenster.flatMap((f): Fenster[] => {
      const b = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]);
      if (f.seite !== 'hinten') return [{ ...f, unten: hoehe - STURZ_UNTER_DECKE - f.flaeche / Math.max(0.01, b), oben: hoehe - STURZ_UNTER_DECKE }];
      if (!weiter) return [];
      const unten = hoehe * (c.podestAnteil ?? 0.5) + PODEST_UNTEN, oben = hoehe - PODEST_OBEN;
      return [{ ...f, unten, oben, flaeche: b * (oben - unten) }];
    });
  }
  aufAchsen(h, wand);
  // Die Lage zum Gelände und zur Haustür liest die Ansicht jeder Fassade: dort ist das Gelände gezeichnet.
  for (const s of SEITEN) {
    const a = ansicht(h, s, wand, gel), laengs = s === 'vorn' || s === 'hinten', L = h.koerper.laenge, T = h.koerper.tiefe;
    const u = (p: Punkt) => (s === 'hinten' ? L - p[0] : s === 'vorn' ? p[0] : s === 'ende' ? T - p[1] : p[1]);
    for (const g of h.grundrisse) for (const c of g.kerne) {
      const von = g.geschoss.von - eg;
      c.treppenhaus.fenster = c.treppenhaus.fenster.filter(f => {
        if (f.seite !== s || f.unten == null) return true;
        const us = [u(f.a), u(f.b)], u0 = Math.min(...us), u1 = Math.max(...us);
        if (g.geschoss.bis - eg <= g.geschoss.bis - g.geschoss.von + 0.01 && a.eingaenge.some(e => u0 < e.vordach.u1 && u1 > e.vordach.u0)) return false;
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
