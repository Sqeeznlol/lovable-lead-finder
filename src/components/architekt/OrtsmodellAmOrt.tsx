import { useQuery } from '@tanstack/react-query';
import { FugenTreppe } from '@/components/architekt/FugenTreppe';
import { Ortsmodell } from '@/components/architekt/Ortsmodell';
import { ortsmodellBestand } from '@/lib/architekt/ortsmodell';
import { useGelaende } from '@/components/architekt/gelaende-am-ort';
import { fehlerGrund, parzellenMitte, umgebungAbfrage } from '@/components/architekt/umgebung-am-ort';
import type { BestandAnbau } from '@/lib/architekt/bestand-anbau';
import type { Kernzone } from '@/lib/architekt/schutz';
import type { Lage } from '@/lib/architekt/typen';

/** Satz unter dem Modell, solange die Messung fehlt (Prüfung in `ortsmodell-am-ort.test.tsx`). */
export function messSatz(zustand: 'laedt' | 'fehler' | 'leer', grund?: string): string {
  if (zustand === 'laedt') return 'Höhen und Dächer der Nachbarn werden bei swissBUILDINGS3D geholt; bis dahin stehen sie nur als Fussabdruck da.';
  if (zustand === 'leer') return 'swissBUILDINGS3D führt hier keine Gebäude: Nachbarn nur als Fussabdruck.';
  return `swissBUILDINGS3D antwortet nicht${grund ? ` (${grund})` : ''}: Nachbarn nur als Fussabdruck, ohne Höhe und Dach.`;
}

/** Satz, solange das Gelände fehlt: dann steht alles auf einer Ebene (`ortsmodell-am-ort.test.tsx`). */
export function gelaendeSatzOhne(zustand: 'laedt' | 'fehler'): string {
  return zustand === 'laedt' ? 'Das Gelände wird bei swissALTI3D geholt; bis dahin steht alles auf einer Ebene.'
    : 'Der Höhendienst des Bundes antwortet nicht: das Gelände ist eben gezeichnet, der Hang fehlt.';
}

/**
 * Das Ortsmodell mit den gemessenen Nachbarn (swissBUILDINGS3D im Browser, umgebung-holen.ts). Bis die Messung da
 * ist und wenn sie ausfällt, zeichnet es die Nachbarn als Fussabdruck und sagt das in einem Satz.
 */
export function OrtsmodellAmOrt({ lage, kern, anbau, neigung, hoeheAnbau, annahmen }: { lage: Lage; kern: Kernzone; anbau: BestandAnbau; neigung: number; hoeheAnbau: number; annahmen: string[] }) {
  const ring = lage.parzelle.umriss[0][0];
  const mitte = parzellenMitte(lage);
  const q = useQuery(umgebungAbfrage(mitte));
  const g = useGelaende(lage);
  const gemessen = q.data?.gebaeude ?? null;
  const { gelaende } = g;
  const modell = ortsmodellBestand({ lage, kern, anbau, neigung, hoeheAnbau, gemessen, gelaende });
  const satz = q.isPending ? messSatz('laedt') : q.isError ? messSatz('fehler', fehlerGrund(q.error))
    : !gemessen?.length ? messSatz('leer') : `Gemessen: ${q.data!.stand} (3d.geo.admin.ch), ${q.data!.kacheln} Kacheln.`;
  const gSatz = g.laedt ? gelaendeSatzOhne('laedt') : g.fehler ? gelaendeSatzOhne('fehler') : null;
  return <Ortsmodell koerper={modell.koerper} fussabdruecke={modell.fussabdruecke} parzelle={ring} gelaende={gelaende} annahmen={[...modell.annahmen, satz, ...(gSatz ? [gSatz] : []), ...annahmen]}><FugenTreppe b={anbau} /></Ortsmodell>;
}
