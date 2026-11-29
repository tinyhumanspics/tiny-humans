import type { SignInput } from "./validation";
import type { ResignView, SignedWaiver, WaiverContext } from "./types";

/** Browser calls for the photo and video release (owner only; the routes check the session). */

export class WaiverApiError extends Error {
  constructor(message: string, readonly status: number, readonly notReady = false) {
    super(message);
  }
}

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { cache: "no-store", ...init, headers: init?.body ? { "content-type": "application/json" } : undefined });
  } catch {
    throw new WaiverApiError("No connection. Check the internet and try again.", 0);
  }
  const data = (await res.json().catch(() => ({}))) as { error?: string; notReady?: boolean };
  if (!res.ok) throw new WaiverApiError(data.error || "Something went wrong. Try again.", res.status, Boolean(data.notReady));
  return data as T;
}

export const waiverApi = {
  session: async () => (await call<{ authenticated: boolean }>("/api/admin/session")).authenticated,
  context: async (reference: string) => (await call<{ context: WaiverContext }>(`/api/admin/waiver?${new URLSearchParams({ ref: reference })}`)).context,
  sign: async (input: SignInput) => (await call<{ saved: { id: string; signedAt: string } }>("/api/admin/waiver", { method: "POST", body: JSON.stringify(input) })).saved,
  signed: async (id: string) => (await call<{ waiver: SignedWaiver }>(`/api/admin/waiver/${id}`)).waiver,
};

/**
 * The re-sign link's page (owner, Nov 29; public, checked by the link's signature): the view, and Done.
 * "signed" / "invalid" come back as a state, so the page shows its own words for them.
 */
export const waiverLinkApi = {
  view: async (b: string, s: string): Promise<ResignView> => {
    let res: Response;
    try {
      res = await fetch(`/api/waiver/sign?${new URLSearchParams({ b, s })}`, { cache: "no-store" });
    } catch {
      throw new WaiverApiError("offline", 0);
    }
    if (res.status === 404) return { state: "invalid" };
    if (!res.ok) throw new WaiverApiError("failed", res.status);
    return (await res.json()) as ResignView;
  },
  sign: async (s: string, input: SignInput): Promise<{ id: string; signedAt: string } | { state: "signed" | "invalid" }> => {
    let res: Response;
    try {
      res = await fetch("/api/waiver/sign", { method: "POST", cache: "no-store", headers: { "content-type": "application/json" }, body: JSON.stringify({ s, sign: input }) });
    } catch {
      throw new WaiverApiError("No connection. Check the internet and try again.", 0);
    }
    const data = (await res.json().catch(() => ({}))) as { error?: string; saved?: { id: string; signedAt: string } };
    if (res.status === 404) return { state: "invalid" };
    if (res.status === 409) return { state: "signed" };
    if (!res.ok || !data.saved) throw new WaiverApiError(data.error && data.error !== "failed" ? data.error : "Couldn't save. Please try again.", res.status);
    return data.saved;
  },
};
