import { jsPDF } from 'jspdf';
import type { Punkt } from '@/lib/architekt/geometrie';
import { HINWEIS } from '@/lib/architekt/studie';
import type { Bauprojekt, Grundriss, Haus, Raum } from '@/lib/architekt/projekt/typen';
import { kernRaeume } from '@/lib/architekt/projekt/kern';
import type { Variante } from '@/lib/architekt/typen';
import { ansichten } from '@/lib/architekt/projekt/ansicht';
import { fassadenschnitt } from '@/lib/architekt/projekt/fassadenschnitt';
import { bodenkote, innenkette, massText, oeffnungskette } from '@/lib/architekt/projekt/masse';
import { wohnungMoebel } from '@/lib/architekt/projekt/moebel';
import { planfolge, plankopf, type Blatt, type BlattArt, type PlankopfFelder } from '@/lib/architekt/projekt/plankopf';
import { schnittB, schnittmarken } from '@/lib/architekt/projekt/schnitt-b';
import { raumstempel, wohnungKurz } from '@/lib/architekt/projekt/stempel';
import { AUFBAU_QUELLE, DECKE_DICKE, SCHRAFFUR, WANDAUFBAUTEN, wandDicke } from '@/lib/architekt/projekt/wand';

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
/** 1:200: ein Meter sind fünf Millimeter. */
const M200 = 5;
const sauber = (s: string) => s.replace(/≥\s?/g, 'mind. ').replace(/≤\s?/g, 'höchstens ').replace(/[–—]/g, '-').replace(/[«»]/g, '"').replace(/·/g, '·');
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

/** Zeichnet einen Grundriss 1:200 mit der linken oberen Ecke des Hauses bei (x0, y0), Wohnseite unten. */
function grundrissZeichnen(doc: jsPDF, haus: Haus, g: Grundriss, x0: number, y0: number) {
  const P = (p: Punkt): Punkt => [x0 + p[0] * M200, y0 + p[1] * M200];
  const raeume: Raum[] = [...g.kerne.flatMap(c => kernRaeume(c)), ...g.wohnungen.flatMap(w => w.raeume), ...g.frei];
  // Erst alles schwarz (geschnittene Wände), dann die Räume hell darüber: was schwarz bleibt, ist Wand.
  doc.setFillColor(20, 20, 20);
  for (const v of g.aussen) vieleck(doc, v[0].map(P), 'F');
  for (const r of raeume) {
    const grau = r.flaechenart === 'VF' ? 238 : r.flaechenart === 'NNF' || r.flaechenart === 'FF' ? 245 : 255;
    doc.setFillColor(grau, grau, grau);
    vieleck(doc, r.umriss.map(P), 'F');
  }
  // Loggien offen zur Fassade, mit Brüstung.
  doc.setDrawColor(20); doc.setLineWidth(0.35);
  for (const l of raeume.filter(r => r.art === 'loggia')) {
    const t = l.teile[0];
    doc.setFillColor(255, 255, 255);
    vieleck(doc, [[t.x0, t.y0], [t.x1, t.y0], [t.x1, t.y1 + 0.4], [t.x0, t.y1 + 0.4]].map(p => P(p as Punkt)), 'F');
    const a = P([t.x0, t.y1 + 0.4]), b = P([t.x1, t.y1 + 0.4]);
    doc.line(a[0], a[1], b[0], b[1]);
  }
  // Fenster: Leibung weiss, Glas als Linie.
  doc.setLineWidth(0.15);
  for (const r of raeume) for (const f of r.fenster) {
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
    const rad = t.breite * M200;
    for (let i = 0; i < 8; i++) {
      const u = a0 + (d * i) / 8, v = a0 + (d * (i + 1)) / 8;
      doc.line(A[0] + rad * Math.cos(u), A[1] + rad * Math.sin(u), A[0] + rad * Math.cos(v), A[1] + rad * Math.sin(v));
    }
  }
  // Treppen und Lifte.
  doc.setLineWidth(0.12);
  for (const c of g.kerne) {
    for (const l of c.laeufe) {
      for (const [p, q] of l.stufen) { const a = P(p), b = P(q); doc.line(a[0], a[1], b[0], b[1]); }
      const a = P(l.lauflinie[0]), b = P(l.lauflinie[l.lauflinie.length - 1]);
      doc.line(a[0], a[1], b[0], b[1]);
      doc.circle(b[0], b[1], 0.5, 'F');
    }
    if (c.lift) {
      const t = c.lift.teile[0], a = P([t.x0, t.y0]), b = P([t.x1, t.y1]);
      doc.line(a[0], a[1], b[0], b[1]); doc.line(a[0], b[1], b[0], a[1]);
    }
  }
  // Möbel dünn.
  doc.setDrawColor(90); doc.setLineWidth(0.08);
  for (const w of g.wohnungen) for (const m of wohnungMoebel(w)) for (const x of m.moebel) { const a = P([x.r.x0, x.r.y0]), b = P([x.r.x1, x.r.y1]); doc.rect(a[0], a[1], b[0] - a[0], b[1] - a[1], 'S'); }
  doc.setDrawColor(20);
  // Raumstempel: Nummer, Name, Fläche mit zwei Stellen, FF und RH (stempel.ts).
  const hoehe = g.geschoss.bis - g.geschoss.von;
  const stempel = new Map<Raum, ReturnType<typeof raumstempel>>();
  for (const w of g.wohnungen) w.raeume.forEach((r, i) => stempel.set(r, raumstempel(r, wohnungKurz(w.nr), i + 1, hoehe)));
  g.kerne.flatMap(c => kernRaeume(c)).forEach((r, i) => stempel.set(r, raumstempel(r, 'TH', i + 1, hoehe)));
  doc.setTextColor(20);
  for (const r of raeume) {
    if (r.art === 'schacht' || r.art === 'technik' || r.art === 'lift' || (r.art === 'loggia' && r.m2 < 3)) continue;
    const t = r.teile.reduce((a, q) => ((q.x1 - q.x0) * (q.y1 - q.y0) > (a.x1 - a.x0) * (a.y1 - a.y0) ? q : a));
    const m = P([(t.x0 + t.x1) / 2, (t.y0 + t.y1) / 2]);
    const breiteMm = (t.x1 - t.x0) * M200;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(6.5);
    const name = r.name === 'Wohnen/Essen/Küche' && breiteMm < 22 ? 'Wohnen' : r.name;
    if (doc.getTextWidth(name) < breiteMm - 1) doc.text(sauber(name), m[0], m[1] - 0.6, { align: 'center' });
    const st = stempel.get(r);
    doc.setTextColor(90);
    doc.text(st ? st.flaeche : `${de(r.m2, 2)} m²`, m[0], m[1] + 2.4, { align: 'center' });
    if (st) {
      doc.setFontSize(5);
      const z = `${st.nr} · ${st.ff != null ? `FF ${de(st.ff, 2)} · ` : ''}RH ${de(st.rh, 2)}${st.ok === false ? ' · FF < 10 %' : ''}`;
      if (doc.getTextWidth(z) < breiteMm - 1) { if (st.ok === false) doc.setTextColor(190, 30, 30); doc.text(z, m[0], m[1] + 4.6, { align: 'center' }); }
    }
    doc.setTextColor(20);
  }
  for (const w of g.wohnungen) {
    const wek = w.raeume.find(r => r.art === 'wohnen');
    if (!wek) continue;
    const t = wek.teile.reduce((a, q) => ((q.x1 - q.x0) * (q.y1 - q.y0) > (a.x1 - a.x0) * (a.y1 - a.y0) ? q : a));
    const m = P([(t.x0 + t.x1) / 2, (t.y0 + t.y1) / 2]);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5);
    doc.text(`${w.nr} · ${de(w.zimmer, 1)} Zi`, m[0], m[1] - 4.5, { align: 'center' });
  }
  // Masse aussen: Länge und Tiefe.
  doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setLineWidth(0.15);
  const L = haus.koerper.laenge, T = haus.koerper.tiefe;
  const yM = y0 - 5;
  doc.line(x0, yM, x0 + L * M200, yM);
  doc.text(`${de(L, 2)} m`, x0 + (L * M200) / 2, yM - 1.2, { align: 'center' });
  const xM = x0 - 5;
  doc.line(xM, y0, xM, y0 + T * M200);
  doc.text(`${de(T, 2)} m`, xM - 1.2, y0 + (T * M200) / 2, { align: 'right' });
  // Vor der Wohnseite: Öffnungskette und Innenkette, Masse im Format «2.49⁵» (Helvetica kennt die hochgestellte 5 nicht: «5» klein).
  const ketten: [number[], number][] = [[oeffnungskette(g, 'vorn', haus), 6], [innenkette(g, 'x', g.band.y1 - 1, haus), 13]];
  for (const [pk, ab] of ketten) {
    const yk = y0 + T * M200 + ab;
    doc.setLineWidth(0.12); doc.line(x0 + pk[0] * M200, yk, x0 + pk[pk.length - 1] * M200, yk);
    pk.forEach((q, i) => {
      doc.line(x0 + q * M200 - 0.6, yk + 0.6, x0 + q * M200 + 0.6, yk - 0.6);
      if (i === 0) return;
      const t = massText(q - pk[i - 1]), halb = t.endsWith('⁵'), haupt = halb ? t.slice(0, -1) : t;
      doc.setFontSize(5.5);
      const xm = x0 + ((q + pk[i - 1]) / 2) * M200;
      if (doc.getTextWidth(t) > (q - pk[i - 1]) * M200 - 0.5) return;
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
    doc.rect(x + i * 2.5 * M200, y, 2.5 * M200, 1.5, 'FD');
  }
  doc.setFontSize(7); doc.setTextColor(20);
  doc.text('0', x, y + 5, { align: 'center' }); doc.text('5', x + 5 * M200, y + 5, { align: 'center' }); doc.text('10 m', x + 10 * M200, y + 5, { align: 'center' });
  doc.text('Massstab 1:200 (auf A3 gedruckt)', x + 10 * M200 + 8, y + 1.5);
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
  const blaetter = planfolge(p);
  const h0 = p.haeuser[0];
  const eg0 = h0.koerper.geschosse.find(g => g.name === 'Erdgeschoss') ?? h0.koerper.geschosse[0];
  const kote = h0.koerper.kote == null ? null : h0.koerper.kote + eg0.von;
  blaetter.forEach((bl, nr) => {
    if (nr > 0) doc.addPage('a3', 'landscape');
    const haus = bl.haus != null ? p.haeuser[bl.haus] : h0;
    kopf(doc, `${titel} · ${bl.inhalt}`, `Variante "${v.titel}" · ${p.wohnungen.length} Wohnungen · ${de(p.flaechen.HNF)} m² HNF nach SIA 416 · ${bl.massstab}`, nr + 1);
    plankopfZeichnen(doc, plankopf(bl, titel, kote, v.parzellen, datum));
    const zeichnen = SEITEN[bl.art];
    zeichnen(doc, { p, v, bl, haus, blaetter });
  });
  return doc;
}

interface Kontext { p: Bauprojekt; v: Variante; bl: Blatt; haus: Haus; blaetter: Blatt[] }
const OBEN = RAND + 18;

/** Situation und Umgebung: Grundstück, Baufeld, Häuser; in der Umgebung dazu Sitzplätze, Gärten und Eingänge. */
function lageplan(doc: jsPDF, { p, v }: Kontext, umgebung: boolean) {
  const box = { x: RAND, y: OBEN, b: B - 2 * RAND - 140, h: H - OBEN - RAND - 12 };
  const alle = v.baufeld.grundstueck.flatMap(vv => vv[0]);
  const xs = alle.map(q => q[0]), ys = alle.map(q => q[1]);
  const [mx0, mx1, my0, my1] = [Math.min(...xs) - 10, Math.max(...xs) + 10, Math.min(...ys) - 10, Math.max(...ys) + 10];
  // 1:500: ein Meter sind zwei Millimeter; passt es nicht, verkleinert (steht dabei).
  const s = Math.min(2, box.b / (mx1 - mx0), box.h / (my1 - my0));
  const Q = (q: Punkt): Punkt => [box.x + (q[0] - mx0) * s, box.y + (my1 - q[1]) * s];
  doc.setDrawColor(20); doc.setLineWidth(0.3); doc.setLineDashPattern([3, 1, 0.5, 1], 0);
  for (const vv of v.baufeld.grundstueck) vieleck(doc, vv[0].map(Q), 'S');
  doc.setLineDashPattern([], 0);
  if (!umgebung) { doc.setLineWidth(0.15); doc.setDrawColor(120); for (const vv of v.baufeld.flaeche) vieleck(doc, vv[0].map(Q), 'S'); }
  if (umgebung && p.aussen) {
    doc.setFillColor(214, 236, 220);
    for (const g of p.aussen.gaerten) for (const vv of g.garten) vieleck(doc, vv[0].map(Q), 'F');
    doc.setFillColor(235, 235, 235);
    for (const g of p.aussen.gaerten) for (const vv of g.sitzplatz) vieleck(doc, vv[0].map(Q), 'F');
    doc.setDrawColor(20); doc.setLineWidth(0.3);
    for (const e of p.aussen.eingaenge) { if (e.weg) for (let i = 1; i < e.weg.length; i++) { const a = Q(e.weg[i - 1]), b = Q(e.weg[i]); doc.line(a[0], a[1], b[0], b[1]); } const t = Q(e.tuer); doc.setFillColor(20, 20, 20); vieleck(doc, [[t[0], t[1] - 1.6], [t[0] + 1.4, t[1] + 1], [t[0] - 1.4, t[1] + 1]], 'F'); }
  }
  doc.setFillColor(30, 30, 30);
  for (const k of v.koerper) vieleck(doc, k.geschosse.find(g => g.art === 'voll')!.umriss.map(Q), 'F');
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(60);
  const text = umgebung
    ? `Umgebung: Gärten grün, Sitzplätze grau, Hauseingang mit Dreieck und Weg zur Strasse. Frei für Spiel und Erholung ${de(p.aussen?.frei.m2 ?? 0)} m².`
    : `Situation: Grundstück ${de(v.grundstueckM2)} m² (Kat.-Nr. ${v.parzellen.join(', ')}), Parzellengrenze strichpunktiert, Baufeld grau, Häuser schwarz. Norden oben.`;
  doc.text(sauber(text), box.x, H - RAND - 4 - 12);
  doc.setFont('helvetica', 'bold'); doc.text(s >= 2 - 1e-9 ? 'Massstab 1:500' : `Massstab 1:${de(1000 / s)} (verkleinert)`, box.x, H - RAND - 4 - 7);
}

function grundrissSeite(doc: jsPDF, { p, bl, haus }: Kontext) {
  const g = haus.grundrisse[bl.geschoss!];
  const L = haus.koerper.laenge, T = haus.koerper.tiefe;
  const x0 = Math.max(RAND + 14, (B - L * M200) / 2), y0 = OBEN + 16;
  if (L * M200 > B - 2 * RAND - 20 || T * M200 > H - 80) { doc.setFontSize(9); doc.text('Das Haus ist für 1:200 auf A3 zu gross; der Plan ist verkleinert.', RAND, OBEN); }
  grundrissZeichnen(doc, haus, g, x0, y0);
  // Schnittmarken, auf jedem Geschoss gleich.
  doc.setDrawColor(20); doc.setLineWidth(0.25); doc.setLineDashPattern([4, 1, 1, 1], 0);
  for (const m of schnittmarken(haus, bl.haus === 0)) {
    const xm = x0 + m.x * M200;
    doc.line(xm, y0 - 8, xm, y0 + T * M200 + 8);
    doc.setLineDashPattern([], 0);
    for (const ym of [y0 - 8, y0 + T * M200 + 8]) { doc.circle(xm, ym, 2.4, 'S'); doc.setFontSize(7); doc.setFont('helvetica', 'bold'); doc.text(m.buchstabe, xm, ym + 1, { align: 'center' }); doc.line(xm - 2.4, ym, xm - 6, ym); vieleck(doc, [[xm - 6, ym - 1], [xm - 7.5, ym], [xm - 6, ym + 1]], 'FD'); }
    doc.setLineDashPattern([4, 1, 1, 1], 0);
  }
  doc.setLineDashPattern([], 0);
  nordpfeil(doc, haus, B - RAND - 140, H - RAND - 20);
  massstab(doc, RAND, H - 20);
  const bk = bodenkote(g, haus);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(20);
  doc.text(sauber(`${bk.fb}${bk.absolut ? ` = ${bk.absolut}` : ''} · RH ${de(g.geschoss.bis - g.geschoss.von - DECKE_DICKE, 2)} m`), x0, y0 + T * M200 + 21);
  let yl = y0 + T * M200 + 27;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5);
  for (const w of g.wohnungen) {
    if (yl > H - 50) break;
    doc.text(sauber(`${w.nr}: ${de(w.zimmer, 1)} Zimmer, HNF ${de(w.hnf, 1)} m², NNF ${de(w.nnf, 1)} m²${w.balkon ? `, Loggia ${de(w.balkon, 1)} m²` : ''}, Fenster nach ${w.ausrichtung.join(' ')}`), x0, yl); yl += 3.8;
  }
  void p;
}

function dachSeite(doc: jsPDF, { haus }: Kontext) {
  const L = haus.koerper.laenge, T = haus.koerper.tiefe;
  const x0 = Math.max(RAND + 14, (B - L * M200) / 2), y0 = OBEN + 16;
  const oben = [...haus.grundrisse].sort((a, b) => b.geschoss.bis - a.geschoss.bis);
  const voll = haus.grundrisse.filter(g => g.geschoss.art === 'voll').sort((a, b) => b.geschoss.bis - a.geschoss.bis)[0];
  const P = (q: Punkt): Punkt => [x0 + q[0] * M200, y0 + q[1] * M200];
  doc.setDrawColor(20); doc.setLineWidth(0.5);
  for (const vv of voll.aussen) vieleck(doc, vv[0].map(P), 'S');
  doc.setLineWidth(0.15); doc.rect(x0 + 0.3 * M200, y0 + 0.3 * M200, (L - 0.6) * M200, (T - 0.6) * M200, 'S');
  if (oben[0].geschoss.art === 'attika') {
    doc.setFillColor(225, 225, 225);
    for (const vv of oben[0].aussen) vieleck(doc, vv[0].map(P), 'FD');
    doc.setFontSize(7.5); doc.setTextColor(20); doc.text('Attika, Dach begrünt', x0 + (L * M200) / 2, y0 + (T * M200) / 2, { align: 'center' });
  }
  doc.setFontSize(8);
  doc.text(sauber(`Flachdach extensiv begrünt, Dachrand 0.30 m. OK Dachrand +${de(Math.max(...haus.koerper.geschosse.map(g => g.bis)) + 0.3, 2)}.`), x0, y0 + T * M200 + 12);
  nordpfeil(doc, haus, B - RAND - 140, H - RAND - 20);
  massstab(doc, RAND, H - 20);
}

function schnittSeite(doc: jsPDF, { bl, haus }: Kontext) {
  const T = haus.koerper.tiefe;
  const unten = H - 60, x0 = (B - T * M200) / 2;
  if (bl.schnitt === 'B') {
    const sb = schnittB(haus);
    if (!sb) return;
    doc.setFillColor(20, 20, 20);
    for (const g of sb.geschosse) {
      const yo = unten - g.bis * M200, yu = unten - g.von * M200;
      doc.rect(x0 + g.t0 * M200, yu - sb.decke * M200, (g.t1 - g.t0) * M200, sb.decke * M200, 'F');
      doc.rect(x0 + g.t0 * M200, yo, sb.wand * M200, yu - yo, 'F');
      doc.rect(x0 + (g.t1 - sb.wand) * M200, yo, sb.wand * M200, yu - yo, 'F');
      doc.setFontSize(7.5); doc.setTextColor(20);
      const rel = Math.abs(g.von) < 0.005 ? `±0.00${sb.kote != null ? ` = ${de(sb.kote + sb.eg, 2)} m ü. M.` : ''}` : `${g.von > 0 ? '+' : '-'}${de(Math.abs(g.von), 2)}`;
      doc.text(sauber(`${rel}  ${g.name} · RH ${de(g.bis - g.von - sb.decke, 2)}`), x0 + T * M200 + 8, yu - 1);
    }
    const top = sb.geschosse[sb.geschosse.length - 1];
    doc.rect(x0 + top.t0 * M200, unten - (top.bis + sb.decke) * M200, (top.t1 - top.t0) * M200, sb.decke * M200, 'F');
    for (const l of sb.laeufe) {
      doc.setLineWidth(l.geschnitten ? 0.5 : 0.15); doc.setDrawColor(l.geschnitten ? 20 : 130);
      for (let i = 1; i < l.punkte.length; i++) { const a = l.punkte[i - 1], b = l.punkte[i]; doc.line(x0 + a[0] * M200, unten - a[1] * M200, x0 + b[0] * M200, unten - b[1] * M200); }
    }
  } else {
    const gs = haus.koerper.geschosse;
    for (const g of gs) {
      const ta = g.art === 'attika' ? Math.hypot(g.umriss[2][0] - g.umriss[1][0], g.umriss[2][1] - g.umriss[1][1]) : T;
      const a = x0 + ((T - ta) / 2) * M200, b = a + ta * M200;
      const yo = unten - g.bis * M200, yu = unten - g.von * M200;
      doc.setFillColor(20, 20, 20);
      doc.rect(a, yo, b - a, DECKE_DICKE * M200, 'F');
      doc.rect(a, yo, 0.4 * M200, yu - yo, 'F');
      doc.rect(b - 0.4 * M200, yo, 0.4 * M200, yu - yo, 'F');
      doc.setFontSize(7.5); doc.setTextColor(20);
      doc.text(`${g.von === 0 ? '±0.00' : `${g.von > 0 ? '+' : '-'}${Math.abs(g.von).toFixed(2)}`}  ${sauber(g.name)}`, x0 + T * M200 + 8, yu - 1);
    }
    doc.rect(x0, unten, T * M200, DECKE_DICKE * M200, 'F');
  }
  // Erdreich über die ganze Breite, 45° schraffiert, unter dem Gelände (0.30 m unter EG).
  const yg = unten + 0.3 * M200;
  doc.setDrawColor(20); doc.setLineWidth(0.25); doc.line(RAND, yg, B - RAND - 140, yg);
  schraffieren(doc, RAND, yg, B - 2 * RAND - 140, 14, 'erde');
  massstab(doc, RAND, H - 20);
}

function ansichtSeite(doc: jsPDF, { p, haus }: Kontext) {
  const bilder = ansichten(haus, p.wand ?? 0.4, null);
  const feldB = (B - 2 * RAND) / 2, feldH = (H - OBEN - RAND - 40) / 2;
  bilder.forEach((a, i) => {
    const s = Math.min(M200, (feldB - 30) / (a.breite + 12), (feldH - 14) / ((a.dachform.art === 'sattel' ? a.dachform.first : a.dach) + 4));
    const ox = RAND + (i % 2) * feldB + 6 * s + 6, base = OBEN + Math.floor(i / 2) * feldH + feldH - 10;
    const X = (u: number) => ox + u * s, Z = (z: number) => base - z * s;
    doc.setDrawColor(20); doc.setLineWidth(0.2);
    for (const g of a.geschosse) { const c = g.zurueck ? 245 : 232; doc.setFillColor(c, c, c); doc.rect(X(g.u0), Z(g.z1), (g.u1 - g.u0) * s, (g.z1 - g.z0) * s, 'FD'); }
    doc.setFillColor(60, 70, 85);
    a.fenster.forEach((f, j) => {
      doc.rect(X(f.u0), Z(f.z1), (f.u1 - f.u0) * s, (f.z1 - f.z0) * s, 'F');
      const st = a.storen[j]; if (st) { doc.setFillColor(140, 140, 140); doc.rect(X(st.u0), Z(st.z1), (st.u1 - st.u0) * s, (st.z1 - st.z0) * s, 'F'); } doc.setFillColor(60, 70, 85);
    });
    doc.setFillColor(170, 170, 170); vieleck(doc, a.sockel.map(([u, z]) => [X(u), Z(z)] as Punkt), 'F');
    doc.setLineWidth(0.35); doc.line(X(-6), Z(a.gelaende[0]), X(0), Z(a.gelaende[0])); doc.line(X(0), Z(a.gelaende[0]), X(a.breite), Z(a.gelaende[1])); doc.line(X(a.breite), Z(a.gelaende[1]), X(a.breite + 6), Z(a.gelaende[1]));
    doc.setFillColor(110, 110, 110); for (const z of a.gesimse) doc.rect(X(0), Z(z) - 0.12 * s, a.breite * s, 0.24 * s, 'F');
    const df = a.dachform;
    if (df.art === 'sattel') { doc.setFillColor(150, 105, 90); vieleck(doc, (df.giebel ? [[0, a.dach - 0.3], [a.breite / 2, df.first], [a.breite, a.dach - 0.3]] : [[0, a.dach - 0.3], [a.breite, a.dach - 0.3], [a.breite, df.first], [0, df.first]]).map(([u, z]) => [X(u), Z(z)] as Punkt), 'FD'); }
    else { doc.setLineWidth(0.6); doc.line(X(0), Z(a.dach), X(a.breite), Z(a.dach)); }
    doc.setFontSize(6.5); doc.setTextColor(20);
    for (const k of a.koten) doc.text(sauber(k.text), X(a.breite) + 2, Z(k.z) - 0.5);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.text(sauber(`ANSICHT ${a.richtung.toUpperCase()}`), X(0), base + 6);
    doc.setFont('helvetica', 'normal');
  });
  massstab(doc, RAND, H - 20);
}

function detailSeite(doc: jsPDF, { p, haus }: Kontext) {
  const wand = Object.values(WANDAUFBAUTEN).find(w => Math.abs(wandDicke(w) - (p.wand ?? 0)) < 0.005) ?? WANDAUFBAUTEN.putz;
  const g = haus.koerper.geschosse.find(x => x.art === 'voll');
  const eg = haus.koerper.geschosse.find(x => x.name === 'Erdgeschoss')?.von ?? 0;
  const f = fassadenschnitt(wand, g ? g.bis - g.von : 3, { geschosse: haus.koerper.geschosse.filter(x => x.art === 'voll').length, kote: haus.koerper.kote == null ? null : haus.koerper.kote + eg, attika: haus.koerper.geschosse.some(x => x.art === 'attika') });
  const [fx0, fz0, , fz1] = f.rahmen;
  // 1:20: ein Meter sind 50 mm; zu hoch für das Blatt: verkleinert.
  const s = Math.min(50, (H - OBEN - RAND - 30) / (fz1 - fz0));
  const ox = RAND + 20 - fx0 * s, oz = OBEN + 6 + fz1 * s;
  for (const q of f.schichten) {
    if (q.ecken) { doc.setFillColor(235, 235, 235); doc.setDrawColor(20); doc.setLineWidth(0.15); vieleck(doc, q.ecken.map(([ex, ez]) => [ox + ex * s, oz - ez * s] as Punkt), 'FD'); continue; }
    const x = ox + q.x0 * s, y = oz - q.z1 * s, w = (q.x1 - q.x0) * s, h = (q.z1 - q.z0) * s;
    doc.setFillColor(255, 255, 255); doc.rect(x, y, w, h, 'F');
    schraffieren(doc, x, y, w, h, SCHRAFFUR[q.stoff].muster);
    doc.setDrawColor(20); doc.setLineWidth(0.15); doc.rect(x, y, w, h, 'S');
  }
  // Positionen mit Hinweislinie, rechts neben dem Schnitt; Koten links (wie im Bild, Fassadenschnitt.tsx).
  const [, , fx1] = f.rahmen;
  const spalte = ox + (fx1 + 0.3) * s, ziele = [...f.positionen].sort((a, b) => b.z - a.z), lage: number[] = [];
  ziele.forEach((q, i) => { const yy = oz - q.z * s; lage[i] = i === 0 ? yy : Math.max(yy, lage[i - 1] + 3.2); });
  doc.setFontSize(7); doc.setTextColor(20); doc.setLineWidth(0.1);
  ziele.forEach((q, i) => { doc.line(ox + q.x * s, oz - q.z * s, spalte - 1, lage[i]); doc.text(String(q.nr), spalte, lage[i] + 1); });
  for (const k of f.koten) { doc.line(ox + (fx0 - 0.9) * s, oz - k.z * s, ox + fx0 * s, oz - k.z * s); doc.text(sauber(k.text), ox + (fx0 - 0.9) * s, oz - k.z * s - 0.8); }
  doc.setFontSize(8); doc.setTextColor(20);
  doc.text(s >= 50 - 1e-9 ? 'Massstab 1:20' : `Massstab 1:${de(1000 / s)} (verkleinert)`, RAND + 20, H - RAND - 8);
  let y = OBEN + 8; const x = RAND + 200;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.text('Legende', x, y); y += 5;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8);
  for (const l of f.legende) { doc.setDrawColor(20); doc.setFillColor(255, 255, 255); doc.rect(x, y - 3, 8, 4, 'FD'); schraffieren(doc, x, y - 3, 8, 4, SCHRAFFUR[l.stoff].muster); doc.text(sauber(l.name), x + 11, y); y += 5.5; }
  y += 3;
  doc.setFont('helvetica', 'bold'); doc.text('Positionen', x, y); y += 4; doc.setFont('helvetica', 'normal');
  for (const q of f.positionen) { doc.text(String(q.nr), x + 3, y, { align: 'right' }); doc.text(sauber(q.name), x + 5, y); if (q.dicke != null) doc.text(`${de(q.dicke * 100, q.dicke * 100 % 1 ? 1 : 0)} cm`, x + 95, y, { align: 'right' }); y += 3.4; }
  y += 2;
  doc.setFontSize(7); doc.setTextColor(90);
  (doc.splitTextToSize(sauber(AUFBAU_QUELLE.text), 100) as string[]).forEach(z => { doc.text(z, x, y); y += 3.2; });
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
  for (const w of p.wohnungen.slice(0, 40)) zeile(x, `${w.nr}  ${w.geschoss}  ${de(w.zimmer, 1)} Zi`, `${de(w.hnf, 1)} m²${w.balkon ? ` · Loggia ${de(w.balkon, 1)}` : ''}`);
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
  for (const b of p.befunde) {
    doc.setFont('helvetica', b.ok ? 'normal' : 'bold');
    const zeilen = doc.splitTextToSize(sauber(`${b.ok ? 'eingehalten' : b.hart ? 'VERLETZT' : 'Hinweis'}: ${b.regel}. ${b.ist}; verlangt ${b.soll}. ${b.quelle.art}: ${b.quelle.text}`), 170) as string[];
    if (y + zeilen.length * 3.4 > H - 60) break;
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
