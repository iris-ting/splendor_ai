import { Server, Socket } from "socket.io";

export class PresenceSocketHandler {
  private io: Server;
  private nsp;
  private onlineUsers: Map<string, string> = new Map(); // userId → socketId

  constructor(io: Server) {
    this.io = io;
    this.nsp = this.io.of("/presence"); // namespace
  }

  initialize() {
    this.nsp.on("connection", (socket: Socket) => {
      console.log("[Presence] client connected:", socket.id);

      socket.on("register", (userId: string) => {
        console.log("[Presence] register:", userId);

        this.onlineUsers.set(userId, socket.id);
        this.nsp.emit("online-users", Array.from(this.onlineUsers.keys()));
      });

      socket.on("disconnect", () => {
        console.log("[Presence] disconnect:", socket.id);

        for (const [userId, sid] of this.onlineUsers.entries()) {
          if (sid === socket.id) {
            this.onlineUsers.delete(userId);
          }
        }

        this.nsp.emit("online-users", Array.from(this.onlineUsers.keys()));
      });
    });
  }
}
