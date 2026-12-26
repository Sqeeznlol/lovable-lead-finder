import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Abschnitt, Reiter } from '@/components/rahmen';
import { stadtFreigabe } from '@/lib/architekt/freigabe-stadt';
import { HUELLE_GEPRUEFT } from '@/lib/architekt/huelle-weiche';
import type { Achse } from '@/components/architekt/schnitt-daten';
import { BefundZeile } from '@/components/architekt/Bauprojekt';
import { ERSCHLIESSUNG, NEBENRAUM } from '@/components/architekt/Grundriss';
import { abstandPunktStrecke, type Punkt } from '@/lib/architekt/geometrie';
import { kettenTexte } from '@/lib/architekt/projekt/masse';
import { insLand, kanteOffen, wohnHnf, type ZeilenProjekt, type ZGeschoss } from '@/lib/architekt/projekt/zeile';
import { richtungText } from '@/lib/architekt/projekt/himmel';
import { axoTitel, nachbarDaecher, ohneStrasse, schraegblick, strassenSeite, zeilenAnsichten, zeilenBild, platzImDach, schriftUnterDach, zeilenSchnittB, type Bild, type BildFlaeche } from '@/lib/architekt/projekt/zeile-bild';
import { kernZeichnung, moebel, type ZMoebel } from '@/lib/architekt/projekt/zeile-moebel';
import { drinnen, treppe, type ZRaum } from '@/lib/architekt/projekt/zeile-plan';
import { stiegeBild } from '@/lib/architekt/projekt/zeile-stiege';
import type { GemessenesGebaeude } from '@/lib/architekt/umgebung';

/**
 * Das gerechnete Haus der Quartiererhaltungszone, gezeichnet: Grundriss je Geschoss, Schnitt B–B, Ansichten und
 * Axonometrie aus demselben Körper (projekt/zeile.ts). Der Schnitt A–A steht bei der Variante; er liest dieselbe Hülle.
 */
const ETIKETT = 'text-[11px] uppercase tracking-wide text-muted-foreground';
const TAFEL = 'rounded-[3px] border bg-card';
const LINIE = 'hsl(var(--foreground))', PAPIER = 'hsl(var(--card))';
const SAUM = { paintOrder: 'stroke' as const, stroke: PAPIER, strokeWidth: 3, strokeLinejoin: 'round' as const };
const de = (n: number, s = 0) => n.toLocaleString('de-CH', { minimumFractionDigits: s, maximumFractionDigits: s });
const r1 = (n: number) => Math.round(n * 10) / 10;
const zug = (ps: Punkt[]) => ps.map(p => `${r1(p[0])},${r1(p[1])}`).join('L');

/** Die Breite, in der gezeichnet wird: Schrift und Striche sind auf jedem Gerät gleich gross. */
function useBreite(vorgabe: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [b, setB] = useState(vorgabe);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const messen = () => { const x = Math.round(el.getBoundingClientRect().width); if (x > 0) setB(Math.max(280, x)); };
    messen();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(messen);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, b] as const;
}

const KURZ: Partial<Record<ZRaum['art'], string>> = { wohnen: 'Wohnen', dusche: 'Du/WC', treppenhaus: 'Podest', reduit: 'Red.', schacht: 'Sch.' };
/** Die längste Diagonale: so zeichnet man einen Schacht. */
const diagonale = (r: Punkt[]): [Punkt, Punkt] => { let b: [Punkt, Punkt] = [r[0], r[1]], m = 0; r.forEach((p, i) => r.slice(i + 1).forEach(q => { const l = Math.hypot(p[0] - q[0], p[1] - q[1]); if (l > m) { m = l; b = [p, q]; } })); return b; };
const fuellung = (r: ZRaum) => (r.art === 'schacht' ? 'none' : r.flaechenart === 'VF' ? ERSCHLIESSUNG : r.flaechenart === 'NNF' ? NEBENRAUM : 'none');

/** Was einen Apparat kenntlich macht: die Schale des WC, das Becken, die Wanne, der Ablauf der Dusche. Die erste Kante steht an der Wand. */
function apparatZug(m: ZMoebel): Punkt[] | null {
  const [a, b, , d] = m.umriss, P = (x: number, y: number): Punkt => [a[0] + (b[0] - a[0]) * x + (d[0] - a[0]) * y, a[1] + (b[1] - a[1]) * x + (d[1] - a[1]) * y];
  const rund = (y: number, rx: number, ry: number) => Array.from({ length: 16 }, (_, i) => P(0.5 + rx * Math.cos((i * Math.PI) / 8), y + ry * Math.sin((i * Math.PI) / 8)));
  switch (m.art) {
    case 'wc': return rund(0.62, 0.4, 0.34);
    case 'lavabo': return rund(0.52, 0.36, 0.32);
    case 'dusche': return rund(0.5, 0.08, 0.08);
    case 'wanne': return [P(0.05, 0.1), P(0.95, 0.1), P(0.95, 0.9), P(0.05, 0.9)];
    default: return null;
  }
}
export function ZeilenGrundriss({ p, g, breite = 900 }: { p: ZeilenProjekt; g: ZGeschoss; breite?: number }) {
  const [ref, b] = useBreite(breite);
  const quer = b >= 640;
  const basis = p.dach?.umriss ?? p.geschosse[0].aussen;
  const nr = p.geschosse.indexOf(g), darunter = nr > 0 ? (g.geschoss.unterDach ? basis : p.geschosse[nr - 1].aussen) : g.aussen;
  const alle = [...g.aussen, ...darunter, ...g.balkone.flatMap(x => x.umriss)], us = alle.map(q => q[0]), vs = alle.map(q => q[1]);
  const u0 = Math.min(...us), u1 = Math.max(...us), v0 = Math.min(...vs), v1 = Math.max(...vs);
  // Vermasst wird das Haus, nicht die Balkone davor.
  const haus = [...g.aussen, ...darunter], h0 = Math.min(...haus.map(q => q[0])), h1 = Math.max(...haus.map(q => q[0])), t0 = Math.min(...haus.map(q => q[1])), t1 = Math.max(...haus.map(q => q[1]));
  const rand = { l: 46, r: 16, o: 40, u: 58 };
  const k = Math.min(46, (b - rand.l - rand.r) / (quer ? u1 - u0 : v1 - v0));
  const B = Math.min(b, (quer ? u1 - u0 : v1 - v0) * k + rand.l + rand.r), H = (quer ? v1 - v0 : u1 - u0) * k + rand.o + rand.u;
  // Quer liegt die Strasse unten; hochkant (Handy) links. Beides sind Drehungen, nie Spiegelungen.
  const P = (q: Punkt): Punkt => (quer ? [rand.l + (q[0] - u0) * k, rand.o + (v1 - q[1]) * k] : [rand.l + (q[1] - v0) * k, rand.o + (q[0] - u0) * k]);
  const pfad = (r: Punkt[]) => `M${zug(r.map(P))}Z`;
  const linie = (a: Punkt, c: Punkt, w = 1, farbe = LINIE, dash?: string) => { const x = P(a), y = P(c); return <line x1={r1(x[0])} y1={r1(x[1])} x2={r1(y[0])} y2={r1(y[1])} stroke={farbe} strokeWidth={w} strokeDasharray={dash} />; };
  const fassade = (m: Punkt) => kanteOffen(g, m);
  const dinge = useMemo(() => moebel(g.raeume, g.tueren, fassade, { oben: !!g.galerie }), [g]); // eslint-disable-line react-hooks/exhaustive-deps
  const tr = treppe(g.geschoss.bis - g.geschoss.von);
  // Unter dem Dach reicht das Treppenhaus nur bis an die Schräge: Stufen, die darüber hinaus lägen, gehören nicht in dieses Geschoss.
  const imTreppenhaus = (q: Punkt, mitte: Punkt) => { const r = g.raeume.find(x => x.art === 'treppenhaus' && drinnen(x.umriss, mitte)); return !!r && (drinnen(r.umriss, q) || r.umriss.some((a, i) => abstandPunktStrecke(q, a, r.umriss[(i + 1) % r.umriss.length]) < 0.05)); };
  const schnittMarke = useMemo(() => { const [a, z] = zeilenSchnittB(p).linie, l = Math.hypot(z[0] - a[0], z[1] - a[1]) || 1, d: Punkt = [(z[0] - a[0]) / l, (z[1] - a[1]) / l]; return [[a, [a[0] + d[0] * 1.1, a[1] + d[1] * 1.1]], [z, [z[0] - d[0] * 1.1, z[1] - d[1] * 1.1]]] as [Punkt, Punkt][]; }, [p]);
  const letztes = p.geschosse.filter(x => !x.galerie).at(-1) === g;
  // Masskette der Strassenseite: die Räume, die dort liegen, und das ganze Haus.
  const kette = (() => {
    const xs = [h0];
    for (const r of g.raeume) { if (r.art === 'entree' || r.art === 'treppe') continue; const vv = r.umriss.map(q => q[1]); if (Math.min(...vv) < Math.min(...g.innen.map(q => q[1])) + 1.2 && ['wohnen', 'zimmer', 'zugang', 'laden'].includes(r.art)) { const uu = r.umriss.map(q => q[0]); xs.push(Math.min(...uu), Math.max(...uu)); } }
    xs.push(h1);
    const s = [...new Set(xs.map(x => Math.round(x * 100) / 100))].sort((a, c) => a - c);
    // Wände als Achse: zwei Punkte näher als 0.45 m werden einer.
    const o: number[] = [];
    for (const x of s) if (o.length && x - o[o.length - 1] < 0.6) o[o.length - 1] = (o[o.length - 1] + x) / 2; else o.push(x);
    o[0] = h0; o[o.length - 1] = h1;
    return o;
  })();
  const ketteBild = (punkte: number[], y: number, entlang: 'u' | 'v') => {
    const x = (t: number) => (entlang === 'u' ? (quer ? P([t, v0])[0] : P([t, v0])[1]) : quer ? P([u0, t])[1] : P([u0, t])[0]);
    const waag = (entlang === 'u') === quer;
    const a = Math.min(x(punkte[0]), x(punkte[punkte.length - 1])), e = Math.max(x(punkte[0]), x(punkte[punkte.length - 1]));
    return (
      <g stroke={LINIE} strokeWidth="0.75">
        {waag ? <line x1={a} x2={e} y1={y} y2={y} /> : <line y1={a} y2={e} x1={y} x2={y} />}
        {punkte.map(t => (waag ? <line key={t} x1={x(t) - 3} x2={x(t) + 3} y1={y + 3} y2={y - 3} /> : <line key={t} y1={x(t) - 3} y2={x(t) + 3} x1={y + 3} x2={y - 3} />))}
        {kettenTexte(punkte, k, 5.4).filter(z => z.reihe === 0).map(z => { const m = x(punkte[z.i] + (punkte[z.i + 1] - punkte[z.i]) / 2); return <text key={z.i} stroke="none" fill="hsl(var(--muted-foreground))" fontSize="10" textAnchor="middle" {...(waag ? { x: m, y: y - 4 } : { x: y - 4, y: m, transform: `rotate(-90 ${y - 4} ${m})` })}>{z.text}</text>; })}
      </g>
    );
  };
  const n0 = P([0, 0]), n1 = P([Math.sin(p.richtung), Math.cos(p.richtung)]), nord = (Math.atan2(n1[1] - n0[1], n1[0] - n0[0]) * 180) / Math.PI + 90;
  const m = k * 10 > 120 ? 5 : 10;
  // Wo die Strasse liegt: quer unten bei S, links bei L; hochkant um eine Vierteldrehung weiter.
  const s = strassenSeite(p), wo = (quer ? { S: 'unten', H: 'oben', L: 'links', R: 'rechts' } : { S: 'links', H: 'rechts', L: 'oben', R: 'unten' })[s];
  const sNamen = `${ohneStrasse(p) ? '' : 'Strasse, '}${richtungText(p, ({ S: [0, -1], H: [0, 1], L: [-1, 0], R: [1, 0] } as const)[s] as Punkt)}`;
  return (
    <div ref={ref} className="w-full">
      <svg role="img" aria-label={`Grundriss ${g.geschoss.name}`} data-bild="zeilengrundriss" viewBox={`0 0 ${r1(B)} ${r1(H)}`} className="block w-full text-foreground" style={{ maxWidth: `${r1(B)}px`, aspectRatio: `${r1(B)} / ${r1(H)}` }}>
        {/* Was darunter weiter hinausreicht: Terrasse oder die Fläche unter der Schräge, niedriger als 1.50 m. */}
        <path d={pfad(darunter)} fill="none" stroke="hsl(var(--muted-foreground))" strokeWidth="1" strokeDasharray={g.geschoss.unterDach ? '5 3' : undefined} />
        <path d={pfad(g.aussen)} fill={LINIE} data-teil="wand" />
        {g.raeume.filter(r => r.art !== 'entree' && r.art !== 'treppe').map((r, i) => <g key={i}><path d={pfad(r.umriss)} fill={PAPIER} /><path d={pfad(r.umriss)} fill={fuellung(r)} data-raum={r.art} />{r.art === 'schacht' && linie(...diagonale(r.umriss), 0.5)}</g>)}
        {g.geschoss.unterDach && <path d={pfad(g.innen)} fill="none" stroke={LINIE} strokeWidth="1" />}
        {g.balkone.map((x, i) => <g key={`b${i}`} data-teil="balkon"><path d={pfad(x.umriss)} fill="none" stroke={LINIE} strokeWidth="1" /></g>)}
        {(g.nischen ?? []).map((x, i) => <g key={`n${i}`} data-teil={x.art}><path d={pfad(x.umriss)} fill={PAPIER} />{linie(x.a, x.b, 1.25)}{linie(x.umriss[0], x.umriss[3], 0.75)}{linie(x.umriss[1], x.umriss[2], 0.75)}{x.art === 'einschnitt' && linie(x.a, x.umriss[0], 0.75)}{x.art === 'einschnitt' && linie(x.b, x.umriss[1], 0.75)}</g>)}
        {g.raeume.filter(r => r.art === 'entree').map((r, i) => <path key={i} d={pfad(r.umriss)} fill={ERSCHLIESSUNG} stroke="hsl(var(--muted-foreground))" strokeWidth="0.75" strokeDasharray="3 3" />)}
        {g.raeume.filter(r => r.art === 'treppe').map((r, i) => {
          // Lauf, Richtung und Stufen aus der gesetzten Treppe (zeile-stiege.ts), nie aus der Form des Felds.
          const z = r.stiege && stiegeBild(r.stiege, !!g.galerie);
          return (
            <g key={i} data-teil="wohnungstreppe" data-steigungen={r.stiege?.steigungen}>
              <path d={pfad(r.umriss)} fill={PAPIER} stroke={LINIE} strokeWidth="1" /><path d={pfad(r.umriss)} fill={ERSCHLIESSUNG} />
              {z && <>
                {z.stufen.map((s, j) => <g key={j} data-teil="stufe">{linie(s.a, s.b, 0.75, LINIE, s.ueber ? '3 2' : undefined)}</g>)}
                {z.auge && <path d={pfad(z.auge)} fill={PAPIER} stroke={LINIE} strokeWidth="0.75" />}
                {z.schnitt && linie(z.schnitt[0], z.schnitt[1], 1.25)}
                <path data-teil="lauflinie" d={`M${zug(z.lauflinie.map(P))}`} fill="none" stroke={LINIE} strokeWidth="0.75" /><circle cx={r1(P(z.lauflinie[0])[0])} cy={r1(P(z.lauflinie[0])[1])} r="2" fill={LINIE} />
                <path data-teil="pfeil" d={`M${zug(z.pfeil.map(P))}Z`} fill={LINIE} />
              </>}
            </g>
          );
        })}
        {dinge.map((x, i) => <path key={i} d={pfad(x.umriss)} fill={x.art === 'kueche' ? NEBENRAUM : 'none'} stroke="hsl(var(--muted-foreground))" strokeWidth="0.75" data-moebel={x.art} />)}
        {dinge.map((x, i) => { const z = apparatZug(x); return z && <path key={`z${i}`} d={pfad(z)} fill="none" stroke="hsl(var(--muted-foreground))" strokeWidth="0.5" data-teil="apparat" />; })}
        {p.kerne.filter(c => g.raeume.some(r => r.art === 'treppenhaus' && drinnen(r.umriss, c.mitte))).map((c, i) => {
          const z = kernZeichnung(c, tr.auftritt, tr.steigungen);
          return (
            <g key={i} data-teil="treppe">
              {z.stufen.filter(q => q.every(e => imTreppenhaus(e, c.mitte))).map(([a, c2], j) => <g key={j}>{linie(a, c2, 0.75)}</g>)}
              <path d={pfad(z.auge)} fill={PAPIER} stroke={LINIE} strokeWidth="0.75" />
              {!letztes && <><path d={`M${zug(z.lauflinie.map(P))}`} fill="none" stroke={LINIE} strokeWidth="0.75" /><circle cx={r1(P(z.lauflinie[0])[0])} cy={r1(P(z.lauflinie[0])[1])} r="2" fill={LINIE} /></>}
              {c.lift && <>{linie(c.lift[0], c.lift[2], 0.75)}{linie(c.lift[1], c.lift[3], 0.75)}</>}
            </g>
          );
        })}
        {/* Türen: Öffnung in der Wand, Blatt und Schwenkbogen. */}
        {g.tueren.map((t, i) => {
          const l = Math.hypot(t.b[0] - t.a[0], t.b[1] - t.a[1]) || 1, d: Punkt = [(t.b[0] - t.a[0]) / l, (t.b[1] - t.a[1]) / l], n: Punkt = [-d[1], d[0]], w = t.wand / 2 + 0.03;
          const e = (q: Punkt, x: number): Punkt => [q[0] + n[0] * x, q[1] + n[1] * x], blatt = e(t.a, t.auf * l);
          const A = P(blatt), Z = P(t.b), O = P(t.a), dreht = (A[0] - O[0]) * (Z[1] - O[1]) - (A[1] - O[1]) * (Z[0] - O[0]) > 0 ? 1 : 0;
          return <g key={i} data-teil="tuer"><path d={pfad([e(t.a, -w), e(t.b, -w), e(t.b, w), e(t.a, w)])} fill={PAPIER} />{!t.ohneBlatt && <>{linie(t.a, blatt, 1.25)}<path d={`M${zug([A])}A${r1(l * k)},${r1(l * k)} 0 0 ${dreht} ${zug([Z])}`} fill="none" stroke={LINIE} strokeWidth="0.5" /></>}</g>;
        })}
        {/* Fenster: Glaslinie in der Leibung; Dachflächenfenster gestrichelt in ihrer Lage über dem Raum. */}
        {g.fenster.map((f, i) => {
          const l = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]) || 1, n: Punkt = [-(f.b[1] - f.a[1]) / l, (f.b[0] - f.a[0]) / l], e = (q: Punkt, x: number): Punkt => [q[0] + n[0] * x, q[1] + n[1] * x];
          if (f.dach) return <path key={i} data-teil="dachfenster" d={pfad([e(f.a, -0.5), e(f.b, -0.5), e(f.b, 0.49), e(f.a, 0.49)])} fill="hsl(205 45% 60% / 0.25)" stroke={LINIE} strokeWidth="0.75" strokeDasharray="4 2" />;
          const wd = f.innen ? 0.2 : 0.4; // Glaswand hinter einer Loggia, sonst die Leibung der Aussenwand
          return <g key={i} data-teil={f.tuer ? 'haustuer' : 'fenster'}><path d={pfad([e(f.a, -0.02), e(f.b, -0.02), e(f.b, wd + 0.02), e(f.a, wd + 0.02)])} fill={PAPIER} />{linie(e(f.a, 0), e(f.b, 0), 0.75)}{linie(e(f.a, wd), e(f.b, wd), 0.75)}{!f.tuer && linie(e(f.a, wd / 2), e(f.b, wd / 2), 1.5, 'hsl(205 60% 45%)')}</g>;
        })}
        {g.raeume.map((r, i) => {
          if (r.art === 'treppe') return null;
          const uu = r.umriss.map(q => P(q)[0]), vv = r.umriss.map(q => P(q)[1]);
          // Der Stempel sitzt im grössten Kästchen des Raums, das ihn trägt; ohne Platz bleibt er weg.
          const name = r.name === 'WC' ? 'WC' : KURZ[r.art] ?? r.name, fl = r.whg != null || r.art === 'laden' ? `${de(r.m2, 1)} m²` : '', bw = Math.max(name.length, fl.length) * 5.9 + 4, bh = fl ? 24 : 13;
          const podest = r.art === 'treppenhaus' ? p.kerne.find(c => drinnen(r.umriss, c.mitte)) : null;
          const ort = podest ? P(podest.mitte) : stempelOrt(r.umriss.map(P), bw, bh, [Math.min(...uu), Math.min(...vv), Math.max(...uu), Math.max(...vv)]);
          if (!ort || r.art === 'lift') return null;
          return <g key={`t${i}`} textAnchor="middle" fill="currentColor" fontSize="10.5" style={SAUM}><text x={r1(ort[0])} y={r1(ort[1] + (fl ? -1 : 4))} fontWeight={r.flaechenart === 'HNF' ? 600 : 400}>{name}</text>{fl && <text x={r1(ort[0])} y={r1(ort[1] + 11)} className="tabular-nums">{fl}</text>}</g>;
        })}
        {/* Marke des Schnitts B–B durch den ersten Lauf. */}
        {!g.galerie && schnittMarke.map((q, i) => { const a = P(q[0]), z = P(q[1]); return <g key={`s${i}`} data-teil="schnittmarke"><path d={`M${zug([a, z])}`} stroke={LINIE} strokeWidth="1.5" strokeDasharray="8 3 2 3" /><text x={r1(a[0])} y={r1(a[1] - 4)} fontSize="11" fontWeight="600" textAnchor="middle" fill="currentColor" style={SAUM}>B</text></g>; })}
        {g.balkone.map((x, i) => { const m = P([(x.umriss[0][0] + x.umriss[2][0]) / 2, (x.umriss[0][1] + x.umriss[2][1]) / 2]); return <text key={`bt${i}`} x={r1(m[0])} y={r1(m[1] + 3.5)} fontSize="9.5" textAnchor="middle" fill="currentColor" style={SAUM}>{k > 16 ? 'Balkon' : 'Blk.'}</text>; })}
        {(g.nischen ?? []).map((x, i) => { const m = P([(x.umriss[0][0] + x.umriss[2][0]) / 2, (x.umriss[0][1] + x.umriss[2][1]) / 2]); return <text key={`nt${i}`} x={r1(m[0])} y={r1(m[1] + 3.5)} fontSize="9.5" textAnchor="middle" fill="currentColor" style={SAUM}>{k < 17 ? (x.art === 'loggia' ? 'Log.' : 'Einschn.') : x.art === 'loggia' ? 'Loggia' : 'Terrasse'}</text>; })}
        {ketteBild(kette, quer ? H - rand.u + 18 : rand.l - 10, 'u')}
        {ketteBild([h0, h1], quer ? H - rand.u + 36 : rand.l - 26, 'u')}
        {ketteBild([t0, t1], quer ? rand.l - 14 : rand.o - 12, 'v')}
        {/* Hochkant unten rechts neben dem Massstab: oben stünde er über der Masskette, die Schrift zur Strasse über der Marke B. */}
        <g transform={`translate(${r1(quer ? B - 22 : B - 30)} ${quer ? 20 : r1(H - 30)}) rotate(${r1(nord)})`} data-teil="nord"><path d="M0,-12L5,8L0,4L-5,8Z" fill="currentColor" /><text y="-14" fontSize="10" textAnchor="middle" fill="currentColor">N</text></g>
        <g transform={`translate(${rand.l} ${r1(H - 8)})`} fontSize="10" fill="currentColor"><rect width={m * k} height="3" fill="none" stroke="currentColor" strokeWidth="0.75" /><rect width={(m * k) / 2} height="3" fill="currentColor" /><text x={m * k + 5} y="4">{m} m</text></g>
        <text x={quer ? B - rand.r : rand.l} y={quer ? H - 5 : H - 20} fontSize="10.5" textAnchor={quer ? 'end' : 'start'} fill="hsl(var(--muted-foreground))">{`${wo}: ${sNamen}`}</text>
      </svg>
    </div>
  );
}
/** Mitte eines Kästchens bw × bh, das ganz im Vieleck liegt, möglichst nahe an dessen Mitte. */
function stempelOrt(r: Punkt[], bw: number, bh: number, [x0, y0, x1, y1]: [number, number, number, number]): Punkt | null {
  const drin = (x: number, y: number) => { let d = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) d = !d; return d; };
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  let best: Punkt | null = null, w = Infinity;
  for (let x = x0 + bw / 2; x <= x1 - bw / 2 + 0.1; x += 4) for (let y = y0 + bh / 2; y <= y1 - bh / 2 + 0.1; y += 4) {
    const d = Math.hypot(x - mx, y - my);
    if (d < w && [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]].every(([a, b]) => drin(x + (a * bw) / 2, y + (b * bh) / 2))) { w = d; best = [x, y]; }
  }
  return best;
}

// Farben eines Arbeitsmodells: Putz hell, Ziegel, Nachbarn grau. Gleich in heller und dunkler Ansicht, damit beide dasselbe Haus zeigen.
const hsl = (h: number, s: number, l: number) => `hsl(${h} ${s}% ${Math.round(l)}%)`;
function farbe(f: BildFlaeche): string {
  const x = f.licht;
  switch (f.art) {
    case 'wand': case 'giebel': case 'dachwand': return hsl(40, 22, 72 + 21 * x);
    case 'brandmauer': return hsl(30, 6, 62 + 16 * x);
    case 'dachrand': return hsl(25, 6, 34 + 14 * x);
    case 'dach': return hsl(14, 42, 33 + 19 * x);
    case 'dachflaeche': return hsl(14, 32, 50);
    case 'terrasse': return hsl(40, 8, 78);
    // Aufbauten in Blech, im Ton des Dachs: es bleibt ein Körper.
    case 'lukarne': return hsl(18, 12, 38 + 14 * x);
    case 'erdgeschoss': return hsl(38, 17, 64 + 20 * x);
    case 'loggia': return hsl(32, 10, 40 + 12 * x);
    case 'sockel': return hsl(35, 9, 58 + 16 * x);
    case 'traufe': return hsl(38, 14, 64 + 18 * x);
    case 'balkon': return hsl(40, 6, 66 + 18 * x);
    case 'fenster': case 'dachfenster': return hsl(207, 24, 32);
    case 'tuer': return hsl(25, 28, 28);
    case 'nachbar': return hsl(0, 0, 74 + 14 * x);
    case 'nachbarHinten': return hsl(0, 0, 90 + 4 * x);
    case 'nachbarDach': return hsl(14, 9, 74 + 9 * x);
    case 'grund': return 'hsl(0 0% 60% / 0.25)';
    default: return 'none';
  }
}
export function ZeilenBild({ bild, titel, massstab = true }: { bild: Bild; titel: string; massstab?: boolean }) {
  const [x0, y0, x1, y1] = bild.rahmen;
  const m = (ps: Punkt[]) => ps.map(p => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).join('L');
  const RAHMEN = 'hsl(25 10% 18%)';
  return (
    <figure className="min-w-0 space-y-1.5">
      <figcaption className={ETIKETT}>{titel}</figcaption>
      <svg data-bild="zeile" role="img" aria-label={titel} viewBox={`${x0.toFixed(2)} ${y0.toFixed(2)} ${(x1 - x0).toFixed(2)} ${(y1 - y0).toFixed(2)}`} className={`block h-auto w-full ${TAFEL}`}>
        {/* Papier: in der dunklen Ansicht standen Masse und Lücken zwischen den Häusern dunkel auf dunkel. */}
        <rect x={x0} y={y0} width={x1 - x0} height={y1 - y0} fill="hsl(40 15% 99%)" />
        {bild.flaechen.map((f, i) => {
          if (f.offen) return <path key={i} data-teil={f.art} d={`M${m(f.punkte)}`} fill="none" stroke={f.art === 'gelaender' ? 'hsl(25 6% 35%)' : 'hsl(25 10% 40%)'} strokeWidth={f.art === 'gelaender' ? 0.035 : 0.06} />;
          const glas = f.art === 'fenster' || f.art === 'dachfenster';
          // Ein Fenster, das man fast von der Seite sieht, bestünde sonst nur aus seinem Rahmen.
          const schmal = glas && Math.max(...f.punkte.map(q => q[0])) - Math.min(...f.punkte.map(q => q[0])) < (f.art === 'dachfenster' && bild.gelaende ? 1 : 0.7);
          return (
            <g key={i}>
              <path data-teil={f.art} d={`M${m(f.punkte)}Z`} fill={farbe(f)} stroke={f.art === 'dach' || f.art === 'lukarne' ? 'hsl(14 30% 27%)' : f.art === 'erdgeschoss' ? 'none' : f.art === 'dachwand' ? farbe(f) : f.art === 'wand' ? 'hsl(28 8% 52%)' : f.art === 'traufe' || f.art === 'sockel' ? 'hsl(25 8% 38%)' : f.art === 'nachbarHinten' ? 'hsl(0 0% 82%)' : f.art === 'nachbar' || f.art === 'nachbarDach' || f.art === 'grund' ? 'hsl(0 0% 60%)' : glas ? 'hsl(40 25% 94%)' : RAHMEN} strokeWidth={f.art === 'dach' ? 0.04 : schmal ? 0.02 : glas ? 0.07 : f.art === 'wand' || f.art === 'giebel' || f.art === 'brandmauer' || f.art === 'dachflaeche' ? 0.05 : 0.04} strokeLinejoin="round" />
              {f.art === 'fenster' && !schmal && <path d={`M${m([mitte(f.punkte[0], f.punkte[1]), mitte(f.punkte[3], f.punkte[2])])}`} stroke="hsl(40 25% 94%)" strokeWidth="0.05" />}
            </g>
          );
        })}
        {bild.gelaende && <g data-teil="gelaende"><path d={`M${m(bild.gelaende)}L${m([[bild.gelaende[bild.gelaende.length - 1][0], y1 + 1], [bild.gelaende[0][0], y1 + 1]])}Z`} fill="hsl(36 12% 84%)" /><path d={`M${m(bild.gelaende)}`} fill="none" stroke={RAHMEN} strokeWidth="0.14" /></g>}
        {/* Der gemessene Abstand zum Haus nebenan: das Mass, an dem der Grenzbau hängt. */}
        {bild.masse.map((q, i) => { const lm = (q.a[0] + q.b[0]) / 2, eng = Math.abs(q.b[0] - q.a[0]) < 2.6; return (
          <g key={`m${i}`} data-teil="abstand" fill={RAHMEN} stroke="none" fontSize="0.8" textAnchor="middle">
            {q.linie && <><path d={`M${m([q.a, q.b])}M${m([[q.a[0], q.a[1] - 0.3], [q.a[0], q.a[1] + 0.3]])}M${m([[q.b[0], q.b[1] - 0.3], [q.b[0], q.b[1] + 0.3]])}`} fill="none" stroke={RAHMEN} strokeWidth="0.06" /><text x={eng ? q.mitte[0] : lm} y={q.a[1] - 0.3}>{q.text}</text></>}
            <text x={q.mitte[0]} y={q.mitte[1] - 1.5}>{q.nummer ?? 'Nachbar'}</text>
            {!q.linie && <text x={q.mitte[0]} y={q.mitte[1] - 0.4} fontSize="0.7">{q.text}</text>}
          </g>); })}
        {massstab && bild.gelaende && <g transform={`translate(${(x0 + 0.6).toFixed(2)} ${(y1 - 0.45).toFixed(2)})`}><rect width="5" height="0.16" fill={RAHMEN} /><rect x="5" width="5" height="0.16" fill="none" stroke={RAHMEN} strokeWidth="0.04" /><text x="10.3" y="0.2" fontSize="0.7" fill={RAHMEN}>10 m</text></g>}
      </svg>
    </figure>
  );
}
const mitte = (a: Punkt, b: Punkt): Punkt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

export function ZeilenSchnitt({ p }: { p: ZeilenProjekt }) {
  const s = useMemo(() => zeilenSchnittB(p), [p]);
  const [ref, b] = useBreite(900);
  const [x0, y0, rechts, y1] = s.rahmen, w0 = rechts - 6 - x0;
  // Rechts stehen die Koten: 68 Bildpunkte, auch auf dem Handy, wo 6 m schmaler sind als die Zahl.
  const x1 = x0 + w0 + Math.max(6, (68 * w0) / (b - 68)), k = b / (x1 - x0), P = (q: Punkt): Punkt => [(q[0] - x0) * k, (q[1] - y0) * k], H = (y1 - y0) * k;
  const pfad = (r: Punkt[]) => `M${zug(r.map(P))}Z`;
  const gelaende = [...s.gelaende.slice(0, -1), [x1, s.gelaende[s.gelaende.length - 1][1]]] as Punkt[];
  const erde = [...gelaende, [x1, y1], [x0, y1]] as Punkt[];
  const kx = P([x0 + w0 + 0.4, 0])[0];
  // Unter dem First die längste Schrift, die zwischen die Schrägen passt; passt keine, sagt es die Zeile unter dem Schnitt.
  const spitz = s.dach && s.raeume.find(r => r.boden != null), first = spitz ? { ort: null, text: '', ...[spitz.text, 'Estrich'].map(text => ({ text, ort: platzImDach(s.dach!, spitz.boden!, (text.length * 5.8 + 8) / k, 11 / k) })).find(x => x.ort) } : null;
  return (
    <figure className="min-w-0 space-y-1.5" ref={ref as never}>
      <figcaption className={ETIKETT}>Schnitt B–B durch das Treppenhaus, Blick nach {richtungText(p, s.blick)}</figcaption>
      <svg data-bild="zeilenschnitt" role="img" aria-label="Schnitt B–B quer durch das Haus und der Länge nach durch das Treppenhaus" viewBox={`0 0 ${r1(b)} ${r1(H)}`} className={`block w-full text-foreground ${TAFEL}`}>
        <path d={pfad(erde)} fill="hsl(var(--foreground) / 0.1)" />
        <path d={`M${zug(gelaende.map(P))}`} fill="none" stroke={LINIE} strokeWidth="1.5" />
        {s.haus.map((r, i) => <path key={i} d={pfad(r)} fill={PAPIER} />)}
        {s.ansicht.map((r, i) => <path key={i} d={pfad(r)} fill={PAPIER} stroke={LINIE} strokeWidth="0.75" data-teil="lauf-ansicht" />)}
        {s.stufen.map((r, i) => <path key={i} d={pfad(r)} fill={LINIE} data-teil="lauf-geschnitten" />)}
        {s.offen.schraeg.map((r, i) => <path key={i} d={pfad(r)} fill="hsl(var(--foreground) / 0.3)" data-teil="wand-schraeg" />)}
        {s.offen.schwarz.map((r, i) => <path key={i} d={pfad(r)} fill={LINIE} data-teil="geschnitten-b" />)}
        {s.offen.dach.map((r, i) => <path key={i} d={pfad(r)} fill={LINIE} data-teil="dach" />)}
        {s.offen.fein.map((r, i) => <path key={i} d={`M${zug(r.map(P))}`} fill="none" stroke={LINIE} strokeWidth="0.75" data-teil="fein" />)}
        {s.offen.glas.map((r, i) => <path key={i} d={`M${zug(r.map(P))}`} fill="none" stroke="hsl(205 60% 45%)" strokeWidth="1.5" data-teil="glas" />)}
        {s.raeume.filter(r => r.boden == null && r.breite * k > r.text.length * 5.8 + 6 && (!s.dach || schriftUnterDach(s.dach, r.x, -r.y, (r.text.length * 5.8) / k, 9 / k)) && !['Treppenhaus', 'Lift', 'Treppe'].includes(r.text)).map((r, i) => { const q = P([r.x, r.y]); return <text key={i} x={r1(q[0])} y={r1(q[1])} fontSize="10.5" textAnchor="middle" fill="currentColor">{r.text}</text>; })}
        {first && first.ort && <text data-teil="estrich" data-z={first.ort.z.toFixed(3)} data-x={first.ort.x.toFixed(3)} data-breite={((first.text.length * 5.8) / k).toFixed(3)} data-hoehe={(10.5 / k).toFixed(3)} x={r1(P([first.ort.x, 0])[0])} y={r1(P([0, -first.ort.z])[1])} fontSize="10.5" textAnchor="middle" fill="currentColor">{first.text}</text>}
        {s.koten.map((c, i) => { const y = P([0, -c.z])[1]; return <g key={i}><line x1={kx} x2={kx + 14} y1={y} y2={y} stroke={LINIE} strokeWidth="0.75" /><path d={`M${r1(kx + 4)},${r1(y - 5)}h8l-4,5Z`} fill={LINIE} /><text x={kx + 18} y={y + 3.5} fontSize="10.5" fill="currentColor" className="tabular-nums" style={SAUM}>{c.text}</text></g>; })}
      </svg>
      <p className="text-xs text-muted-foreground">Treppe: {s.treppen.join('; ')}. Höchstens 17.5 cm Steigung, mindestens 28 cm Auftritt. Decken 0.30 m (Annahme){first && first.text !== spitz!.text ? '; unter dem First Estrich, nicht gezählt' : ''}; ±0.00{p.kote != null ? ` = ${de(p.kote, 2)} m ü. M.` : ' ist der Erdgeschossboden.'}</p>
    </figure>
  );
}

function Hinweis({ children }: { children: ReactNode }) { return <p className="text-sm text-muted-foreground">{children}</p>; }

/** Die Tafel «Bauprojekt» in der Quartiererhaltungszone. */
export function ZeilenHaus({ projekt: p, titel, achse = null, gemessen = null }: { projekt: ZeilenProjekt; titel: string; /** Die Linie des Schnitts A–A: die Freigabe misst ihn mit. */ achse?: Pick<Achse, 'o' | 'u'> | null; /** Nachbarhäuser aus swissBUILDINGS3D (ZeilenHausAmOrt); ohne: Quader nach den Geschossen des Registers. */ gemessen?: GemessenesGebaeude[] | null }) {
  const [wahl, setWahl] = useState<string | null>(null);
  const g = p.geschosse.find(x => x.kurz === wahl) ?? p.geschosse.find(x => x.kurz === '1. OG') ?? p.geschosse[0];
  const daecher = useMemo(() => (gemessen?.length ? nachbarDaecher(p, gemessen, q => insLand(p, q)) : null), [p, gemessen]);
  // Die Weiche gilt für jede Ausgabe (huelle-weiche.ts), auch für die Häuser der Stadt; dahinter misst freigabe-stadt.ts dieses Haus.
  const freigabe = useMemo(() => (HUELLE_GEPRUEFT ? stadtFreigabe(p, achse) : null), [p, achse]);
  const bilder = useMemo(() => !freigabe?.frei ? null : ({ ansichten: zeilenAnsichten(p).map(a => ({ titel: a.titel, bild: zeilenBild(p, a.blick, daecher) })), hof: zeilenBild(p, schraegblick(p, 'hof'), daecher), strasse: zeilenBild(p, schraegblick(p, 'strasse'), daecher) }), [p, daecher, freigabe]);
  const mitAussen = p.wohnungen.filter(w => w.aussen).length;
  const mix = [...new Set(p.wohnungen.map(w => w.zimmer))].sort((a, b) => a - b).map(z => `${p.wohnungen.filter(w => w.zimmer === z).length} × ${de(z, 1)}`).join(', ');
  const offen = p.befunde.filter(b => !b.ok);
  return (
    <Abschnitt titel="Bauprojekt" unter={`Variante «${titel}» · erste Projektstudie, ersetzt kein Baugesuch`}>
      <p className="text-[15px]">{p.wohnungen.length} Wohnungen ({mix} Zimmer) mit {de(wohnHnf(p))} m² Hauptnutzfläche nach SIA 416{p.laden > 0.5 ? `, dazu ${de(p.laden)} m² Laden oder Büro im Erdgeschoss,` : ''} im gerechneten Haus: {p.laden > 0.5 ? 'zusammen ' : ''}{de((p.hnf / p.hnfGerechnet) * 100)} % der {de(p.hnfGerechnet)} m², die die Rechnung nennt.{p.insFreie > 0.5 ? ` ${de(p.insFreie)} m² davon gehen an Loggien und Dacheinschnitte.` : ''} {mitAussen === p.wohnungen.length ? 'Jede Wohnung hat' : `${mitAussen} von ${p.wohnungen.length} Wohnungen haben`} einen eigenen Aussenraum.</p>
      {offen.length > 0 && <ul className={`divide-y ${TAFEL}`}>{offen.map(b => <BefundZeile key={b.regel} b={b} />)}</ul>}
      <div className={`${TAFEL} space-y-3 p-3 sm:p-4`}>
        <div className="print:hidden"><Reiter<string> wahl={g.kurz} setWahl={setWahl} optionen={p.geschosse.map(x => ({ wert: x.kurz, titel: x.kurz, zahl: x.galerie ? undefined : x.wohnungen.length }))} /></div>
        <p className={ETIKETT}>{g.geschoss.name} · {g.galerie ? 'oberes Geschoss der Wohnungen darunter' : g.wohnungen.map((w, i) => `${de(w.zimmer, 1)} Zi ${de(w.hnf)} m²${p.wohnungen.find(x => x.nr === `${g.kurz.replace('. ', '.')}-${i + 1}`)?.aussen ? ', ' + p.wohnungen.find(x => x.nr === `${g.kurz.replace('. ', '.')}-${i + 1}`)!.aussen : ''}`).concat(g.raeume.filter(r => r.art === 'laden').map(r => `Laden oder Büro ${de(r.m2)} m²`)).join(' · ')}</p>
        <ZeilenGrundriss p={p} g={g} />
        {g.geschoss.unterDach && <Hinweis>Gestrichelt: der Umriss des Geschosses darunter. Ausserhalb der Räume liegt das Dach tiefer als 1.50 m; diese Fläche zählt nicht.</Hinweis>}
      </div>
      {!bilder && <p className="text-sm text-muted-foreground" data-teil="ansichten-in-arbeit">{freigabe ? `Ansichten und Axonometrie dieses Hauses sind nicht freigegeben: ${freigabe.gruende.slice(0, 3).join('; ')}.` : 'Ansichten und Axonometrie sind in Überarbeitung.'}</p>}
      {bilder && <>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {bilder.ansichten.map(a => <ZeilenBild key={a.titel} titel={a.titel} bild={a.bild} />)}
        <ZeilenBild titel={axoTitel(p, 'strasse')} bild={bilder.strasse} />
        <ZeilenBild titel={axoTitel(p, 'hof')} bild={bilder.hof} />
      </div>
      <Hinweis>Grundriss, Schnitte, Ansichten und Axonometrie sind an diesem Haus gegeneinander gemessen. Grau: bestehende Nachbarhäuser mit Parzellennummer und kürzestem Abstand zum Neubau, {daecher?.size ? `${daecher.size} davon mit Traufe und First aus swissBUILDINGS3D (Dachform vereinfacht)` : 'Höhe nach den Geschossen des Registers, ohne Dach'}; blass, was dahinter liegt; wo eines vor dem Haus stünde, fehlt es in der Ansicht und ist in der Axonometrie nur sein Fussabdruck. Dunkelgraue Wände stehen auf der Grenze.</Hinweis>
      </>}
      <ZeilenSchnitt p={p} />
      <details className={`group ${TAFEL}`}>
        <summary className="flex min-h-11 cursor-pointer select-none list-none items-center px-4 text-sm font-medium [&::-webkit-details-marker]:hidden">Was geprüft ist und was die Zeichnung weglässt</summary>
        <div className="space-y-3 border-t p-4">
          <ul className="list-disc space-y-1 pl-5 text-sm">{p.hinweise.map(h => <li key={h}>{h}</li>)}</ul>
          <ul className="divide-y rounded-[3px] border">{p.befunde.map(b => <BefundZeile key={b.regel} b={b} />)}</ul>
        </div>
      </details>
    </Abschnitt>
  );
}
