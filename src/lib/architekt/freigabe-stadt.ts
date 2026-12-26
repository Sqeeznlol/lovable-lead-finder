/**
 * Freigabe der gezeichneten Häuser in den Quartiererhaltungszonen der Stadt Zürich: Ansichten und Axonometrie stehen erst da, wenn sie mit
 * Grundriss und Schnitten dasselbe Haus zeigen (26. Dezember 2026; sechste Abnahme: 17 von 17 Häusern mit einem Schnitt A–A gegen die Ansicht,
 * und nichts prüfte es).
 *
 * Gemessen wird das Gemalte. Aus dem Grundriss sagt diese Datei mit eigener Projektion, wo jede Öffnung in jeder Ansicht und Axonometrie
 * liegen muss, und fragt dort die oberste Fläche des Bildes; an jeder Fassade, durch die ein Schnitt geht, fragt sie Punkt für Punkt das
 * schwarze Bild des Schnitts und die Ansicht. Den Weg durch das Haus läuft sie in einem eigenen Raster nach. Von den Zeichnern übernimmt sie
 * nur die fertigen Bilder.
 */
import type { Punkt } from './geometrie';
import { dachHoeheAn } from './form-q';
import { STEHHOEHE } from './projekt/dachgeschoss';
import { DACHRAND } from './projekt/hoehe';
import type { Achse } from '@/components/architekt/schnitt-daten';
import { geradeA, schraegblick, zeilenAnsichten, zeilenBild, zeilenSchnittA, zeilenSchnittB, type Bild, type BildArt, type Blick, type SchnittB } from './projekt/zeile-bild';
import { dachfensterRing } from './projekt/zeile-schnitt';
import type { ZeilenProjekt, ZFenster, ZGeschoss } from './projekt/zeile';

export interface StadtFreigabe { frei: boolean; gruende: string[] }
/** Die Zeichnungen, wie die Seite sie malt; ein Schnitt mit seiner Geraden im Achssystem des Hauses. */
export interface StadtBilder { ansichten: { titel: string; blick: Blick; bild: Bild }[]; axo: { titel: string; blick: Blick; bild: Bild }[]; schnitte: { titel: string; q0: Punkt; n: Punkt; s: SchnittB }[]; /** Eine Ansicht genau auf eine Fassade. */ auf: (d: Punkt) => Bild }

export function stadtBilder(p: ZeilenProjekt, achse: Pick<Achse, 'o' | 'u'> | null): StadtBilder {
  const b = zeilenSchnittB(p), gb = { a: b.linie[0], z: b.linie[1] }, lb = Math.hypot(gb.z[0] - gb.a[0], gb.z[1] - gb.a[1]) || 1, nb: Punkt = [(gb.z[0] - gb.a[0]) / lb, (gb.z[1] - gb.a[1]) / lb];
  // Die Linie von B–B beginnt 1.20 m vor dem Haus, bei x = Rahmen + 5 − 1.2.
  const x0 = b.rahmen[0] + 5 - 1.2, merken = new Map<string, Bild>();
  return {
    ansichten: zeilenAnsichten(p).map(a => ({ ...a, bild: zeilenBild(p, a.blick) })),
    axo: (['strasse', 'hof'] as const).map(vom => { const blick = schraegblick(p, vom); return { titel: vom === 'strasse' ? 'Axonometrie von der Strasse' : 'Axonometrie vom Hof', blick, bild: zeilenBild(p, blick) }; }),
    schnitte: [...(achse ? [{ titel: 'Schnitt A–A', ...geradeA(p, achse), s: zeilenSchnittA(p, achse) }] : []), { titel: 'Schnitt B–B', q0: [gb.a[0] - nb[0] * x0, gb.a[1] - nb[1] * x0] as Punkt, n: nb, s: b }],
    auf: d => { const k = d.map(x => x.toFixed(3)).join(), da = merken.get(k); if (da) return da; const neu = zeilenBild(p, { d, hoehe: 0 }); merken.set(k, neu); return neu; },
  };
}

const NAH = 0.06, z2 = (n: number) => n.toFixed(2);
const imRing = (r: Punkt[], x: number, y: number) => { let d = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) d = !d; return d; };
/** Die gemalten Flächen an einer Stelle, die oberste zuerst. */
const gemalt = (b: Bild, [x, y]: Punkt): BildArt[] => { const o: BildArt[] = []; for (let i = b.flaechen.length - 1; i >= 0; i--) { const f = b.flaechen[i]; if (!f.offen && imRing(f.punkte, x, y)) o.push(f.art); } return o; };
/** Eigene Projektion: d ist die Blickrichtung im Grundriss, `hoehe` der Winkel über dem Horizont. */
const lege = (b: Blick) => { const l = Math.hypot(b.d[0], b.d[1]), d: Punkt = [b.d[0] / l, b.d[1] / l], w = (b.hoehe * Math.PI) / 180; return ([u, v]: Punkt, z: number): Punkt => [u * d[1] - v * d[0], -(z * Math.cos(w) + (u * d[0] + v * d[1]) * Math.sin(w))]; };
const mitte = (f: { a: Punkt; b: Punkt }): Punkt => [(f.a[0] + f.b[0]) / 2, (f.a[1] + f.b[1]) / 2];
/** Nach aussen: das Haus liegt links von a nach b. */
const aussen = (f: { a: Punkt; b: Punkt }): Punkt => { const l = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]) || 1; return [(f.b[1] - f.a[1]) / l, -(f.b[0] - f.a[0]) / l]; };
/** Steht auf dem Weg zum Betrachter ein anderer Teil des Hauses davor, auch nur knapp daneben? `steigt`: Meter Höhe je Meter Weg. */
function verdeckt(p: ZeilenProjekt, q: Punkt, z: number, d: Punkt, steigt: number): boolean {
  for (let s = 0.3; s < 40; s += 0.1) for (const quer of [0, -0.2, 0.2]) {
    const e: Punkt = [q[0] - d[0] * s + d[1] * quer, q[1] - d[1] * s - d[0] * quer], h = z + s * steigt;
    if (p.geschosse.some(g => !g.geschoss.unterDach && h > g.geschoss.von - 0.4 && h < g.geschoss.bis + DACHRAND + 0.4 && imRing(g.aussen, e[0], e[1])) || p.dach && h < p.dach.oben + 0.4 && h > p.dach.fuss - 0.4 && imRing(p.dach.umriss, e[0], e[1])) return true;
  }
  return false;
}

/** Alle Widersprüche zwischen Grundriss, Schnitten, Ansichten und Axonometrie eines Hauses. */
export function stadtWidersprueche(p: ZeilenProjekt, b: StadtBilder): string[] {
  const aus = new Map<string, number>(), nein = (s: string) => aus.set(s, (aus.get(s) ?? 0) + 1);
  const offen = p.geschosse.flatMap(g => g.fenster.map(f => ({ f, g }))), wort = (f: ZFenster) => (f.tuer ? 'die Haustür' : f.lukarne ? 'ein Fenster in einer Lukarne' : f.innen ? 'das Glas hinter einem Aussenraum' : f.dach ? 'ein Dachfenster' : 'ein Fenster');

  // ---- Grundriss gegen Ansichten und Axonometrie: an der Mitte jeder Öffnung steht ihr Glas oder Blatt.
  for (const { titel, blick, bild } of [...b.ansichten, ...b.axo]) {
    const P = lege(blick), l = Math.hypot(blick.d[0], blick.d[1]), d: Punkt = [blick.d[0] / l, blick.d[1] / l], steigt = Math.tan((blick.hoehe * Math.PI) / 180), schraeg = blick.hoehe > 0, soll: { q: Punkt; w: ZFenster }[] = [];
    for (const { f, g } of offen) {
      if (f.dach) continue;
      const n = aussen(f), zu = -(n[0] * d[0] + n[1] * d[1]);
      // Fast von der Seite gesehen ist ein Fenster ein Strich: es darf dastehen, gefragt wird es nicht.
      if (zu <= 0) continue;
      if (zu < 0.2) { soll.push({ q: P(mitte(f), (f.z0 + f.z1) / 2), w: f }); continue; }
      // Hinter einem Aussenraum liegt das Glas zurück: gefragt wird es in der geraden Ansicht, in der Schräge verdeckt es seine Brüstung.
      const nische = f.innen ? g.nischen?.find(x => Math.hypot(mitte(x)[0] - n[0] * x.tief - mitte(f)[0], mitte(x)[1] - n[1] * x.tief - mitte(f)[1]) < 0.3) : undefined;
      if (f.innen && (schraeg || zu < 0.95)) { soll.push({ q: P(mitte(f), (f.z0 + f.z1) / 2), w: f }); continue; }
      // Beim Einschnitt über der Brüstung, sonst in der Mitte.
      const z = nische?.art === 'einschnitt' ? Math.max(f.z0, g.geschoss.von + 1) + 0.15 : (f.z0 + f.z1) / 2, M = mitte(f), q: Punkt = [M[0] + (f.b[0] - f.a[0]) * 0.07, M[1] + (f.b[1] - f.a[1]) * 0.07];
      soll.push({ q: P(M, (f.z0 + f.z1) / 2), w: f });
      if (verdeckt(p, [M[0] + n[0] * (nische ? nische.tief : 0), M[1] + n[1] * (nische ? nische.tief : 0)], z, d, steigt)) continue;
      const ist = gemalt(bild, P(q, z))[0];
      // Ein Balkon darf in der Schräge davor liegen.
      if (schraeg && (ist === 'balkon' || ist === 'terrasse')) continue;
      if (ist !== (f.tuer ? 'tuer' : 'fenster')) nein(`${titel}: ${wort(f)} aus dem Grundriss (${g.kurz}) fehlt`);
    }
    // Und umgekehrt: kein gemaltes Fenster ohne Öffnung im Grundriss.
    if (!schraeg) for (const f of bild.flaechen) if (f.art === 'fenster' || f.art === 'tuer') {
      const xs = f.punkte.map(q => q[0]), m = (Math.min(...xs) + Math.max(...xs)) / 2, y = f.punkte.map(q => q[1]).reduce((s, q) => s + q, 0) / f.punkte.length;
      if (!soll.some(s => Math.abs(s.q[0] - m) < 0.1 && (s.w.innen || Math.abs(s.q[1] - y) < 0.1) || s.w.innen && Math.abs(s.q[0] - m) < 1.2 && Math.abs(s.q[1] - y) < 0.3)) nein(`${titel}: ein Fenster, das der Grundriss nicht hat`);
    }
    for (const g of p.geschosse) for (const x of g.nischen ?? []) {
      const n = aussen(x), M = mitte(x), z = x.art === 'loggia' ? g.geschoss.von + 1.6 : g.geschoss.von + 1.3;
      if (-(n[0] * d[0] + n[1] * d[1]) < 0.95 || schraeg || verdeckt(p, M, z, d, 0)) continue;
      if (!gemalt(bild, P(M, z)).includes('loggia')) nein(`${titel}: ${x.art === 'loggia' ? 'eine Loggia' : 'ein Dacheinschnitt'} aus dem Grundriss (${g.kurz}) fehlt`);
    }
    for (const g of p.geschosse) for (const x of g.balkone) {
      const [q0, q1, , q3] = x.umriss, M = mitte({ a: q0, b: q3 }), n: Punkt = [q1[0] - q0[0], q1[1] - q0[1]], t = Math.hypot(n[0], n[1]) || 1;
      if (-(n[0] * d[0] + n[1] * d[1]) / t < 0.3 || verdeckt(p, [M[0] + n[0], M[1] + n[1]], g.geschoss.von, d, steigt)) continue;
      if (gemalt(bild, P([M[0] + n[0], M[1] + n[1]], g.geschoss.von - 0.1))[0] !== 'balkon') nein(`${titel}: ein Balkon aus dem Grundriss (${g.kurz}) fehlt`);
    }
  }

  // ---- Schnitte gegen Ansichten: an jeder Fassade, die eine Linie quert, Punkt für Punkt.
  for (const { titel, q0, n, s } of b.schnitte) {
    const quer: Punkt = [-n[1], n[0]], S = (q: Punkt) => (q[0] - q0[0]) * quer[0] + (q[1] - q0[1]) * quer[1], T = (q: Punkt) => (q[0] - q0[0]) * n[0] + (q[1] - q0[1]) * n[1];
    const schwarz = [...s.offen.schwarz, ...s.offen.schraeg, ...s.offen.dach], linieBei = (l: [Punkt, Punkt][], x: number, z: number) => l.some(([a, e]) => Math.abs(a[0] - e[0]) < 0.01 && Math.abs(a[0] - x) < 0.32 && -z <= Math.max(a[1], e[1]) && -z >= Math.min(a[1], e[1]));
    for (const g of p.geschosse) {
      if (g.geschoss.unterDach) continue;
      g.aussen.forEach((a, i) => {
        const e = g.aussen[(i + 1) % g.aussen.length], sa = S(a), se = S(e);
        if ((sa <= 0) === (se <= 0)) return;
        const t = sa / (sa - se), F: Punkt = [a[0] + (e[0] - a[0]) * t, a[1] + (e[1] - a[1]) * t], N = aussen({ a, b: e }), rein = N[0] * n[0] + N[1] * n[1] < 0 ? 1 : -1, schief = Math.abs(N[0] * n[0] + N[1] * n[1]), x = T(F);
        if (schief < 0.7) return;
        const d: Punkt = [-N[0], -N[1]], bild = b.auf(d), P = lege({ d, hoehe: 0 });
        if (verdeckt(p, F, (g.geschoss.von + g.geschoss.bis) / 2, d, 0)) return;
        // Gefragt 0.20 m hinter der Fassade, in der Mitte der Wand; die Ansicht an der Stelle, an der die Linie dort liegt.
        const innen: Punkt = [F[0] + n[0] * rein * 0.2, F[1] + n[1] * rein * 0.2];
        const ansicht = (z: number, dx = 0) => { const [px, py] = P(innen, z), alle = gemalt(bild, [px + dx, py]); return alle.includes('loggia') ? 'offen' : alle[0] === 'fenster' ? 'Glas' : alle[0] === 'tuer' ? 'Tür' : 'Wand'; };
        for (let z = g.geschoss.von + 0.12; z < g.geschoss.bis - 0.36; z += 0.1) {
          const soll = ansicht(z);
          if ([ansicht(z - NAH), ansicht(z + NAH), ansicht(z, 0.1), ansicht(z, -0.1)].some(q => q !== soll)) continue;
          const xi = x + rein * 0.2, voll = schwarz.some(r => imRing(r, xi + 0.003, -z + 0.003));
          const ist = voll ? 'Wand' : linieBei(s.offen.glas, xi, z) ? 'Glas' : soll === 'Tür' && linieBei(s.offen.fein, xi, z) ? 'Tür' : 'offen';
          if (ist !== soll) nein(`${titel}: an der Fassade im ${g.kurz} ${ist === 'offen' ? 'eine Öffnung' : ist}, in der Ansicht ${soll === 'offen' ? 'eine Loggia' : soll}`);
        }
      });
    }
    // Innentüren: wo die Linie durch eine geht, ist die Wand bis 2.00 m offen.
    for (const g of p.geschosse) for (const t of g.tueren) {
      const sa = S(t.a), sb = S(t.b), f = sa / (sa - sb), l = Math.hypot(t.b[0] - t.a[0], t.b[1] - t.a[1]);
      if ((sa <= 0) === (sb <= 0) || Math.min(f, 1 - f) * l < 0.1) continue;
      const x = T(t.a) + (T(t.b) - T(t.a)) * f, z = g.geschoss.von + 1.1;
      if (schwarz.some(r => imRing(r, x + 0.003, -z))) nein(`${titel}: eine Tür im ${g.kurz} ist zugemauert`); else if (!(p.dach && g.geschoss.unterDach) && !schwarz.some(r => imRing(r, x + 0.003, -(g.geschoss.von + STEHHOEHE + 0.15)))) nein(`${titel}: über einer Tür im ${g.kurz} fehlt der Sturz`);
    }
    // Dach: geschlossen über jedem Raum unter der Schräge, ausser wo ein Fenster, eine Lukarne oder ein Einschnitt liegt.
    const d = p.dach;
    if (d) {
      const xs = d.umriss.map((a, i) => { const e = d.umriss[(i + 1) % d.umriss.length], sa = S(a), se = S(e); return (sa <= 0) === (se <= 0) ? null : T(a) + ((T(e) - T(a)) * sa) / (sa - se); }).filter((x): x is number => x != null).sort((x, y) => x - y);
      for (let i = 0; i + 1 < xs.length; i += 2) for (let x = xs[i] + 0.5; x < xs[i + 1] - 0.5; x += 0.25) {
        if (s.offen.oeffnungen.some(o => (o.art === 'dachfenster' || o.art === 'einschnitt') && x > o.x0 - 0.05 && x < o.x1 + 0.05)) continue;
        // Von oben nach unten: das Erste ist Dach, und zwar nicht über dem First.
        let z = d.oben + 0.4; while (z > d.fuss - 0.2 && !schwarz.some(r => imRing(r, x + 0.003, -z))) z -= 0.05;
        if (z < d.fuss) nein(`${titel}: das Dach ist offen`); else if (z > d.oben + 0.06) nein(`${titel}: das Dach steht über dem First`);
      }
    }
  }

  // ---- Dachflächenfenster liegen im Dach, nicht darunter oder daneben (Q06, Q20: Glas über dem First).
  if (p.dach) for (const { f, g } of offen) if (f.dach) {
    const r = dachfensterRing(p.dach, f), c: Punkt = [r.reduce((s, q) => s + q[0], 0) / 4, r.reduce((s, q) => s + q[1], 0) / 4];
    if (Math.abs(dachHoeheAn(p.dach, c) - (f.z0 + f.z1) / 2) > 0.3) nein(`Dachfenster (${g.kurz}): liegt neben der Dachfläche`);
  }

  // ---- First und Dachrand: die oberste Kote steht am höchsten gemalten Punkt, und der ist in jeder Ansicht derselbe.
  const oben = p.dach ? p.dach.oben : Math.max(...p.geschosse.map(g => g.geschoss.bis)) + DACHRAND, HAUS: BildArt[] = ['wand', 'brandmauer', 'giebel', 'dach', 'dachrand', 'gesims', 'dachwand', 'erdgeschoss'];
  for (const a of b.ansichten) { const h = Math.max(...a.bild.flaechen.filter(f => HAUS.includes(f.art)).flatMap(f => f.punkte.map(q => -q[1]))); if (Math.abs(h - oben) > NAH) nein(`${a.titel}: das Haus endet auf ${z2(h)}, gerechnet ist ${z2(oben)}`); }
  for (const { titel, s } of b.schnitte) {
    const top = Math.max(...[...(s.offen.dach.length ? s.offen.dach : s.offen.schwarz)].flat().map(q => -q[1])), kote = Math.max(...s.koten.map(k => k.z));
    if (p.dach ? top > oben + NAH : Math.abs(top - oben) > NAH) nein(`${titel}: ${p.dach ? 'First' : 'Dachrand'} auf ${z2(top)}, in den Ansichten auf ${z2(oben)}`);
    if (Math.abs(kote - Math.max(...(s.dach ?? s.offen.schwarz.flat()).map(q => -q[1]))) > NAH) nein(`${titel}: die oberste Kote ${z2(kote)} steht nicht am gezeichneten Rand`);
    for (const g of p.geschosse) if (!g.geschoss.unterDach && !s.koten.some(k => Math.abs(k.z - g.geschoss.von) < 0.005)) nein(`${titel}: die Kote des Bodens im ${g.kurz} fehlt`);
  }

  // ---- Erreichbarkeit: vom Treppenhaus durch die gezeichneten Türen in jeden Raum.
  for (const g of p.geschosse) for (const r of unerreicht(p, g)) nein(`Grundriss ${g.kurz}: ${r} ist nicht erreichbar`);
  for (const x of p.befunde) if (x.hart && !x.ok) nein(`${x.regel}: ${x.ist}`);
  return [...aus.keys()];
}

/** Räume, in die man in einem Raster von 5 cm mit 0.65 m Breite nicht kommt: durch gezeichnete Türen, von Haustür, Treppenhaus oder Wohnungstreppe her. */
export function unerreicht(p: Pick<ZeilenProjekt, 'geschosse'>, g: ZGeschoss): string[] {
  const D = 0.05, us = g.aussen.map(q => q[0]), vs = g.aussen.map(q => q[1]), u0 = Math.min(...us), v0 = Math.min(...vs), B = Math.ceil((Math.max(...us) - u0) / D) + 1, H = Math.ceil((Math.max(...vs) - v0) / D) + 1;
  const raeume = g.raeume.filter(r => !['lift', 'schacht', 'hohl', 'entree'].includes(r.art)), tueren = g.tueren.map(t => { const l = Math.hypot(t.b[0] - t.a[0], t.b[1] - t.a[1]) || 1, n: Punkt = [(-(t.b[1] - t.a[1]) / l) * (t.wand / 2 + 0.06), ((t.b[0] - t.a[0]) / l) * (t.wand / 2 + 0.06)]; return [[t.a[0] - n[0], t.a[1] - n[1]], [t.b[0] - n[0], t.b[1] - n[1]], [t.b[0] + n[0], t.b[1] + n[1]], [t.a[0] + n[0], t.a[1] + n[1]]] as Punkt[]; });
  const frei = new Uint8Array(B * H), fuelle = (r: Punkt[]) => { const a = Math.max(0, Math.floor((Math.min(...r.map(q => q[0])) - u0) / D)), b = Math.min(B - 1, Math.ceil((Math.max(...r.map(q => q[0])) - u0) / D)), c = Math.max(0, Math.floor((Math.min(...r.map(q => q[1])) - v0) / D)), d = Math.min(H - 1, Math.ceil((Math.max(...r.map(q => q[1])) - v0) / D)); for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) if (imRing(r, u0 + (i + 0.5) * D, v0 + (j + 0.5) * D)) frei[j * B + i] = 1; };
  for (const r of raeume) fuelle(r.umriss);
  for (const t of tueren) fuelle(t);
  // Ein Mensch: ein Kreis von 0.65 m, abgetastet an sechzehn Stellen (Türen 0.80 m und mehr).
  const steht = new Uint8Array(B * H), kreis = Array.from({ length: 16 }, (_, i) => [Math.round(6 * Math.cos((i * Math.PI) / 8)), Math.round(6 * Math.sin((i * Math.PI) / 8))]);
  for (let i = 6; i < B - 6; i++) for (let j = 6; j < H - 6; j++) if (frei[j * B + i] && kreis.every(([a, b]) => frei[(j + b) * B + i + a])) steht[j * B + i] = 1;
  const da = new Uint8Array(B * H), weiter: number[] = [], start = raeume.filter(r => (g.galerie ? r.art === 'treppe' : r.art === 'treppenhaus' || r.art === 'zugang'));
  const zellen = (r: Punkt[]) => { const o: number[] = []; for (let i = 0; i < B; i++) for (let j = 0; j < H; j++) if (steht[j * B + i] && imRing(r, u0 + (i + 0.5) * D, v0 + (j + 0.5) * D)) o.push(j * B + i); return o; };
  for (const r of start) for (const z of zellen(r.umriss)) if (!da[z]) { da[z] = 1; weiter.push(z); }
  // Eine Wohnungstreppe trägt man nicht als Fläche: neben ihr steht man im Raum, in dem sie liegt.
  while (weiter.length) { const z = weiter.pop()!; for (const q of [z - 1, z + 1, z - B, z + B]) if (steht[q] && !da[q]) { da[q] = 1; weiter.push(q); } }
  return raeume.filter(r => r.art !== 'treppe' && !(g.galerie && r.name === 'Estrich')).filter(r => { const z = zellen(r.umriss); return !z.some(q => da[q]); }).map(r => r.name);
}

/** Die Freigabe eines Hauses; `achse`: die Linie A–A, wie sie der Lageplan zeigt. */
export function stadtFreigabe(p: ZeilenProjekt, achse: Pick<Achse, 'o' | 'u'> | null): StadtFreigabe {
  try { const g = stadtWidersprueche(p, stadtBilder(p, achse)); return { frei: !g.length, gruende: g }; }
  catch (x) { return { frei: false, gruende: [`Die Prüfung liess sich nicht rechnen: ${x instanceof Error ? x.message : String(x)}`] }; }
}
