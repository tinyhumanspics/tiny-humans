import type { Metadata } from "next";
import en from "@/messages/en.json";
import GalleryApp from "@/features/gallery/GalleryApp";

export const metadata: Metadata = { title: en.gallery.metaTitle, robots: { index: false, follow: false }, referrer: "no-referrer" };

/** The client gallery (brief 09): sign in with email + code, then the family's own photos. Not indexed, no Pixel. */
export default function Page() {
  return (
    <main id="top">
      <GalleryApp locale="en" messages={en.gallery} />
    </main>
  );
}
