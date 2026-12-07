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
  var pruefwert = '';

  // Quelle und Partner aus der Adresse in die versteckten Felder
  try {
    var qs = new URLSearchParams(location.search);
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'aff'].forEach(function (k) {
      var v = qs.get(k), f = form.querySelector('input[name="' + k + '"]');
      if (v && f) f.value = v.slice(0, 64);
    });
  } catch (e) {}

  // Prüfwert gegen Spam holen (unterschriebene Uhrzeit vom Server)
  var holePruefwert = function () {
    return fetch(ENDPUNKT, { headers: { accept: 'application/json' } })
      .then(function (r) { return r.ok ? r.json() : {}; })
      .then(function (d) { pruefwert = d.t || ''; })
      .catch(function () {});
  };
  holePruefwert();

  var zeige = function (art, text) { meldung.className = 'ia-anm__meldung' + (art ? ' is-' + art : ''); meldung.textContent = text || ''; };
  var feld = function (name) { return form.querySelector('[name="' + name + '"]'); };

  form.querySelectorAll('input').forEach(function (i) {
    i.addEventListener('input', function () { var w = i.closest('.ia-feld'); if (w) w.classList.remove('is-fehler'); });
  });

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    zeige('', '');
    var vorname = feld('vorname'), email = feld('email');
    var fehlt = [];
    if (!vorname.value.trim()) fehlt.push(vorname);
    if (!/^[^\s@<>,;]+@[^\s@<>,;]+\.[a-z]{2,}$/i.test(email.value.trim())) fehlt.push(email);
    fehlt.forEach(function (f) { f.closest('.ia-feld').classList.add('is-fehler'); });
    if (fehlt.length) { zeige('fehler', 'Bitte geben Sie Ihren Vornamen und eine gültige E-Mail-Adresse ein.'); fehlt[0].focus(); return; }

    var daten = {
      vorname: vorname.value.trim(), email: email.value.trim(), telefon: feld('telefon').value.trim(),
      newsletter: feld('newsletter').checked, 'bot-field': feld('bot-field').value, pruefwert: pruefwert
    };
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'aff'].forEach(function (k) { daten[k] = feld(k).value; });

    knopf.disabled = true; knopf.textContent = 'Einen Moment …';
    var senden = function () {
      return fetch(ENDPUNKT, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(daten) })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { r: r, d: d }; }); });
    };
    (pruefwert ? Promise.resolve() : holePruefwert().then(function () { daten.pruefwert = pruefwert; }))
      .then(senden)
      .then(function (x) {
        if (x.r.status === 404) { zeige('info', 'Vorschau: Die Anmeldung läuft nur auf der echten Seite. Es wurden keine Daten gesendet.'); throw 'vorschau'; }
        if (!x.r.ok || !x.d.ok) throw new Error(x.d.fehler || 'Fehler ' + x.r.status);
        try { localStorage.setItem('ak-infoabend', JSON.stringify({ email: daten.email, bis: Date.parse('2027-02-01T00:00:00+01:00') })); } catch (e) {}
        danke.querySelector('[data-ia-vorname]').textContent = ', ' + daten.vorname;
        danke.querySelector('[data-ia-email]').textContent = daten.email;
        form.hidden = true; danke.hidden = false;
        danke.focus({ preventScroll: true });
        var kopf = document.getElementById('tbp_header');
        window.scrollTo({ top: karte.getBoundingClientRect().top + window.scrollY - (kopf ? kopf.offsetHeight : 0) - 16, behavior: 'smooth' });
        if (window.akMessen) window.akMessen('Infoabend-Anmeldung', { quelle: daten.utm_source || 'direkt', infos: daten.newsletter ? 'ja' : 'nein' });
        if (window.fbq) { try { window.fbq('track', 'Lead'); } catch (e) {} }
      })
      .catch(function (e) {
        if (e === 'vorschau') return;
        zeige('fehler', (e && e.message && !/^Fehler \d/.test(e.message)) ? e.message : 'Das hat leider nicht geklappt. Bitte versuchen Sie es noch einmal oder schreiben Sie an info@akademie-besseres-leben.eu.');
      })
      .then(function () { knopf.disabled = false; knopf.textContent = 'Kostenlos anmelden'; });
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
