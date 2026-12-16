import { site } from "@/config/site";

/**
 * The photo and video release parents sign on the iPad (owner, Nov 9; wording from docs/shoots/shoots-template.html).
 *
 * DRAFT: before real families sign it, the owner has it reviewed by a Florida lawyer (minors' images in paid ads
 * especially), "Tiny Humans" becomes the legal business name if the business is an LLC, and Alondra checks the
 * Spanish. Any change to these words = a new WAIVER_VERSION. Signed releases keep the exact text they showed
 * (`text_snapshot` + its SHA-256), so older signatures never change.
 *
 * Kept here, not in messages/: it's a versioned legal text that each signature points to.
 */
export const WAIVER_VERSION = "Photo and video release v5 (draft, Dec 2026)";

/**
 * Our Family Story (owner, Nov 11): bundles that include the family get the family release, which also covers the
 * parents, siblings and relatives in the photos. Same choices and promises; its own version (same DRAFT note).
 */
export const FAMILY_WAIVER_VERSION = "Family photo and video release v5 (draft, Dec 2026)";
/**
 * Every family version ever signed (v1 until Nov 28; v2 adds behind-the-scenes photos; v3, Nov 29, a Yes or No on
 * each choice; v4, Dec 13, one portfolio question; v5, Dec 16, website and Instagram asked apart), so old signatures stay family.
 */
const FAMILY_VERSIONS = new Set([FAMILY_WAIVER_VERSION, "Family photo and video release v4 (draft, Dec 2026)", "Family photo and video release v3 (draft, Nov 2026)", "Family photo and video release v2 (draft, Nov 2026)", "Family photo and video release v1 (draft, Nov 2026)"]);

/**
 * Tiny Life at Home (owner, Nov 28): the family release plus the tiny movie, which we post on Instagram. Its own version
 * (same DRAFT note).
 */
export const LIFESTYLE_WAIVER_VERSION = "Tiny Life at Home photo and video release v4 (draft, Dec 2026)";
/** Every Tiny Life version ever signed (v2, Nov 29: a Yes or No on each choice; v3, Dec 13: one portfolio question; v4, Dec 16: website and Instagram apart). */
const LIFESTYLE_VERSIONS = new Set([LIFESTYLE_WAIVER_VERSION, "Tiny Life at Home photo and video release v3 (draft, Dec 2026)", "Tiny Life at Home photo and video release v2 (draft, Nov 2026)", "Tiny Life at Home photo and video release v1 (draft, Nov 2026)"]);

export type WaiverKind = "baby" | "family" | "lifestyle";
export const waiverVersionFor = (kind: WaiverKind) => (kind === "lifestyle" ? LIFESTYLE_WAIVER_VERSION : kind === "family" ? FAMILY_WAIVER_VERSION : WAIVER_VERSION);
/** Which release a stored version is (anything that isn't a family or Tiny Life one is the baby release). */
export const waiverKindOf = (version: string): WaiverKind => (LIFESTYLE_VERSIONS.has(version) ? "lifestyle" : FAMILY_VERSIONS.has(version) ? "family" : "baby");
/**
 * A release signed before its wording last changed (owner, Nov 29). Leads then offers the re-sign link (/waiver/sign),
 * so with a new version: keep the old one in its kind's *_VERSIONS set, and those families can sign the new one at home.
 */
export const isOutdatedRelease = (version: string) => version !== waiverVersionFor(waiverKindOf(version));
/** Which release a family signed, as the word before "waiver" in /admin (owner, Nov 28: Tiny Life at Home has its own). */
export const RELEASE_WORD: Record<WaiverKind, string> = { baby: "", family: "family ", lifestyle: "Tiny Life " };
/** Releases that cover the whole family (everyone in the photos, their first names): family and Tiny Life at Home. */
export const coversFamily = (kind: WaiverKind | undefined) => kind === "family" || kind === "lifestyle";

/**
 * v2 (owner, Nov 28): behind-the-scenes photos of the setup, never faces. A v1 signature simply has no answer for it.
 * v3 (owner, Nov 29): the parent answers Yes or No on every choice (no tick boxes), so a signed copy reads Yes / No.
 * v4 (owner, Dec 13): one portfolio question (website + Instagram + Facebook) with three answers: yes ("portfolio"), yes
 * without the baby's face ("faceless"), or private (neither).
 * v5 (owner, Dec 16): some parents want the website but not Instagram, so the portfolio is asked place by place: our
 * website ("website" / "websiteFaceless") and Instagram, which is our portfolio too ("social" / "socialFaceless"), each
 * yes, yes without the baby's face, or no. "personal" is only on releases before v4.
 * "film" (the tiny movie) is asked only on the Tiny Life at Home release.
 */
export const WAIVER_USES = ["portfolio", "faceless", "website", "websiteFaceless", "social", "socialFaceless", "ads", "bts", "btsPhotos", "film", "personal"] as const;
export type WaiverUse = (typeof WAIVER_USES)[number];
/** What a release asks today: an answer for each portfolio place, then a Yes or No on each of ASKED_ALSO, in this order. */
const ASKED_ALSO = ["btsPhotos", "bts", "film", "ads"] as const;
export type AskedAlso = (typeof ASKED_ALSO)[number];
type BaseUse = Exclude<AskedAlso, "film">;
/** The Yes or No choices a release asks after the portfolio questions, in order. */
export const usesFor = (kind: WaiverKind): AskedAlso[] => ASKED_ALSO.filter((k) => k !== "film" || kind === "lifestyle");
/** v4's one portfolio question (kept for releases signed Dec 13 to 16): its three answers. */
export type PortfolioAnswer = "portfolio" | "faceless" | "private";
/** v4: the answer a signed release gave to its one portfolio question. */
export const portfolioAnswerOf = (uses: Partial<WaiverUses>): PortfolioAnswer => (uses.portfolio ? "portfolio" : uses.faceless ? "faceless" : "private");
/** Overall, for the second ask: yes with faces somewhere, yes only without faces, or private everywhere. */
export const shareAnswerOf = (uses: Partial<WaiverUses>): PortfolioAnswer =>
  uses.portfolio || uses.website || uses.social ? "portfolio" : uses.faceless || uses.websiteFaceless || uses.socialFaceless ? "faceless" : "private";
export type WaiverLanguage = "en" | "es";
export type WaiverUses = Record<WaiverUse, boolean>;

/** v5 (owner, Dec 16): the portfolio's places, asked one by one, and each one's answers. */
export const PLACES = ["website", "instagram"] as const;
export type Place = (typeof PLACES)[number];
export const PLACE_ANSWERS = ["yes", "faceless", "no"] as const;
export type PlaceAnswer = (typeof PLACE_ANSWERS)[number];
const PLACE_KEYS: Record<Place, { yes: WaiverUse; faceless: WaiverUse }> = { website: { yes: "website", faceless: "websiteFaceless" }, instagram: { yes: "social", faceless: "socialFaceless" } };
/** A place's answer in a signed release (a v4 portfolio answer covered both places). */
export function placeAnswerOf(uses: Partial<WaiverUses>, place: Place): PlaceAnswer {
  const k = PLACE_KEYS[place];
  if (uses[k.yes] || uses.portfolio) return "yes";
  return uses[k.faceless] || uses.faceless ? "faceless" : "no";
}
/** What the answers save: one key per place that said yes (with or without the baby's face). */
export const placeUses = (answers: Partial<Record<Place, PlaceAnswer>>) => ({
  website: answers.website === "yes",
  websiteFaceless: answers.website === "faceless",
  social: answers.instagram === "yes",
  socialFaceless: answers.instagram === "faceless",
});
const PLACE_SHORT: Record<PlaceAnswer, string> = { yes: "Yes", faceless: "Yes, NO FACE", no: "No" };
/** "Website: Yes · Instagram: No" for the owner. */
export const placesLine = (uses: Partial<WaiverUses>) => `Website: ${PLACE_SHORT[placeAnswerOf(uses, "website")]} · Instagram: ${PLACE_SHORT[placeAnswerOf(uses, "instagram")]}`;

/** Owner-facing short names (Leads, the signed copy's summary). */
export const USE_SHORT: Record<WaiverUse, string> = { portfolio: "Portfolio (website, IG + FB)", faceless: "Portfolio, NO FACE", website: "Website", websiteFaceless: "Website, NO FACE", social: "IG + FB", socialFaceless: "IG + FB, NO FACE", ads: "Ads", bts: "BTS videos", btsPhotos: "BTS photos", film: "Tiny movie", personal: "Our personal IG" };

/** One answer to a portfolio question: the parent's words, then what it includes. */
type AnswerWords = { label: string; detail: string };
/** One portfolio place: its question, then its three answers. */
type PlaceWords = { heading: string } & Record<PlaceAnswer, AnswerWords>;

const EN = {
  owner: "For Adri & Alo",
  cancel: "Cancel",
  cancelSure: "Tap again to cancel",
  next: "Next →",
  title: "Photo and video release",
  intro:
    "Thank you for having us in your home! Our portfolio is how other parents get to know our work, and we're still growing it. Letting us add your photos would help us so much, and we'd truly appreciate it. It's your choice, and your gallery is the same either way.",
  babiesLabel: "Your little one",
  whereH: "May we add your photos to our portfolio?",
  /** Right under the question (owner, Dec 13; Dec 16: Instagram is our portfolio too, and each place is its own choice). */
  whereNote:
    "Our portfolio is our website and our Instagram, and you can say yes to one and not the other. Sharing your photos could help us reach more families and show them what a session at home is like. It would mean a lot to us!",
  places: {
    website: {
      heading: "On our website",
      yes: { label: "Yes, on your website", detail: "Photos and videos from your session in the portfolio on our website, tinyhumans.photography." },
      faceless: { label: "Yes, on your website, but without our baby's face", detail: "Only photos and videos where your baby's face can't be seen, like tiny hands, little feet or from behind." },
      no: { label: "No, not on your website", detail: "We won't add them to our website." },
    },
    instagram: {
      heading: "On Instagram, which we also use as our portfolio",
      yes: { label: "Yes, on Instagram", detail: "Instagram and Facebook posts, Stories and Reels, with photos and videos from your session. Adri and Alo may also share them on their own Instagram." },
      faceless: { label: "Yes, on Instagram, but without our baby's face", detail: "Only photos and videos where your baby's face can't be seen, like tiny hands, little feet or from behind." },
      no: { label: "No, not on Instagram", detail: "We won't post them on Instagram or Facebook." },
    },
  } satisfies Record<Place, PlaceWords>,
  moreH: "Are these OK too?",
  uses: {
    btsPhotos: "Behind-the-scenes photos (we don't show your faces, only the setup we create)",
    bts: "Behind-the-scenes videos from your session (these can show you and your home)",
    ads: "Ads for Tiny Humans on Instagram and Facebook, only with what you said Yes to above",
  } satisfies Record<BaseUse, string>,
  chosen: "Your answer",
  yesAll: "Yes to all",
  yes: "Yes",
  no: "No",
  nameH: "Your baby's name",
  firstName: "OK to use {baby}'s first name in captions",
  promiseH: "What we promise",
  promises: [
    "We never share your last name, your address or where you live, and we never tag your location.",
    "We never sell your photos or give them to anyone else to use.",
    "You can change your mind at any time. Text {phone} or email {email} and we'll stop using them in anything new, and take them off our website and any running ads within 7 days.",
    "Nobody is paid for this, and it doesn't change your gallery or your right to use your own photos.",
  ],
  fineH: "The fine print",
  fine:
    "I am the parent or legal guardian of the child or children named above, and I am 18 or older. I give Tiny Humans permission to use photos and videos taken at this session, of my child or children and of me and my family, only in the ways I said Yes to above, without payment, until I take this permission back. If I chose not to show my baby's face on the website or on Instagram and Facebook, Tiny Humans only uses photos and videos there where it can't be seen. I can take it back at any time for future use, as described above. I agree to sign electronically, and my electronic signature counts the same as a handwritten one. Florida law applies.",
  youH: "About you",
  fullName: "Your full name",
  rel: "You are the baby's",
  parent: "Parent",
  guardian: "Legal guardian",
  agree: "I've read this and I agree.",
  signH: "Sign here with your finger",
  clear: "Clear",
  date: "Date",
  done: "Done",
  donePrivate: "Done: keep our photos private",
  missing: "To finish: {list}.",
  mChoices: "an answer to each question",
  mName: "your name",
  mAgree: 'tick "I agree"',
  mSign: "your signature",
  thanks: "Thank you, {name}!",
  thanksSub: "You're all set. Please hand the iPad back to Adri or Alo.",
  thanksPrivate: "Got it: we'll keep your photos private.",
  lang: "Español",
  signedIn: "Signed in English",
};

export type WaiverWords = Omit<typeof EN, "uses" | "places"> & { uses: Record<BaseUse, string> & Partial<Record<"film", string>>; places: Record<Place, PlaceWords> };

const ES: WaiverWords = {
  owner: "Para Adri y Alo",
  cancel: "Cancelar",
  cancelSure: "Toca otra vez para cancelar",
  next: "Siguiente →",
  title: "Autorización de fotos y videos",
  intro:
    "¡Gracias por recibirnos en tu casa! Otros padres conocen nuestro trabajo por nuestro portafolio, y todavía lo estamos haciendo crecer. Si nos dejas agregar tus fotos, nos ayudas muchísimo y te lo agradecemos de corazón. Tú decides, y tu galería es la misma en cualquier caso.",
  babiesLabel: "Tu pequeño",
  whereH: "¿Podemos agregar tus fotos a nuestro portafolio?",
  whereNote:
    "Nuestro portafolio es nuestro sitio web y nuestro Instagram, y puedes decir que sí a uno y no al otro. Compartir tus fotos nos ayudaría a llegar a más familias y a mostrarles cómo es una sesión en casa. ¡Significaría mucho para nosotros!",
  places: {
    website: {
      heading: "En nuestro sitio web",
      yes: { label: "Sí, en su sitio web", detail: "Fotos y videos de tu sesión en el portafolio de nuestro sitio web, tinyhumans.photography." },
      faceless: { label: "Sí, en su sitio web, pero sin mostrar la cara de nuestro bebé", detail: "Solo fotos y videos donde no se le vea la cara a tu bebé, como sus manitas, sus piecitos o de espaldas." },
      no: { label: "No, en su sitio web no", detail: "No las agregaremos a nuestro sitio web." },
    },
    instagram: {
      heading: "En Instagram, que también usamos como portafolio",
      yes: { label: "Sí, en Instagram", detail: "Publicaciones, Stories y Reels de Instagram y Facebook, con fotos y videos de tu sesión. Adri y Alo también pueden compartirlas en su Instagram personal." },
      faceless: { label: "Sí, en Instagram, pero sin mostrar la cara de nuestro bebé", detail: "Solo fotos y videos donde no se le vea la cara a tu bebé, como sus manitas, sus piecitos o de espaldas." },
      no: { label: "No, en Instagram no", detail: "No las publicaremos en Instagram ni en Facebook." },
    },
  },
  moreH: "¿Esto también está bien?",
  uses: {
    btsPhotos: "Fotos detrás de cámaras (no mostramos sus caras, solo el montaje que creamos)",
    bts: "Videos detrás de cámaras de tu sesión (pueden mostrarte a ti y tu casa)",
    ads: "Anuncios de Tiny Humans en Instagram y Facebook, solo con lo que aceptaste arriba",
  },
  chosen: "Tu respuesta",
  yesAll: "Sí a todo",
  yes: "Sí",
  no: "No",
  nameH: "El nombre de tu bebé",
  firstName: "Está bien usar el primer nombre de {baby} en los textos",
  promiseH: "Lo que te prometemos",
  promises: [
    "Nunca compartimos tu apellido, tu dirección ni dónde vives, y nunca etiquetamos tu ubicación.",
    "Nunca vendemos tus fotos ni se las damos a nadie más para que las use.",
    "Puedes cambiar de opinión cuando quieras. Escríbenos al {phone} o a {email} y dejaremos de usarlas en cualquier cosa nueva, y las quitaremos de nuestro sitio web y de los anuncios activos en un plazo de 7 días.",
    "Nadie recibe pago por esto, y no cambia tu galería ni tu derecho a usar tus propias fotos.",
  ],
  fineH: "La letra pequeña",
  fine:
    "Soy el padre, la madre o el tutor legal del niño o los niños nombrados arriba, y tengo 18 años o más. Doy permiso a Tiny Humans para usar fotos y videos tomados en esta sesión, de mi niño o mis niños y de mí y mi familia, solo en las formas que acepté arriba, sin pago, hasta que retire este permiso. Si elegí no mostrar la cara de mi bebé en el sitio web o en Instagram y Facebook, Tiny Humans solo usa ahí fotos y videos donde no se le vea. Puedo retirarlo en cualquier momento para usos futuros, como se describe arriba. Acepto firmar electrónicamente, y mi firma electrónica vale lo mismo que una firma a mano. Se aplican las leyes de Florida.",
  youH: "Sobre ti",
  fullName: "Tu nombre completo",
  rel: "Eres del bebé",
  parent: "Padre o madre",
  guardian: "Tutor legal",
  agree: "Lo leí y estoy de acuerdo.",
  signH: "Firma aquí con tu dedo",
  clear: "Borrar",
  date: "Fecha",
  done: "Listo",
  donePrivate: "Listo: mantener nuestras fotos privadas",
  missing: "Para terminar: {list}.",
  mChoices: "una respuesta a cada pregunta",
  mName: "tu nombre",
  mAgree: 'marca "Estoy de acuerdo"',
  mSign: "tu firma",
  thanks: "¡Gracias, {name}!",
  thanksSub: "Todo listo. Por favor devuélvele el iPad a Adri o Alo.",
  thanksPrivate: "Entendido: tus fotos se quedan privadas.",
  lang: "English",
  signedIn: "Firmado en español",
};

/** The family release: only these words differ from the baby release (owner, Nov 11; DRAFT like the rest). */
const FAMILY_EN = {
  title: "Family photo and video release",
  intro:
    "Thank you for having us in your home! Our portfolio is how other families get to know our work, and we're still growing it. Letting us add your photos would help us so much, and we'd truly appreciate it. It's your choice, and your gallery is the same either way. This covers the photos of your baby and of everyone in your family photos.",
  /** "No face" covers everyone's faces here, in each place. */
  faceless: { website: "Yes, on your website, but without our faces", instagram: "Yes, on Instagram, but without our faces", detail: "Only photos and videos where your faces can't be seen, like tiny hands, little feet or from behind." },
  everyone: "Also in the photos",
  nameH: "First names",
  firstName: "OK to use first names in captions ({baby})",
  fine:
    "I am the parent or legal guardian of the child or children named above, and I am 18 or older. I give Tiny Humans permission to use photos and videos taken at this family session, of my child or children, of me and of my family, only in the ways I said Yes to above, without payment, until I take this permission back. If I chose not to show our faces on the website or on Instagram and Facebook, Tiny Humans only uses photos and videos there where they can't be seen, except behind-the-scenes videos if I said Yes to them. For the other people in the photos, I confirm that each adult agreed to this release, and that each child's parent or legal guardian did too. I can take it back at any time for future use, as described above. I agree to sign electronically, and my electronic signature counts the same as a handwritten one. Florida law applies.",
};

const FAMILY_ES: typeof FAMILY_EN = {
  title: "Autorización de fotos y videos familiares",
  intro:
    "¡Gracias por recibirnos en tu casa! Otras familias conocen nuestro trabajo por nuestro portafolio, y todavía lo estamos haciendo crecer. Si nos dejas agregar tus fotos, nos ayudas muchísimo y te lo agradecemos de corazón. Tú decides, y tu galería es la misma en cualquier caso. Esto incluye las fotos de tu bebé y de todos los que aparecen en tus fotos familiares.",
  faceless: { website: "Sí, en su sitio web, pero sin mostrar nuestras caras", instagram: "Sí, en Instagram, pero sin mostrar nuestras caras", detail: "Solo fotos y videos donde no se vean sus caras, como manitas, piecitos o de espaldas." },
  everyone: "También en las fotos",
  nameH: "Nombres",
  firstName: "Está bien usar los primeros nombres en los textos ({baby})",
  fine:
    "Soy el padre, la madre o el tutor legal del niño o los niños nombrados arriba, y tengo 18 años o más. Doy permiso a Tiny Humans para usar fotos y videos tomados en esta sesión familiar, de mi niño o mis niños, de mí y de mi familia, solo en las formas que acepté arriba, sin pago, hasta que retire este permiso. Si elegí no mostrar nuestras caras en el sitio web o en Instagram y Facebook, Tiny Humans solo usa ahí fotos y videos donde no se vean, excepto los videos detrás de cámaras si dije que sí. Sobre las demás personas en las fotos, confirmo que cada adulto aceptó esta autorización, y que el padre, la madre o el tutor legal de cada niño también la aceptó. Puedo retirarlo en cualquier momento para usos futuros, como se describe arriba. Acepto firmar electrónicamente, y mi firma electrónica vale lo mismo que una firma a mano. Se aplican las leyes de Florida.",
};

/** Tiny Life at Home (owner, Nov 28): the family release's words, plus the tiny movie (DRAFT like the rest). */
const LIFESTYLE_EN = {
  title: "Tiny Life at Home photo and video release",
  intro:
    "Thank you for having us in your home! Our portfolio is how other families get to know our work, and we're still growing it. Letting us add your photos would help us so much, and we'd truly appreciate it. It's your choice, and your gallery is the same either way. This covers the photos and videos of your baby and of everyone in your family.",
  /** The tiny movie has its own Yes or No below, so the portfolio answers are about the photos. */
  websiteDetail: "Photos from your session in the portfolio on our website, tinyhumans.photography.",
  instagramDetail: "Instagram and Facebook posts, Stories and Reels, with photos from your session. Adri and Alo may also share them on their own Instagram. We ask about your tiny movie below.",
  film: "Your tiny movie, or short clips from it, on Tiny Humans Instagram and Facebook: posts, Stories and Reels",
  fine:
    "I am the parent or legal guardian of the child or children named above, and I am 18 or older. I give Tiny Humans permission to use photos and videos taken at this session, including our tiny movie of the day, of my child or children, of me and of my family, only in the ways I said Yes to above, without payment, until I take this permission back. If I chose not to show our faces on the website or on Instagram and Facebook, Tiny Humans only uses photos and videos there where they can't be seen, except behind-the-scenes videos and our tiny movie if I said Yes to them. For the other people in the photos and videos, I confirm that each adult agreed to this release, and that each child's parent or legal guardian did too. I can take it back at any time for future use, as described above. I agree to sign electronically, and my electronic signature counts the same as a handwritten one. Florida law applies.",
};

const LIFESTYLE_ES: typeof LIFESTYLE_EN = {
  title: "Autorización de fotos y videos de Tiny Life at Home",
  intro:
    "¡Gracias por recibirnos en tu casa! Otras familias conocen nuestro trabajo por nuestro portafolio, y todavía lo estamos haciendo crecer. Si nos dejas agregar tus fotos, nos ayudas muchísimo y te lo agradecemos de corazón. Tú decides, y tu galería es la misma en cualquier caso. Esto incluye las fotos y los videos de tu bebé y de toda tu familia.",
  websiteDetail: "Fotos de tu sesión en el portafolio de nuestro sitio web, tinyhumans.photography.",
  instagramDetail: "Publicaciones, Stories y Reels de Instagram y Facebook, con fotos de tu sesión. Adri y Alo también pueden compartirlas en su Instagram personal. Más abajo te preguntamos por tu película corta.",
  film: "Tu película corta, o clips cortos de ella, en Instagram y Facebook de Tiny Humans: publicaciones, Stories y Reels",
  fine:
    "Soy el padre, la madre o el tutor legal del niño o los niños nombrados arriba, y tengo 18 años o más. Doy permiso a Tiny Humans para usar fotos y videos tomados en esta sesión, incluida nuestra película corta del día, de mi niño o mis niños, de mí y de mi familia, solo en las formas que acepté arriba, sin pago, hasta que retire este permiso. Si elegí no mostrar nuestras caras en el sitio web o en Instagram y Facebook, Tiny Humans solo usa ahí fotos y videos donde no se vean, excepto los videos detrás de cámaras y nuestra película corta si dije que sí. Sobre las demás personas en las fotos y los videos, confirmo que cada adulto aceptó esta autorización, y que el padre, la madre o el tutor legal de cada niño también la aceptó. Puedo retirarlo en cualquier momento para usos futuros, como se describe arriba. Acepto firmar electrónicamente, y mi firma electrónica vale lo mismo que una firma a mano. Se aplican las leyes de Florida.",
};

const fill = (text: string, values: Record<string, string>) => text.replace(/\{(\w+)\}/g, (m, k: string) => values[k] ?? m);

/** The words for one language (and release), with the studio's phone and email filled in. */
export function waiverWords(lang: WaiverLanguage, kind: WaiverKind = "baby"): WaiverWords {
  const base = lang === "es" ? ES : EN;
  const fam = lang === "es" ? FAMILY_ES : FAMILY_EN;
  const famPlace = (p: Place): PlaceWords => ({ ...base.places[p], faceless: { label: fam.faceless[p], detail: fam.faceless.detail } });
  const family: WaiverWords = coversFamily(kind) ? { ...base, title: fam.title, intro: fam.intro, nameH: fam.nameH, firstName: fam.firstName, fine: fam.fine, places: { website: famPlace("website"), instagram: famPlace("instagram") } } : base;
  const life = lang === "es" ? LIFESTYLE_ES : LIFESTYLE_EN;
  const lifePlace = (p: Place, detail: string): PlaceWords => ({ ...family.places[p], yes: { ...family.places[p].yes, detail } });
  const w: WaiverWords =
    kind === "lifestyle"
      ? { ...family, title: life.title, intro: life.intro, fine: life.fine, uses: { ...family.uses, film: life.film }, places: { website: lifePlace("website", life.websiteDetail), instagram: lifePlace("instagram", life.instagramDetail) } }
      : family;
  const contact = { phone: site.contact.phone, email: site.contact.email ?? "" };
  return { ...w, promises: w.promises.map((p) => fill(p, contact)) };
}

export const fillWords = fill;

/** Who and when, as shown at the top of the release. */
export interface WaiverFacts {
  familyName: string;
  /** "Sofia" / "Ava and Mila" (null when no baby name was given: the first-name choice is then left out). */
  babyNames: string | null;
  /** "Mon Nov 16" style line, already in the signing language. */
  dateLabel: string;
  /** Family release only: who else the parent listed ("Maria (Mom), Leo (Brother)"); null = nobody listed. */
  everyone?: string | null;
  /** Family release only: every first name given (babies first), for the captions choice; null = none. */
  firstNames?: string | null;
}

/**
 * Exactly what the parent reads, as data: stored with the signature (`text_snapshot`) and hashed, so a signed copy
 * always shows the words it was signed with, even after the wording changes.
 */
export function waiverSnapshot(lang: WaiverLanguage, facts: WaiverFacts, kind: WaiverKind = "baby") {
  const w = waiverWords(lang, kind);
  const family = coversFamily(kind);
  const everyone = family && facts.everyone ? ` · ${(lang === "es" ? FAMILY_ES : FAMILY_EN).everyone}: ${facts.everyone}` : "";
  const names = family ? (facts.firstNames ?? null) : facts.babyNames;
  return {
    version: waiverVersionFor(kind),
    language: lang,
    title: w.title,
    intro: w.intro,
    facts: `${w.babiesLabel}: ${facts.babyNames ?? "—"}${everyone} · ${facts.familyName} · ${facts.dateLabel}`,
    whereHeading: w.whereH,
    whereNote: w.whereNote,
    places: PLACES.map((key) => ({ key, heading: w.places[key].heading, options: PLACE_ANSWERS.map((a) => ({ key: a, ...w.places[key][a] })) })),
    moreHeading: w.moreH,
    uses: usesFor(kind).map((key) => ({ key: key as WaiverUse, label: w.uses[key] ?? key })),
    firstName: names ? { heading: w.nameH, label: fill(w.firstName, { baby: names }) } : null,
    promisesHeading: w.promiseH,
    promises: w.promises,
    fineHeading: w.fineH,
    fine: w.fine,
    youHeading: w.youH,
    labels: { fullName: w.fullName, relationship: w.rel, parent: w.parent, guardian: w.guardian, agree: w.agree, sign: w.signH, date: w.date, chosen: w.chosen },
  };
}

type CurrentSnapshot = ReturnType<typeof waiverSnapshot>;
/**
 * A stored snapshot: releases signed before v4 (Dec 13) have only Yes or No choices, no portfolio question; v4 (Dec 13
 * to 16) has one portfolio question (`portfolio`); from v5 (Dec 16) each place is its own question (`places`).
 */
export type WaiverSnapshot = Omit<CurrentSnapshot, "whereNote" | "places" | "moreHeading" | "labels"> &
  Partial<Pick<CurrentSnapshot, "whereNote" | "places" | "moreHeading">> & { portfolio?: ({ key: PortfolioAnswer } & AnswerWords)[]; labels: Omit<CurrentSnapshot["labels"], "chosen"> & { chosen?: string } };

/** The portfolio questions of a signed release as they read them, each answer marked chosen or not (none before v4). */
export function portfolioQuestions(s: WaiverSnapshot, uses: Partial<WaiverUses>): { key: string; heading: string | null; options: (AnswerWords & { key: string; chosen: boolean; no: boolean })[] }[] {
  if (s.places) return s.places.map((q) => ({ key: q.key, heading: q.heading, options: q.options.map((o) => ({ ...o, chosen: o.key === placeAnswerOf(uses, q.key), no: o.key === "no" })) }));
  if (s.portfolio) return [{ key: "portfolio", heading: null, options: s.portfolio.map((o) => ({ ...o, chosen: o.key === portfolioAnswerOf(uses), no: o.key === "private" })) }];
  return [];
}

/** "Website, IG + FB, Ads" or "None: keep photos private". */
export function usesSummary(uses: Partial<WaiverUses>): string {
  const yes = WAIVER_USES.filter((k) => uses[k]).map((k) => USE_SHORT[k]);
  return yes.length ? yes.join(", ") : "None: keep photos private";
}

/**
 * What the booking's "Photo use" permission becomes: OK to feature on the website or social media. "No face" counts
 * too: Leads then offers "Keep their photos private", and its Photo use line shows the limit.
 */
export const photosConsentOf = (uses: Partial<WaiverUses>) => Boolean(uses.portfolio || uses.faceless || uses.website || uses.websiteFaceless || uses.social || uses.socialFaceless);
