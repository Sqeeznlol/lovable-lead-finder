import { useId } from 'react';
import { DACHRAND } from '@/lib/architekt/projekt/hoehe';
import { erdarbeiten, erdBeschriftung } from '@/lib/architekt/projekt/gelaende-neu';
import { SCHNITT_B_RAND, type SchnittB } from '@/lib/architekt/projekt/schnitt-b';

/**
 * Schnitt B–B durch das Treppenhaus (schnitt-b.ts), 1:200 wie der Grundriss:
 * Decken und Aussenwände geschnitten schwarz, Lauf 1 geschnitten gefüllt,
 * Lauf 2 dahinter in Ansicht, das neue Gelände ausgezogen mit Erdreich, das
 * gewachsene gestrichelt, Abgrabung und Aufschüttung mit Mass, Koten je Boden relativ und einmal in m ü. M., lichte Höhe.
 * Kein Nordpfeil (nur Grundriss und Situation tragen einen).
 */
const de = (n: number, s = 2) => n.toLocaleString('de-CH', { minimumFractionDigits: s, maximumFractionDigits: s });
const r3 = (n: number) => Math.round(n * 1000) / 1000;
const rel = (z: number) => (Math.abs(z) < 0.005 ? '±0.00' : `${z > 0 ? '+' : '−'}${de(Math.abs(z))}`);

/** Die Decke eines Geschosses ohne das Treppenauge. */
const deckeUm = (g: Pick<SchnittB['geschosse'][number], 't0' | 't1' | 'auge'>, t0 = g.t0, t1 = g.t1): [number, number][] => (g.auge ? ([[t0, g.auge[0]], [g.auge[1], t1]] as [number, number][]).filter(([a, b]) => b - a > 0.01) : [[t0, t1]]);

export function SchnittTreppe({ s, titel }: { s: SchnittB; titel: string }) {
  const id = useId().replace(/:/g, '');
  const R = SCHNITT_B_RAND, neu: [number, number][] = s.gelaende?.neu ?? [[-R, -0.3], [s.tiefe + R, -0.3]], gewachsen = s.gelaende?.gewachsen ?? neu;
  const zug = (p: [number, number][]) => p.map(([t, z]) => `${r3(t)},${r3(-z)}`).join('L');
  const erde = s.gelaende ? [erdarbeiten(neu, gewachsen, t => t <= 0, s.gelaende.wo), erdarbeiten(neu, gewachsen, t => t >= s.tiefe, s.gelaende.wo)].flatMap((x, i) => erdBeschriftung(x, [neu, gewachsen], { von: i ? s.tiefe + 0.15 : -R + 0.05, bis: i ? s.tiefe + R - 0.05 : -0.15, zeichen: 0.42 * 0.56, hoehe: 0.42 }).map(t => ({ ...t, s: i ? 1 : -1 }))) : [];
  const unten = Math.min(...s.geschosse.map(g => g.von), ...neu.map(q => q[1]), ...erde.map(t => t.z - t.zeilen.length * 0.5 + 0.4)) - 1.2, oben = (s.dach ? s.dach.first : Math.max(...s.geschosse.map(g => g.bis))) + 1.2;
  // Zugeschnitten auf Haus, Höhenkette links und Koten rechts (Jury 19. Dezember: «zwei Drittel der Bildbreite leer»).
  const kotenText = s.geschosse.map(g => `${rel(g.von)}${Math.abs(g.von) < 0.005 && s.kote != null ? ` = ${de(s.kote + s.eg)} m ü. M.` : ''}`);
  const lang = Math.max(...kotenText.map(t => t.length), ...s.geschosse.map(g => `${g.name} · ${g.dach && s.dach ? s.dach.hoehe : `RH ${de(g.bis - g.von - s.decke)}`}`.length * 0.82));
  // Die Höhenkette steht links neben dem Gelände, die Koten rechts davon.
  const x0 = -R - 3, xk = s.tiefe + R + 0.4, x1 = xk + lang * 0.55 * 0.56 + 0.4;
  const top = s.dach ? s.dach.first : s.geschosse[s.geschosse.length - 1].bis + DACHRAND;
  const rh = (g: SchnittB['geschosse'][number]) => (g.dach && s.dach ? s.dach.hoehe : `RH ${de(g.bis - g.von - s.decke)}`);
  const Y = (z: number) => -z;
  const d = s.decke;
  return (
    <figure className="min-w-0 space-y-1">
      <svg viewBox={`${r3(x0)} ${Y(oben)} ${r3(x1 - x0)} ${oben - unten}`} className="block h-auto w-full text-foreground" style={{ maxWidth: `calc(30rem * ${r3((x1 - x0) / (oben - unten))})` }} role="img" aria-label={titel}>
        <defs>
          <pattern id={`${id}-e`} patternUnits="userSpaceOnUse" width="0.5" height="0.5" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="0.5" stroke="hsl(var(--foreground) / 0.3)" strokeWidth="0.03" /></pattern>
        </defs>
        {/* Erdreich unter dem neuen Gelände; das Haus steht deckend darin. */}
        <path data-teil="erdreich" d={`M${zug(neu)}L${r3(s.tiefe + R)},${r3(Y(unten))}L${-R},${r3(Y(unten))}Z`} fill={`url(#${id}-e)`} />
        <path data-teil="gelaende" d={`M${zug(neu)}`} fill="none" stroke="currentColor" strokeWidth="0.08" />
        {s.geschosse.map(g => (
          <g key={g.name} data-geschoss={g.name}>{!g.dach && <>
            <rect x={r3(g.t0)} y={Y(g.bis)} width={r3(g.t1 - g.t0)} height={r3(g.bis - g.von)} fill="hsl(var(--card))" />
            {/* Decke darunter und Wände links und rechts, geschnitten. */}
            {deckeUm(g).map(([a, b]) => <rect key={a} data-teil="decke" x={r3(a)} y={Y(g.von)} width={r3(b - a)} height={d} fill="currentColor" />)}
            </>}
            {/* Jede geschnittene Wand bis unter die Decke oder die Schräge, mit Tür und Fenster (schnitt-b.ts). */}
            {g.waende.map((q, i) => <path key={i} data-teil="wand" data-tragend={q.tragend ? 'ja' : 'nein'} d={`M${r3(q.t0)},${r3(Y(q.z0))}L${r3(q.t1)},${r3(Y(q.z0))}L${r3(q.t1)},${r3(Y(q.zb))}L${r3(q.t0)},${r3(Y(q.za))}Z`} fill={q.tragend ? 'currentColor' : 'hsl(var(--foreground) / 0.55)'} />)}
            {g.glas.map((q, i) => <line key={`g${i}`} data-teil="glas" x1={r3(q.t)} x2={r3(q.t)} y1={r3(Y(q.z0))} y2={r3(Y(q.z1))} stroke="currentColor" strokeWidth="0.05" />)}
            <text x={r3(xk)} y={Y(g.von) - 0.15} fontSize="0.55" fill="currentColor">{kotenText[s.geschosse.indexOf(g)]}</text>
            <text x={r3(xk)} y={Y(g.von) - 0.85} fontSize="0.45" fill="hsl(var(--muted-foreground))">{`${g.name} · ${rh(g)}`}</text>
          </g>
        ))}
        {/* Vor einem zurückversetzten Attika: die Decke unter der Terrasse. */}
        {s.geschosse.slice(1).flatMap((g, i) => { const u = s.geschosse[i]; return g.dach ? [] : ([[u.t0, g.t0], [g.t1, u.t1]] as [number, number][]).filter(([a, b]) => b - a > 0.01).map(([a, b]) => <rect key={`${g.name}${a}`} data-teil="terrassendecke" x={r3(a)} y={r3(Y(u.bis))} width={r3(b - a)} height={d} fill="currentColor" />); })}
        {/* Schrägdach quer zum First: geschnittenes Band, darunter Kniestock und Abseitenwände. */}
        {s.dach && <g data-teil="dach">
          {deckeUm(s.geschosse.find(g => g.dach) ?? { t0: 0, t1: s.tiefe }, 0, s.tiefe).map(([a, b]) => <rect key={a} data-teil="decke" x={r3(a)} y={r3(Y(s.dach!.knie[0].z0))} width={r3(b - a)} height={d} fill="currentColor" />)}
          <path d={`M${s.dach.band.map(q => `${r3(q[0])},${r3(Y(q[1]))}`).join('L')}Z`} fill="currentColor" />
          {s.dach.knie.map(k => <rect key={k.t0} x={r3(k.t0)} y={r3(Y(k.z1))} width={r3(k.t1 - k.t0)} height={r3(k.z1 - k.z0)} fill="currentColor" />)}
          {s.dach.abseiten.map((a, i) => <rect key={a.t} data-teil="abseite" x={r3(i ? a.t : a.t - 0.12)} y={r3(Y(a.z1))} width={0.12} height={r3(a.z1 - a.z0)} fill="hsl(var(--foreground) / 0.55)" />)}
          <text x={r3(xk)} y={r3(Y(s.dach.first) + 0.2)} fontSize="0.45" fill="currentColor">{`First ${rel(s.dach.first)}`}</text>
        </g>}
        {/* Dachdecke im obersten Geschoss wie jede Decke, darüber der Dachrand: dieselbe Kote wie Schnitt A–A und Ansichten. */}
        {!s.dach && (() => { const g = s.geschosse[s.geschosse.length - 1]; return <g data-teil="dachplatte"><rect x={r3(g.t0)} y={Y(g.bis)} width={r3(g.t1 - g.t0)} height={d} fill="currentColor" />{[g.t0, g.t1 - 0.2].map(t => <rect key={t} x={r3(t)} y={Y(g.bis + DACHRAND)} width={0.2} height={DACHRAND} fill="currentColor" />)}</g>; })()}
        {!s.dach && <text x={r3(xk)} y={Y(s.geschosse[s.geschosse.length - 1].bis + DACHRAND) - 0.15} fontSize="0.55" fill="currentColor">{`Dachrand ${rel(s.geschosse[s.geschosse.length - 1].bis + DACHRAND)}`}</text>}
        {s.laeufe.map((l, i) => (
          <polyline key={i} data-lauf={l.geschnitten ? 'geschnitten' : 'ansicht'} points={l.punkte.map(p => `${r3(p[0])},${r3(Y(p[1]))}`).join(' ')} fill="none" stroke={l.geschnitten ? 'currentColor' : 'hsl(var(--foreground) / 0.45)'} strokeWidth={l.geschnitten ? 0.1 : 0.04} />
        ))}
        {/* Gewachsenes Gelände gestrichelt, auch unter dem Haus; das Mass, wo es vom neuen abweicht. */}
        {s.gelaende && <path data-teil="gewachsen" d={`M${zug(gewachsen)}`} fill="none" stroke="hsl(var(--foreground) / 0.75)" strokeWidth="0.04" strokeDasharray="0.25 0.18" />}
        {erde.map(({ q, zeilen, u, z, s: seite }) => (
          <g key={`${q.art}${seite}`} data-teil="erdarbeit" data-erde={q.art} stroke="currentColor" strokeWidth="0.04">
            <line x1={r3(q.u)} x2={r3(q.u)} y1={r3(Y(q.gewachsen))} y2={r3(Y(q.neu))} />
            {[q.gewachsen, q.neu].map(h => <line key={h} x1={r3(q.u - 0.12)} x2={r3(q.u + 0.12)} y1={r3(Y(h))} y2={r3(Y(h))} />)}
            {zeilen.map((t, i) => <text key={i} x={r3(u)} y={r3(Y(z) + i * 0.48)} fontSize="0.42" fill="currentColor" stroke="hsl(var(--card))" strokeWidth="0.12" style={{ paintOrder: 'stroke' }}>{t}</text>)}
          </g>
        ))}
        {/* Zwischenpodeste: geschnittene Platte, 0.20 m. */}
        {s.podeste.map((p, i) => <rect key={`p${i}`} data-teil="podest" x={r3(p.t0)} y={r3(Y(p.z))} width={r3(p.t1 - p.t0)} height={0.2} fill="currentColor" />)}
        {/* Höhenkette links: Geschosshöhen und Gesamthöhe bis OK Dachdecke. */}
        <g data-teil="hoehenkette" stroke="currentColor" strokeWidth="0.03">
          <line x1={-R - 0.8} x2={-R - 0.8} y1={Y(s.geschosse[0].von)} y2={Y(top)} />
          <line x1={-R - 1.9} x2={-R - 1.9} y1={Y(s.geschosse[0].von)} y2={Y(top)} />
          {[...s.geschosse.map(g => g.von), top].map(z => <line key={z} x1={-R - 0.95} x2={-R - 0.65} y1={r3(Y(z) + 0.15)} y2={r3(Y(z) - 0.15)} strokeWidth="0.06" />)}
          {[s.geschosse[0].von, top].map(z => <line key={`g${z}`} x1={-R - 2.05} x2={-R - 1.75} y1={r3(Y(z) + 0.15)} y2={r3(Y(z) - 0.15)} strokeWidth="0.06" />)}
          {s.geschosse.map((g, i) => { const b = i + 1 < s.geschosse.length ? s.geschosse[i + 1].von : top; const m = (g.von + b) / 2; return <text key={`h${i}`} transform={`translate(${-R - 0.95},${r3(Y(m))}) rotate(-90)`} textAnchor="middle" fontSize="0.42" fill="currentColor" stroke="none">{de(b - g.von)}</text>; })}
          <text transform={`translate(${-R - 2.05},${r3(Y((s.geschosse[0].von + top) / 2))}) rotate(-90)`} textAnchor="middle" fontSize="0.42" fill="currentColor" stroke="none">{de(top - s.geschosse[0].von)}</text>
        </g>
        <g transform={`translate(${x0 + 0.3},${Y(unten) - 0.5})`}>
          <rect width="5" height="0.12" fill="currentColor" />
          <text x="5.3" y="0.15" fontSize="0.5" fill="hsl(var(--muted-foreground))">5 m</text>
        </g>
      </svg>
      <figcaption className="text-xs font-semibold uppercase tracking-wide">{titel}</figcaption>
    </figure>
  );
}
