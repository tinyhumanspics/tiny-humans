import "server-only";

/**
 * Microsoft settings from environment variables (server only, never NEXT_PUBLIC). The account is addressed by its
 * main address: Microsoft Graph doesn't find a user by an alias (owner, Dec 18: hello@ became an alias of admin@,
 * and OneDrive folders looked "gone").
 */
const ACCOUNT = "admin@tinyhumans.photography";
export function microsoftConfig() {
  return {
    tenantId: process.env.MICROSOFT_TENANT_ID ?? "",
    clientId: process.env.MICROSOFT_CLIENT_ID ?? "",
    clientSecret: process.env.MICROSOFT_CLIENT_SECRET ?? "",
    mailbox: process.env.OUTLOOK_MAILBOX || ACCOUNT,
    calendarUser: process.env.OUTLOOK_CALENDAR_USER || process.env.OUTLOOK_MAILBOX || ACCOUNT,
  };
}

export function isMicrosoftConfigured(): boolean {
  const c = microsoftConfig();
  return Boolean(c.tenantId && c.clientId && c.clientSecret);
}
