"use client";
// app/admin/content/ContentClient.tsx — client logic for managing Banners, FAQs, Success Stories, and Announcements.
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { adminApiFetch } from "@/lib/api";
import type { ContentAnnouncement, ContentBanner, ContentFaq, ContentStory } from "@/lib/types";
import { useAdmin } from "../AdminContext";
import { Badge } from "../ui";

type ContentTab = "banners" | "faqs" | "stories" | "announcements";

function fmtDate(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export default function AdminContentPage() {
  const { hasPermission } = useAdmin();
  const canManage = hasPermission("content.manage");

  const [tab, setTab] = useState<ContentTab>("banners");
  const [banners, setBanners] = useState<ContentBanner[]>([]);
  const [faqs, setFaqs] = useState<ContentFaq[]>([]);
  const [stories, setStories] = useState<ContentStory[]>([]);
  const [announcements, setAnnouncements] = useState<ContentAnnouncement[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  // Banner form (supports both creating and editing ad banners)
  const [editingBannerId, setEditingBannerId] = useState<string | null>(null);
  const [bTitle, setBTitle] = useState("");
  const [bSubtitle, setBSubtitle] = useState("");
  const [bLink, setBLink] = useState("");
  const [bPlacement, setBPlacement] = useState<"hero" | "bottom">("hero");
  const [bOrder, setBOrder] = useState("0");
  const [bStart, setBStart] = useState("");
  const [bEnd, setBEnd] = useState("");
  const [bFile, setBFile] = useState<File | null>(null);
  const [bPreview, setBPreview] = useState<string>("");
  const [bSaving, setBSaving] = useState(false);

  // FAQ form
  const FAQ_CATEGORIES = ["General", "Matches", "Privacy", "Profile", "Payments", "Account", "Safety", "Horoscope", "Other"] as const;
  const [fQuestion, setFQuestion] = useState("");
  const [fAnswer, setFAnswer] = useState("");
  const [fCategory, setFCategory] = useState<string>("General");
  const [fCustomCategory, setFCustomCategory] = useState("");
  const [fOrder, setFOrder] = useState("0");

  // Story form
  const [sCouple, setSCouple] = useState("");
  const [sStory, setSStory] = useState("");
  const [sDate, setSDate] = useState("");
  const [sStatus, setSStatus] = useState<"pending" | "published" | "hidden">("published");
  const [sFile, setSFile] = useState<File | null>(null);

  // Announcement form
  const [aTitle, setATitle] = useState("");
  const [aMessage, setAMessage] = useState("");
  const [aAudience, setAAudience] = useState<"all" | "free" | "premium">("all");

  const loadTab = useCallback(async () => {
    if (!canManage) return;
    setLoading(true);
    setErr("");
    try {
      if (tab === "banners") {
        const d = await adminApiFetch<{ banners: ContentBanner[] }>("/api/admin/content/banners");
        setBanners(d.banners);
      } else if (tab === "faqs") {
        const d = await adminApiFetch<{ faqs: ContentFaq[] }>("/api/admin/content/faqs");
        setFaqs(d.faqs);
      } else if (tab === "stories") {
        const d = await adminApiFetch<{ stories: ContentStory[] }>("/api/admin/content/success-stories");
        setStories(d.stories);
      } else {
        const d = await adminApiFetch<{ announcements: ContentAnnouncement[] }>("/api/admin/content/announcements");
        setAnnouncements(d.announcements);
      }
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Could not load content.");
    } finally {
      setLoading(false);
    }
  }, [canManage, tab]);

  useEffect(() => {
    loadTab();
  }, [loadTab]);

  // ----- Banner actions -----
  const resetBannerForm = () => {
    setEditingBannerId(null);
    setBTitle("");
    setBSubtitle("");
    setBLink("");
    setBPlacement("hero");
    setBOrder("0");
    setBStart("");
    setBEnd("");
    setBFile(null);
    setBPreview("");
  };

  const toDatetimeLocal = (iso?: string | null) => {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const startEditBanner = (b: ContentBanner) => {
    setEditingBannerId(b.id);
    setBTitle(b.title);
    setBSubtitle(b.subtitle || "");
    setBLink(b.link || "");
    setBPlacement(b.placement === "bottom" ? "bottom" : "hero");
    setBOrder(String(b.sortOrder ?? 0));
    setBStart(toDatetimeLocal(b.startAt));
    setBEnd(toDatetimeLocal(b.endAt));
    setBFile(null);
    setBPreview(b.imageUrl || "");
    setErr("");
    setMsg("");
  };

  const handleBannerFile = (file: File | null) => {
    setBFile(file);
    if (file) {
      setBPreview(URL.createObjectURL(file));
    }
  };

  const saveBanner = async (e: FormEvent) => {
    e.preventDefault();
    setErr("");
    setMsg("");
    setBSaving(true);
    try {
      const fd = new FormData();
      fd.append("title", bTitle);
      fd.append("subtitle", bSubtitle);
      fd.append("link", bLink);
      fd.append("placement", bPlacement);
      fd.append("sortOrder", bOrder);
      fd.append("startAt", bStart ? new Date(bStart).toISOString() : "");
      fd.append("endAt", bEnd ? new Date(bEnd).toISOString() : "");
      if (bFile) fd.append("image", bFile);

      if (editingBannerId) {
        await adminApiFetch(`/api/admin/content/banners/${editingBannerId}`, {
          method: "PATCH",
          body: fd,
        });
        setMsg("Ad banner updated.");
      } else {
        await adminApiFetch("/api/admin/content/banners", { method: "POST", body: fd });
        setMsg("Ad banner created and live on homepage.");
      }
      resetBannerForm();
      await loadTab();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to save banner.");
    } finally {
      setBSaving(false);
    }
  };

  const toggleBanner = async (b: ContentBanner) => {
    await adminApiFetch(`/api/admin/content/banners/${b.id}`, {
      method: "PATCH",
      body: { active: !b.active },
    });
    await loadTab();
  };

  const moveBanner = async (b: ContentBanner, delta: number) => {
    await adminApiFetch(`/api/admin/content/banners/${b.id}`, {
      method: "PATCH",
      body: { sortOrder: b.sortOrder + delta },
    });
    await loadTab();
  };

  const removeBanner = async (b: ContentBanner) => {
    if (!window.confirm(`Delete banner '${b.title}'?`)) return;
    await adminApiFetch(`/api/admin/content/banners/${b.id}`, { method: "DELETE" });
    setMsg("Banner deleted.");
    await loadTab();
  };

  // ----- FAQ actions -----
  const addFaq = async (e: FormEvent) => {
    e.preventDefault();
    setErr("");
    setMsg("");
    try {
      const resolvedCategory = fCategory === "Other" ? fCustomCategory.trim() || "General" : fCategory;
      await adminApiFetch("/api/admin/content/faqs", {
        method: "POST",
        body: { question: fQuestion, answer: fAnswer, category: resolvedCategory, sortOrder: Number(fOrder) || 0 },
      });
      setFQuestion("");
      setFAnswer("");
      setFCustomCategory("");
      setFOrder("0");
      setMsg("FAQ created.");
      await loadTab();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to create FAQ.");
    }
  };

  const toggleFaq = async (f: ContentFaq) => {
    await adminApiFetch(`/api/admin/content/faqs/${f.id}`, {
      method: "PATCH",
      body: { active: !f.active },
    });
    await loadTab();
  };

  const moveFaq = async (f: ContentFaq, delta: number) => {
    await adminApiFetch(`/api/admin/content/faqs/${f.id}`, {
      method: "PATCH",
      body: { sortOrder: f.sortOrder + delta },
    });
    await loadTab();
  };

  const removeFaq = async (f: ContentFaq) => {
    if (!window.confirm("Delete this FAQ?")) return;
    await adminApiFetch(`/api/admin/content/faqs/${f.id}`, { method: "DELETE" });
    setMsg("FAQ deleted.");
    await loadTab();
  };

  // ----- Story actions -----
  const addStory = async (e: FormEvent) => {
    e.preventDefault();
    setErr("");
    setMsg("");
    try {
      const fd = new FormData();
      fd.append("coupleNames", sCouple);
      fd.append("story", sStory);
      if (sDate) fd.append("weddingDate", sDate);
      fd.append("status", sStatus);
      if (sFile) fd.append("photo", sFile);
      await adminApiFetch("/api/admin/content/success-stories", { method: "POST", body: fd });
      setSCouple("");
      setSStory("");
      setSDate("");
      setSFile(null);
      setMsg("Success story created.");
      await loadTab();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to create story.");
    }
  };

  const setStoryStatus = async (s: ContentStory, nextStatus: ContentStory["status"]) => {
    await adminApiFetch(`/api/admin/content/success-stories/${s.id}`, {
      method: "PATCH",
      body: { status: nextStatus },
    });
    await loadTab();
  };

  const removeStory = async (s: ContentStory) => {
    if (!window.confirm(`Delete success story for '${s.coupleNames}'?`)) return;
    await adminApiFetch(`/api/admin/content/success-stories/${s.id}`, { method: "DELETE" });
    setMsg("Success story deleted.");
    await loadTab();
  };

  // ----- Announcement actions -----
  const sendAnnouncement = async (e: FormEvent) => {
    e.preventDefault();
    if (!window.confirm(`Send this announcement to '${aAudience}' members now?`)) return;
    setErr("");
    setMsg("");
    try {
      const d = await adminApiFetch<{ announcement: ContentAnnouncement }>("/api/admin/content/announcements", {
        method: "POST",
        body: { title: aTitle, message: aMessage, audience: aAudience },
      });
      setATitle("");
      setAMessage("");
      setMsg(`Announcement sent to ${d.announcement.recipientCount} members.`);
      await loadTab();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to send announcement.");
    }
  };

  const removeAnnouncement = async (a: ContentAnnouncement) => {
    if (!window.confirm(`Delete announcement '${a.title}'?`)) return;
    await adminApiFetch(`/api/admin/content/announcements/${a.id}`, { method: "DELETE" });
    await loadTab();
  };

  if (!canManage) {
    return <p className="err">You do not have permission to manage content.</p>;
  }

  return (
    <>
      <h1 className="ad__h">Content management</h1>
      {msg && <p className="ok" role="status">{msg}</p>}
      {err && <p className="err" role="alert">{err}</p>}

      <div className="tabs">
        {(
          [
            ["banners", "Banners"],
            ["faqs", "FAQs"],
            ["stories", "Success stories"],
            ["announcements", "Announcements"],
          ] as [ContentTab, string][]
        ).map(([key, label]) => (
          <button key={key} type="button" className={tab === key ? "on" : ""} onClick={() => setTab(key)}>
            {label}
          </button>
        ))}
      </div>

      {tab === "banners" && (
        <div className="ad__two" style={{ alignItems: "start" }}>
          <section className="card tblwrap">
            <p className="muted" style={{ margin: "0 0 12px", fontSize: 13 }}>
              Active banners appear live on the homepage (<code>/</code>). Choose <b>Hero Ad</b> for the large carousel beside the login box, or <b>Bottom Ad</b> for the horizontal ad cards below it.
            </p>
            <table className="tbl">
              <thead>
                <tr><th>Ad Banner</th><th>Placement</th><th>Order</th><th>Schedule</th><th>Status</th><th></th></tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={6} className="muted empty">Loading…</td></tr>
                ) : banners.length === 0 ? (
                  <tr><td colSpan={6} className="muted empty">No ad banners yet. Create one on the right to replace the default homepage ads.</td></tr>
                ) : (
                  banners.map((b) => (
                    <tr key={b.id}>
                      <td>
                        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                          {b.imageUrl && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={b.imageUrl} alt={b.title} className="ad-thumb" />
                          )}
                          <div>
                            <b>{b.title}</b>
                            {b.subtitle && <><br /><small className="muted">{b.subtitle}</small></>}
                            {b.link && <><br /><small className="muted">{b.link}</small></>}
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className="pill" style={{ fontSize: 11 }}>
                          {b.placement === "bottom" ? "Bottom Ad" : "Hero Ad"}
                        </span>
                      </td>
                      <td>
                        {b.sortOrder}{" "}
                        <button type="button" className="btn btn--outline btn--sm" onClick={() => moveBanner(b, -1)}>↑</button>{" "}
                        <button type="button" className="btn btn--outline btn--sm" onClick={() => moveBanner(b, 1)}>↓</button>
                      </td>
                      <td className="muted">{fmtDate(b.startAt)} – {fmtDate(b.endAt)}</td>
                      <td><Badge v={b.active ? "active" : "hidden"} /></td>
                      <td className="acts">
                        <button type="button" className="btn btn--outline btn--sm" onClick={() => startEditBanner(b)}>
                          Edit
                        </button>
                        <button type="button" className="btn btn--outline btn--sm" onClick={() => toggleBanner(b)}>
                          {b.active ? "Disable" : "Enable"}
                        </button>
                        <button type="button" className="btn btn--danger btn--sm" onClick={() => removeBanner(b)}>Delete</button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </section>

          <section className="card">
            <h2>{editingBannerId ? "Edit ad banner" : "New ad banner"}</h2>
            <form onSubmit={saveBanner} style={{ display: "grid", gap: 10 }}>
              <label className="field">
                <span>Placement</span>
                <select
                  className="ad-select"
                  value={bPlacement}
                  onChange={(e) => setBPlacement(e.target.value === "bottom" ? "bottom" : "hero")}
                >
                  <option value="hero">Hero Ad Carousel (top left, 16:10)</option>
                  <option value="bottom">Bottom Ad Card (below login)</option>
                </select>
              </label>
              <label className="field">
                <span>Title</span>
                <input className="ad-input" required placeholder="e.g. Festive Wedding Offer" value={bTitle} onChange={(e) => setBTitle(e.target.value)} />
              </label>
              <label className="field">
                <span>Subtitle (shown on Bottom Ad cards)</span>
                <input className="ad-input" placeholder="Short description of the ad" value={bSubtitle} onChange={(e) => setBSubtitle(e.target.value)} />
              </label>
              <label className="field">
                <span>Click Link URL</span>
                <input className="ad-input" placeholder="/plans or https://sponsor-site.com" value={bLink} onChange={(e) => setBLink(e.target.value)} />
              </label>
              <label className="field">
                <span>Ad Image (JPG/PNG/WebP)</span>
                <input type="file" accept="image/*" onChange={(e) => handleBannerFile(e.target.files?.[0] || null)} />
              </label>
              {bPreview && (
                <div style={{ borderRadius: 10, overflow: "hidden", border: "1px solid var(--line)", maxHeight: 150 }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={bPreview} alt="Banner preview" style={{ width: "100%", height: 140, objectFit: "cover", display: "block" }} />
                </div>
              )}
              <label className="field"><span>Sort order (lower shows first)</span><input className="ad-input" type="number" value={bOrder} onChange={(e) => setBOrder(e.target.value)} /></label>
              <label className="field"><span>Start at (optional)</span><input className="ad-input" type="datetime-local" value={bStart} onChange={(e) => setBStart(e.target.value)} /></label>
              <label className="field"><span>End at (optional)</span><input className="ad-input" type="datetime-local" value={bEnd} onChange={(e) => setBEnd(e.target.value)} /></label>
              <div style={{ display: "flex", gap: 8 }}>
                <button type="submit" className="btn btn--solid" disabled={bSaving}>
                  {bSaving ? "Saving…" : editingBannerId ? "Save changes" : "Create ad banner"}
                </button>
                {editingBannerId && (
                  <button type="button" className="btn btn--outline" onClick={resetBannerForm}>
                    Cancel
                  </button>
                )}
              </div>
            </form>
          </section>
        </div>
      )}

      {tab === "faqs" && (
        <div className="ad__two" style={{ alignItems: "start" }}>
          <section className="card tblwrap">
            <table className="tbl">
              <thead>
                <tr><th>Question</th><th>Category</th><th>Order</th><th>Status</th><th></th></tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={5} className="muted empty">Loading…</td></tr>
                ) : faqs.length === 0 ? (
                  <tr><td colSpan={5} className="muted empty">No FAQs yet.</td></tr>
                ) : (
                  faqs.map((f) => (
                    <tr key={f.id}>
                      <td><b>{f.question}</b><br /><small className="muted">{f.answer.slice(0, 100)}</small></td>
                      <td>{f.category}</td>
                      <td>
                        {f.sortOrder}{" "}
                        <button type="button" className="btn btn--outline btn--sm" onClick={() => moveFaq(f, -1)}>↑</button>{" "}
                        <button type="button" className="btn btn--outline btn--sm" onClick={() => moveFaq(f, 1)}>↓</button>
                      </td>
                      <td><Badge v={f.active ? "active" : "hidden"} /></td>
                      <td className="acts">
                        <button type="button" className="btn btn--outline btn--sm" onClick={() => toggleFaq(f)}>
                          {f.active ? "Disable" : "Enable"}
                        </button>
                        <button type="button" className="btn btn--danger btn--sm" onClick={() => removeFaq(f)}>Delete</button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </section>

          <section className="card">
            <h2>New FAQ</h2>
            <form onSubmit={addFaq} style={{ display: "grid", gap: 10 }}>
              <label className="field"><span>Question</span><input className="ad-input" required value={fQuestion} onChange={(e) => setFQuestion(e.target.value)} /></label>
              <label className="field"><span>Answer</span><textarea className="ad-textarea" required value={fAnswer} onChange={(e) => setFAnswer(e.target.value)} /></label>
              <label className="field">
                <span>Category</span>
                <select className="ad-input" value={fCategory} onChange={(e) => setFCategory(e.target.value)}>
                  {FAQ_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </label>
              {fCategory === "Other" && (
                <label className="field">
                  <span>Custom category</span>
                  <input
                    className="ad-input"
                    required
                    placeholder="Enter category name"
                    value={fCustomCategory}
                    onChange={(e) => setFCustomCategory(e.target.value)}
                  />
                </label>
              )}
              <label className="field"><span>Sort order</span><input className="ad-input" type="number" value={fOrder} onChange={(e) => setFOrder(e.target.value)} /></label>
              <button type="submit" className="btn btn--solid">Add FAQ</button>
            </form>
          </section>
        </div>
      )}

      {tab === "stories" && (
        <div className="ad__two" style={{ alignItems: "start" }}>
          <section className="card tblwrap">
            <table className="tbl">
              <thead>
                <tr><th>Couple</th><th>Wedding date</th><th>Status</th><th></th></tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={4} className="muted empty">Loading…</td></tr>
                ) : stories.length === 0 ? (
                  <tr><td colSpan={4} className="muted empty">No success stories yet.</td></tr>
                ) : (
                  stories.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                          {s.photoUrl && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={s.photoUrl} alt={s.coupleNames} className="ad-thumb" />
                          )}
                          <div>
                            <b>{s.coupleNames}</b>
                            <br />
                            <small className="muted">{s.story.slice(0, 90)}</small>
                          </div>
                        </div>
                      </td>
                      <td className="muted">{fmtDate(s.weddingDate)}</td>
                      <td><Badge v={s.status} /></td>
                      <td className="acts">
                        {s.status !== "published" && (
                          <button type="button" className="btn btn--solid btn--sm" onClick={() => setStoryStatus(s, "published")}>Publish</button>
                        )}
                        {s.status === "published" && (
                          <button type="button" className="btn btn--outline btn--sm" onClick={() => setStoryStatus(s, "hidden")}>Hide</button>
                        )}
                        <button type="button" className="btn btn--danger btn--sm" onClick={() => removeStory(s)}>Delete</button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </section>

          <section className="card">
            <h2>New success story</h2>
            <form onSubmit={addStory} style={{ display: "grid", gap: 10 }}>
              <label className="field"><span>Couple names</span><input className="ad-input" required placeholder="Arjun & Meera" value={sCouple} onChange={(e) => setSCouple(e.target.value)} /></label>
              <label className="field"><span>Story</span><textarea className="ad-textarea" required value={sStory} onChange={(e) => setSStory(e.target.value)} /></label>
              <label className="field"><span>Wedding date</span><input className="ad-input" type="date" value={sDate} onChange={(e) => setSDate(e.target.value)} /></label>
              <label className="field">
                <span>Status</span>
                <select className="ad-select" value={sStatus} onChange={(e) => setSStatus(e.target.value as ContentStory["status"])}>
                  <option value="published">Published</option>
                  <option value="pending">Pending</option>
                  <option value="hidden">Hidden</option>
                </select>
              </label>
              <label className="field"><span>Photo</span><input type="file" accept="image/*" onChange={(e) => setSFile(e.target.files?.[0] || null)} /></label>
              <button type="submit" className="btn btn--solid">Create story</button>
            </form>
          </section>
        </div>
      )}

      {tab === "announcements" && (
        <div className="ad__two" style={{ alignItems: "start" }}>
          <section className="card tblwrap">
            <table className="tbl">
              <thead>
                <tr><th>Announcement</th><th>Audience</th><th>Sent</th><th></th></tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={4} className="muted empty">Loading…</td></tr>
                ) : announcements.length === 0 ? (
                  <tr><td colSpan={4} className="muted empty">No announcements sent yet.</td></tr>
                ) : (
                  announcements.map((a) => (
                    <tr key={a.id}>
                      <td><b>{a.title}</b><br /><small className="muted">{a.message.slice(0, 120)}</small></td>
                      <td><span className="bdg bdg--muted">{a.audience} ({a.recipientCount})</span></td>
                      <td className="muted">{fmtDate(a.sentAt)}</td>
                      <td className="acts">
                        <button type="button" className="btn btn--danger btn--sm" onClick={() => removeAnnouncement(a)}>Delete</button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </section>

          <section className="card">
            <h2>Send announcement</h2>
            <p className="muted" style={{ marginBottom: 12 }}>
              Sends an in-app notification to all approved members in the selected audience.
            </p>
            <form onSubmit={sendAnnouncement} style={{ display: "grid", gap: 10 }}>
              <label className="field"><span>Title</span><input className="ad-input" required value={aTitle} onChange={(e) => setATitle(e.target.value)} /></label>
              <label className="field"><span>Message</span><textarea className="ad-textarea" required value={aMessage} onChange={(e) => setAMessage(e.target.value)} /></label>
              <label className="field">
                <span>Audience</span>
                <select className="ad-select" value={aAudience} onChange={(e) => setAAudience(e.target.value as "all" | "free" | "premium")}>
                  <option value="all">All approved members</option>
                  <option value="free">Free members only</option>
                  <option value="premium">Premium members only</option>
                </select>
              </label>
              <button type="submit" className="btn btn--solid">Send announcement</button>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
