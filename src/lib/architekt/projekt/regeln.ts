/**
 * Was ein Grundriss einhalten muss, als Befunde mit Quelle. Harte Regeln
 * stehen im Gesetz oder in einer zitierten Norm: verletzt eine Wohnung eine
 * davon, gilt ihr Plan nicht, und die Belegung versucht es mit einem Zimmer
 * weniger. Weiche Regeln sind Empfehlungen und Annahmen: sie stehen als
 * Hinweis da.
 *
 * Fenster: so breit, wie die Wand es erlaubt (Leibung 0.30 m je Seite),
 * Höhe nach Raum (FENSTER_ORDNUNG, sprache.ts). Geprüft wird die
 * Fläche gegen 1/10 der Bodenfläche (§ 302 PBG).
 */
import { FENSTER_ORDNUNG } from './sprache';
import { wohnungPlatz } from './aussenplatz';
import { MASSE, Q, WEK_MIN, WEK_QUELLE } from './katalog';
import { KUECHE_KLEIN } from './kueche';
import { breite, tiefe } from './raum';
import { groesse } from './raeume';
import { saalAb, TEILEN_QUELLE } from './teilen';
import type { Befund, Fenster, Raum, Rechteck, Seite, Wohnung } from './typen';

/** Unter tausend ohne `toLocaleString`: die Suche schreibt zehntausend Befunde, die niemand liest. */
const de = (n: number, s = 1) => Math.abs(n) < 999 ? n.toFixed(s) : n.toLocaleString('de-CH', { minimumFractionDigits: s, maximumFractionDigits: s });
const EPS = 0.005;
/** Grösser wird kein Zimmer, m²; bis `hell`, wo sein Fenster mindestens `licht` der Bodenfläche hat (Annahme). */
export const ZIMMER_BIS = { m2: 24, hell: 28, licht: 0.15 } as const;
export const SAAL_REGEL = 'Wohnen höchstens anderthalbmal so gross wie üblich';
export const FENSTER_QUELLE = { art: 'Annahme' as const, text: 'Annahme: Fenster im Wohnen raumhoch 2.50 m (Kernzone 1.60 m), im Zimmer raumhoch oder 1.40 m je nach Oberfläche des Hauses, Breiten 0.90, 1.80, 2.70 und 3.60 m auf gemeinsamen Achsen, 0.30 m Leibung je Seite, im Bad 0.80 × 1.00 m' };

/** Setzt Fassaden und Fenster eines Raums: an jeder Kante, die auf dem Rand des Geschosses oder an einer Loggia liegt. */
export function fensterSetzen(r: Raum, band: Rechteck, loggien: Rechteck[], nord?: (s: Seite) => boolean, lochfenster = false): void {
  const fenster: Fenster[] = [];
  const seiten = new Set<Seite>();
  // Ein Wohnraum, der auch nach Osten, Süden oder Westen schaut, bekommt nach Norden nur ein Seitenfenster von 1.00 m:
  // das grosse Glas gehört auf die Sonnenseite (§ 301 PBG, nach Fensterfläche geprüft).
  const kanten: Seite[] = [];
  for (const t of r.teile) {
    if (Math.abs(t.y0 - band.y0) < EPS) kanten.push('hinten');
    if (Math.abs(t.y1 - band.y1) < EPS) kanten.push('vorn');
    if (Math.abs(t.x0 - band.x0) < EPS) kanten.push('anfang');
    if (Math.abs(t.x1 - band.x1) < EPS) kanten.push('ende');
  }
  const auchSonne = !!nord && (kanten.some(k => !nord(k)) || loggien.length > 0);
  const wohn = r.art === 'wohnen' || r.art === 'zimmer';
  const nass = r.art === 'bad' || r.art === 'dusche';
  const setzen = (a: [number, number], b: [number, number], seite: Seite | 'loggia', zu?: Seite, blick?: Seite) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (seite !== 'loggia') seiten.add(seite);
    let w = 0, h: number = MASSE.fensterHoehe;
    // Fassadenordnung (sprache.ts): Wohnen raumhoch mit Geländer, Zimmer mit Brüstung 0.90 m.
    // Zur Loggia ist jedes Glas eine Tür bis zum Boden, auch das eines Zimmers (Abnahme 25. Dezember: im Plan eine Schiebetür,
    // in der Ansicht 1.40 m hoch).
    if (wohn) { w = Math.min(len - 0.6, Math.max(1.4, len * (r.art === 'wohnen' ? 0.6 : 0.5))); h = seite === 'loggia' ? FENSTER_ORDNUNG.wohnen : r.art === 'wohnen' ? (lochfenster ? FENSTER_ORDNUNG.loch : FENSTER_ORDNUNG.wohnen) : FENSTER_ORDNUNG.zimmer; }
    if (wohn && auchSonne && seite !== 'loggia' && nord!(seite) && kanten.some(k => !nord!(k))) w = Math.min(len - 0.6, 1.0);
    else if (nass) { w = Math.min(0.8, len - 0.6); h = FENSTER_ORDNUNG.nass; }
    else if (r.art === 'treppenhaus') { w = Math.min(0.9, len - 0.6); h = seite === 'hinten' ? 0.8 : 1.2; }
    if (w < 0.6) return;
    const m = 0.5, t = w / len / 2;
    const p = (f: number): [number, number] => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    fenster.push({ a: p(m - t), b: p(m + t), seite, flaeche: w * h, ...(zu ? { zu, blick } : {}) });
  };
  for (const t of r.teile) {
    if (Math.abs(t.y0 - band.y0) < EPS) setzen([t.x0, t.y0], [t.x1, t.y0], 'hinten');
    if (Math.abs(t.y1 - band.y1) < EPS) setzen([t.x0, t.y1], [t.x1, t.y1], 'vorn');
    // Seitlich hat das Treppenhaus sein Fenster am Geschosspodest (vorn, 1.60 m), nicht hinter den Läufen.
    const s0 = r.art === 'treppenhaus' ? Math.max(t.y0, t.y1 - MASSE.vorplatz) : t.y0;
    if (Math.abs(t.x0 - band.x0) < EPS) setzen([t.x0, s0], [t.x0, t.y1], 'anfang');
    if (Math.abs(t.x1 - band.x1) < EPS) setzen([t.x1, s0], [t.x1, t.y1], 'ende');
    for (const l of loggien) {
      // Die Glaswand zur Loggia: die Kante des Raums an einer inneren Wand der Loggia (vorn, hinten oder über Eck an
      // der Seite), je gegenüber einer offenen Seite. `blick`: die Fassade, zu der die Loggia offen ist, die längste zuerst.
      const offen = loggiaOffen(l, band);
      const blick = offen[0] ?? 'vorn';
      const WL = MASSE.wandLeicht + EPS;
      const quer = t.x0 < l.x1 - EPS && t.x1 > l.x0 + EPS, laengs = t.y0 < l.y1 - EPS && t.y1 > l.y0 + EPS;
      if (offen.includes('vorn') && quer && l.y0 - t.y1 >= -EPS && l.y0 - t.y1 < WL) setzen([Math.max(t.x0, l.x0), l.y0], [Math.min(t.x1, l.x1), l.y0], 'loggia', 'vorn', blick);
      if (offen.includes('hinten') && quer && t.y0 - l.y1 >= -EPS && t.y0 - l.y1 < WL) setzen([Math.max(t.x0, l.x0), l.y1], [Math.min(t.x1, l.x1), l.y1], 'loggia', 'hinten', blick);
      if (offen.includes('ende') && laengs && l.x0 - t.x1 >= -EPS && l.x0 - t.x1 < WL) setzen([l.x0, Math.max(t.y0, l.y0)], [l.x0, Math.min(t.y1, l.y1)], 'loggia', 'ende', blick);
      if (offen.includes('anfang') && laengs && t.x0 - l.x1 >= -EPS && t.x0 - l.x1 < WL) setzen([l.x1, Math.max(t.y0, l.y0)], [l.x1, Math.min(t.y1, l.y1)], 'loggia', 'anfang', blick);
    }
  }
  r.fenster = fenster;
  r.fassaden = [...seiten];
}

/** Zu welchen Fassaden eine Loggia offen ist: die Kanten auf dem Rand des Geschosses, die längste zuerst. */
export function loggiaOffen(l: Rechteck, band: Rechteck): Seite[] {
  const aus: [Seite, number][] = [];
  if (Math.abs(l.y0 - band.y0) < EPS) aus.push(['hinten', l.x1 - l.x0]);
  if (Math.abs(l.y1 - band.y1) < EPS) aus.push(['vorn', l.x1 - l.x0]);
  if (Math.abs(l.x0 - band.x0) < EPS) aus.push(['anfang', l.y1 - l.y0]);
  if (Math.abs(l.x1 - band.x1) < EPS) aus.push(['ende', l.y1 - l.y0]);
  return aus.sort((a, b) => b[1] - a[1]).map(x => x[0]);
}

/** Himmelsrichtung eines Winkels (0 = Ost, Bogenmass) als Kürzel. */
export function himmel(winkel: number): string {
  const az = ((90 - (winkel * 180) / Math.PI) % 360 + 360) % 360;
  return ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'][Math.round(az / 45) % 8];
}
/** Ob ein Winkel zwischen Nordost und Nordwest liegt (§ 301 PBG). */
export function nordwaerts(winkel: number): boolean {
  const az = ((90 - (winkel * 180) / Math.PI) % 360 + 360) % 360;
  return az <= 45 + 1e-6 || az >= 315 - 1e-6;
}

/** Welcher Teil der Fensterfläche eines Raums nach Nordost bis Nordwest geht (0 bis 1); ein Raum ohne Fenster: 0. */
export function nordAnteil(r: Raum, winkel: (s: Seite) => number): number {
  // Die Loggia liegt an der Wohnseite: ihr Glas schaut wie die Wohnseite.
  const seite = (f: Fenster): Seite => (f.seite === 'loggia' ? f.blick ?? 'vorn' : f.seite);
  const summe = r.fenster.reduce((s, f) => s + f.flaeche, 0);
  if (!summe) return 0;
  return r.fenster.filter(f => nordwaerts(winkel(seite(f)))).reduce((s, f) => s + f.flaeche, 0) / summe;
}

const NORD_ANNAHME = { art: 'Annahme' as const, text: 'Annahme: Wohnräume nicht mehrheitlich nach Nordost bis Nordwest, wie in Zürich üblich; im Recht dieses Kantons nicht gelesen' };
const ZIMMER_QUELLE = { art: 'Annahme' as const, text: 'Annahme: Zimmer einer Wohnung ähnlich gross, das grösste höchstens 1.6-mal das kleinste (Jury, Praxis, nicht gelesen)' };

const kleinsteSeite = (r: Raum) => Math.min(...r.teile.map(t => Math.min(breite(t), tiefe(t))));

/**
 * Die Befunde einer Wohnung. `winkel` gibt zu jeder Seite die Richtung im Landesnetz; `kernzone`: § 301
 * erlaubt dort Abweichungen. `zuerich`: ausserhalb des Kantons gilt § 301 nicht, dort ist es ein Hinweis.
 */
export function befundeWohnung(w: Wohnung, winkel: (s: Seite) => number, kernzone = false, zuerich = true): Befund[] {
  const b: Befund[] = [];
  const wo = w.nr;
  const zimmer = w.raeume.filter(r => r.art === 'zimmer');
  const wek = w.raeume.find(r => r.art === 'wohnen');
  const wohnraeume = w.raeume.filter(r => r.art === 'zimmer' || r.art === 'wohnen');
  const klein = zimmer.length ? zimmer.reduce((a, r) => (r.m2 < a.m2 ? r : a)) : null;
  b.push({ regel: 'Zimmer mindestens 10 m²', hart: true, ok: !klein || klein.m2 >= 10 - 1e-6, ist: klein ? `kleinstes ${de(klein.m2)} m²` : 'keine Zimmer', soll: '≥ 10 m²', quelle: Q.zimmer, wo });
  const dunkel = wohnraeume.find(r => r.fenster.reduce((s, f) => s + f.flaeche, 0) < r.m2 / 10 - 1e-6);
  b.push({ regel: 'Fenster 1/10 der Bodenfläche', hart: true, ok: !dunkel, ist: dunkel ? `${dunkel.name} ${de(dunkel.fenster.reduce((s, f) => s + f.flaeche, 0))} m² Fenster für ${de(dunkel.m2)} m²` : 'jeder Wohn- und Schlafraum', soll: '≥ 1/10, ins Freie', quelle: Q.fenster, wo });
  const kueche = wek?.kueche ?? 0;
  // Die 6 m² gelten für Mehrzimmerwohnungen; für die Kleinwohnung mit 1.5 Zimmern genügen 4.5 m² (Annahme).
  const kuecheMin = w.zimmer < 2 ? KUECHE_KLEIN : 6;
  b.push({ regel: 'Küche mindestens 6 m²', hart: true, ok: kueche >= kuecheMin - 1e-6, ist: `${de(kueche)} m²`, soll: `≥ ${kuecheMin} m²`, quelle: Q.kueche, wo });
  const bad = w.raeume.find(r => r.art === 'bad');
  const badOk = !!bad && bad.teile.length === 1 && Math.max(breite(bad.teile[0]), tiefe(bad.teile[0])) >= MASSE.badBreite - 1e-6 && kleinsteSeite(bad) >= MASSE.badTiefe - 1e-6;
  b.push({ regel: 'Bad 2.50 × 1.80 m', hart: true, ok: badOk, ist: bad ? `${de(Math.max(breite(bad.teile[0]), tiefe(bad.teile[0])), 2)} × ${de(kleinsteSeite(bad), 2)} m` : 'kein Bad', soll: '≥ 2.50 × 1.80 m', quelle: Q.bad, wo });
  const gang = w.raeume.find(r => r.art === 'korridor');
  if (gang) b.push({ regel: 'Korridor 1.20 m', hart: true, ok: kleinsteSeite(gang) >= MASSE.korridor - 1e-6, ist: `${de(kleinsteSeite(gang), 2)} m`, soll: '≥ 1.20 m', quelle: Q.korridor, wo });
  // § 301: Fläche der Wohnräume, die nach Nordost bis Nordwest schauen. Ein Raum gilt als nördlich, wenn mehr als die
  // Hälfte seiner Fensterfläche dorthin geht (ein kleines Seitenfenster macht ein Nordzimmer nicht zum Südzimmer).
  const gesamt = wohnraeume.reduce((s, r) => s + r.m2, 0);
  const nord = wohnraeume.filter(r => nordAnteil(r, winkel) > 0.5 + 1e-6).reduce((s, r) => s + r.m2, 0);
  const anteil = gesamt ? nord / gesamt : 0;
  b.push({ regel: 'Wohnräume nicht mehrheitlich nach Norden', hart: !kernzone && zuerich, ok: anteil <= 0.5 + 1e-6, ist: `${de(anteil * 100, 0)} % nach Nordost bis Nordwest (nach Fensterfläche)`, soll: '≤ 50 %', quelle: zuerich ? Q.nord : NORD_ANNAHME, wo });
  if (wek) {
    const n = nordAnteil(wek, winkel);
    b.push({ regel: 'Wohnen/Essen/Küche nicht nur nach Norden', hart: false, ok: n < 1 - 1e-6, ist: `${de(n * 100, 0)} % der Fensterfläche nach Nordost bis Nordwest`, soll: 'auch Fenster nach Osten, Süden oder Westen', quelle: zuerich ? Q.nord : NORD_ANNAHME, wo });
  }
  b.push({ regel: 'Fluchtweg in der Wohnung', hart: true, ok: w.fluchtweg <= 35 + 1e-6, ist: `${de(w.fluchtweg)} m`, soll: '≤ 35 m', quelle: Q.fluchtweg, wo });
  const wekMin = WEK_MIN[Math.min(5.5, w.zimmer)] ?? 36;
  // Das Entrée ist aus dem Wohnen geschnitten (vorraum.ts): es zählt mit, sonst verlöre die Wohnung dafür ein Zimmer.
  const entree = w.raeume.filter(r => r.name === 'Entrée').reduce((s, r) => s + r.m2, 0);
  // Mehr als 15 % unter der Fläche für Wohnen/Essen/Küche: der Plan gilt nicht, die Belegung versucht ein Zimmer weniger.
  if (wek) b.push({ regel: 'Wohnen/Essen/Küche höchstens 15 % zu klein', hart: true, ok: wek.m2 + entree >= wekMin * 0.85 - 1e-6, ist: `${de(wek.m2)} m²${entree ? ` und Entrée ${de(entree)} m²` : ''}`, soll: `≥ ${de(wekMin * 0.85)} m² (85 % von ${wekMin})`, quelle: WEK_QUELLE, wo });
  // Ein Schlafzimmer von 32 m² mit gerade einem Zehntel Fenster ist keines (Abnahme 25. Dezember, Lachen).
  const licht = (r: Raum) => r.fenster.reduce((s, f) => s + f.flaeche, 0) / r.m2;
  const zuGross = zimmer.find(r => r.m2 > ZIMMER_BIS.hell + 1e-6 || (r.m2 > ZIMMER_BIS.m2 + 1e-6 && licht(r) < ZIMMER_BIS.licht));
  b.push({ regel: 'Zimmer nicht zu gross', hart: true, ok: !zuGross, ist: zuGross ? `${de(zuGross.m2)} m² mit ${de(licht(zuGross) * 100, 0)} % Fenster` : 'jedes Zimmer', soll: `≤ ${ZIMMER_BIS.m2} m², bis ${ZIMMER_BIS.hell} m² mit mindestens ${ZIMMER_BIS.licht * 100} % Fenster`, quelle: { art: 'Annahme', text: 'Annahme: ein Schlafzimmer höchstens 24 m², hell bis 28 m²; grösser ist es schlecht möbliert und tief im Haus dunkel (Praxis, nicht gelesen)' }, wo });
  // Die andere Grenze (Abnahme 25. Dezember, Kloten: 151 bis 182 m² Wohnen in 4.5 bis 6.5 Zimmern, ohne Warnung empfohlen).
  if (wek) b.push({ regel: SAAL_REGEL, hart: true, ok: wek.m2 <= saalAb(w.zimmer) + 1e-6, ist: `${de(wek.m2)} m² in ${de(w.zimmer)} Zimmern`, soll: `≤ ${de(saalAb(w.zimmer))} m² (anderthalbmal ${de(saalAb(w.zimmer) / 1.5, 0)})`, quelle: { art: 'Annahme', text: TEILEN_QUELLE }, wo });
  // Weich.
  if (wek) b.push({ regel: 'Wohnen/Essen/Küche', hart: false, ok: wek.m2 >= wekMin - 1e-6, ist: `${de(wek.m2)} m²`, soll: `≥ ${wekMin} m²`, quelle: WEK_QUELLE, wo });
  if (zimmer.length >= 2) {
    const gr = Math.max(...zimmer.map(r => r.m2)), kl = Math.min(...zimmer.map(r => r.m2));
    b.push({ regel: 'Zimmer ähnlich gross', hart: false, ok: gr <= 1.6 * kl + 1e-6, ist: `${de(gr)} gegen ${de(kl)} m²`, soll: 'grösstes ≤ 1.6 × kleinstes', quelle: ZIMMER_QUELLE, wo });
  }
  if (w.zimmer >= 4.5) {
    // Ein zweites Bad (im Trakt) ist mehr als ein WC.
    const wc = w.raeume.filter(r => r.art === 'dusche' || (r.art === 'bad' && r !== bad));
    b.push({ regel: 'Bad und separates WC ab 4.5 Zimmern', hart: false, ok: wc.length > 0, ist: wc.length ? wc.map(r => `${r.name} ${de(r.m2)} m²`).join(', ') : 'nur ein Bad', soll: 'Bad und Dusche/WC oder WC', quelle: Q.dusche, wo });
  }
  const innen = w.raeume.filter(r => (r.art === 'bad' || r.art === 'dusche') && !r.fenster.length);
  if (innen.length) b.push({ regel: 'Innen liegende Nasszelle', hart: false, ok: true, ist: `${innen.map(r => r.name).join(', ')}: mechanisch entlüftet (Annahme)`, soll: 'Fenster oder Abluft über Dach', quelle: { art: 'Annahme', text: 'Annahme: innen liegende Nasszellen mit mechanischer Abluft über die Steigzone (Praxis, nicht gelesen)' }, wo });
  if (zimmer.length) {
    const gross = zimmer.some(r => r.m2 >= 14 - 1e-6 && kleinsteSeite(r) >= 3 - 1e-6);
    const alle12 = zimmer.every(r => r.m2 >= 12 - 1e-6);
    b.push({ regel: 'Ein Zimmer 14 m², weitere 12 m²', hart: false, ok: gross && alle12, ist: `${zimmer.map(r => de(r.m2)).join(', ')} m²`, soll: '14 m² (3.00 × 4.00), sonst 12 m²', quelle: Q.zimmer14, wo });
  }
  // Was gezeichnet ist (aussenplatz.ts), nicht was das Geschoss vermuten lässt.
  const ap = w.aussenplatz, amWohnen = !!wek?.fenster.some(f => f.tuer);
  b.push({ regel: 'Privater Aussenraum', hart: false, ok: !!ap && amWohnen, ist: ap ? `${wohnungPlatz(w)} ${de(ap.m2)} m²${amWohnen ? '' : ' vor einem Zimmer, nicht am Wohnen'}` : 'keiner', soll: 'am Wohnen, ≥ 1.40 m tief, 3 bis 6 m²', quelle: Q.aussenraum, wo });
  const g = groesse(w.zimmer - 1.5);
  b.push({ regel: 'Wohnungsgrösse', hart: false, ok: w.hnf >= g.von - 1e-6 && w.hnf <= g.bis + 1e-6, ist: `${de(w.hnf)} m² für ${de(w.zimmer)} Zimmer`, soll: `${g.von} bis ${g.bis} m²`, quelle: Q.flaechenMarkt, wo });
  return b;
}
