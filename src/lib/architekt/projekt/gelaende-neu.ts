/**
 * Das neue Gelände um die Häuser, wenn der Grundriss feststeht: was abgegraben und was aufgeschüttet wird. Jedes Haus
 * trägt danach dieselbe Liste (`koerper.graben`), und `gelaendeAmHaus` (ort.ts) rechnet daraus an jedem Punkt dieselbe
 * Höhe über Meer: Schnitt A–A und B–B, Ansichten, Axonometrie und Planset lesen nur diese Funktion.
 *
 *   Abgraben       wo das gewachsene Gelände am Haus über dem Erdgeschossboden liegt: so tief wie zulässig (abgrabung.ts), 1.50 m
 *                  breit, dann 1.50 m geböscht (`GRUBE`); am Zugang zu jeder Haustür bis zur Schwelle, darum auch tiefer
 *                  (weg.ts: bis 2.50 m, mit Mauern), und in der Böschung neben Weg und Parkfeld am steilen Hang. Steht das Haus näher als
 *                  die Böschung an der Grenze, nur der Zugang.
 *   Aufschütten    unter einem Sitzplatz, der sonst über dem Gelände läge (aussenplatz.ts: höchstens 0.50 m, am Sockel
 *                  1.50 m), rundum geböscht. Läge er darunter (höchstens 0.40 m), wird er bis zum Belag abgegraben.
 *                  Am Keller ohne Wohnräume so weit, dass höchstens 1.5 m von ihm zu sehen sind (§ 293 Abs. 1 PBG), höchstens
 *                  1.50 m hoch, rundum geböscht; an der Grenze ist die Böschung aus (`kellerFuellung`).
 *
 * Gewachsen bleibt gewachsen: Höhen nach Recht zählen ab dem gewachsenen Gelände (`gelaendeAmHaus(…, true)`).
 */
import { enthaelt, type Flaeche, type Punkt } from '@/lib/architekt/geometrie';
import type { Graben, Stuetzmauer, Variante, Wegstueck } from '@/lib/architekt/typen';
import { KELLER_SICHTBAR } from '@/lib/architekt/hanggeschoss';
import { eingaengeVon, eingangPunkt } from './eingang';
import { gelaendeAmHaus, GRUBE, mitGelaende, zurGrenze } from './ort';
import type { Aussenraum } from './aussen';
import { istRing, MAUER, SCHLITZ, schlitze, stuetzmauern, zuKlein, type MauerImSchnitt } from './stuetzmauer';
import { spalteAmHaus, spaltSchliessen } from './mauer-haus';
import type { Haus } from './typen';
import { davor, glasVon, insHaus, VOR_GLAS, zuNah } from './vor-glas';
import { WEG_NOT, wegGelaende } from './weg';


export const ERDARBEIT_QUELLE = 'Annahme: am Haus so tief abgegraben, wie die Bauordnung es zulässt (abgrabung.ts, ohne Mass höchstens 1.00 m), 1.50 m breit, dann geböscht, am Zugang zur Haustür bis zur Schwelle; Sitzplätze bis zu ihrem Belag aufgeschüttet, am Keller so weit, dass höchstens 1.5 m von ihm zu sehen sind (§ 293 Abs. 1 PBG)';
/** Ab diesem Unterschied zwischen gewachsenem und neuem Gelände steht ein Mass, Meter. */
export const ERDARBEIT_AB = 0.05;

/** Der Umriss eines Hauses im Landesnetz, alle 0.5 m ein Punkt. */
const umfang = (h: Pick<Haus, 'koerper'>, netz: (p: Punkt) => Punkt): Punkt[] => {
  const L = h.koerper.laenge, T = h.koerper.tiefe, n = Math.ceil(L / 0.5), m = Math.ceil(T / 0.5);
  return [...Array.from({ length: n + 1 }, (_, i) => (L * i) / n).flatMap(x => [[x, 0], [x, T]] as Punkt[]), ...Array.from({ length: m + 1 }, (_, i) => (T * i) / m).flatMap(y => [[0, y], [L, y]] as Punkt[])].map(netz);
};

/** Streifen vor der Fassade, auf dem die Aufschüttung am Keller eben liegt, bevor sie fällt, Meter (Annahme). */
const FUELL_RAND = 0.3;
/** Bis hierher ist die Oberkante des Kellers anrechenbar: das oberste Untergeschoss ohne Wohnung, m über dem Erdgeschossboden des Hauses; null ohne. */
export function kellerOben(h: Pick<Haus, 'koerper'> & { grundrisse: { geschoss: Haus['grundrisse'][number]['geschoss'] }[] }): number | null {
  const nur = h.grundrisse.map(x => x.geschoss).filter(g => g.art === 'unter' && !g.hang && g.nurNebenraeume);
  if (nur.length) return Math.max(...nur.map(g => g.bis));
  // Ein Flügel ein halbes Geschoss tiefer hat keinen Keller, aber eine Mauer bis auf den Grund: auch von ihr stehen höchstens 1.5 m frei.
  const e = h.koerper.erschliessung, eg = h.grundrisse.find(x => x.geschoss.name === 'Erdgeschoss');
  return e?.rolle === 'gast' && e.halb && eg ? eg.geschoss.von : null;
}
/**
 * Nicht anrechenbare Untergeschosse dürfen höchstens 1.5 m über dem gestalteten Boden in Erscheinung treten (§ 293 Abs. 1 PBG). Steht der
 * Boden talseitig höher, wird das Gelände dort aufgeschüttet: ein ebener Streifen rundum auf dieser Höhe, dann eine Böschung.
 */
function kellerFuellung(h: Haus, z: (p: Punkt) => number, netz: (p: Punkt) => Punkt): NonNullable<Graben['auffuellung']> {
  const k = h.koerper, oben = kellerOben(h);
  if (oben == null || k.kote == null) return [];
  const soll = oben - KELLER_SICHTBAR;
  if (Math.min(...umfang(h, netz).map(z)) >= soll - 0.02) return [];
  return [{ mitte: k.mitte, laenge: k.laenge + 2 * FUELL_RAND, tiefe: k.tiefe + 2 * FUELL_RAND, richtung: k.richtung, hoehe: k.kote + soll }];
}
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

/**
 * Vor welchen Fassaden eines Hauses eine Mauer den Fenstern zu nahe steht (vor-glas.ts): dort ein Streifen von `weit` Metern, in dem Weg und Parkfeld nichts aufschütten, die ganze
 * Fassade entlang und um beide Ecken. Die Mauer steht dann gerade an seinem Rand statt 0.38 m vor dem Glas.
 */
function glasFrei(h: Haus, netz: (p: Punkt) => Punkt, mauern: Stuetzmauer[], weit: number): NonNullable<Graben['freiVor']> {
  const L = h.koerper.laenge, T = h.koerper.tiefe, lok = insHaus(netz), o = netz([0, 0]), ex = netz([1, 0]);
  const punkte = mauern.flatMap(w => w.punkte.slice(1).flatMap((b, i) => { const a = w.punkte[i]; return [0, 0.25, 0.5, 0.75, 1].map(s => ({ q: lok([a.p[0] + (b.p[0] - a.p[0]) * s, a.p[1] + (b.p[1] - a.p[1]) * s]), z: a.o + (b.o - a.o) * s })); }));
  const zu = glasVon(h).filter(g => punkte.some(({ q, z }) => { const v = davor(g, q, L, T); return v != null && v < 3 && zuNah(g, v - MAUER.dick / 2, z); }));
  return [...new Set(zu.map(g => g.seite))].map(s => {
    const laengs = s === 'vorn' || s === 'hinten', l = laengs ? L : T, v = weit / 2, mitte: Punkt = s === 'vorn' ? [l / 2, T + v] : s === 'hinten' ? [l / 2, -v] : s === 'ende' ? [L + v, l / 2] : [-v, l / 2];
    // Liegt auf dieser Seite die Haustür auf dem Zwischenpodest, kommt dort ein Weg hoch am Haus an: frei bleibt nur, was neben ihr vor den Fenstern liegt
    // (Stäfa: der Streifen lief unter Vorplatz und Weg hindurch, daneben blieb eine Grube von 0.77 m zwischen zwei Mauern).
    const hoch = eingaengeVon(h).find(e => e.hoehe && e.seite === s);
    if (hoch && laengs) {
      const glas = zu.filter(g => g.seite === s), rechts = glas.every(g => g.a > hoch.bei), links = glas.every(g => g.b < hoch.bei);
      if (rechts || links) { const [a, b] = rechts ? [Math.max(hoch.bei + 1, Math.min(...glas.map(g => g.a)) - weit), l + weit] : [-weit, Math.min(hoch.bei - 1, Math.max(...glas.map(g => g.b)) + weit)]; return { mitte: netz([(a + b) / 2, mitte[1]]), laenge: b - a, tiefe: weit, richtung: Math.atan2(ex[1] - o[1], ex[0] - o[0]), hoehe: Math.min(...glas.map(g => g.unten)) - GRUBE.unterBoden }; }
    }
    return { mitte: netz(mitte), laenge: laengs ? l + 2 * weit : weit, tiefe: laengs ? weit : l + 2 * weit, richtung: Math.atan2(ex[1] - o[1], ex[0] - o[0]), hoehe: Math.min(...zu.filter(g => g.seite === s).map(g => g.unten)) - GRUBE.unterBoden };
  });
}

/** Die Teile derselben Figur, deren Erdgeschoss höher liegt: an ihrer Wand gräbt dieser Teil nicht (ort.ts). Angebaut ist, wessen Ecke am anderen Umriss liegt. */
function hoehereTeile(h: Haus, haeuser: Haus[]): Pick<Graben, 'hoeher'> {
  const kern = (k: Haus['koerper']) => ({ mitte: k.mitte, laenge: k.laenge, tiefe: k.tiefe, richtung: k.richtung }), ecken = (k: Haus['koerper']) => k.geschosse[0].umriss;
  const amRand = (k: Haus['koerper'], p: Punkt) => { const c = Math.cos(k.richtung), s = Math.sin(k.richtung), dx = p[0] - k.mitte[0], dy = p[1] - k.mitte[1]; return Math.abs(dx * c + dy * s) < k.laenge / 2 + 0.05 && Math.abs(dy * c - dx * s) < k.tiefe / 2 + 0.05; };
  const hoeher = haeuser.filter(o => o !== h && o.koerper.kote != null && o.koerper.kote > h.koerper.kote! + 0.05 && (ecken(o.koerper).some(p => amRand(h.koerper, p)) || ecken(h.koerper).some(p => amRand(o.koerper, p)))).map(o => kern(o.koerper));
  return hoeher.length ? { hoeher } : {};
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
    const grund: Graben = { mitte: k.mitte, laenge: k.laenge, tiefe: k.tiefe, richtung: k.richtung, boden, ...(k.abgraben != null ? { tief: k.abgraben } : {}), ...hoehereTeile(h, haeuser) };
    const zugaenge = eingaengeVon(h).map(e => { const { p, n } = eingangPunkt(e, k); return { o: inLandesnetz(p), n: [n[0] * ex[0] + n[1] * ey[0], n[0] * ex[1] + n[1] * ey[1]] as Punkt, ...(e.hoehe ? { boden: boden + e.hoehe } : {}) }; });
    // Sitzplätze unter dem Boden ihres Geschosses: aufgeschüttet bis 2 cm unter den Belag.
    const plaetze = h.grundrisse.flatMap(x => (x.garten ?? []).map(p => {
      const r = p.sitzplatz, hoehe = k.kote! + x.geschoss.von - 0.02, ecken = ([[r.x0, r.y0], [r.x1, r.y0], [r.x1, r.y1], [r.x0, r.y1]] as Punkt[]).map(q => z(inLandesnetz(q)) + k.kote!);
      // Das Rechteck liegt im Achssystem des Hauses: seine Länge läuft entlang ex.
      return { tief: Math.min(...ecken), hoch: Math.max(...ecken), flaeche: { mitte: inLandesnetz([(r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2]), laenge: r.x1 - r.x0, tiefe: r.y1 - r.y0, richtung: Math.atan2(ex[1], ex[0]), hoehe } };
    }));
    const auffuellung = [...(k.versatz ? [] : plaetze.filter(q => q.tief < q.flaeche.hoehe - ERDARBEIT_AB).map(q => q.flaeche)), ...kellerFuellung(h, z, inLandesnetz)];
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
  const k0 = haeuser[0]?.koerper, ohneMauern = [...liste], fertig = (extra: Wegstueck[]) => { liste.splice(0, liste.length, ...ohneMauern); mauernSetzen(v, haeuser, achsenVon, liste, [...wege, ...extra], g, aussen); return liste[0]?.mauern ?? []; };
  const mauern = fertig([]);
  if (!liste.length) return;
  // Auf einem Sitzplatz steht keine Mauer (zehnte Abnahme: 0.34 und 0.48 m hoch quer durch zwei davon, neben Parkfeld und Vorplatz). Er ist ein Belag wie
  // Weg und Feld: eben auf seiner Höhe, und was daneben springt, steht an seinem Rand. Nur wo es nötig ist, damit sich sonst nichts verschiebt.
  const belag: Wegstueck[] = haeuser.flatMap(h => (h.koerper.kote == null ? [] : h.grundrisse.flatMap(x => (x.garten ?? []).map(p => { const { inLandesnetz, ex } = achsenVon(h), r = p.sitzplatz, z = h.koerper.kote! + x.geschoss.von - 0.02; return { mitte: inLandesnetz([(r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2]), laenge: r.x1 - r.x0, tiefe: r.y1 - r.y0, richtung: Math.atan2(ex[1], ex[0]), za: z, zb: z }; }))));
  const gestoert = belag.filter(b => aufBelag(mauern, b) > 0.15);
  if (gestoert.length) { const alt = [...liste], neu = fertig(gestoert); if (gestoert.reduce((s, b) => s + aufBelag(neu, b), 0) >= gestoert.reduce((s, b) => s + aufBelag(mauern, b), 0)) liste.splice(0, liste.length, ...alt); }
  for (const h of haeuser) h.koerper = { ...h.koerper, graben: liste };
}
/** Wie viele Meter Mauer auf einem Belag stehen, alle 0.05 m gefragt. */
function aufBelag(mauern: Stuetzmauer[], b: Wegstueck): number {
  const c = Math.cos(b.richtung), s = Math.sin(b.richtung);
  return mauern.flatMap(w => w.punkte.slice(1).flatMap((q, i) => { const o = w.punkte[i].p, n = Math.max(1, Math.ceil(Math.hypot(q.p[0] - o[0], q.p[1] - o[1]) / 0.05)); return Array.from({ length: n }, (_, j): Punkt => [o[0] + ((q.p[0] - o[0]) * (j + 0.5)) / n, o[1] + ((q.p[1] - o[1]) * (j + 0.5)) / n]); })).filter(p => { const dx = p[0] - b.mitte[0], dy = p[1] - b.mitte[1]; return Math.abs(dx * c + dy * s) < b.laenge / 2 - 0.05 && Math.abs(dy * c - dx * s) < b.tiefe / 2 - 0.05; }).length * 0.05;
}
/** Legt Wege und Felder ins Gelände (`liste`) und sucht danach die Mauern. */
function mauernSetzen(v: Pick<Variante, 'baufeld'>, haeuser: Haus[], achsenVon: (h: Haus) => { inLandesnetz: (p: Punkt) => Punkt }, liste: Graben[], wege: Wegstueck[], g: NonNullable<Parameters<typeof gelaendeAmHaus>[1]>, aussen?: Pick<Aussenraum, 'park'>): void {
  const k0 = haeuser[0]?.koerper;
  if (wege.length && k0?.kote != null) {
    if (!liste.length) liste.push({ mitte: k0.mitte, laenge: k0.laenge, tiefe: k0.tiefe, richtung: k0.richtung, boden: k0.kote, nurZugang: true });
    liste[0] = { ...liste[0], wege };
  }
  if (!liste.length) return;
  const rampe = aussen?.park?.unterirdisch ? aussen.park.rampe.ring : null;
  liste[0] = { ...liste[0], land: v.baufeld.grundstueck };
  const zu: Flaeche = [...haeuser.map((h): Flaeche[number] => [h.koerper.geschosse[0].umriss]), ...(rampe ? [[rampe]] : [])], rechne = (stummel?: NonNullable<Graben['glatt']>) => stuetzmauern(haeuser[0].koerper, liste, g, zu, stummel);
  let stummel: NonNullable<Graben['glatt']> = [], roh = rechne(stummel);
  // Steht eine Mauer zu nah vor Glas, rückt sie hinaus, nötigenfalls weiter als 0.80 m, bis sie nicht mehr höher ist als ihr Abstand.
  for (const weit of [VOR_GLAS.licht + MAUER.dick / 2 + 0.03, 1.3, 1.7, 2.2, 2.7]) {
    const freiVor = haeuser.flatMap(h => (h.koerper.kote == null ? [] : glasFrei(h, achsenVon(h).inLandesnetz, roh, weit)));
    if (!freiVor.length) break;
    // Wo sie schon hinausgerückt ist und noch stört, nochmals weiter; die übrigen Fassaden bleiben, wie sie sind.
    const bleibt = (liste[0].freiVor ?? []).filter(f => !freiVor.some(n => Math.hypot(n.mitte[0] - f.mitte[0], n.mitte[1] - f.mitte[1]) < 1));
    liste[0] = { ...liste[0], freiVor: [...bleibt, ...freiVor] }; roh = rechne(stummel = []);
  }
  // Zwischen einer Mauer und dem Haus bleibt kein Spalt (mauer-haus.ts), solange dabei weniger davon übrig ist.
  const spalte = (m: Stuetzmauer[]) => haeuser.flatMap(h => (h.koerper.kote == null ? [] : spalteAmHaus(h, achsenVon(h).inLandesnetz, m).map(q => ({ h, q })))), lang = (s: ReturnType<typeof spalte>) => s.reduce((t, x) => t + x.q.b - x.q.a, 0);
  for (let n = 0, da = spalte(roh), mehr = 0; n < 7 && da.length; n++) {
    // Wo schon frei gehalten wird und die geglättete Linie der Mauer dem Haus doch zu nahe kommt, rückt sie weiter hinaus.
    const vor = mehr ? [{ ...liste[0], freiVor: (liste[0].freiVor ?? []).map(f => ({ ...f, laenge: f.laenge + 2 * mehr, tiefe: f.tiefe + 2 * mehr })) }, ...liste.slice(1)] : liste;
    const probe = da.reduce((l, x) => spaltSchliessen(x.h, achsenVon(x.h).inLandesnetz, x.q, l, g), vor), st: NonNullable<Graben['glatt']> = [], neu = stuetzmauern(haeuser[0].koerper, probe, g, zu, st), rest = spalte(neu);
    if (lang(rest) >= lang(da)) { if (mehr > 0.35 || !liste[0].freiVor?.length) break; mehr += 0.2; continue; }
    liste.splice(0, liste.length, ...probe); roh = neu; stummel = st; da = rest;
  }
  const land = v.baufeld.grundstueck, glatt = [...zuKlein(roh.filter(w => istRing(w) || !w.punkte.some(q => zurGrenze(q.p, land) < w.hoehe + MAUER.dick))), ...stummel];
  // Kurze, niedrige Mauerstücke im Garten werden zur Böschung (siebte Abnahme); was danach noch springt, bleibt Mauer. Wo bis zur Grenze kein Platz
  // für die Böschung ist, bleibt die Mauer (Uster: ein Parkfeld an der Grenze, 0.41 m über dem Nachbarn, stand mit 176 % da).
  if (glatt.length) liste[0] = { ...liste[0], glatt };
  let mauern = glatt.length ? rechne() : roh;
  // Ein Schlitz zwischen zwei Mauern wird aufgefüllt, solange dabei weniger davon bleibt; was bleibt, sperrt die Freigabe (aussenpruefung.ts).
  for (let n = 0, da = schlitze(mauern, SCHLITZ.fuellen); n < 3 && da.length; n++) {
    const vorher = liste[0].fuellen ?? [], fuellen = [...vorher, ...da.map(q => ({ mitte: q.mitte, r: q.licht / 2 + MAUER.dick + 0.25 }))], probe = [{ ...liste[0], fuellen }, ...liste.slice(1)], neu = stuetzmauern(haeuser[0].koerper, probe, g, zu), rest = schlitze(neu, SCHLITZ.fuellen);
    if (rest.length >= da.length) break;
    liste[0] = probe[0]; mauern = neu; da = rest;
  }
  // Bleibt daneben ein Loch von weniger als `KLEIN.ring` Weite zurück, ist es auch aufgefüllt: eine Mauer im Ring um eine Grube baut niemand.
  const ringe = mauern.filter(istRing);
  if (ringe.length) {
    const fuellen = [...(liste[0].fuellen ?? []), ...zuKlein(ringe).map(q => ({ mitte: q.mitte, r: q.r - 0.7 }))], probe = [{ ...liste[0], fuellen }, ...liste.slice(1)], neu = stuetzmauern(haeuser[0].koerper, probe, g, zu);
    if (neu.filter(istRing).length < ringe.length) { liste[0] = probe[0]; mauern = neu; }
  }
  liste[0] = { ...liste[0], mauern };
}

/** Grösste Abgrabung und Aufschüttung auf einer Linie (u, Höhe): wo und wie viel; nur ab `ERDARBEIT_AB`. */
export interface Erdarbeit { art: 'Abgrabung' | 'Aufschüttung' | 'Stützmauer'; u: number; mass: number; gewachsen: number; neu: number; wo?: TiefWo; /** So tief lässt die Bauordnung am Haus abgraben, Meter; fehlt: 1.00 m. */ tief?: number }
/** Tiefer als am Haus zulässig ist nur am Zugang zu einer Haustür gegraben oder in einer Böschung neben Weg, Zufahrt und Parkfeld. */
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
export const erdText = (q: Pick<Erdarbeit, 'art' | 'mass' | 'wo' | 'tief'>) => `${q.art}${q.art === 'Abgrabung' && q.mass > (q.tief ?? GRUBE.tief) + 0.005 && q.wo ? ` ${q.wo}` : ''} ${q.mass.toFixed(2)}`;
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
export function erdarbeiten(neu: [number, number][], gewachsen: [number, number][], drin: (u: number) => boolean = () => true, wo?: TiefWo[], tief?: number): Erdarbeit[] {
  const best: Partial<Record<'Abgrabung' | 'Aufschüttung', Erdarbeit>> = {};
  neu.forEach(([u, z], i) => {
    const d = z - gewachsen[i][1], art = d < 0 ? 'Abgrabung' as const : 'Aufschüttung' as const, mass = Math.abs(d);
    if (mass < ERDARBEIT_AB || !drin(u) || (best[art] && best[art]!.mass >= mass - 1e-9)) return;
    best[art] = { art, u, mass, gewachsen: gewachsen[i][1], neu: z, ...(wo ? { wo: wo[i] } : {}), ...(tief != null ? { tief } : {}) };
  });
  return Object.values(best).sort((a, b) => a.u - b.u);
}
