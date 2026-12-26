import { useQuery } from '@tanstack/react-query';
import { MESS_RADIUS, parzellenMitte } from '@/components/architekt/umgebung-am-ort';
import { rasterHolen, type GelaendeRaster } from '@/lib/architekt/gelaende-raster';
import type { Lage } from '@/lib/architekt/typen';

/**
 * Das Gelände um die Parzelle (swissALTI3D, eine Abfrage beim Höhendienst des Bundes): Studie und Ortsmodell fragen
 * dasselbe, gerechnet und gezeichnet wird mit einem Raster. Ohne `lage` wird nichts geholt.
 */
export function useGelaende(lage: Lage | null): { gelaende: GelaendeRaster | null; laedt: boolean; fehler: boolean } {
  const mitte = lage ? parzellenMitte(lage) : ([0, 0] as [number, number]);
  const g = useQuery({
    queryKey: ['gelaende-raster', Math.round(mitte[0]), Math.round(mitte[1]), MESS_RADIUS],
    queryFn: ({ signal }) => rasterHolen(mitte, MESS_RADIUS, signal),
    enabled: !!lage, staleTime: Infinity,
    retry: (n, e) => n < 1 && !(e instanceof Error && e.name === 'AbortError'),
  });
  return { gelaende: g.data ?? null, laedt: !!lage && g.isPending, fehler: g.isError };
}
