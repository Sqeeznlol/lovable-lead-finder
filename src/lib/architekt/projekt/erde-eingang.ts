/**
 * Eine Zahl für die Erdarbeit am Hauseingang (Abnahme vom 25. Dezember 2026, Stäfa mit 54 % Hang: in der Ansicht «Aufschüttung 3.44», in
 * der Prüfliste «bis 2.6 m aufgeschüttet»). Der Weg misst nur auf seiner Mitte, die Ansicht an der Fassade daneben, wo das Gelände
 * tiefer liegt. Weg, Befund und Prüfliste nennen seither das grössere der beiden, gelesen aus
 * denselben Ansichten, die gezeichnet werden; dasselbe gilt für die Grube vor der Haustür (Befund «Keller am Hang»).
 */
import { ansichten } from './ansicht';
import { wegText, type Aussenraum } from './aussen';
import { abgrabungAmZugang } from './gelaende-neu';
import type { Gelaende } from './ort';
import type { Haus } from './typen';

export function erdeAmEingang(haeuser: Haus[], aussen: Aussenraum, wand: number, g: Gelaende | null | undefined): void {
  if (!g) return;
  const bilder = new Map<Haus, ReturnType<typeof ansichten>>(), von = (h: Haus) => bilder.get(h) ?? bilder.set(h, ansichten(h, wand, g, haeuser)).get(h)!;
  for (const e of aussen.eingaenge) {
    const h = haeuser.find(x => e.haus === x.name || e.haus.startsWith(`${x.name}, `));
    if (!h || !e.profil) continue;
    const am = von(h).flatMap(a => a.erdarbeit ?? []).filter(q => q.wo === 'am Zugang'), groesst = (art: string) => Math.max(0, ...am.filter(q => q.art === art).map(q => q.mass));
    const vorher = wegText(e);
    e.erdeBild = { ab: Math.max(groesst('Abgrabung'), abgrabungAmZugang(h, g)), auf: groesst('Aufschüttung') };
    const nachher = wegText(e);
    for (const b of aussen.befunde) if ((!b.wo || e.haus === b.wo || e.haus.startsWith(`${b.wo}, `)) && b.ist.includes(vorher)) b.ist = b.ist.replace(vorher, nachher);
  }
}
