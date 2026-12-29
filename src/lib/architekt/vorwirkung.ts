/**
 * Eine genehmigte Bauordnung, die noch nicht gilt, wirkt schon: baureif ist ein Grundstück nur, wenn der Bau keine beantragte planungsrechtliche
 * Festlegung nachteilig beeinflusst (§ 234 PBG). Bis zum 28. Dezember 2026 sagte die Seite in Stäfa dazu nur «mit dem Bauamt klären», und 8 von 17
 * empfohlenen Häusern gruben an mehr als der Hälfte des Umfangs ab, was die neue Fassung nicht zulässt (elfte Abnahme).
 *
 *   strengeres         das Recht, mit dem die Studie zuerst sucht: in jedem Punkt das Strengere der beiden Fassungen
 *   vorwirkungMessen   das gezeichnete Haus nach der neuen Fassung (rechtspruefung.ts rechnet, hier stehen nur ihre Masse)
 *   vorwirkungSatz     was sie verletzt, als Vorbehalt; das Haus heisst dann «unter Vorbehalt» statt «empfohlen»
 *
 * Gemessen sind Fassadenhöhe, Giebel, Abgrabung und Grünfläche. Die Zahl der Vollgeschosse gibt die neue Fassung frei; Abstände und Baumasse der
 * Wohnzonen sind dort gleich oder weniger streng.
 */
import { neigungAm } from './abgrabung';
import type { Punkt } from './geometrie';
import type { RechtHier, RechtMass, RechtRegel } from './recht-geometrie';
import { gelaendeBei } from './volumen';
import { gelaendeHoehe } from './projekt/ort';
import type { Baurecht, Lage, Variante } from './typen';
import type { Bauprojekt } from './projekt/typen';

const GEMESSEN: RechtRegel[] = ['Höhe über Boden', 'Firsthöhe', 'Abgrabung', 'Frei- und Grünfläche'];

/** Neigung des Grundstücks in der Falllinie, aus den Höhen entlang seiner Grenze. */
export function neigungGrundstueck(lage: Pick<Lage, 'parzelle' | 'gelaende'> & Partial<Pick<Lage, 'gelaendeRaster'>>, ort?: Variante['ort']): number {
  const punkte = lage.parzelle.umriss.flatMap(v => v[0]).flatMap((p, i, a): Punkt[] => { const q = a[(i + 1) % a.length], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 2)); return Array.from({ length: n }, (_, k) => [p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n]); });
  const z = (p: Punkt) => (ort?.gelaende ? gelaendeHoehe(ort.gelaende, p) : null) ?? gelaendeBei(lage, p);
  const hoch = punkte.filter(p => z(p) != null);
  return hoch.length > 2 ? neigungAm(hoch, p => z(p)!) : 0;
}

type Vor = NonNullable<Baurecht['vorwirkung']>;
const hoeheVon = (w: Vor, neigung: number) => (w.amHang != null && neigung > w.hang ? w.amHang : w.hoehe.wert);
const hangVon = (r: Pick<Baurecht, 'hang'>, w: Vor, streng: boolean): NonNullable<Baurecht['hang']> => ({
  herkunft: r.hang?.herkunft ?? w.fundAbgraben, abgrabung: w.fundAbgraben,
  darf: { ...(r.hang?.darf ?? { abgraben: 0 }), ...(streng ? { abgraben: w.abgraben.tiefe, flach: undefined } : { abgraben: w.abgraben.tiefeAmHang, flach: { unter: w.hang, tiefe: w.abgraben.tiefe } }), umfang: w.abgraben.umfang, zugaenge: 'alles', gartenausgang: true, sichtbarHoehe: true },
});

/** In jedem Punkt das Strengere aus der geltenden und der neuen Fassung; ohne neue Fassung dasselbe Recht. */
export function strengeres(r: Baurecht, neigung: number): Baurecht {
  const w = r.vorwirkung;
  if (!w || !r.hoehe) return r;
  const hoch = hoeheVon(w, neigung), kleiner = <T extends { wert: number }>(m: T): T => (m.wert > hoch ? { ...m, wert: hoch, herkunft: w.hoehe.herkunft } : m);
  return { ...r, hoehe: kleiner(r.hoehe), hoeheNach: r.hoeheNach ? { ...r.hoeheNach, unter: kleiner(r.hoeheNach.unter) } : r.hoeheNach, hang: hangVon(r, w, true) };
}

/** Das gezeichnete Haus nach der neuen Fassung allein; leer, wo keine vorwirkt. */
export function vorwirkungMessen(messen: (p: Bauprojekt, v: Variante, r: RechtHier, lage: Lage) => RechtMass[], p: Bauprojekt, v: Variante, r: RechtHier, lage: Lage): RechtMass[] {
  const w = r.vorwirkung;
  if (!w) return [];
  const hoch = hoeheVon(w, neigungGrundstueck(lage, v.ort));
  const neu = { ...r, hoehe: { wert: hoch, name: 'Fassadenhöhe' as const, herkunft: w.hoehe.herkunft }, hoeheNach: null, dachhoehe: { wert: w.giebel, name: 'Firsthöhe' as const, ueberZulaessig: true as const, herkunft: w.hoehe.herkunft }, hang: hangVon(r, w, false), freiflaeche: w.gruen != null ? { wert: w.gruen, name: 'Grünflächenziffer' as const, herkunft: w.hoehe.herkunft } : null };
  return messen(p, v, neu, lage).filter(m => GEMESSEN.includes(m.regel));
}

/** Der Vorbehalt eines Hauses, das die neue Fassung verletzt; null, wenn es beide hält. */
export function vorwirkungSatz(ms: RechtMass[], r: Pick<Baurecht, 'gemeinde' | 'vorwirkung'>): string | null {
  const rot = ms.filter(m => !m.ok && !m.annahme);
  return !rot.length || !r.vorwirkung ? null : `Vorbehalt: Die neue Bauordnung${r.gemeinde ? ` von ${r.gemeinde}` : ''} ist genehmigt und wirkt vor (§ 234 PBG); nach ihr geht dieses Haus nicht: ${rot.map(m => m.satz.replace(/\.$/, '')).join('; ')}.`;
}
