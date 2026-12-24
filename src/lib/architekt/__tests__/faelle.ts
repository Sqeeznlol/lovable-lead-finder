/** Die Prüffälle des Smart-Architekten: Lage und Zone, am 18. und 19. Dezember 2026 beim Kanton geholt und gekürzt (lageKuerzen). */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { regelnAusZh } from '@/lib/machbarkeit-daten';
import { baurecht } from '@/lib/architekt/baurecht';
import type { Lage } from '@/lib/architekt/typen';

export const FAELLE = {
  dietliker50: 'kloten-dietlikerstrasse-50', dietliker52: 'kloten-dietlikerstrasse-52', neubrunnen: 'kloten-neubrunnenstrasse-15',
  buelach: 'buelach-alte-winterthurerstrasse-5', maur: 'maur-kehlhofstrasse-22', lindengarten: 'kloten-lindengartenstrasse-6', maurHang: 'maur-taegernhuegel-7',
  winterthur: 'winterthur-strittackerstrasse-29',
} as const;

/** Prüffälle ausserhalb Zürichs: eigenes Format (Kanton, Zonen mit Anteil), eigene Tests (lachen.test.ts). */
export const FAELLE_AUSSER_ZH = { lachen: 'lachen-zuercherstrasse-16' } as const;

/** Zonen ohne Ziffer in der Stadt Zürich (Quartiererhaltungszone QIII/5a), am 19. Dezember 2026 geholt: zuerich-q.test.ts. */
export const FAELLE_OHNE_ZIFFER = { schoenegg: 'zuerich-schoeneggstrasse-18', iq5373: 'zuerich-industrie-iq5373' } as const;

/** Prüffälle der Gegenprüfung einer Bauordnung, je Gemeinde einer, mit eigenem Test (uster.test.ts); nicht in den Läufen über alle Fälle. */
export const FAELLE_GEGENPRUEFT = { uster: 'uster-gschwaderstrasse-60', staefa: 'staefa-stationsstrasse-32', horgen: 'horgen-rainweg-3', staefaKernzone: 'staefa-bergstrasse-12' } as const;

export function fall(name: keyof typeof FAELLE) {
  const f = JSON.parse(readFileSync(join(__dirname, 'faelle', `${FAELLE[name]}.json`), 'utf8')) as { adresse: string; zone: Record<string, unknown>; lage: Lage };
  const zone = regelnAusZh(f.zone);
  return { ...f, zone, recht: baurecht(zone, 'ZH') };
}

/**
 * Ein Fall mit nachgestelltem, steilerem Gelände: die Abweichung jeder Höhe vom Mittel mal `faktor`. Nur für Tests
 * und Bilder, gekennzeichnet; der echte Hang in Maur (24 %) ergibt keinen ganzen Sockel (Jury 19. Dezember).
 */
export function steiler(name: keyof typeof FAELLE, faktor: number) {
  const f = fall(name);
  const m = f.lage.gelaende.reduce((s, g) => s + g.hoehe, 0) / f.lage.gelaende.length;
  return { ...f, adresse: `${f.adresse} (Gelände ×${faktor} nachgestellt)`, lage: { ...f.lage, gelaende: f.lage.gelaende.map(g => ({ ...g, hoehe: m + (g.hoehe - m) * faktor })) } };
}
