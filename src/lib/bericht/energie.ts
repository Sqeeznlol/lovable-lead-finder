/**
 * Energiekapitel des Aui-Berichts (docs/aui-learnings.md, Lücke 5; Regeln 109 bis 113).
 *
 * Recht je Kanton: im Kanton Zürich BBV I und WDV (docs/architekt-wissen.md, «Energie und Schall»); im Kanton Schwyz
 * ist das Energierecht nicht eingelesen, darum steht dort keine Pflicht als Zahl, nur «nicht eingelesen».
 * Gerechnet wird nur aus dem Volumen der Studie: Energiebezugsfläche, Dachfläche, Eigenstrom. Ertrag je kWp und
 * Leistung je m² Modul sind Richtwerte ohne nachgesehene Quelle und stehen als solche da.
 */
import { ringMass } from '@/lib/architekt/geometrie';
import type { Variante } from '@/lib/architekt/typen';
import type { Bauprojekt } from '@/lib/architekt/projekt/typen';

export interface EnergieZeile { titel: string; wert: string; text: string; quelle: string }
export interface Energie {
  kanton: string;
  /** Energiebezugsfläche, Annahme gleich GF über Boden. */
  ebf: number;
  /** Dachfläche über dem obersten Geschoss je Haus (flach). */
  dach: number;
  /** Leistung der PV auf dem Dach, kWp, und der Jahresertrag als Spanne, kWh. */
  pvKwp: number;
  ertrag: [number, number];
  /** Verlangter Eigenstrom, kWp (nur ZH, sonst null). */
  pflichtKwp: number | null;
  zeilen: EnergieZeile[];
}

const de = (n: number, s = 0) => n.toLocaleString('de-CH', { maximumFractionDigits: s, minimumFractionDigits: s });
const RICHT = 'Annahme: Richtwert, nicht nachgesehen und nicht bestätigt; vor der Planung mit dem Solarkataster des Bundes je Dach prüfen';
/** BBV I ZH § 47 b Abs. 1–2: Eigenstrom 10 W je m² EBF; verlangt wird höchstens 70 % Belegung des Dachs. */
export const EIGENSTROM_W_M2 = 10;
export const BELEGUNG = 0.7;
/** Richtwerte ohne Quelle im Repository (siehe RICHT). */
export const KWP_JE_M2 = 0.2;
export const ERTRAG_KWH_KWP: [number, number] = [900, 1_000];
const ZH = 'BBV I ZH (700.21) und WDV ZH (700.211), docs/architekt-wissen.md, Energie und Schall';

/** Dachfläche: je Haus die Fläche des obersten Geschosses; was darunter vorsteht, ist Terrasse vor dem Attika. */
export function dachflaechen(v: Variante): { dach: number; terrasse: number; ebf: number; /** Schrägdach: `dach` ist die Hälfte der Dachfläche, in der Schräge gemessen. */ schraeg: boolean } {
  let dach = 0, terrasse = 0, ebf = 0;
  const schraeg = v.koerper.some(k => k.schraegdach);
  for (const k of v.koerper) {
    const gs = k.geschosse.filter(g => g.art !== 'unter').sort((a, b) => a.von - b.von);
    if (!gs.length) continue;
    if (k.schraegdach) {
      // Module nur auf der sonnigeren Hälfte; unter dem Schrägdach gibt es keine Terrasse vor dem Attika.
      dach += (k.laenge * k.tiefe) / 2 / Math.cos((k.schraegdach.neigung * Math.PI) / 180);
      gs.forEach(g => { ebf += g.gf; });
      continue;
    }
    const fl = gs.map(g => Math.abs(ringMass(g.umriss)));
    dach += fl[fl.length - 1];
    gs.forEach((g, i) => { ebf += g.gf; if (i < gs.length - 1) terrasse += Math.max(0, fl[i] - fl[i + 1]); });
  }
  return { dach, terrasse, ebf, schraeg };
}

export function energie(a: { variante: Variante | null; projekt: Bauprojekt | null; kanton: string; u: number | null }): Energie | null {
  const { variante: v, projekt: p } = a;
  if (!v || !v.koerper.length) return null;
  const zh = a.kanton === 'ZH';
  const { dach, terrasse, ebf, schraeg } = dachflaechen(v);
  const pvKwp = dach * BELEGUNG * KWP_JE_M2;
  const ertrag: [number, number] = [pvKwp * ERTRAG_KWH_KWP[0], pvKwp * ERTRAG_KWH_KWP[1]];
  const pflichtKwp = zh ? (ebf * EIGENSTROM_W_M2) / 1000 : null;
  const recht = zh ? ZH : 'Energierecht des Kantons Schwyz nicht eingelesen';
  const ug = !!p?.garage?.unterirdisch || v.koerper.some(k => k.geschosse.some(g => g.art === 'unter'));
  const zeilen: EnergieZeile[] = [
    {
      titel: 'Wärme', wert: 'Fernwärme prüfen, sonst Erdsonde',
      text: `Ein Fernwärmenetz an der Parzelle ist nicht geladen: zuerst beim Versorger fragen. Sonst Erdsonden-Wärmepumpe mit Niedertemperatur-Bodenheizung${ug ? ', Technikraum im Untergeschoss' : ''}; ob Erdsonden hier zulässig sind (Grundwasser), ist nicht geladen.${zh ? ' Fossil höchstens 10 % für Spitzenlast.' : ''}`,
      quelle: `Regel 110 (Sporthalle S. 10–11)${zh ? '; BBV I ZH § 47 c; WDV ZH § 9 Abs. 4 (Fernwärme ab 70 % ohne fossiles CO2)' : `; ${recht}`}`,
    },
    {
      titel: 'Hülle', wert: a.u != null ? `U ${de(a.u, 2)} W/m²K` : 'nicht gewählt',
      text: zh ? `Standardlösung 3 (Erdsonde oder Fernwärme) verlangt opak U 0.15, Fenster 1.00 W/m²K${a.u != null ? (a.u <= 0.15 ? '; die gewählte Aussenwand hält das' : '; die gewählte Aussenwand hält das nicht') : ''}. Grenzwert 35 kWh/m² gewichtet; Nachweis durch den Energieplaner.` : 'Anforderungen des Kantons Schwyz nicht eingelesen; Nachweis durch den Energieplaner.',
      quelle: zh ? 'WDV ZH § 9 Abs. 1 (Standardlösungen); BBV I ZH § 47 a Abs. 1' : recht,
    },
    {
      titel: 'Photovoltaik', wert: `${de(pvKwp)} kWp, ${de(ertrag[0] / 1000)} bis ${de(ertrag[1] / 1000)} MWh im Jahr`,
      text: `${de(dach)} m² Dach${schraeg ? ' (Schrägdach: nur die sonnigere Hälfte, in der Schräge gemessen)' : ''}, ${de(BELEGUNG * 100)} % belegt mit ${de(KWP_JE_M2, 1)} kWp je m² Modul.${pflichtKwp != null ? ` Verlangt: ${de(pflichtKwp)} kWp (10 W je m² auf ${de(ebf)} m² Energiebezugsfläche)${pvKwp >= pflichtKwp ? ', das Dach reicht' : ', das Dach reicht nicht'}.` : ''}`,
      quelle: `berechnet · Dachfläche aus der Volumenstudie, Energiebezugsfläche gleich GF über Boden (Annahme); ${zh ? 'BBV I ZH § 47 b Abs. 1–2 (10 W je m² EBF, höchstens 70 % Belegung)' : recht}; Leistung je m² und Ertrag je kWp: ${RICHT}`,
    },
    {
      titel: 'Sommer', wert: 'Sonnenschutz aussen',
      text: `Jedes Fenster mit aussenliegendem Sonnenschutz, Storenkasten in der Fassade${p?.sprache?.haeuser.some(h => h.wohnenRaumhoch) ? '; raumhohe Fenster im Wohnen nach Süden und Westen brauchen ihn zuerst' : ''}. Nachtauskühlung über die Fenster.`,
      quelle: `${zh ? 'WDV ZH § 3 (g-Wert des Sonnenschutzes)' : recht}; Regeln 111 und 112 (Wettbewerb 1 S. 23–39; Erläuterungsbericht (Dok.) S. 16)`,
    },
    {
      titel: 'Regenwasser', wert: schraeg ? 'Versickerung zuerst' : `${de(dach)} m² Retentionsdach`,
      text: schraeg ? 'Das Ziegeldach hält kein Wasser zurück: Versickerung oder Retention im Garten. Was die Gemeinde an Drosselung verlangt, ist nicht nachgesehen.' : `Dach extensiv begrünt mit Retentionsschicht unter der PV${terrasse > 0.5 ? `; ${de(terrasse)} m² Terrasse vor dem Attika mit durchlässigem Belag` : ''}. Versickerung zuerst; was die Gemeinde an Drosselung verlangt, ist nicht nachgesehen.`,
      quelle: 'Regeln 109 und 113 (Wettbewerb 2 S. 60, 90; Sporthalle S. 10–12); docs/architekt-wissen.md: Versickerung zuerst (BP100 S. 34)',
    },
  ];
  return { kanton: a.kanton, ebf, dach, pvKwp, ertrag, pflichtKwp, zeilen };
}
