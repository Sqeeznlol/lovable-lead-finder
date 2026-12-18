/**
 * Was der Schnitt A–A braucht, ohne Zeichnung: wo er durch das Grundstück
 * läuft, was er schneidet (Häuser, Geschosse, Grenzen, Baulinien) und das
 * Gelände entlang der Linie.
 *
 * Die Linie liegt quer zum ersten Haus durch seine Mitte, wie ein
 * Architekt den Querschnitt legt: so zeigt er die Tiefe des Hauses, die
 * Abstände zu beiden Grenzen und das Gelände dazwischen. Links im Bild
 * liegt A, rechts B; geschaut wird so, dass Norden eher vorne liegt.
 */
import { abstandPunktStrecke, enthaelt, kanten, type Flaeche, type Punkt, type Ring } from '@/lib/architekt/geometrie';
import { LAGE_FRIST_MS, LAGE_HOEHE } from '@/lib/architekt/lage-daten';
import { gelaendeBei } from '@/lib/architekt/volumen';
import type { Baukoerper, Geschoss, Grenzstueck, Lage } from '@/lib/architekt/typen';

/** So weit zeigt der Schnitt über die Grenze hinaus, Meter: wie es beim Nachbarn weitergeht. */
export const SCHNITT_RAND = 6;

export interface Achse {
  /** Ein Punkt der Linie (Mitte des ersten Hauses) und ihre Richtung von A nach B (Einheitsvektor). */
  o: Punkt;
  u: Punkt;
  /** Wohin der Betrachter schaut: quer zur Linie. */
  blick: Punkt;
}

const punkt = (a: Achse, t: number): Punkt => [a.o[0] + a.u[0] * t, a.o[1] + a.u[1] * t];
export const aufAchse = (a: Achse, t: number): Punkt => punkt(a, t);

/** Die Achse quer zu einem Haus. Der Blick geht nach Norden, liegt die Linie Nord-Süd, nach Osten. */
export function achseDurch(k: Pick<Baukoerper, 'mitte' | 'richtung'>): Achse {
  let u: Punkt = [-Math.sin(k.richtung), Math.cos(k.richtung)];
  // Blick = u um 90° im Gegenuhrzeigersinn: dann liegt rechts im Bild, wohin u zeigt.
  let blick: Punkt = [-u[1], u[0]];
  if (blick[1] < -1e-9 || (Math.abs(blick[1]) <= 1e-9 && blick[0] < 0)) { u = [-u[0], -u[1]]; blick = [-blick[0], -blick[1]]; }
  return { o: k.mitte, u, blick };
}

/** Wo die Linie einen Ring kreuzt, als Lage auf der Achse. */
function kreuzungen(a: Achse, r: Ring): number[] {
  const n: Punkt = [-a.u[1], a.u[0]];
  const ts: number[] = [];
  for (const k of kanten(r)) {
    const dp = (k.a[0] - a.o[0]) * n[0] + (k.a[1] - a.o[1]) * n[1];
    const dq = (k.b[0] - a.o[0]) * n[0] + (k.b[1] - a.o[1]) * n[1];
    if ((dp > 0) === (dq > 0) || dp === dq) continue;
    const f = dp / (dp - dq);
    const x = k.a[0] + (k.b[0] - k.a[0]) * f, y = k.a[1] + (k.b[1] - k.a[1]) * f;
    ts.push((x - a.o[0]) * a.u[0] + (y - a.o[1]) * a.u[1]);
  }
  return ts;
}

/** Die Abschnitte der Linie, die in der Fläche liegen (Löcher ausgenommen), der Reihe nach. */
export function abschnitte(a: Achse, f: Flaeche | Ring): [number, number][] {
  // Ein Ring ist eine Liste von Punkten (die erste Zahl liegt zwei Stufen tief), eine Fläche liegt drei Stufen tiefer.
  const ringe: Ring[] = typeof (f as Ring)[0]?.[0] === 'number' ? [f as Ring] : (f as Flaeche).flatMap(v => v);
  const ts = ringe.flatMap(r => kreuzungen(a, r)).sort((x, y) => x - y);
  const out: [number, number][] = [];
  for (let i = 0; i + 1 < ts.length; i += 2) if (ts[i + 1] - ts[i] > 1e-6) out.push([ts[i], ts[i + 1]]);
  return out;
}

/** Der Abschnitt des Grundstücks, in dem das Haus steht (er enthält die Mitte der Achse). */
export function grundstueckAufAchse(a: Achse, grundstueck: Flaeche): [number, number] | null {
  const ab = abschnitte(a, grundstueck);
  return ab.find(([x, y]) => x <= 1e-6 && y >= -1e-6) ?? null;
}

/** Ein geschnittenes Geschoss: wo es auf der Achse liegt und in welcher Höhe, relativ zu ±0.00 des Schnitts. */
export interface GeschossImSchnitt { name: string; art: Geschoss['art']; von: number; bis: number; z0: number; z1: number }

/**
 * Alles, was die Linie von den Häusern schneidet. Höhen relativ zu ±0.00, dem Erdgeschossboden des ersten Hauses;
 * jedes Haus steht um seinen Versatz höher oder tiefer (`versatz`, Meter; ohne Angabe die Differenz der Koten).
 */
export function geschosseImSchnitt(a: Achse, koerper: Baukoerper[], versatz?: (k: Baukoerper, i: number) => number): GeschossImSchnitt[] {
  const null0 = koerper[0]?.kote ?? 0;
  return koerper.flatMap((k, i) => {
    const v = versatz ? versatz(k, i) : k.kote != null && koerper[0]?.kote != null ? k.kote - null0 : 0;
    return k.geschosse.flatMap(g => abschnitte(a, g.umriss).map(([von, bis]) => ({ name: g.name, art: g.art, von, bis, z0: g.von + v, z1: g.bis + v })));
  });
}

/** Ein Haus, das die Linie nicht schneidet, aber in Blickrichtung dahinter steht: in Ansicht, als Umriss je Geschoss. */
export interface HausInAnsicht { index: number; geschosse: { art: Geschoss['art']; von: number; bis: number; z0: number; z1: number }[] }

/**
 * Die Häuser hinter der Schnittebene, wie ein Architekt sie in Ansicht zeichnet: jedes Geschoss auf die Achse
 * projiziert. Nur, was in Blickrichtung liegt; was vor der Ebene steht, sähe der Betrachter im Rücken.
 */
export function haeuserInAnsicht(a: Achse, koerper: Baukoerper[], versatz: (k: Baukoerper, i: number) => number): HausInAnsicht[] {
  const out: HausInAnsicht[] = [];
  koerper.forEach((k, i) => {
    if (k.geschosse.some(g => abschnitte(a, g.umriss).length)) return;
    if ((k.mitte[0] - a.o[0]) * a.blick[0] + (k.mitte[1] - a.o[1]) * a.blick[1] <= 0) return;
    const v = versatz(k, i);
    out.push({ index: i, geschosse: k.geschosse.filter(g => g.art !== 'unter').map(g => {
      const ts = g.umriss.map(p => (p[0] - a.o[0]) * a.u[0] + (p[1] - a.o[1]) * a.u[1]);
      return { art: g.art, von: Math.min(...ts), bis: Math.max(...ts), z0: g.von + v, z1: g.bis + v };
    }) });
  });
  return out;
}

/** Wo die Linie den festgelegten Gewässerraum quert. */
export function sperrAufAchse(a: Achse, lage: Pick<Lage, 'sperrflaechen'>, von: number, bis: number): [number, number][] {
  return lage.sperrflaechen.flatMap(s => abschnitte(a, s.umriss))
    .map(([x, y]) => [Math.max(von, x), Math.min(bis, y)] as [number, number]).filter(([x, y]) => y - x > 0.05);
}

/** Das Grenzstück, das an dieser Stelle der Achse liegt: sein verlangter Abstand und ob dort die Baulinie gilt. */
export function grenzstueckBei(a: Achse, grenze: Grenzstueck[], t: number): Grenzstueck | null {
  const p = punkt(a, t);
  let best: Grenzstueck | null = null, d = 0.5;
  for (const g of grenze) { const e = abstandPunktStrecke(p, g.a, g.b); if (e < d) { d = e; best = g; } }
  return best;
}

/** Wo die Linie eine Verkehrsbaulinie kreuzt. */
export function baulinienAufAchse(a: Achse, lage: Pick<Lage, 'baulinien'>, von: number, bis: number): number[] {
  const n: Punkt = [-a.u[1], a.u[0]];
  const ts: number[] = [];
  for (const b of lage.baulinien) {
    if (!b.verkehr) continue;
    for (let i = 0; i + 1 < b.linie.length; i++) {
      const p = b.linie[i], q = b.linie[i + 1];
      const dp = (p[0] - a.o[0]) * n[0] + (p[1] - a.o[1]) * n[1], dq = (q[0] - a.o[0]) * n[0] + (q[1] - a.o[1]) * n[1];
      if ((dp > 0) === (dq > 0) || dp === dq) continue;
      const f = dp / (dp - dq);
      const t = (p[0] + (q[0] - p[0]) * f - a.o[0]) * a.u[0] + (p[1] + (q[1] - p[1]) * f - a.o[1]) * a.u[1];
      if (t >= von && t <= bis) ts.push(t);
    }
  }
  return [...new Set(ts.map(t => Math.round(t * 100) / 100))].sort((x, y) => x - y);
}

/** Was jenseits der Grenze liegt: die Strasse oder die Nummer der Nachbarparzelle. */
export function jenseits(a: Achse, lage: Pick<Lage, 'nachbarn' | 'boden'>, t: number, eigene: string[] = []): string | null {
  const p = punkt(a, t);
  if (lage.boden.some(b => (b.art === 'strasse' || b.art === 'trottoir' || b.art === 'verkehrsinsel') && enthaelt(b.umriss, p))) return 'Strasse';
  if (lage.boden.some(b => b.art === 'weg' && enthaelt(b.umriss, p))) return 'Weg';
  if (lage.boden.some(b => b.art === 'gewaesser' && enthaelt(b.umriss, p))) return 'Gewässer';
  const n = lage.nachbarn.find(x => !eigene.includes(x.nummer) && enthaelt(x.umriss, p));
  return n ? `Parzelle ${n.nummer}` : null;
}

export interface Profil {
  /** Lage auf der Achse und Höhe über Meer. */
  punkte: { t: number; z: number }[];
  /** Woher: das Geländemodell des Bundes entlang der Linie, oder die Höhen an den Ecken der Parzelle gemittelt. */
  quelle: 'bund' | 'ecken';
}

/**
 * Das Gelände entlang der Achse aus den Höhen an den Ecken der Parzelle: der Rückfall, wenn der Dienst nicht
 * antwortet. Nur über der Hauptparzelle: dort liegen die Höhen. Darüber hinaus fortgeschrieben, lag es über einer
 * dazugenommenen Parzelle 3.5 bis 4.5 m zu hoch (Neubrunnenstrasse 15 mit 2797, gemessen am 18. Dezember 2026).
 */
export function profilAusEcken(a: Achse, lage: Pick<Lage, 'gelaende' | 'parzelle'>, von: number, bis: number): Profil | null {
  if (!lage.gelaende.length) return null;
  const ueber = abschnitte(a, lage.parzelle.umriss).find(([x, y]) => x <= 1e-6 && y >= -1e-6);
  if (ueber) { von = Math.max(von, ueber[0]); bis = Math.min(bis, ueber[1]); }
  const n = Math.max(2, Math.ceil((bis - von) / 2) + 1);
  const punkte = Array.from({ length: n }, (_, i) => { const t = von + ((bis - von) * i) / (n - 1); return { t, z: gelaendeBei(lage, punkt(a, t))! }; });
  return { punkte, quelle: 'ecken' };
}

/**
 * Das Gelände entlang der Achse beim Bund (swissALTI3D, auf 10 cm). Gemessen am 18. Dezember 2026: der Dienst
 * nimmt die Linie per GET und gibt die verlangte Zahl Punkte gleichmässig verteilt zurück.
 */
export async function profilHolen(a: Achse, von: number, bis: number, signal?: AbortSignal): Promise<Profil> {
  const A = punkt(a, von), B = punkt(a, bis);
  const geom = JSON.stringify({ type: 'LineString', coordinates: [A.map(x => Math.round(x * 100) / 100), B.map(x => Math.round(x * 100) / 100)] });
  const anzahl = Math.max(20, Math.min(200, Math.round(bis - von)));
  // Mit Frist wie jede Abfrage der Studie: hängt der Dienst, bleibt der Schnitt beim Rückfall und sagt es.
  const frist = new AbortController(), ab = () => frist.abort();
  if (signal?.aborted) frist.abort();
  signal?.addEventListener('abort', ab);
  const uhr = setTimeout(ab, LAGE_FRIST_MS);
  try {
    const r = await fetch(`${LAGE_HOEHE}?${new URLSearchParams({ geom, sr: '2056', nb_points: String(anzahl) })}`, { signal: frist.signal });
    if (!r.ok) throw new Error(`Der Höhendienst des Bundes antwortet mit ${r.status}.`);
    return { punkte: profilAus(await r.json(), von), quelle: 'bund' };
  } finally {
    clearTimeout(uhr);
    signal?.removeEventListener('abort', ab);
  }
}

/** Die Antwort des Bundes in Punkte auf der Achse. Wirft, wenn sie nicht passt. */
export function profilAus(antwort: unknown, von: number): Profil['punkte'] {
  if (!Array.isArray(antwort) || antwort.length < 2) throw new Error('Der Höhendienst des Bundes antwortet ohne Profil.');
  const punkte = antwort.map(x => {
    const p = x as { dist?: unknown; alts?: { COMB?: unknown } };
    return { t: von + Number(p.dist), z: Number(p.alts?.COMB) };
  });
  if (punkte.some(p => !Number.isFinite(p.t) || !Number.isFinite(p.z))) throw new Error('Der Höhendienst des Bundes antwortet ohne Höhen.');
  return punkte;
}

/** Das mittlere Gelände über einen Abschnitt der Achse. */
export function mittelUeber(p: Profil['punkte'], von: number, bis: number): number {
  const n = 20;
  let s = 0;
  for (let i = 0; i <= n; i++) s += hoeheBei(p, von + ((bis - von) * i) / n);
  return s / (n + 1);
}

/** Die Höhe des Profils an einer Stelle der Achse, linear zwischen den Punkten. */
export function hoeheBei(p: Profil['punkte'], t: number): number {
  if (t <= p[0].t) return p[0].z;
  for (let i = 1; i < p.length; i++) if (t <= p[i].t) { const f = (t - p[i - 1].t) / (p[i].t - p[i - 1].t || 1); return p[i - 1].z + (p[i].z - p[i - 1].z) * f; }
  return p[p.length - 1].z;
}

const RICHTUNGEN = ['Osten', 'Nordosten', 'Norden', 'Nordwesten', 'Westen', 'Südwesten', 'Süden', 'Südosten'];
/** «Blick nach Norden» und so weiter, auf eine von acht Richtungen gerundet. */
export function blickText(v: Punkt): string {
  const w = ((Math.atan2(v[1], v[0]) * 180) / Math.PI + 360) % 360;
  return `Blick nach ${RICHTUNGEN[Math.round(w / 45) % 8]}`;
}
