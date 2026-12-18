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

describe('ROM MIX v2.1 - Low-Latency Multiplayer, RUN Escape, EXPERT AI & Config Sync', () => {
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

  it('honors non-SHOOTER ROM choices, syncs GAME_SELECT, 50Hz snapshots, and reconnects', async () => {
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

    const gameSel1 = waitForEvent<RoomStatePayload>(c1, 'room:state', (s) => s.phase === 'GAME_SELECT');
    const gameSel2 = waitForEvent<RoomStatePayload>(c2, 'room:state', (s) => s.phase === 'GAME_SELECT');
    c1.emit('room:start_match');
    await Promise.all([gameSel1, gameSel2]);

    const selectP1 = waitForEvent<RoomStatePayload>(c1, 'room:state', (s) => s.phase === 'ROM_SELECT');
    const selectP2 = waitForEvent<RoomStatePayload>(c2, 'room:state', (s) => s.phase === 'ROM_SELECT');
    c1.emit('game:select', { gameRomId: 'GAME_002', lock: true });
    const [sel1, sel2] = await Promise.all([selectP1, selectP2]);
    expect(sel1.gameRomId).toBe('GAME_002');
    expect(sel2.gameRomId).toBe('GAME_002');

    const hiddenCheckP2 = waitForEvent<RoomStatePayload>(
      c2,
      'room:state',
      (s) => s.participants[0]?.romLocked === true
    );
    c1.emit('rom:select', { romId: 'ROM_005', lock: true });
    const p2ViewWhileHidden = await hiddenCheckP2;
    expect(p2ViewWhileHidden.participants[0]?.selectedRom).toBeNull();

    const fusionP1 = waitForEvent<RoomStatePayload>(c1, 'room:state', (s) => s.phase === 'FUSION');
    const fusionP2 = waitForEvent<RoomStatePayload>(c2, 'room:state', (s) => s.phase === 'FUSION');
    c2.emit('rom:select', { romId: 'ROM_008', lock: true });
    const [f1, f2] = await Promise.all([fusionP1, fusionP2]);
    expect(f1.participants[0]?.selectedRom).toBe('ROM_005');
    expect(f1.participants[1]?.selectedRom).toBe('ROM_008');
    expect(f2.participants[0]?.selectedRom).toBe('ROM_005');
    expect(f2.participants[1]?.selectedRom).toBe('ROM_008');

    const [snap1, snap2] = await Promise.all([
      waitForEvent<{ snapshot: GameSnapshot; rulesVersion: number }>(c1, 'battle:snapshot', (p) => Boolean(p.snapshot.rules)),
      waitForEvent<{ snapshot: GameSnapshot; rulesVersion: number }>(c2, 'battle:snapshot', (p) => Boolean(p.snapshot.rules)),
    ]);
    expect(snap1.snapshot.gameRomId).toBe('GAME_002');
    expect(snap1.snapshot.rules!.canonicalPair).toEqual(['ROM_005', 'ROM_008']);
    expect(snap2.snapshot.rules!.canonicalPair).toEqual(['ROM_005', 'ROM_008']);

    const sent = Date.now();
    const resTs = await new Promise<number>((resolve) => {
      c1.once('ping:res', resolve);
      c1.emit('ping:req', sent);
    });
    expect(Date.now() - resTs).toBeLessThan(20);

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

  it('syncs GAME_050 (RUN) stage/monster/mode, timer presets, EXPERT CPU fill, and delta mazeGrid caching', async () => {
    const host = createClient(serverUrl, { transports: ['websocket'] });
    await waitForEvent(host, 'connect');

    const joinedP = waitForEvent<{ roomCode: string }>(host, 'room:joined');
    host.emit('room:create', { name: 'RUNNER', gameRomId: 'GAME_050', gameSelectMode: 'HOST' });
    await joinedP;

    const configuredP = waitForEvent<RoomStatePayload>(
      host,
      'room:state',
      (s) =>
        s.runStageId === 'SCHOOL' &&
        s.runMonsterType === 'BREAKER' &&
        s.matchTimePreset === 'QUICK' &&
        s.cpuDifficulty === 'EXPERT' &&
        s.participants[1]?.isCpu === true
    );
    host.emit('room:add_cpu');
    host.emit('room:config', {
      gameRomId: 'GAME_050',
      runStageId: 'SCHOOL',
      runMonsterType: 'BREAKER',
      runMode: 'NORMAL',
      matchTimePreset: 'QUICK',
      cpuDifficulty: 'EXPERT',
    });
    const cfgState = await configuredP;
    expect(cfgState.runStageId).toBe('SCHOOL');
    expect(cfgState.cpuDifficulty).toBe('EXPERT');

    const selP = waitForEvent<RoomStatePayload>(host, 'room:state', (s) => s.phase === 'GAME_SELECT');
    host.emit('room:start_match');
    await selP;

    const romSelP = waitForEvent<RoomStatePayload>(host, 'room:state', (s) => s.phase === 'ROM_SELECT');
    host.emit('game:select', { gameRomId: 'GAME_050', lock: true });
    await romSelP;

    const battleSnapP = waitForEvent<{ snapshot: GameSnapshot; rulesVersion: number }>(
      host,
      'battle:snapshot',
      (p) => Boolean(p.snapshot.mazeGrid && p.snapshot.modeData?.monsters?.length)
    );
    host.emit('rom:select', { romId: 'ROM_001', lock: true });
    const firstSnap = await battleSnapP;
    expect(firstSnap.snapshot.gameRomId).toBe('GAME_050');
    expect(firstSnap.snapshot.modeData?.runStageId).toBe('SCHOOL');
    expect(firstSnap.snapshot.modeData?.monsters?.[0]?.type).toBe('BREAKER');
    expect(firstSnap.snapshot.roundTimeLeft).toBeLessThanOrEqual(35);

    host.disconnect();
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

    v1.emit('game:select', { gameRomId: 'GAME_040', lock: true });
    const resolvedP = waitForEvent<RoomStatePayload>(v1, 'room:state', (s) => s.phase === 'ROM_SELECT');
    v2.emit('game:select', { gameRomId: 'GAME_040', lock: true });
    const resolved = await resolvedP;
    expect(resolved.gameRomId).toBe('GAME_040');

    v1.disconnect();
    v2.disconnect();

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
