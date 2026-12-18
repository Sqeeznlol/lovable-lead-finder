// Ein Lead aus dem Sofortformular von Facebook und Instagram, als Zeile für
// die Tabelle «anfrage» (Reiter «Leads»).
//
// 18. Dezember, Julian mit einem Bild aus dem Leads-Center von Meta
// (HausChecker): «wieso sind diese Leads nicht in Aurora? sofort prüfen,
// wieso, wo fehlt, und nachtragen». Die Werbung sammelt die Leads in einem
// Formular in Facebook selbst; sie kamen nie auf hauschecker.ch und darum
// nie in die Datenbank. Gebraucht vom Empfänger api/meta-leads.js (Meta
// meldet jeden neuen Lead) und vom Nachtragen im Reiter «Leads» (Datei aus
// dem Leads-Center).

const klein = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

// Meta nennt Standardfelder englisch (full_name, phone_number); eigene Fragen
// tragen ihren Wortlaut als Schlüssel, die Datei des Leads-Centers teils
// deutsche Spaltennamen. Gesucht wird darum nach Wortteilen.
const FELD = {
  name: /^(full_name|name|vollstandiger_name|vor_und_nachname|ihr_name)$/,
  vorname: /^(first_name|vorname)$/,
  nachname: /^(last_name|nachname|familienname)$/,
  email: /(^|_)e_?mail(_|$)|email_adresse/,
  telefon: /(phone|telefon|handy|mobile|natel)/,
  strasse: /(street|strasse|adresse|address)/,
  plz: /(post_code|zip|postleitzahl|^plz$)/,
  ort: /^(city|ort|stadt|wohnort|gemeinde)$/,
};

/** Ob Meta oder jemand zum Ausprobieren einen Probelead geschickt hat («Sample Lead», «<test lead: dummy data …>»). */
export const istProbe = werte => werte.some(w => /test lead|sample lead|dummy data|beispiel-?lead/i.test(String(w ?? '')));

/**
 * Eine Adresse im Namensfeld abtrennen: «Vorname Name. Oberdorfstrasse 20» (18. Dezember: das Formular fragte keine
 * Adresse, und eine Person schrieb sie zum Namen). Nur, wenn hinter einem Punkt, Komma oder Strich etwas mit
 * Hausnummer steht.
 */
export function nameUndAdresse(roh) {
  const s = String(roh ?? '').replace(/\s+/g, ' ').trim();
  const m = /^(.{2,80}?)\s*[.,;\/–-]\s+([A-Za-zÄÖÜäöüéèàâ' .-]{3,60}\s\d{1,4}\s?[a-zA-Z]?\b.*)$/.exec(s);
  return m ? { name: m[1].replace(/[.,;\s]+$/, ''), adresse: m[2].trim().slice(0, 200) } : { name: s, adresse: null };
}

const MONAT = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
/** Abstand der Zeit an der Pazifikküste zu UTC an diesem Tag (Sommerzeit ab 2. Sonntag im März bis 1. Sonntag im November). */
function pazifikVersatz(j, mo, t) {
  const sonntag = (monat, n) => { const erster = new Date(Date.UTC(j, monat, 1)).getUTCDay(); return 1 + ((7 - erster) % 7) + 7 * (n - 1); };
  const sommer = (mo > 2 && mo < 10) || (mo === 2 && t >= sonntag(2, 2)) || (mo === 10 && t < sonntag(10, 1));
  return sommer ? 7 : 8;
}
/**
 * Wann der Lead einging, als ISO-Zeit. Die Graph-Schnittstelle schreibt «2026-12-17T19:41:02+0000». Die Datei des
 * Leads-Centers schreibt «12/17/2026 2:37am» in der Zeit der Pazifikküste: nachgesehen am 18. Dezember an zwei Leads,
 * deren Alter das Leads-Center auf dem iPhone in Stunden nannte (21 und 11 Stunden vor 08:38 Uhr in Zürich, also 11:37
 * und 21:38 Uhr; in der Datei 2:37am und 12:18pm, neun Stunden früher).
 */
export function eingang(t) {
  const s = String(t ?? '').trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) { const d = new Date(s.replace(/([+-]\d{2})(\d{2})$/, '$1:$2')); return Number.isNaN(d.getTime()) ? null : d.toISOString(); }
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:,?\s+(\d{1,2}):(\d{2})\s*([ap]m)?)?$/i.exec(s)
    ?? null;
  if (m) {
    const [, mo, tag, j, h = '0', mi = '0', ampm] = m;
    let std = Number(h) % (ampm ? 12 : 24);
    if (ampm?.toLowerCase() === 'pm') std += 12;
    const versatz = pazifikVersatz(Number(j), Number(mo) - 1, Number(tag));
    return new Date(Date.UTC(Number(j), Number(mo) - 1, Number(tag), std + versatz, Number(mi))).toISOString();
  }
  const w = /^(\w{3})\w*\s+(\d{1,2}),?\s+(\d{4})/.exec(s);
  if (w && MONAT[w[1].toLowerCase()] != null) return new Date(Date.UTC(Number(w[3]), MONAT[w[1].toLowerCase()], Number(w[2]), 12)).toISOString();
  return null;
}

/** Die Schweizer Nummer, wie die Check-Seiten sie speichern: +41 …, sonst wie geliefert. */
export function nummer(t) {
  const s = String(t ?? '').replace(/[^\d+]/g, '');
  if (!s) return null;
  if (/^0\d{9}$/.test(s)) return `+41${s.slice(1)}`;
  if (/^0041\d{9}$/.test(s)) return `+${s.slice(2)}`;
  return s.slice(0, 40);
}

/**
 * Ein Lead, wie Meta ihn liefert ({ id, created_time, field_data: [{ name, values }], ad_name, campaign_name, form_id,
 * form_name, platform }), als Zeile für «anfrage». null, wenn weder E-Mail noch Telefon dasteht: die Tabelle verlangt
 * eins davon, und ohne das lässt sich niemand anrufen.
 */
export function anfrageAusMeta(lead) {
  const felder = {};
  for (const f of lead?.field_data ?? []) {
    const wert = (Array.isArray(f.values) ? f.values : [f.values]).filter(v => v != null && String(v).trim()).join(', ').trim();
    if (wert) felder[String(f.name)] = wert.slice(0, 500);
  }
  // «E-Mail-Adresse» ist keine Adresse: Felder mit «mail» zählen nur als E-Mail.
  const finde = muster => Object.entries(felder).find(([k]) => muster.test(klein(k)) && (muster === FELD.email || !/mail/.test(klein(k))))?.[1] ?? null;
  const nameFeld = nameUndAdresse(finde(FELD.name) ?? [finde(FELD.vorname), finde(FELD.nachname)].filter(Boolean).join(' '));
  const name = nameFeld.name;
  const emailRoh = finde(FELD.email)?.trim() ?? null;
  const email = emailRoh && emailRoh.length <= 200 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(emailRoh) ? emailRoh : null;
  const telefon = nummer(finde(FELD.telefon));
  if (!email && !telefon) return null;
  const plz = finde(FELD.plz), ort = finde(FELD.ort), strasse = finde(FELD.strasse);
  const ortTeil = [plz, ort].filter(Boolean).join(' ');
  const adresse = [strasse, strasse && ortTeil && !strasse.includes(ortTeil) ? ortTeil : !strasse ? ortTeil : null].filter(Boolean).join(', ').slice(0, 200) || nameFeld.adresse;
  const eingegangen = eingang(lead?.created_time);
  // Die Datei des Leads-Centers hat keine Kennung von Meta: dann gilt Eingang mit Telefon und E-Mail als Kennung, damit
  // dieselbe Datei zweimal hochgeladen nichts doppelt einträgt (18. Dezember).
  const id = String(lead?.id ?? '').replace(/^l:/, '') || (eingegangen ? `datei:${eingegangen}:${telefon ?? ''}:${email ?? ''}` : null);
  const kanal = finde(/^kanal$|^channel$|bevorzugt/);
  const probe = istProbe([name, emailRoh, ...Object.values(felder)]);
  return {
    art: 'potenzial',
    name: (name.length >= 2 ? name : 'Ohne Namen').slice(0, 120),
    email, telefon, adresse, einwilligung: true,
    // Die Zeit des Eingangs bei Meta, nicht die des Nachtragens: sonst stand ein Lead vom Vortag als neu da.
    ...(eingegangen ? { erstellt_am: eingegangen } : {}),
    angaben: {
      marke: 'hauschecker', domain: 'Facebook-Formular', utm_source: lead?.platform === 'ig' ? 'instagram' : 'facebook',
      ...(probe ? { quelle: 'test' } : {}),
      meta_lead: id, meta_formular: lead?.form_name ?? lead?.form_id ?? null,
      herkunft: { quelle: 'facebook', kampagne: lead?.campaign_name ?? null, anzeige: lead?.ad_name ?? null, gruppe: lead?.adset_name ?? null },
      eingegangen: lead?.created_time ?? null,
      ...(kanal ? { kanal: /mail/i.test(kanal) ? 'E-Mail' : /tele|phone/i.test(kanal) ? 'Telefon' : kanal } : {}),
      ...(nameFeld.adresse && !strasse ? { adresse_aus_name: true } : {}),
      // Die Antworten, wie die Person sie im Formular gab; die Einwilligung gab sie dort (Datenschutz-Link im Formular).
      formular: felder,
      einwilligung_text: 'Sofortformular von Meta, mit dem Datenschutz-Link des Formulars',
    },
  };
}

/** Eine Zeile CSV in Felder, mit Anführungszeichen. */
function zeileTeilen(z, trenner) {
  const aus = []; let feld = '', drin = false;
  for (let i = 0; i < z.length; i++) {
    const c = z[i];
    if (drin) {
      if (c === '"' && z[i + 1] === '"') { feld += '"'; i++; } else if (c === '"') drin = false; else feld += c;
    } else if (c === '"') drin = true;
    else if (c === trenner) { aus.push(feld); feld = ''; } else feld += c;
  }
  aus.push(feld);
  return aus;
}

/** Zeilen einer CSV, auch mit Zeilenumbrüchen in Anführungszeichen. */
function zeilen(text) {
  const aus = []; let z = '', drin = false;
  for (const c of text.replace(/\r\n?/g, '\n')) {
    if (c === '"') drin = !drin;
    if (c === '\n' && !drin) { if (z.trim()) aus.push(z); z = ''; } else z += c;
  }
  if (z.trim()) aus.push(z);
  return aus;
}

/**
 * Die Datei, die das Leads-Center von Meta herunterlädt (CSV, mit Komma oder Tabulator, oft UTF-16), als Leads im
 * Aufbau der Graph-Schnittstelle. Spalten ausser denen von Meta (id, created_time, ad_name, …) sind Formularfelder.
 */
export function leadsAusCsv(text) {
  const z = zeilen(String(text ?? '').replace(/^\uFEFF/, ''));
  if (z.length < 2) return [];
  const trenner = (z[0].match(/\t/g)?.length ?? 0) > (z[0].match(/,/g)?.length ?? 0) ? '\t' : (z[0].match(/;/g)?.length ?? 0) > (z[0].match(/,/g)?.length ?? 0) ? ';' : ',';
  const kopf = zeileTeilen(z[0], trenner).map(k => k.trim());
  const META = { id: /^(id|lead_id|lead_id_)$/, created_time: /^(created_time|erstellt|erstellt_am|erstellungsdatum|datum|created|date_created|zeit)$/, ad_name: /^(ad_name|anzeige|anzeigenname)$/,
    adset_name: /^(adset_name|anzeigengruppe)$/, campaign_name: /^(campaign_name|kampagne|kampagnenname)$/, form_id: /^form_id$/, form_name: /^(form_name|formular|formularname)$/, platform: /^(platform|plattform)$/ };
  // Spalten, die das Leads-Center selbst führt: Phase («Neu»), Zuständige («Eigentümer: Unassigned», nicht der
  // Eigentümer der Liegenschaft), Labels. Sie sind keine Antworten der Person.
  const ohne = /^(ad_id|adset_id|campaign_id|is_organic|lead_status|status|phase|stage|eigentumer|owner|zugewiesen|assignee|inbox_url|quelle|source|labels?|notizen?|notes?)$/;
  return z.slice(1).map(r => {
    const w = zeileTeilen(r, trenner);
    const lead = { field_data: [] };
    kopf.forEach((k, i) => {
      const v = (w[i] ?? '').trim();
      const m = Object.entries(META).find(([, re]) => re.test(klein(k)));
      if (m) lead[m[0]] = v || null;
      else if (!ohne.test(klein(k)) && v) lead.field_data.push({ name: k, values: [v] });
    });
    return lead;
  });
}

/** Text einer hochgeladenen Datei: das Leads-Center schreibt UTF-16 mit Kennung, sonst UTF-8. */
export function dateiText(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b.subarray(2));
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b.subarray(2));
  return new TextDecoder('utf-8').decode(b);
}
