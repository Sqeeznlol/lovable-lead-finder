import type { Baukoerper, Baurecht, Geschoss } from '@/lib/architekt/typen';
import { geschossTiefe } from '@/components/architekt/plan';

/**
 * Der Schnitt quer durch ein Haus der Studie: die Geschosse übereinander,
 * das Attika zurückversetzt, das Untergeschoss unter der Bodenlinie, rechts
 * die Höhenkoten ab Erdgeschossboden und gestrichelt die Höhe, die die
 * Zone zulässt.
 *
 * Gezeichnet in festen Einheiten von 340 Breite: das Bild ist klein und
 * steht in einer Spalte, die Schrift bleibt so auf jedem Gerät lesbar.
 */
const BREITE = 340;
const LINKS = 14;
/** Platz rechts für die Koten. */
const RECHTS = 76;

const kote = (n: number) => (Math.abs(n) < 0.005 ? '±0.00' : `${n > 0 ? '+' : '−'}${Math.abs(n).toFixed(2)}`);
const de = (n: number) => n.toLocaleString('de-CH', { maximumFractionDigits: 1 });
const KURZ = (g: Geschoss) => (g.art === 'attika' ? 'Attika' : g.art === 'unter' ? 'UG' : g.name === 'Erdgeschoss' ? 'EG' : g.name.replace('Obergeschoss', 'OG'));

export function Schnitt({ koerper, hoehe }: {
  koerper: Baukoerper;
  /** Die zulässige Höhe der Fassade laut Zone; null: die Zone nennt keine. */
  hoehe: Baurecht['hoehe'];
}) {
  const geschosse = koerper.geschosse;
  if (!geschosse.length) return null;
  const tiefe = koerper.tiefe;
  // Bildpunkte je Meter: das Haus mit vier Metern Luft in die Breite, die neben den Koten bleibt.
  const k = Math.min((BREITE - LINKS - RECHTS) / (tiefe + 4), 16);
  // Über der Linie der zulässigen Höhe bleibt Platz für ihre Beschriftung, auch wenn sie zwei Zeilen braucht.
  const oben = Math.max(Math.max(...geschosse.map(g => g.bis)) + 1, (hoehe?.wert ?? 0) + 34 / k);
  const unten = Math.min(...geschosse.map(g => g.von), 0) - 1;
  const H = (oben - unten) * k;
  // Links drei Meter Luft, rechts einer: links steht die Beschriftung der Höhe.
  const mitte = LINKS + (3 + tiefe / 2) * k;
  const y = (m: number) => (oben - m) * k;
  const rechts = LINKS + (tiefe + 4) * k;
  // Die Linie der Höhe quert meist das Attika: ihre Beschriftung steht links davon, auf einer Zeile, wo sie Platz hat, sonst auf zweien.
  const text = hoehe ? `${hoehe.name} ${de(hoehe.wert)} m` : '';
  const imWeg = hoehe ? Math.max(0, ...geschosse.filter(g => g.bis > hoehe.wert - 0.01 && g.von < hoehe.wert + 30 / k).map(g => geschossTiefe(g) || tiefe)) : 0;
  const eineZeile = !imWeg || mitte - (imWeg * k) / 2 - 6 >= text.length * 5.8;
  const koten = [...new Set(geschosse.flatMap(g => [g.von, g.bis]).map(n => Math.round(n * 100) / 100))].sort((a, b) => a - b);

  return (
    <figure className="space-y-2">
      <svg role="img" aria-label="Schnitt quer durch das Haus mit Höhenkoten" viewBox={`0 0 ${BREITE} ${Math.round(H)}`} className="block w-full max-w-[420px]">
        {/* Der Boden: was darunter liegt, ist im Erdreich. */}
        <rect data-teil="erdreich" x={0} y={y(0)} width={rechts} height={Math.max(0, H - y(0))} className="fill-foreground/[0.06]" />
        {geschosse.map(g => {
          const t = geschossTiefe(g) || tiefe;
          return (
            <g key={g.name} data-teil={g.art}>
              <rect x={mitte - (t * k) / 2} y={y(g.bis)} width={t * k} height={(g.bis - g.von) * k}
                    className={`stroke-foreground ${g.art === 'attika' ? 'fill-foreground/30' : g.art === 'unter' ? 'fill-card' : 'fill-foreground/[0.14]'}`} strokeWidth={1} />
              {(g.bis - g.von) * k >= 15 && t * k >= 44 && (
                <text x={mitte} y={y((g.von + g.bis) / 2)} fontSize={11} textAnchor="middle" dominantBaseline="central" className="fill-foreground">{KURZ(g)}</text>
              )}
            </g>
          );
        })}
        <line data-teil="boden" x1={0} y1={y(0)} x2={rechts} y2={y(0)} className="stroke-foreground" strokeWidth={1.5} />
        {hoehe && (
          <g data-teil="hoehe">
            <line x1={0} y1={y(hoehe.wert)} x2={rechts} y2={y(hoehe.wert)} className="stroke-accent" strokeWidth={1} strokeDasharray="5 4" />
            <text data-zeilen={eineZeile ? 1 : 2} x={2} y={y(hoehe.wert) - 7} fontSize={11} className="fill-accent">
              {eineZeile ? text : <><tspan x={2} dy={-13}>{hoehe.name}</tspan><tspan x={2} dy={13}>{de(hoehe.wert)} m</tspan></>}
            </text>
          </g>
        )}
        {koten.map(n => (
          <g key={n} data-teil="kote">
            <line x1={rechts + 2} y1={y(n)} x2={rechts + 10} y2={y(n)} className="stroke-foreground/50" strokeWidth={1} />
            <text x={rechts + 14} y={y(n)} fontSize={11} dominantBaseline="central" className="fill-muted-foreground tabular-nums">{kote(n)}</text>
          </g>
        ))}
      </svg>
      <figcaption className="text-xs text-muted-foreground">
        Schnitt quer durch das Haus, {de(tiefe)} m tief. Koten in Metern ab Erdgeschossboden
        {koerper.kote != null ? ` (${koerper.kote.toLocaleString('de-CH', { maximumFractionDigits: 1 })} m ü. M., Gelände eben angenommen)` : ''}.
      </figcaption>
    </figure>
  );
}
