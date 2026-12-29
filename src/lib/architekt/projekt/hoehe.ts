/**
 * Wie hoch ein Haus nach Recht ist: eine Zahl für Prüfliste, Schnitt A–A und Befund (Abnahme 25. Dezember, Winterthur:
 * der Schnitt zeichnete die Höhe talseitig rot, die Prüfliste sagte «6.0 von 8.1 m, erfüllt», weil sie Geschosse mal
 * 3 m rechnete).
 *
 * Gemessen wird ab dem gewachsenen Gelände, rund um das Haus alle 0.5 m, an der tiefsten Stelle. Bis wohin, steht im PBG
 * des Kantons Zürich (LS 700.1, Wortlaut gelesen am 25. Dezember 2026, Nachtrag 134):
 *
 *   Fassadenhöhe   § 278 Abs. 1: von der Fassadenlinie bis zur «Schnittlinie der Fassadenflucht mit der Oberkante der
 *                  Dachkonstruktion»; Abs. 2: bei Flachdachbauten bis zur Oberkante der Brüstung oder des Geländers, ausser
 *                  sie sind mindestens 1 m zurückversetzt.
 *   Gebäudehöhe    § 280 Abs. 1 (Fassung bis 28. Februar 2017): von der «Schnittlinie zwischen Fassade und Dachfläche auf
 *                  den darunterliegenden gewachsenen Boden».
 *   Gesamthöhe     § 281: vom höchsten Punkt der Dachkonstruktion lotrecht auf das massgebende Terrain.
 *
 * Unter dem Schrägdach ist die Schnittlinie die Traufe (Kniestock an der Fassade). Beim Flachdach liegt die Dachfläche
 * 0.20 m über der obersten Decke der Vollgeschosse (Dämmung und Substrat), die gezeichnete Brüstung 0.10 m höher, wie
 * im Fassadenschnitt (Annahmen). Die Zuschläge für dicke Dämmung (bis
 * 25 cm) und an der Giebelseite sind nicht gerechnet: das Mass ist die vorsichtige Lesart.
 *
 * Quartiererhaltungszonen der Stadt Zürich: die Hülle (huelle-q.ts) misst die Höhe selbst ab dem tiefsten gewachsenen Boden
 * (`unterBoden`, hang-q.ts), bis zur Traufe oder zur obersten Decke, dazu ab der Strasse, wo der Abstand der Baulinien sie
 * begrenzt (§ 278 Abs. 1, § 280 Abs. 2 PBG alt). `hoeheHuelle` übersetzt das in dasselbe Mass für Prüfliste und Schnitt.
 */
import type { Punkt } from '@/lib/architekt/geometrie';
import type { Baukoerper, Baurecht } from '@/lib/architekt/typen';
import { gebaeudehoehe } from '@/lib/architekt/hang-q';
import { kniestockVon } from './dachgeschoss';
import { gelaendeAmHaus, himmelsrichtung, umfangPunkte, type Ort } from './ort';
import type { Bauprojekt, Haus } from './typen';

/** Dachrand (Brüstung) des Flachdachs über der obersten Decke, wie Ansicht und Schnitte ihn zeichnen, Meter. */
export const DACHRAND = 0.3;
/** Dachfläche des Flachdachs über der obersten Decke: 0.10 m unter dem Dachrand (fassadenschnitt.ts), Meter. */
export const DACHFLAECHE = 0.2;

type RechtHoehe = Partial<Pick<Baurecht, 'hoehe' | 'hoeheNach' | 'fassung'>> & { kanton?: string };

/**
 * Was an einem Haus neben den Vollgeschossen anrechenbar ist: ein Dachgeschoss oder Attika, ein Untergeschoss mit Wohnräumen. Mit dem
 * Grundriss zählt, was gezeichnet ist, sonst die Geschosse der Studie. (Das Untergeschoss zählt auch ohne Wohnräume, wo es mehrheitlich über
 * dem Boden liegt, § 276 Abs. 1 PBG: das misst rechtspruefung.ts am Gelände.)
 */
export function nutzungVon(k: Pick<Baukoerper, 'geschosse'>, haus?: { grundrisse: { geschoss: Baukoerper['geschosse'][number] }[] } | null): { dach: boolean; unter: boolean } {
  const gs = haus ? haus.grundrisse.map(g => g.geschoss) : k.geschosse;
  return { dach: gs.some(g => g.art === 'attika'), unter: gs.some(g => g.art === 'unter' && !g.nurNebenraeume) };
}
/**
 * Die zulässige Höhe für dieses Haus (zehnte Abnahme, Stäfa: 7.98 m mit bewohntem Attika standen als «erfüllt» da, gerechnet mit den 8.50 m,
 * die nur mit einem Untergeschoss statt des Dachgeschosses gelten). Hängt sie nicht am Dach- oder Untergeschoss, die der Zone.
 */
export function hoeheFuer(recht: RechtHoehe, da: { dach: boolean; unter: boolean }): NonNullable<RechtHoehe['hoehe']> | null {
  const h = recht.hoehe ?? null, n = recht.hoeheNach;
  return h && n && da.unter && !da.dach ? { ...h, wert: n.unter.wert, herkunft: n.unter.herkunft } : h;
}
/** Was beim Flachdach über der obersten Decke noch zählt: nach neuem Recht die Brüstung, nach altem die Dachfläche. */
export const ueberDecke = (recht: RechtHoehe) => (recht.hoehe?.name === 'Gesamthöhe' ? 0 : recht.fassung === 'neu' && recht.kanton !== 'SZ' ? DACHRAND : DACHFLAECHE);

/** Das gewachsene Gelände rund um ein Haus über seinem Erdgeschossboden: die tiefste Stelle, Meter. */
export function tiefstesGelaende(k: Baukoerper, g: Ort['gelaende'] | undefined, umriss?: Punkt[]): { z: number; p: Punkt } {
  const roh = gelaendeAmHaus(k, g, true);
  let best = { z: Infinity, p: k.mitte };
  for (const p of umfangPunkte(umriss ?? k.geschosse.find(x => x.art === 'voll')?.umriss ?? [k.mitte])) { const z = roh(p); if (z < best.z - 1e-9) best = { z, p }; }
  return best;
}

export interface HoeheNachRecht {
  name: 'Gebäudehöhe' | 'Fassadenhöhe' | 'Gesamthöhe';
  ist: number; hoechstens: number; ok: boolean;
  /** Bis wohin gemessen ist, und wie hoch das über dem Erdgeschossboden liegt. */
  bis: string; oben: number;
  /** Gelände an der tiefsten Stelle über dem Erdgeschossboden (negativ: darunter), und wo sie liegt. */
  gelaende: number; wo: string;
  haus: string;
  /** Gemessen ab der Strasse statt ab dem Gelände am Haus: die Höhe aus dem Abstand der Baulinien. */
  abStrasse?: true;
}

/** Quartiererhaltungszonen: die Hülle kennt ihre Höhe. Von zwei Massen (Zone, Baulinien) zählt das, das weniger Luft lässt. */
function hoeheHuelle(k: Baukoerper, recht: RechtHoehe): HoeheNachRecht | null {
  const h = recht.hoehe, m = k.hoeheMax;
  if (!h) return null;
  const mass = (gelaende: number, hoechstens: number, abStrasse?: true): HoeheNachRecht => ({
    name: h.name, ist: k.hoehe - gelaende, hoechstens, ok: k.hoehe - gelaende <= hoechstens + 0.005, bis: k.dach ? 'zur Traufe' : 'zur obersten Decke der Vollgeschosse', oben: k.hoehe,
    gelaende, wo: '', haus: k.hofgebaeude ? 'Hofgebäude' : 'Haus', ...(abStrasse ? { abStrasse } : {}),
  });
  const zone = mass(k.hoehe - gebaeudehoehe(k), k.hofgebaeude && m ? m.wert : h.wert);
  if (!m || k.hofgebaeude) return zone;
  const linien = mass(m.niveau ?? 0, m.wert, true);
  return linien.hoechstens - linien.ist < zone.hoechstens - zone.ist ? linien : zone;
}
/** Hat dieses Haus die Hülle der Quartiererhaltungszonen (huelle-q.ts)? */
export const ausHuelle = (k: Pick<Baukoerper, 'unterBoden' | 'dach' | 'hoeheMax'>) => k.unterBoden != null || !!k.dach || !!k.hoeheMax;

/** Die Höhe eines Hauses nach dem Höhenbegriff seiner Gemeinde; null, wo die Zone keine Höhe nennt. */
export function hoeheNachRecht(k: Baukoerper, haus: Pick<Haus, 'name' | 'grundrisse' | 'gestalt' | 'dachraum'> | null, g: Ort['gelaende'] | undefined, recht: RechtHoehe): HoeheNachRecht | null {
  if (ausHuelle(k)) return hoeheHuelle(k, recht);
  const h = hoeheFuer(recht, nutzungVon(k, haus));
  const voll = k.geschosse.filter(x => x.art === 'voll');
  if (!h || !voll.length) return null;
  const decke = Math.max(...voll.map(x => x.bis)), schraeg = !!haus?.gestalt && haus.gestalt.dach !== 'flach' && !!haus.gestalt.neigung;
  let oben: number, bis: string, umriss = voll[0].umriss;
  if (h.name === 'Gesamthöhe') {
    if (schraeg) {
      // Der First liegt in der Mitte der kürzeren Seite: dort steht er am höchsten, gemessen lotrecht darunter.
      oben = decke + kniestockVon(haus!) + (Math.tan((haus!.gestalt!.neigung * Math.PI) / 180) * Math.min(k.tiefe, k.laenge)) / 2;
      const w = k.laenge >= k.tiefe ? k.richtung : k.richtung + Math.PI / 2, l = Math.max(k.laenge, k.tiefe) / 2;
      umriss = [[k.mitte[0] - Math.cos(w) * l, k.mitte[1] - Math.sin(w) * l], [k.mitte[0] + Math.cos(w) * l, k.mitte[1] + Math.sin(w) * l]];
      bis = 'zum First';
    } else {
      const oberstes = k.geschosse.filter(x => x.art !== 'unter').reduce((a, x) => (x.bis > a.bis ? x : a));
      oben = oberstes.bis; umriss = oberstes.umriss; bis = 'zum höchsten Punkt des Dachs';
    }
  } else if (schraeg) { oben = decke + kniestockVon(haus!); bis = 'zur Traufe'; } else { oben = decke + ueberDecke(recht); bis = ueberDecke(recht) === DACHRAND ? 'zum Dachrand' : 'zur Dachfläche'; }
  const t = tiefstesGelaende(k, g, umriss), ist = oben - t.z;
  const flach = Math.hypot(t.p[0] - k.mitte[0], t.p[1] - k.mitte[1]) < 0.01 || !g;
  return { name: h.name, ist, hoechstens: h.wert, ok: ist <= h.wert + 0.005, bis, oben, gelaende: t.z, wo: flach ? '' : `im ${himmelsrichtung(Math.atan2(t.p[1] - k.mitte[1], t.p[0] - k.mitte[0]))} des Hauses`, haus: haus?.name ?? 'Haus' };
}

/** Das Haus einer Variante, das der zulässigen Höhe am nächsten kommt. */
export function hoechstesHaus(koerper: Baukoerper[], p: Pick<Bauprojekt, 'haeuser'> | null | undefined, g: Ort['gelaende'] | undefined, recht: RechtHoehe): HoeheNachRecht | null {
  let best: HoeheNachRecht | null = null;
  for (const k of koerper) {
    const haus = p?.haeuser.find(h => Math.hypot(h.koerper.mitte[0] - k.mitte[0], h.koerper.mitte[1] - k.mitte[1]) < 0.01) ?? null;
    const x = hoeheNachRecht(k, haus, g, recht);
    if (x && (!best || x.hoechstens - x.ist < best.hoechstens - best.ist)) best = x;
  }
  return best;
}

/** «8.05 von 8.10 m Fassadenhöhe»: derselbe Wortlaut in Prüfliste und Schnitt. */
export const hoeheText = (h: HoeheNachRecht) => `${h.ist.toFixed(2)} von ${h.hoechstens.toFixed(2)} m ${h.name}`;
/** «vom gewachsenen Gelände im Südwesten des Hauses bis zur Traufe». */
export const hoeheWoher = (h: HoeheNachRecht) => h.abStrasse ? `ab der Strasse bis ${h.bis}` : `vom tiefsten gewachsenen Gelände${h.wo ? ` ${h.wo}` : ' am Haus'} bis ${h.bis}`;

/** Fundstelle der Messweise. In Schwyz ist sie nicht gelesen: angenommen wie in Zürich. */
export const messweise = (h: HoeheNachRecht['name'], recht: RechtHoehe) => (recht.kanton === 'SZ' ? 'Messweise: Annahme, vom gewachsenen Boden bis zur Traufe'
  : `Messweise PBG ZH ${h === 'Gesamthöhe' ? '§ 281' : recht.fassung === 'alt' ? '§ 280 Abs. 1 (Fassung bis 2017)' : '§ 278'}`);
