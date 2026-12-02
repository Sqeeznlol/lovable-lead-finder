import { ExternalLink } from 'lucide-react';
import { KNOPF, KNOPF_HAUPT } from '@/components/rahmen';
import { FENSTER } from '@/lib/fenster';
import { belege, nichtMehrOeffentlich, type Gesuch } from '@/lib/baugesuch-belege';
import { parzelleLink, projektSatz, projektZaehlt, registerLink, type Projekt } from '@/lib/bauprojekt';
import { bauamtFuer } from '@/lib/bauamt';

const datum = (s: string) => new Date(s.slice(0, 10) + 'T00:00:00').toLocaleDateString('de-CH', { day: '2-digit', month: '2-digit', year: 'numeric' });

/**
 * Was auf der Parzelle schon geplant ist, über jeder eigenen Rechnung
 * (Julian, 18. November: «lueg dass bi publizierte Baugsuech mit eme
 * Button ufs Projekt zuegriffe werde chan. Nöd das Aurora rechnet und
 * debi gits es bewilligts Projekt mit anderne Zahle»).
 *
 * Zwei Quellen: das Gebäuderegister (projektierte, bewilligte und
 * begonnene Bauten mit ihren Zahlen, auch für Gesuche, die älter sind als
 * die geladenen) und das letzte Baugesuch auf der Parzelle. Der Knopf
 * führt aufs Amtsblatt, solange es die Publikation zeigt, danach auf den
 * Eintrag im Register.
 *
 * Seit dem 2. Dezember (Julian zur Parzelle 6425 in Kloten: «ist Bau
 * bewilligt, steht da; da muss auch der Link sein direkt in das Bauamt mit
 * der Ausschreibung») steht die Ausschreibung mit Datum, Nummer, Wortlaut
 * und Adresse da, auch wenn das Amtsblatt sie nach einem Jahr nicht mehr
 * zeigt, und daneben der Weg zum Bauamt der Gemeinde, wo dessen Seite
 * nachgesehen ist (bauamt.ts).
 */
export function ProjektHinweis({ projekt, gesuch, suche, wo = 'Die Rechnung', kanton, gemeinde }: {
  projekt: Projekt | null | undefined; gesuch?: Gesuch | null; wo?: string;
  /** Wie es um die Suche nach der Ausschreibung steht; ohne Angabe ist fertig gesucht. */
  suche?: 'laeuft' | 'gescheitert' | null;
  /** Für den Verweis ins Bauamt; ohne Angabe gilt die Gemeinde des Gesuchs. */
  kanton?: string | null; gemeinde?: string | null;
}) {
  if (!projekt && !gesuch) return null;
  const links = gesuch ? belege(gesuch) : [];
  const publikation = links.find(l => l.titel === 'Publikation im Amtsblatt');
  const pdf = links.find(l => l.titel === 'Publikation als PDF');
  const bau = projekt?.bauten.find(b => b.id && b.wohnungen) ?? projekt?.bauten.find(b => b.id);
  const register = bau?.id ? registerLink(bau.id) : gesuch?.egrid ? parzelleLink(gesuch.egrid) : null;
  const vorbei = gesuch ? nichtMehrOeffentlich(gesuch) : null;
  const haupt = publikation?.url ?? register;
  const zaehlt = projektZaehlt(projekt);
  const amt = bauamtFuer(kanton ?? gesuch?.kanton ?? null, gemeinde ?? gesuch?.gemeinde ?? null);
  // Die Ausschreibung in einem Satz: Datum, Nummer im Amtsblatt, Wortlaut, Adresse.
  const ausschreibung = gesuch
    ? `Ausschreibung vom ${datum(gesuch.publiziert_am)}${gesuch.publikation_nr ? ` (Amtsblatt ${gesuch.publikation_nr})` : ''}${gesuch.beschreibung ? `: ${gesuch.beschreibung}` : ''}${gesuch.adresse ? `, ${gesuch.adresse}` : ''}`
    : null;

  return (
    <section aria-label="Projekt auf dieser Parzelle" className="space-y-3 rounded-[3px] border border-accent/40 bg-accent/5 p-4">
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Projekt auf dieser Parzelle</p>
      {projekt ? (
        <p className="text-lg leading-snug">{projektSatz(projekt)}.</p>
      ) : (
        <p className="text-lg leading-snug">{ausschreibung}</p>
      )}
      <p className="text-sm text-muted-foreground">
        {projekt && <>Gebäuderegister des Bundes{projekt.stand ? `, Stand ${projekt.stand}` : ''}. </>}
        {zaehlt ? `${wo} rechnet mit diesen Zahlen, nicht mit der Formel.`
          : projekt ? 'Noch nicht bewilligt: gerechnet wird nach der Formel, das Projekt zeigt, was der Eigentümer plant.'
          : `${wo} kennt die Zahlen des Gesuchs nicht${haupt ? ': zuerst das Projekt ansehen' : ''}.`}
      </p>
      {projekt && ausschreibung && <p className="text-sm">{ausschreibung}.</p>}
      {(haupt || amt) && (
        <div className="flex flex-wrap gap-2 print:hidden">
          {haupt && <a className={KNOPF_HAUPT} href={haupt} target={FENSTER.portal}><ExternalLink className="h-4 w-4" /> Projekt ansehen</a>}
          {pdf && <a className={KNOPF} href={pdf.url} target={FENSTER.portal}>Publikation als PDF</a>}
          {publikation && register && <a className={KNOPF} href={register} target={FENSTER.portal}>Im Gebäuderegister</a>}
          {/* Zeigt das Amtsblatt die Ausschreibung nicht (mehr), führt der Weg ins Bauamt: Auskunft und laufende Ausschreibungen. */}
          {amt && !publikation && <a className={KNOPF} href={amt.auskunft} target={FENSTER.portal}>Bauamt {amt.gemeinde}</a>}
          {amt && !publikation && <a className={KNOPF} href={amt.ausschreibungen} target={FENSTER.portal}>Baupublikationen {amt.gemeinde}</a>}
        </div>
      )}
      {vorbei && gesuch?.publikation_id ? (
        <p className="text-xs text-muted-foreground">
          Das Amtsblatt zeigte die Ausschreibung bis {datum(vorbei)}; Pläne und Bewilligung liegen bei {amt ? `der ${amt.stelle}` : `der Gemeinde${gesuch.gemeinde ? ` ${gesuch.gemeinde}` : ''}`}.
        </p>
      ) : projekt && !gesuch && suche !== 'laeuft' ? (
        <p className="text-xs text-muted-foreground">
          {suche === 'gescheitert' ? 'Ob zu diesem Projekt eine Ausschreibung geladen ist, liess sich nicht nachsehen' : 'Zu diesem Projekt ist keine Ausschreibung geladen'}{amt ? `; Auskunft gibt die ${amt.stelle}` : ''}.
        </p>
      ) : null}
    </section>
  );
}
