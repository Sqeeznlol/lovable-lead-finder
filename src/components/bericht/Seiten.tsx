import { huelleFrei } from '@/lib/architekt/huelle-frei';
import { useLayoutEffect, useRef, useState, type ComponentProps, type CSSProperties, type ReactNode } from 'react';
import { Lageplan } from '@/components/architekt/Lageplan';
import { Schnitt } from '@/components/architekt/Schnitt';
import { Grundriss } from '@/components/architekt/Grundriss';
import { GrundrissGanz } from '@/components/architekt/GrundrissGanz';
import { Uebersicht } from '@/components/architekt/Uebersicht';
import { schnittmarken } from '@/lib/architekt/projekt/schnitt-b';
import { freiTitel } from '@/lib/architekt/projekt/stempel';
import { geschosseText } from '@/lib/bericht/geschosse';
import { parkText } from '@/lib/architekt/projekt/garage';
import { fassadenOptionen } from '@/lib/architekt/projekt/fassadenschnitt';
import { gebaeudeText, gebaeudeVon, namenZusammen } from '@/lib/architekt/projekt/namen';
import { mitAttika } from '@/lib/architekt/projekt/dach-eintragen';
import { AnsichtBild, Axonometrie } from '@/components/architekt/Varianten';
import { andereOberflaeche, css, imSchatten, kleidKurz, kleidTitel, kleidVon } from '@/lib/architekt/projekt/kleid';
import { Fassadenschnitt } from '@/components/architekt/Fassadenschnitt';
import { achseDurch, aufAchse, grundstueckAufAchse } from '@/components/architekt/schnitt-daten';
import { VOLUMEN_ANNAHMEN } from '@/lib/architekt/volumen';
import { rechtTitel } from '@/lib/architekt/recht-satz';
import { ansichtenVon, zweiAnsichten } from '@/lib/architekt/projekt/ansicht';
import { himmelsrichtung } from '@/lib/architekt/projekt/ort';
import { schwerpunkt } from '@/lib/architekt/geometrie';
import { luftbildLv95 } from '@/lib/luftbild';
import { DRUCK_NAME, FUSS_SATZ, HINWEIS, WEG, flaecheText, type Bericht, type Gezeichnet, type Kennzahl } from '@/lib/bericht';
import { BEWILLIGUNG_QUELLE } from '@/lib/bericht/bauzeit';
import { ANHANG, FASSUNGEN, VISUALISIERUNG_IM_BERICHT, PREISE_AUF_ANFRAGE, QUELLEN_JE_BLATT, VERKAUF, WOERTER, ZEILEN_ANHANG, ZEILEN_HAUPT, preiseZeigen, preisGerundet, regelHaeuser, stuecke, stueckeNachHoehe, type Fassung } from '@/lib/bericht/fassung';
import { kennwertTitel, vorbehaltKurz, WUERDIGUNG_FOLGE } from '@/lib/bericht/zusammenfassung';
import { GENAUIGKEIT } from '@/lib/bericht/bkp';
import { befundSatz } from '@/lib/bericht/befund-stand';
import { zugangOrt } from '@/lib/bericht/zugang';
import { SCHRITTE } from '@/lib/bericht/sensitivitaet';
import type { Herkunft } from '@/lib/architekt/typen';
import type { Haus } from '@/lib/architekt/projekt/typen';

/**
 * Die Blätter des Aui-Berichts im Stil der Aui-Marke (docs/aui-marke.md): je Blatt eine Aussage als Titel,
 * ein Hauptelement, höchstens vier Kennzahlen, höchstens 60 Wörter Fliesstext (Klasse `aui-text`), Tabellen
 * höchstens 8 Zeilen, Herkunft als Fussnote, Prüfmaterial im Anhang. Zwei Fassungen: «Investoren» (14 Blätter
 * und Anhang) und «Verkauf» (8 Blätter, mit Tims Freigabe 9). Die Blätter rechnen nichts: sie zeigen das
 * Modell aus lib/bericht, das CALC unverändert übernimmt.
 *
 * Gedruckt ist jedes Blatt 297 × 210 mm (stil.ts); auf dem Schirm stehen dieselben Blätter untereinander,
 * auf 390 px einspaltig, hell und dunkel.
 */
const de = (n: number, s = 0) => n.toLocaleString('de-CH', { maximumFractionDigits: s, minimumFractionDigits: s });
const chf = (n: number) => `CHF ${de(Math.round(n))}`;
const mio = (n: number) => `${de(n / 1e6, 2)} Mio.`;
const m2 = (n: number) => `${de(n)} m²`;
const proz = (n: number) => `${de(n * 100)} %`;
const ART: Record<Herkunft['art'], string> = { amtlich: 'amtlich', berechnet: 'berechnet', annahme: 'Annahme' };
const herkunft = (h: Herkunft) => (h.art === 'annahme' && /^Annahme\b/.test(h.quelle) ? h.quelle : `${ART[h.art]} · ${h.quelle}`);
const ZAHLWORT = ['Keine', 'Eine', 'Zwei', 'Drei', 'Vier', 'Fünf', 'Sechs', 'Sieben', 'Acht', 'Neun', 'Zehn', 'Elf', 'Zwölf'];
const zahlwort = (n: number) => ZAHLWORT[n] ?? de(n);
const HAUS_WORT = ['keinem', 'einem', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht'];
/** Zeilen, die ein Titel im Druck braucht: rund 46 Zeichen je Zeile. */
const titelZeilen = (t: string) => Math.max(1, Math.ceil(t.length / 46));
/** Im Steckbrief und in der Würdigung ohne lange Klammern: wie die Studie die Figur sucht, steht bei den Varianten. */
export const ohneLangeKlammer = (t: string) => t.replace(/\s*\([^()]{60,}\)/g, '');
/** Wörter in einem Text, wie die Regel 4 sie zählt. */
export const woerter = (t: string) => t.split(/\s+/).filter(w => /[\p{L}\d]/u.test(w)).length;

/** Herkunft als Fussnote: die Nummer steht bei der Zahl, der Wortlaut unten auf dem Blatt und gesammelt im Anhang «Quellen». */
export function fussnoten() {
  const liste: string[] = [];
  const nr = (roh: string) => { const text = druckText(roh); let i = liste.indexOf(text); if (i < 0) { liste.push(text); i = liste.length - 1; } return i + 1; };
  const marke = (text: string, blatt?: number[]) => { const n = nr(text); if (blatt && !blatt.includes(n)) blatt.push(n); return <sup className="aui-fn" title={liste[n - 1]}>{n}</sup>; };
  return { liste, nr, marke };
}
/**
 * Wer den Preis festlegt, steht nur am Schirm in Aurora; gedruckt kein Vorname einer internen Person (Julian,
 * 19. Dezember: interne Wörter nicht ins Dokument).
 */
export function Preisentscheid() {
  return <> <span className="nur-schirm-inline">Tim legt den Preis fest.</span><span className="nur-druck-inline">Kaufpreis nach Prüfung festzulegen.</span></>;
}
/** Interne Namen und Wörter, die gedruckt nicht stehen; Fussnoten laufen durch `druckText`. */
export const INTERN = /\b(Julian|Julians|Tim|Tims|David|Davids)\b/;
export function druckText(t: string): string {
  return t
    .replace(/\b(?:Julian|Tim|David)(?: und (?:Julian|Tim|David))* entscheide[nt]\b/g, 'zu entscheiden')
    .replace(/\s*\((?:Julian|Tim|David)[^)]*\)/g, '')
    .replace(/\b(?:Julians|Tims) (Formel|Praxisformel)/g, 'Praxisformel')
    .replace(/\b(?:Julians|Tims|Davids) (Vorgaben?|Urteile?|Prüfung)/g, '$1')
    .replace(/\s*(?:von|laut|nach) (?:Julian|Tim|David)\b/g, '')
    .replace(/\b(?:Julian|Tim|David)\b:?\s*/g, '')
    // Werkstattsprache und Pfade des Repositorys gehören nicht ins Dokument (Jury 19. Dezember, Befund 13).
    .replace(/Entscheid \(Rolle «visum»\)|Rolle «visum»/g, 'Entscheid Preis')
    .replace(/[;,]?\s*docs\/[\w./-]+\.md(?:\s+Z\.\s*[\d–-]+(?:\s*bis\s*\d+)?)?/g, '')
    .replace(/\bRegeln? \d+(?:(?:, | und | bis )\d+)*/g, 'Erfahrungswert aus Wettbewerben')
    .replace(/\bJurybericht Felsenrain\b/g, 'Jurybericht eines Wettbewerbs')
    .replace(/\bSporthalle S\./g, 'Wettbewerbsunterlagen S.')
    .replace(/\bVorgaben von CALC\b/g, 'Vorgaben der Kalkulation')
    .replace(/\(\s*\)/g, '').replace(/\s{2,}/g, ' ').replace(/\s+([;,.)])/g, '$1');
}
/** Ist der Satz ein Herkunftsnachweis (dann Fussnote) oder ein Inhalt (dann bleibt er stehen)? */
export const istHerkunft = (t: unknown): t is string => typeof t === 'string' && /^(amtlich|berechnet|Annahme)\b/.test(t);

/** Sätze bis zum Wortbudget; der Rest steht im Anhang. */
export function kuerzen(saetze: string[], budget: number): string[] {
  const aus: string[] = [];
  let n = 0;
  for (const s of saetze) { const w = woerter(s); if (n + w > budget) break; aus.push(s); n += w; }
  return aus;
}

/** Das Wortzeichen «aui» als Schrift im Bild: Fraunces wird mit der Seite geladen und ins PDF eingebettet. */
export function Wortzeichen({ hell = false, className }: { hell?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 96 56" className={className} role="img" aria-label="aui">
      <text x="2" y="44" fontFamily="'Aui Fraunces', Fraunces, Georgia, serif" fontSize="48" fontWeight="600" letterSpacing="-1.5" fill={hell ? '#F6F3EE' : 'var(--aui-grund, #173F3F)'}>au<tspan fill={hell ? '#E9946A' : 'var(--aui-akzent, #C8693C)'}>i</tspan></text>
    </svg>
  );
}

interface Rahmen { projekt: string; ort: string; parzelle: string; datum: string; fn: ReturnType<typeof fussnoten>; /** Ohne gespeicherte Kalkulation: jedes Blatt trägt «Entwurf». */ entwurf: boolean }

/** Zeichen, die gedruckt in eine der zwei Spalten der Fussnoten passen (8 pt auf 126 mm), und die Höhe einer Zeile, Millimeter. */
const NOTE = { zeichen: 88, zeile: 3.75 };
/** So hoch werden die Fussnoten eines Blatts gedruckt, Millimeter: zwei Spalten, je Reihe die längere. */
export function notenHoehe(texte: string[]): number {
  let h = 0;
  for (let i = 0; i < texte.length; i += 2) h += Math.max(...texte.slice(i, i + 2).map(t => Math.ceil(t.length / NOTE.zeichen))) * NOTE.zeile + 0.3;
  return h;
}

function Blatt({ r, nr, kapitel, aussage, unter, noten, deck = false, anhang = false, children, bildHoehe, notenPlatz = Infinity }: {
  /** So viel Höhe lässt der Inhalt den Fussnoten, Millimeter: brauchen sie mehr, stehen sie auf einem Folgeblatt statt abgeschnitten. */
  notenPlatz?: number;
  r: Rahmen; nr: string; kapitel: string; aussage?: ReactNode; unter?: ReactNode; noten: number[]; deck?: boolean; anhang?: boolean; children: ReactNode;
  /** Höhe des Hauptbilds im Druck, Millimeter (Platz nach Titel und Kennzahlen). */
  bildHoehe?: number;
}) {
  const liste = [...noten].sort((a, b) => a - b), folgt = notenHoehe(liste.map(n => r.fn.liste[n - 1])) > notenPlatz;
  // Jede Fussnote auf eigener Zeile, Ziffer in eigener Spalte (Jury 19. Dezember: Ziffern klebten am Text davor).
  const fuss = <ol className="aui-noten">{liste.map(n => <li key={n}><span className="aui-fn-nr">{n}</span><span>{r.fn.liste[n - 1]}</span></li>)}</ol>;
  const rahmen = (nummer: string, inhalt: ReactNode, folge = false) => (
    <section className={`aui-blatt ${deck ? 'aui-deck' : ''} ${anhang ? 'aui-anhang' : ''}`} data-blatt={nummer} data-kapitel={kapitel} aria-label={`${kapitel}, Blatt ${nummer}`}
             {...(folge ? { 'data-folgeblatt': '' } : {})} style={bildHoehe ? ({ '--bild-hoehe': `${bildHoehe}mm` } as CSSProperties) : undefined}>
      {r.entwurf && <div className="aui-entwurf" aria-hidden data-entwurf>Entwurf</div>}
      {!deck && <div className="aui-kopf"><span className="flex min-w-0 items-center gap-2"><Wortzeichen /><span className="truncate">{r.projekt} · {kapitel}</span></span><span className="shrink-0">{r.entwurf ? 'Entwurf · ' : ''}{r.ort}</span></div>}
      <div className="aui-inhalt">{inhalt}</div>
      {!deck && <div className="aui-fuss"><span>Parzelle {r.parzelle} · {r.ort}</span><span>{FUSS_SATZ}</span><span className="tabular-nums">{r.datum} · Seite {nummer}</span></div>}
    </section>
  );
  return (
    <>
      {rahmen(nr, <>
        {aussage && <h2 className="aui-aussage">{aussage}</h2>}
        {unter && <p className="aui-unter">{unter}</p>}
        {children}
        {folgt ? <p className="aui-noten">Fussnoten auf Seite {nr}b</p> : liste.length > 0 && fuss}
      </>)}
      {folgt && rahmen(`${nr}b`, <><h2 className="aui-aussage">{kapitel}: Fussnoten</h2>{fuss}</>, true)}
    </>
  );
}

/** Ab so vielen Zeichen bricht eine Zelle um: ein langer Wert schob sonst die ganze Tabelle über den Blattrand (Bülach, «mindestens 10 m, vor der Hauptwohnseite …»). */
const LANG = 30;
function Tabelle({ kopf, zeilen, rechts = [], fuss, gross = false }: { kopf: string[]; zeilen: ReactNode[][]; rechts?: number[]; fuss?: ReactNode[]; /** Grösser gesetzt, wo die Tabelle das Blatt allein trägt. */ gross?: boolean }) {
  const k = (i: number) => (rechts.includes(i) ? 'r' : undefined);
  return (
    <table className={`aui-tabelle${gross ? ' aui-gross' : ''}`}>
      <thead><tr>{kopf.map((x, i) => <th key={i} scope="col" className={k(i)}>{x}</th>)}</tr></thead>
      <tbody>{zeilen.map((z, j) => <tr key={j}>{z.map((c, i) => <td key={i} data-titel={kopf[i]} className={typeof c === 'string' && c.length > LANG ? `${k(i) ?? ''} aui-lang` : k(i)}>{c}</td>)}</tr>)}</tbody>
      {fuss && <tfoot><tr>{fuss.map((c, i) => <td key={i} data-titel={kopf[i]} className={k(i)}>{c}</td>)}</tr></tfoot>}
    </table>
  );
}

function Zahl({ titel, wert, unter, note, rot }: { titel: string; wert: ReactNode; unter?: ReactNode; note?: ReactNode; /** Die Zeile darunter widerspricht der Zahl: in der Farbe der Befunde. */ rot?: boolean }) {
  return (
    <div className="aui-kennzahl" data-kennzahl>
      <p className="aui-etikett">{titel}</p>
      <p className="aui-zahl tabular-nums">{wert}</p>
      {(unter || note) && <p className="aui-uz" data-rot={rot || undefined} style={rot ? { color: 'var(--aui-akzent-text)' } : undefined}>{unter}{note}</p>}
    </div>
  );
}

function Balken({ titel, wert, max, text, akzent = false }: { titel: string; wert: number; max: number; text: string; akzent?: boolean }) {
  return (
    <div className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_auto] items-center gap-3 text-sm">
      <span>{titel}</span>
      <span className={`aui-balken ${akzent ? 'aui-akzent' : ''}`}><span style={{ width: `${Math.max(0.5, Math.min(100, (wert / Math.max(max, 1)) * 100))}%` }} /></span>
      <span className="tabular-nums">{text}</span>
    </div>
  );
}

/** Franken ohne «CHF» in der Zahl: die Einheit steht im Etikett, damit «4.24 Mio.» in einer Zeile bleibt (Jury 19. Dezember). */
const kennzahlWert = (k: Kennzahl, ohne: string) => k.wert == null ? ohne : k.einheit === 'chf' ? mio(k.wert) : k.einheit === 'm2' ? m2(k.wert) : k.einheit === 'chfm2' ? de(k.wert) : de(k.wert);
const kennzahlTitel = (k: Kennzahl) => (k.einheit === 'chf' || k.einheit === 'chfm2' ? `${k.titel}, CHF` : k.titel);

/** Struktur der Musterfläche je Aussenwand (Annahme bis zur Materialwahl, wie die Farben der Zeichnung). */
const STRUKTUR: Record<'putz' | 'holz' | 'klinker', string> = {
  putz: 'radial-gradient(rgb(0 0 0 / .07) 1px, transparent 1.2px), radial-gradient(rgb(255 255 255 / .18) 1px, transparent 1.2px)',
  holz: 'repeating-linear-gradient(90deg, transparent 0 11.5%, rgb(0 0 0 / .22) 11.5% 12.5%), repeating-linear-gradient(90deg, rgb(255 255 255 / .06) 0 3%, transparent 3% 7%)',
  klinker: 'repeating-linear-gradient(0deg, transparent 0 15%, rgb(235 230 220 / .9) 15% 17%), repeating-linear-gradient(90deg, transparent 0 31%, rgb(235 230 220 / .9) 31% 33%)',
};

/** Breite des Schnitts auf dem Blatt in CSS-Bildpunkten: 261 mm Satzspiegel. */
const SCHNITT_DRUCK = Math.round((261 * 96) / 25.4);
/** Die Massstäbe, aus denen der Schnitt im Druck wählt. */
/** Platz des Situationsplans auf dem Blatt «Umgebung», Millimeter: Legende rechts daneben (70 mm), Höhe nach Titel und Satz. */
const SITUATION = { druck: { b: 185, h: 130 } };

export const SCHNITT_MASSSTAEBE = [100, 200, 250, 500, 1000];
/** So hoch darf der Schnitt gedruckt werden, damit Angaben (bis 27 mm) und Legende darunter Platz haben, CSS-Bildpunkte: 119 mm. */
const SCHNITT_HOCH = (119 * 96) / 25.4;
/** Der Schnitt im grössten runden Massstab, bei dem er in Breite und Höhe aufs Blatt passt: die Höhe liest er am gezeichneten Bild. */
function SchnittDruck(p: ComponentProps<typeof Schnitt>) {
  const [ab, setAb] = useState(0), ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const kasten = ref.current?.querySelector('svg')?.getAttribute('viewBox')?.split(' ').map(Number);
    if (kasten && kasten[3] > SCHNITT_HOCH && ab < SCHNITT_MASSSTAEBE.length - 1) setAb(ab + 1);
  }, [ab, p.koerper, p.lage, p.gelaende]);
  return <div ref={ref}><Schnitt {...p} druck={{ breite: SCHNITT_DRUCK, massstaebe: SCHNITT_MASSSTAEBE.slice(ab) }} /></div>;
}

/** Bilder der Visualisierung (`src/lib/architekt/visualisierung/`) als Adressen, sobald gezeichnet; sonst Axonometrie und Luftbild. */
export interface BerichtBilder { garten?: string; vogel?: string; abend?: string }

export function Seiten({ b, ort, fassung = 'investoren', bilder: bilderEin = {}, projektname, mitVisualisierung = VISUALISIERUNG_IM_BERICHT }: { b: Bericht; ort: string; fassung?: Fassung; bilder?: BerichtBilder; projektname?: string | null; mitVisualisierung?: boolean }) {
  // Ohne die Weiche kein Bild der Visualisierung, auch wenn eines gezeichnet ist (Julian, 19. Dezember: «Bilder vorerst weglassen»).
  const bilder: BerichtBilder = mitVisualisierung ? bilderEin : {};
  const s = b.studie, v = b.variante, p = b.projekt, bw = b.bewertung, n = bw.neubau;
  const recht = s.recht, lage = s.lage;
  const fn = fussnoten();
  const kanton = lage.kanton ?? 'ZH';
  // Ein Projekt hat einen Namen (Jury 19. Dezember: «Kloten» statt «OBERSEE»); ohne Namen Parzelle und Ort.
  const titel = projektname?.trim() || `${recht.gemeinde || ort}, Parzelle ${b.parzellen.join(', ')}`;
  const r: Rahmen = {
    projekt: projektname?.trim() || `${DRUCK_NAME} ${recht.gemeinde || ''}`.trim(), ort: `${recht.gemeinde || ort} ${kanton}`.trim(),
    parzelle: b.parzellen.join(', '), datum: b.datum.toLocaleDateString('de-CH'), fn, entwurf: !b.kalkulation,
  };
  const ohneKalk = !b.kalkulation;
  /** Ohne gespeicherte Kalkulation steht nie «CHF 0»: eine Null hiesse dort «nicht geladen». */
  const geld = (x: number | null | undefined, kurz = false) => (x == null || (ohneKalk && Math.abs(x) < 0.5) ? 'aus CALC laden' : kurz ? `CHF ${mio(x)}` : chf(x));
  const [e0, n0] = schwerpunkt(lage.parzelle.umriss);
  const breite = Math.max(120, Math.min(260, Math.sqrt(v?.grundstueckM2 ?? lage.parzelle.flaeche) * 4));
  const hoehe = (breite * 9) / 16;
  const umrisse = [lage.parzelle, ...lage.nachbarn.filter(x => s.dazu.includes(x.nummer))].map(x => x.umriss);
  const zuBild = ([e, nn]: [number, number]) => `${((e - (e0 - breite / 2)) / breite) * 1600},${((n0 + hoehe / 2 - nn) / hoehe) * 900}`;
  const feld = v?.baufeld ?? s.feld;
  const schnittLinie = (() => {
    if (!v?.koerper[0]) return null;
    const a = achseDurch(v.koerper[0]), g = grundstueckAufAchse(a, v.baufeld.grundstueck);
    return g ? { a: aufAchse(a, g[0] - 4), b: aufAchse(a, g[1] + 4), blick: a.blick } : null;
  })();
  const fassade = b.szenario?.fassaden[0] ?? null;
  const tg = p?.garage ?? null;
  const attika = !!v?.koerper.some(mitAttika), dachgeschoss = !attika && !!v?.koerper.some(k => k.schraegdach?.bewohnt);
  const massgebend = bw.massgebend ? WEG[bw.massgebend] : null;
  /** Ohne Preis nennt auch kein Satz aus CALC einen Betrag: er gehörte zur selben falschen Fläche. */
  const ohneBetrag = (l: string[]) => (b.ohnePreis ? l.filter(t => !/CHF|Franken|Mio\./.test(t)) : l);
  const anteil = v && v.ziffer.zulaessig > 0 ? v.ziffer.erreicht / v.ziffer.zulaessig : null;
  // Ohne Ziffer (Quartiererhaltungszone) ist die Ausnützung ein Ergebnis der Hülle, kein Anteil an einer zulässigen.
  const huelle = !!v?.ziffer.huelle;
  const ergebnis = v && huelle ? `Keine Ziffer: die Hülle ergibt eine Ausnützung von ${proz(v.ziffer.erreicht / Math.max(1, v.ziffer.flaeche))}` : null;
  // Hält das gezeichnete Haus ein Mass nicht, ist das die Aussage, nicht seine Wohnungen.
  const unzulaessig = rechtTitel(p, b.szenarien?.empfohlen == null);
  // Eine Zeile, sonst brauchen die Fussnoten ein eigenes Blatt: ein Haus mit einer Form heisst nach ihr, ohne das Geschoss unter dem Dach.
  const haeuser = v ? gebaeudeVon(v.koerper) : [], form = haeuser.length === 1 && haeuser[0].art !== 'haus' ? haeuser[0].art : null;
  const kurzAussage = unzulaessig ? unzulaessig : v && p
    ? `${zahlwort(p.wohnungen.length)} Wohnungen in ${form ? (form === 'versatz' ? 'einem versetzten Haus' : gebaeudeText(v.koerper, { dativ: true })) : `${HAUS_WORT[haeuser.length] ?? de(haeuser.length)} ${haeuser.length === 1 ? 'Haus' : 'Häusern'}${attika || dachgeschoss ? ` mit ${attika ? 'Attika' : 'Dachgeschoss'}` : ''}`}`
    : v ? `${flaecheText(b.gezeichnet[v.art] ?? { wohnungen: v.hnf, laden: 0 })} in ${gebaeudeText(v.koerper, { dativ: true, zahl: n => HAUS_WORT[n] ?? de(n) })}` : 'Hier lässt die Studie kein Haus zu';
  /** Luftbild mit der Parzelle; `voll` füllt das ganze Feld (Titel), Bild und Umriss gleich beschnitten, die Parzelle in der Mitte. */
  const luftbild = (bildLabel: string, voll = false) => (
    <figure className={`relative overflow-hidden bg-muted ${voll ? 'h-full w-full' : 'rounded-[3px]'}`}>
      <img src={luftbildLv95(e0, n0, breite, 1600)} alt={bildLabel} className={`block w-full object-cover ${voll ? 'h-full' : 'aspect-[16/9]'}`} style={voll ? { maxHeight: 'none' } : undefined} crossOrigin="anonymous" />
      <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
        {umrisse.flatMap((f, i) => f.map((vv, j) => <path key={`${i}-${j}`} d={`M${vv[0].map(zuBild).join('L')}Z`} fill="rgb(200 105 60 / 0.28)" stroke="#F6F3EE" strokeWidth="5" />))}
      </svg>
      <figcaption className="absolute bottom-1 right-2 text-[10px] text-white/90 print:text-[6.5pt]">Luftbild SWISSIMAGE © swisstopo</figcaption>
    </figure>
  );
  const luftLabel = `Luftbild mit ${b.parzellen.length > 1 ? 'den Parzellen' : 'der Parzelle'} ${b.parzellen.join(', ')}`;
  /** Ein Bild der Visualisierung mit Unterschrift; Quelle als Fussnote, wo ein Blatt sie trägt. */
  const visBild = (url: string, alt: string, klasse = '') => (
    <figure className={`aui-vis relative w-full overflow-hidden rounded-[3px] ${klasse}`}>
      <img src={url} alt={alt} className="block h-full w-full object-cover" />
      <figcaption className="absolute bottom-1 right-2 text-[10px] text-white/90 print:text-[6.5pt]">Visualisierung aus dem Projekt</figcaption>
    </figure>
  );
  /** Das Projekt als Bild ohne Visualisierung: Axonometrie auf Sand, ohne Projekt der Lageplan (Marke 5: keine erfundenen Bilder). */
  const bauBild = (klasse = 'aui-bild') => huelleFrei(b.projekt) && b.szenario && fassade && v
    ? <div className={klasse} data-bild="axonometrie" style={{ background: 'var(--aui-sand)' }}><Axonometrie s={b.szenario} f={fassade} grundstueck={v.baufeld.grundstueck} gelaende={v.ort?.gelaende ?? null} /></div>
    : <div className={klasse} data-bild="lageplan"><Lageplan lage={lage} feld={feld} koerper={v?.koerper ?? []} dazu={s.dazu} titel={`Lageplan ${b.parzellen.join(', ')}`} /></div>;
  /**
   * Titelbild: mit der Weiche die Visualisierung (Bild «garten»), sonst das Luftbild SWISSIMAGE mit der Parzelle,
   * wie die bestätigte Probe vom 19. Dezember.
   */
  const titelbild = bilder.garten
    ? <div className="aui-bild" data-titelbild="visualisierung">{visBild(bilder.garten, `Visualisierung ${titel}`, 'h-full')}</div>
    : <div className="aui-bild" data-titelbild="luftbild">{luftbild(luftLabel, true)}</div>;
  /** Das zweite grosse Bild (Kernaussage, Projekt im Verkauf): Vogelschau mit der Weiche, sonst Axonometrie oder Lageplan. */
  const zweitbild = bilder.vogel ? <div className="aui-bild aui-fuellbild">{visBild(bilder.vogel, `Vogelschau ${titel}`, 'aui-voll')}</div> : bauBild();

  const lagepunkte: { titel: string; wert: string; h?: string }[] = v?.ort ? [
    { titel: 'Zugang', wert: [zugangOrt(v) ? `Zugang ${zugangOrt(v)}` : null, v.ort.laerm != null ? `Lärm von ${himmelsrichtung(v.ort.laerm)}` : 'keine Strasse am Grundstück'].filter(Boolean).join(', ') },
    { titel: 'Sonne', wert: `mittags von ${himmelsrichtung(v.ort.sonne.mittag)}`, h: 'berechnet · Sonnenstand 20. März und 21. Dezember' },
    b.eingabe.umfeld.oev
      ? { titel: 'Öffentlicher Verkehr', wert: `Güteklasse ${b.eingabe.umfeld.oev}`, h: 'amtlich · Bundesamt für Raumentwicklung' }
      : { titel: 'Gelände', wert: v.ort.gelaende ? `${de(v.ort.gelaende.neigung * 100, 1)} % Gefälle${v.ort.gelaende.fall != null ? ` nach ${himmelsrichtung(v.ort.gelaende.fall)}` : ''}` : 'nicht geladen', h: v.ort.gelaende ? 'amtlich · Geländemodell des Bundes' : undefined },
  ] : [];

  // Wohnungen nach Typ (Regel 5: zusammengefasst statt jede Wohnung).
  const typen = p ? [...new Set(p.wohnungen.map(w => w.zimmer))].sort((a, c) => a - c).map(z => {
    const ws = p.wohnungen.filter(w => w.zimmer === z);
    const hnf = ws.map(w => w.hnf), aussen = ws.map(w => w.balkon);
    const preise = b.preise.filter(x => x.zimmer === z).map(x => x.preis);
    return { zimmer: z, anzahl: ws.length, ws, hnfMin: Math.min(...hnf), hnfMax: Math.max(...hnf), hnfMittel: hnf.reduce((x, y) => x + y, 0) / ws.length,
      aussen: aussen.reduce((x, y) => x + y, 0) / ws.length, geschosse: [...new Set(ws.map(w => w.geschoss))], preisAb: preise.length ? Math.min(...preise) : null };
  }) : [];
  // Im Verkauf zeigen die Typenblätter die zwei verkaufsstärksten Typen: die grössten, nicht die kleinsten (Jury 19. Dezember).
  const verkaufsTypen = [...typen].sort((a, c) => c.zimmer - a.zimmer || c.hnfMittel - a.hnfMittel).slice(0, 2);
  const spanne = (a: number, c: number) => (Math.round(a) === Math.round(c) ? m2(a) : `${de(a)} bis ${m2(c)}`);
  const regelVon = (h: Haus | undefined) => { const g = h && (h.grundrisse.find(x => /1\. Obergeschoss/.test(x.geschoss.name)) ?? h.grundrisse.find(x => x.geschoss.name === 'Erdgeschoss') ?? h.grundrisse[0]); return h && g ? { h, g } : null; };
  const regel = regelVon(p?.haeuser.find(h => h.grundrisse.length > 0));
  const grundrissVon = (zimmer: number) => {
    if (!p) return null;
    const w = p.wohnungen.find(x => x.zimmer === zimmer);
    const h = w ? p.haeuser.find(x => x.name === w.haus) ?? p.haeuser[0] : p.haeuser[0];
    const g = (w && h?.grundrisse.find(x => x.geschoss.name === w.geschoss)) ?? regel?.g;
    return h && g ? { h, g } : null;
  };

  // Varianten: nur Unterschiede, die zählen (andere Wohnungszahl oder über 3 % Fläche).
  const zaehlt = (x: { wohnungen: number; hnf: number }, e: { wohnungen: number; hnf: number }) => x.wohnungen !== e.wohnungen || Math.abs(x.hnf - e.hnf) > 0.03 * Math.max(e.hnf, 1);
  const empfohlen = b.szenarien?.szenarien.find(x => x.id === (b.szenario?.id ?? b.szenarien!.zuerst)) ?? null;
  const projektVarianten = empfohlen ? b.szenarien!.szenarien.filter(x => x === empfohlen || zaehlt(x, empfohlen)) : [];
  /** Wie die gezeigte Variante heisst: die Empfehlung der Studie, oder nur gewählt (stand.ts). */
  const wort = b.istEmpfehlung ? 'Empfehlung' : b.vorbehalt ? 'unter Vorbehalt' : 'gewählt';
  const volumen = s.varianten.map(x => b.gezeigt[x.art] ?? x).filter(x => !('grund' in x) && x.art !== 'zustimmung').slice(0, 3) as Exclude<typeof s.varianten[number], { grund: string }>[];

  const befunde = (p?.befunde ?? []).filter(x => !x.ok);
  // Gleiche Befunde je Haus einmal sagen (Regel 7).
  const befundArten = [...new Map(befunde.map(x => [`${x.regel}|${x.soll}`, x])).values()], befundSaetze = befundArten.map(x => {
    const haeuser = [...new Set(befunde.filter(y => y.regel === x.regel && y.soll === x.soll).map(y => y.wo).filter(Boolean))];
    return `${x.hart ? 'Verletzt' : 'Hinweis'}: ${x.regel}${haeuser.length ? ` (${haeuser.join(', ')})` : ''}. ${x.ist}, verlangt ${x.soll}.`;
  });
  const offen = [
    ...(tg && tg.plaetze < tg.noetig ? [`Parkierung: ${tg.plaetze} von ${tg.noetig} nötigen Plätzen`] : []),
    ...(p && !tg ? ['Parkierung: keine geplant'] : []),
    ...(befunde.some(x => x.hart) ? [`${befunde.filter(x => x.hart).length} Regel${befunde.filter(x => x.hart).length > 1 ? 'n' : ''} im Grundriss verletzt`] : []),
    ...(ohneKalk ? ['Kalkulation: Vorgaben von CALC, Bestand und Abbruch nicht geladen'] : []),
  ];

  // ---------------------------------------------------------------- Investoren, Hauptteil
  const blaetter: ReactNode[] = [];
  // Nummern beim Bauen vergeben, in der Folge der Aufrufe (nicht nach der Länge der Liste: push wertet alle Blätter vorher aus).
  let haupt = 0, anh = 0;
  const blatt = (kapitel: string, art: { deck?: boolean; anhang?: boolean } = {}) => ({ kapitel, nr: art.anhang ? `A${++anh}` : String(++haupt), noten: [] as number[], ...art });

  const deckblatt = (verkauf: boolean) => {
    const x = blatt(verkauf ? 'Titelbild' : 'Deckblatt', { deck: true });
    return (
      <Blatt key={x.kapitel} r={r} nr={x.nr} kapitel={x.kapitel} noten={[]} deck>
        {titelbild}
        <div className="aui-band">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 space-y-2">
              <p className="aui-titel">{titel}</p>
              <p className="aui-uz">{kurzAussage}{verkauf ? '' : ` · ${FASSUNGEN[fassung]}`}{r.entwurf ? ' · Entwurf ohne gespeicherte Kalkulation' : ''}</p>
              <p className="aui-etikett">{b.parzellen.length > 1 ? 'Parzellen' : 'Parzelle'} {b.parzellen.join(', ')}{lage.parzelle.egrid ? ` · EGRID ${lage.parzelle.egrid}` : ''} · {r.datum}</p>
            </div>
            <Wortzeichen hell className="h-10 w-auto shrink-0 print:h-[14mm]" />
          </div>
        </div>
      </Blatt>
    );
  };

  const kernaussage = () => {
    // Zusammenfassung (Lücke 2, Regeln 3 bis 5): Steckbrief, Ziele erfüllt oder nicht, endet mit Bezug und Kostenband.
    const x = blatt('Zusammenfassung');
    const z = b.zusammenfassung;
    return (
      <Blatt key={x.kapitel} r={r} nr={x.nr} kapitel={x.kapitel} noten={x.noten} notenPlatz={titelZeilen(kurzAussage) > 1 ? 8 : 36} aussage={kurzAussage}
             unter={<>{`${v ? `Auf ${m2(v.grundstueckM2)} Grundstück in ${recht.gemeinde}` : recht.gemeinde}${bw.empfehlung != null && massgebend && !b.ohnePreis ? `; Kaufpreisempfehlung über den ${massgebend}` : ''}.`}{b.vorbehalt ? ` Unter Vorbehalt: ${vorbehaltKurz(b.vorbehalt)}.` : ''}{z.schluss ? <> {z.schluss}{z.bezugQuelle && fn.marke(z.bezugQuelle, x.noten)}</> : null}</>}>
        <div className="aui-kennzahlen">
          {b.kennzahlen.slice(0, 4).map(k => <Zahl key={k.titel} titel={kennzahlTitel(k)} wert={kennzahlWert(k, k.ohne ?? (k.einheit === 'chf' ? 'aus CALC laden' : '–'))} unter={k.unter} rot={k.rot} note={fn.marke(herkunft(k.herkunft), x.noten)} />)}
        </div>
        <div className="aui-spalten">
          <div data-steckbrief>
            <p className="aui-etikett">Steckbrief</p>
            <Tabelle kopf={['', '']} zeilen={z.steckbrief.map(y => [y.titel, ohneLangeKlammer(druckText(y.wert))])} />
          </div>
          <div data-ziele>
            <p className="aui-etikett">Ziele der Studie</p>
            <ul className="aui-satzliste" style={{ listStyle: 'none', paddingLeft: 0 }}>
              {z.ziele.map(y => <li key={y.titel} data-erfuellt={y.erfuellt} style={y.erfuellt ? undefined : { color: 'var(--aui-akzent-text)' }}>{y.erfuellt ? '✓' : '✗'} {y.titel}: {druckText(y.satz)}</li>)}
            </ul>
          </div>
        </div>
      </Blatt>
    );
  };


  const lageBlatt = (verkauf: boolean) => {
    const x = blatt('Lage');
    return (
      <Blatt key={x.kapitel} r={r} nr={x.nr} kapitel={x.kapitel} noten={x.noten} aussage={verkauf ? `Wohnen in ${recht.gemeinde}` : `${m2(v?.grundstueckM2 ?? lage.parzelle.flaeche)} in ${recht.zone || 'der Bauzone'}`} bildHoehe={125}>
        <div className="aui-spalten aui-8-4">
          <div className="aui-bild">{verkauf ? luftbild(luftLabel) : <Uebersicht perimeter={umrisse} titel={`Übersicht 1:10'000 mit ${b.parzellen.length > 1 ? 'den Parzellen' : 'der Parzelle'} ${b.parzellen.join(', ')}`} />}</div>
          <div className="space-y-4">
            {lagepunkte.length ? lagepunkte.map(l => <div key={l.titel}><p className="aui-etikett">{l.titel}{l.h && fn.marke(l.h, x.noten)}</p><p className="aui-text">{l.wert}</p></div>)
              : <p className="aui-text">Der Ort ist ohne Haus nicht gerechnet.</p>}
          </div>
        </div>
      </Blatt>
    );
  };

  const baurecht = () => {
    const x = blatt('Baurecht');
    const zeilen = s.zeilen.slice(0, ZEILEN_HAUPT);
    // Viele lange Regeln oder ein Satz zum Gestaltungsplan darunter: normale Schrift statt der grossen, sonst laufen sie unter den Blattrand.
    const reihen = zeilen.reduce((m, z) => m + Math.max(Math.ceil(z.titel.length / 34), Math.ceil(z.wert.length / 60)), 0);
    return (
      <Blatt key={x.kapitel} r={r} nr={x.nr} kapitel={x.kapitel} noten={x.noten}
             aussage={recht.ziffer ? `${recht.kuerzel || recht.zone}: ${recht.ziffer.art === 'BMZ' ? `Baumassenziffer ${de(recht.ziffer.wert, 2)}` : `Ausnützung ${proz(recht.ziffer.wert)}`}` : `${recht.zone || 'Zone'} ohne Ziffer`}
             unter={recht.erlass ? `${recht.erlass.titel}, Stand ${recht.erlass.stand}` : 'Bauordnung nicht eingelesen: kantonales Recht'}>
        <Tabelle gross={reihen <= 9 && !b.sondernutzung} kopf={['Regel', 'Wert']} rechts={[1]} zeilen={zeilen.map(z => [<>{z.titel}{fn.marke(herkunft(z.herkunft), x.noten)}</>, z.wert])} />
        {s.zeilen.length > ZEILEN_HAUPT && <p className="aui-uz">Weitere {s.zeilen.length - ZEILEN_HAUPT} Regeln im Anhang.</p>}
        {b.sondernutzung && <p className="aui-text" data-sondernutzung>{b.sondernutzung.satz}{fn.marke(b.sondernutzung.quelle, x.noten)}</p>}
        {v && new Set(v.koerper.map(k => k.zone)).size > 1 && <p className="aui-text" data-andere-zone>Häuser in anderen Zonen der Parzelle folgen deren Recht: {geschosseText(v.koerper)}.</p>}
      </Blatt>
    );
  };

  const setzung = () => {
    const x = blatt('Setzung');
    const saetze = kuerzen(v?.setzung ?? [], 40);
    return (
      <Blatt key={x.kapitel} r={r} nr={x.nr} kapitel={x.kapitel} noten={x.noten} aussage={v ? `Baufeld ${m2(feld.m2)}, ${proz(feld.m2 / v.grundstueckM2)} des Grundstücks` : 'Baufeld'} bildHoehe={130}>
        <div className="aui-spalten aui-7-5">
          <div className="aui-bild"><Lageplan lage={lage} feld={feld} koerper={v?.koerper ?? []} dazu={s.dazu} schnitt={schnittLinie} titel="Baufeld und Häuser, Schnittlinie A–A" /></div>
          <div className="space-y-3">
            <Zahl titel="Häuser" wert={v ? de(gebaeudeVon(v.koerper).length) : '–'} unter={v ? geschosseText(v.koerper) : undefined} />
            {saetze.map((t, i) => <p key={i} className="aui-text">{druckText(t)}</p>)}
          </div>
        </div>
      </Blatt>
    );
  };

  const ausnuetzung = () => {
    const x = blatt('Ausnützung');
    const az = v?.ziffer.art !== 'BMZ', e = az ? 'm²' : 'm³';
    return (
      <Blatt key={x.kapitel} r={r} nr={x.nr} kapitel={x.kapitel} noten={x.noten} aussage={ergebnis ?? (anteil != null ? `${proz(anteil)} der zulässigen ${az ? 'Ausnützung' : 'Baumasse'} genutzt` : 'Keine Ziffer')}
             unter={huelle ? 'Geschosse, Höhe, Bautiefe und Abstände begrenzen; Begründung im Anhang.' : v?.begrenzt === 'ziffer' ? 'Die Ziffer ist ausgeschöpft.' : v?.begrenzt === 'wohnanteil' ? 'Der Wohnanteil des Zonenplans begrenzt.' : 'Das Baufeld begrenzt; Begründung im Anhang.'}>
        {v && (<>
          <div className="aui-kennzahlen">
            <Zahl titel={huelle ? 'Aus der Hülle' : 'Zulässig'} wert={`${de(v.ziffer.zulaessig)} ${e}`} unter={v.ziffer.bonusText ?? undefined} note={recht.ziffer ? fn.marke(herkunft(recht.ziffer.herkunft), x.noten) : undefined} />
            <Zahl titel="Genutzt" wert={`${de(v.ziffer.erreicht)} ${e}`} note={fn.marke('berechnet · Volumenstudie, Geschoss für Geschoss (Anhang)', x.noten)} />
          </div>
          <div className="space-y-2">
            <Balken titel={huelle ? 'Aus der Hülle' : 'Zulässig'} wert={v.ziffer.zulaessig} max={v.ziffer.zulaessig} text={`${de(v.ziffer.zulaessig)} ${e}`} />
            <Balken titel="Genutzt" wert={v.ziffer.erreicht} max={v.ziffer.zulaessig} text={`${de(v.ziffer.erreicht)} ${e}`} akzent />
            {az && v.innenFrei >= 0.5 && <Balken titel={freiTitel(kanton)} wert={v.innenFrei} max={v.ziffer.zulaessig} text={m2(v.innenFrei)} />}
          </div>
        </>)}
      </Blatt>
    );
  };

  /** In der Tabelle: die Wohnungen, ein Laden daneben beim Namen. */
  const flaecheKurz = (g: Gezeichnet | undefined, schaetzung: number) => (g ? `${m2(g.wohnungen)}${g.laden > 0.5 ? ` und ${m2(g.laden)} Laden` : ''}` : m2(schaetzung));
  const variantenBlatt = () => {
    const x = blatt('Varianten');
    const zeilen: ReactNode[][] = [
      ...volumen.map(y => [`${y.titel}${y === v ? ` · ${wort}` : ''}${b.gezeichnet[y.art]?.gesperrt ? ' · gesperrt' : ''}`, flaecheKurz(b.gezeichnet[y.art], y.hnf), String(gebaeudeVon(y.koerper).length), y.ziffer.huelle ? `${proz(y.ziffer.erreicht / Math.max(1, y.ziffer.flaeche))} (Ergebnis)` : y.ziffer.zulaessig > 0 ? proz(y.ziffer.erreicht / y.ziffer.zulaessig) : '–']),
      ...projektVarianten.filter(y => y !== empfohlen).map(y => [`Projekt «${y.name}»${y.projekt.freigabe?.frei === false ? ' · gesperrt' : ''}`, m2(y.hnf), `${y.wohnungen} Whg.`, y.gegen || '–']),
    ].slice(0, ZEILEN_HAUPT);
    // Eine gesperrte Variante steht nur mit ihrem Grund da.
    const zu = [...volumen.flatMap(y => (b.gezeichnet[y.art]?.gesperrt ? [`«${y.titel}»: ${b.gezeichnet[y.art]!.gesperrt}`] : [])), ...projektVarianten.filter(y => y !== empfohlen && y.projekt.freigabe?.frei === false).map(y => `«${y.name}»: ${y.projekt.freigabe!.gruende[0].satz}`)];
    // Viele Figuren mit Gründen: normale Schrift statt der grossen, sonst laufen die Punkte zur Weiterbearbeitung unter den Blattrand (zwölfte Abnahme). Millimeter.
    const hoch = 12 + zeilen.reduce((m, z) => m + 6.4 + 5.2 * Math.max(Math.ceil(String(z[0]).length / 26), Math.ceil(String(z[3]).length / 62)), 0)
      + (zu.length ? 4 + 4.4 * Math.ceil(`Gesperrt, nur zum Vergleich: ${zu.join(' ')}`.length / 150) : 0) + 10 + b.weiterbearbeitung.reduce((m, t) => m + 1.6 + 4.6 * Math.ceil(t.length / 145), 0) + (b.szenarien?.nichtErreicht.length ? 8 : 0);
    const nichtZaehlend = (b.szenarien?.szenarien.length ?? 0) - projektVarianten.length;
    return (
      <Blatt key={x.kapitel} r={r} nr={x.nr} kapitel={x.kapitel} noten={x.noten} aussage={v ? `${b.istEmpfehlung ? 'Empfohlen' : b.vorbehalt ? 'Nur unter Vorbehalt' : 'Gewählt, nicht empfohlen'}: «${v.titel}»` : 'Keine Variante lässt ein Haus zu'}
             unter={nichtZaehlend > 0 ? nichtZaehlend === 1 ? '1 weitere Projektvariante unterscheidet sich kaum und steht nicht da.' : `${nichtZaehlend} weitere Projektvarianten unterscheiden sich kaum und stehen nicht da.` : undefined}>
        <Tabelle gross={hoch <= 130} kopf={['Variante', 'HNF', 'Häuser / Wohnungen', 'Ziffer / Unterschied']} rechts={[1, 2]} zeilen={zeilen} />
        {zu.length > 0 && <p className="aui-uz" data-teil="gesperrt">Gesperrt, nur zum Vergleich: {zu.join(' ')}</p>}
        <div data-empfehlung>
          <p className="aui-etikett">{b.istEmpfehlung ? 'Empfehlung' : b.vorbehalt ? 'Unter Vorbehalt' : 'Gewählt'}{v ? ` «${v.titel}»` : ''}{b.wuerdigungen[0] ? ` mit Projekt «${b.wuerdigungen[0].name}»` : ''}: in der Weiterbearbeitung prüfen</p>
          <ol className="aui-satzliste" style={{ listStyle: 'none', paddingLeft: 0 }}>{b.weiterbearbeitung.map((t, i) => <li key={i}>{i + 1}. {druckText(t)}</li>)}</ol>
        </div>
        {b.szenarien && b.szenarien.nichtErreicht.length > 0 && <p className="aui-uz">Auch geprüft, hier nicht möglich oder nicht besser: {b.szenarien.nichtErreicht.map(y => `«${y.name}»`).join(', ')}.</p>}
      </Blatt>
    );
  };

  const weiterbauenBlatt = () => {
    // Eingepasst, stille Reserve und Bestand (Lücke 10, Regeln 21 bis 25): nur Zahlen aus Studie und Register.
    const x = blatt('Eingepasst und Bestand');
    const w = b.weiterbauen;
    const e = w.eingepasst, bs = w.bestand;
    // Eine Fläche für alle Zeilen: Geschossfläche nach SIA 416, auch das Register zählt so (Grundfläche × Geschosse).
    const zeilen: ReactNode[][] = [
      ...(v ? [[bs ? `Ersatzneubau «${v.titel}»` : `Volumenstudie «${v.titel}»`, `${v.vollgeschosse} VG`, m2(v.gf), bs?.weg === 'ersatzneubau' ? 'Empfehlung' : '–']] : []),
      ...(e ? [[<>Eingepasst{fn.marke(e.quelle, x.noten)}</>, `${e.vollgeschosse} VG`, m2(e.gf), `−${proz(e.anteil)} innen, ${de(e.reserveHoehe, 1)} m unter der Höhe`]] : []),
      ...(bs ? [
        [<>Bestand laut Register{fn.marke(bs.quelle, x.noten)}</>, `${bs.geschosse} G.`, m2(bs.gf), bs.baujahr != null ? `Baujahr ${bs.baujahr}${bs.wohnungen ? `, ${bs.wohnungen} Whg.` : ''}` : 'Baujahr unbekannt'],
        ['Weiterbauen', bs.aufstockung > 0 ? `${bs.geschosse + 1} G.` : `${bs.geschosse} G.`, m2(bs.weiterbauenGf), bs.weg === 'weiterbauen' ? 'zuerst prüfen' : `${proz(bs.weiterbauenGf / Math.max(bs.neubauGf, 1))} des Neubaus`],
      ] : []),
    ];
    const aussage = bs ? (bs.weg === 'weiterbauen' ? 'Weiterbauen am Bestand zuerst prüfen' : 'Ersatzneubau vor Weiterbauen') : e ? `Eingepasst: ${proz(e.anteil)} weniger Fläche` : 'Kein Geschoss weniger möglich';
    return (
      <Blatt key={x.kapitel} r={r} nr={x.nr} kapitel={x.kapitel} noten={x.noten} aussage={aussage}
             unter={bs ? druckText(bs.grund) : w.ohneBestand ?? undefined}>
        <Tabelle kopf={['Variante', 'Geschosse', 'GF', 'Unterschied']} rechts={[2]} zeilen={zeilen} />
        <ol className="aui-satzliste" style={{ listStyle: 'none', paddingLeft: 0 }}>
          {e && <li>{druckText(e.satz)}</li>}
          {w.reserve && <li>Stille Reserve: {druckText(w.reserve.satz)}</li>}
        </ol>
      </Blatt>
    );
  };

  const wuerdigungBlatt = () => {
    // Leitidee und Würdigung je Variante in fester Folge, ehrlich mit Schwachpunkt (Lücke 7, Regeln 15 bis 17).
    const x = blatt('Würdigung');
    const w = b.wuerdigungen;
    const zeilen: ReactNode[][] = w.length ? [
      ['Leitidee', ...w.map(y => ohneLangeKlammer(druckText(y.leitidee)))],
      ...WUERDIGUNG_FOLGE.map(t => [t, ...w.map(y => { const pk = y.punkte.find(q => q.titel === t)!; return <span key={y.id} style={pk.schwach ? { color: 'var(--aui-akzent-text)' } : undefined}>{druckText(pk.text)}</span>; })]),
    ] : [];
    return (
      <Blatt key={x.kapitel} r={r} nr={x.nr} kapitel={x.kapitel} noten={x.noten} aussage={w[0] ? `«${w[0].name}» hat die beste Balance` : 'Keine Projektvariante'}
             unter={w.length ? <>Folge der Würdigung wie im Jurybericht; rot ist ein Schwachpunkt{fn.marke('Annahme: Würdigung nach festen Regeln aus Bauprojekt und Befunden, Folge Setzung, Zugang, Nutzungen, Fassade, Effizienz, Tragwerk, Gesamturteil (Jurybericht Wettbewerb 2 S. 54–90)', x.noten)}.</> : undefined}>
        {w.length ? <Tabelle kopf={['', ...w.map(y => `«${y.name}»${y.empfohlen ? ' · Empfehlung' : ''}`)]} zeilen={zeilen} /> : <p className="aui-text">{b.ohneProjekt ?? 'Kein Bauprojekt gerechnet.'}</p>}
      </Blatt>
    );
  };

  const kennzahlenBlatt = () => {
    // Kennzahlen mit Vergleich, roter Befund ausserhalb der Erfahrung (Lücke 3, Regeln 36 und 63 bis 66).
    const x = blatt('Kennzahlen');
    const k = b.kennwerte;
    const rot = k.filter(y => y.rot);
    return (
      <Blatt key={x.kapitel} r={r} nr={x.nr} kapitel={x.kapitel} noten={x.noten}
             aussage={kennwertTitel(k, zahlwort)}
             unter="Vergleichswerte nur zum Einordnen; die Rechnung bleibt die von CALC.">
        {k.length ? <Tabelle gross kopf={['Kennzahl', 'Wert', 'Vergleich']} rechts={[1]}
          zeilen={k.map(y => [<>{y.titel}{fn.marke(y.quelle, x.noten)}</>, <span key="w" style={y.rot ? { color: 'var(--aui-akzent-text)' } : undefined}>{y.wert}</span>, y.vergleich ?? '–'])} /> : <p className="aui-text">Ohne Bauprojekt keine Kennzahlen.</p>}
        {rot.map((y, i) => <p key={i} className="aui-rot" data-zu-gut>{druckText(y.rot!)}.</p>)}
      </Blatt>
    );
  };

  const schnittBlatt = () => {
    const x = blatt('Schnitt A–A');
    return (
      <Blatt key={x.kapitel} r={r} nr={x.nr} kapitel={x.kapitel} noten={x.noten} aussage={v ? `Schnitt A–A, ${geschosseText(v.koerper)}` : 'Schnitt A–A'}>
        {v ? (<>
          <div className="aui-bild nur-schirm"><Schnitt koerper={v.koerper} projekt={b.projekt} lage={lage} grundstueck={v.baufeld.grundstueck} recht={recht} wand={b.projekt?.wand ?? VOLUMEN_ANNAHMEN.wand} grenze={v.baufeld.grenze} dazu={s.dazu} gelaende={v.ort?.gelaende} /></div>
          {/* Im Druck in runder Massstab auf 261 mm: Schrift 11 px = 8.25 pt. */}
          <div className="nur-druck aui-schnitt-druck" style={{ width: SCHNITT_DRUCK }}>
            <SchnittDruck koerper={v.koerper} projekt={b.projekt} lage={lage} grundstueck={v.baufeld.grundstueck} recht={recht} wand={b.projekt?.wand ?? VOLUMEN_ANNAHMEN.wand} grenze={v.baufeld.grenze} dazu={s.dazu} gelaende={v.ort?.gelaende} />
          </div>
          <p className="aui-legende" data-legende>
            <span><i style={{ background: 'var(--aui-text)' }} />geschnitten</span>
            <span><i style={{ background: 'color-mix(in srgb, var(--aui-text) 25%, transparent)' }} />in Ansicht</span>
            <span><i style={{ backgroundImage: 'repeating-linear-gradient(45deg, var(--aui-grau) 0 1px, transparent 1px 4px)' }} />Erdreich</span>
            <span><i style={{ borderTop: '1.5px dashed var(--aui-grau)', height: 0 }} />Gelände unter dem Haus</span>
            <span><i style={{ borderTop: '1.5px solid var(--aui-akzent)', height: 0 }} />zulässige Höhe</span>
            <span>Koten in m ü. M.</span>
          </p>
        </>) : <p className="aui-text">Ohne Haus kein Schnitt.</p>}
      </Blatt>
    );
  };

  const ansichtenBlatt = () => {
    const x = blatt('Ansichten');
    return (
      <Blatt key={x.kapitel} r={r} nr={x.nr} kapitel={x.kapitel} noten={x.noten} aussage={fassade && p ? kleidKurz(p.haeuser, p.wand) : 'Ansichten'} bildHoehe={120}>
        {b.szenario && fassade && p && v ? (
          <div className="aui-spalten">
            <div className="aui-bild"><Axonometrie s={b.szenario} f={fassade} grundstueck={v.baufeld.grundstueck} gelaende={v.ort?.gelaende ?? null} /></div>
            <div className="grid min-w-0 gap-3" style={{ '--bild-hoehe': '56mm' } as CSSProperties}>
              {zweiAnsichten(ansichtenVon(p, p.haeuser[0], v.ort?.gelaende)).map(a => <div key={`${a.haus} ${a.seite}`} className="aui-bild"><AnsichtBild a={a} /></div>)}
            </div>
          </div>
        ) : <p className="aui-text">Ohne Bauprojekt keine Ansichten.</p>}
      </Blatt>
    );
  };

  const wohnungenBlatt = () => {
    const x = blatt('Wohnungen');
    const sia = p ? [['HNF', p.flaechen.HNF], ['NNF', p.flaechen.NNF], ['VF', p.flaechen.VF], ['FF', p.flaechen.FF], ['KF', p.flaechen.KF]] as const : [];
    return (
      <Blatt key={x.kapitel} r={r} nr={x.nr} kapitel={x.kapitel} noten={x.noten} aussage={p ? `${zahlwort(p.wohnungen.length)} Wohnungen, ${m2(p.flaechen.HNF)} Hauptnutzfläche` : 'Wohnungen'}
             unter={p ? <>Flächen nach SIA 416{fn.marke('berechnet · Grundrisse des Bauprojekts nach SIA 416', x.noten)}; jede Wohnung im Anhang.</> : b.ohneProjekt ?? undefined}>
        {p && (
          <div className="aui-spalten">
            <Tabelle kopf={['Typ', 'Anzahl', 'HNF', 'Aussenraum']} rechts={[1, 2, 3]}
              zeilen={typen.slice(0, ZEILEN_HAUPT - 1).map(t => [`${de(t.zimmer, 1)} Zimmer`, String(t.anzahl), spanne(t.hnfMin, t.hnfMax), t.aussen ? m2(t.aussen) : '–'])}
              fuss={['Summe', String(p.wohnungen.length), m2(p.flaechen.HNF), '']} />
            <div className="space-y-2">
              <p className="aui-etikett">Geschossfläche {m2(p.flaechen.GF)}</p>
              {sia.map(([t, w]) => <Balken key={t} titel={t} wert={w} max={p.flaechen.GF} text={m2(w)} akzent={t === 'HNF'} />)}
            </div>
          </div>
        )}
      </Blatt>
    );
  };

  const regelBlatt = () => {
    const x = blatt('Regelgeschoss'), regel = regelVon(regelHaeuser(p)[0]);
    // Ein gegliedertes Haus steht ganz da, alle Teile im selben Plan.
    const teile = regel ? regelHaeuser(p).flatMap(haus => { const geschoss = haus.grundrisse.find(g => g.kurz === regel.g.kurz); return geschoss ? [{ haus, geschoss }] : []; }) : [];
    return (
      <Blatt key={`${x.kapitel}-${x.nr}`} r={r} nr={x.nr} kapitel={x.kapitel} noten={x.noten} aussage={regel ? `${namenZusammen(teile.map(t => t.haus.name))}, ${regel.g.geschoss.name}` : 'Regelgeschoss'} bildHoehe={140}>
        {regel && teile.length > 1 ? <div className="aui-bild"><GrundrissGanz teile={teile} titel={`Grundriss ${regel.g.geschoss.name}, ganzes Haus`} breite={900} /></div>
          : regel ? <div className="aui-bild"><Grundriss haus={regel.h} geschoss={regel.g} marken={schnittmarken(regel.h, regel.h === p?.haeuser[0])} titel={`${regel.h.name} Grundriss ${regel.g.geschoss.name}`} breite={900} kanton={kanton} /></div> : <p className="aui-text">Ohne Bauprojekt kein Grundriss.</p>}
      </Blatt>
    );
  };

  const kostenBlatt = () => {
    const x = blatt('Kosten');
    return (
      <Blatt key={x.kapitel} r={r} nr={x.nr} kapitel={x.kapitel} noten={x.noten} notenPlatz={74}
             aussage={b.weg ? (b.kostentafel && b.kostentafel.summe > 0.5 ? `Baukosten mit Reserve CHF ${mio(b.kostentafel.total)}, höchstens CHF ${mio(b.kostentafel.obergrenze)}` : `Baukosten ${geld(b.weg.baukosten, true)}, ±${proz(GENAUIGKEIT)}`) : 'Baukosten'}
             unter={[b.weg?.art === 'miete' ? 'Neubau zum Vermieten, wie die Wirtschaftlichkeit.' : '', b.flaechenBezug?.rot ? `Kosten der Kalkulation: ${b.flaechenBezug.kurz}.` : ''].filter(Boolean).join(' ') || undefined}>
        {b.weg && b.kostentafel ? (() => {
          const t = b.kostentafel;
          const q = (z: { art: string; quelle: string }) => fn.marke(z.art === 'annahme' ? `Annahme: ${z.quelle}` : `${z.art} · ${z.quelle}`, x.noten);
          return (
            <div className="aui-spalten">
              <Tabelle kopf={['Kostenstelle', 'CHF']} rechts={[1]}
                zeilen={[
                  ...t.stellen.map(z => [<>{z.titel}{q(z)}</>, de(z.betrag ?? 0)]),
                  [<b key="s">Baukosten wie CALC</b>, <b key="b">{de(t.summe)}</b>],
                  [<>{t.reserve.titel}{q(t.reserve)}</>, de(t.reserve.betrag ?? 0)],
                ]}
                fuss={['Total mit Reserve', de(t.total)]} />
              <div className="space-y-2">
                <p className="aui-uz">{t.stufe} ±{proz(t.genauigkeit)}: CHF {mio(t.band[0])} bis {mio(t.band[1])}, Obergrenze {mio(t.obergrenze)}{fn.marke('Genauigkeit je Stufe nach SIA 102: Studie ±25 %, Vorprojekt ±15 %, Bauprojekt ±10 %, Kostenvoranschlag ±5 %; Obergrenze = Total × 1.25', x.noten)}</p>
                <p className="aui-uz">Davon: {t.davon.map((z, i) => <span key={i}>{i ? ' · ' : ''}{z.titel} {de(z.betrag ?? 0)}{q(z)}</span>)}</p>
                {t.zuschlaege.map((z, i) => <p key={i} className="aui-uz" style={{ color: 'var(--aui-akzent-text)' }}>Risiko: {z.titel} CHF {de(z.betrag ?? 0)}{q(z)}</p>)}
                <p className="aui-uz">{t.mwst.titel}: CHF {de(t.mwst.betrag ?? 0)}{q(t.mwst)} · {t.index.titel}{q(t.index)}</p>
                <p className="aui-uz">Nicht enthalten: {t.nichtEnthalten.map((z, i) => <span key={i}>{i ? ', ' : ''}{z.titel}{z.betrag != null ? ` (CHF ${de(z.betrag)})` : ''}{q(z)}</span>)}</p>
                <p className="aui-uz">Grobkosten SIA 102{fn.marke('Annahme: Grobkostenschätzung ±25 % nach SIA 102, Richtanteile nach BKP', x.noten)}</p>
              </div>
            </div>
          );
        })() : <p className="aui-text">CALC rechnet hier keinen Neubau.</p>}
      </Blatt>
    );
  };
  // Der Terminplan steht auf eigenem Blatt: neben der Kostentafel war sein Ende gedruckt abgeschnitten (sechste Abnahme, 26. Dezember).
  const terminBlatt = () => {
    const x = blatt('Termine');
    const wochen = b.bauzeit?.gesamtWochen ?? 1;
    return (
      <Blatt key={x.kapitel} r={r} nr={x.nr} kapitel={x.kapitel} noten={x.noten}
             aussage={b.bauzeit ? `Rund ${de(b.bauzeit.gesamtWochen / 52, 1)} Jahre bis zum Bezug, davon ${de(b.bauzeit.bauWochen / 4.33)} Monate Bau` : 'Termine'}>
        {b.bauzeit ? (
          <ol className="aui-termine" aria-label="Bauzeitenplan" data-terminband>
            {b.bauzeit.balken.map(y => (
              <li key={y.name} data-balken={y.art} data-risiko={y.risiko}>
                <span className="min-w-0" style={y.risiko === 'hoch' ? { color: 'var(--aui-akzent-text)' } : undefined}>{y.name}{y.risiko && y.risiko !== 'gering' ? ` · ${y.risiko}` : ''}</span>
                <span className="relative block h-3">
                  {y.art === 'meilenstein'
                    ? <span className="absolute top-0 h-3 w-3 -translate-x-1/2 rotate-45" style={{ left: `${(y.von / wochen) * 100}%`, background: 'var(--aui-akzent)' }} />
                    : <>
                        <span className="absolute inset-y-0 rounded-[1px]" style={{ left: `${(y.von / wochen) * 100}%`, width: `${Math.max(0.6, ((y.spanne ? y.spanne[0] : y.dauer) / wochen) * 100)}%`, background: y.art === 'bau' ? 'var(--aui-grund)' : y.art === 'bewilligung' ? 'var(--aui-akzent)' : 'var(--aui-linie)' }} />
                        {y.spanne && <span className="absolute inset-y-0 rounded-[1px]" style={{ left: `${((y.von + y.spanne[0]) / wochen) * 100}%`, width: `${((y.spanne[1] - y.spanne[0]) / wochen) * 100}%`, background: 'var(--aui-akzent)', opacity: 0.35 }} />}
                      </>}
                </span>
                <span className="aui-uz tabular-nums">{y.dauer ? `Monat ${de(Math.floor(y.von / 4.33) + 1)} bis ${de(Math.ceil((y.von + y.dauer) / 4.33))}` : `Ende Monat ${de(Math.ceil(y.von / 4.33))}`}</span>
              </li>
            ))}
          </ol>
        ) : <p className="aui-text">Ohne Projekt kein Terminplan.</p>}
        {b.bauzeit && <p className="aui-uz">Termine ohne Einsprachen; eine Einsprache verlängert die Bewilligung um eine nicht abschätzbare Zeit{fn.marke(`Annahme: Vorlauf 12 Monate; ${BEWILLIGUNG_QUELLE}; Bau nach Bauzeitenplan eines Wohnhauses`, x.noten)}</p>}
      </Blatt>
    );
  };

  const risikoBlatt = () => {
    // Risiken mit Umfang und Wahrscheinlichkeit (Lücke 4, Regeln 86 bis 89 und 107); «offen» heisst: Grundlage fehlt.
    const x = blatt('Risiken');
    const rs = b.risiken;
    const hoch = rs.filter(y => y.umfang === 'hoch' || y.wahrscheinlichkeit === 'hoch');
    const offenN = rs.filter(y => y.wahrscheinlichkeit === 'offen').length;
    const stufe = (t: string) => <span style={t === 'hoch' ? { color: 'var(--aui-akzent-text)' } : undefined}>{t}</span>;
    return (
      <Blatt key={x.kapitel} r={r} nr={x.nr} kapitel={x.kapitel} noten={x.noten}
             aussage={hoch.length ? `${hoch.length === 1 ? 'Ein Risiko' : `${zahlwort(hoch.length)} Risiken`} hoch: ${hoch.slice(0, 2).map(y => y.titel).join(', ')}` : 'Kein Risiko hoch'}
             unter={offenN ? `${zahlwort(offenN)} Wahrscheinlichkeit${offenN > 1 ? 'en' : ''} offen: ohne Sondierung und Radonkarte nicht abschätzbar.` : undefined}>
        <Tabelle kopf={['Risiko', 'Umfang', 'Wahrscheinlichkeit', 'Massnahme']}
          zeilen={rs.slice(0, ZEILEN_HAUPT).map(y => [<>{y.titel}{fn.marke(`${y.grund} ${y.quelle}`, x.noten)}</>, stufe(y.umfang), stufe(y.wahrscheinlichkeit), druckText(y.massnahme)])} />
      </Blatt>
    );
  };

  const energieBlatt = () => {
    // Energie (Lücke 5, Regeln 109 bis 113): Konzept mit Zahlen aus dem Volumen, Recht je Kanton.
    const x = blatt('Energie');
    const e = b.energie;
    return (
      <Blatt key={x.kapitel} r={r} nr={x.nr} kapitel={x.kapitel} noten={x.noten}
             aussage={e ? `${de(e.pvKwp)} kWp auf ${m2(e.dach)} Dach` : 'Energie'}
             unter={e ? (e.kanton === 'ZH' ? 'Konzept nach Energierecht des Kantons Zürich; der Nachweis ist Arbeit des Energieplaners.' : `Energierecht des Kantons ${e.kanton === 'SZ' ? 'Schwyz' : e.kanton} nicht eingelesen; Konzept nach Praxis.`) : undefined}>
        {e ? <Tabelle kopf={['Thema', 'Konzept', 'Was']} zeilen={e.zeilen.map(z => [<>{z.titel}{fn.marke(z.quelle, x.noten)}</>, z.wert, druckText(z.text)])} />
           : <p className="aui-text">Ohne Haus kein Energiekonzept.</p>}
      </Blatt>
    );
  };

  const wirtschaft = () => {
    const x = blatt('Wirtschaftlichkeit');
    // Jede Zahl aus dem Weg, der den Preis bestimmt (b.weg); der andere Weg nur als Satz (Jury 19. Dezember).
    const w = b.weg;
    const schritte = w ? [
      { titel: w.wertTitel, wert: w.wert, art: 'summe' as const }, { titel: 'Baukosten', wert: -w.baukosten, art: 'ab' as const },
      ...(w.abbruch > 0.5 ? [{ titel: 'Abbruch', wert: -w.abbruch, art: 'ab' as const }] : []), { titel: 'Gewinn', wert: -w.gewinn, art: 'ab' as const },
      { titel: 'Landwert', wert: w.landwert, art: 'summe' as const }] : [];
    const max = Math.max(...schritte.map(y => Math.abs(y.wert)), 1);
    const CALC = `berechnet · CALC YOU LATER, Praxisformel, ${w?.art === 'miete' ? 'Neubau zum Vermieten' : 'Neubau zum Verkauf'}`;
    /** Ein negativer Betrag steht nie ohne Wort da: «kein Landwert». */
    const betrag = (y: number) => (y < 0 ? 'kein Landwert' : geld(y, true).replace(/^CHF /, ''));
    const bestandZaehlt = bw.massgebend === 'bestand';
    return (
      <Blatt key={x.kapitel} r={r} nr={x.nr} kapitel={x.kapitel} noten={x.noten} notenPlatz={24}
             aussage={b.ohnePreis ? 'Kein Preis: die Flächen passen nicht zusammen' : bw.empfehlung != null ? `Kaufpreisempfehlung ${geld(bw.empfehlung, true)}` : 'CALC findet keine Empfehlung'}
             unter={b.ohnePreis ? <>{b.ohnePreis}<Preisentscheid /></> : massgebend ? <>{`Den Preis bestimmt der ${massgebend}${bestandZaehlt && w ? `; der Neubau unten bewertet das Land` : ''}.`}<Preisentscheid /></> : undefined}>
        {!b.ohnePreis && <div className="aui-kennzahlen">
          <Zahl titel={`${w?.wertTitel ?? 'Erlös'}, CHF`} wert={w ? betrag(w.wert) : '–'} note={fn.marke(`${CALC}; ${w?.wertQuelle ?? ''}`, x.noten)} />
          <Zahl titel="Baukosten, CHF" wert={w ? betrag(w.baukosten) : '–'} note={fn.marke(CALC, x.noten)} />
          <Zahl titel="Gewinn, CHF" wert={w ? betrag(w.gewinn) : '–'} note={fn.marke(CALC, x.noten)} />
          <Zahl titel="Landwert, CHF" wert={w ? betrag(w.landwert) : '–'} unter={b.landJeM2 != null ? `CHF ${de(b.landJeM2)} je m² Grundstück` : undefined} note={fn.marke(`${CALC}, Wert minus Baukosten, Abbruch und Gewinn`, x.noten)} />
        </div>}
        {w && !b.ohnePreis && (
          <figure className="aui-wasserfall space-y-2" aria-label={`Vom ${w.wertTitel} zum Landwert`}>
            {(() => { let stand = 0; return schritte.map(y => {
              const von = y.art === 'summe' ? Math.min(0, y.wert) : stand + y.wert, breite = Math.abs(y.wert);
              stand = y.art === 'summe' ? y.wert : stand + y.wert;
              const negativ = y.art === 'summe' && y.wert < 0;
              return (
                <div key={y.titel} className="grid grid-cols-[10rem_minmax(0,1fr)_7rem] items-center gap-3 text-sm" data-schritt={y.titel} data-vorzeichen={Math.sign(y.wert)}>
                  <span>{y.art === 'ab' ? `abzüglich ${y.titel}` : y.titel}</span>
                  <span className="relative block h-5"><span className="absolute inset-y-0 rounded-[1px]" style={{ left: `${(Math.max(0, von) / max) * 100}%`, width: `${Math.max(0.5, (breite / max) * 100)}%`, background: negativ ? 'var(--aui-akzent)' : y.art === 'summe' ? 'var(--aui-grund)' : 'var(--aui-linie)' }} /></span>
                  <span className="text-right tabular-nums">{y.art !== 'ab' && y.wert < 0 ? '− ' : ''}{mio(Math.abs(y.wert))}</span>
                </div>
              );
            }); })()}
          </figure>
        )}
        {b.zurEmpfehlung && <p className="aui-text" data-zur-empfehlung>{b.zurEmpfehlung.satz}{fn.marke(b.zurEmpfehlung.herkunft, x.noten)}</p>}
        {b.andererWeg && <p className="aui-text">{b.andererWeg}</p>}
        {b.flaechenBezug && <p className="aui-text" data-flaechenbezug style={b.flaechenBezug.rot ? { color: 'var(--aui-akzent-text)' } : undefined}>{b.flaechenBezug.satz}</p>}
      </Blatt>
    );
  };

  const freigabeBlatt = () => {
    const x = blatt('Freigabepunkte');
    const zeilen = b.freigabe.slice(0, ZEILEN_HAUPT).map(f => [f.titel, f.rolle, f.kosten ? <>CHF {de(f.kosten[0])} bis {de(f.kosten[1])}{f.kostenHerkunft && fn.marke(f.kostenHerkunft, x.noten)}</> : <>–{f.kostenHerkunft && fn.marke(f.kostenHerkunft, x.noten)}</>, f.text]);
    return (
      <Blatt key={x.kapitel} r={r} nr={x.nr} kapitel={x.kapitel} noten={x.noten} aussage={`${zahlwort(b.freigabe.length)} Punkte vor dem Kauf`}
             unter="Baurecht im Einzelnen, Wohnungsliste, Annahmen und Quellen stehen im Dokument «Nachweise».">
        <Tabelle kopf={['Punkt', 'Zuständig', 'Kosten', 'Was']} rechts={[]} zeilen={zeilen} />
        {offen.length > 0 && <p className="aui-rot">Nicht nachgewiesen: {druckText(offen.slice(0, 2).join('; '))}.</p>}
      </Blatt>
    );
  };

  // ---------------------------------------------------------------- Anhang
  const anhang = (kapitel: string, inhalt: (noten: number[]) => ReactNode, aussage?: string) => {
    const x = blatt(kapitel, { anhang: true });
    blaetter.push(<Blatt key={`${x.nr}-${kapitel}`} r={r} nr={x.nr} kapitel={kapitel} noten={x.noten} anhang aussage={aussage ?? kapitel}>{inhalt(x.noten)}</Blatt>);
  };
  const satzliste = (l: string[]) => <ul className="aui-satzliste">{l.map((t, i) => <li key={i}>{druckText(t)}</li>)}</ul>;

  // ---------------------------------------------------------------- Verkauf
  const projektBlatt = () => {
    const x = blatt('Projekt');
    const zim = typen.map(t => t.zimmer);
    return (
      <Blatt key={x.kapitel} r={r} nr={x.nr} kapitel={x.kapitel} noten={x.noten} aussage={kurzAussage} bildHoehe={122 - 16 * (titelZeilen(kurzAussage) - 1)}>
        <div className="aui-spalten aui-7-5">
          {zweitbild}
          <div className="aui-kennzahlen aui-stapel">
            <Zahl titel="Wohnungen" wert={p ? de(p.wohnungen.length) : '–'} unter={b.kennzahlen[0].unter} />
            <Zahl titel="Zimmer" wert={zim.length ? (zim.length > 1 ? `${de(zim[0], 1)} bis ${de(zim[zim.length - 1], 1)}` : de(zim[0], 1)) : '–'} />
            <Zahl titel="Wohnfläche" wert={typen.length ? spanne(Math.min(...typen.map(t => t.hnfMin)), Math.max(...typen.map(t => t.hnfMax))) : '–'} note={fn.marke('berechnet · Hauptnutzfläche nach SIA 416 aus den Grundrissen', x.noten)} />
            {/* Parkplätze nur, wenn gelöst: «0 in der Tiefgarage» wirbt nicht (Jury 19. Dezember). */}
            {tg && tg.plaetze > 0 && <Zahl titel="Parkplätze" wert={de(tg.plaetze)} unter={parkText(tg)} />}
          </div>
        </div>
      </Blatt>
    );
  };

  const typBlatt = (i: number) => {
    const x = blatt(`Wohnungen ${i + 1}`);
    const t = verkaufsTypen[i];
    const gr = t ? grundrissVon(t.zimmer) : regel;
    return (
      <Blatt key={x.kapitel} r={r} nr={x.nr} kapitel={x.kapitel} noten={x.noten} bildHoehe={140}
             aussage={t ? `${de(t.zimmer, 1)} Zimmer, ${spanne(t.hnfMin, t.hnfMax)}` : gr ? `Grundriss ${gr.g.geschoss.name}` : 'Wohnungen'}>
        <div className="aui-spalten aui-8-4">
          {gr ? <div className="aui-bild"><Grundriss haus={gr.h} geschoss={gr.g} marken={schnittmarken(gr.h, gr.h === p?.haeuser[0])} titel={`${gr.h.name} Grundriss ${gr.g.geschoss.name}`} sitzplaetze={gr.g.geschoss.name === 'Erdgeschoss'} breite={760} kanton={kanton} /></div> : <p className="aui-text">Ohne Bauprojekt kein Grundriss.</p>}
          {t ? (
            <div className="aui-kennzahlen aui-stapel">
              <Zahl titel="Anzahl" wert={de(t.anzahl)} />
              <Zahl titel="Wohnfläche" wert={spanne(t.hnfMin, t.hnfMax)} note={fn.marke('berechnet · Hauptnutzfläche nach SIA 416 aus den Grundrissen', x.noten)} />
              {t.aussen >= 3 && <Zahl titel="Aussenraum" wert={m2(t.aussen)} unter="Sitzplatz, Loggia, Balkon oder Terrasse, im Mittel" />}
              <Zahl titel="Lage im Haus" wert={de(t.geschosse.length)} unter={t.geschosse.join(', ')} />
            </div>
          ) : <p className="aui-text">{typen.length === 1 ? 'Alle Wohnungen sind vom selben Typ.' : ''}</p>}
        </div>
      </Blatt>
    );
  };

  const ausstattung = () => {
    const x = blatt('Ausstattung');
    const kleid = fassade && p ? kleidVon(p.haeuser[0], p.wand) : null, t = kleid?.toene;
    const muster = fassade && kleid && t ? [
      // Musterflächen mit Struktur (Putz gekörnt, Holz in Brettern, Klinker im Verband), gross wie eine Materialtafel.
      { name: `Fassade, ${fassade.wand.name}`, farbe: css(t.wand), bild: STRUKTUR[kleid.stoff] },
      kleid.sockelgeschoss ? { name: 'Sockelgeschoss', farbe: css(t.basis), bild: undefined } : { name: 'Laibung und Schatten', farbe: css(imSchatten(t.wand)), bild: undefined },
      { name: 'Fensterrahmen und Glas', farbe: css(t.rahmen), bild: 'linear-gradient(90deg, transparent 0 8%, hsl(205 25% 55% / .55) 8% 92%, transparent 92%)' },
      p.haeuser[0].koerper.schraegdach ? { name: 'Ziegeldach', farbe: css(t.dach), bild: 'repeating-linear-gradient(0deg, transparent 0 14%, rgb(0 0 0 / .35) 14% 16%)' } : { name: 'Dach und Terrasse', farbe: 'hsl(40 12% 82%)', bild: 'repeating-linear-gradient(0deg, transparent 0 23%, hsl(40 8% 70%) 23% 25%), repeating-linear-gradient(90deg, transparent 0 23%, hsl(40 8% 70%) 23% 25%)' },
    ] : [];
    return (
      <Blatt key={x.kapitel} r={r} nr={x.nr} kapitel={x.kapitel} noten={x.noten} aussage={fassade ? `${fassade.wand.name}${p ? andereOberflaeche(p.haeuser, p.wand) : ''}` : 'Ausstattung'} bildHoehe={120}>
        {fassade && p && v ? (
          <div className="aui-spalten">
            <div className="aui-bild">{huelleFrei(b.projekt) ? zweiAnsichten(ansichtenVon(p, p.haeuser[0], v.ort?.gelaende)).slice(0, 1).map(a => <AnsichtBild key={`${a.haus} ${a.seite}`} a={a} />) : <Fassadenschnitt nurBild w={fassade.wand} geschosshoehe={(() => { const g = p.haeuser[0].koerper.geschosse.find(y => y.art === 'voll'); return g ? g.bis - g.von : 3; })()} {...fassadenOptionen(p.haeuser[0], v?.ort?.gelaende)} />}</div>
            <div className="space-y-4">
              <div className="aui-muster">{muster.map(m => <div key={m.name}><i style={{ background: m.farbe, backgroundImage: m.bild }} />{m.name}</div>)}</div>
              <p className="aui-text">{kleid ? kleidTitel(p.haeuser, p.wand) : fassade.wand.ausdruck}. Wärmedämmung U {de(fassade.u, 2)} W/m²K.{fn.marke('berechnet · Wandaufbau des Auitekts; Farben wie in der Zeichnung, Annahme bis zur Materialwahl', x.noten)}</p>
            </div>
          </div>
        ) : <p className="aui-text">Ohne Bauprojekt keine Ausstattung.</p>}
      </Blatt>
    );
  };

  const preisBlatt = () => {
    const x = blatt('Preisliste');
    // Je Wohnung, auf CHF 10'000 gerundet; kein Ablauf aus CALC, nur der Stand (Jury 19. Dezember).
    const liste = b.preise.length <= ZEILEN_HAUPT;
    return (
      <Blatt key={x.kapitel} r={r} nr={x.nr} kapitel={x.kapitel} noten={x.noten} aussage={liste ? 'Preise je Wohnung' : 'Preise je Wohnungstyp'} bildHoehe={120}
             unter={b.kalkulation?.stand ? `Preise Stand ${b.kalkulation.stand}` : undefined}>
        <div className="aui-spalten aui-7-5 flex-1">
        <div className="space-y-3">
        {liste
          ? <Tabelle kopf={['Wohnung', 'Geschoss', 'Zimmer', 'Wohnfläche', 'Preis']} rechts={[2, 3, 4]}
              zeilen={b.preise.map(z => [z.nr, z.geschoss, de(z.zimmer, 1), m2(z.hnf), chf(preisGerundet(z.preis))])} />
          : <Tabelle kopf={['Typ', 'Anzahl', 'Wohnfläche', 'Preis ab']} rechts={[1, 2, 3]}
              zeilen={typen.slice(0, ZEILEN_HAUPT).map(t => [`${de(t.zimmer, 1)} Zimmer`, String(t.anzahl), spanne(t.hnfMin, t.hnfMax), t.preisAb != null ? chf(preisGerundet(t.preisAb)) : '–'])} />}
        <p className="aui-uz">Preise gerundet{fn.marke('Annahme: Erlös aus CALC nach Geschoss verteilt (Parterre −3 %, je Obergeschoss +1 %, Attika +10 %), auf CHF 10’000 gerundet', x.noten)}.</p>
        </div>
        {bilder.garten ? <div className="aui-bild aui-fuellbild">{visBild(bilder.garten, `Visualisierung ${titel}`, 'aui-voll')}</div> : bauBild()}
        </div>
      </Blatt>
    );
  };

  const umgebung = () => {
    const x = blatt('Umgebung');
    return (
      <Blatt key={x.kapitel} r={r} nr={x.nr} kapitel={x.kapitel} noten={x.noten} aussage={tg && tg.plaetze > 0 ? 'Garten, Zugang und Parkierung' : 'Garten und Zugang'} bildHoehe={130}
             unter={[lagepunkte[0]?.wert, tg && tg.plaetze > 0 ? `${tg.plaetze} Plätze ${parkText(tg)}` : null].filter(Boolean).join(' · ') || undefined}>
        <div className="aui-bild aui-situation"><Lageplan lage={lage} feld={feld} koerper={v?.koerper ?? []} dazu={s.dazu} ort={v?.ort} aussen={p?.aussen} situation={SITUATION} titel={`Situation ${b.parzellen.join(', ')} mit Garten, Zugang und Parkierung`} /></div>
      </Blatt>
    );
  };

  const kontakt = () => {
    const x = blatt('Kontakt');
    // Kein leeres Schlussblatt (Jury 19. Dezember): Bild am Abend oder Luftbild, daneben Wortzeichen und Kontakt.
    return (
      <Blatt key={x.kapitel} r={r} nr={x.nr} kapitel={x.kapitel} noten={x.noten} bildHoehe={146}>
        <div className="aui-spalten aui-7-5 flex-1">
          {bilder.abend ? <div className="aui-bild aui-fuellbild">{visBild(bilder.abend, `Abendbild ${titel}`, 'aui-voll')}</div> : bauBild()}
          <div className="flex flex-col items-start justify-center gap-5">
            <Wortzeichen className="h-20 w-auto print:h-[26mm]" />
            <p className="aui-abschnitt">{titel}</p>
            <p className="aui-text">{kurzAussage}.</p>
            {!preiseZeigen(b) && <p className="aui-text" data-preise-auf-anfrage>{PREISE_AUF_ANFRAGE}.</p>}
            <p className="aui-text">Gerne zeigen wir Ihnen Grundstück, Pläne und Wohnungen persönlich. Ansprechpartner auf Anfrage.</p>
          </div>
        </div>
      </Blatt>
    );
  };

  // Die Blätter der Fassung «Investoren»: «Nachweise» baut dieselben, damit die Fussnoten dieselben Nummern tragen (neunte Abnahme: ohne die Termine fehlte dort
  // eine, und bis zum Ende waren alle um eins verschoben).
  const hauptteil: (() => ReactNode)[] = [kernaussage, () => lageBlatt(false), baurecht, setzung, ausnuetzung, variantenBlatt, wuerdigungBlatt, weiterbauenBlatt, schnittBlatt, ...(huelleFrei(b.projekt) ? [ansichtenBlatt] : []), wohnungenBlatt, kennzahlenBlatt, regelBlatt, kostenBlatt, terminBlatt, risikoBlatt, energieBlatt, wirtschaft, freigabeBlatt];
  if (fassung === 'verkauf') {
    blaetter.push(deckblatt(true), lageBlatt(true), projektBlatt(), typBlatt(0), typBlatt(1), ausstattung());
    if (preiseZeigen(b)) blaetter.push(preisBlatt());
    blaetter.push(umgebung(), kontakt());
  } else if (fassung === 'investoren') {
    blaetter.push(deckblatt(false), ...hauptteil.map(f => f()));
  } else {
    blaetter.push(deckblatt(false));
    // Die Blätter der Investorenfassung einmal bauen (die Fussnoten werden beim Bauen vergeben), nicht zeigen: so tragen die Fussnoten dieselben Nummern wie dort,
    // und die Quellen am Schluss gelten für beide Dokumente.
    hauptteil.forEach(f => void f());

    // A: Baurecht im Einzelnen (alle Regeln, ÖREB, Festlegungen).
    // Lange Regeln und ihre Fussnoten brauchen mehr als sechzehn Zeilen: das Stück endet, bevor das Blatt voll ist (Bülach).
    const regelHoehe = (t: typeof s.zeilen) => t.reduce((m, z) => m + 1.4 + 4.9 * Math.max(Math.ceil((z.gruppe?.length ?? 0) / 16), Math.ceil(z.titel.length / 42), Math.ceil(z.wert.length / 80)), 0) + notenHoehe([...new Set(t.map(z => druckText(herkunft(z.herkunft))))]);
    for (const teil of stueckeNachHoehe(s.zeilen, ZEILEN_ANHANG, 122, regelHoehe)) anhang(ANHANG[0], noten => (
      <Tabelle kopf={['Gruppe', 'Regel', 'Wert']} zeilen={teil.map(z => [z.gruppe, <>{z.titel}{fn.marke(herkunft(z.herkunft), noten)}</>, z.wert])} />
    ));
    anhang(ANHANG[1], noten => (
      <div className="aui-spalten">
        <Tabelle kopf={['Abzug', 'Fläche']} rechts={[1]} zeilen={feld.abzuege.slice(0, ZEILEN_ANHANG - 1).map(a => [<>{a.titel}{fn.marke(herkunft(a.herkunft), noten)}</>, `− ${m2(a.m2)}`])} fuss={['Baufeld', m2(feld.m2)]} />
        <Tabelle kopf={['Geschoss', 'Anrechenbar', 'Haus']} rechts={[1]} zeilen={b.nachweis.slice(0, ZEILEN_ANHANG - 1).map(z => [z.geschoss, m2(z.anrechenbar), z.haus])}
          fuss={['Summe', m2(b.nachweis.reduce((a, z) => a + z.anrechenbar, 0)), '']} />
      </div>
    ));
    for (const teil of stuecke(p?.wohnungen ?? [], ZEILEN_ANHANG)) anhang(ANHANG[2], () => teil.length
      ? <Tabelle kopf={['Wohnung', 'HNF', 'Haus', 'Geschoss', 'Zimmer', 'Aussenraum', 'Ausrichtung']} rechts={[1, 4, 5]} zeilen={teil.map(w => [w.nr, m2(w.hnf), w.haus, w.geschoss, de(w.zimmer, 1), w.balkon ? m2(w.balkon) : '–', w.ausrichtung.join(', ')])} />
      : <p className="aui-text">{b.ohneProjekt ?? 'Kein Bauprojekt.'}</p>);
    for (const teil of stuecke(b.preise, ZEILEN_ANHANG)) anhang(ANHANG[3], noten => teil.length
      ? <><Tabelle kopf={['Wohnung', 'Preis', 'Geschoss', 'Zimmer', 'HNF', 'je m²']} rechts={[1, 3, 4, 5]} zeilen={teil.map(z => [z.nr, chf(z.preis), z.geschoss, de(z.zimmer, 1), m2(z.hnf), de(z.jeM2)])} />
        <p className="aui-uz">Der Erlös aus CALC auf die Wohnungen verteilt{fn.marke('Annahme: Parterre −3 %, je Obergeschoss +1 %, Attika +10 %; Summe = Erlös aus CALC', noten)}; kein Angebot.<Preisentscheid /></p></>
      : <p className="aui-text">{b.ohneListe ?? b.ohnePreis ?? 'Ohne Bauprojekt keine Verteilung.'}</p>);
    anhang(ANHANG[4], () => (
      <div className="aui-spalten">
        <div>{ohneBetrag(bw.chancen).length > 0 && <p className="aui-etikett">Chancen</p>}{satzliste(ohneBetrag(bw.chancen).slice(0, 6))}{ohneBetrag(bw.risiken).length > 0 && <p className="aui-etikett mt-3">Risiken</p>}{satzliste(ohneBetrag(bw.risiken).slice(0, 6))}</div>
        <div><p className="aui-etikett">Befunde der Jury, nicht eingehalten</p>{befundSaetze.length ? <>{satzliste(befundSaetze.slice(0, 7))}{befundSaetze.length > 7 && <p className="aui-uz">Weitere {befundSaetze.length - 7}: {[...new Set(befundArten.slice(7).map(q => q.regel))].join(', ')}.</p>}</> : <p className="aui-text">{p ? `${befundSatz(p.befunde).replace(/^a/, 'A')}.` : 'Kein Bauprojekt.'}</p>}</div>
      </div>
    ));
    anhang(ANHANG[5], () => fassade && p ? (
      <div className="aui-bild aui-fassadenschnitt" style={{ '--bild-hoehe': '118mm' } as CSSProperties}>
        <Fassadenschnitt w={fassade.wand} geschosshoehe={(() => { const g = p.haeuser[0].koerper.geschosse.find(y => y.art === 'voll'); return g ? g.bis - g.von : 3; })()} {...fassadenOptionen(p.haeuser[0], v?.ort?.gelaende)} />
      </div>
    ) : <p className="aui-text">Ohne Bauprojekt kein Wandaufbau.</p>, fassade ? `Fassadenschnitt 1:20, ${fassade.wand.name}` : undefined);
    anhang(ANHANG[6], () => (
      <div className="aui-spalten">
        <div className="space-y-2">
          <p className="aui-text">Verkaufspreis je m² {de(b.eingabe.annahmen.erloes)}: {bw.erloesQuelle.text}.</p>
          {(bw.erloesQuelle.verlauf ?? []).length > 0 && <Tabelle kopf={['Jahr', 'je m²', 'je Wohnung']} rechts={[1, 2]} zeilen={(bw.erloesQuelle.verlauf ?? []).slice(-6).map(z => [String(z.jahr), z.m2 ? de(z.m2) : '–', z.wohnung ? de(z.wohnung) : '–'])} />}
        </div>
        {b.sensitivitaet && !b.ohnePreis && <div className="space-y-2">
          <p className="aui-etikett">Wert in Mio. bei ±10 %, Mitte wie CALC</p>
          <Tabelle kopf={['Fläche', 'Preis −10 %', 'wie CALC', 'Preis +10 %']} rechts={[1, 2, 3]}
            zeilen={[...SCHRITTE.map((f, i) => [f ? `Fläche ${f > 0 ? '+' : '−'}10 %` : 'Fläche wie CALC', ...b.sensitivitaet!.feld[i].map(y => (y == null ? '–' : mio(y)))]),
              ['Baukosten −/0/+10 %', ...b.sensitivitaet.baukosten.map(y => (y == null ? '–' : mio(y)))]]} />
        </div>}
      </div>
    ));
    // Zwei Listen nebeneinander, je so lang, wie ein Blatt hoch ist; der Rest auf dem nächsten.
    const satzHoehe = (t: string[]) => t.reduce((m, z) => m + 1.8 + 4.9 * Math.ceil(druckText(z).length / 72), 0), je = (l: string[]) => stueckeNachHoehe(l, 12, 138, satzHoehe);
    const annahmen = je([...(tg ? [`Parkierung: ${tg.satz}`] : []), ...b.annahmen.slice(0, 9).map(a => `${a.titel}: ${a.wert}`)]), offenes = je([...offen, ...(v?.pruefen ?? []), ...(p?.offen ?? []), ...b.luecken].slice(0, 9));
    for (let i = 0; i < Math.max(annahmen.length, offenes.length); i++) anhang(ANHANG[7], () => (
      <div className="aui-spalten">
        <div>{annahmen[i]?.length ? <><p className="aui-etikett">Annahmen</p>{satzliste(annahmen[i])}</> : null}</div>
        <div>{offenes[i]?.length ? <><p className="aui-etikett">Noch offen</p>{satzliste(offenes[i])}</> : null}</div>
      </div>
    ));
    // Die Quellen zuletzt: erst jetzt sind alle Fussnoten vergeben.
    const alle = [...fn.liste];
    // Zwei Spalten zu 126 mm, je so hoch, wie neben den Grundlagen darunter Platz bleibt: nach der Zahl allein liefen lange Quellen unter den Blattrand.
    const quelleHoehe = (t: { t: string; i: number }[]) => t.reduce((m, q) => m + 1 + 3.9 * Math.ceil((q.t.length + 4) / 84), 0), unten = 4 + 4.4 * Math.ceil(`${HINWEIS} Grundlagen: ${s.grundlagen.join('; ')}.`.length / 150);
    for (const teil of stueckeNachHoehe(alle.map((t, i) => ({ t, i })), QUELLEN_JE_BLATT, 2 * (128 - unten), quelleHoehe)) anhang(ANHANG[8], () => (
      <>
        <ol className="columns-1 gap-8 text-[12px] sm:columns-2 print:columns-2 print:text-[8pt]">
          {teil.map(q => <li key={q.i} className="mb-1 break-inside-avoid"><sup className="aui-fn">{q.i + 1}</sup> {q.t}</li>)}
        </ol>
        <p className="aui-uz">{HINWEIS} Grundlagen: {s.grundlagen.join('; ')}.</p>
      </>
    ));
  }

  return <div className="aui-blaetter space-y-6" data-fassung={fassung}>{blaetter}</div>;
}

/** Für den Test: das Wortbudget, an dem `aui-text` gemessen wird. */
export const WORTBUDGET = WOERTER;
