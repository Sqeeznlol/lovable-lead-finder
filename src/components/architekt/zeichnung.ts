import { useEffect, useRef, useState } from 'react';

/** Breite einer Zeichnung auf dem Schirm, Bildpunkte: Schrift und Striche sind damit auf jedem Gerät gleich gross. */
export function useBreite(vorab = 340) {
  const ref = useRef<HTMLDivElement>(null);
  const [b, setB] = useState(vorab);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const messen = () => { const w = Math.round(el.getBoundingClientRect().width); if (w > 40) setB(w); };
    messen();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(messen);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, b] as const;
}
export const r2 = (n: number) => Math.round(n * 100) / 100;
export const de = (n: number, s = 1) => n.toLocaleString('de-CH', { minimumFractionDigits: s, maximumFractionDigits: s });
/** Höhenkote wie im Werkplan. */
export const kote = (z: number) => `${Math.abs(z) < 0.005 ? '±' : z > 0 ? '+' : '−'}${Math.abs(z).toFixed(2)}`;
/** Ein heller Saum in der Farbe der Tafel um Schrift, die auf Linien liegt. */
export const SAUM = { paintOrder: 'stroke' as const, stroke: 'hsl(var(--card))', strokeWidth: 3, strokeLinejoin: 'round' as const };
