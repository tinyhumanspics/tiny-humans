import type { Metadata } from "next";
import PayStatus, { PAY_STATES, type PayState } from "@/features/after-session/PayStatus";
import es from "@/messages/es.json";
import { paidPageReview } from "@/lib/reviews/server";

export const metadata: Metadata = { title: es.pay.metaTitle, robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function PayStatusPage({ searchParams }: { searchParams: Promise<{ s?: string; rb?: string; rk?: string; g?: string }> }) {
  const { s, rb, rk, g } = await searchParams;
  const state: PayState = (PAY_STATES as readonly string[]).includes(s ?? "") ? (s as PayState) : "invalid";
  const reviewUrl = state === "paid" ? await paidPageReview(rb, rk, "es") : null;
  return <main id="top"><PayStatus state={state} locale="es" messages={es.pay} reviewUrl={reviewUrl} gallery={g === "1" && (state === "paid" || state === "cancelled")} /></main>;
}
