/**
 * Von wo man wirklich kommt, einmal für den ganzen Bericht (neunte Abnahme, 27. Dezember: in Horgen stand auf «Lage» und «Garten und Zugang» «Zugang und Lärm
 * von Südosten», auf «Setzung» «Nordwesten», und das Risiko «Baustellenzufahrt» mass 0.2 m Grenze an der Strasse, zu der kein Weg führt). Gelesen aus dem Satz
 * der gezeigten Variante, der am gezeichneten Weg hängt (projekt/stand.ts); ohne Weg aus der Ortsanalyse.
 */
import type { Punkt } from '@/lib/architekt/geometrie';
import type { Bauprojekt } from '@/lib/architekt/projekt/typen';
import type { Variante } from '@/lib/architekt/typen';

const abstand = (p: Punkt, a: Punkt, b: Punkt) => { const l = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2, t = l < 1e-9 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l)); return Math.hypot(a[0] + (b[0] - a[0]) * t - p[0], a[1] + (b[1] - a[1]) * t - p[1]); };

/** «von einem Weg im Nordwesten»; null, wo die Studie keinen Zugang kennt. */
export function zugangOrt(v: Pick<Variante, 'setzung'> | null | undefined): string | null {
  for (const s of v?.setzung ?? []) { const m = /^Zugang (von [^:(.]+?)(?:\s*\(|:|\.|$)/.exec(s); if (m) return m[1].trim(); const u = /Zugang liegt im ([A-ZÄÖÜ]\p{L}+)/u.exec(s); if (u) return `über Nachbarland im ${u[1]}`; }
  return null;
}
/** Wo der gezeichnete Weg die Grenze erreicht: Strasse oder Weg, und wie lang die Parzelle dort anstösst, Meter; ohne Weg die Ortsanalyse, null ohne beides. */
export function zugangGrenze(v: Variante | null, p: Pick<Bauprojekt, 'aussen'> | null): { art: 'strasse' | 'weg'; laenge: number } | null {
  const enden = (p?.aussen?.eingaenge ?? []).filter(e => e.weg && !e.an).map(e => e.weg![e.weg!.length - 1]), offen = (v?.baufeld.grenze ?? []).filter(g => g.art !== 'nachbar'), z = v?.ort?.zugang ?? null;
  if (!enden.length || !offen.length) return z;
  const laengen = enden.map(e => {
    const start = offen.reduce((a, b) => (abstand(e, b.a, b.b) < abstand(e, a.a, a.b) ? b : a)), kette = [start], nah = (a: Punkt, b: Punkt) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.05;
    for (let n = 0; n < kette.length; n++) for (const g of offen) if (g.art === start.art && !kette.includes(g) && [g.a, g.b].some(q => nah(q, kette[n].a) || nah(q, kette[n].b))) kette.push(g);
    return { art: start.art === 'strasse' ? 'strasse' as const : 'weg' as const, laenge: kette.reduce((s, g) => s + g.laenge, 0) };
  });
  return laengen.sort((a, b) => b.laenge - a.laenge)[0];
}
