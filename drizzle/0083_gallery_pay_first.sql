-- Owner, Dec 26: while a family still owes their balance, their sneak peek shows small previews and hearts; opening a
-- photo big, sending their picks and downloading wait until they pay. On for everyone; the owner turns it off for a
-- family on their gallery screen (e.g. they paid by cash or Zelle, which the site can't see).
ALTER TABLE "galleries" ADD COLUMN IF NOT EXISTS "pay_first" boolean DEFAULT true NOT NULL;
