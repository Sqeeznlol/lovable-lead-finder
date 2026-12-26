import type { ReactNode } from 'react';
import type { BestandAnbau } from '@/lib/architekt/bestand-anbau';
import { TREPPE, type TreppenLauf } from '@/lib/architekt/fuge-treppe';

const ETIKETT = 'text-[11px] uppercase tracking-wide text-muted-foreground';
const r2 = (n: number) => Math.round(n * 100) / 100;
/** Schwarz geschnitten: Decken, Podeste und Läufe der Bahn im Schnitt; die andere Bahn steht dahinter in Ansicht. */
const SCHNITT = 'hsl(var(--foreground))', LINIE = 'hsl(var(--foreground) / 0.7)';

/** Umriss eines Laufs: oben die Stufen, unten die Platte. */
function laufPfad(l: TreppenLauf): string {
  const r = l.x1 >= l.x0 ? 1 : -1, ps: [number, number][] = [];
  for (let i = 0; i < l.steigungen; i++) {
    const x = l.x0 + r * i * TREPPE.auftritt;
    ps.push([x, l.von + i * l.steigung], [x, l.von + (i + 1) * l.steigung]);
  }
  ps.push([l.x1, l.bis - TREPPE.platte], [l.x0, l.von - TREPPE.platte]);
  return `M${ps.map(([x, z]) => `${r2(x)},${r2(-z)}`).join('L')}Z`;
}

/**
 * Schnitt und Grundriss des Treppenhauses in der Fuge (fuge-treppe.ts): links der Bestand mit seinen Böden, rechts der
 * Anbau mit den seinen. Der Prüfbericht vom 24. Dezember fragte zu Recht, wie die Böden zusammenkommen; ein Satz genügt nicht.
 */
export function FugenTreppe({ b }: { b: BestandAnbau }) {
  const t = b.treppe;
  if (!t) return null;
  const L = t.laenge, D = 0.25, haus = 2.6, x0 = -haus, x1 = L + haus;
  const oben = t.dach.hoch + 0.6, unten = -1.1;
  const an = (wo: 'bestand' | 'anbau') => t.podeste.filter(p => p.an === wo && p.geschoss != null);
  const kote = (z: number) => `${z < 0.005 ? '±' : '+'}${z.toFixed(2)}`;
  const text = (x: number, z: number, s: ReactNode, anker: 'start' | 'middle' | 'end' = 'middle', gross = 0.24) => <text x={r2(x)} y={r2(-z)} fontSize={gross} textAnchor={anker} fill={SCHNITT}>{s}</text>;
  const rect = (a: number, e: number, z0: number, z1: number, fill: string, k?: string) => <rect key={k} x={r2(a)} y={r2(-z1)} width={r2(e - a)} height={r2(z1 - z0)} fill={fill} />;
  // Grundriss auf der Höhe des ersten Bodens im Bestand über dem Eingang: beide Podeste und die Läufe dazwischen.
  const w = TREPPE.wand, B = t.breite, bahnY = (bahn: 0 | 1) => (bahn === 0 ? w : w + TREPPE.lauf + TREPPE.auge);
  const rauf = t.laeufe.slice(0, 2);
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2" data-teil="fugentreppe">
      <figure className="min-w-0 space-y-1.5">
        <figcaption className={ETIKETT}>Schnitt durch die Fuge</figcaption>
        <svg viewBox={`${x0} ${-oben} ${x1 - x0} ${oben - unten}`} role="img" aria-label="Schnitt durch die Fuge: Podeste am Bestand und am Anbau auf deren Böden" className="block h-auto w-full rounded-[3px] border bg-card">
          {rect(x0, x1, unten, -D, 'hsl(var(--foreground) / 0.1)')}
          {/* Bestand links, Anbau rechts: Aussenwand und Decken. */}
          {rect(-0.45, 0, -D, t.dach.hoch, SCHNITT)}
          {rect(L, L + 0.4, -D, b.anbau.traufe, SCHNITT)}
          {an('bestand').map(p => rect(x0, -0.45, p.z - D, p.z, SCHNITT, `b${p.z}`))}
          {an('anbau').map(p => rect(L + 0.4, x1, p.z - D, p.z, SCHNITT, `a${p.z}`))}
          {/* Türen: aus der Wand gespart. */}
          {an('bestand').map(p => rect(-0.45, 0, p.z, p.z + 2, 'hsl(var(--card))', `tb${p.z}`))}
          {an('anbau').map(p => rect(L, L + 0.4, p.z, p.z + 2, 'hsl(var(--card))', `ta${p.z}`))}
          {/* Podeste über beide Bahnen. Wo ein kurzer Lauf der hinteren Bahn erst später beginnt, reicht dort der Boden weiter:
              hell, weil er hinter der Schnittebene liegt (sonst stiesse der vordere Lauf scheinbar an die Decke). */}
          {t.podeste.map((p, i) => {
            const l = [t.laeufe[i] && { x: t.laeufe[i].x0, bahn: t.laeufe[i].bahn }, t.laeufe[i - 1] && { x: t.laeufe[i - 1].x1, bahn: t.laeufe[i - 1].bahn }].filter(x => !!x);
            const alt = p.an === 'bestand', bis = (bahn?: number) => l.filter(x => bahn == null || x.bahn === bahn).reduce((m, x) => (alt ? Math.max(m, x.x) : Math.min(m, x.x)), alt ? TREPPE.podest : L - TREPPE.podest);
            const teil = (x: number, fill: string) => (alt ? rect(0, x, p.z - TREPPE.platte, p.z, fill) : rect(x, L, p.z - TREPPE.platte, p.z, fill));
            // Am Boden des Eingangs liegt die Platte in beiden Bahnen.
            return <g key={i}>{teil(bis(), i === 0 ? SCHNITT : 'hsl(var(--foreground) / 0.3)')}{teil(bis(1), SCHNITT)}</g>;
          })}
          {t.laeufe.map((l, i) => <path key={i} data-teil="lauf" d={laufPfad(l)} fill={l.bahn === 1 ? 'hsl(var(--foreground) / 0.8)' : 'hsl(var(--muted))'} stroke={SCHNITT} strokeWidth="0.03" />)}
          {/* Dach: hoch am Bestand, niedriger über dem Podest am Anbau. */}
          {rect(0, t.dach.stufe, t.dach.hoch - TREPPE.dach, t.dach.hoch, SCHNITT)}
          {rect(t.dach.stufe - 0.2, t.dach.stufe, t.dach.tief - TREPPE.dach, t.dach.hoch, SCHNITT)}
          {rect(t.dach.stufe, L, t.dach.tief - TREPPE.dach, t.dach.tief, SCHNITT)}
          {an('bestand').map(p => <g key={p.z}>{text(-0.6, p.z + 0.1, kote(p.z), 'end')}</g>)}
          {an('anbau').map(p => <g key={p.z}>{text(L + 0.55, p.z + 0.1, kote(p.z), 'start')}</g>)}
          {text(-haus / 2 - 0.2, t.dach.hoch + 0.2, 'Bestand')}{text(L + haus / 2 + 0.2, b.anbau.traufe + 0.2, 'Anbau')}
          <path d={`M0,${r2(-unten - 0.45)}H${L}M0,${r2(-unten - 0.6)}v0.3M${L},${r2(-unten - 0.6)}v0.3`} stroke={SCHNITT} strokeWidth="0.03" fill="none" />
          {text(L / 2, unten + 0.55, L.toFixed(2))}
        </svg>
      </figure>
      <figure className="min-w-0 space-y-1.5">
        <figcaption className={ETIKETT}>Grundriss Treppenhaus, Eingang</figcaption>
        <svg viewBox={`${x0} -1.5 ${x1 - x0} ${B + 2.3}`} role="img" aria-label="Grundriss des Treppenhauses mit Haustür und den ersten zwei Läufen" className="block h-auto w-full rounded-[3px] border bg-card">
          <rect x={x0} y={-0.7} width={haus} height={B + 1.4} fill="hsl(var(--foreground) / 0.12)" /><rect x={L} y={-0.7} width={haus} height={B + 1.4} fill="hsl(var(--foreground) / 0.12)" />
          {/* Aussenwände mit den Wohnungstüren: eine in den Bestand, zwei in den Anbau. */}
          {[[-0.45, 0.45, [[w + 0.15, w + 1.05]]], [L, 0.4, (b.anbau.plan?.wohnungen.length ?? 0) > 1 ? [[w + 0.15, w + 1.05], [B - w - 1.05, B - w - 0.15]] : [[w + 0.15, w + 1.05]]]].map(([x, d, tueren]) => (
            <g key={x as number}>
              <rect x={x as number} y={-0.7} width={d as number} height={B + 1.4} fill={SCHNITT} />
              {(tueren as number[][]).map(([a, e]) => <rect key={a} data-teil="wohnungstuer" x={x as number} y={r2(a)} width={d as number} height={r2(e - a)} fill="hsl(var(--card))" />)}
            </g>))}
          {/* Längswände, in der oberen die Haustür in der Mitte des hohen Teils (wie in der Ansicht). */}
          {(() => { const m = t.dach.stufe / 2; return <><rect x={0} y={0} width={r2(m - 0.55)} height={w} fill={SCHNITT} /><rect x={r2(m + 0.55)} y={0} width={r2(L - m - 0.55)} height={w} fill={SCHNITT} /><path d={`M${r2(m - 0.55)},${w}v1.1A1.1,1.1 0 0 0 ${r2(m + 0.55)},${w}`} fill="none" stroke={LINIE} strokeWidth="0.03" /><text x={r2(m)} y={-0.25} fontSize="0.24" textAnchor="middle" fill={SCHNITT}>Haustür, ±0.00</text></>; })()}
          <rect x={0} y={r2(B - w)} width={L} height={w} fill={SCHNITT} />
          {rauf.map((l, i) => {
            const y = bahnY(l.bahn), a = Math.min(l.x0, l.x1), e = Math.max(l.x0, l.x1), my = y + TREPPE.lauf / 2, r = l.x1 > l.x0 ? 1 : -1;
            return (
              <g key={i} data-teil="lauf-grundriss" fill="none" stroke={LINIE} strokeWidth="0.03">
                {Array.from({ length: l.steigungen }, (_, k) => <path key={k} d={`M${r2(a + k * TREPPE.auftritt)},${y}v${TREPPE.lauf}`} />)}
                <path d={`M${r2(r > 0 ? a - 0.3 : e + 0.3)},${r2(my)}H${r2(r > 0 ? e + 0.2 : a - 0.2)}m${-0.15 * r},-0.1l${0.15 * r},0.1l${-0.15 * r},0.1`} />
              </g>);
          })}
          <path d={`M${TREPPE.podest},${r2(w + TREPPE.lauf + TREPPE.auge / 2)}H${r2(L - TREPPE.podest)}`} stroke={SCHNITT} strokeWidth={TREPPE.auge} />
          <text x={-0.6} y={r2(B / 2 + 0.6)} fontSize="0.24" textAnchor="end" fill={SCHNITT}>Bestand {kote(t.podeste.find(p => p.an === 'bestand')!.z)}</text>
          <text x={r2(L + 0.55)} y={r2(B / 2 + 0.08)} fontSize="0.24" fill={SCHNITT}>Anbau {kote(t.podeste.find(p => p.an === 'anbau')!.z)}</text>
          <text x={r2(L / 2)} y={r2(B + 0.45)} fontSize="0.24" textAnchor="middle" fill={SCHNITT}>{L.toFixed(2)} × {B.toFixed(2)} m</text>
        </svg>
      </figure>
    </div>
  );
}
