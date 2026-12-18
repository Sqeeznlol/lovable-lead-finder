import { useCallback, useEffect, useRef } from 'react';
import { useSchliessen, useUrlSetzen, useUrlWert } from '@/hooks/use-url-wert';

/**
 * Die Studie in der Adresse: `?studie=` (EGRID oder Punkt) öffnet sie,
 * `?dazu=` nennt die dazugenommenen Nachbarn.
 *
 * Geschlossen wird wie «Zurück» (ein Schritt im Verlauf), solange niemand
 * Nachbarn gewählt hat. Jedes Kreuz bei einem Nachbarn ist aber selbst ein
 * Schritt: ein Schritt zurück nähme dann nur das letzte Kreuz weg, und die
 * Studie bliebe offen. Wer Nachbarn gewählt hat (auch gewählt und wieder
 * abgewählt), verlässt sie darum mit einem Schritt vorwärts, ohne beide
 * Werte.
 *
 * Diese Datei gehört zum Rahmen der Seite und zu CALC und zieht die Rechnung
 * nicht nach: die Studie selbst kommt erst mit ihrem Aufruf.
 */
export function useStudieInAdresse(): { studie: string | null; schliessen: () => void } {
  const [studie] = useUrlWert('studie');
  const [dazu] = useUrlWert('dazu');
  const zurueck = useSchliessen('studie');
  const setzen = useUrlSetzen();
  const bewegt = useRef(false), vorher = useRef(dazu);
  useEffect(() => {
    if (!studie) bewegt.current = false;
    else if (dazu !== vorher.current) bewegt.current = true;
    vorher.current = dazu;
  }, [studie, dazu]);
  const schliessen = useCallback(() => {
    if (dazu || bewegt.current) setzen({ studie: null, dazu: null }); else zurueck();
  }, [dazu, setzen, zurueck]);
  return { studie, schliessen };
}

/**
 * Der Wert für `?studie=`: die EGRID, sonst der Punkt «E,N» im Landesnetz auf den Meter. Dasselbe wie `zielText` in
 * lib/architekt/studie-daten.ts, hier noch einmal: ein Knopf, der von dort importiert, lädt die ganze Flächenrechnung
 * mit (gemessen am Bau vom 18. Dezember 2026: 47 kB mehr für CALC). `architekt-studie.test.tsx` hält beide gleich.
 */
export function studieWert(z: { egrid?: string | null; punkt?: [number, number] | null }): string | null {
  if (z.egrid) return z.egrid;
  return z.punkt ? `${Math.round(z.punkt[0])},${Math.round(z.punkt[1])}` : null;
}
