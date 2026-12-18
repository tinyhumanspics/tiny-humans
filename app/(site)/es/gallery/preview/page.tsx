import type { Metadata } from "next";
import es from "@/messages/es.json";
import GalleryPreview from "@/features/gallery/GalleryPreview";

export const metadata: Metadata = { title: es.gallery.metaTitle, robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function Page() {
  return (
    <main id="top">
      <GalleryPreview locale="es" messages={es.gallery} />
    </main>
  );
}
