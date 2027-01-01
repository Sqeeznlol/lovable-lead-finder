/**
 * Die Ort-Tafel in kurz (19. Dezember, Julian zum gedruckten Auitekt aus Lachen: «0 Struktur»): dort standen je Haus
 * zwei fast gleiche Sätze, 16 Absätze für acht Häuser. Sätze, die sich nur in den Zahlen unterscheiden, stehen einmal
 * mit allen Häusern («W2, Haus A bis G: …»); die Zahlen je Haus bleiben als kleine Tabelle.
 */
export interface SetzungZeile { haeuser: string; text: string; zahlen: { haus: string; werte: string[] }[] }

const KOPF = /^((?:[\wÄÖÜäöü]+\d*, )?(?:(?:Haus|Flügel) [A-Z]|Das Haus)): (.*)$/s;
const ZAHL = /\d+(?:[.,']\d+)*\s?%?/g;

function haeuserText(namen: string[]): string {
  // «W2, Haus A», «W2, Haus B» … → «W2, Haus A bis C»; gemischte Zonen bleiben aufgezählt.
  const teile = namen.map(n => n.match(/^(.*Haus )([A-Z])$/));
  if (namen.length > 2 && teile.every(t => t && t[1] === teile[0]![1])) {
    const b = teile.map(t => t![2].charCodeAt(0));
    if (b.every((x, i) => i === 0 || x === b[i - 1] + 1)) return `${teile[0]![1]}${teile[0]![2]} bis ${teile[teile.length - 1]![2]}`;
  }
  return namen.length > 1 ? `${namen.slice(0, -1).join(', ')} und ${namen[namen.length - 1]}` : namen[0];
}

export function setzungKurz(zeilen: string[]): { allgemein: string[]; gruppen: SetzungZeile[] } {
  const allgemein: string[] = [];
  const nachMuster = new Map<string, { namen: string[]; text: string; zahlen: { haus: string; werte: string[] }[] }>();
  for (const z of zeilen) {
    const m = z.match(KOPF);
    if (!m) { allgemein.push(z); continue; }
    const [, haus, rest] = m;
    const muster = rest.replace(ZAHL, '#');
    const g = nachMuster.get(muster) ?? { namen: [], text: rest, zahlen: [] };
    g.namen.push(haus);
    g.zahlen.push({ haus, werte: rest.match(ZAHL) ?? [] });
    nachMuster.set(muster, g);
  }
  const gruppen = [...nachMuster.values()].map(g => {
    // Nur die Zahlen, die von Haus zu Haus wechseln, werden zu «…» und stehen je Haus in der Tabelle.
    const wechselt = (g.zahlen[0]?.werte ?? []).map((_, j) => g.zahlen.some(x => x.werte[j] !== g.zahlen[0].werte[j]));
    let j = 0;
    const text = g.text.replace(ZAHL, z => (wechselt[j++] ? '…' : z));
    const zahlen = wechselt.some(Boolean) ? g.zahlen.map(x => ({ haus: x.haus, werte: x.werte.filter((_, k) => wechselt[k]) })) : [];
    return { haeuser: haeuserText(g.namen), text, zahlen };
  });
  return { allgemein, gruppen };
}
