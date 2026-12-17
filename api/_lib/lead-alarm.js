// Text der Sofort-Meldung bei neuem Lead. Nur was zum Einordnen reicht:
// Webseite, Ort, Priorität, Quelle. Name, Nummer, E-Mail und Adresse
// stehen nie in einer SMS (sie liegt beim Anbieter und auf dem Sperrbildschirm);
// die Funktion lead_alarm_holen gibt sie gar nicht erst heraus.
export const AURORA = 'https://bauraum-checks.vercel.app';

export function alarmText(l) {
  const ort = [l.gemeinde, l.kanton].filter(Boolean).join(' ');
  const kopf = l.prioritaet === 'heiss' ? 'Neuer Lead, heiss' : 'Neuer Lead';
  const teile = [kopf, l.domain || l.marke || l.art, ort, l.quelle ? `über ${l.quelle}` : null].filter(Boolean);
  return `${teile.join(', ')}. Leads: ${AURORA}`.slice(0, 300);
}

// Mehrere Empfänger mit Komma, zum Beispiel Julian und Tim.
export const empfaenger = (wert) => String(wert ?? '').split(',').map(s => s.trim()).filter(s => /^\+\d{8,15}$/.test(s));
