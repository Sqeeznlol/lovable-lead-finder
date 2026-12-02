/**
 * Welche Ausschreibung zu einem Projekt aus dem Gebäuderegister gehört
 * (2. Dezember, Julian zur Parzelle 6425 in Kloten: «da muss auch der Link
 * sein direkt in das Bauamt mit der Ausschreibung»).
 *
 * Bisher zählte nur ein Gesuch, das an der Parzelle selbst hängt. An der
 * Dietlikerstrasse 51 hing keines: die Ausschreibung vom 25. Juli 2025
 * («Abbruch 2 MFH / Neubau 2 MFH mit gemeinsamer Tiefgarage,
 * Dietlikerstrasse 49/51 und 53/55») nennt die Parzellen 1943, 1944, 2032
 * und 2033, die es seit der Mutation nicht mehr gibt, und der Lader
 * verortete sie an der ersten Hausnummer, also auf der Nachbarparzelle.
 * Darum zählt jetzt auch ein Gesuch, das in derselben Strasse eine
 * Hausnummer des Projekts nennt.
 *
 * Zur Laufzeit ohne «@/»-Pfade (der Typ unten fällt beim Übersetzen weg):
 * tools/baugesuche_laden.ts lädt diese Datei auf dem Runner.
 */
import type { Gesuch } from '@/lib/baugesuch-belege';

const norm = (s: string) => s.toLowerCase().replace(/str\.(?=\s|$)/g, 'strasse').replace(/\s+/g, ' ').trim();

/** «Dietlikerstrasse 49/51 und 53/55» -> Strasse und alle Hausnummern, die genannt sind. */
export function strasseUndNummern(adresse: string | null | undefined): { strasse: string; nummern: string[] } | null {
  // Abgeschnitten wird nur, was keine Hausnummer mehr ist («, 8302 Kloten», «, Kreuzstrasse 4a»): «6, 8» ist
  // eine Liste (im offenen Datensatz des Kantons 407 Gesuche, etwa «Kaiserstuhlstrasse 6, 8» in Oberglatt).
  const t = (adresse ?? '').replace(/,\s*(?=\d{4}\s+\p{L}{2}|[^\d\s]).*$/u, '').trim();
  const m = /^(\D+?)\s+(\d.*)$/.exec(t);
  if (!m) return null;
  const nummern: string[] = [];
  // «Zürichstrasse 63/65 und Betpurstrasse 2/4»: mit dem nächsten Wort beginnt eine andere Strasse oder eine
  // Bemerkung; was danach steht, sind nicht mehr Nummern dieser Strasse. Zwischen den Nummern einer Strasse
  // stehen in den Zürcher Ausschreibungen nur «und», «bis», «sowie» und «Nr.». Ohne Rückwärtsblick, damit auch
  // ein älteres Safari den Ausdruck liest.
  // «Im Wiesental 9 und Im Wiesental 11»: die wiederholte eigene Strasse ist keine fremde (nur als ganzes Wort).
  const zahlen = ` ${norm(m[2])} `.split(` ${norm(m[1])} `).join(' ');
  const fremd = /[^a-zà-ÿ\d](?!(?:und|bis|sowie|nr)(?![a-zà-ÿ]))[a-zà-ÿ]{2,}/i.exec(zahlen);
  const eigene = fremd ? zahlen.slice(0, fremd.index) : zahlen;
  // «57 - 73» und «57–73» sind ein Bereich. Gerade und ungerade Nummern liegen sich gegenüber: sind beide Enden
  // gerade oder beide ungerade, zählt nur diese Strassenseite (Hausen am Albis, «Jakob-Zürrer-Strasse 1-29
  // (ungerade Nummern)»: gegenüber stehen andere Projekte im Register). Sonst jede Nummer.
  const rest = eigene.replace(/(\d+)\s*[-–]\s*(\d+)/g, (_x, a: string, b: string) => {
    const von = Number(a), bis = Number(b);
    if (bis > von && bis - von <= 60) for (let i = von; i <= bis; i += (bis - von) % 2 === 0 ? 2 : 1) nummern.push(String(i));
    else nummern.push(a, b);
    return ' ';
  });
  let letzte = '';
  for (const teil of rest.toLowerCase().split(/[\s/,;+&]+|\bund\b/).filter(Boolean)) {
    const n = /^(\d+)([a-z]?)$/.exec(teil);
    if (n) { nummern.push(teil); letzte = n[1]; }
    // «16a/b»: der einzelne Buchstabe gehört zur Nummer davor.
    else if (/^[a-z]$/.test(teil) && letzte) nummern.push(`${letzte}${teil}`);
  }
  return nummern.length ? { strasse: norm(m[1]), nummern: [...new Set(nummern)] } : null;
}

/** Ob das Gesuch in derselben Strasse eine der Hausnummern nennt («51» trifft auch «51a»). */
export function nenntAdresse(g: Pick<Gesuch, 'adresse'>, adressen: (string | null | undefined)[]): boolean {
  const gesuch = strasseUndNummern(g.adresse);
  if (!gesuch) return false;
  const zahl = (n: string) => n.replace(/[a-z]$/, '');
  return adressen.some(a => {
    const p = strasseUndNummern(a);
    return !!p && p.strasse === gesuch.strasse && p.nummern.some(n => gesuch.nummern.some(x => zahl(x) === zahl(n)));
  });
}

/**
 * Das Gesuch zum Projekt: zuerst eines an der Parzelle selbst, sonst eines,
 * das eine Adresse des Projekts nennt; je das jüngste. Null: keines bekannt.
 */
export function gesuchZumProjekt(gesuche: Gesuch[], o: { parzelleId: string | null; egrid: string | null; adressen: (string | null | undefined)[] }): Gesuch | null {
  const neu = [...gesuche].sort((a, b) => b.publiziert_am.localeCompare(a.publiziert_am));
  return neu.find(g => (!!o.parzelleId && g.parzelle_id === o.parzelleId) || (!!o.egrid && g.egrid === o.egrid))
    ?? neu.find(g => nenntAdresse(g, o.adressen)) ?? null;
}

/** Die Strassen eines Projekts, für die Suche nach seiner Ausschreibung: höchstens zwei, nur mit Hausnummer. */
export function strassenVon(adressen: (string | null | undefined)[]): string[] {
  const s = adressen.map(a => (a ?? '').split(',')[0].trim()).map(a => /^(\D+?)\s+\d/.exec(a)?.[1].trim()).filter((x): x is string => !!x && x.length >= 3);
  return [...new Set(s)].slice(0, 2);
}
