// Was ein Lead gemacht und geschrieben hat, in einem Satz und einer Liste
// (26. Dezember, Julian zu einem neuen Lead: «da muss alles zusammengefasst
// sein, was er da gemacht hat und geschrieben hat»). Dieselbe Zusammenfassung
// steht in der Lead-Ansicht, im PDF für den Anruf und im Mail
// (api/lead-meldung.js); darum liegt sie hier und nicht in src.
//
// Gesagt wird nur, was im Lead selbst steht. Die gezählten Schritte der
// Check-Seiten (check_ereignis) gehören bewusst zu keiner Person und werden
// darum nicht mit dem Lead verbunden.

export const ANTWORT = {
  eigentuemer: { allein: 'Ja, allein', gemeinsam: 'Ja, gemeinsam mit anderen', erbengemeinschaft: 'Ja, als Erbengemeinschaft', vertretung: 'Nein, vertritt den Eigentümer', nein: 'Nein' },
  absicht: { verkaufen: 'Verkaufen', bauen: 'Bauen, aus- oder umbauen', wert: 'Den Wert kennen', informieren: 'Nur informieren', ersetzen: 'Heizung ersetzen' },
  zeitraum: { 12: 'In den nächsten 12 Monaten', 36: 'In 1 bis 3 Jahren', offen: 'Noch offen' },
};

const text = v => (v == null || typeof v === 'object' ? '' : String(v).replace(/\s+/g, ' ').trim());
// Meta schreibt die Schlüssel ganz klein; diese Wörter aus unseren Formularen bekommen ihre Grossschreibung zurück.
const GROSS = /(^|[^a-zäöü])(liegenschaft(?:en)?|verkauf|strasse|ort|adresse|kanton|gemeinde|monaten?|jahren?|haus|häuser|wohnung(?:en)?|grundstück|eigentümer|angebot|kaufangebot|zeitpunkt|hausnummer|gespräch|telefon)(?![a-zäöü])/g;
/** Meta schreibt Fragen und Antworten als Schlüssel («wann_wäre_ein_verkauf_denkbar?»): lesbar gemacht, nicht übersetzt. */
const lesbar = s => {
  const t = text(String(s).replace(/_/g, ' ')).replace(GROSS, (_, v, w) => `${v}${w[0].toUpperCase()}${w.slice(1)}`).replace(/(^|[^a-zäöü])plz(?![a-zäöü])/g, '$1PLZ');
  return t ? t[0].toUpperCase() + t.slice(1) : t;
};
// Name, E-Mail, Telefon und Kanal stehen im Kopf des Leads. Nur diese Felder: «telefonisch_erreichbar_ab?» ist eine Antwort.
const KONTAKTFELD = { name: /^(full_?name|name|vorname|nachname|vollst(ä|a)ndiger_name|first_?name|last_?name)$/i, email: /^e[-_ ]?mail([-_ ]?adresse)?$/i, telefon: /^(phone(_?number)?|telefon(nummer)?|handynummer|mobil(e|nummer)?)$/i, kanal: /^(kanal|channel)$/i };
const gleich = (a, b) => text(a).toLowerCase() === text(b).toLowerCase();

const istFormular = a => a.domain === 'Facebook-Formular';
const plattform = a => (a.utm_source === 'instagram' || a.utm_source === 'ig' ? 'Instagram' : 'Facebook');

/** Die gewählte Wohnung im Stockwerkeigentum. */
export function wohnung(w) {
  if (!w || typeof w !== 'object') return null;
  return [w.stock, w.zimmer ? `${String(w.zimmer).replace('.', ',')} Zi.` : null, w.flaeche ? `${w.flaeche} m²` : null, w.nr ? `Nr. ${w.nr}` : null].filter(Boolean).join(' · ') || null;
}

/** Wie die Person kam: Werbung zuerst, sonst die verweisende Seite. null, wenn der Lead nichts dazu sagt. */
export function gekommen(a) {
  const quelle = text(a.utm_source).toLowerCase() || (a.gclid || a.gbraid || a.wbraid ? 'google' : a.fbclid ? 'facebook' : '');
  const h = a.herkunft && typeof a.herkunft === 'object' ? a.herkunft : {};
  const anzeige = text(h.anzeige) || text(a.utm_content), kampagne = text(h.kampagne) || text(a.utm_campaign), begriff = text(a.utm_term);
  let verweis = '';
  try { verweis = new URL(text(a.referrer)).hostname.replace(/^www\./, ''); } catch { /* kein Verweis */ }
  const name = { google: 'Google', facebook: 'Facebook', fb: 'Facebook', instagram: 'Instagram', ig: 'Instagram' }[quelle] || quelle || verweis;
  const teile = [name && `über ${name}`, begriff && `Suchbegriff «${begriff}»`, anzeige && `Anzeige «${anzeige}»`, kampagne && `Kampagne «${kampagne}»`].filter(Boolean);
  return teile.length ? teile.join(', ') : null;
}

const zeit = t => {
  const d = new Date(t ?? NaN);
  if (Number.isNaN(d.getTime())) return null;
  const z = { timeZone: 'Europe/Zurich' };
  return `${d.toLocaleDateString('de-CH', { ...z, day: 'numeric', month: 'long', year: 'numeric' })} um ${d.toLocaleTimeString('de-CH', { ...z, hour: '2-digit', minute: '2-digit' })} Uhr`;
};

/** Was die Person getan hat, in einem oder zwei Sätzen. */
export function gemacht(l) {
  const a = l.angaben ?? {};
  const am = zeit(l.erstellt_am);
  const wann = am ? `Am ${am} ` : '';
  const satz = s => { const t = `${wann}${s}`; return `${t[0].toUpperCase()}${t.slice(1)}.`; };
  const woher = gekommen(a);
  if (istFormular(a)) {
    const h = a.herkunft && typeof a.herkunft === 'object' ? a.herkunft : {};
    // Ohne Namen liefert Meta nur die Nummer des Formulars: die sagt niemandem etwas.
    const form = text(a.meta_formular) && !/^\d+$/.test(text(a.meta_formular)) ? ` «${text(a.meta_formular)}»` : '';
    const werbung = [text(h.anzeige) && `Anzeige «${text(h.anzeige)}»`, text(h.kampagne) && `Kampagne «${text(h.kampagne)}»`].filter(Boolean).join(', ');
    return satz(`das Formular${form} auf ${plattform(a)} ausgefüllt und gesendet${werbung ? ` (${werbung})` : ''}`);
  }
  const herkunft = woher ? ` Gekommen ${woher}.` : '';
  if (a.quelle === 'check' || (a.domain && a.absicht)) {
    const w = wohnung(a.wohnung);
    const fragen = ['eigentuemer', 'absicht', 'zeitraum'].filter(k => a[k] != null && a[k] !== '').length;
    const schritte = [`auf ${text(a.domain) || 'der Check-Seite'} ${a.thema === 'heizung' ? 'den Heizungs-Check für die' : 'die'} Liegenschaft geöffnet und das Ergebnis erhalten`,
      w && `die Wohnung ${w} gewählt`, fragen && `die Fragen beantwortet`, 'die Kontaktangaben gesendet'].filter(Boolean);
    return satz(`${schritte.slice(0, -1).join(', ')} und ${schritte.at(-1)}`) + herkunft;
  }
  const art = { bewertung: 'eine Bewertung', potenzial: 'einen Potenzialcheck', investor: 'eine Aufnahme als Investor' }[l.art] ?? 'eine Rückmeldung';
  return satz(`${a.domain ? `auf ${text(a.domain)}` : 'über die Webseite'} ${art} angefragt`) + herkunft;
}

/**
 * Alles, was die Person geantwortet oder geschrieben hat, als Frage und Antwort. Ohne Name, Telefon und E-Mail: die
 * stehen als Kontakt daneben. Eine Antwort, die schon als Liegenschaft im Titel steht, kommt nicht nochmals.
 */
export function geschrieben(l) {
  const a = l.angaben ?? {};
  const z = [];
  const dazu = (k, w) => { const t = text(w); if (t && !z.some(([x, y]) => x === k && y === t)) z.push([k, t]); };
  // Die Nachricht im Wortlaut und mit ihren Zeilen, zuoberst: sie sagt am meisten.
  if (text(l.nachricht)) z.push(['Nachricht', String(l.nachricht).trim()]);
  const antwort = (k, titel) => { if (a[k] != null && a[k] !== '') dazu(titel, ANTWORT[k][String(a[k])] ?? lesbar(a[k])); };
  antwort('absicht', 'Will'); antwort('zeitraum', 'Zeitraum'); antwort('eigentuemer', 'Eigentümer');
  if (a.kaufangebot === true) dazu('Kaufangebot', 'gewünscht');
  dazu('Gewählte Wohnung', wohnung(a.wohnung));
  if (a.formular && typeof a.formular === 'object') {
    for (const [k, v] of Object.entries(a.formular)) {
      const feld = Object.keys(KONTAKTFELD).find(f => KONTAKTFELD[f].test(k.trim()));
      // Eine E-Mail oder Nummer, die nicht als Kontakt taugte, bleibt sichtbar.
      if (!text(v) || (feld && (feld === 'name' || feld === 'kanal' || l[feld])) || gleich(v, l.adresse)) continue;
      // Auswahlfelder kommen als Schlüssel («in_12_monaten»), Freitext mit Leerschlägen: nur Schlüssel werden lesbar gemacht.
      dazu(lesbar(k), /\s/.test(String(v).trim()) ? v : lesbar(v));
    }
  }
  // Auf der Seite «Bewertung» trägt die Person das Haus selbst ein; auf der Check-Seite kommt das Baujahr aus dem Register.
  if (l.art === 'bewertung') { dazu('Objektart', a.objektart); dazu('Wohnfläche', text(a.wohnflaeche) && `${text(a.wohnflaeche)} m²`); dazu('Baujahr laut Eigentümer', a.baujahr); }
  for (const [k, t] of [['lagen', 'Gesuchte Lagen'], ['objekttypen', 'Gesuchte Objekte'], ['budget_von', 'Budget von'], ['budget_bis', 'Budget bis']]) dazu(t, a[k]);
  // Wohnt die Person dort? Das ändert das Gespräch (Rückmiete, Wohnrecht).
  dazu('Wohnadresse', gleich(a.wohnadresse, l.adresse) && text(l.adresse) ? 'gleich wie die Liegenschaft' : a.wohnadresse);
  dazu('Kontakt gewünscht per', a.kanal);
  if (a.adresse_aus_name) dazu('Adresse', 'stand im Namensfeld des Formulars');
  return z;
}

// Was die Lead-Ansicht an anderer Stelle zeigt, und die Kennungen der Werbung, die niemand liest.
const BEKANNT = new Set(['objektart', 'wohnflaeche', 'quelle', 'marke', 'domain', 'eigentuemer', 'absicht', 'zeitraum', 'prioritaet', 'kaufangebot', 'parzelle', 'flaeche', 'zone', 'gemeinde', 'kanton',
  'gebaeude', 'wohnungen', 'baujahr', 'bauperiode', 'heizung', 'projekt', 'bfs', 'landpreis_m2', 'boden_chf', 'thema', 'wohnung', 'referrer', 'lv95', 'wohnadresse', 'kanal',
  'formular', 'herkunft', 'meta_lead', 'meta_formular', 'eingegangen', 'adresse_aus_name', 'einwilligung_text', 'lagen', 'objekttypen', 'budget_von', 'budget_bis',
  'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'gclid', 'gbraid', 'wbraid', 'fbclid']);
/** Angaben im Lead, für die es noch keine eigene Zeile gibt: gezeigt statt verschluckt. */
export const weitere = a => Object.entries(a ?? {}).filter(([k, v]) => !BEKANNT.has(k) && (typeof v === 'boolean' ? v : text(v))).map(([k, v]) => [lesbar(k), v === true ? 'ja' : text(v)]);
