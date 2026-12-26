/**
 * Was auf den drei Bildern der Visualisierung steht, ohne Grafik gerechnet
 * (das Zeichnen macht bilder.ts mit Three.js): Häuser aus dem Bauprojekt,
 * Gelände als Ebene aus den Höhenpunkten des Bundes, Bäume, Wege,
 * Sitzplätze, Menschen als Massstab, Wasser, Nachbarhäuser, Kameras und
 * Sonne für Ort und Zeit.
 *
 * Koordinaten: Meter um einen Ursprung beim ersten Haus. `x` Ost, `n` Nord,
 * Höhe über dem Erdgeschoss des ersten Hauses. Rund um die Häuser gilt
 * kein Zufall: Bäume und Menschen stehen jedes Mal am selben Ort, damit
 * zwei Bilder desselben Projekts vergleichbar sind.
 *
 * Keine Namen von Eigentümern: in keinem Typ ein Feld dafür.
 */
import { enthaelt, abstandPunktStrecke, type Flaeche, type Punkt, type Ring } from '@/lib/architekt/geometrie';
import { bauteile, type Quader } from '@/lib/architekt/projekt/gltf';
import { dachmodell, type DachArt } from '@/lib/architekt/projekt/dach';
import { lv95ZuWgs, sonnenstand, type Ort } from '@/lib/architekt/projekt/ort';
import type { Bauprojekt } from '@/lib/architekt/projekt/typen';
import type { WandArt } from '@/lib/architekt/projekt/wand';
import type { Variante } from '@/lib/architekt/typen';

export const UNTERSCHRIFT = 'Visualisierung aus dem Projekt, Massstab und Lage aus den Plänen';
export const VIS_QUELLEN = [
  'Luftbild: SWISSIMAGE © swisstopo',
  'Gelände: Höhenpunkte des Bundes (swissALTI3D), als Ebene',
  'Nachbarhäuser: Vermessung und Gebäuderegister, Höhe aus den Geschossen',
  'Sonne: Sonnenstand für Ort, Datum und Uhrzeit',
  'Bäume, Wege und Menschen: Annahme zur Darstellung',
];

export type BildArt = 'garten' | 'vogel' | 'abend';
export const BILD_TITEL: Record<BildArt, string> = {
  garten: 'Vom Garten auf Augenhöhe',
  vogel: 'Vogelschau',
  abend: 'Abendlicht',
};

/**
 * `sichtwinkel` waagrecht in Grad. `verschiebung`: Verschiebung des Bildausschnitts nach oben (Anteil der halben
 * Bildhöhe), wie ein Shift-Objektiv: auf Augenhöhe schaut die Kamera waagrecht, damit Hauskanten lotrecht bleiben.
 */
export interface Kamera { auge: [number, number, number]; ziel: [number, number, number]; sichtwinkel: number; verschiebung: number }
/** Richtung zur Sonne: Azimut (0 = Nord, im Uhrzeigersinn) und Höhe, Bogenmass. */
export interface Sonne { azimut: number; hoehe: number; zeit: string }
/** Baumart der Darstellung: Laubbaum mit runder Krone, Säulenform (Hainbuche, Pappel), Birke (licht). */
export type BaumArt = 'laub' | 'saeule' | 'birke';
export interface Baum { x: number; n: number; hoehe: number; krone: number; bestand: boolean; ton: number; art: BaumArt }
export interface Busch { x: number; n: number; r: number; ton: number }
export interface Mensch { x: number; n: number; blick: number; ton: number }
export interface Teil { haus: number; q: Quader; gelaender: boolean }

export interface SzenenPlan {
  /** Ursprung im Landesnetz (Mitte des ersten Hauses). */
  ursprung: Punkt;
  /** Kote des Erdgeschosses des ersten Hauses, m ü. M.; null ohne Gelände. */
  kote: number | null;
  /** Ausschnitt des Luftbilds im Landesnetz: [Ost0, Nord0, Ost1, Nord1], quadratisch. */
  ausschnitt: [number, number, number, number];
  teile: Teil[];
  /** Je Haus die Dachkante (Rechteck im Landesnetz) und die Höhe des obersten Geschosses. */
  daecher: { ring: Ring; hoehe: number; haus: number; /** Schrägdach (hausform.ts): Ring läuft x0y0, x1y0, x1y1, x0y1, First längs. */ schraeg?: { neigung: number; walm: boolean } }[];
  /**
   * Das Schrägdach aus dem Dachmodell (dach.ts), dasselbe wie Ansicht und Axonometrie: jede Fläche (x, n, Höhe) mit
   * ihrer Aussennormalen. Sie geht an der Aussenwand durch die Oberkante des obersten Vollgeschosses, liegt also auf den
   * Mauern; vorher setzte die Visualisierung ein eigenes Dach mit dem Vordach auf Mauerhöhe (0.23 m Spalt über der
   * Wand) und den First immer längs des ersten Hauses. Leer bei Flachdach.
   */
  dachTeile: { punkte: [number, number, number][]; art: DachArt; haus: number; normale: [number, number, number] }[];
  /**
   * Sockel je Haus unter dem untersten Geschoss bis 0.30 m unter das tiefste Gelände an seinen Ecken (Gelände wie
   * bilder.ts: Ebene, 0.15 m unter dem Erdgeschoss), wo das Gelände unter den Boden fällt. Vorher schwebte am Hang
   * (Maur, Tägernhügel 7) die Talseite über dem Rasen; Ansicht und Ortsmodell lassen die Wände bis aufs Gelände reichen.
   */
  sockel: { haus: number; ring: Ring; von: number; bis: number }[];
  grundstueck: Ring[];
  wasser: Ring[];
  nachbarn: { ring: Ring; hoehe: number }[];
  wege: Punkt[][];
  sitzplaetze: Ring[];
  baeume: Baum[];
  buesche: Busch[];
  menschen: Mensch[];
  /** Menschen als Massstab im Vordergrund der Bilder auf Augenhöhe. */
  vorne: Record<'garten' | 'abend', Mensch[]>;
  /** Wasserspiegel (Höhe wie die Häuser), null ohne Wasser. */
  spiegel: number | null;
  /** Gefälle der Ebene als Vektor (Höhe je Meter nach Ost und nach Nord). */
  hang: [number, number];
  kameras: Record<BildArt, Kamera>;
  material: WandArt;
}

export interface PlanWahl {
  /** Tag (JJJJ-MM-TT) für Garten und Vogelschau; Vorgabe der 15. September. */
  tag?: string;
  /** Uhrzeit (HH:MM, Ortszeit) für Garten und Vogelschau; Vorgabe 15:00. */
  uhrzeit?: string;
  material?: WandArt;
}

const lokal = (o: Punkt) => (p: Punkt): Punkt => [p[0] - o[0], p[1] - o[1]];
const aussenringe = (f: Flaeche): Ring[] => f.map(v => v[0]).filter(r => r && r.length >= 3);

/** Ein einfacher, fester Zufall aus zwei Zahlen (0 bis 1): dasselbe Projekt gibt dieselben Bäume. */
export function zufall(a: number, b: number): number {
  const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

function bbox(punkte: Punkt[]) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of punkte) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return { x0, y0, x1, y1 };
}

function abstandZuRing(p: Punkt, r: Ring): number {
  let d = Infinity;
  for (let i = 0; i < r.length; i++) d = Math.min(d, abstandPunktStrecke(p, r[i], r[(i + 1) % r.length]));
  return d;
}
const inRing = (r: Ring, p: Punkt) => enthaelt([[r]], p);

/** Mitteleuropäische Zeit mit Sommerzeit (letzter Sonntag im März bis letzter im Oktober), als UTC-Zeitpunkt. */
export function ortszeit(tag: string, uhrzeit: string): Date {
  const [j, m] = tag.split('-').map(Number);
  const letzterSonntag = (monat: number) => { const d = new Date(Date.UTC(j, monat, 0)); return d.getUTCDate() - d.getUTCDay(); };
  const t = new Date(`${tag}T00:00:00Z`);
  const tagNr = t.getUTCDate();
  const sommer = (m > 3 && m < 10) || (m === 3 && tagNr >= letzterSonntag(3)) || (m === 10 && tagNr < letzterSonntag(10));
  const [h, min] = uhrzeit.split(':').map(Number);
  return new Date(Date.UTC(j, m - 1, tagNr, h - (sommer ? 2 : 1), min));
}

/** Sonne für einen Ort im Landesnetz. */
export function sonneAm(ort: Punkt, zeit: Date): Sonne {
  const { breite, laenge } = lv95ZuWgs(ort);
  const s = sonnenstand(zeit, breite, laenge);
  return { ...s, zeit: zeit.toISOString() };
}

/** Der Abend: die letzte halbe Viertelstunde, bevor die Sonne unter 7° sinkt (warmes, flaches Licht). */
export function abendsonne(ort: Punkt, tag: string): Sonne {
  let letzte: Sonne | null = null;
  for (let min = 14 * 60; min <= 22 * 60; min += 5) {
    const z = ortszeit(tag, `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`);
    const s = sonneAm(ort, z);
    if (s.hoehe < (7 * Math.PI) / 180) return letzte ?? s;
    letzte = s;
  }
  return letzte!;
}

/** Wo die Bilder hinschauen und was darauf steht. */
export function szenenPlan(p: Bauprojekt, v: Pick<Variante, 'baufeld'> & { ort?: Ort }, wahl: PlanWahl = {}): SzenenPlan {
  const o = p.haeuser[0].koerper.mitte;
  const L = lokal(o);
  const k0 = p.haeuser[0].koerper.kote ?? null;
  // Die Ebene des Geländes (`hang`) geht durch 0 in der Mitte des ersten Hauses. Liegt dessen Boden nicht auf dem
  // Gelände dort (Keller am Hang, volumen.ts), steht das ganze Projekt um so viel höher.
  const hz = -(p.haeuser[0].koerper.gelaendeUeberEg ?? 0);
  // Schrägdach: das Dachgeschoss liegt im Dach (hausform.ts); seine Wände und sein Deckel fallen weg.
  const schraeg = p.haeuser.map(h => (h.gestalt && h.gestalt.dach !== 'flach' && h.gestalt.neigung ? { neigung: h.gestalt.neigung, walm: h.gestalt.dach === 'walm' } : null));
  const obenVoll = p.haeuser.map(h => { const dz = (h.koerper.kote ?? k0 ?? 0) - (k0 ?? 0) + hz; return Math.max(...h.grundrisse.filter(g => g.geschoss.art === 'voll').map(g => g.geschoss.bis)) + dz; });
  const teileLv = bauteile(p).map(t => ({ ...t, q: { ...t.q, von: t.q.von + hz, bis: t.q.bis + hz } })).filter(t => !(schraeg[t.haus] && t.q.von >= obenVoll[t.haus] - 0.01));
  const teile = teileLv.map(t => ({ ...t, q: { ...t.q, a: L(t.q.a), b: L(t.q.b) } }));

  // Dächer: je Haus und Geschoss die Decke über dem obersten Rechteck (das Attika kann kleiner sein).
  const daecher: SzenenPlan['daecher'] = [];
  p.haeuser.forEach((h, i) => {
    const dz = (h.koerper.kote ?? k0 ?? 0) - (k0 ?? 0) + hz;
    for (const g of h.grundrisse) {
      if (schraeg[i] && g.geschoss.art === 'attika') continue;
      const w = p.wand ?? 0.4;
      const { x0, y0, x1, y1 } = g.band;
      const r: Ring = [[x0 - w, y0 - w], [x1 + w, y0 - w], [x1 + w, y1 + w], [x0 - w, y1 + w]];
      const oben = schraeg[i] && Math.abs(g.geschoss.bis + dz - obenVoll[i]) < 0.01;
      daecher.push({ ring: r.map(q => L(inNetz(h, q))), hoehe: g.geschoss.bis + dz, haus: i, ...(oben ? { schraeg: schraeg[i]! } : {}) });
    }
  });

  const dzJe = p.haeuser.map(h => (h.koerper.kote ?? k0 ?? 0) - (k0 ?? 0) + hz);
  const dachTeile: SzenenPlan['dachTeile'] = schraeg.some(Boolean)
    ? dachmodell(p, p.wand ?? 0.4, dzJe).teile.filter(t => t.in == null).map(t => ({ art: t.art, haus: t.haus, normale: t.normale, punkte: t.punkte.map(([x, y, z]) => { const q = L([x, y]); return [q[0], q[1], z] as [number, number, number]; }) }))
    : [];
  // Höchster Punkt je Haus (First oder Dachrand), für Kamera und Rahmen.
  const obenJe = (i: number) => Math.max(...daecher.filter(d => d.haus === i).map(d => d.hoehe), ...dachTeile.filter(t => t.haus === i).flatMap(t => t.punkte.map(q => q[2])));

  const grundstueck = aussenringe(v.baufeld.grundstueck).map(r => r.map(L));
  const wasser = (v.ort?.wasser ?? []).flatMap(aussenringe).map(r => r.map(L));
  const wald = (v.ort?.wald ?? []).flatMap(aussenringe).map(r => r.map(L));
  const nachbarn = (v.ort?.nachbarhaeuser ?? []).flatMap(n => aussenringe(n.umriss).map(r => ({ ring: r.map(L), hoehe: n.hoehe })));
  const wege = (p.aussen?.eingaenge ?? []).filter(e => e.weg && e.weg.length >= 2).map(e => e.weg!.map(L));
  const sitzplaetze = (p.aussen?.gaerten ?? []).flatMap(g => aussenringe(g.sitzplatz)).map(r => r.map(L));
  for (const e of p.aussen?.eingaenge ?? []) sitzplaetze.push(...aussenringe(e.vorplatz).map(r => r.map(L)));

  // Gefälle der Ebene: Richtung bergab und Neigung aus der Ortsanalyse.
  const g = v.ort?.gelaende;
  const hang: [number, number] = g?.fall != null ? [-Math.cos(g.fall) * g.neigung, -Math.sin(g.fall) * g.neigung] : [0, 0];

  const segmente = teile.map(t => [t.q.a, t.q.b] as const);
  const zuHaus = (p: Punkt) => { let d = Infinity; for (const [a, b] of segmente) d = Math.min(d, abstandPunktStrecke(p, a, b)); return d; };
  const zuWeg = (p: Punkt) => { let d = Infinity; for (const w of wege) for (let i = 1; i < w.length; i++) d = Math.min(d, abstandPunktStrecke(p, w[i - 1], w[i])); return d; };
  const imWasser = (p: Punkt) => wasser.some(r => inRing(r, p));
  const imHaus = (p: Punkt) => daecher.some(d => inRing(d.ring, p)) || nachbarn.some(n => inRing(n.ring, p));
  const aufPlatz = (p: Punkt) => sitzplaetze.some(r => inRing(r, p) || abstandZuRing(p, r) < 1.2);

  // Bäume: am Rand des Grundstücks und im Garten, nie im Haus, auf Wegen, Plätzen oder im Wasser, 7 m auseinander.
  const baeume: Baum[] = [];
  const frei = (p: Punkt, abstand: number) => baeume.every(b => Math.hypot(b.x - p[0], b.n - p[1]) >= abstand);
  const alle = grundstueck.flatMap(r => r);
  if (alle.length) {
    const b = bbox(alle);
    const kandidaten: { p: Punkt; rang: number }[] = [];
    for (let x = b.x0; x <= b.x1; x += 2.5) for (let y = b.y0; y <= b.y1; y += 2.5) {
      const q: Punkt = [x + (zufall(x, y) - 0.5) * 2, y + (zufall(y, x) - 0.5) * 2];
      if (!grundstueck.some(r => inRing(r, q))) continue;
      const rand = Math.min(...grundstueck.map(r => abstandZuRing(q, r)));
      if (rand < 1.5 || zuHaus(q) < 5 || zuWeg(q) < 2 || imWasser(q) || imHaus(q) || aufPlatz(q)) continue;
      // Am Rand zuerst (Hecke aus Bäumen), dann frei im Garten.
      kandidaten.push({ p: q, rang: (rand < 5 ? 0 : 1) + zufall(q[0], q[1]) * 0.8 });
    }
    kandidaten.sort((a, c) => a.rang - c.rang);
    for (const k of kandidaten) {
      if (baeume.length >= 36) break;
      if (!frei(k.p, 7)) continue;
      const z = zufall(k.p[1], k.p[0]);
      const wahlArt = zufall(k.p[0] * 5, k.p[1] * 3);
      const art: BaumArt = wahlArt < 0.55 ? 'laub' : wahlArt < 0.8 ? 'birke' : 'saeule';
      baeume.push({ x: k.p[0], n: k.p[1], hoehe: (art === 'saeule' ? 9 : 7) + z * 6, krone: (art === 'saeule' ? 1.5 : art === 'birke' ? 2 : 2.6) + z * 1.4, bestand: false, ton: zufall(k.p[0] * 3, k.p[1]), art });
    }
  }
  // Bestandesbäume: wo die Vermessung Wald oder bestockte Fläche führt.
  for (const r of wald) {
    const b = bbox(r);
    for (let x = b.x0; x <= b.x1; x += 5) for (let y = b.y0; y <= b.y1; y += 5) {
      const q: Punkt = [x + (zufall(x, y) - 0.5) * 3, y + (zufall(y, x) - 0.5) * 3];
      if (baeume.length >= 120 || !inRing(r, q) || imHaus(q) || zuHaus(q) < 4) continue;
      const z = zufall(q[1], q[0]);
      baeume.push({ x: q[0], n: q[1], hoehe: 12 + z * 8, krone: 3 + z * 2, bestand: true, ton: z, art: 'laub' });
    }
  }

  // Sträucher am Rand des Grundstücks zwischen den Bäumen und an den Ecken der Sitzplätze.
  const buesche: Busch[] = [];
  for (const r of grundstueck) for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let t = 1.5; t < len - 1.5; t += 3.2) {
      const nx = -(b[1] - a[1]) / len, ny = (b[0] - a[0]) / len;
      let q: Punkt = [a[0] + ((b[0] - a[0]) * t) / len, a[1] + ((b[1] - a[1]) * t) / len];
      const innen: Punkt = [q[0] + nx * 1.2, q[1] + ny * 1.2];
      q = grundstueck.some(g => inRing(g, innen)) ? innen : [q[0] - nx * 1.2, q[1] - ny * 1.2];
      if (zufall(q[0], q[1]) < 0.35 || zuHaus(q) < 3 || zuWeg(q) < 1.5 || imWasser(q) || aufPlatz(q) || buesche.length >= 140) continue;
      buesche.push({ x: q[0], n: q[1], r: 0.7 + zufall(q[1], q[0]) * 0.7, ton: zufall(q[0] * 2, q[1]) });
    }
  }

  // Menschen als Massstab: an den Hauseingängen und auf Sitzplätzen, höchstens sechs.
  const menschen: Mensch[] = [];
  for (const e of p.aussen?.eingaenge ?? []) {
    if (menschen.length >= 2 || !e.weg || e.weg.length < 2) continue;
    const w = e.weg.map(L);
    const m: Punkt = [(w[0][0] + w[1][0]) / 2, (w[0][1] + w[1][1]) / 2];
    menschen.push({ x: m[0], n: m[1], blick: Math.atan2(w[0][1] - w[1][1], w[0][0] - w[1][0]), ton: menschen.length });
  }
  for (const r of (p.aussen?.gaerten ?? []).flatMap(g => aussenringe(g.sitzplatz)).map(r => r.map(L))) {
    if (menschen.length >= 6) break;
    const c = bbox(r);
    const m: Punkt = [(c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2];
    if (menschen.some(x => Math.hypot(x.x - m[0], x.n - m[1]) < 10)) continue;
    menschen.push({ x: m[0], n: m[1], blick: zufall(m[0], m[1]) * Math.PI * 2, ton: menschen.length });
  }

  const sockel: SzenenPlan['sockel'] = [];
  for (const i of new Set(teile.map(t => t.haus))) {
    const fuss = Math.min(...teile.filter(t => t.haus === i).map(t => t.q.von));
    const unterstes = daecher.filter(d => d.haus === i).reduce<SzenenPlan['daecher'][number] | null>((a, d) => (!a || d.hoehe < a.hoehe ? d : a), null);
    if (!unterstes) continue;
    const tief = Math.min(...unterstes.ring.map(([x, n]) => hang[0] * x + hang[1] * n - 0.15));
    if (tief < fuss - 0.05) sockel.push({ haus: i, ring: unterstes.ring, von: tief - 0.3, bis: fuss });
  }

  // Kameras: zum Garten (oder zum See) über Eck auf Augenhöhe, Vogelschau, Abend über die andere Ecke zur Sonne.
  const hb = bbox(daecher.flatMap(d => d.ring));
  const ziel: Punkt = [(hb.x0 + hb.x1) / 2, (hb.y0 + hb.y1) / 2];
  const hoehe = Math.max(...p.haeuser.map((_, i) => obenJe(i)), 3);
  const ausdehnung = Math.max(hb.x1 - hb.x0, hb.y1 - hb.y0, 12);
  const boden = (x: number, n: number) => hang[0] * x + hang[1] * n;
  let wasserRichtung: number | null = null;
  if (wasser.length) {
    let best: Punkt | null = null, d = Infinity;
    for (const r of wasser) for (const q of r) { const e = Math.hypot(q[0] - ziel[0], q[1] - ziel[1]); if (e < d) { d = e; best = q; } }
    if (best && d < 250) wasserRichtung = Math.atan2(best[1] - ziel[1], best[0] - ziel[0]);
  }
  // Der Wasserspiegel: 0.6 m unter dem Gelände am nächsten Ufer.
  let spiegel: number | null = null;
  if (wasser.length) {
    let d = Infinity;
    for (const r of wasser) for (const q of r) { const e = Math.hypot(q[0] - ziel[0], q[1] - ziel[1]); if (e < d) { d = e; spiegel = boden(q[0], q[1]) - 0.6; } }
  }
  // Auf Augenhöhe zeigt das Bild ein Haus und seine nächsten Nachbarn im Projekt, nicht die ganze Überbauung (sonst
  // stünde die Kamera weit draussen und die Häuser wären klein, Jury). Am See das Haus, das dem Wasser am nächsten ist.
  const hausMitte = p.haeuser.map((_, i) => { const r = daecher.filter(d => d.haus === i).flatMap(d => d.ring); const b = bbox(r); return [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2] as Punkt; });
  const amWasser = (q: Punkt) => wasser.length ? Math.min(...wasser.map(r => abstandZuRing(q, r))) : 0;
  const haupt = hausMitte.reduce((best, q, i) => (amWasser(q) < amWasser(hausMitte[best]) ? i : best), 0);
  const gruppe = new Set(hausMitte.map((q, i) => i).filter(i => Math.hypot(hausMitte[i][0] - hausMitte[haupt][0], hausMitte[i][1] - hausMitte[haupt][1]) < 26));
  const nahB = bbox(daecher.filter(d => gruppe.has(d.haus)).flatMap(d => d.ring));
  const zN: Punkt = [(nahB.x0 + nahB.x1) / 2, (nahB.y0 + nahB.y1) / 2];
  const ecken = daecher.filter(d => gruppe.has(d.haus)).flatMap(d => d.ring.flatMap(q => [[q[0], q[1], boden(q[0], q[1])], [q[0], q[1], Math.max(d.hoehe + 1.1, obenJe(d.haus))]] as [number, number, number][]));
  const ufer = (w: number) => { for (let a = 0; a < 400; a += 0.5) if (imWasser([zN[0] + Math.cos(w) * a, zN[1] + Math.sin(w) * a])) return a; return null; };
  if (wasser.length) {
    let best: Punkt | null = null, d = Infinity;
    for (const r of wasser) for (const q of r) { const e = Math.hypot(q[0] - zN[0], q[1] - zN[1]); if (e < d) { d = e; best = q; } }
    if (best && d < 250) wasserRichtung = Math.atan2(best[1] - zN[1], best[0] - zN[0]);
  }
  const AUG = 1.6, H_SICHT = 68, FORMAT = 1.6, SHIFT = 0.24;
  const tanH = Math.tan((H_SICHT * Math.PI) / 360), tanV = tanH / FORMAT;
  // Passt das Haus aus dieser Richtung und diesem Abstand ins Bild (waagrecht 82 %, oben 12 % Luft nach der Verschiebung)?
  const passt = (w: number, d: number, y0: number) => {
    const e: Punkt = [zN[0] + Math.cos(w) * d, zN[1] + Math.sin(w) * d];
    const f: Punkt = [-Math.cos(w), -Math.sin(w)], rechts: Punkt = [f[1], -f[0]];
    return ecken.every(([x, n, h]) => {
      const z = (x - e[0]) * f[0] + (n - e[1]) * f[1];
      if (z < 1) return false;
      const sx = ((x - e[0]) * rechts[0] + (n - e[1]) * rechts[1]) / (z * tanH), sy = (h - y0) / (z * tanV);
      return Math.abs(sx) <= 0.82 && sy - SHIFT <= 0.78;
    });
  };
  // Steht ein Nachbarhaus zwischen Auge und Haus im Bild? Jede Ecke eines Nachbarn vor dem Haus und im Bildfeld zählt.
  const sichtVerdeckt = (w: number, d: number) => {
    const e: Punkt = [zN[0] + Math.cos(w) * d, zN[1] + Math.sin(w) * d];
    const f: Punkt = [-Math.cos(w), -Math.sin(w)], rechts: Punkt = [f[1], -f[0]];
    const naechstes = Math.min(...ecken.map(([x, n]) => (x - e[0]) * f[0] + (n - e[1]) * f[1]));
    return nachbarn.some(nb => nb.ring.some((q, i) => {
      const r = nb.ring[(i + 1) % nb.ring.length];
      if (schneiden(e, zN, q, r)) return true;
      for (let t = 0; t <= 1; t += 0.25) {
        const x = q[0] + (r[0] - q[0]) * t, n = q[1] + (r[1] - q[1]) * t;
        const z = (x - e[0]) * f[0] + (n - e[1]) * f[1];
        if (z < 0.3 || z > naechstes) continue;
        if (Math.abs(((x - e[0]) * rechts[0] + (n - e[1]) * rechts[1]) / (z * tanH)) < 0.95) return true;
      }
      return false;
    }));
  };
  const augenKamera = (bevorzugt: number, sonnenRichtung: number | null, seeVorn: boolean, meide: number | null): Kamera => {
    let best: { k: Kamera; kosten: number } | null = null;
    for (let gr = -180; gr < 180; gr += 5) {
      const w = bevorzugt + (gr * Math.PI) / 180;
      // Über Eck: 30 bis 40° zur nächsten Fassade des ersten Hauses.
      const m = ((((w - p.haeuser[0].vorn) % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2));
      const eck = Math.abs(Math.min(m, Math.PI / 2 - m) - (35 * Math.PI) / 180);
      let kosten = eck * 4 + Math.abs(gr) / 80 + (Math.abs(gr) > 80 ? 1.5 : 0);
      if (sonnenRichtung != null) kosten += (1 - Math.cos(w - sonnenRichtung)) * 1.2;
      if (meide != null) kosten += Math.max(0, 1 - Math.abs(Math.atan2(Math.sin(w - meide), Math.cos(w - meide))) / 0.6) * 2;
      const u = seeVorn ? ufer(w) : null;
      if (seeVorn && u == null) continue;
      let d = 8;
      for (; d < 260; d += 1) {
        const e: Punkt = [zN[0] + Math.cos(w) * d, zN[1] + Math.sin(w) * d];
        const nass = imWasser(e);
        const y0 = (nass ? (spiegel ?? boden(e[0], e[1])) : boden(e[0], e[1])) + AUG;
        if (!passt(w, d, y0)) continue;
        if (imHaus(e) || baeume.some(b => Math.hypot(b.x - e[0], b.n - e[1]) < b.krone + 1)) continue;
        if (seeVorn) { if (d < u! + 3) continue; } else if (nass) continue;
        break;
      }
      if (d >= 260) continue;
      const e: Punkt = [zN[0] + Math.cos(w) * d, zN[1] + Math.sin(w) * d];
      if (seeVorn) kosten += Math.max(0, d - u! - 6) / 6;
      if (sichtVerdeckt(w, d)) kosten += 8;
      kosten += d / 200;
      const nass = imWasser(e);
      const y0 = (nass ? (spiegel ?? boden(e[0], e[1])) : boden(e[0], e[1])) + AUG;
      const k: Kamera = { auge: [e[0], y0, e[1]], ziel: [zN[0], y0, zN[1]], sichtwinkel: H_SICHT, verschiebung: SHIFT };
      if (!best || kosten < best.kosten) best = { k, kosten };
    }
    if (best) return best.k;
    // Kein freier Standort über Eck: frontal aus Abstand, wie bisher.
    const d = ausdehnung * 1.4 + 14;
    const e: Punkt = [zN[0] + Math.cos(bevorzugt) * d, zN[1] + Math.sin(bevorzugt) * d];
    const y0 = boden(e[0], e[1]) + AUG;
    return { auge: [e[0], y0, e[1]], ziel: [zN[0], y0, zN[1]], sichtwinkel: H_SICHT, verschiebung: SHIFT };
  };
  const abendSonne = abendsonne([o[0], o[1]], wahl.tag ?? '2026-09-15');
  // Azimut 0 = Nord im Uhrzeigersinn; im Landesnetz ist der Winkel ab Ost im Gegenuhrzeigersinn.
  const sonnenWinkel = Math.PI / 2 - abendSonne.azimut;
  const see = wasserRichtung != null;
  const garten = augenKamera(wasserRichtung ?? p.haeuser[0].vorn, null, see, null);
  const gartenW = Math.atan2(garten.auge[2] - garten.ziel[2], garten.auge[0] - garten.ziel[0]);
  const kameras: Record<BildArt, Kamera> = {
    garten,
    vogel: (() => {
      const w = (wasserRichtung ?? p.haeuser[0].vorn) + 0.75, a = ausdehnung * 1.1 + 38;
      const q: Punkt = [ziel[0] + Math.cos(w) * a, ziel[1] + Math.sin(w) * a];
      return { auge: [q[0], boden(q[0], q[1]) + ausdehnung * 1.05 + 42, q[1]], ziel: [ziel[0], boden(ziel[0], ziel[1]) + 2, ziel[1]], sichtwinkel: 42, verschiebung: 0 } as Kamera;
    })(),
    // Abends die andere Ecke, zur Sonne hin: die Fassaden im Streiflicht.
    abend: augenKamera(wasserRichtung ?? p.haeuser[0].vorn, sonnenWinkel, see, gartenW),
  };

  // Bäume zwischen Auge und Haus nähmen den Blick weg: sie fallen weg (nur auf den Bildern auf Augenhöhe).
  const imBlick = (b: Baum) => (['garten', 'abend'] as const).some(a => {
    const k = kameras[a];
    const e: Punkt = [k.auge[0], k.auge[2]];
    if (abstandPunktStrecke([b.x, b.n], e, [k.ziel[0], k.ziel[2]]) < b.krone + 2.5) return true;
    return daecher.some(d => d.ring.some(q => abstandPunktStrecke([b.x, b.n], e, q) < b.krone + 1));
  });
  for (let i = baeume.length - 1; i >= 0; i--) if (imBlick(baeume[i])) baeume.splice(i, 1);
  for (let i = buesche.length - 1; i >= 0; i--) {
    const b = buesche[i];
    if ((['garten', 'abend'] as const).some(a => Math.hypot(kameras[a].auge[0] - b.x, kameras[a].auge[2] - b.n) < 12)) buesche.splice(i, 1);
  }

  // Menschen im Vordergrund: 7 bis 14 m vor dem Auge, seitlich versetzt, auf festem Boden, nicht im Haus.
  const vorne = { garten: [] as Mensch[], abend: [] as Mensch[] };
  for (const a of ['garten', 'abend'] as const) {
    const k = kameras[a];
    const e: Punkt = [k.auge[0], k.auge[2]];
    const w = Math.atan2(k.ziel[2] - e[1], k.ziel[0] - e[0]);
    for (const [tief, seit] of [[8, -3.2], [11, 2.6], [13.5, 3.6], [9.5, 4.5], [12, -5]] as const) {
      if (vorne[a].length >= 3) break;
      const q: Punkt = [e[0] + Math.cos(w) * tief - Math.sin(w) * seit, e[1] + Math.sin(w) * tief + Math.cos(w) * seit];
      if (imWasser(q) || wasser.some(r => abstandZuRing(q, r) < 3.5) || imHaus(q) || zuHaus(q) < 2 || baeume.some(b => Math.hypot(b.x - q[0], b.n - q[1]) < 1.2)) continue;
      if (vorne[a].some(m => Math.hypot(m.x - q[0], m.n - q[1]) < 1.5)) continue;
      vorne[a].push({ x: q[0], n: q[1], blick: zufall(q[0], q[1]) * Math.PI * 2, ton: vorne[a].length + (a === 'abend' ? 3 : 0) });
    }
  }

  const rand = Math.max(45, ausdehnung * 0.9);
  const ab = bbox([...alle.map(q => [q[0] + o[0], q[1] + o[1]] as Punkt), [o[0] + kameras.garten.auge[0], o[1] + kameras.garten.auge[2]], [o[0] + kameras.vogel.auge[0], o[1] + kameras.vogel.auge[2]]]);
  const mx = (ab.x0 + ab.x1) / 2, my = (ab.y0 + ab.y1) / 2;
  const halb = Math.min(400, Math.max(ab.x1 - ab.x0, ab.y1 - ab.y0) / 2 + rand);

  return {
    ursprung: o, kote: k0,
    ausschnitt: [mx - halb, my - halb, mx + halb, my + halb],
    teile, daecher, dachTeile, sockel, grundstueck, wasser, nachbarn, wege, sitzplaetze, baeume, buesche, menschen, vorne, spiegel, hang, kameras,
    material: wahl.material ?? materialAusWand(p.wand),
  };
}

/** Schneiden sich die Strecken a–b und c–d? */
function schneiden(a: Punkt, b: Punkt, c: Punkt, d: Punkt): boolean {
  const k = (p: Punkt, q: Punkt, r: Punkt) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return k(a, b, c) * k(a, b, d) < 0 && k(c, d, a) * k(c, d, b) < 0;
}

/** Achssystem eines Hauses ins Landesnetz (wie `achsen` in projekt/index.ts, mit der Wohnseite des Hauses). */
function inNetz(h: Bauprojekt['haeuser'][number], [x, y]: Punkt): Punkt {
  const k = h.koerper, vorn = h.vorn;
  const ex: Punkt = [Math.cos(vorn + Math.PI / 2), Math.sin(vorn + Math.PI / 2)], ey: Punkt = [Math.cos(vorn), Math.sin(vorn)];
  return [k.mitte[0] + (x - k.laenge / 2) * ex[0] + (y - k.tiefe / 2) * ey[0], k.mitte[1] + (x - k.laenge / 2) * ex[1] + (y - k.tiefe / 2) * ey[1]];
}

/**
 * Die Aussenwand aus ihrer Dicke, wenn niemand sie wählt (wand.ts: Putz 47.0, Holz 47.9, Klinker 51.5 cm). Ohne Angabe
 * Putz, wie die Volumenstudie plant.
 */
export function materialAusWand(dicke: number | undefined): WandArt {
  if (dicke == null) return 'putz';
  if (dicke >= 0.5) return 'klinker';
  if (dicke >= 0.475) return 'holz';
  return 'putz';
}

/**
 * Welche Geschossdecken als Dach sichtbar sind: das oberste Geschoss jedes Hauses (Flachdach) und ein Geschoss, über
 * dem ein kleineres Attika steht (Dachterrasse, mit Geländer an der Kante wie in ansicht.ts). Zwischen zwei gleich
 * grossen Geschossen gibt es weder Dachrand noch Geländer (Jury 19. Dezember: «Geländer über die ganze Fassade»).
 */
export function dachFlaechen(daecher: SzenenPlan['daecher']): (SzenenPlan['daecher'][number] & { gelaender: boolean })[] {
  const flaeche = (r: Ring) => Math.abs(r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2);
  const aus: (SzenenPlan['daecher'][number] & { gelaender: boolean })[] = [];
  for (const d of daecher) {
    const darueber = daecher.filter(x => x.haus === d.haus && x.hoehe > d.hoehe + 0.5).sort((x, y) => x.hoehe - y.hoehe)[0];
    if (darueber && flaeche(darueber.ring) > flaeche(d.ring) - 2) continue;
    aus.push({ ...d, gelaender: !!darueber });
  }
  return aus;
}

/** Die Sonne der drei Bilder. */
export function sonnen(plan: Pick<SzenenPlan, 'ursprung'>, wahl: PlanWahl = {}): Record<BildArt, Sonne> {
  const tag = wahl.tag ?? '2026-09-15';
  const tag0 = sonneAm(plan.ursprung, ortszeit(tag, wahl.uhrzeit ?? '15:00'));
  // Die Vogelschau liegt auf dem Luftbild: Sonne um die Zeit der Befliegung (vormittags), sonst stehen die Schatten
  // des Fotos und die gezeichneten in zwei Richtungen.
  return { garten: tag0, vogel: sonneAm(plan.ursprung, ortszeit(tag, '11:30')), abend: abendsonne(plan.ursprung, tag) };
}
