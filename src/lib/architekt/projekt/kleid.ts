/**
 * Das Kleid eines Hauses: seine Oberfläche, nicht seine Wand. Dicke, Aufbau und U-Wert bleiben die der Aussenwand des Projekts
 * (wand.ts), darum ändert ein Kleid weder Flächen noch Abstände. Stoff und Farbe sind erfunden: wo sie gezeigt werden, steht Annahme.
 *
 * Bis zum 1. Januar 2027 trug jedes verputzte Haus dasselbe Creme und dasselbe rote Dach (Julian: «warum sehen alle Häuser immer genau
 * gleich langweilig aus wie ein Block»). Seither wählt jede Parzelle aus einer kleinen Reihe je Wandart, in der Wand, Sockel, Rahmen,
 * Geländer und Dach aufeinander abgestimmt sind. Gewählt wird aus der Form des Grundstücks, nie aus dem Zufall: dieselbe Parzelle bekommt
 * immer dasselbe Kleid, in jeder Variante. In der Kernzone nur helle Töne und naturrote Ziegel.
 *
 * Ansicht, Axonometrie, 3D-Modell, Planset und Bericht lesen die Farben nur hier.
 */
import type { Flaeche } from '@/lib/architekt/geometrie';
import { WANDAUFBAUTEN, wandDicke, type WandArt } from './wand';
import type { Haus } from './typen';

/** Rot, Grün, Blau von 0 bis 255: so lesen es Bildschirm, Druck und 3D-Modell. */
export type Ton = readonly [number, number, number];
export interface Toene {
  wand: Ton;
  /** Das Erdgeschoss, wo es ein Sockelgeschoss ist, und der Sockel über dem Gelände. */
  basis: Ton; sockel: Ton;
  /** Fensterrahmen mit Storenblende, und das Feld zwischen den Fenstern des Treppenhauses. */
  rahmen: Ton; feld: Ton;
  /** Die Wände in Loggia und Dacheinschnitt. */
  loggia: Ton;
  gelaender: Ton; tuer: Ton; dach: Ton; blech: Ton;
}
export interface Kleid {
  /** Der Stoff, den die Zeichnungen zeigen; er darf von der Aussenwand des Projekts abweichen. */
  stoff: WandArt;
  /** Wie es aussieht, als Satzteil. */
  name: string;
  toene: Toene;
  /** Ab drei Vollgeschossen ist das Erdgeschoss abgesetzt: eigener Ton, darüber ein Gesims. */
  sockelgeschoss: boolean;
  /** Auch in den Zimmern Fenster bis zum Boden, mit Geländer; sonst Lochfenster mit Brüstung (fassadenordnung.ts). */
  zimmerRaumhoch?: true;
  /** Was zwischen den Fenstern liegt (zier.ts); fehlt: nichts. */
  bild?: Fassadenbild;
  /** Warum dieses Motiv, als Satzteil. */
  bildSatz?: string;
}
export type Fassadenbild = 'laden' | 'fasche' | 'saeule' | 'band' | 'ruhig';
/** Das Motiv einer Fassade aus Dach, Höhe und Länge des Hauses, mit dem Grund (zier.ts). `laenge`: die ganze Figur. */
export function fassadenbild(o: { schraeg: boolean; voll: number; laenge: number; tiefe: number; stoff: WandArt }): { bild: Fassadenbild; satz: string } {
  if (o.schraeg && o.voll <= 2) return { bild: 'laden', satz: 'Schiebeläden an den besonnten Seiten, weil das Haus niedrig ist und ein Schrägdach trägt' };
  if (!o.schraeg && o.voll <= 2) return { bild: 'band', satz: 'Fenster zu Bändern verbunden, weil das Haus niedrig ist und ein Flachdach trägt' };
  if (Math.max(o.laenge, o.tiefe) <= 1.3 * Math.min(o.laenge, o.tiefe)) return { bild: 'saeule', satz: 'Fenster zu senkrechten Streifen verbunden, weil das Haus höher wirkt als lang' };
  if (o.schraeg && o.stoff !== 'holz') return { bild: 'fasche', satz: 'Fenster mit Einfassung, wie am Stadthaus mit Schrägdach' };
  return { bild: 'band', satz: 'Fenster zu Bändern verbunden, weil das Haus lang ist' };
}
export const KLEID_QUELLE = { art: 'Annahme' as const, text: 'Annahme: Farbe und Oberfläche der Fassade sind ein Vorschlag, je Grundstück aus einer abgestimmten Reihe' };

const EICHE: Ton = [150, 110, 74], BRONZE: Ton = [82, 70, 60], ANTHRAZIT: Ton = [66, 67, 70], LAERCHE: Ton = [190, 150, 108];
const ROT: Ton = [158, 92, 70], ROTBRAUN: Ton = [134, 84, 68], ERDBRAUN: Ton = [110, 90, 80], GRAU: Ton = [96, 94, 94];
type Reihe = { name: string; toene: Toene; /** Auch im Dorfkern: hell, mit roten Ziegeln. */ dorf?: true }[];
export const KLEIDER: Record<WandArt, Reihe> = {
  putz: [
    { name: 'Kalkputz in gebrochenem Weiss, Fenster in Bronze', dorf: true, toene: { wand: [240, 236, 227], basis: [212, 205, 192], sockel: [178, 172, 162], rahmen: BRONZE, feld: [203, 195, 181], loggia: [205, 176, 140], gelaender: BRONZE, tuer: EICHE, dach: ROT, blech: [132, 122, 114] } },
    { name: 'Kalkputz in Sandbeige, Fenster in Eiche dunkel', dorf: true, toene: { wand: [230, 217, 194], basis: [205, 190, 164], sockel: [170, 158, 138], rahmen: [96, 74, 56], feld: [198, 181, 153], loggia: [196, 164, 126], gelaender: [96, 74, 56], tuer: [122, 88, 60], dach: ROTBRAUN, blech: [124, 112, 102] } },
    { name: 'Kalkputz in Salbeigrün, Fenster in dunklem Graugrün', toene: { wand: [212, 214, 202], basis: [181, 185, 170], sockel: [150, 153, 142], rahmen: [70, 76, 69], feld: [173, 177, 161], loggia: [200, 172, 136], gelaender: [70, 76, 69], tuer: EICHE, dach: ERDBRAUN, blech: [112, 112, 106] } },
    { name: 'Kalkputz in blassem Ziegelrosa, Fenster in Braun', toene: { wand: [230, 207, 190], basis: [202, 173, 154], sockel: [168, 146, 132], rahmen: [92, 68, 58], feld: [194, 164, 145], loggia: [206, 172, 142], gelaender: [92, 68, 58], tuer: [112, 76, 58], dach: ROTBRAUN, blech: [120, 106, 98] } },
    { name: 'Kalkputz in warmem Grau, Fenster in Anthrazit', toene: { wand: [221, 217, 210], basis: [182, 177, 169], sockel: [152, 148, 141], rahmen: ANTHRAZIT, feld: [172, 167, 159], loggia: LAERCHE, gelaender: ANTHRAZIT, tuer: LAERCHE, dach: GRAU, blech: [104, 104, 106] } },
  ],
  holz: [
    { name: 'Senkrechte Schalung in Lärche natur, Erdgeschoss in hellem Putz', toene: { wand: [208, 168, 122], basis: [214, 206, 193], sockel: [176, 170, 160], rahmen: [88, 66, 50], feld: [176, 136, 95], loggia: [222, 188, 146], gelaender: [88, 66, 50], tuer: [88, 66, 50], dach: ERDBRAUN, blech: [116, 104, 96] } },
    { name: 'Senkrechte Schalung, silbergrau vorvergraut', toene: { wand: [184, 177, 166], basis: [206, 201, 192], sockel: [160, 156, 149], rahmen: ANTHRAZIT, feld: [152, 145, 134], loggia: [214, 180, 138], gelaender: ANTHRAZIT, tuer: LAERCHE, dach: GRAU, blech: [108, 107, 106] } },
    { name: 'Senkrechte Schalung, dunkelbraun lasiert, Fenster in hellem Holz', toene: { wand: [126, 99, 79], basis: [208, 200, 187], sockel: [168, 161, 150], rahmen: [214, 188, 152], feld: [102, 79, 63], loggia: [212, 178, 138], gelaender: [70, 56, 46], tuer: [214, 188, 152], dach: GRAU, blech: [98, 94, 92] } },
    { name: 'Senkrechte Schalung in heller Weisstanne', dorf: true, toene: { wand: [224, 197, 156], basis: [226, 219, 206], sockel: [182, 176, 165], rahmen: BRONZE, feld: [196, 166, 124], loggia: [232, 206, 168], gelaender: BRONZE, tuer: BRONZE, dach: ROTBRAUN, blech: [122, 110, 101] } },
  ],
  klinker: [
    { name: 'Klinker in Rotbraun', dorf: true, toene: { wand: [172, 102, 80], basis: [142, 82, 64], sockel: [122, 76, 62], rahmen: [64, 56, 52], feld: [138, 78, 61], loggia: [206, 176, 142], gelaender: [64, 56, 52], tuer: [92, 66, 50], dach: ERDBRAUN, blech: [100, 92, 88] } },
    { name: 'Klinker in Sandgelb', toene: { wand: [212, 194, 162], basis: [184, 164, 131], sockel: [156, 140, 114], rahmen: BRONZE, feld: [178, 157, 123], loggia: [222, 200, 164], gelaender: BRONZE, tuer: [110, 82, 58], dach: ROTBRAUN, blech: [118, 106, 96] } },
    { name: 'Klinker in Graubraun', toene: { wand: [156, 136, 121], basis: [126, 108, 95], sockel: [110, 96, 86], rahmen: [58, 54, 52], feld: [122, 104, 91], loggia: [202, 172, 138], gelaender: [58, 54, 52], tuer: LAERCHE, dach: GRAU, blech: [94, 92, 92] } },
    { name: 'Klinker, hell geschlämmt', toene: { wand: [228, 220, 206], basis: [196, 185, 168], sockel: [166, 157, 143], rahmen: BRONZE, feld: [190, 178, 160], loggia: [206, 176, 140], gelaender: BRONZE, tuer: EICHE, dach: ERDBRAUN, blech: [116, 108, 102] } },
  ],
};

/** Ab so vielen Vollgeschossen wird das Erdgeschoss zum Sockelgeschoss (Annahme): an einem niedrigeren Haus bliebe darüber nur eine Reihe. */
export const SOCKELGESCHOSS_AB = 3;

/** Eine Zahl aus der Form des Grundstücks: gleich für jede Variante, verschieden von Parzelle zu Parzelle. */
export function kennzahl(grund: Flaeche): number {
  let h = 2166136261;
  for (const r of grund.map(v => v[0])) for (const q of r) for (const x of q) { h ^= Math.round(x); h = Math.imul(h, 16777619) >>> 0; }
  return (h ^ (h >>> 15)) >>> 0;
}

/** Ein Kleid aus der Reihe; ohne Angaben das erste: so zeichnen Aufrufe ohne Projekt (gespeicherte Ergebnisse, Tests). */
export function kleidAus(stoff: WandArt, nr = 0, vollgeschosse = 1, dorf = false): Kleid {
  const reihe = dorf ? KLEIDER[stoff].filter(k => k.dorf) : KLEIDER[stoff], k = reihe[nr % reihe.length];
  return { stoff, name: k.name, toene: dorf ? { ...k.toene, dach: ROT } : k.toene, sockelgeschoss: vollgeschosse >= SOCKELGESCHOSS_AB };
}

/** Der Schatten auf einer Fläche: dunkler und etwas kühler (Annahme fürs Bild). */
export const imSchatten = (t: Ton, f = 0.8): Ton => [Math.round(t[0] * f), Math.round(t[1] * (f + 0.005)), Math.round(t[2] * (f + 0.03))];
/** Die Mitte zweier Töne. */
export const mischTon = (a: Ton, b: Ton): Ton => a.map((c, i) => Math.round((c + b[i]) / 2)) as unknown as Ton;
export const hellerTon = (t: Ton, um: number): Ton => t.map(c => Math.round(c + (255 - c) * um)) as unknown as Ton;
export const css = (t: Ton, deckt = 1) => (deckt === 1 ? `rgb(${t[0]} ${t[1]} ${t[2]})` : `rgb(${t[0]} ${t[1]} ${t[2]} / ${deckt})`);

/** Welche Aussenwand so dick ist: das Projekt kennt nur ihr Mass. */
export const wandArtVon = (dicke: number | undefined): WandArt => (Object.values(WANDAUFBAUTEN).find(w => Math.abs(wandDicke(w) - (dicke ?? 0)) < 0.005) ?? WANDAUFBAUTEN.putz).art;

/** Ob ein angebauter Teil sichtbar ein eigener ist: ein Flügel ohne Treppenhaus, oder kürzer, schmaler oder aus der Flucht des ersten. */
function eigenerTeil(k: Haus['koerper'], k0: Haus['koerper']): boolean {
  if (k.erschliessung?.rolle === 'gast' || k0.erschliessung?.rolle === 'gast') return true;
  const quer = Math.abs((k.mitte[0] - k0.mitte[0]) * -Math.sin(k0.richtung) + (k.mitte[1] - k0.mitte[1]) * Math.cos(k0.richtung));
  return quer > 0.5 || Math.abs(k.tiefe - k0.tiefe) > 0.5;
}

/**
 * Das Kleid jedes Hauses. Ein Ensemble ab drei Gebäuden trägt zwei verwandte Töne im Wechsel, mit denselben Dächern und Fenstern. In einer
 * Figur aus verschiedenen Teilen ist der kleinere Teil in Holz, wenn das Haus verputzt ist, sonst verputzt (Bauplan hausformen.md, B7): nur
 * die Oberfläche, die Wand dahinter bleibt. `gruppen`: je Haus die Häuser seiner Figur (`gruppenVon`).
 */
export function kleiderSetzen(haeuser: Haus[], gruppen: number[][], grund: Flaeche, dicke: number | undefined, dorf: boolean): void {
  const art = wandArtVon(dicke), nr = kennzahl(grund), gebaeude = [...new Set(gruppen.map(g => g[0]))];
  // Lochfenster am kleinen Haus mit Schrägdach und in Klinker, der eine Mauer zeigt; bis zum Boden in Holz und am Flachdach; verputzt je nach Grundstück.
  const klein = haeuser.every(h => h.koerper.geschosse.filter(g => g.art === 'voll').length <= 2), schraeg = haeuser.some(h => h.gestalt && h.gestalt.dach !== 'flach');
  const raumhoch = !dorf && !(klein && schraeg) && art !== 'klinker' && (art === 'holz' || !schraeg || nr % 3 > 0);
  haeuser.forEach((h, i) => {
    if (!h.gestalt) return;
    const voll = h.koerper.geschosse.filter(g => g.art === 'voll').length, erstes = kleidAus(art, nr, voll, dorf), g = gruppen[i].map(n => haeuser[n].koerper);
    let k = erstes;
    if (gebaeude.length > 2 && gebaeude.indexOf(gruppen[i][0]) % 2) {
      const z = kleidAus(art, nr + 1, voll, dorf);
      k = { ...z, toene: { ...z.toene, dach: erstes.toene.dach, blech: erstes.toene.blech, rahmen: erstes.toene.rahmen, gelaender: erstes.toene.gelaender, tuer: erstes.toene.tuer } };
    }
    if (g.length > 1) {
      const gross = g.reduce((a, b) => (b.laenge * b.tiefe > a.laenge * a.tiefe + 0.01 ? b : a)), klein = h.koerper !== gross && eigenerTeil(h.koerper, gross);
      if (klein) { const z = kleidAus(art === 'putz' ? 'holz' : 'putz', nr, voll, dorf); k = { ...z, toene: { ...z.toene, sockel: erstes.toene.sockel, dach: erstes.toene.dach, blech: erstes.toene.blech } }; }
    }
    // Der kleinere Teil in eigenem Stoff bleibt ruhig; sonst trägt die ganze Figur ein Motiv.
    const gross = g.reduce((a, b) => (b.laenge * b.tiefe > a.laenge * a.tiefe + 0.01 ? b : a)), schraegH = h.gestalt.dach !== 'flach';
    const b = k.stoff !== erstes.stoff ? null : fassadenbild({ schraeg: schraegH, voll, laenge: g.length > 1 ? g.reduce((t, x) => t + x.laenge, 0) : gross.laenge, tiefe: gross.tiefe, stoff: k.stoff });
    h.gestalt.kleid = { ...k, bild: b?.bild ?? 'ruhig', ...(b ? { bildSatz: b.satz } : {}), ...(raumhoch ? { zimmerRaumhoch: true as const } : {}) };
  });
}

/**
 * Das oberste Geschoss unter dem Flachdach in eigenem Stoff (`zierTon`, «attika»): das Attika, und wo keines steht, am verputzten Haus das oberste
 * Vollgeschoss. Ein verputzter Würfel mit Flachdach war sonst von oben bis unten eine Fläche (2. Januar 2027, vier von 58 Lagen). Der Kurzname des Geschosses.
 */
export function oberKleid(h: Pick<Haus, 'gestalt' | 'grundrisse'>, k: Kleid): string | undefined {
  if (h.gestalt && h.gestalt.dach !== 'flach') return undefined;
  const attika = h.grundrisse.find(g => g.geschoss.art === 'attika' && !g.dachraum), voll = h.grundrisse.filter(g => g.geschoss.art === 'voll' && g.geschoss.von > -0.5).sort((a, b) => b.geschoss.bis - a.geschoss.bis);
  return attika?.kurz ?? (h.gestalt?.kleid && k.stoff === 'putz' && voll.length > 1 ? voll[0].kurz : undefined);
}

/** Das Kleid eines Hauses; wo keines gesetzt ist, das erste seiner Aussenwand. */
export const kleidVon = (h: Pick<Haus, 'gestalt' | 'koerper'>, dicke?: number): Kleid => h.gestalt?.kleid ?? kleidAus(wandArtVon(dicke), 0, h.koerper.geschosse.filter(g => g.art === 'voll').length);

/**
 * Wo eine Fassade ein Gesims trägt (Oberkante des Geschosses): über dem Sockelgeschoss, und an einer Holzfassade ab vier Vollgeschossen an jeder
 * Decke, wo ihr Brandriegel aus Blech sitzt (wand.ts, `wandBefunde`). Sonst keines: bis zum 1. Januar 2027 lief an jeder Decke eines um das
 * Haus, und jedes sah aus wie gestapelte Platten.
 */
export function gesimsUeber(h: Pick<Haus, 'gestalt' | 'koerper'>, g: { art: string; name: string; bis: number }): boolean {
  const voll = h.koerper.geschosse.filter(x => x.art === 'voll'), k = h.gestalt?.kleid;
  if (!k || g.art !== 'voll' || voll.every(x => x.bis <= g.bis + 0.01)) return false;
  return (k.sockelgeschoss && g.name === 'Erdgeschoss') || (k.stoff === 'holz' && voll.length >= 4);
}

/** Die Häuser, die etwas anderes tragen als das erste, mit ihrem Kleid; leer, wo alle dasselbe tragen. */
const andereKleider = (haeuser: Haus[], dicke?: number) => haeuser.map(h => ({ h, k: kleidVon(h, dicke) })).filter((x, _, l) => x.k.name !== l[0].k.name);
/** Das Kleid auf einer Zeile: «Kalkputz in Salbeigrün, Flügel B mit Holz verkleidet». */
export const kleidKurz = (haeuser: Haus[], dicke?: number): string => { const a = andereOberflaeche(haeuser, dicke), n = kleidVon(haeuser[0], dicke).name; return a ? `${n.split(',')[0]}${a}` : n; };
/** Die Kleider mit ihren Namen: «Kalkputz in Salbeigrün; Flügel B: senkrechte Schalung in Lärche natur». Mit einem Kleid sein ganzer Name. */
export function kleidTitel(haeuser: Haus[], dicke?: number): string {
  const a = andereKleider(haeuser, dicke), erstes = kleidVon(haeuser[0], dicke).name, kurz = (n: string) => n.split(',')[0];
  return a.length ? `${kurz(erstes)}; ${a.map(x => x.h.name).join(', ')}: ${kurz(a[0].k.name).replace(/^Senkrechte/, 'senkrechte')}` : erstes;
}
/** Welcher Teil eine andere Oberfläche trägt als die Aussenwand des Projekts, als Zusatz: «, Flügel B mit Holz verkleidet»; sonst leer. */
export function andereOberflaeche(haeuser: Haus[], dicke?: number): string {
  const a = andereKleider(haeuser, dicke).filter(x => x.k.stoff !== kleidVon(haeuser[0], dicke).stoff);
  return a.length ? `, ${a.map(x => x.h.name).join(', ')} ${a[0].k.stoff === 'holz' ? 'mit Holz verkleidet' : a[0].k.stoff === 'klinker' ? 'mit Klinker verkleidet' : 'verputzt'}` : '';
}
/** Was die Häuser tragen, als Satz: bei verschiedenen Kleidern je Haus. */
export function kleidSatz(haeuser: Haus[], dicke?: number): string {
  const je = new Map<string, string[]>();
  for (const h of haeuser) { const k = kleidVon(h, dicke), t = `${k.name}${k.sockelgeschoss ? ', das Erdgeschoss als Sockelgeschoss abgesetzt' : ''}`; je.set(t, [...(je.get(t) ?? []), h.name]); }
  const motiv = [...new Set(haeuser.flatMap(h => kleidVon(h, dicke).bildSatz ?? []))].map(s => ` ${s}.`).join('');
  const oben = [...new Set(haeuser.flatMap(h => { const k = kleidVon(h, dicke), g = h.gestalt?.kleid && oberKleid(h, k); return g ? [`${h.grundrisse.some(x => x.kurz === g && x.geschoss.art === 'attika') ? 'Attika' : 'Oberstes Geschoss'} ${k.stoff === 'putz' ? 'mit Holz' : 'mit Blech'} verkleidet`] : []; }))].map(t => ` ${t}.`).join('');
  return (je.size < 2 ? `${[...je.keys()][0]}.` : `${[...je].map(([t, n]) => `${n.length > 1 ? `${n.slice(0, -1).join(', ')} und ${n[n.length - 1]}` : n[0]}: ${t}`).join('; ')}.`) + oben + motiv;
}
