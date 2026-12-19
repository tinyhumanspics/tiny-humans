"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import ChalkBox from "@/components/ui/ChalkBox/ChalkBox";
import ChalkButton from "@/components/ui/ChalkButton/ChalkButton";
import { PASSWORD_MIN } from "@/lib/admin/password-rules";
import { cn } from "@/lib/cn";
import styles from "./Admin.module.css";

/**
 * The invite link (owner, Dec 18): someone the owner added chooses their password, then lands in the owner area,
 * signed in. Next time they sign in with their email and this password.
 */
export default function JoinOwnerArea({ token }: { token: string }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (password.length < PASSWORD_MIN) return setError(`At least ${PASSWORD_MIN} characters.`);
    if (password !== again) return setError("The two passwords aren't the same.");
    setBusy(true);
    setError(null);
    const res = await fetch("/api/admin/people/join", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token, password }) }).catch(() => null);
    if (res?.ok) return router.push("/admin/leads");
    const data = (await res?.json().catch(() => ({}))) as { error?: string } | undefined;
    setError(data?.error ?? "Something went wrong. Please try again.");
    setBusy(false);
  };

  return (
    <ChalkBox className={styles.login} seed={804} wobble={3} strokeWidth={2.6}>
      <h1 className={cn(styles.h1, "chalk")}>Choose your password</h1>
      <p className={cn(styles.muted, "chalk-soft")}>For the Tiny Humans owner area. Next time, sign in with your email and this password.</p>
      <form onSubmit={submit} className={styles.loginForm} noValidate>
        <label htmlFor="join-password" className={cn(styles.label, "chalk-soft")}>
          New password
        </label>
        <input id="join-password" className={styles.input} type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} aria-describedby="join-hint" />
        <p id="join-hint" className={cn(styles.hintSmall, "chalk-soft")}>At least {PASSWORD_MIN} characters.</p>
        <label htmlFor="join-again" className={cn(styles.label, "chalk-soft")}>
          Type it again
        </label>
        <input
          id="join-again"
          className={styles.input}
          type="password"
          autoComplete="new-password"
          value={again}
          onChange={(e) => setAgain(e.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "join-error" : undefined}
        />
        {error && (
          <p id="join-error" className={cn(styles.error, "chalk-soft")} role="alert">
            {error}
          </p>
        )}
        <ChalkButton type="submit" variant="solid" disabled={busy} seed={805}>
          {busy ? "Saving…" : "Save and open the owner area"}
        </ChalkButton>
      </form>
    </ChalkBox>
  );
}
