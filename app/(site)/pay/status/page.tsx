import type { Metadata } from "next";
import en from "@/messages/en.json";
import PayStatus, { PAY_STATES, type PayState } from "@/features/after-session/PayStatus";
import { paidPageReview } from "@/lib/reviews/server";

export const metadata: Metadata = {
  title: en.pay.metaTitle,
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/** /pay/status?s=paid|already|nothing|cancelled|invalid|error (paid after the session: &rb=<reference>&rk=<signature>, the review ask; &g=1: their gallery is open, so back to their photos) */
export default async function PayStatusPage({ searchParams }: { searchParams: Promise<{ s?: string; rb?: string; rk?: string; g?: string }> }) {
  const { s, rb, rk, g } = await searchParams;
  const state: PayState = (PAY_STATES as readonly string[]).includes(s ?? "") ? (s as PayState) : "invalid";
  const reviewUrl = state === "paid" ? await paidPageReview(rb, rk, "en") : null;
  return (
    <main id="top">
      <PayStatus state={state} locale="en" messages={en.pay} reviewUrl={reviewUrl} gallery={g === "1" && (state === "paid" || state === "cancelled")} />
    </main>
  );
}
