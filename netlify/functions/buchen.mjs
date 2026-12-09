/* =====================================================================
   BUCHEN MIT DEM RICHTIGEN PARTNER (seit 07.12.2026)
   Seite akademie-besseres-leben.eu/buchen: Franz postet im Infoabend
   genau diesen einen Link. Die Person gibt die E-Mail ein, mit der sie
   sich zum Infoabend angemeldet hat. Wir schauen in Franz' HubSpot nach,
   über welchen Partner (Feld „Infoabend Partner“ = Digistore-ID) sie kam,
   und leiten sofort zur Digistore-Kasse weiter, mit ?aff=PARTNER.
   So bekommt der Partner seine Provision automatisch über Digistore,
   obwohl im Zoom-Chat nur ein Link steht.

   Grundsatz: Der Kauf darf NIE blockiert werden. Findet HubSpot nichts,
   ist HubSpot langsam (über 2,5 s) oder fehlt der Schlüssel, geht es
   ohne Partner weiter zur Kasse.

   EINSTELLUNGEN (Netlify-Umgebungsvariablen):
     HUBSPOT_TOKEN   Zugriffsschlüssel einer privaten App in Franz' HubSpot,
                     nur Recht „crm.objects.contacts.read“ (geheim, nur in Netlify)

   Datenschutz: Die E-Mail wird nur für die Abfrage benutzt, nicht gespeichert,
   nicht protokolliert und nicht an Digistore weitergegeben (kommt per POST,
   steht in keiner Adresse).
   ===================================================================== */

export const config = { path: '/api/buchen' };

const KASSE = 'https://www.checkout-ds24.com/product/763425';
const KASSE_EARLY = KASSE + '/256631?voucher=FRUEHBUCHER2027';
const KASSE_NORMAL = KASSE + '/258077'; // ab 09.01.2027: Formular mit Hinweis zu den zwei Mails
const EARLY_END = new Date('2027-01-09T00:00:00+01:00').getTime(); // wie auf der Heilfasten-Seite
const ID_MUSTER = /^[A-Za-z0-9_-]{1,64}$/;
const MAIL_MUSTER = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/;

function kassenLink(partner, jetzt) {
  const u = new URL(jetzt < EARLY_END ? KASSE_EARLY : KASSE_NORMAL);
  if (partner && ID_MUSTER.test(partner)) u.searchParams.set('aff', partner);
  return u.toString();
}

async function partnerAusHubspot(email) {
  const token = process.env.HUBSPOT_TOKEN;
  if (!token) return { partner: '', grund: 'kein-schluessel' };
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 2500);
  try {
    const r = await fetch('https://api.hubapi.com/crm/v3/objects/contacts/search', {
      method: 'POST',
      signal: ctl.signal,
      headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
      body: JSON.stringify({
        filterGroups: [{ filters: [{ propertyName: 'email', operator: 'EQ', value: email }] }],
        properties: ['infoabend_partner'],
        limit: 1,
      }),
    });
    if (!r.ok) return { partner: '', grund: 'hubspot-' + r.status };
    const d = await r.json();
    const p = String(d?.results?.[0]?.properties?.infoabend_partner || '').trim();
    if (!d?.results?.length) return { partner: '', grund: 'nicht-angemeldet' };
    return { partner: ID_MUSTER.test(p) ? p : '', grund: p ? 'gefunden' : 'ohne-partner' };
  } catch (e) {
    return { partner: '', grund: e.name === 'AbortError' ? 'zeitueberschreitung' : 'fehler' };
  } finally {
    clearTimeout(t);
  }
}

const weiter = (ziel) => new Response(null, {
  status: 303,
  headers: { location: ziel, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' },
});

export default async (req) => {
  const jetzt = Date.now();
  if (req.method !== 'POST') return weiter('/buchen/');

  let email = '', aff = '';
  try {
    const f = await req.formData();
    email = String(f.get('email') || '').trim().toLowerCase();
    aff = String(f.get('aff') || '').trim(); // Partner aus der Adresse von /buchen?aff=… (Ersatz)
  } catch { return weiter(kassenLink('', jetzt)); }

  let partner = '', grund = 'keine-mail';
  if (MAIL_MUSTER.test(email)) ({ partner, grund } = await partnerAusHubspot(email));
  if (!partner && ID_MUSTER.test(aff)) { partner = aff; grund += '+adresse'; }

  // Protokoll ohne personenbezogene Daten
  console.log(JSON.stringify({ buchen: grund, partner: partner || '-', ms: Date.now() - jetzt }));
  return weiter(kassenLink(partner, jetzt));
};
