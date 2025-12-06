// Kyle: These code is written with the support from GenAI (GPT 5.1)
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
// Friend Module E2E – Comprehensive Flow including Add Friend, List Retrieval, Presence, Invite
// ============================================================
test.describe.serial("Friend Module E2E - E2E Test for All Engaged Backend Services", () => {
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
          const found = list.find((n: any) => n.type === "game_invite" && (n.data?.gameId === gameId || n.gameId === gameId));
          if (found) return found;
        }
        await new Promise((res) => setTimeout(res, interval));
      }
      throw new Error("Timeout waiting for notification");
    }

    const invitePayload = await pollForNotification(userB.id);

    expect(invitePayload.type).toBe("game_invite");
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

// ============================================================
// Friend Module E2E: Friends delete flow
// ============================================================
test.describe.serial("Friend Module E2E UI - E2E Test for E2E UI Delete Flow", () => {
  test("A sees B in friends E2E UI, deletes B, E2E UI and backend reflect removal", async ({ page, request }) => {
    // 1. create users A and B via API
    const userA = await request
      .post(`${BASE}/api/users/register`, {
        data: { username: `E2E UI-A-${Date.now()}`, email: `ui-a-${Date.now()}@test.com`, password: "E2E UI-A-pw" },
      })
      .then((r) => r.json());

    const userB = await request
      .post(`${BASE}/api/users/register`, {
        data: { username: `E2E UI-B-${Date.now()}`, email: `ui-b-${Date.now()}@test.com`, password: "E2E UI-B-pw" },
      })
      .then((r) => r.json());

    // 2. add B as friend of A
    await request.post(`${BASE}/api/friends/${userA.id}`, { data: { email: userB.email } });

    // 3. open the app (assumes dev server running on :3000)
    await page.goto("http://localhost:3000/");

    // 4. simulate login by setting localStorage before loading the app E2E UI
    await page.evaluate((u) => {
      localStorage.setItem("splendor_user", JSON.stringify(u));
    }, userA);
    await page.reload();

    // 5. Click the friends button (uses test-id added to the component)
    await page.getByTestId("friends-button").click();
    await page.waitForSelector('[data-testid="friends-menu"]', { timeout: 2000 });

    // 6. wait for the friend's username to appear in the menu via test-id
    await page.waitForSelector(`[data-testid="friend-item-${userB.id}"]`, { timeout: 2000 });

    // 7. find the MenuItem by test-id and click its remove button
    const friendItem = page.locator(`[data-testid="friend-item-${userB.id}"]`).first();
    await friendItem.waitFor({ state: "visible", timeout: 2000 });
    await friendItem.locator(`button[data-testid="friend-remove-${userB.id}"]`).click();

    // 8. friend should disappear from the E2E UI menu
    await page.waitForSelector(`[data-testid="friend-item-${userB.id}"]`, { state: "detached", timeout: 2000 });

    // 9. Confirm backend no longer returns the friend for userA
    const friendsAfter = await request.get(`${BASE}/api/friends/${userA.id}`).then((r) => r.json());
    expect(Array.isArray(friendsAfter)).toBe(true);
    expect(friendsAfter.some((f: any) => f.friendId === userB.id)).toBe(false);
  });
});

// ============================================================
// E2E UI E2E: Friends add flow
// ============================================================
test.describe.serial("Friend Module E2E UI (add friend)", () => {
  test("A adds B by email through the friends E2E UI and backend reflects addition", async ({ page, request }) => {
    // create users A and B via API
    const userA = await request
      .post(`${BASE}/api/users/register`, {
        data: { username: `E2E UI-A-add-${Date.now()}`, email: `ui-a-add-${Date.now()}@test.com`, password: "E2E UI-A-pw" },
      })
      .then((r) => r.json());

    const userB = await request
      .post(`${BASE}/api/users/register`, {
        data: { username: `E2E UI-B-add-${Date.now()}`, email: `ui-b-add-${Date.now()}@test.com`, password: "E2E UI-B-pw" },
      })
      .then((r) => r.json());

    // 1. open the app and simulate login as A
    await page.goto("http://localhost:3000/");
    await page.evaluate((u) => {
      localStorage.setItem("splendor_user", JSON.stringify(u));
    }, userA);
    await page.reload();

    // 2. open friends menu
    await page.getByTestId("friends-button").click();
    await page.waitForSelector('[data-testid="friends-menu"]', { timeout: 2000 });

    // 3. fill the email input and click add
    await page.fill('[data-testid="friends-email-input"]', userB.email);
    await page.getByTestId("friends-add-button").click();

    // 4. wait for the friend to appear in the menu
    await page.waitForSelector(`[data-testid="friend-item-${userB.id}"]`, { timeout: 3000 });

    // 5. verify backend returns the friend for userA
    const friendsAfter = await request.get(`${BASE}/api/friends/${userA.id}`).then((r) => r.json());
    expect(Array.isArray(friendsAfter)).toBe(true);
    expect(friendsAfter.some((f: any) => f.friendId === userB.id)).toBe(true);
  });
});

// ============================================================
// E2E UI E2E: Presence online/offline indicator
// ============================================================
test.describe.serial("Friend Module E2E UI (online/offline)", () => {
  test("friend presence shows Online when connected and Offline when disconnected", async ({ page, request }) => {
    // 1. helper to normalize user response bodies to ensure we have an `id` property
    const normalizeUser = (u: any) => {
      if (!u) return null;
      if (u.id) return u;
      if (u.user && u.user.id) return { ...u.user, id: u.user.id };
      if (u.userId) return { ...u, id: u.userId };
      if (u._id) return { ...u, id: u._id };
      return u;
    };

    // 2. create users A and B
    const rawA = await request
      .post(`${BASE}/api/users/register`, {
        data: { username: `E2E UI-A-pres-${Date.now()}`, email: `ui-a-pres-${Date.now()}@test.com`, password: "E2E UI-A-pw" },
      })
      .then((r) => r.json());
    const rawB = await request
      .post(`${BASE}/api/users/register`, {
        data: { username: `E2E UI-B-pres-${Date.now()}`, email: `ui-b-pres-${Date.now()}@test.com`, password: "E2E UI-B-pw" },
      })
      .then((r) => r.json());

    const userA = normalizeUser(rawA);
    const userB = normalizeUser(rawB);

    if (!userA?.id || !userB?.id) {
      throw new Error(`User registration failed or returned unexpected body: A=${JSON.stringify(rawA)}, B=${JSON.stringify(rawB)}`);
    }

    // 3. make them friends
    await request.post(`${BASE}/api/friends/${userA.id}`, { data: { email: userB.email } });

    // 4. open app as A
    await page.goto("http://localhost:3000/");
    await page.evaluate((u) => localStorage.setItem("splendor_user", JSON.stringify(u)), userA);
    await page.reload();

    // 5. open friends menu
    await page.getByTestId("friends-button").click();
    await page.waitForSelector('[data-testid="friends-menu"]', { timeout: 5000 });

    // 6. initially should be Offline (allow extra time for menu to render)
    await page.waitForSelector(`[data-testid="friend-status-${userB.id}"]`, { timeout: 5000 });
    const initial = await page.locator(`[data-testid="friend-status-${userB.id}"]`).innerText();
    expect(initial.toLowerCase()).toBe("offline");

    // 7. connect B via presence namespace
    const sB = io(`${BASE}/presence`, { transports: ["websocket"] }) as any;
    await new Promise<void>((res) => sB.once("connect", res));
    sB.emit("register", userB.id);

    // 8. wait for E2E UI to show Online
    await page.waitForSelector(`[data-testid="friend-status-${userB.id}"]:has-text("Online")`, { timeout: 5000 });

    // 9. disconnect B
    sB.disconnect();

    // 10. wait for E2E UI to show Offline again
    await page.waitForSelector(`[data-testid="friend-status-${userB.id}"]:has-text("Offline")`, { timeout: 5000 });
  });
});

// ============================================================
// Lobby Page E2E (moved here)
// ============================================================
test.describe.serial("Friend Module E2E UI (Lobby)", () => {
  test("1) Friends display in lobby friends panel", async ({ page, request }) => {
    // create host and friend
    const host = await request
      .post(`${BASE}/api/users/register`, {
        data: { username: `host-${Date.now()}`, email: `host-${Date.now()}@test.com`, password: "pw12345" },
      })
      .then((r) => r.json());

    const friend = await request
      .post(`${BASE}/api/users/register`, {
        data: { username: `friend-${Date.now()}`, email: `friend-${Date.now()}@test.com`, password: "pw12345" },
      })
      .then((r) => r.json());

    // make them friends
    await request.post(`${BASE}/api/friends/${host.id}`, { data: { email: friend.email } });

    // create game as host
    const createResp = await request.post(`${BASE}/api/games`, {
      data: { playerName: "host", lobbyName: `lobby-${Date.now()}`, isPrivate: true },
    });
    const gameBody = await createResp.json();
    const gameId = gameBody?.game?.id ?? gameBody?.id;
    const hostPlayerId = gameBody?.playerId;
    expect(gameId).toBeTruthy();

    // navigate to lobby page
    await page.goto(`http://localhost:3000/lobby/${gameId}`);

    // Set currentPlayerId in localStorage
    await page.evaluate((pid) => {
      if (pid) localStorage.setItem("currentPlayerId", pid);
    }, hostPlayerId);

    // open lobby as host

    await page.evaluate((u) => localStorage.setItem("splendor_user", JSON.stringify(u)), host);
    await page.reload();

    // open friends panel (it's visible in the lobby page)
    // Wait for friend item
    await page.waitForSelector(`[data-testid="lobby-friend-item-${friend.id}"]`, { timeout: 5000 });
    const uname = await page.locator(`[data-testid="lobby-friend-username-${friend.id}"]`).innerText();
    expect(uname).toContain(friend.username || "");
  });

  test("2) Only online friends show enabled Invite button", async ({ page, request }) => {
    const host = await request
      .post(`${BASE}/api/users/register`, { data: { username: `host2-${Date.now()}`, email: `host2-${Date.now()}@test.com`, password: "pw12345" } })
      .then((r) => r.json());
    const friend = await request
      .post(`${BASE}/api/users/register`, {
        data: { username: `friend2-${Date.now()}`, email: `friend2-${Date.now()}@test.com`, password: "pw12345" },
      })
      .then((r) => r.json());

    await request.post(`${BASE}/api/friends/${host.id}`, { data: { email: friend.email } });

    const createResp = await request.post(`${BASE}/api/games`, { data: { playerName: "host", lobbyName: `lobby-${Date.now()}`, isPrivate: true } });
    const gameBody = await createResp.json();
    const gameId = gameBody?.game?.id ?? gameBody?.id;
    const hostPlayerId = gameBody?.playerId;
    expect(gameId).toBeTruthy();

    await page.goto(`http://localhost:3000/lobby/${gameId}`);
    await page.evaluate(
      ({ u, pid }: any) => {
        localStorage.setItem("splendor_user", JSON.stringify(u));
        if (pid) localStorage.setItem("currentPlayerId", pid);
      },
      { u: host, pid: hostPlayerId }
    );
    await page.reload();

    // wait for friend entry and ensure invite button is disabled (offline)
    const inviteBtn = page.locator(`[data-testid="lobby-friend-invite-${friend.id}"]`);
    await inviteBtn.waitFor({ state: "visible", timeout: 5000 });
    expect(await inviteBtn.isDisabled()).toBe(true);

    // connect friend via presence socket to become online
    const s: Socket = io(`${BASE}/presence`, { transports: ["websocket"] }) as any;
    await new Promise<void>((res) => s.once("connect", res));
    s.emit("register", friend.id);

    // wait for Invite button to become enabled
    await expect(inviteBtn).toBeEnabled({ timeout: 5000 });

    s.disconnect();
  });

  test("3) Players who are friends show friend icon in players list", async ({ page, request }) => {
    const host = await request
      .post(`${BASE}/api/users/register`, { data: { username: `host3-${Date.now()}`, email: `host3-${Date.now()}@test.com`, password: "pw12345" } })
      .then((r) => r.json());
    const friend = await request
      .post(`${BASE}/api/users/register`, {
        data: { username: `friend3-${Date.now()}`, email: `friend3-${Date.now()}@test.com`, password: "pw12345" },
      })
      .then((r) => r.json());

    await request.post(`${BASE}/api/friends/${host.id}`, { data: { email: friend.email } });

    const createResp = await request.post(`${BASE}/api/games`, { data: { playerName: "host", lobbyName: `lobby-${Date.now()}`, isPrivate: true } });
    const gameBody = await createResp.json();
    const gameId = gameBody?.game?.id ?? gameBody?.id;
    const hostPlayerId = gameBody?.playerId;
    expect(gameId).toBeTruthy();

    // friend joins the game
    await request.post(`${BASE}/api/games/${gameId}/join`, { data: { playerName: friend.username, userId: friend.id } });

    // open lobby as host
    await page.goto(`http://localhost:3000/lobby/${gameId}`);
    await page.evaluate(
      ({ u, pid }: any) => {
        localStorage.setItem("splendor_user", JSON.stringify(u));
        if (pid) localStorage.setItem("currentPlayerId", pid);
      },
      { u: host, pid: hostPlayerId }
    );
    await page.reload();

    // Wait for player friend icon associated with friend's userId
    await page.waitForSelector(`[data-testid="lobby-player-friend-icon-${friend.id}"]`, { timeout: 5000 });
  });
});

// ============================================================
// E2E UI E2E: Notification invite navigation
// ============================================================
test.describe.serial("Friend Module E2E UI (notification)", () => {
  test("clicking a game invite notification navigates invitee to lobby", async ({ page, request }) => {
    // create inviter A and invitee B
    const userA = await request
      .post(`${BASE}/api/users/register`, {
        data: { username: `Notif-A-${Date.now()}`, email: `notif-a-${Date.now()}@test.com`, password: "Notif-A-pw" },
      })
      .then((r) => r.json());

    const userB = await request
      .post(`${BASE}/api/users/register`, {
        data: { username: `Notif-B-${Date.now()}`, email: `notif-b-${Date.now()}@test.com`, password: "Notif-B-pw" },
      })
      .then((r) => r.json());

    // create a private game by A
    const createGame = await request.post(`${BASE}/api/games`, {
      data: { playerName: "host", lobbyName: `notif-lobby-${Date.now()}`, isPrivate: true },
    });
    const gameBody = await createGame.json();
    const gameId = gameBody?.game?.id ?? gameBody?.id;

    // invite B
    await request.post(`${BASE}/api/games/${gameId}/invite`, { data: { fromUserId: userA.id, toUserId: userB.id } });

    // poll for notification for B
    async function pollForNotification(userId: string, timeout = 10000, interval = 300) {
      const start = Date.now();
      while (Date.now() - start < timeout) {
        const list = await request.get(`${BASE}/api/notifications/user/${userId}`).then((r) => r.json());
        if (Array.isArray(list)) {
          const found = list.find(
            (n: any) => n.type === "game_invite" && (n.data?.gameId === gameId || n.gameId === gameId || n.data?.lobbyId === gameId)
          );
          if (found) return found;
        }
        await new Promise((res) => setTimeout(res, interval));
      }
      throw new Error("Timeout waiting for notification");
    }

    const notif = await pollForNotification(userB.id);
    expect(notif).toBeDefined();

    // open frontend as B (simulate login via localStorage like the other tests)
    await page.goto("http://localhost:3000/");
    await page.evaluate((u) => localStorage.setItem("splendor_user", JSON.stringify(u)), userB);
    await page.reload();

    // open notifications menu and click the notification item
    await page.getByTestId("notification-button").click();
    // wait for menu to populate
    await page.waitForSelector(`[data-testid="notification-item-${notif.id}"]`, { timeout: 2000 });
    await page.getByTestId(`notification-item-${notif.id}`).click();

    // after clicking, the app should navigate to lobby route
    await page.waitForURL(/\/lobby\//, { timeout: 3000 });
    expect(page.url()).toMatch(/\/lobby\//);
  });
});
