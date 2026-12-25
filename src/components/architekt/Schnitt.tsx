import { useEffect, useId, useMemo, useRef, useState, type ReactNode, type RefObject, type SVGProps } from 'react';
import type { Flaeche } from '@/lib/architekt/geometrie';
import type { Baukoerper, Baurecht, Grenzstueck, Lage } from '@/lib/architekt/typen';
import {
  SCHNITT_RAND, abschnitte, achseDurch, baulinienAufAchse, blickText, geschosseImSchnitt, grenzstueckBei, haeuserInAnsicht,
  hoeheBei, jenseits, mittelUeber, profilAusEcken, profilHolen, sperrAufAchse, type Achse, type Profil,
} from '@/components/architekt/schnitt-daten';

/**
 * Der Schnitt A–A, wie ihn ein Architekt zeichnet (18. Dezember, Julian:
 * «würde ein Architekt so eine billige Zeichnung machen»): quer durch das
 * ganze Grundstück, von Nachbar zu Nachbar.
 *
 *   - Geschnittene Decken und Aussenwände schwarz, die Räume weiss, das
 *     Untergeschoss im Erdreich. Andere Häuser der Variante, die hinter der
 *     Schnittebene stehen, dünn in Ansicht.
 *   - Das Gelände des Bundes entlang der Linie (swissALTI3D) mit Erdreich;
 *     unter dem Haus gestrichelt, an den Fassaden mit seiner Kote.
 *   - Was das Recht zulässt, an jeder Fassade ab dem Gelände gemessen
 *     (§ 280 PBG alt: ab dem gewachsenen Boden; neu: ab dem massgebenden
 *     Terrain), dazu der Rücksprung des Attikas: alt das Profil unter 45°,
 *     neu die zurückversetzte Flucht (§ 275 Abs. 4 PBG).
 *   - Grenzen strichpunktiert, beschriftet mit dem, was dahinter liegt;
 *     Verkehrsbaulinie und Gewässerraum, wo die Linie sie quert.
 *   - Unten zwei Massketten: was gebaut ist (Grenze, Fassaden, Grenze) und
 *     was verlangt ist (Grenzabstand je Seite); rechts die Koten der Böden,
 *     ±0.00 mit Meereshöhe; ein Massstab.
 *
 * Nichts ist erfunden: Decken und Wände tragen die Stärken der Annahmen und
 * sagen es, das Gelände sagt, woher es kommt. Die Rechnung der Studie stellt
 * das Haus auf ebenen Boden; der Schnitt zeigt das wirkliche Gelände und
 * sagt, wo es davon abweicht. Schrift und Linien sind auf jedem Gerät gleich
 * gross: das Bild misst seine Breite.
 */
const BREITE_VORAB = 326;
const LINKS = 6;
/** Platz rechts für die Koten. */
const RECHTS = 78;
/** Stärke der Decken, Meter (Annahme; die Studie rechnet mit 3.0 m von Boden zu Boden). */
export const DECKE = 0.3;
/** Kleiner wird der Schnitt nicht, Bildpunkte je Meter: darunter zeigt er einen Ausschnitt um die Häuser. */
const KLEINSTER_MASSSTAB = 5.5;
/** Schrift im Bild, Bildpunkte (DESIGN.md: Etiketten ab 11). */
const SCHRIFT = 11;
/** Breite eines Zeichens dieser Schrift, geschätzt, Bildpunkte. */
const ZEICHEN = 6.1;
/** Wie weit neben der Fassade das Mass der zulässigen Höhe steht, Bildpunkte. */
const HOEHE_NEBEN = 10;
/** Ein heller Saum um Schrift, die auf Linien liegt. */
const SAUM = { paintOrder: 'stroke' as const, stroke: 'hsl(var(--card))', strokeWidth: 3.5, strokeLinejoin: 'round' as const };

const de = (n: number, s = 1) => n.toLocaleString('de-CH', { maximumFractionDigits: s });
const m2s = (n: number) => n.toFixed(2);
const kote = (n: number) => (Math.abs(n) < 0.005 ? '±0.00' : `${n > 0 ? '+' : '−'}${Math.abs(n).toFixed(2)}`);
const KURZ = (g: { art: string; name: string }) => (g.art === 'attika' ? 'Attika' : g.art === 'unter' ? (g.name.startsWith('Sockel') ? 'Sockel' : 'UG') : g.name === 'Erdgeschoss' ? 'EG' : g.name.replace('Obergeschoss', 'OG'));
const r2 = (n: number) => Math.round(n * 100) / 100;
const breiteVon = (t: string) => t.length * ZEICHEN;

/** Name eines Hauses wie im Bauprojekt und in der Volumenstudie: A, B, … (vorher hier 1, 2, …). */
export function hausBuchstabe(i: number): string { return 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[i] ?? String(i + 1); }

function T({ children, ...p }: SVGProps<SVGTextElement> & { children: ReactNode }) {
  return <text fontSize={SCHRIFT} {...p}>{children}</text>;
}

/** Wie das Gelände steht: noch nicht beim Bund, vom Bund, oder der Bund antwortet nicht. */
type Gelaende = { stand: 'laedt' } | { stand: 'da'; profil: Profil } | { stand: 'fehlt' };
type LageImSchnitt = Pick<Lage, 'parzelle' | 'nachbarn' | 'boden' | 'baulinien' | 'gelaende' | 'sperrflaechen'>;
type RechtImSchnitt = Pick<Baurecht, 'hoehe' | 'attikaRuecksprung' | 'fassung'>;

/** Bildpunkte (CSS, 96 je Zoll) je Meter bei einem Massstab 1:m auf Papier. */
export const pxJeMeter = (m: number) => (1000 / m) * (96 / 25.4);

export function Schnitt({ koerper, lage, grundstueck, recht, wand, grenze = [], dazu = [], profilLaden = profilHolen, druck }: {
  /** Die Häuser der Variante; die Linie liegt quer durch das erste. */
  koerper: Baukoerper[];
  lage: LageImSchnitt;
  grundstueck: Flaeche;
  recht: RechtImSchnitt;
  /** Stärke der Aussenwand, Meter (Annahme der Studie). */
  wand: number;
  /** Die Grenzstücke des Baufelds mit ihrem verlangten Abstand. */
  grenze?: Grenzstueck[];
  dazu?: string[];
  /** Woher das Gelände entlang der Linie kommt; im Test ein Ersatz. */
  profilLaden?: typeof profilHolen;
  /**
   * Für den Druck: feste Breite in CSS-Bildpunkten und die erlaubten Massstäbe. Der Schnitt nimmt den
   * grössten, bei dem das Grundstück Platz hat, und schreibt ihn hin (Aui-Bericht, Blatt Schnitt A–A).
   * Schrift bleibt 11 px = 8.25 pt, weil das Bild auf Papier genau so breit steht.
   */
  druck?: { breite: number; massstaebe: number[] };
}) {
  const erstes = koerper[0];
  const achse = useMemo(() => (erstes ? achseDurch(erstes) : null), [erstes]);
  const stuecke = useMemo(() => (achse ? abschnitte(achse, grundstueck) : []), [achse, grundstueck]);
  const haupt = stuecke.find(([a, z]) => a <= 1e-6 && z >= -1e-6) ?? null;
  const von = (haupt?.[0] ?? -(erstes?.tiefe ?? 10)) - SCHNITT_RAND, bis = (haupt?.[1] ?? (erstes?.tiefe ?? 10)) + SCHNITT_RAND;

  const [bund, setBund] = useState<Gelaende>({ stand: 'laedt' });
  useEffect(() => {
    if (!achse) return;
    const ab = new AbortController();
    setBund({ stand: 'laedt' });
    // Eine Antwort, die nach einem Wechsel der Variante kommt, gehört zur alten Linie: der Abbruch verwirft sie.
    profilLaden(achse, von, bis, ab.signal).then(p => { if (!ab.signal.aborted) setBund({ stand: 'da', profil: p }); })
      .catch(() => { if (!ab.signal.aborted) setBund({ stand: 'fehlt' }); });
    return () => ab.abort();
  }, [achse, von, bis, profilLaden]);
  const ecken = useMemo(() => (achse ? profilAusEcken(achse, lage, von, bis) : null), [achse, lage, von, bis]);
  const profil = bund.stand === 'da' ? bund.profil : ecken;

  const bild = useRef<SVGSVGElement>(null);
  const [b, setB] = useState(druck?.breite ?? BREITE_VORAB);
  useEffect(() => {
    const el = bild.current;
    if (druck || !el || typeof ResizeObserver === 'undefined') return;
    const messen = () => { const w = el.getBoundingClientRect().width; if (w > 0) setB(v => (Math.abs(v - w) < 0.5 ? v : w)); };
    messen();
    const ro = new ResizeObserver(messen);
    ro.observe(el);
    return () => ro.disconnect();
  }, [druck]);
  const id = `s${useId().replace(/:/g, '')}`;

  if (!erstes || !achse) return null;
  return <Zeichnung {...{ koerper, lage, recht, wand, grenze, dazu, achse, stuecke, haupt, von, bis, profil, bund, b, bild, id, massstaebe: druck?.massstaebe }} />;
}

function Zeichnung({ koerper, lage, recht, wand, grenze, dazu, achse, stuecke, haupt, von, bis, profil, bund, b, bild, id, massstaebe }: {
  koerper: Baukoerper[]; lage: LageImSchnitt; recht: RechtImSchnitt; wand: number; grenze: Grenzstueck[]; dazu: string[];
  achse: Achse; stuecke: [number, number][]; haupt: [number, number] | null; von: number; bis: number;
  profil: Profil | null; bund: Gelaende; b: number; bild: RefObject<SVGSVGElement>; id: string; massstaebe?: number[];
}) {
  const erstes = koerper[0];
  const bundDa = bund.stand === 'da';

  // ±0.00 ist der Erdgeschossboden des ersten Hauses, auf dem mittleren Gelände darunter. Mit dem Profil des Bundes
  // gemittelt über die Tiefe des Hauses auf der Linie; ohne es die Kote der Studie (Höhen an den Ecken der Parzelle).
  const eigeneRoh = geschosseImSchnitt(achse, [erstes]);
  const voll0 = eigeneRoh.filter(g => g.art === 'voll');
  const null0 = bundDa && profil && voll0.length
    ? mittelUeber(profil.punkte, Math.min(...voll0.map(g => g.von)), Math.max(...voll0.map(g => g.bis)))
    : erstes.kote ?? (profil ? hoeheBei(profil.punkte, 0) : null);
  const gelaende = profil && null0 != null ? profil.punkte.map(p => ({ t: p.t, z: p.z - null0 })) : null;
  const zBei = (t: number) => (gelaende ? hoeheBei(gelaende, t) : 0);
  // Jedes weitere Haus steht auf dem mittleren Gelände unter ihm, wie das erste: mit dem Profil des Bundes daraus,
  // sonst aus der Differenz der Koten der Studie (an der Neubrunnenstrasse mit 2797 stand es so 0.35 m zu hoch).
  const versatz = (k: Baukoerper, i: number): number => {
    if (i === 0) return 0;
    if (bundDa && gelaende) {
      const ts = k.geschosse.filter(g => g.art === 'voll').flatMap(g => g.umriss.map(p => (p[0] - achse.o[0]) * achse.u[0] + (p[1] - achse.o[1]) * achse.u[1]));
      if (ts.length) return mittelUeber(gelaende, Math.min(...ts), Math.max(...ts));
    }
    return k.kote != null && erstes.kote != null ? k.kote - erstes.kote : 0;
  };
  const teile = geschosseImSchnitt(achse, koerper, versatz);
  if (!teile.length) return null;
  const ansicht = haeuserInAnsicht(achse, koerper, versatz);

  // Das erste Haus auf der Linie: Fassaden, Traufe, Attika.
  const eigene = teile.slice(0, eigeneRoh.length);
  const voll = eigene.filter(g => g.art === 'voll');
  const attika = eigene.find(g => g.art === 'attika') ?? null;
  const hausVon = Math.min(...voll.map(g => g.von)), hausBis = Math.max(...voll.map(g => g.bis));
  const traufe = Math.max(...voll.map(g => g.z1));
  const dach = Math.max(...eigene.map(g => g.z1));
  const hoehe = recht.hoehe;
  const gesamt = hoehe?.name === 'Gesamthöhe';
  const fassaden = [{ t: hausVon, s: -1 as const, z: zBei(hausVon) }, { t: hausBis, s: 1 as const, z: zBei(hausBis) }];
  // Gemessen ab dem Gelände an der Fassade bis zur Traufe; die Gesamthöhe bis zum höchsten Punkt.
  const gemessen = fassaden.map(f => (gesamt ? dach : traufe) - f.z);
  const zuHoch = hoehe ? fassaden.map((f, i) => ({ ...f, um: gemessen[i] - hoehe.wert })).filter(f => f.um > 0.005) : [];
  const hang = Math.abs(fassaden[1].z - fassaden[0].z);

  // ---- Massstab und Ausschnitt
  const platz = b - LINKS - RECHTS;
  const hausA = Math.min(...teile.map(g => g.von)) - 5, hausB = Math.max(...teile.map(g => g.bis)) + 5;
  let w0 = von, w1 = bis;
  if (platz / (bis - von) < KLEINSTER_MASSSTAB) {
    // Ist das Grundstück so breit, dass das Haus klein würde: ein Ausschnitt um die Häuser, das Gelände abgebrochen
    // (Neubrunnenstrasse 15 mit 2797: 133 m auf 240 Bildpunkten, das Haus wäre 27 Bildpunkte breit).
    const breit = Math.max(platz / KLEINSTER_MASSSTAB, hausB - hausA), mitte = (hausA + hausB) / 2;
    w1 = Math.min(bis, Math.max(von, mitte - breit / 2) + breit);
    w0 = Math.max(von, w1 - breit);
  }
  // Im Druck ein runder Massstab: der feinste, bei dem der Ausschnitt Platz hat; sonst der gröbste mit Ausschnitt.
  const massstab = massstaebe?.length ? ([...massstaebe].sort((a, c) => a - c).find(m => (w1 - w0) * pxJeMeter(m) <= platz) ?? Math.max(...massstaebe)) : null;
  if (massstab != null && (w1 - w0) * pxJeMeter(massstab) > platz) {
    const breit = platz / pxJeMeter(massstab), mitte = (hausA + hausB) / 2;
    w1 = Math.min(bis, Math.max(von, mitte - breit / 2) + breit);
    w0 = Math.max(von, w1 - breit);
  }
  const k = massstab != null ? pxJeMeter(massstab) : Math.min(platz / (w1 - w0), 16);
  const imBild = (t: number) => t >= w0 - 1e-6 && t <= w1 + 1e-6;
  const zs = [...teile.map(g => g.z1), ...ansicht.flatMap(h => h.geschosse.map(g => g.z1)), ...(gelaende ?? []).filter(p => imBild(p.t)).map(p => p.z)];
  const zulOben = hoehe ? Math.max(...fassaden.map(f => f.z + hoehe.wert)) : 0;
  const oben = Math.max(...zs, zulOben, 0) + 2.4;
  const tiefster = Math.min(...teile.map(g => g.z0 - DECKE), ...(gelaende ?? []).filter(p => imBild(p.t)).map(p => p.z), 0);
  const erdeBis = tiefster - 1.2;
  const x = (t: number) => LINKS + (t - w0) * k;
  const y = (z: number) => (oben - z) * k;
  const rechts = x(w1);
  const P = (t: number, z: number) => `${r2(x(t))},${r2(y(z))}`;
  const gelaendePfad = gelaende ? `M${gelaende.map(p => P(p.t, p.z)).join('L')}` : `M${P(w0, 0)}L${P(w1, 0)}`;
  const gelaendeVon = gelaende ? gelaende[0].t : w0, gelaendeBis = gelaende ? gelaende[gelaende.length - 1].t : w1;

  // Wo die Linie durch ein Haus geht (über alle Geschosse), Abschnitte zusammengelegt.
  const haeuserAufLinie: [number, number][] = [];
  for (const [a, z] of teile.map(g => [g.von, g.bis] as [number, number]).sort((p, q) => p[0] - q[0])) {
    const v = haeuserAufLinie[haeuserAufLinie.length - 1];
    if (v && a <= v[1] + 1e-6) v[1] = Math.max(v[1], z); else haeuserAufLinie.push([a, z]);
  }

  // ---- Grenzen: jedes Ende eines Abschnitts des Grundstücks. Was dahinter liegt, in der Mitte der Lücke: an der
  // Kehlhofstrasse tritt die Linie für einen Meter aus dem Grundstück und wieder hinein.
  const grenzen = stuecke.flatMap(([a, z]) => [a, z]).filter(t => t >= von - 1e-6 && t <= bis + 1e-6);
  const hinter = (t: number, i: number): string | null => {
    const naechste = grenzen.filter(g => (i % 2 === 0 ? g < t - 1e-6 : g > t + 1e-6));
    const ziel = naechste.length ? (i % 2 === 0 ? (t + Math.max(...naechste)) / 2 : (t + Math.min(...naechste)) / 2) : t + (i % 2 === 0 ? -1 : 1);
    return jenseits(achse, lage, ziel, dazu);
  };
  const baulinien = baulinienAufAchse(achse, lage, von, bis);
  const gewaesserraum = sperrAufAchse(achse, lage, w0, w1);

  // ---- Koten der Böden des ersten Hauses; stehen zwei näher als eine Zeile, bleibt die untere. ±0.00 bleibt immer
  // (mit der Meereshöhe darunter), darum hat die nächste darüber zwei Zeilen Abstand.
  const koten: number[] = [];
  for (const z of [...new Set(eigene.flatMap(g => [g.z0, g.z1]).map(r2))].sort((p, q) => p - q)) {
    const vorher = koten[koten.length - 1];
    const noetig = vorher != null && Math.abs(vorher) < 0.005 ? 26 : 13;
    if (Math.abs(z) < 0.005) { while (koten.length && (0 - koten[koten.length - 1]) * k < 13) koten.pop(); koten.push(z); continue; }
    if (vorher == null || (z - vorher) * k >= noetig) koten.push(z);
  }

  // ---- Massketten. Oben, was gebaut ist; unten, was verlangt ist.
  const yBasis = (oben - erdeBis) * k;
  const yIst = yBasis + 18;
  const punkte = [...(haupt ? [haupt[0]] : []), ...[...new Set(eigene.filter(g => g.art !== 'attika').flatMap(g => [r2(g.von), r2(g.bis)]))].sort((p, q) => p - q), ...(haupt ? [haupt[1]] : [])];
  const kette = punkte.map(t => Math.min(w1, Math.max(w0, t)));
  const offen = punkte.map(t => !imBild(t));
  const unterKette = kette.slice(1).some((t, i) => offen[i] || offen[i + 1] || (t - kette[i]) * k < breiteVon(m2s(punkte[i + 1] - punkte[i])) + 4);
  // Je Seite der verlangte Abstand: das Grenzstück, das an der Grenze liegt. An einer Baulinie gilt sie, nicht ein Abstand.
  const verlangt = haupt ? [{ t: haupt[0], s: 1 }, { t: haupt[1], s: -1 }].map(({ t, s }) => {
    const g = grenzstueckBei(achse, grenze, t);
    return g && !g.baulinie && g.abstand > 0 && imBild(t) ? { t, s, abstand: g.abstand } : null;
  }).filter((v): v is NonNullable<typeof v> => !!v) : [];
  const yVerlangt = yIst + (unterKette ? 40 : 30);
  const yMassstab = (verlangt.length ? yVerlangt : yIst + (unterKette ? 12 : 0)) + 30;
  const H = yMassstab + 14;
  const zehn = (platz / k) / 3 >= 10 ? 10 : 5;

  return (
    <figure className="space-y-2">
      <svg ref={bild} data-massstab={massstab ?? undefined} role="img" aria-label={`Schnitt A–A quer durch das Grundstück, ${blickText(achse.blick)}`} viewBox={`0 0 ${r2(b)} ${r2(H)}`}
           className="block w-full text-foreground" style={{ aspectRatio: `${r2(b)} / ${r2(H)}` }}>
        <defs>
          <pattern id={`${id}-erde`} width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1={0} y1={0} x2={0} y2={6} className="stroke-foreground/35" strokeWidth={0.75} />
          </pattern>
          <clipPath id={`${id}-aus`}><rect x={x(w0)} y={0} width={(w1 - w0) * k} height={yBasis + 1} /></clipPath>
          <mask id={`${id}-frei`}>
            <rect x={0} y={0} width={b} height={H} fill="white" />
            {haeuserAufLinie.map(([a, z], i) => <rect key={i} x={x(a)} y={0} width={(z - a) * k} height={H} fill="black" />)}
          </mask>
          <clipPath id={`${id}-haus`}>{haeuserAufLinie.map(([a, z], i) => <rect key={i} x={x(a)} y={0} width={(z - a) * k} height={H} />)}</clipPath>
        </defs>

        <g clipPath={`url(#${id}-aus)`}>
          {/* Gewässerraum: wo die Linie ihn quert, über dem Gelände hinterlegt wie im Lageplan. */}
          {gewaesserraum.map(([a, z], i) => {
            const m = (a + z) / 2, tx = x(m), ty = y(zBei(m)) - 4;
            return (
              <g key={`gw${i}`} data-teil="gewaesserraum">
                <rect x={x(a)} y={y(oben - 0.4)} width={(z - a) * k} height={Math.max(0, y(zBei(m)) - y(oben - 0.4))} fill="rgb(47 128 237 / 0.10)" />
                {[a, z].map(t => <line key={t} x1={x(t)} y1={y(oben - 0.4)} x2={x(t)} y2={y(zBei(t))} stroke="rgb(47 128 237 / 0.7)" strokeWidth={1} strokeDasharray="2 3" />)}
                {(z - a) * k >= SCHRIFT + 4 && <T x={tx} y={ty} transform={`rotate(-90 ${r2(tx)} ${r2(ty)})`} dominantBaseline="central" fill="rgb(47 128 237)">{lage.sperrflaechen.some(s => s.art === 'zone') ? 'Uferschutzzone' : 'Gewässerraum'}</T>}
              </g>
            );
          })}

          {/* Erdreich unter dem Gelände, schraffiert. */}
          <path data-teil="erdreich" d={`${gelaendePfad}L${P(gelaendeBis, erdeBis)}L${P(gelaendeVon, erdeBis)}Z`} fill={`url(#${id}-erde)`} />

          {/* Häuser hinter der Schnittebene: in Ansicht, dünn, ohne Füllung. */}
          {ansicht.map(h => (
            <g key={`an${h.index}`} data-teil="ansicht" fill="none" className="stroke-foreground/55" strokeWidth={0.75}>
              {h.geschosse.map((g, i) => <rect key={i} x={x(g.von)} y={y(g.z1)} width={(g.bis - g.von) * k} height={(g.z1 - g.z0) * k} />)}
            </g>
          ))}

          {/* Das Gelände ausserhalb der Häuser durchgezogen; unter dem Haus gestrichelt (siehe unten). */}
          <path data-teil="boden" d={gelaendePfad} fill="none" className="stroke-foreground" strokeWidth={1.5} strokeLinejoin="round" mask={`url(#${id}-frei)`} />

          {/* Die Räume weiss, dann was geschnitten ist schwarz: Decke unter jedem Boden, Decke über jedem Geschoss, Aussenwände. */}
          {teile.map((g, i) => <rect key={`r${i}`} data-teil={g.art} x={x(g.von)} y={y(g.z1)} width={(g.bis - g.von) * k} height={(g.z1 - g.z0) * k} className="fill-card" />)}
          <g data-teil="geschnitten" className="fill-foreground">
            {teile.flatMap((g, i) => {
              const w = Math.min(wand, (g.bis - g.von) / 2);
              return [
                <rect key={`b${i}`} x={x(g.von)} y={y(g.z0)} width={(g.bis - g.von) * k} height={DECKE * k} />,
                <rect key={`d${i}`} x={x(g.von)} y={y(g.z1)} width={(g.bis - g.von) * k} height={DECKE * k} />,
                <rect key={`l${i}`} x={x(g.von)} y={y(g.z1)} width={w * k} height={(g.z1 - g.z0) * k} />,
                <rect key={`w${i}`} x={x(g.bis - w)} y={y(g.z1)} width={w * k} height={(g.z1 - g.z0) * k} />,
              ];
            })}
          </g>
          {teile.map((g, i) => (g.z1 - g.z0 - DECKE) * k >= SCHRIFT + 3 && (g.bis - g.von - 2 * wand) * k >= breiteVon(KURZ(g)) + 6 && (
            <T key={`t${i}`} x={x((g.von + g.bis) / 2)} y={y((g.z0 + g.z1 - DECKE) / 2)} textAnchor="middle" dominantBaseline="central" className="fill-muted-foreground">{KURZ(g)}</T>
          ))}
          {/* Unter dem Haus das gewachsene Gelände, gestrichelt: so sieht man, wie tief es eingreift oder wo es aufsteht. */}
          <path data-teil="gewachsen" d={gelaendePfad} fill="none" className="stroke-foreground/70" strokeWidth={0.75} strokeDasharray="3 2" clipPath={`url(#${id}-haus)`} />

          {/* Grenzen strichpunktiert; was dahinter liegt, senkrecht aussen an der Linie. */}
          {grenzen.map((t, i) => {
            if (!imBild(t)) return null;
            const ziel = hinter(t, i), aussen = i % 2 === 0 ? -1 : 1;
            const z0 = zBei(t), raum = (oben - 0.5 - z0) * k - 6;
            const kurz = ziel?.replace(/^Parzelle /, '') ?? null;
            const text = ziel && breiteVon(ziel) <= raum ? ziel : kurz && breiteVon(kurz) <= raum ? kurz : null;
            const tx = x(t) + aussen * 4, ty = y(z0) - 4;
            return (
              <g key={`g${i}`} data-teil="grenze">
                <line x1={x(t)} y1={y(oben - 0.5)} x2={x(t)} y2={y(erdeBis)} className="stroke-foreground/70" strokeWidth={0.75} strokeDasharray="8 2 1.5 2" />
                {text && <T x={tx} y={ty} transform={`rotate(-90 ${r2(tx)} ${r2(ty)})`} dominantBaseline={aussen < 0 ? 'auto' : 'hanging'} className="fill-muted-foreground" {...SAUM}>{text}</T>}
              </g>
            );
          })}
          {baulinien.map(t => {
            // Rechts an der Linie: links steht oft das Mass der zulässigen Höhe neben der Fassade.
            const tx = x(t) + 3, ty = y(zBei(t) + 0.6);
            return (
              <g key={`bl${t}`} data-teil="baulinie">
                <line x1={x(t)} y1={y(oben - 1.4)} x2={x(t)} y2={y(erdeBis)} className="stroke-destructive" strokeWidth={1} strokeDasharray="6 4" />
                {/* Senkrecht an der Linie, wie im Plan: so kreuzt sie keine andere Beschriftung. */}
                <T x={tx} y={ty} transform={`rotate(-90 ${r2(tx)} ${r2(ty)})`} dominantBaseline="hanging" className="fill-destructive" {...SAUM}>Baulinie</T>
              </g>
            );
          })}
          {/* Was das Recht zulässt, an jeder Fassade ab dem Gelände dort: ein Mass senkrecht neben der Fassade bis zur
              zulässigen Höhe, dort ein kurzer Strich nach aussen. Wird es überschritten, rot. */}
          {hoehe && fassaden.map((f, i) => {
            const zul = f.z + hoehe.wert, xm = x(f.t) + f.s * HOEHE_NEBEN, rot = gemessen[i] - hoehe.wert > 0.005;
            // Der Name, wo er Platz hat; sonst nur die Zahl (die Legende nennt den Namen).
            const lang = `${hoehe.name} ${m2s(hoehe.wert)}`, platzH = (zul - f.z) * k - 6;
            const text = breiteVon(lang) <= platzH ? lang : m2s(hoehe.wert), tx = xm + f.s * 3, ty = y((f.z + zul) / 2);
            return (
              <g key={`h${i}`} data-teil="hoehe" className={rot ? 'stroke-destructive' : 'stroke-accent'} strokeWidth={0.9}>
                <line x1={xm} y1={y(f.z)} x2={xm} y2={y(zul)} />
                <line x1={xm - 3} y1={y(f.z) + 3} x2={xm + 3} y2={y(f.z) - 3} strokeWidth={1.2} />
                <line x1={xm - 3} y1={y(zul) + 3} x2={xm + 3} y2={y(zul) - 3} strokeWidth={1.2} />
                <line x1={x(f.t)} y1={y(zul)} x2={x(f.t + f.s * 2.5)} y2={y(zul)} strokeDasharray="4 2" />
                {breiteVon(text) <= (zul - f.z) * k - 6 && (
                  <T x={tx} y={ty} transform={`rotate(-90 ${r2(tx)} ${r2(ty)})`} textAnchor="middle" dominantBaseline={f.s < 0 ? 'auto' : 'hanging'}
                     className={rot ? 'fill-destructive' : 'fill-accent'} stroke="none">{text}</T>
                )}
              </g>
            );
          })}
          {/* Der Rücksprung des Attikas: nach altem Recht das Profil unter 45° von der Traufe, nach neuem die Flucht,
              um die das Attika an den Traufseiten zurückversetzt sein muss (§ 275 Abs. 4 PBG). */}
          {attika && recht.attikaRuecksprung.wert > 0 && (
            <g data-teil="dachprofil" className="stroke-accent" fill="none" strokeWidth={0.9} strokeDasharray="5 3">
              {fassaden.map(f => {
                const um = (attika.z1 - traufe) * recht.attikaRuecksprung.wert;
                return recht.attikaRuecksprung.wert >= 1
                  ? <line key={f.t} x1={x(f.t)} y1={y(traufe)} x2={x(f.t - f.s * um)} y2={y(attika.z1)} />
                  : <line key={f.t} x1={x(f.t - f.s * um)} y1={y(traufe)} x2={x(f.t - f.s * um)} y2={y(attika.z1)} />;
              })}
            </g>
          )}

        </g>

        {/* Koten des Geländes an den Fassaden: ein offenes Dreieck, damit sie sich von den Böden unterscheiden. */}
        {gelaende && fassaden.map((f, i) => {
          const tx = x(f.t) + f.s * 6, ty = y(f.z) + 4;
          return (
            <g key={`gk${i}`} data-teil="gelaendekote">
              <path d={`M${r2(x(f.t) + f.s * 6 - 3)},${r2(y(f.z) - 5)}h6l-3,5z`} fill="none" className="stroke-foreground" strokeWidth={0.9} />
              <T x={tx} y={ty} textAnchor={f.s < 0 ? 'end' : 'start'} dominantBaseline="hanging" className="fill-foreground tabular-nums" {...SAUM}>{kote(f.z)}</T>
            </g>
          );
        })}
        {/* Wo der Ausschnitt das Gelände abschneidet: das Zeichen für einen Abbruch, nach innen gezeichnet. */}
        {[w0 > von + 1e-6 ? { t: w0, s: 1 } : null, w1 < bis - 1e-6 ? { t: w1, s: -1 } : null].filter((v): v is { t: number; s: number } => !!v).map(({ t, s }) => {
          const z = zBei(t), xm = x(t);
          return <path key={`ab${t}`} data-teil="abbruch" d={`M${r2(xm)},${r2(y(z) - 10)}l0,6l${4 * s},3l${-8 * s},4l${4 * s},3l0,${r2(Math.max(4, (z - erdeBis) * k - 6))}`} fill="none" className="stroke-foreground" strokeWidth={1} />;
        })}

        {/* Koten der Böden und Decken des ersten Hauses, rechts; dünne Hilfslinien von der Fassade dorthin. */}
        {koten.map(z => (
          <g key={`k${z}`} data-teil="kote">
            <line x1={x(Math.min(w1, hausBis))} y1={y(z)} x2={rechts + 8} y2={y(z)} className="stroke-foreground/25" strokeWidth={0.5} strokeDasharray="1 2" />
            <line x1={rechts + 8} y1={y(z)} x2={rechts + 20} y2={y(z)} className="stroke-foreground/60" strokeWidth={0.75} />
            <path d={`M${r2(rechts + 11)},${r2(y(z) - 5)}h6l-3,5z`} className="fill-foreground/80" />
            <T x={rechts + 23} y={y(z)} dominantBaseline="central" className="fill-foreground tabular-nums">{kote(z)}</T>
            {Math.abs(z) < 0.005 && null0 != null && (
              // Steht eine Kote knapp darunter (Sockel am Hang), kommt die Meereshöhe darüber (Jury 19. Dezember: überlagert).
              <T data-teil="meereshoehe" x={rechts + 23} y={y(z) + (koten.some(o => o < z && (z - o) * k < 26) ? -13 : 13)} dominantBaseline="central" fontSize={SCHRIFT - 1} className="fill-muted-foreground tabular-nums">{`= ${null0.toFixed(2)}`}</T>
            )}
          </g>
        ))}

        {/* Masskette, was gebaut ist: Grenze, Fassaden, Grenze, mit Hilfslinien. Eine Zahl, die nicht zwischen ihre Striche
            passt, steht darunter; keine fällt weg. */}
        <g data-teil="masskette" className="stroke-foreground/70" strokeWidth={0.75}>
          <line x1={x(kette[0])} y1={yIst} x2={x(kette[kette.length - 1])} y2={yIst} />
          {kette.map((t, i) => !offen[i] && (
            <g key={`m${i}`}>
              <line x1={x(t)} y1={i === 0 || i === kette.length - 1 ? yIst - 6 : y(Math.min(0, zBei(t))) + 3} x2={x(t)} y2={yIst + 4} strokeWidth={0.5} />
              <line x1={x(t) - 3} y1={yIst + 3} x2={x(t) + 3} y2={yIst - 3} strokeWidth={1.25} />
            </g>
          ))}
          {kette.slice(1).map((t, i) => {
            const m = punkte[i + 1] - punkte[i];
            if (offen[i] || offen[i + 1]) {
              const links = offen[i];
              return <T key={`v${i}`} x={links ? x(kette[i]) + 1 : x(t) - 1} y={yIst + 15} textAnchor={links ? 'start' : 'end'} className="fill-foreground tabular-nums" stroke="none">{links ? `← ${m2s(m)} bis Grenze` : `${m2s(m)} bis Grenze →`}</T>;
            }
            const passt = (t - kette[i]) * k >= breiteVon(m2s(m)) + 4;
            return <T key={`v${i}`} x={x((t + kette[i]) / 2)} y={passt ? yIst - 4 : yIst + 15} textAnchor="middle" className="fill-foreground tabular-nums" stroke="none">{m2s(m)}</T>;
          })}
        </g>
        {/* Masskette, was verlangt ist: der Grenzabstand je Seite, aus dem Baufeld der Studie. */}
        {verlangt.length > 0 && (
          <g data-teil="verlangt" className="stroke-accent/80" strokeWidth={0.75}>
            {verlangt.map((v, i) => {
              const a = v.t, z = v.t + v.s * v.abstand, text = `mind. ${m2s(v.abstand)}`;
              const passtBei = (w: typeof v) => w.abstand * k >= breiteVon(`mind. ${m2s(w.abstand)}`) + 4;
              const passt = passtBei(v);
              // Auf dem Handy rücken beide Zahlen nach innen und lagen übereinander (Stäfa, 25. Dezember): die zweite steht unter der Linie.
              const frei = verlangt.reduce((summe, w) => summe + (passtBei(w) ? 0 : breiteVon(`mind. ${m2s(w.abstand)}`) + 8), 0);
              const innen = verlangt.length > 1 ? Math.abs((verlangt[0].t + verlangt[0].s * verlangt[0].abstand) - (verlangt[1].t + verlangt[1].s * verlangt[1].abstand)) * k : Infinity;
              const unten = i > 0 && !passt && frei > innen;
              return (
                <g key={`vl${v.t}`}>
                  <line x1={x(a)} y1={yVerlangt} x2={x(z)} y2={yVerlangt} />
                  {[a, z].map(t => <line key={t} x1={x(t) - 3} y1={yVerlangt + 3} x2={x(t) + 3} y2={yVerlangt - 3} strokeWidth={1.25} />)}
                  <T x={passt ? x((a + z) / 2) : x(z) + v.s * 4} y={unten ? yVerlangt + 13 : yVerlangt - 4} textAnchor={passt ? 'middle' : v.s > 0 ? 'start' : 'end'} className="fill-accent tabular-nums" stroke="none">{text}</T>
                </g>
              );
            })}
          </g>
        )}
        {/* Massstab. */}
        <g data-teil="massstab" className="stroke-foreground" strokeWidth={1.25}>
          <path d={`M${r2(x(w0) + 1)},${r2(yMassstab - 4)}v4h${r2(zehn * k)}v-4`} fill="none" />
          <T x={x(w0) + 1 + zehn * k + 5} y={yMassstab} className="fill-foreground" stroke="none">{`${zehn} m${massstab != null ? `   Massstab 1:${massstab}` : ''}`}</T>
        </g>
        {/* Die Enden der Schnittlinie, wie im Lageplan: zweimal A. */}
        <T x={2} y={12} fontSize={SCHRIFT + 1} className="fill-foreground font-medium">A</T>
        <T x={rechts - 2} y={12} fontSize={SCHRIFT + 1} textAnchor="end" className="fill-foreground font-medium">A</T>
      </svg>
      <figcaption className="space-y-1 text-xs text-muted-foreground">
        <p>
          Schnitt A–A quer durch {koerper.length > 1 ? 'Haus A' : 'das Haus'}, {blickText(achse.blick)}.
          {null0 != null && <> ±0.00 = {null0.toFixed(2)} m ü. M., der Erdgeschossboden auf dem mittleren Gelände unter dem Haus.</>}
          {ansicht.length > 0 && <> Dahinter in Ansicht: {ansicht.length === 1 ? `Haus ${hausBuchstabe(ansicht[0].index)}` : `die Häuser ${ansicht.map(h => hausBuchstabe(h.index)).join(' und ')}`} der Variante.</>}
        </p>
        <p>
          Gelände: {bundDa ? 'swissALTI3D entlang der Linie, © swisstopo'
            : bund.stand === 'laedt' ? 'wird beim Bund geholt; bis dahin aus den Höhen an den Ecken der Parzelle gemittelt'
              : profil ? 'aus den Höhen an den Ecken der Parzelle gemittelt, nur über der Parzelle (der Höhendienst des Bundes antwortet nicht)'
                : 'nicht geladen, eben gezeichnet'}; unter dem Haus gestrichelt.
          {' '}Decken {de(DECKE * 100, 0)} cm, Aussenwände {de(wand * 100, 0)} cm: Annahmen.
        </p>
        {hoehe && (
          <p>
            {hoehe.name} der Zone an jeder Fassade ab dem {recht.fassung === 'alt' ? 'gewachsenen Boden' : 'massgebenden Terrain'} gemessen
            {attika && recht.attikaRuecksprung.wert > 0 ? (recht.attikaRuecksprung.wert >= 1 ? ', dazu das Profil unter 45° für das Attika' : ', dazu die Flucht, um die das Attika zurückversetzt sein muss') : ''}.
            {verlangt.length > 0 && ' Unten der verlangte Grenzabstand.'}
          </p>
        )}
        {koerper[0]?.sockel && (
          // Am Hang (projekt/ort.ts): talseitig liegt ein Geschoss frei. Gezeichnet ist es, wo die Variante ein Untergeschoss hat.
          <p className="text-foreground" data-teil="sockel">
            Am Hang: das Gelände fällt unter dem Haus um {m2s(koerper[0].sockel.unterschied)} m. {koerper[0].geschosse.some(g => g.art === 'unter')
              ? 'Das Untergeschoss liegt talseitig frei: Sockel mit Gartenwohnungen zur Talseite.'
              : 'Talseitig liesse sich ein Sockelgeschoss mit Gartenwohnungen freilegen; diese Variante rechnet ohne Untergeschoss.'} Die Zufahrt der Tiefgarage gehört auf die Seite, auf der das Gelände die Rampe kurz macht.
          </p>
        )}
        {(zuHoch.length > 0 || (gelaende && hang >= 0.5)) && (
          <p className="text-foreground">
            {zuHoch.map(f => `An der Fassade ${f.s < 0 ? 'links' : 'rechts'} liegt die ${gesamt ? 'Oberkante' : 'Traufe'} ${m2s(f.um)} m über der zulässigen Höhe. `).join('')}
            {gelaende && hang >= 0.5 ? `Das Gelände fällt über die Tiefe des Hauses um ${m2s(hang)} m; die Studie rechnet mit ebenem Boden, der Anschluss an das Gelände ist nicht geplant.` : ''}
          </p>
        )}
      </figcaption>
    </figure>
  );
}
