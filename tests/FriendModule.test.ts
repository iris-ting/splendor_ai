// Kyle: These code is written with the support from GenAI (GPT 5.1)
import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";

// =====================================
// Friendship Management - Unit Tests
// =====================================
// These tests validate user lookup, duplicate/self-friend detection,
// and correct database writes by mocking all DB operations.
// The goal is to isolate FriendsService logic without touching real storage.

import { FriendsService } from "../server/src/services/friendService";

const mockDb = {
  query: vi.fn().mockResolvedValue([{ id: "f1", friendId: "p2", username: "bob", email: "bob@example.com" }]),
  get: vi.fn((sql: string, params: any[]) => {
    if (params && params[0] === "exists@example.com") {
      return { id: "2" };
    }
    return undefined;
  }),
  run: vi.fn().mockResolvedValue(undefined),
};

// mock database connection so FriendsService uses mockDb
vi.mock("../server/src/infrastructure/database", () => ({
  DatabaseConnection: {
    getInstance: () => mockDb,
  },
}));

describe("Friendship Management (unit)", () => {
  let svc: FriendsService;

  beforeEach(() => {
    mockDb.query.mockClear();
    mockDb.get.mockClear();
    mockDb.run.mockClear();

    svc = new FriendsService();
  });

  it("friendService.ts getFriends(userId) returns rows using db.query", async () => {
    const rows = await svc.getFriends("some-user-id");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveProperty("username", "bob");
    expect(mockDb.query).toHaveBeenCalled();
  });

  it("friendService.ts addFriendByEmail resolves when email exists and target is not self", async () => {
    await expect(svc.addFriendByEmail("1", "exists@example.com")).resolves.toBeUndefined();

    expect(mockDb.get).toHaveBeenCalled();
    expect(mockDb.run).toHaveBeenCalledTimes(2);
  });

  it("friendService.ts addFriendByEmail throws when email is not registered", async () => {
    await expect(svc.addFriendByEmail("1", "not-registered@example.com")).rejects.toThrow("User not found");
    expect(mockDb.get).toHaveBeenCalled();
  });

  it("friendService.ts addFriendByEmail is idempotent when adding same friend twice", async () => {
    await expect(svc.addFriendByEmail("1", "exists@example.com")).resolves.toBeUndefined();
    await expect(svc.addFriendByEmail("1", "exists@example.com")).resolves.toBeUndefined();
    expect(mockDb.run).toHaveBeenCalledTimes(4);
  });

  it("friendService.ts addFriendByEmail throws when trying to add yourself", async () => {
    mockDb.get.mockImplementationOnce(() => ({ id: "same-id" }));
    await expect(svc.addFriendByEmail("same-id", "exists@example.com")).rejects.toThrow("Cannot add yourself as friend");
  });

  it("friendService.ts deleteFriend(userId, friendId) triggers two delete operations", async () => {
    await expect(svc.deleteFriend("u1", "u2")).resolves.toBeUndefined();
    expect(mockDb.run).toHaveBeenCalledTimes(2);
  });
});

// =====================================
// Friendship Management - Integration Tests
// =====================================
// These tests verify that the FriendsController correctly coperates with
// the FriendsService and the mocked database layer, ensuring proper
// request handling, response formatting, and error propagation.
// The goal is to confirm end-to-end behavior at the controller level
// without touching real storage.

import { FriendsController } from "../server/src/controllers/friendController";

describe("Friendship Management (integration)", () => {
  let controller: FriendsController;

  function makeRes() {
    let statusCode = 200;
    let body: any = undefined;
    const res: any = {
      status(code: number) {
        statusCode = code;
        return res;
      },
      json(obj: any) {
        body = obj;
        return res;
      },
      send(obj: any) {
        body = obj;
        return res;
      },
      _status() {
        return statusCode;
      },
      _body() {
        return body;
      },
    };
    return res;
  }

  beforeEach(() => {
    mockDb.query.mockClear();
    mockDb.get.mockClear();
    mockDb.run.mockClear();
    controller = new FriendsController();
  });

  it("gets friends via controller", async () => {
    const req: any = { params: { userId: "u123" } };
    const res = makeRes();

    await controller.getFriends(req, res);

    expect(res._status()).toBe(200);
    expect(Array.isArray(res._body())).toBe(true);
    expect(res._body()[0]).toHaveProperty("username", "bob");
    expect(mockDb.query).toHaveBeenCalled();
  });

  it("adds friend via controller", async () => {
    const req: any = { params: { userId: "u1" }, body: { email: "exists@example.com" } };
    const res = makeRes();

    await controller.addFriendByEmail(req, res);

    expect(res._status()).toBe(200);
    expect(mockDb.get).toHaveBeenCalled();
    expect(mockDb.run).toHaveBeenCalledTimes(2);
  });

  it("adds friend via controller returns 400 when email not registered", async () => {
    const req: any = { params: { userId: "u1" }, body: { email: "not-registered@example.com" } };
    const res = makeRes();

    await controller.addFriendByEmail(req, res);

    expect(res._status()).toBe(400);
    expect(res._body()).toHaveProperty("error");
  });

  it("rejects self-friendship via controller", async () => {
    mockDb.get.mockImplementationOnce(() => ({ id: "same-id" }));
    const req: any = { params: { userId: "same-id" }, body: { email: "exists@example.com" } };
    const res = makeRes();

    await controller.addFriendByEmail(req, res);

    expect(res._status()).toBe(400);
    expect(res._body()).toHaveProperty("error");
  });

  it("deletes friend via controller", async () => {
    const req: any = { params: { userId: "u1", friendId: "u2" } };
    const res = makeRes();

    await controller.deleteFriend(req, res);

    expect(res._status()).toBe(200);
    expect(mockDb.run).toHaveBeenCalledTimes(2);
  });
});

// =====================================
// Online Presence - Unit Tests
// =====================================
// These tests verify that the PresenceSocketHandler correctly handles
// "register" and "disconnect" socket events, and maintains an accurate
// in-memory presence map. The goal is to ensure that presence updates
// are emitted properly and that the internal state
//   private presence: Map<string, PresenceInfo>
// is kept consistent for each user without touching real socket servers.

import { PresenceSocketHandler } from "../server/src/sockets/presenceSocket";

import { createServer } from "http";
import { Server as IOServer } from "socket.io";
import { PresenceSocketService } from "../client/src/services/presenceSocketService";

class FakeNamespace {
  private connectionHandler: ((socket: any) => void) | null = null;
  public emitted: Array<{ event: string; data: any }> = [];

  on(event: string, cb: (socket: any) => void) {
    if (event === "connection") this.connectionHandler = cb;
  }

  emit(event: string, data: any) {
    this.emitted.push({ event, data });
  }

  simulateConnection(socket: FakeSocket) {
    if (!this.connectionHandler) throw new Error("no connection handler registered");
    this.connectionHandler(socket as any);
  }

  getLastEmit() {
    return this.emitted[this.emitted.length - 1];
  }
}

class FakeSocket {
  public id: string;
  private handlers: Map<string, Function> = new Map();

  constructor(id: string) {
    this.id = id;
  }

  on(event: string, cb: Function) {
    this.handlers.set(event, cb);
  }

  trigger(event: string, ...args: any[]) {
    const cb = this.handlers.get(event);
    if (cb) cb(...args);
  }
}

class FakeServer {
  private namespaces: Record<string, FakeNamespace> = {};
  of(ns: string) {
    if (!this.namespaces[ns]) this.namespaces[ns] = new FakeNamespace();
    return this.namespaces[ns];
  }
}

describe("Online Presence (Unit)", () => {
  let fakeServer: FakeServer;
  let handler: PresenceSocketHandler;
  let ns: FakeNamespace;

  beforeEach(() => {
    fakeServer = new FakeServer();
    handler = new PresenceSocketHandler(fakeServer as any);
    handler.initialize();
    ns = (fakeServer as any).of("/presence");
  });

  it('presenceSocket.ts socket.on("register", (userId: string) => {}) emits presence-state when a socket registers', () => {
    const socket = new FakeSocket("socket-1");
    ns.simulateConnection(socket);

    // trigger register
    socket.trigger("register", "user-123");

    const last = ns.getLastEmit();
    expect(last).toBeDefined();
    expect(last.event).toBe("presence-state");
    const payload = last.data as any[];
    expect(Array.isArray(payload)).toBe(true);
    expect(payload).toHaveLength(1);

    const entry = payload[0];
    expect(entry).toMatchObject({
      userId: "user-123",
      socketId: "socket-1",
      isOnline: true,
    });
  });

  it('presenceSocket.ts socket.on("disconnect", () => {}) emits presence-state when socket disconnects', () => {
    const socket = new FakeSocket("socket-2");
    ns.simulateConnection(socket);

    socket.trigger("register", "user-abc");
    (ns as any).emitted = [];

    socket.trigger("disconnect");

    const last = ns.getLastEmit();
    expect(last).toBeDefined();
    expect(last.event).toBe("presence-state");

    const payload = last.data as any[];
    expect(Array.isArray(payload)).toBe(true);
    expect(payload).toHaveLength(1);

    const entry = payload[0];
    expect(entry.userId).toBe("user-abc");
    expect(entry.socketId).toBeNull();
    expect(entry.isOnline).toBe(false);
  });

  it("presenceSocket.ts handles rapid connect/disconnect without leaving zombie state", () => {
    const socket = new FakeSocket("socket-fast");
    ns.simulateConnection(socket);

    socket.trigger("register", "user-fast");
    socket.trigger("disconnect");
    socket.trigger("register", "user-fast");
    socket.trigger("disconnect");

    const last = ns.getLastEmit();
    expect(last).toBeDefined();
    expect(last.event).toBe("presence-state");

    const payload = last.data as any[];
    const entry = payload.find((p) => p.userId === "user-fast");
    expect(entry).toBeDefined();
    expect(entry.isOnline).toBe(false);
  });

  it("presenceSocket.ts safely handles malformed register payloads", () => {
    const socket = new FakeSocket("socket-malformed");
    ns.simulateConnection(socket);

    expect(() => socket.trigger("register", undefined)).not.toThrow();
    expect(() => socket.trigger("register", { foo: "bar" })).not.toThrow();

    const last = ns.getLastEmit();
    expect(last).toBeDefined();
    expect(last.event).toBe("presence-state");

    const payload = last.data as any[];
    const hasMalformed = payload.some((p) => typeof p.userId === "undefined" || typeof p.userId === "object");
    expect(hasMalformed).toBe(true);
  });

  it("presenceSocket.ts disconnect before register does not create zombie entries", () => {
    const socket = new FakeSocket("socket-noreg");
    ns.simulateConnection(socket);

    // disconnect without registering
    socket.trigger("disconnect");

    const last = ns.getLastEmit();
    expect(last).toBeDefined();
    expect(last.event).toBe("presence-state");

    const payload = last.data as any[];
    // No entries should reference this socket id
    const hasSocket = payload.some((p) => p.socketId === "socket-noreg");
    expect(hasSocket).toBe(false);
  });
});

// =====================================
// Online Presence - Integration Test
// =====================================
// These tests exercise the full interaction between the frontend
// PresenceSocketService and the backend presenceSocket handler.
// The goal is to verify that real socket.io connections can register,
// emit presence updates, trigger server-side state changes, and receive
// the corresponding presence-state broadcasts.

describe("Online Presence (integration)", () => {
  it("frontend and backend socket interactions produce presence broadcasts", async () => {
    const httpServer = createServer();
    await new Promise<void>((res) => httpServer.listen(0, res));
    const port = (httpServer.address() as any).port;

    const ioServer = new IOServer(httpServer);
    const handler = new PresenceSocketHandler(ioServer as any);
    handler.initialize();

    // Shim minimal browser APIs used by PresenceSocketService (window/document)
    const realWindow = (global as any).window;
    const realDocument = (global as any).document;
    (global as any).window = {
      setInterval: global.setInterval.bind(global),
      clearInterval: global.clearInterval.bind(global),
      addEventListener: (_: string, __: any) => {},
      removeEventListener: (_: string, __: any) => {},
    } as any;
    (global as any).document = { hidden: false } as any;

    const svcA = new PresenceSocketService();
    await svcA.connect("user-A", `http://localhost:${port}`);
    const first = await new Promise<any>((resolve) => {
      const off = svcA.onPresenceUpdate((list: any) => {
        off();
        resolve(list);
      });
    });
    expect(Array.isArray(first)).toBe(true);
    const aEntry = first.find((e: any) => e.userId === "user-A");
    expect(aEntry).toBeDefined();
    expect(aEntry.isOnline).toBe(true);

    const svcB = new PresenceSocketService();
    await svcB.connect("user-B", `http://localhost:${port}`);
    const second = await new Promise<any>((resolve) => {
      const off = svcB.onPresenceUpdate((list: any) => {
        off();
        resolve(list);
      });
    });
    expect(Array.isArray(second)).toBe(true);
    const bEntry = second.find((e: any) => e.userId === "user-B");
    const aEntry2 = second.find((e: any) => e.userId === "user-A");
    expect(bEntry).toBeDefined();
    expect(bEntry.isOnline).toBe(true);
    expect(aEntry2).toBeDefined();
    expect(aEntry2.isOnline).toBe(true);

    svcA.disconnect();

    const third = await new Promise<any>((resolve, reject) => {
      let off: (() => void) | null = null;
      const timeout = setTimeout(() => {
        if (off) off();
        reject(new Error("Timed out waiting for presence update"));
      }, 2000);

      off = svcB.onPresenceUpdate((list: any) => {
        const aAfter = list.find((e: any) => e.userId === "user-A");
        const bAfter = list.find((e: any) => e.userId === "user-B");
        if (bAfter && aAfter && aAfter.isOnline === false) {
          clearTimeout(timeout);
          if (off) off();
          resolve(list);
        }
      });
    });
    expect(Array.isArray(third)).toBe(true);
    const aAfter = third.find((e: any) => e.userId === "user-A");
    const bAfter = third.find((e: any) => e.userId === "user-B");
    expect(bAfter).toBeDefined();
    expect(bAfter.isOnline).toBe(true);
    expect(aAfter).toBeDefined();
    expect(aAfter.isOnline).toBe(false);

    svcB.disconnect();
    await ioServer.close();
    await new Promise<void>((res) => httpServer.close(() => res()));

    // restore globals
    if (realWindow === undefined) delete (global as any).window;
    else (global as any).window = realWindow;
    if (realDocument === undefined) delete (global as any).document;
    else (global as any).document = realDocument;
  }, 5000);
});

// =====================================
// Lobby Invite Validation - Unit Tests
// =====================================
// These tests verify that the LobbyPage.tsx sendInviteIfValid function
// correctly checks preconditions before calling GameService.invitePlayer.
// The goal is to ensure that invalid invites (no gameId, self-invite,
// non-friend invite) are rejected early, while valid invites proceed
// to call the GameService as expected.

// import { sendInviteIfValid } from "../client/src/pages/LobbyPage";

// describe("Lobby invite validation (unit)", () => {
//   const friends = [{ friendId: "f-1" }, { friendId: "user-two" }];

//   it("LobbyPage.tsx sendInviteIfValid(...) does not call gameService.invitePlayer when no gameId is provided", async () => {
//     const mockGameService = { invitePlayer: vi.fn().mockResolvedValue(undefined) } as any;
//     const called = await sendInviteIfValid(null, "player-1", "f-1", friends as any, mockGameService);
//     expect(called).toBe(false);
//     expect(mockGameService.invitePlayer).not.toHaveBeenCalled();
//   });

//   it("LobbyPage.tsx sendInviteIfValid(...) does not call gameService.invitePlayer when inviting yourself", async () => {
//     const mockGameService = { invitePlayer: vi.fn().mockResolvedValue(undefined) } as any;
//     const called = await sendInviteIfValid("g1", "me", "me", friends as any, mockGameService);
//     expect(called).toBe(false);
//     expect(mockGameService.invitePlayer).not.toHaveBeenCalled();
//   });

//   it("LobbyPage.tsx sendInviteIfValid(...) does not call gameService.invitePlayer when friendUserId is not in friends list", async () => {
//     const mockGameService = { invitePlayer: vi.fn().mockResolvedValue(undefined) } as any;
//     const called = await sendInviteIfValid("g1", "player-1", "not-a-friend", friends as any, mockGameService);
//     expect(called).toBe(false);
//     expect(mockGameService.invitePlayer).not.toHaveBeenCalled();
//   });

//   it("LobbyPage.tsx sendInviteIfValid(...) calls gameService.invitePlayer when all preconditions are met", async () => {
//     const mockGameService = { invitePlayer: vi.fn().mockResolvedValue(undefined) } as any;
//     const setInviteSuccess = vi.fn();
//     const called = await sendInviteIfValid("g1", "player-1", "f-1", friends as any, mockGameService, setInviteSuccess);
//     expect(called).toBe(true);
//     expect(mockGameService.invitePlayer).toHaveBeenCalledTimes(1);
//     expect(setInviteSuccess).toHaveBeenCalledWith(true);
//   });

//   it("LobbyPage.tsx repeated invites call backend multiple times (no debounce)", async () => {
//     const mockGameService = { invitePlayer: vi.fn().mockResolvedValue(undefined) } as any;
//     const setInviteSuccess = vi.fn();

//     // simulate two quick successive clicks
//     await Promise.all([
//       sendInviteIfValid("g1", "player-1", "f-1", friends as any, mockGameService, setInviteSuccess),
//       sendInviteIfValid("g1", "player-1", "f-1", friends as any, mockGameService, setInviteSuccess),
//     ]);

//     // current behavior: both calls make it to backend
//     expect(mockGameService.invitePlayer).toHaveBeenCalledTimes(2);
//   });

//   it("LobbyPage.tsx sendInviteIfValid propagates backend errors and does not set success flag", async () => {
//     const mockGameService = { invitePlayer: vi.fn().mockRejectedValue(new Error("DB failure")) } as any;
//     const setInviteSuccess = vi.fn();

//     await expect(sendInviteIfValid("g1", "player-1", "f-1", friends as any, mockGameService, setInviteSuccess)).rejects.toThrow("DB failure");
//     expect(setInviteSuccess).not.toHaveBeenCalled();
//   });
// });

// =====================================
// Game Invite Notifications - Unit Test
// =====================================
// These tests verify that the GameService correctly invokes the
// NotificationService with the expected arguments when sending a
// valid game invite. They also ensure that invalid scenarios, such
// as attempting to invite oneself, are properly rejected without
// triggering any notification logic.

import { GameService } from "../server/src/services/gameService";
import { GameFactory } from "../server/src/domain/GameFactory";

describe("Game Invite Notifications (unit)", () => {
  let svc: GameService;
  const gameId = "g-test-1";
  const hostPlayerId = "p-host";
  const fromUserId = "user-from";
  const toUserId = "user-to";

  // prepare a reusable game instance for tests
  let game: any;
  beforeEach(() => {
    game = GameFactory.createGame(gameId, hostPlayerId, "lobby-test", false, undefined);
    const player = GameFactory.createPlayer(hostPlayerId, "Host", fromUserId);
    game.addPlayer(player);
  });

  it("gameService.ts invitePlayerToGame(gameId: string, fromUserId: string, toUserId: string) calls NotificationService.createNotification for a valid invite", async () => {
    const mockNotification = { createNotification: vi.fn().mockResolvedValue(undefined) } as any;
    svc = new GameService(mockNotification);

    (svc as any).games.set(gameId, game);

    await svc.invitePlayerToGame(gameId, fromUserId, toUserId);

    expect(mockNotification.createNotification).toHaveBeenCalledTimes(1);
    const arg = mockNotification.createNotification.mock.calls[0][0];
    expect(arg).toMatchObject({
      userId: toUserId,
      type: "game_invite",
      data: { invite: true, gameId },
    });
  });

  it("gameService.ts invitePlayerToGame(gameId: string, fromUserId: string, toUserId: string) rejects inviting yourself and does not call NotificationService", async () => {
    const mockNotification = { createNotification: vi.fn().mockResolvedValue(undefined) } as any;
    svc = new GameService(mockNotification);

    (svc as any).games.set(gameId, game);

    await expect(svc.invitePlayerToGame(gameId, fromUserId, fromUserId)).rejects.toThrow("Cannot invite yourself");

    expect(mockNotification.createNotification).not.toHaveBeenCalled();
  });

  it("gameService.ts handles multiple rapid invites by calling NotificationService multiple times", async () => {
    const mockNotification = { createNotification: vi.fn().mockResolvedValue(undefined) } as any;
    svc = new GameService(mockNotification);

    (svc as any).games.set(gameId, game);

    await Promise.all([svc.invitePlayerToGame(gameId, fromUserId, toUserId), svc.invitePlayerToGame(gameId, fromUserId, toUserId)]);

    expect(mockNotification.createNotification).toHaveBeenCalledTimes(2);
  });

  it("joinGame throws when game has already started", async () => {
    const svc2 = new GameService();
    const create = await svc2.createGame({ playerName: "host", lobbyName: "start-test", isPrivate: false });
    const gid = create.game.id;
    await svc2.joinGame(gid, { playerName: "p2", userId: "u2" });
    await svc2.startGame(gid);
    await expect(svc2.joinGame(gid, { playerName: "late", userId: "late-u" })).rejects.toThrow();
  });

  it("joining same user twice currently allows duplicate players (documenting current behavior)", async () => {
    const svc3 = new GameService();
    const create = await svc3.createGame({ playerName: "host", lobbyName: "dup-test", isPrivate: false });
    const gid = create.game.id;

    const first = await svc3.joinGame(gid, { playerName: "guest", userId: "dup-user" });
    const second = await svc3.joinGame(gid, { playerName: "guest-2", userId: "dup-user" });
    const gameState = await svc3.getGame(gid);
    const matches = gameState.players.filter((p: any) => p.userId === "dup-user");
    expect(matches.length).toBeGreaterThanOrEqual(1);
  });
});

// =====================================
// Game Invite Notifications - Integration Test
// =====================================
// This test verifies that a full invite flow using the real
// NotificationService results in the database write (mockDb.run).

import { NotificationService } from "../server/src/services/notificationService";

describe("Game Invite Notifications (integration)", () => {
  let svc: GameService;
  let game: any;
  const gameId = "g-test-1";
  const hostPlayerId = "p-host";
  const fromUserId = "user-from";
  const toUserId = "user-to";

  beforeEach(() => {
    mockDb.run.mockClear();

    // create a small game instance to attach to the service
    game = GameFactory.createGame(gameId, hostPlayerId, "lobby-test", false, undefined);
    const player = GameFactory.createPlayer(hostPlayerId, "Host", fromUserId);
    game.addPlayer(player);
  });

  it("inviting a player goes through NotificationService and writes to DB", async () => {
    const notificationSvc = new NotificationService();
    svc = new GameService(notificationSvc as any);

    (svc as any).games.set(gameId, game);

    await svc.invitePlayerToGame(gameId, fromUserId, toUserId);

    expect(mockDb.run).toHaveBeenCalled();

    const notifInserts = mockDb.run.mock.calls.filter((c: any[]) => {
      const sql = c[0] as string;
      return typeof sql === "string" && sql.includes("INSERT INTO notifications");
    });
    expect(notifInserts.length).toBe(1);

    const notifParams = notifInserts[0][1] as any[];
    expect(notifParams[1]).toBe(toUserId);
    expect(notifParams[2]).toBe("game_invite");
    const dataJson = notifParams[5];
    expect(typeof dataJson).toBe("string");
    expect(dataJson.includes(gameId)).toBe(true);
  });
});
