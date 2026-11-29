/* Messung (seit 29.11.2026): Woher kommen die Besucher, und was tun sie?
   Werkzeug: Plausible (EU, ohne Cookies, ohne Speichern im Browser, kein Cookie-Banner nötig).
   Eingeschaltet am 29.11.2026. Ausschalten: unten AN = false setzen, dann wird nichts geladen und nichts gesendet.
   Auswertung: plausible.io → Seite akademie-besseres-leben.eu (Konto Lukas Sehorz, Team „SvH Consulting“).

   Woran wir die Plattform erkennen: an den Kurzlinks mit Kennung (netlify.toml), z. B.
   akademie-besseres-leben.eu/ig → Infoabend-Seite mit ?utm_source=instagram.
   Plausible zeigt die Kennung unter „Sources“ bzw. „Campaigns“.

   Diese Datei macht außerdem drei Dinge ohne Cookies:
   1. Sie reicht Kennung und Partner (utm_…, aff) an Links zu den anderen Heilfasten-Seiten weiter,
      damit die Quelle beim Weiterklicken nicht verloren geht.
   2. Sie hängt die Kennung an die Digistore-Kauflinks (utm_… und ds24tr=), damit Digistore
      zeigt, welche Plattform Tickets bringt.
   3. Sie zählt Klicks: Ticket, Kalender, Zoom, WhatsApp, Telefon und die Anmeldung zum Infoabend. */
(function () {
  'use strict';
  var AN = true; // seit 29.11.2026 an (Plausible-Konto „SvH Consulting“, Seite akademie-besseres-leben.eu)
  var SKRIPT = 'https://plausible.io/js/pa-Hs9_0PosmgIGv_uGxWs_-.js'; // Seiten-Skript aus dem Plausible-Konto

  // Warteschlange wie im offiziellen Plausible-Snippet: Ereignisse vor dem Laden gehen nicht verloren
  window.plausible = window.plausible || function () { (window.plausible.q = window.plausible.q || []).push(arguments); };
  window.plausible.init = window.plausible.init || function (i) { window.plausible.o = i || {}; };
  window.akMessen = function (name, props) {
    if (!AN) return;
    try { window.plausible(name, props ? { props: props } : undefined); } catch (e) {}
  };
  if (AN && !/^(localhost|127\.)/.test(location.hostname)) {
    window.plausible.init();
    var s = document.createElement('script');
    s.async = true; s.src = SKRIPT;
    document.head.appendChild(s);
  }

  var lauf = function () {
    var qs, mit = {};
    try { qs = new URLSearchParams(location.search); } catch (e) { return; }
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'aff'].forEach(function (k) {
      var v = qs.get(k);
      if (v && /^[A-Za-z0-9_.-]{1,64}$/.test(v)) mit[k] = v;
    });
    var quelle = mit.utm_source || '';

    if (Object.keys(mit).length) document.querySelectorAll('a[href]').forEach(function (a) {
      var u;
      try { u = new URL(a.href, location.href); } catch (e) { return; }
      var intern = u.host === location.host && /^\/(heilfasten-2027|infoabend)/.test(u.pathname);
      var kasse = /(^|\.)checkout-ds24\.com$/.test(u.host) && u.pathname.indexOf('/product/763425') === 0;
      if (!intern && !kasse) return;
      Object.keys(mit).forEach(function (k) {
        if (k === 'aff' && kasse) return; // aff setzt heilfasten-2027.js
        if (!u.searchParams.has(k)) u.searchParams.set(k, mit[k]);
      });
      if (kasse && quelle && !u.searchParams.has('ds24tr')) u.searchParams.set('ds24tr', quelle);
      a.href = u.toString();
    });

    var seite = location.pathname.indexOf('infoabend') > -1 ? 'infoabend' : (location.pathname.indexOf('heilfasten-2027') > -1 ? 'heilfasten' : 'sonstige');
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href]');
      if (!a) return;
      var h = a.getAttribute('href') || '';
      var p = { seite: seite, quelle: quelle || 'direkt' };
      if (/checkout-ds24\.com/.test(h)) window.akMessen('Ticket-Klick', p);
      else if (a.classList.contains('ia-kalwahl__item')) { p.kalender = a.getAttribute('data-ia-kal-typ') || ''; window.akMessen('Kalender-Eintrag', p); }
      else if (/zoom\.us/.test(h)) window.akMessen('Zoom-Klick', p);
      else if (/wa\.me|whatsapp/.test(h)) window.akMessen('WhatsApp-Klick', p);
      else if (/^tel:/.test(h)) window.akMessen('Anruf-Klick', p);
      else if (a.hasAttribute('data-ia-zum-formular')) window.akMessen('Zum-Formular', p);
    }, true);
  };
  // nach heilfasten-2027.js laufen, das die Kauf-Links setzt
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', lauf); else lauf();
})();
