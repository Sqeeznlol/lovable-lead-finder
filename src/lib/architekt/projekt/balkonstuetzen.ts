/**
 * Schlanke Stützen unter Balkonen, die übereinander liegen (1. Januar 2027; Bauplan hausformen.md, Abschnitt 9): an den zwei äusseren Ecken von Platte zu Platte
 * und bis auf das Gelände. Vorher klebte jede Platte für sich an der Wand. Ein einzelner Balkon kragt weiter aus. Wo eine Stütze auf einem Weg, einem
 * Parkfeld, einer Zufahrt oder fremdem Land stünde, trägt der ganze Stapel keine.
 *
 * Sie stehen am Aussenplatz der Wohnung (`stuetzen`); Ansicht, Schnitt, Axonometrie, 3D-Modell, Grundriss und Planset lesen sie dort oder in der Liste der Bauteile.
 */
import { enthaelt, type Flaeche, type Punkt } from '@/lib/architekt/geometrie';
import type { Aussenraum } from './aussen';
import { band } from './garage';
import { achsen } from './index';
import { gelaendeAmHaus, type Gelaende } from './ort';
import type { Aussenplatz, Haus } from './typen';

/** Querschnitt, und wie weit ihre Mitte hinter der Kante der Platte steht, Meter (Annahme, nicht bemessen). */
export const STUETZE = { dick: 0.12, innen: 0.12 } as const;
const PLATTE = 0.2, IM_BODEN = 0.1;

export function stuetzenSetzen(haeuser: Haus[], aussen: Aussenraum | undefined, grund: Flaeche, gel?: Pick<Gelaende, 'neigung' | 'fall' | 'raster' | 'ebene'> | null): void {
  const belegt: Flaeche = [...(aussen?.eingaenge ?? []).flatMap(e => [...(e.weg ? band(e.weg, e.breite) : []), ...e.vorplatz]), ...[...(aussen?.park?.felder ?? []), ...(aussen?.park?.zufahrt ?? []), ...(aussen?.park?.rampe?.ring ? [aussen.park.rampe.ring] : [])].map((r): Punkt[][] => [r])];
  for (const h of haeuser) {
    const { inLandesnetz } = achsen(h.koerper), boden = gelaendeAmHaus(h.koerper, gel), eg = h.grundrisse.find(g => g.geschoss.name === 'Erdgeschoss')?.geschoss.von ?? 0, offen: { p: Aussenplatz; von: number }[] = [];
    for (const g of [...h.grundrisse].sort((a, b) => a.geschoss.von - b.geschoss.von)) for (const p of g.plaetze ?? []) { delete p.stuetzen; if (p.art === 'balkon' && !g.dachraum) offen.push({ p, von: g.geschoss.von - eg }); }
    const gleich = (a: Aussenplatz, b: Aussenplatz) => a.seite === b.seite && (['x0', 'x1', 'y0', 'y1'] as const).every(k => Math.abs(a.rechteck[k] - b.rechteck[k]) < 0.05);
    for (const s of offen.filter((q, i) => offen.findIndex(x => gleich(x.p, q.p)) === i).map(q => offen.filter(x => gleich(x.p, q.p)))) {
      if (s.length < 2) continue;
      const r = s[0].p.rechteck, d = STUETZE.innen, sd = s[0].p.seite, ecken: Punkt[] = sd === 'vorn' ? [[r.x0 + d, r.y1 - d], [r.x1 - d, r.y1 - d]] : sd === 'hinten' ? [[r.x0 + d, r.y0 + d], [r.x1 - d, r.y0 + d]] : sd === 'ende' ? [[r.x1 - d, r.y0 + d], [r.x1 - d, r.y1 - d]] : [[r.x0 + d, r.y0 + d], [r.x0 + d, r.y1 - d]];
      const fuss = ecken.map(inLandesnetz);
      if (fuss.some(p => !enthaelt(grund, p) || enthaelt(belegt, p) || haeuser.some(x => x !== h && enthaelt([[x.koerper.geschosse[0].umriss]], p)))) continue;
      s.forEach((q, i) => { const unter = i ? s[i - 1] : null, u = (p: Punkt) => (unter ? unter.von : boden(p) - IM_BODEN); q.p.stuetzen = ecken.map((e, n) => ({ x: e[0], y: e[1], unten: Math.min(q.von - PLATTE - 0.1, u(fuss[n])) })); });
    }
  }
}
