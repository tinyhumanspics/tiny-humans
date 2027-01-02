# Spanish review (Adrian and Alondra)

Spanish copy shipped as a draft for a native speaker to check (AGENTS rule 7). Reply with changes per key; a session
updates messages/es.json and takes the key off this list. Sessions don't load this file; STATE.md points here.

## Owner, Dec 16, 2026: the photo release v5, the website and Instagram asked apart (lib/waiver/text.ts)

The family and Tiny Life releases say "pero sin mostrar nuestras caras". The Tiny Life "yes" lines say "fotos" (no videos) and end "Más abajo te preguntamos por tu película corta."

| Where | English | Spanish |
| --- | --- | --- |
| release: under the question | Our portfolio is our website and our Instagram, and you can say yes to one and not the other. Sharing your photos could help us reach more families and show them what a session at home is like. It would mean a lot to us! | Nuestro portafolio es nuestro sitio web y nuestro Instagram, y puedes decir que sí a uno y no al otro. Compartir tus fotos nos ayudaría a llegar a más familias y a mostrarles cómo es una sesión en casa. ¡Significaría mucho para nosotros! |
| release: website heading | On our website | En nuestro sitio web |
| release: website yes | Yes, on your website. Photos and videos from your session in the portfolio on our website, tinyhumans.photography. | Sí, en su sitio web. Fotos y videos de tu sesión en el portafolio de nuestro sitio web, tinyhumans.photography. |
| release: website no face | Yes, on your website, but without our baby's face. Only photos and videos where your baby's face can't be seen, like tiny hands, little feet or from behind. | Sí, en su sitio web, pero sin mostrar la cara de nuestro bebé. Solo fotos y videos donde no se le vea la cara a tu bebé, como sus manitas, sus piecitos o de espaldas. |
| release: website no | No, not on your website. We won't add them to our website. | No, en su sitio web no. No las agregaremos a nuestro sitio web. |
| release: Instagram heading | On Instagram, which we also use as our portfolio | En Instagram, que también usamos como portafolio |
| release: Instagram yes | Yes, on Instagram. Instagram and Facebook posts, Stories and Reels, with photos and videos from your session. Adri and Alo may also share them on their own Instagram. | Sí, en Instagram. Publicaciones, Stories y Reels de Instagram y Facebook, con fotos y videos de tu sesión. Adri y Alo también pueden compartirlas en su Instagram personal. |
| release: Instagram no face | Yes, on Instagram, but without our baby's face | Sí, en Instagram, pero sin mostrar la cara de nuestro bebé |
| release: Instagram no | No, not on Instagram. We won't post them on Instagram or Facebook. | No, en Instagram no. No las publicaremos en Instagram ni en Facebook. |
| release: fine print | If I chose not to show my baby's face on the website or on Instagram and Facebook, Tiny Humans only uses photos and videos there where it can't be seen. | Si elegí no mostrar la cara de mi bebé en el sitio web o en Instagram y Facebook, Tiny Humans solo usa ahí fotos y videos donde no se le vea. |

## Owner, Dec 15, 2026: extra looks ($75 with 5 photos) and photos the owner adds

| Key | English | Spanish |
|---|---|---|
| `bookingFlow.details.props.extraHint` | Want one more? Add another prop as an extra look: +{price}, with {photos} more photos. | ¿Quieres uno más? Agrega otro accesorio como estilo extra: +{price}, con {photos} fotos más. |
| `bookingFlow.details.props.extraAsk` / `extraWhat` | Add {name} as an extra look? / +{price}, with {photos} more photos. It's added to what you pay after your session. | ¿Agregar {name} como estilo extra? / +{price}, con {photos} fotos más. Se suma a lo que pagas después de tu sesión. |
| `bookingFlow.details.props.extraYes` / `extraSwap` / `extraCancel` | Yes, add it / No, use it instead of {name} / Cancel | Sí, agrégalo / No, úsalo en lugar de {name} / Cancelar |
| `bookingFlow.details.props.extraLine` | Extra looks: {count} · +{price}, with {photos} more photos | Estilos extra: {count} · +{price}, con {photos} fotos más |
| `extraLook(s)` / `addedPhoto(s)` (review labels, emails) | Extra look(s) / Extra photo(s) | Estilo(s) extra / Foto(s) extra |
| `deposit.stripe.extraLooks` / `extraPhotos` / `topupProduct` | Extra looks × {count} / Extra photos × {count} / Added to your session · {bundle} | Estilos extra × {count} / Fotos extra × {count} / Agregado a tu sesión · {bundle} |
| `bookingFlow.details.props.names.wrap` / `what.wrap` (Tiny Life looks the owner adds) | Cozy Wrap / swaddle | Arropadito / envueltito |

## Owner, Dec 15, 2026: one prop per look after Cozy Wrap (Prepare page, pay link, bundle looks)

| Key | English | Spanish |
|---|---|---|
| `bookingFlow.details.props.title` / `titleMany` | Your second look / Your looks 2 and 3 | Tu segundo estilo / Tus estilos 2 y 3 |
| `bookingFlow.details.props.pickOne` | Cozy Wrap, our signature pose, is always your first look. For your second look, pick one prop. | Arropadito, nuestra pose estrella, siempre es tu primer estilo. Para tu segundo estilo, elige un accesorio. |
| `bookingFlow.details.props.pickMany` | … For looks 2 and 3, pick two props, one per look. | … Para los estilos 2 y 3, elige dos accesorios, uno por estilo. |
| `bookingFlow.details.props.names` / `what` | Little Nest (basket), Swing Time (swing), Dreamland (tiny bed) | Nidito (canastita), Columpio Mágico (columpio), Dulces Sueños (camita) |
| `bookingFlow.depositReturn.stepLooks` | 2. Your looks and backdrops | 2. Tus estilos y fondos |
| `bookingRequest.details.props` / `propsHint` | Colors or ideas (optional) / … After you book, you'll pick one prop per look: basket, swing or tiny bed. | Colores o ideas (opcional) / … Después de reservar, eliges un accesorio por estilo: canastita, columpio o camita. |
| Bundle looks (/admin → Pricing, Spanish) | "our signature pose", "Look 2, pick one prop", "Looks 2 and 3, pick two props" | "nuestra pose estrella", "Estilo 2, elige un accesorio", "Estilos 2 y 3, elige dos accesorios" |

## Owner, Dec 14, 2026: the candid photos box on /book

| Key | English | Spanish |
|---|---|---|
| `bookingRequest.when.offer.title` | Want candid photos too? | ¿Quieres también fotos espontáneas? |
| `bookingRequest.when.offer.photos` | +{photos} candid photos | +{photos} fotos espontáneas |
| `bookingRequest.when.offer.movie` | A 20–30 second tiny movie of your day | Una película corta de 20 a 30 segundos de tu día |
| `bookingRequest.when.offer.time` | +{minutes} minutes with us | +{minutes} minutos con nosotros |
| `bookingRequest.when.offer.yes` | Yes, add it · +{price} | Sí, las quiero · +{price} |
| `bookingRequest.when.offer.line` | +{photos} candid photos, a tiny movie of your day, +{minutes} min · +{price} | +{photos} fotos espontáneas, una película corta de tu día, +{minutes} min · +{price} |
| `bookingRequest.when.offer.added` | ✓ Candid photos added | ✓ Fotos espontáneas agregadas |
| `bookingRequest.when.offer.remove` | Remove | Quitar |
| `bookingRequest.when.offer.later` | Want candid photos and a tiny movie too? You can add them when we set your day. | ¿Quieres también fotos espontáneas y una película corta? Puedes agregarlas cuando elijamos tu día. |
| `bookingRequest.when.filmName` | candid photos | fotos espontáneas |

## Owner, Dec 13, 2026: Baby photos and Candid photos on /portfolio

| Key | English | Spanish |
|---|---|---|
| `home.portfolio.parts.label` | Choose which photos to see | Elige qué fotos ver |
| `home.portfolio.parts.baby` / `candid` | Baby photos / Candid photos | Fotos de bebés / Fotos espontáneas |

## Owner, Dec 13, 2026: the portfolio question asked once more in the gallery, after they send their picks

| Key | English | Spanish |
|---|---|---|
| `gallery.askH` | One more thing, now that you've seen your photos | Una cosa más, ahora que ya viste tus fotos |
| `gallery.askP` | Would you let us add some of them to our portfolio? It helps other parents find us, and it would mean a lot to us. You can also say yes without showing any faces. | ¿Nos dejas agregar algunas a nuestro portafolio? Así nos encuentran más papás, y significaría mucho para nosotros. También puedes decir que sí sin que se vea ninguna cara. |
| `gallery.askNote` | It's a short form to sign. Your gallery is the same either way. | Es un formulario corto para firmar. Tu galería es la misma en cualquier caso. |
| `gallery.askYes` / `askNo` | Yes, open the form / No, thanks | Sí, abrir el formulario / No, gracias |
| `gallery.askKept` | No problem! Your photos stay private. | ¡Sin problema! Tus fotos siguen privadas. |
| `waiverPage.resign.back` | Back to your photos | Volver a tus fotos |

## Owner, Dec 13, 2026: choosing photos at the limit, buying extra ones

| Key | English | Spanish |
|---|---|---|
| `gallery.over` | You can choose up to {l}. Unpick {n} before you send. | Puedes elegir hasta {l}. Quita {n} antes de enviar. |
| `gallery.full` | You've chosen all {l}. Unpick one to swap it. | Ya elegiste las {l}. Quita una para cambiarla. |
| `gallery.capH` | You've chosen all {l} | Ya elegiste las {l} |
| `gallery.capP` | You can't choose more than {l}. To swap one, unpick it first. Want more? Buy extra photos, then come back and choose them. Your picks stay saved. | No puedes elegir más de {l}. Para cambiar una, quítala primero. ¿Quieres más? Compra fotos extra y vuelve para elegirlas. Las que ya elegiste quedan guardadas. |
| `gallery.capBuy` | Buy extra photos | Comprar fotos extra |
| `gallery.capNo` | Not now | Ahora no |
| `extras.chooseNow` | One more step: go back to your gallery and choose your extra photos. | Falta un paso: vuelve a tu galería y elige tus fotos extra. |
| `extras.toGallery` | Back to my gallery | Volver a mi galería |

## Owner, Dec 13, 2026: the photo release v4 (lib/waiver/text.ts; the family and Tiny Life ones say "nuestras caras")

| Where | English | Spanish |
|---|---|---|
| release: intro | Thank you for having us in your home! Our portfolio is how other parents get to know our work, and we're still growing it. Letting us add your photos would help us so much, and we'd truly appreciate it. It's your choice, and your gallery is the same either way. | ¡Gracias por recibirnos en tu casa! Otros padres conocen nuestro trabajo por nuestro portafolio, y todavía lo estamos haciendo crecer. Si nos dejas agregar tus fotos, nos ayudas muchísimo y te lo agradecemos de corazón. Tú decides, y tu galería es la misma en cualquier caso. |
| release: the question | May we add your photos to our portfolio? | ¿Podemos agregar tus fotos a nuestro portafolio? |
| release: under the question | This could help us reach more families and show them what a session at home is like. It would mean a lot to us! | Esto nos ayudaría a llegar a más familias y a mostrarles cómo es una sesión en casa. ¡Significaría mucho para nosotros! |
| release: yes | Yes, add our photos to the portfolio. Includes our website, and Instagram and Facebook posts, Stories and Reels, with photos and videos from your session. Adri and Alo may also share them on their own Instagram. | Sí, agreguen nuestras fotos al portafolio. Incluye nuestro sitio web y publicaciones, Stories y Reels de Instagram y Facebook, con fotos y videos de tu sesión. Adri y Alo también pueden compartirlas en su Instagram personal. |
| release: no face | Yes, but without our baby's face. Only photos and videos where your baby's face can't be seen, like tiny hands, little feet or from behind. In the same places. | Sí, pero sin mostrar la cara de nuestro bebé. Solo fotos y videos donde no se le vea la cara a tu bebé, como sus manitas, sus piecitos o de espaldas. En los mismos lugares. |
| release: private | No, keep our photos private. We won't use them in our portfolio, on social media or in ads. | No, mantengan nuestras fotos privadas. No las usaremos en nuestro portafolio, en redes sociales ni en anuncios. |
| release: the rest | Are these OK too? · Behind-the-scenes videos from your session · Ads for Tiny Humans on Instagram and Facebook, only with what you said Yes to above | ¿Esto también está bien? · Videos detrás de cámaras de tu sesión · Anuncios de Tiny Humans en Instagram y Facebook, solo con lo que aceptaste arriba |
| release: fine print, new sentence | If I chose not to show my baby's face, Tiny Humans only uses photos and videos where it can't be seen. | Si elegí no mostrar la cara de mi bebé, Tiny Humans solo usa fotos y videos donde no se le vea. |
| Privacy + Terms: the release sentence | where you choose if we may add them to our portfolio (our website and our social media), with or without your baby's face, and answer Yes or No about our ads and behind-the-scenes photos and videos | donde eliges si podemos agregarlas a nuestro portafolio (nuestro sitio web y nuestras redes sociales), mostrando o no la cara de tu bebé, y respondes Sí o No sobre nuestros anuncios y las fotos y videos detrás de cámaras |

## Owner, Dec 13, 2026: the Tiny Life at Home reminders (what to wear, ready when we arrive)

| Key | English | Spanish |
|---|---|---|
| `emails.lifestyle.reminder72Preheader` | What to wear, what we bring, and an easy way to change the time if you need to. | Qué ponerse, qué llevamos nosotros y una forma sencilla de cambiar el horario si lo necesitas. |
| `emails.lifestyle.reminder72Intro` | Your session is almost here. We come to your home to photograph and film your family, just as you are. Here's how to get ready. | Tu sesión ya casi está aquí. Vamos a tu casa a hacer las fotos y el video de tu familia, tal como son. Así pueden prepararse. |
| `emails.lifestyle.reminderIntro` | Your session starts {day} at {time}. We bring the lights and cameras, and we take our time with your photos and your tiny movie. | Tu sesión empieza {day} a las {time}. Llevamos las luces y las cámaras, y nos tomamos nuestro tiempo con tus fotos y tu película corta. |
| `emails.lifestyle.ready.title` | How to get ready | Cómo prepararse |
| `emails.lifestyle.ready.readyTitle` | Be ready when we get there | Todos listos cuando lleguemos |
| `emails.lifestyle.ready.ready` | Please have everyone dressed, with hair and makeup done, by the time we arrive. That way we start right away and have plenty of time for your photos and your tiny movie. | Por favor, que todos estén vestidos, con el pelo y el maquillaje listos, cuando lleguemos. Así empezamos enseguida y tenemos tiempo de sobra para tus fotos y tu película corta. |
| `emails.lifestyle.ready.wearTitle` | What to wear | Qué ponerse |
| `emails.lifestyle.ready.wear.0` | Family: please wear your own clothes. We only bring outfits for baby. Soft, solid colors (no logos or busy patterns) look best. | La familia: usen su propia ropa. Solo llevamos ropita para el bebé. Los colores suaves y lisos (sin logotipos ni estampados llamativos) quedan mejor. |
| `emails.lifestyle.ready.wear.1` | Baby: we bring a selection of outfits you can use if you'd like, or dress baby in something of your own. | El bebé: llevamos una selección de ropita que puedes usar si quieres, o ponle algo suyo. |
| `emails.lifestyle.ready.bringTitle` | What we bring | Lo que llevamos nosotros |
| `emails.lifestyle.ready.bring` | The lights, the cameras and everything else we need for your photos and your tiny movie. You don't have to set anything up. | Las luces, las cámaras y todo lo que hace falta para tus fotos y tu película corta. No tienes que montar nada. |
| `emails.lifestyle.arrive.0` | We arrive a few minutes early to set up our lights and cameras, and we wash our hands before we start. Your session time stays the same. | Llegamos unos minutos antes para preparar las luces y las cámaras, y nos lavamos las manos antes de empezar. La hora de tu sesión no cambia. |
| `emails.lifestyle.arrive.1` | Then we follow your family at home, with no backdrops and no posing. We take our time, so just enjoy being together. | Luego acompañamos a tu familia en casa, sin fondos y sin poses. Vamos sin prisa, así que solo disfruten su tiempo juntos. |
| `emails.lifestyle.arrive.2` | If baby needs to eat, a diaper change or a cuddle, we pause anytime. | Si el bebé necesita comer, un cambio de pañal o un mimo, hacemos una pausa cuando haga falta. |

## Owner, Dec 12, 2026: the finished video in the client gallery (Photos | Video)

| Key | English | Spanish |
|---|---|---|
| `gallery.photos` | Photos | Fotos |
| `gallery.video` | Video | Video |
| `gallery.play` | Play the video | Ver el video |
| `gallery.videoFail` | The video didn't load. Please try again. | El video no cargó. Inténtalo de nuevo. |
| `gallery.videoWait` | Your video opens as soon as your balance is paid. | Tu video se abre en cuanto pagues tu saldo. |
| `gallery.dlVideo` | Download the video | Descargar el video |
| `gallery.dlVideoP` | Save the video to my phone | Guardar el video en mi teléfono |
| `gallery.dlAllV` | Download all photos | Descargar todas las fotos |
| `gallery.dlAllVP` | Save all photos to my phone | Guardar todas las fotos en mi teléfono |
| `gallery.saveVideoP` | Your phone's share menu opens: tap Save Video and it goes into your Photos app. | Se abre el menú de compartir de tu teléfono: toca Guardar video y va a tu app de Fotos. |
| `gallery.saveVideoPrep` | Getting your video ready… | Preparando tu video… |
| `gallery.saveVideo` | Save the video | Guardar el video |
| `gallery.subFinalV` | Your edited photos and your video are ready. Download them and share with family. | Tus fotos editadas y tu video ya están listos. Descárgalos y compártelos con la familia. |
| `gallery.shPV` | Grandparents and family can see the final photos and your video with this link. They can't download, and the link stops working when the gallery closes. | Los abuelos y la familia pueden ver las fotos finales y tu video con este enlace. No pueden descargarlos y el enlace deja de funcionar cuando cierra la galería. |

## Owner, Dec 4, 2026: client gallery (brief 09, session 4): the closed gallery, the review card, "closes in 7 days", the Terms promise

| Key | English | Spanish |
|---|---|---|
| `gallery.subClosed` | This gallery is closed. | Esta galería está cerrada. |
| `gallery.closedH` | This gallery is closed | Esta galería está cerrada |
| `gallery.closedP` | It closed on {date}. Need a photo? Write to us at {email}. | Cerró el {date}. ¿Necesitas una foto? Escríbenos a {email}. |
| `gallery.rvH` | Loved your session? | ¿Te encantó la sesión? |
| `gallery.rvP` | A short review helps other new parents find us. It means the world to our little family. | Una reseña corta ayuda a otros papás a encontrarnos. Para nuestra familia vale muchísimo. |
| `gallery.rvB` | Leave a review | Dejar una reseña |
| `gallery.rvDoneH` | Thank you for your review! | ¡Gracias por tu reseña! |
| `gallery.rvDoneP` | It means the world to our little family. You can change it any time. | Para nuestra familia vale muchísimo. Puedes cambiarla cuando quieras. |
| `gallery.rvDoneB` | Edit my review | Editar mi reseña |
| `emails.galleryClosing.subject` | Your Tiny Humans gallery closes in 7 days | Tu galería de Tiny Humans cierra en 7 días |
| `emails.galleryClosing.preheader / body` | Your gallery closes on {date}. Download your photos before then. | Tu galería cierra el {date}. Descarga tus fotos antes de esa fecha. |
| `emails.galleryClosing.eyebrow` | 7 days left | Quedan 7 días |
| `emails.galleryClosing.title` | Save your photos, {name} | Guarda tus fotos, {name} |
| `emails.galleryClosing.button` | Open your gallery | Ver tu galería |
| `legal.terms (Your photos)` | Not in love with an edit? Tell us within 7 days of delivery and we'll re-edit it for free. | ¿Alguna edición no te encanta? Dinos en los 7 días después de la entrega y la volvemos a editar gratis. |

## Owner, Dec 4, 2026: client gallery (brief 09, session 3): the delivered gallery, Share with family, the family link page, the "extra photos are ready" email

| Key | English | Spanish |
|---|---|---|
| `gallery.subFinal` | Your edited photos are ready. Download them and share with family. | Tus fotos editadas ya están listas. Descárgalas y compártelas con la familia. |
| `gallery.metaFinal` | {n} edited photos | {n} fotos editadas |
| `gallery.finalH` | Your photos are ready | Tus fotos están listas |
| `gallery.noteFrom` | Adrian & Alondra | Adrian y Alondra |
| `gallery.openTil` | Your gallery is open until {date}. Download your copies before then. | Tu galería está abierta hasta el {date}. Descarga tus fotos antes de esa fecha. |
| `gallery.promise` | Not in love with an edit? Tell us within 7 days of delivery and we'll re-edit it for free. | ¿Alguna edición no te encanta? Dinos en los 7 días después de la entrega y la volvemos a editar gratis. |
| `gallery.payH` | Your photos are here | Tus fotos ya están aquí |
| `gallery.payP` | Look through them now. Downloads unlock as soon as your balance is paid. | Míralas ahora. Las descargas se activan en cuanto pagues tu saldo. |
| `gallery.payB` | Pay my balance | Pagar mi saldo |
| `gallery.tLock` | Downloads unlock once your balance is paid. | Las descargas se activan cuando pagues tu saldo. |
| `gallery.pendP` | Your {n} extra photos are being edited. They show up here within {h} hours. | Estamos editando tus {n} fotos extra. Aparecen aquí dentro de {h} horas. |
| `gallery.pendPOne` | Your extra photo is being edited. It shows up here within {h} hours. | Estamos editando tu foto extra. Aparece aquí dentro de {h} horas. |
| `gallery.select` | Select | Elegir |
| `gallery.done` | Done | Listo |
| `gallery.picked` | {n} selected | {n} elegidas |
| `gallery.noSel` | Tap photos to select them first. | Primero toca las fotos para elegirlas. |
| `gallery.favorite` | Favorite | Favorita |
| `gallery.favorites` | Favorites | Favoritas |
| `gallery.noFavH` | Nothing here yet | Aquí no hay nada todavía |
| `gallery.noFav` | Tap the heart on any photo and it shows up here. | Toca el corazón en cualquier foto y aparecerá aquí. |
| `gallery.dlAll` | Download all | Descargar todas |
| `gallery.dlSel` | Download selected | Descargar elegidas |
| `gallery.dlOne` | Download | Descargar |
| `gallery.dlAllP` | Save all to my phone | Guardar todas en mi teléfono |
| `gallery.dlSelP` | Save to my phone | Guardar en mi teléfono |
| `gallery.dlOneP` | Save to my phone | Guardar en mi teléfono |
| `gallery.zipping` | Getting your download ready… | Preparando tu descarga… |
| `gallery.zipName` | Tiny Humans photos | Fotos de Tiny Humans |
| `gallery.dlStarted` | Your download started. | Tu descarga empezó. |
| `gallery.dlFail` | The download didn't work. Please try again. | La descarga no funcionó. Inténtalo de nuevo. |
| `gallery.saveH` | Save to your phone | Guardar en tu teléfono |
| `gallery.saveP` | Your phone's share menu opens: tap Save and they go into your Photos app. | Se abre el menú de compartir de tu teléfono: toca Guardar y van a tu app de Fotos. |
| `gallery.savePrep` | Getting photos {a}–{b} ready… | Preparando las fotos {a}–{b}… |
| `gallery.saveBtn` | Save photos {a}–{b} | Guardar las fotos {a}–{b} |
| `gallery.saveBtnOne` | Save this photo | Guardar esta foto |
| `gallery.saveDone` | Done. Check your Photos app. | Listo. Revisa tu app de Fotos. |
| `gallery.share` | Share with family | Compartir con la familia |
| `gallery.shH` | Share with family | Compartir con la familia |
| `gallery.shP` | Grandparents and family can see the final photos with this link. They can't download, and the link stops working when the gallery closes. | Los abuelos y la familia pueden ver las fotos finales con este enlace. No pueden descargarlas y el enlace deja de funcionar cuando cierra la galería. |
| `gallery.copy` | Copy | Copiar |
| `gallery.copied` | Link copied. | Enlace copiado. |
| `gallery.makeLink` | Make a link | Crear un enlace |
| `gallery.newLink` | Make a new link | Crear un enlace nuevo |
| `gallery.offLink` | Turn the link off | Desactivar el enlace |
| `gallery.linkNew` | New link made. The old one stopped working. | Enlace nuevo listo. El anterior dejó de funcionar. |
| `gallery.linkMade` | Link made. Copy it and send it to your family. | Enlace listo. Cópialo y envíaselo a tu familia. |
| `gallery.linkOff` | The link is off. Make a new one any time. | El enlace está desactivado. Puedes crear uno nuevo cuando quieras. |
| `gallery.linkIsOff` | The link is off. | El enlace está desactivado. |
| `gallery.closeDlg` | Close | Cerrar |
| `familyLink.metaTitle` | Family photos | Fotos de la familia |
| `familyLink.title` | Baby {name}'s photos | Las fotos del bebé {name} |
| `familyLink.titleNoName` | Family photos | Fotos de la familia |
| `familyLink.sub` | The {family} family shared these photos with you. View only. | La familia {family} compartió estas fotos contigo. Solo para ver. |
| `familyLink.subNoName` | These photos were shared with you. View only. | Compartieron estas fotos contigo. Solo para ver. |
| `familyLink.meta` | {n} photos · open until {date} | {n} fotos · abierta hasta el {date} |
| `familyLink.wait` | These photos aren't ready yet. Check back soon. | Estas fotos todavía no están listas. Vuelve pronto. |
| `familyLink.closed` | This link stopped working because the gallery closed. | Este enlace dejó de funcionar porque la galería cerró. |
| `familyLink.off` | This link was turned off by the family. | La familia desactivó este enlace. |
| `familyLink.all` | All | Todas |
| `emails.extrasReady.subject` | Your extra photos are ready, {name}! | ¡Tus fotos extra están listas, {name}! |
| `emails.extrasReady.preheader` | We added them to your gallery. | Las agregamos a tu galería. |
| `emails.extrasReady.eyebrow` | Your gallery | Tu galería |
| `emails.extrasReady.title` | Your extra photos are here, {name} | Ya están tus fotos extra, {name} |
| `emails.extrasReady.intro` | We added your extra edited photos to your gallery. Take a look! | Agregamos tus fotos extra editadas a tu galería. ¡Échales un vistazo! |
| `emails.extrasReady.button` | View your gallery | Ver tu galería |
| `emails.extrasReady.buttonText` | View your gallery: {url} | Ver tu galería: {url} |

## Owner, Dec 3, 2026: client gallery (brief 09, session 2): the gallery page, the sign-in code email, the sneak peek email line

| Key | English | Spanish |
|---|---|---|
| `gallery.metaTitle` | Your photos | Tus fotos |
| `gallery.h1` | Your baby's photos are waiting | Las fotos de tu bebé te esperan |
| `gallery.sub` | Type the email you booked with. We'll send you a 6-digit code, no password to remember. | Escribe el correo con el que reservaste. Te enviamos un código de 6 números, sin contraseñas. |
| `gallery.sign` | Open your gallery | Abre tu galería |
| `gallery.email` | Email | Correo |
| `gallery.send` | Send my code | Envíame el código |
| `gallery.sending` | Sending… | Enviando… |
| `gallery.priv` | Only you and the people you share with can see your photos. | Solo tú y las personas con quienes compartas pueden ver tus fotos. |
| `gallery.check` | Check your email | Revisa tu correo |
| `gallery.sent` | If this email has a gallery, we sent a code to | Si este correo tiene una galería, enviamos un código a |
| `gallery.code` | 6-digit code | Código de 6 números |
| `gallery.digit` | Digit {n} | Número {n} |
| `gallery.open` | Open my photos | Ver mis fotos |
| `gallery.opening` | Opening… | Abriendo… |
| `gallery.wrong` | Use a different email | Usar otro correo |
| `gallery.resend` | Send a new code | Enviar otro código |
| `gallery.resent` | New code sent. | Código nuevo enviado. |
| `gallery.badEmail` | Please check the email address. | Revisa el correo, por favor. |
| `gallery.badCode` | That code doesn't match. {n} tries left. | Ese código no coincide. Te quedan {n} intentos. |
| `gallery.badCodeOne` | That code doesn't match. 1 try left. | Ese código no coincide. Te queda 1 intento. |
| `gallery.expired` | That code expired. Ask for a new one. | Ese código venció. Pide uno nuevo. |
| `gallery.locked` | Too many tries. Wait 10 minutes, then ask for a new code. | Demasiados intentos. Espera 10 minutos y pide un código nuevo. |
| `gallery.slowDown` | Too many tries from here. Please wait a few minutes. | Demasiados intentos desde aquí. Espera unos minutos, por favor. |
| `gallery.unavailable` | The gallery isn't open right now. Text us at {phone}. | La galería no está abierta en este momento. Escríbenos al {phone}. |
| `gallery.generic` | Something went wrong. Please try again. | Algo salió mal. Inténtalo de nuevo. |
| `gallery.loading` | Opening your photos… | Abriendo tus fotos… |
| `gallery.chooseTitle` | Your galleries | Tus galerías |
| `gallery.galleryOf` | Baby {name} · {date} | Bebé {name} · {date} |
| `gallery.galleryOfFamily` | Your session · {date} | Tu sesión · {date} |
| `gallery.welcome` | Welcome, {name} | Bienvenidos, {name} |
| `gallery.welcomeFamily` | Welcome, {name} family | Bienvenidos, familia {name} |
| `gallery.date` | Session · {date} | Sesión · {date} |
| `gallery.steps` | 1 · Choose your photos / 2 · We edit them / 3 · Final photos | 1 · Elige tus fotos / 2 · Las editamos / 3 · Fotos finales |
| `gallery.subPeek` | Here's your sneak peek. Choose your favorite {n} and we'll edit them for you. | Este es el adelanto de tu sesión. Elige tus {n} favoritas y nosotros las editamos. |
| `gallery.subEdit` | Thank you! We got your picks and we're editing them now. | ¡Gracias! Ya recibimos tus fotos y las estamos editando. |
| `gallery.subFull` | You have your full gallery. We're editing every photo for you. | Tienes tu galería completa. Estamos editando todas tus fotos. |
| `gallery.subMore` | You added extra photos. Choose them from your sneak peek. The photos you already sent stay as they are. | Agregaste fotos extra. Elígelas de tu adelanto. Las fotos que ya enviaste se quedan igual. |
| `gallery.metaPeek` | {n} photos in your sneak peek | {n} fotos en tu adelanto |
| `gallery.counter` | {n} of {l} chosen | {n} de {l} elegidas |
| `gallery.sendPicks` | Send my picks | Enviar mis fotos |
| `gallery.sendMore` | Send my {n} extra picks | Enviar mis {n} fotos extra |
| `gallery.sendMoreOne` | Send my extra pick | Enviar mi foto extra |
| `gallery.all` | All | Todas |
| `gallery.mine` | My picks | Mis elegidas |
| `gallery.choose` | Choose | Elegir |
| `gallery.sentTag` | Sent | Enviada |
| `gallery.chosenTag` | Chosen | Elegida |
| `gallery.back` | All photos | Todas las fotos |
| `gallery.openPhoto` | Open photo {n} | Abrir la foto {n} |
| `gallery.notEdited` | Sneak peek · not edited yet | Adelanto · todavía sin editar |
| `gallery.full` | You've chosen all {l}. Unpick one to swap it, or add extra photos when you send. | Ya elegiste las {l}. Quita una para cambiarla, o agrega fotos extra al enviar. |
| `gallery.lockedPick` | You already sent this one. | Esta ya la enviaste. |
| `gallery.noPickH` | Nothing here yet | Aquí no hay nada todavía |
| `gallery.noPick` | Tap Choose on any photo and it shows up here. | Toca Elegir en cualquier foto y aparecerá aquí. |
| `gallery.noPhotos` | Your sneak peek photos will show up here very soon. | Las fotos de tu adelanto aparecerán aquí muy pronto. |
| `gallery.cfH` | Send your picks? | ¿Enviar tus fotos? |
| `gallery.cfAll` | You chose {n} photos. Once you send them we start editing, and you can't change them after that. | Elegiste {n} fotos. Cuando las envíes empezamos a editarlas y ya no se pueden cambiar. |
| `gallery.cfLess` | You chose {n} of {l}. You can still choose {m} more. Send anyway? | Elegiste {n} de {l}. Todavía puedes elegir {m} más. ¿Enviar de todos modos? |
| `gallery.cfMore` | You chose {n} extra photos. Once you send them we start editing, and you can't change them after that. | Elegiste {n} fotos extra. Cuando las envíes empezamos a editarlas y ya no se pueden cambiar. |
| `gallery.cfMoreOne` | You chose 1 extra photo. Once you send it we start editing, and you can't change it after that. | Elegiste 1 foto extra. Cuando la envíes empezamos a editarla y ya no se puede cambiar. |
| `gallery.cfNone` | Choose at least one photo first. | Primero elige al menos una foto. |
| `gallery.cfYes` | Yes, send them | Sí, enviarlas |
| `gallery.cfNo` | Keep choosing | Seguir eligiendo |
| `gallery.tSent` | Picks sent. Adrian gets an email with your list. | Fotos enviadas. Adrian recibe un correo con tu lista. |
| `gallery.tSentMore` | Extra picks sent. Adrian gets an email with them. | Fotos extra enviadas. Adrian recibe un correo con ellas. |
| `gallery.editH` | We're editing your photos | Estamos editando tus fotos |
| `gallery.editP` | Your edited photos will be ready in 3 to 5 days. We'll email you as soon as they're here. These are the photos you chose: | Tus fotos editadas estarán listas en 3 a 5 días. Te avisamos por correo apenas estén. Estas son las fotos que elegiste: |
| `gallery.fullH` | You have your full gallery | Tienes tu galería completa |
| `gallery.fullP` | We're editing all {n} photos, so there's nothing to choose. We'll email you as soon as they're ready. | Estamos editando las {n} fotos, así que no tienes que elegir. Te avisamos por correo apenas estén listas. |
| `gallery.moreH` | You can choose {n} more photos | Puedes elegir {n} fotos más |
| `gallery.moreHOne` | You can choose 1 more photo | Puedes elegir 1 foto más |
| `gallery.moreB` | Choose my extra photos | Elegir mis fotos extra |
| `gallery.readyH` | Your photos are almost here | Tus fotos ya casi están |
| `gallery.readyP` | We're putting the finishing touches on your gallery. We'll email you as soon as it's ready. | Estamos dando los últimos toques a tu galería. Te avisamos por correo apenas esté lista. |
| `gallery.out` | Sign out | Salir |
| `gallery.prev` | Previous photo | Foto anterior |
| `gallery.next` | Next photo | Foto siguiente |
| `emails.galleryCode.subject` | Your Tiny Humans code: {code} | Tu código de Tiny Humans: {code} |
| `emails.galleryCode.preheader` | It works for 10 minutes. | Funciona por 10 minutos. |
| `emails.galleryCode.eyebrow` | Your photos | Tus fotos |
| `emails.galleryCode.title` | Here's your code, {name} | Aquí está tu código, {name} |
| `emails.galleryCode.intro` | Type it on the gallery page to open {baby}'s photos. | Escríbelo en la página de la galería para ver las fotos de {baby}. |
| `emails.galleryCode.baby` | Baby {name} | bebé {name} |
| `emails.galleryCode.yourBaby` | your baby | tu bebé |
| `emails.galleryCode.expires` | It works for 10 minutes. | Funciona por 10 minutos. |
| `emails.galleryCode.notYou` | Didn't ask for a code? You can ignore this email. Nobody can open your photos without it. | ¿No pediste un código? Puedes ignorar este correo. Nadie puede abrir tus fotos sin él. |
| `emails.afterSession.pick[1]` | Tap the heart on your {count} favorite photos. | Toca el corazón en tus {count} fotos favoritas. |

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
| `emails.confirmation.filmNext` | Your 20–30 second tiny movie arrives within 5 days of your session, in a download link we email you. | Tu película corta de 20 a 30 segundos llega dentro de los 5 días después de tu sesión, en un enlace de descarga que te enviamos por correo. |
| `emails.common.filmAddon` | Tiny Life at Home moments | Momentos Tiny Life at Home |
| `deposit.stripe.filmAddon` | Tiny Life at Home moments | Momentos Tiny Life at Home |
| `emails.lifestyle.next.0` | On the day, we follow your family at home, with no backdrops and no posing. You just enjoy your time together. | Ese día acompañamos a tu familia en casa, sin fondos y sin poses. Ustedes solo disfrutan su tiempo juntos. |
| `emails.lifestyle.next.1` | At the end of your session, you choose what we may share, if anything. Nothing is posted without your OK. | Al final de tu sesión, eliges qué podemos compartir, si es que quieres. No publicamos nada sin tu permiso. |
| `emails.lifestyle.next.2` | Within 5 days of your session, you get your {count} candid photos and your tiny movie in a download link we email you. | Dentro de los 5 días después de tu sesión recibes tus {count} fotos espontáneas y tu película corta en un enlace de descarga que te enviamos por correo. |
| `emails.lifestyle.nextPaidLast` | The rest is paid after your session, by card, with a secure link we email you. | El resto se paga después de tu sesión, con tarjeta, con un enlace seguro que te enviamos por correo. |
| `emails.lifestyle.arrive.3` | Before we leave, we'll ask you to sign our short photo and video release on our iPad. On it, you choose where we may share your photos and your tiny movie, if anywhere. Nothing is posted without your OK. | Antes de irnos, te pediremos que firmes en nuestro iPad una breve autorización de fotos y video, donde eliges dónde podemos compartir tus fotos y tu película corta, si es que quieres. No publicamos nada sin tu permiso. |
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
| `bookingFlow.calendar.failed` | We couldn't load our open days just now. Please try again, or text us at {phone}. | No pudimos cargar los días disponibles. Inténtalo de nuevo o escríbenos al {phone}. |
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
Dec 15: emails.rawReady; gallery.orig*, gallery.*NoDl (RAW downloads, view-only gallery).
Dec 17: emails.reviewAsk + reviewReminder, gallery.rv* (rvP, rvEdit*, rvStar*), pay.review (review asks).
Dec 17: bookingRequest.when.rowMovie ("+ una película corta"); add-on movie now 20 a 30 segundos.
Dec 17: best age now 5–14 days ("de 5 a 14 días de nacido"): bookingRequest.when.hereHelp, notBornHelp, sent.textYouDue, landing.hero.concepts.b.sub, landing.faq.items.1.a; bookingRequest.when.offerPrice ("antes {regular}, ahora {price}").
Dec 17: gallery.notePreset + notePresetReviewed (the note written for the family on top of the finished gallery).
Dec 17: emails.galleryLink.smsBody (the text with their gallery link, from Text gallery link on their card).
Dec 18: gallery.subMore ("Elige tus fotos nuevas de tu adelanto…", when they can choose more after delivery).
Dec 19: emails.galleryLink.reopenChange, reopenMore, reopenMoreOne, reopenPay (the texts from Reopen sneak peek).
Dec 19: bookingFlow.details.baby.ageOptions and emails ages (new baby ages: Recién nacido (1–2 semanas), 2–4 semanas, 4–6 semanas, 6–8 semanas, 2–3 meses).
Dec 19: emails.galleryLink.withReview ("Text gallery and review": the gallery text and the review ask in one message).
Dec 20: emails.galleryLink.rawReady, extrasReady (the texts after Send → RAW files or extra photos, with "Text too").
Dec 20: bookingFlow.depositReturn.familyName ("El apellido de tu familia"), howMany; bookingRequest.when.offer.line, later; emails.common.filmAddon, deposit.stripe.filmAddon ("Fotos espontáneas"); landing.offer.lifestyle; emails.lifestyle (no tiny movie).
Dec 20: emails.lifestyle.arrive[3] (the release line, no tiny movie); the Tiny Life release v5 in lib/waiver/text.ts is the family release's Spanish with its own title and intro (no movie question).
Dec 20: gallery.bw ("B/N"), bwLabel, bwBig, bwHint, bwCount, bwCountOver, bwAskH, bwAskP, bwAskYes, bwAskNo, cfBw (black and white picks: the first 3 free, then $5 each, added to the balance); bwPhoto, bwPhotos in bookingFlow.review.labels and emails.common; deposit.stripe.bwPhotos.
Dec 20: gallery.bwAskP (now asked once), bwCountOverPay, bwAskPPay, cfBwPay, cfYesPay ("Enviar y pagar {total}": black and white paid right after they send, when they already paid in full); wantMore ("¿Quieres más fotos?", the button to their extras page).
Dec 25: bundlesPage.codeOn ("Ya tienes {off} de descuento: {code}"), codeGone ("{code} era para las primeras {n} familias y ya no quedan cupos."), card.firstFamilies ("Solo para las primeras {n} familias"); bookingRequest.code ("¿Tienes un código?", "{code} aplicado: {off} de descuento", "Quitar", onlyFor, the errors when a code is wrong, expired or used up, and sendAgain).
Dec 26: gallery.paySeeH ("Paga tu saldo para ver tus fotos en grande"), paySendH, paySaveH, payFirstP, payFirstPFull, payFirstB (the pop-up while their balance isn't paid); pay.gallery.text, button ("Abrir mis fotos"); emails.afterSession.payFirst.
Dec 26: gallery.bwHintOne, bwAskHOne, bwAskPOne, bwAskPPayOne (black and white: the first one free, then $5 each).
Dec 27: gallery.twoLine, twoMine, cfTwo (two parents who share one list); splitLine, splitNow, splitSent, splitTheirs ("La eligió {name}"), splitSay, cfSplit, waitSub, waitH, waitP (two parents who split the photos); payTwoH, payTwoP, payTwoPFull, payTwoBar, payTwoBarNoDl, payTwoB (either parent can pay the balance); gallery.sub (now also "o al que te enviamos la galería").
Dec 27: emails.afterSession.twoTogether, twoSplit, secondTitle, secondSignIn, secondPay (the second parent's emails).
Dec 27: emails.reviewAsk.smsOk (the text that asks a family if their review can go on the website).
Dec 27: gallery.bwHint, bwHintOne (now "también en blanco y negro"), bwBoth ("Aquí las fotos se quedan a color…"), bwAskNo ("Solo a color").
Jan 1: release v6 in lib/waiver/text.ts (`ES`, `FAMILY_ES`): uses.bts ("Videos detrás de cámaras de tu sesión, como nuestros montajes y cómo envolvemos a tu bebé…"), videos.yes/faceless ("Sí, pueden salir las caras" / "Sí, pero sin caras"), and the fine print's new line about them.
