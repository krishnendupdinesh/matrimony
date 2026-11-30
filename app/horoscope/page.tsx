"use client";
// app/horoscope/page.tsx — live 10-Porutham compatibility between your profile and real members.
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { apiFetch, ApiError } from "@/lib/api";
import type { HoroscopeMatch, InterestItem, MemberCard, OwnProfile } from "@/lib/types";
import { useAuth } from "../components/AuthProvider";
import PageShell from "../components/PageShell";

type CandidateMember = {
  id: string;
  profileCode: string;
  name: string;
  star: string;
  rasi: string;
  dosham?: string;
  source: "Shortlisted" | "Accepted" | "Match" | "Profile";
};

type HoroscopeMatchResponse = {
  memberId: string;
  memberProfileCode?: string;
  memberName: string;
  memberStar?: string;
  memberRasi?: string;
  memberDosham?: string;
  selfStar?: string;
  selfRasi?: string;
  selfDosham?: string;
  horoscope: HoroscopeMatch;
};

function HoroscopeContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedMemberId = searchParams.get("member") || searchParams.get("with") || "";
  const { user, loading: authLoading } = useAuth();

  const [ownProfile, setOwnProfile] = useState<OwnProfile | null>(null);
  const [candidates, setCandidates] = useState<CandidateMember[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [matchResult, setMatchResult] = useState<HoroscopeMatchResponse | null>(null);

  const [listLoading, setListLoading] = useState(true);
  const [matchLoading, setMatchLoading] = useState(false);
  const [error, setError] = useState("");
  const [matchError, setMatchError] = useState("");

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace("/login");
    }
  }, [authLoading, user, router]);

  // Load the signed-in user's profile and real candidate profiles (shortlist, accepted interests, matches).
  const loadInitialData = useCallback(async () => {
    if (!user) return;
    setListLoading(true);
    setError("");
    try {
      const profilePromise = apiFetch<{ profile: OwnProfile }>("/api/profile/me");

      if (user.status !== "approved") {
        const profRes = await profilePromise;
        setOwnProfile(profRes.profile);
        setCandidates([]);
        return;
      }

      const [profRes, shortlistRes, recRes, sentRes, matchesRes] = await Promise.allSettled([
        profilePromise,
        apiFetch<{ shortlist: MemberCard[] }>("/api/shortlist"),
        apiFetch<{ interests: InterestItem[] }>("/api/interests?type=received"),
        apiFetch<{ interests: InterestItem[] }>("/api/interests?type=sent"),
        apiFetch<{ matches: MemberCard[] }>("/api/matches?page=1&limit=50"),
      ]);

      if (profRes.status === "fulfilled") {
        setOwnProfile(profRes.value.profile);
      }

      // Merge shortlisted, accepted interests, and matches into a deduplicated list.
      const map = new Map<string, CandidateMember>();
      const addCandidate = (m: MemberCard | undefined, source: CandidateMember["source"]) => {
        if (!m || !m.id || map.has(String(m.id))) return;
        map.set(String(m.id), {
          id: String(m.id),
          profileCode: m.profileCode || "",
          name: m.name,
          star: m.star || "",
          rasi: m.rasi || "",
          source,
        });
      };

      if (shortlistRes.status === "fulfilled") {
        (shortlistRes.value.shortlist || []).forEach((m) => addCandidate(m, "Shortlisted"));
      }
      if (recRes.status === "fulfilled") {
        (recRes.value.interests || [])
          .filter((i) => i.status === "accepted")
          .forEach((i) => addCandidate(i.member, "Accepted"));
      }
      if (sentRes.status === "fulfilled") {
        (sentRes.value.interests || [])
          .filter((i) => i.status === "accepted")
          .forEach((i) => addCandidate(i.member, "Accepted"));
      }
      if (matchesRes.status === "fulfilled") {
        (matchesRes.value.matches || []).forEach((m) => addCandidate(m, "Match"));
      }

      // If opened from a specific profile link (?member=id) not yet in the list, fetch that member too.
      if (requestedMemberId && /^\d+$/.test(requestedMemberId) && !map.has(requestedMemberId)) {
        try {
          const detailRes = await apiFetch<{
            member: { id: string; profileCode?: string; name: string; star?: string; rasi?: string; dosham?: string };
          }>(`/api/members/${encodeURIComponent(requestedMemberId)}`);
          const m = detailRes.member;
          map.set(String(m.id), {
            id: String(m.id),
            profileCode: m.profileCode || "",
            name: m.name,
            star: m.star || "",
            rasi: m.rasi || "",
            dosham: m.dosham,
            source: "Profile",
          });
        } catch {
          // Ignore invalid/unavailable query parameter and fall back to the first available member.
        }
      }

      const list = Array.from(map.values());
      setCandidates(list);

      if (requestedMemberId && map.has(requestedMemberId)) {
        setSelectedId(requestedMemberId);
      } else if (list.length > 0) {
        setSelectedId(list[0].id);
      } else {
        setSelectedId("");
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load horoscope data.");
    } finally {
      setListLoading(false);
    }
  }, [user, requestedMemberId]);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  // Fetch live 10-Porutham compatibility whenever the selected member changes.
  useEffect(() => {
    if (!user || user.status !== "approved" || !selectedId) {
      setMatchResult(null);
      return;
    }

    let active = true;
    setMatchLoading(true);
    setMatchError("");

    apiFetch<HoroscopeMatchResponse>(`/api/horoscope/match/${encodeURIComponent(selectedId)}`)
      .then((data) => {
        if (!active) return;
        setMatchResult(data);
      })
      .catch((err) => {
        if (!active) return;
        setMatchResult(null);
        setMatchError(err instanceof ApiError ? err.message : "Could not calculate horoscope match.");
      })
      .finally(() => {
        if (active) setMatchLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user, selectedId]);

  const selectedMember = useMemo(
    () => candidates.find((c) => c.id === selectedId) || null,
    [candidates, selectedId],
  );

  if (authLoading || !user) {
    return (
      <PageShell>
        <p className="muted">Loading…</p>
      </PageShell>
    );
  }

  const myStar = matchResult?.selfStar || ownProfile?.star || "";
  const myRasi = matchResult?.selfRasi || ownProfile?.rasi || "";
  const myDosham = matchResult?.selfDosham || ownProfile?.dosham || "No dosham";

  const memberName = matchResult?.memberName || selectedMember?.name || "";
  const memberFirstName = memberName.split(" ")[0] || "member";
  const memberStar = matchResult?.memberStar || selectedMember?.star || "";
  const memberRasi = matchResult?.memberRasi || selectedMember?.rasi || "";
  const memberDosham = matchResult?.memberDosham || selectedMember?.dosham || "";

  const horoscope = matchResult?.horoscope || null;
  const score = horoscope?.available && horoscope.total !== null ? horoscope.total : null;
  const maxScore = horoscope?.max || 10;
  const items = horoscope?.items || [];

  const doshamKnown = Boolean(myDosham && memberDosham);
  const doshamMatch = doshamKnown && myDosham.toLowerCase() === memberDosham.toLowerCase();
  const doshamNote = !doshamKnown
    ? ""
    : doshamMatch
      ? "Dosham: both profiles match."
      : "Dosham: the two profiles differ, so please check with your astrologer.";

  return (
    <PageShell>
      <header className="pg-head">
        <div className="pg-head__copy">
          <h1 className="pg__h">Horoscope match</h1>
          <p className="muted">
            Compare your birth star and 10 poruthams with members from your shortlist, accepted interests, or matches.
          </p>
        </div>
        {selectedMember && (
          <div className="pg-head__actions">
            <Link href={`/profile/${selectedMember.id}`} className="btn btn--outline">
              View {memberFirstName}&apos;s profile
            </Link>
          </div>
        )}
      </header>

      {error && (
        <p className="card" style={{ marginBottom: 14, color: "#B3261E" }} role="alert">
          {error}
        </p>
      )}

      {user.status !== "approved" ? (
        <section className="card stack">
          <h2>Profile pending approval</h2>
          <p className="muted">
            You can check 10-Porutham horoscope compatibility with other members once your profile is approved.
          </p>
        </section>
      ) : listLoading ? (
        <section className="card">
          <p className="muted">Loading your profile and matches…</p>
        </section>
      ) : candidates.length === 0 ? (
        <section className="card stack">
          <h2>No profiles available to compare yet</h2>
          <p className="muted">
            Shortlist a profile or explore your matches first, then come back here to check 10-Porutham compatibility.
          </p>
          <div>
            <Link href="/matches" className="btn btn--solid">
              Explore matches
            </Link>
          </div>
        </section>
      ) : (
        <div className="pg-split-hs">
          {/* Left column: profile selector + score summary */}
          <div className="stack">
            <section className="card stack">
              <div className="pg-card-hd">
                <h2>Select member</h2>
                <p>Choose a profile to compare 10 poruthams</p>
              </div>
              <label className="field">
                <span>Compare with</span>
                <select value={selectedId} onChange={(e) => setSelectedId(e.target.value)}>
                  {candidates.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                      {c.profileCode ? ` (${c.profileCode})` : ""} · {c.source}
                    </option>
                  ))}
                </select>
              </label>
              <div className="stack" style={{ gap: 10 }}>
                <div className="note">
                  <b>You</b>
                  <br />
                  {myStar || myRasi ? (
                    <>
                      Star {myStar || "Not set"} · Rasi {myRasi || "Not set"} · {myDosham}
                    </>
                  ) : (
                    <>
                      Birth star &amp; rasi not set yet.{" "}
                      <Link href="/profile" className="link">
                        Update profile
                      </Link>
                    </>
                  )}
                </div>
                {selectedMember && (
                  <div className="note">
                    <b>{memberName}</b>
                    <br />
                    Star {memberStar || "Not set"} · Rasi {memberRasi || "Not set"}
                    {memberDosham ? ` · ${memberDosham}` : ""}
                  </div>
                )}
              </div>
            </section>

            <section className="card stack" aria-live="polite">
              <div className="pg-card-hd">
                <h2>Overall score</h2>
                <p>Based on 10 traditional Kerala poruthams</p>
              </div>
              {matchLoading ? (
                <p className="muted">Calculating compatibility…</p>
              ) : matchError ? (
                <p className="muted" style={{ color: "#B3261E" }}>
                  {matchError}
                </p>
              ) : score !== null ? (
                <>
                  <div className="score">
                    <b>
                      {score}/{maxScore}
                    </b>
                    {horoscope?.verdict && <span className="bdg">{horoscope.verdict}</span>}
                  </div>
                  <div className="bar" role="img" aria-label={`${score} of ${maxScore} poruthams match`}>
                    <i style={{ width: `${Math.round((score / maxScore) * 100)}%` }} />
                  </div>
                  {doshamNote && (
                    <p className={doshamMatch ? "okmsg" : "muted"} style={{ margin: 0 }}>
                      {doshamNote}
                    </p>
                  )}
                </>
              ) : (
                <p className="muted" style={{ margin: 0 }}>
                  {horoscope?.message ||
                    "Both members need a valid star (nakshatra) and rasi on their profile to calculate 10-Porutham."}
                </p>
              )}
            </section>
          </div>

          {/* Right column: detailed 10-porutham breakdown */}
          <div className="stack">
            <section className="card stack" aria-live="polite">
              <div className="pg-card-hd">
                <h2>Porutham breakdown</h2>
                {score !== null ? (
                  <p>
                    {score} matched · {maxScore - score} not matched between {myStar || "your star"} and{" "}
                    {memberStar || "their star"}
                  </p>
                ) : (
                  <p>Detailed breakdown of all 10 Kerala poruthams</p>
                )}
              </div>

              {matchLoading ? (
                <p className="muted">Loading porutham details…</p>
              ) : matchError ? (
                <p className="muted" style={{ color: "#B3261E" }}>
                  {matchError}
                </p>
              ) : horoscope?.available && items.length > 0 ? (
                <div className="porutham-grid">
                  {items.map((item) => (
                    <div key={item.name} className="porutham-item">
                      <div className="porutham-item__name">
                        <b>{item.name}</b>
                        <small>{item.note}</small>
                      </div>
                      <span
                        className={`porutham-pill ${item.matched ? "porutham-pill--yes" : "porutham-pill--no"}`}
                      >
                        {item.matched ? "✓ Matches" : "✗ No match"}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="note">
                  {horoscope?.message ||
                    "Both members need a valid star (nakshatra) and rasi on their profile to calculate 10-Porutham."}
                  {(!myStar || !myRasi) && (
                    <>
                      {" "}
                      <Link href="/profile" className="link">
                        Add your star &amp; rasi
                      </Link>
                    </>
                  )}
                </div>
              )}
            </section>

            {selectedMember && (
              <p className="note" style={{ margin: 0 }}>
                This is a traditional guide and not a guarantee. Families usually confirm with their own astrologer
                before deciding.{" "}
                <Link href={`/profile/${selectedMember.id}`} className="link">
                  View {memberFirstName}&apos;s profile
                </Link>
              </p>
            )}
          </div>
        </div>
      )}
    </PageShell>
  );
}

export default function HoroscopePage() {
  return (
    <Suspense
      fallback={
        <PageShell>
          <p className="muted">Loading…</p>
        </PageShell>
      }
    >
      <HoroscopeContent />
    </Suspense>
  );
}
