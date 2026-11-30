"use client";
// hooks/useChat.ts — manages live conversations, messages, typing, presence, seen receipts, and unread counts.
import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/api";
import { connectSocket, getSocket } from "@/lib/socket";
import type { ChatMessage, ConversationSummary } from "@/lib/types";

const CHAT_READ_EVENT = "sammatham:chat-read";

interface ConversationsResponse {
  conversations: ConversationSummary[];
}

interface MessagesResponse {
  messages: ChatMessage[];
  hasMore: boolean;
  nextBefore: string | null;
}

interface UnreadCountResponse {
  unreadCount: number;
}

interface SendAck {
  success: boolean;
  code?: string | null;
  message?: string;
  data?: {
    message: ChatMessage;
    tempId?: string | null;
  };
}

// Lightweight hook for the navbar badge: fetches GET /api/chat/unread-count and stays synced via socket.
export function useUnreadMessages(enabled: boolean, currentUserId?: string) {
  const [unreadCount, setUnreadCount] = useState(0);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    try {
      const data = await apiFetch<UnreadCountResponse>("/api/chat/unread-count");
      setUnreadCount(Number(data?.unreadCount || 0));
    } catch {
      // Keep previous count on transient network failure.
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) {
      setUnreadCount(0);
      return;
    }

    refresh();

    const socket = connectSocket();

    const handleNewMessage = (msg: ChatMessage) => {
      if (!msg?.id) return;
      if (currentUserId && String(msg.senderId) === String(currentUserId)) return;
      // Re-sync with server (or increment immediately) so the badge stays accurate.
      setUnreadCount((prev) => prev + 1);
    };

    const handleMessagesSeen = () => {
      refresh();
    };

    const handleLocalRead = () => {
      refresh();
    };

    socket.on("message:new", handleNewMessage);
    socket.on("messages:seen", handleMessagesSeen);
    window.addEventListener(CHAT_READ_EVENT, handleLocalRead);

    return () => {
      socket.off("message:new", handleNewMessage);
      socket.off("messages:seen", handleMessagesSeen);
      window.removeEventListener(CHAT_READ_EVENT, handleLocalRead);
    };
  }, [enabled, currentUserId, refresh]);

  return { unreadCount, refresh };
}

interface UseChatOptions {
  currentUserId: string | null;
  enabled: boolean;
  initialConversationId?: string | null;
}

// Full realtime chat state hook for the /messages page.
export function useChat({ currentUserId, enabled, initialConversationId = null }: UseChatOptions) {
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [loadingConversations, setLoadingConversations] = useState(true);
  const [conversationsError, setConversationsError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");

  const [activeId, setActiveId] = useState<string | null>(initialConversationId);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [nextBefore, setNextBefore] = useState<string | null>(null);

  const [typingByConv, setTypingByConv] = useState<Record<string, boolean>>({});
  const [socketError, setSocketError] = useState("");
  const [premiumRequired, setPremiumRequired] = useState(false);

  const activeIdRef = useRef<string | null>(activeId);
  const typingTimersRef = useRef<Record<string, number>>({});
  const selfTypingTimerRef = useRef<number | null>(null);
  const isSelfTypingRef = useRef(false);

  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);

  // Debounce search query by 300ms before calling the API.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchQuery.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  // Fetch conversations list (filtered by ?q= when searching).
  const fetchConversations = useCallback(async (q = "") => {
    if (!enabled) return;
    setLoadingConversations(true);
    setConversationsError("");
    try {
      const qs = q ? `?q=${encodeURIComponent(q)}` : "";
      const data = await apiFetch<ConversationsResponse>(`/api/chat/conversations${qs}`);
      const list = Array.isArray(data?.conversations) ? data.conversations : [];
      setConversations(list);

      // Auto-select initialConversationId if provided, or first conversation on desktop if none selected.
      setActiveId((prev) => {
        if (prev && list.some((c) => c.id === prev)) return prev;
        if (initialConversationId && list.some((c) => c.id === initialConversationId)) {
          return initialConversationId;
        }
        return prev;
      });
    } catch (err) {
      setConversationsError(err instanceof Error ? err.message : "Could not load conversations.");
    } finally {
      setLoadingConversations(false);
    }
  }, [enabled, initialConversationId]);

  useEffect(() => {
    if (!enabled) {
      setConversations([]);
      setLoadingConversations(false);
      return;
    }
    fetchConversations(debouncedQuery);
  }, [enabled, debouncedQuery, fetchConversations]);

  // Mark all messages sent to me in a conversation as seen via both socket and REST.
  const markAsSeen = useCallback(async (conversationId: string) => {
    if (!enabled || !conversationId) return;
    if (typeof document !== "undefined" && document.visibilityState !== "visible") return;

    setConversations((prev) =>
      prev.map((c) => (c.id === conversationId ? { ...c, unreadCount: 0 } : c)),
    );

    const socket = getSocket();
    if (socket.connected) {
      socket.emit("messages:seen", { conversationId });
    }

    try {
      await apiFetch(`/api/chat/conversations/${conversationId}/read`, { method: "POST" });
      window.dispatchEvent(new Event(CHAT_READ_EVENT));
    } catch {
      // Socket event or next poll will keep read state consistent.
    }
  }, [enabled]);

  // Load initial page of messages whenever activeId changes.
  useEffect(() => {
    if (!enabled || !activeId) {
      setMessages([]);
      setHasMore(false);
      setNextBefore(null);
      return;
    }

    let cancelled = false;
    setLoadingMessages(true);
    setMessages([]);
    setHasMore(false);
    setNextBefore(null);

    apiFetch<MessagesResponse>(`/api/chat/conversations/${activeId}/messages?limit=30`)
      .then((data) => {
        if (cancelled) return;
        setMessages(Array.isArray(data?.messages) ? data.messages : []);
        setHasMore(Boolean(data?.hasMore));
        setNextBefore(data?.nextBefore || null);
        markAsSeen(activeId);
      })
      .catch(() => {
        if (!cancelled) setMessages([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingMessages(false);
      });

    return () => {
      cancelled = true;
    };
  }, [enabled, activeId, markAsSeen]);

  // Mark active conversation seen when the browser tab becomes visible again.
  useEffect(() => {
    if (!enabled) return;
    const handleVisibility = () => {
      if (document.visibilityState === "visible" && activeIdRef.current) {
        const activeConv = conversations.find((c) => c.id === activeIdRef.current);
        if (activeConv && activeConv.unreadCount > 0) {
          markAsSeen(activeIdRef.current);
        }
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, [enabled, conversations, markAsSeen]);

  // Load older messages when scrolling up to the top of the chat log.
  const loadOlderMessages = useCallback(async (): Promise<number> => {
    if (!enabled || !activeId || !hasMore || !nextBefore || loadingOlder) return 0;
    setLoadingOlder(true);
    try {
      const data = await apiFetch<MessagesResponse>(
        `/api/chat/conversations/${activeId}/messages?before=${encodeURIComponent(nextBefore)}&limit=30`,
      );
      const older = Array.isArray(data?.messages) ? data.messages : [];
      setMessages((prev) => {
        const existingIds = new Set(prev.map((m) => m.id));
        const uniqueOlder = older.filter((m) => !existingIds.has(m.id));
        return [...uniqueOlder, ...prev];
      });
      setHasMore(Boolean(data?.hasMore));
      setNextBefore(data?.nextBefore || null);
      return older.length;
    } catch {
      return 0;
    } finally {
      setLoadingOlder(false);
    }
  }, [enabled, activeId, hasMore, nextBefore, loadingOlder]);

  // Stop emitting typing indicator for the current conversation.
  const stopTyping = useCallback((convId?: string | null) => {
    const targetId = convId ?? activeIdRef.current;
    if (selfTypingTimerRef.current) {
      window.clearTimeout(selfTypingTimerRef.current);
      selfTypingTimerRef.current = null;
    }
    if (isSelfTypingRef.current && targetId) {
      isSelfTypingRef.current = false;
      const socket = getSocket();
      if (socket.connected) {
        socket.emit("typing:stop", { conversationId: targetId });
      }
    }
  }, []);

  // Emit typing:start and auto-emit typing:stop after 2 seconds of inactivity.
  const notifyTyping = useCallback(() => {
    const targetId = activeIdRef.current;
    if (!enabled || !targetId) return;

    const socket = getSocket();
    if (!socket.connected) return;

    if (!isSelfTypingRef.current) {
      isSelfTypingRef.current = true;
      socket.emit("typing:start", { conversationId: targetId });
    }

    if (selfTypingTimerRef.current) {
      window.clearTimeout(selfTypingTimerRef.current);
    }
    selfTypingTimerRef.current = window.setTimeout(() => {
      stopTyping(targetId);
    }, 2000);
  }, [enabled, stopTyping]);

  // Select a conversation and stop any pending typing state from the previous one.
  const selectConversation = useCallback((id: string | null) => {
    if (activeIdRef.current && activeIdRef.current !== id) {
      stopTyping(activeIdRef.current);
    }
    setActiveId(id);
  }, [stopTyping]);

  // Internal helper that emits a message via socket and reconciles the optimistic entry.
  const emitMessageOverSocket = useCallback(
    (conversationId: string, body: string, tempId: string) => {
      const socket = connectSocket();

      const handleFailure = (message: string, code?: string | null) => {
        if (code === "PREMIUM_REQUIRED") {
          setPremiumRequired(true);
        }
        setMessages((prev) =>
          prev.map((m) =>
            m.tempId === tempId || m.id === tempId
              ? { ...m, status: "failed", errorMessage: message }
              : m,
          ),
        );
      };

      // Fail gracefully if the server never acknowledges within 12 seconds.
      let settled = false;
      const timeoutId = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          handleFailure("Message timed out. Tap retry to send again.");
        }
      }, 12_000);

      socket.emit(
        "message:send",
        { conversationId, body, tempId },
        (ack: SendAck) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timeoutId);

          if (!ack?.success || !ack.data?.message) {
            handleFailure(ack?.message || "Could not send message.", ack?.code);
            return;
          }

          const saved = ack.data.message;
          setPremiumRequired(false);

          setMessages((prev) => {
            const alreadyHasReal = prev.some((m) => m.id === saved.id);
            if (alreadyHasReal) {
              return prev.filter((m) => m.id !== tempId && m.tempId !== tempId);
            }
            return prev.map((m) =>
              m.id === tempId || m.tempId === tempId ? { ...saved } : m,
            );
          });

          setConversations((prev) => {
            const updated = prev.map((c) =>
              c.id === conversationId
                ? {
                    ...c,
                    lastMessage: saved.body,
                    lastMessageSenderId: saved.senderId,
                    lastMessageAt: saved.createdAt,
                  }
                : c,
            );
            return updated.sort(
              (a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime(),
            );
          });
        },
      );
    },
    [],
  );

  // Send a new message optimistically with a tempId.
  const sendMessage = useCallback(
    (rawText: string) => {
      const body = rawText.trim();
      const conversationId = activeIdRef.current;
      if (!enabled || !conversationId || !currentUserId || !body) return false;
      if (body.length > 2000) {
        setSocketError("Message cannot exceed 2000 characters.");
        return false;
      }

      stopTyping(conversationId);

      const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const nowIso = new Date().toISOString();

      const optimistic: ChatMessage = {
        id: tempId,
        tempId,
        conversationId,
        senderId: currentUserId,
        body,
        status: "sending",
        readAt: null,
        createdAt: nowIso,
      };

      setMessages((prev) => [...prev, optimistic]);
      setConversations((prev) => {
        const updated = prev.map((c) =>
          c.id === conversationId
            ? { ...c, lastMessage: body, lastMessageSenderId: currentUserId, lastMessageAt: nowIso }
            : c,
        );
        return updated.sort(
          (a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime(),
        );
      });

      emitMessageOverSocket(conversationId, body, tempId);
      return true;
    },
    [enabled, currentUserId, stopTyping, emitMessageOverSocket],
  );

  // Retry a failed optimistic message.
  const retryMessage = useCallback(
    (tempId: string) => {
      const target = messages.find((m) => m.id === tempId || m.tempId === tempId);
      if (!target || target.status !== "failed") return;

      setMessages((prev) =>
        prev.map((m) =>
          m.id === target.id ? { ...m, status: "sending", errorMessage: undefined } : m,
        ),
      );

      emitMessageOverSocket(target.conversationId, target.body, target.tempId || target.id);
    },
    [messages, emitMessageOverSocket],
  );

  // Block the active conversation's partner and remove them from the chat list.
  const blockPartner = useCallback(async (partnerId: string, conversationId: string) => {
    await apiFetch("/api/blocks", {
      method: "POST",
      body: { blockedId: partnerId },
    });
    setConversations((prev) => prev.filter((c) => c.id !== conversationId));
    if (activeIdRef.current === conversationId) {
      setActiveId(null);
      setMessages([]);
    }
    window.dispatchEvent(new Event(CHAT_READ_EVENT));
  }, []);

  // Subscribe to all realtime Socket.IO chat events.
  useEffect(() => {
    if (!enabled || !currentUserId) return;

    const socket = connectSocket();

    const handleMessageNew = (incoming: ChatMessage & { tempId?: string }) => {
      if (!incoming?.id || !incoming.conversationId) return;

      const isMine = String(incoming.senderId) === String(currentUserId);
      const isActive = activeIdRef.current === incoming.conversationId;
      const isVisible = typeof document !== "undefined" && document.visibilityState === "visible";

      if (isActive) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === incoming.id)) return prev;
          if (incoming.tempId && prev.some((m) => m.tempId === incoming.tempId || m.id === incoming.tempId)) {
            return prev.map((m) =>
              m.tempId === incoming.tempId || m.id === incoming.tempId ? { ...incoming } : m,
            );
          }
          return [...prev, incoming];
        });

        if (!isMine && isVisible) {
          markAsSeen(incoming.conversationId);
        }
      }

      // Update conversation list: move to top, update preview/time, and unread count.
      setConversations((prev) => {
        const exists = prev.some((c) => c.id === incoming.conversationId);
        if (!exists) {
          fetchConversations(debouncedQuery);
          return prev;
        }
        const shouldIncrementUnread = !isMine && !(isActive && isVisible);
        const updated = prev.map((c) =>
          c.id === incoming.conversationId
            ? {
                ...c,
                lastMessage: incoming.body,
                lastMessageSenderId: incoming.senderId,
                lastMessageAt: incoming.createdAt,
                unreadCount: shouldIncrementUnread ? c.unreadCount + 1 : isActive && isVisible ? 0 : c.unreadCount,
              }
            : c,
        );
        return updated.sort(
          (a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime(),
        );
      });
    };

    const handleDelivered = (payload: {
      conversationId: string;
      messageIds: string[];
      deliveredAt: string;
    }) => {
      if (!payload?.conversationId || !Array.isArray(payload.messageIds)) return;
      if (activeIdRef.current !== payload.conversationId) return;

      const idSet = new Set(payload.messageIds.map(String));
      setMessages((prev) =>
        prev.map((m) =>
          idSet.has(m.id) && m.status === "sent"
            ? { ...m, status: "delivered", deliveredAt: payload.deliveredAt }
            : m,
        ),
      );
    };

    const handleSeen = (payload: {
      conversationId: string;
      seenBy?: string;
      seenAt: string;
    }) => {
      if (!payload?.conversationId) return;

      // If I read it in another tab, clear the unread badge here too.
      if (payload.seenBy && String(payload.seenBy) === String(currentUserId)) {
        setConversations((prev) =>
          prev.map((c) => (c.id === payload.conversationId ? { ...c, unreadCount: 0 } : c)),
        );
        return;
      }

      // Otherwise the other person read my messages — update ticks to Seen.
      if (activeIdRef.current === payload.conversationId) {
        setMessages((prev) =>
          prev.map((m) =>
            String(m.senderId) === String(currentUserId) && m.status !== "failed" && m.status !== "sending"
              ? { ...m, status: "seen", seenAt: payload.seenAt, readAt: payload.seenAt }
              : m,
          ),
        );
      }
    };

    const handleTyping = (payload: {
      conversationId: string;
      userId: string;
      isTyping: boolean;
    }) => {
      if (!payload?.conversationId) return;
      const convId = payload.conversationId;

      if (typingTimersRef.current[convId]) {
        window.clearTimeout(typingTimersRef.current[convId]);
        delete typingTimersRef.current[convId];
      }

      setTypingByConv((prev) => ({ ...prev, [convId]: Boolean(payload.isTyping) }));

      if (payload.isTyping) {
        typingTimersRef.current[convId] = window.setTimeout(() => {
          setTypingByConv((prev) => ({ ...prev, [convId]: false }));
          delete typingTimersRef.current[convId];
        }, 5000);
      }
    };

    const handlePresence = (payload: {
      userId: string;
      online: boolean;
      lastSeen?: string | null;
    }) => {
      if (!payload?.userId) return;
      setConversations((prev) =>
        prev.map((c) =>
          c.member.id === String(payload.userId)
            ? {
                ...c,
                member: {
                  ...c.member,
                  online: Boolean(payload.online),
                  lastSeen: payload.online ? null : (payload.lastSeen ?? c.member.lastSeen ?? null),
                },
              }
            : c,
        ),
      );
    };

    const handleError = (payload: { message?: string }) => {
      if (payload?.message) {
        setSocketError(payload.message);
      }
    };

    socket.on("message:new", handleMessageNew);
    socket.on("message:delivered", handleDelivered);
    socket.on("messages:seen", handleSeen);
    socket.on("typing", handleTyping);
    socket.on("presence:update", handlePresence);
    socket.on("error", handleError);

    return () => {
      socket.off("message:new", handleMessageNew);
      socket.off("message:delivered", handleDelivered);
      socket.off("messages:seen", handleSeen);
      socket.off("typing", handleTyping);
      socket.off("presence:update", handlePresence);
      socket.off("error", handleError);

      for (const timer of Object.values(typingTimersRef.current)) {
        window.clearTimeout(timer);
      }
      typingTimersRef.current = {};
      stopTyping();
    };
  }, [enabled, currentUserId, debouncedQuery, fetchConversations, markAsSeen, stopTyping]);

  // Auto-dismiss transient socket errors after 4 seconds.
  useEffect(() => {
    if (!socketError) return;
    const t = window.setTimeout(() => setSocketError(""), 4000);
    return () => window.clearTimeout(t);
  }, [socketError]);

  const activeConversation = conversations.find((c) => c.id === activeId) || null;
  const isPartnerTyping = activeId ? Boolean(typingByConv[activeId]) : false;

  return {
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
    refreshConversations: () => fetchConversations(debouncedQuery),
  };
}
