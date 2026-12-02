/**
 * Wo eine Gemeinde ihre Baugesuche ausschreibt und wer Auskunft gibt
 * (2. Dezember, Julian zur Parzelle 6425 in Kloten, Dietlikerstrasse 51:
 * «ist Bau bewilligt, steht da; da muss auch der Link sein direkt in das
 * Bauamt mit der Ausschreibung»).
 *
 * Das Amtsblatt zeigt eine Ausschreibung nur ein Jahr lang; danach liegen
 * Pläne und Bewilligung bei der Gemeinde. Eingetragen ist nur, was auf der
 * Seite der Gemeinde nachgesehen ist, mit Datum; für jede andere Gemeinde
 * nennt die Seite keinen Verweis, statt einen zu raten.
 *
 * Kloten, nachgesehen am 2. Dezember 2026 auf kloten.ch/bauen: «Neue
 * Bauprojekte werden jeweils Donnerstags publiziert. Die aktuellen
 * Baugesuche finden Sie unter: https://www.kloten.ch/baupublikationen»
 * (dort 53 Einträge «BG 2026-0010: Dietlikerstrasse 48 ...») und «Die
 * Baupolizei ist Koordinationsstelle für die Abwicklung von
 * Baubewilligungen und Auskunftsstelle für Fragen rund ums Bauen».
 */
export interface Bauamt {
  kanton: string; gemeinde: string;
  /** Wie die Stelle heisst, die Auskunft gibt. */
  stelle: string;
  /** Die laufenden Ausschreibungen der Gemeinde. */
  ausschreibungen: string;
  /** Die Seite der Stelle: Verfahren und Kontakt. */
  auskunft: string;
  /** Wann nachgesehen (JJJJ-MM-TT). */
  geprueft: string;
}

export const BAUAEMTER: Record<string, Bauamt> = {
  'ZH:kloten': {
    kanton: 'ZH', gemeinde: 'Kloten', stelle: 'Baupolizei der Stadt Kloten',
    ausschreibungen: 'https://www.kloten.ch/baupublikationen', auskunft: 'https://www.kloten.ch/bauen', geprueft: '2026-12-02',
  },
};

export function bauamtFuer(kanton: string | null | undefined, gemeinde: string | null | undefined): Bauamt | null {
  if (!kanton || !gemeinde) return null;
  return BAUAEMTER[`${kanton.trim().toUpperCase()}:${gemeinde.trim().toLowerCase()}`] ?? null;
}
