/**
 * Das Bauprojekt: aus jedem Haus der gewählten Variante Grundrisse je
 * Geschoss, mit Treppenhaus, Lift und Wohnungen, Wohnungsliste,
 * Flächen nach SIA 416 und Befunden mit Quelle (Stufe 3, docs/smart-architekt.md).
 *
 * Gerechnet wird im Achssystem des Hauses (typen.ts); ins Landesnetz geht
 * es nur über `inLandesnetz`. Die Rechnung läuft im Worker der Studie.
 *
 * Grenzen: die Häuser der Studie sind Rechtecke, die Wohnungen
 * durchgesteckt oder einbündig; Winkelhäuser, Laubengänge und Dreispänner
 * kennt das Projekt noch nicht. Es ersetzt kein Baugesuch.
 */
import { architektursprache } from './sprache';
import { moebelBefund } from './moebel';
import { flaecheMass, gemeinsam, ohne, vereint, type Flaeche, type Punkt } from '@/lib/architekt/geometrie';
import { hauptseiteFuer, VOLUMEN_ANNAHMEN } from '@/lib/architekt/volumen';
import type { Annahme, Baukoerper, Baurecht, Geschoss, Variante } from '@/lib/architekt/typen';
import { belegen } from './belegung';
import { tiefgarage } from './garage';
import { aussenraum } from './aussen';
import { himmelsrichtung, nachNorden, sonnenAnteil, winkelZwischen, zurStrasse } from './ort';
import { KERN_BREITE, KERN_BREITE_OHNE_LIFT, LIFT_AB_WOHNUNGEN, MASSE, MASSE_QUELLE, MIX_QUELLE, Q, WEK_QUELLE, kantonsRecht } from './katalog';
import { kern, kernRaeume } from './kern';
import { musterFuer, planeWohnung, type Lage } from './raeume';
import { ring, raum, rechteckM2, umrisseSetzen } from './raum';
import { befundeWohnung, FENSTER_QUELLE, fensterSetzen, himmel, loggiaOffen, nordwaerts } from './regeln';
import type { Bauprojekt, Befund, Flaechen, Grundriss, Haus, Kern, ProjektErgebnis, Quelle, Raum, Rechteck, Seite, Tuer, Wohnung } from './typen';

export type { Bauprojekt, ProjektErgebnis } from './typen';

const de = (n: number, s = 0) => n.toLocaleString('de-CH', { maximumFractionDigits: s });
const BUCHSTABEN = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
/** Tiefe von der inneren Rückwand bis zur Vorderkante des Treppenhauses: Zimmer 3.94, Wand, Korridor 1.20. */
export const KERN_TIEFE = MASSE.zimmerTiefe + MASSE.wandLeicht + MASSE.korridor;

export const kurzName = (g: Pick<Geschoss, 'art' | 'name'>) =>
  g.art === 'attika' ? 'Attika' : g.art === 'unter' ? 'UG' : g.name === 'Erdgeschoss' ? 'EG' : g.name.replace('. Obergeschoss', '.OG');

/** Das Achssystem eines Hauses: Wohnseite, Richtung entlang x, und der Weg ins Landesnetz. */
export function achsen(k: Pick<Baukoerper, 'mitte' | 'laenge' | 'tiefe' | 'richtung' | 'vorn'>) {
  // Die Wohnseite, wie der Ort sie bestimmt hat (projekt/ort.ts); ohne Ort die Längsseite, die mehr nach Süden schaut.
  const vorn = k.vorn ?? hauptseiteFuer(k.richtung);
  const ex: Punkt = [Math.cos(vorn + Math.PI / 2), Math.sin(vorn + Math.PI / 2)];
  const ey: Punkt = [Math.cos(vorn), Math.sin(vorn)];
  const inLandesnetz = ([x, y]: Punkt): Punkt => [k.mitte[0] + (x - k.laenge / 2) * ex[0] + (y - k.tiefe / 2) * ey[0], k.mitte[1] + (x - k.laenge / 2) * ex[1] + (y - k.tiefe / 2) * ey[1]];
  const winkel = (s: Seite) => (s === 'vorn' ? vorn : s === 'hinten' ? vorn + Math.PI : s === 'ende' ? vorn + Math.PI / 2 : vorn - Math.PI / 2);
  return { vorn, ex, ey, inLandesnetz, winkel };
}

const alsFlaeche = (r: Rechteck): Flaeche => [[ring(r)]];

/** Das Bauprojekt zu einer Variante der Studie. */
/**
 * Wie ein Szenario das Projekt anders plant (szenarien.ts): Dicke der Aussenwand aus ihrem Aufbau (wand.ts), der
 * Wohnungsmix, nach dem die Breiten gewählt werden, und ob die Muster des Orts (über Eck, Nebenraumschicht) gelten.
 */
export interface ProjektWahl {
  wand?: number;
  mix?: Record<number, number>;
  /** Wie stark der Mix gegen die passende Grösse zählt (Vorgabe 0.5, belegung.ts). */
  mixGewicht?: number;
  /** Höchstens so viele Zimmer je Wohnung (z. B. 3.5). */
  zimmerMax?: number;
  ohneOrtMuster?: boolean;
  /** Was ein Treppenhaus in der Belegung kostet (Vorgabe 0.3): tiefer gibt mehr, kleinere Wohnungen. */
  kernKosten?: number;
}

export function bauprojekt(v: Variante, recht?: Pick<Baurecht, 'zone' | 'kuerzel'> & Partial<Pick<Baurecht, 'gemeinde' | 'grundabstand'>> & { kanton?: string }, wahl: ProjektWahl = {}): ProjektErgebnis {
  const kr = kantonsRecht(recht?.kanton);
  const kernzone = !!recht && /kern|zentrum/i.test(`${recht.zone} ${recht.kuerzel}`);
  const haeuser: Haus[] = [];
  const offen: string[] = [];
  const befundeAlle: Befund[] = [];
  // Nie dünner als die Wand der Volumenstudie: sonst läge mehr Fläche innerhalb der Aussenwand, als die Ziffer erlaubt.
  const w = Math.max(VOLUMEN_ANNAHMEN.wand, wahl.wand ?? VOLUMEN_ANNAHMEN.wand);

  v.koerper.forEach((k, hi) => {
    const name = v.koerper.length > 1 ? `Haus ${BUCHSTABEN[hi]}` : 'Haus';
    const kurzHaus = BUCHSTABEN[hi];
    // Erst ohne Lift; hat das Haus dann fünf Wohnungen oder mehr, mit Lift (Schwelle je Kanton: kantonsRecht).
    const planeHaus = (mitLift: boolean) => {
      const offenH: string[] = [], befundeH: Befund[] = [];
      const kb = mitLift ? KERN_BREITE : KERN_BREITE_OHNE_LIFT;
      const haus = ((): Haus | null => {
      const { vorn, winkel, ex, ey } = achsen(k);
      const L = k.laenge, T = k.tiefe;
      const yKern = w + KERN_TIEFE;
      if (T < 8 || T - 2 * w < KERN_TIEFE + 1.0) { offenH.push(`${name}: mit ${de(T, 1)} m zu wenig tief für Treppenhaus und Wohnungen.`); return null; }
      const regel = k.geschosse.find(g => g.art === 'voll') ?? k.geschosse[0];
      const gh = regel.bis - regel.von;
      const lageRegel: Lage = { ya: w, yb: T - w, vorplatz: [yKern - MASSE.vorplatz, yKern], kernVorn: yKern, muster: musterFuer(T - 2 * w, false) };
      // Liegt die Strasse an der Rückseite (Treppenhaus), kommen Bad, Reduit und Küche dorthin und alle Zimmer an die
      // ruhige Wohnseite (Nebenraumschicht; Jurybericht Felsenrain). Gelingt das nicht, das gewohnte Muster.
      const laermHinten = !wahl.ohneOrtMuster && !!v.ort && zurStrasse(vorn + Math.PI, v.ort) && !zurStrasse(vorn, v.ort);
      // Sonne und Strasse auf derselben Längsseite (grundrissAmOrt «ueberEck»): Wohnungen an der Stirnseite über Eck.
      const ueberEck = !wahl.ohneOrtMuster && k.grundriss === 'ueberEck';
      // Wie gut ein Aussenraum zu diesen Fassaden ist: die beste offene Seite nach Sonnenstunden am 20. März, an der
      // Strasse halb so viel, und offen zur Strasse ein Abzug (Annahme; Felsenrain: Aussenraum abgewandt, LSV Art. 31).
      const aussenWert = (offen: Seite[]) => !v.ort ? 0
        : Math.max(0, ...offen.map(sd => sonnenAnteil(winkel(sd), v.ort!) * (zurStrasse(winkel(sd), v.ort) ? 0.5 : 1))) - (offen.some(sd => zurStrasse(winkel(sd), v.ort)) ? 0.05 : 0);
      const kerneMin = regel.gf > 900 ? 2 : 1;
      // Über Eck: beim Einspänner kommt das Treppenhaus an die Stirnseite mit weniger Sonne, die Wohnung an die andere.
      const spiegeln = ueberEck && !!v.ort && sonnenAnteil(winkel('anfang'), v.ort) > sonnenAnteil(winkel('ende'), v.ort) + 1e-9;
      const zmMax = Math.max(0, Math.min(4, Math.round((wahl.zimmerMax ?? 5.5) - 1.5)));
      // Ein Haus mit Grenze der Wohnungen (Lachen W2) bekommt eine Wohnung je Geschoss neben dem Treppenhaus.
      const bel = belegen(w, L - w, lageRegel, kerneMin, kb, spiegeln, wahl.mix, wahl.mixGewicht, k.wohnungenHoechstens ? 4 : zmMax, wahl.kernKosten, !!k.wohnungenHoechstens);
      if (!bel) { offenH.push(`${name}: mit ${de(L, 1)} × ${de(T, 1)} m lässt sich neben einem Treppenhaus von ${de(kb, 2)} m keine Wohnung planen, die alle Mindestmasse hält.`); return null; }
      const ueberEingang = k.geschosse.filter(g => g.art !== 'unter').length - 1, unterEingang = k.geschosse.filter(g => g.art === 'unter').length;
      const trage = ueberEingang > 5 || unterEingang > 5;
      const achsenX = [w, ...bel.teile.map(t => t.x0 + t.breite + MASSE.wandTragend / 2).slice(0, -1), L - w];

      const grundrisse: Grundriss[] = k.geschosse.map(g => {
        const attika = g.art === 'attika';
        const ta = attika ? Math.hypot(g.umriss[2][0] - g.umriss[1][0], g.umriss[2][1] - g.umriss[1][1]) : T;
        const r = (T - ta) / 2;
        // Ein Attika, das an einer Schmalseite zurückspringt (Terrasse, volumen.ts): sein Band reicht nur so weit. Das
        // Treppenhaus muss darin stehen; liegt es am anderen Ende, kommt die Terrasse dorthin, sonst bleibt es bündig.
        let xa0 = w, xa1 = L - w;
        // Liegt das Attika in der Tiefe nicht mittig (Terrasse an einer Längsseite tiefer, volumen.ts), folgt das Band.
        let cy = 0;
        if (attika) {
          const c = g.umriss.reduce((a, p) => [a[0] + p[0] / g.umriss.length, a[1] + p[1] / g.umriss.length], [0, 0]);
          cy = (c[0] - k.mitte[0]) * ey[0] + (c[1] - k.mitte[1]) * ey[1];
        }
        if (attika) {
          const la = Math.hypot(g.umriss[1][0] - g.umriss[0][0], g.umriss[1][1] - g.umriss[0][1]);
          if (la < L - 0.05) {
            const c = g.umriss.reduce((a, p) => [a[0] + p[0] / g.umriss.length, a[1] + p[1] / g.umriss.length], [0, 0]);
            const cx = (c[0] - k.mitte[0]) * ex[0] + (c[1] - k.mitte[1]) * ex[1] + L / 2;
            const drin = (a0: number, a1: number) => bel.teile.every(t => t.art !== 'kern' || (t.x0 >= a0 - 0.01 && t.x0 + t.breite <= a1 + 0.01));
            const a0 = cx - la / 2 + w, a1 = cx + la / 2 - w;
            if (drin(a0, a1)) { xa0 = a0; xa1 = a1; }
            else if (drin(L - a1, L - a0)) { xa0 = L - a1; xa1 = L - a0; offenH.push(`${name}: die Terrasse des Attikas liegt am anderen Ende als in der Studie, weil dort das Treppenhaus steht.`); }
          }
        }
        const band: Rechteck = { x0: xa0, y0: w + r + cy, x1: xa1, y1: T - w - r + cy };
        // Das Geschoss mit den Gärten (aussen.ts): der Sockel am Hang, sonst das Erdgeschoss. Dort ersetzt der Sitzplatz
        // die Loggia (Jury 19. Dezember).
        const gartenGeschoss = k.sockel && k.grundriss === 'hang' && k.geschosse.some(x => x.art === 'unter') ? g.art === 'unter' : g.name === 'Erdgeschoss';
        const lage: Lage = { ya: band.y0, yb: band.y1, vorplatz: lageRegel.vorplatz, kernVorn: yKern, muster: musterFuer(band.y1 - band.y0, attika), aussenWert, ohneLoggia: gartenGeschoss };
        const kurz = kurzName(g);
        const kerne: Kern[] = bel.teile.filter(t => t.art === 'kern').map(t => kern(t.x0, w, yKern, gh, trage, mitLift));
        const raeume: Raum[] = kerne.flatMap(c => kernRaeume(c));
        const tueren: Tuer[] = [];
        const wohnungen: Wohnung[] = [];
        const hinweise: string[] = [];
        const frei: Raum[] = [];
        let n = 0;
        for (const t0 of bel.teile) {
          if (t0.art !== 'wohnung') continue;
          // Im zurückspringenden Attika nur der Teil des Streifens unter dem Dach.
          const tx0 = Math.max(t0.x0, band.x0), tx1 = Math.min(t0.x0 + t0.breite, band.x1);
          if (tx1 - tx0 < 3) continue;
          const t = tx0 === t0.x0 && tx1 === t0.x0 + t0.breite ? t0 : { ...t0, x0: tx0, breite: tx1 - tx0 };
          // Am Hang ohne freien Sockel steckt das Untergeschoss auch talseitig im Erdreich: keine Wohnung, sondern
          // Keller und Technik des Hauses (§ 302 Abs. 2 PBG; Jury 19. Dezember: «Ist der Unterschied zu klein, gibt es
          // keine Sockelwohnung, sondern Keller und Garage»).
          if (g.art === 'unter' && k.hang && !k.sockel) {
            frei.push(raum('reduit', 'Keller und Technik (Haus)', [{ x0: t.x0, y0: band.y0, x1: t.x0 + t.breite, y1: band.y1 }], 'NNF'));
            raeume.push(frei[frei.length - 1]);
            continue;
          }
          const ecke = t.s === 1 ? Math.abs(t.x0 + t.breite - band.x1) < 0.01 : Math.abs(t.x0 - band.x0) < 0.01;
          const st = { xE: t.s === 1 ? t.x0 : t.x0 + t.breite, s: t.s, B: t.breite, vorKern: t.vorKern, ecke };
          let angenommen: Wohnung | null = null, grund = '';
          // Ein tiefes Attika plant erst wie das Regelgeschoss (Zimmer hinten, Bad über dem Bad), dann einbündig.
          // Die Muster in der Reihenfolge, in der der Ort sie verlangt: über Eck, dann die Nebenraumschicht an der
          // Strasse, dann das gewohnte. Ein Muster des Orts gilt, solange es nicht weniger Zimmer und nicht mehr als
          // 10 % weniger Hauptnutzfläche bringt als ein späteres (sonst bleibt der Ort ein Befund).
          // Im Sockel am Hang liegt nur die Talseite (vorn) über dem Erdreich: Zimmer und Wohnen dorthin, Bad und Reduit
          // bergseitig (§ 302 Abs. 2 PBG: Fenster von Wohnräumen über dem Erdreich).
          const imSockel = g.art === 'unter' && !!k.sockel && k.grundriss === 'hang';
          const lagen: Lage[] = imSockel ? [{ ...lage, muster: 'laerm' as const }, { ...lage, muster: 'einbuendig' as const }]
            : attika && musterFuer(band.y1 - band.y0, false) !== 'einbuendig' ? [{ ...lage, muster: musterFuer(band.y1 - band.y0, false) }, lage]
            : attika ? [lage]
              : [...(ueberEck && ecke ? [{ ...lage, muster: 'eck' as const }] : []), ...(laermHinten ? [{ ...lage, muster: 'laerm' as const }] : []), lage];
          const ortMuster = lagen.length > 1 && !attika && !imSockel;
          const kand: ({ wg: Wohnung; bef: Befund[]; tueren: Tuer[]; hinweise: string[]; haus: Raum[] } | null)[] = [];
          for (const lg of lagen) {
            let gefunden: (typeof kand)[number] = null;
            for (let zm = zmMax; zm >= 0 && !gefunden; zm--) {
              const p = planeWohnung(st, lg, zm);
              if ('grund' in p) { grund ||= p.grund; continue; }
              const hausRaeume = imSockel ? sockelTeilen(p, band, st) : [];
              const loggien = p.raeume.filter(x => x.art === 'loggia').flatMap(x => x.teile);
              for (const x of p.raeume) fensterSetzen(x, band, loggien, sd => nordwaerts(winkel(sd)));
              for (const x of p.raeume) if (x.art === 'loggia') x.offen = loggiaOffen(x.teile[0], band);
              // Bergseitig liegt der Sockel im Erdreich: dort gibt es keine Fenster.
              if (imSockel) for (const x of p.raeume) { x.fenster = x.fenster.filter(f => f.seite !== 'hinten'); x.fassaden = x.fassaden.filter(sd => sd !== 'hinten'); }
              const wohnraeume = p.raeume.filter(x => x.art === 'wohnen' || x.art === 'zimmer');
              const ecken = p.raeume.flatMap(x => x.teile.flatMap(ring));
              const nr = `${kurzHaus} ${kurz}-${n + 1}`;
              const wg: Wohnung = {
                nr, haus: name, geschoss: g.name, zimmer: p.zimmer + 1.5, raeume: p.raeume,
                hnf: p.raeume.filter(x => x.flaechenart === 'HNF').reduce((s, x) => s + x.m2, 0),
                nnf: p.raeume.filter(x => x.flaechenart === 'NNF').reduce((s, x) => s + x.m2, 0),
                vf: p.raeume.filter(x => x.flaechenart === 'VF').reduce((s, x) => s + x.m2, 0),
                balkon: p.raeume.filter(x => x.art === 'loggia').reduce((s, x) => s + x.m2, 0),
                ausrichtung: [...new Set(wohnraeume.flatMap(x => x.fassaden.map(s => himmel(winkel(s)))))],
                fluchtweg: Math.max(...ecken.map(e => Math.hypot(e[0] - p.eingang[0], e[1] - p.eingang[1]))),
                muster: p.muster,
              };
              const bef = befundeWohnung(wg, winkel, kernzone);
              const hart = bef.find(b => b.hart && !b.ok);
              if (hart) { grund ||= `${hart.regel}: ${hart.ist}`; continue; }
              gefunden = { wg, bef, tueren: p.tueren, hinweise: p.hinweise, haus: hausRaeume };
            }
            kand.push(gefunden);
            if (gefunden && !ortMuster) break;
          }
          // Über Eck und durchgesteckt (Strasse gegenüber der Sonne) darf es ein Zimmer weniger sein, wenn das gewohnte Muster dafür Zimmer an die Strasse legt und die
          // Wohnung nicht mehr als 15 % Hauptnutzfläche verliert (Annahme; Felsenrain: «keine einseitig zur Lärmseite
          // orientierten Wohnungen», Schlafzimmer abgewandt). Die Befunde nennen es.
          const lautZimmer = (c: NonNullable<(typeof kand)[number]>) => c.wg.raeume.filter(r => r.art === 'zimmer' && r.fassaden.some(sd => zurStrasse(winkel(sd), v.ort))).length;
          let wahl: (typeof kand)[number] = null;
          for (const c of kand) {
            if (!c) continue;
            const ortGilt = !!wahl && (wahl.wg.muster === 'eck' || (wahl.wg.muster === 'laerm' && k.grundriss === 'durchgesteckt'))
              && lautZimmer(c) > 0 && lautZimmer(wahl) === 0 && wahl.wg.zimmer >= c.wg.zimmer - 1 && wahl.wg.hnf >= 0.85 * c.wg.hnf;
            if (!wahl || (!ortGilt && (c.wg.zimmer > wahl.wg.zimmer || wahl.wg.hnf < 0.9 * c.wg.hnf))) wahl = c;
          }
          if (wahl && (wahl.wg.muster === 'eck' || wahl.wg.muster === 'laerm')) {
            const andere = kand.filter((c): c is NonNullable<typeof c> => !!c && c !== wahl).sort((a, b) => b.wg.zimmer - a.wg.zimmer)[0];
            if (andere && andere.wg.zimmer > wahl.wg.zimmer) wahl.hinweise.push(`${wahl.wg.muster === 'eck' ? 'über Eck' : 'mit Nebenraumschicht an der Strasse'} mit ${de(wahl.wg.zimmer, 1)} statt ${de(andere.wg.zimmer, 1)} Zimmern: das gewohnte Muster legte ${lautZimmer(andere)} Zimmer an die Strasse (Annahme: bis 15 % weniger Hauptnutzfläche für ruhige Zimmer; wirtschaftlich zu begründen, Tim und Julian entscheiden)`);
          }
          if (wahl) {
            angenommen = wahl.wg;
            befundeH.push(...wahl.bef);
            raeume.push(...wahl.haus); frei.push(...wahl.haus);
            tueren.push(...wahl.tueren);
            for (const h of wahl.hinweise) hinweise.push(`${wahl.wg.nr}: ${h}.`);
          }
          if (angenommen) { wohnungen.push(angenommen); raeume.push(...angenommen.raeume); n++; continue; }
          // Keine Wohnung, die alle Mindestmasse hält: der Streifen bleibt leer, und es steht da, warum.
          const x0 = t.x0, x1 = t.x0 + t.breite;
          const leer: Rechteck = { x0, y0: band.y0, x1, y1: band.y1 };
          frei.push(raum('frei', 'nicht geplant', [leer], 'AF'));
          raeume.push(frei[frei.length - 1]);
          hinweise.push(`${kurz}, ${de(t.breite, 2)} m breiter Streifen: keine Wohnung, die alle Mindestmasse hält (${grund || 'zu klein'}).`);
        }
        // Der Bereich vor dem Treppenhaus, wo keine Wohnung ihn nimmt: er bleibt als Teil des Treppenhauses frei.
        for (const t of bel.teile.filter(x => x.art === 'kern')) {
          const vk: Rechteck = { x0: t.x0, y0: Math.max(band.y0, yKern + MASSE.wandTragend), x1: t.x0 + kb, y1: band.y1 };
          if (rechteckM2(vk) < 0.5) continue;
          const belegt = raeume.some(x => x.art !== 'treppenhaus' && x.teile.some(q => q.x0 < vk.x1 - 0.01 && q.x1 > vk.x0 + 0.01 && q.y0 < vk.y1 - 0.01 && q.y1 > vk.y0 + 0.01));
          if (!belegt) { frei.push(raum('frei', 'nicht geplant', [vk], 'AF')); raeume.push(frei[frei.length - 1]); }
        }
        for (const c of kerne) fensterSetzen(c.treppenhaus, band, []);
        umrisseSetzen(raeume);

        // Innen und aussen; im Attika mit dem Treppenhaus, wo es über den Rücksprung reicht.
        let innenF = alsFlaeche(band), aussenF = alsFlaeche({ x0: band.x0 - w, y0: band.y0 - w, x1: band.x1 + w, y1: band.y1 + w });
        const ueber = kerne.filter(c => c.rahmen.y0 < band.y0 - 0.01);
        if (ueber.length) {
          innenF = vereint(innenF, ...ueber.map(c => alsFlaeche({ ...c.rahmen, y1: Math.max(c.rahmen.y1, band.y0) })));
          aussenF = vereint(aussenF, ...ueber.map(c => alsFlaeche({ x0: c.rahmen.x0 - MASSE.wandTragend, y0: 0, x1: c.rahmen.x1 + MASSE.wandTragend, y1: band.y0 })));
          hinweise.push(`${mitLift ? 'Treppenhaus und Lift reichen' : 'Das Treppenhaus reicht'} ${de(band.y0 - w, 2)} m über den Rücksprung des Attikas: als Aufbau mit der Gemeinde klären.`);
        }
        const waende = ohne(innenF, ...raeume.map(x => [[x.umriss]] as Flaeche));
        // Tragend: die Wände auf den Achsen zwischen den Teilen und um jedes Treppenhaus; der Rest ist leichter Ausbau.
        const wt = MASSE.wandTragend;
        const traeger = [
          ...achsenX.slice(1, -1).map(x => alsFlaeche({ x0: x - wt / 2 - 0.01, y0: 0, x1: x + wt / 2 + 0.01, y1: T })),
          ...kerne.map(c => ohne(alsFlaeche({ x0: c.rahmen.x0 - wt - 0.01, y0: 0, x1: c.rahmen.x1 + wt + 0.01, y1: c.rahmen.y1 + wt + 0.01 }), alsFlaeche({ ...c.rahmen, y0: c.rahmen.y0 - 1 }))),
        ];
        const tragend = traeger.length ? gemeinsam(waende, vereint(...traeger)) : [];
        return { geschoss: g, kurz, innen: innenF, aussen: aussenF, band, kerne, wohnungen, frei, waende, tragend, tueren, hinweise };
      });
      const ohneLift = mitLift ? '' : `, ohne Lift (unter fünf Wohnungen, ${kr.lift})`;
      const haus: Haus = {
        name, koerper: k, typ: bel.muster, vorn,
        typText: (bel.muster === 'einspaenner' ? 'Einspänner: eine Wohnung je Geschoss neben dem Treppenhaus'
          : `Zweispänner mit ${bel.kerne === 1 ? 'einem Treppenhaus' : `${bel.kerne} Treppenhäusern`}: je Treppenhaus zwei Wohnungen`) + ohneLift,
        achsen: achsenX, grundrisse,
      };
      return haus;
      })();
      return { haus, offenH, befundeH };
    };
    let erg = planeHaus(false);
    const anzahl = (h: Haus | null) => (h ? h.grundrisse.reduce((s, g) => s + g.wohnungen.length, 0) : 0);
    if (!erg.haus || anzahl(erg.haus) >= LIFT_AB_WOHNUNGEN) {
      const mit = planeHaus(true);
      if (mit.haus || !erg.haus) erg = mit;
    }
    offen.push(...erg.offenH);
    befundeAlle.push(...erg.befundeH);
    if (erg.haus) haeuser.push(erg.haus);
  });

  if (!haeuser.length) return { variante: v.art, grund: offen.join(' ') || 'Kein Haus der Variante lässt einen Grundriss zu.' };
  const wohnungen = haeuser.flatMap(h => h.grundrisse.flatMap(g => g.wohnungen));
  const flaechen = flaechenVon(haeuser);
  const mix = [...new Set(wohnungen.map(x => x.zimmer))].sort((a, b) => a - b).map(z => ({ zimmer: z, anzahl: wohnungen.filter(x => x.zimmer === z).length }));
  const garage = tiefgarage(v, haeuser, wohnungen);
  const aussen = aussenraum(v, haeuser, wohnungen, flaechen.HNF, recht);
  const befunde = befundeBuendeln([...zusammenfassen(befundeAlle, wohnungen.length), ...projektBefunde(haeuser, flaechen, garage, kr), ...aussen.befunde, ...ortBefunde(v, haeuser), moebelBefund(wohnungen), ...grenzfassaden(v, haeuser)]);
  for (const h of haeuser) for (const g of h.grundrisse) offen.push(...g.hinweise.map(s => `${h.name}, ${s}`));
  const annahmen: Annahme[] = [
    { titel: 'Wände', wert: `leicht 0.12 m, tragend 0.25 m, Treppenhaus 0.20 m, aussen ${de(w, 2)} m`, herkunft: { art: 'annahme', quelle: MASSE_QUELLE.text } },
    { titel: 'Treppenhaus', wert: `${de(KERN_BREITE, 2)} × ${de(KERN_TIEFE, 2)} m mit Lift ab ${LIFT_AB_WOHNUNGEN} Wohnungen, sonst ${de(KERN_BREITE_OHNE_LIFT, 2)} m ohne Lift`, herkunft: { art: 'annahme', quelle: `Annahme: zwei Läufe 1.20 m, Lift 1.60 × 2.10 m im Schacht, Vorplatz 1.60 m; Lift erst ab fünf Wohnungen (${kr.lift})` } },
    { titel: 'Wohnen/Essen/Küche', wert: '28, 32, 36 m² für 2.5, 3.5, 4.5 Zimmer', herkunft: { art: 'annahme', quelle: WEK_QUELLE.text } },
    { titel: 'Mix', wert: '20 % 2.5, 45 % 3.5, 35 % 4.5 Zimmer', herkunft: { art: 'annahme', quelle: MIX_QUELLE.text } },
    { titel: 'Fenster', wert: '2.00 m hoch', herkunft: { art: 'annahme', quelle: FENSTER_QUELLE.text } },
    { titel: 'Loggia', wert: '2.00 m tief, im Haus', herkunft: { art: 'annahme', quelle: 'Annahme: Balkone als Loggia innerhalb des Hauses, bis die Regeln für vorspringende Bauteile gelesen sind' } },
  ];
  // Haustyp, Dach und Fassade je Haus (Julian 19. Dezember: «die Häuser sehen immer gleich aus»).
  const sprache = architektursprache(haeuser, recht ?? null, v.ort ?? null);
  haeuser.forEach((h, i) => { h.gestalt = sprache.haeuser[i]; });
  return { variante: v.art, haeuser, wohnungen, flaechen, mix, garage, aussen, befunde, annahmen, offen: offenZusammenfassen(offen), wand: w, sprache };
}

/** Wie tief Wohnen/Essen im Sockel von der Talseite her reicht (Annahme: was tiefer im Hang liegt, hat kein Licht). */
export const SOCKEL_TIEFE = 8.0;

/**
 * Im Sockel am Hang liegt nur die Talseite (vorn) frei. Was von Wohnen/Essen tiefer als `SOCKEL_TIEFE` im Hang liegt,
 * gehört dem Haus, nicht der Wohnung: ein Gang 1.30 m breit vom Treppenhaus zur Wohnungstür und daneben Keller und
 * Technik, vom Gang aus (§ 302 Abs. 2 PBG: Wohnräume mit Fenstern über dem Erdreich; Annahme zur Tiefe). Jury
 * 19. Dezember: «Keller von 57.9 m² und ein Gang von 18.9 m² in der Wohnung … so zeichnet niemand eine Gartenwohnung».
 * Gibt die Räume des Hauses zurück; die Wohnung endet an der Tür zum Gang.
 */
function sockelTeilen(p: { raeume: Raum[]; tueren: Tuer[] }, band: Rechteck, st: { xE: number; s: 1 | -1 }): Raum[] {
  const wek = p.raeume.find(r => r.art === 'wohnen');
  if (!wek) return [];
  const WL = MASSE.wandLeicht, yCut = band.y1 - SOCKEL_TIEFE;
  if (yCut <= band.y0 + 1.0) return [];
  const bleibt: Rechteck[] = [], tief: Rechteck[] = [];
  const amEingang = (t: Rechteck) => (st.s === 1 ? Math.abs(t.x0 - st.xE) < 0.01 : Math.abs(t.x1 - st.xE) < 0.01);
  for (const t of wek.teile) {
    if (t.y0 >= yCut - 1e-6) bleibt.push(t);
    else if (t.y1 <= yCut + 1e-6) tief.push(t);
    else { tief.push({ ...t, y1: yCut - WL }); bleibt.push({ ...t, y0: yCut }); }
  }
  if (!tief.length || !bleibt.length) return [];
  const gang: Rechteck[] = [], keller: Rechteck[] = [];
  for (const t of tief) {
    if (amEingang(t) && t.x1 - t.x0 >= 1.3 + WL + 1.0) {
      const e = st.s === 1 ? { ...t, x1: t.x0 + 1.3 } : { ...t, x0: t.x1 - 1.3 };
      const k = st.s === 1 ? { ...t, x0: t.x0 + 1.3 + WL } : { ...t, x1: t.x1 - 1.3 - WL };
      gang.push(e); keller.push(k);
      const xw = st.s === 1 ? e.x1 : e.x0;
      p.tueren.push({ achse: 'y', bei: Math.round(((k.y0 + k.y1) / 2) * 1000) / 1000, wand: [Math.min(xw, xw + st.s * WL), Math.max(xw, xw + st.s * WL)], breite: 0.8, auf: st.s });
    } else if (amEingang(t) || (st.s === 1 ? t.x1 <= st.xE + 0.01 : t.x0 >= st.xE - 0.01)) gang.push(t);
    else keller.push(t);
  }
  wek.teile = bleibt;
  wek.m2 = bleibt.reduce((s, t) => s + rechteckM2(t), 0);
  wek.umriss = bleibt.length === 1 ? ring(bleibt[0]) : [];
  if (wek.kuecheZone && wek.kuecheZone.y0 < yCut) {
    const t = bleibt.reduce((a, b) => (rechteckM2(b) > rechteckM2(a) ? b : a));
    const bw = Math.min(2.5, t.x1 - t.x0);
    wek.kuecheZone = { x0: t.x0, y0: t.y0, x1: t.x0 + bw, y1: t.y0 + Math.min(2.4, t.y1 - t.y0) };
    wek.kueche = rechteckM2(wek.kuecheZone);
  }
  // Die Wohnungstür am Ende des Gangs, in der Wand zum Wohnen.
  const g0 = gang.find(t => Math.abs(t.y1 - (yCut - WL)) < 0.01);
  if (g0) p.tueren.push({ achse: 'x', bei: Math.round(((g0.x0 + g0.x1) / 2) * 1000) / 1000, wand: [yCut - WL, yCut], breite: 0.9, auf: 1 });
  const haus: Raum[] = [];
  if (gang.length) haus.push(raum('korridor', 'Gang (Haus)', gang, 'VF'));
  const k = keller.filter(t => rechteckM2(t) > 0.5);
  if (k.length) haus.push(raum('reduit', 'Keller und Technik (Haus)', k, 'NNF'));
  return haus;
}

/** Flächen nach SIA 416 über alle Geschosse: KF ist, was zwischen den Räumen und in der Aussenwand liegt. */
export function flaechenVon(haeuser: Haus[]): Flaechen {
  const f: Flaechen = { HNF: 0, NNF: 0, VF: 0, FF: 0, KF: 0, AF: 0, GF: 0, innen: 0 };
  for (const h of haeuser) for (const g of h.grundrisse) {
    const gf = flaecheMass(g.aussen), innen = flaecheMass(g.innen);
    const raeume = [...g.kerne.flatMap(c => kernRaeume(c)), ...g.wohnungen.flatMap(x => x.raeume), ...g.frei];
    for (const x of raeume) f[x.flaechenart] += x.m2;
    f.GF += gf; f.innen += innen;
  }
  f.KF = f.GF - f.HNF - f.NNF - f.VF - f.FF - f.AF;
  return f;
}

/** Je Regel ein Befund über alle Wohnungen: der schlechteste Fall steht da. */
/**
 * Gleiche Befunde (Regel, Ergebnis und Quelle) stehen einmal, mit den Orten dahinter. In Lachen stand «Hauseingang
 * mit Vorplatz» achtmal mit derselben Norm, je Haus eine Zeile (Julians PDF, 19. Dezember).
 */
/**
 * Fast gleiche Zeilen in «Was das Projekt offen lässt» stehen einmal, mit den Wohnungen oder Häusern dahinter.
 * In Lachen standen zwanzig Zeilen «Haus A, A 1.OG-1: ohne Loggia: …» untereinander (Julians PDF, 19. Dezember).
 */
export function offenZusammenfassen(zeilen: string[]): string[] {
  const B = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const gruppen = new Map<string, { orte: string[]; wohnungen: boolean }>();
  for (const z of zeilen) {
    const m = /^(Haus(?: [A-Z])?)[,:] (?:((?:[A-Z] )?[^\s:,]+-\d+): )?(.+)$/.exec(z);
    const text = m ? m[3] : z;
    const ort = m ? m[2] ?? m[1] : '';
    const g = gruppen.get(text) ?? { orte: [], wohnungen: !!m?.[2] };
    if (ort && !g.orte.includes(ort)) g.orte.push(ort);
    gruppen.set(text, g);
  }
  // «Haus B, Haus C, … Haus H» wird «Haus B bis H».
  const haeuser = (o: string[]) => {
    const n = o.map(x => B.indexOf(x.slice(5)));
    if (o.length > 2 && o.every(x => /^Haus [A-Z]$/.test(x)) && n.every((x, i) => i === 0 || x === n[i - 1] + 1)) return `${o[0]} bis ${o[o.length - 1].slice(5)}`;
    return o.join(', ');
  };
  return [...gruppen.entries()].map(([text, g]) => {
    if (g.orte.length === 0) return text;
    if (g.orte.length === 1) return zeilen.find(z => z.endsWith(text) && z.includes(g.orte[0])) ?? `${g.orte[0]}: ${text}`;
    const satz = text.charAt(0).toUpperCase() + text.slice(1);
    return g.wohnungen ? `${satz.replace(/\.$/, '')} (${g.orte.length} Wohnungen: ${g.orte.join(', ')}).` : `${haeuser(g.orte)}: ${text}`;
  });
}

/**
 * Sätze, die sich nur in einer Zahl unterscheiden («Weg 10 m zur Strasse», «Weg 62 m zur Strasse»), als einer mit
 * der Spanne: «Weg 10 bis 87 m zur Strasse». null, wenn sie sich anders unterscheiden.
 */
export function spanne(saetze: string[]): string | null {
  const zahl = /-?\d[\d']*(?:\.\d+)?/g;
  const geruest = saetze.map(x => x.replace(zahl, '#'));
  if (new Set(geruest).size !== 1) return null;
  const werte = saetze.map(x => x.match(zahl) ?? []);
  const anders = werte[0].map((_, i) => new Set(werte.map(w => w[i])).size > 1);
  if (anders.filter(Boolean).length !== 1) return null;
  const i = anders.indexOf(true);
  const zahlen = werte.map(w => Number(w[i].replace(/'/g, '')));
  const lo = werte[zahlen.indexOf(Math.min(...zahlen))][i], hi = werte[zahlen.indexOf(Math.max(...zahlen))][i];
  let n = -1;
  return saetze[0].replace(zahl, m => (++n === i ? `${lo} bis ${hi}` : m));
}

export function befundeBuendeln(b: Befund[]): Befund[] {
  const schluessel = (x: Befund) => `${x.regel}|${x.ok}|${x.hart}|${x.quelle.text}`;
  const gruppen = new Map<string, Befund[]>();
  for (const x of b) gruppen.set(schluessel(x), [...(gruppen.get(schluessel(x)) ?? []), x]);
  return [...gruppen.values()].map(g => {
    if (g.length === 1) return g[0];
    const ist = [...new Set(g.map(x => x.ist))];
    const soll = [...new Set(g.map(x => x.soll))];
    const wo = g.map(x => x.wo).filter((w): w is string => !!w);
    return {
      ...g[0],
      ist: ist.length === 1 ? ist[0] : spanne(ist) ?? (wo.length === g.length ? g.map(x => `${x.wo}: ${x.ist}`).join('; ') : ist.join('; ')),
      soll: soll.join('; '),
      wo: wo.length ? [...new Set(wo)].join(', ') : undefined,
    };
  });
}

function zusammenfassen(b: Befund[], anzahl: number): Befund[] {
  const regeln = [...new Set(b.map(x => x.regel))];
  return regeln.map(r => {
    const alle = b.filter(x => x.regel === r);
    const schlecht = alle.filter(x => !x.ok);
    const erster = schlecht[0] ?? alle[0];
    return {
      ...erster,
      ok: !schlecht.length,
      ist: schlecht.length ? `${schlecht.length} von ${anzahl} Wohnungen, z. B. ${erster.wo}: ${erster.ist}` : `alle ${anzahl} Wohnungen`,
      wo: schlecht.map(x => x.wo).join(', ') || undefined,
    };
  });
}

function projektBefunde(haeuser: Haus[], f: Flaechen, garage: Bauprojekt['garage'], kr: ReturnType<typeof kantonsRecht>): Befund[] {
  const b: Befund[] = [];
  const k = haeuser[0].grundrisse[0].kerne[0];
  b.push({ regel: 'Treppe 1.20 m breit', hart: true, ok: true, ist: `zwei Läufe zu ${de(MASSE.laufBreite, 2)} m`, soll: '≥ 1.20 m', quelle: Q.treppe });
  const st = k.steigung * 100, au = k.auftritt * 100;
  b.push({ regel: 'Steigung und Auftritt', hart: true, ok: st <= 17.5 + 1e-6 && au >= 28 - 1e-6, ist: `${de(st, 1)} / ${de(au, 1)} cm, ${k.steigungen} Steigungen`, soll: '≤ 17.5 / ≥ 28 cm', quelle: Q.stufe });
  b.push({ regel: 'Schrittmass', hart: false, ok: 2 * st + au >= 62 - 1e-6 && 2 * st + au <= 65 + 1e-6, ist: `${de(2 * st + au, 1)} cm`, soll: '62 bis 65 cm', quelle: Q.schritt });
  b.push({ regel: 'Treppenhaus in jedem Geschoss am selben Ort', hart: true, ok: true, ist: 'vom untersten bis zum obersten Geschoss', soll: 'nicht versetzt', quelle: Q.versetzt });
  const gross = Math.max(...haeuser.flatMap(h => h.grundrisse.map(g => g.geschoss.gf)));
  const zuWenig = haeuser.filter(h => h.grundrisse.some(g => g.geschoss.gf > 900) && h.grundrisse[0].kerne.length < 2);
  b.push({ regel: 'Zweites Treppenhaus über 900 m²', hart: true, ok: !zuWenig.length, ist: `grösstes Geschoss ${de(gross)} m²`, soll: '≤ 900 m² je Treppenhaus', quelle: Q.fluchtwegZwei });
  const jeHaus = haeuser.map(h => h.grundrisse.reduce((s, g) => s + g.wohnungen.length, 0));
  const mehrAls8 = jeHaus.some(x => x > 8);
  const ohneLiftZuViele = haeuser.some((h, i) => h.grundrisse[0].kerne.some(c => !c.lift) && jeHaus[i] >= LIFT_AB_WOHNUNGEN);
  const alleMitLift = haeuser.every(h => h.grundrisse[0].kerne.every(c => c.lift));
  b.push({
    regel: 'Lift', hart: true, ok: !ohneLiftZuViele,
    ist: alleMitLift ? 'Lift in jedem Treppenhaus, alle Geschosse' : `ohne Lift: ${haeuser.map((h, i) => (h.grundrisse[0].kerne.some(c => !c.lift) ? `${h.name} mit ${jeHaus[i]} Wohnungen` : '')).filter(Boolean).join(', ')}`,
    soll: mehrAls8 ? 'alle Wohnungen zugänglich (mehr als 8)' : 'ab 5 Wohnungen ein Geschoss zugänglich, darunter kein Lift verlangt', quelle: mehrAls8 ? kr.zugang : kr.zugang5,
  });
  const hoch = haeuser.some(h => h.grundrisse.filter(g => g.geschoss.art !== 'unter').length - 1 > 5);
  b.push({ regel: 'Lift für Krankentrage', hart: true, ok: true, ist: hoch ? 'Kabine 1.10 × 2.10 m' : 'nicht verlangt (höchstens fünf Geschosse über dem Eingang)', soll: 'über fünf Geschosse 2.10 × 1.10 m', quelle: Q.liftGross });
  if (alleMitLift || haeuser.some(h => h.grundrisse[0].kerne.some(c => c.lift))) b.push({ regel: 'Vorplatz vor dem Lift', hart: true, ok: MASSE.vorplatz >= 1.4 && KERN_BREITE - 2 * MASSE.laufBreite - MASSE.auge >= 1.7, ist: `${de(MASSE.vorplatz, 2)} × ${de(KERN_BREITE - 2 * MASSE.laufBreite - MASSE.auge, 2)} m`, soll: '≥ 1.40 × 1.70 m', quelle: Q.vorLift });
  const ueber = haeuser.some(h => h.grundrisse.some(g => g.hinweise.some(s => /Rücksprung/.test(s))));
  if (haeuser.some(h => h.grundrisse.some(g => g.geschoss.art === 'attika'))) {
    b.push({ regel: 'Treppenhaus im Attika', hart: false, ok: !ueber, ist: ueber ? 'reicht über den Rücksprung' : 'im Attika', soll: 'innerhalb des Attikas', quelle: { art: 'Annahme', text: `Annahme: ein Treppenhausaufbau über dem Rücksprung ist nicht geprüft (Bauordnung und ${kr.attika})` } });
  }
  if (haeuser.some(h => h.grundrisse.some(g => g.geschoss.art === 'unter'))) {
    // Im Sockel am Hang ist es geprüft: bergseitig zählt kein Fenster, jeder Wohnraum hat seine Fenster talseitig.
    const sockel = haeuser.filter(h => h.koerper.sockel && h.koerper.grundriss === 'hang');
    const ug = sockel.flatMap(h => h.grundrisse.filter(g => g.geschoss.art === 'unter').flatMap(g => g.wohnungen));
    const ohne = ug.filter(w => w.raeume.some(r => (r.art === 'zimmer' || r.art === 'wohnen') && !r.fenster.length));
    // Gemessen am Fusspunkt der Talfassade: das Gelände dort gegen den Boden des Sockels (Jury 19. Dezember).
    const tal = sockel.map(h => h.koerper.hang?.talGelaende ?? null);
    const imErdreich = tal.some(t => t == null || t > 1e-9);
    const hoechst = Math.max(...tal.map(t => t ?? Infinity));
    b.push(sockel.length === haeuser.length && ug.length
      ? { regel: 'Fenster im Sockel über dem Erdreich', hart: true, ok: !ohne.length && !imErdreich, ist: `${ug.length} Gartenwohnungen talseitig; an der Talfassade liegt das Gelände ${Number.isFinite(hoechst) ? `${de(Math.abs(hoechst), 2)} m ${hoechst > 0 ? 'über' : 'unter'} dem Boden` : 'ungemessen'}; bergseitig ohne Fenster gerechnet${ohne.length ? `; ohne Fenster: ${ohne.map(w => w.nr).join(', ')}` : ''}`, soll: 'Wohnräume mit Fenstern über dem Erdreich; Gelände an der Talfassade nicht über dem Boden', quelle: Q.fenster }
      : { regel: 'Fenster im Untergeschoss über dem Erdreich', hart: false, ok: false, ist: 'nicht geprüft', soll: 'Wohnräume mit Fenstern über dem Erdreich', quelle: Q.fenster });
  }
  // Haustür und Vorplatz stehen seit dem Ort (aussen.ts); Velo- und Kinderwagenraum und Briefkästen sind nicht gezeichnet.
  b.push({ regel: 'Velo- und Kinderwagenraum beim Eingang', hart: false, ok: false, ist: 'nicht gezeichnet, Briefkästen auch nicht', soll: 'neben dem Hauseingang, in Bülach witterungsgeschützt', quelle: { art: 'Gesetz', text: 'BZO Kloten Art. 63, Bülach Ziff. 12.3: Plätze für Kinderwagen und Velos (architekt-wissen)' } });
  const versetzt = nasszellenVersetzt(haeuser);
  b.push({ regel: 'Nasszelle über Nasszelle oder an der Steigzone', hart: false, ok: !versetzt.length, ist: versetzt.length ? `${versetzt.length} versetzt, z. B. ${versetzt.slice(0, 3).join(', ')}` : 'alle über der Nasszelle darunter oder am Treppenhaus', soll: 'Bad und WC über Bad und WC, sonst am Schacht', quelle: Q.steigzone });
  const hnfGf = f.GF ? f.HNF / f.GF : 0, vfGf = f.GF ? f.VF / f.GF : 0;
  b.push({ regel: 'Hauptnutzfläche je Geschossfläche', hart: false, ok: hnfGf >= 0.72 - 1e-6 && hnfGf <= 0.8 + 1e-6, ist: `${de(hnfGf * 100)} %`, soll: '72 bis 80 %', quelle: { art: 'Annahme', text: 'Annahme: Kennzahl guter Wohnbauten (Plan der Projektstudie), nicht gelesen' } });
  b.push({ regel: 'Verkehrsfläche je Geschossfläche', hart: false, ok: vfGf >= 0.08 - 1e-6 && vfGf <= 0.12 + 1e-6, ist: `${de(vfGf * 100)} %`, soll: '8 bis 12 %', quelle: { art: 'Annahme', text: 'Annahme: Kennzahl guter Wohnbauten (Plan der Projektstudie), nicht gelesen' } });
  if (garage) {
    b.push({ regel: 'Abstellräume im Untergeschoss', hart: true, ok: garage.keller.platz >= garage.keller.m2 - 1e-6, ist: `${de(garage.keller.m2)} m² nötig, ${de(garage.keller.platz)} m² Platz`, soll: 'je Wohnung 8 m², bis 2 Zimmer 5 m²', quelle: Q.keller });
    b.push({ regel: 'Parkplätze in der Tiefgarage', hart: false, ok: garage.plaetze >= garage.noetig, ist: `${garage.plaetze} von ${garage.noetig}`, soll: '1 je Wohnung und 10 % Besucher (Annahme)', quelle: { art: 'Annahme', text: 'Annahme: Parkplatzverordnung der Gemeinde nicht eingelesen; Felder nach VSS 40 291' } });
  }
  return b;
}

/**
 * Was der Ort an den Häusern ändert, als Befund: auf welcher Seite die Strasse liegt und was dort liegt. Die
 * Wohnungen sind durchgesteckt (Zimmer hinten, Wohnen vorn): an einer Strasse ist darum immer eine Seite laut.
 */
function ortBefunde(v: Variante, haeuser: Haus[]): Befund[] {
  const ort = v.ort;
  if (!ort) return [];
  const b: Befund[] = [];
  const felsenrain: Quelle = { art: 'Praxis', text: 'Jurybericht Felsenrain 2024: Erschliessung, Nasszellen und Nebenräume zur Lärmseite, Schlafzimmer und Aussenraum abgewandt', url: 'https://espazium.s3.eu-central-1.amazonaws.com/files/2024-03/zuerich-felsenrain-jurybericht.pdf' };
  for (const h of haeuser) {
    if (ort.laerm == null) continue;
    const vornLaut = zurStrasse(h.vorn, ort), hintenLaut = zurStrasse(h.vorn + Math.PI, ort);
    if (!vornLaut && !hintenLaut) {
      b.push({ regel: 'Lärmseite', hart: false, ok: true, ist: `Strasse im ${himmelsrichtung(ort.laerm)} an der Stirnseite: Wohnen und Zimmer schauen nicht zur Strasse`, soll: 'lärmempfindliche Räume abgewandt', quelle: felsenrain, wo: h.name });
      continue;
    }
    // Zimmer, die an der Strassenseite ein Fenster haben.
    const laut = vornLaut ? 'vorn' : 'hinten';
    const zimmer = h.grundrisse.flatMap(g => g.wohnungen.flatMap(w => w.raeume.filter(r => r.art === 'zimmer')));
    const lautZimmer = zimmer.filter(r => r.fassaden.includes(laut)).length;
    b.push({
      regel: 'Lärmseite', hart: false, ok: !vornLaut && lautZimmer === 0,
      ist: vornLaut ? `Wohnen und Loggia schauen nach ${himmelsrichtung(h.vorn)} zur Strasse (die andere Seite schaut nach Norden); Zimmer und Treppenhaus auf der ruhigen Seite`
        : lautZimmer === 0 && h.koerper.grundriss === 'ueberEck' ? `Treppenhaus, Eingang, Bad, Reduit und Arbeitsküche an der Strasse im ${himmelsrichtung(ort.laerm)}; alle Zimmer zur ruhigen Seite, Wohnen/Essen über Eck an der Stirnseite`
        : lautZimmer === 0 ? `Nebenraumschicht an der Strasse im ${himmelsrichtung(ort.laerm)}: Treppenhaus, Eingang, Bad, Reduit und Küche; alle Zimmer, Wohnen und Loggia zur ruhigen Seite`
          : `Treppenhaus und Eingang zur Strasse im ${himmelsrichtung(ort.laerm)}; ${lautZimmer} von ${zimmer.length} Zimmern haben trotzdem Fenster zur Strasse`,
      soll: 'Schlafzimmer und Aussenraum abgewandt', quelle: felsenrain, wo: h.name,
    });
    // Wer die Wohnseite von der Sonne weg dreht, verliert Sonne: das ist ein eigener Konflikt, keine Verbesserung.
    // Über Eck zählt die Sonne im Wohnen selbst (Stirnseite und Arbeitsküche), nicht die ruhige Seite der Zimmer.
    const sued = hauptseiteFuer(h.koerper.richtung);
    if (h.koerper.grundriss === 'ueberEck') {
      const { winkel } = achsen(h.koerper);
      const wohnungen = h.grundrisse.flatMap(g => g.wohnungen);
      const sonne = (w: Wohnung) => {
        const wek = w.raeume.find(r => r.art === 'wohnen');
        const seiten = new Set<Seite>([...(wek?.fassaden ?? []), ...(wek?.fenster ?? []).filter(f => f.seite === 'loggia').map(f => f.blick ?? 'vorn')]);
        return Math.max(0, ...[...seiten].map(sd => sonnenAnteil(winkel(sd), ort)));
      };
      const eck = wohnungen.filter(w => w.muster === 'eck');
      const schlecht = eck.filter(w => sonne(w) < 0.5 - 1e-9);
      b.push({ regel: 'Sonne im Wohnen über Eck', hart: false, ok: eck.length > 0 && !schlecht.length,
        ist: eck.length ? `${eck.length} von ${wohnungen.length} Wohnungen über Eck; Wohnen/Essen hat an der besten Seite ${[...new Set([Math.min(...eck.map(sonne)), Math.max(...eck.map(sonne))].map(x => de(x * 100)))].join(' bis ')} % der Sonnenstunden am 20. März${schlecht.length ? `; zu wenig: ${schlecht.map(w => w.nr).join(', ')}` : ''}` : 'keine Wohnung über Eck: die Stirnseiten tragen keine Wohnung mit Wohnen/Essen',
        soll: 'Wohnen/Essen zur Sonne über die Stirnseite, mindestens die Hälfte der Sonnenstunden', quelle: { art: 'Praxis', text: 'PWG Schürgistrasse S. 35: Eckwohnungen zweiseitig; WBS 2015 Besonnung der Wohnräume (architekt-wissen)' }, wo: h.name });
    } else if (winkelZwischen(sued, h.vorn) > Math.PI / 2) {
      const ist = sonnenAnteil(h.vorn, ort), waere = sonnenAnteil(sued, ort);
      b.push({ regel: 'Sonne auf der Wohnseite', hart: false, ok: ist >= 0.5 - 1e-9, ist: `nach ${himmelsrichtung(h.vorn)} ${de(ist * 100)} % der Sonnenstunden am 20. März (zur Strasse nach ${himmelsrichtung(sued)} wären es ${de(waere * 100)} %)`, soll: 'Wohnseite zur Sonne und weg vom Lärm; geht beides nicht, ist es ein Zielkonflikt', quelle: { art: 'Gesetz', text: 'WBS 2015 (Besonnung der Wohnräume) gegen LSV Art. 31 (lärmempfindliche Räume abgewandt); architekt-wissen' }, wo: h.name });
    }
  }
  for (const h of haeuser) {
    const { winkel } = achsen(h.koerper);
    const wohnungen = h.grundrisse.flatMap(g => g.wohnungen);
    // Die Loggia gehört an Wohnen/Essen (Glas vom Wohnraum, Guggach: «Küche eng am Wohnraum und an der Loggia») und
    // zur Sonne oder Ruhe: nicht nur zur Strasse, nicht nur nach Norden (WBS 2015, Felsenrain).
    const mitLoggia = wohnungen.filter(w => w.raeume.some(r => r.art === 'loggia'));
    if (mitLoggia.length) {
      const falsch = mitLoggia.filter(w => {
        const l = w.raeume.find(r => r.art === 'loggia')!;
        const amWohnen = w.raeume.some(r => r.art === 'wohnen' && r.fenster.some(f => f.seite === 'loggia'));
        const offen = l.offen ?? ['vorn'];
        const nurStrasse = offen.every(sd => zurStrasse(winkel(sd), ort));
        const nurNord = offen.every(sd => nachNorden(winkel(sd)));
        return !amWohnen || nurStrasse || nurNord;
      });
      b.push({ regel: 'Loggia am Wohnen, zur Sonne und Ruhe', hart: false, ok: !falsch.length,
        ist: `${mitLoggia.length} ${mitLoggia.length === 1 ? 'Loggia' : 'Loggien'} ${MASSE.loggiaTiefe.toFixed(2)} m tief${falsch.length ? `; nicht am Wohnen, nur zur Strasse oder nur nach Norden: ${falsch.map(w => w.nr).join(', ')}` : ', alle am Wohnen/Essen und nicht nur zur Strasse oder nach Norden'}`,
        soll: '2.00 m tief, am Wohnraum, zur Sonne und weg von der Strasse', quelle: { art: 'Empfehlung', text: 'HFA-Richtlinie WHA: Loggia 2.00 m tief; Jurybericht Felsenrain: Aussenraum abgewandt; WBS 2015: Aussenbereich direkt zugänglich (architekt-wissen)' }, wo: h.name });
    }
    if (h.koerper.grundriss && h.koerper.grundriss !== 'sonne') {
      const soll = h.koerper.grundriss === 'ueberEck' ? 'eck' : h.koerper.grundriss === 'durchgesteckt' ? 'laerm' : null;
      if (!soll) continue;
      const regel = wohnungen.filter(w => !/Attika/.test(w.geschoss));
      const treffen = regel.filter(w => w.muster === soll || (soll === 'eck' && w.muster === 'laerm'));
      b.push({ regel: 'Grundriss folgt dem Ort', hart: false, ok: treffen.length === regel.length,
        ist: `${h.koerper.grundriss === 'ueberEck' ? 'über Eck' : 'durchgesteckt mit Nebenraumschicht'}: ${treffen.length} von ${regel.length} Wohnungen der Vollgeschosse${treffen.length < regel.length ? '; die übrigen im gewohnten Muster, weil das Muster des Orts weniger Zimmer oder Fläche brachte' : ''}`,
        soll: h.koerper.grundriss === 'ueberEck' ? 'Eckwohnungen über Eck, mittlere mit Nebenraumschicht an der Strasse' : 'Nebenräume zur Strasse, Wohnen und Zimmer zur Sonne', quelle: felsenrain, wo: h.name });
    }
  }
  return b;
}

const nass = (r: Raum) => r.art === 'bad' || r.art === 'dusche';
const ueberlappt = (a: Rechteck, b: Rechteck, rand = 0) => a.x0 < b.x1 + rand && a.x1 > b.x0 - rand && a.y0 < b.y1 + rand && a.y1 > b.y0 - rand;

/**
 * Nasszellen ohne Steigzone: über dem untersten Geschoss jede Nasszelle, die weder über einer Nasszelle des Geschosses
 * darunter liegt noch an einem Treppenhaus mit Schacht (±0.30 m). Ergebnis: «Wohnung Raum».
 */
export function nasszellenVersetzt(haeuser: Haus[]): string[] {
  const aus: string[] = [];
  for (const h of haeuser) h.grundrisse.forEach((g, i) => {
    if (i === 0) return;
    const unten = h.grundrisse[i - 1].wohnungen.flatMap(w => w.raeume.filter(nass).flatMap(r => r.teile));
    const kerne = g.kerne.map(c => c.rahmen);
    for (const w of g.wohnungen) for (const r of w.raeume.filter(nass)) {
      const ok = r.teile.some(t => unten.some(u => ueberlappt(t, u)) || kerne.some(k => ueberlappt(t, k, 0.3)));
      if (!ok) aus.push(`${w.nr} ${r.name}`);
    }
  });
  return aus;
}

/**
 * Fenster in einer Fassade, die auf einer Grenze ohne Abstand steht (geschlossene Bauweise, Quartiererhaltungszone).
 * Eine Grenzfassade ist eine Brandmauer (§ 290 Abs. 1 PBG); Öffnungen darin brauchen die Zustimmung des Nachbarn
 * (§ 289 Abs. 1 PBG), und er darf sie verbauen (Abs. 2). Der Grundriss setzt Fenster noch ohne diese Kenntnis: der
 * Befund sagt es, statt eine Belichtung zu zeigen, die es nicht gibt (Schöneggstrasse 18, 19. Dezember 2026).
 */
function grenzfassaden(v: Variante, haeuser: Haus[]): Befund[] {
  const an0 = v.baufeld.grenze.filter(g => g.abstand === 0 && g.art === 'nachbar');
  if (!an0.length) return [];
  const naheGrenze = (p: Punkt) => an0.some(g => {
    const dx = g.b[0] - g.a[0], dy = g.b[1] - g.a[1], l2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((p[0] - g.a[0]) * dx + (p[1] - g.a[1]) * dy) / l2));
    return Math.hypot(p[0] - g.a[0] - t * dx, p[1] - g.a[1] - t * dy) <= 0.6;
  });
  const treffer: string[] = [];
  for (const h of haeuser) {
    const k = h.koerper, { inLandesnetz } = achsen(k);
    const mitte: Record<Seite, Punkt> = { vorn: [k.laenge / 2, k.tiefe], hinten: [k.laenge / 2, 0], anfang: [0, k.tiefe / 2], ende: [k.laenge, k.tiefe / 2] };
    for (const seite of ['vorn', 'hinten', 'anfang', 'ende'] as Seite[]) {
      if (!naheGrenze(inLandesnetz(mitte[seite]))) continue;
      const n = h.grundrisse.reduce((s, g) => s + g.wohnungen.flatMap(w => w.raeume).flatMap(r => r.fenster).filter(f => f.seite === seite).length, 0);
      if (n) treffer.push(`${h.name}, Fassade ${seite}: ${n} Fenster`);
    }
  }
  return [{
    regel: 'Keine Fenster in der Grenzfassade', hart: false, ok: !treffer.length,
    ist: treffer.length ? `${treffer.join('; ')} auf der Grenze; der Plan belichtet Räume durch eine Brandmauer` : 'keine Fenster auf der Grenze',
    soll: 'Grenzfassade als Brandmauer ohne Öffnungen, Räume zur Strasse oder zum Hof belichtet',
    quelle: { art: 'Gesetz', text: '§ 289 Abs. 1 und § 290 Abs. 1 PBG ZH: Öffnungen in Grenzfassaden nur mit Bewilligung und Zustimmung des Nachbarn; an der Grenze eine Brandmauer' },
  }];
}
