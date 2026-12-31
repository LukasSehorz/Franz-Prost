// Digistore schickt Zahlung und Zusatzformular als getrennte, signierte IPNs.
// Nur Bestellungen dieses Kurses und das explizite Rosen-Häkchen zählen.
import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes, randomUUID } from 'node:crypto';
import { getStore } from '@netlify/blobs';
import { paketmail } from './fastenpakete-mail.mjs';

const PRODUKT = '763425';
const FORMULAR = '9397';
const FELD = 'data-hf27_rosenpakete_optin_v1';
const STUNDE = 3600_000;
const text = (v) => String(v ?? '').trim();
const normal = (v) => text(v).toLowerCase();
const speicher = () => getStore({ name: 'hf27-rosenpakete-v1', consistency: 'strong', region: 'eu-central-1' });

export function produktiv(req, context) {
  return new URL(req.url).hostname === 'akademie-besseres-leben.eu'
    && (!context?.deploy?.context || context.deploy.context === 'production')
    && process.env.HF27_ROSEN_PAUSE !== '1';
}

// Verbindungstest prüft Schreibrechte und bedingtes Speichern, ohne Kundendaten oder Mails.
export async function pruefeVersand(store = speicher()) {
  if (!process.env.RESEND_API_KEY) throw new Error('Versand nicht konfiguriert');
  const key = 'test/' + randomUUID();
  try {
    const start = await store.setJSON(key, { ok: true }, { onlyIfNew: true });
    const check = await store.getWithMetadata(key, { type: 'json' });
    if (!start.modified || !check?.data.ok || !check.etag ||
        !(await store.setJSON(key, { fertig: true }, { onlyIfMatch: check.etag })).modified) {
      throw new Error('Speicher nicht bereit');
    }
  } finally { await store.delete(key); }
}

export function zuordnen(w) {
  if (text(w.product_id) !== PRODUKT || (w.ipn_config_id && text(w.ipn_config_id) !== '361847')) return;
  const event = normal(w.event);
  const formular = /^(?:on[ _]?)?custom[ _]?form$/.test(event);
  const storno = ['on_refund', 'on_chargeback', 'payment_denial'].includes(event);
  if (!formular && !storno && event !== 'on_payment') return;
  if ((w.api_mode && normal(w.api_mode) !== 'live') || /test/i.test(text(w.pay_method)) ||
      [w.is_test, w.test_mode, w.test_order].some(v => ['1','y','true','yes','on'].includes(normal(v)))) return;

  // Die Formular-IPN kann BESTELLNR-9397-1 statt BESTELLNR tragen.
  const teile = text(w.order_id).match(/^([A-Za-z0-9]{1,32})(?:-(\d+)(?:-(\d+))?)?$/);
  if (!teile || (!formular && teile[2])) return;
  const id = teile[1].toUpperCase();
  if (storno) return { id, art: 'storniert' };
  const datum = text(w.order_date || w.order_date_time).slice(0, 10);
  if (datum && (!/^\d{4}-\d\d-\d\d$/.test(datum) || datum < '2026-12-30')) return;

  if (formular) {
    if (teile[2] && teile[2] !== FORMULAR && !(teile[2] === '1' && !teile[3])) return;
    if (w.form_id && text(w.form_id) !== FORMULAR) return;
    if (!Object.hasOwn(w, FELD) && teile[2] !== FORMULAR && text(w.form_id) !== FORMULAR) return;
    const wert = w[FELD];
    const ja = ['boolean','number','string'].includes(typeof wert)
      && ['1','on','yes','ja','true','y'].includes(normal(wert));
    return { id, art: ja ? 'einwilligung' : 'abgelehnt', datum };
  }

  // Keine Test- oder Folgezahlung. Das Formular bestimmt nie die Empfängeradresse.
  if (normal(w.api_mode) !== 'live' || (w.transaction_type && normal(w.transaction_type) !== 'payment') ||
      (w.billing_status && !['completed','paying'].includes(normal(w.billing_status))) ||
      (w.pay_sequence_no != null && !['','0','1'].includes(text(w.pay_sequence_no)))) return;
  // Auch eine numerische 0 ist ein gemeldeter Betrag und darf nicht durch
  // einen positiven Bestellwert aus einem anderen Feld ersetzt werden.
  const betrag = [w.transaction_amount, w.amount_brutto, w.amount].map(text).find(Boolean)?.replace(',', '.');
  if (!betrag || !/^\d+(?:\.\d+)?$/.test(betrag) || !(Number(betrag) > 0)) return;
  const email = text(w.email || w.address_email || w.buyer_email);
  if (email.length > 254 || !/^[^\s@,;<>:"\\]+@[a-z\d.-]+\.[a-z]{2,}$/i.test(email)) return;
  const name = [w.address_first_name || w.first_name, w.address_last_name || w.last_name]
    .map(text).filter(Boolean).join(' ').replace(/[\u0000-\u001f\u007f\s]+/g, ' ').trim().slice(0, 100);
  return { id, art: 'zahlung', kontakt: { email, name }, datum };
}

// Nur solange die zweite IPN fehlt bzw. bei einer ausstehenden Versandbestätigung.
// Der Datensatz ist an genau diese Bestellung gebunden. Im Klartext bleibt kein Kontakt.
function schluessel(key) {
  return hkdfSync('sha256', process.env.DIGISTORE_IPN_PASSPHRASE, key, 'hf27/rosenpakete/kontakt/v1', 32);
}
function verschluesseln(key, kontakt) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', schluessel(key), iv);
  const daten = Buffer.concat([c.update(JSON.stringify(kontakt), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), daten]).toString('base64');
}
function lesen(key, wert) {
  const b = Buffer.from(wert, 'base64');
  const c = createDecipheriv('aes-256-gcm', schluessel(key), b.subarray(0,12));
  c.setAuthTag(b.subarray(12,28));
  return JSON.parse(Buffer.concat([c.update(b.subarray(28)), c.final()]).toString());
}

async function senden(kontakt, key, versandstart) {
  const token = process.env.RESEND_API_KEY;
  if (!token) throw new Error('Versand nicht konfiguriert');
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST', signal: AbortSignal.timeout(8000),
    headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json',
      'Idempotency-Key': 'hf27-rosenpakete/' + key },
    body: JSON.stringify(paketmail(kontakt, versandstart)),
  });
  if (!r.ok) throw new Error('Versand nicht bestätigt');
  const { id } = await r.json();
  if (!id) throw new Error('Versand-ID fehlt');
  return id;
}

// Eingehende IPNs räumen verwaiste, verschlüsselte Kontakte nach 72 h auf.
// Die Frist gilt nur ab Zahlung. Eine Einwilligung kann bei Vorkasse früher eintreffen.
const index = (key, bis) => 'offen/' + bis + '/' + key;
async function aufraeumen(store, jetzt) {
  const { blobs } = await store.list({ prefix: 'offen/' });
  for (const { key: eintrag } of blobs.filter(b => Number(b.key.split('/')[1]) <= jetzt).slice(0, 10)) {
    const [, bis, key] = eintrag.split('/');
    const alt = await store.getWithMetadata(key, { type: 'json' });
    if (alt?.data.bis === Number(bis)) {
      if (!alt.etag || !(await store.setJSON(key, { status: 'abgelaufen' }, { onlyIfMatch: alt.etag })).modified) continue;
    }
    await store.delete(eintrag);
  }
}

function gesperrt(id, email) {
  const sperren = normal(process.env.HF27_ROSEN_SPERRE).split(/[,;\s]+/).filter(Boolean);
  return sperren.includes(normal(id)) || sperren.includes(normal(email));
}

// Nur der Aufruf, der beide Nachweise atomar reserviert, darf verschicken.
// Nach einem Abbruch darf dieselbe Anfrage innerhalb der Resend-Frist wiederholt werden.
export async function verarbeitePaket(w, context, store, jetzt = Date.now()) {
  const e = zuordnen(w);
  if (!e) return;
  store ??= speicher();
  const key = createHash('sha256').update('hf27/763425/' + e.id).digest('hex');
  context?.waitUntil?.(aufraeumen(store, jetzt).catch(() => console.error('Fastenpakete: Bereinigung ausstehend.')));

  for (let i = 0; i < 8; i++) {
    const alt = await store.getWithMetadata(key, { type: 'json' });
    if (alt && !alt.etag) throw new Error('Versionskennung fehlt');
    const s = { ...alt?.data };
    if (s.status) return; // Auch nach Tagen keine zweite Nachricht.
    const bedingung = alt ? { onlyIfMatch: alt.etag } : { onlyIfNew: true };
    let stop;
    if (e.art === 'storniert' || e.art === 'abgelehnt') stop = e.art;
    else if (gesperrt(e.id, e.kontakt?.email)) stop = 'widerrufen';
    else if (s.bis && jetzt >= s.bis) stop = 'abgelaufen';
    else if (s.start && jetzt - s.start >= 23 * STUNDE) stop = 'manuell_pruefen';
    else if (s.reserviertBis > jetzt) return;

    if (!stop && e.art === 'einwilligung') {
      if (s.einwilligung && !s.kontakt) return;
      s.einwilligung ??= { feld: FELD, eingang: jetzt, bestelltAm: e.datum };
    }
    if (!stop && e.art === 'zahlung') {
      if (!s.kontakt) {
        s.kontakt = verschluesseln(key, e.kontakt);
        s.bis = jetzt + 72 * STUNDE;
        await store.setJSON(index(key, s.bis), true, { onlyIfNew: true });
      } else if (normal(lesen(key, s.kontakt).email) !== normal(e.kontakt.email)) stop = 'adresskonflikt';
      else if (!s.einwilligung) return;
    }
    let kontakt;
    if (!stop && s.einwilligung && s.kontakt) {
      kontakt = lesen(key, s.kontakt);
      if (gesperrt(e.id, kontakt.email)) stop = 'widerrufen';
      s.start ??= jetzt;
      s.reserviertBis = jetzt + 30_000;
    }
    const neu = await store.setJSON(key, stop ? { status: stop } : s, bedingung);
    if (!neu.modified) continue;
    if (stop) {
      if (s.bis) await store.delete(index(key, s.bis));
      if (['manuell_pruefen','adresskonflikt'].includes(stop)) console.error('Fastenpakete: Prüfung erforderlich.', key);
      return;
    }
    if (!kontakt) return;

    // Noch einmal kontrollieren, ob inzwischen abgelehnt oder storniert wurde.
    const reserviert = await store.getWithMetadata(key, { type: 'json' });
    if (reserviert?.data.status) return;
    if (!reserviert?.etag || (neu.etag && reserviert.etag !== neu.etag) || reserviert.data.reserviertBis !== s.reserviertBis) throw new Error('Reservierung fehlt');
    let versandId;
    try {
      // Gleicher Inhalt zum selben Idempotenzschlüssel, auch bei erneutem Versuch nach Mitternacht.
      versandId = await senden(kontakt, key, s.start);
    } catch (err) {
      delete s.reserviertBis;
      await store.setJSON(key, s, { onlyIfMatch: reserviert.etag });
      throw err;
    }
    const fertig = { status: 'versandt', einwilligung: s.einwilligung, versandtAm: jetzt, versandId };
    const gespeichert = await store.setJSON(key, fertig, { onlyIfMatch: reserviert.etag });
    if (!gespeichert.modified) throw new Error('Versandstatus prüfen');
    console.info('Fastenpakete: Versand von Resend bestätigt.');
    await store.delete(index(key, s.bis));
    return;
  }
  throw new Error('Gleichzeitige Änderungen');
}
