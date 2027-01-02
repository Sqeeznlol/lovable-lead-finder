/**
 * Hält das gezeichnete Haus das Recht? (26. Dezember 2026, Abnahme des Zweigs «formen»: die Freigabe stand auf «frei» bei einem Haus mit
 * 2'036 m² auf 1'888 zulässigen, bei 3.5 m Gebäudeabstand statt 7 m und bei 98 m³ Baumasse zu viel. Sie prüfte nur die Zeichnungen.)
 *
 * Gemessen wird am fertigen Grundriss und am gezeichneten Dach, mit eigener Rechnung: diese Datei ruft weder das Baufeld (baufeld.ts)
 * noch die Suche (volumen.ts, form-suche.ts) noch deren Schätzung der Baumasse (baumasse.ts). Jede Regel nennt ihre Fundstelle:
 *
 *   Ausnützung       § 255 PBG: Fläche innerhalb der Aussenwand in den Vollgeschossen; Dach-, Attika- und Untergeschosse mit Räumen nur
 *                    über dem Freibetrag. Der Familienbonus zählt nur, wenn die gezeichneten Wohnungen ihn verdienen.
 *   Baumasse         § 258 PBG: vom gewachsenen Boden bis zur Oberkante des Dachs, über dem ganzen Umriss
 *   Wohnanteil       ÖREB-Festlegung und Bauordnung: Wohnen höchstens der Anteil an der möglichen Ausnützung
 *   Grenzabstand     Grundabstand mit Mehrlängenzuschlag, rechtwinklig vor jeder Fassade (§§ 21 bis 24 ABV); der grosse vor der
 *                    Hauptwohnseite der Bauordnung
 *   Gebäudeabstand   §§ 271 und 274 PBG: eigener Grenzabstand, über 12 m Höhe mit der Mehrhöhe (§ 270 Abs. 2), und 3.5 m zu jedem Haus nebenan,
 *                    nicht über gesicherte Strassen (§ 272)
 *   Höhe, First      §§ 278 bis 281 PBG: vom tiefsten gewachsenen Boden bis zur Traufe oder zur Dachfläche; First darüber. Wo die Bauordnung
 *                    sie an Dach- oder Untergeschoss knüpft (Stäfa Art. 13), nach dem gezeichneten Haus; wo sie auch ab dem gestalteten Boden
 *                    gilt, ab dem tieferen von beiden
 *   Abgrabung        Tiefe und Teil des Umfangs nach der Bauordnung: gewachsener gegen gestalteten Boden 0.10 m vor jeder Fassade
 *   Erdgeschossboden Stadt Zürich Art. 13 Abs. 3: nirgends mehr als 1 m über dem gewachsenen Boden
 *   Überbauung       § 256 PBG: die Fläche des Hauses mit seinen Aussenwänden
 *
 * `hart`: ist eine Regel verletzt, wird das Haus nie empfohlen. Quartiererhaltungszonen haben kein Bauprojekt, Schwyz ein anderes Recht.
 */
import type { Punkt } from './geometrie';
import type { Baurecht, Graben, Lage, Variante } from './typen';
import { bodenHier, davor, de, drin, ecken, fuss, gebaeudeAus, GRAD, hypot, innenflaeche, KANTON, mass, naechste, FLACHDACH, rand, RECHT_GENAU, SCHRITT, umrisse, vorRechteck, type Fassade, type RechtHier, type RechtMass, type RechtRegel } from './recht-geometrie';
import { ABGRABUNG, abgrabungTief, neigungAm } from './abgrabung';
import { mitZiffer } from './bewertung';
import { weitereRegeln } from './regelpruefung';
import { KELLER_QUELLE, KELLER_SICHTBAR } from './hanggeschoss';
import { hoeheFuer } from './projekt/hoehe';
import { achsen } from './projekt';
import { kellerOben } from './projekt/gelaende-neu';
import { gelaendeAmHaus } from './projekt/ort';
import { namenZusammen } from './projekt/namen';
import { HANG } from './volumen';
import { dachaufsicht } from './projekt/dach';
import type { Bauprojekt, Befund, Haus } from './projekt/typen';
import { wegGelaende } from './projekt/weg';

/** «Flügel A und B», in der Reihenfolge der Buchstaben, gleich welcher Teil zuerst gemessen ist. */
const namenText = (namen: string[]) => namenZusammen([...namen].sort());

export type { RechtMass, RechtRegel } from './recht-geometrie';
export { RECHT_GENAU } from './recht-geometrie';
/** Ebener Streifen der Aufschüttung vor der Fassade, Meter (gelaende-neu.ts). */
const GRUBE_RAND = 0.3;
/** So weit neben der Haustür im Untergeschoss gilt die Wand als Zugang, Meter: der Vorplatz mit seinen Flanken (Annahme). */
const ZUGANG_FREI = 2.5;
/** So nahe an der Fassade läuft ein Weg, der zum Zugang gehört, Meter: seine Böschung reicht bis an die Wand (Annahme). */
const WEG_FREI = 1.5;
/** Oberkante des gezeichneten Dachs über dem Boden des Erdgeschosses, an jedem Punkt eines Hauses; Lukarnen als eigene Flächen. */
function dachUeber(p: Bauprojekt, h: Haus): { hoehe: (q: Punkt) => number; geneigt: boolean; ohneAufbau: (q: Punkt) => number } {
  const oben = Math.max(...h.grundrisse.filter(g => g.geschoss.art === 'voll').map(g => g.geschoss.bis)), auf = dachaufsicht(p, h), i = auf.gruppe.indexOf(h), um = (h.koerper.kote ?? 0) - (auf.gruppe[0].koerper.kote ?? 0);
  const attika = umrisse(h, 'attika').filter(a => !a.g.dachraum);
  if (!auf.modell || !h.gestalt || h.gestalt.dach === 'flach') { // Neben dem Attika liegt die Terrasse auf der Höhe seines Bodens, ohne Dachaufbau darüber: so ist sie gezeichnet (elfte Abnahme, Titel 1'522 statt 1'472 m³).
    const f = (q: Punkt) => { const a = attika.find(x => drin(x.ring, q)); return a ? a.bis + FLACHDACH : attika.length ? oben : oben + FLACHDACH; }; return { hoehe: f, ohneAufbau: () => oben + FLACHDACH, geneigt: false };
  }
  const m = auf.modell, lukarnen = m.lukarnen.filter(l => l.haus === i).flatMap(l => l.dach.map(f => f.map(q => [q[0], q[1], q[2]] as [number, number, number])));
  const ebene = (f: [number, number, number][], q: Punkt): number | null => {
    if (f.length < 3 || !drin(f.map(x => [x[0], x[1]] as Punkt), q)) return null;
    const [a, b, c] = f, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    return Math.abs(n[2]) < 1e-9 ? null : a[2] - (n[0] * (q[0] - a[0]) + n[1] * (q[1] - a[1])) / n[2];
  };
  const dach = (q: Punkt) => (m.hoehe(q, i) ?? oben + um) - um;
  return { ohneAufbau: dach, hoehe: q => Math.max(dach(q), ...lukarnen.map(f => (ebene(f, q) ?? -Infinity) - um)), geneigt: true };
}

/** Verdient der gezeichnete Wohnungsmix den Familienbonus? Anteile der Wohnungen und ihrer Fläche; null, wo es keine Regel gibt. */
export function familienMix(p: Pick<Bauprojekt, 'haeuser' | 'wohnungen'>, regel: Baurecht['familieRegel']): { wohnungen: number; flaeche: number; ok: boolean; gross: number; alle: number } | null {
  if (!regel) return null;
  const gross = p.wohnungen.filter(w => w.zimmer >= regel.zimmerAb), gewerbe = p.haeuser.flatMap(h => h.grundrisse.flatMap(g => g.gewerbe ?? [])).reduce((s, r) => s + r.m2, 0);
  const alle = p.wohnungen.length, m2 = p.wohnungen.reduce((s, w) => s + w.hnf, 0) + gewerbe, a = alle ? gross.length / alle : 0, f = m2 ? gross.reduce((s, w) => s + w.hnf, 0) / m2 : 0;
  return { wohnungen: a, flaeche: f, ok: a > regel.anteilWohnungen + 1e-9 && f > regel.anteilFlaeche + 1e-9, gross: gross.length, alle };
}

/** Der Mehrlängenzuschlag der Bauordnung für diese Fassadenlänge und Höhe, Meter; dazu das Höchstmass des Abstands. */
function zuschlag(r: Baurecht, laenge: number, hoehe: number): { plus: number; hoechstens: number } {
  const gilt = r.mehrlaenge.filter(m => m.abHoehe == null || (m.hoeher ? hoehe > m.abHoehe : hoehe >= m.abHoehe)).sort((a, b) => (b.abHoehe ?? 0) - (a.abHoehe ?? 0))[0];
  return gilt ? { plus: Math.min(Math.max(0, laenge - gilt.ab) * gilt.anteil, gilt.zuschlagHoechstens ?? Infinity), hoechstens: gilt.hoechstens ?? Infinity } : { plus: 0, hoechstens: Infinity };
}

/** Alle Masse eines Projekts gegen das Recht der Zone; `lage` für Nachbarhäuser, Baulinien und Gelände. */
export function rechtMessen(p: Bauprojekt, v: Variante, recht: RechtHier, lage: Pick<Lage, 'boden' | 'nachbarn' | 'baulinien' | 'gelaende' | 'gelaendeRaster' | 'register' | 'parzelle'>): RechtMass[] {
  if (recht.kanton === 'SZ' || !recht.ziffer || !p.haeuser.length || v.planKoerper) return [];
  const aus: RechtMass[] = [], wand = p.wand ?? 0.4, z = recht.ziffer, F = v.ziffer.flaeche, boden = bodenHier(lage, v), haeuser = p.haeuser;
  const hoechstens = (regel: RechtRegel, ist: number, soll: number, einheit: RechtMass['einheit'], satz: string, quelle: string, spiel: number) => aus.push({ regel, ist, soll, einheit, art: 'hoechstens', ok: ist <= soll + spiel, satz, quelle });

  // ---- Ziffer
  const mix = familienMix(p, recht.familieRegel ?? null), familie = v.ziffer.bonus > 0 && v.art === 'familien';
  if (familie && recht.familieRegel && mix) aus.push({ regel: 'Familienbonus', ist: mix.wohnungen * 100, soll: recht.familieRegel.anteilWohnungen * 100, einheit: '%', art: 'mindestens', ok: mix.ok,
    satz: `${mix.gross} von ${mix.alle} Wohnungen haben mindestens ${de(recht.familieRegel.zimmerAb)} Zimmer (verlangt mehr als ${de(recht.familieRegel.anteilWohnungen * 100)} %), sie machen ${de(mix.flaeche * 100)} % der Nutzfläche aus (mehr als ${de(recht.familieRegel.anteilFlaeche * 100)} %)`, quelle: recht.familieRegel.herkunft.quelle });
  const bonus = familie && !mix?.ok ? 0 : v.ziffer.bonus, womit = bonus ? `mit ${de(bonus * 100)} % ${familie ? 'Familienbonus' : 'Zuschlag für die Arealüberbauung'}` : recht.familieRegel ? 'ohne Familienbonus' : 'Grundziffer';
  if (z.art === 'AZ' && !z.grundflaeche) {
    const ugRaum = haeuser.some(h => umrisse(h, 'unter').some(u => !u.neben)), moeglich = (ugRaum ? z.wert : z.ohneUntergeschoss?.wert ?? z.wert) * F * (1 + bonus);
    const voll = haeuser.flatMap((h, haus) => umrisse(h, 'voll').map(u => ({ m2: innenflaeche(u.ring, wand), g: u.g, haus }))), summe = voll.reduce((s, x) => s + x.m2, 0);
    // Dach-, Attika- und Untergeschosse mit Räumen: je Geschoss frei bis zur Fläche, die sich aus der gleichmässig verteilten Ausnützung ergibt.
    const frei = moeglich / Math.max(1, recht.vollgeschosse?.wert ?? Math.max(...haeuser.map(h => umrisse(h, 'voll').length)));
    const andere = (['attika', 'unter'] as const).flatMap(art => {
      const teile = haeuser.flatMap((h, haus) => umrisse(h, art).filter(u => !u.neben).map(u => ({ haus, g: u.g, m2: u.g.dachraum || u.g.geschoss.hang ? u.g.wohnungen.reduce((q, w) => q + w.hnf + w.nnf + w.vf, 0) : innenflaeche(u.ring, wand) })));
      const alle = teile.reduce((t, x) => t + x.m2, 0), darueber = Math.max(0, alle - frei);
      return teile.map(x => ({ ...x, m2: alle > 0 ? (x.m2 * darueber) / alle : 0 }));
    }), ueber = andere.reduce((s, x) => s + x.m2, 0);
    const ist = summe + ueber;
    hoechstens('Ausnützung', ist, moeglich, 'm²', `${de(ist)} von ${de(moeglich)} m² anrechenbar (${de(z.wert * 100)} % von ${de(F)} m², ${womit})`, `§ 255 PBG; ${z.herkunft.quelle}`, RECHT_GENAU.anteil * moeglich);
    aus[aus.length - 1].jeGeschoss = [...voll, ...andere].map(x => ({ haus: x.haus, geschoss: x.g.geschoss.name, m2: x.m2 }));
    if (recht.wohnanteil?.max != null) {
      // Gewerbe eines Geschosses mit seinem Teil von Treppenhaus und Gängen (§ 20 Abs. 2 ABV: nach dem Verhältnis der Nutzungen).
      const gewerbe = voll.reduce((s, x) => { const g = (x.g.gewerbe ?? []).reduce((t, r) => t + r.m2, 0), w = x.g.wohnungen.reduce((t, r) => t + r.hnf + r.nnf + r.vf, 0); return s + (g > 0 ? (x.m2 * g) / (g + w) : 0); }, 0);
      const wohnen = ist - gewerbe, darf = recht.wohnanteil.max * moeglich;
      hoechstens('Wohnanteil', wohnen, darf, 'm²', `${de(wohnen)} m² Wohnen, zulässig ${de(darf)} m² (${de(recht.wohnanteil.max * 100)} % von ${de(moeglich)} m² möglicher Ausnützung)${gewerbe > 0.5 ? `; ${de(gewerbe)} m² Gewerbe` : ''}`, recht.wohnanteil.herkunft.quelle, RECHT_GENAU.anteil * darf);
    }
  } else if (z.art === 'BMZ') {
    const geneigt = haeuser.every(h => h.gestalt && h.gestalt.dach !== 'flach'), s = recht.bmzSchraegdach, begehbar = haeuser.every(h => h.grundrisse.some(g => g.dachraum));
    const plus = s && geneigt && Math.min(...haeuser.map(h => h.gestalt?.neigung ?? 0)) >= (s.abNeigung ?? 0) && (!s.begehbar || begehbar) ? s.plus : 0, moeglich = (z.wert * (1 + bonus) + plus) * F;
    let ist = 0;
    for (const h of haeuser) {
      const r = umrisse(h, 'voll').reduce((a, b) => (mass(b.ring) > mass(a.ring) ? b : a)).ring, dach = dachUeber(p, h), xs = r.map(q => q[0]), ys = r.map(q => q[1]), kote = h.koerper.kote;
      let n = 0, summe = 0;
      for (let x = Math.min(...xs) + SCHRITT / 2; x < Math.max(...xs); x += SCHRITT) for (let y = Math.min(...ys) + SCHRITT / 2; y < Math.max(...ys); y += SCHRITT) if (drin(r, [x, y])) {
        const g = boden([x, y]); n++; summe += Math.max(0, dach.hoehe([x, y]) - (g != null && kote != null ? g - kote : 0));
      }
      ist += (summe / Math.max(1, n)) * mass(r);
    }
    hoechstens('Baumasse', ist, moeglich, 'm³', `${de(ist)} von ${de(moeglich)} m³ vom gewachsenen Boden bis zur Oberkante des Dachs${haeuser.some(h => !h.gestalt || h.gestalt.dach === 'flach') ? `, mit ${de(FLACHDACH, 2)} m Dachaufbau` : ''} (${de(z.wert + plus, 2)} m³/m² auf ${de(F)} m², ${plus ? 'mit dem Zuschlag für das Schrägdach' : womit})`, `§ 258 PBG; ${z.herkunft.quelle}${plus ? `; ${s!.herkunft.quelle}` : ''}`, RECHT_GENAU.anteil * moeglich);
  }

  // ---- Überbauungsziffer: was die Häuser mit ihren Aussenwänden vom Land decken
  if (recht.ueberbauung) {
    const deckt = haeuser.reduce((s, h) => s + Math.max(...umrisse(h, 'voll').map(u => mass(u.ring))), 0), darf = recht.ueberbauung.wert * F;
    hoechstens('Überbauungsziffer', deckt, darf, 'm²', `${de(deckt)} von ${de(darf)} m² überbaut (${de(recht.ueberbauung.wert * 100)} % von ${de(F)} m²)`, recht.ueberbauung.herkunft.quelle, RECHT_GENAU.anteil * darf);
  }

  // ---- Das gestaltete Gelände am Haus. Hauszugänge: der Vorplatz vor jeder Haustür und wo ein Weg zu ihr der Fassade entlangführt;
  // Gartenausgänge: die Sitzplätze. Parkfelder am Haus sind kein Zugang.
  const wege = (p.aussen?.eingaenge ?? []).flatMap(e => (e.profil ? wegGelaende(e.profil, e.breite) : []));
  const amZugang = (q: Punkt) => haeuser.some(h => (h.koerper.graben ?? []).some(g => (g.zugaenge ?? []).some(x => hypot(q[0] - x.o[0], q[1] - x.o[1]) < ZUGANG_FREI))) || wege.some(w => vorRechteck(w, q) < WEG_FREI);
  const amGarten = (q: Punkt) => !!recht.hang?.darf.gartenausgang && haeuser.some(h => (h.koerper.graben ?? []).some(g => [...(g.abtrag ?? []), ...(g.auffuellung ?? [])].some(r => vorRechteck(r, q) < 0.3)));

  // ---- Höhe und First je Haus, ab dem tiefsten gewachsenen Boden am Umriss
  let hoechste: { ist: number; h: Haus; hoehe: NonNullable<Baurecht['hoehe']>; gestaltet: boolean } | null = null, first: { ist: number; h: Haus } | null = null;
  for (const h of haeuser) {
    const r = umrisse(h, 'voll')[0].ring, dach = dachUeber(p, h), kote = h.koerper.kote ?? 0, rs = rand(r), gewachsen = Math.min(...rs.map(q => { const g = boden(q); return g == null || h.koerper.kote == null ? 0 : g - kote; }));
    // «Die Gebäudehöhe muss auch vom gestalteten Terrain aus eingehalten werden» (Zürich Art. 10, Stäfa Art. 35, Bülach Ziff. 12.6), Zugänge ausgenommen.
    const neu = recht.hang?.darf.sichtbarHoehe && h.koerper.kote != null ? gelaendeAmHaus(h.koerper, v.ort?.gelaende) : null, tief = Math.min(gewachsen, ...(neu ? rs.filter(q => !amZugang(q) && !amGarten(q)).map(neu) : []));
    const innen: Punkt = [r.reduce((s, q) => s + q[0], 0) / r.length, r.reduce((s, q) => s + q[1], 0) / r.length];
    const zumInnern = (q: Punkt): Punkt => { const l = hypot(innen[0] - q[0], innen[1] - q[1]) || 1; return [q[0] + ((innen[0] - q[0]) / l) * 0.02, q[1] + ((innen[1] - q[1]) / l) * 0.02]; };
    // Die Traufe ist die tiefste Stelle des Dachs über der Fassade. Ein Flügel ist ein eigenes Haus der Figur und wird für sich gemessen.
    const oben = dach.geneigt ? Math.min(...rs.map(q => dach.ohneAufbau(zumInnern(q)))) : Math.max(...h.grundrisse.filter(g => g.geschoss.art === 'voll').map(g => g.geschoss.bis)) + FLACHDACH;
    let hoch = oben;
    if (dach.geneigt) { const xs = r.map(q => q[0]), ys = r.map(q => q[1]); for (let x = Math.min(...xs); x < Math.max(...xs); x += SCHRITT / 2) for (let y = Math.min(...ys); y < Math.max(...ys); y += SCHRITT / 2) if (drin(r, [x, y])) hoch = Math.max(hoch, dach.ohneAufbau([x, y])); }
    const gesamt = recht.hoehe?.name === 'Gesamthöhe', ist = (gesamt ? Math.max(hoch, ...h.koerper.geschosse.map(g => g.bis + FLACHDACH)) : oben) - tief;
    // Dachgeschoss oder Untergeschoss: wovon die Höhe abhängt, steht am gezeichneten Haus. Ein Untergeschoss zählt auch ohne Wohnräume, wo es
    // mehrheitlich über dem gewachsenen Boden liegt (§ 276 Abs. 1 PBG, Fassung bis 2017).
    const ug = umrisse(h, 'unter')[0], ueberBoden = h.koerper.kote == null ? 0 : rs.reduce((s, q) => s - ((boden(q) ?? kote) - kote), 0) / rs.length;
    const da = { dach: h.grundrisse.some(g => g.geschoss.art === 'attika'), unter: !!ug && (!ug.neben || ueberBoden > (ug.bis - ug.von) / 2 + RECHT_GENAU.hoehe) };
    if (recht.hoeheNach && da.dach && da.unter) aus.push({ regel: 'Dach- oder Untergeschoss', ist: 2, soll: 1, einheit: 'Geschoss', art: 'hoechstens', ok: false, satz: `${h.name}: Dachgeschoss oder Attika, und das Untergeschoss ${ug!.neben ? `liegt im Mittel ${de(ueberBoden, 2)} m über dem gewachsenen Boden, mehrheitlich darüber` : 'hat Wohnräume'}: zulässig ist nur eines von beiden`, quelle: recht.hoehe!.herkunft.quelle });
    const hoehe = hoeheFuer(recht, da);
    if (hoehe && recht.hoeheNach && da.unter && !da.dach) hoechstens('Höhe über Boden', Math.max(hoch, oben) - tief, recht.hoeheNach.gesamt.wert, 'm', `${h.name}: ${de(Math.max(hoch, oben) - tief, 2)} von ${de(recht.hoeheNach.gesamt.wert, 2)} m Gesamthöhe`, recht.hoeheNach.gesamt.herkunft.quelle, RECHT_GENAU.hoehe);
    if (hoehe && (!hoechste || ist - hoehe.wert > hoechste.ist - hoechste.hoehe.wert)) hoechste = { ist, h, hoehe, gestaltet: tief < gewachsen - 0.005 };
    // Alte Fassung: über der tiefsten Schnittlinie von Fassade und Dach; neue: über dem Boden, bis zur zulässigen Fassadenhöhe und dem Mass darüber (§ 280 Abs. 1).
    const f = hoch - (recht.dachhoehe?.ueberZulaessig ? tief : oben);
    if (dach.geneigt && (!first || f > first.ist)) first = { ist: f, h };
  }
  if (hoechste) hoechstens('Höhe über Boden', hoechste.ist, hoechste.hoehe.wert, 'm', `${hoechste.h.name}: ${de(hoechste.ist, 2)} von ${de(hoechste.hoehe.wert, 2)} m ${hoechste.hoehe.name} ab dem tiefsten ${hoechste.gestaltet ? 'gestalteten' : 'gewachsenen'} Boden`, hoechste.hoehe.herkunft.quelle, RECHT_GENAU.hoehe);
  if (recht.dachhoehe?.name === 'Firsthöhe' && first) {
    const d = recht.dachhoehe, neu = !!d.ueberZulaessig && !!recht.hoehe, soll = d.wert + (neu ? recht.hoehe!.wert : 0);
    if (!d.ueberZulaessig || recht.hoehe) hoechstens('Firsthöhe', first.ist, soll, 'm', neu ? `${first.h.name}: First ${de(first.ist, 2)} m über dem tiefsten Boden am Haus, zulässig ${de(soll, 2)} m (Fassadenhöhe ${de(recht.hoehe!.wert, 2)} m und ${de(d.wert, 2)} m für das Schrägdach)` : `${first.h.name}: First ${de(first.ist, 2)} m über der Traufe, zulässig ${de(soll, 2)} m`, d.herkunft.quelle, RECHT_GENAU.hoehe);
  }

  // ---- Abgrabung und Boden je Gebäude: gewachsener gegen gestalteten Boden, 0.10 m vor jeder Fassade alle 0.25 m
  for (const g of gebaeudeAus(p)) {
    const k0 = g.haeuser[0].koerper;
    if (k0.kote == null || !(lage.gelaendeRaster ?? v.ort?.gelaende?.raster ?? v.ort?.gelaende?.ebene)) continue;
    const neu = gelaendeAmHaus(k0, v.ort?.gelaende), name = namenText(g.namen);
    const punkte = g.fassaden.flatMap(f => { const L = hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]), n = Math.max(1, Math.round(L / 0.25)); return Array.from({ length: n }, (_, i) => { const s = ((i + 0.5) * L) / n; return { m: L / n, q: [f.a[0] + f.t[0] * s + f.n[0] * 0.1, f.a[1] + f.t[1] * s + f.n[1] * 0.1] as Punkt }; }); });
    const umfang = punkte.reduce((s, x) => s + x.m, 0), tiefe = punkte.map(x => ({ ...x, d: boden(x.q)! - (neu(x.q) + k0.kote!), frei: amZugang(x.q) || amGarten(x.q) })), darf = recht.hang?.darf, quelle = recht.hang?.abgrabung?.quelle;
    const neigung = neigungAm(punkte.map(x => x.q), q => boden(q)!), { tief, annahme } = abgrabungTief(darf, neigung), ist = Math.max(0, ...tiefe.filter(x => !x.frei).map(x => x.d));
    aus.push({ regel: 'Abgrabung', ist, soll: tief, einheit: 'm', art: 'hoechstens', ok: annahme || ist <= tief + RECHT_GENAU.hoehe, ...(annahme ? { annahme: true as const } : {}),
      satz: `${name}: ${ist < ABGRABUNG.ab ? 'am Haus nicht abgegraben' : `am Haus höchstens ${de(ist, 2)} m abgegraben`}, ${annahme ? `${darf ? 'die Bauordnung sagt nur «untergeordnet» oder «geringfügig»' : 'was die Bauordnung zulässt, ist nicht gelesen'}: gerechnet mit ${de(tief, 2)} m` : `zulässig ${de(tief, 2)} m${darf!.flach ? ` bei ${de(neigung * 100)} % Hangneigung am Haus` : ''}`}`,
      quelle: quelle ? (annahme ? `Annahme · ${quelle}` : quelle) : 'Annahme der Studie, wo die Bauordnung nicht gelesen ist' });
    if (!annahme && darf!.umfang) {
      const teil = tiefe.filter(x => x.d > ABGRABUNG.ab && !(darf!.zugaenge === 'alles' && x.frei)).reduce((s, x) => s + x.m, 0) / umfang;
      hoechstens('Abgrabung', teil * 100, darf!.umfang * 100, '%', `${name}: an ${de(teil * 100)} % des Umfangs mehr als ${de(ABGRABUNG.ab, 2)} m abgegraben, zulässig ${de(darf!.umfang * 100)} %${darf!.zugaenge === 'alles' ? ', Hauszugänge ausgenommen' : ''}`, quelle!, 1);
    }
    if (recht.bodenHoechstens) for (const h of g.haeuser) {
      const hoch = Math.max(...rand(umrisse(h, 'voll')[0].ring).map(q => h.koerper.kote! - boden(q)!));
      hoechstens('Erdgeschossboden', hoch, recht.bodenHoechstens.wert, 'm', `${h.name}: der Erdgeschossboden liegt bis ${de(Math.max(0, hoch), 2)} m über dem gewachsenen Boden, zulässig ${de(recht.bodenHoechstens.wert, 2)} m`, recht.bodenHoechstens.herkunft.quelle, RECHT_GENAU.hoehe);
    }
  }

  // ---- Keller ohne Wohnräume: wie viel von ihm über dem gestalteten Boden steht, rund um das Haus (nicht, wo ein Teil derselben Figur anstösst)
  // Haustüren, die tiefer liegen (im Untergeschoss, oder die des angebauten, tieferen Teils), und Wege, die der Fassade entlang
  // führen: Hauszugänge und Garagenzufahrten sind ausgenommen (§ 293 Abs. 2 PBG).
  const unten = (h: Haus, g: Graben, x: { boden?: number }) => (x.boden ?? g.boden) < h.koerper.kote! - KELLER_SICHTBAR;
  const amWeg = (h: Haus, q: Punkt) => (h.koerper.graben ?? []).some(g => (g.wege ?? []).some(w => {
    const dx = q[0] - w.mitte[0], dy = q[1] - w.mitte[1], c = Math.cos(w.richtung), s = Math.sin(w.richtung), u = dx * c + dy * s;
    return hypot(Math.max(0, Math.abs(u) - w.laenge / 2), Math.max(0, Math.abs(dy * c - dx * s) - w.tiefe / 2)) < WEG_FREI && w.za + (w.zb - w.za) * Math.min(1, Math.max(0, 0.5 + u / w.laenge)) < h.koerper.kote! - KELLER_SICHTBAR;
  }));
  let keller: { ist: number; auf: number; h: Haus } | null = null;
  for (const h of haeuser) {
    // Der Flügel ein halbes Geschoss tiefer hat keinen Keller, aber denselben Sockel: auch er steht höchstens 1.5 m frei, mit höchstens 1.50 m Auftrag.
    const e = h.koerper.erschliessung, nur = e?.rolle === 'gast' && e.halb ? umrisse(h, 'voll').filter(u => u.g.geschoss.name === 'Erdgeschoss').map(u => ({ ...u, bis: u.g.geschoss.von })) : umrisse(h, 'unter').filter(u => u.neben && !u.g.geschoss.hang);
    if (h.koerper.kote == null || !nur.length) continue;
    const u = nur.reduce((a, b) => (b.bis > a.bis ? b : a)), kote = h.koerper.kote, neu = gelaendeAmHaus(h.koerper, v.ort?.gelaende), andere = haeuser.filter(x => x !== h).flatMap(x => umrisse(x, 'voll').map(q => q.ring));
    for (const q of rand(u.ring)) {
      const z = boden(q);
      // Ausgenommen sind Haus- und Kellerzugänge (§ 293 Abs. 2 PBG): vor der Tür liegt das Gelände auf ihrer Schwelle.
      if (z == null || andere.some(r => naechste([q, q], r).d < 0.6) || (h.koerper.graben ?? []).some(g => (g.zugaenge ?? []).some(x => unten(h, g, x) && hypot(q[0] - x.o[0], q[1] - x.o[1]) < ZUGANG_FREI)) || amWeg(h, q)) continue;
      const ist = u.bis - neu(q), auf = neu(q) + kote - z;
      if (!keller || ist > keller.ist + 0.005 || (ist > keller.ist - 0.005 && auf > keller.auf)) keller = { ist, auf: Math.max(auf, keller?.auf ?? 0), h };
    }
  }
  if (keller) {
    // Die Böschung der Aufschüttung endet auf dem eigenen Land: 0.3 m eben vor der Fassade, dann 60 % Gefälle.
    const k = keller.h, ring = umrisse(k, 'voll')[0].ring, hoch = k.koerper.kote! + kellerOben(k)! - KELLER_SICHTBAR;
    const druebenAuf = keller.auf <= 0.05 ? 0 : Math.max(0, ...v.baufeld.grundstueck.flatMap(x => rand(x[0])).map(q => { const z = boden(q), d = naechste([q, q], ring).d; return z == null ? 0 : hoch - Math.max(0, d - GRUBE_RAND) * 0.6 - z; }));
    hoechstens('Untergeschoss', keller.ist, KELLER_SICHTBAR, 'm', `${keller.h.name}: ${keller.h.koerper.erschliessung?.rolle === 'gast' && keller.h.koerper.erschliessung.halb ? 'der Sockel' : 'der Keller ohne Wohnräume'} steht ${de(Math.max(0, keller.ist), 2)} m über dem gestalteten Boden, zulässig ${de(KELLER_SICHTBAR, 2)} m${keller.auf > 0.05 ? `, dafür ${de(keller.auf, 2)} m aufgeschüttet` : ''}`, KELLER_QUELLE, RECHT_GENAU.hoehe);
    if (keller.auf > HANG.aufschuetten + RECHT_GENAU.hoehe) hoechstens('Untergeschoss', keller.auf, HANG.aufschuetten, 'm', `${keller.h.name}: am ${keller.h.koerper.erschliessung?.rolle === 'gast' && keller.h.koerper.erschliessung.halb ? 'Sockel' : 'Keller'} ${de(keller.auf, 2)} m aufgeschüttet, höchstens ${de(HANG.aufschuetten, 2)} m`, KELLER_QUELLE, RECHT_GENAU.hoehe);
    if (druebenAuf > 0.1) hoechstens('Untergeschoss', druebenAuf, 0, 'm', `${k.name}: die Aufschüttung am Keller reichte an der Grenze noch ${de(druebenAuf, 2)} m hoch auf fremdes Land`, KELLER_QUELLE, 0.1);
  }

  // ---- Baubereich eines gelesenen Gestaltungsplans: jede Ecke jedes Geschosses liegt darin
  if (recht.baubereich) {
    const feld = recht.baubereich.umriss.map(x => ecken(x[0])), randFeld = (q: Punkt) => Math.min(...feld.flatMap(r => r.map((a, i) => { const f = fuss(q, a, r[(i + 1) % r.length]); return hypot(q[0] - f[0], q[1] - f[1]); })));
    const ueber = Math.max(0, ...haeuser.flatMap(h => umrisse(h, 'voll').flatMap(u => u.ring)).map(q => (feld.some(r => drin(r, q)) ? 0 : randFeld(q))));
    hoechstens('Baubereich', ueber, 0, 'm', ueber > RECHT_GENAU.abstand ? `${de(ueber, 2)} m über den ${recht.baubereich.name} hinaus` : `im ${recht.baubereich.name}`, recht.baubereich.herkunft.quelle, RECHT_GENAU.abstand);
  }

  // ---- Abstände
  if (recht.abstaendeGelesen) {
    const hoehe = hoechste?.ist ?? 0, grenze = v.baufeld.grenze, nachbarn = grenze.filter(g => g.art === 'nachbar'), eigene = v.baufeld.grundstueck.map(x => x[0]);
    const linien = lage.baulinien.filter(b => b.verkehr).map(b => b.linie), strassen = grenze.filter(g => g.art !== 'nachbar');
    // Wie weit ein Punkt hinter der Bauflucht liegt: hinter der Baulinie, sonst hinter dem Strassenabstand.
    const hinter = (q: Punkt) => Math.min(...(strassen.some(g => g.baulinie) ? linien.flatMap(l => l.slice(1).map((b, i) => { const f = fuss(q, l[i], b); return hypot(q[0] - f[0], q[1] - f[1]); })) : []), ...strassen.filter(g => !g.baulinie).map(g => { const f = fuss(q, g.a, g.b); return hypot(q[0] - f[0], q[1] - f[1]) - g.abstand; }), Infinity);
    const zumNachbarn: { ist: number; soll: number; rand: number; satz: string }[] = [], haeuserNebenan: (RechtMass & { rand: number })[] = [];
    // Die Häuser nebenan: was mehrheitlich ausserhalb des Grundstücks steht.
    const fremd = lage.boden.filter(b => b.art === 'gebaeude').map(b => ({ b, r: ecken(b.umriss[0][0]) })).filter(x => x.r.length >= 3 && x.r.filter(q => eigene.some(e => drin(e, q))).length <= x.r.length / 2 && !eigene.some(e => drin(e, [x.r.reduce((s, q) => s + q[0], 0) / x.r.length, x.r.reduce((s, q) => s + q[1], 0) / x.r.length])));
    /** Die eigenen Gebäude mit dem Grenzabstand jeder Fassade: zwischen ihnen gilt die Summe beider, wie wenn eine Grenze dazwischenläge (§ 271 PBG). */
    const eigen: { namen: string; ringe: Punkt[][]; fassaden: { f: Fassade; soll: (q: Punkt) => number }[]; klein: (q: Punkt) => number }[] = [];
    for (const g of gebaeudeAus(p)) {
      const jeFassade = g.fassaden.map(f => {
        // § 24 ABV: ein zurückliegender Teil wird durch die vorspringenden hindurch gemessen, ein vorspringender für sich.
        const teile = g.fassaden.filter(x => x.n[0] * f.n[0] + x.n[1] * f.n[1] > 0.996 && x.front >= f.front - 0.1), us = teile.flatMap(x => [x.a, x.b]).map(q => q[0] * f.t[0] + q[1] * f.t[1]);
        return { f, laenge: Math.max(...us) - Math.min(...us), az: (((90 - Math.atan2(f.n[1], f.n[0]) * GRAD) % 360) + 360) % 360 };
      });
      // Steht ein Hauptgebäude näher, zählen beide Fassadenlängen für den Mehrlängenzuschlag zusammen (Zürich Art. 14 Abs. 3, Kloten Art. 54 Abs. 5, Maur
      // Art. 32 Abs. 2, Stäfa Art. 14a Abs. 2): das Haus daneben in der Flucht dieser Fassade, das eigene und das fremde.
      const unter = recht.laengenZusammen?.wert ?? 0;
      if (unter) for (const x of jeFassade) for (const r of [...fremd.filter(y => !/nebengeb/i.test(y.b.text) && !strassen.some(z => naechste(y.r, [z.a, z.b]).d < 0.05)).map(y => y.r), ...gebaeudeAus(p).filter(o => o.namen.join() !== g.namen.join()).flatMap(o => o.ringe)]) {
        if (Math.min(...g.ringe.map(q => naechste(q, r).d)) >= unter - RECHT_GENAU.abstand) continue;
        const auf = (qs: Punkt[], t: Punkt) => { const w = qs.map(q => q[0] * t[0] + q[1] * t[1]); return [Math.min(...w), Math.max(...w)]; }, alle = g.ringe.flat(), [u0, u1] = auf(alle, x.f.t), [v0, v1] = auf(r, x.f.t), [m0, m1] = auf(alle, x.f.n), [n0, n1] = auf(r, x.f.n), gap = Math.max(v0 - u1, u0 - v1);
        if (gap > 0.1 && gap < unter && Math.min(m1, n1) - Math.max(m0, n0) > 0.5) x.laenge += v1 - v0;
      }
      // Die Fassade mit dem grossen Grundabstand: im Sektor der Bauordnung oder die am meisten nach Süden gerichtete der langen Seite.
      const regel = recht.hauptseiteRegel, sued = (x: (typeof jeFassade)[number]) => Math.abs(x.az - 180), lang = Math.max(...jeFassade.map(x => x.laenge));
      const auswahl = !regel ? [] : regel.art === 'sektor' ? jeFassade.filter(x => x.az >= regel.von - 0.6 && x.az <= regel.bis + 0.6) : jeFassade.filter(x => x.laenge > lang - 0.3);
      let haupt = auswahl.length ? auswahl.reduce((a, b) => (sued(b) < sued(a) - 1 ? b : a)).f.n : null;
      // Sind beide Seiten gleich lang, ist jede die Längsseite: es zählt die, vor der der Abstand liegt.
      const quer = haupt && regel?.art === 'laengsSued' ? auswahl.filter(x => Math.abs(x.f.n[0] * haupt![0] + x.f.n[1] * haupt![1]) < 0.1).sort((a, b) => sued(a) - sued(b))[0] : undefined;
      // Angebaut an ein bestehendes Haus auf der Grenze, wo die Bauordnung es ohne Zustimmung zulässt: dort gilt kein Abstand (§ 270 Abs. 1 PBG).
      const wand = (f: Fassade) => fremd.find(({ r }) => r.some((q, i) => { const s = r[(i + 1) % r.length], u = (p: Punkt) => (p[0] - f.a[0]) * f.t[0] + (p[1] - f.a[1]) * f.t[1], w = (p: Punkt) => (p[0] - f.a[0]) * f.n[0] + (p[1] - f.a[1]) * f.n[1], L = hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]); return Math.abs(w(q)) < 0.35 && Math.abs(w(s)) < 0.35 && Math.min(L, Math.max(u(q), u(s))) - Math.max(0, Math.min(u(q), u(s))) >= 3; }));
      const anbau = recht.grenzbau ? jeFassade.map(x => ({ x, haus: wand(x.f) })).find(y => y.haus) : undefined;
      let zeile = 0;
      // Die ganze Zeile, zu der das Haus auf der Grenze gehört: was sich berührt, ist ein Gebäude.
      const reihe = new Set(anbau ? [anbau.haus!.r] : []);
      for (let neu = reihe.size > 0; neu;) { neu = false; for (const x of fremd) if (!reihe.has(x.r) && !/nebengeb/i.test(x.b.text) && [...reihe].some(r => naechste(r, x.r).d < 0.1)) { reihe.add(x.r); neu = true; } }
      // Die Grenze, auf der die Brandmauer steht, läuft neben den übrigen Fassaden weiter: vor ihnen liegt sie nicht. Ein Absatz quer dazu liegt davor und zählt.
      const amAnbau = anbau ? nachbarn.reduce((a, b) => { const m = (s: { a: Punkt; b: Punkt }) => { const f = fuss([(anbau.x.f.a[0] + anbau.x.f.b[0]) / 2, (anbau.x.f.a[1] + anbau.x.f.b[1]) / 2], s.a, s.b); return hypot(f[0] - (anbau.x.f.a[0] + anbau.x.f.b[0]) / 2, f[1] - (anbau.x.f.a[1] + anbau.x.f.b[1]) / 2); }; return m(b) < m(a) ? b : a; }).nachbar : undefined;
      if (anbau) {
        const f = anbau.x.f, weit = (r: Punkt[]) => Math.max(...r.map(q => (q[0] - f.a[0]) * f.n[0] + (q[1] - f.a[1]) * f.n[1])), eigen = Math.max(...g.ringe.flat().map(q => -((q[0] - f.a[0]) * f.n[0] + (q[1] - f.a[1]) * f.n[1])));
        zeile = Math.max(...[...reihe].map(weit));
        // § 287 lit. b PBG: ohne Zustimmung nur bis zu dieser Tiefe hinter der Bauflucht.
        const tief = Math.max(hinter(f.a), hinter(f.b));
        if (Number.isFinite(tief) && tief > recht.grenzbau!.tiefe + 0.3) zumNachbarn.push({ rand: recht.grenzbau!.tiefe - tief, ist: tief, soll: recht.grenzbau!.tiefe, satz: `${namenText(g.namen)}: Grenzbau bis ${de(tief, 2)} m hinter der Bauflucht, ohne Zustimmung zulässig ${de(recht.grenzbau!.tiefe)} m` });
        if (recht.grenzbau!.gesamtlaenge && recht.gebaeudelaenge && eigen + zeile > recht.gebaeudelaenge.wert + 0.1) zumNachbarn.push({ rand: recht.gebaeudelaenge.wert - eigen - zeile, ist: eigen + zeile, soll: recht.gebaeudelaenge.wert, satz: `${namenText(g.namen)} mit dem Haus nebenan ${de(eigen + zeile, 1)} m lang, zulässig ${de(recht.gebaeudelaenge.wert)} m` });
        if (recht.grenzbau!.laengenZaehlen) for (const x of jeFassade) if (Math.abs(x.f.n[0] * f.n[0] + x.f.n[1] * f.n[1]) < 0.1) x.laenge += zeile;
      }
      // Über 12 m Gebäudehöhe wächst der kantonale Mindestabstand um die Mehrhöhe, höchstens auf 16.5 m; nicht an seitlichen Grenzen in den ersten 20 m
      // hinter der Bauflucht (§ 270 Abs. 2 PBG). Seitlich ist eine Grenze, die von der Strasse wegläuft.
      const kanton = (q: Punkt, s?: { a: Punkt; b: Punkt }) => { if (hoehe <= 12) return KANTON; const l = s ? hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) : 0, seitlich = !!s && Math.abs(hinter(s.b) - hinter(s.a)) > 0.7 * l; return seitlich && hinter(q) <= 20 ? KANTON : Math.min(16.5, KANTON + hoehe - 12); };
      // Das Stück der Nachbargrenze zwischen beiden Häusern: es sagt, ob der Abstand dort seitlich in den ersten 20 m liegt oder um die Mehrhöhe wächst
      // (elfte Abnahme, Kloten W5: 16.2 m hoch, 10.61 statt 11.22 m zum Haus dahinter; die Mehrhöhe zählte nur an der Grenze).
      const dazwischen = (p: Punkt, q: Punkt) => { const m: Punkt = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], weit = (s: { a: Punkt; b: Punkt }) => Math.min(...[0.1, 0.3, 0.5, 0.7, 0.9].map(t => { const x: Punkt = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], f = fuss(x, s.a, s.b); return hypot(f[0] - x[0], f[1] - x[1]); })); return nachbarn.length ? nachbarn.map(s => ({ s, d: weit(s), e: hypot(fuss(m, s.a, s.b)[0] - m[0], fuss(m, s.a, s.b)[1] - m[1]) })).reduce((a, b) => (b.d < a.d - 0.01 || (b.d < a.d + 0.01 && b.e < a.e) ? b : a)).s : undefined; };
      const abstandFuer = (x: (typeof jeFassade)[number], gross: boolean, q: Punkt, s?: { a: Punkt; b: Punkt }) => {
        const k = zuschlag(recht, x.laenge, hoehe), streifen = recht.anStrasse && hinter(q) <= recht.anStrasse.tiefe + 0.3 ? recht.anStrasse.abstand : Infinity, grund = Math.min(gross && recht.grundabstandGross ? recht.grundabstandGross.wert : recht.grundabstand.wert, streifen);
        return Math.max(s ? kanton(q, s) : KANTON, Math.min(grund + k.plus, Math.max(k.hoechstens, grund)));
      };
      if (quer) {
        const luft = (n: Punkt) => Math.min(Infinity, ...jeFassade.filter(x => x.f.n[0] * n[0] + x.f.n[1] * n[1] > 0.99).flatMap(x => nachbarn.map(q => davor(x.f.a, x.f.b, x.f.n, q.a, q.b) - abstandFuer(x, true, [(q.a[0] + q.b[0]) / 2, (q.a[1] + q.b[1]) / 2]))));
        if (luft(haupt!) < -RECHT_GENAU.abstand && luft(quer.f.n) > luft(haupt!)) haupt = quer.f.n;
      }
      const mitte = (a: Punkt, b: Punkt): Punkt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], hauptHier = haupt, mehr = (q: Punkt) => (hinter(q) > 20 ? kanton(q) : KANTON);
      eigen.push({ namen: namenText(g.namen), ringe: g.ringe, klein: q => Math.max(mehr(q), recht.grundabstand.wert), fassaden: jeFassade.map(x => ({ f: x.f, soll: q => Math.max(mehr(q), abstandFuer(x, !!hauptHier && x.f.n[0] * hauptHier[0] + x.f.n[1] * hauptHier[1] > 0.99, q)) })) });
      const grossOk: boolean[] = [];
      for (const x of jeFassade) {
        if (x === anbau?.x) continue;
        const gross = !!haupt && x.f.n[0] * haupt[0] + x.f.n[1] * haupt[1] > 0.99;
        let schlecht = { rand: Infinity, ist: 0, soll: 0 }, grossHier = true;
        for (const s of nachbarn) {
          if (anbau && s.nachbar === amAnbau && Math.abs((s.b[0] - s.a[0]) * anbau.x.f.t[0] + (s.b[1] - s.a[1]) * anbau.x.f.t[1]) > 0.9 * hypot(s.b[0] - s.a[0], s.b[1] - s.a[1])) continue;
          const ist = davor(x.f.a, x.f.b, x.f.n, s.a, s.b);
          if (!Number.isFinite(ist)) continue;
          const soll = abstandFuer(x, gross, mitte(s.a, s.b), s), g1 = abstandFuer(x, true, mitte(s.a, s.b), s);
          if (ist - soll < schlecht.rand) schlecht = { rand: ist - soll, ist, soll };
          if (ist < g1 - RECHT_GENAU.abstand) grossHier = false;
        }
        grossOk.push(grossHier);
        if (Number.isFinite(schlecht.rand)) zumNachbarn.push({ ...schlecht, satz: `${namenText(g.namen)}, Fassade ${de(x.az)}° von ${de(x.laenge, 1)} m: ${de(schlecht.ist, 2)} m zur Nachbargrenze, verlangt ${de(schlecht.soll, 2)} m${gross ? ' (grosser Grundabstand, Hauptwohnseite)' : ''}` });
      }
      // Über die Ecken gilt der kleine Grundabstand (§ 22 Abs. 2, § 23 Abs. 2 ABV): die Messung rechtwinklig vor den Fassaden sieht dort nichts.
      for (const s of nachbarn) {
        if (anbau && s.nachbar === amAnbau) continue;
        const e = g.ringe.map(r => naechste(r, [s.a, s.b])).reduce((a, c) => (c.d < a.d ? c : a)), soll = Math.max(kanton(mitte(s.a, s.b), s), Math.min(recht.grundabstand.wert, recht.anStrasse && hinter(e.q) <= recht.anStrasse.tiefe + 0.3 ? recht.anStrasse.abstand : Infinity));
        if (e.d < soll - RECHT_GENAU.abstand) zumNachbarn.push({ rand: e.d - soll, ist: e.d, soll, satz: `${namenText(g.namen)}: ${de(e.d, 2)} m über Eck zur Nachbargrenze, verlangt ${de(soll, 2)} m` });
      }
      // Lässt die Bauordnung die Wahl, muss der grosse Grundabstand wenigstens vor einer Fassade liegen (Horgen Ziff. 5.2.1).
      if (recht.grundabstandGross && !regel && !grossOk.some(Boolean)) zumNachbarn.push({ rand: -1, ist: 0, soll: recht.grundabstandGross.wert, satz: `${namenText(g.namen)}: vor keiner Fassade liegt der grosse Grundabstand von ${de(recht.grundabstandGross.wert, 1)} m` });
      for (const { b, r } of fremd) {
        if (reihe.has(r)) continue;
        const n = g.ringe.map(q => naechste(q, r)).reduce((a, c) => (c.d < a.d ? c : a));
        if (n.d > 25) continue;
        // Liegt eine Strasse dazwischen, wird über den Raum zwischen den Baulinien kein Gebäudeabstand gemessen (§ 272 PBG).
        const quert = (s: { a: Punkt; b: Punkt }) => { const [p1, p2] = [n.p, n.q], d1 = (q: Punkt) => (p2[0] - p1[0]) * (q[1] - p1[1]) - (p2[1] - p1[1]) * (q[0] - p1[0]), d2 = (q: Punkt) => (s.b[0] - s.a[0]) * (q[1] - s.a[1]) - (s.b[1] - s.a[1]) * (q[0] - s.a[0]); return d1(s.a) * d1(s.b) <= 0 && d2(p1) * d2(p2) <= 0; };
        if (strassen.some(quert)) continue;
        const neben = /nebengeb/i.test(b.text) && (lage.register?.find(x => x.egid === b.egid)?.geschosse ?? 1) <= 1;
        const zw = dazwischen(n.p, n.q), kl = Math.max(kanton(zw ? mitte(zw.a, zw.b) : n.q, zw), Math.min(recht.grundabstand.wert, recht.anStrasse && hinter(n.q) <= recht.anStrasse.tiefe + 0.3 ? recht.anStrasse.abstand : Infinity));
        let ist = n.d, soll = neben ? KANTON : kl + KANTON;
        if (!neben) for (const x of jeFassade) {
          const d = Math.min(...r.map((q, i) => davor(x.f.a, x.f.b, x.f.n, q, r[(i + 1) % r.length])));
          if (!Number.isFinite(d)) continue;
          const s = Math.max(abstandFuer(x, !!haupt && x.f.n[0] * haupt[0] + x.f.n[1] * haupt[1] > 0.99, n.q), kanton(zw ? mitte(zw.a, zw.b) : n.q, zw)) + KANTON;
          if (d - s < ist - soll) { ist = d; soll = s; }
        }
        const nr = lage.nachbarn.find(x => x.umriss.some(q => drin(q[0], [r.reduce((s, c) => s + c[0], 0) / r.length, r.reduce((s, c) => s + c[1], 0) / r.length])))?.nummer ?? null;
        haeuserNebenan.push({ regel: 'Gebäudeabstand', ist, soll, einheit: 'm', art: 'mindestens', ok: ist >= soll - RECHT_GENAU.abstand, rand: ist - soll, nachbar: nr, strecke: [n.p, n.q],
          satz: `${de(ist, 2)} m zum ${neben ? 'Nebengebäude' : 'Haus'}${nr ? ` auf ${nr}` : ' nebenan'}, verlangt ${de(soll, 2)} m (${neben ? '§ 273 PBG' : `eigener Grenzabstand${kl > KANTON && hoehe > 12 && kl >= recht.grundabstand.wert + 0.005 ? ` mit der Mehrhöhe über 12 m` : ''} und kantonaler Mindestabstand von 3.5 m`})`, quelle: neben ? '§ 273 PBG' : '§§ 271 und 274 PBG; Häuser aus der Bodenbedeckung der Amtlichen Vermessung' });
      }
    }
    const eng = zumNachbarn.sort((a, b) => a.rand - b.rand)[0];
    if (eng) aus.push({ regel: 'Grenzabstand', ist: eng.ist, soll: eng.soll, einheit: 'm', art: 'mindestens', ok: eng.rand >= -RECHT_GENAU.abstand, satz: eng.satz, quelle: `${recht.grundabstand.herkunft.quelle}; §§ 21 bis 24 ABV` });
    for (const [i, A] of eigen.entries()) for (const B of eigen.slice(i + 1)) {
      const n = A.ringe.flatMap(r => B.ringe.map(q => naechste(r, q))).reduce((a, c) => (c.d < a.d ? c : a));
      if (n.d > 30) continue;
      let ist = n.d, soll = A.klein(n.p) + B.klein(n.q);
      // Rechtwinklig vor zwei Fassaden, die sich gegenüberstehen: ihre beiden Abstände, mit Zuschlag und grossem Grundabstand.
      for (const x of A.fassaden) for (const y of B.fassaden) if (x.f.n[0] * y.f.n[0] + x.f.n[1] * y.f.n[1] < -0.7) {
        const d = davor(x.f.a, x.f.b, x.f.n, y.f.a, y.f.b), z = x.soll(n.p) + y.soll(n.q);
        if (Number.isFinite(d) && d > 0 && d - z < ist - soll) { ist = d; soll = z; }
      }
      haeuserNebenan.push({ regel: 'Gebäudeabstand', ist, soll, einheit: 'm', art: 'mindestens', ok: ist >= soll - RECHT_GENAU.abstand, rand: ist - soll, strecke: [n.p, n.q], satz: `${de(ist, 2)} m zwischen ${A.namen} und ${B.namen}, verlangt ${de(soll, 2)} m (Summe der beiden Grenzabstände)`, quelle: `§ 271 PBG; ${recht.grundabstand.herkunft.quelle}` });
    }
    const nah = haeuserNebenan.sort((a, b) => a.rand - b.rand)[0];
    if (nah) { const { rand: _, ...rest } = nah; aus.push(rest); }
  }
  aus.push(...weitereRegeln(p, v, recht, lage));
  return aus;
}

/** Was die Variante oben nennt, ist das gemessene Haus: «765 von 866 m²» im Titel und 743 am Grundriss waren zwei Zahlen für dasselbe Haus. */
export function zifferAmHaus(v: Variante, ms: RechtMass[]): void {
  const m = ms.find(x => x.regel === 'Ausnützung' || x.regel === 'Baumasse');
  if (!m) return;
  const alt = v.ziffer.erreicht;
  v.ziffer = { ...v.ziffer, erreicht: m.ist, zulaessig: m.soll, ...(m.jeGeschoss ? { jeGeschoss: m.jeGeschoss } : {}) };
  if (m.regel === 'Baumasse') v.volumen = m.ist;
  if (v.bewertung) v.bewertung = mitZiffer(v.bewertung, v);
  if (v.begrenzt !== 'wohnanteil') v.begrenzt = m.ist >= m.soll * 0.985 ? 'ziffer' : 'baufeld';
  const de0 = (n: number) => Math.round(n).toLocaleString('de-CH');
  v.satz = v.satz.replace(/\(([\d’']+) von ([\d’']+) (m²|m³), /, `(${de0(m.ist)} von ${de0(m.soll)} $3, `).replace(/(\d+) % der (Ausnützung|Baumasse) sind genutzt/, `${Math.round((m.ist / Math.max(1, m.soll)) * 100)} % der $2 sind genutzt`);
  if (m.ist < alt * 0.98 || !m.ok) v.satz = v.satz.replace(/die (Ausnützung|Baumasse) ist ausgeschöpft/, `${Math.round((m.ist / Math.max(1, m.soll)) * 100)} % der $1 sind genutzt`);
}

/**
 * Warum nicht mehr hineingeht, wenn das grössere zulässige Haus im Plan nicht aufging: der gemessene Grund, nicht «zwischen den Abständen» (elfte Abnahme: am
 * Rainweg 3 in Horgen standen 96 m² Haus auf 356 m² Baufeld, und begrenzt hat der Weg zur Haustür). `woran`: Regel und Mass aus der Suche (plan.ts).
 */
export function wahrerGrund(woran: string): string {
  const mass = woran.match(/(\d+[.,]\d+ m (?:abgegraben|aufgeschüttet))/)?.[1];
  return /^Zugang zum Haus/.test(woran) ? 'grösser fände die Studie auf dem Gelände keinen Weg zur Haustür'
    : /^Stufenloser Zugang/.test(woran) ? 'grösser ginge es zur Haustür nur über lange Aussentreppen'
    : /^Erdarbeit am Zugang/.test(woran) ? `grösser bräuchte der Zugang zu viel Erdarbeit${mass ? ` (${mass})` : ''}`
    : /^Jedes Geschoss ist geplant|nicht geplant/.test(woran) ? 'grösser fände die Studie keinen vollständigen Grundriss'
    : /Keller ohne Wohnräume/.test(woran) ? 'grösser stünde der Keller talseitig zu weit aus dem Boden'
    : /Böschung|Stützmauer/.test(woran) ? 'grösser gingen Böschungen und Stützmauern um das Haus nicht auf'
    : /Wege zu/.test(woran) ? 'grösser kämen sich die Wege zu den Häusern in die Quere'
    : 'grösser ging ein Haus im Plan nicht auf';
}
/** Setzt den gemessenen Grund in den Satz der Variante, statt «mehr bringt die Studie … nicht unter»; nennt der Satz keinen, kommt er dazu (Horgen: «55 % der Baumasse sind genutzt», und warum nicht mehr, stand nur in den Annahmen). */
export const satzMitGrund = (satz: string, woran: string): string => {
  const neu = satz.replace(/mehr bringt die Studie mit [^,]*? nicht unter/, wahrerGrund(woran));
  return neu !== satz || /grösser /.test(satz) ? neu : satz.replace(/: (?=\d+ % der (?:Ausnützung|Baumasse) sind genutzt)/, () => `: ${wahrerGrund(woran)}, `);
};

/** Die Masse als harte Befunde des Projekts: verletzt, wird die Variante nie empfohlen. Die Höhe steht schon als eigener Befund da (projekt/index.ts). */
export const rechtBefunde = (ms: RechtMass[]): Befund[] => ms.filter(m => m.regel !== 'Höhe über Boden').map(m => ({
  regel: m.regel, hart: !m.annahme, ok: m.ok, ist: m.satz, soll: `${m.art === 'mindestens' ? 'mindestens' : 'höchstens'} ${de(m.soll, m.einheit === 'm' ? 2 : 0)} ${m.einheit}`, quelle: { art: m.annahme ? 'Annahme' as const : 'Gesetz' as const, text: m.quelle },
}));
