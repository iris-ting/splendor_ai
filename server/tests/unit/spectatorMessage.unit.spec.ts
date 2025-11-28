import { describe, it, expect, beforeEach } from 'vitest';
import { GameService } from '../../src/services/gameService';

describe('GameService - spectator message history (unit)', () => {
  let svc: GameService;

  beforeEach(() => {
    svc = new GameService();
  });

  it('returns empty history when none set', async () => {
    const created = await svc.createGame({ playerName: 'H', lobbyName: 'g-none', isPrivate: false, userId: undefined } as any);
    expect(svc.getSpectatorMessages(created.game.id)).toEqual([]);
  });

  it('stores messages in order and exposes full history', async () => {
    const created = await svc.createGame({ playerName: 'H', lobbyName: 'g-store', isPrivate: false, userId: undefined } as any);
    const id = created.game.id;
    svc.setSpectatorMessage(id, 'first', 'A');
    svc.setSpectatorMessage(id, 'second', 'B');
    const hist = svc.getSpectatorMessages(id);
    expect(hist.length).toBe(2);
    expect(hist[0].message).toBe('first');
    expect(hist[1].message).toBe('second');
    expect(hist[0].sender).toBe('A');
  });

  it('overwrites by appending (new message does not remove old)', async () => {
    const created = await svc.createGame({ playerName: 'H', lobbyName: 'g-ov', isPrivate: false, userId: undefined } as any);
    const id = created.game.id;
    svc.setSpectatorMessage(id, 'one', 'X');
    svc.setSpectatorMessage(id, 'two', 'X');
    expect(svc.getSpectatorMessages(id).map(m => m.message)).toEqual(['one', 'two']);
    // legacy getSpectatorMessage still returns last message string
    expect(svc.getSpectatorMessage(id)).toBe('two');
  });

  it('messages are isolated per game', async () => {
    const a = await svc.createGame({ playerName: 'A', lobbyName: 'ga', isPrivate: false, userId: undefined } as any);
    const b = await svc.createGame({ playerName: 'B', lobbyName: 'gb', isPrivate: false, userId: undefined } as any);
    svc.setSpectatorMessage(a.game.id, 'msg-a', 'A');
    svc.setSpectatorMessage(b.game.id, 'msg-b', 'B');
    expect(svc.getSpectatorMessages(a.game.id).map(m => m.message)).toEqual(['msg-a']);
    expect(svc.getSpectatorMessages(b.game.id).map(m => m.message)).toEqual(['msg-b']);
  });

  it('clears history when game ends', async () => {
    const created = await svc.createGame({ playerName: 'H', lobbyName: 'g-clear', isPrivate: false, userId: undefined } as any);
    const id = created.game.id;
    const hostId = created.playerId;
    svc.setSpectatorMessage(id, 'bye', 'S');
    expect(svc.getSpectatorMessages(id).length).toBeGreaterThan(0);
    await svc.endGame(id, hostId);
    expect(svc.getSpectatorMessages(id)).toEqual([]);
  });
});