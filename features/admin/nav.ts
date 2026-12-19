/** Owner area sections and navigation (shared by the admin shell and dashboard). */
export type AdminSection = "todo" | "dashboard" | "requests" | "leads" | "galleries" | "shoots" | "availability" | "pricing" | "quotes" | "photos" | "theme" | "settings";

/** Every section's page: `short` is its name in the phone's row of sections. */
export const ADMIN_NAV: { id: AdminSection; label: string; short: string; href: string }[] = [
  { id: "todo", label: "To do", short: "To do", href: "/admin/todo" },
  { id: "dashboard", label: "Dashboard", short: "Dashboard", href: "/admin" },
  { id: "requests", label: "Requests", short: "Requests", href: "/admin/requests" },
  { id: "leads", label: "Leads", short: "Leads", href: "/admin/leads" },
  { id: "galleries", label: "Galleries", short: "Galleries", href: "/admin/galleries" },
  { id: "shoots", label: "Shoots", short: "Shoots", href: "/admin/shoots" },
  { id: "availability", label: "Availability", short: "Availability", href: "/admin/availability" },
  { id: "pricing", label: "Pricing & Promotions", short: "Pricing & Promos", href: "/admin/pricing" },
  { id: "quotes", label: "Quotes / Booking", short: "Quotes / Booking", href: "/admin/quotes" },
  { id: "photos", label: "Photos / Media", short: "Photos / Media", href: "/admin/photos" },
  { id: "theme", label: "Theme", short: "Theme", href: "/admin/theme" },
  { id: "settings", label: "Settings", short: "Settings", href: "/admin/settings" },
];

export type AdminGroupId = "todo" | "dashboard" | "families" | "booking" | "website";

/**
 * Layout A (owner, Dec 16): five places with icons, on the phone's bottom bar and down the left on an iPad or a
 * computer. Families holds four sections (Galleries, owner Dec 19), Booking and Website three; tapping one opens `home`.
 */
export const ADMIN_GROUPS: { id: AdminGroupId; label: string; icon: string; sections: AdminSection[]; home: AdminSection }[] = [
  { id: "todo", label: "To do", icon: "M10 6h10M10 12h10M10 18h10M3.5 6l1.5 1.5L7.5 5M3.5 12l1.5 1.5 2.5-2.5M3.5 18l1.5 1.5 2.5-2.5", sections: ["todo"], home: "todo" },
  { id: "dashboard", label: "Dashboard", icon: "M4 20h16M7 16v-5M12 16V6M17 16V9", sections: ["dashboard"], home: "dashboard" },
  { id: "families", label: "Families", icon: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21v-1a6 6 0 0 1 12 0v1M16 3.5a4 4 0 0 1 0 7.5M22 21v-1a6 6 0 0 0-4-5.6", sections: ["requests", "leads", "galleries", "shoots"], home: "leads" },
  { id: "booking", label: "Booking", icon: "M3 5h18v16H3zM3 10h18M8 3v4M16 3v4", sections: ["availability", "pricing", "quotes"], home: "pricing" },
  { id: "website", label: "Website", icon: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9c-2.5-2.5-3.5-5.5-3.5-9s1-6.5 3.5-9z", sections: ["photos", "theme", "settings"], home: "photos" },
];

export const sectionOf = (id: AdminSection) => ADMIN_NAV.find((n) => n.id === id)!;
export const groupOf = (id: AdminSection) => ADMIN_GROUPS.find((g) => g.sections.includes(id))!;
