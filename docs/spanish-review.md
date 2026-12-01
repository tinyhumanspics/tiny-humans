# Spanish review (Adrian and Alondra)

Spanish copy shipped as a draft for a native speaker to check (AGENTS rule 7). Reply with changes per key; a session
updates messages/es.json and takes the key off this list. Sessions don't load this file; STATE.md points here.

## Owner, Nov 30, 2026: reviews slider buttons (home page, ad page)

| Key | English | Spanish |
|---|---|---|
| `reviewsSection.next` | More reviews | Más reseñas |
| `reviewsSection.previous` | Previous reviews | Reseñas anteriores |
| `reviewsSection.slideOf` | {n} of {total} | {n} de {total} |
| `reviewsSection.carousel`, `.slide` (screen readers only) | carousel, slide | carrusel, diapositiva |

## Owner, Nov 29, 2026: Terms and Privacy promise the photo release (legal wording, owner-approved)

| Key | Spanish |
|---|---|
| `legal.terms.sections` (showing) | Al final de cada sesión te damos una breve autorización de fotos y videos para firmar, donde respondes Sí o No para cada lugar donde podemos compartir tus fotos y videos: nuestro sitio web y portafolio, nuestras redes sociales y nuestros anuncios. Nunca publicamos nada de tu sesión sin tu consentimiento. Si respondes No a todo, tus fotos se quedan privadas, y puedes cambiar de opinión en cualquier momento. … |
| `legal.privacy.sections` (photos) | Al final de tu sesión te pedimos que firmes en nuestro iPad una breve autorización de fotos y videos, donde respondes Sí o No para cada lugar donde podemos usarlas. Nunca publicamos nada de tu sesión sin tu consentimiento: si respondes No a todo, tus fotos y videos se quedan privados. Si nuestra autorización cambia, podemos enviarte por mensaje un enlace para firmar la nueva desde tu teléfono. |
| `legal.privacy.sections` (what we collect) | Si firmas nuestra autorización de fotos y videos (al final de tu sesión, o desde un enlace que te enviamos por mensaje), guardamos … |

## Owner, Nov 29, 2026: the link to sign a new release at home (/waiver/sign)

| Key | English | Spanish |
|---|---|---|
| `waiverPage.resign.opening` | Opening the photo release… | Abriendo la autorización de fotos… |
| `waiverPage.resign.invalid` | This link isn't valid. Text us at {phone}. | Este enlace no es válido. Escríbenos al {phone}. |
| `waiverPage.resign.signed` | Thanks, you already signed the new release. | Gracias, ya firmaste la nueva autorización. |
| `waiverPage.resign.failed` | We couldn't open the release. Please try again, or text us at {phone}. | No pudimos abrir la autorización. Inténtalo de nuevo o escríbenos al {phone}. |
| `waiverPage.resign.done` | All done. We emailed you a copy of what you signed. | Todo listo. Te enviamos por correo una copia de lo que firmaste. |

## Owner, Nov 29, 2026: the extras link by email (emails/ExtrasLink.tsx)

| Key | English | Spanish |
|---|---|---|
| `emails.extrasLink.subject` | Add more photos from your session | Agrega más fotos de tu sesión |
| `emails.extrasLink.preheader` | Your link to choose more photos, open until {date}. | Tu enlace para elegir más fotos, abierto hasta el {date}. |
| `emails.extrasLink.title` | {name}, want more photos? | {name}, ¿quieres más fotos? |
| `emails.extrasLink.intro` | Here's your link to add more photos from your session: extra edited photos, your full gallery or the unedited files. Pick what you'd like and pay securely online. | Aquí tienes tu enlace para agregar más fotos de tu sesión: fotos editadas extra, tu galería completa o los archivos sin editar. Elige lo que quieras y paga de forma segura en línea. |
| `emails.extrasLink.button` | Choose more photos | Elegir más fotos |
| `emails.extrasLink.open` | The page is open until {date}. | La página está abierta hasta el {date}. |
| `emails.extrasLink.help` | Questions? Just reply to this email. | ¿Preguntas? Solo responde a este correo. |

## Owner, Nov 29, 2026: one period after "a. m." / "p. m."

When a Spanish sentence ends on a time, the abbreviation's period now ends the sentence ("a las 10:00 a. m. Aquí…", was
"a. m.. Aquí…"): reminders, deposit and reschedule emails, the request texts, the "request sent" page and Stripe.
`emails.lifestyle.reminderIntro`: "Tu sesión empieza {day} a las {time}." (was "empieza el {day}": "el mañana").

## Owner, Nov 29, 2026: the photo release asks Yes or No on every choice

In lib/waiver/text.ts (`ES`, `FAMILY_ES`, `LIFESTYLE_ES`): the buttons "Sí" / "No"; under the choices "Si respondes No a
todas, tus fotos se quedan privadas."; what's missing "un Sí o un No en cada opción"; the fine print now says "solo en los
lugares donde respondí Sí arriba" (was "que marqué").

## Owner, Nov 29, 2026: Tiny Life at Home (bundle, add-on, family form, release)

The bundle's own Spanish is in /admin → Pricing → Tiny Life at Home (Spanish): name "Tiny Life at Home" (brand), label
"Nuevo", looks "Sesión en casa: tu bebé, papá, mamá y hermanos, tal como son, en tu propio hogar.", features "Hasta 2
horas", "Bebé + papá, mamá y hermanos", "Sin fondos y sin poses", "25 fotos espontáneas", "Una película corta de 30 a 60
segundos". The Tiny Life photo release (lib/waiver/text.ts, `LIFESTYLE_ES`): title "Autorización de fotos y videos de
Tiny Life at Home", the tiny movie choice "Tu película corta, o clips cortos de ella, en Instagram y Facebook de Tiny
Humans: publicaciones, Stories y Reels", intro and fine print.

| Key | English | Spanish |
|---|---|---|
| `landing.offer.lifestyle` | {bundle}: no backdrops, no posing. Your {photos} candid photos and your tiny movie arrive within 5 days, in a download link. | {bundle}: sin fondos y sin poses. Tus {photos} fotos espontáneas y tu película corta llegan dentro de 5 días, en un enlace de descarga. |
| `bookingRequest.when.film` | Add Tiny Life at Home moments: +{minutes} min, +{photos} candid photos and a 25–35 second tiny movie of your day, +{price} | Agrega momentos Tiny Life at Home: +{minutes} min, +{photos} fotos espontáneas y una película corta de 25 a 35 segundos de tu día, +{price} |
| `bookingRequest.sent.stepLifestyle` | We come to your home with our cameras: no backdrops, no posing. | Vamos a tu casa con nuestras cámaras: sin fondos y sin poses. |
| `bookingFlow.confirmation.arrivalLifestyle` | We arrive a few minutes before your session to get our cameras ready. Your session time stays the same. | Llegamos unos minutos antes de tu sesión para preparar nuestras cámaras. La hora de tu sesión no cambia. |
| `bookingFlow.depositReturn.paidTextLifestyle` | A few quick things so we come ready: your home address, your baby's age, your family name and who's joining. | Unas cositas para llegar preparados: la dirección de tu casa, la edad de tu bebé, el nombre de tu familia y quiénes nos acompañan. |
| `bookingFlow.depositReturn.familyName` | Your family name for the tiny movie | El nombre de tu familia para la película |
| `bookingFlow.depositReturn.familyNameHint` | For example: The Morales Family | Por ejemplo: La Familia Morales |
| `bookingFlow.depositReturn.howMany` | How many people in the photos and the tiny movie, counting baby? | ¿Cuántas personas en las fotos y la película, contando a tu bebé? |
| `bookingFlow.depositReturn.whoJoining` | Who's joining? (optional) | ¿Quiénes los acompañan? (opcional) |
| `bookingFlow.depositReturn.joiningCount` | {count} of {included} people, counting baby. Each extra person is +{price}, paid after your session. | {count} de {included} personas, contando a tu bebé. Cada persona extra es +{price}, que se paga después de tu sesión. |
| `bookingFlow.depositReturn.joiningExtra` | {count} people, counting baby: {extra} extra × {price} = {total}, added to what you pay after your session. | {count} personas, contando a tu bebé: {extra} extra × {price} = {total}, que se suma a lo que pagas después de tu sesión. |
| `bookingFlow.depositReturn.joiningFull` | That's the most for one session. For a bigger group, text us at {phone}. | Es el máximo para una sesión. Para un grupo más grande, escríbenos al {phone}. |
| `bookingFlow.depositReturn.joiningSaved` | {count} people, counting baby | {count} personas, contando a tu bebé |
| `emails.requestReceived.stepLifestyle` | We come with our cameras. | Vamos con nuestras cámaras. |
| `emails.confirmation.filmNext` | Your 25–35 second tiny movie arrives within 5 days of your session, in a download link we email you. | Tu película corta de 25 a 35 segundos llega dentro de los 5 días después de tu sesión, en un enlace de descarga que te enviamos por correo. |
| `emails.common.filmAddon` | Tiny Life at Home moments | Momentos Tiny Life at Home |
| `deposit.stripe.filmAddon` | Tiny Life at Home moments | Momentos Tiny Life at Home |
| `emails.lifestyle.next.0` | On the day, we follow your family at home, with no backdrops and no posing. You just enjoy your time together. | Ese día acompañamos a tu familia en casa, sin fondos y sin poses. Ustedes solo disfrutan su tiempo juntos. |
| `emails.lifestyle.next.1` | At the end of your session, you choose what we may share, if anything. Nothing is posted without your OK. | Al final de tu sesión, eliges qué podemos compartir, si es que quieres. No publicamos nada sin tu permiso. |
| `emails.lifestyle.next.2` | Within 5 days of your session, you get your {count} candid photos and your tiny movie in a download link we email you. | Dentro de los 5 días después de tu sesión recibes tus {count} fotos espontáneas y tu película corta en un enlace de descarga que te enviamos por correo. |
| `emails.lifestyle.nextPaidLast` | The rest is paid after your session, by card, with a secure link we email you. | El resto se paga después de tu sesión, con tarjeta, con un enlace seguro que te enviamos por correo. |
| `emails.lifestyle.reminderIntro` | Your session starts {day} at {time}. We come with our cameras and follow your family at home: no backdrops, no posing. | Tu sesión empieza el {day} a las {time}. Llegamos con nuestras cámaras y acompañamos a tu familia en casa: sin fondos y sin poses. |
| `emails.lifestyle.arrive.0` | We arrive a few minutes early and wash our hands before we start. Your session time stays the same. Nothing to prepare: just be yourselves. | Llegamos unos minutos antes y nos lavamos las manos antes de empezar. La hora de tu sesión no cambia. No tienes que preparar nada: solo sean ustedes mismos. |
| `emails.lifestyle.arrive.1` | Before we leave, we'll ask you to sign our short photo and video release on our iPad. On it, you choose where we may share your photos and your tiny movie, if anywhere. Nothing is posted without your OK. | Antes de irnos, te pediremos que firmes en nuestro iPad una breve autorización de fotos y video, donde eliges dónde podemos compartir tus fotos y tu película corta, si es que quieres. No publicamos nada sin tu permiso. |
| `emails.lifestyle.prepareText` | Add your home address and your baby's name, so we arrive ready. | Agrega la dirección de tu casa y el nombre de tu bebé, así llegamos preparados. |
| `bundlesPage.section.subtitle` | Simple packages, all at your home. We bring the studio to you. | Paquetes sencillos, todos en tu hogar. Nosotros llevamos el estudio. |
| `bookingFlow.depositReturn.groups` | Parents, Siblings, Grandparents, Other family | Papá y mamá, Hermanos, Abuelos, Otros familiares |

## Owner, Nov 29, 2026: edited photos within 3–5 days (was 72 hours)

| Key | English | Spanish |
|---|---|---|
| `landing.offer.includes.2`, `landing.how.steps.3.text` | Edited photos within 3–5 days / … edited photos arrive within 3–5 days. | Fotos editadas en 3 a 5 días / … las editadas llegan en 3 a 5 días. |
| `emails.confirmation.next.3`, `emails.deposit.nextLast`, `emails.afterSession.pick.2` | … within 3–5 days of your pick … / … within 3–5 days. | … dentro de los 3 a 5 días posteriores a tu selección … / … dentro de 3 a 5 días. |

## Owner, Nov 28, 2026: best at 2–4 weeks old; ages up to 1 year; release v2 (behind-the-scenes photos)

| Key | English | Spanish |
|---|---|---|
| `bookingRequest.when.hereHelp` | Pick a day and a start time. Best when baby is 2–4 weeks old. | Elige un día y una hora. Lo ideal: de 2 a 4 semanas de nacido. |
| `bookingRequest.when.notBornHelp` / `bookingRequest.sent.textYouDue` | … When baby arrives, text us and we'll set a day between weeks 2 and 4. | … Cuando nazca tu bebé, escríbenos y elegimos un día entre la semana 2 y la 4. |
| `landing.hero.concepts.b.sub` | … When baby arrives, text us and we come to your home between weeks 2 and 4. | … Cuando nazca tu bebé, nos escribes y vamos a tu casa entre la semana 2 y la 4. |
| `landing.faq.items.1.a` | Best when baby is 2 to 4 weeks old, and we photograph babies up to 1 year. … | Lo ideal es cuando tu bebé tiene de 2 a 4 semanas, y fotografiamos bebés de hasta 1 año. … |
| Photo release v2 (lib/waiver/text.ts, `uses.btsPhotos`) | Behind-the-scenes photos (we don't show your faces, only the setup we create) | Fotos detrás de cámaras (no mostramos sus caras, solo el montaje que creamos) |
| `emails.reminder24.before.arrive` (last step) | Before we leave, we'll ask you to sign our short photo and video release on our iPad. … Nothing is posted without your OK. | Antes de irnos, te pediremos que firmes en nuestro iPad una breve autorización de fotos y video, … No publicamos nada sin tu permiso. |
| `emails.confirmation.next.1` | At the end of your session, you choose what we may share, if anything. Nothing is posted without your OK. | Al final de tu sesión, eliges qué podemos compartir, si es que quieres. No publicamos nada sin tu permiso. |

## Owner, Nov 25, 2026: reminder emails (bundle looks; the day-before backdrop ask)

| Key | English | Spanish |
|---|---|---|
| `emails.looks.title` | What your bundle includes | Lo que incluye tu paquete |
| `emails.backdrops.stillTitle` / `stillTitleMany` | We still need your backdrop(s) | Todavía nos falta tu fondo / nos faltan tus fondos |
| `emails.backdrops.stillText` | Reply to this email or text us your pick as soon as you can, so we pack the right one. | Responde a este correo o envíanos un mensaje de texto con tu elección lo antes posible, para llevar el correcto. |
| `emails.backdrops.stillTextMany` | Your bundle includes {count} backdrops. Reply … your picks … the right ones. | Tu paquete incluye {count} fondos. Responde … con tus elecciones … para llevar los correctos. |
| `emails.backdrops.stillLine` / `stillLineMany` | We still need your (count) backdrop(s): reply or text us … ({list}). | Todavía nos falta(n) tu(s) fondo(s): responde o envíanos un mensaje de texto … ({list}). |

## Owner, Nov 24, 2026: prop ideas on /book (bundles with 2+ setups)

The bundle looks in Spanish (Arropadito, Nidito, Dulces Sueños, Abrazo en Familia) are the owner's own words, in
/admin → Pricing → each bundle → Looks (Spanish).

| Key | English | Spanish |
|---|---|---|
| `bookingRequest.details.props` | Prop ideas (optional) | Ideas para los accesorios (opcional) |
| `bookingRequest.details.propsHint` | A basket, a tiny bed, colors you love? Tell us, or paste a Pinterest link. | ¿Una canastita, una camita, colores que te encantan? Cuéntanos o pega un enlace de Pinterest. |
| `backdrops.names.darkGreen` (2 places) | Sage Green | Verde Salvia |

## Brief 05b, session 2 (Nov 22, 2026)

The pay link now takes the $50 first; the home, ages and backdrops come right after, on the same page. In
`holdText`, "hasta el {until}" keeps the "el" because {until} starts with the weekday ("lunes, 24 de noviembre…").

| Key | English | Spanish |
|---|---|---|
| `bookingFlow.depositReturn.holdTitle` | Your time is saved, {name}. | Guardamos tu horario, {name}. |
| `bookingFlow.depositReturn.holdText` | {bundle} · {date} at {time} · at your home. Total {total} (travel included). Pay the {deposit} deposit to book it. The rest is paid after your session. We're holding this time until {until} (Miami time). | {bundle} · {date} a las {time} · en tu casa. Total {total} (traslado incluido). Paga el depósito de {deposit} para reservar. El resto se paga después de tu sesión. Te guardamos este horario hasta el {until} (hora de Miami). |
| `bookingFlow.depositReturn.refund` | Refundable up to {hours} h before your session. Card payment on Stripe. | Te devolvemos el depósito si cancelas hasta {hours} h antes. Pago con tarjeta en Stripe. |
| `bookingFlow.depositReturn.payNow` | Pay {deposit} and book my session | Pagar {deposit} y reservar mi sesión |
| `bookingFlow.depositReturn.paidTitle` | You're booked! | ¡Tu sesión está reservada! |
| `bookingFlow.depositReturn.paidText` | Two quick things so we come ready: your home address and your baby's age (it tells us which outfits to bring). Backdrops can wait. | Dos cosas rápidas para llegar listos: tu dirección y la edad de tu bebé (así sabemos qué ropita llevar). Los fondos pueden esperar. |
| `bookingFlow.depositReturn.expiredText` | The deposit for {date} at {time} wasn't paid, so we released the time. You're welcome to pick a time again. | El depósito para el {date} a las {time} no fue pagado, así que liberamos el horario. Puedes elegir otra hora cuando quieras. |
| `emails.deposit.booked.preheader` | Pay the {deposit} deposit to book {date} at {time}. Then add your address, your baby's age and your backdrop. | Paga el depósito de {deposit} para reservar el {date} a las {time}. Luego agrega tu dirección, la edad de tu bebé y tu fondo. |
| `emails.deposit.booked.intro` | {bundle} on {date} at {time}, at your home. To book it, pay the {deposit} deposit. Then add your home address and your baby's age, and pick your backdrop. The rest is paid after your session. | {bundle} el {date} a las {time}, en tu casa. Para reservarla, paga el depósito de {deposit}. Luego agrega la dirección de tu casa y la edad de tu bebé, y elige tu fondo. El resto se paga después de tu sesión. |
| `emails.deposit.booked.smsBody` | Hi {name}! We saved {date} at {time} for your Tiny Humans session. Pay the {deposit} deposit to book it, then add your address, your baby's age and your backdrop here: {url} | ¡Hola {name}! Guardamos el {date} a las {time} para tu sesión de Tiny Humans. Paga el depósito de {deposit} para reservarla y luego agrega tu dirección, la edad de tu bebé y tu fondo aquí: {url} |
| `emails.addHome.title` | Two quick things so we come ready | Dos cosas rápidas para llegar listos |
| `emails.addHome.text` | Your home address and your baby's age (it tells us which outfits to bring). | Tu dirección y la edad de tu bebé (así sabemos qué ropita llevar). |
| `emails.addHome.button` | Add them now | Agregarlas ahora |
| `emails.addHome.textLine` | Two quick things so we come ready: your home address and your baby's age. Add them here: {url} | Dos cosas rápidas para llegar listos: tu dirección y la edad de tu bebé. Agrégalas aquí: {url} |
| `landing.price.travel` (Nov 23, Carlos: fits the ad page's first phone screen) | Free travel within {miles} miles of Miami Beach | Traslado gratis hasta {miles} millas de Miami Beach |

## Brief 05b, session 1 (Nov 21, 2026)

`{name}`, `{deposit}` and similar are filled in by the site. Keep them as they are.

| Key | English | Spanish |
|---|---|---|
| `bookingRequest.when.includes` | {bundle} includes: {features} | {bundle} incluye: {features} |
| `bookingRequest.when.rowPhotos` | {photos} photos | {photos} fotos |
| `bookingRequest.details.mobileHint` | We text you to confirm. Only about your session. | Te escribimos para confirmar. Solo sobre tu sesión. |
| `bookingRequest.details.emailHint` | For your confirmation. | Para tu confirmación. |
| `bookingRequest.details.zipHint` | So we can check travel. Free within {miles} miles of Miami Beach. | Para calcular el traslado. Gratis a menos de {miles} millas de Miami Beach. |
| `bookingRequest.details.zipHintPlain` | So we can check travel. | Para calcular el traslado. |
| `bookingRequest.details.send` | Request this time | Solicitar este horario |
| `bookingRequest.details.sendDue` | Request my spot | Solicitar mi lugar |
| `bookingRequest.details.under` | Nothing to pay now. After we confirm by text, a {deposit} deposit holds your date. Refundable up to {hours} h before. | No pagas nada ahora. Cuando te confirmemos por mensaje, un depósito de {deposit} aparta tu fecha. Te lo devolvemos si cancelas hasta {hours} h antes. |
| `bookingRequest.details.underDue` | Nothing to pay now. After we confirm by text, a {deposit} deposit saves your spot. If your session can't happen, you choose: get your {deposit} back or put it toward a session when baby is older. | No pagas nada ahora. Cuando te confirmemos por mensaje, un depósito de {deposit} guarda tu lugar. Si tu sesión no puede hacerse, tú eliges: te devolvemos los {deposit} o los usas para una sesión cuando tu bebé sea más grande. |
| `bookingRequest.details.errors.mobile` | Enter a 10-digit US mobile number, like 305 555 0100. | Escribe un celular de EE. UU. de 10 dígitos, por ejemplo 305 555 0100. |
| `bookingRequest.details.errors.email` | Check your email. It needs an @ and a dot, like ana@gmail.com. | Revisa tu correo. Necesita una @ y un punto, como ana@gmail.com. |
| `bookingRequest.details.errors.slotTaken` | Someone just booked that time. Pick another one. What you typed is saved. | Alguien acaba de tomar esa hora. Elige otra. Lo que escribiste se guardó. |
| `bookingRequest.details.errors.generic` | We couldn't send your request just now. Please try again, or text us at (786) 222-7194. Your answers are still here. | No pudimos enviar tu solicitud. Inténtalo de nuevo o escríbenos al (786) 222-7194. Tus respuestas siguen aquí. |
| `bookingRequest.sent.textYou` | Adrian or Alondra will text you at {mobile} to confirm {when}. We reply 8 a.m.–8 p.m., usually within minutes. We're holding this time for you for {hours} hours. | Adrian o Alondra te escribirán al {mobile} para confirmar {when}. Respondemos de 8 a. m. a 8 p. m., casi siempre en minutos. Te guardamos este horario por {hours} horas. |
| `bookingRequest.sent.next` | What happens next: | Qué sigue: |
| `bookingRequest.sent.steps.0` | We confirm by text (you'll get an email too). | Te confirmamos por mensaje (también te llega un correo). |
| `bookingRequest.sent.steps.1` | Pay the {deposit} deposit from our link to book it. | Pagas el depósito de {deposit} con nuestro enlace para reservar. |
| `bookingRequest.sent.steps.2` | We come to your home with lights, backdrops and wraps. | Llegamos a tu casa con luces, fondos y mantas. |
| `bookingRequest.sent.noText` | No text from us yet? | ¿Aún no te escribimos? |
| `bookingRequest.sent.question` | Text {phone}. | Escríbenos al {phone}. |
| `landing.hero.concepts.a.sub` | We bring the lights, backdrops and wraps to your home in Miami. You skip the car seat and the studio, and your baby sets the pace. You see your photos the next day. Not born yet? You can book with your due date. | Llevamos las luces, los fondos y las mantas a tu casa en Miami. Te ahorras la silla del carro y el estudio, y tu bebé marca el ritmo. Ves tus fotos al día siguiente. ¿Tu bebé aún no nace? También puedes reservar con tu fecha de parto. |
| `about.meta.description` | Meet Adrian and Alondra, the parents behind Tiny Humans: newborn photos at home in Miami. | Conoce a Adrian y Alondra, los padres detrás de Tiny Humans: fotos de recién nacidos en casa en Miami. |
| `bookingFlow.confirmation.title` | You're booked, {name}! | ¡Tu sesión está reservada, {name}! |
| `reschedulePage.doneTitle` | Your session is rescheduled | Tu sesión fue reprogramada |
| `extras.title` | {name}, add more photos | {name}, agrega más fotos |
| `review.title` | {name}, how was your session? | {name}, ¿cómo fue tu sesión? |

## Earlier sessions (keys only; the text is in messages/es.json)

es.json `landing`, home.hero, portfolioPage, home.portfolio.photoAlt, header.home, bundlesPage.section.due,
bookingRequest.when (twinsPerks, bundle, change), bookingRequest.link + texts.link, prep gender,
bookingFlow.errors.tripDay, Privacy step-counter sentence, pay.reserved, emails.reminder24.before + prepGuide 2–3,
extras, emails.extrasPaid + afterSession.extras*, Terms photos + Privacy Stripe line, depositReturn age*.
