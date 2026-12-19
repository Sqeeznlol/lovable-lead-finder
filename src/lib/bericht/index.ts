/**
 * Der Aui-Bericht (gedruckt: «Entwicklungsdossier»): Auitekt und CALC auf einer Folge von Seiten.
 *
 * Diese Datei rechnet nichts Neues an Recht, Volumen oder Preis. Sie nimmt die
 * Studie (Baurecht, Baufeld, Varianten, Bauprojekt) und die Bewertung aus
 * `bewerten()` und ordnet sie zu Seiten. Neu sind nur Preisliste, Grobkosten
 * nach BKP, Bauzeit, Sensitivität, Nachweis je Geschoss und der Kernsatz, jedes
 * nach festen Regeln, und jedes als Annahme oder berechnet gekennzeichnet.
 * Plan und Regeln: `docs/aui-bericht.md`.
 */
import { bewerten, type Bewertung, type CalcEingabe } from '@/lib/calc';
import { HINWEIS, hauptvariante, type Volumenstudie } from '@/lib/architekt/studie';
import type { Herkunft, Variante } from '@/lib/architekt/typen';
import type { Bauprojekt, ProjektErgebnis } from '@/lib/architekt/projekt/typen';
import type { Szenario, SzenarienErgebnis } from '@/lib/architekt/projekt/szenarien';
import { preisliste, PREISLISTE_QUELLE, type PreisZeile } from './preisliste';
import { bkp, BKP_QUELLE, type KostenZeile } from './bkp';
import { bauzeit, BAUZEIT_QUELLE, type Bauzeit } from './bauzeit';
import { sensitivitaet, type Sensitivitaet } from './sensitivitaet';

/** Auf dem Schirm in Aurora. Gedruckt steht er nie (Julian, 18. Dezember: der Name gehört nur auf die Auroraseite). */
export const NAME = 'Aui-Bericht';
export const DRUCK_NAME = 'Entwicklungsdossier';
export { HINWEIS };

export const SEITEN = [
  'Titel', 'Kernaussage', 'Standort', 'Rechtsrahmen', 'Verfahren', 'Setzung', 'Varianten', 'Ausnützungsnachweis',
  'Flächenprogramm', 'Grundrisse', 'Ansichten und Wandaufbau', 'Parkierung und Kubatur', 'Grobkosten', 'Markt',
  'Preisliste', 'Wirtschaftlichkeit', 'Befunde, Chancen und Risiken', 'Termine', 'Freigabepunkte', 'Quellen',
] as const;
export type SeitenName = typeof SEITEN[number];

export interface Kennzahl { titel: string; wert: number | null; einheit: 'chf' | 'm2' | 'stueck' | 'chfm2'; herkunft: Herkunft }
export interface GeschossZeile { haus: string; geschoss: string; art: 'unter' | 'voll' | 'attika'; gf: number; innen: number; anrechenbar: number }
export interface Annahme { titel: string; wert: string; quelle: string }

export interface BerichtEingang {
  studie: Volumenstudie;
  projekte: ProjektErgebnis[];
  szenarien: (SzenarienErgebnis | null)[];
  eingabe: CalcEingabe;
  /** Was ohne gespeicherte Kalkulation fehlt (eingabe.ts); leer mit Kalkulation. */
  luecken: string[];
  kalkulation: { id: string; phase: string | null; stand: string } | null;
  datum: Date;
}

export interface Bericht {
  studie: Volumenstudie;
  variante: Variante | null;
  szenarien: SzenarienErgebnis | null;
  szenario: Szenario | null;
  projekt: Bauprojekt | null;
  /** Das Bauprojekt fehlt: warum. */
  ohneProjekt: string | null;
  eingabe: CalcEingabe;
  bewertung: Bewertung;
  kennzahlen: Kennzahl[];
  kernsatz: string;
  nachweis: GeschossZeile[];
  preise: PreisZeile[];
  kosten: KostenZeile[];
  bauzeit: Bauzeit | null;
  sensitivitaet: Sensitivitaet | null;
  annahmen: Annahme[];
  freigabe: { titel: string; text: string }[];
  quellen: Herkunft[];
  luecken: string[];
  kalkulation: BerichtEingang['kalkulation'];
  datum: Date;
  parzellen: string[];
}

const de = (n: number, s = 0) => n.toLocaleString('de-CH', { maximumFractionDigits: s, minimumFractionDigits: s });
const mio = (n: number) => `CHF ${de(n / 1e6, 2)} Mio.`;
const ZAHLWORT = ['kein', 'einem', 'zwei', 'drei', 'vier', 'fünf', 'sechs'];
const haeuser = (n: number) => (n === 1 ? 'einem Haus' : `${ZAHLWORT[n] ?? n} Häusern`);
export const WEG: Record<NonNullable<Bewertung['massgebend']>, string> = { neubau: 'Neubau zum Verkauf', miete: 'Neubau zum Vermieten', bestand: 'Bestand' };

/** Jedes Geschoss jedes Hauses: was es an die Ziffer gibt. Die Summe ist `ziffer.erreicht` (bei AZ und FNZ). */
export function nachweisJeGeschoss(v: Variante): GeschossZeile[] {
  return v.koerper.flatMap((k, i) => [...k.geschosse].sort((a, b) => a.von - b.von).map(g => ({
    haus: v.koerper.length === 1 ? 'Haus' : `Haus ${String.fromCharCode(65 + i)}`,
    geschoss: g.name, art: g.art, gf: g.gf, innen: g.innen, anrechenbar: g.anrechenbar,
  })));
}

/** Ein Satz nach Regeln, ohne Sprachmodell: wie viel, was begrenzt, welcher Weg den Preis macht, was verletzt ist. */
export function kernsatz(a: { variante: Variante | null; projekt: Bauprojekt | null; bewertung: Bewertung }): string {
  const { variante: v, projekt: p, bewertung: b } = a;
  if (!v) return 'Auf diesem Grundstück lässt die Studie kein Haus zu; der Bericht zeigt Recht und Bewertung.';
  const teile: string[] = [];
  const wohnungen = p ? p.wohnungen.length : null;
  teile.push(`Auf ${de(v.grundstueckM2)} m² Grundstück ${wohnungen != null ? `entstehen ${wohnungen} Wohnungen mit` : 'entstehen'} ${de(p ? p.flaechen.HNF : v.hnf)} m² Hauptnutzfläche in ${haeuser(v.koerper.length)}`);
  teile.push(v.begrenzt === 'ziffer' ? 'die Ziffer ist ausgeschöpft' : 'mehr bringt die Studie mit rechteckigen Häusern im Baufeld nicht unter');
  const satz1 = `${teile.join('; ')}.`;
  const weg = b.massgebend ? WEG[b.massgebend] : null;
  const satz2 = b.empfehlung != null && weg ? ` Den Preis bestimmt der ${weg}: Kaufpreisempfehlung ${mio(b.empfehlung)}, Tim legt ihn fest.` : ' CALC findet keine Empfehlung.';
  const rot = p ? p.befunde.filter(x => !x.ok && x.hart).length : 0;
  const satz3 = v.vorbehalt ? ` Unter Vorbehalt: ${v.vorbehalt}` : rot ? ` ${rot} ${rot === 1 ? 'Befund verletzt' : 'Befunde verletzt'} eine Regel.` : '';
  return satz1 + satz2 + satz3;
}

/** Das empfohlene Szenario der gewählten Variante, sonst das Bauprojekt der Variante. */
function projektVon(e: BerichtEingang, v: Variante | null): { szenarien: SzenarienErgebnis | null; szenario: Szenario | null; projekt: Bauprojekt | null; grund: string | null } {
  if (!v) return { szenarien: null, szenario: null, projekt: null, grund: 'Keine Variante lässt ein Haus zu.' };
  const i = e.studie.varianten.findIndex(x => x.art === v.art);
  const sz = e.szenarien[i] ?? null;
  const s = sz?.szenarien.find(x => x.id === sz.empfohlen) ?? sz?.szenarien[0] ?? null;
  if (s) return { szenarien: sz, szenario: s, projekt: s.projekt, grund: null };
  const p = e.projekte.find(x => x.variante === v.art) ?? null;
  if (p && !('grund' in p)) return { szenarien: sz, szenario: null, projekt: p, grund: null };
  return { szenarien: sz, szenario: null, projekt: null, grund: p && 'grund' in p ? p.grund : 'Kein Bauprojekt gerechnet.' };
}

export function berichtModell(e: BerichtEingang): Bericht {
  const v = hauptvariante(e.studie);
  const { szenarien, szenario, projekt, grund } = projektVon(e, v);
  const b = bewerten(e.eingabe);
  const n = b.neubau;
  const CALC: Herkunft = { art: 'berechnet', quelle: 'CALC YOU LATER, Julians Formel' };
  const landJeM2 = b.massgebend === 'miete' ? b.neubauMiete?.jeM2 ?? null : n?.jeM2 ?? null;
  const kennzahlen: Kennzahl[] = [
    { titel: 'Wohnungen', wert: projekt ? projekt.wohnungen.length : null, einheit: 'stueck', herkunft: { art: 'berechnet', quelle: 'Bauprojekt des Auitekts, gezeichnete Grundrisse' } },
    { titel: 'Hauptnutzfläche', wert: projekt ? projekt.flaechen.HNF : v?.hnf ?? null, einheit: 'm2', herkunft: { art: 'berechnet', quelle: projekt ? 'Grundrisse nach SIA 416' : 'Volumenstudie, Fläche innen mal Anteil HNF (Annahme)' } },
    { titel: 'Kaufpreisempfehlung', wert: b.empfehlung, einheit: 'chf', herkunft: { ...CALC, quelle: `${CALC.quelle}, ${b.massgebend ? WEG[b.massgebend] : 'kein Weg'}; Tim legt den Preis fest` } },
    { titel: 'Landwert je m²', wert: landJeM2, einheit: 'chfm2', herkunft: { ...CALC, quelle: `${CALC.quelle}, Landwert durch Grundstücksfläche` } },
  ];
  const preise = projekt && n ? preisliste(projekt.wohnungen, n.erloes) : [];
  const kosten = n ? bkp(n, !!projekt?.garage) : [];
  const voll = v ? Math.max(...v.koerper.map(k => k.geschosse.filter(g => g.art !== 'unter').length)) : 0;
  const plan = v && projekt ? bauzeit({ wohnungen: projekt.wohnungen.length, geschosse: voll, untergeschoss: v.koerper.some(k => k.geschosse.some(g => g.art === 'unter')) || !!projekt.garage, sondernutzung: !!v.vorbehalt }) : null;
  const annahmen: Annahme[] = [
    ...(v?.annahmen ?? []).map(a => ({ titel: a.titel, wert: a.wert, quelle: a.herkunft.quelle })),
    ...(projekt?.annahmen ?? []).map(a => ({ titel: a.titel, wert: a.wert, quelle: a.herkunft.quelle })),
    ...(preise.length ? [{ titel: 'Preisliste je Wohnung', wert: 'Geschossfaktor', quelle: PREISLISTE_QUELLE }] : []),
    ...(kosten.length ? [{ titel: 'Grobkosten nach BKP', wert: '±25 %', quelle: BKP_QUELLE }] : []),
    ...(plan ? [{ titel: 'Bauzeit', wert: `${Math.round(plan.bauWochen / 4.33)} Monate Bau`, quelle: BAUZEIT_QUELLE }] : []),
    { titel: 'Energie', wert: 'nicht geprüft', quelle: 'Kein Energienachweis und keine Heizung im Auitekt; die Aussenwand hält U 0.15 W/m²K' },
  ];
  const freigabe = [
    { titel: 'Preis', text: `Tim legt den Preis fest. Der Bericht zeigt die Kaufpreisempfehlung aus CALC, kein Angebot.${e.kalkulation?.phase ? ` Stand: ${e.kalkulation.phase}.` : ''}` },
    { titel: 'Grundbuch und Dienstbarkeiten', text: 'Grundbuchauszug beim Grundbuchamt bestellen: Dienstbarkeiten, Anmerkungen, Pfandrechte. Im Bericht nicht geprüft.' },
    { titel: 'Baugrund', text: 'Baugrund, Grundwasser und Altlasten durch einen Geologen prüfen lassen. Im Bericht nicht geprüft.' },
    { titel: 'Energie', text: 'Energienachweis und Heizung sind nicht geprüft.' },
    { titel: 'Bauamt', text: 'Vorabklärung beim Bauamt der Gemeinde mit Lageplan und Schnitt dieses Berichts.' },
    ...(v?.vorbehalt ? [{ titel: 'Vorbehalt', text: v.vorbehalt }] : []),
  ];
  const quellen: Herkunft[] = [];
  const sehen = new Set<string>();
  const dazu = (h: Herkunft) => { const k = `${h.art}|${h.quelle}`; if (!sehen.has(k)) { sehen.add(k); quellen.push(h); } };
  e.studie.zeilen.forEach(z => dazu(z.herkunft));
  (v?.baufeld ?? e.studie.feld).abzuege.forEach(a => dazu(a.herkunft));
  e.studie.grundlagen.forEach(g => dazu({ art: 'amtlich', quelle: g }));
  v?.ort?.quellen.forEach(dazu);
  dazu({ art: b.erloesQuelle.art === 'amtlich' ? 'amtlich' : b.erloesQuelle.art === 'berechnet' ? 'berechnet' : 'annahme', quelle: `Verkaufspreis je m²: ${b.erloesQuelle.text}` });
  b.herkunft.forEach(t => t.zeilen.forEach(z => dazu({ art: z.art, quelle: `${t.titel}, ${z.titel}: ${z.quelle}` })));
  annahmen.forEach(a => dazu({ art: 'annahme', quelle: `${a.titel}: ${a.quelle}` }));
  return {
    studie: e.studie, variante: v, szenarien, szenario, projekt, ohneProjekt: grund, eingabe: e.eingabe, bewertung: b, kennzahlen,
    kernsatz: kernsatz({ variante: v, projekt, bewertung: b }), nachweis: v ? nachweisJeGeschoss(v) : [], preise, kosten, bauzeit: plan,
    sensitivitaet: sensitivitaet(e.eingabe, b), annahmen, freigabe, quellen, luecken: e.luecken, kalkulation: e.kalkulation, datum: e.datum,
    parzellen: [e.studie.lage.parzelle.nummer, ...e.studie.dazu],
  };
}
