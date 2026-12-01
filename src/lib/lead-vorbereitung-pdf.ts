import { jsPDF } from 'jspdf';
import { registerBau, vorbereitung, type RegisterBau, type Vorbereitung } from '@/lib/lead-vorbereitung';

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
      platz(teile.length * 5 + 1.5);
      text('', 10, false, 110); doc.text(t, RAND, y);
      text('', 10, false, 20); teile.forEach((z, i) => doc.text(z, RAND + links, y + i * 5));
      y += teile.length * 5 + 1.5;
    }
  };
  doc.setDrawColor(20); doc.setLineWidth(0.4); doc.line(RAND, y, RAND + BREITE, y); y += 6;
  zeilen(v.kurz);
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
    platz(16);
    doc.setDrawColor(200); doc.setLineWidth(0.2); doc.line(RAND, y, RAND + BREITE, y); y += 6;
    text('', 11, true); doc.text(a.titel, RAND, y); y += 6;
    zeilen(a.zeilen, 42);
    y += 1;
  }
  platz(10);
  text('', 8, false, 120);
  doc.splitTextToSize(v.quellen, BREITE).forEach((z: string) => { doc.text(z, RAND, y + 4); y += 3.8; });
  return doc;
}

/** Die Gebäude der Parzelle beim Bund; ohne Antwort bleibt die Vorbereitung trotzdem vollständig, nur ohne Register. */
export async function registerZurParzelle(egrid: string | null): Promise<RegisterBau[]> {
  if (!egrid || !/^CH[0-9A-Z]{12}$/.test(egrid)) return [];
  const q = new URLSearchParams({ layer: 'ch.bfs.gebaeude_wohnungs_register', searchField: 'egrid', searchText: egrid, contains: 'false', returnGeometry: 'false' });
  try {
    const r = await fetch(`https://api3.geo.admin.ch/rest/services/all/MapServer/find?${q}`);
    if (!r.ok) return [];
    const j = await r.json() as { results?: { attributes?: Record<string, unknown> }[] };
    return (j.results ?? []).map(x => registerBau(x.attributes ?? {}));
  } catch { return []; }
}

type LeadDaten = Parameters<typeof vorbereitung>[0];

export async function vorbereitungHerunterladen(l: LeadDaten): Promise<void> {
  const v = vorbereitung(l, await registerZurParzelle(l.egrid));
  const name = `Vorbereitung ${l.adresse ?? l.name}`.replace(/[^\p{L}\p{N} .-]+/gu, ' ').replace(/\s+/g, ' ').trim();
  vorbereitungPdf(v).save(`${name}.pdf`);
}
