/**
 * Die gemessenen Nachbarn auf der Seite (24. Dezember, Julian: «alle Häuser sehen immer noch genau so aus, warum»):
 * bis dahin holte nur das Ortsmodell sie, das Projekt rechnete ohne sie und bekam immer das Flachdach mit Attika.
 * Eine Abfrage für Studie, Bericht und Ortsmodell (derselbe Schlüssel); daraus die Umgebung für `auftragRechnen`
 * (plan.ts), die dort die Hausform bestimmt.
 */
import { useCallback, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { MODELL_RADIUS } from '@/lib/architekt/ortsmodell';
import { enthaelt, type Punkt } from '@/lib/architekt/geometrie';
import { umgebungMessen, type Umgebung } from '@/lib/architekt/umgebung';
import type { UmgebungGeholt } from '@/lib/architekt/umgebung-holen';
import type { Lage } from '@/lib/architekt/typen';

/** Wie weit um die Parzellenmitte gemessen wird: das Modell zeigt Nachbarn bis 60 m, ein Haus reicht darüber hinaus. */
export const MESS_RADIUS = MODELL_RADIUS + 20;
/** So lange wartet die Studie höchstens auf die Dächer, Millisekunden: das Holen fragt drei Mal nacheinander, jede Abfrage mit 15 Sekunden. */
export const MESS_FRIST_MS = 15000;

export const parzellenMitte = (lage: Pick<Lage, 'parzelle'>): Punkt => {
  const ring = lage.parzelle.umriss[0][0];
  return [ring.reduce((s, p) => s + p[0], 0) / ring.length, ring.reduce((s, p) => s + p[1], 0) / ring.length];
};

/** Der Grund in Worten (die Fehler des Browsers sind englisch). */
export function fehlerGrund(e: unknown): string | undefined {
  if (e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError')) return 'keine Antwort in 15 Sekunden';
  const m = e instanceof Error ? /mit (\d{3})/.exec(e.message) : null;
  if (m) return `Fehler ${m[1]}`;
  if (e instanceof Error && /keine Kachel am Ort/.test(e.message)) return 'keine Kachel am Ort';
  return undefined;
}

async function mitFrist<T>(p: Promise<T>): Promise<T> {
  let uhr: ReturnType<typeof setTimeout> | undefined;
  const frist = new Promise<never>((_, nein) => { uhr = setTimeout(() => nein(Object.assign(new Error('Frist'), { name: 'TimeoutError' })), MESS_FRIST_MS); });
  try { return await Promise.race([p, frist]); } finally { clearTimeout(uhr); }
}

export const umgebungAbfrage = (mitte: Punkt) => ({
  queryKey: ['umgebung-3d', Math.round(mitte[0]), Math.round(mitte[1]), MESS_RADIUS],
  queryFn: () => mitFrist(import('@/lib/architekt/umgebung-holen').then(m => m.umgebungHolen(mitte, MESS_RADIUS))),
  staleTime: Infinity,
  // Ein zweiter Versuch nur nach einem Fehler, nicht nach der Frist: sonst stünde «werden geholt» eine halbe Minute da.
  retry: (n: number, e: unknown) => n < 1 && !(e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError')),
});

/** Die Nachbarn ohne die Häuser auf dem Grundstück selbst (auch auf dazugenommenen Parzellen): die werden ersetzt. */
export function umgebungAus(g: UmgebungGeholt, lage: Pick<Lage, 'parzelle' | 'nachbarn'>, dazu: string[] = []): Umgebung {
  const eigene = [lage.parzelle, ...lage.nachbarn.filter(n => dazu.includes(n.nummer))].map(p => p.umriss);
  return umgebungMessen({
    name: lage.parzelle.nummer, mitte: parzellenMitte(lage), radius: MESS_RADIUS, stand: g.stand, hang: null, strasse: null,
    gebaeude: g.gebaeude.filter(x => !eigene.some(u => enthaelt(u, x.mitte))),
  });
}

/** Was die Seite sagt, während gemessen wird. */
export const DAECHER_LAEDT = 'Misst die Dächer der Nachbarn …';

export interface UmgebungAmOrt {
  /** Null: noch nicht da oder ausgefallen. */
  umgebung: Umgebung | null;
  /** Alle gemessenen Gebäude, auch das Haus auf dem Grundstück (bestand-anbau.ts: Höhe seiner Böden). */
  gebaeude: UmgebungGeholt['gebaeude'] | null;
  laedt: boolean;
  /** Warum nichts gemessen ist, in einem Satz; null, wenn gemessen oder am Laden. */
  ausfall: string | null;
  /** Zeitpunkt der Messung, für den Schlüssel der Rechnung; 0 ohne Messung. */
  stand: number;
  nochmals: () => void;
}

export function useUmgebung(lage: Lage | null, dazu: string[] = []): UmgebungAmOrt {
  const q = useQuery({ ...umgebungAbfrage(lage ? parzellenMitte(lage) : [0, 0]), enabled: !!lage });
  const schluessel = dazu.join(',');
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `schluessel` steht für `dazu`
  const umgebung = useMemo(() => (q.data && lage ? umgebungAus(q.data, lage, dazu) : null), [q.data, lage, schluessel]);
  const { refetch } = q;
  const nochmals = useCallback(() => { void refetch(); }, [refetch]);
  const grund = q.isError ? fehlerGrund(q.error) : undefined;
  return { umgebung, gebaeude: q.data?.gebaeude ?? null, laedt: !!lage && q.isPending, ausfall: q.isError ? `swissBUILDINGS3D antwortet nicht${grund ? ` (${grund})` : ''}.` : null, stand: q.data ? q.dataUpdatedAt : 0, nochmals };
}
