/**
 * Die Wohnungen des Anbaus neben dem bezeichneten Haus, Geschoss um Geschoss (24. Dezember, Abnahme zur Bergstrasse 12
 * in Stäfa: «Es gibt keinen Wohnungsgrundriss. 7 Wohnungen und 517 m² HNF sind Fläche × 0.77»). Hier entsteht der
 * Grundriss einmal: Räume, Türen, Fenster, Küche, Bad, Möbel und Aussenraum. Fläche, Wohnungszahl, Grundriss, Schnitt,
 * Lageplan und Fassaden lesen alle dasselbe.
 *
 * Plan in Metern: x entlang der Fuge (0 bis L), y vom Bestand weg (0 an der Fuge bis T). Das Treppenhaus stösst bei
 * `mitte` an die Seite y = 0; beide Wohnungstüren liegen an seinem Podest, die Trennwand trifft es in der Mitte. Jede
 * Wohnung ist in u gezeichnet: 0 an ihrer Stirnfassade, `B` an der Trennwand.
 *
 *   breit   ab 6.60 m: zwei Zimmer an der Stirnseite, Bad an der Fuge, Wohnen über Eck auf die Gartenseite
 *   schmal  ab 4.60 m: Bad an der Fuge, ein Zimmer an der Stirnseite, Wohnen auf die Gartenseite
 *
 * Im obersten Vollgeschoss führt eine innere Treppe (0.90 m, § 305 Abs. 1 PBG) ins Dachgeschoss: das Treppenhaus in der
 * Fuge reicht nicht unter das Dach, weil an der Traufe keine Tür möglich ist. Masse sind Annahmen, wo nichts steht.
 */
import type { Punkt } from './geometrie';

export interface Rechteck { x0: number; y0: number; x1: number; y1: number }
export type AnbauRaumArt = 'wohnen' | 'zimmer' | 'bad' | 'gang' | 'treppe';
export interface AnbauRaum {
  art: AnbauRaumArt; name: string;
  /** Nummer der Wohnung im Anbau (0-basiert). */
  wohnung: number;
  /** 0 Erdgeschoss; das Dachgeschoss folgt auf die Vollgeschosse. */
  geschoss: number;
  teile: Rechteck[];
  /** Lichte Fläche, m²; im Dachgeschoss ab 1.50 m lichter Höhe. Die innere Treppe zählt nicht. */
  m2: number;
  /** Fensterfläche, m² (§ 302 Abs. 2 PBG: ein Zehntel der Bodenfläche für Wohn- und Schlafräume). */
  licht: number;
}
/** Tür in einer Wand der Dicke `wand`: `achse` x heisst, die Wand läuft in x. `auf`: wohin das Blatt schlägt. */
export interface AnbauTuer { achse: 'x' | 'y'; bei: number; wand: [number, number]; breite: number; auf: 1 | -1; ohneBlatt?: boolean; wohnung: number; geschoss: number; haupt?: boolean }
export type FensterArt = 'fenster' | 'fenstertuer' | 'giebel' | 'lukarne';
/** Ein Fenster in der Fassade: Mitte auf der Aussenfläche, Seite, Mass; `z0`/`z1` über ±0.00 (Boden des Bestands). */
export interface AnbauFenster { seite: 'fuge' | 'garten' | 'anfang' | 'ende'; bei: number; b: number; z0: number; z1: number; art: FensterArt; laden: boolean; geschoss: number; wohnung: number }
export type AnbauMoebelArt = 'bett' | 'schrank' | 'tisch' | 'stuhl' | 'sofa' | 'kueche' | 'wc' | 'lavabo' | 'dusche' | 'wanne' | 'herd' | 'spuele';
export interface AnbauMoebel { art: AnbauMoebelArt; r: Rechteck; geschoss: number; wohnung: number }
/** Balkon oder ebenerdiger Platz vor einer Fassade; `z`: Boden über ±0.00. */
export interface AnbauPlatz { wohnung: number; geschoss: number; seite: 'garten' | 'anfang' | 'ende'; r: Rechteck; m2: number; z: number }
export interface AnbauWohnung {
  nr: number; name: string; zimmer: number; geschosse: number[];
  /** Alle Räume der Wohnung ohne Wände und innere Treppe, m²; davon Wohnen und Zimmer (HNF im strengen Sinn von SIA 416). */
  m2: number; wohnZimmer: number; dach: number;
}
export interface AnbauPlan {
  L: number; T: number; mitte: number;
  /** Boden je Geschoss über ±0.00, das Dachgeschoss zuletzt (falls bewohnt). */
  boeden: number[]; vollgeschosse: number; geschossH: number; kniestock: number;
  /** Abstand der Traufwand, ab dem Räume im Dachgeschoss beginnen (1.50 m licht), und Anteil mit 2.30 m; ohne Dachgeschoss null. */
  dach: { rand: number; anteilHoch: number } | null;
  raeume: AnbauRaum[]; tueren: AnbauTuer[]; fenster: AnbauFenster[]; moebel: AnbauMoebel[]; plaetze: AnbauPlatz[];
  /** Innere Treppen: Rechteck, Richtung aufwärts (+y), Steigungen. */
  treppen: { wohnung: number; geschoss: number; r: Rechteck; steigungen: number }[];
  wohnungen: AnbauWohnung[];
  welt: (x: number, y: number) => Punkt;
}

/** Dicke des Dachs, senkrecht gemessen, m (Annahme: Sparren, Dämmung, Ziegel). */
export const DACH_AUFBAU = 0.4;
/** Aussenwand, halbe Wohnungstrennwand, leichte Wand, m (Annahme wie MASSE im Bauprojekt). */
export const WAND = { aussen: 0.4, trenn: 0.125, innen: 0.12 } as const;
/** So breit muss die schmalere Wohnung mindestens sein: 10 m² Zimmer (§ 303 Abs. 1 PBG) neben 1.20 m Gang (§ 305 Abs. 1). */
export const WOHNUNG_MIN_BREITE = 4.6;
/** Ab hier zwei Zimmer an der Stirnseite; darüber hinaus wird keine Wohnung breiter (Annahme). */
export const WOHNUNG_BREIT = 6.6, WOHNUNG_MAX_BREITE = 8.5;
/** Kleinste Haustiefe für diese Grundrisse und Schritt der Suche, m; darunter wird das Wohnen zu schmal. */
export const TIEFE_MIN = 9.375, TIEFE_SCHRITT = 0.125;
/** Innere Treppe: Breite, Auftritt, Steigungen (2.75 m: 18.3 cm). Annahme; 0.90 m nach § 305 Abs. 1 PBG. */
export const INNENTREPPE = { breite: 0.9, auftritt: 0.25, steigungen: 15 } as const;
/** Fenster je Raum: Breite, Höhe, Brüstung; Sturz überall 2.30 m über dem Boden. Annahme. */
export const FENSTER_MASS = { wohnen: { b: 1.2, h: 1.5 }, zimmer: { b: 1.0, h: 1.5 }, bad: { b: 0.6, h: 0.9 }, tuer: { b: 1.8, h: 2.3 }, giebel: { b: 1.0, h: 1.4 }, giebelBad: { b: 0.6, h: 0.9 } } as const;
const STURZ = 2.3;
/** Lukarne: Glas 1.10 × 1.10 m in einer Front von 1.40 m (ortsmodell.ts FASSADE); zusammen höchstens ein Drittel der Fassade (Art. 8 Abs. 3 BZO Stäfa, § 292 PBG). */
export const LUKARNE_GLAS = { b: 1.1, h: 1.1, front: 1.4, anteil: 1 / 3 } as const;
/** Vorsprung im Abstandsbereich: höchstens 2 m tief und auf einem Drittel der Fassadenlänge (§ 260 Abs. 3 PBG, Fassung bis 28. Februar 2017). */
export const BALKON = { tiefe: 2, anteil: 1 / 3, laenge: 3.4 } as const;

/** Wo unter dem Satteldach mit `kniestock` (Oberkante Dach an der Fassade) die lichte Höhe erreicht ist: Abstand von der Fassade und Breite dazwischen. */
export function dachRand(tiefe: number, tan: number, licht: number, kniestock: number): { rand: number; breite: number } {
  const rand = Math.max(0, (licht + DACH_AUFBAU - kniestock) / tan);
  return { rand, breite: Math.max(0, tiefe - 2 * rand) };
}

const m2 = (ts: Rechteck[]) => ts.reduce((s, t) => s + (t.x1 - t.x0) * (t.y1 - t.y0), 0);

export function anbauPlan(o: {
  L: number; T: number; mitte: number; welt: (x: number, y: number) => Punkt;
  egBoden: number; geschossH: number; vollgeschosse: number; dachgeschosse: number;
  tan: number; licht: number; hoch: number; kniestock: number;
  /** Aussennormale je Seite, Grad (0 = Ost): der Aussenraum liegt an der sonnigeren Seite des Wohnens. */
  blick: Record<'anfang' | 'ende' | 'garten', number>;
}): AnbauPlan {
  const { L, T, mitte } = o, W = WAND, oben = o.vollgeschosse - 1;
  const rand = dachRand(T, o.tan, o.licht, o.kniestock), hoch = dachRand(T, o.tan, o.hoch, o.kniestock);
  // § 304 Abs. 3 PBG: die Mindesthöhe über der halben Bodenfläche. Sonst bleibt es ein Estrich.
  const dach = o.dachgeschosse && rand.breite >= 5.6 && hoch.breite >= rand.breite / 2 ? { rand: rand.rand, anteilHoch: hoch.breite / rand.breite } : null;
  const boeden = Array.from({ length: o.vollgeschosse + (dach ? 1 : 0) }, (_, i) => o.egBoden + i * o.geschossH);
  const p: AnbauPlan = { L, T, mitte, boeden, vollgeschosse: o.vollgeschosse, geschossH: o.geschossH, kniestock: o.kniestock, dach, raeume: [], tueren: [], fenster: [], moebel: [], plaetze: [], treppen: [], wohnungen: [], welt: o.welt };
  const seiten = [{ B: mitte, stirn: 'anfang' as const }, { B: L - mitte, stirn: 'ende' as const }];
  // Sonne: je näher an Südsüdwest (247°), desto lieber der Aussenraum (Annahme).
  const sonne = (g: number) => Math.cos(((g - 247) * Math.PI) / 180);
  const amGarten = seiten.map(s => sonne(o.blick.garten) >= sonne(o.blick[s.stirn]));

  seiten.forEach(({ B, stirn }, k) => {
    const X = (u: number) => (stirn === 'anfang' ? u : L - u), spiegel = stirn === 'ende';
    const re = (u0: number, u1: number, y0: number, y1: number): Rechteck => ({ x0: Math.min(X(u0), X(u1)), x1: Math.max(X(u0), X(u1)), y0, y1 });
    const U0 = W.aussen, U1 = B - W.trenn, Y0 = W.aussen, Y1 = T - W.aussen, breit = B >= WOHNUNG_BREIT;
    for (let g = 0; g < o.vollgeschosse; g++) {
      const wohnung = 2 * g + k, mitTreppe = !!dach && g === oben, z = boeden[g];
      const raum = (art: AnbauRaumArt, name: string, teile: Rechteck[], geschoss = g) => p.raeume.push({ art, name, wohnung, geschoss, teile, m2: m2(teile), licht: 0 });
      const tuerY = (u0: number, u1: number, y: number, breite: number, zuStirn: boolean, geschoss = g, ohneBlatt = false) => { const a = Math.min(X(u0), X(u1)), e = Math.max(X(u0), X(u1)); p.tueren.push({ achse: 'y', bei: y, wand: [a, e], breite, auf: (zuStirn !== spiegel ? -1 : 1), wohnung, geschoss, ohneBlatt }); };
      const tuerX = (u: number, y0: number, y1: number, breite: number, auf: 1 | -1, geschoss = g, ohneBlatt = false, haupt = false) => p.tueren.push({ achse: 'x', bei: X(u), wand: [y0, y1], breite, auf, wohnung, geschoss, ohneBlatt, haupt });
      const stelle = (art: AnbauMoebelArt, u0: number, u1: number, y0: number, y1: number, geschoss = g) => p.moebel.push({ art, r: re(u0, u1, y0, y1), geschoss, wohnung });
      const fenster = (seite: AnbauFenster['seite'], bei: number, mass: { b: number; h: number }, art: FensterArt = 'fenster', geschoss = g, laden = true) => {
        const b0 = boeden[geschoss];
        p.fenster.push({ seite, bei: seite === 'fuge' || seite === 'garten' ? X(bei) : bei, b: mass.b, z0: art === 'fenstertuer' ? b0 : b0 + STURZ - mass.h, z1: b0 + STURZ, art, laden, geschoss, wohnung });
        return mass.b * mass.h;
      };
      const F = FENSTER_MASS;
      // Achse von Fenstertür, Balkon und Lukarne der schmalen Wohnung: im Dach liegt dort die Galerie neben dem Bad.
      const uG = U1 - INNENTREPPE.breite - W.innen - 0.545;
      // Wohnungstür vom Podest: 0.65 m neben der Trennwand, so haben beide auf 2.50 m Platz.
      tuerX(B - 0.65, 0, W.aussen, 0.9, 1, g, false, true);
      const tisch = (u: number, y: number, l: number, t: number, laengs: 'u' | 'y') => {
        const [a, b] = laengs === 'u' ? [l, t] : [t, l];
        stelle('tisch', u - a / 2, u + a / 2, y - b / 2, y + b / 2);
        const n = l >= 1.7 ? 3 : 2;
        for (let i = 0; i < n; i++) { const q = (l * (i + 0.5)) / n - l / 2; for (const s of [-1, 1]) { const c = s * (t / 2 + 0.2); const [cu, cy] = laengs === 'u' ? [u + q, y + c] : [u + c, y + q]; stelle('stuhl', cu - 0.21, cu + 0.21, cy - 0.21, cy + 0.21); } }
      };
      let ty0 = 0;
      if (breit) {
        const c0 = U1 - 3.25, c = c0 - W.innen, // Ein flacheres Haus drückt Bad, Flur und Zimmer zusammen (die Zimmer bis 10 m²), ein tieferes gibt dem zweiten Zimmer mehr.
          e = Math.min(0.3, Math.max(0, (10.25 - T) * 0.5)), yA = 3.5 - e, yB = yA + W.innen + Math.max(2.8 - e, 10.05 / (c - U0)) + Math.max(0, (T - 10.25) * 0.4), yW = yB + W.innen;
        ty0 = 3.1;
        const s0 = U1 - INNENTREPPE.breite, sOst = mitTreppe ? s0 - 0.08 : U1;
        raum('zimmer', 'Zimmer', [re(U0, c, Y0, yA)]);
        raum('zimmer', 'Zimmer', [re(U0, c, yA + W.innen, yB)]);
        raum('bad', 'Bad', [re(c0, U1 - 1.37, Y0, 2.43 - e)]);
        raum('gang', 'Entrée', mitTreppe ? [re(U1 - 1.25, U1, Y0, ty0), re(c0, U1 - 1.25, 2.55 - e, ty0), re(c0, sOst, ty0, 4.58 - e)] : [re(U1 - 1.25, U1, Y0, 2.55 - e), re(c0, U1, 2.55 - e, 4.58 - e)]);
        const tEnde = ty0 + (INNENTREPPE.steigungen - 1) * INNENTREPPE.auftritt;
        raum('wohnen', 'Wohnen/Essen/Küche', mitTreppe ? [re(U0, sOst, yW, Math.max(yW, tEnde)), re(U0, U1, Math.max(yW, tEnde), Y1), re(c0, sOst, 4.7 - e, yW)] : [re(U0, U1, yW, Y1), re(c0, U1, 4.7 - e, yW)]);
        tuerY(c, c0, 3.0 - e, 0.8, true); tuerY(c, c0, 4.12 - e, 0.8, true);
        tuerX(c0 + 0.55, 2.43 - e, 2.55 - e, 0.8, 1);
        tuerX(s0 - 0.6, 4.58 - e, 4.7 - e, 0.9, 1, g, true);
        stelle('bett', c - 2.02, c - 0.02, Y0 + 0.15, Y0 + 1.75); stelle('schrank', U0 + 0.1, U0 + 1.9, yA - 0.6, yA);
        stelle('bett', c - 2.02, c - 0.02, yB - 1.42, yB - 0.02); stelle('schrank', U0 + 0.1, U0 + 1.9, yA + W.innen, yA + W.innen + 0.6);
        stelle('wanne', U1 - 1.37 - 0.75, U1 - 1.37, Y0 + 0.05, Y0 + 1.75); stelle('wc', c0 + 0.1, c0 + 0.5, Y0, Y0 + 0.62); stelle('lavabo', c0, c0 + 0.42, Y0 + 0.78, Y0 + 1.33);
        stelle('kueche', c0, s0 - 1.1, 4.7 - e, 5.3 - e); stelle('kueche', c0, c0 + 0.6, 5.3 - e, yB - 0.02); stelle('kueche', c - 1.15, c, yW, yW + 0.6);
        stelle('herd', c0 + 0.05, c0 + 0.55, 5.6 - e, 6.15 - e); stelle('spuele', c0 + 0.7, c0 + 1.2, 4.78 - e, 5.22 - e);
        const ym = (yW + Y1) / 2;
        stelle('sofa', U0 + 0.35, U0 + 2.35, yW + 0.05, yW + 0.9);
        tisch(Math.min(U1 - 1.75, s0 - 0.6), ym + 0.35, 1.8, 0.9, 'u');
        fenster(stirn, 1.7, F.zimmer); fenster(stirn, yB - 1.35, F.zimmer);
        fenster('fuge', 1.9, F.zimmer); fenster('fuge', c0 + 0.7, F.bad, 'fenster', g, false);
        if (amGarten[k]) { fenster(stirn, ym + 0.3, F.wohnen); fenster('garten', U0 + 1.6, F.tuer, 'fenstertuer', g, false); fenster('garten', U1 - 1.75, F.wohnen); }
        else { fenster(stirn, Y1 - 1.2, F.tuer, 'fenstertuer', g, false); fenster('garten', U0 + 1.75, F.wohnen); fenster('garten', U1 - 1.75, F.wohnen); }
      } else {
        const c0 = U1 - 1.2, c = c0 - W.innen, yZ = Math.max(5.92, 2.32 + 10.05 / (c - U0)), yW = yZ + W.innen;
        ty0 = 3.35;
        const s0 = U1 - INNENTREPPE.breite, tEnde = ty0 + (INNENTREPPE.steigungen - 1) * INNENTREPPE.auftritt;
        raum('bad', 'Bad', [re(U0, c, Y0, 2.2)]);
        tuerY(c, c0, 1.75, 0.8, true);
        stelle('dusche', U0, U0 + 0.95, Y0 + 0.02, Y0 + 1.0); stelle('wc', U0 + 1.35, U0 + 1.75, Y0, Y0 + 0.62); stelle('lavabo', U0 + 0.2, U0 + 1.3, 1.75, 2.2);
        fenster('fuge', U0 + 1.55, F.bad, 'fenster', g, false);
        if (mitTreppe) {
          raum('gang', 'Entrée', [re(c0, U1, Y0, ty0)]);
          raum('wohnen', 'Wohnen/Essen/Küche', [re(U0, c, 2.32, ty0), re(U0, s0 - W.innen, ty0, tEnde), re(U0, U1, tEnde, Y1)]);
          tuerY(c, c0, 2.85, 0.9, true, g, true);
          stelle('kueche', U0, U0 + 1.9, 2.32, 2.92); stelle('kueche', U0, U0 + 0.6, 2.92, 3.5); stelle('kueche', s0 - W.innen - 0.6, s0 - W.innen, 3.75, 5.0);
          stelle('herd', U0 + 1.15, U0 + 1.7, 2.37, 2.87); stelle('spuele', U0 + 0.08, U0 + 0.52, 2.95, 3.42);
          tisch(U0 + 1.3, 5.55, 1.6, 0.8, 'y');
        } else {
          raum('zimmer', 'Zimmer', [re(U0, c, 2.32, yZ)]);
          raum('gang', 'Entrée', [re(c0, U1, Y0, yZ)]);
          raum('wohnen', 'Wohnen/Essen/Küche', [re(U0, U1, yW, Y1)]);
          tuerY(c, c0, 3.0, 0.8, true); tuerX(c0 + 0.6, yZ, yW, 0.9, 1, g, true);
          stelle('schrank', U0 + 0.05, U0 + 1.85, 2.32, 2.92); stelle('bett', U0 + 0.6, U0 + 2.2, yZ - 2.02, yZ - 0.02);
          stelle('kueche', U0, c0 + 0.05, yW, yW + 0.6); stelle('herd', U0 + 0.7, U0 + 1.25, yW + 0.05, yW + 0.55); stelle('spuele', U0 + 1.7, U0 + 2.2, yW + 0.08, yW + 0.5);
          tisch(U1 - 1.35, yW + 1.75, 1.2, 0.8, 'u');
        }
        stelle('sofa', U0 + 0.1, U0 + 0.95, Y1 - 2.0, Y1 - 0.15);
        fenster(stirn, 4.2, F.wohnen); fenster(stirn, Y1 - 1.6, F.wohnen);
        if (amGarten[k]) fenster('garten', uG, F.tuer, 'fenstertuer', g, false);
        else { fenster('garten', U0 + 0.95, F.wohnen); fenster('garten', uG, F.wohnen); }
      }
      // Aussenraum: 2 m tief vor dem Wohnen, höchstens ein Drittel der Fassade (§ 260 Abs. 3 PBG alt), im Erdgeschoss an derselben Stelle.
      const drittel = (amGarten[k] ? L : T) * BALKON.anteil - 0.01;
      if (amGarten[k]) {
        const l = Math.min(BALKON.laenge, amGarten[0] && amGarten[1] ? drittel / 2 : drittel), um = breit ? U0 + 1.6 : uG, u0 = Math.max(0.15, Math.min(B - 0.15 - l, um - l / 2));
        p.plaetze.push({ wohnung, geschoss: g, seite: 'garten', r: re(u0, u0 + l, T, T + BALKON.tiefe), m2: l * BALKON.tiefe, z });
      } else {
        const l = Math.min(BALKON.laenge, drittel), y1 = T - 0.2;
        p.plaetze.push({ wohnung, geschoss: g, seite: stirn, r: re(-BALKON.tiefe, 0, y1 - l, y1), m2: l * BALKON.tiefe, z });
      }
      if (mitTreppe) {
        const d = g + 1, s0 = U1 - INNENTREPPE.breite, tEnde = ty0 + (INNENTREPPE.steigungen - 1) * INNENTREPPE.auftritt, r0 = dach!.rand, r1 = T - r0, mid = T / 2, i2 = W.innen / 2;
        p.treppen.push({ wohnung, geschoss: g, r: re(s0, U1, ty0, tEnde), steigungen: INNENTREPPE.steigungen });
        // Die obere Ecke liegt 0.15 m unter dem Dach, die Brüstung bleibt.
        const giebel = (y: number, mass: { b: number; h: number }) => {
          fenster(stirn, y, mass, 'giebel', d, false);
          const q = p.fenster[p.fenster.length - 1], licht = o.kniestock + o.tan * (Math.min(y, T - y) - mass.b / 2) - DACH_AUFBAU - 0.15;
          q.z1 = boeden[d] + Math.min(STURZ, Math.floor(licht * 20) / 20);
        };
        const lukarne = (seite: 'fuge' | 'garten', u: number) => p.fenster.push({ seite, bei: X(u), b: LUKARNE_GLAS.b, z0: boeden[d] + 1.3, z1: boeden[d] + 1.3 + LUKARNE_GLAS.h, art: 'lukarne', laden: false, geschoss: d, wohnung });
        if (breit) {
          const c = s0 - 0.12 - 1.745 - W.innen, c0 = c + W.innen, ge = s0 - 0.12, yb = Math.max(r0 + 1.75, mid - 1.125);
          raum('zimmer', 'Zimmer', [re(U0, c, r0, mid - i2)], d); raum('zimmer', 'Zimmer', [re(U0, c, mid + i2, r1)], d);
          raum('bad', 'Dusche/WC', [re(c0, ge, r0, yb)], d);
          raum('gang', 'Galerie', [re(c0, ge, yb + W.innen, r1), re(ge, U1, tEnde, r1)], d);
          tuerY(c, c0, mid - 0.53, 0.8, true, d); tuerY(c, c0, mid + 0.62, 0.8, true, d); tuerX(ge - 0.5, yb, yb + W.innen, 0.8, 1, d);
          stelle('bett', c - 2.9, c - 1.3, r0, r0 + 2.0, d); stelle('schrank', U0 + 0.05, U0 + 0.65, r0 + 0.05, r0 + 1.65, d);
          stelle('bett', c - 2.9, c - 1.3, r1 - 2.0, r1, d); stelle('schrank', U0 + 0.05, U0 + 0.65, r1 - 1.65, r1 - 0.05, d);
          stelle('dusche', c0, c0 + 0.8, yb - 0.92, yb - 0.02, d); stelle('wc', c0 + 0.2, c0 + 0.6, r0, r0 + 0.62, d); stelle('lavabo', ge - 0.6, ge, r0 + 0.02, r0 + 0.45, d);
          stelle('schrank', c0 + 0.1, c0 + 1.5, r1 - 0.5, r1, d);
          giebel(mid - 0.85, F.giebel); giebel(mid + 0.85, F.giebel);
          lukarne('fuge', 1.9); lukarne('garten', amGarten[k] ? U0 + 1.6 : U0 + 1.75);
        } else {
          const ge = s0 - W.innen, bad = ge - 1.225 - W.innen, yZ = Math.max(mid + 0.2, r0 + 10.05 / (ge - U0));
          raum('zimmer', 'Zimmer', [re(U0, ge, r0, yZ)], d);
          raum('bad', 'Dusche/WC', [re(U0, bad, yZ + W.innen, r1)], d);
          raum('gang', 'Galerie', [re(bad + W.innen, ge, yZ + W.innen, r1), re(ge, U1, tEnde, r1)], d);
          tuerX(ge - 0.62, yZ, yZ + W.innen, 0.8, -1, d); tuerY(bad, bad + W.innen, yZ + 0.75, 0.8, true, d);
          stelle('bett', U0 + 0.75, U0 + 2.35, r0, r0 + 2.0, d); stelle('schrank', U0 + 0.05, U0 + 0.65, r0 + 0.05, r0 + 1.6, d);
          stelle('dusche', U0, U0 + 0.9, yZ + W.innen + 0.02, yZ + W.innen + 0.92, d); stelle('wc', U0 + 0.15, U0 + 0.55, r1 - 0.62, r1, d); stelle('lavabo', U0 + 0.9, U0 + 1.6, r1 - 0.45, r1, d);
          giebel(mid - 0.85, F.giebel); giebel(mid + 1.35, F.giebelBad);
          lukarne('fuge', U0 + 1.55); lukarne('garten', uG);
        }
      }
      // Fensterfläche je Raum: jede Öffnung gehört dem Raum, der hinter ihr an der Fassade liegt.
      const eigene = p.raeume.filter(r => r.wohnung === wohnung);
      const zi = eigene.filter(r => r.art === 'zimmer').length, wek = eigene.find(r => r.art === 'wohnen')!;
      p.wohnungen.push({ nr: wohnung, name: `Anbau ${wohnung + 1}`, zimmer: wek.m2 >= 20 ? zi + 1.5 : zi + 1, geschosse: [...new Set(eigene.map(r => r.geschoss))],
        m2: eigene.reduce((s, r) => s + r.m2, 0), wohnZimmer: eigene.filter(r => r.art === 'wohnen' || r.art === 'zimmer').reduce((s, r) => s + r.m2, 0), dach: eigene.filter(r => r.geschoss >= o.vollgeschosse).reduce((s, r) => s + r.m2, 0) });
    }
  });
  for (const f of p.fenster) { const r = raumHinter(p, f); if (r) r.licht += f.b * (f.z1 - f.z0); }
  p.wohnungen.sort((a, b) => a.nr - b.nr);
  return p;
}

/** Der Raum, in den ein Fenster schaut: im Dachgeschoss hinter der Abseite. */
export function raumHinter(p: Pick<AnbauPlan, 'raeume' | 'L' | 'T' | 'dach'>, f: AnbauFenster): AnbauRaum | null {
  const d = (f.art === 'lukarne' ? p.dach?.rand ?? 0 : WAND.aussen) + 0.05;
  const [x, y] = f.seite === 'fuge' ? [f.bei, d] : f.seite === 'garten' ? [f.bei, p.T - d] : f.seite === 'anfang' ? [d, f.bei] : [p.L - d, f.bei];
  return p.raeume.find(r => r.geschoss === f.geschoss && r.teile.some(t => x > t.x0 && x < t.x1 && y > t.y0 && y < t.y1)) ?? null;
}

/** Stufen von der Terrasse im Erdgeschoss in den Garten: 1 m breit, am äusseren Ende der Terrasse, `h` Meter Höhe. */
export function gartenstufen(p: AnbauPlatz, h: number, L: number): { r: Rechteck; tritte: Rechteck[] } | null {
  const n = Math.ceil(h / 0.18 - 1e-9) - 1;
  if (p.geschoss !== 0 || n < 1) return null;
  const a = 0.28, lang = n * a, r = p.r, tritte: Rechteck[] = [];
  // Vor der Stirnfassade zum Garten hin, vor der Gartenfassade zur Stirn der Wohnung hin: dort steht kein Fenster davor.
  const anStirn = p.seite !== 'garten', links = (r.x0 + r.x1) / 2 < L / 2;
  for (let i = 0; i < n; i++) tritte.push(anStirn
    ? { x0: p.seite === 'anfang' ? r.x1 - 1.1 : r.x0 + 0.1, x1: p.seite === 'anfang' ? r.x1 - 0.1 : r.x0 + 1.1, y0: r.y1 + i * a, y1: r.y1 + (i + 1) * a }
    : { x0: links ? r.x0 - (i + 1) * a : r.x1 + i * a, x1: links ? r.x0 - i * a : r.x1 + (i + 1) * a, y0: r.y0 + 0.1, y1: r.y0 + 1.1 });
  return { tritte, r: anStirn ? { ...tritte[0], y1: r.y1 + lang } : { ...tritte[0], x0: links ? r.x0 - lang : r.x1, x1: links ? r.x0 : r.x1 + lang } };
}
