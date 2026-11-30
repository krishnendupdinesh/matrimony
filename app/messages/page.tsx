"use client";
// app/messages/page.tsx — live realtime chat powered by REST + Socket.IO.
import {
  Suspense,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import Navbar from "../components/AppNavbar";
import { useAuth } from "../components/AuthProvider";
import { useChat } from "@/hooks/useChat";
import type { ChatMessage } from "@/lib/types";
import "../styles/dashboard.css";
import "./messages.css";

// Formats an ISO timestamp into local Indian 12-hour time (e.g. "6:12 pm").
function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
}

// Formats a date separator label ("Today", "Yesterday", or "12 Nov 2026").
function formatDayLabel(iso: string, now: Date | null): string {
  if (!now) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const diffDays = Math.round(
    (new Date(now.toDateString()).getTime() - new Date(date.toDateString()).getTime()) / 86_400_000,
  );
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

// Formats a "Last seen ..." label from an ISO timestamp.
function formatLastSeen(iso: string | null | undefined, now: Date | null): string {
  if (!iso || !now) return "";
  const label = formatDayLabel(iso, now);
  const clock = formatTime(iso);
  if (!clock) return "";
  if (label === "Today") return `Last seen today at ${clock}`;
  if (label === "Yesterday") return `Last seen yesterday at ${clock}`;
  return `Last seen ${label} at ${clock}`;
}

// Renders the delivery/seen status suffix on the sender's own messages.
function renderStatusLabel(msg: ChatMessage, onRetry: (id: string) => void) {
  if (msg.status === "sending") {
    return <span> · Sending...</span>;
  }
  if (msg.status === "failed") {
    return (
      <>
        <span> · Failed</span>
        <button
          type="button"
          className="chat__retry"
          onClick={() => onRetry(msg.tempId || msg.id)}
        >
          Retry
        </button>
      </>
    );
  }
  if (msg.status === "seen") {
    return <span className="seen"> · Seen</span>;
  }
  if (msg.status === "delivered") {
    return <span> · Delivered</span>;
  }
  return <span> · Sent</span>;
}

function MessagesContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialConversationId = searchParams.get("conversation");
  const { user, loading: authLoading } = useAuth();

  const [now, setNow] = useState<Date | null>(null);
  const [chatOpen, setChatOpen] = useState(Boolean(initialConversationId));
  const [text, setText] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [blocking, setBlocking] = useState(false);

  const logRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const prevScrollHeightRef = useRef<number | null>(null);
  const prevMessageCountRef = useRef<number>(0);

  const isApproved = Boolean(user && user.status === "approved");

  const {
    conversations,
    loadingConversations,
    conversationsError,
    searchQuery,
    setSearchQuery,
    activeId,
    activeConversation,
    selectConversation,
    messages,
    loadingMessages,
    loadingOlder,
    hasMore,
    loadOlderMessages,
    sendMessage,
    retryMessage,
    isPartnerTyping,
    notifyTyping,
    stopTyping,
    blockPartner,
    socketError,
    premiumRequired,
    refreshConversations,
  } = useChat({
    currentUserId: user?.id ?? null,
    enabled: isApproved,
    initialConversationId,
  });

  // Redirect unauthenticated visitors to /login.
  useEffect(() => {
    if (!authLoading && !user) {
      router.replace("/login");
    }
  }, [authLoading, user, router]);

  // Keep client-side "now" refreshed every minute so Today/Yesterday labels stay accurate.
  useEffect(() => {
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  // Scroll to bottom when opening a conversation or receiving/sending a new message;
  // preserve scroll offset when older history is prepended at the top.
  useLayoutEffect(() => {
    const container = logRef.current;
    if (!container) return;

    if (prevScrollHeightRef.current !== null) {
      const addedHeight = container.scrollHeight - prevScrollHeightRef.current;
      container.scrollTop = addedHeight;
      prevScrollHeightRef.current = null;
    } else if (messages.length > 0 && messages.length !== prevMessageCountRef.current) {
      endRef.current?.scrollIntoView({ block: "end" });
    }
    prevMessageCountRef.current = messages.length;
  }, [messages.length, activeId]);

  const handleOpenConversation = (id: string) => {
    selectConversation(id);
    setChatOpen(true);
    setMenuOpen(false);
    prevMessageCountRef.current = 0;
  };

  const handleScrollLog = async () => {
    const container = logRef.current;
    if (!container || !hasMore || loadingOlder) return;
    if (container.scrollTop <= 40) {
      prevScrollHeightRef.current = container.scrollHeight;
      const loaded = await loadOlderMessages();
      if (loaded === 0) {
        prevScrollHeightRef.current = null;
      }
    }
  };

  const handleSend = () => {
    const trimmed = text.trim();
    if (!trimmed || !activeConversation) return;
    if (sendMessage(trimmed)) {
      setText("");
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleBlock = async () => {
    if (!activeConversation || blocking) return;
    setBlocking(true);
    setMenuOpen(false);
    try {
      await blockPartner(activeConversation.member.id, activeConversation.id);
      setChatOpen(false);
    } finally {
      setBlocking(false);
    }
  };

  const needsPremium = Boolean(user && (!user.isPremium || premiumRequired));

  const headerStatus = activeConversation
    ? isPartnerTyping
      ? "typing..."
      : activeConversation.member.online
        ? "Online now"
        : formatLastSeen(activeConversation.member.lastSeen, now) ||
          activeConversation.member.subtitle ||
          "Offline"
    : "";

  return (
    <div className="dash-page ms-page">
      <Navbar />

      {!authLoading && user && !isApproved ? (
        <main className="ms" style={{ gridTemplateColumns: "1fr" }}>
          <div className="chat__empty" style={{ padding: "32px 16px" }}>
            <h2>Messages unlock after profile approval</h2>
            <p className="muted" style={{ maxWidth: 420, margin: "8px auto 16px" }}>
              Our team is reviewing your profile. Once approved, you can chat with members who accept your interest.
            </p>
            <Link href="/dashboard" className="btn btn--solid">
              Back to dashboard
            </Link>
          </div>
        </main>
      ) : (
        <main className="ms">
          {/* Conversation list */}
          <aside className={`ms__list ${chatOpen ? "is-hidden" : ""}`} aria-label="Conversations">
            <div className="ms__listhead">
              <input
                type="search"
                placeholder="Search by name"
                aria-label="Search conversations"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <ul>
              {authLoading || loadingConversations ? (
                Array.from({ length: 5 }).map((_, idx) => (
                  <li key={idx} className="ms-skel" aria-hidden="true">
                    <span className="ms-skel__av" />
                    <span className="ms-skel__lines">
                      <span className="ms-skel__line ms-skel__line--short" />
                      <span className="ms-skel__line" />
                    </span>
                  </li>
                ))
              ) : conversationsError ? (
                <li className="ms__none muted">
                  <p>{conversationsError}</p>
                  <button
                    type="button"
                    className="btn btn--solid"
                    style={{ marginTop: 10 }}
                    onClick={refreshConversations}
                  >
                    Try again
                  </button>
                </li>
              ) : conversations.length === 0 ? (
                <li className="ms__none muted">
                  {searchQuery.trim() ? (
                    "No conversations match your search."
                  ) : (
                    <>
                      No conversations yet. Accept an interest to start chatting.{" "}
                      <Link href="/interests" style={{ color: "var(--maroon)", fontWeight: 600 }}>
                        View interests
                      </Link>
                    </>
                  )}
                </li>
              ) : (
                conversations.map((c) => {
                  const previewTime = c.lastMessageAt
                    ? formatDayLabel(c.lastMessageAt, now) === "Today"
                      ? formatTime(c.lastMessageAt)
                      : formatDayLabel(c.lastMessageAt, now)
                    : "";
                  const isLastMine =
                    Boolean(user?.id) &&
                    Boolean(c.lastMessageSenderId) &&
                    String(c.lastMessageSenderId) === String(user?.id);

                  return (
                    <li key={c.id}>
                      <button
                        type="button"
                        className={`conv ${c.id === activeId ? "on" : ""}`}
                        onClick={() => handleOpenConversation(c.id)}
                      >
                        <span className="av">
                          {c.member.avatarUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={c.member.avatarUrl} alt={c.member.name} />
                          ) : (
                            c.member.name[0]?.toUpperCase() || "M"
                          )}
                          {c.member.online && <i className="dot" aria-label="Online" />}
                        </span>
                        <span className="conv__body">
                          <span className="conv__top">
                            <b>{c.member.name}</b>
                            <small>{previewTime}</small>
                          </span>
                          <span className="conv__prev">
                            {c.lastMessage
                              ? `${isLastMine ? "You: " : ""}${c.lastMessage}`
                              : "Accepted interest · Say hello"}
                          </span>
                        </span>
                        {c.unreadCount > 0 && (
                          <span className="sm-dot" aria-label={`${c.unreadCount} unread`}>
                            {c.unreadCount > 99 ? "99+" : c.unreadCount}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })
              )}
            </ul>
          </aside>

          {/* Chat panel */}
          <section className={`chat ${chatOpen ? "" : "is-hidden"}`} aria-label="Chat">
            {!activeConversation ? (
              <div className="chat__empty">
                <h2>Select a conversation</h2>
                <p className="muted">
                  {conversations.length > 0
                    ? "Pick someone from the list to start chatting."
                    : "Accepted interests appear here once you connect with a match."}
                </p>
              </div>
            ) : (
              <>
                <header className="chat__head">
                  <button
                    type="button"
                    className="back"
                    onClick={() => {
                      stopTyping();
                      setChatOpen(false);
                    }}
                    aria-label="Back to conversations"
                  >
                    ←
                  </button>
                  <span className="av">
                    {activeConversation.member.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={activeConversation.member.avatarUrl}
                        alt={activeConversation.member.name}
                      />
                    ) : (
                      activeConversation.member.name[0]?.toUpperCase() || "M"
                    )}
                    {activeConversation.member.online && <i className="dot" aria-label="Online" />}
                  </span>
                  <div className="chat__who">
                    <b>{activeConversation.member.name}</b>
                    <small className="muted">{headerStatus}</small>
                  </div>
                  <div className="chat__menu">
                    <button
                      type="button"
                      className="kebab"
                      aria-label="More options"
                      aria-expanded={menuOpen}
                      onClick={() => setMenuOpen((prev) => !prev)}
                    >
                      ⋯
                    </button>
                    {menuOpen && (
                      <div className="sm-dropdown" role="menu">
                        <Link
                          href={`/profile/${activeConversation.member.id}`}
                          role="menuitem"
                          onClick={() => setMenuOpen(false)}
                        >
                          View profile
                        </Link>
                        <button
                          type="button"
                          role="menuitem"
                          disabled={blocking}
                          onClick={handleBlock}
                        >
                          {blocking ? "Blocking..." : "Block"}
                        </button>
                        <Link
                          href={`/help?report=${activeConversation.member.profileCode || activeConversation.member.id}`}
                          role="menuitem"
                          onClick={() => setMenuOpen(false)}
                        >
                          Report
                        </Link>
                      </div>
                    )}
                  </div>
                </header>

                <p className="safety">
                  For your safety, do not share bank details or send money to anyone you meet here.
                </p>

                <div
                  ref={logRef}
                  className="chat__log"
                  role="log"
                  aria-live="polite"
                  onScroll={handleScrollLog}
                >
                  {loadingOlder && <div className="chat__older">Loading older messages...</div>}

                  {loadingMessages ? (
                    <>
                      <div className="ms-skel__msg" aria-hidden="true" />
                      <div className="ms-skel__msg ms-skel__msg--me" aria-hidden="true" />
                      <div className="ms-skel__msg" aria-hidden="true" />
                    </>
                  ) : messages.length === 0 ? (
                    <div className="chat__empty">
                      <h2>Say hello to {activeConversation.member.name}</h2>
                      <p className="muted">
                        Your interest has been accepted. Send a respectful message to introduce yourself.
                      </p>
                    </div>
                  ) : (
                    messages.map((m, i) => {
                      const isMine = Boolean(user?.id) && String(m.senderId) === String(user?.id);
                      const prev = i > 0 ? messages[i - 1] : null;
                      const day = formatDayLabel(m.createdAt, now);
                      const newDay = !prev || day !== formatDayLabel(prev.createdAt, now);

                      return (
                        <div key={m.tempId || m.id}>
                          {newDay && day && (
                            <div className="day">
                              <span>{day}</span>
                            </div>
                          )}
                          <div
                            className={`bubble ${isMine ? "me" : "them"} ${
                              m.status === "failed"
                                ? "is-failed"
                                : m.status === "sending"
                                  ? "is-sending"
                                  : ""
                            }`}
                          >
                            <p>{m.body}</p>
                            <small>
                              {formatTime(m.createdAt)}
                              {isMine && renderStatusLabel(m, retryMessage)}
                            </small>
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={endRef} />
                </div>

                {socketError && (
                  <div className="chat__notice" role="alert">
                    {socketError}
                  </div>
                )}

                {needsPremium ? (
                  <div className="chat__blocked">
                    Chatting with accepted matches requires a premium plan.{" "}
                    <Link href="/plans" className="link">
                      Upgrade now
                    </Link>
                  </div>
                ) : (
                  <div className="composer">
                    <textarea
                      rows={1}
                      placeholder="Type a message"
                      aria-label="Message"
                      value={text}
                      onChange={(e) => {
                        setText(e.target.value);
                        if (e.target.value.trim()) {
                          notifyTyping();
                        } else {
                          stopTyping();
                        }
                      }}
                      onBlur={() => stopTyping()}
                      onKeyDown={handleKeyDown}
                      maxLength={2000}
                    />
                    <button
                      type="button"
                      className="btn btn--solid send-btn"
                      onClick={handleSend}
                      disabled={!text.trim()}
                      aria-label="Send message"
                      title="Send"
                    >
                      <svg
                        width="17"
                        height="17"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M22 2L11 13" />
                        <path d="M22 2L15 22L11 13L2 9L22 2Z" />
                      </svg>
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        </main>
      )}
    </div>
  );
}

export default function MessagesPage() {
  return (
    <Suspense fallback={<div className="dash-page ms-page" />}>
      <MessagesContent />
    </Suspense>
  );
}
