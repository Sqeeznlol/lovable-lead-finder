/**
 * Was ein ÖREB-Auszug über ein Grundstück sagt (23. November, Julian zum
 * Auszug eines Grundstücks in Langnau am Albis: «das auch einpflegen»).
 *
 * Der Auszug ist schweizweit gleich aufgebaut: vorne Grundstück, E-GRID,
 * Gemeinde und Fläche, dann die Themen, die das Grundstück betreffen, und
 * je Thema eine Tafel «Typ, Anteil, Anteil in %», rechtskräftig oder als
 * Änderung mit Vorwirkung. Gelesen wird nur, was dort mit Zahl steht; die
 * Rechnung ändert sich nicht, die Einschränkungen stehen bei der Kalkulation.
 */
export interface OerebEintrag {
  /** Wie der Auszug den Typ nennt, z. B. «Die Zone W/2.5 ist für Wohnbauten ... (W/2.5)». */
  typ: string;
  /** Kürzel in Klammern am Ende, z. B. «W/2.5»; sonst null. */
  kuerzel: string | null;
  wert: number;
  einheit: 'm²' | 'm';
  /** Anteil am Grundstück in Prozent; Linien haben keinen. */
  anteil: number | null;
}

/** Eine Rechtsvorschrift zum Thema: Bauordnung, Sondernutzungsplan, Baulinienplan. */
export interface OerebVorschrift { titel: string; url: string | null; nummer: string | null }

export interface OerebThema {
  thema: string;
  /** Rechtskräftig, oder eine Änderung mit oder ohne Vorwirkung. */
  stand: string;
  eintraege: OerebEintrag[];
  /** Nur aus dem Dienst des Kantons: das PDF liest Aurora dafür nicht. */
  vorschriften?: OerebVorschrift[];
  /** Der Kanton kennzeichnet das Thema als Grundnutzung (Zürich, Thurgau, Bern). */
  grundnutzung?: boolean;
}

export interface Oereb {
  datei: string;
  /** dienst: direkt beim Kanton geholt (oereb-dienst.ts); sonst aus einem hochgeladenen PDF gelesen. */
  quelle?: 'dienst';
  /** Der amtliche Auszug als PDF beim Kanton. */
  pdf?: string | null;
  grundstueckNr: string | null;
  egrid: string | null;
  gemeinde: string | null;
  flaeche: number | null;
  /** Datum des Auszugs, JJJJ-MM-TT. */
  datum: string | null;
  themen: OerebThema[];
}

export const istOereb = (text: string) => /ÖREB-Kataster|öffentlich-\s*rechtlichen Eigentumsbeschränkungen/i.test(text);

const zahl = (t: string) => Number(t.replace(/['’\s]/g, ''));
const STAND = /^(Rechtskräftig|Änderung mit Vorwirkung|Änderung ohne Vorwirkung)$/;
const FUSS = /Seite \d+\/\d+$/;
// «… 1294 m² 91 %», «… 59 m», «… 2719 m² * 191 % *»
const WERT = /^(.*?)\s*(\d[\d'’]*)\s*(m²|m)(?:\s*\*)?(?:\s+(\d+(?:\.\d+)?)\s*%)?(?:\s*\*)?$/;

export function oerebLesen(text: string, datei = 'ÖREB-Auszug.pdf'): Oereb {
  const z = text.split(/\r?\n/).map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const feld = (re: RegExp) => { for (const s of z) { const m = re.exec(s); if (m) return m[1].trim(); } return null; };
  const datum = feld(/^Erstellungsdatum des Auszugs (\d{2}\.\d{2}\.\d{4})/);

  const themen: OerebThema[] = [];
  for (let i = 0; i < z.length; i++) {
    if (!STAND.test(z[i])) continue;
    // Der Name des Themas steht über dem Stand, seit dem Seitenfuss; lange Namen brechen um.
    let a = i - 1;
    while (a > 0 && !FUSS.test(z[a - 1]) && i - a < 3) a--;
    const thema = z.slice(a, i).join(' ').replace(/\s+/g, ' ');
    const eintraege: OerebEintrag[] = [];
    let j = i + 1;
    while (j < z.length && !/^Legende beteiligter Objekte/.test(z[j]) && !STAND.test(z[j]) && !FUSS.test(z[j])) j++;
    for (; j < z.length; j++) {
      const s = z[j].replace(/^Legende beteiligter Objekte\s*/, '');
      if (/^(Übrige Legende|Rechtsvorschriften|Gesetzliche Grundlagen|Weitere Informationen|Zuständige Stelle)/.test(s) || FUSS.test(s) || STAND.test(s)) break;
      if (/^Typ Anteil/.test(s)) continue;
      const m = WERT.exec(s);
      if (m) eintraege.push({ typ: m[1].trim(), kuerzel: null, wert: zahl(m[2]), einheit: m[3] as 'm²' | 'm', anteil: m[4] != null ? Number(m[4]) : null });
      else if (eintraege.length) eintraege[eintraege.length - 1].typ += ` ${s}`;
    }
    for (const e of eintraege) {
      e.typ = e.typ.replace(/\s*\(\)\s*$/, '').trim();
      // Ein Zonenkürzel beginnt gross und ist kurz («W/2.5», «Oe»); «(nein)» oder «(in Kraft)» sind keines.
      const k = /\(([^()]+)\)\s*$/.exec(e.typ)?.[1] ?? null;
      e.kuerzel = k && /^[A-ZÄÖÜ][A-Za-z0-9/.-]{0,9}$/.test(k) ? k : null;
    }
    if (eintraege.length) themen.push({ thema, stand: z[i], eintraege });
  }

  const flaeche = feld(/^Fläche (\d[\d'’]*) m²$/);
  return {
    datei,
    grundstueckNr: feld(/^Grundstück-Nr\.? (\S+)/),
    egrid: feld(/^E-GRID (CH\d{12})/),
    gemeinde: feld(/^Gemeinde(?: \(BFS-Nr\.\))? (.+?)(?: \(\d+\))?$/),
    flaeche: flaeche ? zahl(flaeche) : null,
    datum: datum ? datum.split('.').reverse().join('-') : null,
    themen,
  };
}

/** Kurz für die Tafel: das Kürzel, wo es eines gibt, sonst der Typ bis zum ersten Satzende. */
export function eintragKurz(e: OerebEintrag): string {
  if (e.kuerzel) return e.kuerzel;
  const t = e.typ.replace(/\s*\([^()]*\)\s*$/, '');
  return t.length > 60 ? `${t.slice(0, 57)}…` : t;
}

/** Was CALC aus dem Auszug für die Bauordnung braucht: welche Vorschriften gelten und was sonst auf dem Grundstück liegt. */
export interface OerebRecht {
  /** Rechtskräftige Vorschriften der Nutzungsplanung: Bauordnung, Zonenplan, Sondernutzungspläne. */
  vorschriften: OerebVorschrift[];
  /** Was ausser der Grundnutzung gilt, rechtskräftig: «Quartierplan (100 %)», «Baulinie (20 m)». Ohne Lärmstufe. */
  ausserdem: string[];
  /** Änderungen mit oder ohne Vorwirkung: hier ist etwas im Gang. */
  aenderungen: string[];
}

const NUTZUNGSPLAN = /Nutzungsplanung|Nutzungszone|Grundnutzung/i;

export function oerebRecht(o: Oereb | null | undefined): OerebRecht | null {
  if (!o || !o.themen.length) return null;
  const gilt = o.themen.filter(t => t.stand === 'Rechtskräftig');
  const vorschriften: OerebVorschrift[] = [];
  for (const v of gilt.filter(t => NUTZUNGSPLAN.test(t.thema)).flatMap(t => t.vorschriften ?? [])) {
    if (!vorschriften.some(x => x.titel === v.titel && x.url === v.url)) vorschriften.push(v);
  }
  // Die Grundnutzung ist die Zone selbst. Zürich, Thurgau und Bern kennzeichnen ihr Thema; sonst ist es der
  // grösste Eintrag im ersten Thema der Nutzungsplanung.
  const gekennzeichnet = gilt.some(t => t.grundnutzung);
  const erstes = gilt.find(t => NUTZUNGSPLAN.test(t.thema));
  const zone = !gekennzeichnet && erstes ? [...erstes.eintraege].sort((a, b) => (b.anteil ?? 0) - (a.anteil ?? 0))[0] : null;
  const zeile = (e: OerebEintrag) => `${eintragKurz(e)} (${e.anteil != null ? `${Math.round(e.anteil)} %` : `${Math.round(e.wert)} ${e.einheit}`})`;
  const ausserdem: string[] = [];
  for (const t of gilt) {
    if (t.grundnutzung || /Lärmempfindlichkeit/i.test(t.thema)) continue;
    for (const e of t.eintraege) if (e !== zone && !ausserdem.includes(zeile(e))) ausserdem.push(zeile(e));
  }
  const aenderungen = o.themen.filter(t => t.stand !== 'Rechtskräftig').flatMap(t => t.eintraege.map(e => `${t.stand}: ${eintragKurz(e)}`));
  return { vorschriften, ausserdem, aenderungen: [...new Set(aenderungen)] };
}
