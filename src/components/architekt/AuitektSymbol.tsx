/**
 * Das Symbol des Auitekts (18. Dezember, Julian: «Stift und Blueprint»): ein Planblatt mit Raster, daneben ein Stift.
 * Eigene Zeichnung im Stil der übrigen Symbole (Linie 2, runde Enden), damit es in die Leiste passt.
 */
export function AuitektSymbol({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <rect x="2.5" y="3" width="13" height="18" rx="1.5" />
      <path d="M2.5 9h13M2.5 15h13M7 3v18M11 3v18" strokeWidth={1} opacity={0.55} />
      <path d="M19.5 4.5l2 2L13 15l-2.8.8.8-2.8z" />
      <path d="M18 6l2 2" />
    </svg>
  );
}
