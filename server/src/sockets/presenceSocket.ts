import { Server, Socket } from "socket.io";

interface PresenceInfo {
  socketId: string | null;
}

export class PresenceSocketHandler {
  private io: Server;
  private nsp;
  private presence: Map<string, PresenceInfo> = new Map();

  constructor(io: Server) {
    this.io = io;
    this.nsp = this.io.of("/presence");
  }

  private broadcastState() {
    const data = Array.from(this.presence.entries()).map(([userId, info]) => ({
      userId,
      socketId: info.socketId,
      isOnline: info.socketId !== null,
    }));
    this.nsp.emit("presence-state", data);
  }

  initialize() {
    this.nsp.on("connection", (socket: Socket) => {
      console.log("[Presence] connected:", socket.id);

      socket.on("register", (userId: string) => {
        console.log("[Presence] register:", userId);

        this.presence.set(userId, {
          socketId: socket.id,
        });

        this.broadcastState();
      });

      socket.on("disconnect", () => {
        console.log("[Presence] disconnect:", socket.id);

        for (const [userId, info] of this.presence.entries()) {
          if (info.socketId === socket.id) {
            this.presence.set(userId, {
              socketId: null,
            });
          }
        }

        this.broadcastState();
      });
    });
  }
}
