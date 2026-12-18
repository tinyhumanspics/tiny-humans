"use client";

import { useEffect, useState } from "react";
import type { AppLocale } from "@/i18n/config";
import { cn } from "@/lib/cn";
import { readDraft } from "@/lib/gallery/preview-draft";
import type { FamilyGallery } from "@/lib/gallery/types";
import en from "@/messages/en.json";
import Final from "./Final";
import styles from "./Gallery.module.css";

type State = { kind: "loading" } | { kind: "signed_out" } | { kind: "missing" } | { kind: "ready"; g: FamilyGallery; delivered: boolean; parentName: string };

const BLOCKED = "Preview: on their gallery this button works. Nothing is saved or sent from here.";

/**
 * "See what they see" (owner, Dec 17): the family's gallery page, as they get it, for the owner signed in to /admin.
 * Before delivery it shows the finished photos with the cover and note on the card right now. Owner-only words are
 * English, like the rest of /admin; the gallery itself is in the family's language.
 */
export default function GalleryPreview({ locale, messages }: { locale: AppLocale; messages: typeof en.gallery }) {
  const [state, setState] = useState<State>({ kind: "loading" });
  useEffect(() => {
    const reference = new URLSearchParams(window.location.search).get("b") ?? "";
    fetch(`/api/admin/client-gallery/preview?b=${encodeURIComponent(reference)}`, { cache: "no-store" })
      .then(async (res) => {
        if (res.status === 401) return setState({ kind: "signed_out" });
        if (!res.ok) return setState({ kind: "missing" });
        const d = (await res.json()) as { gallery: FamilyGallery; delivered: boolean; parentName: string };
        const draft = readDraft(reference);
        const f = d.gallery.final;
        // the cover and note on the card, saved or not
        const g = f && draft ? { ...d.gallery, final: { ...f, coverId: draft.cover && f.photos.some((p) => p.id === draft.cover) ? draft.cover : f.coverId, note: draft.note.trim() || null } } : d.gallery;
        setState({ kind: "ready", g, delivered: d.delivered, parentName: d.parentName });
      })
      .catch(() => setState({ kind: "missing" }));
  }, []);

  if (state.kind !== "ready" || !state.g.final) {
    const text =
      state.kind === "loading"
        ? "Loading their gallery…"
        : state.kind === "signed_out"
          ? "Sign in to the owner area on this phone or computer first, then tap See what they see again."
          : state.kind === "ready"
            ? "Their gallery is closed: they see “This gallery is closed” and how to reach you."
            : "Couldn't open their gallery. Make sure their Finished pictures folder is there, then try again.";
    return (
      <section className={cn("container", styles.page)}>
        <p className={cn(styles.previewBar, "chalk-soft")} role={state.kind === "loading" ? "status" : "alert"}>
          {text} <a href="/admin/leads">Back to Leads</a>
        </p>
      </section>
    );
  }
  const { g, delivered, parentName } = state;
  return (
    <>
      <div className="container">
        <p className={cn(styles.previewBar, "chalk-soft")}>
          <b>Preview:</b> {parentName}&apos;s gallery the way they see it{delivered ? "" : " once you deliver"}. Nothing you tap here is saved or sent.{" "}
          <a href="/admin/leads">Back to Leads</a>
        </p>
      </div>
      <Final g={g} final={g.final!} m={messages} locale={locale} onChange={(next) => setState({ ...state, g: next })} onAddMore={() => undefined} onSignOut={() => undefined} onSignedOut={() => undefined} preview={BLOCKED} />
    </>
  );
}
