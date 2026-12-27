# Decisions
One line per standing decision: `date · decision · source`. Newer lines win. History: docs/archive/.

## Booking path
- 2026-11-14 · One booking path: /book (+ /es); every link goes there · Carlos
- 2026-11-14 · /book: when (day + time or due date) → details → sent · Carlos
- 2026-11-14 · Request first: nothing paid; owner confirms, sends the $50 pay link · Carlos
- 2026-11-14 · A dated request holds its slot 12 h; confirmed = 48 h hold + pay link · Carlos
- 2026-11-14 · Due-date $50: if no session, parent picks a refund or a later session · Carlos
- 2026-11-14 · /quick and /due-date retired, no redirects · Carlos
- 2026-11-15 · Due-date deposits pay at /pay?d=; Not born yet → /book?when=due · brief 04
- 2026-11-21 · Same bundles everywhere (on in /admin), cheapest first · brief 05
- 2026-11-16 · Trip days: 70+ mi takes the day (same trip ≤30 mi; next day from 12 PM), no /admin · owner
- 2026-11-28 · Best at 2–4 weeks old; ages up to 1 year · owner
- 2026-11-22 · Pay link: $50 first; home, ages, backdrops after (#22); both reminders ask till saved · Carlos
- 2026-11-14 · Requests may share a minute, bookings never · brief 02
- 2026-11-14 · "Questions? Text us" (sms:) fires Contact · Carlos
- 2026-11-21 · /book: bundle radio rows; screen 2 a form · Carlos
- 2026-12-13 · Not paid = held now; Shoots + Coming up = paid · owner
- 2026-11-21 · Ad page: no menu (plain logo, EN | ES only); no eyebrows on public pages · Carlos

## Tracking
- 2026-11-14 · Meta's checkout-start event retired: nothing fires when /book opens · Carlos
- 2026-11-14 · Lead fires when a request is saved (browser + CAPI, one event_id, 1×/30 d) · Carlos
- 2026-11-14 · Requests save attribution (touches, Meta ad ids, fbp/fbc/IP/UA) · Carlos
- 2026-11-14 · Schedule = booking: deposit paid or owner marks booked · Carlos
- 2026-11-14 · Nothing-to-pay Schedule: action_source chat · brief 03

## Offer
- 2026-11-14 · Focus: in-home newborns, bookable by due date; milestones later · Carlos
- 2026-11-14 · Three newborn tiers, middle "Most loved"; prices etc. in /admin; no % off · Carlos
- 2026-11-14 · Service area: Miami first; travel to Orlando, fee shown before paying · Carlos
- 2026-11-29 · Travel fee: ZIP estimate only (map services need a logo); brief 3 shelved · owner
- 2026-10-06 · Free return visit if the baby can't settle · owner
- 2026-10-06 · FAQ safety: warm room, clean hands, composites, parent near, no fragrance · owner
- 2026-10-08 · Extra baby: price, time, photos, maximum in /admin; never discounted · owner
- 2026-10-07 · Payment: card only, Stripe Checkout for the exact booked amount · owner
- 2026-10-07 · Cancel and reschedule share one /admin notice setting, new bookings only · owner
- 2026-12-04 · Own gallery (09): 90 d (+30), 40% mark till paid; Pixieset families finish here · owner

## Build
- 2026-11-14 · Keep the custom site, trimmed · Carlos
- 2026-11-14 · Tailwind v4 migration, tokens first, after the cuts · Carlos
- 2026-11-14 · Texting manual until a business line and lawyer-OK consent · Carlos
- 2026-11-14 · Spanish stays live; fix the /es defects · Carlos
- 2026-11-14 · Seasonal themes: one data entry each, switched by hand · Carlos
- 2026-11-14 · Migrations run in the production build; a failure stops the deploy · brief 01
- 2026-11-14 · Failure alerts + daily health email → ALERT_EMAIL (support@) · owner
- 2026-10-15 · /admin: chalkboard design, no light/dark mode, no site footer (Nov 24) · owner
- 2026-10-22 · Chalk drawings: always whole, never on letters, buttons or photos · owner
- 2026-11-09 · Empty Spanish fields fill from English on save (owner marketing text) · owner
- 2026-11-10 · Shoot videos: links in our player · owner
- 2026-11-11 · Signed releases never change (new words = new version); v5: website, IG apart · owner
- 2026-11-16 · Home = ad page + own title; portfolio = /portfolio · owner
- 2026-11-30 · Reviews: 2 per slide; page's language first, top per language (12-19) · owner
- 2026-11-13 · Customer copy never says we shoot elsewhere; a closed day is "not available" · owner
- 2026-11-19 · Leads open on Confirmed; Past after 10 d; emails log; DMs: booking link · owner
- 2026-11-19 · Pay link: baby's age required; boy/girl optional (required on link form) · owner
- 2026-11-20 · Day-before email; photo extras (RAW too); edits 3–5 days (11-29) · owner
- 2026-11-11 · Valentine's theme Feb 1 – Mar 1 yearly, switched by hand · owner
- 2026-11-21 · Carlos builds the site; "ask the owner" means ask Carlos · Carlos
- 2026-11-23 · Chalk intro each home load · owner
- 2026-11-24 · Signature poses; looks; Cream, Wooden out; 11-25 reminders: looks, backdrop · owner
- 2026-11-21 · Seasonal boxes cut (#26), /admin one 11-28 · Carlos
- 2026-11-29 · Tiny Life: no backdrops, last, own release; add-on +45 min; >5 people +$75; Apple Maps · owner
- 2026-11-14 · Confirmed requests book by ZIP; rest on /backdrop · brief 02
- 2026-11-14 · "Text me" wording owner-OK; release at the end, in Terms + Privacy (11-29) · owner
- 2026-12-03 · Top photo 3:2; photos drag; 12-13 Candid photos · owner
- 2026-12-13 · Tiny Life: final video once paid; greeting, reminders; peek RAW, final JPG · owner
- 2026-12-14 · /book: saved copy if Outlook slow; candid box; chose again → "Their picks updated" · owner
- 2026-12-15 · 1 prop/look after Cozy Wrap; extra look $75 + 5 photos; twins $125; Full gallery
  + RAW: per family; admin: no site header · owner
- 2026-12-16 · Admin Layout A; To do by date; day 5; 12-24 Coming up: Dashboard; 12-25 code link · owner
- 2026-12-17 · Review asks in every after-session step; 1 reminder; no gifts · owner
- 2026-12-18 · Helpers: own login; Families only; owner assigns edits; late picks: New picks; cents back; 1.5/2.5/3.5/3 h · owner
- 2026-12-19 · Galleries: lanes; family screen; rounds; plain folders; Clean up; 30d; 2-wk ages; 12-20 1 Send; lead tabs; no movie (0081, v5); Want more?; 12-26 pay first; 1 B&W free; 12-27 Leads backdrops; two parents: 1 list or split · owner
