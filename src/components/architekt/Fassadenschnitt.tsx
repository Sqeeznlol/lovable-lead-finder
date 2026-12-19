import { useId } from 'react';
import { fassadenschnitt } from '@/lib/architekt/projekt/fassadenschnitt';
import { AUFBAU_QUELLE, SCHRAFFUR, type Baustoff, type Wandaufbau } from '@/lib/architekt/projekt/wand';

/**
 * Fassadenschnitt 1:20 (fassadenschnitt.ts): Untergeschoss gegen Erdreich, Decke, Aussenwand, Flachdach mit Dachrand,
 * jede Schicht mit der Schraffur ihres Baustoffs, Legende und die vier Aufbauten mit Dicken.
 */
const de = (n: number, s = 0) => n.toLocaleString('de-CH', { minimumFractionDigits: s, maximumFractionDigits: s });
const r3 = (n: number) => Math.round(n * 1000) / 1000;

function Muster({ id, stoff }: { id: string; stoff: Baustoff }) {
  const m = SCHRAFFUR[stoff].muster, st = 'hsl(var(--foreground) / 0.6)';
  if (m === 'kreuz') return <pattern id={id} patternUnits="userSpaceOnUse" width="0.04" height="0.04"><path d="M0,0L0.04,0.04M0.04,0L0,0.04" stroke={st} strokeWidth="0.004" /></pattern>;
  if (m === 'diagonale') return <pattern id={id} patternUnits="userSpaceOnUse" width="0.03" height="0.03" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="0.03" stroke={st} strokeWidth="0.004" /></pattern>;
  if (m === 'welle') return <pattern id={id} patternUnits="userSpaceOnUse" width="0.06" height="0.04"><path d="M0,0.02 Q0.015,-0.005 0.03,0.02 T0.06,0.02" fill="none" stroke={st} strokeWidth="0.004" /></pattern>;
  if (m === 'punkte') return <pattern id={id} patternUnits="userSpaceOnUse" width="0.03" height="0.03"><circle cx="0.015" cy="0.015" r="0.004" fill={st} /></pattern>;
  if (m === 'erde') return <pattern id={id} patternUnits="userSpaceOnUse" width="0.08" height="0.08" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="0.08" stroke="hsl(var(--foreground) / 0.35)" strokeWidth="0.006" /></pattern>;
  if (m === 'voll') return <pattern id={id} patternUnits="userSpaceOnUse" width="1" height="1"><rect width="1" height="1" fill="hsl(var(--foreground) / 0.35)" /></pattern>;
  return <pattern id={id} patternUnits="userSpaceOnUse" width="1" height="1"><rect width="1" height="1" fill="hsl(var(--card))" /></pattern>;
}

export function Fassadenschnitt({ w, geschosshoehe }: { w: Wandaufbau; geschosshoehe: number }) {
  const id = useId().replace(/:/g, '');
  const f = fassadenschnitt(w, geschosshoehe);
  const [x0, z0, x1, z1] = f.rahmen;
  const rand = 0.15;
  const Y = (z: number) => -z;
  return (
    <div className="grid min-w-0 gap-4 md:grid-cols-[minmax(0,18rem)_minmax(0,1fr)]">
      <figure className="min-w-0 space-y-1">
        <svg viewBox={`${r3(x0 - rand)} ${r3(Y(z1) - rand)} ${r3(x1 - x0 + 2 * rand + 0.6)} ${r3(z1 - z0 + 2 * rand)}`} className="block h-auto w-full max-w-[18rem]" role="img" aria-label={`Fassadenschnitt 1:20, ${w.name}`}>
          <defs>{f.legende.map(l => <Muster key={l.stoff} id={`${id}-${l.stoff}`} stoff={l.stoff} />)}</defs>
          {f.schichten.map((s, i) => <rect key={i} data-schicht={s.teil} x={r3(s.x0)} y={r3(Y(s.z1))} width={r3(s.x1 - s.x0)} height={r3(s.z1 - s.z0)} fill={`url(#${id}-${s.stoff})`} stroke="hsl(var(--foreground))" strokeWidth="0.006" />)}
          <line x1={r3(x0)} x2={r3(x1 + 0.5)} y1={Y(f.gelaende)} y2={Y(f.gelaende)} stroke="hsl(var(--foreground))" strokeWidth="0.015" />
          <text x={r3(x1 + 0.05)} y={Y(0) - 0.03} fontSize="0.08" fill="hsl(var(--foreground))">±0.00 FB EG</text>
          <text x={r3(x1 + 0.05)} y={Y(f.gelaende) - 0.03} fontSize="0.08" fill="hsl(var(--foreground))">Terrain</text>
          <g transform={`translate(${r3(x0)},${r3(Y(z0) + 0.05)})`}><rect width="0.5" height="0.02" fill="hsl(var(--foreground))" /><text x="0.55" y="0.03" fontSize="0.07" fill="hsl(var(--muted-foreground))">50 cm</text></g>
        </svg>
        <figcaption className="text-xs font-semibold uppercase tracking-wide">Fassadenschnitt 1:20</figcaption>
      </figure>
      <div className="min-w-0 space-y-3 text-sm">
        <ul className="grid grid-cols-2 gap-x-3 gap-y-1" aria-label="Legende Baustoffe">
          {f.legende.map(l => (
            <li key={l.stoff} className="flex items-center gap-2">
              <svg viewBox="0 0 0.2 0.12" className="h-3 w-5 shrink-0" aria-hidden><defs><Muster id={`${id}-l-${l.stoff}`} stoff={l.stoff} /></defs><rect width="0.2" height="0.12" fill={`url(#${id}-l-${l.stoff})`} stroke="hsl(var(--foreground))" strokeWidth="0.008" /></svg>
              <span className="min-w-0">{l.name}</span>
            </li>
          ))}
        </ul>
        {f.aufbauten.map(a => (
          <div key={a.titel} className="min-w-0">
            <p className="font-medium">{a.titel} <span className="font-normal text-muted-foreground tabular-nums">{de(a.schichten.reduce((s, x) => s + x.dicke, 0) * 100, 1)} cm</span></p>
            <p className="text-xs text-muted-foreground tabular-nums">{a.schichten.map(x => `${x.name} ${de(x.dicke * 100, x.dicke * 100 % 1 ? 1 : 0)}`).join(' · ')}</p>
          </div>
        ))}
        <p className="text-xs text-muted-foreground">{AUFBAU_QUELLE.text}.</p>
      </div>
    </div>
  );
}
