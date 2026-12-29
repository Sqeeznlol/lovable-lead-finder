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
import { dachHoeheAn, profilWaende } from '@/lib/architekt/form-q';
import { abstandPunktStrecke, enthaelt, kanten, type Flaeche, type Punkt, type Ring } from '@/lib/architekt/geometrie';
import { gelaendeAmHaus, gelaendeHoehe, type Ort } from '@/lib/architekt/projekt/ort';
import { mitSpruengen } from '@/lib/architekt/projekt/stuetzmauer';
import { dachmodell, type Dachmodell } from '@/lib/architekt/projekt/dach';
import { versatzVon } from '@/lib/architekt/projekt/sprache';
import { DACH_AUFBAU } from '@/lib/architekt/anbau-raeume';
import { dachSchnitt } from '@/lib/architekt/projekt/schnitt-b';
import { achsen } from '@/lib/architekt/projekt';
import type { Bauprojekt } from '@/lib/architekt/projekt/typen';
import type { Baukoerper, Geschoss, Grenzstueck, Lage } from '@/lib/architekt/typen';

/** So weit zeigt der Schnitt über die Grenze hinaus, Meter: wie es beim Nachbarn weitergeht. */
export const SCHNITT_RAND = 6;

export interface Achse {
  /** Ein Punkt der Linie (auf halber Tiefe des ersten Hauses) und ihre Richtung von A nach B (Einheitsvektor). */
  o: Punkt;
  u: Punkt;
  /** Wohin der Betrachter schaut: quer zur Linie. */
  blick: Punkt;
}

const punkt = (a: Achse, t: number): Punkt => [a.o[0] + a.u[0] * t, a.o[1] + a.u[1] * t];
export const aufAchse = (a: Achse, t: number): Punkt => punkt(a, t);

/** Die Achse quer zu einem Haus, wo sein Schnitt A–A liegt. Der Blick geht nach Norden, liegt die Linie Nord-Süd, nach Osten. */
export function achseDurch(k: Pick<Baukoerper, 'mitte' | 'richtung'> & Partial<Pick<Baukoerper, 'laenge' | 'tiefe' | 'vorn' | 'schnittA' | 'schnittLinie'>>): Achse {
  const richtung = k.schnittLinie?.richtung ?? k.richtung;
  let u: Punkt = [-Math.sin(richtung), Math.cos(richtung)];
  // Blick = u um 90° im Gegenuhrzeigersinn: dann liegt rechts im Bild, wohin u zeigt.
  let blick: Punkt = [-u[1], u[0]];
  if (blick[1] < -1e-9 || (Math.abs(blick[1]) <= 1e-9 && blick[0] < 0)) { u = [-u[0], -u[1]]; blick = [-blick[0], -blick[1]]; }
  const o = k.schnittLinie ? k.schnittLinie.o : k.schnittA == null || k.laenge == null || k.tiefe == null ? k.mitte : achsen(k as Baukoerper).inLandesnetz([k.schnittA, k.tiefe / 2]);
  return { o, u, blick };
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
export interface GeschossImSchnitt { name: string; art: Geschoss['art']; von: number; bis: number; z0: number; z1: number; unterDach?: true }

/** Quartiererhaltungszonen: das Schrägdach der Hülle auf der Linie, aussen von Traufe zu Traufe, lotrecht der Kniestock, unter 45° hinauf, oben waagrecht (`dach` in typen.ts). */
export interface HuellenDach { aussen: [number, number][]; innen: [number, number][]; fuss: number; von: number; bis: number; /** Wände zwischen zwei verschieden hohen Dächern. */ waende: ReturnType<typeof profilWaende> }

/**
 * Alles, was die Linie von den Häusern schneidet. Höhen relativ zu ±0.00, dem Erdgeschossboden des ersten Hauses;
 * jedes Haus steht um seinen Versatz höher oder tiefer (`versatz`, Meter; ohne Angabe die Differenz der Koten).
 */
export function geschosseImSchnitt(a: Achse, koerper: Baukoerper[], versatz?: (k: Baukoerper, i: number) => number): GeschossImSchnitt[] {
  const null0 = koerper[0]?.kote ?? 0;
  return koerper.flatMap((k, i) => {
    const v = versatz ? versatz(k, i) : k.kote != null && koerper[0]?.kote != null ? k.kote - null0 : 0;
    // Unter dem Schrägdach steht kein Attika mit senkrechten Wänden (daecherImSchnitt).
    return k.geschosse.filter(g => g.art !== 'attika' || !k.schraegdach).flatMap(g => abschnitte(a, g.umriss).map(([von, bis]) => ({ name: g.name, art: g.art, von, bis, z0: g.von + v, z1: g.bis + v, ...(g.unterDach ? { unterDach: true as const } : {}) })));
  });
}

/**
 * Das Schrägdach eines Hauses auf der Linie. Die Schräge steigt unter 45° ab jeder Traufseite; an einem Punkt der Linie
 * ist das Dach darum so hoch wie sein Abstand zur nächsten Traufe, höchstens bis zur oberen Ebene (§ 281 PBG). So
 * stimmt es auch, wo die Linie eine Traufe schräg schneidet oder an einer Brandmauer endet.
 */
export function huellenDach(a: Achse, k: Baukoerper, versatz = 0): HuellenDach | null {
  const d = k.dach;
  if (!d) return null;
  const ab = abschnitte(a, d.umriss).sort((x, y) => (y[1] - y[0]) - (x[1] - x[0]))[0];
  if (!ab) return null;
  const [von, bis] = ab;
  const aussen: [number, number][] = [], innen: [number, number][] = [];
  const n = Math.max(2, Math.round((bis - von) / 0.05));
  for (let i = 0; i <= n; i++) {
    const t = von + ((bis - von) * i) / n;
    const s = dachHoeheAn(d, punkt(a, t)) - d.traufe;
    aussen.push([t, Math.min(d.oben, d.traufe + s) + versatz]);
    // Innen: rechtwinklig um die Stärke des Dachs, lotrecht unter 45° das 1.41-fache.
    innen.push([t, Math.min(d.oben - d.dicke, d.traufe + s - d.dicke * Math.SQRT2) + versatz]);
  }
  return { aussen, innen, fuss: d.fuss + versatz, von, bis, waende: profilWaende(aussen) };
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
    out.push({ index: i, geschosse: k.geschosse.filter(g => g.art !== 'unter' && (g.art !== 'attika' || !k.schraegdach)).map(g => {
      const ts = g.umriss.map(p => (p[0] - a.o[0]) * a.u[0] + (p[1] - a.o[1]) * a.u[1]);
      return { art: g.art, von: Math.min(...ts), bis: Math.max(...ts), z0: g.von + v, z1: g.bis + v };
    }) });
  });
  return out;
}

/** Das Schrägdach eines Hauses, wie die Linie es schneidet: Oberkante der Dachfläche von Traufe zu Traufe, z relativ zu ±0.00. */
export interface DachImSchnitt {
  index: number;
  oben: { t: number; z: number }[];
  /** Aussenwand auf der Achse und Boden des Dachgeschosses. */
  von: number; bis: number; boden: number;
  /** Oberkante des Dachs an den beiden Aussenwänden (Traufe) und der höchste Punkt auf der Linie. */
  traufe: [number, number]; first: number;
  /** Der First dieses Dachs, wo die Linie neben ihm liegt (im Walm): höher als alles, was sie schneidet. */
  hausFirst: number;
  /** Die Traufe dieses Dachs. Läuft die Linie längs des Firsts, enden ihre Stücke am Giebel, und dort liegt das Dach auf der Höhe des Firsts (28. Dezember, Horgen: «Traufe +13.63, First +13.63» statt +9.20). */
  hausTraufe: number;
  /** Abseitenwände des Dachgeschosses, wo Wohnräume darunter liegen. */
  abseiten: number[];
  bewohnt: boolean;
}

/** Die Häuser des Projekts zu den Baukörpern der Studie: am selben Ort und gleich lang; sonst keines. */
export function hausZu(p: Pick<Bauprojekt, 'haeuser'> | null | undefined, k: Baukoerper) {
  const i = p?.haeuser.findIndex(h => Math.hypot(h.koerper.mitte[0] - k.mitte[0], h.koerper.mitte[1] - k.mitte[1]) < 0.01 && Math.abs(h.koerper.laenge - k.laenge) < 0.01) ?? -1;
  return i < 0 ? null : { i, haus: p!.haeuser[i] };
}

/**
 * Die Schrägdächer auf der Linie, aus dem Dachmodell, das auch Ansichten und Axonometrie zeichnen (dach.ts): abgetastet
 * alle 5 cm, gerade Stücke zusammengelegt. Leer beim Flachdach. `versatz` wie in `geschosseImSchnitt`.
 */
export function daecherImSchnitt(a: Achse, koerper: Baukoerper[], p: Pick<Bauprojekt, 'haeuser'> | null | undefined, versatz: (k: Baukoerper, i: number) => number, wand: number): DachImSchnitt[] {
  if (!p || !koerper.some(k => k.schraegdach)) return [];
  const modell: Dachmodell = dachmodell(p, wand), dz = versatzVon(p.haeuser);
  return koerper.flatMap((k, index): DachImSchnitt[] => {
    const z = hausZu(p, k), voll = k.geschosse.filter(g => g.art === 'voll');
    if (!k.schraegdach || !z || !voll.length) return [];
    const cut = abschnitte(a, voll[0].umriss)[0];
    if (!cut) return [];
    const [von, bis] = cut, um = versatz(k, index) - dz[z.i];
    // Nur das Dach dieses Hauses: neben einem höheren Teil der Figur (versetzte Geschosse am Hang) sprang die Linie sonst auf dessen
    // Dach, und der tiefere Flügel stand mit einem First da, den er nicht hat (Freigabe 25. Dezember, Maur: +7.28 statt +5.71).
    const h = (t: number) => { const y = modell.hoehe(punkt(a, t), z.i); return y == null ? null : y + um; };
    // Vom Haus nach aussen, bis das Dach aufhört oder unter ein höheres läuft.
    const frei = (t: number) => { const y = h(t); return y != null && modell.hoehe(punkt(a, t))! + um < y + 0.3; };
    const rand = (t0: number, s: number) => { let t = t0; while (Math.abs(t - t0) < 2 && frei(t + s * 0.01)) t += s * 0.01; return t; };
    const A = rand(von + 0.02, -1), B = rand(bis - 0.02, 1), n = Math.ceil((B - A) / 0.05);
    const oben: { t: number; z: number }[] = [];
    // Die Mitte dazu: dort liegt der First, und zwischen zwei Stellen abgetastet stand er bis 7 cm tiefer als in der Ansicht.
    for (const t of [...Array.from({ length: n + 1 }, (_, i) => A + ((B - A) * i) / n), (von + bis) / 2].sort((x, y) => x - y)) {
      const y = h(t);
      if (y == null) continue;
      const u = oben[oben.length - 2], v = oben[oben.length - 1];
      if (u && v && Math.abs(u.z + ((v.z - u.z) * (t - u.t)) / (v.t - u.t) - y) < 1e-4) oben[oben.length - 1] = { t, z: y };
      else oben.push({ t, z: y });
    }
    if (oben.length < 2) return [];
    const { ey } = achsen(k), s = a.u[0] * ey[0] + a.u[1] * ey[1], mitte = (von + bis) / 2;
    const dachHier = modell.fluegel.find(f => f.haeuser.includes(z.i));
    return [{
      index, oben, von, bis, boden: Math.max(...voll.map(g => g.bis)) + versatz(k, index),
      traufe: [h(von + 1e-4) ?? 0, h(bis - 1e-4) ?? 0], first: Math.max(...oben.map(q => q.z)), hausFirst: (dachHier?.first ?? 0) + um, hausTraufe: (dachHier?.traufe ?? 0) + um, bewohnt: k.schraegdach.bewohnt,
      // Nur wo die Linie quer zum Haus liegt, stehen die Abseiten als Striche im Schnitt.
      abseiten: k.schraegdach.bewohnt && Math.abs(s) > 0.999 ? (dachSchnitt(z.haus)?.abseiten ?? []).map(q => mitte + Math.sign(s) * (q.t - k.tiefe / 2)) : [],
    }];
  });
}
/** Dicke des Dachs im Schnitt, senkrecht gemessen. */
export const DACH_DICKE = DACH_AUFBAU;

/** Die Dachflächen und Giebel eines Hauses hinter der Schnittebene, auf die Achse projiziert. */
export function daecherInAnsicht(a: Achse, koerper: Baukoerper[], p: Pick<Bauprojekt, 'haeuser'> | null | undefined, indizes: number[], versatz: (k: Baukoerper, i: number) => number, wand: number): [number, number][][] {
  if (!p || !indizes.some(i => koerper[i].schraegdach)) return [];
  const modell = dachmodell(p, wand), dz = versatzVon(p.haeuser);
  return indizes.flatMap(i => {
    const z = hausZu(p, koerper[i]);
    return !z ? [] : modell.teile.filter(t => t.haus === z.i && (t.art === 'ziegel' || t.art === 'giebel') && Math.abs(t.normale[0] * a.blick[0] + t.normale[1] * a.blick[1]) > 0.05)
      .map(t => t.punkte.map(q => [(q[0] - a.o[0]) * a.u[0] + (q[1] - a.o[1]) * a.u[1], q[2] + versatz(koerper[i], i) - dz[z.i]] as [number, number]));
  });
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
  /** Lage auf der Achse und Höhe über Meer: das neue Gelände und, an denselben Stellen, das gewachsene. */
  punkte: { t: number; z: number }[];
  gewachsen: { t: number; z: number }[];
  /** Woher: das Raster des Bundes, oder die Ebene durch die Höhen an den Ecken der Parzelle. */
  quelle: 'bund' | 'ecken';
}

/**
 * Das Gelände entlang der Achse, aus derselben Funktion wie Ansichten, Axonometrie und Schnitt B–B (`gelaendeAmHaus`):
 * neu mit Abgrabung und Aufschüttung, daneben gewachsen. Vorher holte der Schnitt sein eigenes Profil beim Bund und legte
 * den Erdgeschossboden neu fest (Dietlikerstrasse 50: 475.93 statt 475.26). Ohne Raster gilt die Ebene nur über der
 * Hauptparzelle: darüber hinaus lag sie 3.5 bis 4.5 m daneben (Neubrunnenstrasse 15 mit 2797).
 */
export function profilAmHaus(a: Achse, lage: Pick<Lage, 'parzelle'>, k: Pick<Baukoerper, 'mitte' | 'kote' | 'graben' | 'gelaendeUeberEg'>, g: Ort['gelaende'], von: number, bis: number, stellen: number[] = []): Profil | null {
  if (!g || k.kote == null || gelaendeHoehe(g, k.mitte) == null) return null;
  if (!g.raster) {
    const ueber = abschnitte(a, lage.parzelle.umriss).find(([x, y]) => x <= 1e-6 && y >= -1e-6);
    if (ueber) { von = Math.max(von, ueber[0]); bis = Math.min(bis, ueber[1]); }
  }
  const n = Math.max(2, Math.ceil((bis - von) / 0.25) + 1), kote = k.kote;
  const ts = [...Array.from({ length: n }, (_, i) => von + ((bis - von) * i) / (n - 1)), ...stellen.filter(t => t > von && t < bis)].sort((x, y) => x - y);
  const neu = gelaendeAmHaus(k, g), roh = gelaendeAmHaus(k, g, true);
  // An einer Stützmauer springt das neue Gelände: dort stehen beide Höhen.
  const punkte = mitSpruengen(ts, t => neu(punkt(a, t)) + kote).map(([t, z]) => ({ t, z }));
  return { quelle: g.raster ? 'bund' : 'ecken', punkte, gewachsen: punkte.map(({ t }) => ({ t, z: roh(punkt(a, t)) + kote })) };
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
