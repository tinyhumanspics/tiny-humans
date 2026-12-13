import type { Metadata } from "next";
import es from "@/messages/es.json";
import FamilyLink from "@/features/gallery/FamilyLink";
import { linkViewOf } from "@/lib/gallery/link-page";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: es.familyLink.metaTitle, robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const view = await linkViewOf(token);
  const g = es.gallery;
  return (
    <main id="top">
      <FamilyLink view={view} token={token} locale="es" m={es.familyLink} lb={{ back: g.back, prev: g.prev, next: g.next, openPhoto: g.openPhoto, noteFrom: g.noteFrom, photos: g.photos, video: g.video, play: g.play, videoFail: g.videoFail }} />
    </main>
  );
}
