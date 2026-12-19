/**
 * Der ÖREB-Auszug des Kantons Schwyz in der Studie (19. Dezember 2026, Gegenprüfung Lachen: «api/oereb-sz.js wird
 * nicht aufgerufen»). Der Kataster erlaubt den Abruf aus fremden Seiten nicht; er kommt über /api/oereb-sz bei
 * Vercel, nur für eine EGRID. Gelesen werden die betroffenen Themen mit Fläche und Anteil, der Rechtsstatus und die
 * Rechtsvorschriften (daraus die Fassung des Zonenplans). Eigentümer führt der Auszug nicht.
 */
type Text = { Language?: string; Text?: string }[] | undefined;
const de = (t: Text): string => t?.find(x => x.Language === 'de')?.Text ?? t?.[0]?.Text ?? '';

export interface OerebSzThema { thema: string; legende: string; m2: number | null; prozent: number | null; rechtskraeftig: boolean; status: string }
export interface OerebSzVorschrift { titel: string; nummer: string; url: string | null; art: 'Rechtsvorschrift' | 'Gesetz' }
export interface OerebSz {
  egrid: string; nummer: string; gemeinde: string; flaeche: number | null;
  /** Stand des Katasters (UpdateDateCS) und Zeit des Auszugs, JJJJ-MM-TT. */
  stand: string; erstellt: string;
  betroffen: OerebSzThema[];
  nichtBetroffen: string[];
  ohneDaten: string[];
  /** Die Rechtsvorschriften der Nutzungsplanung: daraus die Fassung von Zonenplan und Reglement. */
  vorschriften: OerebSzVorschrift[];
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Roh = any;

export function oerebSzLesen(json: Roh): OerebSz | null {
  const e = json?.GetExtractByIdResponse?.extract ?? json?.extract;
  const g = e?.RealEstate;
  if (!g?.EGRID) return null;
  const tag = (s: unknown) => (typeof s === 'string' ? s.slice(0, 10) : '');
  const betroffen: OerebSzThema[] = (g.RestrictionOnLandownership ?? []).map((r: Roh) => ({
    thema: de(r.Theme?.Text), legende: de(r.LegendText),
    m2: typeof r.AreaShare === 'number' ? r.AreaShare : null, prozent: typeof r.PartInPercent === 'number' ? r.PartInPercent : null,
    rechtskraeftig: r.Lawstatus?.Code === 'inForce', status: de(r.Lawstatus?.Text),
  }));
  const vorschriften = new Map<string, OerebSzVorschrift>();
  for (const r of g.RestrictionOnLandownership ?? []) {
    if (r.Theme?.Code !== 'ch.Nutzungsplanung') continue;
    for (const v of r.LegalProvisions ?? []) {
      const titel = de(v.Title);
      if (!titel || vorschriften.has(titel)) continue;
      vorschriften.set(titel, { titel, nummer: de(v.OfficialNumber), url: de(v.TextAtWeb) || null, art: v.Type?.Code === 'Law' ? 'Gesetz' : 'Rechtsvorschrift' });
    }
  }
  return {
    egrid: g.EGRID, nummer: String(g.Number ?? ''), gemeinde: String(g.MunicipalityName ?? ''), flaeche: typeof g.LandRegistryArea === 'number' ? g.LandRegistryArea : null,
    stand: tag(e.UpdateDateCS), erstellt: tag(e.CreationDate),
    betroffen,
    nichtBetroffen: (e.NotConcernedTheme ?? []).map((t: Roh) => de(t.Text)).filter(Boolean),
    ohneDaten: (e.ThemeWithoutData ?? []).map((t: Roh) => de(t.Text)).filter(Boolean),
    vorschriften: [...vorschriften.values()].sort((a, b) => Number(a.art === 'Gesetz') - Number(b.art === 'Gesetz')),
  };
}

/**
 * Gilt die eingelesene Bauordnung? Ja, wenn eine Rechtsvorschrift der Nutzungsplanung im Auszug dieselbe Genehmigung
 * nennt (Lachen: «Planungs- und Baureglement; Genehmigung vom 27. Januar 2026», RRB 59/2026). Null ohne Auszug.
 */
export function fassungStimmt(o: OerebSz, erlass: { titel: string; stand: string } | null): boolean | null {
  if (!erlass) return null;
  const rrb = /RRB ([\d/]+)/.exec(erlass.stand)?.[1] ?? null;
  const datum = /vom (.+?)(?: \(|$)/.exec(erlass.stand)?.[1] ?? null;
  return o.vorschriften.some(v => v.art === 'Rechtsvorschrift' && ((rrb && v.nummer === rrb) || (datum && v.titel.includes(datum))));
}

/** Holt den Auszug über die Funktion bei Vercel. Wirft, wenn der Kataster nicht antwortet. */
export async function oerebSzHolen(egrid: string, signal?: AbortSignal): Promise<OerebSz | null> {
  if (!/^CH[0-9]{12}$/.test(egrid)) return null;
  const r = await fetch(`/api/oereb-sz?egrid=${encodeURIComponent(egrid)}`, { signal });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`ÖREB Schwyz antwortet mit ${r.status}.`);
  return oerebSzLesen(await r.json());
}
