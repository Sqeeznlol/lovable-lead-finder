import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ZeilenHaus } from '@/components/architekt/ZeilenHaus';
import { achseDurch } from '@/components/architekt/schnitt-daten';
import { parzellenMitte, umgebungAbfrage } from '@/components/architekt/umgebung-am-ort';
import type { ZeilenProjekt } from '@/lib/architekt/projekt/zeile';
import type { Baukoerper, Lage } from '@/lib/architekt/typen';

/**
 * Das gezeichnete Haus mit den Dächern der Nachbarn: Traufe und First kommen aus swissBUILDINGS3D (umgebung-holen.ts). Bis die
 * Messung da ist und wenn sie ausfällt, stehen die Nachbarn als Quader nach den Geschossen des Registers, und der Satz unter
 * den Bildern sagt es.
 */
export function ZeilenHausAmOrt({ lage, projekt, titel, haus }: { lage: Lage; projekt: ZeilenProjekt; titel: string; /** Der Baukörper dazu: an ihm steht, wo der Schnitt A–A liegt. */ haus: Baukoerper }) {
  const q = useQuery(umgebungAbfrage(parzellenMitte(lage)));
  const achse = useMemo(() => achseDurch(haus), [haus]);
  return <ZeilenHaus projekt={projekt} titel={titel} achse={achse} gemessen={q.data?.gebaeude ?? null} />;
}
