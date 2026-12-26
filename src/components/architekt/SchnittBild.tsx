import { ecken, strichVon, type Schnittbild, type SchnittTeil } from '@/lib/architekt/projekt/schnittbild';
import type { Punkt } from '@/lib/architekt/geometrie';

/**
 * Ein geschnittenes Haus, wie es aus einem Büro kommt: Geschnittenes schwarz gefüllt, leichter Ausbau grau wie im Grundriss, Glas,
 * Türblätter und Geländer als feine Linien, was dahinter steht dünn und ohne Füllung. Die Schnitte A–A und B–B zeichnen beide hier;
 * was dasteht, kommt aus dem Schnitt der Ebene mit den Bauteilen (schnittbild.ts).
 *
 * `P`: ein Punkt (t, z) im Bild. `m`: ein Meter im Bild. `fein`: Strichstärke der dünnen Linien.
 */
const r2 = (n: number) => Math.round(n * 1000) / 1000;
/** Name der Teile im Dokument: die Wände heissen alle «wand». */
const NAME: Partial<Record<SchnittTeil['art'], string>> = { aussenwand: 'wand', tragwand: 'wand', dach: 'dachflaeche', lukarneWand: 'lukarne', lukarneDach: 'lukarne' };

export function DahinterBild({ bild, P, fein }: { bild: Schnittbild; P: (t: number, z: number) => Punkt; fein: number }) {
  const d = (p: Punkt[], zu: boolean) => `M${p.map(q => P(q[0], q[1]).map(r2).join(',')).join('L')}${zu ? 'Z' : ''}`;
  return <g data-teil="dahinter" stroke="hsl(var(--foreground) / 0.5)" strokeWidth={fein} strokeLinejoin="round">
    {bild.dahinter.map((u, i) => <path key={i} data-teil={`dahinter-${u.art}`} d={d(u.punkte, !u.linie)} fill={u.linie || u.art === 'gelaender' ? 'none' : 'hsl(var(--card))'} />)}
  </g>;
}

export function SchnittBild({ bild, P, m, fein }: { bild: Schnittbild; P: (t: number, z: number) => Punkt; m: number; fein: number }) {
  const zug = (p: Punkt[]) => p.map(q => P(q[0], q[1]).map(r2).join(',')).join('L'), saum = 0.025 * m;
  const gruppe = (s: ReturnType<typeof strichVon>) => bild.teile.filter(t => strichVon(t.art) === s);
  const flaeche = (t: SchnittTeil, i: number, farbe: string, strich = saum) => (
    <path key={i} data-teil={NAME[t.art] ?? t.art} data-geschoss={t.geschoss} data-tragend={t.art === 'wand' ? 'nein' : t.art.endsWith('wand') ? 'ja' : undefined} d={`M${zug(ecken(t))}Z`} fill={farbe} stroke={farbe} strokeWidth={strich} strokeLinejoin="miter" />
  );
  // Ein schmales Stück als eine Linie in seiner Mitte: Glas und Geländer behalten auf jedem Massstab ihre Strichstärke.
  const linie = (t: SchnittTeil, i: number) => {
    const steil = t.t1 - t.t0 < 0.12, a: Punkt = steil ? [(t.t0 + t.t1) / 2, (t.u0 + t.u1) / 2] : [t.t0, (t.u0 + t.o0) / 2], b: Punkt = steil ? [(t.t0 + t.t1) / 2, (t.o0 + t.o1) / 2] : [t.t1, (t.u1 + t.o1) / 2], [A, B] = [P(...a), P(...b)];
    return <g key={i} data-teil={t.art} data-von={t.von}><line x1={r2(A[0])} y1={r2(A[1])} x2={r2(B[0])} y2={r2(B[1])} stroke="currentColor" strokeWidth={t.art === 'gelaender' ? 2.2 * fein : 1.4 * fein} />{t.art === 'gelaender' && steil && <circle cx={r2(B[0])} cy={r2(B[1])} r={1.8 * fein} fill="currentColor" stroke="none" />}</g>;
  };
  return (
    <>
      <g data-teil="raeume">{gruppe('raum').map((t, i) => flaeche(t, i, 'hsl(var(--card))', 3 * saum))}</g>
      <g data-teil="innen" fill="none" stroke="hsl(var(--foreground) / 0.45)" strokeWidth={fein} strokeLinejoin="round">
        {bild.innen.map((u, i) => <path key={i} data-lauf={u.art === 'lauf' && u.punkte.length > 2 ? 'ansicht' : undefined} data-teil={`innen-${u.art}`} d={`M${zug(u.punkte)}${u.linie ? '' : 'Z'}`} />)}
      </g>
      {gruppe('belag').map((t, i) => <path key={`b${i}`} data-teil={t.art} d={`M${zug(ecken(t))}Z`} fill="hsl(var(--foreground) / 0.25)" stroke="currentColor" strokeWidth={fein} />)}
      {/* Die Deckkraft auf der Gruppe: wo zwei Stücke sich berühren, bliebe sonst eine dunkle Naht. */}
      <g data-teil="leicht" opacity={0.5}>{gruppe('grau').map((t, i) => flaeche(t, i, 'currentColor'))}</g>
      <g data-teil="geschnitten">{gruppe('schwarz').map((t, i) => flaeche(t, i, 'currentColor'))}</g>
      <g data-teil="linien">{gruppe('duenn').map(linie)}</g>
    </>
  );
}
