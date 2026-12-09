/* Heilfasten 2027 – Landingpage-Logik (ohne Abhängigkeiten) */
(function () {
  'use strict';

  /* ------------------------------------------------------------------
     KONFIGURATION
     Der Kauf läuft über Digistore24 (Produkt 763425).
     Bis EARLY_END führen alle Kauf-Knöpfe (data-hf27-buy) zum Early-Bird-Preis,
     danach automatisch zum normalen Preis.
     ------------------------------------------------------------------ */
  var BUY_URL = 'https://www.checkout-ds24.com/product/763425';
  // Early Bird: eigenes Digistore-Bestellformular 256631 (Early-Bird-Kasten, Gäste, Termine), danach Formular 258077
  var BUY_URL_EARLY = BUY_URL + '/256631?voucher=FRUEHBUCHER2027';
  // Ab 09.01.2027: eigenes Bestellformular 258077 (Kopie von 256631 ohne Early-Bird-Bild, mit Hinweis „So geht es nach dem Kauf weiter“)
  var BUY_URL_NORMAL = BUY_URL + '/258077';
  var EARLY_END = new Date('2027-01-09T00:00:00+01:00'); // Early-Bird gilt bis 08.01.2027, 23:59 Uhr
  var FORM_ENDPOINT = ''; // nur für ein optionales Formular (#hf27-form), derzeit nicht auf der Seite

  // label: lange Zeile (Anmeldung) · title/when: kurze Fassung (Infokasten im Hero)
  var EVENTS = [
    { date: new Date('2027-01-08T19:00:00+01:00'), label: 'bis zum Infoabend am 8. Januar 2027', title: 'Infoabend live per Zoom', when: 'Fr. 08.01.2027 · 19:00 Uhr' },
    { date: new Date('2027-01-29T19:00:00+01:00'), label: 'bis zum Auftakt am 29. Januar 2027', title: 'Auftakt der Vorbereitung', when: 'Fr. 29.01.2027 · 19:00 Uhr' },
    { date: new Date('2027-02-27T00:00:00+01:00'), label: 'bis zum gemeinsamen Fastenstart am 27. Februar 2027', title: 'Gemeinsamer Fastenstart', when: 'Sa. 27.02.2027' }
  ];

  var root = document.querySelector('.hf27');
  if (!root) return;
  root.classList.add('hf27-js');

  // Testmodus: ?hf27now=2027-01-10 simuliert ein anderes Datum (Countdown, Early Bird, Preise)
  var SIM_OFFSET = 0;
  try { var sim = new URLSearchParams(location.search).get('hf27now'); if (sim) SIM_OFFSET = new Date(sim).getTime() - Date.now(); } catch (e) {}
  var nowMs = function () { return Date.now() + SIM_OFFSET; };

  /* ---------- Countdowns (Hero, Infoabend, Anmeldung) ----------
     Ohne data-hf27-target zählt ein Countdown zum nächsten Termin aus EVENTS,
     mit data-hf27-target fest zu diesem Zeitpunkt. Danach wird der Block ausgeblendet. */
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  root.querySelectorAll('[data-hf27-countdown]').forEach(function (cd) {
    var box = cd.closest('[data-hf27-countdown-wrap]') || cd.parentElement;
    var label = box.querySelector('[data-hf27-countdown-label]');
    var title = box.querySelector('[data-hf27-countdown-title]');
    var when = box.querySelector('[data-hf27-countdown-when]');
    var target = cd.getAttribute('data-hf27-target');
    var parts = { d: cd.querySelector('[data-d]'), h: cd.querySelector('[data-h]'), m: cd.querySelector('[data-m]'), s: cd.querySelector('[data-s]') };
    var timer;
    var tick = function () {
      var now = nowMs(), next = null;
      if (target) { next = { date: new Date(target) }; if (next.date.getTime() <= now) next = null; }
      else for (var i = 0; i < EVENTS.length; i++) { if (EVENTS[i].date.getTime() > now) { next = EVENTS[i]; break; } }
      if (!next) { box.style.display = 'none'; clearInterval(timer); return; }
      var diff = Math.floor((next.date.getTime() - now) / 1000);
      parts.d.textContent = Math.floor(diff / 86400);
      parts.h.textContent = pad(Math.floor(diff % 86400 / 3600));
      parts.m.textContent = pad(Math.floor(diff % 3600 / 60));
      parts.s.textContent = pad(diff % 60);
      if (!target) {
        if (label) label.textContent = 'Noch ' + (label.getAttribute('data-prefix') || '') + next.label;
        if (title) title.textContent = next.title;
        if (when) when.textContent = next.when;
      }
    };
    tick(); timer = setInterval(tick, 1000);
  });

  /* ---------- Video (VSL) im Hero ----------
     Startet stumm automatisch (Untertitel sind eingebrannt). „Ton einschalten“ startet
     das Video mit Ton von vorne. Beim Weiterscrollen läuft es unten rechts als Mini-Player weiter. */
  root.querySelectorAll('[data-hf27-vsl]').forEach(function (box) {
    var v = box.querySelector('video');
    var dock = box.parentElement;
    var dismissed = false;
    v.muted = true; v.playsInline = true;
    var first = v.play();
    if (first && first.catch) first.catch(function () { box.classList.add('is-blocked'); });
    var withSound = function () {
      v.muted = false; v.currentTime = 0; v.controls = true;
      box.classList.add('is-sound'); box.classList.remove('is-blocked');
      var q = v.play(); if (q && q.catch) q.catch(function () {});
      if (window.fbq) { try { window.fbq('trackCustom', 'VideoTonAn'); } catch (e) {} }
    };
    box.querySelector('.hf27-vsl__unmute').addEventListener('click', withSound);
    box.querySelector('.hf27-vsl__play').addEventListener('click', withSound);
    box.querySelector('.hf27-vsl__close').addEventListener('click', function (e) {
      e.stopPropagation(); dismissed = true; box.classList.remove('is-mini'); v.pause();
    });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (en) {
        var out = !en[en.length - 1].isIntersecting;
        box.classList.toggle('is-mini', out && !dismissed && !v.paused);
      }, { threshold: 0.25 }).observe(dock);
      // Mini-Player ausblenden, solange die Referenzen im Bild sind (dort laufen eigene Videos)
      var refs = root.querySelector('.hf27-refs__list');
      if (refs) new IntersectionObserver(function (en) {
        box.classList.toggle('is-tucked', en[en.length - 1].isIntersecting);
      }).observe(refs);
    }
  });

  /* ---------- Early-Bird-Hinweise nach Ablauf ausblenden ----------
     Elemente mit data-hf27-until verschwinden ab diesem Zeitpunkt; mit data-hf27-expired
     wird stattdessen dieser Text angezeigt. (Test: ?hf27now=2027-01-10 an die Adresse hängen) */
  var now = nowMs();
  root.querySelectorAll('[data-hf27-until]').forEach(function (el) {
    if (now < new Date(el.getAttribute('data-hf27-until')).getTime()) return;
    var alt = el.getAttribute('data-hf27-expired');
    if (alt) el.textContent = alt; else el.parentNode.removeChild(el);
  });

  /* ---------- Kauf-Knöpfe (Digistore24) und Preisanzeige ---------- */
  var early = now < EARLY_END.getTime();
  root.querySelectorAll('[data-hf27-buy]').forEach(function (a) { a.href = early ? BUY_URL_EARLY : BUY_URL_NORMAL; });
  root.querySelectorAll('[data-hf27-early]').forEach(function (el) { el.hidden = !early; });
  root.querySelectorAll('[data-hf27-regular]').forEach(function (el) { el.hidden = early; });

  /* ---------- Sprungziel aus dem Menü (z. B. /heilfasten-2027/#anmeldung) ----------
     Der Browser springt, bevor Bilder und Videos weiter oben geladen sind; danach verrutscht
     das Ziel. Deshalb nach dem Laden noch einmal sauber unter den festen Header springen.
     Sobald der Besucher selbst scrollt oder tippt, wird nichts mehr verschoben. */
  if (location.hash.length > 1) {
    var sprungZiel = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (sprungZiel && root.contains(sprungZiel)) {
      var selbstGescrollt = false;
      ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach(function (ev) { window.addEventListener(ev, function () { selbstGescrollt = true; }, { passive: true, once: true }); });
      var springen = function () {
        if (selbstGescrollt) return;
        var kopf = document.getElementById('tbp_header');
        var abstand = (kopf ? kopf.getBoundingClientRect().height : 0) + 12;
        window.scrollTo({ top: sprungZiel.getBoundingClientRect().top + window.scrollY - abstand, behavior: 'instant' });
      };
      window.addEventListener('load', function () { springen(); setTimeout(springen, 500); setTimeout(springen, 1400); });
    }
  }

  /* ---------- Unterseite Infoabend: Kalenderauswahl und Tag des Infoabends ----------
     [data-ia-kal] öffnet beim Klick die Auswahl (Apple, Google, Outlook, Datei).
     Am 08.01.2027 bis 21:30 Uhr (Ende des Infoabends) wird „Direkt zum Infoabend“ zum Hauptbutton (Klasse ia-heute),
     Texte und Links mit data-ia-heute-text / data-ia-heute-href werden umgestellt. */
  var kals = root.querySelectorAll('[data-ia-kal]');
  var closeKal = function () {
    kals.forEach(function (k) { k.classList.remove('is-open'); var b = k.querySelector('[aria-expanded]'); if (b) b.setAttribute('aria-expanded', 'false'); });
    document.body.classList.remove('ia-kal-offen');
  };
  // passenden Kalender zum Gerät markieren
  var ua = navigator.userAgent || '';
  var typ = /iPhone|iPad|iPod|Macintosh/.test(ua) ? 'apple' : (/Android/.test(ua) ? 'google' : '');
  if (typ) root.querySelectorAll('[data-ia-kal-typ="' + typ + '"]').forEach(function (a) { a.classList.add('is-tipp'); });
  // Apple am Mac: webcal-Link öffnet das Kalender-Programm direkt statt eine Datei herunterzuladen.
  // iPhone und iPad (auch iPad mit Mac-Kennung, erkennbar am Touchscreen) behalten den https-Link,
  // dort zeigt Safari sofort „Zum Kalender hinzufügen“.
  var istMac = /Macintosh/.test(ua) && !(navigator.maxTouchPoints > 1);
  if (istMac) root.querySelectorAll('[data-ia-kal-typ="apple"]').forEach(function (a) {
    a.href = a.href.replace(/^https?:/, 'webcal:');
    a.removeAttribute('target');
  });
  root.querySelectorAll('[data-ia-kal-zu]').forEach(function (z) { z.addEventListener('click', function (e) { e.preventDefault(); closeKal(); }); });
  root.querySelectorAll('.ia-kalwahl__item').forEach(function (a) { a.addEventListener('click', function () { setTimeout(closeKal, 300); }); });
  kals.forEach(function (k) {
    var b = k.querySelector('.ia-kalwahl__btn');
    b.addEventListener('click', function (e) {
      e.preventDefault();
      var open = !k.classList.contains('is-open');
      closeKal();
      if (open) { k.classList.add('is-open'); b.setAttribute('aria-expanded', 'true'); if (window.matchMedia('(max-width: 768px)').matches) document.body.classList.add('ia-kal-offen'); }
    });
  });
  if (kals.length) {
    document.addEventListener('click', function (e) { if (!e.target.closest('[data-ia-kal]')) closeKal(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeKal(); });
  }
  if (now >= new Date('2027-01-08T00:00:00+01:00').getTime() && now < new Date('2027-01-08T21:30:00+01:00').getTime()) {
    root.classList.add('ia-heute');
    root.querySelectorAll('[data-ia-heute-text]').forEach(function (el) { el.textContent = el.getAttribute('data-ia-heute-text'); });
    root.querySelectorAll('[data-ia-heute-href]').forEach(function (el) { el.href = el.getAttribute('data-ia-heute-href'); el.target = '_blank'; el.rel = 'noopener'; });
  }

  /* ---------- Partner-Zuordnung (Digistore24) ----------
     Kommt ein Besucher über den Link eines Partners (…/heilfasten-2027/?aff=DIGISTORE-ID),
     wird die Partner-ID aus der Adresse gelesen und an alle Kauf-Links angehängt
     (Digistore-Parameter "aff" im Bestelllink). So bekommt der Partner seine Provision.
     Bewusst ohne fremdes Skript und ohne Speichern im Browser (Datenschutz, keine
     Einwilligung nötig). Ersetzt seit 17.11.2026 das Digistore-Promocode-Skript.
     WICHTIG: muss NACH dem Setzen der Kauf-Links oben laufen. */
  try {
    var aff = new URLSearchParams(location.search).get('aff');
    if (aff && /^[A-Za-z0-9_-]{1,64}$/.test(aff)) {
      root.querySelectorAll('a[href*="checkout-ds24.com/product/763425"]').forEach(function (a) {
        var u = new URL(a.href);
        u.searchParams.set('aff', aff);
        a.href = u.toString();
      });
    }
  } catch (e) {}

  /* ---------- UTM-/Kampagnen-Parameter ins Formular übernehmen ---------- */
  var form = root.querySelector('#hf27-form');
  try {
    var qs = new URLSearchParams(location.search);
    /* nur aus der Adresse lesen, nichts im Browser speichern */
    if (form) ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'].forEach(function (k) {
      var v = qs.get(k);
      var input = form.querySelector('input[name="' + k + '"]');
      if (input && v) input.value = v;
    });
  } catch (e) {}

  /* ---------- Formular ---------- */
  if (form) {
    var msg = form.querySelector('.hf27-form__msg');
    var success = root.querySelector('.hf27-success');
    var showMsg = function (type, text) { msg.className = 'hf27-form__msg is-' + type; msg.textContent = text; };
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var ok = true, first = null;
      form.querySelectorAll('[required]').forEach(function (inp) {
        var wrap = inp.closest('.hf27-field, .hf27-consent');
        var valid = inp.type === 'checkbox' ? inp.checked : inp.value.trim() !== '' && inp.checkValidity();
        if (wrap) wrap.classList.toggle('is-invalid', !valid);
        if (!valid) { ok = false; if (!first) first = inp; }
      });
      if (!ok) { showMsg('error', 'Bitte füllen Sie alle Pflichtfelder (*) korrekt aus und bestätigen Sie die Datenschutzhinweise.'); if (first) first.focus(); return; }
      if (form.querySelector('.hf27-hp input').value) return; // Spam-Schutz
      if (!FORM_ENDPOINT) {
        showMsg('info', 'Vorschau: Das Formular ist noch nicht mit einem Versanddienst verbunden. Es wurden keine Daten gesendet.');
        return;
      }
      var btn = form.querySelector('button[type=submit]');
      btn.disabled = true; btn.textContent = 'Wird gesendet …';
      fetch(FORM_ENDPOINT, { method: 'POST', body: new FormData(form), headers: { 'Accept': 'application/json' } })
        .then(function (r) { if (!r.ok) throw new Error(r.status); })
        .then(function () {
          form.style.display = 'none'; success.classList.add('is-visible');
          success.scrollIntoView({ behavior: 'smooth', block: 'center' });
          if (window.fbq) { try { window.fbq('track', 'Lead'); } catch (e) {} }
        })
        .catch(function () {
          btn.disabled = false; btn.textContent = 'Jetzt anmelden';
          showMsg('error', 'Leider ist etwas schiefgelaufen. Bitte versuchen Sie es erneut oder schreiben Sie an info@akademie-besseres-leben.eu.');
        });
    });
    form.querySelectorAll('input, textarea').forEach(function (inp) {
      inp.addEventListener('input', function () { var w = inp.closest('.hf27-field, .hf27-consent'); if (w) w.classList.remove('is-invalid'); });
      inp.addEventListener('change', function () { var w = inp.closest('.hf27-field, .hf27-consent'); if (w) w.classList.remove('is-invalid'); });
    });
  }

  /* ---------- Sticky-CTA (mobil) ---------- */
  var sticky = document.querySelector('.hf27-sticky');
  var hero = root.querySelector('.hf27-hero');
  var signup = root.querySelector('#anmeldung');
  if (sticky && hero && 'IntersectionObserver' in window) {
    document.body.classList.add('hf27-has-sticky');
    var heroVisible = true, signupVisible = false;
    var update = function () { sticky.classList.toggle('is-visible', !heroVisible && !signupVisible); };
    new IntersectionObserver(function (e) { heroVisible = e[e.length - 1].isIntersecting; update(); }, { rootMargin: '-120px 0px 0px 0px' }).observe(hero);
    if (signup) new IntersectionObserver(function (e) { signupVisible = e[e.length - 1].isIntersecting; update(); }).observe(signup);
    // im Footer-Bereich ausblenden, damit nichts verdeckt wird
    var footer = document.getElementById('tbp_footer');
    var footerVisible = false;
    if (footer) new IntersectionObserver(function (e) { footerVisible = e[e.length - 1].isIntersecting; update(); }).observe(footer);
    update = function () { sticky.classList.toggle('is-visible', !heroVisible && !signupVisible && !footerVisible); };
  }

  /* ---------- Gastreferenten: „Mehr erfahren“ ---------- */
  var speakers = Array.prototype.slice.call(root.querySelectorAll('.hf27-speaker'));
  speakers.forEach(function (card) {
    var btn = card.querySelector('.hf27-speaker__toggle');
    if (!btn) return;
    btn.addEventListener('click', function () {
      var open = !card.classList.contains('is-open');
      card.classList.toggle('is-open', open);
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      btn.firstChild.nodeValue = open ? 'Weniger anzeigen' : 'Mehr erfahren';
      if (!open) card.querySelectorAll('video').forEach(function (v) { v.pause(); });
    });
  });
  // Kopfbereich (Bild, Name, Fachgebiete) je Reihe gleich hoch, damit „Mehr erfahren“ auf einer Linie steht
  var heads = speakers.map(function (c) { return c.querySelector('.hf27-speaker__head'); }).filter(Boolean);
  var alignHeads = function () {
    heads.forEach(function (h) { h.style.minHeight = ''; });
    var rows = {}, groups = Array.prototype.slice.call(root.querySelectorAll('.hf27-speakers'));
    heads.forEach(function (h) {
      var card = h.parentNode;
      var key = groups.indexOf(card.parentNode) + ':' + Math.round(card.offsetTop);
      (rows[key] = rows[key] || []).push(h);
    });
    Object.keys(rows).forEach(function (k) {
      var list = rows[k];
      if (list.length < 2) return;
      var max = Math.max.apply(null, list.map(function (h) { return h.offsetHeight; }));
      list.forEach(function (h) { h.style.minHeight = max + 'px'; });
    });
  };
  if (heads.length) {
    var alignTick = false;
    var onAlign = function () { if (!alignTick) { alignTick = true; requestAnimationFrame(function () { alignTick = false; alignHeads(); }); } };
    window.addEventListener('resize', onAlign);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(onAlign);
    window.addEventListener('load', onAlign);
    alignHeads();
  }

  /* ---------- Interview-Videos (Referenzen und Gastreferenten) ----------
     Klick auf den Play-Knopf startet das Video mit Steuerleiste (inkl. Vollbild).
     Es läuft immer nur ein Video gleichzeitig, auch das Video im Hero wird angehalten. */
  var alleVideos = Array.prototype.slice.call(root.querySelectorAll('video'));
  alleVideos.forEach(function (v) {
    v.addEventListener('play', function () { alleVideos.forEach(function (o) { if (o !== v && !o.paused) o.pause(); }); });
  });
  root.querySelectorAll('.hf27-ref__media').forEach(function (m) {
    var btn = m.querySelector('.hf27-ref__play'), v = m.querySelector('video');
    if (!btn || !v) return;
    btn.disabled = false;
    btn.addEventListener('click', function () {
      v.controls = true;
      m.classList.add('is-playing');
      var art = m.closest('.hf27-ref'); if (art) art.classList.add('is-playing');
      var p = v.play(); if (p && p.catch) p.catch(function () {});
    });
  });

  /* ---------- Sanftes Einblenden ---------- */
  // Alles, was im oder oberhalb des sichtbaren Bereichs liegt, wird angezeigt –
  // auch nach schnellem Scrollen oder einem Sprung per Anker-Link.
  var pending = Array.prototype.slice.call(root.querySelectorAll('.hf27-reveal'));
  var ticking = false;
  var reveal = function () {
    ticking = false;
    var limit = window.innerHeight * 0.94;
    pending = pending.filter(function (el) {
      if (el.getBoundingClientRect().top < limit) { el.classList.add('is-in'); return false; }
      return true;
    });
    if (!pending.length) { window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); }
  };
  var onScroll = function () { if (!ticking) { ticking = true; requestAnimationFrame(reveal); } };
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  window.addEventListener('hashchange', function () { setTimeout(reveal, 50); });
  reveal();
  setTimeout(reveal, 400);
})();
