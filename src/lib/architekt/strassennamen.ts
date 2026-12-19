import type { Punkt } from '@/lib/architekt/geometrie';

/**
 * Strassennamen für den Situationsplan (Plansprache Regel 50): aus dem Amtlichen
 * Strassenverzeichnis des Bundes (ch.swisstopo.amtliches-strassenverzeichnis), nie aus
 * der Adresse geraten. Die Vermessung, aus der die Lage kommt, führt keine Namen.
 */
export interface Strasse { name: string; linien: Punkt[][] }

export const STRASSEN_QUELLE = 'Amtliches Strassenverzeichnis © swisstopo';

/** Antwort des Dienstes in Strassen mit Achsen (LV95). Unbrauchbares fällt weg. */
export function strassenAusAntwort(json: unknown): Strasse[] {
  const res = (json as { results?: unknown[] })?.results;
  if (!Array.isArray(res)) return [];
  const linien = (g: unknown): Punkt[][] => {
    const x = g as { type?: string; coordinates?: unknown; geometries?: unknown[] };
    if (x?.type === 'LineString') return [x.coordinates as Punkt[]];
    if (x?.type === 'MultiLineString') return x.coordinates as Punkt[][];
    if (x?.type === 'GeometryCollection') return (x.geometries ?? []).flatMap(linien);
    return [];
  };
  const out = new Map<string, Strasse>();
  for (const f of res as { geometry?: unknown; properties?: { label?: string; stn_label?: string; str_status?: string } }[]) {
    const name = f.properties?.stn_label ?? f.properties?.label;
    if (!name || (f.properties?.str_status && f.properties.str_status !== 'bestehend')) continue;
    const l = linien(f.geometry).filter(v => Array.isArray(v) && v.length >= 2);
    if (!l.length) continue;
    const s = out.get(name) ?? { name, linien: [] };
    s.linien.push(...l);
    out.set(name, s);
  }
  return [...out.values()];
}

export async function strassenLaden([x0, y0, x1, y1]: [number, number, number, number], signal?: AbortSignal): Promise<Strasse[]> {
  const url = 'https://api3.geo.admin.ch/rest/services/ech/MapServer/identify?geometryType=esriGeometryEnvelope'
    + `&geometry=${Math.round(x0)},${Math.round(y0)},${Math.round(x1)},${Math.round(y1)}&sr=2056`
    + '&layers=all:ch.swisstopo.amtliches-strassenverzeichnis&tolerance=0&returnGeometry=true&geometryFormat=geojson&limit=50';
  const r = await fetch(url, { signal });
  if (!r.ok) return [];
  return strassenAusAntwort(await r.json());
}

/**
 * Wo der Name steht: auf dem längsten Stück der Achse innerhalb des Ausschnitts (mit Rand),
 * längs, nie auf dem Kopf. Ohne Stück von mindestens `min` Metern kein Name.
 */
export function namenSetzen(strassen: Strasse[], [x0, y0, x1, y1]: [number, number, number, number], rand: number, min: number): { name: string; mitte: Punkt; grad: number }[] {
  const [ax, ay, bx, by] = [x0 + rand, y0 + rand, x1 - rand, y1 - rand];
  // Ein Stück der Achse auf den Ausschnitt gekürzt (Liang-Barsky): lange gerade Stücke reichen oft über den Rand.
  const kuerzen = (a: Punkt, b: Punkt): [Punkt, Punkt] | null => {
    let t0 = 0, t1 = 1;
    const dx = b[0] - a[0], dy = b[1] - a[1];
    for (const [pp, q] of [[-dx, a[0] - ax], [dx, bx - a[0]], [-dy, a[1] - ay], [dy, by - a[1]]]) {
      if (pp === 0) { if (q < 0) return null; continue; }
      const t = q / pp;
      if (pp < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
      if (t0 > t1) return null;
    }
    return [[a[0] + t0 * dx, a[1] + t0 * dy], [a[0] + t1 * dx, a[1] + t1 * dy]];
  };
  const out: { name: string; mitte: Punkt; grad: number }[] = [];
  for (const s of strassen) {
    let best: { l: number; a: Punkt; b: Punkt } | null = null;
    for (const l of s.linien) for (let i = 0; i + 1 < l.length; i++) {
      const st = kuerzen(l[i], l[i + 1]);
      if (!st) continue;
      const [a, b] = st;
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (!best || len > best.l) best = { l: len, a, b };
    }
    if (!best || best.l < min) continue;
    // Bildwinkel: y zeigt im Plan nach unten.
    let grad = (-Math.atan2(best.b[1] - best.a[1], best.b[0] - best.a[0]) * 180) / Math.PI;
    while (grad > 90) grad -= 180;
    while (grad <= -90) grad += 180;
    out.push({ name: s.name, mitte: [(best.a[0] + best.b[0]) / 2, (best.a[1] + best.b[1]) / 2], grad });
  }
  return out;
}
