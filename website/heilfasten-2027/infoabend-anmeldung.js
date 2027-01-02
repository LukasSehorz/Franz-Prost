/* Infoabend: Anmeldeformular (seit 29.11.2026)
   Schickt Vorname, E-Mail, freiwillig Telefon und das Häkchen „weitere Infos“ an /api/infoabend.
   Die Funktion legt den Kontakt in HubSpot an und schickt sofort die Einladung mit Zoom-Link.
   Quelle (utm_…) und Partner (aff) kommen nur aus der Adresse.
   Seit 07.12.2026: Nach erfolgreicher Anmeldung merkt sich der Browser NUR die E-Mail
   (localStorage „ak-infoabend“, bis 31.01.2027), damit /buchen sie im Infoabend vorschlägt. */
(function () {
  'use strict';
  var karte = document.querySelector('[data-ia-anm]');
  if (!karte) return;
  var form = karte.querySelector('#ia-form');
  var danke = karte.querySelector('.ia-anm__danke');
  var meldung = form.querySelector('.ia-anm__meldung');
  var knopf = form.querySelector('.ia-anm__senden');
  var ENDPUNKT = '/api/infoabend';

  // Quelle und Partner aus der Adresse in die versteckten Felder
  try {
    var qs = new URLSearchParams(location.search);
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'aff'].forEach(function (k) {
      var v = qs.get(k), f = form.querySelector('input[name="' + k + '"]');
      if (v && f) f.value = v.slice(0, 64);
    });
  } catch (e) {}

  var zeige = function (art, text) { meldung.className = 'ia-anm__meldung' + (art ? ' is-' + art : ''); meldung.textContent = text || ''; };
  var feld = function (name) { return form.querySelector('[name="' + name + '"]'); };

  // Schon beim Laden starten. Auch bei Autofill teilen sich alle Beteiligten
  // dieselbe Anfrage. Die Uhr des Besuchers muss nicht mit dem Server übereinstimmen.
  async function holePruefwert() {
    try {
      var r = await fetch(ENDPUNKT, { headers: { accept: 'application/json' }, cache: 'no-store',
        signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(10000) : undefined });
      if (r.status === 404) return { vorschau: true };
      if (!r.ok) return null;
      var d = await r.json();
      if (!d.t) return null;
      return { t: d.t, bereitAb: Date.now() + (Number(d.wartenMs) || 3000) };
    } catch (e) { return null; }
  }
  var pruefung = holePruefwert();

  async function senden(daten) {
    for (var versuch = 0; versuch < 2; versuch++) {
      var p = await pruefung;
      if (!p) {
        pruefung = holePruefwert();
        p = await pruefung;
      }
      if (!p) throw new Error('Das Formular konnte nicht geladen werden. Bitte prüfen Sie Ihre Verbindung und versuchen Sie es erneut.');
      if (p.vorschau) return null;
      var rest = p.bereitAb - Date.now();
      if (rest > 0) await new Promise(function (weiter) { setTimeout(weiter, rest + 50); });
      daten.pruefwert = p.t;
      var r = await fetch(ENDPUNKT, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' },
        signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(30000) : undefined, body: JSON.stringify(daten) });
      if (r.status === 404) return null;
      var d = await r.json();
      // Bei einem alten Prüfwert hat der Server weder gespeichert noch versendet.
      // Netzwerk- oder Versandfehler dagegen nie automatisch erneut absenden.
      if (versuch === 0 && r.status === 409 && d.pruefungErneuern === true) {
        pruefung = holePruefwert();
        continue;
      }
      if (!r.ok || typeof d.angemeldet !== 'boolean' || typeof d.eingeladen !== 'boolean' ||
          (!d.angemeldet && !d.eingeladen)) throw new Error(d.fehler || '');
      return d;
    }
  }

  function zeigeErgebnis(daten, ergebnis) {
    danke.querySelector('[data-ia-vorname]').textContent = ', ' + daten.vorname;
    danke.querySelector('[data-ia-email]').textContent = daten.email;
    danke.querySelector('[data-ia-versand]').hidden = !ergebnis.eingeladen;
    danke.querySelector('[data-ia-versand-fehlt]').hidden = ergebnis.eingeladen;
    danke.querySelector('[data-ia-erinnerung-fehlt]').hidden = ergebnis.angemeldet;
    if (!ergebnis.angemeldet) danke.querySelector('h3').textContent = 'Ihr Zugang zum Infoabend';
    form.hidden = true;
    danke.hidden = false;
    danke.focus({ preventScroll: true });
    var kopf = document.getElementById('tbp_header');
    window.scrollTo({ top: karte.getBoundingClientRect().top + window.scrollY - (kopf ? kopf.offsetHeight : 0) - 16, behavior: 'smooth' });
    if (!ergebnis.angemeldet) return;
    try { localStorage.setItem('ak-infoabend', JSON.stringify({ email: daten.email, bis: Date.parse('2027-02-01T00:00:00+01:00') })); } catch (e) {}
    try {
      if (window.akMessen) window.akMessen('Infoabend-Anmeldung', { quelle: daten.utm_source || 'direkt', infos: daten.newsletter ? 'ja' : 'nein' });
      if (window.fbq) window.fbq('track', 'Lead');
    } catch (e) { /* Eine fehlende Statistik ändert nichts an der Anmeldung. */ }
  }

  form.querySelectorAll('input').forEach(function (i) {
    i.addEventListener('input', function () { var w = i.closest('.ia-feld'); if (w) w.classList.remove('is-fehler'); });
  });

  form.addEventListener('submit', async function (ev) {
    ev.preventDefault();
    if (knopf.disabled || form.hidden) return;
    zeige('', '');
    var vorname = feld('vorname'), email = feld('email');
    var fehlt = [];
    if (!vorname.value.trim()) fehlt.push(vorname);
    if (!/^[^\s@<>,;]+@[^\s@<>,;]+\.[a-z]{2,}$/i.test(email.value.trim())) fehlt.push(email);
    fehlt.forEach(function (f) { f.closest('.ia-feld').classList.add('is-fehler'); });
    if (fehlt.length) { zeige('fehler', 'Bitte geben Sie Ihren Vornamen und eine gültige E-Mail-Adresse ein.'); fehlt[0].focus(); return; }

    var daten = {
      vorname: vorname.value.trim(), email: email.value.trim(), telefon: feld('telefon').value.trim(),
      newsletter: feld('newsletter').checked, 'bot-field': feld('bot-field').value
    };
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'aff'].forEach(function (k) { daten[k] = feld(k).value; });

    knopf.disabled = true; knopf.textContent = 'Einen Moment …';
    try {
      var ergebnis = await senden(daten);
      if (!ergebnis) return zeige('info', 'Vorschau: Die Anmeldung läuft nur auf der echten Seite. Es wurden keine Daten gesendet.');
      zeigeErgebnis(daten, ergebnis);
    } catch (e) {
      var hinweis = e && e.name === 'Error' ? e.message : '';
      zeige('fehler', hinweis || 'Wir konnten Ihre Anmeldung nicht bestätigen. Bitte prüfen Sie Ihr Postfach oder schreiben Sie an info@akademie-besseres-leben.eu.');
    } finally {
      knopf.disabled = false;
      knopf.textContent = 'Kostenlos anmelden';
    }
  });

  // Knöpfe „Jetzt kostenlos anmelden“: weich zum Formular und Cursor ins erste Feld
  document.querySelectorAll('[data-ia-zum-formular]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      e.preventDefault();
      var kopf = document.getElementById('tbp_header');
      var ziel = form.hidden ? danke : karte;
      window.scrollTo({ top: ziel.getBoundingClientRect().top + window.scrollY - (kopf ? kopf.offsetHeight : 0) - 16, behavior: 'smooth' });
      if (!form.hidden) setTimeout(function () { feld('vorname').focus({ preventScroll: true }); }, 450);
    });
  });
})();
