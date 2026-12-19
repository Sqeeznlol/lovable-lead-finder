import { useId } from 'react';
import type { SchnittB } from '@/lib/architekt/projekt/schnitt-b';

/**
 * Schnitt B–B durch das Treppenhaus (schnitt-b.ts), 1:200 wie der Grundriss:
 * Decken und Aussenwände geschnitten schwarz, Lauf 1 geschnitten gefüllt,
 * Lauf 2 dahinter in Ansicht, Erdreich unter dem EG mit 45°-Schraffur über
 * die ganze Breite, Koten je Boden relativ und einmal in m ü. M., lichte Höhe.
 * Kein Nordpfeil (nur Grundriss und Situation tragen einen).
 */
const de = (n: number, s = 2) => n.toLocaleString('de-CH', { minimumFractionDigits: s, maximumFractionDigits: s });
const r3 = (n: number) => Math.round(n * 1000) / 1000;
const rel = (z: number) => (Math.abs(z) < 0.005 ? '±0.00' : `${z > 0 ? '+' : '−'}${de(Math.abs(z))}`);

export function SchnittTreppe({ s, titel }: { s: SchnittB; titel: string }) {
  const id = useId().replace(/:/g, '');
  const unten = Math.min(...s.geschosse.map(g => g.von)) - 1.2, oben = Math.max(...s.geschosse.map(g => g.bis)) + 1.2;
  // Zugeschnitten auf Haus, Höhenkette links und Koten rechts (Jury 19. Dezember: «zwei Drittel der Bildbreite leer»).
  const kotenText = s.geschosse.map(g => `${rel(g.von)}${Math.abs(g.von) < 0.005 && s.kote != null ? ` = ${de(s.kote + s.eg)} m ü. M.` : ''}`);
  const lang = Math.max(...kotenText.map(t => t.length), ...s.geschosse.map(g => `${g.name} · RH ${de(g.bis - g.von - s.decke)}`.length * 0.82));
  const x0 = -3.2, x1 = s.tiefe + 0.6 + lang * 0.55 * 0.56 + 0.4;
  const top = s.geschosse[s.geschosse.length - 1].bis + s.decke;
  const Y = (z: number) => -z;
  const w = s.wand, d = s.decke;
  return (
    <figure className="min-w-0 space-y-1">
      <svg viewBox={`${r3(x0)} ${Y(oben)} ${r3(x1 - x0)} ${oben - unten}`} className="block h-auto w-full text-foreground" style={{ maxWidth: `calc(30rem * ${r3((x1 - x0) / (oben - unten))})` }} role="img" aria-label={titel}>
        <defs>
          <pattern id={`${id}-e`} patternUnits="userSpaceOnUse" width="0.5" height="0.5" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="0.5" stroke="hsl(var(--foreground) / 0.3)" strokeWidth="0.03" /></pattern>
        </defs>
        {/* Erdreich über die ganze Breite unter dem Gelände (0.30 m unter dem EG-Boden), ohne das Untergeschoss. */}
        <rect x={x0} y={Y(-0.3)} width={x1 - x0} height={-0.3 - unten} fill={`url(#${id}-e)`} />
        <line x1={x0} x2={x1} y1={Y(-0.3)} y2={Y(-0.3)} stroke="currentColor" strokeWidth="0.06" />
        {s.geschosse.map(g => (
          <g key={g.name} data-geschoss={g.name}>
            <rect x={r3(g.t0)} y={Y(g.bis)} width={r3(g.t1 - g.t0)} height={r3(g.bis - g.von)} fill="hsl(var(--card))" />
            {/* Decke darunter und Wände links und rechts, geschnitten. */}
            <rect x={r3(g.t0)} y={Y(g.von)} width={r3(g.t1 - g.t0)} height={d} fill="currentColor" />
            <rect x={r3(g.t0)} y={Y(g.bis)} width={w} height={r3(g.bis - g.von)} fill="currentColor" />
            <rect x={r3(g.t1 - w)} y={Y(g.bis)} width={w} height={r3(g.bis - g.von)} fill="currentColor" />
            {g.kern && s.kern[0] >= g.t0 && s.kern[0] <= g.t1 && <rect x={r3(s.kern[0])} y={Y(g.bis)} width={0.2} height={r3(g.bis - g.von)} fill="hsl(var(--foreground) / 0.55)" />}
            <text x={r3(s.tiefe + 0.6)} y={Y(g.von) - 0.15} fontSize="0.55" fill="currentColor">{kotenText[s.geschosse.indexOf(g)]}</text>
            <text x={r3(s.tiefe + 0.6)} y={Y(g.von) - 0.85} fontSize="0.45" fill="hsl(var(--muted-foreground))">{`${g.name} · RH ${de(g.bis - g.von - d)}`}</text>
          </g>
        ))}
        {/* Dachdecke über dem obersten Geschoss. */}
        {(() => { const g = s.geschosse[s.geschosse.length - 1]; return <rect x={r3(g.t0)} y={Y(g.bis + d)} width={r3(g.t1 - g.t0)} height={d} fill="currentColor" />; })()}
        <text x={r3(s.tiefe + 0.6)} y={Y(s.geschosse[s.geschosse.length - 1].bis + d) - 0.15} fontSize="0.55" fill="currentColor">{rel(s.geschosse[s.geschosse.length - 1].bis + d)}</text>
        {s.laeufe.map((l, i) => (
          <polyline key={i} data-lauf={l.geschnitten ? 'geschnitten' : 'ansicht'} points={l.punkte.map(p => `${r3(p[0])},${r3(Y(p[1]))}`).join(' ')} fill="none" stroke={l.geschnitten ? 'currentColor' : 'hsl(var(--foreground) / 0.45)'} strokeWidth={l.geschnitten ? 0.1 : 0.04} />
        ))}
        {/* Zwischenpodeste: geschnittene Platte, 0.20 m. */}
        {s.podeste.map((p, i) => <rect key={`p${i}`} data-teil="podest" x={r3(p.t0)} y={r3(Y(p.z))} width={r3(p.t1 - p.t0)} height={0.2} fill="currentColor" />)}
        {/* Höhenkette links: Geschosshöhen und Gesamthöhe bis OK Dachdecke. */}
        <g data-teil="hoehenkette" stroke="currentColor" strokeWidth="0.03">
          <line x1={-1.4} x2={-1.4} y1={Y(s.geschosse[0].von)} y2={Y(top)} />
          <line x1={-2.5} x2={-2.5} y1={Y(s.geschosse[0].von)} y2={Y(top)} />
          {[...s.geschosse.map(g => g.von), top].map(z => <line key={z} x1={-1.55} x2={-1.25} y1={r3(Y(z) + 0.15)} y2={r3(Y(z) - 0.15)} strokeWidth="0.06" />)}
          {[s.geschosse[0].von, top].map(z => <line key={`g${z}`} x1={-2.65} x2={-2.35} y1={r3(Y(z) + 0.15)} y2={r3(Y(z) - 0.15)} strokeWidth="0.06" />)}
          {s.geschosse.map((g, i) => { const b = i + 1 < s.geschosse.length ? s.geschosse[i + 1].von : top; const m = (g.von + b) / 2; return <text key={`h${i}`} transform={`translate(-1.55,${r3(Y(m))}) rotate(-90)`} textAnchor="middle" fontSize="0.42" fill="currentColor" stroke="none">{de(b - g.von)}</text>; })}
          <text transform={`translate(-2.65,${r3(Y((s.geschosse[0].von + top) / 2))}) rotate(-90)`} textAnchor="middle" fontSize="0.42" fill="currentColor" stroke="none">{de(top - s.geschosse[0].von)}</text>
        </g>
        <g transform={`translate(${x0 + 0.3},${Y(unten) - 0.5})`}>
          <rect width="5" height="0.12" fill="currentColor" />
          <text x="5.3" y="0.15" fontSize="0.5" fill="hsl(var(--muted-foreground))">5 m · 1:200 im Planset</text>
        </g>
      </svg>
      <figcaption className="text-xs font-semibold uppercase tracking-wide">{titel}</figcaption>
    </figure>
  );
}
