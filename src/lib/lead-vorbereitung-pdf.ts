import { jsPDF } from 'jspdf';
import { registerZurParzelle, vorbereitung, type Vorbereitung } from '@/lib/lead-vorbereitung';
import type { LeadOrt } from '@/lib/lead-ort';

/**
 * Die Gesprächsvorbereitung als PDF, eine bis zwei A4-Seiten: oben die
 * Kurzfassung und die Fragen fürs Gespräch, darunter alle Angaben. Gesetzt
 * mit jsPDF, damit jede Zeile echter Text bleibt (durchsuchbar, scharf).
 */
const RAND = 18;
const BREITE = 210 - 2 * RAND;

export function vorbereitungPdf(v: Vorbereitung): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  let y = 22;
  const platz = (h: number) => { if (y + h > 280) { doc.addPage(); y = 20; } };
  const text = (t: string, groesse: number, fett = false, farbe = 20) => {
    doc.setFont('helvetica', fett ? 'bold' : 'normal'); doc.setFontSize(groesse); doc.setTextColor(farbe);
  };

  text('', 20, true); doc.text(v.titel, RAND, y); y += 7;
  text('', 10, false, 90); doc.splitTextToSize(v.untertitel, BREITE).forEach((z: string) => { doc.text(z, RAND, y); y += 4.6; });
  y += 3;

  // Die Kurzfassung: was David vor dem Anruf wissen muss, auf einen Blick.
  const zeilen = (liste: [string, string][], links = 34) => {
    for (const [t, w] of liste) {
      // Umbrechen in der Schrift, in der gesetzt wird, sonst bricht es zu früh.
      text('', 10);
      const teile = doc.splitTextToSize(w, BREITE - links) as string[];
      // Fragen aus dem Formular sind länger als die Spalte: auch der Titel bricht um, sonst lag er über der Antwort (26. Dezember).
      const titel = doc.splitTextToSize(t, links - 4) as string[];
      const hoch = Math.max(teile.length, titel.length) * 5 + 1.5;
      platz(hoch);
      text('', 10, false, 110); titel.forEach((z, i) => doc.text(z, RAND, y + i * 5));
      text('', 10, false, 20); teile.forEach((z, i) => doc.text(z, RAND + links, y + i * 5));
      y += hoch;
    }
  };
  doc.setDrawColor(20); doc.setLineWidth(0.4); doc.line(RAND, y, RAND + BREITE, y); y += 6;
  text('', 10);
  for (const z of doc.splitTextToSize(v.gemacht, BREITE) as string[]) { platz(5); doc.text(z, RAND, y); y += 5; }
  y += 2;
  zeilen(v.kurz, v.kurz.some(([t]) => t.length > 18) ? 62 : 34);
  // Der Weg zum Kataster des richtigen Kantons, als Verweis zum Antippen (26. Dezember).
  if (v.oereb?.links.length) {
    platz(24); y += 2;
    text('', 10, true); doc.text(v.oereb.titel, RAND, y); y += 5.5;
    if (v.oereb.satz) { text('', 9, false, 90); for (const z of doc.splitTextToSize(v.oereb.satz, BREITE) as string[]) { doc.text(z, RAND, y); y += 4.6; } y += 0.8; }
    let x = RAND;
    for (const [t, url] of v.oereb.links) {
      text('', 10); doc.setTextColor(23, 63, 63); doc.textWithLink(t, x, y, { url });
      const w = doc.getTextWidth(t); doc.setDrawColor(23, 63, 63); doc.setLineWidth(0.2); doc.line(x, y + 0.8, x + w, y + 0.8); x += w + 8;
    }
    y += 8;
  }
  y += 2;

  platz(14);
  text('', 12, true); doc.text('Für das Gespräch', RAND, y); y += 6;
  for (const f of v.fragen) {
    text('', 10);
    const teile = doc.splitTextToSize(f, BREITE - 6) as string[];
    platz(teile.length * 5 + 1.5);
    text('', 10); doc.text('-', RAND, y); teile.forEach((z, i) => doc.text(z, RAND + 5, y + i * 5));
    y += teile.length * 5 + 1.5;
  }
  y += 3;

  for (const a of v.abschnitte) {
    if (!a.zeilen.length) continue;
    // Eine Überschrift steht nie allein am Fuss der Seite.
    platz(24);
    doc.setDrawColor(200); doc.setLineWidth(0.2); doc.line(RAND, y, RAND + BREITE, y); y += 6;
    text('', 11, true); doc.text(a.titel, RAND, y); y += 6;
    zeilen(a.zeilen, 42);
    y += 1;
  }
  text('', 8, false, 120);
  const quellen = doc.splitTextToSize(v.quellen, BREITE) as string[];
  // Die Quellenzeile darf in den Fuss ragen; sonst stand sie allein auf einem zweiten Blatt (30. Dezember).
  if (y + quellen.length * 3.8 > 290) platz(280);
  quellen.forEach((z: string) => { doc.text(z, RAND, y + 4); y += 3.8; });
  return doc;
}

// Die Kurzfassung steht auch in der Lead-Ansicht; dafür liegt die Abfrage ohne jsPDF in lead-vorbereitung.ts.
export { registerZurParzelle };

type LeadDaten = Parameters<typeof vorbereitung>[0];

export async function vorbereitungHerunterladen(l: LeadDaten, ort: LeadOrt | null = null): Promise<void> {
  const v = vorbereitung(l, await registerZurParzelle(l.egrid), new Date(), ort);
  const name = `Vorbereitung ${l.adresse ?? l.name}`.replace(/[^\p{L}\p{N} .-]+/gu, ' ').replace(/\s+/g, ' ').trim();
  vorbereitungPdf(v).save(`${name}.pdf`);
}
