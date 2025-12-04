import { io, Socket } from "socket.io-client";

const SOCKET_URL = (import.meta as any).env?.VITE_SOCKET_URL || "http://localhost:3001";

export interface PresenceState {
  userId: string;
  socketId: string | null;
  isOnline: boolean;
}

export class PresenceSocketService {
  private socket: Socket | null = null;
  private heartbeatIntervalId: number | null = null;
  private heartbeatMs = 1000; // emit register every 1s while connected
  private currentUserId: string | null = null;
  private visibilityHandler: (() => void) | null = null;
  private lastPresence: PresenceState[] = [];
  private subscribers: Array<(list: PresenceState[]) => void> = [];

  // connect returns a Promise that resolves when the socket connects.
  connect(userId: string, url?: string): Promise<void> {
    if (this.socket?.connected && this.currentUserId === userId) return Promise.resolve();

    // if a different user was connected, tear down first
    if (this.socket) this.disconnect();

    this.currentUserId = userId;
    const target = (url || SOCKET_URL) + "/presence";
    this.socket = io(target);

    return new Promise((resolve) => {
      this.socket?.on("connect", () => {
        if (!this.socket) return;

        // attach internal presence-state handler before emitting register so
        // we don't miss an immediate server broadcast
        this.socket?.on("presence-state", (list: PresenceState[]) => {
          this.lastPresence = list;
          // notify subscribers
          for (const s of this.subscribers) {
            try {
              s(list);
            } catch (e) {
              // ignore subscriber errors
            }
          }
        });

        this.socket.emit("register", userId);
        this.startHeartbeat();
        resolve();
      });

      this.socket?.on("disconnect", () => {
        this.stopHeartbeat();
      });
    });
  }

  // Subscribe to presence updates. Returns an unsubscribe function.
  onPresenceUpdate(callback: (list: PresenceState[]) => void): () => void {
    // add to subscribers
    this.subscribers.push(callback);

    // immediately notify with last known presence if available
    if (this.lastPresence && this.lastPresence.length > 0) {
      try {
        callback(this.lastPresence);
      } catch (e) {
        // ignore
      }
    }

    // return unsubscribe
    return () => {
      this.subscribers = this.subscribers.filter((s) => s !== callback);
    };
  }

  private startHeartbeat() {
    if (!this.socket || !this.currentUserId) return;

    // clear any existing interval
    this.stopHeartbeat();

    // emit register periodically to keep server presence state fresh
    this.heartbeatIntervalId = window.setInterval(() => {
      if (document.hidden) return; // don't spam while tab is hidden
      this.socket?.emit("register", this.currentUserId as string);
    }, this.heartbeatMs);

    // ensure we re-register when the page becomes visible again
    this.visibilityHandler = () => {
      if (!document.hidden) {
        this.socket?.emit("register", this.currentUserId as string);
      }
    };

    window.addEventListener("visibilitychange", this.visibilityHandler);
  }

  private stopHeartbeat() {
    if (this.heartbeatIntervalId !== null) {
      clearInterval(this.heartbeatIntervalId);
      this.heartbeatIntervalId = null;
    }

    if (this.visibilityHandler) {
      window.removeEventListener("visibilitychange", this.visibilityHandler);
      this.visibilityHandler = null;
    }
  }

  disconnect() {
    this.stopHeartbeat();
    this.socket?.disconnect();
    this.socket = null;
    this.currentUserId = null;
  }
}

export const presenceSocketService = new PresenceSocketService();
