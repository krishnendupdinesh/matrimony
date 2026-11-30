"use client";
// app/profile/page.tsx — member self-edit profile page using shared ProfileFormSections.
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, ApiError } from "@/lib/api";
import type { OwnProfile } from "@/lib/types";
import { useAuth } from "../components/AuthProvider";
import Navbar from "../components/AppNavbar";
import AppFooter from "../components/AppFooter";
import {
  apiProfileToForm,
  formToApiPayload,
  INITIAL_PROFILE_FORM,
  ProfileFormSections,
  type ProfileFormData,
} from "../components/profile/ProfileFormSections";
import "../styles/dashboard.css";
import "./profile.css";

type Photo = { id: string; url: string; file?: File };
const MAX_PHOTOS = 6;

export default function ProfilePage() {
  const router = useRouter();
  const { refresh } = useAuth();
  const [form, setForm] = useState<ProfileFormData>(INITIAL_PROFILE_FORM);
  const [genderLocked, setGenderLocked] = useState(false);
  const [editedByStaffAt, setEditedByStaffAt] = useState<string | null>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [primaryId, setPrimaryId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const photosRef = useRef<Photo[]>([]);

  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);

  // Load existing profile from backend on mount
  useEffect(() => {
    let active = true;
    apiFetch<{ profile: OwnProfile }>("/api/profile")
      .then(({ profile: p }) => {
        if (!active || !p) return;
        const mapped = apiProfileToForm(p as unknown as Record<string, unknown>);
        setGenderLocked(Boolean(mapped.gender));
        setEditedByStaffAt(p.editedByStaffAt || null);
        setForm(mapped);
        if (Array.isArray(p.photos)) {
          setPhotos(p.photos.map((ph) => ({ id: ph.id, url: ph.url })));
          const primary = p.photos.find((ph) => ph.isPrimary) || p.photos[0];
          setPrimaryId(primary ? primary.id : null);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Revoke object URLs on unmount
  useEffect(() => {
    return () => {
      photosRef.current.forEach((p) => p.file && URL.revokeObjectURL(p.url));
    };
  }, []);

  const set =
    (k: keyof ProfileFormData) =>
    (e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
      setForm((f) => ({ ...f, [k]: e.target.value }));
      setSaved(false);
    };

  const addPhotos = (e: ChangeEvent<HTMLInputElement>) => {
    setError("");
    const files = Array.from(e.target.files ?? []);
    const next: Photo[] = [];
    for (const file of files) {
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
        setError("Only JPG, PNG or WebP photos are allowed.");
        continue;
      }
      if (file.size > 5 * 1024 * 1024) {
        setError("Each photo must be under 5 MB.");
        continue;
      }
      if (photos.length + next.length >= MAX_PHOTOS) {
        setError(`You can add up to ${MAX_PHOTOS} photos.`);
        break;
      }
      next.push({ id: crypto.randomUUID(), url: URL.createObjectURL(file), file });
    }
    if (next.length) {
      setPhotos((p) => [...p, ...next]);
      setPrimaryId((id) => id ?? next[0].id);
    }
    e.target.value = "";
  };

  const removePhoto = (id: string) => {
    const target = photos.find((p) => p.id === id);
    if (target?.file) URL.revokeObjectURL(target.url);
    const left = photos.filter((p) => p.id !== id);
    setPhotos(left);
    if (primaryId === id) setPrimaryId(left[0]?.id ?? null);
  };

  const save = async () => {
    const isKerala = form.state === "Kerala";
    const resolvedDistrict = isKerala ? form.district : form.otherDistrict;
    if (!form.name.trim()) {
      setError("Please enter your full name.");
      return;
    }
    if (!form.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setError("Please enter a valid email address.");
      return;
    }
    if (!form.gender) {
      setError("Please select your gender.");
      return;
    }
    if (!form.dob) {
      setError("Please select your date of birth.");
      return;
    }
    if (!resolvedDistrict.trim() || !form.place.trim()) {
      setError("Please enter your district and place.");
      return;
    }

    setError("");
    setSaving(true);
    try {
      const payload = formToApiPayload(form, { includeEmail: true });
      await apiFetch("/api/profile", { method: "PUT", body: payload });

      const newFiles = photos.filter((p) => p.file);
      if (newFiles.length > 0) {
        const fd = new FormData();
        newFiles.forEach((p) => p.file && fd.append("photos", p.file));
        const photoRes = await apiFetch<{ photos: { id: string; url: string; isPrimary: boolean }[] }>(
          "/api/profile/photos",
          { method: "POST", body: fd },
        );
        if (Array.isArray(photoRes.photos)) {
          setPhotos(photoRes.photos.map((ph) => ({ id: ph.id, url: ph.url })));
          const primary = photoRes.photos.find((ph) => ph.isPrimary) || photoRes.photos[0];
          setPrimaryId(primary ? primary.id : null);
        }
      }

      setSaved(true);
      await refresh();
      router.push("/dashboard");
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Could not save your profile. Check your connection and try again.");
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="dash-page">
      <Navbar name={form.name || "Member"} />
      <main className="pf">
        <header className="pf__head">
          <h1>My profile</h1>
          <p className="muted">A complete profile gets more replies. Fields marked * are required.</p>
          {editedByStaffAt && (
            <p className="note" style={{ marginTop: 10 }}>
              Updated by Manasammatham support on{" "}
              {new Date(editedByStaffAt).toLocaleDateString("en-IN", {
                day: "numeric",
                month: "short",
                year: "numeric",
              })}
              .
            </p>
          )}
        </header>

        {/* PHOTOS */}
        <section className="card pf__sec" id="photos">
          <h2>Photos</h2>
          <p className="muted">
            Add up to {MAX_PHOTOS} clear photos of yourself. Choose the one shown first on your profile.
          </p>
          <div className="photos">
            {photos.map((p) => (
              <figure key={p.id} className={`photo-tile ${p.id === primaryId ? "is-primary" : ""}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.url} alt="Your profile photo" />
                {p.id === primaryId && <span className="badge">Profile photo</span>}
                <figcaption>
                  {p.id !== primaryId && (
                    <button type="button" onClick={() => setPrimaryId(p.id)}>
                      Set as profile photo
                    </button>
                  )}
                  <button type="button" className="danger" onClick={() => removePhoto(p.id)}>
                    Remove
                  </button>
                </figcaption>
              </figure>
            ))}
            {photos.length < MAX_PHOTOS && (
              <button type="button" className="photo-add" onClick={() => fileRef.current?.click()}>
                <b>+</b>
                <span>Add photos</span>
              </button>
            )}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            hidden
            onChange={addPhotos}
          />
          <small className="muted">
            JPG, PNG or WebP, up to 5 MB each. Photos are checked before they appear to others.
          </small>
        </section>

        {/* SHARED PROFILE SECTIONS */}
        <ProfileFormSections form={form} setField={set} genderLocked={genderLocked} />

        {/* Sticky save bar */}
        <div className="savebar">
          <div className="savebar__msg" role="status">
            {error ? (
              <span className="err">{error}</span>
            ) : saved ? (
              <span className="ok">Profile saved</span>
            ) : (
              <span className="muted">Unsaved changes will be lost if you leave.</span>
            )}
          </div>
          <button type="button" className="btn btn--solid" onClick={save} disabled={saving}>
            {saving ? "Saving…" : "Save changes"}
          </button>
        </div>
      </main>
      <AppFooter />
    </div>
  );
}
