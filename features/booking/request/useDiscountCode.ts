"use client";

import { useCallback, useEffect, useState } from "react";
import type { AppliedCode, CodeProblem } from "@/lib/pricing/types";

/** Why the code isn't on: a key of bookingRequest.code.errors. */
export type CodeError = CodeProblem | "rateLimited" | "generic";

async function check(raw: string): Promise<{ code: AppliedCode } | { reason: CodeError }> {
  try {
    const res = await fetch("/api/booking/code", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code: raw }) });
    const j = (await res.json()) as { code?: AppliedCode; reason?: CodeError };
    return res.ok && j.code ? { code: j.code } : { reason: j.reason ?? "generic" };
  } catch {
    return { reason: "generic" };
  }
}

/**
 * A discount code on /book's details screen (owner, Dec 25), typed or from a link (/book?code=…). The server says what it
 * takes off and on which bundles, and checks it again when they send.
 */
export function useDiscountCode(linked: string | null) {
  const [code, setCode] = useState<AppliedCode | null>(null);
  const [text, setText] = useState(linked ?? "");
  const [open, setOpen] = useState(Boolean(linked));
  const [checking, setChecking] = useState(Boolean(linked));
  const [error, setError] = useState<CodeError | null>(null);

  const show = useCallback((answer: Awaited<ReturnType<typeof check>>) => {
    setChecking(false);
    if ("code" in answer) setCode(answer.code);
    else setError(answer.reason);
  }, []);

  useEffect(() => {
    if (!linked) return;
    let live = true;
    void check(linked).then((answer) => live && show(answer));
    return () => {
      live = false;
    };
  }, [linked, show]);

  const remove = () => {
    setCode(null);
    setText("");
    setOpen(false);
    setError(null);
  };

  return {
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
      show(await check(text));
    },
    /** "Remove", or the server refused it with the request: back to today's prices. */
    remove,
  };
}

export type DiscountCodeState = ReturnType<typeof useDiscountCode>;
