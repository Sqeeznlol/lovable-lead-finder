/**
 * Das Bauprojekt: aus jedem Haus der gewählten Variante Grundrisse je
 * Geschoss, mit Treppenhaus, Lift und Wohnungen, Wohnungsliste,
 * Flächen nach SIA 416 und Befunden mit Quelle (Stufe 3, docs/smart-architekt.md).
 *
 * Gerechnet wird im Achssystem des Hauses (typen.ts); ins Landesnetz geht
 * es nur über `inLandesnetz`. Die Rechnung läuft im Worker der Studie.
 *
 * Grenzen: die Häuser der Studie sind Rechtecke, die Wohnungen
 * durchgesteckt oder einbündig; Winkelhäuser, Laubengänge und Dreispänner
 * kennt das Projekt noch nicht. Es ersetzt kein Baugesuch.
 */
import { stuetzenSetzen } from './balkonstuetzen';
import { kleiderSetzen } from './kleid';
import { laedenPruefen } from './ansicht';
import { architektursprache, dachWahlJeHaus, gruppenVon } from './sprache';
import { balkon, doppelteWeg, loggia, loggiaSchneiden, platzText, sitzplatz, terrasse, TERRASSE_MIN, type PlatzOrt } from './aussenplatz';
import { begehbarBefund, wegeImHaus, wohnungBegehbar } from './begehbar';
import { DURCHGANG_MIT_WAND, durchgang, eingaengeVon, eingangPodest, eingangStirn, eingangTuer, schwelleVon, VOR_TUER, vorEingang, vorTuer } from './eingang';
import { badTuerVersetzen, kuecheStellen, zeileLaenge, zeileSoll, ZEILE_QUELLE } from './kueche';
import { entreeSetzen, ENTREE_QUELLE, wcSetzen } from './vorraum';
import { aufbauBreite, QUERGIEBEL, dachFenster, dachraum, dgInnen, einschnittSetzen, giebelOben, giebelSeiten, DG, DG_QUELLE, kopieBelegung, lichtBei, LUKARNE, hochVon, neueBelegung, quergiebelSetzen, SCHACHTKOPF, STEHHOEHE, traufSeiten, vonTraufe } from './dachgeschoss';
import { dachPlaene, WERT } from './dachplan';
import { schneidet, tuerRechteck } from './raster';
import { gangVon, tiefTeilen, type Zone } from './tiefhaus';
import { gebaeudeVon, hausName, namenZusammen } from './namen';
import { istHalb, fugeMit, gaesteVon, ganzeWohnungen, imWirt, insHaus, istGast, istTrakt, istWirt, podestFuer, punktAn, stirnFuge, trakteVon, treppenVon, wandAn, wirtVon, wohnungenIn, wohnungenJeTreppe } from './gast';
import { traktPlaene, tuerInDenTrakt, type TraktPlan, type TraktTuer } from './trakt';
import { kleinwohnung, saalAb, TEILEN_QUELLE, wohnenTeilen, WOHNEN_MAX, WOHNUNG_GROSS, WOHNUNG_MAX } from './teilen';
import type { Hausform } from './hausform';
import { DACHRAND, hoeheNachRecht, hoeheWoher, messweise, tiefstesGelaende } from './hoehe';
import { hausFensterSetzen } from './hausfenster';
import { erdeAmEingang } from './erde-eingang';
import { estrichZugang } from './estrich';
import { mauernVon } from './stuetzmauer';
import { dachplaeneSetzen } from './bauteile';
import { ausstattung, moebelBefund, moebelStellen } from './moebel';
import { enthaelt, flaecheMass, gemeinsam, ohne, vereint, type Flaeche, type Punkt } from '@/lib/architekt/geometrie';
import { HANG, hauptseiteFuer, VOLUMEN_ANNAHMEN } from '@/lib/architekt/volumen';
import type { Annahme, Baukoerper, Baurecht, Geschoss, Variante } from '@/lib/architekt/typen';
import { belegen } from './belegung';
import { abgrabungAmZugang, boeschungTief, gelaendeGestalten, grubeAmHaus } from './gelaende-neu';
import { bruestungAmHang, ganzImErdreich, glasBefund, glasUnterErde, loggienFrei, offenVor } from './glas-gelaende';
import { schnittAStelle, schnittBStelle } from './schnitt-b';
import { aussenraum } from './aussen';
import { RAMPE } from './garage';
import { gelaendeAmHaus, GRUBE, hangUnterHaus, himmelsrichtung, nachNorden, sonnenAnteil, winkelZwischen, zurStrasse } from './ort';
import { KERN_BREITE, KERN_BREITE_OHNE_LIFT, LIFT_AB_WOHNUNGEN, MASSE, MASSE_QUELLE, MIX_QUELLE, Q, WEK_MIN, WEK_QUELLE, kantonsRecht } from './katalog';
import { kern, kernRaeume, steigungenFuer, treppenloch } from './kern';
import { musterFuer, planeWohnung, type Lage, type WohnungsPlan } from './raeume';
import { nischenTrennen, ring, ringe, raum, rechteckM2, umrisseSetzen } from './raum';
import { befundeWohnung, SAAL_REGEL, FENSTER_QUELLE, fensterSetzen, himmel, loggiaOffen, nordwaerts } from './regeln';
import type { Bauprojekt, Befund, Flaechen, Grundriss, Haus, Hauseingang, Kern, ProjektErgebnis, Quelle, Raum, Rechteck, Seite, Tuer, Wohnung, Dachraum } from './typen';

export type { Bauprojekt, ProjektErgebnis } from './typen';

const de = (n: number, s = 0) => n.toLocaleString('de-CH', { maximumFractionDigits: s });
const BUCHSTABEN = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
/** Name des Geschosses unter dem Schrägdach; in der Volumenstudie steht dort das Attika. */
export const DACHGESCHOSS = 'Dachgeschoss';
/** Der Raum des Hauses im Erdgeschoss vor dem Treppenhaus, wo ihn keine Wohnung nimmt. */
export const VELORAUM = 'Velos und Kinderwagen (Haus)';
/** Ein Fenster in der Wohnseite für einen Raum des Hauses: 0.90 m breit, 1.20 m hoch (Annahme). */
const hausFenster = (r: Rechteck, band: Rechteck): Raum['fenster'] => (Math.abs(r.y1 - band.y1) < 0.01 ? [{ a: [(r.x0 + r.x1) / 2 - 0.45, r.y1], b: [(r.x0 + r.x1) / 2 + 0.45, r.y1], seite: 'vorn', flaeche: 1.08 }] : []);
/** Tiefe von der inneren Rückwand bis zur Vorderkante des Treppenhauses: Zimmer 3.94, Wand, Korridor 1.20. */
export const KERN_TIEFE = MASSE.zimmerTiefe + MASSE.wandLeicht + MASSE.korridor;

export const kurzName = (g: Pick<Geschoss, 'art' | 'name'>) =>
  g.art === 'attika' ? (g.name === DACHGESCHOSS ? 'DG' : 'Attika') : g.art === 'unter' ? 'UG' : g.name === 'Erdgeschoss' ? 'EG' : g.name.replace('. Obergeschoss', '.OG');

/** Das Achssystem eines Hauses: Wohnseite, Richtung entlang x, und der Weg ins Landesnetz. */
export function achsen(k: Pick<Baukoerper, 'mitte' | 'laenge' | 'tiefe' | 'richtung' | 'vorn'>) {
  // Die Wohnseite, wie der Ort sie bestimmt hat (projekt/ort.ts); ohne Ort die Längsseite, die mehr nach Süden schaut.
  const vorn = k.vorn ?? hauptseiteFuer(k.richtung);
  const ex: Punkt = [Math.cos(vorn + Math.PI / 2), Math.sin(vorn + Math.PI / 2)];
  const ey: Punkt = [Math.cos(vorn), Math.sin(vorn)];
  const inLandesnetz = ([x, y]: Punkt): Punkt => [k.mitte[0] + (x - k.laenge / 2) * ex[0] + (y - k.tiefe / 2) * ey[0], k.mitte[1] + (x - k.laenge / 2) * ex[1] + (y - k.tiefe / 2) * ey[1]];
  const winkel = (s: Seite) => (s === 'vorn' ? vorn : s === 'hinten' ? vorn + Math.PI : s === 'ende' ? vorn + Math.PI / 2 : vorn - Math.PI / 2);
  return { vorn, ex, ey, inLandesnetz, winkel };
}

/** Fläche, für die kein Grundriss aufging, m²; ab welchem Anteil der Hauptnutzfläche sie zählt (Annahme). */
export const UNGEPLANT = 0.05;
export const ungeplant = (p: Pick<Bauprojekt, 'haeuser'>) => p.haeuser.reduce((s, h) => s + h.grundrisse.reduce((t, g) => t + g.frei.reduce((u, r) => u + (r.name === 'nicht geplant' ? r.m2 : 0), 0), 0), 0);

/**
 * Vollgeschosse ohne Wohnung und Felder ohne Grundriss, zusammen über `UNGEPLANT` der Hauptnutzfläche, je ein Satzteil (sechste Abnahme,
 * 26. Dezember: ein empfohlenes Haus mit 208 m² «nicht geplant» im Erdgeschoss, daneben «keine verletzte Regel»).
 */
export function leereGeschosse(haeuser: Haus[]): string[] {
  const hnf = haeuser.reduce((s, h) => s + h.grundrisse.reduce((t, g) => t + g.wohnungen.reduce((u, x) => u + x.hnf, 0), 0), 0), viel = ungeplant({ haeuser }) > UNGEPLANT * hnf;
  return haeuser.flatMap(h => h.grundrisse.flatMap(g => {
    const m2 = ungeplant({ haeuser: [{ ...h, grundrisse: [g] }] }), ohneWohnung = g.geschoss.art === 'voll' && !g.wohnungen.length;
    return ohneWohnung ? [`${h.name}, ${g.kurz}: keine Wohnung${m2 ? `, ${de(m2)} m² nicht geplant` : ''}`] : viel && m2 > 0.5 ? [`${h.name}, ${g.kurz}: ${de(m2)} m² nicht geplant`] : [];
  }));
}

/** In welcher Reihenfolge Haupthaus und Flügel ihre Grundrisse versuchen (raeume.ts). */
const GAST_MUSTER = ['korridor', 'ohne', 'laerm', 'einbuendig'] as const;

const alsFlaeche = (r: Rechteck): Flaeche => [[ring(r)]];
const r3 = (n: number) => Math.round(n * 1000) / 1000;
/** So viele Lagen der Räume eines Trakts versucht ein Haus (Zahl, Bad und Tür verschieden, trakt.ts), und von so vielen, die aufgehen, gilt die beste. */
const TRAKT_LAGEN = 14, TRAKT_GENUG = 2, TRAKT_GROSS = 4;

/** Warum es für ein Haus der Quartiererhaltungszone kein Projekt aus Rechtecken gibt (plan.ts ersetzt den Satz durch das Ergebnis von zeile.ts). */
export const ZEILE_GRUND = 'Das Haus füllt seine Hülle in der Zeile; Grundrisse aus Rechtecken wären ein anderes Haus als das gerechnete.';

/**
 * Vor dem Sockel am Hang wird der Vorplatz bis zum Boden aufgeschüttet, höchstens HANG.aufschuetten (volumen.ts): so
 * weit gilt das Gelände dort als eben.
 */
const sockelBoden = (o: PlatzOrt) => (p: Punkt) => { const z = o.gelaende(p); return z < 0 && z >= -HANG.aufschuetten ? 0 : z; };

/** Das Bauprojekt zu einer Variante der Studie. */
/**
 * Wie ein Szenario das Projekt anders plant (szenarien.ts): Dicke der Aussenwand aus ihrem Aufbau (wand.ts), der
 * Wohnungsmix, nach dem die Breiten gewählt werden, und ob die Muster des Orts (über Eck, Nebenraumschicht) gelten.
 */
export interface ProjektWahl {
  wand?: number;
  mix?: Record<number, number>;
  /** Wie stark der Mix gegen die passende Grösse zählt (Vorgabe 0.5, belegung.ts). */
  mixGewicht?: number;
  /** Höchstens so viele Zimmer je Wohnung (z. B. 3.5). */
  zimmerMax?: number;
  ohneOrtMuster?: boolean;
  /** Was ein Treppenhaus in der Belegung kostet (Vorgabe 0.3): tiefer gibt mehr, kleinere Wohnungen. */
  kernKosten?: number;
  /** Nur geschätzt (formen-wahl.ts): neben einem Trakt gilt die erste Lage, die aufgeht, statt der besseren von zweien. */
  probe?: boolean;
  /** Bei einer Probe: für so viele Vollgeschosse steht das eine, das geplant wird. Neben einem Trakt zählen die Wohnungen danach, ob das Haus einen Lift braucht. */
  geschosse?: number;
}

export function bauprojekt(v: Variante, recht?: Pick<Baurecht, 'zone' | 'kuerzel'> & Partial<Pick<Baurecht, 'gemeinde' | 'grundabstand' | 'dachgeschosse' | 'dachaufbau' | 'attikaaufbau' | 'vollgeschosse' | 'hoehe' | 'hoeheNach' | 'dachhoehe' | 'dachneigung' | 'fassung' | 'abstaendeGelesen' | 'ueberbauung'>> & { kanton?: string; /** Hausform aus der Umgebung (hausform.ts); ohne: Annahme nach Zone. */ hausform?: Hausform | null }, wahl: ProjektWahl = {}): ProjektErgebnis {
  // Wo die Geschosse dem Baufeld folgen (Zonen ohne Ziffer, huelle-q.ts), zeichnet zeile.ts das gerechnete Haus. Bis zum
  // 24. Dezember entstand hier ein Rechteck darin: ein anderes Haus als das gerechnete.
  if (v.planKoerper) return { variante: v.art, grund: ZEILE_GRUND };
  // Ein Trakt Stirn an Stirn hat dieselbe Wohnseite wie die Wohnung, zu der er gehört: hinten und vorn heissen in beiden dasselbe.
  if (v.koerper.some(istTrakt)) v = { ...v, koerper: v.koerper.map(k => { const w = istTrakt(k) ? wirtVon(k, v.koerper) : undefined; return w && Math.abs(Math.sin(k.richtung - w.richtung)) < 0.01 ? { ...k, vorn: achsen(w).vorn } : k; }) };
  const kr = kantonsRecht(recht?.kanton);
  const kernzone = !!recht && /kern|zentrum/i.test(`${recht.zone} ${recht.kuerzel}`);
  // Lochfenster nur, wo die Fassade sie hat (sprache.ts: Kernzone), nicht im Zentrum.
  const lochfenster = !!recht && /kern/i.test(`${recht.zone} ${recht.kuerzel}`);
  const haeuser: Haus[] = [];
  const offen: string[] = [];
  const befundeAlle: Befund[] = [];
  // Nie dünner als die Wand der Volumenstudie: sonst läge mehr Fläche innerhalb der Aussenwand, als die Ziffer erlaubt.
  const w = Math.max(VOLUMEN_ANNAHMEN.wand, wahl.wand ?? VOLUMEN_ANNAHMEN.wand);

  // Das Dach steht vor dem Grundriss fest: unter dem Schrägdach sind die Räume so breit, wie die Schräge sie lässt.
  const daecher = dachWahlJeHaus(v.koerper, recht ?? null, recht?.hausform ?? null), dachJeHaus: typeof daecher = [];

  /**
   * Plant ein Haus. `form`: ein Haupthaus mit Flügeln oder ein Flügel ohne Treppenhaus (gast.ts): was das eine vom anderen braucht, Lift und
   * Dachgeschoss, entscheidet dann `planeTreppe` für beide zusammen.
   */
  type Form = { ohneOben?: boolean; lift?: boolean; liftInsDach?: boolean; imAttika?: AttikaKern; /** Nur beim Haupthaus: seine fertigen Flügel, deren Türen es auf seinem Podest zeichnet. */ gaeste?: Haus[] };
  /** `trakte`: die Teile, die zu Wohnungen dieses Hauses gehören, mit ihrer Nummer in `v.koerper`. */
  interface Geplant { haus: Haus | null; offenH: string[]; befundeH: Befund[]; trakte?: [number, Haus][] }
  /**
   * Ein Haus mit Trakten plant sie mit: je Trakt gelten die Lagen seiner Räume der Reihe nach, bis in jedem Vollgeschoss eine Wohnung dazu aufgeht. Ohne Trakt
   * ist es `planeAllein`.
   */
  function planeKoerper(hi: number, form?: Form): Geplant {
    const k0 = v.koerper[hi], zu = trakteVon(k0, v.koerper);
    if (!zu.length) return planeAllein(hi, form, []);
    const plaene = zu.map(o => traktTeile(v.koerper.indexOf(o), k0)), hnf = (h: Haus) => h.grundrisse.reduce((s, g) => s + g.wohnungen.reduce((t, x) => t + x.hnf, 0), 0);
    const fehlt = plaene.find((p): p is { grund: string } => 'grund' in p);
    if (fehlt) return { haus: null, offenH: [fehlt.grund], befundeH: [] };
    const gut = plaene as Exclude<(typeof plaene)[number], { grund: string }>[];
    let best: (Geplant & { wert: number }) | null = null, letzte: Geplant | null = null, gehen = 0, gross = 0;
    for (let nr = 0; nr < TRAKT_LAGEN && gehen < (wahl.probe ? 1 : TRAKT_GENUG) && gross < TRAKT_GROSS; nr++) {
      const lagen = gut.map(p => p[Math.min(nr, p.length - 1)]);
      if (nr && lagen.every((x, i) => x === gut[i][Math.min(nr - 1, gut[i].length - 1)])) break;
      const e = planeAllein(hi, form, lagen);
      letzte ??= e;
      if (!e.haus) continue;
      // Ohne Wohnung nebenan gehören die Zimmer niemandem: dann gilt diese Lage nicht.
      const h = e.haus, trakte = lagen.map((x): [number, Haus] => [v.koerper.indexOf(x.k), x.haus(h)]);
      if (trakte.some(([, t]) => t.grundrisse.some(g => g.geschoss.art === 'voll' && !g.wohnungen.length))) { letzte = { haus: null, offenH: [`${h.name}: neben dem Trakt geht keine Wohnung auf, die seine Zimmer mitnimmt.`], befundeH: [] }; continue; }
      // Eine Wohnung über 150 m² sucht niemand (teilen.ts): dann gilt diese Lage nur, wenn keine der nächsten eine kleinere gibt.
      const zuGross = ganzeWohnungen([h, ...trakte.map(([, t]) => t)]).some(x => x.trakt && x.hnf > WOHNUNG_GROSS + 0.5);
      if (zuGross) gross++; else gehen++;
      const wert = hnf(h) + trakte.reduce((s, [, t]) => s + hnf(t), 0) - (zuGross ? 1000 : 0) - lagen.reduce((s, x) => s + x.kostet, 0);
      if (!best || wert > best.wert + 1e-6) best = { ...e, trakte, wert };
    }
    return best ?? letzte!;
  }
  /** Das neue Gelände an einem Haus: schon abgegraben, soweit es am Haus zulässig ist. */
  function bodenAm(k: Baukoerper, netz: (p: Punkt) => Punkt, egBoden: number) {
    const gegraben = !k.graben && grubeAmHaus({ koerper: k }, netz, egBoden, v.ort?.gelaende, v.baufeld.grundstueck) === 'ganz' ? { ...k, graben: [{ mitte: k.mitte, laenge: k.laenge, tiefe: k.tiefe, richtung: k.richtung, boden: k.kote! + egBoden, ...(k.abgraben != null ? { tief: k.abgraben } : {}) }] } : k;
    return gelaendeAmHaus(gegraben, v.ort?.gelaende);
  }
  /** Der Raum unter dem Satteldach eines Hauses, so hoch, wie es die zulässige Höhe lässt; null: Estrich. */
  const dachraumFuer = (k: Baukoerper, dachart: NonNullable<(typeof daecher)[number]>, art: 'sattel' | 'walm', walmEnden: [boolean, boolean], quer = false) => dachraum({ neigung: dachart.neigung, art, ...(quer ? { quer: true } : {}), walmEnden, laenge: k.laenge, tiefe: k.tiefe, raumhoehe: kernzone ? 2.3 : 2.4,
    // Gemessen wird ab dem tiefsten gewachsenen Gelände rund um das Haus (hoehe.ts), am Hang also talseitig.
    kniestockMax: recht?.hoehe && recht.hoehe.name !== 'Gesamthöhe' ? Math.max(0, recht.hoehe.wert - Math.max(...k.geschosse.filter(g => g.art === 'voll').map(g => g.bis)) + Math.min(0, tiefstesGelaende(k, v.ort?.gelaende).z)) : null });
  /** Was ein Trakt in einem Geschoss an die Wohnung nebenan abgibt; `haus`: sein Name, `tuer`: seine Tür im Haus der Wohnung, `weit`: der weiteste Weg von der Fuge, Meter. */
  interface TraktGeschoss { g: Geschoss; haus: string; tuer: TraktTuer; abStirn: number; plan: TraktPlan; hnf: number; /** Bad oder Dusche im Trakt: das separate WC der Wohnung (ab 4.5 Zimmern). */ nass: boolean; /** Seine Räume mit den Seiten, wie sie im Haus der Wohnung heissen: für die Regeln nach Himmelsrichtung. */ imWirt: Raum[]; weit: number }
  interface TraktTeil { k: Baukoerper; /** Was seine Zimmer am Ort kosten, m² (`amOrt`). */ kostet: number; /** Die Tür in den Vollgeschossen und im Keller, im Haus der Wohnung; `ende`: an welchem Ende ihre Wohnung liegt. */ tuer: TraktTuer; ende: 'anfang' | 'ende'; /** Je Geschoss eine Lage, unter dem Dach mehrere zur Wahl. */ je: TraktGeschoss[]; /** Sein Haus, sobald die Wohnungen nebenan stehen. */ haus: (wirt: Haus) => Haus }
  /** Die Lagen der Räume eines Trakts, die in jedem Vollgeschoss aufgehen, die beste zuerst (trakt.ts). Unter seinem Satteldach liegen Zimmer der Wohnung im Dach nebenan, wo sie Platz haben, sonst Estrich. */
  function traktTeile(ti: number, wirt: Baukoerper): TraktTeil[] | { grund: string } {
    const k = v.koerper[ti], name = hausName(v.koerper, ti), L = k.laenge, T = k.tiefe, dachart = daecher[ti];
    const gast = istGast(wirt) ? podestFuer(wirt, v.koerper, w) : null, korridor = (gast ? gast.vorplatz[1] : w + KERN_TIEFE) - MASSE.korridor / 2;
    const f = stirnFuge(k, wirt), fw = fugeMit(wirt, k);
    if (!f || !fw) return { grund: `${name}: liegt nicht mit einer Stirn an der Wohnung, zu der er gehört.` };
    // An einer Längsseite (Winkel) gehört er zur Wohnung an dem Ende, das näher liegt.
    const quer = fw.seite === 'vorn' || fw.seite === 'hinten', ende = quer ? ((fw.von + fw.bis) / 2 < wirt.laenge / 2 ? 'anfang' as const : 'ende' as const) : fw.seite as 'anfang' | 'ende';
    const { inLandesnetz, winkel, vorn } = achsen(k), insTrakt = insHaus(k), vomWirt = achsen(wirt).inLandesnetz;
    const voll: Rechteck = { x0: w, y0: w, x1: L - w, y1: T - w }, s = f.seite === 'anfang' ? 1 as const : -1 as const, wandTuer: [number, number] = s === 1 ? [0, w] : [L - w, L];
    const fugenK = fugenVon(k, v.koerper.filter(o => o !== k)), egBoden = k.geschosse.find(x => x.name === 'Erdgeschoss')?.von ?? 0, boden = bodenAm(k, inLandesnetz, egBoden);
    const tuer = (bei: number): Tuer => ({ achse: 'y', bei: r3(bei), wand: wandTuer, breite: MASSE.tuer, auf: s });
    /** Höhen der Tür, im Haus der Wohnung und im Trakt: am Korridor der Wohnung, oder weiter vorn, wo ihr Wohnen bis an die Fuge reicht. */
    const tuerlagen = (ab: number, schritt: number) => { const aus: { y: number; bei: number }[] = []; for (let y = quer ? w + MASSE.tuer / 2 + 0.05 : ab; y < (quer ? wirt.laenge : wirt.tiefe) - w - MASSE.tuer / 2 - 0.05; y += schritt) { const bei = insTrakt(vomWirt(punktAn(wirt, fw.seite, y)))[1]; if (bei - MASSE.tuer / 2 >= f.von + 0.05 && bei + MASSE.tuer / 2 <= f.bis - 0.05) aus.push({ y, bei }); } return aus; };
    const wirtWinkel = achsen(wirt).winkel, seiteImWirt = (x: Seite): Seite => (['vorn', 'hinten', 'anfang', 'ende'] as Seite[]).reduce((a, b) => (Math.cos(wirtWinkel(b) - winkel(x)) > Math.cos(wirtWinkel(a) - winkel(x)) ? b : a));
    const geschossMit = (g: Geschoss, p: TraktPlan, bei: number, y: number, band: Rechteck, dg: Dachraum | null): TraktGeschoss | null => {
      const raeume = p.raeume.map(r => ({ ...r })), hier = { L, T, netz: inLandesnetz, gelaende: (q: Punkt) => boden(q) + egBoden - g.von }, bel = neueBelegung(L, recht?.dachaufbau?.wert);
      for (const r of raeume) {
        // Ein Gang an der Fassade hat ein Fenster wie ein Zimmer: sonst stünde dort eine blinde Wand (so gesehen in Stäfa, zum See hin).
        const wie: Raum = r.art === 'korridor' ? { ...r, art: 'zimmer' } : r;
        fensterSetzen(wie, band, [], sd => nordwaerts(winkel(sd)), lochfenster); ohneFuge(wie, fugenK); doppelteWeg(wie);
        r.fenster = wie.fenster; r.fassaden = wie.fassaden;
        if (dg) dachFenster(r, dg, band, { laenge: L, tiefe: T }, bel, { vorn: [], hinten: [] }, fugenK); else bruestungAmHang(r, hier, g.bis - g.von);
      }
      // Jedes Zimmer hat sein Licht, auch neben der Fuge und am Hang; sonst gilt diese Lage nicht.
      if (raeume.some(r => r.art === 'zimmer' && r.fenster.reduce((t, x) => t + x.flaeche, 0) < r.m2 / 10 - 1e-6)) return null;
      return { g, haus: name, tuer: { seite: fw.seite, bei: y }, abStirn: ende === 'ende' ? wirt.laenge - w - y : y - w, plan: { ...p, raeume, tueren: p.tueren.map(t => ({ ...t })) }, hnf: raeume.filter(r => r.flaechenart === 'HNF').reduce((t, r) => t + r.m2, 0), nass: raeume.some(r => r.art === 'bad' || r.art === 'dusche'), imWirt: raeume.map(r => ({ ...r, fassaden: r.fassaden.map(seiteImWirt), fenster: r.fenster.map(x => ({ ...x, seite: x.seite === 'loggia' ? x.seite : seiteImWirt(x.seite) })) })), weit: Math.max(...raeume.flatMap(r => r.teile.flatMap(ring)).map(e => Math.hypot(e[0] - (s === 1 ? 0 : L), e[1] - bei))) };
    };
    /** Was eine Lage am Ort kostet, m² Hauptnutzfläche: jedes Zimmer, das nur nach Norden oder nur zur Strasse schaut, je drei (Annahme, wie bei den Wohnungen). */
    const amOrt = (p: TraktPlan, band: Rechteck) => p.raeume.filter(r => r.art === 'zimmer').reduce((t, r) => {
      const an = (['vorn', 'hinten', s === 1 ? 'ende' : 'anfang'] as Seite[]).filter(x => !fugenK.some(q => q.seite === x) && r.teile.some(q => Math.abs(x === 'vorn' ? q.y1 - band.y1 : x === 'hinten' ? q.y0 - band.y0 : x === 'ende' ? q.x1 - band.x1 : q.x0 - band.x0) < 0.01)).map(winkel);
      return t + (an.every(x => nachNorden(x)) ? 3 : 0) + (an.every(x => zurStrasse(x, v.ort)) ? 3 : 0);
    }, 0);
    // Unter dem Satteldach: je Zimmerzahl die besten Lagen, jede mit ihrer eigenen Tür; welche passt, entscheidet die Wohnung im Dach nebenan.
    const dachG = k.geschosse.find(g => g.art === 'attika'), dr = dachG && !quer && dachart?.dach === 'sattel' ? dachraumFuer(k, dachart, 'sattel', [false, false]) : null, imDach: TraktGeschoss[] = [];
    const bandDach: Rechteck | null = dr ? { x0: w, y0: Math.max(w, dr.rand), x1: L - w, y1: Math.min(T - w, T - dr.rand) } : null;
    if (dr && bandDach) {
      const hoch = hochVon(dr, { laenge: L, tiefe: T }), steht = (t: Tuer) => hoch.hoch(tuerRechteck(t)), da = new Map<string, number>();
      const alle = tuerlagen(w + MASSE.tuer / 2 + 0.05, 0.25).filter(x => steht(tuer(x.bei))).flatMap(x => traktPlaene(bandDach, s, x.bei, 2, steht).map(p => ({ ...x, p: { ...p, wert: p.wert - amOrt(p, bandDach) } }))).sort((a, b) => b.p.wert - a.p.wert);
      for (const { p, bei, y } of alle) { const n = `${p.zimmer}${p.bad}`, z = da.get(n) ?? 0; if (z >= 6) continue; const g = geschossMit(dachG!, p, bei, y, bandDach, dr); if (g) { da.set(n, z + 1); imDach.push(g); } }
    }
    // In den Vollgeschossen die Tür zuerst am Korridor der Wohnung; je Zimmerzahl die zwei besten Lagen, abwechselnd nach ihrer Zimmerzahl.
    const jeArt = new Map<string, { p: TraktPlan & { kostet: number }; bei: number; y: number }[]>();
    for (const { y, bei } of tuerlagen(korridor, 0.5)) for (const p0 of traktPlaene(voll, s, bei)) { const kostet = amOrt(p0, voll), p = { ...p0, wert: p0.wert - kostet, kostet }; jeArt.set(`${p.zimmer}${p.bad}`, [...(jeArt.get(`${p.zimmer}${p.bad}`) ?? []), { p, bei, y }]); }
    const arten = [...jeArt.values()].map(x => x.sort((a, b) => b.p.wert - a.p.wert || a.y - b.y).filter((q, i, l) => i === 0 || Math.abs(q.y - l[0].y) > 0.9).slice(0, 2)).sort((a, b) => b[0].p.wert - a[0].p.wert), lagen = [0, 1].flatMap(i => arten.flatMap(x => (x[i] ? [x[i]] : [])));
    const aus: TraktTeil[] = [];
    for (const { p, bei, y } of lagen) {
      const vg = k.geschosse.filter(x => x.art === 'voll'), je: TraktGeschoss[] = [];
      for (const g of vg) { const x = geschossMit(g, p, bei, y, voll, null); if (!x) break; je.push(x); }
      if (je.length < vg.length) continue;
      aus.push({ k, kostet: p.kostet * vg.length, tuer: { seite: fw.seite, bei: y }, ende, je: [...je, ...imDach], haus: wirtHaus => {
        const grundrisse = k.geschosse.flatMap((g): Grundriss[] => {
          const unterDach = g.art === 'attika', keller = g.art === 'unter', gw = wirtHaus.grundrisse.find(x => Math.abs(x.geschoss.von - g.von) < 0.01), nebenan = gw?.wohnungen.find(x => x.trakt === name);
          const da = nebenan && [...je, ...imDach].find(x => x.g === g && gw!.zuGaesten?.some(q => q.seite === fw.seite && Math.abs(q.bei - r3(x.tuer.bei)) < 0.002)), band = unterDach ? bandDach! : voll;
          if (unterDach && !da) return [];
          const beiHier = da ? insTrakt(vomWirt(punktAn(wirt, fw.seite, da.tuer.bei)))[1] : bei, raeume = keller ? [raum('reduit', 'Keller und Technik (Haus)', [band], 'NNF')] : da ? da.plan.raeume : [raum('frei', 'nicht geplant', [band], 'AF')];
          const tueren = [...(da ? da.plan.tueren : []), tuer(beiHier)], m2 = (a: Raum['flaechenart']) => raeume.filter(r => r.flaechenart === a).reduce((t, r) => t + r.m2, 0);
          const wohnung: Wohnung | null = !nebenan || !da ? null : { nr: nebenan.nr, haus: name, geschoss: gw!.geschoss.name, zimmer: nebenan.zimmer, raeume, hnf: m2('HNF'), nnf: m2('NNF'), vf: m2('VF'), balkon: 0, teil: true, fluchtweg: nebenan.fluchtweg, ausrichtung: [...new Set(raeume.filter(r => r.art === 'zimmer').flatMap(r => r.fassaden.map(q => himmel(winkel(q)))))] };
          if (wohnung) moebelStellen(raeume, tueren);
          umrisseSetzen(raeume);
          const innen = alsFlaeche(band);
          return [{ geschoss: unterDach ? { ...g, name: DACHGESCHOSS } : g, kurz: unterDach ? 'DG' : kurzName(g), vomPodest: { seite: f.seite, bei: r3(beiHier), wand: wandTuer }, innen, aussen: alsFlaeche({ x0: band.x0 - w, y0: band.y0 - w, x1: band.x1 + w, y1: band.y1 + w }), band, kerne: [], wohnungen: wohnung ? [wohnung] : [], frei: wohnung ? [] : raeume, waende: ohne(innen, ...raeume.flatMap(x => ringe(x).map(r => [[r]] as Flaeche))), tragend: [], tueren, hinweise: [], ...(unterDach ? { dachraum: dr! } : {}) }];
        });
        const bewohnt = grundrisse.some(g => g.dachraum);
        return { name, koerper: bewohnt ? k : { ...k, geschosse: k.geschosse.filter(g => g.art !== 'attika') }, typ: 'einspaenner', vorn, typText: `Trakt ohne eigenes Treppenhaus: Zimmer der Wohnungen in ${wirtHaus.name}`, achsen: [w, L - w], grundrisse, ...(bewohnt ? { dachraum: dr! } : {}) };
      } });
    }
    return aus.length ? aus : { grund: `${name}: mit ${de(L, 1)} × ${de(T, 1)} m haben neben dem Gang keine Zimmer Platz, die alle Mindestmasse halten.` };
  }
  const planeAllein = (hi: number, form: Form | undefined, trakte: TraktTeil[]): Geplant => {
    const k0 = v.koerper[hi];
    // Der Körper, der geplant wird: `k0`, oder derselbe ohne sein oberstes Geschoss (unten).
    let k: Baukoerper = form?.ohneOben ? { ...k0, geschosse: k0.geschosse.filter(g => g.art !== 'attika') } : k0;
    const name = hausName(v.koerper, hi);
    const kurzHaus = BUCHSTABEN[hi];
    // Teil eines versetzten Hauses oder mit Flügel (namen.ts): dort gelten ein paar Regeln, die heutige Häuser nicht ändern sollen.
    const gegliedert = gebaeudeVon(v.koerper).some(g => g.art !== 'haus' && g.teile.includes(hi));
    // Erst ohne Lift; hat das Haus dann fünf Wohnungen oder mehr, mit Lift (Schwelle je Kanton: kantonsRecht).
    // `unter`: steht schon mit der Belegung der Vollgeschosse fest, dass das Haus so viele Wohnungen erreicht, wird es nicht
    // zu Ende geplant (`viele`): gefragt war nur, ob es einen Lift braucht oder der Lift bis ins Dach fährt.
    const jeGeschoss = trakte.length ? wahl.geschosse ?? 1 : 1;
    let quer = true, saalNot = false, mitReduit = false, walmWeg = false, andersrum = false, podestTuer = false;
    // Wie viel vom Treppenhaus im Rücksprung des Attikas steht (§ 292 lit. b PBG): alles, ohne den Schacht, oder nur die Treppe.
    let imAttika: AttikaKern = form?.imAttika ?? 'ganz';
    const planeHaus = (mitLift: boolean, liftInsDach = false, einspaenner = false, unter = Infinity, schmalst?: number) => {
      let viele = false;
      const offenH: string[] = [], befundeH: Befund[] = [];
      const kb = mitLift ? KERN_BREITE : KERN_BREITE_OHNE_LIFT;
      const haus = ((): Haus | null => {
      const { vorn, winkel, ex, ey, inLandesnetz } = achsen(k);
      // Wo ein anderes Haus der Figur angebaut ist (Brandmauer, figuren.ts), gibt es keine Fenster und keine offene Loggia.
      const fugenK = fugenVon(k, v.koerper.filter(o => o !== k0));
      const L = k.laenge, T = k.tiefe;
      const yKern = w + KERN_TIEFE;
      if (T - 2 * w < KERN_TIEFE + 1.0) { offenH.push(`${name}: mit ${de(T, 1)} m zu wenig tief für Treppenhaus und Wohnungen.`); return null; }
      const regel = k.geschosse.find(g => g.art === 'voll') ?? k.geschosse[0];
      const gh = regel.bis - regel.von;
      const lageRegel: Lage = { ya: w, yb: T - w, vorplatz: [yKern - MASSE.vorplatz, yKern], kernVorn: yKern, muster: musterFuer(T - 2 * w, false) };
      // Liegt die Strasse an der Rückseite (Treppenhaus), kommen Bad, Reduit und Küche dorthin und alle Zimmer an die
      // ruhige Wohnseite (Nebenraumschicht; Jurybericht Felsenrain). Gelingt das nicht, das gewohnte Muster.
      const laermHinten = !wahl.ohneOrtMuster && !!v.ort && zurStrasse(vorn + Math.PI, v.ort) && !zurStrasse(vorn, v.ort);
      // Sonne und Strasse auf derselben Längsseite (grundrissAmOrt «ueberEck»): Wohnungen an der Stirnseite über Eck.
      const ueberEck = !wahl.ohneOrtMuster && k.grundriss === 'ueberEck';
      // Wie gut ein Aussenraum zu diesen Fassaden ist: die beste offene Seite nach Sonnenstunden am 20. März, an der
      // Strasse halb so viel, und offen zur Strasse ein Abzug (Annahme; Felsenrain: Aussenraum abgewandt, LSV Art. 31).
      const aussenWert = (offen: Seite[]) => !v.ort ? 0
        : Math.max(0, ...offen.map(sd => sonnenAnteil(winkel(sd), v.ort!) * (zurStrasse(winkel(sd), v.ort) ? 0.5 : 1))) - (offen.some(sd => zurStrasse(winkel(sd), v.ort)) ? 0.05 : 0);
      // Der Aussenraum jeder Wohnung (aussenplatz.ts). Ein Balkon hält den vollen Gebäudeabstand (§ 271 PBG: Summe der
      // Grenzabstände); mit einer Überbauungsziffer keiner, weil nicht gelesen ist, ob er zur überbauten Fläche zählt.
      const egBoden = k.geschosse.find(x => x.name === 'Erdgeschoss')?.von ?? 0;
      // Geplant wird mit dem Gelände, das gezeichnet wird: am Haus schon abgegraben (gelaende-neu.ts).
      const boden = bodenAm(k, inLandesnetz, egBoden), bodenRoh = gelaendeAmHaus(k, v.ort?.gelaende, true);
      const platzOrt = (g: Geschoss): PlatzOrt => ({
        L, T, netz: inLandesnetz, gelaende: p => boden(p) + egBoden - g.von, gewachsen: p => bodenRoh(p) + egBoden - g.von, grund: v.baufeld.grundstueck, baufeld: v.baufeld.flaeche, tief: k.abgraben,
        andere: v.koerper.filter(x => x !== k0).map(x => ({ umriss: x.geschosse.find(y => y.art === 'voll')!.umriss, figur: fugenVon(k, [x]).length > 0 })),
        ...(gegliedert ? { auchZimmer: true } : {}),
        abstand: recht?.abstaendeGelesen && recht.grundabstand && !recht.ueberbauung ? 2 * recht.grundabstand.wert : null,
        seiten: (['vorn', 'ende', 'anfang', 'hinten'] as Seite[]).map(s => ({ s, w: (zurStrasse(winkel(s), v.ort) ? -1 : 0) + (v.ort ? sonnenAnteil(winkel(s), v.ort) : s === 'vorn' ? 1 : 0) })).sort((a, b) => b.w - a.w).map(x => x.s),
      });
      const kerneMin = regel.gf > 900 ? 2 : 1;
      // Über Eck: beim Einspänner kommt das Treppenhaus an die Stirnseite mit weniger Sonne, die Wohnung an die andere.
      const nachSonne = ueberEck && !!v.ort && sonnenAnteil(winkel('anfang'), v.ort) > sonnenAnteil(winkel('ende'), v.ort) + 1e-9;
      // Der Einspänner hat sein Treppenhaus an einer Stirnseite, dort liegt die Haustür (eingang.ts): an der freien, wenn an
      // der anderen ein Haus angebaut ist, eine Grenze oder der Hang steht.
      const stirnFrei = (s: 'anfang' | 'ende'): boolean => {
        if (fugenK.some(f => f.seite === s)) return false;
        const e = eingangStirn(0, s, yKern), vor = vorEingang(e, { laenge: L, tiefe: T }), ecken = ring(vor).map(inLandesnetz), roh = gelaendeAmHaus(k, v.ort?.gelaende, true);
        return ecken.every(p => enthaelt(v.baufeld.grundstueck, p)) && !v.koerper.some(o => o !== k0 && ecken.some(p => enthaelt([[o.geschosse.find(x => x.art === 'voll')!.umriss]], p)))
          // Der Vorplatz liegt höchstens 1.00 m im Hang oder 1.50 m darüber (eingang.ts).
          && vorTuer(e, k, p => roh(inLandesnetz(p)) - egBoden).geht;
      };
      // Das Haupthaus hat sein Treppenhaus an der Fuge zu seinem Flügel; der Flügel hat keines und hängt am Podest dort (gast.ts).
      const gaeste = gaesteVon(k0, v.koerper), fugeZu = gaeste.map(o => stirnFuge(k, o)?.seite).find(x => x), gast = istGast(k0) ? podestFuer(k0, v.koerper, w) : null;
      if (istGast(k0) && !gast) { offenH.push(`${name}: das Podest des Treppenhauses nebenan liegt nicht an der gemeinsamen Wand, oder die Wohnungstür hat dort keinen Platz.`); return null; }
      if (gaeste.length && regel.gf + gaeste.reduce((t, o) => t + (o.geschosse.find(x => x.art === 'voll')?.gf ?? 0), 0) > 900) { offenH.push(`${name}: mit dem Flügel über 900 m² je Geschoss an einem Treppenhaus, verlangt wären zwei (VKF 16-15).`); return null; }
      if (gast) { lageRegel.vorplatz = gast.vorplatz; lageRegel.kernVorn = gast.vorplatz[1]; }
      // Was in den Trakten an seinen beiden Enden liegt, je Geschoss (trakt.ts).
      const traktAn = (s: 'anfang' | 'ende', g: Geschoss): TraktGeschoss[] => trakte.find(t => t.ende === s)?.je.filter(q => Math.abs(q.g.von - g.von) < 0.01) ?? [];
      if (trakte.some(x => x.ende === fugeZu || (gast && x.ende === gast.seite))) { offenH.push(`${name}: am Trakt steht das Treppenhaus.`); return null; }
      // An einem Trakt liegt die Wohnung, nicht das Treppenhaus.
      const nebenTrakt = trakte.length === 1 ? trakte[0].ende : undefined;
      const spiegeln = fugeZu ? fugeZu === 'ende' : nebenTrakt ? nebenTrakt === 'anfang' : (stirnFrei(nachSonne ? 'ende' : 'anfang') || !stirnFrei(nachSonne ? 'anfang' : 'ende') ? nachSonne : !nachSonne) !== andersrum;
      const zmMax = Math.max(0, Math.min(4, Math.round((wahl.zimmerMax ?? 5.5) - 1.5)));
      // Ein Haus mit Grenze der Wohnungen (Lachen W2) bekommt eine Wohnung je Geschoss neben dem Treppenhaus.
      const belegenMit = (lg: Lage, vk = kb) => belegen(w, L - w, lg, kerneMin, kb, spiegeln, wahl.mix, wahl.mixGewicht, k.wohnungenHoechstens ? 4 : zmMax, wahl.kernKosten, einspaenner || gaeste.length > 0 || !!k.wohnungenHoechstens, undefined, schmalst, vk, trakte.length ? { anfang: traktAn('anfang', regel)[0], ende: traktAn('ende', regel)[0] } : undefined);
      // Ein tiefes Haus wird quer geteilt: hinten und vorn je eigene Wohnungen, dazwischen ein Gang (tiefhaus.ts).
      let teilung = quer && !form && !einspaenner && !k.wohnungenHoechstens && !trakte.length ? tiefTeilen(w, T - w, yKern) : null;
      const belQuer = teilung && belegenMit({ ...lageRegel, ...teilung.hinten }, 0);
      if (!belQuer) teilung = null;
      const bel = gast ? { muster: 'einspaenner' as const, kerne: 0, kosten: 0, teile: [{ art: 'wohnung' as const, vorKern: 0, s: gast.s, x0: w, breite: L - 2 * w }] } : belQuer ?? belegenMit(lageRegel);
      if (!bel) { offenH.push(`${name}: mit ${de(L, 1)} × ${de(T, 1)} m lässt sich neben einem Treppenhaus von ${de(kb, 2)} m keine Wohnung planen, die alle Mindestmasse hält.`); return null; }
      if ((teilung ? 2 : 1) * bel.teile.filter(t => t.art === 'wohnung').length * k.geschosse.filter(g => g.art === 'voll').length * jeGeschoss >= unter) { viele = true; return null; }
      const ueberEingang = k.geschosse.filter(g => g.art !== 'unter').length - 1, unterEingang = k.geschosse.filter(g => g.art === 'unter').length;
      const trage = ueberEingang > 5 || unterEingang > 5;
      const achsenX = [w, ...bel.teile.map(t => t.x0 + t.breite + MASSE.wandTragend / 2).slice(0, -1), L - w];

      // Der Raum unter dem Schrägdach (dachgeschoss.ts), wo die Studie ein Geschoss auf dem Dach hat.
      const dachart = daecher[hi];
      const obenVoll = Math.max(...k.geschosse.filter(g => g.art === 'voll').map(g => g.bis));
      let dr: Dachraum | null = null;
      // Die Ebene des Dachs über der Treppe: unter dem First längs des Hauses an der Rückwand am tiefsten, im Kopfbau (First quer) an ihren beiden Rändern.
      const ueberTreppe = (r: Dachraum, d: number) => (!r.quer ? lichtBei(r, d) : Math.min(Infinity, ...bel.teile.filter(t => t.art === 'kern').flatMap(t => [t.x0 + 0.3, t.x0 + KERN_BREITE_OHNE_LIFT - 0.3]).map(x => lichtBei(r, Math.min(x, L - x)))));
      // Der Dachraum mit dem First längs des Hauses, wo dieser mehr Wohnfläche bringt als der quer liegende (unten).
      let drLaengs: Dachraum | null = null;
      if (dachart && k.geschosse.some(g => g.art === 'attika')) {
        const dachraumMit = (art: 'sattel' | 'walm', querFirst = false) => { const walm = (s: Seite) => art === 'walm' && !fugenK.some(f => f.seite === s); return dachraumFuer(k, dachart, art, [walm('anfang'), walm('ende')], querFirst); };
        dr = dachraumMit(dachart.dach);
        // Steht das Treppenhaus an einer abgewalmten Stirnseite, endet die Treppe unter der Walmfläche (Zufallsprüfung 25. Dezember,
        // Winterthur: 1.0 m lichte Höhe auf dem Podest im Dachgeschoss, gefunden am berichtigten Schnitt B–B). Gemessen 0.30 m vor
        // der Wand wie in begehbar.ts. Frei stehend trägt das Haus dann ein Satteldach, sonst bleibt der Dachraum Estrich.
        const d1 = dr;
        if (d1 && bel.teile.some(t => t.art === 'kern' && lichtBei(d1, Math.min(d1.walmEnden[0] ? t.x0 + 0.3 : Infinity, d1.walmEnden[1] ? L - t.x0 - t.breite + 0.3 : Infinity)) < 2.1 - 1e-6)) {
          if (!fugenK.length) { daecher[hi] = { ...dachart, dach: 'sattel' }; dr = dachraumMit('sattel'); walmWeg = true; }
          else { dr = null; offenH.push(`${name}: die Treppe ins Dachgeschoss läge unter der Walmfläche und hätte keine 2.10 m lichte Höhe: Estrich, keine Nutzfläche.`); }
        }
        // Tiefer als lang und frei stehend: das Dach dreht seinen First (dach.ts), die Schrägen liegen an den Stirnseiten.
        if (T > L + 0.01 && !fugenK.length) dr = null;
        // Kopfbau (sprache.ts): der First liegt quer, und über Treppe und Lift ist Platz. Sonst bleibt er längs.
        const drQuer = dachart.quer && dachart.dach === 'sattel' ? dachraumMit('sattel', true) : null;
        if (drQuer && ueberTreppe(drQuer, 0) >= 2.1 && !liftInsDach) { drLaengs = dr; dr = drQuer; }
        const st0 = steigungenFuer(gh), ueberPodest = (gh * (st0 / 2 + 1)) / st0;
        // Auch mit dem Podest eine Stufe tiefer (kern.ts) bliebe über ihm zu wenig Kopf: dann führt keine Treppe hinauf.
        if (dr && ueberTreppe(dr, w) + ueberPodest < 2.1 - 1e-6) { offenH.push(`${name}: über dem Zwischenpodest zum Dachgeschoss blieben unter der Schräge nur ${de(lichtBei(dr, w) + ueberPodest, 2)} m statt 2.10 m: Estrich, keine Nutzfläche.`); dr = null; }
        else if (!dr && !walmWeg && !offenH.some(s => s.includes('Walmfläche'))) offenH.push(`${name}: unter dem Schrägdach von ${de(dachart.neigung)}° bleiben bei ${de(T, 1)} m Tiefe keine ${de(DG.tiefeMin, 2)} m mit genug Raumhöhe für Wohnräume: Estrich, keine Wohnung, keine Nutzfläche.`);
      }
      if (walmWeg) offenH.push(`${name}: Satteldach statt Walmdach, weil die Treppe ins Dachgeschoss unter der Walmfläche keine 2.10 m lichte Höhe hätte.`);
      // Die Treppe ins Dachgeschoss: liegt über dem Podest an der Traufe zu wenig Höhe, kommt es eine Stufe tiefer (kern.ts).
      // Hängt ein Flügel an den Zwischenpodesten, liegen sie genau auf halber Höhe.
      const untermDach = (g: Geschoss) => !gaeste.some(istHalb) && !!dr && g.art === 'voll' && Math.abs(g.bis - obenVoll) < 0.01 && ueberTreppe(dr, w + 0.3) + gh / 2 < 2.15;
      const achsenUnten: Record<'vorn' | 'hinten', number[]> = { vorn: [], hinten: [] };
      // Die Räume des obersten Vollgeschosses: über ihren Gängen liegt die Luke in den Estrich (estrich.ts).
      let raeumeUnten: Raum[] = [];
      /** Wo die Befunde und Hinweise des Dachgeschosses beginnen. */
      let dgMarke: [number, number] = [0, 0], /** Das Dachgeschoss ohne Quergiebel: am Haus verlangt, oder zum Vergleich (unten). */ dgSchlicht = !!k.ohneQuergiebel;
      const planeGeschoss = (g0: Geschoss): Grundriss => {
        const dg = g0.art === 'attika' ? dr : null;
        const g: Geschoss = dg ? { ...g0, name: DACHGESCHOSS } : g0;
        if (dg) dgMarke = [befundeH.length, offenH.length];
        const attika = g.art === 'attika';
        const ta = attika ? Math.hypot(g.umriss[2][0] - g.umriss[1][0], g.umriss[2][1] - g.umriss[1][1]) : T;
        const r = (T - ta) / 2;
        // Ein Attika, das an einer Schmalseite zurückspringt (Terrasse, volumen.ts): sein Band reicht nur so weit. Das
        // Treppenhaus muss darin stehen; liegt es am anderen Ende, kommt die Terrasse dorthin, sonst bleibt es bündig.
        let xa0 = w, xa1 = L - w;
        // Liegt das Attika in der Tiefe nicht mittig (Terrasse an einer Längsseite tiefer, volumen.ts), folgt das Band.
        let cy = 0;
        if (attika && !dg) {
          const c = g.umriss.reduce((a, p) => [a[0] + p[0] / g.umriss.length, a[1] + p[1] / g.umriss.length], [0, 0]);
          cy = (c[0] - k.mitte[0]) * ey[0] + (c[1] - k.mitte[1]) * ey[1];
        }
        if (attika && !dg) {
          const la = Math.hypot(g.umriss[1][0] - g.umriss[0][0], g.umriss[1][1] - g.umriss[0][1]);
          if (la < L - 0.05) {
            const c = g.umriss.reduce((a, p) => [a[0] + p[0] / g.umriss.length, a[1] + p[1] / g.umriss.length], [0, 0]);
            const cx = (c[0] - k.mitte[0]) * ex[0] + (c[1] - k.mitte[1]) * ex[1] + L / 2;
            const drin = (a0: number, a1: number) => bel.teile.every(t => t.art !== 'kern' || (t.x0 >= a0 - 0.01 && t.x0 + t.breite <= a1 + 0.01));
            const a0 = cx - la / 2 + w, a1 = cx + la / 2 - w;
            if (drin(a0, a1)) { xa0 = a0; xa1 = a1; }
            else if (drin(L - a1, L - a0)) { xa0 = L - a1; xa1 = L - a0; offenH.push(`${name}: die Terrasse des Attikas liegt am anderen Ende als in der Studie, weil dort das Treppenhaus steht.`); }
          }
        }
        if (dg) {
          // Walm: die Räume enden auch an den Enden unter der Schräge, ausser dort steht das Treppenhaus.
          const kernX = bel.teile.filter(t => t.art === 'kern');
          if (dg.walmEnden[0]) xa0 = Math.min(Math.max(w, dg.rand), ...kernX.map(t => t.x0));
          if (dg.walmEnden[1]) xa1 = Math.max(Math.min(L - w, L - dg.rand), ...kernX.map(t => t.x0 + t.breite));
        }
        const band: Rechteck = dg?.quer ? { x0: Math.max(w, dg.rand), y0: w, x1: Math.min(L - w, L - dg.rand), y1: T - w } : dg ? { x0: xa0, y0: Math.max(w, dg.rand), x1: xa1, y1: Math.min(T - w, T - dg.rand) } : { x0: xa0, y0: w + r + cy, x1: xa1, y1: T - w - r + cy };
        const dachBel = neueBelegung(L, recht?.dachaufbau?.wert, fugenK), anteilMeter = L * (recht?.dachaufbau?.wert ?? LUKARNE.anteil);
        // Das Geschoss mit den Gärten (aussen.ts): der Sockel am Hang, sonst das Erdgeschoss. Dort ersetzt der Sitzplatz
        // die Loggia (Jury 19. Dezember).
        const gartenGeschoss = k.sockel && k.grundriss === 'hang' && k.geschosse.some(x => x.art === 'unter' && !x.nurNebenraeume) ? g.art === 'unter' : g.name === 'Erdgeschoss';
        // Beginnt das Attika erst hinter dem Geschosspodest (tiefe Häuser, Rücksprung 5 m und mehr), reicht das Treppenhaus
        // als Vorplatz bis hinein: dort liegen die Wohnungstüren (Lachen, Haus B verdichtet: 570 m² «nicht geplant»).
        const yVor = gast ? lageRegel.kernVorn : attika && band.y0 > yKern - MASSE.tuer - 0.2 - 0.01 ? band.y0 + MASSE.vorplatz : yKern;
        const lage: Lage = { ya: band.y0, yb: band.y1, vorplatz: !gast && yVor > yKern ? [band.y0, yVor] : lageRegel.vorplatz, kernVorn: yVor, muster: musterFuer(band.y1 - band.y0, attika), aussenWert, ohneLoggia: gartenGeschoss || !!dg, ...(gegliedert ? { knappesBad: true } : {}) };
        const kurz = kurzName(g), hoch = dg ? hochVon(dg, { laenge: L, tiefe: T }) : undefined;
        const kerne: Kern[] = bel.teile.filter(t => t.art === 'kern').map(t => kern(t.x0, w, yKern, gh, trage, mitLift, untermDach(g0) ? steigungenFuer(gh) / 2 - 1 : undefined)).map(c => (dg && c.lift && !liftInsDach ? ohneLiftImDach(c) : c)).map(c => (dg?.quer ? kernSchmal(c, band) : c)).map(c => (yVor > yKern ? vorplatzBis(c, yVor) : c)).map(c => (attika && !dg && imAttika !== 'ganz' ? kernImAttika(c, band.y0, imAttika) : c));
        const raeume: Raum[] = kerne.flatMap(c => kernRaeume(c));
        const tueren: Tuer[] = [];
        const wohnungen: Wohnung[] = [];
        const hinweise: string[] = [];
        const frei: Raum[] = [];
        let n = 0;
        let eingaenge: Hauseingang[] = [];
        type Teil = (typeof bel.teile)[number] & { art: 'wohnung' };
        // Plant die Wohnung eines Streifens; `weg`: so viel nimmt ihr der Eingangsraum des Hauses (eingang.ts).
        // Wie viel eine Fassade dem Wohnen wert ist: Sonne und Ruhe; null an der Fuge zu einem anderen Haus und unter der Traufe.
        const amGiebel = (s: Seite) => giebelSeiten(dg).includes(s) && !(dg && dg.walmEnden[s === 'anfang' ? 0 : 1]);
        const wohnGut = (s: Seite): number | null => (fugenK.some(f => f.seite === s) || (dg && !amGiebel(s)) ? null : v.ort ? sonnenAnteil(winkel(s), v.ort) * (zurStrasse(winkel(s), v.ort) ? 0.5 : 1) : s === 'vorn' ? 1 : s === 'hinten' ? 0.2 : 0.5);
        /** Sonnenstunden an einer Traufe, 0 nach Norden. */
        const sonneTraufe = (s: 'vorn' | 'hinten') => (nachNorden(winkel(s)) ? 0 : v.ort ? sonnenAnteil(winkel(s), v.ort) : s === 'vorn' ? 1 : 0);
        /** So viele m² darf das Dachgeschoss wachsen, ohne dass es an der Ausnützung zählt (§ 255 Abs. 2 PBG) oder sie ausgeschöpft ist. */
        // Über 150 m² ist eine Wohnung kaum zu verkaufen (formen-wahl.ts): der Quergiebel hebt keine darüber (Uster: 149 → 152 m², und das Haus mit Flügel fiel weg).
        const bisGross = (l: Raum[]) => { const m = WOHNUNG_GROSS - l.filter(x => x.flaechenart === 'HNF').reduce((t, x) => t + x.m2, 0); return m > 0 ? m : Infinity; };
        const dachFrei = () => (v.ziffer.art !== 'AZ' ? Infinity : Math.max(0, v.ziffer.zulaessig - v.ziffer.erreicht) + Math.max(0, v.ziffer.zulaessig / Math.max(1, recht?.vollgeschosse?.wert ?? v.vollgeschosse) - v.koerper.length * rechteckM2(band)));
        const zmGrenze = wahl.zimmerMax != null ? zmMax : 5;
        // Im tiefen Haus gehören die Wohnungen am Treppenhaus zur hinteren Zone (tiefhaus.ts); im Dach reichen beide bis zur Schräge.
        const geteilt = teilung && (g.art === 'voll' || (attika && yVor === yKern && band.y1 - teilung.vorn.ya >= 5 && teilung.wand[0] - band.y0 >= 5)) ? { ...teilung, hinten: { ...teilung.hinten, ya: band.y0 }, vorn: { ...teilung.vorn, yb: band.y1 } } : null;
        // Wohnen über seinem Mass (teilen.ts) zählt gegen den Plan: 57 m² in 2.5 Zimmern sind weniger wert als 38 m² und ein grosses Zimmer.
        const nutzen = (x: Wohnung) => x.hnf - 4 * Math.max(0, x.raeume.find(r => r.art === 'wohnen')!.m2 - WOHNEN_MAX[Math.min(5.5, x.zimmer)]);
        const planeMit = (t: Teil, weg: number, klein: WohnungsPlan | null, zone: Zone | null, saalErlaubt: boolean) => {
          const ecke = t.s === 1 ? Math.abs(t.x0 + t.breite - band.x1) < 0.01 : Math.abs(t.x0 - band.x0) < 0.01;
          const st = { xE: t.s === 1 ? t.x0 : t.x0 + t.breite, s: t.s, B: t.breite, vorKern: t.vorKern, ecke, ...(weg ? { durchgang: weg } : {}) };
          let grund = '';
          // Ein tiefes Attika plant erst wie das Regelgeschoss (Zimmer hinten, Bad über dem Bad), dann einbündig.
          // Die Muster in der Reihenfolge, in der der Ort sie verlangt: über Eck, dann die Nebenraumschicht an der
          // Strasse, dann das gewohnte. Ein Muster des Orts gilt, solange es nicht weniger Zimmer und nicht mehr als
          // 10 % weniger Hauptnutzfläche bringt als ein späteres (sonst bleibt der Ort ein Befund).
          // Im Sockel am Hang liegt nur die Talseite (vorn) über dem Erdreich: Zimmer und Wohnen dorthin, Bad und Reduit
          // bergseitig (§ 302 Abs. 2 PBG: Fenster von Wohnräumen über dem Erdreich).
          const imSockel = g.art === 'unter' && !!k.sockel && k.grundriss === 'hang', alleMuster = !!gast || gaeste.length > 0 || trakte.length > 0;
          // Die Zimmer im Trakt an der Stirn dieser Wohnung: sie zählen zu ihr, und die Tür dorthin steht mit dem Muster fest.
          // Unter dem Dach sind es mehrere Lagen: je Grundriss gilt die erste, deren Tür an seinem Wohnen liegt.
          const trakteHier = ecke && !klein && g.art !== 'unter' ? traktAn(t.s === 1 ? 'ende' : 'anfang', g) : [], zmHier = Math.max(0, zmMax - (trakteHier[0]?.plan.zimmer ?? 0));
          let trakt: TraktGeschoss | undefined, ohneTrakt = false;
          const mitTrakt = (p: WohnungsPlan): WohnungsPlan | { grund: string } => {
            trakt = undefined;
            if (!trakteHier.length || ohneTrakt) return p;
            let tuer: Tuer | null = null;
            for (const x of trakteHier) { tuer = tuerInDenTrakt(p, x.tuer, { anfang: w, ende: L - w, hinten: w, vorn: T - w }[x.tuer.seite], w); if (tuer && hoch && !hoch.hoch(tuerRechteck(tuer))) tuer = null; if (tuer) { trakt = x; break; } }
            return tuer && trakt ? { ...p, tueren: [...p.tueren.slice(0, -1), tuer, p.tueren[p.tueren.length - 1]], zimmer: p.zimmer + trakt.plan.zimmer } : { grund: 'an der Tür in den Trakt liegt weder Korridor noch Wohnen' };
          };
          const lagen: Lage[] = imSockel ? [{ ...lage, muster: 'laerm' as const }, { ...lage, muster: 'einbuendig' as const }]
            : attika && zone ? [{ ...lage, ...zone }]
            : attika && musterFuer(band.y1 - band.y0, false) !== 'einbuendig' ? [{ ...lage, muster: musterFuer(band.y1 - band.y0, false) }, lage]
            : attika ? [lage]
              : zone ? [{ ...lage, ...zone }]
              // Haupthaus und Flügel haben je Geschoss nur eine Wohnung, in Streifen jeder Breite: alle Muster kommen in Frage, es gilt das beste.
              : alleMuster ? GAST_MUSTER.map(muster => ({ ...lage, muster }))
              : [...(ueberEck && ecke ? [{ ...lage, muster: 'eck' as const }] : []), ...(laermHinten ? [{ ...lage, muster: 'laerm' as const }] : []), lage];
          const ortMuster = lagen.length > 1 && !attika && !imSockel;
          const kand: (Kand | null)[] = [];
          const lautZimmer = (c: NonNullable<(typeof kand)[number]>) => c.wg.raeume.filter(r => r.art === 'zimmer' && r.fassaden.some(sd => zurStrasse(winkel(sd), v.ort))).length;
          type Kand = { wg: Wohnung; bef: Befund[]; tueren: Tuer[]; hinweise: string[]; haus: Raum[]; trakt?: TraktGeschoss; dachBel: typeof dachBel; /** Zimmer, die teilen.ts aus dem Wohnen geschnitten hat. */ geteilt: number };
          /** Was eine fertige Wohnung wert ist, wo mehrere Grundrisse zur Wahl stehen: Fläche, Zimmer, Aussenraum zur Sonne und Ruhe, offene Befunde, Zimmer an der Strasse. */
          const wert = (c: Kand) => c.wg.hnf + WERT.zimmer * (c.wg.zimmer - 1.5) + (c.wg.aussenplatz ? 14 - (nachNorden(winkel(c.wg.aussenplatz.seite)) ? 4 : 0) - (zurStrasse(winkel(c.wg.aussenplatz.seite), v.ort) ? 4 : 0) : 0) - 2 * c.bef.filter(b => !b.ok).length - (k.grundriss === 'ueberEck' || k.grundriss === 'durchgesteckt' ? 8 : 3) * lautZimmer(c);
          // Ein Plan mit Fenstern, Küche, Entrée und Aussenraum, geprüft; null mit dem Grund, wo er nicht hält.
          // Zu grosses Wohnen wird aufgeteilt (teilen.ts); geht die Wohnung so nicht auf (Norden, Küche), gilt sie ungeteilt.
          const probe = (p: WohnungsPlan, ...rest: [boolean, Seite | null, ('wohnen' | 'zimmer')?, boolean?, ('vorn' | 'hinten' | null)?]): Kand | null => {
            const kopie = (): WohnungsPlan => ({ ...p, raeume: p.raeume.map(r => ({ ...r })), tueren: p.tueren.map(x => ({ ...x })), hinweise: [...p.hinweise] });
            teilbar = false;
            const stufen = { 2: kopie(), 1: kopie(), 0: kopie() }, roh = kopie(), kopie0 = () => ({ ...roh, raeume: roh.raeume.map(r => ({ ...r })), tueren: roh.tueren.map(x => ({ ...x })), hinweise: [...roh.hinweise] });
            neueZimmer = 0;
            const erster = probe1(p, 3, ...rest);
            if (erster || !teilbar) return erster;
            // Erst nur Zimmer, dann nur der Nebenraum in der dunklen Mitte, zuletzt ungeteilt.
            for (const t of [2, 1, 0] as const) { const x = probe1(stufen[t], t, ...rest); if (x) return x; }
            // Mit allen neuen Zimmern fehlt der Platz für Entrée oder Küche, ohne sie ist das Wohnen ein Saal: dann weniger neue Zimmer
            // (sechste Abnahme, Stäfa: das Erdgeschoss blieb leer, mit einem Zimmer weniger geht es auf).
            for (let n = neueZimmer - 1; n > 0; n--) { const x = probe1(kopie0(), 3, rest[0], rest[1], rest[2], rest[3], rest[4], n); if (x) return x; }
            return null;
          };
          /** Ob der Plan einen Quergiebel trägt, und ob er ohne versucht wird (dachWahl). */
          let mitGiebel = false, ohneGiebel = false;
          let teilbar = false, /** So viele Zimmer schnitt teilen.ts beim ersten Mal aus dem Wohnen. */ neueZimmer = 0;
          // Eine Loggia aus dem Muster im Erdreich: das Muster gilt dort ohne sie (glas-gelaende.ts).
          let erdreich = false;
          const poG = platzOrt(g), hier = imSockel ? { ...poG, gelaende: sockelBoden(poG) } : poG, frei0 = (s: Seite, a: number, b: number) => offenVor(hier, s, a, b);
          // An einer versetzten Stirn liegt nur ein Teil in der Fuge: daneben ist sie Fassade, und die Loggia hat dort Platz (Uster: zwei
          // Dachwohnungen ohne Aussenraum, weil die ganze Seite als angebaut galt). Nur bei einer Form, sonst ändern sich heutige Häuser.
          const nebenFuge = (s: Seite, a: number, b: number) => !gegliedert || !fugenK.some(f => f.seite === s && a < f.bis + 0.3 && b > f.von - 0.3);
          const angebaut = (s: Seite) => { const f = fugenK.filter(x => x.seite === s); return f.length > 0 && !(gegliedert && Math.max(Math.min(...f.map(x => x.von)), (s === 'vorn' || s === 'hinten' ? L : T) - Math.max(...f.map(x => x.bis))) >= 2.4 + w + 0.3); };
          // Schliesst das Stück an eine Hausecke, ist die Loggia auch zur Stirn offen.
          const vorOffen = (s: Seite, a: number, b: number) => {
            const laengs = s === 'vorn' || s === 'hinten', [e0, e1] = laengs ? [band.x0, band.x1] : [band.y0, band.y1], TL = 2.0;
            const quer: [number, number] = s === 'vorn' ? [band.y1 - TL, band.y1] : s === 'hinten' ? [band.y0, band.y0 + TL] : s === 'ende' ? [band.x1 - TL, band.x1] : [band.x0, band.x0 + TL];
            return frei0(s, a, b) && (Math.abs(a - e0) > 0.01 || frei0(laengs ? 'anfang' : 'hinten', ...quer)) && (Math.abs(b - e1) > 0.01 || frei0(laengs ? 'ende' : 'vorn', ...quer));
          };
          const probe1 = (p: WohnungsPlan, teilen: 0 | 1 | 2 | 3, mitLoggia: boolean, schnitt: Seite | null, raumArt: 'wohnen' | 'zimmer' = 'wohnen', auchNord = false, traufe: 'vorn' | 'hinten' | null = null, hoechstens = Infinity): Kand | null => {
            // Ob Wanne, Lavabo und WC neben der Tür Platz haben, steht mit dem Plan fest: es zuerst zu fragen spart fast der
            // Hälfte der Pläne die Suche nach Entrée und Küche.
            if (p.muster === 'dach' && p.raeume.some(r => r.art === 'bad' && ausstattung(r, p.tueren).length < 3)) { grund ||= 'das Bad ist mit seiner Tür nicht einzurichten'; return null; }
            const belNeu = kopieBelegung(dachBel);
            // Von den Aufbauten nimmt eine Wohnung höchstens, was bis an ihr Ende der Fassade zusteht: sonst bekam die erste alle.
            const ende = t.x0 + t.breite + (t.s === -1 && t.vorKern ? MASSE.wandTragend + t.vorKern : 0), offenBis = bel.teile.some(q => q.art === 'wohnung' && q.x0 > t.x0 + 0.1) ? Math.max(0, 1 - (ende - band.x0) / (band.x1 - band.x0)) * anteilMeter : 0;
            for (const sd of ['vorn', 'hinten'] as const) belNeu.frei[sd] -= offenBis;
            if (schnitt) {
              const neu = loggiaSchneiden(p.raeume, p.tueren, p.zimmer, band, [schnitt], raumArt, dg ? { first: (dg.quer ? L : T) / 2, oben: (a, b) => giebelOben(dg, dg.quer ? L : T, a, b) } : undefined, (s, a, b) => nebenFuge(s, a, b) && (!!dg || vorOffen(s, a, b)), gegliedert && dg ? 0.9 : 1.2);
              if (!neu) { grund ||= 'kein Platz für eine Loggia'; return null; }
              p.raeume = neu;
            }
            if (traufe) {
              const neu = einschnittSetzen(p.raeume, p.tueren.map(tuerRechteck), 0.85 * (WEK_MIN[Math.min(5.5, p.zimmer + 1.5)] ?? 36), band, traufe, dg!, { laenge: L, tiefe: T }, belNeu, achsenUnten);
              if (!neu) return null;
              p.raeume = neu;
            }
            // Zu grosses Wohnen gibt Zimmer und Nebenraum ab (teilen.ts), bevor Entrée und Küche ihren Platz suchen.
            const vorher = p.zimmer;
            if (teilen && !imSockel && !klein && wohnenTeilen(p, band, wohnGut, Math.min(zmGrenze, p.zimmer + hoechstens), hoch, teilen, sd => zurStrasse(winkel(sd), v.ort), mitReduit)) teilbar = true;
            const geteilt = p.zimmer - vorher;
            neueZimmer = Math.max(neueZimmer, geteilt);
            const glasEinschnitt = traufe ? p.raeume.find(x => x.art === 'wohnen')!.fenster : [];
            // Ab 3.5 Zimmern ein Entrée hinter der Wohnungstür, ab 4.5 Zimmern ein WC (vorraum.ts).
            const wekMin = 0.85 * (WEK_MIN[Math.min(5.5, p.zimmer + 1.5)] ?? 36);
            const hausRaeume = imSockel ? sockelTeilen(p, band, st) : [];
            const mitEntree = imSockel || p.zimmer < 2 || entreeSetzen(p.raeume, p.tueren, p.tueren[p.tueren.length - 1], wekMin, band, hoch);
            // Ein Zimmer mehr ab 3.5 Zimmern verlangt ein Entrée: ohne Platz dafür wird nicht aufgeteilt.
            if (geteilt && !mitEntree) return null;
            if (p.muster === 'dach' && !mitEntree) { grund ||= 'kein Platz für ein Entrée'; return null; }
            if (!imSockel && p.zimmer >= 3 && !trakt?.nass) wcSetzen(p.raeume, p.tueren, wekMin, band, hoch);
            // Was nur über den Korridor am Wohnen hängt, zählt nicht dazu (raum.ts).
            if (!imSockel && !dg) p.raeume = nischenTrennen(p.raeume, t => t.x0 < band.x0 + 0.01 || t.x1 > band.x1 - 0.01 || t.y0 < band.y0 + 0.01 || t.y1 > band.y1 - 0.01);
            const loggien = p.raeume.filter(x => x.art === 'loggia' && !x.einschnitt).flatMap(x => x.teile);
            // Die Nische hat Fenster wie ein Zimmer; im Plan ist sie offen zum Korridor.
            for (const x of p.raeume) { const n = x.name === 'Arbeiten' ? { ...x, art: 'zimmer' as const } : x; fensterSetzen(n, band, loggien, sd => nordwaerts(winkel(sd)), lochfenster); if (n !== x) { x.fenster = n.fenster; x.fassaden = n.fassaden; } }
            for (const x of p.raeume) if (x.art === 'loggia' && !x.einschnitt) x.offen = loggiaOffen(x.teile[0], band);
            if (!attika && !loggienFrei(p.raeume, hier)) { erdreich = true; grund ||= 'die Loggia läge im Erdreich'; return null; }
            if (traufe) p.raeume.find(x => x.art === 'wohnen')!.fenster.push(...glasEinschnitt);
            if (fugenK.length) for (const x of p.raeume) { ohneFuge(x, fugenK); doppelteWeg(x); }
            // Unter dem Dach gibt es keine senkrechte Wand an der Traufe: Fenster im Giebel, in Lukarnen, in der Schräge.
            if (dg) {
              // Über dem Wohnen an der besonnten Traufe ein Quergiebel statt einzelner Lukarnen (dachgeschoss.ts), die Zimmer nehmen, was vom Anteil der Aufbauten
              // bleibt, und sonst Dachflächenfenster. Nicht in der Kernzone (dort nennt die Bauordnung die Form der Aufbauten) und nicht, wo die Baumasse
              // ausgeschöpft ist: dort nähme er sie dem Haus weg.
              const stube = !kernzone && !dgSchlicht && !ohneGiebel && (v.ziffer.art !== 'BMZ' || v.ziffer.zulaessig - v.ziffer.erreicht >= QUERGIEBEL.m3 * 2 * v.koerper.length) ? p.raeume.find(x => x.art === 'wohnen') : undefined;
              const seite = stube && (['vorn', 'hinten'] as const).filter(x => x !== traufe && sonneTraufe(x) > 0).sort((a, b) => sonneTraufe(b) - sonneTraufe(a))[0];
              const haus = { laenge: L, tiefe: T }, licht = (x: Raum) => dachFenster(x, dg, band, haus, belNeu, achsenUnten, fugenK);
              if (stube) { licht(stube); if (seite && quergiebelSetzen(stube, dg, band, haus, belNeu, achsenUnten, seite, w, Math.min(saalAb(p.zimmer + 1.5) - stube.m2, dachFrei(), bisGross(p.raeume)))) mitGiebel = true; }
              for (const x of p.raeume) if (x !== stube) licht(x);
            }
            if (attika) {
              // Zu dunkel ist zu dunkel: das steht vor der Küche fest und spart ihre Suche.
              const dunkel = p.raeume.find(x => (x.art === 'wohnen' || x.art === 'zimmer') && x.fenster.reduce((s, f) => s + f.flaeche, 0) < x.m2 / 10 - 1e-6);
              if (dunkel) { grund ||= `${dunkel.name} mit weniger als einem Zehntel Fenster`; return null; }
            }
            // Wo das Gelände am Haus über dem Boden liegt, haben die Fenster eine Brüstung.
            if (!attika) for (const x of p.raeume) bruestungAmHang(x, hier, g.bis - g.von);
            // Bergseitig liegt der Sockel im Erdreich: dort gibt es keine Fenster.
            if (imSockel) for (const x of p.raeume) { x.fenster = x.fenster.filter(f => f.seite !== 'hinten'); x.fassaden = x.fassaden.filter(sd => sd !== 'hinten'); }
            // Die Küche sucht ihre Wand im fertigen Raum (kueche.ts); unter der Schräge lieber nicht am Kniestock.
            const wek = p.raeume.find(x => x.art === 'wohnen');
            // Ein Saal bleibt einer (regeln.ts): das steht vor der Suche nach der Küche fest.
            if (wek && !saalErlaubt && wek.m2 > saalAb(p.zimmer + 1.5) + 1e-6) { grund ||= `${SAAL_REGEL}: ${de(wek.m2)} m²`; return null; }
            const niedrig = (q: Rechteck) => (dg?.quer ? (q.x0 < band.x0 + 0.1 || q.x1 > band.x1 - 0.1 ? 2 : 0) : dg && (q.y0 < band.y0 + 0.1 || q.y1 > band.y1 - 0.1) ? 2 : 0);
            if (!wek || !(kuecheStellen(wek, p.raeume, p.tueren, p.zimmer + 1.5, niedrig, hoch) || badTuerVersetzen(wek, p.raeume, p.tueren, p.zimmer + 1.5, niedrig, hoch))) { grund ||= 'keine Wand für eine Küchenzeile, ohne einen Weg zu verstellen'; return null; }
            // Ein Zimmer mehr verlangt auch die Küche und das WC dazu: ab 4.5 Zimmern 3.60 m Zeile und ein zweites WC, sonst wird nicht aufgeteilt.
            if (geteilt && p.zimmer >= 3 && (zeileLaenge(wek) < 3.6 - 1e-6 || !(trakt?.nass || p.raeume.some(r => r.art === 'dusche')))) return null;
            // Unter der Schräge hat jede Tür ihre lichte Höhe, auch wenn sie aus einem Muster ohne Schräge kommt (dachgeschoss.ts).
            if (hoch && p.tueren.some(t => !hoch.hoch(tuerRechteck(t)))) { grund ||= `eine Tür unter der Schräge mit weniger als ${STEHHOEHE.toFixed(2)} m lichter Höhe`; return null; }
            const wohnraeume = p.raeume.filter(x => x.art === 'wohnen' || x.art === 'zimmer');
            const ecken = p.raeume.flatMap(x => x.teile.flatMap(ring));
            const nr = `${kurzHaus} ${kurz}-${n + 1}`;
            const wg: Wohnung = {
              nr, haus: name, geschoss: g.name, zimmer: p.zimmer + 1.5, raeume: p.raeume,
              hnf: p.raeume.filter(x => x.flaechenart === 'HNF').reduce((s, x) => s + x.m2, 0),
              nnf: p.raeume.filter(x => x.flaechenart === 'NNF').reduce((s, x) => s + x.m2, 0),
              vf: p.raeume.filter(x => x.flaechenart === 'VF').reduce((s, x) => s + x.m2, 0),
              balkon: 0, ...(trakt ? { trakt: trakt.haus } : {}),
              ausrichtung: [...new Set(wohnraeume.flatMap(x => x.fassaden.map(s => himmel(winkel(s)))))],
              fluchtweg: Math.max(...ecken.map(e => Math.hypot(e[0] - p.eingang[0], e[1] - p.eingang[1]))),
              muster: p.muster,
            };
            // Der Aussenraum steht mit dem Grundriss fest: eben vor der Tür, in der Loggia, auf dem Rücksprung oder als Balkon.
            const po = platzOrt(g), aus0: Rechteck = { x0: band.x0 - w, y0: band.y0 - w, x1: band.x1 + w, y1: band.y1 + w };
            const l = !mitLoggia && !schnitt && !p.raeume.some(x => x.art === 'loggia') ? null : loggia(wg);
            wg.aussenplatz = l ? l
              : attika && !dg ? terrasse(wg, band, aus0, po)
                : imSockel ? sitzplatz(wg, band, { ...po, seiten: ['vorn'], gelaende: sockelBoden(po) }, eingaenge.map(e => vorEingang(e, k)))
                  : // Kein Garten an der Strasse, auch wo das Gelände nur dort eben ist.
                  (gartenGeschoss ? sitzplatz(wg, band, { ...po, seiten: po.seiten.filter(s => !zurStrasse(winkel(s), v.ort)) }, eingaenge.map(e => vorEingang(e, k))) : null)
                  // Unter dem Dach nie ein Balkon: er hing als einziger vor der Giebelwand (Abnahme 24. Dezember, Kloten).
                  ?? (dg ? null : balkon(wg, band, auchNord ? po : { ...po, seiten: po.seiten.filter(s => !nachNorden(winkel(s))) }, raumArt));
            if ((schnitt || raumArt === 'zimmer' || auchNord) && !wg.aussenplatz) return null;
            wg.balkon = wg.aussenplatz?.m2 ?? 0;
            // Gemessen wird die ganze Wohnung, mit ihren Zimmern im Trakt.
            if (trakt) wg.fluchtweg = Math.max(wg.fluchtweg, ((q: Punkt) => Math.hypot(q[0] - p.eingang[0], q[1] - p.eingang[1]))(punktAn(k, trakt.tuer.seite, trakt.tuer.bei)) + trakt.weit);
            const bef = befundeWohnung(trakt ? { ...wg, raeume: [...wg.raeume, ...trakt.imWirt], hnf: wg.hnf + trakt.hnf } : wg, winkel, kernzone, recht?.kanton !== 'SZ');
            const hart = bef.find(b => b.hart && !b.ok && !(saalErlaubt && b.regel === SAAL_REGEL));

            if (hart) { grund ||= `${hart.regel}: ${hart.ist}`; return null; }
            if (p.muster === 'dach' && zeileLaenge(wek) < (p.zimmer >= 3 ? 3.6 : 2.5) - 1e-6) { grund ||= 'die Küchenzeile wäre zu kurz'; return null; }
            // Die Küche kann die Badtür versetzt haben (badTuerVersetzen): dann gilt es noch einmal.
            if (p.muster === 'dach' && p.raeume.some(r => r.art === 'bad' && ausstattung(r, p.tueren).length < 3)) { grund ||= 'das Bad ist mit seiner Tür nicht einzurichten'; return null; }
            // Zuletzt der ganze Weg durch die Wohnung, wie begehbar.ts ihn am Haus nachprüft: in jedem Geschoss (Abnahme
            // 25. Dezember, Uster: die Küchenzeile stand in zwei Obergeschossen vor der Zimmertür, geprüft wurde nur das Attika).
            const verstellt = imSockel ? null : wohnungBegehbar(p.raeume, p.tueren, p.tueren.find(t => t.achse === 'y' && t.breite >= MASSE.tuer - 1e-6 && Math.abs(t.bei - p.eingang[1]) < 0.01 && Math.abs((t.wand[0] + t.wand[1]) / 2 - p.eingang[0]) < 0.3) ?? p.tueren[p.tueren.length - 1], w);
            if (verstellt) { grund ||= verstellt; return null; }
            for (const sd of ['vorn', 'hinten'] as const) belNeu.frei[sd] += offenBis;
            return { wg, bef, tueren: p.tueren, hinweise: p.hinweise, haus: hausRaeume, ...(trakt ? { trakt } : {}), dachBel: belNeu, geteilt };
          };
          const planen = (mitLoggia: boolean, schnitt: Seite | null, raumArt: 'wohnen' | 'zimmer' = 'wohnen', auchNord = false) => {
          kand.length = 0;
          for (const lg0 of lagen) {
            const ohneL = !!schnitt || (!mitLoggia && !!lg0.ohneLoggia);
            let gefunden: (typeof kand)[number] = null;
            const suchen = (ohneLoggia: boolean) => {
              for (let zm = zmHier; zm >= 0 && !gefunden; zm--) {
                const p0 = planeWohnung(st, { ...lg0, ohneLoggia }, zm), p = 'grund' in p0 ? p0 : mitTrakt(p0);
                if ('grund' in p) { grund ||= p.grund; continue; }
                gefunden = probe(p, mitLoggia, schnitt, raumArt, auchNord);
              }
            };
            erdreich = false;
            suchen(ohneL);
            if (!gefunden && erdreich && !ohneL && !mitLoggia) suchen(true);
            kand.push(gefunden);
            if (gefunden && !ortMuster) break;
          }
          // Über Eck und durchgesteckt (Strasse gegenüber der Sonne) darf es ein Zimmer weniger sein, wenn das gewohnte Muster dafür Zimmer an die Strasse legt und die
          // Wohnung nicht mehr als 15 % Hauptnutzfläche verliert (Annahme; Felsenrain: «keine einseitig zur Lärmseite
          // orientierten Wohnungen», Schlafzimmer abgewandt). Die Befunde nennen es.
          let wahl = null as (typeof kand)[number];
          for (const c of kand) {
            if (!c) continue;
            if (alleMuster) { if (!wahl || wert(c) > wert(wahl) + 1e-9) wahl = c; continue; }
            const ortGilt = !!wahl && (wahl.wg.muster === 'eck' || (wahl.wg.muster === 'laerm' && k.grundriss === 'durchgesteckt'))
              && lautZimmer(c) > 0 && lautZimmer(wahl) === 0 && wahl.wg.zimmer - wahl.geteilt >= c.wg.zimmer - c.geteilt - 1 && wahl.wg.hnf >= 0.85 * c.wg.hnf;
            if (!wahl || (!ortGilt && (c.wg.zimmer > wahl.wg.zimmer || nutzen(wahl.wg) < 0.9 * nutzen(c.wg)))) wahl = c;
          }
          return wahl;
          };
          // Unter dem Dach und im Attika sucht dachplan.ts die Lage der Räume; jede wird mit dem besten Aussenraum geprüft: im
          // Dachgeschoss Loggia im Giebel oder Dacheinschnitt, zur Sonne und Ruhe zuerst. Es gilt die mit der meisten Fläche
          // und den meisten Zimmern (WERT), nicht die erste.
          function dachWahl(): Kand | null {
            const po = platzOrt(g), offenS = (s: Seite) => !(angebaut(s) || (dg?.quer ? !amGiebel(s) : dg && (s === 'anfang' ? dg.walmEnden[0] : s === 'ende' && dg.walmEnden[1])));
            const gut = (s: Seite) => (!offenS(s) ? null : (nachNorden(winkel(s)) ? 0 : 0.5) + 0.5 * aussenWert([s]));
            const plaene = (n: number) => dachPlaene({ ...st, vorKern: t.vorKern }, { ...lage, ...(zone ?? {}), gut, hoch, ...(amKern ? { amKern } : {}), ...(zone ? { zu: zone === geteilt?.vorn ? 'ya' as const : 'yb' as const } : {}) }, Math.min(3, zmMax), n);
            const kopie = (p: WohnungsPlan): WohnungsPlan => ({ ...p, raeume: p.raeume.map(r => ({ ...r })), tueren: p.tueren.map(x => ({ ...x })), hinweise: [] });
            const seiten = po.seiten.filter(offenS).sort((a, b) => Number(nachNorden(winkel(a))) - Number(nachNorden(winkel(b))));
            const traufen = recht?.dachaufbau?.einschnitt && !kernzone && !dg?.quer;
            // Neben einer Fuge bleibt dem Dach ohne Einschnitt nur der Giebel am Treppenhaus (Uster, Haus A: die Wohnung unter dem Dach hatte
            // keinen Aussenraum, weil dort in jedem Plan das Bad lag).
            const kern = t.s === 1 ? 'anfang' : 'ende', stirn = t.s === 1 ? 'ende' : 'anfang', aussenKern = st.xE - t.s * (MASSE.wandTragend + t.vorKern);
            const amKern = gegliedert && !!dg && !dg.quer && !traufen && !offenS(stirn) && offenS(kern) && Math.abs(aussenKern - (t.s === 1 ? band.x0 : band.x1)) < 0.02;
            let best: Kand | null = null, n = 0;
            /** Mit Quergiebel; geht der Plan so nicht auf (die Zimmer haben dann weniger Aufbauten), derselbe ohne ihn. */
            const mitUndOhne = (versuch: () => Kand | null): Kand | null => { mitGiebel = false; const x = versuch(); if (x || !mitGiebel || ohneGiebel) return x; ohneGiebel = true; const y = versuch(); ohneGiebel = false; return y; };
            // Hat keine der ersten Lagen einen Aussenraum, sucht es unter dem Dach weiter: eine Wohnung ohne ist die letzte Wahl.
            // Springt das Attika nirgends weit genug für eine Terrasse zurück, ist sie umsonst: in 60 Attikas aus der Zufallsprüfung
            // brauchte sie zwei Drittel der Rechenzeit und fand nie eine.
            const weiter = !!dg || Math.max(band.y0 - w, T - w - band.y1, band.x0 - w, L - w - band.x1) >= TERRASSE_MIN;
            for (const [von, bis] of weiter ? [[0, 30], [30, 120]] : [[0, 30]]) for (const p0 of n ? [] : plaene(bis).slice(von)) {
              if (n >= 4) break;
              const p = mitTrakt(p0);
              if ('grund' in p) continue;
              let c: Kand | null = null;
              if (dg) for (const s of seiten) {
                const laengs = traufSeiten(dg).includes(s);
                if (laengs && !traufen) continue;
                const x = mitUndOhne(() => (laengs ? probe(kopie(p), false, null, 'wohnen', false, s as 'vorn' | 'hinten') : probe(kopie(p), false, s)));
                if (x && (!c || wert(x) > wert(c) + 1e-9)) c = x;
              }
              // Weiter hinten zählt unter dem Dach nur noch ein Aussenraum: eine Wohnung ohne steht schon fest.
              if (!c && !(dg && von && best)) { grund = ''; c = mitUndOhne(() => probe(kopie(p), false, null)); }
              if (!c) continue;
              // Eine Lage ohne Aussenraum gilt nur, solange keine mit einem gefunden ist.
              if (c.wg.aussenplatz) n++;
              const mit = Number(!!c.wg.aussenplatz) - Number(!!best?.wg.aussenplatz);
              if (!best || mit > 0 || (!mit && wert(c) > wert(best) + 1e-9)) best = c;
            }
            return best;
          }
          if (klein) {
            const po = platzOrt(g), kopie = (): WohnungsPlan => ({ ...klein, raeume: klein.raeume.map(r => ({ ...r })), tueren: klein.tueren.map(x => ({ ...x })), hinweise: [] });
            const seiten = po.seiten.filter(s => !angebaut(s) && !ganzImErdreich(po, s));
            const kandK = [probe(kopie(), false, null), ...seiten.map(s => probe(kopie(), false, s))].filter((x): x is Kand => !!x);
            return { wahl: kandK.find(x => x.wg.aussenplatz) ?? null, grund };
          }
          // Erst der Grundriss, wie ihn das Geschoss verlangt; hat die Wohnung so keinen Aussenraum, mit Loggia aus dem
          // Muster, dann mit einer Loggia, die aus dem Wohnen geschnitten ist, an der besten Seite zuerst.
          let wahl = attika ? dachWahl() : null;
          // Ein Quergiebel kostet nie Wohnfläche: bringt die Suche ohne ihn mehr, gilt ihr Plan.
          if (wahl?.wg.raeume.some(r => r.fenster.some(f => f.quergiebel))) { ohneGiebel = true; const schlicht = dachWahl(); ohneGiebel = false; if (schlicht && schlicht.wg.hnf > wahl.wg.hnf + 0.05) wahl = schlicht; }
          // Im Dach gehören die Zimmer des Trakts nur dazu, wenn die Wohnung mit ihnen mehr wert ist; sonst ist er dort Estrich.
          if (attika && trakteHier.length) {
            ohneTrakt = true;
            const allein = dachWahl(), mehr = (c: Kand) => wert(c) + (c.trakt?.hnf ?? 0) + (c.wg.aussenplatz ? 20 : 0);
            if (!wahl || (allein && mehr(allein) > mehr(wahl) + 1e-9)) wahl = allein;
          }
          wahl ??= planen(false, null);
          // Im Erdgeschoss ersetzt der Sitzplatz die Loggia. Hält die Wohnung ihre Masse nur mit ihr, steht sie auch dort, wie in den
          // Geschossen darüber (sechste Abnahme, Horgen: 208 m² «nicht geplant» unter einer Wohnung, die mit Loggia aufging).
          if (!wahl && !attika && !imSockel && lage.ohneLoggia) wahl = planen(true, null);
          if (wahl && !wahl.wg.aussenplatz && wahl.wg.muster !== 'dach') {
            const po = platzOrt(g), basis = wahl, seiten = po.seiten.filter(s => (dg ? amGiebel(s) : !imSockel || s === 'vorn') && (!!dg || !ganzImErdreich(hier, s)));
            const gut = (l: (() => typeof wahl)[]) => l.map(f => f()).filter((x): x is NonNullable<typeof x> => !!x?.wg.aussenplatz);
            let alle = gut([...(lage.ohneLoggia && !dg ? [() => planen(true, null)] : []), ...seiten.filter(s => !nachNorden(winkel(s))).map(s => () => planen(false, s))]);
            // Nach Norden erst, wenn es zur Sonne nicht geht, oder nur mit einer viel kleineren Wohnung.
            const genug = (l: typeof alle) => l.some(x => x.wg.zimmer >= Math.min(basis.wg.zimmer, Math.max(2.5, basis.wg.zimmer - 1)));
            if (!genug(alle)) alle.push(...gut([() => planen(false, null, 'wohnen', true), ...seiten.filter(s => nachNorden(winkel(s))).map(s => () => planen(false, s))]));
            // Der einzige Aussenraum gehört ans Wohnen, auch wenn es Zimmer kostet (Abnahme 25. Dezember, Kehlhofstrasse 22, Haus B: Balkon
            // vor dem Schlafzimmer; fünfte Abnahme, Uster: dasselbe, obwohl das Wohnen an zwei Fassaden lag). Vor einem Zimmer nur, wo am
            // Wohnen keiner geht oder die Wohnung sonst kein Zimmer behielte; eine Loggia darin nur, bevor es keinen gibt. Die Regel
            // «Privater Aussenraum» nennt es.
            if (!alle.some(x => x.wg.zimmer >= Math.min(basis.wg.zimmer, 2.5))) alle.push(...gut([() => planen(false, null, 'zimmer', true)]));
            if (!alle.length) alle = gut(seiten.map(s => () => planen(false, s, 'zimmer')));
            const lautOrt = (x: Kand) => (k.grundriss === 'durchgesteckt' || k.grundriss === 'ueberEck' ? lautZimmer(x) : 0);
            // Der erste ohne Verlust an Zimmern und, wo der Ort es verlangt, ohne ein Zimmer mehr an der Strasse, sonst der mit den meisten Zimmern.
            wahl = alle.find(x => x.wg.zimmer >= basis.wg.zimmer && lautOrt(x) <= lautOrt(basis)) ?? alle.find(x => x.wg.zimmer >= basis.wg.zimmer) ?? alle.sort((a, b) => b.wg.zimmer - a.wg.zimmer || lautOrt(a) - lautOrt(b))[0] ?? basis;
          }
          // Mit einem anderen Aussenraum ist «ohne Loggia» keine Lücke.
          if (wahl?.wg.aussenplatz) wahl.hinweise = wahl.hinweise.filter(h => !h.startsWith('ohne Loggia'));
          if (wahl && (wahl.wg.muster === 'eck' || wahl.wg.muster === 'laerm')) {
            const andere = kand.filter((c): c is NonNullable<typeof c> => !!c && c !== wahl).sort((a, b) => b.wg.zimmer - a.wg.zimmer)[0];
            if (andere && andere.wg.zimmer > wahl.wg.zimmer) wahl.hinweise.push(`${wahl.wg.muster === 'eck' ? 'über Eck' : 'mit Nebenraumschicht an der Strasse'} mit ${de(wahl.wg.zimmer, 1)} statt ${de(andere.wg.zimmer, 1)} Zimmern: das gewohnte Muster legte ${lautZimmer(andere)} Zimmer an die Strasse (Annahme: bis 15 % weniger Hauptnutzfläche für ruhige Zimmer; wirtschaftlich zu begründen, Tim und Julian entscheiden)`);
          }
          return { wahl, grund };
        };
        // Wo das Recht nur wenige Wohnungen je Haus zulässt (Lachen, W2), hat ein grosses Geschoss eine einzige: dort steht sie auch mit
        // einem Saal da, mit dem harten Befund, statt als leeres Feld. Empfohlen wird sie nie.
        const planeTeil = (t: Teil, weg: number, klein: WohnungsPlan | null = null, zone: Zone | null = geteilt?.hinten ?? null) => {
          const r = planeMit(t, weg, klein, zone, false);
          return r.wahl || !(k.wohnungenHoechstens || saalNot) ? r : planeMit(t, weg, klein, zone, true);
        };
        // Die Haustüren im Erdgeschoss: an der Stirnseite, wo das Treppenhaus dort steht; sonst ein Durchgang neben den
        // Läufen, von der Wohnung, die dabei weniger verliert.
        const nimmt = new Map<number, number>();
        if (g.name === 'Erdgeschoss') for (const [ti, t] of bel.teile.entries()) if (t.art === 'kern') {
          const ki = bel.teile.slice(0, ti).filter(x => x.art === 'kern').length;
          const stirn = Math.abs(t.x0 - w) < 0.01 ? 'anfang' as const : Math.abs(t.x0 + t.breite - (L - w)) < 0.01 ? 'ende' as const : null;
          // Auf das Zwischenpodest, wo es ebenerdig zu tief im Hang läge (eingang.ts): es kostet keine Wohnung Fläche.
          if (podestTuer) { const e = eingangPodest(ki, kerne[ki], g.bis - g.von); eingaenge.push(e); tueren.push(eingangTuer(e, k, w)); continue; }
          if (stirn && stirnFrei(stirn)) { const e = eingangStirn(ki, stirn, yKern); eingaenge.push(e); tueren.push(eingangTuer(e, k, w)); continue; }
          // Ein Zimmer zählt wie 15 m² Fläche, an der Strasse halb so viel, wo die Sonne gegenüber liegt (Annahme).
          const laut = (x: Wohnung) => x.raeume.filter(r => r.art === 'zimmer' && r.fassaden.some(sd => zurStrasse(winkel(sd), v.ort))).length;
          const wert = (x: ReturnType<typeof planeTeil>) => (x.wahl ? x.wahl.wg.zimmer * 15 + nutzen(x.wahl.wg) - (k.grundriss === 'durchgesteckt' ? 7.5 * laut(x.wahl.wg) : 0) : -200), bisher = eingaenge;
          const kand = [ti - 1, ti + 1].flatMap(j => {
            const n0 = bel.teile[j];
            if (n0?.art !== 'wohnung') return [];
            const d = durchgang(ki, n0.s === 1 ? n0.x0 : n0.x0 + n0.breite, n0.s, w, yKern);
            const ohneIhn = wert(planeTeil(n0, 0));
            eingaenge = [...bisher, d.eingang];
            const mitIhm = wert(planeTeil(n0, DURCHGANG_MIT_WAND));
            eingaenge = bisher;
            return [{ j, d, verlust: ohneIhn - mitIhm }];
          }).sort((a, b) => a.verlust - b.verlust);
          const c = kand[0];
          if (!c) continue;
          nimmt.set(c.j, DURCHGANG_MIT_WAND);
          eingaenge = [...bisher, c.d.eingang];
          kerne[ki].nebenraeume = [...kerne[ki].nebenraeume, c.d.raum];
          raeume.push(c.d.raum);
          tueren.push(eingangTuer(c.d.eingang, k, w), c.d.oeffnung);
        }
        const keller = g.art === 'unter' && (!!g.nurNebenraeume || (!!k.hang && !k.sockel));
        // Die Tür durch die Fuge: der Flügel setzt sie, das Haupthaus zeichnet dieselbe Öffnung auf seinem Podest.
        let vomPodest: Grundriss['vomPodest'];
        const zumPodest = (t: NonNullable<Grundriss['vomPodest']>, auf: 1 | -1 | null) => { vomPodest = t; if (auf) tueren.push({ achse: 'y', bei: t.bei, wand: t.wand, breite: MASSE.tuer, auf }); };
        const zuGaesten = (form?.gaeste ?? []).flatMap(h => { const halb = istHalb(h.koerper), t = h.grundrisse.find(x => Math.abs(x.geschoss.von - (halb ? g.bis : g.von)) < 0.01)?.vomPodest, q = t && imWirt(k, h.koerper, t, w); return q ? [{ ...q, ...(halb ? { hoehe: (g.bis - g.von) * (kerne[0]?.podestAnteil ?? 0.5) } : {}) }] : []; });
        for (const q of zuGaesten) tueren.push({ achse: 'y', bei: q.bei, wand: q.wand, breite: MASSE.tuer, auf: q.seite === 'ende' ? 1 : -1, ohneBlatt: true, ...(q.hoehe ? { hoehe: q.hoehe } : {}) });
        // Ebenso die Tür in den Trakt; im Wohngeschoss hat sie die Wohnung schon gezeichnet.
        const zumTrakt = (t: TraktTuer): [number, number] => { const wandS = wandAn(k, t.seite, w); zuGaesten.push({ seite: t.seite, bei: r3(t.bei), wand: wandS }); return wandS; };
        if (keller) for (const { tuer: x } of trakte) { const wandS = zumTrakt(x); tueren.push({ achse: x.seite === 'anfang' || x.seite === 'ende' ? 'y' : 'x', bei: r3(x.bei), wand: wandS, breite: MASSE.tuer, auf: x.seite === 'ende' || x.seite === 'vorn' ? 1 : -1, ohneBlatt: true }); }
        if (geteilt) for (const [ti, t] of bel.teile.entries()) if (t.art === 'kern') {
          const ki = bel.teile.slice(0, ti).filter(x => x.art === 'kern').length, q = gangVon(geteilt, t.x0, t.x0 + t.breite);
          kerne[ki].nebenraeume = [...kerne[ki].nebenraeume, q.gang, ...q.neben];
          raeume.push(q.gang, ...q.neben);
          tueren.push(...q.tueren);
        }
        for (const [ti, t0] of bel.teile.entries()) {
          if (t0.art !== 'wohnung') continue;
          // Im zurückspringenden Attika nur der Teil des Streifens unter dem Dach.
          const tx0 = Math.max(t0.x0, band.x0), tx1 = Math.min(t0.x0 + t0.breite, band.x1);
          if (tx1 - tx0 < (attika ? 1.3 : 3)) {
            // Ein schmaler Rest neben dem Treppenhaus: als «nicht geplant» gezeichnet, nicht als graue Fläche ohne Namen.
            if (tx1 - tx0 > 0.3) { frei.push(raum('frei', dg ? 'Estrich' : 'nicht geplant', [{ x0: tx0, y0: band.y0, x1: tx1, y1: band.y1 }], 'AF')); raeume.push(frei[frei.length - 1]); }
            continue;
          }
          // Im Kopfbau reicht auch der Bereich vor dem Treppenhaus nur bis unter die Schräge.
          const kernT0 = dg?.quer && t0.vorKern > 0 ? bel.teile.find(x => x.art === 'kern' && Math.abs(t0.s === 1 ? x.x0 + x.breite + MASSE.wandTragend - t0.x0 : x.x0 - MASSE.wandTragend - t0.x0 - t0.breite) < 0.01) : null;
          const vorKern = kernT0 ? Math.max(0, t0.s === 1 ? kernT0.x0 + kernT0.breite - Math.max(kernT0.x0, band.x0) : Math.min(kernT0.x0 + kernT0.breite, band.x1) - kernT0.x0) : t0.vorKern;
          const t: Teil = tx0 === t0.x0 && tx1 === t0.x0 + t0.breite && vorKern === t0.vorKern ? t0 : { ...t0, x0: tx0, breite: tx1 - tx0, vorKern };
          // Am Hang ohne freien Sockel steckt das Untergeschoss auch talseitig im Erdreich: keine Wohnung, sondern
          // Keller und Technik des Hauses (§ 302 Abs. 2 PBG; Jury 19. Dezember: «Ist der Unterschied zu klein, gibt es
          // keine Sockelwohnung, sondern Keller und Garage»), mit einer Tür vom Geschosspodest.
          if (keller) {
            frei.push(raum('reduit', 'Keller und Technik (Haus)', [{ x0: t.x0, y0: band.y0, x1: t.x0 + t.breite, y1: band.y1 }], 'NNF'));
            raeume.push(frei[frei.length - 1]);
            if (gast) { zumPodest({ seite: gast.seite, bei: (gast.vorplatz[0] + gast.vorplatz[1]) / 2, wand: gast.s === 1 ? [0, w] : [L - w, L] }, t.s); continue; }
            const xk = t.s === 1 ? t.x0 - MASSE.wandTragend : t.x0 + t.breite;
            tueren.push({ achse: 'y', bei: yKern - MASSE.vorplatz / 2, wand: [xk, xk + MASSE.wandTragend], breite: 0.9, auf: t.s });
            continue;
          }
          let { wahl: plan, grund } = planeTeil(t, nimmt.get(ti) ?? 0);
          const vordere: (typeof plan)[] = [];
          if (geteilt) {
            // Vorn dieselbe Breite nochmals; vor dem Podest eine Kleinwohnung, wo sie Platz hat, sonst gehört der Bereich der Wohnung links (ohne eine: rechts).
            const kernT = bel.teile.find(x => x.art === 'kern' && Math.abs(t.s === 1 ? x.x0 + x.breite + MASSE.wandTragend - t.x0 : x.x0 - MASSE.wandTragend - t.x0 - t.breite) < 0.01);
            const vorPodest = t.s === -1 || !bel.teile.slice(0, ti - 1).length, kl = vorPodest && kernT ? kleinwohnung(kernT.x0, kernT.breite, geteilt.vorn.kernVorn, band.y1) : null;
            const n0 = n;
            if (plan) n++;
            const vk = kl ? planeTeil(t, 0, kl, geteilt.vorn).wahl : null;
            if (vk) n++;
            const vorn = planeTeil(vorPodest && kernT && !vk ? { ...t, vorKern: kernT.breite } : t, 0, null, geteilt.vorn);
            n = n0;
            vordere.push(vk, vorn.wahl);
            if (!vorn.wahl) {
              frei.push(raum('frei', dg ? 'Estrich' : 'nicht geplant', [{ x0: t.x0, x1: t.x0 + t.breite, y0: geteilt.vorn.ya, y1: band.y1 }], 'AF'));
              raeume.push(frei[frei.length - 1]);
              hinweise.push(`${kurz}, ${de(t.breite, 2)} m breiter Streifen vorn: keine Wohnung, die alle Mindestmasse hält (${vorn.grund || 'zu klein'}).`);
            }
          }
          // Eine Wohnung über WOHNUNG_MAX gibt den Bereich vor dem Treppenhaus als eigene Wohnung ab, wo beide aufgehen.
          let zweite: typeof plan = null;
          // Über 150 m² nimmt niemand eine Wohnung: im Haus mit Flügel bekommt sie wenigstens das Reduit, das ihr sonst fehlt, und zählt dann weniger
          // Wohnfläche. Ein Haus von heute ändert sich dadurch nicht.
          if (plan && !attika && gegliedert && plan.wg.hnf > WOHNUNG_GROSS) { mitReduit = true; const mit = planeTeil(t, nimmt.get(ti) ?? 0); mitReduit = false; if (mit.wahl && mit.wahl.wg.hnf <= WOHNUNG_GROSS) ({ wahl: plan, grund } = mit); }
          if (plan && !attika && !geteilt && t.vorKern > 0 && !k.wohnungenHoechstens && plan.wg.hnf > (wahl.mix?.[5.5] ? WOHNUNG_GROSS : WOHNUNG_MAX)) {
            const kernT = bel.teile.find(x => x.art === 'kern' && Math.abs(t.s === 1 ? x.x0 + x.breite + MASSE.wandTragend - t.x0 : x.x0 - MASSE.wandTragend - t.x0 - t.breite) < 0.01);
            const kl = kernT ? kleinwohnung(kernT.x0, kernT.breite, yKern, band.y1) : null, ohneVk = kl ? planeTeil({ ...t, vorKern: 0 }, nimmt.get(ti) ?? 0) : null;
            if (kl && ohneVk?.wahl) { n++; zweite = planeTeil(t, 0, kl).wahl; n--; if (zweite) ({ wahl: plan, grund } = ohneVk); }
          }
          // Die Wohnungstür des Flügels steht in der Mauer der Fuge, nicht in einer Wand neben einem Treppenhaus.
          if (gast && plan) for (const t of plan.tueren) if (t.achse === 'y' && t.breite >= MASSE.tuer - 1e-6 && Math.abs((gast.s === 1 ? t.wand[1] : t.wand[0]) - (gast.s === 1 ? w : L - w)) < 0.01) { t.wand = gast.s === 1 ? [0, w] : [L - w, L]; zumPodest({ seite: gast.seite, bei: t.bei, wand: t.wand }, null); }
          for (const wahl of [plan, zweite, ...vordere]) if (wahl) {
            if (wahl.trakt) zumTrakt(wahl.trakt.tuer);
            Object.assign(dachBel, wahl.dachBel);
            befundeH.push(...wahl.bef);
            raeume.push(...wahl.haus); frei.push(...wahl.haus);
            tueren.push(...wahl.tueren);
            moebelStellen(wahl.wg.raeume, wahl.tueren);
            for (const h of wahl.hinweise) hinweise.push(`${wahl.wg.nr}: ${h}.`);
            wohnungen.push(wahl.wg); raeume.push(...wahl.wg.raeume); n++;
          }
          if (plan) continue;
          // Keine Wohnung, die alle Mindestmasse hält: der Streifen bleibt leer, und es steht da, warum.
          const x0 = t.x0, x1 = t.x0 + t.breite;
          const leer: Rechteck = { x0, y0: band.y0, x1, y1: geteilt ? geteilt.wand[0] : band.y1 };
          // Unter dem Dach ist es ein Estrich mit Grund, sonst eine offene Stelle des Plans.
          frei.push(raum('frei', dg ? 'Estrich' : 'nicht geplant', [leer], 'AF'));
          raeume.push(frei[frei.length - 1]);
          hinweise.push(`${kurz}, ${de(t.breite, 2)} m breiter Streifen${dg ? ' als Estrich' : ''}: keine Wohnung, die alle Mindestmasse hält (${grund || 'zu klein'}).`);
        }
        // Der Bereich vor dem Treppenhaus, wo keine Wohnung ihn nimmt: er bleibt als Teil des Treppenhauses frei.
        for (const t of bel.teile.filter(x => x.art === 'kern')) {
          const vk: Rechteck = { x0: dg?.quer ? Math.max(band.x0, t.x0) : t.x0, y0: Math.max(band.y0, (geteilt ? geteilt.vorn.kernVorn : yKern) + MASSE.wandTragend), x1: dg?.quer ? Math.min(band.x1, t.x0 + kb) : t.x0 + kb, y1: band.y1 };
          if (rechteckM2(vk) < 0.5) continue;
          const belegt = raeume.some(x => x.art !== 'treppenhaus' && x.teile.some(q => q.x0 < vk.x1 - 0.01 && q.x1 > vk.x0 + 0.01 && q.y0 < vk.y1 - 0.01 && q.y1 > vk.y0 + 0.01));
          if (belegt) continue;
          // Ein Raum des Hauses mit Tür vom Geschosspodest und Fenster, statt «nicht geplant» ohne beides (Abnahme 25. Dezember,
          // Winterthur): im Erdgeschoss für Velos und Kinderwagen, darüber ein Abstellraum.
          const hausraum = !keller && !dg && kb >= 1.2 && vk.y1 - vk.y0 >= 1.2 && Math.abs(yVor - yKern) < 0.01;
          frei.push(keller ? raum('reduit', 'Keller und Technik (Haus)', [vk], 'NNF') : hausraum ? raum('reduit', g.name === 'Erdgeschoss' ? VELORAUM : 'Abstellraum (Haus)', [vk], 'NNF') : raum('frei', dg ? 'Estrich' : 'nicht geplant', [vk], 'AF'));
          if (hausraum) { const r = frei[frei.length - 1]; r.fenster = hausFenster(vk, band); if (fugenK.length) ohneFuge(r, fugenK); }
          raeume.push(frei[frei.length - 1]);
          if (keller || hausraum) tueren.push({ achse: 'x', bei: t.x0 + kb / 2, wand: [vk.y0 - MASSE.wandTragend, vk.y0], breite: 0.9, auf: 1 });
        }
        for (const c of kerne) { fensterSetzen(c.treppenhaus, band, []); if (fugenK.length) ohneFuge(c.treppenhaus, fugenK); if (dg) dachFenster(c.treppenhaus, dg, band, { laenge: L, tiefe: T }, dachBel, achsenUnten, fugenK); }
        // Wo die Haustür an der Stirnseite steht, ist dort kein Fenster am Geschosspodest.
        for (const e of eingaenge) if (!e.raum) kerne[e.kern].treppenhaus.fenster = kerne[e.kern].treppenhaus.fenster.filter(f => f.seite !== e.seite);
        if (dg) estrichZugang(frei, kerne, wohnungen, tueren, hochVon(dg, { laenge: L, tiefe: T }), raeumeUnten);
        if (g.art === 'voll') raeumeUnten = raeume;
        umrisseSetzen(raeume);

        // Innen und aussen; im Attika mit dem Treppenhaus, wo es über den Rücksprung reicht.
        let innenF = alsFlaeche(band), aussenF = alsFlaeche({ x0: band.x0 - w, y0: band.y0 - w, x1: band.x1 + w, y1: band.y1 + w });
        if (!attika && g.art === 'voll' && Math.abs(g.bis - obenVoll) < 0.01) for (const s of ['vorn', 'hinten'] as const)
          achsenUnten[s] = [...wohnungen.flatMap(x => x.raeume).flatMap(x => x.fenster).filter(f => f.seite === s).map(f => (f.a[0] + f.b[0]) / 2),
            ...wohnungen.flatMap(x => x.raeume).filter(x => x.art === 'loggia' && x.offen?.includes(s)).map(x => (x.teile[0].x0 + x.teile[0].x1) / 2)];
        // Der Quergiebel reicht mit seinen Wangen bis an die Fassade.
        const nischen = dg ? wohnungen.flatMap(x => x.raeume).flatMap(x => x.fenster).filter(f => f.quergiebel).map((f): Rechteck => ({ x0: f.quergiebel![0], x1: f.quergiebel![1], y0: f.seite === 'vorn' ? band.y1 : w, y1: f.seite === 'vorn' ? T - w : band.y0 })) : [];
        if (nischen.length) innenF = vereint(innenF, ...nischen.map(alsFlaeche));
        const ueber = kerne.filter(c => c.rahmen.y0 < band.y0 - 0.01);
        const breit = (c: Kern) => c.aufbau ?? c.rahmen, aufbauten: Rechteck[] = dg ? [] : ueber.map(c => ({ x0: Math.max(0, breit(c).x0 - MASSE.wandTragend), y0: 0, x1: Math.min(L, breit(c).x1 + MASSE.wandTragend), y1: band.y0 - w }));
        if (ueber.length) {
          innenF = vereint(innenF, ...ueber.map(c => alsFlaeche({ ...c.rahmen, x0: breit(c).x0, x1: breit(c).x1, y1: c.aufbau ? band.y0 : Math.max(c.rahmen.y1, band.y0) })));
          aussenF = vereint(aussenF, ...ueber.map(c => alsFlaeche({ x0: breit(c).x0 - MASSE.wandTragend, y0: 0, x1: breit(c).x1 + MASSE.wandTragend, y1: band.y0 })));
          if (!dg) hinweise.push(`${mitLift && imAttika !== 'treppe' ? 'Treppenhaus und Lift stehen' : 'Das Treppenhaus steht'} als Aufbau von ${de(aufbauten.reduce((s, q) => s + q.x1 - q.x0, 0), 2)} m Breite ${de(band.y0 - w, 2)} m vor dem Attika, von ${de(L, 1)} m Fassade.${mitLift && imAttika === 'treppe' ? ' Der Lift endet im obersten Vollgeschoss: mit ihm wäre der Aufbau breiter, als die Bauordnung zulässt.' : ''}`);
        }
        const waende = ohne(innenF, ...raeume.flatMap(x => ringe(x).map(r => [[r]] as Flaeche)));
        // Tragend: die Wände auf den Achsen zwischen den Teilen und um jedes Treppenhaus; der Rest ist leichter Ausbau.
        const wt = MASSE.wandTragend;
        const traeger = [
          ...achsenX.slice(1, -1).map(x => alsFlaeche({ x0: x - wt / 2 - 0.01, y0: 0, x1: x + wt / 2 + 0.01, y1: T })),
          ...eingaenge.flatMap(e => (e.raum ? [alsFlaeche({ x0: e.raum.x0 - wt - 0.01, y0: 0, x1: e.raum.x1 + wt + 0.01, y1: e.raum.y1 + wt })] : [])),
          ...(geteilt ? [alsFlaeche({ x0: 0, x1: L, y0: geteilt.wand[0] - 0.01, y1: geteilt.wand[1] + 0.01 })] : []),
          ...kerne.map(c => ohne(alsFlaeche({ x0: c.rahmen.x0 - wt - 0.01, y0: 0, x1: c.rahmen.x1 + wt + 0.01, y1: c.rahmen.y1 + wt + 0.01 }), alsFlaeche({ ...c.rahmen, y0: c.rahmen.y0 - 1 }))),
        ];
        const tragend = traeger.length ? gemeinsam(waende, vereint(...traeger)) : [];
        const plaetze = wohnungen.flatMap(x => (x.aussenplatz && (x.aussenplatz.art === 'balkon' || x.aussenplatz.art === 'terrasse') ? [x.aussenplatz] : []));
        return { geschoss: g, kurz, ...(vomPodest ? { vomPodest } : {}), ...(zuGaesten.length ? { zuGaesten } : {}), ...(plaetze.length ? { plaetze } : {}), ...(eingaenge.length ? { eingaenge } : {}), ...(aufbauten.length ? { aufbauten } : {}), innen: innenF, aussen: aussenF, band, kerne, wohnungen, frei, waende, tragend, tueren, hinweise, ...(dg ? { dachraum: dg } : {}) };
      };
      let grundrisse: Grundriss[] = k.geschosse.filter(g => g.art !== 'attika' || !dachart || dr).map(planeGeschoss);
      if (dr?.quer) {
        // Der Kopfbau gilt, wenn er unter dem Dach nicht mehr als 1 % des Hauses verliert: geplant wird das Dachgeschoss mit beiden Firsten.
        const hnf = (g?: Grundriss) => g?.wohnungen.reduce((t, x) => t + x.hnf, 0) ?? 0, i = grundrisse.findIndex(g => g.dachraum), mitQuer = dr, [b0, o0] = dgMarke, bef = befundeH.splice(b0), off = offenH.splice(o0);
        dr = drLaengs;
        const laengs = i >= 0 && dr && !(ueberTreppe(dr, w) + (gh * (steigungenFuer(gh) / 2 + 1)) / steigungenFuer(gh) < 2.1 - 1e-6) ? planeGeschoss(k.geschosse.find(g => g.art === 'attika')!) : undefined;
        if (laengs && hnf(laengs) > hnf(grundrisse[i]) + 0.01 * grundrisse.reduce((t, g) => t + hnf(g), 0)) {
          grundrisse[i] = laengs;
        } else { befundeH.splice(b0, Infinity, ...bef); offenH.splice(o0, Infinity, ...off); dr = mitQuer; }
      }
      // Der Quergiebel nimmt den Nachbarn am Dach ihren Anteil der Aufbauten: fehlt dafür anderswo im Geschoss Fläche oder ein Aussenraum, gilt das Dach ohne ihn
      // (Zürich: 488 → 484 m²; Uster: eine Dachwohnung mehr ohne Aussenraum).
      const iDach = grundrisse.findIndex(g => g.dachraum && hatQuergiebel(g));
      if (iDach >= 0) {
        const mit = grundrisse[iDach], [b0, o0] = dgMarke, bef = befundeH.splice(b0), off = offenH.splice(o0), ohnePlatz = (g: Grundriss) => g.wohnungen.filter(x => !x.aussenplatz).length, flaeche = (g: Grundriss) => g.wohnungen.reduce((t, x) => t + x.hnf, 0);
        dgSchlicht = true;
        const schlicht = planeGeschoss(k.geschosse.find(g => g.art === 'attika')!);
        if (ohnePlatz(schlicht) < ohnePlatz(mit) || (ohnePlatz(schlicht) === ohnePlatz(mit) && flaeche(schlicht) > flaeche(mit) + 0.05)) grundrisse[iDach] = schlicht;
        else { befundeH.splice(b0, Infinity, ...bef); offenH.splice(o0, Infinity, ...off); }
      }
      // Ein Dachgeschoss ohne Wohnung ist ein Estrich: es zählt nicht, und das Dach liegt auf der Decke.
      const estrich = dr && !grundrisse.some(g => g.dachraum && g.wohnungen.length);
      if (estrich) { grundrisse = grundrisse.filter(g => !g.dachraum); offenH.push(`${name}: unter dem Schrägdach hat keine Wohnung Platz, die alle Mindestmasse hält: Estrich, keine Nutzfläche.`); }
      const ohneLift = mitLift ? '' : `, ohne Lift (unter fünf Wohnungen, ${kr.lift})`;
      const haus: Haus = {
        name, koerper: k, typ: bel.muster, vorn,
        typText: gast ? `Flügel ohne eigenes Treppenhaus: eine Wohnung je Geschoss am Geschosspodest von ${hausName(v.koerper, v.koerper.indexOf(wirtVon(k0, v.koerper)!))}` : (gaeste.length ? 'Haupthaus mit Treppenhaus am Flügel: je Geschoss eine Wohnung hier und eine im Flügel' : teilung ? `Tiefes Haus mit ${bel.kerne === 1 ? 'einem Treppenhaus' : `${bel.kerne} Treppenhäusern`}: Wohnungen hinten und vorn, dazwischen ein Gang` : bel.muster === 'einspaenner' ? (trakte.length ? 'Einspänner: eine Wohnung je Geschoss neben dem Treppenhaus, mit Zimmern im Trakt' : 'Einspänner: eine Wohnung je Geschoss neben dem Treppenhaus')
          : `Zweispänner mit ${bel.kerne === 1 ? 'einem Treppenhaus' : `${bel.kerne} Treppenhäusern`}: je Treppenhaus zwei Wohnungen`) + ohneLift,
        achsen: achsenX, grundrisse, ...(dr && !estrich ? { dachraum: dr } : {}),
      };
      return haus;
      })();
      return { haus, offenH, befundeH, viele };
    };
    /** Ob jede Haustür höchstens 1.00 m im Hang und 1.50 m darüber liegt (eingang.ts). */
    const tuerGeht = (h: Haus | null) => { const roh = gelaendeAmHaus(k, v.ort?.gelaende, true), { inLandesnetz } = achsen(k), um = k.geschosse.find(x => x.name === 'Erdgeschoss')?.von ?? 0; return !!h && eingaengeVon(h).every(e => vorTuer(e, k, p => roh(inLandesnetz(p)) - um).geht); };
    const mitPodestTuer = (plane: () => ReturnType<typeof planeHaus>): ReturnType<typeof planeHaus> | null => {
      podestTuer = true;
      const x = plane();
      podestTuer = false;
      if (!x.haus || !tuerGeht(x.haus)) return null;
      x.offenH.push(`${name}: die Haustür liegt auf dem Zwischenpodest, ein halbes Geschoss über dem Erdgeschoss; ebenerdig wäre davor mehr als ${de(VOR_TUER.ab, 2)} m abzugraben. Stufenlos ist das Haus damit nicht, mit höchstens vier Wohnungen an der Treppe verlangt es das Gesetz nicht.`);
      return x;
    };
    if (form) {
      const x = planeHaus(!!form.lift, !!form.liftInsDach);
      return !form.gaeste || form.lift || !x.haus || k.kote == null || tuerGeht(x.haus) ? x : mitPodestTuer(() => planeHaus(false)) ?? x;
    }
    let erg = planeHaus(false, false, false, LIFT_AB_WOHNUNGEN);
    const anzahl = (h: Haus | null) => (h ? wohnungenIn(h) + (jeGeschoss - 1) * h.grundrisse.reduce((t, g) => t + (g.geschoss.art === 'voll' ? g.wohnungen.length : 0), 0) : 0);
    if (!erg.haus || anzahl(erg.haus) >= LIFT_AB_WOHNUNGEN) {
      let mit = planeHaus(true, false, false, daecher[hi] ? 9 : Infinity);
      // Über acht Wohnungen in den Vollgeschossen: der Lift fährt ohnehin bis ins Dachgeschoss (unten).
      const bisOben = mit.viele;
      if (bisOben) mit = planeHaus(true, true);
      if (mit.haus) erg = mit; else if (erg.viele) erg = planeHaus(false);
      // Der Lift kostet auf kleinen Geschossen den Platz, der ihn erst nötig machte: bleiben mit ihm weniger als fünf Wohnungen,
      // gilt das Haus mit einer Wohnung je Geschoss ohne Lift, wenn es mehr Hauptnutzfläche hat (Zufallsprüfung 25.
      // Dezember: vier Wohnungen mit 1.5 Zimmern an einem Lift, den bei vier niemand verlangt).
      // Hat mit Lift gar keine Wohnung Platz, ebenso: sonst blieb neben dem Treppenhaus ein Feld in jedem Geschoss leer.
      if (anzahl(mit.haus) < LIFT_AB_WOHNUNGEN) {
        const eins = planeHaus(false, false, true), hnf = (h: Haus | null) => (h ? h.grundrisse.reduce((s, g) => s + g.wohnungen.reduce((t, x) => t + x.hnf, 0), 0) : 0);
        if (eins.haus && anzahl(eins.haus) < LIFT_AB_WOHNUNGEN && hnf(eins.haus) > hnf(erg.haus)) erg = eins;
      }
      // Fünf Wohnungen verlangen einen Lift, und mit ihm geht keine auf: dann bleibt das oberste Geschoss weg, und vier Wohnungen
      // brauchen keinen (Zufallsprüfung 25. Dezember: vier Vollgeschosse und ein Dachgeschoss, je eine Wohnung).
      const mitLift = !!erg.haus?.grundrisse.some(g => g.kerne.some(c => c.lift)), summe = (h: Haus | null) => (h ? h.grundrisse.reduce((s, g) => s + g.wohnungen.reduce((t, x) => t + x.hnf, 0), 0) : 0);
      // Mit einem Trakt auch, wo der Lift aufgeht: vier ganze Wohnungen ohne ihn sind oft mehr als fünf mit ihm (Lindengartenstrasse 6: 453 gegen 392 m²).
      if ((!mitLift ? anzahl(erg.haus) >= LIFT_AB_WOHNUNGEN : trakte.length > 0 || anzahl(erg.haus) < LIFT_AB_WOHNUNGEN) && k0.geschosse.some(g => g.art === 'attika')) {
        k = { ...k0, geschosse: k0.geschosse.filter(g => g.art !== 'attika') };
        const ohne = [planeHaus(false, false, false, LIFT_AB_WOHNUNGEN), planeHaus(false, false, true)].filter(x => x.haus && anzahl(x.haus) < LIFT_AB_WOHNUNGEN).sort((a, b) => summe(b.haus) - summe(a.haus))[0];
        if (ohne && (!mitLift || summe(ohne.haus) > summe(erg.haus))) {
          erg = ohne;
          erg.offenH.push(`${name}: ohne Dachgeschoss und Attika gerechnet. Mit einer fünften Wohnung verlangte das Haus einen Lift, und ${mitLift ? 'er kostete mehr Fläche, als das oberste Geschoss bringt' : 'neben ihm hält keine Wohnung ihre Mindestmasse'}.`);
        } else k = k0;
      }
      // Über acht Wohnungen müssen alle zugänglich sein (§ 239a PBG): dann fährt der Lift bis ins Dachgeschoss.
      if (!bisOben && anzahl(mit.haus) > 8 && mit.haus?.dachraum) erg = planeHaus(true, true);
    }
    // Das Treppenhaus im Rücksprung des Attikas ist ein Dachaufbau, höchstens ein Drittel der Fassade (§ 292 lit. b PBG, elfte Abnahme: 5.90 m vor
    // 11.4 m Fassade). Zuerst bleibt der Schacht zurück, dann endet der Lift im obersten Vollgeschoss, wo nicht jede Wohnung einen braucht (bis acht);
    // geht auch das nicht, fällt das Attika weg.
    const kasten = (h: Haus | null) => (h && recht?.attikaaufbau ? Math.max(0, ...h.grundrisse.filter(g => g.geschoss.art === 'attika' && !g.dachraum).map(g => (g.aufbauten ?? []).reduce((s, q) => s + q.x1 - q.x0, 0))) - recht.attikaaufbau.wert * h.koerper.laenge : 0);
    if (erg.haus && kasten(erg.haus) > 0.01) {
      const vorher = erg, lift = erg.haus.grundrisse.some(g => g.kerne.some(c => c.lift)), eins = erg.haus.typ === 'einspaenner';
      for (const stufe of lift ? ['ohneSchacht', 'treppe'] as const : []) {
        imAttika = stufe;
        const neu = planeHaus(true, false, eins);
        if (neu.haus && kasten(neu.haus) <= 0.01 && (stufe !== 'treppe' || anzahl(neu.haus) <= 8)) { erg = neu; break; }
      }
      if (erg === vorher) {
        imAttika = 'ganz'; k = { ...k0, geschosse: k0.geschosse.filter(g => g.art !== 'attika') };
        const ohne = [planeHaus(false, false, false, LIFT_AB_WOHNUNGEN), planeHaus(false, false, true)].filter(x => x.haus && anzahl(x.haus) < LIFT_AB_WOHNUNGEN), mit = planeHaus(true), flaeche = (x: typeof erg) => (x.haus ? x.haus.grundrisse.reduce((s, g) => s + g.wohnungen.reduce((t, y) => t + y.hnf, 0), 0) : 0);
        const best = [...ohne, ...(mit.haus && anzahl(mit.haus) >= LIFT_AB_WOHNUNGEN ? [mit] : [])].sort((a, b) => flaeche(b) - flaeche(a))[0];
        if (best) { erg = best; erg.offenH.push(`${name}: ohne Attika gerechnet. Sein Treppenhaus stünde auf ${de(kasten(vorher.haus) + recht!.attikaaufbau!.wert * k.laenge, 2)} m im Rücksprung, zulässig sind ${de(recht!.attikaaufbau!.wert * k.laenge, 2)} m (${recht!.attikaaufbau!.herkunft.quelle}).`); }
        else { k = k0; erg = vorher; }
      }
    }
    // Die Belegung prüft jede Breite am Muster, nicht am Ort: eine schmale Wohnung mitten im Haus kann daran scheitern, dass sie nur
    // nach Norden schaut, und ihr Feld blieb in jedem Geschoss leer (Zufallsprüfung 25. Dezember: 59 m² je Geschoss). Dann mit
    // breiteren Wohnungen nochmals; es gilt, was mehr Hauptnutzfläche bringt.
    const leer = (h: Haus | null) => (h ? h.grundrisse.reduce((s, g) => s + g.frei.reduce((t, r) => t + (r.name === 'nicht geplant' ? r.m2 : 0), 0), 0) : 0), hnfVon = (h: Haus | null) => (h ? h.grundrisse.reduce((s, g) => s + g.wohnungen.reduce((t, x) => t + x.hnf, 0), 0) : 0);
    if (!k.wohnungenHoechstens && leer(erg.haus) > 0.05 * hnfVon(erg.haus)) {
      const lift = !!erg.haus?.grundrisse.some(g => g.kerne.some(c => c.lift)), bisDach = lift && !!erg.haus?.grundrisse.some(g => g.dachraum && g.kerne.some(c => c.lift));
      // Geht das tiefe Haus quer geteilt nicht auf (tiefhaus.ts), gilt es ungeteilt, wenn das mehr bringt.
      if (tiefTeilen(w, k.tiefe - w, w + KERN_TIEFE)) {
        quer = false;
        const neu = planeHaus(lift, bisDach);
        if (neu.haus && hnfVon(neu.haus) > hnfVon(erg.haus) && (lift || anzahl(neu.haus) < LIFT_AB_WOHNUNGEN)) erg = neu; else quer = true;
      }
      for (const b of [6.9, 7.8, 9]) {
        const neu = planeHaus(lift, bisDach, false, Infinity, b);
        if (neu.haus && hnfVon(neu.haus) > hnfVon(erg.haus) && (lift || anzahl(neu.haus) < LIFT_AB_WOHNUNGEN)) erg = neu;
        if (!leer(erg.haus)) break;
      }
      // Hält in einem tiefen Haus (ab 18 m) auch so eine Wohnung ihr Mass nicht (Lachen «Verdichtet», 57 × 20 m: die mittlere
      // hat nur zwei Fassaden), steht die mit dem Saal da, rot und nie empfohlen, statt eines leeren Felds.
      if (leer(erg.haus) > 0.05 * hnfVon(erg.haus) && k.tiefe >= 18) {
        const vorher = quer;
        quer = false; saalNot = true;
        const neu = planeHaus(lift, bisDach);
        if (neu.haus && hnfVon(neu.haus) > hnfVon(erg.haus) && (lift || anzahl(neu.haus) < LIFT_AB_WOHNUNGEN)) erg = neu; else quer = vorher;
        saalNot = false;
      }
    }
    // Liegt die Haustür an der Rückseite tief im Hang, steht das Treppenhaus am Ende des Hauses, mit der Tür an der Stirnseite: dort ist das
    // Gelände schon tiefer (fünfte Abnahme: am Hang bis 1.8 m abgegraben, um von hinten hineinzukommen).
    if (erg.haus && k.kote != null && !tuerGeht(erg.haus)) {
      const lift = !!erg.haus.grundrisse.some(g => g.kerne.some(c => c.lift));
      const kand: { x: typeof erg; andersrum: boolean }[] = [];
      // Ein Feld ohne Grundriss (über 5 %) zuletzt: so ein Haus ist kein Vorschlag (Maur, Winkel: 56 m² neben der einen Wohnung).
      const leer = (x: typeof erg) => !!x.haus && ungeplant({ haeuser: [x.haus] }) > UNGEPLANT * hnfVon(x.haus);
      // Eine Wohnung je Geschoss mit dem Treppenhaus an einer Stirnseite, an der einen oder der anderen; danach dasselbe Haus gespiegelt. Verlöre es
      // dabei mehr als die Hälfte seiner Nutzfläche (Annahme), bleibt es, wie es ist, mit dem Befund am Zugang.
      for (const [eins, um] of [[true, false], [true, true], [false, true]] as const) {
        if (!eins && kand.some(q => !leer(q.x))) break;
        andersrum = um;
        for (const l of lift ? [false, true] : [false]) { const x = planeHaus(l, false, eins); if (tuerGeht(x.haus) && hnfVon(x.haus) >= 0.5 * hnfVon(erg.haus) && anzahl(x.haus) > 0 && (x.haus!.grundrisse.some(g => g.kerne.some(c => c.lift)) || anzahl(x.haus) < LIFT_AB_WOHNUNGEN)) kand.push({ x, andersrum: um }); }
      }
      const best = kand.sort((p, q) => Number(leer(p.x)) - Number(leer(q.x)) || hnfVon(q.x.haus) - hnfVon(p.x.haus))[0];
      andersrum = best?.andersrum ?? false;
      // Ohne Lift auch mit der Haustür auf dem Zwischenpodest: sie gilt, wo sie mindestens ein Zwanzigstel mehr Fläche lässt (Annahme: ebenerdig ist sonst mehr wert).
      const eins0 = erg.haus.typ === 'einspaenner', podest = lift ? null : mitPodestTuer(() => planeHaus(false, false, eins0));
      if (podest && anzahl(podest.haus) < LIFT_AB_WOHNUNGEN && (!best || leer(best.x) || hnfVon(podest.haus) > 1.05 * hnfVon(best.x.haus))) erg = podest;
      else if (best) { erg = best.x; erg.offenH.push(`${name}: das Treppenhaus steht dort im Haus, wo die Haustür höchstens 1.00 m im Hang und 1.50 m darüber liegt (Annahme); mit ihr an der üblichen Stelle wäre mehr zu graben.`); }
    }
    return erg;
  };
  const fertig: (Geplant | undefined)[] = [];
  const mitTrakten = (hi: number, e: Geplant) => { fertig[hi] = e; for (const [i, haus] of e.trakte ?? []) fertig[i] = { haus, offenH: [], befundeH: [] }; };
  for (const [hi, k0] of v.koerper.entries()) {
    if (istGast(k0) && wirtVon(k0, v.koerper)) continue;
    const gi = gaesteVon(k0, v.koerper).map(o => v.koerper.indexOf(o));
    if (!gi.length) { const e = planeKoerper(hi); if (!e.haus && trakteVon(k0, v.koerper).length) return { variante: v.art, grund: e.offenH.join(' ') }; mitTrakten(hi, e); continue; }
    const t = planeTreppe(hi, gi);
    // Scheitert ein Teil, scheitert die Form: ein Haupthaus ohne seinen Flügel ist ein anderes, kleineres Haus.
    if ('grund' in t) return { variante: v.art, grund: t.grund };
    mitTrakten(hi, t.wirt); gi.forEach((i, j) => mitTrakten(i, t.gaeste[j]));
  }
  fertig.forEach((erg, hi) => {
    if (!erg) return;
    offen.push(...erg.offenH);
    befundeAlle.push(...erg.befundeH);
    if (erg.haus) {
      haeuser.push(erg.haus);
      // Wohnt unter dem Dach jemand, gilt der First, mit dem sein Dachgeschoss geplant ist.
      const d = daecher[hi];
      dachJeHaus.push(d?.quer && erg.haus.dachraum && !erg.haus.dachraum.quer ? { dach: d.dach, neigung: d.neigung } : d);
    }
  });

  /**
   * Haupthaus und Flügel an einer Treppe: zuerst der Flügel (er braucht vom Haupthaus nur, wo das Podest liegt), dann das Haupthaus mit den
   * Türen dorthin. Lift ab fünf Wohnungen, gezählt in beiden zusammen; ab neun fährt er bis ins Dachgeschoss, oder dort wohnt im
   * Flügel niemand. Es gilt, was mehr Hauptnutzfläche bringt.
   */
  function planeTreppe(hi: number, gi: number[]): { wirt: Geplant; gaeste: Geplant[] } | { grund: string } {
    type Erg = Geplant;
    const k0 = v.koerper[hi], n = wohnungenIn, hnf = (h: Haus) => h.grundrisse.reduce((s, g) => s + g.wohnungen.reduce((t, x) => t + x.hnf, 0), 0), oben = (h: Haus) => h.grundrisse.some(g => g.geschoss.art === 'attika' && g.wohnungen.length);
    const voll = k0.geschosse.filter(g => g.art === 'voll').length, schraeg = !!daecher[hi], merk = new Map<string, Erg>(), gruende: string[] = [];
    const gastPlan = (i: number, ohneOben: boolean) => { const key = `${i}${ohneOben}`; let e = merk.get(key); if (!e) merk.set(key, (e = planeKoerper(i, { ohneOben }))); return e; };
    const kasten = (h: Haus) => (recht?.attikaaufbau ? Math.max(0, ...h.grundrisse.filter(g => g.geschoss.art === 'attika' && !g.dachraum).map(g => (g.aufbauten ?? []).reduce((s, q) => s + q.x1 - q.x0, 0))) - recht.attikaaufbau.wert * h.koerper.laenge : 0);
    const versuch = (ohneWirt: boolean, ohneGast: boolean): { wirt: Erg; gaeste: Erg[]; zahl: number; hnf: number } | null => {
      const gs = gi.map(i => gastPlan(i, ohneGast || ohneWirt)), fehlt = gs.find(g => !g.haus);
      if (fehlt) { gruende.push(...fehlt.offenH); return null; }
      const gaeste = gs.map(g => g.haus!), nG = gaeste.reduce((s, h) => s + n(h), 0), plane = (lift: boolean, liftInsDach = false, imAttika?: AttikaKern) => planeKoerper(hi, { ohneOben: ohneWirt, lift, liftInsDach, imAttika, gaeste });
      let lift = nG + voll >= LIFT_AB_WOHNUNGEN, e = plane(lift);
      const zahl = () => nG + (e.haus ? n(e.haus) : 0);
      // Der Lift kostet Fläche: bleiben mit ihm weniger als fünf Wohnungen, geht es ohne, wenn es dann auch dabei bleibt.
      // Am Zwischenpodest hält kein Lift: ab fünf Wohnungen geht der halbgeschossige Flügel nicht.
      if (gi.some(i => istHalb(v.koerper[i])) && (lift || zahl() >= LIFT_AB_WOHNUNGEN)) { gruende.push('Ein Flügel ein halbes Geschoss tiefer hängt an den Zwischenpodesten, wo kein Lift hält: mit fünf Wohnungen und mehr geht das nicht.'); return null; }
      if (lift && zahl() < LIFT_AB_WOHNUNGEN) { const o = plane(false); if (o.haus && nG + n(o.haus) < LIFT_AB_WOHNUNGEN) { lift = false; e = o; } }
      else if (!lift && zahl() >= LIFT_AB_WOHNUNGEN) { lift = true; e = plane(true); }
      if (e.haus && lift && schraeg && zahl() > 8 && (oben(e.haus) || gaeste.some(oben))) e = plane(true, true);
      // Das Treppenhaus im Rücksprung des Attikas: dieselben Stufen wie bei einem Haus für sich (§ 292 lit. b PBG).
      if (e.haus && kasten(e.haus) > 0.01) { const x = (lift ? ['ohneSchacht', 'treppe'] as const : []).map(s => ({ s, e: plane(true, false, s) })).find(q => q.e.haus && kasten(q.e.haus) <= 0.01 && (q.s !== 'treppe' || zahl() <= 8)); if (!x) return null; e = x.e; }
      if (!e.haus) { gruende.push(...e.offenH); return null; }
      // Ohne Treppe ins oberste Geschoss wohnt dort auch im Flügel niemand.
      if (gaeste.some(h => h.grundrisse.some(g => g.vomPodest && !e.haus!.grundrisse.some(x => Math.abs(x.geschoss.von - g.geschoss.von) < 0.01)))) return ohneGast ? null : versuch(ohneWirt, true);
      return { wirt: e, gaeste: gs, zahl: zahl(), hnf: hnf(e.haus) + gaeste.reduce((s, h) => s + hnf(h), 0) };
    };
    const hatOben = (i: number) => v.koerper[i].geschosse.some(g => g.art === 'attika'), alle = [versuch(false, false)], a = alle[0];
    if (hatOben(hi) || gi.some(hatOben)) {
      // Wohnt im Dach des Flügels niemand, sind es oft nicht mehr als acht, und der Schacht endet unter dem Dach.
      if (gi.some(hatOben) && hatOben(hi) && (!a || a.zahl > 8)) alle.push(versuch(false, true));
      // Ganz ohne oberstes Geschoss bleiben es auf zwei Vollgeschossen vier Wohnungen, und der Lift entfällt.
      if (!a || (a.zahl >= LIFT_AB_WOHNUNGEN && voll * (1 + gi.length) < LIFT_AB_WOHNUNGEN)) { const o = versuch(true, true); if (o) o.wirt.offenH.push(`${hausName(v.koerper, hi)}: ohne Dachgeschoss und Attika gerechnet. Mit einer fünften Wohnung verlangte das Haus einen Lift, und er kostete mehr Fläche, als das oberste Geschoss bringt.`); alle.push(o); }
    }
    const beste = alle.filter((x): x is NonNullable<typeof x> => !!x).sort((x, y) => y.hnf - x.hnf)[0];
    return beste ?? { grund: [...new Set(gruende)].join(' ') || 'Haupthaus und Flügel lassen an einem Treppenhaus keinen Grundriss zu.' };
  }

  if (!haeuser.length) return { variante: v.art, grund: offen.join(' ') || 'Kein Haus der Variante lässt einen Grundriss zu.' };
  // Was das ganze Haus betrifft, nicht eine Wohnung: unter den Wohnungen gezählt stand «1 von 2 Wohnungen, z. B. undefined» da.
  const befundeHaus: Befund[] = [], luecken = leereGeschosse(haeuser);
  if (luecken.length) befundeHaus.push({ regel: 'Jedes Geschoss ist geplant', hart: true, ok: false, ist: luecken.join('; '), soll: 'in jedem Vollgeschoss eine Wohnung, höchstens 5 % der Hauptnutzfläche «nicht geplant»', quelle: { art: 'Annahme', text: 'Annahme der Studie: wo keine Wohnung alle Mindestmasse hält, bleibt das Feld leer, statt eine zu zeichnen, die nicht geht; so ein Haus ist kein Vorschlag' } });
  if (haeuser.length < v.koerper.length) befundeHaus.push({ regel: 'Jedes Haus hat einen Grundriss', hart: true, ok: false, ist: `${haeuser.length} von ${v.koerper.length} Häusern: ${offen.filter(o => / m (lässt sich|zu wenig tief)/.test(o)).join(' ')}`, soll: 'ein Grundriss je gezeichnetem Haus', quelle: { art: 'Annahme', text: 'Annahme der Studie: ohne Grundriss ist ein Haus nur ein Volumen' } });
  const wohnungen = ganzeWohnungen(haeuser);
  const flaechen = flaechenVon(haeuser);
  const mix = [...new Set(wohnungen.map(x => x.zimmer))].sort((a, b) => a - b).map(z => ({ zimmer: z, anzahl: wohnungen.filter(x => x.zimmer === z).length }));
  const aussen = aussenraum(v, haeuser, wohnungen, flaechen.HNF, recht);
  // Abgraben und Aufschütten, sobald Haustüren und Sitzplätze feststehen: ein Gelände für alle Zeichnungen.
  gelaendeGestalten(v, haeuser, h => achsen(h.koerper), aussen);
  const garage = aussen.park;
  // Der Körper der Tiefgarage liegt an jedem Haus, wie das neue Gelände: jede Zeichnung liest denselben (garage-teile.ts).
  if (garage?.unterirdisch && garage.umriss.length) for (const h of haeuser) h.koerper = { ...h.koerper, garage: { umriss: garage.umriss, sohle: garage.sohle ?? (v.koerper[0]?.kote ?? 0) - RAMPE.hoehe, ...(garage.rampe.koerper ? { rampe: garage.rampe.koerper } : {}) } };
  // Die Felder selbst liegen höchstens 1.00 m tiefer; am steilen Hang schneidet die Böschung dahinter mehr ein (Abnahme 25. Dezember,
  // Winterthur: 1.88 m gezeichnet, im Text 1.0 m).
  if (garage && haeuser[0]) { const t = boeschungTief(haeuser[0].koerper, v.ort?.gelaende, garage.gelaende ?? [], v.baufeld.grundstueck); if (t > GRUBE.tief + 0.05) garage.satz += ` In der Böschung daneben bis ${t.toFixed(1)} m abgegraben, gehalten von Stützmauern.`; }
  { const m = mauernVon(haeuser[0]?.koerper); if (m.length) offen.push(`Stützmauern im Gelände: ${m.length === 1 ? 'eine' : m.length}, zusammen ${de(m.reduce((t, q) => t + q.laenge, 0))} m lang, höchstens ${de(Math.max(...m.map(q => q.hoehe)), 2)} m hoch (Lageplan). Böschungen sind höchstens 1:1; Statik, Absturzsicherung und Abstand zur Grenze der Mauern sind zu planen.`); }
  // Wo eine Mauer der Fassade zu nahe käme, hält die Hauswand die Erde (mauer-haus.ts).
  if (haeuser[0]?.koerper.graben?.[0]?.anWand?.length) offen.push('Neben Weg oder Parkfeld ist das Gelände bis an die Hauswand aufgefüllt, statt einen Spalt hinter einer Stützmauer zu lassen: Abdichtung und Erddruck der Wand sind zu planen.');
  // Haustyp, Dach und Fassade je Haus (Julian 19. Dezember: «die Häuser sehen immer gleich aus»). Vor den Befunden:
  // die Höhe nach Recht misst bis zur Traufe dieses Dachs.
  const sprache = architektursprache(haeuser, recht ?? null, v.ort ?? null, recht?.hausform ?? null, dachJeHaus);
  haeuser.forEach((h, i) => { h.gestalt = sprache.haeuser[i]; });
  kleiderSetzen(haeuser, gruppenVon(haeuser), v.baufeld.grundstueck, w, lochfenster);
  for (const h of haeuser) hausFensterSetzen(h, w, v.ort?.gelaende, haeuser);
  stuetzenSetzen(haeuser, aussen, v.baufeld.grundstueck, v.ort?.gelaende);
  for (const h of haeuser) { const b = schnittBStelle(h, haeuser); h.koerper = { ...h.koerper, schnittA: schnittAStelle(h, haeuser), ...(b != null ? { schnittB: b } : {}) }; }
  erdeAmEingang(haeuser, aussen, w, v.ort?.gelaende);
  dachplaeneSetzen(haeuser);
  laedenPruefen(haeuser, w, v.ort?.gelaende);
  const befunde = befundeBuendeln([...befundeHaus, ...zusammenfassen(befundeAlle, wohnungen.length), ...projektBefunde(haeuser, flaechen, garage, kr), ...aussen.befunde, ...ortBefunde(v, haeuser), moebelBefund(wohnungen), begehbarBefund(haeuser.flatMap(h => wegeImHaus(h, w, v, achsen(h.koerper).inLandesnetz, haeuser))), ...kuechenBefunde(haeuser), ...grenzfassaden(v, haeuser), ...glasBefund(haeuser, h => achsen(h.koerper).inLandesnetz, v.ort?.gelaende), ...dachBefunde(v, haeuser, recht ?? null), ...hoeheBefunde(v, haeuser, recht ?? null)]);
  for (const h of haeuser) for (const g of h.grundrisse) offen.push(...g.hinweise.map(s => `${h.name}, ${s}`));
  const annahmen: Annahme[] = [
    { titel: 'Wände', wert: `leicht 0.12 m, tragend 0.25 m, Treppenhaus 0.20 m, aussen ${de(w, 2)} m`, herkunft: { art: 'annahme', quelle: MASSE_QUELLE.text } },
    { titel: 'Treppenhaus', wert: `${de(KERN_BREITE, 2)} × ${de(KERN_TIEFE, 2)} m mit Lift ab ${LIFT_AB_WOHNUNGEN} Wohnungen, sonst ${de(KERN_BREITE_OHNE_LIFT, 2)} m ohne Lift`, herkunft: { art: 'annahme', quelle: `Annahme: zwei Läufe 1.20 m, Lift 1.60 × 2.10 m im Schacht, Vorplatz 1.60 m; Lift erst ab fünf Wohnungen (${kr.lift})` } },
    { titel: 'Wohnen/Essen/Küche', wert: '28, 32, 36 m² für 2.5, 3.5, 4.5 Zimmer', herkunft: { art: 'annahme', quelle: WEK_QUELLE.text } },
    { titel: 'Mix', wert: '20 % 2.5, 45 % 3.5, 35 % 4.5 Zimmer', herkunft: { art: 'annahme', quelle: MIX_QUELLE.text } },
    { titel: 'Fenster', wert: 'Wohnen raumhoch 2.50 m, Zimmer raumhoch oder 1.40 m; 0.90, 1.80, 2.70 oder 3.60 m breit', herkunft: { art: 'annahme', quelle: FENSTER_QUELLE.text } },
    ...(garage ? [{ titel: 'Parkplätze', wert: `Felder 2.50 × 5.00 m an einer Fahrgasse von 6.50 m, 2.80 m breit an einer von 5.00 m; längs 2.30 × 6.00 m; Zufahrt 3.50 m breit, höchstens 35 m lang, innen 3.20 m Radius; 1.50 m vor jedem Haus; an der Strasse über die halbe Front, wo es sonst nicht reicht über vier Fünftel`, herkunft: { art: 'annahme' as const, quelle: 'Felder, Gasse und Kurven nach VSS 40 291 Tab. 4 und 11; Längsfeld, Anteil der Front und Länge der Zufahrt: Annahme; ob Plätze im Strassenabstand oder im Bereich der Baulinie zulässig sind und ob die Strasse direkte Ausfahrten erlaubt, ist nicht gelesen' } }] : []),
    { titel: 'Aussenraum', wert: `${platzText(wohnungen) || 'keiner'}; 2.00 m tief, mindestens 1.40 m`, herkunft: { art: 'annahme', quelle: 'Annahme: Balkone nur mit gelesenen Abständen, ganz im Baufeld und mit vollem Gebäudeabstand, sonst Loggia im Haus; die Regeln für vorspringende Bauteile sind nicht gerechnet' } },
  ];
  return { variante: v.art, haeuser, wohnungen, flaechen, mix, garage, aussen, befunde, annahmen, offen: offenZusammenfassen(offen), wand: w, sprache };
}

/** Küchenzeile nach Wohnungsgrösse und Entrée ab 3.5 Zimmern, je ein Befund über das Projekt. */
function kuechenBefunde(haeuser: Haus[]): Befund[] {
  const gs = haeuser.flatMap(h => h.grundrisse), w = gs.flatMap(g => g.wohnungen).filter(x => !x.teil), wek = (x: Wohnung) => x.raeume.find(r => r.art === 'wohnen')!;
  const kurz = w.filter(x => zeileLaenge(wek(x)) < zeileSoll(x.zimmer) - 0.01);
  const direkt = gs.flatMap(g => g.wohnungen.filter(x => !x.teil && x.zimmer >= 3.5 && !x.raeume.some(r => r.art === 'korridor' && g.tueren.some(t => t.breite === MASSE.tuer && t.achse === 'y' && !t.haus && !t.ohneBlatt && r.teile.some(q => t.bei > q.y0 && t.bei < q.y1 && (Math.abs(t.wand[0] - q.x1) < 0.02 || Math.abs(t.wand[1] - q.x0) < 0.02))))));
  return [
    { regel: 'Küchenzeile nach Wohnungsgrösse', hart: false, ok: !kurz.length, ist: kurz.length ? `${kurz.length} von ${w.length} Wohnungen kürzer, z. B. ${kurz[0].nr}: ${de(zeileLaenge(wek(kurz[0])), 2)} m statt ${de(zeileSoll(kurz[0].zimmer), 2)} m` : `alle ${w.length} Wohnungen`, soll: '2.70 bis 4.80 m für 1.5 bis 5.5 Zimmer, an keiner Tür und keinem Glas', quelle: ZEILE_QUELLE, wo: kurz.map(x => x.nr).join(', ') || undefined },
    { regel: 'Entrée ab 3.5 Zimmern', hart: false, ok: !direkt.length, ist: direkt.length ? `${direkt.length} ${direkt.length === 1 ? 'Wohnungstür führt' : 'Wohnungstüren führen'} direkt ins Wohnen: ${direkt.map(x => x.nr).join(', ')}` : 'jede Wohnungstür führt in ein Entrée oder einen Korridor', soll: 'nicht direkt ins Wohnen, ausser bei 1.5 und 2.5 Zimmern', quelle: ENTREE_QUELLE, wo: direkt.map(x => x.nr).join(', ') || undefined },
  ];
}

/**
 * Unter der Schräge hat der Lift weder Kabine noch Schachtkopf Platz: er endet im obersten Vollgeschoss (das Recht, kantonsRecht,
 * verlangt bei fünf bis acht Wohnungen ein zugängliches Geschoss). Über dem Schacht bleibt Estrich.
 */
function ohneLiftImDach(c: Kern): Kern {
  const estrich = raum('technik', 'Estrich', c.lift!.teile, 'FF');
  return { ...c, lift: null, nebenraeume: [estrich, ...c.nebenraeume] };
}

/** Das Treppenhaus unter dem Dach eines Kopfbaus: was seitlich unter die Schräge reicht (Schacht, Vorplatz vor dem Lift), gehört zum Estrich dahinter. */
/** Ob im Dachgeschoss ein Quergiebel steht (dachgeschoss.ts). */
export const hatQuergiebel = (g: Pick<Grundriss, 'wohnungen'>): boolean => g.wohnungen.some(w => w.raeume.some(r => r.fenster.some(f => f.quergiebel)));

function kernSchmal(c: Kern, band: Rechteck): Kern {
  const teile = (r: Raum) => r.teile.map(t => ({ ...t, x0: Math.max(t.x0, band.x0), x1: Math.min(t.x1, band.x1) })).filter(t => t.x1 - t.x0 > 0.2), neu = (r: Raum): Raum[] => { const t = teile(r); return t.length ? [{ ...r, teile: t, umriss: [], m2: t.reduce((s, q) => s + rechteckM2(q), 0) }] : []; };
  return { ...c, rahmen: { ...c.rahmen, x0: Math.max(c.rahmen.x0, band.x0), x1: Math.min(c.rahmen.x1, band.x1) }, treppenhaus: neu(c.treppenhaus)[0], nebenraeume: c.nebenraeume.flatMap(neu) };
}

type AttikaKern = 'ganz' | 'ohneSchacht' | 'treppe';
/**
 * Der Kern im Attika, schmaler dort, wo er im Rücksprung steht: ohne Schacht und Technik daneben, oder nur mit der Treppe. Was hinter dem Rücksprung
 * liegt, bleibt; über dem Lift, der ein Geschoss tiefer endet, liegt sein Schachtkopf im Technikraum.
 */
function kernImAttika(c: Kern, y0: number, wie: Exclude<AttikaKern, 'ganz'>): Kern {
  if (!c.lift) return c;
  const x1 = wie === 'treppe' ? c.rahmen.x0 + KERN_BREITE_OHNE_LIFT : c.lift.teile[0].x1;
  const teile = (r: Raum) => r.teile.flatMap((t): Rechteck[] => (t.x1 <= x1 + 0.01 || t.y0 >= y0 - 0.01 ? [t] : [...(t.x0 < x1 - 0.01 ? [{ ...t, x1 }] : []), ...(t.y1 - y0 >= 0.2 ? [{ ...t, x0: Math.max(t.x0, x1), y0 }] : [])]));
  const neu = (r: Raum): Raum[] => { const t = teile(r); return t.length ? [{ ...r, teile: t, umriss: [], m2: t.reduce((s, q) => s + rechteckM2(q), 0) }] : []; };
  const nebenraeume = c.nebenraeume.flatMap(neu);
  if (wie === 'treppe') nebenraeume.push(...neu(raum('technik', 'Technik', c.lift.teile, 'FF')));
  return { ...c, treppenhaus: neu(c.treppenhaus)[0], lift: wie === 'treppe' ? null : c.lift, nebenraeume, aufbau: { x0: c.rahmen.x0, x1 } };
}

/** Das Geschosspodest reicht bis `y` in das Attika hinein, wo dieses erst dahinter beginnt. */
function vorplatzBis(c: Kern, y: number): Kern {
  const t = c.treppenhaus, teil: Rechteck = { x0: c.rahmen.x0, y0: c.rahmen.y1, x1: c.rahmen.x1, y1: y };
  return { ...c, rahmen: { ...c.rahmen, y1: y }, treppenhaus: { ...t, teile: [...t.teile, teil], umriss: [], m2: t.m2 + rechteckM2(teil) } };
}

/**
 * Die Höhe jedes Hauses nach dem Höhenbegriff der Gemeinde (hoehe.ts), hart: wer sie überschreitet, wird nicht empfohlen.
 * Bis zum 25. Dezember stand sie nur am Hang da, als Hinweis, und mit dem Dachrand, auch unter einem Schrägdach.
 */
function hoeheBefunde(v: Variante, haeuser: Haus[], recht: Parameters<typeof bauprojekt>[1] | null): Befund[] {
  const h = recht?.hoehe;
  return !h ? [] : haeuser.flatMap(x => {
    const m = hoeheNachRecht(x.koerper, x, v.ort?.gelaende, recht!);
    if (!m) return [];
    // Eine Dachterrasse hat ein Geländer: an der Fassade zählte es nach neuem Recht mit, 1.00 m dahinter nicht (§ 278 Abs. 2).
    const gelaender = recht!.fassung === 'neu' && recht!.kanton !== 'SZ' && x.grundrisse.some(g => g.plaetze?.some(p => p.art === 'terrasse')) && m.ist - DACHRAND + 1 > m.hoechstens;
    return [{ regel: m.name, hart: true, ok: m.ok, ist: `${m.ist.toFixed(2)} m ${hoeheWoher(m)}${gelaender ? '; das Geländer der Dachterrasse muss 1.00 m hinter der Fassade stehen, sonst zählt es mit' : ''}`, soll: `höchstens ${m.hoechstens.toFixed(2)} m`,
      quelle: { art: h.herkunft.art === 'annahme' ? 'Annahme' as const : 'Gesetz' as const, text: `${h.herkunft.quelle}; ${messweise(m.name, recht!)}` }, wo: x.name }];
  });
}

/**
 * Ob das Dachgeschoss so zulässig ist: Zahl der Dachgeschosse und Höhen aus der Bauordnung, Kniestock, Raumhöhe und
 * Dachaufbauten aus dem PBG, dazu der Freibetrag der Ausnützung. Und die Treppe unter der Schräge.
 */
function dachBefunde(v: Variante, haeuser: Haus[], recht: Parameters<typeof bauprojekt>[1] | null): Befund[] {
  const mit = haeuser.filter(h => h.dachraum);
  if (!mit.length) return [];
  const b: Befund[] = [];
  const zh = !recht?.kanton || recht.kanton === 'ZH';
  const satz = mit.map(h => {
    const d = h.dachraum!, voll = Math.max(...h.koerper.geschosse.filter(g => g.art === 'voll').map(g => g.bis)), t = Math.tan((d.neigung * Math.PI) / 180);
    const luk = h.grundrisse.flatMap(g => g.wohnungen).flatMap(x => x.raeume).flatMap(x => x.fenster).filter(f => f.dach === 'lukarne');
    const ein = h.grundrisse.flatMap(g => g.wohnungen).flatMap(x => x.raeume).filter(x => x.einschnitt);
    const breite = Math.max(...(['vorn', 'hinten'] as const).map(s => luk.filter(f => f.seite === s).reduce((t, f) => t + aufbauBreite(f), 0) + ein.filter(x => x.einschnitt === s).reduce((t, x) => t + x.teile[0].x1 - x.teile[0].x0, 0)));
    return { h, d, traufe: voll + d.kniestock, first: (t * (d.quer ? h.koerper.laenge : h.koerper.tiefe)) / 2, luk: breite, anteil: breite / h.koerper.laenge };
  });
  const anteil = recht?.dachaufbau?.wert ?? 1 / 3, einschnitte = mit.flatMap(h => h.grundrisse).flatMap(g => g.wohnungen).flatMap(x => x.raeume).filter(x => x.einschnitt).length;
  const s0 = satz.reduce((a, x) => (x.first > a.first ? x : a));
  const dgZahl = recht?.dachgeschosse?.wert ?? null, hoehe = recht?.hoehe && recht.hoehe.name !== 'Gesamthöhe' ? recht.hoehe : null, fh = recht?.dachhoehe?.name === 'Firsthöhe' ? recht.dachhoehe : null;
  const verletzt = (dgZahl != null && dgZahl < 1) || satz.some(x => (hoehe && x.traufe > hoehe.wert + 1e-6) || (fh && x.first > fh.wert + 1e-6) || x.d.neigung > 45 || x.anteil > anteil + 1e-6 || x.d.anteilHoch < 0.5 - 1e-3);
  b.push({
    regel: 'Dachgeschoss unter dem Schrägdach', hart: false, ok: !verletzt && dgZahl != null,
    ist: `1 Dachgeschoss, Kniestock ${(DG.kniestock).toFixed(2)} m (0.40 m hinter der Fassade); Traufe ${(s0.traufe).toFixed(2)} m über dem Erdgeschoss, First ${(s0.first).toFixed(2)} m darüber; ${(s0.d.raumhoehe).toFixed(2)} m hoch über ${de(Math.min(...satz.map(x => x.d.anteilHoch)) * 100)} % der Bodenfläche; ${einschnitte ? `Lukarnen und ${einschnitte} ${einschnitte === 1 ? 'Dacheinschnitt' : 'Dacheinschnitte'}` : 'Lukarnen'} ${(s0.luk).toFixed(2)} m von ${(s0.h.koerper.laenge).toFixed(1)} m Fassade; Nutzfläche ab 1.50 m lichter Höhe gezählt`,
    soll: `${dgZahl != null ? `höchstens ${de(dgZahl)} Dachgeschoss${dgZahl === 1 ? '' : 'e'}` : 'Zahl der Dachgeschosse nicht eingelesen'}${hoehe ? `, ${hoehe.name} ${(hoehe.wert).toFixed(1)} m` : ''}${fh ? `, Firsthöhe ${(fh.wert).toFixed(1)} m` : ''}, Kniestock bis 0.90 m, Raumhöhe über der halben Fläche, Dachaufbauten und Einschnitte bis ${Math.abs(anteil - 0.5) < 1e-6 ? 'zur Hälfte' : 'zu einem Drittel'} der Fassade`,
    quelle: zh ? { ...DG_QUELLE, text: `${recht?.dachgeschosse ? `${recht.dachgeschosse.herkunft.quelle}; ` : ''}${recht?.dachaufbau?.herkunft.art === 'amtlich' ? `Aufbauten ${recht.dachaufbau.herkunft.quelle}; ` : ''}${DG_QUELLE.text}` } : { art: 'Annahme', text: 'Annahme: Masse nach Zürcher PBG, das Dachgeschoss dieses Kantons ist nicht eingelesen' },
  });
  // Freibetrag (§ 255 Abs. 2 PBG): so viel, wie die zulässige Ausnützung je Vollgeschoss ergäbe.
  const n = recht?.vollgeschosse?.wert ?? v.vollgeschosse;
  if (zh && v.ziffer.art === 'AZ' && !v.ziffer.grundflaeche && !v.ziffer.huelle && n > 0) {
    const innen = mit.reduce((s, h) => s + h.grundrisse.filter(g => g.dachraum).reduce((u, g) => u + dgInnen(g.band, g.kerne.map(c => c.rahmen)), 0), 0), frei = v.ziffer.zulaessig / n;
    b.push({ regel: 'Dachgeschoss und Ausnützung', hart: false, ok: innen <= frei + 0.5 || v.ziffer.erreicht + innen - frei <= v.ziffer.zulaessig + 0.5, ist: `${de(innen)} m² im Dachgeschoss, frei sind ${de(frei)} m²${innen > frei + 0.5 ? `; ${de(innen - frei)} m² zählen` : ''}`, soll: 'frei bis zur zulässigen Fläche je Vollgeschoss, der Rest zählt zur Ziffer', quelle: { art: 'Gesetz', text: '§ 255 Abs. 2 PBG ZH' } });
  }
  // Die Treppe läuft an der Traufseite hoch: über dem Podest an der Aussenwand ist die Schräge am tiefsten.
  const kopf = Math.min(...mit.filter(h => h.grundrisse.some(x => x.dachraum && x.kerne.length)).map(h => { const g = h.grundrisse.find(x => x.dachraum)!; const gh = h.koerper.geschosse.find(x => x.art === 'voll'); return (h.dachraum!.quer ? Math.min(...[treppenloch(g.kerne[0]).x0, treppenloch(g.kerne[0]).x1].map(x => lichtBei(h.dachraum!, vonTraufe(h.dachraum!, h.koerper, x, 0)))) : lichtBei(h.dachraum!, g.kerne[0].rahmen.y0)) + (gh ? (gh.bis - gh.von) : 3) * (1 - (h.grundrisse.filter(x => x.geschoss.art === 'voll').sort((a, b) => b.geschoss.bis - a.geschoss.bis)[0]?.kerne[0]?.podestAnteil ?? 0.5)); }));
  if (Number.isFinite(kopf)) b.push({ regel: 'Treppe unter der Schräge', hart: false, ok: kopf >= 2.1 - 1e-6, ist: `${(kopf).toFixed(2)} m über dem obersten Zwischenpodest an der Aussenwand`, soll: '≥ 2.10 m über Treppen', quelle: { art: 'Empfehlung', text: 'bfu 2.007 Tabelle 1: lichte Höhe über Treppen 2.10 m' } });
  if (mit.some(h => h.grundrisse.some(g => g.dachraum && g.kerne.some(c => c.lift)))) b.push({ regel: 'Lift bis ins Dachgeschoss', hart: false, ok: true, ist: `Schachtkopf ${SCHACHTKOPF.toFixed(2)} m über dem obersten Boden, als technischer Aufbau in der Dachfläche gezeichnet`, soll: `jede Wohnung mit Lift; ${kantonsRecht(recht?.kanton).aufbau}`, quelle: { ...kantonsRecht(recht?.kanton).zugang, text: `${kantonsRecht(recht?.kanton).zugang.text}; Schachtkopf 3.40 m: Annahme` } });
  return b;
}

/** Ein Stück einer Fassade, an dem ein anderes Haus angebaut ist: Seite und Lage entlang der Seite (x oder y im Haus). */
export interface Fuge { seite: Seite; von: number; bis: number }

/**
 * Die Fugen eines Hauses zu den anderen Häusern derselben Figur: wo eine Kante eines anderen Hauses auf einer Fassade
 * liegt (bis 5 cm), ist sie angebaut. Ins Haus gerechnet wie `achsen`: x längs von 0 bis Länge, y von hinten (0) nach vorn.
 */
export function fugenVon(k: Baukoerper, andere: Baukoerper[]): Fuge[] {
  const { ex, ey } = achsen(k);
  const lokal = (p: Punkt): Punkt => [(p[0] - k.mitte[0]) * ex[0] + (p[1] - k.mitte[1]) * ex[1] + k.laenge / 2, (p[0] - k.mitte[0]) * ey[0] + (p[1] - k.mitte[1]) * ey[1] + k.tiefe / 2];
  const out: Fuge[] = [];
  const T = 0.05;
  for (const o of andere) {
    const g = o.geschosse.find(x => x.art === 'voll');
    if (!g) continue;
    const r = g.umriss.map(lokal);
    // Nur ein Haus daneben ist angebaut; ein Haus an derselben Stelle (überlagert) nicht.
    const c = lokal(o.mitte);
    if (c[0] > 0.05 && c[0] < k.laenge - 0.05 && c[1] > 0.05 && c[1] < k.tiefe - 0.05) continue;
    for (let i = 0; i < r.length; i++) {
      const a = r[i], b = r[(i + 1) % r.length];
      const iv = (u0: number, u1: number, max: number): [number, number] | null => { const lo = Math.max(0, Math.min(u0, u1)), hi = Math.min(max, Math.max(u0, u1)); return hi - lo > 0.3 ? [lo, hi] : null; };
      const lauf: [Seite, [number, number] | null][] = [
        ['hinten', Math.abs(a[1]) < T && Math.abs(b[1]) < T ? iv(a[0], b[0], k.laenge) : null],
        ['vorn', Math.abs(a[1] - k.tiefe) < T && Math.abs(b[1] - k.tiefe) < T ? iv(a[0], b[0], k.laenge) : null],
        ['anfang', Math.abs(a[0]) < T && Math.abs(b[0]) < T ? iv(a[1], b[1], k.tiefe) : null],
        ['ende', Math.abs(a[0] - k.laenge) < T && Math.abs(b[0] - k.laenge) < T ? iv(a[1], b[1], k.tiefe) : null],
      ];
      for (const [seite, x] of lauf) if (x) out.push({ seite, von: x[0], bis: x[1] });
    }
  }
  return out;
}

/** Fenster und offene Seiten einer Loggia, die in einer Fuge lägen, fallen weg; die Fassade des Raums auch, wo dort kein Fenster bleibt. */
function ohneFuge(r: Raum, fugen: Fuge[]): void {
  const lang = (s: Seite) => s === 'vorn' || s === 'hinten';
  const inFuge = (s: Seite, a: Punkt, b: Punkt) => fugen.some(f => f.seite === s && Math.min(lang(s) ? a[0] : a[1], lang(s) ? b[0] : b[1]) < f.bis - 0.05 && Math.max(lang(s) ? a[0] : a[1], lang(s) ? b[0] : b[1]) > f.von + 0.05);
  // Liegt ein Fenster in der Fuge, der Raum reicht aber daneben an die freie Fassade, rückt es dorthin (Winkel: der
  // Raum an der inneren Ecke behält sein Fenster).
  r.fenster = r.fenster.flatMap(f => {
    if (f.seite === 'loggia') return [f];
    const s = f.seite, l = lang(s), w = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]);
    if (!inFuge(s, f.a, f.b)) {
      // Nur mit dem Rahmen in der Fuge (bis 5 cm, Abnahme 1. Januar 2027: Glas hinter der Mauer des Flügels): es rückt das kleine Stück, nach Möglichkeit mit
      // 20 cm Wand daneben, soweit der Raum reicht.
      const i = l ? 0 : 1, von = Math.min(f.a[i], f.b[i]), bis = Math.max(f.a[i], f.b[i]), fu = fugen.find(x => x.seite === s && von < x.bis - 1e-3 && bis > x.von + 1e-3);
      if (!fu) return [f];
      const nachUnten = fu.von > von, r0 = Math.min(...r.teile.filter(t => (l ? t.x0 < bis && t.x1 > von : t.y0 < bis && t.y1 > von)).map(t => (l ? t.x0 : t.y0))), r1 = Math.max(...r.teile.filter(t => (l ? t.x0 < bis && t.x1 > von : t.y0 < bis && t.y1 > von)).map(t => (l ? t.x1 : t.y1)));
      const d = nachUnten ? Math.max(fu.von - 0.2 - bis, Math.min(fu.von - bis, r0 + 0.05 - von)) : Math.min(fu.bis + 0.2 - von, Math.max(fu.bis - von, r1 - 0.05 - bis)), rueck = (q: Punkt): Punkt => (l ? [q[0] + d, q[1]] : [q[0], q[1] + d]);
      return [{ ...f, a: rueck(f.a), b: rueck(f.b) }];
    }
    const frei: [number, number][] = [];
    for (const t of r.teile) {
      const an = s === 'hinten' ? Math.abs(t.y0 - (l ? f.a[1] : 0)) < 1e-6 : s === 'vorn' ? Math.abs(t.y1 - f.a[1]) < 1e-6 : s === 'anfang' ? Math.abs(t.x0 - f.a[0]) < 1e-6 : Math.abs(t.x1 - f.a[0]) < 1e-6;
      if (!an) continue;
      let stuecke: [number, number][] = [l ? [t.x0, t.x1] : [t.y0, t.y1]];
      for (const fu of fugen.filter(x => x.seite === s)) stuecke = stuecke.flatMap(([a, b]) => [[a, Math.min(b, fu.von)], [Math.max(a, fu.bis), b]] as [number, number][]).filter(([a, b]) => b - a > 0.05);
      frei.push(...stuecke);
    }
    const best = frei.sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]))[0];
    if (!best || best[1] - best[0] < 1.2) return [];
    const nb = Math.min(w, best[1] - best[0] - 0.6), m = (best[0] + best[1]) / 2;
    const fix = l ? f.a[1] : f.a[0];
    const a: Punkt = l ? [m - nb / 2, fix] : [fix, m - nb / 2], b: Punkt = l ? [m + nb / 2, fix] : [fix, m + nb / 2];
    return [{ ...f, a, b, flaeche: f.flaeche * (nb / Math.max(0.01, w)) }];
  });
  const teilAn = (s: Seite) => r.teile.some(t => inFuge(s, s === 'hinten' ? [t.x0, 0] : s === 'vorn' ? [t.x0, 0] : [0, t.y0], s === 'hinten' || s === 'vorn' ? [t.x1, 0] : [0, t.y1]));
  r.fassaden = r.fassaden.filter(s => r.fenster.some(f => f.seite === s) || !teilAn(s));
  if (r.art === 'loggia' && r.offen) r.offen = r.offen.filter(s => !teilAn(s));
}

/** Wie tief Wohnen/Essen im Sockel von der Talseite her reicht (Annahme: was tiefer im Hang liegt, hat kein Licht). */
export const SOCKEL_TIEFE = 8.0;

/**
 * Im Sockel am Hang liegt nur die Talseite (vorn) frei. Was von Wohnen/Essen tiefer als `SOCKEL_TIEFE` im Hang liegt,
 * gehört dem Haus, nicht der Wohnung: ein Gang 1.30 m breit vom Treppenhaus zur Wohnungstür und daneben Keller und
 * Technik, vom Gang aus (§ 302 Abs. 2 PBG: Wohnräume mit Fenstern über dem Erdreich; Annahme zur Tiefe). Jury
 * 19. Dezember: «Keller von 57.9 m² und ein Gang von 18.9 m² in der Wohnung … so zeichnet niemand eine Gartenwohnung».
 * Gibt die Räume des Hauses zurück; die Wohnung endet an der Tür zum Gang.
 */
function sockelTeilen(p: { raeume: Raum[]; tueren: Tuer[] }, band: Rechteck, st: { xE: number; s: 1 | -1 }): Raum[] {
  const wek = p.raeume.find(r => r.art === 'wohnen');
  if (!wek) return [];
  const WL = MASSE.wandLeicht, yCut = band.y1 - SOCKEL_TIEFE;
  if (yCut <= band.y0 + 1.0) return [];
  const bleibt: Rechteck[] = [], tief: Rechteck[] = [];
  const amEingang = (t: Rechteck) => (st.s === 1 ? Math.abs(t.x0 - st.xE) < 0.01 : Math.abs(t.x1 - st.xE) < 0.01);
  for (const t of wek.teile) {
    if (t.y0 >= yCut - 1e-6) bleibt.push(t);
    else if (t.y1 <= yCut + 1e-6) tief.push(t);
    else { tief.push({ ...t, y1: yCut - WL }); bleibt.push({ ...t, y0: yCut }); }
  }
  if (!tief.length || !bleibt.length) return [];
  const gang: Rechteck[] = [], keller: Rechteck[] = [];
  for (const t of tief) {
    if (amEingang(t) && t.x1 - t.x0 >= 1.3 + WL + 1.0) {
      const e = st.s === 1 ? { ...t, x1: t.x0 + 1.3 } : { ...t, x0: t.x1 - 1.3 };
      const k = st.s === 1 ? { ...t, x0: t.x0 + 1.3 + WL } : { ...t, x1: t.x1 - 1.3 - WL };
      gang.push(e); keller.push(k);
      const xw = st.s === 1 ? e.x1 : e.x0;
      p.tueren.push({ achse: 'y', bei: Math.round(((k.y0 + k.y1) / 2) * 1000) / 1000, wand: [Math.min(xw, xw + st.s * WL), Math.max(xw, xw + st.s * WL)], breite: 0.8, auf: st.s });
    } else if (amEingang(t) || (st.s === 1 ? t.x1 <= st.xE + 0.01 : t.x0 >= st.xE - 0.01)) gang.push(t);
    else keller.push(t);
  }
  wek.teile = bleibt;
  wek.m2 = bleibt.reduce((s, t) => s + rechteckM2(t), 0);
  wek.umriss = bleibt.length === 1 ? ring(bleibt[0]) : [];
  // Die Wohnungstür am Ende des Gangs, in der Wand zum Wohnen.
  const g0 = gang.find(t => Math.abs(t.y1 - (yCut - WL)) < 0.01);
  if (g0) p.tueren.push({ achse: 'x', bei: Math.round(((g0.x0 + g0.x1) / 2) * 1000) / 1000, wand: [yCut - WL, yCut], breite: 0.9, auf: 1 });
  const haus: Raum[] = [];
  if (gang.length) haus.push(raum('korridor', 'Gang (Haus)', gang, 'VF'));
  const k = keller.filter(t => rechteckM2(t) > 0.5);
  if (k.length) haus.push(raum('reduit', 'Keller und Technik (Haus)', k, 'NNF'));
  return haus;
}

/** Flächen nach SIA 416 über alle Geschosse: KF ist, was zwischen den Räumen und in der Aussenwand liegt. */
export function flaechenVon(haeuser: Haus[]): Flaechen {
  const f: Flaechen = { HNF: 0, NNF: 0, VF: 0, FF: 0, KF: 0, AF: 0, GF: 0, innen: 0 };
  for (const h of haeuser) for (const g of h.grundrisse) {
    const gf = flaecheMass(g.aussen), innen = flaecheMass(g.innen);
    const raeume = [...g.kerne.flatMap(c => kernRaeume(c)), ...g.wohnungen.flatMap(x => x.raeume), ...g.frei];
    for (const x of raeume) f[x.flaechenart] += x.m2;
    f.GF += gf; f.innen += innen;
  }
  f.KF = f.GF - f.HNF - f.NNF - f.VF - f.FF - f.AF;
  return f;
}

/** Je Regel ein Befund über alle Wohnungen: der schlechteste Fall steht da. */
/**
 * Gleiche Befunde (Regel, Ergebnis und Quelle) stehen einmal, mit den Orten dahinter. In Lachen stand «Hauseingang
 * mit Vorplatz» achtmal mit derselben Norm, je Haus eine Zeile (Julians PDF, 19. Dezember).
 */
/**
 * Fast gleiche Zeilen in «Was das Projekt offen lässt» stehen einmal, mit den Wohnungen oder Häusern dahinter.
 * In Lachen standen zwanzig Zeilen «Haus A, A 1.OG-1: ohne Loggia: …» untereinander (Julians PDF, 19. Dezember).
 */
export function offenZusammenfassen(zeilen: string[]): string[] {
  const B = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const gruppen = new Map<string, { orte: string[]; wohnungen: boolean }>();
  for (const z of zeilen) {
    const m = /^((?:Haus|Flügel)(?: [A-Z])?)[,:] (?:((?:[A-Z] )?[^\s:,]+-\d+): )?(.+)$/.exec(z);
    const text = m ? m[3] : z;
    const ort = m ? m[2] ?? m[1] : '';
    const g = gruppen.get(text) ?? { orte: [], wohnungen: !!m?.[2] };
    if (ort && !g.orte.includes(ort)) g.orte.push(ort);
    gruppen.set(text, g);
  }
  // «Haus B, Haus C, … Haus H» wird «Haus B bis H».
  const haeuser = (o: string[]) => {
    const n = o.map(x => B.indexOf(x.slice(5)));
    if (o.length > 2 && o.every(x => /^Haus [A-Z]$/.test(x)) && n.every((x, i) => i === 0 || x === n[i - 1] + 1)) return `${o[0]} bis ${o[o.length - 1].slice(5)}`;
    return o.join(', ');
  };
  return [...gruppen.entries()].map(([text, g]) => {
    if (g.orte.length === 0) return text;
    if (g.orte.length === 1) return zeilen.find(z => z.endsWith(text) && z.includes(g.orte[0])) ?? `${g.orte[0]}: ${text}`;
    const satz = text.charAt(0).toUpperCase() + text.slice(1);
    return g.wohnungen ? `${satz.replace(/\.$/, '')} (${g.orte.length} Wohnungen: ${g.orte.join(', ')}).` : `${haeuser(g.orte)}: ${text}`;
  });
}

/**
 * Sätze, die sich nur in einer Zahl unterscheiden («Weg 10 m zur Strasse», «Weg 62 m zur Strasse»), als einer mit
 * der Spanne: «Weg 10 bis 87 m zur Strasse». null, wenn sie sich anders unterscheiden.
 */
export function spanne(saetze: string[]): string | null {
  const zahl = /-?\d[\d']*(?:\.\d+)?/g;
  const geruest = saetze.map(x => x.replace(zahl, '#'));
  if (new Set(geruest).size !== 1) return null;
  const werte = saetze.map(x => x.match(zahl) ?? []);
  const anders = werte[0].map((_, i) => new Set(werte.map(w => w[i])).size > 1);
  if (anders.filter(Boolean).length !== 1) return null;
  const i = anders.indexOf(true);
  const zahlen = werte.map(w => Number(w[i].replace(/'/g, '')));
  const lo = werte[zahlen.indexOf(Math.min(...zahlen))][i], hi = werte[zahlen.indexOf(Math.max(...zahlen))][i];
  let n = -1;
  return saetze[0].replace(zahl, m => (++n === i ? `${lo} bis ${hi}` : m));
}

export function befundeBuendeln(b: Befund[]): Befund[] {
  const schluessel = (x: Befund) => `${x.regel}|${x.ok}|${x.hart}|${x.quelle.text}`;
  const gruppen = new Map<string, Befund[]>();
  for (const x of b) gruppen.set(schluessel(x), [...(gruppen.get(schluessel(x)) ?? []), x]);
  return [...gruppen.values()].map(g => {
    if (g.length === 1) return g[0];
    const ist = [...new Set(g.map(x => x.ist))];
    const soll = [...new Set(g.map(x => x.soll))];
    const wo = g.map(x => x.wo).filter((w): w is string => !!w);
    return {
      ...g[0],
      ist: ist.length === 1 ? ist[0] : spanne(ist) ?? (wo.length === g.length ? g.map(x => `${x.wo}: ${x.ist}`).join('; ') : ist.join('; ')),
      soll: soll.join('; '),
      wo: wo.length ? [...new Set(wo)].join(', ') : undefined,
    };
  });
}

function zusammenfassen(b: Befund[], anzahl: number): Befund[] {
  const regeln = [...new Set(b.map(x => x.regel))];
  return regeln.map(r => {
    const alle = b.filter(x => x.regel === r);
    const schlecht = alle.filter(x => !x.ok);
    const erster = schlecht[0] ?? alle[0];
    return {
      ...erster,
      ok: !schlecht.length,
      ist: schlecht.length ? `${schlecht.length} von ${anzahl} Wohnungen, z. B. ${erster.wo}: ${erster.ist}` : `alle ${anzahl} Wohnungen`,
      wo: schlecht.map(x => x.wo).join(', ') || undefined,
    };
  });
}

function projektBefunde(haeuser: Haus[], f: Flaechen, garage: Bauprojekt['garage'], kr: ReturnType<typeof kantonsRecht>): Befund[] {
  const b: Befund[] = [];
  const k = haeuser.flatMap(h => h.grundrisse[0].kerne)[0];
  b.push({ regel: 'Treppe 1.20 m breit', hart: true, ok: true, ist: `zwei Läufe zu ${de(MASSE.laufBreite, 2)} m`, soll: '≥ 1.20 m', quelle: Q.treppe });
  const st = k.steigung * 100, au = k.auftritt * 100;
  b.push({ regel: 'Steigung und Auftritt', hart: true, ok: st <= 17.5 + 1e-6 && au >= 28 - 1e-6, ist: `${de(st, 1)} / ${de(au, 1)} cm, ${k.steigungen} Steigungen`, soll: '≤ 17.5 / ≥ 28 cm', quelle: Q.stufe });
  b.push({ regel: 'Schrittmass', hart: false, ok: 2 * st + au >= 62 - 1e-6 && 2 * st + au <= 65 + 1e-6, ist: `${de(2 * st + au, 1)} cm`, soll: '62 bis 65 cm', quelle: Q.schritt });
  b.push({ regel: 'Treppenhaus in jedem Geschoss am selben Ort', hart: true, ok: true, ist: 'vom untersten bis zum obersten Geschoss', soll: 'nicht versetzt', quelle: Q.versetzt });
  // Was an einer Treppe hängt, zählt zusammen (gast.ts): ein Haus für sich, oder Haupthaus und Flügel.
  const treppen = treppenVon(haeuser).map(hs => ({ hs, h: hs[0], name: namenZusammen(hs.map(h => h.name)) }));
  const jeGeschoss = (hs: Haus[]) => [...new Set(hs.flatMap(h => h.grundrisse.map(g => g.geschoss.von)))].map(z => hs.flatMap(h => h.grundrisse).filter(g => g.geschoss.von === z).reduce((s, g) => s + g.geschoss.gf, 0));
  const gross = Math.max(...treppen.flatMap(t => jeGeschoss(t.hs)));
  const zuWenig = treppen.filter(t => jeGeschoss(t.hs).some(m => m > 900) && t.h.grundrisse[0].kerne.length < 2);
  b.push({ regel: 'Zweites Treppenhaus über 900 m²', hart: true, ok: !zuWenig.length, ist: `grösstes Geschoss ${de(gross)} m²`, soll: '≤ 900 m² je Treppenhaus', quelle: Q.fluchtwegZwei });
  // Je Haus nach seiner Zahl der Wohnungen: verlangt ist der Lift ab fünf, jede Wohnung zugänglich ab neun. Vorher stand
  // in Lachen «erfüllt» neben «sechs Häuser ohne Lift, verlangt alle Wohnungen zugänglich» (Abnahme 24. Dezember).
  const lift = treppen.map(({ hs, h, name }) => {
    const n = wohnungenJeTreppe(haeuser, h), da = h.grundrisse[0].kerne.length > 0 && h.grundrisse[0].kerne.every(c => c.lift), nichtOben = hs.some(x => x.grundrisse.some(g => g.geschoss.art === 'attika' && g.wohnungen.length)) && h.grundrisse.some(g => g.geschoss.art === 'attika' && g.kerne.some(c => !c.lift));
    return { name, n, da, nichtOben, ok: n < LIFT_AB_WOHNUNGEN || (da && (n <= 8 || !nichtOben)) };
  });
  const alleMitLift = lift.every(x => x.da), mehrAls8 = lift.some(x => x.n > 8);
  const zahl = (x: (typeof lift)[number][]) => { const ns = [...new Set(x.map(y => y.n))].sort((p, q) => p - q); return `${ns.length > 1 ? `je ${ns[0]} bis ${ns[ns.length - 1]}` : `${x.length > 1 ? 'je ' : ''}${ns[0]}`} ${ns.length === 1 && ns[0] === 1 ? 'Wohnung' : 'Wohnungen'}`; };
  const mitL = lift.filter(x => x.da), ohneL = lift.filter(x => !x.da);
  b.push({
    regel: 'Lift', hart: true, ok: lift.every(x => x.ok),
    ist: [mitL.length ? `mit Lift: ${mitL.map(x => x.name).join(', ')} (${zahl(mitL)}), ${mitL.some(x => x.nichtOben) ? `bis ins oberste Vollgeschoss; ${haeuser.some(h => h.grundrisse.some(g => g.dachraum)) ? 'das Dachgeschoss' : 'das Attika'} nur über die Treppe` : 'alle Geschosse'}` : '', ohneL.length ? `ohne Lift: ${ohneL.map(x => x.name).join(', ')} (${zahl(ohneL)})` : ''].filter(Boolean).join('; '),
    soll: [mehrAls8 ? 'ab 9 Wohnungen im Haus alle zugänglich' : '', 'ab 5 Wohnungen im Haus ein Geschoss zugänglich, darunter kein Lift verlangt'].filter(Boolean).join('; '), quelle: mehrAls8 ? kr.zugang : kr.zugang5,
  });
  const hoch = haeuser.some(h => h.grundrisse.filter(g => g.geschoss.art !== 'unter').length - 1 > 5);
  b.push({ regel: 'Lift für Krankentrage', hart: true, ok: true, ist: hoch ? 'Kabine 1.10 × 2.10 m' : 'nicht verlangt (höchstens fünf Geschosse über dem Eingang)', soll: 'über fünf Geschosse 2.10 × 1.10 m', quelle: Q.liftGross });
  if (alleMitLift || haeuser.some(h => h.grundrisse[0].kerne.some(c => c.lift))) b.push({ regel: 'Vorplatz vor dem Lift', hart: true, ok: MASSE.vorplatz >= 1.4 && KERN_BREITE - 2 * MASSE.laufBreite - MASSE.auge >= 1.7, ist: `${de(MASSE.vorplatz, 2)} × ${de(KERN_BREITE - 2 * MASSE.laufBreite - MASSE.auge, 2)} m`, soll: '≥ 1.40 × 1.70 m', quelle: Q.vorLift });
  // In Zürich misst es die Rechtsprüfung (regelpruefung.ts); anderswo ist die Regel nicht gelesen.
  if (!/ZH/.test(kr.attika) && haeuser.some(h => h.grundrisse.some(g => g.geschoss.art === 'attika' && !g.dachraum))) {
    const ueber = haeuser.some(h => h.grundrisse.some(g => g.aufbauten?.length));
    b.push({ regel: 'Treppenhaus im Attika', hart: false, ok: !ueber, ist: ueber ? 'steht im Rücksprung' : 'im Attika', soll: 'innerhalb des Attikas', quelle: { art: 'Annahme', text: `Annahme: ein Treppenhausaufbau im Rücksprung ist nicht geprüft (${kr.attika})` } });
  }
  if (haeuser.some(h => h.grundrisse.some(g => g.geschoss.art === 'unter' && !g.geschoss.nurNebenraeume))) {
    // Im Sockel am Hang ist es geprüft: bergseitig zählt kein Fenster, jeder Wohnraum hat seine Fenster talseitig.
    const sockel = haeuser.filter(h => h.koerper.sockel && h.koerper.grundriss === 'hang');
    const ug = sockel.flatMap(h => h.grundrisse.filter(g => g.geschoss.art === 'unter').flatMap(g => g.wohnungen));
    const ohne = ug.filter(w => w.raeume.some(r => (r.art === 'zimmer' || r.art === 'wohnen') && !r.fenster.length));
    // Gemessen am Fusspunkt der Talfassade: das Gelände dort gegen den Boden des Sockels (Jury 19. Dezember).
    const tal = sockel.map(h => h.koerper.hang?.talGelaende ?? null);
    const imErdreich = tal.some(t => t == null || t > 1e-9);
    const hoechst = Math.max(...tal.map(t => t ?? Infinity));
    b.push(sockel.length === haeuser.length && ug.length
      ? { regel: 'Fenster im Sockel über dem Erdreich', hart: true, ok: !ohne.length && !imErdreich, ist: `${ug.length} Gartenwohnungen talseitig; an der Talfassade liegt das Gelände ${Number.isFinite(hoechst) ? `${de(Math.abs(hoechst), 2)} m ${hoechst > 0 ? 'über' : 'unter'} dem Boden` : 'ungemessen'}; bergseitig ohne Fenster gerechnet${ohne.length ? `; ohne Fenster: ${ohne.map(w => w.nr).join(', ')}` : ''}`, soll: 'Wohnräume mit Fenstern über dem Erdreich; Gelände an der Talfassade nicht über dem Boden', quelle: Q.fenster }
      : { regel: 'Fenster im Untergeschoss über dem Erdreich', hart: false, ok: false, ist: 'nicht geprüft', soll: 'Wohnräume mit Fenstern über dem Erdreich', quelle: Q.fenster });
  }
  // Haustür und Vorplatz stehen seit dem Ort (aussen.ts); Velo- und Kinderwagenraum und Briefkästen sind nicht gezeichnet.
  // Was die Aufteilung (teilen.ts) nicht untergebracht hat, steht als Zahl da: tiefe Häuser behalten sonst still einen Saal.
  const saal = haeuser.flatMap(h => h.grundrisse.flatMap(g => g.wohnungen.map(w => ({ w, m2: w.raeume.find(r => r.art === 'wohnen')?.m2 ?? 0, max: WOHNEN_MAX[Math.min(5.5, w.zimmer)] ?? 58 })))).filter(x => x.m2 > 1.1 * x.max).sort((x, y) => y.m2 / y.max - x.m2 / x.max);
  b.push({ regel: 'Wohnen in der Grösse der Wohnung', hart: false, ok: !saal.length, ist: saal.length ? `${saal.length === 1 ? 'eine Wohnung' : `${saal.length} Wohnungen`} mit mehr, am meisten ${saal[0].w.nr}: ${de(saal[0].m2)} m² Wohnen in ${de(saal[0].w.zimmer, 1)} Zimmern; ein weiteres Zimmer mit Tür und Fenster findet dort keinen Platz` : 'kein Wohnen über seinem Mass', soll: 'höchstens 42, 47, 52 und 58 m² für 2.5 bis 5.5 Zimmer', quelle: { art: 'Annahme', text: TEILEN_QUELLE } });
  const veloraum = haeuser.every(h => h.grundrisse.some(g => g.frei.some(r => r.name === VELORAUM)));
  b.push({ regel: 'Velo- und Kinderwagenraum beim Eingang', hart: false, ok: veloraum, ist: veloraum ? 'im Erdgeschoss neben dem Treppenhaus, Briefkästen nicht gezeichnet' : garage?.keller.gezeichnet ? 'im Keller Platz (siehe Abstellräume), beim Eingang keiner gezeichnet, Briefkästen auch nicht' : 'nicht gezeichnet, Briefkästen auch nicht', soll: 'neben dem Hauseingang, in Bülach witterungsgeschützt', quelle: { art: 'Gesetz', text: 'BZO Kloten Art. 63, Bülach Ziff. 12.3: Plätze für Kinderwagen und Velos (architekt-wissen)' } });
  const versetzt = nasszellenVersetzt(haeuser);
  b.push({ regel: 'Nasszelle über Nasszelle oder an der Steigzone', hart: false, ok: !versetzt.length, ist: versetzt.length ? `${versetzt.length} versetzt, z. B. ${versetzt.slice(0, 3).join(', ')}` : 'alle über der Nasszelle darunter oder am Treppenhaus', soll: 'Bad und WC über Bad und WC, sonst am Schacht', quelle: Q.steigzone });
  // Die Kennzahlen meinen die bewohnten Geschosse: der Keller ohne Wohnungen zählt nicht mit.
  const fo = flaechenVon(haeuser.map(h => ({ ...h, grundrisse: h.grundrisse.filter(g => !g.geschoss.nurNebenraeume) })));
  const hnfGf = fo.GF ? fo.HNF / fo.GF : 0, vfGf = fo.GF ? fo.VF / fo.GF : 0;
  b.push({ regel: 'Hauptnutzfläche je Geschossfläche', hart: false, ok: hnfGf >= 0.72 - 1e-6 && hnfGf <= 0.8 + 1e-6, ist: `${de(hnfGf * 100)} %`, soll: '72 bis 80 %', quelle: { art: 'Annahme', text: 'Annahme: Kennzahl guter Wohnbauten (Plan der Projektstudie), nicht gelesen' } });
  b.push({ regel: 'Verkehrsfläche je Geschossfläche', hart: false, ok: vfGf >= 0.08 - 1e-6 && vfGf <= 0.12 + 1e-6, ist: `${de(vfGf * 100)} %`, soll: '8 bis 12 %', quelle: { art: 'Annahme', text: 'Annahme: Kennzahl guter Wohnbauten (Plan der Projektstudie), nicht gelesen' } });
  if (garage) {
    const kg = garage.keller, rest = Math.max(0, kg.platz - kg.m2);
    b.push({ regel: 'Abstellräume im Untergeschoss', hart: true, ok: kg.gezeichnet && kg.platz >= kg.m2 - 1e-6, ist: kg.gezeichnet ? `${de(kg.m2)} m² nötig, ${de(kg.platz)} m² Platz im gezeichneten Keller; ${de(rest)} m² für Velos, Kinderwagen und Technik` : `${de(kg.m2)} m² nötig, kein Untergeschoss gezeichnet`, soll: 'je Wohnung 8 m², bis 2 Zimmer 5 m²', quelle: Q.keller });
    b.push({ regel: 'Parkplätze', hart: false, ok: garage.plaetze >= garage.noetig, ist: `${garage.plaetze} von ${garage.noetig}${garage.plaetze ? ` (${[garage.oberirdisch ? `${garage.oberirdisch} oberirdisch` : '', garage.unterirdisch ? `${garage.unterirdisch} in der Tiefgarage` : ''].filter(Boolean).join(', ')})` : ''}`, soll: `${garage.noetig} Plätze (${garage.quelle})`, quelle: /PBR/.test(garage.quelle) ? { art: 'Gesetz', text: garage.quelle } : { art: 'Annahme', text: 'Annahme: Parkplatzverordnung der Gemeinde nicht eingelesen; Felder nach VSS 40 291' } });
  }
  return b;
}

/**
 * Was der Ort an den Häusern ändert, als Befund: auf welcher Seite die Strasse liegt und was dort liegt. Die
 * Wohnungen sind durchgesteckt (Zimmer hinten, Wohnen vorn): an einer Strasse ist darum immer eine Seite laut.
 */
function ortBefunde(v: Variante, haeuser: Haus[]): Befund[] {
  const ort = v.ort;
  if (!ort) return [];
  const b: Befund[] = [];
  // Hang ohne Untergeschoss (Jury 24. Dezember, Maur, Tägernhügel 7: 24 % Hang, 5.1 m unter dem Haus, das Haus nur mit
  // Erdgeschoss und Dach). Die Ansichten zeichnen das Gelände seither auch ohne Untergeschoss: bergseitig steckte das
  // Erdgeschoss bis über die Fenster im Hang. So wird es nicht gebaut; die Studie plant keine Abgrabung (volumen.ts).
  // Weich, bis die Studie am Hang ein Untergeschoss plant: hart wäre jede Variante am Ort verworfen, auch die beste.
  for (const h of haeuser) {
    // Seither plant volumen.ts dort einen Keller und legt den Erdgeschossboden bergseitig auf das Gelände (HANG).
    const keller = h.grundrisse.find(g => g.geschoss.nurNebenraeume);
    if (keller && h.koerper.gelaendeUeberEg != null) {
      const ug = keller.geschoss.bis - keller.geschoss.von;
      // Gemessen an den Ecken des Hauses (swissALTI3D), sonst aus der Ebene des Orts.
      const fallEbene = hangUnterHaus(ort.gelaende, keller.geschoss.umriss)?.unterschied ?? 0;
      const [tal, berg] = h.koerper.gelaendeSpanne ?? [h.koerper.gelaendeUeberEg - fallEbene / 2, h.koerper.gelaendeUeberEg + fallEbene / 2];
      const fall = berg - tal;
      // Bergseitig abgegraben, höchstens so tief wie zulässig (abgrabung.ts): so liegt jedes Fenster über dem Gelände.
      const tief = h.koerper.abgraben ?? HANG.abgraben, grab = h.koerper.graben ? Math.min(tief, Math.max(0, berg + 0.15)) : 0, zugang = abgrabungAmZugang(h, ort.gelaende);
      // Dieselbe Messung wie der harte Befund: liegt vor einer Loggia oder einem Fenster Erdreich, ist der Hang nicht gelöst.
      const zu = glasUnterErde(h, achsen(h.koerper).inLandesnetz, ort.gelaende)[0];
      // Liegt das Gelände talseitig unter dem Boden des Kellers, braucht es dort eine Aufschüttung oder Stützmauer.
      const auf = -ug - tal;
      // Über 1.50 m Aufschüttung ist kein Vorplatz mehr, sondern eine Terrasse auf einer Mauer (Annahme): nicht erfüllt.
      b.push({ regel: 'Keller am Hang', hart: false, ok: auf <= HANG.aufschuetten + 1e-6 && !zu,
        ist: `${h.koerper.versatz ? `${de(h.koerper.versatz, 2)} m tiefer als der angebaute Teil (versetzte Geschosse, eigenes Treppenhaus); ` : ''}das Gelände fällt unter dem Haus um ${de(fall, 1)} m: Erdgeschossboden bergseitig ${de(Math.abs(berg), 2)} m ${berg > 0 ? 'unter' : 'über'} dem Gelände${grab > 0.05 ? `, dort ${de(grab, 2)} m abgegraben` : ''}${zugang > tief + 0.005 ? `, am Zugang zur Haustür ${zugang.toFixed(2)} m tief, mit Mauern` : ''}${zu ? `, vor ${zu.wo} ${zu.um.toFixed(2)} m Erdreich` : ''}, darunter ein Keller ohne Wohnräume, talseitig ${auf > 0.05 ? `ganz frei, das Gelände ${de(auf, 1)} m unter seinem Boden (Vorplatz aufschütten oder Stützmauer)` : `${de(Math.max(0, -tal), 1)} m frei`}`,
        soll: 'am Hang ein Untergeschoss, das Erdgeschoss mit Fenstern über dem Gelände; bergseitig höchstens ' + `${tief.toFixed(2)} m abgegraben (am Zugang zur Haustür bis 2.50 m), talseitig höchstens 1.50 m aufgeschüttet`,
        quelle: { art: 'Annahme', text: `Annahme: Keller ab ${de(HANG.keller, 1)} m Gefälle, Boden so hoch, wie Fassadenhöhe und Untergeschoss es talseitig zulassen, höchstens ${de(HANG.einbinden, 2)} m unter dem höchsten Punkt am Haus; Abgrabung bis ${tief.toFixed(2)} m, Zugänge ausgenommen${v.ort && h.koerper.abgraben != null ? ' (Bauordnung)' : ' (Annahme)'}; Gelände swissALTI3D; Teile einer Figur um halbe Geschosse versetzt, wo sonst über ${de(HANG.aufschuetten, 2)} m aufzuschütten sind; ohne Wohnräume zählt er nicht an die Ausnützung (§ 255 PBG)` }, wo: h.name });
      continue;
    }
    const hang = h.koerper.hang;
    if (!hang || h.grundrisse.some(g => g.geschoss.art === 'unter')) continue;
    const berg = hang.unterschied / 2;
    if (berg <= 1) continue;
    b.push({ regel: 'Hang ohne Untergeschoss', hart: false, ok: false,
      ist: `das Gelände fällt unter dem Haus um ${de(hang.unterschied, 1)} m: bergseitig liegt das Erdgeschoss rund ${de(berg, 1)} m im Hang, talseitig rund ${de(berg, 1)} m über dem Gelände`,
      soll: 'am Hang ein Untergeschoss oder ein Sockel zur Talseite, das Erdgeschoss mit Fenstern über dem Gelände; sonst Abgrabung mit Stützmauer',
      quelle: { art: 'Praxis', text: 'Gelände swissALTI3D unter dem Haus (Ebene über die Ecken); Wohnräume brauchen Fenster über dem Gelände' }, wo: h.name });
  }
  const felsenrain: Quelle = { art: 'Praxis', text: 'Jurybericht Felsenrain 2024: Erschliessung, Nasszellen und Nebenräume zur Lärmseite, Schlafzimmer und Aussenraum abgewandt', url: 'https://espazium.s3.eu-central-1.amazonaws.com/files/2024-03/zuerich-felsenrain-jurybericht.pdf' };
  for (const h of haeuser) {
    if (ort.laerm == null) continue;
    const vornLaut = zurStrasse(h.vorn, ort), hintenLaut = zurStrasse(h.vorn + Math.PI, ort);
    if (!vornLaut && !hintenLaut) {
      b.push({ regel: 'Lärmseite', hart: false, ok: true, ist: `Strasse im ${himmelsrichtung(ort.laerm)} an der Stirnseite: Wohnen und Zimmer schauen nicht zur Strasse`, soll: 'lärmempfindliche Räume abgewandt', quelle: felsenrain, wo: h.name });
      continue;
    }
    // Zimmer, die an der Strassenseite ein Fenster haben.
    const laut = vornLaut ? 'vorn' : 'hinten';
    const zimmer = h.grundrisse.flatMap(g => g.wohnungen.flatMap(w => w.raeume.filter(r => r.art === 'zimmer')));
    const lautZimmer = zimmer.filter(r => r.fassaden.includes(laut)).length;
    b.push({
      regel: 'Lärmseite', hart: false, ok: !vornLaut && lautZimmer === 0,
      ist: vornLaut ? `Wohnen und Loggia schauen nach ${himmelsrichtung(h.vorn)} zur Strasse (die andere Seite schaut nach Norden); Zimmer und Treppenhaus auf der ruhigen Seite`
        : lautZimmer === 0 && h.koerper.grundriss === 'ueberEck' ? `Treppenhaus, Eingang, Bad, Reduit und Arbeitsküche an der Strasse im ${himmelsrichtung(ort.laerm)}; alle Zimmer zur ruhigen Seite, Wohnen/Essen über Eck an der Stirnseite`
        : lautZimmer === 0 ? `Nebenraumschicht an der Strasse im ${himmelsrichtung(ort.laerm)}: Treppenhaus, Eingang, Bad, Reduit und Küche; alle Zimmer, Wohnen und Loggia zur ruhigen Seite`
          : `Treppenhaus und Eingang zur Strasse im ${himmelsrichtung(ort.laerm)}; ${lautZimmer} von ${zimmer.length} Zimmern haben trotzdem Fenster zur Strasse`,
      soll: 'Schlafzimmer und Aussenraum abgewandt', quelle: felsenrain, wo: h.name,
    });
    // Wer die Wohnseite von der Sonne weg dreht, verliert Sonne: das ist ein eigener Konflikt, keine Verbesserung.
    // Über Eck zählt die Sonne im Wohnen selbst (Stirnseite und Arbeitsküche), nicht die ruhige Seite der Zimmer.
    const sued = hauptseiteFuer(h.koerper.richtung);
    if (h.koerper.grundriss === 'ueberEck') {
      const { winkel } = achsen(h.koerper);
      const wohnungen = h.grundrisse.flatMap(g => g.wohnungen);
      const sonne = (w: Wohnung) => {
        const wek = w.raeume.find(r => r.art === 'wohnen');
        const seiten = new Set<Seite>([...(wek?.fassaden ?? []), ...(wek?.fenster ?? []).filter(f => f.seite === 'loggia').map(f => f.blick ?? 'vorn')]);
        return Math.max(0, ...[...seiten].map(sd => sonnenAnteil(winkel(sd), ort)));
      };
      const eck = wohnungen.filter(w => w.muster === 'eck');
      const schlecht = eck.filter(w => sonne(w) < 0.5 - 1e-9);
      b.push({ regel: 'Sonne im Wohnen über Eck', hart: false, ok: eck.length > 0 && !schlecht.length,
        ist: eck.length ? `${eck.length} von ${wohnungen.length} Wohnungen über Eck; Wohnen/Essen hat an der besten Seite ${[...new Set([Math.min(...eck.map(sonne)), Math.max(...eck.map(sonne))].map(x => de(x * 100)))].join(' bis ')} % der Sonnenstunden am 20. März${schlecht.length ? `; zu wenig: ${schlecht.map(w => w.nr).join(', ')}` : ''}` : 'keine Wohnung über Eck: die Stirnseiten tragen keine Wohnung mit Wohnen/Essen',
        soll: 'Wohnen/Essen zur Sonne über die Stirnseite, mindestens die Hälfte der Sonnenstunden', quelle: { art: 'Praxis', text: 'PWG Schürgistrasse S. 35: Eckwohnungen zweiseitig; WBS 2015 Besonnung der Wohnräume (architekt-wissen)' }, wo: h.name });
    } else if (winkelZwischen(sued, h.vorn) > Math.PI / 2) {
      const ist = sonnenAnteil(h.vorn, ort), waere = sonnenAnteil(sued, ort);
      b.push({ regel: 'Sonne auf der Wohnseite', hart: false, ok: ist >= 0.5 - 1e-9, ist: `nach ${himmelsrichtung(h.vorn)} ${de(ist * 100)} % der Sonnenstunden am 20. März (zur Strasse nach ${himmelsrichtung(sued)} wären es ${de(waere * 100)} %)`, soll: 'Wohnseite zur Sonne und weg vom Lärm; geht beides nicht, ist es ein Zielkonflikt', quelle: { art: 'Gesetz', text: 'WBS 2015 (Besonnung der Wohnräume) gegen LSV Art. 31 (lärmempfindliche Räume abgewandt); architekt-wissen' }, wo: h.name });
    }
  }
  for (const h of haeuser) {
    const { winkel } = achsen(h.koerper);
    const wohnungen = h.grundrisse.flatMap(g => g.wohnungen);
    // Die Loggia gehört an Wohnen/Essen (Glas vom Wohnraum, Guggach: «Küche eng am Wohnraum und an der Loggia») und
    // zur Sonne oder Ruhe: nicht nur zur Strasse, nicht nur nach Norden (WBS 2015, Felsenrain).
    const mitLoggia = wohnungen.filter(w => w.raeume.some(r => r.art === 'loggia'));
    if (mitLoggia.length) {
      const ein = mitLoggia.filter(w => w.raeume.some(r => r.einschnitt)).length;
      const falsch = mitLoggia.filter(w => {
        const l = w.raeume.find(r => r.art === 'loggia')!;
        const amWohnen = w.raeume.some(r => r.art === 'wohnen' && r.fenster.some(f => f.seite === 'loggia'));
        const offen = l.offen ?? ['vorn'];
        const nurStrasse = offen.every(sd => zurStrasse(winkel(sd), ort));
        const nurNord = offen.every(sd => nachNorden(winkel(sd)));
        return !amWohnen || nurStrasse || nurNord;
      });
      b.push({ regel: 'Loggia am Wohnen, zur Sonne und Ruhe', hart: false, ok: !falsch.length,
        ist: `${[mitLoggia.length - ein, ein].map((n, i) => (n ? `${n} ${i ? (n === 1 ? 'Dacheinschnitt' : 'Dacheinschnitte') : `${n === 1 ? 'Loggia' : 'Loggien'} ${MASSE.loggiaTiefe.toFixed(2)} m tief`}` : '')).filter(Boolean).join(' und ')}${falsch.length ? `; nicht am Wohnen, nur zur Strasse oder nur nach Norden: ${falsch.map(w => w.nr).join(', ')}` : ', alle am Wohnen/Essen und nicht nur zur Strasse oder nach Norden'}`,
        soll: '2.00 m tief, am Wohnraum, zur Sonne und weg von der Strasse', quelle: { art: 'Empfehlung', text: 'HFA-Richtlinie WHA: Loggia 2.00 m tief; Jurybericht Felsenrain: Aussenraum abgewandt; WBS 2015: Aussenbereich direkt zugänglich (architekt-wissen)' }, wo: h.name });
    }
    if (h.koerper.grundriss && h.koerper.grundriss !== 'sonne') {
      const soll = h.koerper.grundriss === 'ueberEck' ? 'eck' : h.koerper.grundriss === 'durchgesteckt' ? 'laerm' : null;
      if (!soll) continue;
      const regel = wohnungen.filter(w => !/Attika|Dachgeschoss/.test(w.geschoss));
      const treffen = regel.filter(w => w.muster === soll || (soll === 'eck' && w.muster === 'laerm'));
      b.push({ regel: 'Grundriss folgt dem Ort', hart: false, ok: treffen.length === regel.length,
        ist: `${h.koerper.grundriss === 'ueberEck' ? 'über Eck' : 'durchgesteckt mit Nebenraumschicht'}: ${treffen.length} von ${regel.length} Wohnungen der Vollgeschosse${treffen.length < regel.length ? '; die übrigen im gewohnten Muster, weil das Muster des Orts weniger Zimmer oder Fläche brachte' : ''}`,
        soll: h.koerper.grundriss === 'ueberEck' ? 'Eckwohnungen über Eck, mittlere mit Nebenraumschicht an der Strasse' : 'Nebenräume zur Strasse, Wohnen und Zimmer zur Sonne', quelle: felsenrain, wo: h.name });
    }
  }
  return b;
}

const nass = (r: Raum) => r.art === 'bad' || r.art === 'dusche';
const ueberlappt = (a: Rechteck, b: Rechteck, rand = 0) => a.x0 < b.x1 + rand && a.x1 > b.x0 - rand && a.y0 < b.y1 + rand && a.y1 > b.y0 - rand;

/**
 * Nasszellen ohne Steigzone: über dem untersten Geschoss jede Nasszelle, die weder über einer Nasszelle des Geschosses
 * darunter liegt noch an einem Treppenhaus mit Schacht (±0.30 m) noch Wand an Wand mit einer, die es tut. Ergebnis: «Wohnung Raum».
 */
export function nasszellenVersetzt(haeuser: Haus[]): string[] {
  const aus: string[] = [];
  for (const h of haeuser) h.grundrisse.forEach((g, i) => {
    // Über einem Keller ohne Wohnungen (volumen.ts, am Hang) laufen die Leitungen frei unter der Decke.
    if (i === 0 || h.grundrisse[i - 1].geschoss.nurNebenraeume) return;
    const unten = h.grundrisse[i - 1].wohnungen.flatMap(w => w.raeume.filter(nass).flatMap(r => r.teile));
    const kerne = g.kerne.map(c => c.rahmen);
    for (const w of g.wohnungen) {
      const zellen = w.raeume.filter(nass), gut = new Set(zellen.filter(r => r.teile.some(t => unten.some(u => ueberlappt(t, u)) || kerne.some(k => ueberlappt(t, k, 0.3)))));
      // Ein WC Wand an Wand mit einem Bad an der Steigzone hängt an derselben.
      for (const r of zellen) if (!gut.has(r) && [...gut].some(o => o.teile.some(u => r.teile.some(t => ueberlappt(t, u, 0.15))))) gut.add(r);
      for (const r of zellen) if (!gut.has(r)) aus.push(`${w.nr} ${r.name}`);
    }
  });
  return aus;
}

/**
 * Fenster in einer Fassade, die auf einer Grenze ohne Abstand steht (geschlossene Bauweise, Quartiererhaltungszone).
 * Eine Grenzfassade ist eine Brandmauer (§ 290 Abs. 1 PBG); Öffnungen darin brauchen die Zustimmung des Nachbarn
 * (§ 289 Abs. 1 PBG), und er darf sie verbauen (Abs. 2). Der Grundriss setzt Fenster noch ohne diese Kenntnis: der
 * Befund sagt es, statt eine Belichtung zu zeigen, die es nicht gibt (Schöneggstrasse 18, 19. Dezember 2026).
 */
function grenzfassaden(v: Variante, haeuser: Haus[]): Befund[] {
  const an0 = v.baufeld.grenze.filter(g => g.abstand === 0 && g.art === 'nachbar');
  if (!an0.length) return [];
  const naheGrenze = (p: Punkt) => an0.some(g => {
    const dx = g.b[0] - g.a[0], dy = g.b[1] - g.a[1], l2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((p[0] - g.a[0]) * dx + (p[1] - g.a[1]) * dy) / l2));
    return Math.hypot(p[0] - g.a[0] - t * dx, p[1] - g.a[1] - t * dy) <= 0.6;
  });
  const treffer: string[] = [];
  for (const h of haeuser) {
    const k = h.koerper, { inLandesnetz } = achsen(k);
    const mitte: Record<Seite, Punkt> = { vorn: [k.laenge / 2, k.tiefe], hinten: [k.laenge / 2, 0], anfang: [0, k.tiefe / 2], ende: [k.laenge, k.tiefe / 2] };
    for (const seite of ['vorn', 'hinten', 'anfang', 'ende'] as Seite[]) {
      if (!naheGrenze(inLandesnetz(mitte[seite]))) continue;
      const n = h.grundrisse.reduce((s, g) => s + g.wohnungen.flatMap(w => w.raeume).flatMap(r => r.fenster).filter(f => f.seite === seite).length, 0);
      if (n) treffer.push(`${h.name}, Fassade ${seite}: ${n} Fenster`);
    }
  }
  return [{
    regel: 'Keine Fenster in der Grenzfassade', hart: false, ok: !treffer.length,
    ist: treffer.length ? `${treffer.join('; ')} auf der Grenze; der Plan belichtet Räume durch eine Brandmauer` : 'keine Fenster auf der Grenze',
    soll: 'Grenzfassade als Brandmauer ohne Öffnungen, Räume zur Strasse oder zum Hof belichtet',
    quelle: { art: 'Gesetz', text: '§ 289 Abs. 1 und § 290 Abs. 1 PBG ZH: Öffnungen in Grenzfassaden nur mit Bewilligung und Zustimmung des Nachbarn; an der Grenze eine Brandmauer' },
  }];
}
