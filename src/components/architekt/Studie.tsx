import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ChevronDown, ExternalLink, FileText, Loader2 } from 'lucide-react';
import { Abschnitt, KNOPF, Leer, Reiter, Seite } from '@/components/rahmen';
import { Lageplan } from '@/components/architekt/Lageplan';
import { Schnitt } from '@/components/architekt/Schnitt';
import { achseDurch, aufAchse, grundstueckAufAchse } from '@/components/architekt/schnitt-daten';
import { VOLUMEN_ANNAHMEN } from '@/lib/architekt/volumen';
import { studieRechnen } from '@/components/architekt/rechnen';
import { useUrlWert } from '@/hooks/use-url-wert';
import { seiten } from '@/lib/architekt/baufeld';
import { HINWEIS, gezeichneteHnf, hauptvariante, hnfFuerSeite, type Volumenstudie } from '@/lib/architekt/studie';
import { bewertungsBefund } from '@/lib/architekt/bewertung';
import type { ProjektErgebnis } from '@/lib/architekt/projekt';
import type { SzenarienErgebnis } from '@/lib/architekt/projekt/szenarien';
import { Varianten } from '@/components/architekt/Varianten';
import { Pruefliste } from '@/components/architekt/Pruefliste';
import { pruefliste } from '@/lib/architekt/pruefliste';
import { kernzoneLesen, kernzoneWarnung, neubauGesperrt, schutzOffen, zweiWege } from '@/lib/architekt/schutz';
import { KernzoneSchutz } from '@/components/architekt/KernzoneSchutz';
import { calcWerte } from '@/lib/architekt/calc-werte';
import { setzungKurz } from '@/lib/architekt/setzung-kurz';
import { Bauprojekt, ProjektAnnahmen, ProjektOffen } from '@/components/architekt/Bauprojekt';
import { OerebSzTafel } from '@/components/architekt/OerebSz';
import { Kosten } from '@/components/architekt/Kosten';
import { grundlageLaden, umkreisFuer, zielAus } from '@/lib/architekt/studie-daten';
import type { Herkunft, Variante } from '@/lib/architekt/typen';
import { FENSTER } from '@/lib/fenster';
import { BILD } from '@/lib/luftbild';
import { m2, type Art } from '@/lib/machbarkeit';

/**
 * Die Studie zu einer Parzelle (Volumenstudie des Smart-Architekten): was
 * zwischen Baulinien und Abständen Platz hat, als Lageplan, in zwei
 * Varianten, mit der Fundstelle jedes Masses.
 *
 * Sie steht allein, wie eine offene Kalkulation: geöffnet über `?studie=`
 * (EGRID oder Punkt), «Zurück» schliesst sie. Dazugenommene Nachbarn stehen
 * in `?dazu=`, damit sich der Link mit dem gemeinsamen Projekt weitergeben
 * lässt.
 *
 * Die Seite zeigt nur, was studie.ts rechnet; sie rechnet selbst nichts.
 */
const ART: Record<Art, string> = { amtlich: 'amtlich', berechnet: 'berechnet', annahme: 'Annahme' };
const ETIKETT = 'text-[11px] uppercase tracking-wide text-muted-foreground';
const TAFEL = 'rounded-[3px] border bg-card';
const AUFKLAPPEN = 'flex min-h-11 cursor-pointer select-none list-none items-center justify-between gap-3 px-4 text-sm font-medium [&::-webkit-details-marker]:hidden';
const PFEIL = <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />;

const de = (n: number, stellen = 0) => n.toLocaleString('de-CH', { maximumFractionDigits: stellen });
const meter = (n: number) => `${de(n, 1)} m`;
/** Die Art steht als Wort davor; nennt die Quelle sie schon selbst («Annahme: …»), nicht zweimal. */
const herkunftText = (h: Herkunft) => (h.art === 'annahme' && /^Annahme\b/.test(h.quelle) ? h.quelle : `${ART[h.art]} · ${h.quelle}`);
const aufzaehlen = (teile: string[]) => (teile.length <= 1 ? teile.join('') : `${teile.slice(0, -1).join(', ')} und ${teile[teile.length - 1]}`);
const istVariante = (v: Volumenstudie['varianten'][number] | undefined): v is Variante => !!v && !('grund' in v);

/** Eine Zahl mit ihrer Herkunft: Titel, Wert rechts, darunter grau, woher sie kommt. Ein langer Wert bricht unter den Titel. */
function Zeile({ titel, wert, herkunft, children }: { titel: ReactNode; wert: ReactNode; herkunft?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 px-3 py-2 text-sm">
      <dt className="min-w-0">{titel}</dt>
      <dd className="ml-auto min-w-0 text-right font-medium tabular-nums">{wert}</dd>
      {children && <dd className="basis-full py-0.5">{children}</dd>}
      {herkunft && <dd className="basis-full text-xs text-muted-foreground">{herkunft}</dd>}
    </div>
  );
}

/** Ein dünner Balken für einen Anteil: er stützt die Zahl und ersetzt sie nicht (DESIGN.md, Auflistungen). */
function Balken({ anteil }: { anteil: number }) {
  return (
    <span className="relative block h-1.5 w-full overflow-hidden rounded-[1px] bg-foreground/10" aria-hidden>
      <span className="absolute inset-y-0 left-0 bg-foreground" style={{ width: `${Math.max(0, Math.min(1, anteil)) * 100}%` }} />
    </span>
  );
}

function Aufklappbar({ titel, zahl, children }: { titel: string; zahl?: number; children: ReactNode }) {
  return (
    <details className={`group ${TAFEL}`}>
      <summary className={AUFKLAPPEN}>
        <span>{titel}{zahl != null && <span className="ml-2 font-normal text-muted-foreground">{zahl}</span>}</span>
        {PFEIL}
      </summary>
      <div className="border-t p-4">{children}</div>
    </details>
  );
}

/**
 * Der Name des Werkzeugs (18. Dezember, Julian: «nenne dieses Auitekt … das sollte aber nur auf der Auroraseite
 * sein»): auf dem Schirm heisst es «Auitekt». Was Aurora verlässt, das gedruckte PDF, heisst «Volumenstudie»: dort
 * steht kein Name eines Werkzeugs, sondern was das Papier ist.
 */
export const NAME = 'Auitekt';
const Name = () => (<><span className="print:hidden">{NAME}</span><span className="hidden print:inline">Volumenstudie</span></>);

/** Steht nach fünf Sekunden neben «Rechnet …»: bei einem grossen Grundstück ist die Seite nicht hängen geblieben. */
const DAUERT = 'Ein grosses Grundstück braucht länger, bis eine halbe Minute.';

type Stand = { schluessel: string; studie: Volumenstudie | null; projekte: ProjektErgebnis[]; szenarien: (SzenarienErgebnis | null)[]; fehler: string | null };

export function Studie({ wert, onZurueck }: {
  /** Der Wert aus der Adresse: eine EGRID oder ein Punkt «E,N» im Landesnetz. */
  wert: string;
  onZurueck: () => void;
}) {
  const ziel = useMemo(() => zielAus(wert), [wert]);
  const [dazuWert, setDazuWert] = useUrlWert('dazu', '');
  const dazu = useMemo(() => (dazuWert ?? '').split(',').map(x => x.trim()).filter(Boolean), [dazuWert]);
  const [wahl, setWahl] = useState<Variante['art'] | null>(null);
  const [, setBericht] = useUrlWert('bericht');
  // Marge und Landpreis der Variantenkarten nur aus einer gespeicherten Kalkulation (aus CALC mit `&kalkulation=`):
  // die eine Zeile, sonst fragt die Studie die Datenbank nicht.
  const [kalkulationId] = useUrlWert('kalkulation');
  const kalk = useQuery({
    queryKey: ['studie-kalkulation', kalkulationId],
    queryFn: async () => (await import('@/lib/calc-ablauf')).kalkulationLaden(kalkulationId!),
    enabled: !!kalkulationId, staleTime: 5 * 60 * 1000, retry: 0,
  });
  // Auch der Druckbefehl des Browsers führt zum Aui-Bericht: die Bildschirmseite ist kein Dokument.
  useEffect(() => {
    const taste = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'p') { e.preventDefault(); setBericht(wert); }
    };
    window.addEventListener('keydown', taste);
    return () => window.removeEventListener('keydown', taste);
  }, [wert, setBericht]);

  const grundlage = useQuery({
    queryKey: ['studie-grundlage', wert],
    queryFn: ({ signal }) => grundlageLaden(ziel!, signal),
    enabled: !!ziel, staleTime: 10 * 60 * 1000, retry: false,
  });
  const g = grundlage.data ?? null;
  const zone = g?.zone ?? null;
  const rechenbar = !!g && !!zone && zone.bauzone !== false;
  // Reicht ein dazugenommener Nachbar über den geholten Umkreis hinaus, wird die Umgebung für das gemeinsame
  // Grundstück weiter geholt: sonst fehlten an seinem fernen Ende Strassen und Baulinien.
  const weit = useMemo(() => (g ? umkreisFuer(g.lage, dazu) : null), [g, dazu]);
  const weiter = useQuery({
    queryKey: ['studie-grundlage', wert, weit],
    queryFn: ({ signal }) => grundlageLaden(ziel!, signal, weit!),
    enabled: !!ziel && rechenbar && weit != null, staleTime: 10 * 60 * 1000, retry: false,
  });
  // Lässt sich die weitere Umgebung nicht holen, rechnet die Studie mit der engen und sagt, was fehlt (baufeld.ts).
  const lageFuer = weit == null || weiter.isError ? g?.lage ?? null : weiter.data?.lage ?? null;

  // Das Ergebnis liegt im Zustand, nicht in useMemo: so steht die Seite, bevor gerechnet wird. Gerechnet wird neben
  // der Seite (rechnen.ts); wer inzwischen einen anderen Nachbarn ankreuzt oder die Studie verlässt, bricht ab.
  const schluessel = `${wert}|${dazu.join(',')}|${grundlage.dataUpdatedAt}|${weit ?? ''}`;
  const [stand, setStand] = useState<Stand | null>(null);
  const [lange, setLange] = useState(false);
  useEffect(() => {
    if (!g || !zone || zone.bauzone === false || !lageFuer) return;
    setLange(false);
    const uhr = setTimeout(() => setLange(true), 5000);
    const name = (z: NonNullable<typeof zone>) => z.abkuerzung ?? z.bezeichnung ?? 'ohne Namen';
    const zonen = g.zonen?.map(z => ({ name: name(z.regeln), anteil: z.anteil, gerechnet: z.regeln === zone, regeln: z.regeln, umriss: z.umriss }));
    const abbrechen = studieRechnen({ lage: lageFuer, zone, dazu, zonen }, e => { clearTimeout(uhr); setStand({ schluessel, ...e }); });
    return () => { clearTimeout(uhr); abbrechen(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- der Schlüssel fasst Ziel, Nachbarn und Stand der Daten zusammen
  }, [schluessel, rechenbar, lageFuer]);
  // Eine Studie zu einer anderen Parzelle zeigt die Seite nie; die zur selben mit anderen Nachbarn bleibt stehen, bis die neue da ist.
  const meine = stand && stand.schluessel.startsWith(`${wert}|`) ? stand : null;
  const studie = rechenbar ? meine?.studie ?? null : null;
  const rechnet = rechenbar && meine?.schluessel !== schluessel;

  // Gedruckt wird alles (DESIGN.md): was zugeklappt ist, geht für den Druck auf und danach wieder zu.
  const blatt = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const auf = () => blatt.current?.querySelectorAll('details:not([open])').forEach(d => { d.setAttribute('open', ''); d.setAttribute('data-fuer-druck', ''); });
    const zu = () => blatt.current?.querySelectorAll('details[data-fuer-druck]').forEach(d => { d.removeAttribute('open'); d.removeAttribute('data-fuer-druck'); });
    window.addEventListener('beforeprint', auf);
    window.addEventListener('afterprint', zu);
    return () => { window.removeEventListener('beforeprint', auf); window.removeEventListener('afterprint', zu); };
  }, []);

  const zurueck = (
    <div className="mx-auto max-w-[1400px] print:hidden">
      <button type="button" className={KNOPF} onClick={onZurueck}><ArrowLeft className="h-4 w-4" aria-hidden /> Zurück</button>
    </div>
  );
  const nochmals = () => { void grundlage.refetch(); };
  const rahmen = (ueber: ReactNode, titel: string, unter: ReactNode, inhalt: ReactNode) => (
    <div ref={blatt} className="bericht-druck studie-druck space-y-3">
      {zurueck}
      <Seite bild={BILD.calc} ueber={ueber} titel={titel} unter={unter}>{inhalt}</Seite>
    </div>
  );

  // ---- was vor der Studie steht: kein Ort, laden, Fehler, keine Zone
  if (!ziel || (grundlage.isSuccess && !g)) {
    return rahmen(<Name />, 'Hier gibt es keine Studie', undefined,
      <Leer titel="Keine Parzelle gefunden" aktion={{ text: 'Zurück', onClick: onZurueck }}>
        Für diesen Ort führen weder der Kanton Zürich noch der Kanton Schwyz eine Parzelle. Die Studie gibt es vorerst nur in diesen beiden Kantonen.
      </Leer>);
  }
  if (grundlage.isFetching && !studie) {
    return rahmen(<Name />, 'Die Grundlagen werden geholt', undefined,
      <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden /> Holt Vermessung, Zonenplan und Baulinien beim Kanton …</p>);
  }
  if (grundlage.isError || !g) {
    return rahmen(<Name />, 'Die Grundlagen fehlen', undefined,
      <div className="space-y-3 rounded border bg-card p-6">
        <p className="text-sm text-destructive">Die Grundlagen liessen sich nicht laden. {grundlage.error instanceof Error ? grundlage.error.message : ''}</p>
        <button type="button" className={KNOPF} onClick={nochmals}>Nochmals versuchen</button>
      </div>);
  }
  const parzelle = g.lage.parzelle;
  const ort = (nummern: string[]) => <><Name /> · {[`${nummern.length > 1 ? 'Parzellen' : 'Parzelle'} ${aufzaehlen(nummern)}`, zone?.gemeinde].filter(Boolean).join(' · ')}</>;
  if (!zone) {
    return rahmen(ort([parzelle.nummer]), 'Ohne Zone keine Studie', undefined,
      <Leer titel={g.ohneZone === 'keine' ? 'An diesem Ort führt der Zonenplan des Kantons keine Zone: ohne Zone lässt sich nichts rechnen.' : 'Der Zonenplan des Kantons antwortet nicht: ohne Zone lässt sich nichts rechnen.'}
        aktion={{ text: 'Nochmals versuchen', onClick: nochmals }} />);
  }
  if (zone.bauzone === false) {
    return rahmen(ort([parzelle.nummer]), 'Hier wird nicht gebaut', undefined,
      <Leer titel="Die Parzelle liegt in keiner Bauzone.">
        {zone.bezeichnung ? `Der Zonenplan des Kantons führt sie als «${zone.bezeichnung}».` : 'So führt sie der Zonenplan des Kantons.'} Eine Volumenstudie gibt es nur für Bauzonen.
      </Leer>);
  }
  if (meine?.fehler && !rechnet) {
    return rahmen(ort([parzelle.nummer]), 'Die Studie liess sich nicht rechnen', undefined,
      <div className="space-y-3 rounded border bg-card p-6">
        <p className="text-sm text-destructive">Beim Rechnen ist ein Fehler aufgetreten. Technische Meldung: {meine.fehler}</p>
        <button type="button" className={KNOPF} onClick={nochmals}>Nochmals versuchen</button>
      </div>);
  }
  if (!studie) {
    return rahmen(ort([parzelle.nummer]), `${NAME} rechnet`, undefined,
      <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden /> Rechnet …{lange ? ` ${DAUERT}` : ''}</p>);
  }

  // ---- die Studie
  const { recht, lage } = studie;
  const haupt = hauptvariante(studie);
  // Kernzone und Schutz (24. Dezember, Bergstrasse 12 in Stäfa): ein bezeichnetes Gebäude steht über allem rot.
  const kern = kernzoneLesen(recht, lage);
  const kernWarnung = kernzoneWarnung(kern);
  // Was dort nicht gebaut werden darf, wird auch nicht gezeichnet, auch nicht «zum Vergleich» (25. Dezember, Julian mit
  // dem Schnitt A–A aus Stäfa: «immer dasselbe Haus»): keine Variante, kein Schnitt, kein Projekt, keine Kosten.
  const gesperrt = neubauGesperrt(kern);
  // Hält die Empfehlung einen Mindestwert der Jury nicht, steht das oben rot (bewertung.ts).
  const befund = gesperrt ? null : bewertungsBefund(haupt);
  const gewaehlt = studie.varianten.find(x => x.art === (wahl ?? haupt?.art ?? 'realistisch')) ?? studie.varianten[0];
  const v = !gesperrt && istVariante(gewaehlt) ? gewaehlt : null;
  const nummern = [parzelle.nummer, ...studie.dazu];
  const grundstueckM2 = v?.grundstueckM2 ?? parzelle.flaeche + lage.nachbarn.filter(n => studie.dazu.includes(n.nummer)).reduce((s, n) => s + n.flaeche, 0);
  const feld = v?.baufeld ?? studie.feld;
  const az = recht.ziffer?.art !== 'BMZ';
  // Schwyz: die Flächennutzungsziffer begrenzt die Innengrundfläche (Art. 11 Abs. 1 PBR), nicht die Geschossfläche.
  const fnz = !!recht.ziffer?.grundflaeche;
  const haeuser = (anzahl: number) => (anzahl === 1 ? 'einem Haus' : `${anzahl === 2 ? 'zwei' : anzahl === 3 ? 'drei' : anzahl} Häusern`);
  // «und Attika» nur, wenn jedes Haus eine hat: ein schmales Haus hat keine.
  const attiken = (x: Variante) => x.koerper.filter(k => k.geschosse.some(s => s.art === 'attika')).length;
  const geschossText = (x: Variante) => `${x.vollgeschosse} ${x.vollgeschosse === 1 ? 'Vollgeschoss' : 'Vollgeschossen'}${attiken(x) === x.koerper.length ? ' und Attika' : ''}`;
  // Der Satz oben gehört der gewählten Variante (roter Faden, Paket 8): wer «Maximal» wählt, liest oben dessen Zahl.
  const projekt = v ? meine?.projekte.find(x => x.variante === v.art) ?? null : null;
  const fertigesProjekt = projekt && !('grund' in projekt) ? projekt : null;
  const szenarienHier = v && meine?.studie ? meine.szenarien?.[meine.studie.varianten.findIndex(x => x.art === v.art)] ?? null : null;
  // Eine Hauptnutzfläche je Seite: ist das Projekt gezeichnet, gilt seine; die Schätzung der Volumenstudie (77 %) steht
  // nur noch unter «Wie gezählt» (Julians PDF von Lachen: 3'147 oben, 2'819 im Projekt).
  const hnfSeite = (x: Variante) => hnfFuerSeite(x, x === v ? gezeichneteHnf(szenarienHier, fertigesProjekt) : null);
  const satzVon = (x: Variante) => `${m2(hnfSeite(x).wert)} Hauptnutzfläche in ${haeuser(x.koerper.length)} mit ${geschossText(x)}`;
  const bestandGf = kern.bezeichnet && kern.bestand?.geschosse ? kern.bestand.m2 * kern.bestand.geschosse : null;
  // Bezeichnetes Gebäude: oben steht der Bestand (schutz.ts).
  const titel = kern.bezeichnet ? `Bezeichnetes Gebäude: Umbau oder Ersatz im Profil${bestandGf ? `, rund ${m2(bestandGf)} Geschossfläche` : ''}`
    : v ? satzVon(v) : haupt ? 'In dieser Variante lässt sich kein Haus rechnen' : 'Kein Haus lässt sich rechnen';
  const grund = (x: Volumenstudie['varianten'][number]) => ('grund' in x ? x.grund : null);
  const unter = gesperrt ? undefined : v ? v.satz : grund(gewaehlt);
  const name = `Volumenstudie ${nummern.length > 1 ? 'Parzellen' : 'Parzelle'} ${nummern.join(' ')} ${recht.gemeinde}`.trim();

  const mitAttika = !!v && attiken(v) > 0;
  const attikaText = !v || !mitAttika ? '' : attiken(v) === v.koerper.length ? ' und Attika' : `, Attika auf ${attiken(v)} von ${v.koerper.length} Häusern`;
  const mitUnter = !!v?.koerper.some(k => k.geschosse.some(s => s.art === 'unter'));
  const annahme = (t: string) => v?.annahmen.find(a => a.titel === t) ?? null;
  const nichtGelesen = recht.abstaendeGelesen ? null : studie.offen.find(s => /nicht eingelesen/.test(s)) ?? null;
  const pruefen = [...new Set([...(v?.pruefen ?? []), ...studie.offen, ...recht.hinweise])].filter(s => s !== nichtGelesen);
  const erlasse = [...new Set(studie.zeilen.map(z => z.herkunft.url).filter((u): u is string => !!u))];
  const gruppen = [...new Set(studie.zeilen.map(z => z.gruppe))];
  const grenze = v ? seiten(v.baufeld.grenze) : studie.grenze;
  // Die Linie des Schnitts A–A: quer durch das erste Haus, über das Grundstück hinaus bis kurz vor den Rand des Plans.
  const schnittLinie = (() => {
    if (!v?.koerper[0]) return null;
    const a = achseDurch(v.koerper[0]), g = grundstueckAufAchse(a, v.baufeld.grundstueck);
    if (!g) return null;
    return { a: aufAchse(a, g[0] - 4), b: aufAchse(a, g[1] + 4), blick: a.blick };
  })();
  const laeuft = <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground print:hidden"><Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden /> Rechnet …{lange ? ` ${DAUERT}` : ''}</p>;
  const offenAnzahl = pruefen.length + lage.festlegungen.length + (fertigesProjekt ? fertigesProjekt.befunde.filter(b => !b.ok).length + fertigesProjekt.offen.length : 0);
  const umschalten = (nr: string, an: boolean) => setDazuWert((an ? [...dazu.filter(x => x !== nr), nr] : dazu.filter(x => x !== nr)).join(','));

  return (
    <div ref={blatt} className="bericht-druck studie-druck space-y-3">
      {zurueck}
      {kernWarnung && <p role="alert" data-teil="kernzone-warnung" className="text-sm text-destructive print:text-black">{kernWarnung}</p>}
      {befund && <p role="alert" className="text-sm text-destructive print:text-black">{befund}</p>}
      <Seite bild={BILD.calc} ueber={ort(nummern)} titel={titel} unter={unter}
        // Drei Kennzahlen, die für jede Variante gleich sind (roter Faden, Paket 8). Geschossfläche und genutzte Ziffer
        // gehören der Variante: sie stehen einmal, bei ihr.
        kennzahlen={[
          { titel: 'Grundstück', wert: m2(grundstueckM2) },
          { titel: `Baufeld · ${de((feld.m2 / grundstueckM2) * 100)} % des Grundstücks`, wert: m2(feld.m2) },
          // Ohne Ziffer: keine «zulässige» Ziffer, sondern die Hülle, die bestimmt (Quartiererhaltungszone).
          !recht.ziffer && recht.bauweise ? { titel: 'Ziffer', wert: `keine · ${recht.vollgeschosse ? `${recht.vollgeschosse.wert} Vollgeschosse, ` : ''}${recht.bauweise.typ}` }
          : fnz ? { titel: 'Flächennutzungsziffer', wert: recht.ziffer ? recht.ziffer.wert.toFixed(2) : '–' }
            : { titel: `Zulässige ${az ? 'Ausnützungsziffer' : 'Baumassenziffer'}`, wert: recht.ziffer ? (az ? `${de(recht.ziffer.wert * 100)} %` : `${de(recht.ziffer.wert, 2)} m³/m²`) : '–' },
        ]}
        aktionen={gesperrt ? undefined : <div className="flex flex-wrap gap-2 print:hidden">
          {/* Ein Knopf: das PDF ist der Aui-Bericht dieser Parzelle (docs/aui-marke.md), nie der Ausdruck dieser Seite
              (19. Dezember, Julian zum gedruckten Auitekt aus Lachen: «richtig Horror, 0 Struktur»). */}
          <button type="button" className={KNOPF} onClick={() => setBericht(wert)}><FileText className="h-4 w-4" aria-hidden /> PDF</button>
        </div>}>
        {rechnet && laeuft}
        <Pruefliste punkte={pruefliste({ recht, variante: v, befunde: fertigesProjekt?.befunde ?? null, kernzone: kern, schutz: lage.schutz ?? null })} />
        {(kern.kernzone || (lage.schutz?.ortsbilder?.length ?? 0) > 0 || (lage.schutz?.denkmaeler?.length ?? 0) > 0) && (
          <KernzoneSchutz kern={kern} schutz={lage.schutz ?? null} wege={zweiWege(kern)} offen={schutzOffen(kern, lage.schutz)} />
        )}

        {/* Während neu gerechnet wird, bleibt die bisherige Studie stehen, damit die Kästchen der Nachbarn nicht
            verschwinden. Dass sie überholt ist, sagt «Rechnet …» oben und bei den Kästchen. */}
        <div className="space-y-6" aria-busy={rechnet}>
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            {/* Am Computer bleibt der Plan stehen, während rechts die Zahlen durchlaufen: wer die Variante wechselt, sieht
                beides. Nur wo der Schirm hoch genug ist: auf einem niedrigen stünde die Legende sonst unter dem Rand. */}
            <div className="min-w-0 xl:self-start print:static [@media(min-height:860px)]:xl:sticky [@media(min-height:860px)]:xl:top-24">
            <Abschnitt titel="Lageplan">
              <div className={`${TAFEL} p-3 sm:p-4`}>
                <Lageplan bestandBezeichnet={!!kern.bezeichnet} lage={lage} feld={feld} koerper={v?.koerper ?? []} dazu={studie.dazu} schnitt={schnittLinie} ort={v?.ort} aussen={fertigesProjekt?.aussen}
                  titel={`Lageplan der ${nummern.length > 1 ? 'Parzellen' : 'Parzelle'} ${aufzaehlen(nummern)} mit Baufeld${v ? ` und den Häusern der Variante «${v.titel}»` : ''}`} />
              </div>
              {v?.setzung && v.setzung.length > 0 && (
                // Der Ort in Sätzen: was der Plan mit Pfeilen zeigt, und was er an der Setzung entschieden hat.
                <div className={`${TAFEL} p-4`} data-teil="ort-tafel">
                  <p className={ETIKETT}>Ort</p>
                  {(() => {
                    const k = setzungKurz(v.setzung);
                    return (
                      <ul className="mt-2 space-y-2 text-sm">
                        {k.allgemein.map((x, i) => <li key={`a${i}`}>{x}</li>)}
                        {k.gruppen.map((g, i) => (
                          <li key={`g${i}`}>
                            <span className="font-medium">{g.haeuser}:</span> {g.text}
                            {g.zahlen.length > 0 && (
                              <span className="mt-1 grid grid-cols-[auto_1fr] gap-x-4 text-xs tabular-nums text-muted-foreground">
                                {g.zahlen.map(z => <span key={z.haus} className="contents"><span>{z.haus}</span><span>{z.werte.join(' · ')}</span></span>)}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    );
                  })()}
                  {v.ort && v.ort.luecken.length > 0 && <p className="mt-2 text-xs text-muted-foreground">{v.ort.luecken.join(' ')}</p>}
                </div>
              )}
              {/* Schwyz: der Auszug des Kantons über /api/oereb-sz (betroffene Themen, Fassung des Zonenplans). */}
              {lage.kanton === 'SZ' && <div className={`${TAFEL} p-4`}><OerebSzTafel egrid={lage.parzelle.egrid ?? null} erlass={recht.erlass} /></div>}
              {lage.luecken.length > 0 && (
                <div className="space-y-2 text-sm text-muted-foreground">
                  <p>{lage.luecken.join(' ')}</p>
                  <button type="button" className={`${KNOPF} print:hidden`} onClick={nochmals}>Nochmals laden</button>
                </div>
              )}
            </Abschnitt>
            </div>

            {!gesperrt && <div className="min-w-0">
            <Abschnitt titel="Varianten">
              <div className="print:hidden"><Reiter<Variante['art']> wahl={gewaehlt.art} setWahl={setWahl} optionen={studie.varianten.map(x => ({ wert: x.art, titel: x.titel }))} /></div>
              {/* Im Druck steht nur die gewählte Variante da: der dunkle Reiter druckt ohne Hintergrund als weisse Schrift. */}
              <p className={`hidden print:block ${ETIKETT}`}>Variante «{gewaehlt.titel}»</p>
              {!v && <p className={`${TAFEL} p-4 text-sm text-muted-foreground`}>Nicht rechenbar: {grund(gewaehlt)}</p>}
              {v && (
                <>
                  {v.vorbehalt && <p className={`${TAFEL} border-destructive/50 p-4 text-sm text-destructive`} data-teil="vorbehalt">Keine Empfehlung. {v.vorbehalt}</p>}
                  {/* Offen nur drei Zeilen; wie gezählt wird, steht eingeklappt darunter (roter Faden, Paket 8). */}
                  <dl className={`divide-y ${TAFEL}`}>
                    <Zeile titel="Hauptnutzfläche" wert={m2(hnfSeite(v).wert)} herkunft={hnfSeite(v).herkunft} />
                    <Zeile titel="Vollgeschosse" wert={`${v.vollgeschosse}${attikaText}${mitUnter ? ', dazu ein Untergeschoss' : ''}`} />
                    {v.teile?.map(t => (
                      <Zeile key={t.kuerzel} titel={`${t.zone || t.kuerzel}, ${m2(t.flaeche)}`}
                        wert={t.grund ? 'nichts gesetzt' : `${t.haeuser} ${t.haeuser === 1 ? 'Haus' : 'Häuser'} · ${fnz ? 'Grundfläche innen ' : ''}${de(t.erreicht)} von ${de(t.zulaessig)} m²${fnz ? ` · Geschossfläche innen ${de(t.innen)} m²` : ''}`}
                        herkunft={`berechnet · ${t.zifferText}; eigenes Baufeld ${m2(t.baufeldM2)}, an der Zonengrenze 1.50 m (§ 67a Abs. 1 PBG Schwyz)`} />
                    ))}
                    {/* Ohne Ziffer gibt es keine «zulässige» Ausnützung: die Hülle ist die Grenze, die Ausnützung ihr Ergebnis. */}
                    {v.ziffer.huelle ? (
                      <Zeile titel="Ausnützung (Ergebnis)"
                        wert={`${de((v.ziffer.erreicht / Math.max(1, v.ziffer.flaeche)) * 100)} % · ${de(v.ziffer.erreicht)} m² auf ${de(v.ziffer.flaeche)} m² Grundstück`}
                        herkunft="berechnet · die Zone hat keine Ziffer; was Geschosse, Höhe, Bautiefe und Abstände hergeben" />
                    ) : (
                    <Zeile titel={fnz ? 'Grundfläche innen (FNZ)' : `${az ? 'Ausnützung' : 'Baumasse'} genutzt`}
                      wert={v.ziffer.zulaessig > 0 ? `${de((v.ziffer.erreicht / v.ziffer.zulaessig) * 100)} % · ${de(v.ziffer.erreicht)} von ${de(v.ziffer.zulaessig)} ${az ? 'm²' : 'm³'}${fnz ? ` · Geschossfläche innen ${de(v.innen)} m²` : ''}` : '–'}>
                      <Balken anteil={v.ziffer.zulaessig > 0 ? v.ziffer.erreicht / v.ziffer.zulaessig : 0} />
                    </Zeile>
                    )}
                  </dl>
                  <Aufklappbar titel="Wie gezählt">
                    <dl className="-mx-4 -my-4 divide-y">
                      <Zeile titel={hnfSeite(v).gezeichnet ? 'Hauptnutzfläche, Schätzung der Volumenstudie' : 'Hauptnutzfläche'} wert={hnfSeite(v).gezeichnet ? m2(v.hnf) : ''} herkunft={annahme('Hauptnutzfläche') ? `Annahme · ${annahme('Hauptnutzfläche')!.wert}` : 'Annahme'} />
                      {(recht.vollgeschosse || annahme('Vollgeschosse')) && (
                        <Zeile titel="Vollgeschosse" wert=""
                          herkunft={recht.vollgeschosse ? herkunftText(recht.vollgeschosse.herkunft)
                            // Die Zahl steht schon oben: hier nur, warum es so viele sind.
                            : `${herkunftText(annahme('Vollgeschosse')!.herkunft)}; ${annahme('Vollgeschosse')!.wert.replace(/^\d+,\s*/, '')}`} />
                      )}
                      {!v.ziffer.huelle && <Zeile titel={`${az ? 'Ausnützung' : 'Baumasse'} genutzt`} wert=""
                        herkunft={`berechnet · ${fnz ? `Flächennutzungsziffer ${(recht.ziffer?.wert ?? 0).toFixed(2)} auf die projizierte Innengrundfläche aller oberirdischen Baukörper (Art. 11 Abs. 1 PBR)` : az ? `Ausnützungsziffer ${de((recht.ziffer?.wert ?? 0) * 100)} %` : `Baumassenziffer ${de(recht.ziffer?.wert ?? 0, 2)} m³/m²`} mal ${m2(v.ziffer.flaeche)} Grundstück${v.ziffer.flaeche < v.grundstueckM2 - 0.5 ? ' in dieser Zone' : ''}${v.ziffer.bonusText ? `, ${v.ziffer.bonusText}` : ''}`} />}
                      <Zeile titel={v.koerper.length === 1 ? 'Haus' : `${v.koerper.length} Häuser`} wert={aufzaehlen(v.koerper.map(k => `${k.laenge.toFixed(1)} × ${k.tiefe.toFixed(1)} m`))}
                        herkunft={`berechnet · ${v.begrenzt === 'ziffer' ? `so gross, wie die Ziffer es zulässt${v.koerper.length > 1 ? ', je Haus' : ''}` : `das grösste Rechteck, das die Studie im Baufeld findet${v.koerper.length > 1 ? ', je Haus' : ''}`}`} />
                      <Zeile titel="Überbaute Fläche" wert={m2(v.grundflaeche)}
                        herkunft={`berechnet · Grundfläche ${v.koerper.length === 1 ? 'des Hauses' : 'der Häuser'}, ${de((v.grundflaeche / v.grundstueckM2) * 100)} % des Grundstücks`} />
                      <Zeile titel="Geschossfläche über Boden nach SIA 416" wert={m2(v.gf)} herkunft={`berechnet · Vollgeschosse${mitAttika ? ' und Attika' : ''} mit Aussenwand`} />
                      <Zeile titel="Fläche innerhalb der Aussenwand" wert={m2(v.innen)}
                        herkunft={`berechnet · alle bewohnten Geschosse ohne Aussenwand${az && lage.kanton === 'ZH' && v.innenFrei >= 0.5 ? `; davon ${m2(v.innenFrei)} frei von der Ausnützung im Attika- und Untergeschoss (§ 255 PBG)` : ''}`} />
                      <Zeile titel="Gebäudevolumen über Boden" wert={`${de(v.volumen)} m³`}
                        herkunft={`berechnet · Geschossfläche mal Geschosshöhe${annahme('Geschosshöhe') ? ` (Annahme: ${annahme('Geschosshöhe')!.wert})` : ''}`} />
                    </dl>
                  </Aufklappbar>
                  <div className={`${TAFEL} p-3 sm:p-4`}>
                    <p className={ETIKETT}>Schnitt A–A</p>
                    <div className="mt-2"><Schnitt koerper={v.koerper} lage={lage} grundstueck={v.baufeld.grundstueck} recht={recht} wand={VOLUMEN_ANNAHMEN.wand} grenze={v.baufeld.grenze} dazu={studie.dazu} /></div>
                  </div>
                </>
              )}
            </Abschnitt>
            </div>}
          </div>

          {!gesperrt && studie.nachbarn.length > 0 && (
            // Gedruckt nur, wenn Nachbarn dazugehören: die Kästchen selbst sind nichts für das Papier.
            <div className={studie.dazu.length ? undefined : 'print:hidden'}>
            <Abschnitt titel={studie.dazu.length ? `Gemeinsames Projekt mit ${studie.dazu.length > 1 ? 'den Parzellen' : 'Parzelle'} ${aufzaehlen(studie.dazu)}` : 'Nachbarn dazunehmen'}>
              <Aufklappbar titel="Was heisst dazunehmen?">
                <p className="text-sm text-muted-foreground">Rechnet, als gehörten die Parzellen zusammen: die Grenze dazwischen fällt weg.</p>
              </Aufklappbar>
              <ul className={`divide-y ${TAFEL} print:hidden`}>
                {studie.nachbarn.map(n => (
                  <li key={n.nummer}>
                    <label className="flex min-h-11 cursor-pointer items-center gap-3 px-4 py-2 text-[15px]">
                      <input type="checkbox" className="h-5 w-5 shrink-0 accent-foreground" checked={dazu.includes(n.nummer)} onChange={e => umschalten(n.nummer, e.target.checked)} />
                      <span className="min-w-0">Parzelle {n.nummer} · {m2(n.flaeche)} · {de(n.grenze)} m gemeinsame Grenze</span>
                    </label>
                  </li>
                ))}
              </ul>
              {/* Die Meldung steht auch hier, wo man ankreuzt: oben auf der Seite sieht sie niemand, der hier unten tippt. */}
              {rechnet && laeuft}
            </Abschnitt>
            </div>
          )}

          {/* Das Bauprojekt nach den Nachbarn: wer ankreuzt, sieht gleich darunter, was daraus wird. */}
          {v && projekt && (szenarienHier
            ? <Varianten ergebnis={szenarienHier} variante={v} name={name.replace('Volumenstudie', 'Projektstudie')} gelaende={v.ort?.gelaende ?? null} calc={calcWerte(kalk.data)} />
            : <Bauprojekt projekt={projekt} variante={v} name={name.replace('Volumenstudie', 'Projektstudie')} kanton={lage.kanton} />)}

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <div className="min-w-0">
            <Abschnitt titel="Baurecht" unter={[recht.zone && `${recht.zone}${recht.kuerzel ? ` (${recht.kuerzel})` : ''}`, recht.gemeinde].filter(Boolean).join(' · ')}>
              {nichtGelesen && <p className="text-sm text-muted-foreground">{nichtGelesen}</p>}
              {gruppen.map(gr => (
                <div key={gr} className="space-y-1.5">
                  <p className={ETIKETT}>{gr}</p>
                  <dl className={`divide-y ${TAFEL}`}>
                    {studie.zeilen.filter(z => z.gruppe === gr).map(z => <Zeile key={z.titel} titel={z.titel} wert={z.wert} herkunft={herkunftText(z.herkunft)} />)}
                  </dl>
                </div>
              ))}
              {/* Ein Verweis je Erlass, gesammelt am Schluss: in jeder Zeile wiederholt, stünde derselbe Link zwanzigmal da. */}
              {erlasse.map(u => (
                <p key={u} className="text-sm text-muted-foreground">
                  <a href={u} target={FENSTER.extern} className="inline-flex min-h-11 items-center gap-1.5 text-accent underline-offset-2 hover:underline print:hidden">
                    <ExternalLink className="h-4 w-4 shrink-0" aria-hidden /> Erlass öffnen
                  </a>
                  {recht.erlass?.url === u && <span className="block">{recht.erlass.titel}, Stand {recht.erlass.stand}.</span>}
                </p>
              ))}
            </Abschnitt>
            </div>

            <div className="min-w-0">
            <Abschnitt titel="Grenzen und Abstände" unter={v ? `Für die Variante «${v.titel}»` : 'Mit den Grundabständen, bevor ein Haus gewählt ist'}>
              <div className="space-y-1.5">
                <p className={ETIKETT}>Was vom Grundstück abgeht</p>
                <dl className={`divide-y ${TAFEL}`}>
                  {feld.abzuege.map(a => <Zeile key={a.titel} titel={a.titel} wert={`− ${m2(a.m2)}`} herkunft={herkunftText(a.herkunft)} />)}
                  <Zeile titel={<span className="font-medium">Bleibt als Baufeld</span>} wert={m2(feld.m2)} />
                </dl>
              </div>
              <Aufklappbar titel="Die Grenze, Stück um Stück" zahl={grenze.length}>
                <ul className="-mx-4 -my-4 divide-y text-sm">
                  {grenze.map((s, i) => (
                    <li key={i} className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 px-3 py-2">
                      <span className="min-w-0">
                        {s.art === 'nachbar' ? `Nachbar${s.nachbar ? ` ${s.nachbar}` : ''}` : `${s.art === 'strasse' ? 'Strasse' : 'Weg'}${s.nachbar ? ` (Parzelle ${s.nachbar})` : ''}`}
                        <span className="text-muted-foreground"> · {meter(s.laenge)} lang</span>
                      </span>
                      <span className="ml-auto text-right font-medium tabular-nums">{s.baulinie ? 'Verkehrsbaulinie' : meter(s.abstand)}</span>
                      <span className="basis-full text-xs text-muted-foreground">
                        {!s.baulinie && <span className="block">{s.grund}</span>}
                        <span className="block">{herkunftText(s.herkunft)}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </Aufklappbar>
            </Abschnitt>
            </div>
          </div>

          {/* Am Schluss genau zwei Aufklapper (roter Faden, Paket 8): was angenommen ist, und was noch offen ist. */}
          <div className="space-y-3">
            {!gesperrt && meine && zone && (
              <Aufklappbar titel="Grobkosten">
                <Kosten studie={studie} projekte={meine.projekte} szenarien={meine.szenarien} zone={zone} />
              </Aufklappbar>
            )}
            {v && (v.annahmen.length > 0 || fertigesProjekt) && (
              <Aufklappbar titel="Annahmen" zahl={v.annahmen.length + (fertigesProjekt?.annahmen.length ?? 0)}>
                <div className="space-y-4">
                  {v.annahmen.length > 0 && (
                    <div className="space-y-1.5">
                      <p className={ETIKETT}>Volumen</p>
                      <dl className="divide-y rounded-[3px] border">
                        {v.annahmen.map(a => <Zeile key={a.titel} titel={a.titel} wert={a.wert} herkunft={herkunftText(a.herkunft)} />)}
                      </dl>
                    </div>
                  )}
                  {fertigesProjekt && <ProjektAnnahmen projekt={fertigesProjekt} />}
                </div>
              </Aufklappbar>
            )}
            {/* Auch ohne offenen Punkt: die erfüllten Befunde mit Quelle stehen nur hier. */}
            {(offenAnzahl > 0 || fertigesProjekt) && (
              <Aufklappbar titel="Noch offen" zahl={offenAnzahl}>
                <div className="space-y-4">
                  {pruefen.length > 0 && (
                    <div className="space-y-1.5">
                      <p className={ETIKETT}>Noch zu prüfen</p>
                      <ul className="list-disc space-y-1.5 pl-5 text-sm">{pruefen.map(s => <li key={s}>{s}</li>)}</ul>
                    </div>
                  )}
                  {lage.festlegungen.length > 0 && (
                    <div className="space-y-1.5">
                      <p className={ETIKETT}>Was sonst auf dem Grundstück liegt</p>
                      <ul className="divide-y rounded-[3px] border text-sm">
                        {lage.festlegungen.map((f, i) => (
                          <li key={`${f.text}${i}`} className="flex flex-wrap items-baseline gap-x-4 px-3 py-2">
                            <span className="min-w-0">{f.text}{f.rechtsstatus && f.rechtsstatus !== 'inKraft' && <span className="text-muted-foreground"> · in Revision</span>}</span>
                            {f.anteil != null && <span className="ml-auto tabular-nums text-muted-foreground">{de(f.anteil * 100)} % der Parzelle</span>}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {fertigesProjekt && <ProjektOffen projekt={fertigesProjekt} />}
                </div>
              </Aufklappbar>
            )}
          </div>
        </div>

        <p className="text-xs text-muted-foreground">{HINWEIS} Grundlagen: {studie.grundlagen.join('; ')}.</p>
      </Seite>
    </div>
  );
}
