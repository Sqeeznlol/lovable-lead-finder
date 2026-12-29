import { useId } from 'react';
import { DACHRAND } from '@/lib/architekt/projekt/hoehe';
import { erdarbeiten, erdBeschriftung, mauerMasse } from '@/lib/architekt/projekt/gelaende-neu';
import { DahinterBild, SchnittBild } from '@/components/architekt/SchnittBild';
import { mauerKoerper } from '@/lib/architekt/projekt/stuetzmauer';
import { garageFelder } from '@/lib/architekt/projekt/garage-teile';
import { SCHNITT_B_RAND, type SchnittB } from '@/lib/architekt/projekt/schnitt-b';
import { bisBodenplatte, bodenOffen, ohneStrecken } from '@/lib/architekt/projekt/schnittbild';

/**
 * Schnitt B–B durch das Treppenhaus (schnitt-b.ts), 1:200 wie der Grundriss:
 * das Haus aus dem Schnitt seiner Bauteile (SchnittBild.tsx), das neue Gelände ausgezogen mit Erdreich, das
 * gewachsene gestrichelt, Abgrabung und Aufschüttung mit Mass, Koten je Boden relativ und einmal in m ü. M., lichte Höhe.
 * Kein Nordpfeil (nur Grundriss und Situation tragen einen).
 */
const de = (n: number, s = 2) => n.toLocaleString('de-CH', { minimumFractionDigits: s, maximumFractionDigits: s });
const r3 = (n: number) => Math.round(n * 1000) / 1000;
const rel = (z: number) => (Math.abs(z) < 0.005 ? '±0.00' : `${z > 0 ? '+' : '−'}${de(Math.abs(z))}`);

/** Auf dem Handy war die Schrift unter 7 px hoch (Abnahme 25. Dezember): auf `breite` Bildpunkten ist jetzt auch die kleinste `min` hoch. */
const HANDY = { breite: 345, min: 9.2, klein: 0.88, zeichen: 0.56 };
/** Die Koten stehen so weit neben dem Gelände, Meter. */
const KOTEN = 0.5;
const Y = (z: number) => -z, P = (t: number, z: number): [number, number] => [t, -z];

export function SchnittTreppe({ s, titel }: { s: SchnittB; titel: string }) {
  const id = useId().replace(/:/g, '');
  const R = SCHNITT_B_RAND, [links, rechts] = [s.t0 - R, s.t1 + R], neu: [number, number][] = s.gelaende?.neu ?? [[links, -0.3], [rechts, -0.3]], gewachsen = s.gelaende?.gewachsen ?? neu;
  const zug = (p: [number, number][]) => p.map(([t, z]) => `${r3(t)},${r3(-z)}`).join('L');
  const top = s.dach ? s.dach.first : s.geschosse[s.geschosse.length - 1].bis + DACHRAND, hoechst = Math.max(top, ...s.bild.teile.flatMap(t => [t.o0, t.o1]), ...s.bild.dahinter.flatMap(u => u.punkte.map(q => q[1])));
  const text = (g: SchnittB['geschosse'][number], kurz: boolean) => `${rel(g.von)}${Math.abs(g.von) < 0.005 && s.kote != null ? (kurz ? ` = ${de(s.kote + s.eg)}` : ` = ${de(s.kote + s.eg)} m ü. M.`) : ''}`;
  const rh = (g: SchnittB['geschosse'][number], kurz: boolean) => { const w = g.dach && s.dach ? s.dach.hoehe : `RH ${de(g.bis - g.von - s.decke)}`; return `${g.name} · ${kurz ? w.replace(' bis ', '–') : w}`; };
  // Zwei Fassungen der Schrift, breit und schmal. In der schmalen macht grössere Schrift das Bild breiter: die Grösse löst beides auf.
  const zeichen = (kurz: boolean, gross: number, klein: number) => HANDY.zeichen * Math.max(...s.geschosse.flatMap(g => [text(g, kurz).length * gross, rh(g, kurz).length * klein]), 13 * gross);
  const wort = zeichen(true, 1, HANDY.klein), fs = (HANDY.min * (rechts - links + KOTEN + 0.2 + 0.8)) / (HANDY.breite * HANDY.klein - HANDY.min * (3.5 + wort));
  const schriften = [{ art: 'schmal', fs, gross: fs, klein: HANDY.klein * fs, kurz: true, klasse: 'sm:hidden' }, { art: 'breit', fs: 0.5, gross: 0.55, klein: 0.45, kurz: false, klasse: 'hidden sm:inline' }];
  const seiten = [{ s: -1, von: links + 0.05, bis: s.t0 - 0.15, da: (t: number) => t <= s.t0 && !bodenOffen(s.bild.offen, t) }, { s: 1, von: s.t1 + 0.15, bis: rechts - 0.05, da: (t: number) => t >= s.t1 && !bodenOffen(s.bild.offen, t) }], mauern = (s.gelaende?.mauern ?? []).filter(m => seiten.some(q => q.da(m.t)));
  const erdeVon = (erd: number, kurz: boolean) => (s.gelaende ? seiten.flatMap(q => erdBeschriftung([...erdarbeiten(neu, gewachsen, q.da, s.gelaende!.wo, s.gelaende!.tief), ...mauerMasse(mauern.filter(m => q.da(m.t)))], [neu, gewachsen], { von: q.von, bis: q.bis, zeichen: erd * 0.56, hoehe: erd, kurz, belegt: garageFelder(s.bild) }).map(t => ({ ...t, s: q.s }))) : []);
  const saetze = schriften.map(b => ({ ...b, erd: b.klein, erde: erdeVon(b.klein, b.kurz), xa: links - 0.4 - b.fs, xb: links - 0.8 - 2.3 * b.fs }));
  const unten = Math.min(...s.geschosse.map(g => g.von), ...s.bild.teile.flatMap(t => [t.u0, t.u1]), ...neu.map(q => q[1]), ...saetze.flatMap(b => b.erde.map(t => t.z - t.zeilen.length * 1.15 * b.erd + 0.4))) - 1.2, oben = hoechst + 1.2;
  // Zugeschnitten auf Haus, Höhenkette links und Koten rechts (Jury 19. Dezember: «zwei Drittel der Bildbreite leer»).
  const xk = rechts + KOTEN, x0 = Math.min(...saetze.map(b => b.xb - 1.2 * b.fs)), x1 = xk + 0.2 + Math.max(...saetze.map(b => zeichen(b.kurz, b.gross, b.klein)));
  const erde = bisBodenplatte(neu, s.bild.teile), boden = `M${zug(erde)}L${r3(rechts)},${r3(Y(unten))}L${r3(links)},${r3(Y(unten))}Z`;
  return (
    <figure className="min-w-0 space-y-1">
      <svg viewBox={`${r3(x0)} ${Y(oben)} ${r3(x1 - x0)} ${r3(oben - unten)}`} className="block h-auto w-full text-foreground" style={{ maxWidth: `calc(30rem * ${r3((x1 - x0) / (oben - unten))})` }} role="img" aria-label={titel}>
        <defs>
          <pattern id={`${id}-e`} patternUnits="userSpaceOnUse" width="0.5" height="0.5" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="0.5" stroke="hsl(var(--foreground) / 0.3)" strokeWidth="0.03" /></pattern>
        </defs>
        {/* Was dahinter steht, dann das Erdreich unter dem neuen Gelände, dann das geschnittene Haus. */}
        <DahinterBild bild={s.bild} P={P} fein={0.03} />
        <path d={boden} fill="hsl(var(--card))" />
        <path data-teil="erdreich" d={boden} fill={`url(#${id}-e)`} />
        <path data-teil="gelaende" d={ohneStrecken(erde, s.bild.offen).map(l => `M${zug(l)}`).join('')} fill="none" stroke="currentColor" strokeWidth="0.08" />
        {/* Stützmauern, wo das neue Gelände springt (stuetzmauer.ts). */}
        {mauern.map(m => ((k) => <rect key={m.t} data-teil="stuetzmauer" x={r3(k.t0)} y={r3(Y(k.z1))} width={r3(k.t1 - k.t0)} height={r3(k.z1 - k.z0)} fill="currentColor" />)(mauerKoerper(m)))}
        <SchnittBild bild={s.bild} P={P} m={1} fein={0.03} />
        {/* Gewachsenes Gelände gestrichelt, auch unter dem Haus; das Mass, wo es vom neuen abweicht. */}
        {s.gelaende && <path data-teil="gewachsen" d={`M${zug(gewachsen)}`} fill="none" stroke="hsl(var(--foreground) / 0.75)" strokeWidth="0.04" strokeDasharray="0.25 0.18" />}
        {s.geschosse.map(g => <line key={g.name} x1={r3(rechts)} x2={r3(xk - 0.1)} y1={r3(Y(g.von))} y2={r3(Y(g.von))} stroke="currentColor" strokeWidth="0.03" />)}
        {saetze.map(b => (
          <g key={b.art} data-breite={b.art} className={b.klasse}>
            {s.geschosse.map(g => (
              <g key={g.name} data-geschoss={g.name}>
                <text x={r3(xk)} y={r3(Y(g.von) - 0.15)} fontSize={r3(b.gross)} fill="currentColor">{text(g, b.kurz)}</text>
                <text x={r3(xk)} y={r3(Y(g.von) - 0.2 - 1.15 * b.fs)} fontSize={r3(b.klein)} fill="hsl(var(--muted-foreground))">{rh(g, b.kurz)}</text>
              </g>
            ))}
            <text x={r3(xk)} y={r3(Y(top) + 0.3)} fontSize={r3(b.fs)} fill="currentColor">{`${s.dach ? 'First' : 'Dachrand'} ${rel(top)}`}</text>
            {b.erde.map(({ q, zeilen, u, z, s: seite }) => (
              <g key={`${q.art}${seite}${r3(q.u)}`} data-teil="erdarbeit" data-erde={q.art} stroke="currentColor" strokeWidth="0.04">
                {q.art !== 'Stützmauer' && <line x1={r3(q.u)} x2={r3(q.u)} y1={r3(Y(q.gewachsen))} y2={r3(Y(q.neu))} />}
                {(q.art === 'Stützmauer' ? [] : [q.gewachsen, q.neu]).map(h => <line key={h} x1={r3(q.u - 0.12)} x2={r3(q.u + 0.12)} y1={r3(Y(h))} y2={r3(Y(h))} />)}
                {zeilen.map((t, i) => <text key={i} x={r3(u)} y={r3(Y(z) + i * 1.15 * b.erd)} fontSize={r3(b.erd)} fill="currentColor" stroke="hsl(var(--card))" strokeWidth={r3(0.25 * b.fs)} style={{ paintOrder: 'stroke' }}>{t}</text>)}
              </g>
            ))}
            {/* Höhenkette links: Geschosshöhen und Gesamthöhe bis OK Dach. */}
            <g data-teil="hoehenkette" stroke="currentColor" strokeWidth="0.03">
              {[b.xa, b.xb].map(x => <line key={x} x1={r3(x)} x2={r3(x)} y1={r3(Y(s.geschosse[0].von))} y2={r3(Y(top))} />)}
              {[...s.geschosse.map(g => ({ z: g.von, x: b.xa })), { z: top, x: b.xa }, { z: s.geschosse[0].von, x: b.xb }, { z: top, x: b.xb }].map(({ z, x }) => <line key={`${x} ${z}`} x1={r3(x - 0.15)} x2={r3(x + 0.15)} y1={r3(Y(z) + 0.15)} y2={r3(Y(z) - 0.15)} strokeWidth="0.06" />)}
              {s.geschosse.map((g, i) => { const o = i + 1 < s.geschosse.length ? s.geschosse[i + 1].von : top, m = (g.von + o) / 2; return <text key={`h${i}`} transform={`translate(${r3(b.xa - 0.15)},${r3(Y(m))}) rotate(-90)`} textAnchor="middle" fontSize={r3(b.klein)} fill="currentColor" stroke="none">{de(o - g.von)}</text>; })}
              <text transform={`translate(${r3(b.xb - 0.15)},${r3(Y((s.geschosse[0].von + top) / 2))}) rotate(-90)`} textAnchor="middle" fontSize={r3(b.klein)} fill="currentColor" stroke="none">{de(top - s.geschosse[0].von)}</text>
            </g>
            <text x={r3(x0 + 5.6)} y={r3(Y(unten) - 0.35)} fontSize={r3(b.fs)} fill="hsl(var(--muted-foreground))">5 m</text>
          </g>
        ))}
        <rect x={r3(x0 + 0.3)} y={r3(Y(unten) - 0.5)} width="5" height="0.12" fill="currentColor" />
      </svg>
      <figcaption className="text-xs font-semibold uppercase tracking-wide">{titel}</figcaption>
    </figure>
  );
}
