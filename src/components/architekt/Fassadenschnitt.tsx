import { useId } from 'react';
import { umbrechen } from '@/lib/architekt/projekt/gelaende-neu';
import { aufbauSatz, fassadenschnitt, kotenStapeln, type SchnittSchraeg } from '@/lib/architekt/projekt/fassadenschnitt';
import { SCHRAFFUR, type Baustoff, type Wandaufbau } from '@/lib/architekt/projekt/wand';

/**
 * Fassadenschnitt 1:20 durch eine Fensterachse (fassadenschnitt.ts): Bodenplatte und Sockel, Fenster mit Brüstung,
 * Sturz und Storenkasten, Bruch, oberstes Geschoss mit Flachdach und Dachrand; jede Schicht mit Schraffur und
 * Positionsnummer, Koten mit m ü. M., Legende und die Aufbauten mit Dicken.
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

/** Zeilenabstand der Koten, Meter der Zeichnung. */
const KOTE_ZEILE = 0.12;

export function Fassadenschnitt({ w, geschosshoehe, geschosse, kote, attika, schraeg, gelaende, keller, nurBild = false }: { /** Ohne Nummern, Positionen und Legende, wo daneben kein Platz ist (Verkaufsfassung: die Legende stand Buchstabe unter Buchstabe). */ nurBild?: boolean; /** Neues Gelände vor der Fassade und Keller darunter (`fassadenOptionen`). */ gelaende?: number | null; keller?: boolean; w: Wandaufbau; geschosshoehe: number; geschosse?: number; kote?: number | null; attika?: boolean; /** Schrägdach statt Flachdach (`schraegVon`). */ schraeg?: SchnittSchraeg }) {
  const id = useId().replace(/:/g, '');
  const f = fassadenschnitt(w, geschosshoehe, { geschosse, kote, attika, schraeg, gelaende, keller });
  const [x0, z0, x1, z1] = f.rahmen;
  const rand = 0.15;
  const Y = (z: number) => -z;
  // Positionsnummern in einer Spalte rechts, Hinweislinien zum Ziel; die Zahlen stehen mindestens 0.15 m auseinander.
  const spalte = x1 + 0.35, abstand = 0.15;
  const ziele = nurBild ? [] : [...f.positionen].sort((a, b) => b.z - a.z);
  const lage: number[] = [];
  ziele.forEach((p, i) => { lage[i] = i === 0 ? p.z : Math.min(p.z, lage[i - 1] - abstand); });
  // Unten nicht unter den Rahmen: von unten wieder hinaufschieben.
  for (let i = ziele.length - 1; i >= 0; i--) { const min = i === ziele.length - 1 ? z0 + 0.05 : lage[i + 1] + abstand; if (lage[i] < min) lage[i] = min; }
  // Koten: die Bezeichnung über der Linie, die Meereshöhe darunter.
  const roh = f.koten.map(k => { const [text, hoehe] = k.text.split(' = '), zeilen = umbrechen(text, 16); return { z: k.z, zeilen, hoehe, ueber: zeilen.length * KOTE_ZEILE + 0.02, unter: hoehe ? 0.14 : 0.01 }; });
  const kl = kotenStapeln(roh.map(k => k.z), roh.map(k => k.ueber), roh.map(k => k.unter), z0 - 0.05), koten = roh.map((k, i) => ({ ...k, lage: kl[i] }));
  const links = x0 - 1.15, oben = Math.max(z1, ...koten.map(k => k.lage + k.ueber));
  const vb = [r3(links - rand), r3(Y(oben) - rand), r3(spalte + 0.25 - links + 2 * rand), r3(oben - z0 + 2 * rand)];
  return (
    <div className={nurBild ? 'min-w-0' : 'grid min-w-0 gap-4 md:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]'}>
      <figure className="min-w-0 space-y-1">
        <svg viewBox={vb.join(' ')} className="block h-auto w-full max-w-[24rem]" role="img" aria-label={`Fassadenschnitt 1:20 durch eine Fensterachse, ${w.name}`}>
          <defs>{f.legende.map(l => <Muster key={l.stoff} id={`${id}-${l.stoff}`} stoff={l.stoff} />)}</defs>
          {f.schichten.map((s, i) => s.ecken
            ? <path key={i} data-schicht={s.teil} d={`M${s.ecken.map(([x, z]) => `${r3(x)},${r3(Y(z))}`).join('L')}Z`} fill={`url(#${id}-${s.stoff})`} stroke="hsl(var(--foreground))" strokeWidth="0.006" />
            : <rect key={i} data-schicht={s.teil} x={r3(s.x0)} y={r3(Y(s.z1))} width={r3(s.x1 - s.x0)} height={r3(s.z1 - s.z0)} fill={`url(#${id}-${s.stoff})`} stroke="hsl(var(--foreground))" strokeWidth="0.006" />)}
          {/* Bruch: die Geschosse dazwischen sind gleich. */}
          {f.bruch.map((zb, i) => <path key={`b${i}`} data-teil="bruch" d={`M${r3(x0)},${r3(Y(zb))}L${r3((x0 + x1) / 2 - 0.08)},${r3(Y(zb))}l0.05,-0.08l0.06,0.16l0.05,-0.08L${r3(x1)},${r3(Y(zb))}`} fill="none" stroke="hsl(var(--foreground))" strokeWidth="0.012" />)}
          <line x1={r3(Math.max(...f.schichten.filter(q => q.teil === 'wand').map(q => q.x1)))} x2={r3(x1)} y1={Y(f.gelaende)} y2={Y(f.gelaende)} stroke="hsl(var(--foreground))" strokeWidth="0.015" />
          {/* Koten links, mit Dreieck; wo zwei nah beieinander liegen, weicht die Schrift aus, die Linie führt zu ihrer Höhe. */}
          {koten.map((k, i) => (
            <g key={`k${i}`} data-teil="kote" data-z={r3(k.z)} data-lage={r3(k.lage)} data-ueber={r3(k.ueber)} data-unter={r3(k.unter)}>
              <path d={`M${r3(x0 - 0.05)},${r3(Y(k.z))}l-0.05,-0.06h0.1Z`} fill="hsl(var(--foreground))" />
              <path d={`M${r3(x0 - 1.1)},${r3(Y(k.lage))}H${r3(x0 - 0.2)}L${r3(x0 - 0.1)},${r3(Y(k.z))}H${r3(x0)}`} fill="none" stroke="hsl(var(--foreground))" strokeWidth="0.006" />
              {k.zeilen.map((t, j) => <text key={j} x={r3(x0 - 1.1)} y={r3(Y(k.lage) - 0.03 - (k.zeilen.length - 1 - j) * KOTE_ZEILE)} fontSize="0.11" fill="hsl(var(--foreground))">{t}</text>)}
              {k.hoehe && <text x={r3(x0 - 1.1)} y={r3(Y(k.lage) + 0.105)} fontSize="0.11" fill="hsl(var(--muted-foreground))">{k.hoehe}</text>}
            </g>
          ))}
          {/* Positionen: Hinweislinie vom Ziel zur Nummer. */}
          {ziele.map((p, i) => (
            <g key={`p${p.nr}`} data-pos={p.nr}>
              <path d={`M${r3(p.x)},${r3(Y(p.z))}L${r3(spalte - 0.12)},${r3(Y(lage[i]))}H${r3(spalte - 0.06)}`} fill="none" stroke="hsl(var(--foreground) / 0.7)" strokeWidth="0.005" />
              <circle cx={r3(p.x)} cy={r3(Y(p.z))} r="0.012" fill="hsl(var(--foreground))" />
              <text x={r3(spalte)} y={r3(Y(lage[i]) + 0.035)} fontSize="0.1" fontWeight={600} fill="hsl(var(--foreground))">{p.nr}</text>
            </g>
          ))}
          <g transform={`translate(${r3(x0)},${r3(Y(z0) + 0.05)})`}><rect width="0.5" height="0.02" fill="hsl(var(--foreground))" /><text x="0.55" y="0.03" fontSize="0.1" fill="hsl(var(--muted-foreground))">50 cm</text></g>
        </svg>
        <figcaption className="text-xs font-semibold uppercase tracking-wide">Fassadenschnitt 1:20 durch eine Fensterachse</figcaption>
        {!nurBild && <ol className="space-y-0.5 text-xs tabular-nums" aria-label="Positionen">
          {f.positionen.map(p => <li key={p.nr} className="flex gap-2"><span className="w-5 shrink-0 text-right font-semibold">{p.nr}</span><span className="min-w-0">{p.name}{p.dicke != null ? <span className="text-muted-foreground"> {de(p.dicke * 100, p.dicke * 100 % 1 ? 1 : 0)} cm</span> : null}</span></li>)}
        </ol>}
      </figure>
      {!nurBild && <div className="min-w-0 space-y-3 text-sm">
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
        <p className="text-xs text-muted-foreground">{aufbauSatz(schraeg)}.</p>
      </div>}
    </div>
  );
}
