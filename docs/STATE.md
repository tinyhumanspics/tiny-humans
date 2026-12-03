# State (Dec 3, 2026: top photo 3:2; photos newest first)

From Nov 21 Carlos builds the site: wherever AGENTS.md or a brief says "ask the owner", ask Carlos.

## Live now
- Site EN + /es. Briefs 01–05 and 05b done. Ads relaunch after OWNER-ACTIONS 7–9.
- Owner (Nov 23–30): intro each home load; Shoots: Signature poses, Family photos; bundle looks on cards + /book;
  prop ideas; dashboard For/During month, Coming up buttons, email problems list. Cream +
  Wooden retired; Blue Aura navy; darkGreen = Sage. Release v3: BTS photos (no faces), Yes/No on each
  choice, signed before we leave; Terms + Privacy promise it (nothing posted without consent).
  Pricing: Quick changes (save all). Edits in 3–5 days. Bundle cards: same height, 4 in a row
  ≥ 1280 px, 2 × 2 ≥ 700 px. Leads: View details = the family's folder (?lead=&tab=); "Email the extras link";
  "New release to sign" link (/waiver/sign) when the release changed since they signed (keep it). Apple Maps links.
- Reviews (home, /es, ad page): 2 per slide (stacked on phones), swipe or arrows + dots; 6 newest picked.
- /admin Little Moments: newest first; drag by the grip, or Edit → To the top.
- Tiny Life at Home (Nov 29): 4th bundle, no backdrops (feature → setupsOf 0), last, "New" till
  badge_ends_on; film + photos in 5 days; own release; after paying: family name, people (+$75 over 5), who's joining. Add-on `film` on newborn bundles: +$199, +45 min (calendar), +10 photos; /admin Pricing edits it.
- Ad page /home-sweet-home (+/es): no menu, H1 by `?c=a|b|c`, 2-line review. Top photo 3:2.
- Travel: ZIP estimate only (no map service logo); brief 3 shelved: plan/shelved/*.patch.
- /book: bundle radio rows, 2-column times, screen 2 a form. Help line: "Best when baby is 2–4 weeks old." Ages ≤ 1 year.
- Pay link (#22): $50 first; then the same page asks home + ages (required) + backdrops; saves rebuild
  the Outlook event. Reminders ask for home + ages until saved.

## Next
- 05b acceptance: measure the 4 first screens at 390 × 664 (10% Christmas Offer till Dec 21).
- Then wait for Carlos's updated brief 06 (+ pre-render/page speed).

## First phone screen at 390 × 664 (iPhone WebKit, production)
- Nov 24: /book month header ~750 from the menu, ~640 from a card; /book 655 / 635: re-measure after changes.
- Dec 3: 3:2 photo (260 px): first screen ends after the price line (owner OK).

## Waiting on owner (Carlos)
- Adrian: /admin → Pricing (05b steps 1–2).
- Spanish review: docs/spanish-review.md, newest first.
- /admin → Photos: "Big top photo"; rename "IMG 7378", "UPDATED 10", "Adrian BTS", "Alondra BTS"; Spanish photo
  names ("manda" → "manta"; accents in "Bebé", "Detrás", "Cálido").
- Dec 10 booking's address: their link/Prepare page, or an /admin "Edit address" (owner picks).
- Policy words ("your baby sets the pace" in hero subs) → brief 06.
- plan/OWNER-ACTIONS.md 7–13. Feb 1 → Valentine's theme, back Mar 1. CSP: enforce after reading `csp` logs.

## Watch out (details: grep docs/archive/CLAUDE-2026-11.md)
- Request bookings: location_address "FL 33139" (homeOf), baby_age "". CSS modules until brief 07.
- Pay-link bookings confirm before the home is saved: the confirmation email shows its "Prepare" block (no ages).
- Database-only objects: bookings.blocked_until + bookings_no_overlap (0015), waiver trigger (0023),
  shoot_inspo.who (0025), shoot_sections + shoot_inspo.section_id (0033). Never `drizzle-kit push`.
- Migrations: `npm run db:generate`, add-only, safe twice (drops: owner OK + `-- destructive-ok:`).
- ADMIN_SESSION_SECRET signs pay, due-date, extras and waiver links: never rotate it.
- iCloud folder: never git stash/switch there (use a worktree). Owner's dev server on :3000: stop yours by port.
  `next dev` may append to AGENTS.md (agent rules): revert it. docs/DECISIONS.md is at 6 KB: shorten as you add.
- e2e: reduced motion (intro spec opts out); hydrated() first; calendarReady(); a day per browser; no Spanish, Pixel
  or database. Fixture dates age: date by today. Run unit tests after docs edits too.
