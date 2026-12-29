import "server-only";
import { MockBookingProvider } from "./mock-provider";
import { providerMode, type ProviderMode } from "./mode";
import { OutlookBookingProvider } from "./outlook-provider";
import { getAvailabilityRules } from "@/lib/availability/server";
import { serverPricing } from "@/lib/pricing/server";
import type { BookingProvider } from "./types";

let instance: { mode: ProviderMode; provider: BookingProvider } | null = null;

/** Server-side booking provider (used by the API routes and future admin tools). */
export function getBookingProvider(): BookingProvider {
  const mode = providerMode();
  if (!instance || instance.mode !== mode) {
    instance = { mode, provider: mode === "outlook" ? new OutlookBookingProvider() : new MockBookingProvider(getAvailabilityRules, serverPricing) };
  }
  return instance.provider;
}
