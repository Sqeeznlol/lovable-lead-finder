/**
 * Der Fassadenschnitt 1:20 (Lücke 6, docs/smart-architekt.md; architekt-wissen «Aus echten Plänen», Darstellung 12:
 * ab 1:50 Baustoff-Schraffuren mit Legende, Beleg BP100 S. 21-27). Seit der Jury vom 19. Dezember («kein
 * Fassadenschnitt, sondern ein Wandschnitt») liegt er durch eine Fensterachse und zeigt, was ein Büro zeigt:
 *
 *   unten das Erdgeschoss auf der Bodenplatte mit Dämmung und Magerbeton, Sockel 0.30 m mit Spritzwasserstreifen
 *   aus Kies und Perimeterdämmung bis unter die Bodenplatte; das Fenster mit Brüstung, Fensterbank, Sturz und
 *   Storenkasten; dann, nach einem Bruch (die Geschosse dazwischen sind gleich), das oberste Geschoss mit demselben
 *   Fenster und dem Flachdach: Dämmung im Gefälle, Aufbordung der Abdichtung am Dachrand und Dachrandabdeckung.
 *   Jede Schicht trägt eine Positionsnummer mit Hinweislinie; die Liste daneben nennt Name und Dicke.
 *
 * Koordinaten: x quer zur Fassade, 0 = Innenkante der Aussenwand, aussen positiv; z gezeichnet (unten das EG mit
 * FB = 0, oben das oberste Geschoss um den Bruch nach unten gerückt). Die Koten nennen die wahren Höhen.
 */
import { DACH_AUFBAU } from '../anbau-raeume';
import { kniestockVon } from './dachgeschoss';
import { achsen } from './index';
import { gelaendeAmHaus, mitGelaende, type Ort } from './ort';
import type { Haus } from './typen';
import { AUFBAU_QUELLE, BODENPLATTE, KELLERDECKE, baustoff, DACH, DECKE, SCHRAEGDACH, SCHRAFFUR, type Aufbau, type Baustoff, type Wandaufbau } from './wand';

export type SchnittTeil = 'wand' | 'decke' | 'dach' | 'erdreich' | 'boden' | 'fenster' | 'sockel' | 'rand';
export interface SchnittSchicht { x0: number; x1: number; z0: number; z1: number; stoff: Baustoff; name: string; teil: SchnittTeil; /** Vieleck statt Rechteck (Dämmung im Gefälle). */ ecken?: [number, number][]; /** Positionsnummer. */ nr?: number }
export interface Position { nr: number; name: string; dicke: number | null; /** Ziel der Hinweislinie. */ x: number; z: number }
export interface Fassadenschnitt {
  schichten: SchnittSchicht[];
  positionen: Position[];
  koten: { z: number; text: string }[];
  /** Bruch zwischen Erdgeschoss und oberstem Geschoss (gezeichnete z von, bis). */
  bruch: [number, number];
  legende: { stoff: Baustoff; name: string }[];
  aufbauten: { titel: string; schichten: { name: string; dicke: number }[] }[];
  rahmen: [number, number, number, number];
  gelaende: number;
  fenster: { bruestung: number; sturz: number; storen: number };
}

/** Annahmen des Schnitts (wie die Ansichten, ansicht.ts): Brüstung 1.00 m (SIA 358 Ziff. 3.2.1, Schutzhöhe), Sturz 0.50 m unter der nächsten Decke, Storenkasten 0.20 m, Sockel 0.30 m, Spritzwasserstreifen 0.30 m Kies, Dachrand 0.10 m über dem Substrat, Gefälle 1.5 %. */
export const SCHNITT_ANNAHMEN = { bruestung: 1.0, sturz: 0.5, storen: 0.2, sockel: 0.3, kies: 0.3, aufbordung: 0.1, gefaelle: 0.015 };
const INNEN = 1.1, AUSSEN = 0.75, LUECKE = 0.9, RAHMEN = 0.08;

/** Das Schrägdach über der Fassade: Neigung in Grad, Kniestock an der Fassade (dachgeschoss.ts), Wohnräume darunter. */
export interface SchnittSchraeg { neigung: number; kniestock: number; bewohnt: boolean }
/** Was der Fassadenschnitt vom Dach eines Hauses wissen muss; undefined beim Flachdach. */
export function schraegVon(h: Haus): SchnittSchraeg | undefined {
  return h.gestalt && h.gestalt.dach !== 'flach' && h.gestalt.neigung ? { neigung: h.gestalt.neigung, kniestock: kniestockVon(h), bewohnt: h.grundrisse.some(g => g.dachraum && g.wohnungen.length > 0) } : undefined;
}

/**
 * Was der Fassadenschnitt von einem Haus wissen muss, an einer Stelle für Seite, Bericht und Planset: dieselbe Kote und
 * dasselbe Gelände wie in Schnitten und Ansichten (vor der Mitte der Wohnseite).
 */
export function fassadenOptionen(h: Haus, gel?: Ort['gelaende']) {
  const g = h.koerper.geschosse, eg = g.find(x => x.name === 'Erdgeschoss')?.von ?? 0, voll = g.filter(x => x.art === 'voll'), { inLandesnetz } = achsen(h.koerper);
  return {
    geschosse: voll.length, kote: h.koerper.kote == null ? null : h.koerper.kote + eg, attika: g.some(x => x.art === 'attika'), schraeg: schraegVon(h), keller: g.some(x => x.art === 'unter'),
    gelaende: mitGelaende(gel) ? gelaendeAmHaus(h.koerper, gel)(inLandesnetz([h.koerper.laenge / 2, h.koerper.tiefe])) - eg : null,
  };
}

/** Der Satz zu den Aufbauten, mit dem Dach, das gezeichnet ist. */
export const aufbauSatz = (sg?: SchnittSchraeg) => (sg ? AUFBAU_QUELLE.text.replace('Flachdach begrünt mit PUR 18 cm', `Schrägdach ${sg.neigung}°, senkrecht gemessen 40 cm, Sparren 18 cm`) : AUFBAU_QUELLE.text);

/** `geschosse`: Vollgeschosse (für die Kote des obersten), `kote`: EG-Boden in m ü. M. */
export function fassadenschnitt(w: Wandaufbau, geschosshoehe: number, opt: { geschosse?: number; kote?: number | null; attika?: boolean; schraeg?: SchnittSchraeg; /** Neues Gelände an der Fassade über dem EG-Boden; ohne: 0.30 m darunter (Annahme). */ gelaende?: number | null; /** Unter dem Erdgeschoss liegt ein Keller, keine Bodenplatte. */ keller?: boolean } = {}): Fassadenschnitt {
  const H = geschosshoehe, A = SCHNITT_ANNAHMEN;
  const s: SchnittSchicht[] = [];
  const add = (q: SchnittSchicht) => { if (q.x1 - q.x0 > 1e-6 && q.z1 - q.z0 > 1e-6) s.push(q); };
  const tragend = w.schichten.find(l => /beton|backstein/i.test(l.name))!;
  const it = w.schichten.indexOf(tragend);
  const xs: number[] = [0];
  for (const l of w.schichten) xs.push(xs[xs.length - 1] + l.dicke);
  const xT0 = xs[it], xT1 = xs[it + 1], xA = xs[xs.length - 1];
  const dicke = (a: Aufbau, i: number) => a.schichten[i].dicke;
  const deckeBeton = DECKE.schichten[3].dicke, belag = DECKE.schichten.slice(0, 3).reduce((t, l) => t + l.dicke, 0);

  const D = deckeBeton + belag;
  const seg = (i: number, z0: number, z1: number) => { const l = w.schichten[i]; add({ x0: xs[i], x1: xs[i + 1], z0, z1, stoff: baustoff(l.name), name: l.name, teil: 'wand' }); };
  const innen = (i: number) => i < it, aussen = (i: number) => i > it;
  /** Fenster eines Geschosses ab FB `fb`: Brüstung, Rahmen, Storenkasten, Sturz 0.50 m unter dem nächsten Boden. */
  const fensterIn = (fb: number) => {
    const br = fb + A.bruestung, sturzUK = fb + H - A.sturz, storenUK = sturzUK - A.storen;
    add({ x0: xT1, x1: xA + 0.03, z0: br - 0.03, z1: br, stoff: 'putz', name: 'Fensterbank Aluminium', teil: 'fenster' });
    add({ x0: xT1, x1: xT1 + RAHMEN, z0: br, z1: storenUK, stoff: 'holz', name: 'Fenster Holz-Metall, 3-fach-Glas', teil: 'fenster' });
    add({ x0: xT1, x1: xA, z0: storenUK, z1: sturzUK, stoff: 'luft', name: 'Storenkasten, Rafflamellenstoren', teil: 'fenster' });
    return { br, sturzUK, storenUK };
  };
  const decke = (fb: number) => { let t = fb; DECKE.schichten.forEach((l, i) => { add({ x0: -INNEN, x1: i < 3 ? 0 : xT1, z0: t - l.dicke, z1: t, stoff: baustoff(l.name), name: l.name, teil: 'decke' }); t -= l.dicke; }); };

  // --- Erdgeschoss auf der Bodenplatte ---------------------------------------------------------------------------
  // Im Ausschnitt höchstens bis 0.95 m unter den Boden; liegt es tiefer, sagt es die Kote.
  const gelWahr = opt.gelaende ?? -A.sockel, gel = Math.min(-0.02, Math.max(opt.keller ? -0.95 : -0.35, gelWahr));
  let z = 0;
  const bodenNr: SchnittSchicht[] = [];
  const boden: Aufbau = opt.keller ? KELLERDECKE : BODENPLATTE;
  boden.schichten.forEach((l, i) => {
    const x1 = i < 3 ? 0 : xT1;
    const q: SchnittSchicht = { x0: -INNEN, x1, z0: z - l.dicke, z1: z, stoff: baustoff(l.name), name: l.name, teil: 'boden' };
    add(q); bodenNr.push(q); z -= l.dicke;
  });
  const ukPlatte = -belag - dicke(boden, 3);
  const ukAlles = opt.keller ? -1.3 : z;
  const eg = fensterIn(0);
  const bruch0 = H + 0.25;
  w.schichten.forEach((_, i) => {
    if (innen(i)) { seg(i, -belag, eg.br); seg(i, eg.sturzUK, H - D); seg(i, H - belag, bruch0); }
    else if (i === it) { seg(i, -belag, eg.br); seg(i, eg.sturzUK, H - D); seg(i, H - belag, bruch0); }
    else { seg(i, 0, eg.br - 0.03); seg(i, eg.sturzUK, bruch0); }
  });
  decke(H);
  const perimeter = opt.keller ? 'Perimeterdämmung XPS an der Kellerwand' : 'Perimeterdämmung XPS bis UK Bodenplatte';
  // Unter der Fassade: Perimeterdämmung bis UK Bodenplatte, aussen davor der Sockelputz bis 0.30 m über Terrain.
  add({ x0: xT1, x1: xA, z0: ukAlles, z1: 0, stoff: 'daemmung', name: perimeter, teil: 'sockel' });
  if (opt.keller) add({ x0: xT0, x1: xT1, z0: ukAlles, z1: ukPlatte, stoff: 'beton', name: 'Kellerwand Stahlbeton', teil: 'wand' });
  add({ x0: xA, x1: xA + 0.012, z0: gel - 0.2, z1: 0, stoff: 'putz', name: 'Sockelputz, Spritzwasserbereich', teil: 'sockel' });
  add({ x0: xA + 0.012, x1: xA + 0.012 + A.kies, z0: gel - 0.2, z1: gel, stoff: 'kies', name: 'Kiesstreifen 0.30 m, Spritzwasser', teil: 'erdreich' });
  add({ x0: xA + 0.012 + A.kies, x1: xA + AUSSEN, z0: gel - 0.2, z1: gel, stoff: 'erdreich', name: 'Erdreich', teil: 'erdreich' });
  add({ x0: xA, x1: xA + AUSSEN, z0: ukAlles, z1: gel - 0.2, stoff: 'erdreich', name: 'Erdreich', teil: 'erdreich' });
  if (!opt.keller) add({ x0: -INNEN, x1: xA + AUSSEN, z0: ukAlles - 0.2, z1: ukAlles, stoff: 'erdreich', name: 'Erdreich', teil: 'erdreich' });

  // --- Oberstes Geschoss mit Flachdach (nach dem Bruch) ---------------------------------------------------------------
  const bruch1 = bruch0 + LUECKE;
  const fbO = bruch1 + 0.25 + D;
  const og = fensterIn(fbO);
  const dachUK = fbO + H - D;
  w.schichten.forEach((_, i) => {
    if (i <= it) { seg(i, bruch1, fbO - D); seg(i, fbO - belag, og.br); seg(i, og.sturzUK, dachUK); }
    else { seg(i, bruch1, og.br - 0.03); seg(i, og.sturzUK, dachUK); }
  });
  decke(fbO);
  const zz = fbO - D;
  const positionen: Position[] = [];
  const pos = (name: string, dicke: number | null, x: number, zp: number) => { if (!positionen.some(p => p.name === name)) positionen.push({ nr: positionen.length + 1, name, dicke, x, z: zp }); };
  // Boden des Dachgeschosses und die Kote des Dachs (z gezeichnet), je nach Dach.
  const fbDach = fbO + H, sg = opt.schraeg;
  let oberkante: number;
  if (sg) {
  // Schrägdach (dachgeschoss.ts): Geschossdecke, Kniestock, darauf das Dach 0.40 m dick, 0.40 m vor der Fassade.
  const t = Math.tan((sg.neigung * Math.PI) / 180), vor = 0.4, summe = SCHRAEGDACH.schichten.reduce((u, l) => u + l.dicke, 0);
  const ok = (x: number) => fbDach + sg.kniestock + t * (xA - x);
  oberkante = ok(xA);
  decke(fbDach);
  w.schichten.forEach((l, i) => {
    const z0 = i <= it ? fbDach - belag : dachUK, za = ok(xs[i]) - DACH_AUFBAU, zb = ok(xs[i + 1]) - DACH_AUFBAU;
    if (zb > z0 + 0.01) add({ x0: xs[i], x1: xs[i + 1], z0, z1: za, stoff: baustoff(l.name), name: l.name, teil: 'wand', ecken: [[xs[i], z0], [xs[i + 1], z0], [xs[i + 1], zb], [xs[i], za]] });
  });
  let tief = 0;
  SCHRAEGDACH.schichten.forEach((l, i) => {
    const dz = (l.dicke / summe) * DACH_AUFBAU, x1 = i === SCHRAEGDACH.schichten.length - 1 ? xs[0] : xA + vor;
    add({ x0: -INNEN, x1, z0: ok(x1) - tief - dz, z1: ok(-INNEN) - tief, stoff: baustoff(l.name), name: l.name, teil: 'dach', ecken: [[-INNEN, ok(-INNEN) - tief], [x1, ok(x1) - tief], [x1, ok(x1) - tief - dz], [-INNEN, ok(-INNEN) - tief - dz]] });
    const xp = -0.75 + i * 0.15;
    pos(l.name, l.dicke, xp, ok(xp) - tief - dz / 2);
    tief += dz;
  });
  add({ x0: xA + vor, x1: xA + vor + 0.025, z0: ok(xA + vor) - DACH_AUFBAU, z1: ok(xA + vor) - 0.05, stoff: 'holz', name: 'Stirnbrett an der Traufe', teil: 'rand' });
  pos('Stirnbrett an der Traufe', null, xA + vor + 0.012, ok(xA + vor) - 0.2);
  } else {
  // Flachdach: Beton auf der tragenden Schicht, Dampfbremse, Dämmung im Gefälle (am Dachrand am dicksten), Abdichtung,
  // Substrat. Die Abdichtung ist am Dachrand hochgezogen (Aufbordung) und mit der Dachrandabdeckung geschlossen.
  const d = DACH.schichten; // von oben nach unten
  const beton = d[4], dampf = d[3], pur = d[2], abd = d[1], sub = d[0];
  const xR = xT1 - 0.01; // Innenseite der Aufbordung
  add({ x0: -INNEN, x1: xT1, z0: dachUK, z1: dachUK + beton.dicke, stoff: 'beton', name: beton.name, teil: 'dach' });
  let zr = dachUK + beton.dicke;
  add({ x0: -INNEN, x1: xR, z0: zr, z1: zr + dampf.dicke, stoff: 'abdichtung', name: dampf.name, teil: 'dach' }); zr += dampf.dicke;
  const gef = (INNEN + xR) * A.gefaelle;
  add({ x0: -INNEN, x1: xR, z0: zr, z1: zr + pur.dicke + gef, stoff: 'daemmung', name: `${pur.name}, im Gefälle ${(A.gefaelle * 100).toFixed(1)} %`, teil: 'dach', ecken: [[-INNEN, zr], [xR, zr], [xR, zr + pur.dicke + gef], [-INNEN, zr + pur.dicke]] });
  const zAbd = zr + pur.dicke + gef;
  add({ x0: -INNEN, x1: xR, z0: zAbd, z1: zAbd + abd.dicke, stoff: 'abdichtung', name: abd.name, teil: 'dach', ecken: [[-INNEN, zr + pur.dicke], [xR, zAbd], [xR, zAbd + abd.dicke], [-INNEN, zr + pur.dicke + abd.dicke]] });
  const zSub = zAbd + abd.dicke;
  add({ x0: -INNEN, x1: xR - 0.3, z0: zSub, z1: zSub + sub.dicke, stoff: 'kies', name: sub.name, teil: 'dach', ecken: [[-INNEN, zr + pur.dicke + abd.dicke], [xR - 0.3, zSub - 0.3 * A.gefaelle], [xR - 0.3, zSub + sub.dicke], [-INNEN, zSub + sub.dicke]] });
  add({ x0: xR - 0.3, x1: xR, z0: zSub, z1: zSub + sub.dicke, stoff: 'kies', name: 'Kiesstreifen am Dachrand', teil: 'dach' });
  oberkante = zSub + sub.dicke + A.aufbordung;
  // Dachrand: die äusseren Schichten der Wand gehen bis zur Oberkante; die Aufbordung innen davor; darüber das Blech.
  for (const q of s) if (q.teil === 'wand' && Math.abs(q.z1 - dachUK) < 1e-9 && q.x0 >= xT1 - 1e-9) q.z1 = oberkante;
  add({ x0: xR, x1: xT1, z0: zAbd, z1: oberkante, stoff: 'abdichtung', name: 'Aufbordung der Abdichtung', teil: 'rand' });
  add({ x0: xR - 0.03, x1: xA + 0.04, z0: oberkante, z1: oberkante + 0.02, stoff: 'putz', name: 'Dachrandabdeckung Blech, Gefälle nach innen', teil: 'rand' });

  // --- Positionen: jede Schicht einmal, mit Ziel im Bild --------------------------------------------------------------
  // Dach von oben nach unten.
  pos('Dachrandabdeckung Blech, Gefälle nach innen', null, (xR + xA) / 2, oberkante + 0.01);
  pos('Aufbordung der Abdichtung', null, (xR + xT1) / 2, oberkante - 0.05);
  pos(sub.name, sub.dicke, -0.6, zSub + sub.dicke / 2);
  pos(abd.name, abd.dicke, -0.4, zAbd - (xR + 0.4) * A.gefaelle * 0.5);
  pos(`${pur.name}, im Gefälle ${(A.gefaelle * 100).toFixed(1)} %`, pur.dicke, -0.8, zr + pur.dicke / 2);
  pos(dampf.name, dampf.dicke, -0.2, zr - dampf.dicke / 2);
  pos(`${beton.name} (Dachdecke)`, beton.dicke, -0.9, dachUK + beton.dicke / 2);
  }
  // Wand und Fenster im obersten Geschoss.
  w.schichten.forEach((l, i) => pos(l.name, l.dicke, (xs[i] + xs[i + 1]) / 2, (og.br + fbO) / 2 + 0.25 - i * 0.12));
  pos('Storenkasten, Rafflamellenstoren', A.storen, (xT1 + xA) / 2, (og.storenUK + og.sturzUK) / 2);
  pos('Fenster Holz-Metall, 3-fach-Glas', null, xT1 + RAHMEN / 2, (og.br + og.storenUK) / 2);
  pos('Fensterbank Aluminium', null, xA, og.br - 0.015);
  // Geschossdecke.
  DECKE.schichten.forEach((l, i) => pos(i === 3 ? `${l.name} (Geschossdecke)` : l.name, l.dicke, -0.3 - i * 0.18, (() => { let t = fbO; for (let j = 0; j < i; j++) t -= DECKE.schichten[j].dicke; return t - l.dicke / 2; })()));
  // Boden über Terrain, Sockel.
  bodenNr.forEach((q, i) => { if (i >= 3) pos(q.name, boden.schichten[i].dicke, -0.7 + i * 0.1, (q.z0 + q.z1) / 2); });
  pos(perimeter, null, (xT1 + xA) / 2, ukPlatte);
  pos('Sockelputz, Spritzwasserbereich', null, xA + 0.006, gel / 2);
  pos('Kiesstreifen 0.30 m, Spritzwasser', A.kies, xA + 0.17, gel - 0.1);

  const zPos = (zr0: number) => zr0;
  const kote = opt.kote ?? null, n = Math.max(1, opt.geschosse ?? 2);
  const fbOben = (n - 1) * H;
  const kt = (rel: number, zr0: number, was: string) => ({ z: zPos(zr0), text: `${was} ${Math.abs(rel) < 0.005 ? '±0.00' : `${rel > 0 ? '+' : '−'}${Math.abs(rel).toFixed(2)}`}${kote != null ? ` = ${(kote + rel).toFixed(2)} m ü. M.` : ''}` });
  const koten = [
    // Steht ein Attika darüber, ist das der Dachrand vor der Dachterrasse, nicht der oberste des Hauses: sonst stand
    // «OK Dachrand +9.31» hier und «+12.30» in den Ansichten (Julians PDF von Lachen).
    kt(oberkante - fbO + fbOben, oberkante, sg ? 'Traufe' : opt.attika ? 'OK Dachrand vor dem Attika' : 'OK Dachrand'),
    ...(sg ? [kt(fbOben + H, fbDach, sg.bewohnt ? 'FB DG' : 'OK Boden Estrich')] : []),
    // Mit einem Vollgeschoss ist das oberste das Erdgeschoss (Maur: die Traufe stand 3.00 m zu hoch).
    kt(0 + fbOben, fbO, n === 1 ? 'FB EG' : `FB ${n - 1}. OG`),
    kt(0, 0, 'FB EG'),
    { ...kt(gelWahr, gel, Math.abs(gelWahr - gel) > 0.02 ? 'Terrain, tiefer:' : 'Terrain') },
  ];
  const stoffe = [...new Set(s.map(q => q.stoff))];
  const xsAll = s.flatMap(q => [q.x0, q.x1]), zs = s.flatMap(q => [q.z0, q.z1]);
  return {
    schichten: s, positionen, koten, bruch: [bruch0, bruch1],
    legende: stoffe.map(st => ({ stoff: st, name: SCHRAFFUR[st].name })),
    aufbauten: [
      { titel: w.name, schichten: w.schichten.map(l => ({ name: l.name, dicke: l.dicke })) },
      { titel: DECKE.name, schichten: DECKE.schichten.map(l => ({ name: l.name, dicke: l.dicke })) },
      { titel: (sg ? SCHRAEGDACH : DACH).name, schichten: (sg ? SCHRAEGDACH : DACH).schichten.map(l => ({ name: l.name, dicke: l.dicke })) },
      { titel: boden.name, schichten: boden.schichten.map(l => ({ name: l.name, dicke: l.dicke })) },
    ],
    rahmen: [Math.min(...xsAll), Math.min(...zs), Math.max(...xsAll), Math.max(...zs)], gelaende: gel,
    fenster: { bruestung: A.bruestung, sturz: A.sturz, storen: A.storen },
  };
}

/**
 * Wo die Koten stehen, ohne sich zu überdecken (Abnahme vom 25. Dezember 2026: Traufe und Dachboden lagen aufeinander). `z`: die Höhe jeder
 * Kote, `ueber` und `unter`: wie viel Schrift über und unter ihrer Linie steht. Von oben nach unten weicht jede aus, unten nie tiefer als
 * `boden`; zurück kommt die Höhe der Schriftlinie, in der Folge von `z`.
 */
export function kotenStapeln(z: number[], ueber: number[], unter: number[], boden = -Infinity): number[] {
  const folge = z.map((_, i) => i).sort((a, b) => z[b] - z[a]), lage = [...z];
  folge.forEach((i, k) => { if (k) { const v = folge[k - 1]; lage[i] = Math.min(z[i], lage[v] - unter[v] - ueber[i]); } });
  for (let k = folge.length - 1; k >= 0; k--) { const i = folge[k], min = k === folge.length - 1 ? boden + unter[i] : lage[folge[k + 1]] + ueber[folge[k + 1]] + unter[i]; if (lage[i] < min) lage[i] = min; }
  return lage;
}
