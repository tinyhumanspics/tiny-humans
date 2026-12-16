import SiteShell from "@/components/layout/SiteShell";

/**
 * The owner area draws inside the site's shell (theme, settings) without the website's header (owner, Dec 15: "Home,
 * Portfolio… shouldn't be there, it's the admin side") or footer (owner, Nov 24).
 */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <SiteShell header={false} footer={false}>
      {children}
    </SiteShell>
  );
}
