import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

// Der Seitenschlüssel von Meta liegt verschlüsselt in der Tabelle meta_zugang
// (18. Dezember). Der Schlüssel dazu entsteht aus dem App-Geheimcode, der nur
// bei Vercel liegt: wer die Tabelle liest, hat damit nichts in der Hand.

/**
 * Das Prüfwort für Metas Abfrage der Webhook-Adresse. Kein Geheimnis: es zeigt Meta nur, dass die Adresse antwortet;
 * jede Meldung danach muss mit dem App-Geheimcode unterschrieben sein (vonMeta). Fest, damit es niemand kopieren muss.
 */
export const PRUEFWORT = 'aurora-leads-hauschecker';

const schluessel = geheim => createHash('sha256').update(`meta-zugang:${geheim}`).digest();

export function verschluesseln(text, geheim) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', schluessel(geheim), iv);
  const daten = Buffer.concat([c.update(String(text), 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), daten].map(b => b.toString('base64')).join('.');
}

/** null, wenn der Eintrag nicht mit diesem Geheimcode verschlüsselt ist (falsch, alt oder von jemand anderem). */
export function entschluesseln(wert, geheim) {
  try {
    const [iv, tag, daten] = String(wert).split('.').map(t => Buffer.from(t, 'base64'));
    const d = createDecipheriv('aes-256-gcm', schluessel(geheim), iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(daten), d.final()]).toString('utf8');
  } catch {
    return null;
  }
}

/** Zustand für die Anmeldung bei Facebook: App-Kennung, unterschrieben, damit die Rückkehr zu dieser Anmeldung gehört. */
export function zustand(app, geheim) {
  const nutz = Buffer.from(JSON.stringify({ app, t: Date.now() })).toString('base64url');
  return `${nutz}.${createHmac('sha256', geheim).update(nutz).digest('base64url')}`;
}
export function zustandLesen(s, geheim, jetzt = Date.now()) {
  const [nutz, sig] = String(s ?? '').split('.');
  if (!nutz || !sig) return null;
  const soll = Buffer.from(createHmac('sha256', geheim).update(nutz).digest('base64url'));
  const ist = Buffer.from(sig);
  if (soll.length !== ist.length || !timingSafeEqual(soll, ist)) return null;
  const z = JSON.parse(Buffer.from(nutz, 'base64url').toString('utf8'));
  return jetzt - z.t < 30 * 60 * 1000 ? z : null;
}
