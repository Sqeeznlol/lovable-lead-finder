import { supabase } from '@/integrations/supabase/client';
import { registerZurParzelle, vorbereitung, type Vorbereitung } from '@/lib/lead-vorbereitung';
import { leadOrtHolen, mitOrt, type LeadOrt } from '@/lib/lead-ort';
import { zusatzAbfragen, type Zusatz } from '@/lib/parzelle-zusatz';
import { parzelleAmPunkt, type ParzellenAuskunft } from '@/lib/ortsabfrage';
import { luftbildLv95 } from '@/lib/luftbild';
import type { Gesuch } from '@/lib/baugesuch-belege';

/**
 * Alles, was es zu einem Lead gibt, an einer Stelle gesammelt (30. Dezember,
 * Julian zum PDF für David: «nein alles, jede Info, dass er auch klicken
 * kann»). Die Lead-Ansicht lädt dasselbe Klappe um Klappe; das PDF braucht es
 * auf einmal. Jede Quelle hat ihre Frist: antwortet eine nicht, fehlt nur sie,
 * und `fehlt` nennt sie beim Namen, damit eine Lücke nie wie «nichts» aussieht.
 */
export type PaketLead = Parameters<typeof vorbereitung>[0] & { id: string; bearbeitet?: boolean };
export interface LeadPaket {
  lead: PaketLead; ort: LeadOrt | null; v: Vorbereitung;
  parzelle?: ParzellenAuskunft | null; zusatz?: Zusatz | null; gesuche?: Gesuch[] | null; bild?: string | null; fehlt?: string[];
}

const FRIST = 15_000;
const mitFrist = <T,>(p: Promise<T>): Promise<T> => Promise.race([p, new Promise<never>((_, nein) => { setTimeout(() => nein(new Error('Frist')), FRIST); })]);

export const lv95Von = (a: Record<string, unknown>): [number, number] | null =>
  (Array.isArray(a.lv95) && a.lv95.length === 2 && a.lv95.every(x => Number(x) > 1e6) ? [Number(a.lv95[0]), Number(a.lv95[1])] : null);

async function gesucheLaden(egrid: string): Promise<Gesuch[]> {
  if (!/^CH[0-9A-Z]{12}$/.test(egrid)) return [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const r = await (supabase as any).from('baugesuch')
    .select('id, publiziert_am, gemeinde, adresse, parzelle_nr, egrid, beschreibung, parzelle_id, nachbar_egrids, erfasst_am, quelle, publikation_nr, publikation_id, einsprache_bis, publiziert_bis, quelle_url')
    .or(`egrid.eq.${egrid},nachbar_egrids.cs.{${egrid}}`).order('publiziert_am', { ascending: false }).limit(12);
  if (r.error) throw r.error;
  return (r.data ?? []) as Gesuch[];
}

async function bildLaden(e: number, n: number): Promise<string> {
  const r = await fetch(luftbildLv95(e, n, 120, 1000));
  if (!r.ok) throw new Error(String(r.status));
  const blob = await r.blob();
  return new Promise((ja, nein) => { const l = new FileReader(); l.onload = () => ja(String(l.result)); l.onerror = () => nein(l.error); l.readAsDataURL(blob); });
}

/** Sammelt alles zu einem Lead. `ort` kommt mit, wo ihn die Ansicht schon hat. */
export async function paketHolen(roh: PaketLead, bekannt: LeadOrt | null = null): Promise<LeadPaket> {
  const fehlt: string[] = [];
  let ort = bekannt;
  if (!ort) { try { ort = await mitFrist(leadOrtHolen(roh)); } catch { fehlt.push('Parzelle und ÖREB-Kataster'); } }
  let lead = mitOrt(roh, ort);
  const punkt = lv95Von(lead.angaben ?? {});
  const hole = async <T,>(name: string, p: () => Promise<T>): Promise<T | null> => { try { return await mitFrist(p()); } catch { fehlt.push(name); return null; } };
  const { egrid } = lead;
  const [register, parzelle, zusatz, gesuche, bild] = await Promise.all([
    registerZurParzelle(egrid),
    punkt ? hole('Fläche und Bauzone', () => parzelleAmPunkt(...punkt)) : null,
    punkt && egrid ? hole('Altlasten und amtliche Angaben', () => zusatzAbfragen(egrid, ...punkt)) : null,
    egrid ? hole('Baugesuche', () => gesucheLaden(egrid)) : null,
    punkt ? hole('Luftbild', () => bildLaden(...punkt)) : null,
  ]);
  if (egrid && !register) fehlt.push('Gebäuderegister');
  // Ein Lead aus Facebook bringt nur die Adresse: Fläche und Zone sagt der Bund, sofern er dieselbe Parzelle trifft.
  if (parzelle && egrid && parzelle.egrid === egrid) {
    const a = lead.angaben ?? {};
    lead = { ...lead, angaben: { ...a, flaeche: a.flaeche ?? parzelle.flaeche, zone: a.zone ?? parzelle.zone } };
  }
  return { lead, ort, v: vorbereitung(lead, register, new Date(), ort), parzelle, zusatz, gesuche, bild, fehlt };
}
