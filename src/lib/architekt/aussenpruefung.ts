/**
 * Misst Wege, Zufahrt, Rampe und Tiefgarage eines fertigen Projekts nach (26. Dezember), ohne die Funktionen zu fragen, die sie gelegt
 * haben (wegnetz.ts, weg.ts, garage.ts): nur an den Linien, Flächen und Höhen, die der Lageplan zeichnet, am Grundstück und am Gelände des
 * Bundes. Für die Freigabe (freigabe.ts).
 *
 *   weg     jeder gezeichnete Weg liegt in seiner ganzen Breite auf dem eigenen Land, ausser auf den letzten Metern vor der Strasse, läuft durch kein
 *           Haus, hat ein Höhenprofil, steigt neben den Treppen höchstens 6 % und liegt höchstens 1.00 m unter und, über seine ganze Breite, 1.50 m
 *           über dem gewachsenen Gelände; jede Stufe ist höchstens 17.5 cm hoch
 *   rampe   Zufahrt und Rampe liegen auf dem eigenen Land und in keinem Haus, steigen höchstens 15 % (auf den ersten 5 m 8 %), gehen ohne Knick
 *           und ohne Stufe ineinander über, biegen nirgends enger als mit 5.35 m Radius in der Mitte, und über der Fahrbahn bleiben am Tor 2.30 m;
 *           die Decke der Garage liegt unter dem Boden
 *
 *   boeschung  wo das neue Gelände steiler als 1:1 und steiler als das gewachsene ist, steht eine gezeichnete Stützmauer
 *
 * Toleranzen: 5 cm, wie in der Freigabe; Flächen 0.15 m² (ein Streifen von 1 cm auf 15 m).
 */
import { enthaelt, flaecheMass, gemeinsam, ohne, type Flaeche, type Punkt } from './geometrie';
import { gelaendeAmHaus, gelaendeHoehe } from './projekt/ort';
import type { Bauprojekt } from './projekt/typen';
import type { Variante } from './typen';

export interface AussenGrund { regel: 'weg' | 'rampe' | 'boeschung'; satz: string }
/** Dieselben Grenzen wie im Text der Studie, hier von Hand geschrieben: eine geänderte Zahl dort soll auffallen. */
const SOLL = { weg: 0.06, stufe: 0.175, ab: 1.0, auf: 1.5, breite: 1.2, fahrt: 0.15, einfahrt: { bis: 5, neigung: 0.08 }, radius: 5.35, licht: 2.3, vorStrasse: 2.5 } as const;
const TOL = 0.05, FLAECHE = 0.15, /** Auf 0.25 m gemessen: 1:1 und ein Stellriemen von 8 cm. */ STEIL = 1.32;
const zahl = (n: number) => n.toFixed(2), l2 = (a: Punkt, b: Punkt) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** Ein Streifen je Abschnitt eines Linienzugs, ohne die Ecken aussen: die prüft ein Kreis aus zwölf Punkten. */
function streifen(zug: Punkt[], b: number): Flaeche {
  return zug.slice(1).flatMap((q, i): Flaeche => { const p = zug[i], l = l2(p, q); if (l < 1e-6) return []; const n: Punkt = [(-(q[1] - p[1]) / l) * (b / 2), ((q[0] - p[0]) / l) * (b / 2)]; return [[[[p[0] - n[0], p[1] - n[1]], [q[0] - n[0], q[1] - n[1]], [q[0] + n[0], q[1] + n[1]], [p[0] + n[0], p[1] + n[1]]]]]; });
}
const quadrat = (p: Punkt, r: number): Flaeche => [[[[p[0] - r, p[1] - r], [p[0] + r, p[1] - r], [p[0] + r, p[1] + r], [p[0] - r, p[1] + r]]]];
const winkel = (a: Punkt, b: Punkt) => Math.atan2(b[1] - a[1], b[0] - a[0]), diff = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

/**
 * Wo eine Böschung steiler als 1:1 ohne Mauer steht: alle 0.50 m um Wege, Felder und Häuser je ein Schritt von 0.25 m nach Osten und nach
 * Norden. Zurück kommen die steilste Stelle und ihre Zahl.
 */
export function steileBoeschungen(p: Bauprojekt, v: Variante): { neigung: number; anzahl: number } {
  const k = p.haeuser[0]?.koerper, gel = v.ort?.gelaende, graben = k?.graben ?? [];
  if (!k || k.kote == null || !gel || !graben.length) return { neigung: 0, anzahl: 0 };
  const ohne: { q: Punkt; m: number }[] = [];
  const neu = gelaendeAmHaus(k, gel), alt = gelaendeAmHaus(k, gel, true), ring = p.garage?.unterirdisch ? p.garage.rampe.ring : null, zu: Flaeche = [...p.haeuser.map(h => [h.koerper.geschosse[0].umriss]), ...(ring ? [[ring]] : [])];
  const strecken = graben.flatMap(g => g.mauern ?? []).flatMap(w => w.punkte.slice(1).map((q, i): [Punkt, Punkt] => [w.punkte[i].p, q.p])), mauerBei = (q: Punkt) => strecken.some(([a, b]) => { const l = l2(a, b) || 1, t = Math.max(0, Math.min(1, ((q[0] - a[0]) * (b[0] - a[0]) + (q[1] - a[1]) * (b[1] - a[1])) / l ** 2)); return Math.hypot(a[0] + (b[0] - a[0]) * t - q[0], a[1] + (b[1] - a[1]) * t - q[1]) < 0.6; });
  const da = new Set<string>(), S = 0.25;
  for (const f of [...graben.flatMap(g => g.wege ?? []), ...p.haeuser.map(h => h.koerper)]) {
    const r = Math.hypot(f.laenge, f.tiefe) / 2 + 3.5;
    for (let x = Math.ceil((f.mitte[0] - r) * 2); x <= (f.mitte[0] + r) * 2; x++) for (let y = Math.ceil((f.mitte[1] - r) * 2); y <= (f.mitte[1] + r) * 2; y++) da.add(`${x} ${y}`);
  }
  for (const n of da) {
    const [x, y] = n.split(' ').map(q => +q / 2), q: Punkt = [x, y], z = neu(q), nb = ([[x + S, y], [x, y + S]] as Punkt[]).map(o => ({ o, z: neu(o) })).filter(k => Math.abs(k.z - z) / S > STEIL);
    if (!nb.length || enthaelt(zu, q)) continue;
    const z0 = alt(q);
    for (const { o, z: z1 } of nb) {
      if (enthaelt(zu, o)) continue;
      const m = Math.abs(z1 - z) / S;
      if (m > Math.abs(alt(o) - z0) / S + 0.4 && !mauerBei([(q[0] + o[0]) / 2, (q[1] + o[1]) / 2])) ohne.push({ q: [(q[0] + o[0]) / 2, (q[1] + o[1]) / 2], m });
    }
  }
  // Eine einzelne Stelle ist das Ende einer Mauer oder ein Stellriemen; zwei nebeneinander sind eine Böschung.
  const da2 = ohne.filter(a => ohne.some(b => b !== a && l2(a.q, b.q) < 0.8));
  return { neigung: Math.max(0, ...da2.map(a => a.m)), anzahl: da2.length };
}

export function aussenPruefen(p: Bauprojekt, v: Variante): AussenGrund[] {
  const aus: AussenGrund[] = [], a = p.aussen, land = v.baufeld.grundstueck, haeuser: Flaeche = v.koerper.map(k => [k.geschosse.find(g => g.art === 'voll')?.umriss ?? k.geschosse[0].umriss]);
  if (!a) return aus;
  const gel = v.ort?.gelaende, roh = (q: Punkt) => gelaendeHoehe(gel, q);
  const weg = (satz: string) => aus.push({ regel: 'weg', satz }), rampe = (satz: string) => aus.push({ regel: 'rampe', satz });
  // Wie viel einer Fläche neben dem eigenen Land liegt, m²; vor der Strasse darf sie hinaus.
  const daneben = (f: Flaeche, enden: Punkt[]) => f.reduce((s, t) => s + flaecheMass(ohne([t], land, ...enden.map(e => quadrat(e, SOLL.vorStrasse)))), 0);

  for (const e of a.eingaenge) {
    if (!e.weg) { if (e.ohne) weg(`${e.haus}: zur Haustür führt kein Weg.`); continue; }
    const ziel = e.weg[e.weg.length - 1], f = streifen(e.weg, e.breite), neben = daneben(f, [ziel]) + e.weg.slice(1, -1).filter(q => l2(q, ziel) > SOLL.vorStrasse).reduce((s, q) => s + Array.from({ length: 12 }, (_, i): Punkt => [q[0] + (e.breite / 2 - TOL) * Math.cos((i * Math.PI) / 6), q[1] + (e.breite / 2 - TOL) * Math.sin((i * Math.PI) / 6)]).filter(x => !enthaelt(land, x)).length, 0);
    if (e.breite < SOLL.breite - 1e-6) weg(`${e.haus}: der Weg ist nur ${zahl(e.breite)} m breit, verlangt sind ${zahl(SOLL.breite)} m.`);
    if (neben > FLAECHE) weg(`${e.haus}: der Weg liegt nicht in seiner ganzen Breite auf dem eigenen Land.`);
    // Vor der Haustür beginnt er am eigenen Haus: dort darf sein Rand die Fassade berühren.
    const imHaus = flaecheMass(gemeinsam(streifen(e.weg, Math.min(1.2, e.breite)), haeuser));
    if (imHaus > FLAECHE) weg(`${e.haus}: der Weg läuft durch ein Haus.`);
    if (!gel || roh(ziel) == null) continue;
    const z = e.profil?.punkte ?? [];
    if (z.length < 2 && e.laenge > 1) { weg(`${e.haus}: der Weg hat kein Höhenprofil.`); continue; }
    const treppe = (s0: number, s1: number) => e.profil!.treppen.some(t => s1 > t.von + 1e-6 && s0 < t.bis - 1e-6);
    let steil = 0, ab = 0, auf = 0;
    z.forEach((q, i) => {
      const g = roh(q.p); if (g != null) { ab = Math.max(ab, g - q.z); auf = Math.max(auf, q.z - g); }
      // Am talseitigen Rand liegt das Gelände am tiefsten: aufgeschüttet wird dort am meisten.
      for (const o of [z[i - 1], z[i + 1]]) if (o && l2(o.p, q.p) > 0.05) for (const v of [1, -1]) { const l = l2(o.p, q.p), h = roh([q.p[0] - (v * (o.p[1] - q.p[1]) * e.breite) / 2 / l, q.p[1] + (v * (o.p[0] - q.p[0]) * e.breite) / 2 / l]); if (h != null) auf = Math.max(auf, q.z - h); }
      // Um eine Ecke ist der Weg länger als die Luftlinie zwischen seinen Punkten, bei einem rechten Winkel um 1.41.
      if (i && !treppe(z[i - 1].s, q.s)) { const l = Math.min(1.42 * l2(z[i - 1].p, q.p), q.s - z[i - 1].s); if (l > 0.05) steil = Math.max(steil, Math.abs(q.z - z[i - 1].z) / l); }
    });
    if (steil > SOLL.weg + 0.003) weg(`${e.haus}: der Weg steigt neben den Treppen bis ${Math.round(steil * 100)} %, höchstens ${SOLL.weg * 100} %.`);
    if (ab > SOLL.ab + TOL) weg(`${e.haus}: der Weg liegt bis ${zahl(ab)} m unter dem Gelände, höchstens ${zahl(SOLL.ab)} m.`);
    if (auf > SOLL.auf + TOL) weg(`${e.haus}: der Weg liegt bis ${zahl(auf)} m über dem Gelände, höchstens ${zahl(SOLL.auf)} m.`);
    for (const t of e.profil?.treppen ?? []) if (t.hoehe / t.stufen > SOLL.stufe + 0.002) weg(`${e.haus}: die Stufen der Aussentreppe sind ${Math.round((t.hoehe / t.stufen) * 1000) / 10} cm hoch, höchstens ${SOLL.stufe * 100} cm.`);
  }

  const hang = steileBoeschungen(p, v);
  if (hang.anzahl) aus.push({ regel: 'boeschung', satz: `Neben Wegen und Feldern steht eine Böschung mit ${Math.round(hang.neigung * 100)} % ohne Stützmauer, höchstens 100 %.` });

  const g = a.park, r = g?.rampe.koerper, zug = g?.zufahrtProfil ?? [];
  if (!g) return aus;
  if (g.zufahrt.length) {
    const f = g.zufahrt.map((q): Flaeche[number] => [q]), enden = zug.length ? [zug[0].p] : [];
    // Vorplätze vor Feldern an der Strasse gehören dazu und liegen ganz auf dem Land.
    if (daneben(f, enden) > 0.4) rampe('Die Zufahrt liegt nicht ganz auf dem eigenen Land.');
    if (flaecheMass(gemeinsam(f, haeuser)) > FLAECHE) rampe('Die Zufahrt läuft durch ein Haus.');
  }
  let s = 0;
  zug.slice(1).forEach((q, i) => {
    const l = l2(zug[i].p, q.p), n = l > 0.05 ? Math.abs(q.z - zug[i].z) / l : 0, hoechst = s < SOLL.einfahrt.bis - 0.6 ? SOLL.einfahrt.neigung : SOLL.fahrt;
    if (n > hoechst + 0.005) rampe(`Die Zufahrt steigt ${zahl(s)} m nach der Strasse ${Math.round(n * 100)} %, höchstens ${Math.round(hoechst * 100)} %.`);
    s += l;
  });
  // Enger als ein Auto fährt: über je 2.5 m Weg davor und danach der Radius des Kreises durch drei Punkte.
  const bogen = (i: number) => { let j = i, k = i; while (j > 0 && l2(zug[j].p, zug[i].p) < 2.5) j--; while (k < zug.length - 1 && l2(zug[k].p, zug[i].p) < 2.5) k++; const [A, B, C] = [zug[j].p, zug[i].p, zug[k].p], q = Math.abs((B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0])); return q < 1e-6 || l2(A, B) < 1.5 || l2(B, C) < 1.5 ? Infinity : (l2(A, B) * l2(B, C) * l2(A, C)) / (2 * q); };
  const eng = Math.min(Infinity, ...zug.map((_, i) => bogen(i)));
  if (eng < SOLL.radius - 0.6) rampe(`Die Zufahrt biegt mit ${zahl(eng)} m Radius, ein Auto braucht ${zahl(SOLL.radius)} m.`);
  if (!g.unterirdisch) return dedupe(aus);

  if (!r || !g.rampe.ring) { rampe('Die Tiefgarage hat keine gezeichnete Rampe.'); return dedupe(aus); }
  if (daneben([[g.rampe.ring]], []) > FLAECHE) rampe('Die Rampe liegt nicht ganz auf dem eigenen Land.');
  if (flaecheMass(gemeinsam([[g.rampe.ring]], haeuser)) > FLAECHE) rampe('Die Rampe läuft durch ein Haus.');
  for (const e of a.eingaenge) if (e.weg && flaecheMass(gemeinsam([[g.rampe.ring]], streifen(e.weg, e.breite))) > 4 * FLAECHE) rampe(`${e.haus}: der Weg zur Haustür läuft über die offene Rampe.`);
  const pk = r.punkte, steil = Math.max(...pk.slice(1).map((q, i) => Math.abs(q.z - pk[i].z) / (l2(pk[i].p, q.p) || 1)));
  if (steil > SOLL.fahrt + 0.005) rampe(`Die Rampe steigt ${Math.round(steil * 100)} %, höchstens ${SOLL.fahrt * 100} %.`);
  const sohle = v.koerper[0]?.kote != null ? p.haeuser[0]?.koerper.garage?.sohle : null, unten = pk[pk.length - 1].z;
  if (Math.abs(unten - r.tor.unten) > TOL || (sohle != null && Math.abs(unten - sohle) > TOL)) rampe('Die Rampe endet nicht auf dem Boden der Garage.');
  if (r.tor.licht < SOLL.licht - 1e-6) rampe(`Das Tor der Garage ist ${zahl(r.tor.licht)} m hoch, verlangt sind ${zahl(SOLL.licht)} m.`);
  // Am Kopf: gleiche Höhe, gleiche Richtung.
  const ende = zug[zug.length - 1];
  if (ende && l2(ende.p, r.kopf) > 0.3) rampe('Zwischen Zufahrt und Rampe liegt eine Lücke.');
  else if (ende) {
    if (Math.abs(ende.z - pk[0].z) > TOL) rampe(`Zwischen Zufahrt und Rampe liegt eine Stufe von ${zahl(Math.abs(ende.z - pk[0].z))} m.`);
    if (zug.length > 1 && diff(winkel(zug[zug.length - 2].p, ende.p), winkel(r.kopf, r.fuss)) > (14 * Math.PI) / 180) rampe('Die Zufahrt stösst mit einem Knick auf die Rampe.');
  }
  // Die Decke der Garage liegt unter dem neuen Gelände, neben den Häusern alle rund 2 m gemessen.
  const k0 = p.haeuser[0]?.koerper;
  if (gel && sohle != null && k0?.kote != null && g.umriss.length) {
    const neu = gelaendeAmHaus(k0, gel), [A, B, , D] = g.umriss, nx = Math.max(2, Math.ceil(l2(A, B) / 2)), ny = Math.max(2, Math.ceil(l2(A, D) / 2)), decke = sohle + SOLL.licht + 0.25;
    let frei = 0;
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) { const q: Punkt = [A[0] + ((B[0] - A[0]) * i) / nx + ((D[0] - A[0]) * j) / ny, A[1] + ((B[1] - A[1]) * i) / nx + ((D[1] - A[1]) * j) / ny]; if (enthaelt(haeuser, q) || enthaelt([[g.rampe.ring]], q)) continue; frei = Math.max(frei, decke - neu(q) - k0.kote); }
    if (frei > TOL) rampe(`Die Decke der Tiefgarage liegt bis ${zahl(frei)} m über dem Boden.`);
  }
  return dedupe(aus);
}
const dedupe = (l: AussenGrund[]) => l.filter((g, i) => l.findIndex(x => x.satz === g.satz) === i);
