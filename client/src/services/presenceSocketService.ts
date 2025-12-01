import { io, Socket } from "socket.io-client";

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || "http://localhost:3001";

class PresenceSocketService {
  private socket: Socket | null = null;

  connect(userId: string) {
    if (this.socket?.connected) return;

    console.log("Connecting presence socket as user:", userId);

    this.socket = io(SOCKET_URL + "/presence"); // 正確 namespace 寫法

    this.socket.on("connect", () => {
      console.log("Presence connected:", this.socket?.id);
      this.socket?.emit("register", userId);
    });

    this.socket.on("connect_error", (err) => {
      console.error("Presence socket error:", err);
    });
  }

  onOnlineUsers(callback: (list: string[]) => void) {
    this.socket?.on("online-users", callback);
  }

  disconnect() {
    this.socket?.disconnect();
    this.socket = null;
  }
}

export const presenceSocketService = new PresenceSocketService();
