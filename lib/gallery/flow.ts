import { lineSentAt } from "@/lib/photo-extras/math";
import type { ExtraKind, LeadExtrasOrder } from "@/lib/photo-extras/types";
import type { AdminGalleryView } from "./types";

/*
 * A family's gallery as one list with one Send button (owner, Dec 20: "Idk which button I have to send"). What they
 * bought on the extras page becomes its own step, and each step says whether it's ready to send. No server imports.
 */

const at = (iso: string | null | undefined) => (iso ? new Date(iso) : null);

/** One line they bought (paid), and when it went out: by a Send, or ticked Delivered by hand on their card in Leads. */
export type BoughtItem = { kind: ExtraKind; quantity: number; paidAt: string; sentAt: string | null };

export function boughtItems(g: AdminGalleryView, orders: LeadExtrasOrder[] = []): BoughtItem[] {
  const sends = { rawAt: at(g.raw.readyAt), deliveredAt: at(g.final.deliveredAt), extrasAt: at(g.final.extrasReadyAt) };
  return orders
    .filter((o): o is LeadExtrasOrder & { paidAt: string } => o.status === "paid" && Boolean(o.paidAt))
    .sort((a, b) => a.paidAt.localeCompare(b.paidAt))
    .flatMap((o) => o.lines.map((l) => ({ kind: l.kind, quantity: l.quantity, paidAt: o.paidAt, sentAt: lineSentAt(l.kind, new Date(o.paidAt), sends)?.toISOString() ?? o.deliveredAt })));
}

/**
 * The RAW files step: bought (`boughtAt` when their order is here), or given (the owner turned their downloads on).
 * `ready` = not sent yet and their gallery is open; `wait` says why it can't go yet.
 */
export type RawStep = { bought: boolean; boughtAt: string | null; sentAt: string | null; ready: boolean; wait: string | null };

export function rawStep(g: AdminGalleryView, items: BoughtItem[]): RawStep | null {
  const order = items.find((i) => i.kind === "unedited_files");
  if (!order && !g.raw.bought && !g.peekDownloads) return null;
  const sentAt = order ? order.sentAt : g.raw.readyAt;
  const wait = g.stage === "new" ? "Their gallery opens with the sneak peek." : g.stage === "closed" ? "Their gallery is closed." : null;
  return { bought: Boolean(order) || g.raw.bought, boughtAt: order?.paidAt ?? null, sentAt, ready: !sentAt && !wait, wait };
}

/**
 * More photos after delivery: extra photos or the full gallery bought after it, or more to choose that the owner opened.
 * `choose`: they can still choose `open` more; `edit`: `pending` came in to edit, or the full gallery to edit, then
 * Send; `done`: sent (`sentAt`). Null before delivery (what they buy then comes with the gallery) or with nothing more.
 */
export type MoreStep = { bought: number; full: boolean; pending: number; open: number; state: "choose" | "edit" | "done"; sentAt: string | null };

export function moreStep(g: AdminGalleryView, items: BoughtItem[]): MoreStep | null {
  const delivered = g.final.deliveredAt;
  if (!delivered || g.finalOnly) return null;
  const after = items.filter((i) => i.kind !== "unedited_files" && i.paidAt > delivered);
  const full = after.some((i) => i.kind === "full_gallery");
  const bought = after.filter((i) => i.kind === "extra_photos").reduce((n, i) => n + i.quantity, 0);
  const pending = g.final.pending;
  // a closed gallery lets nobody choose
  const open = g.limit.full || g.stage === "closed" ? 0 : Math.max(0, g.limit.total - g.picks.filter((p) => p.sent).length);
  const unsent = after.some((i) => !i.sentAt);
  if (!after.length && !pending && !open && g.rounds.length < 2) return null;
  const state = pending > 0 || (full && unsent) ? "edit" : open > 0 ? "choose" : "done";
  return { bought, full, pending, open, state, sentAt: state === "done" ? (g.final.extrasReadyAt ?? [...after].reverse().find((i) => i.sentAt)?.sentAt ?? null) : null };
}
