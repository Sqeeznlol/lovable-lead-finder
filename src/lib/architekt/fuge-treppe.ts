/**
 * Das Treppenhaus zwischen Alt und Neu (24. Dezember, Prüfbericht zu Stäfa: «Dass Alt (2.46 m) und Neu (2.90 m)
 * verschiedene Geschosshöhen haben und versetzte Podeste brauchen, steht nur als Satz da. Die Treppe ist nicht gelöst.»).
 *
 * Es steht quer in der Fuge: das eine Podest am Bestand auf dessen Böden, das andere am Anbau auf dessen Böden. Jeder Lauf
 * geht von einem Haus zum anderen, die Läufe liegen abwechselnd auf zwei Bahnen nebeneinander. So liegt jeder Boden an
 * einem Podest, ohne Zwischentreppe in einer Wohnung. Wo zwei Böden desselben Hauses aufeinander folgen, liegt dazwischen
 * ein Podest auf halber Höhe am anderen Haus.
 *
 * Bahn 0 trägt die Läufe, die am Bestand beginnen, Bahn 1 die, die am Anbau beginnen. Alle Masse in Metern.
 */
export const TREPPE = {
  /** Steigung höchstens, Auftritt (2 × Steigung + Auftritt rund 0.63 m). Annahme. */
  steigung: 0.18, auftritt: 0.28,
  /** Lauf und Podest: 1.20 m wie ein Fluchtweg (Brandschutzvorschriften VKF). */
  lauf: 1.2, podest: 1.2,
  auge: 0.1, wand: 0.2,
  /** Dicke von Lauf und Podest (senkrecht gemessen; Lauf 15 cm rechtwinklig) und des Dachs. Annahme. */
  platte: 0.18, dach: 0.3,
  /** Lichte Höhe über Lauf und Podest mindestens. */
  kopf: 2.1,
} as const;

/** Breite des Treppenhauses aussen: zwei Läufe, Auge, zwei Wände. */
export const TREPPE_BREITE = 2 * TREPPE.lauf + TREPPE.auge + 2 * TREPPE.wand;

export interface TreppenPodest { z: number; an: 'bestand' | 'anbau'; /** Geschoss des Hauses; null: Zwischenpodest. */ geschoss: number | null }
export interface TreppenLauf {
  von: number; bis: number; bahn: 0 | 1;
  steigungen: number; steigung: number;
  /** Anfang und Ende in der Fuge, m ab dem Bestand (Anfang unten). */
  x0: number; x1: number;
}
export interface FugenTreppe {
  /** Abstand zwischen Bestand und Anbau, m. */
  laenge: number; breite: number;
  podeste: TreppenPodest[]; laeufe: TreppenLauf[];
  /** Kleinste lichte Höhe über Läufen und Podesten, m. */
  kopf: number;
  /** Dach: hoch am Bestand, über dem Podest am Anbau niedriger, damit es unter dessen Traufe bleibt. */
  dach: { hoch: number; tief: number; stufe: number };
}

/**
 * `bestand`, `anbau`: Höhen der Böden über dem Gelände am Haus. `traufe`: Traufe des Bestands und des Anbaus.
 * Null, wenn die lichte Höhe nicht reicht.
 */
export function treppeInFuge(o: { bestand: number[]; anbau: number[]; traufe: { bestand: number; anbau: number } }): FugenTreppe | null {
  const T = TREPPE;
  const boeden: TreppenPodest[] = [
    ...o.bestand.map((z, i) => ({ z, an: 'bestand' as const, geschoss: i })),
    ...o.anbau.map((z, i) => ({ z, an: 'anbau' as const, geschoss: i })),
  ].sort((a, b) => a.z - b.z);
  const podeste: TreppenPodest[] = [];
  for (const b of boeden) {
    const vor = podeste[podeste.length - 1];
    if (vor && vor.an === b.an) podeste.push({ z: (vor.z + b.z) / 2, an: b.an === 'bestand' ? 'anbau' : 'bestand', geschoss: null });
    podeste.push(b);
  }
  const stufen = podeste.slice(1).map((p, i) => Math.max(1, Math.ceil((p.z - podeste[i].z) / T.steigung - 1e-9)));
  // Der längste Lauf bestimmt die Fuge; auf 5 cm aufgerundet.
  const laenge = Math.ceil((2 * T.podest + (Math.max(...stufen) - 1) * T.auftritt) * 20 - 1e-6) / 20;
  const obenAn = Math.max(...podeste.filter(p => p.an === 'anbau').map(p => p.z));
  const dach = { hoch: o.traufe.bestand, tief: Math.min(o.traufe.anbau - 0.2, obenAn + 2.35 + T.dach), stufe: laenge - T.podest };
  // Wo ein kurzer Lauf liegt: am oberen Podest oder am unteren. Am oberen bleibt davor Platz (Haustür); wo er so dem Lauf
  // darunter zu nahe kommt, liegt er am unteren. Es gilt die Lage mit der grössten lichten Höhe, bei gleicher die obere.
  let best: { laeufe: TreppenLauf[]; kopf: number } | null = null;
  for (let lage = 0; lage < 2 ** stufen.length; lage += 2) {
    const laeufe = stufen.map((n, i): TreppenLauf => {
      const a = podeste[i], b = podeste[i + 1], l = (n - 1) * T.auftritt, r = b.an === 'anbau' ? 1 : -1;
      const unten = r > 0 ? T.podest : laenge - T.podest, oben = laenge - unten, x1 = (lage >> i) & 1 ? unten + r * l : oben;
      return { von: a.z, bis: b.z, bahn: a.an === 'bestand' ? 0 : 1, steigungen: n, steigung: (b.z - a.z) / n, x0: x1 - r * l, x1 };
    });
    const kopf = lichteHoehe(laeufe, podeste, laenge, dach);
    if (!best || kopf > best.kopf + 1e-9) best = { laeufe, kopf };
  }
  return best && best.kopf >= T.kopf - 1e-9 ? { laenge, breite: TREPPE_BREITE, podeste, laeufe: best.laeufe, kopf: best.kopf, dach } : null;
}

/** Trittfläche eines Laufs samt den Podesten an seinen Enden, an der Stelle x. */
function oberkante(l: TreppenLauf, x: number): number {
  const r = l.x1 >= l.x0 ? 1 : -1, w = (x - l.x0) * r, n = l.steigungen;
  return w < 0 ? l.von : l.von + l.steigung * Math.min(n, 1 + Math.floor(w / TREPPE.auftritt + 1e-9));
}

/** Unterkante desselben Laufs: Linie durch die inneren Kanten der Stufen, darunter die Platte. */
function unterkante(l: TreppenLauf, x: number): number {
  const r = l.x1 >= l.x0 ? 1 : -1, w = (x - l.x0) * r, ende = Math.abs(l.x1 - l.x0);
  return (w <= 0 ? l.von : w >= ende ? l.bis : l.von + (l.steigung * w) / TREPPE.auftritt) - TREPPE.platte;
}

function lichteHoehe(laeufe: TreppenLauf[], podeste: TreppenPodest[], laenge: number, dach: FugenTreppe['dach']): number {
  const T = TREPPE;
  let kopf = Infinity;
  for (const bahn of [0, 1] as const) {
    const auf = laeufe.filter(l => l.bahn === bahn);
    for (let i = 0; i < auf.length; i++) for (let x = 0; x <= laenge + 1e-9; x += 0.02) {
      const oben = i + 1 < auf.length ? unterkante(auf[i + 1], x) : (x < dach.stufe ? dach.hoch : dach.tief) - T.dach;
      kopf = Math.min(kopf, oben - oberkante(auf[i], x));
    }
  }
  // Die Podeste gehen über beide Bahnen: über jedem liegt das nächste am selben Haus.
  for (const an of ['bestand', 'anbau']) { const z = podeste.filter(p => p.an === an).map(p => p.z); for (let i = 1; i < z.length; i++) kopf = Math.min(kopf, z[i] - z[i - 1] - T.platte); }
  return kopf;
}
