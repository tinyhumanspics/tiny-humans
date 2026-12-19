import type { Metadata } from "next";
import AdminApp from "@/features/admin/AdminApp";

export const metadata: Metadata = { title: "Gallery · Galleries · Owner area", robots: { index: false, follow: false } };

/** Owner area: one family's gallery (owner, Dec 19). `reference` = their booking reference (checked by the API). */
export default async function Page({ params }: { params: Promise<{ reference: string }> }) {
  const { reference } = await params;
  return (
    <main id="top" className="container">
      <AdminApp section="galleries" reference={decodeURIComponent(reference)} />
    </main>
  );
}
