/**
 * Bemassung im Grundriss wie im Werkplan (Lücke 8; architekt-wissen «Aus echten Plänen»): Aussenkette, Innenkette quer
 * durch Wände und Räume, Kette der Öffnungen an jeder Fassade, Masse im Format «2.49⁵» (halbe Zentimeter hochgestellt),
 * Bodenkote «FB +x.xx» und die Eingangskote in m ü. M.
 */
import { DECKE } from './wand';
import type { Grundriss, Haus, Rechteck, Seite } from './typen';

/** «2.49⁵»: Meter mit zwei Stellen, ein halber Zentimeter als hochgestellte 5. */
export function massText(m: number): string {
  const halbe = Math.round(m * 200);
  const cm = Math.floor(halbe / 2), halb = halbe % 2 === 1;
  return `${(cm / 100).toFixed(2)}${halb ? '⁵' : ''}`;
}

const sauber = (xs: number[]) => xs.sort((a, b) => a - b).filter((x, i, a) => i === 0 || x - a[i - 1] > 0.004);
const teileAlle = (g: Grundriss): Rechteck[] => [...g.kerne.flatMap(c => [...c.treppenhaus.teile, ...(c.lift?.teile ?? []), ...c.nebenraeume.flatMap(r => r.teile)]), ...g.wohnungen.flatMap(w => w.raeume.flatMap(r => r.teile)), ...g.frei.flatMap(r => r.teile)];

/**
 * Die Innenkette: wo eine Linie quer durch das Geschoss Raumkanten kreuzt. `achse` 'x': entlang der Länge bei y = `bei`;
 * 'y': entlang der Tiefe bei x = `bei`. Aussen beginnt und endet sie an der Fassade.
 */
export function innenkette(g: Grundriss, achse: 'x' | 'y', bei: number, haus: Haus): number[] {
  const ende = achse === 'x' ? haus.koerper.laenge : haus.koerper.tiefe;
  const t = teileAlle(g).filter(r => (achse === 'x' ? r.y0 < bei && r.y1 > bei : r.x0 < bei && r.x1 > bei));
  const innen = t.flatMap(r => (achse === 'x' ? [r.x0, r.x1] : [r.y0, r.y1]));
  const band = achse === 'x' ? [g.band.x0, g.band.x1] : [g.band.y0, g.band.y1];
  // Aussen: die Fassade, eine Wanddicke vor dem Band (in x hat kein Geschoss einen Rücksprung: g.band.x0 ist die Wand);
  // im zurückversetzten Attika die Fassade des Attikas.
  const w = g.band.x0;
  // Auf den Millimeter gerundet darf das Ende einen halben darüber liegen: sonst fehlte der Kette an einem Haus von 36.5576 m die Aussenwand.
  return sauber([band[0] - w, band[1] + w, ...innen].map(x => Math.round(x * 1000) / 1000)).filter(x => x >= -0.001 && x <= ende + 0.001);
}

/** Die Kette der Öffnungen an einer Fassade: Ecken und Fensterkanten entlang der Fassade, in der Achse x oder y. */
export function oeffnungskette(g: Grundriss, seite: Seite, haus: Haus): number[] {
  const laengs = seite === 'vorn' || seite === 'hinten';
  const raeume = [...g.kerne.map(c => c.treppenhaus), ...g.wohnungen.flatMap(w => w.raeume)];
  const f = raeume.flatMap(r => r.fenster).filter(x => x.seite === seite).flatMap(x => (laengs ? [x.a[0], x.b[0]] : [x.a[1], x.b[1]]));
  const l = raeume.filter(r => r.art === 'loggia' && r.offen?.includes(seite)).flatMap(r => (laengs ? [r.teile[0].x0, r.teile[0].x1] : [r.teile[0].y0, r.teile[0].y1]));
  const ende = laengs ? haus.koerper.laenge : haus.koerper.tiefe;
  return sauber([0, ende, ...f, ...l].map(x => Math.round(x * 1000) / 1000));
}

/** Bodenkote: fertiger Boden relativ zum EG («FB ±0.00», «FB +3.00»), im EG dazu Eingangskote in m ü. M. */
export function bodenkote(g: Grundriss, haus: Haus): { fb: string; absolut: string | null; rohbau: string } {
  const eg = haus.koerper.geschosse.find(x => x.name === 'Erdgeschoss') ?? haus.koerper.geschosse[0];
  const d = g.geschoss.von - eg.von;
  const rel = (x: number) => (Math.abs(x) < 0.005 ? '±0.00' : `${x > 0 ? '+' : '−'}${Math.abs(x).toFixed(2)}`);
  const belag = DECKE.schichten.slice(0, 3).reduce((s, x) => s + x.dicke, 0);
  const absolut = haus.koerper.kote == null ? null : `${(haus.koerper.kote + g.geschoss.von).toFixed(2)} m ü. M.`;
  return { fb: `FB ${rel(d)}`, absolut, rohbau: `OK Rohdecke ${rel(d - belag)}` };
}

/** Eine Beschriftung der Kette: Glied `i` (von punkte[i] bis punkte[i+1]), Text, Mitte in Metern, Reihe (0 über der Linie, 1 und 2 darunter). */
export interface KettenText { i: number; text: string; mitte: number; reihe: 0 | 1 | 2; breite: number }

/**
 * Jedes Glied einer Kette bekommt seine Zahl (Jury 19. Dezember: «2.00 + 0.65 + … = 15.11 m statt 16.00 m», weil die
 * Zahlen schmaler Glieder wie Wände fehlten; eine Kette, die nicht aufgeht, ist im Büro ein Abgabestopp). Passt eine
 * Zahl nicht über ihr Glied oder stiesse sie an die Nachbarin, rückt sie unter die Linie, notfalls eine Reihe tiefer.
 * `k`: Bildpunkte je Meter, `zeichen`: Breite eines Zeichens in Bildpunkten. Auf einer Reihe überlappt nichts.
 */
export function kettenTexte(punkte: number[], k: number, zeichen: number): KettenText[] {
  const belegt: [number, number][][] = [[], [], []];
  const frei = (r: number, a: number, b: number) => belegt[r].every(([x, y]) => b + 2 <= x || a >= y + 2);
  const out: KettenText[] = [];
  for (let i = 0; i + 1 < punkte.length; i++) {
    const mass = punkte[i + 1] - punkte[i], text = massText(mass), mitte = (punkte[i] + punkte[i + 1]) / 2;
    const breite = text.length * zeichen * 0.9, a = mitte * k - breite / 2, b = mitte * k + breite / 2;
    const passt = breite <= mass * k - 2;
    // Hat keine Reihe Platz (mehrere dünne Wände nebeneinander), rückt die Zahl nach rechts, wo sie am wenigsten weit muss.
    const ende = (r: 1 | 2) => Math.max(a, ...belegt[r].map(x => x[1] + 2));
    const reihe: 0 | 1 | 2 = passt && frei(0, a, b) ? 0 : frei(1, a, b) ? 1 : frei(2, a, b) ? 2 : frei(0, a, b) ? 0 : ende(1) <= ende(2) ? 1 : 2;
    const um = reihe && !frei(reihe, a, b) ? ende(reihe) - a : 0;
    belegt[reihe].push([a + um, b + um]);
    out.push({ i, text, mitte: mitte + um / k, reihe, breite });
  }
  return out;
}

/** Wert einer Kettenzahl in Metern («2.49⁵» → 2.495). */
export const massWert = (t: string) => Number(t.replace('⁵', '')) + (t.endsWith('⁵') ? 0.005 : 0);
