import { jsPDF } from 'jspdf';
import { kantonName } from '@/lib/lead-vorbereitung';
import { lv95Von, paketHolen, type LeadPaket, type PaketLead } from '@/lib/lead-paket';
import { herkunft, telText } from '@/lib/lead-mail';
import { belege } from '@/lib/baugesuch-belege';
import { grundbuchUrl } from '@/lib/grundbuch';
import type { LeadOrt } from '@/lib/lead-ort';
import { gefundenSatz } from '../../api/_lib/lead-ort.js';
import { weitere } from '../../api/_lib/lead-zusammenfassung.js';

/**
 * Das PDF für den Anruf (30. Dezember, Julian: «alles, jede Info, dass er auch
 * klicken kann»): vorne die Übersicht in der Reihenfolge der Anrufe, danach je
 * Kontakt genau eine Seite (31. Dezember) mit allem, was Aurora weiss. Nummer, E-Mail, Karte, Kataster und der Weg
 * nach Aurora sind Knöpfe.
 * Derselbe Satz gilt für einen einzelnen Lead, dann ohne Übersicht.
 *
 * Gesetzt mit jsPDF, damit jede Zeile echter Text bleibt (durchsuchbar, scharf).
 */
const RAND = 16, BREITE = 210 - 2 * RAND, UNTEN = 282;
type Rgb = [number, number, number];
const PETROL: Rgb = [23, 63, 63], TEXT: Rgb = [31, 42, 42], GRAU: Rgb = [94, 107, 107], LINIE: Rgb = [228, 224, 216], SAND: Rgb = [246, 243, 238], ROT: Rgb = [168, 83, 43];

export type SchriftLaden = (pfad: string) => Promise<ArrayBuffer>;
const ausDemNetz: SchriftLaden = async p => { const r = await fetch(`/${p}`); if (!r.ok) throw new Error(`${p}: ${r.status}`); return r.arrayBuffer(); };
const base64 = (b: ArrayBuffer) => { const u = new Uint8Array(b); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };

/** Nur Ziffern und das Plus: Leerzeichen, Klammern und Striche versteht nicht jedes Telefon. */
export const telUrl = (t: string) => `tel:${t.replace(/\(0\)/g, '').replace(/[^\d+]/g, '')}`;

/** Die Seite, von der jemand kam, ohne die Kennungen der Werbung; Google und Facebook selbst stehen schon unter «Gekommen über». */
const verweisText = (v: unknown): string | null => { try { const u = new URL(String(v)); const h = u.hostname.replace(/^www\./, ''); return u.pathname === '/' ? null : `${h}${u.pathname}`; } catch { return null; } };

export interface Knopf { titel: string; url: string; haupt?: boolean }
/** Alles, was man zu diesem Lead antippen kann. Ein Link steht nur da, wo es ihn gibt. */
export function knoepfe({ lead: l, ort }: LeadPaket, seite: string): Knopf[] {
  const a = l.angaben ?? {}, punkt = lv95Von(a);
  const s = ort && ['lead', 'gefunden', 'unsicher'].includes(ort.stand) ? ort.stellen[0] : null;
  const kt = s?.kanton ?? (typeof a.kanton === 'string' ? a.kanton : null);
  // Ohne Kanton gälte der Zürcher Link für jeden: dann keiner.
  const grundbuch = kt ? grundbuchUrl(l.egrid, a.bfs as string | null, kt) : null;
  const wo = typeof a.gemeinde === 'string' ? a.gemeinde : s?.gemeinde ?? '';
  return ([
    l.telefon ? { titel: `Anrufen  ${telText(l.telefon)}`, url: telUrl(l.telefon), haupt: true }
      : { titel: 'Nummer suchen', url: `https://tel.search.ch/?was=${encodeURIComponent(l.name)}${wo ? `&wo=${encodeURIComponent(wo)}` : ''}` },
    l.email && { titel: `E-Mail  ${l.email}`, url: `mailto:${encodeURIComponent(l.email).replace('%40', '@')}?subject=${encodeURIComponent('Ihre Anfrage zu Ihrer Liegenschaft')}`, haupt: !l.telefon },
    { titel: 'In Aurora öffnen', url: `${seite}/leads?lead=${l.id}` },
    l.adresse && { titel: 'Google Maps', url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(l.adresse)}` },
    punkt ? { titel: 'Karte des Bundes', url: `https://map.geo.admin.ch/?lang=de&E=${punkt[0]}&N=${punkt[1]}&zoom=12&bgLayer=ch.swisstopo.swissimage` }
      : l.adresse && { titel: 'Karte des Bundes', url: `https://map.geo.admin.ch/?lang=de&swisssearch=${encodeURIComponent(l.adresse)}` },
    s?.gis && { titel: `ÖREB ${kantonName(s.kanton) ?? 'im GIS'}`, url: s.gis },
    s?.pdf && { titel: 'ÖREB-Auszug (PDF)', url: s.pdf },
    grundbuch && { titel: 'Grundbuch', url: grundbuch },
    l.adresse && { titel: 'Kalkulieren in CALC', url: `${seite}/calc?anfrage=${l.id}` },
  ] as (Knopf | null | '' | false)[]).filter((k): k is Knopf => !!k);
}

type Reihe = [string, string, string?];
const tag = (t: string) => new Date(`${t.slice(0, 10)}T12:00:00`).toLocaleDateString('de-CH');
const zahl = (n: number) => n.toLocaleString('de-CH');
const reihen = (z: [string, unknown, string?][]): Reihe[] => z.filter(([, w]) => w !== null && w !== undefined && w !== '' && typeof w !== 'object').map(([t, w, u]) => (u ? [t, String(w), u] : [t, String(w)]));

export interface Tafel { titel: string; reihen: Reihe[] }
/**
 * Was zu einem Kontakt auf seine Seite gehört (31. Dezember, Julian: «genaue Angaben pro Case, die Eckdaten von Parzelle,
 * Luftbild, ÖREB, dann Nummer etc. ... pro Kontakt eine Seite»): neben dem Luftbild die Eckdaten, darunter links und
 * rechts der Rest. Nur Belegtes, keine Vermutung.
 */
export function tafeln(p: LeadPaket): { eckdaten: Tafel; links: Tafel[]; rechts: Tafel[] } {
  const { lead: l, v, ort, zusatz: z, gesuche, parzelle } = p;
  const a = l.angaben ?? {};
  const grund = Object.fromEntries(v.abschnitte.find(x => x.titel.startsWith('Grundstück'))?.zeilen ?? []) as Record<string, string>;
  const ausserhalb = parzelle && l.egrid && parzelle.egrid === l.egrid && !parzelle.zone && !a.zone;
  const haus = (v.abschnitte.find(x => x.titel.startsWith('Gebäude'))?.zeilen ?? []).filter(([t]) => t !== 'Gebäude');
  // Mehrere Gebäude: jedes eine Zeile, sonst füllt eine Schule die ganze Seite.
  if (haus.filter(([t]) => /^Gebäude \d+$/.test(t)).length > 1) {
    const je: [string, string][][] = [];
    for (const z of haus) { if (/^Gebäude \d+$/.test(z[0])) je.push([]); je[je.length - 1]?.push(z); }
    const kurz = je.map((g): [string, string] => { const w = Object.fromEntries(g.slice(1)); return [g[0][0], [w.Adresse?.trim(), g[0][1], w.Baujahr && `Baujahr ${w.Baujahr}`, w.Wohnungen && `${w.Wohnungen} Whg.`].filter(Boolean).join(', ')]; });
    haus.splice(0, haus.length, ...kurz.slice(0, 5), ...(kurz.length > 5 ? [['Weitere', `${kurz.length - 5} Gebäude`] as [string, string]] : []));
  }
  const eckdaten = { titel: 'Parzelle', reihen: reihen([
    ['Gemeinde', [grund.Gemeinde, grund.Kanton].filter(Boolean).join(', ')], ['Parzelle', grund.Parzelle], ['E-GRID', grund['E-GRID']], ['Fläche', grund['Fläche']],
    // Ein Haus in der Landwirtschaftszone: gerade das muss man vor dem Anruf wissen.
    ['Zone', grund.Zone ?? (ausserhalb ? 'in keiner Bauzone laut Karte des Bundes' : null)], ['Boden-Richtwert', grund['Boden-Richtwert']?.replace(/^Boden /, '')], ...haus, ['Heizung', a.heizung], ['Bauperiode', haus.some(([t]) => t === 'Baujahr') ? null : a.bauperiode], ['Bauprojekt', a.projekt ? 'im Register eingetragen' : null]]) };
  if (!grund.Parzelle) eckdaten.reihen = reihen([['Adresse', l.adresse ?? 'nicht angegeben'], ['Parzelle', !l.adresse ? 'ohne Adresse nicht bestimmt' : ort ? 'mit dieser Adresse nicht eindeutig bestimmt' : 'nicht abgefragt, der Bund antwortete nicht'], ...haus]);
  const links: Tafel[] = [{ titel: 'Wann und woher', reihen: herkunft(l) }];
  // Kommen mehrere Adressen in Frage, stehen alle da, jede mit ihrem Kataster.
  if (ort?.stand === 'mehrere' && ort.stellen.length) links.push({ titel: 'Diese Adressen kommen in Frage', reihen: ort.stellen.flatMap(s => reihen([[s.adresse ?? 'Adresse', [s.parzelle && `Parzelle ${s.parzelle}`, s.gemeinde].filter(Boolean).join(', '), s.gis ?? undefined]])) });
  if (gesuche?.length) links.push({ titel: 'Baugesuche hier und nebenan', reihen: gesuche.slice(0, 3).map((g): Reihe => {
    const url = belege(g)[0]?.url, w = [g.egrid === l.egrid ? 'auf dieser Parzelle' : 'nebenan', g.adresse, g.beschreibung].filter(Boolean).join(', ');
    return url ? [tag(g.publiziert_am), w, url] : [tag(g.publiziert_am), w];
  }) });
  const rechts: Tafel[] = [{ titel: 'Ausgefüllt', reihen: v.antworten.length ? v.antworten.map(([t, w]): Reihe => [t, t === 'Kanton' && w.length === 2 ? w.toUpperCase() : w]) : [['Antworten', 'keine, nur die Kontaktangaben']] },
    { titel: 'Amtliche Angaben', reihen: z ? reihen([
      ...(z.belastet.length ? z.belastet.slice(0, 2).map((b): [string, string, string?] => ['Altlasten', [b.typ, b.nummer, b.status, b.behoerde].filter(Boolean).join(', '), b.link ?? undefined]) : [['Altlasten', 'kein Eintrag gefunden'] as [string, string]]),
      ['ÖV-Anbindung', z.oev], ['Radonrisiko', z.radon != null ? `${z.radon} %` : null], ['Baugrundklasse', z.baugrund],
      ['Solar Dach', z.solar ? `${zahl(z.solar.kwh)} kWh im Jahr auf ${zahl(z.solar.flaeche)} m²` : null]]) : [] },
    { titel: 'Weiteres', reihen: reihen([['Notiz', l.bemerkung?.trim()], ['Kam von der Seite', verweisText(a.referrer)], ...(weitere(a) as [string, string][])]) }];
  return { eckdaten, links: links.filter(x => x.reihen.length), rechts: rechts.filter(x => x.reihen.length) };
}

class Blatt {
  y = RAND; familie = 'helvetica';
  schriften: [string, { daten: string; art: string }][] = [];
  constructor(readonly doc: jsPDF) {}
  schrift(g: number, fett = false, farbe: Rgb = TEXT) { this.doc.setFont(this.familie, fett ? 'bold' : 'normal'); this.doc.setFontSize(g); this.doc.setTextColor(...farbe); }
  /** Bricht um; ein langes Wort (Adresse einer Seite, E-Mail) wird getrennt, statt über den Rand zu laufen. */
  teile(t: string, b: number): string[] { return this.doc.splitTextToSize(t.replace(/\r/g, ''), b) as string[]; }
  /** Eine Tafel in einer Spalte ab `y`; gibt zurück, wo sie endet. `m` verkleinert Schrift und Zeile, damit ein Kontakt auf eine Seite passt. */
  tafel(t: Tafel, x: number, y: number, b: number, m: number, links = 30): number {
    const d = this.doc, zug = 4.7 * m, g = Math.max(8, 9.5 * m);
    d.setDrawColor(...LINIE); d.setLineWidth(0.3); d.line(x, y, x + b, y); y += 5.4 * m;
    this.schrift(Math.max(8.5, 11 * m), true, PETROL); d.text(t.titel, x, y); y += 5.4 * m;
    for (const [k, w, url] of t.reihen) {
      this.schrift(g);
      // Lange Fragen aus einem Formular stehen über ihrer Antwort: in der schmalen Spalte daneben brachen sie auf fünf Zeilen um.
      const lang = d.getTextWidth(k) > links - 2, wert = this.teile(w, lang ? b : b - links);
      if (lang) for (const z of this.teile(k, b)) { this.schrift(g, false, GRAU); d.text(z, x, y); y += zug; }
      else { this.schrift(g, false, GRAU); d.text(k, x, y); }
      const wx = lang ? x : x + links;
      for (const z of wert) {
        this.schrift(g, false, url ? PETROL : TEXT); d.text(z, wx, y);
        if (url) { const br = d.getTextWidth(z); d.setDrawColor(...PETROL); d.setLineWidth(0.2); d.line(wx, y + 0.9, wx + br, y + 0.9); d.link(wx, y - 4, br, 5.2, { url }); }
        y += zug;
      }
      y += 0.9 * m;
    }
    return y;
  }
  /** Knöpfe in zwei Spalten, die Tippfläche 11 mm hoch: auf dem Handy trifft der Daumen. */
  knopf(k: Knopf, x: number, b: number, h = 11) {
    const d = this.doc;
    if (k.haupt) { d.setFillColor(...PETROL); d.roundedRect(x, this.y, b, h, 1, 1, 'F'); } else { d.setDrawColor(...PETROL); d.setFillColor(...SAND); d.setLineWidth(0.3); d.roundedRect(x, this.y, b, h, 1, 1, 'FD'); }
    let g = 10.5; this.schrift(g, true, k.haupt ? [255, 255, 255] : PETROL);
    while (g > 8 && d.getTextWidth(k.titel) > b - 6) this.schrift(g -= 0.5, true, k.haupt ? [255, 255, 255] : PETROL);
    let t = k.titel; while (t.length > 4 && d.getTextWidth(t) > b - 6) t = `${t.replace(/…$/, '').slice(0, -1)}…`;
    d.text(t, x + b / 2, this.y + h / 2 + g * 0.125, { align: 'center' });
    d.link(x, this.y, b, h, { url: k.url });
  }
  knoepfe(alle: Knopf[]) {
    const gross = alle.slice(0, 2), klein = alle.slice(2), ab = 2.5;
    const setzen = (l: Knopf[], n: number) => { for (let i = 0; i < l.length; i += n) { const r = l.slice(i, i + n), b = (BREITE - ab * (n - 1)) / n; r.forEach((k, j) => this.knopf(k, RAND + j * (b + ab), b)); this.y += 11 + ab; } };
    setzen(gross, 2); setzen(klein, klein.length > 6 ? 4 : klein.length > 4 ? 3 : Math.max(1, klein.length));
  }
}

const eingang = (t: string) => new Date(t).toLocaleString('de-CH', { timeZone: 'Europe/Zurich', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
/** Für die Übersicht: Weg und Kampagne in einer halben Zeile. */
const kurzHerkunft = (l: PaketLead) => { const h = Object.fromEntries(herkunft(l)); return [h['Gekommen über'] === 'nicht festgehalten' ? 'Herkunft nicht festgehalten' : h['Gekommen über'].replace(', Werbung', ''), h.Kampagne === 'nicht mitgegeben' ? h.Anzeige && `«${h.Anzeige}»` : `«${h.Kampagne.replace(/ \(.*\)$/, '')}»`].filter(Boolean).join(' '); };
const ortText = (p: LeadPaket) => p.lead.adresse ?? 'Adresse nicht angegeben';

/** Setzt die Seite eines Kontakts mit dem Massstab `m` und gibt zurück, wo sie endet. */
function leadSetzen(s: Blatt, p: LeadPaket, nr: number, von: number, seite: string, m: number, zeilen = Infinity): number {
  const d = s.doc, { lead: l } = p;
  s.y = RAND;
  if (von > 1) {
    s.schrift(9, false, PETROL); d.text('Zur Übersicht', RAND, s.y); d.link(RAND - 2, s.y - 6, 34, 9, { pageNumber: 1 });
    d.setDrawColor(...PETROL); d.setLineWidth(0.2); d.line(RAND, s.y + 0.9, RAND + d.getTextWidth('Zur Übersicht'), s.y + 0.9);
    s.schrift(9, false, GRAU); d.text(`${nr} von ${von}`, RAND + BREITE, s.y, { align: 'right' });
  }
  s.y += 10;
  s.schrift(21, true, PETROL); for (const z of s.teile(l.name, BREITE).slice(0, 2)) { d.text(z, RAND, s.y); s.y += 8.2; }
  s.y -= 1.6;
  s.schrift(11, false, GRAU); for (const z of s.teile([ortText(p), l.angaben?.prioritaet === 'heiss' ? 'dringend' : null].filter(Boolean).join(' · '), BREITE).slice(0, 2)) { d.text(z, RAND, s.y); s.y += 5; }
  s.y += 1; s.knoepfe(knoepfe(p, seite)); s.y += 2.5;
  // Ein Widerspruch in der Adresse steht als Angabe da; Gesprächstipps nicht (31. Dezember, Julian: «Tipps braucht David nicht»).
  if (p.ort?.hinweis) { s.schrift(9.5, false, ROT); s.y += 2; for (const z of s.teile(`Adresse unklar: ${p.ort.hinweis}`, BREITE)) { d.text(z, RAND, s.y); s.y += 4.5; } }

  const { eckdaten, links, rechts } = tafeln(p), luft = 7, sp = (BREITE - luft) / 2, oben = s.y;
  let bildEnde = oben;
  if (p.bild) {
    // Das Luftbild ist selbst ein Knopf: ein Tipp öffnet die Karte an dieser Stelle.
    const h = (sp * 9) / 16;
    try {
      d.addImage(p.bild, 'JPEG', RAND, oben, sp, h);
      const karte = knoepfe(p, seite).find(k => k.titel === 'Karte des Bundes'); if (karte) d.link(RAND, oben, sp, h, { url: karte.url });
      s.schrift(8, false, GRAU); d.text('Luftbild © swisstopo, 120 m breit', RAND, oben + h + 3.8); bildEnde = oben + h + 6;
    } catch { /* Ohne lesbares Bild bleibt der Knopf zur Karte. */ }
  }
  const bild = bildEnde > oben;
  s.y = Math.max(bildEnde, s.tafel(eckdaten, bild ? RAND + sp + luft : RAND, oben, bild ? sp : BREITE, m)) + 2.5 * m;
  if (l.nachricht?.trim()) {
    const g = Math.max(8.5, 10.5 * m), zug = 5 * m; s.schrift(g);
    const alle = s.teile(l.nachricht.trim(), BREITE - 6), z = alle.length > zeilen ? [...alle.slice(0, zeilen), '… (ganze Nachricht in Aurora)'] : alle;
    s.y += 2; d.setDrawColor(200, 105, 60); d.setLineWidth(0.8); d.line(RAND, s.y - 3, RAND, s.y + z.length * zug - 2.5);
    s.schrift(g); for (const t of z) { d.text(t, RAND + 5, s.y); s.y += zug; } s.y += 1.5 * m;
  }
  // Links und rechts beginnen fest («Wann und woher», «Ausgefüllt»), jede weitere Tafel kommt in die kürzere Spalte.
  const ende = [s.y, s.y]; let weg = 0;
  for (const [i, t] of [[0, links[0]], [1, rechts[0]], ...[...links.slice(1), ...rechts.slice(1)].map(t => [-1, t])] as [number, Tafel | undefined][]) {
    if (!t) continue;
    const k = i >= 0 ? i : ende[0] <= ende[1] ? 0 : 1;
    // Im engsten Satz geht nichts über den Fuss hinaus: was nicht mehr passt, steht in Aurora, und die Seite sagt es.
    if (zeilen <= 6 && i < 0 && ende[k] + (t.reihen.length * 5.6 + 12) * m > UNTEN - 5) { weg++; continue; }
    ende[k] = s.tafel(t, RAND + k * (sp + luft), ende[k], sp, m) + 2.2 * m;
  }
  s.y = Math.max(...ende);
  if (weg) { s.schrift(8.5, false, GRAU); d.text('Weitere Angaben stehen in Aurora.', RAND, Math.min(s.y + 1, UNTEN)); }
  if (p.fehlt?.length) { s.schrift(8.5, false, ROT); for (const z of s.teile(`Beim Erstellen nicht erreichbar: ${p.fehlt.join(', ')}.`, BREITE)) { d.text(z, RAND, s.y + 2); s.y += 4; } }
  return s.y;
}

/** Der grösste Massstab, mit dem ein Kontakt auf eine Seite passt; eine sehr lange Nachricht wird gekürzt und sagt es. */
function passend(s: Blatt, p: LeadPaket, von: number, seite: string): [number, number] {
  const probe = (m: number, z: number) => { const t = new Blatt(new jsPDF({ unit: 'mm', format: 'a4' })); if (s.familie !== 'helvetica') { for (const [n, stil] of s.schriften) { t.doc.addFileToVFS(n, stil.daten); t.doc.addFont(n, s.familie, stil.art); } t.familie = s.familie; } return leadSetzen(t, p, 1, von, seite, m, z) <= UNTEN; };
  for (const z of [Infinity, 12, 6]) for (const m of [1, 0.93, 0.86, 0.8]) if (probe(m, z)) return [m, z];
  return [0.8, 3];
}

const HOCH = 21;
function uebersichtSetzen(s: Blatt, pakete: LeadPaket[], start: number[], heute: Date, jeSeite: number, seite: string) {
  const d = s.doc;
  pakete.forEach((p, i) => {
    if (i % jeSeite === 0) {
      d.setPage(1 + i / jeSeite); s.y = RAND + 6;
      s.schrift(24, true, PETROL); d.text(`${pakete.length} Leads zum Anrufen`, RAND, s.y); s.y += 7;
      s.schrift(10, false, GRAU); d.text(`Stand ${heute.toLocaleDateString('de-CH')}. Name antippen öffnet die Vorbereitung, die Nummer ruft an.`, RAND, s.y); s.y += 7;
    }
    const { lead: l, v } = p, y = s.y, bk = 52;
    d.setDrawColor(...LINIE); d.setLineWidth(0.3); d.line(RAND, y, RAND + BREITE, y);
    s.schrift(12.5, true, ROT); d.text(`${i + 1}`, RAND, y + 7);
    const eine = (t: string, b: number) => { const z = s.teile(t, b); return z.length > 1 ? `${z[0].replace(/[\s,.;:]+$/, '')} …` : z[0] ?? ''; };
    s.schrift(12.5, true, PETROL); d.text(eine(l.name, BREITE - bk - 14), RAND + 9, y + 7);
    s.schrift(9.5, false, TEXT); d.text(eine([ortText(p), v.objekt].filter(Boolean).join(' · '), BREITE - bk - 14), RAND + 9, y + 12.2);
    s.schrift(9.5, false, GRAU); d.text(eine([l.angaben?.prioritaet === 'heiss' ? 'dringend' : null, eingang(l.erstellt_am), kurzHerkunft(l)].filter(Boolean).join(' · '), BREITE - bk - 14), RAND + 9, y + 17);
    d.link(RAND, y, BREITE - bk - 2, HOCH, { pageNumber: start[i] });
    const [k] = knoepfe(p, seite); s.y = y + 5; s.knopf({ ...k, titel: l.telefon ? telText(l.telefon) : k.titel }, RAND + BREITE - bk, bk); s.y = y + HOCH;
  });
}

/** Setzt das PDF. Ohne Netz bleibt die Standardschrift: ein PDF ohne Hausschrift ist besser als keines. */
export async function anrufPdf(pakete: LeadPaket[], seite: string, heute = new Date(), laden: SchriftLaden = ausDemNetz): Promise<jsPDF> {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  const s = new Blatt(doc);
  try {
    for (const stil of ['Regular', 'Bold'] as const) { const n = `DMSans-${stil}.ttf`, daten = base64(await laden(`schriften/${n}`)), art = stil === 'Bold' ? 'bold' : 'normal'; doc.addFileToVFS(n, daten); doc.addFont(n, 'DMSans', art); s.schriften.push([n, { daten, art }]); }
    s.familie = 'DMSans';
  } catch { s.familie = 'helvetica'; }
  const mehrere = pakete.length > 1, jeSeite = 11, vorne = mehrere ? Math.ceil(pakete.length / jeSeite) : 0;
  for (let i = 1; i < vorne; i++) doc.addPage();
  const start: number[] = [];
  pakete.forEach((p, i) => {
    if (mehrere || i) doc.addPage();
    start.push(doc.getNumberOfPages());
    doc.outline.add(null, `${i + 1} ${p.lead.name}`, { pageNumber: start[i] });
    const [m, z] = passend(s, p, pakete.length, seite);
    leadSetzen(s, p, i + 1, pakete.length, seite, m, z);
    // Gemessen wird am Seitenfuss; hier darf keine Seite dazukommen.
  });
  if (mehrere) uebersichtSetzen(s, pakete, start, heute, jeSeite, seite);
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i); s.schrift(8, false, GRAU);
    const wer = i > vorne ? pakete[start.filter(x => x <= i).length - 1].lead.name : 'Übersicht';
    doc.text(`${wer} · vertraulich`, RAND, 290); doc.text(`${i} / ${n}`, RAND + BREITE, 290, { align: 'right' });
  }
  doc.setProperties({ title: mehrere ? `${pakete.length} Leads zum Anrufen` : `Vorbereitung ${pakete[0]?.lead.name ?? ''}` });
  return doc;
}

export async function vorbereitungHerunterladen(l: PaketLead, ort: LeadOrt | null = null): Promise<void> {
  const doc = await anrufPdf([await paketHolen(l, ort)], window.location.origin);
  const name = `Vorbereitung ${l.adresse ?? l.name}`.replace(/[^\p{L}\p{N} .-]+/gu, ' ').replace(/\s+/g, ' ').trim();
  doc.save(`${name}.pdf`);
}
