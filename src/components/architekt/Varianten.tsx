import { useId, useState } from 'react';
import { Abschnitt } from '@/components/rahmen';
import { Bauprojekt } from '@/components/architekt/Bauprojekt';
import { Fassadenschnitt } from '@/components/architekt/Fassadenschnitt';
import { ansichten, ANSICHT_QUELLE, type Ansicht } from '@/lib/architekt/projekt/ansicht';
import { axonometrie } from '@/lib/architekt/projekt/axonometrie';
import type { Fassade, Szenario, SzenarienErgebnis, SzenarioId } from '@/lib/architekt/projekt/szenarien';
import { U_SOLL, WAND_QUELLE, wandDicke, type Wandaufbau, type WandArt } from '@/lib/architekt/projekt/wand';
import type { Gelaende } from '@/lib/architekt/projekt/ort';
import type { Variante } from '@/lib/architekt/typen';
import type { CalcWerte } from '@/lib/architekt/calc-werte';

/**
 * Die Tafel «Varianten» des Auitekts (Julian, 19. Dezember: «drei, vier Pläne
 * verschiedene ... zu verschiedenen Szenarien, auch die Aussenwand und wie das
 * Haus aussehen sollte»): oben der Vergleich, eine Variante empfohlen mit einem
 * Satz Grund, ein Tipp zeigt ihre Pläne. Darunter für die gewählte Variante das
 * Aussehen (Axonometrie und vier Ansichten), die Aussenwand im Detail und das
 * Bauprojekt mit Grundrissen. Die Seite rechnet nichts; alles kommt aus dem
 * Worker (plan.ts).
 */
const ETIKETT = 'text-[11px] uppercase tracking-wide text-muted-foreground';
const TAFEL = 'rounded-[3px] border bg-card';
const de = (n: number, s = 0) => n.toLocaleString('de-CH', { minimumFractionDigits: s, maximumFractionDigits: s });
const r2 = (n: number) => Math.round(n * 100) / 100;

const mio = (n: number) => `CHF ${de(n / 1e6, 2)} Mio.`;

/**
 * Die Varianten als Karten (19. Dezember, Julian nach cubarc.at): nebeneinander, auf dem Handy untereinander.
 * Je Karte Name, Geschosse, Wohnungen, HNF und, wo eine Kalkulation geladen ist, Marge und höchster Landpreis aus
 * CALC (calc-werte.ts, nie hier gerechnet). Ein Tipp wählt die Variante.
 */
export function VariantenKarten({ e, wahl, setWahl, geschosse, calc }: { e: SzenarienErgebnis; wahl: SzenarioId; setWahl: (w: SzenarioId) => void; geschosse: string; calc: CalcWerte | null }) {
  return (
    <div className="space-y-1.5">
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4" role="list" data-teil="varianten-karten">
        {e.szenarien.map(s => {
          const an = s.id === wahl;
          return (
            <li key={s.id} className="min-w-0">
              <button type="button" aria-pressed={an} onClick={() => setWahl(s.id)} data-szenario={s.id}
                className={`flex h-full min-h-11 w-full flex-col gap-2 rounded-[3px] border p-3 text-left ${an ? 'border-foreground bg-foreground/[0.06]' : 'bg-card hover:bg-foreground/[0.03]'}`}>
                <span className="min-w-0">
                  <span className={an ? 'font-semibold' : 'font-medium'}>{s.name}</span>
                  {s.id === e.empfohlen && <span className="text-muted-foreground"> · empfohlen</span>}
                  <span className="block text-xs text-muted-foreground">{s.mixText} Zimmer</span>
                </span>
                <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-sm tabular-nums">
                  <dt className="text-muted-foreground">Geschosse</dt><dd className="text-right">{geschosse}</dd>
                  <dt className="text-muted-foreground">Wohnungen</dt><dd className="text-right">{s.wohnungen}</dd>
                  <dt className="text-muted-foreground">HNF</dt><dd className="text-right font-medium">{de(s.hnf)} m²</dd>
                  <dt className="text-muted-foreground">Marge¹</dt><dd className="text-right" data-teil="marge">{calc?.marge != null ? mio(calc.marge) : <span className="text-muted-foreground">aus CALC laden</span>}</dd>
                  <dt className="text-muted-foreground">Land höchstens¹</dt><dd className="text-right" data-teil="land">{calc?.landHoechst != null ? mio(calc.landHoechst) : <span className="text-muted-foreground">aus CALC laden</span>}</dd>
                </dl>
                {s.rot.length > 0 && <span className="text-xs text-destructive">{s.rot.length} Regeln verletzt</span>}
                {s.gegen && <span className="text-xs text-muted-foreground">{s.gegen}</span>}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-muted-foreground">Geschosse, Wohnungen und HNF berechnet aus dem gezeichneten Projekt. ¹ {calc ? calc.herkunft : 'Nur aus einer gespeicherten Kalkulation in CALC übernommen, nie hier gerechnet: die Studie aus der Kalkulation in CALC öffnen.'}</p>
    </div>
  );
}

/** Schraffur der Fassade je Material: Putz glatt, Holz senkrecht, Klinker in Lagen. */
function Material({ id, art }: { id: string; art: WandArt }) {
  if (art === 'putz') return null;
  return (
    <pattern id={id} patternUnits="userSpaceOnUse" width={art === 'holz' ? 0.15 : 0.6} height={art === 'holz' ? 1 : 0.3}>
      {art === 'holz'
        ? <line x1="0.075" y1="0" x2="0.075" y2="1" stroke="hsl(var(--foreground) / 0.18)" strokeWidth="0.02" />
        : <><line x1="0" y1="0.3" x2="0.6" y2="0.3" stroke="hsl(var(--foreground) / 0.2)" strokeWidth="0.02" /><line x1="0.3" y1="0" x2="0.3" y2="0.3" stroke="hsl(var(--foreground) / 0.12)" strokeWidth="0.015" /></>}
    </pattern>
  );
}
const WAND_KURZ: Record<WandArt, string> = { putz: 'Putz', holz: 'Holz', klinker: 'Klinker' };
export const TON: Record<WandArt, string> = { putz: 'hsl(40 20% 92%)', holz: 'hsl(30 35% 72%)', klinker: 'hsl(12 35% 52%)' };
export const TON_DUNKEL: Record<WandArt, string> = { putz: 'hsl(40 8% 70%)', holz: 'hsl(30 25% 50%)', klinker: 'hsl(12 30% 40%)' };

export function AnsichtBild({ a, wand }: { a: Ansicht; wand: Wandaufbau }) {
  const id = useId().replace(/:/g, '');
  // Links und rechts Platz für Baum und Figur als Massstab; oben für die Krone.
  const x0 = -7.5, x1 = a.breite + 7.5, yo = -(Math.max(a.dach, a.dachform.art === 'sattel' ? a.dachform.first : 0, ...a.baeume.map(b => b.hoehe)) + 1.2), yu = -(a.unten - 1.5), yb = yu + 1.4;
  const Y = (z: number) => -z;
  const boden = `M${x0},${Y(a.gelaende[0])}L0,${Y(a.gelaende[0])}L${a.breite},${Y(a.gelaende[1])}L${x1},${Y(a.gelaende[1])}L${x1},${yu}L${x0},${yu}Z`;
  const fuell = wand.art === 'putz' ? 'transparent' : `url(#${id}-m)`;
  const rolle = [a.eingaenge.length ? 'Hauseingang' : '', a.loggien.length ? 'Loggien' : '', a.terrasse ? `Attika ${de(a.terrasse.rueck, 1)} m zurück` : ''].filter(Boolean).join(' · ');
  return (
    <figure className="min-w-0 space-y-1">
      <figcaption className={ETIKETT}>Ansicht {a.richtung}{rolle ? <span className="normal-case tracking-normal"> · {rolle}</span> : null}</figcaption>
      <svg viewBox={`${x0} ${yo} ${x1 - x0} ${yb - yo}`} className="block h-auto w-full" preserveAspectRatio="xMidYMax meet" style={{ maxHeight: '26rem' }} role="img" aria-label={`Ansicht ${a.richtung}, ${de(a.breite, 1)} m breit, Dachrand ${de(a.dach, 1)} m über dem Erdgeschoss`}>
        <defs>
          <Material id={`${id}-m`} art={wand.art} />
          <pattern id={`${id}-e`} patternUnits="userSpaceOnUse" width="0.6" height="0.6" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="0.6" stroke="hsl(var(--foreground) / 0.25)" strokeWidth="0.03" /></pattern>
        </defs>
        {a.geschosse.map(g => (
          <g key={g.name}>
            <rect x={r2(g.u0)} y={r2(Y(g.z1))} width={r2(g.u1 - g.u0)} height={r2(g.z1 - g.z0)} fill={TON[wand.art]} opacity={g.zurueck ? 0.55 : 1} data-zurueck={g.zurueck ? 'ja' : undefined} />
            <rect x={r2(g.u0)} y={r2(Y(g.z1))} width={r2(g.u1 - g.u0)} height={r2(g.z1 - g.z0)} fill={fuell} stroke="hsl(var(--foreground))" strokeWidth="0.05" />
            <line x1={r2(g.u0)} x2={r2(g.u1)} y1={r2(Y(g.z0 + 0.3))} y2={r2(Y(g.z0 + 0.3))} stroke="hsl(var(--foreground) / 0.35)" strokeWidth="0.03" />
          </g>
        ))}
        {a.loggien.map((l, i) => (
          <g key={`l${i}`}>
            <rect x={r2(l.u0)} y={r2(Y(l.z1))} width={r2(l.u1 - l.u0)} height={r2(l.z1 - l.z0)} fill="hsl(220 10% 24%)" />
            <line x1={r2(l.u0)} x2={r2(l.u1)} y1={r2(Y(l.gelaender))} y2={r2(Y(l.gelaender))} stroke="hsl(var(--card))" strokeWidth="0.06" />
            {Array.from({ length: Math.max(1, Math.floor((l.u1 - l.u0) / 0.12)) }, (_, j) => l.u0 + 0.12 * (j + 0.5)).filter(u => u < l.u1).map(u => <line key={u} x1={r2(u)} x2={r2(u)} y1={r2(Y(l.z0))} y2={r2(Y(l.gelaender))} stroke="hsl(var(--card) / 0.6)" strokeWidth="0.015" />)}
          </g>
        ))}
        {a.fenster.map((f, i) => {
          // Flügel: senkrechte Teilung, im ersten Flügel das Dreieck des Drehkipp-Beschlags (Spitze zur Bandseite).
          const n = a.fluegel[i], b = (f.u1 - f.u0) / n, st = a.storen[i];
          return (
            <g key={`f${i}`} data-teil="fenster">
              <rect x={r2(f.u0)} y={r2(Y(f.z1))} width={r2(f.u1 - f.u0)} height={r2(f.z1 - f.z0)} fill="hsl(210 20% 35%)" stroke="hsl(var(--foreground))" strokeWidth="0.03" />
              {Array.from({ length: n - 1 }, (_, j) => <line key={j} x1={r2(f.u0 + b * (j + 1))} x2={r2(f.u0 + b * (j + 1))} y1={r2(Y(f.z1))} y2={r2(Y(f.z0))} stroke="hsl(var(--card) / 0.8)" strokeWidth="0.04" />)}
              <path d={`M${r2(f.u0 + 0.05)},${r2(Y(f.z1) + 0.05)}L${r2(f.u0 + b - 0.05)},${r2(Y((f.z0 + f.z1) / 2))}L${r2(f.u0 + 0.05)},${r2(Y(f.z0) - 0.05)}`} fill="none" stroke="hsl(var(--card) / 0.5)" strokeWidth="0.02" />
              {/* Storenkasten im Sturz mit den Lamellen hochgezogen. */}
              {st && <rect data-teil="storen" x={r2(st.u0)} y={r2(Y(st.z1))} width={r2(st.u1 - st.u0)} height={r2(st.z1 - st.z0)} fill="hsl(var(--foreground) / 0.5)" />}
            </g>
          );
        })}
        {/* Untergeschoss unter dem Gelände: gestrichelt (verdeckt). */}
        {a.verdeckt.map((g, i) => <rect key={`v${i}`} data-teil="verdeckt" x={r2(g.u0)} y={r2(Y(g.z1))} width={r2(g.u1 - g.u0)} height={r2(g.z1 - g.z0)} fill="none" stroke="hsl(var(--foreground) / 0.7)" strokeWidth="0.04" strokeDasharray="0.3 0.2" />)}
        {/* Sockel im eigenen Ton, 0.30 m über dem Gelände und dessen Unterkante nach. */}
        <path data-teil="sockel" d={`M${a.sockel.map(([u, z]) => `${r2(u)},${r2(Y(z))}`).join('L')}Z`} fill="hsl(var(--foreground) / 0.28)" />
        {a.eingaenge.map((t, i) => (
          <g key={`t${i}`}>
            <rect x={r2(t.u0)} y={r2(Y(t.z1))} width={r2(t.u1 - t.u0)} height={r2(t.z1 - t.z0)} fill="hsl(25 25% 30%)" stroke="hsl(var(--foreground))" strokeWidth="0.04" />
            <rect x={r2(t.vordach.u0)} y={r2(Y(t.vordach.z1))} width={r2(t.vordach.u1 - t.vordach.u0)} height={r2(t.vordach.z1 - t.vordach.z0)} fill="hsl(var(--foreground))" />
          </g>
        ))}
        {a.terrasse && <g>
          <line x1={r2(a.terrasse.u0)} x2={r2(a.terrasse.u1)} y1={r2(Y(a.terrasse.z1))} y2={r2(Y(a.terrasse.z1))} stroke="hsl(var(--foreground))" strokeWidth="0.05" />
          {Array.from({ length: Math.floor((a.terrasse.u1 - a.terrasse.u0) / 1.5) + 1 }, (_, j) => a.terrasse!.u0 + 1.5 * j).map(u => <line key={u} x1={r2(u)} x2={r2(u)} y1={r2(Y(a.terrasse!.z0))} y2={r2(Y(a.terrasse!.z1))} stroke="hsl(var(--foreground) / 0.6)" strokeWidth="0.03" />)}
        </g>}
        {/* Gesims und Deckenbänder (sprache.ts): kräftige Linie an der Oberkante der Vollgeschosse. */}
        {a.gesimse.map(z => <rect key={`g${z}`} data-teil="gesims" x={-0.15} y={r2(Y(z) - 0.12)} width={r2(a.breite + 0.3)} height={0.24} fill="hsl(var(--foreground) / 0.55)" />)}
        {/* Geländer vor raumhohen Fenstern (1.00 m, BFU 2.003). */}
        {a.fenster.filter(f => f.raumhoch).map((f, i) => <line key={`rh${i}`} data-teil="gelaender" x1={r2(f.u0)} x2={r2(f.u1)} y1={r2(Y(f.z0 + 1.0))} y2={r2(Y(f.z0 + 1.0))} stroke="hsl(var(--card))" strokeWidth="0.05" />)}
        {a.dachform.art === 'sattel'
          ? <path data-teil="dach" d={a.dachform.giebel ? `M-0.4,${r2(Y(a.dach - 0.3))}L${r2(a.breite / 2)},${r2(Y(a.dachform.first))}L${r2(a.breite + 0.4)},${r2(Y(a.dach - 0.3))}Z` : `M-0.4,${r2(Y(a.dach - 0.3))}L${r2(a.breite + 0.4)},${r2(Y(a.dach - 0.3))}L${r2(a.breite + 0.4)},${r2(Y(a.dachform.first))}L-0.4,${r2(Y(a.dachform.first))}Z`} fill="hsl(10 25% 38%)" stroke="hsl(var(--foreground))" strokeWidth="0.06" />
          : <line x1={0} x2={r2(a.breite)} y1={r2(Y(a.dach))} y2={r2(Y(a.dach))} stroke="hsl(var(--foreground))" strokeWidth="0.12" />}
        <path d={boden} fill={`url(#${id}-e)`} />
        <path d={`M${x0},${Y(a.gelaende[0])}L0,${Y(a.gelaende[0])}L${a.breite},${Y(a.gelaende[1])}L${x1},${Y(a.gelaende[1])}`} fill="none" stroke="hsl(var(--foreground))" strokeWidth="0.08" />
        {/* Koten der Böden und des Dachrands rechts, relativ und in m ü. M. */}
        <g data-teil="koten">
          {a.koten.map(k => (
            <g key={k.z}>
              <path d={`M${r2(a.breite + 0.2)},${r2(Y(k.z))}h0.6l-0.25,-0.3h-0.1Z`} fill="hsl(var(--foreground))" />
              <text x={r2(a.breite + 0.9)} y={r2(Y(k.z) - 0.1)} fontSize="0.45" fill="hsl(var(--foreground))">{k.text}</text>
            </g>
          ))}
        </g>
        {/* Bäume und eine Figur als Massstab, dünn (dritte Strichstärke). */}
        <g data-teil="massstab-figuren" fill="none" stroke="hsl(var(--foreground) / 0.55)" strokeWidth="0.04">
          {a.baeume.map(b => {
            const gz = b.u < 0 ? a.gelaende[0] : a.gelaende[1];
            return <g key={b.u}><line x1={r2(b.u)} x2={r2(b.u)} y1={r2(Y(gz))} y2={r2(Y(gz + b.hoehe - b.krone * 1.4))} /><ellipse cx={r2(b.u)} cy={r2(Y(gz + b.hoehe - b.krone))} rx={r2(b.krone)} ry={r2(b.krone * 1.1)} /></g>;
          })}
          {(() => { const f = a.figur, gz = a.gelaende[0], h = f.hoehe; return <g data-teil="figur"><circle cx={r2(f.u)} cy={r2(Y(gz + h - 0.12))} r="0.12" /><path d={`M${r2(f.u)},${r2(Y(gz + h - 0.24))}V${r2(Y(gz + 0.85))}M${r2(f.u - 0.22)},${r2(Y(gz))}L${r2(f.u)},${r2(Y(gz + 0.85))}L${r2(f.u + 0.22)},${r2(Y(gz))}M${r2(f.u - 0.3)},${r2(Y(gz + 1.05))}L${r2(f.u)},${r2(Y(gz + 1.4))}L${r2(f.u + 0.3)},${r2(Y(gz + 1.05))}`} /></g>; })()}
        </g>
        {/* Massstab 5 m, unter dem Erdreich, nicht darin (Jury 19. Dezember) */}
        <g transform={`translate(${x0 + 0.3},${yu + 0.4})`}>
          <rect width="5" height="0.15" fill="hsl(var(--foreground))" />
          <text x="5.3" y="0.2" fontSize="0.55" fill="hsl(var(--muted-foreground))">5 m</text>
        </g>
      </svg>
    </figure>
  );
}

export function Axonometrie({ s, f: fa, grundstueck }: { s: Szenario; f: Fassade; grundstueck: Variante['baufeld']['grundstueck'] }) {
  const { flaechen, rahmen } = axonometrie(fa.projekt, fa.dicke, grundstueck);
  const [x0, y0, x1, y1] = rahmen, rand = 2;
  const fill = (art: string) => art === 'grundstueck' ? 'rgb(36 161 90 / 0.12)' : art === 'schatten' ? 'hsl(var(--foreground) / 0.16)' : art === 'laibung' ? TON_DUNKEL[fa.wand.art] : art === 'dach' ? 'hsl(var(--muted))' : art === 'wand' ? TON[fa.wand.art] : art === 'wandSchatten' ? TON_DUNKEL[fa.wand.art] : art === 'fenster' ? 'hsl(210 20% 35%)' : 'hsl(220 10% 24%)';
  return (
    <figure className="min-w-0 space-y-1">
      <figcaption className={ETIKETT}>Axonometrie von Südwesten · Schatten zur Mittagszeit, Grundstück</figcaption>
      <svg viewBox={`${x0 - rand} ${y0 - rand} ${x1 - x0 + 2 * rand} ${y1 - y0 + 2 * rand}`} className="block h-auto max-h-[420px] w-full" role="img" aria-label={`Axonometrie der Variante ${s.name}`}>
        {flaechen.map((f, i) => <path key={i} d={`M${f.punkte.map(p => p.map(r2).join(',')).join('L')}Z`} fill={fill(f.art)} stroke={f.art === 'schatten' ? 'none' : f.art === 'grundstueck' ? 'hsl(var(--foreground) / 0.5)' : 'hsl(var(--foreground) / 0.7)'} strokeDasharray={f.art === 'grundstueck' ? '0.8 0.3 0.15 0.3' : undefined} strokeWidth={f.art === 'fenster' ? 0.02 : 0.05} strokeLinejoin="round" data-art={f.art} />)}
      </svg>
    </figure>
  );
}

/** Der Wandaufbau als Horizontalschnitt 1:20, innen links, aussen rechts. */
export function WandDetail({ w, u }: { w: Wandaufbau; u: number }) {
  const id = useId().replace(/:/g, '');
  const d = wandDicke(w), H = 0.3;
  let x = 0;
  const lagen = w.schichten.map((s, i) => { const r = { ...s, x, nr: i + 1 }; x += s.dicke; return r; });
  const fuell = (n: string) => /beton/i.test(n) ? `url(#${id}-b)` : /wolle|dämm/i.test(n) ? `url(#${id}-d)` : /luft|hinterl/i.test(n) ? 'hsl(var(--card))' : /backstein|klinker/i.test(n) ? `url(#${id}-s)` : /holz/i.test(n) ? 'hsl(30 35% 72%)' : 'hsl(var(--foreground) / 0.15)';
  return (
    <div className="grid min-w-0 gap-3 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
      <figure className="min-w-0 space-y-1">
        <figcaption className={ETIKETT}>Wandaufbau 1:20 · innen links</figcaption>
        <svg viewBox={`-0.05 -0.08 ${d + 0.1} ${H + 0.2}`} className="block h-auto w-full max-w-[14rem]" role="img" aria-label={`${w.name}, ${de(d * 100)} cm, U-Wert ${de(u, 2)}`}>
          <defs>
            <pattern id={`${id}-b`} patternUnits="userSpaceOnUse" width="0.03" height="0.03" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="0.03" stroke="hsl(var(--foreground) / 0.5)" strokeWidth="0.004" /></pattern>
            <pattern id={`${id}-s`} patternUnits="userSpaceOnUse" width="0.02" height="0.02" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="0.02" stroke="hsl(var(--foreground) / 0.6)" strokeWidth="0.003" /></pattern>
            <pattern id={`${id}-d`} patternUnits="userSpaceOnUse" width="0.04" height="0.04"><path d="M0,0.02 Q0.01,0 0.02,0.02 T0.04,0.02" fill="none" stroke="hsl(var(--foreground) / 0.45)" strokeWidth="0.003" /></pattern>
          </defs>
          {lagen.map(l => (
            <g key={l.nr}>
              <rect x={r2(l.x * 1000) / 1000} y={0} width={l.dicke} height={H} fill={fuell(l.name)} stroke="hsl(var(--foreground))" strokeWidth="0.003" />
              <text x={l.x + l.dicke / 2} y={H + 0.05} fontSize="0.03" textAnchor="middle" fill="hsl(var(--foreground))">{l.nr}</text>
            </g>
          ))}
          <line x1="0" x2="0.1" y1="-0.04" y2="-0.04" stroke="hsl(var(--foreground))" strokeWidth="0.006" />
          <text x="0.11" y="-0.03" fontSize="0.028" fill="hsl(var(--foreground))">10 cm</text>
        </svg>
      </figure>
      <div className="min-w-0 space-y-1.5 text-sm">
        <p><span className="font-medium">{w.name}</span>, {de(d * 100)} cm. {w.ausdruck[0].toUpperCase() + w.ausdruck.slice(1)}.</p>
        <ol className="space-y-0.5 tabular-nums">
          {w.schichten.map((s, i) => <li key={s.name} className="flex gap-2"><span className="w-4 shrink-0 text-muted-foreground">{i + 1}</span><span className="min-w-0 flex-1">{s.name}</span><span>{de(s.dicke * 100, s.dicke * 100 % 1 ? 1 : 0)} cm</span></li>)}
        </ol>
        <p className="tabular-nums">U-Wert <span className="font-medium">{de(u, 2)} W/m²K</span> <span className="text-muted-foreground">· verlangt höchstens {de(U_SOLL, 2)}</span></p>
        <p className="text-xs text-muted-foreground">{WAND_QUELLE.uwert.text}. {WAND_QUELLE.lambda.text}.{w.annahme ? ` ${w.annahme}.` : ''}</p>
      </div>
    </div>
  );
}

export function Varianten({ ergebnis, variante, name, gelaende, calc = null }: { ergebnis: SzenarienErgebnis; variante: Variante; name: string; gelaende: Gelaende | null; calc?: CalcWerte | null }) {
  const [wahl, setWahl] = useState<SzenarioId>(ergebnis.empfohlen);
  const s = ergebnis.szenarien.find(x => x.id === wahl) ?? ergebnis.szenarien[0];
  const [hausNr, setHausNr] = useState(0);
  const [wandArt, setWandArt] = useState<WandArt | null>(null);
  const fa = s.fassaden.find(f => f.art === wandArt) ?? s.fassaden[0];
  const projekt = fa.projekt;
  const haus = projekt.haeuser[Math.min(hausNr, projekt.haeuser.length - 1)];
  const bilder = ansichten(haus, fa.dicke, gelaende);
  const n = ergebnis.szenarien.length;
  return (
    <>
      <Abschnitt titel="Projektvarianten" unter={`${n === 1 ? 'Eine Variante' : `${n} Varianten`} zur Volumenstudie «${variante.titel}» · ersetzt kein Baugesuch`}>
        <p className="text-[15px]">{ergebnis.grund}</p>
        <VariantenKarten e={ergebnis} wahl={s.id} setWahl={w => { setWahl(w); setHausNr(0); setWandArt(null); }} calc={calc}
          geschosse={`${variante.vollgeschosse}${variante.koerper.some(k => k.geschosse.some(g => g.art === 'attika')) ? ' + Attika' : ''}`} />
        {ergebnis.nichtErreicht.length > 0 && <p className="text-sm text-muted-foreground">Hier nicht erreichbar: {ergebnis.nichtErreicht.map(x => `«${x.name}» (${x.grund})`).join('; ')}.</p>}
        <p className="text-sm"><span className="font-medium">{s.name}:</span> {s.ziel}.</p>

        <div className={`${TAFEL} space-y-4 p-3 sm:p-4`}>
          <p className={ETIKETT}>Aussehen · {fa.wand.ausdruck}</p>
          <div className="flex flex-wrap gap-2 print:hidden" role="group" aria-label="Aussenwand">
            {s.fassaden.map(f => <button key={f.art} type="button" aria-pressed={f.art === fa.art} onClick={() => setWandArt(f.art)} className={`min-h-11 rounded-[3px] border px-3 text-left text-sm ${f.art === fa.art ? 'bg-foreground/[0.06] font-medium' : ''}`}>{WAND_KURZ[f.art]} <span className="font-normal text-muted-foreground tabular-nums">{de(f.hnf)} m²</span></button>)}
          </div>
          {haus.gestalt && <p className="text-sm" data-teil="haustyp"><span className="font-medium">{haus.gestalt.typName}{projekt.haeuser.length > 1 ? ` (${haus.name})` : ''}:</span> {haus.gestalt.grund}{projekt.sprache?.ausnahme ? ` ${projekt.sprache.ausnahme}` : ''} <span className="text-muted-foreground">Quellen: {haus.gestalt.quellen.map(q => q.text).join('; ')}.</span></p>}
          <Axonometrie s={s} f={fa} grundstueck={variante.baufeld.grundstueck} />
          {s.projekt.haeuser.length > 1 && (
            <div className="flex flex-wrap gap-2 print:hidden">
              {s.projekt.haeuser.map((h, i) => <button key={h.name} type="button" aria-pressed={i === hausNr} onClick={() => setHausNr(i)} className={`min-h-11 rounded-[3px] border px-3 text-sm ${i === hausNr ? 'bg-foreground/[0.06] font-medium' : ''}`}>{h.name}</button>)}
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {bilder.map(a => <AnsichtBild key={a.seite} a={a} wand={fa.wand} />)}
          </div>
          <p className="text-xs text-muted-foreground tabular-nums">Dachrand {de(bilder[0].dach, 1)} m über dem Erdgeschoss. Fenster, Loggien und Treppenhaus aus dem Grundriss. {ANSICHT_QUELLE.eingang}. {ANSICHT_QUELLE.gelaender}. {ANSICHT_QUELLE.annahme}. {ANSICHT_QUELLE.zeichnung}.</p>
        </div>

        <div className={`${TAFEL} space-y-3 p-3 sm:p-4`}>
          <p className={ETIKETT}>Aussenwand</p>
          <WandDetail w={fa.wand} u={fa.u} />
          <Fassadenschnitt w={fa.wand} geschosshoehe={(() => { const g = haus.koerper.geschosse.find(x => x.art === 'voll'); return g ? g.bis - g.von : 3; })()} geschosse={haus.koerper.geschosse.filter(x => x.art === 'voll').length} kote={haus.koerper.kote == null ? null : haus.koerper.kote + (haus.koerper.geschosse.find(x => x.name === 'Erdgeschoss')?.von ?? 0)} attika={haus.koerper.geschosse.some(x => x.art === 'attika')} />
          <p className="text-xs text-muted-foreground">Die Wand nimmt Fläche: {de(fa.projekt.flaechen.KF)} m² Konstruktionsfläche. Eine Holzrahmenwand (rund 35 bis 40 cm bei U 0.15, Annahme) gäbe etwas mehr Wohnfläche; über die Ziffer wird trotzdem nicht gebaut.</p>
        </div>
      </Abschnitt>
      <Bauprojekt key={`${s.id}-${fa.art}`} projekt={projekt} variante={variante} name={`${name} ${s.name}`} />
    </>
  );
}
