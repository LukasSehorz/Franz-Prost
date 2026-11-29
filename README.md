# Akademie für ein besseres Leben – Website

Statische 1:1-Kopie von akademie-besseres-leben.eu (ursprünglich WordPress/Themify) mit der neuen Landingpage **Heilfasten 2027**.

## Vorschau starten

```bash
node vorschau-server.js
```

Danach im Browser **http://localhost:8080** öffnen. Unter macOS geht das auch per Doppelklick auf `Vorschau starten.command`. Voraussetzung ist Node.js, weitere Abhängigkeiten gibt es nicht.

## Aufbau

| Pfad | Inhalt |
|---|---|
| `website/` | komplette Website (HTML, CSS, JS, Schriften, Bilder, Videos, PDFs) |
| `website/heilfasten-2027/` | Landingpage Heilfasten 2027 (`index.html`, `heilfasten-2027.css`, `heilfasten-2027.js`) |
| `website/heilfasten-2027/header-menu.css` | hält das Hauptmenü mit dem neuen Menüpunkt am Desktop einzeilig (auf allen Seiten eingebunden) |
| `website/wp-content/uploads/heilfasten-2027/` | Bilder der Landingpage |
| `vorschau-server.js` | lokaler Server ohne Abhängigkeiten (mit Range-Support für Videos) |

Die Seite verwendet root-relative Pfade (`/wp-content/...`) und muss deshalb im Root einer Domain bzw. eines Servers liegen.

## Vor dem Livegang der Landingpage

- **VSL-Video:** In `website/heilfasten-2027/index.html` beim Element `.hf27-video` das Attribut `data-video-src` setzen (MP4-Pfad oder YouTube-/Vimeo-Link).
- **Kauf über Digistore24:** Alle Knöpfe „Jetzt anmelden“ / „Jetzt Platz sichern“ führen zum Digistore-Produkt 763425. Links und Frühbucher-Ende (08.01.2027) stehen oben in `website/heilfasten-2027/heilfasten-2027.js` (`BUY_URL`, `BUY_URL_EARLY`, `EARLY_END`). Ein Anmeldeformular gibt es auf der Seite nicht mehr.
- **Meta-Pixel:** Bei Bedarf einbinden und an den Cookie-Banner (Complianz) koppeln.

## Partner-Zuordnung (Digistore24-Promocode)

Partner bewerben die Seite mit `…/heilfasten-2027/?aff=IHRE-DIGISTORE-ID` (optional `&cam=KAMPAGNE`).
Das Digistore-Skript wird in `website/heilfasten-2027/heilfasten-2027.js` geladen (Abschnitt „Partner-Zuordnung“)
und hängt den Partner beim Klick an alle Kauf-Knöpfe (`data-hf27-buy`) an. Es muss nach dem Setzen der
Kauf-Links laufen. Bei einem Umzug auf eine andere Domain: die Domain in Digistore unter
Einstellungen > Affiliate Tracking > Promocode-Domains eintragen.

## Anmeldung zum Infoabend (seit 29.11.2026)

- Formular auf `/heilfasten-2027/infoabend/` (Abschnitt `#anmeldung`), Logik in `website/heilfasten-2027/infoabend-anmeldung.js`, Gestaltung in `infoabend-anmeldung.css`.
- Server: `netlify/functions/infoabend.mjs` (`/api/infoabend`). Legt den Kontakt in Franz' HubSpot an (Formular „Infoabend-Anmeldung Heilfasten 2027 (Webseite)“, ID `e99f9b75-2d44-4863-808d-f2cdd50a5233`, Portal 143791503) und schickt sofort die Einladung mit Zoom-Link und Kalenderdatei über Resend (Absender Franz Prost <info@…>).
- HubSpot-Felder: `infoabend_quelle`, `infoabend_kampagne`, `infoabend_partner`, `infoabend_newsletter`. Segment „Infoabend 08.01.2027 – Anmeldungen (Webseite)“ füllt sich von selbst (Quelle ist bekannt).
- Klappt HubSpot nicht, geht eine Ersatz-Mail mit allen Angaben an info@ („[nicht in HubSpot]“), es geht nichts verloren.
- Zoom-Link: steht nur noch im Dankes-Bereich nach der Anmeldung und in der Einladung. Änderbar über die Netlify-Variable `INFOABEND_ZOOM`.

## Messung: Woher kommen die Besucher? (seit 29.11.2026)

- Kurzlinks je Plattform (in `netlify.toml`): `/ig` Instagram, `/tt` TikTok, `/fb` Facebook, `/yt` YouTube, `/wa` WhatsApp, `/flyer` Flyer-QR, `/verein` Vereins-Mails, `/hk` Haus der hellen Köpfe. Jeder führt auf die Infoabend-Seite und hängt `utm_source=…` an.
- `website/heilfasten-2027/messung.js` reicht die Kennung an die anderen Heilfasten-Seiten und an die Digistore-Kauflinks weiter (`utm_…`, `ds24tr=`), zählt Klicks (Ticket, Kalender, Zoom, WhatsApp, Anruf) und die Anmeldung. Ohne Cookies, ohne Speicher im Browser.
- Statistik-Werkzeug: Plausible, **an seit 29.11.2026** (Konto Lukas Sehorz, Team „SvH Consulting“, Seite `akademie-besseres-leben.eu`). `messung.js` ist auf allen Seiten eingebunden und lädt das Seiten-Skript `pa-….js`. Ausschalten: `AN = false`. Ziele (Goals) und Eigenschaften (`quelle`, `seite`, `kalender`, `infos`) sind im Plausible-Konto eingetragen. Datenschutzerklärung Abschnitt 2 und 4 nennen Plausible.
- Ohne Plausible sieht man trotzdem: Anmeldungen je Quelle in HubSpot (Feld „Infoabend Quelle“), Käufe je Quelle in Digistore (Tracking-Key `ds24tr`).
