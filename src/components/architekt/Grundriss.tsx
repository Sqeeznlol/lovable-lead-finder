import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { Flaeche, Punkt } from '@/lib/architekt/geometrie';
import type { Grundriss as GrundrissDaten, Haus, Raum, Rechteck, Tuer } from '@/lib/architekt/projekt/typen';
import { platzName } from '@/lib/architekt/projekt/aussenplatz';
import { himmel } from '@/lib/architekt/projekt/regeln';
import { kernRaeume, letztesGeschoss, treppenloch, treppenZug } from '@/lib/architekt/projekt/kern';
import { bodenkote, innenkette, kettenTexte, massText, oeffnungskette } from '@/lib/architekt/projekt/masse';
import { umbrechen } from '@/lib/architekt/projekt/gelaende-neu';
import { eingangPunkt } from '@/lib/architekt/projekt/eingang';
import { STUETZE } from '@/lib/architekt/projekt/balkonstuetzen';
import { eckstuetze, ringe } from '@/lib/architekt/projekt/raum';
import { ausstattung, wohnungMoebel, type Moebel } from '@/lib/architekt/projekt/moebel';
import type { Schnittmarke } from '@/lib/architekt/projekt/schnitt-b';
import { RH_MIN, rhQuelle, raumLauf, raumstempel, wohnungKurz, type Raumstempel } from '@/lib/architekt/projekt/stempel';

/**
 * Ein Geschoss des Bauprojekts, gezeichnet wie ein Wettbewerbsplan 1:200
 * (docs/architekt-wissen.md, «Darstellung»): Wände geschnitten schwarz,
 * Türen mit Schwenkbogen, Fenster als Glaslinie in der Leibung, Treppe mit
 * Stufen und Lauflinie, Lift mit Kreuz, in jedem Raum ein Stempel mit
 * Nummer, Name, Fläche (SIA 416), Fensterfläche und lichter Höhe (stempel.ts),
 * Möbel (moebel.ts), Schnittmarken A und B, Massketten aussen, innen und der
 * Öffnungen im Format «2.49⁵» (masse.ts), Bodenkote, Massstab und Nordpfeil.
 *
 * Gezeichnet wird im Achssystem des Hauses: die Wohnseite (die sonnigere
 * Längsseite) unten. Auf einem schmalen Schirm steht das Haus hochkant
 * (um 90° gedreht, nicht gespiegelt), damit die Räume gross genug für
 * ihren Stempel sind. Schrift und Striche sind auf jedem Gerät gleich gross:
 * das Bild misst seine Breite.
 */
const SCHRIFT = 11;
const ZEICHEN = 6.0;
const RAND0 = { l: 34, r: 56, o: 56, u: 60 };
/** Platz für Öffnungs- und Innenkette vor der Wohnseite. */
const KETTEN = 72;
/** Ab dieser Breite liegt das Haus quer; darunter hochkant. */
export const QUER_AB = 640;
export const SAUM = { paintOrder: 'stroke' as const, stroke: 'hsl(var(--card))', strokeWidth: 3, strokeLinejoin: 'round' as const };

const de = (n: number, s = 1) => n.toLocaleString('de-CH', { minimumFractionDigits: s, maximumFractionDigits: s });
const r2 = (n: number) => Math.round(n * 100) / 100;

export const KURZ: Record<string, string> = { 'Wohnen/Essen/Küche': 'Wohnen', 'Dusche/WC': 'Du/WC', Treppenhaus: 'Treppe', Ankleide: 'Ankl.', Abstellraum: 'Abst.', 'nicht geplant': 'frei', 'Keller und Technik (Haus)': 'Keller', 'Gang (Haus)': 'Gang', Schacht: 'Sch.' };

/**
 * Was die untere Seite des Plans ist. Über Eck liegt Wohnen/Essen an der Stirnseite zur Sonne, unten sind die Zimmer:
 * dort stand «Wohnseite N» neben «Hauptwohnseite nach Süden» in der Setzung (Julians PDF von Lachen).
 */
export function seitenText(grundriss: string | undefined, richtung: string): string {
  return grundriss === 'ueberEck' ? `Zimmerseite ${richtung}, Wohnen über Eck zur Sonne` : `Wohnseite ${richtung}`;
}

export function Grundriss({ haus, geschoss, titel, sitzplaetze = false, marken = [], breite = 340, kanton = 'ZH' }: {
  haus: Haus; geschoss: GrundrissDaten; titel: string;
  /** Kanton der Parzelle: nennt das Recht der lichten Höhe nur, wo es gelesen ist. */
  kanton?: string | null;
  /** Schnittmarken A–A und B–B (schnitt-b.ts), auf jedem Geschoss gleich. */
  marken?: Schnittmarke[];
  /** Breite vor dem ersten Messen (Druck, Vorschau ohne Browser); danach misst das Bild selbst. */
  breite?: number;
  /** Im Erdgeschoss: Sitzplätze vor der Wohnseite und der Hauseingang am Treppenhaus (projekt/aussen.ts). */
  sitzplaetze?: boolean;
}) {
  const id = useId().replace(/:/g, '');
  const huelle = useRef<HTMLDivElement>(null);
  const [b, setB] = useState(breite);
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
  // Die Ketten vor der Wohnseite (Öffnungen, innen) liegen quer unten. Hochkant auf dem Handy fehlt der Platz: dort
  // nähmen sie den Räumen ein Viertel der Breite und damit die Stempel; es bleiben Aussenkette und Achsen, das Planset hat alle.
  const RAND0m = marken.length ? { ...RAND0, o: RAND0.o + 22 } : RAND0;
  const RAND = quer ? { ...RAND0m, u: RAND0m.u + KETTEN } : RAND0m;
  // Sitzplätze der Gartenwohnungen (2.00 m) liegen vor der Fassade, die aussen.ts gewählt hat (Sonnenseite, am Hang
  // talseitig): so viel Platz braucht das Bild dort mehr. Ohne Angabe vor der Wohnseite, wie bisher.
  // Ohne Gärten steht kein Sitzplatz da, wohl aber der Hauseingang (sechste Abnahme: an zehn Varianten fehlte sein Pfeil).
  const sitze = sitzplaetze ? geschoss.garten ?? [] : [], eingaenge = geschoss.eingaenge ?? [];
  // Balkone und Dachterrassen (aussenplatz.ts) stehen auf jedem Geschoss, dieselben wie in Ansicht und Axonometrie.
  const plaetze = geschoss.plaetze ?? [], vorne = [...sitze.map(g => g.sitzplatz), ...plaetze.map(p => p.rechteck)];
  // Der Pfeil zum Hauseingang braucht 0.80 m vor der Fassade, an der Stirnseite mit der Kote daneben 2.20 m.
  const ein = eingaenge.map(e => eingangPunkt(e, haus.koerper)).map(({ p, n }) => ({ x: p[0] + 2.2 * n[0], y: p[1] + 0.8 * n[1] }));
  const gx0 = Math.min(0, ...vorne.map(r => r.x0 - 0.4), ...ein.map(e => e.x)), gx1 = Math.max(L0, ...vorne.map(r => r.x1 + 0.4), ...ein.map(e => e.x));
  const gy0 = Math.min(0, ...vorne.map(r => r.y0 - 0.4)), gy1 = Math.max(T, ...vorne.map(r => r.y1 + 0.4));
  const L = gx1 - gx0, TB = gy1 - gy0;
  // Massstab: das Haus füllt die Breite; hochkant ist die Tiefe die Breite.
  // Höchstens 40 Bildpunkte je Meter: ein kleines Haus wird auf dem breiten Schirm nicht zum Poster.
  const k = Math.min(40, quer ? (b - RAND.l - RAND.r) / L : (b - RAND.l - RAND.r) / TB);
  const breiteBild = Math.min(b, (quer ? L : TB) * k + RAND.l + RAND.r);
  const hoehePlan = (quer ? TB : L) * k + RAND.o + RAND.u;
  // Massstab: 5 oder 10 m. Wohin die Seiten schauen, steht daneben, wo es vor dem Nordpfeil Platz hat, sonst auf eigener Zeile (Abnahme
  // 25. Dezember, 390 px: der Text lief unter den Pfeil). An einem schmalen Trakt lief der Balken von 5 m selbst hinein: dort 2 m.
  const m0 = k * 10 > 120 ? 5 : 10, m = RAND.l + m0 * k + 16 > breiteBild - 52 ? 2 : m0, seite = seitenText(haus.koerper.grundriss, himmel(haus.vorn)), seiteDaneben = RAND.l + m * k + 5 + (seite.length + 4) * SCHRIFT * 0.56 <= breiteBild - 58;
  // Die Zeile mit Kote und Raumhöhe bricht an ihren Punkten um: im obersten Geschoss war sie am Bildrand abgeschnitten.
  const kote0 = bodenkote(geschoss, haus), letztes = letztesGeschoss(haus, geschoss), estrich = letztes && !geschoss.dachraum && !!haus.gestalt && haus.gestalt.dach !== 'flach';
  const dg = geschoss.dachraum, rhText = `RH ${dg ? `${de(dg.lichtRand, 2)} bis ${de(dg.lichtFirst, 2)} m, ${de(dg.raumhoehe, 2)} m über ${de(dg.anteilHoch * 100)} % der Fläche` : `${de(geschoss.geschoss.bis - geschoss.geschoss.von - 0.3, 2)} m`}${quer && !dg ? ` ≥ ${de(RH_MIN, 2)} m (${rhQuelle(kanton)})` : ''}`;
  const kotenZeilen = [...(seiteDaneben ? [] : [seite]), `${kote0.fb}${kote0.absolut ? ` = ${kote0.absolut}` : ''}`, ...(estrich ? [`Estrich über Klappe ${geschoss.vomPodest ? 'in der Wohnung' : 'im Treppenhaus'} (gestrichelt)`] : []), ...geschoss.zuGaesten?.some(q => q.hoehe) ? ['Öffnung am Zwischenpodest: zum Flügel, ein halbes Geschoss höher'] : [], rhText].reduce<string[]>((z, t) => {
    const v = z[z.length - 1];
    return v != null && RAND.l + (v.length + t.length + 3) * SCHRIFT * 0.56 <= breiteBild - 48 ? [...z.slice(0, -1), `${v} · ${t}`] : [...z, t];
  }, []).flatMap(t => umbrechen(t, Math.floor((breiteBild - 48 - RAND.l) / (SCHRIFT * 0.56))));
  const hoeheBild = hoehePlan + (kotenZeilen.length - 1) * (SCHRIFT + 2);
  /** Achssystem → Bild. Quer: x nach rechts, y (zur Wohnseite) nach unten. Hochkant um 90° gedreht: Wohnseite links. */
  const P = useMemo(() => (p: Punkt): Punkt => (quer ? [RAND.l + (p[0] - gx0) * k, RAND.o + (p[1] - gy0) * k] : [RAND.l + (gy1 - p[1]) * k, RAND.o + (p[0] - gx0) * k]), [quer, k, gx0, gy0, gy1, RAND.l, RAND.o]);
  const pfad = (ringe: Punkt[][]) => ringe.map(r => `M${r.map(p => P(p).map(r2).join(',')).join('L')}Z`).join('');
  const flaechePfad = (f: Flaeche) => pfad(f.flatMap(v => v));
  const rechteckPfad = (r: Rechteck) => pfad([[[r.x0, r.y0], [r.x1, r.y0], [r.x1, r.y1], [r.x0, r.y1]]]);

  const raeume: Raum[] = [...geschoss.kerne.flatMap(c => kernRaeume(c)), ...geschoss.wohnungen.flatMap(w => w.raeume), ...geschoss.frei];
  const loggien = raeume.filter(r => r.art === 'loggia');
  // Unter dem Schrägdach steht die Fassade weiter aussen als die Räume: der Plan kommt aus denselben Bauteilen wie der Schnitt.
  const dach = geschoss.dachplan;
  const aussenwand = [...geschoss.aussen.flatMap(v => v), ...geschoss.innen.flatMap(v => v)];

  // Nordpfeil: Norden im Achssystem, dann ins Bild.
  const vorn = haus.vorn;
  const ex: Punkt = [Math.cos(vorn + Math.PI / 2), Math.sin(vorn + Math.PI / 2)], ey: Punkt = [Math.cos(vorn), Math.sin(vorn)];
  const nordLokal: Punkt = [ex[1], ey[1]];
  const a0 = P([0, 0]), a1 = P([nordLokal[0], nordLokal[1]]);
  const nordBild = Math.atan2(a1[1] - a0[1], a1[0] - a0[0]);

  const unten = hoehePlan - 16;

  const hoehe = geschoss.geschoss.bis - geschoss.geschoss.von;
  const stempel: { r: Raum; s: Raumstempel }[] = [
    ...geschoss.kerne.flatMap(c => kernRaeume(c)).map((r, i) => ({ r, s: raumstempel(r, 'TH', i + 1, hoehe, geschoss.dachraum) })),
    ...geschoss.wohnungen.flatMap(w => w.raeume.map((r, i) => ({ r, s: raumstempel(r, wohnungKurz(w.nr), raumLauf(w, i), hoehe, geschoss.dachraum) }))),
    ...geschoss.frei.map((r, i) => ({ r, s: raumstempel(r, 'F', i + 1, hoehe, geschoss.dachraum) })),
  ];

  // Farbe nur für die Botschaft (Plansprache, docs/aui-learnings.md Regel 39): Erschliessung grün, Aussenraum gelb,
  // Neben- und Funktionsräume grau, Wohnräume weiss. Gedruckt in Graustufen bleiben die Stufen unterscheidbar.
  const fill = (r: Raum) => (r.art === 'frei' ? `url(#${id}-schraffur)` : r.art === 'loggia' ? AUSSENRAUM : r.flaechenart === 'VF' ? ERSCHLIESSUNG : r.flaechenart === 'NNF' || r.flaechenart === 'FF' ? NEBENRAUM : 'hsl(var(--card))');
  const legende = LEGENDE.map(l => ({ ...l, da: raeume.some(l.trifft) || (l.was === 'Aussenraum' && vorne.length > 0) }));
  const mstab = massstabTeile(m);

  return (
    <div ref={huelle} className="aui-grundriss w-full">
      <svg role="img" aria-label={titel} viewBox={`0 0 ${r2(breiteBild)} ${r2(hoeheBild)}`} className="block w-full text-foreground" style={{ maxWidth: `${r2(breiteBild)}px`, aspectRatio: `${r2(breiteBild)} / ${r2(hoeheBild)}` }}>
        <defs>
          <pattern id={`${id}-schraffur`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="6" stroke="hsl(var(--foreground) / 0.22)" strokeWidth="1" />
          </pattern>
        </defs>
        {plaetze.map(p => <path key={p.nr} data-teil={p.art} d={rechteckPfad(p.rechteck)} fill={AUSSENRAUM} className="stroke-foreground" strokeWidth={1.25} />)}
        {plaetze.flatMap(p => (p.stuetzen ?? []).map((q, i) => { const d = STUETZE.dick / 2; return <path key={`${p.nr} ${i}`} data-teil="balkonstuetze" d={rechteckPfad({ x0: q.x - d, x1: q.x + d, y0: q.y - d, y1: q.y + d })} className="fill-foreground" />; }))}
        {(sitze.length > 0 || eingaenge.length > 0) && (
          // Sitzplätze der Erdgeschosswohnungen vor der Wohnseite, so breit wie die Wohnung, 2.00 m tief (aussen.ts).
          <g data-teil="sitzplatz">
            {sitze.map(({ nr, sitzplatz: r }) => {
              const m = P([(r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2 + 0.2]);
              return (
                <g key={nr}>
                  <path d={rechteckPfad(r)} fill={AUSSENRAUM} className="stroke-foreground/40" strokeWidth={0.75} strokeDasharray="3 2" />
                  {/* Am Rand des Bildes nie abgeschnitten (Jury 19. Dezember: «Sitzplat»): die Mitte bleibt eine halbe Wortbreite innen. */}
                  <text x={r2(Math.min(breiteBild - 26, Math.max(26, m[0])))} y={r2(m[1])} textAnchor="middle" fontSize={SCHRIFT - 1} className="fill-foreground" style={SAUM}>Sitzplatz</text>
                </g>
              );
            })}
            {eingaenge.map((e, i) => {
              // Der Hauseingang (eingang.ts): Pfeil von aussen auf die gezeichnete Haustür. Die Kote steht am ersten.
              const { p, n } = eingangPunkt(e, haus.koerper), a = P([p[0] + 1.1 * n[0], p[1] + 1.1 * n[1]]), z = P([p[0] + 0.1 * n[0], p[1] + 0.1 * n[1]]);
              // Quer zur Fassade steht die Kote neben dem Pfeil; an der Stirnseite zweizeilig über ihm, nie auf der Wand.
              const seitlich = Math.abs(z[0] - a[0]) > Math.abs(z[1] - a[1]), links = a[0] > breiteBild - 150, abs = haus.koerper.kote != null && e.hoehe ? `${(haus.koerper.kote + geschoss.geschoss.von + e.hoehe).toFixed(2)} m ü. M.` : kote0.absolut, zeilen = seitlich ? ['Eingang', abs?.replace(' ü. M.', '') ?? ''] : [`Eingang ${abs}${e.hoehe ? ', Zwischenpodest' : ''}`];
              return (
                <g key={i}>
                  <line data-teil="eingang" x1={r2(a[0])} y1={r2(a[1])} x2={r2(z[0])} y2={r2(z[1])} className="stroke-foreground" strokeWidth={1.5} markerEnd={`url(#${id}-pfeil)`} />
                  {(i === 0 || !seitlich) && kote0.absolut && zeilen.map((t, j) => <text key={j} data-teil="eingangskote" x={r2(seitlich ? (z[0] > a[0] ? z[0] - 6 : z[0] + 6) : links ? breiteBild - 4 : Math.max(4, a[0] + 6))} y={r2(seitlich ? a[1] - 20 + j * 12 : a[1] + (z[1] < a[1] ? 12 : -4))} textAnchor={(seitlich ? z[0] > a[0] : links) ? 'end' : undefined} fontSize={SCHRIFT - 1} className="fill-foreground" style={SAUM}>{t}</text>)}
                </g>
              );
            })}
          </g>
        )}
        {/* Räume. */}
        <g data-teil="raeume">
          {raeume.map((r, i) => <path key={i} d={pfad(ringe(r))} fill={fill(r)} />)}
        </g>
        {/* Wände geschnitten: leichte grau, tragende (Achsen, Treppenhaus) und die Aussenwand schwarz. */}
        <path data-teil="waende" d={flaechePfad(geschoss.waende)} fill="hsl(var(--foreground) / 0.42)" fillRule="evenodd" />
        <path data-teil="tragend" d={flaechePfad(geschoss.tragend)} className="fill-foreground" fillRule="evenodd" />
        {dach ? <>
          <path data-teil="kniestock" d={flaechePfad(dach.duenn)} fill="none" className="stroke-foreground/60" strokeWidth={0.8} />
          <path data-teil="darueber" d={flaechePfad(dach.darueber)} fill="none" className="stroke-foreground/60" strokeWidth={0.7} strokeDasharray="4 2" />
          <path data-teil="abseite" d={flaechePfad(dach.grau)} fill="hsl(var(--foreground) / 0.42)" />
          <path data-teil="aussenwand" d={flaechePfad(dach.schwarz)} className="fill-foreground" />
          {dach.glas.map((r, i) => { const y = (r.y0 + r.y1) / 2, a = P([r.x0, y]), z = P([r.x1, y]); return <line key={i} data-teil="lukarnenglas" x1={r2(a[0])} y1={r2(a[1])} x2={r2(z[0])} y2={r2(z[1])} className="stroke-foreground" strokeWidth={1.2} />; })}
        </> : <path data-teil="aussenwand" d={pfad(aussenwand)} className="fill-foreground" fillRule="evenodd" />}
        {/* Loggien: offen zur Fassade, mit Brüstung. */}
        {loggien.map((l, i) => {
          // Offen zu jeder Fassade, an der sie liegt (über Eck zu zweien): dort reicht sie durch die Aussenwand, mit Brüstung.
          const t = l.teile[0];
          const sd = l.einschnitt ? [] : l.offen ?? ['vorn'];
          const offen: Rechteck = { x0: t.x0 - (sd.includes('anfang') ? 0.4 : 0), y0: t.y0 - (sd.includes('hinten') ? 0.4 : 0), x1: t.x1 + (sd.includes('ende') ? 0.4 : 0), y1: t.y1 + (sd.includes('vorn') ? 0.4 : 0) };
          const kanten: [Punkt, Punkt][] = sd.map(x => (x === 'vorn' ? [[offen.x0, offen.y1], [offen.x1, offen.y1]] : x === 'hinten' ? [[offen.x0, offen.y0], [offen.x1, offen.y0]] : x === 'ende' ? [[offen.x1, offen.y0], [offen.x1, offen.y1]] : [[offen.x0, offen.y0], [offen.x0, offen.y1]]));
          return (
            <g key={i} data-teil="loggia">
              <path d={rechteckPfad(offen)} fill="hsl(var(--card))" />
              <path d={rechteckPfad(offen)} fill={AUSSENRAUM} {...(l.einschnitt ? { 'data-teil': 'dacheinschnitt', className: 'stroke-foreground', strokeWidth: 1.25 } : {})} />
              {/* Über Eck trägt eine Stütze von 0.40 m die Hausecke, wie die Ansicht sie zeigt (Abnahme 24. Dezember). */}
              {eckstuetze(l) && <path data-teil="stuetze" d={rechteckPfad(eckstuetze(l)!)} className="fill-foreground" />}
              {kanten.map(([p, q], j) => { const a = P(p), bb = P(q); return <line key={j} x1={r2(a[0])} y1={r2(a[1])} x2={r2(bb[0])} y2={r2(bb[1])} className="stroke-foreground" strokeWidth={1.25} />; })}
            </g>
          );
        })}
        {/* Fenster: die Leibung offen, zwei Glaslinien. */}
        <g data-teil="fenster">
          {raeume.flatMap(r => r.fenster).filter(f => f.dach !== 'lukarne' && f.dach !== 'dachfenster').map((f, i) => <Fenster key={i} f={f} P={P} />)}
        </g>
        {/* Der Flügel ohne Treppenhaus: die Klappe in seinen Estrich gleich hinter der Wohnungstür, wo nie ein Möbel steht (Annahme, gleich gross). */}
        {estrich && geschoss.vomPodest && ((t: NonNullable<typeof geschoss.vomPodest>) => <path data-teil="estrichklappe" d={rechteckPfad(t.seite === 'anfang' ? { x0: t.wand[1] + 0.1, x1: t.wand[1] + 1.3, y0: t.bei - 0.35, y1: t.bei + 0.35 } : { x0: t.wand[0] - 1.3, x1: t.wand[0] - 0.1, y0: t.bei - 0.35, y1: t.bei + 0.35 })} className="stroke-foreground" fill="none" strokeWidth={0.8} strokeDasharray="4 2" />)(geschoss.vomPodest)}
        {/* Luke aus dem Geschoss darunter, wo in einen Estrich keine Tür führt (estrich.ts). */}
        {geschoss.frei.filter(r => r.luke).map((r, i) => { const l = r.luke!, m = P([(l.x0 + l.x1) / 2, (l.y0 + l.y1) / 2]); return <g key={i} data-teil="luke"><path d={rechteckPfad(l)} fill="hsl(var(--card))" className="stroke-foreground" strokeWidth={0.8} strokeDasharray="4 2" /><text x={r2(m[0])} y={r2(m[1] + 3)} textAnchor="middle" fontSize={SCHRIFT - 2} className="fill-foreground" style={SAUM}>Luke</text></g>; })}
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
              </g>
            ))}
            {((z: ReturnType<typeof treppenZug>) => <>
              {z.linien.map((l, j) => <polyline key={`l${j}`} data-teil="lauflinie" points={l.map(p => P(p).map(r2).join(',')).join(' ')} strokeWidth={0.8} markerEnd={`url(#${id}-pfeil)`} />)}
              {z.gelaender && <line data-teil="treppengelaender" x1={r2(P(z.gelaender[0])[0])} y1={r2(P(z.gelaender[0])[1])} x2={r2(P(z.gelaender[1])[0])} y2={r2(P(z.gelaender[1])[1])} strokeWidth={1.75} />}
              {z.ab && <text x={r2(P(z.ab)[0] + 5)} y={r2(P(z.ab)[1] + 3)} fontSize={SCHRIFT - 1} className="fill-foreground" stroke="none" style={SAUM}>ab</text>}
            </>)(treppenZug(c, letztes))}
            {/* Über dem obersten Geschoss mit Schrägdach liegt ein Estrich: der Zugang ist eine Klappe in der Decke (Annahme 0.70 × 1.20 m). */}
            {estrich && ((m: number) => <g data-teil="estrichklappe"><path d={rechteckPfad({ x0: m - 0.6, x1: m + 0.6, y0: c.rahmen.y1 - 0.95, y1: c.rahmen.y1 - 0.25 })} strokeWidth={0.8} strokeDasharray="4 2" /></g>)(treppenloch(c).x1 - 0.7)}
            {c.lift && ((t: Rechteck) => { const a = P([t.x0, t.y0]), z = P([t.x1, t.y1]), q = P([t.x1, t.y0]), w = P([t.x0, t.y1]);
              // Das Kreuz lässt die Mitte frei: dort steht der Stempel des Lifts (Jury 19. Dezember: «Lift liegt auf dem Kreuz»).
              const t3 = (u: Punkt, v: Punkt, f: number): Punkt => [u[0] + (v[0] - u[0]) * f, u[1] + (v[1] - u[1]) * f];
              const arm = (u: Punkt, v: Punkt) => { const b = t3(u, v, 0.3), e = t3(u, v, 0.7); return <><line x1={r2(u[0])} y1={r2(u[1])} x2={r2(b[0])} y2={r2(b[1])} /><line x1={r2(e[0])} y1={r2(e[1])} x2={r2(v[0])} y2={r2(v[1])} /></>; };
              return <g data-teil="lift" strokeWidth={0.7}>{arm(a, z)}{arm(q, w)}</g>; })(c.lift.teile[0])}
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
        {/* Möbel als Nachweis der Nutzbarkeit, dünn (dritte Strichstärke). */}
        <g data-teil="moebel" className="stroke-foreground/70" fill="none" strokeWidth={0.5}>
          {geschoss.wohnungen.flatMap(w => wohnungMoebel(w).flatMap((m, i) => m.moebel.map((x, j) => <MoebelZeichen key={`${w.nr}-${i}-${j}`} m={x} P={P} zuEng={!!m.befund} />)))}
        </g>
        {/* Balkone und Terrassen angeschrieben, nach den Wänden: hochkant auf 390 px stand «Balkon 9.» halb darunter (sechste Abnahme). Wo der
            Name nicht auf den Platz passt, steht die Fläche auf eigener Zeile. */}
        {plaetze.map(p => {
          const r = p.rechteck, [a, z] = [P([r.x0, r.y0]), P([r.x1, r.y1])], b2 = Math.abs(z[0] - a[0]), m = [(a[0] + z[0]) / 2, (a[1] + z[1]) / 2], name = platzName(p.art).replace('Dachterrasse', 'Terrasse'), ganz = `${name} ${de(p.m2)}`;
          const zeilen = ganz.length * SCHRIFT * 0.5 <= b2 ? [ganz] : [name, de(p.m2)], halb = (Math.max(...zeilen.map(t => t.length)) * SCHRIFT * 0.5) / 2;
          return zeilen.map((t, i) => <text key={`${p.nr}-${i}`} data-teil="platzname" x={r2(Math.min(breiteBild - halb - 1, Math.max(halb + 1, m[0])))} y={r2(m[1] + 3.5 + (i - (zeilen.length - 1) / 2) * SCHRIFT)} textAnchor="middle" fontSize={SCHRIFT - 1} className="fill-foreground" style={SAUM}>{t}</text>);
        })}
        {/* Raumstempel: Nummer, Name, Fläche, FF und RH. */}
        <g data-teil="stempel">
          {stempel.map(({ r, s }, i) => <Stempel key={i} r={r} s={s} P={P} />)}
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
        {/* Vor der Wohnseite: Öffnungskette (Fassade, Fenster, Loggien) und Innenkette quer durch Räume und Wände. */}
        {quer && <Kette punkte={oeffnungskette(geschoss, 'vorn', haus)} P={P} k={k} lage={gy1 + 14 / k} teil="oeffnungen" />}
        {quer && <Kette punkte={innenkette(geschoss, 'x', geschoss.band.y1 - 1, haus)} P={P} k={k} lage={gy1 + 50 / k} teil="innen" />}
        {/* Schnittmarken wie im Werkplan: nur ausserhalb des Hauses, ein Strich von der Fassade zum Kreis mit dem Buchstaben
            und der Pfeil in Blickrichtung; durch die Räume läuft keine Linie (sie stünde über den Stempeln). Oben über den
            Achsen, unten über den Ketten. */}
        <g data-teil="schnittmarken" className="stroke-foreground" fill="none">
          {marken.map(m => {
            // Hochkant liegt die Rückseite rechts, wo Achsen und Tiefenkette den Rand füllen: dort nur die Marke vor der Wohnseite.
            const enden: [number, number][] = quer ? [[gy0, gy0 - 64 / k], [gy1, gy1 + 76 / k]] : [[gy1, gy1 + 14 / k]];
            return (
              <g key={m.buchstabe} data-marke={m.buchstabe}>
                {enden.map(([w, e], i) => {
                  const o = P([m.x, e]), f = P([m.x, w]), s2 = P([m.x + m.blick * 14 / k, e]);
                  return (
                    <g key={i}>
                      <line x1={r2(f[0])} y1={r2(f[1])} x2={r2(o[0])} y2={r2(o[1])} strokeWidth={0.7} strokeDasharray="8 3 2 3" />
                      <line x1={r2(o[0])} y1={r2(o[1])} x2={r2(s2[0])} y2={r2(s2[1])} strokeWidth={1.4} markerEnd={`url(#${id}-pfeil)`} />
                      <circle cx={r2(o[0])} cy={r2(o[1])} r={7} fill="hsl(var(--card))" strokeWidth={0.8} />
                      <text x={r2(o[0])} y={r2(o[1] + 3.8)} textAnchor="middle" fontSize={SCHRIFT - 1} fontWeight={600} className="fill-foreground" stroke="none">{m.buchstabe}</text>
                    </g>
                  );
                })}
              </g>
            );
          })}
        </g>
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
            const loch = treppenloch(c), m = P([(loch.x0 + loch.x1) / 2, c.rahmen.y0 + 0.65]);
            return <text key={i} x={r2(m[0])} y={r2(m[1])} textAnchor="middle" fontSize={SCHRIFT - 1} className="fill-foreground" style={SAUM}>{`${c.steigungen} × ${de(c.steigung * 100, 1)}/${de(c.auftritt * 100, 0)}`}</text>;
          })}
        </g>
        {/* Höhenkote des Bodens: ±0.00 ist der Boden des Erdgeschosses, in Meter über Meer. */}
        <text data-teil="kote" fontSize={SCHRIFT} className="fill-foreground">{kotenZeilen.map((t, i) => <tspan key={i} x={r2(RAND.l)} y={r2(hoehePlan - 2 + i * (SCHRIFT + 2))}>{`${t}${i + 1 < kotenZeilen.length ? ' ' : ''}`}</tspan>)}</text>
        {/* Nordpfeil oben rechts, Massstab unten links. */}
        <g data-teil="nordpfeil" transform={`translate(${r2(breiteBild - 20)},${r2(hoehePlan - 21)}) rotate(${r2((nordBild * 180) / Math.PI + 90)})`}>
          <circle r={12} fill="hsl(var(--card))" className="stroke-foreground" strokeWidth={0.8} />
          <path d="M0,-10L4.5,6L0,2.5L-4.5,6Z" className="fill-foreground" />
        </g>
        <text x={r2(breiteBild - 38)} y={r2(hoehePlan - 17)} textAnchor="end" fontSize={SCHRIFT} fontWeight={600} className="fill-foreground">N</text>
        <g data-teil="massstab" className="stroke-foreground" strokeWidth={1.25} fill="none">
          {/* Balken 0-1-5-10 m wie im Werkplan (Regel 44): abwechselnd voll und leer, bleibt beim Verkleinern richtig. */}
          {mstab.felder.map(([a, z], i) => <rect key={i} data-teil="massstab-feld" x={r2(RAND.l + a * k)} y={r2(unten - 4)} width={r2((z - a) * k)} height={4} className={i % 2 ? 'fill-card' : 'fill-foreground'} strokeWidth={0.6} />)}
          {mstab.marken.filter(t => t !== 1 || k >= 14).map(t => <text key={t} x={r2(RAND.l + t * k)} y={r2(unten - 7)} textAnchor="middle" fontSize={SCHRIFT - 1} className="fill-foreground" stroke="none">{t}</text>)}
          <text x={r2(RAND.l + m * k + 5)} y={r2(unten)} fontSize={SCHRIFT} className="fill-foreground" stroke="none">{seiteDaneben ? `m · ${seite}` : 'm'}</text>
        </g>
      </svg>
      {/* Unter dem Plan wie im Büro: Geschosskürzel gross, Schlüsselschnitt mit dem Geschoss, Legende mit allen Farben;
          was in diesem Geschoss nicht vorkommt, steht grau statt weggelassen (Regeln 40, 42, 43). */}
      <div className="mt-2 flex flex-wrap items-end justify-between gap-x-6 gap-y-2" data-teil="planfuss">
        <div className="flex items-end gap-3">
          <p data-teil="geschosskuerzel" className="text-2xl font-semibold leading-none tracking-tight text-foreground">{haus.name} · {geschoss.kurz}</p>
          <Schluesselschnitt haus={haus} geschoss={geschoss} />
        </div>
        <ul data-teil="legende" className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {legende.map(l => (
            <li key={l.was} data-da={l.da ? 'ja' : 'nein'} className={`flex items-center gap-1.5 ${l.da ? '' : 'opacity-40'}`}>
              <svg viewBox="0 0 18 12" aria-hidden className="h-3 w-[18px] shrink-0">
                <defs><pattern id={`${id}-l-schraffur`} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="4" stroke="hsl(var(--foreground) / 0.35)" strokeWidth="1" /></pattern></defs>
                <rect x={0.5} y={0.5} width={17} height={11} fill={l.fill === 'schraffur' ? `url(#${id}-l-schraffur)` : l.fill} className="stroke-foreground/40" strokeWidth={0.75} />
              </svg>
              {l.was}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** Erschliessung (Treppenhaus, Korridore), Aussenraum (Loggia, Sitzplatz), Nebenräume: die drei Farben des Plans. */
export const ERSCHLIESSUNG = 'rgb(126 186 120 / 0.42)';
export const AUSSENRAUM = 'rgb(238 196 72 / 0.42)';
export const NEBENRAUM = 'hsl(var(--foreground) / 0.07)';

/** Die Legende jedes Grundrisses, immer vollständig (Regel 40). */
export const LEGENDE: { was: string; fill: string; trifft: (r: Raum) => boolean }[] = [
  { was: 'Wohnräume', fill: 'hsl(var(--card))', trifft: r => r.flaechenart === 'HNF' && r.art !== 'loggia' },
  { was: 'Nebenräume, Technik', fill: NEBENRAUM, trifft: r => (r.flaechenart === 'NNF' || r.flaechenart === 'FF') && r.art !== 'loggia' && r.art !== 'frei' },
  { was: 'Erschliessung', fill: ERSCHLIESSUNG, trifft: r => r.flaechenart === 'VF' && r.art !== 'frei' },
  { was: 'Aussenraum', fill: AUSSENRAUM, trifft: r => r.art === 'loggia' },
  { was: 'Nicht geplant', fill: 'schraffur', trifft: r => r.art === 'frei' },
];

/** Felder des Massstabsbalkens 0-1-5-10 m (bei 5 m: 0-1-2-5 m, bei 2 m: 0-1-2 m) und ihre Zahlen. */
export function massstabTeile(m: number): { felder: [number, number][]; marken: number[] } {
  const marken = m === 10 ? [0, 1, 5, 10] : m === 2 ? [0, 1, 2] : [0, 1, 2, 5];
  return { felder: marken.slice(1).map((z, i) => [marken[i], z]), marken };
}

/** Mini-Schnitt durch das Haus: jedes Geschoss ein Streifen, das gezeigte schwarz (Regel 43). */
function Schluesselschnitt({ haus, geschoss }: { haus: Haus; geschoss: GrundrissDaten }) {
  const gs = [...haus.grundrisse].sort((a, b) => a.geschoss.von - b.geschoss.von);
  if (gs.length < 2) return null;
  const von = gs[0].geschoss.von, bis = gs[gs.length - 1].geschoss.bis, H = 40, B = 34;
  const k = H / Math.max(1, bis - von);
  const tiefe = (g: GrundrissDaten) => Math.max(0.1, g.band.y1 - g.band.y0);
  const t0 = Math.max(...gs.map(tiefe));
  return (
    <svg data-teil="schluesselschnitt" viewBox={`0 0 ${B} ${H + 2}`} className="h-[42px] w-[34px] shrink-0" aria-label={`Lage im Schnitt: ${geschoss.kurz}`} role="img">
      {gs.map((g, i) => {
        const w = (tiefe(g) / t0) * (B - 4), y = H + 1 - (g.geschoss.bis - von) * k, h = Math.max(1.5, (g.geschoss.bis - g.geschoss.von) * k - 0.8);
        const ich = g === geschoss || g.kurz === geschoss.kurz;
        return <rect key={i} data-ich={ich ? 'ja' : undefined} x={r2(2 + (B - 4 - w) / 2)} y={r2(y)} width={r2(w)} height={r2(h)} className={ich ? 'fill-foreground' : 'fill-foreground/15'} />;
      })}
      <line x1={0} x2={B} y1={r2(H + 1 - (0 - von) * k)} y2={r2(H + 1 - (0 - von) * k)} className="stroke-foreground/60" strokeWidth={0.6} />
    </svg>
  );
}

export const groesstes = (teile: Rechteck[]) => teile.reduce((a, t) => ((t.x1 - t.x0) * (t.y1 - t.y0) > (a.x1 - a.x0) * (a.y1 - a.y0) ? t : a));

function Stempel({ r, s, P }: { r: Raum; s: Raumstempel; P: (p: Punkt) => Punkt }) {
  // Im Treppenhaus steht der Stempel auf dem Vorplatz, nicht auf den Stufen.
  // Ohne Lift ist das Treppenhaus ein Rechteck: der Stempel steht auf dem Vorplatz vorn (1.60 m), nicht auf den Läufen.
  const t = r.art === 'treppenhaus' && r.teile[1] ? r.teile[1] : r.art === 'treppenhaus' ? { ...r.teile[0], y0: r.teile[0].y1 - 1.6 } : groesstes(r.teile);
  const a = P([t.x0, t.y0]), z = P([t.x1, t.y1]);
  const bw = Math.abs(z[0] - a[0]), bh = Math.abs(z[1] - a[1]);
  const mitte: Punkt = [(a[0] + z[0]) / 2, (a[1] + z[1]) / 2];
  const passt = (x: string, f = 1) => x.length * ZEICHEN * f <= bw - 4;
  const name = passt(r.name) ? r.name : passt(KURZ[r.name] ?? '') ? KURZ[r.name] : null;
  // Passt die Fläche mit zwei Stellen nicht (hochkant auf dem Handy), steht sie mit einer; die Liste hat beide.
  // Die Fläche steht immer mit zwei Stellen (Jury 19. Dezember: «6.0 m² mit einer statt zwei Stellen»); passt die
  // Einheit nicht, fällt sie weg.
  const flaeche = passt(s.flaeche) ? s.flaeche : de(r.m2, 2);
  if (bh < SCHRIFT + 2 || !passt(flaeche)) return null;
  // Zeilen nach Platz: Nummer, Name, Fläche, FF/RH, Prüfung. Was nicht passt, bleibt weg (die Liste hat alles).
  const klein = (SCHRIFT - 1) / SCHRIFT;
  const zeilen: { t: string; art: 'nr' | 'name' | 'wert' | 'pruef'; rot?: boolean; gelb?: boolean }[] = [];
  // Jeder Raum trägt eine Nummer: passt die ganze nicht, die Raumnummer in der Wohnung («1.07» statt «1.OG-1.07»).
  const nrKurz = s.nr.split('-').pop() ?? s.nr;
  if (passt(s.nr, klein)) zeilen.push({ t: s.nr, art: 'nr' }); else if (passt(nrKurz, klein)) zeilen.push({ t: nrKurz, art: 'nr' });
  if (name) zeilen.push({ t: name, art: 'name' });
  zeilen.push({ t: flaeche, art: 'wert' });
  const ffrh = r.einschnitt ? 'offen' : `${s.ff != null ? `FF ${de(s.ff, 2)} · ` : ''}RH ${de(s.rh, 2)}${s.rhBis != null ? `–${de(s.rhBis, 2)}` : ''}`;
  if (passt(ffrh, klein)) zeilen.push({ t: ffrh, art: 'wert' });
  if (s.anteil != null) { const p = `${Math.round(s.anteil * 100)} % ${s.ok ? '≥' : '<'} 10 %${s.knapp ? ' knapp' : ''}`; if (passt(p, klein)) zeilen.push({ t: p, art: 'pruef', rot: !s.ok, gelb: s.knapp }); }
  const zh = SCHRIFT + 1;
  const n = Math.max(1, Math.min(zeilen.length, Math.floor((bh - 4) / zh)));
  // Was zuerst wegfällt, wenn der Raum klein ist: Prüfung, dann FF/RH, dann Nummer; Fläche und Name bleiben.
  const rang = (x: (typeof zeilen)[number]) => (x.t === flaeche ? 0 : x.art === 'nr' ? 1 : x.art === 'name' ? 2 : x.art === 'wert' ? 3 : 4);
  const behalten = new Set([...zeilen].sort((x, y) => rang(x) - rang(y)).slice(0, n));
  const sicht = zeilen.filter(x => behalten.has(x));
  // Im Wohnen steht darüber die Wohnungsnummer (15 px über der Mitte): der Stempel beginnt darunter.
  const y0 = r.art === 'wohnen' ? mitte[1] + 2 : mitte[1] - ((sicht.length - 1) * zh) / 2 + 4;
  return (
    <g data-raum={s.nr}>
      {sicht.map((x, i) => (
        <text key={i} x={r2(mitte[0])} y={r2(y0 + i * zh)} textAnchor="middle" fontSize={x.art === 'name' ? SCHRIFT : SCHRIFT * klein} fontWeight={x.art === 'nr' ? 600 : 400}
          className={x.rot ? 'fill-destructive' : x.gelb ? 'fill-amber-600 dark:fill-amber-400' : x.art === 'name' || x.art === 'nr' ? 'fill-foreground' : 'fill-muted-foreground'} style={{ ...SAUM, fontVariantNumeric: 'tabular-nums' }}>{x.t}</text>
      ))}
    </g>
  );
}

export function MoebelZeichen({ m, P, zuEng }: { m: Moebel; P: (p: Punkt) => Punkt; zuEng: boolean }) {
  const a = P([m.r.x0, m.r.y0]), b = P([m.r.x1, m.r.y1]);
  const x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]), w = Math.abs(b[0] - a[0]), h = Math.abs(b[1] - a[1]);
  const cls = zuEng && m.art === 'bett' ? 'stroke-destructive' : undefined;
  if (m.art === 'bett') {
    // Kissen am Kopfende: an der kürzeren Seite, die an der Wand liegt (oben bzw. links im Bild).
    const laengsY = h >= w;
    return <g data-moebel="bett" className={cls}><rect x={r2(x)} y={r2(y)} width={r2(w)} height={r2(h)} /><line x1={r2(laengsY ? x : x + w * 0.18)} y1={r2(laengsY ? y + h * 0.18 : y)} x2={r2(laengsY ? x + w : x + w * 0.18)} y2={r2(laengsY ? y + h * 0.18 : y + h)} /></g>;
  }
  if (m.art === 'tisch') return <g data-moebel="tisch"><rect x={r2(x)} y={r2(y)} width={r2(w)} height={r2(h)} rx={1} /></g>;
  if (m.art === 'sofa') return <g data-moebel="sofa"><rect x={r2(x)} y={r2(y)} width={r2(w)} height={r2(h)} rx={2} /></g>;
  return <g data-moebel="schrank"><rect x={r2(x)} y={r2(y)} width={r2(w)} height={r2(h)} /><line x1={r2(x)} y1={r2(y)} x2={r2(x + w)} y2={r2(y + h)} /></g>;
}

/** Eine Kette vor der Wohnseite (y = lage, im Achssystem), Masse im Format «2.49⁵». */
function Kette({ punkte, P, k, lage, teil }: { punkte: number[]; P: (p: Punkt) => Punkt; k: number; lage: number; teil: string }) {
  if (punkte.length < 2) return null;
  const p = (v: number) => P([v, lage]);
  const a = p(punkte[0]), z = p(punkte[punkte.length - 1]);
  const senkrecht = Math.abs(z[0] - a[0]) < Math.abs(z[1] - a[1]);
  return (
    <g data-teil={`kette-${teil}`} className="stroke-foreground" strokeWidth={0.6}>
      <line x1={r2(a[0])} y1={r2(a[1])} x2={r2(z[0])} y2={r2(z[1])} />
      {punkte.map((v, i) => { const q = p(v); return <line key={`s${i}`} x1={r2(q[0] - 3)} y1={r2(q[1] + 3)} x2={r2(q[0] + 3)} y2={r2(q[1] - 3)} strokeWidth={1.1} />; })}
      {kettenTexte(punkte, k, ZEICHEN).map(t => {
        // Reihe 0 über der Linie, 1 und 2 darunter: so steht jede Zahl da, und die Kette geht auf (masse.ts).
        const m0 = p(t.mitte), d = t.reihe === 0 ? -4 : t.reihe === 1 ? 11 : 21;
        return senkrecht
          ? <text key={`t${t.i}`} data-glied={t.i} transform={`translate(${r2(m0[0] + d)},${r2(m0[1])}) rotate(-90)`} textAnchor="middle" fontSize={SCHRIFT - 1} className="fill-foreground" stroke="none" style={SAUM}>{t.text}</text>
          : <text key={`t${t.i}`} data-glied={t.i} x={r2(m0[0])} y={r2(m0[1] + d)} textAnchor="middle" fontSize={SCHRIFT - 1} className="fill-foreground" stroke="none" style={SAUM}>{t.text}</text>;
      })}
    </g>
  );
}

export function Fenster({ f, P }: { f: { a: Punkt; b: Punkt; seite: string; zu?: string; tuer?: string }; P: (p: Punkt) => Punkt }) {
  // Die Leibung reicht durch die ganze Wand: aussen 0.40 m, zur Loggia 0.12 m. Nach aussen liegt die Wand auf der
  // Seite weg vom Raum; das zeigt die Seite des Fensters.
  const d = f.seite === 'loggia' ? 0.12 : 0.4;
  const s = f.seite === 'loggia' ? f.zu ?? 'vorn' : f.seite;
  const n: Punkt = s === 'hinten' ? [0, -d] : s === 'vorn' ? [0, d] : s === 'anfang' ? [-d, 0] : s === 'ende' ? [d, 0] : [0, d];
  const ecken: Punkt[] = [f.a, f.b, [f.b[0] + n[0], f.b[1] + n[1]], [f.a[0] + n[0], f.a[1] + n[1]]];
  const bild = ecken.map(P);
  // Eine Fenstertür ist eine Schiebetür: zwei Flügel, die sich in der Mitte überlappen, statt zweier Glaslinien.
  const auf = (s: number, t: number): Punkt => [f.a[0] + (f.b[0] - f.a[0]) * s + n[0] * t, f.a[1] + (f.b[1] - f.a[1]) * s + n[1] * t];
  const glas = (t: number, s0 = 0, s1 = 1) => { const p = P(auf(s0, t)), q = P(auf(s1, t)); return `M${r2(p[0])},${r2(p[1])}L${r2(q[0])},${r2(q[1])}`; };
  return (
    <g>
      <path d={`M${bild.map(p => p.map(r2).join(',')).join('L')}Z`} fill="hsl(var(--card))" />
      <path data-tuer={f.tuer} d={f.tuer ? `${glas(0.3, 0, 0.55)}${glas(0.7, 0.45, 1)}` : `${glas(0.38)}${glas(0.62)}`} className="stroke-foreground" strokeWidth={f.tuer ? 1.5 : 0.7} fill="none" />
      <path d={`M${r2(bild[0][0])},${r2(bild[0][1])}L${r2(bild[3][0])},${r2(bild[3][1])}M${r2(bild[1][0])},${r2(bild[1][1])}L${r2(bild[2][0])},${r2(bild[2][1])}`} className="stroke-foreground" strokeWidth={0.7} fill="none" />
    </g>
  );
}

export function Tuere({ t, P }: { t: Tuer; P: (p: Punkt) => Punkt }) {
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
          const mass = v - punkte[i], text = massText(mass), m0 = p((v + punkte[i]) / 2);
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

/** Küchenzeile, Wanne, Dusche, WC und Lavabo, wie `ausstattung` (moebel.ts) sie stellt: dieselbe Lage prüft begehbar.ts. */
export function Ausstattung({ r, P, tueren }: { r: Raum; P: (p: Punkt) => Punkt; tueren: Tuer[] }) {
  return (
    <g>
      {ausstattung(r, tueren).map((x, i) => {
        const a = P([x.r.x0, x.r.y0]), b = P([x.r.x1, x.r.y1]), w = Math.abs(b[0] - a[0]), h = Math.abs(b[1] - a[1]), X = Math.min(a[0], b[0]), Y = Math.min(a[1], b[1]);
        if (x.art === 'wc' || x.art === 'lavabo') return <rect key={i} data-einbau={x.art} x={r2(X)} y={r2(Y)} width={r2(w)} height={r2(h)} rx={x.art === 'wc' ? r2(Math.min(w, h) / 2) : 1} />;
        // Die Küche mit einem Strich je 0.60 m Element, damit man sie nicht für ein Möbel hält.
        const laengs = w >= h, n = x.art === 'kueche' ? Math.max(1, Math.round(Math.max(x.r.x1 - x.r.x0, x.r.y1 - x.r.y0) / 0.6)) : 1;
        return (
          <g key={i} data-einbau={x.art}>
            <rect x={r2(X)} y={r2(Y)} width={r2(w)} height={r2(h)} rx={0.5} />
            {Array.from({ length: n - 1 }, (_, j) => { const t = (j + 1) / n; return laengs ? <line key={j} x1={r2(X + w * t)} y1={r2(Y)} x2={r2(X + w * t)} y2={r2(Y + h)} strokeWidth={0.4} /> : <line key={j} x1={r2(X)} y1={r2(Y + h * t)} x2={r2(X + w)} y2={r2(Y + h * t)} strokeWidth={0.4} />; })}
          </g>
        );
      })}
    </g>
  );
}
