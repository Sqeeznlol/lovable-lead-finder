/**
 * Schlanke Stützen unter Balkonen, die übereinander liegen (1. Januar 2027; Bauplan hausformen.md, Abschnitt 9): an den zwei äusseren Ecken von Platte zu Platte
 * und bis auf das Gelände. Vorher klebte jede Platte für sich an der Wand. Ein einzelner Balkon kragt weiter aus. Wo eine Stütze auf einem Weg, einem
 * Parkfeld, einer Zufahrt, fremdem Land oder vor dem Glas einer Wohnung darunter stünde (Abnahme 1. Januar 2027: an vier Häusern), rücken beide unter der Platte
 * nach innen; geht es nirgends, trägt der ganze Stapel keine und kragt aus.
 *
 * Sie stehen am Aussenplatz der Wohnung (`stuetzen`); Ansicht, Schnitt, Axonometrie, 3D-Modell, Grundriss und Planset lesen sie dort oder in der Liste der Bauteile.
 */
import { enthaelt, type Flaeche, type Punkt } from '@/lib/architekt/geometrie';
import type { Aussenraum } from './aussen';
import { band } from './garage';
import { insHaus } from './gast';
import { achsen } from './index';
import { gelaendeAmHaus, type Gelaende } from './ort';
import type { Aussenplatz, Haus } from './typen';

/** Querschnitt, und wie weit ihre Mitte hinter der Kante der Platte steht, Meter (Annahme, nicht bemessen). */
export const STUETZE = { dick: 0.12, innen: 0.12 } as const;
const PLATTE = 0.2, IM_BODEN = 0.1, /** So weit rücken die Stützen höchstens nach innen, Anteil der Platte, und so weit vor einem Fenster stört eine noch. */ EINGERUECKT = 0.25, VOR_FENSTER = 3;

/** Jede Scheibe jedes Hauses: liegt ein Punkt des Landesnetzes davor, und steht dort etwas zwischen den Höhen `unten` und `oben` (m über dem Meer, sonst über dem Erdgeschoss)? */
function vorGlas(haeuser: Haus[]): (p: Punkt, unten: number, oben: number) => boolean {
  const scheiben = haeuser.map(h => ({ lok: insHaus(h.koerper), L: h.koerper.laenge, T: h.koerper.tiefe, kote: h.koerper.kote ?? 0, f: h.grundrisse.filter(g => !g.dachraum).flatMap(g => [...g.wohnungen.flatMap(w => w.raeume), ...g.kerne.map(c => c.treppenhaus)].flatMap(r => r.fenster.filter(f => f.seite !== 'loggia').map(f => ({ f, g })))) }));
  return (p, unten, oben) => scheiben.some(({ lok, L, T, kote, f }) => {
    const q = lok(p);
    return f.some(({ f: x, g }) => {
      const i = x.seite === 'vorn' || x.seite === 'hinten' ? 0 : 1, v = x.seite === 'vorn' ? q[1] - T : x.seite === 'hinten' ? -q[1] : x.seite === 'ende' ? q[0] - L : -q[0];
      return v > 0 && v < VOR_FENSTER && q[i] > Math.min(x.a[i], x.b[i]) - STUETZE.dick / 2 && q[i] < Math.max(x.a[i], x.b[i]) + STUETZE.dick / 2 && kote + g.geschoss.von < oben - 0.5 && kote + g.geschoss.bis > unten + 0.5;
    });
  });
}

export function stuetzenSetzen(haeuser: Haus[], aussen: Aussenraum | undefined, grund: Flaeche, gel?: Pick<Gelaende, 'neigung' | 'fall' | 'raster' | 'ebene'> | null): void {
  const belegt: Flaeche = [...(aussen?.eingaenge ?? []).flatMap(e => [...(e.weg ? band(e.weg, e.breite) : []), ...e.vorplatz]), ...[...(aussen?.park?.felder ?? []), ...(aussen?.park?.zufahrt ?? []), ...(aussen?.park?.rampe?.ring ? [aussen.park.rampe.ring] : [])].map((r): Punkt[][] => [r])];
  const glas = vorGlas(haeuser);
  for (const h of haeuser) {
    const { inLandesnetz } = achsen(h.koerper), boden = gelaendeAmHaus(h.koerper, gel), eg = h.grundrisse.find(g => g.geschoss.name === 'Erdgeschoss')?.geschoss.von ?? 0, offen: { p: Aussenplatz; von: number }[] = [];
    for (const g of [...h.grundrisse].sort((a, b) => a.geschoss.von - b.geschoss.von)) for (const p of g.plaetze ?? []) { delete p.stuetzen; if (p.art === 'balkon' && !g.dachraum) offen.push({ p, von: g.geschoss.von - eg }); }
    const gleich = (a: Aussenplatz, b: Aussenplatz) => a.seite === b.seite && (['x0', 'x1', 'y0', 'y1'] as const).every(k => Math.abs(a.rechteck[k] - b.rechteck[k]) < 0.05);
    for (const s of offen.filter((q, i) => offen.findIndex(x => gleich(x.p, q.p)) === i).map(q => offen.filter(x => gleich(x.p, q.p)))) {
      if (s.length < 2) continue;
      const r = s[0].p.rechteck, d = STUETZE.innen, sd = s[0].p.seite, laengs = sd === 'vorn' || sd === 'hinten', breit = laengs ? r.x1 - r.x0 : r.y1 - r.y0, kote = h.koerper.kote ?? 0;
      /** Die zwei Stützen, `e` Meter von den Enden der Platte. */
      const bei = (e: number): Punkt[] => (sd === 'vorn' ? [[r.x0 + e, r.y1 - d], [r.x1 - e, r.y1 - d]] : sd === 'hinten' ? [[r.x0 + e, r.y0 + d], [r.x1 - e, r.y0 + d]] : sd === 'ende' ? [[r.x1 - d, r.y0 + e], [r.x1 - d, r.y1 - e]] : [[r.x0 + d, r.y0 + e], [r.x0 + d, r.y1 - e]]);
      const steht = (ecken: Punkt[]) => !ecken.map(inLandesnetz).some(p => !enthaelt(grund, p) || enthaelt(belegt, p) || haeuser.some(x => x !== h && enthaelt([[x.koerper.geschosse[0].umriss]], p)) || glas(p, kote + eg + boden(p), kote + eg + s[s.length - 1].von));
      const ecken = Array.from({ length: Math.floor((breit * EINGERUECKT - d) / 0.1 + 1e-6) + 1 }, (_, i) => bei(d + i * 0.1)).find(steht);
      if (!ecken) continue;
      const fuss = ecken.map(inLandesnetz);
      s.forEach((q, i) => { const unter = i ? s[i - 1] : null, u = (p: Punkt) => (unter ? unter.von : boden(p) - IM_BODEN); q.p.stuetzen = ecken.map((e, n) => ({ x: e[0], y: e[1], unten: Math.min(q.von - PLATTE - 0.1, u(fuss[n])) })); });
    }
  }
}
