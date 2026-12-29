import "server-only";
import { log } from "@/lib/log";
import { isMicrosoftConfigured } from "@/lib/microsoft/config";

export type ProviderMode = "mock" | "outlook";

/** BOOKING_PROVIDER=mock (default) or BOOKING_PROVIDER=outlook. */
export function providerMode(): ProviderMode {
  const v = (process.env.BOOKING_PROVIDER ?? "mock").trim().toLowerCase();
  if (v !== "mock" && v !== "outlook") log.warn("booking", "Unknown BOOKING_PROVIDER, using mock", { value: v });
  return v === "outlook" ? "outlook" : "mock";
}

/** The owner's own to-dos and the due dates go in the Outlook calendar only where the site books into it (never in tests or on a laptop). */
export const calendarOn = () => providerMode() === "outlook" && isMicrosoftConfigured();
