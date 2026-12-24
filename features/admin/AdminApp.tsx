"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { themes, THEME_IDS, type TinyHumansTheme } from "@/config/themes";
import type { SiteSettings, SpanishPublicationStatus } from "@/lib/settings/types";
import { getAdminApi } from "@/lib/admin/client";
import type { LeadList } from "@/lib/leads/types";
import type { DashboardPeriod } from "@/lib/admin/dashboard-period";
import type { Dashboard as DashboardData } from "@/lib/admin/dashboard-types";
import { useSiteSettings } from "@/components/providers/SiteSettingsProvider";
import TinyHumansLogo from "@/components/chalk/TinyHumansLogo/TinyHumansLogo";
import ChalkBox from "@/components/ui/ChalkBox/ChalkBox";
import ChalkButton from "@/components/ui/ChalkButton/ChalkButton";
import AvailabilityPanel from "./AvailabilityPanel";
import { ChangesAndEmails, ComingUp, DashboardCharts, PeriodNumbers } from "./DashboardInsights";
import LeadsPanel from "./LeadsPanel";
import BringLists from "@/features/shoots/BringLists";
import DaySheet from "@/features/shoots/DaySheet";
import ShootFolder from "@/features/shoots/ShootFolder";
import ShootsList from "@/features/shoots/ShootsList";
import SignaturePoses from "@/features/shoots/SignaturePoses";
import MediaPanel from "./MediaPanel";
import PricingPanel from "./PricingPanel";
import QuotesBooking from "./QuotesBooking";
import RequestsPanel from "./RequestsPanel";
import AdminMenu from "./AdminMenu";
import SlotsLeft from "./SlotsLeft";
import { GallerySwitch } from "./ClientGallery";
import WebsiteReviews from "./WebsiteReviews";
import { groupOf, sectionOf, type AdminSection } from "./nav";
import GalleriesPanel from "./GalleriesPanel";
import GalleryScreen from "./GalleryScreen";
import PeoplePanel from "./PeoplePanel";
import TodoPanel, { TodoLine } from "./TodoPanel";
import type { TodoList } from "@/lib/todo/types";
import { addPasskey, listPasskeys, passkeySignInAvailable, passkeysSupported, removePasskey, signInWithPasskey, signOutOtherDevices, type PasskeyList } from "@/lib/admin/passkeys-client";
import styles from "./Admin.module.css";
import { cn } from "@/lib/cn";

type Status = "loading" | "signedOut" | "ready";
type Note = { kind: "ok" | "error"; text: string } | null;
/** Someone the owner added (owner, Dec 18); null = the owner. */
type Person = { name: string; email: string } | null;

/**
 * Owner area shell: sign-in, settings, navigation, then one section. `view` picks a screen inside a section
 * (Shoots: "days" = Shoot days, "bring" = What we always bring, "poses" = Signature poses, "folder" = the shoot `shootKey`, "day" = the day sheet
 * of `date`; the folder and the day sheet draw their own main heading). Galleries: `reference` = one family's gallery
 * (owner, Dec 19), which draws its own heading too.
 */
export default function AdminApp({
  section = "dashboard",
  view,
  shootKey,
  date,
  reference,
}: {
  section?: AdminSection;
  view?: "days" | "bring" | "poses" | "folder" | "day";
  shootKey?: string;
  date?: string;
  reference?: string;
}) {
  const api = useMemo(() => getAdminApi(), []);
  const { applySettings } = useSiteSettings();
  const [status, setStatus] = useState<Status>("loading");
  const [storageReady, setStorageReady] = useState(true);
  const [authReady, setAuthReady] = useState(true);
  const [person, setPerson] = useState<Person>(null);
  const router = useRouter();
  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [spanishStatus, setSpanishStatus] = useState<SpanishPublicationStatus | null>(null);
  // the To do list: its page, the dashboard's Coming up and To do line, and the menu's badges (owner, Dec 16)
  const [todos, setTodos] = useState<TodoList | null>(null);
  const [todoError, setTodoError] = useState<string | null>(null);

  const load = async (who: Person = null) => {
    // someone the owner added: Families only (owner, Dec 18), so no To do list
    if (!who)
      api
        .todos()
        .then(setTodos)
        .catch((e: unknown) => setTodoError(e instanceof Error ? e.message : "Couldn't load your To do list."));
    const [s, publication] = await Promise.all([
      api.getSettings(),
      section === "settings" ? api.getSpanishPublication() : Promise.resolve(null),
    ]);
    setSettings(s);
    setSpanishStatus(publication);
    applySettings(s);
    setStatus("ready");
  };

  const start = () =>
    api
      .session()
      .then((s) => {
        setStorageReady(s.storageConfigured);
        setAuthReady(s.authConfigured);
        setPerson(s.person ?? null);
        if (s.authenticated && s.person && groupOf(section).id !== "families") return router.replace("/admin/leads");
        if (s.authenticated) return load(s.person ?? null);
        setStatus("signedOut");
      })
      .catch(() => setStatus("signedOut"));

  useEffect(() => {
    void start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (status === "loading") return <p className={cn(styles.loading, "chalk-soft")}>Opening the owner area…</p>;
  if (status === "signedOut" || !settings) return <Login api={api} authReady={authReady} onSignedIn={start} />;

  const save = async (next: SiteSettings) => {
    const saved = await api.saveSettings(next);
    setSettings(saved);
    applySettings(saved);
    return saved;
  };
  const signOut = async () => {
    await api.logout();
    setStatus("signedOut");
  };
  const setSpanishPublication = async (enabled: boolean) => {
    const result = await api.setSpanishPublication(enabled);
    setSettings(result.settings);
    setSpanishStatus(result.status);
    applySettings(result.settings);
    return result.status;
  };
  const current = sectionOf(section);

  return (
    <div className={styles.page}>
      <AdminMenu section={section} badges={{ todo: todos?.items.length, families: todos?.newRequests }} onSignOut={signOut} who={person?.name}>
        {!(section === "shoots" && (view === "folder" || view === "day")) && !(section === "galleries" && reference) && <h1 className={cn(styles.h1, "chalk")}>{current.label}</h1>}

        {!storageReady && (section === "photos" || section === "theme") && (
          <p className={cn(styles.bannerError, "chalk-soft")} role="alert">Storage isn&apos;t connected yet, so changes can&apos;t be saved. Connect a Vercel Blob store to this project (see README).</p>
        )}

        {section === "todo" && <TodoPanel api={api} list={todos} error={todoError} onChange={setTodos} />}
        {section === "dashboard" && <Dashboard api={api} settings={settings} todos={todos} todoError={todoError} />}
        {section === "requests" && <RequestsPanel api={api} />}
        {section === "leads" && <LeadsPanel api={api} helper={Boolean(person)} />}
        {section === "galleries" && (reference ? <GalleryScreen api={api} reference={reference} /> : <GalleriesPanel api={api} helper={Boolean(person)} />)}
        {section === "shoots" && (view === "bring" ? <BringLists /> : view === "poses" ? <SignaturePoses /> : view === "folder" && shootKey ? <ShootFolder shootKey={shootKey} /> : view === "day" && date ? <DaySheet date={date} /> : <ShootsList />)}
        {section === "availability" && <AvailabilityPanel api={api} />}
        {section === "pricing" && <PricingPanel api={api} />}
        {section === "quotes" && <QuotesBooking api={api} />}
        {section === "photos" && <MediaPanel settings={settings} onSave={save} upload={(b) => api.uploadPhoto(b)} />}
        {section === "theme" && <ThemePanel settings={settings} onSave={save} />}
        {section === "settings" && spanishStatus && (
          <SettingsPanel
            api={api}
            storageReady={storageReady}
            spanishStatus={spanishStatus}
            onSetSpanishPublication={setSpanishPublication}
            onSignOut={signOut}
          />
        )}
      </AdminMenu>
    </div>
  );
}

/* ---------------- dashboard ---------------- */

function Dashboard({ api, settings, todos, todoError }: { api: ReturnType<typeof getAdminApi>; settings: SiteSettings; todos: TodoList | null; todoError: string | null }) {
  const [leads, setLeads] = useState<LeadList | null>(null);
  const [leadsError, setLeadsError] = useState(false);
  const [dash, setDash] = useState<DashboardData | null>(null);
  const [dashError, setDashError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pickError, setPickError] = useState<string | null>(null);
  // only the newest period's answer is shown when the arrows are tapped quickly
  const latest = useRef(0);
  const loaded = useRef(false);
  const fetchPeriod = useCallback(
    (period?: DashboardPeriod) => {
      const id = ++latest.current;
      api
        .dashboard(period)
        .then((d) => {
          if (id !== latest.current) return;
          loaded.current = true;
          setDash(d);
        })
        .catch((e: unknown) => {
          if (id !== latest.current) return;
          if (loaded.current) setPickError(e instanceof Error ? e.message : "Couldn't load these numbers. Please try again.");
          else setDashError(true);
        })
        .finally(() => id === latest.current && setBusy(false));
    },
    [api],
  );
  const pick = (period: DashboardPeriod | null) => {
    setBusy(true);
    setPickError(null);
    fetchPeriod(period ?? undefined);
  };
  useEffect(() => {
    api.listLeads("all").then(setLeads).catch(() => setLeadsError(true));
    // the dashboard always opens on this month (owner, Nov 25)
    fetchPeriod();
  }, [api, fetchPeriod]);
  const theme = themes[settings.themeId];
  const stat = (n: number | undefined) => (leads ? String(n ?? 0) : leadsError ? "–" : "…");
  const unpaid = leads ? (leads.money ? String(leads.money.unpaidCount) : "–") : leadsError ? "–" : "…";
  return (
    <section className={styles.section} aria-label="Dashboard">
      {/* the coming shoots first (owner, Dec 24: back here from To do), then what's to do today */}
      {todos ? (
        <>
          <ComingUp data={todos} />
          <TodoLine list={todos} />
        </>
      ) : (
        <p className={cn(styles.hintSmall, "chalk-soft")}>{todoError ? "Couldn't load your coming shoots. Reload the page to try again." : "Loading your coming shoots…"}</p>
      )}
      {!dash && <p className={cn(styles.hintSmall, "chalk-soft")}>{dashError ? "Numbers appear once the database is connected." : "Loading numbers…"}</p>}
      {dash && (
        <>
          <PeriodNumbers key={`${dash.period.from}/${dash.period.to}`} data={dash} busy={busy} error={pickError} onPick={pick}>
            {dash.period.to >= dash.today && <SlotsLeft api={api} data={dash} />}
          </PeriodNumbers>
          <DashboardCharts data={dash} />
          <ChangesAndEmails data={dash} />
        </>
      )}
      <h2 className={cn(styles.h3, styles.rightNow, "chalk")}>Right now</h2>
      <div className={styles.stats}>
        <div className={styles.stat}><span className={cn(styles.statNum, "chalk")}>{stat(leads?.counts.all)}</span><span className="chalk-soft">Active leads</span></div>
        <div className={styles.stat}><span className={cn(styles.statNum, "chalk")}>{unpaid}</span><span className="chalk-soft">Sessions not paid yet</span></div>
        <div className={styles.stat}><span className={cn(styles.statNum, styles.statTheme, "chalk")}>{theme.label}</span><span className="chalk-soft">Current theme</span></div>
      </div>
      {leadsError && <p className={cn(styles.hintSmall, "chalk-soft")}>Lead numbers appear once the database is connected.</p>}
    </section>
  );
}

/* ---------------- settings ---------------- */

function SettingsPanel({
  api,
  storageReady,
  spanishStatus,
  onSetSpanishPublication,
  onSignOut,
}: {
  api: ReturnType<typeof getAdminApi>;
  storageReady: boolean;
  spanishStatus: SpanishPublicationStatus;
  onSetSpanishPublication: (enabled: boolean) => Promise<SpanishPublicationStatus>;
  onSignOut: () => void;
}) {
  const [publicationBusy, setPublicationBusy] = useState(false);
  const [publicationNote, setPublicationNote] = useState<Note>(null);

  const changePublication = async () => {
    setPublicationBusy(true);
    setPublicationNote(null);
    try {
      const status = await onSetSpanishPublication(!spanishStatus.enabled);
      setPublicationNote({
        kind: "ok",
        text: status.published ? "Spanish website is published." : "Spanish website is hidden.",
      });
    } catch (error) {
      setPublicationNote({ kind: "error", text: error instanceof Error ? error.message : "Couldn't change Spanish publication." });
    } finally {
      setPublicationBusy(false);
    }
  };

  return (
    <section className={styles.section} aria-label="Settings">
      <GallerySwitch api={api} />
      <h2 className={cn(styles.h2, "chalk")}>Spanish website</h2>
      <ChalkBox className={styles.publicationCard} seed={965} wobble={2.2} strokeWidth={2.2} color={spanishStatus.published ? "var(--sun-yellow)" : "var(--chalk-white)"}>
        <div className={styles.publicationHead}>
          <div>
            <p className={cn(styles.publicationState, spanishStatus.published ? styles.publicationLive : "", "chalk") }>
              {spanishStatus.published ? "Published" : spanishStatus.enabled ? "On, but safely hidden" : "Hidden"}
            </p>
            <p className={cn(styles.hintSmall, "chalk-soft")}>
              {spanishStatus.published
                ? "Families can use /es and the EN | ES switcher."
                : spanishStatus.enabled
                  ? "The switch is on, but a missing translation is keeping every Spanish route hidden."
                  : "English stays live. Spanish routes, links and search listings stay hidden."}
            </p>
          </div>
          <ChalkButton
            variant={spanishStatus.enabled ? "outline" : "solid"}
            onClick={changePublication}
            disabled={publicationBusy || !storageReady}
            seed={966}
          >
            {publicationBusy ? "Saving…" : spanishStatus.enabled ? "Hide Spanish website" : "Publish Spanish website"}
          </ChalkButton>
        </div>
        {spanishStatus.issues.length > 0 && (
          <div className={styles.publicationIssues}>
            <p className={cn(styles.hintSmall, "chalk-soft")}>Before Spanish can be published, complete:</p>
            <ul>
              {spanishStatus.issues.map((issue) => <li key={issue} className="chalk-soft">{issue}</li>)}
            </ul>
          </div>
        )}
        <p className={cn(styles.hintSmall, "chalk-soft")}>No Vercel setting or redeploy is needed. Changes take effect for the next visitor.</p>
        {publicationNote && (
          <p className={cn(publicationNote.kind === "ok" ? styles.ok : styles.error, "chalk-soft")} role={publicationNote.kind === "error" ? "alert" : "status"}>
            {publicationNote.text}
          </p>
        )}
      </ChalkBox>

      <WebsiteReviews api={api} />

      <h2 className={cn(styles.h2, "chalk")}>Sign-in</h2>
      <SignInDevices />
      <p className={cn(styles.muted, "chalk-soft")}>
        The owner password is set with ADMIN_PASSWORD in Vercel and always works as a backup, with your email or without it. To change it, update the
        variable and redeploy.
      </p>
      <ChalkButton variant="outline" onClick={onSignOut} seed={970}>Sign out</ChalkButton>
      <h2 className={cn(styles.h2, "chalk")}>People who can sign in</h2>
      <PeoplePanel />
      <h2 className={cn(styles.h2, "chalk")}>Connections</h2>
      <ul className={styles.connList}>
        <li className="chalk-soft"><b>Photos &amp; theme storage (Vercel Blob):</b> {storageReady ? "connected" : "not connected yet"}</li>
        <li className="chalk-soft"><b>Bookings &amp; availability:</b> Neon database (DATABASE_URL)</li>
        <li className="chalk-soft"><b>Calendar:</b> Outlook via Microsoft Graph (MICROSOFT_* variables)</li>
        <li className="chalk-soft"><b>Booking emails:</b> Resend (RESEND_API_KEY, BOOKING_FROM_EMAIL, BOOKING_INTERNAL_FROM_EMAIL, BOOKING_NOTIFICATION_EMAIL)</li>
      </ul>
      <p className={cn(styles.hintSmall, "chalk-soft")}>These are set in Vercel → Settings → Environment Variables. The README explains each one.</p>
    </section>
  );
}

const deviceDate = (iso: string) => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" }).format(new Date(iso));

/** Face ID / Touch ID devices and "Sign out all other devices" (live site only). */
function SignInDevices() {
  const [list, setList] = useState<PasskeyList | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  // Each message shows next to the button it answers.
  const [note, setNote] = useState<(Note & { about: "devices" | "others" }) | null>(null);
  const supported = passkeysSupported();

  useEffect(() => {
    listPasskeys().then(setList).catch((error: Error) => setNote({ kind: "error", text: error.message, about: "devices" }));
  }, []);

  const add = async () => {
    setBusy("add");
    setNote(null);
    const result = await addPasskey();
    if (result.ok) {
      if (result.list) setList(result.list);
      setNote({ kind: "ok", text: "This device can now sign in with Face ID / Touch ID.", about: "devices" });
    } else if (result.error) setNote({ kind: "error", text: result.error, about: "devices" });
    setBusy(null);
  };

  const remove = async (id: string, label: string) => {
    const last = list?.passkeys.length === 1;
    if (!window.confirm(`Remove ${label}? ${last ? "Sign-in will need the password again." : "It will need the password next time."}`)) return;
    setBusy(id);
    setNote(null);
    try {
      setList(await removePasskey(id));
      setNote({ kind: "ok", text: `${label} removed.`, about: "devices" });
    } catch (error) {
      setNote({ kind: "error", text: (error as Error).message, about: "devices" });
    }
    setBusy(null);
  };

  const signOutOthers = async () => {
    if (!window.confirm("Sign out every other phone and computer now? This one stays signed in.")) return;
    setBusy("others");
    setNote(null);
    try {
      await signOutOtherDevices();
      setNote({ kind: "ok", text: "Every other device is signed out.", about: "others" });
    } catch (error) {
      setNote({ kind: "error", text: (error as Error).message, about: "others" });
    }
    setBusy(null);
  };

  const message = (about: "devices" | "others") =>
    note?.about === about && (
      <p className={cn(note.kind === "ok" ? styles.ok : styles.error, "chalk-soft")} role={note.kind === "error" ? "alert" : "status"}>
        {note.text}
      </p>
    );

  if (!list) return note ? <p className={cn(styles.error, "chalk-soft")} role="alert">{note.text}</p> : <p className={cn(styles.muted, "chalk-soft")}>Loading…</p>;

  return (
    <>
      {!list.ready ? (
        <p className={cn(styles.muted, "chalk-soft")}>
          Face ID / Touch ID sign-in needs a one-time database update (migration 0020). Until then, sign in with the password.
        </p>
      ) : (
        <>
          <p className={cn(styles.muted, "chalk-soft")}>
            Sign in with Face ID or Touch ID instead of typing the password. Add each phone or computer you use; an
            iPhone and a Mac on the same Apple account share theirs through iCloud Keychain.
          </p>
          {list.passkeys.length > 0 && (
            <ul className={styles.deviceList} aria-label="Devices that can sign in with Face ID / Touch ID">
              {list.passkeys.map((p) => (
                <li key={p.id} className={styles.deviceRow}>
                  <div>
                    <p className={styles.deviceName}>{p.label}</p>
                    <p className={cn(styles.hintSmall, "chalk-soft")}>
                      Added {deviceDate(p.createdAt)} · {p.lastUsedAt ? `last used ${deviceDate(p.lastUsedAt)}` : "not used yet"}
                      {p.synced ? " · synced to your other devices" : ""}
                    </p>
                  </div>
                  <button type="button" className={cn(styles.linkButton, "chalk-soft")} onClick={() => remove(p.id, p.label)} disabled={busy !== null}>
                    {busy === p.id ? "Removing…" : "Remove"}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {supported ? (
            <div className={styles.signInActions}>
              <ChalkButton variant="solid" onClick={add} disabled={busy !== null} seed={971}>
                {busy === "add" ? "Waiting for Face ID / Touch ID…" : "Add Face ID / Touch ID on this device"}
              </ChalkButton>
            </div>
          ) : (
            <p className={cn(styles.hintSmall, "chalk-soft")}>This browser can&apos;t use Face ID / Touch ID. Try Safari or Chrome on your phone or computer.</p>
          )}
          {message("devices")}
        </>
      )}
      <p className={cn(styles.muted, "chalk-soft")}>
        Lost a phone, or signed in on someone else&apos;s computer? This signs every other device out right away. This one stays
        signed in, and the families&apos; payment links keep working.
      </p>
      <div className={styles.signInActions}>
        <ChalkButton variant="outline" onClick={signOutOthers} disabled={busy !== null || !list.ready} seed={972}>
          {busy === "others" ? "Signing out…" : "Sign out all other devices"}
        </ChalkButton>
      </div>
      {message("others")}
    </>
  );
}

/* ---------------- login ---------------- */

function Login({ api, authReady, onSignedIn }: { api: ReturnType<typeof getAdminApi>; authReady: boolean; onSignedIn: () => Promise<void> }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [passkeyReady, setPasskeyReady] = useState(false);
  const [passkeyError, setPasskeyError] = useState<string | null>(null);

  useEffect(() => {
    passkeySignInAvailable().then(setPasskeyReady);
  }, []);

  const signInWithDevice = async () => {
    setBusy(true);
    setPasskeyError(null);
    const result = await signInWithPasskey();
    if (result.ok) await onSignedIn();
    else setPasskeyError(result.error);
    setBusy(false);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!password) return setError("Enter your password.");
    setBusy(true);
    setError(null);
    const res = await api.login(email.trim(), password);
    if (res.ok) await onSignedIn();
    else setError(res.error ?? "That email or password isn't right.");
    setBusy(false);
  };

  return (
    <ChalkBox className={styles.login} seed={801} wobble={3} strokeWidth={2.6}>
      <h1 className={cn(styles.h1, "chalk")}>Owner area</h1>
      <p className={cn(styles.muted, "chalk-soft")}>Sign in with your email and password.</p>
      {!authReady && (
        <p className={cn(styles.bannerError, "chalk-soft")}>The owner password isn&apos;t set up yet. Add ADMIN_PASSWORD and ADMIN_SESSION_SECRET in Vercel (see README).</p>
      )}
      {passkeyReady && (
        <div className={styles.loginPasskey}>
          <ChalkButton variant="solid" onClick={signInWithDevice} disabled={busy} seed={803}>
            {busy ? "Checking…" : "Sign in with Face ID / Touch ID"}
          </ChalkButton>
          {passkeyError && (
            <p className={cn(styles.error, "chalk-soft")} role="alert">
              {passkeyError}
            </p>
          )}
          <p className={cn(styles.loginOr, "chalk-soft")}>or use your email and password</p>
        </div>
      )}
      <form onSubmit={submit} className={styles.loginForm} noValidate>
        <label htmlFor="admin-email" className={cn(styles.label, "chalk-soft")}>
          Email
        </label>
        <input id="admin-email" className={styles.input} type="email" inputMode="email" autoComplete="username" autoCapitalize="none" spellCheck={false} value={email} onChange={(e) => setEmail(e.target.value)} />
        <label htmlFor="admin-password" className={cn(styles.label, "chalk-soft")}>
          Password
        </label>
        <input
          id="admin-password"
          className={styles.input}
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "admin-password-error" : undefined}
        />
        {error && (
          <p id="admin-password-error" className={cn(styles.error, "chalk-soft")} role="alert">
            {error}
          </p>
        )}
        <ChalkButton type="submit" variant="solid" disabled={busy} seed={802}>
          {busy ? "Signing in…" : "Sign in"}
        </ChalkButton>
        <p className={cn(styles.hintSmall, "chalk-soft")}>Forgot your password? Ask Adrian for a new password link.</p>
      </form>
    </ChalkBox>
  );
}

/* ---------------- theme ---------------- */

function ThemePanel({ settings, onSave }: { settings: SiteSettings; onSave: (s: SiteSettings) => Promise<SiteSettings> }) {
  const [busy, setBusy] = useState<TinyHumansTheme | null>(null);
  const [note, setNote] = useState<Note>(null);

  const choose = async (id: TinyHumansTheme) => {
    setBusy(id);
    setNote(null);
    try {
      await onSave({ ...settings, themeId: id });
      setNote({ kind: "ok", text: `${themes[id].label} theme is live.` });
    } catch (e) {
      setNote({ kind: "error", text: e instanceof Error ? e.message : "Couldn't change the theme." });
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className={styles.section} aria-labelledby="theme-title">
      <h2 id="theme-title" className={cn(styles.h2, "chalk")}>Website theme</h2>
      <p className={cn(styles.muted, "chalk-soft")}>Changes the logo, the opening animation, colors and decorations across the whole site.</p>
      <div className={styles.themes}>
        {THEME_IDS.map((id, i) => {
          const t = themes[id];
          const live = settings.themeId === id;
          return (
            <ChalkBox key={id} className={cn(styles.themeCard, live ? styles.themeLive : "")} seed={820 + i} wobble={2.4} strokeWidth={live ? 3 : 2.2} color={live ? "var(--sun-yellow)" : "var(--chalk-white)"}>
              <div className={styles.themeLogo}>
                <TinyHumansLogo logo={t.logo} state="drawn" />
              </div>
              {live ? (
                <p className={cn(styles.liveTag, "chalk-soft")} aria-live="polite">Live now</p>
              ) : (
                <ChalkButton variant="outline" onClick={() => choose(id)} disabled={busy !== null} seed={830 + i} className={styles.themeButton}>
                  {busy === id ? "Switching…" : t.buttonLabel}
                </ChalkButton>
              )}
            </ChalkBox>
          );
        })}
      </div>
      {note && (
        <p className={cn(note.kind === "ok" ? styles.ok : styles.error, "chalk-soft")} role={note.kind === "error" ? "alert" : "status"}>
          {note.text}{" "}
          {note.kind === "ok" && <span>Visitors see it on their next page load.</span>}
        </p>
      )}
    </section>
  );
}
