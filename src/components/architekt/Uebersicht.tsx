import type { Flaeche } from '@/lib/architekt/geometrie';
import { rahmen } from '@/lib/architekt/geometrie';

/**
 * Übersicht 1:10'000 vor der Situation (Plansprache Regel 51): die Landeskarte des Bundes in Grau,
 * darauf der Perimeter rot. Die Kacheln kommen aus dem WMTS des Bundes im Landesnetz (EPSG:2056),
 * Stufe 22 = 2.5 m je Bildpunkt (Massstabszahl 8'928.57 bei 0.28 mm, WMTSCapabilities nachgesehen
 * am 19. Dezember 2026), Ursprung oben links 2'420'000 / 1'350'000, Kachel 256 Bildpunkte.
 * Gedruckt genau 1:10'000: der Ausschnitt in Metern ist die Breite in Zehntelmillimetern.
 */
export const UEBERSICHT = { stufe: 22, aufloesung: 2.5, kachel: 256, ursprung: [2420000, 1350000] as const, massstab: 10000 };

export function kachelUrl(spalte: number, zeile: number): string {
  return `https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.pixelkarte-grau/default/current/2056/${UEBERSICHT.stufe}/${spalte}/${zeile}.jpeg`;
}

/** Die Kacheln, die den Ausschnitt [x0, y0, x1, y1] (LV95) decken, mit ihrer Lage in Metern. */
export function kacheln([x0, y0, x1, y1]: [number, number, number, number]): { url: string; e: number; n: number; m: number }[] {
  const m = UEBERSICHT.kachel * UEBERSICHT.aufloesung, [oe, on] = UEBERSICHT.ursprung;
  const out: { url: string; e: number; n: number; m: number }[] = [];
  for (let c = Math.floor((x0 - oe) / m); c <= Math.floor((x1 - oe) / m); c++)
    for (let r = Math.floor((on - y1) / m); r <= Math.floor((on - y0) / m); r++)
      out.push({ url: kachelUrl(c, r), e: oe + c * m, n: on - r * m, m });
  return out;
}

export function Uebersicht({ perimeter, titel, breite = 1600, hoehe = 1100 }: {
  /** Grundstück (mit dazugenommenen Nachbarn), LV95. */
  perimeter: Flaeche[];
  titel: string;
  /** Ausschnitt in Metern; gedruckt 1:10'000 also breite/10 mm. */
  breite?: number;
  hoehe?: number;
}) {
  const [a, b, c, d] = rahmen(perimeter.flat());
  const e0 = (a + c) / 2, n0 = (b + d) / 2;
  const x0 = e0 - breite / 2, y1 = n0 + hoehe / 2;
  const P = (p: number[]) => `${Math.round((p[0] - x0) * 10) / 10},${Math.round((y1 - p[1]) * 10) / 10}`;
  const pfad = perimeter.flatMap(f => f.flatMap(v => v.map(r => `M${r.map(P).join('L')}Z`))).join('');
  const mm = (m: number) => `${(m * 1000) / UEBERSICHT.massstab}mm`;
  const bar = [0, 100, 250, 500];
  return (
    <figure className="space-y-1">
      <svg role="img" aria-label={titel} viewBox={`0 0 ${breite} ${hoehe}`} data-massstab={UEBERSICHT.massstab}
           className="aui-massstaeblich block w-full rounded-[3px] border bg-muted" style={{ aspectRatio: `${breite} / ${hoehe}`, '--druck-b': mm(breite), '--druck-h': mm(hoehe) } as React.CSSProperties}>
        <g data-teil="landeskarte">
          {kacheln([x0, n0 - hoehe / 2, x0 + breite, y1]).map(k => (
            <image key={k.url} href={k.url} x={k.e - x0} y={y1 - k.n} width={k.m} height={k.m} preserveAspectRatio="none" crossOrigin="anonymous" />
          ))}
        </g>
        <path data-teil="perimeter" d={pfad} fill="rgb(220 38 38 / 0.18)" stroke="rgb(220 38 38)" strokeWidth={6} />
        <circle cx={e0 - x0} cy={y1 - n0} r={70} fill="none" stroke="rgb(220 38 38)" strokeWidth={5} />
        <g data-teil="massstab" transform={`translate(30 ${hoehe - 40})`}>
          <rect x={-10} y={-40} width={540} height={70} fill="white" opacity={0.85} />
          {bar.slice(1).map((z, i) => <rect key={z} x={bar[i]} y={0} width={z - bar[i]} height={10} fill={i % 2 ? 'white' : 'black'} stroke="black" strokeWidth={2} />)}
          {bar.map(t => <text key={t} x={t} y={-8} fontSize={24} textAnchor="middle" fill="black">{t}</text>)}
          <text x={bar[bar.length - 1] + 12} y={10} fontSize={24} fill="black">m</text>
        </g>
        <g data-teil="nord" transform={`translate(${breite - 50} 60)`}>
          <circle r={34} fill="white" opacity={0.85} />
          <path d="M0,-26L11,14L0,6L-11,14Z" fill="black" />
          <text y={30} fontSize={20} textAnchor="middle" fill="black" fontWeight={600}>N</text>
        </g>
      </svg>
      <figcaption className="text-xs text-muted-foreground">Übersicht 1:10'000 (gedruckt), Perimeter rot. Landeskarte © swisstopo.</figcaption>
    </figure>
  );
}
