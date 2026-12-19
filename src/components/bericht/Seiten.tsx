import type { ReactNode } from 'react';
import { Lageplan } from '@/components/architekt/Lageplan';
import { Schnitt } from '@/components/architekt/Schnitt';
import { Grundriss } from '@/components/architekt/Grundriss';
import { AnsichtBild, Axonometrie, WandDetail } from '@/components/architekt/Varianten';
import { Fassadenschnitt } from '@/components/architekt/Fassadenschnitt';
import { OerebSzTafel } from '@/components/architekt/OerebSz';
import { achseDurch, aufAchse, grundstueckAufAchse } from '@/components/architekt/schnitt-daten';
import { VOLUMEN_ANNAHMEN } from '@/lib/architekt/volumen';
import { ansichten } from '@/lib/architekt/projekt/ansicht';
import { himmelsrichtung } from '@/lib/architekt/projekt/ort';
import { schwerpunkt } from '@/lib/architekt/geometrie';
import { projektSatz } from '@/lib/bauprojekt';
import { luftbildLv95 } from '@/lib/luftbild';
import { DRUCK_NAME, HINWEIS, SEITEN, WEG, type Bericht, type Kennzahl, type SeitenName } from '@/lib/bericht';
import { GENAUIGKEIT } from '@/lib/bericht/bkp';
import { SCHRITTE } from '@/lib/bericht/sensitivitaet';
import type { Herkunft } from '@/lib/architekt/typen';

/**
 * Die zwanzig Seiten des Berichts. Jede Seite ist eine `<section>`: auf dem
 * Schirm untereinander, gedruckt je ein Blatt A4 quer (Bericht.tsx setzt die
 * Seite). Die Seiten rechnen nichts: sie zeigen das Modell aus lib/bericht.
 *
 * Gestaltung nach DESIGN.md: grosse Zahl, kleine Beschriftung, keine Kästchen
 * um Kennzahlen, Tabellen mit Haarlinien, Annahmen grau mit dem Wort
 * «Annahme». Jede Zahl steht einmal; spätere Seiten verweisen auf die
 * Kernaussage statt sie zu wiederholen.
 */
const ETIKETT = 'text-[11px] uppercase tracking-[0.08em] text-muted-foreground';
const de = (n: number, s = 0) => n.toLocaleString('de-CH', { maximumFractionDigits: s, minimumFractionDigits: s });
const chf = (n: number) => `CHF ${de(Math.round(n))}`;
const mio = (n: number) => `${de(n / 1e6, 2)} Mio.`;
const m2 = (n: number) => `${de(n)} m²`;
const proz = (n: number) => `${de(n * 100)} %`;
const ART: Record<Herkunft['art'], string> = { amtlich: 'amtlich', berechnet: 'berechnet', annahme: 'Annahme' };
const herkunft = (h: Herkunft) => (h.art === 'annahme' && /^Annahme\b/.test(h.quelle) ? h.quelle : `${ART[h.art]} · ${h.quelle}`);

function Blatt({ nr, titel, unter, ort, children }: { nr: number; titel: SeitenName; unter?: ReactNode; ort?: string; children: ReactNode }) {
  // Das Deckblatt trägt weder Seitentitel noch Nummer (Jury 19. Dezember: «Titel 1/20» wirkte wie ein Entwurf).
  const deckblatt = nr === 1;
  return (
    <section className={`dossier-seite min-w-0 space-y-5 border-t pt-8 first:border-t-0 first:pt-0 ${deckblatt ? 'dossier-deckblatt' : ''}`} data-seite={nr} aria-labelledby={`seite-${nr}`}>
      <div className={`flex items-baseline justify-between gap-4 ${deckblatt ? 'sr-only' : ''}`}>
        <h2 id={`seite-${nr}`} className="text-xl font-semibold tracking-tight sm:text-2xl">{titel}</h2>
        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{nr} / {SEITEN.length}</span>
      </div>
      {unter && <p className="max-w-[70ch] text-[15px] text-muted-foreground">{unter}</p>}
      {children}
      {!deckblatt && <div className="dossier-fuss hidden justify-between border-t pt-1 text-[7pt] text-muted-foreground"><span>{DRUCK_NAME}{ort ? ` · ${ort}` : ''}</span><span className="tabular-nums">{nr} / {SEITEN.length}</span></div>}
    </section>
  );
}

/** Herkunft als Fussnote: die Nummer steht bei der Zahl, der Wortlaut gesammelt auf der Seite «Quellen». */
export function fussnoten() {
  const liste: string[] = [];
  const nr = (text: string) => { let i = liste.indexOf(text); if (i < 0) { liste.push(text); i = liste.length - 1; } return i + 1; };
  const marke = (text: string) => <sup className="ml-0.5 text-[0.7em] font-normal tabular-nums text-muted-foreground" title={text}>{nr(text)}</sup>;
  return { liste, nr, marke };
}
/** Ist der Satz ein Herkunftsnachweis (dann Fussnote) oder ein Inhalt (dann bleibt er stehen)? */
export const istHerkunft = (t: unknown): t is string => typeof t === 'string' && /^(amtlich|berechnet|Annahme)\b/.test(t);

/** Eine Tabelle mit Haarlinien; auf dem Handy wird jede Zeile ein Block (Titel links, Zahl rechts, Rest darunter). */
function Tabelle({ kopf, zeilen, rechts = [], fuss }: { kopf: string[]; zeilen: ReactNode[][]; rechts?: number[]; fuss?: ReactNode[] }) {
  const r = (i: number) => (rechts.includes(i) ? 'text-right tabular-nums' : '');
  return (
    <div className="min-w-0">
      <table className="dossier-tabelle w-full border-collapse text-sm">
        <thead className="hidden sm:table-header-group print:table-header-group">
          <tr className="border-b">{kopf.map((k, i) => <th key={k} scope="col" className={`px-2 py-1.5 font-normal ${ETIKETT} ${r(i) || 'text-left'}`}>{k}</th>)}</tr>
        </thead>
        <tbody>
          {zeilen.map((z, j) => (
            <tr key={j} className="flex flex-wrap items-baseline gap-x-3 border-b py-1.5 sm:table-row sm:py-0 print:table-row print:py-0">
              {z.map((c, i) => (
                <td key={i} data-titel={kopf[i]} className={`px-0 sm:px-2 sm:py-1.5 print:px-2 print:py-1 ${i === 0 ? 'font-medium' : ''} ${r(i)} ${i > 1 ? 'basis-auto text-muted-foreground sm:text-foreground print:text-foreground' : ''} ${i === 1 ? 'ml-auto sm:ml-0' : ''}`}>
                  <span className="sm:hidden print:hidden">{i > 1 && c !== '' && c != null ? <span className="text-xs">{kopf[i]} </span> : null}</span>{c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {fuss && (
          <tfoot>
            <tr className="flex flex-wrap gap-x-3 py-1.5 font-semibold sm:table-row print:table-row">{fuss.map((c, i) => <td key={i} className={`px-0 sm:px-2 sm:py-1.5 print:px-2 ${r(i)} ${i === 1 ? 'ml-auto sm:ml-0' : ''}`}>{c}</td>)}</tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

/** Eine Zahl mit Beschriftung, ohne Kasten. */
function Gross({ titel, wert, note }: { titel: string; wert: ReactNode; note?: ReactNode }) {
  return (
    <div className="min-w-0 space-y-1">
      {/* Die Fussnote steht an der Beschriftung: an der Zahl läse sich «5²» als Quadrat. */}
      <p className={ETIKETT}>{titel}{note}</p>
      <p className="text-3xl font-semibold tabular-nums tracking-tight sm:text-4xl">{wert}</p>
    </div>
  );
}

const kennzahlWert = (k: Kennzahl) => k.wert == null ? '–' : k.einheit === 'chf' ? `CHF ${mio(k.wert)}` : k.einheit === 'm2' ? m2(k.wert) : k.einheit === 'chfm2' ? `CHF ${de(k.wert)}` : de(k.wert);

function Saetze({ liste }: { liste: string[] }) {
  if (!liste.length) return null;
  return <ul className="space-y-1.5 text-sm">{liste.map((s, i) => <li key={i} className="border-b pb-1.5 last:border-b-0">{s}</li>)}</ul>;
}

/** Vom Erlös über Kosten und Gewinn zum Landwert: Balken mit Haarlinie, ohne Kasten. */
function Wasserfall({ schritte }: { schritte: { titel: string; wert: number; art: 'summe' | 'ab' }[] }) {
  const max = Math.max(...schritte.map(x => Math.abs(x.wert)), 1);
  let stand = 0;
  return (
    <figure className="min-w-0 space-y-2" aria-label="Vom Erlös zum Landwert">
      <figcaption className={ETIKETT}>Vom Erlös zum Landwert · Neubau zum Verkauf</figcaption>
      <ol className="space-y-1.5">
        {schritte.map(x => {
          const von = x.art === 'summe' ? 0 : stand + x.wert, breite = Math.abs(x.wert);
          stand = x.art === 'summe' ? x.wert : stand + x.wert;
          return (
            <li key={x.titel} className="grid grid-cols-[6.5rem_minmax(0,1fr)_5.5rem] items-center gap-2 text-sm">
              <span>{x.titel}</span>
              <span className="relative block h-3">
                <span className={`absolute inset-y-0 rounded-[1px] ${x.art === 'summe' ? 'bg-foreground' : 'bg-foreground/30'}`} style={{ left: `${(Math.max(0, von) / max) * 100}%`, width: `${Math.max(0.5, (breite / max) * 100)}%` }} />
              </span>
              <span className="text-right tabular-nums">{x.art === 'ab' ? '− ' : ''}{mio(breite)}</span>
            </li>
          );
        })}
      </ol>
    </figure>
  );
}

/** Tornado: welche Eingabe den Wert am stärksten bewegt, je ±10 %. */
function Tornado({ s, mitte }: { s: NonNullable<Bericht['sensitivitaet']>; mitte: number | null }) {
  if (mitte == null) return null;
  const reihen = [
    { titel: 'Verkaufspreis je m²', tief: s.feld[1][0], hoch: s.feld[1][2] },
    { titel: 'Fläche', tief: s.feld[0][1], hoch: s.feld[2][1] },
    { titel: 'Baukosten', tief: s.baukosten[2], hoch: s.baukosten[0] },
  ].filter(r => r.tief != null && r.hoch != null).map(r => ({ ...r, tief: r.tief!, hoch: r.hoch! }))
    .sort((a, c) => Math.abs(c.hoch - c.tief) - Math.abs(a.hoch - a.tief));
  const weit = Math.max(...reihen.flatMap(r => [Math.abs(r.tief - mitte), Math.abs(r.hoch - mitte)]), 1);
  const pos = (x: number) => 50 + ((x - mitte) / weit) * 50;
  return (
    <figure className="min-w-0 space-y-2" aria-label="Sensitivität">
      <figcaption className={ETIKETT}>Sensitivität · Wert bei ±10 %, Mitte {mio(mitte)}</figcaption>
      <ol className="space-y-1.5">
        {reihen.map(r => (
          <li key={r.titel} className="grid grid-cols-[8rem_minmax(0,1fr)] items-center gap-2 text-sm">
            <span>{r.titel}</span>
            <span className="relative block h-3">
              <span className="absolute inset-y-[-3px] left-1/2 w-px bg-foreground/50" />
              <span className="absolute inset-y-0 rounded-[1px] bg-foreground/30" style={{ left: `${Math.min(pos(r.tief), 50)}%`, width: `${Math.abs(50 - pos(r.tief))}%` }} />
              <span className="absolute inset-y-0 rounded-[1px] bg-foreground" style={{ left: `${Math.min(pos(r.hoch), 50)}%`, width: `${Math.abs(pos(r.hoch) - 50)}%` }} />
            </span>
            <span className="col-start-2 flex justify-between text-xs tabular-nums text-muted-foreground"><span>{mio(Math.min(r.tief, r.hoch))}</span><span>{mio(Math.max(r.tief, r.hoch))}</span></span>
          </li>
        ))}
      </ol>
    </figure>
  );
}

export function Seiten({ b, ort }: { b: Bericht; ort: string }) {
  const s = b.studie, v = b.variante, p = b.projekt, bw = b.bewertung, n = bw.neubau;
  const recht = s.recht, lage = s.lage;
  const [e0, n0] = schwerpunkt(lage.parzelle.umriss);
  const breite = Math.max(120, Math.min(260, Math.sqrt(v?.grundstueckM2 ?? lage.parzelle.flaeche) * 4));
  const hoehe = (breite * 9) / 16;
  const umrisse = [lage.parzelle, ...lage.nachbarn.filter(x => s.dazu.includes(x.nummer))].map(x => x.umriss);
  const zuBild = ([e, nn]: [number, number]) => `${((e - (e0 - breite / 2)) / breite) * 1600},${((n0 + hoehe / 2 - nn) / hoehe) * 900}`;
  const feld = v?.baufeld ?? s.feld;
  const schnittLinie = (() => {
    if (!v?.koerper[0]) return null;
    const a = achseDurch(v.koerper[0]), g = grundstueckAufAchse(a, v.baufeld.grundstueck);
    return g ? { a: aufAchse(a, g[0] - 4), b: aufAchse(a, g[1] + 4), blick: a.blick } : null;
  })();
  const az = recht.ziffer?.art !== 'BMZ';
  const fassade = b.szenario?.fassaden[0] ?? null;
  const varianten = s.varianten;
  const tg = p?.garage ?? null;
  const ugVolumen = (v?.koerper ?? []).reduce((sum, k) => sum + k.geschosse.filter(g => g.art === 'unter').reduce((x, g) => x + g.gf * (g.bis - g.von), 0), 0);
  const tgVolumen = tg ? (tg.plaetze * 25 + (tg.rampe.laenge * 3.5)) * 3.0 : 0;
  const kostenSumme = b.kosten.reduce((x, z) => x + z.betrag, 0);
  const preisSumme = b.preise.reduce((x, z) => x + z.preis, 0);
  const mixText = p ? p.mix.map(m => `${m.anzahl} × ${de(m.zimmer, 1)} Zi.`).join(', ') : '';
  const massgebend = bw.massgebend ? WEG[bw.massgebend] : null;
  const wochen = b.bauzeit?.gesamtWochen ?? 1;
  const fn = fussnoten();
  const zeile = (titel: string, wert: ReactNode, h?: ReactNode) => (
    <div className="flex flex-wrap items-baseline gap-x-4 border-b py-1.5 text-sm last:border-b-0">
      <dt className="min-w-0">{titel}{istHerkunft(h) && fn.marke(h)}</dt><dd className="ml-auto text-right font-medium tabular-nums">{wert}</dd>
      {h && !istHerkunft(h) && <dd className="basis-full text-xs text-muted-foreground print:line-clamp-2">{h}</dd>}
    </div>
  );
  const nichtGeprueft = (was: string) => <p className="text-sm text-muted-foreground">{was}: nicht geprüft.</p>;

  const luftbild = (
    <figure className="relative overflow-hidden rounded-[3px] bg-muted">
          <img src={luftbildLv95(e0, n0, breite, 1600)} alt={`Luftbild mit ${b.parzellen.length > 1 ? 'den Parzellen' : 'der Parzelle'} ${b.parzellen.join(', ')}`} className="block aspect-[16/9] w-full object-cover" crossOrigin="anonymous" />
          <svg viewBox="0 0 1600 900" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
            {umrisse.flatMap((f, i) => f.map((vv, j) => <path key={`${i}-${j}`} d={`M${vv[0].map(zuBild).join('L')}Z`} fill="rgb(255 255 255 / 0.12)" stroke="#fff" strokeWidth="4" />))}
          </svg>
        </figure>
  );

  return (
    <div className="space-y-12">
      {/* 1 Titel */}
      <Blatt ort={ort} nr={1} titel="Titel">
        {b.szenario && fassade && v ? (
          <div className="dossier-bild overflow-hidden rounded-[3px] bg-muted/40 p-4">
            <Axonometrie s={b.szenario} f={fassade} grundstueck={v.baufeld.grundstueck} />
          </div>
        ) : luftbild}
        <div className="grid gap-6 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div className="space-y-2">
            <p className={ETIKETT}>{DRUCK_NAME}</p>
            <p className="text-3xl font-semibold tracking-tight sm:text-5xl">{ort}</p>
            <p className="text-[15px] text-muted-foreground">{b.parzellen.length > 1 ? 'Parzellen' : 'Parzelle'} {b.parzellen.join(', ')} · {recht.zone}{recht.kuerzel ? ` (${recht.kuerzel})` : ''}</p>
          </div>
          <dl className="text-sm">
            {zeile('Grundstück', m2(v?.grundstueckM2 ?? lage.parzelle.flaeche), 'amtlich · Amtliche Vermessung')}
            {zeile('Stand', b.datum.toLocaleDateString('de-CH'))}
          </dl>
        </div>
      </Blatt>

      {/* 2 Kernaussage */}
      <Blatt ort={ort} nr={2} titel="Kernaussage">
        <p className="max-w-[60ch] text-xl leading-snug sm:text-2xl">{b.kernsatz}</p>
        <div className="grid grid-cols-2 gap-x-6 gap-y-6 lg:grid-cols-4 print:grid-cols-4">
          {b.kennzahlen.map(k => <Gross key={k.titel} titel={k.titel} wert={kennzahlWert(k)} note={fn.marke(herkunft(k.herkunft))} />)}
        </div>
        {b.luecken.length > 0 && <p className="text-xs text-muted-foreground print:hidden">{b.luecken.join(' ')}</p>}
      </Blatt>

      {/* 3 Standort */}
      <Blatt ort={ort} nr={3} titel="Standort" unter={v?.ort ? undefined : 'Der Ort ist ohne Variante nicht gerechnet.'}>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] print:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className="min-w-0 space-y-4">
            {b.szenario && fassade && v && <div className="dossier-luftbild">{luftbild}</div>}
            <Lageplan lage={lage} feld={feld} koerper={v?.koerper ?? []} dazu={s.dazu} ort={v?.ort} aussen={p?.aussen}
              titel={`Lageplan ${b.parzellen.join(', ')} mit Zugang, Sonne und Gefälle`} />
          </div>
          <div className="min-w-0 space-y-4">
            {v?.ort && (
              <dl>
                {zeile('Strasse und Lärm', v.ort.laerm != null ? `nach ${himmelsrichtung(v.ort.laerm)}` : 'keine Strasse am Grundstück')}
                {zeile('Sonne mittags', `nach ${himmelsrichtung(v.ort.sonne.mittag)}`, 'berechnet · Sonnenstand 20. März und 21. Dezember')}
                {zeile('Gelände', v.ort.gelaende ? `${de(v.ort.gelaende.neigung * 100, 1)} % Gefälle${v.ort.gelaende.fall != null ? ` nach ${himmelsrichtung(v.ort.gelaende.fall)}` : ''}` : 'nicht geladen', v.ort.gelaende ? `amtlich · Geländemodell des Bundes, ${v.ort.gelaende.punkte} Punkte, ${de(v.ort.gelaende.spanne, 1)} m Spanne` : undefined)}
                {zeile('Nachbarhäuser', `${v.ort.nachbarhaeuser.length}`, v.ort.ohneHoehe ? `${v.ort.ohneHoehe} ohne Höhe im Register` : 'amtlich · Gebäuderegister')}
                {b.eingabe.umfeld.oev && zeile('Öffentlicher Verkehr', `Güteklasse ${b.eingabe.umfeld.oev}`, 'amtlich · Bundesamt für Raumentwicklung')}
              </dl>
            )}
            <Saetze liste={v?.setzung ?? v?.ort?.saetze ?? []} />
          </div>
        </div>
      </Blatt>

      {/* 4 Rechtsrahmen */}
      <Blatt ort={ort} nr={4} titel="Rechtsrahmen" unter={[recht.zone && `${recht.zone}${recht.kuerzel ? ` (${recht.kuerzel})` : ''}`, recht.gemeinde, recht.erlass ? `${recht.erlass.titel}, Stand ${recht.erlass.stand}` : 'Bauordnung nicht eingelesen: kantonales Recht'].filter(Boolean).join(' · ')}>
        {v?.teile && v.teile.length > 0 && (
          <Tabelle kopf={['Zone', 'Fläche', 'Ziffer', 'Häuser']} rechts={[1, 3]}
            zeilen={v.teile.map(t => [t.zone || t.kuerzel, m2(t.flaeche), t.zifferText, t.grund ? 'keine' : String(t.haeuser)])} />
        )}
        <div className="grid gap-x-8 lg:grid-cols-2 print:grid-cols-2">
          {[...new Set(s.zeilen.map(z => z.gruppe))].map(gr => (
            <div key={gr} className="min-w-0">
              <p className={`${ETIKETT} mt-3`}>{gr}</p>
              <dl>{s.zeilen.filter(z => z.gruppe === gr).map(z => <div key={z.titel}>{zeile(z.titel, z.wert, herkunft(z.herkunft))}</div>)}</dl>
            </div>
          ))}
        </div>
        {lage.kanton === 'SZ' && <OerebSzTafel egrid={lage.parzelle.egrid ?? null} erlass={recht.erlass} />}
        {lage.festlegungen.length > 0 && (
          <div><p className={ETIKETT}>Was sonst auf dem Grundstück liegt</p><Saetze liste={lage.festlegungen.map(f => `${f.text}${f.anteil != null ? ` · ${de(f.anteil * 100)} % der Parzelle` : ''}`)} /></div>
        )}
      </Blatt>

      {/* 5 Verfahren */}
      <Blatt ort={ort} nr={5} titel="Verfahren">
        <dl>
          {zeile('Regelbauweise', v && !v.vorbehalt ? 'möglich' : 'nicht empfohlen', v ? `berechnet · Variante «${v.titel}»` : undefined)}
          {(bw.bauordnung?.boni ?? []).map(x => <div key={x.titel}>{zeile(`${x.titel} +${x.prozent} %`, x.stand === 'gerechnet' ? 'gerechnet' : x.stand === 'moeglich' ? 'möglich' : x.stand === 'erfuellt' ? 'erfüllt' : 'nicht', `${x.artikel} · ${x.bedingung}`)}</div>)}
          {varianten.filter(x => !('grund' in x) && x.vorbehalt).map(x => <div key={x.art}>{zeile(`Variante «${x.titel}»`, 'unter Vorbehalt', (x as { vorbehalt?: string }).vorbehalt)}</div>)}
          {zeile('Bewilligtes Projekt auf der Parzelle', b.eingabe.projekt ? projektSatz(b.eingabe.projekt) : 'keines bekannt', b.eingabe.projekt ? 'amtlich · Gebäuderegister' : b.kalkulation ? 'amtlich · Gebäuderegister' : 'ohne Kalkulation nicht abgefragt')}
          {zeile('Baugesuche im Umkreis', b.eingabe.umfeld.baugesuche != null ? `${b.eingabe.umfeld.baugesuche} in ${b.eingabe.umfeld.baugesucheMeter ?? 300} m` : 'nicht abgefragt', b.eingabe.umfeld.baugesuche != null ? 'amtlich · Amtsblatt, zwölf Monate' : 'Nur mit gespeicherter Kalkulation: die Liste steht in CALC unter Chancen und Risiken.')}
        </dl>
        {bw.bauordnung && <Saetze liste={[...bw.bauordnung.hinweise, ...(bw.bauordnung.ausserdem ?? []), ...(bw.bauordnung.aenderungen ?? [])]} />}
      </Blatt>

      {/* 6 Setzung */}
      <Blatt ort={ort} nr={6} titel="Setzung" unter={v ? `Baufeld ${m2(feld.m2)}, ${de((feld.m2 / v.grundstueckM2) * 100)} % des Grundstücks. ${v.satz}` : undefined}>
        <div className="grid gap-6 lg:grid-cols-2 print:grid-cols-2">
          <div className="min-w-0"><Lageplan lage={lage} feld={feld} koerper={v?.koerper ?? []} dazu={s.dazu} schnitt={schnittLinie} titel={`Baufeld und Häuser, Schnittlinie A–A`} /></div>
          <div className="min-w-0 space-y-4">
            <dl>
              {feld.abzuege.map(a => <div key={a.titel}>{zeile(a.titel, `− ${m2(a.m2)}`, herkunft(a.herkunft))}</div>)}
              {zeile('Bleibt als Baufeld', m2(feld.m2))}
            </dl>
          </div>
        </div>
        {v && (
          <div className="min-w-0">
            <p className={ETIKETT}>Schnitt A–A</p>
            <Schnitt koerper={v.koerper} lage={lage} grundstueck={v.baufeld.grundstueck} recht={recht} wand={VOLUMEN_ANNAHMEN.wand} grenze={v.baufeld.grenze} dazu={s.dazu} />
          </div>
        )}
      </Blatt>

      {/* 7 Varianten */}
      <Blatt ort={ort} nr={7} titel="Varianten" unter={b.szenarien?.grund}>
        <Tabelle kopf={['Volumen', 'HNF', 'Häuser', 'Ziffer genutzt', 'Begrenzt durch']} rechts={[1, 2, 3]}
          zeilen={varianten.map(x => 'grund' in x ? [x.titel, '–', '–', '–', x.grund] : [
            `${x.titel}${x === v ? ' · Empfehlung' : ''}`, m2(x.hnf), String(x.koerper.length),
            x.ziffer.zulaessig > 0 ? proz(x.ziffer.erreicht / x.ziffer.zulaessig) : '–', x.vorbehalt ? 'Vorbehalt' : x.begrenzt === 'ziffer' ? 'Ziffer' : 'Baufeld'])} />
        {b.szenarien && (
          <>
            <p className={`${ETIKETT} pt-2`}>Projektvarianten zur Empfehlung</p>
            <Tabelle kopf={['Variante', 'Wohnungen', 'HNF', 'Mix', 'Unterschied']} rechts={[1, 2]}
              zeilen={b.szenarien.szenarien.map(x => [`${x.name}${x.id === b.szenarien!.empfohlen ? ' · Empfehlung' : ''}`, String(x.wohnungen), m2(x.hnf), x.mixText, x.gegen || '–'])} />
            {b.szenarien.nichtErreicht.length > 0 && <p className="text-sm text-muted-foreground">Hier nicht erreichbar: {b.szenarien.nichtErreicht.map(x => `«${x.name}» (${x.grund})`).join('; ')}.</p>}
          </>
        )}
      </Blatt>

      {/* 8 Ausnützungsnachweis */}
      <Blatt ort={ort} nr={8} titel="Ausnützungsnachweis" unter={v ? `${recht.ziffer?.grundflaeche ? 'Flächennutzungsziffer' : az ? 'Ausnützungsziffer' : 'Baumassenziffer'} ${recht.ziffer ? (az ? proz(recht.ziffer.wert) : de(recht.ziffer.wert, 2)) : '–'} auf ${m2(v.ziffer.flaeche)}${v.ziffer.bonusText ? `, ${v.ziffer.bonusText}` : ''}: zulässig ${de(v.ziffer.zulaessig)}, erreicht ${de(v.ziffer.erreicht)} ${az ? 'm²' : 'm³'}.` : undefined}>
        {v && (
          <Tabelle kopf={['Geschoss', 'Anrechenbar', 'Haus', 'Geschossfläche', 'Innen']} rechts={[1, 3, 4]}
            zeilen={b.nachweis.map(z => [z.geschoss, m2(z.anrechenbar), z.haus, m2(z.gf), m2(z.innen)])}
            fuss={['Summe', m2(b.nachweis.reduce((x, z) => x + z.anrechenbar, 0)), '', m2(b.nachweis.reduce((x, z) => x + z.gf, 0)), m2(b.nachweis.reduce((x, z) => x + z.innen, 0))]} />
        )}
        {v && az && v.innenFrei >= 0.5 && <p className="text-xs text-muted-foreground">berechnet · {m2(v.innenFrei)} in Attika und Untergeschoss zählen nicht an die Ausnützung (§ 255 PBG).</p>}
      </Blatt>

      {/* 9 Flächenprogramm */}
      <Blatt ort={ort} nr={9} titel="Flächenprogramm" unter={p ? `${mixText}. Flächen nach SIA 416, berechnet aus den Grundrissen.` : b.ohneProjekt ?? undefined}>
        {p && (
          <>
            <Tabelle kopf={['Wohnung', 'HNF', 'Haus', 'Geschoss', 'Zimmer', 'Aussenraum', 'Ausrichtung']} rechts={[1, 4, 5]}
              zeilen={p.wohnungen.map(w => [w.nr, m2(w.hnf), w.haus, w.geschoss, de(w.zimmer, 1), w.balkon ? m2(w.balkon) : '–', w.ausrichtung.join(', ')])}
              fuss={['Summe', m2(p.wohnungen.reduce((x, w) => x + w.hnf, 0)), '', '', '', m2(p.wohnungen.reduce((x, w) => x + w.balkon, 0)), '']} />
            <dl className="max-w-xl">
              {zeile('Nebennutzfläche', m2(p.flaechen.NNF))}{zeile('Verkehrsfläche', m2(p.flaechen.VF))}{zeile('Funktionsfläche', m2(p.flaechen.FF))}
              {zeile('Konstruktionsfläche', m2(p.flaechen.KF))}{zeile('Geschossfläche', m2(p.flaechen.GF), `HNF/GF ${de(p.flaechen.HNF / p.flaechen.GF, 2)}`)}
            </dl>
          </>
        )}
      </Blatt>

      {/* 10 Grundrisse */}
      <Blatt ort={ort} nr={10} titel="Grundrisse" unter={p ? 'Je Haus Erdgeschoss, Regelgeschoss und Attika, 1:200 im Druck.' : undefined}>
        {p && (
          <div className="grid gap-6 lg:grid-cols-3 print:grid-cols-3">
            {p.haeuser.flatMap(h => {
              const g = [...h.grundrisse].sort((a, c) => a.geschoss.von - c.geschoss.von);
              const wahl = [g.find(x => x.geschoss.name === 'Erdgeschoss'), g.find(x => /1\. Obergeschoss/.test(x.geschoss.name)), g.find(x => x.geschoss.art === 'attika')].filter((x): x is NonNullable<typeof x> => !!x);
              return wahl.map(gr => (
                <figure key={`${h.name}-${gr.geschoss.name}`} className="min-w-0 space-y-1">
                  <figcaption className={ETIKETT}>{h.name} · {gr.geschoss.name}</figcaption>
                  <Grundriss haus={h} geschoss={gr} titel={`${h.name} Grundriss ${gr.geschoss.name}`} sitzplaetze={gr.geschoss.name === 'Erdgeschoss'} breite={360} />
                </figure>
              ));
            })}
          </div>
        )}
      </Blatt>

      {/* 11 Ansichten und Wandaufbau */}
      <Blatt ort={ort} nr={11} titel="Ansichten und Wandaufbau" unter={fassade ? `${fassade.wand.name}, ${fassade.wand.ausdruck}.` : undefined}>
        {b.szenario && fassade && p && v && (
          <>
            <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] print:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
              <Axonometrie s={b.szenario} f={fassade} grundstueck={v.baufeld.grundstueck} />
              <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
                {ansichten(p.haeuser[0], fassade.dicke, v.ort?.gelaende ?? null).slice(0, 2).map(a => <AnsichtBild key={a.seite} a={a} wand={fassade.wand} />)}
              </div>
            </div>
            <div className="grid gap-6 lg:grid-cols-2 print:grid-cols-2">
              <WandDetail w={fassade.wand} u={fassade.u} />
              <Fassadenschnitt w={fassade.wand} geschosshoehe={(() => { const g = p.haeuser[0].koerper.geschosse.find(x => x.art === 'voll'); return g ? g.bis - g.von : 3; })()} geschosse={p.haeuser[0].koerper.geschosse.filter(x => x.art === 'voll').length} kote={p.haeuser[0].koerper.kote} />
            </div>
          </>
        )}
      </Blatt>

      {/* 12 Parkierung und Kubatur */}
      <Blatt ort={ort} nr={12} titel="Parkierung und Kubatur">
        <div className="grid gap-x-8 lg:grid-cols-2 print:grid-cols-2">
          <dl>
            {tg ? (<>
              {zeile('Parkplätze gebaut', `${tg.plaetze} von ${tg.noetig} nötigen`, tg.satz)}
              {zeile('Rampe', `${de(tg.rampe.laenge, 1)} m, ${proz(tg.rampe.neigung)}`)}
              {zeile('Abstellräume', `${tg.keller.anzahl}, ${m2(tg.keller.m2)}`)}
            </>) : zeile('Tiefgarage', 'keine', p ? 'Das Projekt plant keine Tiefgarage.' : undefined)}
          </dl>
          <dl>
            {v && zeile('Volumen über Boden (Studie)', `${de(v.volumen)} m³`, 'berechnet · Geschossfläche mal Geschosshöhe')}
            {n && zeile('Kubatur in CALC', `${de(n.kubatur)} m³`, `berechnet · CALC, Baukosten ${chf(n.jeM3)} je m³`)}
            {ugVolumen > 0 && zeile('Untergeschoss', `${de(ugVolumen)} m³`, 'berechnet · Geschossfläche UG mal Höhe')}
            {tgVolumen > 0 && zeile('Tiefgarage', `${de(tgVolumen)} m³`, 'Annahme: 25 m² je Platz mit Fahrgasse, Rampe 3.5 m breit, 3.0 m hoch')}
          </dl>
        </div>
      </Blatt>

      {/* 13 Grobkosten */}
      <Blatt ort={ort} nr={13} titel="Grobkosten" unter={n ? `Grobkostenschätzung ±${proz(GENAUIGKEIT)} (SIA 102): ${chf(n.baukosten * (1 - GENAUIGKEIT))} bis ${chf(n.baukosten * (1 + GENAUIGKEIT))}. Baukosten aus CALC, ${chf(n.baukostenJeM2)} je m² HNF.` : 'CALC rechnet hier keinen Neubau.'}>
        {n && (
          <>
            <Tabelle kopf={['BKP', 'Betrag', 'Gruppe', 'Herkunft']} rechts={[1]}
              zeilen={b.kosten.map(z => [z.bkp, chf(z.betrag), z.titel, z.art === 'annahme' ? 'Annahme' : `berechnet · ${z.text}`])}
              fuss={['Baukosten', chf(kostenSumme), 'wie CALC', '']} />
            <dl className="max-w-xl">{zeile('Abbruch, ausserhalb der Baukosten', chf(n.abbruch), 'berechnet · CALC, Geschossfläche Bestand mal Satz')}</dl>
            <p className="text-xs text-muted-foreground">Annahme · Die Richtanteile verteilen die Baukosten aus CALC; sie sind nicht für diesen Ort gemessen.</p>
          </>
        )}
      </Blatt>

      {/* 14 Markt */}
      <Blatt ort={ort} nr={14} titel="Markt" unter={`Verkaufspreis je m² ${de(b.eingabe.annahmen.erloes)}: ${bw.erloesQuelle.text}.`}>
        <div className="grid gap-x-8 lg:grid-cols-2 print:grid-cols-2">
          <div className="min-w-0"><Saetze liste={bw.erloesQuelle.begruendung ?? []} /></div>
          <div className="min-w-0">
            {(bw.erloesQuelle.verlauf ?? []).length > 0 && (
              <Tabelle kopf={['Jahr', 'je m²', 'je Wohnung', 'Bauland je m²']} rechts={[1, 2, 3]}
                zeilen={(bw.erloesQuelle.verlauf ?? []).map(z => [String(z.jahr), z.m2 ? de(z.m2) : '–', z.wohnung ? de(z.wohnung) : '–', z.land ? de(z.land) : '–'])} />
            )}
            <dl>
              {bw.landMarkt && zeile('Bauland in der Gemeinde', `CHF ${de(bw.landMarkt.jeM2)} je m²`, 'amtlich · Median bezahlter Preise')}
              {bw.erloesLand != null && zeile('Verkaufspreis, bei dem der Landpreis bleibt', `CHF ${de(bw.erloesLand)} je m²`, 'berechnet · CALC')}
              {bw.erloesQuelle.spanne && zeile('Mittlere Hälfte der Verkäufe', `${de(bw.erloesQuelle.spanne[0])} bis ${de(bw.erloesQuelle.spanne[1])}`)}
            </dl>
          </div>
        </div>
      </Blatt>

      {/* 15 Preisliste */}
      <Blatt ort={ort} nr={15} titel="Preisliste" unter={b.preise.length && n ? `Der Erlös aus CALC (${chf(n.erloes)}, ${m2(n.hnf)} nach der Formel) auf ${b.preise.length} gezeichnete Wohnungen verteilt. Annahme: Parterre −3 %, je Obergeschoss +1 %, Attika +10 %.` : 'Ohne Bauprojekt keine Preisliste.'}>
        {b.preise.length > 0 && (
          <Tabelle kopf={['Wohnung', 'Preis', 'Geschoss', 'Zimmer', 'HNF', 'je m²']} rechts={[1, 3, 4, 5]}
            zeilen={b.preise.map(z => [z.nr, chf(z.preis), z.geschoss, de(z.zimmer, 1), m2(z.hnf), de(z.jeM2)])}
            fuss={['Summe', chf(preisSumme), '', '', m2(b.preise.reduce((x, z) => x + z.hnf, 0)), '']} />
        )}
      </Blatt>

      {/* 16 Wirtschaftlichkeit */}
      <Blatt ort={ort} nr={16} titel="Wirtschaftlichkeit" unter={massgebend ? `Den Preis bestimmt der ${massgebend}. Die Kaufpreisempfehlung steht auf Seite 2.` : undefined}>
        <div className="grid gap-x-8 lg:grid-cols-3 print:grid-cols-3">
          {n && <dl><p className={ETIKETT}>Neubau zum Verkauf</p>
            {zeile('Erlös', chf(n.erloes))}{zeile('Baukosten', `− ${chf(n.baukosten)}`)}{zeile('Abbruch', `− ${chf(n.abbruch)}`)}
            {zeile(`Gewinn ${proz(b.eingabe.annahmen.marge)}`, `− ${chf(n.gewinn)}`, 'Vorgabe Julian')}{zeile('Landwert', chf(n.landwert))}</dl>}
          {bw.neubauMiete && <dl><p className={ETIKETT}>Neubau zum Vermieten</p>
            {zeile('Wert für Anleger', chf(bw.neubauMiete.wert), `Miete ${de(bw.neubauMiete.miete, 1)} je m² und Monat, Rendite ${de(bw.neubauMiete.rendite * 100, 1)} %`)}
            {zeile('Baukosten und Gewinn', `− ${chf(bw.neubauMiete.baukosten + bw.neubauMiete.gewinn + bw.neubauMiete.abbruch)}`)}{zeile('Landwert', chf(bw.neubauMiete.landwert))}</dl>}
          <dl><p className={ETIKETT}>Bestand</p>{bw.bestand ? zeile('Wert wie er dasteht', chf(bw.bestand.wert), bw.bestand.mieteQuelle) : zeile('Bestand', 'nicht gerechnet', b.kalkulation ? undefined : 'ohne Kalkulation sind die Gebäude nicht geladen')}</dl>
        </div>
        <div className="grid gap-8 lg:grid-cols-2 print:grid-cols-2">
          {n && <Wasserfall schritte={[
            { titel: 'Erlös', wert: n.erloes, art: 'summe' }, { titel: 'Baukosten', wert: -n.baukosten, art: 'ab' },
            { titel: 'Abbruch', wert: -n.abbruch, art: 'ab' }, { titel: 'Gewinn', wert: -n.gewinn, art: 'ab' },
            { titel: 'Landwert', wert: n.landwert, art: 'summe' }]} />}
          {b.sensitivitaet && <Tornado s={b.sensitivitaet} mitte={bw.wert} />}
        </div>
        {b.sensitivitaet && (
          <div className="space-y-2 print:hidden">
            <p className={ETIKETT}>Sensitivität · Wert in Mio., Mitte wie CALC</p>
            <Tabelle kopf={['Fläche', 'Preis −10 %', 'Preis wie CALC', 'Preis +10 %']} rechts={[1, 2, 3]}
              zeilen={SCHRITTE.map((f, i) => [f ? `Fläche ${f > 0 ? '+' : '−'}10 %` : 'Fläche wie CALC', ...b.sensitivitaet!.feld[i].map(x => (x == null ? '–' : mio(x)))])} />
            <Tabelle kopf={['Baukosten', '−10 %', 'wie CALC', '+10 %']} rechts={[1, 2, 3]}
              zeilen={[['Baukosten', ...b.sensitivitaet.baukosten.map(x => (x == null ? '–' : mio(x)))]]} />
            <p className="text-xs text-muted-foreground">berechnet · jede Zahl mit derselben Rechnung wie CALC, nur eine Eingabe geändert.{bw.massgebend === 'miete' ? ' Den Wert bestimmt der Neubau zum Vermieten: der Verkaufspreis je m² ändert ihn nicht.' : ''}</p>
          </div>
        )}
      </Blatt>

      {/* 17 Befunde */}
      <Blatt ort={ort} nr={17} titel="Befunde, Chancen und Risiken">
        <div className="grid gap-x-8 lg:grid-cols-2 print:grid-cols-2">
          <div className="min-w-0"><p className={ETIKETT}>Chancen</p><Saetze liste={bw.chancen} /><p className={`${ETIKETT} mt-4`}>Risiken</p><Saetze liste={bw.risiken} /></div>
          <div className="min-w-0">
            <p className={ETIKETT}>Befunde der Jury, nicht eingehalten</p>
            <Saetze liste={(p?.befunde ?? []).filter(x => !x.ok).map(x => `${x.hart ? 'Verletzt' : 'Hinweis'}: ${x.regel}${x.wo ? ` (${x.wo})` : ''}. ${x.ist}, verlangt ${x.soll}.`)} />
            {p && p.befunde.every(x => x.ok) && <p className="text-sm">Alle {p.befunde.length} Befunde eingehalten.</p>}
            <p className={`${ETIKETT} mt-4`}>Offen</p>
            <Saetze liste={[...(v?.pruefen ?? []), ...(p?.offen ?? [])]} />
          </div>
        </div>
      </Blatt>

      {/* 18 Termine */}
      <Blatt ort={ort} nr={18} titel="Termine" unter={b.bauzeit ? `Rund ${de(b.bauzeit.gesamtWochen / 52, 1)} Jahre bis zum Bezug, davon ${de(b.bauzeit.bauWochen / 4.33)} Monate Bau. Annahme.` : undefined}>
        {b.bauzeit && (
          <ol className="space-y-1.5" aria-label="Bauzeitenplan">
            {b.bauzeit.balken.map(x => (
              <li key={x.name} className="grid grid-cols-[minmax(0,11rem)_minmax(0,1fr)] items-center gap-3 text-sm sm:grid-cols-[minmax(0,16rem)_minmax(0,1fr)]">
                <span className="min-w-0">{x.name}</span>
                <span className="relative block h-3">
                  {x.art === 'meilenstein'
                    ? <span className="absolute top-0 h-3 w-3 -translate-x-1/2 rotate-45 bg-foreground" style={{ left: `${(x.von / wochen) * 100}%` }} />
                    : <span className={`absolute inset-y-0 rounded-[1px] ${x.art === 'bau' ? 'bg-foreground' : 'bg-foreground/30'}`} style={{ left: `${(x.von / wochen) * 100}%`, width: `${Math.max(0.6, (x.dauer / wochen) * 100)}%` }} />}
                </span>
              </li>
            ))}
          </ol>
        )}
        <p className="text-xs text-muted-foreground">Annahme · Vorlauf 12 Monate, Planung und Bewilligung 6 Monate, Bau nach Bauzeitenplan eines Wohnhauses (52 Wochen) bis Holz-Hybrid mit 48 Wohnungen (28 Monate).</p>
      </Blatt>

      {/* 19 Freigabepunkte */}
      <Blatt ort={ort} nr={19} titel="Freigabepunkte">
        <dl>{b.freigabe.map(f => <div key={f.titel}>{zeile(f.titel, '', f.text)}</div>)}</dl>
        {nichtGeprueft('Energie (Nachweis, Heizung)')}
      </Blatt>

      {/* 20 Quellen */}
      <Blatt ort={ort} nr={20} titel="Quellen" unter={`${HINWEIS} Grundlagen: ${s.grundlagen.join('; ')}.`}>
        <ol className="columns-1 gap-8 text-xs lg:columns-2 print:columns-2">
          {fn.liste.map((t, i) => <li key={`n${i}`} className="mb-1 break-inside-avoid"><span className="tabular-nums text-muted-foreground">{i + 1}</span> {t}</li>)}
        </ol>
        <ol className="columns-1 gap-8 text-xs lg:columns-2 print:hidden">
          {b.quellen.filter(q => !fn.liste.includes(herkunft(q))).map((q, i) => <li key={i} className="mb-1 break-inside-avoid"><span className="text-muted-foreground">{ART[q.art]}</span> · {q.quelle}</li>)}
        </ol>
      </Blatt>
    </div>
  );
}
