import { jsPDF } from 'jspdf';
import type { Flaeche, Punkt } from '@/lib/architekt/geometrie';
import { linieImRahmen } from '@/lib/architekt/lage';
import { HINWEIS } from '@/lib/architekt/studie';
import type { Bauprojekt, Grundriss, Haus, Raum, Seite } from '@/lib/architekt/projekt/typen';
import { platzName, wohnungPlatz } from '@/lib/architekt/projekt/aussenplatz';
import { kernRaeume, letztesGeschoss, treppenZug } from '@/lib/architekt/projekt/kern';
import { STUETZE } from '@/lib/architekt/projekt/balkonstuetzen';
import { eckstuetze, ringe } from '@/lib/architekt/projekt/raum';
import type { Variante } from '@/lib/architekt/typen';
import { FLUEGEL, profilBei, ansichtenVon as bilderVon, dachUmriss, type Ansicht, type AnsichtDachTeil } from '@/lib/architekt/projekt/ansicht';
import { hellerTon, imSchatten, kleidVon, mischTon, type Kleid, type Ton } from '@/lib/architekt/projekt/kleid';
import { zierTon } from '@/lib/architekt/projekt/zier';
import { aufbauSatz, fassadenOptionen, fassadenschnitt, kotenStapeln, schraegVon } from '@/lib/architekt/projekt/fassadenschnitt';
import { eingangPunkt } from '@/lib/architekt/projekt/eingang';
import { bodenkote, innenkette, massText, oeffnungskette } from '@/lib/architekt/projekt/masse';
import { ausstattung, wohnungMoebel } from '@/lib/architekt/projekt/moebel';
import { planfolge, plankopf, type Blatt, type BlattArt, type PlankopfFelder } from '@/lib/architekt/projekt/plankopf';
import { dachaufsicht, dachNaehte, VORDACH_DACH } from '@/lib/architekt/projekt/dach';
import { erdarbeiten, erdBeschriftung, mauerMasse } from '@/lib/architekt/projekt/gelaende-neu';
import { MAUER, mauerKoerper, mauerLinien, mauerText } from '@/lib/architekt/projekt/stuetzmauer';
import { DACHRAND } from '@/lib/architekt/projekt/hoehe';
import { achsen } from '@/lib/architekt/projekt';
import { gruppenVon } from '@/lib/architekt/projekt/sprache';
import { band } from '@/lib/architekt/projekt/garage';
import { aussentreppen } from '@/lib/architekt/projekt/weg';
import { wegBreiten, zugangSatz } from '@/lib/architekt/projekt/aussen';
import { SCHNITT_B_RAND, schnittA, schnittB, schnittmarken, type SchnittB } from '@/lib/architekt/projekt/schnitt-b';
import { garageFelder } from '@/lib/architekt/projekt/garage-teile';
import { bisBodenplatte, bodenOffen, ecken, ohneStrecken, strichVon, type Schnittbild, type Strich, type Umrissteil } from '@/lib/architekt/projekt/schnittbild';
import { raumLauf, raumstempel, textPlatz, wohnungKurz } from '@/lib/architekt/projekt/stempel';
import { DECKE_DICKE, SCHRAFFUR, WANDAUFBAUTEN, wandDicke, type WandArt } from '@/lib/architekt/projekt/wand';

/**
 * Das Planset des Bauprojekts als PDF, A3 quer, in der Reihenfolge echter
 * Pläne (plankopf.ts): Inhalt, Situation, Grundrisse von unten nach oben,
 * Dachaufsicht, Schnitte A–A und B–B, Ansichten, Fassadenschnitt, Umgebung,
 * Kennzahlen; jedes Blatt mit Plankopf und Plannummer. Gesetzt mit jsPDF,
 * jede Zeile echter Text.
 *
 * Was Aurora verlässt, heisst nicht «Auitekt» (CLAUDE.md): das Planset heisst
 * «Projektstudie», und der Satz der Studie steht auf jeder Seite.
 *
 * Die Schrift Helvetica des PDF kennt «≥» und «≤» nicht: sie werden
 * ausgeschrieben.
 */
const B = 420, H = 297, RAND = 12;
/** Millimeter je Meter auf dem Blatt, das gerade gezeichnet wird: ein runder Massstab, der das Blatt füllt (`massstabFuer`). */
let MM = 5;
/** Der grösste runde Massstab, bei dem `b` × `h` Meter auf `bx` × `hx` Millimeter passen. */
export const rundeMassstaebe = [50, 100, 200, 250, 500, 1000, 2000];
export const massstabFuer = (b: number, h: number, bx: number, hx: number, liste = rundeMassstaebe) => liste.find(m => (b * 1000) / m <= bx + 1e-6 && (h * 1000) / m <= hx + 1e-6) ?? liste[liste.length - 1];
const sauber = (s: string) => s.replace(/≥\s?/g, 'mind. ').replace(/≤\s?/g, 'höchstens ').replace(/[–—−]/g, '-').replace(/[«»]/g, '"').replace(/·/g, '·');
const de = (n: number, s = 0) => n.toLocaleString('de-CH', { minimumFractionDigits: s, maximumFractionDigits: s });

function kopf(doc: jsPDF, titel: string, unter: string, seite: number) {
  doc.setFont('helvetica', 'bold'); doc.setFontSize(14); doc.setTextColor(20);
  doc.text(sauber(titel), RAND, RAND + 4);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(90);
  doc.text(sauber(unter), RAND, RAND + 9);
  doc.setFontSize(7.5); doc.setTextColor(120);
  doc.text(sauber(`${HINWEIS} Projektstudie, Blatt ${seite}.`), RAND, H - 6);
  doc.setDrawColor(20); doc.setLineWidth(0.3); doc.line(RAND, RAND + 12, B - RAND, RAND + 12);
}

function vieleck(doc: jsPDF, punkte: Punkt[], stil: 'F' | 'S' | 'FD') {
  if (punkte.length < 3) return;
  doc.moveTo(punkte[0][0], punkte[0][1]);
  for (const p of punkte.slice(1)) doc.lineTo(p[0], p[1]);
  doc.close();
  if (stil === 'F') doc.fill(); else if (stil === 'S') doc.stroke(); else doc.fillStroke();
}

/** Eine Fläche mit ihren Löchern füllen. */
function fuellen(doc: jsPDF, f: Flaeche, P: (p: Punkt) => Punkt) {
  const ringeF = f.flatMap(v => v).filter(r => r.length > 2);
  if (!ringeF.length) return;
  for (const r of ringeF) { const [a, ...b] = r.map(P); doc.moveTo(a[0], a[1]); for (const q of b) doc.lineTo(q[0], q[1]); doc.close(); }
  doc.fillEvenOdd();
}
/** Wie weit Balkone, Sitzplätze und Dacheinschnitte über das Haus hinausreichen, Meter: davor stehen Masse, Marken und Koten. */
export function planRand(haus: Haus) {
  const r = haus.grundrisse.flatMap(g => [...(g.plaetze ?? []).map(p => p.rechteck), ...(g.garten ?? []).map(x => x.sitzplatz)]), L = haus.koerper.laenge, T = haus.koerper.tiefe;
  return { l: Math.max(0, ...r.map(q => -q.x0)), r: Math.max(0, ...r.map(q => q.x1 - L)), o: Math.max(0, ...r.map(q => -q.y0)), u: Math.max(0, ...r.map(q => q.y1 - T)) };
}

/** Zeichnet einen Grundriss im Massstab des Blatts mit der linken oberen Ecke des Hauses bei (x0, y0), Wohnseite unten. */
function grundrissZeichnen(doc: jsPDF, haus: Haus, g: Grundriss, x0: number, y0: number) {
  const P = (p: Punkt): Punkt => [x0 + p[0] * MM, y0 + p[1] * MM];
  const raeume: Raum[] = [...g.kerne.flatMap(c => kernRaeume(c)), ...g.wohnungen.flatMap(w => w.raeume), ...g.frei];
  for (const r of raeume) {
    const grau = r.flaechenart === 'VF' ? 238 : r.flaechenart === 'NNF' || r.flaechenart === 'FF' ? 245 : 255;
    doc.setFillColor(grau, grau, grau);
    for (const u of ringe(r)) vieleck(doc, u.map(P), 'F');
  }
  // Wände geschnitten wie auf der Seite und im Schnitt: leichte grau, tragende und die Aussenwand schwarz. Unter dem Schrägdach steht
  // die Fassade weiter aussen als die Räume (bauteile.ts, `dachplaeneSetzen`).
  const dach = g.dachplan;
  doc.setFillColor(150, 150, 150); fuellen(doc, g.waende, P); if (dach) for (const v of dach.grau) fuellen(doc, [v], P);
  doc.setFillColor(20, 20, 20); fuellen(doc, g.tragend, P);
  if (dach) {
    for (const v of dach.schwarz) fuellen(doc, [v], P);
    doc.setDrawColor(110); doc.setLineWidth(0.15); for (const v of dach.duenn) for (const r of v) vieleck(doc, r.map(P), 'S');
    doc.setLineDashPattern([1, 0.6], 0); for (const v of dach.darueber) for (const r of v) vieleck(doc, r.map(P), 'S'); doc.setLineDashPattern([], 0);
    doc.setDrawColor(20); doc.setLineWidth(0.3); for (const r of dach.glas) { const y = (r.y0 + r.y1) / 2; doc.line(...P([r.x0, y]), ...P([r.x1, y])); }
  } else fuellen(doc, [...g.aussen.map(v => [v[0], ...g.innen.map(q => q[0])])], P);
  // Loggien offen zur Fassade, mit Brüstung.
  doc.setDrawColor(20); doc.setLineWidth(0.35);
  for (const l of raeume.filter(r => r.art === 'loggia')) {
    const t = l.teile[0];
    doc.setFillColor(255, 255, 255);
    // Offen zu jeder Fassade, an der sie liegt (vorher immer zur Wohnseite, auch über Eck).
    const sd = l.einschnitt ? [] : l.offen ?? ['vorn'], x0 = t.x0 - (sd.includes('anfang') ? 0.4 : 0), x1 = t.x1 + (sd.includes('ende') ? 0.4 : 0), y0 = t.y0 - (sd.includes('hinten') ? 0.4 : 0), y1 = t.y1 + (sd.includes('vorn') ? 0.4 : 0);
    vieleck(doc, ([[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as Punkt[]).map(P), 'F');
    const kante: Record<Seite, [Punkt, Punkt]> = { vorn: [[x0, y1], [x1, y1]], hinten: [[x0, y0], [x1, y0]], anfang: [[x0, y0], [x0, y1]], ende: [[x1, y0], [x1, y1]] };
    const st = eckstuetze(l); if (st) { doc.setFillColor(20, 20, 20); vieleck(doc, ([[st.x0, st.y0], [st.x1, st.y0], [st.x1, st.y1], [st.x0, st.y1]] as Punkt[]).map(P), 'F'); }
    if (l.einschnitt) vieleck(doc, ([[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as Punkt[]).map(P), 'S');
    for (const s of sd) { const [a, b] = kante[s].map(P); doc.line(a[0], a[1], b[0], b[1]); }
  }
  // Balkone, Dachterrassen und Sitzplätze der Wohnungen (aussenplatz.ts).
  for (const p of [...(g.plaetze ?? []), ...(g.garten ?? []).map(x => ({ art: 'sitzplatz' as const, rechteck: x.sitzplatz, stuetzen: undefined }))]) {
    const r = p.rechteck, a = P([r.x0, r.y0]), b = P([r.x1, r.y1]);
    doc.setFillColor(248, 240, 214); doc.setLineWidth(p.art === 'sitzplatz' ? 0.12 : 0.3); doc.rect(a[0], a[1], b[0] - a[0], b[1] - a[1], 'FD');
    doc.setFillColor(20, 20, 20); for (const q of p.stuetzen ?? []) { const d = STUETZE.dick / 2, m = P([q.x - d, q.y - d]), n = P([q.x + d, q.y + d]); doc.rect(Math.min(m[0], n[0]), Math.min(m[1], n[1]), Math.abs(n[0] - m[0]), Math.abs(n[1] - m[1]), 'F'); }
    doc.setFontSize(6.5); doc.setTextColor(20); doc.text(platzName(p.art), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 0.8, { align: 'center' });
  }
  // Fenster: Leibung weiss, Glas als Linie.
  doc.setLineWidth(0.15);
  for (const r of raeume) for (const f of r.fenster) {
    if (f.dach === 'lukarne' || f.dach === 'dachfenster') continue;
    const d = f.seite === 'loggia' ? 0.12 : 0.4;
    const n: Punkt = f.seite === 'hinten' ? [0, -d] : f.seite === 'vorn' || f.seite === 'loggia' ? [0, d] : f.seite === 'anfang' ? [-d, 0] : [d, 0];
    doc.setFillColor(255, 255, 255);
    vieleck(doc, [f.a, f.b, [f.b[0] + n[0], f.b[1] + n[1]], [f.a[0] + n[0], f.a[1] + n[1]]].map(P), 'F');
    const m1 = P([f.a[0] + n[0] / 2, f.a[1] + n[1] / 2]), m2 = P([f.b[0] + n[0] / 2, f.b[1] + n[1] / 2]);
    doc.line(m1[0], m1[1], m2[0], m2[1]);
  }
  // Türen: Öffnung, Blatt, Bogen.
  for (const t of g.tueren) {
    const h = t.breite / 2, [w0, w1] = t.wand;
    const o: Punkt[] = t.achse === 'x' ? [[t.bei - h, w0], [t.bei + h, w0], [t.bei + h, w1], [t.bei - h, w1]] : [[w0, t.bei - h], [w1, t.bei - h], [w1, t.bei + h], [w0, t.bei + h]];
    doc.setFillColor(255, 255, 255); vieleck(doc, o.map(P), 'F');
    if (t.ohneBlatt) continue;
    const kante = t.auf > 0 ? w1 : w0;
    const angel: Punkt = t.achse === 'x' ? [t.bei - h, kante] : [kante, t.bei - h];
    const ende: Punkt = t.achse === 'x' ? [t.bei - h, kante + t.auf * t.breite] : [kante + t.auf * t.breite, t.bei - h];
    const A = P(angel), E = P(ende);
    doc.setLineWidth(0.2); doc.line(A[0], A[1], E[0], E[1]);
    doc.setLineWidth(0.1);
    const a0 = Math.atan2(E[1] - A[1], E[0] - A[0]), zu = t.achse === 'x' ? P([t.bei + h, kante]) : P([kante, t.bei + h]);
    const a1 = Math.atan2(zu[1] - A[1], zu[0] - A[0]);
    let d = a1 - a0; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    const rad = t.breite * MM;
    for (let i = 0; i < 8; i++) {
      const u = a0 + (d * i) / 8, v = a0 + (d * (i + 1)) / 8;
      doc.line(A[0] + rad * Math.cos(u), A[1] + rad * Math.sin(u), A[0] + rad * Math.cos(v), A[1] + rad * Math.sin(v));
    }
  }
  // Der Hauseingang mit Dreieck wie im Lageplan; die Luke in einen Estrich ohne Tür gestrichelt (estrich.ts).
  for (const e of g.eingaenge ?? []) { const { p, n } = eingangPunkt(e, haus.koerper), q = (a: number, s: number): Punkt => P([p[0] + n[0] * a - n[1] * s, p[1] + n[1] * a + n[0] * s]); doc.setFillColor(20, 20, 20); vieleck(doc, [q(0.1, 0), q(0.6, 0.3), q(0.6, -0.3)], 'F'); }
  for (const r of g.frei) if (r.luke) { const l = r.luke, a = P([l.x0, l.y0]), b = P([l.x1, l.y1]); doc.setLineDashPattern([1, 0.6], 0); doc.rect(a[0], a[1], b[0] - a[0], b[1] - a[1], 'S'); doc.setLineDashPattern([], 0); doc.setFontSize(5.5); doc.setTextColor(20); doc.text('Luke', (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 0.7, { align: 'center' }); }
  // Treppen und Lifte.
  doc.setLineWidth(0.12);
  for (const c of g.kerne) {
    for (const l of c.laeufe) {
      for (const [p, q] of l.stufen) { const a = P(p), b = P(q); doc.line(a[0], a[1], b[0], b[1]); }
    }
    const zug = treppenZug(c, letztesGeschoss(haus, g));
    for (const l of zug.linien) { const q = l.map(P); q.slice(1).forEach((b, i) => doc.line(q[i][0], q[i][1], b[0], b[1])); doc.circle(q[q.length - 1][0], q[q.length - 1][1], 0.5, 'F'); }
    if (zug.gelaender) { const [a, b] = zug.gelaender.map(P); doc.setLineWidth(0.4); doc.line(a[0], a[1], b[0], b[1]); doc.setLineWidth(0.12); }
    if (c.lift) {
      const t = c.lift.teile[0], a = P([t.x0, t.y0]), b = P([t.x1, t.y1]);
      doc.line(a[0], a[1], b[0], b[1]); doc.line(a[0], b[1], b[0], a[1]);
    }
  }
  // Küchenzeile und Sanitärapparate, dieselbe Lage wie im Grundriss der Seite.
  doc.setLineWidth(0.12);
  for (const r of raeume) for (const x of ausstattung(r, g.tueren)) { const a = P([x.r.x0, x.r.y0]), b = P([x.r.x1, x.r.y1]); doc.rect(a[0], a[1], b[0] - a[0], b[1] - a[1], 'S'); }
  // Möbel dünn.
  doc.setDrawColor(90); doc.setLineWidth(0.08);
  for (const w of g.wohnungen) for (const m of wohnungMoebel(w)) for (const x of m.moebel) { const a = P([x.r.x0, x.r.y0]), b = P([x.r.x1, x.r.y1]); doc.rect(a[0], a[1], b[0] - a[0], b[1] - a[1], 'S'); }
  doc.setDrawColor(20);
  // Raumstempel: Nummer, Name, Fläche mit zwei Stellen, FF und RH (stempel.ts).
  const hoehe = g.geschoss.bis - g.geschoss.von;
  const stempel = new Map<Raum, ReturnType<typeof raumstempel>>();
  for (const w of g.wohnungen) w.raeume.forEach((r, i) => stempel.set(r, raumstempel(r, wohnungKurz(w.nr), raumLauf(w, i), hoehe, g.dachraum)));
  g.kerne.flatMap(c => kernRaeume(c)).forEach((r, i) => stempel.set(r, raumstempel(r, 'TH', i + 1, hoehe, g.dachraum)));
  // Jede Zeile auf weissem Saum: über Möbeln und Stufen war sie nicht zu lesen.
  const zeile = (t: string, x: number, y: number) => {
    const farbe = doc.getTextColor();
    doc.setDrawColor(255); doc.setLineWidth(0.7); doc.setLineJoin('round');
    doc.text(t, x, y, { align: 'center', renderingMode: 'stroke' });
    doc.setTextColor(farbe); doc.setDrawColor(20); doc.setLineJoin('miter');
    doc.text(t, x, y, { align: 'center', renderingMode: 'fill' });
  };
  doc.setTextColor(20);
  for (const r of raeume) {
    if (r.art === 'schacht' || r.art === 'technik' || r.art === 'lift' || (r.art === 'loggia' && r.m2 < 3)) continue;
    // Im Treppenhaus auf dem Vorplatz, nicht auf den Stufen, wie auf der Seite.
    const { m: ort, breite } = textPlatz(r.art === 'treppenhaus' ? { teile: [r.teile[1] ?? { ...r.teile[0], y0: r.teile[0].y1 - 1.6 }] } : r, 26 / MM, (r.art === 'wohnen' ? 7.5 : 3) / MM, 5 / MM), m = P(ort), breiteMm = breite * MM;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(6.5);
    const name = r.name === 'Wohnen/Essen/Küche' && breiteMm < 22 ? 'Wohnen' : r.name;
    if (doc.getTextWidth(name) < breiteMm - 1) zeile(sauber(name), m[0], m[1] - 0.6);
    const st = stempel.get(r);
    doc.setTextColor(90);
    zeile(st ? st.flaeche : `${de(r.m2, 2)} m²`, m[0], m[1] + 2.4);
    if (st) {
      doc.setFontSize(5);
      // Unter der Schräge von der Abseite bis zum First; im Dacheinschnitt ist keine Decke.
      const z = `${st.nr} · ${r.einschnitt ? 'offen' : `${st.ff != null ? `FF ${de(st.ff, 2)} · ` : ''}RH ${de(st.rh, 2)}${st.rhBis != null ? ` bis ${de(st.rhBis, 2)}` : ''}`}${st.ok === false ? ' · FF < 10 %' : ''}`;
      if (doc.getTextWidth(z) < breiteMm - 1) { if (st.ok === false) doc.setTextColor(190, 30, 30); zeile(z, m[0], m[1] + 4.6); }
    }
    doc.setTextColor(20);
  }
  for (const w of g.wohnungen) {
    const wek = w.raeume.find(r => r.art === 'wohnen');
    if (!wek) continue;
    const m = P(textPlatz(wek, 26 / MM, 7.5 / MM, 5 / MM).m);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5);
    zeile(`${w.nr} · ${de(w.zimmer, 1)} Zi`, m[0], m[1] - 4.5);
  }
  // Masse aussen: Länge und Tiefe.
  doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setLineWidth(0.15);
  const L = haus.koerper.laenge, T = haus.koerper.tiefe;
  const rand = planRand(haus), yM = y0 - rand.o * MM - 5;
  doc.line(x0, yM, x0 + L * MM, yM);
  doc.text(`${de(L, 2)} m`, x0 + (L * MM) / 2, yM - 1.2, { align: 'center' });
  const xM = x0 - rand.l * MM - 5;
  doc.line(xM, y0, xM, y0 + T * MM);
  doc.text(`${de(T, 2)} m`, xM - 1.2, y0 + (T * MM) / 2, { align: 'right' });
  // Vor der Wohnseite: Öffnungskette und Innenkette, Masse im Format «2.49⁵» (Helvetica kennt die hochgestellte 5 nicht: «5» klein).
  const ketten: [number[], number][] = [[oeffnungskette(g, 'vorn', haus), 6], [innenkette(g, 'x', g.band.y1 - 1, haus), 13]];
  for (const [pk, ab] of ketten) {
    const yk = y0 + (T + rand.u) * MM + ab;
    doc.setLineWidth(0.12); doc.line(x0 + pk[0] * MM, yk, x0 + pk[pk.length - 1] * MM, yk);
    pk.forEach((q, i) => {
      doc.line(x0 + q * MM - 0.6, yk + 0.6, x0 + q * MM + 0.6, yk - 0.6);
      if (i === 0) return;
      const t = massText(q - pk[i - 1]), halb = t.endsWith('⁵'), haupt = halb ? t.slice(0, -1) : t;
      doc.setFontSize(5.5);
      const xm = x0 + ((q + pk[i - 1]) / 2) * MM;
      if (doc.getTextWidth(t) > (q - pk[i - 1]) * MM - 0.5) return;
      doc.text(haupt, xm, yk - 0.8, { align: 'center' });
      if (halb) { doc.setFontSize(3.5); doc.text('5', xm + doc.getStringUnitWidth(haupt) * 5.5 / 2 * 0.3528 + 0.2, yk - 2); }
    });
  }
}

function nordpfeil(doc: jsPDF, haus: Haus, x: number, y: number) {
  const vorn = haus.vorn;
  // Norden im Achssystem: x entlang (vorn + 90°), y entlang vorn; im Blatt y nach unten wie im Plan.
  const nx = Math.sin(vorn + Math.PI / 2), ny = Math.sin(vorn);
  const w = Math.atan2(ny, nx);
  const p = (r: number, a: number): Punkt => [x + r * Math.cos(w + a), y + r * Math.sin(w + a)];
  doc.setDrawColor(20); doc.setLineWidth(0.25); doc.circle(x, y, 6, 'S');
  doc.setFillColor(20, 20, 20);
  vieleck(doc, [p(5.5, 0), p(3.5, 2.6), p(1.5, Math.PI), p(3.5, -2.6)], 'F');
  doc.setFontSize(8); doc.text('N', x, y + 10, { align: 'center' });
}

function massstab(doc: jsPDF, x: number, y: number) {
  doc.setLineWidth(0.25);
  for (let i = 0; i < 4; i++) {
    doc.setFillColor(i % 2 ? 255 : 20, i % 2 ? 255 : 20, i % 2 ? 255 : 20);
    doc.rect(x + i * 2.5 * MM, y, 2.5 * MM, 1.5, 'FD');
  }
  doc.setFontSize(7); doc.setTextColor(20);
  doc.text('0', x, y + 5, { align: 'center' }); doc.text('5', x + 5 * MM, y + 5, { align: 'center' }); doc.text('10 m', x + 10 * MM, y + 5, { align: 'center' });
  doc.text(`Massstab 1:${Math.round(1000 / MM)} (auf A3 gedruckt)`, x + 10 * MM + 8, y + 1.5);
}

/** Der Plankopf unten rechts (plankopf.ts): feste Felder wie in der Baueingabe, Bauherrschaft leer. */
function plankopfZeichnen(doc: jsPDF, k: PlankopfFelder) {
  const w = 128, h = 30, x = B - RAND - w, y = H - RAND - h;
  doc.setDrawColor(20); doc.setLineWidth(0.25); doc.setFillColor(255, 255, 255);
  doc.rect(x, y, w, h, 'FD');
  doc.line(x, y + 8, x + w, y + 8); doc.line(x, y + 16, x + w, y + 16); doc.line(x, y + 23, x + w, y + 23);
  doc.line(x + 64, y + 16, x + 64, y + h); doc.line(x + 96, y + 23, x + 96, y + h);
  const feld = (t: string, wert: string, fx: number, fy: number, fett = false, max = 60) => {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(5.5); doc.setTextColor(110); doc.text(sauber(t), fx + 1.2, fy + 2.4);
    doc.setFont('helvetica', fett ? 'bold' : 'normal'); doc.setFontSize(7.5); doc.setTextColor(20);
    doc.text((doc.splitTextToSize(sauber(wert), max) as string[])[0] ?? '', fx + 1.2, fy + 6);
  };
  feld('Objekt', k.objekt, x, y, true, w - 3);
  feld('Planinhalt', k.inhalt, x, y + 8, true, w - 3);
  feld('Phase', k.phase, x, y + 16, false, 62); feld('Höhenbezug', k.hoehe, x + 64, y + 16, false, 62);
  feld('Plan-Nr.', k.nr, x, y + 23, true, 62); feld('Massstab · Format', `${k.massstab} · ${k.format}`, x + 64, y + 23, false, 31); feld('Datum', k.datum, x + 96, y + 23, false, 31);
  // Kataster und leere Felder für Bauherrschaft und Unterschrift darüber, wie im Baueingabeplan.
  doc.rect(x, y - 8, w, 8, 'S'); doc.line(x + 64, y - 8, x + 64, y);
  feld('Kataster', k.kataster, x, y - 8, false, 62); feld('Bauherrschaft', k.bauherrschaft, x + 64, y - 8, false, 62);
}

/** Schraffur eines Rechtecks (mm) nach Baustoff, ohne Muster im PDF: Linien von Hand, auf das Rechteck geschnitten. */
function schraffieren(doc: jsPDF, x: number, y: number, w: number, h: number, muster: string) {
  doc.setLineWidth(0.08); doc.setDrawColor(60);
  const diag = (abstand: number, richtung: 1 | -1) => {
    for (let c = -h; c < w + h; c += abstand) {
      // Linie y' = richtung·(x' − c) im Rechteck [0,w]×[0,h].
      const pts: [number, number][] = [];
      for (const xx of [0, w]) { const yy = richtung * (xx - c); if (yy >= 0 && yy <= h) pts.push([xx, yy]); }
      for (const yy of [0, h]) { const xx = c + yy / richtung; if (xx >= 0 && xx <= w) pts.push([xx, yy]); }
      if (pts.length >= 2) doc.line(x + pts[0][0], y + pts[0][1], x + pts[1][0], y + pts[1][1]);
    }
  };
  if (muster === 'kreuz') { diag(2, 1); diag(2, -1); }
  else if (muster === 'diagonale') diag(1.5, 1);
  else if (muster === 'erde') diag(3, 1);
  else if (muster === 'welle') { for (let yy = 1; yy < h; yy += 2) for (let xx = 0; xx + 1 <= w; xx += 1) doc.line(x + xx, y + yy + (Math.round(xx) % 2 ? 0.5 : -0.5), x + xx + 1, y + yy + (Math.round(xx) % 2 ? -0.5 : 0.5)); }
  else if (muster === 'punkte') { for (let yy = 0.8; yy < h; yy += 1.5) for (let xx = 0.8; xx < w; xx += 1.5) doc.circle(x + xx, y + yy, 0.12, 'F'); }
  else if (muster === 'voll') { doc.setFillColor(150, 150, 150); doc.rect(x, y, w, h, 'F'); }
}

/** Das Planset in der Reihenfolge echter Pläne (plankopf.ts, `planfolge`): je Blatt Kopf, Zeichnung, Plankopf. */
export function planset(p: Bauprojekt, v: Variante, name: string, datum = new Date()): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a3', orientation: 'landscape' });
  const titel = name.replace(/Auitekt/g, 'Projektstudie');
  const blaetter = planfolge(p).map(b => ({ ...b, massstab: blattMassstab(b, p, v) }));
  const h0 = p.haeuser[0];
  // Jedes Haus hat seinen eigenen Boden: der Höhenbezug im Plankopf ist der des gezeichneten Hauses.
  const koteVon = (h: Haus) => (h.koerper.kote == null ? null : h.koerper.kote + (h.koerper.geschosse.find(g => g.name === 'Erdgeschoss')?.von ?? 0));
  blaetter.forEach((bl, nr) => {
    if (nr > 0) doc.addPage('a3', 'landscape');
    const haus = bl.haus != null ? p.haeuser[bl.haus] : h0;
    MM = 1000 / (Number(/^1:(\d+)$/.exec(bl.massstab)?.[1]) || 200);
    kopf(doc, `${titel} · ${bl.inhalt}`, `Variante "${v.titel}" · ${p.wohnungen.length} Wohnungen · ${de(p.flaechen.HNF)} m² HNF nach SIA 416 · ${bl.massstab}`, nr + 1);
    plankopfZeichnen(doc, plankopf(bl, titel, koteVon(haus), v.parzellen, datum));
    const zeichnen = SEITEN[bl.art];
    zeichnen(doc, { p, v, bl, haus, blaetter });
  });
  return doc;
}

/** Platz für die Zeichnung: Lageplan links vom Plankopf, Grundriss und Schnitt über ihm, Meter und Millimeter. */
const LAGE_FELD = { b: B - 2 * RAND - 134, h: H - 2 * RAND - 32 }, PLAN_FELD = { b: B - 2 * RAND - 20, h: 158 }, SCHNITT_FELD = { b: B - 2 * RAND, h: 224 };
/** Hinweise zum Schnitt: links die Höhenkette, rechts die Koten, Millimeter. */
const SCHNITT_RAND = { links: 16, rechts: 74 };
const hoeheSchnitt = (s: SchnittB) => (s.dach ? s.dach.first : s.geschosse[s.geschosse.length - 1].bis + s.decke) - Math.min(...s.geschosse.map(g => g.von), ...s.bild.teile.flatMap(t => [t.u0, t.u1]), ...(s.gelaende?.neu ?? []).map(q => q[1])) + 1.4;
/** Schnitt A–A des Plansets, wo die Marke im Grundriss steht; B–B durch die Treppe. */
const schnittVon = (bl: Blatt, p: Bauprojekt, haus: Haus, v: Variante) => (bl.schnitt === 'A' ? schnittA(haus, v.ort?.gelaende, p.haeuser) : schnittB(haus, v.ort?.gelaende, undefined, p.haeuser));
const rahmenVon = (v: Variante) => { const alle = v.baufeld.grundstueck.flatMap(vv => vv[0]), xs = alle.map(q => q[0]), ys = alle.map(q => q[1]); return [Math.min(...xs) - 6, Math.max(...xs) + 6, Math.min(...ys) - 6, Math.max(...ys) + 6]; };

/** Der Massstab eines Blatts: rund und so gross, wie das Blatt es zulässt (Abnahme 24. Dezember: «klein auf fast leeren Blättern»). */
export function blattMassstab(bl: Blatt, p: Bauprojekt, v: Variante): string {
  const haus = p.haeuser[bl.haus ?? 0], k = haus.koerper;
  if (bl.art === 'situation' || bl.art === 'umgebung') { const [x0, x1, y0, y1] = rahmenVon(v); return `1:${massstabFuer(x1 - x0, y1 - y0, LAGE_FELD.b, LAGE_FELD.h)}`; }
  if (bl.art === 'dach') { const r = dachRahmen(p, haus); return `1:${massstabFuer(r.x1 - r.x0, r.y1 - r.y0, PLAN_FELD.b, PLAN_FELD.h)}`; }
  if (bl.art === 'grundriss') { const r = planRand(haus); return `1:${massstabFuer(k.laenge + r.l + r.r, k.tiefe + r.o + r.u, PLAN_FELD.b, 172)}`; }
  if (bl.art === 'schnitt') { const s = schnittVon(bl, p, haus, v); return s ? `1:${massstabFuer(s.t1 - s.t0 + 2 * SCHNITT_B_RAND, hoeheSchnitt(s), SCHNITT_FELD.b - SCHNITT_RAND.links - SCHNITT_RAND.rechts, SCHNITT_FELD.h)}` : bl.massstab; }
  if (bl.art === 'ansicht') return `1:${ansichtMassstab(ansichtenVon(p, haus, v))}`;
  if (bl.art === 'detail') { const d = detailVon(p, haus, v); return `1:${massstabFuer(d.breite, d.hoehe, DETAIL_FELD.b, DETAIL_FELD.h, [10, 20, 25, 50])}`; }
  return bl.massstab;
}

interface Kontext { p: Bauprojekt; v: Variante; bl: Blatt; haus: Haus; blaetter: Blatt[] }
const OBEN = RAND + 18;

/** Grundlinie der letzten Zeile unter dem Lageplan: darunter steht die Fusszeile. */
const LEGENDE_UNTEN = H - RAND - 3;
/**
 * Die Legende unter dem Lageplan endet immer über der Fusszeile (elfte Abnahme: ein langer Satz zur Parkierung lief hinein): zuerst kleinere Schrift bis
 * 6.5 pt, dann beginnt sie höher, weiss unterlegt.
 */
export function legendeLage(text: string, zeilenBei: (text: string, groesse: number) => string[]): { zeilen: string[]; groesse: number; zeile: number; y: number } {
  const oben = H - RAND - 16;
  for (const groesse of [8, 7.5, 7, 6.5]) {
    const zeilen = zeilenBei(text, groesse), zeile = 0.45 * groesse, y = Math.min(oben, LEGENDE_UNTEN - (zeilen.length - 1) * zeile);
    if (y === oben || groesse === 6.5) return { zeilen, groesse, zeile, y };
  }
  return { zeilen: [], groesse: 8, zeile: 3.6, y: oben };
}

/** Situation und Umgebung: Grundstück, Baufeld, Häuser; in der Umgebung dazu Sitzplätze, Gärten und Eingänge. */
function lageplan(doc: jsPDF, { p, v }: Kontext, umgebung: boolean) {
  const [mx0, mx1, my0, my1] = rahmenVon(v), s = MM;
  const box = { x: RAND + Math.max(0, (LAGE_FELD.b - (mx1 - mx0) * s) / 2), y: OBEN };
  const Q = (q: Punkt): Punkt => [box.x + (q[0] - mx0) * s, box.y + (my1 - q[1]) * s];
  doc.setDrawColor(20); doc.setLineWidth(0.3); doc.setLineDashPattern([3, 1, 0.5, 1], 0);
  for (const vv of v.baufeld.grundstueck) vieleck(doc, vv[0].map(Q), 'S');
  doc.setLineDashPattern([], 0);
  if (!umgebung) { doc.setLineWidth(0.15); doc.setDrawColor(120); for (const vv of v.baufeld.flaeche) vieleck(doc, vv[0].map(Q), 'S'); }
  // Abstandslinien von Wald und Gewässer, wo sie dem Baufeld etwas wegnehmen, bis an den Rand des Ausschnitts.
  const linien = v.baufeld.abstandslinien ?? [];
  doc.setLineWidth(0.3); doc.setDrawColor(24, 112, 62); doc.setLineDashPattern([4, 1.5], 0);
  for (const q of linien) for (const l of q.linien.flatMap(l => linieImRahmen(l, [mx0, my0, mx1, my1]))) l.slice(1).forEach((b, i) => doc.line(...Q(l[i]), ...Q(b)));
  doc.setLineDashPattern([], 0); doc.setDrawColor(20);
  // Wege zu jeder Haustür in ihrer Breite, Zufahrt, Parkfelder und Tiefgarage (garage.ts): auf beiden Blättern dieselben.
  const g = p.garage;
  doc.setFillColor(205, 205, 205);
  for (const e of p.aussen?.eingaenge ?? []) for (const vv of [...(e.weg ? band(e.weg, e.breite) : []), ...e.vorplatz]) vieleck(doc, vv[0].map(Q), 'F');
  // Aussentreppen wie im Lageplan der Seite: Stufen quer zum Weg; ihre Zahl steht nach den Häusern.
  const treppen = (p.aussen?.eingaenge ?? []).flatMap(aussentreppen);
  doc.setDrawColor(60); doc.setLineWidth(0.12);
  for (const t of treppen) for (const [a, b] of t.striche) doc.line(...Q(a), ...Q(b));
  doc.setFillColor(222, 222, 222);
  for (const f of g?.zufahrt ?? []) vieleck(doc, f.map(Q), 'F');
  doc.setDrawColor(20); doc.setLineWidth(0.2); doc.setFillColor(255, 255, 255);
  for (const f of g?.felder ?? []) vieleck(doc, f.map(Q), 'FD');
  // Stützmauern wie im Lageplan der Seite; ihre Höhe steht nach den Häusern, sonst läge sie darunter.
  const mauern = mauerLinien(v.koerper[0]).map(w => ({ hoehe: w.hoehe, q: w.linie.map(Q) }));
  doc.setDrawColor(20); doc.setLineWidth(Math.max(0.5, 0.25 * MM));
  for (const { q } of mauern) q.slice(1).forEach((b, i) => doc.line(...q[i], ...b));
  doc.setLineWidth(0.2);
  if (g?.umriss.length) {
    doc.setLineWidth(0.35); doc.setLineDashPattern([2.5, 1.5], 0); vieleck(doc, g.umriss.map(Q), 'S'); doc.setLineDashPattern([], 0); if (g.rampe.ring) { doc.setFillColor(150, 150, 150); vieleck(doc, g.rampe.ring.map(Q), 'FD'); }
  }
  if (umgebung && p.aussen) {
    doc.setFillColor(214, 236, 220);
    for (const g of p.aussen.gaerten) for (const vv of g.garten) vieleck(doc, vv[0].map(Q), 'F');
    doc.setFillColor(235, 235, 235);
    for (const g of p.aussen.gaerten) for (const vv of g.sitzplatz) vieleck(doc, vv[0].map(Q), 'F');
  }
  doc.setFillColor(30, 30, 30);
  for (const k of v.koerper) vieleck(doc, k.geschosse.find(g => g.art === 'voll')!.umriss.map(Q), 'F');
  // Der Pfeil steht vor der Haustür auf dem Vorplatz und zeigt hinein, neben dem Haus statt halb darunter (achte Abnahme).
  const pfeile = (p.aussen?.eingaenge ?? []).map(e => { const v0 = e.vorplatz[0][0], m: Punkt = [(v0[0][0] + v0[2][0]) / 2, (v0[0][1] + v0[2][1]) / 2], [tx, ty] = Q(e.tuer), [mx, my] = Q(m), l = Math.hypot(tx - mx, ty - my) || 1, d: Punkt = [(tx - mx) / l, (ty - my) / l], spitze: Punkt = [tx - d[0] * 0.35, ty - d[1] * 0.35]; return { spitze, d, m: [spitze[0] - d[0] * 1.4, spitze[1] - d[1] * 1.4] as Punkt }; });
  doc.setDrawColor(255); doc.setLineWidth(0.25); doc.setFillColor(20, 20, 20);
  for (const { spitze: s0, d } of pfeile) vieleck(doc, [s0, [s0[0] - d[0] * 2.7 - d[1] * 1.45, s0[1] - d[1] * 2.7 + d[0] * 1.45], [s0[0] - d[0] * 2.7 + d[1] * 1.45, s0[1] - d[1] * 2.7 - d[0] * 1.45]], 'FD');
  doc.setDrawColor(20); doc.setLineWidth(0.2);
  if (g?.umriss.length) {
    // Nach den Häusern geschrieben, weiss unterlegt: neben einem langen Haus lag die Schrift darunter (Bülach, 26. Dezember).
    const m = Q([g.umriss.reduce((x, q) => x + q[0], 0) / g.umriss.length, g.umriss.reduce((x, q) => x + q[1], 0) / g.umriss.length]), text = sauber(`Tiefgarage, ${g.unterirdisch} Plätze`);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(60);
    weissUnter(doc, [text], m[0] - doc.getTextWidth(text) / 2, m[1], 3);
  }
  doc.setFont('helvetica', 'normal'); doc.setFontSize(6.5); doc.setTextColor(20);
  const stufen = treppen.map(t => { const [x, y] = Q(t.mitte), text = `${t.stufen} Stufen`; return { x: x + 0.9 * s + 1, y: y + 0.8, text }; });
  for (const t of stufen) weissUnter(doc, [t.text], t.x, t.y, 2.7);
  for (const { q, hoehe } of mauern) if (hoehe >= MAUER.schrift) {
    // Nicht auf dem Pfeil eines Eingangs: dann an einem anderen Punkt der Mauer oder links davon; geht beides nicht, nennt die Legende das grösste.
    const b = doc.getTextWidth(mauerText(hoehe)), tueren = pfeile.map(q => q.m), frei = (x: number, y: number) => tueren.every(t => t[0] < x - 3 || t[0] > x + b + 3 || Math.abs(t[1] - y) > 4) && stufen.every(t => t.x > x + b + 1 || t.x + doc.getTextWidth(t.text) < x - 1 || Math.abs(t.y - y) > 3);
    const ort = [q[Math.floor(q.length / 2)], ...q].flatMap(m => [[m[0] + 1.6, m[1] + 0.8], [m[0] - 1.6 - b, m[1] + 0.8]]).find(([x, y]) => frei(x, y));
    if (ort) weissUnter(doc, [mauerText(hoehe)], ort[0], ort[1], 2.7);
  }
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(60);
  const text = `${umgebung
    ? `Umgebung: Gärten grün, Sitzplätze grau. Frei für Spiel und Erholung ${de(p.aussen?.frei.m2 ?? 0)} m².`
    : `Situation: Grundstück ${de(v.grundstueckM2)} m² (Kat.-Nr. ${v.parzellen.join(', ')}), Parzellengrenze strichpunktiert, Baufeld grau, Häuser schwarz${linien.map(q => `, ${q.name} grün gestrichelt`).join('')}.`} Hauseingang mit Dreieck, ${wegBreiten(p.aussen?.eingaenge ?? [])}${treppen.length ? ', Aussentreppen als Stufen' : ''}${mauern.length ? '; Stützmauern als kräftige Linie, mit der grössten Höhe ab 0.50 m' : ''}; ${g ? `Parkierung: ${g.satz}` : ''} ${zugangSatz(p.aussen?.eingaenge ?? [])} Norden oben.`;
  const l = legendeLage(sauber(text), (t, groesse) => { doc.setFontSize(groesse); return doc.splitTextToSize(t, LAGE_FELD.b) as string[]; });
  doc.setFontSize(l.groesse); weissUnter(doc, l.zeilen, RAND, l.y, l.zeile);
  massstab(doc, B - RAND - 122, OBEN + 4);
}

function grundrissSeite(doc: jsPDF, { p, bl, haus }: Kontext) {
  const g = haus.grundrisse[bl.geschoss!];
  const L = haus.koerper.laenge, T = haus.koerper.tiefe;
  const rand = planRand(haus), x0 = Math.max(RAND + 16 + rand.l * MM, (B - L * MM) / 2), y0 = OBEN + 16 + rand.o * MM, unten = y0 + (T + rand.u) * MM;
  grundrissZeichnen(doc, haus, g, x0, y0);
  // Schnittmarken, auf jedem Geschoss gleich.
  doc.setDrawColor(20); doc.setLineWidth(0.25);
  for (const m of schnittmarken(haus, bl.haus === 0)) {
    // Marken ausserhalb der Massketten, der Pfeil in Blickrichtung.
    const xm = x0 + m.x * MM, s = m.blick, enden = [y0 - rand.o * MM - 14, unten + 18.5];
    // Kein Strich durch Räume und Zahlen: nur ein kurzes Stück zum Haus hin.
    doc.setLineDashPattern([], 0); doc.line(xm, enden[0], xm, enden[0] + 4.6); doc.line(xm, enden[1], xm, enden[1] - 4.6);
    for (const ym of enden) { doc.setFillColor(255, 255, 255); doc.circle(xm, ym, 2.4, 'FD'); doc.setFontSize(7); doc.setFont('helvetica', 'bold'); doc.setTextColor(20); doc.text(m.buchstabe, xm, ym + 1, { align: 'center' }); doc.line(xm + s * 2.4, ym, xm + s * 6, ym); doc.setFillColor(20, 20, 20); vieleck(doc, [[xm + s * 6, ym - 1], [xm + s * 7.5, ym], [xm + s * 6, ym + 1]], 'FD'); }
  }
  nordpfeil(doc, haus, B - RAND - 140, H - RAND - 20);
  massstab(doc, RAND, H - 20);
  const bk = bodenkote(g, haus);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(20);
  const rh = g.dachraum ? `RH ${de(g.dachraum.lichtRand, 2)} bis ${de(g.dachraum.lichtFirst, 2)} m` : `RH ${de(g.geschoss.bis - g.geschoss.von - DECKE_DICKE, 2)} m`;
  doc.text(sauber(`${bk.fb}${bk.absolut ? ` = ${bk.absolut}` : ''} · ${rh}`), x0, unten + 26);
  let yl = unten + 31;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5);
  for (const w of g.wohnungen) {
    if (yl > H - 24) break;
    doc.text(sauber(`${w.nr}: ${de(w.zimmer, 1)} Zimmer, HNF ${de(w.hnf, 1)} m², NNF ${de(w.nnf, 1)} m²${w.aussenplatz ? `, ${wohnungPlatz(w)} ${de(w.balkon, 1)} m²` : ''}, Fenster nach ${w.ausrichtung.join(' ')}`), x0, yl); yl += 3.8;
  }
  void p;
}

function dachSeite(doc: jsPDF, { p, haus }: Kontext) {
  // Zusammengebaute Häuser haben ein Dach: gezeichnet wird das Gebäude aus dem Dachmodell der Ansichten (dach.ts).
  const { gruppe, modell, dachrand } = dachaufsicht(p, haus), { quer, x0: gx, y0: gy, x1, y1 } = dachRahmen(p, haus);
  const x0 = Math.max(RAND + 16, (B - (x1 - gx) * MM) / 2), yo = OBEN + 12, P = (q: Punkt): Punkt => [x0 + (q[0] - gx) * MM, yo + (q[1] - gy) * MM];
  const schraeg = gruppe.filter(h => h.gestalt && h.gestalt.dach !== 'flach');
  doc.setLineJoin('round'); doc.setDrawColor(20);
  gruppe.forEach(h => {
    const Q = (q: Punkt) => P(quer(achsen(h.koerper).inLandesnetz(q))), voll = h.grundrisse.filter(g => g.geschoss.art === 'voll').sort((a, b) => b.geschoss.bis - a.geschoss.bis)[0], oben = h.grundrisse.find(g => g.geschoss.art === 'attika');
    doc.setLineWidth(0.5); doc.setFillColor(255, 255, 255);
    for (const vv of voll.aussen) vieleck(doc, vv[0].map(Q), 'FD');
    if (schraeg.includes(h)) return;
    const L = h.koerper.laenge, T = h.koerper.tiefe; doc.setLineWidth(0.15); vieleck(doc, ([[0.3, 0.3], [L - 0.3, 0.3], [L - 0.3, T - 0.3], [0.3, T - 0.3]] as Punkt[]).map(Q), 'S');
    if (oben) { doc.setFillColor(225, 225, 225); for (const vv of oben.aussen) vieleck(doc, vv[0].map(Q), 'FD'); const m = Q([L / 2, T / 2]); doc.setFontSize(7.5); doc.setTextColor(20); doc.text('Attika, Dach begrünt', m[0], m[1], { align: 'center' }); }
  });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(20);
  const yt = P([0, y1])[1] + 9;
  if (modell) {
    const m = modell;
    for (const t of m.teile.filter(t => t.normale[2] > 0.05 || t.art === 'einschnitt').filter(t => t.in == null)) { const kleid = kleidVon(gruppe[t.haus]), ton = dachFarbe({ art: t.art, kleid, ...(t.quer ? { quer: true as const } : {}) }), ziegel = t.art === 'ziegel' || (t.quer && t.art === 'lukarneDach'); doc.setLineWidth(ziegel ? 0.3 : 0.15); doc.setFillColor(...(ziegel ? hellerTon(ton, 0.5) : ton)); vieleck(doc, t.punkte.map(q => P(quer([q[0], q[1]]))), 'FD'); }
    // Wo das Dach über beide Hälften in einer Ebene durchläuft, steht kein Strich; die Aufbauten daneben reichen nie bis dorthin.
    for (const n of dachNaehte(m.teile)) { const [a, b] = n.kante.map(q => P(quer([q[0], q[1]]))); doc.setDrawColor(...hellerTon(dachFarbe({ art: 'ziegel', kleid: kleidVon(gruppe[m.teile[n.teil].haus]) }), 0.5)); doc.setLineWidth(0.45); doc.line(a[0], a[1], b[0], b[1]); doc.setDrawColor(20); }
    const rel = (z: number) => `${z >= 0 ? '+' : '-'}${Math.abs(z).toFixed(2)}`;
    m.fluegel.forEach((f, i) => { const g = gruppe[f.haeuser[0]].gestalt!; doc.text(sauber(`${m.fluegel.length > 1 ? `${f.haeuser.map(k => gruppe[k].name).join(' und ')}: ` : ''}${f.art === 'walm' ? 'Walmdach' : 'Satteldach'} ${g.neigung}°, Traufe ${rel(f.traufe)}, First ${rel(f.first)}, Vorstand ${VORDACH_DACH.toFixed(2)} m`), x0, yt + i * 4); });
  } else doc.text(sauber(`Flachdach extensiv begrünt, Dachrand 0.30 m. OK Dachrand +${dachrand.toFixed(2)}.`), x0, yt);
  nordpfeil(doc, haus, B - RAND - 140, H - RAND - 20);
  massstab(doc, RAND, H - 20);
}
/** Das ganze Gebäude im Achssystem seines ersten Hauses, mit dem Dachvorstand. */
function dachRahmen(p: Bauprojekt, haus: Haus) {
  const { ex, ey } = achsen(haus.koerper), m = haus.koerper.mitte, quer = (q: Punkt): Punkt => [(q[0] - m[0]) * ex[0] + (q[1] - m[1]) * ex[1], (q[0] - m[0]) * ey[0] + (q[1] - m[1]) * ey[1]];
  const e = gruppenVon(p.haeuser)[p.haeuser.indexOf(haus)].flatMap(i => p.haeuser[i].koerper.geschosse.find(g => g.art === 'voll')!.umriss.map(quer)), xs = e.map(q => q[0]), ys = e.map(q => q[1]), v = VORDACH_DACH;
  return { quer, x0: Math.min(...xs) - v, x1: Math.max(...xs) + v, y0: Math.min(...ys) - v, y1: Math.max(...ys) + v };
}

/** Schräge Linien im Erdreich unter dem Gelände `z(t)` bis `tief`, 45°. */
function erdreich(doc: jsPDF, X: (t: number) => number, Z: (z: number) => number, linie: [number, number][], tief: number) {
  const zBei = (t: number) => { const i = Math.max(1, linie.findIndex(q => q[0] >= t)), [p, q] = [linie[i - 1], linie[i]]; return p[1] + ((q[1] - p[1]) * (t - p[0])) / (q[0] - p[0] || 1); };
  const t0 = linie[0][0], t1 = linie[linie.length - 1][0], hoch = Math.max(...linie.map(q => q[1])) - tief;
  doc.setDrawColor(130); doc.setLineWidth(0.08);
  for (let c = t0 - hoch; c < t1; c += 3 / MM) {
    // Von unten links nach oben rechts, so weit die Linie im Erdreich liegt.
    let von: number | null = null;
    for (let u = 0; u <= hoch + 0.05; u += 0.05) {
      const t = c + u, drin = t >= t0 && t <= t1 && tief + u <= zBei(Math.min(t1, Math.max(t0, t)));
      if (drin && von == null) von = u;
      if (von != null && (!drin || u + 0.05 > hoch + 0.05)) { doc.line(X(c + von), Z(tief + von), X(t), Z(tief + u)); von = null; }
    }
  }
}

/**
 * Ein geschnittenes Haus wie auf der Seite (SchnittBild.tsx), aus demselben Schnitt der Bauteile: dahinter dünn, dann das Erdreich
 * (`erde`), die Räume weiss, der Ausbau grau, Geschnittenes schwarz, Glas und Geländer fein.
 */
function schnittMalen(doc: jsPDF, bild: Schnittbild, X: (t: number) => number, Z: (z: number) => number, erde: () => void) {
  const zug = (u: Umrissteil, grau: number) => { doc.setDrawColor(grau); u.punkte.slice(1).forEach((q, i) => doc.line(X(u.punkte[i][0]), Z(u.punkte[i][1]), X(q[0]), Z(q[1]))); if (!u.linie) doc.line(X(u.punkte.at(-1)![0]), Z(u.punkte.at(-1)![1]), X(u.punkte[0][0]), Z(u.punkte[0][1])); };
  doc.setLineJoin('round'); doc.setLineWidth(0.13); doc.setFillColor(255, 255, 255);
  for (const u of bild.dahinter) { if (!u.linie && u.art !== 'gelaender') { doc.setDrawColor(255); vieleck(doc, u.punkte.map(([t, z]): Punkt => [X(t), Z(z)]), 'F'); } zug(u, 140); }
  erde();
  const malen = (s: Strich, f: number) => { doc.setFillColor(f, f, f); doc.setDrawColor(f); doc.setLineWidth(0.05); for (const t of bild.teile) if (strichVon(t.art) === s) vieleck(doc, ecken(t).map(([a, z]): Punkt => [X(a), Z(z)]), 'FD'); };
  malen('raum', 255);
  doc.setLineWidth(0.13); for (const u of bild.innen) zug(u, 140);
  malen('belag', 200); malen('grau', 130); malen('schwarz', 20);
  doc.setDrawColor(20);
  for (const t of bild.teile) if (strichVon(t.art) === 'duenn') {
    const steil = t.t1 - t.t0 < 0.12; doc.setLineWidth(t.art === 'gelaender' ? 0.35 : 0.2);
    if (steil) doc.line(X((t.t0 + t.t1) / 2), Z((t.u0 + t.u1) / 2), X((t.t0 + t.t1) / 2), Z((t.o0 + t.o1) / 2)); else doc.line(X(t.t0), Z((t.u0 + t.o0) / 2), X(t.t1), Z((t.u1 + t.o1) / 2));
  }
}

/** Ein Schnitt, gezeichnet wie auf der Seite (SchnittTreppe.tsx): dieselben Daten, dieselben Höhen, dasselbe Gelände. */
function schnittSeite(doc: jsPDF, { p, bl, haus, v }: Kontext) {
  const s = schnittVon(bl, p, haus, v);
  if (!s) return;
  const R = SCHNITT_B_RAND, links = s.t0 - R, rechts = s.t1 + R, neu: [number, number][] = s.gelaende?.neu ?? [[links, -0.3], [rechts, -0.3]], gewachsen = s.gelaende?.gewachsen ?? neu;
  const tief = Math.min(...s.geschosse.map(g => g.von), ...s.bild.teile.flatMap(t => [t.u0, t.u1]), ...neu.map(q => q[1])) - 1, top = s.dach ? s.dach.first : s.geschosse[s.geschosse.length - 1].bis + DACHRAND;
  const breit = (rechts - links) * MM, x0 = RAND + SCHNITT_RAND.links + (hoeheSchnitt(s) * MM > 205 ? 0 : 1) * Math.max(0, (SCHNITT_FELD.b - SCHNITT_RAND.links - SCHNITT_RAND.rechts - breit) / 2) - links * MM, yo = OBEN + 6;
  const X = (t: number) => x0 + t * MM, Z = (z: number) => yo + (top - z) * MM;
  const mauern = (s.gelaende?.mauern ?? []).filter(m => !bodenOffen(s.bild.offen, m.t));
  schnittMalen(doc, s.bild, X, Z, () => {
    const erde = bisBodenplatte(neu, s.bild.teile);
    doc.setFillColor(255, 255, 255); vieleck(doc, [...erde, [rechts, tief] as Punkt, [links, tief] as Punkt].map(([t, z]): Punkt => [X(t), Z(z)]), 'F');
    erdreich(doc, X, Z, erde, tief);
    doc.setDrawColor(20); doc.setLineWidth(0.45);
    for (const l of ohneStrecken(erde, s.bild.offen)) l.slice(1).forEach((q, i) => doc.line(X(l[i][0]), Z(l[i][1]), X(q[0]), Z(q[1])));
    doc.setFillColor(20, 20, 20); for (const m of mauern) { const k = mauerKoerper(m); doc.rect(X(k.t0), Z(k.z1), (k.t1 - k.t0) * MM, (k.z1 - k.z0) * MM, 'F'); }
  });
  // Gewachsenes Gelände gestrichelt, mit Mass, wo es vom neuen abweicht.
  doc.setTextColor(20); doc.setDrawColor(20); doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5);
  if (s.gelaende) {
    doc.setLineWidth(0.2); doc.setLineDashPattern([1.6, 1], 0); doc.setDrawColor(70);
    gewachsen.slice(1).forEach((q, i) => doc.line(X(gewachsen[i][0]), Z(gewachsen[i][1]), X(q[0]), Z(q[1])));
    doc.setLineDashPattern([], 0); doc.setDrawColor(20);
    for (const [li, drin] of [[true, (t: number) => t <= s.t0 && !bodenOffen(s.bild.offen, t)], [false, (t: number) => t >= s.t1 && !bodenOffen(s.bild.offen, t)]] as const)
      for (const t of erdBeschriftung([...erdarbeiten(neu, gewachsen, drin, s.gelaende.wo, s.gelaende.tief), ...mauerMasse(mauern.filter(m => drin(m.t)))], [neu, gewachsen], { von: li ? links + 0.05 : s.t1 + 0.15, bis: li ? s.t0 - 0.15 : rechts - 0.05, zeichen: 1.45 / MM, hoehe: 2.7 / MM, belegt: garageFelder(s.bild) })) {
        if (t.q.art !== 'Stützmauer') { doc.setLineWidth(0.2); doc.line(X(t.q.u), Z(t.q.gewachsen), X(t.q.u), Z(t.q.neu)); for (const h of [t.q.gewachsen, t.q.neu]) doc.line(X(t.q.u) - 0.8, Z(h), X(t.q.u) + 0.8, Z(h)); }
        weissUnter(doc, t.zeilen, X(t.u), Z(t.z), 3.1);
      }
  }
  // Koten rechts, Höhenkette links.
  const xk = X(rechts) + 4, xh = X(links) - 5, rel = (z: number) => (Math.abs(z) < 0.005 ? '±0.00' : `${z > 0 ? '+' : '-'}${Math.abs(z).toFixed(2)}`);
  for (const g of s.geschosse) {
    doc.setLineWidth(0.1); doc.line(xk - 3, Z(g.von), xk, Z(g.von));
    doc.setFontSize(9); doc.text(sauber(`${rel(g.von)}${Math.abs(g.von) < 0.005 && s.kote != null ? ` = ${(s.kote + s.eg).toFixed(2)} m ü. M.` : ''}`), xk + 1, Z(g.von) - 0.8);
    doc.setFontSize(7.5); doc.setTextColor(90); doc.text(sauber(`${g.name} · ${g.dach && s.dach ? s.dach.hoehe : `RH ${de(g.bis - g.von - s.decke, 2)}`}`), xk + 1, Z(g.von) - 4.6); doc.setTextColor(20);
  }
  doc.setFontSize(9); doc.text(s.dach ? `First ${rel(s.dach.first)} · Traufe ${rel(s.dach.traufe)}` : `Dachrand ${rel(top)}`, xk + 1, Z(top) + 2);
  const stufen = [...s.geschosse.map(g => g.von), top];
  doc.setLineWidth(0.15); doc.line(xh, Z(stufen[0]), xh, Z(top));
  stufen.forEach((z, i) => { doc.line(xh - 1, Z(z) + 1, xh + 1, Z(z) - 1); if (i) { doc.setFontSize(7); doc.text((z - stufen[i - 1]).toFixed(2), xh - 1.4, (Z(z) + Z(stufen[i - 1])) / 2 + 2, { angle: 90 }); } });
  massstab(doc, RAND, H - 20);
}

/** Ansichten im Planset: Gelände so weit neben der Figur, rechts die Koten, darunter der Titel; Lücke zwischen zwei Bildern. */
const ANSICHT_BLATT = { rand: 3, koten: 27, titel: 9, luecke: 4 };
/** Alle vier Ansichten eines Gebäudes, zusammengebaute Häuser als eine Figur mit ihrem Dach: dieselben wie auf der Seite. */
const ansichtenVon = (p: Bauprojekt, haus: Haus, v: Variante) => bilderVon(p, haus, v.ort?.gelaende);
/** Wie weit ein Bild reicht, Meter: von, bis, unten, oben. */
function ansichtRahmen(a: Ansicht): [number, number, number, number] {
  const teile = [{ du: 0, a }, ...(a.nebenan ?? [])], von = Math.min(...teile.map(t => t.du)) - ANSICHT_BLATT.rand, bis = Math.max(...teile.map(t => t.du + t.a.breite)) + ANSICHT_BLATT.rand;
  const oben = Math.max(...teile.flatMap(t => [t.a.dach, t.a.dachform.art === 'sattel' ? t.a.dachform.first : 0]), ...(a.dachTeile ?? []).flatMap(t => t.punkte.map(q => q[1])));
  return [von, bis, Math.min(...teile.map(t => t.a.unten), ...stueckVon(a.profil ?? [], von, bis).map(q => q[1])) - 0.4, oben + 0.2];
}
/** Das Stück eines Linienzugs von a bis b, an den Enden abgeschnitten. */
function stueckVon(l: [number, number][], a: number, b: number): [number, number][] {
  const bei = (u: number): [number, number] => { const k = Math.max(1, l.findIndex(q => q[0] >= u)), [p, q] = [l[k - 1], l[k]]; return [u, p[1] + ((q[1] - p[1]) * (u - p[0])) / (q[0] - p[0] || 1)]; };
  return !l.length ? [] : [...(l[0][0] < a ? [bei(a)] : []), ...l.filter(q => q[0] >= a && q[0] <= b), ...(l[l.length - 1][0] > b ? [bei(b)] : [])];
}
/** Zwei Reihen zu zwei Ansichten: der grösste Massstab, bei dem beide Reihen nebeneinander und übereinander Platz haben. */
const ANSICHT_MASSSTAEBE = [50, 100, 150, 200, 250, 500];
function ansichtMassstab(bilder: Ansicht[]): number {
  const R = bilder.map(ansichtRahmen), reihen = [R.slice(0, 2), R.slice(2, 4)].filter(x => x.length), platzB = B - 2 * RAND, platzH = H - OBEN - RAND - 12;
  return ANSICHT_MASSSTAEBE.find(m => reihen.every(x => x.reduce((t, q) => t + ((q[1] - q[0]) * 1000) / m + ANSICHT_BLATT.koten, 0) + (x.length - 1) * ANSICHT_BLATT.luecke <= platzB)
    && reihen.reduce((t, x) => t + Math.max(...x.map(q => ((q[3] - q[2]) * 1000) / m)) + ANSICHT_BLATT.titel, 0) <= platzH
    // Der Plankopf steht unten rechts: das letzte Bild liegt links davon oder darüber.
    && (kopfFrei(reihen, m) || reihen.reduce((t, x) => t + Math.max(...x.map(q => ((q[3] - q[2]) * 1000) / m)) + ANSICHT_BLATT.titel, 0) <= platzH - 28)) ?? ANSICHT_MASSSTAEBE[ANSICHT_MASSSTAEBE.length - 1];
}
const kopfFrei = (reihen: [number, number, number, number][][], m: number) => reihen[reihen.length - 1].reduce((t, q) => t + ((q[1] - q[0]) * 1000) / m + ANSICHT_BLATT.koten + ANSICHT_BLATT.luecke, 0) <= B - 2 * RAND - 132;

function ansichtSeite(doc: jsPDF, { p, v, haus }: Kontext) {
  const bilder = ansichtenVon(p, haus, v), R = bilder.map(ansichtRahmen), s = MM;
  const reihen = [[0, 1], [2, 3]].map(r => r.filter(i => i < bilder.length)).filter(r => r.length), hoehen = reihen.map(r => Math.max(...r.map(i => (R[i][3] - R[i][2]) * s)) + ANSICHT_BLATT.titel);
  const frei = kopfFrei(reihen.map(r => r.map(i => R[i])), 1000 / s), platzH = H - OBEN - RAND - 12 - (frei ? 0 : 28), abstand = Math.max(0, platzH - hoehen.reduce((t, x) => t + x, 0)) / (reihen.length + 1);
  // Runde Ecken: eine Öffnung, die man genau von der Seite sieht, ist eine Linie, und mit spitzen Ecken lief sie als Strich über
  // das ganze Blatt bis durch den Plankopf (Abnahme 25. Dezember, Kehlhofstrasse 22).
  doc.setLineJoin('round');
  let y = OBEN;
  reihen.forEach((r, z) => {
    y += abstand + hoehen[z];
    const breit = r.reduce((t, i) => t + (R[i][1] - R[i][0]) * s + ANSICHT_BLATT.koten, 0), platzB = B - 2 * RAND - (frei && z === reihen.length - 1 ? 132 : 0), dx = Math.max(ANSICHT_BLATT.luecke, (platzB - breit) / (r.length + 1));
    let x = RAND + (platzB - breit - dx * (r.length - 1)) / 2;
    for (const i of r) { ansichtZeichnen(doc, bilder[i], R[i], x - R[i][0] * s, y - ANSICHT_BLATT.titel + R[i][2] * s); x += (R[i][1] - R[i][0]) * s + ANSICHT_BLATT.koten + dx; }
  });
  massstab(doc, RAND, H - 20);
}

/** Glas im Druck, und der Schatten auf einem Ton: deckend gemischt, im PDF liegt nichts durchscheinend. */
const GLAS_DRUCK: Ton = [98, 113, 123];
const schattiert = (t: Ton) => imSchatten(t, 0.84);
/** Farben des Dachs im Druck, wie auf der Seite aus dem Kleid des Hauses (kleid.ts). */
function dachFarbe(t: Pick<AnsichtDachTeil, 'art' | 'kleid' | 'quer'>): Ton {
  const f = t.kleid.toene;
  return t.quer && t.art === 'lukarneWand' ? f.wand : t.art === 'ziegel' || (t.quer && t.art === 'lukarneDach') ? f.dach : t.art === 'giebel' || t.art === 'knie' ? f.wand : t.art === 'lukarneWand' || t.art === 'aufbau' ? f.blech : t.art === 'lukarneDach' || t.art === 'aufbauDach' || t.art === 'kamin' ? imSchatten(f.blech, 0.82)
    : t.art === 'einschnitt' ? imSchatten(f.loggia, 0.5) : t.art === 'einschnittWand' ? imSchatten(f.loggia, 0.86) : t.art === 'einschnittBoden' ? [206, 194, 174] : t.art === 'giebelLoggia' ? imSchatten(f.loggia, 0.66) : GLAS_DRUCK;
}

/** Der Wandaufbau des Projekts, an seiner Dicke erkannt. */
const wandVon = (p: Bauprojekt) => Object.values(WANDAUFBAUTEN).find(w => Math.abs(wandDicke(w) - (p.wand ?? 0)) < 0.005) ?? WANDAUFBAUTEN.putz;
/** Die Oberfläche der Wand auf einem Vieleck in Metern: Schalung stehend alle 0.30 m, Klinker in Lagen von 0.30 m. */
function maserung(doc: jsPDF, art: WandArt, ton: Ton, pk: Punkt[], X: (u: number) => number, Z: (z: number) => number) {
  if (art === 'putz') return;
  const i = art === 'holz' ? 0 : 1, von = Math.min(...pk.map(q => q[i])), bis = Math.max(...pk.map(q => q[i]));
  doc.setDrawColor(...imSchatten(ton, 0.91)); doc.setLineWidth(0.05);
  for (let c = Math.ceil(von / 0.3 + 0.01) * 0.3; c < bis - 0.01; c += 0.3) {
    const ts = pk.flatMap((a, n) => { const b = pk[(n + 1) % pk.length]; return (a[i] > c) !== (b[i] > c) ? [a[1 - i] + ((b[1 - i] - a[1 - i]) * (c - a[i])) / (b[i] - a[i])] : []; }).sort((p, q) => p - q);
    for (let n = 0; n + 1 < ts.length; n += 2) if (i) doc.line(X(ts[n]), Z(c), X(ts[n + 1]), Z(c)); else doc.line(X(c), Z(ts[n]), X(c), Z(ts[n + 1]));
  }
  doc.setDrawColor(20);
}

/** Eine Ansicht wie auf der Seite (AnsichtBild): Fassaden, Hang und Dach von hinten nach vorn, dann Erdreich, Masse und Koten. `ox`, `base`: u = 0 und z = 0. */
function ansichtZeichnen(doc: jsPDF, a: Ansicht, [von, bis, tiefst]: [number, number, number, number], ox: number, base: number) {
  const s = MM, X = (u: number) => ox + u * s, Z = (z: number) => base - z * s;
  const zug = (l: [number, number][]) => { const q = stueckVon(l, von, bis); q.slice(1).forEach((r, n) => doc.line(X(q[n][0]), Z(q[n][1]), X(r[0]), Z(r[1]))); };
  const unterHang = (l: [number, number][]) => vieleck(doc, [...stueckVon(l, von, bis).map(([u, z]): Punkt => [X(u), Z(z)]), [X(bis), Z(tiefst)], [X(von), Z(tiefst)]], 'F');
  const teile = [{ du: 0, tiefe: 0, a }, ...(a.nebenan ?? [])], profil: [number, number][] = a.profil ?? [von, 0, a.breite, bis].map(u => [u, profilBei(a, u)]);
  const stuecke: { tiefe: number; malen: () => void }[] = [
    ...teile.map(t => ({ tiefe: t.tiefe, malen: () => fassadeZeichnen(doc, { ...t.a, dachTeile: a.dachTeile }, u => X(u + t.du), Z) })),
    ...teile.map(t => ({ tiefe: t.tiefe - VORDACH_DACH - 0.1, malen: () => balkoneZeichnen(doc, t.a, u => X(u + t.du), Z) })),
    ...(a.schichten ?? []).map(x => ({ tiefe: x.tiefe, malen: () => { doc.setFillColor(240, 240, 240); unterHang(x.punkte); doc.setDrawColor(170); doc.setLineWidth(0.1); zug(x.punkte); doc.setDrawColor(20); } })),
    // Was man genau von der Seite sieht, hat keine Fläche.
    ...(a.dachTeile ?? []).filter(t => Math.max(...t.punkte.map(q => q[0])) - Math.min(...t.punkte.map(q => q[0])) > 0.05).map(t => ({ tiefe: t.tiefe - 1e-6, malen: () => { const mauer = t.art === 'giebel' || t.art === 'knie' || (!!t.quer && t.art === 'lukarneWand'), [r, g, b] = dachFarbe(t); doc.setLineWidth(0.12); doc.setDrawColor(...(mauer && t.art !== 'knie' ? [r, g, b] as const : [20, 20, 20] as const)); doc.setFillColor(r, g, b); vieleck(doc, t.punkte.map(([u, z]) => [X(u), Z(z)] as Punkt), 'FD'); if (mauer) maserung(doc, t.kleid.stoff, t.kleid.toene.wand, t.punkte, X, Z);
      // Ziegel in Lagen von 0.35 m, und die Rinne an der Traufe.
      if (t.art === 'ziegel') { ziegellagen(doc, t, X, Z); doc.setDrawColor(...t.kleid.toene.dach); doc.setLineWidth(0.3); for (const [[u0, z0], [u1, z1]] of t.naehte ?? []) doc.line(X(u0), Z(z0), X(u1), Z(z1)); doc.setDrawColor(...t.kleid.toene.blech); doc.setLineWidth(0.14 * s); for (const [[u0, z0], [u1, z1]] of t.traufen) doc.line(X(u0), Z(z0), X(u1), Z(z1)); }
      doc.setDrawColor(20);
      // Loggia im Giebel: Glastür und Geländer wie an der Fassade; raumhohes Glas im Giebel trägt sein Geländer.
      const us = t.punkte.map(q => q[0]), zs = t.punkte.map(q => q[1]), z0 = Math.min(...zs), hoch = Math.max(...zs) - z0;
      if (t.glas) fensterZeichnen(doc, t.glas, t.kleid, X, Z, false);
      if ((t.art === 'giebelFenster' || t.art === 'lukarneFenster' || t.art === 'dachFenster') && Math.max(...us) - Math.min(...us) > 0.3) fensterZeichnen(doc, { u0: Math.min(...us), u1: Math.max(...us), z0, z1: z0 + hoch }, t.kleid, X, Z, t.art === 'giebelFenster' || !!t.quer);
      if (t.art === 'giebelLoggia' || ((t.art === 'giebelFenster' || (t.quer && t.art === 'lukarneFenster')) && hoch > 1.9)) gelaenderZeichnen(doc, { u0: Math.min(...us), u1: Math.max(...us), z0, z1: z0 + 1 }, t.kleid, X, Z); } })),
    ...(a.dachTeile ?? []).filter(t => t.giebelKanten?.length).map(t => ({ tiefe: t.tiefe - VORDACH_DACH - 2e-6, malen: () => { doc.setDrawColor(...imSchatten(t.kleid.toene.dach, 0.72)); doc.setLineWidth(0.14 * s); for (const [[u0, z0], [u1, z1]] of t.giebelKanten!) { const l = Math.hypot(u1 - u0, z1 - z0) || 1, du = ((u1 - u0) / l) * VORDACH_DACH, dz = ((z1 - z0) / l) * VORDACH_DACH; doc.line(X(u0 - du), Z(z0 - dz), X(u1 + du), Z(z1 + dz)); } doc.setDrawColor(20); } })),
  ];
  stuecke.sort((p, q) => q.tiefe - p.tiefe).forEach(t => t.malen());
  if (!a.dachTeile?.length) { const du = dachUmriss(a); if (du) { doc.setLineWidth(0.15); doc.setFillColor(...a.kleid.toene.dach); vieleck(doc, du.map(([u, z]) => [X(u), Z(z)] as Punkt), 'FD'); } }
  // Das Erdreich deckt, was unter dem Gelände liegt; das Untergeschoss steht darin gestrichelt.
  doc.setDrawColor(20); doc.setFillColor(255, 255, 255); doc.rect(X(von) - 0.4, Z(profilBei({ ...a, profil }, von)), 0.8, Z(tiefst) - Z(profilBei({ ...a, profil }, von)) + 0.4, 'F'); doc.rect(X(bis) - 0.4, Z(profilBei({ ...a, profil }, bis)), 0.8, Z(tiefst) - Z(profilBei({ ...a, profil }, bis)) + 0.4, 'F'); doc.rect(X(von), Z(tiefst) - 0.2, (bis - von) * s, 0.6, 'F'); unterHang(profil);
  doc.setLineWidth(0.2); doc.setLineDashPattern([1.5, 1], 0);
  for (const t of teile) for (const g of t.a.geschosse.filter(x => x.z0 < t.a.eg - 0.01)) {
    const gU = (u: number) => profilBei({ ...a, profil }, u + t.du), punkte = Array.from({ length: 41 }, (_, i) => g.u0 + ((g.u1 - g.u0) * i) / 40).filter(u => gU(u) >= g.z0);
    if (punkte.length > 1) doc.line(X(punkte[0] + t.du), Z(g.z0), X(punkte[punkte.length - 1] + t.du), Z(g.z0));
    for (const u of [g.u0, g.u1]) if (gU(u) > g.z0) doc.line(X(u + t.du), Z(Math.min(gU(u), g.z1)), X(u + t.du), Z(g.z0));
  }
  doc.setLineDashPattern([], 0); doc.setLineWidth(0.4); zug(profil);
  doc.setFillColor(20, 20, 20); for (const m of a.mauern ?? []) if (m.t > von && m.t < bis) { const q = mauerKoerper(m); doc.rect(X(q.t0), Z(q.z1), (q.t1 - q.t0) * s, (q.z1 - q.z0) * s, 'F'); }
  // Was vor der Ebene steht, gestrichelt wie auf der Seite.
  if (a.mauernDavor?.length) { doc.setLineWidth(0.25); doc.setLineDashPattern([1.6, 0.8], 0); for (const m of a.mauernDavor) { zug([...m.oben].sort((p, q) => p[0] - q[0])); zug([...m.unten].sort((p, q) => p[0] - q[0])); } doc.setLineDashPattern([], 0); }
  doc.setFont('helvetica', 'normal'); doc.setTextColor(20);
  if (a.erdarbeit?.length) {
    doc.setLineWidth(0.15); doc.setLineDashPattern([1.6, 1], 0); zug(a.gewachsen!); doc.setLineDashPattern([], 0); doc.setFontSize(6.5);
    const drin = a.erdarbeit.filter(q => q.u >= von && q.u <= bis);
    for (const t of erdBeschriftung(drin, [profil, a.gewachsen!], { von, bis: bis - 0.2, zeichen: 1.25 / s, hoehe: 2.3 / s })) {
      doc.line(X(t.q.u), Z(t.q.gewachsen), X(t.q.u), Z(t.q.neu)); for (const h of [t.q.gewachsen, t.q.neu]) doc.line(X(t.q.u) - 0.7, Z(h), X(t.q.u) + 0.7, Z(h));
      weissUnter(doc, t.zeilen, X(t.u), Z(t.z), 2.65);
    }
  }
  // Koten rechts neben dem Bild, untereinander mit Abstand; eine Linie führt zur Höhe.
  doc.setFontSize(6.5);
  let frueher = Infinity;
  for (const k of [...a.koten].sort((p, q) => p.z - q.z)) { const y = Math.min(Z(k.z) + 0.8, frueher - 2.7); frueher = y; doc.setLineWidth(0.1); doc.line(X(bis) - 1, Z(k.z), X(bis) + 1.5, y - 0.8); doc.text(sauber(k.text), X(bis) + 2, y); }
  doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.text(sauber(`ANSICHT ${a.richtung.toUpperCase()}`), X(von), Z(tiefst) + 5);
  doc.setFont('helvetica', 'normal'); if (a.mauernDavor?.length) { doc.setFontSize(6.5); doc.text(sauber('Stützmauer davor gestrichelt'), X(von) + 38, Z(tiefst) + 5); }
}
/** Textzeilen auf weissem Grund, damit keine Linie durch sie läuft. */
export function weissUnter(doc: jsPDF, zeilen: string[], x: number, y: number, zeile: number) {
  // Die Füllung vor jeder Zeile: der Text setzt sie auf seine Farbe, und ab der zweiten Zeile lag ein schwarzer Balken über der Legende (29. Dezember 2026).
  zeilen.forEach((t, i) => { doc.setFillColor(255, 255, 255); doc.rect(x - 0.3, y + i * zeile - 2.1, doc.getTextWidth(t) + 0.6, 2.7, 'F'); doc.text(t, x, y + i * zeile); });
}
/** Ein Fenster in seiner Öffnung: Rahmen, Flügel bis 1.20 m, der Schatten der Leibung oben und links. */
function fensterZeichnen(doc: jsPDF, f: { u0: number; u1: number; z0: number; z1: number }, k: Kleid, X: (u: number) => number, Z: (z: number) => number, leibung = true) {
  const s = MM, w = f.u1 - f.u0, h = f.z1 - f.z0, r = Math.min(0.07, w / 8), n = Math.max(1, Math.ceil(w / FLUEGEL - 1e-9)), b = (w - r) / n;
  doc.setFillColor(...k.toene.rahmen); doc.rect(X(f.u0), Z(f.z1), w * s, h * s, 'F');
  doc.setFillColor(...GLAS_DRUCK); for (let j = 0; j < n; j++) doc.rect(X(f.u0 + r + b * j), Z(f.z1 - r), (b - r) * s, (h - 2 * r) * s, 'F');
  if (!leibung) return;
  doc.setFillColor(...imSchatten(GLAS_DRUCK, 0.62)); doc.rect(X(f.u0), Z(f.z1), w * s, 0.13 * s, 'F'); doc.rect(X(f.u0), Z(f.z1), 0.13 * s, h * s, 'F');
}
/** Staketengeländer: Handlauf und Stäbe alle 0.24 m (jeder zweite: im Druck 1:200 wären 0.12 m eine Fläche). */
function gelaenderZeichnen(doc: jsPDF, g: { u0: number; u1: number; z0: number; z1: number }, k: Kleid, X: (u: number) => number, Z: (z: number) => number) {
  doc.setDrawColor(...k.toene.gelaender); doc.setLineWidth(0.25); doc.line(X(g.u0), Z(g.z1), X(g.u1), Z(g.z1)); doc.setLineWidth(0.07);
  for (let i = 0, n = Math.max(1, Math.round((g.u1 - g.u0) / 0.24)); i <= n; i++) { const x = X(g.u0 + ((g.u1 - g.u0) * i) / n); doc.line(x, Z(g.z0), x, Z(g.z1)); }
  doc.setDrawColor(20);
}
/** Waagrechte Lagen auf einer Dachfläche. */
function ziegellagen(doc: jsPDF, t: { punkte: [number, number][]; kleid: Kleid }, X: (u: number) => number, Z: (z: number) => number) {
  const zs = t.punkte.map(q => q[1]), lo = Math.min(...zs), hi = Math.max(...zs);
  doc.setDrawColor(...imSchatten(t.kleid.toene.dach, 0.82)); doc.setLineWidth(0.06);
  for (let z = lo + 0.35; z < hi - 0.05; z += 0.35) {
    const us = t.punkte.flatMap((a, i) => { const b = t.punkte[(i + 1) % t.punkte.length]; return (a[1] > z) !== (b[1] > z) ? [a[0] + ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1])] : []; }).sort((p, q) => p - q);
    for (let i = 0; i + 1 < us.length; i += 2) doc.line(X(us[i]), Z(z), X(us[i + 1]), Z(z));
  }
}
/** Eine Fassade wie auf der Seite (Varianten.tsx, `FassadeBild`), in denselben Farben (kleid.ts). */
function fassadeZeichnen(doc: jsPDF, a: Ansicht, X: (u: number) => number, Z: (z: number) => number) {
  const s = MM, schraeg = a.dachform.art === 'sattel', k = a.kleid, t = k.toene, sg = a.sockelgeschoss, kasten = (q: { u0: number; u1: number; z0: number; z1: number }, stil: 'F' | 'FD' | 'S' = 'F') => doc.rect(X(q.u0), Z(q.z1), (q.u1 - q.u0) * s, (q.z1 - q.z0) * s, stil), farbe = (c: Ton) => doc.setFillColor(...c);
  const tonBei = (z: number): Ton => (sg != null && z < sg ? t.basis : t.wand);
  doc.setDrawColor(20);
  for (const g of a.geschosse) {
    // Das Attika liegt zurück und ist heller; das Sockelgeschoss hat seinen eigenen Ton.
    const basis = sg != null && g.z1 <= sg + 0.01, ton = g.attika ? (g.zurueck ? hellerTon(zierTon(k, 'attika'), 0.14) : zierTon(k, 'attika')) : g.zurueck ? hellerTon(t.wand, 0.3) : basis ? t.basis : t.wand, q = { ...g, z0: g.z0 <= a.unten + 0.01 ? Math.min(g.z0, a.fuss) : g.z0 };
    farbe(ton); doc.setLineWidth(0.1); doc.setDrawColor(...ton); kasten(q, 'FD');
    if (g.attika ? k.stoff === 'putz' : !basis || k.stoff === 'klinker') maserung(doc, g.attika ? 'holz' : k.stoff, ton, [[q.u0, q.z0], [q.u1, q.z0], [q.u1, q.z1], [q.u0, q.z1]], X, Z);
    doc.setDrawColor(20); doc.setLineWidth(0.18); doc.line(X(q.u0), Z(q.z0), X(q.u0), Z(q.z1)); doc.line(X(q.u1), Z(q.z0), X(q.u1), Z(q.z1));
  }
  farbe(t.sockel); vieleck(doc, a.sockel.map(([u, z]) => [X(u), Z(z)] as Punkt), 'F');
  for (const q of a.zier ?? []) {
    const ton = zierTon(k, q.art); farbe(ton); kasten(q);
    if (q.art === 'turm') maserung(doc, k.stoff, ton, [[q.u0, q.z0], [q.u1, q.z0], [q.u1, q.z1], [q.u0, q.z1]], X, Z);
    if (q.art === 'laden') { doc.setDrawColor(...imSchatten(ton, 0.7)); doc.setLineWidth(0.05); for (let z = q.z1 - 0.12; z > q.z0 + 0.05; z -= 0.12) doc.line(X(q.u0 + 0.05), Z(z), X(q.u1 - 0.05), Z(z)); doc.setLineWidth(0.08); kasten(q, 'S'); doc.setDrawColor(20); }
  }
  for (const q of a.ruhefelder) { const ton = mischTon(t.wand, mischTon(t.wand, t.feld)); farbe(ton); kasten(q); maserung(doc, k.stoff, ton, [[q.u0, q.z0], [q.u1, q.z0], [q.u1, q.z1], [q.u0, q.z1]], X, Z); }
  for (const q of a.treppenfelder) { farbe(q.band ? hellerTon(t.rahmen, 0.12) : t.feld); kasten(q); }
  for (const z of a.gesimse) { farbe(schattiert(t.wand)); doc.rect(X(0), Z(z) + 0.05 * s, a.breite * s, 0.1 * s, 'F'); farbe(sg != null && Math.abs(z - sg) < 0.01 ? hellerTon(t.basis, 0.35) : t.blech); doc.rect(X(-0.05), Z(z) - 0.05 * s, (a.breite + 0.1) * s, 0.1 * s, 'F'); }
  const oben = Math.max(...a.geschosse.filter(g => !g.zurueck).map(g => g.z1));
  if (schraeg && !a.dachTeile?.some(d => d.haus === (a.haus ?? 0) && d.giebelKanten?.length)) { farbe(schattiert(t.wand)); doc.rect(X(0), Z(oben), a.breite * s, 0.5 * s, 'F'); }
  for (const l of a.loggien) { farbe(imSchatten(t.loggia, 0.74)); kasten(l); farbe(imSchatten(t.loggia, 0.5)); doc.rect(X(l.u0), Z(l.z1), (l.u1 - l.u0) * s, 0.5 * s, 'F'); if (l.glas) fensterZeichnen(doc, l.glas, k, X, Z, false); gelaenderZeichnen(doc, { ...l, z1: l.gelaender }, k, X, Z); }
  a.fenster.forEach((f, j) => {
    const st = a.storen[j]; if (st) { farbe(hellerTon(t.rahmen, 0.12)); kasten({ ...st, u0: f.u0, u1: f.u1 }); }
    fensterZeichnen(doc, f, k, X, Z);
    if (!f.raumhoch && !f.treppe) { farbe(t.blech); doc.rect(X(f.u0 - 0.03), Z(f.z0), (f.u1 - f.u0 + 0.06) * s, 0.05 * s, 'F'); }
    if (f.mitGelaender) gelaenderZeichnen(doc, { u0: f.u0, u1: f.u1, z0: f.z0, z1: f.z0 + 1 }, k, X, Z);
  });
  farbe([74, 82, 90]); for (const q of a.kellerfenster ?? []) kasten(q);
  for (const e of a.eingaenge) { farbe(schattiert(tonBei(e.z0 + 1))); doc.rect(X(e.vordach.u0), Z(e.vordach.z0), (e.vordach.u1 - e.vordach.u0) * s, 0.5 * s, 'F'); farbe(t.tuer); kasten(e); farbe(GLAS_DRUCK); doc.rect(X(e.u1 - 0.3), Z(e.z1 - 0.35), 0.14 * s, 1.5 * s, 'F'); farbe(t.blech); kasten(e.vordach); }
  doc.setLineWidth(0.15);
  for (const q of a.treppen ?? []) { farbe([196, 192, 185]); kasten(q, 'FD'); }
  for (const q of a.aufbauten ?? []) { farbe(zierTon(k, 'attika')); kasten({ ...q, z1: q.z1 + DACHRAND }, 'FD'); }
  if (!schraeg) for (const d of a.dachraender ?? []) { farbe(t.wand); kasten(d); farbe(t.blech); doc.rect(X(d.u0 - 0.05), Z(d.z1), (d.u1 - d.u0 + 0.1) * s, 0.09 * s, 'F'); doc.line(X(d.u0), Z(d.z0), X(d.u0), Z(d.z1)); doc.line(X(d.u1), Z(d.z0), X(d.u1), Z(d.z1)); }
  for (const q of a.gelaender ?? []) gelaenderZeichnen(doc, q, k, X, Z);
  for (const q of a.sitzplaetze ?? []) { farbe([188, 174, 152]); kasten(q, 'FD'); }
}
/** Balkone vor der Fassade: ihr Schatten auf der Wand, Platte und Geländer. */
function balkoneZeichnen(doc: jsPDF, a: Ansicht, X: (u: number) => number, Z: (z: number) => number) {
  doc.setFillColor(...a.kleid.toene.gelaender); for (const q of a.stuetzen ?? []) doc.rect(X(q.u0), Z(q.z1), (q.u1 - q.u0) * MM, (q.z1 - q.z0) * MM, 'F');
  for (const b of a.balkone ?? []) {
    doc.setDrawColor(20); doc.setLineWidth(0.12); doc.setFillColor(206, 202, 195);
    doc.rect(X(b.u0), Z(b.z1), (b.u1 - b.u0) * MM, (b.z1 - b.z0) * MM, 'FD'); gelaenderZeichnen(doc, { u0: b.u0, u1: b.u1, z0: b.z1, z1: b.gelaender }, a.kleid, X, Z);
  }
}

/** Der Fassadenschnitt, am Bruch in zwei Teile zerlegt: Erdgeschoss links, oberstes Geschoss rechts, so füllt er das Blatt. */
const DETAIL_FELD = { b: B - 2 * RAND - 104, h: H - OBEN - RAND - 12 }, DETAIL = { koten: 0.82, spalte: 0.45 };
function detailVon(p: Bauprojekt, haus: Haus, v: Variante) {
  const wand = wandVon(p);
  const g = haus.koerper.geschosse.find(x => x.art === 'voll');
  const f = fassadenschnitt(wand, g ? g.bis - g.von : 3, fassadenOptionen(haus, v.ort?.gelaende));
  const [x0, z0, x1, z1] = f.rahmen, teil = x1 - x0 + DETAIL.koten + DETAIL.spalte;
  return { f, teil, breite: 2 * teil, hoehe: Math.max(f.bruch[0] - z0, z1 - f.bruch[1]) + 0.2 };
}
function detailSeite(doc: jsPDF, { p, v, haus }: Kontext) {
  const { f, teil } = detailVon(p, haus, v), s = MM, [fx0, , fx1, fz1] = f.rahmen, mitte = (f.bruch[0] + f.bruch[1]) / 2;
  const basis = OBEN + DETAIL_FELD.h;
  for (const [n, titel] of [[0, 'Erdgeschoss'], [1, 'Oberstes Geschoss']] as const) {
    const ox = RAND + (n * teil + DETAIL.koten - fx0) * s, oz = n ? OBEN + 6 + fz1 * s : basis + f.rahmen[1] * s, hier = (z: number) => (n ? z > mitte : z < mitte);
    for (const q of f.schichten.filter(q => hier((q.z0 + q.z1) / 2))) {
      if (q.ecken) { doc.setFillColor(235, 235, 235); doc.setDrawColor(20); doc.setLineWidth(0.15); vieleck(doc, q.ecken.map(([ex, ez]) => [ox + ex * s, oz - ez * s] as Punkt), 'FD'); continue; }
      const x = ox + q.x0 * s, y = oz - q.z1 * s, w = (q.x1 - q.x0) * s, h = (q.z1 - q.z0) * s;
      doc.setFillColor(255, 255, 255); doc.rect(x, y, w, h, 'F');
      schraffieren(doc, x, y, w, h, SCHRAFFUR[q.stoff].muster);
      doc.setDrawColor(20); doc.setLineWidth(0.15); doc.rect(x, y, w, h, 'S');
    }
    // Positionen mit Hinweislinie rechts, Koten links (wie im Bild, Fassadenschnitt.tsx).
    const spalte = ox + (fx1 + 0.3) * s, ziele = f.positionen.filter(q => hier(q.z)).sort((a, b) => b.z - a.z), lage: number[] = [];
    ziele.forEach((q, i) => { const yy = oz - q.z * s; lage[i] = i === 0 ? yy : Math.max(yy, lage[i - 1] + 3.4); });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(20); doc.setLineWidth(0.1);
    ziele.forEach((q, i) => { doc.line(ox + q.x * s, oz - q.z * s, spalte - 1, lage[i]); doc.text(String(q.nr), spalte, lage[i] + 1); });
    // Zwei Koten nah beieinander weichen einander aus; die Linie führt zu ihrer Höhe.
    const kt = f.koten.filter(k => hier(k.z)).map(k => ({ z: k.z, zeilen: (doc.splitTextToSize(sauber(k.text), DETAIL.koten * s - 1) as string[]).reverse() }));
    const kl = kotenStapeln(kt.map(k => k.z), kt.map(k => (k.zeilen.length * 3 + 1) / s), kt.map(() => 0.3 / s));
    kt.forEach((k, j) => {
      const xl = ox + (fx0 - DETAIL.koten) * s, xr = ox + fx0 * s, y = oz - kl[j] * s;
      doc.line(xl, y, xr - 4, y); doc.line(xr - 4, y, xr - 2, oz - k.z * s); doc.line(xr - 2, oz - k.z * s, xr, oz - k.z * s);
      k.zeilen.forEach((z, i) => doc.text(z, xl, y - 0.8 - i * 3));
    });
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.text(titel, ox + fx0 * s, n ? OBEN + 2 : basis + 5);
  }
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(20);
  doc.text(`Massstab 1:${Math.round(1000 / s)}; die Geschosse dazwischen sind gleich.`, RAND + 75, H - RAND - 6);
  let y = OBEN + 2; const x = B - RAND - 100;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.text('Legende', x, y); y += 5;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8);
  for (const l of f.legende) { doc.setDrawColor(20); doc.setFillColor(255, 255, 255); doc.rect(x, y - 3, 8, 4, 'FD'); schraffieren(doc, x, y - 3, 8, 4, SCHRAFFUR[l.stoff].muster); doc.text(sauber(l.name), x + 11, y); y += 5; }
  y += 2;
  doc.setFont('helvetica', 'bold'); doc.text('Positionen', x, y); y += 4; doc.setFont('helvetica', 'normal');
  for (const q of f.positionen) { doc.text(String(q.nr), x + 3, y, { align: 'right' }); doc.text(sauber(q.name), x + 5, y); if (q.dicke != null) doc.text(`${de(q.dicke * 100, q.dicke * 100 % 1 ? 1 : 0)} cm`, x + 99, y, { align: 'right' }); y += 3.4; }
  y += 2;
  doc.setFontSize(7); doc.setTextColor(90);
  (doc.splitTextToSize(sauber(aufbauSatz(schraegVon(haus))), 98) as string[]).forEach(z => { if (y < H - RAND - 42) { doc.text(z, x, y); y += 3.2; } });
}

function inhaltSeite(doc: jsPDF, { blaetter }: Kontext) {
  let y = OBEN + 6, gruppe = '';
  for (const b of blaetter) {
    if (b.gruppe !== gruppe) { gruppe = b.gruppe; y += 3; doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.text(sauber(gruppe), RAND, y); y += 5.5; }
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
    doc.text(b.nr, RAND, y); doc.text(sauber(b.inhalt), RAND + 32, y); doc.text(b.massstab, RAND + 170, y, { align: 'right' });
    y += 4.6;
    if (y > H - 50) break;
  }
}

function kennzahlenSeite(doc: jsPDF, { p }: Kontext) {
  let y = OBEN + 4;
  const x = RAND;
  const zeile = (xx: number, t: string, w: string, fett = false) => {
    doc.setFont('helvetica', fett ? 'bold' : 'normal'); doc.setFontSize(8.5); doc.setTextColor(20);
    doc.text(sauber(t), xx, y); doc.text(sauber(w), xx + 95, y, { align: 'right' }); y += 4.4;
  };
  doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.text('Wohnungsliste', x, y); y += 5.5;
  for (const w of p.wohnungen.slice(0, 40)) zeile(x, `${w.nr}  ${w.geschoss}  ${de(w.zimmer, 1)} Zi`, `${de(w.hnf, 1)} m²${w.aussenplatz ? ` · ${wohnungPlatz(w)} ${de(w.balkon, 1)}` : ''}`);
  if (p.wohnungen.length > 40) zeile(x, `… und ${p.wohnungen.length - 40} weitere`, '');
  zeile(x, `${p.wohnungen.length} Wohnungen`, `${de(p.flaechen.HNF)} m²`, true);
  y = OBEN + 4;
  const x2 = RAND + 110;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.text('Flächen nach SIA 416', x2, y); y += 5.5;
  const f = p.flaechen;
  for (const [t, w] of [['HNF', f.HNF], ['NNF', f.NNF], ['VF', f.VF], ['FF', f.FF], ['Loggien', f.AF], ['KF', f.KF]] as const) zeile(x2, t, `${de(w)} m² · ${de((w / f.GF) * 100)} %`);
  zeile(x2, 'GF', `${de(f.GF)} m²`, true);
  y += 4;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.text('Annahmen', x2, y); y += 5;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5);
  for (const a of p.annahmen) (doc.splitTextToSize(sauber(`${a.titel}: ${a.wert}. ${a.herkunft.quelle}`), 95) as string[]).forEach(z => { if (y < H - 20) { doc.text(z, x2, y); y += 3.4; } });
  y = OBEN + 4;
  const x3 = RAND + 220;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.text('Befunde', x3, y); y += 5.5;
  doc.setFontSize(7.5);
  // Was offen oder verletzt ist, zuerst: sonst fiel der Zugang über Stufen unten weg.
  const liste = [...p.befunde].sort((a, b) => Number(a.ok) - Number(b.ok) || Number(b.hart) - Number(a.hart));
  for (const [i, b] of liste.entries()) {
    doc.setFont('helvetica', b.ok ? 'normal' : 'bold');
    const zeilen = doc.splitTextToSize(sauber(`${b.ok ? 'eingehalten' : b.hart ? 'VERLETZT' : 'Hinweis'}: ${b.regel}. ${b.ist}; verlangt ${b.soll}. ${b.quelle.art}: ${b.quelle.text}`), 170) as string[];
    if (y + zeilen.length * 3.4 > H - 60) { doc.setFont('helvetica', 'normal'); doc.text(sauber(`… und ${liste.length - i} weitere, alle in der Studie.`), x3, y); break; }
    zeilen.forEach(z => { doc.text(z, x3, y); y += 3.4; });
    y += 0.8;
  }
}

const SEITEN: Record<BlattArt, (doc: jsPDF, k: Kontext) => void> = {
  inhalt: inhaltSeite, situation: (d, k) => lageplan(d, k, false), grundriss: grundrissSeite, dach: dachSeite, schnitt: schnittSeite,
  ansicht: ansichtSeite, detail: detailSeite, umgebung: (d, k) => lageplan(d, k, true), kennzahlen: kennzahlenSeite,
};

export async function plansetSpeichern(p: Bauprojekt, v: Variante, name: string): Promise<void> {
  planset(p, v, name).save(`${name.replace(/Auitekt/g, 'Projektstudie')}.pdf`);
}
