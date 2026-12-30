/* =====================================================================
   HEILFASTEN-KÄUFE VON DIGISTORE NACH HUBSPOT (seit 02.12.2026)
   Digistore meldet jeden Kauf und jede Erstattung an diese Adresse
   (Digistore → Einstellungen → Integrationen (IPN), Typ „Generisch“).
   Die Funktion prüft die Unterschrift und trägt die Person über die
   HubSpot-Formular-Schnittstelle in Franz' HubSpot ein (ohne Schlüssel):
     Heilfasten 2027 gebucht = Gebucht (bzw. „Erstattet / storniert“),
     Kaufdatum, Bestellnummer, Partner, Betrag.
   Das aktive Segment „Heilfasten 2027 – Teilnehmer (gebucht)“ zählt sie.

   EINSTELLUNGEN (Netlify-Umgebungsvariablen):
     DIGISTORE_IPN_PASSPHRASE   Geheimes Kennwort, identisch mit dem Feld
                                „SHA-Passphrase“ der Anbindung in Digistore.
                                Ohne Kennwort nimmt die Funktion nichts an.
     HUBSPOT_PORTAL_ID          143791503
     HUBSPOT_KAUF_FORM_GUID     bc377496-e459-4bd9-a514-9143fccfee02
     HEILFASTEN_PRODUKT_IDS     Digistore-Produkt-IDs, Komma getrennt (Standard 763425)
     RESEND_API_KEY             Versand der ausdrücklich bestellten Fastenpaket-Mail
     HF27_ROSEN_PAUSE           Optional 1 für einen Versandstopp (HubSpot läuft weiter)
     HF27_ROSEN_SPERRE          Widerrufe vor dem Versand (Bestellnummern, Komma getrennt)
   Klappt HubSpot nicht, geht eine Meldung an info@ (über Resend).
   Digistore erwartet als Antwort genau „OK“, sonst versucht es es erneut.
   ===================================================================== */
import crypto from 'node:crypto';
import { produktiv, pruefeVersand, verarbeitePaket } from '../lib/fastenpakete.mjs';

export const config = { path: '/api/digistore' };

const PORTAL = process.env.HUBSPOT_PORTAL_ID || '143791503';
const FORMULAR = process.env.HUBSPOT_KAUF_FORM_GUID || 'bc377496-e459-4bd9-a514-9143fccfee02';
const PRODUKTE = (process.env.HEILFASTEN_PRODUKT_IDS || '763425').split(',').map((s) => s.trim()).filter(Boolean);
const MELDUNG_AN = process.env.EMPFAENGER || 'info@akademie-besseres-leben.eu';
const MELDUNG_ABSENDER = process.env.ABSENDER || 'Webseite Akademie <formular@akademie-besseres-leben.eu>';

const text = (status, t) => new Response(t, { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });

/* Unterschrift genau wie Digistores PHP-Beispiel „digistore_signature“:
   Schlüssel sortieren, leere Werte auslassen, je Paar "schluessel=wert" + Kennwort,
   SHA-512, Großbuchstaben. */
function signatur(kennwort, werte, grossSchluessel) {
  const schluessel = Object.keys(werte).filter((k) => k !== 'sha_sign' && k !== 'SHASIGN');
  const sortKey = (k) => (grossSchluessel ? k.toUpperCase() : k);
  schluessel.sort((a, b) => (sortKey(a) < sortKey(b) ? -1 : sortKey(a) > sortKey(b) ? 1 : 0));
  let s = '';
  for (const k of schluessel) {
    const v = werte[k];
    if (v === undefined || v === null || v === '') continue;
    s += sortKey(k) + '=' + v + kennwort;
  }
  return crypto.createHash('sha512').update(s, 'utf8').digest('hex').toUpperCase();
}
function gleich(a, b) {
  const x = Buffer.from(String(a || '').toUpperCase()), y = Buffer.from(String(b || ''));
  return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y);
}

function datum(w) {
  const roh = String(w.order_date || w.transaction_date || w.order_date_time || '').slice(0, 10);
  const d = /^\d{4}-\d{2}-\d{2}$/.test(roh) ? roh : new Date().toISOString().slice(0, 10);
  return String(Date.parse(d + 'T00:00:00Z')); // HubSpot-Datumsfeld: Mitternacht UTC in Millisekunden
}

async function anHubspot(w, status) {
  const email = String(w.email || w.address_email || w.buyer_email || '').trim().toLowerCase();
  if (!email) return { ok: false, grund: 'Keine E-Mail-Adresse in der Meldung' };
  const betrag = String(w.amount || w.transaction_amount || '').replace(',', '.');
  const felder = [
    ['email', email],
    ['firstname', w.address_first_name || w.first_name],
    ['lastname', w.address_last_name || w.last_name],
    ['phone', w.address_phone_no || w.phone_no],
    ['country', w.address_country],
    ['zip', w.address_zipcode],
    ['heilfasten_status', status],
    ['heilfasten_kaufdatum', datum(w)],
    ['heilfasten_bestellnummer', w.order_id],
    ['heilfasten_partner', w.affiliate_name],
    ['heilfasten_betrag', /^\d+(\.\d+)?$/.test(betrag) ? betrag : ''],
  ].filter(([, v]) => v).map(([name, value]) => ({ objectTypeId: '0-1', name, value: String(value).slice(0, 250) }));
  try {
    const r = await fetch(`https://api-eu1.hsforms.com/submissions/v3/integration/submit/${PORTAL}/${FORMULAR}`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ submittedAt: Date.now(), fields: felder, context: { pageUri: 'https://akademie-besseres-leben.eu/heilfasten-2027/', pageName: 'Heilfasten 2027 – Kauf über Digistore' } }) });
    if (r.ok) return { ok: true };
    return { ok: false, grund: 'HubSpot ' + r.status + ': ' + (await r.text()).slice(0, 400) };
  } catch (e) { return { ok: false, grund: 'HubSpot nicht erreichbar: ' + e.message }; }
}

async function melden(w, status, grund) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return;
  const zeilen = [['Ereignis', w.event], ['Status', status], ['Bestellung', w.order_id], ['Vorname', w.address_first_name],
    ['Nachname', w.address_last_name], ['E-Mail', w.email || w.address_email], ['Betrag', w.amount], ['Partner', w.affiliate_name], ['Fehler', grund]]
    .filter(([, v]) => v).map(([t, v]) => `${t}: ${v}`).join('\n');
  await fetch('https://api.resend.com/emails', {
    method: 'POST', headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' },
    body: JSON.stringify({ from: MELDUNG_ABSENDER, to: [MELDUNG_AN], subject: '[nicht in HubSpot] Heilfasten-Kauf ' + (w.order_id || ''),
      text: 'Ein Heilfasten-Kauf von Digistore konnte nicht in HubSpot eingetragen werden. Bitte von Hand nachtragen.\n\n' + zeilen }) })
    .catch((e) => console.error('Resend-Fehler', e.message));
}

export default async (req, context) => {
  if (req.method !== 'POST') return text(405, 'Nur POST.');
  const kennwort = process.env.DIGISTORE_IPN_PASSPHRASE;
  if (!kennwort) { console.error('DIGISTORE_IPN_PASSPHRASE fehlt.'); return text(503, 'Nicht eingerichtet.'); }

  let w = {};
  const art = req.headers.get('content-type') || '';
  const roh = await req.text();
  if (art.includes('application/json')) { try { w = JSON.parse(roh); } catch { return text(400, 'Ungültige Daten.'); } }
  else w = Object.fromEntries(new URLSearchParams(roh));
  if (!w || typeof w !== 'object' || Array.isArray(w) || Object.values(w).some(v => v !== null && typeof v === 'object')) {
    return text(400, 'Ungültige Daten.');
  }

  if (!gleich(w.sha_sign || w.SHASIGN, signatur(kennwort, w, false)) && !gleich(w.sha_sign || w.SHASIGN, signatur(kennwort, w, true))) {
    console.error('Digistore: Unterschrift passt nicht, verworfen. Ereignis:', w.event);
    return text(403, 'Unterschrift ungültig.');
  }

  const ereignis = String(w.event || '');
  if (ereignis === 'connection_test') {
    if (produktiv(req, context)) {
      try { await pruefeVersand(); }
      catch { console.error('Fastenpakete: Verbindungstest fehlgeschlagen.'); return text(503, 'Versand nicht bereit.'); }
    }
    return text(200, 'OK');
  }
  if (PRODUKTE.length && w.product_id && !PRODUKTE.includes(String(w.product_id))) return text(200, 'OK');

  let status = '';
  if (ereignis === 'on_payment') status = 'gebucht';
  else if (ereignis === 'on_refund' || ereignis === 'on_chargeback') status = 'erstattet';
  // Zusatzfelder gehen ausschließlich an die Versandprüfung. Der bisherige
  // Kauf- und Erstattungsabgleich bleibt von einem Versandfehler unabhängig.
  const paket = produktiv(req, context) ? verarbeitePaket(w, context).catch(() => {
    console.error('Fastenpakete: Abgleich oder Versand nicht bestätigt. IPN bitte erneut zustellen.');
    return false;
  }) : null;
  if (status) {
    const hs = await anHubspot(w, status);
    if (!hs.ok) { console.error('Digistore → HubSpot: ' + hs.grund); await melden(w, status, hs.grund); }
  }
  if (await paket === false) return text(503, 'Erneut versuchen.');
  return text(200, 'OK');
};
