import { AddressInfo } from 'net';
import { io as createClient, Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppServer } from '../server';
import type { RoomStatePayload } from '../src/server/roomManager';
import type { GameSnapshot } from '../src/game/types';

function waitForEvent<T>(socket: Socket, event: string, predicate?: (data: T) => boolean): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`Timeout waiting for ${event}`));
    }, 6000);

    const handler = (data: T) => {
      if (!predicate || predicate(data)) {
        clearTimeout(timer);
        socket.off(event, handler);
        resolve(data);
      }
    };
    socket.on(event, handler);
  });
}

describe('ROM MIX v2.0 - Low-Latency Multiplayer, GENRE FUSION & Bug Regression', () => {
  let serverUrl = '';
  let closeServer: () => Promise<void>;

  beforeAll(async () => {
    const srv = await createAppServer(0);
    await new Promise<void>((resolve) => {
      srv.httpServer.listen(0, '127.0.0.1', () => {
        const addr = srv.httpServer.address() as AddressInfo;
        serverUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
    closeServer = () =>
      new Promise((resolve) => {
        srv.io.close();
        srv.httpServer.close(() => resolve());
      });
  });

  afterAll(async () => {
    await closeServer();
  });

  it('honors arbitrary non-SHOOTER ROM choices (regression fix), syncs GAME_SELECT, 50Hz snapshots, and reconnects', async () => {
    const c1 = createClient(serverUrl, { transports: ['websocket'] });
    const c2 = createClient(serverUrl, { transports: ['websocket'] });

    await Promise.all([
      waitForEvent(c1, 'connect'),
      waitForEvent(c2, 'connect'),
    ]);

    const joined1P = waitForEvent<{ roomCode: string; slot: 0 | 1; token: string }>(c1, 'room:joined');
    c1.emit('room:create', { name: 'HOST', gameRomId: 'GAME_002', gameSelectMode: 'HOST' });
    const joined1 = await joined1P;
    expect(joined1.roomCode).toMatch(/^\d{6}$/);

    const joined2P = waitForEvent<{ roomCode: string; slot: 0 | 1; token: string }>(c2, 'room:joined');
    c2.emit('room:join', { roomCode: joined1.roomCode, name: 'GUEST' });
    const joined2 = await joined2P;
    expect(joined2.slot).toBe(1);

    const readyStateP = waitForEvent<RoomStatePayload>(
      c1,
      'room:state',
      (s) => Boolean(s.participants[1]?.ready)
    );
    c2.emit('room:ready', { ready: true });
    await readyStateP;

    // Host starts -> GAME_SELECT phase
    const gameSel1 = waitForEvent<RoomStatePayload>(c1, 'room:state', (s) => s.phase === 'GAME_SELECT');
    const gameSel2 = waitForEvent<RoomStatePayload>(c2, 'room:state', (s) => s.phase === 'GAME_SELECT');
    c1.emit('room:start_match');
    await Promise.all([gameSel1, gameSel2]);

    // Host selects SKI (GAME_002) and locks -> ROM_SELECT
    const selectP1 = waitForEvent<RoomStatePayload>(c1, 'room:state', (s) => s.phase === 'ROM_SELECT');
    const selectP2 = waitForEvent<RoomStatePayload>(c2, 'room:state', (s) => s.phase === 'ROM_SELECT');
    c1.emit('game:select', { gameRomId: 'GAME_002', lock: true });
    const [sel1, sel2] = await Promise.all([selectP1, selectP2]);
    expect(sel1.gameRomId).toBe('GAME_002');
    expect(sel2.gameRomId).toBe('GAME_002');

    // P1 chooses ROM_005 (REFLECT), NOT ROM_001 (SHOOTER) -> P2 must NOT see P1's ROM yet!
    const hiddenCheckP2 = waitForEvent<RoomStatePayload>(
      c2,
      'room:state',
      (s) => s.participants[0]?.romLocked === true
    );
    c1.emit('rom:select', { romId: 'ROM_005', lock: true });
    const p2ViewWhileHidden = await hiddenCheckP2;
    expect(p2ViewWhileHidden.participants[0]?.selectedRom).toBeNull();

    // P2 chooses ROM_008 (GRAVITY), NOT ROM_001 -> FUSION reveals ROM_005 & ROM_008 to both clients!
    const fusionP1 = waitForEvent<RoomStatePayload>(c1, 'room:state', (s) => s.phase === 'FUSION');
    const fusionP2 = waitForEvent<RoomStatePayload>(c2, 'room:state', (s) => s.phase === 'FUSION');
    c2.emit('rom:select', { romId: 'ROM_008', lock: true });
    const [f1, f2] = await Promise.all([fusionP1, fusionP2]);
    expect(f1.participants[0]?.selectedRom).toBe('ROM_005');
    expect(f1.participants[1]?.selectedRom).toBe('ROM_008');
    expect(f2.participants[0]?.selectedRom).toBe('ROM_005');
    expect(f2.participants[1]?.selectedRom).toBe('ROM_008');

    // Wait for COUNTDOWN -> first rules-bearing 50Hz snapshots start arriving on both clients
    const [snap1, snap2] = await Promise.all([
      waitForEvent<{ snapshot: GameSnapshot; rulesVersion: number }>(c1, 'battle:snapshot', (p) => Boolean(p.snapshot.rules)),
      waitForEvent<{ snapshot: GameSnapshot; rulesVersion: number }>(c2, 'battle:snapshot', (p) => Boolean(p.snapshot.rules)),
    ]);
    expect(snap1.snapshot.gameRomId).toBe('GAME_002');
    expect(snap1.snapshot.rules!.canonicalPair).toEqual(['ROM_005', 'ROM_008']);
    expect(snap2.snapshot.rules!.canonicalPair).toEqual(['ROM_005', 'ROM_008']);
    expect(snap1.snapshot.rules!.reflectCount).toBe(3);
    expect(snap1.snapshot.rules!.allowGravityFlip).toBe(true);

    // Measure RTT ping on local WebSocket (must be well under 20ms)
    const sent = Date.now();
    const resTs = await new Promise<number>((resolve) => {
      c1.once('ping:res', resolve);
      c1.emit('ping:req', sent);
    });
    expect(Date.now() - resTs).toBeLessThan(20);

    // Simulate temporary disconnect & reconnect of Guest (c2)
    c2.disconnect();
    const discState = await waitForEvent<RoomStatePayload>(
      c1,
      'room:state',
      (s) => s.participants[1]?.connected === false
    );
    expect(discState.participants[1]?.connected).toBe(false);

    c2.connect();
    await waitForEvent(c2, 'connect');
    const rejoinP = waitForEvent<RoomStatePayload>(
      c2,
      'room:state',
      (s) => s.roomCode === joined1.roomCode && s.participants[1]?.connected === true
    );
    c2.emit('room:rejoin', { roomCode: joined1.roomCode, token: joined2.token });
    const rejoinedState = await rejoinP;
    expect(rejoinedState.participants[0]?.selectedRom).toBe('ROM_005');
    expect(rejoinedState.participants[1]?.selectedRom).toBe('ROM_008');

    c1.disconnect();
    c2.disconnect();
  }, 15000);

  it('supports VOTE mode in GAME_SELECT and Quick Match', async () => {
    const v1 = createClient(serverUrl, { transports: ['websocket'] });
    const v2 = createClient(serverUrl, { transports: ['websocket'] });
    await Promise.all([waitForEvent(v1, 'connect'), waitForEvent(v2, 'connect')]);

    const j1P = waitForEvent<{ roomCode: string }>(v1, 'room:joined');
    v1.emit('room:create', { name: 'VOTER1', gameSelectMode: 'VOTE' });
    const j1 = await j1P;

    const j2P = waitForEvent<{ roomCode: string }>(v2, 'room:joined');
    v2.emit('room:join', { roomCode: j1.roomCode, name: 'VOTER2' });
    await j2P;

    const readyP = waitForEvent<RoomStatePayload>(v1, 'room:state', (s) => Boolean(s.participants[1]?.ready));
    v2.emit('room:ready', { ready: true });
    await readyP;

    const gs1P = waitForEvent<RoomStatePayload>(v1, 'room:state', (s) => s.phase === 'GAME_SELECT');
    v1.emit('room:start_match');
    await gs1P;

    // Both vote for GAME_009 SOCCER -> automatically resolves to GAME_009 and moves to ROM_SELECT
    v1.emit('game:select', { gameRomId: 'GAME_009', lock: true });
    const resolvedP = waitForEvent<RoomStatePayload>(v1, 'room:state', (s) => s.phase === 'ROM_SELECT');
    v2.emit('game:select', { gameRomId: 'GAME_009', lock: true });
    const resolved = await resolvedP;
    expect(resolved.gameRomId).toBe('GAME_009');

    v1.disconnect();
    v2.disconnect();

    // Quick Match test
    const q1 = createClient(serverUrl, { transports: ['websocket'] });
    const q2 = createClient(serverUrl, { transports: ['websocket'] });
    await Promise.all([waitForEvent(q1, 'connect'), waitForEvent(q2, 'connect')]);

    const waitLobbyP = waitForEvent<RoomStatePayload>(q1, 'room:state', (s) => s.phase === 'LOBBY');
    q1.emit('room:quick_match', { name: 'QUICK1' });
    const lobbyState = await waitLobbyP;
    expect(lobbyState.isQuickMatch).toBe(true);

    const sel1P = waitForEvent<RoomStatePayload>(q1, 'room:state', (s) => s.phase === 'ROM_SELECT');
    const sel2P = waitForEvent<RoomStatePayload>(q2, 'room:state', (s) => s.phase === 'ROM_SELECT');
    q2.emit('room:quick_match', { name: 'QUICK2' });
    const [s1, s2] = await Promise.all([sel1P, sel2P]);
    expect(s1.roomCode).toBe(s2.roomCode);
    expect(s1.phase).toBe('ROM_SELECT');

    q1.disconnect();
    q2.disconnect();
  }, 15000);
});
