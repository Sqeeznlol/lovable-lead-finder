import { Suspense, useState } from 'react';
import { ExternalLink, FileDown } from 'lucide-react';
import { Abschnitt, KNOPF, Reiter } from '@/components/rahmen';
import { Grundriss } from '@/components/architekt/Grundriss';
import { GrundrissGanz } from '@/components/architekt/GrundrissGanz';
import { gebaeudeVon } from '@/lib/architekt/projekt/namen';
import { ModellKnopf } from '@/components/architekt/ModellKnopf';
import { SchnittTreppe } from '@/components/architekt/SchnittTreppe';
import { GRUNDRISSE_FOLGEN } from '@/components/architekt/plan';
import { RECHNET_NOCH } from '@/lib/architekt/studie';
import { wohnungPlatz } from '@/lib/architekt/projekt/aussenplatz';
import { schnittB, schnittmarken } from '@/lib/architekt/projekt/schnitt-b';
import type { ProjektErgebnis } from '@/lib/architekt/projekt';
import type { Befund, Bauprojekt as Projekt, Flaechen } from '@/lib/architekt/projekt/typen';
import type { WandArt } from '@/lib/architekt/projekt/wand';
import type { Variante } from '@/lib/architekt/typen';
import { FENSTER } from '@/lib/fenster';
import { nachladen } from '@/lib/neue-fassung';

// Die Visualisierung kommt mit ihrem eigenen Programmteil; Three.js lädt sie erst auf Knopfdruck.
const VISUALISIERUNG_AN = false;
const Visualisierung = nachladen(() => import('@/components/architekt/Visualisierung'), 'Visualisierung');

/**
 * Die Tafel «Bauprojekt» unter dem Schnitt (Stufe 3 des Auitekts): je Haus
 * und Geschoss der Grundriss, darunter Wohnungsliste, Flächen nach SIA 416
 * und die Befunde mit ihrer Quelle. Die Seite rechnet nichts; das Projekt
 * kommt fertig aus dem Worker (plan.ts).
 *
 * Rote Befunde stehen über dem Plan: ein fertig aussehender Plan darf nicht
 * verdecken, was an ihm nicht stimmt.
 */
const ETIKETT = 'text-[11px] uppercase tracking-wide text-muted-foreground';
const TAFEL = 'rounded-[3px] border bg-card';
const de = (n: number, s = 0) => n.toLocaleString('de-CH', { minimumFractionDigits: s, maximumFractionDigits: s });
const m2 = (n: number) => `${de(n)} m²`;

const quelleText = (b: Befund) => `${b.quelle.art} · ${b.quelle.text}`;

export function BefundZeile({ b }: { b: Befund }) {
  const zeichen = b.ok ? 'eingehalten' : b.hart ? 'verletzt' : 'Hinweis';
  return (
    <li className="space-y-0.5 px-3 py-2 text-sm">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <span className="min-w-0 font-medium">{b.regel}</span>
        <span className={`ml-auto text-xs ${b.ok ? 'text-muted-foreground' : b.hart ? 'font-medium text-destructive' : 'text-foreground'}`}>{zeichen}</span>
      </div>
      <p className="tabular-nums">{b.ist} <span className="text-muted-foreground">· verlangt {b.soll}</span></p>
      <p className="text-xs text-muted-foreground">
        {b.quelle.url
          ? <a href={b.quelle.url} target={FENSTER.extern} className="inline-flex min-h-11 items-center gap-1 underline-offset-2 hover:underline">{quelleText(b)} <ExternalLink className="h-3 w-3 shrink-0" aria-hidden /></a>
          : quelleText(b)}
      </p>
    </li>
  );
}

function FlaechenTafel({ f }: { f: Flaechen }) {
  const zeilen: [string, number, string][] = [
    ['Hauptnutzfläche (HNF)', f.HNF, 'Wohnen/Essen/Küche und Zimmer'],
    ['Nebennutzfläche (NNF)', f.NNF, 'Bad, Dusche/WC, Reduit, Ankleide'],
    ['Verkehrsfläche (VF)', f.VF, 'Treppenhaus, Lift, Korridore'],
    ['Funktionsfläche (FF)', f.FF, 'Schächte und Technik'],
    ['Loggien (Aussenfläche)', f.AF, 'im Haus, nicht beheizt'],
    ['Konstruktionsfläche (KF)', f.KF, 'Aussen- und Innenwände'],
  ];
  return (
    <dl className={`divide-y ${TAFEL}`}>
      {zeilen.map(([t, w, h]) => (
        <div key={t} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 px-3 py-2 text-sm">
          <dt className="min-w-0">{t}</dt>
          <dd className="ml-auto font-medium tabular-nums">{m2(w)} <span className="font-normal text-muted-foreground">· {de((w / f.GF) * 100)} %</span></dd>
          <dd className="basis-full">
            <span className="relative block h-1.5 w-full overflow-hidden rounded-[1px] bg-foreground/10" aria-hidden>
              <span className="absolute inset-y-0 left-0 bg-foreground/70" style={{ width: `${Math.min(100, (w / f.GF) * 100)}%` }} />
            </span>
          </dd>
          <dd className="basis-full text-xs text-muted-foreground">{h}</dd>
        </div>
      ))}
      <div className="flex flex-wrap items-baseline gap-x-4 px-3 py-2 text-sm">
        <dt className="font-medium">Geschossfläche (GF)</dt>
        <dd className="ml-auto font-medium tabular-nums">{m2(f.GF)}</dd>
        <dd className="basis-full text-xs text-muted-foreground">SIA 416: die Summe der Zeilen darüber; berechnet aus den gezeichneten Räumen, Wände als Rest.</dd>
      </div>
    </dl>
  );
}

export function Bauprojekt({ projekt, variante, name, kanton, folgt = false }: { /** Es rechnet noch etwas: Planset und 3D-Modell gibt es erst danach. */ folgt?: boolean; projekt: ProjektErgebnis; variante: Variante; name: string; kanton: string | null | undefined }) {
  const [hausNr, setHausNr] = useState(0);
  const [geschossWahl, setGeschossWahl] = useState<string | null>(null);
  const [laedt, setLaedt] = useState<'pdf' | null>(null);
  if ('grund' in projekt) {
    return (
      <Abschnitt titel="Bauprojekt" unter={`Variante «${variante.titel}»`}>
        <p className={`${TAFEL} p-4 text-sm text-muted-foreground`}>{/^Zu dieser/.test(projekt.grund) || projekt.grund === GRUNDRISSE_FOLGEN || projekt.grund === RECHNET_NOCH ? projekt.grund : `Kein Grundriss: ${projekt.grund}`}</p>
      </Abschnitt>
    );
  }
  const p: Projekt = projekt;
  const haus = p.haeuser[Math.min(hausNr, p.haeuser.length - 1)];
  const geschoss = haus.grundrisse.find(g => g.kurz === geschossWahl) ?? haus.grundrisse.find(g => g.geschoss.art === 'voll') ?? haus.grundrisse[0];
  const n = p.wohnungen.length;
  // Ein gegliedertes Haus zuerst ganz, alle Teile in einem Plan; darunter jeder Teil mit seinen Massen und Nachweisen.
  const gebaeude = gebaeudeVon(p.haeuser.map(h => h.koerper)).find(g => g.teile.length > 1 && g.teile.includes(p.haeuser.indexOf(haus))), ganz = (gebaeude?.teile ?? []).flatMap(i => { const g = p.haeuser[i].grundrisse.find(x => x.kurz === geschoss.kurz); return g ? [{ haus: p.haeuser[i], geschoss: g }] : []; });
  const mixText = p.mix.map(x => `${x.anzahl} × ${de(x.zimmer, 1)}`).join(', ');
  const rot = p.befunde.filter(b => b.hart && !b.ok);
  const hinweise = p.befunde.filter(b => !b.hart && !b.ok);
  const satz = `${n} ${n === 1 ? 'Wohnung' : 'Wohnungen'} (${mixText} Zimmer) mit ${m2(p.flaechen.HNF)} Hauptnutzfläche nach SIA 416, ${de((p.flaechen.HNF / p.flaechen.GF) * 100)} % der Geschossfläche. Die Studie schätzte ${m2(variante.hnf)} (Annahme ${de(0.77 * 100)} % der Fläche innerhalb der Aussenwand).`;

  const pdf = async () => {
    setLaedt('pdf');
    try { const { plansetSpeichern } = await import('@/components/architekt/planset'); await plansetSpeichern(p, variante, name); } finally { setLaedt(null); }
  };

  return (
    <Abschnitt titel="Bauprojekt" unter={`Variante «${variante.titel}» · erste Projektstudie, ersetzt kein Baugesuch`}>
      <p className="text-[15px]">{satz}</p>
      {rot.length > 0 && (
        <div className={`${TAFEL} border-destructive/50`}>
          <p className="px-3 pt-2 text-sm font-medium text-destructive">{rot.length === 1 ? 'Eine Regel ist verletzt' : `${rot.length} Regeln sind verletzt`}</p>
          <ul className="divide-y">{rot.map((b, i) => <BefundZeile key={`${i} ${b.regel}`} b={b} />)}</ul>
        </div>
      )}
      <div className="flex flex-wrap gap-2 print:hidden">
        <button type="button" className={KNOPF} onClick={pdf} disabled={folgt || laedt === 'pdf'}><FileDown className="h-4 w-4" aria-hidden /> {folgt ? 'Planset folgt' : laedt === 'pdf' ? 'Wird erstellt …' : 'Planset als PDF'}</button>
        <ModellKnopf folgt={folgt} projekt={p} variante={variante} name={name} />
      </div>

      {/* 24. Dezember, Julian zu den Bildern «Vom Garten auf Augenhöhe»: dieselbe Kiste mit Flachdach wie in den
          Ansichten. Ausgeblendet, bis die Hülle aus Recht und Nachbarn geprüft ist. */}
      {VISUALISIERUNG_AN && (
        <Suspense fallback={<p className="text-sm text-muted-foreground">Visualisierung wird geladen …</p>}>
          <Visualisierung projekt={p} variante={variante} name={name} />
        </Suspense>
      )}

      <div className={`${TAFEL} space-y-3 p-3 sm:p-4`}>
        {p.haeuser.length > 1 && (
          <div className="print:hidden"><Reiter<string> wahl={String(hausNr)} setWahl={x => { setHausNr(Number(x)); setGeschossWahl(null); }} optionen={p.haeuser.map((h, i) => ({ wert: String(i), titel: h.name }))} /></div>
        )}
        <div className="print:hidden"><Reiter<string> wahl={geschoss.kurz} setWahl={setGeschossWahl} optionen={haus.grundrisse.map(g => ({ wert: g.kurz, titel: g.kurz, zahl: g.wohnungen.length }))} /></div>
        {ganz.length > 1 && (
          <div className="space-y-1.5">
            <p className={ETIKETT}>Ganzes Haus · {geschoss.geschoss.name}</p>
            <GrundrissGanz teile={ganz} titel={`Grundriss ${geschoss.geschoss.name}, ganzes Haus`} />
          </div>
        )}
        <div>
          <p className={ETIKETT}>{haus.name} · {geschoss.geschoss.name} · Grundriss</p>
          <p className="text-sm text-muted-foreground">{haus.typText}. Achsen der tragenden Wände {haus.achsen.slice(1).map((x, i) => de(x - haus.achsen[i], 2)).join(' · ')} m.</p>
        </div>
        <Grundriss haus={haus} geschoss={geschoss} marken={schnittmarken(haus, hausNr === 0)} sitzplaetze={!!geschoss.garten?.length} titel={`Grundriss ${geschoss.geschoss.name}, ${haus.name}: ${geschoss.wohnungen.length} ${geschoss.wohnungen.length === 1 ? 'Wohnung' : 'Wohnungen'}`} kanton={kanton} />
        {(() => { const b = schnittB(haus, variante.ort?.gelaende, undefined, p.haeuser); return b ? <SchnittTreppe s={b} titel={`Schnitt B–B durch das Treppenhaus, ${haus.name}`} /> : null; })()}
        {geschoss.hinweise.length > 0 && <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">{[...new Set(geschoss.hinweise)].map(h => <li key={h}>{h}</li>)}</ul>}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="min-w-0 space-y-1.5">
          <p className={ETIKETT}>Wohnungsliste</p>
          <ul className={`divide-y ${TAFEL} text-sm`}>
            <li className="hidden grid-cols-[1fr_5rem_4rem_5rem_4.5rem] gap-2 px-3 py-2 text-xs text-muted-foreground sm:grid">
              <span>Nr. · Geschoss</span><span className="text-right">Zimmer</span><span className="text-right">Aussen</span><span className="text-right">HNF</span><span className="text-right">Richtung</span>
            </li>
            {p.wohnungen.map(w => (
              <li key={w.nr} className="grid grid-cols-[1fr_auto] gap-x-3 px-3 py-2 sm:grid-cols-[1fr_4.5rem_4rem_4.5rem_7rem] sm:gap-2">
                <span className="min-w-0 font-medium">{w.nr}<span className="font-normal text-muted-foreground sm:hidden"> · {de(w.zimmer, 1)} Zi</span><span className="hidden font-normal text-muted-foreground sm:inline"> · {w.geschoss}</span></span>
                <span className="hidden text-right tabular-nums sm:block">{de(w.zimmer, 1)} Zi</span>
                <span className="hidden text-right tabular-nums text-muted-foreground sm:block">{w.balkon > 0 ? m2(w.balkon) : '–'}</span>
                <span className="text-right font-medium tabular-nums">{m2(w.hnf)}</span>
                <span className="hidden text-right text-sm text-muted-foreground sm:block">{w.ausrichtung.join(' ')}</span>
                <span className="col-span-2 text-xs text-muted-foreground sm:hidden">{w.geschoss}{w.aussenplatz ? ` · ${wohnungPlatz(w)} ${m2(w.balkon)}` : ''} · Fenster {w.ausrichtung.join(' ')}</span>
              </li>
            ))}
            <li className="flex items-baseline justify-between px-3 py-2 font-medium"><span>{n} Wohnungen</span><span className="tabular-nums">{m2(p.flaechen.HNF)}</span></li>
          </ul>
          <p className="text-xs text-muted-foreground">HNF nach SIA 416: Wohnen/Essen/Küche und Zimmer, ohne Bad, Reduit, Korridor und Aussenraum. Aussen: Sitzplatz, Loggia, Balkon oder Dachterrasse. Richtung: wohin die Wohnräume Fenster haben.</p>
        </div>
        <div className="min-w-0 space-y-1.5">
          <p className={ETIKETT}>Flächen nach SIA 416</p>
          <FlaechenTafel f={p.flaechen} />
          {p.garage && <p className="text-sm">{p.garage.satz} Abstellräume: {m2(p.garage.keller.m2)} für {p.garage.keller.anzahl} Wohnungen (8 m² je Wohnung, bis zwei Zimmer 5 m²; {kanton === 'SZ' ? 'Annahme nach Zürcher Praxis' : 'BBV I § 39'}); {p.garage.keller.gezeichnet ? <>im gezeichneten Untergeschoss haben rund {m2(p.garage.keller.platz)} Platz, der Rest dient Velos und Technik.</> : 'ein Untergeschoss ist nicht gezeichnet, sie haben keinen Platz.'}</p>}
        </div>
      </div>

    </Abschnitt>
  );
}

/** Die Annahmen des Projekts, im Aufklapper «Annahmen» am Schluss der Studie (roter Faden, Paket 8). */
export function ProjektAnnahmen({ projekt: p }: { projekt: Projekt }) {
  return (
    <div className="space-y-1.5">
      <p className={ETIKETT}>Projekt</p>
      <ul className="space-y-2 text-sm">{p.annahmen.map((a, i) => <li key={`${i} ${a.titel}`}><span className="font-medium">{a.titel}:</span> {a.wert}<span className="block text-xs text-muted-foreground">{a.herkunft.quelle}</span></li>)}</ul>
    </div>
  );
}

/** Was am Projekt offen ist und alle Befunde mit Quelle, im Aufklapper «Noch offen» am Schluss der Studie. */
export function ProjektOffen({ projekt: p }: { projekt: Projekt }) {
  const rot = p.befunde.filter(b => b.hart && !b.ok);
  const hinweise = p.befunde.filter(b => !b.hart && !b.ok);
  return (
    <>
      {p.offen.length > 0 && (
        <div className="space-y-1.5">
          <p className={ETIKETT}>Was das Projekt offen lässt</p>
          <ul className="list-disc space-y-1 pl-5 text-sm">{[...new Set(p.offen)].map(s => <li key={s}>{s}</li>)}</ul>
        </div>
      )}
      <div className="space-y-1.5">
        <p className={ETIKETT}>Befunde mit Quelle · {p.befunde.length}</p>
        {hinweise.length > 0 && <p className="text-sm text-muted-foreground">{hinweise.length} {hinweise.length === 1 ? 'Hinweis' : 'Hinweise'}: Empfehlungen und Annahmen, die der Plan nicht ganz hält.</p>}
        <ul className="divide-y rounded-[3px] border">{[...rot, ...hinweise, ...p.befunde.filter(b => b.ok)].map((b, i) => <BefundZeile key={`${i} ${b.regel}`} b={b} />)}</ul>
      </div>
    </>
  );
}
