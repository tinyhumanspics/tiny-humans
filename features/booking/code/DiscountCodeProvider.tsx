"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { AppliedCode, CodeProblem } from "@/lib/pricing/types";

/** Why the code isn't on: a key of bookingRequest.code.errors. */
export type CodeError = CodeProblem | "rateLimited" | "generic";

/** The visit's code, so it stays on from page to page (this browser tab only). */
const KEY = "th_code";
export function rememberCode(code: AppliedCode | null) {
  try {
    if (code) sessionStorage.setItem(KEY, JSON.stringify(code));
    else sessionStorage.removeItem(KEY);
  } catch {
    /* no storage: the code still rides along in the link */
  }
}
function remembered(): AppliedCode | null {
  try {
    const c = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as AppliedCode | null;
    return c && typeof c.code === "string" && Array.isArray(c.bundleIds) ? c : null;
  } catch {
    return null;
  }
}

type Answer = { code: AppliedCode } | { reason: CodeError };
async function check(raw: string): Promise<Answer> {
  try {
    const res = await fetch("/api/booking/code", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code: raw }) });
    const j = (await res.json()) as { code?: AppliedCode; reason?: CodeError };
    return res.ok && j.code ? { code: j.code } : { reason: j.reason ?? "generic" };
  } catch {
    return { reason: "generic" };
  }
}

/** What the page opened with: the code in its link (?code=…), or the one already on in this visit. */
async function opening(): Promise<(Answer & { raw: string }) | null> {
  const linked = new URLSearchParams(window.location.search).get("code")?.trim().toUpperCase().slice(0, 24);
  const saved = remembered();
  if (saved && (!linked || linked === saved.code)) return { code: saved, raw: saved.code };
  return linked ? { ...(await check(linked)), raw: linked } : null;
}

function useCodeState() {
  const [code, setCode] = useState<AppliedCode | null>(null);
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<CodeError | null>(null);

  useEffect(() => {
    let live = true;
    void opening().then((o) => {
      if (!live || !o) return;
      setText(o.raw);
      if ("code" in o) {
        setCode(o.code);
        rememberCode(o.code);
      } else {
        // a link whose code can't be used: the box on the details screen is open and says why
        setOpen(true);
        setError(o.reason);
      }
    });
    return () => {
      live = false;
    };
  }, []);

  return useMemo(
    () => ({
      code,
      text,
      open,
      checking,
      error,
      /** Typed in the open box and not checked yet. */
      waiting: open && !code && !error && Boolean(text.trim()),
      toggle: () => setOpen((o) => !o),
      type: (value: string) => {
        setText(value.toUpperCase());
        setError(null);
      },
      apply: async () => {
        if (!text.trim() || checking) return;
        setError(null);
        setChecking(true);
        const answer = await check(text);
        setChecking(false);
        if ("code" in answer) {
          setCode(answer.code);
          rememberCode(answer.code);
        } else setError(answer.reason);
      },
      /** "Remove", or the server refused it with the request: back to today's prices. */
      remove: () => {
        setCode(null);
        setText("");
        setOpen(false);
        setError(null);
        rememberCode(null);
      },
    }),
    [code, text, open, checking, error],
  );
}

export type DiscountCodeState = ReturnType<typeof useCodeState>;
const CodeContext = createContext<DiscountCodeState | null>(null);

/**
 * The family's discount code on every public page (owner, Dec 25): from an ad or a text (?code=NEWYEAR15 on any page) or
 * typed with their details on /book. The server says what it takes off and on which bundles, and checks it again when
 * they send their request.
 */
export function DiscountCodeProvider({ children }: { children: ReactNode }) {
  return <CodeContext.Provider value={useCodeState()}>{children}</CodeContext.Provider>;
}

export function useDiscountCode(): DiscountCodeState {
  const c = useContext(CodeContext);
  if (!c) throw new Error("useDiscountCode must be used inside DiscountCodeProvider");
  return c;
}
