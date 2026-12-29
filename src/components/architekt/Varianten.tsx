import { useId, useState } from 'react';
import { Abschnitt } from '@/components/rahmen';
import { Bauprojekt } from '@/components/architekt/Bauprojekt';
import { WAND_KURZ } from '@/components/architekt/gezeigt';
import { huelleFrei, huelleSatz } from '@/lib/architekt/huelle-frei';
import { fassadenOptionen } from '@/lib/architekt/projekt/fassadenschnitt';
import { Fassadenschnitt } from '@/components/architekt/Fassadenschnitt';
import { ANSICHT_RAND, FLUEGEL, profilBei, ansichtenVon, dachUmriss, ANSICHT_QUELLE, type Ansicht, type AnsichtDachTeil } from '@/lib/architekt/projekt/ansicht';
import { DACH_QUELLE, VORDACH_DACH } from '@/lib/architekt/projekt/dach';
import { gruppenVon } from '@/lib/architekt/projekt/sprache';
import { axonometrie } from '@/lib/architekt/projekt/axonometrie';
import { erdBeschriftung } from '@/lib/architekt/projekt/gelaende-neu';
import type { Fassade, Szenario, SzenarienErgebnis, SzenarioId } from '@/lib/architekt/projekt/szenarien';
import { mauerKoerper } from '@/lib/architekt/projekt/stuetzmauer';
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
                  {(s.id === e.unterVorbehalt?.id || !!s.projekt.vorbehalt) && <span className="text-muted-foreground"> · unter Vorbehalt</span>}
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

/** Strich und Licht auf der Fassade: sie ist auf jedem Schirm hell, dunkel gestellt wären helle Linien darauf nicht zu sehen (25. Dezember). */
const TINTE = 'hsl(240 3% 10%)', HELL = 'hsl(0 0% 100%)', STAHL = 'hsl(220 5% 45%)';

/** Schraffur der Fassade je Material: Putz glatt, Holz senkrecht, Klinker in Lagen. */
function Material({ id, art }: { id: string; art: WandArt }) {
  if (art === 'putz') return null;
  return (
    <pattern id={id} patternUnits="userSpaceOnUse" width={art === 'holz' ? 0.15 : 0.6} height={art === 'holz' ? 1 : 0.3}>
      {art === 'holz'
        ? <line x1="0.075" y1="0" x2="0.075" y2="1" stroke="hsl(240 3% 10% / 0.18)" strokeWidth="0.02" />
        : <><line x1="0" y1="0.3" x2="0.6" y2="0.3" stroke="hsl(240 3% 10% / 0.2)" strokeWidth="0.02" /><line x1="0.3" y1="0" x2="0.3" y2="0.3" stroke="hsl(240 3% 10% / 0.12)" strokeWidth="0.015" /></>}
    </pattern>
  );
}
export const TON: Record<WandArt, string> = { putz: 'hsl(40 20% 92%)', holz: 'hsl(30 35% 72%)', klinker: 'hsl(12 35% 52%)' };
export const TON_DUNKEL: Record<WandArt, string> = { putz: 'hsl(40 8% 70%)', holz: 'hsl(30 25% 50%)', klinker: 'hsl(12 30% 40%)' };

/** Aussenumriss gestapelter Geschosse (u0, u1, z0, z1) als Pfad: links hinauf, rechts hinunter, ohne innere Kanten. */
function umrissPfad(gs: { u0: number; u1: number; z0: number; z1: number }[], Y: (z: number) => number): string {
  const s = [...gs].sort((a, b) => a.z0 - b.z0);
  if (!s.length) return '';
  const links = s.flatMap(g => [[g.u0, g.z0], [g.u0, g.z1]]);
  const rechts = [...s].reverse().flatMap(g => [[g.u1, g.z1], [g.u1, g.z0]]);
  return `M${[...links, ...rechts].map(([u, z]) => `${r2(u)},${r2(Y(z))}`).join('L')}Z`;
}

/**
 * Eine Fassade: Geschosse als ein Körper, Loggien, Fenster mit Leibung, Bank und Storen oder Läden, Sockel, Haustür
 * mit Vordach, Terrasse und Gesimse. Beim Flachdach auch der Dachrand; das Schrägdach zeichnet die Ansicht darüber.
 */
function FassadeBild({ a, wand, id, schraeg }: { a: Ansicht; wand: Wandaufbau; id: string; schraeg: boolean }) {
  const Y = (z: number) => -z;
  // Die Wand des untersten Geschosses reicht mit ihrem Fundament unter das Gelände; das Erdreich deckt, was darin steckt.
  const unterstes = Math.min(...a.geschosse.map(g => g.z0)), fuss = a.fuss;
  const geschosse = a.geschosse.map(g => (g.z0 <= unterstes + 0.01 ? { ...g, z0: fuss } : g));
  // Der Sockel reicht mit der Wand hinunter, seine Oberkante bleibt.
  const sockel = [[0, Math.min(fuss, a.sockel[0][1])], [a.breite, Math.min(fuss, a.sockel[1][1])], ...a.sockel.slice(2)] as [number, number][];
  const fuell = wand.art === 'putz' ? 'transparent' : `url(#${id}-m)`;
  return (
    <g data-teil="fassade">
      {/* Fassade als ein Körper (Julian 24. Dezember: «Fassade aus drei Kisten»): Fläche je Geschoss ohne Rahmen, Umriss
          nur aussen; die Geschosse trennt höchstens ein feines Gesims, kein dunkles Deckenband. */}
      {geschosse.map(g => (
        <g key={g.name} data-teil="geschoss">
          {g.zurueck && <rect x={r2(g.u0)} y={r2(Y(g.z1))} width={r2(g.u1 - g.u0)} height={r2(g.z1 - g.z0)} fill={HELL} />}
          <rect x={r2(g.u0)} y={r2(Y(g.z1))} width={r2(g.u1 - g.u0)} height={r2(g.z1 - g.z0)} fill={TON[wand.art]} opacity={g.zurueck ? 0.55 : 1} data-zurueck={g.zurueck ? 'ja' : undefined} />
          <rect x={r2(g.u0)} y={r2(Y(g.z1))} width={r2(g.u1 - g.u0)} height={r2(g.z1 - g.z0)} fill={fuell} />
        </g>
      ))}
      <path data-teil="umriss" d={umrissPfad(geschosse.filter(g => !g.zurueck), Y)} fill="none" stroke={TINTE} strokeWidth="0.06" strokeLinejoin="miter" />
      {a.geschosse.filter(g => g.zurueck).map(g => <rect key={`z${g.name}`} x={r2(g.u0)} y={r2(Y(g.z1))} width={r2(g.u1 - g.u0)} height={r2(g.z1 - g.z0)} fill="none" stroke="hsl(240 3% 10% / 0.6)" strokeWidth="0.04" />)}
      {/* Sockel im eigenen Ton, waagrecht am Haus mit Keller, sonst 0.30 m über dem Gelände; unter Fenstern und Türen. */}
      <path data-teil="sockel" d={`M${sockel.map(([u, z]) => `${r2(u)},${r2(Y(z))}`).join('L')}Z`} fill="hsl(20 6% 12% / 0.28)" />
      {a.loggien.map((l, i) => (
        <g key={`l${i}`}>
          <rect x={r2(l.u0)} y={r2(Y(l.z1))} width={r2(l.u1 - l.u0)} height={r2(l.z1 - l.z0)} fill="hsl(220 10% 24%)" />
          {l.glas && <rect data-teil="loggiaglas" x={r2(l.glas.u0)} y={r2(Y(l.glas.z1))} width={r2(l.glas.u1 - l.glas.u0)} height={r2(l.glas.z1 - l.glas.z0)} fill="hsl(210 18% 38%)" stroke="hsl(0 0% 100% / 0.6)" strokeWidth="0.05" />}
          <line x1={r2(l.u0)} x2={r2(l.u1)} y1={r2(Y(l.gelaender))} y2={r2(Y(l.gelaender))} stroke={HELL} strokeWidth="0.06" />
          {Array.from({ length: Math.max(1, Math.floor((l.u1 - l.u0) / 0.12)) }, (_, j) => l.u0 + 0.12 * (j + 0.5)).filter(u => u < l.u1).map(u => <line key={u} x1={r2(u)} x2={r2(u)} y1={r2(Y(l.z0))} y2={r2(Y(l.gelaender))} stroke="hsl(0 0% 100% / 0.6)" strokeWidth="0.015" />)}
        </g>
      ))}
      {a.fenster.map((f, i) => {
        // Leibung (Schatten oben und links, 12 cm tief), Rahmen, Flügel mit Drehkipp-Dreieck, Fensterbank aus Blech.
        // Überall Lamellenstoren im Sturz, nirgends Läden: vorher bekamen sie nur Fenster unter 1.60 m Breite, in Kloten eine
        // einzige Reihe am ganzen Haus (24. Dezember).
        const n = a.fluegel[i], b = (f.u1 - f.u0) / n, st = a.storen[i], w = f.u1 - f.u0;
        return (
          <g key={`f${i}`} data-teil="fenster">
            <rect x={r2(f.u0)} y={r2(Y(f.z1))} width={r2(w)} height={r2(f.z1 - f.z0)} fill="hsl(210 18% 30%)" stroke={TINTE} strokeWidth="0.025" />
            <path data-teil="leibung" d={`M${r2(f.u0)},${r2(Y(f.z1))}h${r2(w)}v0.12h${r2(-(w - 0.12))}v${r2(f.z1 - f.z0 - 0.12)}h-0.12Z`} fill="hsl(240 3% 10% / 0.35)" />
            <rect x={r2(f.u0 + 0.12)} y={r2(Y(f.z1) + 0.12)} width={r2(w - 0.17)} height={r2(f.z1 - f.z0 - 0.17)} fill="none" stroke="hsl(0 0% 100% / 0.85)" strokeWidth="0.05" />
            {Array.from({ length: n - 1 }, (_, j) => <line key={j} x1={r2(f.u0 + b * (j + 1))} x2={r2(f.u0 + b * (j + 1))} y1={r2(Y(f.z1) + 0.12)} y2={r2(Y(f.z0))} stroke="hsl(0 0% 100% / 0.85)" strokeWidth="0.05" />)}
            <path d={`M${r2(f.u0 + 0.17)},${r2(Y(f.z1) + 0.17)}L${r2(f.u0 + b - 0.05)},${r2(Y((f.z0 + f.z1) / 2))}L${r2(f.u0 + 0.17)},${r2(Y(f.z0) - 0.05)}`} fill="none" stroke="hsl(0 0% 100% / 0.45)" strokeWidth="0.015" />
            {!f.raumhoch && <rect data-teil="bank" x={r2(f.u0 - 0.04)} y={r2(Y(f.z0))} width={r2(w + 0.08)} height={0.06} fill="hsl(240 3% 10% / 0.75)" />}
            {/* Storenkasten im Sturz, unter Putz: nur eine feine Fuge mit dem Lamellenpaket (keine Läden). */}
            {st && <rect data-teil="storen" x={r2(st.u0)} y={r2(Y(st.z1))} width={r2(st.u1 - st.u0)} height={r2(st.z1 - st.z0)} fill="hsl(240 3% 10% / 0.22)" stroke="hsl(240 3% 10% / 0.45)" strokeWidth="0.015" />}
          </g>
        );
      })}
      {/* Untergeschoss unter dem Gelände: gestrichelt über dem Erdreich (AnsichtBild). */}
      {(a.kellerfenster ?? []).map((f, i) => <rect key={`k${i}`} data-teil="kellerfenster" x={r2(f.u0)} y={r2(Y(f.z1))} width={r2(f.u1 - f.u0)} height={r2(f.z1 - f.z0)} fill="hsl(210 18% 30%)" stroke={TINTE} strokeWidth="0.025" />)}
      {/* Aussentreppe vor der Haustür am Hang: Block bis aufs Gelände, Stufen als Linien. */}
      {(a.treppen ?? []).map((t, i) => (
        <g key={`tr${i}`} data-teil="aussentreppe">
          <rect x={r2(t.u0)} y={r2(Y(t.z1))} width={r2(t.u1 - t.u0)} height={r2(t.z1 - t.z0)} fill="hsl(240 3% 10% / 0.18)" stroke={TINTE} strokeWidth="0.03" />
          {Array.from({ length: t.stufen - 1 }, (_, j) => t.z1 - ((j + 1) * (t.z1 - t.z0)) / t.stufen).map(z => <line key={z} x1={r2(t.u0)} x2={r2(t.u1)} y1={r2(Y(z))} y2={r2(Y(z))} stroke="hsl(240 3% 10% / 0.6)" strokeWidth="0.02" />)}
        </g>
      ))}
      {a.eingaenge.map((t, i) => (
        <g key={`t${i}`} data-teil="eingang">
          <rect x={r2(t.u0)} y={r2(Y(t.z1))} width={r2(t.u1 - t.u0)} height={r2(t.z1 - t.z0)} fill="hsl(25 25% 30%)" stroke={TINTE} strokeWidth="0.04" />
          <rect data-teil="vordach" x={r2(t.vordach.u0)} y={r2(Y(t.vordach.z1))} width={r2(t.vordach.u1 - t.vordach.u0)} height={r2(t.vordach.z1 - t.vordach.z0)} fill={TINTE} />
        </g>
      ))}
      {/* Treppenhausaufbau über dem Rücksprung des Attikas: an der Rückseite in der Flucht, von der Stirn gesehen dahinter. */}
      {(a.aufbauten ?? []).map((t, i) => (
        <g key={`au${i}`} data-teil="aufbau">
          <rect x={r2(t.u0)} y={r2(Y(t.z1))} width={r2(t.u1 - t.u0)} height={r2(t.z1 - t.z0)} fill={HELL} />
          <rect x={r2(t.u0)} y={r2(Y(t.z1))} width={r2(t.u1 - t.u0)} height={r2(t.z1 - t.z0)} fill={TON[wand.art]} opacity={t.dahinter ? 0.7 : 1} stroke={TINTE} strokeWidth="0.04" />
          <rect x={r2(t.u0 - 0.05)} y={r2(Y(t.z1 + 0.3))} width={r2(t.u1 - t.u0 + 0.1)} height={0.3} fill={TON[wand.art]} stroke={TINTE} strokeWidth="0.04" />
        </g>
      ))}
      {/* Gesims (sprache.ts): feines Profil, 8 cm, 6 cm vorstehend, mit Schattenlinie darunter. */}
      {a.gesimse.map(z => <g key={`g${z}`} data-teil="gesims"><rect x={-0.06} y={r2(Y(z) - 0.04)} width={r2(a.breite + 0.12)} height={0.08} fill={TON[wand.art]} stroke="hsl(240 3% 10% / 0.6)" strokeWidth="0.015" /><line x1={-0.06} x2={r2(a.breite + 0.06)} y1={r2(Y(z) + 0.06)} y2={r2(Y(z) + 0.06)} stroke="hsl(240 3% 10% / 0.18)" strokeWidth="0.04" /></g>)}
      {/* Geländer vor raumhohen Fenstern ohne Balkon oder Boden davor (1.00 m, BFU 2.003). */}
      {a.fenster.filter(f => f.mitGelaender).map((f, i) => <GelaenderBild key={`rh${i}`} u0={f.u0} u1={f.u1} z0={f.z0} z1={f.z0 + 1} hell />)}
      {(a.sitzplaetze ?? []).map((p, i) => { const g = Math.min(p.z0, profilBei(a, p.u0), profilBei(a, p.u1)); return <rect key={`sp${i}`} data-teil="sitzplatz" x={r2(p.u0)} y={r2(Y(p.z1))} width={r2(p.u1 - p.u0)} height={r2(p.z1 - g)} fill="hsl(35 18% 62%)" stroke={TINTE} strokeWidth="0.03" />; })}
      {/* Dachrand: Brüstung im Ton der Fassade mit Blechabdeckung, je Geschoss, auf dem Dach liegt (ansicht.ts). */}
      {!schraeg && a.dachform.art !== 'sattel' && (a.dachraender ?? [{ u0: 0, u1: a.breite, z0: a.dach - 0.3, z1: a.dach }]).map((d, i) => (
        <g key={`dr${i}`} data-teil="dachrand">
          <rect x={r2(d.u0)} y={r2(Y(d.z1))} width={r2(d.u1 - d.u0)} height={r2(d.z1 - d.z0)} fill={TON[wand.art]} stroke={TINTE} strokeWidth="0.04" />
          <rect x={r2(d.u0 - 0.05)} y={r2(Y(d.z1))} width={r2(d.u1 - d.u0 + 0.1)} height={0.08} fill="hsl(240 3% 10% / 0.8)" />
        </g>
      ))}
      {(a.gelaender ?? []).map((t, i) => (
        <g key={`sg${i}`} data-teil="gelaender">
          <line x1={r2(t.u0)} x2={r2(t.u1)} y1={r2(Y(t.z1))} y2={r2(Y(t.z1))} stroke={STAHL} strokeWidth="0.06" />
          {[t.u0, ...Array.from({ length: Math.floor((t.u1 - t.u0) / 1.5) }, (_, j) => t.u0 + 1.5 * (j + 1)).filter(u => u < t.u1 - 0.2), t.u1].map(u => <line key={u} x1={r2(u)} x2={r2(u)} y1={r2(Y(t.z0))} y2={r2(Y(t.z1))} stroke={STAHL} strokeWidth="0.035" />)}
        </g>
      ))}
    </g>
  );
}

/** Staketengeländer: Handlauf und Stäbe alle 0.12 m. */
function GelaenderBild({ u0, u1, z0, z1, hell = false, frei = false }: { u0: number; u1: number; z0: number; z1: number; hell?: boolean; /** Es steht vor dem Himmel, nicht vor der Fassade. */ frei?: boolean }) {
  const f = hell ? HELL : frei ? STAHL : TINTE, n = Math.max(1, Math.round((u1 - u0) / 0.12));
  return <g data-teil="gelaender"><line x1={r2(u0)} x2={r2(u1)} y1={r2(-z1)} y2={r2(-z1)} stroke={f} strokeWidth="0.06" /><path d={Array.from({ length: n + 1 }, (_, j) => `M${r2(u0 + ((u1 - u0) * j) / n)},${r2(-z0)}V${r2(-z1)}`).join('')} stroke={f} strokeOpacity="0.7" strokeWidth="0.02" fill="none" /></g>;
}

/** Die Balkone einer Fassade, vor allem anderen (sie liegen bis 2.00 m davor): Platte und Geländer; von der Seite neben der Fassade. */
function BalkoneBild({ a }: { a: Ansicht }) {
  return <g>{(a.balkone ?? []).map((b, i) => (
    <g key={i} data-teil="balkon" data-profil={b.profil ? 'ja' : undefined}>
      <rect x={r2(b.u0)} y={r2(-b.z1)} width={r2(b.u1 - b.u0)} height={r2(b.z1 - b.z0)} fill="hsl(30 4% 72%)" stroke={TINTE} strokeWidth="0.035" />
      <GelaenderBild u0={b.u0} u1={b.u1} z0={b.z1} z1={b.gelaender} frei={b.profil} />
    </g>
  ))}</g>;
}

/** Eine Fläche des Schrägdachs aus dem Dachmodell (dach.ts): Ziegel, Giebel aus Mauerwerk, Lukarne oder Kamin. */
function DachTeilBild({ t, wand, id }: { t: AnsichtDachTeil; wand: Wandaufbau; id: string }) {
  const Y = (z: number) => -z;
  const d = `M${t.punkte.map(([u, z]) => `${r2(u)},${r2(Y(z))}`).join('L')}Z`;
  const linie = (k: [[number, number], [number, number]], w: number, farbe: string, verl = 0) => {
    const [[u0, z0], [u1, z1]] = k, l = Math.hypot(u1 - u0, z1 - z0) || 1, du = ((u1 - u0) / l) * verl, dz = ((z1 - z0) / l) * verl;
    return `M${r2(u0 - du)},${r2(Y(z0 - dz))}L${r2(u1 + du)},${r2(Y(z1 + dz))}`;
  };
  if (t.art === 'ziegel') return (
    <g>
      <path d={d} data-teil="dachflaeche" fill={`url(#${id}-z)`} stroke={TINTE} strokeWidth="0.05" strokeLinejoin="round" />
      {/* Traufe: Stirnbrett 18 cm unter der Dachfläche. */}
      {t.traufen.map((k, i) => <path key={i} data-teil="traufe" d={linie(k, 0.16, '')} stroke="hsl(10 30% 22%)" strokeWidth="0.16" strokeLinecap="butt" fill="none" />)}
    </g>
  );
  if (t.art === 'giebel') return (
    <g>
      {/* Ohne Strich an der Unterkante: die Giebelwand ist eine Mauer vom Boden bis zum First. */}
      <path d={d} data-teil="giebelwand" fill={TON[wand.art]} stroke={TON[wand.art]} strokeWidth="0.1" strokeLinejoin="round" />
      {wand.art !== 'putz' && <path d={d} fill={`url(#${id}-m)`} />}
      {/* Am Giebel ist das Dreieck Mauer, nicht Dach (Jury 24. Dezember); der Ortgang darüber: OrtgangBild. */}
    </g>
  );
  // Dacheinschnitt: die Öffnung dunkel, darin Rückwand und Glastür; die Brüstung ist das Dach selbst.
  if (t.art.startsWith('einschnitt')) return <path d={d} data-teil={t.art === 'einschnitt' ? 'dacheinschnitt' : t.art === 'einschnittGlas' ? 'einschnittglas' : 'einschnittwand'} fill={t.art === 'einschnitt' ? 'hsl(220 10% 24%)' : t.art === 'einschnittGlas' ? 'hsl(210 18% 30%)' : TON_DUNKEL[wand.art]} stroke={t.art === 'einschnittGlas' ? 'hsl(0 0% 100% / 0.85)' : TINTE} strokeWidth={t.art === 'einschnittGlas' ? 0.06 : 0.03} strokeLinejoin="round" />;
  // Glas des Dachgeschosses, im Giebel und in der Dachfläche: Rahmen, Pfosten alle 1.20 m und Bank wie an der Fassade.
  if (t.art === 'giebelLoggia') {
    // Loggia im Giebel: offen bis zum Boden, mit Geländer, wie die Loggien der Fassade darunter.
    const us = t.punkte.map(q => q[0]), zs = t.punkte.map(q => q[1]), u0 = Math.min(...us), u1 = Math.max(...us), z0 = Math.min(...zs), z1 = Math.max(...zs);
    return <g data-teil="giebelloggia"><path d={d} fill="hsl(220 10% 24%)" stroke={TINTE} strokeWidth="0.03" />{u1 - u0 > 0.3 && <>{t.glas && <rect data-teil="giebelloggiaglas" x={r2(t.glas.u0)} y={r2(Y(t.glas.z1))} width={r2(t.glas.u1 - t.glas.u0)} height={r2(t.glas.z1 - t.glas.z0)} fill="hsl(210 18% 38%)" stroke="hsl(0 0% 100% / 0.6)" strokeWidth="0.05" />}<GelaenderBild u0={u0} u1={u1} z0={z0} z1={z0 + 1} hell /></>}</g>;
  }
  if (t.art === 'giebelFenster' || t.art === 'dachFenster') {
    const us = t.punkte.map(q => q[0]), zs = t.punkte.map(q => q[1]), u0 = Math.min(...us), u1 = Math.max(...us), z0 = Math.min(...zs), z1 = Math.max(...zs), w = u1 - u0;
    const n = Math.max(1, Math.ceil(w / FLUEGEL - 1e-9));
    return (
      <g data-teil={t.art === 'giebelFenster' ? 'giebelfenster' : 'dachfenster'}>
        <rect x={r2(u0)} y={r2(Y(z1))} width={r2(w)} height={r2(z1 - z0)} fill="hsl(210 18% 30%)" stroke={TINTE} strokeWidth="0.03" />
        {w > 0.3 && <rect x={r2(u0 + 0.08)} y={r2(Y(z1) + 0.08)} width={r2(w - 0.16)} height={r2(z1 - z0 - 0.16)} fill="none" stroke="hsl(0 0% 100% / 0.85)" strokeWidth="0.05" />}
        {Array.from({ length: n - 1 }, (_, j) => u0 + (w * (j + 1)) / n).map(u => <line key={u} x1={r2(u)} x2={r2(u)} y1={r2(Y(z1) + 0.08)} y2={r2(Y(z0) - 0.08)} stroke="hsl(0 0% 100% / 0.85)" strokeWidth="0.05" />)}
        {t.art === 'giebelFenster' && z1 - z0 > 1.9 && <line data-teil="gelaender" x1={r2(u0)} x2={r2(u1)} y1={r2(Y(z0 + 1))} y2={r2(Y(z0 + 1))} stroke={HELL} strokeWidth="0.05" />}
      </g>
    );
  }
  // Die Lukarne ist ein eigener Körper, ganz in Blech: von der Seite stand sonst ein Kasten mit rotem Band neben dem
  // Giebel, wie ein zweites Dach (24. Dezember, Kloten).
  const fill = t.art === 'lukarneDach' || t.art === 'aufbauDach' ? 'hsl(210 7% 40%)' : t.art === 'lukarneWand' || t.art === 'aufbau' ? 'hsl(210 7% 62%)' : t.art === 'lukarneFenster' ? 'hsl(210 18% 30%)' : 'hsl(var(--muted-foreground))';
  return <path d={d} data-teil={t.art === 'kamin' ? 'kamin' : t.art.startsWith('aufbau') ? 'schachtkopf' : 'lukarne'} fill={fill} stroke={t.art === 'lukarneFenster' ? 'hsl(0 0% 100% / 0.85)' : TINTE} strokeWidth="0.03" strokeLinejoin="round" />;
}

/** Der Ortgang über einem Giebel, 0.40 m vor der Fassade: er steht vor jedem Dach, das seitlich an ihn stösst. */
function OrtgangBild({ t }: { t: AnsichtDachTeil }) {
  return <g>{(t.giebelKanten ?? []).map(([[u0, z0], [u1, z1]], i) => {
    const l = Math.hypot(u1 - u0, z1 - z0) || 1, du = ((u1 - u0) / l) * VORDACH_DACH, dz = ((z1 - z0) / l) * VORDACH_DACH;
    return <path key={i} data-teil="ortgang" d={`M${r2(u0 - du)},${r2(-(z0 - dz))}L${r2(u1 + du)},${r2(-(z1 + dz))}`} stroke="hsl(10 30% 22%)" strokeWidth="0.18" fill="none" />;
  })}</g>;
}

/** Von der Seite gesehen hat eine Öffnung im Giebel keine Breite: sie steht nicht in der Legende. */
const breitGenug = (t: AnsichtDachTeil) => Math.max(...t.punkte.map(q => q[0])) - Math.min(...t.punkte.map(q => q[0])) > 0.3;

/** Koten der Ansicht je Bildbreite: auf dem Handy (unter 640 px) nur die Höhe über ±0.00 und grösser, sonst mit m ü. M. */
export const KOTEN_BILD = [{ art: 'schmal', klasse: 'sm:hidden', anteil: 0.031, zeichen: 13, /** Masse der Erdarbeit im Vergleich zu den Koten: auf dem Handy gleich gross, 0.8 wären dort 8 px (neunte Abnahme). */ erde: 1 }, { art: 'breit', klasse: 'hidden sm:inline', anteil: 0.0185, zeichen: 23, erde: 0.8 }] as const;

/**
 * Wo die Koten stehen: jede auf ihrer Höhe, untereinander mindestens `h` auseinander und nie auf der Geländelinie (von
 * `gMin` bis `gMax` hinter dem Text); was ausweichen muss, bekommt eine Linie zu seiner Höhe.
 */
export function kotenLage(zs: number[], h: number, gMin: number, gMax: number): number[] {
  const s = [...zs].sort((a, b) => a - b), m = (gMin + gMax) / 2;
  const auf = new Map<number, number>();
  const unter = gMax + 0.6 * h, ueber = gMin - 0.6 * h;
  let z0 = -Infinity;
  for (const z of s.filter(z => z >= m)) { z0 = Math.max(z, unter, z0 + h); auf.set(z, z0); }
  z0 = Infinity;
  for (const z of s.filter(z => z < m).reverse()) { z0 = Math.min(z, ueber, z0 - h); auf.set(z, z0); }
  return zs.map(z => auf.get(z)!);
}

export function AnsichtBild({ a, wand }: { a: Ansicht; wand: Wandaufbau }) {
  const id = useId().replace(/:/g, '');
  const nebenan = a.nebenan ?? [];
  const schraeg = !!a.dachTeile?.length;
  // Die ganze Figur: von der linksten bis zur rechtesten Fassade; Platz für Baum und Figur als Massstab, oben für die Krone.
  const links = Math.min(0, ...nebenan.map(n => n.du)), rechts = Math.max(a.breite, ...nebenan.map(n => n.du + n.a.breite));
  // Der höchste Punkt aller Teile der Figur: beim Flachdach stand das Attika des hinteren Hauses über dem Bildrand.
  const dachOben = Math.max(...[a, ...nebenan.map(n => n.a)].flatMap(b => [b.dach, b.dachform.art === 'sattel' ? b.dachform.first : 0, ...(b.dachraender ?? []).map(d => d.z1)]), ...(a.dachTeile ?? []).flatMap(t => t.punkte.map(q => q[1])));
  // Rechts neben Haus, Vordach und Balkon die Koten; das Bild ist so breit, dass die längste hineinpasst.
  const kx = Math.max(rechts, ...[{ du: 0, b: a }, ...nebenan.map(n => ({ du: n.du, b: n.a }))].flatMap(n => (n.b.balkone ?? []).map(b => n.du + b.u1))) + (schraeg ? VORDACH_DACH : 0) + 0.25;
  // Die Schrift folgt der Bildbreite; ein hohes, schmales Haus füllt das Bild in der Höhe (26rem auf rund 680 px).
  const x0 = links - ANSICHT_RAND, hoch = 1.6 * (dachOben - Math.min(...a.gelaende, ...nebenan.flatMap(n => n.a.gelaende)) + 4);
  const x1 = Math.max(rechts + ANSICHT_RAND, ...KOTEN_BILD.map(k => { const text = k.anteil * (2.2 + 0.52 * k.zeichen); return Math.max(x0 + (kx - x0) / (1 - text), k.art === 'breit' ? kx + hoch * text : 0); }));
  // Das Gelände über die ganze Figur: die Linie der vordersten Fassade, bis zum Bildrand weitergeführt.
  const bisRand = (ps: [number, number][]): [number, number][] => (ps[ps.length - 1][0] < x1 - 0.01 ? [...ps, [x1, ps[ps.length - 1][1]]] : ps);
  const gU = (u: number) => profilBei(a, u), profil = bisRand(a.profil ?? [x0, links, rechts, x1].map(u => [u, gU(u)] as [number, number]));
  // Ausserhalb des Hauses läuft der Hang weiter (vorher waagrecht); Baum und Figur stehen auf ihm. Der zweite Baum
  // bleibt weg: er stünde rechts hinter den Koten (vorher unter dem Text).
  const baeume = a.baeume.filter(b => b.u < 0).map(b => ({ ...b, u: b.u + links, gz: gU(b.u + links) }));
  const kronen = baeume.map(b => b.gz + b.hoehe), schichten = (a.schichten ?? []).map(s => ({ ...s, punkte: bisRand(s.punkte) }));
  // Schrift in Teilen der Bildbreite; das Gelände hinter dem Text der Koten.
  const breite = x1 - x0, hinterText = profil.filter(q => q[0] >= kx).map(q => q[1]).concat(gU(kx));
  const koten = KOTEN_BILD.map(k => { const fs = (k.art === 'breit' ? Math.max(breite, hoch) : breite) * k.anteil; return { ...k, fs, z: kotenLage(a.koten.map(q => q.z), fs * 1.2, Math.min(...hinterText), Math.max(...hinterText)) }; });
  // Die Masse der Erdarbeit stehen links der Koten.
  const erde = koten.map(k => erdBeschriftung(a.erdarbeit ?? [], [profil, a.gewachsen ?? profil], { von: x0 + 0.2, bis: kx - 0.2, zeichen: k.erde * k.fs * 0.56, hoehe: k.erde * k.fs }));
  // Oben Platz für First, Attika, Krone und Koten; unten für das tiefste Gelände und die tiefste Kote.
  const yo = -(Math.max(dachOben, ...kronen, ...koten.flatMap(k => k.z)) + 1.2), yu = -(Math.min(a.unten, ...profil.map(q => q[1]), ...nebenan.flatMap(n => [n.a.unten, ...n.a.gelaende]), ...koten.flatMap(k => k.z.map(z => z + 0.6)), ...erde.flatMap((l, n) => l.map(t => t.z - (t.zeilen.length - 1) * 1.15 * koten[n].erde * koten[n].fs + 0.9))) - 1.5), yb = yu + 1.4;
  const Y = (z: number) => -z;
  const zug = (ps: [number, number][]) => `M${ps.map(([u, z]) => `${r2(u)},${r2(Y(z))}`).join('L')}`;
  const linie = zug(profil);
  const boden = `${linie}L${x1},${yu}L${x0},${yu}Z`;
  const rolle = [a.eingaenge.length || nebenan.some(n => n.a.eingaenge.length) ? 'Hauseingang' : '', a.sitzplaetze?.length ? (a.sitzplaetze.length > 1 ? 'Sitzplätze' : 'Sitzplatz') : '', a.loggien.length || a.dachTeile?.some(t => t.art === 'giebelLoggia' && breitGenug(t)) ? 'Loggien' : '', a.dachTeile?.some(t => t.art === 'einschnitt') ? 'Dacheinschnitte' : '', a.balkone?.some(b => !b.profil) ? 'Balkone' : '', a.terrasse ? `Attika ${de(a.terrasse.rueck, 1)} m zurück` : '', a.mauernDavor?.length ? 'Stützmauer davor gestrichelt' : ''].filter(Boolean).join(' · ');
  // Von hinten nach vorn: Fassaden der Figur und Dachflächen nach ihrer Tiefe hinter der vordersten Fassade.
  type Stueck = { tiefe: number; el: JSX.Element };
  const stuecke: Stueck[] = [
    ...[{ b: a, du: 0, tiefe: 0 }, ...nebenan.map(n => ({ b: n.a, du: n.du, tiefe: n.tiefe }))].filter(x => x.b.balkone?.length).map((x, i) => ({ tiefe: x.tiefe - VORDACH_DACH - 0.1, el: <g key={`b${i}`} transform={x.du ? `translate(${r2(x.du)},0)` : undefined}><BalkoneBild a={x.b} /></g> })),
    { tiefe: 0, el: <FassadeBild key="f" a={a} wand={wand} id={id} schraeg={schraeg} /> },
    ...nebenan.map((n, i) => ({ tiefe: n.tiefe, el: <g key={`n${i}`} transform={`translate(${r2(n.du)},0)`}><FassadeBild a={n.a} wand={wand} id={id} schraeg={schraeg} /></g> })),
    // Der Hang hinter der vordersten Fassade, Schicht um Schicht: er deckt den Fuss der zurückliegenden Häuser und senkt
    // sich vor ihnen bis zur Geländelinie. Die Linie am Fuss eines Hauses ist kräftiger.
    ...schichten.map((s, i) => ({ tiefe: s.tiefe, el: <g key={`h${i}`} data-teil="hang">
      <path d={`${zug(s.punkte)}V${yu}H${r2(x0)}Z`} fill="hsl(var(--background))" />
      <path d={`${zug(s.punkte)}V${yu}H${r2(x0)}Z`} fill="hsl(var(--foreground) / 0.06)" />
      <path data-teil="hanglinie" d={zug(s.punkte)} fill="none" stroke="hsl(var(--foreground) / 0.28)" strokeWidth="0.03" />
      {(s.fuss ?? []).map(([u0, u1]) => <path key={u0} data-teil="hausfuss" d={zug(s.punkte.filter(q => q[0] >= u0 - 0.01 && q[0] <= u1 + 0.01))} fill="none" stroke="hsl(var(--foreground))" strokeWidth="0.08" />)}
    </g> })),
    ...(a.dachTeile ?? []).map((t, i) => ({ tiefe: t.tiefe - 1e-6, el: <DachTeilBild key={`d${i}`} t={t} wand={wand} id={id} /> })),
    ...(a.dachTeile ?? []).flatMap((t, i) => (t.giebelKanten?.length ? [{ tiefe: t.tiefe - VORDACH_DACH - 2e-6, el: <OrtgangBild key={`o${i}`} t={t} /> }] : [])),
  ];
  stuecke.sort((p, q) => q.tiefe - p.tiefe);
  return (
    <figure className="min-w-0 space-y-1">
      <figcaption className={ETIKETT}>Ansicht {a.richtung}{rolle ? <span className="normal-case tracking-normal"> · {rolle}</span> : null}</figcaption>
      <svg viewBox={`${x0} ${yo} ${x1 - x0} ${yb - yo}`} className="block h-auto w-full" preserveAspectRatio="xMidYMax meet" style={{ maxHeight: '26rem' }} role="img" aria-label={`Ansicht ${a.richtung}, ${de(rechts - links, 1)} m breit, ${a.dachform.art === 'sattel' ? `First ${de(a.dachform.first - a.eg, 1)}` : `Dachrand ${de(a.dach - a.eg, 1)}`} m über dem Erdgeschoss`}>
        <defs>
          <Material id={`${id}-m`} art={wand.art} />
          {/* Ziegeldach: Lattung 0.35 m, Ziegel 0.25 m im Verband. */}
          <pattern id={`${id}-z`} patternUnits="userSpaceOnUse" width="0.5" height="0.35">
            <rect width="0.5" height="0.35" fill="hsl(12 38% 42%)" />
            <line x1="0" x2="0.5" y1="0.34" y2="0.34" stroke="hsl(10 35% 24%)" strokeWidth="0.03" />
            <line x1="0.25" x2="0.25" y1="0" y2="0.34" stroke="hsl(10 30% 30% / 0.6)" strokeWidth="0.012" />
            <line x1="0" x2="0.5" y1="0.05" y2="0.05" stroke="hsl(15 45% 55% / 0.5)" strokeWidth="0.02" />
          </pattern>
          <pattern id={`${id}-e`} patternUnits="userSpaceOnUse" width="0.6" height="0.6" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="0.6" stroke="hsl(var(--foreground) / 0.25)" strokeWidth="0.03" /></pattern>
        </defs>
        {stuecke.map(x => x.el)}
        {/* Ohne Dachmodell (alte Aufrufe): das Dach aus dem Umriss der Ansicht. */}
        {!schraeg && a.dachform.art === 'sattel' && <g data-teil="dach">
          {a.kamin && <rect data-teil="kamin" x={r2(a.kamin.u0)} y={r2(Y(a.kamin.z1))} width={r2(a.kamin.u1 - a.kamin.u0)} height={r2(a.kamin.z1 - a.dach)} fill="hsl(var(--muted-foreground))" stroke="hsl(var(--foreground))" strokeWidth="0.03" />}
          <path d={`M${dachUmriss(a)!.map(([u, z]) => `${r2(u)},${r2(Y(z))}`).join('L')}Z`} data-teil={a.dachform.giebel && a.dachform.walm == null ? 'giebelwand' : 'dachflaeche'} fill={a.dachform.giebel && a.dachform.walm == null ? TON[wand.art] : `url(#${id}-z)`} stroke="hsl(var(--foreground))" strokeWidth="0.05" strokeLinejoin="round" />
        </g>}
        {/* Das Erdreich deckt, was unter dem Gelände liegt (vorher schien die Fassade mit Klinker bis zum Boden des
            Kellers durch, Jury 24. Dezember, Maur); das Untergeschoss steht darüber nur gestrichelt. */}
        <path data-teil="erdreich" d={boden} fill="hsl(var(--background))" />
        <path d={boden} fill={`url(#${id}-e)`} />
        <clipPath id={`${id}-b`}><path d={boden} /></clipPath>
        {[{ du: 0, b: a }, ...nebenan.map(n => ({ du: n.du, b: n.a }))].flatMap(({ du, b }, j) => b.verdeckt.map((g, i) => <rect key={`v${j}-${i}`} data-teil="verdeckt" clipPath={`url(#${id}-b)`} x={r2(g.u0 + du)} y={r2(Y(g.z1))} width={r2(g.u1 - g.u0)} height={r2(g.z1 - g.z0)} fill="none" stroke="hsl(var(--foreground) / 0.7)" strokeWidth="0.04" strokeDasharray="0.3 0.2" />))}
        <path data-teil="gelaende" d={linie} fill="none" stroke="hsl(var(--foreground))" strokeWidth="0.08" />
        {/* Das gewachsene Gelände gestrichelt, wo es vom neuen abweicht, mit dem grössten Mass. */}
        {(a.erdarbeit?.length ?? 0) > 0 && <path data-teil="gewachsen" d={zug(a.gewachsen!)} fill="none" stroke={STAHL} strokeWidth="0.045" strokeDasharray="0.3 0.2" />}
        {koten.map((k, n) => <g key={k.art} className={k.klasse}>{erde[n].map(({ q, zeilen, u, z }) => (
          <g key={q.art} data-teil="erdarbeit">
            {/* Mit Saum: das Mass steht halb vor der Fassade, halb vor dem Hintergrund. */}
            {[['hsl(var(--background))', 0.16], ['hsl(var(--foreground))', 0.05]].map(([f, b]) => <path key={b} d={`M${r2(q.u)},${r2(Y(q.gewachsen))}V${r2(Y(q.neu))}M${r2(q.u - 0.15)},${r2(Y(q.gewachsen))}h0.3M${r2(q.u - 0.15)},${r2(Y(q.neu))}h0.3`} stroke={String(f)} strokeWidth={b} />)}
            {zeilen.map((t, i) => <text key={i} x={r2(u)} y={r2(Y(z) + i * 1.15 * k.erde * k.fs)} fontSize={r2(k.erde * k.fs)} fill="hsl(var(--foreground))" stroke="hsl(var(--background))" strokeWidth={r2(0.24 * k.fs)} strokeLinejoin="round" style={{ paintOrder: 'stroke' }}>{t}</text>)}
          </g>
        ))}</g>)}
        {/* Stützmauern, die diese Ebene quert, geschnitten wie in den Schnitten (stuetzmauer.ts). */}
        {(a.mauern ?? []).map(m => ((q) => <rect key={`m${m.t}`} data-teil="stuetzmauer" x={r2(q.t0)} y={r2(Y(q.z1))} width={r2(q.t1 - q.t0)} height={r2(q.z1 - q.z0)} fill="hsl(var(--foreground))" />)(mauerKoerper(m)))}
        {/* Was vor der Ebene steht, gestrichelt: Umriss von der Unter- zur Oberkante. */}
        {(a.mauernDavor ?? []).map((m, i) => <path key={`md${i}`} data-teil="stuetzmauer-davor" d={`${zug([...m.oben, ...[...m.unten].reverse()])}Z`} fill="none" stroke="hsl(var(--foreground))" strokeWidth="0.06" strokeDasharray="0.4 0.18" />)}
        {/* Koten der Böden und des Dachrands rechts, mit Saum: auch über der Schraffur des Erdreichs lesbar. */}
        {koten.map(k => (
          <g key={k.art} data-teil="koten" data-breite={k.art} className={k.klasse}>
            {a.koten.map((q, i) => {
              const z = k.z[i], x = kx + (k.z.some((w, n) => Math.abs(w - a.koten[n].z) > 0.4 * k.fs) ? 2 : 1.1) * k.fs;
              return (
                <g key={q.z}>
                  <path d={`M${r2(kx)},${r2(Y(q.z))}h${r2(0.9 * k.fs)}l${r2(-0.35 * k.fs)},${r2(-0.42 * k.fs)}h${r2(-0.2 * k.fs)}Z`} fill="hsl(var(--foreground))" />
                  {Math.abs(z - q.z) > 0.02 && <path d={`M${r2(kx + 0.9 * k.fs)},${r2(Y(q.z))}L${r2(x)},${r2(Y(z))}`} fill="none" stroke="hsl(var(--foreground) / 0.6)" strokeWidth="0.03" />}
                  <text x={r2(x + 0.15 * k.fs)} y={r2(Y(z) + 0.35 * k.fs)} fontSize={r2(k.fs)} fill="hsl(var(--foreground))" stroke="hsl(var(--background))" strokeWidth={r2(0.28 * k.fs)} strokeLinejoin="round" style={{ paintOrder: 'stroke' }}>{k.art === 'schmal' ? q.text.split(' = ')[0] : q.text}</text>
                </g>
              );
            })}
          </g>
        ))}
        {/* Bäume und eine Figur als Massstab, dünn (dritte Strichstärke). */}
        <g data-teil="massstab-figuren" fill="none" stroke="hsl(var(--foreground) / 0.55)" strokeWidth="0.04">
          {baeume.map(b => {
            const { u, gz } = b;
            return <g key={u}><line x1={r2(u)} x2={r2(u)} y1={r2(Y(gz))} y2={r2(Y(gz + b.hoehe - b.krone * 1.4))} /><ellipse cx={r2(u)} cy={r2(Y(gz + b.hoehe - b.krone))} rx={r2(b.krone)} ry={r2(b.krone * 1.1)} /></g>;
          })}
          {(() => { const f = a.figur, h = f.hoehe, u = f.u + links, gz = gU(u); return <g data-teil="figur"><circle cx={r2(u)} cy={r2(Y(gz + h - 0.12))} r="0.12" /><path d={`M${r2(u)},${r2(Y(gz + h - 0.24))}V${r2(Y(gz + 0.85))}M${r2(u - 0.22)},${r2(Y(gz))}L${r2(u)},${r2(Y(gz + 0.85))}L${r2(u + 0.22)},${r2(Y(gz))}M${r2(u - 0.3)},${r2(Y(gz + 1.05))}L${r2(u)},${r2(Y(gz + 1.4))}L${r2(u + 0.3)},${r2(Y(gz + 1.05))}`} /></g>; })()}
        </g>
        {/* Massstab 5 m, unter dem Erdreich, nicht darin (Jury 19. Dezember) */}
        <g transform={`translate(${x0 + 0.3},${yu + 0.4})`}>
          <rect width="5" height="0.15" fill="hsl(var(--foreground))" />
          {/* So gross wie die Koten: 0.55 m waren auf dem Handy 3 bis 7 px (neunte Abnahme). */}
          {koten.map(k => <text key={k.art} data-teil="massstab" className={k.klasse} x={r2(5 + 0.4 * k.fs)} y={r2(0.075 + 0.35 * k.fs)} fontSize={r2(k.fs)} fill="hsl(var(--muted-foreground))">5 m</text>)}
        </g>
      </svg>
    </figure>
  );
}

export function Axonometrie({ s, f: fa, grundstueck, gelaende }: { s: Szenario; f: Fassade; grundstueck: Variante['baufeld']['grundstueck']; gelaende: Gelaende | null }) {
  const { flaechen, rahmen, blick } = axonometrie(fa.projekt, fa.dicke, grundstueck, gelaende);
  const [x0, y0, x1, y1] = rahmen, rand = 0.5;
  const amHang = flaechen.some(f => f.art === 'gelaende');
  const fill = (art: string) => art === 'grenze' || art === 'stufen' ? 'none' : art === 'weg' ? 'hsl(30 5% 74%)' : art === 'parkfeld' ? 'hsl(30 4% 88%)' : art === 'rampe' ? 'hsl(30 4% 48%)' : art === 'rampeMauer' ? 'hsl(30 4% 62%)' : art === 'rampeTor' ? 'hsl(240 3% 14%)' : art === 'grundstueck' ? `rgb(36 161 90 / ${amHang ? 0.2 : 0.12})` : art === 'schatten' ? 'hsl(240 3% 10% / 0.16)' : art === 'laibung' ? TON_DUNKEL[fa.wand.art] : art === 'dach' ? 'hsl(40 6% 94%)' : art === 'ziegel' ? 'hsl(12 38% 46%)' : art === 'ziegelSchatten' ? 'hsl(12 32% 32%)' : art === 'wand' ? TON[fa.wand.art] : art === 'wandSchatten' ? TON_DUNKEL[fa.wand.art] : art === 'fenster' ? 'hsl(210 20% 35%)'
    : art === 'hoehenlinie' ? 'none' : art === 'stuetzmauer' ? 'hsl(30 4% 56%)' : art === 'mauerKrone' ? 'hsl(30 5% 80%)' : art === 'gelaende' ? 'hsl(40 14% 91%)' : art === 'gelaendeKante' ? 'hsl(36 14% 80%)' : art === 'gelaendeKanteSchatten' ? 'hsl(34 10% 66%)' : art === 'sockel' || art === 'sockelSchatten' ? 'hsl(20 6% 20% / 0.28)' : art === 'treppe' ? 'hsl(30 4% 62%)' : art === 'treppeOben' ? 'hsl(30 5% 78%)'
    : art === 'balkon' ? 'hsl(30 5% 80%)' : art === 'balkonSchatten' ? 'hsl(30 4% 58%)' : art === 'gelaender' ? 'hsl(240 3% 10% / 0.18)' : art === 'platz' ? 'hsl(35 18% 72%)'
    : art === 'gesims' ? TON[fa.wand.art] : art === 'tuer' ? 'hsl(25 25% 30%)' : art === 'vordach' ? 'hsl(240 3% 14%)' : art === 'kamin' ? 'hsl(220 6% 44%)' : art === 'blech' ? 'hsl(210 7% 62%)' : art === 'blechSchatten' ? 'hsl(210 7% 40%)' : 'hsl(220 10% 24%)';
  // Auf dem Gelände nur die Höhenlinien, die Kante der Scholle und einmal die Grenze.
  const strich = (art: string) => art === 'weg' ? 'none' : art === 'hoehenlinie' ? 'hsl(30 8% 45% / 0.7)' : art === 'schatten' || (amHang && art === 'grundstueck') ? 'none' : art === 'gelaende' || art === 'gelaendeKante' || art === 'gelaendeKanteSchatten' ? 'hsl(30 8% 55%)' : art === 'grundstueck' || art === 'grenze' ? (amHang ? 'hsl(240 3% 10% / 0.5)' : 'hsl(var(--foreground) / 0.5)') : art === 'gesims' ? 'hsl(240 3% 10% / 0.45)' : 'hsl(240 3% 10% / 0.7)';
  return (
    <figure className="min-w-0 space-y-1">
      <figcaption className={ETIKETT}>Axonometrie von {blick.name} · Schatten zur Mittagszeit, Grundstück{amHang ? ', Höhenlinien alle Meter' : ''}</figcaption>
      <svg viewBox={`${x0 - rand} ${y0 - rand} ${x1 - x0 + 2 * rand} ${y1 - y0 + 2 * rand}`} className="block h-auto max-h-[600px] w-full" role="img" aria-label={`Axonometrie der Variante ${s.name}`}>
        {flaechen.map((f, i) => <path key={i} d={(f.ringe ?? [f.punkte]).map(r => `M${r.map(p => p.map(r2).join(',')).join('L')}${f.art === 'hoehenlinie' || f.art === 'grenze' || f.art === 'stufen' ? '' : 'Z'}`).join('')} fill={fill(f.art)} stroke={strich(f.art)} strokeDasharray={f.art === 'grundstueck' || f.art === 'grenze' ? '0.8 0.3 0.15 0.3' : undefined} strokeWidth={f.art === 'fenster' || f.art === 'gesims' ? 0.02 : 0.05} strokeLinejoin="round" data-art={f.art} />)}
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

/**
 * Welche Variante und welche Aussenwand gewählt sind, hält die Seite (stand.ts), nicht diese Tafel: Lageplan, Schnitt A–A
 * und Prüfliste oben zeigen sonst ein anderes Haus als die Pläne hier (Abnahme 25. Dezember). `variante` ist die Variante
 * zum Projekt der gewählten Aussenwand.
 */
export function Varianten({ ergebnis, szenario: s, fassade: fa, setWahl, variante, name, gelaende, kanton, calc = null, folgt = false }: { /** Es rechnet noch etwas: Planset und 3D-Modell gibt es erst danach. */ folgt?: boolean; ergebnis: SzenarienErgebnis; szenario: Szenario; fassade: Fassade; setWahl: (id: SzenarioId, wand?: WandArt) => void; variante: Variante; name: string; gelaende: Gelaende | null; /** Kein Vorgabewert: ohne ihn stand unter jedem Schwyzer Grundriss «PBG ZH § 304». */ kanton: string | null | undefined; calc?: CalcWerte | null }) {
  const [hausNr, setHausNr] = useState(0);
  const projekt = fa.projekt;
  // Zusammengebaute Häuser (Doppelhaus, Winkel) zeigen die Ansichten der ganzen Figur: eine Wahl je Gebäude.
  const gruppen = gruppenVon(projekt.haeuser);
  const gebaeude = [...new Set(gruppen.map(g => g[0]))];
  const haus = projekt.haeuser[gebaeude[Math.min(hausNr, gebaeude.length - 1)]];
  const frei = huelleFrei(projekt), bilder = frei ? ansichtenVon(projekt, haus, gelaende) : [];
  const n = ergebnis.szenarien.length;
  return (
    <>
      <Abschnitt titel="Projektvarianten" unter={`${ergebnis.laeuft === 'varianten' ? 'Die erste Variante' : n === 1 ? 'Eine Variante' : `${n} Varianten`} zur Volumenstudie «${variante.titel}» · ersetzt kein Baugesuch`}>
        <p className="text-[15px]">{ergebnis.grund}</p>
        <VariantenKarten e={ergebnis} wahl={s.id} setWahl={w => { setWahl(w); setHausNr(0); }} calc={calc}
          geschosse={`${variante.vollgeschosse}${variante.koerper.some(k => k.geschosse.some(g => g.art === 'attika')) ? (projekt.haeuser.some(h => h.gestalt && h.gestalt.dach !== 'flach') ? (projekt.haeuser.some(h => h.dachraum) ? ' + Dachgeschoss' : '') : ' + Attika') : ''}`} />
        {ergebnis.nichtErreicht.length > 0 && <p className="text-sm text-muted-foreground">Hier nicht erreichbar: {ergebnis.nichtErreicht.map(x => `«${x.name}» (${x.grund})`).join('; ')}.</p>}
        <p className="text-sm"><span className="font-medium">{s.name}:</span> {s.ziel}.</p>

        <div className={`${TAFEL} space-y-4 p-3 sm:p-4`}>
          <p className={ETIKETT}>Aussehen · {fa.wand.ausdruck}</p>
          <div className="flex flex-wrap gap-2 print:hidden" role="group" aria-label="Aussenwand">
            {s.fassaden.map(f => <button key={f.art} type="button" aria-pressed={f.art === fa.art} onClick={() => setWahl(s.id, f.art)} className={`min-h-11 rounded-[3px] border px-3 text-left text-sm ${f.art === fa.art ? 'bg-foreground/[0.06] font-medium' : ''}`}>{WAND_KURZ[f.art]} <span className="font-normal text-muted-foreground tabular-nums">{de(f.hnf)} m²</span></button>)}
            {/* Die übrigen Aussenwände kommen zuletzt (rechnen.ts): ihr Platz steht schon da. */}
            {ergebnis.laeuft && (Object.keys(WAND_KURZ) as WandArt[]).filter(a => !s.fassaden.some(f => f.art === a)).map(a => <button key={a} type="button" disabled className="min-h-11 rounded-[3px] border px-3 text-left text-sm text-muted-foreground">{WAND_KURZ[a]} <span className="tabular-nums">folgt</span></button>)}
          </div>
          {haus.gestalt && <p className="text-sm" data-teil="haustyp"><span className="font-medium">{haus.gestalt.typName}{projekt.haeuser.length > 1 ? ` (${haus.name})` : ''}:</span> {haus.gestalt.grund}{projekt.sprache?.ausnahme ? ` ${projekt.sprache.ausnahme}` : ''} <span className="text-muted-foreground">Quellen: {haus.gestalt.quellen.map(q => q.text).join('; ')}.</span></p>}
          {/* 24. Dezember, Julian: «so baut kein Schwein ... Zeichnungen, die nicht der Realität entsprechen». Seither ein Dach
              aus dem Dachmodell (dach.ts) für Ansicht und Axonometrie: Traufe und Walm oder Giebel, Lukarnen, Kamin, Vordach,
              Gesimse; zusammengebaute Häuser unter einem Dach. */}
          <p className="text-sm" data-teil="figur"><span className="font-medium">Figur:</span> {s.figur.name}{s.figur.art !== 'studie' ? `, ${s.ziel.split(';')[0]}` : ''}.</p>
          {!frei && <p className="text-sm text-muted-foreground" data-teil="ansichten-in-arbeit">{huelleSatz(projekt)}</p>}
          {frei && <Axonometrie s={s} f={fa} grundstueck={variante.baufeld.grundstueck} gelaende={gelaende} />}
          {gebaeude.length > 1 && (
            <div className="flex flex-wrap gap-2 print:hidden">
              {gebaeude.map((i, n) => <button key={i} type="button" aria-pressed={n === Math.min(hausNr, gebaeude.length - 1)} onClick={() => setHausNr(n)} className={`min-h-11 rounded-[3px] border px-3 text-sm ${n === Math.min(hausNr, gebaeude.length - 1) ? 'bg-foreground/[0.06] font-medium' : ''}`}>{gruppen[i].map(j => projekt.haeuser[j].name).join(' und ')}</button>)}
            </div>
          )}
          {frei && <><div className="grid grid-cols-1 gap-4 md:grid-cols-2" data-teil="ansichten">
            {bilder.map(a => <AnsichtBild key={`${a.haus} ${a.seite}`} a={a} wand={fa.wand} />)}
          </div>
          <p className="text-xs text-muted-foreground tabular-nums">{bilder[0].dachform.art === 'sattel' ? `Traufe ${de(bilder[0].dach - 0.3 - bilder[0].eg, 1)} m, First ${de(bilder[0].dachform.first - bilder[0].eg, 1)} m` : `Dachrand ${de(bilder[0].dach - bilder[0].eg, 1)} m`} über dem Erdgeschoss. Fenster, Loggien und Treppenhaus aus dem Grundriss. {ANSICHT_QUELLE.eingang}. {ANSICHT_QUELLE.gelaender}. {ANSICHT_QUELLE.annahme}. {ANSICHT_QUELLE.zeichnung}.{haus.gestalt && haus.gestalt.dach !== 'flach' ? ` ${DACH_QUELLE}.` : ''}</p></>}
        </div>

        <div className={`${TAFEL} space-y-3 p-3 sm:p-4`}>
          <p className={ETIKETT}>Aussenwand</p>
          <WandDetail w={fa.wand} u={fa.u} />
          <Fassadenschnitt w={fa.wand} geschosshoehe={(() => { const g = haus.koerper.geschosse.find(x => x.art === 'voll'); return g ? g.bis - g.von : 3; })()} {...fassadenOptionen(haus, gelaende)} />
          <p className="text-xs text-muted-foreground">Die Wand nimmt Fläche: {de(fa.projekt.flaechen.KF)} m² Konstruktionsfläche. Eine Holzrahmenwand (rund 35 bis 40 cm bei U 0.15, Annahme) gäbe etwas mehr Wohnfläche; über die Ziffer wird trotzdem nicht gebaut.</p>
        </div>
      </Abschnitt>
      <Bauprojekt key={`${s.id}-${fa.art}`} projekt={projekt} variante={variante} name={`${name} ${s.name}`} kanton={kanton} wandArt={fa.art} folgt={folgt} />
    </>
  );
}
