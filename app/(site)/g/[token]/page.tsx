import type { Metadata } from "next";
import en from "@/messages/en.json";
import FamilyLink from "@/features/gallery/FamilyLink";
import { linkViewOf } from "@/lib/gallery/link-page";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: en.familyLink.metaTitle, robots: { index: false, follow: false }, referrer: "no-referrer" };

/** The family link (brief 09): the finished photos, view only, for grandparents and family. Not indexed, no Pixel. */
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const view = await linkViewOf(token);
  const g = en.gallery;
  return (
    <main id="top">
      <FamilyLink view={view} token={token} locale="en" m={en.familyLink} lb={{ back: g.back, prev: g.prev, next: g.next, openPhoto: g.openPhoto, noteFrom: g.noteFrom, photos: g.photos, video: g.video, play: g.play, videoFail: g.videoFail }} />
    </main>
  );
}
