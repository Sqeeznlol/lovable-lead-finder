import { BaugesucheUmkreis } from '@/components/calc/BaugesucheUmkreis';
import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { Marke } from '@/components/rahmen';
import { chf, m2, type Art, type Gebaeude } from '@/lib/machbarkeit';
import { parzellenText, type Bewertung, type CalcAnnahmen, type ErloesQuelle } from '@/lib/calc';
import { betrag } from '@/lib/calc-ablauf';
import type { Adresse } from '@/lib/calc-daten';
import { projektSatz, type Projekt } from '@/lib/bauprojekt';
import { luftbildLv95 } from '@/lib/luftbild';
import { KNOPF, LISTE } from '@/components/rahmen';
import { FENSTER } from '@/lib/fenster';

/**
 * Was CALC YOU LATER zu einer Adresse zeigt: ein Satz mit dem Preis, die
 * Eckwerte in der Reihenfolge der Idee (Fläche, HNF, Kubatur, Baukosten,
 * Erlös, Gewinn, Landwert), die zwei Bewertungen nebeneinander, Chancen
 * und Risiken, und zuunterst die Herkunft jeder Zahl.
 *
 * Dieselbe Ansicht für die laufende Rechnung und für die gespeicherte
 * Momentaufnahme: wer prüft, sieht genau, was eingereicht wurde.
 */
const de = (n: number, stellen = 0) => n.toLocaleString('de-CH', { maximumFractionDigits: stellen, minimumFractionDigits: stellen });
const ART: Record<Art, string> = { amtlich: 'amtlich', berechnet: 'berechnet', annahme: 'Annahme' };
const ETIKETT = 'text-[11px] uppercase tracking-wide text-muted-foreground';
const QUELLE: Record<ErloesQuelle['art'], string> = { annahme: 'Annahme', amtlich: 'amtlich', berechnet: 'berechnet', angabe: 'Angabe Julian', hand: 'von Hand', inserate: 'aus Inseraten', land: 'aus dem Landpreis' };
/** Ein Betrag mit Vorzeichen, wie man es liest: «− CHF 473'000» statt «CHF -473'000». */
const mitZeichen = (x: number) => (x < 0 ? `− ${chf(-x)}` : chf(x));

/** Der Ort, um den es geht: Luftbild, Adresse und was die Register dazu sagen. */
export function Objektkopf({ adresse, parzelleNr, flaeche, zone, eigentuemer, gebaeude, projekt, rechts }: {
  adresse: Adresse; parzelleNr: string | null; flaeche: number | null; zone: string | null; eigentuemer: string | null;
  gebaeude: Gebaeude[];
  /** Was das Register als Projekt führt: «kein Gebäude» wäre daneben falsch (2. Dezember, Parzelle 6425 in Kloten). */
  projekt?: Projekt | null; rechts?: ReactNode;
}) {
  const haupt = [...gebaeude].sort((a, b) => (b.grundflaeche ?? 0) - (a.grundflaeche ?? 0))[0];
  const wohnungen = gebaeude.reduce((s, g) => s + (g.wohnungen ?? 0), 0);
  const bestand = haupt ? [
    gebaeude.length === 1 ? '1 Gebäude' : `${gebaeude.length} Gebäude`,
    haupt.baujahr ? `Baujahr ${haupt.baujahr}` : null,
    haupt.geschosse ? `${haupt.geschosse} Geschosse` : null,
    haupt.grundflaeche ? `${m2(haupt.grundflaeche)} Grundfläche` : null,
    wohnungen ? `${wohnungen} ${wohnungen === 1 ? 'Wohnung' : 'Wohnungen'}` : null,
  ].filter(Boolean).join(' · ') : null;
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-[220px_minmax(0,1fr)]">
      <span className="relative block aspect-video w-full overflow-hidden rounded-[3px] bg-secondary print:hidden">
        <img src={luftbildLv95(adresse.e, adresse.n, 160, 640)} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
        <span className="absolute bottom-1 right-2 text-[10px] text-white/90">© swisstopo</span>
      </span>
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h2 className="min-w-0 text-xl">{adresse.strasse}</h2>
          {rechts}
        </div>
        <p className="text-sm text-muted-foreground">
          {[[adresse.plz, adresse.ort].filter(Boolean).join(' '), parzelleNr ? `Parzelle ${parzelleNr}` : null, flaeche ? m2(flaeche) : null].filter(Boolean).join(' · ')}
        </p>
        <p className="text-sm">{zone ?? 'Zone nicht bekannt'}</p>
        <p className="text-sm text-muted-foreground">{bestand ?? (projekt ? `Kein bestehendes Gebäude. ${projektSatz(projekt)} (Gebäuderegister)` : 'Kein bestehendes Gebäude im Register')}</p>
        {eigentuemer && <p className="text-sm text-muted-foreground">Eigentümer im Bestand: {eigentuemer}</p>}
      </div>
    </div>
  );
}

function Zeile({ titel, wert, minus }: { titel: string; wert: string; minus?: boolean }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted-foreground">{titel}</dt>
      <dd className="whitespace-nowrap tabular-nums">{minus ? '− ' : ''}{wert}</dd>
    </div>
  );
}

/** Ein Balken für einen Anteil: eine Linie, die sich füllt. Dünn, damit er die Zahl stützt und nicht ersetzt. */
function Balken({ anteil, bis, stark }: { anteil: number; bis?: number; stark?: boolean }) {
  const p = (x: number) => `${Math.max(0, Math.min(1, x)) * 100}%`;
  return (
    <span className="relative block h-1.5 w-full overflow-hidden rounded-[1px] bg-foreground/10" aria-hidden>
      {bis != null
        // Eine Spanne (was Projekte erreicht haben): von bis, nicht von null.
        ? <span className="absolute inset-y-0 bg-accent/50" style={{ left: p(anteil), width: p(bis - anteil) }} />
        : <span className={`absolute inset-y-0 left-0 ${stark ? 'bg-foreground' : 'bg-foreground/35'}`} style={{ width: p(anteil) }} />}
    </span>
  );
}

const TAFEL = 'rounded-[3px] border bg-card p-4';
const AUFKLAPPEN = 'flex min-h-11 cursor-pointer select-none list-none items-center justify-between gap-3 px-4 text-sm font-medium [&::-webkit-details-marker]:hidden';
const PFEIL = <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />;
const WEG_TITEL = { neubau: 'Neubau zum Verkaufen', miete: 'Neubau zum Vermieten', bestand: 'Bestand' } as const;
type Weg = keyof typeof WEG_TITEL;
const WEG_KURZ: Record<Weg, string> = { neubau: 'Verkaufen', miete: 'Vermieten', bestand: 'Bestand' };

/**
 * onErloes, onAngebot: nur in der laufenden Rechnung. Dann lässt sich ein am
 * Markt gemessener Erlös mit einem Tipp übernehmen und ein Nachbar ins selbe
 * Angebot nehmen; in der eingereichten Kalkulation steht beides nur da.
 *
 * Der Aufbau (2. Dezember, Julian: «studiere auch das Design mit den
 * Auflistungen, was macht Sinn und was nicht»):
 *
 *   1. Der Satz mit dem Preis.
 *   2. Vier Kennzahlen, die für jeden Weg gelten: Land, Nutzfläche, Kubatur, Wohnungen.
 *   3. Die drei Wege, der höchste zuerst, jeder mit seinem Ergebnis und dem Weg dahin.
 *      Baukosten, Erlös, Gewinn und Landwert standen vorher zweimal da (als Kachel
 *      immer aus dem Verkaufen, auch wenn das Vermieten den Preis bestimmte, und in
 *      der Tafel des Wegs); jetzt steht jede Zahl einmal, bei ihrem Weg.
 *   4. Welche Parzelle zu welchem Preis, wenn Nachbarn dazugehören.
 *   5. Die Bauordnung: was gelesen ist, welcher Bonus gerechnet ist, was sie zulässt.
 *   6. Chancen und Risiken; aufklappbar die Herleitung des Verkaufspreises und die Herkunft.
 */
export function Ergebnis({ b, annahmen, onErloes, onAngebot, ort, unterSatz }: {
  b: Bewertung; annahmen: CalcAnnahmen; onErloes?: (erloes: number, quelle: ErloesQuelle) => void;
  /** Was direkt unter den Satz mit dem Preis gehört: im Entwurf «Für das Angebot» und «Zur Prüfung einreichen» (roter Faden, Paket 5). */
  unterSatz?: ReactNode;
  onAngebot?: (egrid: string, an: boolean) => void;
  /** Wo die Adresse liegt: dann stehen unter den Chancen die Baugesuche im Umkreis selbst, nicht nur ihre Zahl. */
  ort?: { punkt: [number, number] | null; kanton: string | null } | null;
}) {
  // Gehört ein Nachbar dazu, zeigt die ganze Rechnung das gemeinsame Projekt (2. Dezember, Julian:
  // «wenn ich das anwähle, muss die gesamte CALC dann wieder stimmen»), ob es mehr bringt oder nicht.
  // Ein Entwurf von vor dem 2. Dezember kennt das gemeinsame Projekt nicht: er zeigt die eine Parzelle wie bisher.
  const gesamt = b.zusammen?.gesamt ?? null;
  const z = gesamt ? b.zusammen : null;
  const g = gesamt ?? b;
  const n = g.neubau, m = g.neubauMiete, h = g.bestand, s = g.studie;
  const nachbarn = z ? parzellenText(z.teile) : '';
  const imAngebot = (z?.parzellen ?? []).filter(p => p.angebot);
  // Worauf der Arealbonus nicht liegt, sagt die Rechnung (zusammen.bonusNicht): so gehört der Satz zur Zahl, auch in
  // einer gespeicherten Kalkulation. Ein Entwurf von vor dem 2. Dezember kennt das Feld nicht: dort lag der Bonus auf
  // der ganzen Summe, auch auf Zahlen eines Projekts, also ohne Zusatz.
  const bonusNicht = z?.bonusNicht ?? null;
  // Bestimmt der Bestand den Preis, zeigen die Kennzahlen das Haus, nicht den Neubau (15. Dezember, Julian zur
  // Langstrasse 191: «kann nicht sein, dass Hauptnutzfläche 75 m² ist, weil es ja vier Wohnungen hat»; oben standen
  // 75 m² und «rund 0 Wohnungen» aus einem Neubau zwischen Grenzabständen, darunter der Bestand mit 354 m²).
  const eckBestand: [string, string, string][] | null = g.massgebend === 'bestand' && h && !z ? [
    ['Grundstück', m2(s.flaeche), 'laut Amtlicher Vermessung'],
    [(h.wohnungen ?? 0) <= 2 ? 'Wohnfläche heute' : 'Vermietbare Fläche heute', m2(h.flaeche ?? 0), h.flaecheArt === 'gemischt' && h.flaecheWohnungen != null
      ? `${m2(h.flaecheWohnungen)} Wohnungen laut Register, dazu Gewerbe` : h.flaecheArt === 'register' ? 'Wohnungen laut Gebäuderegister' : h.flaecheArt === 'hand' ? 'von Hand' : 'aus dem Fussabdruck'],
    ['Geschossfläche heute', m2(s.gfBestand ?? 0), 'Grundfläche × Geschosse, Gebäuderegister'],
    ['Wohnungen', de(h.wohnungen ?? 0), 'laut Gebäuderegister'],
  ] : null;
  const eck: [string, string, string][] = eckBestand ?? (n ? [
    ['Grundstück', m2(s.flaeche), z ? `${z.teile.length + 1} Parzellen zusammen` : 'laut Amtlicher Vermessung'],
    z ? ['Mögliche Hauptnutzfläche', m2(n.hnf), z.projektHand ? `laut Projekt, von Hand; ${b.neubau?.projekt || b.neubau?.projektHand || z.teile.some(t => t.fest) ? 'die Parzellen einzeln ergäben zusammen' : 'die Formel ergäbe'} ${m2(z.hnfOhneBonus)}` : `Summe der Parzellen${z.bonus > 0 ? `, +${Math.round(z.bonus * 100)} % Arealüberbauung${bonusNicht ? `, ${bonusNicht}` : ''}` : ''}`]
      : n.projektHand ? ['Nutzfläche laut Projekt', m2(n.hnf), `von Hand${n.hnfFormel > 0 ? `; die Formel ergäbe ${m2(n.hnfFormel)}` : ''}`]
      : n.projekt ? ['Bewilligte Wohnfläche', m2(n.hnf), `Gebäuderegister; die Formel ergäbe ${m2(n.hnfFormel)}`]
      : ['Mögliche Hauptnutzfläche', m2(n.hnf), `${n.hnfText?.startsWith('Praxisformel') ? 'Praxisformel, ' : ''}${m2(n.gf)} Geschossfläche`],
    ['Kubatur', `${de(Math.round(n.kubatur))} m³`, 'über Boden'],
    n.projekt ? ['Wohnungen', de(n.wohnungen), 'laut Projekt'] : ['Wohnungen', `rund ${de(n.wohnungen)}`, `je ${de(annahmen.wohnungM2)} m²`],
  ] : []);

  // Die drei Wege, der höchste zuerst: so steht oben, was den Preis bestimmt.
  const wert: Record<Weg, number | null> = { neubau: n?.landwert ?? null, miete: m?.landwert ?? null, bestand: h?.wert ?? null };
  const wege = (['neubau', 'miete', 'bestand'] as Weg[]).sort((x, y) => (wert[y] ?? -Infinity) - (wert[x] ?? -Infinity));
  const hoechster = Math.max(0, ...wege.map(w => wert[w] ?? 0));
  const markt = b.landMarkt?.jeM2 ?? null;
  /** Unter dem Landwert: je m² Grundstück, daneben was bezahlt wird, und je m² Nutzfläche. */
  const jeM2 = (landwert: number, hnf: number) => (landwert <= 0 ? null : [
    s.flaeche > 0 ? `CHF ${de(Math.round(landwert / s.flaeche / 10) * 10)} je m² Grundstück` : null,
    hnf > 0 ? `CHF ${de(Math.round(landwert / hnf / 10) * 10)} je m² Nutzfläche` : null,
  ].filter(Boolean).join(' · '));
  // Roter Faden, Paket 6: nur der Weg, der den Preis bestimmt, steht offen. Die anderen stehen in einer Zeile mit
  // ihrem Wert und lassen sich aufklappen; aufgeklappt steht ihr Wert nicht noch einmal (er steht in der Zeile).
  const offen: Weg = g.massgebend && wert[g.massgebend] != null ? g.massgebend : wege[0];
  const kopf = (w: Weg, etikett: string, unter: string | null) => (
    <>
      <p className="flex items-center justify-between gap-2 font-medium">{WEG_TITEL[w]} {g.massgebend === w && <Marke art="lila">massgebend</Marke>}</p>
      {wert[w] != null && (
        <div className="mt-3 space-y-1.5">
          <p className={ETIKETT}>{etikett}</p>
          {w === offen && <p className="text-[26px] leading-none tracking-tight tabular-nums">{mitZeichen(wert[w]!)}</p>}
          <Balken anteil={hoechster > 0 ? Math.max(0, wert[w]!) / hoechster : 0} stark={g.massgebend === w} />
          {/* Werte je m² nur aufgeklappt: offen stünden sie neben jeder Zahl und lenkten vom Preis ab. */}
          {unter && (w === offen ? (
            <details className="group">
              <summary className="flex min-h-11 cursor-pointer select-none list-none items-center gap-2 text-xs text-muted-foreground [&::-webkit-details-marker]:hidden">Je m² {PFEIL}</summary>
              <p className="text-xs text-muted-foreground">{unter}</p>
            </details>
          ) : <p className="text-xs text-muted-foreground">{unter}</p>)}
        </div>
      )}
    </>
  );
  const tafel: Record<Weg, ReactNode> = {
    neubau: (
      <div key="neubau" className={TAFEL}>
        {kopf('neubau', 'Bleibt für das Land', n ? jeM2(n.landwert, n.hnf) : null)}
        {n ? (
          <dl className="mt-3 space-y-1.5 border-t pt-3 text-sm">
            <Zeile titel={`Verkaufserlös, CHF ${de(annahmen.erloes)} je m²`} wert={chf(n.erloes)} />
            <Zeile titel={`Baukosten, CHF ${de(n.baukostenJeM2)} je m²`} wert={chf(n.baukosten)} minus />
            {n.abbruch > 0 && <Zeile titel="Abbruch" wert={chf(n.abbruch)} minus />}
            <Zeile titel={`Gewinn, ${de(annahmen.marge * 100)} % des Erlöses`} wert={chf(n.gewinn)} minus />
          </dl>
        ) : <p className="mt-3 text-sm text-muted-foreground">Nicht rechenbar: {s.grund}</p>}
        {n && <p className="mt-2 text-xs text-muted-foreground">Verkaufspreis: {QUELLE[b.erloesQuelle.art]}.</p>}
      </div>
    ),
    miete: (
      <div key="miete" className={TAFEL}>
        {kopf('miete', 'Bleibt für das Land', m ? jeM2(m.landwert, m.hnf) : null)}
        {m ? (
          <>
            <dl className="mt-3 space-y-1.5 border-t pt-3 text-sm">
              <Zeile titel={`Mietertrag im Jahr, CHF ${de(Math.round(m.miete * 12))} je m²`} wert={chf(m.ertrag)} />
              <Zeile titel={`Wert beim Anleger, ${de((m.rendite ?? annahmen.rendite) * 100, 1)} % Rendite`} wert={chf(m.wert)} />
              <Zeile titel={`Baukosten, CHF ${de(m.baukostenJeM2)} je m²`} wert={chf(m.baukosten)} minus />
              {m.abbruch > 0 && <Zeile titel="Abbruch" wert={chf(m.abbruch)} minus />}
              <Zeile titel={m.gewinnJeM2 ? `Gewinn, CHF ${de(m.gewinnJeM2)} je m²` : `Gewinn, ${de(annahmen.marge * 100)} % des Werts`} wert={chf(m.gewinn)} minus />
            </dl>
            <p className="mt-2 text-xs text-muted-foreground">Miete: {m.mieteQuelle}.</p>
          </>
        ) : <p className="mt-3 text-sm text-muted-foreground">Nicht rechenbar: {s.grund ?? 'keine Miete bekannt.'}</p>}
      </div>
    ),
    bestand: (
      <div key="bestand" className={TAFEL}>
        {kopf('bestand', h?.haeuser ? `Wert der ${h.haeuser} Häuser` : 'Wert des Hauses', h?.haeuser ? 'je Haus der höchste Wert' : h?.wertArt === 'liegenschaft' ? 'wie ganze Liegenschaften hier gehandelt werden' : h?.wertArt === 'vergleich' ? `zum Preis der Einfamilienhäuser in ${h.vergleichOrt}` : h?.wertArt === 'flaeche' ? 'nach seiner Fläche, mehr als die Mieten hergeben' : h ? 'mit den heutigen Mieten' : null)}
        {h ? (
          <>
            <dl className="mt-3 space-y-1.5 border-t pt-3 text-sm">
              {h.wohnungen != null && <Zeile titel="Wohnungen" wert={de(h.wohnungen)} />}
              {h.flaeche != null && <Zeile titel={h.haeuser ? 'Vermietbare Fläche aller Häuser' : h.flaecheArt === 'hand' ? 'Vermietbare Fläche laut Eingabe' : h.flaecheArt === 'register' ? 'Wohnfläche laut Gebäuderegister'
                : h.flaecheArt === 'gemischt' ? 'Vermietbare Fläche aus dem Fussabdruck (Haus mit Gewerbe)' : 'Vermietbare Fläche aus dem Fussabdruck'} wert={m2(h.flaeche)} />}
              {h.flaecheArt === 'gemischt' && h.flaecheWohnungen != null && <Zeile titel="davon Wohnungen laut Gebäuderegister" wert={m2(h.flaecheWohnungen)} />}
              {h.mieteHeute != null && <Zeile titel="Miete je m² und Monat" wert={`CHF ${de(h.mieteHeute, 2)}`} />}
              <Zeile titel="Mietertrag im Jahr" wert={chf(h.ertragHeute)} />
              {/* Der Wert steht oben: hier der Weg dahin, und der andere Wert nur als Vergleich (sonst stünde er zweimal da). */}
              {h.wertArt === 'liegenschaft' && h.wertLiegenschaft != null && h.liegenschaftJeM2 != null ? (
                <>
                  <Zeile titel={`Ganze Liegenschaften, ${m2(s.flaeche)} Grundstück zu CHF ${de(h.liegenschaftJeM2)} je m²`} wert={chf(h.wertLiegenschaft)} />
                  <Zeile titel={`Zum Vergleich mit den Mieten, ${de(annahmen.rendite * 100, 1)} % Rendite`} wert={chf(h.wertMiete)} />
                  {h.wertFlaeche != null && h.jeM2 != null && <Zeile titel={`Zum Vergleich nach Fläche, CHF ${de(h.jeM2)} je m²`} wert={chf(h.wertFlaeche)} />}
                </>
              ) : h.wertArt === 'vergleich' && h.wertVergleich != null ? (
                <>
                  <Zeile titel={`Einfamilienhäuser in ${h.vergleichOrt}, Median, amtlich`} wert={chf(h.wertVergleich)} />
                  <Zeile titel={`Zum Vergleich mit den Mieten, ${de(annahmen.rendite * 100, 1)} % Rendite`} wert={chf(h.wertMiete)} />
                  {h.wertFlaeche != null && h.jeM2 != null && <Zeile titel={`Zum Vergleich nach Fläche, CHF ${de(h.jeM2)} je m²`} wert={chf(h.wertFlaeche)} />}
                </>
              ) : h.wertArt === 'flaeche' && h.jeM2 != null ? (
                <>
                  <Zeile titel="Wert je m² vermietbare Fläche" wert={`CHF ${de(h.jeM2)}`} />
                  <Zeile titel={`Zum Vergleich mit den Mieten, ${de(annahmen.rendite * 100, 1)} % Rendite`} wert={chf(h.wertMiete)} />
                </>
              ) : h.wertMiete != null && h.wert > h.wertMiete + 1 ? (
                <Zeile titel={`Davon nach Ertrag, ${de(annahmen.rendite * 100, 1)} % Rendite`} wert={chf(h.wertMiete)} />
              ) : (
                <>
                  <Zeile titel="Rendite des Käufers" wert={`${de(annahmen.rendite * 100, 1)} %`} />
                  {h.wertFlaeche != null && h.jeM2 != null && <Zeile titel={`Zum Vergleich nach Fläche, CHF ${de(h.jeM2)} je m²`} wert={chf(h.wertFlaeche)} />}
                </>
              )}
              {h.marktmiete != null && h.wertMarkt != null && (
                <Zeile titel={`Neu vermietet, CHF ${de(h.marktmiete, 2)} aus ${h.vergleiche} ${h.vergleiche === 1 ? 'Inserat' : 'Inseraten'}`} wert={chf(h.wertMarkt)} />
              )}
            </dl>
            {h.wertArt === 'liegenschaft' && h.liegenschaftText && <p className="mt-2 text-xs text-muted-foreground">{h.liegenschaftText}.</p>}
            <p className="mt-2 text-xs text-muted-foreground">Miete: {h.mieteQuelle}.</p>
          </>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">Kein bestehendes Mehrfamilienhaus im Register. Wer unten Mieten oder die vermietbare Fläche einträgt, bekommt diese Bewertung.</p>
        )}
      </div>
    ),
  };

  const bo = g.bauordnung ?? null;
  const stufenMax = Math.max(1, ...(bo?.stufen ?? []).map(x => x.bis ?? x.hnf));
  const chancen = z?.chancen ?? b.chancen, risiken = z?.risiken ?? b.risiken;

  return (
    <div className="space-y-6">
      {/* Ein Satz mit der Zahl, wie im Cockpit. Mit Nachbarn sagt er, für welche Parzellen der Preis gilt. */}
      {b.empfehlung != null && z && b.empfehlung === z.empfehlung ? (
        <p className="text-[22px] leading-snug tracking-tight">
          Kaufpreisempfehlung <span className="font-semibold">{betrag(b.empfehlung)}</span>{' '}
          {imAngebot.length > 1 ? `für ${imAngebot.length} Parzellen zusammen.` : `für diese Parzelle, als ein Projekt mit ${nachbarn}.`}{' '}
          <span className="text-muted-foreground">
            Allein wären es {b.empfehlungAllein != null ? betrag(b.empfehlungAllein) : 'keine Empfehlung'}. Der Preis je Parzelle steht unten; davon gehen {de(annahmen.abschlag * 100)} % Abschlag ab.
          </span>
        </p>
      ) : b.empfehlung != null ? (
        <p className="text-[22px] leading-snug tracking-tight">
          Kaufpreisempfehlung <span className="font-semibold">{betrag(b.empfehlung)}</span>.{' '}
          <span className="text-muted-foreground">
            {b.massgebend === 'bestand'
              ? b.bestand?.wertArt === 'liegenschaft' && b.bestand.liegenschaftJeM2 != null
                ? <>Massgebend ist das Haus, wie ganze Liegenschaften hier gehandelt werden: {m2(b.studie.flaeche)} Grundstück zu CHF {de(b.bestand.liegenschaftJeM2)} je m² sind {chf(b.wert!)}.</>
                : b.bestand?.wertArt === 'vergleich'
                ? <>Massgebend ist das Haus, wie es dasteht: Einfamilienhäuser in {b.bestand.vergleichOrt} gehen im Median für {chf(b.wert!)} weg, mehr als das Land für einen Neubau hergibt.</>
                : b.bestand?.wertArt === 'flaeche'
                ? <>Massgebend ist der Bestand nach seiner Fläche: {m2(b.bestand.flaeche!)} zu CHF {de(b.bestand.jeM2!)} sind {chf(b.wert!)}, mehr als die Mieten hergeben.</>
                : <>Massgebend ist der Bestand: mit den heutigen Mieten ist das Haus {chf(b.wert!)} wert.</>
              : b.massgebend === 'miete'
              ? <>Massgebend ist ein Neubau zum Vermieten: {chf(b.wert!)} bleiben für das Land.</>
              : <>Massgebend ist ein Neubau zum Verkaufen: {chf(b.wert!)} bleiben für das Land.</>}
            {' '}Davon gehen {de(annahmen.abschlag * 100)} % Abschlag ab.
            {z && <> Als ein Projekt mit {nachbarn} bringt die Parzelle nicht mehr als allein.</>}
          </span>
        </p>
      ) : (
        <p className="text-[22px] leading-snug tracking-tight">
          Noch keine Empfehlung.{' '}
          <span className="text-muted-foreground">
            {!n ? `${s.grund ?? 'Die Zone nennt keine Ziffer.'} Ziffer und Geschosse lassen sich unten von Hand eingeben.` : 'Mit diesen Annahmen bleibt für das Land nichts übrig.'}
          </span>
        </p>
      )}
      {unterSatz}

      {/* Der grösste Hebel gleich unter dem Preis: womit gerechnet ist und was der Markt sagt. Nur, wenn das
          Verkaufen den Preis bestimmt: sonst lenkt der Hinweis vom Weg ab, der zählt. */}
      {n && (g.massgebend === 'neubau' || g.massgebend == null) && (() => {
        const weit = (x: number | null) => x != null && Math.abs(x / annahmen.erloes - 1) > 0.15;
        const land = weit(g.erloesLand) ? g.erloesLand : null;
        const inserate = weit(g.erloesInserate) ? Math.round(g.erloesInserate! / 100) * 100 : null;
        if (!land && !inserate) return null;
        return (
          <div className="space-y-2 border-l-2 border-accent pl-4">
            <p className="text-sm">
              Gerechnet ist mit einem Erlös von CHF {de(annahmen.erloes)} je m² ({b.erloesQuelle.text}).
              {land != null && <> Zum Bauland, das in der Gemeinde bezahlt wird{b.landMarkt ? ` (Median CHF ${de(b.landMarkt.jeM2)} je m²)` : ''}, passt CHF {de(land)}.</>}
              {inserate != null && <> {b.kaeufe} {b.kaeufe === 1 ? 'Kaufinserat verlangt' : 'Kaufinserate verlangen'} im Median CHF {de(inserate)}.</>}
            </p>
            {onErloes && (
              <div className="flex flex-wrap gap-2 print:hidden">
                {inserate != null && <button type="button" className={KNOPF} onClick={() => onErloes(inserate, { art: 'inserate', text: `Median aus ${b.kaeufe} Kaufinseraten` })}>CHF {de(inserate)} aus den Inseraten übernehmen</button>}
                {land != null && <button type="button" className={KNOPF} onClick={() => onErloes(land, { art: 'land', text: 'zurückgerechnet aus dem bezahlten Landpreis der Gemeinde' })}>CHF {de(land)} aus dem Landpreis übernehmen</button>}
              </div>
            )}
          </div>
        );
      })()}

      {eck.length > 0 && (
        <div className="space-y-2">
          {z && <p className="text-sm text-muted-foreground">Ein Projekt mit {nachbarn}: alle Zahlen gelten für die Parzellen zusammen.</p>}
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded border bg-border lg:grid-cols-4">
            {eck.map(([titel, zahl, unter]) => (
              <div key={titel} className="min-w-0 bg-card p-4">
                <dt className={ETIKETT}>{titel}</dt>
                <dd className="mt-1 text-[22px] leading-tight tracking-tight sm:text-[26px]">{zahl}</dd>
                <dd className="mt-0.5 text-xs text-muted-foreground">{unter}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      {/* Drei Wege: der höchste bestimmt den Preis und steht zuerst. */}
      <section className="space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h3 className="text-lg">Drei Wege, der höchste zählt</h3>
          {markt != null && <p className="text-sm text-muted-foreground">Bezahlt wird für Bauland in der Gemeinde CHF {de(markt)} je m² (Median, amtlich).</p>}
        </div>
        {tafel[offen]}
        {wege.length > 1 && (
          <details className="group rounded-[3px] border bg-card">
            <summary className={AUFKLAPPEN}>
              <span className="min-w-0">{wege.filter(w => w !== offen).map(w => `${WEG_KURZ[w]} ${wert[w] != null ? mitZeichen(wert[w]!) : 'nicht rechenbar'}`).join(' · ')}</span>
              {PFEIL}
            </summary>
            <div className="grid grid-cols-1 gap-3 border-t p-3 sm:grid-cols-2">{wege.filter(w => w !== offen).map(w => tafel[w])}</div>
          </details>
        )}
      </section>

      {/* Welche Parzelle zu welchem Preis (2. Dezember, Julian: «damit Tim auch sieht, von wo was»). */}
      {z?.parzellen && (
        <section className="space-y-2">
          <h3 className="text-lg">Welche Parzelle zu welchem Preis</h3>
          <ul className={`${LISTE} text-sm`}>
            {z.parzellen.map(p => (
              <li key={p.egrid ?? 'diese'} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3">
                <span className="min-w-0">
                  <span className="block text-[15px] font-medium">{p.nummer ? `Parzelle ${p.nummer}` : p.diese ? 'Diese Parzelle' : 'Nachbarparzelle'}{p.diese && p.nummer ? ' · diese' : ''}</span>
                  <span className="block text-muted-foreground">{m2(p.flaeche)} Land{p.hnf != null ? ` · ${m2(p.hnf)} Nutzfläche${p.geliehen ? ' (Annahme)' : ''}` : ''}</span>
                  <span className="block text-muted-foreground">allein {chf(p.wertAllein)}{z.lohnt ? ` · im Projekt ${chf(p.wertProjekt)}` : ''}</span>
                </span>
                <span className="text-right">
                  <span className="block text-[17px] tabular-nums">{p.empfehlung != null ? betrag(p.empfehlung) : '–'}</span>
                  <span className="block text-xs text-muted-foreground">nach {de(annahmen.abschlag * 100)} % Abschlag</span>
                </span>
                {!p.diese && p.egrid && (onAngebot ? (
                  <label className="col-span-2 flex min-h-11 cursor-pointer items-center gap-3 print:hidden">
                    <input type="checkbox" className="h-5 w-5 shrink-0 accent-foreground" checked={p.angebot} onChange={x => onAngebot(p.egrid!, x.target.checked)} />
                    <span>Derselbe Eigentümer: ins selbe Angebot nehmen</span>
                  </label>
                ) : p.angebot ? <span className="col-span-2 text-muted-foreground">Im selben Angebot wie diese Parzelle.</span> : null)}
              </li>
            ))}
            <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-4 py-3">
              <span className="min-w-0">
                <span className="block text-[15px] font-medium">Zusammen</span>
                <span className="block text-muted-foreground">{m2(z.flaeche)} Land · {m2(z.hnf)} Nutzfläche · als ein Projekt {chf(z.landwert)}</span>
              </span>
              <span className="text-right text-[17px] tabular-nums">{betrag(z.parzellen.reduce((x, p) => x + (p.empfehlung ?? 0), 0))}</span>
            </li>
          </ul>
          <p className="text-sm text-muted-foreground">
            {z.lohnt
              ? <>Als ein Projekt ist das Land {chf(z.mehr)} mehr wert als alle Parzellen einzeln; der Mehrwert ist nach Nutzfläche geteilt.{z.spielraum != null && z.spielraum > z.fuerUns + 10000 ? ` Verkauft ${z.teile.length === 1 ? 'der Nachbar' : 'jeder Nachbar'} zu seinem Wert allein, liegen für diese Parzelle bis ${chf(z.spielraum)} drin.` : ''}</>
              : z.mehr <= -10000
              ? <>Einzeln sind die Parzellen {chf(-z.mehr)} mehr wert als zusammen: jede steht mit ihrem eigenen Wert da.</>
              : <>Zusammen ist das Land so viel wert wie die Parzellen einzeln: jede steht mit ihrem eigenen Wert da.</>}
            {z.dichte ? ` Nachbarn ohne Ziffer rechnen mit ${de(z.dichte, 2)} m² Nutzfläche je m² Land, wie diese Parzelle.` : ''}
          </p>
        </section>
      )}

      {/* Die Bauordnung: was gelesen ist, was davon gerechnet ist, was sie zulässt. */}
      {bo && (
        <section className="space-y-3">
          <div className="space-y-1">
            <h3 className="text-lg">Bauordnung</h3>
            {bo.eingelesen ? (
              <p className="text-sm text-muted-foreground">
                Eingelesen: {bo.titel}, Stand {bo.stand}.{bo.fassung === 'gleich' ? ' Laut ÖREB-Kataster ist das die Fassung, die für dieses Grundstück gilt.' : ''}{' '}
                {bo.url && <a href={bo.url} target={FENSTER.extern} className="text-foreground underline underline-offset-2">Erlass öffnen</a>}
              </p>
            ) : (
              <p className="text-sm">
                {bo.hinweise[0]}{' '}
                {!bo.rechtskraft?.length && bo.dokument && <a href={bo.dokument} target={FENSTER.extern} className="underline underline-offset-2">Rechtsvorschriften im ÖREB-Kataster</a>}
              </p>
            )}
            {/* Was der Kataster des Kantons für genau dieses Grundstück nennt: bei einer anderen Fassung rot, sonst zum Nachlesen. */}
            {(bo.fassung === 'anders' || (!bo.eingelesen && !!bo.rechtskraft?.length)) && (
              <p className={`text-sm ${bo.fassung === 'anders' ? 'text-destructive' : 'text-muted-foreground'}`}>
                Laut ÖREB-Kataster gilt für dieses Grundstück:{' '}
                {bo.rechtskraft!.map((v, i) => (
                  <span key={`${v.titel}${v.url}`}>{i > 0 ? ', ' : ''}{v.url ? <a href={v.url} target={FENSTER.extern} className="underline underline-offset-2">{v.titel}</a> : v.titel}</span>
                ))}.{bo.fassung === 'anders' ? ' Eingelesen ist eine andere Fassung: neu einlesen.' : ''}
              </p>
            )}
            </div>
          {bo.abweichungen.length > 0 && <p className="text-sm text-destructive">Der Zonenplan des Kantons sagt anderes: {bo.abweichungen.join('; ')}.</p>}
          {bo.boni.length > 0 && (
            <ul className={`${LISTE} text-sm`}>
              {bo.boni.map(x => (
                // Auf dem iPhone steht die Marke unter dem Text: daneben liess sie ihm ein Drittel der Breite.
                <li key={x.titel} className="grid grid-cols-1 items-start gap-x-4 gap-y-1.5 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto]">
                  <span className="min-w-0">
                    <span className="block text-[15px] font-medium">Bonus {x.titel}: +{Math.round(x.prozent * 100)} % Ausnützung</span>
                    <span className="block text-muted-foreground">{x.artikel}: {x.bedingung}.</span>
                    {x.detail && <span className="block">{x.detail}.</span>}
                  </span>
                  <span><Marke art={x.stand === 'gerechnet' ? 'minze' : x.stand === 'moeglich' ? 'lila' : 'grau'}>{x.text}</Marke></span>
                </li>
              ))}
            </ul>
          )}
          {/* Offen nur Erlass, Stand und Bonus (roter Faden, Paket 6); Masse, Stufen und Hinweise eingeklappt. */}
          {(bo.masse.length > 0 || bo.stufen.length > 1 || !!bo.ausserdem?.length || (bo.eingelesen && bo.hinweise.length > 0)) && (
          <details className="group rounded-[3px] border bg-card">
            <summary className={AUFKLAPPEN}>
              <span className="min-w-0">Was die Bauordnung zulässt: {[
                bo.masse.length > 0 ? `Masse der Zone ${bo.kuerzel ?? ''}`.trim() : null,
                bo.stufen.length > 1 ? 'Nutzfläche Stufe um Stufe' : null,
                bo.eingelesen && bo.hinweise.length > 0 ? `${bo.hinweise.length} ${bo.hinweise.length === 1 ? 'Hinweis' : 'Hinweise'}` : null,
                bo.ausserdem?.length ? 'ÖREB-Kataster' : null,
              ].filter(Boolean).join(' · ')}</span>
              {PFEIL}
            </summary>
            <div className="space-y-3 border-t p-3">
          {!!bo.ausserdem?.length && <p className="text-sm text-muted-foreground">Ausserdem laut ÖREB-Kataster: {bo.ausserdem.join(', ')}.</p>}
          {bo.masse.length > 0 && (
            <div className={TAFEL}>
              <p className={ETIKETT}>Zone {bo.kuerzel ?? ''} · {bo.masseQuelle}</p>
              <dl className="mt-2 grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3 lg:grid-cols-6">
                {bo.masse.map(x => (
                  <div key={x.titel} className="min-w-0">
                    <dt className="text-xs text-muted-foreground">{x.titel}</dt>
                    <dd className="text-[17px] tabular-nums">{x.wert}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
          {bo.stufen.length > 1 && (
            <div className={TAFEL}>
              <p className="font-medium">Nutzfläche, Stufe um Stufe</p>
              <p className="text-sm text-muted-foreground">Die Formel rechnet vorsichtig. Was die Bauordnung darüber hinaus zulässt, und was Projekte erreicht haben.</p>
              <ul className="mt-3 space-y-3">
                {bo.stufen.map(x => (
                  <li key={x.titel} className="space-y-1">
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span className={x.gerechnet ? 'font-medium' : ''}>{x.titel}{x.gerechnet ? ' · gerechnet' : ''}</span>
                      <span className={`whitespace-nowrap tabular-nums ${x.gerechnet ? 'font-medium' : ''}`}>{x.bis != null ? `${de(Math.round(x.hnf))} bis ${m2(x.bis)}` : m2(x.hnf)}</span>
                    </div>
                    <Balken anteil={x.hnf / stufenMax} bis={x.bis != null ? x.bis / stufenMax : undefined} stark={x.gerechnet} />
                    <p className="text-xs text-muted-foreground">{x.text}</p>
                  </li>
                ))}
              </ul>
              {n && !bo.stufen.some(x => x.gerechnet) && <p className="mt-3 text-sm">Gerechnet ist mit {m2(n.hnf)}{z?.projektHand || n.projektHand && !z ? ' laut Projekt' : ''}.</p>}
            </div>
          )}
          {bo.eingelesen && bo.hinweise.length > 0 && (
            <div className="space-y-1.5">
              <p className={ETIKETT}>Was die Bauordnung sonst sagt</p>
              <ul className="list-disc space-y-1.5 pl-5 text-sm">{bo.hinweise.map(x => <li key={x}>{x}</li>)}</ul>
            </div>
          )}
            </div>
          </details>
          )}
        </section>
      )}

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div className="space-y-1.5">
          <p className={ETIKETT}>Chancen</p>
          {chancen.length
            ? <ul className="list-disc space-y-1.5 pl-5 text-sm marker:text-gruen">{chancen.map(c => (
                <li key={c}>
                  {c}
                  {/* Der Satz zählt die Gesuche; die Gesuche selbst stehen darunter (15. Dezember, Julian: «wo ist das
                      Baugesuch zum Klicken und Schauen?»). */}
                  {ort && /^\d+ Baugesuche im Umkreis/.test(c) && (
                    <> <a href="#baugesuche-umkreis" className="text-accent underline-offset-2 hover:underline">Ansehen</a></>
                  )}
                </li>
              ))}</ul>
            : <p className="text-sm text-muted-foreground">Keine gefunden.</p>}
        </div>
        <div className="space-y-1.5">
          <p className={ETIKETT}>Risiken</p>
          {risiken.length
            ? <ul className="list-disc space-y-1.5 pl-5 text-sm marker:text-destructive">{risiken.map(r => <li key={r}>{r}</li>)}</ul>
            : <p className="text-sm text-muted-foreground">Keine gefunden.</p>}
        </div>
      </div>

      {ort && <BaugesucheUmkreis punkt={ort.punkt} kanton={ort.kanton} />}

      {n && b.erloesQuelle.begruendung?.length ? <ErloesBegruendung q={b.erloesQuelle} erloes={annahmen.erloes} /> : null}

      {(s.rechenbar || n) && (
        <details className="group rounded-[3px] border bg-card print:hidden">
          {/* Mit Pfeil: als Zeile ohne Zeichen sah man nicht, dass sie aufgeht (Julian, 17. November, im Bild
              markiert statt geöffnet). Der Text lässt sich nicht markieren, sonst schliesst ein Doppelklick gleich wieder. */}
          <summary className={AUFKLAPPEN}>Herkunft jeder Zahl {PFEIL}</summary>
          <div className="space-y-4 border-t p-4">
            {(b.herkunft ?? s.abschnitte).map(a => (
              <div key={a.titel} className="space-y-1.5">
                <p className={ETIKETT}>{a.titel}</p>
                <dl className="divide-y rounded-[3px] border">
                  {a.zeilen.map(x => (
                    <div key={x.titel} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 px-3 py-2 text-sm">
                      <dt>{x.titel}</dt>
                      <dd className="text-right font-medium tabular-nums">{x.wert}</dd>
                      <dd className="col-span-2 text-xs text-muted-foreground">{ART[x.art]} · {x.quelle}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
            <div className="space-y-1.5">
              <p className={ETIKETT}>Vor einem Entscheid prüfen</p>
              <ul className="list-disc space-y-1 pl-5 text-sm">{b.studie.pruefen.map(x => <li key={x}>{x}</li>)}</ul>
            </div>
          </div>
        </details>
      )}
    </div>
  );
}

const mio = (x: number | null | undefined) => (x == null ? '–' : x >= 1e6 ? `${de(x / 1e6, 2)} Mio.` : de(Math.round(x / 1000) * 1000));

/**
 * Warum dieser Verkaufspreis je m²: die Sätze der Herleitung und die
 * Preise der letzten Jahre (Julian, 17. November: «schaue genau alle
 * Preise an, die letzten paar Jahre, und begründe es auch»). Gilt der
 * Preis nicht mehr (von Hand oder aus Inseraten übernommen), steht die
 * Herleitung trotzdem da -- mit dem Hinweis, womit jetzt gerechnet wird.
 */
function ErloesBegruendung({ q, erloes }: { q: ErloesQuelle; erloes: number }) {
  const v = q.verlauf ?? [];
  const sp = q.spalten;
  const mitHaus = v.some(z => z.haus != null) && !!sp?.haus;
  return (
    <details className="group rounded-[3px] border bg-card">
      <summary className={AUFKLAPPEN}>Warum CHF {de(erloes)} je m² Verkaufspreis {PFEIL}</summary>
      <div className="space-y-3 border-t p-4">
      <ol className="list-decimal space-y-1.5 pl-5 text-[15px] leading-relaxed marker:text-muted-foreground">
        {q.begruendung!.map(s => <li key={s}>{s}</li>)}
      </ol>
      {v.length > 0 && sp && (
        <div className="rounded-[3px] border">
          <p className={`${ETIKETT} px-3 py-2`}>Preise der letzten {v.length} Jahre</p>
          {/* Auf dem Handy keine Tabelle (roter Faden, Regel 2): je Jahr eine Zeile, Titel links, Wert rechts. */}
          <ul className="divide-y border-t text-sm tabular-nums sm:hidden">
            {v.map(z => (
              <li key={z.jahr} className="space-y-0.5 px-3 py-2">
                <div className="flex justify-between gap-3"><span className="font-medium">{z.jahr}</span><span className="font-medium">{sp.m2}: {z.m2 != null ? de(z.m2) : '–'}</span></div>
                <div className="flex justify-between gap-3 text-muted-foreground"><span className="min-w-0">{sp.wohnung}{z.wohnungN != null ? ` (${z.wohnungZeit ? `${z.wohnungZeit}, ` : ''}${de(z.wohnungN)} Verkäufe)` : ''}</span><span>{mio(z.wohnung)}</span></div>
                <div className="flex justify-between gap-3 text-muted-foreground"><span className="min-w-0">{sp.land}{z.landArt ? ` (${z.landArt})` : ''}</span><span>{z.land != null ? de(z.land) : '–'}</span></div>
                {mitHaus && <div className="flex justify-between gap-3 text-muted-foreground"><span className="min-w-0">{sp.haus}</span><span>{mio(z.haus)}</span></div>}
              </li>
            ))}
          </ul>
          <div className="overflow-x-auto border-t max-sm:hidden">
            <table className="w-full text-sm tabular-nums">
              <thead>
                <tr className="text-left">
                  <th className={`${ETIKETT} px-3 py-2 font-normal`}>Jahr</th>
                  <th className={`${ETIKETT} px-3 py-2 text-right font-normal`}>{sp.m2}</th>
                  <th className={`${ETIKETT} px-3 py-2 text-right font-normal`}>{sp.wohnung}</th>
                  <th className={`${ETIKETT} px-3 py-2 text-right font-normal`}>{sp.land}</th>
                  {mitHaus && <th className={`${ETIKETT} px-3 py-2 text-right font-normal `}>{sp.haus}</th>}
                </tr>
              </thead>
              <tbody className="divide-y">
                {v.map(z => (
                  <tr key={z.jahr}>
                    <td className="px-3 py-2">{z.jahr}</td>
                    <td className="px-3 py-2 text-right font-medium">{z.m2 != null ? de(z.m2) : '–'}</td>
                    <td className="px-3 py-2 text-right">
                      {mio(z.wohnung)}
                      {z.wohnungN != null && <span className="block text-xs text-muted-foreground">{z.wohnungZeit ? `${z.wohnungZeit}, ` : ''}{de(z.wohnungN)} Verkäufe</span>}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {z.land != null ? de(z.land) : '–'}
                      {z.landArt && <span className="block text-xs text-muted-foreground">{z.landArt}</span>}
                    </td>
                    {mitHaus && <td className="px-3 py-2 text-right">{mio(z.haus)}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      </div>
    </details>
  );
}
