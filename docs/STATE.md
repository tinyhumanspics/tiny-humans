# State (Nov 29, 2026: Tiny Life at Home + its add-on live; brief 05b built)

From Nov 21 Carlos builds the site: wherever AGENTS.md or a brief says "ask the owner", ask Carlos.

## Live now
- Site EN + /es. Briefs 01–05 and 05b done. Ads relaunch after OWNER-ACTIONS 7–9.
- Owner (Nov 23–29): intro each home load; Shoots: Signature poses, Family photos; bundle looks on cards + /book;
  prop ideas; dashboard For/During month, Coming up buttons (Shoot day → day sheet), email problems list. Cream +
  Wooden retired; Blue Aura navy; darkGreen = Sage. Release v2 + BTS photos (no faces), signed before we leave.
  Pricing: Quick changes (save all). Edits in 3–5 days (was 72 h). Bundle cards: same height, 4 in a row
  from 1280 px (wider than the column), 2 × 2 from 700 px; bigger label.
- Tiny Life at Home (Nov 29): 4th bundle, no backdrops ("No backdrops" feature → setupsOf 0), last, "New" till
  badge_ends_on; film + photos in 5 days; own release (film); after paying: family name, people (+$75 over 5),
  who's joining. Add-on `film` on newborn bundles: +$199, +45 min (calendar), +10 photos; /admin Pricing edits it.
- Ad page /home-sweet-home (+/es): no menu, H1 by `?c=a|b|c`, 200 px photo, 2-line review.
  /es price line: "Traslado gratis hasta 30 millas…" (30 free mi, then $1.50/mi).
- /book: bundle radio rows, 2-column times, screen 2 a form. Help line: "Best when baby is 2–4 weeks old." Ages ≤ 1 year.
- Pay link (#22): the $50 first; after paying, the same page asks home + ages (required) + backdrops, each a form;
  saves rebuild the Outlook event; owner email/text name the new order.
  Reminders ask for home + ages (button to the link) until saved.
- Every Lead carries `lead_source` ("website" / "booking_link"): CAPI, Pixel and the CAPI log line.

## Next
- 05b acceptance: measure the 4 first screens at 390 × 664 (10% Christmas Offer till Dec 21).
- Leads "Email the extras link" (reopens the page): built, waiting for owner OK (commit 4f86634).
- Then wait for Carlos's updated brief 06 (+ pre-render/page speed).

## First phone screen at 390 × 664 (iPhone WebKit, production; fold 664)
- Nov 24: /book month header ~750 from the menu, ~640 from a card. Ad page 660 (/es) / 660; /book 655 / 635:
  4–9 px to spare, re-measure after copy or bundle changes.

## Waiting on owner (Carlos)
- Adrian, /admin → Pricing (05b owner steps 1–2): new bundle prices/hours/photos; Spanish features.
- Spanish review: docs/spanish-review.md (Adrian or Alondra), newest first.
- /admin → Photos: "Big top photo"; rename "IMG 7378", "UPDATED 10", "Adrian BTS", "Alondra BTS"; Spanish photo
  names ("manda" → "manta"; accents in "Bebé", "Detrás", "Cálido").
- Geraldine (Dec 10): her address via her link/Prepare page, or an /admin "Edit address" (owner to pick).
- Policy words ("your baby sets the pace" in hero subs) → brief 06.
- plan/OWNER-ACTIONS.md 7–13. Feb 1 → Valentine's theme, back Mar 1. CSP: enforce after reading `csp` logs.

## Watch out (details: grep docs/archive/CLAUDE-2026-11.md)
- Request bookings: location_address "FL 33139" (homeOf), baby_age "". CSS modules until brief 07.
- Pay-link bookings confirm before the home is saved: the confirmation email shows its "Prepare" block (no ages).
- Database-only objects: bookings.blocked_until + bookings_no_overlap (0015), waiver trigger (0023),
  shoot_inspo.who (0025), shoot_sections + shoot_inspo.section_id (0033). Never `drizzle-kit push`.
- Migrations: `npm run db:generate`, add-only, safe twice (drops: owner OK + `-- destructive-ok:`).
- ADMIN_SESSION_SECRET signs pay, due-date, extras and waiver-copy links: never rotate it.
- iCloud folder: never git stash/switch there (use a worktree). Owner's dev server on :3000: stop yours by port.
  `next dev` may append to AGENTS.md (agent rules): revert it. docs/DECISIONS.md is at 6 KB: shorten as you add.
- e2e: reduced motion (intro spec opts out); hydrated() first; calendarReady(); a day per browser; no Spanish, Pixel
  or database. Fixture dates age: date by today. Run unit tests after docs edits too.
