import { useEffect, useRef, useState, type ComponentType, type CSSProperties, type ReactNode } from 'react';

/**
 * Die gemeinsamen Bausteine der Bereiche, gestaltet nach DESIGN.md
 * (Vorlage Matchora): fast eckig, feine Linien, Schwarz für die
 * Haupthandlung, Elektroblau als Akzent, Orange nur für "heiss".
 * Alle Bereiche bauen daraus, damit es eine Fassung gibt, nicht zehn.
 */

/**
 * Kopf eines Bereichs. Mit `bild` wie in der Vorlage: ein Luftbild
 * rechts, das nach links ins Weiss ausläuft, und der Titel davor. Ein
 * Verlauf, kein Weichzeichner -- der Text bleibt scharf.
 */
export function Kopf({ ueber, titel, children, bild, gross }: {
  ueber?: ReactNode; titel: string; children?: ReactNode; bild?: string | null; gross?: boolean;
}) {
  const text = (
    <header className="relative space-y-2">
      {ueber && <p className="text-sm text-muted-foreground">{ueber}</p>}
      <h1 className={gross ? 'max-w-xl text-[40px] leading-[1.05] sm:text-[56px]' : 'text-[32px] leading-[1.08] sm:text-[40px]'}>{titel}</h1>
      {children && <div className="max-w-2xl text-muted-foreground">{children}</div>}
    </header>
  );
  if (!bild) return text;
  return (
    <div className={`relative -mx-4 -mt-6 overflow-hidden px-4 pb-10 pt-8 sm:-mx-10 sm:-mt-4 sm:px-10 sm:pt-10 ${gross ? 'flex min-h-[260px] items-start sm:min-h-[340px]' : 'sm:pb-12'}`}>
      <img src={bild} alt="" aria-hidden className="absolute inset-y-0 right-0 h-full w-full object-cover sm:w-3/4" loading="eager" />
      <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-background via-background/90 to-background/10 sm:via-background/70" />
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-background to-transparent" />
      {/* Die Quelle gehört zum Bild: swisstopo verlangt die Angabe. */}
      <span className="absolute bottom-2 right-3 text-[10px] text-muted-foreground">Luftbild © swisstopo</span>
      {text}
    </div>
  );
}

/** Die farbige Kachel vor einem Tafeltitel, wie "Hot buyers" in der Vorlage. */
const KACHEL = {
  heiss: 'bg-heiss text-white',
  akzent: 'bg-accent text-white',
  schwarz: 'bg-foreground text-background',
  hell: 'bg-secondary text-foreground',
} as const;

/**
 * Überschrift eines Abschnitts: optional mit Kachel, Untertitel, Zahl
 * und einer Handlung rechts ("Alle zeigen").
 */
export function Abschnitt({ titel, zahl, rechts, hinweis, children, symbol, kachel = 'hell', unter }: {
  titel: string; zahl?: number | string; rechts?: ReactNode; hinweis?: ReactNode; children: ReactNode;
  symbol?: ComponentType<{ className?: string }>; kachel?: keyof typeof KACHEL; unter?: string;
}) {
  const Symbol = symbol;
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {Symbol && (
          <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-[3px] ${KACHEL[kachel]}`}>
            <Symbol className="h-5 w-5" />
          </span>
        )}
        <div className="min-w-0">
          <h2 className="flex items-baseline gap-2 text-xl">
            {titel}
            {zahl != null && <span className="text-sm font-normal text-muted-foreground">{zahl}</span>}
          </h2>
          {unter && <p className="text-sm text-muted-foreground">{unter}</p>}
        </div>
        {rechts && <div className="ml-auto flex flex-wrap items-center gap-2">{rechts}</div>}
      </div>
      {/* Erklärungen stehen nicht mehr offen über jeder Tafel (Julian, 22.
          November: «überall Tipps ... ein bisschen Ruhe reinbringen»):
          wer wissen will, wie gezählt wird, tippt darauf. */}
      {hinweis && (
        <details className="group max-w-2xl text-sm text-muted-foreground">
          <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 underline-offset-2 hover:underline [&::-webkit-details-marker]:hidden">
            Wie gezählt <span aria-hidden className="transition-transform group-open:rotate-90">›</span>
          </summary>
          <p className="pb-1">{hinweis}</p>
        </details>
      )}
      {children}
    </section>
  );
}

export function Leer({ titel, children, aktion }: {
  titel: string; children?: ReactNode;
  /** Der nächste Schritt als Knopf (22. November): eine leere Seite soll sagen, was jetzt hilft. */
  aktion?: { text: string; onClick: () => void };
}) {
  return (
    <div className="rounded border bg-card p-8 text-center">
      <p className="font-medium">{titel}</p>
      {children && <p className="mt-1 text-sm text-muted-foreground">{children}</p>}
      {aktion && <button type="button" className={`${KNOPF} mt-4`} onClick={aktion.onClick}>{aktion.text}</button>}
    </div>
  );
}

/** Liste in einer weissen Tafel, Zeilen durch feine Linien getrennt. */
export const LISTE = 'divide-y rounded border bg-card';

/**
 * Knöpfe und Felder, 44 px hoch (Handy). Wie in der Vorlage fast
 * eckig: Haupthandlung schwarz ("Send Property"), Nebenhandlung weiss
 * mit feiner Linie ("Add buyer"), leise Handlung grau ("View all"),
 * Akzent blau ("Ask AI"). Beim Drücken gibt der Knopf leicht nach.
 */
const KNOPF_GRUND = 'inline-flex min-h-11 max-w-full items-center justify-center gap-2 rounded-[3px] px-4 py-1 text-center text-[15px] font-medium transition-[transform,background-color,opacity] duration-150 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40';
export const KNOPF = `${KNOPF_GRUND} border bg-card text-foreground hover:bg-secondary`;
export const KNOPF_HAUPT = `${KNOPF_GRUND} bg-primary text-primary-foreground hover:bg-primary/85`;
export const KNOPF_AKZENT = `${KNOPF_GRUND} bg-accent text-accent-foreground hover:bg-accent/90`;
export const KNOPF_LEISE = `${KNOPF_GRUND} bg-secondary text-foreground hover:bg-foreground/10`;
export const FELD = 'h-11 min-w-0 rounded-[3px] border border-input bg-card px-3.5 text-base md:text-[15px] placeholder:text-muted-foreground focus:border-foreground focus:outline-none';

/**
 * Reiter wie "All 9 | Hot | Active | New" in der Vorlage: eine Leiste,
 * der gewählte dunkel gefüllt, die Zahl in einem Kästchen daneben.
 * Bricht um, statt verdeckt zu rollen (Regel 3.3 in docs/roter-faden.md):
 * auf 390 px lag sonst die Hälfte der Reiter unsichtbar hinter dem Rand
 * («Reiter prüfen», 18. Dezember: Auswerten 1038 px zu breit).
 */
export function Reiter<T extends string>({ wahl, setWahl, optionen }: {
  wahl: T; setWahl: (w: T) => void; optionen: { wert: T; titel: string; zahl?: number }[];
}) {
  // Kein sichtbarer Scrollbalken: unter der Leiste wirkte er wie ein
  // Fremdkörper (Julian: "hässlich"). Dass es weitergeht, zeigt statt
  // dessen ein weiches Ausblenden an genau dem Rand, hinter dem noch
  // Reiter liegen -- und nur dort.
  const huelle = useRef<HTMLDivElement>(null);
  const [rand, setRand] = useState({ links: false, rechts: false });
  useEffect(() => {
    const el = huelle.current;
    if (!el) return;
    const messen = () => setRand({
      links: el.scrollLeft > 2,
      rechts: el.scrollLeft + el.clientWidth < el.scrollWidth - 2,
    });
    messen();
    el.addEventListener('scroll', messen, { passive: true });
    const ro = new ResizeObserver(messen);
    ro.observe(el);
    return () => { el.removeEventListener('scroll', messen); ro.disconnect(); };
  }, []);
  // Der gewählte Reiter soll nie halb hinter dem Rand stehen. Nur die
  // Leiste selbst wird verschoben, nicht die Seite -- scrollIntoView
  // würde beim Laden die ganze Seite zur Leiste springen lassen.
  useEffect(() => {
    const h = huelle.current;
    const el = h?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!h || !el) return;
    const links = el.offsetLeft - 16, rechts = el.offsetLeft + el.offsetWidth + 16 - h.clientWidth;
    if (h.scrollLeft > links) h.scrollTo({ left: links, behavior: 'smooth' });
    else if (h.scrollLeft < rechts) h.scrollTo({ left: rechts, behavior: 'smooth' });
  }, [wahl]);
  const maske = rand.links || rand.rechts
    ? `linear-gradient(to right, ${rand.links ? 'transparent, #000 40px' : '#000'}, ${rand.rechts ? '#000 calc(100% - 40px), transparent' : '#000'})`
    : undefined;
  return (
    <div ref={huelle} className="relative max-w-full"
         style={{ maskImage: maske, WebkitMaskImage: maske }}>
      <div className="inline-flex max-w-full flex-wrap rounded-[3px] border bg-card p-1" role="tablist">
        {optionen.map(o => {
          const an = o.wert === wahl;
          return (
            <button key={o.wert} type="button" role="tab" aria-selected={an} onClick={() => setWahl(o.wert)}
                    className={`inline-flex h-11 items-center gap-2 rounded-[2px] px-4 text-[15px] transition-colors ${an ? 'bg-[#1E2433] text-white' : 'text-foreground/80 hover:text-foreground'}`}>
              {o.titel}
              {o.zahl != null && (
                <span className={`min-w-6 rounded-[2px] border px-1.5 text-xs leading-5 ${an ? 'border-white/30' : 'border-border text-muted-foreground'}`}>{o.zahl}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Kleine Marke: "+12 %" (lila), "+3 heute" (rosa), "3 Wochen" (minze), "Heiss" (voll orange). */
const MARKE = {
  lila: 'bg-accent/10 text-accent',
  rosa: 'bg-destructive/10 text-destructive',
  minze: 'bg-gruen/10 text-gruen',
  grau: 'bg-secondary text-muted-foreground',
  heiss: 'bg-heiss text-white',
  gruen: 'bg-gruen text-white uppercase tracking-wide',
  violett: 'bg-violett/10 text-violett',
} as const;
export function Marke({ art = 'grau', children }: { art?: keyof typeof MARKE; children: ReactNode }) {
  return <span className={`inline-flex min-h-6 max-w-full items-center gap-1 rounded-[2px] px-2 py-0.5 text-xs font-medium ${MARKE[art]}`}>{children}</span>;
}

/**
 * Der Strichbalken der Vorlage ("Match 94 %"): dreissig senkrechte
 * Striche, so viele gefüllt, wie der Anteil sagt. Liest sich auf einen
 * Blick und braucht keine Achse.
 */
export function Strichbalken({ anteil, farbe = 'heiss', titel }: { anteil: number; farbe?: 'heiss' | 'akzent' | 'gruen'; titel?: string }) {
  const n = 30;
  const a = Math.max(0, Math.min(1, anteil));
  const voll = Math.round(a * n);
  const f = farbe === 'heiss' ? 'bg-heiss' : farbe === 'akzent' ? 'bg-accent' : 'bg-gruen';
  return (
    <span className="block w-full min-w-[120px]">
      {titel && (
        <span className="mb-1 flex justify-between text-[11px] text-muted-foreground">
          <span>{titel}</span><span>{Math.round(a * 100)}%</span>
        </span>
      )}
      <span className="flex h-4 gap-[2px]" role="img" aria-label={`${Math.round(a * 100)} Prozent`}>
        {Array.from({ length: n }, (_, i) => (
          // Die Striche füllen sich nacheinander von links (DESIGN.md, Bewegung).
          <span key={i} style={i < voll ? { animationDelay: `${120 + i * 22}ms` } : undefined}
                className={`h-full flex-1 origin-bottom rounded-[1px] ${i < voll ? `${f} motion-safe:animate-strich` : 'bg-foreground/10'}`} />
        ))}
      </span>
    </span>
  );
}

/**
 * Die Kennzahlenleiste der Vorlage: eine weisse Tafel, Spalten durch
 * feine Linien getrennt, je Titel, grosse Zahl und eine Marke. Ein Tipp
 * führt dorthin, wo man die Zahl abarbeitet.
 */
/** Spalten der Kennzahlenleiste je Zahl der Werte, als feste Klassen (Tailwind findet nur ausgeschriebene). */
const KENNZAHL_SPALTEN: Record<number, string> = {
  1: 'lg:grid-cols-1 print:grid-cols-1', 2: 'lg:grid-cols-2 print:grid-cols-2', 3: 'lg:grid-cols-3 print:grid-cols-3', 4: 'lg:grid-cols-4 print:grid-cols-4',
};

export function Kennzahlen({ werte }: { werte: { titel: string; wert: string; marke?: ReactNode; onClick?: () => void; an?: boolean }[] }) {
  return (
    <div className={`grid grid-cols-2 overflow-hidden rounded border bg-card ${KENNZAHL_SPALTEN[Math.min(4, Math.max(1, werte.length))]} ${AUF}`} style={verz(1)} data-kennzahlen={werte.length}>
      {werte.map((w, i) => {
        // Eine Leiste, Spalten durch Linien getrennt (DESIGN.md): auf dem breiten Schirm und im Druck alle Zahlen in einer
        // Reihe. Vorher stand im Druck bei drei Zahlen ein Raster aus Kästen mit leerem Feld (Julians PDF von Lachen).
        // Auf dem Handy zwei Spalten; eine ungerade letzte Zahl geht über beide.
        const n = Math.min(4, werte.length);
        const linie = `${i % 2 === 1 ? 'border-l' : ''} ${i >= 2 ? 'border-t lg:border-t-0 print:border-t-0' : ''} ${i % n !== 0 ? 'lg:border-l print:border-l' : 'lg:border-l-0 print:border-l-0'} ${i === werte.length - 1 && i % 2 === 0 ? 'col-span-2 lg:col-span-1 print:col-span-1' : ''}`;
        const inhalt = (
          <>
            <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
              {w.titel}
            </span>
            <span className="mt-2 flex flex-wrap items-center gap-2">
              <span className="text-[30px] font-normal leading-none tracking-tight sm:text-[34px]"><Hochzaehlen text={w.wert} /></span>
              {w.marke}
            </span>
          </>
        );
        return w.onClick
          ? <button key={w.titel} type="button" onClick={w.onClick} aria-pressed={w.an ?? undefined} className={`block p-5 text-left transition-colors hover:bg-secondary/60 ${w.an ? 'bg-secondary/60' : ''} ${linie}`}>{inhalt}</button>
          : <div key={w.titel} className={`p-5 ${linie}`}>{inhalt}</div>;
      })}
    </div>
  );
}

// ------------------------------------------------------------- Bewegung

/** Gestaffeltes Aufsteigen: Klasse und Verzögerung je Stufe (0, 1, 2 ...). */
export const AUF = 'motion-safe:animate-aufsteigen';
export const verz = (stufe: number): CSSProperties => ({ animationDelay: `${stufe * 90}ms` });

/**
 * Eine Zahl, die beim ersten Erscheinen von 0 hochzählt (0.7 s). Text,
 * der keine reine Zahl ist ("2.8 Mrd", "–"), bleibt wie er ist. Wer im
 * System "weniger Bewegung" eingestellt hat, sieht sofort den Endwert.
 */
export function Hochzaehlen({ text }: { text: string }) {
  const ziel = /^[\d']+$/.test(text) ? Number(text.replace(/'/g, '')) : null;
  const [jetzt, setJetzt] = useState(ziel ?? 0);
  const fertig = useRef(false);
  useEffect(() => {
    if (ziel == null) return;
    // Spätere Änderungen (neu geladen) ohne Zählen übernehmen.
    if (fertig.current) { setJetzt(ziel); return; }
    fertig.current = true;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || ziel < 2) { setJetzt(ziel); return; }
    const start = performance.now();
    let f = 0;
    const schritt = (t: number) => {
      const a = Math.min(1, (t - start) / 700);
      setJetzt(Math.round(ziel * (1 - Math.pow(1 - a, 3))));
      if (a < 1) f = requestAnimationFrame(schritt);
    };
    setJetzt(0);
    f = requestAnimationFrame(schritt);
    return () => cancelAnimationFrame(f);
  }, [ziel]);
  if (ziel == null) return <>{text}</>;
  return <>{(fertig.current ? jetzt : ziel).toLocaleString('de-CH')}</>;
}

// --------------------------------------------------------- Seitenaufbau

/**
 * Der Aufbau jeder Seite, wie das Cockpit (DESIGN.md, "Seitenaufbau"):
 *
 *   1. Luftbild hinter dem ganzen oberen Bereich, nach links und unten
 *      in die Seitenfarbe auslaufend; davor kleiner Überzeiler und ein
 *      grosser Satz.
 *   2. Kennzahlenleiste (vier Spalten, auf dem Handy 2 × 2).
 *   3. Hauptspalte mit Tafeln; rechts eine eigene Tafel mit Handlungen
 *      und Karten (ab 1280 px), auf dem Handy die Handlungen direkt
 *      unter den Kennzahlen und die Seitentafel am Schluss.
 *
 * Alles steigt gestaffelt auf; das Bild zoomt langsam auf.
 */
export function Seite({ bild, buehne, ueber, titel, unter, kennzahlen, aktionen, seite, children }: {
  bild: string; ueber?: ReactNode; titel: string; unter?: ReactNode;
  /**
   * Das Luftbild als Bühne steht nur im Cockpit (22. November, Julian: «was
   * muss weg»): auf den Arbeitsseiten kostete es auf dem iPhone 170 bis
   * 300 px, bevor etwas Brauchbares kam. Dort beginnt die Seite mit Titel
   * und Zahl.
   */
  buehne?: boolean;
  kennzahlen?: Parameters<typeof Kennzahlen>[0]['werte'];
  aktionen?: ReactNode; seite?: ReactNode; children: ReactNode;
}) {
  return (
    <div className="relative mx-auto max-w-[1400px] space-y-6">
      {buehne && (
        <div aria-hidden className="pointer-events-none absolute -left-4 -right-4 -top-6 h-[300px] overflow-hidden sm:-left-10 sm:-right-10 sm:-top-4 sm:h-[480px]">
          <img src={bild} alt="" className="absolute inset-0 h-full w-full object-cover motion-safe:animate-luftbild" />
          <div className="absolute inset-0 bg-gradient-to-r from-background via-background/85 to-background/0 sm:via-background/60" />
          <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-background to-background/0" />
          <span className="absolute bottom-2 right-4 text-[10px] text-muted-foreground">Luftbild © swisstopo</span>
        </div>
      )}
      <div className={`relative grid grid-cols-1 gap-6 ${seite ? 'xl:grid-cols-[minmax(0,1fr)_380px]' : ''}`}>
        <div className="min-w-0 space-y-6">
          <div className={`flex items-start ${buehne ? 'min-h-[170px] pt-2 sm:min-h-[300px] sm:pt-8' : 'pt-1 sm:pt-4'} ${AUF}`}>
            <Kopf gross={buehne} ueber={ueber} titel={titel}>{unter}</Kopf>
          </div>
          {kennzahlen && <Kennzahlen werte={kennzahlen} />}
          {aktionen && <div className={`flex gap-2 ${seite ? 'xl:hidden' : ''} [&>*]:min-w-0 [&>*]:flex-1 sm:[&>*]:flex-none ${AUF}`} style={verz(2)}>{aktionen}</div>}
          <div className={`space-y-6 ${AUF}`} style={verz(2)}>{children}</div>
        </div>
        {seite && (
          <aside className={`min-w-0 space-y-4 rounded border bg-card p-4 ${AUF}`} style={verz(3)}>
            {aktionen && <div className="hidden gap-2 xl:flex [&>*]:min-w-0 [&>*]:flex-1">{aktionen}</div>}
            {seite}
          </aside>
        )}
      </div>
    </div>
  );
}

/**
 * Karten untereinander. Bis zum 18. Dezember wurden sie auf dem Handy
 * waagrecht durchgewischt; «Reiter prüfen» fand im Cockpit 497 px hinter
 * dem Rand. Auf dem Handy gilt die Liste (Regel 3.2), nicht das Wischen.
 */
export function Karussell({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 [&>*]:min-w-0">
      {children}
    </div>
  );
}

// ---------------------------------------------------------------- Weg

/**
 * Der rote Faden (Julian, 22. November: «ein klarer Weg, der genau diesen
 * Weg zeigt, wo man durch muss»): die Schritte vom Lead zum Angebot in
 * ihrer Reihenfolge, je mit der Zahl, die dort wartet. Der erste Schritt,
 * an dem etwas liegt, ist «als Nächstes» schwarz hervorgehoben; ein Tipp
 * führt hin. Auf dem Handy untereinander wie eine Liste, am Computer
 * nebeneinander.
 */
export function Weg({ schritte }: { schritte: { titel: string; unter: string; zahl: number | null; dringend?: boolean; onClick: () => void }[] }) {
  const naechster = schritte.findIndex(s => (s.zahl ?? 0) > 0);
  return (
    <ol className={`grid grid-cols-1 overflow-hidden rounded border bg-card lg:grid-cols-4 ${AUF}`} style={verz(1)} aria-label="Der Weg vom Lead zum Angebot">
      {schritte.map((s, i) => {
        const jetzt = i === naechster;
        return (
          <li key={s.titel} className={`${i ? 'border-t lg:border-l lg:border-t-0' : ''}`}>
            <button type="button" onClick={s.onClick} aria-current={jetzt ? 'step' : undefined}
                    className={`flex h-full min-h-16 w-full items-center gap-4 px-4 py-3 text-left transition-colors lg:flex-col lg:items-start lg:gap-2 lg:p-5 ${jetzt ? 'bg-foreground text-background' : 'hover:bg-secondary/60'}`}>
              <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full border text-sm ${jetzt ? 'border-background/40' : 'text-muted-foreground'}`}>{i + 1}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{s.titel}</span>
                <span className={`block truncate text-sm ${jetzt ? 'opacity-70' : 'text-muted-foreground'}`}>{jetzt ? 'Als Nächstes · ' : ''}{s.unter}</span>
              </span>
              <span className={`shrink-0 text-[28px] leading-none tracking-tight tabular-nums ${s.dringend && !jetzt ? 'text-heiss' : ''}`}>{s.zahl == null ? '–' : <Hochzaehlen text={String(s.zahl)} />}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * Filter einer Liste (22. November, Julian: «mach die anderen Seiten auch so
 * ruhig»): auf dem Handy hinter einem Knopf «Filter» mit der Zahl der
 * gesetzten, am Computer offen in einer Reihe. Die Liste rückt so auf dem
 * iPhone nach oben, statt unter fünf Auswahlfeldern zu verschwinden.
 */
export function Filterleiste({ aktiv = 0, children }: { aktiv?: number; children: ReactNode }) {
  const [auf, setAuf] = useState(false);
  return (
    <div className="space-y-2">
      <button type="button" aria-expanded={auf} onClick={() => setAuf(!auf)}
              className={`${KNOPF} w-full justify-between sm:hidden`}>
        <span>Filter{aktiv ? ` · ${aktiv} gesetzt` : ''}</span>
        <span aria-hidden className={`transition-transform ${auf ? 'rotate-90' : ''}`}>›</span>
      </button>
      <div className={`${auf ? 'flex' : 'hidden'} flex-col gap-2 sm:flex sm:flex-row sm:flex-wrap sm:items-center [&>*]:w-full sm:[&>*]:w-auto`}>{children}</div>
    </div>
  );
}
