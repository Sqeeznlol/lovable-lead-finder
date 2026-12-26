/**
 * Misst die gezeichneten Schnitte und die Axonometrie gegen Grundriss, Ansicht und Dachmodell, unabhängig davon, wie sie entstehen
 * (fünfte Abnahme, 25. Dezember: an 15 von 24 freigegebenen Varianten widersprachen sich zwei Zeichnungen desselben Hauses).
 *
 * Was wo stehen muss, sagt bildpruefung.ts; dieselben Prüfungen laufen in der Freigabe (freigabe.ts) am Schnittbild. Hier:
 * Der Schnitt wird gemalt und Punkt für Punkt abgefragt: ist es dort dunkel (geschnitten), hell (Luft) oder läuft eine Linie durch (Glas,
 * Geländer)? Was dort stehen muss, sagen Ansicht (Fenster, Loggien, Balkone, Haustür), Grundriss (Treppenauge, Aufbau) und Dachmodell
 * (Lukarnen, Einschnitte, Dachfenster). Geprüft wird 2 cm neben jeder Kante. Je Widerspruch ein Satz.
 */
import { createElement as h } from 'react';
import { renderToStaticMarkup as mal } from 'react-dom/server';
import type { Punkt } from '@/lib/architekt/geometrie';
import { achsen, type Bauprojekt } from '@/lib/architekt/projekt';
import { axoWidersprueche, messstand, planGegenAnsicht, schnittWidersprueche, type Bild, type Farbe } from '@/lib/architekt/bildpruefung';
import { axonometrie } from '@/lib/architekt/projekt/axonometrie';
import { schnittA, schnittB, type SchnittB } from '@/lib/architekt/projekt/schnitt-b';
import type { Lage, Variante } from '@/lib/architekt/typen';
import { achseDurch } from '../schnitt-daten';
import { Schnitt } from '../Schnitt';
import { SchnittTreppe } from '../SchnittTreppe';

export interface Prueffall { name: string; p: Bauprojekt; v: Variante; lage?: Lage; recht?: unknown }

/** Ein Bild zum Abfragen: jede gefüllte Fläche und jeder Strich in der Reihenfolge, in der sie gemalt sind. */
function bildVon(svg: string, X: (t: number) => number, Y: (z: number) => number): Bild {
  const doc = new DOMParser().parseFromString(svg, 'text/html').querySelector('svg')!, flaechen: { ringe: Punkt[][]; farbe: Farbe }[] = [], striche: [Punkt, Punkt][] = [];
  const n = (e: Element, a: string) => Number(e.getAttribute(a) ?? 0), m = Math.abs(X(1) - X(0));
  for (const e of doc.querySelectorAll('rect,path,polyline,line')) {
    if (e.closest('defs,mask,clipPath,pattern') || e.closest('[transform]')) continue;
    const punkte = (s: string) => [...s.matchAll(/(-?[\d.]+(?:e-?\d+)?)[ ,]+(-?[\d.]+(?:e-?\d+)?)/g)].map((q): Punkt => [Number(q[1]), Number(q[2])]);
    const ringe: Punkt[][] = e.tagName === 'rect' ? [[[n(e, 'x'), n(e, 'y')], [n(e, 'x') + n(e, 'width'), n(e, 'y')], [n(e, 'x') + n(e, 'width'), n(e, 'y') + n(e, 'height')], [n(e, 'x'), n(e, 'y') + n(e, 'height')]]]
      : e.tagName === 'line' ? [[[n(e, 'x1'), n(e, 'y1')], [n(e, 'x2'), n(e, 'y2')]]] : e.tagName === 'polyline' ? [punkte(e.getAttribute('points')!)] : (e.getAttribute('d') ?? '').split('M').filter(Boolean).map(punkte);
    // Die Füllung steht am Teil selbst, an seiner Gruppe oder in ihrer Klasse.
    let fuell = '', q: Element | null = e;
    while (q && !fuell) { const kl = q.getAttribute('class') ?? ''; fuell = q.getAttribute('fill') ?? (/fill-card/.test(kl) ? 'card' : /fill-foreground/.test(kl) ? 'currentColor' : ''); q = q.parentElement; }
    if (e.tagName !== 'line' && fuell !== 'none' && !/^url/.test(fuell) && !/rgb/.test(fuell) && fuell) flaechen.push({ ringe, farbe: /card|background/.test(fuell) ? 'hell' : 'dunkel' });
    if (e.tagName === 'line' && !e.closest('[data-teil="dahinter"],[data-teil="innen"]')) striche.push([ringe[0][0], ringe[0][1]]);
  }
  const innen = (r: Punkt[], p: Punkt) => { let d = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < ((r[j][0] - r[i][0]) * (p[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) d = !d; return d; };
  return {
    bei: (t, z) => { const p: Punkt = [X(t), Y(z)]; let f: Farbe = 'hell'; for (const x of flaechen) if (x.ringe.filter(r => innen(r, p)).length % 2) f = x.farbe; return f; },
    linie: (t, z, nah = 0.03) => { const p: Punkt = [X(t), Y(z)]; return striche.some(([a, b]) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, s = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l ** 2)); return Math.hypot(a[0] + (b[0] - a[0]) * s - p[0], a[1] + (b[1] - a[1]) * s - p[1]) <= nah * m; }); },
  };
}

/** Der Schnitt A–A der Seite: aus dem gezeichneten Erdgeschoss des ersten Hauses folgt, wo t und z im Bild liegen. */
function seiteA(x: Prueffall): { bild: Bild; X: number; y: (yHaus: number) => number } | null {
  const k = x.v.koerper[0], hs = x.p.haeuser[0], svg = mal(h(Schnitt, { koerper: x.v.koerper, projekt: x.p, lage: x.lage, grundstueck: x.v.baufeld.grundstueck, recht: x.recht, wand: x.p.wand ?? 0.4, grenze: x.v.baufeld.grenze, gelaende: x.v.ort?.gelaende, druck: { breite: 4000, massstaebe: [50] } } as never));
  const d = new DOMParser().parseFromString(svg, 'text/html'), rs = [...d.querySelectorAll('rect[data-teil="voll"]')], eg = k.geschosse.filter(g => g.art === 'voll').findIndex(g => g.name === 'Erdgeschoss'), r = rs[eg], g = k.geschosse.find(q => q.name === 'Erdgeschoss')!;
  if (!r) return null;
  const n = (a: string) => Number(r.getAttribute(a)), m = n('width') / k.tiefe, a = achseDurch(k), { ey } = achsen(k), vor = a.u[0] * ey[0] + a.u[1] * ey[1] > 0;
  return { bild: bildVon(svg, t => n('x') + t * m, z => n('y') + (g.bis - g.von - z) * m), X: hs.koerper.schnittA ?? k.laenge / 2, y: q => (vor ? q : k.tiefe - q) };
}

/** Alle Widersprüche eines Falls: Schnitt A–A der Seite, A–A und B–B des Plansets, Axonometrie, Plan. */
export function widersprueche(x: Prueffall, teile: ('schnitt' | 'axo' | 'plan')[] = ['schnitt', 'axo', 'plan']): string[] {
  const aus: string[] = [], gel = x.v.ort?.gelaende, m = messstand(x.p, gel ?? null);
  if (teile.includes('schnitt')) {
    x.p.haeuser.forEach((hs, i) => {
      const vonS = (s: SchnittB | null, wo: string) => { if (!s) return; const vz = (s as { blick?: number }).blick ?? 1, D = hs.koerper.tiefe; aus.push(...schnittWidersprueche(m, hs, s.x, bildVon(mal(h(SchnittTreppe, { s, titel: '' })), t => t, z => -z), y => (vz < 0 ? D - y : y)).map(q => `${x.name}, ${hs.name}, ${wo}: ${q}`)); };
      vonS(schnittB(hs, gel, undefined, x.p.haeuser), 'Schnitt B–B');
      if (i === 0) vonS(schnittA(hs, gel, x.p.haeuser), 'Schnitt A–A des Plansets');
    });
    const a = x.lage && x.recht ? seiteA(x) : null;
    if (a) aus.push(...schnittWidersprueche(m, x.p.haeuser[0], a.X, a.bild, a.y).map(q => `${x.name}, ${x.p.haeuser[0].name}, Schnitt A–A der Seite: ${q}`));
  }
  if (teile.includes('axo')) aus.push(...axoWidersprueche(x.p, gel ?? null, axonometrie(x.p, x.p.wand ?? 0.4, x.v.baufeld.grundstueck, gel)).map(q => `${x.name}, Axonometrie: ${q}`));
  if (teile.includes('plan')) aus.push(...planGegenAnsicht(m).map(q => `${x.name}, ${q}`));
  return aus;
}
