import type { ReactNode } from 'react';
import { de, kote, r2, SAUM, useBreite } from '@/components/architekt/zeichnung';
import { DACH_AUFBAU, WAND } from '@/lib/architekt/anbau-raeume';
import type { AnbauSchnittLinie } from '@/lib/architekt/anbau-lage';
import { ANBAU_DECKE, type BestandAnbau } from '@/lib/architekt/bestand-anbau';
import { TREPPE, type TreppenLauf } from '@/lib/architekt/fuge-treppe';
import type { Punkt } from '@/lib/architekt/geometrie';
import { VORSPRUNG } from '@/lib/architekt/ortsmodell';

const TINTE = 'hsl(var(--foreground))', PAPIER = 'hsl(var(--card))', GRAU = 'hsl(var(--foreground) / 0.55)';
const S = 11;

/** Umriss eines Treppenlaufs der Fuge: oben die Stufen, unten die Platte. */
function laufUmriss(l: TreppenLauf): Punkt[] {
  const r = l.x1 >= l.x0 ? 1 : -1, ps: Punkt[] = [];
  for (let i = 0; i < l.steigungen; i++) { const x = l.x0 + r * i * TREPPE.auftritt; ps.push([x, l.von + i * l.steigung], [x, l.von + (i + 1) * l.steigung]); }
  return [...ps, [l.x1, l.bis - TREPPE.platte], [l.x0, l.von - TREPPE.platte]];
}

/**
 * Schnitt A–A durch das vorgeschlagene Projekt: Bestand, Treppenhaus in der Fuge und Anbau, von Grenze zu Grenze, auf
 * dem Gelände des Bundes. Er liegt in der Achse einer Wohnungstür (anbau-lage.ts) und schneidet den oberen Lauf im
 * Treppenhaus, die Tür, das Entrée und die innere Treppe ins Dachgeschoss. Bis zum 24. Dezember stand hier der Neubau,
 * den die Kernzone nicht zulässt.
 */
export function AnbauSchnitt({ b, linie, boden, hoehe, abstand, breite }: { b: BestandAnbau; linie: AnbauSchnittLinie; /** Gelände über ±0.00. */ boden: (p: Punkt) => number; /** Zulässige Gebäudehöhe, m. */ hoehe: number; /** Verlangter Abstand vor der Gartenfassade, m. */ abstand: number | null; breite?: number }) {
  const [ref, w] = useBreite(breite);
  const p = b.anbau.plan, t = b.treppe;
  if (!p || !t) return null;
  const F = t.laenge, eng = w < 520, tan = b.anbau.firstNeigung, trB = t.dach.hoch, firstB = b.anbau.firstMax;
  const [g0, g1] = linie.grenze, [b0] = linie.bestand, ende = F + p.T;
  const t0 = Math.max(g0 - 1.5, b0 - (eng ? 3 : 7)), t1 = g1 + 3;
  const zB = (x: number) => boden(linie.bei(x)), n = Math.ceil((t1 - t0) / 0.5);
  const profil: Punkt[] = Array.from({ length: n + 1 }, (_, i) => { const x = t0 + ((t1 - t0) * i) / n; return [x, zB(x)]; });
  const zu = Math.min(...profil.map(q => q[1])) - 1.9, zo = Math.max(firstB, b.anbau.traufe + (tan * p.T) / 2) + 0.9;
  const R = { l: 54, r: 58, u: 46 }, k = Math.max(4, (w - R.l - R.r) / (t1 - t0)), H = (zo - zu) * k + R.u;
  const X = (x: number) => r2(R.l + (x - t0) * k), Y = (z: number) => r2((zo - z) * k);
  const d = (ps: Punkt[], zuM = true) => `M${ps.map(q => `${X(q[0])},${Y(q[1])}`).join('L')}${zuM ? 'Z' : ''}`;
  const kasten = (a: number, e: number, u: number, o: number, fill = TINTE, key?: string) => (e - a > 1e-6 && o - u > 1e-6 ? <rect key={key} x={X(a)} y={Y(o)} width={r2((e - a) * k)} height={r2((o - u) * k)} fill={fill} /> : null);
  const A = WAND.aussen, x = linie.x, frost = 0.9;
  // Erdreich: das gewachsene Gelände, unter den Häusern bis zur Bodenplatte.
  const unterB = -0.25, unterA = p.boeden[0] - ANBAU_DECKE;
  const erde: Punkt[] = profil.map(([q, z]) => [q, q > b0 && q < 0 ? unterB : q >= 0 && q < F ? Math.min(z, unterB) : q >= F && q <= ende ? unterA : z]);
  // Was die Linie in einem Geschoss schneidet: Räume und innere Treppe frei, dazwischen Wände.
  const geschoss = (g: number): ReactNode => {
    const dg = g >= p.vollgeschosse, z = p.boeden[g], rand = p.dach?.rand ?? 0, von = dg ? rand : A, bis = dg ? p.T - rand : p.T - A;
    const frei = [...p.raeume.filter(r => r.geschoss === g).flatMap(r => r.teile), ...p.treppen.filter(s => s.geschoss === g || s.geschoss === g - 1).map(s => s.r)]
      .filter(q => x > q.x0 && x < q.x1).map(q => [q.y0, q.y1] as const).sort((m, q) => m[0] - q[0]);
    const wand: [number, number][] = [];
    let y = von;
    for (const [a, e] of frei) { if (a - y > 0.03) wand.push([y, a]); y = Math.max(y, e); }
    if (bis - y > 0.03) wand.push([y, bis]);
    const oben = (yy: number) => (dg ? b.anbau.traufe + tan * Math.min(yy, p.T - yy) - DACH_AUFBAU : z + p.geschossH - ANBAU_DECKE);
    return wand.flatMap(([a, e]): [number, number][] => (dg && e - a > 0.3 ? [[e - WAND.innen, e]] : [[a, e]])).map(([a, e]) => { const tuer = p.tueren.some(q => q.geschoss === g && q.achse === 'x' && Math.abs(q.bei - x) < q.breite / 2 && q.wand[0] < e && q.wand[1] > a); return kasten(F + a, F + e, tuer ? z + 2.1 : z, oben((a + e) / 2), GRAU, `w${g}${a}`); });
  };
  const fensterBei = (seite: 'fuge' | 'garten', g: number) => p.fenster.find(f => f.seite === seite && f.geschoss === g && f.art !== 'lukarne' && Math.abs(f.bei - x) < f.b / 2);
  const treppenLoch = (g: number) => p.treppen.find(s => s.geschoss === g && x > s.r.x0 && x < s.r.x1);
  const dachA = (y: number) => b.anbau.traufe + tan * Math.min(y, p.T - y);
  const dachPfad = (a: number, m: number, e: number, za: number, zm: number, ze: number, dick: number): Punkt[] => [[a, za], [m, zm], [e, ze], [e, ze - dick], [m, zm - dick], [a, za - dick]];
  const mB = b0 / 2, tanB = (firstB - trB) / (-b0 / 2);
  const koten = (z: { z: number; t: string }[], links: boolean) => {
    // Gleich hohe Koten rücken auseinander, damit keine die andere deckt.
    const ys = z.map(q => ({ ...q, y: Y(q.z) })).sort((m, q) => m.y - q.y);
    for (let i = 1; i < ys.length; i++) ys[i].y = Math.max(ys[i].y, ys[i - 1].y + S + 1);
    const kx = links ? R.l - 4 : w - R.r + 4;
    return ys.map(q => <g key={q.t + q.z} data-teil="kote"><path d={`M${links ? kx + 2 : kx - 2},${Y(q.z)}h${links ? 8 : -8}`} stroke={TINTE} strokeWidth={0.8} /><text x={kx} y={r2(q.y + 4)} fontSize={S - (eng ? 1 : 0)} textAnchor={links ? 'end' : 'start'} fill={TINTE} style={{ fontVariantNumeric: 'tabular-nums' }}>{kote(q.z)}</text></g>);
  };
  // Je Raum ein Name, im längsten Stück auf der Linie und nur ganz geschrieben.
  const kurz: Record<string, string> = { 'Wohnen/Essen/Küche': 'Wohnen', 'Dusche/WC': 'Du/WC' };
  const raumNamen = p.raeume.flatMap(r => {
    const q = r.teile.filter(s => x > s.x0 && x < s.x1).sort((m, s) => s.y1 - s.y0 - (m.y1 - m.y0))[0], text = kurz[r.name] ?? r.name;
    return q && text.length * 6 <= (q.y1 - q.y0) * k - 4 ? [{ r, q, text }] : [];
  });
  const glieder = [g0, b0, 0, F, ende, g1];
  return (
    <div ref={ref} className="w-full" data-teil="anbau-schnitt">
      <svg viewBox={`0 0 ${w} ${r2(H)}`} className="block w-full text-foreground" role="img" aria-label="Schnitt A–A durch Bestand, Treppenhaus und Anbau mit Gelände, Grenzen und Koten">
        <path data-teil="erdreich" d={d([...erde, [t1, zu], [t0, zu]])} fill="hsl(var(--foreground) / 0.12)" />
        {/* Gewachsenes Gelände: ausserhalb kräftig, unter den Häusern gestrichelt. */}
        {[[t0, b0], [ende, t1]].map(([a, e]) => <path key={a} data-teil="gelaende" d={d([[a, zB(a)], ...profil.filter(q => q[0] > a && q[0] < e), [e, zB(e)]], false)} fill="none" stroke={TINTE} strokeWidth={1.6} />)}
        <path d={d([[b0, zB(b0)], ...profil.filter(q => q[0] > b0 && q[0] < ende), [ende, zB(ende)]], false)} fill="none" stroke={TINTE} strokeWidth={0.7} strokeDasharray="4 3" />
        {/* Bestand: Mauern, Decken und Dach als Schema aus Vermessung, Register und gemessenem Dach. */}
        <g data-teil="bestand">
          {[[b0, b0 + 0.45], [-0.45, 0]].map(([a, e]) => kasten(a, e, -1, trB, TINTE, `bm${a}`))}
          {t.podeste.filter(q => q.an === 'bestand' && q.geschoss != null).map(q => kasten(b0, 0, q.z - 0.25, q.z, TINTE, `bd${q.z}`))}
          {kasten(b0, 0, trB - 0.25, trB)}
          {t.podeste.filter(q => q.an === 'bestand' && q.geschoss != null).map(q => kasten(-0.46, 0.01, q.z, q.z + 2, PAPIER, `bt${q.z}`))}
          <path d={d(dachPfad(b0 - VORSPRUNG, mB, 0, trB - tanB * VORSPRUNG, firstB, trB, 0.3))} fill={TINTE} />
        </g>
        {/* Treppenhaus: Podeste und Läufe; geschnitten der Lauf in der Linie, der andere in Ansicht. */}
        <g data-teil="treppenhaus">
          {kasten(0, F, -0.25, 0)}
          {t.podeste.map((q, i) => (q.an === 'bestand' ? kasten(0, Math.max(TREPPE.podest, ...[t.laeufe[i]?.x0, t.laeufe[i - 1]?.x1].filter((v): v is number => v != null)), q.z - TREPPE.platte, q.z, TINTE, `p${i}`) : kasten(Math.min(F - TREPPE.podest, ...[t.laeufe[i]?.x0, t.laeufe[i - 1]?.x1].filter((v): v is number => v != null)), F, q.z - TREPPE.platte, q.z, TINTE, `p${i}`)))}
          {t.laeufe.map((l, i) => <path key={i} d={d(laufUmriss(l))} fill={l.bahn === 1 ? TINTE : 'hsl(var(--muted))'} stroke={TINTE} strokeWidth={0.7} />)}
          {kasten(0, t.dach.stufe, t.dach.hoch - TREPPE.dach, t.dach.hoch)}{kasten(t.dach.stufe - 0.2, t.dach.stufe, t.dach.tief - TREPPE.dach, t.dach.hoch)}{kasten(t.dach.stufe, F, t.dach.tief - TREPPE.dach, t.dach.tief)}
        </g>
        {/* Balkone der anderen Wohnung hinter der Schnittebene: in Ansicht, dünn. */}
        {p.plaetze.filter(q => q.seite === 'garten').map(q => <g key={q.geschoss} data-teil="balkon" fill="none" stroke={TINTE} strokeWidth={0.8}><path d={d([[ende, q.z - 0.2], [ende + 2, q.z - 0.2], [ende + 2, q.z], [ende, q.z]])} /><path d={d([[ende, q.z + 1], [ende + 2, q.z + 1], [ende + 2, q.geschoss ? q.z : zB(ende + 2)]], false)} /></g>)}
        {/* Anbau: Fundament, Bodenplatte, Decken mit dem Loch der inneren Treppe, Mauern mit Öffnungen, Dach. */}
        <g data-teil="anbau">
          {kasten(F, F + A, p.boeden[0] - frost - 0.3, b.anbau.traufe - DACH_AUFBAU + 0.1)}{kasten(ende - A, ende, p.boeden[0] - frost - 0.3, b.anbau.traufe - DACH_AUFBAU + 0.1)}
          {p.boeden.map((z, g) => { const l = g ? treppenLoch(g - 1) : null; return l ? <g key={g}>{kasten(F, F + l.r.y0, z - ANBAU_DECKE, z)}{kasten(F + l.r.y1, ende, z - ANBAU_DECKE, z)}</g> : kasten(F, ende, z - ANBAU_DECKE, z, TINTE, `d${g}`); })}
          {!p.dach && kasten(F, ende, b.anbau.dachboden - ANBAU_DECKE, b.anbau.dachboden)}
          {p.boeden.map((z, g) => <g key={g}>
            {g < p.vollgeschosse && kasten(F - 0.01, F + A + 0.01, z, z + 2.1, PAPIER)}
            {(() => { const f = fensterBei('garten', g); return f ? <>{kasten(ende - A - 0.01, ende + 0.01, f.z0, f.z1, PAPIER)}<path d={d([[ende - A / 2, f.z0], [ende - A / 2, f.z1]], false)} stroke={TINTE} strokeWidth={1} /></> : null; })()}
            {geschoss(g)}
          </g>)}
          {p.treppen.filter(s => x > s.r.x0 && x < s.r.x1).map(s => {
            const st = p.geschossH / s.steigungen, a = (s.r.y1 - s.r.y0) / (s.steigungen - 1), z = p.boeden[s.geschoss], ps: Punkt[] = [];
            for (let i = 0; i < s.steigungen; i++) { const y = F + s.r.y0 + i * a; ps.push([y, z + i * st], [y, z + (i + 1) * st]); }
            return <path key={s.wohnung} data-teil="innentreppe" d={d([...ps, [F + s.r.y1, z + p.geschossH - 0.25], [F + s.r.y0 + 0.35, z]])} fill={TINTE} />;
          })}
          <path data-teil="dach" d={d(dachPfad(F - VORSPRUNG, F + p.T / 2, ende + VORSPRUNG, dachA(-VORSPRUNG), dachA(p.T / 2), dachA(-VORSPRUNG), DACH_AUFBAU))} fill={TINTE} />
          {[F - VORSPRUNG - 0.12, ende + VORSPRUNG].map(q => kasten(q, q + 0.12, dachA(-VORSPRUNG) - 0.14, dachA(-VORSPRUNG), GRAU, `r${q}`))}
        </g>
        {raumNamen.map(({ r, q, text }, i) => <text key={i} x={X(F + (q.y0 + q.y1) / 2)} y={Y(p.boeden[r.geschoss] + 1.15)} fontSize={S} textAnchor="middle" fill={TINTE} style={SAUM}>{text}</text>)}
        <text x={X(b0 / 2)} y={Y(1.05)} fontSize={S} textAnchor="middle" fill={TINTE} style={SAUM}>{eng ? 'Alt' : 'Bestand (Schema)'}</text>
        {/* Grenzen der Parzelle. */}
        {[g0, g1].filter(q => q > t0 && q < t1).map(q => <g key={q} data-teil="grenze"><path d={`M${X(q)},${Y(Math.min(zo - 1.5, zB(q) + 6))}V${Y(zu)}`} stroke={TINTE} strokeWidth={1} strokeDasharray="8 3 2 3" /><text x={X(q)} y={r2(Y(zu) - 5)} fontSize={S - 1} textAnchor="middle" fill={TINTE} style={SAUM}>Grenze</text></g>)}
        {/* Zulässige Gebäudehöhe ab dem gewachsenen Boden, vor der Gartenfassade. */}
        {(() => { const q = ende + 2.7, z = zB(ende); return <g data-teil="gebaeudehoehe" stroke="hsl(var(--destructive))" strokeWidth={0.9} fill="none"><path d={d([[ende - 0.2, z + hoehe], [ende + 3.1, z + hoehe]], false)} strokeDasharray="5 3" /><path d={`${d([[q, z], [q, z + hoehe]], false)}M${X(q) - 3},${Y(z) + 3}l6,-6M${X(q) - 3},${Y(z + hoehe) + 3}l6,-6`} />{!eng && <text transform={`translate(${X(q) + 12},${Y(z + hoehe * 0.62)}) rotate(-90)`} fontSize={S - 1} textAnchor="middle" fill="hsl(var(--destructive))" stroke="none" style={SAUM}>{`zulässig ${hoehe.toFixed(2)}`}</text>}</g>; })()}
        {koten([{ z: 0, t: 'b' }, ...t.podeste.filter(q => q.an === 'bestand' && (q.geschoss ?? 0) > 0).map(q => ({ z: q.z, t: 'b' })), { z: trB, t: 'bt' }, { z: firstB, t: 'bf' }], true)}
        {koten([...p.boeden.map(z => ({ z, t: 'a' })), { z: b.anbau.traufe, t: 'at' }, { z: dachA(p.T / 2), t: 'af' }], false)}
        {/* Masskette: Grenze, Bestand, Fuge, Anbau, Grenze, auf der Schnittlinie gemessen. */}
        <g data-teil="masskette" stroke={TINTE} strokeWidth={0.7}>
          <path d={`M${X(Math.max(t0, g0))},${r2(H - 26)}H${X(g1)}`} />
          {glieder.filter(q => q >= t0).map(q => <path key={q} d={`M${X(q) - 3},${r2(H - 23)}l6,-6`} strokeWidth={1.1} />)}
          {glieder.slice(1).map((q, i) => (glieder[i] >= t0 && (q - glieder[i]) * k > 26 ? <text key={q} x={X((q + glieder[i]) / 2)} y={r2(H - 31)} fontSize={S - (eng ? 1 : 0)} textAnchor="middle" fill={TINTE} stroke="none">{(q - glieder[i]).toFixed(2)}</text> : null))}
          {abstand != null && <text x={w - 2} y={r2(H - 13)} fontSize={S - 1} textAnchor="end" fill={TINTE} stroke="none">{`Grundabstand mindestens ${de(abstand)} m`}</text>}
        </g>
        <g transform={`translate(4,${r2(H - 6)})`} stroke={TINTE} strokeWidth={0.6}>
          {[0, 1].map(i => <rect key={i} x={r2(i * 2.5 * k)} y={-4} width={r2(2.5 * k)} height={4} fill={i ? PAPIER : TINTE} />)}
          <text x={r2(5 * k + 4)} y={1} fontSize={S - 1} fill={TINTE} stroke="none">5 m</text>
        </g>
      </svg>
    </div>
  );
}
