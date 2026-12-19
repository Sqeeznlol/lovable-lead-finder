/**
 * Bauzeitenplan als Balken: Vorlauf, Planung und Bewilligung, Bau mit seinen Gattungen.
 *
 * Werte aus `docs/architekt-wissen-ablauf.md` (Bauzeitenplan 1 bis 10): ein
 * Wohnhaus 52 Wochen vom Rohbau UG bis zur Inbetriebnahme, Rohbau UG rund
 * 4 Wochen, je Geschoss 1 bis 1.5 Wochen, Dach 5 Wochen, dann «Gebäude
 * dicht», Rohinstallation 14 Wochen, Umgebung zum Schluss, Inbetriebnahme
 * die letzten 2 Wochen; ab 40 bis 50 Wohnungen mindestens 24 Monate; Vorlauf
 * rund 12 Monate, Planung und Bewilligung rund 6. Dazwischen linear: das
 * ist eine Annahme, und der Plan nennt sie.
 */
export const BAUZEIT_QUELLE = 'Annahme nach Bauzeitenplan eines Wohnhauses (52 Wochen) und Holz-Hybrid mit 48 Wohnungen (28 Monate); dazwischen linear';

export interface Balken { name: string; von: number; dauer: number; art: 'vorlauf' | 'planung' | 'bau' | 'meilenstein' }
export interface Bauzeit { balken: Balken[]; bauWochen: number; gesamtWochen: number; sondernutzung: boolean }

/** Bauzeit in Wochen, vom Aushub bis zur Inbetriebnahme. */
export function bauWochen(wohnungen: number): number {
  if (wohnungen <= 10) return 52;
  if (wohnungen >= 48) return Math.round(28 * 4.33);
  // Zwischen 10 und 48 Wohnungen linear von 52 Wochen zu 28 Monaten.
  return Math.round(52 + ((wohnungen - 10) / 38) * (28 * 4.33 - 52));
}

export function bauzeit(a: { wohnungen: number; geschosse: number; untergeschoss: boolean; sondernutzung: boolean }): Bauzeit {
  const balken: Balken[] = [];
  let t = 0;
  const dazu = (name: string, dauer: number, art: Balken['art']) => { balken.push({ name, von: t, dauer, art }); t += dauer; };
  dazu('Vorlauf bis Entscheid', 52, 'vorlauf');
  if (a.sondernutzung) dazu('Gestaltungsplan oder Arealüberbauung', 78, 'planung');
  dazu('Bauprojekt, Baugesuch, Bewilligung', 26, 'planung');
  const bau = bauWochen(a.wohnungen);
  const start = t;
  // Die Gattungen in der Reihenfolge des Plans; die Dauer wächst mit der ganzen Bauzeit.
  const s = bau / 52;
  const ug = a.untergeschoss ? Math.round(4 * s) : 0;
  const roh = Math.max(3, Math.round(a.geschosse * 1.25 * s));
  if (ug) dazu('Aushub und Rohbau Untergeschoss', ug, 'bau');
  dazu('Rohbau Erd- bis Dachgeschoss', roh, 'bau');
  dazu('Dach und Fenster', Math.round(5 * s), 'bau');
  balken.push({ name: 'Gebäude dicht', von: t, dauer: 0, art: 'meilenstein' });
  dazu('Rohinstallation Sanitär, Elektro, Heizung', Math.round(14 * s), 'bau');
  const schluss = Math.round(6 * s) + 2;
  const ausbau = Math.max(4, start + bau - t - schluss);
  dazu('Putz, Estrich mit Trocknung, Ausbau', ausbau, 'bau');
  dazu('Küchen, Umgebung, Zufahrt', schluss - 2, 'bau');
  dazu('Inbetriebnahme', 2, 'bau');
  balken.push({ name: 'Bezug', von: t, dauer: 0, art: 'meilenstein' });
  return { balken, bauWochen: t - start, gesamtWochen: t, sondernutzung: a.sondernutzung };
}
