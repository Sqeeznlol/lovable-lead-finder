import { useQuery } from '@tanstack/react-query';
import { adressSuche } from '@/lib/adresssuche';
import { ortZumLead } from '../../api/_lib/lead-ort.js';

/**
 * Die Parzelle eines Leads und ihr ÖREB-Kataster (26. Dezember, Julian: «den
 * ÖREB Link zu seiner Adresse ... pro Kanton den richtigen»). Gerechnet wird
 * in api/_lib/lead-ort.js, damit Mail und Ansicht dasselbe sagen.
 */
export interface LeadStelle { egrid: string; parzelle: string | null; gemeinde: string | null; kanton: string | null; gis: string | null; pdf: string | null; stelle: string | null; adresse: string | null; e: number; n: number }
export interface LeadOrt { stand: 'lead' | 'gefunden' | 'unsicher' | 'mehrere' | 'nicht' | 'nummer' | 'ohne'; kanton: string | null; anzahl: number; hinweis?: string | null; stellen: LeadStelle[] }

type LeadDaten = { id: string; adresse: string | null; egrid: string | null; angaben: Record<string, unknown> };

export const leadOrtHolen = async (l: LeadDaten): Promise<LeadOrt> => await ortZumLead(l, (t: string) => adressSuche(t, { limit: 50, sr: '2056' })) as LeadOrt;

export function useLeadOrt(l: LeadDaten | null) {
  return useQuery({
    queryKey: ['lead-ort', l?.id, l?.adresse, l?.egrid],
    enabled: !!l, staleTime: 60 * 60 * 1000, retry: 1,
    queryFn: () => leadOrtHolen(l!),
  });
}

/**
 * Der Lead mit der gefundenen Parzelle: ein Lead aus Facebook bringt nur die getippte Adresse mit, darum fehlten
 * Register, Luftbild, Baugesuche und amtliche Angaben. Nur ein eindeutiger Treffer wird übernommen, und gespeichert wird
 * nichts. Steht im Lead schon eine Angabe, bleibt sie.
 */
export function mitOrt<T extends LeadDaten>(l: T, ort: LeadOrt | null | undefined): T {
  const s = ort?.stand === 'gefunden' || ort?.stand === 'lead' ? ort.stellen[0] : null;
  if (!s) return l;
  const a = l.angaben ?? {};
  return { ...l, egrid: l.egrid ?? s.egrid, angaben: { ...a, lv95: a.lv95 ?? [s.e, s.n], parzelle: a.parzelle ?? s.parzelle, gemeinde: a.gemeinde ?? s.gemeinde, kanton: a.kanton ?? s.kanton } };
}
