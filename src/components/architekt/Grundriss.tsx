import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { Flaeche, Punkt } from '@/lib/architekt/geometrie';
import type { Grundriss as GrundrissDaten, Haus, Raum, Rechteck, Tuer } from '@/lib/architekt/projekt/typen';
import { himmel } from '@/lib/architekt/projekt/regeln';
import { kernRaeume } from '@/lib/architekt/projekt/kern';

/**
 * Ein Geschoss des Bauprojekts, gezeichnet wie ein Wettbewerbsplan 1:200
 * (docs/architekt-wissen.md, «Darstellung»): Wände geschnitten schwarz,
 * Türen mit Schwenkbogen, Fenster als Glaslinie in der Leibung, Treppe mit
 * Stufen und Lauflinie, Lift mit Kreuz, in jedem Raum ein Stempel mit Name
 * und Fläche (SIA 416), dazu Wohnungsnummer, Massketten, Massstab und
 * Nordpfeil.
 *
 * Gezeichnet wird im Achssystem des Hauses: die Wohnseite (die sonnigere
 * Längsseite) unten. Auf einem schmalen Schirm steht das Haus hochkant
 * (um 90° gedreht, nicht gespiegelt), damit die Räume gross genug für
 * ihren Stempel sind. Schrift und Striche sind auf jedem Gerät gleich gross:
 * das Bild misst seine Breite.
 */
const SCHRIFT = 11;
const ZEICHEN = 6.0;
const RAND = { l: 34, r: 56, o: 56, u: 60 };
/** Ab dieser Breite liegt das Haus quer; darunter hochkant. */
const QUER_AB = 640;
const SAUM = { paintOrder: 'stroke' as const, stroke: 'hsl(var(--card))', strokeWidth: 3, strokeLinejoin: 'round' as const };

const de = (n: number, s = 1) => n.toLocaleString('de-CH', { minimumFractionDigits: s, maximumFractionDigits: s });
const r2 = (n: number) => Math.round(n * 100) / 100;

const KURZ: Record<string, string> = { 'Wohnen/Essen/Küche': 'Wohnen', 'Dusche/WC': 'Du/WC', Treppenhaus: 'Treppe', Ankleide: 'Ankl.', Abstellraum: 'Abst.', 'nicht geplant': 'frei', 'Keller und Technik (Haus)': 'Keller', 'Gang (Haus)': 'Gang' };

export function Grundriss({ haus, geschoss, titel, sitzplaetze = false }: {
  haus: Haus; geschoss: GrundrissDaten; titel: string;
  /** Im Erdgeschoss: Sitzplätze vor der Wohnseite und der Hauseingang am Treppenhaus (projekt/aussen.ts). */
  sitzplaetze?: boolean;
}) {
  const id = useId().replace(/:/g, '');
  const huelle = useRef<HTMLDivElement>(null);
  const [b, setB] = useState(340);
  useEffect(() => {
    const el = huelle.current;
    if (!el) return;
    const messen = () => setB(Math.max(280, Math.round(el.getBoundingClientRect().width)));
    messen();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(messen);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const L0 = haus.koerper.laenge, T = haus.koerper.tiefe;
  const quer = b >= QUER_AB;
  // Sitzplätze der Gartenwohnungen (2.00 m) liegen vor der Fassade, die aussen.ts gewählt hat (Sonnenseite, am Hang
  // talseitig): so viel Platz braucht das Bild dort mehr. Ohne Angabe vor der Wohnseite, wie bisher.
  const sitze = sitzplaetze ? (geschoss.garten ?? geschoss.wohnungen.map(w => {
    const xs = w.raeume.flatMap(r => r.teile.flatMap(t => [t.x0, t.x1]));
    return { nr: w.nr, seite: 'vorn' as const, sitzplatz: { x0: Math.min(...xs), y0: T, x1: Math.max(...xs), y1: T + 2 } };
  })) : [];
  const gx0 = Math.min(0, ...sitze.map(g => g.sitzplatz.x0 - 0.4)), gx1 = Math.max(L0, ...sitze.map(g => g.sitzplatz.x1 + 0.4));
  const gy0 = Math.min(0, ...sitze.map(g => g.sitzplatz.y0 - 0.4)), gy1 = Math.max(T, ...sitze.map(g => g.sitzplatz.y1 + 0.4));
  const L = gx1 - gx0, TB = gy1 - gy0;
  // Massstab: das Haus füllt die Breite; hochkant ist die Tiefe die Breite.
  // Höchstens 40 Bildpunkte je Meter: ein kleines Haus wird auf dem breiten Schirm nicht zum Poster.
  const k = Math.min(40, quer ? (b - RAND.l - RAND.r) / L : (b - RAND.l - RAND.r) / TB);
  const breiteBild = Math.min(b, (quer ? L : TB) * k + RAND.l + RAND.r);
  const hoeheBild = (quer ? TB : L) * k + RAND.o + RAND.u;
  /** Achssystem → Bild. Quer: x nach rechts, y (zur Wohnseite) nach unten. Hochkant um 90° gedreht: Wohnseite links. */
  const P = useMemo(() => (p: Punkt): Punkt => (quer ? [RAND.l + (p[0] - gx0) * k, RAND.o + (p[1] - gy0) * k] : [RAND.l + (gy1 - p[1]) * k, RAND.o + (p[0] - gx0) * k]), [quer, k, gx0, gy0, gy1]);
  const pfad = (ringe: Punkt[][]) => ringe.map(r => `M${r.map(p => P(p).map(r2).join(',')).join('L')}Z`).join('');
  const flaechePfad = (f: Flaeche) => pfad(f.flatMap(v => v));
  const rechteckPfad = (r: Rechteck) => pfad([[[r.x0, r.y0], [r.x1, r.y0], [r.x1, r.y1], [r.x0, r.y1]]]);

  const raeume: Raum[] = [...geschoss.kerne.flatMap(c => kernRaeume(c)), ...geschoss.wohnungen.flatMap(w => w.raeume), ...geschoss.frei];
  const loggien = raeume.filter(r => r.art === 'loggia');
  const aussenwand = [...geschoss.aussen.flatMap(v => v), ...geschoss.innen.flatMap(v => v)];

  // Nordpfeil: Norden im Achssystem, dann ins Bild.
  const vorn = haus.vorn;
  const ex: Punkt = [Math.cos(vorn + Math.PI / 2), Math.sin(vorn + Math.PI / 2)], ey: Punkt = [Math.cos(vorn), Math.sin(vorn)];
  const nordLokal: Punkt = [ex[1], ey[1]];
  const a0 = P([0, 0]), a1 = P([nordLokal[0], nordLokal[1]]);
  const nordBild = Math.atan2(a1[1] - a0[1], a1[0] - a0[0]);

  // Massstab: 5 oder 10 m.
  const m = k * 10 > 120 ? 5 : 10;
  const unten = hoeheBild - 16;

  const fill = (r: Raum) => (r.art === 'loggia' || r.art === 'frei' ? `url(#${id}-schraffur)` : r.flaechenart === 'VF' ? 'hsl(var(--foreground) / 0.06)' : r.flaechenart === 'NNF' || r.flaechenart === 'FF' ? 'hsl(var(--foreground) / 0.035)' : 'hsl(var(--card))');

  return (
    <div ref={huelle} className="w-full">
      <svg role="img" aria-label={titel} viewBox={`0 0 ${r2(breiteBild)} ${r2(hoeheBild)}`} className="block w-full text-foreground" style={{ maxWidth: `${r2(breiteBild)}px`, aspectRatio: `${r2(breiteBild)} / ${r2(hoeheBild)}` }}>
        <defs>
          <pattern id={`${id}-schraffur`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="6" stroke="hsl(var(--foreground) / 0.22)" strokeWidth="1" />
          </pattern>
        </defs>
        {sitzplaetze && (
          // Sitzplätze der Erdgeschosswohnungen vor der Wohnseite, so breit wie die Wohnung, 2.00 m tief (aussen.ts).
          <g data-teil="sitzplatz">
            {sitze.map(({ nr, sitzplatz: r }) => {
              const m = P([(r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2 + 0.2]);
              return (
                <g key={nr}>
                  <path d={rechteckPfad(r)} fill="rgb(36 161 90 / 0.18)" className="stroke-foreground/40" strokeWidth={0.75} strokeDasharray="3 2" />
                  {/* Am Rand des Bildes nie abgeschnitten (Jury 19. Dezember: «Sitzplat»): die Mitte bleibt eine halbe Wortbreite innen. */}
                  <text x={r2(Math.min(breiteBild - 26, Math.max(26, m[0])))} y={r2(m[1])} textAnchor="middle" fontSize={SCHRIFT - 1} className="fill-foreground" style={SAUM}>Sitzplatz</text>
                </g>
              );
            })}
            {geschoss.kerne.slice(0, 1).map((c, i) => {
              // Der Hauseingang: Pfeil von aussen auf die Rückwand des Treppenhauses.
              const xm = (c.rahmen.x0 + c.rahmen.x1) / 2, a = P([xm, -1.1]), z = P([xm, -0.1]);
              return <line key={i} data-teil="eingang" x1={r2(a[0])} y1={r2(a[1])} x2={r2(z[0])} y2={r2(z[1])} className="stroke-foreground" strokeWidth={1.5} markerEnd={`url(#${id}-pfeil)`} />;
            })}
          </g>
        )}
        {/* Räume. */}
        <g data-teil="raeume">
          {raeume.map((r, i) => <path key={i} d={pfad([r.umriss])} fill={fill(r)} />)}
        </g>
        {/* Wände geschnitten: leichte grau, tragende (Achsen, Treppenhaus) und die Aussenwand schwarz. */}
        <path data-teil="waende" d={flaechePfad(geschoss.waende)} fill="hsl(var(--foreground) / 0.42)" fillRule="evenodd" />
        <path data-teil="tragend" d={flaechePfad(geschoss.tragend)} className="fill-foreground" fillRule="evenodd" />
        <path data-teil="aussenwand" d={pfad(aussenwand)} className="fill-foreground" fillRule="evenodd" />
        {/* Loggien: offen zur Fassade, mit Brüstung. */}
        {loggien.map((l, i) => {
          // Offen zu jeder Fassade, an der sie liegt (über Eck zu zweien): dort reicht sie durch die Aussenwand, mit Brüstung.
          const t = l.teile[0];
          const sd = l.offen ?? ['vorn'];
          const offen: Rechteck = { x0: t.x0 - (sd.includes('anfang') ? 0.4 : 0), y0: t.y0 - (sd.includes('hinten') ? 0.4 : 0), x1: t.x1 + (sd.includes('ende') ? 0.4 : 0), y1: t.y1 + (sd.includes('vorn') ? 0.4 : 0) };
          const kanten: [Punkt, Punkt][] = sd.map(x => (x === 'vorn' ? [[offen.x0, offen.y1], [offen.x1, offen.y1]] : x === 'hinten' ? [[offen.x0, offen.y0], [offen.x1, offen.y0]] : x === 'ende' ? [[offen.x1, offen.y0], [offen.x1, offen.y1]] : [[offen.x0, offen.y0], [offen.x0, offen.y1]]));
          return (
            <g key={i} data-teil="loggia">
              <path d={rechteckPfad(offen)} fill="hsl(var(--card))" />
              <path d={rechteckPfad(offen)} fill={`url(#${id}-schraffur)`} />
              {kanten.map(([p, q], j) => { const a = P(p), bb = P(q); return <line key={j} x1={r2(a[0])} y1={r2(a[1])} x2={r2(bb[0])} y2={r2(bb[1])} className="stroke-foreground" strokeWidth={1.25} />; })}
            </g>
          );
        })}
        {/* Fenster: die Leibung offen, zwei Glaslinien. */}
        <g data-teil="fenster">
          {raeume.flatMap(r => r.fenster).map((f, i) => <Fenster key={i} f={f} P={P} />)}
        </g>
        {/* Türen: Öffnung, Blatt, Schwenkbogen. */}
        <g data-teil="tueren">
          {geschoss.tueren.map((t, i) => <Tuere key={i} t={t} P={P} />)}
        </g>
        {/* Treppen und Lifte. */}
        {geschoss.kerne.map((c, i) => (
          <g key={i} data-teil="treppe" className="stroke-foreground" fill="none">
            {c.laeufe.map((l, j) => (
              <g key={j}>
                {l.stufen.map(([p, q], s) => { const a = P(p), z = P(q); return <line key={s} x1={r2(a[0])} y1={r2(a[1])} x2={r2(z[0])} y2={r2(z[1])} strokeWidth={0.6} />; })}
                <polyline points={l.lauflinie.map(p => P(p).map(r2).join(',')).join(' ')} strokeWidth={0.8} markerEnd={`url(#${id}-pfeil)`} />
              </g>
            ))}
            {c.lift && ((t: Rechteck) => { const a = P([t.x0, t.y0]), z = P([t.x1, t.y1]), q = P([t.x1, t.y0]), w = P([t.x0, t.y1]);
              return <g data-teil="lift" strokeWidth={0.7}><line x1={r2(a[0])} y1={r2(a[1])} x2={r2(z[0])} y2={r2(z[1])} /><line x1={r2(q[0])} y1={r2(q[1])} x2={r2(w[0])} y2={r2(w[1])} /></g>; })(c.lift.teile[0])}
          </g>
        ))}
        <defs>
          <marker id={`${id}-pfeil`} viewBox="0 0 6 6" refX="5" refY="3" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M0,0L6,3L0,6Z" className="fill-foreground" />
          </marker>
        </defs>
        {/* Ausstattung: Küchenzeile, Wanne, Dusche, WC (wie im Wettbewerbsplan, nur als Umriss). */}
        <g data-teil="ausstattung" className="stroke-foreground" fill="none" strokeWidth={0.6}>
          {raeume.map((r, i) => <Ausstattung key={i} r={r} P={P} tueren={geschoss.tueren} />)}
        </g>
        {/* Raumstempel. */}
        <g data-teil="stempel">
          {raeume.filter(r => r.art !== 'schacht' && r.art !== 'technik').map((r, i) => <Stempel key={i} r={r} P={P} />)}
        </g>
        {/* Wohnungsnummern im Wohnen. */}
        <g data-teil="wohnungen">
          {geschoss.wohnungen.map(w => {
            const wek = w.raeume.find(r => r.art === 'wohnen');
            if (!wek) return null;
            const t = groesstes(wek.teile);
            const mitte = P([(t.x0 + t.x1) / 2, (t.y0 + t.y1) / 2]);
            const text = `${w.nr.split(' ')[1]} · ${de(w.zimmer)} Zi`;
            return <text key={w.nr} x={r2(mitte[0])} y={r2(mitte[1] - 15)} textAnchor="middle" fontSize={SCHRIFT} fontWeight={600} className="fill-foreground" style={SAUM}>{text}</text>;
          })}
        </g>
        {/* Massketten: Länge und Tiefe aussen, die tragenden Achsen. */}
        <Massketten haus={haus} P={P} k={k} weg={{ hinten: -gy0, anfang: -gx0 }} />
        {/* Achsen nummeriert, wie im Werkplan: Kreis mit Ziffer über der Masskette. */}
        <g data-teil="achsen" className="stroke-foreground" strokeWidth={0.6}>
          {haus.achsen.map((x, i) => {
            const q = P([x, -44 / k + gy0]);
            return (
              <g key={i}>
                <circle cx={r2(q[0])} cy={r2(q[1])} r={7} fill="hsl(var(--card))" />
                <text x={r2(q[0])} y={r2(q[1] + 3.8)} textAnchor="middle" fontSize={SCHRIFT - 1} className="fill-foreground" stroke="none">{i + 1}</text>
              </g>
            );
          })}
        </g>
        {/* Treppe beschriftet: Steigungen × Steigung / Auftritt in cm. */}
        <g data-teil="treppe-text">
          {geschoss.kerne.map((c, i) => {
            const m = P([(c.rahmen.x0 + c.rahmen.x1) / 2 - (c.lift ? 1.4 : 0), c.rahmen.y0 + 0.65]);
            return <text key={i} x={r2(m[0])} y={r2(m[1])} textAnchor="middle" fontSize={SCHRIFT - 1} className="fill-foreground" style={SAUM}>{`${c.steigungen} × ${de(c.steigung * 100, 1)}/${de(c.auftritt * 100, 0)}`}</text>;
          })}
        </g>
        {/* Höhenkote des Bodens: ±0.00 ist der Boden des Erdgeschosses, in Meter über Meer. */}
        <text data-teil="kote" x={r2(RAND.l)} y={r2(hoeheBild - 2)} fontSize={SCHRIFT} className="fill-foreground">{kote(geschoss, haus)}</text>
        {/* Nordpfeil oben rechts, Massstab unten links. */}
        <g data-teil="nordpfeil" transform={`translate(${r2(breiteBild - 20)},${r2(hoeheBild - 21)}) rotate(${r2((nordBild * 180) / Math.PI + 90)})`}>
          <circle r={12} fill="hsl(var(--card))" className="stroke-foreground" strokeWidth={0.8} />
          <path d="M0,-10L4.5,6L0,2.5L-4.5,6Z" className="fill-foreground" />
        </g>
        <text x={r2(breiteBild - 38)} y={r2(hoeheBild - 17)} textAnchor="end" fontSize={SCHRIFT} fontWeight={600} className="fill-foreground">N</text>
        <g data-teil="massstab" className="stroke-foreground" strokeWidth={1.25} fill="none">
          <path d={`M${RAND.l},${r2(unten - 4)}v4h${r2(m * k)}v-4`} />
          <path d={`M${r2(RAND.l + (m / 2) * k)},${r2(unten)}v-3`} />
          <text x={r2(RAND.l + m * k + 5)} y={r2(unten)} fontSize={SCHRIFT} className="fill-foreground" stroke="none">{`${m} m · Wohnseite ${himmel(vorn)}`}</text>
        </g>
      </svg>
    </div>
  );
}

/** Kote des Bodens: «±0.00 = 450.00 m ü. M.» im Erdgeschoss, sonst «+3.00» (Rohbau, ohne Bodenaufbau). */
function kote(g: GrundrissDaten, haus: Haus): string {
  const eg = haus.koerper.geschosse.find(x => x.name === 'Erdgeschoss') ?? haus.koerper.geschosse[0];
  const d = g.geschoss.von - eg.von;
  const hoehe = g.geschoss.bis - g.geschoss.von;
  const boden = Math.abs(d) < 0.005 ? (haus.koerper.kote == null ? '±0.00' : `±0.00 = ${de(haus.koerper.kote + eg.von, 2)} m ü. M.`) : `${d > 0 ? '+' : '−'}${de(Math.abs(d), 2)}`;
  return `${boden} · Geschosshöhe ${de(hoehe, 2)} m`;
}

const groesstes = (teile: Rechteck[]) => teile.reduce((a, t) => ((t.x1 - t.x0) * (t.y1 - t.y0) > (a.x1 - a.x0) * (a.y1 - a.y0) ? t : a));

function Stempel({ r, P }: { r: Raum; P: (p: Punkt) => Punkt }) {
  // Im Treppenhaus steht der Stempel auf dem Vorplatz, nicht auf den Stufen.
  // Ohne Lift ist das Treppenhaus ein Rechteck: der Stempel steht auf dem Vorplatz vorn (1.60 m), nicht auf den Läufen.
  const t = r.art === 'treppenhaus' && r.teile[1] ? r.teile[1] : r.art === 'treppenhaus' ? { ...r.teile[0], y0: r.teile[0].y1 - 1.6 } : groesstes(r.teile);
  const a = P([t.x0, t.y0]), z = P([t.x1, t.y1]);
  const bw = Math.abs(z[0] - a[0]), bh = Math.abs(z[1] - a[1]);
  const mitte: Punkt = [(a[0] + z[0]) / 2, (a[1] + z[1]) / 2];
  const flaeche = `${de(r.m2)} m²`;
  const passt = (s: string) => s.length * ZEICHEN <= bw - 4;
  const name = passt(r.name) ? r.name : passt(KURZ[r.name] ?? '') ? KURZ[r.name] : null;
  if (r.art === 'lift') return null;
  if (bh < SCHRIFT + 2 || !passt(flaeche)) return null;
  const zwei = !!name && bh >= 2 * SCHRIFT + 6;
  return (
    <g>
      {zwei && <text x={r2(mitte[0])} y={r2(mitte[1] - 2)} textAnchor="middle" fontSize={SCHRIFT} className="fill-foreground">{name}</text>}
      <text x={r2(mitte[0])} y={r2(mitte[1] + (zwei ? SCHRIFT + 1 : 4))} textAnchor="middle" fontSize={SCHRIFT} className="fill-muted-foreground" style={{ fontVariantNumeric: 'tabular-nums' }}>
        {r.art === 'treppenhaus' && !zwei ? 'Treppe' : flaeche}
      </text>
    </g>
  );
}

function Fenster({ f, P }: { f: { a: Punkt; b: Punkt; seite: string; zu?: string }; P: (p: Punkt) => Punkt }) {
  // Die Leibung reicht durch die ganze Wand: aussen 0.40 m, zur Loggia 0.12 m. Nach aussen liegt die Wand auf der
  // Seite weg vom Raum; das zeigt die Seite des Fensters.
  const d = f.seite === 'loggia' ? 0.12 : 0.4;
  const s = f.seite === 'loggia' ? f.zu ?? 'vorn' : f.seite;
  const n: Punkt = s === 'hinten' ? [0, -d] : s === 'vorn' ? [0, d] : s === 'anfang' ? [-d, 0] : s === 'ende' ? [d, 0] : [0, d];
  const ecken: Punkt[] = [f.a, f.b, [f.b[0] + n[0], f.b[1] + n[1]], [f.a[0] + n[0], f.a[1] + n[1]]];
  const bild = ecken.map(P);
  const glas = (t: number) => { const p = P([f.a[0] + n[0] * t, f.a[1] + n[1] * t]), q = P([f.b[0] + n[0] * t, f.b[1] + n[1] * t]); return `M${r2(p[0])},${r2(p[1])}L${r2(q[0])},${r2(q[1])}`; };
  return (
    <g>
      <path d={`M${bild.map(p => p.map(r2).join(',')).join('L')}Z`} fill="hsl(var(--card))" />
      <path d={`${glas(0.38)}${glas(0.62)}`} className="stroke-foreground" strokeWidth={0.7} fill="none" />
      <path d={`M${r2(bild[0][0])},${r2(bild[0][1])}L${r2(bild[3][0])},${r2(bild[3][1])}M${r2(bild[1][0])},${r2(bild[1][1])}L${r2(bild[2][0])},${r2(bild[2][1])}`} className="stroke-foreground" strokeWidth={0.7} fill="none" />
    </g>
  );
}

function Tuere({ t, P }: { t: Tuer; P: (p: Punkt) => Punkt }) {
  const h = t.breite / 2;
  // Öffnung in der Wand (weiss), dann das Blatt vom Anschlag aus, quer zur Wand, und der Bogen.
  const [w0, w1] = t.wand;
  const oeffnung: Punkt[] = t.achse === 'x' ? [[t.bei - h, w0], [t.bei + h, w0], [t.bei + h, w1], [t.bei - h, w1]] : [[w0, t.bei - h], [w1, t.bei - h], [w1, t.bei + h], [w0, t.bei + h]];
  const o = oeffnung.map(P);
  const fl = `M${o.map(p => p.map(r2).join(',')).join('L')}Z`;
  if (t.ohneBlatt) return <path d={fl} fill="hsl(var(--card))" />;
  // Das Blatt schlägt nach `auf`; der Anschlag liegt an der Kante der Wand auf dieser Seite.
  const kante = t.auf > 0 ? w1 : w0;
  const angel: Punkt = t.achse === 'x' ? [t.bei - h, kante] : [kante, t.bei - h];
  const ende: Punkt = t.achse === 'x' ? [t.bei - h, kante + t.auf * t.breite] : [kante + t.auf * t.breite, t.bei - h];
  const zu: Punkt = t.achse === 'x' ? [t.bei + h, kante] : [kante, t.bei + h];
  const A = P(angel), E = P(ende), Z = P(zu);
  const rpx = Math.hypot(E[0] - A[0], E[1] - A[1]);
  // Drehsinn des Bogens: vom Blattende zur geschlossenen Lage, auf dem kürzeren Weg.
  const kreuz = (E[0] - A[0]) * (Z[1] - A[1]) - (E[1] - A[1]) * (Z[0] - A[0]);
  return (
    <g>
      <path d={fl} fill="hsl(var(--card))" />
      <line x1={r2(A[0])} y1={r2(A[1])} x2={r2(E[0])} y2={r2(E[1])} className="stroke-foreground" strokeWidth={1} />
      <path d={`M${r2(E[0])},${r2(E[1])}A${r2(rpx)},${r2(rpx)} 0 0 ${kreuz > 0 ? 1 : 0} ${r2(Z[0])},${r2(Z[1])}`} className="stroke-foreground" strokeWidth={0.5} strokeDasharray="2 2" fill="none" />
    </g>
  );
}

/** `weg`: so viele Meter liegt ein Sitzplatz vor der Rückseite und der Stirnseite am Anfang; die Ketten rücken darüber hinaus. */
function Massketten({ haus, P, k, weg }: { haus: Haus; P: (p: Punkt) => Punkt; k: number; weg: { hinten: number; anfang: number } }) {
  const L = haus.koerper.laenge, T = haus.koerper.tiefe;
  const kette = (punkte: number[], entlangX: boolean, abstandPx: number, key: string) => {
    // Entlang der Länge vor der Rückseite, entlang der Tiefe vor der Stirnseite am Anfang; Abstand in Bildpunkten.
    const d = abstandPx / k + (entlangX ? weg.hinten : weg.anfang);
    const p = (v: number): Punkt => (entlangX ? P([v, -d]) : P([-d, v]));
    const a = p(punkte[0]), z = p(punkte[punkte.length - 1]);
    const senkrecht = Math.abs(z[0] - a[0]) < Math.abs(z[1] - a[1]);
    return (
      <g key={key} className="stroke-foreground" strokeWidth={0.6}>
        <line x1={r2(a[0])} y1={r2(a[1])} x2={r2(z[0])} y2={r2(z[1])} />
        {punkte.map((v, i) => { const q = p(v); return <line key={`s${i}`} x1={r2(q[0] - 3)} y1={r2(q[1] + 3)} x2={r2(q[0] + 3)} y2={r2(q[1] - 3)} strokeWidth={1.2} />; })}
        {punkte.slice(1).map((v, i) => {
          const mass = v - punkte[i], text = de(mass, 2), m0 = p((v + punkte[i]) / 2);
          // Passt die Zahl nicht zwischen die Striche, bleibt sie weg: die Summe steht in der Kette darüber.
          if (text.length * ZEICHEN > mass * k - 2 && !senkrecht) return null;
          if (senkrecht && mass * k < SCHRIFT + 2) return null;
          if (senkrecht && text.length * ZEICHEN > mass * k - 2) return null;
          // Hochkant liegt die Zahl gedreht neben der Linie, wie im gedruckten Plan.
          return senkrecht
            ? <text key={`t${i}`} transform={`translate(${r2(m0[0] + 4)},${r2(m0[1])}) rotate(90)`} textAnchor="middle" fontSize={SCHRIFT - 1} className="fill-foreground" stroke="none" style={SAUM}>{text}</text>
            : <text key={`t${i}`} x={r2(m0[0])} y={r2(m0[1] - 4)} textAnchor="middle" fontSize={SCHRIFT - 1} className="fill-foreground" stroke="none" style={SAUM}>{text}</text>;
        })}
      </g>
    );
  };
  return (
    <g data-teil="massketten">
      {kette([0, ...haus.achsen.slice(1, -1), L], true, 10, 'achsen')}
      {kette([0, L], true, 26, 'laenge')}
      {kette([0, T], false, 12, 'tiefe')}
    </g>
  );
}

function Ausstattung({ r, P, tueren }: { r: Raum; P: (p: Punkt) => Punkt; tueren: Tuer[] }) {
  const rect = (x0: number, y0: number, x1: number, y1: number, key: string) => {
    const a = P([x0, y0]), b = P([x1, y1]);
    return <rect key={key} x={r2(Math.min(a[0], b[0]))} y={r2(Math.min(a[1], b[1]))} width={r2(Math.abs(b[0] - a[0]))} height={r2(Math.abs(b[1] - a[1]))} rx={0.5} />;
  };
  if (r.art === 'wohnen' && r.kuecheZone) {
    // Küchenzeile 0.62 m tief an der Rückwand der Küche.
    const z = r.kuecheZone;
    return r.kuecheAn === 'y1' ? rect(z.x0 + 0.05, z.y1 - 0.67, z.x1 - 0.05, z.y1 - 0.05, 'k') : rect(z.x0 + 0.05, z.y0 + 0.05, z.x1 - 0.05, z.y0 + 0.67, 'k');
  }
  if (r.art === 'bad' || r.art === 'dusche') {
    const t = r.teile[0];
    // Wanne oder Dusche an die Wand, in der keine Tür ist: liegt die Tür unten (y1), kommen sie nach oben.
    const tuerUnten = tueren.some(d => d.achse === 'x' && d.bei > t.x0 && d.bei < t.x1 && Math.abs(d.wand[0] - t.y1) < 0.02);
    const y = (oben: number, unten: number) => (tuerUnten ? [t.y0 + oben, t.y0 + unten] : [t.y1 - unten, t.y1 - oben]);
    const teile = [];
    const [w0, w1] = y(0.05, 0.8);
    if (r.art === 'bad') teile.push(rect(t.x1 - Math.min(1.75, t.x1 - t.x0 - 0.1), w0, t.x1 - 0.05, w1, 'w'));
    else { const [d0, d1] = y(0.05, 0.95); teile.push(rect(t.x1 - 0.95, d0, t.x1 - 0.05, d1, 'd')); }
    const wc = P([t.x0 + 0.35, tuerUnten ? t.y0 + 0.45 : t.y1 - 0.45]);
    teile.push(<circle key="c" cx={r2(wc[0])} cy={r2(wc[1])} r={2.6} />);
    return <g>{teile}</g>;
  }
  return null;
}
