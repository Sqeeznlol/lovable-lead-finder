/** Die Prüffälle des Smart-Architekten: Lage und Zone, am 18. und 19. Dezember 2026 beim Kanton geholt und gekürzt (lageKuerzen). */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { regelnAusZh } from '@/lib/machbarkeit-daten';
import { baurecht } from '@/lib/architekt/baurecht';
import type { Lage } from '@/lib/architekt/typen';
import { ERGAENZUNGSPLAN_PFEILE } from '@/lib/architekt/zuerich-q';

export const FAELLE = {
  dietliker50: 'kloten-dietlikerstrasse-50', dietliker52: 'kloten-dietlikerstrasse-52', neubrunnen: 'kloten-neubrunnenstrasse-15',
  buelach: 'buelach-alte-winterthurerstrasse-5', maur: 'maur-kehlhofstrasse-22', lindengarten: 'kloten-lindengartenstrasse-6', maurHang: 'maur-taegernhuegel-7',
  winterthur: 'winterthur-strittackerstrasse-29',
} as const;

/** Prüffälle ausserhalb Zürichs: eigenes Format (Kanton, Zonen mit Anteil), eigene Tests (lachen.test.ts). */
export const FAELLE_AUSSER_ZH = { lachen: 'lachen-zuercherstrasse-16' } as const;

/**
 * Zonen ohne Ziffer in der Stadt Zürich (Quartiererhaltungszonen): zuerich-q.test.ts.
 *
 * Bis auf die Schöneggstrasse 18 sind es zufällig gezogene Parzellen. Sie heissen q01 bis q24, ihre Nachbarn N…, die Gebäude tragen
 * laufende statt amtliche Nummern, und die Lage ist je Fall als Ganzes verschoben: wer den Fall liest, soll nicht lesen, wessen
 * Grundstück es ist (26. Dezember 2026). Parzellen, die nur gemessen, aber nicht abgelegt sind, heissen in Texten Z….
 */
export const FAELLE_OHNE_ZIFFER = { schoenegg: 'zuerich-schoeneggstrasse-18', q03: 'zuerich-q03', q22: 'zuerich-q22',
  /** Am 24. Dezember 2026 geholt: Baulinien, die quer über die Parzelle, im Bogen oder an der Querstrasse laufen (stadt-recht.test.ts). */
  q14: 'zuerich-q14', q05: 'zuerich-q05', q10: 'zuerich-q10',
  /** Am 24. Dezember 2026 geholt: Strassenecke mit zwei Flügeln und ein schräger Umriss zwischen Brandmauern (zeile.test.ts). */
  q02: 'zuerich-q02', q04: 'zuerich-q04' } as const;

/** Am 24. Dezember 2026 geholt: ein Innenhof ohne Strasse und eine Strasse, die nur ihre Baulinie belegt (stadt-zustimmung.test.ts). */
export const FAELLE_STRASSE = { q15: 'zuerich-q15', q18: 'zuerich-q18' } as const;

/** Zufällig gezogene Parzellen der Gegenprüfung vom 25. Dezember 2026, an denen die Studie falsch rechnete (stadt-rechnung.test.ts). */
export const FAELLE_RECHNUNG = { q21: 'zuerich-q21', q20: 'zuerich-q20', q16: 'zuerich-q16', q11: 'zuerich-q11', q17: 'zuerich-q17', q13: 'zuerich-q13', q12: 'zuerich-q12' } as const;

/** Dieselbe Gegenprüfung: offene Dächer (Q23, Q06), Häuser an der Strassenecke ohne Grundriss (Q09) und eine Haustür im Zwickel (Q24); stadt-ecke.test.ts. */
export const FAELLE_ECKE = { q23: 'zuerich-q23', q06: 'zuerich-q06', q09: 'zuerich-q09', q24: 'zuerich-q24', q18: 'zuerich-q18' } as const;

/** Gegenprüfung vom 25. Dezember 2026, zweite Runde: Räume, in die man nicht kommt (Q19, Q07), ein Hofgebäude ohne Strasse (Q01) und eines, das zu hoch war (Q08); stadt-abnahme.test.ts. */
export const FAELLE_ABNAHME = { q19: 'zuerich-q19', q07: 'zuerich-q07', q01: 'zuerich-q01', q08: 'zuerich-q08', q21: 'zuerich-q21', q12: 'zuerich-q12', q13: 'zuerich-q13', q23: 'zuerich-q23', q24: 'zuerich-q24' } as const;

/** Prüffälle der Gegenprüfung einer Bauordnung, je Gemeinde einer, mit eigenem Test (uster.test.ts); nicht in den Läufen über alle Fälle. */
export const FAELLE_GEGENPRUEFT = { uster: 'uster-gschwaderstrasse-60', staefa: 'staefa-stationsstrasse-32', horgen: 'horgen-rainweg-3', staefaKernzone: 'staefa-bergstrasse-12' } as const;

// Wo ein Ergänzungsplan die Grenze eines verschobenen Falls bezeichnet (Art. 24o Abs. 4 BZO), trägt es der Fall selbst: die Tabelle kennt nur amtliche Nummern.
for (const n of ['zuerich-q03', 'zuerich-q05']) {
  const { ergaenzungsplan: e } = JSON.parse(readFileSync(join(__dirname, 'faelle', `${n}.json`), 'utf8')) as { ergaenzungsplan: { plan: string; grenzen: [string, string][] } };
  if (!ERGAENZUNGSPLAN_PFEILE.some(p => p.plan === e.plan)) ERGAENZUNGSPLAN_PFEILE.push({ ...e, docid: 0 });
}

const JE_NAME = { ...FAELLE_GEGENPRUEFT, ...FAELLE };
export function fall(name: keyof typeof JE_NAME) {
  const f = JSON.parse(readFileSync(join(__dirname, 'faelle', `${JE_NAME[name]}.json`), 'utf8')) as { adresse: string; zone: Record<string, unknown>; lage: Lage };
  const zone = regelnAusZh(f.zone);
  return { ...f, zone, recht: baurecht(zone, 'ZH', null, f.lage.festlegungen) };
}

/**
 * Ein Fall ohne die Regel zur Hauptwohnseite: am Tägernhügel 7 (Maur Art. 29, 10 m im Sektor Südost bis Südwest) hat seit dem 26. Dezember
 * kein Winkel mehr Platz, und seit dem 28. Dezember auch, weil er mehr als den halben Umfang abgrübe oder 0.09 m zu hoch stünde (Art. 36). Tests, die nur die Zeichnung eines Winkels am Hang prüfen, setzen ihn ohne diese beiden Regeln; eine Variante der Seite ist er nicht.
 */
export function ohneHauptseite(name: keyof typeof FAELLE) {
  const f = fall(name);
  return { ...f, recht: { ...f.recht, hauptseiteRegel: null, hang: f.recht.hang && { ...f.recht.hang, darf: { ...f.recht.hang.darf, umfang: null } } } };
}

/**
 * Ein Fall mit nachgestelltem, steilerem Gelände: die Abweichung jeder Höhe vom Mittel mal `faktor`. Nur für Tests
 * und Bilder, gekennzeichnet; der echte Hang in Maur (24 %) ergibt keinen ganzen Sockel (Jury 19. Dezember).
 */
export function steiler(name: keyof typeof FAELLE, faktor: number) {
  const f = fall(name);
  const m = f.lage.gelaende.reduce((s, g) => s + g.hoehe, 0) / f.lage.gelaende.length;
  return { ...f, adresse: `${f.adresse} (Gelände ×${faktor} nachgestellt)`, lage: { ...f.lage, gelaendeRaster: undefined, gelaende: f.lage.gelaende.map(g => ({ ...g, hoehe: m + (g.hoehe - m) * faktor })) } };
}
