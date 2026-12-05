# Decisions
One line per standing decision: `date · decision · source`. Newer lines win. History: docs/archive/.

## Booking path
- 2026-11-14 · One booking path: /book (+ /es); every page, ad, menu and "Not born yet?" link goes there · Carlos
- 2026-11-14 · /book: when (day + time or due date) → details (name, mobile, email, ZIP; consent unticked) → sent · Carlos
- 2026-11-14 · Request first: nothing paid in the flow; the owner confirms by text, sends the $50 pay link · Carlos
- 2026-11-14 · A "Baby is here" request holds its slot 12 h; once confirmed, the 48 h hold and pay link take over · Carlos
- 2026-11-14 · Due-date $50: if the session can't happen, parent picks a refund or a later session · Carlos
- 2026-11-14 · /quick and /due-date (+ /es) retired, no redirects, code deleted · Carlos
- 2026-11-15 · Due-date deposits pay at /pay?d=; Not born yet → /book?when=due · brief 04
- 2026-11-21 · Ad page, home and /bundles: the same bundles (on in /admin), cheapest first · brief 05
- 2026-11-16 · Trip days: 70+ mi takes the day (same trip ≤30 mi; next day from 12 PM), no /admin · owner
- 2026-11-28 · Best at 2–4 weeks old; ages up to 1 year · owner
- 2026-11-22 · Pay link: the $50 first; home, ages, backdrops after (#22); both reminders ask till saved · Carlos
- 2026-11-14 · Delete what the new path leaves unused · Carlos
- 2026-11-14 · Requests may share a minute, bookings never · brief 02
- 2026-11-14 · "Questions? Text us" (sms:): secondary, fires Contact, not a booking path · Carlos
- 2026-11-21 · /book: bundle radio rows, "Most loved" on the border; screen 2 a form · Carlos
- 2026-11-21 · Ad page: no menu (plain logo, EN | ES only); no eyebrows on public pages · Carlos

## Tracking
- 2026-11-14 · Meta's checkout-start event retired: nothing fires when /book opens · Carlos
- 2026-11-14 · Lead fires when a request is saved (browser + CAPI, shared event_id, once per person per 30 d); optimized for · Carlos
- 2026-11-14 · Requests save attribution (first/last touch, Meta ad ids, fbp/fbc/IP/UA); bookings link to it · Carlos
- 2026-11-14 · Schedule = booking: pay-link deposit paid or owner marks booked; reuses request match data · Carlos
- 2026-11-14 · Nothing-to-pay Schedule: action_source chat · brief 03

## Offer
- 2026-11-14 · Focus: in-home newborns, bookable by due date; milestones later, for existing families · Carlos
- 2026-11-14 · Three newborn tiers, middle "Most loved"; prices, hours, setups, photos in /admin; no % discounts · Carlos
- 2026-11-14 · Service area: Miami first; travel to Orlando, fee shown before paying · Carlos
- 2026-11-29 · Travel fee: ZIP estimate only (map services need their logo); brief 3 shelved · owner
- 2026-10-06 · Free return visit if the baby can't settle · owner
- 2026-10-06 · FAQ safety: warm room, clean hands, no unsupported poses (composites), parent at arm's reach, no fragrance · owner
- 2026-10-08 · Extra baby: price, time, photos, maximum in /admin; never discounted · owner
- 2026-10-07 · Payment: card only, Stripe Checkout for the exact booked amount · owner
- 2026-10-07 · Cancel and reschedule share one /admin notice setting, new bookings only · owner
- 2026-12-04 · Own gallery (09) default: daily folders for upcoming, 90 d (+30), white 40% mark till paid; 12-05 Pixieset families may finish here · owner

## Build
- 2026-11-14 · Keep the custom site, trimmed · Carlos
- 2026-11-14 · Admin: 5 screens (Today/Week, Requests, Availability, Prices, Settings + theme) · Carlos
- 2026-11-14 · Tailwind v4 migration, tokens first, after the cuts · Carlos
- 2026-11-14 · Texting manual until a business line, carrier registration and lawyer-OK consent · Carlos
- 2026-11-14 · Spanish stays live; fix the /es defects · Carlos
- 2026-11-14 · Seasonal themes: one data entry each (colors, logo, hero photo), switched by hand · Carlos
- 2026-11-14 · Migrations run in the production build; a failure stops the deploy · brief 01
- 2026-11-14 · Failure alerts + daily health email → ALERT_EMAIL (support@) · owner
- 2026-10-15 · /admin: chalkboard design, no light/dark mode, no site footer (Nov 24) · owner
- 2026-10-22 · Chalk drawings: always whole, never on letters, buttons or photos · owner
- 2026-11-09 · Empty Spanish fields fill from English on save (owner marketing text) · owner
- 2026-11-10 · Shoot videos: links in our own player · owner
- 2026-11-11 · Signed releases: never edited or deleted (new words = new version); sibling bundles get the family one; v2 BTS, no faces; v3 Yes/No (11-29), older re-sign by link · owner
- 2026-11-16 · Home = ad page + own title; portfolio = /portfolio · owner
- 2026-11-30 · Reviews: 2 per slide, swipe or arrows + dots · owner
- 2026-11-13 · Customer copy never says we shoot elsewhere; a closed day is "not available" · owner
- 2026-11-19 · Leads open on Confirmed; Past after 10 days; emails log; DMs: prefilled booking link · owner
- 2026-11-19 · Pay link: baby's age required; boy/girl optional (required on link form) · owner
- 2026-11-20 · Day-before "Before we arrive"; photo extras (RAW too); edits in 3–5 days (11-29) · owner
- 2026-11-11 · Valentine's theme Feb 1 – Mar 1 yearly, switched by hand · owner
- 2026-11-21 · Carlos builds the site; "ask the owner" means ask Carlos · Carlos
- 2026-11-23 · Chalk intro on / and /es at every load; reveals never fade out · owner
- 2026-11-24 · Signature poses; Family photos; looks; prop ideas; Cream, Wooden out · owner
- 2026-11-25 · Reminders: looks, backdrop ask; dashboard For/During month · owner
- 2026-11-21 · Seasonal boxes cut (#26), /admin one 11-28 · Carlos
- 2026-11-29 · Tiny Life: no backdrops, last, "New" 30 d, own release; add-on +45 min; >5 people +$75 · owner
- 2026-11-29 · Directions/Map links: Apple Maps · owner
- 2026-11-14 · Confirmed requests book with the ZIP; rest on /backdrop · brief 02
- 2026-11-14 · "Text me" wording owner-OK; release at the end, in Terms + Privacy (11-29) · owner
- 2026-12-03 · Top photo 3:2 everywhere; Little Moments newest first, drag to reorder · owner
