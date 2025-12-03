import { io, Socket } from "socket.io-client";

const SOCKET_URL = (import.meta as any).env?.VITE_SOCKET_URL || "http://localhost:3001";

export interface PresenceState {
  userId: string;
  socketId: string | null;
  isOnline: boolean;
}

export class PresenceSocketService {
  private socket: Socket | null = null;

  // connect returns a Promise that resolves when the socket connects.
  connect(userId: string, url?: string): Promise<void> {
    if (this.socket?.connected) return Promise.resolve();

    const target = (url || SOCKET_URL) + "/presence";
    this.socket = io(target);

    return new Promise((resolve) => {
      this.socket?.on("connect", () => {
        this.socket?.emit("register", userId);
        resolve();
      });
    });
  }

  onPresenceUpdate(callback: (list: PresenceState[]) => void) {
    this.socket?.on("presence-state", callback);
  }

  disconnect() {
    this.socket?.disconnect();
    this.socket = null;
  }
}

export const presenceSocketService = new PresenceSocketService();
