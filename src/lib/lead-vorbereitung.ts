import { bodenText, wohnungText } from '@/lib/lead-auswertung';
import { gekommen, gemacht, geschrieben } from '../../api/_lib/lead-zusammenfassung.js';
import { eineStelle, gefundenSatz, zerlegt } from '../../api/_lib/lead-ort.js';
import type { LeadOrt } from '@/lib/lead-ort';

/**
 * Die Vorbereitung auf den Anruf eines Leads (1. Dezember, Julian zum Lead
 * aus Sempach: «Vorbereitung PDF für David, weil der dann anruft ... ist es
 * ein Haus, Wohnung etc. ... alles schön zusammengefasst und unten alle
 * Infos»). Oben, was David vor dem Anruf wissen muss, darunter jede Angabe.
 *
 * Was für ein Objekt es ist, sagt das Gebäuderegister des Bundes zur
 * Parzelle (Gebäudeklasse und -kategorie); hat der Eigentümer auf der
 * Check-Seite eine Wohnung gewählt, ist es Stockwerkeigentum. Den
 * Grundbuchauszug selbst gibt es nur beim Grundbuchamt; hier stehen die
 * Angaben, die frei sind, und der Weg zum amtlichen ÖREB-Auszug.
 */
export interface RegisterBau {
  klasse: number | null; kategorie: number | null; baujahr: number | null; wohnungen: number | null;
  geschosse: number | null; grundflaeche: number | null; status: number | null; adresse: string | null;
}

/** Die Kantone mit Namen: die Seiten sollen nie «Zürich» schreiben, wo Luzern gilt. */
export const KANTONE: Record<string, string> = {
  AG: 'Aargau', AI: 'Appenzell Innerrhoden', AR: 'Appenzell Ausserrhoden', BE: 'Bern', BL: 'Basel-Landschaft', BS: 'Basel-Stadt',
  FR: 'Freiburg', GE: 'Genf', GL: 'Glarus', GR: 'Graubünden', JU: 'Jura', LU: 'Luzern', NE: 'Neuenburg', NW: 'Nidwalden',
  OW: 'Obwalden', SG: 'St. Gallen', SH: 'Schaffhausen', SO: 'Solothurn', SZ: 'Schwyz', TG: 'Thurgau', TI: 'Tessin', UR: 'Uri',
  VD: 'Waadt', VS: 'Wallis', ZG: 'Zug', ZH: 'Zürich',
};
export const kantonName = (k: unknown) => (typeof k === 'string' && KANTONE[k.toUpperCase()]) || (typeof k === 'string' && k ? k : null);

const zahl = (v: unknown) => { const n = Number(v); return v != null && v !== '' && Number.isFinite(n) ? n : null; };

export function registerBau(a: Record<string, unknown>): RegisterBau {
  return {
    klasse: zahl(a.gklas), kategorie: zahl(a.gkat), baujahr: zahl(a.gbauj), wohnungen: zahl(a.ganzwhg), geschosse: zahl(a.gastw),
    grundflaeche: zahl(a.garea), status: zahl(a.gstat), adresse: typeof a.strname_deinr === 'string' ? a.strname_deinr : null,
  };
}

// Gebäudeklassen und -kategorien laut Merkmalskatalog des Gebäuderegisters (BFS).
const KLASSE: Record<number, string> = { 1110: 'Einfamilienhaus', 1121: 'Zweifamilienhaus', 1122: 'Mehrfamilienhaus', 1130: 'Wohnheim' };
const KATEGORIE: Record<number, string> = { 1020: 'Einfamilienhaus', 1030: 'Mehrfamilienhaus', 1040: 'Haus mit Wohnungen und Gewerbe', 1060: 'Gebäude ohne Wohnnutzung', 1080: 'Sonderbau' };
// Nur bestehende Bauten zählen (1004); projektierte und abgebrochene nicht.
const besteht = (b: RegisterBau) => b.status == null || b.status === 1004;

/** Was für ein Objekt: ein Satz, wie David ihn am Telefon braucht. */
export function objektArt(bauten: RegisterBau[] | null, wohnung: unknown): string | null {
  const w = wohnungText(wohnung);
  if (w) return `Eigentumswohnung (Stockwerkeigentum): ${w}`;
  // Ohne Antwort des Registers steht nichts da: am 26. Dezember stand bei Leads aus Facebook ohne Parzelle «Unbebautes Grundstück».
  if (!bauten) return null;
  const da = bauten.filter(besteht);
  if (!da.length) return 'Unbebautes Grundstück (kein bestehendes Gebäude im Register)';
  const art = (b: RegisterBau) => (b.klasse != null && KLASSE[b.klasse]) || (b.kategorie != null && KATEGORIE[b.kategorie]) || 'Gebäude';
  const haupt = [...da].sort((x, y) => (y.wohnungen ?? 0) - (x.wohnungen ?? 0))[0];
  const teile = [art(haupt), haupt.wohnungen ? `${haupt.wohnungen} ${haupt.wohnungen === 1 ? 'Wohnung' : 'Wohnungen'}` : null, haupt.baujahr ? `Baujahr ${haupt.baujahr}` : null].filter(Boolean);
  return da.length > 1 ? `${teile.join(', ')}; insgesamt ${da.length} Gebäude auf der Parzelle` : teile.join(', ');
}

/** Worauf David im Gespräch achten soll, aus den Antworten auf der Check-Seite. */
export function gespraechsfragen(a: Record<string, unknown>, bauten: RegisterBau[]): string[] {
  const f: string[] = [];
  if (a.eigentuemer === 'erbengemeinschaft') f.push('Erbengemeinschaft: Wer entscheidet mit, sind sich alle einig, ist die Erbteilung schon gemacht?');
  else if (a.eigentuemer === 'gemeinsam') f.push('Mehrere Eigentümer: Wer entscheidet mit, sind alle einverstanden?');
  else if (a.eigentuemer === 'vertretung') f.push('Vertritt den Eigentümer: Vollmacht vorhanden? Wer unterschreibt am Schluss?');
  if (a.absicht === 'verkaufen') f.push('Will verkaufen: Preisvorstellung, gewünschter Zeitpunkt, schon mit einem Makler oder Käufer im Gespräch?');
  else if (a.absicht === 'wert') f.push('Will den Wert kennen: Gibt es einen Anlass (Erbe, Scheidung, Alter, Umzug)? Wäre ein Verkauf denkbar?');
  else if (a.absicht === 'bauen') f.push('Will bauen: Selbst entwickeln oder an jemanden verkaufen, der baut?');
  if (a.zeitraum === '12') f.push('Zeitraum unter 12 Monaten: dringlich, Termin für eine Besichtigung vorschlagen.');
  if (a.kaufangebot === true) f.push('Möchte ein unverbindliches Kaufangebot: CALC rechnen, Rückmeldung innert zwei Arbeitstagen zugesagt.');
  if (a.wohnung) f.push('Stockwerkeigentum: Wertquote, Erneuerungsfonds, Reglement der Gemeinschaft erfragen.');
  else if (bauten.filter(besteht).some(b => (b.wohnungen ?? 0) > 1)) f.push('Mehrere Wohnungen: vermietet? Mieterspiegel und Mietzinse erfragen.');
  f.push('Wohnt der Eigentümer selbst im Haus? Bei Verkauf: Wohnrecht oder Rückmiete gewünscht?');
  f.push('Zustand: letzte Sanierungen (Dach, Fenster, Heizung, Küche, Bad), bekannte Mängel.');
  return f;
}

/** Die Gebäude der Parzelle beim Bund; null, wenn die Parzelle unbekannt ist oder der Bund nicht antwortet (nie «unbebaut»). */
export async function registerZurParzelle(egrid: string | null): Promise<RegisterBau[] | null> {
  if (!egrid || !/^CH[0-9A-Z]{12}$/.test(egrid)) return null;
  const q = new URLSearchParams({ layer: 'ch.bfs.gebaeude_wohnungs_register', searchField: 'egrid', searchText: egrid, contains: 'false', returnGeometry: 'false' });
  try {
    const r = await fetch(`https://api3.geo.admin.ch/rest/services/all/MapServer/find?${q}`);
    if (!r.ok) return null;
    const j = await r.json() as { results?: { attributes?: Record<string, unknown> }[] };
    return (j.results ?? []).map(x => registerBau(x.attributes ?? {}));
  } catch { return null; }
}

export type Zeile = [string, string];
export interface Vorbereitung { titel: string; untertitel: string; gemacht: string; oereb: { titel: string; satz: string | null; links: [string, string][] } | null; objekt: string | null; antworten: Zeile[]; kurz: Zeile[]; fragen: string[]; abschnitte: { titel: string; zeilen: Zeile[] }[]; quellen: string }

type LeadDaten = { name: string; email: string | null; telefon: string | null; adresse: string | null; egrid: string | null; angaben: Record<string, unknown>; erstellt_am: string; bemerkung?: string | null; nachricht?: string | null; art?: string };

const voll = (z: [string, unknown][]): Zeile[] => z.filter(([, w]) => w !== null && w !== undefined && w !== '').map(([t, w]) => [t, String(w)]);

export function vorbereitung(l: LeadDaten, register: RegisterBau[] | null, heute = new Date(), ort: LeadOrt | null = null): Vorbereitung {
  const a = l.angaben ?? {};
  const bauten = register ?? [];
  const kanton = kantonName(a.kanton);
  const wo = [a.gemeinde, kanton].filter(Boolean).join(', ');
  const stelle = eineStelle(ort) as LeadOrt['stellen'][number] | null;
  // An einer Adresse mit Hausnummer steht ein Haus. Fehlt es im Register an dieser Parzelle, hängt es meist am Baurecht.
  const art = register && !register.some(besteht) && !a.wohnung && zerlegt(l.adresse) ? 'Kein Gebäude im Register an dieser Parzelle, im Gespräch klären (Baurecht?)' : objektArt(register, a.wohnung);
  // Die Nachricht steht für sich; die Antworten tragen nie dieselben Titel wie die festen Zeilen der Ansicht.
  const antworten = geschrieben({ ...l, nachricht: null }) as Zeile[];
  const da = bauten.filter(besteht);
  return {
    titel: 'Gesprächsvorbereitung',
    untertitel: `${l.adresse ?? 'Ohne Adresse'}${wo ? ` · ${wo}` : ''} · erstellt am ${heute.toLocaleDateString('de-CH')}`,
    gemacht: gemacht(l),
    oereb: stelle ? { titel: `ÖREB-Kataster${stelle.kanton ? ` Kanton ${kantonName(stelle.kanton)}` : ''}${stelle.parzelle ? `, Parzelle ${stelle.parzelle}` : ''}${stelle.gemeinde ? ` ${stelle.gemeinde}` : ''}`,
      satz: gefundenSatz(ort),
      links: ([['Im GIS des Kantons', stelle.gis], ['Auszug als PDF', stelle.pdf]] as [string, string | null][]).filter((x): x is [string, string] => !!x[1]) } : null,
    objekt: art, antworten,
    kurz: voll([
      ['Name', l.name],
      ['Telefon', l.telefon],
      ['Liegenschaft', l.adresse],
      ['Objekt', art],
      // Alles, was die Person geantwortet oder geschrieben hat (26. Dezember), auch jede Frage aus dem Formular.
      ['Nachricht', l.nachricht?.trim()], ...antworten,
    ]),
    // Das Formular in Facebook fragt weder nach der Absicht noch zwingend nach der Adresse: beides steht dann zuoberst (30. Dezember).
    fragen: [
      ...(l.adresse ? [] : ['Um welche Liegenschaft geht es (Strasse, Nummer, Ort)?']),
      ...(a.domain === 'Facebook-Formular' && !a.absicht ? ['Will die Person verkaufen, bis wann und zu welcher Preisvorstellung?'] : []),
      ...gespraechsfragen(a, bauten),
    ],
    abschnitte: [
      { titel: 'Kontakt', zeilen: voll([['Name', l.name], ['Telefon', l.telefon], ['E-Mail', l.email], ['Notiz', l.bemerkung]]) },
      { titel: 'Grundstück (amtliche Vermessung)', zeilen: voll([
        ['Adresse', l.adresse], ['Gemeinde', a.gemeinde], ['Kanton', kanton], ['Parzelle', a.parzelle], ['E-GRID', l.egrid],
        ['Fläche', a.flaeche ? `${Number(a.flaeche).toLocaleString('de-CH')} m²` : null], ['Zone', a.zone],
        ['Boden-Richtwert', bodenText(a) ? `${bodenText(a)} (${Number(a.landpreis_m2).toLocaleString('de-CH')} CHF/m², amtliche Statistik)` : null],
      ]) },
      { titel: 'Gebäude (Gebäuderegister des Bundes)', zeilen: !register ? [['Gebäude', 'nicht abgefragt: die Parzelle ist nicht bekannt, oder der Bund antwortete nicht']] : da.length ? da.flatMap((b, i) => voll([
        [da.length > 1 ? `Gebäude ${i + 1}` : 'Art', (b.klasse != null && KLASSE[b.klasse]) || (b.kategorie != null && KATEGORIE[b.kategorie]) || null],
        ['Adresse', da.length > 1 ? b.adresse : null], ['Baujahr', b.baujahr], ['Wohnungen', b.wohnungen], ['Geschosse', b.geschosse],
        ['Grundfläche', b.grundflaeche ? `${b.grundflaeche.toLocaleString('de-CH')} m²` : null],
      ])) : [['Gebäude', 'keines eingetragen']] },
      { titel: 'Weitere Angaben', zeilen: voll([
        ['Heizung', a.heizung], ['Bauperiode', a.bauperiode], ['Bauprojekt im Register', a.projekt ? 'ja' : null],
        ['Webseite', a.domain], ['Herkunft', gekommen(a)],
      ]) },
      { titel: 'Grundbuch', zeilen: voll([
        ['Grundbuchauszug', 'Eigentum, Dienstbarkeiten und Pfandrechte nur beim Grundbuchamt der Gemeinde; im Gespräch erfragen, ob ein aktueller Auszug vorliegt'],
      ]) },
    ],
    quellen: 'Quellen: Angaben der Person; amtliche Vermessung und Bauzonen (Bund, Kanton); Gebäude- und Wohnungsregister (BFS).',
  };
}
