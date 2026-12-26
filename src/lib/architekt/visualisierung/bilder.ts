/**
 * Die drei Bilder der Visualisierung mit Three.js (MIT-Lizenz): Häuser aus
 * dem Bauprojekt in echtem Mass, Aussenwand nach Wahl mit Relief, Rahmen in
 * Bronze, Glas mit Spiegelung und Raum dahinter, Geländer an Loggien und vor
 * dem Attika, Sonne für Ort und Zeit, Himmel mit Verlauf, Wolken und fernen
 * Hügeln (auch die Umgebung, die Glas und Wasser spiegeln), Gelände mit
 * Rasen und Ufer, in der Vogelschau mit dem Luftbild des Bundes, Bäume aus
 * Blattbüscheln, Menschen als Massstab, Wasser mit Spiegelung.
 *
 * Warum Three.js und nicht Cesium (das schon für die 3D-Karte im Projekt
 * ist): ein Bild für den Verkauf braucht Glas, das spiegelt, weiche
 * Schatten, Umgebungsverdeckung, Tonwerte wie eine Kamera und einen Himmel
 * mit Abendlicht. Cesium zeichnet eine Karte und lässt das Licht so nicht
 * steuern. Three.js kommt nur mit diesem Teil, über einen dynamischen
 * Import aus der Tafel, die selbst mit `nachladen()` geladen wird.
 *
 * Jury 19. Dezember («Look eines Arbeitsmodells»): kein Bild aus Kugeln und
 * grauem Himmel mehr. Himmel und Licht aus einer selbst gemalten Umgebung
 * (kein HDRI zum Herunterladen: das Bild entsteht auch ohne fremden
 * Server), auf Augenhöhe ohne gestrecktes Luftbild, Kamera über Eck mit
 * lotrechten Kanten.
 *
 * Tempo: je Bild ein einziges Mal gezeichnet, mit einer Pause dazwischen.
 * Dichte nach `karte3d-guete.ts`: ein grosses Gerät zeichnet doppelt so
 * gross und verkleinert (glatte Kanten) mit Umgebungsverdeckung (N8AO,
 * CC0); ein Handy einfach, mit Kantenglättung, ohne Verdeckung.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Water } from 'three/examples/jsm/objects/Water.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { guete } from '@/lib/karte3d-guete';
import { abstandPunktStrecke, enthaelt, type Punkt, type Ring } from '@/lib/architekt/geometrie';
import type { Bauprojekt } from '@/lib/architekt/projekt/typen';
import type { Ort } from '@/lib/architekt/projekt/ort';
import type { Variante } from '@/lib/architekt/typen';
import type { WandArt } from '@/lib/architekt/projekt/wand';
import { BILD_TITEL, UNTERSCHRIFT, dachFlaechen, sonnen, szenenPlan, zufall, type Baum, type BildArt, type Mensch, type PlanWahl, type Sonne, type SzenenPlan } from './plan';

export interface VisBild {
  art: BildArt;
  titel: string;
  unterschrift: string;
  /** Wann die Sonne so steht (UTC, ISO). */
  sonne: string;
  png: Blob;
  breite: number;
  hoehe: number;
}

export interface VisWahl extends PlanWahl {
  /** Bildbreite in Pixeln (Vorgabe 1600; das Titelbild des Berichts 2400). */
  breite?: number;
  /** Seitenverhältnis Breite/Höhe (Vorgabe 16:10). */
  format?: number;
  /** Nur diese Bilder (Vorgabe alle drei). */
  nur?: BildArt[];
  /** Ohne Luftbild (Prüfung ohne Netz). */
  ohneLuftbild?: boolean;
  /** Wird nach jedem Bild gerufen (Fortschritt). */
  fortschritt?: (fertig: number, von: number) => void;
}

const SWISSIMAGE = 'https://wms.geo.admin.ch/';

// ------------------------------------------------------------- Texturen

function leinwand(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return { c, g: c.getContext('2d', { willReadFrequently: true })! };
}

/** Glattes Wertrauschen (0 bis 1), fest aus der Saat. */
function rauschen2(x: number, y: number, saat: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const s = (t: number) => t * t * (3 - 2 * t);
  const a = zufall(xi + saat, yi), b = zufall(xi + 1 + saat, yi), c = zufall(xi + saat, yi + 1), d = zufall(xi + 1 + saat, yi + 1);
  return a + (b - a) * s(xf) + (c - a) * s(yf) + (a - b - c + d) * s(xf) * s(yf);
}
function fbm(x: number, y: number, saat: number, lagen = 4): number {
  let v = 0, f = 1, a = 0.5, n = 0;
  for (let i = 0; i < lagen; i++) { v += rauschen2(x * f, y * f, saat + i * 17) * a; n += a; f *= 2.03; a *= 0.5; }
  return v / n;
}

function korn(g: CanvasRenderingContext2D, w: number, h: number, staerke: number, saat: number) {
  const bild = g.getImageData(0, 0, w, h);
  for (let i = 0; i < bild.data.length; i += 4) {
    const r = (zufall(i * 0.37 + saat, saat) - 0.5) * staerke;
    bild.data[i] += r; bild.data[i + 1] += r; bild.data[i + 2] += r;
  }
  g.putImageData(bild, 0, 0);
}

function textur(c: HTMLCanvasElement, farbe = true, wiederholen = true) {
  const t = new THREE.CanvasTexture(c);
  if (farbe) t.colorSpace = THREE.SRGBColorSpace;
  if (wiederholen) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** Normalenkarte aus einer Höhenkarte (Graustufen, hell = vorne). */
function normalen(hoehe: HTMLCanvasElement, staerke: number): THREE.Texture {
  const w = hoehe.width, h = hoehe.height;
  const src = hoehe.getContext('2d')!.getImageData(0, 0, w, h).data;
  const { c, g } = leinwand(w, h);
  const out = g.createImageData(w, h);
  const H = (x: number, y: number) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * staerke, dy = (H(x, y + 1) - H(x, y - 1)) * staerke;
    const l = Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
    out.data[i] = (-dx / l * 0.5 + 0.5) * 255; out.data[i + 1] = (dy / l * 0.5 + 0.5) * 255; out.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; out.data[i + 3] = 255;
  }
  g.putImageData(out, 0, 0);
  return textur(c, false);
}

interface Oberflaeche { farbe: THREE.Texture; relief: THREE.Texture; rauh: number }

/** Eine Fläche der Aussenwand, 4 × 4 m je Kachel, mit Relief (Fugen tief). */
function wandTextur(art: WandArt | 'stein'): Oberflaeche {
  const N = 1024;
  const { c, g } = leinwand(N, N);
  const hc = leinwand(N, N);
  const hg = hc.g;
  hg.fillStyle = '#fff'; hg.fillRect(0, 0, N, N);
  const proM = N / 4;
  if (art === 'putz') {
    // Heller Kalkputz, gefilzt: nur feines Korn und leichte Wolken.
    const bild = g.createImageData(N, N), hb = hg.createImageData(N, N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const w = fbm(x / 90, y / 90, 3, 3), k = zufall(x, y * 1.3);
      const i = (y * N + x) * 4, v = 236 + (w - 0.5) * 10 + (k - 0.5) * 6;
      bild.data[i] = v; bild.data[i + 1] = v - 4; bild.data[i + 2] = v - 11; bild.data[i + 3] = 255;
      hb.data[i] = hb.data[i + 1] = hb.data[i + 2] = 128 + (k - 0.5) * 70; hb.data[i + 3] = 255;
    }
    g.putImageData(bild, 0, 0); hg.putImageData(hb, 0, 0);
    return { farbe: textur(c), relief: normalen(hc.c, 1.2), rauh: 0.92 };
  }
  if (art === 'holz') {
    // Senkrechte Lärchenschalung, vorvergraut lasiert: Bretter 14 cm, Deckleisten mit Schattenfuge.
    const brett = proM * 0.14;
    for (let i = 0; i * brett < N; i++) {
      const z = zufall(i, 7), x0 = i * brett;
      const grund = 128 + z * 22;
      for (let y = 0; y < N; y += 2) {
        const maser = fbm(i * 3.1, y / 40, 9, 3);
        const v = grund + (maser - 0.5) * 26;
        g.fillStyle = `rgb(${v + 8},${v - 2},${v - 16})`;
        g.fillRect(x0, y, brett, 2);
      }
      // Witterung: unten etwas dunkler, oben silbriger.
      const verlauf = g.createLinearGradient(0, 0, 0, N);
      verlauf.addColorStop(0, 'rgba(200,200,200,0.06)'); verlauf.addColorStop(1, 'rgba(40,30,20,0.06)');
      g.fillStyle = verlauf; g.fillRect(x0, 0, brett, N);
      g.fillStyle = 'rgba(30,22,16,0.75)'; g.fillRect(x0, 0, 3, N);
      hg.fillStyle = '#000'; hg.fillRect(x0, 0, 4, N);
      hg.fillStyle = '#c8c8c8'; hg.fillRect(x0 + brett * 0.5, 0, 2, N);
    }
    korn(g, N, N, 8, 2);
    return { farbe: textur(c), relief: normalen(hc.c, 3), rauh: 0.82 };
  }
  if (art === 'klinker') {
    // Läuferverband: Steine 24 × 6.5 cm mit 1 cm Fuge, Fugen zurückliegend.
    g.fillStyle = '#8e857b'; g.fillRect(0, 0, N, N);
    hg.fillStyle = '#000'; hg.fillRect(0, 0, N, N);
    const sx = proM * 0.25, sy = proM * 0.075, f = proM * 0.01;
    for (let r = 0; r * sy < N; r++) for (let k = -1; k * sx < N; k++) {
      const z = zufall(r, k), x = k * sx + (r % 2) * sx / 2 + f / 2, y = r * sy + f / 2;
      g.fillStyle = `rgb(${118 + z * 36},${60 + z * 20},${42 + z * 14})`;
      g.fillRect(x, y, sx - f, sy - f);
      hg.fillStyle = '#fff'; hg.fillRect(x + 1, y + 1, sx - f - 2, sy - f - 2);
    }
    korn(g, N, N, 14, 3);
    return { farbe: textur(c), relief: normalen(hc.c, 4), rauh: 0.88 };
  }
  // Naturstein, hell, in Lagen: Kalkstein mit gebrochenen Kanten, Fugen tief und dunkel.
  g.fillStyle = '#8f877a'; g.fillRect(0, 0, N, N);
  hg.fillStyle = '#000'; hg.fillRect(0, 0, N, N);
  let y = 0, lage = 0;
  while (y < N) {
    const hoch = proM * (0.16 + zufall(lage, 1) * 0.22);
    let x = -zufall(lage, 2) * proM * 0.5;
    let k = 0;
    while (x < N) {
      const breit = proM * (0.35 + zufall(k, lage) * 0.65), z = zufall(lage * 3, k);
      const fu = proM * 0.012;
      const r0 = 190 + z * 34;
      const grad = g.createLinearGradient(x, y, x + breit, y + hoch);
      grad.addColorStop(0, `rgb(${r0 + 6},${r0 - 4},${r0 - 20})`); grad.addColorStop(1, `rgb(${r0 - 14},${r0 - 22},${r0 - 36})`);
      g.fillStyle = grad;
      g.fillRect(x + fu, y + fu, breit - 2 * fu, hoch - 2 * fu);
      const hgrad = hg.createRadialGradient(x + breit / 2, y + hoch / 2, 0, x + breit / 2, y + hoch / 2, Math.max(breit, hoch) * 0.7);
      hgrad.addColorStop(0, '#fff'); hgrad.addColorStop(0.75, '#ddd'); hgrad.addColorStop(1, '#888');
      hg.fillStyle = hgrad; hg.fillRect(x + fu, y + fu, breit - 2 * fu, hoch - 2 * fu);
      x += breit; k++;
    }
    y += hoch; lage++;
  }
  korn(g, N, N, 18, 4);
  korn(hg, N, N, 30, 5);
  return { farbe: textur(c), relief: normalen(hc.c, 5), rauh: 0.85 };
}

/** Rasen, 4 × 4 m je Kachel: Halme, Flecken, entsättigt. */
function rasenTextur(): Oberflaeche {
  const N = 1024;
  const { c, g } = leinwand(N, N);
  const hc = leinwand(N, N);
  const bild = g.createImageData(N, N), hb = hc.g.createImageData(N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const w = fbm(x / 140, y / 140, 21, 3), k = zufall(x * 1.7, y), k2 = zufall(x, y * 2.3 + 5);
    const i = (y * N + x) * 4;
    const hell = (w - 0.5) * 40 + (k - 0.5) * 34;
    bild.data[i] = 118 + hell * 0.8 + (k2 > 0.97 ? 30 : 0); bild.data[i + 1] = 136 + hell; bild.data[i + 2] = 78 + hell * 0.5; bild.data[i + 3] = 255;
    hb.data[i] = hb.data[i + 1] = hb.data[i + 2] = 128 + (k - 0.5) * 140; hb.data[i + 3] = 255;
  }
  g.putImageData(bild, 0, 0); hc.g.putImageData(hb, 0, 0);
  return { farbe: textur(c), relief: normalen(hc.c, 1.6), rauh: 0.97 };
}

/** Platten aus Naturstein (Sitzplatz) oder Chaussierung (Weg), 2 × 2 m je Kachel. */
function belagTextur(art: 'platten' | 'kies'): Oberflaeche {
  const N = 512;
  const { c, g } = leinwand(N, N);
  const hc = leinwand(N, N);
  if (art === 'kies') {
    const bild = g.createImageData(N, N), hb = hc.g.createImageData(N, N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const k = zufall(x, y), i = (y * N + x) * 4, v = 196 + (k - 0.5) * 40 + (fbm(x / 30, y / 30, 4, 2) - 0.5) * 20;
      bild.data[i] = v; bild.data[i + 1] = v - 6; bild.data[i + 2] = v - 18; bild.data[i + 3] = 255;
      hb.data[i] = hb.data[i + 1] = hb.data[i + 2] = 128 + (k - 0.5) * 200; hb.data[i + 3] = 255;
    }
    g.putImageData(bild, 0, 0); hc.g.putImageData(hb, 0, 0);
    return { farbe: textur(c), relief: normalen(hc.c, 2), rauh: 0.95 };
  }
  g.fillStyle = '#6d665c'; g.fillRect(0, 0, N, N);
  hc.g.fillStyle = '#000'; hc.g.fillRect(0, 0, N, N);
  const s = N / 2 / 0.8; // Platten 80 × 40 cm
  for (let r = 0; r * s * 0.5 < N; r++) for (let k = -1; k * s < N; k++) {
    const z = zufall(r, k), x = k * s + (r % 2) * s / 2, y = r * s * 0.5;
    const v = 186 + z * 26;
    g.fillStyle = `rgb(${v},${v - 6},${v - 16})`; g.fillRect(x + 2, y + 2, s - 4, s * 0.5 - 4);
    hc.g.fillStyle = '#fff'; hc.g.fillRect(x + 2, y + 2, s - 4, s * 0.5 - 4);
  }
  korn(g, N, N, 12, 6);
  return { farbe: textur(c), relief: normalen(hc.c, 3), rauh: 0.9 };
}

/** Kleine Wellen als Normalenkarte, nahtlos, für das Wasser. */
function wellen(): THREE.Texture {
  const N = 512;
  const { c, g } = leinwand(N, N);
  const bild = g.createImageData(N, N);
  const H = (x: number, y: number) => {
    let v = 0;
    // Viele Wellen aus allen Richtungen (ganzzahlig, damit die Kachel nahtlos bleibt): kein regelmässiges Muster.
    for (let i = 0; i < 28; i++) {
      const k = 3 + zufall(i, 3) * 22, a = zufall(i, 1) * Math.PI * 2;
      const kx = Math.round(Math.cos(a) * k), ky = Math.round(Math.sin(a) * k);
      v += Math.sin(((x * kx + y * ky) / N) * Math.PI * 2 + zufall(i, 2) * 6) / Math.max(3, k);
    }
    return v;
  };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = H(x + 1, y) - H(x - 1, y), dy = H(x, y + 1) - H(x, y - 1);
    const l = Math.hypot(dx * 6, dy * 6, 1), i = (y * N + x) * 4;
    bild.data[i] = (-dx * 6 / l * 0.5 + 0.5) * 255; bild.data[i + 1] = (-dy * 6 / l * 0.5 + 0.5) * 255; bild.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; bild.data[i + 3] = 255;
  }
  g.putImageData(bild, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Ein Büschel Blätter mit Durchsicht (Alpha), für die Kronen. */
function blattTextur(art: 'laub' | 'birke' | 'strauch'): THREE.Texture {
  const N = 256;
  const { c, g } = leinwand(N, N);
  g.clearRect(0, 0, N, N);
  const anzahl = art === 'birke' ? 70 : 120;
  for (let i = 0; i < anzahl; i++) {
    const r = Math.sqrt(zufall(i, 1)) * N * 0.44, w = zufall(i, 2) * Math.PI * 2;
    const x = N / 2 + Math.cos(w) * r, y = N / 2 + Math.sin(w) * r;
    const gr = art === 'birke' ? 6 + zufall(i, 3) * 5 : 9 + zufall(i, 3) * 9;
    const hell = zufall(i, 4);
    // Farbe weiss; das Grün kommt je Baum aus der Eckfarbe (Spiel zwischen den Bäumen).
    const v = Math.round(150 + hell * 105);
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.save(); g.translate(x, y); g.rotate(zufall(i, 5) * Math.PI * 2);
    g.beginPath(); g.ellipse(0, 0, gr, gr * 0.55, 0, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  // Zweiglein
  g.strokeStyle = 'rgba(70,60,50,1)'; g.lineWidth = 1.5;
  for (let i = 0; i < 6; i++) { const w = zufall(i, 9) * Math.PI * 2; g.beginPath(); g.moveTo(N / 2, N / 2); g.lineTo(N / 2 + Math.cos(w) * N * 0.35, N / 2 + Math.sin(w) * N * 0.35); g.stroke(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Schilf: schmale, leicht gebogene Halme, unten dicht. */
function halmTextur(): THREE.Texture {
  const { c, g } = leinwand(128, 256);
  g.clearRect(0, 0, 128, 256);
  for (let i = 0; i < 46; i++) {
    const x0 = 20 + zufall(i, 1) * 88, h = 120 + zufall(i, 2) * 130, neig = (zufall(i, 3) - 0.5) * 60;
    const v = Math.round(150 + zufall(i, 4) * 100);
    g.strokeStyle = `rgb(${v},${v},${Math.round(v * 0.8)})`; g.lineWidth = 1.5 + zufall(i, 5) * 2;
    g.beginPath(); g.moveTo(x0, 256); g.quadraticCurveTo(x0 + neig * 0.2, 256 - h * 0.6, x0 + neig, 256 - h); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Ein Raum hinter dem Fenster: Decke hell, Wand, Vorhang an einer Seite, Boden; abends warm. */
function raumTextur(): THREE.Texture {
  const { c, g } = leinwand(256, 256);
  const v = g.createLinearGradient(0, 0, 0, 256);
  v.addColorStop(0, '#4a4640'); v.addColorStop(0.15, '#2c2a27'); v.addColorStop(0.7, '#1d1c1a'); v.addColorStop(1, '#2a2520');
  g.fillStyle = v; g.fillRect(0, 0, 256, 256);
  // Vorhang: helles Leinen in Falten.
  for (let x = 0; x < 52; x++) { const f = 0.75 + Math.sin(x * 0.9) * 0.15; g.fillStyle = `rgba(${210 * f},${204 * f},${192 * f},0.9)`; g.fillRect(x, 0, 1, 256); }
  // Ein Bild an der Wand und eine Leuchte.
  g.fillStyle = '#3c3833'; g.fillRect(130, 80, 60, 40);
  g.fillStyle = 'rgba(255,230,190,0.5)'; g.beginPath(); g.ellipse(170, 30, 30, 6, 0, 0, Math.PI * 2); g.fill();
  return textur(c, true, false);
}

/** Silhouetten von Menschen (Massstab), vier Haltungen, als Karte zum Aufstellen. */
function menschTextur(ton: number): THREE.Texture {
  const { c, g } = leinwand(128, 256);
  g.clearRect(0, 0, 128, 256);
  // Gedeckte Töne wie in einer Wettbewerbsvisualisierung: Menschen geben den Massstab, ziehen den Blick nicht an.
  const farben = [['#4b4f57', '#5d6068'], ['#6b6258', '#4f4a44'], ['#7d7a74', '#53565c'], ['#454b45', '#6a6660'], ['#5a4f4f', '#3f4247'], ['#5e6470', '#76706a']][ton % 6];
  const s = 256 / 1.8; // Pixel je Meter, Figur 1.75 m
  const fuss = 252, mitte = 64 + (zufall(ton, 2) - 0.5) * 6;
  const k = (y: number) => fuss - y * s;
  // Beine
  g.fillStyle = farben[1];
  const schritt = ton % 2 ? 0.13 : 0.05;
  g.beginPath(); g.moveTo(mitte - 0.13 * s, k(0.95)); g.lineTo(mitte - (0.06 + schritt) * s, k(0)); g.lineTo(mitte - (0.0 + schritt) * s, k(0)); g.lineTo(mitte, k(0.8)); g.lineTo(mitte + schritt * s, k(0)); g.lineTo(mitte + (0.07 + schritt) * s, k(0)); g.lineTo(mitte + 0.13 * s, k(0.95)); g.closePath(); g.fill();
  // Rumpf
  g.fillStyle = farben[0];
  g.beginPath(); g.moveTo(mitte - 0.19 * s, k(1.45)); g.quadraticCurveTo(mitte, k(1.52), mitte + 0.19 * s, k(1.45)); g.lineTo(mitte + 0.15 * s, k(0.9)); g.lineTo(mitte - 0.15 * s, k(0.9)); g.closePath(); g.fill();
  // Arme
  g.fillRect(mitte - 0.24 * s, k(1.42), 0.07 * s, 0.6 * s); g.fillRect(mitte + 0.17 * s, k(1.42), 0.07 * s, 0.6 * s);
  // Kopf
  g.fillStyle = farben[0]; g.beginPath(); g.ellipse(mitte, k(1.62), 0.09 * s, 0.115 * s, 0, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * Der Himmel als Rundbild (equirektangular): Verlauf vom Zenit zum Horizont, Glut um die Sonne, Schleierwolken, ferne
 * Hügel am Horizont. Dient als Hintergrund und als Umgebung, aus der Glas und Wasser spiegeln.
 */
function himmelBild(s: Sonne, abend: boolean, breite: number): THREE.Texture {
  const W = breite, H = breite / 2;
  const { c, g } = leinwand(W, H);
  const bild = g.createImageData(W, H);
  const sd = new THREE.Vector3(Math.sin(s.azimut) * Math.cos(s.hoehe), Math.sin(s.hoehe), -Math.cos(s.azimut) * Math.cos(s.hoehe));
  const mix = (a: number[], b: number[], t: number) => a.map((x, i) => x + (b[i] - x) * t);
  const zenit = abend ? [38, 62, 112] : [44, 104, 176];
  const mittel = abend ? [118, 132, 168] : [110, 160, 214];
  const horizont = abend ? [246, 178, 120] : [214, 228, 238];
  const glut = abend ? [255, 150, 70] : [255, 246, 228];
  const erde = abend ? [52, 46, 44] : [92, 98, 84];
  const huegel = abend ? [96, 92, 120] : [128, 150, 168];
  for (let y = 0; y < H; y++) {
    const el = (0.5 - y / H) * Math.PI;
    for (let x = 0; x < W; x++) {
      const phi = (x / W - 0.5) * Math.PI * 2;
      const d = new THREE.Vector3(Math.cos(phi) * Math.cos(el), Math.sin(el), Math.sin(phi) * Math.cos(el));
      let col: number[];
      if (el >= 0) {
        const t = Math.pow(1 - el / (Math.PI / 2), 3.2);
        col = t > 0.5 ? mix(mittel, horizont, (t - 0.5) * 2) : mix(zenit, mittel, t * 2);
        const cosS = Math.max(0, d.dot(sd));
        // Glut um die Sonne, am Abend breit über den Horizont.
        const g1 = Math.pow(cosS, abend ? 6 : 60) * (abend ? 0.75 : 0.35) + Math.pow(cosS, 600) * 0.9;
        const g2 = abend ? Math.pow(cosS, 2) * Math.pow(1 - el / (Math.PI / 2), 8) * 0.55 : 0;
        col = mix(col, glut, Math.min(1, g1 + g2));
        // Schleier- und Haufenwolken, flach zum Horizont hin.
        if (el > 0.02) {
          const p = 1 / Math.max(0.08, Math.sin(el));
          const wx = d.x * p * 1.6, wz = d.z * p * 1.6;
          const w = fbm(wx + 3, wz * 1.8, 31, 5);
          const dichte = Math.max(0, (w - 0.56) * 3.2) * Math.min(1, el * 6);
          const wolke = abend ? mix([255, 196, 160], [150, 120, 140], Math.min(1, el * 2)) : [250, 250, 252];
          col = mix(col, wolke, Math.min(0.85, dichte));
        }
        // Ferne Hügel: eine weiche Silhouette bis 1.6° über dem Horizont, im Dunst.
        const kamm = (0.004 + fbm(phi * 2.2, 0.5, 77, 4) * 0.024);
        if (el < kamm) col = mix(huegel, horizont, Math.min(0.55, el / kamm * 0.4));
      } else {
        col = mix(horizont, erde, Math.min(1, -el * 8));
      }
      const i = (y * W + x) * 4;
      bild.data[i] = col[0]; bild.data[i + 1] = col[1]; bild.data[i + 2] = col[2]; bild.data[i + 3] = 255;
    }
  }
  g.putImageData(bild, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.mapping = THREE.EquirectangularReflectionMapping;
  return t;
}

async function luftbild(plan: SzenenPlan, px: number, ohne: boolean): Promise<HTMLImageElement | null> {
  if (ohne) return null;
  const [e0, n0, e1, n1] = plan.ausschnitt;
  const url = `${SWISSIMAGE}?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=ch.swisstopo.swissimage&STYLES=&CRS=EPSG:2056&BBOX=${e0.toFixed(1)},${n0.toFixed(1)},${e1.toFixed(1)},${n1.toFixed(1)}&WIDTH=${px}&HEIGHT=${px}&FORMAT=image/jpeg`;
  return new Promise(res => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const frist = setTimeout(() => res(null), 12000);
    img.onload = () => { clearTimeout(frist); res(img); };
    img.onerror = () => { clearTimeout(frist); res(null); };
    img.src = url;
  });
}

/**
 * Das Luftbild für die Vogelschau, auf dem Grundstück Rasen mit weichem Rand (entsättigt, mit Flecken). Wege und
 * Plätze liegen als eigene Flächen darüber.
 */
function luftbildTextur(plan: SzenenPlan, bild: HTMLImageElement | null, px: number): THREE.Texture {
  const { c, g } = leinwand(px, px);
  const [e0, , e1, n1] = plan.ausschnitt;
  const s = px / (e1 - e0);
  const auf = ([x, n]: Punkt): [number, number] => [(x + plan.ursprung[0] - e0) * s, (n1 - (n + plan.ursprung[1])) * s];
  if (bild) { g.filter = 'saturate(0.85) contrast(1.04)'; g.drawImage(bild, 0, 0, px, px); g.filter = 'none'; }
  else { g.fillStyle = '#7d8c62'; g.fillRect(0, 0, px, px); }
  const pfad = (gg: CanvasRenderingContext2D, r: Ring) => { gg.beginPath(); r.forEach((p, i) => { const [x, y] = auf(p); if (i) gg.lineTo(x, y); else gg.moveTo(x, y); }); gg.closePath(); };
  // Rasen als eigene Ebene mit weichem Rand (1.5 m), dann darüber gelegt.
  const r = leinwand(px, px);
  r.g.fillStyle = '#7d8b55';
  r.g.filter = `blur(${Math.max(1, 0.6 * s)}px)`;
  for (const ring of plan.grundstueck) { pfad(r.g, ring); r.g.fill(); }
  r.g.filter = 'none';
  r.g.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 1400; i++) {
    const x = zufall(i, 11) * px, y = zufall(i, 12) * px, rr = (1.5 + zufall(i, 13) * 5) * s, hell = zufall(i, 14) > 0.5;
    const v = r.g.createRadialGradient(x, y, 0, x, y, rr);
    v.addColorStop(0, hell ? 'rgba(150,160,110,0.35)' : 'rgba(80,92,60,0.35)'); v.addColorStop(1, 'rgba(0,0,0,0)');
    r.g.fillStyle = v; r.g.fillRect(x - rr, y - rr, rr * 2, rr * 2);
  }
  g.globalAlpha = 0.8; g.drawImage(r.c, 0, 0); g.globalAlpha = 1;
  // Unter den Häusern ein heller Kiesrand.
  g.fillStyle = '#b9b2a4';
  for (const d of plan.daecher) { pfad(g, d.ring); g.fill(); }
  return textur(c, true, false);
}

// ------------------------------------------------------------ Bauteile

/** Ein Quader entlang a–b; `innen` verschiebt ihn quer zur Linie (positiv nach links von a nach b). */
function quader(a: Punkt, b: Punkt, dicke: number, von: number, bis: number, quer = 0): THREE.BufferGeometry | null {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (len < 0.01 || bis - von < 0.005) return null;
  const geo = new THREE.BoxGeometry(len, bis - von, dicke);
  // Textur in Metern: 4 m je Kachel, entlang der Wand und in der Höhe.
  const uv = geo.attributes.uv as THREE.BufferAttribute, pos = geo.attributes.position as THREE.BufferAttribute, nor = geo.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(nor.getX(i)), nz = Math.abs(nor.getZ(i));
    const u = nz > 0.5 ? pos.getX(i) : nx > 0.5 ? pos.getZ(i) : pos.getX(i);
    const v = Math.abs(nor.getY(i)) > 0.5 ? pos.getZ(i) : pos.getY(i) + (von + bis) / 2;
    uv.setXY(i, (u + (a[0] + a[1]) * 0.37) / 4, v / 4);
  }
  geo.translate(0, 0, -quer);
  const w = Math.atan2(b[1] - a[1], b[0] - a[0]);
  geo.rotateY(w);
  geo.translate((a[0] + b[0]) / 2, (von + bis) / 2, -(a[1] + b[1]) / 2);
  return geo;
}

/**
 * Sattel- oder Walmdach über dem Ring (x0y0, x1y0, x1y1, x0y1; First längs x0→x1), 0.4 m Vordach. Das Material ist zweiseitig
 * (Wicklung gleichgültig). Giebel (Satteldach) als Wand.
 */
function schraegDach(r: Ring, z: number, s: { neigung: number; walm: boolean }): { dach: THREE.BufferGeometry; giebel: THREE.BufferGeometry | null } {
  const [a, b, c, d] = r;
  const lx = Math.hypot(b[0] - a[0], b[1] - a[1]), ly = Math.hypot(d[0] - a[0], d[1] - a[1]);
  const ux = [(b[0] - a[0]) / lx, (b[1] - a[1]) / lx], uy = [(d[0] - a[0]) / ly, (d[1] - a[1]) / ly];
  const P = (x: number, y: number, h: number) => [a[0] + ux[0] * x + uy[0] * y, h, -(a[1] + ux[1] * x + uy[1] * y)];
  const v = 0.4, zf = z + Math.tan((s.neigung * Math.PI) / 180) * (ly / 2 + v);
  const ein = s.walm ? Math.min(lx / 2 + v, ly / 2 + v) : 0;
  const E = [P(-v, -v, z), P(lx + v, -v, z), P(lx + v, ly + v, z), P(-v, ly + v, z)];
  const F0 = P(-v + ein, ly / 2, zf), F1 = P(lx + v - ein, ly / 2, zf);
  const tri: number[][][] = [[E[0], E[1], F1], [E[0], F1, F0], [E[2], E[3], F0], [E[2], F0, F1]];
  if (s.walm) tri.push([E[3], E[0], F0], [E[1], E[2], F1]);
  const geo = (t: number[][][]) => {
    const pos = t.flatMap(x => [...x[0], ...x[1], ...x[2]]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    g.computeVertexNormals();
    return g;
  };
  const zg = z + Math.tan((s.neigung * Math.PI) / 180) * (ly / 2);
  const giebel = s.walm ? null : geo([[P(0, 0, z), P(0, ly, z), P(0, ly / 2, zg)], [P(lx, 0, z), P(lx, ly, z), P(lx, ly / 2, zg)]]);
  return { dach: geo(tri), giebel };
}

/**
 * Eine ebene Fläche des Dachmodells (x, n, Höhe), in Dreiecke zerlegt; die Dreiecke drehen wie die Aussennormale, damit
 * auch einseitige Stoffe (Giebel aus Mauerwerk) von aussen sichtbar sind.
 */
function vieleck(punkte: [number, number, number][], normale: [number, number, number]): THREE.BufferGeometry | null {
  if (punkte.length < 3) return null;
  // In der Ebene zerlegen: die Achse mit dem grössten Anteil der Normalen fällt weg.
  const ax = [0, 1, 2].reduce((b, i) => (Math.abs(normale[i]) > Math.abs(normale[b]) ? i : b), 0);
  const [i, j] = [0, 1, 2].filter(k => k !== ax);
  const flach = punkte.map(q => new THREE.Vector2(q[i], q[j]));
  const dreiecke = THREE.ShapeUtils.triangulateShape(flach, []);
  if (!dreiecke.length) return null;
  // Welt: x = Ost, y = Höhe, z = −Nord (eine Drehung: der Umlaufsinn bleibt).
  const W = (q: [number, number, number]) => [q[0], q[2], -q[1]];
  const nW = [normale[0], normale[2], -normale[1]];
  const pos: number[] = [];
  for (const [a, b, c] of dreiecke) {
    const A = W(punkte[a]), B = W(punkte[b]), C = W(punkte[c]);
    const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    pos.push(...(n[0] * nW[0] + n[1] * nW[1] + n[2] * nW[2] >= 0 ? [...A, ...B, ...C] : [...A, ...C, ...B]));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.computeVertexNormals();
  return g;
}

function platte(r: Ring, von: number, bis: number): THREE.BufferGeometry {
  const s = new THREE.Shape(r.map(([x, n]) => new THREE.Vector2(x, n)));
  const geo = new THREE.ExtrudeGeometry(s, { depth: bis - von, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, von, 0);
  return geo;
}

const zusammen = (g: (THREE.BufferGeometry | null)[]) => {
  const l = g.filter((x): x is THREE.BufferGeometry => !!x).map(x => (x.index ? x.toNonIndexed() : x));
  for (const x of l) {
    if (!x.attributes.uv) x.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(x.attributes.position.count * 2), 2));
    for (const k of Object.keys(x.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) x.deleteAttribute(k);
  }
  const mitFarbe = l.some(x => x.attributes.color);
  if (mitFarbe) for (const x of l) if (!x.attributes.color) { const f = new Float32Array(x.attributes.position.count * 3).fill(1); x.setAttribute('color', new THREE.BufferAttribute(f, 3)); }
  return l.length ? mergeGeometries(l, false) : null;
};

interface Stoffe { wand: THREE.Material; sockel: THREE.Material; decke: THREE.Material; glas: THREE.MeshPhysicalMaterial; raum: THREE.MeshStandardMaterial; rahmen: THREE.Material; gelaender: THREE.MeshPhysicalMaterial; dach: THREE.Material }

function stoff(o: Oberflaeche, wiederholung = 1, farbe = 0xffffff): THREE.MeshStandardMaterial {
  for (const t of [o.farbe, o.relief]) t.repeat.set(wiederholung, wiederholung);
  return new THREE.MeshStandardMaterial({ map: o.farbe, normalMap: o.relief, normalScale: new THREE.Vector2(0.8, 0.8), roughness: o.rauh, color: farbe });
}

function stoffe(material: WandArt): Stoffe {
  const wand = stoff(wandTextur(material));
  return {
    wand,
    sockel: material === 'putz' ? stoff(wandTextur('stein')) : wand,
    decke: material === 'putz' ? wand : new THREE.MeshStandardMaterial({ color: 0xd9d4ca, roughness: 0.85 }),
    // Glas: kaum Eigenfarbe, durchsichtig, spiegelt die Umgebung unter flachem Winkel (Fresnel, ior 1.5).
    glas: new THREE.MeshPhysicalMaterial({ color: 0xe8efee, metalness: 0, roughness: 0.04, transmission: 0.92, thickness: 0.02, ior: 1.52, envMapIntensity: 1.3, specularIntensity: 1 }),
    raum: new THREE.MeshStandardMaterial({ map: raumTextur(), roughness: 0.9, emissive: 0xffc890, emissiveIntensity: 0, emissiveMap: null }),
    rahmen: new THREE.MeshStandardMaterial({ color: 0x6b5034, metalness: 0.8, roughness: 0.38 }),
    gelaender: new THREE.MeshPhysicalMaterial({ color: 0xe4f0ea, metalness: 0, roughness: 0.03, transmission: 0.96, thickness: 0.02, ior: 1.52, envMapIntensity: 1, transparent: true, opacity: 0.85 }),
    dach: new THREE.MeshStandardMaterial({ color: 0x8b8a84, roughness: 0.95, side: THREE.DoubleSide }),
  };
}

/** Die Häuser: Wände, Decken, Dächer, Glas mit Rahmen und Raum dahinter, Geländer an Loggien und vor dem Attika. */
function haeuser(plan: SzenenPlan, st: Stoffe): { gruppe: THREE.Group; raeume: THREE.Mesh | null; abendLicht: THREE.Mesh | null } {
  const gruppe = new THREE.Group();
  const wand: THREE.BufferGeometry[] = [], sockel: THREE.BufferGeometry[] = [], decke: THREE.BufferGeometry[] = [], glas: THREE.BufferGeometry[] = [], raum: THREE.BufferGeometry[] = [], licht: THREE.BufferGeometry[] = [], rahmen: THREE.BufferGeometry[] = [], gel: THREE.BufferGeometry[] = [], dach: THREE.BufferGeometry[] = [], ziegel: THREE.BufferGeometry[] = [];
  const unten = Math.min(...plan.teile.map(t => t.q.von));
  // Mitte je Haus: dorthin liegt das Innere hinter einem Fenster.
  const mitte = new Map<number, Punkt>();
  for (const d of plan.daecher) if (!mitte.has(d.haus)) mitte.set(d.haus, [d.ring.reduce((s, p) => s + p[0], 0) / d.ring.length, d.ring.reduce((s, p) => s + p[1], 0) / d.ring.length]);
  for (const t of plan.teile) {
    const { a, b, dicke, von, bis } = t.q;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 0.01) continue;
    const ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len;
    // Links von a nach b ist (−uy, ux); zeigt das zur Hausmitte, liegt innen links.
    const m = mitte.get(t.haus) ?? [0, 0];
    const links = ((m[0] - (a[0] + b[0]) / 2) * -uy + (m[1] - (a[1] + b[1]) / 2) * ux) > 0 ? 1 : -1;
    if (t.gelaender) {
      // Loggia: Glasgeländer 1.0 m mit Handlauf in Bronze, an der Aussenkante.
      gel.push(quader(a, b, 0.02, von, bis)!);
      rahmen.push(quader(a, b, 0.05, bis - 0.04, bis + 0.02)!);
      rahmen.push(quader(a, b, 0.05, von, von + 0.06)!);
      continue;
    }
    if (t.q.glas) {
      const g = quader(a, b, 0.024, von, bis);
      if (!g) continue;
      glas.push(g);
      // Der Raum dahinter: 1.6 m im Haus, etwas grösser als das Fenster (die Leibung deckt den Rand).
      const r = quader([a[0] - ux * 0.3, a[1] - uy * 0.3], [b[0] + ux * 0.3, b[1] + uy * 0.3], 0.02, von - 0.3, bis + 0.3, links * 1.6);
      if (r) (zufall(a[0], a[1] + von) < 0.4 ? licht : raum).push(r);
      // Rahmen: Bronze, 7 cm, rundum, und ein Pfosten bei breiten Fenstern.
      const f = 0.07;
      const a2: Punkt = [a[0] + ux * f, a[1] + uy * f], b2: Punkt = [b[0] - ux * f, b[1] - uy * f];
      for (const q of [quader(a, a2, 0.1, von, bis), quader(b2, b, 0.1, von, bis), quader(a, b, 0.1, von, von + f), quader(a, b, 0.1, bis - f, bis)]) if (q) rahmen.push(q);
      const felder = Math.max(1, Math.round(len / 1.6));
      for (let i = 1; i < felder; i++) {
        const s0 = (len * i) / felder;
        const q = quader([a[0] + ux * (s0 - 0.035), a[1] + uy * (s0 - 0.035)], [a[0] + ux * (s0 + 0.035), a[1] + uy * (s0 + 0.035)], 0.09, von, bis);
        if (q) rahmen.push(q);
      }
      // Fensterbank aussen: Blech in Bronze, 3 cm vor der Fassade.
      const bank = quader(a, b, dicke / 2 + 0.04, von - 0.04, von, -links * (dicke / 4 + 0.02));
      if (bank && von > unten + 0.5) rahmen.push(bank);
      continue;
    }
    const geo = quader(a, b, dicke, von, bis);
    if (!geo) continue;
    // Deckenplatten (über die ganze Tiefe) bündig in der Fassade; die unterste Etage zur Putzfassade aus Naturstein.
    if (dicke > 1.5) decke.push(geo);
    else (von < unten + 3.2 ? sockel : wand).push(geo);
  }
  // Dächer: auf dem obersten Geschoss jedes Hauses Flachdach mit Dachrand (Blech); wo ein Geschoss über ein kleineres
  // Attika hinausragt, ist das eine Dachterrasse mit Geländer an seiner Kante (wie ansicht.ts). Kein Rand und kein
  // Geländer zwischen zwei gleich grossen Geschossen (Jury: «Geländer über die ganze Fassade»).
  // Schrägdach aus dem Dachmodell (dach.ts) wie Ansicht und Axonometrie: Ziegelflächen, Giebel aus Mauerwerk, Lukarnen,
  // Kamin. Ein Haus ohne Teile im Modell (alte Pläne) behält das einfache Dach über seinem Rechteck.
  const lukFenster: THREE.BufferGeometry[] = [], blech: THREE.BufferGeometry[] = [], kamin: THREE.BufferGeometry[] = [];
  const mitModell = new Set(plan.dachTeile.map(t => t.haus));
  for (const t of plan.dachTeile) {
    const g = vieleck(t.punkte, t.normale);
    if (!g) continue;
    (t.art === 'ziegel' ? ziegel : t.art === 'lukarneDach' || t.art === 'lukarneWand' || t.art === 'aufbau' || t.art === 'aufbauDach' ? blech : t.art === 'giebel' || t.art === 'knie' ? wand : t.art === 'einschnitt' || t.art === 'lukarneFenster' || t.art === 'giebelLoggia' || t.art === 'giebelFenster' || t.art === 'dachFenster' ? lukFenster : kamin).push(g);
  }
  for (const d of dachFlaechen(plan.daecher)) {
    if (d.schraeg) { if (mitModell.has(d.haus)) continue; const s = schraegDach(d.ring, d.hoehe, d.schraeg); ziegel.push(s.dach); if (s.giebel) wand.push(s.giebel); continue; }
    const darueber = d.gelaender;
    dach.push(platte(d.ring, d.hoehe, d.hoehe + 0.3));
    for (let i = 0; i < d.ring.length; i++) {
      const a = d.ring[i], b = d.ring[(i + 1) % d.ring.length];
      rahmen.push(quader(a, b, 0.08, d.hoehe + 0.3, d.hoehe + 0.42)!);
      if (darueber) {
        // Glasgeländer 1.0 m über dem Dachrand, 10 cm innen, mit Handlauf.
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 0.2) continue;
        const ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len;
        const c0 = d.ring.reduce((s, p) => [s[0] + p[0] / d.ring.length, s[1] + p[1] / d.ring.length], [0, 0]);
        const links = ((c0[0] - a[0]) * -uy + (c0[1] - a[1]) * ux) > 0 ? 1 : -1;
        gel.push(quader(a, b, 0.02, d.hoehe + 0.42, d.hoehe + 1.42, links * 0.12)!);
        rahmen.push(quader(a, b, 0.05, d.hoehe + 1.38, d.hoehe + 1.44, links * 0.12)!);
      }
    }
  }
  // Am Hang steht das Haus auf einem Sockel bis ins Gelände (plan.ts, `sockel`).
  for (const k of plan.sockel) sockel.push(platte(k.ring, k.von, k.bis));
  const netz = (g: THREE.BufferGeometry[], m: THREE.Material, schatten = true) => {
    const geo = zusammen(g);
    if (!geo) return null;
    const x = new THREE.Mesh(geo, m);
    x.castShadow = schatten; x.receiveShadow = true;
    gruppe.add(x);
    return x;
  };
  netz(wand, st.wand); netz(sockel, st.sockel); netz(decke, st.decke); netz(dach, st.dach); netz(ziegel, new THREE.MeshStandardMaterial({ color: 0x9a5a44, roughness: 0.9, side: THREE.DoubleSide })); netz(glas, st.glas, false); netz(lukFenster, new THREE.MeshStandardMaterial({ color: 0x2f3a44, roughness: 0.2, metalness: 0.1 }), false); netz(blech, new THREE.MeshStandardMaterial({ color: 0x6f7478, roughness: 0.55, metalness: 0.4, side: THREE.DoubleSide })); netz(kamin, st.decke); netz(rahmen, st.rahmen); netz(gel, st.gelaender, false);
  const raeume = netz(raum, st.raum, false);
  const abendLicht = netz(licht, st.raum.clone(), false);
  return { gruppe, raeume, abendLicht };
}

// ------------------------------------------------------------ Pflanzen

interface Blattwerk { pos: number[]; nor: number[]; uv: number[]; col: number[] }
const neuesBlattwerk = (): Blattwerk => ({ pos: [], nor: [], uv: [], col: [] });

/**
 * Blattkarten in einer Krone: jede Karte zeigt mit ihrer Normalen von der Kronenmitte weg, so liegt das Licht weich
 * über der ganzen Krone wie über Laub, statt Kante um Kante wie bei einer Kugel aus Dreiecken.
 */
function krone(w: Blattwerk, mx: number, my: number, mz: number, rx: number, ry: number, karten: number, groesse: number, farbe: THREE.Color, saat: number) {
  const v = new THREE.Vector3(), n = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3();
  for (let i = 0; i < karten; i++) {
    // Punkte eher aussen in der Krone (dort ist das Laub).
    const u = zufall(i, saat), th = zufall(saat, i * 1.7) * Math.PI * 2, r = 0.55 + Math.pow(zufall(i * 3.3, saat), 0.5) * 0.45;
    const phi = Math.acos(2 * u - 1);
    n.set(Math.sin(phi) * Math.cos(th), Math.cos(phi), Math.sin(phi) * Math.sin(th));
    v.set(mx + n.x * rx * r, my + n.y * ry * r, mz + n.z * rx * r);
    // Normale: nach aussen, etwas nach oben (Licht von oben trägt die Krone).
    const nn = n.clone(); nn.y = nn.y * 0.8 + 0.25; nn.normalize();
    // Karte in zufälliger Lage.
    t1.set(zufall(i, saat + 1) - 0.5, zufall(i, saat + 2) - 0.5, zufall(i, saat + 3) - 0.5).normalize();
    t2.crossVectors(t1, n).normalize(); t1.crossVectors(n, t2).normalize();
    const s = groesse * (0.7 + zufall(i, saat + 4) * 0.6);
    const ecken = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    const hell = 0.78 + zufall(i, saat + 5) * 0.32 + (n.y * 0.12);
    const innen = 0.55 + r * 0.45; // innen dunkler (Selbstschatten)
    const c = farbe.clone().multiplyScalar(hell * innen);
    const p = ecken.map(([a, b]) => v.clone().addScaledVector(t1, a * s / 2).addScaledVector(t2, b * s / 2));
    for (const k of [0, 1, 2, 0, 2, 3]) {
      w.pos.push(p[k].x, p[k].y, p[k].z); w.nor.push(nn.x, nn.y, nn.z);
      w.uv.push((ecken[k][0] + 1) / 2, (ecken[k][1] + 1) / 2); w.col.push(c.r, c.g, c.b);
    }
  }
}

function blattGeo(w: Blattwerk): THREE.BufferGeometry | null {
  if (!w.pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(w.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(w.nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(w.uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(w.col, 3));
  return g;
}

/** Stamm und Äste eines Baums (Zylinder, sich verjüngend), in Weltlage. */
function aeste(b: Baum, x: number, y: number, z: number, aus: THREE.BufferGeometry[], hell: THREE.BufferGeometry[]) {
  const ziel = b.art === 'birke' ? hell : aus;
  const stammH = b.hoehe * (b.art === 'saeule' ? 0.35 : 0.45);
  const dicke = 0.12 + b.krone * 0.05;
  const st = new THREE.CylinderGeometry(dicke * 0.7, dicke, stammH, 8);
  st.translate(x, y + stammH / 2, z);
  ziel.push(st);
  const anzahl = b.art === 'saeule' ? 4 : 6;
  for (let i = 0; i < anzahl; i++) {
    const w = zufall(i, b.x) * Math.PI * 2, neig = 0.5 + zufall(i, b.n) * 0.5, l = b.krone * (0.7 + zufall(i, 3) * 0.5);
    const ast = new THREE.CylinderGeometry(dicke * 0.2, dicke * 0.45, l, 5);
    ast.translate(0, l / 2, 0);
    ast.rotateZ(-neig); ast.rotateY(w);
    ast.translate(x, y + stammH * (0.85 + zufall(i, 4) * 0.2), z);
    ziel.push(ast);
  }
}

/** Alle Bäume und Sträucher: Äste als eine Fläche, Laub als Karten mit Durchsicht. */
function pflanzen(plan: SzenenPlan, bodenY: (x: number, n: number) => number): THREE.Group {
  const g = new THREE.Group();
  const holz: THREE.BufferGeometry[] = [], birke: THREE.BufferGeometry[] = [];
  const laub = neuesBlattwerk(), birkenLaub = neuesBlattwerk(), strauch = neuesBlattwerk();
  for (const b of plan.baeume) {
    const x = b.x, z = -b.n, y = bodenY(b.x, b.n);
    aeste(b, x, y, z, holz, birke);
    // Grün je Baum mit Spiel; Bestandesbäume etwas dunkler und kühler.
    const farbe = new THREE.Color().setHSL((b.bestand ? 0.25 : b.art === 'birke' ? 0.2 : 0.22) + (b.ton - 0.5) * 0.05, b.art === 'birke' ? 0.42 : 0.38, b.art === 'birke' ? 0.36 : b.bestand ? 0.24 : 0.28 + b.ton * 0.05);
    if (b.art === 'saeule') {
      krone(laub, x, y + b.hoehe * 0.6, z, b.krone * 0.9, b.hoehe * 0.42, Math.round(140 + b.hoehe * 8), 1.3, farbe, b.x * 7 + b.n);
    } else if (b.art === 'birke') {
      krone(birkenLaub, x, y + b.hoehe * 0.65, z, b.krone, b.hoehe * 0.33, Math.round(190 + b.krone * 40), 1.2, farbe, b.x * 7 + b.n);
    } else {
      // Laubbaum: drei bis vier Teilkronen, damit die Silhouette lebt.
      const teile = 3 + Math.round(b.ton);
      for (let i = 0; i < teile; i++) {
        const w = i * 2.3 + b.ton * 5, r = i ? b.krone * 0.45 : 0;
        krone(laub, x + Math.cos(w) * r, y + b.hoehe * (0.62 + (i ? (zufall(i, b.x) - 0.4) * 0.15 : 0.04)), z + Math.sin(w) * r, b.krone * (i ? 0.75 : 0.95), b.krone * (i ? 0.62 : 0.78), Math.round(70 + b.krone * 22), 1.4, farbe, b.x * 7 + b.n + i * 31);
      }
    }
  }
  for (const s of plan.buesche) {
    const farbe = new THREE.Color().setHSL(0.24 + (s.ton - 0.5) * 0.06, 0.35, 0.2 + s.ton * 0.06);
    const h = s.r * (0.9 + s.ton * 0.6);
    krone(strauch, s.x, bodenY(s.x, s.n) + h * 0.55, -s.n, s.r * (0.9 + zufall(s.x, 1) * 0.4), h * 0.55, Math.round(28 + s.r * 20), 0.7, farbe, s.x * 3 + s.n);
  }
  const rinde = new THREE.MeshStandardMaterial({ color: 0x4d4238, roughness: 1 });
  const birkenRinde = new THREE.MeshStandardMaterial({ color: 0xb9b5ad, roughness: 0.9 });
  const blatt = (art: 'laub' | 'birke' | 'strauch') => new THREE.MeshStandardMaterial({ map: blattTextur(art), alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true, roughness: 0.85 });
  const add = (geo: THREE.BufferGeometry | null, m: THREE.Material) => { if (!geo) return; const x = new THREE.Mesh(geo, m); x.castShadow = true; x.receiveShadow = true; g.add(x); };
  add(zusammen(holz), rinde); add(zusammen(birke), birkenRinde);
  add(blattGeo(laub), blatt('laub')); add(blattGeo(birkenLaub), blatt('birke')); add(blattGeo(strauch), blatt('strauch'));
  return g;
}

/** Menschen als Karten, die zur Kamera schauen. */
function menschen(liste: Mensch[], bodenY: (x: number, n: number) => number, auge: THREE.Vector3): THREE.Group {
  const g = new THREE.Group();
  for (const m of liste) {
    const geo = new THREE.PlaneGeometry(0.9, 1.8);
    geo.translate(0, 0.9, 0);
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: menschTextur(m.ton), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 }));
    mesh.position.set(m.x, bodenY(m.x, m.n), -m.n);
    mesh.rotation.y = Math.atan2(auge.x - m.x, auge.z + m.n);
    mesh.castShadow = true;
    g.add(mesh);
  }
  return g;
}

// --------------------------------------------------------------- Gelände

const inRing = (r: Ring, p: Punkt) => enthaelt([[r]], p);
function randAbstand(r: Ring, p: Punkt): number {
  let d = Infinity;
  for (let i = 0; i < r.length; i++) d = Math.min(d, abstandPunktStrecke(p, r[i], r[(i + 1) % r.length]));
  return d;
}

/**
 * Das Gelände als Gitter: die Ebene des Orts, am Wasser eine Böschung, die unter den Wasserspiegel taucht (kein harter
 * Rand, Jury). Rasen wiederholt sich in Metern; in der Vogelschau liegt das Luftbild darauf.
 */
function gelaende(plan: SzenenPlan, schritt: number) {
  const [e0, n0, e1, n1] = plan.ausschnitt;
  const breite = e1 - e0, seg = Math.min(320, Math.ceil(breite / schritt));
  const geo = new THREE.PlaneGeometry(breite, n1 - n0, seg, seg);
  geo.rotateX(-Math.PI / 2);
  geo.translate((e0 + e1) / 2 - plan.ursprung[0], 0, -((n0 + n1) / 2 - plan.ursprung[1]));
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv2 = new Float32Array(pos.count * 2);
  const ebene = (x: number, n: number) => plan.hang[0] * x + plan.hang[1] * n - 0.15;
  const ufer = plan.spiegel;
  const hoehe = (x: number, n: number) => {
    const y = ebene(x, n);
    if (ufer == null || !plan.wasser.length) return y;
    const p: Punkt = [x, n];
    let d = Infinity, nass = false;
    for (const r of plan.wasser) { const e = randAbstand(r, p); if (e < d) d = e; if (inRing(r, p)) nass = true; }
    if (nass) return ufer - 0.35 - Math.min(2.5, d * 0.35);
    const oben = Math.max(y, ufer + 0.25);
    const t = Math.min(1, d / 5);
    return ufer - 0.35 + (oben - ufer + 0.35) * (t * t * (3 - 2 * t));
  };
  // Grosse, weiche Flecken im Rasen (10 bis 30 m): sonst sieht man die Kachel der Textur.
  const farbe = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), n = -pos.getZ(i);
    pos.setY(i, hoehe(x, n));
    uv2[i * 2] = x / 4; uv2[i * 2 + 1] = n / 4;
    const f = fbm(x / 22, n / 22, 5, 3), t = fbm(x / 9, n / 9, 8, 2);
    const hell = 0.82 + f * 0.32, gelb = (t - 0.5) * 0.12;
    farbe[i * 3] = hell * (1 + gelb); farbe[i * 3 + 1] = hell; farbe[i * 3 + 2] = hell * (1 - gelb * 0.5);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(farbe, 3));
  geo.computeVertexNormals();
  // uv: Luftbild (0..1 über den Ausschnitt, wie die PlaneGeometry liefert); uv1: Meter/4 für Rasen.
  geo.setAttribute('uv1', new THREE.BufferAttribute(uv2, 2));
  return { geo, hoehe };
}

/** Wege (Bänder, 1.5 m) und Sitzplätze als eigene Flächen 2 cm über dem Gelände. */
function belaege(plan: SzenenPlan, hoehe: (x: number, n: number) => number): THREE.Group {
  const g = new THREE.Group();
  const kies = belagTextur('kies'), platten = belagTextur('platten');
  const weg: number[] = [], wegUv: number[] = [];
  for (const w of plan.wege) for (let i = 1; i < w.length; i++) {
    const a = w[i - 1], b = w[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 0.05) continue;
    const nx = -(b[1] - a[1]) / len * 0.75, ny = (b[0] - a[0]) / len * 0.75;
    const stuecke = Math.ceil(len / 1);
    for (let k = 0; k < stuecke; k++) {
      const t0 = k / stuecke, t1 = (k + 1) / stuecke;
      const p = (t: number, s: number): number[] => { const x = a[0] + (b[0] - a[0]) * t + nx * s, n = a[1] + (b[1] - a[1]) * t + ny * s; return [x, hoehe(x, n) + 0.03, -n]; };
      const q = [p(t0, -1), p(t1, -1), p(t1, 1), p(t0, 1)];
      for (const j of [0, 2, 1, 0, 3, 2]) { weg.push(...q[j]); wegUv.push(q[j][0] / 2, -q[j][2] / 2); }
    }
  }
  if (weg.length) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(weg, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(wegUv, 2));
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: kies.farbe, normalMap: kies.relief, roughness: kies.rauh, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.receiveShadow = true; g.add(m);
  }
  for (const r of plan.sitzplaetze) {
    const s = new THREE.Shape(r.map(([x, n]) => new THREE.Vector2(x, n)));
    const geo = new THREE.ShapeGeometry(s);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute, uv = geo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), n = -pos.getZ(i); pos.setY(i, hoehe(x, n) + 0.05); uv.setXY(i, x / 2, n / 2); }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: platten.farbe, normalMap: platten.relief, roughness: platten.rauh, polygonOffset: true, polygonOffsetFactor: -3 }));
    m.receiveShadow = true; g.add(m);
  }
  return g;
}

/** Am Ufer: Steine und Schilf, wo das Wasser nahe an den Häusern liegt. */
function ufer(plan: SzenenPlan, hoehe: (x: number, n: number) => number): THREE.Group {
  const g = new THREE.Group();
  if (plan.spiegel == null) return g;
  const steine: THREE.BufferGeometry[] = [];
  const schilf = neuesBlattwerk();
  const halm = new THREE.Color().setHSL(0.17, 0.3, 0.3);
  for (const r of plan.wasser) for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let t = 0; t < len; t += 0.9) {
      const x = a[0] + (b[0] - a[0]) * (t / len), n = a[1] + (b[1] - a[1]) * (t / len);
      if (Math.hypot(x, n) > 120) continue;
      // Vor der Kamera nichts, was das Bild zudeckt.
      if ((['garten', 'abend'] as const).some(a => Math.hypot(plan.kameras[a].auge[0] - x, plan.kameras[a].auge[2] - n) < 14)) continue;
      const z = zufall(x, n);
      if (z < 0.55) {
        const s = new THREE.DodecahedronGeometry(0.18 + zufall(n, x) * 0.32, 1);
        s.scale(1, 0.55, 1.2); s.rotateY(z * 6);
        const dx = (zufall(x * 2, n) - 0.5) * 1.6, dn = (zufall(x, n * 2) - 0.5) * 1.6;
        s.translate(x + dx, Math.max(hoehe(x + dx, n + dn), plan.spiegel - 0.15), -(n + dn));
        steine.push(s);
      }
      if (z > 0.7 && zufall(Math.round(x / 6), Math.round(n / 6)) > 0.45) {
        // Schilf: schmale, hohe Büschel knapp im Wasser.
        for (let k = 0; k < 5; k++) {
          const hx = x + (zufall(k, x) - 0.5) * 1.4, hn = n + (zufall(k, n) - 0.5) * 1.4, hh = 0.7 + zufall(k, x + n) * 0.7, w = zufall(k, hx) * Math.PI;
          const c = halm.clone().multiplyScalar(0.8 + zufall(hn, k) * 0.4);
          for (const dw of [0, Math.PI / 2]) {
            const dx = Math.cos(w + dw) * 0.45, dz = Math.sin(w + dw) * 0.45, y0 = plan.spiegel - 0.2;
            const p = [[hx - dx, y0, -hn - dz], [hx + dx, y0, -hn + dz], [hx + dx, y0 + hh, -hn + dz], [hx - dx, y0 + hh, -hn - dz]];
            const uv = [[0, 0], [1, 0], [1, 1], [0, 1]];
            for (const j of [0, 1, 2, 0, 2, 3]) { schilf.pos.push(...p[j]); schilf.nor.push(0, 1, 0); schilf.uv.push(...uv[j]); schilf.col.push(c.r, c.g, c.b); }
          }
        }
      }
    }
  }
  const sg = zusammen(steine);
  if (sg) { const m = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ color: 0x9a948a, roughness: 0.85 })); m.castShadow = m.receiveShadow = true; g.add(m); }
  const bg = blattGeo(schilf);
  if (bg) { const m = new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ map: halmTextur(), alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true, roughness: 0.9 })); m.castShadow = true; g.add(m); }
  return g;
}

// --------------------------------------------------------------- Szene

const richtungZurSonne = (s: Sonne) => new THREE.Vector3(Math.sin(s.azimut) * Math.cos(s.hoehe), Math.sin(s.hoehe), -Math.cos(s.azimut) * Math.cos(s.hoehe));

export interface Eingabe { projekt: Bauprojekt; variante: Pick<Variante, 'baufeld'> & { ort?: Ort } }

/** Was der Bericht (src/lib/bericht) für das Titelbild aufruft: die Bilder als PNG. */
export async function visualisierungBilder(e: Eingabe, wahl: VisWahl = {}): Promise<VisBild[]> {
  const plan = szenenPlan(e.projekt, e.variante, wahl);
  const sonneJe = sonnen(plan, wahl);
  const breite = wahl.breite ?? 1600, format = wahl.format ?? 1.6, hoehe = Math.round(breite / format);
  // Güte wie die 3D-Karte (karte3d-guete.ts): ein grosses Gerät zeichnet doppelt so gross und verkleinert, mit feiner
  // Schattenkarte und Umgebungsverdeckung; ein Handy einfach (der Speicher des iPhones ist knapp).
  const q = guete(0, { dpr: typeof window !== 'undefined' ? window.devicePixelRatio : 1, breite, hoehe, gross: typeof window !== 'undefined' && window.innerWidth >= 1024 });
  const klein = !q.schatten;
  const ss = klein ? 1 : 2;
  const W = breite * ss, H = hoehe * ss;

  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: klein, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const szene = new THREE.Scene();
  const st = stoffe(plan.material);
  const { gruppe, raeume, abendLicht } = haeuser(plan, st);
  szene.add(gruppe);

  // Gelände: Rasen auf Augenhöhe, Luftbild in der Vogelschau.
  const { geo: bodenGeo, hoehe: bodenY } = gelaende(plan, klein ? 3 : 1.5);
  const rasen = rasenTextur();
  const rasenStoff = new THREE.MeshStandardMaterial({ map: rasen.farbe, normalMap: rasen.relief, roughness: rasen.rauh, vertexColors: true });
  // Rasen in Metern (uv1), nicht über den ganzen Ausschnitt gestreckt.
  for (const t of [rasen.farbe, rasen.relief]) t.channel = 1;
  const boden = new THREE.Mesh(bodenGeo, rasenStoff);
  boden.receiveShadow = true;
  szene.add(boden);
  const bodenPx = klein ? 1024 : 2048;
  let luftStoff: THREE.MeshStandardMaterial | null = null;
  const holeLuftbild = async () => {
    if (luftStoff) return luftStoff;
    const bild = await luftbild(plan, bodenPx, !!wahl.ohneLuftbild);
    luftStoff = new THREE.MeshStandardMaterial({ map: luftbildTextur(plan, bild, bodenPx), roughness: 1 });
    return luftStoff;
  };
  szene.add(belaege(plan, bodenY));
  szene.add(ufer(plan, bodenY));
  // Weiter draussen eine ruhige Wiese bis zum Horizont.
  const dg = new THREE.CircleGeometry(4000, 64).rotateX(-Math.PI / 2);
  dg.translate(0, (plan.spiegel ?? 0) - 1.2, 0);
  const draussen = new THREE.Mesh(dg, new THREE.MeshStandardMaterial({ color: 0x6f7d58, roughness: 1 }));
  szene.add(draussen);

  // Wasser: flacher Spiegel mit Wellen, spiegelt Himmel und Häuser.
  let wasser: Water | null = null;
  if (plan.spiegel != null && plan.wasser.length) {
    const [e0, n0, e1, n1] = plan.ausschnitt;
    const wg = new THREE.PlaneGeometry(Math.max(e1 - e0, 2000), Math.max(n1 - n0, 2000));
    const tex = wellen();
    wasser = new Water(wg, { textureWidth: klein ? 512 : 1024, textureHeight: klein ? 512 : 1024, waterNormals: tex, sunDirection: new THREE.Vector3(0, 1, 0), sunColor: 0xffffff, waterColor: 0x1d3a3f, distortionScale: 0.2, fog: true });
    wasser.rotation.x = -Math.PI / 2;
    wasser.position.set((e0 + e1) / 2 - plan.ursprung[0], plan.spiegel, -((n0 + n1) / 2 - plan.ursprung[1]));
    // Wellen von 0.3 bis 2 m: die Normalenkarte kachelt alle gut 5 m.
    (wasser.material as THREE.ShaderMaterial).uniforms.size.value = 10;
    szene.add(wasser);
    // Ohne Wasser bis zum Horizont fiele die Wiese ab: unter dem Spiegel eine dunkle Fläche.
    draussen.position.y = -0.5;
  }

  // Nachbarhäuser: Weissmodell, hellgrau und ruhig, damit das Projekt vorne steht.
  // Leicht selbstleuchtend: auch ihre Schattenseite bleibt hell und tritt hinter das Projekt zurück.
  const nachbarStoff = new THREE.MeshStandardMaterial({ color: 0xd2d1cc, roughness: 0.95, emissive: 0x8a8984, emissiveIntensity: 0.55 });
  const nachbarGeo = zusammen(plan.nachbarn.map(n => {
    const c = n.ring.reduce((a, p) => [a[0] + p[0] / n.ring.length, a[1] + p[1] / n.ring.length], [0, 0]);
    const y0 = bodenY(c[0], c[1]) - 0.3;
    return platte(n.ring, y0, y0 + Math.max(3, n.hoehe) + 0.3);
  }));
  let nachbarn: THREE.Mesh | null = null;
  if (nachbarGeo) { nachbarn = new THREE.Mesh(nachbarGeo, nachbarStoff); nachbarn.castShadow = nachbarn.receiveShadow = true; szene.add(nachbarn); }

  szene.add(pflanzen(plan, bodenY));
  const leute = menschen(plan.menschen, bodenY, new THREE.Vector3());
  szene.add(leute);

  const sonne = new THREE.DirectionalLight(0xffffff, 3);
  sonne.castShadow = true;
  sonne.shadow.mapSize.set(klein ? 2048 : 4096, klein ? 2048 : 4096);
  sonne.shadow.bias = -0.0003; sonne.shadow.normalBias = 0.04;
  szene.add(sonne, sonne.target);
  const umgebung = new THREE.HemisphereLight(0xcfe2ff, 0x5b5a48, 0.2);
  szene.add(umgebung);
  const pmrem = new THREE.PMREMGenerator(renderer);

  const kamera = new THREE.PerspectiveCamera(50, breite / hoehe, 0.3, 6000);
  const arten = wahl.nur ?? (['garten', 'vogel', 'abend'] as BildArt[]);
  const aus: VisBild[] = [];
  let envZiel: THREE.WebGLRenderTarget | null = null;
  let himmelTex: THREE.Texture | null = null;
  let composer: EffectComposer | null = null;
  let ao: { configuration: Record<string, unknown>; setSize(w: number, h: number): void } | null = null;
  if (!klein) {
    try {
      const { N8AOPass } = await import('n8ao');
      composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType }));
      composer.setPixelRatio(1);
      composer.setSize(W, H);
      const pass = new N8AOPass(szene, kamera, W, H);
      pass.configuration.gammaCorrection = false;
      pass.configuration.aoRadius = 1.6;
      pass.configuration.distanceFalloff = 0.6;
      pass.configuration.intensity = 2.2;
      pass.configuration.aoSamples = 16;
      pass.configuration.denoiseSamples = 8;
      composer.addPass(pass);
      composer.addPass(new OutputPass());
      ao = pass as never;
    } catch { composer = null; }
  }
  try {
    for (const art of arten) {
      const s = sonneJe[art];
      const abend = art === 'abend', vogel = art === 'vogel';
      const d = richtungZurSonne(s);
      // Himmel und Umgebung je Bild.
      himmelTex?.dispose(); envZiel?.dispose();
      himmelTex = himmelBild(s, abend, klein ? 1536 : 3072);
      envZiel = pmrem.fromEquirectangular(himmelTex);
      szene.background = himmelTex;
      szene.backgroundIntensity = abend ? 0.95 : 1;
      szene.environment = envZiel.texture;
      szene.environmentIntensity = abend ? 0.5 : 0.65;

      const k = plan.kameras[art];
      // Schattenkarte eng um das, was das Bild zeigt: scharfe Schatten an Fassade, Deckenrand und Geländer.
      const zx = k.ziel[0], zn = k.ziel[2];
      const weit = vogel ? Math.max(80, (plan.ausschnitt[2] - plan.ausschnitt[0]) / 2) : Math.max(45, Math.hypot(k.auge[0] - zx, k.auge[2] - zn) + 25);
      Object.assign(sonne.shadow.camera, { left: -weit, right: weit, top: weit, bottom: -weit, near: 1, far: 1500 });
      sonne.shadow.camera.updateProjectionMatrix();
      sonne.target.position.set(zx, 0, -zn);
      sonne.position.set(zx, 0, -zn).addScaledVector(d, 600);
      // Abendsonne 3000 K, flach und warm; am Tag kräftige Sonne, wenig Himmelslicht (klare Schatten).
      sonne.color.set(abend ? 0xffa45c : 0xfff1de);
      sonne.intensity = abend ? 4.2 : 4.6;
      umgebung.intensity = abend ? 0.25 : 0.25;
      umgebung.color.set(abend ? 0x8a9ac8 : 0xd7e6ff);
      renderer.toneMappingExposure = abend ? 1.0 : 0.78;
      // Räume hinter dem Glas: am Tag dunkel, abends warm und weich (nicht jedes Fenster).
      const licht = abendLicht?.material as THREE.MeshStandardMaterial | undefined;
      if (licht) { licht.emissive.set(0xffb978); licht.emissiveMap = licht.map; licht.emissiveIntensity = abend ? 1.6 : 0; licht.needsUpdate = true; }
      if (raeume) (raeume.material as THREE.MeshStandardMaterial).color.set(abend ? 0x9a8f86 : 0xffffff);
      szene.fog = new THREE.Fog(abend ? 0xd9a98a : 0xd6e2ea, vogel ? 400 : 220, 3000);
      if (wasser) {
        const u = (wasser.material as THREE.ShaderMaterial).uniforms;
        u.sunDirection.value.copy(d).normalize();
        u.sunColor.value.set(abend ? 0xffb070 : 0xfff6e8);
        u.waterColor.value.set(abend ? 0x24303a : 0x1d3a3f);
      }
      // Vogelschau auf dem Luftbild, Augenhöhe auf Rasen (das Luftbild wäre dort gestreckt und unscharf).
      boden.material = vogel ? await holeLuftbild() : rasenStoff;
      // Die Nachbarn werfen in der Vogelschau keinen Schatten: das Luftbild hat seine eigenen.
      if (nachbarn) nachbarn.castShadow = !vogel;
      // Von oben stehen die Nachbarn halb durchsichtig: sie decken das Luftbild nicht zu und überstrahlen das Projekt nicht.
      nachbarStoff.transparent = vogel; nachbarStoff.opacity = vogel ? 0.55 : 1; nachbarStoff.depthWrite = !vogel; nachbarStoff.needsUpdate = true;
      // Menschen vorne, nur auf Augenhöhe.
      const vorne = art === 'vogel' ? [] : plan.vorne[art];
      const auge = new THREE.Vector3(k.auge[0], k.auge[1], -k.auge[2]);
      const extra = menschen(vorne, bodenY, auge);
      szene.add(extra);
      leute.children.forEach(m => { m.rotation.y = Math.atan2(auge.x - m.position.x, auge.z - m.position.z); });

      kamera.fov = (2 * Math.atan(Math.tan((k.sichtwinkel * Math.PI) / 360) / (breite / hoehe)) * 180) / Math.PI;
      kamera.aspect = breite / hoehe;
      kamera.position.copy(auge);
      kamera.lookAt(k.ziel[0], k.ziel[1], -k.ziel[2]);
      kamera.updateProjectionMatrix();
      // Shift: der Ausschnitt rückt nach oben, die Kamera bleibt waagrecht (Hauskanten lotrecht).
      if (k.verschiebung) { kamera.projectionMatrix.elements[9] = k.verschiebung; kamera.projectionMatrixInverse.copy(kamera.projectionMatrix).invert(); }
      if (ao) ao.configuration.aoRadius = vogel ? 4 : 1.6;

      if (composer) composer.render(); else renderer.render(szene, kamera);
      szene.remove(extra);
      extra.traverse(o => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.MeshStandardMaterial).map?.dispose(); } });

      // Verkleinern: aus doppelter Grösse glatte Kanten.
      let quelle: HTMLCanvasElement = canvas;
      if (ss > 1) {
        const { c, g } = leinwand(breite, hoehe);
        g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
        g.drawImage(canvas, 0, 0, breite, hoehe);
        quelle = c;
      }
      const png = await new Promise<Blob>((res, rej) => quelle.toBlob(b => (b ? res(b) : rej(new Error('Bild nicht erstellt'))), 'image/png'));
      aus.push({ art, titel: BILD_TITEL[art], unterschrift: UNTERSCHRIFT, sonne: s.zeit, png, breite, hoehe });
      wahl.fortschritt?.(aus.length, arten.length);
      // Pause: die Seite bleibt zwischen den Bildern bedienbar.
      await new Promise(r => setTimeout(r, 30));
    }
  } finally {
    envZiel?.dispose();
    himmelTex?.dispose();
    pmrem.dispose();
    composer?.dispose();
    szene.traverse(o => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); } });
    renderer.dispose();
    renderer.forceContextLoss();
  }
  return aus;
}
