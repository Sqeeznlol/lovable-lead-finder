/**
 * Nach einem gespeicherten Lead die Sofort-Meldung anstossen (Julian,
 * 17. Dezember 2026: Alarm per SMS). Die Seite schickt nichts mit: was
 * gemeldet wird, holt api/lead-alarm.js selbst aus der Datenbank. Mit
 * keepalive kommt der Aufruf auch an, wenn die Person gleich weiterklickt.
 * Klappt er nicht, merkt die Person nichts davon.
 */
export function leadMelden(): void {
  try {
    void fetch('/api/lead-alarm', { method: 'POST', keepalive: true }).catch(() => undefined);
  } catch { /* ältere Browser ohne keepalive */ }
}
