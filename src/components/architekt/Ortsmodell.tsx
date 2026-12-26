import type { ReactNode } from 'react';
import { de, kote, r2, SAUM, useBreite } from '@/components/architekt/zeichnung';
import { ansichtsBlicke, freierBlick, ortsmodell, type Koerper3d, type OrtsFlaeche } from '@/lib/architekt/ortsmodell';
import type { Punkt } from '@/lib/architekt/geometrie';
import type { GelaendeRaster } from '@/lib/architekt/gelaende-raster';

const ETIKETT = 'text-[11px] uppercase tracking-wide text-muted-foreground';
const TAFEL = 'rounded-[3px] border bg-card';

// Bestand und Anbau in den Farben eines Arbeitsmodells (Mauer hell, Ziegel), Nachbarn grau wie ein Einsatzmodell.
function farbe(f: OrtsFlaeche): string {
  const n = f.koerper === 'nachbar';
  // Das Treppenhaus in der Fuge ist ein verglaster Zwischenbau: kühler Ton, damit Alt und Neu getrennt lesbar bleiben.
  if (f.koerper === 'treppenhaus' && (f.art === 'wand' || f.art === 'wandSchatten' || f.art === 'dach' || f.art === 'dachSchatten')) return f.art === 'wandSchatten' || f.art === 'dachSchatten' ? 'hsl(200 12% 58%)' : f.art === 'dach' ? 'hsl(200 8% 62%)' : 'hsl(200 15% 76%)';
  switch (f.art) {
    // Fenster: dunkle Leibung, darin das Glas etwas heller (Leibung bleibt oben und links stehen).
    case 'fenster': return 'hsl(25 15% 22%)';
    case 'glas': return 'hsl(205 20% 38%)';
    case 'laden': return 'hsl(150 18% 36%)';
    case 'tuer': return 'hsl(25 30% 28%)';
    case 'vordach': return 'hsl(0 0% 30%)';
    case 'rinne': return 'hsl(20 12% 34%)';
    case 'ortgang': return n ? 'hsl(0 0% 45%)' : 'hsl(15 32% 30%)';
    case 'platte': return 'hsl(40 8% 74%)';
    case 'gelaender': return 'hsl(0 0% 50% / 0.35)';
    case 'hoehenlinie': return 'none';
    case 'sockel': return n ? 'hsl(0 0% 70%)' : 'hsl(30 8% 62%)';
    case 'lukarne': return 'hsl(38 30% 88%)';
    case 'lukarnenDach': return 'hsl(15 45% 44%)';
    case 'kamin': return 'hsl(30 10% 55%)';
    case 'grund': return 'hsl(100 18% 82%)';
    // Gelände wie Karton eines Modells: Oberseite hell, die Kanten der Stufen nach dem Licht.
    case 'gelaende': return 'hsl(40 14% 91%)';
    case 'gelaendeKante': return 'hsl(36 14% 80%)';
    case 'gelaendeKanteSchatten': return 'hsl(34 10% 66%)';
    case 'fussabdruck': return 'hsl(0 0% 78%)';
    case 'wand': return n ? 'hsl(0 0% 88%)' : f.koerper === 'anbau' ? 'hsl(40 30% 96%)' : 'hsl(38 30% 86%)';
    case 'wandSchatten': return n ? 'hsl(0 0% 72%)' : f.koerper === 'anbau' ? 'hsl(40 15% 80%)' : 'hsl(38 18% 70%)';
    case 'dach': return n ? 'hsl(0 0% 64%)' : 'hsl(15 45% 50%)';
    case 'dachSchatten': return n ? 'hsl(0 0% 50%)' : 'hsl(15 40% 36%)';
  }
}

/** Koten einer Ansicht: Böden, Traufe und First des Bestands und des Anbaus, über ±0.00. */
function kotenVon(haus: Koerper3d[]): { bestand: number[]; anbau: number[] } {
  const b = haus.find(k => k.art === 'bestand'), a = haus.find(k => k.art === 'anbau');
  return { bestand: b ? [0, b.traufe, ...(b.first != null ? [b.first] : [])] : [], anbau: a ? [...(a.plan ? a.plan.boeden : [0]), a.traufe, ...(a.first != null ? [a.first] : [])] : [] };
}

function Bild({ titel, koerper, fussabdruecke, parzelle, blick, gelaende }: { titel: string; koerper: Koerper3d[]; fussabdruecke: Punkt[][]; parzelle: Punkt[]; blick: { azimut: number; hoehe: number }; gelaende?: GelaendeRaster | null }) {
  const [ref, breite] = useBreite();
  const { flaechen, rahmen, gelaendeLinie, gelaendeHinten } = ortsmodell(koerper, blick, { parzelle, fussabdruecke, ursprung: koerper[0]?.mitte, gelaende });
  const ansicht = blick.hoehe < 1, rand = 1.5;
  const [x0, y0, x1, y1] = rahmen;
  // Ansichten tragen Koten links und rechts und einen Massstab: die Ränder sind auf dem Schirm fest, der Massstab `k` nicht.
  const RAND = ansicht ? { l: 48, r: 48, u: 22 } : { l: 0, r: 0, u: 0 };
  const k = Math.max(1, (breite - 2 - RAND.l - RAND.r) / (x1 - x0 + 2 * rand)), px = (n: number) => n / k;
  const vx = x0 - rand - px(RAND.l), vy = y0 - rand - px(ansicht ? 14 : 0), vb = x1 - x0 + 2 * rand + px(RAND.l + RAND.r), vh = y1 + rand - vy + px(RAND.u);
  const zug = (ps?: Punkt[]) => ps?.map(p => `${p[0].toFixed(3)},${p[1].toFixed(3)}`).join('L');
  const linie = zug(gelaendeLinie), hinten = zug(gelaendeHinten);
  const erde = (ps: Punkt[], l: string) => `M${l}L${ps[ps.length - 1][0].toFixed(3)},${(y1 + rand).toFixed(3)}L${ps[0][0].toFixed(3)},${(y1 + rand).toFixed(3)}Z`;
  // Auf der Seite, wo ein Haus steht, stehen seine Koten; decken sich beide, die des vorderen rechts.
  const a = (blick.azimut * Math.PI) / 180, quer = (q: Koerper3d) => -Math.sin(a) * (q.mitte[0] - koerper[0].mitte[0]) + Math.cos(a) * (q.mitte[1] - koerper[0].mitte[1]);
  const best = koerper.find(q => q.art === 'bestand'), neu = koerper.find(q => q.art === 'anbau');
  const bLinks = !best || !neu || quer(best) <= quer(neu), z = kotenVon(koerper);
  const koten = (zs: number[], links: boolean, name: string) => {
    const ys = zs.map(v => ({ v, y: -v })).sort((m, n) => m.y - n.y);
    for (let i = 1; i < ys.length; i++) ys[i].y = Math.max(ys[i].y, ys[i - 1].y + px(12));
    const kx = links ? x0 - rand - px(3) : x1 + rand + px(3), an = links ? 'end' as const : 'start' as const;
    return (
      <g data-teil={`koten-${name}`}>
        {zs.length > 0 && <text x={kx} y={ys[0].y - px(13)} fontSize={px(10)} textAnchor={an} fill="hsl(var(--muted-foreground))">{name}</text>}
        {ys.map(q => <g key={q.v}><path d={`M${links ? kx + px(1) : kx - px(1)},${-q.v}h${links ? px(8) : -px(8)}`} stroke="hsl(var(--foreground))" strokeWidth={px(0.8)} /><text x={kx} y={q.y + px(4)} fontSize={px(11)} textAnchor={an} fill="hsl(var(--foreground))" style={{ fontVariantNumeric: 'tabular-nums' }}>{kote(q.v)}</text></g>)}
      </g>);
  };
  return (
    <figure className="min-w-0 space-y-1.5">
      <figcaption className={ETIKETT}>{titel}</figcaption>
      <div ref={ref}>
      <svg data-bild="ortsmodell" viewBox={`${r2(vx)} ${r2(vy)} ${r2(vb)} ${r2(vh)}`} className={`block h-auto w-full ${TAFEL}`} role="img" aria-label={titel}>
        {ansicht && hinten && (
          // Das Gelände hinter der vorderen Linie, getönt und ohne Strich: jede weitere Linie kreuzte die vordere.
          <path data-teil="gelaendehinten" d={erde(gelaendeHinten!, hinten)} fill="hsl(95 16% 78%)" stroke="none" />
        )}
        {flaechen.map((f, i) => f.art === 'hoehenlinie'
          ? <polyline key={i} data-teil="gelaende-hoehenlinie" data-hoehe={f.stufe} points={f.punkte.map(p => `${r2(p[0])},${r2(p[1])}`).join(' ')} fill="none" stroke="hsl(35 10% 62%)" strokeWidth={0.05} strokeLinejoin="round" />
          : f.kanten
          // Zum Malen geteilte Dachfläche: Strich nur an den echten Kanten, die Naht in der Farbe der Fläche.
          ? <g key={i} data-teil={`${f.koerper}-${f.art}`}><polygon points={f.punkte.map(p => p.join(',')).join(' ')} fill={farbe(f)} stroke={farbe(f)} strokeWidth={0.04} /><polyline points={f.kanten.map(p => p.join(',')).join(' ')} fill="none" stroke="hsl(0 0% 20%)" strokeWidth={0.09} strokeLinejoin="round" /></g>
          : <polygon key={i} data-teil={`${f.koerper}-${f.art}`} points={f.punkte.map(p => p.join(',')).join(' ')} fill={farbe(f)} stroke={f.koerper === 'gelaende' ? 'hsl(35 8% 55%)' : 'hsl(0 0% 20%)'} strokeWidth={f.art === 'glas' || f.art === 'rinne' || f.art === 'ortgang' || f.art === 'gelaender' || f.art === 'laden' || f.art === 'sockel' ? 0.03 : f.art === 'platte' || f.koerper === 'nachbar' || f.koerper === 'umgebung' || f.koerper === 'parzelle' || f.koerper === 'gelaende' ? 0.05 : 0.09} strokeLinejoin="round" />
        )}
        {ansicht && linie && (
          // Das Gelände an der vordersten Ecke des Hauses: eine kräftige Linie, darunter das Erdreich.
          <g data-teil="gelaendelinie">
            <path d={erde(gelaendeLinie!, linie)} fill="hsl(36 12% 86%)" stroke="none" />
            <path d={`M${linie}`} fill="none" stroke="hsl(0 0% 20%)" strokeWidth={0.15} strokeLinejoin="round" />
          </g>
        )}
        {ansicht && !linie && <line x1={x0 - rand} x2={x1 + rand} y1={0} y2={0} stroke="hsl(0 0% 20%)" strokeWidth={0.15} />}
        {ansicht && best && koten(z.bestand, bLinks, 'Bestand')}
        {ansicht && neu && koten(z.anbau, !bLinks, 'Anbau')}
        {/* Massstab: 5 m. In der Axonometrie gilt er quer zum Blick. */}
        <g data-teil="massstab" transform={`translate(${r2(vx + px(8))},${r2(vy + vh - px(8))})`}>
          {[0, 1].map(i => <rect key={i} x={i * 2.5} y={-px(4)} width={2.5} height={px(4)} fill={i ? 'hsl(var(--card))' : 'hsl(var(--foreground))'} stroke="hsl(var(--foreground))" strokeWidth={px(0.7)} />)}
          <text x={5 + px(4)} y={0} fontSize={px(10)} fill="hsl(var(--foreground))" style={{ ...SAUM, strokeWidth: px(3) }}>{`${de(5, 0)} m`}</text>
        </g>
      </svg>
      </div>
    </figure>
  );
}

/** Aus welcher Richtung man in die Fuge zur Haustür sieht: vor der Türseite, um 28° zum Anbau hin gedreht (der steht weniger weit vor als der Bestand). */
function eingangsBlick(haus: Koerper3d[]): number {
  const t = haus.find(k => k.eingang)!;
  return (((t.richtung + (t.eingang === 'l+' ? 62 : -62)) % 360) + 360) % 360;
}
const name = (a: number) => ['Osten', 'Nordosten', 'Norden', 'Nordwesten', 'Westen', 'Südwesten', 'Süden', 'Südosten'][Math.round(a / 45) % 8];
const ueberMeer = (k?: Koerper3d) => (k?.basis != null ? ` ±0.00 = ${k.basis.toFixed(2)} m ü. M.` : '');

/** Das bezeichnete Haus, wie es steht, mit dem Anbau und den Nachbarn (ortsmodell.ts). */
export function Ortsmodell({ koerper, fussabdruecke, parzelle, annahmen, nurNahe, gelaende, children }: { koerper: Koerper3d[]; fussabdruecke: Punkt[][]; parzelle: Punkt[]; annahmen: string[]; nurNahe?: boolean; /** swissALTI3D; fehlt: eben gezeichnet. */ gelaende?: GelaendeRaster | null; /** Weitere Zeichnungen vor den Annahmen (Treppenhaus). */ children?: ReactNode }) {
  // Die Ansicht zeigt nur Bestand und Anbau: Nachbarn davor verdeckten das Haus.
  const haus = koerper.filter(k => k.art !== 'nachbar');
  const frei = freierBlick(koerper);
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">{`Ansichten senkrecht auf die Fassaden, Koten über dem Boden des Bestands.${ueberMeer(haus[0])}`}</p>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {(haus[0] ? ansichtsBlicke(haus.find(k => k.art === 'bestand') ?? haus[0]) : []).map(b => (
          <Bild key={b.titel} titel={b.titel} koerper={haus} fussabdruecke={[]} parzelle={parzelle} blick={{ azimut: b.azimut, hoehe: 0 }} gelaende={gelaende} />
        ))}
      </div>
      {/* Von der Rückseite: die Fuge zwischen Alt und Neu mit der Haustür, ohne Nachbarn davor. */}
      {haus.some(k => k.eingang) && <Bild titel={`Axonometrie von ${name(eingangsBlick(haus))}, Eingang in der Fuge`} koerper={haus} fussabdruecke={[]} parzelle={parzelle} blick={{ azimut: eingangsBlick(haus), hoehe: 30 }} gelaende={gelaende} />}
      {children}
      <Bild titel={`Axonometrie von ${name(frei.azimut)}${nurNahe ? '' : ', mit Nachbarn'}`} koerper={koerper} fussabdruecke={fussabdruecke} parzelle={parzelle} blick={frei} gelaende={gelaende} />
      {annahmen.length > 0 && <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">{annahmen.map(a => <li key={a}>{a}</li>)}</ul>}
    </div>
  );
}
