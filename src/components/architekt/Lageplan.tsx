import { useEffect, useMemo, useRef, useState } from 'react';
import { abstandPunktStrecke, enthaelt, rahmen, type Flaeche, type Punkt } from '@/lib/architekt/geometrie';
import { linieImRahmen, mitte } from '@/lib/architekt/lage';
import type { Baufeld, Baukoerper, Lage } from '@/lib/architekt/typen';
import { lageplanAusschnitt } from '@/components/architekt/plan';

/**
 * Der Lageplan der Studie: was amtlich vermessen ist (Strassen, Nachbarn,
 * Häuser, Baulinien, Gewässerraum), darauf das Baufeld und die Häuser der
 * gewählten Variante. Norden oben, Massstab unten links.
 *
 * Gezeichnet wird in Metern (`viewBox`), damit jedes Mass stimmt. Schrift
 * und Linien sollen auf jedem Gerät gleich gross sein: darum misst das Bild
 * seine Breite und rechnet Bildpunkte in Meter um, statt eine feste Grösse
 * in Metern zu setzen (auf dem iPhone wäre sie winzig, am Computer riesig).
 */

/** Höher wird der Plan nicht (Klasse max-h-[560px]): sonst füllt ein langes Grundstück am Computer den ganzen Bildschirm. Im Druck 12 cm, damit er auf der ersten Seite Platz hat. */
const HOECHSTENS = 560;
/** Breite, mit der gerechnet wird, bevor gemessen ist (iPhone, 390 px abzüglich Rändern). */
const BREITE_VORAB = 326;

const WASSER = 'rgb(47 128 237 / 0.16)';
const WASSER_LINIE = 'rgb(47 128 237 / 0.7)';
const WALD = 'rgb(36 161 90 / 0.14)';
/** Strichpunkt der Schnittlinie, im Plan und in der Legende gleich. */
const SCHNITTLINIE = '10 3 2 3';
const STRASSENRAUM = new Set(['strasse', 'trottoir', 'verkehrsinsel', 'weg']);

const zahl = (n: number) => (Math.round(n * 100) / 100).toString();
const masse = (k: Baukoerper) => `${k.laenge.toFixed(1)} × ${k.tiefe.toFixed(1)} m`;

export function Lageplan({ lage, feld, koerper, dazu, titel, schnitt }: {
  lage: Lage;
  /** Das Baufeld der gewählten Variante; ohne Variante das Feld mit den Grundabständen. */
  feld: Baufeld;
  koerper: Baukoerper[];
  /** Nummern der Nachbarparzellen, die zum Grundstück gehören. */
  dazu?: string[];
  /** Für Bildschirmleser: was der Plan zeigt. */
  titel: string;
  /** Die Linie des Schnitts A–A und wohin er schaut: wie im Plan eines Architekten, mit Pfeilen an beiden Enden. */
  schnitt?: { a: Punkt; b: Punkt; blick: Punkt } | null;
}) {
  const [x0, y0, x1, y1] = useMemo(() => lageplanAusschnitt(feld.grundstueck), [feld.grundstueck]);
  const W = x1 - x0, H = y1 - y0;

  // Wie gross das Bild auf dem Schirm ist. Ohne Messung (erster Aufbau, Druck) gilt die Breite des iPhones.
  const bild = useRef<SVGSVGElement>(null);
  const [gemessen, setGemessen] = useState<{ b: number; h: number } | null>(null);
  useEffect(() => {
    const el = bild.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const messen = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) setGemessen(v => (v && Math.abs(v.b - r.width) < 0.5 && Math.abs(v.h - r.height) < 0.5 ? v : { b: r.width, h: r.height }));
    };
    messen();
    const ro = new ResizeObserver(messen);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const b = gemessen?.b ?? BREITE_VORAB, h = gemessen?.h ?? Math.min(HOECHSTENS, (BREITE_VORAB * H) / W);
  /** Bildpunkte je Meter. */
  const k = Math.min(b / W, h / H);
  // Ist das Bild breiter oder höher, als das Grundstück braucht, zeigt es mehr Umgebung statt leerer Ränder.
  const mehrX = Math.max(0, b / k - W), mehrY = Math.max(0, h / k - H);
  const links = -mehrX / 2, oben = -mehrY / 2, breite = W + mehrX, hoehe = H + mehrY;
  /** Bildpunkte in Meter: für Schrift und Abstände, die auf dem Schirm fest sein sollen. */
  const px = (n: number) => n / k;

  const teile = useMemo(() => {
    const P = (p: Punkt | number[]) => `${zahl(p[0] - x0)},${zahl(y1 - p[1])}`;
    const pfad = (f: Flaeche) => f.map(v => v.map(r => `M${r.map(P).join('L')}Z`).join('')).join('');
    const ring = (r: Punkt[]) => `M${r.map(P).join('L')}Z`;
    // Nur was in der Nähe des Ausschnitts liegt: der Umkreis der Lage reicht weiter, als der Plan zeigt.
    const nah = (f: Flaeche) => { const [a, c, d, e] = rahmen(f); return d >= x0 - 60 && a <= x1 + 60 && e >= y0 - 60 && c <= y1 + 60; };
    const boden = lage.boden.filter(bo => nah(bo.umriss));
    // Für die Legende: was den Ausschnitt um das Grundstück wirklich berührt. Ein Wald 50 m weiter steht nicht im Bild.
    const imPlan = (f: Flaeche) => { const [a, c, d, e] = rahmen(f); return d >= x0 && a <= x1 && e >= y0 && c <= y1; };
    const haeuser = boden.filter(bo => bo.art === 'gebaeude').map(bo => ({ d: pfad(bo.umriss), weg: enthaelt(feld.grundstueck, mitte(bo.umriss)) }));
    // Dazugenommene Nachbarn gehören zum Grundstück: ihre Grenze zur Hauptparzelle fällt weg, also auch ihre Linie.
    const eigene = new Set(dazu);
    const nachbarn = lage.nachbarn.filter(n => !eigene.has(n.nummer) && nah(n.umriss)).map(n => {
      const [a, c, d, e] = rahmen(n.umriss);
      const m = mitte(n.umriss);
      // Wie weit die Nummer von der Grenze des Grundstücks steht: auf der kräftigen Linie liest sie niemand.
      const zurGrenze = Math.min(...feld.grundstueck.flatMap(v => v.flatMap(r => r.map((p, i) => abstandPunktStrecke(m, p, r[(i + 1) % r.length])))));
      return { nummer: n.nummer, d: pfad(n.umriss), x: m[0] - x0, y: y1 - m[1], breite: d - a, hoehe: e - c, innen: enthaelt(n.umriss, m), zurGrenze };
    });
    const weit: [number, number, number, number] = [x0 - 60, y0 - 60, x1 + 60, y1 + 60];
    return {
      strassen: boden.filter(bo => STRASSENRAUM.has(bo.art)).map(bo => pfad(bo.umriss)).join(''),
      wasser: boden.filter(bo => bo.art === 'gewaesser').map(bo => pfad(bo.umriss)).join(''),
      wald: boden.filter(bo => bo.art === 'wald').map(bo => pfad(bo.umriss)).join(''),
      zeigt: {
        wald: boden.some(bo => bo.art === 'wald' && imPlan(bo.umriss)),
        strassen: boden.some(bo => STRASSENRAUM.has(bo.art) && imPlan(bo.umriss)),
        gewaesserraum: lage.sperrflaechen.some(sp => imPlan(sp.umriss)),
        baulinien: lage.baulinien.some(l => l.verkehr && linieImRahmen(l.linie, [x0, y0, x1, y1]).length > 0),
      },
      haeuser, nachbarn,
      baulinien: lage.baulinien.filter(l => l.verkehr).flatMap(l => linieImRahmen(l.linie, weit)).map(l => `M${l.map(P).join('L')}`).join(''),
      gewaesserraum: lage.sperrflaechen.filter(s => nah(s.umriss)).map(s => pfad(s.umriss)).join(''),
      grundstueck: pfad(feld.grundstueck),
      baufeld: pfad(feld.flaeche),
      neubau: koerper.map(kp => {
        const voll = kp.geschosse.find(g => g.art === 'voll'), attika = kp.geschosse.find(g => g.art === 'attika');
        // Die Schrift liegt längs im Haus und steht nie auf dem Kopf.
        let grad = (-kp.richtung * 180) / Math.PI;
        while (grad > 90) grad -= 180;
        while (grad <= -90) grad += 180;
        return {
          voll: voll ? ring(voll.umriss) : '', attika: attika ? ring(attika.umriss) : '',
          x: kp.mitte[0] - x0, y: y1 - kp.mitte[1], grad, laenge: kp.laenge,
          // Wo ein Attika steht, liegt die Schrift darauf: es ist schmaler als das Haus.
          tiefe: attika ? Math.hypot(attika.umriss[2][0] - attika.umriss[1][0], attika.umriss[2][1] - attika.umriss[1][1]) : kp.tiefe,
          text: masse(kp),
        };
      }),
    };
  }, [lage, feld, koerper, dazu, x0, y0, x1, y1]);

  // Eine Nummer steht nur, wo sie ganz im Bild liegt und weder den Nordpfeil (oben rechts) noch den Massstab (unten links) trifft.
  const imBild = (x: number, y: number, rand: number) => x >= links + rand && x <= links + breite - rand && y >= oben + rand && y <= oben + hoehe - rand
    && !(x > links + breite - px(46) && y < oben + px(48)) && !(x < links + px(40) + 10 && y > oben + hoehe - px(48));
  const mitAttika = teile.neubau.some(n => n.attika), mitBestand = teile.haeuser.some(g => g.weg);
  const linie = { vectorEffect: 'non-scaling-stroke' as const, strokeLinejoin: 'round' as const };
  // Ein heller Saum um die Schrift: sie liegt auf Linien und Häusern und bleibt so lesbar.
  const saum = { paintOrder: 'stroke' as const, strokeWidth: px(3), strokeLinejoin: 'round' as const };

  return (
    <figure className="space-y-2">
      <svg ref={bild} role="img" aria-label={titel} viewBox={`${zahl(links)} ${zahl(oben)} ${zahl(breite)} ${zahl(hoehe)}`} preserveAspectRatio="xMidYMid meet"
           className="block max-h-[560px] w-full max-w-full rounded-[3px] border bg-secondary/50 print:max-h-[12cm]" style={{ aspectRatio: `${zahl(W)} / ${zahl(H)}` }}>
        {teile.strassen && <path data-teil="strassen" d={teile.strassen} fillRule="evenodd" className="fill-foreground/[0.09]" />}
        {teile.wald && <path data-teil="wald" d={teile.wald} fillRule="evenodd" fill={WALD} />}
        {teile.wasser && <path data-teil="wasser" d={teile.wasser} fillRule="evenodd" fill={WASSER} />}
        {teile.nachbarn.map(n => <path key={n.nummer} data-teil="nachbar" d={n.d} fillRule="evenodd" fill="none" className="stroke-foreground/30" strokeWidth={0.75} {...linie} />)}
        <path d={teile.grundstueck} fillRule="evenodd" className="fill-card" />
        {teile.haeuser.map((g, i) => (
          <path key={i} data-teil={g.weg ? 'bestand' : 'gebaeude'} d={g.d} fillRule="evenodd"
                className={g.weg ? 'fill-foreground/[0.12] stroke-foreground/60' : 'fill-foreground/25'} strokeWidth={g.weg ? 1 : 0} strokeDasharray={g.weg ? '4 3' : undefined} {...linie} />
        ))}
        {teile.gewaesserraum && <path data-teil="gewaesserraum" d={teile.gewaesserraum} fillRule="evenodd" fill={WASSER} stroke={WASSER_LINIE} strokeWidth={1} strokeDasharray="2 3" {...linie} />}
        {teile.baufeld && <path data-teil="baufeld" d={teile.baufeld} fillRule="evenodd" className="fill-accent/10 stroke-accent" strokeWidth={1.25} {...linie} />}
        {teile.baulinien && <path data-teil="baulinie" d={teile.baulinien} fill="none" className="stroke-destructive" strokeWidth={1} strokeDasharray="6 4" {...linie} />}
        {teile.neubau.map((n, i) => (
          <g key={i}>
            {/* Deckend: was abgebrochen wird, scheint nicht durch das neue Haus. */}
            {n.voll && <path d={n.voll} className="fill-card" />}
            {n.voll && <path data-teil="haus" d={n.voll} className="fill-foreground/70 stroke-foreground" strokeWidth={1} {...linie} />}
            {n.attika && <path data-teil="attika" d={n.attika} className="fill-foreground stroke-foreground" strokeWidth={1} {...linie} />}
            {/* Die Masse nur, wo sie ins Haus passen: sonst stehen sie in der Liste daneben. */}
            {n.laenge * k >= n.text.length * 6.4 + 10 && n.tiefe * k >= 18 && (
              <text x={n.x} y={n.y} transform={`rotate(${zahl(n.grad)} ${zahl(n.x)} ${zahl(n.y)})`} fontSize={px(11)} textAnchor="middle" dominantBaseline="central"
                    className="fill-background font-medium">{n.text}</text>
            )}
          </g>
        ))}
        {schnitt && (() => {
          const A = [schnitt.a[0] - x0, y1 - schnitt.a[1]], B = [schnitt.b[0] - x0, y1 - schnitt.b[1]];
          // Im Bild zeigt y nach unten: der Blick nach Norden zeigt nach oben.
          const v = [schnitt.blick[0], -schnitt.blick[1]];
          const pfeil = (p: number[]) => `M${zahl(p[0])},${zahl(p[1])}l${zahl(v[0] * px(12))},${zahl(v[1] * px(12))}`
            + `M${zahl(p[0] + v[0] * px(12) - (v[0] * 4 - v[1] * 3) * px(1))},${zahl(p[1] + v[1] * px(12) - (v[1] * 4 + v[0] * 3) * px(1))}L${zahl(p[0] + v[0] * px(12))},${zahl(p[1] + v[1] * px(12))}`
            + `L${zahl(p[0] + v[0] * px(12) - (v[0] * 4 + v[1] * 3) * px(1))},${zahl(p[1] + v[1] * px(12) - (v[1] * 4 - v[0] * 3) * px(1))}`;
          // Die Buchstaben stehen hinter den Enden, in Richtung der Linie nach aussen.
          const l = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, e = [(B[0] - A[0]) / l, (B[1] - A[1]) / l];
          return (
            <g data-teil="schnittlinie">
              <path d={`M${zahl(A[0])},${zahl(A[1])}L${zahl(B[0])},${zahl(B[1])}`} fill="none" className="stroke-foreground" strokeWidth={1} strokeDasharray={SCHNITTLINIE} {...linie} />
              <path d={`${pfeil(A)}${pfeil(B)}`} fill="none" className="stroke-foreground" strokeWidth={1.5} {...linie} strokeLinecap="round" />
              <text x={A[0] - e[0] * px(9)} y={A[1] - e[1] * px(9)} fontSize={px(11)} textAnchor="middle" dominantBaseline="central" className="fill-foreground stroke-secondary font-medium" {...saum}>A</text>
              <text x={B[0] + e[0] * px(9)} y={B[1] + e[1] * px(9)} fontSize={px(11)} textAnchor="middle" dominantBaseline="central" className="fill-foreground stroke-secondary font-medium" {...saum}>A</text>
            </g>
          );
        })()}
        <path data-teil="grundstueck" d={teile.grundstueck} fillRule="evenodd" fill="none" className="stroke-foreground" strokeWidth={2.25} {...linie} />
        {teile.nachbarn.filter(n => n.innen && n.zurGrenze * k >= 14 && imBild(n.x, n.y, px(14)) && n.breite * k >= n.nummer.length * 6.5 + 14 && n.hoehe * k >= 22).map(n => (
          <text key={n.nummer} data-teil="nummer" x={n.x} y={n.y} fontSize={px(10)} textAnchor="middle" dominantBaseline="central"
                className="fill-muted-foreground stroke-secondary" {...saum}>{n.nummer}</text>
        ))}
        {/* Massstab: zehn Meter. */}
        <g data-teil="massstab">
          <path d={`M${zahl(links + px(12))},${zahl(oben + hoehe - px(16))}v${zahl(px(5))}h10v${zahl(-px(5))}`} fill="none" className="stroke-foreground" strokeWidth={1.5} {...linie} />
          <text x={links + px(12) + 5} y={oben + hoehe - px(21)} fontSize={px(11)} textAnchor="middle" className="fill-foreground stroke-secondary" {...saum}>10 m</text>
        </g>
        {/* Nordpfeil. */}
        <g data-teil="nord" transform={`translate(${zahl(links + breite - px(20))} ${zahl(oben + px(14))})`}>
          <path d={`M0,${zahl(px(22))}V${zahl(px(11))}M${zahl(-px(4.5))},${zahl(px(16))}L0,${zahl(px(10))}L${zahl(px(4.5))},${zahl(px(16))}`} fill="none" className="stroke-foreground" strokeWidth={1.5} {...linie} strokeLinecap="round" />
          <text x={0} y={px(6)} fontSize={px(11)} textAnchor="middle" className="fill-foreground stroke-secondary font-medium" {...saum}>N</text>
        </g>
      </svg>
      <figcaption className="space-y-1 text-xs text-muted-foreground">
        <ul className="flex flex-wrap gap-x-4 gap-y-1">
          <Zeichen was="Grundstück"><rect x={1.5} y={1.5} width={15} height={9} className="fill-card stroke-foreground" strokeWidth={2} /></Zeichen>
          <Zeichen was="Baufeld"><rect x={1} y={1} width={16} height={10} className="fill-accent/10 stroke-accent" strokeWidth={1.25} /></Zeichen>
          {teile.neubau.length > 0 && <Zeichen was={mitAttika ? 'Neubau, in der Mitte das Attika' : 'Neubau'}>
            <rect x={1} y={1} width={16} height={10} className="fill-foreground/70 stroke-foreground" strokeWidth={1} />
            {mitAttika && <rect x={1} y={3.5} width={16} height={5} className="fill-foreground" />}
          </Zeichen>}
          {mitBestand && <Zeichen was="Bestand, würde abgebrochen"><rect x={1} y={1} width={16} height={10} className="fill-foreground/[0.12] stroke-foreground/60" strokeWidth={1} strokeDasharray="4 3" /></Zeichen>}
          {schnitt && <Zeichen was="Schnitt A–A"><path d="M0,6H18" className="stroke-foreground" strokeWidth={1} strokeDasharray={SCHNITTLINIE} /></Zeichen>}
          {teile.zeigt.baulinien && <Zeichen was="Verkehrsbaulinie"><path d="M0,6H18" className="stroke-destructive" strokeWidth={1.25} strokeDasharray="6 4" /></Zeichen>}
          {teile.zeigt.gewaesserraum && <Zeichen was="Gewässerraum"><rect x={1} y={1} width={16} height={10} fill={WASSER} stroke={WASSER_LINIE} strokeWidth={1} strokeDasharray="2 3" /></Zeichen>}
          {teile.zeigt.wald && <Zeichen was="Wald"><rect x={0} y={1} width={18} height={10} fill={WALD} /></Zeichen>}
          {teile.zeigt.strassen && <Zeichen was="Strasse, Weg"><rect x={0} y={1} width={18} height={10} className="fill-foreground/[0.09]" /></Zeichen>}
        </ul>
        <p>Norden oben. Quelle: Amtliche Vermessung, Kanton Zürich, Stand {lage.stand.split('-').reverse().join('.')}.</p>
      </figcaption>
    </figure>
  );
}

function Zeichen({ was, children }: { was: string; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-1.5">
      <svg viewBox="0 0 18 12" aria-hidden className="h-3 w-[18px] shrink-0">{children}</svg>
      {was}
    </li>
  );
}
