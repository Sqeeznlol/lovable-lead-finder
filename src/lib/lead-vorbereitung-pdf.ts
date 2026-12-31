import { jsPDF } from 'jspdf';
import { kantonName } from '@/lib/lead-vorbereitung';
import { lv95Von, paketHolen, type LeadPaket, type PaketLead } from '@/lib/lead-paket';
import { herkunft, zuerst } from '@/lib/lead-mail';
import { belege } from '@/lib/baugesuch-belege';
import { grundbuchUrl } from '@/lib/grundbuch';
import type { LeadOrt } from '@/lib/lead-ort';
import { gefundenSatz } from '../../api/_lib/lead-ort.js';
import { weitere } from '../../api/_lib/lead-zusammenfassung.js';

/**
 * Das PDF für den Anruf (30. Dezember, Julian: «alles, jede Info, dass er auch
 * klicken kann»): vorne die Übersicht in der Reihenfolge der Anrufe, danach je
 * Lead alles, was Aurora weiss. Nummer, E-Mail, Karte, Kataster und der Weg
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
    l.telefon ? { titel: `Anrufen  ${l.telefon}`, url: telUrl(l.telefon), haupt: true }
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

/** Alle Abschnitte unter den Fragen: der Kontakt, das Grundstück, die Gebäude, amtliche Angaben, Baugesuche, Herkunft. */
export function abschnitte(p: LeadPaket): { titel: string; reihen: Reihe[] }[] {
  const { lead: l, v, ort, zusatz: z, gesuche, parzelle } = p;
  const a = l.angaben ?? {};
  const aus: { titel: string; reihen: Reihe[] }[] = [
    { titel: 'Kontakt', reihen: reihen([['Name', l.name], ['Telefon', l.telefon ?? 'keine Nummer angegeben', l.telefon ? telUrl(l.telefon) : undefined], ['E-Mail', l.email, l.email ? `mailto:${l.email}` : undefined], ['Notiz', l.bemerkung?.trim()]]) },
  ];
  // Kommen mehrere Adressen in Frage, stehen alle da, jede mit ihrem Kataster.
  if (ort?.stand === 'mehrere' && ort.stellen.length) aus.push({ titel: 'Diese Adressen kommen in Frage', reihen: ort.stellen.flatMap(s => reihen([[s.adresse ?? 'Adresse', [s.parzelle && `Parzelle ${s.parzelle}`, s.gemeinde].filter(Boolean).join(', '), s.gis ?? undefined]])) });
  for (const x of v.abschnitte) {
    if (['Kontakt', 'Weitere Angaben', 'Grundbuch'].includes(x.titel) || (!l.adresse && !l.egrid)) continue;
    const r: Reihe[] = [...x.zeilen];
    // Bei einem Haus in der Landwirtschaftszone stand einfach keine Zone: gerade das muss man vor dem Anruf wissen.
    if (x.titel.startsWith('Grundstück') && parzelle && l.egrid && parzelle.egrid === l.egrid && !parzelle.zone && !a.zone) r.push(['Zone', 'in keiner Bauzone laut Karte des Bundes; im ÖREB-Auszug nachsehen, bevor von einem Neubau die Rede ist']);
    if (x.titel.startsWith('Grundstück')) r.push(...(v.abschnitte.find(y => y.titel === 'Grundbuch')?.zeilen ?? []));
    aus.push({ titel: x.titel, reihen: r });
  }
  aus.push({ titel: 'Haus laut Angaben im Lead', reihen: reihen([['Gebäude', a.gebaeude], ['Wohnungen', a.wohnungen], ['Heizung', a.heizung], ['Bauperiode', a.bauperiode], ['Ältestes Baujahr', a.baujahr], ['Bauprojekt im Register', a.projekt ? 'ja' : null]]) });
  if (z) aus.push({ titel: 'Altlasten und amtliche Angaben', reihen: reihen([
    ...(z.belastet.length ? z.belastet.map((b): [string, string, string?] => ['Belasteter Standort', [b.typ, b.nummer, b.status, b.behoerde].filter(Boolean).join(', '), b.link ?? undefined]) : [['Belastete Standorte', 'kein Eintrag gefunden'] as [string, string]]),
    ['ÖV-Anbindung', z.oev], ['Radon', z.radon != null ? `${z.radon} % Wahrscheinlichkeit über dem Referenzwert` : null], ['Erdbeben-Baugrundklasse', z.baugrund],
    ['Solarpotenzial Dach', z.solar ? `${zahl(z.solar.kwh)} kWh im Jahr auf ${zahl(z.solar.flaeche)} m² (${z.solar.eignung})` : null]]) });
  if (gesuche) aus.push({ titel: 'Baugesuche hier und nebenan', reihen: gesuche.length ? gesuche.map((g): Reihe => {
    const url = belege(g)[0]?.url;
    const w = [g.egrid === l.egrid ? 'auf dieser Parzelle' : 'nebenan', g.adresse, g.beschreibung].filter(Boolean).join(', ');
    return url ? [tag(g.publiziert_am), w, url] : [tag(g.publiziert_am), w];
  }) : [['Baugesuche', 'keines geladen']] });
  // Quelle, Kampagne und Anzeige stehen vorne unter «Wann und woher»; hier nur, was dort keine Zeile hat.
  aus.push({ titel: 'Weitere Angaben zum Lead', reihen: reihen([['Verweis', a.referrer], ['Priorität', a.prioritaet], ['Nummer des Formulars', /^\d+$/.test(String(a.meta_formular ?? '')) ? a.meta_formular : null], ...(weitere(a) as [string, string][])]) });
  return aus.filter(x => x.reihen.length);
}

class Blatt {
  y = RAND; familie = 'helvetica';
  constructor(readonly doc: jsPDF) {}
  schrift(g: number, fett = false, farbe: Rgb = TEXT) { this.doc.setFont(this.familie, fett ? 'bold' : 'normal'); this.doc.setFontSize(g); this.doc.setTextColor(...farbe); }
  /** Bricht um; ein langes Wort (Adresse einer Seite, E-Mail) wird getrennt, statt über den Rand zu laufen. */
  teile(t: string, b: number): string[] { return this.doc.splitTextToSize(t.replace(/\r/g, ''), b) as string[]; }
  platz(h: number) { if (this.y + h > UNTEN) { this.doc.addPage(); this.y = RAND + 6; } }
  absatz(t: string, g = 10.5, farbe: Rgb = TEXT, zug = 5) { this.schrift(g, false, farbe); for (const z of this.teile(t, BREITE)) { this.platz(zug); this.schrift(g, false, farbe); this.doc.text(z, RAND, this.y); this.y += zug; } }
  titel(t: string, folgt = 14) {
    this.y += 2.2; this.platz(folgt + 6);
    this.doc.setDrawColor(...LINIE); this.doc.setLineWidth(0.3); this.doc.line(RAND, this.y, RAND + BREITE, this.y); this.y += 6;
    this.schrift(11.5, true, PETROL); this.doc.text(t, RAND, this.y); this.y += 6.2;
  }
  reihen(liste: Reihe[], x = RAND, b = BREITE, links = 48) {
    for (const [t, w, url] of liste) {
      this.schrift(10);
      const wert = this.teile(w, b - links), kopf = this.teile(t, links - 4), hoch = Math.max(wert.length, kopf.length) * 4.8 + 1.4;
      // Eine sehr lange Antwort läuft Zeile für Zeile über die Seite, statt am Fuss abgeschnitten zu werden.
      if (hoch <= 60) this.platz(hoch);
      const n = Math.max(wert.length, kopf.length);
      for (let i = 0; i < n; i++) {
        if (hoch > 60) this.platz(4.8);
        if (kopf[i]) { this.schrift(10, false, GRAU); this.doc.text(kopf[i], x, this.y); }
        if (wert[i]) {
          this.schrift(10, false, url ? PETROL : TEXT); this.doc.text(wert[i], x + links, this.y);
          if (url) { const br = this.doc.getTextWidth(wert[i]); this.doc.setDrawColor(...PETROL); this.doc.setLineWidth(0.2); this.doc.line(x + links, this.y + 0.9, x + links + br, this.y + 0.9); this.doc.link(x + links, this.y - 4, br, 5.2, { url }); }
        }
        this.y += 4.8;
      }
      this.y += 1.4;
    }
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
    const gross = alle.slice(0, 2), klein = alle.slice(2), ab = 3;
    const setzen = (l: Knopf[], n: number) => { for (let i = 0; i < l.length; i += n) { const r = l.slice(i, i + n), b = (BREITE - ab * (n - 1)) / n; this.platz(11); r.forEach((k, j) => this.knopf(k, RAND + j * (b + ab), b)); this.y += 11 + ab; } };
    setzen(gross, 2); setzen(klein, klein.length === 4 ? 4 : Math.min(3, klein.length));
  }
}

const eingang = (t: string) => new Date(t).toLocaleString('de-CH', { timeZone: 'Europe/Zurich', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
/** Für die Übersicht: Weg und Kampagne in einer halben Zeile. */
const kurzHerkunft = (l: PaketLead) => { const h = Object.fromEntries(herkunft(l)); return [h['Gekommen über'].replace(', Werbung', ''), h.Kampagne === 'nicht mitgegeben' ? h.Anzeige && `«${h.Anzeige}»` : `«${h.Kampagne.replace(/ \(.*\)$/, '')}»`].filter(Boolean).join(' '); };
const ortText = (p: LeadPaket) => p.lead.adresse ?? 'Adresse nicht angegeben';

function leadSetzen(s: Blatt, p: LeadPaket, nr: number, von: number, seite: string) {
  const d = s.doc, { lead: l, v } = p;
  if (von > 1) {
    s.schrift(9, false, PETROL); d.text('Zur Übersicht', RAND, s.y); d.link(RAND - 2, s.y - 6, 34, 9, { pageNumber: 1 });
    d.setDrawColor(...PETROL); d.setLineWidth(0.2); d.line(RAND, s.y + 0.9, RAND + d.getTextWidth('Zur Übersicht'), s.y + 0.9);
    s.schrift(9, false, GRAU); d.text(`Anruf ${nr} von ${von}`, RAND + BREITE, s.y, { align: 'right' }); s.y += 11;
  } else s.y += 5;
  s.schrift(22, true, PETROL);
  for (const z of s.teile(l.name, BREITE)) { d.text(z, RAND, s.y); s.y += 8.6; }
  s.y -= 1.6;
  s.absatz([ortText(p), l.angaben?.prioritaet === 'heiss' ? 'dringend' : l.angaben?.prioritaet === 'warm' ? 'warm' : null].filter(Boolean).join(' · '), 11, GRAU, 5.2);
  s.y += 1.5;
  s.knoepfe(knoepfe(p, seite));
  s.y += 5;
  s.absatz(v.gemacht);
  if (l.nachricht?.trim()) {
    s.y += 2; s.schrift(11);
    for (const z of s.teile(l.nachricht.trim(), BREITE - 6)) { s.platz(5.4); s.schrift(11); d.setDrawColor(200, 105, 60); d.setLineWidth(0.8); d.line(RAND, s.y - 4, RAND, s.y + 1.4); d.text(z, RAND + 5, s.y); s.y += 5.4; }
  }
  const satz = p.ort ? gefundenSatz(p.ort) as string | null : null;
  if (satz) { s.y += 1; s.absatz(satz, 9.5, p.ort?.hinweis ? ROT : GRAU, 4.6); }

  // Wann und woher gehört vor das Gespräch: wer über «Erbe» kam, wird anders angesprochen als wer «Haus verkaufen» suchte.
  s.titel('Wann und woher'); s.reihen(herkunft(l));
  // Was die Person selbst sagte, gehört vor die Fragen: niemand soll am Telefon nochmals danach fragen.
  if (v.antworten.length) { s.titel('Was die Person angegeben hat'); s.reihen(v.antworten); }
  s.titel('Fragen fürs Gespräch');
  // Ist die Parzelle nicht bestimmt, ist das die erste Frage: ohne sie gibt es weder Kataster noch Kalkulation.
  const erste = zuerst(p);
  (v.fragen.includes(erste) ? v.fragen : [erste, ...v.fragen]).forEach((f, i) => {
    s.schrift(10.5); const t = s.teile(f, BREITE - 8); s.platz(t.length * 5 + 1.6);
    s.schrift(10.5, true, ROT); d.text(`${i + 1}`, RAND, s.y); s.schrift(10.5);
    for (const z of t) { d.text(z, RAND + 8, s.y); s.y += 5; } s.y += 1.6;
  });

  // Ausfüllbare Felder gehen nicht: jsPDF schreibt sie so, dass manche Programme die Eingabe nicht zeigen (30. Dezember,
  // ausgefüllt und gezeichnet nachgesehen). Die Notiz gehört ohnehin nach Aurora; die Linien sind für den Stift.
  s.titel('Nach dem Gespräch', 40);
  s.y -= 2; s.knopf({ titel: 'Notiz und Ergebnis in Aurora eintragen', url: `${seite}/leads?lead=${l.id}` }, RAND, BREITE); s.y += 11;
  d.setDrawColor(...GRAU); d.setLineWidth(0.1);
  for (let i = 0; i < 3; i++) { s.y += 8; d.line(RAND, s.y, RAND + BREITE, s.y); }
  s.y += 4;

  if (p.bild) {
    // Das Luftbild ist selbst ein Knopf: ein Tipp öffnet die Karte an dieser Stelle.
    const h = (BREITE * 9) / 16 * 0.7, b = (h * 16) / 9; s.y += 4; s.platz(h + 8);
    try {
      d.addImage(p.bild, 'JPEG', RAND, s.y, b, h);
      const karte = knoepfe(p, seite).find(k => k.titel === 'Karte des Bundes'); if (karte) d.link(RAND, s.y, b, h, { url: karte.url });
      s.y += h + 4; s.schrift(8.5, false, GRAU); d.text('Luftbild © swisstopo, 120 m breit. Antippen öffnet die Karte.', RAND, s.y); s.y += 2;
    } catch { /* Ohne lesbares Bild bleibt der Knopf zur Karte. */ }
  }
  // Eine Überschrift steht nie ohne ihre erste Zeile am Fuss der Seite.
  for (const a of abschnitte(p)) { s.schrift(10); s.titel(a.titel, 6.2 + Math.min(60, 6.2 * Math.max(s.teile(a.reihen[0][1], BREITE - 48).length, s.teile(a.reihen[0][0], 44).length))); s.reihen(a.reihen); }
  if (p.fehlt?.length) { s.y += 3; s.absatz(`Beim Erstellen nicht erreichbar: ${p.fehlt.join(', ')}. In Aurora nochmals öffnen.`, 9.5, ROT, 4.6); }
  // Die Quellenzeile darf in den Fuss ragen; sonst stand sie allein auf einem Blatt (30. Dezember).
  s.schrift(8, false, GRAU); s.y += 2; const q = s.teile(v.quellen, BREITE); if (s.y + q.length * 3.9 > 287) s.platz(UNTEN);
  s.schrift(8, false, GRAU); for (const z of q) { d.text(z, RAND, s.y); s.y += 3.9; }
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
    const [k] = knoepfe(p, seite); s.y = y + 5; s.knopf({ ...k, titel: l.telefon ?? k.titel }, RAND + BREITE - bk, bk); s.y = y + HOCH;
  });
}

/** Setzt das PDF. Ohne Netz bleibt die Standardschrift: ein PDF ohne Hausschrift ist besser als keines. */
export async function anrufPdf(pakete: LeadPaket[], seite: string, heute = new Date(), laden: SchriftLaden = ausDemNetz): Promise<jsPDF> {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  const s = new Blatt(doc);
  try {
    for (const stil of ['Regular', 'Bold'] as const) { const n = `DMSans-${stil}.ttf`; doc.addFileToVFS(n, base64(await laden(`schriften/${n}`))); doc.addFont(n, 'DMSans', stil === 'Bold' ? 'bold' : 'normal'); }
    s.familie = 'DMSans';
  } catch { s.familie = 'helvetica'; }
  const mehrere = pakete.length > 1, jeSeite = 11, vorne = mehrere ? Math.ceil(pakete.length / jeSeite) : 0;
  for (let i = 1; i < vorne; i++) doc.addPage();
  const start: number[] = [];
  pakete.forEach((p, i) => {
    if (mehrere || i) doc.addPage();
    s.y = RAND; start.push(doc.getNumberOfPages());
    doc.outline.add(null, `${i + 1} ${p.lead.name}`, { pageNumber: start[i] });
    leadSetzen(s, p, i + 1, pakete.length, seite);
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
