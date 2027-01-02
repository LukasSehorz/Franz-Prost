/* =====================================================================
   ANMELDUNG ZUM INFOABEND (seit 29.11.2026)
   Nimmt das Formular auf /heilfasten-2027/infoabend/ entgegen und
   1. legt die Person als Kontakt in Franz' HubSpot an (Formular
      „Infoabend-Anmeldung“, über die Formular-Schnittstelle von HubSpot,
      dafür ist KEIN Schlüssel nötig, nur Portal-ID und Formular-ID),
   2. schickt sofort die Einladung mit Zoom-Link und Kalendereintrag
      über Resend (gleicher Zugang wie das Kontaktformular).
   Klappt HubSpot nicht oder ist es noch nicht eingerichtet, geht eine
   Ersatz-Mail mit allen Angaben an info@, damit keine Anmeldung verloren geht.

   EINSTELLUNGEN (Netlify-Umgebungsvariablen, nichts davon ist geheim
   außer RESEND_API_KEY, der schon für das Kontaktformular gesetzt ist):
     HUBSPOT_PORTAL_ID          143791503 (Franz, EU-Rechenzentrum)
     HUBSPOT_FORM_GUID          ID des HubSpot-Formulars (Standard: e99f9b75-…, „Infoabend-Anmeldung Heilfasten 2027 (Webseite)“)
     HUBSPOT_ABO_INFOABEND      nur setzen, wenn in HubSpot die DSGVO-Funktionen an sind: ID der Abo-Art für den Infoabend
     HUBSPOT_ABO_NEWSLETTER     dito, Abo-Art für weitere Infos (nur mit Häkchen). Ohne diese beiden steht der Wunsch
                                im Kontaktfeld „Infoabend Newsletter“ (ja/nein).
     INFOABEND_ZOOM             Zoom-Link (sonst der Link unten)
     MELDUNG_JEDE_ANMELDUNG     "ja" = jede Anmeldung zusätzlich an info@ melden

   Spamschutz wie beim Kontaktformular: Feldfalle, unterschriebener
   Prüfwert, Zeitfalle 3 s, Inhaltsfilter.
   ===================================================================== */
import crypto from 'node:crypto';

export const config = { path: '/api/infoabend' };

const ZOOM = process.env.INFOABEND_ZOOM || 'https://us06web.zoom.us/j/85336517832?pwd=8vDArGoKzyeqLWbFhbhGF5mY0ucFz8.1';
const ZOOM_ID = '853 3651 7832';
const SEITE = 'https://akademie-besseres-leben.eu/heilfasten-2027/infoabend/';
const ABSENDER = process.env.EINLADUNG_ABSENDER || 'Franz Prost <info@akademie-besseres-leben.eu>';
const ANTWORT_AN = 'info@akademie-besseres-leben.eu';
const MELDUNG_AN = process.env.EMPFAENGER || 'info@akademie-besseres-leben.eu';
const MELDUNG_ABSENDER = process.env.ABSENDER || 'Webseite Akademie <formular@akademie-besseres-leben.eu>';
const PORTAL = process.env.HUBSPOT_PORTAL_ID || '143791503';
const MINDESTALTER_MS = 3000;
const HOECHSTALTER_MS = 24 * 60 * 60 * 1000;

// Termin (UTC): Fr. 08.01.2027, 19:00 bis 21:30 Uhr in Deutschland/Österreich
const START = '20270108T180000Z', ENDE = '20270108T203000Z';
const TITEL = 'Infoabend Heilfasten 2027 mit Franz Prost';

const TEXT_ANMELDUNG = 'Ich melde mich zum kostenlosen Infoabend Heilfasten 2027 am 08.01.2027 an und erhalte dazu die Einladung und Erinnerungen per E-Mail.';
const TEXT_NEWSLETTER = 'Ja, ich möchte nach dem Infoabend weitere Informationen zum Heilfasten und zu Veranstaltungen der Akademie für ein besseres Leben per E-Mail erhalten. Abmelden geht jederzeit.';

function schluessel() {
  const quelle = process.env.FORMULAR_GEHEIMNIS || process.env.RESEND_API_KEY || '';
  return crypto.createHash('sha256').update('akademie-infoabend:' + quelle).digest();
}
function unterschrift(zeit) {
  return crypto.createHmac('sha256', schluessel()).update(zeit).digest('base64url').slice(0, 22);
}
function pruefwertAlter(wert) {
  const m = /^([0-9a-z]{6,12})\.([A-Za-z0-9_-]{22})$/.exec(String(wert || '').trim());
  if (!m) return null;
  const soll = Buffer.from(unterschrift(m[1])), ist = Buffer.from(m[2]);
  if (soll.length !== ist.length || !crypto.timingSafeEqual(soll, ist)) return null;
  return Date.now() - parseInt(m[1], 36);
}
const SPAM = [/freeb2bdata|b2b ?data/i, /\b(seo|backlinks?|casino|crypto|bitcoin|viagra|forex)\b/i, /https?:\/\//i, /[Ѐ-ӿ一-鿿]/];

const json = (status, d) => new Response(JSON.stringify(d), {
  status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
// Bei abgewiesenen Anfragen dürfen auch ältere Formulare keinen Erfolg melden.
const verwerfen = () => json(400, { ok: false, fehler: 'Wir konnten Ihre Angaben nicht prüfen. Bitte überprüfen Sie Ihre Eingaben oder schreiben Sie uns an info@akademie-besseres-leben.eu.' });
const h = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
  .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const istEmail = (s) => /^[^\s@<>,;]+@[^\s@<>,;]+\.[a-z]{2,}$/i.test(String(s || '').trim());
const kennung = (s) => String(s || '').trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 64);

/* ---------- Kalender ---------- */
const enc = encodeURIComponent;
const beschreibung = `Infoabend zum Heilfasten 2027 mit Franz Prost, live per Zoom.\n\nZum Zoom: ${ZOOM}\nMeeting-ID: ${ZOOM_ID}\n\nAlle Infos: ${SEITE}`;
const googleLink = () => 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + enc(TITEL)
  + '&dates=' + START + '%2F' + ENDE + '&details=' + enc(beschreibung) + '&location=' + enc('Zoom: ' + ZOOM);
const outlookLink = () => 'https://outlook.live.com/calendar/0/deeplink/compose?path=%2Fcalendar%2Faction%2Fcompose&rru=addevent&subject='
  + enc(TITEL) + '&startdt=2027-01-08T18%3A00%3A00Z&enddt=2027-01-08T20%3A30%3A00Z&body=' + enc(beschreibung.replace(/\n/g, '<br>'))
  + '&location=' + enc('Zoom: ' + ZOOM);
function icsFalten(zeile) {
  const teile = []; let rest = zeile;
  while (Buffer.byteLength(rest) > 74) { let n = 74; while (Buffer.byteLength(rest.slice(0, n)) > 74) n--; teile.push(rest.slice(0, n)); rest = rest.slice(n); }
  teile.push(rest); return teile.join('\r\n ');
}
const icsText = (s) => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
function ics() {
  const stempel = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Akademie fuer ein besseres Leben//Heilfasten 2027//DE', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT', 'UID:infoabend-heilfasten-2027@akademie-besseres-leben.eu', 'DTSTAMP:' + stempel, 'SEQUENCE:1',
    'DTSTART:' + START, 'DTEND:' + ENDE, 'SUMMARY:' + icsText(TITEL), 'LOCATION:' + icsText('Zoom: ' + ZOOM), 'URL:' + ZOOM,
    'DESCRIPTION:' + icsText(beschreibung + '\n\nAkademie für ein besseres Leben'), 'STATUS:CONFIRMED', 'TRANSP:OPAQUE',
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-P1D', 'DESCRIPTION:Morgen: Infoabend Heilfasten 2027 um 19:00 Uhr', 'END:VALARM',
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-PT1H', 'DESCRIPTION:In einer Stunde: Infoabend Heilfasten 2027 per Zoom', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'].map(icsFalten).join('\r\n') + '\r\n';
}

/* ---------- Einladung ---------- */
// Microsoft-Privatpostfächer (Hotmail, Outlook.com, Live, MSN) sortieren Mails von neuen Absendern
// mit Kalenderanhang oft in „Junk“. Dort ohne Anhang senden, die .ics-Datei steht als Link in der Mail.
const ICS_URL = 'https://akademie-besseres-leben.eu/heilfasten-2027/infoabend/infoabend-heilfasten-2027.ics';
const istMicrosoftPrivat = (email) => /@(hotmail|outlook|live|msn|windowslive|passport)\.[a-z.]+$/i.test(String(email));
const GRUEN = '#003130', GOLD = '#ad8f3a', TINTE = '#293e3e', GRAU = '#5b6962';
function knopf(href, text, hell) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto;"><tr><td style="border-radius:40px;background:${hell ? '#ffffff' : GOLD};${hell ? 'border:2px solid ' + GOLD + ';' : ''}">
  <a href="${h(href)}" target="_blank" style="display:inline-block;padding:15px 34px;font:700 17px/22px Arial,sans-serif;color:${hell ? GOLD : '#ffffff'};text-decoration:none;border-radius:40px;">${text}</a></td></tr></table>`;
}
function einladungHtml(w, mitAnhang = true) {
  const p = (t) => `<p style="margin:0 0 16px;font:400 16px/26px Arial,sans-serif;color:${TINTE};">${t}</p>`;
  const punkt = (zeit, text) => `<tr><td style="padding:6px 14px 6px 0;font:700 14px/22px Arial,sans-serif;color:${GOLD};white-space:nowrap;vertical-align:top;">${zeit}</td><td style="padding:6px 0;font:400 15px/22px Arial,sans-serif;color:${TINTE};">${text}</td></tr>`;
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Ihre Einladung zum Infoabend</title></head>
<body style="margin:0;padding:0;background:#f4f2ec;">
<div style="display:none;max-height:0;overflow:hidden;">Freitag, 8. Januar 2027, 19:00 Uhr, live per Zoom. Hier ist Ihr Link.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f2ec;"><tr><td style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:8px;overflow:hidden;">
<tr><td style="background:${GRUEN};padding:28px 32px;border-bottom:3px solid ${GOLD};">
  <div style="font:700 13px/18px Arial,sans-serif;letter-spacing:3px;text-transform:uppercase;color:#d5bc78;">Einladung zum Infoabend</div>
  <div style="font:800 28px/34px Arial,sans-serif;color:#ffffff;margin-top:8px;">Heilfasten 2027</div>
  <div style="font:400 16px/24px Arial,sans-serif;color:#e8eee9;margin-top:4px;">mit Franz Prost, live per Zoom</div>
</td></tr>
<tr><td style="padding:32px 32px 8px;">
  ${p('Hallo ' + h(w.vorname) + ',')}
  ${p('schön, dass Sie dabei sind. Sie sind für den kostenlosen Infoabend angemeldet. Hier sind alle Angaben, damit Sie am Abend nur noch klicken müssen.')}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fbfaf6;border:1px solid #e6e1d3;border-radius:8px;margin:8px 0 24px;"><tr><td style="padding:20px 22px;">
    <div style="font:800 22px/28px Arial,sans-serif;color:${GRUEN};">Freitag, 8. Januar 2027</div>
    <div style="font:400 16px/24px Arial,sans-serif;color:${TINTE};margin-top:2px;">Beginn 19:00 Uhr (deutsche und österreichische Zeit), Ende gegen 21:30 Uhr</div>
    <div style="font:400 14px/22px Arial,sans-serif;color:${GRAU};margin-top:8px;">Zoom-Meeting-ID: ${ZOOM_ID}</div>
  </td></tr></table>
  ${knopf(ZOOM, 'Zum Infoabend (Zoom)')}
  <p style="margin:12px 0 26px;text-align:center;font:400 13px/20px Arial,sans-serif;color:${GRAU};">Dieser Knopf funktioniert am Abend. Heben Sie die E-Mail bis dahin auf.</p>
  <div style="font:700 15px/22px Arial,sans-serif;color:${GRUEN};margin:0 0 8px;">Gleich in den Kalender eintragen</div>
  <p style="margin:0 0 24px;font:400 15px/24px Arial,sans-serif;color:${TINTE};">
    <a href="${h(googleLink())}" target="_blank" style="color:${GOLD};font-weight:700;">Google Kalender</a> &nbsp;·&nbsp;
    <a href="${h(outlookLink())}" target="_blank" style="color:${GOLD};font-weight:700;">Outlook</a> &nbsp;·&nbsp;
    ${mitAnhang ? 'iPhone und Mac: Datei „Infoabend-Heilfasten-2027.ics“ im Anhang antippen' : `<a href="${h(ICS_URL)}" target="_blank" style="color:${GOLD};font-weight:700;">Apple Kalender (iPhone und Mac)</a>`}</p>
  <div style="font:700 15px/22px Arial,sans-serif;color:${GRUEN};margin:0 0 6px;">Das erwartet Sie</div>
  <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 24px;">
    ${punkt('19:00', 'Begrüßung durch Franz Prost')}
    ${punkt('19:10', 'Musikalische Einstimmung mit Małgorzata Magdalena Würzner')}
    ${punkt('19:25', 'Heilfasten 2027: das ganze Programm, vier Wochen Vorbereitung, 7 oder 21 Fastentage')}
    ${punkt('20:20', 'Dr. med. Thomas Rau: Biologische Medizin und Heilfasten')}
    ${punkt('20:40', 'Dr. med. Ralf Heinrich: Atmung, Bewusstsein und integrative Medizin')}
    ${punkt('ab 21:00', 'Ihre Fragen')}
  </table>
  <div style="font:700 15px/22px Arial,sans-serif;color:${GRUEN};margin:0 0 6px;">Zwei kleine Tipps</div>
  ${p('Sie brauchen nur einen Computer, ein Tablet oder ein Handy mit Internet. Wenn Sie Zoom noch nie benutzt haben, können Sie es vorher unter <a href="https://zoom.us/test" target="_blank" style="color:' + GOLD + ';">zoom.us/test</a> ausprobieren.')}
  ${p('Wählen Sie sich am besten fünf Minuten vor Beginn ein. Wir erinnern Sie vor dem Abend noch einmal per E-Mail.')}
  ${p('Haben Sie Fragen? Antworten Sie einfach auf diese E-Mail oder rufen Sie an: +49 1522 1936474.')}
  ${p('Ich freue mich auf Sie.<br><b>Franz Prost</b><br><span style="color:' + GRAU + ';">Präsident, Akademie für ein besseres Leben</span>')}
</td></tr>
<tr><td style="padding:18px 32px 26px;border-top:1px solid #ece8dc;font:400 12px/19px Arial,sans-serif;color:#8a8f86;">
  Sie erhalten diese E-Mail, weil Sie sich auf akademie-besseres-leben.eu für den Infoabend angemeldet haben.
  Akademie für ein besseres Leben (Verein, ZVR 1710779695), Nötsch 15, 9611 Nötsch im Gailtal, Österreich ·
  <a href="https://akademie-besseres-leben.eu/datenschutzerklaerung/" style="color:#8a8f86;">Datenschutz</a> ·
  <a href="https://akademie-besseres-leben.eu/impressum/" style="color:#8a8f86;">Impressum</a>.
  Sie möchten keine Erinnerung? Antworten Sie kurz mit „Abmelden“.
</td></tr></table></td></tr></table></body></html>`;
}
function einladungText(w, mitAnhang = true) {
  return `Hallo ${w.vorname},

schön, dass Sie dabei sind. Sie sind für den kostenlosen Infoabend Heilfasten 2027 angemeldet.

Freitag, 8. Januar 2027, 19:00 Uhr (Ende gegen 21:30 Uhr), live per Zoom
Zum Infoabend: ${ZOOM}
Meeting-ID: ${ZOOM_ID}

In den Kalender:
Google: ${googleLink()}
Outlook: ${outlookLink()}
${mitAnhang ? 'iPhone und Mac: Datei im Anhang öffnen.' : 'iPhone und Mac: ' + ICS_URL}

Zoom vorher testen: https://zoom.us/test
Fragen? Einfach auf diese E-Mail antworten oder anrufen: +49 1522 1936474.

Ich freue mich auf Sie.
Franz Prost
Akademie für ein besseres Leben (Verein, ZVR 1710779695), Nötsch 15, 9611 Nötsch im Gailtal, Österreich
Datenschutz: https://akademie-besseres-leben.eu/datenschutzerklaerung/`;
}

/* ---------- HubSpot ---------- */
async function anHubspot(w, quelle) {
  const formular = process.env.HUBSPOT_FORM_GUID || 'e99f9b75-2d44-4863-808d-f2cdd50a5233';
  if (!formular) return { ok: false, grund: 'HubSpot noch nicht eingerichtet (HUBSPOT_FORM_GUID fehlt)' };
  const felder = [
    ['firstname', w.vorname], ['email', w.email], ['phone', w.telefon],
    ['infoabend_quelle', quelle.quelle], ['infoabend_kampagne', quelle.kampagne],
    ['infoabend_partner', quelle.partner], ['infoabend_newsletter', w.newsletter ? 'ja' : 'nein'],
  ].filter(([, v]) => v).map(([name, value]) => ({ objectTypeId: '0-1', name, value }));
  const aboInfo = process.env.HUBSPOT_ABO_INFOABEND, aboNews = process.env.HUBSPOT_ABO_NEWSLETTER;
  let legal;
  if (w.newsletter && aboNews) {
    const kom = [{ value: true, subscriptionTypeId: Number(aboNews), text: TEXT_NEWSLETTER }];
    if (aboInfo) kom.unshift({ value: true, subscriptionTypeId: Number(aboInfo), text: TEXT_ANMELDUNG });
    legal = { consent: { consentToProcess: true, text: TEXT_ANMELDUNG, communications: kom } };
  } else if (aboInfo) {
    legal = { legitimateInterest: { value: true, subscriptionTypeId: Number(aboInfo), legalBasis: 'PERFORMANCE_OF_CONTRACT', text: TEXT_ANMELDUNG } };
  }
  const koerper = { submittedAt: Date.now(), fields: felder, context: { pageUri: SEITE, pageName: 'Infoabend Heilfasten 2027' } };
  if (legal) koerper.legalConsentOptions = legal;
  try {
    const r = await fetch(`https://api-eu1.hsforms.com/submissions/v3/integration/submit/${PORTAL}/${formular}`, {
      method: 'POST', signal: AbortSignal.timeout(7000), headers: { 'content-type': 'application/json' }, body: JSON.stringify(koerper) });
    if (r.ok) return { ok: true };
    return { ok: false, grund: 'HubSpot HTTP ' + r.status };
  } catch { return { ok: false, grund: 'HubSpot nicht erreichbar' }; }
}

async function resend(key, mail) {
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST', signal: AbortSignal.timeout(7000),
      headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' }, body: JSON.stringify(mail) });
    if (r.ok && (await r.json()).id) return true;
    console.error('Infoabend: Versand nicht bestätigt. HTTP', r.status);
  } catch {
    console.error('Infoabend: keine verwertbare Antwort vom Maildienst.');
  }
  return false;
}

function meldungHtml(w, quelle, grund) {
  const zeilen = [['Vorname', w.vorname], ['E-Mail', w.email], ['Telefon', w.telefon], ['Weitere Infos gewünscht', w.newsletter ? 'ja' : 'nein'],
    ['Quelle', quelle.quelle], ['Medium', quelle.medium], ['Kampagne', quelle.kampagne], ['Partner', quelle.partner], ['Hinweis', grund]]
    .filter(([, v]) => v).map(([t, v]) => `<tr><td style="padding:8px 14px;border-bottom:1px solid #eee;font:13px Arial;color:#5b6157;">${h(t)}</td><td style="padding:8px 14px;border-bottom:1px solid #eee;font:15px Arial;color:#1d2419;">${h(v)}</td></tr>`).join('');
  return `<!doctype html><html lang="de"><body style="font-family:Arial,sans-serif;padding:20px;"><h2 style="color:#003130;">Neue Anmeldung zum Infoabend</h2><table cellpadding="0" cellspacing="0">${zeilen}</table></body></html>`;
}

export default async (req) => {
  if (req.method === 'GET') {
    const z = Date.now().toString(36);
    return json(200, { t: z + '.' + unterschrift(z), wartenMs: MINDESTALTER_MS });
  }
  if (req.method !== 'POST') return json(405, { fehler: 'Nur GET und POST.' });
  const key = process.env.RESEND_API_KEY;
  if (!key) { console.error('RESEND_API_KEY fehlt.'); return json(503, { fehler: 'Anmeldung gerade nicht möglich.' }); }

  let d;
  try { d = await req.json(); } catch { return json(400, { fehler: 'Ungültige Daten.' }); }
  if (!d || typeof d !== 'object' || Array.isArray(d)) return verwerfen();
  const w = {
    vorname: String(d.vorname || '').trim().slice(0, 80),
    email: String(d.email || '').trim().toLowerCase().slice(0, 200),
    telefon: String(d.telefon || '').trim().replace(/[^\d+ ()/-]/g, '').slice(0, 40),
    newsletter: d.newsletter === true || d.newsletter === 'ja',
  };
  const quelle = {
    quelle: kennung(d.utm_source) || 'direkt', medium: kennung(d.utm_medium), kampagne: kennung(d.utm_campaign),
    partner: /^[A-Za-z0-9_-]{1,64}$/.test(String(d.aff || '')) ? String(d.aff) : '',
  };

  if (String(d['bot-field'] || '').trim()) return verwerfen();
  const alter = pruefwertAlter(d.pruefwert);
  // Nur diese Antwort erlaubt eine einmalige Wiederholung. Bis hier wurde nichts übertragen.
  if (alter == null || alter < MINDESTALTER_MS || alter > HOECHSTALTER_MS) {
    return json(409, { ok: false, pruefungErneuern: true, fehler: 'Bitte laden Sie die Seite neu und versuchen Sie es noch einmal.' });
  }
  if (!w.vorname || !istEmail(w.email)) return json(400, { fehler: 'Bitte geben Sie Ihren Vornamen und eine gültige E-Mail-Adresse ein.' });
  if (SPAM.some((r) => r.test(w.vorname))) return verwerfen();

  // 1. HubSpot (Speicherort der Anmeldungen)
  const hs = await anHubspot(w, quelle);
  if (!hs.ok) console.error('Infoabend: ' + hs.grund);

  // 2. Einladung an die angemeldete Person (bei Microsoft-Privatpostfächern ohne Anhang)
  const mitAnhang = !istMicrosoftPrivat(w.email);
  const eingeladen = await resend(key, {
    from: ABSENDER, to: [w.email], reply_to: ANTWORT_AN,
    subject: 'Ihre Einladung: Infoabend Heilfasten 2027 am 8. Januar um 19 Uhr',
    html: einladungHtml(w, mitAnhang), text: einladungText(w, mitAnhang),
    ...(mitAnhang ? { attachments: [{ filename: 'Infoabend-Heilfasten-2027.ics', content: Buffer.from(ics()).toString('base64'), content_type: 'text/calendar; charset=utf-8' }] } : {}),
  });

  // 3. Ersatz-Meldung an info@, wenn HubSpot fehlt oder hakt (oder wenn jede Anmeldung gemeldet werden soll)
  let ersatzGespeichert = false;
  if (!hs.ok || process.env.MELDUNG_JEDE_ANMELDUNG === 'ja') {
    ersatzGespeichert = await resend(key, {
      from: MELDUNG_ABSENDER, to: [MELDUNG_AN], reply_to: w.email,
      subject: (hs.ok ? '' : '[nicht in HubSpot] ') + 'Anmeldung Infoabend: ' + w.vorname + ' (' + quelle.quelle + ')',
      html: meldungHtml(w, quelle, hs.ok ? '' : hs.grund + (eingeladen ? '' : ' · Einladung konnte NICHT gesendet werden')),
      text: `Neue Anmeldung zum Infoabend\nVorname: ${w.vorname}\nE-Mail: ${w.email}\nTelefon: ${w.telefon}\nQuelle: ${quelle.quelle}\nPartner: ${quelle.partner}\n${hs.ok ? '' : hs.grund}`,
    });
  }

  // Kontakt und Einladung sind zwei unabhängige Ergebnisse. Ein Fehler im
  // Benachrichtigungskanal darf eine gespeicherte Anmeldung nicht zurücksetzen.
  const angemeldet = hs.ok || (ersatzGespeichert && eingeladen);
  if (!angemeldet && !eingeladen) {
    if (ersatzGespeichert) {
      return json(502, { ok: false, fehler: 'Wir konnten Ihre Anmeldung nicht bestätigen. Ihre Anfrage wurde an das Team der Akademie weitergeleitet. Bei Fragen erreichen Sie uns unter info@akademie-besseres-leben.eu.' });
    }
    return json(502, { ok: false, fehler: 'Die Anmeldung hat leider nicht geklappt. Bitte versuchen Sie es noch einmal oder schreiben Sie an info@akademie-besseres-leben.eu.' });
  }
  if (!angemeldet || !eingeladen) {
    // Auch Seiten mit einem älteren Skript zeigen so keine falsche Versandzusage.
    const fehler = angemeldet
      ? 'Ihre Anmeldung ist gespeichert. Wir konnten den E-Mail-Versand nicht bestätigen. Bitte schreiben Sie bei Bedarf an info@akademie-besseres-leben.eu.'
      : 'Die Einladung wurde zum Versand angenommen. Wir konnten Ihre Anmeldung für die Erinnerungen nicht speichern.';
    return json(200, { ok: false, angemeldet, eingeladen, fehler });
  }
  return json(200, { ok: true, angemeldet, eingeladen });
};
