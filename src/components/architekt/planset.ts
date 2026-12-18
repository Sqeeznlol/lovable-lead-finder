import { jsPDF } from 'jspdf';
import type { Punkt } from '@/lib/architekt/geometrie';
import { HINWEIS } from '@/lib/architekt/studie';
import type { Bauprojekt, Grundriss, Haus, Raum } from '@/lib/architekt/projekt/typen';
import { kernRaeume } from '@/lib/architekt/projekt/kern';
import type { Variante } from '@/lib/architekt/typen';

/**
 * Das Planset des Bauprojekts als PDF, A3 quer: eine Übersicht (Lageplan,
 * Wohnungsliste, Flächen, Befunde, Annahmen), je Geschoss jedes Hauses ein
 * Grundriss 1:200 und ein Schnitt 1:200. Gesetzt mit jsPDF, jede Zeile
 * echter Text.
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
  // Raumstempel: Name und Fläche.
  doc.setTextColor(20);
  for (const r of raeume) {
    if (r.art === 'schacht' || r.art === 'technik' || r.art === 'lift' || (r.art === 'loggia' && r.m2 < 3)) continue;
    const t = r.teile.reduce((a, q) => ((q.x1 - q.x0) * (q.y1 - q.y0) > (a.x1 - a.x0) * (a.y1 - a.y0) ? q : a));
    const m = P([(t.x0 + t.x1) / 2, (t.y0 + t.y1) / 2]);
    const breiteMm = (t.x1 - t.x0) * M200;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(6.5);
    const name = r.name === 'Wohnen/Essen/Küche' && breiteMm < 22 ? 'Wohnen' : r.name;
    if (doc.getTextWidth(name) < breiteMm - 1) doc.text(sauber(name), m[0], m[1] - 0.6, { align: 'center' });
    doc.setTextColor(90);
    doc.text(`${de(r.m2, 1)} m²`, m[0], m[1] + 2.4, { align: 'center' });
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

/** Das Planset. Seiten: Übersicht, je Haus und Geschoss ein Grundriss, je Haus ein Schnitt. */
export function planset(p: Bauprojekt, v: Variante, name: string): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a3', orientation: 'landscape' });
  let seite = 1;
  const titel = name.replace(/Auitekt/g, 'Projektstudie');
  kopf(doc, titel, `Variante "${v.titel}" · ${p.wohnungen.length} Wohnungen · ${de(p.flaechen.HNF)} m² Hauptnutzfläche nach SIA 416`, seite);

  // ---- Übersicht: Lageplan links, Listen rechts.
  const box = { x: RAND, y: RAND + 18, b: 170, h: 170 };
  const alle = v.baufeld.grundstueck.flatMap(vv => vv[0]);
  const xs = alle.map(q => q[0]), ys = alle.map(q => q[1]);
  const [mx0, mx1, my0, my1] = [Math.min(...xs) - 8, Math.max(...xs) + 8, Math.min(...ys) - 8, Math.max(...ys) + 8];
  const s = Math.min(box.b / (mx1 - mx0), box.h / (my1 - my0));
  const Q = (q: Punkt): Punkt => [box.x + (q[0] - mx0) * s, box.y + (my1 - q[1]) * s];
  doc.setDrawColor(20); doc.setLineWidth(0.3);
  for (const vv of v.baufeld.grundstueck) vieleck(doc, vv[0].map(Q), 'S');
  doc.setLineWidth(0.15); doc.setDrawColor(120);
  for (const vv of v.baufeld.flaeche) vieleck(doc, vv[0].map(Q), 'S');
  doc.setFillColor(30, 30, 30);
  for (const k of v.koerper) vieleck(doc, k.geschosse.find(g => g.art === 'voll')!.umriss.map(Q), 'F');
  doc.setFontSize(8); doc.setTextColor(90);
  doc.text(sauber(`Lageplan: Grundstück ${de(v.grundstueckM2)} m², Baufeld grau, Häuser schwarz. Norden oben. Massstab 1:${de(1 / s * 1000, 0)}.`), box.x, box.y + box.h + 6);

  let y = RAND + 20;
  const x = RAND + 185;
  const zeile = (t: string, w: string, fett = false) => {
    doc.setFont('helvetica', fett ? 'bold' : 'normal'); doc.setFontSize(8.5); doc.setTextColor(20);
    doc.text(sauber(t), x, y); doc.text(sauber(w), x + 95, y, { align: 'right' }); y += 4.4;
  };
  doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.text('Wohnungsliste', x, y); y += 5.5;
  for (const w of p.wohnungen.slice(0, 36)) zeile(`${w.nr}  ${w.geschoss}  ${de(w.zimmer, 1)} Zi`, `${de(w.hnf, 1)} m²${w.balkon ? ` · Loggia ${de(w.balkon, 1)}` : ''}`);
  if (p.wohnungen.length > 36) zeile(`… und ${p.wohnungen.length - 36} weitere`, '');
  zeile(`${p.wohnungen.length} Wohnungen`, `${de(p.flaechen.HNF)} m²`, true);

  y = RAND + 20;
  const x2 = RAND + 295;
  const zeile2 = (t: string, w: string, fett = false) => {
    doc.setFont('helvetica', fett ? 'bold' : 'normal'); doc.setFontSize(8.5); doc.setTextColor(20);
    doc.text(sauber(t), x2, y); doc.text(sauber(w), x2 + 100, y, { align: 'right' }); y += 4.4;
  };
  doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.text('Flächen nach SIA 416', x2, y); y += 5.5;
  const f = p.flaechen;
  for (const [t, w] of [['HNF', f.HNF], ['NNF', f.NNF], ['VF', f.VF], ['FF', f.FF], ['Loggien', f.AF], ['KF', f.KF]] as const) zeile2(t, `${de(w)} m² · ${de((w / f.GF) * 100)} %`);
  zeile2('GF', `${de(f.GF)} m²`, true);
  y += 4;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.text('Befunde', x2, y); y += 5.5;
  doc.setFontSize(7.5);
  for (const b of p.befunde) {
    doc.setFont('helvetica', b.ok ? 'normal' : 'bold');
    const zeilen = doc.splitTextToSize(sauber(`${b.ok ? 'eingehalten' : b.hart ? 'VERLETZT' : 'Hinweis'}: ${b.regel}. ${b.ist}; verlangt ${b.soll}. ${b.quelle.art}: ${b.quelle.text}`), 100) as string[];
    if (y + zeilen.length * 3.4 > H - 14) break;
    zeilen.forEach(z => { doc.text(z, x2, y); y += 3.4; });
    y += 0.8;
  }
  y = Math.max(y, RAND + 20);
  let ya = RAND + 210;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.text('Annahmen', RAND, ya); ya += 5;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5);
  for (const a of p.annahmen) {
    const zeilen = doc.splitTextToSize(sauber(`${a.titel}: ${a.wert}. ${a.herkunft.quelle}`), 170) as string[];
    zeilen.forEach(z => { if (ya < H - 12) { doc.text(z, RAND, ya); ya += 3.4; } });
  }

  // ---- Grundrisse 1:200, ein Blatt je Geschoss.
  for (const haus of p.haeuser) for (const g of haus.grundrisse) {
    doc.addPage('a3', 'landscape'); seite++;
    kopf(doc, `${titel} · ${haus.name} · ${g.geschoss.name}`, `Grundriss 1:200 · ${g.wohnungen.length} Wohnungen · ${haus.typText}`, seite);
    const L = haus.koerper.laenge, T = haus.koerper.tiefe;
    const x0 = Math.max(RAND + 14, (B - L * M200) / 2), y0 = RAND + 34;
    if (L * M200 > B - 2 * RAND - 20 || T * M200 > H - 80) {
      doc.setFontSize(9); doc.text('Das Haus ist für 1:200 auf A3 zu gross; der Plan ist verkleinert.', RAND, RAND + 18);
    }
    grundrissZeichnen(doc, haus, g, x0, y0);
    nordpfeil(doc, haus, B - RAND - 10, RAND + 28);
    massstab(doc, RAND, H - 20);
    let yl = y0 + T * M200 + 12;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(20);
    for (const w of g.wohnungen) {
      if (yl > H - 26) break;
      doc.text(sauber(`${w.nr}: ${de(w.zimmer, 1)} Zimmer, HNF ${de(w.hnf, 1)} m², NNF ${de(w.nnf, 1)} m²${w.balkon ? `, Loggia ${de(w.balkon, 1)} m²` : ''}, Fenster nach ${w.ausrichtung.join(' ')}`), x0, yl); yl += 4;
    }
    for (const h of g.hinweise) { if (yl > H - 26) break; doc.setTextColor(110); doc.text(sauber(h), x0, yl); yl += 4; }
  }

  // ---- Schnitt 1:200 je Haus: quer zur Fassade, Geschosse mit Koten.
  for (const haus of p.haeuser) {
    doc.addPage('a3', 'landscape'); seite++;
    kopf(doc, `${titel} · ${haus.name} · Schnitt`, 'Schnitt quer zum Haus, 1:200 · Decken 0.30 m (Annahme), Geschosshöhe aus der Studie', seite);
    const T = haus.koerper.tiefe;
    const unten = H - 50, x0 = (B - T * M200) / 2;
    const gs = haus.koerper.geschosse;
    doc.setDrawColor(20); doc.setLineWidth(0.2);
    doc.line(x0 - 30, unten, x0 + T * M200 + 30, unten);
    for (const g of gs) {
      const ta = g.art === 'attika' ? Math.hypot(g.umriss[2][0] - g.umriss[1][0], g.umriss[2][1] - g.umriss[1][1]) : T;
      const a = x0 + ((T - ta) / 2) * M200, b = a + ta * M200;
      const yo = unten - g.bis * M200, yu = unten - g.von * M200;
      doc.setFillColor(20, 20, 20);
      doc.rect(a, yo, b - a, 0.3 * M200, 'F');
      doc.rect(a, yo, 0.4 * M200, yu - yo, 'F');
      doc.rect(b - 0.4 * M200, yo, 0.4 * M200, yu - yo, 'F');
      doc.setFontSize(7.5); doc.setTextColor(20);
      const kote = g.von === 0 ? '±0.00' : `${g.von > 0 ? '+' : '-'}${Math.abs(g.von).toFixed(2)}`;
      doc.text(`${kote}  ${sauber(g.name)}`, x0 + T * M200 + 8, yu - 1);
    }
    const oben = Math.max(...gs.map(g => g.bis));
    doc.setFillColor(20, 20, 20);
    doc.rect(x0, unten, T * M200, 0.3 * M200, 'F');
    doc.setFontSize(7.5);
    doc.text(`+${oben.toFixed(2)}`, x0 + T * M200 + 8, unten - oben * M200 - 1);
    massstab(doc, RAND, H - 20);
  }
  return doc;
}

export async function plansetSpeichern(p: Bauprojekt, v: Variante, name: string): Promise<void> {
  planset(p, v, name).save(`${name.replace(/Auitekt/g, 'Projektstudie')}.pdf`);
}
