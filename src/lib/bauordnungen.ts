/**
 * Wie weit die Bauordnungen im Kanton Zürich eingelesen sind (19. Dezember 2026, Julian: «beginne mit Zürich für
 * den Architekt»). Drei Stufen je Gemeinde:
 *
 *   gegengeprueft  die Bauordnung ist Angabe für Angabe von zwei Lesern gefunden: Ziffern, Höhen und Abstände
 *                  kommen aus dem Erlass.
 *   zonenplan      nicht eingelesen; Ziffer, Geschosse und Höhen nennt der Zonenplan des Kantons (amtlich), die
 *                  Abstände sind die vorsichtige Annahme von 3.5 m (§ 270 PBG), und die Studie sagt es.
 *   nichts         auch der Zonenplan nennt weder Ziffer noch Geschosse: die Studie rechnet nicht.
 *
 * Eine Bauordnung, die nur einen Teil der Zonen abdeckt (Stadt Zürich: Wohn- und Quartiererhaltungszonen), zählt nur für
 * diese Zonen als gegengeprüft.
 */
import { BAUORDNUNGEN, type Bauordnung } from '@/lib/bauordnungen-daten';

export type Abdeckung = 'gegengeprueft' | 'eingelesen' | 'zonenplan' | 'nichts';

export function bauordnungNachBfs(bfs: number | null | undefined): Bauordnung | null {
  return BAUORDNUNGEN.find((o) => o.bfs === bfs) ?? null;
}

/** Was der Zonenplan des Kantons für eine Zone nennt (Felder der Ebene ogd-0156, wie sie heissen). */
export interface ZonenplanFelder {
  ausnuetzungsziffer_max?: number | null; baumassenziffer_max?: number | null;
  vollgeschosse_max?: number | null; gebaeudehoehe_max?: number | null; fassadenhoehe?: number | null; gesamthoehe?: number | null;
}

const zahl = (x: number | null | undefined) => x != null && Number.isFinite(x) && x > 0;

/** Ob der Zonenplan genug nennt, um ohne Bauordnung zu rechnen: eine Ziffer und Geschosse oder eine Höhe. */
export function zonenplanReicht(f: ZonenplanFelder): boolean {
  const ziffer = zahl(f.ausnuetzungsziffer_max) || zahl(f.baumassenziffer_max);
  const huelle = zahl(f.vollgeschosse_max) || zahl(f.gebaeudehoehe_max) || zahl(f.fassadenhoehe) || zahl(f.gesamthoehe);
  return ziffer && huelle;
}

/** Stand für eine Zone einer Gemeinde. */
export function abdeckung(bfs: number | null | undefined, zone: string | null | undefined, f: ZonenplanFelder = {}): Abdeckung {
  const o = bauordnungNachBfs(bfs);
  const k = (zone ?? '').trim();
  if (o) {
    const gilt = o.teil ? o.teil.zonenPraefix.some((p) => k.startsWith(p)) || k in o.zonen : k in o.zonen;
    if (gilt) return o.status.stufe === 'gegengeprueft' ? 'gegengeprueft' : o.status.stufe === 'eingelesen' ? 'eingelesen' : (zonenplanReicht(f) ? 'zonenplan' : 'nichts');
  }
  return zonenplanReicht(f) ? 'zonenplan' : 'nichts';
}

/** Stand je Gemeinde, für die Übersicht: die Stufe der Datei und wofür sie gilt; ohne Datei «nicht eingelesen». */
export function gemeindeStatus(bfs: number): { stufe: Bauordnung['status']['stufe'] | 'nicht eingelesen'; angaben: number; geltung: string | null; pbg: 'alt' | 'neu' | null } {
  const o = bauordnungNachBfs(bfs);
  if (!o) return { stufe: 'nicht eingelesen', angaben: 0, geltung: null, pbg: null };
  return { stufe: o.status.stufe, angaben: o.status.angaben, geltung: o.status.geltung, pbg: o.pbgFassung };
}

/**
 * Die Zahl für das Cockpit: wie viele Parzellen eine gegengeprüfte Ordnung haben. Gezählt wird aus einer Liste
 * (BFS, Hauptzone), wie sie der Ablauf «Zählen» liefert; die Seite zählt keine grosse Tabelle selbst.
 */
export function parzellenMitOrdnung(parzellen: Iterable<{ bfs: number | null; zone: string | null; anzahl?: number; felder?: ZonenplanFelder }>): { mit: number; zonenplan: number; gesamt: number } {
  let mit = 0, zp = 0, gesamt = 0;
  for (const p of parzellen) {
    const n = p.anzahl ?? 1;
    gesamt += n;
    const a = abdeckung(p.bfs, p.zone, p.felder);
    if (a === 'gegengeprueft') mit += n;
    else if (a === 'zonenplan') zp += n;
  }
  return { mit, zonenplan: zp, gesamt };
}
