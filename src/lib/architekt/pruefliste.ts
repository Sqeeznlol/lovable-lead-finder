/**
 * Die Prüfliste oben in der Studie (19. Dezember, Julian nach cubarc.at): sechs
 * Punkte, je erfüllt, nicht erfüllt oder offen, mit Wert und Fundstelle.
 *
 * Sie rechnet nichts Neues: sie liest, was Studie und Bauprojekt schon wissen
 * (Baurecht, Variante, Befunde). Wo die Bauordnung nicht eingelesen ist, steht
 * ein Punkt der Bauordnung als «offen, Annahme» da, nie als erfüllt: der Wert
 * kommt dann aus dem kantonalen Mindestmass oder dem Zonenplan, und ob er für
 * diese Gemeinde gilt, hat niemand gelesen.
 */
import type { Baurecht, Festlegung, Herkunft, Variante } from './typen';
import type { Bauprojekt, Befund } from './projekt/typen';
import type { RechtMass, RechtRegel } from './rechtspruefung';
import { pfeileFuer } from './zuerich-q';
import { hoechstesHaus, hoeheText, hoeheWoher, messweise } from './projekt/hoehe';
import { offeneRegeln } from './regeln';
import { DENKMAL_UMKREIS, ISOS_RAHMEN, type Kernzone, type SchutzDaten } from './schutz';

export type PruefStand = 'erfuellt' | 'verletzt' | 'offen';
export interface PruefPunkt {
  titel: 'Zone' | 'Ortsbild und Schutz' | 'Grenzabstand' | 'Gebäudeabstand' | 'Höhe' | 'Dach- oder Untergeschoss' | 'Erdgeschossboden' | 'Abgrabung' | 'Untergeschoss' | 'Ziffer' | 'Überbauungsziffer' | 'Wohnanteil' | 'Parkplätze' | 'Zugang' | 'Lift' | 'Firsthöhe' | 'Dachneigung' | 'Dachaufbauten' | 'Treppenhaus im Attika' | 'Geschosse' | 'Gebäudelänge' | 'Strassenabstand' | 'Unterirdische Bauten' | 'Frei- und Grünfläche' | 'Spiel- und Erholungsfläche' | 'Wohnen im Untergeschoss' | 'Weitere Masse' | 'Übrige Regeln';
  stand: PruefStand;
  /** Offen, weil nur eine Annahme dahinter steht (grau); sonst offen, weil etwas fehlt. */
  annahme: boolean;
  wert: string;
  quelle: string;
}

const de = (n: number, s = 0) => n.toLocaleString('de-CH', { minimumFractionDigits: s, maximumFractionDigits: s });
/** Was neben jeder Zahl steht, die nur die Volumenstudie kennt. */
export const NICHT_GEMESSEN = 'gerechnet in der Volumenstudie, am gezeichneten Haus nicht nachgemessen';
const q = (h: Herkunft) => (h.art === 'annahme' && /^Annahme\b/.test(h.quelle) ? h.quelle : h.quelle);

/** Masse, die zusammen in einer Zeile stehen, solange sie eingehalten sind. */
const WEITERE = ['Firsthöhe', 'Dachneigung', 'Dachaufbauten', 'Treppenhaus im Attika', 'Geschosse', 'Gebäudelänge', 'Strassenabstand', 'Unterirdische Bauten', 'Frei- und Grünfläche', 'Spiel- und Erholungsfläche', 'Wohnen im Untergeschoss'] as const satisfies readonly PruefPunkt['titel'][];

export function pruefliste(a: { recht: Baurecht & { kanton?: string }; variante: Variante | null; /** Das gezeichnete Projekt der Variante: seine Häuser, Dächer und Befunde. */ projekt: Pick<Bauprojekt, 'haeuser' | 'befunde' | 'recht' | 'vorbehalt'> | null; kernzone?: Kernzone | null; schutz?: SchutzDaten | null; festlegungen?: Festlegung[]; /** Die Studie rechnet noch: was fehlt, folgt. */ rechnet?: boolean }): PruefPunkt[] {
  const { recht: r, variante: v, kernzone: k } = a, befunde = a.projekt?.befunde ?? null, ohneProjekt = a.rechnet ? 'der Grundriss rechnet noch' : 'kein Projekt gezeichnet';
  // Ein im Kernzonenplan bezeichnetes Gebäude: Höhe und Ziffer gelten nur für Neubauten, der Neubau ist hier nicht
  // zugelassen (Bergstrasse 12, Stäfa: vorher «erfüllt» an einem Neubau, den die Bauordnung ausschliesst).
  const nurBestand = !!k?.bezeichnet;
  const nurNeubau = (p: PruefPunkt): PruefPunkt => (!nurBestand ? p
    // Kein Projekt des Neubaus, aber vielleicht ein gezeichneter Vorschlag (AnbauProjekt.tsx): «kein Projekt gezeichnet» wäre falsch.
    : p.titel === 'Parkplätze' || p.titel === 'Zugang' || p.titel === 'Lift' ? { ...p, stand: 'offen', annahme: false, wert: 'nicht geprüft, weil kein Neubau zugelassen ist: für Umbau oder Anbau mit dem Bauamt klären' }
    // Ohne die Zahl des Neubaus (24. Dezember: sie stand als Mass da, das hier nicht gilt).
    : { ...p, stand: 'offen', annahme: false, wert: 'gilt nicht für den Bestand: das bezeichnete Gebäude behält sein Profil; für einen Anbau die Grundmasse der Zone' });
  // Ohne eingelesene Bauordnung kein Haken an ihren Massen (CLAUDE.md, Auitekt: «nicht eingelesen»).
  const gelesen = !!r.erlass && r.abstaendeGelesen;
  const ohneBzo = (titel: PruefPunkt['titel'], wert: string, quelle: string): PruefPunkt =>
    ({ titel, stand: 'offen', annahme: true, wert, quelle: `Annahme · Bauordnung nicht eingelesen; ${quelle}` });
  const out: PruefPunkt[] = [];
  // Am gezeichneten Haus nachgemessen (rechtspruefung.ts): diese Zahl gilt vor der Rechnung der Studie.
  const mass = (regel: RechtRegel): RechtMass | null => a.projekt?.recht?.find(x => x.regel === regel) ?? null;
  const gemessen = (titel: PruefPunkt['titel'], m: RechtMass): PruefPunkt => ({ titel, stand: m.ok ? 'erfuellt' : 'verletzt', annahme: false, wert: m.satz, quelle: m.quelle });
  // Wo sie nicht misst (Schwyz, Quartiererhaltungszonen), steht es bei der Fundstelle: die Zahl kommt dann nur aus der Volumenstudie.
  const ungemessen = v && !a.projekt?.recht?.length ? `; ${NICHT_GEMESSEN}` : '';

  const zone = `${r.zone || r.kuerzel}${r.kuerzel && r.zone ? ` (${r.kuerzel})` : ''}`;
  const inAenderung = [...new Set((a.festlegungen ?? []).filter(f => /^laufendeAenderung/.test(f.rechtsstatus ?? '') && (f.anteil ?? 1) >= 0.005).map(f => f.text))];
  const art4 = k?.regeln?.regeln.find(x => x.art === 'bezeichnet');
  if (k?.bezeichnet) out.push({ titel: 'Zone', stand: v ? 'verletzt' : 'offen', annahme: false,
    wert: `${zone}; das Haus ist im Kernzonenplan bezeichnet: nur Umbau oder Ersatzbau im bisherigen Profil${v ? ', der Neubau der Studie ist so nicht zugelassen' : ''}`,
    quelle: `ÖREB-Kataster: ${k.bezeichnet.text}${art4 ? `; Bauordnung ${art4.fundstelle}` : ''}` });
  else if (k?.kernzone) out.push({ titel: 'Zone', stand: 'offen', annahme: false,
    wert: `${zone}; Kernzone: Typologie, Dach und Einordnung wie in der Umgebung, Bewilligung offen`,
    quelle: `Zonenplan des Kantons${k.kernzonenplan ? `; ÖREB-Kataster: ${k.kernzonenplan.text}` : ''}` });
  // Läuft eine Änderung, ist die geltende Zone nur die halbe Antwort: der Kanton führt sie im ÖREB als «Änderung mit
  // Vorwirkung» (Q22: Quartiererhaltungszonenplan, öffentliche Auflage; vorher stand hier trotzdem ein Haken).
  // Ist die neue Bauordnung eingelesen (Stäfa), sagt die Zeile, was am gezeichneten Haus danach gemessen ist (vorwirkung.ts), statt «nicht gerechnet».
  else if (r.vorwirkung && a.projekt && a.projekt.vorbehalt !== undefined) out.push({ titel: 'Zone', stand: 'offen', annahme: false,
    wert: `${zone}; ${a.projekt.vorbehalt ?? `das Haus hält auch die neue Bauordnung, die schon vorwirkt: Fassadenhöhe, Giebel, Abgrabung und Grünfläche sind am gezeichneten Haus nachgemessen. Was sie sonst ändert${inAenderung.length ? ` (${inAenderung.join(', ')})` : ''}: beim Bauamt klären`}`,
    quelle: `${r.vorwirkung.titel}; § 234 PBG` });
  else if (inAenderung.length) out.push({ titel: 'Zone', stand: 'offen', annahme: false,
    wert: `${zone}; laufende Änderung mit Vorwirkung: ${inAenderung.join(', ')}. Was neu gilt, ist nicht eingelesen und nicht gerechnet: beim Bauamt klären`,
    quelle: 'Zonenplan des Kantons; ÖREB-Kataster, Änderung mit Vorwirkung' });
  else out.push({ titel: 'Zone', stand: 'erfuellt', annahme: false, wert: zone, quelle: 'Zonenplan des Kantons' });
  out.push(ortsbild(k ?? null, a.schutz ?? null));

  if (v?.zugangOffen) out.push({ titel: 'Zugang', stand: 'offen', annahme: false,
    wert: `keine eigene Strassenfront${v.zugangOffen.strasse != null && v.zugangOffen.strasse > 0.5 ? `, die nächste Strasse liegt ${de(v.zugangOffen.strasse, 1)} m entfernt` : ''}; ob ein Wegrecht besteht, steht im Grundbuch und ist nicht abgeklärt`, quelle: '§§ 236 und 237 PBG; Amtliche Vermessung' });

  const ga = `${de(r.grundabstand.wert, 1)} m${r.grundabstandGross ? `, gross ${de(r.grundabstandGross.wert, 1)} m` : ''}`;
  if (gelesen && v?.nachbarhaeuser) out.push(grenzabstandQ(r, v));
  else if (!gelesen) out.push(ohneBzo('Grenzabstand', ga, q(r.grundabstand.herkunft)));
  else if (mass('Grenzabstand')) out.push(gemessen('Grenzabstand', mass('Grenzabstand')!));
  else out.push({ titel: 'Grenzabstand', stand: v ? 'erfuellt' : 'offen', annahme: false, wert: v ? `Häuser im Baufeld, ${ga}` : ga, quelle: `${q(r.grundabstand.herkunft)}${ungemessen}` });
  if (mass('Gebäudeabstand')) out.push(gemessen('Gebäudeabstand', mass('Gebäudeabstand')!));

  // Das gerechnete Mass bis Traufe oder Dachfläche ab dem gewachsenen Gelände (hoehe.ts), dieselbe Zahl wie im Schnitt A–A;
  // bis zum 25. Dezember stand hier Geschosse mal 3 m.
  const hoehe = v ? hoechstesHaus(v.koerper, a.projekt, v.ort?.gelaende, r) : null;
  const hoch = v && v.koerper.length ? Math.max(...v.koerper.map(k => k.hoehe + (k.unterBoden ?? 0))) : null;
  if (!r.hoehe) out.push({ titel: 'Höhe', stand: 'offen', annahme: !gelesen, wert: hoch != null ? `${de(hoch, 1)} m, kein Höchstmass gelesen` : 'kein Höchstmass gelesen', quelle: 'Bauordnung' });
  else {
    const wert = hoehe ? `${hoeheText(hoehe)}, ${hoeheWoher(hoehe)}${hoehe.haus === 'Hofgebäude' && v!.koerper.length > 1 ? ' (Hofgebäude)' : ''}` : `höchstens ${de(r.hoehe.wert, 1)} m ${r.hoehe.name}`;
    // Die Höhe aus den Baulinien oder des Hofgebäudes hat ihre eigene Fundstelle (huelle-q.ts).
    const eigen = hoehe && hoehe.hoechstens !== r.hoehe.wert ? v!.koerper.find(x => x.hoeheMax && x.hoeheMax.wert === hoehe.hoechstens)?.hoeheMax ?? null : null, woher = eigen?.herkunft ?? (r.hoeheNach && hoehe?.hoechstens === r.hoeheNach.unter.wert ? r.hoeheNach.unter.herkunft : r.hoehe.herkunft);
    if (!gelesen || woher.art === 'annahme') out.push(ohneBzo('Höhe', wert, q(woher)));
    else out.push({ titel: 'Höhe', stand: !hoehe ? 'offen' : hoehe.ok && !a.projekt?.recht?.some(m => m.regel === 'Höhe über Boden' && !m.ok) ? 'erfuellt' : 'verletzt', annahme: false, wert, quelle: `${q(woher)}; ${hoehe?.abStrasse ? 'Messweise PBG ZH § 280 Abs. 2 (Fassung bis 2017)' : messweise(r.hoehe.name, r)}` });
  }
  if (mass('Dach- oder Untergeschoss')) out.push(gemessen('Dach- oder Untergeschoss', mass('Dach- oder Untergeschoss')!));
  // Je Regel das Mass, das am wenigsten Luft lässt; bei der Abgrabung Tiefe und Umfang zusammen, ohne Mass im Erlass offen als Annahme.
  const boden = a.projekt?.recht?.filter(m => m.regel === 'Erdgeschossboden').sort((x, y) => x.soll - x.ist - y.soll + y.ist)[0], graben = a.projekt?.recht?.filter(m => m.regel === 'Abgrabung') ?? [];
  if (boden) out.push(gemessen('Erdgeschossboden', boden));
  if (graben.length) {
    const zeigen = graben.some(m => !m.ok) ? graben.filter(m => !m.ok) : graben, annahme = graben.every(m => m.annahme);
    out.push({ titel: 'Abgrabung', stand: graben.some(m => !m.ok) ? 'verletzt' : annahme ? 'offen' : 'erfuellt', annahme, wert: zeigen.map(m => m.satz).join('; '), quelle: graben[0].quelle });
  }
  for (const m of a.projekt?.recht ?? []) if (m.regel === 'Untergeschoss' && !m.ok) { out.push(gemessen('Untergeschoss', m)); break; }

  if (!r.ziffer || !v || v.ziffer.huelle) {
    out.push({ titel: 'Ziffer', stand: 'offen', annahme: !gelesen, wert: !r.ziffer ? 'die Zone hat keine Ziffer' : a.rechnet ? 'das Haus rechnet noch' : 'keine Variante gerechnet', quelle: r.ziffer ? q(r.ziffer.herkunft) : 'Zonenplan des Kantons' });
  } else {
    const e = v.ziffer.art === 'AZ' ? 'm²' : 'm³';
    // Womit gerechnet ist, gehört zur Zahl: 2'036 m² mit einem Bonus, den der Plan nicht verdiente, standen hier als «erfüllt».
    const am = mass(v.ziffer.art === 'AZ' ? 'Ausnützung' : 'Baumasse'), bonus = mass('Familienbonus');
    const wert = am && gelesen ? `${am.satz}${bonus ? `; ${bonus.satz}` : ''}` : `${de(v.ziffer.erreicht)} von ${de(v.ziffer.zulaessig)} ${e}${v.ziffer.bonus > 0 ? `, mit Zuschlag: ${v.ziffer.bonusText ?? `${de(v.ziffer.bonus * 100)} %`}` : r.familieRegel ? ', ohne Familienbonus' : ''}`;
    if (!gelesen) out.push(ohneBzo('Ziffer', wert, q(r.ziffer.herkunft)));
    else out.push({ titel: 'Ziffer', stand: (am ? am.ok : v.ziffer.erreicht <= v.ziffer.zulaessig + 0.5) && bonus?.ok !== false ? 'erfuellt' : 'verletzt', annahme: false, wert, quelle: am?.quelle ?? `${q(r.ziffer.herkunft)}${ungemessen}` });
  }
  if (mass('Überbauungsziffer')) out.push(gelesen ? gemessen('Überbauungsziffer', mass('Überbauungsziffer')!) : ohneBzo('Überbauungsziffer', mass('Überbauungsziffer')!.satz, mass('Überbauungsziffer')!.quelle));
  if (r.wohnanteil?.max != null && v && !v.ziffer.huelle) {
    const m = mass('Wohnanteil');
    out.push(m ? gemessen('Wohnanteil', m) : { titel: 'Wohnanteil', stand: 'offen', annahme: false, wert: `höchstens ${de(r.wohnanteil.max * 100)} % der möglichen Ausnützung`, quelle: r.wohnanteil.herkunft.quelle });
  }

  out.push(ausBefund('Parkplätze', befunde?.find(b => /^Parkplätze/.test(b.regel)) ?? null, v?.planKoerper ? 'in den Quartiererhaltungszonen nicht geplant' : ohneProjekt));
  if (!v?.zugangOffen) out.push(v?.planKoerper ? { titel: 'Zugang', stand: 'offen', annahme: false, wert: 'ob der Weg zur Haustür stufenlos ist, ist in den Quartiererhaltungszonen nicht gerechnet', quelle: 'Grundriss der Studie' } : zugang(befunde, ohneProjekt));
  out.push(ausBefund('Lift', befunde?.find(b => b.regel === 'Lift') ?? null, ohneProjekt));
  // Was die Bauordnung sonst noch mit Zahl sagt: verletzt je ein Punkt, eingehalten in einer Zeile, und was niemand prüft, steht als offen da (regeln.ts).
  const weitere = (a.projekt?.recht ?? []).filter(m => (WEITERE as readonly string[]).includes(m.regel)), gut = weitere.filter(m => m.ok && !m.annahme);
  for (const m of weitere.filter(m => !m.ok && !m.annahme)) out.push(gemessen(m.regel as (typeof WEITERE)[number], m));
  if (gelesen && gut.length) out.push({ titel: 'Weitere Masse', stand: 'erfuellt', annahme: false, wert: [...new Set(gut.map(m => m.regel))].join(', '), quelle: `${gut.length} Masse am gezeichneten Haus nachgemessen; Fundstellen in den Befunden` });
  const uebrige = gelesen && v ? [...weitere.filter(m => m.annahme).map(m => `${m.regel}: ${m.satz}`), ...offeneRegeln(r)] : [];
  if (uebrige.length) out.push({ titel: 'Übrige Regeln', stand: 'offen', annahme: false, wert: uebrige.join('; '), quelle: `${r.erlass?.titel ?? 'Bauordnung'}: gelesen, von der Studie nicht geprüft` });
  // Alles ausser Zone und Ortsbild misst den gezeichneten Neubau; beim bezeichneten Gebäude ist er nicht zugelassen,
  // also darf auch kein Grenzabstand oder Lift an ihm einen Haken bekommen (Gegenprüfung 24. Dezember, Stäfa).
  for (let i = 0; i < out.length; i++) if (out[i].titel !== 'Zone' && out[i].titel !== 'Ortsbild und Schutz') out[i] = nurNeubau(out[i]);
  return out;
}

/**
 * Grenz- und Gebäudeabstand in den Quartiererhaltungszonen, mit den gemessenen Abständen zu den Häusern nebenan. Kein Haken,
 * wo das Haus auf der Grenze steht und die Voraussetzung dafür offen ist, und keiner, wo hofseitig nach dem Entscheid zur
 * früheren Bauordnung gerechnet ist (24. Dezember 2026: an Q04 stand «erfüllt, 3.5 m» bei einer Wand auf der Grenze,
 * 1.7 m vor dem Nachbarhaus).
 */
function grenzabstandQ(r: Baurecht, v: Variante): PruefPunkt {
  const bw = r.bauweise!, hs = v.nachbarhaeuser!, auf = v.aufGrenze ?? [];
  const wo = (n: string | null) => n ?? 'der Nachbarparzelle';
  const teile: string[] = [], offen: string[] = [];
  const an = [...new Set(hs.filter(h => h.angebaut).map(h => wo(h.nachbar)))], daneben = hs.filter(h => h.daneben), frei = auf.filter(n => !an.includes(n));
  if (an.length) teile.push(`angebaut an das Haus auf ${an.join(' und ')}`);
  // «Kein Haus näher als 7 m» nur, wo das gemessen ist: an Q15 stand der Satz neben «1.38 m zum Haus auf N1504».
  const mitHaus = new Set(hs.filter(h => !h.angebaut && !h.strasse).map(h => wo(h.nachbar)));
  const leer = frei.filter(n => !mitHaus.has(n)), nah = frei.filter(n => mitHaus.has(n));
  if (leer.length) teile.push(`auf der Grenze zu ${leer.join(' und ')}, dort steht kein Haus näher als 7 m`);
  if (nah.length) teile.push(`auf der Grenze zu ${nah.join(' und ')}`);
  // Ein Abstand je Haus, das nächste zuerst; weiter als 8 m weg braucht keinen Satz.
  const messbar = hs.filter(h => !h.angebaut && (h.gemessen < 8 || h.gemessen < h.verlangt)).sort((a, b) => a.gemessen - b.gemessen);
  for (const h of messbar) teile.push(h.strasse ? `${de(h.gemessen, 2)} m zum ${h.neben ? 'Nebengebäude' : 'Haus'} auf ${wo(h.nachbar)} jenseits der Strasse (${h.strasse === 'baulinie' ? 'über den Raum zwischen den Baulinien wird kein Gebäudeabstand gemessen, § 272 PBG' : 'dort liegt keine Baulinie: ob ein Gebäudeabstand gilt, ist offen'})`
    : h.daneben ? `${de(h.gemessen, 2)} m zum Haus auf ${wo(h.nachbar)}: es steht auf derselben Grenze, beginnt aber erst neben oder hinter dem Neubau` : `${de(h.gemessen, 2)} m zum ${h.neben ? 'Nebengebäude' : 'Haus'} auf ${wo(h.nachbar)}, das ${de(h.zurGrenze, 2)} m von der Grenze steht (${h.ohneZustimmung && h.ohneZustimmung > h.verlangt ? `mit Zustimmung, ohne sie ${de(h.ohneZustimmung, 1)} m` : h.verlangt ? `verlangt ${de(h.verlangt, 1)} m` : 'hofseitig keiner verlangt'}${h.oben ? `; oben ${de(h.oben.gemessen, 2)} m, verlangt ${de(h.oben.verlangt, 2)} m` : ''})`);
  // Was das Haus wirklich einhält, nicht was die Regel sagt: «Maximal» rechnet im Hof ohne Abstand, und an Z014 stand «sonst
  // 3.5 m zur Grenze» bei 0.43 m zu Z003.
  const soll = r.grundabstand.wert, enger = (v.zurGrenze ?? []).filter(g => g.gemessen < soll - 0.03), rest = (v.zurGrenze ?? []).filter(g => g.gemessen >= soll - 0.03);
  for (const g of enger) teile.push(`${de(g.gemessen, 2)} m zur Grenze ${wo(g.nachbar)}${v.zustimmungen?.some(z => z.parzelle === g.nachbar) ? ' (mit Zustimmung)' : g.frei ? ' (dort ist kein Abstand verlangt)' : ''}`);
  if (!v.zurGrenze || rest.length) teile.push(`${enger.length || auf.length ? 'zu den übrigen Grenzen' : 'zu den Grenzen'} mindestens ${de(soll, 1)} m`);
  if (v.zustimmungen?.length) { offen.push('Zustimmung'); teile.push(`nur mit Zustimmung der Eigentümerschaft von ${v.zustimmungen.map(z => z.parzelle ?? 'nebenan').join(' und ')}`); }
  if (bw.typ === 'QIII') {
    const p = pfeileFuer(v.parzellen);
    teile.push(`Vorbehalt Art. 24o Abs. 4: in den Bereichen der Ergänzungspläne darf nur zusammengebaut werden, wenn beide Gebäude gleichzeitig entstehen${p.length ? `; der Ergänzungsplan ${p[0].plan} bezeichnet die Grenze zu ${p.map(x => x.nachbar).join(' und ')}` : '; der Plan ist für diese Parzelle nicht nachgesehen'}`);
    if (auf.length) offen.push('Ergänzungsplan');
  }
  if (bw.typ === 'QII' && auf.length && !v.zustimmungen?.length) { offen.push('Profil'); teile.push('ohne Zustimmung nur innerhalb des Profils des Nachbarhauses (Art. 7 Abs. 2 BZO), seine Höhe ist geschätzt: Geschosse im Register mal 3 m'); }
  if (daneben.some(h => h.gemessen < h.verlangt || h.gemessen < 7)) offen.push('Anschluss');
  if (hs.some(h => h.strasse === 'ohne' && !h.neben && h.gemessen < 7 - 0.03)) offen.push('Strasse');
  if (v.zugangOffen) { offen.push('Zugang'); teile.push('das Haus steht nur, wenn der Zugang gesichert ist'); }
  if (v.hofFrei) { offen.push('Hof'); teile.push('hofseitig ohne kantonalen Abstand gerechnet (VB.2003.00340, zur früheren Bauordnung): vom Bauamt zu bestätigen'); }
  const zuNah = hs.some(h => h.gemessen < h.verlangt - 0.03 || (h.oben != null && h.oben.gemessen < h.oben.verlangt - 0.03)) || (v.zurGrenze ?? []).some(g => !g.frei && g.gemessen < r.bauweise!.grenzabstand.wert - 0.03);
  return { titel: 'Grenzabstand', stand: zuNah ? 'verletzt' : offen.length ? 'offen' : 'erfuellt', annahme: false, wert: teile.join('; '),
    quelle: `${bw.grenzabstand.herkunft.quelle}; §§ 271, 274 und 287 lit. a PBG; Häuser aus der Bodenbedeckung der Amtlichen Vermessung` };
}

/** Von der Strasse zur Haustür: stufenlos oder über Stufen, das schlechteste Haus zählt. Ohne Gelände offen. */
function zugang(befunde: Befund[] | null, ohneProjekt: string): PruefPunkt {
  const alle = befunde?.filter(b => b.regel === 'Stufenloser Zugang') ?? [], b = alle.find(x => !x.ok) ?? alle.find(x => /Stufen,|offen/.test(x.ist)) ?? alle[0];
  if (!b) return { titel: 'Zugang', stand: 'offen', annahme: false, wert: befunde ? 'Gelände oder Strasse nicht geladen' : ohneProjekt, quelle: 'Bauprojekt' };
  const wert = `${b.wo && alle.length > 1 ? `${b.wo}: ` : ''}${b.ist}; ${b.soll}`, stufen = /Stufen,|offen/.test(b.ist);
  // Über Stufen, wo es das Recht nicht verbietet: kein Haken, der «stufenlos» meinte.
  return { titel: 'Zugang', stand: !b.ok ? 'verletzt' : stufen ? 'offen' : 'erfuellt', annahme: false, wert, quelle: `${b.quelle.text}; Wege höchstens 6 % (HFA-Richtlinie WHA), Gelände swissALTI3D` };
}

/** Ein Befund des Bauprojekts als Punkt; steht nur eine Annahme dahinter, bleibt er offen. */
function ausBefund(titel: PruefPunkt['titel'], b: Befund | null, fehlt: string): PruefPunkt {
  if (!b) return { titel, stand: 'offen', annahme: false, wert: fehlt, quelle: 'Bauprojekt' };
  const wert = `${b.ist}; verlangt ${b.soll}`;
  if (b.quelle.art === 'Annahme') return { titel, stand: 'offen', annahme: true, wert, quelle: b.quelle.text };
  return { titel, stand: b.ok ? 'erfuellt' : 'verletzt', annahme: false, wert, quelle: b.quelle.text };
}

/**
 * Ortsbild und Schutz: nie ein Haken. Bund und Kanton führen das ISOS nur als Punkt und die Denkmalschutzobjekte nur
 * als Liste; das kommunale Inventar ist nicht öffentlich. Was gefunden ist, steht da, abgeklärt ist es erst bei
 * Gemeinde und Denkmalpflege.
 */
function ortsbild(k: Kernzone | null, s: SchutzDaten | null): PruefPunkt {
  const teile: string[] = [], quellen: string[] = [];
  if (!s) return { titel: 'Ortsbild und Schutz', stand: 'offen', annahme: true, wert: 'ISOS und Denkmalschutz nicht abgefragt', quelle: 'Annahme · bei Gemeinde und Denkmalpflege nachfragen' };
  if (s.ortsbilder == null) teile.push('ISOS nicht erreichbar');
  else if (s.ortsbilder.length) teile.push(`ISOS ${s.ortsbilder.map(o => `«${o.titel}» (Nr. ${o.nummer}${o.abstand != null ? `, Mittelpunkt ${o.abstand.toLocaleString('de-CH')} m entfernt` : ''})`).join(', ')}; Gebiet und Erhaltungsziel nur im Aufnahmeplan`);
  else teile.push(`kein ISOS-Ortsbild im Umkreis von ${(ISOS_RAHMEN / 1000).toLocaleString('de-CH')} km`);
  if (s.ortsbilder != null) quellen.push('Bundesinventar ISOS (api3.geo.admin.ch)');
  if (s.denkmaeler == null) teile.push('Denkmalschutzobjekte nicht erreichbar');
  else {
    const auf = s.denkmaeler.filter(d => d.abstand === 0);
    const nah = s.denkmaeler.filter(d => d.abstand > 0);
    teile.push(auf.length ? `Denkmalschutzobjekt auf der Parzelle (${auf.map(d => d.strasse).join(', ')})` : 'das Haus steht nicht im Datensatz der Denkmalschutzobjekte');
    // «-» im Feld Schutz: inventarisiert, aber ohne Schutzvermerk (ein Haus in Stäfa).
    const geschuetzt = nah.filter(d => d.schutz && d.schutz !== '-').length;
    if (nah.length) teile.push(`${nah.length} Objekte des Datensatzes bis ${DENKMAL_UMKREIS} m, ${geschuetzt} davon mit Schutzvermerk, das nächste ${nah[0].strasse}, ${nah[0].abstand} m von der Grenze`);
    quellen.push('Denkmalschutzobjekte des Kantons (ogd-0368)');
  }
  if (k?.kernzone) teile.push('kommunales Inventar bei der Gemeinde erfragen');
  return { titel: 'Ortsbild und Schutz', stand: 'offen', annahme: false, wert: teile.join('; '), quelle: quellen.join('; ') || 'nicht erreichbar' };
}
