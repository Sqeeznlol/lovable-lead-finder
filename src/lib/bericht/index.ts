/**
 * Der Aui-Bericht: Auitekt und CALC auf einer Folge von Seiten, gedruckt im Aui-Stil
 * (docs/aui-marke.md), in zwei Fassungen: «Investoren» und «Verkauf» (fassung.ts).
 *
 * Diese Datei rechnet nichts Neues an Recht, Volumen oder Preis. Sie nimmt die
 * Studie (Baurecht, Baufeld, Varianten, Bauprojekt) und die Bewertung aus
 * `bewerten()` und ordnet sie zu Seiten. Neu sind nur Preisliste, Grobkosten
 * nach BKP, Bauzeit, Sensitivität, Nachweis je Geschoss und der Kernsatz, jedes
 * nach festen Regeln, und jedes als Annahme oder berechnet gekennzeichnet.
 * Plan und Regeln: `docs/aui-bericht.md`.
 */
import { weiterbauen as weiterbauenRechnen, type Weiterbauen } from './weiterbauen';
import { bewerten, type Bewertung, type CalcEingabe } from '@/lib/calc';
import { HINWEIS, type Volumenstudie } from '@/lib/architekt/studie';
import { rechtTitel } from '@/lib/architekt/recht-satz';
import { hausName } from '@/lib/architekt/projekt/namen';
import { empfohleneVariante, standVon } from '@/lib/architekt/projekt/stand';
import { kernzoneLesen, neubauGesperrt, SCHUTZ_SATZ } from '@/lib/architekt/schutz';
import type { Herkunft, Variante } from '@/lib/architekt/typen';
import type { Bauprojekt, ProjektErgebnis } from '@/lib/architekt/projekt/typen';
import type { Szenario, SzenarienErgebnis } from '@/lib/architekt/projekt/szenarien';
import { wohnHnf, type ZeilenErgebnis } from '@/lib/architekt/projekt/zeile';
import { preisliste, PREISLISTE_QUELLE, type PreisZeile } from './preisliste';
import { bkp, BKP_QUELLE, type KostenZeile } from './bkp';
import { kostentafel, type KostenTafel } from './kostentafel';
import { bauzeit, BAUZEIT_QUELLE, BEWILLIGUNG_QUELLE, type Bauzeit } from './bauzeit';
import { sensitivitaet, type Sensitivitaet } from './sensitivitaet';
import { sondernutzungImBericht, type Sondernutzung } from './sondernutzung';
import { risiken as risikenRechnen, verfahrensrisiko, type Risiko } from './risiken';
import { energie as energieRechnen, type Energie } from './energie';
import { kennwerte, leitidee, weiterbearbeitung, wuerdigen, zusammenfassung, type Kennwert, type Wuerdigung, type Zusammenfassung } from './zusammenfassung';

/** Auf dem Schirm in Aurora. */
export const NAME = 'Aui-Bericht';
/**
 * Gedruckt: Wortzeichen «aui» und «Studie» (19. Dezember, Julian: Aui-Branding auch gedruckt und für den
 * Verkauf; das ersetzt «Entwicklungsdossier»). Der Satz am Schluss bleibt «Studie, ersetzt kein Baugesuch».
 */
export const DRUCK_NAME = 'Studie';
export const FUSS_SATZ = 'Studie, ersetzt kein Baugesuch';
export { HINWEIS };

export const SEITEN = [
  'Titel', 'Kernaussage', 'Standort', 'Rechtsrahmen', 'Verfahren', 'Setzung', 'Varianten', 'Ausnützungsnachweis',
  'Flächenprogramm', 'Grundrisse', 'Ansichten und Wandaufbau', 'Parkierung und Kubatur', 'Grobkosten', 'Markt',
  'Preisliste', 'Wirtschaftlichkeit', 'Befunde, Chancen und Risiken', 'Termine', 'Freigabepunkte', 'Quellen',
] as const;
export type SeitenName = typeof SEITEN[number];

export interface Kennzahl { titel: string; wert: number | null; einheit: 'chf' | 'm2' | 'stueck' | 'chfm2'; herkunft: Herkunft; /** Unterzeile, aus der Rechnung, nie aus Text. */ unter?: string; /** Was ohne Zahl dasteht; fehlt: «aus CALC laden». */ ohne?: string; /** Die Unterzeile widerspricht der Zahl. */ rot?: true }
/** Ein Freigabepunkt: wer (Rolle, nie ein Name), was es kostet (Spanne mit Herkunft oder keine Zahl). */
export interface Freigabe { titel: string; text: string; rolle: string; kosten: [number, number] | null; kostenHerkunft: string | null }
export interface GeschossZeile { haus: string; geschoss: string; art: 'unter' | 'voll' | 'attika'; gf: number; innen: number; anrechenbar: number }
/** Hauptnutzfläche der gezeichneten Wohnungen, daneben Laden oder Büro im Erdgeschoss (kein Teil der ersten Zahl). */
export interface Gezeichnet { wohnungen: number; laden: number; /** Warum dieses Projekt gesperrt ist (freigabe.ts oder eine harte Verletzung); fehlt es, ist es keines. */ gesperrt?: string }
/** Beide Flächen in einem Satzteil; ein Laden steht nie als Wohnfläche da. */
export const flaecheText = (g: Gezeichnet) => (g.laden > 0.5 ? `${de(g.wohnungen)} m² Hauptnutzfläche in Wohnungen und ${de(g.laden)} m² Laden oder Büro` : `${de(g.wohnungen)} m² Hauptnutzfläche`);
export interface Annahme { titel: string; wert: string; quelle: string }

/**
 * Der Neubauweg, der den Preis bestimmt, mit seinen eigenen Zahlen (Jury 19. Dezember: Kennzahlen aus dem
 * Verkaufen über einer Empfehlung aus dem Vermieten ergaben «Landwert CHF -0.60 Mio.» neben 4.24 Mio.).
 * Jede Zahl der Seite Wirtschaftlichkeit kommt von hier; der andere Weg steht höchstens als Satz.
 */
export interface Weg {
  art: 'neubau' | 'miete';
  /** Erlös (Verkaufen) oder Wert beim Anleger (Vermieten). */
  wertTitel: string; wert: number;
  baukosten: number; abbruch: number; gewinn: number; landwert: number; jeM2: number;
  /** Was die Herleitung des Werts sagt (Miete und Rendite oder Verkaufspreis je m²). */
  wertQuelle: string;
}

export interface BerichtEingang {
  studie: Volumenstudie;
  projekte: ProjektErgebnis[];
  szenarien: (SzenarienErgebnis | null)[];
  /** Quartiererhaltungszonen der Stadt Zürich: das gezeichnete Haus (stand.ts liest seine Befunde). */
  zeilen?: (ZeilenErgebnis | null)[];
  /** Die in der Studie gewählte Variante (`&variante=`, stand.ts); ohne Wahl die empfohlene. */
  wahl?: string | null;
  eingabe: CalcEingabe;
  /** Was ohne gespeicherte Kalkulation fehlt (eingabe.ts); leer mit Kalkulation. */
  luecken: string[];
  /** `preisFreigegeben`: Tim hat den Preis festgelegt (Zustand «angebot» oder «gesendet»); erst dann druckt der Verkauf eine Preisliste. */
  kalkulation: { id: string; phase: string | null; stand: string; preisFreigegeben?: boolean } | null;
  datum: Date;
}

export interface Bericht {
  studie: Volumenstudie;
  variante: Variante | null;
  szenarien: SzenarienErgebnis | null;
  szenario: Szenario | null;
  projekt: Bauprojekt | null;
  /** Ob die gezeigte Variante die Empfehlung der Studie ist; sonst hat sie jemand gewählt, oder keine geht auf. */
  istEmpfehlung: boolean;
  /** Statt «empfohlen», wo die Abstände der Zone nur angenommen sind (szenarien.ts, `abstandVorbehalt`): der Satz; null sonst. */
  vorbehalt: string | null;
  /** Gestaltungs- und Quartierpläne auf der Parzelle, auch im Verfahren; null ohne. */
  sondernutzung: Sondernutzung | null;
  /** Gezeichnete Hauptnutzfläche je Variante, Wohnungen und Laden oder Büro getrennt, m²: die des Projekts, das zuerst dasteht (sonst nannte das Blatt «Varianten» die Schätzung des Volumens: 515 statt 440 m²). */
  gezeichnet: Partial<Record<Variante['art'], Gezeichnet>>;
  /** Je Art die Variante mit den Häusern dieses Projekts (stand.ts). */
  gezeigt: Partial<Record<Variante['art'], Variante>>;
  /** Das Bauprojekt fehlt: warum. */
  ohneProjekt: string | null;
  eingabe: CalcEingabe;
  bewertung: Bewertung;
  kennzahlen: Kennzahl[];
  kernsatz: string;
  nachweis: GeschossZeile[];
  preise: PreisZeile[];
  kosten: KostenZeile[];
  /** Kostentafel nach Stufe aus denselben Zeilen (kostentafel.ts). */
  kostentafel: KostenTafel | null;
  bauzeit: Bauzeit | null;
  sensitivitaet: Sensitivitaet | null;
  annahmen: Annahme[];
  freigabe: Freigabe[];
  /** Landwert je m² Grundstück des massgebenden Neubauwegs (Seite Wirtschaftlichkeit). */
  landJeM2: number | null;
  /** Der Neubauweg, der den Preis bestimmt (beim Bestand der Neubau, der das Land bewertet); null ohne Neubau. */
  weg: Weg | null;
  /** Der andere Neubauweg als ein Satz, nie als Kennzahl. */
  andererWeg: string | null;
  /** Fläche, mit der CALC rechnet, gegen die gezeichnete HNF (Jury 19. Dezember, Befund 4). */
  flaechenBezug: FlaechenBezug | null;
  /** Kein Preis im Bericht, sondern dieser Grund: ohne gespeicherte Kalkulation und mit einer Fläche, die mehr als `OHNE_PREIS` neben der gezeichneten liegt. */
  ohnePreis: string | null;
  /** Keine Preisliste, sondern dieser Grund (`ohneListeSatz`), auch mit Freigabe. */
  ohneListe: string | null;
  /**
   * Der Schritt vom Wert zur Empfehlung, wie CALC ihn rechnet: Abschlag auf den Wert, auf CHF 10'000 abgerundet
   * (Jury 19. Dezember: Landwert 4.71 und Empfehlung 4.24 Mio. standen ohne Erklärung nebeneinander).
   */
  zurEmpfehlung: { satz: string; herkunft: string } | null;
  /** Steckbrief, Ziele erfüllt oder nicht, Bezug und Kostenband (Lücke 2). */
  zusammenfassung: Zusammenfassung;
  /** HNF/GF, Hüllzahl, Bewohner, Kosten je m² und je Wohnung, mit rotem Befund «zu gut» (Lücke 3). */
  kennwerte: Kennwert[];
  /** Leitidee und Würdigung je Projektvariante, die Empfehlung zuerst (Lücke 7). */
  wuerdigungen: Wuerdigung[];
  /** 3 bis 5 Punkte «in der Weiterbearbeitung prüfen» zur einen Empfehlung. */
  weiterbearbeitung: string[];
  /** Risiken mit Umfang und Wahrscheinlichkeit (Lücke 4). */
  risiken: Risiko[];
  /** Variante «eingepasst», stille Reserve und Weiterbauen am Bestand gegen Ersatzneubau (Lücke 10). */
  weiterbauen: Weiterbauen;
  /** Wärme, Hülle, PV, Sommer, Regenwasser (Lücke 5); null ohne Haus. */
  energie: Energie | null;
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
  // Ist die Ziffer am gezeichneten Haus gemessen, stehen auch hier diese Flächen: sonst ergäbe die Summe eine andere Zahl als der Titel.
  const hier = v.ziffer.jeGeschoss;
  return v.koerper.flatMap((k, i) => [...k.geschosse].sort((a, b) => a.von - b.von).map(g => {
    const teile = hier?.filter(x => x.haus === i && (x.geschoss === g.name || (g.art === 'attika' && /^(Attika|Dachgeschoss)/.test(x.geschoss)))), m = teile?.length ? teile.reduce((t, x) => t + x.m2, 0) : null;
    return { haus: hausName(v.koerper, i),
      geschoss: g.name, art: g.art, gf: g.gf, innen: g.art === 'voll' && m != null ? m : g.innen, anrechenbar: hier ? m ?? 0 : g.anrechenbar };
  }));
}

/** Ein Satz nach Regeln, ohne Sprachmodell: wie viel, was begrenzt, welcher Weg den Preis macht, was verletzt ist. */
export function kernsatz(a: { variante: Variante | null; projekt: Bauprojekt | null; bewertung: Bewertung; /** Warum kein Preis dasteht (`ohnePreisSatz`). */ ohnePreis?: string | null; /** Das gezeichnete Haus der Quartiererhaltungszonen. */ gezeichnet?: Gezeichnet | null }): string {
  const { variante: v, projekt: p, bewertung: b } = a;
  if (!v) return 'Auf diesem Grundstück lässt die Studie kein Haus zu; der Bericht zeigt Recht und Bewertung.';
  const teile: string[] = [];
  const wohnungen = p ? p.wohnungen.length : null;
  teile.push(`Auf ${de(v.grundstueckM2)} m² Grundstück ${wohnungen != null ? `entstehen ${wohnungen} Wohnungen mit` : 'entstehen'} ${flaecheText(p ? { wohnungen: p.flaechen.HNF, laden: 0 } : a.gezeichnet ?? { wohnungen: v.hnf, laden: 0 })} in ${haeuser(v.koerper.length)}`);
  if (v.begrenzt === 'ziffer') teile.push('die Ziffer ist ausgeschöpft');
  const satz1 = `${teile.join('; ')}.`;
  const weg = b.massgebend ? WEG[b.massgebend] : null;
  const satz2 = a.ohnePreis ? ` ${a.ohnePreis}` : b.empfehlung != null && weg ? ` Kaufpreisempfehlung ${mio(b.empfehlung)} über den ${weg}.` : ' CALC findet keine Empfehlung.';
  // Der Kernsatz verkauft: interne Befunde der Jury stehen auf der Seite «Befunde», nicht hier (Jury 19. Dezember).
  const satz3 = v.vorbehalt ? ` Unter Vorbehalt: ${v.vorbehalt}` : '', unzulaessig = rechtTitel(p, false);
  return `${unzulaessig ? `${unzulaessig}. ` : ''}${satz1}${satz2}${satz3}`;
}

/**
 * CALC rechnet mit der Nutzfläche der Praxisformel, die Pläne zeigen ihre eigene HNF (Jury 19. Dezember: Lachen
 * 39.81 Mio. Erlös auf 2'528 m² gezeichneter HNF). Die Formel bleibt; das Blatt nennt beide Flächen, und ab 15 %
 * Abstand ist es ein rotes Risiko. `kurz` steht direkt unter der Kaufpreisempfehlung (zehnte Abnahme: Dietlikerstrasse 823 gegen 220 m²,
 * und die Zusammenfassung nannte CHF 4.08 Mio. ohne ein Wort dazu).
 */
export interface FlaechenBezug { satz: string; rot: boolean; kurz: string; /** Fläche der Kalkulation zur gezeichneten, minus 1. */ abstand: number }
/** Ab diesem Abstand nennt der Bericht ohne gespeicherte Kalkulation keinen Preis: niemand hat die Fläche angesehen, an der er hängt. */
export const OHNE_PREIS = 0.5;
export const ohnePreisSatz = (f: FlaechenBezug | null, gespeichert: boolean): string | null => (f && !gespeichert && Math.abs(f.abstand) > OHNE_PREIS ? `Kein Preis: ${f.kurz}, und keine Kalkulation ist gespeichert. Zuerst in CALC mit der gezeichneten Fläche rechnen.` : null);
/** Warum keine Wohnung einen Preis bekommt: der Erlös der Kalkulation gehört zu einer anderen Fläche. Auch nach der Freigabe: die Dietlikerstrasse zeigte CHF 40'000 je m² (elfte Abnahme). */
export const ohneListeSatz = (f: FlaechenBezug | null): string | null => (f && Math.abs(f.abstand) > OHNE_PREIS ? `Keine Preise je Wohnung: ${f.kurz}. Zuerst in CALC mit der gezeichneten Fläche rechnen.` : null);
export function flaechenBezugRechnen(calc: number | null, gezeichnet: number | null, laden = 0): FlaechenBezug | null {
  if (!calc || !gezeichnet) return null;
  const d = calc / gezeichnet - 1;
  const rot = Math.abs(d) > 0.15;
  return { rot, abstand: d, kurz: `CALC rechnet mit ${de(Math.round(calc))} m², gezeichnet sind ${de(Math.round(gezeichnet))} m²`, satz: `CALC rechnet mit ${de(Math.round(calc))} m² Nutzfläche nach Praxisformel; die Grundrisse zeigen ${de(Math.round(gezeichnet))} m² HNF${laden > 0.5 ? `, davon ${de(Math.round(laden))} m² Laden oder Büro` : ''} (${d >= 0 ? '+' : '−'}${de(Math.abs(Math.round(d * 100)))} %).${rot ? ` Der Wert hängt an der Fläche der Formel: mit der gezeichneten Fläche wäre er ${d > 0 ? 'tiefer' : 'höher'}, vor einem Angebot prüfen.` : ''}` };
}

/** Was am gezeichneten Haus bis zur zulässigen Höhe bleibt, Meter; null ohne Messung. */
const hoeheFrei = (p: Bauprojekt | null): number | null => { const l = (p?.recht ?? []).filter(m => m.regel === 'Höhe über Boden').map(m => m.soll - m.ist); return l.length ? Math.min(...l) : null; };

export function berichtModell(e: BerichtEingang): Bericht {
  // Ein Haus im ganzen Bericht: Variante und Projekt gehören zusammen (stand.ts).
  // Steht ein bezeichnetes Gebäude auf der Parzelle, zeigt der Bericht keinen Neubau: dieselbe Regel wie die Studie (freigabe.ts).
  const gesperrt = neubauGesperrt(kernzoneLesen(e.studie.recht, e.studie.lage)), st = gesperrt ? null : standVon(e, e.wahl), v = st?.variante ?? null, projekt = st?.projekt ?? null, fa = st?.fassade ?? null;
  const grund = projekt ? null : gesperrt ? SCHUTZ_SATZ : st?.grund ?? 'Keine Variante lässt ein Haus zu.';
  // Die gewählte Aussenwand steht im Bericht vorn: Pläne, Wandaufbau und Zahlen gehören zu ihr.
  const szenario: Szenario | null = st?.szenario && fa ? { ...st.szenario, projekt: fa.projekt, wand: fa.wand, u: fa.u, dicke: fa.dicke, hnf: fa.hnf, ausnuetzung: fa.ausnuetzung, rot: fa.rot, fassaden: [fa, ...st.szenario.fassaden.filter(x => x !== fa)] } : null;
  const szenarien = st?.szenarien ? { ...st.szenarien, szenarien: st.szenarien.szenarien.map(x => (x.id === szenario?.id ? szenario : x)) } : null;
  // «Empfehlung» heisst nur, was die Studie empfiehlt: eine andere gewählte Variante steht als «gewählt» da.
  const istEmpfehlung = !!v && empfohleneVariante(e)?.art === v.art && (!szenarien || szenarien.empfohlen === szenario?.id);
  const vorbehalt = v && empfohleneVariante(e)?.art === v.art && szenarien?.unterVorbehalt?.id === szenario?.id ? szenarien?.unterVorbehalt?.satz ?? null : projekt?.vorbehalt ?? null;
  const b = bewerten(e.eingabe);
  const n = b.neubau;
  const CALC: Herkunft = { art: 'berechnet', quelle: 'CALC YOU LATER, Praxisformel' };
  const m = b.neubauMiete;
  const mieteZaehlt = !!m && (b.massgebend === 'miete' || (b.massgebend === 'bestand' && m.landwert > (n?.landwert ?? 0)));
  const weg: Weg | null = mieteZaehlt && m
    ? { art: 'miete', wertTitel: 'Wert beim Anleger', wert: m.wert, baukosten: m.baukosten, abbruch: m.abbruch, gewinn: m.gewinn, landwert: m.landwert, jeM2: m.jeM2,
        wertQuelle: `Miete CHF ${de(Math.round(m.miete * 12))} je m² und Jahr (${m.mieteQuelle}), Rendite ${de(m.rendite * 100, 1)} %` }
    : n ? { art: 'neubau', wertTitel: 'Erlös', wert: n.erloes, baukosten: n.baukosten, abbruch: n.abbruch, gewinn: n.gewinn, landwert: n.landwert, jeM2: n.jeM2,
        wertQuelle: `Verkaufspreis je m²: ${b.erloesQuelle.text}` } : null;
  const anderer = weg?.art === 'miete' ? n : weg?.art === 'neubau' ? m : null;
  const andererWeg = !anderer || !weg ? null : anderer.landwert > 0
    ? `${weg.art === 'miete' ? 'Verkaufen' : 'Vermieten'} ergäbe einen Landwert von ${mio(anderer.landwert)}`
    : `${weg.art === 'miete' ? 'Verkaufen' : 'Vermieten'} ergäbe keinen Landwert: Baukosten und Gewinn übersteigen ${weg.art === 'miete' ? 'den Erlös' : 'den Wert beim Anleger'}.`;
    const calcFlaeche = weg?.art === 'miete' ? m?.hnf ?? null : n?.hnf ?? null;
  // Eine Wohnfläche: ist ein Grundriss gezeichnet, gilt seine, auch in den Zonen ohne Ziffer (projekt/zeile.ts).
  const zeile = v ? e.zeilen?.find(x => x?.variante === v.art) ?? null : null, gezeichnet = projekt?.flaechen.HNF ?? (zeile && !('grund' in zeile) ? zeile.hnf : null);
  /** Der erste Grund, aus dem ein Projekt nicht aufgeht (achte Abnahme: «Maximal 370 m²» stand da, ohne dass zu seiner Haustür ein Weg führt). */
  const warum = (p: Bauprojekt) => { const satz = p.freigabe?.gruende[0]?.satz ?? p.befunde.filter(q => q.hart && !q.ok).map(q => `${q.wo ? `${q.wo}: ` : ''}${q.regel}: ${q.ist}.`)[0]; return satz ? { gesperrt: satz } : {}; };
  const zuerst = (e.szenarien ?? []).flatMap((s, i) => { const x = s?.szenarien.find(q => q.id === s.zuerst)?.fassaden[0], art = e.studie.varianten[i].art; return x && art !== v?.art ? [{ art, p: x.projekt, v: x.variante }] : []; });
  const jeVariante: Bericht['gezeichnet'] = Object.fromEntries([...(e.zeilen ?? []).flatMap(z => (z && !('grund' in z) ? [[z.variante, { wohnungen: wohnHnf(z), laden: z.laden }]] : [])), ...zuerst.map(x => [x.art, { wohnungen: x.p.flaechen.HNF, laden: 0, ...warum(x.p) }]), ...(v && projekt ? [[v.art, { wohnungen: projekt.flaechen.HNF, laden: 0, ...warum(projekt) }]] : [])]);
  const gezeigt: Bericht['gezeigt'] = Object.fromEntries([...zuerst.map(x => [x.art, x.v]), ...(v ? [[v.art, v]] : [])]), hier = v && !projekt ? jeVariante[v.art] ?? null : null;
  const flaechenBezug = flaechenBezugRechnen(calcFlaeche, gezeichnet, hier?.laden);
  const ohnePreis = ohnePreisSatz(flaechenBezug, !!e.kalkulation);
  const ohneListe = ohneListeSatz(flaechenBezug) ?? (b.empfehlung == null ? 'Keine Preise je Wohnung: CALC findet keine Empfehlung.' : null), landJeM2 = !ohnePreis && b.empfehlung != null && weg && weg.landwert > 0 ? weg.jeM2 : null;
  const abschlag = e.eingabe.annahmen.abschlag;
  const zurEmpfehlung = !ohnePreis && b.empfehlung != null && b.wert != null ? {
    satz: b.empfehlung === b.empfehlungAllein
      ? `${b.massgebend === 'bestand' ? 'Wert des Bestands' : 'Landwert'} ${mio(b.wert)}, abzüglich ${de(abschlag * 100)} % Abschlag, abgerundet: Empfehlung ${mio(b.empfehlung)}`
      : `Mit den Nachbarparzellen: Anteil am gemeinsamen Projekt, abzüglich ${de(abschlag * 100)} % Abschlag: Empfehlung ${mio(b.empfehlung)}`,
    herkunft: `Annahme: Abschlag auf den Wert ${de(abschlag * 100)} %, Vorgabe in CALC (Praxisformel); auf CHF 10’000 abgerundet`,
  } : null;
  const tg = projekt?.garage ?? null;
  const mittel = projekt && projekt.wohnungen.length ? projekt.flaechen.HNF / projekt.wohnungen.length : null;
  const kennzahlen: Kennzahl[] = [
    { titel: 'Wohnungen', wert: projekt ? projekt.wohnungen.length : null, einheit: 'stueck', herkunft: { art: 'berechnet', quelle: 'Bauprojekt des Auitekts, gezeichnete Grundrisse' },
      unter: projekt ? projekt.mix.map(m => `${m.anzahl} × ${de(m.zimmer, 1)} Zi.`).join(', ') : undefined },
    { titel: 'Hauptnutzfläche', wert: hier?.wohnungen ?? gezeichnet ?? v?.hnf ?? null, einheit: 'm2', herkunft: { art: 'berechnet', quelle: gezeichnet != null ? 'Grundrisse nach SIA 416' : 'Volumenstudie, Fläche innen mal Anteil HNF (Annahme)' },
      unter: mittel != null ? `im Mittel ${de(mittel)} m² je Wohnung` : hier && hier.laden > 0.5 ? `Wohnungen; dazu ${de(hier.laden)} m² Laden oder Büro` : undefined },
    { titel: 'Kaufpreisempfehlung', wert: ohnePreis ? null : b.empfehlung, einheit: 'chf', ...(ohnePreis ? { ohne: 'kein Preis' } : {}), ...(flaechenBezug?.rot ? { rot: true } : {}), herkunft: { ...CALC, quelle: `${CALC.quelle}, ${b.massgebend ? WEG[b.massgebend] : 'kein Weg'}${e.kalkulation ? '' : ', Vorgaben ohne gespeicherte Kalkulation'}; Kaufpreis nach Prüfung festzulegen` },
      unter: ohnePreis ? `${flaechenBezug!.kurz}; keine Kalkulation gespeichert` : [...(b.massgebend ? [`über den ${WEG[b.massgebend]}`] : []), ...(flaechenBezug?.rot ? [flaechenBezug.kurz] : [])].join('; ') || undefined },
    { titel: 'Parkplätze', wert: tg && tg.plaetze > 0 ? tg.plaetze : null, einheit: 'stueck', herkunft: { art: 'berechnet', quelle: tg ? 'Parkierung des Bauprojekts; die Begründung steht in den Nachweisen, «Annahmen und Offenes»' : 'Bauprojekt des Auitekts' },
      unter: tg ? (tg.plaetze > 0 ? `${tg.noetig} nötig` : `keine eigenen Plätze, ${tg.noetig} nötig`) : projekt ? 'keine Parkierung geplant' : undefined },
  ];
  const preise = projekt && n && !ohneListe && !ohnePreis ? preisliste(projekt.wohnungen, n.erloes) : [];
  // Grobkosten des Wegs, der den Preis bestimmt: beim Vermieten dessen Baukosten (ohne eigene Zuschläge aufgeteilt).
  const kosten = weg?.art === 'miete' && n && m
    ? bkp({ baukosten: m.baukosten, hnf: m.hnf, kosten: { ...n.kosten, grund: m.baukostenJeM2, jeM2: m.baukostenJeM2, vonHand: true } }, !!projekt?.garage?.unterirdisch)
    : n ? bkp(n, !!projekt?.garage?.unterirdisch) : [];
  const voll = v ? Math.max(...v.koerper.map(k => k.geschosse.filter(g => g.art !== 'unter').length)) : 0;
  const plaene = sondernutzungImBericht(e.studie.lage);
  const rs = risikenRechnen({ studie: e.studie, variante: v, projekt, sondernutzung: plaene });
  const hang = !!v?.ort?.gelaende && v.ort.gelaende.spanne > 3;
  const plan = v && projekt ? bauzeit({ wohnungen: projekt.wohnungen.length, geschosse: voll, untergeschoss: v.koerper.some(k => k.geschosse.some(g => g.art === 'unter')) || !!projekt.garage?.unterirdisch, sondernutzung: !!v.vorbehalt, verfahrensrisiko: verfahrensrisiko(rs), hang }) : null;
  const en = energieRechnen({ variante: v, projekt, kanton: e.studie.lage.kanton ?? 'ZH', u: szenario?.u ?? null });
  const annahmen: Annahme[] = [
    ...(v?.annahmen ?? []).map(a => ({ titel: a.titel, wert: a.wert, quelle: a.herkunft.quelle })),
    ...(projekt?.annahmen ?? []).map(a => ({ titel: a.titel, wert: a.wert, quelle: a.herkunft.quelle })),
    ...(preise.length ? [{ titel: 'Preisliste je Wohnung', wert: 'Geschossfaktor', quelle: PREISLISTE_QUELLE }] : []),
    ...(kosten.length ? [{ titel: 'Grobkosten nach BKP', wert: '±25 %', quelle: BKP_QUELLE }] : []),
    ...(plan ? [{ titel: 'Bauzeit', wert: `${Math.round(plan.bauWochen / 4.33)} Monate Bau`, quelle: BAUZEIT_QUELLE }, { titel: 'Bewilligung', wert: 'ohne Einsprachen', quelle: BEWILLIGUNG_QUELLE }] : []),
    ...(en ? en.zeilen.filter(z => /Richtwert/.test(z.quelle)).map(z => ({ titel: `Energie, ${z.titel}`, wert: z.wert, quelle: z.quelle.replace(/^berechnet · /, '') })) : [{ titel: 'Energie', wert: 'nicht geprüft', quelle: 'Ohne Haus kein Energiekapitel' }]),
  ];
  // Kosten der Abklärungen: keine Quelle im Repository; als Annahme gekennzeichnet, vor dem Auftrag Offerte einholen.
  const RICHT = 'Annahme: Richtwert, nicht nachgesehen und nicht bestätigt; vor dem Auftrag Offerte einholen';
  const freigabe: Freigabe[] = [
    { titel: 'Preis', rolle: 'Entscheid Preis', kosten: null, kostenHerkunft: null, text: ohnePreis ? `${ohnePreis} Kaufpreis nach Prüfung festzulegen.` : 'Kaufpreis nach Prüfung festzulegen. Der Bericht zeigt die Kaufpreisempfehlung aus CALC, kein Angebot.' },
    { titel: 'Grundbuch und Dienstbarkeiten', rolle: 'Projektleitung', kosten: [50, 200], kostenHerkunft: `${RICHT} (Gebühr des Grundbuchamts)`, text: 'Grundbuchauszug beim Grundbuchamt bestellen: Dienstbarkeiten, Anmerkungen, Pfandrechte.' },
    { titel: 'Baugrund', rolle: 'Geologe, extern', kosten: [3_000, 10_000], kostenHerkunft: RICHT, text: 'Baugrund, Grundwasser und Altlasten prüfen lassen.' },
    { titel: 'Energie', rolle: 'Energieplaner, extern', kosten: [2_000, 6_000], kostenHerkunft: RICHT, text: 'Energienachweis, Wärmeerzeugung (Fernwärme oder Erdsonde) und PV bestätigen; der Bericht zeigt nur das Konzept.' },
    { titel: 'Bauamt', rolle: 'Projektleitung mit Architekt', kosten: null, kostenHerkunft: 'nach Gebührenordnung der Gemeinde, nicht nachgesehen', text: 'Vorabklärung beim Bauamt mit Lageplan und Schnitt dieser Studie.' },
    ...(v?.vorbehalt ? [{ titel: 'Vorbehalt', rolle: 'Projektleitung', kosten: null, kostenHerkunft: null, text: v.vorbehalt }] : []),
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
  const tafel = kostentafel(kosten, { abbruch: weg?.abbruch ?? 0, garage: !!projekt?.garage?.unterirdisch, hang: n?.kosten.hang ?? 0 });
  const kw = kennwerte({ projekt, variante: v, tafel });
  // Steht kein Preis da, weil die Flächen nicht zusammenpassen, nennt die Zusammenfassung auch keine Baukosten dieser Fläche; das Kostenblatt sagt, wofür seine gelten.
  const zf = zusammenfassung({ variante: v, projekt, szenario, szenarien, tafel: ohnePreis ? null : tafel, bauzeit: plan, datum: e.datum, leitidee: leitidee(szenario, v) });
  // Würdigung nur für Projektvarianten, die sich zählbar unterscheiden (wie die Seite Varianten), die Empfehlung zuerst.
  const emp = szenario;
  const wuerdigungen = v && szenarien && emp ? [emp, ...szenarien.szenarien.filter(x => x !== emp && (x.wohnungen !== emp.wohnungen || Math.abs(x.hnf - emp.hnf) > 0.03 * Math.max(emp.hnf, 1)))]
    .slice(0, 3).map(x => wuerdigen(x, x.fassaden[0].variante, x.id === szenarien.empfohlen, x.id === szenarien.unterVorbehalt?.id)) : [];
  kw.forEach(k => dazu({ art: /^Annahme/.test(k.quelle) ? 'annahme' : 'berechnet', quelle: `${k.titel}: ${k.quelle.replace(/^(berechnet · |Annahme: )/, '')}` }));
  rs.forEach(x => dazu({ art: 'annahme', quelle: `Risiko ${x.titel}: ${x.quelle}` }));
  en?.zeilen.forEach(z => dazu({ art: /^berechnet/.test(z.quelle) ? 'berechnet' : 'amtlich', quelle: `Energie, ${z.titel}: ${z.quelle.replace(/^berechnet · /, '')}` }));
  if (zf.bezugQuelle) dazu({ art: 'annahme', quelle: `Bezug: ${zf.bezugQuelle.replace(/^Annahme: /, '')}` });
  return {
    istEmpfehlung, vorbehalt, sondernutzung: plaene, gezeichnet: jeVariante, gezeigt, studie: e.studie, variante: v, szenarien, szenario, projekt, ohneProjekt: grund, eingabe: e.eingabe, bewertung: b, kennzahlen,
    kernsatz: gesperrt ? `${SCHUTZ_SATZ} Der Bericht zeigt Recht und Bewertung.` : kernsatz({ variante: v, projekt, bewertung: b, gezeichnet: hier, ohnePreis }), nachweis: v ? nachweisJeGeschoss(v) : [], preise, kosten, kostentafel: tafel, bauzeit: plan,
    zusammenfassung: zf, kennwerte: kw, wuerdigungen, weiterbearbeitung: weiterbearbeitung({ variante: v, projekt, szenario, kennwerte: kw, verfahren: plaene?.verfahren, abstaende: vorbehalt }),
    sensitivitaet: ohnePreis ? null : sensitivitaet(e.eingabe, b), risiken: flaechenBezug?.rot ? [{ gruppe: 'Abstimmung', titel: 'Fläche der Kalkulation', umfang: 'hoch', wahrscheinlichkeit: 'hoch', grund: flaechenBezug.satz, massnahme: 'Wert mit der gezeichneten Fläche nachrechnen, bevor ein Preis festgelegt wird.', quelle: 'berechnet · CALC gegen Grundrisse nach SIA 416' } as Risiko, ...rs] : rs,
    weiterbauen: weiterbauenRechnen({ variante: v, gebaeude: e.eingabe.grundlage.gebaeude ?? [], jahr: e.datum.getFullYear(), geschosshoehe: e.eingabe.annahmen.geschosshoehe, darf: e.studie.recht.vollgeschosse?.wert ?? null, luft: hoeheFrei(projekt) }), energie: en, annahmen, freigabe, landJeM2, weg, andererWeg: ohnePreis ? null : andererWeg, flaechenBezug, ohnePreis, ohneListe, zurEmpfehlung, quellen, luecken: e.luecken, kalkulation: e.kalkulation, datum: e.datum,
    parzellen: [e.studie.lage.parzelle.nummer, ...e.studie.dazu],
  };
}
