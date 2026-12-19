import type { Metadata } from "next";
import AdminApp from "@/features/admin/AdminApp";

export const metadata: Metadata = { title: "Galleries · Owner area", robots: { index: false, follow: false } };

/** Owner area: Families → Galleries (owner, Dec 19), every family's gallery sorted by what's next. */
export default function Page() {
  return (
    <main id="top" className="container">
      <AdminApp section="galleries" />
    </main>
  );
}
