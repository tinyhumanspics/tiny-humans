/**
 * People the owner adds use Families only (owner, Dec 18: "Families only"): Requests, Leads, Galleries and Shoots, with each
 * family's gallery (download their picks, deliver, the gallery emails). Not the dashboard, To do, Booking (prices,
 * availability, quotes) or Website (photos, theme, settings). The proxy refuses every other owner API for them, so
 * hiding the menu isn't the only lock.
 */
/** Signing in and out works for everyone (exactly these: "Sign out all other devices" is the owner's). */
const OPEN = ["/api/admin/session", "/api/admin/logout", "/api/admin/login", "/api/admin/passkeys/available", "/api/admin/passkeys/login", "/api/admin/passkeys/login/options", "/api/admin/people/join"];
/** What Requests, Leads (and each family's release), Galleries (owner, Dec 19) and Shoots use. */
const FAMILIES = [
  "/api/admin/requests",
  "/api/admin/booking/slots",
  "/api/admin/leads",
  "/api/admin/due-dates",
  "/api/admin/client-gallery",
  "/api/admin/galleries",
  "/api/admin/waiver",
  "/api/admin/todos/calendar",
  "/api/admin/shoots",
];
/** Read, never change: the site's look (every page loads it) and whether the client gallery is on. */
const READ_ONLY = ["/api/admin/settings", "/api/admin/client-gallery/settings"];
/** The owner's own, even inside an allowed area: Settings → Try it with a test family. */
const OWNER = ["/api/admin/client-gallery/test"];

const under = (path: string, list: string[]) => list.some((p) => path === p || path.startsWith(`${p}/`));

export function personMayUse(path: string, method: string): boolean {
  if (OPEN.includes(path)) return true;
  if (under(path, OWNER)) return false;
  if (READ_ONLY.includes(path)) return method === "GET" || method === "HEAD";
  return under(path, FAMILIES);
}

/** A session cookie of someone the owner added ("<expiry>.<epoch>.<person id>.<signature>"); checked properly later. */
export const isPersonCookie = (value: string | undefined) => (value?.split(".").length ?? 0) === 4;
