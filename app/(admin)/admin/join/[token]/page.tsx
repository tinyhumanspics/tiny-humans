import type { Metadata } from "next";
import JoinOwnerArea from "@/features/admin/JoinOwnerArea";

export const metadata: Metadata = { title: "Choose your password · Owner area", robots: { index: false, follow: false }, referrer: "no-referrer" };

/** Someone the owner added (owner, Dec 18): their link from the invite email, to choose a password. */
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  return (
    <main id="top" className="container">
      <JoinOwnerArea token={(await params).token} />
    </main>
  );
}
