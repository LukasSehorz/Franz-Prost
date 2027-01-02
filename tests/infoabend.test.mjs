import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import handler from '../netlify/functions/infoabend.mjs';

const client = readFileSync(new URL('../website/heilfasten-2027/infoabend-anmeldung.js', import.meta.url), 'utf8');
const html = readFileSync(new URL('../website/heilfasten-2027/infoabend/index.html', import.meta.url), 'utf8');
const endpoint = 'https://example.invalid/api/infoabend';
const zeit = Date.parse('2027-01-02T09:00:00Z');
process.env.FORMULAR_GEHEIMNIS = 'lokaler-test';
process.env.RESEND_API_KEY = 'lokaler-test';
delete process.env.MELDUNG_JEDE_ANMELDUNG;

// Echtes Formularskript und echte Funktion, aber keine externen Dienste.
// Die Testuhr lässt auch Autofill vor der ersten Antwort und alte Tabs zu.
function umgebung(t, { crm = 200, versand = 200, ersatz = 200, kampagne = 'static', get = 200, post } = {}) {
  let jetzt = zeit;
  const uhr = { now: () => jetzt, parse: Date.parse };
  t.mock.method(Date, 'now', uhr.now);
  const ablauf = { get: 0, post: 0, crm: [], mails: [], statistik: [], speicher: [], warten: [] };
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    const body = JSON.parse(opts.body);
    if (new URL(url).hostname === 'api-eu1.hsforms.com') {
      ablauf.crm.push(body);
      if (crm === 'offline') throw new TypeError('Test HubSpot');
      return Response.json({}, { status: crm });
    }
    assert.equal(url, 'https://api.resend.com/emails');
    ablauf.mails.push(body);
    const status = body.to[0] === 'probe@example.invalid' ? versand : ersatz;
    if (status === 'offline') throw new TypeError('Test Versand');
    if (status === 'ohne-id') return Response.json({});
    return Response.json({ id: 'nur-test' }, { status });
  });
  const request = async (path, opts = {}) => {
    assert.equal(path, '/api/infoabend');
    if (opts.method === 'POST') {
      ablauf.post++;
      if (post) return post(opts);
    } else {
      ablauf.get++;
      if (get !== 200) return new Response('', { status: get });
    }
    return handler(new Request(endpoint, opts));
  };
  const felder = Object.fromEntries([...html.matchAll(/<input [^>]*name="([^"]+)"/g)]
    .map(([, name]) => [name, { value: '', checked: false, addEventListener() {} }]));
  felder.vorname.value = 'Klara';
  felder.email.value = 'probe@example.invalid';
  const block = { hidden: true, focus() {}, querySelector: key => texte[key] };
  const texte = Object.fromEntries(['h3', '[data-ia-vorname]', '[data-ia-email]', '[data-ia-versand]',
    '[data-ia-versand-fehlt]', '[data-ia-erinnerung-fehlt]'].map(key => {
    assert.ok(html.includes(key.replace(/^\[|\]$/g, '')));
    return [key, { hidden: true }];
  }));
  const fehler = {}, knopf = {};
  const formular = {
    hidden: false,
    querySelector(name) {
      if (name === '.ia-anm__meldung') return fehler;
      if (name === '.ia-anm__senden') return knopf;
      return felder[name.split('"')[1]];
    },
    querySelectorAll: () => Object.values(felder),
    addEventListener(event, fn) { if (event === 'submit') this.submit = () => fn({ preventDefault() {} }); }
  };
  const karte = { querySelector: key => key === '#ia-form' ? formular : block, getBoundingClientRect: () => ({ top: 0 }) };
  runInNewContext(client, {
    document: { querySelector: () => karte, querySelectorAll: () => [], getElementById: () => null },
    window: { scrollTo() {}, scrollY: 0, akMessen: (...args) => ablauf.statistik.push(args) },
    localStorage: { setItem: (...args) => ablauf.speicher.push(args) },
    location: { search: '?utm_source=meta&utm_medium=paid_social&utm_campaign=ia270108_' + kampagne },
    URLSearchParams, fetch: request, Date: uhr,
    setTimeout(fn, ms) { ablauf.warten.push(ms); jetzt += ms; fn(); }
  });
  return { ablauf, formular, felder, block, texte, fehler, knopf, vor: ms => { jetzt += ms; } };
}

for (const kampagne of ['static', 'video', 'ugc']) {
  test('Sofortiges Autofill und Doppelabsenden, ' + kampagne, async t => {
    const { ablauf, formular, block, texte, knopf } = umgebung(t, { kampagne });
    await Promise.all([formular.submit(), formular.submit()]);
    assert.equal(ablauf.get, 1);
    assert.equal(ablauf.post, 1);
    assert.ok(ablauf.warten[0] >= 3000 && ablauf.warten[0] < 3200);
    assert.equal(ablauf.crm.length, 1);
    const felder = Object.fromEntries(ablauf.crm[0].fields.map(f => [f.name, f.value]));
    assert.equal(felder.infoabend_kampagne, 'ia270108_' + kampagne);
    assert.equal(felder.infoabend_quelle, 'meta');
    assert.equal(felder.infoabend_newsletter, 'nein');
    assert.ok(!felder.phone);
    assert.equal(ablauf.mails.length, 1);
    assert.match(Buffer.from(ablauf.mails[0].attachments[0].content, 'base64').toString(), /DTSTART:20270108T180000Z/);
    assert.equal(block.hidden, false);
    assert.equal(texte['[data-ia-versand]'].hidden, false);
    assert.equal(texte['[data-ia-versand-fehlt]'].hidden, true);
    assert.equal(ablauf.statistik.length, 1);
    assert.equal(ablauf.speicher.length, 1);
    assert.equal(knopf.disabled, false);
  });
}

test('Normales Tippen verursacht keine zusätzliche Wartezeit', async t => {
  const { ablauf, formular, vor } = umgebung(t);
  await new Promise(resolve => setImmediate(resolve));
  vor(6000);
  await formular.submit();
  assert.deepEqual(ablauf.warten, []);
  assert.equal(ablauf.mails.length, 1);
});

test('Ein alter Tab holt einmal einen neuen Prüfwert vor dem Übertragen', async t => {
  const { ablauf, formular, vor } = umgebung(t);
  await new Promise(resolve => setImmediate(resolve));
  vor(25 * 3600000);
  await formular.submit();
  assert.equal(ablauf.get, 2);
  assert.equal(ablauf.post, 2);
  assert.equal(ablauf.crm.length, 1);
  assert.equal(ablauf.mails.length, 1);
});

for (const versand of [503, 'offline', 'ohne-id']) {
  test('Anmeldung gespeichert, keine Versandzusage bei ' + versand, async t => {
    const { ablauf, formular, block, texte } = umgebung(t, { versand });
    await formular.submit();
    assert.equal(ablauf.crm.length, 1);
    assert.equal(ablauf.mails.length, 1);
    assert.equal(block.hidden, false);
    assert.equal(texte['[data-ia-versand]'].hidden, true);
    assert.equal(texte['[data-ia-versand-fehlt]'].hidden, false);
    assert.equal(ablauf.statistik.length, 1);
    assert.match(html, /data-ia-versand-fehlt hidden>[^<]+Zoom-Link/);
    assert.match(html, /data-ia-zoom/);
  });
}

for (const [name, optionen] of [
  ['Feldfalle', {}], ['Inhaltsfilter', {}], ['Dienst nicht erreichbar', { get: 503 }],
  ['beide Systeme ausgefallen', { crm: 503, versand: 503, ersatz: 'offline' }],
  ['nur eine interne Benachrichtigung', { crm: 503, versand: 503 }],
  ['unbestätigte Antwort', { post: () => Response.json({ ok: true }) }],
  ['Verbindungsabbruch beim Absenden', { post: () => { throw new TypeError('Verbindung weg'); } }]
]) {
  test('Keine Bestätigung und keine Zählung bei ' + name, async t => {
    const { ablauf, formular, felder, fehler, block, knopf } = umgebung(t, optionen);
    if (name === 'Feldfalle') felder['bot-field'].value = 'Test';
    if (name === 'Inhaltsfilter') felder.vorname.value = 'https://example.invalid';
    await formular.submit();
    assert.equal(formular.hidden, false);
    assert.equal(block.hidden, true);
    assert.ok(fehler.textContent);
    assert.equal(ablauf.statistik.length, 0);
    assert.equal(ablauf.speicher.length, 0);
    assert.equal(knopf.disabled, false);
    assert.ok(ablauf.post <= 1);
    if (!optionen.crm) assert.equal(ablauf.crm.length + ablauf.mails.length, 0);
  });
}

test('Der Ausfall der Ersatzmeldung verschleiert keine bereits versandte Einladung', async t => {
  const { ablauf, formular, texte, block } = umgebung(t, { crm: 'offline', ersatz: 502 });
  await formular.submit();
  assert.equal(ablauf.mails.length, 2);
  assert.equal(block.hidden, false);
  assert.equal(texte['[data-ia-versand]'].hidden, false);
  assert.equal(texte['[data-ia-erinnerung-fehlt]'].hidden, false);
  assert.equal(ablauf.statistik.length, 0);
});

test('Eine volle Ersatzmeldung bleibt bei HubSpot-Ausfall erhalten', async t => {
  const { ablauf, formular, texte } = umgebung(t, { crm: 503 });
  await formular.submit();
  assert.equal(ablauf.mails.length, 2);
  assert.match(ablauf.mails[1].html, /ia270108_static/);
  assert.equal(texte['[data-ia-versand]'].hidden, false);
  assert.equal(texte['[data-ia-erinnerung-fehlt]'].hidden, true);
});

test('Zu frühe oder ungültige Prüfwerte lehnen vor jedem Kontakt mit Drittdiensten ab', async t => {
  const { ablauf } = umgebung(t);
  const { t: token } = await (await handler(new Request(endpoint))).json();
  for (const pruefwert of [token, '', 'abgelaufen']) {
    const r = await handler(new Request(endpoint, { method: 'POST', body: JSON.stringify({
      vorname: 'Klara', email: 'probe@example.invalid', pruefwert
    }) }));
    assert.equal(r.status, 409);
    const status = await r.json();
    assert.equal(status.ok, false);
    assert.equal(status.pruefungErneuern, true);
  }
  assert.equal(ablauf.crm.length + ablauf.mails.length, 0);
});

test('Erneuerung des Prüfwerts ist auf einen weiteren Versuch begrenzt', async t => {
  const { formular, ablauf, block, fehler } = umgebung(t, { post: () => Response.json({
    ok: false, pruefungErneuern: true, fehler: 'Bitte laden Sie die Seite neu.'
  }, { status: 409 }) });
  await formular.submit();
  assert.equal(ablauf.post, 2);
  assert.equal(ablauf.get, 2);
  assert.equal(block.hidden, true);
  assert.match(fehler.textContent, /Seite neu/);
  assert.equal(ablauf.statistik.length, 0);
});
