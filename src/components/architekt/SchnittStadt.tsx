import { createContext, useContext, useMemo, type ReactNode } from 'react';
import type { Achse, GeschossImSchnitt, HausInAnsicht, HuellenDach } from '@/components/architekt/schnitt-daten';
import type { Baurecht, Grenzstueck } from '@/lib/architekt/typen';
import type { ZeilenProjekt } from '@/lib/architekt/projekt/zeile';
import { zeilenSchnittA } from '@/lib/architekt/projekt/zeile-bild';

const Plan = createContext<ZeilenProjekt | null>(null);
/**
 * Der Rahmen um den Schnitt A–A in den Quartiererhaltungszonen: mit dem gezeichneten Haus schneidet er dessen Grundriss, ohne steht nur
 * die Hülle da, und es steht dabei. Bis zum 26. Dezember 2026 hatte jedes Vollgeschoss erfundene Fenster ab 0.90 m Brüstung.
 */
export function StadtSchnittRahmen({ plan, stadt, folgt = false, children }: { plan: ZeilenProjekt | null; /** Liegt das Haus in einer Quartiererhaltungszone? */ stadt: boolean; /** Der Grundriss wird noch gesucht. */ folgt?: boolean; children: ReactNode }) {
  return (
    <Plan.Provider value={plan}>
      {children}
      {stadt && <p className="mt-1 text-xs text-muted-foreground" data-teil="schnitt-woher">{plan ? 'Geschnitten ist das gezeichnete Haus: Wände, Fenster, Türen und Aussenräume aus seinem Grundriss, dieselben wie in den Ansichten.' : folgt ? 'Gezeichnet ist nur die Hülle; Fenster und Räume kommen mit dem Grundriss.' : 'Zu dieser Variante gibt es keinen Grundriss: der Schnitt zeigt nur die Hülle, die das Recht zulässt, ohne Fenster und Räume.'}</p>}
    </Plan.Provider>
  );
}

/**
 * Das geschnittene Haus in den Quartiererhaltungszonen der Stadt Zürich: das gezeichnete Haus (zeile.ts), wo es eines gibt, geschnitten
 * wie in B–B; sonst die Hülle, die das Recht zulässt (huelle-q.ts). Eine Liste der Bauteile (bauteile.ts) haben diese Häuser nicht.
 */
export function SchnittStadt({ teile, huellen, ansicht, achse, wand, decke, x, y, k, schrift, breite, name, text }: {
  teile: GeschossImSchnitt[]; huellen: HuellenDach[]; ansicht: HausInAnsicht[];
  achse: Achse; grenze: Grenzstueck[]; recht: Pick<Baurecht, 'bauweise'>; wand: number; decke: number;
  x: (t: number) => number; y: (z: number) => number; k: number; schrift: number;
  breite: (t: string) => number; name: (g: GeschossImSchnitt) => string; text: (key: string, tx: number, ty: number, t: string) => ReactNode;
}) {
  const plan = useContext(Plan), s = useMemo(() => (plan ? zeilenSchnittA(plan, achse) : null), [plan, achse]);
  const P = (t: number, z: number) => `${Math.round(x(t) * 100) / 100},${Math.round(y(z) * 100) / 100}`;
  if (plan && s) {
    const zug = (r: [number, number][]) => r.map(q => P(q[0], -q[1])).join('L');
    // Der Name jedes Geschosses steht in seinem breitesten Raum auf der Linie.
    const platz = teile.flatMap((g, i) => { const r = s.raeume.filter(q => -q.y > g.z0 && -q.y < g.z1 && q.boden == null).sort((a, b) => b.breite - a.breite)[0]; return r && r.breite * k >= breite(name(g)) + 4 && (g.z1 - g.z0 - decke) * k >= schrift + 3 ? [{ i, g, t: r.x }] : []; });
    return (
      <>
        {s.haus.map((r, i) => <path key={`h${i}`} data-teil="papier" d={`M${zug(r)}Z`} className="fill-card" />)}
        <g data-teil="geschnitten" className="fill-foreground">
          {s.offen.schraeg.map((r, i) => <path key={`q${i}`} d={`M${zug(r)}Z`} className="fill-foreground/30" />)}
          {s.offen.schwarz.map((r, i) => <path key={`s${i}`} d={`M${zug(r)}Z`} />)}
          <g data-teil="schraegdach">{s.offen.dach.map((r, i) => <path key={i} d={`M${zug(r)}Z`} />)}</g>
        </g>
        <g data-teil="fenster" fill="none" className="stroke-foreground" strokeWidth={0.9}>{s.offen.glas.map((r, i) => <path key={i} d={`M${zug(r)}`} />)}</g>
        <g data-teil="fein" fill="none" className="stroke-foreground/70" strokeWidth={0.75}>{s.offen.fein.map((r, i) => <path key={i} d={`M${zug(r)}`} />)}</g>
        {platz.map(({ g, i, t }) => text(`t${i}`, x(t), y((g.z0 + g.z1 - decke) / 2), name(g)))}
      </>
    );
  }
  return (
    <>
      {/* Häuser hinter der Schnittebene: in Ansicht, dünn, ohne Füllung. */}
      {ansicht.map(h => (
        <g key={`an${h.index}`} data-teil="ansicht" fill="none" className="stroke-foreground/55" strokeWidth={0.75}>
          {h.geschosse.map((g, i) => <rect key={i} x={x(g.von)} y={y(g.z1)} width={(g.bis - g.von) * k} height={(g.z1 - g.z0) * k} />)}
        </g>
      ))}
      {/* Die Räume weiss, dann was geschnitten ist schwarz: Decke unter jedem Boden, Decke über jedem Geschoss, Aussenwände. */}
      {huellen.map((d, i) => <path key={`dr${i}`} d={`M${d.aussen.map(p => P(p[0], p[1])).join('L')}L${P(d.bis, d.fuss)}L${P(d.von, d.fuss)}Z`} className="fill-card" />)}
      {teile.map((g, i) => !g.unterDach && <rect key={`r${i}`} data-teil={g.art} x={x(g.von)} y={y(g.z1)} width={(g.bis - g.von) * k} height={(g.z1 - g.z0) * k} className="fill-card" />)}
      <g data-teil="geschnitten" className="fill-foreground">
        {teile.flatMap((g, i) => {
          if (g.unterDach) {
            // Der Boden des zweiten Dachgeschosses, so weit der Raum unter der Schräge reicht; der des ersten ist die Decke darunter.
            const d = huellen.find(q => g.von >= q.von - 1e-6 && g.bis <= q.bis + 1e-6);
            // Über dem obersten Dachgeschoss ebenso eine Decke, wo bis zum Dach noch ein Estrich bleibt.
            return [g.z0, g.z1].flatMap((z, j) => {
              const im = d?.innen.filter(p => p[1] >= z - decke) ?? [];
              return d && im.length && z > d.fuss + 0.1 && (j === 0 || z < Math.max(...im.map(p => p[1])) - 0.1) ? [<rect key={`b${i}${j}`} data-teil="dachboden" x={x(im[0][0])} y={y(z)} width={(im[im.length - 1][0] - im[0][0]) * k} height={decke * k} />] : [];
            });
          }
          const w = Math.min(wand, (g.bis - g.von) / 2);
          return [
            <rect key={`b${i}`} x={x(g.von)} y={y(g.z0)} width={(g.bis - g.von) * k} height={decke * k} />,
            <rect key={`d${i}`} x={x(g.von)} y={y(g.z1)} width={(g.bis - g.von) * k} height={decke * k} />,
            <rect key={`l${i}`} x={x(g.von)} y={y(g.z1)} width={w * k} height={(g.z1 - g.z0) * k} />,
            <rect key={`w${i}`} x={x(g.bis - w)} y={y(g.z1)} width={w * k} height={(g.z1 - g.z0) * k} />,
          ];
        })}
        {/* Das Schrägdach: aussen das Profil, das § 281 PBG zulässt, innen um die Stärke des Dachs tiefer; dazu die Kniestöcke. */}
        {huellen.map((d, i) => (
          <g key={`da${i}`} data-teil="schraegdach">
            <path d={`M${d.aussen.map(p => P(p[0], p[1])).join('L')}L${[...d.innen].reverse().map(p => P(p[0], Math.max(d.fuss, p[1]))).join('L')}Z`} />
            {/* Zwischen zwei verschieden hohen Dächern die Wand: ohne sie klaffte der Schnitt (Q23). */}
            {d.waende.map(w => <rect key={`dw${w.t}`} data-teil="dachwand" x={x(w.hoch > 0 ? w.t : w.t - 0.3)} y={y(w.oben)} width={0.3 * k} height={(w.oben - w.unten + 0.5) * k} />)}
            {[[d.von, d.von + wand], [d.bis - wand, d.bis]].map(([a, z]) => {
              const o = Math.max(d.fuss, Math.min(...d.aussen.filter(p => p[0] >= a - 1e-6 && p[0] <= z + 1e-6).map(p => p[1])));
              return <rect key={a} x={x(a)} y={y(o)} width={(z - a) * k} height={(o - d.fuss) * k} />;
            })}
          </g>
        ))}
      </g>
      {teile.map((g, i) => (g.z1 - g.z0 - decke) * k >= schrift + 3 && (g.bis - g.von - (g.unterDach ? 0 : 2 * wand)) * k >= breite(name(g)) + (g.unterDach ? 0 : 6) && (
        text(`t${i}`, x((g.von + g.bis) / 2), y((g.z0 + g.z1 - decke) / 2), name(g))
      ))}
    </>
  );
}
