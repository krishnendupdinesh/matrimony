"use client";
// app/settings/page.tsx — live account, privacy, notifications, blocked list, and profile visibility settings.
import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch, ApiError } from "@/lib/api";
import type { BlockItem, UserSettings } from "@/lib/types";
import { useAuth } from "../components/AuthProvider";
import PageShell from "../components/PageShell";

const Switch = ({
  label,
  hint,
  on,
  set,
  disabled,
}: {
  label: string;
  hint?: string;
  on: boolean;
  set: (v: boolean) => void;
  disabled?: boolean;
}) => (
  <label className="tgl">
    <span>
      <b>{label}</b>
      {hint && <small>{hint}</small>}
    </span>
    <input
      type="checkbox"
      role="switch"
      checked={on}
      disabled={disabled}
      onChange={(e) => set(e.target.checked)}
    />
  </label>
);

const DEFAULT_SETTINGS: UserSettings = {
  showPhotoTo: "members",
  showContactTo: "accepted_premium",
  showOnlineStatus: true,
  showLastSeen: true,
  hideProfile: false,
  notifyInterests: true,
  notifyMessages: true,
  notifyProfileViews: true,
  notifyEmail: true,
};

const SECTIONS = [
  { id: "account", label: "Account & password" },
  { id: "privacy", label: "Privacy controls" },
  { id: "notifications", label: "Notifications" },
  { id: "blocked", label: "Blocked members" },
  { id: "danger", label: "Hide or delete" },
] as const;

export default function Settings() {
  const router = useRouter();
  const { user, loading: authLoading, logout } = useAuth();

  const [activeSection, setActiveSection] = useState<string>("account");
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState("");
  const [saved, setSaved] = useState("");
  const flash = (k: string) => {
    setSaved(k);
    setTimeout(() => setSaved(""), 3000);
  };

  // Password
  const [pw, setPw] = useState({ cur: "", next: "", again: "" });
  const [pwErr, setPwErr] = useState("");
  const [pwBusy, setPwBusy] = useState(false);

  // Settings (privacy, notifications, hideProfile)
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [settingsErr, setSettingsErr] = useState("");
  const [savingPriv, setSavingPriv] = useState(false);
  const [savingNotif, setSavingNotif] = useState(false);
  const [savingHide, setSavingHide] = useState(false);

  // Blocked members (loaded from GET /api/blocks)
  const [blocked, setBlocked] = useState<BlockItem[]>([]);
  const [blockErr, setBlockErr] = useState("");
  const [unblockingId, setUnblockingId] = useState<string | null>(null);

  // Danger zone (deactivate account)
  const [confirm, setConfirm] = useState("");
  const [deletePw, setDeletePw] = useState("");
  const [deleteErr, setDeleteErr] = useState("");
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace("/login");
    }
  }, [authLoading, user, router]);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setLoadErr("");
    try {
      const [settingsRes, blocksRes] = await Promise.allSettled([
        apiFetch<{ settings: UserSettings }>("/api/settings"),
        apiFetch<{ blocks: BlockItem[] }>("/api/blocks"),
      ]);
      if (settingsRes.status === "fulfilled" && settingsRes.value.settings) {
        setSettings(settingsRes.value.settings);
      }
      if (blocksRes.status === "fulfilled") {
        setBlocked(blocksRes.value.blocks || []);
      } else {
        setBlockErr("Could not load blocked members.");
      }
    } catch (err) {
      setLoadErr(err instanceof ApiError ? err.message : "Could not load settings.");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const changePw = async (e: FormEvent) => {
    e.preventDefault();
    setPwErr("");
    if (pw.next.length < 8) return setPwErr("New password must be at least 8 characters.");
    if (pw.next !== pw.again) return setPwErr("The two new passwords do not match.");
    if (pw.next === pw.cur) return setPwErr("Choose a password you have not used here before.");

    setPwBusy(true);
    try {
      await apiFetch("/api/auth/change-password", {
        method: "POST",
        body: { currentPassword: pw.cur, newPassword: pw.next },
      });
      setPw({ cur: "", next: "", again: "" });
      flash("pw");
    } catch (err) {
      setPwErr(err instanceof ApiError ? err.message : "Could not change password.");
    } finally {
      setPwBusy(false);
    }
  };

  const persistSettings = async (next: UserSettings, section: "priv" | "notif" | "hide") => {
    setSettingsErr("");
    if (section === "priv") setSavingPriv(true);
    if (section === "notif") setSavingNotif(true);
    if (section === "hide") setSavingHide(true);
    try {
      const res = await apiFetch<{ settings: UserSettings }>("/api/settings", {
        method: "PUT",
        body: next,
      });
      setSettings(res.settings);
      flash(section);
    } catch (err) {
      setSettingsErr(err instanceof ApiError ? err.message : "Could not save settings.");
    } finally {
      setSavingPriv(false);
      setSavingNotif(false);
      setSavingHide(false);
    }
  };

  const handleUnblock = async (item: BlockItem) => {
    setBlockErr("");
    setUnblockingId(item.blockedId);
    try {
      await apiFetch(`/api/blocks/${encodeURIComponent(item.blockedId)}`, { method: "DELETE" });
      setBlocked((prev) => prev.filter((x) => x.blockedId !== item.blockedId));
    } catch (err) {
      setBlockErr(err instanceof ApiError ? err.message : "Could not unblock member.");
    } finally {
      setUnblockingId(null);
    }
  };

  const handleToggleHide = async (hideProfile: boolean) => {
    const next = { ...settings, hideProfile };
    setSettings(next);
    await persistSettings(next, "hide");
  };

  const handleDeactivate = async () => {
    setDeleteErr("");
    if (confirm !== "DELETE" || !deletePw) return;
    setDeleting(true);
    try {
      await apiFetch("/api/account/deactivate", {
        method: "POST",
        body: { password: deletePw },
      });
      await logout();
      router.replace("/login");
    } catch (err) {
      setDeleteErr(err instanceof ApiError ? err.message : "Could not deactivate account.");
    } finally {
      setDeleting(false);
    }
  };

  if (authLoading || !user) {
    return (
      <PageShell>
        <p className="muted">Loading…</p>
      </PageShell>
    );
  }

  return (
    <PageShell>
      <header className="pg-head">
        <div className="pg-head__copy">
          <h1 className="pg__h">Settings and privacy</h1>
          <p className="muted">Manage your password, profile visibility, alerts, and blocked members.</p>
        </div>
        <div className="pg-head__actions">
          <Link href="/help" className="btn btn--outline">
            Need help?
          </Link>
        </div>
      </header>

      {loadErr && (
        <p className="err" role="alert" style={{ marginBottom: 14 }}>
          {loadErr}
        </p>
      )}
      {settingsErr && (
        <p className="err" role="alert" style={{ marginBottom: 14 }}>
          {settingsErr}
        </p>
      )}

      <div className="pg-split-set">
        {/* Left navigation rail */}
        <nav className="pg-sidenav pg-sticky" aria-label="Settings sections">
          {SECTIONS.map((s) => (
            <a
              key={s.id}
              href={`#${s.id}`}
              className={activeSection === s.id ? "on" : ""}
              onClick={() => setActiveSection(s.id)}
            >
              {s.label}
            </a>
          ))}
        </nav>

        {/* Right settings content */}
        <div className="stack" style={{ gap: 20 }}>
          <section className="card stack" id="account">
            <div className="pg-card-hd">
              <h2>Account &amp; password</h2>
              <p>
                Mobile number and email are updated after verification.{" "}
                <Link href="/help" className="link">
                  Contact support
                </Link>
              </p>
            </div>
            <form className="stack" onSubmit={changePw}>
              <label className="field">
                <span>Current password</span>
                <input
                  type="password"
                  autoComplete="current-password"
                  value={pw.cur}
                  onChange={(e) => setPw({ ...pw, cur: e.target.value })}
                  required
                />
              </label>
              <div className="two">
                <label className="field">
                  <span>New password</span>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={pw.next}
                    onChange={(e) => setPw({ ...pw, next: e.target.value })}
                    required
                  />
                </label>
                <label className="field">
                  <span>Confirm new password</span>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={pw.again}
                    onChange={(e) => setPw({ ...pw, again: e.target.value })}
                    required
                  />
                </label>
              </div>
              {pwErr && (
                <p className="err" role="alert">
                  {pwErr}
                </p>
              )}
              {saved === "pw" && (
                <p className="okmsg" role="status">
                  Password changed
                </p>
              )}
              <div>
                <button className="btn btn--solid btn--inline" disabled={pwBusy}>
                  {pwBusy ? "Saving…" : "Change password"}
                </button>
              </div>
            </form>
          </section>

          <section className="card stack" id="privacy">
            <div className="pg-card-hd">
              <h2>Who can see what</h2>
              <p>Control how much of your profile is visible to other members.</p>
            </div>
            <div className="two">
              <label className="field">
                <span>My photos</span>
                <select
                  value={settings.showPhotoTo}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      showPhotoTo: e.target.value as UserSettings["showPhotoTo"],
                    })
                  }
                >
                  <option value="everyone">Everyone</option>
                  <option value="members">All members</option>
                  <option value="accepted">Accepted matches only</option>
                </select>
              </label>
              <label className="field">
                <span>My contact details</span>
                <select
                  value={settings.showContactTo}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      showContactTo: e.target.value as UserSettings["showContactTo"],
                    })
                  }
                >
                  <option value="accepted_premium">Premium members after acceptance</option>
                  <option value="accepted">Accepted matches</option>
                  <option value="none">Only me</option>
                </select>
              </label>
            </div>
            <Switch
              label="Show online status"
              hint="Let matches see when you are currently online."
              on={settings.showOnlineStatus}
              set={(v) => setSettings({ ...settings, showOnlineStatus: v })}
            />
            <Switch
              label="Show when I was last active"
              hint="Let matches know when you were recently online."
              on={settings.showLastSeen}
              set={(v) => setSettings({ ...settings, showLastSeen: v })}
            />
            <div className="row">
              <button
                type="button"
                className="btn btn--solid btn--inline"
                disabled={savingPriv || loading}
                onClick={() => persistSettings(settings, "priv")}
              >
                {savingPriv ? "Saving…" : "Save privacy settings"}
              </button>
              {saved === "priv" && (
                <span className="okmsg" role="status">
                  Saved
                </span>
              )}
            </div>
          </section>

          <section className="card stack" id="notifications">
            <div className="pg-card-hd">
              <h2>Notifications</h2>
              <p>Choose which activity alerts you want to receive.</p>
            </div>
            <Switch
              label="Interests"
              hint="Notify me when someone sends or responds to an interest."
              on={settings.notifyInterests}
              set={(v) => setSettings({ ...settings, notifyInterests: v })}
            />
            <Switch
              label="Messages"
              hint="Notify me when I receive a new message."
              on={settings.notifyMessages}
              set={(v) => setSettings({ ...settings, notifyMessages: v })}
            />
            <Switch
              label="Profile views"
              hint="Notify me when a member views my profile."
              on={settings.notifyProfileViews}
              set={(v) => setSettings({ ...settings, notifyProfileViews: v })}
            />
            <Switch
              label="Email alerts"
              hint="Also send important activity updates to my email address."
              on={settings.notifyEmail}
              set={(v) => setSettings({ ...settings, notifyEmail: v })}
            />
            <div className="row">
              <button
                type="button"
                className="btn btn--solid btn--inline"
                disabled={savingNotif || loading}
                onClick={() => persistSettings(settings, "notif")}
              >
                {savingNotif ? "Saving…" : "Save notification settings"}
              </button>
              {saved === "notif" && (
                <span className="okmsg" role="status">
                  Saved
                </span>
              )}
            </div>
          </section>

          <section className="card stack" id="blocked">
            <div className="pg-card-hd">
              <h2>Blocked members</h2>
              <p>Blocked members cannot view your profile, send interests, or message you.</p>
            </div>
            {blockErr && (
              <p className="err" role="alert">
                {blockErr}
              </p>
            )}
            {loading ? (
              <p className="muted" style={{ margin: 0 }}>
                Loading blocked members…
              </p>
            ) : blocked.length === 0 ? (
              <p className="muted" style={{ margin: 0 }}>
                You have not blocked anyone.
              </p>
            ) : (
              <ul className="list">
                {blocked.map((b) => (
                  <li key={b.blockedId}>
                    <span>
                      <b>{b.name}</b>{" "}
                      <small className="muted">{b.profileCode || b.blockedId}</small>
                    </span>
                    <button
                      type="button"
                      className="btn btn--outline btn--sm"
                      disabled={unblockingId === b.blockedId}
                      onClick={() => handleUnblock(b)}
                    >
                      {unblockingId === b.blockedId ? "Unblocking…" : "Unblock"}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card stack danger" id="danger">
            <div className="pg-card-hd">
              <h2>Hide or delete profile</h2>
              <p>Temporarily pause your profile or deactivate your account.</p>
            </div>
            <Switch
              label="Hide my profile"
              hint="Other members cannot find or see you. You can switch this off any time."
              on={settings.hideProfile}
              disabled={savingHide || loading}
              set={handleToggleHide}
            />
            {saved === "hide" && (
              <p className="okmsg" role="status" style={{ margin: 0 }}>
                Profile visibility updated
              </p>
            )}
            <label className="field">
              <span>Delete my profile permanently</span>
              <small>
                Type DELETE and enter your current password to confirm.
              </small>
              <input value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="DELETE" />
            </label>
            <label className="field">
              <span>Current password</span>
              <input
                type="password"
                autoComplete="current-password"
                value={deletePw}
                onChange={(e) => setDeletePw(e.target.value)}
                placeholder="Enter your password to confirm"
              />
            </label>
            {deleteErr && (
              <p className="err" role="alert">
                {deleteErr}
              </p>
            )}
            <div>
              <button
                type="button"
                className="btn btn--danger btn--inline"
                disabled={confirm !== "DELETE" || !deletePw || deleting}
                onClick={handleDeactivate}
              >
                {deleting ? "Deactivating…" : "Delete my profile"}
              </button>
            </div>
          </section>
        </div>
      </div>
    </PageShell>
  );
}
