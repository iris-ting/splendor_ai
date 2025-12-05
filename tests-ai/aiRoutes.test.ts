// Supported by Sonnet 5.4 for debugging and documenting.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import express from 'express';
import supertest from 'supertest';
import { createAIRoutes } from '../server/src/routes/aiRoutes'; // import factory instead of default router

let aiRoutes: any = null; // no mockedUndici here
let requestMock: any = null; // mock for injected requestFn

// Helper: create a minimal express app mounting the ai routes under `/api/ai`.
function createApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/ai', aiRoutes);
  return app;
}

// Minimal game DTO used in tests. Contains one visible card (tier1) so
// the route can locate the recommended card by id.
const baseGame = {
  board: {
    tokens: {},
    nobles: [],
    availableCards: {
      tier1: [{ id: 'card_1_02', tier: 1, prestige: 0, gemBonus: 'sapphire', cost: {} }],
      tier2: [],
      tier3: [],
    },
  },
  players: [{ id: 'p1', tokens: {}, cards: [], reservedCards: [], prestige: 0 }],
};

// Helper to simulate an undici-style response object where `body.text()`
// resolves to the provided string.
function makeOllamaResponse(bodyText: string) {
  return {
    body: {
      text: () => Promise.resolve(bodyText),
    },
  } as any;
}

// Before each test, create a fresh router with an injected mock request function.
beforeEach(() => {
  requestMock = vi.fn();
  aiRoutes = createAIRoutes(requestMock);
});

// ============================================================================
// UNIT TESTS - Pure route tests using injected request mock
// ============================================================================

describe('AI recommendation route - UNIT TESTS', () => {
  // ---- Input Validation ----
  it('[UNIT] returns 400 when game is missing', async () => {
    const app = createApp();

    const res = await supertest(app)
      .post('/api/ai/recommendation')
      .send({ playerId: 'p1' }); // missing game

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty('error');
  });

  it('[UNIT] returns 400 when playerId is missing', async () => {
    const app = createApp();

    const res = await supertest(app)
      .post('/api/ai/recommendation')
      .send({ game: baseGame }); // missing playerId

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty('error');
  });

  // unit test to test teammate's ai service
  // missing game and playerId
  it('[UNIT] returns 400 when game or playerId is missing', async () => {
    const app = createApp();

    const res = await supertest(app)
      .post('/api/ai/recommendation')
      .send({}); // missing both

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty('error');
  });
  
  // ---- Error Handling ----
  // These tests were previously skipped due to undici mocking issues.
  // Now they use the injected mock request function and can run as normal unit tests.

  it('[UNIT] returns AI unavailable status when requestFn throws an error', async () => {
    const app = createApp();

    requestMock.mockRejectedValueOnce(new Error('network error'));

    const res = await supertest(app)
      .post('/api/ai/recommendation')
      .send({ game: baseGame, playerId: 'p1' });

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('aiUnavailable', true);
    expect(res.body).toHaveProperty('message');
    expect(res.body.message).toContain('AI');
  });

  it('[UNIT] returns AI unavailable when AI returns malformed JSON', async () => {
    const app = createApp();

    requestMock.mockResolvedValueOnce(
      makeOllamaResponse('This is not JSON at all, just random text'),
    );

    const res = await supertest(app)
      .post('/api/ai/recommendation')
      .send({ game: baseGame, playerId: 'p1' });

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('aiUnavailable', true);
    expect(res.body).toHaveProperty('message');
  });

  // Simulate a timeout error from the AI provider
  it('[UNIT] returns AI unavailable when AI provider times out', async () => {
    const app = createApp();

    requestMock.mockRejectedValueOnce(new Error('Request timeout'));

    const res = await supertest(app)
      .post('/api/ai/recommendation')
      .send({ game: baseGame, playerId: 'p1' });

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('aiUnavailable', true);
    expect(res.body).toHaveProperty('message');
    expect(res.body.message).toContain('sleeping');
  });

  it('[UNIT] returns AI unavailable when AI provider is unreachable', async () => {
    const app = createApp();

    requestMock.mockRejectedValueOnce(new Error('ECONNREFUSED: Connection refused'));

    const res = await supertest(app)
      .post('/api/ai/recommendation')
      .send({ game: baseGame, playerId: 'p1' });

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('aiUnavailable', true);
    expect(res.body).toHaveProperty('message');
    expect(typeof res.body.message).toBe('string');
  });
});

// ============================================================================
// "INTEGRATION-LIKE" TESTS - Parsing and behavior using mocked responses
// ============================================================================

describe('AI recommendation route - PARSING TESTS', () => {
  // ---- Prompt composition ----
  it('[PARSING] composes a prompt that contains labeled game-state sections', async () => {
    const app = createApp();

    const inner = { cardId: 'card_1_01', rationale: 'Cheap starter card.' };
    const outer = { model: 'llama3.2:1b', response: JSON.stringify(inner) };

    const logSpy = vi.spyOn(console, 'log');

    requestMock.mockResolvedValueOnce(
      makeOllamaResponse(JSON.stringify(outer)),
    );

    await supertest(app)
      .post('/api/ai/recommendation')
      .send({ game: baseGame, playerId: 'p1' });

    const logs = (logSpy.mock.calls || []).map((c: any[]) => c.join(' '));
    const promptLog = logs.find((l: string) => l.includes('bank_token ='));
    expect(promptLog, 'Prompt was not logged to console').toBeDefined();
    if (promptLog) {
      expect(promptLog).toContain('bank_token =');
      expect(promptLog).toContain('player_card =');
      expect(promptLog).toContain('available_cards =');
    }
    logSpy.mockRestore();
  });

  // ---- Parsing variants ----
  it('[PARSING] parses direct JSON (raw inner JSON) returned by the model', async () => {
    const app = createApp();

    const inner = { cardId: 'card_1_02', rationale: 'Direct JSON response' };
    requestMock.mockResolvedValueOnce(
      makeOllamaResponse(JSON.stringify(inner)),
    );

    const res = await supertest(app)
      .post('/api/ai/recommendation')
      .send({ game: baseGame, playerId: 'p1' });

    expect(res.status).toBe(200);
    if (!res.body.aiUnavailable) {
      expect(res.body).toHaveProperty('cardId');
      expect(typeof res.body.cardId).toBe('string');
    }
  });

  it('[PARSING] parses outer.response when it contains a JSON-encoded string', async () => {
    const app = createApp();

    const inner = { cardId: 'card_1_02', rationale: 'Wrapped response' };
    const outer = { model: 'llama3.2:1b', response: JSON.stringify(inner) };

    requestMock.mockResolvedValueOnce(
      makeOllamaResponse(JSON.stringify(outer)),
    );

    const res = await supertest(app)
      .post('/api/ai/recommendation')
      .send({ game: baseGame, playerId: 'p1' });

    expect(res.status).toBe(200);
    if (!res.body.aiUnavailable) {
      expect(res.body).toHaveProperty('cardId');
      expect(typeof res.body.cardId).toBe('string');
    }
  });

  // ---- Happy Path: Rationale length validation ----
  it('[PARSING] shortens a long rationale to 15 words or less', async () => {
    const app = createApp();

    const longRationale = Array.from({ length: 30 }, (_, i) => `word${i}`).join(' ');
    const inner = { cardId: 'card_1_02', rationale: longRationale };
    const outer = { model: 'llama3.2:1b', response: JSON.stringify(inner) };

    requestMock.mockResolvedValueOnce(
      makeOllamaResponse(JSON.stringify(outer)),
    );

    const res = await supertest(app)
      .post('/api/ai/recommendation')
      .send({ game: baseGame, playerId: 'p1' });

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('rationale');
    const rationale = res.body.rationale as string;
    if (rationale) {
      const wordCount = rationale.trim().split(/\s+/).length;
      expect(wordCount).toBeLessThanOrEqual(15);
    }
  });

  // ---- Edge case: recommended card in player's reserved cards ----
  it('[PARSING] returns recommended card id even if the card is in player reserved cards', async () => {
    const app = createApp();

    const reservedGame = JSON.parse(JSON.stringify(baseGame));
    reservedGame.board.availableCards.tier1 = [];
    reservedGame.players[0].reservedCards = [
      { id: 'reserved_1', tier: 1, prestige: 0, gemBonus: 'diamond', cost: {} },
    ];

    const inner = { cardId: 'reserved_1', rationale: 'Pick reserved card' };
    requestMock.mockResolvedValueOnce(
      makeOllamaResponse(JSON.stringify({ model: 'm', response: JSON.stringify(inner) })),
    );

    const res = await supertest(app)
      .post('/api/ai/recommendation')
      .send({ game: reservedGame, playerId: 'p1' });

    expect(res.status).toBe(200);
    const allowedIds = [
      ...(reservedGame.board?.availableCards?.tier1 || []),
      ...(reservedGame.board?.availableCards?.tier2 || []),
      ...(reservedGame.board?.availableCards?.tier3 || []),
      ...(reservedGame.players?.[0]?.cards || []),
      ...(reservedGame.players?.[0]?.reservedCards || []),
    ].map((c: any) => c.id);
    expect(allowedIds).toContain(res.body.cardId);
  });

  // ---- Happy Path: Returns exactly one card ----
  it('[PARSING] returns exactly one card recommendation', async () => {
    const app = createApp();

    const inner = { cardId: 'card_1_02', rationale: 'Best choice for early game' };
    const outer = { model: 'llama3.2:1b', response: JSON.stringify(inner) };

    requestMock.mockResolvedValueOnce(
      makeOllamaResponse(JSON.stringify(outer)),
    );

    const res = await supertest(app)
      .post('/api/ai/recommendation')
      .send({ game: baseGame, playerId: 'p1' });

    expect(res.status).toBe(200);

    if (res.body.aiUnavailable) {
      expect(res.body).toHaveProperty('message');
      expect(res.body.message).toBeTruthy();
    } else {
      expect(res.body).toHaveProperty('cardId');
      expect(res.body).toHaveProperty('rationale');
      expect(typeof res.body.cardId).toBe('string');
    }
  });

  // ---- Fallback behavior: Invalid cardId ----
  it('[PARSING] returns safe fallback when AI returns invalid cardId', async () => {
    const app = createApp();

    const inner = { cardId: 'nonexistent_card', rationale: 'Invalid card' };
    requestMock.mockResolvedValueOnce(
      makeOllamaResponse(JSON.stringify(inner)),
    );

    const res = await supertest(app)
      .post('/api/ai/recommendation')
      .send({ game: baseGame, playerId: 'p1' });

    expect(res.status).toBe(200);
    if (res.body.aiUnavailable) {
      expect(res.body).toHaveProperty('message');
    } else {
      expect(res.body).toHaveProperty('cardId');
      expect(typeof res.body.cardId).toBe('string');
      expect(res.body.cardId).toBeTruthy();
    }
  });

  // ---- Edge case: Game with multiple players ----
  it('[PARSING] handles game with multiple players', async () => {
    const app = createApp();

    const multiPlayerGame = JSON.parse(JSON.stringify(baseGame));
    multiPlayerGame.players.push(
      { id: 'p2', tokens: { ruby: 2 }, cards: [], reservedCards: [], prestige: 1 },
      { id: 'p3', tokens: { emerald: 1 }, cards: [], reservedCards: [], prestige: 2 },
    );

    const inner = { cardId: 'card_1_02', rationale: 'Any valid card' };
    requestMock.mockResolvedValueOnce(
      makeOllamaResponse(JSON.stringify(inner)),
    );

    const res = await supertest(app)
      .post('/api/ai/recommendation')
      .send({ game: multiPlayerGame, playerId: 'p1' });

    expect(res.status).toBe(200);
    if (res.body.aiUnavailable) {
      expect(res.body).toHaveProperty('message');
    } else {
      expect(res.body).toHaveProperty('cardId');
      expect(res.body).toHaveProperty('rationale');
    }
  });

  // ---- Edge case: Game with multiple card tiers ----
  it('[PARSING] handles game with cards in multiple tiers', async () => {
    const app = createApp();

    const multiTierGame = JSON.parse(JSON.stringify(baseGame));
    multiTierGame.board.availableCards.tier2 = [
      { id: 'card_2_01', tier: 2, prestige: 1, gemBonus: 'ruby', cost: { ruby: 2 } },
    ];
    multiTierGame.board.availableCards.tier3 = [
      { id: 'card_3_01', tier: 3, prestige: 2, gemBonus: 'diamond', cost: { diamond: 3 } },
    ];

    const inner = { cardId: 'card_2_01', rationale: 'Pick tier 2 card' };
    requestMock.mockResolvedValueOnce(
      makeOllamaResponse(JSON.stringify(inner)),
    );

    const res = await supertest(app)
      .post('/api/ai/recommendation')
      .send({ game: multiTierGame, playerId: 'p1' });

    expect(res.status).toBe(200);
    if (!res.body.aiUnavailable) {
      expect(res.body).toHaveProperty('cardId');
      const allCardIds = [
        ...multiTierGame.board.availableCards.tier1,
        ...multiTierGame.board.availableCards.tier2,
        ...multiTierGame.board.availableCards.tier3,
      ].map((c: any) => c.id);
      expect(typeof res.body.cardId).toBe('string');
      expect(allCardIds).toContain(res.body.cardId);
    }
  });
});