"use client";

import { useState, type FormEvent } from "react";
import type { AdminApi } from "@/lib/admin/client";
import { firstNameOf, parentsLine } from "@/lib/gallery/parents";
import type { AdminGalleryView, ClientGalleryView } from "@/lib/gallery/types";
import type { Lead } from "@/lib/leads/types";
import { cn } from "@/lib/cn";
import AdminDialog from "./AdminDialog";
import styles from "./Admin.module.css";

type Run = (what: string, fn: () => Promise<ClientGalleryView | { view: ClientGalleryView; lead: Lead }>, ok: string) => Promise<boolean>;
const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" });
const photos = (n: number) => `${n} ${n === 1 ? "photo" : "photos"}`;

/** One parent sent theirs and the other hasn't (they split the photos): the owner can wait, or start editing with what's in. */
export const waitingFor = (g: AdminGalleryView): string | null => {
  const s = g.second;
  if (!s?.split || g.stage !== "peek") return null;
  const { first, second } = s.parents;
  return first.sent && !second.sent ? second.name : second.sent && !first.sent ? first.name : null;
};

/** The summary line on the folded "Two parents". */
export const parentsSummary = (g: AdminGalleryView) => (!g.second ? "Add the other parent" : `${firstNameOf(g.second.name)} · ${g.second.split ? "they split the photos" : "they pick together"}`);

/**
 * "Two parents" on a family's gallery screen (owner, Dec 27: "add another email… we don't know if they live together").
 * The second parent opens the gallery with their own email and gets the same gallery emails. They pick together (one
 * list), or split the photos (each their own number, and nobody changes the other's). `onType`: typing again clears
 * the last message, which sits over the buttons on a phone.
 */
export default function TwoParents({ g, lead, api, busy, run, canChoose, copyLink, onType }: { g: AdminGalleryView; lead: Lead; api: AdminApi; busy: string | null; run: Run; canChoose: boolean; copyLink: (ok: string) => void; onType: () => void }) {
  const s = g.second ?? null;
  const id = `two-${lead.reference}`;
  const firstName = firstNameOf(lead.parentName);
  const total = g.limit.total - g.limit.extras;
  const [open, setOpen] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [split, setSplit] = useState(false);
  const [mine, setMine] = useState("");
  const [theirs, setTheirs] = useState("");
  const edit = () => {
    setName(s?.name ?? "");
    setEmail(s?.email ?? "");
    setSplit(Boolean(s?.split));
    // half and half to start with; the one who booked gets the odd one
    setMine(String(s?.split ? s.parents.first.base : Math.ceil(total / 2)));
    setTheirs(String(s?.split ? s.parents.second.base : Math.max(1, Math.floor(total / 2))));
    setOpen(true);
  };
  const other = firstNameOf(name) || "The other parent";
  const sum = (Number(mine) || 0) + (Number(theirs) || 0);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await run(
      "second-parent",
      () => api.galleryAction(lead.reference, { action: "second-parent", name, email, split: split ? { first: Number(mine), second: Number(theirs) } : null }),
      s ? "Saved." : `${other} is added. Nothing was emailed yet.`,
    );
    if (ok) setOpen(false);
  };
  const number = (key: string, label: string, value: string, set: (v: string) => void) => (
    <div>
      <label htmlFor={`${id}-${key}`} className={cn(styles.label, "chalk-soft")}>{label}</label>
      <input id={`${id}-${key}`} className={styles.input} inputMode="numeric" maxLength={3} autoComplete="off" value={value} onChange={(e) => set(e.target.value.replace(/\D/g, ""))} />
    </div>
  );

  if (open)
    return (
      <form onSubmit={save} noValidate>
        <label htmlFor={`${id}-name`} className={cn(styles.label, "chalk-soft")}>Second parent&apos;s name</label>
        <input id={`${id}-name`} className={styles.input} autoComplete="off" maxLength={80} value={name} onChange={(e) => (setName(e.target.value), onType())} />
        <label htmlFor={`${id}-email`} className={cn(styles.label, "chalk-soft")}>Their email</label>
        <input id={`${id}-email`} className={styles.input} type="email" inputMode="email" autoComplete="off" autoCapitalize="none" maxLength={200} value={email} onChange={(e) => (setEmail(e.target.value), onType())} />
        <p className={cn(styles.hintSmall, "chalk-soft")}>They open the gallery with this email and a code, and get the same gallery emails as {firstName}. They never see the appointment, the address or the phone.</p>
        {canChoose && (
          <fieldset className={styles.reopenGroup}>
            <legend className={cn(styles.label, "chalk-soft")}>How do they choose?</legend>
            <label className={styles.toggle}>
              <input type="radio" name={`${id}-how`} checked={!split} onChange={() => setSplit(false)} />
              <span className="chalk-soft">Pick together</span>
            </label>
            <p className={cn(styles.hintSmall, "chalk-soft")}>One list of {total}. They both see the same hearts, and either one sends it.</p>
            <label className={styles.toggle}>
              <input type="radio" name={`${id}-how`} checked={split} onChange={() => setSplit(true)} />
              <span className="chalk-soft">Split the photos</span>
            </label>
            <p className={cn(styles.hintSmall, "chalk-soft")}>Each one has their own number and sends their own. Neither can change what the other chose.</p>
          </fieldset>
        )}
        {canChoose && split && (
          <>
            <div className={styles.twoNumbers}>
              {number("mine", `${firstName} chooses`, mine, setMine)}
              {number("theirs", `${other} chooses`, theirs, setTheirs)}
            </div>
            <p className={cn(sum === total ? styles.hintSmall : styles.leadLine, "chalk-soft")}>
              {sum === total ? `${photos(sum)} in total, like now.` : `${photos(sum)} in total: now they have ${total}, so saving changes their number to ${sum}.`}
            </p>
          </>
        )}
        <p className={styles.contactActions}>
          <button type="submit" className={cn(styles.smallButton, styles.primarySmall)} disabled={busy !== null || !name.trim() || !email.trim() || (split && canChoose && !(Number(mine) && Number(theirs)))}>
            {busy === "second-parent" ? "Saving…" : s ? "Save" : "Add them"}
          </button>
          <button type="button" className={styles.smallButton} disabled={busy !== null} onClick={() => setOpen(false)}>Cancel</button>
        </p>
      </form>
    );

  if (!s)
    return (
      <>
        <p className={cn(styles.leadLine, "chalk-soft")}>For parents who both want the photos, together or not. The second one gets the gallery on their own email, and you decide if they pick together or split the photos.</p>
        <p className={styles.contactActions}>
          <button type="button" className={styles.smallButton} disabled={busy !== null} onClick={edit}>Add the second parent</button>
        </p>
      </>
    );

  const second = firstNameOf(s.name);
  const what = s.canEmail === "gallery" ? "their gallery" : "the sneak peek";
  return (
    <>
      <p className={cn(styles.leadLine, "chalk-soft")}><b>{s.name}</b> · {s.email}</p>
      {canChoose && <p className={cn(styles.leadLine, "chalk-soft")}>{s.split ? `Split: ${s.parents.first.name} chooses ${s.parents.first.number}, ${second} chooses ${s.parents.second.number}.` : `Together: one list of ${g.limit.total} for the two of them.`}</p>}
      {canChoose && g.stage !== "new" && <p className={cn(styles.hintSmall, "chalk-soft")}>{s.split ? parentsLine(s.parents) : `${s.parents.first.name} tapped ${photos(s.parents.first.chosen)}, ${second} ${photos(s.parents.second.chosen)}`}.</p>}
      {s.error ? (
        <p className={cn(styles.error, "chalk-soft")} role="alert">The last email to {second} didn&apos;t go out. Check the address, then send it again.</p>
      ) : (
        <p className={cn(styles.hintSmall, "chalk-soft")}>{s.emailedAt ? `✓ Last email to ${second}: ${day(s.emailedAt)}. They get every gallery email with ${firstName}.` : s.canEmail ? `${second} hasn't gotten an email yet: send ${what} now.` : `${second} gets the next gallery email together with ${firstName}.`}</p>
      )}
      <p className={styles.contactActions}>
        {s.canEmail && (
          <button type="button" className={cn(styles.smallButton, (!s.emailedAt || s.error) && styles.primarySmall)} disabled={busy !== null} onClick={() => void run("second-email", () => api.galleryAction(lead.reference, { action: "second-email" }), `Sent ${what} to ${s.email}.`)}>
            {busy === "second-email" ? "Sending…" : s.emailedAt && !s.error ? `Email ${second} again` : `Email ${second} ${what}`}
          </button>
        )}
        {g.stage !== "new" && <button type="button" className={styles.smallButton} onClick={() => copyLink(`Link copied. ${second} signs in with ${s.email} and gets a code.`)}>Copy the link for {second}</button>}
        <button type="button" className={styles.smallButton} disabled={busy !== null} onClick={edit}>Change</button>
        <button type="button" className={styles.smallButton} disabled={busy !== null} onClick={() => setRemoving(true)}>Remove</button>
      </p>
      {removing && (
        <AdminDialog labelledBy={`${id}-rm-t`} describedBy={`${id}-rm-d`} busy={busy === "second-remove"} onClose={() => setRemoving(false)}>
          <h3 id={`${id}-rm-t`} className={cn(styles.h3, "chalk")}>Remove {second}?</h3>
          <p id={`${id}-rm-d`} className={cn(styles.muted, "chalk-soft")}>
            Their email stops opening this gallery and they get no more emails. {s.parents.second.chosen > 0 ? `The ${photos(s.parents.second.chosen)} they chose stay on ${firstName}'s list.` : ""}
          </p>
          <div className={styles.photoBar}>
            <button type="button" className={styles.smallButton} disabled={busy === "second-remove"} onClick={() => setRemoving(false)}>Cancel</button>
            <button
              type="button"
              className={cn(styles.smallButton, styles.primarySmall)}
              disabled={busy !== null}
              onClick={async () => {
                await run("second-remove", () => api.galleryAction(lead.reference, { action: "second-remove" }), `Removed: only ${firstName} opens this gallery now.`);
                setRemoving(false);
              }}
            >
              {busy === "second-remove" ? "Removing…" : `Remove ${second}`}
            </button>
          </div>
        </AdminDialog>
      )}
    </>
  );
}
