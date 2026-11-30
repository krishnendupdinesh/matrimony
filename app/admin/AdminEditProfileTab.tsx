"use client";
// app/admin/AdminEditProfileTab.tsx — Admin-assisted profile editor reusing ProfileFormSections with diff confirmation.
import { useMemo, useState, type ChangeEvent } from "react";
import { adminApiFetch } from "@/lib/api";
import type { PartnerPreferences, ProfilePhoto } from "@/lib/types";
import {
  apiProfileToForm,
  computeProfileDiff,
  formToApiPayload,
  INITIAL_PREFERENCES,
  PartnerPreferencesSection,
  ProfileFormSections,
  type FieldDiffItem,
  type ProfileFormData,
} from "../components/profile/ProfileFormSections";
import "../profile/profile.css";

// Type alias with explicit optional profile fields instead of a loose index signature,
// so interface-backed member types (like MemberDetailData) are assignable without casts.
export type AdminEditableMember = {
  id: string;
  name: string;
  profileCode?: string;
  mobile: string;
  email: string;
  gender?: string;
  dob?: string;
  profileFor?: string;
  heightCm?: number | null;
  bodyType?: string;
  maritalStatus?: string;
  motherTongue?: string;
  state?: string;
  district?: string;
  place?: string;
  pincode?: string;
  houseName?: string;
  landmark?: string;
  mapLink?: string;
  addressVisibility?: string;
  religion?: string;
  community?: string;
  subCommunity?: string;
  education?: string;
  college?: string;
  occupation?: string;
  employer?: string;
  income?: string;
  workLocation?: string;
  fatherOccupation?: string;
  motherOccupation?: string;
  siblings?: string;
  familyType?: string;
  familyStatus?: string;
  star?: string;
  rasi?: string;
  dosham?: string;
  timeOfBirth?: string;
  placeOfBirth?: string;
  diet?: string;
  smoking?: string;
  drinking?: string;
  about?: string;
  editedByStaffAt?: string | null;
  horoscopeUrl?: string | null;
  photos?: ProfilePhoto[];
  idVerification?: { id?: string; status: string; reviewedAt?: string | null };
  partnerPreferences?: PartnerPreferences;
  pendingEditRequests?: Array<{
    id: string;
    changes: Record<string, { before: string; after: string }>;
    status: string;
    createdAt: string;
  }>;
};

interface AdminEditProfileTabProps {
  member: AdminEditableMember;
  isSuperAdmin: boolean;
  onSaved: () => Promise<void>;
}

export default function AdminEditProfileTab({
  member,
  isSuperAdmin,
  onSaved,
}: AdminEditProfileTabProps) {
  // AdminEditableMember is a type alias, so it fits Record<string, unknown> directly.
  const initialForm = useMemo(() => apiProfileToForm(member), [member]);
  const initialPrefs = useMemo<PartnerPreferences>(
    () => ({ ...INITIAL_PREFERENCES, ...(member.partnerPreferences || {}) }),
    [member],
  );

  const [form, setForm] = useState<ProfileFormData>(initialForm);
  const [prefs, setPrefs] = useState<PartnerPreferences>(initialPrefs);
  const [reason, setReason] = useState("");
  const [selectedRequestIds, setSelectedRequestIds] = useState<string[]>(() =>
    (member.pendingEditRequests || []).map((r) => r.id),
  );

  const [confirmDiff, setConfirmDiff] = useState<FieldDiffItem[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  // Separate Super Admin verified contact change form
  const [showContactForm, setShowContactForm] = useState(false);
  const [newMobile, setNewMobile] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [contactReason, setContactReason] = useState("");
  const [contactConfirmed, setContactConfirmed] = useState(false);
  const [savingContact, setSavingContact] = useState(false);

  const setField =
    (k: keyof ProfileFormData) =>
    (e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
      setForm((prev) => ({ ...prev, [k]: e.target.value }));
      setMsg("");
    };

  const toggleRequestId = (id: string) => {
    setSelectedRequestIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  // Step 1: Compute diff and show confirmation summary before persisting.
  const handleReviewSave = () => {
    setErr("");
    setMsg("");
    const diff = computeProfileDiff(initialForm, form, initialPrefs, prefs);
    if (diff.length === 0 && selectedRequestIds.length === 0) {
      setErr("No changes detected to save.");
      return;
    }
    setConfirmDiff(diff);
  };

  // Step 2: Persist verified profile & preference updates via PUT /api/admin/members/:id/profile.
  const handleConfirmSave = async () => {
    setSaving(true);
    setErr("");
    setMsg("");
    try {
      const payload = {
        ...formToApiPayload(form, { includeEmail: false }),
        preferences: prefs,
        reason: reason.trim() || undefined,
        closePendingRequestIds: selectedRequestIds,
      };
      await adminApiFetch(`/api/admin/members/${member.id}/profile`, {
        method: "PUT",
        body: payload,
      });
      setConfirmDiff(null);
      setReason("");
      setMsg("Profile updated and logged to audit history. Member has been notified.");
      await onSaved();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Could not save profile changes.");
    } finally {
      setSaving(false);
    }
  };

  // Staff media uploads (photos auto-approved, horoscope, ID document)
  const handleUploadPhotos = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploading(true);
    setErr("");
    setMsg("");
    try {
      const fd = new FormData();
      files.forEach((f) => fd.append("photos", f));
      await adminApiFetch(`/api/admin/members/${member.id}/photos`, {
        method: "POST",
        body: fd,
      });
      setMsg("Photo(s) uploaded and auto-approved.");
      await onSaved();
    } catch (ex: unknown) {
      setErr(ex instanceof Error ? ex.message : "Photo upload failed.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleSetPrimaryPhoto = async (photoId: string) => {
    setUploading(true);
    setErr("");
    try {
      await adminApiFetch(`/api/admin/members/${member.id}/photos/${photoId}/primary`, {
        method: "PATCH",
      });
      setMsg("Primary photo updated.");
      await onSaved();
    } catch (ex: unknown) {
      setErr(ex instanceof Error ? ex.message : "Could not update primary photo.");
    } finally {
      setUploading(false);
    }
  };

  const handleDeletePhoto = async (photoId: string) => {
    if (!window.confirm("Remove this member photo?")) return;
    setUploading(true);
    setErr("");
    try {
      await adminApiFetch(`/api/admin/members/${member.id}/photos/${photoId}`, {
        method: "DELETE",
      });
      setMsg("Photo removed.");
      await onSaved();
    } catch (ex: unknown) {
      setErr(ex instanceof Error ? ex.message : "Could not remove photo.");
    } finally {
      setUploading(false);
    }
  };

  const handleUploadHoroscope = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setErr("");
    setMsg("");
    try {
      const fd = new FormData();
      fd.append("horoscope", file);
      await adminApiFetch(`/api/admin/members/${member.id}/horoscope`, {
        method: "POST",
        body: fd,
      });
      setMsg("Horoscope chart uploaded.");
      await onSaved();
    } catch (ex: unknown) {
      setErr(ex instanceof Error ? ex.message : "Horoscope upload failed.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleUploadIdDoc = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setErr("");
    setMsg("");
    try {
      const fd = new FormData();
      fd.append("document", file);
      await adminApiFetch(`/api/admin/members/${member.id}/id-document`, {
        method: "POST",
        body: fd,
      });
      setMsg("ID document uploaded and marked verified.");
      await onSaved();
    } catch (ex: unknown) {
      setErr(ex instanceof Error ? ex.message : "ID document upload failed.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  // Super-admin-only verified phone/email update
  const handleSaveContact = async () => {
    setErr("");
    setMsg("");
    setSavingContact(true);
    try {
      await adminApiFetch(`/api/admin/members/${member.id}/contact`, {
        method: "PATCH",
        body: {
          mobile: newMobile.trim() || undefined,
          email: newEmail.trim() || undefined,
          reason: contactReason.trim(),
          confirmed: contactConfirmed,
        },
      });
      setNewMobile("");
      setNewEmail("");
      setContactReason("");
      setContactConfirmed(false);
      setShowContactForm(false);
      setMsg("Verified contact details updated and logged.");
      await onSaved();
    } catch (ex: unknown) {
      setErr(ex instanceof Error ? ex.message : "Could not update contact details.");
    } finally {
      setSavingContact(false);
    }
  };

  const photos = member.photos || [];
  const pendingRequests = member.pendingEditRequests || [];

  return (
    <div style={{ display: "grid", gap: 14 }}>
      {msg && <p className="ok" role="status">{msg}</p>}
      {err && <p className="err" role="alert">{err}</p>}

      {member.editedByStaffAt && (
        <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>
          Last updated by support on{" "}
          {new Date(member.editedByStaffAt).toLocaleString("en-IN", {
            day: "numeric",
            month: "short",
            year: "numeric",
            hour: "numeric",
            minute: "2-digit",
          })}
          .
        </p>
      )}

      {/* Pending member profile edit requests */}
      {pendingRequests.length > 0 && (
        <div className="card" style={{ padding: 14, background: "#fff9ec", borderColor: "#f0d79b" }}>
          <b style={{ fontSize: 13 }}>Pending profile edit request(s) from this member</b>
          <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
            {pendingRequests.map((req) => (
              <label key={req.id} style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 12.5 }}>
                <input
                  type="checkbox"
                  checked={selectedRequestIds.includes(req.id)}
                  onChange={() => toggleRequestId(req.id)}
                  style={{ marginTop: 2 }}
                />
                <span>
                  Close request #{req.id} as handled on save:{" "}
                  {Object.entries(req.changes || {})
                    .map(([f, v]) => `${f}: "${v.before}" → "${v.after}"`)
                    .join("; ")}
                </span>
              </label>
            ))}
          </div>
        </div>
      )}

      {/* Staff Media Uploads: Photos (auto-approved), Horoscope, ID Document */}
      <section className="card pf__sec" style={{ marginBottom: 0 }}>
        <h2>Photos, Horoscope &amp; ID Document</h2>
        <div className="photos" style={{ marginBottom: 10 }}>
          {photos.map((p) => (
            <figure key={p.id} className={`photo-tile ${p.isPrimary ? "is-primary" : ""}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.url} alt="Member photo" />
              {p.isPrimary && <span className="badge">Primary</span>}
              <figcaption>
                {!p.isPrimary && (
                  <button type="button" disabled={uploading} onClick={() => handleSetPrimaryPhoto(p.id)}>
                    Set primary
                  </button>
                )}
                <button type="button" className="danger" disabled={uploading} onClick={() => handleDeletePhoto(p.id)}>
                  Remove
                </button>
              </figcaption>
            </figure>
          ))}
        </div>

        <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}>
          <label className="field">
            <span>Upload member photos (auto-approved)</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              disabled={uploading || photos.length >= 5}
              onChange={handleUploadPhotos}
            />
          </label>
          <label className="field">
            <span>
              Upload / replace horoscope chart{" "}
              {member.horoscopeUrl && (
                <a href={member.horoscopeUrl} target="_blank" rel="noreferrer" className="link">
                  (View current ↗)
                </a>
              )}
            </span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={uploading}
              onChange={handleUploadHoroscope}
            />
          </label>
          <label className="field">
            <span>
              Upload / replace ID document ({member.idVerification?.status || "not_submitted"})
            </span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={uploading}
              onChange={handleUploadIdDoc}
            />
          </label>
        </div>
      </section>

      {/* Reused member profile form sections (excluding verified phone/email/password) */}
      <ProfileFormSections
        form={form}
        setField={setField}
        genderLocked={false}
        hideEmail={true}
        sectionClassName="card pf__sec"
      />

      {/* Reused Partner Preferences section */}
      <PartnerPreferencesSection
        prefs={prefs}
        onChange={setPrefs}
        sectionClassName="card pf__sec"
      />

      {/* Reason / Call reference + Save trigger */}
      <section className="card pf__sec" style={{ marginBottom: 0 }}>
        <h2>Audit reason &amp; save</h2>
        <label className="field">
          <span>Reason / call reference (optional, recorded in audit log)</span>
          <input
            className="ad-input"
            placeholder="e.g. Requested by parent on call #4821 — updated occupation & star"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={300}
          />
        </label>
        <div style={{ display: "flex", gap: 10, marginTop: 12, flexWrap: "wrap", alignItems: "center" }}>
          <button type="button" className="btn btn--solid" onClick={handleReviewSave} disabled={saving}>
            Review &amp; Save Changes
          </button>
          <small className="muted">
            Verified phone, email, and password are excluded here. Member will be notified on save.
          </small>
        </div>
      </section>

      {/* Changed-fields summary confirmation modal/panel */}
      {confirmDiff && (
        <div className="card" style={{ padding: 16, border: "2px solid var(--maroon)", background: "#fff" }}>
          <h3 style={{ margin: "0 0 8px", fontSize: 15 }}>Confirm Profile Changes ({confirmDiff.length})</h3>
          {confirmDiff.length > 0 ? (
            <div className="tblwrap" style={{ marginBottom: 12 }}>
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Field</th>
                    <th>Old value</th>
                    <th>New value</th>
                  </tr>
                </thead>
                <tbody>
                  {confirmDiff.map((item) => (
                    <tr key={item.field}>
                      <td><b>{item.label}</b></td>
                      <td className="muted">{item.oldValue}</td>
                      <td>{item.newValue}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="muted" style={{ fontSize: 13 }}>No profile field changes; selected pending requests will be closed.</p>
          )}
          {reason.trim() && (
            <p style={{ fontSize: 12.5, margin: "0 0 10px" }}>
              <b>Reason / call reference:</b> {reason.trim()}
            </p>
          )}
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" className="btn btn--solid" disabled={saving} onClick={handleConfirmSave}>
              {saving ? "Saving…" : "Confirm & Save"}
            </button>
            <button type="button" className="btn btn--outline" disabled={saving} onClick={() => setConfirmDiff(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Separate Admin-only Change Contact action */}
      {isSuperAdmin && (
        <section className="card pf__sec" style={{ marginBottom: 0 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
            <h2 style={{ margin: 0 }}>Change verified contact (Super Admin only)</h2>
            <button
              type="button"
              className="btn btn--outline btn--sm"
              onClick={() => setShowContactForm((v) => !v)}
            >
              {showContactForm ? "Hide" : "Change phone / email"}
            </button>
          </div>
          {showContactForm && (
            <div style={{ display: "grid", gap: 10, marginTop: 12 }}>
              <div className="grid">
                <label className="field">
                  <span>New 10-digit mobile (optional)</span>
                  <input
                    className="ad-input"
                    inputMode="numeric"
                    maxLength={10}
                    placeholder="Leave blank to keep current"
                    value={newMobile}
                    onChange={(e) => setNewMobile(e.target.value.replace(/\D/g, ""))}
                  />
                </label>
                <label className="field">
                  <span>New email address (optional)</span>
                  <input
                    className="ad-input"
                    type="email"
                    placeholder="Leave blank to keep current"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                  />
                </label>
              </div>
              <label className="field">
                <span>Reason for verified contact change *</span>
                <input
                  className="ad-input"
                  placeholder="e.g. Member lost old SIM — verified identity over call"
                  value={contactReason}
                  onChange={(e) => setContactReason(e.target.value)}
                />
              </label>
              <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13 }}>
                <input
                  type="checkbox"
                  checked={contactConfirmed}
                  onChange={(e) => setContactConfirmed(e.target.checked)}
                />
                <span>I confirm I have verified the member&apos;s identity and authorize this OTP-free contact change.</span>
              </label>
              <div>
                <button
                  type="button"
                  className="btn btn--solid"
                  disabled={savingContact || !contactConfirmed || contactReason.trim().length < 3}
                  onClick={handleSaveContact}
                >
                  {savingContact ? "Updating…" : "Update Verified Contact"}
                </button>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
