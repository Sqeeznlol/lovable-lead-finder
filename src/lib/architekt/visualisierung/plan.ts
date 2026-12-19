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

export interface Kamera { auge: [number, number, number]; ziel: [number, number, number]; sichtwinkel: number }
/** Richtung zur Sonne: Azimut (0 = Nord, im Uhrzeigersinn) und Höhe, Bogenmass. */
export interface Sonne { azimut: number; hoehe: number; zeit: string }
export interface Baum { x: number; n: number; hoehe: number; krone: number; bestand: boolean; ton: number }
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
  daecher: { ring: Ring; hoehe: number; haus: number }[];
  grundstueck: Ring[];
  wasser: Ring[];
  nachbarn: { ring: Ring; hoehe: number }[];
  wege: Punkt[][];
  sitzplaetze: Ring[];
  baeume: Baum[];
  buesche: Busch[];
  menschen: Mensch[];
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
  const teileLv = bauteile(p);
  const teile = teileLv.map(t => ({ ...t, q: { ...t.q, a: L(t.q.a), b: L(t.q.b) } }));
  const k0 = p.haeuser[0].koerper.kote ?? null;

  // Dächer: je Haus und Geschoss die Decke über dem obersten Rechteck (das Attika kann kleiner sein).
  const daecher: SzenenPlan['daecher'] = [];
  p.haeuser.forEach((h, i) => {
    const dz = (h.koerper.kote ?? k0 ?? 0) - (k0 ?? 0);
    for (const g of h.grundrisse) {
      const w = p.wand ?? 0.4;
      const { x0, y0, x1, y1 } = g.band;
      const r: Ring = [[x0 - w, y0 - w], [x1 + w, y0 - w], [x1 + w, y1 + w], [x0 - w, y1 + w]];
      daecher.push({ ring: r.map(q => L(inNetz(h, q))), hoehe: g.geschoss.bis + dz, haus: i });
    }
  });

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
      baeume.push({ x: k.p[0], n: k.p[1], hoehe: 7 + z * 6, krone: 2.2 + z * 1.6, bestand: false, ton: zufall(k.p[0] * 3, k.p[1]) });
    }
  }
  // Bestandesbäume: wo die Vermessung Wald oder bestockte Fläche führt.
  for (const r of wald) {
    const b = bbox(r);
    for (let x = b.x0; x <= b.x1; x += 5) for (let y = b.y0; y <= b.y1; y += 5) {
      const q: Punkt = [x + (zufall(x, y) - 0.5) * 3, y + (zufall(y, x) - 0.5) * 3];
      if (baeume.length >= 120 || !inRing(r, q) || imHaus(q) || zuHaus(q) < 4) continue;
      const z = zufall(q[1], q[0]);
      baeume.push({ x: q[0], n: q[1], hoehe: 12 + z * 8, krone: 3 + z * 2, bestand: true, ton: z });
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

  // Kameras: zum Garten (oder zum See), Vogelschau, Abend etwas seitlich.
  const hb = bbox(daecher.flatMap(d => d.ring));
  const ziel: Punkt = [(hb.x0 + hb.x1) / 2, (hb.y0 + hb.y1) / 2];
  const hoehe = Math.max(...daecher.map(d => d.hoehe), 3);
  const ausdehnung = Math.max(hb.x1 - hb.x0, hb.y1 - hb.y0, 12);
  let blickRichtung = p.haeuser[0].vorn; // vom Haus weg zum Garten
  let seeAbstand: number | null = null;
  if (wasser.length) {
    let best: Punkt | null = null, d = Infinity;
    for (const r of wasser) for (const q of r) { const e = Math.hypot(q[0] - ziel[0], q[1] - ziel[1]); if (e < d) { d = e; best = q; } }
    if (best && d < 250) {
      blickRichtung = Math.atan2(best[1] - ziel[1], best[0] - ziel[0]);
      // Wo auf dieser Linie das Wasser beginnt: von dort 12 bis 18 m hinaus, wie aus einem Boot.
      for (let a = 0; a < 400; a += 1) if (imWasser([ziel[0] + Math.cos(blickRichtung) * a, ziel[1] + Math.sin(blickRichtung) * a])) { seeAbstand = a; break; }
    }
  }
  const boden = (x: number, n: number) => hang[0] * x + hang[1] * n;
  const kamera = (w: number, abstand: number, hoeheUeber: number, zielHoehe: number, sicht: number, amUfer = false): Kamera => {
    // Nicht in einem Haus oder einem Baum stehen, auf Augenhöhe nicht im Wasser: so lange näher, bis frei.
    let a = abstand;
    for (; a > Math.min(abstand / 2, 12); a -= 1) {
      const q: Punkt = [ziel[0] + Math.cos(w) * a, ziel[1] + Math.sin(w) * a];
      if (amUfer && imWasser(q)) continue;
      if (!imHaus(q) && baeume.every(b => Math.hypot(b.x - q[0], b.n - q[1]) > b.krone + 1.5)) break;
    }
    const q: Punkt = [ziel[0] + Math.cos(w) * a, ziel[1] + Math.sin(w) * a];
    const g0 = imWasser(q) ? Math.min(boden(q[0], q[1]), -1.2) + 0.3 : boden(q[0], q[1]);
    return { auge: [q[0], g0 + hoeheUeber, q[1]], ziel: [ziel[0], boden(ziel[0], ziel[1]) + zielHoehe, ziel[1]], sichtwinkel: sicht };
  };
  const augAbstand = ausdehnung * 0.95 + 14;
  const kameras: Record<BildArt, Kamera> = {
    garten: seeAbstand != null
      ? kamera(blickRichtung, Math.max(seeAbstand + 14, augAbstand * 0.8), 1.8, hoehe * 0.7, 62)
      : kamera(blickRichtung, augAbstand, 1.65, hoehe * 0.7, 62, true),
    vogel: kamera(blickRichtung + 0.75, ausdehnung * 1.1 + 38, ausdehnung * 1.05 + 42, 2, 42),
    abend: kamera(blickRichtung - 0.5, augAbstand * 1.05, 1.65, hoehe * 0.7, 60, true),
  };

  // Bäume zwischen Auge und Haus nähme der Blick weg: sie fallen weg (nur auf den Bildern auf Augenhöhe).
  const imBlick = (b: Baum) => (['garten', 'abend'] as const).some(a => {
    const k = kameras[a];
    return abstandPunktStrecke([b.x, b.n], [k.auge[0], k.auge[2]], [k.ziel[0], k.ziel[2]]) < b.krone + 2.5;
  });
  for (let i = baeume.length - 1; i >= 0; i--) if (imBlick(baeume[i])) baeume.splice(i, 1);

  const rand = Math.max(45, ausdehnung * 0.9);
  const ab = bbox([...alle.map(q => [q[0] + o[0], q[1] + o[1]] as Punkt), [o[0] + kameras.garten.auge[0], o[1] + kameras.garten.auge[2]], [o[0] + kameras.vogel.auge[0], o[1] + kameras.vogel.auge[2]]]);
  const mx = (ab.x0 + ab.x1) / 2, my = (ab.y0 + ab.y1) / 2;
  const halb = Math.min(400, Math.max(ab.x1 - ab.x0, ab.y1 - ab.y0) / 2 + rand);

  return {
    ursprung: o, kote: k0,
    ausschnitt: [mx - halb, my - halb, mx + halb, my + halb],
    teile, daecher, grundstueck, wasser, nachbarn, wege, sitzplaetze, baeume, buesche, menschen, hang, kameras,
    material: wahl.material ?? materialAusWand(p.wand),
  };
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

/** Die Sonne der drei Bilder. */
export function sonnen(plan: Pick<SzenenPlan, 'ursprung'>, wahl: PlanWahl = {}): Record<BildArt, Sonne> {
  const tag = wahl.tag ?? '2026-09-15';
  const tag0 = sonneAm(plan.ursprung, ortszeit(tag, wahl.uhrzeit ?? '15:00'));
  return { garten: tag0, vogel: tag0, abend: abendsonne(plan.ursprung, tag) };
}
