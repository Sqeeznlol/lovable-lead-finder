/**
 * Misst die Zeichnungen eines Projekts gegen Grundriss, Ansicht und Dachmodell, unabhängig davon, wie Schnitt und Axonometrie entstehen
 * (fünfte Abnahme, 25. Dezember: an 15 von 24 freigegebenen Varianten widersprachen sich zwei Zeichnungen desselben Hauses, und die
 * Freigabe merkte nichts, weil sie dieselben Funktionen fragte wie die Zeichnung).
 *
 *   Schnitt      an jedem Fenster, jeder Haustür, Loggia, jedem Balkon, Dacheinschnitt, Dachfenster und jeder Lukarne auf der Schnittlinie wird
 *                2 cm neben jeder Kante gefragt: geschnitten, Luft oder Linie? Was dort stehen muss, sagen Ansicht, Plan und Dachmodell.
 *   Axonometrie  jedes Teil auf einer sichtbaren Dachfläche steht im Bild, an der Stelle, die eine eigene Projektion hier ergibt.
 *   Plan         jedes Fenster, jede Lukarne, jeder Einschnitt und jedes Dachfenster steht im Plan und in der Ansicht am selben Ort.
 *   Dachgeschoss der GEMALTE Plan (`Grundriss.dachplan`): jede Lukarne, jedes Dachfenster und jeder Einschnitt an der Stelle, die das Dach zeigt.
 *   Fundament    zwischen Bodenplatte und Gelände bleibt nirgends mehr als 5 cm Luft: sonst steht dort die Fundamentmauer, in der Liste der
 *                Bauteile rund um das Haus und in jedem Schnitt.
 *   Glas         vor keinem Fenster steht die Mauer eines angebauten Hauses oder eine Balkonstütze, und keine Balkonplatte endet mitten davor.
 *   Garage       wo die Schnittlinie die Rampe quert, ist der Boden offen; in der Axonometrie steht sie als Einschnitt.
 *
 * freigabe.ts fragt das Schnittbild selbst (`bildAusTeilen`), der Test `schnitt-bauteile.test.tsx` das gemalte SVG. Je Widerspruch ein Satz.
 */
import { enthaelt, type Punkt } from './geometrie';
import { achsen } from './projekt';
import { ansicht, ansichtenVon, fassadeLage, type Ansicht } from './projekt/ansicht';
import type { AxoFlaeche, Blick } from './projekt/axonometrie';
import type { Bauteil, Bauteilliste } from './projekt/bauteile';
import { dachmodell, type Dachmodell } from './projekt/dach';
import { gelaendeAmHaus, type Ort } from './projekt/ort';
import { ecken, strichVon, type Schnittbild } from './projekt/schnittbild';
import { gruppenVon, versatzVon } from './projekt/sprache';
import { mauernVon } from './projekt/stuetzmauer';
import type { Bauprojekt, Fenster, Haus, Seite } from './projekt/typen';

export type Farbe = 'dunkel' | 'hell';
/** Ein Schnitt zum Abfragen: Farbe an einem Punkt, und ob eine Linie (Glas, Geländer) näher als `nah` vorbeiläuft. */
export interface Bild { bei: (t: number, z: number) => Farbe; linie: (t: number, z: number, nah?: number) => boolean; /** Ob dort Luft gezeichnet ist, nicht Erdreich; nur aus den Teilen, nicht aus dem SVG. */ luft?: (t: number, z: number) => boolean }
type Gel = Ort['gelaende'] | null;
const SEITEN: Seite[] = ['vorn', 'hinten', 'anfang', 'ende'];
const strecke = (p: Punkt, a: Punkt, b: Punkt) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, s = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l ** 2)); return Math.hypot(a[0] + (b[0] - a[0]) * s - p[0], a[1] + (b[1] - a[1]) * s - p[1]); };

/** Dicke der Bodenplatte und so viel Luft darf unter ihr bleiben, Meter: hier von Hand geschrieben, damit eine geänderte Zahl dort auffällt. */
const PLATTE = 0.3, SPALT = 0.05;
/** Rund um das Haus: wo die Bodenplatte mehr als 5 cm über dem neuen Gelände liegt, steht in der Liste der Bauteile eine Mauer bis hinein (siebte Abnahme: bis 1.78 m Luft in den Schnitten). */
export function fundamentWidersprueche(p: Bauprojekt, gel: Gel, listen: Map<Haus, Pick<Bauteilliste, 'teile'>>): string[] {
  const aus: string[] = [];
  if (gel) for (const h of p.haeuser) {
    const { inLandesnetz } = achsen(h.koerper), g0 = [...h.grundrisse].sort((a, b) => a.geschoss.von - b.geschoss.von)[0], uk = g0.geschoss.von - (h.grundrisse.find(g => g.geschoss.name === 'Erdgeschoss')?.geschoss.von ?? 0) - PLATTE, boden = gelaendeAmHaus(h.koerper, gel);
    const voll = (listen.get(h)?.teile ?? []).filter(t => t.art !== 'raum' && strichVon(t.art) !== 'duenn'), wert = (x: Bauteil['unten'], q: Punkt) => (typeof x === 'number' ? x : x(q));
    let luft = 0;
    for (const v of g0.aussen) v[0].forEach((a, i) => {
      const b = v[0][(i + 1) % v[0].length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), m: Punkt = [(b[1] - a[1]) / (l || 1), -(b[0] - a[0]) / (l || 1)];
      for (let s = 0.12; s < l - 0.1; s += 0.25) {
        const q: Punkt = [a[0] + ((b[0] - a[0]) * s) / l, a[1] + ((b[1] - a[1]) * s) / l], z = boden(inLandesnetz(q));
        if (uk - z <= SPALT) continue;
        // 10 cm im Haus, auf der Seite, die innen liegt.
        const rein = [0.1, -0.1].map((d): Punkt => [q[0] + m[0] * d, q[1] + m[1] * d]).find(r => enthaelt(g0.aussen, r));
        if (rein && !voll.some(t => enthaelt(t.flaeche, rein) && wert(t.unten, rein) < z && wert(t.oben, rein) > uk - 0.01)) luft = Math.max(luft, uk - z);
      }
    });
    if (luft) aus.push(`${h.name}: unter der Bodenplatte liegen bis zum Gelände ${luft.toFixed(2)} m Luft ohne Fundamentmauer`);
  }
  return aus;
}

/** So weit vor einem Fenster (Meter) wird gefragt, was dort steht, und so viel Überdeckung gilt noch als Rundung. */
const VOR_DEM_GLAS = 2.5, DECKT = 0.03;
/**
 * Was vor den Fenstern steht, am fertigen Plan gemessen (Abnahme 1. Januar 2027: an drei Häusern stand Glas 5 bis 10 cm hinter der Mauer des angebauten Teils, an
 * anderen endete der Balkon im Fenster oder stand seine Stütze davor). Liest nur Umrisse, Fenster, Balkone und Stützen, nichts von den Funktionen, die sie setzen.
 */
export function glasWidersprueche(p: Pick<Bauprojekt, 'haeuser'>): string[] {
  const aus: string[] = [], hoch = (h: Haus) => h.koerper.kote ?? 0;
  const pfosten = p.haeuser.flatMap(h => { const { inLandesnetz } = achsen(h.koerper); return h.grundrisse.flatMap(g => (g.plaetze ?? []).flatMap(q => (q.stuetzen ?? []).map(s => ({ q: inLandesnetz([s.x, s.y]), unten: hoch(h) + s.unten, oben: hoch(h) + g.geschoss.von })))); });
  for (const h of p.haeuser) {
    const { inLandesnetz } = achsen(h.koerper), L = h.koerper.laenge, T = h.koerper.tiefe, andere = p.haeuser.filter(o => o !== h);
    for (const g of h.grundrisse) for (const r of [...g.wohnungen.flatMap(w => w.raeume), ...g.kerne.map(k => k.treppenhaus), ...g.frei]) for (const f of r.fenster) {
      if (f.dach || f.seite === 'loggia') continue;
      const i = f.seite === 'vorn' || f.seite === 'hinten' ? 0 : 1, a = Math.min(f.a[i], f.b[i]), b = Math.max(f.a[i], f.b[i]), wo = `${h.name}, ${g.kurz}, ${r.name}`;
      const davor = (x: number, d: number) => inLandesnetz(f.seite === 'vorn' ? [x, T + d] : f.seite === 'hinten' ? [x, -d] : f.seite === 'ende' ? [L + d, x] : [-d, x]), mitte = hoch(h) + (g.geschoss.von + g.geschoss.bis) / 2;
      const nachbarn = andere.flatMap(o => o.koerper.geschosse.filter(y => hoch(o) + y.von < mitte && hoch(o) + y.bis > mitte).map(y => ({ o, ring: [[y.umriss]] })));
      for (const { o, ring } of nachbarn) { let n = 0; for (let x = a; x <= b; x += 0.01) if (enthaelt(ring, davor(x, 0.25))) n++; if ((n - 1) * 0.01 > DECKT) aus.push(`${wo}: ${((n - 1) * 0.01).toFixed(2)} m des Fensters liegen hinter der Mauer von ${o.name}`); }
      for (const q of g.plaetze ?? []) if (q.art === 'balkon' && q.seite === f.seite) for (const e of i ? [q.rechteck.y0, q.rechteck.y1] : [q.rechteck.x0, q.rechteck.x1]) if (e > a + DECKT && e < b - DECKT) aus.push(`${wo}: die Balkonplatte endet mitten im Fenster`);
      const [p0, p1, q0] = [davor(a, 0), davor(b, 0), davor(a, 1)], l = b - a, u = [(p1[0] - p0[0]) / l, (p1[1] - p0[1]) / l], n = [q0[0] - p0[0], q0[1] - p0[1]];
      if (pfosten.some(s => { const d = [s.q[0] - p0[0], s.q[1] - p0[1]], x = d[0] * u[0] + d[1] * u[1], v = d[0] * n[0] + d[1] * n[1]; return x > DECKT && x < l - DECKT && v > 0 && v < VOR_DEM_GLAS && s.unten < mitte && s.oben > mitte; })) aus.push(`${wo}: eine Balkonstütze steht vor dem Fenster`);
    }
  }
  return aus;
}

/** Das Schnittbild, wie es gemalt wird: Räume weiss, darauf Belag, Ausbau und Geschnittenes, Glas und Geländer als Linien in der Mitte ihres Stücks. */
export function bildAusTeilen(b: Pick<Schnittbild, 'teile'>): Bild {
  const drin = (q: Punkt[], t: number, z: number) => { const f = (t - q[0][0]) / (q[1][0] - q[0][0] || 1); return t >= q[0][0] && t <= q[1][0] && z >= q[0][1] + (q[1][1] - q[0][1]) * f && z <= q[3][1] + (q[2][1] - q[3][1]) * f; };
  const voll = b.teile.filter(t => { const s = strichVon(t.art); return s !== 'raum' && s !== 'duenn'; }).map(ecken), raum = b.teile.filter(t => t.art === 'raum').map(ecken);
  const striche = b.teile.filter(t => strichVon(t.art) === 'duenn').map((t): [Punkt, Punkt] => { const m = (t.t0 + t.t1) / 2; return t.t1 - t.t0 < 0.12 ? [[m, (t.u0 + t.u1) / 2], [m, (t.o0 + t.o1) / 2]] : [[t.t0, (t.u0 + t.o0) / 2], [t.t1, (t.u1 + t.o1) / 2]]; });
  const bei = (t: number, z: number): Farbe => (voll.some(q => drin(q, t, z)) ? 'dunkel' : 'hell');
  return { bei, linie: (t, z, nah = 0.03) => striche.some(([p, q]) => strecke([t, z], p, q) <= nah), luft: (t, z) => bei(t, z) === 'hell' && raum.some(q => drin(q, t, z)) };
}

/** Was mehrere Prüfungen eines Projekts brauchen, einmal gerechnet. */
export interface Messstand { p: Bauprojekt; gel: Gel; wand: number; versatz: number[]; dach: Dachmodell; ansicht: (h: Haus, s: Seite) => Ansicht }
export function messstand(p: Bauprojekt, gel: Gel): Messstand {
  const wand = p.wand ?? 0.4, versatz = versatzVon(p.haeuser), da = new Map<string, Ansicht>();
  return { p, gel, wand, versatz, dach: dachmodell(p, wand, versatz), ansicht: (h, s) => { const k = `${p.haeuser.indexOf(h)} ${s}`, a = da.get(k) ?? ansicht(h, s, h.grundrisse[0].band.x0, gel); da.set(k, a); return a; } };
}

/** Alle Widersprüche eines Schnitts bei x = X mit Ansicht, Grundriss und Dach dieses Hauses. `T(y)`: wo y im Bild steht. */
export function schnittWidersprueche(m0: Messstand, hs: Haus, X: number, bild: Bild, T: (y: number) => number): string[] {
  const aus: string[] = [], nein = (s: string) => aus.push(s), D = hs.koerper.tiefe, L = hs.koerper.laenge, wand = hs.grundrisse[0].band.x0, { gel } = m0;
  const hell = (y: number, z: number) => bild.bei(T(y), z) === 'hell', dunkel = (y: number, z: number) => bild.bei(T(y), z) === 'dunkel', linie = (y: number, z: number, nah?: number) => bild.linie(T(y), z, nah), e = 0.02 + 0.008;
  const eg = hs.grundrisse.find(g => g.geschoss.name === 'Erdgeschoss')?.geschoss.von ?? 0, folge = [...hs.grundrisse].sort((a, b) => a.geschoss.von - b.geschoss.von), z2 = (n: number) => n.toFixed(2);
  for (const s of ['vorn', 'hinten'] as Seite[]) {
    const a = m0.ansicht(hs, s), u = s === 'vorn' ? X : L - X, vz = s === 'vorn' ? 1 : -1, drin = (q: { u0: number; u1: number }) => u > q.u0 + 0.03 && u < q.u1 - 0.03, geschossBei = (z: number) => folge.find(g => z >= g.geschoss.von - eg - 0.01 && z < g.geschoss.bis - eg - 0.01);
    /** Aussenkante der Fassade dieses Geschosses. */
    const kante = (z: number) => { const g = geschossBei(z)!, auf = g.aufbauten?.some(q => q.x0 < X && q.x1 > X); return s === 'vorn' ? g.band.y1 + wand : auf ? 0 : g.band.y0 - wand; };
    const oeffnung = (was: string, z0: number, z1: number, boden: number, k: number) => {
      const m = k - vz * wand / 2, seiten = [m - 0.12, m + 0.12];
      if (!seiten.every(y => hell(y, z0 + e) && hell(y, z1 - e))) nein(`${was} ${s} auf ${z2(z0)} bis ${z2(z1)} ist zugemauert`);
      else if (!dunkel(m, z1 + e)) nein(`${was} ${s}: der Sturz liegt nicht auf ${z2(z1)}`);
      else if (z0 > boden + 0.05 ? !dunkel(m, z0 - e) : !dunkel(m, boden - e)) nein(`${was} ${s}: die Brüstung liegt nicht auf ${z2(z0)}`);
      return m;
    };
    for (const f of [...a.fenster, ...(a.kellerfenster ?? [])]) if (drin(f)) {
      const g = geschossBei((f.z0 + f.z1) / 2);
      if (!g || g.dachraum) continue;
      const von = g.geschoss.von - eg, z0 = f.raumhoch ? Math.min(f.z0, a.gelaender?.length ? von : f.z0) : f.z0, k = kante((f.z0 + f.z1) / 2), m = oeffnung('das Fenster', z0, f.z1, von, k);
      if (!linie(m, (z0 + f.z1) / 2)) nein(`dem Fenster ${s} auf ${z2(z0)} fehlt das Glas`);
      if (f.mitGelaender && !linie(k - vz * 0.03, z0 + 0.6)) nein(`dem Fenster ${s} auf ${z2(z0)} fehlt das Geländer`);
    }
    for (const t of a.eingaenge) if (drin(t)) oeffnung('die Haustür', t.z0, t.z1, t.z0, kante(t.z0 + 0.1));
    for (const l of a.loggien) if (drin(l)) {
      const k = kante(l.z0 + 0.1), m = k - vz * wand / 2;
      if (!hell(m, l.z0 + 0.5) || !hell(m, l.z1 - e)) nein(`die Loggia ${s} auf ${z2(l.z0)} ist zugemauert`);
      else if (!linie(k - vz * 0.03, l.gelaender - 0.3, 0.06)) nein(`der Loggia ${s} auf ${z2(l.z0)} fehlt das Geländer`);
      else if (l.glas && drin(l.glas)) { const r = hs.grundrisse.flatMap(g => g.wohnungen).flatMap(w => w.raeume).filter(q => q.art === 'loggia' && q.offen?.includes(s) && q.teile[0].x0 < X && q.teile[0].x1 > X)[0]?.teile[0], y = r && (s === 'vorn' ? r.y0 - 0.06 : r.y1 + 0.06); if (y != null && !linie(y, l.z0 + 1.2, 0.05)) nein(`der Loggia ${s} auf ${z2(l.z0)} fehlt die Glaswand`); }
    }
    for (const g of folge) for (const p of g.plaetze ?? []) if (p.art === 'balkon' && p.seite === s && p.rechteck.x0 + 0.06 < X && p.rechteck.x1 - 0.06 > X) {
      const b = a.balkone?.find(q => !q.profil && Math.abs(q.z1 - g.geschoss.von + eg) < 0.02 && drin(q)), aussen = s === 'vorn' ? p.rechteck.y1 : p.rechteck.y0;
      if (!b) { nein(`die Ansicht zeigt den Balkon ${p.nr} nicht, den der Plan zeichnet`); continue; }
      if (!dunkel(aussen - vz * e, b.z1 - e) || !dunkel(aussen - vz * e, b.z0 + e) || !hell(aussen + vz * e, (b.z0 + b.z1) / 2)) nein(`der Balkon ${p.nr} fehlt`);
      else if (!linie(aussen - vz * 0.03, b.gelaender - 0.3, 0.06)) nein(`dem Balkon ${p.nr} fehlt das Geländer`);
    }
  }
  // ---- Fundament: an beiden Fassaden reicht die Mauer von der Bodenplatte bis ins Gelände.
  if (gel) {
    const boden = gelaendeAmHaus(hs.koerper, gel), { inLandesnetz } = achsen(hs.koerper), uk = folge[0].geschoss.von - eg - PLATTE, [v0, v1] = [Math.min(...folge[0].aussen.flatMap(v => v[0].map(q => q[1]))), Math.max(...folge[0].aussen.flatMap(v => v[0].map(q => q[1])))];
    for (const [y, rein] of [[v0, 1], [v1, -1]] as const) { const z = boden(inLandesnetz([X, y])); if (uk - z > SPALT && [0.05, 0.5, 0.95].some(s => !dunkel(y + rein * 0.1, z + (uk - z) * s))) nein(`zwischen Bodenplatte und Gelände liegen ${(uk - z).toFixed(2)} m Luft`); }
  }
  folge.forEach((g, i) => {
    const von = g.geschoss.von - eg, bis = g.geschoss.bis - eg, unter = folge[i - 1];
    // Der Aufbau über dem Treppenhaus im Rücksprung des Attikas: Rückwand und Dach.
    for (const q of g.aufbauten ?? []) if (X > q.x0 + 0.05 && X < q.x1 - 0.05 && (!dunkel(0.05, von + 0.3) || !dunkel((q.y0 + q.y1) / 2, bis - 0.1))) nein(`im ${g.kurz} fehlt der Aufbau über dem Treppenhaus`);
    // Über Läufen und Zwischenpodest ist die Decke offen.
    const c = unter?.kerne.find(k => X > k.rahmen.x0 + 0.05 && X < k.laeufe[1].stufen[0][1][0] - 0.05), o = c && g.kerne.some(k => k.rahmen.x0 < X && k.rahmen.x1 > X);
    if (o && !hell(c.rahmen.y0 + 0.7, von - 0.15)) nein(`unter dem ${g.kurz} liegt eine Decke im Treppenauge`);
  });
  // ---- Dach
  const hi = m0.p.haeuser.indexOf(hs);
  if (hs.gestalt && hs.gestalt.dach !== 'flach' && hs.gestalt.neigung) {
    const vs = m0.versatz, m = m0.dach, { ex, ey, inLandesnetz } = achsen(hs.koerper);
    const lok = (q: readonly number[]): [number, number, number] => { const a = q[0] - hs.koerper.mitte[0], b = q[1] - hs.koerper.mitte[1]; return [a * ex[0] + b * ex[1] + L / 2, a * ey[0] + b * ey[1] + D / 2, q[2] - vs[hi] - eg]; };
    const dach = (y: number) => m.hoehe(inLandesnetz([X, y]), hi)! - vs[hi] - eg;
    for (const t of m.teile) if (t.haus === hi && (t.art === 'einschnitt' || t.art === 'dachFenster' || t.art === 'lukarneFenster')) {
      const q = t.punkte.map(lok), xs = q.map(p => p[0]), ys = q.map(p => p[1]), zs = q.map(p => p[2]);
      if (X < Math.min(...xs) + 0.05 || X > Math.max(...xs) - 0.05) continue;
      const [y0, y1] = [Math.min(...ys), Math.max(...ys)], ym = (y0 + y1) / 2;
      if (t.art === 'lukarneFenster') {
        const zm = (Math.min(...zs) + Math.max(...zs)) / 2, rein = ym < D / 2 ? 1 : -1;
        if (!linie(ym + rein * 0.06, zm, 0.08)) nein(`die Lukarne bei y ${z2(ym)} fehlt`);
        // An einer Stelle darf der Sims vor der Abseite liegen, nicht an allen das Dach.
        else if (![0.25, 0.4, 0.55].some(d => hell(ym + rein * d, dach(ym + rein * d) - 0.2))) nein(`unter der Lukarne bei y ${z2(ym)} ist das Dach geschlossen`);
      } else if (!hell(ym, dach(ym) - 0.2)) nein(`${t.art === 'einschnitt' ? 'der Dacheinschnitt' : 'das Dachfenster'} bei y ${z2(ym)} ist geschlossen`);
      else if (t.art === 'einschnitt' && (![y0, y1].every((y, i) => hell(y + (i ? -e : e), dach(y) - 0.02) || Math.abs(y - (ym < D / 2 ? y0 : y1)) > 1e-6))) nein(`der Dacheinschnitt bei y ${z2(ym)} liegt nicht an seiner Stelle`);
    }
  }
  return aus;
}

/**
 * Grundriss gegen Ansicht: jedes Fenster steht in beiden an derselben Stelle, auch Lukarne, Dachfenster und Dacheinschnitt; jede Loggia und
 * jeder Balkon des Plans steht in der Ansicht.
 */
export function planGegenAnsicht(m: Messstand): string[] {
  const aus: string[] = [];
  for (const [hi, hs] of m.p.haeuser.entries()) {
    const L = hs.koerper.laenge, T = hs.koerper.tiefe, eg = hs.grundrisse.find(g => g.geschoss.name === 'Erdgeschoss')?.geschoss.von ?? 0, { ex, ey } = achsen(hs.koerper);
    const lokX = (q: readonly number[]) => (q[0] - hs.koerper.mitte[0]) * ex[0] + (q[1] - hs.koerper.mitte[1]) * ex[1] + L / 2, lokY = (q: readonly number[]) => (q[0] - hs.koerper.mitte[0]) * ey[0] + (q[1] - hs.koerper.mitte[1]) * ey[1] + T / 2;
    for (const s of SEITEN) {
      const a = m.ansicht(hs, s), u = (q: Punkt) => (s === 'hinten' ? L - q[0] : s === 'vorn' ? q[0] : s === 'ende' ? T - q[1] : q[1]);
      for (const g of hs.grundrisse) if (!g.dachraum) {
        const nah = (l: { u0: number; u1: number; z0: number; z1: number }[], b: number) => Math.min(...l.filter(q => q.z0 >= g.geschoss.von - eg - 0.35 && q.z0 <= g.geschoss.bis - eg + 0.01).map(q => Math.abs((q.u0 + q.u1) / 2 - b)));
        for (const f of [...g.wohnungen.flatMap(w => w.raeume), ...g.kerne.map(c => c.treppenhaus)].flatMap(r => r.fenster)) if (f.seite === s) {
          const b = (u(f.a) + u(f.b)) / 2, d = Math.min(...a.fenster.filter(q => q.z0 >= g.geschoss.von - eg - 0.01 && q.z1 <= g.geschoss.bis - eg + 0.01).map(q => Math.abs((q.u0 + q.u1) / 2 - b)));
          if (d > 0.02) aus.push(`${hs.name}, ${g.kurz} ${s}: ein Fenster steht im Plan ${Number.isFinite(d) ? `${d.toFixed(2)} m neben dem der Ansicht` : 'und fehlt in der Ansicht'}`);
        }
        for (const p of g.plaetze ?? []) if (p.art === 'balkon' && p.seite === s) { const r = p.rechteck; if (nah((a.balkone ?? []).filter(q => !q.profil), (u([r.x0, r.y0]) + u([r.x1, r.y1])) / 2) > 0.05) aus.push(`${hs.name}, ${g.kurz} ${s}: der Balkon ${p.nr} steht im Plan und fehlt in der Ansicht`); }
      }
    }
    // Lukarnen, Dachfenster und Einschnitte aus dem Plan gegen das Dach, das Ansicht, Schnitt und Axonometrie malen.
    const dg = hs.grundrisse.find(g => g.dachraum), da = (art: string) => m.dach.teile.filter(t => t.haus === hi && t.art === art).map((t): Punkt => { const x = t.punkte.map(lokX), y = t.punkte.map(lokY); return [(Math.min(...x) + Math.max(...x)) / 2, (Math.min(...y) + Math.max(...y)) / 2]; });
    if (dg) {
      const raeume = [...dg.wohnungen.flatMap(w => w.raeume), ...dg.kerne.map(c => c.treppenhaus)], fenster = raeume.flatMap(r => r.fenster), mitte = (f: Fenster): Punkt => [(f.a[0] + f.b[0]) / 2, (f.a[1] + f.b[1]) / 2];
      for (const [wort, soll, ist] of [['Lukarnen', fenster.filter(f => f.dach === 'lukarne').map(mitte), da('lukarneFenster')], ['Dachfenster', fenster.filter(f => f.dach === 'dachfenster').map(mitte), da('dachFenster')], ['Dacheinschnitte', raeume.filter(r => r.einschnitt).map((r): Punkt => [(r.teile[0].x0 + r.teile[0].x1) / 2, (r.teile[0].y0 + r.teile[0].y1) / 2]), da('einschnitt')]] as [string, Punkt[], Punkt[]][]) {
        if (soll.length !== ist.length) aus.push(`${hs.name}: ${soll.length} ${wort} im Plan, ${ist.length} im Dach`);
        else for (const q of soll) if (!ist.some(r => Math.abs(r[0] - q[0]) < 0.1 && (r[1] < T / 2) === (q[1] < T / 2))) aus.push(`${hs.name}: ${wort} stehen im Plan und im Dach nicht an derselben Stelle`);
      }
    }
  }
  return [...new Set(aus)];
}

/**
 * Der gemalte Plan des Dachgeschosses gegen das Dach: Glas jeder Lukarne, ihr Dach und die Dachfenster (gestrichelt) und die Räume der Einschnitte
 * liegen dort, wo das Dachmodell der ganzen Figur sie hat (sechste Abnahme, 26. Dezember: der Plan der Doppelhäuser zeigte das Dach eines
 * Einzelhauses, Lukarnen bis 1.5 m daneben, und niemand mass ihn: verglichen wurden nur die Fensterdaten).
 */
export function dachplanWidersprueche(m: Messstand): string[] {
  const aus: string[] = [];
  for (const [hi, hs] of m.p.haeuser.entries()) {
    const dg = hs.grundrisse.find(g => g.dachraum), L = hs.koerper.laenge, T = hs.koerper.tiefe, { ex, ey } = achsen(hs.koerper);
    if (!dg) continue;
    if (!dg.dachplan) { aus.push(`${hs.name}: der Plan des Dachgeschosses fehlt`); continue; }
    const lok = (q: readonly number[]): Punkt => { const a = q[0] - hs.koerper.mitte[0], b = q[1] - hs.koerper.mitte[1]; return [a * ex[0] + b * ex[1] + L / 2, a * ey[0] + b * ey[1] + T / 2]; };
    type R = { x0: number; x1: number; y0: number; y1: number };
    const um = (q: Punkt[]): R => ({ x0: Math.min(...q.map(p => p[0])), x1: Math.max(...q.map(p => p[0])), y0: Math.min(...q.map(p => p[1])), y1: Math.max(...q.map(p => p[1])) });
    const dach = (art: string) => m.dach.teile.filter(t => t.haus === hi && t.art === art).map(t => um(t.punkte.map(lok))), darueber = dg.dachplan.darueber.map(v => um(v[0]));
    // Eine Lukarne ist im Plan ihr Glas, 0.06 m hinter der Stirn; ihr Dach und das Dachfenster sind der Umriss selbst.
    const gleich = (a: R, b: R, tol: number) => Math.abs(a.x0 - b.x0) < 0.05 && Math.abs(a.x1 - b.x1) < 0.05 && Math.abs((a.y0 + a.y1) / 2 - (b.y0 + b.y1) / 2) < tol;
    const paar = (was: string, plan: R[], soll: R[], tol: number) => {
      const falsch = plan.filter(a => !soll.some(b => gleich(a, b, tol))), fehlt = soll.filter(b => !plan.some(a => gleich(a, b, tol)));
      if (falsch.length || fehlt.length) aus.push(`${hs.name}, ${dg.kurz}: ${was} stehen im gemalten Plan ${falsch.length ? `bei ${falsch.map(r => `${r.x0.toFixed(2)} bis ${r.x1.toFixed(2)}`).join(' und ')} m` : 'nicht'}, im Dach ${fehlt.length ? `bei ${fehlt.map(r => `${r.x0.toFixed(2)} bis ${r.x1.toFixed(2)}`).join(' und ')} m` : 'keine'}`);
    };
    paar('Lukarnen', dg.dachplan.glas, dach('lukarneFenster'), 0.15);
    const fenster = dach('dachFenster'), lukDach = m.dach.lukarnen.filter(l => l.haus === hi).flatMap(l => l.dach.map(d => um(d.map(lok))));
    paar('Dachfenster und Lukarnendächer', darueber, [...fenster, ...lukDach], 0.05);
    paar('Dacheinschnitte', dg.wohnungen.flatMap(w => w.raeume).filter(r => r.einschnitt).map(r => r.teile[0]), dach('einschnitt'), T);
  }
  return aus;
}

/** Jedes Teil auf einer sichtbaren Dachfläche steht in der Axonometrie, und eine Rampe als Einschnitt im Boden. */
export function axoWidersprueche(p: Bauprojekt, gel: Gel, bild: { flaechen: AxoFlaeche[]; blick: Blick }): string[] {
  const { flaechen, blick } = bild, aus: string[] = [], mitte = p.haeuser[0].koerper.mitte, k0 = p.haeuser[0].koerper.kote ?? 0;
  const versatz = gel?.raster || gel?.ebene || gel?.neigung ? p.haeuser.map(q => (q.koerper.kote ?? k0) - k0) : versatzVon(p.haeuser), m = dachmodell(p, p.wand ?? 0.4, versatz), C = Math.cos(Math.PI / 6), S = 0.5;
  // Isometrie: aus Südwesten geht Ost nach rechts oben, Nord nach links oben.
  const projiziert = (q: readonly number[]): Punkt => { const e = q[0] - mitte[0], n = q[1] - mitte[1]; return [(e * -blick.n + n * blick.e) * C, (e * blick.e + n * blick.n) * S - q[2]]; };
  const zu = (n: readonly number[]) => n[0] * blick.e + n[1] * blick.n + n[2];
  const da = (pk: Punkt[]) => flaechen.some(f => f.punkte.length === pk.length && pk.every(a => f.punkte.some(b => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.02)));
  for (const t of m.teile) if (t.auf != null && t.in == null && zu(t.normale) > 0.02 && zu(m.teile[t.auf].normale) > 0.02 && !da(t.punkte.map(projiziert))) aus.push(`${p.haeuser[t.haus].name}: ${t.art} steht auf einer sichtbaren Dachfläche und fehlt in der Axonometrie`);
  // Eine Loggia im Giebel ist ein Raum: Geländer in der Öffnung, dahinter das Glas, das der Grundriss zeichnet, so weit man es durch die Öffnung sieht
  // (sechste Abnahme: eine schwarze Fläche ohne beides).
  const inRing = (q: Punkt, r: Punkt[]) => { let d = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > q[1]) !== (r[j][1] > q[1]) && q[0] < ((r[j][0] - r[i][0]) * (q[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) d = !d; return d; };
  const steht = (q: Punkt, art: AxoFlaeche['art']) => flaechen.some(f => f.art === art && inRing(q, f.punkte));
  for (const t of m.teile) if (t.art === 'giebelLoggia' && zu(t.normale) > 0.02) {
    const h = p.haeuser[t.haus], dg = h.grundrisse.find(g => g.dachraum), loch = t.punkte.map(projiziert), { inLandesnetz } = achsen(h.koerper);
    const u = Math.min(...t.punkte.map(q => q[2])), w = Math.max(...t.punkte.map(q => q[2])), unten = t.punkte.filter(q => q[2] < u + 0.05), mu = [0, 1, 2].map(i => unten.reduce((s, q) => s + q[i], 0) / unten.length);
    if (!steht(projiziert([mu[0], mu[1], u + 0.5]), 'gelaender')) aus.push(`${h.name}: der Loggia im Giebel fehlt das Geländer`);
    const loggia = dg?.wohnungen.flatMap(x => x.raeume).filter(r => r.art === 'loggia' && !r.einschnitt).find(r => { const c = inLandesnetz([(r.teile[0].x0 + r.teile[0].x1) / 2, (r.teile[0].y0 + r.teile[0].y1) / 2]); return Math.abs((c[0] - mu[0]) * -t.normale[1] + (c[1] - mu[1]) * t.normale[0]) < 0.3; });
    const glas = dg?.wohnungen.flatMap(x => x.raeume).flatMap(r => r.fenster).filter(f => f.seite === 'loggia' && loggia && f.a[0] > loggia.teile[0].x0 - 0.3 && f.a[0] < loggia.teile[0].x1 + 0.3 && f.a[1] > loggia.teile[0].y0 - 0.3 && f.a[1] < loggia.teile[0].y1 + 0.3) ?? [];
    const proben = glas.flatMap(f => [0.1, 0.3, 0.5, 0.7, 0.9].flatMap(s => [0.3, 0.7, 1.2, 1.7, 2.1].filter(z => u + z < w).map(z => { const q = inLandesnetz([f.a[0] + (f.b[0] - f.a[0]) * s, f.a[1] + (f.b[1] - f.a[1]) * s]); return projiziert([q[0], q[1], u + z]); }))).filter(q => inRing(q, loch));
    if (proben.length && !proben.some(q => steht(q, 'fenster'))) aus.push(`${h.name}: hinter der Loggia im Giebel fehlt das Glas`);
    if (!loggia) aus.push(`${h.name}: im Grundriss steht keine Loggia hinter der Öffnung im Giebel`);
  }
  const r = p.garage?.unterirdisch ? p.garage.rampe.ring : null;
  if (r) {
    // Die Mitte der Rampe, auf dem Gelände: dort liegt der Einschnitt, und an ihrem Fuss liegt die Fahrbahn unter dem Boden.
    const c: Punkt = [r.reduce((s, q) => s + q[0], 0) / r.length, r.reduce((s, q) => s + q[1], 0) / r.length], z = gelaendeAmHaus(p.haeuser[0].koerper, gel)(c), pk = projiziert([...c, z]);
    const drin = (q: Punkt[]) => { let d = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[i][1] > pk[1]) !== (q[j][1] > pk[1]) && pk[0] < ((q[j][0] - q[i][0]) * (pk[1] - q[i][1])) / (q[j][1] - q[i][1]) + q[i][0]) d = !d; return d; };
    if (!flaechen.some(f => f.art === 'rampe' && drin(f.punkte)) || flaechen.filter(f => f.art === 'rampe' || f.art === 'rampeMauer' || f.art === 'rampeTor').length < 2) aus.push('die Rampe der Tiefgarage fehlt in der Axonometrie');
  }
  return [...new Set(aus)];
}

/**
 * Quert eine Stützmauer die Ebene einer Fassade, zeichnet die Ansicht sie dort geschnitten; und wo die Geländelinie springt, steht eine Mauer
 * (bis zum 26. Dezember lief sie in Winterthur 1.17 m als steile Böschung neben dem Haus). Gerechnet aus der Liste der Mauern, die der Lageplan
 * zeichnet, nicht aus der Geländelinie. Umgekehrt steht jede Mauer der Ansicht auch im Lageplan, und kein Gelände deckt eine Haustür (achte Abnahme: ein
 * Graben von 1.36 m vor einer Tür, die 22 m weiter hinten liegt). Läuft die Linie an einer zurückliegenden Fassade (`ebenen`), wird dort gefragt.
 */
export function mauernInAnsicht(p: Bauprojekt, gel: Ort['gelaende'] | null): string[] {
  const aus: string[] = [], liste = mauernVon(p.haeuser[0]?.koerper);
  if (!gel) return aus;
  for (const [i, h] of p.haeuser.entries()) if (gruppenVon(p.haeuser)[i][0] === i) for (const a of ansichtenVon(p, h, gel)) {
    const gruppe = gruppenVon(p.haeuser)[i].map(n => p.haeuser[n]), l = fassadeLage(gruppe[a.haus ?? 0], a.seite), pr = a.profil ?? [], von = pr[0]?.[0] ?? 0, bis = pr[pr.length - 1]?.[0] ?? 0, tief = (t: number) => a.ebenen?.find(e => t >= e.von && t <= e.bis)?.tiefe ?? 0, ecke = (t: number) => (a.ebenen ?? []).some(e => Math.abs(e.von - t) < 0.05 || Math.abs(e.bis - t) < 0.05) && [a, ...(a.nebenan ?? []).map(n => n.a)].some((x, k) => { const du = k ? a.nebenan![k - 1].du : 0; return Math.abs(du - t) < 0.05 || Math.abs(du + x.breite - t) < 0.05; });
    for (const ebene of [0, ...new Set((a.ebenen ?? []).map(e => e.tiefe))]) for (const w of liste) w.punkte.slice(1).forEach((b, n) => {
      const c = w.punkte[n], v = (q: Punkt) => (q[0] - l.o[0]) * l.n[0] + (q[1] - l.o[1]) * l.n[1] + ebene, u = (q: Punkt) => (q[0] - l.o[0]) * l.d[0] + (q[1] - l.o[1]) * l.d[1], [vc, vb] = [v(c.p), v(b.p)];
      // Schleifend zur Ebene oder an ihrem Ende ist nicht zu sagen, ob die Mauer davor oder dahinter liegt.
      if ((vc > 0) === (vb > 0) || Math.abs(vb - vc) < 0.7 * Math.hypot(b.p[0] - c.p[0], b.p[1] - c.p[1]) || w.punkte.slice(1).slice(-1)[0] === b || !n) return;
      const s = vc / (vc - vb), t = u(c.p) + (u(b.p) - u(c.p)) * s, hoch = Math.min(c.o - c.u, b.o - b.u);
      if (hoch < 0.4 || t < von + 0.5 || t > bis - 0.5 || Math.abs(tief(t) - ebene) > 0.01) return;
      if (!(a.mauern ?? []).some(m => Math.abs(m.t - t) < 0.5)) aus.push(`${h.name}: in der Ansicht ${a.richtung} fehlt die Stützmauer bei ${t.toFixed(1)} m (${hoch.toFixed(2)} m hoch)`);
    });
    pr.slice(1).forEach((q, n) => { const d = Math.abs(q[1] - pr[n][1]), b = q[0] - pr[n][0]; if (d > 0.4 && b < 0.3 && d / b > 1.6 && !ecke((pr[n][0] + q[0]) / 2) && !(a.mauern ?? []).some(m => m.t > pr[n][0] - 0.05 && m.t < q[0] + 0.05)) aus.push(`${h.name}: in der Ansicht ${a.richtung} springt das Gelände bei ${q[0].toFixed(1)} m ohne Stützmauer`); });
    for (const m of a.mauern ?? []) if (m.o - m.u >= 0.4) {
      const q: Punkt = [l.o[0] + m.t * l.d[0] - tief(m.t) * l.n[0], l.o[1] + m.t * l.d[1] - tief(m.t) * l.n[1]];
      if (!liste.some(w => w.punkte.slice(1).some((b, n) => strecke(q, w.punkte[n].p, b.p) < 0.6))) aus.push(`${h.name}: die Ansicht ${a.richtung} zeigt bei ${m.t.toFixed(1)} m einen Absatz von ${(m.o - m.u).toFixed(2)} m, den der Lageplan nicht hat`);
    }
    // Eine Mauer dicht vor der Ebene steht gestrichelt da: der Betrachter hat sie im Rücken, der Lageplan zeigt sie.
    for (const w of liste) w.punkte.slice(1).forEach((b, n) => {
      const c = w.punkte[n], m: Punkt = [(c.p[0] + b.p[0]) / 2, (c.p[1] + b.p[1]) / 2], t = (m[0] - l.o[0]) * l.d[0] + (m[1] - l.o[1]) * l.d[1], davor = (m[0] - l.o[0]) * l.n[0] + (m[1] - l.o[1]) * l.n[1] + tief(t), quer = Math.abs((b.p[0] - c.p[0]) * l.d[0] + (b.p[1] - c.p[1]) * l.d[1]);
      if (davor < 0.3 || davor > 2.5 || quer < 0.4 || Math.min(c.o - c.u, b.o - b.u) < 0.4 || t < von + 0.5 || t > bis - 0.5) return;
      const z = (c.o + b.o) / 2 - (gruppe[a.haus ?? 0].koerper.kote ?? 0);
      if (!(a.mauernDavor ?? []).some(x => x.oben.slice(1).some((q, i) => { const p = x.oben[i]; return Math.min(p[0], q[0]) - 0.05 <= t && Math.max(p[0], q[0]) + 0.05 >= t && Math.abs((p[1] + q[1]) / 2 - z) < 0.6 + Math.abs((versatzVon(gruppe)[a.haus ?? 0])); }))) aus.push(`${h.name}: in der Ansicht ${a.richtung} fehlt die Stützmauer ${davor.toFixed(2)} m davor bei ${t.toFixed(1)} m`);
    });
    for (const n of [{ a, du: 0 }, ...(a.nebenan ?? [])]) for (const e of n.a.eingaenge) { const z = Math.max(-Infinity, ...pr.filter(q => q[0] > n.du + e.u0 && q[0] < n.du + e.u1).map(q => q[1])); if (z > e.z0 + 0.15) aus.push(`${h.name}: in der Ansicht ${a.richtung} liegt das Gelände ${(z - e.z0).toFixed(2)} m über der Schwelle einer Haustür`); }
  }
  return [...new Set(aus)];
}

/** Wo eine Schnittlinie die Rampe quert, ist der Boden offen, darunter liegt die Fahrbahn; wo sie die Garage quert, steht ein Raum. `von`, `bis`: so weit reicht das Bild. */
export function garageImSchnitt(p: Bauprojekt, bild: Bild, o: Punkt, u: Punkt, null0: number, von: number, bis: number): string[] {
  const g = p.garage, aus: string[] = [];
  if (!g?.unterirdisch || !bild.luft) return aus;
  const schnitt = (r: Punkt[]): [number, number] | null => { const ts: number[] = []; r.forEach((a, i) => { const b = r[(i + 1) % r.length], da = (a[0] - o[0]) * -u[1] + (a[1] - o[1]) * u[0], db = (b[0] - o[0]) * -u[1] + (b[1] - o[1]) * u[0]; if ((da > 0) !== (db > 0)) { const f = da / (da - db); ts.push((a[0] + (b[0] - a[0]) * f - o[0]) * u[0] + (a[1] + (b[1] - a[1]) * f - o[1]) * u[1]); } }); return ts.length < 2 ? null : [Math.max(von, Math.min(...ts)), Math.min(bis, Math.max(...ts))]; };
  const punkt = (t: number): Punkt => [o[0] + u[0] * t, o[1] + u[1] * t], r = g.rampe.koerper, q = g.rampe.ring && schnitt(g.rampe.ring);
  if (r && q && q[1] - q[0] > 0.6) {
    const t = (q[0] + q[1]) / 2, P = punkt(t), s = ((P[0] - r.kopf[0]) * (r.fuss[0] - r.kopf[0]) + (P[1] - r.kopf[1]) * (r.fuss[1] - r.kopf[1])) / Math.hypot(r.fuss[0] - r.kopf[0], r.fuss[1] - r.kopf[1]);
    const i = Math.max(1, r.punkte.findIndex(x => Math.hypot(x.p[0] - r.kopf[0], x.p[1] - r.kopf[1]) >= s)), [a, b] = [r.punkte[i - 1], r.punkte[i]], sa = Math.hypot(a.p[0] - r.kopf[0], a.p[1] - r.kopf[1]), sb = Math.hypot(b.p[0] - r.kopf[0], b.p[1] - r.kopf[1]), z = a.z + ((b.z - a.z) * (s - sa)) / (sb - sa || 1) - null0;
    if (!bild.luft(t, z + 0.05) || bild.bei(t, z - 0.08) !== 'dunkel') aus.push(`die Rampe der Tiefgarage fehlt, ihre Fahrbahn läge auf ${z.toFixed(2)}`);
  }
  const h = g.umriss.length ? schnitt(g.umriss) : null;
  if (h && h[1] - h[0] > 1) {
    const kote = (p.haeuser[0].koerper.garage?.sohle ?? 0) - null0, stellen = Array.from({ length: 9 }, (_, i) => h[0] + ((h[1] - h[0]) * (i + 1)) / 10).filter(t => !q || t < q[0] - 0.6 || t > q[1] + 0.6);
    // In der Garage selbst: Pfeiler gibt es keine, nur am Rand und unter einem Haus Wände.
    if (stellen.length && !stellen.some(t => bild.luft!(t, kote + 1.2))) aus.push('die Tiefgarage fehlt');
  }
  return aus;
}
