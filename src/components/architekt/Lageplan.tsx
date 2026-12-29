import { MAUER, mauernVon } from '@/lib/architekt/projekt/stuetzmauer';
import { useEffect, useMemo, useRef, useState } from 'react';
import { abstandPunktStrecke, enthaelt, gemeinsam, rahmen, type Flaeche, type Punkt } from '@/lib/architekt/geometrie';
import { mitAttika as hatAttika } from '@/lib/architekt/projekt/dach-eintragen';
import { linieImRahmen, mitte } from '@/lib/architekt/lage';
import type { Baufeld, Baukoerper, Lage } from '@/lib/architekt/typen';
import type { Ort } from '@/lib/architekt/projekt/ort';
import { type Aussenraum, wegBreiten } from '@/lib/architekt/projekt/aussen';
import { band } from '@/lib/architekt/projekt/garage';
import { aussentreppen } from '@/lib/architekt/projekt/weg';
import { lageplanAusschnitt } from '@/components/architekt/plan';
import { namenSetzen, strassenLaden, STRASSEN_QUELLE, type Strasse } from '@/lib/architekt/strassennamen';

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
const WALD_LINIE = 'rgb(24 112 62 / 0.9)';
const GARTEN = 'rgb(36 161 90 / 0.22)';
const SONNE = 'rgb(232 160 32)';
/** Befestigte Flächen: Wege, Vorplätze, Zufahrt. */
const BELAG = 'hsl(30 5% 72%)';
/** Strichpunkt der Schnittlinie, im Plan und in der Legende gleich. */
const SCHNITTLINIE = '10 3 2 3';
const STRASSENRAUM = new Set(['strasse', 'trottoir', 'verkehrsinsel', 'weg']);

const zahl = (n: number) => (Math.round(n * 100) / 100).toString();
const masse = (k: Baukoerper) => `${k.laenge.toFixed(1)} × ${k.tiefe.toFixed(1)} m`;

/** Massstab des Situationsplans im Druck: der grösste aus 1:500, 1:1000, 1:2000, bei dem der Ausschnitt aufs Blatt passt. */
export function situationsMassstab(w: number, h: number, platz: { b: number; h: number }): number | null {
  return [500, 1000, 2000].find(m => (w * 1000) / m <= platz.b && (h * 1000) / m <= platz.h) ?? null;
}

export function Lageplan({ lage, feld, koerper, dazu, titel, schnitt, ort, aussen, situation, bestandBezeichnet, ohneNeubau = 'Bestand, bleibt: ein Neubau hat hier keinen Platz', abstaende, auflage, auflageLegende }: {
  /** Gemessene Abstände vom Neubau zu bestehenden Häusern nebenan (Quartiererhaltungszonen, huelle-q.ts). */
  abstaende?: { text: string; strecke: [Punkt, Punkt] }[];
  /** Was über dem Baufeld liegt, in Metern des Bildes gezeichnet: das vorgeschlagene Projekt neben dem Bestand (AnbauProjekt.tsx). */
  auflage?: (o: { P: (p: Punkt) => Punkt; px: (n: number) => number }) => React.ReactNode;
  auflageLegende?: { was: string; bild: React.ReactNode }[];
  lage: Lage;
  /** Der Bestand ist im Kernzonenplan bezeichnet: er wird nicht abgebrochen, nur umgebaut oder ersetzt (schutz.ts). */
  bestandBezeichnet?: boolean;
  /** Was beim Bestand steht, wenn kein Neubau gezeichnet ist: ob keiner Platz hat, weiss nur die Seite, nicht der leere Plan (gezeigt.ts, `ohneNeubau`). */
  ohneNeubau?: string;
  /** Das Baufeld der gewählten Variante; ohne Variante das Feld mit den Grundabständen. */
  feld: Baufeld;
  koerper: Baukoerper[];
  /** Nummern der Nachbarparzellen, die zum Grundstück gehören. */
  dazu?: string[];
  /** Für Bildschirmleser: was der Plan zeigt. */
  titel: string;
  /** Die Linie des Schnitts A–A und wohin er schaut: wie im Plan eines Architekten, mit Pfeilen an beiden Enden. */
  schnitt?: { a: Punkt; b: Punkt; blick: Punkt } | null;
  /** Der Ort (Zugang, Sonne, Gefälle): Pfeile im Plan, wie ein Architekt seine Analyse zeichnet. */
  ort?: Ort | null;
  /** Hauseingänge mit Vorplatz und Weg, Gärten der Erdgeschosswohnungen. */
  aussen?: Aussenraum | null;
  /**
   * Als Situationsplan (Plansprache Regel 50): Perimeter rot, Strassennamen aus dem Verzeichnis des Bundes, Kote EG
   * an jedem Haus, Balken 0-5-10-25 m; im Druck genau im Massstab `druck` (1:500 …), wo er aufs Blatt passt.
   */
  situation?: { druck?: { b: number; h: number }; strassen?: Strasse[] } | null;
}) {
  const [x0, y0, x1, y1] = useMemo(() => lageplanAusschnitt(feld.grundstueck), [feld.grundstueck]);
  const W = x1 - x0, H = y1 - y0;
  const [geladen, setGeladen] = useState<Strasse[]>([]);
  const strassen = situation?.strassen ?? geladen;
  useEffect(() => {
    // Im Test nie ins Netz; im Bericht lädt der Plan die Namen selbst.
    if (!situation || situation.strassen || import.meta.env.MODE === 'test' || typeof fetch === 'undefined') return;
    const ab = new AbortController();
    strassenLaden([x0 - 40, y0 - 40, x1 + 40, y1 + 40], ab.signal).then(setGeladen).catch(() => undefined);
    return () => ab.abort();
  }, [situation, x0, y0, x1, y1]);
  const druckMassstab = situation?.druck ? situationsMassstab(W, H, situation.druck) : null;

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
      // Eine Abstandslinie steht da, wo sie dem Baufeld etwas wegnimmt (Abnahme 25. Dezember: das Baufeld endete ohne Grund auf der Wiese).
      abstandslinien: (feld.abstandslinien ?? []).map(q => ({ ...q, d: q.linien.flatMap(l => linieImRahmen(l, weit)).map(l => `M${l.map(P).join('L')}`).join('') })).filter(q => q.d),
      gewaesserraum: lage.sperrflaechen.filter(s => nah(s.umriss)).map(s => pfad(s.umriss)).join(''),
      grundstueck: pfad(feld.grundstueck),
      gaerten: (aussen?.gaerten ?? []).map(g => pfad(g.garten)).join(''),
      sitzplaetze: (aussen?.gaerten ?? []).map(g => pfad(g.sitzplatz)).join(''),
      vorplaetze: (aussen?.eingaenge ?? []).map(e => pfad(e.vorplatz)).join(''),
      // Befestigt und in ihrer Breite (Hauptweg 1.80 m), nicht als Strich.
      wege: (aussen?.eingaenge ?? []).filter(e => e.weg).flatMap(e => band(e.weg!, e.breite).flatMap(v => gemeinsam([v], feld.grundstueck))).map(v => ring(v[0])).join(''),
      // Aussentreppen (weg.ts): Stufen quer zum Weg, in ihrer Breite, mit der Zahl der Stufen.
      aussentreppen: (aussen?.eingaenge ?? []).flatMap(e => aussentreppen(e).map(t => ({ d: t.striche.map(([a, b]) => `M${P(a)}L${P(b)}`).join(''), x: t.mitte[0] - x0, y: y1 - t.mitte[1], text: `${t.stufen} Stufen` }))),
      // Stützmauern im neuen Gelände (stuetzmauer.ts), mit ihrer grössten Höhe auf der Seite des höheren Bodens.
      mauern: mauernVon(koerper[0]).map(w => {
        const q = w.punkte, i = Math.max(1, Math.min(q.length - 1, Math.round(q.length / 2))), l = Math.hypot(q[i].p[0] - q[i - 1].p[0], q[i].p[1] - q[i - 1].p[1]) || 1;
        return { hoehe: w.hoehe, d: `M${q.map(x => P(x.p)).join('L')}`, x: (q[i].p[0] + q[i - 1].p[0]) / 2 - x0, y: y1 - (q[i].p[1] + q[i - 1].p[1]) / 2, n: [(q[i].p[1] - q[i - 1].p[1]) / l, (q[i].p[0] - q[i - 1].p[0]) / l], text: w.hoehe >= MAUER.schrift ? `Mauer ${w.hoehe.toFixed(2)}` : '' };
      }),
      zufahrt: (aussen?.park?.zufahrt ?? []).map(ring).join(''),
      parkfelder: (aussen?.park?.felder ?? []).map(ring).join(''),
      garage: aussen?.park?.umriss.length ? { d: ring(aussen.park.umriss), rampe: aussen.park.rampe.ring ? ring(aussen.park.rampe.ring) : '', rampeMitte: aussen.park.rampe.ring ? [aussen.park.rampe.ring.reduce((s, q) => s + q[0], 0) / 4 - x0, y1 - aussen.park.rampe.ring.reduce((s, q) => s + q[1], 0) / 4] : null, x: aussen.park.umriss.reduce((s, q) => s + q[0], 0) / aussen.park.umriss.length - x0, y: y1 - aussen.park.umriss.reduce((s, q) => s + q[1], 0) / aussen.park.umriss.length, text: `Tiefgarage, ${aussen.park.unterirdisch} P` } : null,
      tueren: (aussen?.eingaenge ?? []).map(e => ({ x: e.tuer[0] - x0, y: y1 - e.tuer[1] })),
      zugang: ort?.zugang ? (() => {
        // Der Pfeil steht, wo der gezeichnete Weg beginnt: am Rainweg 3 in Horgen zeigte er auf die Ecke an der Strasse, der Weg kam vom Rainweg.
        const { mitte: m, richtung } = ort.zugang!, enden = (aussen?.eingaenge ?? []).filter(e => e.weg && e.weg.length > 1).map(e => { const [q, p] = e.weg!.slice(-2); return { p, w: Math.atan2(p[1] - q[1], p[0] - q[0]), d: Math.hypot(p[0] - m[0], p[1] - m[1]) }; }).sort((a, b) => a.d - b.d);
        const z = enden.length ? enden[0] : { p: m, w: richtung };
        return { x: z.p[0] - x0, y: y1 - z.p[1], w: z.w };
      })() : null,
      baufeld: pfad(feld.flaeche),
      neubau: koerper.map(kp => {
        const voll = kp.geschosse.find(g => g.art === 'voll'), attika = hatAttika(kp) ? kp.geschosse.find(g => g.art === 'attika') : undefined;
        // Die Schrift liegt längs im Haus und steht nie auf dem Kopf.
        let grad = (-kp.richtung * 180) / Math.PI;
        while (grad > 90) grad -= 180;
        while (grad <= -90) grad += 180;
        return {
          voll: voll ? ring(voll.umriss) : '', attika: attika ? ring(attika.umriss) : '',
          x: kp.mitte[0] - x0, y: y1 - kp.mitte[1], grad, laenge: kp.laenge,
          // Wo ein Attika steht, liegt die Schrift darauf: es ist schmaler als das Haus.
          tiefe: attika && !attika.unterDach && attika.umriss.length === 4 ? Math.hypot(attika.umriss[2][0] - attika.umriss[1][0], attika.umriss[2][1] - attika.umriss[1][1]) : kp.tiefe,
          text: kp.geschosse.some(g => g.art === 'voll' && g.umriss.length > 4) ? `${Math.round(voll!.gf)} m²` : masse(kp), kote: kp.kote,
        };
      }),
    };
  }, [lage, feld, koerper, dazu, aussen, ort, x0, y0, x1, y1]);
  // Ein Pfeil von p in Richtung w (Landesnetz, 0 = Ost) der Länge l Bildpunkte: im Bild zeigt y nach unten.
  const pfeil = (x: number, y: number, w: number, l: number) => {
    const dx = Math.cos(w), dy = -Math.sin(w), ex = x + dx * px(l), ey = y + dy * px(l), s = px(5);
    return `M${zahl(x)},${zahl(y)}L${zahl(ex)},${zahl(ey)}M${zahl(ex - dx * s - dy * s * 0.7)},${zahl(ey - dy * s + dx * s * 0.7)}L${zahl(ex)},${zahl(ey)}L${zahl(ex - dx * s + dy * s * 0.7)},${zahl(ey - dy * s - dx * s * 0.7)}`;
  };
  const fall = ort?.gelaende?.fall ?? null;

  // Eine Nummer steht nur, wo sie ganz im Bild liegt und weder den Nordpfeil (oben rechts) noch den Massstab (unten links) trifft.
  const imBild = (x: number, y: number, rand: number) => x >= links + rand && x <= links + breite - rand && y >= oben + rand && y <= oben + hoehe - rand
    && !(x > links + breite - px(46) && y < oben + px(48)) && !(x < links + px(40) + 10 && y > oben + hoehe - px(48));
  const namen = situation ? namenSetzen(strassen, [x0 + links, y1 - oben - hoehe, x0 + links + breite, y1 - oben], px(30), px(70)) : [];
  const mitAttika = teile.neubau.some(n => n.attika), mitBestand = teile.haeuser.some(g => g.weg);
  const linie = { vectorEffect: 'non-scaling-stroke' as const, strokeLinejoin: 'round' as const };
  // Ein heller Saum um die Schrift: sie liegt auf Linien und Häusern und bleibt so lesbar.
  const saum = { paintOrder: 'stroke' as const, strokeWidth: px(3), strokeLinejoin: 'round' as const };

  return (
    <figure className="space-y-2">
      <svg ref={bild} role="img" aria-label={titel} viewBox={`${zahl(links)} ${zahl(oben)} ${zahl(breite)} ${zahl(hoehe)}`} preserveAspectRatio="xMidYMid meet"
           className={`block max-h-[560px] w-full max-w-full rounded-[3px] border bg-secondary/50 print:max-h-[12cm] ${druckMassstab ? 'aui-massstaeblich' : ''}`}
           data-massstab={druckMassstab ?? undefined}
           style={{ aspectRatio: `${zahl(W)} / ${zahl(H)}`, ...(druckMassstab ? { '--druck-b': `${zahl((breite * 1000) / druckMassstab)}mm`, '--druck-h': `${zahl((hoehe * 1000) / druckMassstab)}mm` } as React.CSSProperties : {}) }}>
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
        {teile.abstandslinien.map(q => <path key={q.art} data-teil={q.art} d={q.d} fill="none" stroke={q.art === 'gewaesserabstand' ? WASSER_LINIE : WALD_LINIE} strokeWidth={1.25} strokeDasharray={q.art === 'waldgrenze' ? '2 3' : '9 3'} {...linie} />)}
        {teile.gaerten && <path data-teil="garten" d={teile.gaerten} fillRule="nonzero" fill={GARTEN} />}
        {teile.sitzplaetze && <path data-teil="sitzplatz" d={teile.sitzplaetze} fillRule="nonzero" className="fill-foreground/[0.14]" />}
        {teile.zufahrt && <path data-teil="zufahrt" d={teile.zufahrt} fillRule="nonzero" fill={BELAG} />}
        {teile.wege && <path data-teil="weg" d={teile.wege} fillRule="nonzero" fill={BELAG} />}
        {teile.aussentreppen.map((t, i) => <path key={i} data-teil="aussentreppe" d={t.d} fill="none" className="stroke-foreground/80" strokeWidth={0.8} {...linie} />)}
        {teile.vorplaetze && <path data-teil="vorplatz" d={teile.vorplaetze} fill={BELAG} />}
        {teile.parkfelder && <path data-teil="parkfeld" d={teile.parkfelder} className="fill-card stroke-foreground/70" strokeWidth={0.9} {...linie} />}
        {teile.mauern.map((w, i) => <path key={i} data-teil="stuetzmauer" d={w.d} fill="none" className="stroke-foreground" strokeWidth={Math.max(0.25, px(2.5))} strokeLinejoin="round" />)}
        {teile.garage && <g data-teil="tiefgarage">
          <path d={teile.garage.d} fill="none" className="stroke-foreground/70" strokeWidth={1.25} strokeDasharray="7 4" {...linie} />
          {teile.garage.rampe && <path data-teil="rampe" d={teile.garage.rampe} className="fill-foreground/50 stroke-foreground/70" strokeWidth={0.9} {...linie} />}
        </g>}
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
        {(abstaende ?? []).map((q, i) => {
          const A = [q.strecke[0][0] - x0, y1 - q.strecke[0][1]], B = [q.strecke[1][0] - x0, y1 - q.strecke[1][1]], l = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, n = [-(B[1] - A[1]) / l, (B[0] - A[0]) / l], t = px(3.5);
          const strich = (p: number[]) => `M${zahl(p[0] - n[0] * t)},${zahl(p[1] - n[1] * t)}L${zahl(p[0] + n[0] * t)},${zahl(p[1] + n[1] * t)}`;
          return (
            <g key={i} data-teil="abstand">
              <path d={`M${zahl(A[0])},${zahl(A[1])}L${zahl(B[0])},${zahl(B[1])}${strich(A)}${strich(B)}`} fill="none" className="stroke-foreground" strokeWidth={1.25} {...linie} />
              {/* Die Zahl neben der Linie, nie darauf. */}
              <text x={(A[0] + B[0]) / 2 + n[0] * px(9 + 14 * Math.abs(n[0]))} y={(A[1] + B[1]) / 2 + n[1] * px(9 + 14 * Math.abs(n[0]))} fontSize={px(10)} textAnchor="middle" dominantBaseline="central" className="fill-foreground stroke-secondary font-medium" {...saum}>{q.text}</text>
            </g>
          );
        })}
        {auflage?.({ P: p => [p[0] - x0, y1 - p[1]], px })}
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
        <path data-teil="grundstueck" d={teile.grundstueck} fillRule="evenodd" fill="none" className={situation ? 'stroke-destructive' : 'stroke-foreground'} strokeWidth={2.25} strokeDasharray={situation ? '8 4' : undefined} {...linie} />
        {teile.nachbarn.filter(n => n.innen && n.zurGrenze * k >= 14 && imBild(n.x, n.y, px(14)) && n.breite * k >= n.nummer.length * 6.5 + 14 && n.hoehe * k >= 22).map(n => (
          <text key={n.nummer} data-teil="nummer" x={n.x} y={n.y} fontSize={px(10)} textAnchor="middle" dominantBaseline="central"
                className="fill-muted-foreground stroke-secondary" {...saum}>{n.nummer}</text>
        ))}
        {teile.zugang && (
          // Der Zugang: ein Pfeil von der Strasse ins Grundstück, wie in der Ortsanalyse eines Architekten.
          <g data-teil="zugang">
            <path d={pfeil(teile.zugang.x + Math.cos(teile.zugang.w) * px(20), teile.zugang.y - Math.sin(teile.zugang.w) * px(20), teile.zugang.w + Math.PI, 18)} fill="none" className="stroke-foreground" strokeWidth={1.75} strokeLinecap="round" {...linie} />
          </g>
        )}
        {teile.garage && <text x={teile.garage.x} y={teile.garage.y} fontSize={px(10)} textAnchor="middle" dominantBaseline="central" className="fill-foreground stroke-card" {...saum}>{teile.garage.text}</text>}
        {teile.garage?.rampeMitte && <text data-teil="rampentext" x={teile.garage.rampeMitte[0]} y={teile.garage.rampeMitte[1]} fontSize={px(10)} textAnchor="middle" dominantBaseline="central" className="fill-foreground stroke-card" {...saum}>Rampe</text>}
        {teile.aussentreppen.map((t, i) => <text key={i} x={t.x + px(12)} y={t.y} fontSize={px(10)} dominantBaseline="central" className="fill-foreground stroke-card" {...saum}>{t.text}</text>)}
        {(() => {
          // Die höchste zuerst, auf der Seite des höheren Bodens, sonst gegenüber; nie auf dem Pfeil eines Eingangs, auf einem anderen Mass oder der
          // Zahl der Stufen: dann fällt es weg (die Legende nennt das grösste).
          const da: [number, number, number][] = [...teile.aussentreppen.map((t): [number, number, number] => [t.x + px(12 + t.text.length * 2.8), t.y, t.text.length]), ...teile.tueren.map((t): [number, number, number] => [t.x, t.y, 3])];
          return teile.mauern.filter(w => w.text).sort((a, b) => b.hoehe - a.hoehe).map((w, i) => {
            const ort = [1, -1].map(s => [w.x + s * w.n[0] * px(8 + 22 * Math.abs(w.n[0])), w.y + s * w.n[1] * px(9)]).find(([x, y]) => !da.some(q => Math.abs(q[0] - x) < px((q[2] + w.text.length) * 2.8 + 4) && Math.abs(q[1] - y) < px(14)));
            if (!ort) return null;
            const [x, y] = ort;
            da.push([x, y, w.text.length]);
            return <text key={i} data-teil="mauertext" x={x} y={y} fontSize={px(10)} textAnchor="middle" dominantBaseline="central" className="fill-foreground stroke-card" {...saum}>{w.text}</text>;
          });
        })()}
        {/* Eingänge als schwarze Dreiecke (Regel 50). */}
        {teile.tueren.map((t, i) => <path key={i} data-teil="eingang" d={`M${zahl(t.x)},${zahl(t.y - px(4.5))}L${zahl(t.x + px(4))},${zahl(t.y + px(3))}L${zahl(t.x - px(4))},${zahl(t.y + px(3))}Z`} className="fill-foreground stroke-background" strokeWidth={0.75} {...linie} />)}
        {situation && teile.neubau.filter(n => n.kote != null).map((n, i) => (
          <text key={i} data-teil="kote-eg" x={n.x} y={n.y + px(n.laenge * k >= n.text.length * 6.4 + 10 && n.tiefe * k >= 18 ? 13 : 0)} fontSize={px(10)} textAnchor="middle" dominantBaseline="central"
                className="fill-foreground stroke-secondary" {...saum}>{`EG ${n.kote!.toFixed(2)}`}</text>
        ))}
        {situation && namen.map(nm => (
          <text key={nm.name} data-teil="strassenname" x={nm.mitte[0] - x0} y={y1 - nm.mitte[1]} transform={`rotate(${zahl(nm.grad)} ${zahl(nm.mitte[0] - x0)} ${zahl(y1 - nm.mitte[1])})`}
                fontSize={px(11)} fontStyle="italic" textAnchor="middle" dominantBaseline="central" className="fill-foreground stroke-secondary" {...saum}>{nm.name}</text>
        ))}
        {/* Sonne mittags am 20. März und Gefälle: oben links, neben dem Nordpfeil rechts. */}
        {ort && (
          <g data-teil="ort" transform={`translate(${zahl(links + px(24))} ${zahl(oben + px(24))})`}>
            <path d={pfeil(Math.cos(ort.sonne.mittag) * px(14), -Math.sin(ort.sonne.mittag) * px(14), ort.sonne.mittag + Math.PI, 12)} fill="none" stroke={SONNE} strokeWidth={1.75} strokeLinecap="round" {...linie} />
            <circle cx={Math.cos(ort.sonne.mittag) * px(17)} cy={-Math.sin(ort.sonne.mittag) * px(17)} r={px(3.5)} fill={SONNE} />
            {fall != null && (
              <g data-teil="gefaelle" transform={`translate(${zahl(px(34))} 0)`}>
                <path d={pfeil(-Math.cos(fall) * px(8), Math.sin(fall) * px(8), fall, 16)} fill="none" className="stroke-foreground" strokeWidth={1.5} strokeLinecap="round" {...linie} />
                <text x={px(14)} y={px(4)} fontSize={px(10)} className="fill-foreground stroke-secondary" {...saum}>{(ort.gelaende!.neigung * 100).toFixed(0)} %</text>
              </g>
            )}
          </g>
        )}
        {/* Massstab: zehn Meter; im Situationsplan 0-5-10-25 m (Regel 44). */}
        {situation ? (
          <g data-teil="massstab">
            {[[0, 5], [5, 10], [10, 25]].map(([a, z], i) => <rect key={i} data-teil="massstab-feld" x={links + px(12) + a} y={oben + hoehe - px(16)} width={z - a} height={px(4)} className={i % 2 ? 'fill-card stroke-foreground' : 'fill-foreground stroke-foreground'} strokeWidth={0.75} {...linie} />)}
            {[0, 5, 10, 25].map(t => <text key={t} x={links + px(12) + t} y={oben + hoehe - px(20)} fontSize={px(10)} textAnchor="middle" className="fill-foreground stroke-secondary" {...saum}>{t}</text>)}
            <text x={links + px(12) + 25 + px(6)} y={oben + hoehe - px(12)} fontSize={px(10)} className="fill-foreground stroke-secondary" {...saum}>{druckMassstab ? `m · 1:${druckMassstab.toLocaleString('de-CH')}` : 'm'}</text>
          </g>
        ) : <g data-teil="massstab">
          <path d={`M${zahl(links + px(12))},${zahl(oben + hoehe - px(16))}v${zahl(px(5))}h10v${zahl(-px(5))}`} fill="none" className="stroke-foreground" strokeWidth={1.5} {...linie} />
          <text x={links + px(12) + 5} y={oben + hoehe - px(21)} fontSize={px(11)} textAnchor="middle" className="fill-foreground stroke-secondary" {...saum}>10 m</text>
        </g>}
        {/* Nordpfeil. */}
        <g data-teil="nord" transform={`translate(${zahl(links + breite - px(20))} ${zahl(oben + px(14))})`}>
          <path d={`M0,${zahl(px(22))}V${zahl(px(11))}M${zahl(-px(4.5))},${zahl(px(16))}L0,${zahl(px(10))}L${zahl(px(4.5))},${zahl(px(16))}`} fill="none" className="stroke-foreground" strokeWidth={1.5} {...linie} strokeLinecap="round" />
          <text x={0} y={px(6)} fontSize={px(11)} textAnchor="middle" className="fill-foreground stroke-secondary font-medium" {...saum}>N</text>
        </g>
      </svg>
      <figcaption className="space-y-1 text-xs text-muted-foreground">
        <ul className="flex flex-wrap gap-x-4 gap-y-1">
          <Zeichen was={situation ? 'Perimeter (Grundstück)' : 'Grundstück'}><rect x={1.5} y={1.5} width={15} height={9} className={situation ? 'fill-card stroke-destructive' : 'fill-card stroke-foreground'} strokeWidth={2} strokeDasharray={situation ? '4 2' : undefined} /></Zeichen>
          <Zeichen was="Baufeld"><rect x={1} y={1} width={16} height={10} className="fill-accent/10 stroke-accent" strokeWidth={1.25} /></Zeichen>
          {teile.neubau.length > 0 && <Zeichen was={mitAttika ? 'Neubau, in der Mitte das Dachgeschoss oder Attika' : 'Neubau'}>
            <rect x={1} y={1} width={16} height={10} className="fill-foreground/70 stroke-foreground" strokeWidth={1} />
            {mitAttika && <rect x={1} y={3.5} width={16} height={5} className="fill-foreground" />}
          </Zeichen>}
          {auflageLegende?.map(l => <Zeichen key={l.was} was={l.was}>{l.bild}</Zeichen>)}
          {mitBestand && !auflage && <Zeichen was={bestandBezeichnet ? 'Bestand, im Kernzonenplan bezeichnet: Umbau oder Ersatz im Profil' : koerper.length ? 'Bestand, würde abgebrochen' : ohneNeubau}><rect x={1} y={1} width={16} height={10} className="fill-foreground/[0.12] stroke-foreground/60" strokeWidth={1} strokeDasharray="4 3" /></Zeichen>}
          {teile.gaerten && <Zeichen was="Garten, Sitzplatz"><rect x={0} y={1} width={18} height={10} fill={GARTEN} /><rect x={0} y={1} width={18} height={4} className="fill-foreground/[0.14]" /></Zeichen>}
          {teile.tueren.length > 0 && <Zeichen was={`Hauseingang, Vorplatz, ${wegBreiten(aussen?.eingaenge ?? [])}`}><rect x={0} y={3} width={18} height={6} fill={BELAG} /><path d="M4,2L8,10H0Z" className="fill-foreground" /></Zeichen>}
          {teile.aussentreppen.length > 0 && <Zeichen was="Aussentreppe"><rect x={0} y={2} width={18} height={8} fill={BELAG} /><path d="M3,2V10M6,2V10M9,2V10M12,2V10M15,2V10" className="stroke-foreground/80" strokeWidth={0.8} /></Zeichen>}
          {teile.mauern.length > 0 && <Zeichen was={`Stützmauer, höchstens ${Math.max(...mauernVon(koerper[0]).map(w => w.hoehe)).toFixed(2)} m`}><path d="M0,6H18" className="stroke-foreground" strokeWidth={2.5} /></Zeichen>}
          {teile.parkfelder && <Zeichen was={`Parkplätze (${aussen!.park!.oberirdisch}), quer 5.00 m tief${aussen!.park!.felder.some(f => Math.hypot(f[2][0] - f[1][0], f[2][1] - f[1][1]) < 3) ? ', längs 2.30 m' : ''}${teile.zufahrt ? ', Zufahrt 3.50 m' : ''}`}><rect x={1} y={1} width={8} height={10} className="fill-card stroke-foreground/70" strokeWidth={0.9} /><rect x={9} y={1} width={9} height={10} fill={BELAG} /></Zeichen>}
          {teile.garage && <Zeichen was={`Tiefgarage (${aussen!.park!.unterirdisch} Plätze) mit Rampe`}><rect x={1} y={1} width={16} height={10} fill="none" className="stroke-foreground/70" strokeWidth={1.25} strokeDasharray="4 2" /><rect x={9} y={4} width={8} height={4} className="fill-foreground/50" /></Zeichen>}
          {teile.zugang && <Zeichen was="Zugang"><path d="M1,6H15M11,3L15,6L11,9" fill="none" className="stroke-foreground" strokeWidth={1.5} /></Zeichen>}
          {ort && <Zeichen was="Sonne mittags (20. März)"><path d="M14,6H3M6,3L3,6L6,9" fill="none" stroke={SONNE} strokeWidth={1.5} /><circle cx={15} cy={6} r={2.5} fill={SONNE} /></Zeichen>}
          {fall != null && <Zeichen was="Gefälle"><path d="M1,6H15M11,3L15,6L11,9" fill="none" className="stroke-foreground" strokeWidth={1.25} /></Zeichen>}
          {!!abstaende?.length && <Zeichen was="Abstand zum Haus nebenan, gemessen"><path d="M2,6H16M2,3V9M16,3V9" className="stroke-foreground" strokeWidth={1.25} /></Zeichen>}
          {schnitt && <Zeichen was="Schnitt A–A"><path d="M0,6H18" className="stroke-foreground" strokeWidth={1} strokeDasharray={SCHNITTLINIE} /></Zeichen>}
          {teile.zeigt.baulinien && <Zeichen was="Verkehrsbaulinie"><path d="M0,6H18" className="stroke-destructive" strokeWidth={1.25} strokeDasharray="6 4" /></Zeichen>}
          {teile.abstandslinien.map(q => <Zeichen key={q.art} was={q.name}><path d="M0,6H18" stroke={q.art === 'gewaesserabstand' ? WASSER_LINIE : WALD_LINIE} strokeWidth={1.25} strokeDasharray={q.art === 'waldgrenze' ? '2 3' : '9 3'} /></Zeichen>)}
          {teile.zeigt.gewaesserraum && <Zeichen was={lage.sperrflaechen.some(s => s.art === 'zone') ? 'Uferschutzzone' : 'Gewässerraum'}><rect x={1} y={1} width={16} height={10} fill={WASSER} stroke={WASSER_LINIE} strokeWidth={1} strokeDasharray="2 3" /></Zeichen>}
          {teile.zeigt.wald && <Zeichen was="Wald"><rect x={0} y={1} width={18} height={10} fill={WALD} /></Zeichen>}
          {teile.zeigt.strassen && <Zeichen was="Strasse, Weg"><rect x={0} y={1} width={18} height={10} className="fill-foreground/[0.09]" /></Zeichen>}
        </ul>
        <p>Norden oben. Quelle: Amtliche Vermessung, Kanton {lage.kanton === 'SZ' ? 'Schwyz' : 'Zürich'}, Stand {lage.stand.split('-').reverse().join('.')}{namen.length ? `; Strassennamen: ${STRASSEN_QUELLE}` : ''}.{situation ? ` EG = Boden Erdgeschoss in m ü. M.; ${druckMassstab ? `gedruckt 1:${druckMassstab.toLocaleString('de-CH')}` : 'verkleinert, ohne Massstab; es gilt der Balken'}.` : ''}</p>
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
