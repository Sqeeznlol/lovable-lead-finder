/**
 * Der Fassadenschnitt 1:20 (Lücke 6, docs/smart-architekt.md; architekt-wissen «Aus echten Plänen», Darstellung 12:
 * ab 1:50 Baustoff-Schraffuren mit Legende, Beleg BP100 S. 21-27): ein Geschoss hoch vom Untergeschoss gegen Erdreich
 * über die Decke und die Aussenwand bis zum Flachdach mit Dachrand. Gezeichnet als Rechtecke je Schicht.
 *
 * Koordinaten: x quer zur Fassade, 0 = Innenkante der Aussenwand, aussen positiv; z über dem fertigen Boden des EG.
 * Das Gelände liegt 0.30 m unter dem Boden (Sockel, wie in den Ansichten).
 */
import { baustoff, DACH, DECKE, ERDREICH, SCHRAFFUR, type Aufbau, type Baustoff, type Wandaufbau } from './wand';

export interface SchnittSchicht { x0: number; x1: number; z0: number; z1: number; stoff: Baustoff; name: string; teil: 'wand' | 'decke' | 'dach' | 'erdreich' | 'boden' }
export interface Fassadenschnitt { schichten: SchnittSchicht[]; legende: { stoff: Baustoff; name: string }[]; aufbauten: { titel: string; schichten: { name: string; dicke: number }[] }[]; rahmen: [number, number, number, number]; gelaende: number }

const INNEN = 1.1, UG = 1.4, AUSSEN = 0.7, GELAENDE = -0.3;

export function fassadenschnitt(w: Wandaufbau, geschosshoehe: number): Fassadenschnitt {
  const s: SchnittSchicht[] = [];
  const decke = DECKE.schichten.reduce((a, x) => a + x.dicke, 0);
  // Decke über dem Untergeschoss: von oben (z = 0) nach unten, nach innen bis zum Rand des Bildes.
  const stapel = (a: Aufbau, zOben: number, x0: number, x1: number, teil: SchnittSchicht['teil']) => {
    let z = zOben;
    for (const l of a.schichten) { s.push({ x0, x1, z0: z - l.dicke, z1: z, stoff: baustoff(l.name), name: l.name, teil }); z -= l.dicke; }
    return z;
  };
  const tragend = w.schichten.find(l => /beton|backstein/i.test(l.name))!;
  const vorTragend = w.schichten.slice(0, w.schichten.indexOf(tragend)).reduce((a, l) => a + l.dicke, 0);
  // Wand gegen Erdreich: Beton bündig mit der tragenden Schicht der Aussenwand, aussen Abdichtung und Dämmung.
  let x = vorTragend;
  for (const l of ERDREICH.schichten) { s.push({ x0: x, x1: x + l.dicke, z0: -decke - UG, z1: -decke, stoff: baustoff(l.name), name: l.name, teil: 'erdreich' }); x += l.dicke; }
  const xErde = x;
  stapel(DECKE, 0, -INNEN, vorTragend, 'decke');
  // Die Decke liegt auf: Beton über die Wand des Untergeschosses bis zur tragenden Schicht.
  // Aussenwand: von innen nach aussen über die ganze Geschosshöhe, unten bis auf die Decke.
  x = 0;
  for (const l of w.schichten) {
    const z0 = l.name === tragend.name ? -decke : Math.max(-decke, 0);
    s.push({ x0: x, x1: x + l.dicke, z0: l.aussen || /wolle|dämm|putz/i.test(l.name) && x >= vorTragend ? GELAENDE + 0.05 : z0, z1: geschosshoehe + 0.1, stoff: baustoff(l.name), name: l.name, teil: 'wand' });
    x += l.dicke;
  }
  const xAussen = x;
  // Flachdach: auf der Decke über dem Geschoss, bis zur Innenkante der Dämmung; Dachrand darüber.
  const dachUnten = geschosshoehe - decke;
  let z = dachUnten;
  for (const l of [...DACH.schichten].reverse()) { s.push({ x0: -INNEN, x1: vorTragend + tragend.dicke, z0: z, z1: z + l.dicke, stoff: baustoff(l.name), name: l.name, teil: 'dach' }); z += l.dicke; }
  // Die Wand reicht als Dachrand 0.10 m über das Substrat.
  // Innen bis unter die Dachdecke (Innenputz, tragende Schicht), aussen als Dachrand bis 0.10 m über das Substrat.
  for (const l of s.filter(q => q.teil === 'wand')) l.z1 = l.x0 < vorTragend + tragend.dicke - 1e-9 ? dachUnten : z + 0.1;
  // Boden im Untergeschoss und Erdreich aussen bis zum Gelände.
  s.push({ x0: xErde, x1: xAussen + AUSSEN, z0: -decke - UG, z1: GELAENDE, stoff: 'erdreich', name: 'Erdreich', teil: 'erdreich' });
  const stoffe = [...new Set(s.map(q => q.stoff))];
  const xs = s.flatMap(q => [q.x0, q.x1]), zs = s.flatMap(q => [q.z0, q.z1]);
  return {
    schichten: s, legende: stoffe.map(st => ({ stoff: st, name: SCHRAFFUR[st].name })),
    aufbauten: [
      { titel: w.name, schichten: w.schichten.map(l => ({ name: l.name, dicke: l.dicke })) },
      { titel: DECKE.name, schichten: DECKE.schichten.map(l => ({ name: l.name, dicke: l.dicke })) },
      { titel: DACH.name, schichten: DACH.schichten.map(l => ({ name: l.name, dicke: l.dicke })) },
      { titel: ERDREICH.name, schichten: ERDREICH.schichten.map(l => ({ name: l.name, dicke: l.dicke })) },
    ],
    rahmen: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)], gelaende: GELAENDE,
  };
}
