import { useEffect, useId, useRef, useState } from 'react';
import type { Flaeche, Punkt } from '@/lib/architekt/geometrie';
import { achsen } from '@/lib/architekt/projekt';
import { platzName } from '@/lib/architekt/projekt/aussenplatz';
import { eingangPunkt } from '@/lib/architekt/projekt/eingang';
import { insHaus } from '@/lib/architekt/projekt/gast';
import { kernRaeume, letztesGeschoss, treppenZug } from '@/lib/architekt/projekt/kern';
import { wohnungMoebel } from '@/lib/architekt/projekt/moebel';
import { eckstuetze, ringe } from '@/lib/architekt/projekt/raum';
import type { Grundriss as GrundrissDaten, Haus, Raum, Rechteck } from '@/lib/architekt/projekt/typen';
import { AUSSENRAUM, Ausstattung, ERSCHLIESSUNG, Fenster, groesstes, KURZ, LEGENDE, massstabTeile, MoebelZeichen, NEBENRAUM, QUER_AB, SAUM, Tuere } from './Grundriss';

/**
 * Ein Geschoss eines gegliederten Hauses, beide Teile in einem Plan (Abnahme 1. Januar 2027: «nirgends steht der Grundriss des ganzen Hauses»; wie die
 * Wohnungstür des Flügels auf das Podest führt, sah man nicht). Derselbe Plan wie in `Grundriss`, ohne Ketten und Nachweise: die stehen im Plan je Teil
 * und im Planset. Gezeichnet im Achssystem des ersten Teils; die Teile stehen parallel (formen.ts), darum bleibt jedes Rechteck eines.
 */
const SCHRIFT = 11, RAND = { l: 14, r: 14, o: 14, u: 34 };
const de = (n: number, s = 1) => n.toLocaleString('de-CH', { minimumFractionDigits: s, maximumFractionDigits: s });
const r2 = (n: number) => Math.round(n * 100) / 100;

export function GrundrissGanz({ teile, titel, breite = 340 }: { teile: { haus: Haus; geschoss: GrundrissDaten }[]; titel: string; /** Breite vor dem ersten Messen (Druck). */ breite?: number }) {
  const id = useId().replace(/:/g, ''), huelle = useRef<HTMLDivElement>(null), [b, setB] = useState(breite);
  useEffect(() => {
    const el = huelle.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const messen = () => setB(Math.max(280, Math.round(el.getBoundingClientRect().width)));
    messen();
    const ro = new ResizeObserver(messen);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const ref = teile[0].haus, lok = insHaus(ref.koerper), quer = b >= QUER_AB;
  const je = teile.map(({ haus, geschoss: g }) => {
    const { inLandesnetz } = achsen(haus.koerper), L = haus.koerper.laenge, T = haus.koerper.tiefe, E = (p: Punkt): Punkt => lok(inLandesnetz(p));
    const sitze = (g.garten ?? []).map(x => ({ nr: x.nr, art: 'sitzplatz' as const, rechteck: x.sitzplatz, m2: (x.sitzplatz.x1 - x.sitzplatz.x0) * (x.sitzplatz.y1 - x.sitzplatz.y0) })), plaetze = [...sitze, ...(g.plaetze ?? []).filter(p => !sitze.some(s => s.nr === p.nr))];
    const raeume: Raum[] = [...g.kerne.flatMap(c => kernRaeume(c)), ...g.wohnungen.flatMap(w => w.raeume), ...g.frei], ein = (g.eingaenge ?? []).map(e => eingangPunkt(e, haus.koerper));
    const ecken = (r: Rechteck): Punkt[] => [[r.x0, r.y0], [r.x1, r.y0], [r.x1, r.y1], [r.x0, r.y1]];
    return { haus, g, E, plaetze, raeume, ein, ecken, rahmen: [...ecken({ x0: 0, y0: 0, x1: L, y1: T }), ...plaetze.flatMap(p => ecken(p.rechteck)), ...ein.map(({ p, n }): Punkt => [p[0] + 1.4 * n[0], p[1] + 1.4 * n[1]])].map(E) };
  });
  const xs = je.flatMap(t => t.rahmen.map(q => q[0])), ys = je.flatMap(t => t.rahmen.map(q => q[1])), [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const k = Math.min(40, (b - RAND.l - RAND.r) / (quer ? x1 - x0 : y1 - y0)), w = (quer ? x1 - x0 : y1 - y0) * k + RAND.l + RAND.r, hoch = (quer ? y1 - y0 : x1 - x0) * k + RAND.o + RAND.u;
  const bild = (p: Punkt): Punkt => (quer ? [RAND.l + (p[0] - x0) * k, RAND.o + (p[1] - y0) * k] : [RAND.l + (y1 - p[1]) * k, RAND.o + (p[0] - x0) * k]);
  const fill = (r: Raum) => (r.art === 'frei' ? `url(#${id}-s)` : r.art === 'loggia' ? AUSSENRAUM : r.flaechenart === 'VF' ? ERSCHLIESSUNG : r.flaechenart === 'NNF' || r.flaechenart === 'FF' ? NEBENRAUM : 'hsl(var(--card))');
  // Norden ist +y im Landesnetz.
  const n0 = bild(lok(ref.koerper.mitte)), n1 = bild(lok([ref.koerper.mitte[0], ref.koerper.mitte[1] + 1])), nord = (Math.atan2(n1[1] - n0[1], n1[0] - n0[0]) * 180) / Math.PI + 90;
  const m = k * 10 > 120 ? 5 : 10, mstab = massstabTeile(m), alle = je.flatMap(t => t.raeume), unten = hoch - 8;
  return (
    <div ref={huelle} className="aui-grundriss w-full">
      <svg role="img" aria-label={titel} data-teil="ganzes-geschoss" viewBox={`0 0 ${r2(w)} ${r2(hoch)}`} className="block w-full text-foreground" style={{ maxWidth: `${r2(w)}px`, aspectRatio: `${r2(w)} / ${r2(hoch)}` }}>
        <defs>
          <pattern id={`${id}-s`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="hsl(var(--foreground) / 0.22)" strokeWidth="1" /></pattern>
          <marker id={`${id}-p`} viewBox="0 0 6 6" refX="5" refY="3" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0,0L6,3L0,6Z" className="fill-foreground" /></marker>
        </defs>
        {je.map(({ haus, g, E, plaetze, raeume, ein, ecken }, t) => {
          const P = (p: Punkt) => bild(E(p)), pfad = (rs: Punkt[][]) => rs.map(r => `M${r.map(p => P(p).map(r2).join(',')).join('L')}Z`).join(''), fl = (f: Flaeche) => pfad(f.flatMap(v => v)), re = (r: Rechteck) => pfad([ecken(r)]), dach = g.dachplan;
          return (
            <g key={t} data-haus={haus.name}>
              {plaetze.map(p => <path key={p.nr} d={re(p.rechteck)} fill={AUSSENRAUM} className={p.art === 'sitzplatz' ? 'stroke-foreground/40' : 'stroke-foreground'} strokeWidth={p.art === 'sitzplatz' ? 0.75 : 1.25} strokeDasharray={p.art === 'sitzplatz' ? '3 2' : undefined} />)}
              {raeume.map((r, i) => <path key={i} d={pfad(ringe(r))} fill={fill(r)} />)}
              <path d={fl(g.waende)} fill="hsl(var(--foreground) / 0.42)" fillRule="evenodd" />
              <path d={fl(g.tragend)} className="fill-foreground" fillRule="evenodd" />
              {dach ? <><path d={fl(dach.duenn)} fill="none" className="stroke-foreground/60" strokeWidth={0.8} /><path d={fl(dach.grau)} fill="hsl(var(--foreground) / 0.42)" /><path d={fl(dach.schwarz)} className="fill-foreground" /></> : <path d={pfad([...g.aussen.flatMap(v => v), ...g.innen.flatMap(v => v)])} className="fill-foreground" fillRule="evenodd" />}
              {raeume.filter(r => r.art === 'loggia').map((l, i) => {
                const q = l.teile[0], sd = l.einschnitt ? [] : l.offen ?? ['vorn'], o = { x0: q.x0 - (sd.includes('anfang') ? 0.4 : 0), y0: q.y0 - (sd.includes('hinten') ? 0.4 : 0), x1: q.x1 + (sd.includes('ende') ? 0.4 : 0), y1: q.y1 + (sd.includes('vorn') ? 0.4 : 0) };
                return <g key={i}><path d={re(o)} fill="hsl(var(--card))" /><path d={re(o)} fill={AUSSENRAUM} className="stroke-foreground" strokeWidth={0.8} />{eckstuetze(l) && <path d={re(eckstuetze(l)!)} className="fill-foreground" />}</g>;
              })}
              {raeume.flatMap(r => r.fenster).filter(f => f.dach !== 'lukarne' && f.dach !== 'dachfenster').map((f, i) => <Fenster key={i} f={f} P={P} />)}
              {g.kerne.map((c, i) => <g key={i} className="stroke-foreground" fill="none">
                {c.laeufe.flatMap(l => l.stufen).map(([p, q], s) => { const a = P(p), z = P(q); return <line key={s} x1={r2(a[0])} y1={r2(a[1])} x2={r2(z[0])} y2={r2(z[1])} strokeWidth={0.6} />; })}
                {treppenZug(c, letztesGeschoss(haus, g)).linien.map((l, j) => <polyline key={`l${j}`} points={l.map(p => P(p).map(r2).join(',')).join(' ')} strokeWidth={0.8} markerEnd={`url(#${id}-p)`} />)}
                {c.lift && ((q: Rechteck) => { const [a, z, u, v] = ecken(q).map(P); return <path d={`M${a.map(r2)}L${u.map(r2)}M${z.map(r2)}L${v.map(r2)}`} strokeWidth={0.7} />; })(c.lift.teile[0])}
              </g>)}
              <g className="stroke-foreground" fill="none" strokeWidth={0.6}>{raeume.map((r, i) => <Ausstattung key={i} r={r} P={P} tueren={g.tueren} />)}</g>
              <g className="stroke-foreground/70" fill="none" strokeWidth={0.5}>{g.wohnungen.flatMap(x => wohnungMoebel(x).flatMap((y, i) => y.moebel.map((z, j) => <MoebelZeichen key={`${x.nr}-${i}-${j}`} m={z} P={P} zuEng={false} />)))}</g>
              {ein.map(({ p, n }, i) => { const a = P([p[0] + 1.2 * n[0], p[1] + 1.2 * n[1]]), z = P([p[0] + 0.1 * n[0], p[1] + 0.1 * n[1]]); return <line key={i} x1={r2(a[0])} y1={r2(a[1])} x2={r2(z[0])} y2={r2(z[1])} className="stroke-foreground" strokeWidth={1.5} markerEnd={`url(#${id}-p)`} />; })}
            </g>
          );
        })}
        {/* Türen zuletzt: die durch die Fuge liegt in zwei Mauern, und beide müssen schon dastehen. */}
        {je.map(({ g, E }, t) => <g key={t} data-teil="tueren">{g.tueren.map((x, i) => <Tuere key={i} t={x} P={p => bild(E(p))} />)}</g>)}
        {je.map(({ g, E, plaetze, raeume }, t) => {
          const mitteVon = (r: Rechteck) => { const a = bild(E([r.x0, r.y0])), z = bild(E([r.x1, r.y1])); return { x: (a[0] + z[0]) / 2, y: (a[1] + z[1]) / 2, b: Math.abs(z[0] - a[0]), h: Math.abs(z[1] - a[1]) }; };
          const text = (r: Rechteck, zeilen: string[], key: string, fett = 0) => { const q = mitteVon(r), passt = zeilen.filter((z, i) => z && (i < fett || z.length * SCHRIFT * 0.52 <= q.b - 2)).slice(0, Math.max(0, Math.floor(q.h / (SCHRIFT + 1)))); return passt.map((z, i) => <text key={`${key}-${i}`} x={r2(q.x)} y={r2(q.y + 4 + (i - (passt.length - 1) / 2) * (SCHRIFT + 2))} textAnchor="middle" fontSize={SCHRIFT} fontWeight={i < fett ? 600 : 400} className="fill-foreground" style={SAUM}>{z}</text>); };
          return (
            <g key={t} data-teil="namen">
              {raeume.filter(r => r.art !== 'wohnen' && r.art !== 'treppenhaus' && r.art !== 'loggia').map((r, i) => { const q = groesstes(r.teile), name = r.name.length * SCHRIFT * 0.52 <= mitteVon(q).b - 2 ? r.name : KURZ[r.name] ?? ''; return text(q, [name, de(r.m2)], `r${i}`); })}
              {g.wohnungen.map(x => { const r = x.raeume.find(y => y.art === 'wohnen'); return r && text(groesstes(r.teile), [`${x.nr} · ${de(x.zimmer)} Zi`, 'Wohnen', de(r.m2)], x.nr, 1); })}
              {raeume.filter(r => r.art === 'loggia').map((r, i) => text(r.teile[0], ['Loggia', de(r.m2)], `l${i}`))}
              {plaetze.map(p => text(p.rechteck, [platzName(p.art).replace('Dachterrasse', 'Terrasse'), de(p.m2)], `p${p.nr}`))}
            </g>
          );
        })}
        <g data-teil="massstab" className="stroke-foreground" strokeWidth={0.6}>
          {mstab.felder.map(([a, z], i) => <rect key={i} x={r2(RAND.l + a * k)} y={r2(unten - 4)} width={r2((z - a) * k)} height={4} className={i % 2 ? 'fill-card' : 'fill-foreground'} />)}
          <text x={r2(RAND.l + m * k + 5)} y={r2(unten)} fontSize={SCHRIFT} className="fill-foreground" stroke="none">{m} m</text>
        </g>
        <g data-teil="nordpfeil" transform={`translate(${r2(w - 16)},${r2(hoch - 15)}) rotate(${r2(nord)})`}><circle r={11} fill="hsl(var(--card))" className="stroke-foreground" strokeWidth={0.8} /><path d="M0,-9L4,5.5L0,2.5L-4,5.5Z" className="fill-foreground" /></g>
        <text x={r2(w - 32)} y={r2(hoch - 11)} textAnchor="end" fontSize={SCHRIFT} fontWeight={600} className="fill-foreground">N</text>
      </svg>
      <ul data-teil="legende" className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {LEGENDE.filter(l => alle.some(l.trifft) || (l.was === 'Aussenraum' && je.some(t => t.plaetze.length))).map(l => <li key={l.was} className="flex items-center gap-1.5"><svg viewBox="0 0 18 12" aria-hidden className="h-3 w-[18px] shrink-0"><rect x={0.5} y={0.5} width={17} height={11} fill={l.fill === 'schraffur' ? `url(#${id}-s)` : l.fill} className="stroke-foreground/40" strokeWidth={0.75} /></svg>{l.was}</li>)}
      </ul>
    </div>
  );
}
