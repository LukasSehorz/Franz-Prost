// Ab 16. Januar 2027, 00:00 Uhr MEZ, entfällt die Empfehlung zur vierwöchigen Vorbereitung.
const HINWEISWECHSEL = Date.parse('2027-01-16T00:00:00+01:00');

export function paketmail({ email, name }, versandstart = Date.now()) {
  const bestellhinweis = versandstart < HINWEISWECHSEL
    ? 'Bestellen Sie möglichst bis zum 15. Januar 2027, dann können Sie die vierwöchige Vorbereitung ab dem 29. Januar vollständig nutzen. Für Kurzentschlossene nehmen wir Bestellungen bis zum 20. Februar 2027 an.'
    : 'Bestellen Sie bitte möglichst bald, spätestens bis zum 20. Februar 2027.';
  const anrede = name ? `Guten Tag ${name},` : 'Guten Tag,';
  const anredeHTML = anrede.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

  return {
    from: 'Franz Prost <info@akademie-besseres-leben.eu>',
    reply_to: 'info@akademie-besseres-leben.eu',
    to: [email],
    subject: 'Ihre naturheilkundliche Begleitung zum Heilfasten 2027',
    html: `<div dir="ltr"><div><div style="display:none;max-height:0px;overflow:hidden">Zwei Fastenpakete für Vorbereitung, Fastentage und Aufbau</div><table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tbody><tr><td align="center" style="padding:24px 16px"><table role="presentation" cellpadding="0" cellspacing="0" width="560" style="width:100%;max-width:560px"><tbody><tr><td align="left"><p style="font-size:16px;line-height:1.6;color:rgb(61,58,61);margin:0px 0px 18px">${anredeHTML}</p><p style="font-size:16px;line-height:1.6;color:rgb(61,58,61);margin:0px 0px 18px">schön, dass Sie beim Heilfasten 2027 dabei sind. Die Vorbereitung beginnt am 29. Januar, der gemeinsame Fastenbeginn ist am 27. Februar.</p><p style="font-size:16px;line-height:1.6;color:rgb(61,58,61);margin:0px 0px 18px">Wenn Sie sich dabei naturheilkundlich begleiten lassen möchten: Die Rosen Apotheke Manufaktur in Rosenheim hat dafür zwei Fastenpakete zusammengestellt. In beiden liegt der gedruckte Fastenbegleiter, der Ihnen Schritt für Schritt zeigt, was wann an der Reihe ist.</p><table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin:0px 0px 28px;background:rgb(251,248,241);border-top:3px solid rgb(210,183,106)"><tbody><tr><td><a href="https://shlk.rosenapotheke-manufaktur.de/fastenpaket-1"><img src="https://cdn.shopify.com/s/files/1/0767/6880/5212/files/fastenpaket-1-vorbereitung-fasten.jpg?width=1120" width="560" alt="Fastenpaket 1 – Vorbereitung &amp; Fasten" style="display: block; width: 100%; height: auto; border: 0px;"></a></td></tr><tr><td style="padding:22px 24px 26px"><p style="line-height:1.6;color:rgb(61,58,61);margin:0px 0px 8px;font-size:20px;font-weight:bold">Fastenpaket 1 – Vorbereitung &amp; Fasten</p><p style="font-size:16px;line-height:1.6;color:rgb(61,58,61);margin:0px 0px 8px">Für die vier Wochen Vorbereitung und Ihre Fastentage: fünf Produkte und der gedruckte Fastenbegleiter.</p><p style="font-size:16px;line-height:1.6;color:rgb(61,58,61);margin:0px 0px 18px"><strong>149,00 €</strong> <span style="font-size:13px">inkl. MwSt., zzgl. Versand</span></p><table role="presentation" cellpadding="0" cellspacing="0"><tbody><tr><td bgcolor="#2F3033" style="border-bottom:3px solid rgb(210,183,106)"><a href="https://shlk.rosenapotheke-manufaktur.de/fastenpaket-1" style="display:inline-block;padding:14px 28px;font-size:16px;color:rgb(255,255,255);text-decoration:none">Fastenpaket 1 bestellen</a></td></tr></tbody></table></td></tr></tbody></table><table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin:0px 0px 28px;background:rgb(251,248,241);border-top:3px solid rgb(210,183,106)"><tbody><tr><td><a href="https://shlk.rosenapotheke-manufaktur.de/fastenpaket-2"><img src="https://cdn.shopify.com/s/files/1/0767/6880/5212/files/fastenpaket-2-aufbau-nachsorge.jpg?width=1120" width="560" alt="Fastenpaket 2 – Aufbau &amp; Nachsorge" style="display: block; width: 100%; height: auto; border: 0px;"></a></td></tr><tr><td style="padding:22px 24px 26px"><p style="line-height:1.6;color:rgb(61,58,61);margin:0px 0px 8px;font-size:20px;font-weight:bold">Fastenpaket 2 – Aufbau &amp; Nachsorge</p><p style="font-size:16px;line-height:1.6;color:rgb(61,58,61);margin:0px 0px 8px">Für die Zeit nach dem Fasten: drei spagyrische Sprays, Bitterstoff Komplex, Bitter Tonikum und der gedruckte Fastenbegleiter.</p><p style="font-size:16px;line-height:1.6;color:rgb(61,58,61);margin:0px 0px 18px"><strong>129,00 €</strong> <span style="font-size:13px">inkl. MwSt., zzgl. Versand</span></p><table role="presentation" cellpadding="0" cellspacing="0"><tbody><tr><td bgcolor="#2F3033" style="border-bottom:3px solid rgb(210,183,106)"><a href="https://shlk.rosenapotheke-manufaktur.de/fastenpaket-2" style="display:inline-block;padding:14px 28px;font-size:16px;color:rgb(255,255,255);text-decoration:none">Fastenpaket 2 bestellen</a></td></tr></tbody></table></td></tr></tbody></table><p style="font-size:16px;line-height:1.6;color:rgb(61,58,61);margin:0px 0px 18px">Die Pakete sind eine freiwillige Ergänzung und nicht Teil der Programmgebühr. Jedes Paket ist einzeln bestellbar, Sie bestellen direkt bei der Rosen Apotheke Manufaktur. ${bestellhinweis} Die Lieferzeit beträgt bis zu sieben Tage.</p><p style="font-size:16px;line-height:1.6;color:rgb(61,58,61);margin:0px 0px 18px">Fasten ist nicht für jeden geeignet. Bitte klären Sie vorab ärztlich, ob Heilfasten für Sie geeignet ist, und setzen Sie Medikamente nie eigenständig ab. Fragen zu den Paketen beantwortet das Team der Rosen Apotheke: 08031 9416969 oder <a href="mailto:info@rosenapotheke-rosenheim.de" style="color:rgb(96,91,83)">info@rosenapotheke-rosenheim.de</a>.</p><p style="font-size:16px;line-height:1.6;color:rgb(61,58,61);margin:0px 0px 18px">Herzliche Grüße<br>Franz Prost und das Team der Akademie für ein besseres Leben</p><p style="font-size:12px;line-height:1.6;color:rgb(96,91,83);margin:26px 0px 0px;padding-top:16px;border-top:1px solid rgb(230,222,203)">Akademie für ein besseres Leben · ZVR 1710779695<br>Nötsch 15 · 9611 Nötsch im Gailtal · Österreich<br><a href="https://akademie-besseres-leben.eu/impressum/" style="color:rgb(96,91,83)">Impressum</a> · <a href="https://akademie-besseres-leben.eu/datenschutzerklaerung/" style="color:rgb(96,91,83)">Datenschutz</a> · <a href="mailto:info@akademie-besseres-leben.eu?subject=Abmeldung%20von%20Angeboten%20per%20E-Mail" style="color:rgb(96,91,83)">Angebote per E-Mail abbestellen</a></p></td></tr></tbody></table></td></tr></tbody></table></div></div>`,
    text: `Zwei Fastenpakete für Vorbereitung, Fastentage und Aufbau

${anrede}

schön, dass Sie beim Heilfasten 2027 dabei sind. Die Vorbereitung beginnt
am 29. Januar, der gemeinsame Fastenbeginn ist am 27. Februar.

Wenn Sie sich dabei naturheilkundlich begleiten lassen möchten: Die Rosen
Apotheke Manufaktur in Rosenheim hat dafür zwei Fastenpakete
zusammengestellt. In beiden liegt der gedruckte Fastenbegleiter, der Ihnen
Schritt für Schritt zeigt, was wann an der Reihe ist.
[image: Fastenpaket 1 – Vorbereitung & Fasten]
<https://shlk.rosenapotheke-manufaktur.de/fastenpaket-1>

Fastenpaket 1 – Vorbereitung & Fasten

Für die vier Wochen Vorbereitung und Ihre Fastentage: fünf Produkte und der
gedruckte Fastenbegleiter.

*149,00 €* inkl. MwSt., zzgl. Versand
Fastenpaket 1 bestellen
<https://shlk.rosenapotheke-manufaktur.de/fastenpaket-1>
[image: Fastenpaket 2 – Aufbau & Nachsorge]
<https://shlk.rosenapotheke-manufaktur.de/fastenpaket-2>

Fastenpaket 2 – Aufbau & Nachsorge

Für die Zeit nach dem Fasten: drei spagyrische Sprays, Bitterstoff Komplex,
Bitter Tonikum und der gedruckte Fastenbegleiter.

*129,00 €* inkl. MwSt., zzgl. Versand
Fastenpaket 2 bestellen
<https://shlk.rosenapotheke-manufaktur.de/fastenpaket-2>

Die Pakete sind eine freiwillige Ergänzung und nicht Teil der
Programmgebühr. Jedes Paket ist einzeln bestellbar, Sie bestellen direkt
bei der Rosen Apotheke Manufaktur. ${bestellhinweis} Die Lieferzeit beträgt bis zu
sieben Tage.

Fasten ist nicht für jeden geeignet. Bitte klären Sie vorab ärztlich, ob
Heilfasten für Sie geeignet ist, und setzen Sie Medikamente nie
eigenständig ab. Fragen zu den Paketen beantwortet das Team der Rosen
Apotheke: 08031 9416969 oder info@rosenapotheke-rosenheim.de.

Herzliche Grüße
Franz Prost und das Team der Akademie für ein besseres Leben

Akademie für ein besseres Leben · ZVR 1710779695
Nötsch 15 · 9611 Nötsch im Gailtal · Österreich
Impressum <https://akademie-besseres-leben.eu/impressum/> · Datenschutz
<https://akademie-besseres-leben.eu/datenschutzerklaerung/> · Angebote per
E-Mail abbestellen
<mailto:info@akademie-besseres-leben.eu?subject=Abmeldung%20von%20Angeboten%20per%20E-Mail>`,
  };
}
