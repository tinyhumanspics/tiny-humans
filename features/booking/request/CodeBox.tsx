"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/cn";
import type en from "@/messages/en.json";
import flowStyles from "../flow/Booking.module.css";
import styles from "./RequestFlow.module.css";
import type { DiscountCodeState } from "../code/DiscountCodeProvider";

/**
 * "Have a code?" right under the day, bundle and price on the details screen (owner, Dec 25), so they see the price
 * change. It sits inside the request's own form: Enter in the box applies the code and never sends the request.
 * `note`: what the code does for the bundle they picked.
 */
export default function CodeBox({ state, note, messages: m }: { state: DiscountCodeState; note: string; messages: typeof en.bookingRequest.code }) {
  const { code, open } = state;
  const input = useRef<HTMLInputElement>(null);
  const onNote = useRef<HTMLParagraphElement>(null);
  const ask = useRef<HTMLButtonElement>(null);
  // what they tapped is gone from the screen: the focus goes to what took its place (never for a code from a link)
  const tapped = useRef<"apply" | "remove" | "ask" | null>(null);
  useEffect(() => {
    const target = tapped.current === "apply" && code ? onNote : tapped.current === "remove" && !code ? ask : tapped.current === "ask" && open ? input : null;
    if (!target) return;
    tapped.current = null;
    target.current?.focus({ preventScroll: true });
  }, [code, open]);

  const apply = () => {
    tapped.current = "apply";
    void state.apply();
  };

  if (code) {
    return (
      <div className={cn(styles.codeOn, "chalk-soft")}>
        <p ref={onNote} tabIndex={-1} role="status">
          {note}
        </p>
        <button type="button" className={cn(styles.codeLink, "chalk-soft")} onClick={() => ((tapped.current = "remove"), state.remove())}>
          {m.remove}
        </button>
      </div>
    );
  }
  return (
    <>
      <button ref={ask} type="button" className={cn(styles.codeLink, "chalk-soft")} aria-expanded={open} onClick={() => ((tapped.current = "ask"), state.toggle())}>
        {m.ask}
      </button>
      {open && (
        <div className={styles.codeForm}>
          <input
            ref={input}
            className={flowStyles.input}
            aria-label={m.label}
            placeholder={m.label}
            type="text"
            autoComplete="off"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            maxLength={24}
            enterKeyHint="go"
            value={state.text}
            onChange={(ev) => state.type(ev.target.value)}
            onKeyDown={(ev) => {
              if (ev.key !== "Enter") return;
              ev.preventDefault();
              apply();
            }}
            aria-invalid={Boolean(state.error)}
            aria-describedby={state.error ? "request-code-error" : undefined}
          />
          <button type="button" className={cn(styles.pickedChange, "chalk-soft")} onClick={apply} disabled={state.checking}>
            {state.checking ? m.checking : m.apply}
          </button>
          {state.error && (
            <p id="request-code-error" className={cn(flowStyles.fieldError, "chalk-soft")} role="alert">
              {m.errors[state.error]}
            </p>
          )}
        </div>
      )}
    </>
  );
}
