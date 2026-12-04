# State (Dec 4, 2026: brief 09 sessions 1–3 on its branch)

From Nov 21 Carlos builds the site: wherever AGENTS.md or a brief says "ask the owner", ask Carlos.

## Live now
- Site EN + /es. Briefs 01–05 and 05b done. Ads relaunch after OWNER-ACTIONS 7–9.
- Owner (Nov 23–30): intro each home load; Shoots: Signature poses, Family photos; bundle looks; prop ideas;
  dashboard For/During month, Coming up, email problems. Cream + Wooden out; Blue Aura navy; darkGreen = Sage.
  Release v3: BTS (no faces), Yes/No each, signed before we leave; Terms + Privacy promise it.
  Pricing: Quick changes. Edits in 3–5 days. Bundle cards: same height. Leads: View details (?lead=&tab=);
  "Email the extras link"; "New release to sign" link (/waiver/sign) when the release changed (keep it).
- Reviews slider (home, /es, ad page): 2 per slide, 6 newest.
- /admin Little Moments: newest first; drag by the grip, or Edit → To the top.
- Tiny Life at Home: 4th bundle, no backdrops (setupsOf 0), last, "New" till badge_ends_on; film + photos in
  5 days; own release; people +$75 over 5. Add-on `film`: +$199, +45 min, +10 photos (/admin Pricing).
- Ad page /home-sweet-home (+/es): no menu, H1 by `?c=a|b|c`, 2-line review. Top photo 3:2.
- Travel: ZIP estimate only (no map service logo); brief 3 shelved: plan/shelved/*.patch.
- /book: bundle radio rows, 2-column times, screen 2 a form; "Best when baby is 2–4 weeks old." Ages ≤ 1 year.
- Pay link (#22): $50 first, then home + ages (required) + backdrops; saves rebuild the Outlook event.

## In progress: brief 09 client gallery (branch feat/client-gallery, local, not pushed)
- Sessions 1–2 (0053): OneDrive folder on confirmation, Settings switch; /gallery code login, watermarked
  sneak peek, hearts up to the limit (+ extras), send → Their picks + owner email; card boxes.
- Session 3 (0054): "3 · Deliver" from Finished pictures (cover, note, 90 days); final page: hearts, downloads
  once paid, Share with family (/g/<token>, view only); "extras ready" email.
- Next: session 4 (day-90 close, 7-day reminder, closed page, Terms). Preview: claude.ai/artifact/WeYgtR9K5CtB45dyLDJGim

## Next on main
- 05b: measure 4 first screens at 390 × 664 (/book after changes). Then Carlos's brief 06.

## Waiting on owner (Carlos)
- Brief 09 at push: GALLERY_SESSION_SECRET in Vercel; OneDrive test = Make it now on a card.
  Final-page review card (needs a signed review link): owner OK?
- Adrian: /admin → Pricing (05b steps 1–2).
- Spanish review: docs/spanish-review.md, newest first.
- /admin → Photos: "Big top photo"; rename "IMG 7378", "UPDATED 10", "Adrian BTS", "Alondra BTS"; Spanish photo
  names ("manda" → "manta"; accents in "Bebé", "Detrás", "Cálido").
- Dec 10 booking's address: their link/Prepare page, or an /admin "Edit address" (owner picks).
- Policy words ("your baby sets the pace" in hero subs) → brief 06.
- plan/OWNER-ACTIONS.md 7–13. Feb 1 → Valentine's theme, back Mar 1. CSP: enforce after reading `csp` logs.

## Watch out (details: grep docs/archive/CLAUDE-2026-11.md)
- Request bookings: location_address "FL 33139" (homeOf), baby_age "". CSS modules until brief 07.
- Pay-link bookings confirm before the home is saved: the email shows its "Prepare" block (no ages).
- Database-only objects: bookings.blocked_until + bookings_no_overlap (0015), waiver trigger (0023),
  shoot_inspo.who (0025), shoot_sections + shoot_inspo.section_id (0033). Never `drizzle-kit push`.
- Migrations: `npm run db:generate`, add-only, safe twice (drops: owner OK + `-- destructive-ok:`).
- ADMIN_SESSION_SECRET signs pay, due-date, extras and waiver links: never rotate it.
- iCloud folder: never git stash/switch there (use a worktree). Owner's dev server on :3000: stop yours by port.
  `next dev` may append to AGENTS.md (agent rules): revert it. docs/DECISIONS.md is at 6 KB: shorten as you add.
- e2e: reduced motion (intro spec opts out); hydrated() first; calendarReady(); a day per browser; no Spanish, Pixel
  or database. Fixture dates age: date by today. Run unit tests after docs edits too.
