# State (Dec 18, 2026)

From Nov 21 Carlos builds the site: where AGENTS.md or a brief says "ask the owner", ask Carlos.

## Live now
- Site EN + /es. Briefs 01–05b done. Ads relaunch after OWNER-ACTIONS 7–9.
- Owner (Nov 23–30): intro each load; Shoots: poses, Family photos; looks; dashboard For/During,
  Slots (Coming up → To do). Aura navy; darkGreen = Sage.
  Release v5: website, IG apart, yes / no face / no; BTS, ads.
  A no: asked again in /gallery after picks (0060). Edits in 3–5 days. Leads: details (?lead=&tab=);
  "Email the extras link"; "New release to sign" link (/waiver/sign) if the release changed.
- /portfolio: Baby | Candid per theme. /admin Layout A (Dec 16): bottom bar / rail; To do (0069) from
  bookings (picks → deliver day 5 + .ics) + own (+; a day → Outlook, free); by date, Done tab; no BTS.
- Tiny Life at Home: 4th bundle, no backdrops (setupsOf 0), "New" till badge_ends_on; film + photos in 5 days;
  own release; people +$75 over 5. Add-on `film` +$199, +45 min, +10 photos (+Leads, Due dates).
- % off/codes: whole $, round down (0070).
- Review asks (Dec 17): stars in peek/gallery emails; pay email + paid page after the session; /gallery;
  1 reminder 7–10 days after the gallery email (cron); Leads "Text review link".
- /home-sweet-home: no menu, H1 `?c=a|b|c`. Travel: ZIP only; brief 3 in plan/shelved.
- /book: candid box (Photos → Big box), 2-col times; Ages ≤ 1 yr; Outlook slow → saved copy (0058) or Try again.
- Pay link (#22): $50, then home, ages, backdrops; 1 prop/look after Cozy Wrap (0061-62); extra prop =
  extra look $75 + 5 photos. Paid → top-up (0067).

## Client gallery (brief 09, live Dec 4, switch on; a Pixieset family can finish here: 0057)
- 1–2 (0053): OneDrive folder on confirmation; /gallery code login, watermarked sneak peek (RAW ok),
  hearts up to the limit (+ extras), send → Their picks + owner email. 3 (0054): Deliver from Finished pictures;
  final page: hearts, downloads once paid, /g/<token>, "extras ready" email. 4: logo until paid,
  review card, cron: "closes in 7 days" + day-90 close, Terms promise.
  0055 test family, "Open 30 more days"; 0056 switch on; 40% mark; daily folders; "Send … again".
- Video (0059): Tiny Life (not add-on): "Finalized video"; /gallery Photos | Video once paid.
- 0068: Full gallery switch; downloads on/off; RAW once ticked + email.
- Dec 18: file no. under peek photos; "Reopen sneak peek" (Picks, Deliver).

## Next on main
- 05b: measure 4 first screens at 390 × 664 (/book after changes). Then brief 06.

## Waiting on owner (Carlos)
- Adrian: /admin → Pricing (05b steps 1–2).
- Spanish review: docs/spanish-review.md (+ Dec 17 review asks).
- /admin → Photos: "Big top photo"; rename "IMG 7378", "UPDATED 10", "Adrian/Alondra BTS"; Spanish photo
  names ("manda" → "manta"; accents in "Bebé", "Detrás", "Cálido").
- Dec 10 booking's address: their Prepare page, or /admin "Edit address".
- Policy words → brief 06.
- plan/OWNER-ACTIONS.md 7–13. Feb 1 → Valentine's theme, back Mar 1. CSP: enforce after reading `csp` logs.

## Watch out (details: grep docs/archive/CLAUDE-2026-11.md)
- Request bookings: address "FL 33139" (homeOf), baby_age "". CSS modules until brief 07.
- Pay-link bookings confirm before the home is saved: the email shows "Prepare" (no ages).
- DB-only objects: bookings.blocked_until + bookings_no_overlap (0015), waiver trigger (0023),
  shoot_inspo.who (0025), shoot_sections + shoot_inspo.section_id (0033). Never `drizzle-kit push`.
- Migrations: `npm run db:generate`, add-only, safe twice (drops: OK + `-- destructive-ok:`).
- ADMIN_SESSION_SECRET signs pay, due-date, extras and waiver links: never rotate it.
- iCloud folder: never git stash/switch there (use a worktree). Owner's dev server on :3000: stop yours by port.
  `next dev` may append to AGENTS.md: revert it. DECISIONS.md is at 6 KB: shorten as you add.
- e2e: reduced motion; hydrated() first; calendarReady(); a day per browser; no Spanish, Pixel or DB.
  Fixture dates age: date by today. Run unit tests after docs edits.
