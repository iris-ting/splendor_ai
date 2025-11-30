import { test, expect } from '@playwright/test';
import { io, Socket } from 'socket.io-client';

const BASE = 'http://localhost:3001';
const DEFAULT_TIMEOUT = 8000;

function waitForEvent<T = any>(socket: Socket, event: string, timeout = DEFAULT_TIMEOUT): Promise<T> {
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

test.describe.serial('Guest mode - two spectators', () => {
  test('two spectators join same game -> empty history, exchange messages', async ({ request }) => {
    // 1) create a new game via API (debugging: print status/body)
    const createResp = await request.post(`${BASE}/api/games`, {
      data: { playerName: 'e2e-host', lobbyName: `e2e-guest-${Date.now()}`, isPrivate: false }
    });
    console.log('POST /api/games status:', createResp.status());
    const respText = await createResp.text();
    console.log('POST /api/games body:', respText);

    if (!createResp.ok()) {
      throw new Error(`game create failed: status=${createResp.status()}, body=${respText}`);
    }

    const body = JSON.parse(respText);
    const gameId = body?.game?.id ?? body?.id;
    expect(gameId).toBeTruthy();

    // 2) connect two socket.io spectator clients
    const sA: Socket = io(BASE, { transports: ['websocket'] }) as any;
    const sB: Socket = io(BASE, { transports: ['websocket'] }) as any;

    // wait for connect
    await Promise.all([
      new Promise<void>((res) => sA.once('connect', () => res())),
      new Promise<void>((res) => sB.once('connect', () => res()))
    ]);

    const sockets: Socket[] = [sA, sB];

    try {
      // 3) join-spectator A -> expect empty history
      sA.emit('join-spectator', { gameId });
      const histA = await waitForEvent<any[]>(sA, 'spectator-history', DEFAULT_TIMEOUT);
      expect(Array.isArray(histA)).toBeTruthy();
      expect(histA.length).toBe(0);

      // 4) join-spectator B -> expect empty history
      sB.emit('join-spectator', { gameId });
      const histB = await waitForEvent<any[]>(sB, 'spectator-history', DEFAULT_TIMEOUT);
      expect(Array.isArray(histB)).toBeTruthy();
      expect(histB.length).toBe(0);

      // 5) A sends a message, B receives it
      const msgA = { gameId, message: 'hello-from-A', sender: 'A' };
      const recvB = waitForEvent<any>(sB, 'spectator-chat', DEFAULT_TIMEOUT);
      sA.emit('spectator-chat', msgA);
      const receivedByB = await recvB;
      expect(receivedByB.message).toBe(msgA.message);
      expect(receivedByB.sender).toBe(msgA.sender);

      // 6) B sends a message, A receives it
      const msgB = { gameId, message: 'hello-from-B', sender: 'B' };
      const recvA = waitForEvent<any>(sA, 'spectator-chat', DEFAULT_TIMEOUT);
      sB.emit('spectator-chat', msgB);
      const receivedByA = await recvA;
      expect(receivedByA.message).toBe(msgB.message);
      expect(receivedByA.sender).toBe(msgB.sender);

      // 7) Race: both send concurrently; both should receive both messages
      const raceA = { gameId, message: 'race-A', sender: 'A' };
      const raceB = { gameId, message: 'race-B', sender: 'B' };

      function waitForExpectedMessages(socket: Socket, expected: string[], timeout = DEFAULT_TIMEOUT): Promise<string[]> {
        return new Promise((resolve, reject) => {
          const seen: string[] = [];
          const handler = (payload: any) => {
            if (payload && typeof payload.message === 'string') {
              seen.push(payload.message);
              if (expected.every(e => seen.includes(e))) {
                socket.off('spectator-chat', handler);
                clearTimeout(timer);
                resolve(seen);
              }
            }
          };
          const timer = setTimeout(() => {
            socket.off('spectator-chat', handler);
            reject(new Error(`timeout waiting for messages: got ${JSON.stringify(seen)}`));
          }, timeout);
          socket.on('spectator-chat', handler);
        });
      }

      // emit almost simultaneously
      sA.emit('spectator-chat', raceA);
      sB.emit('spectator-chat', raceB);

      const expected = [raceA.message, raceB.message];
      const [msgsA, msgsB] = await Promise.all([
        waitForExpectedMessages(sA, expected, DEFAULT_TIMEOUT),
        waitForExpectedMessages(sB, expected, DEFAULT_TIMEOUT)
      ]);

      expect(msgsA).toContain(raceA.message);
      expect(msgsA).toContain(raceB.message);
      expect(msgsB).toContain(raceA.message);
      expect(msgsB).toContain(raceB.message);

    } finally {
      // cleanup sockets
      for (const s of sockets) {
        try { s.disconnect(); } catch { /* ignore */ }
      }
    }
  });
});

test.describe.serial('Guest mode, spectator A join first and send messages, spectator B joins later', () => {
  test('spectator A sends messages before B joins and B receives full ordered history', async ({ request }) => {
    // 1) create game
    const createResp = await request.post(`${BASE}/api/games`, {
      data: { playerName: 'e2e-host', lobbyName: `e2e-history-${Date.now()}`, isPrivate: false }
    });
    if (!createResp.ok()) {
      const body = await createResp.text();
      throw new Error(`game create failed: status=${createResp.status()}, body=${body}`);
    }
    const createBody = await createResp.json();
    const gameId = createBody?.game?.id ?? createBody?.id;
    expect(gameId).toBeTruthy();

    // connect spectator A
    const sA: Socket = io(BASE, { transports: ['websocket'] }) as any;
    await new Promise<void>((res) => sA.once('connect', () => res()));

    const sockets: Socket[] = [sA];
    try {
      // A joins -> empty history
      sA.emit('join-spectator', { gameId });
      const histA = await waitForEvent<any[]>(sA, 'spectator-history', DEFAULT_TIMEOUT);
      expect(Array.isArray(histA)).toBeTruthy();
      expect(histA.length).toBe(0);

      // A sends ordered messages
      const messages = ['m1', 'm2', 'm3'];
      for (const msg of messages) {
        sA.emit('spectator-chat', { gameId, message: msg, sender: 'A' });
        // wait for server broadcast back to A
        await waitForEvent<any>(sA, 'spectator-chat', DEFAULT_TIMEOUT);
      }

      // small settle time
      await new Promise((r) => setTimeout(r, 200));

      // connect spectator B (late joiner)
      const sB: Socket = io(BASE, { transports: ['websocket'] }) as any;
      sockets.push(sB);
      await new Promise<void>((res) => sB.once('connect', () => res()));

      // B joins and should receive the full history
      sB.emit('join-spectator', { gameId });
      const histB = await waitForEvent<any[]>(sB, 'spectator-history', DEFAULT_TIMEOUT);
      expect(Array.isArray(histB)).toBeTruthy();
      expect(histB.length).toBeGreaterThanOrEqual(messages.length);

      // take the last N entries and assert order/content
      const last = histB.slice(-messages.length);
      const histMessages = last.map(e => e?.message);
      expect(histMessages).toEqual(messages);

      // optional: check timestamps non-decreasing if present
      const parseTs = (item: any) => {
        const t = item?.timestamp ?? item?.createdAt ?? item?.time;
        if (!t) return undefined;
        const n = typeof t === 'number' ? t : Date.parse(String(t));
        return Number.isNaN(n) ? undefined : n;
      };
      const ts = last.map(parseTs);
      if (ts.every(t => typeof t === 'number')) {
        for (let i = 1; i < ts.length; i++) {
          expect((ts[i] as number)).toBeGreaterThanOrEqual(ts[i - 1] as number);
        }
      } else {
        test.info().log('no timestamps to assert, skipping timestamp checks');
      }
    } finally {
      for (const s of sockets) {
        try { s.disconnect(); } catch { /* ignore */ }
      }
    }
  });
});

test.describe.serial('Guest mode - spectator reconnect behavior', () => {
  test('spectator disconnects and reconnects -> no duplicate chat, receives full history', async ({ request }) => {
    // create game
    const createResp = await request.post(`${BASE}/api/games`, {
      data: { playerName: 'e2e-host', lobbyName: `e2e-reconnect-${Date.now()}`, isPrivate: false }
    });
    if (!createResp.ok()) {
      const body = await createResp.text();
      throw new Error(`game create failed: status=${createResp.status()}, body=${body}`);
    }
    const createBody = await createResp.json();
    const gameId = createBody?.game?.id ?? createBody?.id;
    expect(gameId).toBeTruthy();

    // helper: wait for a specific message payload
    function waitForEventMatching<T = any>(
      socket: Socket,
      event: string,
      predicate: (p: T) => boolean,
      timeout = DEFAULT_TIMEOUT
    ): Promise<T> {
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          socket.off(event, handler);
          reject(new Error(`timeout waiting for ${event} matching predicate`));
        }, timeout);
        const handler = (payload: T) => {
          try {
            if (predicate(payload)) {
              clearTimeout(timer);
              socket.off(event, handler);
              resolve(payload);
            }
          } catch (e) { /* ignore */ }
        };
        socket.on(event, handler);
      });
    }

    // connect spectator A, join, send messages
    const sA: Socket = io(BASE, { transports: ['websocket'] }) as any;
    await new Promise<void>((res) => sA.once('connect', () => res()));
    const sockets: Socket[] = [sA];

    try {
      sA.emit('join-spectator', { gameId });
      const histA = await waitForEvent<any[]>(sA, 'spectator-history', DEFAULT_TIMEOUT);
      expect(Array.isArray(histA)).toBeTruthy();

      const messages = ['r1', 'r2', 'r3'];
      for (const m of messages) {
        const p = waitForEventMatching<any>(sA, 'spectator-chat', (p) => p?.message === m, DEFAULT_TIMEOUT);
        sA.emit('spectator-chat', { gameId, message: m, sender: 'A' });
        await p;
      }

      // disconnect A (simulate quick disconnect)
      sA.disconnect();
      // small settle to let server cleanup
      await new Promise((r) => setTimeout(r, 150));

      // reconnect as same spectator (new socket)
      const sA2: Socket = io(BASE, { transports: ['websocket'] }) as any;
      sockets.push(sA2);
      await new Promise<void>((res) => sA2.once('connect', () => res()));

      // join again and receive history
      sA2.emit('join-spectator', { gameId });
      const histAfter = await waitForEvent<any[]>(sA2, 'spectator-history', DEFAULT_TIMEOUT);
      expect(Array.isArray(histAfter)).toBeTruthy();
      // last N entries should match messages in order
      const last = histAfter.slice(-messages.length);
      const histMessages = last.map(e => e?.message);
      expect(histMessages).toEqual(messages);

      // ensure no immediate new spectator-chat events (duplicates) after history
      let gotChat = false;
      const dupHandler = () => { gotChat = true; };
      sA2.on('spectator-chat', dupHandler);
      await new Promise((r) => setTimeout(r, 250));
      sA2.off('spectator-chat', dupHandler);
      expect(gotChat).toBe(false);

      // sending a new message after reconnect should be broadcast normally
      const newMsg = 'after-reconnect';
      const recv = waitForEventMatching<any>(sA2, 'spectator-chat', p => p?.message === newMsg, DEFAULT_TIMEOUT);
      sA2.emit('spectator-chat', { gameId, message: newMsg, sender: 'A' });
      const received = await recv;
      expect(received.message).toBe(newMsg);

    } finally {
      for (const s of sockets) {
        try { s.disconnect(); } catch { /* ignore */ }
      }
      // small settle between tests
      await new Promise((r) => setTimeout(r, 100));
    }
  });
});

test.describe.serial('Guest mode - burst messages ordering', () => {
  test('multiple spectators send bursts -> all spectators see same order and non-decreasing timestamps', async ({ request }) => {
    // create game
    const createResp = await request.post(`${BASE}/api/games`, {
      data: { playerName: 'e2e-host', lobbyName: `e2e-burst-${Date.now()}-${Math.random()}`, isPrivate: false }
    });
    if (!createResp.ok()) {
      const body = await createResp.text();
      throw new Error(`game create failed: status=${createResp.status()}, body=${body}`);
    }
    const createBody = await createResp.json();
    const gameId = createBody?.game?.id ?? createBody?.id;
    expect(gameId).toBeTruthy();

    const numSpectators = 3;
    const msgsPerSpectator = 5;
    const totalExpected = numSpectators * msgsPerSpectator;

    // connect spectators
    const sockets: Socket[] = [];
    for (let i = 0; i < numSpectators; i++) {
      const s: Socket = io(BASE, { transports: ['websocket'] }) as any;
      sockets.push(s);
    }
    await Promise.all(sockets.map(s => new Promise<void>(res => s.once('connect', () => res()))));

    try {
      // join all and ensure empty history for each
      await Promise.all(sockets.map(async (s) => {
        s.emit('join-spectator', { gameId });
        const hist = await waitForEvent<any[]>(s, 'spectator-history', DEFAULT_TIMEOUT);
        expect(Array.isArray(hist)).toBeTruthy();
      }));

      // prepare collectors and attach listeners BEFORE sending bursts
      type Item = { sender: string; message: string; ts?: number };
      const received: Item[][] = Array.from({ length: numSpectators }, () => []);
      const parseTs = (p: any) => {
        const t = p?.timestamp ?? p?.createdAt ?? p?.time;
        if (!t) return undefined;
        const n = typeof t === 'number' ? t : Date.parse(String(t));
        return Number.isNaN(n) ? undefined : n;
      };

      sockets.forEach((s, idx) => {
        const handler = (p: any) => {
          if (p && typeof p.message === 'string') {
            received[idx].push({ sender: String(p.sender ?? ''), message: p.message, ts: parseTs(p) });
          }
        };
        s.on('spectator-chat', handler);
      });

      // perform bursts: emit quickly from each socket
      const sendPromises: Promise<void>[] = [];
      for (let i = 0; i < numSpectators; i++) {
        const senderId = `S${i + 1}`;
        for (let j = 0; j < msgsPerSpectator; j++) {
          // fire-and-forget but keep microtask separation
          sendPromises.push(Promise.resolve().then(() => sockets[i].emit('spectator-chat', { gameId, message: `${senderId}-${j}`, sender: senderId })));
        }
      }
      // ensure emits have been scheduled
      await Promise.all(sendPromises);

      // wait until each spectator has received totalExpected messages or timeout
      await Promise.all(received.map((_, idx) => new Promise<void>((resolve, reject) => {
        const start = Date.now();
        const interval = setInterval(() => {
          if (received[idx].length >= totalExpected) {
            clearInterval(interval);
            resolve();
          } else if (Date.now() - start > DEFAULT_TIMEOUT) {
            clearInterval(interval);
            reject(new Error(`timeout waiting for spectator ${idx} to receive ${totalExpected} messages (got ${received[idx].length})`));
          }
        }, 20);
      })));

      // build canonical sequence and assert all match
      const canonical = received[0].map(it => `${it.sender}|${it.message}`);
      for (let i = 1; i < received.length; i++) {
        const seq = received[i].map(it => `${it.sender}|${it.message}`);
        expect(seq).toEqual(canonical);
      }

      // assert timestamps are non-decreasing per spectator (if present)
      for (let i = 0; i < received.length; i++) {
        const tsList = received[i].map(it => it.ts).filter((t): t is number => typeof t === 'number');
        if (tsList.length === totalExpected) {
          for (let k = 1; k < tsList.length; k++) {
            expect(tsList[k]).toBeGreaterThanOrEqual(tsList[k - 1]);
          }
        } else {
          test.info().log(`spectator ${i} missing timestamps or not all messages have timestamps; skipped strict timestamp checks`);
        }
      }
    } finally {
      for (const s of sockets) {
        try { s.disconnect(); } catch { /* ignore */ }
      }
      // small settle to let server clean up
      await new Promise(r => setTimeout(r, 120));
    }
  });
});

test.describe.serial('Guest mode - guest name display and reload preservation', () => {
  test('join with name -> message shows name; reload (disconnect/reconnect) does not change history', async ({ request }) => {
    // create game
    const createResp = await request.post(`${BASE}/api/games`, {
      data: { playerName: 'e2e-host', lobbyName: `e2e-name-${Date.now()}-${Math.random()}`, isPrivate: false }
    });
    if (!createResp.ok()) {
      const body = await createResp.text();
      throw new Error(`game create failed: status=${createResp.status()}, body=${body}`);
    }
    const createBody = await createResp.json();
    const gameId = createBody?.game?.id ?? createBody?.id;
    expect(gameId).toBeTruthy();

    // helper to wait for a spectator-history containing an entry that matches predicate
    function waitForHistoryMatch(socket: Socket, predicate: (item: any) => boolean, timeout = DEFAULT_TIMEOUT): Promise<any[]> {
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          socket.off('spectator-history', handler);
          reject(new Error('timeout waiting for spectator-history matching predicate'));
        }, timeout);
        const handler = (hist: any[]) => {
          try {
            if (Array.isArray(hist) && hist.some(predicate)) {
              clearTimeout(timer);
              socket.off('spectator-history', handler);
              resolve(hist);
            }
          } catch (e) { /* ignore */ }
        };
        socket.on('spectator-history', handler);
      });
    }

    // helper to wait for a chat matching payload
    function waitForChatMatch(socket: Socket, predicate: (p: any) => boolean, timeout = DEFAULT_TIMEOUT): Promise<any> {
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          socket.off('spectator-chat', handler);
          reject(new Error('timeout waiting for spectator-chat matching predicate'));
        }, timeout);
        const handler = (p: any) => {
          try {
            if (predicate(p)) {
              clearTimeout(timer);
              socket.off('spectator-chat', handler);
              resolve(p);
            }
          } catch (e) {}
        };
        socket.on('spectator-chat', handler);
      });
    }

    const nameA = `GuestAlice-${Math.floor(Math.random()*1000)}`;
    const msg = 'visible-name-message';

    const sA: Socket = io(BASE, { transports: ['websocket'] }) as any;
    await new Promise<void>((res) => sA.once('connect', () => res()));
    const sockets: Socket[] = [sA];

    try {
      // A joins
      sA.emit('join-spectator', { gameId });
      const histA0 = await waitForEvent<any[]>(sA, 'spectator-history', DEFAULT_TIMEOUT);
      expect(Array.isArray(histA0)).toBeTruthy();

      // A sends a message with sender = nameA
      const waitA = waitForChatMatch(sA, p => p?.message === msg && String(p?.sender) === nameA, DEFAULT_TIMEOUT);
      sA.emit('spectator-chat', { gameId, message: msg, sender: nameA });
      await waitA;

      // B (new spectator) joins and should see the message with same sender name
      const sB: Socket = io(BASE, { transports: ['websocket'] }) as any;
      sockets.push(sB);
      await new Promise<void>((res) => sB.once('connect', () => res()));
      sB.emit('join-spectator', { gameId });
      const histB = await waitForHistoryMatch(sB, (item) => item?.message === msg && String(item?.sender) === nameA, DEFAULT_TIMEOUT);
      expect(Array.isArray(histB)).toBeTruthy();

      // Now simulate reload: disconnect A and reconnect (simulate same user reloading)
      sA.disconnect();
      await new Promise((r) => setTimeout(r, 150));
      const sA2: Socket = io(BASE, { transports: ['websocket'] }) as any;
      sockets.push(sA2);
      await new Promise<void>((res) => sA2.once('connect', () => res()));
      sA2.emit('join-spectator', { gameId });
      const histAfter = await waitForHistoryMatch(sA2, (item) => item?.message === msg && String(item?.sender) === nameA, DEFAULT_TIMEOUT);

      // Ensure the history still contains the message and the matching entry's sender is unchanged
      const matched = histAfter.find((it: any) => it?.message === msg);
      expect(matched).toBeTruthy();
      expect(String(matched.sender)).toBe(nameA);

    } finally {
      for (const s of sockets) {
        try { s.disconnect(); } catch { /* ignore */ }
      }
      // small settle
      await new Promise((r) => setTimeout(r, 120));
    }
  });
});

test.describe.serial('Guest mode - duplicate join protection', () => {
  test('same spectator emitting join-spectator twice must not cause duplicate history or duplicate listeners', async ({ request }) => {
    // create game
    const createResp = await request.post(`${BASE}/api/games`, {
      data: { playerName: 'e2e-host', lobbyName: `e2e-dupjoin-${Date.now()}`, isPrivate: false }
    });
    if (!createResp.ok()) {
      const body = await createResp.text();
      throw new Error(`game create failed: status=${createResp.status()}, body=${body}`);
    }
    const createBody = await createResp.json();
    const gameId = createBody?.game?.id ?? createBody?.id;
    expect(gameId).toBeTruthy();

    // connect two sockets (A is the one that will emit duplicate joins)
    const sA: Socket = io(BASE, { transports: ['websocket'] }) as any;
    const sB: Socket = io(BASE, { transports: ['websocket'] }) as any;
    await Promise.all([
      new Promise<void>((res) => sA.once('connect', () => res())),
      new Promise<void>((res) => sB.once('connect', () => res()))
    ]);

    const sockets: Socket[] = [sA, sB];
    try {
      // count spectator-history events delivered to sA
      let historyCount = 0;
      const histHandler = () => { historyCount++; };
      sA.on('spectator-history', histHandler);

      // first join -> should receive one history
      sA.emit('join-spectator', { gameId });
      await waitForEvent<any[]>(sA, 'spectator-history', DEFAULT_TIMEOUT);

      // simulate duplicate join immediately
      sA.emit('join-spectator', { gameId });

      // short wait to ensure no second history event is emitted
      await new Promise((r) => setTimeout(r, 300));
      expect(historyCount).toBe(1);

      // ensure duplicate broadcast listeners were not installed: sA should receive a single copy of chat from sB
      let chatCount = 0;
      const chatHandler = (p: any) => {
        if (p && p.message === 'ping-from-b') chatCount++;
      };
      sA.on('spectator-chat', chatHandler);

      // have sB join and send a message
      sB.emit('join-spectator', { gameId });
      await waitForEvent<any[]>(sB, 'spectator-history', DEFAULT_TIMEOUT);

      sB.emit('spectator-chat', { gameId, message: 'ping-from-b', sender: 'B' });

      // wait briefly to collect chat events
      await new Promise((r) => setTimeout(r, 300));
      expect(chatCount).toBe(1);

      // cleanup handlers
      sA.off('spectator-history', histHandler);
      sA.off('spectator-chat', chatHandler);
    } finally {
      for (const s of sockets) {
        try { s.disconnect(); } catch { /* ignore */ }
      }
      // small settle
      await new Promise((r) => setTimeout(r, 120));
    }
  });
});

test.describe.serial('Guest mode - malformed payloads and invalid gameId handling', () => {
  test('malformed spectator-chat and join with invalid gameId should be handled gracefully', async ({ request }) => {
    // create a valid game for control
    const createResp = await request.post(`${BASE}/api/games`, {
      data: { playerName: 'e2e-host', lobbyName: `e2e-invalid-${Date.now()}`, isPrivate: false }
    });
    if (!createResp.ok()) {
      const body = await createResp.text();
      throw new Error(`game create failed: status=${createResp.status()}, body=${body}`);
    }
    const createBody = await createResp.json();
    const goodGameId = createBody?.game?.id ?? createBody?.id;
    expect(goodGameId).toBeTruthy();

    const s: Socket = io(BASE, { transports: ['websocket'] }) as any;
    await new Promise<void>((res) => s.once('connect', () => res()));

    try {
      // 1) malformed spectator-chat payloads -> should not cause broadcasts or crash
      let chatReceived = 0;
      const chatHandler = (p: any) => {
        if (p && typeof p.message === 'string') chatReceived++;
      };
      s.on('spectator-chat', chatHandler);
      // missing gameId
      s.emit('spectator-chat', { message: '' });
      // empty message with valid gameId
      s.emit('spectator-chat', { gameId: goodGameId, message: '' });
      // overly long message
      s.emit('spectator-chat', { gameId: goodGameId, message: 'x'.repeat(200000), sender: 'S' });
      // wrong type gameId
      s.emit('spectator-chat', { gameId: 12345 as any, message: 'bad-type', sender: 'S' });

      // short wait to observe any (unexpected) broadcasts
      await new Promise((r) => setTimeout(r, 300));
      // Expect no broadcast of these malformed messages (0) — if your server tolerates some, adjust accordingly
      expect(chatReceived).toBe(0);
      s.off('spectator-chat', chatHandler);

      // 2) join-spectator with invalid/nonexistent gameId -> should not receive spectator-history or join room
      const invalidGameId = 'non-existent-game-xyz';
      let gotHistory = false;
      const histHandler = () => { gotHistory = true; };
      s.on('spectator-history', histHandler);

      // optionally capture explicit error event
      let gotError: any = undefined;
      const errHandler = (e: any) => { gotError = e; };
      s.on('error', errHandler);

      s.emit('join-spectator', { gameId: invalidGameId });

      // short wait to ensure no history is sent
      await new Promise((r) => setTimeout(r, 300));
      expect(gotHistory).toBe(false);

      // if server emits an error for invalid join, it's acceptable — assert shape if present
      if (gotError) {
        expect(typeof gotError).toBe('object');
        expect(gotError.message ?? gotError?.msg ?? typeof gotError).toBeDefined();
      }

      s.off('spectator-history', histHandler);
      s.off('error', errHandler);
    } finally {
      try { s.disconnect(); } catch { /* ignore */ }
    }
  });
});


test.describe.serial('Guest mode - concurrent spectator joins (race condition)', () => {
  test('A,B,C joining nearly simultaneously each receive exactly one spectator-history and are not blocked', async ({ request }) => {
    // create game
    const createResp = await request.post(`${BASE}/api/games`, {
      data: { playerName: 'e2e-host', lobbyName: `e2e-concurrent-join-${Date.now()}-${Math.random()}`, isPrivate: false }
    });
    if (!createResp.ok()) {
      const body = await createResp.text();
      throw new Error(`game create failed: status=${createResp.status()}, body=${body}`);
    }
    const createBody = await createResp.json();
    const gameId = createBody?.game?.id ?? createBody?.id;
    expect(gameId).toBeTruthy();

    // open three sockets
    const sA: Socket = io(BASE, { transports: ['websocket'] }) as any;
    const sB: Socket = io(BASE, { transports: ['websocket'] }) as any;
    const sC: Socket = io(BASE, { transports: ['websocket'] }) as any;
    await Promise.all([
      new Promise<void>(res => sA.once('connect', () => res())),
      new Promise<void>(res => sB.once('connect', () => res())),
      new Promise<void>(res => sC.once('connect', () => res()))
    ]);

    const sockets: Socket[] = [sA, sB, sC];
    try {
      // attach history counters and capture last history payload
      let histCountA = 0, histCountB = 0, histCountC = 0;
      let histA: any[]|undefined, histB: any[]|undefined, histC: any[]|undefined;
      const hA = (h: any[]) => { histCountA++; histA = h; };
      const hB = (h: any[]) => { histCountB++; histB = h; };
      const hC = (h: any[]) => { histCountC++; histC = h; };
      sA.on('spectator-history', hA);
      sB.on('spectator-history', hB);
      sC.on('spectator-history', hC);

      // emit join-spectator nearly simultaneously (microtask scheduling)
      await Promise.all([
        Promise.resolve().then(() => sA.emit('join-spectator', { gameId })),
        Promise.resolve().then(() => sB.emit('join-spectator', { gameId })),
        Promise.resolve().then(() => sC.emit('join-spectator', { gameId }))
      ]);

      // wait for each to receive their first spectator-history (fail if not received)
      await Promise.all([
        waitForEvent<any[]>(sA, 'spectator-history', DEFAULT_TIMEOUT),
        waitForEvent<any[]>(sB, 'spectator-history', DEFAULT_TIMEOUT),
        waitForEvent<any[]>(sC, 'spectator-history', DEFAULT_TIMEOUT)
      ]);

      // short settle to detect any duplicate history events
      await new Promise(r => setTimeout(r, 300));

      // assertions: each socket must have received exactly one history event
      expect(histCountA).toBe(1);
      expect(histCountB).toBe(1);
      expect(histCountC).toBe(1);

      // optional content assertions: histories should be arrays
      expect(Array.isArray(histA)).toBeTruthy();
      expect(Array.isArray(histB)).toBeTruthy();
      expect(Array.isArray(histC)).toBeTruthy();

      // verify room join succeeded for all: have sA send a chat and ensure B and C each receive it exactly once
      let recvB = 0, recvC = 0;
      const cB = (p: any) => { if (p && typeof p.message === 'string') recvB++; };
      const cC = (p: any) => { if (p && typeof p.message === 'string') recvC++; };
      sB.on('spectator-chat', cB);
      sC.on('spectator-chat', cC);

      const ping = { gameId, message: 'join-race-ping', sender: 'A' };
      sA.emit('spectator-chat', ping);

      // wait for other sockets to observe the chat
      await Promise.all([
        waitForEvent<any>(sB, 'spectator-chat', DEFAULT_TIMEOUT),
        waitForEvent<any>(sC, 'spectator-chat', DEFAULT_TIMEOUT)
      ]);

      // short settle to detect duplicates
      await new Promise(r => setTimeout(r, 250));
      expect(recvB).toBe(1);
      expect(recvC).toBe(1);

      // cleanup listeners
      sA.off('spectator-history', hA);
      sB.off('spectator-history', hB);
      sC.off('spectator-history', hC);
      sB.off('spectator-chat', cB);
      sC.off('spectator-chat', cC);
    } finally {
      for (const s of sockets) {
        try { s.disconnect(); } catch { /* ignore */ }
      }
      // small settle
      await new Promise(r => setTimeout(r, 120));
    }
  });
});

test.describe.serial('Guest mode - disconnect resilience', () => {
  test('disconnect by one spectator does not crash server and other spectators continue chatting', async ({ request }) => {
    // 1) create a game
    const createResp = await request.post(`${BASE}/api/games`, {
      data: { playerName: 'e2e-host', lobbyName: `e2e-disconnect-${Date.now()}`, isPrivate: false }
    });
    if (!createResp.ok()) {
      const body = await createResp.text();
      throw new Error(`game create failed: status=${createResp.status()}, body=${body}`);
    }
    const createBody = await createResp.json();
    const gameId = createBody?.game?.id ?? createBody?.id;
    expect(gameId).toBeTruthy();

    // 2) connect three spectators
    const sA: Socket = io(BASE, { transports: ['websocket'] }) as any;
    const sB: Socket = io(BASE, { transports: ['websocket'] }) as any;
    const sC: Socket = io(BASE, { transports: ['websocket'] }) as any;
    await Promise.all([
      new Promise<void>(res => sA.once('connect', () => res())),
      new Promise<void>(res => sB.once('connect', () => res())),
      new Promise<void>(res => sC.once('connect', () => res()))
    ]);

    const sockets: Socket[] = [sA, sB, sC];
    try {
      // 3) all join and receive initial history
      sA.emit('join-spectator', { gameId });
      sB.emit('join-spectator', { gameId });
      sC.emit('join-spectator', { gameId });
      await Promise.all([
        waitForEvent<any[]>(sA, 'spectator-history', DEFAULT_TIMEOUT),
        waitForEvent<any[]>(sB, 'spectator-history', DEFAULT_TIMEOUT),
        waitForEvent<any[]>(sC, 'spectator-history', DEFAULT_TIMEOUT)
      ]);

      // 4) disconnect sA (simulate network/reload)
      sA.disconnect();
      // allow server to cleanup
      await new Promise((r) => setTimeout(r, 150));

      // 5) verify server still responsive via a simple request
      const listResp = await request.get(`${BASE}/api/games`);
      expect(listResp.ok()).toBeTruthy();

      // 6) sB sends a chat and sC must receive it exactly once
      let recvCount = 0;
      const handler = (p: any) => { if (p && p.message === 'ping-after-disconnect') recvCount++; };
      sC.on('spectator-chat', handler);

      sB.emit('spectator-chat', { gameId, message: 'ping-after-disconnect', sender: 'B' });
      // wait for at least one delivery
      await waitForEvent<any>(sC, 'spectator-chat', DEFAULT_TIMEOUT);

      // short settle to detect duplicates
      await new Promise((r) => setTimeout(r, 300));
      expect(recvCount).toBe(1);

      sC.off('spectator-chat', handler);
    } finally {
      // cleanup any remaining sockets
      for (const s of sockets) {
        try { s.disconnect(); } catch { /* ignore */ }
      }
      // small settle
      await new Promise((r) => setTimeout(r, 120));
    }
  });
});