"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { ADMIN_GROUPS, groupOf, sectionOf, type AdminGroupId, type AdminSection } from "./nav";
import styles from "./Admin.module.css";

export type MenuBadges = Partial<Record<AdminGroupId, number>>;

function Icon({ d }: { d: string }) {
  return (
    <svg className={styles.navIcon} aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}

function Badge({ n, label }: { n: number | undefined; label: string }) {
  if (!n) return null;
  return (
    <span className={styles.navBadge}>
      {n}
      <span className={styles.visuallyHidden}> {label}</span>
    </span>
  );
}

const badgeLabel = (id: AdminGroupId, n: number) => (id === "todo" ? (n === 1 ? "to-do" : "to-dos") : n === 1 ? "new request" : "new requests");

/**
 * The owner area's frame, Layout A (owner, Dec 16): five places with icons (To do, Dashboard, Families, Booking,
 * Website). Phone: a bar at the bottom, and the place's three sections in a row at the top. iPad and computer: the
 * same places down the left, with the open place's sections under it. CSS shows one or the other, so nothing jumps
 * while the page loads.
 */
export default function AdminMenu({
  section,
  badges = {},
  onSignOut,
  who,
  children,
}: {
  section: AdminSection;
  badges?: MenuBadges;
  onSignOut: () => void;
  /** Someone the owner added (owner, Dec 18): their name, and Families only. */
  who?: string;
  children: ReactNode;
}) {
  const groups = who ? ADMIN_GROUPS.filter((g) => g.id === "families") : ADMIN_GROUPS;
  const area = who ? `Signed in as ${who}` : "Owner area";
  const group = groupOf(section);
  const subs = group.sections.length > 1 ? group.sections.map(sectionOf) : [];
  const home = (id: AdminGroupId) => sectionOf(ADMIN_GROUPS.find((g) => g.id === id)!.home).href;

  return (
    <div className={styles.frame}>
      <div className={styles.topbar}>
        <p className={cn(styles.areaName, "chalk-soft")}>{area}</p>
        <button type="button" className={cn(styles.linkButton, "chalk-soft")} onClick={onSignOut}>Sign out</button>
      </div>

      <nav className={styles.rail} aria-label="Owner area">
        <p className={cn(styles.railTitle, "chalk")}>Tiny Humans</p>
        <p className={cn(styles.areaName, "chalk-soft")}>{area}</p>
        <ul className={styles.railList}>
          {groups.map((g) => (
            <li key={g.id}>
              <Link href={home(g.id)} className={cn(styles.railLink, "chalk-soft")} aria-current={g.id === group.id && g.sections.length === 1 ? "page" : undefined} data-open={g.id === group.id || undefined}>
                <Icon d={g.icon} />
                <span className={styles.railLabel}>{g.label}</span>{" "}
                <Badge n={badges[g.id]} label={badgeLabel(g.id, badges[g.id] ?? 0)} />
              </Link>
              {g.id === group.id && subs.length > 0 && (
                <ul className={styles.railSubs}>
                  {subs.map((s) => (
                    <li key={s.id}>
                      <Link href={s.href} className={cn(styles.railSub, "chalk-soft")} aria-current={s.id === section ? "page" : undefined}>
                        {s.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
        <button type="button" className={cn(styles.linkButton, styles.railSignOut, "chalk-soft")} onClick={onSignOut}>Sign out</button>
      </nav>

      <div className={styles.frameMain}>
        {subs.length > 0 && (
          <nav className={styles.subTabs} aria-label={group.label}>
            {subs.map((s) => (
              <Link key={s.id} href={s.href} className={cn(styles.subTab, "chalk-soft")} aria-current={s.id === section ? "page" : undefined}>
                {s.short}
              </Link>
            ))}
          </nav>
        )}
        {children}
      </div>

      {/* one place only (Families): its sections are already the row at the top */}
      {groups.length > 1 && (
      <nav className={styles.bottomBar} aria-label="Owner area">
        {groups.map((g) => (
          <Link key={g.id} href={home(g.id)} className={cn(styles.bottomTab, "chalk-soft")} aria-current={g.id === group.id ? "page" : undefined}>
            <span className={styles.bottomPill}>
              <Icon d={g.icon} />
            </span>
            {g.label}{" "}
            <Badge n={badges[g.id]} label={badgeLabel(g.id, badges[g.id] ?? 0)} />
          </Link>
        ))}
      </nav>
      )}
    </div>
  );
}

