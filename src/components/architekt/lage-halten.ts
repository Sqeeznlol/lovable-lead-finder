import { useCallback, useLayoutEffect, useRef } from 'react';

/**
 * Hält fest, was man gerade liest, wenn die Seite um Inhalt darüber wächst (Zwischenstände der Studie, rechnen.ts): vor der Änderung merken, was im
 * oberen Drittel des Schirms steht, danach um denselben Betrag rollen. Safari hält die Lage nicht selbst; wo der Browser es könnte, ist es auf
 * der Seite ausgeschaltet (`overflow-anchor`), sonst rückte sie doppelt.
 */
export function useLageHalten(stand: unknown): () => void {
  const halt = useRef<{ el: Element; y: number } | null>(null);
  useLayoutEffect(() => {
    const h = halt.current;
    halt.current = null;
    if (!h?.el.isConnected) return;
    const um = h.el.getBoundingClientRect().top - h.y;
    if (Math.abs(um) > 1) window.scrollBy(0, um);
  }, [stand]);
  return useCallback(() => {
    // Ganz oben gibt es nichts zu halten: dort soll sichtbar sein, was dazukommt.
    const el = window.scrollY > 0 ? document.elementFromPoint?.(window.innerWidth / 2, window.innerHeight / 3) : null;
    halt.current = el ? { el, y: el.getBoundingClientRect().top } : null;
  }, []);
}
