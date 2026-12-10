/**
 * Woher ein Besuch kommt, festgehalten beim ersten Aufruf der Sitzung.
 *
 * Bis zum 18. November las der Lead seine Herkunft aus dem Link. Die
 * Check-Seite schreibt den Link aber um, sobald eine Adresse gewählt ist
 * (damit Teilen und Neu laden dieselbe Parzelle zeigen), und dabei
 * verschwanden gclid und utm_*: ein Lead aus einer Anzeige kam ohne
 * Herkunft an, und Google konnte ihn keinem Klick zuordnen.
 *
 * Gespeichert wird im Speicher des Tabs (sessionStorage), nicht in einem
 * Cookie; er verfällt mit dem Tab. Die Zahlen sind keine Personendaten,
 * nur Kennungen der Anzeige.
 */
export const FELDER = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'gclid', 'gbraid', 'wbraid', 'fbclid'] as const;
/** Die Kennungen eines Anzeigenklicks bei Google. */
export const KLICK = ['gclid', 'gbraid', 'wbraid'] as const;
const SCHLUESSEL = 'pc-herkunft';

/** Die Werbeangaben aus einem Link, gekürzt. */
export function herkunftAus(suche: string): Record<string, string> {
  const u = new URLSearchParams(suche);
  const aus: Record<string, string> = {};
  for (const k of FELDER) {
    const v = u.get(k);
    if (v) aus[k] = v.slice(0, 200);
  }
  return aus;
}

function gemerkt(): Record<string, string> {
  try { return JSON.parse(sessionStorage.getItem(SCHLUESSEL) || '{}') as Record<string, string>; } catch { return {}; }
}

/**
 * Beim Start aufrufen, bevor die Seite ihren Link umschreibt. Der erste
 * Aufruf mit Werbeangaben gilt; ein späterer Link ohne sie löscht nichts.
 */
export function merkeHerkunft(suche = typeof window === 'undefined' ? '' : window.location.search): void {
  const neu = herkunftAus(suche);
  if (!Object.keys(neu).length || Object.keys(gemerkt()).length) return;
  try { sessionStorage.setItem(SCHLUESSEL, JSON.stringify(neu)); } catch { /* privates Fenster: dann nur, was im Link steht */ }
}

/** Was zum Lead gehört: das Gemerkte, ergänzt um den Link von jetzt. */
export function sitzungsHerkunft(suche = typeof window === 'undefined' ? '' : window.location.search): Record<string, string> {
  return { ...herkunftAus(suche), ...gemerkt() };
}

/**
 * Titel und Satz oben, passend zur Anzeige. Die Kampagne «Verkäufer Zürich» (Google, seit 25. November) wirbt mit
 * Suchbegriffen rund um «Haus verkaufen»; die Seite begrüsste mit «Was steckt in Ihrem Haus? Baujahr, Wohnungen,
 * Heizung». Vom 3. bis 9. Dezember kamen 34 Besuche aus der Anzeige und kein einziger gab eine Adresse ein
 * (Ablauf «Werbung täglich», 9. Dezember; vom 26. bis 30. November waren es noch zwei Leads). Wer verkaufen will,
 * liest oben, dass es um ihn geht und dass es auf Wunsch ein Kaufangebot gibt. Versprochen wird nur, was die Seite
 * hält: Prüfung der Adresse aus amtlichen Daten und ein unverbindliches Angebot auf Wunsch.
 */
export function einstiegFuer(herkunft: Record<string, string>): { titel: string; satz: string } | null {
  const merkmal = `${herkunft.utm_campaign ?? ''} ${herkunft.utm_term ?? ''} ${herkunft.utm_content ?? ''}`.toLowerCase();
  // «verkaeufer» (Kampagne), «verkäufer» und «verkaufen» (Suchbegriff).
  if (/verkauf|verkaeuf|verkäuf/.test(merkmal)) return {
    // Kurz: auf dem iPhone muss das Adressfeld über dem Cookie-Hinweis stehen (10. Dezember: mit zwei Sätzen lag
    // es darunter). Das Kaufangebot steht gleich unter dem Feld in der Liste, nicht noch einmal hier.
    titel: 'Haus verkaufen?',
    satz: 'Zuerst wissen, was auf Ihrem Grundstück möglich ist. Adresse eingeben, das Ergebnis kommt aus den amtlichen Registern.',
  };
  return null;
}
