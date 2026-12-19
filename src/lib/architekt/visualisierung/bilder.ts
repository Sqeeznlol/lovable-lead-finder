/**
 * Die drei Bilder der Visualisierung mit Three.js (MIT-Lizenz): Häuser aus
 * dem Bauprojekt in echtem Mass, Aussenwand nach Wahl, Fensterrahmen in
 * Bronze, Glas mit Spiegelung des Himmels, Geländer an Loggien und vor dem
 * Attika, Sonne für Ort und Zeit mit weichen Schatten, Himmel, Gelände mit
 * dem Luftbild des Bundes, Rasen, Wege, Sitzplätze, Bäume, Menschen, Wasser.
 *
 * Warum Three.js und nicht Cesium (das schon für die 3D-Karte im Projekt
 * ist): ein Bild für den Verkauf braucht Glas, das spiegelt, weiche
 * Schatten, Tonwerte wie eine Kamera und einen Himmel mit Abendlicht.
 * Cesium zeichnet eine Karte (Kacheln, Globus, Navigation) und kann das
 * Licht nicht so steuern; ein Standbild braucht keine Kacheln. Three.js
 * kommt nur mit diesem Teil, über einen dynamischen Import aus der Tafel,
 * die selbst mit `nachladen()` geladen wird.
 *
 * Tempo: es wird je Bild ein einziges Mal gezeichnet, mit einer Pause
 * dazwischen (die Seite bleibt bedienbar). Dichte und Glättung nach
 * `karte3d-guete.ts`, Schattenkarte auf dem Handy kleiner.
 */
import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { guete } from '@/lib/karte3d-guete';
import type { Bauprojekt } from '@/lib/architekt/projekt/typen';
import type { Ort } from '@/lib/architekt/projekt/ort';
import type { Variante } from '@/lib/architekt/typen';
import type { Punkt, Ring } from '@/lib/architekt/geometrie';
import type { WandArt } from '@/lib/architekt/projekt/wand';
import { BILD_TITEL, UNTERSCHRIFT, sonnen, szenenPlan, zufall, type BildArt, type PlanWahl, type Sonne, type SzenenPlan } from './plan';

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
  return { c, g: c.getContext('2d')! };
}

function rauschen(g: CanvasRenderingContext2D, w: number, h: number, staerke: number, saat: number) {
  const bild = g.getImageData(0, 0, w, h);
  for (let i = 0; i < bild.data.length; i += 4) {
    const r = (zufall(i * 0.37 + saat, saat) - 0.5) * staerke;
    bild.data[i] += r; bild.data[i + 1] += r; bild.data[i + 2] += r;
  }
  g.putImageData(bild, 0, 0);
}

function textur(c: HTMLCanvasElement, wiederholen = true) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (wiederholen) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** Eine Fläche der Aussenwand, 4 × 4 m je Kachel. */
function wandTextur(art: WandArt | 'stein'): THREE.Texture {
  const { c, g } = leinwand(512, 512);
  if (art === 'putz') {
    g.fillStyle = '#ece6da'; g.fillRect(0, 0, 512, 512);
    rauschen(g, 512, 512, 10, 1);
  } else if (art === 'holz') {
    // Senkrechte Schalung, Lärche: Bretter 14 cm, Fugen dunkel.
    const brett = 512 / (4 / 0.14);
    for (let i = 0; i * brett < 512; i++) {
      const z = zufall(i, 7);
      g.fillStyle = `rgb(${150 + z * 30},${108 + z * 22},${72 + z * 16})`;
      g.fillRect(i * brett, 0, brett, 512);
      g.fillStyle = 'rgba(40,28,18,0.55)'; g.fillRect(i * brett, 0, 1.5, 512);
    }
    rauschen(g, 512, 512, 14, 2);
  } else if (art === 'klinker') {
    // Läuferverband: Steine 24 × 6.5 cm mit 1 cm Fuge.
    g.fillStyle = '#9b9187'; g.fillRect(0, 0, 512, 512);
    const sx = 512 / (4 / 0.25), sy = 512 / (4 / 0.075);
    for (let r = 0; r * sy < 512; r++) for (let k = -1; k * sx < 512; k++) {
      const z = zufall(r, k);
      g.fillStyle = `rgb(${120 + z * 40},${62 + z * 22},${44 + z * 14})`;
      g.fillRect(k * sx + (r % 2) * sx / 2 + 1, r * sy + 1, sx - 2, sy - 2);
    }
    rauschen(g, 512, 512, 12, 3);
  } else {
    // Naturstein, hell, in Lagen (Sockel und Erdgeschoss zur Putzfassade).
    g.fillStyle = '#cfc6b6'; g.fillRect(0, 0, 512, 512);
    let y = 0;
    while (y < 512) {
      const hoch = 18 + zufall(y, 1) * 26;
      let x = -zufall(y, 2) * 60;
      while (x < 512) {
        const breit = 40 + zufall(x, y) * 90, z = zufall(y, x);
        g.fillStyle = `rgb(${196 + z * 30},${186 + z * 28},${168 + z * 24})`;
        g.fillRect(x + 1.5, y + 1.5, breit - 3, hoch - 3);
        x += breit;
      }
      y += hoch;
    }
    rauschen(g, 512, 512, 16, 4);
  }
  const t = textur(c);
  return t;
}

/** Kleine Wellen als Normalenkarte (Kachel 6 m): das Wasser glitzert, statt wie ein Spiegel zu stehen. */
function wellen(): THREE.Texture {
  const { c, g } = leinwand(256, 256);
  const bild = g.createImageData(256, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const w = (k: number, a: number, b: number) => Math.cos(((x * a + y * b) / 256) * Math.PI * 2 * k);
    const nx = 0.5 * w(3, 1, 0.3) + 0.3 * w(7, 0.4, 1) + 0.2 * w(13, -0.7, 0.6);
    const ny = 0.5 * w(4, 0.2, 1) + 0.3 * w(9, 1, -0.5) + 0.2 * w(11, 0.6, 0.8);
    const i = (y * 256 + x) * 4;
    bild.data[i] = 128 + nx * 60; bild.data[i + 1] = 128 + ny * 60; bild.data[i + 2] = 255; bild.data[i + 3] = 255;
  }
  g.putImageData(bild, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / 6, 1 / 6);
  return t;
}

function rasenMuster(g: CanvasRenderingContext2D, w: number, h: number) {
  g.fillStyle = '#5f8a3a'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < (w * h) / 40; i++) {
    const x = zufall(i, 1) * w, y = zufall(i, 2) * h, z = zufall(i, 3);
    g.fillStyle = `rgba(${80 + z * 50},${115 + z * 45},${50 + z * 20},0.35)`;
    g.fillRect(x, y, 2, 2);
  }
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

/** Das Bild des Bodens: Luftbild, darüber auf dem Grundstück Rasen, Wege und Plätze aus dem Projekt. */
function bodenTextur(plan: SzenenPlan, bild: HTMLImageElement | null, px: number): THREE.Texture {
  const { c, g } = leinwand(px, px);
  const [e0, n0, e1, n1] = plan.ausschnitt;
  const s = px / (e1 - e0);
  const auf = ([x, n]: Punkt): [number, number] => [(x + plan.ursprung[0] - e0) * s, (n1 - (n + plan.ursprung[1])) * s];
  if (bild) g.drawImage(bild, 0, 0, px, px);
  else rasenMuster(g, px, px);
  const pfad = (r: Ring) => { g.beginPath(); r.forEach((p, i) => { const [x, y] = auf(p); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.closePath(); };
  // Rasen auf dem Grundstück: überdeckt den heutigen Bestand im Luftbild.
  const rasen = leinwand(256, 256);
  rasenMuster(rasen.g, 256, 256);
  g.save();
  g.fillStyle = g.createPattern(rasen.c, 'repeat')!;
  for (const r of plan.grundstueck) { pfad(r); g.fill(); }
  // Grosse, weiche Flecken (2 bis 8 m), damit der Rasen lebt; nur auf dem Grundstück.
  for (const r of plan.grundstueck) { pfad(r); }
  g.clip();
  for (let i = 0; i < 900; i++) {
    const x = zufall(i, 11) * px, y = zufall(i, 12) * px, rr = (2 + zufall(i, 13) * 6) * s, hell = zufall(i, 14) > 0.5;
    const v = g.createRadialGradient(x, y, 0, x, y, rr);
    v.addColorStop(0, hell ? 'rgba(160,185,90,0.22)' : 'rgba(55,80,35,0.22)'); v.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = v; g.fillRect(x - rr, y - rr, rr * 2, rr * 2);
  }
  g.restore();
  // Unter den Häusern ein heller Kiesrand (Traufstreifen), 0.5 m.
  g.fillStyle = '#b9b2a4';
  for (const d of plan.daecher) { pfad(d.ring.map(p => p)); g.fill(); }
  // Wege: Chaussierung hell, 1.5 m breit.
  g.strokeStyle = '#d6cfc0'; g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = 1.6 * s;
  for (const w of plan.wege) { g.beginPath(); w.forEach((p, i) => { const [x, y] = auf(p); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke(); }
  // Sitzplätze und Vorplätze: Naturstein in Platten.
  g.fillStyle = '#c9c0ae';
  for (const r of plan.sitzplaetze) { pfad(r); g.fill(); }
  g.strokeStyle = 'rgba(120,110,95,0.5)'; g.lineWidth = Math.max(1, 0.03 * s);
  for (const r of plan.sitzplaetze) { pfad(r); g.stroke(); }
  const t = textur(c, false);
  return t;
}

// ------------------------------------------------------------ Bauteile

function quader(a: Punkt, b: Punkt, dicke: number, von: number, bis: number): THREE.BufferGeometry | null {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (len < 0.01 || bis - von < 0.005) return null;
  const geo = new THREE.BoxGeometry(len, bis - von, dicke);
  // Textur in Metern: 4 m je Kachel, entlang der Wand und in der Höhe.
  const uv = geo.attributes.uv as THREE.BufferAttribute, pos = geo.attributes.position as THREE.BufferAttribute, nor = geo.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(nor.getX(i)), nz = Math.abs(nor.getZ(i));
    const u = nz > 0.5 ? pos.getX(i) : nx > 0.5 ? pos.getZ(i) : pos.getX(i);
    const v = Math.abs(nor.getY(i)) > 0.5 ? pos.getZ(i) : pos.getY(i) + von;
    uv.setXY(i, u / 4, v / 4);
  }
  const w = Math.atan2(b[1] - a[1], b[0] - a[0]);
  geo.rotateY(w);
  geo.translate((a[0] + b[0]) / 2, (von + bis) / 2, -(a[1] + b[1]) / 2);
  return geo;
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
  for (const x of l) { if (!x.attributes.uv) x.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(x.attributes.position.count * 2), 2)); }
  return l.length ? mergeGeometries(l, false) : null;
};

interface Stoffe { wand: THREE.Material; sockel: THREE.Material; decke: THREE.Material; glas: THREE.MeshPhysicalMaterial; licht: THREE.MeshStandardMaterial; rahmen: THREE.Material; gelaender: THREE.Material }

function stoffe(material: WandArt): Stoffe {
  const wand = new THREE.MeshStandardMaterial({ map: wandTextur(material), roughness: material === 'klinker' ? 0.85 : 0.9 });
  return {
    wand,
    sockel: material === 'putz' ? new THREE.MeshStandardMaterial({ map: wandTextur('stein'), roughness: 0.8 }) : wand,
    decke: new THREE.MeshStandardMaterial({ color: 0xdcd7cd, roughness: 0.85 }),
    glas: new THREE.MeshPhysicalMaterial({ color: 0x3a4a52, metalness: 0.55, roughness: 0.04, envMapIntensity: 1.6, reflectivity: 0.9, clearcoat: 1, clearcoatRoughness: 0.03 }),
    licht: new THREE.MeshStandardMaterial({ color: 0x2b2620, emissive: 0xffc27a, emissiveIntensity: 1.6, roughness: 0.2 }),
    rahmen: new THREE.MeshStandardMaterial({ color: 0x6e5636, metalness: 0.85, roughness: 0.38 }),
    gelaender: new THREE.MeshPhysicalMaterial({ color: 0x9fb3b8, metalness: 0, roughness: 0.05, transmission: 0.6, transparent: true, opacity: 0.35 }),
  };
}

/** Die Häuser: Wände, Decken, Dach, Glas mit Rahmen, Geländer; im Abendbild leuchten einige Fenster. */
function haeuser(plan: SzenenPlan, st: Stoffe): { gruppe: THREE.Group; fensterAbend: THREE.Mesh | null } {
  const gruppe = new THREE.Group();
  const wand: THREE.BufferGeometry[] = [], sockel: THREE.BufferGeometry[] = [], decke: THREE.BufferGeometry[] = [], glas: THREE.BufferGeometry[] = [], licht: THREE.BufferGeometry[] = [], rahmen: THREE.BufferGeometry[] = [], gel: THREE.BufferGeometry[] = [];
  const unten = Math.min(...plan.teile.map(t => t.q.von));
  for (const t of plan.teile) {
    const { a, b, dicke, von, bis } = t.q;
    if (t.gelaender) {
      gel.push(quader(a, b, 0.02, von, bis)!);
      rahmen.push(quader(a, b, 0.06, bis - 0.04, bis + 0.02)!);
      continue;
    }
    if (t.q.glas) {
      const g = quader(a, b, 0.03, von, bis);
      if (!g) continue;
      (zufall(a[0], a[1] + von) < 0.35 ? licht : glas).push(g);
      // Rahmen: Bronze, 6 cm, rundum, etwas vor dem Glas.
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len, f = 0.06;
      const a2: Punkt = [a[0] + ux * f, a[1] + uy * f], b2: Punkt = [b[0] - ux * f, b[1] - uy * f];
      for (const r of [quader(a, a2, 0.12, von, bis), quader(b2, b, 0.12, von, bis), quader(a, b, 0.12, von, von + f), quader(a, b, 0.12, bis - f, bis)]) if (r) rahmen.push(r);
      if (len > 1.8) { const m: Punkt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; const r = quader([m[0] - ux * 0.025, m[1] - uy * 0.025], [m[0] + ux * 0.025, m[1] + uy * 0.025], 0.1, von, bis); if (r) rahmen.push(r); }
      continue;
    }
    const geo = quader(a, b, dicke, von, bis);
    if (!geo) continue;
    // Deckenplatten (über die ganze Tiefe) hell; die unterste Etage zur Putzfassade aus Naturstein.
    if (dicke > 1.5) decke.push(geo);
    else (von < unten + 3.2 ? sockel : wand).push(geo);
  }
  // Dach: über jedem Geschoss eine Platte, mit Dachrand; vor dem Attika ein Geländer auf dem Rand.
  for (const d of plan.daecher) {
    decke.push(platte(d.ring, d.hoehe, d.hoehe + 0.3));
    const darueber = plan.daecher.some(x => x.haus === d.haus && x.hoehe > d.hoehe + 0.5);
    for (let i = 0; i < d.ring.length; i++) {
      const a = d.ring[i], b = d.ring[(i + 1) % d.ring.length];
      decke.push(quader(a, b, 0.3, d.hoehe + 0.3, d.hoehe + 0.55)!);
      if (darueber) { gel.push(quader(a, b, 0.02, d.hoehe + 0.55, d.hoehe + 1.4)!); rahmen.push(quader(a, b, 0.05, d.hoehe + 1.36, d.hoehe + 1.42)!); }
    }
  }
  const netz = (g: THREE.BufferGeometry[], m: THREE.Material, schatten = true) => {
    const geo = zusammen(g);
    if (!geo) return null;
    const x = new THREE.Mesh(geo, m);
    x.castShadow = schatten; x.receiveShadow = true;
    gruppe.add(x);
    return x;
  };
  netz(wand, st.wand); netz(sockel, st.sockel); netz(decke, st.decke); netz(glas, st.glas, false); netz(rahmen, st.rahmen); netz(gel, st.gelaender, false);
  const fensterAbend = netz(licht, st.glas, false);
  return { gruppe, fensterAbend };
}

/** Eine Kugel mit unregelmässiger Oberfläche (Laub), fest aus der Saat. */
function laub(r: number, saat: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(r, 3);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const f = 1 + (zufall(Math.round(x * 7) + saat, Math.round(y * 7) + Math.round(z * 7) * 13) - 0.5) * 0.28;
    p.setXYZ(i, x * f, y * f * 0.92, z * f);
  }
  g.computeVertexNormals();
  return g;
}

const stammStoff = new Map<string, THREE.Material>();
function baum(b: SzenenPlan['baeume'][number]): THREE.Group {
  const g = new THREE.Group();
  const stamm = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.22, b.hoehe * 0.6, 7), stammStoff.get('s') ?? stammStoff.set('s', new THREE.MeshStandardMaterial({ color: 0x4a3c30, roughness: 1 })).get('s')!);
  stamm.position.y = b.hoehe * 0.3;
  stamm.castShadow = true;
  g.add(stamm);
  // Laub: dunkles Grün mit Spiel, Bestandesbäume etwas kühler.
  const gruen = new THREE.Color().setHSL((b.bestand ? 0.27 : 0.21) + b.ton * 0.07, 0.38 + b.ton * 0.12, 0.17 + b.ton * 0.07);
  const m = new THREE.MeshStandardMaterial({ color: gruen, roughness: 0.95 });
  const n = 7;
  for (let i = 0; i < n; i++) {
    const r = b.krone * (0.42 + zufall(b.x + i, b.n) * 0.3);
    const kugel = new THREE.Mesh(laub(r, i + b.x), m);
    const w = i * 2.4 + b.ton * 6, aussen = i ? b.krone * (0.35 + zufall(i, b.n) * 0.35) : 0;
    kugel.position.set(Math.cos(w) * aussen, b.hoehe * 0.58 + (i ? (zufall(i, b.x) - 0.2) * b.krone * 1.1 : b.krone * 0.55), Math.sin(w) * aussen);
    kugel.castShadow = true; kugel.receiveShadow = true;
    g.add(kugel);
  }
  return g;
}

function busch(b: SzenenPlan['buesche'][number]): THREE.Mesh {
  const m = new THREE.Mesh(laub(b.r, b.x), new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(0.24 + b.ton * 0.06, 0.35, 0.16 + b.ton * 0.06), roughness: 1 }));
  m.scale.y = 0.75;
  m.castShadow = m.receiveShadow = true;
  return m;
}

function mensch(m: SzenenPlan['menschen'][number]): THREE.Group {
  const farben = [0x2f3b4c, 0x7a5a44, 0xd9d4c8, 0x3e4a3a, 0x8a3b2f, 0x4b4b52];
  const g = new THREE.Group();
  const koerper = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 1.05, 4, 10), new THREE.MeshStandardMaterial({ color: farben[m.ton % farben.length], roughness: 0.9 }));
  koerper.position.y = 0.72;
  const kopf = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), new THREE.MeshStandardMaterial({ color: 0xc8a28a, roughness: 0.8 }));
  kopf.position.y = 1.64;
  koerper.castShadow = kopf.castShadow = true;
  g.add(koerper, kopf);
  g.rotation.y = m.blick;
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
  // Güte wie die 3D-Karte (karte3d-guete.ts): ein grosses Gerät bekommt die feine Schattenkarte und das schärfere
  // Luftbild, ein Handy die halbe Auflösung (ein Bild zeichnet einmal, aber der Speicher des iPhones ist knapp).
  const q = guete(0, { dpr: typeof window !== 'undefined' ? window.devicePixelRatio : 1, breite, hoehe, gross: typeof window !== 'undefined' && window.innerWidth >= 1024 });
  const klein = !q.schatten;

  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1);
  renderer.setSize(breite, hoehe, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const szene = new THREE.Scene();
  const st = stoffe(plan.material);
  const { gruppe, fensterAbend } = haeuser(plan, st);
  szene.add(gruppe);

  // Gelände: eine Ebene mit dem Gefälle des Orts, darauf Luftbild und Projekt.
  const [e0, n0, e1, n1] = plan.ausschnitt;
  const bodenPx = klein ? 1024 : 2048;
  const bild = await luftbild(plan, bodenPx, !!wahl.ohneLuftbild);
  const bg = new THREE.PlaneGeometry(e1 - e0, n1 - n0, 32, 32);
  bg.rotateX(-Math.PI / 2);
  bg.translate((e0 + e1) / 2 - plan.ursprung[0], 0, -((n0 + n1) / 2 - plan.ursprung[1]));
  // Jede Fläche am Boden folgt der Ebene des Geländes (sonst taucht sie am Hang unter oder schwebt).
  const anHang = (geo: THREE.BufferGeometry, ueber: number) => {
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) pos.setY(i, plan.hang[0] * pos.getX(i) + plan.hang[1] * -pos.getZ(i) + ueber);
    geo.computeVertexNormals();
  };
  anHang(bg, -0.15);
  const boden = new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ map: bodenTextur(plan, bild, bodenPx), roughness: 1 }));
  boden.receiveShadow = true;
  szene.add(boden);
  // Weiter draussen eine ruhige Wiese bis zum Horizont, unter dem Luftbild.
  const dg = new THREE.CircleGeometry(4000, 48).rotateX(-Math.PI / 2);
  anHang(dg, -0.8);
  const draussen = new THREE.Mesh(dg, new THREE.MeshStandardMaterial({ color: 0x77875a, roughness: 1 }));
  draussen.receiveShadow = false;
  szene.add(draussen);

  // Wasser: knapp unter dem Gelände, glatt, spiegelt den Himmel.
  for (const r of plan.wasser) {
    const s = new THREE.Shape(r.map(([x, n]) => new THREE.Vector2(x, n)));
    const geo = new THREE.ShapeGeometry(s);
    geo.rotateX(-Math.PI / 2);
    anHang(geo, -0.08);
    const m = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ color: 0x173c47, roughness: 0.18, metalness: 0, clearcoat: 0.4, clearcoatRoughness: 0.1, envMapIntensity: 0.3, normalMap: wellen(), normalScale: new THREE.Vector2(0.35, 0.35) }));
    m.receiveShadow = true;
    szene.add(m);
  }

  // Nachbarhäuser: hell und ruhig, damit das Projekt vorne steht.
  const nachbarStoff = new THREE.MeshStandardMaterial({ color: 0xe6e2da, roughness: 0.95 });
  const nachbarGeo = zusammen(plan.nachbarn.map(n => {
    const c = n.ring.reduce((a, p) => [a[0] + p[0] / n.ring.length, a[1] + p[1] / n.ring.length], [0, 0]);
    const y0 = plan.hang[0] * c[0] + plan.hang[1] * c[1] - 0.2;
    return platte(n.ring, y0, y0 + Math.max(3, n.hoehe));
  }));
  if (nachbarGeo) { const m = new THREE.Mesh(nachbarGeo, nachbarStoff); m.castShadow = m.receiveShadow = true; szene.add(m); }

  for (const b of plan.baeume) { const t = baum(b); t.position.set(b.x, plan.hang[0] * b.x + plan.hang[1] * b.n - 0.15, -b.n); szene.add(t); }
  for (const b of plan.buesche) { const t = busch(b); t.position.set(b.x, plan.hang[0] * b.x + plan.hang[1] * b.n - 0.15 + b.r * 0.5, -b.n); szene.add(t); }
  for (const m of plan.menschen) { const t = mensch(m); t.position.set(m.x, plan.hang[0] * m.x + plan.hang[1] * m.n - 0.15, -m.n); szene.add(t); }

  // Himmel und Licht.
  const himmel = new Sky();
  himmel.scale.setScalar(3500);
  szene.add(himmel);
  const sonne = new THREE.DirectionalLight(0xffffff, 3);
  sonne.castShadow = true;
  const karte = klein ? 2048 : 4096;
  sonne.shadow.mapSize.set(karte, karte);
  const weit = Math.max(60, (e1 - e0) / 2);
  Object.assign(sonne.shadow.camera, { left: -weit, right: weit, top: weit, bottom: -weit, near: 1, far: 1200 });
  sonne.shadow.bias = -0.0004; sonne.shadow.normalBias = 0.03; sonne.shadow.radius = 4;
  szene.add(sonne, sonne.target);
  const umgebung = new THREE.HemisphereLight(0xcfe2ff, 0x6b6450, 0.9);
  szene.add(umgebung);
  const pmrem = new THREE.PMREMGenerator(renderer);

  const kamera = new THREE.PerspectiveCamera(50, breite / hoehe, 0.3, 5000);
  const arten = wahl.nur ?? (['garten', 'vogel', 'abend'] as BildArt[]);
  const aus: VisBild[] = [];
  let envZiel: THREE.WebGLRenderTarget | null = null;
  try {
    for (const art of arten) {
      const s = sonneJe[art];
      const abend = art === 'abend';
      const d = richtungZurSonne(s);
      const u = himmel.material.uniforms;
      u.turbidity.value = abend ? 6 : 2.2;
      u.rayleigh.value = abend ? 2.2 : 3;
      u.mieCoefficient.value = abend ? 0.006 : 0.003;
      u.mieDirectionalG.value = 0.85;
      u.sunPosition.value.copy(d);
      // Umgebung aus dem Himmel: davon spiegeln Glas und Wasser.
      envZiel?.dispose();
      const himmelSzene = new THREE.Scene();
      const h2 = new Sky(); h2.scale.setScalar(50);
      for (const k of Object.keys(u)) (h2.material.uniforms as Record<string, { value: unknown }>)[k].value = (u as Record<string, { value: unknown }>)[k].value;
      himmelSzene.add(h2);
      envZiel = pmrem.fromScene(himmelSzene, 0.02);
      szene.environment = envZiel.texture;
      szene.environmentIntensity = abend ? 0.55 : 0.8;

      sonne.position.copy(d.clone().multiplyScalar(400));
      sonne.color.set(abend ? 0xffb070 : 0xfff3e2);
      sonne.intensity = abend ? 2.6 : 4;
      umgebung.intensity = abend ? 0.35 : 1;
      umgebung.color.set(abend ? 0xffd2a8 : 0xd7e6ff);
      renderer.toneMappingExposure = abend ? 0.75 : 0.5;
      if (fensterAbend) fensterAbend.material = abend ? st.licht : st.glas;
      szene.fog = new THREE.Fog(abend ? 0xe8c9a6 : 0xd9e3ea, 180, 2200);

      const k = plan.kameras[art];
      // Sichtwinkel gilt waagrecht (wie bei einer Kamera); Three.js will ihn senkrecht.
      kamera.fov = (2 * Math.atan(Math.tan((k.sichtwinkel * Math.PI) / 360) / (breite / hoehe)) * 180) / Math.PI;
      kamera.aspect = breite / hoehe;
      kamera.position.set(k.auge[0], k.auge[1], -k.auge[2]);
      kamera.lookAt(k.ziel[0], k.ziel[1], -k.ziel[2]);
      kamera.updateProjectionMatrix();

      renderer.render(szene, kamera);
      const png = await new Promise<Blob>((res, rej) => canvas.toBlob(b => (b ? res(b) : rej(new Error('Bild nicht erstellt'))), 'image/png'));
      aus.push({ art, titel: BILD_TITEL[art], unterschrift: UNTERSCHRIFT, sonne: s.zeit, png, breite, hoehe });
      wahl.fortschritt?.(aus.length, arten.length);
      // Pause: die Seite bleibt zwischen den Bildern bedienbar.
      await new Promise(r => setTimeout(r, 30));
    }
  } finally {
    envZiel?.dispose();
    pmrem.dispose();
    szene.traverse(o => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); } });
    renderer.dispose();
    renderer.forceContextLoss();
  }
  return aus;
}
