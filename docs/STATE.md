# State (Dec 26, 2026)

From Nov 21 Carlos builds the site: where AGENTS.md or a brief says "ask the owner", ask Carlos.

## Live now
- Site EN + /es. Briefs 01–05b done. Ads relaunch after OWNER-ACTIONS 7–9.
- Owner: intro each load; Shoots: poses, Family photos; looks; dashboard: Coming up on top. Aura navy; darkGreen = Sage.
  Release v5: web, IG apart.
  A no: asked again in /gallery after picks (0060). Edits in 3–5 days. Leads: tabs + photos (?lead=);
  "Email the extras link"; "New release to sign" (/waiver/sign) if it changed.
- /portfolio: Baby | Candid per theme. /admin Layout A (Dec 16): bottom bar / rail; To do (0069) from
  bookings (picks → deliver day 5 + .ics) + own (+; a day → Outlook, free); by date, Done tab; no BTS.
- Tiny Life at Home: no backdrops (setupsOf 0), "New" till badge_ends_on; photos in 5 days; own release;
  +$75 over 5. 0081: no movie (booked ones keep it); cheapest first; add-on `film` = candid photos.
- Small cents; 1.5/2.5/3.5/3 h (0080). Helpers (0072): Settings → People;
  email + password; Families only (lib/admin/families-only.ts); Who edits → To edit.
- Review asks (Dec 17): stars in emails; pay email + paid page; /gallery; 1 reminder (cron); "Text review link".
  Top review per language (0076): Settings → Reviews on the website.
- /home-sweet-home: H1 `?c=a|b|c`. Travel: ZIP only. /book: "Have a code?" (ads: ?code= on any page); candid box; Ages ≤ 1 yr; copy (0058).
- Pay link (#22): $50, then home, ages, backdrops; 1 prop/look after Cozy Wrap (0061-62); extra look
  $75 + 5 photos. Paid → top-up (0067).

## Client gallery (brief 09, live Dec 4, switch on; a Pixieset family can finish here: 0057)
- 1–2 (0053): OneDrive folder on confirmation; /gallery code login, watermarked sneak peek (RAW ok),
  hearts up to the limit (+ extras), send → Their picks + owner email. 3 (0054): Deliver from Finished pictures;
  final page: hearts, downloads once paid, /g/<token>, "extras ready" email. 4: logo until paid,
  review card, cron: "closes in 7 days" + day-30 close, Terms promise.
  0055 test family, "Open 30 more days"; 40% mark; "Send … again".
- Video (0059): booked with a movie line: "Finalized video"; /gallery Photos | Video once paid.
- 0068: Full gallery; downloads. Dec 20: 1 Send; B&W 1 free, then $5, asked once (0082, 0084; paid:
  "Send and pay"); "Want more photos?" → /extras.
- Dec 26: balance due: no big photos, send, RAW (0083; switch).
- Dec 18: file no.; "Reopen sneak peek" (delivered: +N → New picks, 0074).
- Dec 19: Families → Galleries; rounds (0077), one Reopen + text; plain folder names. Clean up (0078).

## Next on main
- 05b: measure 4 first screens at 390 × 664 (/book after changes). Then brief 06.

## Waiting on owner (Carlos)
- Adrian: /admin → Pricing (05b steps 1–2).
- Spanish: docs/spanish-review.md.
- /admin → Photos: "Big top photo"; rename "IMG 7378", "UPDATED 10", "Adrian/Alondra BTS"; Spanish photo
  names ("manda" → "manta"; accents in "Bebé", "Detrás", "Cálido").
- Dec 10 booking's address: Prepare or "Edit address".
- Policy words → brief 06. OWNER-ACTIONS 7–13. Feb 1 → Valentine's, back Mar 1. CSP: enforce after `csp` logs.

## Watch out (details: grep docs/archive/CLAUDE-2026-11.md)
- Request bookings: "FL 33139", baby_age "". CSS modules until brief 07.
- Pay-link bookings confirm before the home is saved.
- DB-only objects: bookings.blocked_until + bookings_no_overlap (0015), waiver trigger (0023),
  shoot_inspo.who (0025), shoot_sections + shoot_inspo.section_id (0033). Never `drizzle-kit push`.
- Migrations: `npm run db:generate`, add-only, safe twice (drops: OK + `-- destructive-ok:`).
- ADMIN_SESSION_SECRET signs pay, due-date, extras and waiver links: never rotate it.
- Microsoft: admin@ in lib/microsoft/config.ts (hello@ = alias; Graph needs the main).
- iCloud folder: no stash/switch (worktree). Owner's: :3000. `next dev` edits
  AGENTS.md: revert. DECISIONS.md at 6 KB: shorten.
- e2e: reduced motion; hydrated(); calendarReady(); no Pixel, DB. Fixture dates age. Unit tests after docs edits.
