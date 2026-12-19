"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { AdminApi } from "@/lib/admin/client";
import type { Lead, SentEmail } from "@/lib/leads/types";
import { monthDay } from "@/lib/todo/rules";
import { cn } from "@/lib/cn";
import { FamilyGallery } from "./ClientGallery";
import { useAfterSend } from "./useAfterSend";
import styles from "./Admin.module.css";

const canRetry = (e: SentEmail | null) => !e || e.status === "failed";

/** Their gallery's heading: "Baby Mateo" (twins "Baby Mia & Leo"), else the parent's name. */
function titleOf(lead: Lead): string {
  const names = (lead.babies?.map((b) => b.name?.trim()).filter(Boolean) as string[] | undefined) ?? [];
  const babies = names.length ? names : lead.babyName?.trim() ? [lead.babyName.trim()] : [];
  return babies.length ? `Baby ${babies.join(" & ")}` : lead.parentName;
}

function Family({ lead, api, onLead }: { lead: Lead; api: AdminApi; onLead: (l: Lead) => void }) {
  const send = useAfterSend(lead, onLead);
  const a = lead.after;
  const e = lead.editor;
  return (
    <>
      <h1 className={cn(styles.h1, "chalk")}>{titleOf(lead)}</h1>
      <p className={cn(styles.leadMeta, styles.galleryMeta, "chalk-soft")}>
        {lead.parentName} · {lead.bundleName} · Shoot {monthDay(lead.sessionDate)}
        {e ? ` · ${e.mine ? "Yours to edit" : `${e.name} edits`}` : ""}
      </p>
      <p className={styles.contactActions}>
        <Link className={styles.smallButton} href={`/admin/leads?lead=${encodeURIComponent(lead.reference)}&tab=all`}>
          Their card in Leads
        </Link>
      </p>
      {a ? (
        <FamilyGallery
          lead={lead}
          api={api}
          onLead={onLead}
          peek={{ can: canRetry(a.sessionDone) && a.canSend, busy: send.busy === "done", send: send.peek }}
          galleryEmail={{ can: canRetry(a.gallery), busy: send.busy === "gallery", send: send.gallery }}
        />
      ) : (
        <p className={cn(styles.hintSmall, "chalk-soft")}>This booking isn&apos;t confirmed, so it has no gallery.</p>
      )}
      {send.err && <p className={cn(styles.error, "chalk-soft")} role="alert">{send.err}</p>}
      {send.dialog}
    </>
  );
}

/** /admin/galleries/<reference> (owner, Dec 19): one family's gallery, from Galleries, To do or their card. */
export default function GalleryScreen({ api, reference }: { api: AdminApi; reference: string }) {
  const [lead, setLead] = useState<Lead | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    api.getLead(reference).then(
      (l) => live && setLead(l),
      (err: unknown) => live && setError(err instanceof Error ? err.message : "Couldn't load their gallery."),
    );
    return () => {
      live = false;
    };
  }, [api, reference]);
  return (
    <section className={styles.section} aria-label="Their gallery">
      <Link className={cn(styles.linkButton, styles.folderBack, "chalk-soft")} href="/admin/galleries">
        ← All galleries
      </Link>
      {error && <p className={cn(styles.error, "chalk-soft")} role="alert">{error}</p>}
      {!lead && !error && <p className={cn(styles.hintSmall, "chalk-soft")}>Loading their gallery…</p>}
      {lead && <Family lead={lead} api={api} onLead={setLead} />}
    </section>
  );
}
