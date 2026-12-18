/**
 * Auswertung der Check-Seiten: aus den Zeilen von check_trichter() je
 * Webseite (Domain), wie viele Besucher jeden Schritt erreicht haben, und
 * wo sie aussteigen. Je Webseite, nicht je Marke (Julian, 8. November):
 * eine Marke kann mehrere Domains haben, und die Werbung läuft je Domain. Rein und ohne Datenbank, damit es ein Test prüfen kann.
 */
export const SCHRITTE = ['aufruf', 'suche', 'ergebnis', 'rechner', 'kontakt', 'lead'] as const;
export type Schritt = typeof SCHRITTE[number];
export const SCHRITT_TEXT: Record<Schritt, string> = {
  aufruf: 'Besucher', suche: 'Adresse gesucht', ergebnis: 'Ergebnis gesehen',
  rechner: 'Rechner geöffnet', kontakt: 'Fragen beantwortet', lead: 'Leads',
};

export interface TrichterZeile { marke: string; domain: string; ereignis: string; sitzungen: number; quelle: string }
export interface SeitenTrichter { domain: string; marke: string; werte: Record<Schritt, number>; quote: number | null }

export function trichterJeSeite(zeilen: TrichterZeile[]): SeitenTrichter[] {
  const je = new Map<string, { marke: string; werte: Record<Schritt, number> }>();
  for (const z of zeilen) {
    if (!(SCHRITTE as readonly string[]).includes(z.ereignis)) continue;
    const domain = z.domain.replace(/^www\./, '');
    const e = je.get(domain) ?? { marke: z.marke, werte: Object.fromEntries(SCHRITTE.map(s => [s, 0])) as Record<Schritt, number> };
    e.werte[z.ereignis as Schritt] += Number(z.sitzungen) || 0;
    je.set(domain, e);
  }
  return [...je.entries()]
    .map(([domain, { marke, werte }]) => ({ domain, marke, werte, quote: werte.aufruf ? werte.lead / werte.aufruf : null }))
    .sort((a, b) => b.werte.lead - a.werte.lead || b.werte.aufruf - a.werte.aufruf);
}

/** Summe über alle Webseiten, für die Kennzahlenleiste. */
export function gesamt(t: SeitenTrichter[]): Record<Schritt, number> {
  const s = Object.fromEntries(SCHRITTE.map(x => [x, 0])) as Record<Schritt, number>;
  for (const m of t) for (const x of SCHRITTE) s[x] += m.werte[x];
  return s;
}

/** Besucher je Quelle (facebook, google, direkt ...), meiste zuerst. */
export function quellen(zeilen: TrichterZeile[]): { quelle: string; besucher: number; leads: number }[] {
  const je = new Map<string, { besucher: number; leads: number }>();
  for (const z of zeilen) {
    const q = je.get(z.quelle) ?? { besucher: 0, leads: 0 };
    if (z.ereignis === 'aufruf') q.besucher += Number(z.sitzungen) || 0;
    if (z.ereignis === 'lead') q.leads += Number(z.sitzungen) || 0;
    je.set(z.quelle, q);
  }
  return [...je.entries()].map(([quelle, v]) => ({ quelle, ...v })).sort((a, b) => b.besucher - a.besucher);
}

/**
 * Testdaten sind gekennzeichnet (CLAUDE.md: Name TEST, Quelle test) und
 * zählen nicht mit. Am 15. November waren 3 der 4 Anfragen Tests und
 * standen in der Zahl "Leads" (Julian: "stimmen die analytics?").
 */
export function istTest(l: { name?: string | null; angaben?: Record<string, unknown> | null }): boolean {
  return /\btest\b/i.test(l.name ?? '') || String(l.angaben?.quelle ?? '').toLowerCase() === 'test';
}

/** Die Wohnung, die der Eigentümer auf der Check-Seite angetippt hat (Stockwerkeigentum). */
export function wohnungText(w: unknown): string | null {
  if (!w || typeof w !== 'object') return null;
  const x = w as { stock?: string; zimmer?: number; flaeche?: number; nr?: string };
  return [x.stock, x.zimmer ? `${String(x.zimmer).replace('.', ',')} Zi.` : null, x.flaeche ? `${x.flaeche} m²` : null, x.nr ? `Nr. ${x.nr}` : null].filter(Boolean).join(' · ') || null;
}

export const prozent = (x: number | null) => (x == null ? '–' : `${(x * 100).toFixed(x < 0.1 ? 1 : 0)} %`);

/** Die Antworten aus dem Fragebogen der Check-Seiten, wie sie im Lead stehen. */
export const ANTWORT_TEXT: Record<'eigentuemer' | 'absicht' | 'zeitraum', Record<string, string>> = {
  eigentuemer: { allein: 'Ja, allein', gemeinsam: 'Ja, gemeinsam mit anderen', erbengemeinschaft: 'Ja, als Erbengemeinschaft',
    vertretung: 'Nein, ich vertrete den Eigentümer', nein: 'Nein' },
  absicht: { verkaufen: 'Verkaufen', bauen: 'Bauen, aus- oder umbauen', wert: 'Den Wert kennen', informieren: 'Nur informieren', ersetzen: 'Heizung ersetzen' },
  zeitraum: { 12: 'In den nächsten 12 Monaten', 36: 'In 1 bis 3 Jahren', offen: 'Noch offen' },
};


/**
 * Boden-Richtwert eines Leads (angaben.boden_chf, seit 15. November von den
 * Check-Seiten: Fläche mal Baulandpreis der Gemeinde, nur ZH und BL).
 * Damit die grossen Liegenschaften zuerst angerufen werden.
 */
export function bodenWert(a: Record<string, unknown> | null | undefined): number | null {
  const x = Number(a?.boden_chf);
  return Number.isFinite(x) && x > 0 ? x : null;
}
export function bodenText(a: Record<string, unknown> | null | undefined): string | null {
  const x = bodenWert(a);
  if (!x) return null;
  return x >= 1e6 ? `Boden rund CHF ${(x / 1e6).toLocaleString('de-CH', { maximumFractionDigits: 2 })} Mio.` : `Boden rund CHF ${Math.round(x / 1000).toLocaleString('de-CH')}'000`;
}
/** Nach Wert sortiert: mit Richtwert absteigend, ohne ans Ende, dort neueste zuerst. */
export function nachWert<T extends { angaben?: Record<string, unknown> | null; erstellt_am: string }>(l: T[]): T[] {
  return [...l].sort((x, y) => (bodenWert(y.angaben) ?? -1) - (bodenWert(x.angaben) ?? -1) || y.erstellt_am.localeCompare(x.erstellt_am));
}

/**
 * Warum unter einer Webseite kein Lead steht, obwohl sie welche zählt: Der
 * Schritt «Lead» wird erst nach dem Speichern gezählt, der Lead war also da.
 * Fehlt er, ist er als Test ausgeblendet oder wurde gelöscht (die Zählung
 * bleibt, der Lead nicht).
 */
export function leerGrund(domain: string, gezaehlt: number, tests: number): string {
  if (!gezaehlt) return `Noch keine Leads von ${domain} in diesem Zeitraum.`;
  if (tests) return `${tests === 1 ? 'Ein Lead ist' : `${tests} Leads sind`} als Test ausgeblendet (Name mit «Test»). Oben «Testdaten zeigen».`;
  return `Gezählt ${gezaehlt === 1 ? 'ist ein Lead' : `sind ${gezaehlt} Leads`}, in der Liste steht keiner mehr: gelöscht.`;
}

/**
 * Die Antworten aus dem Formular in Facebook, als Frage und Antwort (18. Dezember: die Formulare fragen nach
 * Liegenschaft, Zeitpunkt und Adresse; die Liste zeigte davon nichts). Name, E-Mail, Telefon und der bevorzugte Kanal
 * stehen schon in der Zeile. Meta schreibt Fragen und Antworten als Schlüssel («wann_wäre_ein_verkauf_denkbar?»,
 * «in_12_monaten»): lesbar gemacht, nicht übersetzt.
 */
export function formularAntworten(a: Record<string, unknown> | null | undefined): [string, string][] {
  const f = a?.formular;
  if (!f || typeof f !== 'object' || a?.domain !== 'Facebook-Formular') return [];
  const lesbar = (s: string) => { const t = s.replace(/_/g, ' ').replace(/\s+/g, ' ').trim(); return t ? t[0].toUpperCase() + t.slice(1) : t; };
  const schon = /^(full_?name|name|vorname|nachname|first_?name|last_?name|e[-_ ]?mail.*|email|phone.*|telefon.*|kanal|channel)$/i;
  return Object.entries(f as Record<string, unknown>)
    .filter(([k, v]) => !schon.test(k.trim()) && v != null && String(v).trim())
    .map(([k, v]) => [lesbar(k), lesbar(String(v))]);
}
