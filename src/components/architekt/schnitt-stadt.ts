/**
 * Wo der Schnitt A–A ein Haus der Quartiererhaltungszone quert: durch Fenster und Aussenräume, nicht durch Treppenhaus, Lift oder die
 * Länge einer Wand. Bis zum 26. Dezember 2026 lag er in der Mitte des Hauses, wo oft das Treppenhaus oder die Wohnungstrennwand steht.
 */
import { achseDurch, type Achse } from '@/components/architekt/schnitt-daten';
import type { Punkt } from '@/lib/architekt/geometrie';
import type { Baukoerper } from '@/lib/architekt/typen';
import { insLand, type ZeilenProjekt } from '@/lib/architekt/projekt/zeile';
import { geradeA, zeilenSchnittA } from '@/lib/architekt/projekt/zeile-bild';
import { abschnitteIn } from '@/lib/architekt/projekt/zeile-schnitt';

/** Je kleiner, desto besser liegt die Linie; über `grenze` hinaus wird nicht fertig gerechnet. */
export function lageGuete(p: ZeilenProjekt, achse: Pick<Achse, 'o' | 'u'>, grenze = Infinity): number {
  const g = geradeA(p, achse), quer = (r: [number, number][]) => r.reduce((m, [a, b]) => m + b - a, 0);
  const treppen = 60 * p.geschosse.flatMap(x => x.raeume).filter(r => r.art === 'treppenhaus' || r.art === 'lift' || r.art === 'treppe').reduce((m, r) => m + quer(abschnitteIn(g, r.umriss)), 0);
  if (treppen > grenze + 60) return treppen;
  const s = zeilenSchnittA(p, achse), schraeg = s.schraeg.reduce((m, r) => m + Math.abs(r[1][0] - r[0][0]), 0), o = s.offen.oeffnungen, zahl = (art: string) => o.filter(x => x.art === art).length;
  return treppen + 8 * schraeg - 3 * zahl('fenster') - 2 * zahl('loggia') - 2 * zahl('einschnitt') - zahl('dachfenster') - 0.3 * zahl('innentuer');
}
/** Trägt die Linie am Baukörper ein (`schnittLinie`), quer zur Strassenfassade: Lageplan, Schnitt und Freigabe lesen sie dort. */
export function schnittStelleStadt(k: Baukoerper, p: ZeilenProjekt): void {
  const voll = p.geschosse.filter(g => !g.geschoss.unterDach), us = voll[0].aussen.map(q => q[0]), a = Math.min(...us), z = Math.max(...us);
  // Die Linie bei u: ihr Ursprung liegt in jedem Vollgeschoss, damit sie überall dasselbe Haus schneidet.
  const linie = (u: number) => {
    let von = -Infinity, bis = Infinity;
    for (const g of voll) { const s = abschnitteIn({ q0: [u, 0], n: [0, 1] }, g.aussen).sort((x, y) => y[1] - y[0] - x[1] + x[0])[0]; if (!s) return null; von = Math.max(von, s[0]); bis = Math.min(bis, s[1]); }
    return bis - von > 1 ? { o: insLand(p, [u, (von + bis) / 2]), richtung: p.richtung } : null;
  };
  let best: { l: { o: Punkt; richtung: number }; w: number } | null = null;
  for (let u = a + 0.7; u < z - 0.6; u += 0.2) {
    const l = linie(u);
    if (!l) continue;
    // Fast gleich gut: näher an der Mitte. Gemessen auch 10 cm daneben, damit die Linie nicht auf einer Kante liegt.
    let w = -Infinity;
    for (const d of [0, -0.1, 0.1]) { const m = linie(u + d); w = Math.max(w, m ? lageGuete(p, achseDurch({ ...k, schnittLinie: m }), best?.w) + 0.15 * Math.abs(u - (a + z) / 2) : Infinity); if (best && w >= best.w) break; }
    if (w < (best?.w ?? Infinity) - 1e-9) best = { l, w };
  }
  if (best) k.schnittLinie = best.l;
}
