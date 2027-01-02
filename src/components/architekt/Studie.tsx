import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ChevronRight, ChevronDown, ExternalLink, FileText, Loader2 } from 'lucide-react';
import { Abschnitt, KNOPF, Leer, Reiter, Seite } from '@/components/rahmen';
import { Lageplan } from '@/components/architekt/Lageplan';
import { Schnitt } from '@/components/architekt/Schnitt';
import { achseDurch, aufAchse, grundstueckAufAchse } from '@/components/architekt/schnitt-daten';
import { VOLUMEN_ANNAHMEN } from '@/lib/architekt/volumen';
import { studieRechnen, type Ausfall } from '@/components/architekt/rechnen';
import { andereEmpfehlung, andereFlaeche, hausText, naechstes, neueForm, ohneNeubau, wahlName, warumNie, type Gezeigt } from '@/components/architekt/gezeigt';
import { useLageHalten } from '@/components/architekt/lage-halten';
import { useUrlWert } from '@/hooks/use-url-wert';
import { seiten } from '@/lib/architekt/baufeld';
import { HINWEIS, OHNE_NACHBARN, hnfFuerSeite, type Volumenstudie } from '@/lib/architekt/studie';
import { gehtNichtAuf, standVon, vorbehaltOben, wahlText } from '@/lib/architekt/projekt/stand';
import { rechtTitel } from '@/lib/architekt/recht-satz';
import { bewertungsBefund, blockrandAngabe, unterMindestwert } from '@/lib/architekt/bewertung';
import type { ProjektErgebnis } from '@/lib/architekt/projekt';
import { wohnHnf, type ZeilenErgebnis } from '@/lib/architekt/projekt/zeile';
import type { SzenarienErgebnis } from '@/lib/architekt/projekt/szenarien';
import { Varianten } from '@/components/architekt/Varianten';
import { Pruefliste } from '@/components/architekt/Pruefliste';
import { FormGrundlage } from '@/components/architekt/FormGrundlage';
import { entwurfsgrundlage, statusWort } from '@/lib/architekt/grundlage';
import { pruefliste } from '@/lib/architekt/pruefliste';
import { bestandKennzahl, kernzoneLesen, kernzoneWarnung, neubauGesperrt, ortsbilderNah, schutzOffen, zweiWege } from '@/lib/architekt/schutz';
import { bestandMitAnbauFuer } from '@/lib/architekt/bestand-anbau';
import { hausformAusUmgebung, type Hausform } from '@/lib/architekt/projekt/hausform';
import { gebaeudeText, gebaeudeVon } from '@/lib/architekt/projekt/namen';
import { dachWort, mitAttika as hatAttika } from '@/lib/architekt/projekt/dach-eintragen';
import { DAECHER_LAEDT, useUmgebung } from '@/components/architekt/umgebung-am-ort';
import { bauweiseZuerich } from '@/lib/architekt/zuerich-q';
import { KernzoneSchutz } from '@/components/architekt/KernzoneSchutz';
import { AnbauProjekt } from '@/components/architekt/AnbauProjekt';
import { useGelaende } from '@/components/architekt/gelaende-am-ort';
import { OrtsmodellAmOrt } from '@/components/architekt/OrtsmodellAmOrt';
import { calcWerte } from '@/lib/architekt/calc-werte';
import { setzungKurz } from '@/lib/architekt/setzung-kurz';
import { Bauprojekt, ProjektAnnahmen, ProjektOffen } from '@/components/architekt/Bauprojekt';
import { StadtSchnittRahmen } from '@/components/architekt/SchnittStadt';
import { ZeilenHausAmOrt } from '@/components/architekt/ZeilenHausAmOrt';
import { OerebSzTafel } from '@/components/architekt/OerebSz';
import { Kosten } from '@/components/architekt/Kosten';
import { grundlageLaden, umkreisFuer, zielAus } from '@/lib/architekt/studie-daten';
import type { Herkunft, Klaerung, Variante } from '@/lib/architekt/typen';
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

/** Was der Zwischenstand noch nicht hat (rechnen.ts). Vom ersten Haus steht nur etwas da, wenn eines gezeigt ist. */
const FOLGT = {
  varianten: 'Das erste Haus steht, nachgemessen und geprüft. Die übrigen Varianten rechnen noch; erst danach steht fest, welche empfohlen ist.',
  waende: 'Alle Varianten stehen, die Empfehlung auch. Nur die anderen Aussenwände rechnen noch.',
  formen: 'Alle Varianten stehen, die Empfehlung auch. Gesucht wird noch ein gegliedertes Haus, versetzt oder mit Flügel, das mindestens so viel Fläche bringt.',
  ohneForm: 'Alle Varianten stehen. Gesucht wird noch ein gegliedertes Haus, versetzt oder mit Flügel, das aufgeht.',
  ohneEmpfehlung: 'Alle Varianten stehen. Nur die anderen Aussenwände rechnen noch.',
  grundrisse: 'Das Volumen steht. Grundrisse und übrige Varianten rechnen noch; mit dem Grundriss können sich Form und Fläche ändern.',
} as const;
/** Steht nach fünf Sekunden neben «Rechnet …»: bei einem grossen Grundstück ist die Seite nicht hängen geblieben. Gemessen am 28. Dezember im Browser neben fremder Last, bis zum ersten Haus: Kloten und Uster 13 bis 18 Sekunden, Lachen mit sieben Häusern 55. */
const DAUERT = 'Bis zum ersten Haus dauert es meist weniger als eine Minute; ein grosses Grundstück mit mehreren Häusern oder ein langsames Gerät braucht mehrere Minuten.';

/** Ein Programmteil ist ausgefallen (rechnen.ts): was darum noch einmal rechnet. Was schon dasteht, bleibt. */
const ausfallSatz = (x: Ausfall, e: Pick<Stand, 'studie' | 'szenarien' | 'zeilen'> | null): string | null => {
  const vs = e?.studie?.varianten ?? [];
  // Was inzwischen nachgerechnet ist, nennt der Satz nicht mehr.
  const offen = x.arten?.filter(a => { const i = vs.findIndex(v => v.art === a), v = vs[i]; return !v || ('grund' in v ? v.laeuft : e!.szenarien[i] ? e!.szenarien[i]!.laeuft === 'varianten' : !e!.zeilen[i]); });
  if (offen && !offen.length) return null;
  const namen = offen?.map(a => `«${vs.find(v => v.art === a)?.titel ?? a}»`) ?? [];
  return `Ein Teil der Rechnung ist ausgefallen; ${namen.length ? `nur ${aufzaehlen(namen)} ${namen.length > 1 ? 'rechnen' : 'rechnet'} noch einmal, was dasteht, bleibt` : 'sie beginnt noch einmal'}.${x.hier ? ' Das rechnet zum Schluss die Seite selbst; so lange steht sie still.' : ''}`;
};

/** Der Grund ohne die Fragen ans Bauamt, wenn sie daneben als Liste stehen. */
const kurzGrund = (grund: string, liste: boolean) => (liste ? grund.replace(/ ?Mit dem Bauamt klären \([\s\S]*$/, '') : grund);

/**
 * «Mit dem Bauamt klären»: je Frage eine Zeile mit Artikel und m² innerhalb der Aussenwand, der ganze Satz zum Aufklappen.
 * Damit kann die Bauverwaltung jede Variante Punkt für Punkt prüfen.
 */
function Klaeren({ liste }: { liste: Klaerung[] }) {
  return (
    <div className={`${TAFEL} p-4`} data-teil="klaeren">
      <p className={ETIKETT}>Mit dem Bauamt klären</p>
      <ul className="mt-1 divide-y text-sm">
        {liste.map(k => (
          <li key={`${k.titel}${k.artikel}`}>
            <details className="group">
              <summary className="flex min-h-11 cursor-pointer flex-wrap items-baseline gap-x-4 gap-y-0.5 py-2">
                <span className="min-w-0"><ChevronRight className="mr-1 inline h-4 w-4 text-muted-foreground transition-transform group-open:rotate-90 print:hidden" aria-hidden />{k.titel}</span>
                <span className="ml-auto font-medium tabular-nums">{k.m2 == null ? 'nicht gerechnet' : `${k.wenn === 'mehr' ? '+ ' : k.wenn === 'weniger' ? '− ' : ''}${m2(k.m2)}`}</span>
                <span className="basis-full text-xs text-muted-foreground">{k.artikel}{k.wenn === 'mehr' ? ' · kommt dazu, wenn es bestätigt ist' : k.wenn === 'weniger' ? ' · fällt weg, wenn es nicht bestätigt ist' : ''}</span>
              </summary>
              <p className="pb-3 text-muted-foreground">{k.satz.charAt(0).toUpperCase() + k.satz.slice(1)}{/[.!?]$/.test(k.satz) ? '' : '.'}</p>
            </details>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-muted-foreground">Flächen innerhalb der Aussenwand, jede Frage für sich gerechnet: sie addieren sich nicht. Bestehende Häuser mit Geschossfläche.</p>
    </div>
  );
}

/** Je Nachbarparzelle ein Mass: das nächste Haus, das nächste Nebengebäude. Zwei Häuser auf derselben Parzelle gaben zwei Zahlen übereinander (Q02). */
const abstaendeImPlan = (v: Variante | null) => {
  const nah = (v?.nachbarhaeuser ?? []).filter(h => h.strecke && !h.angebaut && h.gemessen > 0.6 && h.gemessen < 12).sort((a, b) => a.gemessen - b.gemessen);
  return nah.filter((h, i) => nah.findIndex(x => x.nachbar === h.nachbar && x.neben === h.neben) === i);
};
type Stand = { schluessel: string; /** Parzelle und Nachbarn, zu denen es gehört. */ frage: string; studie: Volumenstudie | null; projekte: ProjektErgebnis[]; szenarien: (SzenarienErgebnis | null)[]; zeilen: (ZeilenErgebnis | null)[]; hausform: Hausform | null; fehler: string | null; vorlaeufig?: true; fehlt?: 'varianten' | 'waende' | 'formen' };

export function Studie({ wert, onZurueck }: {
  /** Der Wert aus der Adresse: eine EGRID oder ein Punkt «E,N» im Landesnetz. */
  wert: string;
  onZurueck: () => void;
}) {
  const ziel = useMemo(() => zielAus(wert), [wert]);
  const [dazuWert, setDazuWert] = useUrlWert('dazu', '');
  const dazu = useMemo(() => (dazuWert ?? '').split(',').map(x => x.trim()).filter(Boolean), [dazuWert]);
  // Welche Variante dasteht (stand.ts): Reiter, Karte und Aussenwand in einem Wert der Adresse, damit der Bericht dasselbe
  // Haus druckt und ein Link es wieder öffnet.
  const [wahl, setWahl] = useUrlWert('variante');
  const [, oeffneBericht] = useUrlWert('bericht');
  // Steht ein anderes Haus da, als die Adresse nennt (das erste, obwohl ein anderes empfohlen ist), geht genau dieses in den Bericht.
  const stehtNoch = useRef<string | null>(null);
  const setBericht = useCallback((w: string | null) => { if (stehtNoch.current) setWahl(stehtNoch.current); oeffneBericht(w); }, [setWahl, oeffneBericht]);
  // Warum es jetzt kein PDF gibt: gedruckt wird erst, wenn alles gerechnet ist, sonst rechnete der Bericht noch einmal und zeigte ein anderes Haus.
  const keinPdf = useRef<string | null>(null), [druckHinweis, setDruckHinweis] = useState<string | null>(null);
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
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'p') { e.preventDefault(); if (keinPdf.current) setDruckHinweis(keinPdf.current); else setBericht(wert); }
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

  // Die Dächer der Nachbarn entscheiden über Flachdach oder Dachgeschoss, also auch über Grundriss und Fläche: gerechnet
  // wird erst, wenn die Messung da oder ausgefallen ist. Sonst stünde erst das Flachdach da und spränge dann um.
  const nachbarn = useUmgebung(rechenbar ? g?.lage ?? null : null, dazu);

  // In den Quartiererhaltungszonen der Stadt Zürich legt die Hülle das Dach fest, nicht die Nachbarn: dort wartet nichts.
  const huelleQ = !!zone && !!bauweiseZuerich(zone.abkuerzung, zone.gemeinde), daecherFehlen = nachbarn.laedt && !huelleQ;
  stehtNoch.current = null;

  // Das Ergebnis liegt im Zustand, nicht in useMemo: so steht die Seite, bevor gerechnet wird. Gerechnet wird neben
  // der Seite (rechnen.ts); wer inzwischen einen anderen Nachbarn ankreuzt oder die Studie verlässt, bricht ab.
  const frage = `${wert}|${dazu.join(',')}`, schluessel = `${frage}|${grundlage.dataUpdatedAt}|${weit ?? ''}|${huelleQ ? 0 : nachbarn.stand}`;
  const [stand, setStand] = useState<Stand | null>(null);
  const [lange, setLange] = useState(false);
  const [ausfall, setAusfall] = useState<Ausfall | null>(null);
  const lageMerken = useLageHalten(stand);
  useEffect(() => {
    if (!g || !zone || zone.bauzone === false || !lageFuer || daecherFehlen) return;
    setLange(false); setAusfall(null);
    const uhr = setTimeout(() => setLange(true), 5000);
    const name = (z: NonNullable<typeof zone>) => z.abkuerzung ?? z.bezeichnung ?? 'ohne Namen';
    const zonen = g.zonen?.map(z => ({ name: name(z.regeln), anteil: z.anteil, gerechnet: z.regeln === zone, regeln: z.regeln, umriss: z.umriss }));
    const abbrechen = studieRechnen({ lage: lageFuer, zone, dazu, zonen, umgebung: huelleQ ? null : nachbarn.umgebung }, e => { clearTimeout(uhr); lageMerken(); setAusfall(null); setStand({ schluessel, frage, ...e }); }, e => {
      // Dieselbe Frage wird neu gerechnet (Nachbarn neu gemessen) und alles stand schon da: ein halber Stand wäre ein Rückschritt.
      lageMerken(); setStand(alt => (alt?.studie && alt.frage === frage && !alt.vorlaeufig ? alt : { schluessel, frage, ...e }));
    }, setAusfall);
    return () => { clearTimeout(uhr); abbrechen(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- der Schlüssel fasst Ziel, Nachbarn und Stand der Daten zusammen
  }, [schluessel, rechenbar, lageFuer, daecherFehlen]);
  // Eine Studie zu einer anderen Parzelle zeigt die Seite nie; die zur selben mit anderen Nachbarn bleibt stehen, bis die neue da ist.
  const meine = stand && stand.schluessel.startsWith(`${wert}|`) ? stand : null;
  const studie = rechenbar ? meine?.studie ?? null : null;
  // Das Gelände braucht der Anbau neben einem bezeichneten Haus: seine Traufe zählt ab der tiefsten Ecke.
  const mitBezeichnet = !!studie && kernzoneLesen(studie.recht, studie.lage).bezeichnet != null;
  const hoehen = useGelaende(mitBezeichnet ? g?.lage ?? null : null);
  // Volumen da, Grundrisse oder weitere Varianten noch nicht: die Seite zeigt, was steht (rechnen.ts).
  const vorlaeufig = !!meine?.vorlaeufig;
  const rechnet = rechenbar && (meine?.schluessel !== schluessel || vorlaeufig);
  // Das Haus, das dasteht, merkt sich die Seite (gezeigt.ts): es wechselt nur durch einen Tipp oder mit einem Satz.
  const [gezeigtVorher, setGezeigt] = useState<Gezeigt | null>(null);
  const hier = naechstes(gezeigtVorher, { frage: meine?.frage ?? '', wahl: wahl || null, e: studie ? { ...meine!, studie } : null });
  if (hier !== gezeigtVorher) setGezeigt(hier);
  // Der Bericht zeichnet die Stadthäuser noch nicht: dort gibt es weder den Knopf noch den Druckbefehl dorthin.
  keinPdf.current = huelleQ ? 'Für die Quartiererhaltungszonen der Stadt Zürich gibt es den Aui-Bericht noch nicht.'
    : rechnet || (grundlage.isFetching && !studie) ? 'Das PDF gibt es, sobald alles gerechnet ist. Die Studie rechnet noch.' : null;
  const druckbar = keinPdf.current == null;
  useEffect(() => { if (druckbar) setDruckHinweis(null); }, [druckbar]);
  useEffect(() => { if (!druckHinweis) return; const weg = setTimeout(() => setDruckHinweis(null), 8000); return () => clearTimeout(weg); }, [druckHinweis]);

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
      {druckHinweis && <p role="status" data-teil="druck-hinweis" className="fixed inset-x-4 print:hidden bottom-[calc(1rem+env(safe-area-inset-bottom))] z-30 mx-auto max-w-md rounded-[3px] border bg-card px-4 py-3 text-[15px]">{druckHinweis}</p>}
    </div>
  );
  // Druckt jemand über das Menü des Browsers, während gerechnet wird, sagt das Blatt selbst, was es ist.
  const zwischenstand = rechnet && <p data-teil="druck-zwischenstand" className="hidden text-sm font-medium print:block">Zwischenstand, kein fertiges Dokument: Die Studie rechnete beim Drucken noch.</p>;
  const nochmals = () => { void grundlage.refetch(); };
  const rahmen = (ueber: ReactNode, titel: string, unter: ReactNode, inhalt: ReactNode) => (
    <div ref={blatt} className="bericht-druck studie-druck space-y-3">
      {zurueck}
      {zwischenstand}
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
  // Ohne Nachbarparzellen rechnet die Studie nicht (studie.ts): der Titel sagt es, und der Knopf holt sie nochmals.
  if (g.lage.nachbarn.length === 0) {
    return rahmen(ort([parzelle.nummer]), 'Die Nachbarparzellen fehlen', undefined,
      <Leer titel={OHNE_NACHBARN.replace(' Nochmals laden.', '')} aktion={{ text: 'Nochmals laden', onClick: nochmals }} />);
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
      <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden /> {daecherFehlen ? DAECHER_LAEDT : <>Rechnet …{ausfall ? ` ${ausfallSatz(ausfall, null)}` : ''}{lange ? ` ${DAUERT}` : ''}</>}</p>);
  }

  // ---- die Studie
  const { recht, lage } = studie;
  const e = { studie, projekte: meine!.projekte, szenarien: meine!.szenarien, zeilen: meine!.zeilen, vorlaeufig: meine!.vorlaeufig, fehlt: meine!.fehlt };
  const haupt = standVon(e)?.variante ?? null;
  // Verletzt jede Variante eine harte Regel, steht das oben, und keine ist empfohlen.
  const nichtAuf = gehtNichtAuf(e);
  // Sind die Abstände der Zone nicht gelesen, ist auch keine empfohlen: der Vorbehalt steht oben.
  const vorbehalt = vorbehaltOben(e);
  // Kernzone und Schutz (24. Dezember, Bergstrasse 12 in Stäfa): ein bezeichnetes Gebäude steht über allem rot.
  const kern = kernzoneLesen(recht, lage);
  const gesperrt = neubauGesperrt(kern);
  // Nur Ortsbilder, die die Parzelle betreffen können (schutz.ts): das der Gemeinde und jedes unter 300 m.
  const schutz = lage.schutz ? { ...lage.schutz, ortsbilder: ortsbilderNah(lage.schutz.ortsbilder, recht.gemeinde) } : null;
  const kernWarnung = kernzoneWarnung(kern);
  const formGrundlage = entwurfsgrundlage({ lage, recht, ort: haupt?.ort ?? null, kern, umgebung: nachbarn.umgebung });
  // Eine Wahl, ein Haus: Titel, Prüfliste, Lageplan, Schnitt A–A, Kennzahlen und Pläne lesen nur `v` und sein Projekt.
  const gezeigt = standVon(e, hier!.haus)!;
  const gewaehlt = gezeigt.basis;
  // Ist nach allen Varianten eine andere empfohlen als das Haus, das zuerst dastand, nennt sie ein Satz, und ein Tipp zeigt sie.
  const empfehlung = gesperrt ? null : andereEmpfehlung(e, hier!);
  if (hier!.haus && hausText(standVon(e, wahl)!) !== hier!.haus) stehtNoch.current = hier!.haus;
  // Was in der Adresse gewählt ist und noch rechnet, nachgekommen ist oder hier nicht zu haben ist.
  const flaeche = andereFlaeche(e, hier!);
  const form = neueForm(e, hier!);
  const wahlSatz = gesperrt ? null : [
    form ? `Neu empfohlen: ${form.name}, ${de(form.hnf)}${form.statt ? ` statt ${de(form.statt)}` : ''} m² Hauptnutzfläche.` : null,
    wahl && hier!.wartet ? `Gewählt ist ${wahlName(e, wahl)}: das rechnet noch und steht hier, sobald es da ist.` : null,
    wahl && hier!.satz === 'da' ? `Jetzt steht hier ${wahlName(e, wahl)}, wie gewählt. Vorher war es das Haus, das zuerst fertig war.` : null,
    wahl && hier!.satz === 'nie' ? `${wahlName(e, wahl)}, wie in der Adresse gewählt, gibt es hier nicht${warumNie(e, wahl) ? `: ${warumNie(e, wahl)}` : ''}.` : null,
    flaeche ? `Mit dem gezeichneten Grundriss sind es ${m2(flaeche.jetzt)} statt der geschätzten ${m2(flaeche.vorher)} Hauptnutzfläche.` : null,
  ].filter(Boolean).join(' ') || null;
  // Was dort nicht gebaut werden darf, wird auch nicht gezeichnet, auch nicht «zum Vergleich» (25. Dezember, Julian mit
  // dem Schnitt A–A aus Stäfa: «immer dasselbe Haus»): keine Variante, kein Schnitt, kein Projekt, keine Kosten.
  const v = gesperrt ? null : gezeigt.variante;
  // Hält das Haus, das dasteht, einen Mindestwert der Jury nicht, steht das oben rot (bewertung.ts), vom ersten Bild an; über einem bezeichneten
  // Gebäude nicht: die Mindestwerte messen den Neubau, der hier nicht gilt.
  const befund = bewertungsBefund(v);
  const klaeren = gesperrt ? [] : gewaehlt.klaeren ?? [];
  const nummern = [parzelle.nummer, ...studie.dazu];
  const grundstueckM2 = v?.grundstueckM2 ?? parzelle.flaeche + lage.nachbarn.filter(n => studie.dazu.includes(n.nummer)).reduce((s, n) => s + n.flaeche, 0);
  // Bestand mit Anbau wie im Vorprojekt eines Architekten (bestand-anbau.ts): nur beim bezeichneten Gebäude.
  // Dach und Masse aus den gemessenen Nachbarn; ohne Messung Satteldach 40° als Annahme.
  const hausform = meine?.hausform ?? null;
  const neigungKern = hausform?.neigung ?? hausformAusUmgebung(null, true).neigung!;
  const anbau = bestandMitAnbauFuer(recht, lage, kern, neigungKern, hausform, nachbarn.gebaeude, studie.dazu, hoehen.gelaende);
  // Gibt es einen Vorschlag mit Grundriss, ist er die Hauptzeichnung; der nicht zugelassene Neubau steht nirgends (`gesperrt`).
  const vorschlag = anbau?.anbau.plan && anbau.baufeld ? anbau : null;
  const feld = v?.baufeld ?? vorschlag?.baufeld ?? studie.feld;
  const ohneMessung = !huelleQ && hausform && !hausform.gemessen ? [nachbarn.ausfall, hausform.satz].filter(Boolean).join(' ') : null;
  const az = recht.ziffer?.art !== 'BMZ';
  // Schwyz: die Flächennutzungsziffer begrenzt die Innengrundfläche (Art. 11 Abs. 1 PBR), nicht die Geschossfläche.
  const fnz = !!recht.ziffer?.grundflaeche;
  const anzahlWort = (n: number) => (n === 1 ? 'einem' : n === 2 ? 'zwei' : n === 3 ? 'drei' : String(n));
  const haeuser = (anzahl: number) => `${anzahlWort(anzahl)} ${anzahl === 1 ? 'Haus' : 'Häusern'}`;
  // «und Attika» nur, wenn jedes Haus eine hat: ein schmales Haus hat keine.
  const attiken = (x: Variante) => x.koerper.filter(hatAttika).length;
  // Unter einem Schrägdach heissen sie Dachgeschosse (Zonen ohne Ziffer der Stadt Zürich, huelle-q.ts).
  const dachText = (x: Variante): string | null => {
    const n = x.koerper[0]?.geschosse.filter(s => s.unterDach).length ?? 0;
    return n ? ` und ${n === 1 ? 'einem Dachgeschoss' : `${n} Dachgeschossen`}` : null;
  };
  const geschossText = (x: Variante) => `${x.vollgeschosse} ${x.vollgeschosse === 1 ? 'Vollgeschoss' : 'Vollgeschossen'}${dachText(x) ?? dachWort(x.koerper)}`;
  // Der Satz oben gehört der gewählten Variante (roter Faden, Paket 8): wer «Maximal» wählt, liest oben dessen Zahl.
  const fertigesProjekt = gesperrt ? null : gezeigt.projekt;
  const szenarienHier = gesperrt ? null : gezeigt.szenarien;
  // Quartiererhaltungszone: das gezeichnete Haus ist das gerechnete, oder es steht ein Satz da (projekt/zeile.ts).
  const zeile = v ? meine?.zeilen?.find(x => x?.variante === v.art) ?? null : null;
  const zeichnung = zeile && !('grund' in zeile) ? zeile : null;
  // Eine Hauptnutzfläche je Seite: ist das Projekt gezeichnet, gilt seine; die Schätzung der Volumenstudie (77 %) steht
  // nur noch unter «Wie gezählt» (Julians PDF von Lachen: 3'147 oben, 2'819 im Projekt).
  // Auch über einer Variante, die gerade nicht gewählt ist: jede trägt in diesen Zonen ihr eigenes gezeichnetes Haus.
  const zeileVon = (x: Variante) => { const z = meine?.zeilen?.find(y => y?.variante === x.art) ?? null; return z && !('grund' in z) ? z : null; };
  const hnfSeite = (x: Variante) => { const z = zeileVon(x); return hnfFuerSeite(x, z ? wohnHnf(z) : x === v ? fertigesProjekt?.flaechen.HNF ?? null : null, z?.laden); };
  const flaecheText = (x: Variante) => { const h = hnfSeite(x); return h.laden ? `${m2(h.wert)} Hauptnutzfläche in Wohnungen und ${m2(h.laden)} Laden oder Büro` : `${m2(h.wert)} Hauptnutzfläche`; };
  // «einem Haus mit zwei Flügeln und 4 Vollgeschossen», nicht zweimal «mit».
  const formText = (x: Variante) => { const t = gebaeudeText(x.koerper, { dativ: true, zahl: anzahlWort }); return `${t}${t.includes(', ') ? ', mit' : t.includes(' mit ') ? ' und' : ' mit'}`; };
  const satzVon = (x: Variante) => x.koerper.length && x.koerper.every(k => k.hofgebaeude) ? `${flaecheText(x)} in ${x.koerper.length === 1 ? 'einem Hofgebäude' : `${x.koerper.length} Hofgebäuden`} mit ${geschossText(x)}` : `${flaecheText(x)} in ${gebaeudeVon(x.koerper).length < x.koerper.length ? formText(x) : `${haeuser(x.koerper.filter(k => !k.hofgebaeude).length)} mit`} ${geschossText(x)}${x.planKoerper && x.koerper.some(k => k.hofgebaeude) ? ', dazu im Hof' : ''}`;
  const bestandGf = kern.bezeichnet && kern.bestand?.geschosse ? kern.bestand.m2 * kern.bestand.geschosse : null;
  // Bezeichnetes Gebäude: oben steht der Bestand (schutz.ts).
  const titel = kern.bezeichnet ? `Bezeichnetes Gebäude: Umbau oder Ersatz im Profil${bestandGf ? `, rund ${m2(bestandGf)} Geschossfläche` : ''}`
    // «Mit Zustimmung» zählt nirgends als erlaubt, auch nicht im Titel.
    // Verschenkt das gezeichnete Haus mehr als ein Zehntel der Hülle, ist es nicht das Ergebnis (huelle-q.ts, FORM_VERLUST).
    : v?.huelle?.ohneForm ? `${v.art === 'zustimmung' ? 'Nur mit Zustimmung der Nachbarn: ' : ''}keine gute Form gefunden, zulässige Hülle ${m2(v.huelle.innen)}, gezeichnet ${m2(v.innen)}`.replace(/^k/, 'K')
    // Ohne eigene Strassenfront steht das Haus nur, wenn jemand den Zugang sichert: das zuerst, die Fläche danach.
    : v?.zugangOffen ? `Erschliessung nicht geklärt: höchstens ${satzVon(v)}`
    : 'grund' in gewaehlt && gewaehlt.ausfall ? gewaehlt.ausfall
    // Hält das gezeichnete Haus ein Mass nicht, ist das der Titel und nicht seine Fläche.
    : v && rechtTitel(fertigesProjekt, !!nichtAuf) ? rechtTitel(fertigesProjekt, !!nichtAuf)!
    : v ? `${v.art === 'zustimmung' ? 'Nur mit Zustimmung der Nachbarn: ' : ''}${satzVon(v)}`
    // «Noch kein Ergebnis» zuerst: sonst hiesse es während des Rechnens, eine Zustimmung bringe nichts.
    : 'grund' in gewaehlt && gewaehlt.laeuft ? `${NAME} rechnet diese Variante noch`
    : gewaehlt.art === 'zustimmung' && haupt ? 'Eine Zustimmung bringt hier nicht mehr Fläche'
    : 'grund' in gewaehlt && gewaehlt.offen ? 'Offen: auf welcher Seite der Baulinie die Strasse liegt, ist nicht belegt'
    : studie.varianten.some(x => 'grund' in x && x.laeuft) ? `${NAME} rechnet noch`
    : haupt ? 'In dieser Variante lässt sich kein Haus rechnen'
    : studie.varianten.some(x => x.art === 'zustimmung' && !('grund' in x)) ? 'Ohne Zustimmung der Nachbarn kein Neubau' : 'Kein Haus lässt sich rechnen';
  const grund = (x: Volumenstudie['varianten'][number]) => ('grund' in x ? x.grund : null);
  const unter = vorschlag ? `Vorschlag: Bestand mit Anbau, ${m2(vorschlag.hnf)} Hauptnutzfläche in ${vorschlag.wohnungen} Wohnungen, wenn die Gemeinde neben dem bezeichneten Haus einen Anbau zulässt.`
    : gesperrt ? undefined : v ? v.satz : kurzGrund(grund(gewaehlt) ?? '', klaeren.length > 0);
  const name = `Volumenstudie ${nummern.length > 1 ? 'Parzellen' : 'Parzelle'} ${nummern.join(' ')} ${recht.gemeinde}`.trim();

  const mitAttika = !!v && attiken(v) > 0;
  const attikaText = !v ? '' : !mitAttika || attiken(v) === v.koerper.length ? dachWort(v.koerper) : `, Attika auf ${attiken(v)} von ${v.koerper.length} Häusern`;
  const mitUnter = !!v?.koerper.some(k => k.geschosse.some(s => s.art === 'unter' && !s.nurNebenraeume)), mitKeller = !mitUnter && !!v?.koerper.some(k => k.geschosse.some(s => s.nurNebenraeume));
  const annahme = (t: string) => v?.annahmen.find(a => a.titel === t) ?? null;
  const nichtGelesen = recht.abstaendeGelesen ? null : studie.offen.find(s => /nicht eingelesen/.test(s)) ?? null;
  // Was in der Liste «Mit dem Bauamt klären» steht, wiederholt sich unten nicht.
  const pruefen = [...new Set([...(v?.pruefen ?? []).filter(s => !klaeren.length || !/^Mit dem Bauamt klären/.test(s)), ...studie.offen, ...recht.hinweise])].filter(s => s !== nichtGelesen);
  const erlasse = [...new Set(studie.zeilen.map(z => z.herkunft.url).filter((u): u is string => !!u))];
  const gruppen = [...new Set(studie.zeilen.map(z => z.gruppe))];
  const grenze = v ? seiten(v.baufeld.grenze) : vorschlag ? seiten(vorschlag.baufeld!.grenze) : studie.grenze;
  // Die Linie des Schnitts A–A: quer durch das erste Haus, über das Grundstück hinaus bis kurz vor den Rand des Plans.
  const schnittLinie = (() => {
    if (!v?.koerper[0]) return null;
    const a = achseDurch(v.koerper[0]), g = grundstueckAufAchse(a, v.baufeld.grundstueck);
    if (!g) return null;
    return { a: aufAchse(a, g[0] - 4), b: aufAchse(a, g[1] + 4), blick: a.blick };
  })();
  const folgt = meine?.schluessel !== schluessel || !v ? null : meine.fehlt === 'waende' ? (nichtAuf ? FOLGT.ohneEmpfehlung : FOLGT.waende) : meine.fehlt === 'formen' ? (nichtAuf ? FOLGT.ohneForm : FOLGT.formen) : meine.fehlt ? FOLGT.varianten : vorlaeufig ? FOLGT.grundrisse : null;
  const laeuft = <p role="status" data-teil="rechnet" className="flex items-start gap-2 text-sm text-muted-foreground print:hidden"><Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin" aria-hidden /> <span>{[folgt ?? 'Rechnet …', ausfall && ausfallSatz(ausfall, e), !folgt && lange && (meine?.schluessel !== schluessel || !haupt) && DAUERT].filter(Boolean).join(' ')}</span></p>;
  const zurWahl = (wo: string) => wahlSatz && <p role="status" data-teil={wo} className="text-sm print:hidden">{wahlSatz}</p>;

  const offenAnzahl = pruefen.length + lage.festlegungen.length + (fertigesProjekt ? fertigesProjekt.befunde.filter(b => !b.ok).length + fertigesProjekt.offen.length : 0);
  const umschalten = (nr: string, an: boolean) => setDazuWert((an ? [...dazu.filter(x => x !== nr), nr] : dazu.filter(x => x !== nr)).join(','));

  return (
    <div ref={blatt} className="bericht-druck studie-druck space-y-3 [overflow-anchor:none]">
      {zurueck}
      {zwischenstand}
      {kernWarnung && <p role="alert" data-teil="kernzone-warnung" className="text-sm text-destructive print:text-black">{kernWarnung}</p>}
      {nichtAuf && !kern.bezeichnet && <p role="alert" data-teil="geht-nicht-auf" className="text-sm text-destructive print:text-black">{nichtAuf}</p>}
      {vorbehalt && !kern.bezeichnet && <p role="alert" data-teil="vorbehalt" className="text-sm text-destructive print:text-black">Keine Variante ist empfohlen. {vorbehalt}</p>}
      {/* Eine andere Variante als die empfohlene kann die neue Bauordnung verletzen, die schon vorwirkt: das steht bei ihr, nicht erst unten. */}
      {!vorbehalt && !kern.bezeichnet && fertigesProjekt?.vorbehalt && <p role="note" data-teil="vorbehalt-variante" className="text-sm text-destructive print:text-black">Dieses Haus ist nicht empfohlen. {fertigesProjekt.vorbehalt}</p>}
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
            : kern.bezeichnet && kern.bestand ? { titel: 'Bestand', wert: bestandKennzahl(kern.bestand) }
            : { titel: `Zulässige ${az ? 'Ausnützungsziffer' : 'Baumassenziffer'}`, wert: recht.ziffer ? (az ? `${de(recht.ziffer.wert * 100)} %` : `${de(recht.ziffer.wert, 2)} m³/m²`) : '–' },
        ]}
        aktionen={gesperrt || huelleQ ? undefined : <div className="flex flex-wrap gap-2 print:hidden">
          {/* Ein Knopf: das PDF ist der Aui-Bericht dieser Parzelle (docs/aui-marke.md), nie der Ausdruck dieser Seite
              (19. Dezember, Julian zum gedruckten Auitekt aus Lachen: «richtig Horror, 0 Struktur»). */}
          {rechnet
            ? <button type="button" className={KNOPF} disabled><FileText className="h-4 w-4" aria-hidden /> PDF folgt</button>
            : <button type="button" className={KNOPF} onClick={() => setBericht(wert)}><FileText className="h-4 w-4" aria-hidden /> PDF</button>}
        </div>}>
        {rechnet && laeuft}
        {zurWahl('wahl-satz')}
        {empfehlung && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm print:hidden" data-teil="andere-empfehlung">
            <p>Empfohlen ist {empfehlung.szenario ? <>«{empfehlung.szenario.name}»{empfehlung.basis.art === gewaehlt.art ? '' : ` in der Variante «${empfehlung.basis.titel}»`}</> : <>die Variante «{empfehlung.basis.titel}»</>} mit {m2(empfehlung.szenario?.hnf ?? hnfSeite(empfehlung.variante!).wert)} Hauptnutzfläche. {unterMindestwert(empfehlung.variante) && `Es hält nicht alle Mindestwerte der Jury: ${unterMindestwert(empfehlung.variante)!.join(', ')}. `}Hier steht noch das Haus, das zuerst fertig war.</p>
            <button type="button" className={KNOPF} onClick={() => { setGezeigt({ ...hier!, haus: hausText(empfehlung), erstes: false, wartet: false, satz: null, geschaetzt: null }); if (wahl) setWahl(null); }}>Empfehlung zeigen</button>
          </div>
        )}
        {ohneMessung && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground" data-teil="ohne-umgebung">
            <p>{ohneMessung}</p>
            {nachbarn.ausfall && <button type="button" className={`${KNOPF} print:hidden`} onClick={nachbarn.nochmals}>Nochmals messen</button>}
          </div>
        )}
        <FormGrundlage grundlage={formGrundlage} />
        <Pruefliste punkte={pruefliste({ recht: { ...recht, kanton: lage.kanton }, variante: v, projekt: fertigesProjekt ?? (zeichnung ? { haeuser: [], befunde: zeichnung.befunde } : null), kernzone: kern, schutz, festlegungen: lage.festlegungen, rechnet })} />
        {(kern.kernzone || (schutz?.ortsbilder?.length ?? 0) > 0 || (schutz?.denkmaeler?.length ?? 0) > 0) && (
          <KernzoneSchutz kern={kern} schutz={schutz} wege={[...zweiWege(kern), ...(anbau ? [{ titel: 'Bestand mit Anbau', satz: anbau.satz, quelle: `Annahmen: ${anbau.annahmen.join(' ')}` }] : [])]} offen={schutzOffen(kern, schutz)} />
        )}

        {/* Während neu gerechnet wird, bleibt die bisherige Studie stehen, damit die Kästchen der Nachbarn nicht
            verschwinden. Dass sie überholt ist, sagt «Rechnet …» oben und bei den Kästchen. */}
        <div className="space-y-6" aria-busy={rechnet}>
          {vorschlag && (
            <AnbauProjekt lage={lage} recht={recht} anbau={vorschlag} feld={vorschlag.baufeld!} gelaende={hoehen.gelaende}
              unter={`Das bezeichnete Haus bleibt (${kern.regeln?.regeln.find(r => r.art === 'bezeichnet')?.fundstelle.replace(/ \(S\. \d+\)/, '') ?? 'Kernzonenplan'} Bauordnung ${recht.gemeinde}). Ob daneben gebaut werden darf, ist Annahme: vor allem anderen mit dem Bauamt klären.`} />
          )}
          {vorschlag && lage.luecken.length > 0 && (
            <div className="space-y-2 text-sm text-muted-foreground">
              <p>{lage.luecken.join(' ')}</p>
              <button type="button" className={`${KNOPF} print:hidden`} onClick={nochmals}>Nochmals laden</button>
            </div>
          )}
          {!vorschlag && <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            {/* Am Computer bleibt der Plan stehen, während rechts die Zahlen durchlaufen: wer die Variante wechselt, sieht
                beides. Nur wo der Schirm hoch genug ist: auf einem niedrigen stünde die Legende sonst unter dem Rand. */}
            <div className="min-w-0 xl:self-start print:static [@media(min-height:860px)]:xl:sticky [@media(min-height:860px)]:xl:top-24">
            <Abschnitt titel="Lageplan">
              <div className={`${TAFEL} p-3 sm:p-4`}>
                <Lageplan abstaende={abstaendeImPlan(v).map(h => ({ text: `${h.gemessen.toLocaleString('de-CH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m`, strecke: h.strecke! }))} bestandBezeichnet={!!kern.bezeichnet} ohneNeubau={ohneNeubau(e, gewaehlt, rechnet)} lage={lage} feld={feld} koerper={v?.koerper ?? []} dazu={studie.dazu} schnitt={schnittLinie} ort={v?.ort} aussen={fertigesProjekt?.aussen}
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
              {v && blockrandAngabe(v) && <p className="text-sm text-muted-foreground" data-teil="freiraum-offen">{blockrandAngabe(v)}</p>}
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
              <div className="print:hidden"><Reiter<Variante['art']> wahl={gewaehlt.art} setWahl={a => setWahl(a)} optionen={studie.varianten.map(x => ({ wert: x.art, titel: x.titel }))} /></div>
              {/* Auch hier, wo man wählt: oben auf der Seite sieht es niemand, der hier unten tippt. */}
              {zurWahl('wahl-satz-hier')}
              {/* Im Druck steht nur die gewählte Variante da: der dunkle Reiter druckt ohne Hintergrund als weisse Schrift. */}
              <p className={`hidden print:block ${ETIKETT}`}>Variante «{gewaehlt.titel}»</p>
              {/* Die Fragen ans Bauamt stehen in ihrer Liste, nicht noch einmal im Satz. */}
              {!v && <p className={`${TAFEL} p-4 text-sm text-muted-foreground`}>{gewaehlt.art === 'zustimmung' || ('grund' in gewaehlt && (gewaehlt.offen || gewaehlt.laeuft || gewaehlt.ausfall)) ? '' : 'Nicht rechenbar: '}{kurzGrund(grund(gewaehlt) ?? '', klaeren.length > 0)}</p>}
              {'grund' in gewaehlt && gewaehlt.bestand && gewaehlt.bestand.length > 0 && (
                <div className={`${TAFEL} space-y-2 p-4 text-sm`} data-teil="bestand-moeglich">
                  <p className={ETIKETT}>Was mit dem bestehenden Haus möglich ist</p>
                  {[...new Set(gewaehlt.bestand)].map(s => <p key={s}>{s}</p>)}
                </div>
              )}
              {v && (
                <>
                  {v.vorbehalt && <p className={`${TAFEL} border-destructive/50 p-4 text-sm text-destructive`} data-teil="vorbehalt">Keine Empfehlung. {v.vorbehalt}</p>}
                  {/* Offen nur drei Zeilen; wie gezählt wird, steht eingeklappt darunter (roter Faden, Paket 8). */}
                  <dl className={`divide-y ${TAFEL}`}>
                    <Zeile titel={hnfSeite(v).laden ? 'Hauptnutzfläche der Wohnungen' : 'Hauptnutzfläche'} wert={m2(hnfSeite(v).wert)} herkunft={hnfSeite(v).herkunft} />
                    {hnfSeite(v).laden > 0 && <Zeile titel="Laden oder Büro im Erdgeschoss" wert={m2(hnfSeite(v).laden)} herkunft="berechnet · gezeichnet; Hauptnutzfläche nach SIA 416, aber keine Wohnung" />}
                    {v.huelle?.ohneForm && <Zeile titel="Zulässige Hülle" wert={m2(v.huelle.innen)} herkunft={`berechnet · theoretisch innerhalb der Aussenwand; das gezeichnete Haus hat ${m2(v.innen)}`} />}
                    <Zeile titel="Vollgeschosse" wert={`${v.vollgeschosse}${attikaText}${mitUnter ? ', dazu ein Untergeschoss' : mitKeller ? ', dazu der Keller' : ''}`} />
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
                      <Zeile titel={v.koerper.length === 1 ? 'Haus' : gebaeudeText(v.koerper)} wert={aufzaehlen(v.koerper.map(k => (v.planKoerper ? `${m2(k.geschosse.find(g => g.art === 'voll')?.gf ?? 0)} Grundfläche${k.hofgebaeude ? ' (Hofgebäude)' : ''}` : `${k.laenge.toFixed(1)} × ${k.tiefe.toFixed(1)} m`)))}
                        herkunft={v.planKoerper ? 'berechnet · das ganze Baufeld, je Geschoss mit dem Abstand für seine Höhe' : `berechnet · ${v.begrenzt === 'ziffer' ? `so gross, wie die Ziffer es zulässt${gebaeudeVon(v.koerper).length > 1 ? ', je Haus' : ''}` : v.begrenzt === 'wohnanteil' ? 'so gross, wie der Wohnanteil es zulässt' : gebaeudeVon(v.koerper).some(g => g.art !== 'haus') ? 'die grösste gegliederte Form, die die Studie im Baufeld findet' : `das grösste Rechteck, das die Studie im Baufeld findet${v.koerper.length > 1 ? ', je Haus' : ''}`}`} />
                      <Zeile titel="Überbaute Fläche" wert={m2(v.grundflaeche)}
                        herkunft={`berechnet · Grundfläche ${gebaeudeVon(v.koerper).length === 1 ? 'des Hauses' : 'der Häuser'}, ${de((v.grundflaeche / v.grundstueckM2) * 100)} % des Grundstücks`} />
                      <Zeile titel="Geschossfläche über Boden nach SIA 416" wert={m2(v.gf)} herkunft={`berechnet · Vollgeschosse${dachText(v) ? ' und Dachgeschosse ab 1.50 m Höhe' : mitAttika ? ' und Attika' : v.koerper.some(k => k.schraegdach) ? ' und ein Geschoss unter dem Dach, geschätzt wie ein Attika,' : ''} mit Aussenwand`} />
                      <Zeile titel="Fläche innerhalb der Aussenwand" wert={m2(v.innen)}
                        herkunft={`berechnet · alle bewohnten Geschosse ohne Aussenwand${az && lage.kanton === 'ZH' && v.innenFrei >= 0.5 ? `; davon ${m2(v.innenFrei)} frei von der Ausnützung im Attika- und Untergeschoss (§ 255 PBG)` : ''}`} />
                      <Zeile titel="Gebäudevolumen über Boden" wert={`${de(v.volumen)} m³`}
                        herkunft={`berechnet · Geschossfläche mal Geschosshöhe${annahme('Geschosshöhe') ? ` (Annahme: ${annahme('Geschosshöhe')!.wert})` : ''}`} />
                    </dl>
                  </Aufklappbar>
                  <div className={`${TAFEL} p-3 sm:p-4`}>
                    <p className={ETIKETT}>Schnitt A–A</p>
                    <div className="mt-2"><StadtSchnittRahmen plan={zeichnung} stadt={!!recht.bauweise} folgt={vorlaeufig && !zeile}><Schnitt koerper={v.koerper} projekt={fertigesProjekt} lage={lage} grundstueck={v.baufeld.grundstueck} recht={recht} wand={fertigesProjekt?.wand ?? VOLUMEN_ANNAHMEN.wand} grenze={v.baufeld.grenze} dazu={studie.dazu} gelaende={v.ort?.gelaende} /></StadtSchnittRahmen></div>
                  </div>
                </>
              )}
              {klaeren.length > 0 && <Klaeren liste={klaeren} />}
            </Abschnitt>
            </div>}
          </div>}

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
          {/* Gezeichnet wird, was gebaut werden darf: beim bezeichneten Gebäude das Haus mit Anbau, kein Neubau
              (ortsmodell.ts); die Nachbarn mit Höhe und Dach aus swissBUILDINGS3D (OrtsmodellAmOrt.tsx). */}
          {anbau && (
            <Abschnitt titel="Ansichten und Modell" unter="Bestand, Treppenhaus und Anbau, wie sie auf dem Gelände stehen.">
              <OrtsmodellAmOrt lage={lage} kern={kern} anbau={anbau} neigung={neigungKern} hoeheAnbau={recht.hoehe?.wert ?? 7.5} annahmen={anbau.annahmen} />
            </Abschnitt>
          )}
          {!kern.bezeichnet && v && (zeichnung ? <ZeilenHausAmOrt lage={lage} haus={v.koerper[0]} projekt={zeichnung} titel={v.titel} /> : szenarienHier && gezeigt.szenario && gezeigt.fassade
            ? <Varianten ergebnis={szenarienHier} szenario={gezeigt.szenario} fassade={gezeigt.fassade} setWahl={(id, wand) => setWahl(wahlText(gewaehlt.art, id, wand))} variante={v} name={name.replace('Volumenstudie', 'Projektstudie')} gelaende={v.ort?.gelaende ?? null} kanton={lage.kanton} calc={calcWerte(kalk.data)} folgt={rechnet} />
            : <Bauprojekt projekt={fertigesProjekt ?? { variante: v.art, grund: gezeigt.grund ?? '' }} variante={v} name={name.replace('Volumenstudie', 'Projektstudie')} kanton={lage.kanton} folgt={rechnet} />)}

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <div className="min-w-0">
            <Abschnitt titel="Baurecht" unter={[recht.zone && `${recht.zone}${recht.kuerzel ? ` (${recht.kuerzel})` : ''}`, recht.gemeinde].filter(Boolean).join(' · ')}>
              {nichtGelesen && <p className="text-sm text-muted-foreground">{nichtGelesen}</p>}
              {gruppen.map(gr => (
                <div key={gr} className="space-y-1.5">
                  <p className={ETIKETT}>{gr}</p>
                  <dl className={`divide-y ${TAFEL}`}>
                    {studie.zeilen.filter(z => z.gruppe === gr).map((z, i) => <Zeile key={`${i} ${z.titel}`} titel={z.titel} wert={z.wert} herkunft={herkunftText(z.herkunft)} />)}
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
            <Abschnitt titel="Grenzen und Abstände" unter={v ? `Für die Variante «${v.titel}»` : vorschlag ? 'Für den Anbau' : 'Mit den Grundabständen, bevor ein Haus gewählt ist'}>
              <div className="space-y-1.5">
                <p className={ETIKETT}>Was vom Grundstück abgeht</p>
                <dl className={`divide-y ${TAFEL}`}>
                  {feld.abzuege.map((a, i) => <Zeile key={`${i} ${a.titel}`} titel={a.titel} wert={`− ${m2(a.m2)}`} herkunft={herkunftText(a.herkunft)} />)}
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
                <Kosten studie={studie} projekte={meine.projekte} szenarien={meine.szenarien} zeilen={meine.zeilen} zone={zone} wahl={hier!.haus} />
              </Aufklappbar>
            )}
            {v && (v.annahmen.length > 0 || fertigesProjekt) && (
              <Aufklappbar titel="Annahmen" zahl={v.annahmen.length + (fertigesProjekt?.annahmen.length ?? 0)}>
                <div className="space-y-4">
                  {v.annahmen.length > 0 && (
                    <div className="space-y-1.5">
                      <p className={ETIKETT}>Volumen</p>
                      <dl className="divide-y rounded-[3px] border">
                        {v.annahmen.map((a, i) => <Zeile key={`${i} ${a.titel}`} titel={a.titel} wert={a.wert} herkunft={herkunftText(a.herkunft)} />)}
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
                      <ul className="list-disc space-y-1.5 pl-5 text-sm">{[...new Set(pruefen)].map(s => <li key={s}>{s}</li>)}</ul>
                    </div>
                  )}
                  {lage.festlegungen.length > 0 && (
                    <div className="space-y-1.5">
                      <p className={ETIKETT}>Was sonst auf dem Grundstück liegt</p>
                      <ul className="divide-y rounded-[3px] border text-sm">
                        {lage.festlegungen.map((f, i) => (
                          <li key={`${f.text}${i}`} className="flex flex-wrap items-baseline gap-x-4 px-3 py-2">
                            <span className="min-w-0">{f.text}{statusWort(f.rechtsstatus) && <span className="text-muted-foreground"> · {statusWort(f.rechtsstatus)}</span>}</span>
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
