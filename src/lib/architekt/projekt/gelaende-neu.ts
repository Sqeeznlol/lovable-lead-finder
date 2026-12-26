/**
 * Das neue Gelände um die Häuser, wenn der Grundriss feststeht: was abgegraben und was aufgeschüttet wird. Jedes Haus
 * trägt danach dieselbe Liste (`koerper.graben`), und `gelaendeAmHaus` (ort.ts) rechnet daraus an jedem Punkt dieselbe
 * Höhe über Meer: Schnitt A–A und B–B, Ansichten, Axonometrie und Planset lesen nur diese Funktion.
 *
 *   Abgraben       wo das gewachsene Gelände am Haus über dem Erdgeschossboden liegt: höchstens 1.00 m tief, 1.50 m
 *                  breit, dann 1.50 m geböscht (`GRUBE`); am Zugang zu jeder Haustür bis zur Schwelle, darum auch tiefer
 *                  (weg.ts: bis 2.50 m, mit Mauern), und in der Böschung neben Weg und Parkfeld am steilen Hang. Steht das Haus näher als
 *                  die Böschung an der Grenze, nur der Zugang.
 *   Aufschütten    unter einem Sitzplatz, der sonst über dem Gelände läge (aussenplatz.ts: höchstens 0.50 m, am Sockel
 *                  1.50 m), rundum geböscht. Läge er darunter (höchstens 0.40 m), wird er bis zum Belag abgegraben.
 *
 * Gewachsen bleibt gewachsen: Höhen nach Recht zählen ab dem gewachsenen Gelände (`gelaendeAmHaus(…, true)`).
 */
import { enthaelt, type Flaeche, type Punkt } from '@/lib/architekt/geometrie';
import type { Graben, Variante, Wegstueck } from '@/lib/architekt/typen';
import { eingaengeVon, eingangPunkt } from './eingang';
import { gelaendeAmHaus, GRUBE, mitGelaende, zurGrenze } from './ort';
import type { Aussenraum } from './aussen';
import { stuetzmauern, type MauerImSchnitt } from './stuetzmauer';
import type { Haus } from './typen';
import { WEG_NOT, wegGelaende } from './weg';


export const ERDARBEIT_QUELLE = 'Annahme: am Haus höchstens 1.00 m abgegraben (BZO Maur Art. 36 Abs. 1 ab 10 % Hang, anderswo nicht gelesen), 1.50 m breit, dann geböscht, am Zugang zur Haustür bis zur Schwelle; Sitzplätze bis zu ihrem Belag aufgeschüttet';
/** Ab diesem Unterschied zwischen gewachsenem und neuem Gelände steht ein Mass, Meter. */
export const ERDARBEIT_AB = 0.05;

/** Der Umriss eines Hauses im Landesnetz, alle 0.5 m ein Punkt. */
const umfang = (h: Pick<Haus, 'koerper'>, netz: (p: Punkt) => Punkt): Punkt[] => {
  const L = h.koerper.laenge, T = h.koerper.tiefe, n = Math.ceil(L / 0.5), m = Math.ceil(T / 0.5);
  return [...Array.from({ length: n + 1 }, (_, i) => (L * i) / n).flatMap(x => [[x, 0], [x, T]] as Punkt[]), ...Array.from({ length: m + 1 }, (_, i) => (T * i) / m).flatMap(y => [[0, y], [L, y]] as Punkt[])].map(netz);
};

const MAX_RAND = GRUBE.breit + GRUBE.boeschung;
/**
 * Wo um ein Haus abgegraben wird: ringsum (`ganz`), nur am Zugang, weil die Böschung über die Grenze reichte (`zugang`), oder nicht
 * (null). Die Wohnungen werden mit demselben Gelände geplant, das danach gezeichnet wird (glas-gelaende.ts).
 */
export function grubeAmHaus(h: Pick<Haus, 'koerper'>, netz: (p: Punkt) => Punkt, egVon: number, g: Parameters<typeof gelaendeAmHaus>[1], grundstueck: Flaeche): 'ganz' | 'zugang' | null {
  const k = h.koerper;
  if (k.graben) return 'ganz';
  if (k.kote == null || !mitGelaende(g)) return null;
  const rand = umfang(h, netz);
  if (Math.max(...rand.map(gelaendeAmHaus(k, g, true))) - egVon <= 0.02) return null;
  return Math.min(...rand.map(p => (enthaelt(grundstueck, p) ? zurGrenze(p, grundstueck) : 0))) < MAX_RAND - 0.1 ? 'zugang' : 'ganz';
}

/** Trägt das neue Gelände in die Häuser ein. `achsenVon`: das Achssystem eines Hauses (index.ts). */
export function gelaendeGestalten(v: Pick<Variante, 'ort' | 'baufeld'>, haeuser: Haus[], achsenVon: (h: Haus) => { inLandesnetz: (p: Punkt) => Punkt; ex: Punkt; ey: Punkt }, aussen?: Pick<Aussenraum, 'eingaenge' | 'park'>): void {
  const g = v.ort?.gelaende;
  if (!mitGelaende(g)) return;
  const liste: Graben[] = [];
  for (const h of haeuser) {
    const k = h.koerper;
    if (k.kote == null) continue;
    const { inLandesnetz, ex, ey } = achsenVon(h), egVon = h.grundrisse.find(x => x.geschoss.name === 'Erdgeschoss')?.geschoss.von ?? 0;
    const boden = k.kote + egVon, z = gelaendeAmHaus(k, g, true), grube = grubeAmHaus(h, inLandesnetz, egVon, g, v.baufeld.grundstueck);
    const grund: Graben = { mitte: k.mitte, laenge: k.laenge, tiefe: k.tiefe, richtung: k.richtung, boden };
    const zugaenge = eingaengeVon(h).map(e => { const { p, n } = eingangPunkt(e, k); return { o: inLandesnetz(p), n: [n[0] * ex[0] + n[1] * ey[0], n[0] * ex[1] + n[1] * ey[1]] as Punkt }; });
    // Sitzplätze unter dem Boden ihres Geschosses: aufgeschüttet bis 2 cm unter den Belag.
    const plaetze = h.grundrisse.flatMap(x => (x.garten ?? []).map(p => {
      const r = p.sitzplatz, hoehe = k.kote! + x.geschoss.von - 0.02, ecken = ([[r.x0, r.y0], [r.x1, r.y0], [r.x1, r.y1], [r.x0, r.y1]] as Punkt[]).map(q => z(inLandesnetz(q)) + k.kote!);
      // Das Rechteck liegt im Achssystem des Hauses: seine Länge läuft entlang ex.
      return { tief: Math.min(...ecken), hoch: Math.max(...ecken), flaeche: { mitte: inLandesnetz([(r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2]), laenge: r.x1 - r.x0, tiefe: r.y1 - r.y0, richtung: Math.atan2(ex[1], ex[0]), hoehe } };
    }));
    const auffuellung = k.versatz ? [] : plaetze.filter(q => q.tief < q.flaeche.hoehe - ERDARBEIT_AB).map(q => q.flaeche);
    // Liegt das Gelände darüber (nahe der Grenze gräbt das Haus nicht ringsum ab), wird der Platz selbst abgegraben.
    const abtrag = plaetze.filter(q => q.hoch > q.flaeche.hoehe + 0.02).map(q => q.flaeche);
    if (grube || auffuellung.length || abtrag.length) liste.push({ ...grund, zugaenge, ...(grube !== 'ganz' ? { nurZugang: true as const } : {}), ...(auffuellung.length ? { auffuellung } : {}), ...(abtrag.length ? { abtrag } : {}) });
  }
  // Wege und Zufahrt auf der Höhe ihres Belags, der Vorplatz eben auf der Schwelle: ein Eintrag für alle Häuser.
  const wege: Wegstueck[] = [...(aussen?.eingaenge ?? []).flatMap(e => {
    if (!e.profil) return [];
    const q = e.vorplatz[0][0], m: Punkt = [(q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2], z = e.profil.punkte[0].z;
    return [{ mitte: m, laenge: Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) + 0.1, tiefe: Math.hypot(q[2][0] - q[1][0], q[2][1] - q[1][1]) + 0.1, richtung: Math.atan2(q[1][1] - q[0][1], q[1][0] - q[0][0]), za: z, zb: z }, ...wegGelaende(e.profil, e.breite)];
  }), ...(aussen?.park?.gelaende ?? [])];
  const k0 = haeuser[0]?.koerper;
  if (wege.length && k0?.kote != null) {
    if (!liste.length) liste.push({ mitte: k0.mitte, laenge: k0.laenge, tiefe: k0.tiefe, richtung: k0.richtung, boden: k0.kote, nurZugang: true });
    liste[0] = { ...liste[0], wege };
  }
  if (!liste.length) return;
  const rampe = aussen?.park?.unterirdisch ? aussen.park.rampe.ring : null;
  liste[0] = { ...liste[0], land: v.baufeld.grundstueck };
  liste[0] = { ...liste[0], mauern: stuetzmauern(haeuser[0].koerper, liste, g, [...haeuser.map((h): Flaeche[number] => [h.koerper.geschosse[0].umriss]), ...(rampe ? [[rampe]] : [])]) };
  for (const h of haeuser) h.koerper = { ...h.koerper, graben: liste };
}

/** Grösste Abgrabung und Aufschüttung auf einer Linie (u, Höhe): wo und wie viel; nur ab `ERDARBEIT_AB`. */
export interface Erdarbeit { art: 'Abgrabung' | 'Aufschüttung' | 'Stützmauer'; u: number; mass: number; gewachsen: number; neu: number; wo?: TiefWo }
/** Tiefer als 1.00 m ist nur am Zugang zu einer Haustür gegraben oder in einer Böschung neben Weg, Zufahrt und Parkfeld. */
export type TiefWo = 'am Zugang' | 'in der Böschung';
export const tiefWo = (k: { graben?: Graben[] }, p: Punkt): TiefWo => ((k.graben ?? []).some(g => (g.zugaenge ?? []).some(z => Math.hypot(p[0] - z.o[0], p[1] - z.o[1]) <= WEG_NOT.nah.bis + 1.5)) ? 'am Zugang' : 'in der Böschung');
/** Ein Text in Zeilen von höchstens `zeichen` Zeichen, an den Wörtern getrennt. */
export function umbrechen(text: string, zeichen: number): string[] {
  return text.split(' ').reduce<string[]>((z, w) => (z.length && z[z.length - 1].length + 1 + w.length <= zeichen ? [...z.slice(0, -1), `${z[z.length - 1]} ${w}`] : [...z, w]), []);
}
export interface ErdSchrift { q: Erdarbeit; zeilen: string[]; /** Linker Rand der Schrift und Grundlinie der ersten Zeile. */ u: number; z: number; breite: number }
/**
 * Wo «Abgrabung 0.85» steht: unter der Geländelinie im Erdreich, nie auf ihr, nie auf einem anderen Mass und nie ausserhalb von `von`
 * bis `bis` (Abnahme 25. Dezember: Texte lagen auf der Linie, auf den Koten und aufeinander). Alles in Metern der Zeichnung. `kurz`: auf
 * dem Handy nur das Mass mit Vorzeichen, das Wort hätte dort neben dem Haus keinen Platz.
 */
export function erdBeschriftung(liste: Erdarbeit[], linien: [number, number][][], o: { von: number; bis: number; zeichen: number; hoehe: number; kurz?: boolean; belegt?: [number, number, number, number][] }): ErdSchrift[] {
  const da = [...(o.belegt ?? [])];
  const tiefst = (a: number, b: number) => Math.min(...linien.flatMap(l => l.filter((q, i) => (q[0] >= a && q[0] <= b) || (l[i + 1] && q[0] < a && l[i + 1][0] > a) || (l[i - 1] && q[0] > b && l[i - 1][0] < b)).map(q => q[1])));
  return liste.map(q => {
    const zeilen = umbrechen(o.kurz ? erdKurz(q) : erdText(q), Math.max(10, Math.floor((o.bis - o.von) / o.zeichen))), breite = Math.max(...zeilen.map(t => t.length)) * o.zeichen;
    const u = Math.max(o.von, Math.min(o.bis - breite, q.u - breite / 2)), h = zeilen.length * o.hoehe * 1.15;
    let oben = Math.min(q.gewachsen, q.neu, tiefst(u, u + breite)) - 0.3 * o.hoehe;
    for (let n = 0; n < 20; n++) { const stoss = da.find(d => u < d[1] && u + breite > d[0] && oben - h < d[3] && oben > d[2]); if (!stoss) break; oben = stoss[2] - 0.2 * o.hoehe; }
    da.push([u, u + breite, oben - h, oben]);
    return { q, zeilen, u, z: oben - o.hoehe, breite };
  });
}

/** Wie tief an der Fassade vor den Haustüren eines Hauses abgegraben ist, Meter: dort bis zur Schwelle, auch über 1.00 m. */
export function abgrabungAmZugang(h: Haus, g: Parameters<typeof gelaendeAmHaus>[1]): number {
  if (!mitGelaende(g)) return 0;
  const neu = gelaendeAmHaus(h.koerper, g), roh = gelaendeAmHaus(h.koerper, g, true);
  return Math.max(0, ...(h.koerper.graben ?? []).flatMap(q => q.zugaenge ?? []).filter(q => { const c = Math.cos(h.koerper.richtung), s = Math.sin(h.koerper.richtung), dx = q.o[0] - h.koerper.mitte[0], dy = q.o[1] - h.koerper.mitte[1]; return Math.abs(dx * c + dy * s) <= h.koerper.laenge / 2 + 0.05 && Math.abs(dy * c - dx * s) <= h.koerper.tiefe / 2 + 0.05; })
    .flatMap(({ o, n }) => [[0, -GRUBE.zugang / 2], [0, GRUBE.zugang / 2], [0, 0], [1, 0], [2, 0], [3, 0], [4, 0]].map(([a, q]): Punkt => [o[0] + n[0] * a - n[1] * q, o[1] + n[1] * a + n[0] * q])).map(p => roh(p) - neu(p)));
}
/** «Abgrabung 0.85»; tiefer als am Haus zulässig mit dem Ort: «Abgrabung am Zugang 1.88». */
export const erdText = (q: Pick<Erdarbeit, 'art' | 'mass' | 'wo'>) => `${q.art}${q.art === 'Abgrabung' && q.mass > GRUBE.tief + 0.005 && q.wo ? ` ${q.wo}` : ''} ${q.mass.toFixed(2)}`;
/** Auf dem Handy nur das Mass: «−0.85», «+0.30», «Mauer 1.20». */
export const erdKurz = (q: Pick<Erdarbeit, 'art' | 'mass'>) => `${q.art === 'Stützmauer' ? 'Mauer ' : q.art === 'Abgrabung' ? '−' : '+'}${q.mass.toFixed(2)}`;
/** Die Stützmauern einer Schnittlinie als Masse wie Abgrabung und Aufschüttung. */
export const mauerMasse = (m: MauerImSchnitt[]): Erdarbeit[] => m.map(q => ({ art: 'Stützmauer', u: q.t, mass: q.o - q.u, gewachsen: q.o, neu: q.u }));
/** Das tiefste Stück Böschung neben Parkfeldern und Zufahrt auf dem eigenen Land, Meter. */
export function boeschungTief(k: Haus['koerper'], g: Parameters<typeof gelaendeAmHaus>[1], stuecke: Wegstueck[], grund: Flaeche): number {
  if (!mitGelaende(g)) return 0;
  const neu = gelaendeAmHaus(k, g), roh = gelaendeAmHaus(k, g, true);
  return Math.max(0, ...stuecke.flatMap(w => { const c = Math.cos(w.richtung), s = Math.sin(w.richtung), a = Math.ceil(w.laenge / 2 + 4), b = Math.ceil(w.tiefe / 2 + 4); return Array.from({ length: (2 * a + 1) * (2 * b + 1) }, (_, i): Punkt => { const u = (i % (2 * a + 1)) - a, v = Math.floor(i / (2 * a + 1)) - b; return [w.mitte[0] + u * c - v * s, w.mitte[1] + u * s + v * c]; }); })
    .filter(p => enthaelt(grund, p) && tiefWo(k, p) === 'in der Böschung').map(p => roh(p) - neu(p)));
}
export function erdarbeiten(neu: [number, number][], gewachsen: [number, number][], drin: (u: number) => boolean = () => true, wo?: TiefWo[]): Erdarbeit[] {
  const best: Partial<Record<'Abgrabung' | 'Aufschüttung', Erdarbeit>> = {};
  neu.forEach(([u, z], i) => {
    const d = z - gewachsen[i][1], art = d < 0 ? 'Abgrabung' as const : 'Aufschüttung' as const, mass = Math.abs(d);
    if (mass < ERDARBEIT_AB || !drin(u) || (best[art] && best[art]!.mass >= mass - 1e-9)) return;
    best[art] = { art, u, mass, gewachsen: gewachsen[i][1], neu: z, ...(wo ? { wo: wo[i] } : {}) };
  });
  return Object.values(best).sort((a, b) => a.u - b.u);
}
