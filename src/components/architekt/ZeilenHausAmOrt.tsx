import { useQuery } from '@tanstack/react-query';
import { ZeilenHaus } from '@/components/architekt/ZeilenHaus';
import { parzellenMitte, umgebungAbfrage } from '@/components/architekt/umgebung-am-ort';
import type { ZeilenProjekt } from '@/lib/architekt/projekt/zeile';
import type { Lage } from '@/lib/architekt/typen';

/**
 * Das gezeichnete Haus mit den Dächern der Nachbarn: Traufe und First kommen aus swissBUILDINGS3D (umgebung-holen.ts). Bis die
 * Messung da ist und wenn sie ausfällt, stehen die Nachbarn als Quader nach den Geschossen des Registers, und der Satz unter
 * den Bildern sagt es.
 */
export function ZeilenHausAmOrt({ lage, projekt, titel }: { lage: Lage; projekt: ZeilenProjekt; titel: string }) {
  const q = useQuery(umgebungAbfrage(parzellenMitte(lage)));
  return <ZeilenHaus projekt={projekt} titel={titel} gemessen={q.data?.gebaeude ?? null} />;
}
