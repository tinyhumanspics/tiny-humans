import type { Metadata } from "next";
import AdminApp from "@/features/admin/AdminApp";

export const metadata: Metadata = { title: "To do · Owner area", robots: { index: false, follow: false } };

/** Owner area: To do (owner, Dec 16). */
export default function Page() {
  return (
    <main id="top" className="container">
      <AdminApp section="todo" />
    </main>
  );
}
