import "server-only";

/**
 * The Microsoft account whose Outlook calendar holds the sessions and whose OneDrive holds the client folders, by its
 * main address: Microsoft Graph doesn't find a user by an alias. Owner, Dec 18: hello@ became an alias of admin@ and
 * every client folder looked "gone"; the old OUTLOOK_MAILBOX / OUTLOOK_CALENDAR_USER settings in Vercel still said
 * hello@, so the account lives here now, not in a setting.
 */
export const MICROSOFT_ACCOUNT = "admin@tinyhumans.photography";

/** Microsoft settings (server only, never NEXT_PUBLIC). */
export function microsoftConfig() {
  return {
    tenantId: process.env.MICROSOFT_TENANT_ID ?? "",
    clientId: process.env.MICROSOFT_CLIENT_ID ?? "",
    clientSecret: process.env.MICROSOFT_CLIENT_SECRET ?? "",
    mailbox: MICROSOFT_ACCOUNT,
    calendarUser: MICROSOFT_ACCOUNT,
  };
}

export function isMicrosoftConfigured(): boolean {
  const c = microsoftConfig();
  return Boolean(c.tenantId && c.clientId && c.clientSecret);
}
