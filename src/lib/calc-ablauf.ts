/**
 * CALC YOU LATER, der Ablauf: der Weg einer Kalkulation vom Einreichen
 * über Prüfung und Freigabe bis zum gesendeten Angebot, und wo sie liegt
 * (Tabelle kalkulation, Migration 20261116140000).
 *
 * Eigene Datei, getrennt von der Rechnung (calc.ts) und vom Datenholen
 * (calc-daten.ts): das Cockpit zeigt, was wartet, und soll dafür nicht
 * die ganze Rechnung ins erste Bündel ziehen.
 */
import type { Gutachten } from '@/lib/gutachten';
import type { Oereb } from '@/lib/oereb';
import { supabase } from '@/integrations/supabase/client';
import type { Bewertung, CalcEingabe } from '@/lib/calc';
import type { Adresse } from '@/lib/calc-daten';
import type { AblaufPerson, AngebotFelder, FirmaId, Parzelle, Person, Rueckmeldung, SchriftId, Urteil, VorlageId } from '@/lib/angebot';

// Die erzeugten Typen kennen Tabelle und Funktion noch nicht.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = () => supabase as any;

/**
 * Der Weg einer Kalkulation (Julian, 19. November): der Agent reicht ein,
 * David prüft den Preis und wählt Firma und Vorlage (die Schrift gehört zur Firma), Tim visiert,
 * Julian kontrolliert, Tim bestätigt, David verschickt. Die Übergänge
 * erzwingt die Datenbank (kalkulation_schritt, Migration 20261119120000);
 * hier stehen nur die Namen für die Seite.
 */
export type Zustand = 'entwurf' | 'pruefung' | 'visum' | 'kontrolle' | 'bestaetigung' | 'angebot' | 'gesendet' | 'abgelehnt';
export type Schritt = 'einreichen' | 'speichern' | 'pruefen' | 'visieren' | 'kontrollieren' | 'bestaetigen' | 'zurueck' | 'ablehnen' | 'senden' | 'oeffnen';

export const ZUSTAND_TEXT: Record<Zustand, string> = {
  entwurf: 'Entwurf', pruefung: 'Preis festlegen', visum: 'Visum', kontrolle: 'Kontrolle', bestaetigung: 'Bestätigung',
  angebot: 'Versand', gesendet: 'Gesendet', abgelehnt: 'Abgelehnt',
};
/** Auch die Schritte des alten Wegs (bis 19. November), damit ältere Verläufe lesbar bleiben. */
export const SCHRITT_TEXT: Record<string, string> = {
  einreichen: 'eingereicht', speichern: 'gespeichert', pruefen: 'Preis festgelegt', visieren: 'visiert', kontrollieren: 'kontrolliert',
  bestaetigen: 'bestätigt', zurueck: 'zurück zur Prüfung', ablehnen: 'abgelehnt', senden: 'Angebot verschickt', oeffnen: 'wieder geöffnet',
  freigeben: 'freigegeben', angebot: 'Angebot gespeichert',
};
/** Was unterwegs ist, in der Reihenfolge des Wegs. */
export const UNTERWEGS: Zustand[] = ['pruefung', 'visum', 'kontrolle', 'bestaetigung', 'angebot'];
/** Vom Einreichen bis zum Versand: ein Tag. Dieselbe Zahl steht in der Datenbank. */
export const FRIST_STUNDEN = 24;

export interface Uhr { anteil: number; text: string; ueberfaellig: boolean; laeuft: boolean }

const dauer = (ms: number) => {
  const min = Math.max(0, Math.round(ms / 60000));
  const h = Math.floor(min / 60), m = min % 60;
  return h ? (m ? `${h} Std. ${m} Min.` : `${h} Std.`) : `${m} Min.`;
};

/** Wie viel vom Tag verbraucht ist. Null, solange nichts eingereicht ist. */
export function uhr(k: { zustand: Zustand; eingereicht_am: string | null; frist_am: string | null; gesendet_am: string | null }, jetzt = Date.now()): Uhr | null {
  if (!k.eingereicht_am || !k.frist_am || k.zustand === 'entwurf' || k.zustand === 'abgelehnt') return null;
  const start = Date.parse(k.eingereicht_am), ende = Date.parse(k.frist_am);
  if (!Number.isFinite(start) || !Number.isFinite(ende) || ende <= start) return null;
  const fertig = k.zustand === 'gesendet' && !!k.gesendet_am;
  const bis = fertig ? Date.parse(k.gesendet_am!) : jetzt;
  const rest = ende - bis;
  return {
    anteil: Math.max(0, (bis - start) / (ende - start)),
    text: fertig ? `gesendet nach ${dauer(bis - start)}` : rest >= 0 ? `noch ${dauer(rest)}` : `seit ${dauer(-rest)} überfällig`,
    ueberfaellig: rest < 0, laeuft: !fertig,
  };
}

/** CHF 2'350'000 -- ausgeschrieben, wie es in einem Angebot steht. */
export const betrag = (n: number) => `CHF ${Math.round(n).toLocaleString('de-CH')}`;

/**
 * Der Entwurf des Angebots. Ein Mensch formuliert es fertig; der Entwurf
 * sorgt dafür, dass Adresse, Betrag und Frist stimmen.
 */
export function angebotEntwurf(k: { kontakt?: string | null; adresse: string; ort?: string | null; preis: number; absender?: string | null }, heute = new Date()): string {
  const bis = new Date(heute.getTime() + 14 * 864e5).toLocaleDateString('de-CH', { day: 'numeric', month: 'long', year: 'numeric' });
  const wo = [k.adresse.trim(), k.ort?.trim()].filter(Boolean).join(' in ');
  return [
    `Guten Tag${k.kontakt?.trim() ? ` ${k.kontakt.trim()}` : ''}`,
    `Vielen Dank für das Gespräch und Ihre Angaben zur Liegenschaft an der ${wo}.`,
    `Wir haben die Liegenschaft geprüft und bieten Ihnen dafür ${betrag(k.preis)}.`,
    `Das Angebot gilt bis am ${bis}. Es setzt voraus, dass Grundbuchauszug, Mietverträge und der Zustand des Gebäudes unseren Annahmen entsprechen.`,
    'Gerne erläutere ich Ihnen das Angebot am Telefon oder bei Ihnen vor Ort.',
    `Freundliche Grüsse\n${k.absender?.trim() || ''}`.trim(),
  ].join('\n\n');
}

// ------------------------------------------------------------- Ablage

export interface VerlaufEintrag { schritt: string; name: string; am: string; notiz?: string; chf?: number; urteil?: Urteil }

/** Was gespeichert wird, damit ein Entwurf ohne neue Abfragen wieder aufgeht. */
export interface Eingaben {
  eingabe: CalcEingabe;
  adresse: Adresse;
  parzelleNr: string | null;
  eigentuemer: string | null;
  luecken: string[];
  /** Wer die Kalkulation angelegt hat. */
  name: string | null;
  /** Die Zahlen eines hochgeladenen Gutachtens; die Datei selbst bleibt beim Menschen. */
  gutachten?: Gutachten | null;
  /** Was ein hochgeladener ÖREB-Auszug zum Grundstück sagt. */
  oereb?: Oereb | null;
}

export interface Kalkulation {
  id: string; erstellt_am: string; geaendert_am: string;
  adresse: string; plz: string | null; gemeinde: string | null; kanton: string | null;
  egrid: string | null; parzelle_id: string | null; anfrage_id: string | null; kontakt: string | null; test: boolean;
  eingaben: Eingaben; ergebnis: Bewertung;
  empfehlung_chf: number | null; zustand: Zustand; preis_chf: number | null;
  eingereicht_am: string | null; frist_am: string | null; gesendet_am: string | null;
  angebot_text: string | null; verlauf: VerlaufEintrag[];
  /** Woher der Lead kam: im Aurora erfasst oder per Mail eingegangen. */
  quelle: 'aurora' | 'mail';
  parzellen: Parzelle[];
  personen: Person[];
  firma: FirmaId | null; vorlage: VorlageId | null; schrift: SchriftId | null;
  /** Die Felder des Briefs; leer, bis David sie das erste Mal speichert. */
  angebot: Partial<AngebotFelder>;
  preis_urteil: Urteil | null; preis_grund: string | null;
}

export type KalkulationKurz = Pick<Kalkulation, 'id' | 'erstellt_am' | 'adresse' | 'plz' | 'gemeinde' | 'kanton' | 'kontakt' | 'test' | 'empfehlung_chf' | 'zustand' | 'preis_chf' | 'eingereicht_am' | 'frist_am' | 'gesendet_am' | 'verlauf' | 'vorlage' | 'preis_urteil' | 'preis_grund'>
  /** Der Ort in LV95, für das Luftbild in der Liste, und wer den Entwurf angelegt hat; aus der Eingabe, nicht die ganze Eingabe. */
  & { e?: number | null; n?: number | null; von?: string | null };

const KURZ = 'id, erstellt_am, adresse, plz, gemeinde, kanton, kontakt, test, empfehlung_chf, zustand, preis_chf, eingereicht_am, frist_am, gesendet_am, verlauf, vorlage, preis_urteil, preis_grund, e:eingaben->adresse->e, n:eingaben->adresse->n, von:eingaben->>name';

/**
 * Die Rückmeldungen, aus denen die Seite lernt: was nach Davids Prüfung
 * geboten wird, verglichen mit der Empfehlung. Testdaten zählen nie.
 */
export function rueckmeldungen(liste: KalkulationKurz[]): Rueckmeldung[] {
  return liste
    .filter(k => !k.test && !['entwurf', 'pruefung', 'abgelehnt'].includes(k.zustand) && (k.empfehlung_chf ?? 0) > 0 && (k.preis_chf ?? 0) > 0)
    .map(k => ({
      empfehlung: k.empfehlung_chf!, preis: k.preis_chf!, urteil: k.preis_urteil, grund: k.preis_grund, kanton: k.kanton, vorlage: k.vorlage,
      am: [...k.verlauf].reverse().find(v => v.schritt === 'pruefen')?.am ?? k.erstellt_am,
      wer: [...k.verlauf].reverse().find(v => v.schritt === 'pruefen')?.name ?? null, adresse: k.adresse, gemeinde: k.gemeinde,
    }));
}

// ------------------------------------------------------------- Bemerkungen zum Preis

/**
 * Ein Wort zum Preis, wie im Gespräch (Julian, 20. November: «ist richtig
 * so, nicht richtig so ... 4,1 Millionen weil das und das, dass auch
 * Aurora lernt, warum»). Jeder kann es zu jeder Kalkulation schreiben, auch
 * zu einem Entwurf. Empfehlung, Kanton und Testmarke hält die Datenbank
 * beim Schreiben fest (Migration 20261120120000).
 */
export interface Bemerkung {
  id: string; kalkulation_id: string; erstellt_am: string; user_id: string | null; name: string;
  urteil: Urteil | null; preis_chf: number | null; text: string;
  empfehlung_chf: number | null; kanton: string | null; test: boolean;
}

const BEMERKUNG = 'id, kalkulation_id, erstellt_am, user_id, name, urteil, preis_chf, text, empfehlung_chf, kanton, test';

export async function bemerkungenLaden(kalkulationId?: string): Promise<Bemerkung[]> {
  let q = db().from('kalkulation_bemerkung').select(BEMERKUNG);
  q = kalkulationId ? q.eq('kalkulation_id', kalkulationId).order('erstellt_am').limit(500) : q.order('erstellt_am', { ascending: false }).limit(1000);
  const r = await q;
  if (r.error) throw r.error;
  return r.data ?? [];
}

export async function bemerkungSchreiben(b: { kalkulation_id: string; name: string; urteil: Urteil | null; preis_chf: number | null; text: string }): Promise<Bemerkung> {
  const r = await db().from('kalkulation_bemerkung').insert(b).select(BEMERKUNG).maybeSingle();
  if (r.error) throw r.error;
  return r.data;
}

export async function bemerkungLoeschen(id: string): Promise<void> {
  const r = await db().from('kalkulation_bemerkung').delete().eq('id', id);
  if (r.error) throw r.error;
}

/**
 * Was die Bemerkungen dem Lernen geben: je Kalkulation das jüngste Urteil
 * mit Preis. Wo der Ablauf schon einen gebotenen Preis kennt, zählt der
 * (er ist durch vier Hände gegangen); so zählt keine Kalkulation doppelt.
 */
export function rueckmeldungenAusBemerkungen(liste: Bemerkung[], schonGezaehlt: Set<string>, adressen?: Map<string, string>, gemeinden?: Map<string, string | null>): Rueckmeldung[] {
  const juengste = new Map<string, Bemerkung>();
  for (const b of liste) {
    if (b.test || !b.urteil || !(b.preis_chf! > 0) || !(b.empfehlung_chf! > 0) || schonGezaehlt.has(b.kalkulation_id)) continue;
    const da = juengste.get(b.kalkulation_id);
    if (!da || da.erstellt_am < b.erstellt_am) juengste.set(b.kalkulation_id, b);
  }
  return [...juengste.values()].map(b => ({
    empfehlung: b.empfehlung_chf!, preis: b.preis_chf!, urteil: b.urteil, grund: b.text, kanton: b.kanton, vorlage: null, am: b.erstellt_am,
    wer: b.name, adresse: adressen?.get(b.kalkulation_id) ?? null, gemeinde: gemeinden?.get(b.kalkulation_id) ?? null,
  }));
}

/** Alle Rückmeldungen: aus dem Ablauf und aus den Bemerkungen, ohne die Kalkulation, um die es gerade geht. */
export function alleRueckmeldungen(kalkulationen: KalkulationKurz[], bemerkungen: Bemerkung[], ohne?: string): Rueckmeldung[] {
  const k = kalkulationen.filter(x => x.id !== ohne);
  const ablauf = k.filter(x => rueckmeldungen([x]).length > 0);
  return [...rueckmeldungen(ablauf), ...rueckmeldungenAusBemerkungen(bemerkungen.filter(b => b.kalkulation_id !== ohne), new Set(ablauf.map(x => x.id)), new Map(kalkulationen.map(x => [x.id, x.adresse])), new Map(kalkulationen.map(x => [x.id, x.gemeinde])))];
}

/** Die jüngsten Kalkulationen. Die Tabelle ist klein: eine Zeile je Lead. */
export async function kalkulationenLaden(): Promise<KalkulationKurz[]> {
  const r = await db().from('kalkulation').select(KURZ).order('erstellt_am', { ascending: false }).limit(200);
  if (r.error) throw r.error;
  return r.data ?? [];
}

export async function kalkulationLaden(id: string): Promise<Kalkulation | null> {
  const r = await db().from('kalkulation').select('*').eq('id', id).maybeSingle();
  if (r.error) throw r.error;
  return r.data ?? null;
}

export type Entwurf = Pick<Kalkulation, 'adresse' | 'plz' | 'gemeinde' | 'kanton' | 'egrid' | 'parzelle_id' | 'anfrage_id' | 'kontakt' | 'test' | 'eingaben' | 'ergebnis' | 'empfehlung_chf' | 'quelle' | 'parzellen' | 'personen'>;

/** Einen Entwurf anlegen oder ändern. Was eingereicht ist, lässt die Datenbank nicht mehr ändern. */
export async function entwurfSpeichern(e: Entwurf, id?: string | null): Promise<Kalkulation> {
  const r = id
    ? await db().from('kalkulation').update({ ...e, geaendert_am: new Date().toISOString() }).eq('id', id).select('*').maybeSingle()
    : await db().from('kalkulation').insert(e).select('*').maybeSingle();
  if (r.error) throw r.error;
  if (!r.data) throw new Error('Diese Kalkulation ist schon eingereicht und lässt sich nicht mehr ändern.');
  return r.data;
}

export async function entwurfLoeschen(id: string): Promise<void> {
  const r = await db().from('kalkulation').delete().eq('id', id);
  if (r.error) throw r.error;
}

export interface SchrittDaten { urteil?: Urteil; firma?: FirmaId; vorlage?: VorlageId; schrift?: SchriftId; angebot?: AngebotFelder }

/** Ein Schritt im Ablauf. Reihenfolge, Rollen und Uhr erzwingt die Datenbank (kalkulation_schritt). */
export async function schritt(id: string, was: Schritt, name: string, mehr: { chf?: number | null; notiz?: string | null; text?: string | null; daten?: SchrittDaten | null } = {}): Promise<Kalkulation> {
  const r = await db().rpc('kalkulation_schritt', { p_id: id, p_schritt: was, p_name: name, p_chf: mehr.chf ?? null, p_notiz: mehr.notiz ?? null, p_text: mehr.text ?? null, p_daten: mehr.daten ?? null });
  if (r.error) throw new Error(r.error.message || 'Der Schritt liess sich nicht ausführen.');
  return r.data;
}

// ------------------------------------------------------------- Phase

/**
 * Wo eine Kalkulation steht und bei wem (Julian, 22. November: «man muss
 * auch sehen, in welcher Phase die Rechnung ist ... wo ist sie aktuell?»).
 * Drei Phasen: rechnen und einreichen (wer den Entwurf angelegt hat), den
 * Preis festlegen und verschicken (wer bei «Wer was tut» die Rolle
 * «Entscheidet und verschickt» hat). Die Namen kommen aus der Datenbank.
 */
export const PHASEN = ['Rechnen und einreichen', 'Preis festlegen', 'Verschicken'] as const;

export interface Phase { nr: 1 | 2 | 3 | null; titel: string; bei: string | null }

export function phase(
  k: { zustand: Zustand; verlauf: VerlaufEintrag[]; von?: string | null },
  personen: { name: string; rollen: string[] }[],
): Phase {
  const entscheid = personen.filter(p => p.rollen.includes('visum')).map(p => p.name.trim()).filter(Boolean);
  const bei = entscheid.length ? entscheid.join(' oder ') : null;
  const zuletzt = (s: string) => [...k.verlauf].reverse().find(v => v.schritt === s)?.name?.trim() || null;
  switch (k.zustand) {
    case 'entwurf': return { nr: 1, titel: PHASEN[0], bei: k.von?.trim() || k.verlauf[0]?.name?.trim() || null };
    case 'angebot': return { nr: 3, titel: PHASEN[2], bei };
    case 'gesendet': return { nr: null, titel: 'Verschickt', bei: zuletzt('senden') };
    case 'abgelehnt': return { nr: null, titel: 'Abgelehnt', bei: zuletzt('ablehnen') };
    // Prüfung und die Stände des alten Wegs: dort legt jetzt wer entscheidet den Preis fest.
    default: return { nr: 2, titel: PHASEN[1], bei };
  }
}

/** «Phase 2 von 3 · Preis festlegen · bei Tim», «Verschickt · von Tim». */
export function phaseText(p: Phase): string {
  return [p.nr ? `Phase ${p.nr} von ${PHASEN.length}` : null, p.titel, p.bei ? `${p.nr ? 'bei' : 'von'} ${p.bei}` : null]
    .filter(Boolean).join(' · ');
}

/**
 * Die Liste der Kalkulationen (roter Faden, Paket 7): zuerst, was bei dir
 * liegt; die Phasen 1, 2 und 3 filtern getrennt; Verschickt und Abgelehnt
 * stehen darunter. Das Cockpit führt mit ?liste= hinein.
 */
export type ListenWahl = 'bei-dir' | 1 | 2 | 3 | 'gesendet' | 'abgelehnt';

/** Liegt die Kalkulation bei diesem Namen? «Tim oder Julian» zählt für beide. */
export function beiMir(p: Phase, ich: string): boolean {
  const n = ich.trim().toLowerCase();
  if (!n || p.nr == null || !p.bei) return false;
  return p.bei.split(' oder ').some(b => b.trim().toLowerCase() === n);
}

/** Welche Liste zuerst steht: ?liste= aus dem Cockpit, sonst «bei dir», ohne Namen Phase 2. */
export function startWahl(liste: string | null, ich: string): ListenWahl {
  switch (liste) {
    case 'entwuerfe': return 1;
    case 'pruefen': return 2;
    case 'angebot': return 3;
    case 'gesendet': return 'gesendet';
    case 'abgelehnt': return 'abgelehnt';
    default: return ich.trim() ? 'bei-dir' : 2;
  }
}

export function inWahl(k: { zustand: Zustand; verlauf: VerlaufEintrag[] }, wahl: ListenWahl, ich: string, personen: { name: string; rollen: string[] }[]): boolean {
  if (wahl === 'gesendet' || wahl === 'abgelehnt') return k.zustand === wahl;
  const p = phase(k, personen);
  return wahl === 'bei-dir' ? beiMir(p, ich) : p.nr === wahl;
}

// ------------------------------------------------------------- Wer was tut

const PERSON = 'id, name, titel, email, telefon, firma, rollen, user_id, reihe';

/** Wer prüft, visiert, kontrolliert, versendet und unterschreibt (angebot_person). Wenige Zeilen. */
export async function ablaufPersonenLaden(): Promise<AblaufPerson[]> {
  const r = await db().from('angebot_person').select(PERSON).order('reihe').order('name').limit(100);
  if (r.error) throw r.error;
  return r.data ?? [];
}

/** Anlegen oder ändern; das lässt die Datenbank nur einem Admin. */
export async function ablaufPersonSpeichern(p: Omit<AblaufPerson, 'id'> & { id?: string | null }): Promise<AblaufPerson> {
  const { id, ...rest } = p;
  const r = id
    ? await db().from('angebot_person').update(rest).eq('id', id).select(PERSON).maybeSingle()
    : await db().from('angebot_person').insert(rest).select(PERSON).maybeSingle();
  if (r.error) throw new Error(r.error.message || 'Speichern hat nicht geklappt.');
  if (!r.data) throw new Error('Nur ein Admin legt fest, wer was tut.');
  return r.data;
}

export async function ablaufPersonLoeschen(id: string): Promise<void> {
  const r = await db().from('angebot_person').delete().eq('id', id);
  if (r.error) throw r.error;
}
