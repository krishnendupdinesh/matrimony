// Shared Socket.IO client singleton for authenticated member realtime events.
import { io, type Socket } from "socket.io-client";
import { API_URL } from "./api";

let socketInstance: Socket | null = null;

// Reads any stored JWT token if present (the app primarily uses httpOnly cookies with credentials).
function readStoredToken(): string | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    return window.localStorage.getItem("token") || undefined;
  } catch {
    return undefined;
  }
}

// Returns the single shared Socket.IO client pointing directly at NEXT_PUBLIC_API_URL (Render backend).
export function getSocket(): Socket {
  if (!socketInstance) {
    socketInstance = io(API_URL || undefined, {
      withCredentials: true,
      autoConnect: false,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10_000,
      transports: ["websocket", "polling"],
      auth: (cb) => {
        const token = readStoredToken();
        cb(token ? { token } : {});
      },
    });
  }
  return socketInstance;
}

// Connects the shared socket if it is not already connected.
export function connectSocket(): Socket {
  const socket = getSocket();
  if (!socket.connected) {
    socket.connect();
  }
  return socket;
}

// Disconnects and clears the shared socket (used on logout so rooms never leak across accounts).
export function disconnectSocket(): void {
  if (!socketInstance) return;
  socketInstance.disconnect();
  socketInstance = null;
}
