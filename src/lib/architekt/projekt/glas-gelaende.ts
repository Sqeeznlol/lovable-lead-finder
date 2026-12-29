/**
 * Was vor einer Loggia, einer Tür und raumhohem Glas als Gelände liegt (Abnahme 25. Dezember: Erde bis 1.06 m über dem Boden
 * einer Loggia, das Glas im Schnitt B–B hinter Erdreich, der Befund daneben «eingehalten»). Entschieden wird es einmal, beim
 * Planen der Wohnung, am neuen Gelände: am Haus abgegraben, soweit das zulässig ist (gelaende-neu.ts, `grubeAmHaus`).
 *
 *   Loggia, Tür      das Gelände liegt höchstens `SCHWELLE` über dem Boden; sonst sucht der Aussenraum eine andere Stelle
 *                    (aussenplatz.ts, `loggiaSchneiden`).
 *   übriges Glas     liegt das Gelände über dem Boden, beginnt das Fenster 0.15 m darüber, mit Brüstung. Die Höhe steht in seiner
 *                    Fläche (`flaeche` ÷ Breite, Sturz 0.50 m unter der Decke): Ansicht, Schnitt, Axonometrie und 3D-Modell
 *                    lesen sie dort. Bleiben keine 0.60 m, gibt es an dieser Wand kein Fenster.
 *
 * `glasBefund` misst nach dem Gestalten an jedem Haus nach.
 */
import { gelaendeAmHaus, type Ort } from './ort';
import type { Befund, Haus, Raum, Seite } from './typen';
import type { PlatzOrt } from './aussenplatz';

export const SCHWELLE = 0.15;
const UEBER = 0.15, STURZ = 0.5, HOEHE_MIN = 0.6, EBEN = 0.02;

/** Ein Punkt der Fassade `s` im Achssystem des Hauses, `m` Meter entlang (x an den Längs-, y an den Stirnseiten). */
const amRand = (s: Seite, m: number, L: number, T: number): [number, number] => (s === 'vorn' ? [m, T] : s === 'hinten' ? [m, 0] : s === 'ende' ? [L, m] : [0, m]);

/** Das höchste neue Gelände an der Fassade `s` von a bis b, Meter über dem Boden des Geschosses. */
export function gelaendeVor(o: Pick<PlatzOrt, 'L' | 'T' | 'netz' | 'gelaende'>, s: Seite, a: number, b: number): number {
  const n = Math.max(1, Math.ceil(Math.abs(b - a) / 0.25));
  return Math.max(...Array.from({ length: n + 1 }, (_, i) => o.gelaende(o.netz(amRand(s, a + ((b - a) * i) / n, o.L, o.T)))));
}
/** Ob vor diesem Stück Fassade eine Loggia oder Tür aufgehen kann. */
export const offenVor = (o: Pick<PlatzOrt, 'L' | 'T' | 'netz' | 'gelaende'>, s: Seite, a: number, b: number) => gelaendeVor(o, s, a, b) <= SCHWELLE + 1e-6;
/** Ob eine Fassade ganz im Hang steckt. */
export const ganzImErdreich = (o: Pick<PlatzOrt, 'L' | 'T' | 'netz' | 'gelaende'>, s: Seite) => {
  const l = s === 'vorn' || s === 'hinten' ? o.L : o.T, n = Math.ceil(l);
  return Array.from({ length: n + 1 }, (_, i) => (l * i) / n).every(m => !offenVor(o, s, m, m));
};
const spanne = (a: [number, number], b: [number, number], s: Seite): [number, number] => { const i = s === 'vorn' || s === 'hinten' ? 0 : 1; return [Math.min(a[i], b[i]), Math.max(a[i], b[i])]; };

/** Jede offene Seite der Loggien liegt frei. */
export const loggienFrei = (raeume: Raum[], o: Pick<PlatzOrt, 'L' | 'T' | 'netz' | 'gelaende'>) =>
  raeume.filter(r => r.art === 'loggia').every(r => (r.offen ?? []).every(s => { const t = r.teile[0], l = s === 'vorn' || s === 'hinten'; return offenVor(o, s, l ? t.x0 : t.y0, l ? t.x1 : t.y1); }));

/** Hebt die Fenster eines Raums über das Gelände; `hoehe`: Geschosshöhe. */
export function bruestungAmHang(r: Raum, o: Pick<PlatzOrt, 'L' | 'T' | 'netz' | 'gelaende'>, hoehe: number): void {
  let weg = false;
  r.fenster = r.fenster.filter(f => {
    if (f.seite === 'loggia' || f.dach) return true;
    const b = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]), oben = hoehe - STURZ, unten = Math.max(0, oben - f.flaeche / Math.max(0.01, b));
    const z = gelaendeVor(o, f.seite, ...spanne(f.a, f.b, f.seite));
    if (z <= EBEN || unten >= z + UEBER - 1e-9) return true;
    if (oben - (z + UEBER) < HOEHE_MIN - 1e-9) { weg = true; return false; }
    f.flaeche = b * (oben - (z + UEBER));
    return true;
  });
  if (weg) r.fassaden = r.fassaden.filter(s => r.fenster.some(f => f.seite === s));
}

/** Nachgemessen am fertigen Gelände (Wege, Zugänge und Auffüllungen eingerechnet): jede Loggia, jede Tür und jedes Fenster eines Hauses. */
export function glasUnterErde(h: Haus, netz: (p: [number, number]) => [number, number], gel: Ort['gelaende'] | undefined): { wo: string; um: number }[] {
  if (!gel) return [];
  const z = gelaendeAmHaus(h.koerper, gel), eg = h.grundrisse.find(g => g.geschoss.name === 'Erdgeschoss')?.geschoss.von ?? 0;
  // Auch das Attika: am Steilhang reicht das Gelände an der Fassade darunter bis vor sein Glas (54 %, 25. Dezember 2026).
  return h.grundrisse.filter(g => !g.dachraum).flatMap(g => {
    const o = { L: h.koerper.laenge, T: h.koerper.tiefe, netz, gelaende: (p: [number, number]) => z(p) + eg - g.geschoss.von }, hoehe = g.geschoss.bis - g.geschoss.von;
    // Auch die Räume des Hauses (Reduit im Hanggeschoss): die Freigabe sperrte dort ein Fenster 1.96 m unter dem Boden, der Befund daneben hiess «frei».
    return [...g.wohnungen, ...((g.frei ?? []).length ? [{ nr: h.name, raeume: g.frei }] : [])].flatMap(w => w.raeume.flatMap(r => [
      ...(r.art === 'loggia' ? (r.offen ?? []).map(s => { const t = r.teile[0], l = s === 'vorn' || s === 'hinten'; return { wo: `${w.nr} ${r.name}`, um: gelaendeVor(o, s, l ? t.x0 : t.y0, l ? t.x1 : t.y1) }; }) : []),
      ...r.fenster.filter(f => f.seite !== 'loggia').map(f => {
        const b = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]), unten = f.tuer ? 0 : Math.max(0, hoehe - STURZ - f.flaeche / Math.max(0.01, b));
        return { wo: `${w.nr} ${r.name}`, um: gelaendeVor(o, f.seite as Seite, ...spanne(f.a, f.b, f.seite as Seite)) - unten };
      }),
    ]));
  }).filter(q => q.um > SCHWELLE + 0.005).sort((a, b) => b.um - a.um);
}

export function glasBefund(haeuser: Haus[], netzVon: (h: Haus) => (p: [number, number]) => [number, number], gel: Ort['gelaende'] | undefined): Befund[] {
  if (!gel) return [];
  const zu = haeuser.flatMap(h => glasUnterErde(h, netzVon(h), gel));
  return [{ regel: 'Loggien und Fenster über dem Erdreich', hart: true, ok: !zu.length,
    ist: zu.length ? `${zu.length === 1 ? 'eine Öffnung' : `${zu.length} Öffnungen`} im Erdreich, am meisten ${zu[0].wo}: ${zu[0].um.toFixed(2)} m` : 'vor jeder Loggia, jeder Tür und jedem Fenster frei',
    soll: 'neues Gelände höchstens 0.15 m über der Schwelle, sonst abgraben, verlegen oder Brüstung', quelle: { art: 'Annahme', text: 'Annahme der Studie; Gelände swissALTI3D mit der gezeichneten Abgrabung' } }];
}
