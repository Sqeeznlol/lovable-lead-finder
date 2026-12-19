/**
 * Die Navigation nach dem roten Faden (Paket 1, docs/roter-faden.md;
 * Julian, 18. Dezember: «man muss alles 20 mal anklicken»): fünf
 * Hauptreiter nach dem Weg Finden → Rechnen → Leads, jeder Bereich gehört
 * genau einem davon. Auf dem Handy sind es unten genau diese fünf Felder,
 * am Computer die Leiste mit denselben Gruppen. «Mehr» zeigt nur, was unten
 * nicht schon steht. Die Adressen der Bereiche bleiben (/karte, /calc ...),
 * damit alte Links gelten.
 */

// Jeder Bereich ist eine Adresse: /zentrale, /baugesuche ... ("/" ist das Cockpit).
export const TABS = ['cockpit', 'suche', 'leads', 'calc', 'auitekt', 'zentrale', 'baugesuche', 'leadlisten', 'wunsch', 'karte', 'arrondierung', 'gelegenheiten', 'auswertung', 'kalender', 'karte3d', 'admin'] as const;
export type Tab = typeof TABS[number];
export const istTab = (x: string | undefined): x is Tab => !!x && (TABS as readonly string[]).includes(x);

export type HauptId = 'cockpit' | 'finden' | 'rechnen' | 'leads' | 'mehr';
export type Ziel = { id: Tab; label: string };
export type Hauptreiter = { id: HauptId; label: string; eintraege: Ziel[] };

export const HAUPTREITER: Hauptreiter[] = [
  // Was heute zu tun ist, mit dem Weg vom Lead zum Angebot.
  { id: 'cockpit', label: 'Cockpit', eintraege: [
    { id: 'cockpit', label: 'Cockpit' },
  ] },
  // Wo Grundstücke herkommen. Die Suche zuerst: sie steht mit Kopfzeile und
  // Unterreitern da, die Karte füllt den ganzen Schirm.
  { id: 'finden', label: 'Finden', eintraege: [
    // Ein Satz, eine Liste: «Alle W2 in Dietikon» (Julian, 16. November).
    { id: 'suche', label: 'Suche' },
    // Karte und 3D-Karte sind ein Eintrag mit Umschalter «2D / 3D» (19. Dezember, Julian: «zusammenlegen»).
    { id: 'karte', label: 'Karte' },
    // Feste Ordner mit Parzellen nach einem Kriterium, mit den Favoriten (19. November).
    { id: 'wunsch', label: 'Parzellen nach Wunsch' },
    { id: 'gelegenheiten', label: 'Gelegenheiten' },
    { id: 'baugesuche', label: 'Baugesuche' },
    // Wohngebäude mit Öl oder Gas, bis 1980 gebaut, Deutschschweiz (Gebäuderegister).
    { id: 'leadlisten', label: 'Lead-Listen' },
    // Nachbarn jeder Parzelle und die Nachbarparzellen der Kundenfonds nach Potenzial.
    { id: 'arrondierung', label: 'Arrondierung' },
  ] },
  // Vom Lead zur Kaufpreisempfehlung; der Auitekt als Schritt einer Kalkulation.
  { id: 'rechnen', label: 'Rechnen', eintraege: [
    // Vom Lead zur Kaufpreisempfehlung und in einem Tag zum Angebot (16. November).
    { id: 'calc', label: 'Calc You Later' },
    // Die Volumenstudie je Parzelle (18. Dezember, Julian: «wo finde ich auitekt»).
    { id: 'auitekt', label: 'Auitekt' },
  ] },
  // Die Leads der Check-Seiten und von Facebook, mit der Auswertung.
  { id: 'leads', label: 'Leads', eintraege: [
    { id: 'leads', label: 'Leads' },
  ] },
  { id: 'mehr', label: 'Mehr', eintraege: [
    { id: 'auswertung', label: 'Auswertung' },
    // Jedes Kundenvorhaben an einem Ort, von der Adressliste an.
    { id: 'zentrale', label: 'Zentrale' },
    // Anmeldungen, Teams, Wer was tut, Einstellungen und Protokoll.
    { id: 'admin', label: 'Admin' },
    // Messen und Kongresse der Branche: wann, wo, mit Adresse.
    { id: 'kalender', label: 'Immo-Kalender' },
  ] },
];

/** Bereiche ohne eigenen Eintrag: sie gehören zum Eintrag, über den man sie umschaltet. Die Adresse /karte3d bleibt gültig. */
export const UNTERANSICHT: Partial<Record<Tab, Tab>> = { karte3d: 'karte' };
/** Der Eintrag, der für einen Bereich leuchtet. */
export const eintragVon = (t: Tab): Tab => UNTERANSICHT[t] ?? t;

export const ALLE_ZIELE: Ziel[] = HAUPTREITER.flatMap(h => h.eintraege);

/** Zu welchem Hauptreiter ein Bereich gehört. */
export function hauptVon(t: Tab): Hauptreiter {
  const e = eintragVon(t);
  return HAUPTREITER.find(h => h.eintraege.some(x => x.id === e)) ?? HAUPTREITER[0];
}

/** Wohin ein Tipp auf den Hauptreiter führt: dorthin, wo man zuletzt in ihm war, sonst zum ersten Bereich. */
export function zielVon(h: Hauptreiter, zuletzt?: Partial<Record<HauptId, Tab>>): Tab {
  const z = zuletzt?.[h.id];
  return z && h.eintraege.some(e => e.id === z) ? z : h.eintraege[0].id;
}

/** Was das Blatt «Mehr» zeigt: nur seine eigenen Bereiche, nichts, was unten schon steht. */
export const MEHR_ZIELE: Ziel[] = HAUPTREITER.find(h => h.id === 'mehr')!.eintraege;
