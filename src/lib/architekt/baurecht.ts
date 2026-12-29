/**
 * Stufe 1 des Smart-Architekten: was die Zone für die Hülle eines Neubaus
 * verlangt, je Mass mit Erlass, Artikel und Seite.
 *
 * Drei Quellen, in dieser Reihenfolge:
 *
 *   Bauordnung der Gemeinde   Abstände, Längen, Mehrlängenzuschlag: nur, wo
 *                             der Erlass gelesen ist (bzo.ts). Sonst heisst
 *                             es «nicht eingelesen».
 *   Zonenplan des Kantons     Ziffern, Geschosse, Höhen (amtlich)
 *   kantonales Recht          wo die Bauordnung schweigt, mit Paragraph:
 *                             3.5 m zum Nachbarn (§ 270 PBG), 6 m zu Strassen
 *                             und 3.5 m zu Wegen ohne Baulinie (§ 265 PBG)
 *
 * Welche Fassung des kantonalen Rechts gilt, hängt an der Gemeinde: bis sie
 * ihre Bauordnung an die harmonisierten Baubegriffe angepasst hat, gelten
 * 32 Paragraphen des PBG in der Fassung bis 28. Februar 2017 weiter
 * (Übergangsbestimmung zur Änderung vom 14. September 2015; Frist seit dem
 * 1. August 2026: 29. Februar 2028). Das ändert, wie hoch gemessen wird und
 * wie weit das Attikageschoss zurückspringt.
 *
 * Diese Datei rechnet nur; die Zone holt machbarkeit-daten.ts.
 */
import { bzoStudie, bzoZone, type Bzo } from '@/lib/bzo';
import type { ZonenRegeln } from '@/lib/machbarkeit';
import { wohnanteilLesen } from '@/lib/architekt/wohnanteil';
import type { Baurecht, Fassung, Festlegung, Herkunft, Mass, Mehrlaenge } from '@/lib/architekt/typen';
import { baurechtSz } from '@/lib/architekt/schwyz';
import { BZO_ZUERICH, KERNZONE_BEFUND, bauweiseZuerich, istKernzoneZuerich } from '@/lib/architekt/zuerich-q';

const PBG_ALT = 'PBG in der Fassung bis 28. Februar 2017';

/**
 * Die Fassung, wo die Bauordnung nicht gelesen ist: eine Fassadenhöhe nennt der Zonenplan nur nach der
 * Harmonisierung. Eine Gesamthöhe sagt nichts: die kennt auch das alte Recht (Bülach WG 4.0). Ohne Fassadenhöhe
 * ist «alt» eine Annahme, und sie steht als solche da.
 */
function fassungAusZone(z: ZonenRegeln): { wert: Fassung; herkunft: Herkunft } {
  const neu = /^Fassadenhöhe/.test(z.hoeheArt ?? '');
  return {
    wert: neu ? 'neu' : 'alt',
    herkunft: neu ? { art: 'berechnet', quelle: 'Der Zonenplan nennt eine Fassadenhöhe: die Bauordnung braucht die harmonisierten Baubegriffe' }
      : { art: 'annahme', quelle: 'Annahme: der Zonenplan nennt keine Fassadenhöhe, also die Baubegriffe vor der Harmonisierung; die Bauordnung ist nicht eingelesen' },
  };
}

export function baurecht(zone: ZonenRegeln, kanton: string | null | undefined, gemeinde?: string | null, /** Überlagernde Festlegungen der Parzelle (ÖREB): daraus der abweichende Wohnanteil. */ festlegungen?: Festlegung[]): Baurecht {
  // Schwyz rechnet mit Baugeschosszahl und Flächennutzungsziffer, nicht mit dem Zürcher Recht (schwyz.ts).
  if (kanton === 'SZ') return baurechtSz(zone, gemeinde);
  const ort = gemeinde ?? zone.gemeinde ?? '';
  const { bzo, ausgenommen } = bzoStudie(kanton, ort, zone), b: Bzo | null = bzo;
  const bz = bzoZone(b, zone.abkuerzung);
  const h = b?.huelle ?? null;
  const ha = h && zone.abkuerzung ? h.zonen[zone.abkuerzung.trim()] ?? null : null;

  const plan: Herkunft = zone.quelle === 'kanton' ? { art: 'amtlich', quelle: 'Zonenplan des Kantons' }
    : { art: 'annahme', quelle: zone.quelle === 'hand' ? 'von Hand eingegeben' : 'eigene Liste, nicht amtlich' };
  const erlass = (fund: string | undefined): Herkunft => ({ art: 'amtlich', quelle: `Bauordnung ${b!.gemeinde}, ${fund ?? b!.artikel.grundmasse}`, url: b!.url });
  // Ziffern, Geschosse und Höhen: aus der gelesenen Bauordnung, sonst aus dem Zonenplan.
  const grund = bz ? erlass(h?.fund.grundmasse ?? b!.artikel.grundmasse) : plan;
  const mass = (wert: number | null | undefined, herkunft: Herkunft): Mass | null => (wert != null && Number.isFinite(wert) && wert > 0 ? { wert, herkunft } : null);
  const zahl = (wert: number | null | undefined, herkunft: Herkunft): Mass | null => (wert != null && Number.isFinite(wert) ? { wert, herkunft } : null);

  const f = h ? { wert: h.fassung, herkunft: { art: 'amtlich' as const, quelle: `Stand der Harmonisierung laut Kanton: ${h.stand}` } } : fassungAusZone(zone);
  const neu = f.wert === 'neu';

  const offen: string[] = ausgenommen ? [`${ausgenommen}: Ziffer und Höhe kommen aus dem Zonenplan, die Abstände sind das kantonale Mindestmass.`] : [];
  // Der Zonenplan zeichnet Gebiete ein, in denen die Tafel der Zone nicht gilt (Stadt Zürich Art. 13 Abs. 2): gerechnet ist die Tafel.
  if (b?.nurStudie && (festlegungen ?? []).some(f => /^Erhöhte Ausn/i.test(f.text))) offen.push('Der Zonenplan bezeichnet hier ein Gebiet mit erhöhter Ausnützung (Art. 13 Abs. 2 und Art. 14 Abs. 2 der Bauordnung): kleinere Abstände, kein Mehrlängenzuschlag und entlang der bezeichneten Strassen mehr Ausnützung. Gerechnet sind die Grundmasse der Zone; mit dem Bauamt lässt sich mehr bauen.');
  // Auch was die Bauordnung sonst sagt (bzo.ts, für CALC gelesen), muss die Studie nennen: die Sicherheitszonen des
  // Flughafens in Kloten, die Sonderbauvorschriften am Cholplatz in Bülach.
  const hinweise: string[] = [...new Set([...(h?.hinweise ?? []), ...(b && bz ? b.hinweise : [])])];

  const az = bz ? bz.az : zone.az, bmz = bz ? bz.bmz ?? null : zone.bmz;
  const ziffer: Baurecht['ziffer'] = az ? {
    art: 'AZ', wert: az, herkunft: grund,
    ...(bz?.azOhneUntergeschoss ? { ohneUntergeschoss: { wert: bz.azOhneUntergeschoss, herkunft: erlass('Art. 34 (S. 12)') } } : {}),
  } : bmz ? { art: 'BMZ', wert: bmz, herkunft: grund } : null;
  // Zonen ohne Ziffer in der Stadt Zürich: die Hülle rechnet (Quartiererhaltungszonen), die Kernzone ist ein Befund.
  const bauweise = !ziffer ? bauweiseZuerich(zone.abkuerzung, ort) : null;
  if (bauweise) bauweise.wohnanteil = zone.wohnanteilMin ?? null;
  const kernzone = !ziffer && !bauweise && istKernzoneZuerich(zone.abkuerzung, ort);
  if (bauweise) offen.push(`Die ${zone.abkuerzung} hat keine Ausnützungs- oder Baumassenziffer: wie viel gebaut wird, folgt aus Geschossen, Höhe, Bautiefe von ${bauweise.bautiefe?.wert ?? '–'} m und ${bauweise.geschlossen.erlaubt ? 'geschlossener Bauweise' : 'Grenzabständen'}; die Ausnützung ist ein Ergebnis. Die Bauflucht ist an der Strassengrenze angenommen (die vorherrschende Flucht der Nachbarn ist nicht gemessen).`);
  else if (kernzone) offen.push(KERNZONE_BEFUND);
  else if (!ziffer) offen.push('Die Zone nennt weder Ausnützungs- noch Baumassenziffer: wie viel gebaut werden darf, bestimmen hier Gestaltungsvorschriften und der Einzelfall.');

  // ---- Abstände
  let grundabstand: Mass, gross: Mass | null = null, mehrlaenge: Mehrlaenge[] = [];
  if (bauweise) {
    grundabstand = bauweise.grenzabstand;
  } else if (h && ha) {
    grundabstand = { wert: ha.klein, herkunft: erlass(h.fund.abstand) };
    gross = ha.gross ? { wert: ha.gross, herkunft: erlass(h.fund.hauptseite ? `${h.fund.abstand}, ${h.fund.hauptseite}` : h.fund.abstand) } : null;
    mehrlaenge = (ha.mehrlaenge ?? h.mehrlaenge).map(r => ({ ab: r.ab, anteil: r.anteil, hoechstens: r.hoechstens ?? null, zuschlagHoechstens: r.zuschlagHoechstens ?? null,
      abHoehe: r.abHoehe ?? null, ...(r.hoeher ? { hoeher: true } : {}), herkunft: erlass(h.fund.mehrlaenge) }));
  } else {
    grundabstand = { wert: 3.5, herkunft: { art: 'annahme', quelle: 'Kantonales Mindestmass nach § 270 Abs. 1 PBG; die Bauordnung verlangt meist mehr' } };
    offen.push(b ? `Die Abstände der Zone ${zone.abkuerzung ?? ''} sind in der Bauordnung ${b.gemeinde} nicht eingelesen: gerechnet ist mit dem kantonalen Mindestabstand von 3.5 m, ohne Mehrlängenzuschlag. Das Baufeld ist damit eher zu gross.`
      : `Die Bauordnung${ort ? ` von ${ort}` : ''} ist nicht eingelesen: gerechnet ist mit dem kantonalen Mindestabstand von 3.5 m, ohne grossen Grundabstand, Mehrlängenzuschlag und Gebäudelänge. Das Baufeld ist damit eher zu gross.`);
  }
  const strasse: Mass = h?.strasse != null ? { wert: h.strasse, herkunft: erlass(h.fund.strasse) } : { wert: 6, herkunft: { art: 'amtlich', quelle: '§ 265 Abs. 1 PBG' } };
  const weg: Mass = h?.weg != null ? { wert: h.weg, herkunft: erlass(h.fund.strasse) } : { wert: 3.5, herkunft: { art: 'amtlich', quelle: '§ 265 Abs. 1 PBG' } };

  // ---- Höhen
  const gesamt = (bz ? bz.hoeheArt : zone.hoeheArt) === 'Gesamthöhe';
  const hoeheName = gesamt ? 'Gesamthöhe' as const : neu ? 'Fassadenhöhe' as const : 'Gebäudehöhe' as const;
  const hoeheWert = bz ? bz.gebaeudehoehe : zone.hoehe;
  // Schweigt eine gelesene Bauordnung nach altem Recht (Uster Art. 29), rechnet das Gesetz: «aufgrund der erlaubten Vollgeschosszahl mit einer
  // Bruttogeschosshöhe von 3,3 m, in Zentrums- und Industriezonen von 4 m, und zusätzlich mit 1,5 m für die Erhebung des Erdgeschosses» (§ 279
  // Abs. 1 PBG alt). Bis zum 26. Dezember 2026 hatte ein Haus dort keine Höhengrenze.
  const jeGeschoss = /zentrum|industrie/i.test(zone.bezeichnung ?? '') || /^[ZI]/.test(zone.abkuerzung ?? '') ? 4 : 3.3;
  const nachGesetz = !neu && !!bz && !gesamt && (hoeheWert == null || hoeheWert <= 0) && (bz.vollgeschosse ?? 0) > 0;
  // Hängt die Höhe am Dach- oder Untergeschoss (Stäfa), gilt die mit Dachgeschoss, auch wo keines da ist: dazu sagt die Bauordnung nichts.
  const nach = b?.hoeheNach?.zonen[zone.abkuerzung?.trim() ?? ''], fundNach = b?.hoeheNach?.fundstelle;
  const hoehe = nach ? { wert: nach.dach, herkunft: erlass(`${fundNach}: mit Dachgeschoss oder Attika`), name: hoeheName }
    : hoeheWert != null && hoeheWert > 0 ? { wert: hoeheWert, herkunft: grund, name: hoeheName }
    : nachGesetz ? { wert: Math.round((bz!.vollgeschosse! * jeGeschoss + 1.5) * 10) / 10, name: hoeheName, herkunft: { art: 'amtlich' as const, quelle: `§ 279 Abs. 1 PBG (Fassung bis 28. Februar 2017): ${bz!.vollgeschosse} Vollgeschosse zu ${jeGeschoss.toFixed(1)} m und 1.5 m; die Bauordnung ${b!.gemeinde} nennt keine Höhe` } } : null;
  if (!hoehe) offen.push(neu ? 'Die Fassadenhöhe der Zone ist nicht bekannt: nach neuem Recht legt sie allein die Bauordnung fest.' : 'Die Gebäudehöhe der Zone ist nicht bekannt.');
  const first = bz?.firsthoehe ?? zone.firsthoehe ?? null;
  // Schweigt die Bauordnung zum First, begrenzt ihn das Gesetz (elfte Abnahme: in Zürich und Winterthur mass ihn niemand, bis 8.98 m über der
  // Traufe): alte Fassung 7 m über der Schnittlinie zwischen Fassade und Dach, neue Fassung giebelseitig 7 m mehr als die Fassadenhöhe. Eine
  // Gesamthöhe misst schon bis zum First.
  const schraeg = bz ? b!.schraegdach : undefined;
  const dachhoehe: Baurecht['dachhoehe'] = first != null && first > 0 ? { wert: first, herkunft: bz?.firsthoehe ? grund : plan, name: 'Firsthöhe', ...(neu ? { ueberZulaessig: true as const } : {}) }
    : gesamt || bauweise ? null
    : schraeg?.hoehe ? { wert: schraeg.hoehe, name: 'Firsthöhe', herkunft: erlass(schraeg.fundstelle), ...(neu ? { ueberZulaessig: true as const } : {}) }
    : neu ? { wert: 7, name: 'Firsthöhe', ueberZulaessig: true, herkunft: { art: 'amtlich', quelle: '§ 280 Abs. 1 PBG: giebelseitig höchstens 7 m mehr als die Fassadenhöhe; die Bauordnung sagt nichts anderes' } }
    : { wert: 7, name: 'Firsthöhe', herkunft: { art: 'amtlich', quelle: `§ 281 Abs. 1 lit. b PBG (Fassung bis 28. Februar 2017)${bz ? '; die Bauordnung sagt nichts anderes' : '; ob die Bauordnung weniger zulässt, ist nicht gelesen'}` } };
  // Wo die Bauordnung keine Vollgeschosse festlegt (Bülach: «Aufteilung frei»), nennt sie auch keine Zahl der Dach-
  // und Untergeschosse: die 0 in bzo.ts heisst dort «keine Angabe», nicht «keines erlaubt».
  const frei_geschosse = !!bz && bz.vollgeschosse == null;

  const frei = bz?.freiflaeche ?? bz?.gruenflaeche ?? (ha ? h?.freiflaeche?.anteil : null) ?? null, freiFund = bz?.freiflaeche ?? bz?.gruenflaeche ? grund : h?.freiflaeche ? erlass(h.freiflaeche.fundstelle) : grund, sf = ha ? h?.spielflaeche : undefined;

  return {
    gemeinde: ort, kuerzel: zone.abkuerzung ?? '', zone: zone.bezeichnung ?? '',
    fassung: f.wert, fassungHerkunft: f.herkunft,
    erlass: b ? { titel: b.titel, stand: b.stand, url: b.url, gelesen: h?.gelesen ?? b.gelesen }
      : bauweise ? { titel: BZO_ZUERICH.titel, stand: BZO_ZUERICH.stand, url: BZO_ZUERICH.url, gelesen: BZO_ZUERICH.gelesen } : null,
    abstaendeGelesen: !!(h && ha) || !!bauweise,
    ziffer,
    ueberbauung: bz?.ueberbauung ? mass(bz.ueberbauung, grund) : mass(zone.uez, plan),
    freiflaeche: frei != null ? { wert: frei, herkunft: freiFund, name: bz?.gruenflaeche != null && bz?.freiflaeche == null ? 'Grünflächenziffer' : 'Freiflächenziffer' } : null,
    vollgeschosse: mass(bz ? bz.vollgeschosse : zone.vollgeschosse, grund),
    dachgeschosse: nach ? { wert: 1, herkunft: erlass(`${fundNach}: anstelle eines Untergeschosses`) } : zahl(bz ? (frei_geschosse ? null : bz.dachgeschosse) : zone.dachgeschosse, grund),
    // Die Zahl der Attikageschosse steht nur da, wo der Erlass sie nennt (Kloten Art. 19 lit. d); sonst folgt das Attika aus den Dachgeschossen.
    attika: zahl(bz && b!.artikel.attika ? bz.attika : null, bz && b!.artikel.attika ? erlass(b!.artikel.attika) : grund),
    untergeschosse: zahl(bz ? (frei_geschosse ? null : bz.untergeschosse) : zone.untergeschosse, grund),
    hoehe, dachhoehe,
    hoeheNach: nach ? { unter: { wert: nach.unter, herkunft: erlass(`${fundNach}: mit anrechenbarem Untergeschoss, ohne Dachgeschoss`) }, gesamt: { wert: nach.unterGesamt, herkunft: erlass(fundNach) } } : null,
    bodenHoechstens: bz?.bodenHoechstens ? { wert: bz.bodenHoechstens, herkunft: erlass(`${b!.artikel.grundmasse}, Abs. 3 lit. a`) } : null,
    // Neue Fassung die Hälfte, bis 2017 ein Drittel (§ 292 PBG); wo die Bauordnung nicht gelesen ist, bleibt es beim Drittel und ohne Einschnitt.
    dachaufbau: bz && b!.dachaufbau ? { wert: b!.dachaufbau.anteilZonen?.[zone.abkuerzung ?? ''] ?? b!.dachaufbau.anteil, einschnitt: b!.dachaufbau.einschnitt, herkunft: erlass(b!.dachaufbau.fundstelle) }
      : { wert: 1 / 3, einschnitt: false, herkunft: { art: 'annahme', quelle: `§ 292 ${PBG_ALT}, wo die Bauordnung nichts anderes sagt; Dacheinschnitte nicht gelesen` } },
    // Was im Rücksprung des Attikas steht (Treppenhaus, Lift, Technik): § 292 lit. b PBG, ein Drittel der Fassade, neue Fassung die Hälfte. Ausgenommen
    // sind nur Kamine, Solaranlagen und «kleinere technisch bedingte Aufbauten»; ein Treppenhaus ist keine.
    attikaaufbau: bz && b!.attikaaufbau ? { wert: b!.attikaaufbau.anteil, herkunft: erlass(b!.attikaaufbau.fundstelle) }
      : bz && !neu && b!.dachaufbau ? { wert: b!.dachaufbau.anteilZonen?.[zone.abkuerzung?.trim() ?? ''] ?? b!.dachaufbau.anteil, herkunft: erlass(b!.dachaufbau.fundstelle) }
      : neu ? { wert: 0.5, herkunft: { art: 'amtlich', quelle: '§ 292 lit. b PBG' } }
      : { wert: 1 / 3, herkunft: { art: 'amtlich', quelle: `§ 292 lit. b ${PBG_ALT}` } },
    dachneigung: schraeg?.neigung ? { wert: schraeg.neigungZonen?.[zone.abkuerzung?.trim() ?? ''] ?? schraeg.neigung, herkunft: erlass(schraeg.fundNeigung ?? schraeg.fundstelle) } : null,
    grundabstand, grundabstandGross: gross, mehrlaenge,
    anStrasse: h?.anStrasse && ha?.anStrasse ? { ...h.anStrasse, herkunft: erlass(h.fund.anStrasse) } : null,
    gebaeudelaenge: ha?.laenge ? { wert: ha.laenge, herkunft: erlass(h!.fund.laenge) } : null,
    gebaeudebreite: null,
    strasse, weg, ...(h?.plaetzeWieWege && h.strasse != null ? { plaetzeWieWege: true } : {}),
    unterirdisch: h?.unterirdisch ? { strasse: mass(h.unterirdisch.strasse, erlass(h.fund.unterirdisch)), weg: mass(h.unterirdisch.weg ?? h.unterirdisch.strasse, erlass(h.fund.unterirdisch)), grenze: mass(h.unterirdisch.grenze, erlass(h.fund.unterirdisch)) } : null,
    nichtbauzone: h?.nichtbauzone != null ? { wert: h.nichtbauzone, herkunft: erlass(h.fund.nichtbauzone) } : null,
    // Vor der Harmonisierung muss das Geschoss über dem Flachdach im Dachprofil unter 45° bleiben: es springt an den
    // Traufseiten um seine eigene Höhe zurück. Seither genügt die halbe Höhe (§ 275 Abs. 4 PBG).
    attikaRuecksprung: neu ? { wert: 0.5, herkunft: { art: 'amtlich', quelle: '§ 275 Abs. 4 PBG' } }
      : { wert: 1, herkunft: { art: 'amtlich', quelle: `§ 281 Abs. 1 und § 292 lit. b ${PBG_ALT}: Dachprofil unter 45°` } },
    bonus: bz && (bz.familie > 0 || bz.areal > 0) ? {
      familie: bz.familie, areal: bz.areal, arealAb: bz.arealMin ?? b!.arealMin ?? null,
      herkunft: erlass([b!.artikel.familie, b!.artikel.areal].filter(Boolean).join(' und ')),
    } : null,
    vorwirkung: ha && b?.vorwirkung?.zonen[zone.abkuerzung?.trim() ?? ''] ? vorwirkungAus(b.vorwirkung, zone.abkuerzung!.trim()) : null,
    hauptseite: gross ? h?.hauptseite ?? null : null,
    hauptseiteRegel: gross ? h?.hauptseiteRegel ?? null : null,
    familieRegel: bz && bz.familie > 0 && b!.familieRegel ? { ...b!.familieRegel, herkunft: erlass(b!.artikel.familie) } : null,
    wohnanteil: wohnanteilLesen(festlegungen ?? [], b),
    bmzSchraegdach: bz && !az && bmz && b!.bmzSchraegdach?.zonen.includes(zone.abkuerzung?.trim() ?? '') ? { plus: b!.bmzSchraegdach.plus, abNeigung: b!.bmzSchraegdach.abNeigung, begehbar: b!.bmzSchraegdach.begehbar, herkunft: erlass(b!.bmzSchraegdach.fundstelle) } : null,
    grenzbau: ha && h?.grenzbau && (!h.grenzbau.zonen || h.grenzbau.zonen.includes(zone.abkuerzung?.trim() ?? '')) ? { tiefe: h.grenzbau.tiefe, gesamtlaenge: h.grenzbau.gesamtlaenge, laengenZaehlen: h.grenzbau.laengenZaehlen, herkunft: erlass(h.grenzbau.fundstelle) } : null,
    hang: h?.hang ? { darf: { abgraben: h.hang.abgraben, umfang: h.hang.umfang, nutzungFrei: h.hang.nutzungFrei, lage: h.hang.lage ?? Object.entries(h.hang.lageZonen ?? {}).find(([z]) => (zone.abkuerzung?.trim() ?? '').startsWith(z))?.[1], anteil: h.hang.anteil, flach: h.hang.flach, zugaenge: h.hang.zugaenge, gartenausgang: h.hang.gartenausgang, sichtbarHoehe: h.hang.sichtbarHoehe, sichtbarAnteil: h.hang.sichtbarAnteil }, herkunft: erlass(h.hang.fundstelle), abgrabung: erlass(h.hang.fundAbgraben ?? h.hang.fundstelle) } : null,
    begruenung: ha && h?.begruenung ? { wert: h.begruenung.unbebaut, herkunft: erlass(h.begruenung.fundstelle) } : null,
    spielflaeche: sf ? { ab: sf.ab, grundflaeche: sf.grundflaecheZonen?.[zone.abkuerzung?.trim() ?? ''] ?? sf.grundflaeche, wohnflaeche: sf.wohnflaeche, zimmer: sf.zimmer, baumasse: sf.baumasse, herkunft: erlass(sf.fundstelle) } : null,
    erdgeschossHoch: ha && h?.erdgeschossHoch ? { ueber: h.erdgeschossHoch.ueber, hangAb: h.erdgeschossHoch.hangAb, herkunft: erlass(h.erdgeschossHoch.fundstelle) } : null,
    laengenZusammen: ha && h?.laengenZusammen?.zonen.includes(zone.abkuerzung?.trim() ?? '') ? { wert: h.laengenZusammen.unterZonen?.[zone.abkuerzung!.trim()] ?? h.laengenZusammen.unter, herkunft: erlass(h.laengenZusammen.fundstelle) } : null,
    hinweise: bauweise ? [...hinweise, ...bauweise.hinweise] : hinweise, offen,
    ...(bauweise ? { bauweise } : {}), ...(kernzone ? { kernzone: true } : {}),
  };
}

/** Was die neue, noch nicht geltende Bauordnung für diese Zone sagt. */
function vorwirkungAus(w: NonNullable<Bzo['vorwirkung']>, kuerzel: string): NonNullable<Baurecht['vorwirkung']> {
  const z = w.zonen[kuerzel], herkunft = (fund: string): Herkunft => ({ art: 'amtlich', quelle: `${w.titel}, wirkt vor (§ 234 PBG), ${fund}` });
  return { titel: w.titel, hoehe: { wert: z.fassadenhoehe, herkunft: herkunft(w.fundstelle) }, amHang: z.amHang ?? null, hang: w.hang, giebel: w.giebel, gruen: z.gruen ?? null, abgraben: { tiefe: w.abgraben.tiefe, tiefeAmHang: w.abgraben.tiefeAmHang, umfang: w.abgraben.umfang }, fundAbgraben: herkunft(w.abgraben.fundstelle) };
}

/** «höchstens 1.0 m tief, höchstens am halben Gebäudeumfang»: wie viel die Bauordnung am Haus abgraben lässt. */
export function abgrabungText(d: NonNullable<Baurecht['hang']>['darf']): string {
  const m = (n: number) => `${n.toFixed(2)} m`;
  if (!d.abgraben) return 'nur untergeordnet, ohne Mass';
  return `höchstens ${m(d.abgraben)} tief${d.flach ? ` (unter ${Math.round(d.flach.unter * 100)} % Hangneigung am Haus ${m(d.flach.tiefe)})` : ''}${d.umfang ? `, höchstens ${d.umfang === 0.5 ? 'am halben Gebäudeumfang' : `an ${Math.round(d.umfang * 100)} % des Umfangs`}` : ''}`;
}

/** Die Masse der Zone als Liste für die Anzeige: Titel, Wert, Herkunft. Was die Zone nicht kennt, steht nicht da. */
export function baurechtZeilen(r: Baurecht): { gruppe: string; titel: string; wert: string; herkunft: Herkunft }[] {
  const de = (n: number, s = 2) => n.toLocaleString('de-CH', { maximumFractionDigits: s });
  const m = (n: number) => `${de(n)} m`;
  const z: ReturnType<typeof baurechtZeilen> = [];
  const zeile = (gruppe: string, titel: string, wert: string, herkunft: Herkunft) => z.push({ gruppe, titel, wert, herkunft });
  if (r.ziffer?.grundflaeche) zeile('Dichte', 'Flächennutzungsziffer (Innengrundfläche)', de(r.ziffer.wert, 2), r.ziffer.herkunft);
  else if (r.ziffer) zeile('Dichte', r.ziffer.art === 'AZ' ? 'Ausnützungsziffer' : 'Baumassenziffer', r.ziffer.art === 'AZ' ? `${de(r.ziffer.wert * 100, 0)} %` : `${de(r.ziffer.wert)} m³/m²`, r.ziffer.herkunft);
  if (r.ziffer?.ohneUntergeschoss) zeile('Dichte', 'Ausnützungsziffer ohne anrechenbares Untergeschoss', `${de(r.ziffer.ohneUntergeschoss.wert * 100, 0)} %`, r.ziffer.ohneUntergeschoss.herkunft);
  if (!r.ziffer && r.bauweise) {
    zeile('Dichte', 'Ausnützungs- oder Baumassenziffer', 'keine: die Hülle bestimmt, die Ausnützung ist ein Ergebnis', r.bauweise.aufFlucht);
    if (r.bauweise.bautiefe) zeile('Dichte', 'Bautiefe ab der Bauflucht', `höchstens ${m(r.bauweise.bautiefe.wert)}`, r.bauweise.bautiefe.herkunft);
    zeile('Abstände', 'Bauweise', r.bauweise.geschlossen.erlaubt ? (r.bauweise.geschlossen.rueckwaertig ? 'geschlossen: seitlich und, wo der Nachbar angebaut ist, rückwärtig ohne Grenzabstand' : 'geschlossen: seitlich ohne Grenzabstand') : 'offen', r.bauweise.geschlossen.herkunft);
    zeile('Abstände', 'Zur Strasse', 'auf die vorherrschende Bauflucht', r.bauweise.aufFlucht);
  }
  if (r.ueberbauung) zeile('Dichte', 'Überbauungsziffer', `${de(r.ueberbauung.wert * 100, 0)} %`, r.ueberbauung.herkunft);
  if (r.bmzSchraegdach) zeile('Dichte', 'Zuschlag zur Baumassenziffer unter dem Schrägdach', `+${de(r.bmzSchraegdach.plus)} m³/m²${r.bmzSchraegdach.abNeigung ? ` ab ${de(r.bmzSchraegdach.abNeigung)}° Neigung` : ', wo darunter begehbare Räume liegen'}`, r.bmzSchraegdach.herkunft);
  if (r.wohnanteil?.max != null) zeile('Dichte', 'Wohnanteil', `höchstens ${de(r.wohnanteil.max * 100, 0)} % der höchstens möglichen Ausnützung`, r.wohnanteil.herkunft);
  if (r.wohnanteil?.min) zeile('Dichte', 'Wohnanteil', `mindestens ${de(r.wohnanteil.min * 100, 0)} %`, r.wohnanteil.herkunft);
  if (r.freiflaeche) zeile('Dichte', `${r.freiflaeche.name}, mindestens`, `${de(r.freiflaeche.wert * 100, 0)} %`, r.freiflaeche.herkunft);
  if (r.vollgeschosse) zeile('Geschosse und Höhe', 'Vollgeschosse', `höchstens ${de(r.vollgeschosse.wert)}`, r.vollgeschosse.herkunft);
  if (r.dachgeschosse) zeile('Geschosse und Höhe', 'Dachgeschosse', `höchstens ${de(r.dachgeschosse.wert)}`, r.dachgeschosse.herkunft);
  if (r.attika && r.attika.wert > 0) zeile('Geschosse und Höhe', 'Attikageschoss', `höchstens ${de(r.attika.wert)}`, r.attika.herkunft);
  if (r.untergeschosse) zeile('Geschosse und Höhe', 'Anrechenbare Untergeschosse', `höchstens ${de(r.untergeschosse.wert)}`, r.untergeschosse.herkunft);
  if (r.hoehe) zeile('Geschosse und Höhe', r.hoeheNach ? `${r.hoehe.name} mit Dachgeschoss oder Attika` : r.hoehe.name, `höchstens ${m(r.hoehe.wert)}`, r.hoehe.herkunft);
  if (r.hoehe && r.hoeheNach) zeile('Geschosse und Höhe', `${r.hoehe.name} mit Untergeschoss statt Dachgeschoss`, `höchstens ${m(r.hoeheNach.unter.wert)}, Gesamthöhe ${m(r.hoeheNach.gesamt.wert)}`, r.hoeheNach.unter.herkunft);
  if (r.bodenHoechstens) zeile('Geschosse und Höhe', 'Erdgeschossboden über dem gewachsenen Boden', `nirgends mehr als ${m(r.bodenHoechstens.wert)}`, r.bodenHoechstens.herkunft);
  if (r.hang?.abgrabung) zeile('Geschosse und Höhe', 'Abgrabung am Haus', abgrabungText(r.hang.darf), r.hang.abgrabung);
  if (r.dachhoehe) zeile('Geschosse und Höhe', r.dachhoehe.name === 'Firsthöhe' ? (r.dachhoehe.ueberZulaessig ? 'First des Schrägdachs über der zulässigen Fassadenhöhe' : 'Firsthöhe (Dach über der Gebäudehöhe)') : r.dachhoehe.name, `höchstens ${m(r.dachhoehe.wert)}`, r.dachhoehe.herkunft);
  if (r.dachneigung) zeile('Geschosse und Höhe', 'Dachneigung', `höchstens ${de(r.dachneigung.wert, 0)}°`, r.dachneigung.herkunft);
  if (r.attikaaufbau && !r.bauweise) zeile('Geschosse und Höhe', 'Treppenhaus und Lift im Rücksprung des Attikas', `höchstens ${de(r.attikaaufbau.wert * 100, 0)} % der Fassade`, r.attikaaufbau.herkunft);
  if (r.bauweise) zeile('Geschosse und Höhe', 'Dachprofil des Attikas an den Traufseiten', 'unter 45°, angelegt höchstens 1 m über seinem Boden', { art: 'amtlich', quelle: 'BZO Stadt Zürich, Art. 7a Abs. 1 (S. 11)', url: BZO_ZUERICH.url });
  else zeile('Geschosse und Höhe', 'Rücksprung des Attikageschosses an den Traufseiten', r.attikaRuecksprung.wert === 1 ? 'seine ganze Höhe' : 'seine halbe Höhe', r.attikaRuecksprung.herkunft);
  zeile('Abstände', r.grundabstandGross ? 'Kleiner Grundabstand' : 'Grundabstand', `mindestens ${m(r.grundabstand.wert)}`, r.grundabstand.herkunft);
  if (r.grundabstandGross) zeile('Abstände', 'Grosser Grundabstand', `mindestens ${m(r.grundabstandGross.wert)}${r.hauptseite ? `, ${r.hauptseite}` : ''}`, r.grundabstandGross.herkunft);
  for (const ml of r.mehrlaenge) {
    const bruch = Math.abs(ml.anteil - 1 / 3) < 1e-9 ? 'ein Drittel' : Math.abs(ml.anteil - 1 / 4) < 1e-9 ? 'ein Viertel' : `${de(ml.anteil * 100, 0)} %`;
    zeile('Abstände', ml.abHoehe != null ? `Mehrlängenzuschlag, Gebäude ${ml.hoeher ? 'über' : 'ab'} ${m(ml.abHoehe)} Höhe` : 'Mehrlängenzuschlag',
      `${bruch} der Fassadenlänge über ${m(ml.ab)}${ml.hoechstens != null ? `, Grenzabstand höchstens ${m(ml.hoechstens)}` : ''}${ml.zuschlagHoechstens != null ? `, höchstens ${m(ml.zuschlagHoechstens)}` : ''}`, ml.herkunft);
  }
  if (r.anStrasse) zeile('Abstände', `Grundabstand entlang der Strasse, bis ${m(r.anStrasse.tiefe)} Bautiefe`, m(r.anStrasse.abstand), r.anStrasse.herkunft);
  if (!r.bauweise) zeile('Abstände', r.plaetzeWieWege ? 'Zu Strassen ohne Baulinie' : 'Zu Strassen und Plätzen ohne Baulinie', m(r.strasse.wert), r.strasse.herkunft);
  zeile('Abstände', r.plaetzeWieWege ? 'Zu Wegen und Plätzen ohne Baulinie' : 'Zu Wegen ohne Baulinie', m(r.weg.wert), r.weg.herkunft);
  if (r.unterirdisch?.strasse) zeile('Abstände', 'Unterirdische Bauten zu Strassen und Wegen ohne Baulinie', r.unterirdisch.weg && r.unterirdisch.weg.wert !== r.unterirdisch.strasse.wert ? `${m(r.unterirdisch.strasse.wert)}, zu Wegen ${m(r.unterirdisch.weg.wert)}` : m(r.unterirdisch.strasse.wert), r.unterirdisch.strasse.herkunft);
  if (r.unterirdisch?.grenze) zeile('Abstände', 'Unterirdische Bauten zur Nachbargrenze', m(r.unterirdisch.grenze.wert), r.unterirdisch.grenze.herkunft);
  if (r.nichtbauzone) zeile('Abstände', 'Zur Grenze einer Nichtbauzone', m(r.nichtbauzone.wert), r.nichtbauzone.herkunft);
  if (r.gebaeudelaenge) zeile('Abstände', 'Gebäudelänge', `höchstens ${m(r.gebaeudelaenge.wert)}`, r.gebaeudelaenge.herkunft);
  zeile('Recht', 'Kantonales Recht', r.fassung === 'neu' ? 'geltende Fassung (harmonisierte Baubegriffe)' : 'geltende Fassung, die Baubegriffe in der Fassung bis 28. Februar 2017', r.fassungHerkunft);
  return z;
}
