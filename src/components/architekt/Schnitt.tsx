import { useEffect, useId, useMemo, useRef, useState, type ReactNode, type RefObject, type SVGProps } from 'react';
import { DACHRAND, hoechstesHaus, hoeheNachRecht, hoeheText, hoeheWoher } from '@/lib/architekt/projekt/hoehe';
import { erdarbeiten, erdText as erdWort, tiefWo } from '@/lib/architekt/projekt/gelaende-neu';
import type { Ort } from '@/lib/architekt/projekt/ort';
import { platzImDach } from '@/lib/architekt/projekt/zeile-bild';
import type { Flaeche } from '@/lib/architekt/geometrie';
import type { Bauprojekt } from '@/lib/architekt/projekt/typen';
import type { Baukoerper, Baurecht, Grenzstueck, Lage } from '@/lib/architekt/typen';
import {
  DACH_DICKE, SCHNITT_RAND, abschnitte, achseDurch, aufAchse, daecherImSchnitt, daecherInAnsicht, baulinienAufAchse, blickText, geschosseImSchnitt, grenzstueckBei, haeuserInAnsicht,
  hausZu, hoeheBei, huellenDach, jenseits, profilAmHaus, sperrAufAchse, type Achse, type Profil,
} from '@/components/architekt/schnitt-daten';

/**
 * Der Schnitt A–A, wie ihn ein Architekt zeichnet (18. Dezember, Julian:
 * «würde ein Architekt so eine billige Zeichnung machen»): quer durch das
 * ganze Grundstück, von Nachbar zu Nachbar.
 *
 *   - Geschnittene Decken und Aussenwände schwarz, die Räume weiss, das
 *     Untergeschoss im Erdreich. Andere Häuser der Variante, die hinter der
 *     Schnittebene stehen, dünn in Ansicht.
 *   - Das Gelände aus derselben Quelle wie Ansichten, Schnitt B–B und
 *     Axonometrie (`gelaendeAmHaus`): das neue ausgezogen, das gewachsene
 *     gestrichelt, Abgrabung und Aufschüttung mit Mass, an den Fassaden Koten.
 *   - Was das Recht zulässt, an jeder Fassade ab dem Gelände gemessen
 *     (§ 280 PBG alt: ab dem gewachsenen Boden; neu: ab dem massgebenden
 *     Terrain), dazu der Rücksprung des Attikas: alt das Profil unter 45°,
 *     neu die zurückversetzte Flucht (§ 275 Abs. 4 PBG).
 *   - Grenzen strichpunktiert, beschriftet mit dem, was dahinter liegt;
 *     Verkehrsbaulinie und Gewässerraum, wo die Linie sie quert.
 *   - Unten zwei Massketten: was gebaut ist (Grenze, Fassaden, Grenze) und
 *     was verlangt ist (Grenzabstand je Seite); rechts die Koten der Böden,
 *     ±0.00 mit Meereshöhe; ein Massstab.
 *
 * Nichts ist erfunden: Decken und Wände tragen die Stärken der Annahmen und
 * sagen es, das Gelände sagt, woher es kommt. ±0.00 ist die Kote der Studie,
 * nie im Bild neu gerechnet. Schrift und Linien sind auf jedem Gerät gleich
 * gross: das Bild misst seine Breite.
 */
const BREITE_VORAB = 326;
const LINKS = 6;
/** Platz rechts für die Koten. */
const RECHTS = 78;
/** Stärke der Decken, Meter (Annahme; die Studie rechnet mit 3.0 m von Boden zu Boden). */
export const DECKE = 0.3;
/** Kleiner wird der Schnitt nicht, Bildpunkte je Meter: darunter zeigt er einen Ausschnitt um die Häuser. */
const KLEINSTER_MASSSTAB = 5.5;
/** Schrift im Bild, Bildpunkte (DESIGN.md: Etiketten ab 11). */
const SCHRIFT = 11;
/** Breite eines Zeichens dieser Schrift, geschätzt, Bildpunkte. */
const ZEICHEN = 6.1;
/** Wie weit neben der Fassade das Mass der zulässigen Höhe steht, Bildpunkte. */
const HOEHE_NEBEN = 10;
/** Ein heller Saum um Schrift, die auf Linien liegt. */
const SAUM = { paintOrder: 'stroke' as const, stroke: 'hsl(var(--card))', strokeWidth: 3.5, strokeLinejoin: 'round' as const };

const de = (n: number, s = 1) => n.toLocaleString('de-CH', { maximumFractionDigits: s });
const m2s = (n: number) => (Math.abs(n) < 0.005 ? 0 : n).toFixed(2);
const kote = (n: number) => (Math.abs(n) < 0.005 ? '±0.00' : `${n > 0 ? '+' : '−'}${Math.abs(n).toFixed(2)}`);
const KURZ = (g: { art: string; name: string }) => (g.name.endsWith('Dachgeschoss') ? g.name.replace('Dachgeschoss', 'DG') : g.art === 'attika' ? 'Attika' : g.art === 'unter' ? (g.name.startsWith('Sockel') ? 'Sockel' : 'UG') : g.name === 'Erdgeschoss' ? 'EG' : g.name.replace('Obergeschoss', 'OG'));
const r2 = (n: number) => Math.round(n * 100) / 100;
const breiteVon = (t: string) => t.length * ZEICHEN;

/** Name eines Hauses wie im Bauprojekt und in der Volumenstudie: A, B, … (vorher hier 1, 2, …). */
export function hausBuchstabe(i: number): string { return 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[i] ?? String(i + 1); }

function T({ children, ...p }: SVGProps<SVGTextElement> & { children: ReactNode }) {
  return <text fontSize={SCHRIFT} {...p}>{children}</text>;
}

type LageImSchnitt = Pick<Lage, 'parzelle' | 'nachbarn' | 'boden' | 'baulinien' | 'sperrflaechen' | 'kanton'>;
type RechtImSchnitt = Pick<Baurecht, 'hoehe' | 'attikaRuecksprung' | 'fassung' | 'bauweise'>;
/** Fenster im Schnitt (Annahme): Brüstung und Sturz, Meter; im Dach steht keines. */
const BRUESTUNG = 0.9, STURZ = 0.2;

/** Bildpunkte (CSS, 96 je Zoll) je Meter bei einem Massstab 1:m auf Papier. */
export const pxJeMeter = (m: number) => (1000 / m) * (96 / 25.4);

export function Schnitt({ koerper, projekt = null, lage, grundstueck, recht, wand, grenze = [], dazu = [], gelaende = null, druck }: {
  /** Die Häuser der Variante; die Linie liegt quer durch das erste. */
  koerper: Baukoerper[];
  /** Das Bauprojekt zu diesen Häusern: daraus das Schrägdach, dasselbe wie in Ansicht und Grundriss. */
  projekt?: Pick<Bauprojekt, 'haeuser'> | null;
  lage: LageImSchnitt;
  grundstueck: Flaeche;
  recht: RechtImSchnitt;
  /** Stärke der Aussenwand, Meter (Annahme der Studie). */
  wand: number;
  /** Die Grenzstücke des Baufelds mit ihrem verlangten Abstand. */
  grenze?: Grenzstueck[];
  dazu?: string[];
  /** Das Gelände des Orts (`variante.ort.gelaende`), dasselbe wie in Ansichten und Axonometrie. */
  gelaende?: Ort['gelaende'];
  /**
   * Für den Druck: feste Breite in CSS-Bildpunkten und die erlaubten Massstäbe. Der Schnitt nimmt den
   * grössten, bei dem das Grundstück Platz hat, und schreibt ihn hin (Aui-Bericht, Blatt Schnitt A–A).
   * Schrift bleibt 11 px = 8.25 pt, weil das Bild auf Papier genau so breit steht.
   */
  druck?: { breite: number; massstaebe: number[] };
}) {
  const erstes = koerper[0];
  const achse = useMemo(() => (erstes ? achseDurch(erstes) : null), [erstes]);
  const stuecke = useMemo(() => (achse ? abschnitte(achse, grundstueck) : []), [achse, grundstueck]);
  const haupt = stuecke.find(([a, z]) => a <= 1e-6 && z >= -1e-6) ?? null;
  const von = (haupt?.[0] ?? -(erstes?.tiefe ?? 10)) - SCHNITT_RAND, bis = (haupt?.[1] ?? (erstes?.tiefe ?? 10)) + SCHNITT_RAND;

  // Abgraben und Aufschütten stehen am Haus des Projekts (gelaende-neu.ts).
  const profil = useMemo(() => (achse ? profilAmHaus(achse, lage, hausZu(projekt, erstes)?.haus.koerper ?? erstes, gelaende, von, bis, erstes.geschosse.flatMap(g => abschnitte(achse, g.umriss).flat())) : null), [achse, lage, projekt, erstes, gelaende, von, bis]);

  const bild = useRef<SVGSVGElement>(null);
  const [b, setB] = useState(druck?.breite ?? BREITE_VORAB);
  useEffect(() => {
    const el = bild.current;
    if (druck || !el || typeof ResizeObserver === 'undefined') return;
    const messen = () => { const w = el.getBoundingClientRect().width; if (w > 0) setB(v => (Math.abs(v - w) < 0.5 ? v : w)); };
    messen();
    const ro = new ResizeObserver(messen);
    ro.observe(el);
    return () => ro.disconnect();
  }, [druck]);
  const id = `s${useId().replace(/:/g, '')}`;

  if (!erstes || !achse) return null;
  return <Zeichnung {...{ koerper, projekt, lage, recht, wand, grenze, dazu, achse, stuecke, haupt, von, bis, profil, gelaendeOrt: gelaende, b, bild, id, massstaebe: druck?.massstaebe }} />;
}

function Zeichnung({ koerper, projekt, lage, recht, wand, grenze, dazu, achse, stuecke, haupt, von, bis, profil, gelaendeOrt, b, bild, id, massstaebe }: {
  koerper: Baukoerper[]; projekt: Pick<Bauprojekt, 'haeuser'> | null; lage: LageImSchnitt; recht: RechtImSchnitt; wand: number; grenze: Grenzstueck[]; dazu: string[];
  achse: Achse; stuecke: [number, number][]; haupt: [number, number] | null; von: number; bis: number;
  profil: Profil | null; gelaendeOrt: Ort['gelaende']; b: number; bild: RefObject<SVGSVGElement>; id: string; massstaebe?: number[];
}) {
  const erstes = koerper[0];

  // ±0.00 ist der Erdgeschossboden des ersten Hauses, wie ihn die Studie setzt (volumen.ts), in jeder Zeichnung derselbe.
  const eigeneRoh = geschosseImSchnitt(achse, [erstes]);
  const null0 = erstes.kote;
  const relativ = (p: Profil['punkte'] | undefined) => (p && null0 != null ? p.map(q => ({ t: q.t, z: q.z - null0 })) : null);
  const gelaende = relativ(profil?.punkte), gewachsen = relativ(profil?.gewachsen);
  const zBei = (t: number) => (gelaende ? hoeheBei(gelaende, t) : 0);
  // Nach Recht zählt das gewachsene Gelände, nicht das neue.
  const zGewachsen = (t: number) => (gewachsen ? hoeheBei(gewachsen, t) : 0);
  // Jedes weitere Haus steht auf seiner Kote.
  const versatz = (k: Baukoerper): number => (k.kote != null && null0 != null ? k.kote - null0 : 0);
  const teile = geschosseImSchnitt(achse, koerper, versatz);
  if (!teile.length) return null;
  const ansicht = haeuserInAnsicht(achse, koerper, versatz);
  // Schrägdächer nach den Nachbarn, aus dem Dachmodell der Ansichten.
  const daecher = daecherImSchnitt(achse, koerper, projekt, versatz, wand);
  const dachAnsicht = daecherInAnsicht(achse, koerper, projekt, ansicht.map(h => h.index), versatz, wand);
  const dach0 = daecher.find(d => d.index === 0) ?? null;

  // Das erste Haus auf der Linie: Fassaden, Traufe, Attika.
  const eigene = teile.slice(0, eigeneRoh.length);
  const voll = eigene.filter(g => g.art === 'voll');
  const attika = eigene.find(g => g.art === 'attika' && !g.unterDach) ?? null;
  const hausVon = Math.min(...voll.map(g => g.von)), hausBis = Math.max(...voll.map(g => g.bis));
  // Quartiererhaltungszonen: das Schrägdach der Hülle (huelle-q.ts), je Haus.
  const huellen = koerper.map(h => huellenDach(achse, h, versatz(h))).filter((d): d is NonNullable<typeof d> => !!d);
  // Die Fassade reicht unter dem Schrägdach mit dem Kniestock bis zur Traufe.
  const traufe = erstes.dach ? erstes.dach.traufe : dach0 ? Math.max(...dach0.traufe) : Math.max(...voll.map(g => g.z1));
  const dach = dach0 ? dach0.first : Math.max(...eigene.map(g => g.z1));
  // Dachrand des Flachdachs, wie Ansichten und Schnitt B–B ihn zeichnen: über jedem Geschoss, auf dem Dach liegt.
  const raender = koerper.filter(k => !k.schraegdach && !k.dach).flatMap(k => {
    const gs = geschosseImSchnitt(achse, [k], versatz).filter(g => g.art !== 'unter');
    return gs.flatMap(g => [[g.von, g.von + 0.2], [g.bis - 0.2, g.bis]].filter(([a, z]) => !gs.some(o => o.z0 >= g.z1 - 0.01 && o.von < z - 0.01 && o.bis > a + 0.01)).map(([a, z]) => ({ a, z, unten: g.z1, oben: g.z1 + DACHRAND })));
  });
  const hoehe = recht.hoehe && erstes.hoeheMax ? { ...recht.hoehe, ...erstes.hoeheMax } : recht.hoehe;
  const gesamt = hoehe?.name === 'Gesamthöhe';
  // Wo die Linie durch ein Haus geht (über alle Geschosse), Abschnitte zusammengelegt.
  const haeuserAufLinie: [number, number][] = [];
  for (const [a, z] of teile.map(g => [g.von, g.bis] as [number, number]).sort((p, q) => p[0] - q[0])) {
    const v = haeuserAufLinie[haeuserAufLinie.length - 1];
    if (v && a <= v[1] + 0.05) v[1] = Math.max(v[1], z); else haeuserAufLinie.push([a, z]);
  }
  // Steht ein anderes Haus der Figur daran, liegt die Fassade erst an dessen Ende: an der Fuge gibt es weder Gelände noch
  // Höhe (Winkel in Maur: das Mass stand mitten im Flügel).
  const [anfang, ende] = haeuserAufLinie.find(([a, z]) => a <= hausVon + 1e-6 && z >= hausBis - 1e-6) ?? [hausVon, hausBis];
  const rechtHier = { ...recht, kanton: lage.kanton };
  /** Bis wohin die Höhe des Hauses zählt, das an dieser Stelle der Linie steht (hoehe.ts): an der Giebelseite die Traufe, nicht der First. */
  const obenAn = (t: number) => {
    const i = Math.max(0, koerper.findIndex(k => geschosseImSchnitt(achse, [k], versatz).some(g => g.art === 'voll' && Math.min(Math.abs(g.von - t), Math.abs(g.bis - t)) < 0.02)));
    return (hoeheNachRecht(koerper[i], hausZu(projekt, koerper[i])?.haus ?? null, gelaendeOrt, rechtHier)?.oben ?? 0) + versatz(koerper[i]);
  };
  const fassaden = [{ t: anfang, s: -1 as const, z: zGewachsen(anfang), neu: zBei(anfang) }, { t: ende, s: 1 as const, z: zGewachsen(ende), neu: zBei(ende) }];
  // Gemessen ab dem Gelände an der Fassade bis zur Traufe; die Gesamthöhe bis zum höchsten Punkt.
  const gemessen = fassaden.map(f => obenAn(f.t) - f.z);
  // Die Linie schneidet das Haus nur in der Mitte: das Mass nach Recht gilt an der tiefsten Stelle rundum (hoehe.ts),
  // dieselbe Zahl wie in der Prüfliste.
  const mass = hoechstesHaus(koerper, projekt, gelaendeOrt, rechtHier);
  // Die Höhe aus den Baulinien misst ab der Strasse (§ 280 Abs. 2 PBG), die der Zone ab dem Boden an der Fassade: die tiefere gilt.
  const niveau = erstes.hoeheMax?.niveau;
  const zulBei = (z: number) => (niveau != null && recht.hoehe && erstes.hoeheMax ? Math.min(z + recht.hoehe.wert, niveau + erstes.hoeheMax.wert) : z + (hoehe?.wert ?? 0));
  const ueberZul = fassaden.map((f, i) => gemessen[i] + f.z - zulBei(f.z));
  const zuHoch = hoehe ? fassaden.map((f, i) => ({ ...f, um: ueberZul[i] })).filter(f => f.um > 0.005) : [];

  const hang = Math.abs(fassaden[1].z - fassaden[0].z);

  // ---- Massstab und Ausschnitt
  const platz = b - LINKS - RECHTS;
  const hausA = Math.min(...teile.map(g => g.von)) - 5, hausB = Math.max(...teile.map(g => g.bis)) + 5;
  let w0 = von, w1 = bis;
  if (platz / (bis - von) < KLEINSTER_MASSSTAB) {
    // Ist das Grundstück so breit, dass das Haus klein würde: ein Ausschnitt um die Häuser, das Gelände abgebrochen
    // (Neubrunnenstrasse 15 mit 2797: 133 m auf 240 Bildpunkten, das Haus wäre 27 Bildpunkte breit).
    const breit = Math.max(platz / KLEINSTER_MASSSTAB, hausB - hausA), mitte = (hausA + hausB) / 2;
    w1 = Math.min(bis, Math.max(von, mitte - breit / 2) + breit);
    w0 = Math.max(von, w1 - breit);
  }
  // Im Druck ein runder Massstab: der feinste, bei dem der Ausschnitt Platz hat; sonst der gröbste mit Ausschnitt.
  const massstab = massstaebe?.length ? ([...massstaebe].sort((a, c) => a - c).find(m => (w1 - w0) * pxJeMeter(m) <= platz) ?? Math.max(...massstaebe)) : null;
  if (massstab != null && (w1 - w0) * pxJeMeter(massstab) > platz) {
    const breit = platz / pxJeMeter(massstab), mitte = (hausA + hausB) / 2;
    w1 = Math.min(bis, Math.max(von, mitte - breit / 2) + breit);
    w0 = Math.max(von, w1 - breit);
  }
  const k = massstab != null ? pxJeMeter(massstab) : Math.min(platz / (w1 - w0), 16);
  const imBild = (t: number) => t >= w0 - 1e-6 && t <= w1 + 1e-6;
  const zs = [...teile.map(g => g.z1), ...raender.map(r => r.oben), ...huellen.flatMap(d => d.aussen.map(q => q[1])), ...ansicht.flatMap(h => h.geschosse.map(g => g.z1)), ...daecher.map(d => d.first), ...dachAnsicht.flatMap(p => p.map(q => q[1])), ...[...(gelaende ?? []), ...(gewachsen ?? [])].filter(p => imBild(p.t)).map(p => p.z)];
  const zulOben = hoehe ? Math.max(...fassaden.map(f => zulBei(f.z))) : 0;
  const oben = Math.max(...zs, zulOben, 0) + 2.4;
  const tiefster = Math.min(...teile.map(g => g.z0 - DECKE), ...[...(gelaende ?? []), ...(gewachsen ?? [])].filter(p => imBild(p.t)).map(p => p.z), 0);
  const erdeBis = tiefster - 1.2;
  const x = (t: number) => LINKS + (t - w0) * k;
  const y = (z: number) => (oben - z) * k;
  const rechts = x(w1);
  const P = (t: number, z: number) => `${r2(x(t))},${r2(y(z))}`;
  const gelaendePfad = gelaende ? `M${gelaende.map(p => P(p.t, p.z)).join('L')}` : `M${P(w0, 0)}L${P(w1, 0)}`;
  const gewachsenPfad = gewachsen ? `M${gewachsen.map(p => P(p.t, p.z)).join('L')}` : gelaendePfad;
  const gelaendeVon = gelaende ? gelaende[0].t : w0, gelaendeBis = gelaende ? gelaende[gelaende.length - 1].t : w1;

  // Abgrabung und Aufschüttung neben dem Haus, je Seite das grösste Mass.
  const paare = (gelaende ?? []).map(p => [p.t, p.z] as [number, number]), paareG = (gewachsen ?? []).map(p => [p.t, p.z] as [number, number]);
  // Nie in einem anderen Haus, das die Linie quert: dort ist kein Gelände (Abnahme 25. Dezember, Winterthur: ein Mass mitten im EG).
  const draussen = (t: number) => imBild(t) && !haeuserAufLinie.some(([a, z]) => t > a + 0.01 && t < z - 0.01);
  const kErde = hausZu(projekt, erstes)?.haus.koerper ?? erstes, wo = paare.map(([t]) => tiefWo(kErde, aufAchse(achse, t)));
  const erde = [erdarbeiten(paare, paareG, t => draussen(t) && t <= anfang + 1e-6, wo), erdarbeiten(paare, paareG, t => draussen(t) && t >= ende - 1e-6, wo)].flatMap((x, i) => x.map(q => ({ ...q, s: i ? 1 : -1 })));

  // ---- Grenzen: jedes Ende eines Abschnitts des Grundstücks. Was dahinter liegt, in der Mitte der Lücke: an der
  // Kehlhofstrasse tritt die Linie für einen Meter aus dem Grundstück und wieder hinein.
  const grenzen = stuecke.flatMap(([a, z]) => [a, z]).filter(t => t >= von - 1e-6 && t <= bis + 1e-6);
  const hinter = (t: number, i: number): string | null => {
    const naechste = grenzen.filter(g => (i % 2 === 0 ? g < t - 1e-6 : g > t + 1e-6));
    const ziel = naechste.length ? (i % 2 === 0 ? (t + Math.max(...naechste)) / 2 : (t + Math.min(...naechste)) / 2) : t + (i % 2 === 0 ? -1 : 1);
    return jenseits(achse, lage, ziel, dazu);
  };
  const baulinien = baulinienAufAchse(achse, lage, von, bis);
  const gewaesserraum = sperrAufAchse(achse, lage, w0, w1);

  const yBasis = (oben - erdeBis) * k;

  // ---- Schriften, die sich nicht überdecken dürfen (Abnahme 25. Dezember: «Aufschüttung» lag auf «Baulinie» und auf der
  // Kote des Geländes). Erst stehen die festen (Koten des Geländes, Höhe nach Recht, Grenzen), dann sucht sich jede weitere Platz.
  type Feld = [number, number, number, number];
  const belegt: Feld[] = [];
  const passt = (f: Feld) => !belegt.some(b2 => f[0] < b2[2] && f[2] > b2[0] && f[1] < b2[3] && f[3] > b2[1]);
  /** Feld einer senkrechten Schrift ab dem Punkt (tx, ty) nach oben; links oder rechts der Linie. */
  const senkrecht = (tx: number, ty: number, text: string, links: boolean): Feld => [links ? tx - SCHRIFT : tx, ty - breiteVon(text), links ? tx : tx + SCHRIFT, ty];
  if (gelaende) for (const f of fassaden) { const tx = x(f.t) + f.s * 6, br = breiteVon(kote(f.neu)), ty = y(f.neu) + 4; belegt.push([f.s < 0 ? tx - br : tx, ty - 9, f.s < 0 ? tx : tx + br, ty + SCHRIFT]); }
  if (hoehe) for (const [i, f] of fassaden.entries()) { const zul = zulBei(f.z), xm = x(f.t) + f.s * HOEHE_NEBEN, l = `${hoehe.name} ${m2s(zul - f.z)}`, pl = (zul - f.z) * k - 6, t = breiteVon(l) <= pl ? l : m2s(zul - f.z); belegt.push([xm - 3, y(zul), xm + 3, y(f.z)]); if (breiteVon(t) <= pl) belegt.push(senkrecht(xm + f.s * 3, y((f.z + zul) / 2) + breiteVon(t) / 2, t, fassaden[i].s < 0)); }
  const grenzText = grenzen.map((t, i) => {
    if (!imBild(t)) return null;
    const ziel = hinter(t, i), aussen = i % 2 === 0 ? -1 : 1, z0 = zBei(t), raum = (oben - 0.5 - z0) * k - 6, kurz = ziel?.replace(/^Parzelle /, '') ?? null, tx = x(t) + aussen * 4;
    for (const text of [ziel, kurz]) for (let ty = y(z0) - 4; text && ty - breiteVon(text) >= y(z0) - 4 - raum; ty -= 6) { const f = senkrecht(tx, ty, text, aussen < 0); if (passt(f)) { belegt.push(f); return { text, tx, ty, aussen }; } }
    return null;
  });
  const linienText = baulinien.map(t => {
    // Rechts an der Linie: links steht oft das Mass der zulässigen Höhe neben der Fassade.
    for (const s of [1, -1]) for (let ty = y(zBei(t) + 0.6); ty - breiteVon('Baulinie') >= 0; ty -= 6) { const tx = x(t) + s * 3, f = senkrecht(tx, ty, 'Baulinie', s < 0); if (passt(f)) { belegt.push(f); return { t, tx, ty, s }; } }
    return { t, tx: null, ty: 0, s: 1 };
  });
  const erdText = erde.map(q => {
    const text = erdWort(q), br = breiteVon(text), xm = x(q.u) + q.s * 3, o = Math.min(y(q.gewachsen), y(q.neu)) - 5, u = Math.max(y(q.gewachsen), y(q.neu)) + SCHRIFT + 3;
    for (const n of [0, 1, 2, 3, 4]) for (const ty of [u + n * 7, o - n * 7]) for (const s of [q.s, -q.s]) {
      const a = s < 0 ? xm - 5 - br : xm + 5, f: Feld = [a, ty - SCHRIFT, a + br, ty + 2];
      if (a < 2 || a + br > rechts || ty > yBasis - 2 || haeuserAufLinie.some(([p, z]) => a < x(z) && a + br > x(p)) || !passt(f)) continue;
      belegt.push(f); return { ...q, text, tx: a, ty };
    }
    return { ...q, text, tx: null, ty: 0 };
  });

  // ---- Über dem obersten Dachgeschoss bleibt bis zum First ein Estrich: ein leerer Raum ohne Namen ist im Schnitt keiner.
  const estrich = huellen.flatMap(d => {
    const boden = Math.max(...teile.filter(g => g.unterDach && g.von >= d.von - 1e-6 && g.bis <= d.bis + 1e-6).map(g => g.z1)), hoch = Math.max(...d.innen.map(q => q[1]));
    if (!Number.isFinite(boden) || hoch - boden < 0.5) return [];
    return [{ ort: platzImDach([...d.aussen, ...d.innen].map(([t, z]): [number, number] => [t, -z]), boden, (breiteVon('Estrich') + 4) / k, SCHRIFT / k) }];
  });

  // ---- Koten der Böden des ersten Hauses; stehen zwei näher als eine Zeile, bleibt die untere. ±0.00 bleibt immer
  // (mit der Meereshöhe darunter), darum hat die nächste darüber zwei Zeilen Abstand.
  // Unter dem Schrägdach der Stadthäuser reicht das oberste Geschoss bis zum First des ganzen Dachs; die Linie trifft es oft tiefer. Die
  // Kote steht am First, den der Schnitt zeichnet, ein Dachboden nur, wo er gezeichnet ist.
  const eigenesDach = huellenDach(achse, erstes, versatz(erstes)), firstHier = eigenesDach ? Math.max(...eigenesDach.aussen.map(q => q[1])) : null;
  const koten: number[] = [];
  for (const z of [...new Set([...eigene.flatMap(g => g.unterDach && firstHier != null ? [g.z0, g.z1].filter(q => q < firstHier - 0.3) : [g.z0, !dach0 && !erstes.dach && g.z1 > dach - 0.01 ? g.z1 + DACHRAND : g.z1]), ...(dach0 ? [traufe, dach0.first] : erstes.dach ? [traufe, ...(firstHier != null ? [firstHier] : [])] : [])].map(r2))].sort((p, q) => p - q)) {
    const vorher = koten[koten.length - 1];
    const noetig = vorher != null && Math.abs(vorher) < 0.005 ? 26 : 13;
    if (Math.abs(z) < 0.005) { while (koten.length && (0 - koten[koten.length - 1]) * k < 13) koten.pop(); koten.push(z); continue; }
    if (vorher != null && (z - vorher) * k < noetig) {
      // Der First des Stadthauses bleibt immer: steht der Boden darunter zu nah, weicht der.
      if (firstHier == null || z !== r2(firstHier) || Math.abs(vorher) < 0.005) continue;
      koten.pop();
    }
    koten.push(z);
  }

  // ---- Massketten. Oben, was gebaut ist; unten, was verlangt ist.
  const yIst = yBasis + 18;
  const punkte = [...(haupt ? [haupt[0]] : []), ...[...new Set(teile.filter(g => g.art !== 'attika' && g.von >= anfang - 0.01 && g.bis <= ende + 0.01).flatMap(g => [r2(g.von), r2(g.bis)]))].sort((p, q) => p - q).filter((t, i, l) => i === 0 || t - l[i - 1] > 0.05), ...(haupt ? [haupt[1]] : [])];
  const kette = punkte.map(t => Math.min(w1, Math.max(w0, t)));
  const offen = punkte.map(t => !imBild(t));
  const unterKette = kette.slice(1).some((t, i) => offen[i] || offen[i + 1] || (t - kette[i]) * k < breiteVon(m2s(punkte[i + 1] - punkte[i])) + 4);
  // Je Seite der verlangte Abstand: das Grenzstück, das an der Grenze liegt. An einer Baulinie gilt sie, nicht ein Abstand.
  const verlangt = haupt ? [{ t: haupt[0], s: 1 }, { t: haupt[1], s: -1 }].map(({ t, s }) => {
    const g = grenzstueckBei(achse, grenze, t);
    return g && !g.baulinie && g.abstand > 0 && imBild(t) ? { t, s, abstand: g.abstand } : null;
  }).filter((v): v is NonNullable<typeof v> => !!v) : [];
  const yVerlangt = yIst + (unterKette ? 40 : 30);
  const yMassstab = (verlangt.length ? yVerlangt : yIst + (unterKette ? 12 : 0)) + 30;
  const H = yMassstab + 14;
  const zehn = (platz / k) / 3 >= 10 ? 10 : 5;

  return (
    <figure className="space-y-2">
      <svg ref={bild} data-massstab={massstab ?? undefined} role="img" aria-label={`Schnitt A–A quer durch das Grundstück, ${blickText(achse.blick)}`} viewBox={`0 0 ${r2(b)} ${r2(H)}`}
           className="block w-full text-foreground" style={{ aspectRatio: `${r2(b)} / ${r2(H)}` }}>
        <defs>
          <pattern id={`${id}-erde`} width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1={0} y1={0} x2={0} y2={6} className="stroke-foreground/35" strokeWidth={0.75} />
          </pattern>
          <clipPath id={`${id}-aus`}><rect x={x(w0)} y={0} width={(w1 - w0) * k} height={yBasis + 1} /></clipPath>
          <mask id={`${id}-frei`}>
            <rect x={0} y={0} width={b} height={H} fill="white" />
            {haeuserAufLinie.map(([a, z], i) => <rect key={i} x={x(a)} y={0} width={(z - a) * k} height={H} fill="black" />)}
          </mask>
          <clipPath id={`${id}-haus`}>{haeuserAufLinie.map(([a, z], i) => <rect key={i} x={x(a)} y={0} width={(z - a) * k} height={H} />)}</clipPath>
        </defs>

        <g clipPath={`url(#${id}-aus)`}>
          {/* Gewässerraum: wo die Linie ihn quert, über dem Gelände hinterlegt wie im Lageplan. */}
          {gewaesserraum.map(([a, z], i) => {
            const m = (a + z) / 2, tx = x(m), ty = y(zBei(m)) - 4;
            return (
              <g key={`gw${i}`} data-teil="gewaesserraum">
                <rect x={x(a)} y={y(oben - 0.4)} width={(z - a) * k} height={Math.max(0, y(zBei(m)) - y(oben - 0.4))} fill="rgb(47 128 237 / 0.10)" />
                {[a, z].map(t => <line key={t} x1={x(t)} y1={y(oben - 0.4)} x2={x(t)} y2={y(zBei(t))} stroke="rgb(47 128 237 / 0.7)" strokeWidth={1} strokeDasharray="2 3" />)}
                {(z - a) * k >= SCHRIFT + 4 && <T x={tx} y={ty} transform={`rotate(-90 ${r2(tx)} ${r2(ty)})`} dominantBaseline="central" fill="rgb(47 128 237)">{lage.sperrflaechen.some(s => s.art === 'zone') ? 'Uferschutzzone' : 'Gewässerraum'}</T>}
              </g>
            );
          })}

          {/* Erdreich unter dem Gelände, schraffiert. */}
          <path data-teil="erdreich" d={`${gelaendePfad}L${P(gelaendeBis, erdeBis)}L${P(gelaendeVon, erdeBis)}Z`} fill={`url(#${id}-erde)`} />

          {/* Häuser hinter der Schnittebene: in Ansicht, dünn, ohne Füllung. */}
          {ansicht.map(h => (
            <g key={`an${h.index}`} data-teil="ansicht" fill="none" className="stroke-foreground/55" strokeWidth={0.75}>
              {h.geschosse.map((g, i) => <rect key={i} x={x(g.von)} y={y(g.z1)} width={(g.bis - g.von) * k} height={(g.z1 - g.z0) * k} />)}
            </g>
          ))}
          {dachAnsicht.map((p, i) => <path key={`da${i}`} data-teil="dach-ansicht" d={`M${p.map(q => P(q[0], q[1])).join('L')}Z`} fill="none" className="stroke-foreground/55" strokeWidth={0.75} />)}

          {/* Das neue Gelände ausserhalb der Häuser durchgezogen. */}
          <path data-teil="boden" d={gelaendePfad} fill="none" className="stroke-foreground" strokeWidth={1.5} strokeLinejoin="round" mask={`url(#${id}-frei)`} />

          {/* Die Räume weiss, dann was geschnitten ist schwarz: Decke unter jedem Boden, Decke über jedem Geschoss, Aussenwände. */}
          {huellen.map((d, i) => <path key={`dr${i}`} d={`M${d.aussen.map(p => P(p[0], p[1])).join('L')}L${P(d.bis, d.fuss)}L${P(d.von, d.fuss)}Z`} className="fill-card" />)}
          {teile.map((g, i) => !g.unterDach && <rect key={`r${i}`} data-teil={g.art} x={x(g.von)} y={y(g.z1)} width={(g.bis - g.von) * k} height={(g.z1 - g.z0) * k} className="fill-card" />)}
          <g data-teil="geschnitten" className="fill-foreground">
            {teile.flatMap((g, i) => {
              if (g.unterDach) {
                // Der Boden des zweiten Dachgeschosses, so weit der Raum unter der Schräge reicht; der des ersten ist die Decke darunter.
                const d = huellen.find(q => g.von >= q.von - 1e-6 && g.bis <= q.bis + 1e-6);
                // Über dem obersten Dachgeschoss ebenso eine Decke, wo bis zum Dach noch ein Estrich bleibt.
                return [g.z0, g.z1].flatMap((z, j) => {
                  const im = d?.innen.filter(p => p[1] >= z - DECKE) ?? [];
                  return d && im.length && z > d.fuss + 0.1 && (j === 0 || z < Math.max(...im.map(p => p[1])) - 0.1) ? [<rect key={`b${i}${j}`} data-teil="dachboden" x={x(im[0][0])} y={y(z)} width={(im[im.length - 1][0] - im[0][0]) * k} height={DECKE * k} />] : [];
                });
              }
              const w = Math.min(wand, (g.bis - g.von) / 2);
              return [
                <rect key={`b${i}`} x={x(g.von)} y={y(g.z0)} width={(g.bis - g.von) * k} height={DECKE * k} />,
                <rect key={`d${i}`} x={x(g.von)} y={y(g.z1)} width={(g.bis - g.von) * k} height={DECKE * k} />,
                <rect key={`l${i}`} x={x(g.von)} y={y(g.z1)} width={w * k} height={(g.z1 - g.z0) * k} />,
                <rect key={`w${i}`} x={x(g.bis - w)} y={y(g.z1)} width={w * k} height={(g.z1 - g.z0) * k} />,
              ];
            })}
            {/* Das Schrägdach: aussen das Profil, das § 281 PBG zulässt, innen um die Stärke des Dachs tiefer; dazu die Kniestöcke. */}
            {huellen.map((d, i) => (
              <g key={`da${i}`} data-teil="schraegdach">
                <path d={`M${d.aussen.map(p => P(p[0], p[1])).join('L')}L${[...d.innen].reverse().map(p => P(p[0], Math.max(d.fuss, p[1]))).join('L')}Z`} />
                {/* Zwischen zwei verschieden hohen Dächern die Wand: ohne sie klaffte der Schnitt (Q23). */}
                {d.waende.map(w => <rect key={`dw${w.t}`} data-teil="dachwand" x={x(w.hoch > 0 ? w.t : w.t - 0.3)} y={y(w.oben)} width={0.3 * k} height={(w.oben - w.unten + 0.5) * k} />)}
                {[[d.von, d.von + wand], [d.bis - wand, d.bis]].map(([a, z]) => {
                  const o = Math.max(d.fuss, Math.min(...d.aussen.filter(p => p[0] >= a - 1e-6 && p[0] <= z + 1e-6).map(p => p[1])));
                  return <rect key={a} x={x(a)} y={y(o)} width={(z - a) * k} height={(o - d.fuss) * k} />;
                })}
              </g>
            ))}
          </g>
          {/* Quartiererhaltungszonen: Fenster in den Fassaden der Vollgeschosse, die Öffnung mit Glas; an einer Brandmauer und wo ein Haus
              angebaut ist keines. Sonst nicht: die Fenster des Projekts sind raumhoch oder gar nicht dort (aussenplatz.ts). */}
          <g data-teil="fenster">
            {recht.bauweise && teile.flatMap((g, i) => {
              const w = Math.min(wand, (g.bis - g.von) / 2), z0 = g.z0 + BRUESTUNG, z1 = g.z1 - DECKE - STURZ;
              if (g.art !== 'voll' || (z1 - z0) * k < 3) return [];
              return [{ t: g.von, a: g.von }, { t: g.bis, a: g.bis - w }].filter(e => { const s = grenzstueckBei(achse, grenze, e.t); return !(s?.art === 'nachbar' && s.abstand === 0) && !teile.some(o => o !== g && o.z1 > z0 && o.z0 < z1 && (Math.abs(o.von - e.t) < 0.3 && e.t === g.bis || Math.abs(o.bis - e.t) < 0.3 && e.t === g.von)); }).map(e => (
                <g key={`f${i}${e.t}`}>
                  <rect x={x(e.a)} y={y(z1)} width={w * k} height={(z1 - z0) * k} className="fill-card" />
                  <line x1={x(e.a + w / 2)} y1={y(z1)} x2={x(e.a + w / 2)} y2={y(z0)} className="stroke-foreground" strokeWidth={0.75} />
                </g>
              ));
            })}
          </g>
          {teile.map((g, i) => (g.z1 - g.z0 - DECKE) * k >= SCHRIFT + 3 && (g.bis - g.von - (g.unterDach ? 0 : 2 * wand)) * k >= breiteVon(KURZ(g)) + (g.unterDach ? 0 : 6) && (
            <T key={`t${i}`} x={x((g.von + g.bis) / 2)} y={y((g.z0 + g.z1 - DECKE) / 2)} textAnchor="middle" dominantBaseline="central" className="fill-muted-foreground">{KURZ(g)}</T>
          ))}
          {estrich.map((e, i) => e.ort && <T key={`es${i}`} data-teil="estrich" x={x(e.ort.x)} y={y(e.ort.z)} textAnchor="middle" className="fill-muted-foreground">Estrich</T>)}
          {raender.map((r, i) => <rect key={`dr${i}`} data-teil="dachrand" x={x(r.a)} y={y(r.oben)} width={(r.z - r.a) * k} height={(r.oben - r.unten) * k} className="fill-foreground" />)}
          {/* Schrägdach geschnitten: Dachraum weiss, Dachfläche als Band, Kniestock und Abseiten; dasselbe Dach wie in den Ansichten. */}
          {daecher.map(d => {
            const unten = d.oben.map(q => ({ t: q.t, z: q.z - DACH_DICKE }));
            const zu = (t: number) => { const i = Math.max(1, unten.findIndex(q => q.t >= t)); const p = unten[i - 1], q = unten[i]; return p.z + ((q.z - p.z) * (t - p.t)) / (q.t - p.t || 1); };
            const innen = [d.von, ...unten.map(q => q.t).filter(t => t > d.von + 1e-6 && t < d.bis - 1e-6), d.bis].map(t => P(t, Math.max(d.boden, zu(t) + DACH_DICKE / 2)));
            const w = Math.min(wand, (d.bis - d.von) / 2), name = d.bewohnt ? 'DG' : 'Estrich', m = (d.von + d.bis) / 2;
            return (
              <g key={`dach${d.index}`} data-teil="dach">
                <path d={`M${P(d.von, d.boden)}L${innen.join('L')}L${P(d.bis, d.boden)}Z`} className="fill-card" />
                {[[d.von, d.von + w], [d.bis - w, d.bis]].map(([a, z]) => <path key={a} data-teil="kniestock" d={`M${P(a, d.boden)}L${P(a, Math.max(d.boden, zu(a) + 0.05))}L${P(z, Math.max(d.boden, zu(z) + 0.05))}L${P(z, d.boden)}Z`} className="fill-foreground" />)}
                <path data-teil="dachflaeche" d={`M${d.oben.map(q => P(q.t, q.z)).join('L')}L${[...unten].reverse().map(q => P(q.t, q.z)).join('L')}Z`} className="fill-foreground" />
                {d.abseiten.map(t => <line key={t} data-teil="abseite" x1={x(t)} y1={y(d.boden)} x2={x(t)} y2={y(zu(t))} className="stroke-foreground/60" strokeWidth={Math.max(1, 0.1 * k)} />)}
                {(zu(m) - d.boden) * k >= SCHRIFT + 3 && <T x={x(m)} y={y((d.boden + zu(m)) / 2)} textAnchor="middle" dominantBaseline="central" className="fill-muted-foreground">{name}</T>}
              </g>
            );
          })}
          {/* Das gewachsene Gelände, gestrichelt, unter dem Haus und wo abgegraben oder aufgeschüttet wird. */}
          <path data-teil="gewachsen" d={gewachsenPfad} fill="none" className="stroke-foreground/70" strokeWidth={0.75} strokeDasharray="3 2" />

          {/* Grenzen strichpunktiert; was dahinter liegt, senkrecht aussen an der Linie. */}
          {grenzen.map((t, i) => {
            if (!imBild(t)) return null;
            const g = grenzText[i];
            return (
              <g key={`g${i}`} data-teil="grenze">
                <line x1={x(t)} y1={y(oben - 0.5)} x2={x(t)} y2={y(erdeBis)} className="stroke-foreground/70" strokeWidth={0.75} strokeDasharray="8 2 1.5 2" />
                {g && <T x={g.tx} y={g.ty} transform={`rotate(-90 ${r2(g.tx)} ${r2(g.ty)})`} dominantBaseline={g.aussen < 0 ? 'auto' : 'hanging'} className="fill-muted-foreground" {...SAUM}>{g.text}</T>}
              </g>
            );
          })}
          {linienText.map(({ t, tx, ty, s }) => (
              <g key={`bl${t}`} data-teil="baulinie">
                <line x1={x(t)} y1={y(oben - 1.4)} x2={x(t)} y2={y(erdeBis)} className="stroke-destructive" strokeWidth={1} strokeDasharray="6 4" />
                {/* Senkrecht an der Linie, wie im Plan: so kreuzt sie keine andere Beschriftung. */}
                {tx != null && <T x={tx} y={ty} transform={`rotate(-90 ${r2(tx)} ${r2(ty)})`} dominantBaseline={s < 0 ? 'auto' : 'hanging'} className="fill-destructive" {...SAUM}>Baulinie</T>}
              </g>
          ))}
          {/* Was das Recht zulässt, an jeder Fassade ab dem Gelände dort: ein Mass senkrecht neben der Fassade bis zur
              zulässigen Höhe, dort ein kurzer Strich nach aussen. Wird es überschritten, rot. */}
          {hoehe && fassaden.map((f, i) => {
            const zul = zulBei(f.z), xm = x(f.t) + f.s * HOEHE_NEBEN, rot = ueberZul[i] > 0.005;
            // Der Name, wo er Platz hat; sonst nur die Zahl (die Legende nennt den Namen).
            const lang = `${hoehe.name} ${m2s(zul - f.z)}`, platzH = (zul - f.z) * k - 6;
            const text = breiteVon(lang) <= platzH ? lang : m2s(zul - f.z), tx = xm + f.s * 3, ty = y((f.z + zul) / 2);
            return (
              <g key={`h${i}`} data-teil="hoehe" className={rot ? 'stroke-destructive' : 'stroke-accent'} strokeWidth={0.9}>
                <line x1={xm} y1={y(f.z)} x2={xm} y2={y(zul)} />
                <line x1={xm - 3} y1={y(f.z) + 3} x2={xm + 3} y2={y(f.z) - 3} strokeWidth={1.2} />
                <line x1={xm - 3} y1={y(zul) + 3} x2={xm + 3} y2={y(zul) - 3} strokeWidth={1.2} />
                <line x1={x(f.t)} y1={y(zul)} x2={x(f.t + f.s * 2.5)} y2={y(zul)} strokeDasharray="4 2" />
                {breiteVon(text) <= (zul - f.z) * k - 6 && (
                  <T x={tx} y={ty} transform={`rotate(-90 ${r2(tx)} ${r2(ty)})`} textAnchor="middle" dominantBaseline={f.s < 0 ? 'auto' : 'hanging'}
                     className={rot ? 'fill-destructive' : 'fill-accent'} {...SAUM}>{text}</T>
                )}
              </g>
            );
          })}
          {/* Der Rücksprung des Attikas: nach altem Recht das Profil unter 45° von der Traufe, nach neuem die Flucht,
              um die das Attika an den Traufseiten zurückversetzt sein muss (§ 275 Abs. 4 PBG). */}
          {attika && recht.attikaRuecksprung.wert > 0 && (
            <g data-teil="dachprofil" className="stroke-accent" fill="none" strokeWidth={0.9} strokeDasharray="5 3">
              {[{ t: hausVon, s: -1 }, { t: hausBis, s: 1 }].map(f => {
                // Stadt Zürich: das Profil beginnt 1 m über dem Boden des Attikas (Art. 7a Abs. 1 BZO).
                const ab = recht.bauweise ? 1 : 0, um = (attika.z1 - traufe - ab) * recht.attikaRuecksprung.wert;
                return recht.attikaRuecksprung.wert >= 1
                  ? <line key={f.t} x1={x(f.t)} y1={y(traufe + ab)} x2={x(f.t - f.s * um)} y2={y(attika.z1)} />
                  : <line key={f.t} x1={x(f.t - f.s * um)} y1={y(traufe)} x2={x(f.t - f.s * um)} y2={y(attika.z1)} />;
              })}
            </g>
          )}

        </g>

        {/* Koten des Geländes an den Fassaden: ein offenes Dreieck, damit sie sich von den Böden unterscheiden. */}
        {gelaende && fassaden.map((f, i) => {
          const tx = x(f.t) + f.s * 6, ty = y(f.neu) + 4;
          return (
            <g key={`gk${i}`} data-teil="gelaendekote">
              <path d={`M${r2(x(f.t) + f.s * 6 - 3)},${r2(y(f.neu) - 5)}h6l-3,5z`} fill="none" className="stroke-foreground" strokeWidth={0.9} />
              <T x={tx} y={ty} textAnchor={f.s < 0 ? 'end' : 'start'} dominantBaseline="hanging" className="fill-foreground tabular-nums" {...SAUM}>{kote(f.neu)}</T>
            </g>
          );
        })}
        {/* Abgrabung und Aufschüttung: senkrechtes Mass zwischen gewachsenem und neuem Gelände. */}
        {erdText.map(q => {
          const xm = x(q.u) + q.s * 3, oben2 = Math.min(y(q.gewachsen), y(q.neu)), unten2 = Math.max(y(q.gewachsen), y(q.neu));
          return (
            <g key={`${q.art}${q.s}`} data-teil="erdarbeit" data-erde={q.art} data-mass={m2s(q.mass)} className="stroke-foreground" strokeWidth={0.9}>
              <line x1={xm} y1={oben2} x2={xm} y2={unten2} />
              {[oben2, unten2].map(yy => <line key={yy} x1={xm - 3} x2={xm + 3} y1={yy} y2={yy} />)}
              {/* Findet das Wort keinen freien Platz, steht das Mass nur im Text unter dem Schnitt. */}
              {q.tx != null && <T x={q.tx} y={q.ty} className="fill-foreground tabular-nums" stroke="none" {...SAUM}>{q.text}</T>}
            </g>
          );
        })}
        {/* Wo der Ausschnitt das Gelände abschneidet: das Zeichen für einen Abbruch, nach innen gezeichnet. */}
        {[w0 > von + 1e-6 ? { t: w0, s: 1 } : null, w1 < bis - 1e-6 ? { t: w1, s: -1 } : null].filter((v): v is { t: number; s: number } => !!v).map(({ t, s }) => {
          const z = zBei(t), xm = x(t);
          return <path key={`ab${t}`} data-teil="abbruch" d={`M${r2(xm)},${r2(y(z) - 10)}l0,6l${4 * s},3l${-8 * s},4l${4 * s},3l0,${r2(Math.max(4, (z - erdeBis) * k - 6))}`} fill="none" className="stroke-foreground" strokeWidth={1} />;
        })}

        {/* Koten der Böden und Decken des ersten Hauses, rechts; dünne Hilfslinien von der Fassade dorthin. */}
        {koten.map(z => (
          <g key={`k${z}`} data-teil="kote">
            <line x1={x(Math.min(w1, hausBis))} y1={y(z)} x2={rechts + 8} y2={y(z)} className="stroke-foreground/25" strokeWidth={0.5} strokeDasharray="1 2" />
            <line x1={rechts + 8} y1={y(z)} x2={rechts + 20} y2={y(z)} className="stroke-foreground/60" strokeWidth={0.75} />
            <path d={`M${r2(rechts + 11)},${r2(y(z) - 5)}h6l-3,5z`} className="fill-foreground/80" />
            <T x={rechts + 23} y={y(z)} dominantBaseline="central" className="fill-foreground tabular-nums">{kote(z)}</T>
            {Math.abs(z) < 0.005 && null0 != null && (
              // Steht eine Kote knapp darunter (Sockel am Hang), kommt die Meereshöhe darüber (Jury 19. Dezember: überlagert).
              <T data-teil="meereshoehe" x={rechts + 23} y={y(z) + (koten.some(o => o < z && (z - o) * k < 26) ? -13 : 13)} dominantBaseline="central" fontSize={SCHRIFT - 1} className="fill-muted-foreground tabular-nums">{`= ${null0.toFixed(2)}`}</T>
            )}
          </g>
        ))}

        {/* Masskette, was gebaut ist: Grenze, Fassaden, Grenze, mit Hilfslinien. Eine Zahl, die nicht zwischen ihre Striche
            passt, steht darunter; keine fällt weg. */}
        <g data-teil="masskette" className="stroke-foreground/70" strokeWidth={0.75}>
          <line x1={x(kette[0])} y1={yIst} x2={x(kette[kette.length - 1])} y2={yIst} />
          {kette.map((t, i) => !offen[i] && (
            <g key={`m${i}`}>
              <line x1={x(t)} y1={i === 0 || i === kette.length - 1 ? yIst - 6 : y(Math.min(0, zBei(t))) + 3} x2={x(t)} y2={yIst + 4} strokeWidth={0.5} />
              <line x1={x(t) - 3} y1={yIst + 3} x2={x(t) + 3} y2={yIst - 3} strokeWidth={1.25} />
            </g>
          ))}
          {kette.slice(1).map((t, i) => {
            const m = punkte[i + 1] - punkte[i];
            if (offen[i] || offen[i + 1]) {
              const links = offen[i];
              return <T key={`v${i}`} x={links ? x(kette[i]) + 1 : x(t) - 1} y={yIst + 15} textAnchor={links ? 'start' : 'end'} className="fill-foreground tabular-nums" stroke="none">{links ? `← ${m2s(m)} bis Grenze` : `${m2s(m)} bis Grenze →`}</T>;
            }
            const passt = (t - kette[i]) * k >= breiteVon(m2s(m)) + 4;
            return <T key={`v${i}`} x={x((t + kette[i]) / 2)} y={passt ? yIst - 4 : yIst + 15} textAnchor="middle" className="fill-foreground tabular-nums" stroke="none">{m2s(m)}</T>;
          })}
        </g>
        {/* Masskette, was verlangt ist: der Grenzabstand je Seite, aus dem Baufeld der Studie. */}
        {verlangt.length > 0 && (
          <g data-teil="verlangt" className="stroke-accent/80" strokeWidth={0.75}>
            {verlangt.map((v, i) => {
              const a = v.t, z = v.t + v.s * v.abstand, text = `mind. ${m2s(v.abstand)}`;
              const passtBei = (w: typeof v) => w.abstand * k >= breiteVon(`mind. ${m2s(w.abstand)}`) + 4;
              const passt = passtBei(v);
              // Auf dem Handy rücken beide Zahlen nach innen und lagen übereinander (Stäfa, 25. Dezember): die zweite steht unter der Linie.
              const frei = verlangt.reduce((summe, w) => summe + (passtBei(w) ? 0 : breiteVon(`mind. ${m2s(w.abstand)}`) + 8), 0);
              const innen = verlangt.length > 1 ? Math.abs((verlangt[0].t + verlangt[0].s * verlangt[0].abstand) - (verlangt[1].t + verlangt[1].s * verlangt[1].abstand)) * k : Infinity;
              const unten = i > 0 && !passt && frei > innen;
              return (
                <g key={`vl${v.t}`}>
                  <line x1={x(a)} y1={yVerlangt} x2={x(z)} y2={yVerlangt} />
                  {[a, z].map(t => <line key={t} x1={x(t) - 3} y1={yVerlangt + 3} x2={x(t) + 3} y2={yVerlangt - 3} strokeWidth={1.25} />)}
                  <T x={passt ? x((a + z) / 2) : x(z) + v.s * 4} y={unten ? yVerlangt + 13 : yVerlangt - 4} textAnchor={passt ? 'middle' : v.s > 0 ? 'start' : 'end'} className="fill-accent tabular-nums" stroke="none">{text}</T>
                </g>
              );
            })}
          </g>
        )}
        {/* Massstab. */}
        <g data-teil="massstab" className="stroke-foreground" strokeWidth={1.25}>
          <path d={`M${r2(x(w0) + 1)},${r2(yMassstab - 4)}v4h${r2(zehn * k)}v-4`} fill="none" />
          <T x={x(w0) + 1 + zehn * k + 5} y={yMassstab} className="fill-foreground" stroke="none">{`${zehn} m${massstab != null ? `   Massstab 1:${massstab}` : ''}`}</T>
        </g>
        {/* Die Enden der Schnittlinie, wie im Lageplan: zweimal A. */}
        <T x={2} y={12} fontSize={SCHRIFT + 1} className="fill-foreground font-medium">A</T>
        <T x={rechts - 2} y={12} fontSize={SCHRIFT + 1} textAnchor="end" className="fill-foreground font-medium">A</T>
      </svg>
      <figcaption className="space-y-1 text-xs text-muted-foreground">
        <p>
          Schnitt A–A quer durch {koerper.length > 1 ? 'Haus A' : 'das Haus'}, {blickText(achse.blick)}.
          {null0 != null && <> ±0.00 = {null0.toFixed(2)} m ü. M., der Erdgeschossboden in allen Zeichnungen{!recht.bauweise ? '' : erstes.hofgebaeude ? ', auf dem Gelände in der Mitte des Hofgebäudes (Annahme: eine Strassenseite, an der Art. 24cbis BZO misst, gibt es hier nicht)' : ', auf dem Gelände an der Strassenseite (Art. 24cbis Abs. 1 BZO)'}.</>}
          {ansicht.length > 0 && <> Dahinter in Ansicht: {ansicht.length === 1 ? `Haus ${hausBuchstabe(ansicht[0].index)}` : `die Häuser ${ansicht.map(h => hausBuchstabe(h.index)).join(' und ')}`} der Variante.</>}
        </p>
        <p>
          Gelände: {profil?.quelle === 'bund' ? 'swissALTI3D (Raster 4 m), © swisstopo, dasselbe wie in Ansichten und Axonometrie'
            : profil ? 'Ebene durch die Höhen an den Ecken der Parzelle, nur über der Parzelle (das Raster des Bundes ist nicht geladen)'
              : 'nicht geladen, eben gezeichnet'}; neu ausgezogen, gewachsen gestrichelt{erde.length ? `; ${erde.map(q => `${q.s < 0 ? 'links' : 'rechts'} ${q.art} bis ${m2s(q.mass)} m`).join(', ')} (Annahme der Studie)` : ''}.
          {dach0 && <> {koerper[0].schraegdach!.art === 'walm' ? 'Walmdach' : 'Satteldach'} {koerper[0].schraegdach!.neigung}°, dasselbe Dach wie im Bauprojekt: Traufe {kote(traufe)}, First {kote(dach0.first)}{dach0.bewohnt ? '' : ', darunter Estrich ohne Wohnung'}.</>}
          {' '}Decken {de(DECKE * 100, 0)} cm, Aussenwände {de(wand * 100, 0)} cm: Annahmen.{estrich.length > 0 && ' Unter dem First Estrich, nicht gezählt.'}
        </p>
        {hoehe && (
          <p>
            {hoehe.name} {niveau != null ? `aus dem Abstand der Baulinien ab der Strasse (${erstes.hoeheMax!.herkunft.quelle}), daneben die der Zone (${m2s(recht.hoehe?.wert ?? 0)} m)` : 'der Zone'} an jeder Fassade ab dem {recht.fassung === 'alt' ? 'gewachsenen Boden' : 'massgebenden Terrain'} gemessen
            {attika && recht.attikaRuecksprung.wert > 0 ? (recht.attikaRuecksprung.wert >= 1 ? ', dazu das Profil unter 45° für das Attika' : ', dazu die Flucht, um die das Attika zurückversetzt sein muss') : ''}{erstes.dach ? `; das Schrägdach füllt das Profil unter 45° bis ${m2s((erstes.dach?.oben ?? 0) - (erstes.dach?.traufe ?? 0))} m über der Traufe (§ 281 PBG)` : ''}.
            {verlangt.length > 0 && ' Unten der verlangte Grenzabstand.'}
          </p>
        )}
        {koerper[0]?.sockel && (
          // Am Hang (projekt/ort.ts): talseitig liegt ein Geschoss frei. Gezeichnet ist es, wo die Variante ein Untergeschoss hat.
          <p className="text-foreground" data-teil="sockel">
            Am Hang: das Gelände fällt unter dem Haus um {m2s(koerper[0].sockel.unterschied)} m. {koerper[0].geschosse.some(g => g.art === 'unter')
              ? 'Das Untergeschoss liegt talseitig frei: Sockel mit Gartenwohnungen zur Talseite.'
              : 'Talseitig liesse sich ein Sockelgeschoss mit Gartenwohnungen freilegen; diese Variante rechnet ohne Untergeschoss.'} Die Zufahrt der Tiefgarage gehört auf die Seite, auf der das Gelände die Rampe kurz macht.
          </p>
        )}
        {mass && <p data-teil="hoehe-mass" className={mass.ok ? undefined : 'text-destructive'}>{hoeheText(mass)}, {hoeheWoher(mass)}{koerper.length > 1 ? ` (${mass.haus})` : ''}{mass.ok ? '' : ': überschritten'}.</p>}
        {zuHoch.length > 0 && <p className="text-foreground">{zuHoch.map(f => `An der Fassade ${f.s < 0 ? 'links' : 'rechts'} liegt die ${gesamt ? 'Oberkante' : 'Traufe'} ${m2s(f.um)} m über der zulässigen Höhe. `).join('')}</p>}
        {recht.bauweise && gewachsen && hang >= 0.5 && <p className="text-foreground">Das Gelände fällt über die Tiefe des Hauses um {m2s(hang)} m; der tiefste Punkt am Haus ist von der Gebäudehöhe abgezogen{koerper[0].geschosse.some(g => g.nurNebenraeume) ? ', der Keller reicht bis unter das Gelände' : ''}.</p>}
      </figcaption>
    </figure>
  );
}
