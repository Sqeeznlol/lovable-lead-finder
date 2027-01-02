/**
 * Die übrigen Regeln mit Zahl, am gezeichneten Haus gemessen (elfte Abnahme, 28. Dezember 2026: vier Ursachen, aus denen 14 von 213
 * Empfehlungen das Recht verletzten, waren Regeln, die in den Dateien standen und die niemand las). Wie rechtspruefung.ts mit eigener Rechnung
 * aus Umrissen, Dachflächen und gezeichneten Flächen, nie aus Baufeld oder Suche:
 *
 *   Treppenhaus im Attika   § 292 lit. b PBG: was näher an der Fassade steht als der Rücksprung, je Traufseite höchstens ein Drittel der
 *                           Fassade (neue Fassung: die Hälfte), wo die Bauordnung nichts anderes sagt. Treppe, Lift, Schacht und Technik zählen mit
 *                           ihren Wänden; ausgenommen sind im Gesetz nur Kamine, Solaranlagen und «kleinere technisch bedingte Aufbauten».
 *   Dachaufbauten           § 292 lit. a: Lukarnen und Einschnitte je Seite
 *   Dachneigung             die grösste der gezeichneten Dachflächen
 *   Geschosse               Voll-, Dach- und Untergeschosse; eines weniger, wo der Erdgeschossboden zu hoch liegt (Winterthur Art. 69)
 *   Gebäudelänge            die längere Seite des kleinsten Rechtecks um das ganze Gebäude
 *   Strassenabstand         zu Strassen und Wegen ohne Baulinie; hinter jeder Verkehrsbaulinie
 *   Unterirdische Bauten    Tiefgarage, Rampe mit ihren Mauern und Keller: hinter der Baulinie (§ 99 PBG) und dem Abstand der Bauordnung
 *   Frei- und Grünfläche    Ziffer der Zone; Begrünung der nicht überbauten Fläche; Spielflächen ab so vielen Wohnungen
 *   Untergeschoss           höchstens dieser Teil bewohnt, höchstens dieser Teil der Aussenwand über dem gestalteten Boden (Bülach)
 *
 * Welche Regel wo gemessen ist und welche offen bleibt, steht in regeln.ts; `regeln.test.ts` zählt sie.
 */
import type { Punkt } from './geometrie';
import type { Lage, Variante } from './typen';
import { achsen } from './projekt';
import { dachaufsicht } from './projekt/dach';
import { aufbauBreite } from './projekt/dachgeschoss';
import { gelaendeAmHaus } from './projekt/ort';
import type { Bauprojekt, Haus } from './projekt/typen';
import { bodenHier, de, drin, fuss, gebaeudeAus, GRAD, hypot, mass, rand, RECHT_GENAU, umrisse, type RechtHier, type RechtMass, type RechtRegel } from './recht-geometrie';

/** Netz, in dem Flächen des Grundstücks gezählt werden, Meter. */
const NETZ = 0.5;
/** Ab so viel Weg vor der Fassade zählt ein Teil als Aufbau im Rücksprung, Meter: weniger ist Rundung. */
const SPIEL = 0.05;

/** Ob eine Strecke eine Linie öfter von einer Seite auf die andere quert als zurück: der Punkt liegt dann jenseits von ihr. */
function jenseits(von: Punkt, p: Punkt, linie: Punkt[]): boolean {
  let n = 0;
  for (let i = 1; i < linie.length; i++) {
    const [a, b] = [linie[i - 1], linie[i]], s = (x: Punkt, y: Punkt, q: Punkt) => (y[0] - x[0]) * (q[1] - x[1]) - (y[1] - x[1]) * (q[0] - x[0]);
    if (s(von, p, a) > 0 !== s(von, p, b) > 0 && s(a, b, von) > 0 !== s(a, b, p) > 0) n++;
  }
  return n % 2 === 1;
}
const zurLinie = (p: Punkt, l: Punkt[]) => Math.min(...l.slice(1).map((b, i) => { const f = fuss(p, l[i], b); return hypot(p[0] - f[0], p[1] - f[1]); }));

/** Breite dessen, was im Attika vor dem Rücksprung steht, je Traufseite, und wie lang die Fassade ist; in den Achsen des Hauses. */
export function attikaAufbau(h: Haus, ruecksprung: number): { breite: number; laenge: number } | null {
  const attika = umrisse(h, 'attika').filter(x => !x.g.dachraum), voll = umrisse(h, 'voll');
  if (!attika.length || !voll.length) return null;
  const { ex, ey } = achsen(h.koerper), unten = voll.reduce((a, b) => (b.bis > a.bis ? b : a)).ring;
  const uv = (p: Punkt, laengs: boolean): Punkt => { const x = p[0] * ex[0] + p[1] * ex[1], y = p[0] * ey[0] + p[1] * ey[1]; return laengs ? [x, y] : [y, x]; };
  const fuer = (laengs: boolean) => {
    const f = unten.map(p => uv(p, laengs)), v0 = Math.min(...f.map(p => p[1])), v1 = Math.max(...f.map(p => p[1])), u0 = Math.min(...f.map(p => p[0])), u1 = Math.max(...f.map(p => p[0]));
    let breit = 0;
    for (const seite of [0, 1]) {
      // Alle 0.05 m entlang der Fassade: reicht das Attika dort näher an sie als sein Rücksprung?
      let da = 0;
      const n = Math.round((u1 - u0) / 0.05);
      for (let i = 0; i < n; i++) {
        const u = u0 + ((i + 0.5) * (u1 - u0)) / n;
        const nah = Math.min(...attika.flatMap(a => { const r = a.ring.map(p => uv(p, laengs)), tief = ruecksprung * (a.bis - a.von) - SPIEL; return r.flatMap((p, j) => { const q = r[(j + 1) % r.length]; if ((p[0] - u) * (q[0] - u) > 0 || Math.abs(q[0] - p[0]) < 1e-9) return []; const w = p[1] + ((q[1] - p[1]) * (u - p[0])) / (q[0] - p[0]); return [(seite ? v1 - w : w - v0) - tief]; }); }), Infinity);
        if (nah < 0) da += (u1 - u0) / n;
      }
      breit = Math.max(breit, da);
    }
    return { breite: breit, laenge: u1 - u0 };
  };
  // Traufseiten sind die Längsseiten; ist das Haus fast quadratisch (bis 4 : 3), steht die Richtung des gedachten Firsts frei (Zürich Art. 7a Abs. 4, Kloten Art. 60).
  const L = h.koerper.laenge, T = h.koerper.tiefe, a = fuer(true), b = Math.max(L, T) / Math.min(L, T) <= 4 / 3 || T > L ? fuer(false) : null;
  return b && b.breite / b.laenge < a.breite / a.laenge ? b : a;
}

/** Die längere und die kürzere Seite des kleinsten Rechtecks um einen Grundriss, parallel zu einer seiner Seiten. */
function kleinstesRechteck(ringe: Punkt[][]): [number, number] {
  const punkte = ringe.flat();
  let best: [number, number] = [Infinity, Infinity];
  for (const r of ringe) r.forEach((a, i) => {
    const b = r[(i + 1) % r.length], l = hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 0.5) return;
    const c = (b[0] - a[0]) / l, s = (b[1] - a[1]) / l, us = punkte.map(p => p[0] * c + p[1] * s), vs = punkte.map(p => p[1] * c - p[0] * s), m: [number, number] = [Math.max(...us) - Math.min(...us), Math.max(...vs) - Math.min(...vs)];
    if (m[0] * m[1] < best[0] * best[1] - 1e-6) best = m;
  });
  return [Math.max(...best), Math.min(...best)];
}

/** Der gezeichnete Umriss der Tiefgarage und der Rampe mit ihren Mauern. */
function unterirdisch(p: Bauprojekt): { was: string; ring: Punkt[] }[] {
  const g = p.garage;
  if (!g?.unterirdisch) return [];
  const k = g.rampe.koerper;
  if (!k) return [{ was: 'die Tiefgarage', ring: g.umriss }, ...(g.rampe.ring ? [{ was: 'die Rampe', ring: g.rampe.ring }] : [])];
  const l = hypot(k.fuss[0] - k.kopf[0], k.fuss[1] - k.kopf[1]), t: Punkt = [(k.fuss[0] - k.kopf[0]) / l, (k.fuss[1] - k.kopf[1]) / l], b = k.breite / 2 + k.wand, eck = (q: Punkt, s: number): Punkt => [q[0] - t[1] * s, q[1] + t[0] * s];
  return [{ was: 'die Tiefgarage', ring: g.umriss }, { was: 'die Rampe', ring: [eck(k.kopf, -b), eck(k.fuss, -b), eck(k.fuss, b), eck(k.kopf, b)] }];
}

export function weitereRegeln(p: Bauprojekt, v: Variante, recht: RechtHier, lage: Pick<Lage, 'baulinien' | 'gelaende' | 'gelaendeRaster'>): RechtMass[] {
  const aus: RechtMass[] = [], haeuser = p.haeuser, boden = bodenHier(lage, v);
  const hoechstens = (regel: RechtRegel, ist: number, soll: number, einheit: RechtMass['einheit'], satz: string, quelle: string, spiel: number, mehr: Partial<RechtMass> = {}) => aus.push({ regel, ist, soll, einheit, art: 'hoechstens', ok: ist <= soll + spiel, satz, quelle, ...mehr });
  const mindestens = (regel: RechtRegel, ist: number, soll: number, einheit: RechtMass['einheit'], satz: string, quelle: string, spiel: number, mehr: Partial<RechtMass> = {}) => aus.push({ regel, ist, soll, einheit, art: 'mindestens', ok: ist >= soll - spiel, satz, quelle, ...mehr });

  // ---- Attika und Dach
  let kasten: { h: Haus; breite: number; laenge: number } | null = null;
  for (const h of haeuser) { const a = attikaAufbau(h, recht.attikaRuecksprung.wert); if (a && (!kasten || a.breite / a.laenge > kasten.breite / kasten.laenge)) kasten = { h, ...a }; }
  if (kasten && recht.attikaaufbau) {
    const { h, breite, laenge } = kasten, darf = recht.attikaaufbau.wert * laenge;
    hoechstens('Treppenhaus im Attika', breite, darf, 'm', breite < 0.1 ? `${h.name}: das Treppenhaus steht hinter dem Rücksprung des Attikas` : `${h.name}: das Treppenhaus steht auf ${de(breite, 2)} m vor dem Rücksprung des Attikas, zulässig ${de(darf, 2)} m (${de(recht.attikaaufbau.wert * 100)} % von ${de(laenge, 2)} m Fassade)`, recht.attikaaufbau.herkunft.quelle, 0.05);
  }
  let aufbau: { h: Haus; breite: number; laenge: number } | null = null, steil: { h: Haus; grad: number } | null = null;
  for (const h of haeuser) {
    const raeume = h.grundrisse.filter(g => g.dachraum).flatMap(g => [...g.wohnungen.flatMap(w => w.raeume), ...g.kerne.map(c => c.treppenhaus)]);
    for (const s of ['vorn', 'hinten'] as const) {
      const breite = raeume.flatMap(r => r.fenster).filter(f => f.dach === 'lukarne' && f.seite === s).reduce((t, f) => t + aufbauBreite(f), 0) + raeume.filter(r => r.einschnitt === s).reduce((t, r) => t + r.teile[0].x1 - r.teile[0].x0, 0);
      if (breite > 0 && (!aufbau || breite / h.koerper.laenge > aufbau.breite / aufbau.laenge)) aufbau = { h, breite, laenge: h.koerper.laenge };
    }
    if (h.gestalt && h.gestalt.dach !== 'flach' && recht.dachneigung) {
      const auf = dachaufsicht(p, h), i = auf.gruppe.indexOf(h);
      for (const t of auf.modell?.teile ?? []) if (t.art === 'ziegel' && t.haus === i && t.normale) { const grad = Math.acos(Math.min(1, Math.abs(t.normale[2]))) * GRAD; if (!steil || grad > steil.grad) steil = { h, grad }; }
    }
  }
  if (aufbau && recht.dachaufbau) hoechstens('Dachaufbauten', aufbau.breite, recht.dachaufbau.wert * aufbau.laenge, 'm', `${aufbau.h.name}: Lukarnen und Einschnitte auf ${de(aufbau.breite, 2)} m, zulässig ${de(recht.dachaufbau.wert * aufbau.laenge, 2)} m (${de(recht.dachaufbau.wert * 100)} % von ${de(aufbau.laenge, 2)} m Fassade)`, recht.dachaufbau.herkunft.quelle, 0.05);
  if (steil && recht.dachneigung) hoechstens('Dachneigung', steil.grad, recht.dachneigung.wert, '°', `${steil.h.name}: Dach ${de(steil.grad)}° geneigt, zulässig ${de(recht.dachneigung.wert)}°`, recht.dachneigung.herkunft.quelle, 0.5);

  // ---- Zahl der Geschosse
  for (const h of haeuser) {
    const voll = h.grundrisse.filter(g => g.geschoss.art === 'voll').length, ring = umrisse(h, 'voll')[0].ring, kote = h.koerper.kote, z = kote == null ? [] : rand(ring).map(boden).filter((x): x is number => x != null);
    const eg = recht.erdgeschossHoch, hoch = z.length ? kote! - Math.min(...z) : 0, weniger = !!eg && hoch > eg.ueber + RECHT_GENAU.hoehe && Math.max(...z) - Math.min(...z) <= eg.hangAb;
    if (recht.vollgeschosse) {
      const darf = recht.vollgeschosse.wert - (weniger ? 1 : 0);
      if (voll > darf || (h === haeuser[0] && !aus.some(m => m.regel === 'Geschosse'))) hoechstens('Geschosse', voll, darf, 'Geschoss', `${h.name}: ${voll} von ${darf} Vollgeschossen${weniger ? `, eines weniger, weil der Erdgeschossboden ${de(hoch, 2)} m über dem Boden liegt` : ''}`, weniger ? eg!.herkunft.quelle : recht.vollgeschosse.herkunft.quelle, 0);
    }
    const dach = h.grundrisse.filter(g => g.geschoss.art === 'attika'), schraeg = dach.some(g => g.dachraum), dachDarf = schraeg ? recht.dachgeschosse : recht.attika && recht.attika.wert > 0 ? recht.attika : recht.dachgeschosse;
    if (dach.length && dachDarf && dach.length > dachDarf.wert) hoechstens('Geschosse', dach.length, dachDarf.wert, 'Geschoss', `${h.name}: ${dach.length} ${schraeg ? 'Dachgeschoss' : 'Attika'}, zulässig ${dachDarf.wert}`, dachDarf.herkunft.quelle, 0);
    const wohnUg = h.grundrisse.filter(g => g.geschoss.art === 'unter' && !g.geschoss.nurNebenraeume && g.wohnungen.length);
    if (wohnUg.length && recht.untergeschosse && wohnUg.length > recht.untergeschosse.wert) hoechstens('Geschosse', wohnUg.length, recht.untergeschosse.wert, 'Geschoss', `${h.name}: ${wohnUg.length} Untergeschoss mit Wohnräumen, zulässig ${recht.untergeschosse.wert}`, recht.untergeschosse.herkunft.quelle, 0);
    // ---- Untergeschoss: wie viel davon bewohnt ist und wie viel seiner Wand man sieht
    const darf = recht.hang?.darf, ug = umrisse(h, 'unter')[0];
    if (darf?.anteil && wohnUg.length) {
      const wohnen = wohnUg.reduce((s, g) => s + g.wohnungen.reduce((t, w) => t + w.hnf + w.nnf + w.vf, 0), 0), ueber = mass(ring), sichtbar = z.length && ug ? z.reduce((s, x) => s + (kote! - x), 0) / z.length > (ug.bis - ug.von) / 2 : false;
      if (!sichtbar) hoechstens('Wohnen im Untergeschoss', wohnen, darf.anteil * ueber, 'm²', `${h.name}: ${de(wohnen)} m² Wohnen im Untergeschoss, zulässig ${de(darf.anteil * ueber)} m² (${de(darf.anteil * 100)} % des Vollgeschosses darüber)`, recht.hang!.herkunft.quelle, RECHT_GENAU.anteil * ueber);
    }
    if (darf?.sichtbarAnteil && ug && kote != null) {
      const neu = gelaendeAmHaus(h.koerper, v.ort?.gelaende), hoehe = ug.bis - ug.von, q = rand(ug.ring), frei = q.reduce((s, x) => s + Math.max(0, Math.min(hoehe, ug.bis - neu(x))), 0) / (q.length * hoehe);
      hoechstens('Untergeschoss', frei * 100, darf.sichtbarAnteil * 100, '%', `${h.name}: ${de(frei * 100)} % der Aussenwand des Untergeschosses über dem gestalteten Boden, zulässig ${de(darf.sichtbarAnteil * 100)} %`, recht.hang!.herkunft.quelle, 1);
    }
  }

  // ---- Länge des Gebäudes
  const gebaeude = gebaeudeAus(p);
  if (recht.gebaeudelaenge) {
    const l = gebaeude.map(g => ({ g, m: kleinstesRechteck(g.ringe)[0] })).reduce((a, b) => (b.m > a.m ? b : a));
    hoechstens('Gebäudelänge', l.m, recht.gebaeudelaenge.wert, 'm', `${l.g.namen.join(' und ')}: ${de(l.m, 2)} m lang, zulässig ${de(recht.gebaeudelaenge.wert, 2)} m`, recht.gebaeudelaenge.herkunft.quelle, RECHT_GENAU.abstand);
  }

  // ---- Strasse und Baulinien, über und unter dem Boden. Jenseits einer Linie liegt, was von der Mitte des Hauses aus hinter ihr liegt; das Haus selbst steht mit
  // der Mitte immer auf dem eigenen Grundstück.
  const linien = lage.baulinien.filter(b => b.verkehr).map(b => b.linie), strassen = v.baufeld.grenze.filter(g => g.art !== 'nachbar' && !g.baulinie), m0 = haeuser[0].koerper.mitte;
  const ueberLinie = (ring: Punkt[], von: Punkt) => Math.max(0, ...rand(ring).map(q => Math.max(0, ...linien.map(l => (jenseits(von, q, l) ? zurLinie(q, l) : 0)))));
  const eigene = v.baufeld.grundstueck.map(x => x[0]), nahe = (ring: Punkt[], s: { a: Punkt; b: Punkt }) => Math.min(...ring.flatMap((p, i) => { const q = ring[(i + 1) % ring.length], paar = (x: Punkt, a: Punkt, b: Punkt) => { const f = fuss(x, a, b); return hypot(x[0] - f[0], x[1] - f[1]); }; return [paar(p, s.a, s.b), paar(s.a, p, q), paar(s.b, p, q)]; }));
  if (recht.abstaendeGelesen) {
    let eng: { rand: number; ist: number; soll: number; name: string; art: string; quelle: string } | null = null;
    for (const g of gebaeude) for (const r of g.ringe) for (const s of strassen) { const soll = (s.art === 'strasse' ? recht.strasse : recht.weg).wert, ist = nahe(r, s); if (!eng || ist - soll < eng.rand) eng = { rand: ist - soll, ist, soll, name: g.namen.join(' und '), art: s.art === 'strasse' ? 'Strasse' : 'zum Weg', quelle: (s.art === 'strasse' ? recht.strasse : recht.weg).herkunft.quelle }; }
    if (eng) mindestens('Strassenabstand', eng.ist, eng.soll, 'm', `${eng.name}: ${de(eng.ist, 2)} m ${eng.art === 'Strasse' ? 'zur Strasse' : 'zum Weg'} ohne Baulinie, verlangt ${de(eng.soll, 2)} m`, eng.quelle, RECHT_GENAU.abstand);
  }
  if (linien.length) for (const g of gebaeude) g.haeuser.forEach((h, i) => { const d = ueberLinie(g.ringe[i], h.koerper.mitte); if (d > RECHT_GENAU.abstand) hoechstens('Strassenabstand', d, 0, 'm', `${h.name}: ${de(d, 2)} m über die Verkehrsbaulinie hinaus`, '§ 99 PBG; Baulinien im ÖREB-Kataster', RECHT_GENAU.abstand); });
  const tief = unterirdisch(p);
  if (tief.length) {
    let eng: { rand: number; ist: number; soll: number; satz: string; quelle: string; art: 'mindestens' | 'hoechstens' } | null = null;
    const nimm = (x: NonNullable<typeof eng>) => { if (!eng || x.rand < eng.rand) eng = x; };
    for (const { was, ring } of tief) {
      const name = was[0].toUpperCase() + was.slice(1);
      if (linien.length) { const d = ueberLinie(ring, m0); nimm({ rand: -d, ist: d, soll: 0, art: 'hoechstens', satz: d > RECHT_GENAU.abstand ? `${name} liegt ${de(d, 2)} m über die Verkehrsbaulinie hinaus` : `${name} liegt hinter der Verkehrsbaulinie`, quelle: '§ 99 PBG; Baulinien im ÖREB-Kataster' }); }
      for (const s of strassen) { const a = s.art === 'strasse' ? recht.unterirdisch?.strasse : recht.unterirdisch?.weg; if (a) { const d = nahe(ring, s); nimm({ rand: d - a.wert, ist: d, soll: a.wert, art: 'mindestens', satz: `${name}: ${de(d, 2)} m ${s.art === 'strasse' ? 'zur Strasse' : 'zum Weg'} ohne Baulinie, verlangt ${de(a.wert, 2)} m`, quelle: a.herkunft.quelle }); } }
      if (recht.unterirdisch?.grenze) for (const s of v.baufeld.grenze.filter(g => g.art === 'nachbar')) { const a = recht.unterirdisch.grenze, d = nahe(ring, s); nimm({ rand: d - a.wert, ist: d, soll: a.wert, art: 'mindestens', satz: `${name}: ${de(d, 2)} m zur Nachbargrenze, verlangt ${de(a.wert, 2)} m`, quelle: a.herkunft.quelle }); }
      const drueben = Math.max(0, ...ring.map(q => (eigene.some(e => drin(e, q)) ? 0 : Math.min(...eigene.map(e => zurLinie(q, [...e, e[0]]))))));
      if (drueben > RECHT_GENAU.abstand) nimm({ rand: -drueben, ist: drueben, soll: 0, art: 'hoechstens', satz: `${name} liegt ${de(drueben, 2)} m auf fremdem Land`, quelle: 'Amtliche Vermessung' });
    }
    if (eng) { const x: NonNullable<typeof eng> = eng; aus.push({ regel: 'Unterirdische Bauten', ist: x.ist, soll: x.soll, einheit: 'm', art: x.art, ok: x.rand >= -RECHT_GENAU.abstand, satz: x.satz, quelle: x.quelle }); }
  }

  // ---- Was vom Grundstück offen bleibt, im Netz von 0.5 m an den gezeichneten Flächen gezählt
  if (recht.freiflaeche || recht.begruenung || recht.spielflaeche) {
    const zu = gebaeude.flatMap(g => g.ringe), g = p.garage, belag = [...(g?.felder ?? []), ...(g?.zufahrt ?? []), ...(g?.rampe.ring ? [g.rampe.ring] : []), ...(p.aussen?.eingaenge ?? []).flatMap(e => e.vorplatz.map(x => x[0]))];
    const wege = (p.aussen?.eingaenge ?? []).flatMap(e => (e.weg ? [{ l: e.weg, b: e.breite / 2 }] : [])), sitze = (p.aussen?.gaerten ?? []).flatMap(x => x.sitzplatz.map(y => y[0])), gaerten = (p.aussen?.gaerten ?? []).flatMap(x => x.garten.map(y => y[0]));
    let alles = 0, unbebaut = 0, offen = 0, gruen = 0, gemeinsam = 0;
    const kasten2 = (r: Punkt[]) => { const xs = r.map(q => q[0]), ys = r.map(q => q[1]); return { r, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }; }, in2 = (l: ReturnType<typeof kasten2>[], q: Punkt) => l.some(k => q[0] >= k.x0 && q[0] <= k.x1 && q[1] >= k.y0 && q[1] <= k.y1 && drin(k.r, q));
    const [Z, B, S, G] = [zu, belag, sitze, gaerten].map(l => l.filter(r => r.length > 2).map(kasten2));
    for (const e of eigene) { const k = kasten2(e); for (let x = k.x0 + NETZ / 2; x < k.x1; x += NETZ) for (let y = k.y0 + NETZ / 2; y < k.y1; y += NETZ) {
      const q: Punkt = [x, y];
      if (!drin(e, q)) continue;
      alles++;
      if (in2(Z, q)) continue;
      unbebaut++;
      if (in2(B, q) || wege.some(w => zurLinie(q, w.l) < w.b)) continue;
      offen++;
      const garten = in2(G, q), sitz = in2(S, q);
      if (!sitz) gruen++;
      if (!garten && !sitz) gemeinsam++;
    } }
    const m2 = NETZ * NETZ, F = Math.min(alles * m2, v.ziffer.flaeche), n = p.wohnungen.length;
    if (recht.freiflaeche) {
      const ist = recht.freiflaeche.name === 'Grünflächenziffer' ? gruen : offen;
      mindestens('Frei- und Grünfläche', (ist * m2 * 100) / F, recht.freiflaeche.wert * 100, '%', `${recht.freiflaeche.name} ${de((ist * m2 * 100) / F)} %, verlangt ${de(recht.freiflaeche.wert * 100)} % (${de(ist * m2)} von ${de(F)} m² ohne Häuser, Wege, Zufahrt und Parkfelder${recht.freiflaeche.name === 'Grünflächenziffer' ? ' und Sitzplätze' : ''})`, recht.freiflaeche.herkunft.quelle, 1);
    }
    if (recht.begruenung) mindestens('Frei- und Grünfläche', (gruen / Math.max(1, unbebaut)) * 100, recht.begruenung.wert * 100, '%', `${de((gruen / Math.max(1, unbebaut)) * 100)} % der nicht überbauten Fläche sind grün, verlangt ${de(recht.begruenung.wert * 100)} %`, recht.begruenung.herkunft.quelle, 1);
    const s = recht.spielflaeche;
    if (s && n >= s.ab) {
      const soll = s.grundflaeche ? s.grundflaeche * F : s.wohnflaeche ? s.wohnflaeche * p.flaechen.HNF : s.zimmer ? s.zimmer * p.wohnungen.reduce((t, w) => t + Math.ceil(w.zimmer - 0.5), 0) : (s.baumasse ?? 0) * v.volumen;
      // Auch die Gärten zählen als Fläche, die da ist: gehören sie einzelnen Wohnungen, reicht die gemeinsame allein vielleicht nicht, und es steht als offen da.
      const da = gemeinsam * m2, ganz = gruen * m2, knapp = da < soll && ganz >= soll;
      mindestens('Spiel- und Erholungsfläche', da, soll, 'm²', `${de(da)} m² gemeinsame Freifläche, verlangt ${de(soll)} m² für ${n} Wohnungen${knapp ? `; mit den Gärten der Wohnungen sind es ${de(ganz)} m²: ein Teil davon muss allen gehören` : ''}`, s.herkunft.quelle, 0.02 * soll, knapp ? { annahme: true } : {});
    }
  }
  return aus;
}
