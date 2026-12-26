import { AnbauGrundriss, GESCHOSS_NAMEN } from '@/components/architekt/AnbauGrundriss';
import { AnbauSchnitt } from '@/components/architekt/AnbauSchnitt';
import { Lageplan } from '@/components/architekt/Lageplan';
import { de } from '@/components/architekt/zeichnung';
import { Abschnitt } from '@/components/rahmen';
import { gartenstufen, type Rechteck } from '@/lib/architekt/anbau-raeume';
import { abstaende, gelaendeUeber, haustuer, schnittLinie, zugang } from '@/lib/architekt/anbau-lage';
import type { BestandAnbau } from '@/lib/architekt/bestand-anbau';
import { bestandUmriss } from '@/lib/architekt/bestand-anbau';
import type { GelaendeRaster } from '@/lib/architekt/gelaende-raster';
import { flaecheMass, type Punkt } from '@/lib/architekt/geometrie';
import type { Baufeld, Baurecht, Lage } from '@/lib/architekt/typen';

const ETIKETT = 'text-[11px] uppercase tracking-wide text-muted-foreground';
const TAFEL = 'rounded-[3px] border bg-card';

/**
 * Das vorgeschlagene Projekt beim bezeichneten Gebäude: Bestand, Treppenhaus und Anbau im Lageplan mit Grenzabständen und
 * Zugang, im Schnitt A–A und als Wohnungsgrundrisse. Bis zum 24. Dezember zeigten Lageplan und Schnitt den Neubau, den
 * die Kernzone nicht zulässt; seit dem 25. Dezember steht er nirgends mehr (`neubauGesperrt`).
 */
export function AnbauProjekt({ lage, recht, anbau: b, feld, gelaende, unter }: { lage: Lage; recht: Baurecht; anbau: BestandAnbau; feld: Baufeld; gelaende: GelaendeRaster | null; unter: string }) {
  const p = b.anbau.plan;
  const ring = bestandUmriss(lage.parzelle.umriss, lage.boden.filter(x => x.art === 'gebaeude').map(x => x.umriss)).sort((x, y) => flaecheMass([y]) - flaecheMass([x]))[0]?.[0];
  if (!p || !ring) return null;
  const linie = schnittLinie(b, feld.grundstueck, ring), masse = abstaende(b, feld), weg = zugang(b, feld, ring), tuer = haustuer(b);
  const boden = gelaendeUeber(gelaende, b.null0);
  const tief = (r: Rechteck) => p.boeden[0] - Math.min(...[[r.x0, r.y0], [r.x1, r.y0], [r.x1, r.y1], [r.x0, r.y1]].map(([x, y]) => boden(p.welt(x, y))));
  const garten = masse.find(m => m.seite === 'garten') ?? null;
  const name = GESCHOSS_NAMEN(p.vollgeschosse);
  const rechteck = (r: Rechteck): Punkt[] => [p.welt(r.x0, r.y0), p.welt(r.x1, r.y0), p.welt(r.x1, r.y1), p.welt(r.x0, r.y1)];
  return (
    <Abschnitt titel="Vorschlag: Bestand mit Anbau" unter={unter}>
      {/* Eine Zeile Zahlen, je mit Herkunft in der Tabelle darunter (DESIGN.md: jede Zahl einmal). */}
      <p className="text-sm" data-teil="anbau-satz">
        {`${de(b.hnf, 0)} m² Hauptnutzfläche in ${b.wohnungen} Wohnungen: ${de(b.anbau.hnf, 0)} m² im Anbau aus dem Grundriss, rund ${de(b.bestand.hnf, 0)} m² im Bestand (Schema, Aufnahme vor Ort nötig).`}
        {b.dachBestand > 0 && ` Ein Ausbau des Dachraums im Bestand brächte rund ${de(b.dachBestand, 0)} m² mehr.`}
      </p>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="min-w-0 space-y-2">
          <p className={ETIKETT}>Lageplan</p>
          <div className={`${TAFEL} p-3 sm:p-4`}>
            <Lageplan lage={lage} feld={feld} koerper={[]} bestandBezeichnet titel={`Lageplan der Parzelle ${lage.parzelle.nummer} mit dem Bestand, dem Treppenhaus und dem Anbau`}
              schnitt={linie ? { a: linie.bei(linie.grenze[0] - 4), b: linie.bei(linie.grenze[1] + 4), blick: ((): Punkt => { const o = p.welt(0, 0), q = p.welt(1, 0); return [q[0] - o[0], q[1] - o[1]]; })() } : null}
              auflageLegende={[
                { was: 'Bestand, bleibt', bild: <rect x={1} y={1} width={16} height={10} className="fill-foreground/35 stroke-foreground" strokeWidth={1.5} /> },
                { was: 'Anbau mit First, Treppenhaus', bild: <><rect x={1} y={1} width={16} height={10} className="fill-foreground/75 stroke-foreground" strokeWidth={1} /><path d="M1,6H17" className="stroke-background" strokeWidth={0.8} /></> },
                { was: 'Terrasse, darüber Balkon', bild: <rect x={1} y={1} width={16} height={10} fill="rgb(238 196 72 / 0.42)" className="stroke-foreground" strokeWidth={0.8} /> },
                { was: 'Hauseingang, Weg von der Strasse', bild: <><path d="M2,6H16" className="stroke-foreground" strokeWidth={1.5} strokeDasharray="1 3" strokeLinecap="round" /><path d="M4,2L8,10H0Z" className="fill-foreground" /></> },
                { was: 'Grenzabstand, gemessen (verlangt)', bild: <path d="M1,6H17M1,3V9M17,3V9" fill="none" className="stroke-destructive" strokeWidth={1.2} /> },
              ]}
              auflage={({ P, px }) => {
                const z = (n: number) => Math.round(n * 100) / 100, d = (ps: Punkt[], zu = true) => `M${ps.map(q => P(q).map(z).join(',')).join('L')}${zu ? 'Z' : ''}`;
                const linieArt = { vectorEffect: 'non-scaling-stroke' as const }, saum = { paintOrder: 'stroke' as const, strokeWidth: px(3), strokeLinejoin: 'round' as const };
                const schrift = (q: Punkt, text: string, grad = 0, hell = false) => { const a = P(q); return <text x={z(a[0])} y={z(a[1])} transform={grad ? `rotate(${z(grad)} ${z(a[0])} ${z(a[1])})` : undefined} fontSize={px(11)} textAnchor="middle" dominantBaseline="central" className={hell ? 'fill-background font-medium' : 'fill-foreground stroke-card font-medium'} {...(hell ? {} : saum)}>{text}</text>; };
                const [fl, ...th] = b.anbau.teile, bm: Punkt = [ring.reduce((s, q) => s + q[0], 0) / ring.length, ring.reduce((s, q) => s + q[1], 0) / ring.length];
                let grad = -fl.richtung; while (grad > 90) grad -= 180; while (grad <= -90) grad += 180;
                const e = tuer && [tuer.p, tuer.n] as const;
                return (
                  <g data-teil="projekt">
                    {weg && <path data-teil="zugangsweg" d={d(weg, false)} fill="none" className="stroke-foreground" strokeWidth={2} strokeDasharray="1 4" strokeLinecap="round" {...linieArt} />}
                    {p.plaetze.filter(x => x.geschoss === 0).map(x => { const s = gartenstufen(x, tief(x.r), p.L); return <g key={x.wohnung} data-teil="terrasse"><path d={d(rechteck(x.r))} fill="rgb(238 196 72 / 0.42)" className="stroke-foreground" strokeWidth={0.8} {...linieArt} />{s?.tritte.map((r, i) => <path key={i} d={d(rechteck(r))} fill="none" className="stroke-foreground" strokeWidth={0.5} {...linieArt} />)}</g>; })}
                    <path data-teil="bestand-bleibt" d={d(ring)} className="fill-card" /><path d={d(ring)} className="fill-foreground/35 stroke-foreground" strokeWidth={1.5} {...linieArt} />
                    {th.map((t, i) => <g key={i}><path d={d(t.ring)} className="fill-card" /><path data-teil="treppenhaus" d={d(t.ring)} className="fill-foreground/60 stroke-foreground" strokeWidth={0.8} {...linieArt} /></g>)}
                    <path d={d(fl.ring)} className="fill-card" /><path data-teil="anbau" d={d(fl.ring)} className="fill-foreground/75 stroke-foreground" strokeWidth={1.2} {...linieArt} />
                    <path d={d([p.welt(0, p.T / 2), p.welt(p.L, p.T / 2)], false)} className="stroke-background" strokeWidth={0.8} fill="none" {...linieArt} />
                    {schrift(p.welt(p.L * 0.27, p.T * 0.27), 'Anbau', grad, true)}
                    {/* Die Masse nur, wo sie neben der Schnittlinie Platz haben: sonst stehen sie im Schnitt und im Grundriss. */}
                    {(p.L * 0.6) / px(1) > 88 && schrift(p.welt(p.L * 0.31, p.T * 0.75), `${p.L.toFixed(1)} × ${p.T.toFixed(1)} m`, grad, true)}
                    {schrift(bm, 'Bestand')}
                    {masse.map(m => {
                      const v: Punkt = [m.bis[0] - m.von[0], m.bis[1] - m.von[1]], q: Punkt = [-v[1] / m.mass, v[0] / m.mass], h = px(4);
                      return (
                        <g key={m.seite} data-teil="grenzabstand" data-seite={m.seite}>
                          <path d={d([m.von, m.bis], false)} className="stroke-destructive" strokeWidth={1.4} fill="none" {...linieArt} />
                          {[m.von, m.bis].map((x, i) => <path key={i} d={d([[x[0] - q[0] * h, x[1] - q[1] * h], [x[0] + q[0] * h, x[1] + q[1] * h]], false)} className="stroke-destructive" strokeWidth={1.4} fill="none" {...linieArt} />)}
                          {schrift([m.bis[0] + (v[0] / m.mass) * px(24), m.bis[1] + (v[1] / m.mass) * px(12)], `${(Math.floor(m.mass * 100 + 1e-6) / 100).toFixed(2)} (${m.soll.toFixed(1)})`)}
                        </g>);
                    })}
                    {e && (() => { const s = px(5), a = e[0], n = e[1], q: Punkt = [-n[1], n[0]], o: Punkt = [a[0] + n[0] * s * 2, a[1] + n[1] * s * 2]; return <path data-teil="haustuer" d={d([a, [o[0] + q[0] * s, o[1] + q[1] * s], [o[0] - q[0] * s, o[1] - q[1] * s]])} className="fill-foreground stroke-card" strokeWidth={0.8} {...linieArt} />; })()}
                  </g>);
              }} />
          </div>
          <p className="text-xs text-muted-foreground">
            {`Grenzabstände auf der Vermessung gemessen: ${masse.map(m => `${(Math.floor(m.mass * 100 + 1e-6) / 100).toFixed(2)} m, verlangt ${m.soll.toFixed(1)} m${m.gross ? ' (grosser Grundabstand)' : ''}`).join('; ')}. ${recht.grundabstand.herkunft.quelle}. `}
            {weg ? `Fussweg von der Strasse zur Haustür ${de(weg.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - weg[i][0], q[1] - weg[i][1]), 0), 0)} m (berechnet). Parkplätze und Zufahrt sind nicht gelöst.` : 'Ein Weg von der Strasse zur Haustür liess sich nicht legen.'}
          </p>
        </div>
        <div className="min-w-0 space-y-2">
          <p className={ETIKETT}>Schnitt A–A</p>
          {linie && <div className={`${TAFEL} p-3 sm:p-4`}><AnbauSchnitt b={b} linie={linie} boden={boden} hoehe={recht.hoehe?.wert ?? 7.5} abstand={garten?.soll ?? null} /></div>}
          <p className="text-xs text-muted-foreground">
            {`${b.null0 != null ? `±0.00 = ${b.null0.toFixed(2)} m ü. M. (Boden des Bestands). ` : ''}Schwarz geschnitten. Der Bestand ist ein Schema: Umriss aus der Vermessung, Geschosse aus dem Register, Dach ${b.bestand.gemessen ? 'gemessen (swissBUILDINGS3D)' : 'angenommen'}. ${gelaende ? 'Gelände aus swissALTI3D' : 'Ohne Höhenmessung ist das Gelände eben gezeichnet'}; Masse auf der Schnittlinie, die kürzesten Grenzabstände stehen im Lageplan.`}
          </p>
          <div className={`${TAFEL} overflow-hidden`}>
            <table className="w-full whitespace-nowrap text-sm" data-teil="wohnungsspiegel">
              <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="px-2 py-2 font-normal">Wohnung</th><th className="px-2 py-2 font-normal">Geschoss</th><th className="px-2 py-2 text-right font-normal">HNF m²</th><th className="px-2 py-2 text-right font-normal">Aussen</th></tr></thead>
              <tbody className="divide-y tabular-nums">
                {p.wohnungen.map(w => { const a = p.plaetze.find(x => x.wohnung === w.nr); return <tr key={w.nr}><td className="px-2 py-2">{w.name}<span className="text-muted-foreground"> · {w.zimmer.toLocaleString('de-CH')} Zi</span></td><td className="px-2 py-2">{w.geschosse.map(g => (g === 0 ? 'EG' : g >= p.vollgeschosse ? 'DG' : `${g}. OG`)).join(', ')}</td><td className="px-2 py-2 text-right">{de(w.m2)}</td><td className="px-2 py-2 text-right">{a ? de(a.m2) : 'keiner'}</td></tr>; })}
                <tr><td className="px-2 py-2">Bestand<span className="text-muted-foreground"> · {b.bestand.wohnungen} Whg</span></td><td className="px-2 py-2">alle {b.bestand.geschosse}</td><td className="px-2 py-2 text-right">rund {de(b.bestand.hnf, 0)}</td><td className="px-2 py-2 text-right text-muted-foreground">offen</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {p.boeden.map((_, g) => <AnbauGrundriss key={name(g)} b={b} geschoss={g} tief={tief} />)}
      </div>
      <p className="text-xs text-muted-foreground">{`Grundrisse im Massstab des Balkens, Fläche je Raum ohne Wände${p.dach ? '; im Dachgeschoss ab 1.50 m Höhe, zwischen den gestrichelten Linien 2.30 m und mehr' : ''}. Der Bestand ist nicht aufgenommen: seine Grundrisse zeichnet erst die Aufnahme vor Ort.`}</p>
    </Abschnitt>
  );
}
