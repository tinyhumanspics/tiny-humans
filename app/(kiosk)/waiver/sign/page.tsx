import type { Metadata } from "next";
import { site } from "@/config/site";
import WaiverKiosk, { type ResignWords } from "@/features/waiver/WaiverKiosk";
import en from "@/messages/en.json";
import es from "@/messages/es.json";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Photo and video release · Tiny Humans", robots: { index: false, follow: false } };

type Search = Promise<{ b?: string | string[]; s?: string | string[]; gallery?: string | string[] }>;

const filled = (w: ResignWords): ResignWords => Object.fromEntries(Object.entries(w).map(([k, v]) => [k, v.replace("{phone}", site.contact.phone)])) as unknown as ResignWords;
const WORDS = { en: filled(en.waiverPage.resign), es: filled(es.waiverPage.resign) };

/**
 * /waiver/sign?b=…&s=…: the re-sign link (owner, Nov 29: first for the Nov 28 families, then for every future change of
 * the release). A family who signed an older version signs the current one on their phone, starting in the language
 * they booked in. From their gallery (the second ask, owner, Dec 13): &gallery=<language>. No site menu, no tracking (the kiosk layout; the link carries a secret).
 */
export default async function Page({ searchParams }: { searchParams: Search }) {
  const q = await searchParams;
  const reference = typeof q.b === "string" ? q.b : "";
  const signature = typeof q.s === "string" ? q.s : "";
  return <WaiverKiosk reference={reference} link={{ signature, words: WORDS, gallery: q.gallery === "en" || q.gallery === "es" ? q.gallery : undefined }} />;
}
