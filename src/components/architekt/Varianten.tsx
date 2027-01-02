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
import { axonometrie, blickWahl, gegenueber } from '@/lib/architekt/projekt/axonometrie';
import { erdBeschriftung } from '@/lib/architekt/projekt/gelaende-neu';
import type { Fassade, Szenario, SzenarienErgebnis, SzenarioId } from '@/lib/architekt/projekt/szenarien';
import { mauerKoerper } from '@/lib/architekt/projekt/stuetzmauer';
import { U_SOLL, WAND_QUELLE, wandDicke, type Wandaufbau, type WandArt } from '@/lib/architekt/projekt/wand';
import { css, hellerTon, imSchatten, kleidSatz, kleidVon, KLEID_QUELLE, type Kleid } from '@/lib/architekt/projekt/kleid';
import { zierTon } from '@/lib/architekt/projekt/zier';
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

/** Die Oberfläche je Stoff: Putz glatt, Holz als senkrechte Schalung, Klinker im Läuferverband (Lagen von 0.25 m: bei 7 cm wären es Flächen). */
function Material({ id, art }: { id: string; art: WandArt }) {
  if (art === 'putz') return null;
  return art === 'holz' ? (
    <pattern id={id} patternUnits="userSpaceOnUse" width="0.48" height="1">
      <rect x="0.16" width="0.14" height="1" fill="hsl(25 30% 20% / 0.05)" /><rect x="0.3" width="0.18" height="1" fill="hsl(40 40% 95% / 0.06)" />
      {[0, 0.16, 0.3].map(x => <line key={x} x1={x} y1="0" x2={x} y2="1" stroke="hsl(25 30% 15% / 0.22)" strokeWidth="0.018" />)}
    </pattern>
  ) : (
    <pattern id={id} patternUnits="userSpaceOnUse" width="0.5" height="0.25">
      <rect width="0.25" height="0.125" x="0.125" fill="hsl(15 30% 20% / 0.07)" /><rect width="0.125" height="0.125" x="0.375" y="0.125" fill="hsl(40 40% 95% / 0.08)" />
      <path d="M0,0.007H0.5M0,0.132H0.5" stroke="hsl(25 20% 18% / 0.22)" strokeWidth="0.016" /><path d="M0.125,0V0.125M0.375,0V0.125M0,0.125V0.25M0.25,0.125V0.25" stroke="hsl(25 20% 18% / 0.16)" strokeWidth="0.012" />
    </pattern>
  );
}
/** Schatten auf der Fassade, und wie weit er unter einem Vorsprung fällt: Sonne unter 45° (Annahme fürs Bild). */
const SCHATTEN = 'hsl(230 18% 14% / 0.2)';

/** Aussenumriss gestapelter Geschosse (u0, u1, z0, z1) als Pfad: links hinauf, rechts hinunter, ohne innere Kanten. */
function umrissPfad(gs: { u0: number; u1: number; z0: number; z1: number }[], Y: (z: number) => number): string {
  const s = [...gs].sort((a, b) => a.z0 - b.z0);
  if (!s.length) return '';
  const links = s.flatMap(g => [[g.u0, g.z0], [g.u0, g.z1]]);
  const rechts = [...s].reverse().flatMap(g => [[g.u1, g.z1], [g.u1, g.z0]]);
  return `M${[...links, ...rechts].map(([u, z]) => `${r2(u)},${r2(Y(z))}`).join('L')}Z`;
}

/** Die Farben eines Bilds: Glas mit Himmel darin, Loggia nach oben dunkler. */
function Glas({ id }: { id: string }) {
  return <>
    <linearGradient id={`${id}-g`} x1="0" y1="0" x2="0.35" y2="1"><stop offset="0" stopColor="rgb(70 82 92)" /><stop offset="0.55" stopColor="rgb(98 113 123)" /><stop offset="1" stopColor="rgb(126 140 147)" /></linearGradient>
    <linearGradient id={`${id}-l`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="hsl(230 18% 12% / 0.62)" /><stop offset="0.45" stopColor="hsl(230 18% 12% / 0.3)" /><stop offset="1" stopColor="hsl(230 18% 12% / 0.12)" /></linearGradient>
  </>;
}
/** Ein Fenster in seiner Öffnung: Glas, Rahmen und Flügel, der Schatten der Leibung oben und links. */
function FensterBild({ u0, u1, z0, z1, n, k, id, leibung = 0.14 }: { u0: number; u1: number; z0: number; z1: number; /** Zahl der Flügel. */ n: number; k: Kleid; id: string; leibung?: number }) {
  const w = u1 - u0, h = z1 - z0, r = Math.min(0.07, w / 8), rahmen = css(k.toene.rahmen);
  return <g>
    <rect x={r2(u0)} y={r2(-z1)} width={r2(w)} height={r2(h)} fill={rahmen} />
    {Array.from({ length: n }, (_, j) => { const b = (w - r) / n; return <rect key={j} x={r2(u0 + r + b * j)} y={r2(-z1 + r)} width={r2(b - r)} height={r2(h - 2 * r)} fill={`url(#${id}-g)`} />; })}
    {leibung > 0 && <path data-teil="leibung" d={`M${r2(u0)},${r2(-z1)}h${r2(w)}v${leibung}h${r2(-(w - leibung))}v${r2(h - leibung)}h${-leibung}Z`} fill="hsl(230 18% 10% / 0.34)" />}
  </g>;
}

/**
 * Eine Fassade: die Wand als ein Körper, das Sockelgeschoss abgesetzt, Fenster tief in ihrer Öffnung mit der Storenblende darüber, das Feld des
 * Treppenhauses, Loggien mit ihren Wänden, Haustür mit Vordach, und der Schatten von Dach, Vordach und Gesims. Farben: kleid.ts.
 */
function FassadeBild({ a, id, schraeg }: { a: Ansicht; id: string; schraeg: boolean }) {
  const Y = (z: number) => -z, k = a.kleid, t = k.toene, muster = k.stoff === 'putz' ? null : `url(#${id}-${k.stoff})`;
  // Die Wand des untersten Geschosses reicht mit ihrem Fundament unter das Gelände; das Erdreich deckt, was darin steckt.
  const unterstes = Math.min(...a.geschosse.map(g => g.z0)), fuss = a.fuss;
  const geschosse = a.geschosse.map(g => (g.z0 <= unterstes + 0.01 ? { ...g, z0: fuss } : g)), flucht = geschosse.filter(g => !g.zurueck);
  // Der Sockel reicht mit der Wand hinunter, seine Oberkante bleibt.
  const sockel = [[0, Math.min(fuss, a.sockel[0][1])], [a.breite, Math.min(fuss, a.sockel[1][1])], ...a.sockel.slice(2)] as [number, number][];
  const R = ({ q, ...rest }: { q: { u0: number; u1: number; z0: number; z1: number } } & React.SVGProps<SVGRectElement>) => <rect x={r2(q.u0)} y={r2(Y(q.z1))} width={r2(q.u1 - q.u0)} height={r2(q.z1 - q.z0)} {...rest} />;
  const sg = a.sockelgeschoss, oben = Math.max(...flucht.map(g => g.z1)), traufe = schraeg && !a.dachTeile?.some(d => d.haus === (a.haus ?? 0) && d.giebelKanten?.length);
  // Das Sockelgeschoss ist verputzt, auch unter Holz; unter Klinker ist es dunklerer Klinker.
  const basisMuster = k.stoff === 'klinker' ? muster : null;
  return (
    <g data-teil="fassade">
      {geschosse.map(g => {
        // Das Attika trägt seinen eigenen Stoff: so setzt es sich vom Haus ab, statt als blasse Wand darauf zu stehen.
        const basis = sg != null && g.z1 <= sg + 0.01, farbe = css(basis ? t.basis : g.attika ? zierTon(k, 'attika') : t.wand), m = basis ? basisMuster : g.attika ? (k.stoff === 'putz' ? `url(#${id}-holz)` : null) : muster;
        return (
          <g key={g.name} data-teil="geschoss">
            {g.zurueck && <R q={g} fill={HELL} />}
            <R q={g} fill={farbe} stroke={g.zurueck ? undefined : farbe} strokeWidth="0.02" opacity={g.zurueck ? 0.86 : 1} data-zurueck={g.zurueck ? 'ja' : undefined} />
            {m && <R q={g} fill={m} opacity={g.zurueck ? 0.7 : 1} />}
          </g>
        );
      })}
      {/* Sockel über dem Gelände, unter Fenstern und Türen. */}
      <path data-teil="sockel" d={`M${sockel.map(([u, z]) => `${r2(u)},${r2(Y(z))}`).join('L')}Z`} fill={css(t.sockel)} />
      {/* Die Gliederung zwischen den Fenstern (zier.ts): Läden mit Lamellen, die übrigen Felder flach. */}
      {(a.zier ?? []).map((q, i) => <g key={`zi${i}`} data-teil={`zier-${q.art}`}>
        <R q={q} fill={css(zierTon(k, q.art))} />
        {q.art === 'turm' && muster && <R q={q} fill={muster} />}
        {q.art === 'laden' && <><path d={Array.from({ length: Math.max(1, Math.floor((q.z1 - q.z0 - 0.1) / 0.12)) }, (_, j) => `M${r2(q.u0 + 0.05)},${r2(Y(q.z1) + 0.1 + 0.12 * j)}H${r2(q.u1 - 0.05)}`).join('')} stroke="hsl(230 18% 10% / 0.28)" strokeWidth="0.03" /><R q={q} fill="none" stroke="hsl(230 18% 10% / 0.45)" strokeWidth="0.03" /></>}
      </g>)}
      {/* Ein flaches, ruhiges Feld im Stoff der Wand: mit Rillen las es sich als Lüftungsgitter oder zugemauerte Öffnung (Abnahme 1. Januar 2027). */}
      {a.ruhefelder.map((q, i) => <g key={`rf${i}`} data-teil="ruhefeld"><R q={q} fill={css(t.feld)} opacity={0.3} /><path d={`M${r2(q.u0)},${r2(Y(q.z0))}V${r2(Y(q.z1))}H${r2(q.u1)}`} fill="none" stroke={SCHATTEN} strokeWidth="0.06" /></g>)}
      {/* Das Feld des Treppenhauses, 6 cm zurück: es fasst die Fenster an den Podesten zu einem Band. */}
      {a.treppenfelder.map((q, i) => <g key={`tf${i}`} data-teil="treppenfeld"><R q={q} fill={css(q.band ? hellerTon(t.rahmen, 0.12) : t.feld)} /><path d={`M${r2(q.u0)},${r2(Y(q.z1))}h${r2(q.u1 - q.u0)}v0.06h${r2(-(q.u1 - q.u0 - 0.06))}V${r2(Y(q.z0))}h-0.06Z`} fill={SCHATTEN} /></g>)}
      <path data-teil="umriss" d={umrissPfad(flucht, Y)} fill="none" stroke={TINTE} strokeWidth="0.045" strokeLinejoin="miter" />
      {a.geschosse.filter(g => g.zurueck).map(g => <R key={`z${g.name}`} q={g} fill="none" stroke="hsl(240 3% 10% / 0.6)" strokeWidth="0.03" />)}
      {a.gesimse.map(z => <g key={`g${z}`} data-teil="gesims"><rect x={-0.05} y={r2(Y(z) - 0.05)} width={r2(a.breite + 0.1)} height={0.1} fill={css(sg != null && Math.abs(z - sg) < 0.01 ? hellerTon(t.basis, 0.35) : t.blech)} /><rect x={0} y={r2(Y(z) + 0.05)} width={r2(a.breite)} height={0.1} fill={SCHATTEN} /></g>)}
      {/* Schatten der Traufe auf die Wand, soweit das Dach vorsteht; unter dem Dachrand nur eine Fuge. */}
      {traufe && <rect data-teil="traufschatten" x={0} y={r2(Y(oben))} width={r2(a.breite)} height={0.5} fill={SCHATTEN} />}
      {a.loggien.map((l, i) => (
        <g key={`l${i}`} data-teil="loggia">
          <R q={l} fill={css(t.loggia)} />
          {l.glas && <FensterBild {...l.glas} n={Math.max(1, Math.ceil((l.glas.u1 - l.glas.u0) / FLUEGEL - 1e-9))} k={k} id={id} leibung={0} />}
          {l.glas && <R q={l.glas} data-teil="loggiaglas" fill="none" />}
          <R q={l} fill={`url(#${id}-l)`} />
          <path d={`M${r2(l.u0)},${r2(Y(l.z0))}V${r2(Y(l.z1))}H${r2(l.u1)}`} fill="none" stroke="hsl(230 18% 10% / 0.55)" strokeWidth="0.05" />
          <GelaenderBild u0={l.u0} u1={l.u1} z0={l.z0} z1={l.gelaender} farbe={css(t.gelaender)} />
        </g>
      ))}
      {a.fenster.map((f, i) => {
        // Der Kasten der Store im Sturz als Blende in der Farbe des Rahmens: Öffnung und Blende lesen sich als ein hohes Fenster. Bis zum 1. Januar 2027
        // stand er als heller Balken darüber, breiter als das Fenster.
        const st = a.storen[i];
        return (
          <g key={`f${i}`} data-teil="fenster">
            {st && <rect data-teil="storen" x={r2(f.u0)} y={r2(Y(st.z1))} width={r2(f.u1 - f.u0)} height={r2(st.z1 - st.z0 + 0.01)} fill={css(hellerTon(t.rahmen, 0.12))} />}
            <FensterBild u0={f.u0} u1={f.u1} z0={f.z0} z1={f.z1} n={a.fluegel[i]} k={k} id={id} />
            {!f.raumhoch && !f.treppe && <rect data-teil="bank" x={r2(f.u0 - 0.03)} y={r2(Y(f.z0))} width={r2(f.u1 - f.u0 + 0.06)} height={0.05} fill={css(t.blech)} />}
          </g>
        );
      })}
      {/* Untergeschoss unter dem Gelände: gestrichelt über dem Erdreich (AnsichtBild). */}
      {(a.kellerfenster ?? []).map((f, i) => <R key={`k${i}`} q={f} data-teil="kellerfenster" fill="rgb(74 82 90)" stroke={css(imSchatten(t.sockel))} strokeWidth="0.03" />)}
      {/* Aussentreppe vor der Haustür am Hang: Block bis aufs Gelände, Stufen als Linien. */}
      {(a.treppen ?? []).map((q, i) => (
        <g key={`tr${i}`} data-teil="aussentreppe">
          <R q={q} fill="rgb(196 192 185)" stroke={TINTE} strokeWidth="0.03" />
          {Array.from({ length: q.stufen - 1 }, (_, j) => q.z1 - ((j + 1) * (q.z1 - q.z0)) / q.stufen).map(z => <line key={z} x1={r2(q.u0)} x2={r2(q.u1)} y1={r2(Y(z))} y2={r2(Y(z))} stroke="hsl(240 3% 10% / 0.5)" strokeWidth="0.02" />)}
        </g>
      ))}
      {a.eingaenge.map((e, i) => (
        <g key={`t${i}`} data-teil="eingang">
          <R q={e} fill={css(t.tuer)} />
          <path d={`M${r2(e.u0)},${r2(Y(e.z1))}H${r2(e.u1)}v0.12H${r2(e.u0 + 0.12)}V${r2(Y(e.z0))}H${r2(e.u0)}Z`} fill={SCHATTEN} />
          <rect x={r2(e.u1 - 0.3)} y={r2(Y(e.z1) + 0.35)} width={0.14} height={1.5} fill={`url(#${id}-g)`} />
          <rect x={r2(e.vordach.u0)} y={r2(Y(e.vordach.z0))} width={r2(e.vordach.u1 - e.vordach.u0)} height={0.55} fill={SCHATTEN} />
          <R q={e.vordach} data-teil="vordach" fill={css(t.blech)} stroke={TINTE} strokeWidth="0.02" />
        </g>
      ))}
      {/* Treppenhausaufbau über dem Rücksprung des Attikas: an der Rückseite in der Flucht, von der Stirn gesehen dahinter. */}
      {(a.aufbauten ?? []).map((q, i) => (
        <g key={`au${i}`} data-teil="aufbau">
          <R q={q} fill={HELL} />
          <R q={q} fill={css(zierTon(k, 'attika'))} opacity={q.dahinter ? 0.8 : 1} stroke={TINTE} strokeWidth="0.03" />
          <rect x={r2(q.u0 - 0.05)} y={r2(Y(q.z1 + 0.3))} width={r2(q.u1 - q.u0 + 0.1)} height={0.3} fill={css(t.blech)} stroke={TINTE} strokeWidth="0.03" />
        </g>
      ))}
      {/* Geländer vor raumhohen Fenstern ohne Balkon oder Boden davor (1.00 m, BFU 2.003). */}
      {a.fenster.filter(f => f.mitGelaender).map((f, i) => <GelaenderBild key={`rh${i}`} u0={f.u0} u1={f.u1} z0={f.z0} z1={f.z0 + 1} farbe={css(t.gelaender)} />)}
      {(a.sitzplaetze ?? []).map((p, i) => { const g = Math.min(p.z0, profilBei(a, p.u0), profilBei(a, p.u1)); return <rect key={`sp${i}`} data-teil="sitzplatz" x={r2(p.u0)} y={r2(Y(p.z1))} width={r2(p.u1 - p.u0)} height={r2(p.z1 - g)} fill="rgb(188 174 152)" stroke={TINTE} strokeWidth="0.03" />; })}
      {/* Dachrand: Brüstung im Ton der Fassade mit Blechabdeckung, je Geschoss, auf dem Dach liegt (ansicht.ts). */}
      {!schraeg && a.dachform.art !== 'sattel' && (a.dachraender ?? [{ u0: 0, u1: a.breite, z0: a.dach - 0.3, z1: a.dach }]).map((d, i) => (
        <g key={`dr${i}`} data-teil="dachrand">
          <R q={d} fill={css(t.wand)} />
          {muster && <R q={d} fill={muster} />}
          <rect x={r2(d.u0 - 0.05)} y={r2(Y(d.z1))} width={r2(d.u1 - d.u0 + 0.1)} height={0.09} fill={css(t.blech)} />
          <rect x={r2(d.u0)} y={r2(Y(d.z1) + 0.09)} width={r2(d.u1 - d.u0)} height={0.08} fill={SCHATTEN} />
          <path d={`M${r2(d.u0)},${r2(Y(d.z0))}V${r2(Y(d.z1))}M${r2(d.u1)},${r2(Y(d.z0))}V${r2(Y(d.z1))}`} stroke={TINTE} strokeWidth="0.045" />
        </g>
      ))}
      {(a.gelaender ?? []).map((q, i) => <GelaenderBild key={`sg${i}`} {...q} farbe={css(t.gelaender)} />)}
    </g>
  );
}

/** Staketengeländer: Handlauf, Gurt und Stäbe alle 0.12 m, in der Farbe des Kleids. */
function GelaenderBild({ u0, u1, z0, z1, farbe }: { u0: number; u1: number; z0: number; z1: number; farbe: string }) {
  const n = Math.max(1, Math.round((u1 - u0) / 0.12));
  return <g data-teil="gelaender"><path d={`M${r2(u0)},${r2(-z1)}H${r2(u1)}`} stroke={farbe} strokeWidth="0.06" fill="none" /><path d={`M${r2(u0)},${r2(-z0 - 0.08)}H${r2(u1)}`} stroke={farbe} strokeWidth="0.035" fill="none" /><path d={Array.from({ length: n + 1 }, (_, j) => `M${r2(u0 + ((u1 - u0) * j) / n)},${r2(-z0)}V${r2(-z1)}`).join('')} stroke={farbe} strokeOpacity="0.85" strokeWidth="0.022" fill="none" /></g>;
}

/** Die Balkone einer Fassade, vor allem anderen (sie liegen bis 2.00 m davor): Platte und Geländer, auf der Wand darunter ihr Schatten; von der Seite neben der Fassade. */
function BalkoneBild({ a }: { a: Ansicht }) {
  const t = a.kleid.toene;
  return <g>{(a.stuetzen ?? []).map((q, i) => <rect key={`s${i}`} data-teil="balkonstuetze" x={r2(q.u0)} y={r2(-q.z1)} width={r2(q.u1 - q.u0)} height={r2(q.z1 - q.z0)} fill={css(t.gelaender)} />)}{(a.balkone ?? []).map((b, i) => (
    <g key={i} data-teil="balkon" data-profil={b.profil ? 'ja' : undefined}>
      {!b.profil && <path d={`M${r2(b.u0)},${r2(-b.z0)}H${r2(b.u1)}l0.35,0.35V${r2(-b.z0 + 1.1)}H${r2(b.u0 + 0.35)}V${r2(-b.z0 + 0.35)}Z`} fill={SCHATTEN} />}
      <rect x={r2(b.u0)} y={r2(-b.z1)} width={r2(b.u1 - b.u0)} height={r2(b.z1 - b.z0)} fill="rgb(206 202 195)" stroke={TINTE} strokeWidth="0.03" />
      <GelaenderBild u0={b.u0} u1={b.u1} z0={b.z1} z1={b.gelaender} farbe={css(t.gelaender)} />
    </g>
  ))}</g>;
}

/** Eine Fläche des Schrägdachs aus dem Dachmodell (dach.ts): Ziegel, Giebel aus Mauerwerk, Lukarne oder Kamin. */
function DachTeilBild({ t, id }: { t: AnsichtDachTeil; id: string }) {
  const Y = (z: number) => -z, k = t.kleid, f = k.toene, d = `M${t.punkte.map(([u, z]) => `${r2(u)},${r2(Y(z))}`).join('L')}Z`;
  const us = t.punkte.map(q => q[0]), zs = t.punkte.map(q => q[1]), u0 = Math.min(...us), u1 = Math.max(...us), z0 = Math.min(...zs), z1 = Math.max(...zs), w = u1 - u0;
  const linie = ([[a0, b0], [a1, b1]]: [[number, number], [number, number]]) => `M${r2(a0)},${r2(Y(b0))}L${r2(a1)},${r2(Y(b1))}`;
  if (t.art === 'ziegel') return (
    <g>
      <path d={d} fill={css(f.dach)} />
      <path d={d} data-teil="dachflaeche" fill={`url(#${id}-z)`} stroke={TINTE} strokeWidth="0.04" strokeLinejoin="round" />
      {(t.naehte ?? []).map((q, i) => <path key={`n${i}`} d={linie(q)} stroke={css(f.dach)} strokeWidth="0.07" fill="none" />)}
      {/* Traufe: Rinne und Stirnbrett, 14 cm. */}
      {t.traufen.map((q, i) => <path key={i} data-teil="traufe" d={linie(q)} stroke={css(f.blech)} strokeWidth="0.14" strokeLinecap="butt" fill="none" />)}
    </g>
  );
  // Die Stirn eines Quergiebels ist ein Stück Fassade, seine Wangen auch; sein Dach ist Ziegel (dach.ts).
  if (t.quer && t.art === 'lukarneDach') return <g><path d={d} fill={css(imSchatten(f.dach, 0.9))} /><path d={d} data-teil="quergiebel" fill={`url(#${id}-z)`} stroke={TINTE} strokeWidth="0.04" strokeLinejoin="round" /></g>;
  if (t.quer && t.art === 'lukarneFenster' && w > 0.3) return <g data-teil="lukarnenfenster"><FensterBild u0={u0} u1={u1} z0={z0} z1={z1} n={Math.max(1, Math.ceil(w / FLUEGEL - 1e-9))} k={k} id={id} leibung={0.14} /><GelaenderBild u0={u0} u1={u1} z0={z0} z1={z0 + 1} farbe={css(f.gelaender)} /></g>;
  if (t.art === 'giebel' || (t.quer && t.art === 'lukarneWand')) return (
    <g>
      {/* Ohne Strich an der Unterkante: die Giebelwand ist eine Mauer vom Boden bis zum First. */}
      <path d={d} data-teil={t.quer ? 'quergiebelwand' : 'giebelwand'} fill={css(f.wand)} stroke={css(f.wand)} strokeWidth="0.1" strokeLinejoin="round" />
      {k.stoff !== 'putz' && <path d={d} fill={`url(#${id}-${k.stoff})`} />}
      {/* Der Schatten des Ortgangs auf der Mauer. */}
      {(t.giebelKanten ?? []).map((q, i) => <path key={i} d={linie(q)} transform="translate(0,0.28)" stroke={SCHATTEN} strokeWidth="0.3" fill="none" />)}
    </g>
  );
  // Dacheinschnitt: die Öffnung dunkel, darin Rückwand und Glastür; die Brüstung ist das Dach selbst.
  if (t.art.startsWith('einschnitt')) return <path d={d} data-teil={t.art === 'einschnitt' ? 'dacheinschnitt' : t.art === 'einschnittGlas' ? 'einschnittglas' : 'einschnittwand'} fill={t.art === 'einschnitt' ? css(imSchatten(f.loggia, 0.5)) : t.art === 'einschnittGlas' ? `url(#${id}-g)` : css(imSchatten(f.loggia, 0.86))} stroke={t.art === 'einschnittGlas' ? css(f.rahmen) : TINTE} strokeWidth={t.art === 'einschnittGlas' ? 0.07 : 0.025} strokeLinejoin="round" />;
  // Loggia im Giebel: offen bis zum Boden, mit Geländer, wie die Loggien der Fassade darunter.
  if (t.art === 'giebelLoggia') return <g data-teil="giebelloggia"><path d={d} fill={css(f.loggia)} />{w > 0.3 && t.glas && <><FensterBild {...t.glas} n={Math.max(1, Math.ceil((t.glas.u1 - t.glas.u0) / FLUEGEL - 1e-9))} k={k} id={id} leibung={0} /><rect data-teil="giebelloggiaglas" x={r2(t.glas.u0)} y={r2(Y(t.glas.z1))} width={r2(t.glas.u1 - t.glas.u0)} height={r2(t.glas.z1 - t.glas.z0)} fill="none" /></>}<path d={d} fill={`url(#${id}-l)`} stroke="hsl(230 18% 10% / 0.55)" strokeWidth="0.04" />{w > 0.3 && <GelaenderBild u0={u0} u1={u1} z0={z0} z1={z0 + 1} farbe={css(f.gelaender)} />}</g>;
  // Glas des Dachgeschosses, im Giebel und in der Dachfläche: Rahmen und Flügel bis 1.20 m wie an der Fassade.
  if (t.art === 'giebelFenster' || t.art === 'dachFenster') return (
    <g data-teil={t.art === 'giebelFenster' ? 'giebelfenster' : 'dachfenster'}>
      <FensterBild u0={u0} u1={u1} z0={z0} z1={z1} n={Math.max(1, Math.ceil(w / FLUEGEL - 1e-9))} k={k} id={id} leibung={t.art === 'giebelFenster' && w > 0.3 ? 0.14 : 0} />
      {t.art === 'giebelFenster' && z1 - z0 > 1.9 && <GelaenderBild u0={u0} u1={u1} z0={z0} z1={z0 + 1} farbe={css(f.gelaender)} />}
    </g>
  );
  // Die Lukarne ist ein eigener Körper, ganz in Blech: von der Seite stand sonst ein Kasten mit rotem Band neben dem
  // Giebel, wie ein zweites Dach (24. Dezember, Kloten).
  if (t.art === 'lukarneFenster' && w > 0.3) return <g data-teil="lukarnenfenster"><FensterBild u0={u0} u1={u1} z0={z0} z1={z1} n={Math.max(1, Math.ceil(w / FLUEGEL - 1e-9))} k={k} id={id} leibung={0.06} /></g>;
  const fill = t.art === 'lukarneDach' || t.art === 'aufbauDach' ? css(imSchatten(f.blech, 0.82)) : t.art === 'lukarneWand' || t.art === 'aufbau' ? css(f.blech) : t.art === 'lukarneFenster' ? css(f.rahmen) : css(imSchatten(f.blech, 0.9));
  return <path d={d} data-teil={t.art === 'kamin' ? 'kamin' : t.art.startsWith('aufbau') ? 'schachtkopf' : 'lukarne'} fill={fill} stroke={TINTE} strokeWidth="0.022" strokeLinejoin="round" />;
}

/** Der Ortgang über einem Giebel, 0.40 m vor der Fassade: er steht vor jedem Dach, das seitlich an ihn stösst. */
function OrtgangBild({ t }: { t: AnsichtDachTeil }) {
  return <g>{(t.giebelKanten ?? []).map(([[u0, z0], [u1, z1]], i) => {
    const l = Math.hypot(u1 - u0, z1 - z0) || 1, du = ((u1 - u0) / l) * VORDACH_DACH, dz = ((z1 - z0) / l) * VORDACH_DACH, oben = z1 > z0;
    // Am First treffen sich die zwei Bretter; nur an der Traufe steht der Ortgang vor.
    return <path key={i} data-teil="ortgang" d={`M${r2(u0 - (oben ? du : 0))},${r2(-(z0 - (oben ? dz : 0)))}L${r2(u1 + (oben ? 0 : du))},${r2(-(z1 + (oben ? 0 : dz)))}`} stroke={css(imSchatten(t.kleid.toene.dach, 0.72))} strokeWidth="0.16" strokeLinecap="round" fill="none" />;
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

export function AnsichtBild({ a }: { a: Ansicht }) {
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
    { tiefe: 0, el: <FassadeBild key="f" a={a} id={id} schraeg={schraeg} /> },
    ...nebenan.map((n, i) => ({ tiefe: n.tiefe, el: <g key={`n${i}`} transform={`translate(${r2(n.du)},0)`}><FassadeBild a={{ ...n.a, dachTeile: a.dachTeile }} id={id} schraeg={schraeg} /></g> })),
    // Der Hang hinter der vordersten Fassade, Schicht um Schicht: er deckt den Fuss der zurückliegenden Häuser und senkt
    // sich vor ihnen bis zur Geländelinie. Die Linie am Fuss eines Hauses ist kräftiger.
    ...schichten.map((s, i) => ({ tiefe: s.tiefe, el: <g key={`h${i}`} data-teil="hang">
      <path d={`${zug(s.punkte)}V${yu}H${r2(x0)}Z`} fill="hsl(var(--background))" />
      <path d={`${zug(s.punkte)}V${yu}H${r2(x0)}Z`} fill="hsl(var(--foreground) / 0.06)" />
      <path data-teil="hanglinie" d={zug(s.punkte)} fill="none" stroke="hsl(var(--foreground) / 0.28)" strokeWidth="0.03" />
      {(s.fuss ?? []).map(([u0, u1]) => <path key={u0} data-teil="hausfuss" d={zug(s.punkte.filter(q => q[0] >= u0 - 0.01 && q[0] <= u1 + 0.01))} fill="none" stroke="hsl(var(--foreground))" strokeWidth="0.08" />)}
    </g> })),
    ...(a.dachTeile ?? []).map((t, i) => ({ tiefe: t.tiefe - 1e-6, el: <DachTeilBild key={`d${i}`} t={t} id={id} /> })),
    ...(a.dachTeile ?? []).flatMap((t, i) => (t.giebelKanten?.length ? [{ tiefe: t.tiefe - VORDACH_DACH - 2e-6, el: <OrtgangBild key={`o${i}`} t={t} /> }] : [])),
  ];
  stuecke.sort((p, q) => q.tiefe - p.tiefe);
  return (
    <figure className="min-w-0 space-y-1">
      <figcaption className={ETIKETT}>Ansicht {a.richtung}{rolle ? <span className="normal-case tracking-normal"> · {rolle}</span> : null}</figcaption>
      <svg viewBox={`${x0} ${yo} ${x1 - x0} ${yb - yo}`} className="block h-auto w-full" preserveAspectRatio="xMidYMax meet" style={{ maxHeight: '26rem' }} role="img" aria-label={`Ansicht ${a.richtung}, ${de(rechts - links, 1)} m breit, ${a.dachform.art === 'sattel' ? `First ${de(a.dachform.first - a.eg, 1)}` : `Dachrand ${de(a.dach - a.eg, 1)}`} m über dem Erdgeschoss`}>
        <defs>
          <Material id={`${id}-holz`} art="holz" />
          <Material id={`${id}-klinker`} art="klinker" />
          <Glas id={id} />
          {/* Ziegel in Lagen von 0.35 m über der Farbe des Dachs (kleid.ts). */}
          <pattern id={`${id}-z`} patternUnits="userSpaceOnUse" width="0.5" height="0.35">
            <line x1="0" x2="0.5" y1="0.335" y2="0.335" stroke="hsl(20 20% 10% / 0.34)" strokeWidth="0.026" />
            <line x1="0.25" x2="0.25" y1="0" y2="0.34" stroke="hsl(20 20% 10% / 0.13)" strokeWidth="0.012" />
            <line x1="0" x2="0.5" y1="0.04" y2="0.04" stroke="hsl(30 30% 92% / 0.16)" strokeWidth="0.02" />
          </pattern>
          <pattern id={`${id}-e`} patternUnits="userSpaceOnUse" width="0.6" height="0.6" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="0.6" stroke="hsl(var(--foreground) / 0.25)" strokeWidth="0.03" /></pattern>
        </defs>
        {stuecke.map(x => x.el)}
        {/* Ohne Dachmodell (alte Aufrufe): das Dach aus dem Umriss der Ansicht. */}
        {!schraeg && a.dachform.art === 'sattel' && <g data-teil="dach">
          {a.kamin && <rect data-teil="kamin" x={r2(a.kamin.u0)} y={r2(Y(a.kamin.z1))} width={r2(a.kamin.u1 - a.kamin.u0)} height={r2(a.kamin.z1 - a.dach)} fill="hsl(var(--muted-foreground))" stroke="hsl(var(--foreground))" strokeWidth="0.03" />}
          <path d={`M${dachUmriss(a)!.map(([u, z]) => `${r2(u)},${r2(Y(z))}`).join('L')}Z`} data-teil={a.dachform.giebel && a.dachform.walm == null ? 'giebelwand' : 'dachflaeche'} fill={css(a.dachform.giebel && a.dachform.walm == null ? a.kleid.toene.wand : a.kleid.toene.dach)} stroke="hsl(var(--foreground))" strokeWidth="0.05" strokeLinejoin="round" />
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

/** Im Dunkeln liegt das Gelände dunkel da: in den hellen Tönen stand das Bild als heller Kasten auf der Seite (2. Januar 2027). Die Häuser behalten ihre Farbe. */
const NACHT: Record<string, string> = {
  gelaende: 'dark:fill-[rgb(46_48_50)] dark:stroke-[rgb(78_80_82)]', gelaendeKante: 'dark:fill-[rgb(66_63_58)] dark:stroke-[rgb(84_80_74)]', gelaendeKanteSchatten: 'dark:fill-[rgb(52_49_45)] dark:stroke-[rgb(84_80_74)]', grundstueck: 'dark:fill-[rgb(62_76_58)]',
  weg: 'dark:fill-[rgb(108_103_95)]', parkfeld: 'dark:fill-[rgb(92_91_88)]', platz: 'dark:fill-[rgb(140_128_110)]', treppe: 'dark:fill-[rgb(112_109_103)]', treppeOben: 'dark:fill-[rgb(138_134_127)]', stuetzmauer: 'dark:fill-[rgb(104_101_96)]', mauerKrone: 'dark:fill-[rgb(138_134_128)]',
  schatten: 'dark:fill-[rgb(0_0_0_/_0.34)]', hoehenlinie: 'dark:stroke-[rgb(210_212_200_/_0.28)]', grenze: 'dark:stroke-[rgb(225_226_220_/_0.6)]',
};

export function Axonometrie({ s, f: fa, grundstueck, gelaende, wechsel = false }: { s: Szenario; f: Fassade; grundstueck: Variante['baufeld']['grundstueck']; gelaende: Gelaende | null; /** Mit Knopf für die andere Seite des Hauses; im Druck ohne. */ wechsel?: boolean }) {
  const [hinten, setHinten] = useState(false), erster = blickWahl(fa.projekt), andere = gegenueber(erster);
  const { flaechen, rahmen, blick } = axonometrie(fa.projekt, fa.dicke, grundstueck, gelaende, hinten ? andere : erster);
  const [x0, y0, x1, y1] = rahmen, rand = 0.5;
  const amHang = flaechen.some(f => f.art === 'gelaende');
  // Was zum Haus gehört, bringt seine Farbe mit (kleid.ts); hier stehen Boden, Wege und Mauern.
  const fest: Record<string, string> = {
    weg: 'rgb(216 210 200)', parkfeld: 'rgb(208 205 199)', rampe: 'rgb(122 120 116)', rampeMauer: 'rgb(168 165 159)', rampeTor: 'rgb(52 52 54)', schatten: 'hsl(230 18% 14% / 0.17)', schlagschatten: 'hsl(230 18% 14% / 0.2)', gelaende: 'rgb(237 235 229)', gelaendeKante: 'rgb(214 207 195)', gelaendeKanteSchatten: 'rgb(188 181 169)',
    stuetzmauer: 'rgb(162 158 151)', mauerKrone: 'rgb(208 204 197)', treppe: 'rgb(176 172 165)', treppeOben: 'rgb(212 208 201)', balkon: 'rgb(222 218 210)', balkonSchatten: 'rgb(170 166 160)', platz: 'rgb(206 194 174)', dach: 'rgb(226 224 217)', einschnitt: 'rgb(86 80 74)', grundstueck: 'rgb(204 213 186)', fenster: 'rgb(98 114 125)', loggia: 'rgb(86 80 74)', laibung: 'rgb(190 180 166)', bank: 'rgb(190 186 180)', kamin: 'rgb(140 136 130)',
  };
  const ohneFuellung = (art: string) => art === 'grenze' || art === 'stufen' || art === 'hoehenlinie' || art === 'linie';
  const fill = (f: (typeof flaechen)[number]) => (ohneFuellung(f.art) || f.deckt === 0 ? 'none' : f.ton ? css(f.ton, f.deckt ?? 1) : fest[f.art] ?? 'rgb(200 196 190)');
  const FEIN = 'hsl(230 10% 14% / 0.5)';
  // Wände, Fenster und Dach ohne eigenen Strich: ihre Kanten zieht «linie». Ein Haarstrich im selben Ton schliesst die Fugen zwischen den Flächen.
  const strich = (f: (typeof flaechen)[number]): [string, number] => {
    if (f.art === 'linie') return [f.ton ? css(f.ton) : 'hsl(230 10% 14% / 0.78)', f.strich ?? 0.05];
    if (f.deckt === 0 || ['weg', 'schatten', 'schlagschatten', 'glas', 'fenster', 'bank'].includes(f.art) || (amHang && f.art === 'grundstueck')) return ['none', 0];
    if (f.art === 'hoehenlinie') return ['hsl(60 8% 40% / 0.4)', 0.04];
    if (f.art === 'gelaende' || f.art === 'gelaendeKante' || f.art === 'gelaendeKanteSchatten') return ['hsl(40 8% 60%)', 0.04];
    if (f.art === 'grundstueck' || f.art === 'grenze') return [amHang ? 'hsl(230 10% 14% / 0.6)' : 'hsl(var(--foreground) / 0.5)', 0.06];
    if (f.art === 'gelaender') return [f.ton ? css(f.ton) : FEIN, 0.035];
    if (f.ton && (f.art.startsWith('wand') || f.art.startsWith('sockel') || f.art.startsWith('ziegel') || f.art === 'gesims')) return [css(f.ton), 0.02];
    return [FEIN, 0.03];
  };
  return (
    <figure className="min-w-0 space-y-1">
      <figcaption className={ETIKETT}>Axonometrie von {blick.name} · Schatten zur Mittagszeit, Grundstück{amHang ? ', Höhenlinien alle Meter' : ''}</figcaption>
      {wechsel && <button type="button" className="min-h-11 text-sm text-foreground underline underline-offset-4 print:hidden" onClick={() => setHinten(x => !x)}>Von {(hinten ? erster : andere).name} zeigen</button>}
      <svg viewBox={`${x0 - rand} ${y0 - rand} ${x1 - x0 + 2 * rand} ${y1 - y0 + 2 * rand}`} className="block h-auto max-h-[600px] w-full" role="img" aria-label={`Axonometrie der Variante ${s.name}`}>
        {flaechen.map((f, i) => { const [farbe, breit] = strich(f); return <path key={i} d={(f.ringe ?? [f.punkte]).map(r => `M${r.map(p => p.map(r2).join(',')).join('L')}${ohneFuellung(f.art) ? '' : 'Z'}`).join('')} fill={fill(f)} stroke={farbe} strokeDasharray={f.art === 'grundstueck' || f.art === 'grenze' ? '0.8 0.3 0.15 0.3' : undefined} strokeWidth={breit} strokeLinejoin="round" strokeLinecap="round" className={NACHT[f.art]} data-art={f.art} />; })}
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
        {ergebnis.nichtErreicht.length > 0 && <p className="text-sm text-muted-foreground">Hier nicht erreichbar oder nicht besser: {ergebnis.nichtErreicht.map(x => `«${x.name}» (${x.grund})`).join('; ')}.</p>}
        <p className="text-sm"><span className="font-medium">{s.name}:</span> {s.ziel}.</p>

        <div className={`${TAFEL} space-y-4 p-3 sm:p-4`}>
          <p className={ETIKETT}>Aussehen · {kleidVon(haus, projekt.wand).name}</p>
          <div className="flex flex-wrap gap-2 print:hidden" role="group" aria-label="Aussenwand">
            {s.fassaden.map(f => <button key={f.art} type="button" aria-pressed={f.art === fa.art} onClick={() => setWahl(s.id, f.art)} className={`min-h-11 rounded-[3px] border px-3 text-left text-sm ${f.art === fa.art ? 'bg-foreground/[0.06] font-medium' : ''}`}>{WAND_KURZ[f.art]} <span className="font-normal text-muted-foreground tabular-nums">{de(f.hnf)} m²</span></button>)}
            {/* Die übrigen Aussenwände kommen zuletzt (rechnen.ts): ihr Platz steht schon da. */}
            {ergebnis.laeuft && (Object.keys(WAND_KURZ) as WandArt[]).filter(a => !s.fassaden.some(f => f.art === a)).map(a => <button key={a} type="button" disabled className="min-h-11 rounded-[3px] border px-3 text-left text-sm text-muted-foreground">{WAND_KURZ[a]} <span className="tabular-nums">folgt</span></button>)}
          </div>
          {haus.gestalt && <p className="text-sm" data-teil="haustyp"><span className="font-medium">{haus.gestalt.typName}{projekt.haeuser.length > 1 ? ` (${haus.name})` : ''}:</span> {haus.gestalt.grund}{projekt.sprache?.ausnahme ? ` ${projekt.sprache.ausnahme}` : ''} <span className="text-muted-foreground">Quellen: {haus.gestalt.quellen.map(q => q.text).join('; ')}.</span></p>}
          <p className="text-sm" data-teil="kleid"><span className="font-medium">Kleid:</span> {kleidSatz(projekt.haeuser, projekt.wand)} <span className="text-muted-foreground">{KLEID_QUELLE.text}.</span></p>
          {/* 24. Dezember, Julian: «so baut kein Schwein ... Zeichnungen, die nicht der Realität entsprechen». Seither ein Dach
              aus dem Dachmodell (dach.ts) für Ansicht und Axonometrie: Traufe und Walm oder Giebel, Lukarnen, Kamin, Vordach,
              Gesimse; zusammengebaute Häuser unter einem Dach. */}
          <p className="text-sm" data-teil="figur"><span className="font-medium">Figur:</span> {s.figur.name}{s.figur.art !== 'studie' ? `, ${s.ziel.split(';')[0]}` : ''}.</p>
          {!frei && <p className="text-sm text-muted-foreground" data-teil="ansichten-in-arbeit">{huelleSatz(projekt)}</p>}
          {frei && <Axonometrie wechsel s={s} f={fa} grundstueck={variante.baufeld.grundstueck} gelaende={gelaende} />}
          {gebaeude.length > 1 && (
            <div className="flex flex-wrap gap-2 print:hidden">
              {gebaeude.map((i, n) => <button key={i} type="button" aria-pressed={n === Math.min(hausNr, gebaeude.length - 1)} onClick={() => setHausNr(n)} className={`min-h-11 rounded-[3px] border px-3 text-sm ${n === Math.min(hausNr, gebaeude.length - 1) ? 'bg-foreground/[0.06] font-medium' : ''}`}>{gruppen[i].map(j => projekt.haeuser[j].name).join(' und ')}</button>)}
            </div>
          )}
          {frei && <><div className="grid grid-cols-1 gap-4 md:grid-cols-2" data-teil="ansichten">
            {bilder.map(a => <AnsichtBild key={`${a.haus} ${a.seite}`} a={a} />)}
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
      <Bauprojekt key={`${s.id}-${fa.art}`} projekt={projekt} variante={variante} name={`${name} ${s.name}`} kanton={kanton} folgt={folgt} />
    </>
  );
}
