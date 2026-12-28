/**
 * Auitekt im Kanton Schwyz (19. Dezember 2026, Julian: «Zürcherstrasse 16, Lachen SZ … mach das in Auitekt»).
 *
 * Schwyz rechnet anders als Zürich: keine Ausnützungsziffer, sondern Baugeschosszahl (BGZ) und
 * Flächennutzungsziffer (FNZ). Die FNZ begrenzt die senkrecht projizierte Innengrundfläche aller oberirdischen
 * Baukörper, Nebenbauten eingeschlossen, gegenüber der anrechenbaren Landfläche (Art. 11 Abs. 1 und 2 PBR Lachen);
 * die Geschosse darüber gibt die BGZ. Die Studie rechnet darum die Innengrundfläche gegen die FNZ, nicht eine
 * Geschossfläche gegen FNZ × BGZ (bis zum 19. Dezember so; Vergleich mit einem Entwicklungsdossier). Attika und
 * Untergeschoss kommen dazu, solange das Attika nicht mehr als 60 % des Geschosses darunter hat und das Untergeschoss
 * nicht zu mehr als 80 % der Aussenfläche frei steht (Art. 9 Abs. 2 und 3).
 *
 * Eingelesen ist nur Lachen, und nur, was ein zweiter Leser gegengeprüft hat (Planungs- und Baureglement,
 * Genehmigung vom 27. Januar 2026, RRB 59/2026; Planungs- und Baugesetz SRSZ 400.100). Für jede andere Schwyzer
 * Gemeinde sagt die Studie «nicht eingelesen» und rechnet nichts. Geraten wird nichts: was offen ist (Strassen-
 * abstand nach Strassengesetz, Richtung des grossen Grenzabstands), steht als Annahme da.
 */
import type { ZonenRegeln } from '@/lib/machbarkeit';
import type { Baurecht, Herkunft, Mass, Variante } from '@/lib/architekt/typen';
import type { Bauprojekt, Befund } from '@/lib/architekt/projekt/typen';

export interface SzZone {
  /** Baugeschosszahl: zulässige Vollgeschosse (Art. 9). */
  bgz: number;
  /** Flächennutzungsziffer (Art. 11). */
  fnz: number;
  /** Wohnanteilziffer (mindestens) oder Gewerbeanteilziffer (höchstens), Art. 10. */
  waz?: number; gaz?: number;
  gebaeudehoehe?: number; firsthoehe?: number; laenge?: number;
  /**
   * Höchstens so viele Wohneinheiten je Baute «in der Regel» (Art. 19 Abs. 3: W1 Ein- und Doppeleinfamilienhäuser,
   * W2 höchstens 3 je Baute). In den Wohngewerbezonen gilt Abs. 3 sinngemäss (Art. 20 Abs. 2): gelesen als WG2 wie W2
   * und WG3 wie W3 (Reiheneinfamilienhäuser und Wohnblöcke), nach der Zahl der Geschosse; das ist eine Lesart.
   */
  wohneinheiten?: number; wohneinheitenSinngemaess?: boolean;
  /** Mehrlängenzuschlag nur in den Wohnzonen (Art. 7 Abs. 3). */
  mehrlaenge: boolean;
  artikel: string;
}

export interface SzErlass {
  kanton: 'SZ'; gemeinde: string; bfs: number;
  titel: string; stand: string; url: string; gelesen: string;
  zonen: Record<string, SzZone>;
}

/** PBR Lachen, gegengeprüft am 19. Dezember 2026. Die Kürzel sind die des Zonenplans (typ_kommunal_bezeichnung). */
export const PBR_LACHEN: SzErlass = {
  kanton: 'SZ', gemeinde: 'Lachen', bfs: 1344,
  titel: 'Planungs- und Baureglement Lachen', stand: 'Genehmigung vom 27. Januar 2026 (RRB 59/2026)',
  url: 'https://oereblex.sz.ch/api/attachments/4196', gelesen: '2026-12-19',
  zonen: {
    W1: { bgz: 1, fnz: 0.3, gaz: 0.5, wohneinheiten: 2, gebaeudehoehe: 4.5, firsthoehe: 6, laenge: 30, mehrlaenge: true, artikel: 'Art. 19 Abs. 4' },
    W2: { bgz: 2, fnz: 0.3, gaz: 0.5, wohneinheiten: 3, mehrlaenge: true, artikel: 'Art. 19 Abs. 4' },
    W3: { bgz: 3, fnz: 0.3, gaz: 1, mehrlaenge: true, artikel: 'Art. 19 Abs. 4' },
    WG2: { bgz: 2, fnz: 0.4, waz: 1, wohneinheiten: 3, wohneinheitenSinngemaess: true, mehrlaenge: false, artikel: 'Art. 20 Abs. 3' },
    WG3: { bgz: 3, fnz: 0.4, waz: 1.5, wohneinheitenSinngemaess: true, mehrlaenge: false, artikel: 'Art. 20 Abs. 3' },
  },
};

const ERLASSE: SzErlass[] = [PBR_LACHEN];

/** Das Kürzel aus dem Namen des Zonenplans: «Wohnzone 2» → W2, «Wohngewerbezone 3» → WG3. */
export function szKuerzel(bezeichnung: string | null | undefined): string | null {
  const b = (bezeichnung ?? '').trim();
  let m = /^Wohngewerbezone\s*(\d)$/i.exec(b);
  if (m) return `WG${m[1]}`;
  m = /^Wohnzone\s*(\d)$/i.exec(b);
  if (m) return `W${m[1]}`;
  m = /^Kernzone\s*(\d)$/i.exec(b);
  return m ? `K${m[1]}` : null;
}

export function szErlass(gemeinde: string | null | undefined): SzErlass | null {
  const g = (gemeinde ?? '').trim().toLowerCase();
  return ERLASSE.find(e => e.gemeinde.toLowerCase() === g) ?? null;
}

/** Die Zone aus dem Zonenplan (geodienste.ch, npl_nutzungsplanung_v1_2_0, Ebene grundnutzung) als Regeln für die Studie. */
export function regelnAusSz(p: Record<string, unknown>, gemeinde: string | null): ZonenRegeln {
  const bezeichnung = typeof p.typ_kommunal_bezeichnung === 'string' ? p.typ_kommunal_bezeichnung : null;
  const code = Number(p.hauptnutzung_code);
  const abk = szKuerzel(bezeichnung);
  const z = abk ? szErlass(gemeinde)?.zonen[abk] ?? null : null;
  return {
    bezeichnung, abkuerzung: abk ?? bezeichnung, gemeinde,
    // Die Ziffer der Studie: FNZ × BGZ (siehe oben). Ohne eingelesene Bauordnung keine.
    az: z ? Math.round(z.fnz * z.bgz * 1000) / 1000 : null, bmz: null, uez: z ? z.fnz : null,
    vollgeschosse: z ? z.bgz : null, dachgeschosse: null, untergeschosse: null,
    hoehe: z?.gebaeudehoehe ?? null, hoeheArt: z?.gebaeudehoehe ? 'Gebäudehöhe' : null, firsthoehe: z?.firsthoehe ?? null,
    wohnanteilMin: null, rechtsstatus: typeof p.rechtsstatus === 'string' ? p.rechtsstatus : null, dokument: null,
    // Bauzonen nach dem Datenmodell des Bundes: 11 Wohnen, 12 Arbeiten, 13 Misch, 14 Zentrum. Verkehrsflächen und
    // Gewässer innerhalb der Bauzone (Code 16 bis 19) und die Uferschutzzone (39) sind keine Bauzone.
    bauzone: code >= 11 && code <= 14,
    quelle: 'kanton',
  };
}

const PBG = (para: string): Herkunft => ({ art: 'amtlich', quelle: `${para} PBG Schwyz (SRSZ 400.100)`, url: 'https://www.lexfind.ch/tolv/259256/de' });

/** Die Geschosshöhe, mit der die Studie rechnet (volumen.ts): daraus die Gebäudehöhe für § 60 PBG. */
const GESCHOSS = 3.0;

/** Grenzabstand nach § 60 Abs. 1 PBG: die Hälfte der Gebäudehöhe, mindestens 3 m. */
export function szKantonalerAbstand(gebaeudehoehe: number): number {
  return Math.max(3, gebaeudehoehe / 2);
}

/**
 * Das Baurecht einer Schwyzer Zone. Null: die Bauordnung der Gemeinde ist nicht eingelesen oder kennt die Zone
 * nicht; dann rechnet die Studie nicht (Schwyz kennt keinen kantonalen Mindestwert, der eine Dichte ergäbe).
 */
export function baurechtSz(zone: ZonenRegeln, gemeinde?: string | null): Baurecht {
  const ort = gemeinde ?? zone.gemeinde ?? '';
  const e = szErlass(ort);
  const abk = zone.abkuerzung?.trim() ?? '';
  const z = e?.zonen[abk] ?? null;
  const erlass = (art: string): Herkunft => ({ art: 'amtlich', quelle: `${e!.titel}, ${art}`, url: e!.url });
  const offen: string[] = [];
  const hinweise: string[] = [];

  if (!e || !z) {
    offen.push(e ? `Die Zone ${abk} ist im ${e.titel} nicht eingelesen: ohne Baugeschosszahl und Flächennutzungsziffer rechnet die Studie nichts.`
      : `Die Bauordnung${ort ? ` von ${ort}` : ''} ist nicht eingelesen: im Kanton Schwyz bestimmt sie Baugeschosszahl, Flächennutzungsziffer und Grenzabstand; die Studie rechnet ohne sie nichts.`);
  }
  const n = z?.bgz ?? 0;
  // Die Gebäudehöhe des Hauses, das die Studie setzt: Vollgeschosse mal Geschosshöhe. Daraus der kantonale Abstand.
  const gh = z?.gebaeudehoehe ?? n * GESCHOSS;
  const kantonal = szKantonalerAbstand(gh);
  const klein = Math.max(5, kantonal);
  const gross = Math.max(klein, 1.5 * kantonal);

  const grundabstand: Mass = z ? { wert: klein, herkunft: { art: 'amtlich', quelle: `${e!.titel}, Art. 7 Abs. 1 (mindestens 5 m); § 60 Abs. 1 PBG Schwyz (halbe Gebäudehöhe, mindestens 3 m; hier ${gh.toFixed(1)} m Gebäudehöhe angenommen)`, url: e!.url } }
    : { wert: 3, herkunft: PBG('§ 60 Abs. 1') };
  const grundabstandGross: Mass | null = z && gross > klein + 1e-9 ? {
    wert: Math.round(gross * 100) / 100,
    herkunft: { art: 'annahme', quelle: `${e!.titel}, Art. 7 Abs. 2: 150 % des kantonalen Abstands; die Ausrichtung bestimmt die Bewilligungsbehörde, angenommen vor der Hauptwohnseite` },
  } : null;
  if (z) {
    offen.push(`Grosser Grenzabstand (Art. 7 Abs. 2 PBR): 150 % des kantonalen Abstands, ${(1.5 * kantonal).toFixed(2)} m bei ${gh.toFixed(1)} m Gebäudehöhe. Ob 150 % des kantonalen Abstands (§ 60 PBG) oder des Mindestabstands von 5 m gemeint ist, und in welche Richtung er gilt, bestimmt die Bewilligungsbehörde: angenommen ist der kantonale Abstand, vor der Hauptwohnseite.`);
    offen.push('Strassenabstand: das Strassengesetz des Kantons Schwyz ist nicht eingelesen (Art. 8 Abs. 3 PBR verweist darauf). Angenommen ist der Grenzabstand der Zone; bei der Kantonsstrasse beim Tiefbauamt erfragen.');
    offen.push(`Attika und Dachgeschoss zählen als Vollgeschoss, wenn ihre Innengrundfläche mit 2 m lichter Höhe mehr als 60 % des Geschosses darunter misst; ein Untergeschoss, wenn es zu mehr als 80 % der Aussenfläche frei steht (Art. 9 Abs. 2 und 3 PBR). Das Attika der Studie springt um seine Höhe zurück (§ 60 Abs. 3 lit. c PBG) und ist höchstens 60 % so tief wie das Haus. An einer Schmalseite springt es ebenfalls um seine Höhe zurück (Terrasse), an der anderen steht es bündig; nach § 60 Abs. 3 lit. c PBG zählt es dort nur zur Gebäudehöhe nicht, wenn es im Giebeldreieck von 45° liegt: offen.`);
  }
  if (z?.wohneinheiten && !z.wohneinheitenSinngemaess) hinweise.push(abk === 'W1'
    ? 'In der Wohnzone 1 sind Einfamilien- und Doppeleinfamilienhäuser die Regel (Art. 19 Abs. 3 PBR Lachen): die Studie setzt Häuser mit höchstens 2 Wohnungen.'
    : `In der ${zone.bezeichnung ?? abk} sind Einfamilien- und Doppeleinfamilienhäuser mit höchstens ${z.wohneinheiten} Wohneinheiten je Baute die Regel (Art. 19 Abs. 3 PBR Lachen): die Studie empfiehlt nur Häuser mit höchstens ${z.wohneinheiten} Wohnungen, als mehr kleinere Häuser oder wenige grosse Villen (die Grösse nennt das Reglement nicht). Gebäudegruppen mit mehr Wohnungen stehen als Variante «Verdichtete Bauweise (Art. 13)» da, unter Vorbehalt.`);
  if (abk.startsWith('WG')) hinweise.push(z?.wohneinheiten
    ? `In den Wohngewerbezonen gilt Art. 19 Abs. 3 sinngemäss (Art. 20 Abs. 2 PBR Lachen): gelesen ist die ${abk} wie die W2, höchstens ${z.wohneinheiten} Wohneinheiten je Baute (Lesart, mit der Gemeinde klären).`
    : `In den Wohngewerbezonen gilt Art. 19 Abs. 3 sinngemäss (Art. 20 Abs. 2 PBR Lachen): gelesen ist die ${abk} wie die W3, wo Reiheneinfamilienhäuser und Wohnblöcke die Regel sind; darum Mehrfamilienhäuser (Lesart, mit der Gemeinde klären).`);
  if (z?.waz) hinweise.push(`Wohnanteilziffer ${z.waz}: so viele Vollgeschossanteile sind mindestens dem Wohnen vorbehalten (Art. 10 PBR Lachen); gewerbliche Nutzung in lärmvorbelasteten Gebieten verkehrsseitig.`);
  if (z?.gaz) hinweise.push(`Gewerbeanteilziffer höchstens ${z.gaz} (Art. 10 und ${z.artikel} PBR Lachen).`);
  if (z) {
    hinweise.push(VERDICHTET_TEXT);
    hinweise.push('Arealüberbauung ab 3\'000 m² Landfläche möglich (Art. 14 PBR Lachen); einen Bonus nach Art. 28 gibt ein Gestaltungsplan oder, ohne ihn, die verdichtete Bauweise (Art. 13 Abs. 3).');
    hinweise.push('Eine Arealüberbauung über insgesamt 4\'000 m² braucht einen Gestaltungsplan (Art. 4 Abs. 2 PBR Lachen); ohne Arealüberbauung nur, wo der Zonenplan es vorsieht.');
    hinweise.push('Je Wohnung mindestens 1.5 Abstellplätze für Autos und 2 für Velos, dazu Besucherplätze (Art. 34 Abs. 1 lit. a PBR Lachen); bei neuen Mehrfamilienhäusern besonnte Erholungsflächen von mindestens 12 % der anrechenbaren Landfläche (Art. 39 Abs. 2 PBR Lachen).');
    hinweise.push('Zwei Drittel der freizuhaltenden Fläche sind zu begrünen (Art. 11 Abs. 3 PBR Lachen).');
  }

  return {
    gemeinde: ort, kuerzel: abk, zone: zone.bezeichnung ?? '',
    // Schwyz kennt die Fassungen des Zürcher Rechts nicht; «neu» heisst hier nur: keine Übergangsbestimmung.
    fassung: 'neu', fassungHerkunft: PBG('§ 60'),
    erlass: e ? { titel: e.titel, stand: e.stand, url: e.url, gelesen: e.gelesen } : null,
    abstaendeGelesen: !!z,
    // Die FNZ begrenzt die Innengrundfläche (Art. 11 Abs. 1); sie steht einmal da, nicht noch als Überbauungsziffer.
    ziffer: z ? { art: 'AZ', wert: z.fnz, grundflaeche: true, herkunft: erlass(`${z.artikel} lit. c, Art. 11 Abs. 1 (Flächennutzungsziffer: projizierte Innengrundfläche ÷ anrechenbare Landfläche)`) } : null,
    ueberbauung: null,
    freiflaeche: null,
    vollgeschosse: z ? { wert: z.bgz, herkunft: erlass(`${z.artikel}, Art. 9 (Baugeschosszahl)`) } : null,
    dachgeschosse: null,
    attika: z ? { wert: 1, herkunft: erlass('Art. 9 Abs. 2 (zählt erst über 60 %)') } : null,
    untergeschosse: z ? { wert: 0, herkunft: erlass('Art. 9 Abs. 3') } : null,
    hoehe: z?.gebaeudehoehe ? { wert: z.gebaeudehoehe, herkunft: erlass(z.artikel), name: 'Gebäudehöhe' } : null,
    dachhoehe: z?.firsthoehe ? { wert: z.firsthoehe, herkunft: erlass(z.artikel), name: 'Firsthöhe' } : null,
    grundabstand, grundabstandGross,
    mehrlaenge: z?.mehrlaenge ? [{ ab: 20, anteil: 0.25, hoechstens: null, zuschlagHoechstens: 4, abHoehe: null, herkunft: erlass('Art. 7 Abs. 3') }] : [],
    anStrasse: null,
    gebaeudelaenge: z?.laenge ? { wert: z.laenge, herkunft: erlass(z.artikel) } : null,
    gebaeudebreite: null,
    strasse: { wert: klein, herkunft: { art: 'annahme', quelle: 'Annahme: Strassengesetz Schwyz nicht eingelesen (Art. 8 Abs. 3 PBR); gerechnet mit dem Grenzabstand der Zone' } },
    weg: { wert: 3, herkunft: PBG('§ 65 (Privatstrasse)') },
    // Die 1.50 m zur Zonengrenze (§ 67a PBG) rechnet die Lage an der Uferschutzzone selbst (schwyz-daten.ts).
    nichtbauzone: null,
    attikaRuecksprung: { wert: 1, herkunft: PBG('§ 60 Abs. 3 lit. c (Rücksprung um die eigene Höhe)') },
    attikaHoechstAnteil: z ? { wert: 0.6, herkunft: erlass('Art. 9 Abs. 2 (über 60 % zählt das Attika als Vollgeschoss)') } : null,
    bonus: null,
    hauptseite: grundabstandGross ? 'vor der Hauptwohnseite (angenommen; Art. 7 Abs. 2 PBR: Ausrichtung bestimmt die Behörde)' : null,
    hinweise, offen,
    wohneinheitenJeBaute: z?.wohneinheiten ? { wert: z.wohneinheiten, herkunft: z.wohneinheitenSinngemaess
      ? { art: 'annahme', quelle: `${e!.titel}, Art. 20 Abs. 2 mit Art. 19 Abs. 3 sinngemäss (Lesart: ${abk} wie W${abk.slice(2)})`, url: e!.url }
      : erlass('Art. 19 Abs. 3 («die Regel»)') } : null,
  };
}

/**
 * Zürcher Paragraphen in Sätzen der Studie: in Schwyz gilt eigenes Recht. Wo es dieselbe Regel kennt, steht seine
 * Grundlage da (Gebäudeabstand § 63 Abs. 3 PBG SZ); sonst bleibt die Zürcher Stelle, ausdrücklich als «Annahme
 * (Zürcher Praxis)», nie als Schwyzer Recht. Sätze, die schon Schwyz nennen, bleiben, wie sie sind.
 */
export function szText(t: string): string {
  // Schon als Annahme gekennzeichnet: nur sagen, dass es Zürcher Recht ist.
  if (/^Annahme/.test(t)) return t.replace(/(§§? ?\d+[a-z]?(?: Abs\. ?\d+)?) PBG(?! Schwyz| SZ| ZH)/g, '$1 PBG ZH');
  return t
    .replace('(§ 271 PBG)', '(§ 63 Abs. 3 PBG Schwyz: wie mit Grenze)')
    .replace(/(§§? ?\d+[a-z]?(?:(?:,| und| bis) ?\d+[a-z]?)*(?: Abs\. ?\d+)?(?: lit\. [a-z])?) PBG(?! Schwyz| SZ)(?: ZH)?(?! \(Annahme)/g, '$1 PBG ZH (Annahme: Zürcher Praxis)')
    .replace(/\bBBV I (§ ?\d+)(?! ZH)/g, 'BBV I $1 ZH (Annahme: Zürcher Praxis)');
}

const PBR_URL = 'https://oereblex.sz.ch/api/attachments/4196';

/** Verdichtete Bauweise in einem Satz (Art. 13 PBR Lachen), wörtlich nach dem Reglement. */
export const VERDICHTET_TEXT = 'Verdichtete Bauweise (Art. 13 PBR Lachen): in Kern-, Wohn- und Wohngewerbezonen zulässig, sofern es sich nicht um Strassenzüge mit vorwiegendem Einfamilienhauscharakter handelt; Gebäudegruppen mit mindestens fünf Wohneinheiten mit drei und mehr Zimmern. Dann Anspruch auf den Bonus nach Art. 28 Abs. 1 lit. a bis c und e: reduzierte innere Abstände, BGZ + 1 (in Wohnzonen die Ausnahme), FNZ + 0.1, weniger Abstellplätze bei öffentlichem Verkehr. Ohne Gestaltungsplan.';

/** Der Zuschlag, den die Variante «Verdichtete Bauweise» rechnet: FNZ + 0.1 (Art. 13 Abs. 3 mit Art. 28 Abs. 1 lit. c). */
export const VERDICHTET_PLUS = {
  wert: 0.1, text: 'verdichtete Bauweise: FNZ + 0.1 (Art. 13 Abs. 3 und Art. 28 Abs. 1 lit. c PBR Lachen)',
  herkunft: { art: 'amtlich' as const, quelle: 'Planungs- und Baureglement Lachen, Art. 13 Abs. 3 und Art. 28 Abs. 1 lit. c (FNZ + 0.1)', url: PBR_URL },
};

/** Warum die verdichtete Bauweise nie die Empfehlung ist: zwei Voraussetzungen, die die Studie nicht prüfen kann. */
export const VERDICHTET_VORBEHALT = 'Verdichtete Bauweise nach Art. 13 PBR Lachen: zulässig nur, wenn die Strasse nicht vorwiegend Einfamilienhauscharakter hat (vor Ort prüfen) und die Gebäudegruppe mindestens fünf Wohneinheiten mit drei und mehr Zimmern umfasst. Eingerechnet ist FNZ + 0.1 (Art. 28 Abs. 1 lit. c); die inneren Abstände sind nicht reduziert (lit. a nennt kein Mass), kein zusätzliches Geschoss (in Wohnzonen die Ausnahme; in der Wohngewerbezone BGZ + 1 nach lit. b nicht eingerechnet, Art. 11 Satz 2 mindert dann die FNZ). Von der Gemeinde bestätigen lassen: keine Empfehlung.';
const PBG_SZ_URL = 'https://www.lexfind.ch/tolv/259256/de';

/** Die Quelle eines Befunds im Projekt, für Schwyz: Schwyzer Grundlage, wo gelesen; sonst Annahme (Zürcher Praxis). */
export function szQuelle(q: Befund['quelle']): Befund['quelle'] {
  const t = q.text;
  if (/^§ 302 Abs\. 2 PBG ZH/.test(t)) return { art: 'Gesetz', text: 'Art. 38 Abs. 1 PBR Lachen: Wohn- und Arbeitsräume mit Fensterfläche mindestens 1/10 der anrechenbaren Innengrundfläche', url: PBR_URL };
  if (/^§ 305 Abs\. 1 PBG ZH/.test(t)) return { art: 'Gesetz', text: 'Art. 38 Abs. 3 PBR Lachen: Treppenlauf in Mehrfamilienhäusern mindestens 1.20 m; Gänge 1.20 m und Haustür 1.00 m: Annahme (Zürcher Praxis, § 305 Abs. 1 PBG ZH)', url: PBR_URL };
  if (/^§ 239[ab]/.test(t)) return { art: 'Gesetz', text: `§ 57 Abs. 3 PBG Schwyz: Mehrfamilienhäuser ab sechs Wohneinheiten anpassbar für Menschen mit Behinderungen; die Schwelle der Zugänglichkeit und des Lifts: Annahme (Zürcher Praxis, ${t.replace(/:.*$/, '')})`, url: PBG_SZ_URL };
  if (/^WDV ZH/.test(t)) return { art: 'Annahme', text: `Annahme (Zürcher Praxis): ${t}; in Schwyz gilt die kantonale Energieverordnung, U-Wert nicht gelesen` };
  if (/^BZO Kloten/.test(t)) return { art: 'Annahme', text: `Annahme (Zürcher Praxis): ${t}; in Lachen Abstellplätze für Velos nach Art. 34 Abs. 1 lit. a PBR` };
  if (q.art === 'Gesetz' && /PBG ZH|BBV I|\bPBG\b(?! Schwyz)/.test(t)) return { ...q, art: 'Annahme', text: `Annahme (Zürcher Praxis): ${t}` };
  if (/\bPBG\b(?! Schwyz| ZH)/.test(t)) return { ...q, text: szText(t) };
  return q;
}

/** Das Projekt für Schwyz: Quellen und Sätze ohne Zürcher Paragraphen als Schwyzer Recht. */
export function szProjektUmschreiben<P extends Pick<Bauprojekt, 'befunde' | 'annahmen' | 'offen'>>(p: P): P {
  p.befunde = p.befunde.map(b => ({ ...b, regel: szText(b.regel), ist: szText(b.ist), soll: szText(b.soll), quelle: szQuelle(b.quelle) }));
  p.annahmen = p.annahmen.map(a => ({ ...a, wert: szText(a.wert), herkunft: { ...a.herkunft, quelle: szText(a.herkunft.quelle) } }));
  p.offen = p.offen.map(szText);
  return p;
}

/**
 * Was das Schwyzer Recht am fertigen Projekt prüft: Wohneinheiten je Baute (W2, und sinngemäss WG2), Abstellplätze,
 * Erholungsfläche, Arealüberbauung und Gestaltungsplanpflicht. Rot, wo das Projekt die Regel nicht einhält. Die
 * Wohneinheiten werden je Haus nach der Zone geprüft, in der es steht (`Baukoerper.zone`).
 */
export function szProjektBefunde(recht: Baurecht, v: Variante, p: Bauprojekt): Befund[] {
  const e = szErlass(recht.gemeinde);
  const z = e?.zonen[recht.kuerzel] ?? null;
  if (!e || !z) return [];
  const pbr = (text: string): Befund['quelle'] => ({ art: 'Gesetz', text: `${e.titel}, ${text}`, url: e.url });
  const b: Befund[] = [];
  const zoneVon = (i: number) => p.haeuser[i]?.koerper.zone ?? recht.kuerzel;
  const je = p.haeuser.map(h => new Set(h.grundrisse.flatMap(g => g.wohnungen.map(w => w.nr))).size);
  const kuerzel = [...new Set(p.haeuser.map((_, i) => zoneVon(i)))];
  for (const k of kuerzel) {
    const zk = e.zonen[k];
    const idx = p.haeuser.map((_, i) => i).filter(i => zoneVon(i) === k);
    const ist = idx.map(i => `${p.haeuser[i].name}: ${je[i]}`).join(', ');
    if (zk?.wohneinheiten && v.art === 'verdichtet') {
      b.push({ regel: `${k}: in der Regel höchstens ${zk.wohneinheiten} Wohneinheiten je Baute`, hart: false, ok: true, ist,
        soll: 'verdichtete Bauweise: Gebäudegruppe statt Ein- bis Dreifamilienhäuser (Art. 13 Abs. 2), Gemeinde bestätigen', quelle: pbr('Art. 19 Abs. 3 und Art. 13 Abs. 2') });
    } else if (zk?.wohneinheiten) {
      const meiste = Math.max(0, ...idx.map(i => je[i]));
      const art = k === 'W1' ? 'Ein- und Doppeleinfamilienhäuser' : `Ein- und Doppeleinfamilienhäuser mit höchstens ${zk.wohneinheiten} Wohneinheiten je Baute`;
      b.push({ regel: `${k}: in der Regel höchstens ${zk.wohneinheiten} Wohneinheiten je Baute`, hart: !v.vorbehalt, ok: meiste <= zk.wohneinheiten, ist,
        soll: v.vorbehalt ? `≤ ${zk.wohneinheiten} («${art}» die Regel); mehr nur mit Gestaltungsplan oder Arealüberbauung (Art. 14 und 28), Bewilligung offen` : `≤ ${zk.wohneinheiten} («${art}» die Regel)`,
        quelle: pbr(zk.wohneinheitenSinngemaess ? `Art. 20 Abs. 2 mit Art. 19 Abs. 3 sinngemäss (${k} gelesen wie W${k.slice(2)}; Lesart)` : 'Art. 19 Abs. 3') });
    } else if (zk?.wohneinheitenSinngemaess) {
      b.push({ regel: `${k}: Wohneinheiten je Baute`, hart: false, ok: true, ist, soll: `Art. 19 Abs. 3 sinngemäss: ${k} gelesen wie W${k.slice(2)}, Reiheneinfamilienhäuser und Wohnblöcke die Regel (Lesart, mit der Gemeinde klären)`, quelle: pbr('Art. 20 Abs. 2') });
    }
  }
  if (v.art === 'verdichtet') {
    const gross = p.wohnungen.filter(w => w.zimmer >= 3).length;
    b.push({ regel: 'Verdichtete Bauweise: mindestens fünf Wohneinheiten mit drei und mehr Zimmern', hart: true, ok: gross >= 5, ist: `${gross} von ${p.wohnungen.length} Wohnungen mit 3 und mehr Zimmern`, soll: '≥ 5 je Gebäudegruppe', quelle: pbr('Art. 13 Abs. 2') });
    b.push({ regel: 'Verdichtete Bauweise: kein Strassenzug mit vorwiegendem Einfamilienhauscharakter', hart: false, ok: false, ist: 'nicht geprüft', soll: 'vor Ort und mit der Gemeinde prüfen', quelle: pbr('Art. 13 Abs. 2') });
  }
  const n = p.wohnungen.length;
  const noetig = Math.ceil(n * 1.5);
  b.push({ regel: 'Abstellplätze 1.5 je Wohnung', hart: false, ok: !!p.garage && p.garage.plaetze >= noetig, ist: p.garage ? `${p.garage.oberirdisch} oberirdisch, ${p.garage.unterirdisch} in der Tiefgarage` : 'keine gezeichnet', soll: `≥ ${noetig} und Besucherplätze`, quelle: pbr('Art. 34 Abs. 1 lit. a') });
  const land = v.ziffer.flaeche;
  b.push({ regel: 'Erholungsfläche 12 % der anrechenbaren Landfläche', hart: false, ok: true, ist: 'nicht gezeichnet', soll: `≥ ${Math.ceil(land * 0.12).toLocaleString('de-CH')} m², besonnt, abseits des Verkehrs`, quelle: pbr('Art. 39 Abs. 2') });
  if (v.grundstueckM2 > 3000) b.push({ regel: 'Arealüberbauung möglich', hart: false, ok: true, ist: `${Math.round(v.grundstueckM2).toLocaleString('de-CH')} m²`, soll: "> 3'000 m² anrechenbare Landfläche", quelle: pbr('Art. 14 Abs. 1') });
  if (v.grundstueckM2 > 4000) b.push({ regel: 'Gestaltungsplanpflicht für eine Arealüberbauung', hart: false, ok: !v.vorbehalt, ist: `${Math.round(v.grundstueckM2).toLocaleString('de-CH')} m²${v.vorbehalt ? '; ob die Gemeinde die Gebäudegruppe als zusammenhängende Überbauung beurteilt, ist offen' : '; diese Variante braucht keine Arealüberbauung'}`, soll: "über 4'000 m² nur mit Gestaltungsplan (Art. 4 Abs. 2)", quelle: pbr('Art. 4 Abs. 2 und Art. 14 Abs. 1') });
  // Die Rechnung am gezeichneten Haus (rechtspruefung.ts) kennt nur Zürcher Recht: das steht da, statt dass sie stillschweigend fehlt.
  b.push({ regel: 'Recht am gezeichneten Haus', hart: false, ok: false, ist: 'nicht nachgemessen: Ziffer, Abstände und Höhe stehen, wie die Volumenstudie sie gerechnet hat', soll: 'am fertigen Plan nachmessen', quelle: pbr('Art. 7, 9 und 11') });
  return b;
}
