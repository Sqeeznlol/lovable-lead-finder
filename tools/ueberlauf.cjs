/**
 * Misst auf der offenen Seite, welches Element breiter ist als sein
 * Behälter (Regel 3.1 in docs/roter-faden.md: `scrollWidth <= clientWidth + 1`).
 *
 * Warum je Element und nicht nur die Seite: «Reiter prüfen» mass bis zum
 * 18. Dezember nur, ob die ganze Seite breiter ist als das Fenster. Eine
 * Tabelle in `overflow-x-auto` oder eine Leiste mit verdecktem Rollbalken
 * ragt aber nie über die Seite hinaus, und doch sieht man auf 390 px nur
 * die Hälfte (Julian: «man muss alles 20 mal anklicken»).
 *
 * Erlaubt ist nur, was ausdrücklich so gedacht ist: Karten (Leaflet,
 * Cesium), Eingabefelder (ihr Text rollt), und was `data-ueberlauf="erlaubt"`
 * trägt. Wer ein Element erlaubt, schreibt dazu, warum.
 *
 * Die Funktion läuft im Browser (page.evaluate) und in den Tests unter
 * jsdom; sie liefert nur die Art des Elements mit seinen ersten Klassen,
 * nie seinen Text: das Protokoll ist öffentlich.
 */
const ERLAUBT = '.leaflet-container, .cesium-viewer, [data-ueberlauf="erlaubt"], input, textarea, select, svg, canvas, [aria-hidden="true"]';

function ueberlauf(wurzel, erlaubt) {
  const doc = wurzel && wurzel.ownerDocument ? wurzel.ownerDocument : document;
  const start = wurzel || doc.body;
  const funde = [];
  for (const el of start.querySelectorAll('*')) {
    if (el.closest(erlaubt)) continue;
    const zuviel = el.scrollWidth - el.clientWidth;
    if (zuviel <= 1 || !el.clientWidth) continue;
    const st = doc.defaultView.getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden') continue;
    // Nur für Vorleser (`sr-only`: 1 px breit, abgeschnitten) ist absichtlich
    // unsichtbar: sein Text ist immer breiter als der eine Pixel.
    if (el.clientWidth <= 1 || el.closest('.sr-only') || (st.clip && st.clip !== 'auto') || (st.clipPath && st.clipPath !== 'none')) continue;
    // Gekürzt mit «…» (Regel 3.5, voller Text im title) ist gewollt.
    if (st.textOverflow === 'ellipsis') continue;
    // Ragt nur Erlaubtes hinaus (das Luftbild der Bühne liegt mit -right-4
    // bis an den Bildschirmrand, aria-hidden), ist das Element nicht zu breit.
    // Nur im Browser: jsdom kennt keine Lage.
    const rechts = el.getBoundingClientRect().right;
    if (rechts) {
      const raus = d => d.getBoundingClientRect().right > rechts + 1;
      // Nur Verborgenes oder ausdrücklich Erlaubtes: ein zu breites Feld oder
      // eine zu breite Grafik macht die Seite trotzdem waagrecht rollbar.
      const frei = [...el.querySelectorAll('[aria-hidden="true"], [data-ueberlauf="erlaubt"]')].filter(raus);
      if (frei.length && ![...el.querySelectorAll('*')].some(d => !frei.some(f => f.contains(d)) && raus(d))) continue;
    }
    // Ein Kind, das schon über den Rand ragt, macht auch jeden Vorfahren
    // zu breit: gezählt wird nur das innerste, das den Fehler trägt.
    if (funde.some(f => el.contains(f.el))) continue;
    for (let i = funde.length - 1; i >= 0; i--) if (funde[i].el.contains(el)) funde.splice(i, 1);
    funde.push({ el, px: zuviel });
  }
  const name = el => [el.tagName, ...[...el.classList].filter(c => /^(min-w|w|max-w|overflow|flex|grid|whitespace|truncate)/.test(c)).slice(0, 3)].join('.');
  return funde.map(f => `${name(f.el)} ${f.px} px`);
}

// Für page.evaluate: die Funktion als Text, die erlaubte Liste eingesetzt.
const imBrowser = `window.__ueberlauf = w => (${ueberlauf.toString()})(w, ${JSON.stringify(ERLAUBT)});`;

module.exports = { ueberlauf, ERLAUBT, imBrowser };
