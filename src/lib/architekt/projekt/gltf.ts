/**
 * Das Bauprojekt als 3D-Modell (glTF 2.0, binär als .glb), aus derselben Liste der Bauteile wie Schnitte und Axonometrie (bauteile.ts).
 * Bis zum 26. Dezember setzte es sich seine Quader selbst zusammen und zeigte ein anderes Haus (sechste Abnahme: an 66 von 66 Varianten
 * keine Haustür, Flachdachhäuser ohne Dach, Loggien ohne Rückwand und Glas, Balkone 0.30 m zu hoch).
 *
 * Jedes Bauteil ist ein eigener Knoten («Haus A · 1.OG · balkon») mit `extras` (Haus, Geschoss, Art, Seite, Wohnung), seine Form die
 * Grundfläche zwischen Unter- und Oberkante (netz.ts). Dazu, was um die Häuser liegt: das neue Gelände (`gelaendeAmHaus`, dasselbe wie in
 * Ansichten und Schnitten), offen über Kellern und Rampe, Wege mit ihren Stufen, Zufahrt, Parkfelder, Tiefgarage und Rampe.
 *
 * Ob das fertige Modell zeigt, was die Ansichten zeigen, misst modellpruefung.ts an der Datei; ohne bestandene Prüfung gibt es keinen Knopf.
 *
 * Koordinaten: Meter, y nach oben (glTF), x und z im Landesnetz um die Mitte des ersten Hauses (Ost = x, Nord = −z), y = 0 sein
 * Erdgeschossboden. Wer das Modell auf die Karte setzt, verschiebt es dorthin und auf die Kote des Erdgeschosses.
 */
import { gemeinsam, ohne, vereint, type Flaeche, type Punkt } from '@/lib/architekt/geometrie';
import { ansicht, fassadeLage, ruhefelderFrei, VORDACH, zierFrei } from './ansicht';
import { bauteile, kasten, type Bauteil, type BauteilArt, type Bauteilliste, type Hoehe } from './bauteile';
import { band } from './garage';
import { garageTeile } from './garage-teile';
import { achsen } from './index';
import { flaecheInsNetz, koerperInsNetz, leeresNetz, rastern, type Netz, type V3 } from './netz';
import { gelaendeAmHaus, mitGelaende, type Ort } from './ort';
import { MAUER, mauernVon } from './stuetzmauer';
import { stueckHoehe } from './weg';
import { hellerTon, kleidVon, mischTon, oberKleid, type Kleid, type Toene, type Ton } from './kleid';
import { zierTafeln, zierTon, type ZierArt } from './zier';
import type { Bauprojekt, Haus, Seite } from './typen';

/** Die flachen Felder der Fassade (zier.ts, ansicht.ts), dünne Tafeln auf der Wand: Gliederung, Band des Treppenhauses, ruhiges Feld. */
type Feldstoff = ZierArt | 'attika' | 'ruhe' | 'treppenband' | 'treppenfeld';
const FELDER: Feldstoff[] = ['laden', 'fasche', 'saeule', 'band', 'turm', 'eingang', 'attika', 'ruhe', 'treppenband', 'treppenfeld'];
const feldTon = (k: Kleid, s: Feldstoff): Ton => (s === 'ruhe' ? mischTon(k.toene.wand, mischTon(k.toene.wand, k.toene.feld)) : s === 'treppenband' ? hellerTon(k.toene.rahmen, 0.12) : s === 'treppenfeld' ? k.toene.feld : zierTon(k, s));
const istFeld = (s: Stoff): s is Feldstoff => (FELDER as Stoff[]).includes(s);
export type Stoff = Feldstoff | 'fassade' | 'basis' | 'sockel' | 'innen' | 'boden' | 'beton' | 'flachdach' | 'ziegel' | 'blech' | 'glas' | 'tuer' | 'gelaender' | 'gelaende' | 'belag' | 'parkfeld';
type Farbton = [number, number, number, number];
const STOFFE: Record<Exclude<Stoff, 'fassade' | 'basis' | Feldstoff>, { name: string; ton: Farbton; rau?: number; metall?: number; durchsichtig?: true }> = {
  sockel: { name: 'Sockel und Keller', ton: [0.62, 0.61, 0.59, 1] }, innen: { name: 'Innenwand', ton: [0.95, 0.95, 0.94, 1] }, boden: { name: 'Boden', ton: [0.75, 0.66, 0.54, 1] },
  beton: { name: 'Beton', ton: [0.72, 0.72, 0.7, 1] }, flachdach: { name: 'Flachdach', ton: [0.6, 0.62, 0.56, 1] }, ziegel: { name: 'Ziegel', ton: [0.5, 0.25, 0.19, 1] },
  blech: { name: 'Blech', ton: [0.36, 0.38, 0.4, 1], rau: 0.6, metall: 0.2 }, glas: { name: 'Glas', ton: [0.4, 0.55, 0.66, 0.55], rau: 0.1, durchsichtig: true }, tuer: { name: 'Tür', ton: [0.33, 0.24, 0.17, 1] },
  gelaender: { name: 'Geländer', ton: [0.2, 0.21, 0.22, 1], rau: 0.5, metall: 0.4 }, gelaende: { name: 'Gelände', ton: [0.5, 0.6, 0.38, 1] }, belag: { name: 'Belag', ton: [0.74, 0.72, 0.68, 1] }, parkfeld: { name: 'Parkfeld', ton: [0.6, 0.6, 0.6, 1] },
};
/** Name des Stoffs in der Datei. */
export const stoffName = (s: Stoff) => (s === 'fassade' || s === 'basis' || istFeld(s) ? 'Fassade' : STOFFE[s].name);
const ALLE = ['fassade', 'basis', ...FELDER, ...Object.keys(STOFFE)] as Stoff[];
/** Die Farben, die aus dem Kleid eines Hauses kommen (kleid.ts), linear gerechnet, wie glTF sie verlangt. */
const KLEIDSTOFF: Partial<Record<Stoff, keyof Toene>> = { fassade: 'wand', basis: 'basis', sockel: 'sockel', ziegel: 'dach', blech: 'blech', tuer: 'tuer', gelaender: 'gelaender' };
const linear = (t: Ton): Farbton => [...t.map(c => { const x = c / 255; return Math.round((x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4) * 1000) / 1000; }), 1] as unknown as Farbton;

/** Woraus ein Bauteil ist: Seiten, Oberseite, Unterseite. Die Stirn einer Decke liegt in der Fassade. */
function stoffe(b: Bauteil, keller: boolean, basis = false, attika = false): { seite: Stoff; oben: Stoff; unten: Stoff } {
  const g = (s: Stoff) => ({ seite: s, oben: s, unten: s });
  if (b.von === 'garage' || b.von === 'rampe') return g(b.art === 'gelaender' ? 'gelaender' : 'beton');
  const je: Partial<Record<BauteilArt, Stoff>> = { aussenwand: keller ? 'sockel' : basis ? 'basis' : attika ? 'attika' : 'fassade', tragwand: 'innen', wand: 'innen', abseite: 'innen', fundament: 'sockel', treppe: 'beton', podest: 'beton', balkon: 'beton', stuetze: 'blech', sitzplatz: 'belag', vordach: 'blech', dachrand: 'blech', dach: 'ziegel', lukarneWand: 'blech', lukarneDach: 'blech', aufbau: 'blech', kamin: 'blech', glas: 'glas', tuerblatt: 'tuer', gelaender: 'gelaender' };
  if (b.art === 'decke' || b.art === 'dachplatte') return { seite: keller ? 'sockel' : basis ? 'basis' : attika ? 'attika' : 'fassade', oben: b.art === 'dachplatte' ? 'flachdach' : 'boden', unten: 'innen' };
  if (b.quer && b.art === 'lukarneWand') return g('fassade');
  if (b.art === 'dach' || (b.quer && b.art === 'lukarneDach')) return { seite: 'ziegel', oben: 'ziegel', unten: 'innen' };
  return g(je[b.art] ?? 'fassade');
}

export interface ModellTeil { name: string; extras: Record<string, string | number>; netze: Partial<Record<Stoff, Netz>> }
/** Was ausser dem Projekt ins Modell gehört: das Gelände der Variante (`variante.ort.gelaende`), ihr Grundstück. */
export interface ModellUmfeld { gel?: Ort['gelaende'] | null; grundstueck?: Flaeche }

/** Staketengeländer: Handlauf 5 cm, unten ein Gurt, Stäbe von 2 cm alle 12 cm (Öffnungen unter 12 cm, SIA 358; Annahme fürs Modell). */
const STAB = { handlauf: 0.05, gurt: [0.06, 0.1], dick: 0.02, je: 0.12 } as const;
/** So weit reicht das Gelände über das Grundstück hinaus, seine Zellen und seine Dicke, Meter. */
const BODEN = { rand: 4, zelle: 0.5, dicke: 0.8, zellen: 24000 } as const;

/** Alle Teile des Modells: je Bauteil eines, dann Gelände, Belag, Garage. */
export function modellTeile(p: Bauprojekt, u: ModellUmfeld = {}): ModellTeil[] {
  const k0 = p.haeuser[0].koerper, m = k0.mitte, kote0 = k0.kote ?? 0, aus = new Map<string, ModellTeil>();
  const teil = (name: string, extras: ModellTeil['extras']) => { const da = aus.get(name) ?? { name, extras, netze: {} }; aus.set(name, da); return (s: Stoff) => (da.netze[s] ??= leeresNetz()); };
  /** Alle Bauteile einer Liste; `dz`: ihr Nullpunkt über ±0.00 des Modells. */
  const setzen = (l: Bauteilliste, k: Haus['koerper'], dz: number, wer: string, haus: number | null, keller: (g?: string) => boolean, basis?: string, attika?: string) => {
    const { inLandesnetz } = achsen(k), welt = (q: Punkt, z: number): V3 => { const w = inLandesnetz(q); return [w[0] - m[0], z + dz, m[1] - w[1]]; };
    for (const b of l.teile) {
      if (b.art === 'raum') continue;
      const worte = [wer, b.geschoss, b.art, b.von, b.seite, b.nr].filter(Boolean), zu = teil(worte.join(' · '), { ...(haus != null ? { haus } : {}), art: b.art, ...(b.geschoss ? { geschoss: b.geschoss } : {}), ...(b.von ? { von: b.von } : {}), ...(b.seite ? { seite: b.seite } : {}), ...(b.nr ? { nr: b.nr } : {}) });
      const s = stoffe(b, keller(b.geschoss), basis != null && b.geschoss === basis, attika != null && b.geschoss === attika), rein = (f: Flaeche, unten: Hoehe, oben: Hoehe, nurSeiten = false) => koerperInsNetz({ oben: zu(s.oben), unten: zu(s.unten), seite: zu(s.seite) }, f, unten, oben, welt, l.knicke, nurSeiten);
      if (b.art !== 'gelaender') { rein(b.flaeche, b.unten, b.oben); continue; }
      const r = kasten(b.flaeche), quer = r.x1 - r.x0 < r.y1 - r.y0, [a, z] = quer ? [r.y0, r.y1] : [r.x0, r.x1], um = (h: Hoehe, d: number): Hoehe => (typeof h === 'number' ? h + d : q => h(q) + d), n = Math.max(1, Math.round((z - a) / STAB.je)), h = STAB.dick / 2, mitte = quer ? (r.x0 + r.x1) / 2 : (r.y0 + r.y1) / 2;
      rein(b.flaeche, um(b.oben, -STAB.handlauf), b.oben);
      rein(b.flaeche, um(b.unten, STAB.gurt[0]), um(b.unten, STAB.gurt[1]));
      for (let i = 0; i <= n; i++) { const t = a + h + ((z - a - 2 * h) * i) / n; rein([[quer ? [[mitte - h, t - h], [mitte + h, t - h], [mitte + h, t + h], [mitte - h, t + h]] : [[t - h, mitte - h], [t + h, mitte - h], [t + h, mitte + h], [t - h, mitte + h]]]], um(b.unten, STAB.gurt[1]), um(b.oben, -STAB.handlauf), true); }
    }
  };

  // ---- Die Häuser, jedes auf seiner Kote.
  const gel = u.gel ?? null, hang = mitGelaende(gel) ? gel : null, boden = gelaendeAmHaus(k0, hang), versatz = p.haeuser.map(h => (h.koerper.kote ?? kote0) - kote0);
  // Nachbarzellen teilen ihre Ecken: jede Höhe einmal gerechnet.
  const merk = new Map<number, number>(), zB = (q: Punkt) => { if (!hang) return 0; const k = Math.round(q[0] * 1e4) * 1e8 + Math.round(q[1] * 1e4), da = merk.get(k); if (da !== undefined) return da; const z = boden([q[0] + m[0], q[1] + m[1]]); merk.set(k, z); return z; }, lokal = (f: Flaeche): Flaeche => f.map(v => v.map(r => r.map((q): Punkt => [q[0] - m[0], q[1] - m[1]])));
  p.haeuser.forEach((h, i) => {
    const unter = new Set(h.grundrisse.filter(g => g.geschoss.art === 'unter').map(g => g.kurz));
    setzen(bauteile(h, gel, p.haeuser), h.koerper, versatz[i], h.name, i, g => !!g && unter.has(g), kleidVon(h, p.wand).sockelgeschoss ? h.grundrisse.find(g => g.geschoss.name === 'Erdgeschoss')?.kurz : undefined, oberKleid(h, kleidVon(h, p.wand)));
    felderSetzen(h, i);
    // Die Aussentreppe vor einer höheren Schwelle, wie die Ansicht sie zeichnet.
    if (hang) for (const s of ['vorn', 'hinten', 'anfang', 'ende'] as Seite[]) for (const t of ansicht(h, s, p.wand ?? 0.4, gel, versatz[i]).treppen ?? []) {
      const l = fassadeLage(h, s), P = (x: number, vor: number): Punkt => [l.o[0] + x * l.d[0] + vor * l.n[0] - m[0], l.o[1] + x * l.d[1] + vor * l.n[1] - m[1]], T = VORDACH.tiefe, uk = Math.min(...[t.u0, t.u1].flatMap(x => [zB(P(x, 0)), zB(P(x, T))]));
      if (t.z1 - uk < 0.05) continue;
      for (let n = 0; n < t.stufen; n++) quader(teil(`${h.name} · Aussentreppe ${s}`, { haus: i, art: 'aussentreppe', seite: s })('beton'), n ? [P(t.u0, T + (n - 1) * 0.32), P(t.u1, T + (n - 1) * 0.32), P(t.u1, T + n * 0.32), P(t.u0, T + n * 0.32)] : [P(t.u0, 0), P(t.u1, 0), P(t.u1, T), P(t.u0, T)], uk - 0.2, t.z1 - n * ((t.z1 - uk) / t.stufen));
    }
  });

  /** Was die Ansicht flach auf die Wand malt: Gliederung, Band des Treppenhauses und ruhige Felder, als Tafeln von 1.2 cm neben den Öffnungen. */
  function felderSetzen(h: Haus, i: number) {
    const andere = p.haeuser.filter(x => x !== h);
    for (const s of ['vorn', 'hinten', 'anfang', 'ende'] as Seite[]) {
      const a = ansicht(h, s, p.wand ?? 0.4, gel, versatz[i]), felder = [...zierFrei(a, h, andere).map(q => ({ q, stoff: q.art as Feldstoff })), ...ruhefelderFrei(a, h, andere).map(q => ({ q, stoff: 'ruhe' as const })), ...a.treppenfelder.map(q => ({ q, stoff: q.band ? 'treppenband' as const : 'treppenfeld' as const }))];
      if (!felder.length) continue;
      const l = fassadeLage(h, s), loecher = [...a.fenster.map((f, n) => ({ ...f, z1: a.storen[n]?.z1 ?? f.z1 })), ...a.loggien, ...a.eingaenge, ...(a.kellerfenster ?? [])], attika = h.grundrisse.find(g => g.geschoss.art === 'attika' && !g.dachraum), zA = a.geschosse.find(g => g.attika)?.z0 ?? Infinity;
      // Das Attika steht hinter der Flucht des Hauses.
      const w = p.wand ?? 0.4, zurueck = !attika ? 0 : s === 'vorn' ? attika.band.y1 + w - h.koerper.tiefe : s === 'hinten' ? w - attika.band.y0 : s === 'ende' ? attika.band.x1 + w - h.koerper.laenge : w - attika.band.x0;
      for (const { q, stoff } of felder) for (const r of zierTafeln(q, loecher)) {
        const vor = r.z0 >= zA - 0.01 ? zurueck : 0, P = (x: number, d: number): Punkt => [l.o[0] + x * l.d[0] + (vor + d) * l.n[0] - m[0], l.o[1] + x * l.d[1] + (vor + d) * l.n[1] - m[1]];
        quader(teil(`${h.name} · Gliederung ${s} · ${stoff}`, { haus: i, art: 'gliederung', seite: s })(stoff), [P(r.u0, 0), P(r.u1, 0), P(r.u1, 0.012), P(r.u0, 0.012)], r.z0, r.z1);
      }
    }
  }

  // ---- Garage und Rampe.
  const fuesse = p.haeuser.map(h => h.koerper.geschosse[0].umriss), g = k0.garage ? garageTeile(k0, gel, fuesse) : null;
  if (g) setzen(g.liste, g.koerper, -kote0, 'Tiefgarage', null, () => false);

  // ---- Das Gelände, offen, wo Häuser und Rampe im Boden stehen; Wege und Plätze liegen darin, nicht darauf.
  const grund = u.grundstueck?.length ? lokal(u.grundstueck) : null, haeuser: Flaeche = p.haeuser.flatMap(h => lokal(achsRinge(h))), ecken = [...haeuser, ...(grund ?? [])].flatMap(v => v[0]);
  const [x0, x1] = [Math.min(...ecken.map(q => q[0])) - BODEN.rand, Math.max(...ecken.map(q => q[0])) + BODEN.rand], [y0, y1] = [Math.min(...ecken.map(q => q[1])) - BODEN.rand, Math.max(...ecken.map(q => q[1])) + BODEN.rand];
  const rahmen: Flaeche = [[[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]]], weg: Flaeche[] = [haeuser, ...(g?.einschnitt ? [lokal([[g.einschnitt]])] : [])];
  const zelle = Math.max(BODEN.zelle, Math.sqrt(((x1 - x0) * (y1 - y0)) / BODEN.zellen)), aufLand = (f: Flaeche) => (f.length ? ohne(gemeinsam(vereint(...f.map((v): Flaeche => [v])), grund ?? rahmen), ...weg) : []);
  const auf = (n: Netz, f: Flaeche, z: (q: Punkt) => number, d = zelle) => { for (const q of rastern(f, d)) flaecheInsNetz(n, q.map((s): V3 => [s[0], z(s), -s[1]]), [0, 1, 0]); };
  const park = p.aussen?.park, felder = (park?.felder ?? []).map(f => ({ f: aufLand(lokal([[f]])), z: hoeheFeld(f) }));
  for (const f of felder) { auf(teil('Parkfelder', { art: 'parkfeld' })('parkfeld'), f.f, f.z ?? zB, 1); weg.push(f.f); }
  const eingaenge = p.aussen?.eingaenge ?? [];
  const belag = [...eingaenge.flatMap((e, i) => (e.weg || e.vorplatz.length ? [{ name: `Weg zu ${e.haus}${eingaenge.filter(q => q.haus === e.haus).length > 1 ? ` (${i + 1})` : ''}`, art: 'weg', f: lokal([...(e.weg ? band(e.weg, e.breite) : []), ...e.vorplatz]) }] : [])), ...(park?.zufahrt.length ? [{ name: 'Zufahrt', art: 'zufahrt', f: lokal(park.zufahrt.map(z => [z])) }] : [])];
  for (const b of belag) { const f = aufLand(b.f); if (!f.length) continue; auf(teil(b.name, { art: b.art })('belag'), f, zB); weg.push(f); }
  // Die Stufen eines Wegs: je Schritt ein Klotz auf der höheren Kante.
  for (const e of eingaenge) for (const t of e.profil?.treppen ?? []) {
    const pk = e.profil!.punkte.filter(q => q.s >= t.von - 1e-6 && q.s <= t.bis + 1e-6), h = e.breite / 2, n = teil(`Weg zu ${e.haus} · Stufen`, { art: 'stufen' });
    for (let i = 0; i + 1 < pk.length; i++) {
      const [a, b] = [pk[i], pk[i + 1]], l = Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1]) || 1, q: Punkt = [(-(b.p[1] - a.p[1]) / l) * h, ((b.p[0] - a.p[0]) / l) * h], E = (o: Punkt, s: number): Punkt => [o[0] - m[0] + s * q[0], o[1] - m[1] + s * q[1]];
      quader(n('beton'), [E(a.p, 1), E(b.p, 1), E(b.p, -1), E(a.p, -1)], Math.min(a.z, b.z) - kote0 - 0.25, Math.max(a.z, b.z) - kote0);
    }
  }
  // Stützmauern: ein Körper von Knick zu Knick, von unter dem tieferen bis zum höheren Boden; die Wiese endet an ihnen, statt durch sie hindurch abzufallen.
  if (hang) mauernVon(k0).forEach((w, nr) => {
    const l = w.punkte.map(q => q.p), quer = l.map((q, i): Punkt => { const n = [l[i - 1], l[i + 1]].flatMap((r, j) => (r ? [((s): Punkt => { const d = Math.hypot(r[0] - q[0], r[1] - q[1]) || 1; return [(-s * (r[1] - q[1])) / d, (s * (r[0] - q[0])) / d]; })(j ? 1 : -1)] : [])), m: Punkt = [n.reduce((a, b) => a + b[0], 0) / n.length, n.reduce((a, b) => a + b[1], 0) / n.length], g = Math.max(0.25, m[0] ** 2 + m[1] ** 2); return [m[0] / g, m[1] / g]; });
    const E = (i: number, s: number): Punkt => [l[i][0] - m[0] + (s * quer[i][0] * MAUER.dick) / 2, l[i][1] - m[1] + (s * quer[i][1] * MAUER.dick) / 2], n = teil(`Stützmauer ${nr + 1}`, { art: 'stuetzmauer' })('beton'), z = (i: number) => [w.punkte[i].u - MAUER.fuss - kote0, w.punkte[i].o - kote0];
    for (let i = 0; i + 1 < l.length; i++) {
      const [A, B, C, D] = [E(i, 1), E(i + 1, 1), E(i + 1, -1), E(i, -1)], [[ua, oa], [ub, ob]] = [z(i), z(i + 1)], V = (q: Punkt, h: number): V3 => [q[0], h, -q[1]], raus = (p: Punkt, q: Punkt): V3 => [p[0] - q[0], 0, -(p[1] - q[1])];
      flaecheInsNetz(n, [V(A, oa), V(B, ob), V(C, ob), V(D, oa)], [0, 1, 0]);
      flaecheInsNetz(n, [V(A, ua), V(B, ub), V(B, ob), V(A, oa)], raus(A, D));
      flaecheInsNetz(n, [V(D, ua), V(C, ub), V(C, ob), V(D, oa)], raus(D, A));
      if (!i) flaecheInsNetz(n, [V(A, ua), V(D, ua), V(D, oa), V(A, oa)], raus(A, B));
      if (i + 2 === l.length) flaecheInsNetz(n, [V(B, ub), V(C, ub), V(C, ob), V(B, ob)], raus(B, A));
      weg.push([[[A, B, C, D]]]);
    }
  });
  const wiese = teil('Gelände', { art: 'gelaende' })('gelaende');
  auf(wiese, ohne(rahmen, ...weg), zB);
  // Der Rand der Scholle, lotrecht bis unter den tiefsten Punkt des Geländes am Rand.
  const rand = rahmen[0][0].flatMap((a, i) => { const b = rahmen[0][0][(i + 1) % 4], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1); return Array.from({ length: n }, (_, j): Punkt => [a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n]); }), tief = Math.min(...rand.map(zB)) - BODEN.dicke;
  const scholle = teil('Gelände · Rand', { art: 'gelaendeRand' })('sockel');
  rand.forEach((a, i) => { const b = rand[(i + 1) % rand.length], n: V3 = [(b[1] - a[1]), 0, b[0] - a[0]]; flaecheInsNetz(scholle, [[a[0], tief, -a[1]], [b[0], tief, -b[1]], [b[0], zB(b), -b[1]], [a[0], zB(a), -a[1]]], n); });
  return [...aus.values()];

  function hoeheFeld(r: Punkt[]): ((q: Punkt) => number) | null {
    const c = [0, 1].map(j => r.reduce((s, q) => s + q[j], 0) / r.length), w = hang && park?.gelaende?.find(x => Math.hypot(x.mitte[0] - c[0], x.mitte[1] - c[1]) < 0.05);
    return w ? q => stueckHoehe(w, [q[0] + m[0], q[1] + m[1]]) - kote0 : null;
  }
}
/** Wo ein Haus im Boden steht: der Aussenrand seines untersten Geschosses und des Erdgeschosses, im Landesnetz. */
function achsRinge(h: Haus): Flaeche {
  const { inLandesnetz } = achsen(h.koerper), gs = h.grundrisse.filter(g => g.geschoss.art !== 'attika' && g.geschoss.von < 1);
  return vereint(...gs.map(g => g.aussen)).map(v => v.map(r => r.map(inLandesnetz)));
}
/** Ein Klotz über vier Ecken (Ost, Nord um die Mitte des Modells). */
function quader(n: Netz, r: Punkt[], unten: number, oben: number): void {
  const c = [0, 1].map(j => r.reduce((s, q) => s + q[j], 0) / r.length), P = (q: Punkt, z: number): V3 => [q[0], z, -q[1]];
  flaecheInsNetz(n, r.map(q => P(q, oben)), [0, 1, 0]);
  flaecheInsNetz(n, r.map(q => P(q, unten)), [0, -1, 0]);
  r.forEach((a, i) => { const b = r[(i + 1) % r.length]; flaecheInsNetz(n, [P(a, unten), P(b, unten), P(b, oben), P(a, oben)], [(a[0] + b[0]) / 2 - c[0], 0, -((a[1] + b[1]) / 2 - c[1])]); });
}

/** Das Modell als .glb (ArrayBuffer). */
export function glb(p: Bauprojekt, u: ModellUmfeld = {}): ArrayBuffer {
  const teile = modellTeile(p, u).map(t => ({ ...t, netze: Object.entries(t.netze).filter(([, n]) => n.idx.length) as [Stoff, Netz][] })).filter(t => t.netze.length);
  const punkte = teile.reduce((s, t) => s + t.netze.reduce((r, [, n]) => r + n.pos.length / 3, 0), 0), indizes = teile.reduce((s, t) => s + t.netze.reduce((r, [, n]) => r + n.idx.length, 0), 0);
  // Drei Puffer hintereinander: alle Ecken, alle Normalen, alle Indizes; die Zugriffe nennen ihre Stelle darin.
  const pos = new Float32Array(punkte * 3), nor = new Float32Array(punkte * 3), idx = new Uint32Array(indizes), accessors: Record<string, unknown>[] = [], meshes: unknown[] = [], nodes: unknown[] = [];
  let v = 0, i = 0;
  for (const t of teile) {
    const primitives = t.netze.map(([stoff, n]) => {
      const zahl = n.pos.length / 3, min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
      pos.set(n.pos, v * 3); nor.set(n.nor, v * 3); idx.set(n.idx, i);
      // Die Grenzen aus den gerundeten Werten der Datei: sonst nennt sie ein Prüfprogramm ungültig.
      for (let j = 0; j < n.pos.length; j++) { const w = pos[v * 3 + j]; if (w < min[j % 3]) min[j % 3] = w; if (w > max[j % 3]) max[j % 3] = w; }
      const a = accessors.length;
      accessors.push({ bufferView: 0, byteOffset: v * 12, componentType: 5126, count: zahl, type: 'VEC3', min, max }, { bufferView: 1, byteOffset: v * 12, componentType: 5126, count: zahl, type: 'VEC3' }, { bufferView: 2, byteOffset: i * 4, componentType: 5125, count: n.idx.length, type: 'SCALAR' });
      v += zahl; i += n.idx.length;
      return { attributes: { POSITION: a, NORMAL: a + 1 }, indices: a + 2, material: (typeof t.extras.haus === 'number' ? (t.extras.haus + 1) * ALLE.length : 0) + ALLE.indexOf(stoff) };
    });
    nodes.push({ mesh: meshes.length, name: t.name, extras: t.extras });
    meshes.push({ name: t.name, primitives });
  }
  // Zuerst die Stoffe ohne Haus (Gelände, Garage), dann dieselben je Haus in den Farben seines Kleids.
  const material = (s: Stoff, k: Kleid) => { const x = s === 'fassade' || s === 'basis' || istFeld(s) ? { name: 'Fassade', ton: [1, 1, 1, 1] } as { name: string; ton: Farbton; rau?: number; metall?: number; durchsichtig?: true } : STOFFE[s], aus = KLEIDSTOFF[s]; return { name: x.name, ...(x.durchsichtig ? { alphaMode: 'BLEND', doubleSided: true } : {}), pbrMetallicRoughness: { baseColorFactor: istFeld(s) ? linear(feldTon(k, s)) : aus ? linear(k.toene[aus]) : x.ton, metallicFactor: x.metall ?? 0, roughnessFactor: x.rau ?? 0.9 } }; };
  const kleider = [kleidVon(p.haeuser[0], p.wand), ...p.haeuser.map(h => kleidVon(h, p.wand))];
  const laenge = pos.byteLength + nor.byteLength + idx.byteLength;
  const json = {
    asset: { version: '2.0', generator: 'Aurora Projektstudie' },
    scene: 0, scenes: [{ name: 'Projektstudie', nodes: nodes.map((_, j) => j) }], nodes, meshes, materials: kleider.flatMap(k => ALLE.map(x => material(x, k))), accessors,
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: pos.byteLength, byteStride: 12, target: 34962 }, { buffer: 0, byteOffset: pos.byteLength, byteLength: nor.byteLength, byteStride: 12, target: 34962 }, { buffer: 0, byteOffset: pos.byteLength * 2, byteLength: idx.byteLength, target: 34963 }],
    buffers: [{ byteLength: laenge }],
  };
  const text = new TextEncoder().encode(JSON.stringify(json)), jsonLen = Math.ceil(text.length / 4) * 4, out = new ArrayBuffer(12 + 8 + jsonLen + 8 + laenge), dv = new DataView(out), u8 = new Uint8Array(out);
  dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, out.byteLength, true);
  dv.setUint32(12, jsonLen, true); dv.setUint32(16, 0x4e4f534a, true);
  u8.set(text, 20); u8.fill(0x20, 20 + text.length, 20 + jsonLen);
  const b0 = 20 + jsonLen;
  dv.setUint32(b0, laenge, true); dv.setUint32(b0 + 4, 0x004e4942, true);
  let o = b0 + 8;
  for (const t of [pos, nor, idx]) { u8.set(new Uint8Array(t.buffer), o); o += t.byteLength; }
  return out;
}

export function glbSpeichern(daten: ArrayBuffer, name: string): void {
  const url = URL.createObjectURL(new Blob([daten], { type: 'model/gltf-binary' }));
  const a = document.createElement('a');
  a.href = url; a.download = `${name.replace(/Auitekt/g, 'Projektstudie')}.glb`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
