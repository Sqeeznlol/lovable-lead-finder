/**
 * Steht die Hülle der Häuser (Ansichten, Axonometrie, Dachaufsicht, 3D-Modell) in Planset, Bericht und Download?
 * Aus seit dem 24. Dezember: Julian fand im Planset ein Zeltdach, das über dem Attika schwebt («so baut kein
 * Schwein»). Auf der Seite waren diese Bilder da schon weg, im PDF noch nicht. Eine Weiche für alle Ausgaben,
 * damit keine mehr vergessen geht; erst auf `true`, wenn die Bilder geprüft sind.
 * Offen seit dem 29. Dezember 2026: zwölf unabhängige Abnahmen, die letzte an 352 Lagen ohne verletzte Regel und ohne
 * Widerspruch zwischen den Zeichnungen. Jede Variante braucht weiterhin ihre eigene Freigabe (freigabe.ts).
 */
export const HUELLE_GEPRUEFT: boolean = true;
/**
 * Dasselbe für die Häuser der Quartiererhaltungszonen der Stadt Zürich (ZeilenHaus.tsx), noch zu: am 29. Dezember 2026 waren von neun
 * angesehenen Dächern drei mit Versprüngen und Wandstücken gezeichnet, die niemand so baut. Grundriss und Schnitte stehen da.
 */
export const STADT_GEPRUEFT: boolean = false;
