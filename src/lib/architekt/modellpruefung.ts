/**
 * Misst das fertige 3D-Modell gegen die Ansichten (26. Dezember; sechste Abnahme: an 66 von 66 freigegebenen Varianten zeigte das .glb ein
 * anderes Haus, und nichts prüfte es).
 *
 * Gelesen wird die Datei, wie ein fremdes Programm sie liest: Knoten, Stoffe, Dreiecke. Auf jede Fassade geht ein Raster von Strahlen,
 * dazu einer durch jede Öffnung und jede Kante, die eine Ansicht zeichnet; was er zuerst trifft, muss sein, was die Ansicht dort zeigt.
 * Von oben dasselbe gegen Geschosse und Dachmodell. Wie das Modell entsteht (gltf.ts, bauteile.ts), wird hier nicht gefragt.
 *
 *   Fenster, Glas im Giebel, in Lukarne und Dachfläche: Glas · Haustür: Tür, darüber das Vordach · Loggia: offen bis hinter die Fassade,
 *   mit Glas und Geländer · Tür durch die Fuge zu einem Flügel: offen durch beide Mauern, höchstens ihr Blatt · Lukarne: Giebel und Wangen geschlossen · Balkon: Platte und Handlauf auf ihrer Höhe · sonst Wand bis unter das Gelände, oben der Dachrand · Dach
 *   geschlossen, auf der Höhe des Dachs, First wie gezeichnet · Gelände vor keiner Öffnung höher als in der Ansicht · jede Fläche schaut nach
 *   aussen · Stützmauern, wo der Lageplan sie zeichnet, mit ihrer Höhe
 *
 * Je Widerspruch ein Satz; leer heisst: das Modell darf heruntergeladen werden (ModellKnopf.tsx). Dieselbe Messung ist die Regel «modell»
 * der Freigabe (freigabe.ts).
 */
import { enthaelt, type Punkt } from './geometrie';
import { achsen } from './projekt';
import { fugenTueren, wirtVon } from './projekt/gast';
import { mauernVon } from './projekt/stuetzmauer';
import { bodenBei, fassadeLage, profilBei, type Ansicht, type AnsichtRechteck } from './projekt/ansicht';
import { DACH_AUFBAU } from './anbau-raeume';
import { messstand } from './bildpruefung';
import type { Ort } from './projekt/ort';
import type { Bauprojekt, Haus, Seite } from './projekt/typen';

export interface Dreieck { p: [number, number, number][]; stoff: string; art: string; haus: number | null }
/** Liest ein .glb: jedes Dreieck mit Stoff und den Angaben seines Knotens. Wirft, wo Kopf, Puffer und Zugriffe nicht zusammenpassen. */
export function glbLesen(b: ArrayBuffer): Dreieck[] {
  const dv = new DataView(b);
  if (dv.getUint32(0, true) !== 0x46546c67 || dv.getUint32(4, true) !== 2 || dv.getUint32(8, true) !== b.byteLength) throw new Error('kein glTF 2.0');
  const n = dv.getUint32(12, true), json = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 20, n))), bin = 28 + n, aus: Dreieck[] = [];
  const lies = (i: number): Float32Array | Uint32Array => { const a = json.accessors[i], v = json.bufferViews[a.bufferView], von = bin + (v.byteOffset ?? 0) + (a.byteOffset ?? 0), zahl = a.count * (a.type === 'VEC3' ? 3 : 1); return a.componentType === 5126 ? new Float32Array(b, von, zahl) : new Uint32Array(b, von, zahl); };
  for (const k of json.nodes) for (const t of json.meshes[k.mesh].primitives) {
    const pos = lies(t.attributes.POSITION), idx = lies(t.indices), stoff = json.materials[t.material].name as string, e = k.extras ?? {}, P = (i: number): [number, number, number] => [pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]];
    for (let i = 0; i < idx.length; i += 3) aus.push({ p: [P(idx[i]), P(idx[i + 1]), P(idx[i + 2])], stoff, art: e.art ?? '', haus: typeof e.haus === 'number' ? e.haus : null });
  }
  return aus;
}

interface Treffer { t: number; stoff: string; art: string; /** Schaut die Fläche zum Strahl? */ vorn: boolean }
/** Strahlen in eine feste Richtung: die Dreiecke in Zellen von einem halben Meter über (u, v); getroffen wird, was am nächsten (`t` gross) liegt, zuerst. */
class Blickrichtung {
  private zellen = new Map<number, number[]>();
  /** Je Dreieck seine drei Ecken (u, v, t) hintereinander und sein Mass: je Haus und Seite sind es Zehntausende, einzeln angelegt kosteten sie mehr als die Strahlen. */
  private ecken: Float64Array;
  private von: Dreieck[] = [];
  constructor(dreiecke: Dreieck[], bild: (p: [number, number, number]) => [number, number, number], private vz: 1 | -1, private z = 0.5) {
    const e = this.ecken = new Float64Array(10 * dreiecke.length);
    for (const x of dreiecke) {
      const p = bild(x.p[0]), r = bild(x.p[1]), s = bild(x.p[2]), mass = (r[0] - p[0]) * (s[1] - p[1]) - (s[0] - p[0]) * (r[1] - p[1]);
      if (Math.abs(mass) < 1e-9) continue;
      const i = this.von.push(x) - 1, o = 10 * i, a1 = Math.floor(Math.max(p[0], r[0], s[0]) / z), b0 = Math.floor(Math.min(p[1], r[1], s[1]) / z), b1 = Math.floor(Math.max(p[1], r[1], s[1]) / z);
      e[o] = p[0]; e[o + 1] = p[1]; e[o + 2] = p[2]; e[o + 3] = r[0]; e[o + 4] = r[1]; e[o + 5] = r[2]; e[o + 6] = s[0]; e[o + 7] = s[1]; e[o + 8] = s[2]; e[o + 9] = mass;
      for (let a = Math.floor(Math.min(p[0], r[0], s[0]) / z); a <= a1; a++) for (let b = b0; b <= b1; b++) { const k = this.zelle(a, b), l = this.zellen.get(k); if (l) l.push(i); else this.zellen.set(k, [i]); }
    }
  }
  private zelle(a: number, b: number) { return a * 1e6 + b; }
  an(u: number, v: number): Treffer[] {
    const aus: Treffer[] = [], e = this.ecken, liste = this.zellen.get(this.zelle(Math.floor(u / this.z), Math.floor(v / this.z)));
    if (liste) for (const i of liste) {
      const o = 10 * i, ax = e[o], ay = e[o + 1], bx = e[o + 3], by = e[o + 4], cx = e[o + 6], cy = e[o + 7], m = e[o + 9];
      const w0 = ((cx - bx) * (v - by) - (cy - by) * (u - bx)) / m;
      if (w0 < -1e-9) continue;
      const w1 = ((ax - cx) * (v - cy) - (ay - cy) * (u - cx)) / m;
      if (w1 < -1e-9) continue;
      const w2 = ((bx - ax) * (v - ay) - (by - ay) * (u - ax)) / m;
      if (w2 < -1e-9) continue;
      aus.push({ t: w0 * e[o + 2] + w1 * e[o + 5] + w2 * e[o + 8], stoff: this.von[i].stoff, art: this.von[i].art, vorn: m * this.vz > 0 });
    }
    return aus.length > 1 ? aus.sort((a, b) => b.t - a.t) : aus;
  }
}

/** So hoch ist eine Tür durch die Fuge mindestens offen, Meter: unter dem Sturz der Innentüren (2.10 m, hier nochmals). */
const FUGENTUER = 2.05;
const SEITEN: Seite[] = ['vorn', 'hinten', 'anfang', 'ende'], z2 = (n: number) => n.toFixed(2);
const GELAENDER = 'Geländer', NAH = 0.05, DAVOR = ['balkon', 'sitzplatz', 'vordach', 'aussentreppe'];
/** Ein Punkt in einem Vieleck (u, z), mindestens `rand` von jeder Kante entfernt. */
function tiefIn(r: Punkt[], q: Punkt, rand = 0): boolean {
  let d = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [a, b] = [r[i], r[j]];
    if ((a[1] > q[1]) !== (b[1] > q[1]) && q[0] < ((b[0] - a[0]) * (q[1] - a[1])) / (b[1] - a[1]) + a[0]) d = !d;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, s = Math.max(0, Math.min(1, ((q[0] - a[0]) * (b[0] - a[0]) + (q[1] - a[1]) * (b[1] - a[1])) / l ** 2));
    if (rand && Math.hypot(a[0] + (b[0] - a[0]) * s - q[0], a[1] + (b[1] - a[1]) * s - q[1]) < rand) return false;
  }
  return d;
}

/** Alle Widersprüche zwischen einem .glb und den Zeichnungen seines Projekts. `gel`: das Gelände der Variante. */
export function modellWidersprueche(datei: ArrayBuffer, p: Bauprojekt, gel: Ort['gelaende'] | null, m = messstand(p, gel)): string[] {
  let alle: Dreieck[];
  try { alle = glbLesen(datei); } catch (x) { return [`die Datei lässt sich nicht lesen: ${x instanceof Error ? x.message : String(x)}`]; }
  const aus = new Map<string, number>(), nein = (s: string) => aus.set(s, (aus.get(s) ?? 0) + 1), mitte = p.haeuser[0].koerper.mitte, k0 = p.haeuser[0].koerper.kote;
  const BODEN = ['gelaende', 'weg', 'zufahrt', 'parkfeld', 'stufen'], grund = new Blickrichtung(alle.filter(d => BODEN.includes(d.art)), q => [q[0], -q[2], q[1]], 1);
  if (alle.some(d => d.p.some(q => !q.every(Number.isFinite)))) nein('das Modell enthält Punkte ohne Ort');
  /** Je Haus und Stirn: was ein Strahl durch die Fassade dieses Hauses trifft, entlang der Ansicht und über seinem Erdgeschossboden. */
  const durch = new Map<string, (welt: Punkt, z: number) => Treffer[]>();
  p.haeuser.forEach((h, hi) => {
    const eigene = alle.filter(d => d.haus === hi), dz = h.koerper.kote != null && k0 != null ? h.koerper.kote - k0 : 0;
    if (!eigene.length) { nein(`${h.name} fehlt im Modell`); return; }
    const eg = h.grundrisse.find(g => g.geschoss.name === 'Erdgeschoss')?.geschoss.von ?? 0, dach = m.dach.teile.filter(t => t.haus === hi), schraeg = dach.some(t => t.art === 'ziegel');
    for (const s of SEITEN) {
      const a = m.ansicht(h, s), l = fassadeLage(h, s), o = [l.o[0] - mitte[0], l.o[1] - mitte[1]], wo = `${h.name}, Ansicht ${a.richtung}`;
      const strahl = new Blickrichtung(eigene, ([x, y, z]) => [(x - o[0]) * l.d[0] + (-z - o[1]) * l.d[1], y - dz, (x - o[0]) * l.n[0] + (-z - o[1]) * l.n[1]], 1);
      durch.set(`${hi}${s}`, (q, z) => strahl.an((q[0] - l.o[0]) * l.d[0] + (q[1] - l.o[1]) * l.d[1], z));
      const fuge = fugenTueren(h, s).map(t => { const m = (t.wand[0] + t.wand[1]) / 2, us = [t.bei - 0.45, t.bei + 0.45].map(y => achsen(h.koerper).inLandesnetz(s === 'anfang' || s === 'ende' ? [m, y] : [y, m])).map(q => (q[0] - l.o[0]) * l.d[0] + (q[1] - l.o[1]) * l.d[1]), z = t.g.geschoss.von - eg + ((t as { hoehe?: number }).hoehe ?? 0); return { u0: Math.min(...us), u1: Math.max(...us), z0: z, z1: z + FUGENTUER + 0.05 }; });
      // `d` läuft in der Ansicht nach rechts, `n` zum Betrachter, z nach oben: ein Rechtssystem (d × z = −n im Modell mit z = −Nord).
      const treffer = (u: number, z: number) => strahl.an(u, z), 
        // Die Fassade ohne das, was vor ihr steht.
        dichte = (u: number, z: number) => treffer(u, z).filter(q => q.stoff !== GELAENDER && q.t < 0.02 && !DAVOR.includes(q.art));
      const dachVor = (art: string, quer = false) => dach.filter(t => t.art === art && !!t.quer === quer && t.normale[0] * l.n[0] + t.normale[1] * l.n[1] > 0.9).map(t => t.punkte.map((q): Punkt => [(q[0] - l.o[0]) * l.d[0] + (q[1] - l.o[1]) * l.d[1], q[2] - m.versatz[hi] - eg]));
      const rect = (r: AnsichtRechteck): Punkt[] => [[r.u0, r.z0], [r.u1, r.z0], [r.u1, r.z1], [r.u0, r.z1]];
      const oeffnung: { wort: string; r: Punkt[]; soll: 'Glas' | 'Tür' | 'offen' }[] = [
        ...a.eingaenge.map(e => ({ wort: 'die Haustür', r: rect(e), soll: 'Tür' as const })), ...[...a.fenster, ...(a.kellerfenster ?? [])].map(f => ({ wort: 'ein Fenster', r: rect(f), soll: 'Glas' as const })),
        ...a.loggien.map(x => ({ wort: 'eine Loggia', r: rect(x), soll: 'offen' as const })), ...dachVor('giebelFenster').map(r => ({ wort: 'ein Fenster im Giebel', r, soll: 'Glas' as const })), ...dachVor('giebelLoggia').map(r => ({ wort: 'eine Loggia im Giebel', r, soll: 'offen' as const })),
        ...dachVor('lukarneFenster', true).map(r => ({ wort: 'ein Fenster im Quergiebel', r, soll: 'Glas' as const })),
      ];
      // Vor den Fenstern eines zurückversetzten Attikas steht der Dachrand des Geschosses darunter.
      const raender = schraeg ? [] : (a.dachraender ?? []), hinten = (z: number) => a.geschosse.some(g => g.z0 - 0.02 < z && g.z1 > z && h.grundrisse.some(x => x.kurz === g.name && x.geschoss.art === 'attika'));
      const pruefe = (u: number, z: number, x: (typeof oeffnung)[number]) => {
        const erster = dichte(u, z)[0], was = `${x.wort} bei ${z2(u)} m auf ${z2(z)}`;
        if (x.soll === 'offen' ? erster && erster.t > -0.5 : erster?.stoff !== x.soll) nein(`${wo}: im Modell fehlt ${x.wort}${x.soll === 'offen' ? ' (zugemauert)' : ''}|${was}: ${erster?.stoff ?? 'nichts'}`);
      };
      for (const x of oeffnung) {
        const us = x.r.map(q => q[0]), zs = x.r.map(q => q[1]), [u0, u1, z0, z1] = [Math.min(...us), Math.max(...us), Math.min(...zs), Math.max(...zs)];
        if (u1 - u0 < 0.15 || z1 - z0 < 0.15) continue;
        // Mitte und vier Ecken, knapp innerhalb.
        for (const [fu, fz] of [[0.5, 0.5], [0, 0], [1, 0], [0, 1], [1, 1]]) { const q: Punkt = [u0 + NAH + (u1 - u0 - 2 * NAH) * fu, z0 + NAH + (z1 - z0 - 2 * NAH) * fz]; if (tiefIn(x.r, q) && !raender.some(r => tiefIn(rect(r), q) || Math.abs(r.z1 - q[1]) < 0.06 && r.u0 - NAH < q[0] && r.u1 + NAH > q[0])) pruefe(q[0], q[1], x); }
      }
      const handlauf = (u: number, z: number, was: string, vor = -Infinity) => { if (!treffer(u, z - 0.025).some(q => q.stoff === GELAENDER && q.t > vor)) nein(`${wo}: im Modell fehlt das Geländer ${was}`); else if (treffer(u, z + 0.03).some(q => q.stoff === GELAENDER && q.t > vor && q.t < vor + 3)) nein(`${wo}: das Geländer ${was} steht im Modell zu hoch`); };
      for (const f of a.fenster) if (f.mitGelaender) handlauf((f.u0 + f.u1) / 2, f.z0 + 1, 'vor einem Fenster', hinten(f.z0) ? -6 : -0.6);
      for (const r of dachVor('lukarneFenster', true)) handlauf((Math.min(...r.map(q => q[0])) + Math.max(...r.map(q => q[0]))) / 2, Math.min(...r.map(q => q[1])) + 1, 'im Quergiebel', -0.6);
      for (const x of a.loggien) { handlauf((x.u0 + x.u1) / 2, x.gelaender, 'einer Loggia', -0.6); if (x.glas && !dichte((x.glas.u0 + x.glas.u1) / 2, (x.glas.z0 + x.glas.z1) / 2).slice(0, 1).some(q => q.stoff === 'Glas')) nein(`${wo}: hinter einer Loggia fehlt im Modell das Glas`); }
      for (const t of dach) if (t.art === 'giebelLoggia' && t.normale[0] * l.n[0] + t.normale[1] * l.n[1] > 0.9) {
        const lage = (q: readonly number[]): Punkt => [(q[0] - l.o[0]) * l.d[0] + (q[1] - l.o[1]) * l.d[1], q[2] - m.versatz[hi] - eg], us = t.punkte.map(q => lage(q)[0]), g = t.glas?.map(lage);
        handlauf((Math.min(...us) + Math.max(...us)) / 2, Math.min(...t.punkte.map(q => lage(q)[1])) + 1, 'einer Loggia im Giebel', -0.6);
        if (!g || dichte((g[0][0] + g[1][0]) / 2, (g[0][1] + g[2][1]) / 2)[0]?.stoff !== 'Glas') nein(`${wo}: hinter einer Loggia im Giebel fehlt im Modell das Glas`);
      }
      for (const b of a.balkone ?? []) if (!b.profil) {
        const u = (b.u0 + b.u1) / 2, platte = (z: number) => treffer(u, z).some(q => q.art === 'balkon' && q.t > 0.3);
        if (!platte((b.z0 + b.z1) / 2)) nein(`${wo}: im Modell fehlt ein Balkon`); else if (!platte(b.z1 - 0.03) || platte(b.z1 + 0.03) || !platte(b.z0 + 0.03) || platte(b.z0 - 0.03)) nein(`${wo}: ein Balkon liegt im Modell nicht auf ${z2(b.z1)}`);
        handlauf(u, b.gelaender, 'eines Balkons', 0.3);
      }
      for (const t of a.gelaender ?? []) handlauf((t.u0 + t.u1) / 2, t.z1, 'einer Dachterrasse');
      for (const e of a.eingaenge) { const v = e.vordach; if (!treffer((v.u0 + v.u1) / 2, (v.z0 + v.z1) / 2).some(q => q.art === 'vordach' && q.t > 1)) nein(`${wo}: im Modell fehlt das Vordach über der Haustür`); }
      for (const x of a.sitzplaetze ?? []) { const u = (x.u0 + x.u1) / 2; if (!treffer(u, x.z1 - 0.03).some(q => q.art === 'sitzplatz') || treffer(u, x.z1 + 0.03).some(q => q.art === 'sitzplatz')) nein(`${wo}: ein Sitzplatz liegt im Modell nicht auf ${z2(x.z1)}`); }

      // ---- Das Raster: jede Stelle der Fassade, die keine Öffnung ist, ist Wand oder Dachrand.
      const giebel = [...dachVor('giebel'), ...dachVor('knie'), ...dachVor('lukarneWand', true)], waende = [...a.geschosse.filter(g => !schraeg || g.z0 < Math.max(...a.geschosse.map(x => x.z1)) - 0.01).map(rect), ...giebel], hoch = Math.max(...waende.flat().map(q => q[1]), ...raender.map(r => r.z1)), traufe = schraeg ? a.dach - 0.3 : Infinity,
        // An der Traufe steht das Dach vor der Wand, von seiner Unterseite (um DACH_AUFBAU tiefer) bis zum Ziegel: dort sieht man nicht die Fassade.
        amDach = (z: number) => z > traufe - DACH_AUFBAU - NAH && z < traufe + 0.35;
      const dachBei = (u: number) => (m.dach.hoehe([l.o[0] + u * l.d[0] - 0.05 * l.n[0], l.o[1] + u * l.d[1] - 0.05 * l.n[1]], hi) ?? -Infinity) - m.versatz[hi] - eg;
      const kaesten = oeffnung.map(x => { const us = x.r.map(q => q[0]), zs = x.r.map(q => q[1]); return { x, u0: Math.min(...us) - NAH, u1: Math.max(...us) + NAH, z0: Math.min(...zs) - NAH, z1: Math.max(...zs) + NAH }; });
      for (let u = 0.23; u < a.breite; u += 0.5) for (let z = a.unten + 0.17; z < hoch; z += 0.41) {
        // Die Tür durch die Fuge hat ihre eigene Messung (unten, durch beide Mauern).
        if (fuge.some(t => u > t.u0 - NAH && u < t.u1 + NAH && z > t.z0 - NAH && z < t.z1 + NAH)) continue;
        const q: Punkt = [u, z], oeffnung = kaesten.filter(k => u > k.u0 && u < k.u1 && z > k.z0 && z < k.z1).map(k => k.x);
        if (oeffnung.some(x => tiefIn(x.r, q))) { const x = oeffnung.find(y => tiefIn(y.r, q, NAH)); if (x && !raender.some(r => tiefIn(rect(r), [u, z]) || tiefIn(rect(r), [u, z - NAH])) && !(x.wort === 'ein Fenster' && a.gelaender?.length)) pruefe(u, z, x); continue; }
        if (oeffnung.some(x => tiefIn(x.r, [u - NAH, z]) || tiefIn(x.r, [u + NAH, z]) || tiefIn(x.r, [u, z - NAH]) || tiefIn(x.r, [u, z + NAH])) || a.gelaender?.some(g => tiefIn(rect(g), q)) || a.fenster.some(f => f.u0 - NAH < u && f.u1 + NAH > u && a.gelaender?.some(g => g.z1 > z && g.z0 - 0.35 < z && f.z0 >= g.z1 - 0.01))) continue;
        const rand = raender.find(r => tiefIn(rect(r), q, NAH)), wand = waende.some(r => tiefIn(r, q, NAH));
        // Ein Strahl genau auf der Fuge zweier Bauteile fällt hindurch: dann gilt der einen Zentimeter daneben.
        const erster = dichte(u, z)[0], e = erster?.vorn && ['Fassade', 'Sockel und Keller', 'Blech', 'Ziegel'].includes(erster.stoff) ? erster : dichte(u + 0.011, z + 0.013)[0];
        if (rand) { if (e?.art !== 'dachrand') nein(`${wo}: im Modell fehlt der Dachrand|bei ${z2(u)} m auf ${z2(z)}: ${e?.art ?? 'nichts'}`); }
        // Unter der Dachfläche liegt das Dach selbst über der Wand: am Giebel schaut man dort auf seinen Rand.
        else if (wand && !amDach(z) && !(schraeg && e?.stoff === 'Ziegel' && dachBei(u) - z < DACH_AUFBAU + 0.1)) { if (!e || !['Fassade', 'Sockel und Keller', 'Blech'].includes(e.stoff)) nein(`${wo}: im Modell ist in der Fassade ein Loch|bei ${z2(u)} m auf ${z2(z)}: ${e?.stoff ?? 'nichts'}`); else if (!e.vorn) nein(`${wo}: im Modell schauen Wände nach innen`); }
      }
      // ---- Der Fuss der Wand steckt im Gelände (auf der Fuge zweier Mauerstücke gilt der Strahl daneben), und das Gelände liegt vor keiner Öffnung höher als gezeichnet.
      if (gel) {
        for (let u = 0.3; u < a.breite; u += 1) { const b = bodenBei(a, u); if (b < a.dach && ![0, 0.011].some(d => dichte(u + d, b - 0.05).length)) nein(`${wo}: das Haus steht im Modell nicht im Gelände|bei ${z2(u)} m`); }
        for (const x of [...a.eingaenge, ...a.fenster, ...(a.kellerfenster ?? []), ...a.loggien]) for (const u of [x.u0 + 0.1, (x.u0 + x.u1) / 2, x.u1 - 0.1]) {
          const P: Punkt = [o[0] + u * l.d[0] + 0.06 * l.n[0], o[1] + u * l.d[1] + 0.06 * l.n[1]], z = grund.an(P[0], P[1])[0], soll = Math.max(bodenBei(a, u), a.profil ? profilBei(a, u) : -Infinity);
          if (z && z.t - dz > Math.max(x.z0, soll) + 0.15) nein(`${wo}: im Modell liegt das Gelände vor einer Öffnung ${z2(z.t - dz - x.z0)} m zu hoch`);
        }
      }
    }

    // ---- Von oben: überall Dach, auf seiner Höhe.
    // Über einem Haus im Winkel liegt bis zur Kehle das Dach des anderen Flügels.
    const oben = new Blickrichtung(schraeg ? alle.filter(d => d.haus != null) : eigene, q => [q[0], -q[2], q[1]], 1), { inLandesnetz } = achsen(h.koerper), eben = (q: Punkt) => Math.max(...h.grundrisse.filter(g => g.aussen.length && enthaelt(g.aussen, q)).map(g => g.geschoss.bis - eg));
    const lok = (q: Punkt): Punkt => [q[0] - mitte[0], q[1] - mitte[1]], imPlan = (q: Punkt) => m.dach.teile.filter(t => t.art !== 'ziegel' && t.art !== 'giebel' && t.art !== 'knie' && t.normale[2] > 0.05).some(t => { const r = t.punkte.map((x): Punkt => [x[0], x[1]]); return [[0, 0], [0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]].some(d => tiefIn(r, [q[0] + d[0], q[1] + d[1]])); });
    for (let x = 0.55; x < h.koerper.laenge; x += 0.9) for (let y = 0.55; y < h.koerper.tiefe; y += 0.9) {
      const welt = inLandesnetz([x, y]), lot = (q: Punkt) => oben.an(...lok(q)).filter(r => r.stoff !== GELAENDER)[0], wo = `|bei ${z2(x)}, ${z2(y)}`;
      if (schraeg) {
        const soll = m.dach.ueber(welt, hi);
        if (soll == null || imPlan(welt)) continue;
        // Genau auf der Kante eines Dachfensters fällt der Strahl zwischen Ziegel und Glas hindurch: dann gilt der einen Zentimeter daneben.
        const erster = lot(welt), t = erster?.stoff === 'Ziegel' ? erster : lot(inLandesnetz([x + 0.011, y + 0.013]));
        if (!t || t.stoff !== 'Ziegel') nein(`${h.name}: das Dach ist im Modell offen${wo}: ${t?.stoff ?? 'nichts'}`); else if (Math.abs(t.t - dz - (soll - m.versatz[hi] - eg)) > NAH) nein(`${h.name}: das Dach liegt im Modell nicht auf seiner Höhe${wo}`);
        continue;
      }
      const soll = eben([x, y]), t = lot(welt);
      if (!Number.isFinite(soll) || [[0.25, 0], [-0.25, 0], [0, 0.25], [0, -0.25]].some(d => eben([x + d[0], y + d[1]]) !== soll)) continue;
      if (!t || Math.abs(t.t - dz - soll) > NAH || !(t.stoff === 'Flachdach' || t.stoff === 'Boden')) nein(`${h.name}: das Dach ist im Modell offen${wo}: ${t ? `${t.stoff} auf ${z2(t.t - dz)}` : 'nichts'}, verlangt ${z2(soll)}`);
    }
    if (schraeg) {
      const hoechst = (d: number[]) => d.reduce((a, b) => Math.max(a, b), -Infinity), soll = hoechst(dach.filter(t => t.art === 'ziegel').flatMap(t => t.punkte.map(q => q[2]))) - m.versatz[hi] - eg, ist = hoechst(eigene.filter(d => d.stoff === 'Ziegel').flatMap(d => d.p.map(q => q[1]))) - dz;
      if (Math.abs(soll - ist) > NAH) nein(`${h.name}: der First liegt im Modell auf ${z2(ist)}, in den Ansichten auf ${z2(soll)}`);
      // Glas in Lukarne und Dachfläche: ein Strahl entlang der Normalen durch seine Mitte; ein Dacheinschnitt ist offen bis auf seinen Boden.
      for (const t of dach) if (t.art === 'lukarneFenster' || t.art === 'dachFenster' || t.art === 'einschnitt') {
        const c = [0, 1, 2].map(j => t.punkte.reduce((s, q) => s + q[j], 0) / t.punkte.length), M: [number, number, number] = [c[0] - mitte[0], c[2] - m.versatz[hi] - eg + dz, -(c[1] - mitte[1])];
        if (t.art === 'einschnitt') { const q = oben.an(M[0], -M[2]).filter(x => x.stoff !== GELAENDER)[0]; if (!q || q.t > M[1] - 0.2) nein(`${h.name}: im Modell fehlt ein Dacheinschnitt`); continue; }
        const N: [number, number, number] = [t.normale[0], t.normale[2], -t.normale[1]], q = entlang(eigene.filter(d => d.stoff !== GELAENDER), M, N)?.d;
        if (q?.stoff !== 'Glas') nein(`${h.name}: im Modell fehlt ${t.art === 'dachFenster' ? 'ein Dachfenster' : 'das Fenster einer Lukarne'}`);
      }
      // Stirn mit Giebel und Wangen jeder Lukarne: überall Blech in ihrer Ebene (siebte Abnahme: über dem Fenster sah man 1.8 bis 2.7 m ins Haus,
      // gemessen war nur die Mitte des Glases). Gefragt wird knapp innerhalb jeder Ecke und auf halbem Weg zur Mitte, ohne das Glas.
      const fest = eigene.filter(d => d.stoff !== GELAENDER);
      for (const t of dach) if (t.art === 'lukarneWand') {
        const q = t.punkte, c = [0, 1, 2].map(j => q.reduce((s, x) => s + x[j], 0) / q.length), N: [number, number, number] = [t.normale[0], t.normale[2], -t.normale[1]], glaeser = dach.filter(x => x.art === 'lukarneFenster').map(x => x.punkte);
        // In der Ebene der Wand: entlang und Höhe.
        const eben = (x: readonly number[]): Punkt => [x[0] * -t.normale[1] + x[1] * t.normale[0], x[2]], amGlas = (x: number[]) => glaeser.some(g => Math.abs((g[0][0] - x[0]) * t.normale[0] + (g[0][1] - x[1]) * t.normale[1]) < 0.1 && ((r: Punkt[]) => tiefIn(r, eben(x)) || [[NAH, 0], [-NAH, 0], [0, NAH], [0, -NAH]].some(d => tiefIn(r, [eben(x)[0] + d[0], eben(x)[1] + d[1]])))(g.map(eben)));
        // Die Kanten, an denen sie unter Dach und Dachblech steckt, liegen bis 20 cm tiefer als ihre Oberkante.
        for (const x of [c, ...q.flatMap(e => [0.35, 0.6].map(f => e.map((w, j) => w + (c[j] - w) * f)))]) {
          if (amGlas(x)) continue;
          const o = entlang(fest, [x[0] - mitte[0], x[2] - m.versatz[hi] - eg + dz, -(x[1] - mitte[1])], N, 0.25);
          if (!o || o.t > 0.25 + 0.1 || o.d.stoff === 'Glas') nein(`${h.name}: im Modell ist eine Lukarne ${q.length > 4 ? 'über dem Fenster' : 'an einer Wange'} offen`);
        }
      }
    }
    if (dach.some(t => t.art === 'kamin') && !eigene.some(d => d.art === 'kamin')) nein(`${h.name}: im Modell fehlt der Kamin`);
  });
  // ---- Jede Tür durch die Fuge ist durch beide Mauern offen: fünf Strahlen durch die Öffnung des Flügels, gegen sein Haus und gegen das
  // Haupthaus. So fällt auch eine Öffnung auf, die in der anderen Mauer daneben liegt.
  for (const [hi, h] of p.haeuser.entries()) {
    const ks = p.haeuser.map(x => x.koerper), w = wirtVon(h.koerper, ks), wi = w ? ks.indexOf(w) : -1;
    if (!w) continue;
    for (const s of ['anfang', 'ende'] as const) for (const t of fugenTueren(h, s)) {
      const wand = t.wand[1] - t.wand[0], eg = h.grundrisse.find(g => g.geschoss.name === 'Erdgeschoss')?.geschoss.von ?? 0, z = t.g.geschoss.von - eg, x = s === 'anfang' ? 0 : h.koerper.laenge, netz = achsen(h.koerper).inLandesnetz;
      const gegen = (['anfang', 'ende', 'vorn', 'hinten'] as const).find(q => { const l = fassadeLage(p.haeuser[wi], q), m = netz([x, t.bei]); return Math.abs((m[0] - l.o[0]) * l.n[0] + (m[1] - l.o[1]) * l.n[1]) < NAH; });
      const dz = (i: number) => (h.koerper.kote != null && p.haeuser[i].koerper.kote != null ? h.koerper.kote - p.haeuser[i].koerper.kote! : 0);
      const zu = (i: number, seite: Seite, blatt: boolean) => [[0.5, 0.5], [0, 0], [1, 0], [0, 1], [1, 1]].some(([a, b]) => (durch.get(`${i}${seite}`)?.(netz([x, t.bei - 0.45 + NAH + (0.9 - 2 * NAH) * a]), dz(i) + z + NAH + (FUGENTUER - 2 * NAH) * b) ?? []).some(q => q.t < 0.02 && q.t > -wand - 0.02 && !(blatt && q.stoff === 'Tür')));
      if (!gegen || zu(wi, gegen, false) || zu(hi, s, true)) nein(`${h.name}: im Modell ist die Wohnungstür zum Treppenhaus zugemauert|${t.g.kurz}`);
    }
  }
  // ---- Stützmauern: über der Mitte jedes Stücks ihre Krone, am höheren Boden.
  if (gel && k0 != null) {
    const mauer = new Blickrichtung(alle.filter(d => d.art === 'stuetzmauer'), q => [q[0], -q[2], q[1]], 1);
    for (const w of mauernVon(p.haeuser[0].koerper)) w.punkte.slice(1).forEach((b, i) => {
      // An einem Knick liegt das nächste Stück darüber: höher als die ganze Mauer ist keines.
      const a = w.punkte[i], da = mauer.an((a.p[0] + b.p[0]) / 2 - mitte[0], (a.p[1] + b.p[1]) / 2 - mitte[1]), hoechst = Math.max(...w.punkte.map(q => q.o)) - k0 + NAH;
      // Eine zweite Mauer darüber (an einer Ecke stossen zwei zusammen) ist kein Fehler: gefragt ist, ob diese hier steht. Neben einem Knick liegt die
      // Krone schief im Gehrungsschnitt: höher als ihr tieferes Ende muss sie sein.
      if (!da.some(t => t.t > Math.min(a.o, b.o) - k0 - NAH && t.t < hoechst)) nein(`im Modell ${da.length ? 'hat eine Stützmauer eine andere Höhe' : 'fehlt eine Stützmauer'} (${z2(w.hoehe)} m)`);
    });
  }
  // ---- Die Rampe: über ihrer Fahrbahn liegt kein Gelände.
  const r = p.garage?.unterirdisch ? p.garage.rampe.ring : null;
  if (r) {
    const c = [0, 1].map(j => r.reduce((s, q) => s + q[j], 0) / r.length - mitte[j]), bau = new Blickrichtung(alle.filter(d => d.haus == null && d.stoff === 'Beton'), q => [q[0], -q[2], q[1]], 1).an(c[0], c[1])[0], g = grund.an(c[0], c[1])[0];
    if (!bau) nein('im Modell fehlt die Rampe der Tiefgarage'); else if (g && g.t > bau.t) nein('im Modell liegt das Gelände über der Rampe');
  }
  // Je Satz die erste Stelle: «Satz|Stelle» wird zu einem Satz mit der Zahl der Stellen.
  const satz = new Map<string, { n: number; wo: string }>();
  for (const [k, n] of aus) { const [s, w = ''] = k.split('|'), da = satz.get(s); if (da) da.n += n; else satz.set(s, { n, wo: w }); }
  return [...satz].map(([s, { n, wo }]) => `${s}${wo ? ` (${wo}${n > 1 ? `; ${n} Stellen` : ''})` : ''}`);
}

/** Was ein Strahl von `vor` Metern vor dem Punkt entlang −n zuerst trifft, und wie weit es ist. */
function entlang(dreiecke: Dreieck[], m: [number, number, number], n: [number, number, number], vor = 0.6): { d: Dreieck; t: number } | null {
  const o = m.map((x, i) => x + vor * n[i]), d = n.map(x => -x), kreuz = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], mal = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], ab = (a: number[], b: number[]) => a.map((x, i) => x - b[i]);
  let best: { d: Dreieck; t: number } | null = null, nah = 2;
  // Zuerst der Kasten: ein Dreieck, das ganz neben den zwei Metern des Strahls liegt, wird nicht gerechnet. Je Haus liegen Zehntausende daneben.
  const e = o.map((x, i) => x + 2 * d[i]), [ax, ay, az] = o.map((x, i) => Math.min(x, e[i]) - 1e-6), [bx, by, bz] = o.map((x, i) => Math.max(x, e[i]) + 1e-6);
  for (const t of dreiecke) {
    const [p, r, s0] = t.p;
    if ((p[0] < ax && r[0] < ax && s0[0] < ax) || (p[0] > bx && r[0] > bx && s0[0] > bx) || (p[1] < ay && r[1] < ay && s0[1] < ay) || (p[1] > by && r[1] > by && s0[1] > by) || (p[2] < az && r[2] < az && s0[2] < az) || (p[2] > bz && r[2] > bz && s0[2] > bz)) continue;
    const e1 = ab(t.p[1], t.p[0]), e2 = ab(t.p[2], t.p[0]), h = kreuz(d, e2), a = mal(e1, h);
    if (Math.abs(a) < 1e-9) continue;
    const s = ab(o, t.p[0]), u = mal(s, h) / a, q = kreuz(s, e1), v = mal(d, q) / a, w = mal(e2, q) / a;
    if (u >= -1e-9 && v >= -1e-9 && u + v <= 1 + 1e-9 && w > 0 && w < nah) { nah = w; best = { d: t, t: w }; }
  }
  return best;
}
