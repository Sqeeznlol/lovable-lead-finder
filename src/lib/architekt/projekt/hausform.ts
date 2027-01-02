/**
 * Die Hausform aus der Umgebung (24. Dezember, Julian: «wieso sehen unsere
 * Häuser immer genau gleich langweilig aus wie ein Block? ... schau auf der
 * 3D-Karte, wie andere Gebäudehüllen aussehen ... und baue das nach»).
 *
 * Grundlage ist die gemessene Umgebung (`umgebung.ts`, swissBUILDINGS3D 3.0
 * und GWR): welche Dachform die Hauptbauten tragen, wie steil, wie lang und
 * tief sie sind, ob die Firste dem Hang oder der Strasse folgen. Daraus folgt
 * eine Form für die neuen Häuser. Jede Wahl ist eine Annahme mit Satz: die
 * Dachform ist nirgends amtlich geführt, sondern aus den Dachflächen geschätzt.
 *
 * Das Recht bleibt Grenze: die Höhen und Abstände rechnet die Volumenstudie,
 * hier wird nur gewählt, wie das Volumen oben abschliesst. Wo die Bauordnung
 * Dachgeschosse statt Attika kennt (Kernzone Stäfa, Art. 8 Abs. 2 BZO: «die
 * ortsübliche Dachform»), ersetzt das Schrägdach das Attika.
 */
import type { Baurecht } from '../typen';
import type { Umgebung } from '../umgebung';

export type DachWahl = 'flach' | 'sattel' | 'walm';

export interface Hausform {
  dach: DachWahl;
  /** Neigung in Grad (Median der Nachbarn, auf 5° gerundet, 25 bis 45°); null bei flach. */
  neigung: number | null;
  /** Wem der First folgt: der Hangfalllinie, der Strasse oder (ohne Mehrheit) der Längsseite. */
  first: 'hang' | 'strasse' | 'laengs';
  /** Länge und Tiefe der Nachbarn (Median), als Rahmen für das Haus. */
  laenge: number | null;
  tiefe: number | null;
  /** Ein Satz mit Zahl, warum diese Form. */
  satz: string;
  annahme: true;
  /** Anteil der Walmdächer unter den geneigten Dächern der Nachbarn (0 bis 1); ohne Messung 0. */
  walmAnteil?: number;
  /** Aus gemessenen Nachbarn gewählt (nicht die Vorgabe ohne Messung). */
  gemessen?: boolean;
}

const r5 = (x: number) => Math.round(x / 5) * 5;

/**
 * `kern`: Kernzone (Dachgeschoss statt Attika). Ohne Umgebung gilt in der Kernzone das Satteldach 40° als Annahme,
 * sonst das Flachdach wie bisher.
 */
export function hausformAusUmgebung(u: Umgebung | null | undefined, kern = false): Hausform {
  if (!u || u.hauptbauten < 3) {
    const warum = u ? `im Umkreis von ${Math.round(u.radius)} m stehen nur ${u.hauptbauten} Häuser, zu wenige für eine ortsübliche Dachform` : 'die Dächer der Nachbarn sind nicht gemessen';
    return kern
      ? { dach: 'sattel', neigung: 40, first: 'laengs', laenge: null, tiefe: null, annahme: true, satz: `Kernzone: Satteldach 40° als ortsübliche Dachform (Annahme, ${warum}).` }
      : { dach: 'flach', neigung: null, first: 'laengs', laenge: null, tiefe: null, annahme: true, satz: `Flachdach mit Attika: ${warum}.` };
  }
  const d = u.dachformen;
  const geneigt = d.Satteldach + d.Walmdach + d.Pultdach;
  const gezaehlt = geneigt + d.Flachdach;
  const neigung = u.neigung == null ? 35 : Math.min(45, Math.max(25, r5(u.neigung)));
  // Mehrheit der eindeutig geneigten gegen die flachen Dächer; «gemischt» zählt nicht. In der Kernzone gilt das
  // Schrägdach auch ohne Mehrheit (Dachgeschoss statt Attika).
  const schraeg = kern || geneigt > d.Flachdach;
  const firstRegel = (() => {
    const h = u.firstZumHang, s = u.firstZurStrasse;
    // Mehrheit heisst mehr als die Hälfte aller Firste (Kloten: 2 von 16 parallel zur Strasse ist keine Regel).
    if (h && h.anzahl >= 3 && 2 * h.parallel > h.anzahl) return { first: 'hang' as const, text: `First parallel zum Hang wie ${h.parallel} von ${h.anzahl} Firsten` };
    if (s && s.anzahl >= 3 && 2 * s.parallel > s.anzahl) return { first: 'strasse' as const, text: `First parallel zur Strasse wie ${s.parallel} von ${s.anzahl} Firsten` };
    if (h && h.anzahl >= 3) return { first: 'laengs' as const, text: `Firste zum Hang gemischt (${h.parallel} parallel, ${h.quer} quer von ${h.anzahl}), First längs des Hauses` };
    if (s && s.anzahl >= 3) return { first: 'laengs' as const, text: `Firste zur Strasse gemischt (${s.parallel} parallel, ${s.quer} quer von ${s.anzahl}), First längs des Hauses` };
    return { first: 'laengs' as const, text: 'First längs des Hauses' };
  })();
  const masse = u.laenge && u.tiefe ? `; Nachbarn im Mittel ${u.laenge.toFixed(1)} × ${u.tiefe.toFixed(1)} m, First ${u.firsthoehe?.toFixed(1) ?? '–'} m über Gelände` : '';
  if (!schraeg) {
    return { dach: 'flach', neigung: null, first: firstRegel.first, laenge: u.laenge, tiefe: u.tiefe, annahme: true, gemessen: true,
      // Gleichstand (Lachen: 7 flache gegen 7 geneigte) ist keine Mehrheit für das Schrägdach: der Satz sagt beides.
      satz: `Flachdach mit Attika: ${d.Flachdach} flache gegen ${geneigt} geneigte Dächer unter ${gezaehlt} Nachbarn mit klarer Dachform (Satteldach ${d.Satteldach}, Walmdach ${d.Walmdach}, Pultdach ${d.Pultdach}), ${geneigt === d.Flachdach ? 'Gleichstand' : 'Mehrheit flach'}, also keine Mehrheit für ein Schrägdach${masse} (Annahme aus swissBUILDINGS3D, Dachform geschätzt).` };
  }
  const dach: DachWahl = d.Walmdach > d.Satteldach ? 'walm' : 'sattel';
  const walmAnteil = geneigt > 0 ? d.Walmdach / geneigt : 0;
  const name = dach === 'walm' ? 'Walmdach' : 'Satteldach';
  const zahl = dach === 'walm' ? d.Walmdach : d.Satteldach;
  const vor = kern && geneigt <= d.Flachdach ? 'Kernzone, ortsübliche Dachform (Annahme, bis die Kernzonenvorschrift der Gemeinde gelesen ist): ' : '';
  return { dach, neigung, first: firstRegel.first, laenge: u.laenge, tiefe: u.tiefe, annahme: true, gemessen: true, walmAnteil,
    satz: `${vor}Dach wie ${zahl} von ${gezaehlt} Nachbarn mit klarer Dachform (Satteldach ${d.Satteldach}, Walmdach ${d.Walmdach}, Pultdach ${d.Pultdach}, Flachdach ${d.Flachdach}): ${name} ${neigung}°, ${firstRegel.text}${masse}; kein Attika unter dem Schrägdach (Annahme aus swissBUILDINGS3D, Dachform geschätzt).` };
}

/**
 * Dach je Haus: im Walmdach-Quartier das Walmdach; sonst das Satteldach der Nachbarn, und ein gedrungenes Haus (Länge
 * unter 1.6 × Tiefe) das Walmdach nur, wo es unter den Nachbarn Walmdächer gibt (mindestens ein Viertel der geneigten,
 * Annahme). Vorher bekam jedes gedrungene Haus ein Walmdach, damit die Varianten verschieden aussehen; in Kloten stand
 * so ein Walmdach unter dem Satz «Satteldach wie 14 von 20 Nachbarn» (24. Dezember, Walmdach 0). Seit den Figuren
 * (figuren.ts) unterscheiden sich die Varianten in der Form, nicht im Dach.
 */
export const WALM_AB_ANTEIL = 0.25;
export function dachFuerHaus(f: Hausform, laenge: number, tiefe: number): DachWahl {
  if (f.dach === 'flach') return 'flach';
  if (f.dach === 'walm') return 'walm';
  return laenge < 1.6 * tiefe && (f.walmAnteil ?? 0) >= WALM_AB_ANTEIL ? 'walm' : 'sattel';
}

/**
 * Die Neigung, mit der das Dach unter seinem First bleibt: höchstens die der Bauordnung (Maur Art. 39), und über `spanne` Metern Tiefe höchstens so
 * steil, dass der First nicht über die zulässige Höhe steigt (elfte Abnahme: 45° über 15 m gaben in Zürich 7.50 statt 7 m über der Traufe). Auf
 * ganze Grad abgerundet.
 */
export function neigungNachRecht(neigung: number, spanne: number, recht?: Partial<Pick<Baurecht, 'dachhoehe' | 'dachneigung'>> | null): number {
  const first = recht?.dachhoehe?.name === 'Firsthöhe' ? recht.dachhoehe.wert : Infinity, steil = Math.min(neigung, recht?.dachneigung?.wert ?? Infinity);
  return (spanne / 2) * Math.tan((steil * Math.PI) / 180) <= first + 1e-9 ? steil : Math.floor((Math.atan((2 * first) / spanne) * 180) / Math.PI + 1e-9);
}
