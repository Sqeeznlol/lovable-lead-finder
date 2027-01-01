/**
 * Eine Wohnung in ihrem Streifen: welche Räume wo liegen.
 *
 * Jede Wohnung liegt neben einem Treppenhaus und reicht über die ganze
 * Tiefe des Geschosses (durchgesteckt), wo das Geschoss tief genug ist.
 * Drei Grundmuster, je nach Tiefe D des Geschosses:
 *
 *   mit Korridor (D ≥ 10.90 m): hinten die Zimmer, davor der Korridor auf
 *     der Höhe des Vorplatzes, dann Bad, Dusche/WC, Reduit und Küche, vorn
 *     Wohnen/Essen zur Sonne mit der Loggia.
 *   ohne Korridor (D ≥ 7.72 m): hinten Bad und Zimmer, vorn Wohnen/Essen/
 *     Küche, von dem aus die Zimmer erschlossen sind.
 *   einbündig (Attika und schmale Geschosse): alle Räume nebeneinander an
 *     der Wohnseite, das Bad hinter der Küche.
 *
 * Der Bereich vor dem Treppenhaus gehört der Wohnung links davon (oder der
 * einzigen): er wird ein Zimmer, wenn er gross genug ist, sonst Teil des
 * Wohnens.
 *
 * Kein Raum unter dem Mindestmass: passt ein Zimmer nicht, wird es eines
 * weniger; passt keines, gibt es hier keine Wohnung, und der Grund steht da.
 */
import { GROESSEN, MASSE, WEK_MIN } from './katalog';
import { R, raum, rechteckM2 } from './raum';
import type { Raum, Rechteck, Seite, Tuer } from './typen';

const { wandLeicht: WL, wandTragend: WT } = MASSE;
const r2 = (n: number) => Math.round(n * 1000) / 1000;

/** Der Streifen einer Wohnung entlang der Fassade. */
export interface Streifen {
  /** x der Streifenkante zum Treppenhaus hin (dort ist der Eingang). */
  xE: number;
  /** In welche Richtung die Wohnung vom Eingang aus läuft. */
  s: 1 | -1;
  /** Lichte Breite des Streifens. */
  B: number;
  /** Lichte Breite des Bereichs vor dem Treppenhaus, der dazugehört; 0: keiner. */
  vorKern: number;
  /** Das Ende des Streifens (u = B) liegt an einer Stirnfassade: nur dann geht eine Wohnung über Eck. */
  ecke?: boolean;
  /**
   * So viel nimmt der Eingangsraum des Hauses neben dem Treppenhaus der Wohnung an der Rückseite weg (eingang.ts), Meter mit
   * Wand: von u = 0 bis hierher, von der Rückwand bis vor den Korridor. Die Wohnungstür liegt dann in seiner Wand.
   */
  durchgang?: number;
}

/** Die Lage des Geschosses quer zum Haus (innen) und des Vorplatzes, an dem die Wohnungstür liegt. */
export interface Lage {
  ya: number;
  yb: number;
  /** Vorplatz des Treppenhauses, von bis. */
  vorplatz: [number, number];
  /** Vorderkante des Treppenhauses (dahinter liegt der Bereich vor dem Kern, nach einer tragenden Wand). */
  kernVorn: number;
  muster: Muster;
  /** Wie gut ein Aussenraum zu diesen Fassaden ist (Sonne, Ruhe), vom Ort gegeben (index.ts); ohne: die erste Lage. */
  aussenWert?: (offen: Seite[]) => number;
  /**
   * Im Geschoss mit den Gärten ersetzt der Sitzplatz die Loggia (Jury 19. Dezember: «Im Erdgeschoss ersetzt der
   * Sitzplatz die Loggia»): keine Loggia, ihre Fläche gehört dem Wohnen.
   */
  ohneLoggia?: boolean;
  /**
   * Im Haus mit Flügel: ein Bad, das allein an der Rückseite liegt, ist nur 2.50 m tief, und was davor bleibt, gehört als Garderobe zum
   * Wohnen. Sonst steht dort ein Bad von 2.20 × 4.00 m neben einem Wohnen, dem die Fläche fehlt (Lindengartenstrasse 6, Erdgeschoss).
   */
  knappesBad?: boolean;
}
/**
 * `eck`: Sonne und Strasse auf derselben Längsseite (die Rückseite, ort.ts «ueberEck»). Wohnen/Essen liegt an der
 * Stirnseite in der Ecke zur Sonne, mit der Loggia über Eck; davor an der Strasse die Arbeitsküche, dahinter Bad und
 * Reduit am Korridor; alle Zimmer an der ruhigen Wohnseite (PWG Schürgistrasse S. 35: Eckwohnungen zweiseitig;
 * Jurybericht Felsenrain: Erschliessung, Nasszellen und Arbeitsküche zur Lärmseite, Schlafzimmer abgewandt).
 *
 * `laerm`: Nebenraumschicht an der Strasse (Rückseite): Bad und Reduit hinten, davor der Korridor auf der Höhe des
 * Vorplatzes, an der ruhigen Wohnseite alle Zimmer und Wohnen/Essen; die Küche liegt am Bad, also zur Strasse, als
 * Puffer (Jurybericht Felsenrain 2024; LSV Art. 31, docs/architekt-wissen.md «Lärm»).
 */
export type Muster = 'korridor' | 'ohne' | 'einbuendig' | 'laerm' | 'eck' | 'dach';

export interface WohnungsPlan {
  raeume: Raum[];
  tueren: Tuer[];
  zimmer: number;
  muster: Muster;
  /** Wo die Wohnungstür ist (Mitte der Öffnung). */
  eingang: [number, number];
  /** Was dabei weggelassen wurde, je ein Satz. */
  hinweise: string[];
}
export type Ergebnis = WohnungsPlan | { grund: string };

/** Welches Muster ein Geschoss dieser Tiefe bekommt. */
export function musterFuer(tiefe: number, attika: boolean): Muster {
  if (attika) return 'einbuendig';
  if (tiefe >= MASSE.zimmerTiefe + WL + MASSE.korridor + WL + MASSE.badTiefe + WL + MASSE.wohnenTiefeMin - 0.001) return 'korridor';
  if (tiefe >= 3.4 + WL + 4.2 - 0.001) return 'ohne';
  return 'einbuendig';
}

/** Zimmerbreiten: k gleich breite Zimmer auf `b` Metern, mit leichten Wänden dazwischen. */
function teilen(b: number, k: number): number[] | null {
  if (k <= 0) return [];
  const w = (b - (k - 1) * WL) / k;
  if (w < MASSE.zimmerBreiteMin - 1e-6) return null;
  return Array.from({ length: k }, () => w);
}

/** Wie viele Zimmer auf `b` Metern: nahe 3.60 m je Zimmer, höchstens `max`. */
function zimmerZahl(b: number, max: number): number {
  const ideal = Math.round((b + WL) / (3.6 + WL));
  let k = Math.max(1, Math.min(max, ideal));
  while (k > 1 && !teilen(b, k)) k--;
  // Zu breite Zimmer: lieber eines mehr, wenn es noch über dem Mindestmass liegt.
  while (k < max && (b - (k - 1) * WL) / k > MASSE.zimmerBreiteMax && teilen(b, k + 1)) k++;
  return teilen(b, k) ? k : 0;
}

/**
 * Plant eine Wohnung. `zimmerMax` begrenzt die Zimmer (ohne Wohnen); wer sie zu gross findet, ruft mit
 * kleinerem `zimmerMax` nochmals.
 */
export function planeWohnung(st: Streifen, lage: Lage, zimmerMax = 4): Ergebnis {
  const { xE, s, B } = st;
  const X = (u: number) => xE + s * u;
  /** Rechteck im Achssystem der Wohnung: u vom Eingang weg, y quer. */
  const U = (u0: number, y0: number, u1: number, y1: number): Rechteck => R(X(u0), y0, X(u1), y1);
  const tuerY = (u: number, y: number, breite: number, auf: 1 | -1, ohneBlatt = false): Tuer =>
    ({ achse: 'x', bei: r2(X(u)), wand: [r2(y - WL), r2(y)], breite, auf, ohneBlatt });
  const tuerX = (uWand0: number, uWand1: number, y: number, breite: number, auf: 1 | -1, ohneBlatt = false): Tuer => {
    const a = X(uWand0), b = X(uWand1);
    return { achse: 'y', bei: r2(y), wand: [r2(Math.min(a, b)), r2(Math.max(a, b))], breite, auf: (auf * s) as 1 | -1, ohneBlatt };
  };
  const { ya, yb, vorplatz, kernVorn, muster } = lage;
  // Der Eingangsraum des Hauses (Einschnitt an der Rückseite): Räume hinten beginnen bei `c`, vorn reicht die Wohnung bis an die Wand.
  const c = st.durchgang ?? 0, yD = kernVorn + WL;
  const D = yb - ya;
  const hinweise: string[] = [];
  const raeume: Raum[] = [];
  const tueren: Tuer[] = [];
  // Der Bereich vor dem Treppenhaus: hinter der tragenden Wand an der Seite (u < 0).
  const vk = st.vorKern;
  const vkY0 = Math.max(ya, kernVorn + WT);
  const vkTief = yb - vkY0;
  const vkDa = vk > 0.5 && vkTief > 0.8;
  const vkR = vkDa ? U(-WT - vk, vkY0, -WT, yb) : null;
  /** Ein Teil, der am Treppenhaus beginnt: ohne die Ecke, die der Eingangsraum nimmt. */
  const biss = (u0: number, y0: number, u1: number, y1: number): Rechteck[] => (c > u0 + 1e-6 && y0 < yD - 1e-6 ? [U(c, y0, u1, yD), U(u0, yD, u1, y1)] : [U(u0, y0, u1, y1)]);
  const bruecke = (y0: number, y1: number) => (vkDa && y1 - y0 > 0.01 ? U(-WT, Math.max(y0, vkY0), 0, y1) : null);

  // Die Wohnungstür: in der tragenden Wand zum Vorplatz, wo dieser und der erste Raum der Wohnung sich gegenüberliegen.
  const eingangBei = (y0: number, y1: number): number | null => {
    const a = Math.max(y0, vorplatz[0]) + 0.1, b = Math.min(y1, vorplatz[1]) - 0.1;
    return b - a >= MASSE.tuer ? (a + b) / 2 : null;
  };


  /**
   * Der Bereich vor dem Treppenhaus als Zimmer: an der Wohnseite höchstens 4.60 m tief. Was dahinter bleibt, wird
   * Essplatz des Wohnens, wo es neben dem Wohnen liegt (dann gibt die Rückgabe die Teile dafür), sonst Dusche/WC und
   * Ankleide vom Zimmer aus.
   */
  const vorKernZimmer = (r: Rechteck, hatDusche: boolean, tuerY0: number, wohnAb: number, wcNoetig = false): Rechteck[] => {
    const tiefR = r.y1 - r.y0;
    // Höchstens rund 16 m²: ein Zimmer von 24.8 m² neben zwei zu 12 m² nimmt keine Jury an (Befund 18. Dezember).
    const zb = r.x1 - r.x0;
    const ztMax = Math.max(3.0, Math.min(4.6, 16 / zb));
    // Ist der Bereich zu breit für ein Zimmer und zu wenig tief für einen zweiten Raum dahinter: das Zimmer an der Wand
    // gegenüber dem Wohnen, davor ein Vorraum und an der Fassade das zweite Bad. Vorher blieb hinter dem
    // Zimmer eine Nische von 5.40 × 1.07 m übrig (Lindengartenstrasse 6, 24. Dezember).
    // Bliebe das Zimmer knapp über 16.5 m² (Lindengartenstrasse 6: 16.8), wird das Bad daneben um den Rest breiter, höchstens 0.30 m.
    const ueber = zb - WL - 1.8 - 16.5 / tiefR, NB = 1.8 + (ueber > 0 && ueber <= 0.3 ? ueber : 0);
    if (zb * tiefR > 16.5 && zb >= MASSE.zimmerBreiteMin + WL + NB && tiefR >= 3.4 && tiefR - WL - 3.0 < 2.2) {
      const zu = (x: number) => (x - xE) * s, uz0 = Math.min(zu(r.x0), zu(r.x1)), vr = 1.3;
      if (hatDusche) {
        // Kein zweites Bad nötig: der Streifen neben dem Zimmer bleibt offen zum Wohnen (Arbeitsplatz am Fenster).
        const zw = Math.min(zb - 1.3 - WL, 16.5 / tiefR), u1 = uz0 + zw;
        raeume.push(raum('zimmer', 'Zimmer', [U(uz0, r.y0, u1, r.y1)], 'HNF'));
        tueren.push(tuerX(u1, u1 + WL, r.y0 + 0.65, MASSE.tuerZimmer, -1));
        return [U(u1 + WL, r.y0, -WT, r.y1), U(-WT, Math.max(r.y0, wohnAb), 0, r.y1)];
      }
      raeume.push(raum('zimmer', 'Zimmer', [U(uz0, r.y0, -WT - NB - WL, r.y1)], 'HNF'));
      raeume.push(raum('korridor', 'Vorraum', [U(-WT - NB, r.y0, -WT, r.y0 + vr)], 'VF'));
      tueren.push(tuerX(-WT, 0, r.y0 + 0.75, 1.0, -1, true), tuerX(-WT - NB - WL, -WT - NB, r.y0 + 0.65, MASSE.tuerZimmer, -1));
      const n = U(-WT - NB, r.y0 + vr + WL, -WT, r.y1);
      raeume.push(raum('dusche', 'Dusche/WC', [n], 'NNF'));
      tueren.push(tuerY(-WT - NB / 2, r.y0 + vr + WL, MASSE.tuerZimmer, 1));
      return [];
    }
    const zt = tiefR - WL >= 3.0 + 1.0 ? Math.min(ztMax, Math.max(3.0, tiefR - WL - 2.4)) : tiefR;
    const z = { ...r, y0: r.y1 - zt };
    raeume.push(raum('zimmer', 'Zimmer', [z], 'HNF'));
    tueren.push(tuerX(-WT, 0, Math.max(tuerY0 + 0.55, z.y1 - 0.6 - MASSE.tuerZimmer / 2), MASSE.tuerZimmer, -1));
    if (zt >= tiefR - 0.01) return [];
    const hinten = { ...r, y1: z.y0 - WL };
    // Neben dem Wohnen (mindestens 1.00 m): offen dazu, ohne Wand.
    const uR = (x: number) => (x - xE) * s;
    const ua = Math.min(uR(r.x0), uR(r.x1)), ub = Math.max(uR(r.x0), uR(r.x1));
    if (hinten.y1 - Math.max(hinten.y0, wohnAb) >= 1.0) {
      const br = U(-WT, Math.max(hinten.y0, wohnAb), 0, hinten.y1);
      // Braucht die Wohnung ein separates WC (ab 4.5 Zimmern), steht es in der Ecke an Treppenhaus und Trennwand
      // (dort läuft die Steigzone), Tür vom Essplatz.
      const wcT = 2.0, wcB = MASSE.wcBreite;
      if (wcNoetig && !hatDusche && hinten.y1 - hinten.y0 >= wcT + WL + 1.0 && ub - ua >= wcB + WL + 2.0) {
        const y0 = hinten.y0;
        raeume.push(raum('dusche', 'WC', [U(ua, y0, ua + wcB, y0 + wcT)], 'NNF'));
        tueren.push(tuerX(ua + wcB, ua + wcB + WL, y0 + wcT / 2, 0.7, -1));
        return [U(ua + wcB + WL, y0, ub, hinten.y1), U(ua, y0 + wcT + WL, ua + wcB + WL, hinten.y1), br];
      }
      return [hinten, br];
    }
    const dB = hatDusche ? 0 : MASSE.duscheBreite + 0.2;
    if (dB > 0) {
      raeume.push(raum('dusche', 'Dusche/WC', [U(ub - dB, hinten.y0, ub, hinten.y1)], 'NNF'));
      tueren.push(tuerY(ub - dB / 2, z.y0, MASSE.tuerZimmer, -1));
    }
    if (dB > 0 && ub - dB - WL - ua < 1.0) raeume[raeume.length - 1] = raum('dusche', 'Dusche/WC', [U(ua, hinten.y0, ub, hinten.y1)], 'NNF');
    if (ub - dB - WL - ua >= 1.0) {
      raeume.push(raum('reduit', 'Ankleide', [U(ua, hinten.y0, ub - dB - (dB > 0 ? WL : 0), hinten.y1)], 'NNF'));
      tueren.push(tuerY(ua + Math.min(1.0, (ub - dB - ua) / 2), z.y0, MASSE.tuerZimmer, -1));
    }
    return [];
  };

  let zimmer = 0;
  if (muster === 'korridor') {
    const yK1 = vorplatz[1], yK0 = yK1 - MASSE.korridor;
    const yZ1 = yK0 - WL;
    if (yZ1 - ya < 3.4) return { grund: 'Die Zimmer an der Rückseite wären weniger als 3.40 m tief.' };
    const yN0 = yK1 + WL;
    let zn: number = MASSE.nassTiefe;
    if (yb - (yN0 + zn + WL) < MASSE.wohnenTiefeMin) zn = MASSE.badTiefe;
    const yN1 = yN0 + zn, yW0 = yN1 + WL;
    if (yb - yW0 < MASSE.wohnenTiefeMin - 1e-6) return { grund: 'Für Wohnen/Essen bleiben weniger als 3.60 m Tiefe.' };
    const eingang = eingangBei(yK0, yK1);
    if (eingang == null) return { grund: 'Der Korridor liegt nicht am Vorplatz des Treppenhauses.' };

    // Nasszeile vom Eingang her: Bad, Dusche/WC ab drei Zimmern, Reduit, Küche bis zum Ende.
    const kuecheMin = 6 / zn;
    let k = Math.min(zimmerMax, 3, zimmerZahl(B - c, Math.min(zimmerMax, 3)));
    const vkMoeglich = (kk: number) => !!vkR && kk < zimmerMax && vk >= MASSE.zimmerBreiteMin && vkTief >= 3.4 && rechteckM2(vkR) >= 10;
    // Ab 4.5 Zimmern (drei Zimmer und mehr) Bad und separates WC (Programm Unteraffoltern III).
    const mitDusche = (kk: number) => kk + (vkMoeglich(kk) ? 1 : 0) >= 3;
    const nassBreite = (dB: number) => MASSE.badBreite + WL + (dB ? dB + WL : 0) + kuecheMin;
    const nassPasst = (kk: number) => nassBreite(0) <= B + 1e-6 && kk >= 0;
    while (k > 0 && !nassPasst(k)) k--;
    if (k === 0 || !nassPasst(k)) return { grund: `Der Streifen ist mit ${B.toFixed(2)} m zu schmal für Bad und Küche nebeneinander.` };
    const breiten = teilen(B - c, k)!;
    let u = c;
    breiten.forEach((w, i) => {
      // Ein einzelnes Zimmer über 4.60 m Breite: der Rest wird Ankleide vom Korridor aus (Zimmer nicht 22 m² neben 12 m²).
      const zw = w > MASSE.zimmerBreiteMax + 0.3 ? Math.min(MASSE.zimmerBreiteMax, w - MASSE.reduitBreite - WL) : w;
      const rest = w - zw - WL;
      // Die Ankleide liegt innen am Korridor (1.60 m tief); was davor an der Fassade bleibt, ist Fensternische des Zimmers.
      const ankT = 1.6, nischeDa = zw < w && yZ1 - ya - ankT - WL >= 1.0;
      const zTeile = [U(u, ya, u + zw, yZ1)];
      if (nischeDa) zTeile.push(U(u + zw, ya, u + w, yZ1 - ankT - WL));
      raeume.push(raum('zimmer', 'Zimmer', zTeile, 'HNF'));
      tueren.push(tuerY(u + Math.min(zw - 0.6, 0.55 + MASSE.tuerZimmer / 2), yK0, MASSE.tuerZimmer, -1));
      if (zw < w) {
        raeume.push(raum('reduit', 'Ankleide', [U(u + zw + WL, nischeDa ? yZ1 - ankT : ya, u + w, yZ1)], 'NNF'));
        tueren.push(tuerY(u + zw + WL + rest / 2, yK0, 0.7, -1));
      }
      u += w + (i < breiten.length - 1 ? WL : 0);
    });
    raeume.push(raum('korridor', 'Korridor', [U(c, yK0, B, yK1)], 'VF'));
    let un = 0;
    raeume.push(raum('bad', 'Bad', [U(un, yN0, un + MASSE.badBreite, yN1)], 'NNF'));
    tueren.push(tuerY(Math.max(un + 0.65, c + 0.55), yN0, MASSE.tuerZimmer, 1));
    un += MASSE.badBreite + WL;
    // Dusche/WC 1.80 m; ist die Nasszeile dafür zu schmal, ein WC mit Lavabo von 1.20 m (Annahme, Praxis).
    const dB = !mitDusche(k) ? 0 : nassBreite(MASSE.duscheBreite) <= B + 1e-6 ? MASSE.duscheBreite : nassBreite(MASSE.wcBreite) <= B + 1e-6 ? MASSE.wcBreite : 0;
    const dusche = dB > 0;
    if (dusche) {
      raeume.push(raum('dusche', dB === MASSE.wcBreite ? 'WC' : 'Dusche/WC', [U(un, yN0, un + dB, yN1)], 'NNF'));
      tueren.push(tuerY(un + 0.55, yN0, MASSE.tuerZimmer, 1));
      un += dB + WL;
    }
    if (B - un - kuecheMin >= MASSE.reduitBreite + WL + 0.3) {
      raeume.push(raum('reduit', 'Reduit', [U(un, yN0, un + MASSE.reduitBreite, yN1)], 'NNF'));
      tueren.push(tuerY(un + MASSE.reduitBreite / 2, yN0, 0.7, 1));
      un += MASSE.reduitBreite + WL;
    }
    // Die Küche ist offen zum Wohnen: ohne Wand dazwischen.
    const kueche = U(un, yN0, B, yW0);
    tueren.push(tuerY(un + Math.min(0.6, (B - un) / 2), yN0, MASSE.tuer, 1, true));

    // Vor dem Treppenhaus: ein Zimmer, wenn es Platz hat und die Wohnung noch keine vier Zimmer hat; sonst Wohnen.
    const wohnTeile: Rechteck[] = [kueche];
    let vkZimmer = false;
    if (vkR && vkMoeglich(k)) {
      // Braucht die Wohnung ein WC und hat die Nasszeile keinen Platz, liegt es hinter dem Zimmer, nicht ein Essplatz.
      wohnTeile.push(...vorKernZimmer(vkR, dusche, yW0, yW0, mitDusche(k)));
      vkZimmer = true;
    } else if (vkR) {
      wohnTeile.push(vkR);
      const br = bruecke(yW0, yb);
      if (br) wohnTeile.push(br);
    }
    // Loggia an der Wohnseite, in der Mitte des Wohnens; nur, wo davor noch 3.00 m Wohnen bleiben.
    const wohnTief = yb - yW0;
    const loggiaB = Math.min(MASSE.loggiaBreite, B - 1.2 - 2 * WL);
    let loggia: Rechteck | null = null;
    if (!lage.ohneLoggia && wohnTief - MASSE.loggiaTiefe - WL >= 3.0 && loggiaB >= 2.4) {
      // An der Wohnungstrennwand am Ende des Streifens: der Wohnraum bleibt ein Rechteck mit einer Ecke für die Loggia.
      const um = B - loggiaB;
      loggia = U(um, yb - MASSE.loggiaTiefe, B, yb);
      wohnTeile.push(U(0, yW0, um - WL, yb), U(um - WL, yW0, B, yb - MASSE.loggiaTiefe - WL));
    } else {
      wohnTeile.push(U(0, yW0, B, yb));
      if (!lage.ohneLoggia) hinweise.push('ohne Loggia: das Wohnen wäre sonst weniger als 3.00 m tief');
    }
    const wek = raum('wohnen', 'Wohnen/Essen/Küche', wohnTeile, 'HNF');
    wek.kueche = rechteckM2(kueche);
    wek.kuecheZone = kueche;
    raeume.push(wek);
    if (loggia) raeume.push(raum('loggia', 'Loggia', [loggia], 'AF'));
    zimmer = k + (vkZimmer ? 1 : 0);
    tueren.push(tuerX(c - WT, c, eingang, MASSE.tuer, 1));
    return fertig(eingang);
  }

  if (muster === 'ohne') {
    const zb = Math.min(4.0, D - WL - 4.2);
    if (zb < 3.4) return { grund: 'Das Geschoss ist zu wenig tief für Zimmer an der Rückseite.' };
    const yZ1 = ya + zb, yF0 = yZ1 + WL;
    const eingang = eingangBei(yF0, yb);
    if (eingang == null) return { grund: 'Wohnen/Essen liegt nicht am Vorplatz des Treppenhauses.' };
    // Was neben dem Bad für ein Reduit zu schmal ist (unter 1.00 m), gehört im gegliederten Haus zum Bad, sonst stand dort 0.50 m Mauer.
    const schmal = B - c >= 2.2 && B - c - 2.2 - WL < 1.0, badB = lage.knappesBad && schmal ? B - c : 2.2;
    const badHinten = B - c >= badB + WL + MASSE.zimmerBreiteMin;
    // Schmaler Streifen: hinten nur Bad und Reduit, das Zimmer liegt vor dem Treppenhaus.
    const nurNass = !badHinten && B - c >= badB && vkR && zimmerMax >= 1 && vk >= MASSE.zimmerBreiteMin && vkTief >= 2.8 && rechteckM2(vkR) >= 10;
    const badVorKern = !badHinten && !nurNass && vkR && vk >= MASSE.badBreite + 1 && vkTief >= MASSE.badTiefe + 2.5;
    if (!badHinten && !badVorKern && !nurNass) return { grund: `Der Streifen ist mit ${B.toFixed(2)} m zu schmal für Bad und Zimmer.` };
    let u = c;
    // Das Bad liegt innen, am Wohnen (2.50 m tief); was dahinter an der Fassade bleibt, wird Nische des Zimmers
    // daneben, nicht Nebenraum an der Fassade.
    const badT = MASSE.badBreite;
    const nische = badHinten && zb - badT - WL >= 1.0;
    const davor = nurNass && !!lage.knappesBad && zb - badT - WL >= 1.0;
    if (badHinten || nurNass) {
      raeume.push(raum('bad', 'Bad', [davor ? U(c, ya, c + badB, ya + badT) : U(c, nische ? yZ1 - badT : ya, c + badB, yZ1)], 'NNF'));
      tueren.push(tuerY(c + 0.65, davor ? ya + badT + WL : yF0, MASSE.tuerZimmer, -1));
      u = c + badB + WL;
    }
    const nischeR = nische ? U(c, ya, c + badB + WL, yZ1 - badT - WL) : null;
    // Reduit höchstens 1.60 m breit (rund 2 m² genügen, HFA: nicht unter 1.40 m); der Rest gehört dem Wohnen.
    let reduitRest: Rechteck | null = null;
    if (nurNass && B - u >= 1.0) {
      const rb = Math.min(B - u, 1.6);
      raeume.push(raum('reduit', 'Reduit', [U(u, ya, u + rb, yZ1)], 'NNF'));
      tueren.push(tuerY(u + Math.min(0.6, rb / 2), yF0, 0.7, -1));
      if (B - u - rb - WL >= 1.0) reduitRest = U(u + rb + WL, ya, B, yF0);
    }
    const k = nurNass ? 0 : Math.min(zimmerMax, zimmerZahl(B - u, Math.min(zimmerMax, 3)));
    if (k === 0 && !nurNass) return { grund: `Für ein Zimmer von 3.00 m Breite fehlt Platz (${(B - u).toFixed(2)} m).` };
    // Ein Zimmer über 4.60 m Breite: der Rest geht ans Wohnen (offen, als Essplatz an der Rückseite).
    const zimmerRest: Rechteck[] = [];
    teilen(B - u, k)!.forEach((w, i) => {
      const zw = w > MASSE.zimmerBreiteMax + 0.3 ? Math.min(MASSE.zimmerBreiteMax, w - 1.2 - WL) : w;
      const teile = [U(u, ya, u + zw, yZ1)];
      if (i === 0 && nischeR) teile.push(nischeR);
      raeume.push(raum('zimmer', 'Zimmer', teile, 'HNF'));
      tueren.push(tuerY(u + Math.min(zw - 0.6, 0.55 + MASSE.tuerZimmer / 2), yF0, MASSE.tuerZimmer, -1));
      if (zw < w) zimmerRest.push(U(u + zw + WL, ya, u + w, yF0));
      u += w + WL;
    });
    const wohnTeile: Rechteck[] = [...zimmerRest, ...(reduitRest ? [reduitRest] : []), ...(davor ? [U(c, ya + badT + WL, c + badB, yF0)] : [])];
    let vkZimmer = false;
    if (vkR && badVorKern) {
      const bad = U(-WT - MASSE.badBreite, vkY0, -WT, vkY0 + MASSE.badTiefe + 0.3);
      raeume.push(raum('bad', 'Bad', [bad], 'NNF'));
      tueren.push(tuerY(-WT - MASSE.badBreite + 0.65, vkY0 + MASSE.badTiefe + 0.3 + WL, MASSE.tuerZimmer, -1));
      wohnTeile.push(U(-WT - vk, vkY0, -WT - MASSE.badBreite - WL, vkY0 + MASSE.badTiefe + 0.3), U(-WT - vk, vkY0 + MASSE.badTiefe + 0.3 + WL, -WT, yb));
      const br = bruecke(yF0, yb); if (br) wohnTeile.push(br);
    } else if (vkR && (nurNass || k < zimmerMax) && vk >= MASSE.zimmerBreiteMin && vkTief >= 2.8 && rechteckM2(vkR) >= 10) {
      wohnTeile.push(...vorKernZimmer(vkR, k < 2, Math.max(vkY0, yF0), yF0));
      vkZimmer = true;
    } else if (vkR) {
      wohnTeile.push(vkR);
      const br = bruecke(yF0, yb); if (br) wohnTeile.push(br);
    }
    const tief = yb - yF0;
    const loggiaB = Math.min(MASSE.loggiaBreite, B - 1.2 - 2 * WL);
    let loggia: Rechteck | null = null;
    if (!lage.ohneLoggia && tief - MASSE.loggiaTiefe - WL >= 3.0 && loggiaB >= 2.4) {
      const um = B - loggiaB;
      loggia = U(um, yb - MASSE.loggiaTiefe, B, yb);
      wohnTeile.push(...biss(0, yF0, um - WL, yb), U(um - WL, yF0, B, yb - MASSE.loggiaTiefe - WL));
    } else {
      wohnTeile.push(...biss(0, yF0, B, yb));
      if (!lage.ohneLoggia) hinweise.push('ohne Loggia: das Wohnen wäre sonst weniger als 3.00 m tief');
    }
    const wek = raum('wohnen', 'Wohnen/Essen/Küche', wohnTeile, 'HNF');
    // Die Küche ist eine Zeile an der Rückwand des Wohnens: 2.40 m tief (mit Bedienfläche), so breit wie das Bad.
    wek.kueche = Math.min(2.4, tief) * 2.5;
    // Die Küchenzeile vor dem Bad: Küche und Bad teilen die Steigzone.
    wek.kuecheZone = U(c, yF0, Math.min(c + 2.5, B), yF0 + Math.min(2.4, tief));
    raeume.push(wek);
    if (loggia) raeume.push(raum('loggia', 'Loggia', [loggia], 'AF'));
    zimmer = k + (vkZimmer ? 1 : 0);
    tueren.push(tuerX(c - WT, c, eingang, MASSE.tuer, 1));
    return fertig(eingang);
  }

  if (muster === 'eck') return planeEck();

  // ---- einbündig: alles an der Wohnseite nebeneinander. Mit Lärm an der Rückseite (`laerm`) ebenso, nur liegt der
  // Korridor auf der Höhe des Vorplatzes und die Nebenraumschicht dahinter reicht bis an die Strassenfassade.
  if (D < 3.4) return { grund: 'Das Geschoss ist weniger als 3.40 m tief.' };
  const eingang = eingangBei(ya, yb);
  if (eingang == null) return { grund: 'Das Geschoss liegt nicht am Vorplatz des Treppenhauses.' };
  const laerm = muster === 'laerm';
  // Ab 6.64 m Tiefe: hinten Bad und Abstellräume, davor ein Korridor, an der Wohnseite die Zimmer. Sonst nur ein
  // Zimmer, direkt vom Wohnen aus (ein zweites wäre nur durch das erste erreichbar).
  const tief = laerm || D >= MASSE.badTiefe + WL + MASSE.korridor + WL + 3.4 - 1e-6;
  // Mit Lärm: das Wohnen reicht als Essen/Küche hinter Bad und Reduit bis an die Strasse; vorn genügt ein schmalerer Teil.
  // Mit Lärm wird der Bereich vor dem Treppenhaus an der ruhigen Seite ein Zimmer (höchstens 16.5 m², Jury 18. Dezember).
  // Breiter als 16.5 m² ÷ Tiefe: der Rest daneben bleibt Wohnen.
  const vkZT = vkR ? Math.min(4.6, yb - vkY0) : 0;
  const vkZB0 = vkR ? Math.min(vk, 16.5 / Math.max(vkZT, 1e-6)) : 0;
  const vkZ = laerm && !!vkR && vkZB0 >= MASSE.zimmerBreiteMin - 1e-6 && vkZB0 * vkZT >= 10 && zimmerMax >= 2;
  const wekMin = Math.max(c ? c + 1.6 : 0, laerm ? (vkDa && !vkZ ? 1.5 : 3.0) : vkDa ? 3.0 : 4.0);
  // Mit Lärm: Zimmer an der ruhigen Seite 4.60 m tief (Annahme wie «zimmerTiefe» mit Schrankzone), davor der Korridor,
  // offen zum Wohnen; dahinter Bad und Reduit, und hinter diesen Essen/Küche an der Strassenfassade.
  const zTief = Math.max(3.4, Math.min(4.6, D - MASSE.badTiefe - 2 * WL - MASSE.korridor));
  const yKo0 = laerm ? yb - zTief - WL - MASSE.korridor : ya + MASSE.badTiefe + WL, yKo1 = yKo0 + MASSE.korridor, yZ0 = tief ? yKo1 + WL : Math.max(ya, yb - 5.0);
  const nebenTief = yKo0 - WL - ya;
  if (laerm && nebenTief < MASSE.badTiefe - 1e-6) return { grund: 'Die Nebenraumschicht an der Strasse wäre weniger als 1.80 m tief.' };
  // Bad und Reduit am Korridor, 1.80 m tief; was dahinter bleibt, ab 2.40 m, wird Essen/Küche an der Strasse. Ohne
  // diesen Puffer stiesse das Bad an die Fassade (Jury 18. Dezember: nicht an die Fassade): dann nicht dieses Muster.
  const essenHinten = laerm && nebenTief - MASSE.badTiefe - WL >= 2.4 - 1e-6;
  if (laerm && !essenHinten) return { grund: 'Hinter Bad und Reduit bleibt keine Küche als Puffer zur Strasse.' };
  const yBad0 = essenHinten ? yKo0 - WL - MASSE.badTiefe : ya;
  let k = 0, breiten: number[] = [];
  for (let kk = Math.min(zimmerMax, 3); kk >= 1; kk--) {
    if (!tief && kk >= 2) continue;
    const rest = B - wekMin - kk * WL;
    // Mit Lärm liegt das Wohnen neben den Zimmern an der ruhigen Seite: Zimmer nahe 3.60 m, der Rest bleibt dem Wohnen.
    const w = Math.min(laerm ? 3.8 : MASSE.zimmerBreiteMax, rest / kk);
    if (w >= MASSE.zimmerBreiteMin && w * (yb - yZ0) >= 10) { k = kk; breiten = Array.from({ length: kk }, () => w); break; }
  }
  const wekB = B - breiten.reduce((a, b) => a + b + WL, 0);
  const wekTeile: Rechteck[] = [];
  let vkVerbraucht = false;
  let loggia: Rechteck | null = null;
  if (tief && k >= 1) {
    // Mit Lärm: die Loggia an der ruhigen Seite, an der Wand zum Treppenhaus, wo davor noch 3.00 m Wohnen bleiben.
    const lb = Math.min(MASSE.loggiaBreite, wekB - 1.2 - WL);
    // Nur, wo die Wand zum Treppenhaus zugleich die Grenze der Wohnung ist (Loggia an der Trennwand, Jury 18. Dezember).
    if (laerm && !lage.ohneLoggia && !vkR && lb >= 2.4 && yb - ya - MASSE.loggiaTiefe - WL >= 3.0) {
      loggia = U(0, yb - MASSE.loggiaTiefe, lb, yb);
      wekTeile.push(U(lb + WL, ya, wekB, yb), ...biss(0, ya, lb + WL, yb - MASSE.loggiaTiefe - WL));
    } else {
      wekTeile.push(...biss(0, ya, wekB, yb));
      if (laerm && !lage.ohneLoggia) hinweise.push(vkR ? 'ohne Loggia: an der Trennwand liegt hier das Zimmer vor dem Treppenhaus' : 'ohne Loggia: das Wohnen ist zu schmal');
    }
    // Hinten: Bad, daneben ein Abstellraum; davor der Korridor, offen zum Wohnen.
    const u0 = wekB + WL;
    // Bleibt neben dem Bad weniger als 1.00 m, wird das Bad so breit: ein schmalerer Rest wäre kein Raum.
    const badB = B - (u0 + MASSE.badBreite + WL) < 1.0 ? B - u0 : MASSE.badBreite;
    const bt = laerm ? yKo0 - WL - yBad0 : MASSE.badTiefe;
    const yb0 = laerm ? yBad0 : ya;
    raeume.push(raum('bad', 'Bad', [U(u0, yb0, u0 + badB, yb0 + bt)], 'NNF'));
    tueren.push(tuerY(u0 + 0.65, yKo0, MASSE.tuerZimmer, -1));
    let r0 = u0 + badB + WL;
    // Ab 4.5 Zimmern ein separates WC neben dem Bad (Programm Unteraffoltern III), dann ein Reduit von höchstens 2.40 m
    // Breite; was bleibt, gehört zu Essen/Küche dahinter (Lachen, 24. Dezember: Reduit 12.5 m² neben 1.40 m Küche).
    // Ebenso, wo das Reduit sonst über 8 m² gross würde (tiefhaus.ts, vordere Wohnungen: 10 m²).
    if ((k + (vkZ ? 1 : 0) >= 3 || (!essenHinten && (B - r0) * bt > 8)) && B - r0 >= MASSE.wcBreite) {
      const wb = B - (r0 + MASSE.wcBreite + WL) < 1.0 ? B - r0 : MASSE.wcBreite;
      raeume.push(raum('dusche', wb >= MASSE.duscheBreite ? 'Dusche/WC' : 'WC', [U(r0, yb0, r0 + wb, yb0 + bt)], 'NNF'));
      tueren.push(tuerY(r0 + 0.55, yKo0, 0.7, -1));
      r0 += wb + WL;
    }
    if (B - r0 >= 1.0) {
      const ende = essenHinten && B - r0 - 2.4 - WL >= 1.2 ? r0 + 2.4 : B;
      // Bleibt auch neben dem WC mehr als 8 m², werden es zwei Räume mit eigener Tür, wie sonst nirgends ein Reduit über 8 m².
      const stuecke = (ende - r0) * bt > 8 ? [[r0, (r0 + ende - WL) / 2], [(r0 + ende + WL) / 2, ende]] : [[r0, ende]];
      stuecke.forEach(([p, q], i) => {
        raeume.push(raum('reduit', i ? 'Abstellraum' : 'Reduit', [U(p, yb0, q, yb0 + bt)], 'NNF'));
        tueren.push(tuerY(p + Math.min(0.5, (q - p) / 2), yKo0, 0.7, -1));
      });
      if (ende < B) wekTeile.push(U(ende + WL, yBad0 - WL, B, yb0 + bt));
    }
    raeume.push(raum('korridor', 'Korridor', [U(wekB, yKo0, B, yKo1)], 'VF'));
    if (essenHinten) wekTeile.push(U(wekB, ya, B, yBad0 - WL));
    let u = u0;
    for (const w of breiten) {
      raeume.push(raum('zimmer', 'Zimmer', [U(u, yZ0, u + w, yb)], 'HNF'));
      tueren.push(tuerY(u + Math.min(w - 0.6, 0.55 + MASSE.tuerZimmer / 2), yZ0, MASSE.tuerZimmer, 1));
      u += w + WL;
    }
  } else {
    const badIn = D - MASSE.badTiefe - WL >= 1.5 && wekB >= MASSE.badBreite + 1.2;
    const badImVorKern = !badIn && vkR && vk >= MASSE.badBreite + 1 && vkTief >= MASSE.badTiefe + 1.5;
    if (!badIn && !badImVorKern) return { grund: 'Für ein Bad von 2.50 × 1.80 m neben Wohnen/Essen fehlt Platz.' };
    if (badIn) {
      const b0 = wekB - MASSE.badBreite;
      raeume.push(raum('bad', 'Bad', [U(b0, ya, wekB, ya + MASSE.badTiefe)], 'NNF'));
      tueren.push(tuerY(b0 + 0.65, ya + MASSE.badTiefe + WL, MASSE.tuerZimmer, -1));
      wekTeile.push(...biss(0, ya, b0 - WL, yb), U(b0 - WL, ya + MASSE.badTiefe + WL, wekB, yb));
    } else if (wekB > 0.3) {
      wekTeile.push(...biss(0, ya, wekB, yb));
    }
    let u = wekB + WL;
    // Hinter dem Zimmer ein Abstellraum ab 0.90 m Tiefe; ist es weniger, reicht das Zimmer bis an die Rückwand.
    const mitAbstell = yZ0 - WL - ya >= 0.9;
    for (const w of breiten) {
      raeume.push(raum('zimmer', 'Zimmer', [U(u, mitAbstell ? yZ0 : ya, u + w, yb)], 'HNF'));
      // Neben dem Bad beginnt das Wohnen erst vor dessen Wand: die Tür liegt ganz davor (vorher halb hinter der Wand).
      tueren.push(tuerX(u - WL, u, Math.min(yb - 0.6, Math.max(yZ0 + 1.0, badIn ? ya + MASSE.badTiefe + WL + 0.55 : 0)), MASSE.tuerZimmer, 1));
      if (mitAbstell) {
        raeume.push(raum('reduit', 'Abstellraum', [U(u, ya, u + w, yZ0 - WL)], 'NNF'));
        tueren.push(tuerY(u + w / 2, yZ0, 0.7, -1));
      }
      u += w + WL;
    }
    if (vkR && badImVorKern) {
      raeume.push(raum('bad', 'Bad', [U(-WT - MASSE.badBreite, vkY0, -WT, vkY0 + MASSE.badTiefe)], 'NNF'));
      tueren.push(tuerY(-WT - MASSE.badBreite + 0.65, vkY0 + MASSE.badTiefe + WL, MASSE.tuerZimmer, -1));
      wekTeile.push(U(-WT - vk, vkY0, -WT - MASSE.badBreite - WL, vkY0 + MASSE.badTiefe), U(-WT - vk, vkY0 + MASSE.badTiefe + WL, -WT, yb));
      vkVerbraucht = true;
    }
  }
  let vkZimmer = 0;
  if (vkR && vkZ && tief && k >= 1) {
    // Zimmer vorn im Bereich vor dem Treppenhaus; was dahinter bleibt, gehört zum Wohnen (Garderobe beim Eingang).
    // Ein Rest unter 0.80 m Tiefe oder 0.30 m Breite gehört zum Zimmer: sonst stünde dort eine graue Fläche ohne Namen.
    const zv = Math.max(vkY0, yZ0), z0 = zv - WL - vkY0 > 0.8 ? zv : vkY0, vkZB = vk - vkZB0 - WL > 0.3 ? vkZB0 : vk;
    raeume.push(raum('zimmer', 'Zimmer', [U(-WT - vk, z0, -WT - vk + vkZB, yb)], 'HNF'));
    if (z0 - WL - vkY0 > 0.8) wekTeile.push(U(-WT - vk, vkY0, -WT, z0 - WL));
    if (vk - vkZB - WL > 0.3) wekTeile.push(U(-WT - vk + vkZB + WL, z0 - WL, -WT, yb));
    const br = bruecke(ya, yb); if (br) wekTeile.push(br);
    tueren.push(tuerY(-WT - vk + vkZB / 2, z0, MASSE.tuerZimmer, 1));
    vkZimmer = 1;
  } else if (vkR) {
    if (!vkVerbraucht) wekTeile.push(vkR);
    const br = bruecke(ya, yb); if (br) wekTeile.push(br);
  }
  if (!wekTeile.length) return { grund: 'Für Wohnen/Essen bleibt kein Platz.' };
  const wek = raum('wohnen', 'Wohnen/Essen/Küche', wekTeile, 'HNF');
  wek.kueche = Math.min(2.4, D) * 2.5;
  // Die Küchenzeile an der Wand zum Bad (Steigzone), auch in der Kleinwohnung gezeichnet (Kochnische).
  wek.kuecheZone = kuecheAmBad(wekTeile, raeume.find(r => r.art === 'bad')?.teile[0]);
  raeume.push(wek);
  if (loggia) raeume.push(raum('loggia', 'Loggia', [loggia], 'AF'));
  zimmer = k + vkZimmer;
  tueren.push(tuerX(c - WT, c, eingang, MASSE.tuer, 1));
  return fertig(eingang);

  /**
   * Über Eck (u = 0 am Treppenhaus, u = B an der Stirnfassade; ya Strasse und Sonne, yb ruhige Seite):
   *
   *   yb  | Gang | Zimmer | Zimmer |  Wohnen  |      ruhige Seite
   *       |      |--------+--------|  Essen   |
   *       | Korridor (am Vorplatz) ---+       ⌐ Stirnseite zur Sonne
   *       | Bad | Reduit |          | Loggia   |
   *   ya  | Arbeitsküche ............|          |      Strasse und Sonne
   *
   * Der Korridor liegt auf der Höhe des Vorplatzes (dort ist die Wohnungstür) und führt ins Wohnen. Gehört der
   * Bereich vor dem Treppenhaus dazu, wird er ein Zimmer an der ruhigen Seite, erschlossen über einen Gang am
   * Treppenhaus. Kein Bad an der Fassade (Jury 18. Dezember): die Küchenzeile liegt davor (0.60 m Korpus und 1.20 m
   * Bedienfläche, WBS 2015 «Kochbereich»).
   */
  function planeEck(): Ergebnis {
    if (!st.ecke) return { grund: 'Über Eck geht nur eine Wohnung an der Stirnseite.' };
    if (c && vkR) return { grund: 'Der Eingangsraum des Hauses nimmt dem Gang zum Zimmer vor dem Treppenhaus den Platz.' };
    const KO = 1.3;
    const yKo1 = vorplatz[1], yKo0 = yKo1 - KO;
    const tuerBei = eingangBei(yKo0, yKo1);
    if (tuerBei == null) return { grund: 'Der Korridor liegt nicht am Vorplatz des Treppenhauses.' };
    const yZ0 = yKo1 + WL;
    if (yb - yZ0 < 3.4 - 1e-6) return { grund: 'Die Zimmer an der ruhigen Seite wären weniger als 3.40 m tief.' };
    const yBad1 = yKo0 - WL, yBad0 = yBad1 - MASSE.badTiefe, yK1 = yBad0 - WL;
    if (yK1 - ya < 1.8 - 1e-6) return { grund: 'Vor Bad und Reduit bleibt an der Strasse keine Küchenzeile (1.80 m).' };
    // Der Gang zum Zimmer vor dem Treppenhaus, am Treppenhaus entlang zur ruhigen Seite.
    const mitVk = !!vkR && zimmerMax >= 2 && vk >= MASSE.zimmerBreiteMin && yb - vkY0 >= 3.0;
    const GA = 1.2;
    const uz0 = mitVk ? GA + WL : 0;
    // Zimmer an der ruhigen Seite: jedes erreicht seine Tür vom Korridor aus; der Korridor endet am Wohnen/Essen, das an
    // der Stirnseite mindestens 3.00 m breit bleibt. Was die Zimmer an der ruhigen Seite frei lassen, gehört dem Wohnen.
    const wekMinB = 3.0, uKmin = c + MASSE.badBreite + WL;
    let k = 0, w = 0, uK = 0;
    for (let kk = Math.min(zimmerMax - (mitVk ? 1 : 0), 3); kk >= 1; kk--) {
      const voll = (B - uz0 - (kk - 1) * WL) / kk;
      const passt = kk === 1 ? Infinity : (B - wekMinB - MASSE.tuerZimmer - 0.3 - uz0) / (kk - 1) - WL;
      const ww = Math.min(MASSE.zimmerBreiteMax, voll, passt);
      if (ww < MASSE.zimmerBreiteMin - 1e-6 || ww * (yb - yZ0) < 10) continue;
      const letzter = uz0 + (kk - 1) * (ww + WL);
      const uKk = Math.max(letzter + MASSE.tuerZimmer + 0.3, uKmin);
      if (B - uKk < wekMinB - 1e-6) continue;
      k = kk; w = ww; uK = uKk; break;
    }
    if (!k && !mitVk) return { grund: 'An der ruhigen Seite hat neben Wohnen/Essen kein Zimmer Platz.' };
    if (!k) uK = Math.max(uKmin, B - 5.0);
    const uZ1 = k ? uz0 + k * w + (k - 1) * WL : uz0 - WL;
    // Bad und Reduit am Korridor, zwischen Treppenhaus und Wohnen.
    const nassB = uK - WL;
    if (nassB - c < MASSE.badBreite - 1e-6) return { grund: 'Zwischen Treppenhaus und Wohnen hat das Bad keinen Platz.' };
    raeume.push(raum('bad', 'Bad', [U(c, yBad0, c + MASSE.badBreite, yBad1)], 'NNF'));
    tueren.push(tuerY(c + 0.65, yKo0, MASSE.tuerZimmer, -1));
    let un = c + MASSE.badBreite + WL;
    const mitWc = k + (mitVk ? 1 : 0) >= 3 && nassB - un >= MASSE.wcBreite;
    if (mitWc) {
      raeume.push(raum('dusche', 'WC', [U(un, yBad0, un + MASSE.wcBreite, yBad1)], 'NNF'));
      tueren.push(tuerY(un + 0.55, yKo0, 0.7, -1));
      un += MASSE.wcBreite + WL;
    }
    if (nassB - un >= 1.0) {
      raeume.push(raum('reduit', 'Reduit', [U(un, yBad0, nassB, yBad1)], 'NNF'));
      tueren.push(tuerY(un + Math.min(0.5, (nassB - un) / 2), yKo0, 0.7, -1));
    }
    const gang = [U(c, yKo0, uK, yKo1)];
    if (mitVk) gang.push(U(0, yKo1, GA, Math.min(yb - 1.0, vkY0 + 2.2)));
    raeume.push(raum('korridor', 'Korridor', gang, 'VF'));
    for (let i = 0; i < k; i++) {
      const u = uz0 + i * (w + WL);
      raeume.push(raum('zimmer', 'Zimmer', [U(u, yZ0, u + w, yb)], 'HNF'));
      tueren.push(tuerY(Math.min(u + w - 0.5, Math.max(u + 0.5, c ? c + 0.5 : 0, Math.min(uK - 0.5, u + 0.55 + MASSE.tuerZimmer / 2))), yZ0, MASSE.tuerZimmer, 1));
    }
    let vkZimmer = 0;
    if (mitVk && vkR) {
      // Höchstens rund 16.5 m² (Jury 18. Dezember); was dahinter bleibt, ist Ankleide. Der Rest des Gangs gehört dazu.
      // Bleibt dahinter weniger als eine Ankleide (0.90 m), gehört der Rest zum Zimmer: sonst eine graue Fläche ohne Namen
      // (Kloten, Lindengartenstrasse, 24. Dezember: 5.40 × 1.00 m).
      const zt0 = Math.min(yb - vkY0, Math.max(3.0, 16.5 / vk)), zt = yb - zt0 - WL - vkY0 >= 0.9 ? zt0 : yb - vkY0;
      const z0 = yb - zt;
      const zTeile = [U(-WT - vk, z0, -WT, yb)];
      const gEnd = Math.min(yb - 1.0, vkY0 + 2.2);
      raeume.push(raum('zimmer', 'Zimmer', zTeile, 'HNF'));
      tueren.push(tuerX(-WT, 0, Math.max(z0 + 0.55, Math.min(gEnd - 0.55, z0 + 0.6)), MASSE.tuerZimmer, -1));
      if (z0 - WL - vkY0 >= 0.9) {
        raeume.push(raum('reduit', 'Ankleide', [U(-WT - vk, vkY0, -WT, z0 - WL)], 'NNF'));
        tueren.push(tuerX(-WT, 0, vkY0 + Math.min(0.55, (z0 - WL - vkY0) / 2), 0.7, -1));
      }
      // Was am Gang bis zur Fassade bleibt, wird Nische des ersten Zimmers an der ruhigen Seite (oder Reduit).
      if (yb - (gEnd + WL) >= 1.0) {
        raeume.push(raum('reduit', 'Abstellraum', [U(0, gEnd + WL, GA, yb)], 'NNF'));
        tueren.push(tuerY(GA / 2, gEnd + WL, 0.7, 1));
      }
      vkZimmer = 1;
    }
    // Wohnen/Essen: an der Stirnseite über die Tiefe bis zum Korridor, dazu die Küchenzeile an der Strasse; wo an der
    // ruhigen Seite kein Zimmer mehr steht, reicht es bis dorthin.
    const wekTeile: Rechteck[] = [U(c, ya, uK, yK1)];
    const wohnHinten = U(uK, ya, B, yKo1);
    const xV = uZ1 + WL;
    const wohnVorn = xV < B - 0.3 ? U(xV, yKo1, B, yb) : null;
    // Loggia über Eck an der Stirnseite: an der Ecke zur Strasse (Sonne) oder zur ruhigen Seite, wo mehr Sonne und Ruhe ist.
    const LT = MASSE.loggiaTiefe, LB = MASSE.loggiaBreite;
    const seitenVon = (r: Rechteck): Seite[] => {
      const a: Seite[] = [];
      if (Math.abs(r.y0 - ya) < 1e-6) a.push('hinten');
      if (Math.abs(r.y1 - yb) < 1e-6) a.push('vorn');
      a.push(s === 1 ? 'ende' : 'anfang');
      return a;
    };
    const kand: { l: Rechteck; teile: Rechteck[] }[] = [];
    if (B - uK - LT - WL >= 1.0 && yKo1 - ya - LB - WL >= 1.0) {
      kand.push({ l: U(B - LT, ya, B, ya + LB), teile: [U(uK, ya, B - LT - WL, yKo1), U(B - LT - WL, ya + LB + WL, B, yKo1), ...(wohnVorn ? [wohnVorn] : [])] });
    }
    if (wohnVorn && B - xV - LT - WL >= 1.0 && yb - yKo1 >= LB + WL - 1e-6) {
      kand.push({ l: U(B - LT, yb - LB, B, yb), teile: [wohnHinten, U(xV, yKo1, B - LT - WL, yb), ...(yb - LB - WL - yKo1 > 0.3 ? [U(B - LT - WL, yKo1, B, yb - LB - WL)] : [])] });
    }
    const wert = lage.aussenWert ?? (() => 0);
    const best = kand.reduce<(typeof kand)[number] | null>((a, c) => (!a || wert(seitenVon(c.l)) > wert(seitenVon(a.l)) + 1e-9 ? c : a), null);
    const mitL = best && !lage.ohneLoggia ? best : null;
    if (mitL) wekTeile.push(...mitL.teile);
    else { wekTeile.push(wohnHinten, ...(wohnVorn ? [wohnVorn] : [])); if (!lage.ohneLoggia) hinweise.push('ohne Loggia: Wohnen/Essen an der Stirnseite ist zu klein dafür'); }
    const wek = raum('wohnen', 'Wohnen/Essen/Küche', wekTeile, 'HNF');
    // Die Küchenzeile an der Innenwand zum Bad (Steigzone), die Fensterwand an der Strasse bleibt frei (Jury
    // 19. Dezember: «die Küche an die Innenwand beim Bad und das Fenster frei lassen»).
    const kz = U(c, ya, Math.min(B - MASSE.loggiaTiefe - WL, c + Math.max(3.3, 6 / (yK1 - ya))), yK1);
    wek.kuecheZone = kz;
    wek.kueche = rechteckM2(kz);
    raeume.push(wek);
    if (mitL) raeume.push(raum('loggia', 'Loggia', [mitL.l], 'AF'));
    zimmer = k + vkZimmer;
    tueren.push(tuerX(c - WT, c, tuerBei, MASSE.tuer, 1));
    return fertig(tuerBei);
  }

  function fertig(eingangY: number): WohnungsPlan {
    return { raeume, tueren, zimmer, muster, eingang: [X(c - WT / 2), eingangY], hinweise };
  }
}

/** Die Küchenzone im Wohnen: 2.50 × 2.40 m im Teil, der dem Bad am nächsten liegt, an dessen Seite. */
function kuecheAmBad(teile: Rechteck[], bad?: Rechteck): Rechteck {
  const m = (r: Rechteck): [number, number] => [(r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2];
  const gross = teile.filter(t => t.x1 - t.x0 >= 1.2 && t.y1 - t.y0 >= 1.2);
  const kand = gross.length ? gross : teile;
  const ziel = bad ? m(bad) : m(kand[0]);
  const t = kand.reduce((a, r) => (Math.hypot(m(r)[0] - ziel[0], m(r)[1] - ziel[1]) < Math.hypot(m(a)[0] - ziel[0], m(a)[1] - ziel[1]) ? r : a));
  const bw = Math.min(2.5, t.x1 - t.x0), bt = Math.min(2.4, t.y1 - t.y0);
  const x0 = Math.min(Math.max(ziel[0] - bw / 2, t.x0), t.x1 - bw);
  const y0 = Math.abs(ziel[1] - t.y0) <= Math.abs(ziel[1] - t.y1) ? t.y0 : t.y1 - bt;
  return { x0, y0, x1: x0 + bw, y1: y0 + bt };
}

/** Ob die Wohnung die Mindestfläche für Wohnen/Essen/Küche ihrer Zimmerzahl hat (Annahme, weich). */
export const wekGenug = (zimmer: number, wek: number) => wek >= (WEK_MIN[zimmer + 1.5] ?? 36);
export const groesse = (zimmer: number) => GROESSEN[Math.min(5.5, zimmer + 1.5)] ?? GROESSEN[4.5];
