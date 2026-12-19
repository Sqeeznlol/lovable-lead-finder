/** Die Prüffälle des Smart-Architekten: Lage und Zone, am 18. und 19. Dezember 2026 beim Kanton geholt und gekürzt (lageKuerzen). */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { regelnAusZh } from '@/lib/machbarkeit-daten';
import { baurecht } from '@/lib/architekt/baurecht';
import type { Lage } from '@/lib/architekt/typen';

export const FAELLE = {
  dietliker50: 'kloten-dietlikerstrasse-50', dietliker52: 'kloten-dietlikerstrasse-52', neubrunnen: 'kloten-neubrunnenstrasse-15',
  buelach: 'buelach-alte-winterthurerstrasse-5', maur: 'maur-kehlhofstrasse-22', lindengarten: 'kloten-lindengartenstrasse-6', maurHang: 'maur-taegernhuegel-7',
} as const;

export function fall(name: keyof typeof FAELLE) {
  const f = JSON.parse(readFileSync(join(__dirname, 'faelle', `${FAELLE[name]}.json`), 'utf8')) as { adresse: string; zone: Record<string, unknown>; lage: Lage };
  const zone = regelnAusZh(f.zone);
  return { ...f, zone, recht: baurecht(zone, 'ZH') };
}
