import { io, Socket } from 'socket.io-client';
import { Game } from '../../../shared/types/game';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:3001';

class SocketService {
  private socket: Socket | null = null;
  private gameStateCallback: ((game: Game) => void) | null = null;

  connect(userId?: string): void {
    if (this.socket?.connected) return;

    // Only send userId if available
    const query = userId ? { userId } : {};

    this.socket = io(SOCKET_URL, { query });

    this.socket.on("connect", () => {
      console.log("Socket connected:", this.socket?.id);
    });

    this.socket.on("game-state", (game: Game) => {
      if (this.gameStateCallback) {
        this.gameStateCallback(game);
      }
    });

    this.socket.on("error", (error: { message: string }) => {
      console.error("Socket error:", error.message);
    });
  }

  onConnect(callback: () => void): void {
    if (!this.socket) return;
    this.socket.on("connect", callback);
  }

  disconnect(): void {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }

  joinGame(gameId: string, playerId: string): void {
    if (!this.socket) return;

    if (this.socket.connected) {
      this.socket.emit("join-game", { gameId, playerId });
    } else {
      this.socket.on("connect", () => {
        this.socket?.emit("join-game", { gameId, playerId });
      });
    }
  }

  joinSpectator(gameId: string): void {
    if (this.socket?.connected) {
      this.socket.emit("join-spectator", { gameId });
    } else {
      this.socket?.on("connect", () => {
        this.socket?.emit("join-spectator", { gameId });
      });
    }
  }

  leaveGame(gameId: string, playerId: string): void {
    if (this.socket) {
      this.socket.emit("leave-game", { gameId, playerId });
    }
  }

  sendGameAction(gameId: string, action: string, payload: any): void {
    if (this.socket) {
      this.socket.emit("game-action", { gameId, action, payload });
    }
  }

  onGameStateUpdate(callback: (game: Game) => void): void {
    this.gameStateCallback = callback;
  }

  isConnected(): boolean {
    return this.socket?.connected || false;
  }

  sendSpectatorChat(gameId: string, sender: string, message: string) {
    this.socket?.emit("spectator-chat", { gameId, message, sender });
  }

  onSpectatorChat(callback: (chat: { sender: string; message: string; timestamp: number }) => void) {
    this.socket?.on("spectator-chat", callback);
  }

  onSpectatorHistory(callback: (history: { sender: string; message: string; timestamp: number }[]) => void) {
    this.socket?.on("spectator-history", callback);
  }
}

export const socketService = new SocketService();
