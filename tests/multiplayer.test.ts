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

describe('ROM MIX - Online Multiplayer Sync & Reconnect', () => {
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

  it('synchronizes hidden ROM selection, fusion, 30Hz snapshots, and reconnect state between 2 clients', async () => {
    const c1 = createClient(serverUrl, { transports: ['websocket'] });
    const c2 = createClient(serverUrl, { transports: ['websocket'] });

    await Promise.all([
      waitForEvent(c1, 'connect'),
      waitForEvent(c2, 'connect'),
    ]);

    // Host creates room
    const joined1P = waitForEvent<{ roomCode: string; slot: 0 | 1; token: string }>(c1, 'room:joined');
    c1.emit('room:create', { name: 'HOST' });
    const joined1 = await joined1P;
    expect(joined1.roomCode).toMatch(/^\d{6}$/);

    // Guest joins room
    const joined2P = waitForEvent<{ roomCode: string; slot: 0 | 1; token: string }>(c2, 'room:joined');
    c2.emit('room:join', { roomCode: joined1.roomCode, name: 'GUEST' });
    const joined2 = await joined2P;
    expect(joined2.slot).toBe(1);

    // Guest marks ready
    const readyStateP = waitForEvent<RoomStatePayload>(
      c1,
      'room:state',
      (s) => Boolean(s.participants[1]?.ready)
    );
    c2.emit('room:ready', { ready: true });
    await readyStateP;

    // Host starts match -> ROM_SELECT
    const selectP1 = waitForEvent<RoomStatePayload>(c1, 'room:state', (s) => s.phase === 'ROM_SELECT');
    const selectP2 = waitForEvent<RoomStatePayload>(c2, 'room:state', (s) => s.phase === 'ROM_SELECT');
    c1.emit('room:start_match');
    await Promise.all([selectP1, selectP2]);

    // P1 locks ROM_001 -> P2 must NOT see P1's ROM yet!
    const hiddenCheckP2 = waitForEvent<RoomStatePayload>(
      c2,
      'room:state',
      (s) => s.participants[0]?.romLocked === true
    );
    c1.emit('rom:select', { romId: 'ROM_001', lock: true });
    const p2ViewWhileHidden = await hiddenCheckP2;
    expect(p2ViewWhileHidden.participants[0]?.selectedRom).toBeNull();

    // P2 locks ROM_005 -> FUSION reveals both ROMs to both clients!
    const fusionP1 = waitForEvent<RoomStatePayload>(c1, 'room:state', (s) => s.phase === 'FUSION');
    const fusionP2 = waitForEvent<RoomStatePayload>(c2, 'room:state', (s) => s.phase === 'FUSION');
    c2.emit('rom:select', { romId: 'ROM_005', lock: true });
    const [f1, f2] = await Promise.all([fusionP1, fusionP2]);
    expect(f1.participants[0]?.selectedRom).toBe('ROM_001');
    expect(f1.participants[1]?.selectedRom).toBe('ROM_005');
    expect(f2.participants[0]?.selectedRom).toBe('ROM_001');
    expect(f2.participants[1]?.selectedRom).toBe('ROM_005');

    // Wait for COUNTDOWN -> snapshots start arriving
    const snap1 = await waitForEvent<{ snapshot: GameSnapshot; rulesVersion: number }>(c1, 'battle:snapshot');
    const snap2 = await waitForEvent<{ snapshot: GameSnapshot; rulesVersion: number }>(c2, 'battle:snapshot');
    expect(snap1.snapshot.rules.canonicalPair).toEqual(snap2.snapshot.rules.canonicalPair);
    expect(snap1.snapshot.rules.reflectCount).toBe(3);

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
    expect(rejoinedState.participants[0]?.selectedRom).toBe('ROM_001');
    expect(rejoinedState.participants[1]?.selectedRom).toBe('ROM_005');

    c1.disconnect();
    c2.disconnect();
  }, 15000);

  it('pairs two players immediately via Quick Match and lists open public rooms', async () => {
    const q1 = createClient(serverUrl, { transports: ['websocket'] });
    const q2 = createClient(serverUrl, { transports: ['websocket'] });
    await Promise.all([waitForEvent(q1, 'connect'), waitForEvent(q2, 'connect')]);

    // q1 starts Quick Match -> enters LOBBY waiting & shows in open rooms
    const waitLobbyP = waitForEvent<RoomStatePayload>(q1, 'room:state', (s) => s.phase === 'LOBBY');
    q1.emit('room:quick_match', { name: 'QUICK1' });
    const lobbyState = await waitLobbyP;
    expect(lobbyState.isQuickMatch).toBe(true);
    expect(lobbyState.roundsToWin).toBe(1);

    const openListP = waitForEvent<{ roomCode: string }[]>(q2, 'room:open_list');
    q2.emit('room:list_open');
    const openList = await openListP;
    expect(openList.some((r) => r.roomCode === lobbyState.roomCode)).toBe(true);

    // q2 taps Quick Match -> both immediately transition to ROM_SELECT!
    const sel1P = waitForEvent<RoomStatePayload>(q1, 'room:state', (s) => s.phase === 'ROM_SELECT');
    const sel2P = waitForEvent<RoomStatePayload>(q2, 'room:state', (s) => s.phase === 'ROM_SELECT');
    q2.emit('room:quick_match', { name: 'QUICK2' });
    const [s1, s2] = await Promise.all([sel1P, sel2P]);
    expect(s1.roomCode).toBe(s2.roomCode);
    expect(s1.phase).toBe('ROM_SELECT');

    q1.disconnect();
    q2.disconnect();
  }, 10000);
});
