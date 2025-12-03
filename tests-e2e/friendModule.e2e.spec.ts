import { test, expect } from "@playwright/test";
import { io, Socket } from "socket.io-client";

const BASE = "http://localhost:3001";
const DEFAULT_TIMEOUT = 5000;

function waitForSocketEvent<T = any>(socket: Socket, event: string, timeout = DEFAULT_TIMEOUT): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`timeout waiting for ${event}`));
    }, timeout);

    const handler = (payload: T) => {
      clearTimeout(timer);
      socket.off(event, handler);
      resolve(payload);
    };

    socket.on(event, handler);
  });
}

// ============================================================
// Friend Module – Add Friend, List Retrieval, Presence, Invite
// ============================================================
test.describe.serial("Friend Module E2E", () => {
  test("A adds B as friend, sees presence updates, invites B into lobby", async ({ request }) => {
    // 1. Create two users A and B via API
    const userA = await request
      .post(`${BASE}/api/users/register`, {
        data: {
          username: `A-e2e-${Date.now()}`,
          email: `A-e2e-${Date.now()}@gmail.com`,
          password: "A-e2e-pw",
        },
      })
      .then((r) => r.json());

    const userB = await request
      .post(`${BASE}/api/users/register`, {
        data: {
          username: `B-e2e-${Date.now()}`,
          email: `B-e2e-${Date.now()}@gmail.com`,
          password: "B-e2e-pw",
        },
      })
      .then((r) => r.json());

    expect(userA.id).toBeTruthy();
    expect(userB.id).toBeTruthy();

    // 2. User A adds B as friend by email
    const addResp = await request.post(`${BASE}/api/friends/${userA.id}`, {
      data: { email: userB.email },
    });

    expect(addResp.ok()).toBeTruthy();

    // 3. A retrieves friend list → contains B
    const friendsA = await request.get(`${BASE}/api/friends/${userA.id}`).then((r) => r.json());

    expect(Array.isArray(friendsA)).toBe(true);
    expect(friendsA.some((f: any) => f.friendId === userB.id)).toBe(true);

    // 4. Presence: A and B connect via socket → presence updates
    const sA: Socket = io(`${BASE}/presence`, { transports: ["websocket"] }) as any;
    const sB: Socket = io(`${BASE}/presence`, { transports: ["websocket"] }) as any;

    await Promise.all([new Promise<void>((res) => sA.once("connect", res)), new Promise<void>((res) => sB.once("connect", res))]);

    sA.emit("register", userA.id);
    const presenceA1 = await waitForSocketEvent<any[]>(sA, "presence-state");
    const entryA1 = presenceA1.find((p) => p.userId === userA.id);
    expect(entryA1?.isOnline).toBe(true);

    sB.emit("register", userB.id);
    const presenceA2 = await waitForSocketEvent<any[]>(sA, "presence-state");
    const entryB2 = presenceA2.find((p) => p.userId === userB.id);
    expect(entryB2?.isOnline).toBe(true);

    // 5. Create a game where A is host → A invites B
    const createGame = await request.post(`${BASE}/api/games`, {
      data: {
        playerName: "host-A",
        lobbyName: `friend-e2e-${Date.now()}`,
        isPrivate: true,
      },
    });

    const gameBody = await createGame.json();
    const gameId = gameBody?.game?.id ?? gameBody?.id;
    const hostPlayerId = gameBody?.playerId;

    expect(gameId).toBeTruthy();
    expect(hostPlayerId).toBeTruthy();

    await request.post(`${BASE}/api/games/${gameId}/invite`, {
      data: {
        fromUserId: userA.id,
        toUserId: userB.id,
      },
    });

    async function pollForNotification(userId: string, timeout = 10000, interval = 300) {
      const start = Date.now();
      while (Date.now() - start < timeout) {
        const list = await request.get(`${BASE}/api/notifications/user/${userId}`).then((r) => r.json());
        if (Array.isArray(list)) {
          const found = list.find((n: any) => n.type === 'game_invite' && (n.data?.gameId === gameId || n.gameId === gameId));
          if (found) return found;
        }
        await new Promise((res) => setTimeout(res, interval));
      }
      throw new Error('Timeout waiting for notification');
    }

    const invitePayload = await pollForNotification(userB.id);

    expect(invitePayload.type).toBe('game_invite');
    const foundGameId = invitePayload.gameId ?? invitePayload.data?.gameId ?? invitePayload.data?.lobbyId;
    expect(foundGameId).toBeTruthy();
    expect(foundGameId).toBe(gameId);

    // 6. B uses the invite to join lobby
    const targetGameId = invitePayload.data?.gameId ?? invitePayload.gameId ?? gameId;
    const joinResp = await request.post(`${BASE}/api/games/${targetGameId}/join`, {
      data: { playerName: userB.userName, userId: userB.id },
    });
    const joinBody = await joinResp.json();
    expect(joinBody.game.players.some((p: any) => p.userId === userB.id)).toBe(true);

    // 7. disconnect sockets
    sA.disconnect();
    sB.disconnect();
  });
});
