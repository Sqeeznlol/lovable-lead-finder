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
import type { SchutzDaten } from './schutz';
import type { Art } from '@/lib/machbarkeit';
import type { Flaeche, Punkt } from '@/lib/architekt/geometrie';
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
export interface RegisterGebaeude { egid: number; punkt: Punkt; geschosse: number | null }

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
  attika: Mass | null;
  untergeschosse: Mass | null;
  /** Höhe der Fassade: Gebäudehöhe (alt) oder Fassadenhöhe (neu); «Gesamthöhe», wo die Zone nur diese nennt: dann gilt sie bis zum höchsten Punkt des Dachs. */
  hoehe: (Mass & { name: 'Gebäudehöhe' | 'Fassadenhöhe' | 'Gesamthöhe' }) | null;
  /** Was über der Fassade noch Platz hat: Firsthöhe (alt, Mass über der Gebäudehöhe) oder Gesamthöhe (neu, ab Terrain). */
  dachhoehe: (Mass & { name: 'Firsthöhe' | 'Gesamthöhe' }) | null;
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
}

/** Ein Haus der Studie: ein Rechteck im Baufeld mit seinen Geschossen. */
export interface Baukoerper {
  mitte: Punkt;
  laenge: number;
  tiefe: number;
  /** Richtung der Längsseite, 0 = Ost, Bogenmass. */
  richtung: number;
  /** Höhe der Fassade über dem Erdgeschossboden, Meter. */
  hoehe: number;
  /** Höhe des Erdgeschossbodens, Meter über Meer; null, wenn das Gelände nicht geladen ist. */
  kote: number | null;
  geschosse: Geschoss[];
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
}

export interface Annahme { titel: string; wert: string; herkunft: Herkunft }

export interface Variante {
  /**
   * `villen` und `verdichtet` nur in Schwyz: wenige grosse Häuser mit höchstens den Wohneinheiten der Zone, und die
   * verdichtete Bauweise nach Art. 13 PBR Lachen (immer unter Vorbehalt).
   */
  art: 'realistisch' | 'maximal' | 'villen' | 'verdichtet';
  titel: string;
  /** Das Ergebnis in einem Satz. */
  satz: string;
  /** Nummern der Parzellen des Grundstücks und ihre amtliche Fläche zusammen. */
  parzellen: string[];
  grundstueckM2: number;
  baufeld: Baufeld;
  koerper: Baukoerper[];
  vollgeschosse: number;
  /**
   * Was die Ziffer zulässt und was die Häuser davon brauchen: m² anrechenbare Fläche (AZ) oder m³ Baumasse (BMZ).
   * `flaeche`: die Grundstücksfläche, auf die die Ziffer gerechnet ist (ohne den Teil in einer anderen Zone).
   * `huelle`: die Zone hat keine Ziffer; `zulaessig` ist dann, was die Hülle (Geschosse, Bautiefe, Abstände) hergibt,
   * und die Ausnützung (`erreicht` ÷ `flaeche`) ist ein Ergebnis, keine Grenze.
   */
  ziffer: { art: 'AZ' | 'BMZ'; flaeche: number; zulaessig: number; erreicht: number; bonus: number; bonusText: string | null; grundflaeche?: boolean; huelle?: boolean };
  /** Was begrenzt: die Ziffer (sie ist ausgeschöpft) oder das Baufeld (mehr bringt die Studie mit ihren Rechtecken zwischen den Abständen nicht unter). */
  begrenzt: 'ziffer' | 'baufeld';
  /** Geschossfläche über Boden nach SIA 416, mit Aussenwand. */
  gf: number;
  /** Fläche innerhalb der Aussenwand über alle bewohnten Geschosse: vergleichbar mit der «maximalen Geschossfläche» im Modell des Kantons. */
  innen: number;
  /** Davon in Attika- und Untergeschossen, die nach § 255 PBG nicht an die Ausnützung zählen. */
  innenFrei: number;
  /** Hauptnutzfläche: `innen` mal Julians Faktor (Annahme, bis Wohnungen gezeichnet sind). */
  hnf: number;
  /** Gebäudevolumen über Boden, m³. */
  volumen: number;
  /** Überbaute Fläche aller Häuser, m². */
  grundflaeche: number;
  annahmen: Annahme[];
  /** Was eine Fachperson noch ansehen muss. */
  pruefen: string[];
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
