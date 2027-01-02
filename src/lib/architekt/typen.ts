/**
 * Die gemeinsamen Begriffe des Smart-Architekten (docs/smart-architekt.md).
 *
 * Vier Stufen, jede baut auf der vorigen auf und rechnet nur:
 *
 *   Lage       was um die Parzelle amtlich vermessen und festgelegt ist
 *   Baurecht   was die Zone erlaubt, je Mass mit Erlass, Artikel und Seite
 *   Baufeld    Parzelle ohne Abstände, Baulinienbereich und Gewässerraum
 *   Volumen    was darin Platz hat: Geschosse als Körper, in Varianten
 *
 * Geholt wird in lage-daten.ts; alles andere holt nichts.
 *
 * Im Code heisst das Ganze «Architekt», nicht «Studie»: `Studie` ist seit
 * dem 15. November die Machbarkeit (machbarkeit.ts). In der Oberfläche
 * steht «Studie».
 *
 * Namen von Eigentümern kommen hier nirgends vor: die Dienste des Kantons
 * liefern keine, und kein Typ hat ein Feld dafür.
 */
import type { GelaendeRaster } from './gelaende-raster';
import type { SchutzDaten } from './schutz';
import type { Art } from '@/lib/machbarkeit';
import type { Flaeche, Punkt, Rechteck } from '@/lib/architekt/geometrie';
import type { Ort } from '@/lib/architekt/projekt/ort';

/** Woher eine Zahl stammt: so wie überall in Aurora, dazu die Fundstelle. */
export interface Herkunft {
  art: Art;
  /** «BZO Kloten, Art. 19 (S. 12)», «§ 270 Abs. 1 PBG», «Amtliche Vermessung», «Annahme: …». */
  quelle: string;
  url?: string;
}
export interface Mass { wert: number; herkunft: Herkunft }

// ------------------------------------------------------------------ Lage

/** Eine Liegenschaft der Amtlichen Vermessung. */
export interface Parzelle {
  nummer: string;
  egrid: string | null;
  bfs: number | null;
  /** Amtliche Fläche in ganzen m² (`flaechenmass`). */
  flaeche: number;
  umriss: Flaeche;
}

/**
 * Was auf dem Boden liegt (Bodenbedeckung der Amtlichen Vermessung). Die
 * Art ist auf das zusammengefasst, was die Studie unterscheidet; `text`
 * ist die Bezeichnung des Kantons («Strasse, Weg», «Gebäude Wohnen»).
 */
export type BodenArt = 'gebaeude' | 'strasse' | 'weg' | 'trottoir' | 'verkehrsinsel' | 'bahn' | 'gewaesser' | 'wald' | 'befestigt' | 'gruen' | 'anderes';
export interface Boden {
  art: BodenArt;
  text: string;
  /** Nur Gebäude: Nummer im Gebäuderegister, wo die Vermessung sie führt. */
  egid: number | null;
  umriss: Flaeche;
}

/** Eine Baulinie. Die Reihenfolge der Punkte bleibt, wie der Kanton sie liefert: die Wirkseite bezieht sich darauf. */
export interface Baulinie {
  linie: Punkt[];
  /** Auf welcher Seite der Laufrichtung die Linie wirkt (`wirksamkeit`). */
  wirkseite: 'links' | 'rechts';
  /** «Baulinie.Verkehr», «Baulinie.Gewaesser», «Baulinie.Versorgung» … (`typ_txt`). */
  typ: string;
  verkehr: boolean;
  zustaendigkeit: 'kommunal' | 'kantonal';
  /** Festsetzung, JJJJ-MM-TT. */
  datum: string | null;
  dokument: string | null;
}

/** Eine Abstandslinie für Wald oder Gewässer, oder die Waldgrenze selbst. */
export interface Abstandslinie {
  art: 'waldgrenze' | 'waldabstand' | 'gewaesserabstand';
  linie: Punkt[];
  wirkseite: 'links' | 'rechts' | null;
  dokument: string | null;
}

/** Eine Fläche, in der nicht gebaut wird (festgelegter Gewässerraum). */
export interface Sperrflaeche {
  /** `zone`: eine Zone mit Bauverbot (Uferschutzzone in Schwyz), mit ihrem Abstand zur Zonengrenze. */
  art: 'gewaesserraum' | 'zone';
  /** Woher das Verbot kommt; fehlt beim Gewässerraum (Art. 41c GSchV). */
  quelle?: string;
  /** Abstand zur Grenze der Fläche, Meter, wo das Recht einen verlangt. */
  abstand?: number;
  text: string;
  umriss: Flaeche;
  dokument: string | null;
}

/** Was sonst über der Parzelle liegt und die Studie nennen muss, ohne es zu rechnen. */
export interface Festlegung {
  /** «Quartierplan», «Gestaltungsplan», «Arealüberbauung zulässig», «Parkplatzbedarfsgebiet I» … */
  text: string;
  /** Anteil der Hauptparzelle, 0 bis 1; null bei Linien und Punkten. */
  anteil: number | null;
  rechtsstatus: string | null;
  dokument: string | null;
}

/** Geländehöhe an einem Punkt, Meter über Meer (swissALTI3D über den Höhendienst des Bundes). */
export interface Hoehenpunkt { punkt: Punkt; hoehe: number }

/** Ein Gebäude im Gebäuderegister des Bundes (GWR): Koordinate und Zahl der Geschosse (GASTW), wo geführt. */
export interface RegisterGebaeude { egid: number; punkt: Punkt; geschosse: number | null; /** Baujahr (GBAUJ), wo geführt. */ baujahr?: number | null }

export interface Lage {
  /** Kanton, aus dessen Diensten die Lage stammt; fehlt: Zürich (alle Prüffälle vor dem 19. Dezember 2026). */
  kanton?: string;
  /** Wann abgefragt, JJJJ-MM-TT. */
  stand: string;
  /** Umkreis um die Parzelle, in dem Nachbarn, Boden und Linien geholt sind, Meter. */
  umkreis: number;
  parzelle: Parzelle;
  /** Alle anderen Liegenschaften im Umkreis. */
  nachbarn: Parzelle[];
  boden: Boden[];
  /** Unterirdische Gebäude im Umkreis (Einzelobjekte der Vermessung): für die Tiefgarage und als Hinweis. */
  unterirdisch: Flaeche[];
  baulinien: Baulinie[];
  abstandslinien: Abstandslinie[];
  sperrflaechen: Sperrflaeche[];
  festlegungen: Festlegung[];
  /** Gelände an den Ecken der Parzelle und an ihrem Schwerpunkt; leer, wenn der Dienst nicht antwortete. */
  gelaende: Hoehenpunkt[];
  /** Das Gelände um die Parzelle als Raster (swissALTI3D, 4 m); fehlt, wenn nicht geholt: dann gilt die Ebene durch `gelaende`. */
  gelaendeRaster?: GelaendeRaster;
  /** Gebäude des Registers im Umkreis, für die Höhe der Nachbarhäuser (Schatten); fehlt, wenn nicht geladen. */
  register?: RegisterGebaeude[];
  /** Denkmalschutzobjekte des Kantons und ISOS-Ortsbilder des Bundes in der Nähe; fehlt: nicht geholt (ältere Prüffälle, Schwyz). */
  schutz?: SchutzDaten;
  /** Was nicht geholt werden konnte, je ein Satz. Die Studie sagt es, statt zu raten. */
  luecken: string[];
}

// -------------------------------------------------------------- Baurecht

/**
 * Welche Fassung des kantonalen Rechts gilt. Der Kanton hat die Baubegriffe
 * am 1. März 2017 harmonisiert; bis eine Gemeinde ihre Bauordnung angepasst
 * hat, gelten für sie 32 Paragraphen des PBG in der Fassung davor weiter
 * (Übergangsbestimmung zur Änderung vom 14. September 2015). Kloten und
 * Bülach: alt (Gebäudehöhe, Firsthöhe, gewachsener Boden). Maur: neu
 * (Fassadenhöhe, massgebendes Terrain).
 */
export type Fassung = 'alt' | 'neu';

/**
 * Mehrlängenzuschlag: Fassaden über `ab` Meter vergrössern den Grenzabstand um `anteil` der Mehrlänge.
 * Kloten begrenzt den Abstand samt Zuschlag (10 m), Bülach den Zuschlag selbst (5 m) und kennt ihn erst
 * ab einer Höhe des Gebäudes: darum beide Deckel und die Höhe.
 */
export interface Mehrlaenge {
  ab: number;
  anteil: number;
  /** Der Grenzabstand samt Zuschlag wächst nicht über dieses Mass; null: kein solches Höchstmass. */
  hoechstens: number | null;
  /** Der Zuschlag selbst wächst nicht über dieses Mass; null: kein solches Höchstmass. */
  zuschlagHoechstens: number | null;
  /** Gilt erst für Gebäude ab dieser Höhe, Meter; null: für jedes. */
  abHoehe: number | null;
  /** `abHoehe` ist ausschliesslich gemeint («mehr als 13.50 m»). */
  hoeher?: boolean;
  herkunft: Herkunft;
}

/** Was die Zone für die Hülle eines Neubaus verlangt. Jedes Mass mit Fundstelle; null: die Zone kennt das Mass nicht. */
export interface Baurecht {
  /** Baubereich eines gelesenen Gestaltungsplans auf dieser Parzelle, auch in Auflage (sonderplaene.ts): das Haus steht ganz darin. */
  baubereich?: { name: string; umriss: Flaeche; herkunft: Herkunft; inKraft: boolean } | null;
  gemeinde: string;
  kuerzel: string;
  zone: string;
  fassung: Fassung;
  fassungHerkunft: Herkunft;
  /** Die eingelesene Bauordnung; null: nicht eingelesen, dann gelten Zonenplan und kantonales Recht. */
  erlass: { titel: string; stand: string; url: string; gelesen: string } | null;
  /** Ob Abstände und Längen aus der Bauordnung gelesen sind. Sonst gilt der kantonale Mindestabstand, und die Studie sagt es. */
  abstaendeGelesen: boolean;
  /** `ohneUntergeschoss`: die höhere Ziffer, wenn auf ein anrechenbares Untergeschoss verzichtet wird (Maur W1/25, Art. 34). */
  /**
   * `grundflaeche`: die Ziffer begrenzt nicht die Geschossfläche, sondern die senkrecht projizierte Innengrundfläche
   * aller oberirdischen Baukörper (Flächennutzungsziffer, Art. 11 Abs. 1 PBR Lachen); die Geschosse ergeben sich aus
   * der Baugeschosszahl.
   */
  ziffer: { art: 'AZ' | 'BMZ'; wert: number; herkunft: Herkunft; ohneUntergeschoss?: Mass; grundflaeche?: boolean } | null;
  ueberbauung: Mass | null;
  freiflaeche: (Mass & { name: 'Freiflächenziffer' | 'Grünflächenziffer' }) | null;
  vollgeschosse: Mass | null;
  dachgeschosse: Mass | null;
  /** Lukarnen und Dacheinschnitte: höchster Anteil an der Fassadenlänge (Bauordnung, sonst § 292 PBG) und ob Einschnitte zulässig sind. */
  dachaufbau?: Mass & { einschnitt: boolean };
  attika: Mass | null;
  /** Aufbauten im Rücksprung des Attikas (Treppenhaus, Lift): höchster Anteil an der Fassadenlänge (Bauordnung, sonst § 292 PBG in der Fassung, die gilt). */
  attikaaufbau?: Mass;
  /** Grösste Dachneigung, Grad, wo die Bauordnung sie nennt (Maur Art. 39 Abs. 3). */
  dachneigung?: Mass | null;
  untergeschosse: Mass | null;
  /** Höhe der Fassade: Gebäudehöhe (alt) oder Fassadenhöhe (neu); «Gesamthöhe», wo die Zone nur diese nennt: dann gilt sie bis zum höchsten Punkt des Dachs. */
  hoehe: (Mass & { name: 'Gebäudehöhe' | 'Fassadenhöhe' | 'Gesamthöhe' }) | null;
  /**
   * Wo die Höhe davon abhängt, was neben den Vollgeschossen anrechenbar ist (Stäfa Art. 13): `hoehe` gilt mit Dachgeschoss oder Attika und
   * wo keines da ist; mit einem Untergeschoss statt dessen gilt `unter` und die Gesamthöhe `gesamt`, beide zusammen sind nicht zulässig
   * (projekt/hoehe.ts, `hoeheFuer`).
   */
  hoeheNach?: { unter: Mass; gesamt: Mass } | null;
  /** Die genehmigte neue Bauordnung, die schon vorwirkt (§ 234 PBG), für diese Zone (vorwirkung.ts); null: keine. */
  vorwirkung?: { titel: string; hoehe: Mass; amHang: number | null; hang: number; giebel: number; gruen: number | null; abgraben: { tiefe: number; tiefeAmHang: number; umfang: number }; fundAbgraben: Herkunft } | null;
  /** Der Fussboden des untersten Vollgeschosses liegt nirgends am Haus höher über dem gewachsenen Boden, Meter (Stadt Zürich, W3 bis W6). */
  bodenHoechstens?: Mass | null;
  /**
   * Was über der Fassade noch Platz hat: Firsthöhe (alt, über der Schnittlinie zwischen Fassade und Dach, § 281 PBG) oder Gesamthöhe (ab
   * Terrain). `ueberZulaessig`: nach neuem Recht zählt sie ab der zulässigen Fassadenhöhe (§ 280 Abs. 1 PBG), nicht ab der gebauten.
   */
  dachhoehe: (Mass & { name: 'Firsthöhe' | 'Gesamthöhe'; ueberZulaessig?: true }) | null;
  /** Grundabstand; wo die Bauordnung zwei kennt, der kleine. */
  grundabstand: Mass;
  /** Grosser Grundabstand vor der Hauptwohnseite; null: die Bauordnung kennt nur einen. */
  grundabstandGross: Mass | null;
  /** Die Regeln zum Mehrlängenzuschlag; leer: die Bauordnung kennt keinen. Mehrere, wo er von der Höhe abhängt (Bülach). */
  mehrlaenge: Mehrlaenge[];
  /** Kleinerer Grundabstand im Streifen entlang der Strasse (Kloten Art. 56): bis zu dieser Bautiefe hinter Baulinie oder Strassenabstand. */
  anStrasse: { abstand: number; tiefe: number; herkunft: Herkunft } | null;
  gebaeudelaenge: Mass | null;
  gebaeudebreite: Mass | null;
  /** Abstand zu Strassen und Plätzen bzw. zu Wegen, wo keine Baulinie steht. `plaetzeWieWege`: die Bauordnung zählt Plätze zu den Wegen (Maur). */
  strasse: Mass;
  weg: Mass;
  plaetzeWieWege?: boolean;
  /** Unterirdische Bauten (Tiefgarage, Rampe) zu Strassen und Wegen ohne Baulinie und zur Nachbargrenze, wo die Bauordnung es nennt; das PBG verlangt nichts (§§ 265 und 269). */
  unterirdisch?: { strasse: Mass | null; weg: Mass | null; grenze: Mass | null } | null;
  /** Abstand zur Grenze einer Nichtbauzone, wo die Bauordnung einen nennt. */
  nichtbauzone: Mass | null;
  /** Rücksprung des Attikageschosses an den Traufseiten, als Anteil seiner Höhe: 1 (alt, 45°-Profil) oder 0.5 (neu). */
  attikaRuecksprung: Mass;
  /** Höchster Anteil des Attikas am Geschoss darunter, sonst zählt es als Vollgeschoss (Schwyz: Art. 9 Abs. 2 PBR Lachen, 60 %). */
  attikaHoechstAnteil?: Mass | null;
  /**
   * Was die Bauordnung auf die Grundziffer gibt (0.1 = 10 %): für Familienwohnungen und für die Arealüberbauung
   * ab der Arealfläche `arealAb`. Null: keiner, oder die Bauordnung ist nicht eingelesen.
   */
  bonus: { familie: number; areal: number; arealAb: number | null; herkunft: Herkunft } | null;
  /**
   * Was der Familienbonus an Wohnungen verlangt (Kloten Art. 23): mehr als dieser Anteil der Wohnungen hat mindestens `zimmerAb`
   * Zimmer, und sie machen mehr als diesen Anteil der Fläche aus. Nur ein gezeichneter Wohnungsmix kann ihn verdienen.
   */
  familieRegel?: { zimmerAb: number; anteilWohnungen: number; anteilFlaeche: number; herkunft: Herkunft } | null;
  /** Kleinster und grösster Wohnanteil dieser Parzelle, Anteil der höchstens möglichen Ausnützung (0 bis 1); null: nicht begrenzt. */
  wohnanteil?: { min: number | null; max: number | null; herkunft: Herkunft } | null;
  /** Zuschlag auf die Baumassenziffer unter einem Schrägdach (Stäfa, Winterthur). */
  bmzSchraegdach?: { plus: number; abNeigung?: number; begehbar?: boolean; herkunft: Herkunft } | null;
  /** Nach welcher Regel die Hauptwohnseite für den grossen Grundabstand liegt; null: die Studie wählt sie. */
  hauptseiteRegel?: import('@/lib/bzo').HauptseiteRegel | null;
  /** Anbau an ein bestehendes Haus auf der Grenze, ohne Zustimmung (Grenzbau); null: nicht gelesen oder nicht erlaubt. */
  grenzbau?: { tiefe: number; gesamtlaenge: boolean; laengenZaehlen: boolean; herkunft: Herkunft } | null;
  /** Wohnen im Untergeschoss am Hang (hanggeschoss.ts), nach der Bauordnung; null: nicht gelesen. */
  hang?: { darf: Pick<import('@/lib/bzo').BzoHang, 'abgraben' | 'umfang' | 'nutzungFrei' | 'lage' | 'anteil' | 'flach' | 'zugaenge' | 'gartenausgang' | 'sichtbarHoehe' | 'sichtbarAnteil'>; herkunft: Herkunft; /** Fundstelle der Abgrabungen. */ abgrabung?: Herkunft } | null;
  /** Mindestens so viel der nicht überbauten Fläche begrünt (Anteil). */
  begruenung?: Mass | null;
  /** Spiel- und Erholungsflächen ab so vielen Wohnungen (bzo.ts, `BzoHuelle.spielflaeche`). */
  spielflaeche?: { ab: number; grundflaeche?: number; wohnflaeche?: number; zimmer?: number; baumasse?: number; herkunft: Herkunft } | null;
  /** Ein Vollgeschoss weniger, wo der Erdgeschossboden so hoch liegt (Winterthur Art. 69). */
  erdgeschossHoch?: { ueber: number; hangAb: number; herkunft: Herkunft } | null;
  /** Unter diesem Gebäudeabstand zählen die Fassadenlängen beider Gebäude zusammen, Meter. */
  laengenZusammen?: Mass | null;
  /** Vor welcher Seite der grosse Grundabstand gilt, im Wortlaut der Bauordnung. */
  hauptseite: string | null;
  /** Was der Erlass sonst sagt und die Studie nennen muss. */
  hinweise: string[];
  /** Höchstens so viele Wohneinheiten je Baute «in der Regel» (Schwyz, Lachen W2: Art. 19 Abs. 3 PBR). Fehlt: keine Grenze. */
  wohneinheitenJeBaute?: Mass | null;
  /**
   * Zonen ohne Ziffer (Quartiererhaltungszonen der Stadt Zürich): die Hülle bestimmt, wie viel gebaut wird
   * (zuerich-q.ts). Fehlt: die Zone rechnet mit einer Ziffer.
   */
  bauweise?: import('@/lib/architekt/zuerich-q').Bauweise | null;
  /** Kernzone ohne Ziffer: nur Befund, kein Volumen (Ortsbild, Bewilligung offen). */
  kernzone?: boolean;
  /** Was nicht eingelesen oder nicht gerechnet ist, je ein Satz. */
  offen: string[];
}

// --------------------------------------------------------------- Baufeld

export type GrenzArt = 'strasse' | 'weg' | 'nachbar';

/** Ein Stück der Grundstücksgrenze mit dem Abstand, der davor gilt. */
export interface Grenzstueck {
  a: Punkt;
  b: Punkt;
  laenge: number;
  art: GrenzArt;
  /** Nummer der Parzelle jenseits der Grenze, wo eine gefunden ist. */
  nachbar: string | null;
  /** Wie breit Strasse oder Weg davor befestigt sind (Bodenbedeckung, quer zur Grenze gemessen, höchstens 9 m), Meter; fehlt an Nachbargrenzen. */
  belag?: number;
  /** Ob hier eine Verkehrsbaulinie an die Stelle des Strassenabstands tritt. */
  baulinie: boolean;
  abstand: number;
  /** Woraus sich der Abstand zusammensetzt: «Grundabstand 5 m + Mehrlänge 2.7 m», «Baulinie», «Strasse ohne Baulinie 6 m». */
  grund: string;
  herkunft: Herkunft;
}

/** Was vom Grundstück abgeht, in der Reihenfolge der Rechnung. */
export interface Abzug { titel: string; m2: number; herkunft: Herkunft }

export interface Baufeld {
  /** Das Grundstück: die Parzelle, mit Nachbarn zusammengelegt, wo sie dazugenommen sind. */
  grundstueck: Flaeche;
  grundstueckM2: number;
  grenze: Grenzstueck[];
  /** Gewässerraum und Zonen mit Bauverbot: dort liegt auch kein Parkplatz und keine Tiefgarage (garage.ts). */
  gesperrt?: Flaeche;
  /** Wo unterirdisch gebaut werden darf: hinter Verkehrsbaulinien (§ 99 PBG) und hinter dem Strassenabstand unterirdischer Bauten; Tiefgarage und Rampe liegen ganz darin. */
  tiefbau?: Flaeche;
  /** Die Abstandslinien von Wald und Gewässer, die dem Baufeld etwas wegnehmen: Lageplan und Planset zeichnen genau diese (lage.ts, `massgebendeLinien`). */
  abstandslinien?: { art: Abstandslinie['art']; name: string; linien: Punkt[][] }[];
  /** Was bleibt. Mehrere Stücke, wo eine Engstelle das Feld teilt. */
  flaeche: Flaeche;
  m2: number;
  abzuege: Abzug[];
  /** Was nicht eingerechnet ist, je ein Satz. */
  offen: string[];
}

// --------------------------------------------------------------- Volumen

/** Ein Geschoss als Körper: sein Umriss und seine Höhen über dem Erdgeschossboden. */
export interface Geschoss {
  name: string;
  art: 'unter' | 'voll' | 'attika';
  /** Fassadenlinie, gegen den Uhrzeigersinn. */
  umriss: Punkt[];
  von: number;
  bis: number;
  /** Geschossfläche nach SIA 416: die Fläche des Umrisses, mit Aussenwand. */
  gf: number;
  /** Fläche innerhalb der Aussenwand, mit Treppenhaus, Gängen und Innenwänden: was § 255 PBG zählt. */
  innen: number;
  /** Davon an die Ausnützung angerechnet (Dach-, Attika- und Untergeschosse nur über dem Freibetrag). */
  anrechenbar: number;
  /**
   * Untergeschoss nur mit Keller, Technik und Treppenhaus, ohne Wohnräume: zählt nie an die Ausnützung (§ 255 PBG zählt
   * nur Räume, die dem Wohnen dienen) und nie an den Freibetrag. Die Studie setzt es am Hang, wo sie sonst kein
   * Untergeschoss plant (Jury 24. Dezember, Maur, Tägernhügel 7).
   */
  nurNebenraeume?: true;
  /** Untergeschoss mit Wohnungen zur Talseite, bergseitig Keller (projekt/fluegelhaus.ts, `hanggeschoss`). */
  hang?: true;
  /**
   * Dachgeschoss unter einem Schrägdach (`Baukoerper.dach`): `umriss` ist dann die Fläche ab 1.50 m lichter Höhe, nicht
   * eine Fassade.
   */
  unterDach?: true;
  /** Davon in Lukarnen oder Dachaufbauten bis an die Fassade (§ 292 PBG), m²: in gf und innen enthalten, nicht im Umriss. */
  aufbauten?: number;
  /** Nur hinter Wänden im Erdreich, m²: Keller, von `innen` schon abgezogen (Quartiererhaltungszonen am Hang, hang-q.ts). */
  imErdreich?: number;
  /** Die Lukarnen dieses Geschosses, jede mit ihrem Ort auf der Fassade: gezeichnet ist, was gerechnet ist (form-q.ts). */
  lukarnen?: import('@/lib/architekt/form-q').Lukarne[];
}

/** Ein Schrägdach unter 45° mit waagrechter oberer Ebene (§ 281 PBG): Höhen über dem Erdgeschossboden, Meter. */
export interface SchraegDach {
  /** Der Umriss des obersten Vollgeschosses: seine Traufseiten tragen die Schräge, die übrigen Kanten sind Giebel. */
  umriss: Punkt[];
  traufen: [Punkt, Punkt][];
  /** Boden des ersten Dachgeschosses. */
  fuss: number;
  /** Schnittlinie zwischen Fassade und Dachfläche. */
  traufe: number;
  /** Obere Ebene: Traufe und Firsthöhe der Zone. */
  oben: number;
  /** Stärke des Dachs, rechtwinklig zur Fläche. */
  dicke: number;
}

/** Ein Haus, um das bergseitig abgegraben wird. `zugaenge`: Haustüren (Mitte an der Fassade, Richtung nach aussen), dort bis zum Boden. */
export interface Graben { mitte: Punkt; laenge: number; tiefe: number; richtung: number; boden: number; /** So tief darf die Gemeinde abgraben lassen, Meter (abgrabung.ts); fehlt: 1.00 m. */ tief?: number; /** Die höher stehenden Teile derselben Figur: an ihrer Wand gräbt dieser Teil nicht, dort bleibt ihr Boden (ort.ts, GRUBE.ecke). */ hoeher?: { mitte: Punkt; laenge: number; tiefe: number; richtung: number }[]; zugaenge?: { o: Punkt; n: Punkt; /** Boden vor dieser Tür, m ü. M., wo sie nicht im Erdgeschoss liegt. */ boden?: number }[]; /** Nur der Zugang zur Haustür ist eingeschnitten, um das Haus bleibt das Gelände. */ nurZugang?: true; /** Aufgeschüttet bis `hoehe` (m ü. M.) unter diesen Rechtecken, z. B. Sitzplätzen, die unter dem Boden lägen. */ auffuellung?: { mitte: Punkt; laenge: number; tiefe: number; richtung: number; hoehe: number }[]; /** Abgegraben bis `hoehe` unter einem Sitzplatz, vor dem das Gelände über seinem Belag läge (aussenplatz.ts: höchstens 0.40 m). */ abtrag?: { mitte: Punkt; laenge: number; tiefe: number; richtung: number; hoehe: number }[]; /** Wege, Vorplätze und Zufahrten auf der Höhe ihres Belags (projekt/weg.ts). */ wege?: Wegstueck[]; /** Das eigene Land, nur am ersten Eintrag: neben Weg und Zufahrt wird nur hier geböscht, beim Nachbarn bleibt das gewachsene Gelände. */ land?: Flaeche; /** Stützmauern im neuen Gelände, nur am ersten Eintrag (projekt/stuetzmauer.ts). */ mauern?: Stuetzmauer[]; /** Kleine Absätze im Garten, ausgezogen statt gemauert: um `mitte`, `r` Meter weit; nur am ersten Eintrag. */ glatt?: { mitte: Punkt; r: number }[]; /** Schmale Streifen zwischen zwei Stützmauern, aufgefüllt mit der Böschung daneben; nur am ersten Eintrag (projekt/stuetzmauer.ts, `schlitze`). */ fuellen?: { mitte: Punkt; r: number }[]; /** Streifen vor einer Hauswand ohne Glas, in denen neben Weg und Parkfeld bis ans Haus aufgefüllt wird; nur am ersten Eintrag (projekt/mauer-haus.ts). */ anWand?: { mitte: Punkt; laenge: number; tiefe: number; richtung: number }[]; /** Streifen vor Fenstern, in denen Weg und Parkfeld nichts aufschütten, höchstens bis `hoehe` (m ü. M.); nur am ersten Eintrag (projekt/gelaende-neu.ts, `glasFrei`). */ freiVor?: { mitte: Punkt; laenge: number; tiefe: number; richtung: number; hoehe: number }[] }
/** Eine Stützmauer: ihre Linie von einem Ende zum anderen, der tiefere Boden links davon, mit Unter- und Oberkante, m ü. M.; `hoehe`: die grösste. */
export interface Stuetzmauer { punkte: { p: Punkt; u: number; o: number }[]; laenge: number; hoehe: number }
/** Ein Stück Weg: ein Rechteck um `mitte`, längs `richtung`, das von `za` nach `zb` läuft, m ü. M. */
export interface Wegstueck { mitte: Punkt; laenge: number; tiefe: number; richtung: number; za: number; zb: number }

/** Umriss der Garage und Höhe ihres Bodens, m ü. M. (ohne Gelände über dem Boden des ersten Hauses); `rampe`: ihre offene Rampe (garage.ts). */
export interface Garagenkoerper { umriss: Punkt[]; sohle: number; rampe?: import('./projekt/typen').Rampenkoerper }

/**
 * Wer sich in einer Figur ein Treppenhaus teilt: der Wirt hat es an der Fuge, der Gast hat keines, und seine Wohnungstür geht durch die
 * Fuge auf das Podest des Wirts (`wirt`: dessen Mitte, wie `Baukoerper.mitte`). An welcher Seite die Fuge liegt, steht hier nicht: das
 * rechnet `fugenVon` (projekt/index.ts) aus den Häusern, dann stimmt es auch, wenn ein Haus gedreht oder gekürzt wird.
 *
 * `halb`: der Gast steht am Hang ein halbes Geschoss tiefer, seine Wohnungstüren gehen auf die Zwischenpodeste des Wirts.
 *
 * Ein Trakt gehört zur Wohnung nebenan (projekt/trakt.ts): durch die Fuge führt eine Zimmertür, keine Wohnungstür. `wirt` ist dann das Haus,
 * in dem diese Wohnung liegt, mit eigenem Treppenhaus oder selbst Gast.
 */
export type Erschliessung = { rolle: 'wirt' } | { rolle: 'gast'; wirt: Punkt; halb?: true } | { rolle: 'trakt'; wirt: Punkt };

/**
 * Ein Haus der Studie: ein Rechteck im Baufeld mit seinen Geschossen. Ein Haus mit Form ist kein Vieleck, sondern eine Figur aus
 * mehreren davon (`Variante.formen`).
 */
export interface Baukoerper {
  mitte: Punkt;
  laenge: number;
  tiefe: number;
  /** Nur in einem Haus mit Flügel; fehlt: das Haus hat sein eigenes Treppenhaus. */
  erschliessung?: Erschliessung;
  /** Richtung der Längsseite, 0 = Ost, Bogenmass. */
  richtung: number;
  /** Höhe der Fassade über dem Erdgeschossboden, Meter. */
  hoehe: number;
  /** Höhe des Erdgeschossbodens, Meter über Meer; null, wenn das Gelände nicht geladen ist. */
  kote: number | null;
  /**
   * Gelände in der Mitte dieses Hauses über seinem Erdgeschossboden, Meter. Fehlt es, liegt der Boden auf dem Mittel.
   * Mit der Ebene des Orts (ort.ts, `gelaendeAmHaus`) gibt es die Höhe an jedem Punkt; alle Häuser einer Figur lesen
   * dieselbe Ebene, darum hat eine gemeinsame Ecke in jeder Zeichnung dieselbe Höhe.
   */
  gelaendeUeberEg?: number;
  /** Mit Keller am Hang: das tiefste und das höchste Gelände an den Ecken dieses Hauses über dem Erdgeschossboden, Meter. */
  gelaendeSpanne?: [number, number];
  /** So tief darf an diesem Haus abgegraben werden, Meter: nach der Bauordnung, sonst die Annahme von 1.00 m (abgrabung.ts). */
  abgraben?: number;
  /** Am Hang bergseitig abgegraben (volumen.ts, HANG.abgraben): die Rechtecke des Gebäudes mit ihrem Boden, m ü. M. (`gelaendeAmHaus`). */
  graben?: Graben[];
  /**
   * Die Tiefgarage neben oder unter den Häusern als vertiefter Körper: jedes Haus trägt denselben, wie das neue Gelände. Schnitt A–A und
   * B–B, Planset, Bericht und Axonometrie zeichnen ihn aus `garageTeile` (projekt/garage-teile.ts).
   */
  garage?: Garagenkoerper;
  /** Figur am Hang: um so viel liegt der Erdgeschossboden dieses Hauses unter dem höchsten der Figur (Halb- oder Vollgeschosse), Meter. */
  versatz?: number;
  /** Wo der Schnitt A–A dieses Haus quert, Meter entlang der Länge (Achssystem des Projekts, schnitt-b.ts); ohne: in der Mitte. */
  schnittA?: number;
  /** Wo der Schnitt B–B durch das Treppenhaus liegt, ebenso; ohne: durch die Lauflinie des ersten Laufs. */
  schnittB?: number;
  /** Quartiererhaltungszonen: die ganze Linie A–A, quer zur Strasse, auch wo das Haus tiefer ist als breit: ein Punkt im Haus und die Richtung der Strassenfassade, Bogenmass. */
  schnittLinie?: { o: Punkt; richtung: number };
  geschosse: Geschoss[];
  /** Schrägdach über den Vollgeschossen, wo die Hülle eines trägt (huelle-q.ts); ohne: Flachdach, mit oder ohne Attika. */
  dach?: SchraegDach;
  /** Die Gebäudehöhe, die hier gilt, wo sie nicht die der Zone ist: aus dem Abstand der Verkehrsbaulinien (§§ 278 und 279 PBG), oder die der Hofgebäude.
   * `niveau`: aus den Baulinien misst sie ab der Strasse (§ 280 Abs. 2 PBG), Meter über dem Erdgeschossboden; die der Zone gilt daneben. */
  hoeheMax?: Mass & { niveau?: number };
  /** So weit liegt der tiefste gewachsene Boden rund um das Haus unter dem Erdgeschossboden, Meter: ab dort misst die Gebäudehöhe (§ 280 Abs. 1 PBG). */
  unterBoden?: number;
  /** Hofgebäude hinter der Bautiefe (Stadt Zürich, Art. 24h und 24p). */
  hofgebaeude?: true;
  /** Wohnseite als Winkel (0 = Ost), wo der Ort sie bestimmt hat; sonst die Längsseite, die mehr nach Süden schaut. */
  vorn?: number;
  /** Wo das Gelände unter dem Haus um mindestens eine Geschosshöhe fällt: talseitig liegt ein Geschoss frei (Sockel). */
  sockel?: { fall: number; unterschied: number } | null;
  /**
   * Wo das Gelände unter dem Haus um mindestens eine Geschosshöhe fällt (Wohnseite ins Tal), auch ohne Sockel.
   * `talGelaende`: Gelände an der Talfassade über dem Boden des Untergeschosses, Meter (≤ 0: der Boden liegt dort
   * über dem Erdreich, Jury 19. Dezember: «am Fusspunkt jeder Fassade die Höhe des Bodens mit dem Gelände vergleichen»).
   */
  hang?: { fall: number; unterschied: number; talGelaende: number | null } | null;
  /** Wie der Grundriss dem Ort folgt (projekt/ort.ts, `grundrissAmOrt`): durchgesteckt, über Eck, am Hang …. */
  grundriss?: 'durchgesteckt' | 'abgewandt' | 'ueberEck' | 'hang' | 'sonne';
  /** Kürzel der Zone, in der das Haus steht, wo eine Parzelle je Zone gerechnet ist (Schwyz). */
  zone?: string;
  /** Höchstens so viele Wohnungen in diesem Haus (Lachen W2: Art. 19 Abs. 3 PBR); das Projekt plant dann eine Wohnung je Geschoss. */
  wohnungenHoechstens?: number;
  /** Ohne Quergiebel geplant (projekt/dachgeschoss.ts): mit ihm hielt das Haus eine Regel oder die Freigabe nicht. */
  ohneQuergiebel?: true;
  /** Schrägdach statt Attika, wie das Bauprojekt es plant (plan.ts); `bewohnt`: ein Dachgeschoss mit Wohnungen, sonst Estrich. */
  schraegdach?: { art: 'sattel' | 'walm'; neigung: number; bewohnt: boolean };
}

export interface Annahme { titel: string; wert: string; herkunft: Herkunft }

/**
 * Was die Bauordnung vielleicht noch hergibt, aber erst das Bauamt sagen kann (huelle-q.ts). Zählt in keiner Zahl der
 * Variante mit; `m2`: so viel Fläche innerhalb der Aussenwand käme dazu, gerechnet, nicht geschätzt.
 */
export interface Reserve { art: 'strasse' | 'abstand' | 'grenzbau' | 'naeherbau' | 'dach' | 'erker' | 'tiefe' | 'untergeschoss'; titel: string; m2: number; satz: string; artikel: string }

/**
 * Eine Frage ans Bauamt, die an der Variante hängt, kurz und mit Fläche: `mehr` kommt dazu, wenn es bestätigt ist, `weniger` fällt
 * weg, wenn nicht (m² innerhalb der Aussenwand). Ohne `m2`: nicht gerechnet.
 */
export interface Klaerung { titel: string; artikel: string; m2: number | null; wenn: 'mehr' | 'weniger' | null; satz: string }

/** Kein Haus: warum, und was das Grundstück trotzdem zulässt (bestehendes Haus, Fragen ans Bauamt). */
/** `offen`: ob hier ein Haus steht, hängt an einer Angabe, die niemand belegt (Seite einer Baulinie): eine Frage, kein Nein. */
export interface OhneHaus { grund: string; /** Ein Dienst antwortete nicht: das ist der Titel, nicht «kein Haus». */ ausfall?: string; offen?: boolean; /** Noch nicht gerechnet: die Seite zeigt schon, was da ist (rechnen.ts). */ laeuft?: true; bestand?: string[]; klaeren?: Klaerung[] }

/** Wessen Zustimmung die Variante «Mit Zustimmung» braucht: Parzelle, nie ein Name; was sie unterschreitet, in Metern. */
export interface Zustimmung { parzelle: string | null; grenze: { ist: number; soll: number } | null; haus: { ist: number; soll: number } | null }

/**
 * Höchster Wohnanteil (wohnanteil.ts): Grenze in anrechenbaren m², was die Variante davon braucht, und das Gewerbe, das der
 * Grundriss zeichnen muss. Schnittstelle für den Grundriss, beschrieben in docs/smart-architekt.md («Gewerbe im Erdgeschoss»).
 */
export interface Nutzung {
  /** Höchstens so viel anrechenbare Fläche darf dem Wohnen dienen, m² (innerhalb der Aussenwand, Vollgeschosse). */
  wohnenHoechstens: number;
  /** So viel anrechenbare Fläche der Variante bleibt dem Wohnen, m². */
  wohnen: number;
  /** Mindestens so viel muss Gewerbe oder Büro sein, m². */
  gewerbe: number;
  /** Wo es liegt: zuerst das Erdgeschoss, dann das 1. Obergeschoss. `haus`: Nummer in `koerper`. `m2`: mindestens, mit seinem Teil des Treppenhauses. `ganz`: das ganze Geschoss. */
  jeGeschoss: { haus: number; geschoss: string; m2: number; ganz: boolean }[];
  satz: string;
  herkunft: Herkunft;
}

/** Eine Form als Figur der Variante; `rechtecke`: nur ihre Teile, zwei oder mehr; was sonst auf der Parzelle steht, steht in `koerper`. */
export type FormFigur = NonNullable<Variante['figuren']>[number] & { art: import('@/lib/architekt/figuren').FormArt; rechtecke: Rechteck[]; /** Nur, wo sie am Hang niedriger ist als die der Variante, Meter. */ geschosshoehe?: number };

export interface Variante {
  /**
   * `zustimmung`: nur in den Quartiererhaltungszonen der Stadt Zürich, was mit Näherbaurecht oder Zustimmung der Nachbarn
   * möglich wäre; immer mit `vorbehalt`, darum nie Empfehlung und nirgends als erlaubt gezählt.
   * `familien`: mit dem Familienbonus der Bauordnung; der gezeichnete Wohnungsmix muss ihn verdienen (Kloten Art. 23).
   * `villen` und `verdichtet` nur in Schwyz: wenige grosse Häuser mit höchstens den Wohneinheiten der Zone, und die
   * verdichtete Bauweise nach Art. 13 PBR Lachen (immer unter Vorbehalt).
   */
  art: 'realistisch' | 'maximal' | 'familien' | 'zustimmung' | 'villen' | 'verdichtet';
  titel: string;
  /** Das Ergebnis in einem Satz. */
  satz: string;
  /** Nummern der Parzellen des Grundstücks und ihre amtliche Fläche zusammen. */
  parzellen: string[];
  grundstueckM2: number;
  baufeld: Baufeld;
  koerper: Baukoerper[];
  /**
   * Wo die Geschosse dem Baufeld folgen statt einem Rechteck (Zonen ohne Ziffer der Stadt Zürich, huelle-q.ts): dieselben
   * Häuser als grösstes Rechteck darin, mit denselben Vollgeschossen und Höhen: nur noch für Lage und Richtung im Entwurf.
   * Gezeichnet wird `koerper` (projekt/zeile.ts), nie das Rechteck.
   */
  planKoerper?: Baukoerper[];
  vollgeschosse: number;
  /**
   * Was die Ziffer zulässt und was die Häuser davon brauchen: m² anrechenbare Fläche (AZ) oder m³ Baumasse (BMZ).
   * `flaeche`: die Grundstücksfläche, auf die die Ziffer gerechnet ist (ohne den Teil in einer anderen Zone).
   * `huelle`: die Zone hat keine Ziffer; `zulaessig` ist dann, was die Hülle (Geschosse, Bautiefe, Abstände) hergibt,
   * und die Ausnützung (`erreicht` ÷ `flaeche`) ist ein Ergebnis, keine Grenze.
   */
  ziffer: { art: 'AZ' | 'BMZ'; flaeche: number; zulaessig: number; erreicht: number; bonus: number; bonusText: string | null; grundflaeche?: boolean; huelle?: boolean; /** Am gezeichneten Haus gemessen (rechtspruefung.ts), je Haus und Geschoss; zusammen `erreicht`. */ jeGeschoss?: { haus: number; geschoss: string; m2: number }[] };
  /** Was begrenzt: die Ziffer (sie ist ausgeschöpft) oder das Baufeld (mehr bringt die Studie mit ihren Rechtecken zwischen den Abständen nicht unter). */
  /** `wohnanteil`: mehr Wohnfläche lässt der Zonenplan nicht zu, der Rest der Ziffer wäre Gewerbe (wohnanteil.ts). */
  begrenzt: 'ziffer' | 'baufeld' | 'wohnanteil';
  /** Geschossfläche über Boden nach SIA 416, mit Aussenwand. */
  gf: number;
  /** Fläche innerhalb der Aussenwand über alle bewohnten Geschosse: vergleichbar mit der «maximalen Geschossfläche» im Modell des Kantons. */
  innen: number;
  /** Was die Hülle ohne Vereinfachung hergäbe (Zonen ohne Ziffer, form-q.ts), m² innerhalb der Aussenwand: theoretisch, nie die Zahl der Variante. */
  huelle?: { innen: number; haus: number; /** Keine Form gefunden, die weniger als ein Zehntel verschenkt: dann ist das gezeichnete Haus nicht das Ergebnis. */ ohneForm?: true };
  /** Unter dem Dach nur als Estrich erreichbar, m² innerhalb der Aussenwand: von `hnf` abgezogen (projekt/zeile.ts). */
  estrich?: number;
  /** Davon in Attika- und Untergeschossen, die nach § 255 PBG nicht an die Ausnützung zählen. */
  innenFrei: number;
  /** Hauptnutzfläche: `innen` mal Julians Faktor (Annahme, bis Wohnungen gezeichnet sind). */
  hnf: number;
  /** Gebäudevolumen über Boden, m³. */
  volumen: number;
  /** Überbaute Fläche aller Häuser, m². */
  grundflaeche: number;
  annahmen: Annahme[];
  /** Was nur mit einer Antwort des Bauamts gilt, je mit Zahl und Artikel: nirgends mitgezählt (Zonen ohne Ziffer der Stadt Zürich). */
  reserven?: Reserve[];
  /**
   * Bestehende Häuser nebenan, näher als 7 m an der Grenze (Quartiererhaltungszonen): Abstand zur Grenze, verlangter und am
   * fertigen Erdgeschoss gemessener Gebäudeabstand, Meter. `verlangt` 0: keiner (angebaut, oder hofseitig nach VB.2003.00340).
   */
  nachbarhaeuser?: { nachbar: string | null; zurGrenze: number; angebaut: boolean; neben: boolean; seitlich: boolean; verlangt: number; gemessen: number; /** Die kürzeste Strecke vom Neubau zum Haus, im Landesnetz: so steht das Mass im Lageplan. */ strecke?: [Punkt, Punkt];
    /** Liegt eine Strasse dazwischen: mit Baulinien gesichert (kein Gebäudeabstand, § 272 PBG) oder ohne sie. */ strasse?: 'baulinie' | 'ohne';
    /** Steht auf derselben Grenze, beginnt aber erst neben oder hinter dem Neubau: ob dort ein Gebäudeabstand gilt, ist offen. */ daneben?: true;
    /** Am obersten Vollgeschoss, wo die Mehrhöhe mehr verlangt als am Erdgeschoss (§ 270 Abs. 2 PBG). */ oben?: { verlangt: number; gemessen: number };
    /** Was ohne die Zustimmung des Nachbarn gälte, Meter (nur «Mit Zustimmung»). */ ohneZustimmung?: number }[];
  /** Gemessen: wie nah das Haus den Grenzen kommt, an denen es nicht steht; `frei`: dort ist kein Abstand verlangt. */
  zurGrenze?: { nachbar: string | null; gemessen: number; frei: boolean }[];
  /** Nur ein Hofgebäude ohne eigene Strassenfront: der Zugang ist nicht geklärt. `strasse`: die nächste Strasse, Meter ab der Parzelle. */
  zugangOffen?: { strasse: number | null; m2: number };
  /** «Mit dem Bauamt klären»: die Fragen, an denen diese Variante hängt, die grösste Fläche zuerst. */
  klaeren?: Klaerung[];
  zustimmungen?: Zustimmung[];
  /** Nachbarparzellen, an deren Grenze das Haus steht. */
  aufGrenze?: string[];
  /** Hofseitig ohne kantonalen Abstand gerechnet: das Bauamt muss es bestätigen. */
  hofFrei?: boolean;
  /** Was eine Fachperson noch ansehen muss. */
  pruefen: string[];
  /**
   * Andere Figuren im selben Baufeld (figuren.ts): Zeile, Doppelhaus, Winkel, mit denselben Geschossen, nie über der
   * Ziffer. Die Häuser einer Figur sind zusammengebaut (Brandmauer); `nicht`: welche Figur keinen Platz hat und warum.
   */
  figuren?: { art: import('@/lib/architekt/figuren').FigurArt; name: string; satz: string; koerper: Baukoerper[]; erreicht: number;
    /** Was an der Variante der Figur anders ist als am Haus der Studie: Baufeld für ihre Fassaden, Flächen, Satz. */
    werte: Pick<Variante, 'baufeld' | 'gf' | 'innen' | 'innenFrei' | 'hnf' | 'volumen' | 'grundflaeche' | 'begrenzt' | 'satz' | 'setzung'> & Partial<Pick<Variante, 'annahmen'>> }[];
  figurenNicht?: { art: import('@/lib/architekt/figuren').FigurArt; grund: string }[];
  /**
   * Häuser mit einer Form (formen.ts): versetzt oder mit Flügel, zusammengebaut wie eine Figur. Sie stehen nur da, wenn sie nach den
   * Varianten eigens gesucht sind; `formenNicht`: welche Form keinen Platz hat und warum.
   */
  formen?: FormFigur[];
  formenNicht?: { art: import('@/lib/architekt/figuren').FormArt; grund: string }[];
  /** Der Ort, aus dem gesetzt ist (projekt/ort.ts), und was er an der Setzung geändert hat. */
  ort?: Ort;
  setzung?: string[];
  /**
   * Gilt nur unter einem Vorbehalt, nie als Empfehlung: z. B. Mehrfamilienhäuser in der Lachner W2, die das Reglement
   * nur mit Gestaltungsplan oder Arealüberbauung zulassen könnte (Art. 14, 19 Abs. 3 und 28 PBR). Bewilligung offen.
   */
  vorbehalt?: string;
  /** Wo die Parzelle je Zone gerechnet ist (Schwyz): der Beitrag jeder Zone, mit eigener Ziffer und eigenem Baufeld. */
  /** `zulaessig`/`erreicht`: Innengrundfläche nach der FNZ; `innen`: Fläche innerhalb der Aussenwand über alle Geschosse daraus. */
  /** Wie eine Jury die Variante liest: fünf Kriterien mit Mindestwert (bewertung.ts). */
  bewertung?: import('@/lib/architekt/bewertung').Bewertung;
  teile?: { zone: string; kuerzel: string; flaeche: number; zulaessig: number; erreicht: number; innen: number; haeuser: number; baufeldM2: number; zifferText: string; satz: string; grund?: string }[];
}
