import { Suspense, useEffect, useRef, useState } from 'react';
import { nachladen } from '@/lib/neue-fassung';
import { Building2, X, Shield, Share, Plus, Map, Target, BarChart3, Gauge, HardHat, MoreHorizontal, Briefcase, LogOut, Orbit, CalendarDays, Inbox, Combine, Flame, Search, Calculator, FolderOpen, Box } from 'lucide-react';
import { ALLE_ZIELE, HAUPTREITER, MEHR_ZIELE, hauptVon, eintragVon, istTab, zielVon, type HauptId, type Tab } from '@/lib/navigation';
import { AuitektSymbol } from '@/components/architekt/AuitektSymbol';
import { ThemeToggle } from '@/components/ThemeToggle';
import { KontoMenu } from '@/components/KontoMenu';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from '@/hooks/use-toast';
import { useParzelleZuEgrid } from '@/lib/egrid';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { PropertyDetailDialog } from '@/components/PropertyDetailDialog';
import { useSchliessen, useUrlWert } from '@/hooks/use-url-wert';
import { useStudieInAdresse } from '@/components/architekt/adresse';
import { Skeleton } from '@/components/ui/skeleton';
const Auswertung = nachladen(() => import('@/components/Auswertung'), 'Auswertung');
const Arrondierung = nachladen(() => import('@/components/Arrondierung'), 'Arrondierung');
const Leads = nachladen(() => import('@/components/Leads'), 'Leads');
const Cockpit = nachladen(() => import('@/components/Cockpit'), 'Cockpit');
const LeadListen = nachladen(() => import('@/components/LeadListen'), 'LeadListen');
const Baugesuche = nachladen(() => import('@/components/Baugesuche'), 'Baugesuche');
const Gelegenheiten = nachladen(() => import('@/components/Gelegenheiten'), 'Gelegenheiten');
const Karte3DSeite = nachladen(() => import('@/components/karte3d/Karte3DSeite'), 'Karte3DSeite');
const Kalender = nachladen(() => import('@/components/Kalender'), 'Kalender');
const Suche = nachladen(() => import('@/components/Suche'), 'Suche');
const CalcYouLater = nachladen(() => import('@/components/CalcYouLater'), 'CalcYouLater');
const ParzellenNachWunsch = nachladen(() => import('@/components/ParzellenNachWunsch'), 'ParzellenNachWunsch');
// Die Karte zieht Leaflet nach -- das gehoert nicht ins erste
// Buendel, sondern wird geholt, wenn jemand den Reiter oeffnet.
const Karte = nachladen(() => import('@/components/Karte'), 'Karte');
// Was nur ein Reiter braucht, kommt erst mit dem Reiter: das erste
// Bündel trägt nur den Rahmen und das Cockpit.
const Zentrale = nachladen(() => import('@/components/Zentrale'), 'Zentrale');
const Admin = nachladen(() => import('@/components/Admin'), 'Admin');
// Die Studie (Volumenstudie) rechnet mit Flächen und bringt dafür eine eigene Bibliothek mit: erst, wenn jemand sie öffnet.
const Studie = nachladen(() => import('@/components/architekt/Studie'), 'Studie');
// Der Aui-Bericht (?bericht=): Studie und CALC als Entwicklungsdossier, gerechnet wie die Studie, erst auf Aufruf.
const Bericht = nachladen(() => import('@/components/bericht/Bericht'), 'Bericht');
const AuitektStart = nachladen(() => import('@/components/architekt/AuitektStart'), 'AuitektStart');
import { Parzellensuche } from '@/components/Parzellensuche';
import { useCanton } from '@/hooks/use-canton';
import { AdminZugang } from '@/components/AdminZugang';
import { Auffang } from '@/components/Auffang';
import { useAuth } from '@/hooks/use-auth';
import { usePlatform } from '@/hooks/use-platform';

// Frühere Reiter, deren Links weiter gelten: «Nachbarschaft» steht seit dem
// 22. November oben in «Arrondierung» (Julian: «mach Nachbarschaft und
// Arrondierung zusammen»).
const FRUEHER: Record<string, Tab> = { nachbarschaft: 'arrondierung' };

// Die Akquise mit ihren Reitern (Übersicht, Abfrage, Gebäudesuche,
// Nummern, Pipedrive und die stillgelegten) ist seit dem 7. November ein
// eigenes Programm, getrennt von dieser Webseite (src/App.tsx).
type Zeichen = React.ComponentType<{ className?: string }>;
type Eintrag = { id: Tab; label: string; icon: Zeichen };

// Welche Bereiche zu welchem der fünf Hauptreiter gehören, steht in
// src/lib/navigation.ts (roter Faden, Paket 1); hier nur die Symbole.
const SYMBOL: Record<Tab, Zeichen> = {
  cockpit: Gauge, suche: Search, karte: Map, karte3d: Box, wunsch: FolderOpen, gelegenheiten: Target,
  baugesuche: HardHat, leadlisten: Flame, arrondierung: Combine, calc: Calculator, auitekt: AuitektSymbol,
  leads: Inbox, auswertung: BarChart3, zentrale: Briefcase, admin: Shield, kalender: CalendarDays,
};
const HAUPT_SYMBOL: Record<HauptId, Zeichen> = { cockpit: Gauge, finden: Map, rechnen: Calculator, leads: Inbox, mehr: MoreHorizontal };
const mitSymbol = (z: { id: Tab; label: string }): Eintrag => ({ ...z, icon: SYMBOL[z.id] });
const tabs: Eintrag[] = ALLE_ZIELE.map(mitSymbol);
// Gewischt wird zwischen den vier Hauptreitern vor «Mehr».
const WISCH_REITER = HAUPTREITER.filter(h => h.id !== 'mehr');

/** Ein Punkt der Leiste: ab 1280 px mit Namen, darunter nur das Zeichen, der Name beim Überfahren und bei Tastaturfokus. */
function LeistenPunkt({ t, an, onClick, imRollbereich }: { t: Eintrag; an: boolean; onClick: () => void; imRollbereich?: boolean }) {
  // Im rollbaren Teil der Leiste schneidet der Rand das eigene Namensschild
  // ab; dort zeigt der Browser den Namen.
  return (
    <button type="button" onClick={onClick} aria-label={t.label} aria-current={an ? 'page' : undefined} title={imRollbereich ? t.label : undefined}
            className={`group relative grid h-11 w-11 shrink-0 place-items-center rounded-[3px] transition-colors xl:flex xl:w-full xl:items-center xl:gap-3 xl:px-3 ${an ? 'bg-foreground text-background' : 'text-muted-foreground hover:bg-secondary hover:text-foreground'}`}>
      <t.icon className="h-5 w-5 shrink-0" />
      <span className="hidden min-w-0 truncate text-sm font-medium xl:inline">{t.label}</span>
      {!imRollbereich && <span className="pointer-events-none absolute left-full top-1/2 z-50 ml-3 -translate-y-1/2 whitespace-nowrap rounded-[3px] bg-foreground px-2.5 py-1.5 text-xs font-medium text-background opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 xl:hidden">
        {t.label}
      </span>}
    </button>
  );
}

/** Karte und 3D-Karte sind ein Eintrag (19. Dezember): «2D / 3D» in der Suchleiste beider Karten, damit er nichts verdeckt. */
function KartenUmschalter({ aktiv, gehe }: { aktiv: Tab; gehe: (t: Tab) => void }) {
  const knopf = (t: Tab, label: string) => (
    <button type="button" onClick={() => gehe(t)} aria-pressed={aktiv === t}
            className={`min-h-11 min-w-11 px-3 text-sm font-medium ${aktiv === t ? 'bg-[#111] text-white' : 'text-[#111] hover:bg-[#f2f2f2]'}`}>{label}</button>
  );
  return (
    <div role="group" aria-label="Kartenansicht" className="flex shrink-0 rounded-[3px] border border-[#d8d8d8] bg-white text-[#111]">
      {knopf('karte', '2D')}{knopf('karte3d', '3D')}
    </div>
  );
}

/** Die Unterreiter eines Hauptreiters über der Arbeit: umbrechend, nie verdeckt rollend (Regel 3.3). */
function Unterreiter({ eintraege, aktiv, gehe }: { eintraege: Eintrag[]; aktiv: Tab; gehe: (t: Tab) => void }) {
  return (
    <nav aria-label="Unterreiter" className="mb-5 flex flex-wrap gap-2">
      {eintraege.map(t => (
        <button key={t.id} type="button" onClick={() => gehe(t.id)} aria-current={aktiv === t.id ? 'page' : undefined}
                className={`inline-flex min-h-11 items-center gap-2 rounded-[3px] border px-3 text-sm font-medium ${aktiv === t.id ? 'border-foreground bg-foreground text-background' : 'bg-card text-foreground hover:bg-secondary'}`}>
          <t.icon className="h-4 w-4 shrink-0" /> {t.label}
        </button>
      ))}
    </nav>
  );
}

export default function Index() {
  const { bereich } = useParams();
  const navigate = useNavigate();
  const active: Tab = istTab(bereich) ? bereich : (bereich && FRUEHER[bereich]) || 'cockpit';
  // Ein alter Link zeigt gleich den neuen Ort, auch in der Adresszeile.
  useEffect(() => {
    if (bereich && FRUEHER[bereich]) navigate(`/${FRUEHER[bereich]}${window.location.search}`, { replace: true });
  }, [bereich, navigate]);
  // Ein Fondsmanager-Konto gehört nach Wohntraums (/fonds) und sieht
  // die interne Oberfläche nie.
  const { data: fondsmanager } = useQuery({
    queryKey: ['ist-fondsmanager'],
    queryFn: async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const r = await (supabase as any).rpc('ist_fondsmanager');
      return r.error ? false : Boolean(r.data);
    },
    staleTime: 10 * 60 * 1000,
  });
  useEffect(() => { if (fondsmanager) navigate('/fonds', { replace: true }); }, [fondsmanager, navigate]);
  // Die Objektansicht einer Parzelle -- eine für alle Bereiche, offen
  // über ?parzelle=..., damit auch sie "Zurück" kennt.
  const [parzelle] = useUrlWert('parzelle');
  const parzelleZu = useSchliessen('parzelle');
  // ?egrid=... öffnet dieselbe Objektansicht: aufgelöst und durch ?parzelle= ersetzt.
  const [egridWert] = useUrlWert('egrid');
  const [, setSuche] = useSearchParams();
  const egridAufloesung = useParzelleZuEgrid(egridWert);
  useEffect(() => {
    if (!egridWert || egridAufloesung.isLoading) return;
    const id = egridAufloesung.data;
    setSuche(alt => { const neu = new URLSearchParams(alt); neu.delete('egrid'); if (id) neu.set('parzelle', id); return neu; }, { replace: true });
    if (!id) toast({ title: 'Diese Parzelle ist nicht im Bestand', description: 'Aurora führt Zürich und Thurgau.' });
  }, [egridWert, egridAufloesung.isLoading, egridAufloesung.data, setSuche]);
  // Die Studie zu einer Parzelle (?studie=EGRID oder E,N) steht allein, an der Stelle des Reiters: wie eine offene
  // Kalkulation, und «Zurück» schliesst sie samt den dazugenommenen Nachbarn (?dazu=).
  const { studie, schliessen: studieSchliessen } = useStudieInAdresse();
  // Der Bericht steht wie die Studie allein; «Zurück» schliesst ihn mit einem Schritt im Verlauf.
  const [bericht] = useUrlWert('bericht');
  const berichtSchliessen = useSchliessen('bericht');
  // Über einer offenen Studie steht der Bericht (aus ihr geöffnet): «Zurück» führt in die Studie.
  const offen = bericht ?? studie;
  // Sie beginnt oben: wer weit unten in einer Kalkulation «Studie» tippt, stünde sonst mitten in der Studie.
  useEffect(() => { if (offen) window.scrollTo({ top: 0 }); }, [offen]);
  const [mehrAuf, setMehrAuf] = useState(false);
  const { current: kantonJetzt } = useCanton();
  const [wisch, setWisch] = useState<{ x: number; y: number } | null>(null);
  const { user, signOut } = useAuth();
  const konto = user?.email?.split('@')[0] ?? '';
  const platform = usePlatform();
  const [showInstallHint, setShowInstallHint] = useState(false);

  useEffect(() => {
    if (platform.shouldPromptInstall && !sessionStorage.getItem('bauraum-install-hint-dismissed')) {
      const t = setTimeout(() => setShowInstallHint(true), 1200);
      return () => clearTimeout(t);
    }
  }, [platform.shouldPromptInstall]);

  const dismissInstallHint = () => {
    sessionStorage.setItem('bauraum-install-hint-dismissed', '1');
    setShowInstallHint(false);
  };

  const gehe = (t: Tab, suche = '') => { navigate((t === 'cockpit' ? '/' : `/${t}`) + suche); setMehrAuf(false); window.scrollTo({ top: 0 }); };
  // Ein Hauptreiter führt mit einem Tipp dorthin zurück, wo man in ihm zuletzt war (etwa die Karte in «Finden»).
  const haupt = hauptVon(active);
  const zuletzt = useRef<Partial<Record<HauptId, Tab>>>({});
  useEffect(() => { zuletzt.current[hauptVon(active).id] = active; }, [active]);
  const geheHaupt = (id: HauptId) => gehe(zielVon(HAUPTREITER.find(h => h.id === id)!, zuletzt.current));
  // Wischen auf dem iPhone: links/rechts wechselt zwischen den vier
  // Hauptreitern vor «Mehr». Nur waagrecht und deutlich -- sonst
  // stört es das Scrollen. Auf der Karte nicht: dort wischt man die Karte.
  const wischEnde = (e: React.TouchEvent) => {
    // In der Studie auch nicht: wer über den Lageplan wischt, will nicht den Reiter wechseln und sie damit schliessen.
    if (!wisch || active === 'karte' || offen) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - wisch.x, dy = t.clientY - wisch.y;
    setWisch(null);
    if (Math.abs(dx) < 80 || Math.abs(dy) > Math.abs(dx) * 0.6) return;
    const i = WISCH_REITER.findIndex(h => h.id === haupt.id);
    if (i < 0) return;
    const j = i + (dx < 0 ? 1 : -1);
    if (j >= 0 && j < WISCH_REITER.length) geheHaupt(WISCH_REITER[j].id);
  };
  // Die Karten füllen den Bildschirm: ohne Kopfzeile und Ränder.
  const karteAktiv = !offen && (active === 'karte' || active === 'karte3d');
  // Der gewählte Punkt steht nie halb am Rand der Leiste (22. November,
  // Julian: «abgehackt»): ist die Leiste niedriger als ihr Inhalt, rollt
  // sie ihn ganz ins Bild. Nur die Leiste rollt, nicht die Seite.
  const leiste = useRef<HTMLElement>(null);
  useEffect(() => {
    const n = leiste.current, el = n?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!n || !el) return;
    const r = el.getBoundingClientRect(), l = n.getBoundingClientRect();
    const oben = n.scrollTop + r.top - l.top - 8, unten = oben + r.height + 16 - n.clientHeight;
    if (n.scrollTop > oben) n.scrollTop = oben;
    else if (n.scrollTop < unten) n.scrollTop = unten;
  }, [active]);
  const titel = tabs.find(t => t.id === eintragVon(active))?.label ?? '';

  return (
    <div className="flex min-h-safe-screen bg-background">
      {/* Ein Fehler in der Objektansicht darf nicht die ganze Seite weiss
          werden lassen (gemessen mit tools/reiter-pruefen.cjs). */}
      <Auffang key={parzelle ?? 'zu'} bereich="Die Objektansicht">
        <PropertyDetailDialog id={parzelle} onClose={parzelleZu} />
      </Auffang>

      {/* Schmale Leiste nur mit Symbolen, wie in der Vorlage (DESIGN.md):
          der aktive Punkt als schwarzes Quadrat. Der Name steht beim
          Überfahren daneben und für Screenreader im Knopf. */}
      <aside className="sticky top-0 hidden h-screen w-[76px] shrink-0 flex-col items-center border-r bg-card py-5 lg:flex xl:w-60 xl:items-stretch xl:px-3">
        <button type="button" onClick={() => gehe('cockpit')} aria-label="Cockpit"
                className="mb-3 grid h-11 w-11 shrink-0 place-items-center rounded-[3px] text-foreground xl:ml-1">
          <Building2 className="h-7 w-7" strokeWidth={2.2} />
        </button>
        {/* Nur senkrecht rollbar: die Namensschilder ragten seitlich hinaus,
            und ein schräges Wischen auf dem Trackpad schob alle Symbole
            165 px aus dem Bild (22. November, Julian: «manchmal verschwindet
            das links beim Scrollen»). */}
        <nav ref={leiste} className="relative flex min-h-0 flex-1 flex-col items-center gap-1 xl:items-stretch overflow-y-auto overflow-x-hidden overscroll-contain py-1 no-scrollbar" aria-label="Hauptnavigation">
          {/* Die fünf Hauptreiter als Gruppen; ab 1280 px mit Text und Titel, darunter getrennt durch einen Strich. */}
          {HAUPTREITER.map((h, hi) => (
            <div key={h.id} className={`flex w-full flex-col items-center gap-1 xl:items-stretch ${hi > 0 ? 'mt-2 border-t pt-2' : ''}`}>
              {/* Ein Titel nur, wo er mehr als einen Bereich trägt: «Cockpit» über «Cockpit» stünde doppelt. */}
              {h.eintraege.length > 1 && <p className="hidden px-3 pb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground xl:block">{h.label}</p>}
              {h.eintraege.map(z => (
                <LeistenPunkt key={z.id} t={mitSymbol(z)} an={eintragVon(active) === z.id} onClick={() => gehe(z.id)} imRollbereich />
              ))}
            </div>
          ))}
        </nav>
        <div className="flex flex-col items-center gap-1 pt-3 xl:items-stretch">
          {/* Wohntraums ist ein eigenes Programm für Fondsleitungen --
              darum abgesetzt, unten, und es öffnet eine eigene Adresse. */}
          <LeistenPunkt t={{ id: 'admin', label: 'Wohntraums · Fonds', icon: Orbit }} an={false} onClick={() => navigate('/fonds')} />
          <LeistenPunkt t={{ id: 'admin', label: 'Abmelden', icon: LogOut }} an={false} onClick={() => void signOut()} />
        </div>
      </aside>

      <main className="flex min-w-0 flex-1 flex-col" onTouchStart={e => setWisch({ x: e.touches[0].clientX, y: e.touches[0].clientY })} onTouchEnd={wischEnde}>
        {/* Kopfzeile wie in der Vorlage: links die Suche (Parzelle,
            EGRID, Adresse), rechts die Hauptaktion und das Konto. Auf
            dem Handy Zeichen und Titel. Deckend, ohne Weichzeichner:
            Text bleibt scharf (DESIGN.md). */}
        {!karteAktiv && (
          <header className="sticky top-0 z-30 border-b bg-background pt-[env(safe-area-inset-top)] lg:border-b-0">
            <div className="flex h-16 items-center gap-3 px-4 lg:h-[76px] lg:px-10">
              <span className="grid h-9 w-9 place-items-center rounded-[3px] bg-foreground text-background lg:hidden">
                <Building2 className="h-5 w-5" />
              </span>
              <span className="min-w-0 shrink truncate text-lg font-semibold lg:hidden">{bericht ? 'Aui-Bericht' : studie ? 'Auitekt' : titel}</span>
              <div className="relative hidden h-11 w-[380px] lg:block">
                <div className="absolute inset-x-0 top-0 z-40"><Parzellensuche kanton={kantonJetzt} /></div>
              </div>
              {/* min-w-0: ohne darf der Kasten nicht schmaler werden als die
                  Kantone, das Wischen greift nie, und auf dem iPhone lag die
                  Kopfzeile 190 px über dem Rand (gemessen 3. November). */}
              {/* Auf dem iPhone gibt der Titel nach, nicht die Knöpfe: seit
                  dem Zeichen der Suche schob ein langer Titel («Mögliche
                  Arrondierungen») das Konto 10 px über den Rand (Reiter
                  prüfen, 16. November). */}
              <div className="ml-auto flex shrink-0 items-center gap-3 lg:min-w-0 lg:shrink">
                {/* Auf dem iPhone fehlt die Leiste links: die Suche steht hier, von jeder Seite aus erreichbar. */}
                {active !== 'suche' && (
                  <button type="button" onClick={() => gehe('suche')} aria-label="Suche"
                          className="grid h-11 w-11 shrink-0 place-items-center rounded-[3px] text-foreground hover:bg-secondary lg:hidden">
                    <Search className="h-5 w-5" />
                  </button>
                )}
                {/* «Neue Kalkulation» steht einmal im Kopf von «Rechnen», sonst als Hauptknopf im Cockpit (roter Faden). */}
                {haupt.id === 'rechnen' && <button type="button" onClick={() => gehe('calc')}
                        className="hidden h-11 items-center gap-2 rounded-[3px] bg-accent px-4 text-[15px] font-medium text-accent-foreground transition-transform active:scale-[0.97] lg:inline-flex">
                  <Plus className="h-4 w-4" /> Neue Kalkulation
                </button>}
                {/* Auf dem iPhone steht Hell/Dunkel unter «Mehr»: die Kopfzeile bleibt der Suche und dem Konto (22. November). */}
                <span className="hidden lg:inline-flex"><ThemeToggle /></span>
                <KontoMenu />
              </div>
            </div>
          </header>
        )}

        <div className={karteAktiv ? 'flex-1' : `w-full flex-1 overflow-x-clip px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-6 lg:px-10 lg:pb-12 lg:pt-4 animate-fade-in`} key={active}>
          {studie && !bericht && (
            <Auffang key={studie} bereich="Auitekt">
              <Suspense fallback={<div className="space-y-4"><Skeleton className="h-10 w-1/3" /><Skeleton className="h-64 w-full" /></div>}>
                <Studie wert={studie} onZurueck={studieSchliessen} />
              </Suspense>
            </Auffang>
          )}
          {/* Unter der Studie bleibt nur CALC bestehen, unsichtbar: dort stehen Eingaben von Hand, die sonst beim
              Zurückkommen weg wären. Jeder andere Reiter wird abgebaut (die 3D-Karte zeichnete sonst weiter). */}
          {bericht && (
            <Auffang key={`bericht-${bericht}`} bereich="Aui-Bericht">
              <Suspense fallback={<div className="space-y-4"><Skeleton className="h-10 w-1/3" /><Skeleton className="h-64 w-full" /></div>}>
                <Bericht wert={bericht} onZurueck={berichtSchliessen} />
              </Suspense>
            </Auffang>
          )}
          {(!offen || active === 'calc') && (
          <div className={offen ? 'hidden' : 'contents'}>
          {/* Ein Hauptreiter mit mehreren Bereichen zeigt sie oben (die Karten füllen den Schirm und haben ihr «Zurück»). */}
          {!karteAktiv && haupt.eintraege.length > 1 && <Unterreiter eintraege={haupt.eintraege.map(mitSymbol)} aktiv={active} gehe={gehe} />}
          <Auffang key={active} bereich={titel}>
          <Suspense fallback={
            <div className="space-y-4">
              <Skeleton className="h-10 w-1/3" />
              <Skeleton className="h-32 w-full" />
              <Skeleton className="h-64 w-full" />
            </div>
          }>
            {active === 'cockpit' && <Cockpit onGehe={z => gehe(z)} />}
            {active === 'suche' && <Suche />}
            {active === 'leads' && <Leads />}
            {active === 'calc' && <CalcYouLater />}
            {active === 'auitekt' && <AuitektStart />}
            {active === 'zentrale' && <Zentrale />}
            {active === 'baugesuche' && <Baugesuche />}
            {active === 'leadlisten' && <LeadListen />}
            {active === 'wunsch' && <ParzellenNachWunsch />}
            {active === 'karte' && <Karte onSchliessen={() => gehe('cockpit')} umschalter={<KartenUmschalter aktiv={active} gehe={gehe} />} />}
            {active === 'arrondierung' && <Arrondierung />}
            {active === 'gelegenheiten' && <Gelegenheiten />}
            {active === 'kalender' && <Kalender />}
            {active === 'karte3d' && <Karte3DSeite umschalter={<KartenUmschalter aktiv={active} gehe={gehe} />} />}
            {active === 'auswertung' && <Auswertung />}
            {active === 'admin' && (
              <AdminZugang>
                <Admin />
              </AdminZugang>
            )}
          </Suspense>
          </Auffang>
          </div>
          )}
        </div>

        {/* iPhone: genau die fünf Hauptreiter, gleich gross. */}
        <nav className="fixed inset-x-0 bottom-0 z-40 border-t bg-card pb-safe lg:hidden" aria-label="Hauptreiter">
          <div className="grid grid-cols-5 px-1 pt-1.5">
            {HAUPTREITER.map(h => {
              const Icon = HAUPT_SYMBOL[h.id];
              const an = h.id === 'mehr' ? mehrAuf || haupt.id === 'mehr' : haupt.id === h.id && !mehrAuf;
              return (
                <button key={h.id} type="button" aria-current={an ? 'page' : undefined}
                        onClick={() => (h.id === 'mehr' ? setMehrAuf(v => !v) : geheHaupt(h.id))}
                        className={`flex min-h-11 flex-col items-center gap-1 py-1.5 text-[11px] font-medium transition-colors ${an ? 'text-foreground' : 'text-muted-foreground'}`}>
                  <span className={`grid h-8 w-11 place-items-center rounded-[3px] transition-colors ${an ? 'bg-foreground text-background' : ''}`}>
                    <Icon className="h-5 w-5" />
                  </span>
                  {h.label}
                </button>
              );
            })}
          </div>
        </nav>

        {/* "Mehr": nur, was unten nicht schon steht, als Liste von unten -- wie auf dem iPhone gewohnt. */}
        {mehrAuf && (
          <div className="fixed inset-0 z-30 lg:hidden" onClick={() => setMehrAuf(false)}>
            <div className="absolute inset-0 bg-foreground/30" />
            <div className="absolute inset-x-0 bottom-0 max-h-[75vh] overflow-y-auto rounded-t-md bg-card px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-3 animate-fade-in"
                 onClick={e => e.stopPropagation()}>
              <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-border" />
              <div className="mb-4 grid grid-cols-2 gap-2">
                {MEHR_ZIELE.map(mitSymbol).map(t => (
                  <button key={t.id} type="button" onClick={() => gehe(t.id)}
                          className={`flex h-12 min-w-0 items-center gap-3 rounded-[3px] border px-3 text-sm font-medium ${eintragVon(active) === t.id ? 'border-foreground bg-foreground text-background' : 'bg-card'}`}>
                    <t.icon className="h-4 w-4 shrink-0" /> <span className="truncate">{t.label}</span>
                  </button>
                ))}
              </div>
              <button type="button" onClick={() => navigate('/fonds')}
                      className="mb-4 flex h-12 w-full items-center gap-3 rounded-[3px] border px-3 text-sm font-medium">
                <Orbit className="h-4 w-4" /> Wohntraums · Fonds <span className="ml-auto text-xs text-muted-foreground">eigenes Programm</span>
              </button>
              <div className="flex items-center justify-between border-t px-2 pt-4">
                <span className="flex items-center gap-2 text-sm text-muted-foreground"><ThemeToggle /> {konto}</span>
                <button type="button" onClick={() => void signOut()} className="min-h-11 px-2 text-sm font-semibold">Abmelden</button>
              </div>
            </div>
          </div>
        )}

        {/* iOS Safari: "Zum Home-Bildschirm". Nicht über der 3D-Karte: dort
            fehlt die untere Leiste, über der er sitzt -- er läge auf Legende
            und Tafel. */}
        {showInstallHint && active !== 'karte3d' && (
          <div className="fixed inset-x-3 bottom-[calc(6rem+env(safe-area-inset-bottom))] z-50 animate-fade-in lg:hidden">
            <div className="flex items-start gap-3 rounded-2xl border bg-card p-4 shadow-ceramic-hover">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">Aurora als App installieren</p>
                <p className="mt-1 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                  Tippe auf <Share className="inline h-3.5 w-3.5" /> «Teilen» und dann <Plus className="inline h-3.5 w-3.5" /> «Zum Home-Bildschirm»
                </p>
              </div>
              <button type="button" onClick={dismissInstallHint} className="p-1 text-muted-foreground hover:text-foreground" aria-label="Schliessen">
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
