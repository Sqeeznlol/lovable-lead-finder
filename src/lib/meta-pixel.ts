import { darfWerben, EREIGNIS } from '@/lib/zustimmung';
import { sitzungsHerkunft } from '@/lib/werbe-herkunft';

/**
 * Meta-Pixel für die Facebook-Werbung der Check-Seiten (7. Dezember, Julian:
 * «für die Checker mache Facebook weiter»). Vom 18. November an wurde nur bei
 * Google geworben, und das Pixel war entfernt; Facebook bleibt nach Tims Plan
 * vom 7. November der Kanal für ältere Eigentümer, die nicht selbst suchen.
 * Ohne Pixel optimiert Meta nur auf Klicks, nicht auf Leads.
 *
 * Die Pixel-ID ist öffentlich (sie steht in jeder Seite, die das Pixel nutzt)
 * und kommt aus VITE_META_PIXEL_ID bei Vercel. Ohne sie lädt nichts.
 *
 * Anders als Google kennt Meta keine Meldung ohne Kennung: das Pixel lädt
 * erst nach «Einverstanden» im Cookie-Hinweis, vorher geht keine einzige
 * Anfrage an Meta. Die Kennung des Klicks (fbclid) ist dann oft schon aus dem
 * Link verschwunden (die Check-Seite schreibt ihn um); darum legt die Seite
 * sie nach der Zustimmung als Cookie _fbc ab, in Metas eigenem Format, und
 * Meta ordnet den Lead der Anzeige zu.
 *
 * Gesendet werden nur Schritte, nie Namen, Adressen, Nummern oder E-Mails.
 */
const roh = String(import.meta.env.VITE_META_PIXEL_ID || '').trim();
// Ein Tippfehler bei Vercel soll keine fremde Adresse laden.
export const PIXEL_ID: string | undefined = /^\d{10,20}$/.test(roh) ? roh : undefined;

/** Standardereignisse von Meta, die zu den Schritten der Check-Seiten passen. */
export type PixelEreignis = 'PageView' | 'Search' | 'ViewContent' | 'InitiateCheckout' | 'Lead';

type Fbq = ((...a: unknown[]) => void) & { callMethod?: (...a: unknown[]) => void; queue: unknown[]; loaded: boolean; version: string; push: unknown };
type Fenster = { fbq?: Fbq; _fbq?: Fbq };

let geladen = false;

/** Das Cookie _fbc nach Metas Format «fb.1.<Zeit in ms>.<fbclid>»; null, wenn keines zu setzen ist. */
export function fbcWert(fbclid: string | undefined, vorhanden: string, jetzt = Date.now()): string | null {
  if (!fbclid || /(?:^|;\s*)_fbc=/.test(vorhanden)) return null;
  return `fb.1.${jetzt}.${fbclid}`;
}

function laden(id: string): void {
  if (geladen || typeof window === 'undefined' || !darfWerben()) return;
  geladen = true;
  const fbc = fbcWert(sitzungsHerkunft().fbclid, document.cookie);
  // 90 Tage wie bei Meta; nur auf dieser Domain.
  if (fbc) document.cookie = `_fbc=${encodeURIComponent(fbc)}; max-age=${90 * 86400}; path=/; SameSite=Lax; Secure`;
  // Der offizielle Einbau von Meta, ausgeschrieben: eine Warteschlange, bis
  // fbevents.js da ist; danach ruft fbq die Bibliothek direkt.
  const w = window as unknown as Fenster;
  if (!w.fbq) {
    const f = function (...a: unknown[]) { if (f.callMethod) f.callMethod(...a); else f.queue.push(a); } as Fbq;
    f.push = f; f.loaded = true; f.version = '2.0'; f.queue = [];
    w.fbq = f; w._fbq = f;
    const s = document.createElement('script');
    s.async = true; s.src = 'https://connect.facebook.net/en_US/fbevents.js';
    document.head.appendChild(s);
  }
  w.fbq!('consent', 'grant');
  w.fbq!('init', id);
  w.fbq!('track', 'PageView');
}

/** Beim Start der Check-Seiten: laden, sobald zugestimmt ist; eine Rücknahme gilt sofort. */
export function metaBeobachten(): void {
  if (!PIXEL_ID || typeof window === 'undefined') return;
  laden(PIXEL_ID);
  window.addEventListener(EREIGNIS, () => {
    if (darfWerben()) laden(PIXEL_ID!);
    else if (geladen) (window as unknown as Fenster).fbq?.('consent', 'revoke');
  });
}

/** Ein Schritt an Meta; ohne Pixel-ID oder ohne Zustimmung tut es nichts. */
export function pixel(ereignis: Exclude<PixelEreignis, 'PageView'>, daten: Record<string, string> = {}): void {
  if (!PIXEL_ID || typeof window === 'undefined' || !darfWerben()) return;
  laden(PIXEL_ID);
  (window as unknown as Fenster).fbq?.('track', ereignis, daten);
}
