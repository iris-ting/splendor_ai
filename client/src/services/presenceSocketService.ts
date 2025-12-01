import { io, Socket } from "socket.io-client";

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || "http://localhost:3001";

export interface PresenceState {
  userId: string;
  socketId: string | null;
  isOnline: boolean;
}

class PresenceSocketService {
  private socket: Socket | null = null;

  connect(userId: string) {
    if (this.socket?.connected) return;

    console.log("Connecting presence socket as user:", userId);

    this.socket = io(SOCKET_URL + "/presence");

    this.socket.on("connect", () => {
      console.log("Presence connected:", this.socket?.id);
      this.socket?.emit("register", userId);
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
