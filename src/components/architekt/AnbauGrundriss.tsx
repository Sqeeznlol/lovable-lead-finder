import type { ReactNode } from 'react';
import { AUSSENRAUM, ERSCHLIESSUNG, NEBENRAUM } from '@/components/architekt/Grundriss';
import { de, kote, r2, SAUM, useBreite } from '@/components/architekt/zeichnung';
import { gartenstufen, LUKARNE_GLAS, WAND, type AnbauFenster, type AnbauMoebel, type AnbauPlan, type AnbauRaum, type AnbauTuer, type Rechteck } from '@/lib/architekt/anbau-raeume';
import type { BestandAnbau } from '@/lib/architekt/bestand-anbau';
import { TREPPE } from '@/lib/architekt/fuge-treppe';
import type { Punkt } from '@/lib/architekt/geometrie';

const TINTE = 'hsl(var(--foreground))', PAPIER = 'hsl(var(--card))';
const S = 11, Z = 6;
export const GESCHOSS_NAMEN = (vg: number) => (g: number) => (g === 0 ? 'Erdgeschoss' : g >= vg ? 'Dachgeschoss' : `${g}. Obergeschoss`);

/**
 * Ein Geschoss des vorgeschlagenen Projekts (anbau-raeume.ts): der Anbau mit Räumen, Türen, Fenstern, Möbeln und
 * Aussenraum, das Treppenhaus in der Fuge mit seinen Läufen, der Bestand nur als Schema. Gezeichnet wie der Lageplan
 * steht: der Bestand links, der Garten rechts. Auf dem Handy bleibt der Bestand weg, damit die Räume lesbar sind.
 */
export function AnbauGrundriss({ b, geschoss, tief, breite }: { b: BestandAnbau; geschoss: number; /** So tief liegt das Gelände an einem Punkt unter dem Boden des Erdgeschosses, m. */ tief: (r: Rechteck) => number; breite?: number }) {
  const [ref, w] = useBreite(breite);
  const p = b.anbau.plan, t = b.treppe;
  if (!p || !t) return null;
  const dg = geschoss >= p.vollgeschosse, eg = geschoss === 0, F = t.laenge, schmal = w < 520;
  const plaetze = p.plaetze.filter(x => x.geschoss === geschoss);
  const stufen = eg ? plaetze.flatMap(x => gartenstufen(x, tief(x.r), p.L) ?? []) : [];
  const alle = [...plaetze.map(x => x.r), ...stufen.map(x => x.r), { x0: 0, x1: p.L, y0: 0, y1: p.T }];
  // y nach rechts, x nach oben: so liegt Norden eher oben, wie im Lageplan.
  const y0 = schmal ? -1.7 : -F - 2.2, y1 = Math.max(...alle.map(r => r.y1)) + 0.2, x0 = Math.min(...alle.map(r => r.x0)) - 0.2, x1 = Math.max(...alle.map(r => r.x1)) + 0.2;
  const R = { l: 8, r: 30, o: 26, u: 50 }, k = Math.max(4, Math.min(40, (w - R.l - R.r) / (y1 - y0))), W = (y1 - y0) * k + R.l + R.r, H = (x1 - x0) * k + R.o + R.u;
  const P = (x: number, y: number): Punkt => [r2(R.l + (y - y0) * k), r2(R.o + (x1 - x) * k)];
  const rect = (r: Rechteck) => { const a = P(r.x1, r.y0); return { x: a[0], y: a[1], width: r2((r.y1 - r.y0) * k), height: r2((r.x1 - r.x0) * k) }; };
  const pfad = (ps: Punkt[]) => ps.map((q, i) => `${i ? 'L' : 'M'}${P(q[0], q[1]).join(',')}`).join('');
  const raeume = p.raeume.filter(r => r.geschoss === geschoss), A = WAND.aussen, z = p.boeden[geschoss];
  const innen: Rechteck = { x0: A, x1: p.L - A, y0: A, y1: p.T - A };
  const treppen = p.treppen.filter(x => x.geschoss === geschoss || (dg && x.geschoss === geschoss - 1));
  const rand = p.dach?.rand ?? 0;
  // Worauf keine Schrift liegen soll: Möbel, innere Treppen und die Bögen der Türen.
  const stoerer = [...p.moebel.filter(m => m.geschoss === geschoss).map(m => rect(m.r)), ...treppen.map(x => rect(x.r)),
    ...p.tueren.filter(q => q.geschoss === geschoss && !q.ohneBlatt).map(q => { const h = q.breite / 2, a = q.auf > 0 ? q.wand[1] : q.wand[0] - q.breite, e = a + q.breite; return rect(q.achse === 'x' ? { x0: q.bei - h, x1: q.bei + h, y0: a, y1: e } : { x0: a, x1: e, y0: q.bei - h, y1: q.bei + h }); })];
  const fuell = (r: AnbauRaum) => (r.art === 'gang' ? ERSCHLIESSUNG : r.art === 'bad' ? NEBENRAUM : PAPIER);
  const name = `${GESCHOSS_NAMEN(p.vollgeschosse)(geschoss)} · ${kote(z)}`;
  return (
    <figure className="min-w-0 space-y-1.5" data-teil="anbau-grundriss" data-geschoss={geschoss}>
      <figcaption className="text-[11px] uppercase tracking-wide text-muted-foreground">{name}</figcaption>
      <div ref={ref} className="w-full overflow-hidden rounded-[3px] border bg-card">
        <svg viewBox={`0 0 ${r2(W)} ${r2(H)}`} className="mx-auto block w-full text-foreground" style={{ maxWidth: r2(W) }} role="img" aria-label={`Grundriss ${name}: ${p.wohnungen.filter(x => x.geschosse.includes(geschoss)).map(x => x.name).join(' und ')}`}>
          {/* Aussenraum: Balkon oder Terrasse, im Erdgeschoss mit Stufen in den Garten. */}
          {plaetze.map(x => (
            <g key={x.wohnung} data-teil="aussenraum" data-wohnung={x.wohnung}>
              <rect {...rect(x.r)} fill={AUSSENRAUM} stroke={TINTE} strokeWidth={1.2} />
              <Schrift r={[x.r]} rect={rect} zeilen={[eg ? 'Terrasse' : 'Balkon', `${de(x.m2)} m²`]} />
            </g>
          ))}
          {stufen.flatMap((s, i) => s.tritte.map((r, j) => <rect key={`${i}-${j}`} data-teil="gartenstufe" {...rect(r)} fill="none" stroke={TINTE} strokeWidth={0.6} />))}
          {/* Anbau: alles schwarz, was nicht Raum ist; leichte Wände grau. */}
          <rect {...rect({ x0: 0, x1: p.L, y0: 0, y1: p.T })} fill={TINTE} />
          <rect {...rect(innen)} fill="hsl(var(--muted-foreground))" />
          {dg && <>
            {/* Hinter der Abseite: unter 1.50 m, zählt nicht. */}
            <rect {...rect({ ...innen, y1: rand - WAND.innen })} fill="hsl(var(--muted))" /><rect {...rect({ ...innen, y0: p.T - rand + WAND.innen })} fill="hsl(var(--muted))" />
            {treppen.map(x => <rect key={x.wohnung} {...rect({ ...x.r, y0: rand, y1: x.r.y0 - WAND.innen })} fill="hsl(var(--muted))" />)}
          </>}
          <rect {...rect({ x0: p.mitte - WAND.trenn, x1: p.mitte + WAND.trenn, y0: dg ? rand : A, y1: dg ? p.T - rand : p.T - A })} fill={TINTE} />
          {raeume.flatMap((r, i) => r.teile.map((q, j) => <rect key={`${i}-${j}`} data-raum={r.name} {...rect(q)} fill={PAPIER} shapeRendering="crispEdges" />))}
          {raeume.flatMap((r, i) => r.teile.map((q, j) => <rect key={`f${i}-${j}`} {...rect(q)} fill={fuell(r)} shapeRendering="crispEdges" />))}
          {/* Innere Treppe: Stufen und Pfeil aufwärts; im Dachgeschoss das Loch mit dem Austritt. */}
          {treppen.map(x => {
            const q = x.r, n = x.steigungen - 1, a = (q.y1 - q.y0) / n, m = (q.x0 + q.x1) / 2;
            return (
              <g key={x.wohnung} data-teil="innentreppe" stroke={TINTE} strokeWidth={0.7} fill="none">
                <rect {...rect(q)} fill={PAPIER} strokeWidth={1} />
                {Array.from({ length: n }, (_, i) => <path key={i} d={pfad([[q.x0, q.y0 + i * a], [q.x1, q.y0 + i * a]])} strokeOpacity={dg && i < n / 2 ? 0.35 : 1} />)}
                <path d={`${pfad([[m, q.y0 + 0.15], [m, q.y1 - 0.1]])}${pfad([[m - 0.15, q.y1 - 0.35], [m, q.y1 - 0.1], [m + 0.15, q.y1 - 0.35]])}`} strokeWidth={1} />
              </g>);
          })}
          {p.moebel.filter(m => m.geschoss === geschoss).map((m, i) => <Moebel key={i} m={m} rect={rect} k={k} />)}
          {p.fenster.filter(f => f.geschoss === geschoss).map((f, i) => <Fenster key={i} f={f} p={p} rect={rect} pfad={pfad} />)}
          {p.tueren.filter(d => d.geschoss === geschoss).map((d, i) => <Tuer key={i} t={d} P={P} k={k} />)}
          {dg && [2.3].map(h => { const d = rand + (h - 1.5) / b.anbau.firstNeigung; return [d, p.T - d].map(y => <path key={`${h}${y}`} d={pfad([[A, y], [p.L - A, y]])} stroke={TINTE} strokeWidth={0.6} strokeDasharray="5 3" fill="none" />); })}
          {dg && <path d={pfad([[0, p.T / 2], [p.L, p.T / 2]])} stroke={TINTE} strokeWidth={0.6} strokeDasharray="10 3 2 3" fill="none" />}
          <Fuge b={b} geschoss={geschoss} P={P} rect={rect} pfad={pfad} k={k} schmal={schmal} />
          {raeume.map((r, i) => <Schrift key={i} r={r.teile} rect={rect} zeilen={[...(r.art === 'wohnen' ? [wohnungText(p, r.wohnung)] : []), r.name, `${de(r.m2)} m²`]} fett={r.art === 'wohnen'} stoerer={stoerer} />)}
          {/* Massketten: unten Tiefe des Anbaus, rechts seine Länge mit der Trennwand. */}
          <Kette punkte={[0, ...tiefenGlieder(p, geschoss), p.T]} an={v => [P(x0, v)[0], H - 34]} />
          <Kette punkte={[0, p.T]} an={v => [P(x0, v)[0], H - 16]} />
          <Kette punkte={[0, p.mitte, p.L]} an={v => [W - 12, P(v, 0)[1]]} senkrecht />
          <Nord b={b} x={W - 16} y={14} />
          {/* Massstab. */}
          <g transform={`translate(${R.l},${H - 8})`} stroke={TINTE} strokeWidth={0.6}>
            {[[0, 1], [1, 2], [2, 5]].map(([a, e], i) => <rect key={i} x={r2(a * k)} y={-4} width={r2((e - a) * k)} height={4} fill={i % 2 ? PAPIER : TINTE} />)}
            <text x={r2(5 * k + 4)} y={0} fontSize={S - 1} fill={TINTE} stroke="none">5 m</text>
          </g>
        </svg>
      </div>
    </figure>
  );
}

const wohnungText = (p: AnbauPlan, n: number) => { const w = p.wohnungen.find(x => x.nr === n)!; return `${w.name} · ${w.zimmer.toLocaleString('de-CH')} Zi`; };
/** Wo die Räume an der Stirnfassade der ersten Wohnung enden: die Glieder der Tiefenkette. */
function tiefenGlieder(p: AnbauPlan, g: number): number[] {
  const ys = p.raeume.filter(r => r.geschoss === g).flatMap(r => r.teile).filter(t => t.x0 < WAND.aussen + 0.02).flatMap(t => [t.y0, t.y1]);
  return [...new Set(ys.map(y => Math.round(y * 100) / 100))].sort((a, b) => a - b);
}

type Px = { x: number; y: number; width: number; height: number };
const ueberdeckt = (a: Px, b: Px) => Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
const KURZ: Record<string, string> = { 'Wohnen/Essen/Küche': 'Wohnen', 'Dusche/WC': 'Du/WC', Terrasse: 'Terr.', Entrée: 'Entr.' };

/** Name und Fläche eines Raums, dort im Raum, wo am wenigsten Möbel, Treppe und Türen liegen. */
function Schrift({ r, rect, zeilen, fett, stoerer = [], hoechstens = 9 }: { r: Rechteck[]; rect: (r: Rechteck) => Px; zeilen: string[]; fett?: boolean; stoerer?: Px[]; hoechstens?: number }) {
  const zh = S + 1;
  let best: { x: number; y: number; zeilen: string[]; wert: number } | null = null;
  // Ganz ausgeschrieben, wo es frei steht; sonst gekürzt.
  for (const q of r.map(rect)) for (const kurz of [0, 1]) {
    const passt = zeilen.map(z => [z, KURZ[z], / m²$/.test(z) ? z.replace(' m²', '') : null, z.replace(/^Anbau (\d) · /, 'A$1 · '), z.replace(/^Anbau (\d).*$/, 'A$1')].filter((v): v is string => !!v).filter((v, i, a) => !kurz || i > 0 || a.every(x => x === v)).find(v => v.length * Z <= q.width - 2)).filter((z): z is string => !!z).slice(0, hoechstens).slice(-Math.max(1, Math.floor((q.height - 2) / zh)));
    if (!passt.length) continue;
    const b = Math.max(...passt.map(z => z.length)) * Z, h = passt.length * zh;
    for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) {
      const x = q.x + 1 + ((q.width - 2 - b) * i) / 8, y = q.y + 1 + (Math.max(0, q.height - 2 - h) * j) / 8;
      const wert = stoerer.reduce((s, m) => s + ueberdeckt({ x, y, width: b, height: h }, m), 0) + (Math.abs(i - 4) + Math.abs(j - 4)) * 2 + (zeilen.length - passt.length) * 400 + zeilen.reduce((l, z) => l + z.length, 0) * 12 - passt.reduce((l, z) => l + z.length, 0) * 12;
      if (!best || wert < best.wert) best = { x: x + b / 2, y, zeilen: passt, wert };
    }
  }
  if (!best) return null;
  return <g data-teil="stempel">{best.zeilen.map((z, i) => <text key={i} x={r2(best!.x)} y={r2(best!.y + i * zh + S - 1)} fontSize={S} fontWeight={fett && i === 0 ? 600 : 400} textAnchor="middle" fill={TINTE} style={SAUM}>{z}</text>)}</g>;
}

function Moebel({ m, rect, k }: { m: AnbauMoebel; rect: (r: Rechteck) => { x: number; y: number; width: number; height: number }; k: number }) {
  const q = rect(m.r), leicht = { fill: 'none', stroke: 'hsl(var(--foreground) / 0.65)', strokeWidth: 0.7 };
  if (m.art === 'wc') return <ellipse data-moebel="wc" cx={q.x + q.width / 2} cy={q.y + q.height / 2} rx={q.width / 2} ry={q.height / 2} {...leicht} />;
  if (m.art === 'bett') {
    // Kissen an der Seite zur Wand: bei beiden Lagen das schmale Ende.
    const quer = q.width > q.height;
    return <g data-moebel="bett" {...leicht}><rect {...q} rx={1} /><path d={quer ? `M${r2(q.x + q.width * 0.2)},${q.y}v${q.height}` : `M${q.x},${r2(q.y + q.height * 0.2)}h${q.width}`} /></g>;
  }
  if (m.art === 'schrank') return <g data-moebel="schrank" {...leicht}><rect {...q} /><path d={`M${q.x},${q.y}l${q.width},${q.height}M${r2(q.x + q.width)},${q.y}l${-q.width},${q.height}`} strokeWidth={0.4} /></g>;
  if (m.art === 'kueche') return <rect data-moebel="kueche" {...q} fill="hsl(var(--foreground) / 0.12)" stroke={TINTE} strokeWidth={0.8} />;
  if (m.art === 'herd') return <g data-moebel="herd" {...leicht}>{[0.28, 0.72].flatMap(a => [0.28, 0.72].map(c => <circle key={`${a}${c}`} cx={r2(q.x + q.width * a)} cy={r2(q.y + q.height * c)} r={r2(0.09 * k)} />))}</g>;
  if (m.art === 'dusche') return <g data-moebel="dusche" {...leicht}><rect {...q} /><path d={`M${q.x},${q.y}l${q.width},${q.height}M${r2(q.x + q.width)},${q.y}l${-q.width},${q.height}`} strokeWidth={0.4} strokeDasharray="2 2" /></g>;
  if (m.art === 'wanne') return <g data-moebel="wanne" {...leicht}><rect {...q} /><rect x={q.x + 2} y={q.y + 2} width={Math.max(1, q.width - 4)} height={Math.max(1, q.height - 4)} rx={5} /></g>;
  return <rect data-moebel={m.art} {...q} rx={m.art === 'sofa' || m.art === 'lavabo' || m.art === 'spuele' ? 3 : 1} {...leicht} />;
}

function Fenster({ f, p, rect, pfad }: { f: AnbauFenster; p: AnbauPlan; rect: (r: Rechteck) => object; pfad: (ps: Punkt[]) => string }) {
  const A = WAND.aussen, h = f.b / 2;
  if (f.art === 'lukarne') {
    // Lukarne: Front 0.90 m hinter der Fassade, die Öffnung bis in den Raum.
    const l = LUKARNE_GLAS.front / 2, r0 = p.dach!.rand + 0.05, r: Rechteck = f.seite === 'fuge' ? { x0: f.bei - l, x1: f.bei + l, y0: 0.9, y1: r0 } : { x0: f.bei - l, x1: f.bei + l, y0: p.T - r0, y1: p.T - 0.9 };
    const y = f.seite === 'fuge' ? r.y0 : r.y1;
    return <g data-teil="lukarne"><rect {...rect(r)} fill={PAPIER} stroke={TINTE} strokeWidth={1} /><path d={pfad([[f.bei - h, y], [f.bei + h, y]])} stroke={TINTE} strokeWidth={3} /></g>;
  }
  const r: Rechteck = f.seite === 'fuge' ? { x0: f.bei - h, x1: f.bei + h, y0: 0, y1: A } : f.seite === 'garten' ? { x0: f.bei - h, x1: f.bei + h, y0: p.T - A, y1: p.T } : f.seite === 'anfang' ? { x0: 0, x1: A, y0: f.bei - h, y1: f.bei + h } : { x0: p.L - A, x1: p.L, y0: f.bei - h, y1: f.bei + h };
  const laengs = f.seite === 'fuge' || f.seite === 'garten';
  const glas = (q: number, a = 0, e = 1) => pfad(laengs ? [[r.x0 + f.b * a, r.y0 + A * q], [r.x0 + f.b * e, r.y0 + A * q]] : [[r.x0 + A * q, r.y0 + f.b * a], [r.x0 + A * q, r.y0 + f.b * e]]);
  return (
    <g data-teil={f.art === 'fenstertuer' ? 'fenstertuer' : 'fenster'}>
      <rect {...rect(r)} fill={PAPIER} stroke={TINTE} strokeWidth={0.8} />
      <path d={f.art === 'fenstertuer' ? glas(0.35, 0, 0.55) + glas(0.65, 0.45, 1) : glas(0.4) + glas(0.6)} stroke={TINTE} strokeWidth={f.art === 'fenstertuer' ? 1.4 : 0.7} fill="none" />
    </g>);
}

function Tuer({ t, P, k }: { t: AnbauTuer; P: (x: number, y: number) => Punkt; k: number }) {
  const h = t.breite / 2, [w0, w1] = t.wand;
  const q = (laengs: number, quer: number): Punkt => (t.achse === 'x' ? P(laengs, quer) : P(quer, laengs));
  const o = [q(t.bei - h, w0), q(t.bei + h, w0), q(t.bei + h, w1), q(t.bei - h, w1)];
  const loch = <path d={`M${o.map(x => x.join(',')).join('L')}Z`} fill={PAPIER} />;
  if (t.ohneBlatt) return <g data-teil="oeffnung">{loch}</g>;
  const kante = t.auf > 0 ? w1 : w0, a = q(t.bei - h, kante), e = q(t.bei - h, kante + t.auf * t.breite), zu = q(t.bei + h, kante), r = r2(t.breite * k);
  const kreuz = (e[0] - a[0]) * (zu[1] - a[1]) - (e[1] - a[1]) * (zu[0] - a[0]);
  return (
    <g data-teil={t.haupt ? 'wohnungstuer' : 'tuer'}>
      {loch}
      <path d={`M${a.join(',')}L${e.join(',')}`} stroke={TINTE} strokeWidth={t.haupt ? 1.6 : 1} />
      <path d={`M${e.join(',')}A${r},${r} 0 0 ${kreuz > 0 ? 1 : 0} ${zu.join(',')}`} fill="none" stroke={TINTE} strokeWidth={0.5} strokeDasharray="2 2" />
    </g>);
}

/** Das Treppenhaus in der Fuge auf diesem Geschoss (die Läufe an seinem Podest) und der Bestand als Schema. */
function Fuge({ b, geschoss, P, rect, pfad, k, schmal }: { b: BestandAnbau; geschoss: number; P: (x: number, y: number) => Punkt; rect: (r: Rechteck) => { x: number; y: number; width: number; height: number }; pfad: (ps: Punkt[]) => string; k: number; schmal: boolean }) {
  const p = b.anbau.plan!, t = b.treppe!, F = t.laenge, w = TREPPE.wand, B = t.breite;
  const tuerOben = b.anbau.teile.find(x => x.eingang)?.eingang === 'l+';
  // Bahn 0 liegt an der Seite der Haustür. `quer`: 0 an dieser Längswand, B an der anderen.
  const X = (quer: number) => (tuerOben ? p.mitte + B / 2 - quer : p.mitte - B / 2 + quer);
  const re = (q0: number, q1: number, y0: number, y1: number): Rechteck => ({ x0: Math.min(X(q0), X(q1)), x1: Math.max(X(q0), X(q1)), y0: y0 - F, y1: y1 - F });
  const bahn = (n: 0 | 1) => (n === 0 ? w : w + TREPPE.lauf + TREPPE.auge);
  if (geschoss >= p.vollgeschosse) {
    // Unter dem Dach endet das Treppenhaus: Aufsicht auf sein Flachdach.
    return <g data-teil="treppenhaus-dach"><rect {...rect(re(0, B, 0, F))} fill="hsl(var(--foreground) / 0.06)" stroke={TINTE} strokeWidth={0.7} />{!schmal && <Schrift r={[re(0, B, 0, F)]} rect={rect} zeilen={['Dach Treppenhaus']} />}{!schmal && <BestandSchema b={b} P={P} rect={rect} k={k} F={F} text={false} />}</g>;
  }
  const i = t.podeste.findIndex(x => x.an === 'anbau' && x.geschoss === geschoss);
  // Gezeichnet: der Lauf, der hier ankommt, und der, der weiterführt.
  const laeufe = [t.laeufe[i - 1], t.laeufe[i]].filter(x => !!x);
  const m = t.dach.stufe / 2, tb = 0.55;
  return (
    <g data-teil="treppenhaus">
      <rect {...rect(re(0, B, 0, F))} fill={TINTE} />
      <rect {...rect(re(w, B - w, 0, F))} fill={PAPIER} /><rect {...rect(re(w, B - w, 0, F))} fill={ERSCHLIESSUNG} />
      {laeufe.map((l, j) => {
        const a = Math.min(l.x0, l.x1), e = Math.max(l.x0, l.x1), q0 = bahn(l.bahn), q1 = q0 + TREPPE.lauf, my = (q0 + q1) / 2, r = l.x1 > l.x0 ? 1 : -1;
        return (
          <g key={j} data-teil="fugenlauf" stroke={TINTE} strokeWidth={0.7} fill="none">
            {Array.from({ length: l.steigungen }, (_, n) => <path key={n} d={pfad([[X(q0), a + n * TREPPE.auftritt - F], [X(q1), a + n * TREPPE.auftritt - F]])} />)}
            <path d={pfad([[X(my), (r > 0 ? a : e) - F - r * 0.25], [X(my), (r > 0 ? e : a) - F + r * 0.1]]) + pfad([[X(my - 0.12), (r > 0 ? e : a) - F - r * 0.12], [X(my), (r > 0 ? e : a) - F + r * 0.1], [X(my + 0.12), (r > 0 ? e : a) - F - r * 0.12]])} strokeWidth={1} />
          </g>);
      })}
      <rect {...rect(re(w + TREPPE.lauf, w + TREPPE.lauf + TREPPE.auge, TREPPE.podest, F - TREPPE.podest))} fill={TINTE} />
      {geschoss === 0 && (
        <g data-teil="haustuer">
          <rect {...rect(re(0, w, m - tb, m + tb))} fill={PAPIER} />
          <path d={pfad([[X(w), m - tb - F], [X(w + 1.1), m - tb - F]])} stroke={TINTE} strokeWidth={1.6} />
          {!schmal && <Pfeil von={P(X(-1.15), m - F)} bis={P(X(-0.12), m - F)} text="Haustür ±0.00" />}
        </g>)}
      {!schmal && <BestandSchema b={b} P={P} rect={rect} k={k} F={F} text tuer={[X(w + 0.15), X(w + 1.05)]} />}
    </g>);
}

function Pfeil({ von, bis, text }: { von: Punkt; bis: Punkt; text: ReactNode }) {
  const d = Math.sign(bis[1] - von[1]) || 1;
  return <g stroke={TINTE} strokeWidth={1.4} fill="none"><path d={`M${von.join(',')}L${bis.join(',')}m-4,${-5 * d}l4,${5 * d}l4,${-5 * d}`} /><text x={von[0] + 6} y={von[1] + (d > 0 ? 2 : 6)} fontSize={S} fill={TINTE} style={SAUM}>{text}</text></g>;
}

/** Der Bestand: nur die Mauer zur Fuge und seine Wohnungstür. Seine Räume sind nicht aufgenommen. */
function BestandSchema({ b, P, rect, k, F, text, tuer }: { b: BestandAnbau; P: (x: number, y: number) => Punkt; rect: (r: Rechteck) => object; k: number; F: number; text: boolean; tuer?: [number, number] }) {
  const p = b.anbau.plan!, r: Rechteck = { x0: Math.max(0, p.mitte - 5.5), x1: p.L, y0: -F - 2.2, y1: -F };
  return (
    <g data-teil="bestand-schema">
      <rect {...rect(r)} fill="hsl(var(--foreground) / 0.1)" /><rect {...rect({ ...r, y0: -F - 0.45 })} fill="hsl(var(--foreground) / 0.55)" />
      {tuer && <rect {...rect({ x0: Math.min(...tuer), x1: Math.max(...tuer), y0: -F - 0.45, y1: -F })} fill={PAPIER} />}
      {text && [['Bestand', -0.2], ['Schema', 0.7]].map(([z, d]) => { const q = P(r.x1 - 1.3 - (d as number), -F - 1.3); return <text key={z} x={q[0]} y={q[1]} fontSize={Math.min(S, 0.42 * k)} textAnchor="middle" fill={TINTE}>{z}</text>; })}
    </g>);
}

function Kette({ punkte, an, senkrecht }: { punkte: number[]; an: (v: number) => Punkt; senkrecht?: boolean }) {
  const a = an(punkte[0]), z = an(punkte[punkte.length - 1]);
  return (
    <g data-teil="masskette" stroke={TINTE} strokeWidth={0.6} fill="none">
      <path d={`M${a.join(',')}L${z.join(',')}`} />
      {punkte.map((v, i) => { const q = an(v); return <path key={i} d={`M${q[0] - 3},${q[1] + 3}l6,-6`} strokeWidth={1.1} />; })}
      {punkte.slice(1).map((v, i) => {
        const q = an((v + punkte[i]) / 2), e = an(v), f = an(punkte[i]), lang = Math.hypot(e[0] - f[0], e[1] - f[1]), text = (v - punkte[i]).toFixed(2);
        if (text.length * Z > lang - 2) return null;
        return <text key={i} x={senkrecht ? undefined : q[0]} y={senkrecht ? undefined : q[1] - 4} transform={senkrecht ? `translate(${r2(q[0] - 4)},${r2(q[1])}) rotate(-90)` : undefined} fontSize={S - 1} textAnchor="middle" fill={TINTE} stroke="none">{text}</text>;
      })}
    </g>);
}

function Nord({ b, x, y }: { b: BestandAnbau; x: number; y: number }) {
  const p = b.anbau.plan!, o = p.welt(0, 0), ey = p.welt(0, 1), ex = p.welt(1, 0);
  // Norden im Bild: rechts ist y, oben ist x.
  const w = (Math.atan2(ey[1] - o[1], ex[1] - o[1]) * 180) / Math.PI;
  return <g data-teil="nordpfeil" transform={`translate(${r2(x)},${y}) rotate(${r2(w)})`}><circle r={11} fill={PAPIER} stroke={TINTE} strokeWidth={0.8} /><path d="M0,-9L4,5.5L0,2.5L-4,5.5Z" fill={TINTE} /></g>;
}
