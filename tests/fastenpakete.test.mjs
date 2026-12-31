import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BlobsServer } from '@netlify/blobs/server';
import { setEnvironmentContext } from '@netlify/blobs';
import handler from '../netlify/functions/digistore.mjs';
import { verarbeitePaket, zuordnen } from '../netlify/lib/fastenpakete.mjs';
import { paketmail } from '../netlify/lib/fastenpakete-mail.mjs';

const basis = { product_id: '763425', order_date: '2026-12-30', ipn_config_id: '361847', api_mode: 'live' };
const zahlung = { ...basis, event: 'on_payment', order_id: 'A1B2C3', transaction_amount: '149.00',
  transaction_type: 'payment', billing_status: 'completed', pay_sequence_no: '0',
  email: 'test@example.org', address_first_name: 'Kim', address_last_name: 'A & B' };
const feld = 'data-hf27_rosenpakete_optin_v1';
const ja = { ...basis, event: 'customform', order_id: 'A1B2C3-9397-1', form_no: '1', [feld]: '1' };
const nein = { ...ja, [feld]: '0' };
const zeit = Date.parse('2026-12-30T12:00:00Z');
const stunde = 3600_000;
const versand = [];
const crm = [];
const echtesFetch = globalThis.fetch;
let server, ordner, lokal, fehler;

before(async () => {
  process.env.DIGISTORE_IPN_PASSPHRASE = 'lokaler-test';
  process.env.RESEND_API_KEY = 'lokaler-test';
  delete process.env.HF27_ROSEN_PAUSE;
  delete process.env.HF27_ROSEN_SPERRE;
  ordner = await mkdtemp(join(tmpdir(), 'hf27-test-'));
  server = new BlobsServer({ directory: ordner, logger: () => {} });
  lokal = (await server.start()).address;
  setEnvironmentContext({ apiURL: lokal, siteID: 'test-site', token: 'lokaler-test' });
  globalThis.fetch = async (url, opts) => {
    const ziel = String(url?.url ?? url);
    if (new URL(ziel).origin === lokal) return echtesFetch(url, opts);
    if (ziel === 'https://api.resend.com/emails') {
      versand.push({ key: opts.headers['Idempotency-Key'], ...JSON.parse(opts.body) });
      return fehler ? new Response('Test', { status: 503 }) : Response.json({ id: 'nur-test' });
    }
    if (ziel.startsWith('https://api-eu1.hsforms.com/')) {
      crm.push(JSON.parse(opts.body));
      return Response.json({ ok: true });
    }
    throw new Error('Unbekannter externer Zugriff blockiert');
  };
});

after(async () => {
  globalThis.fetch = echtesFetch;
  await server?.stop();
  if (ordner) await rm(ordner, { recursive: true, force: true });
});

class Speicher {
  daten = new Map();
  version = 0;
  async getWithMetadata(k) { return structuredClone(this.daten.get(k)) ?? null; }
  async setJSON(k, daten, { onlyIfMatch, onlyIfNew } = {}) {
    const alt = this.daten.get(k);
    if ((onlyIfMatch && onlyIfMatch !== alt?.etag) || (onlyIfNew && alt)) return { modified: false };
    const etag = String(++this.version);
    this.daten.set(k, { etag, data: structuredClone(daten) });
    return { modified: true, etag };
  }
  async delete(k) { this.daten.delete(k); }
  async list({ prefix }) { return { blobs: [...this.daten.keys()].filter(k => k.startsWith(prefix)).map(key => ({ key })) }; }
  inhalt() { return JSON.stringify([...this.daten]); }
}

function ipn(w, { json = false, korrekt = true, host = 'akademie-besseres-leben.eu' } = {}) {
  const basis = Object.keys(w).sort().filter(k => w[k] !== '').map(k => k + '=' + w[k] + 'lokaler-test').join('');
  const sha_sign = korrekt ? createHash('sha512').update(basis).digest('hex') : 'falsch';
  const felder = { ...w, sha_sign };
  return handler(new Request('https://' + host + '/api/digistore', {
    method: 'POST', headers: { 'content-type': json ? 'application/json' : 'application/x-www-form-urlencoded' },
    body: json ? JSON.stringify(felder) : new URLSearchParams(felder),
  }));
}

test('Beide IPN-Reihenfolgen, jeweils eine personalisierte, freigegebene Mail', async () => {
  for (const paar of [[zahlung, ja], [ja, zahlung]]) {
    const store = new Speicher();
    const vorher = versand.length;
    await verarbeitePaket(paar[0], null, store, zeit);
    assert.equal(versand.length, vorher);
    assert.doesNotMatch(store.inhalt(), /example|Kim/);
    await verarbeitePaket(paar[1], null, store, zeit + 10);
    for (const w of paar) await verarbeitePaket(w, null, store, zeit + 72 * stunde);
    assert.equal(versand.length, vorher + 1);
    assert.doesNotMatch(store.inhalt(), /kontakt|example|Kim|offen|A1B2C3/);
    assert.match(store.inhalt(), /versandt/);
    const mail = versand.at(-1);
    assert.deepEqual(mail.to, ['test@example.org']);
    assert.equal(mail.subject, 'Ihre naturheilkundliche Begleitung zum Heilfasten 2027');
    assert.match(mail.html, /Guten Tag Kim A &amp; B,/);
    for (const body of [mail.html, mail.text]) {
      assert.match(body, /149,00 €/);
      assert.match(body, /129,00 €/);
      for (const n of [1,2]) assert.ok(body.includes('https://shlk.rosenapotheke-manufaktur.de/fastenpaket-' + n));
      assert.ok(body.includes('mailto:info@akademie-besseres-leben.eu?subject=Abmeldung'));
    }
  }
});

test('Bestellempfehlung wechselt am 16. Januar um Mitternacht MEZ in beiden Mailfassungen', () => {
  const frueh = 'Bestellen Sie möglichst bis zum 15. Januar 2027, dann können Sie die vierwöchige Vorbereitung ab dem 29. Januar vollständig nutzen. Für Kurzentschlossene nehmen wir Bestellungen bis zum 20. Februar 2027 an.';
  const spaet = 'Bestellen Sie bitte möglichst bald, spätestens bis zum 20. Februar 2027.';
  const vorher = paketmail(zahlung, Date.parse('2027-01-15T22:59:59.999Z'));
  const nachher = paketmail(zahlung, Date.parse('2027-01-15T23:00:00Z'));
  for (const art of ['html', 'text']) {
    assert.ok(vorher[art].includes(frueh));
    assert.ok(nachher[art].includes(spaet));
    assert.doesNotMatch(nachher[art], /15\. Januar|Idealerweise bestellen/);
    assert.equal(vorher[art].replace(frueh, spaet), nachher[art]);
  }
});

test('Bei Vorkasse zählt der erste Versandversuch. Wiederholungen behalten denselben Inhalt', async () => {
  const wechsel = Date.parse('2027-01-16T00:00:00+01:00');
  const spaet = new Speicher();
  await verarbeitePaket(ja, null, spaet, wechsel - 2 * stunde);
  await verarbeitePaket(zahlung, null, spaet, wechsel + stunde);
  assert.match(versand.at(-1).html, /Bestellen Sie bitte möglichst bald/);

  const wiederholung = new Speicher();
  await verarbeitePaket(zahlung, null, wiederholung, wechsel - 2 * stunde);
  fehler = true;
  try { await assert.rejects(verarbeitePaket(ja, null, wiederholung, wechsel - stunde), /nicht bestätigt/); }
  finally { fehler = false; }
  assert.match(versand.at(-1).text, /bis zum 15\. Januar 2027/);
  await verarbeitePaket(ja, null, wiederholung, wechsel + stunde);
  assert.deepEqual(versand.at(-1), versand.at(-2));
});

test('Nur exakt passendes Formular, kein anderer Newsletter, keine Test- oder Folgezahlung', () => {
  for (const wert of ['1','on','true','yes',1,true,'ja','Y']) {
    assert.equal(zuordnen({ ...ja, event: 'custom form', [feld]: wert }).art, 'einwilligung');
  }
  for (const wert of ['0','no','',false,'true?','2','off',undefined,['on']]) {
    assert.equal(zuordnen({ ...ja, [feld]: wert }).art, 'abgelehnt');
  }
  for (const w of [{ ...ja, order_id: 'A1B2C3-9999-1' }, { ...ja, form_id: '77' },
    { ...ja, product_id: '100' }, { ...ja, ipn_config_id: '123' }, { ...ja, event: 'on_affiliation' },
    { ...ja, api_mode: 'test' }, { ...zahlung, api_mode: 'test' }, { ...zahlung, api_mode: '' },
    { ...zahlung, transaction_amount: '0.00' }, { ...zahlung, billing_status: 'unpaid' },
    { ...zahlung, transaction_type: 'refund' }, { ...zahlung, pay_sequence_no: '2' },
    { ...zahlung, pay_method: 'test_payment' }, { ...zahlung, email: 'a@example.org,b@example.org' },
    { ...zahlung, order_date: '2026-12-15' }]) assert.equal(zuordnen(w), undefined);
  assert.equal(zuordnen({ ...ja, event: 'custom_form', order_id: 'A1B2C3' }).id, 'A1B2C3');
  assert.match(paketmail({ name: '<img>' }).html, /Guten Tag &lt;img&gt;,/);
  assert.match(paketmail({}).html, /Guten Tag,/);
});

test('Nur ein positiver Transaktionsbetrag zählt, auch bei numerischen JSON-Werten', async () => {
  const vorher = versand.length;
  const store = new Speicher();
  await verarbeitePaket(ja, null, store, zeit);
  for (const wert of [0, '0', '0,00', 0.0, -1, '-1.00', 'ungültig']) {
    const w = { ...zahlung, transaction_amount: wert, amount_brutto: '299.99' };
    assert.equal(zuordnen(w), undefined);
    await verarbeitePaket(w, null, store, zeit);
  }
  assert.equal(zuordnen({ ...zahlung, transaction_amount: undefined }), undefined);
  assert.equal(zuordnen({ ...zahlung, transaction_amount: null, amount_brutto: 0, amount: 299 }), undefined);
  assert.equal(versand.length, vorher);
  await verarbeitePaket({ ...zahlung, transaction_amount: 299.99 }, null, store, zeit);
  assert.equal(versand.length, vorher + 1);
  assert.equal(zuordnen({ ...zahlung, transaction_amount: '', amount_brutto: '299,99' }).art, 'zahlung');
});

test('Kein Versand ohne übereinstimmende Zahlung, bei Ablehnung, Widerruf, Erstattung oder Rückbuchung', async () => {
  const vorher = versand.length;
  for (const reihe of [[zahlung, nein, ja], [nein, zahlung], [zahlung, { ...ja, order_id: 'XYZ-9397-1' }],
    [zahlung, { ...ja, [feld]: '', newsletter: 'yes' }], [ja, { ...zahlung, event: 'on_refund' }, zahlung],
    [zahlung, { ...zahlung, event: 'on_chargeback' }, ja], [zahlung, { ...zahlung, email: 'fremd@example.org' }, ja]]) {
    const store = new Speicher();
    for (const w of reihe) await verarbeitePaket(w, null, store, zeit);
  }
  for (const sperre of ['A1B2C3','Test@example.org']) {
    const store = new Speicher();
    await verarbeitePaket(zahlung, null, store, zeit);
    process.env.HF27_ROSEN_SPERRE = sperre;
    try { await verarbeitePaket(ja, null, store, zeit); }
    finally { delete process.env.HF27_ROSEN_SPERRE; }
    assert.doesNotMatch(store.inhalt(), /kontakt/);
  }
  assert.equal(versand.length, vorher);
});

test('Gleichzeitige Mehrfachzustellung reserviert den Versand nur einmal', async () => {
  const store = new Speicher(), vorher = versand.length;
  await Promise.all([ja, zahlung, ja, zahlung, zahlung, ja].map(w => verarbeitePaket(w, null, store, zeit)));
  assert.equal(versand.length, vorher + 1);
});

test('Vorkasse, Ablauf und Bereinigung bei ausbleibendem Zusatzformular', async () => {
  const store = new Speicher(), vorher = versand.length, jobs = [];
  await verarbeitePaket(zahlung, null, store, zeit);
  await verarbeitePaket({ ...ja, order_id: 'WEITERE-9397-1' }, { waitUntil: p => jobs.push(p) }, store, zeit + 75 * stunde);
  await Promise.all(jobs);
  assert.doesNotMatch(store.inhalt(), /kontakt|offen/);
  await verarbeitePaket(ja, null, store, zeit + 76 * stunde);
  assert.equal(versand.length, vorher);
  await verarbeitePaket({ ...zahlung, order_id: 'WEITERE' }, null, store, zeit + 175 * stunde);
  assert.equal(versand.length, vorher + 1);
});

test('Wiederholung nach Providerfehler mit identischem Schlüssel, nach 23 Stunden nur manuelle Prüfung', async () => {
  for (const delay of [stunde, 24 * stunde]) {
    const store = new Speicher(), vorher = versand.length;
    await verarbeitePaket(zahlung, null, store, zeit);
    fehler = true;
    try { await assert.rejects(verarbeitePaket(ja, null, store, zeit), /nicht bestätigt/); }
    finally { fehler = false; }
    await verarbeitePaket(ja, null, store, zeit + delay);
    if (delay === stunde) {
      assert.equal(versand.length, vorher + 2);
      assert.ok(versand.at(-1).key);
      assert.deepEqual(versand.at(-1), versand.at(-2));
    } else {
      assert.equal(versand.length, vorher + 1);
      assert.match(store.inhalt(), /manuell_pruefen/);
    }
  }
});

test('Signierte POSTs mit echtem lokalem Blobs-Speicher, HubSpot und Resend simuliert', async () => {
  const vorher = versand.length;
  assert.equal((await ipn(ja, { korrekt: false })).status, 403);
  assert.equal((await ipn({ event: 'connection_test', api_mode: 'test' })).status, 200);
  assert.equal((await ipn({ ...ja, email: 'fremd@example.org' }, { json: true })).status, 200);
  assert.equal(crm.length, 0);
  assert.equal(versand.length, vorher);
  assert.equal(await (await ipn(zahlung)).text(), 'OK');
  assert.equal(versand.length, vorher + 1);
  assert.deepEqual(versand.at(-1).to, [zahlung.email]);
  assert.equal(crm.length, 1);
  assert.ok(crm[0].fields.some(f => f.name === 'heilfasten_status' && f.value === 'gebucht'));
  assert.equal(await (await ipn(ja)).text(), 'OK');
  assert.equal(await (await ipn({ ...zahlung, event: 'on_refund' })).text(), 'OK');
  assert.ok(crm[1].fields.some(f => f.name === 'heilfasten_status' && f.value === 'erstattet'));
  assert.equal(versand.length, vorher + 1);
});

test('Wiederholbarer IPN-Fehler, echte Zahlungs-IPN zuerst und Schutz vor Vorschauversand', async () => {
  const vorher = versand.length;
  const p = { ...zahlung, order_id: 'ZWEITE' }, c = { ...ja, order_id: 'ZWEITE-9397-1' };
  const crmVorher = crm.length;
  assert.equal((await ipn(p)).status, 200);
  assert.equal((await ipn(c, { host: 'vorschau.netlify.app' })).status, 200);
  assert.equal((await ipn({ ...c, api_mode: 'test' })).status, 200);
  assert.equal(versand.length, vorher);
  fehler = true;
  try { assert.equal((await ipn(c)).status, 503); }
  finally { fehler = false; }
  assert.equal((await ipn(c)).status, 200);
  assert.equal(versand.length, vorher + 2);
  assert.deepEqual(versand.at(-2), versand.at(-1));
  assert.equal(crm.length, crmVorher + 1);
});
