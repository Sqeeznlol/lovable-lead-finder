/**
 * Das Gelände um die Parzelle als Raster aus swissALTI3D (24. Dezember, Julian: «jede Zeichnung zeigt ein Haus, wie
 * es gebaut wird»): bis dahin stand das Ortsmodell auf einer Ebene, obwohl der Hang an der Bergstrasse in Stäfa
 * rund 6 % nach Süden fällt (gemessen unten, `hangIm`).
 *
 * Geholt wird in einer einzigen Abfrage beim Höhendienst des Bundes (profile.json mit `only_requested_points`): alle
 * Rasterpunkte als eine Linie, Zeile um Zeile hin und zurück. Gemessen am 24. Dezember 2026: 1'681 Punkte (41 × 41,
 * 4 m) in 0.7 Sekunden, 2'601 in 0.9; ab 5'000 Punkten antwortet der Dienst mit 413. COMB ist dort DTM2, also
 * swissALTI3D auf 2 m.
 *
 * Gestuft wird wie ein Geländemodell aus Karton: Platten von `STUFE_M` Höhe, jede Platte bis zur Höhenlinie in der
 * Mitte zwischen zwei Stufen (`stufenRinge`), so liegt die Stufe im Mittel auf dem Gelände.
 */
import type { Punkt } from './geometrie';
import { LAGE_FRIST_MS, LAGE_HOEHE } from './lage-daten';

/** Abstand der Rasterpunkte, Meter: halb so fein wie nötig wäre teuer, doppelt so grob verliert Böschungen am Haus. */
export const RASTER_SCHRITT = 4;
/** Höhe einer Stufe im Modell, Meter. */
export const STUFE_M = 1;
/** Höchstzahl Punkte je Abfrage beim Bund (413 darüber, nachgesehen am 24. Dezember 2026). */
export const HOECHSTENS_PUNKTE = 5000;

export interface GelaendeRaster {
  /** Südwestlicher Rasterpunkt (LV95). */
  x0: number;
  y0: number;
  schritt: number;
  nx: number;
  ny: number;
  /** Höhe über Meer je Punkt, Zeile um Zeile von Süden (z[j × nx + i] bei x0 + i·schritt, y0 + j·schritt). */
  z: number[];
}

/** Das Raster um eine Mitte: quadratisch, ungerade Zahl Punkte je Seite, Mitte auf ganze Meter. */
export function rasterAufbau(mitte: Punkt, radius: number, schritt = RASTER_SCHRITT): Omit<GelaendeRaster, 'z'> {
  const n = 2 * Math.ceil(radius / schritt) + 1;
  const h = ((n - 1) / 2) * schritt;
  return { x0: Math.round(mitte[0]) - h, y0: Math.round(mitte[1]) - h, schritt, nx: n, ny: n };
}

/** Die Punkte in der Reihenfolge der Abfrage: Zeile um Zeile, jede zweite rückwärts (die Linie springt nie quer). */
export function rasterPunkte(a: Omit<GelaendeRaster, 'z'>): Punkt[] {
  const out: Punkt[] = [];
  for (let j = 0; j < a.ny; j++) {
    const zeile: Punkt[] = Array.from({ length: a.nx }, (_, i) => [a.x0 + i * a.schritt, a.y0 + j * a.schritt]);
    out.push(...(j % 2 ? zeile.reverse() : zeile));
  }
  return out;
}

/** Die Antwort des Bundes als Raster. Null, wenn sie nicht genau die verlangten Punkte enthält. */
export function rasterAus(antwort: unknown, a: Omit<GelaendeRaster, 'z'>): GelaendeRaster | null {
  const punkte = rasterPunkte(a);
  if (!Array.isArray(antwort) || antwort.length !== punkte.length) return null;
  const z = new Array<number>(a.nx * a.ny);
  for (let k = 0; k < punkte.length; k++) {
    const x = antwort[k] as { alts?: { COMB?: unknown }; easting?: unknown; northing?: unknown } | null;
    const h = Number(x?.alts?.COMB), e = Number(x?.easting), n = Number(x?.northing);
    if (!Number.isFinite(h) || !Number.isFinite(e) || !Number.isFinite(n) || Math.hypot(e - punkte[k][0], n - punkte[k][1]) > 0.05) return null;
    const i = Math.round((punkte[k][0] - a.x0) / a.schritt), j = Math.round((punkte[k][1] - a.y0) / a.schritt);
    z[j * a.nx + i] = h;
  }
  return { ...a, z };
}

/** Holt das Raster beim Bund, mit Frist wie jede Abfrage der Studie. Wirft, wenn er nicht oder falsch antwortet. */
export async function rasterHolen(mitte: Punkt, radius: number, signal?: AbortSignal): Promise<GelaendeRaster> {
  const a = rasterAufbau(mitte, radius);
  const punkte = rasterPunkte(a);
  if (punkte.length > HOECHSTENS_PUNKTE) throw new Error(`Zu viele Punkte für den Höhendienst (${punkte.length}).`);
  const frist = new AbortController(), ab = () => frist.abort();
  if (signal?.aborted) frist.abort();
  signal?.addEventListener('abort', ab);
  const uhr = setTimeout(ab, LAGE_FRIST_MS);
  try {
    const r = await fetch(`${LAGE_HOEHE}?sr=2056&only_requested_points=true`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'LineString', coordinates: punkte }), signal: frist.signal,
    });
    if (!r.ok) throw new Error(`Der Höhendienst des Bundes antwortet mit ${r.status}.`);
    const raster = rasterAus(await r.json(), a);
    if (!raster) throw new Error('Der Höhendienst des Bundes antwortet nicht mit den verlangten Punkten.');
    return raster;
  } finally {
    clearTimeout(uhr);
    signal?.removeEventListener('abort', ab);
  }
}

/** Rand des Rasters um die Parzelle, Meter: Nachbarn im gemeinsamen Projekt liegen bis so weit draussen. */
export const RASTER_RAND = 40;

/** Das Raster um eine Parzelle für die Studie: so gross, wie eine Abfrage beim Bund es zulässt. */
export function rasterUmParzelle(k: [number, number, number, number], signal?: AbortSignal): Promise<GelaendeRaster> {
  const r = Math.max(k[2] - k[0], k[3] - k[1]) / 2 + RASTER_RAND;
  const hoechstens = Math.floor((Math.floor(Math.sqrt(HOECHSTENS_PUNKTE)) - 1) / 2) * RASTER_SCHRITT - RASTER_SCHRITT;
  return rasterHolen([(k[0] + k[2]) / 2, (k[1] + k[3]) / 2], Math.min(r, hoechstens), signal);
}

/** Liegt das Rechteck [x0, y0, x1, y1] ganz im Raster? */
export const imRaster = (r: GelaendeRaster, k: [number, number, number, number]): boolean =>
  k[0] >= r.x0 && k[1] >= r.y0 && k[2] <= r.x0 + (r.nx - 1) * r.schritt && k[3] <= r.y0 + (r.ny - 1) * r.schritt;

/** Höhe über Meer an einem Punkt, bilinear zwischen den Rasterpunkten; ausserhalb die des nächsten Randes. */
export function hoeheIm(r: GelaendeRaster, p: Punkt): number {
  const fx = Math.min(r.nx - 1, Math.max(0, (p[0] - r.x0) / r.schritt)), fy = Math.min(r.ny - 1, Math.max(0, (p[1] - r.y0) / r.schritt));
  const i = Math.min(r.nx - 2, Math.floor(fx)), j = Math.min(r.ny - 2, Math.floor(fy));
  const u = fx - i, v = fy - j, z = (a: number, b: number) => r.z[b * r.nx + a];
  return z(i, j) * (1 - u) * (1 - v) + z(i + 1, j) * u * (1 - v) + z(i, j + 1) * (1 - u) * v + z(i + 1, j + 1) * u * v;
}

/** Ein Raster aus einer Höhenfunktion, das das Rechteck [x0, y0, x1, y1] enthält (die Ebene des Orts, axonometrie.ts). */
export function rasterVon(hoehe: (p: Punkt) => number, k: [number, number, number, number], schritt = RASTER_SCHRITT): GelaendeRaster {
  const x0 = Math.floor(k[0]), y0 = Math.floor(k[1]), nx = Math.ceil((k[2] - x0) / schritt) + 1, ny = Math.ceil((k[3] - y0) / schritt) + 1;
  return { x0, y0, schritt, nx, ny, z: Array.from({ length: nx * ny }, (_, i) => hoehe([x0 + (i % nx) * schritt, y0 + Math.floor(i / nx) * schritt])) };
}

/** Die Stufe, auf der ein Punkt im Modell liegt: die Höhe auf `stufe` gerundet. */
export const stufeVon = (z: number, stufe = STUFE_M) => Math.round(z / stufe) * stufe;

/**
 * Wie das Gelände um eine Mitte fällt: Ebene nach kleinsten Quadraten durch alle Rasterpunkte im Umkreis. `fall` ist
 * die Richtung, in die es abwärts geht (Grad, 0 = Ost, 90 = Nord), `prozent` die Neigung der Ebene.
 */
export function hangIm(r: GelaendeRaster, mitte: Punkt, radius: number): { prozent: number; fall: number; richtung: string } {
  // Um die Mitte gerechnet: mit den siebenstelligen Zahlen des Landesnetzes litte die Genauigkeit.
  let n = 0, sx = 0, sy = 0, sz = 0, sxx = 0, syy = 0, sxy = 0, sxz = 0, syz = 0;
  for (let j = 0; j < r.ny; j++) for (let i = 0; i < r.nx; i++) {
    const x = r.x0 + i * r.schritt - mitte[0], y = r.y0 + j * r.schritt - mitte[1];
    if (x * x + y * y > radius * radius) continue;
    const z = r.z[j * r.nx + i];
    n++; sx += x; sy += y; sz += z; sxx += x * x; syy += y * y; sxy += x * y; sxz += x * z; syz += y * z;
  }
  // Normalgleichungen für z = a·x + b·y + c, mit den Mittelwerten zentriert.
  const mx = sx / n, my = sy / n, mz = sz / n;
  const cxx = sxx / n - mx * mx, cyy = syy / n - my * my, cxy = sxy / n - mx * my, cxz = sxz / n - mx * mz, cyz = syz / n - my * mz;
  const det = cxx * cyy - cxy * cxy;
  const a = (cxz * cyy - cyz * cxy) / det, b = (cyz * cxx - cxz * cxy) / det;
  const fall = (((Math.atan2(-b, -a) * 180) / Math.PI) + 360) % 360;
  const namen = ['Osten', 'Nordosten', 'Norden', 'Nordwesten', 'Westen', 'Südwesten', 'Süden', 'Südosten'];
  return { prozent: Math.hypot(a, b) * 100, fall, richtung: namen[Math.round(fall / 45) % 8] };
}

/** Ein Ausschnitt des Rasters, der das Rechteck [x0, y0, x1, y1] ganz enthält (auf Rasterpunkte nach aussen gerundet). */
export function ausschnitt(r: GelaendeRaster, k: [number, number, number, number]): GelaendeRaster {
  const i0 = Math.max(0, Math.floor((k[0] - r.x0) / r.schritt)), i1 = Math.min(r.nx - 1, Math.ceil((k[2] - r.x0) / r.schritt));
  const j0 = Math.max(0, Math.floor((k[1] - r.y0) / r.schritt)), j1 = Math.min(r.ny - 1, Math.ceil((k[3] - r.y0) / r.schritt));
  const nx = i1 - i0 + 1, ny = j1 - j0 + 1;
  const z: number[] = [];
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) z.push(r.z[j * r.nx + i]);
  return { x0: r.x0 + i0 * r.schritt, y0: r.y0 + j0 * r.schritt, schritt: r.schritt, nx, ny, z };
}

/**
 * Die Umrisse der Fläche, auf der das Gelände mindestens `hoehe` erreicht (Marching Squares, linear auf den Kanten).
 * Das Raster ist dafür mit einem Rand umgeben, der tiefer liegt als jede Stufe und dieselben Koordinaten hat wie der
 * Rand des Rasters: so schliesst jeder Umriss am Rand des Modells, und der Rand ist die Schnittkante.
 * Die Fläche liegt links jedes Umrisses: Aussenringe gegen den Uhrzeigersinn, Löcher im Uhrzeigersinn, wie sie ein
 * SVG-Pfad mit «nonzero» füllt. In einem Sattel (zwei gegenüberliegende Ecken darüber) entscheidet die Mitte der Zelle.
 */
export function stufenRinge(r: GelaendeRaster, hoehe: number): Punkt[][] {
  const NX = r.nx + 2, NY = r.ny + 2;
  const TIEF = hoehe - 1e9;
  const zAt = (I: number, J: number) => (I === 0 || J === 0 || I === NX - 1 || J === NY - 1 ? TIEF : r.z[(J - 1) * r.nx + (I - 1)]);
  const xAt = (I: number) => r.x0 + Math.min(r.nx - 1, Math.max(0, I - 1)) * r.schritt;
  const yAt = (J: number) => r.y0 + Math.min(r.ny - 1, Math.max(0, J - 1)) * r.schritt;
  const drin = (I: number, J: number) => zAt(I, J) >= hoehe;
  // Kante «h:I:J» von (I, J) nach (I+1, J), «v:I:J» von (I, J) nach (I, J+1).
  const punkt = new Map<string, Punkt>();
  const auf = (k: string, a: [number, number], b: [number, number]): string => {
    if (!punkt.has(k)) {
      const za = zAt(...a), zb = zAt(...b), t = Math.min(1, Math.max(0, (hoehe - za) / (zb - za)));
      punkt.set(k, [xAt(a[0]) + (xAt(b[0]) - xAt(a[0])) * t, yAt(a[1]) + (yAt(b[1]) - yAt(a[1])) * t]);
    }
    return k;
  };
  const weiter = new Map<string, string>();
  for (let J = 0; J < NY - 1; J++) for (let I = 0; I < NX - 1; I++) {
    // Ecken gegen den Uhrzeigersinn: unten links, unten rechts, oben rechts, oben links.
    const ecken: [number, number][] = [[I, J], [I + 1, J], [I + 1, J + 1], [I, J + 1]];
    const innen = ecken.map(e => drin(...e));
    if (innen.every(x => x) || innen.every(x => !x)) continue;
    const kanten = [`h:${I}:${J}`, `v:${I + 1}:${J}`, `h:${I}:${J + 1}`, `v:${I}:${J}`];
    // Auf dem Weg um die Zelle: «aus» (innen nach aussen) und «ein» (aussen nach innen), abwechselnd.
    const wechsel: { k: string; aus: boolean }[] = [];
    for (let e = 0; e < 4; e++) {
      const a = innen[e], b = innen[(e + 1) % 4];
      if (a !== b) wechsel.push({ k: auf(kanten[e], ecken[e], ecken[(e + 1) % 4]), aus: a });
    }
    const sattel = wechsel.length === 4;
    const mitteDrin = sattel && ecken.reduce((s, e) => s + zAt(...e), 0) / 4 >= hoehe;
    for (let w = 0; w < wechsel.length; w++) {
      if (!wechsel[w].aus) continue;
      // Hängt die Fläche durch die Mitte zusammen, führt jedes «aus» zum nächsten «ein», sonst zum vorigen.
      const zu = sattel && !mitteDrin ? wechsel[(w + wechsel.length - 1) % wechsel.length] : wechsel[(w + 1) % wechsel.length];
      weiter.set(wechsel[w].k, zu.k);
    }
  }
  const ringe: Punkt[][] = [];
  const besucht = new Set<string>();
  for (const start of weiter.keys()) {
    if (besucht.has(start)) continue;
    const ring: Punkt[] = [];
    let k: string | undefined = start;
    while (k && !besucht.has(k)) {
      besucht.add(k);
      const p = punkt.get(k)!;
      const q = ring[ring.length - 1];
      if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-6) ring.push(p);
      k = weiter.get(k);
    }
    if (ring.length > 2 && Math.hypot(ring[0][0] - ring[ring.length - 1][0], ring[0][1] - ring[ring.length - 1][1]) < 1e-6) ring.pop();
    if (ring.length >= 3) ringe.push(ring);
  }
  return ringe;
}
