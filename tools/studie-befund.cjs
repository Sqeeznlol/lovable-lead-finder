// Was der Durchgang «studie» von «Reiter prüfen» meldet (Auitekt an einer Klotener Parzelle).
//
// Am 28. Dezember stand die Studie auf dem Computer nach 60 Sekunden nicht da, und der Lauf blieb
// grün: hinter der Studie liegt CALC, und eine Ausnahme hielt das für einen Stand der Seite, der
// die Studie noch nicht kennt. Diese Ausnahme gibt es nicht mehr. Erscheint sie nicht, ist es ein Fehler;
// kommt das erste Haus zu spät, ist es ein eigener. Antwortet der Kanton dem Runner nicht, sagt
// die Seite es selbst: das ist keiner.
const ERSTES_HAUS_MS = 30000, WARTEN_MS = 120000, ALLES_MS = 180000;
const s = ms => `${(ms / 1000).toFixed(1)} s`;

/** `erstes`: bis das erste geprüfte Haus dasteht, `alles`: bis nichts mehr gerechnet wird, je Millisekunden seit dem Aufruf, null: nie. */
function studieBefund({ text, lageplan, erstes, alles }) {
  const steht = erstes != null && /ersetzt kein Baugesuch/.test(text);
  if (!steht) {
    if (/liess sich nicht rechnen/.test(text)) return { notiz: 'die Studie bricht ab', fehler: ['Auitekt bricht beim Rechnen ab'] };
    if (/keine Parzelle|Nochmals versuchen|Nochmals laden/.test(text)) return { notiz: 'der Kanton antwortet nicht, die Seite sagt es', fehler: [] };
    const f = `Auitekt erscheint nicht, auch nach ${s(WARTEN_MS)} kein Haus`;
    return { notiz: f, fehler: [f] };
  }
  const fehler = [];
  if (!lageplan) fehler.push('Auitekt ohne Lageplan');
  if (erstes > ERSTES_HAUS_MS) fehler.push(`Auitekt zu langsam: erstes Haus nach ${s(erstes)}, höchstens ${s(ERSTES_HAUS_MS)}`);
  if (alles == null) fehler.push(`Auitekt rechnet nach ${s(ALLES_MS)} noch`);
  return { notiz: `gerechnet · Lageplan ${lageplan ? 'ja' : 'nein'} · erstes Haus nach ${s(erstes)}, ${alles == null ? 'noch nicht alles' : `alles nach ${s(alles)}`}`, fehler };
}
module.exports = { studieBefund, ERSTES_HAUS_MS, WARTEN_MS, ALLES_MS };
