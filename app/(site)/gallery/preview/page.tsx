import type { Metadata } from "next";
import en from "@/messages/en.json";
import GalleryPreview from "@/features/gallery/GalleryPreview";

export const metadata: Metadata = { title: en.gallery.metaTitle, robots: { index: false, follow: false }, referrer: "no-referrer" };

/** "See what they see" (owner, Dec 17): a family's gallery as they get it, for the owner signed in to /admin. */
export default function Page() {
  return (
    <main id="top">
      <GalleryPreview locale="en" messages={en.gallery} />
    </main>
  );
}
