import { useMemo } from 'react';
import { ProjektHinweis } from '@/components/ProjektHinweis';
import { useGesucheParzelle, useGesucheStrasse } from '@/components/BaugesucheParzelle';
import { gesuchZumProjekt, strassenVon } from '@/lib/projekt-gesuch';
import type { Projekt } from '@/lib/bauprojekt';

/**
 * Der Hinweis aufs Projekt mit seiner Ausschreibung (2. Dezember, Julian:
 * «ist Bau bewilligt, steht da; da muss auch der Link sein direkt in das
 * Bauamt mit der Ausschreibung»). Sucht das Gesuch an der Parzelle, bei den
 * Nachbarn und in den Strassen des Projekts: an der Dietlikerstrasse 51 in
 * Kloten hing es an Parzellen, die es nicht mehr gibt.
 */
export function ProjektAusschreibung({ projekt, parzelleId, egrid, kanton, gemeinde, wo }: {
  projekt: Projekt | null | undefined; parzelleId: string | null; egrid: string | null;
  kanton: string | null; gemeinde: string | null; wo?: string;
}) {
  const adressen = useMemo(() => (projekt?.bauten ?? []).map(b => b.adresse), [projekt]);
  const strassen = useMemo(() => strassenVon(adressen), [adressen]);
  const hier = useGesucheParzelle(parzelleId, egrid);
  // In der Strasse wird nur gesucht, wenn es ein Projekt gibt, dessen Ausschreibung fehlen könnte.
  const strasse = useGesucheStrasse(projekt ? gemeinde : null, strassen);
  const gesuch = useMemo(
    () => gesuchZumProjekt([...(hier.data ?? []), ...(strasse.data ?? [])], { parzelleId, egrid, adressen }),
    [hier.data, strasse.data, parzelleId, egrid, adressen],
  );
  // Solange gesucht wird oder die Suche gescheitert ist, weiss die Seite nicht, ob eine Ausschreibung geladen ist.
  const suche = hier.isLoading || strasse.isLoading ? 'laeuft' as const : hier.isError || strasse.isError ? 'gescheitert' as const : null;
  return <ProjektHinweis projekt={projekt} gesuch={gesuch} suche={suche} wo={wo} kanton={kanton} gemeinde={gemeinde} />;
}
