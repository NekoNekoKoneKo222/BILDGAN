import { Server, Socket } from 'socket.io';
import { CpuController } from '../game/cpuAi';
import { GameEngine, createEmptyInput } from '../game/engine';
import { GAME_ROMS, GAME_ROM_MAP } from '../game/gameRoms';
import { MAP_BY_ID } from '../game/maps';
import { ROM_MODULES } from '../game/roms';
import {
  CpuDifficulty,
  FusedRules,
  GameRomId,
  GameSelectMode,
  GameSnapshot,
  MapId,
  MatchTimePreset,
  PlayerInput,
  ROUNDS_TO_WIN,
  ROM_CHANGE_DURATION_SEC,
  RomId,
  RoomPhase,
  RunMode,
  RunMonsterType,
  RunStageId,
  SERVER_DT,
  SERVER_TICK_MS,
} from '../game/types';

export interface RoomParticipant {
  slot: 0 | 1;
  token: string;
  socketId: string | null;
  name: string;
  isCpu: boolean;
  ready: boolean;
  connected: boolean;
  selectedRom: RomId;
  romLocked: boolean;
  latestInput: PlayerInput;
  lastSeq: number;
  disconnectGraceTimer: ReturnType<typeof setTimeout> | null;
}

export interface OpenRoomSummary {
  roomCode: string;
  hostName: string;
  gameRomId: GameRomId;
  mapId: MapId;
  roundsToWin: number;
  playerCount: number;
  isQuickMatch: boolean;
}

export interface RoomStatePayload {
  roomCode: string;
  phase: RoomPhase;
  mySlot: 0 | 1;
  hostSlot: 0 | 1;
  gameRomId: GameRomId;
  gameSelectMode: GameSelectMode;
  gameVotes: [GameRomId | null, GameRomId | null];
  mapId: MapId;
  isPublic: boolean;
  isQuickMatch: boolean;
  roundsToWin: number;
  matchTimePreset: MatchTimePreset;
  roundDurationSec?: number;
  runStageId: RunStageId;
  runMonsterType: RunMonsterType;
  runMode: RunMode;
  cpuFillEnabled: boolean;
  cpuDifficulty: CpuDifficulty;
  participants: {
    slot: 0 | 1;
    present: boolean;
    name: string;
    isCpu: boolean;
    ready: boolean;
    connected: boolean;
    romLocked: boolean;
    selectedRom: RomId | null;
  }[];
  round: number;
  roundsWon: [number, number];
  countdownSec: number;
  romChangeTimer: number;
  romChangeEligible: 0 | 1 | 'BOTH' | null;
  lastWinner: 0 | 1 | 'DRAW' | null;
  matchWinner: 0 | 1 | 'DRAW' | null;
  errorMsg?: string;
}

export interface WireSnapshotPacket {
  snapshot: Omit<GameSnapshot, 'rules'> & { rules?: FusedRules };
  rulesVersion: number;
  lastSeq: [number, number];
}

interface RoomInstance {
  code: string;
  phase: RoomPhase;
  hostSlot: 0 | 1;
  gameRomId: GameRomId;
  gameSelectMode: GameSelectMode;
  gameVotes: [GameRomId | null, GameRomId | null];
  mapId: MapId;
  isPublic: boolean;
  isQuickMatch: boolean;
  roundsToWin: number;
  customRoundsOverride: boolean;
  matchTimePreset: MatchTimePreset;
  roundDurationSec?: number;
  runStageId: RunStageId;
  runMonsterType: RunMonsterType;
  runMode: RunMode;
  cpuFillEnabled: boolean;
  cpuDifficulty: CpuDifficulty;
  slots: [RoomParticipant | null, RoomParticipant | null];
  engine: GameEngine | null;
  cpuAi: CpuController;
  round: number;
  roundsWon: [number, number];
  phaseTimer: number;
  countdownSec: number;
  romChangeEligible: 0 | 1 | 'BOTH' | null;
  lastWinner: 0 | 1 | 'DRAW' | null;
  matchWinner: 0 | 1 | 'DRAW' | null;
  loopTimer: ReturnType<typeof setInterval> | null;
  lastTickMs: number;
  rulesVersion: number;
  lastSentRulesKey: string;
  lastSentStaticVersion: number;
}

const VALID_ROM_IDS = new Set<string>(ROM_MODULES.map((r) => r.id));
const VALID_GAME_IDS = new Set<string>(GAME_ROMS.map((g) => g.id));

export class RoomManager {
  private rooms = new Map<string, RoomInstance>();
  private socketToRoom = new Map<string, { code: string; slot: 0 | 1 }>();
  private io: Server | null = null;

  public attachIo(io: Server): void {
    this.io = io;
    io.on('connection', (socket) => this.handleConnection(socket));
  }

  public getRoomCount(): number {
    return this.rooms.size;
  }

  private generateRoomCode(): string {
    for (let i = 0; i < 50; i++) {
      const code = Math.floor(100000 + Math.random() * 900000).toString();
      if (!this.rooms.has(code)) return code;
    }
    return Date.now().toString().slice(-6);
  }

  private generateToken(): string {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }

  private getOpenRooms(): OpenRoomSummary[] {
    const list: OpenRoomSummary[] = [];
    for (const room of this.rooms.values()) {
      if (room.phase !== 'LOBBY' || !room.isPublic) continue;
      const humanCount = room.slots.filter((s) => s && !s.isCpu).length;
      if (humanCount !== 1) continue;
      const host = room.slots[room.hostSlot];
      list.push({
        roomCode: room.code,
        hostName: host?.name ?? 'HOST',
        gameRomId: room.gameRomId,
        mapId: room.mapId,
        roundsToWin: room.roundsToWin,
        playerCount: humanCount,
        isQuickMatch: room.isQuickMatch,
      });
    }
    return list.slice(0, 12);
  }

  private broadcastOpenRooms(): void {
    if (!this.io) return;
    this.io.emit('room:open_list', this.getOpenRooms());
  }

  private handleConnection(socket: Socket): void {
    socket.on('ping:req', (ts: number) => {
      socket.emit('ping:res', ts);
    });

    socket.on('room:list_open', () => {
      socket.emit('room:open_list', this.getOpenRooms());
    });

    socket.on('room:quick_match', (payload: { name?: string }) => {
      this.leaveCurrentRoom(socket);
      const playerName = (payload?.name || 'PLAYER').toString().slice(0, 12).trim() || 'PLAYER';

      let targetRoom: RoomInstance | null = null;
      for (const room of this.rooms.values()) {
        if (room.phase === 'LOBBY' && room.isQuickMatch && room.slots[0] && !room.slots[1]) {
          targetRoom = room;
          break;
        }
      }

      if (targetRoom) {
        const token = this.generateToken();
        targetRoom.slots[1] = {
          slot: 1,
          token,
          socketId: socket.id,
          name: playerName,
          isCpu: false,
          ready: true,
          connected: true,
          selectedRom: 'ROM_002',
          romLocked: false,
          latestInput: createEmptyInput(0),
          lastSeq: 0,
          disconnectGraceTimer: null,
        };
        this.socketToRoom.set(socket.id, { code: targetRoom.code, slot: 1 });
        void socket.join(targetRoom.code);
        socket.emit('room:joined', { roomCode: targetRoom.code, slot: 1, token });
        // Pick a random GAME ROM or keep host choice, then straight to ROM_SELECT
        const randGame = GAME_ROMS[Math.floor(Math.random() * GAME_ROMS.length)];
        targetRoom.gameRomId = randGame.id;
        targetRoom.roundsToWin = 1;
        this.startRomSelectPhase(targetRoom);
        this.broadcastOpenRooms();
        return;
      }

      const code = this.generateRoomCode();
      const token = this.generateToken();
      const room: RoomInstance = {
        code,
        phase: 'LOBBY',
        hostSlot: 0,
        gameRomId: 'GAME_001',
        gameSelectMode: 'RANDOM',
        gameVotes: [null, null],
        mapId: 'CLASSIC_ARENA',
        isPublic: true,
        isQuickMatch: true,
        roundsToWin: 1,
        customRoundsOverride: true,
        matchTimePreset: 'NORMAL',
        runStageId: 'LABORATORY',
        runMonsterType: 'CHASER',
        runMode: 'NORMAL',
        cpuFillEnabled: false,
        cpuDifficulty: 'NORMAL',
        slots: [
          {
            slot: 0,
            token,
            socketId: socket.id,
            name: playerName,
            isCpu: false,
            ready: true,
            connected: true,
            selectedRom: 'ROM_001',
            romLocked: false,
            latestInput: createEmptyInput(0),
            lastSeq: 0,
            disconnectGraceTimer: null,
          },
          null,
        ],
        engine: null,
        cpuAi: new CpuController(),
        round: 1,
        roundsWon: [0, 0],
        phaseTimer: 0,
        countdownSec: 3,
        romChangeEligible: null,
        lastWinner: null,
        matchWinner: null,
        loopTimer: null,
        lastTickMs: Date.now(),
        rulesVersion: 1,
        lastSentRulesKey: '',
        lastSentStaticVersion: 0,
      };

      this.rooms.set(code, room);
      this.socketToRoom.set(socket.id, { code, slot: 0 });
      void socket.join(code);

      socket.emit('room:joined', { roomCode: code, slot: 0, token });
      this.broadcastRoomState(room);
      this.broadcastOpenRooms();
    });

    socket.on(
      'room:create',
      (payload: {
        name?: string;
        isPublic?: boolean;
        roundsToWin?: number;
        gameRomId?: GameRomId;
        gameSelectMode?: GameSelectMode;
      }) => {
        this.leaveCurrentRoom(socket);
        const code = this.generateRoomCode();
        const token = this.generateToken();
        const hostName = (payload?.name || 'P1').toString().slice(0, 12).trim() || 'P1';
        const gameRomId: GameRomId =
          payload?.gameRomId && VALID_GAME_IDS.has(payload.gameRomId)
            ? payload.gameRomId
            : 'GAME_001';
        const gameSelectMode: GameSelectMode =
          payload?.gameSelectMode && ['HOST', 'RANDOM', 'VOTE'].includes(payload.gameSelectMode)
            ? payload.gameSelectMode
            : 'HOST';
        const defaultRounds = GAME_ROM_MAP[gameRomId]?.defaultRoundsToWin ?? ROUNDS_TO_WIN;
        const roundsToWin = payload?.roundsToWin === 1 || payload?.roundsToWin === 3 ? payload.roundsToWin : defaultRounds;

        const room: RoomInstance = {
          code,
          phase: 'LOBBY',
          hostSlot: 0,
          gameRomId,
          gameSelectMode,
          gameVotes: [null, null],
          mapId: 'CLASSIC_ARENA',
          isPublic: payload?.isPublic ?? true,
          isQuickMatch: false,
          roundsToWin,
          customRoundsOverride: payload?.roundsToWin !== undefined,
          matchTimePreset: 'NORMAL',
          runStageId: 'LABORATORY',
          runMonsterType: 'CHASER',
          runMode: 'NORMAL',
          cpuFillEnabled: false,
          cpuDifficulty: 'NORMAL',
          slots: [
            {
              slot: 0,
              token,
              socketId: socket.id,
              name: hostName,
              isCpu: false,
              ready: true,
              connected: true,
              selectedRom: 'ROM_001',
              romLocked: false,
              latestInput: createEmptyInput(0),
              lastSeq: 0,
              disconnectGraceTimer: null,
            },
            null,
          ],
          engine: null,
          cpuAi: new CpuController(),
          round: 1,
          roundsWon: [0, 0],
          phaseTimer: 0,
          countdownSec: 3,
          romChangeEligible: null,
          lastWinner: null,
          matchWinner: null,
          loopTimer: null,
          lastTickMs: Date.now(),
          rulesVersion: 1,
          lastSentRulesKey: '',
          lastSentStaticVersion: 0,
        };

        this.rooms.set(code, room);
        this.socketToRoom.set(socket.id, { code, slot: 0 });
        void socket.join(code);

        socket.emit('room:joined', { roomCode: code, slot: 0, token });
        this.broadcastRoomState(room);
        this.broadcastOpenRooms();
      }
    );

    socket.on('room:join', (payload: { roomCode?: string; name?: string }) => {
      const code = (payload?.roomCode || '').trim();
      const room = this.rooms.get(code);
      if (!room) {
        socket.emit('room:error', { message: 'ルームが見つかりません (6桁コードを確認)' });
        return;
      }
      if (room.phase !== 'LOBBY') {
        socket.emit('room:error', { message: '現在対戦中のため参加できません' });
        return;
      }

      let targetSlot: 0 | 1 | null = null;
      if (!room.slots[1] || room.slots[1].isCpu) {
        targetSlot = 1;
      } else if (!room.slots[0]) {
        targetSlot = 0;
      }

      if (targetSlot === null) {
        socket.emit('room:error', { message: 'ルームが満員です' });
        return;
      }

      this.leaveCurrentRoom(socket);
      const token = this.generateToken();
      const guestName = (payload?.name || 'P2').toString().slice(0, 12).trim() || 'P2';
      room.slots[targetSlot] = {
        slot: targetSlot,
        token,
        socketId: socket.id,
        name: guestName,
        isCpu: false,
        ready: room.isQuickMatch ? true : false,
        connected: true,
        selectedRom: 'ROM_002',
        romLocked: false,
        latestInput: createEmptyInput(0),
        lastSeq: 0,
        disconnectGraceTimer: null,
      };

      this.socketToRoom.set(socket.id, { code, slot: targetSlot });
      void socket.join(code);
      socket.emit('room:joined', { roomCode: code, slot: targetSlot, token });
      if (room.isQuickMatch) {
        const randGame = GAME_ROMS[Math.floor(Math.random() * GAME_ROMS.length)];
        room.gameRomId = randGame.id;
        room.roundsToWin = 1;
        this.startRomSelectPhase(room);
      } else {
        this.broadcastRoomState(room);
      }
      this.broadcastOpenRooms();
    });

    socket.on('room:rejoin', (payload: { roomCode?: string; token?: string }) => {
      const code = (payload?.roomCode || '').trim();
      const token = (payload?.token || '').trim();
      const room = this.rooms.get(code);
      if (!room || !token) {
        socket.emit('room:rejoin_failed');
        return;
      }
      const participant = room.slots.find((s) => s && !s.isCpu && s.token === token);
      if (!participant) {
        socket.emit('room:rejoin_failed');
        return;
      }
      if (participant.disconnectGraceTimer) {
        clearTimeout(participant.disconnectGraceTimer);
        participant.disconnectGraceTimer = null;
      }
      participant.socketId = socket.id;
      participant.connected = true;
      if (room.engine) {
        room.engine.players[participant.slot].connected = true;
      }
      this.socketToRoom.set(socket.id, { code, slot: participant.slot });
      void socket.join(code);

      socket.emit('room:joined', { roomCode: code, slot: participant.slot, token });
      this.broadcastRoomState(room);
      if (room.engine) {
        socket.emit('battle:snapshot', {
          snapshot: room.engine.getSnapshot(),
          rulesVersion: room.rulesVersion,
          lastSeq: [room.slots[0]?.lastSeq ?? 0, room.slots[1]?.lastSeq ?? 0],
        });
      }
    });

    socket.on('room:leave', () => {
      this.leaveCurrentRoom(socket);
      socket.emit('room:left');
    });

    socket.on('room:ready', (payload: { ready?: boolean }) => {
      const ref = this.socketToRoom.get(socket.id);
      if (!ref) return;
      const room = this.rooms.get(ref.code);
      if (!room || room.phase !== 'LOBBY') return;
      const p = room.slots[ref.slot];
      if (!p) return;
      p.ready = Boolean(payload?.ready);
      this.broadcastRoomState(room);
    });

    socket.on(
      'room:config',
      (payload: {
        gameRomId?: GameRomId;
        gameSelectMode?: GameSelectMode;
        mapId?: MapId;
        cpuFillEnabled?: boolean;
        cpuDifficulty?: CpuDifficulty;
        isPublic?: boolean;
        roundsToWin?: number;
        matchTimePreset?: MatchTimePreset;
        roundDurationSec?: number;
        runStageId?: RunStageId;
        runMonsterType?: RunMonsterType;
        runMode?: RunMode;
      }) => {
        const ref = this.socketToRoom.get(socket.id);
        if (!ref) return;
        const room = this.rooms.get(ref.code);
        if (!room || room.phase !== 'LOBBY' || ref.slot !== room.hostSlot) return;

        if (payload.gameRomId && VALID_GAME_IDS.has(payload.gameRomId)) {
          room.gameRomId = payload.gameRomId;
          if (!room.customRoundsOverride) {
            room.roundsToWin = GAME_ROM_MAP[room.gameRomId]?.defaultRoundsToWin ?? 1;
          }
        }
        if (payload.gameSelectMode && ['HOST', 'RANDOM', 'VOTE'].includes(payload.gameSelectMode)) {
          room.gameSelectMode = payload.gameSelectMode;
        }
        if (payload.mapId && MAP_BY_ID[payload.mapId]) {
          room.mapId = payload.mapId;
        }
        if (payload.cpuDifficulty && ['EASY', 'NORMAL', 'HARD', 'EXPERT'].includes(payload.cpuDifficulty)) {
          room.cpuDifficulty = payload.cpuDifficulty;
        }
        if (payload.matchTimePreset && ['QUICK', 'NORMAL', 'LONG', 'CUSTOM'].includes(payload.matchTimePreset)) {
          room.matchTimePreset = payload.matchTimePreset;
        }
        if (typeof payload.roundDurationSec === 'number' && Number.isFinite(payload.roundDurationSec)) {
          room.roundDurationSec = Math.max(20, Math.min(600, Math.round(payload.roundDurationSec)));
        }
        if (payload.runStageId) room.runStageId = payload.runStageId;
        if (payload.runMonsterType) room.runMonsterType = payload.runMonsterType;
        if (payload.runMode) room.runMode = payload.runMode;
        if (typeof payload.isPublic === 'boolean') {
          room.isPublic = payload.isPublic;
        }
        if (payload.roundsToWin === 1 || payload.roundsToWin === 3) {
          room.roundsToWin = payload.roundsToWin;
          room.customRoundsOverride = true;
        }
        if (typeof payload.cpuFillEnabled === 'boolean') {
          room.cpuFillEnabled = payload.cpuFillEnabled;
          const otherSlot: 0 | 1 = room.hostSlot === 0 ? 1 : 0;
          if (room.cpuFillEnabled && !room.slots[otherSlot]) {
            this.insertCpuInSlot(room, otherSlot);
          } else if (!room.cpuFillEnabled && room.slots[otherSlot]?.isCpu) {
            room.slots[otherSlot] = null;
          }
        }
        this.broadcastRoomState(room);
        this.broadcastOpenRooms();
      }
    );

    socket.on('room:add_cpu', () => {
      const ref = this.socketToRoom.get(socket.id);
      if (!ref) return;
      const room = this.rooms.get(ref.code);
      if (!room || room.phase !== 'LOBBY' || ref.slot !== room.hostSlot) return;
      const otherSlot: 0 | 1 = room.hostSlot === 0 ? 1 : 0;
      if (!room.slots[otherSlot]) {
        room.cpuFillEnabled = true;
        this.insertCpuInSlot(room, otherSlot);
        this.broadcastRoomState(room);
        this.broadcastOpenRooms();
      }
    });

    socket.on('room:remove_cpu', () => {
      const ref = this.socketToRoom.get(socket.id);
      if (!ref) return;
      const room = this.rooms.get(ref.code);
      if (!room || room.phase !== 'LOBBY' || ref.slot !== room.hostSlot) return;
      for (const s of [0, 1] as const) {
        if (room.slots[s]?.isCpu) {
          room.slots[s] = null;
        }
      }
      room.cpuFillEnabled = false;
      this.broadcastRoomState(room);
      this.broadcastOpenRooms();
    });

    socket.on('room:start_match', () => {
      const ref = this.socketToRoom.get(socket.id);
      if (!ref) return;
      const room = this.rooms.get(ref.code);
      if (!room || room.phase !== 'LOBBY' || ref.slot !== room.hostSlot) return;

      const p0 = room.slots[0];
      const p1 = room.slots[1];
      if (!p0 || !p1) {
        if (room.cpuFillEnabled) {
          const emptySlot: 0 | 1 = !p0 ? 0 : 1;
          this.insertCpuInSlot(room, emptySlot);
        } else {
          socket.emit('room:error', { message: '対戦相手がいません (CPU補充ONで1人開始可)' });
          return;
        }
      }

      const s0 = room.slots[0]!;
      const s1 = room.slots[1]!;
      if (!s0.isCpu && !s0.ready) {
        socket.emit('room:error', { message: 'P1の準備が完了していません' });
        return;
      }
      if (!s1.isCpu && !s1.ready) {
        socket.emit('room:error', { message: 'P2の準備が完了していません' });
        return;
      }

      this.startGameSelectOrRuleSelect(room);
      this.broadcastOpenRooms();
    });

    socket.on('game:select', (payload: { gameRomId?: string; lock?: boolean }) => {
      const ref = this.socketToRoom.get(socket.id);
      if (!ref) return;
      const room = this.rooms.get(ref.code);
      if (!room || room.phase !== 'GAME_SELECT') return;

      if (room.gameSelectMode === 'HOST') {
        if (ref.slot !== room.hostSlot) return;
        if (payload.gameRomId && VALID_GAME_IDS.has(payload.gameRomId)) {
          room.gameRomId = payload.gameRomId as GameRomId;
          if (!room.customRoundsOverride) {
            room.roundsToWin = GAME_ROM_MAP[room.gameRomId]?.defaultRoundsToWin ?? 1;
          }
        }
        if (payload.lock) {
          this.startRomSelectPhase(room);
        } else {
          this.broadcastRoomState(room);
        }
      } else if (room.gameSelectMode === 'VOTE') {
        if (payload.gameRomId && VALID_GAME_IDS.has(payload.gameRomId)) {
          room.gameVotes[ref.slot] = payload.gameRomId as GameRomId;
        }
        this.broadcastRoomState(room);

        if (room.gameVotes[0] && room.gameVotes[1]) {
          if (room.gameVotes[0] === room.gameVotes[1]) {
            room.gameRomId = room.gameVotes[0];
          } else {
            room.gameRomId = Math.random() < 0.5 ? room.gameVotes[0] : room.gameVotes[1];
          }
          if (!room.customRoundsOverride) {
            room.roundsToWin = GAME_ROM_MAP[room.gameRomId]?.defaultRoundsToWin ?? 1;
          }
          this.startRomSelectPhase(room);
        }
      }
    });

    socket.on('rom:select', (payload: { romId?: string; lock?: boolean }) => {
      const ref = this.socketToRoom.get(socket.id);
      if (!ref) return;
      const room = this.rooms.get(ref.code);
      if (!room) return;
      const participant = room.slots[ref.slot];
      if (!participant) return;

      if (room.phase === 'ROM_SELECT') {
        if (payload.romId && VALID_ROM_IDS.has(payload.romId) && !participant.romLocked) {
          participant.selectedRom = payload.romId as RomId;
        }
        if (payload.lock) {
          participant.romLocked = true;
        }
        this.broadcastRoomState(room);

        if (room.slots[0]?.romLocked && room.slots[1]?.romLocked) {
          this.beginFusionPhase(room);
        }
      } else if (room.phase === 'ROM_CHANGE') {
        const eligible =
          room.romChangeEligible === 'BOTH' || room.romChangeEligible === ref.slot;
        if (!eligible) return;

        if (payload.romId && VALID_ROM_IDS.has(payload.romId) && !participant.romLocked) {
          participant.selectedRom = payload.romId as RomId;
        }
        if (payload.lock) {
          participant.romLocked = true;
        }
        this.broadcastRoomState(room);

        if (room.slots[0]?.romLocked && room.slots[1]?.romLocked) {
          this.applyNextRoundAfterRomChange(room);
        }
      }
    });

    socket.on('battle:input', (inp: Partial<PlayerInput>) => {
      const ref = this.socketToRoom.get(socket.id);
      if (!ref) return;
      const room = this.rooms.get(ref.code);
      if (!room || room.phase !== 'BATTLE') return;
      const participant = room.slots[ref.slot];
      if (!participant || participant.isCpu) return;

      const seq =
        typeof inp.seq === 'number' && Number.isFinite(inp.seq)
          ? Math.floor(inp.seq)
          : participant.lastSeq + 1;
      participant.lastSeq = seq;
      participant.latestInput = {
        seq,
        left: Boolean(inp.left),
        right: Boolean(inp.right),
        up: Boolean(inp.up),
        down: Boolean(inp.down),
        a: Boolean(inp.a),
        b: Boolean(inp.b),
        select: Boolean(inp.select),
        aimX: typeof inp.aimX === 'number' && Number.isFinite(inp.aimX) ? inp.aimX : undefined,
        aimY: typeof inp.aimY === 'number' && Number.isFinite(inp.aimY) ? inp.aimY : undefined,
      };
    });

    socket.on('room:rematch', () => {
      const ref = this.socketToRoom.get(socket.id);
      if (!ref) return;
      const room = this.rooms.get(ref.code);
      if (!room || room.phase !== 'MATCH_RESULT') return;
      room.round = 1;
      room.roundsWon = [0, 0];
      room.lastWinner = null;
      room.matchWinner = null;
      room.engine = null;
      room.cpuAi = new CpuController();
      room.lastSentStaticVersion = 0;
      this.startGameSelectOrRuleSelect(room);
    });

    socket.on('room:return_lobby', () => {
      const ref = this.socketToRoom.get(socket.id);
      if (!ref) return;
      const room = this.rooms.get(ref.code);
      if (!room) return;
      this.stopRoomLoop(room);
      room.phase = 'LOBBY';
      room.engine = null;
      room.cpuAi = new CpuController();
      room.lastSentStaticVersion = 0;
      room.round = 1;
      room.roundsWon = [0, 0];
      room.lastWinner = null;
      room.matchWinner = null;
      room.gameVotes = [null, null];
      for (const s of room.slots) {
        if (s) {
          s.romLocked = false;
          s.ready = s.slot === room.hostSlot || s.isCpu;
        }
      }
      this.broadcastRoomState(room);
      this.broadcastOpenRooms();
    });

    socket.on('disconnect', () => {
      const ref = this.socketToRoom.get(socket.id);
      if (!ref) return;
      this.socketToRoom.delete(socket.id);
      const room = this.rooms.get(ref.code);
      if (!room) return;
      const p = room.slots[ref.slot];
      if (!p) return;

      p.connected = false;
      p.socketId = null;
      if (room.engine) {
        room.engine.players[ref.slot].connected = false;
      }
      this.broadcastRoomState(room);

      p.disconnectGraceTimer = setTimeout(() => {
        this.removeParticipantFromRoom(room, ref.slot);
      }, 15000);
    });
  }

  private insertCpuInSlot(room: RoomInstance, slot: 0 | 1): void {
    room.slots[slot] = {
      slot,
      token: `cpu-${slot}`,
      socketId: null,
      name: `CPU-${room.cpuDifficulty}`,
      isCpu: true,
      ready: true,
      connected: true,
      selectedRom: 'ROM_001',
      romLocked: false,
      latestInput: createEmptyInput(0),
      lastSeq: 0,
      disconnectGraceTimer: null,
    };
  }

  private leaveCurrentRoom(socket: Socket): void {
    const ref = this.socketToRoom.get(socket.id);
    if (!ref) return;
    this.socketToRoom.delete(socket.id);
    void socket.leave(ref.code);
    const room = this.rooms.get(ref.code);
    if (!room) return;
    this.removeParticipantFromRoom(room, ref.slot);
  }

  private removeParticipantFromRoom(room: RoomInstance, slot: 0 | 1): void {
    const p = room.slots[slot];
    if (p?.disconnectGraceTimer) {
      clearTimeout(p.disconnectGraceTimer);
    }
    room.slots[slot] = null;

    const remainingHuman = room.slots.find((s) => s && !s.isCpu);
    if (!remainingHuman) {
      this.destroyRoom(room);
      this.broadcastOpenRooms();
      return;
    }

    this.stopRoomLoop(room);
    room.hostSlot = remainingHuman.slot;
    remainingHuman.ready = true;
    room.phase = 'LOBBY';
    room.engine = null;
    if (room.cpuFillEnabled && !room.slots[remainingHuman.slot === 0 ? 1 : 0]) {
      this.insertCpuInSlot(room, remainingHuman.slot === 0 ? 1 : 0);
    }
    this.broadcastRoomState(room);
    this.broadcastOpenRooms();
  }

  private destroyRoom(room: RoomInstance): void {
    this.stopRoomLoop(room);
    for (const s of room.slots) {
      if (s?.disconnectGraceTimer) clearTimeout(s.disconnectGraceTimer);
    }
    this.rooms.delete(room.code);
  }

  private startGameSelectOrRuleSelect(room: RoomInstance): void {
    room.round = 1;
    room.roundsWon = [0, 0];
    room.lastWinner = null;
    room.matchWinner = null;
    room.gameVotes = [null, null];

    if (room.gameSelectMode === 'RANDOM') {
      const pick = GAME_ROMS[Math.floor(Math.random() * GAME_ROMS.length)];
      room.gameRomId = pick.id;
      if (!room.customRoundsOverride) {
        room.roundsToWin = pick.defaultRoundsToWin;
      }
      this.startRomSelectPhase(room);
      return;
    }

    room.phase = 'GAME_SELECT';
    if (room.gameSelectMode === 'VOTE') {
      for (const s of room.slots) {
        if (s && s.isCpu) {
          room.gameVotes[s.slot] = GAME_ROMS[Math.floor(Math.random() * GAME_ROMS.length)].id;
        }
      }
    }
    this.broadcastRoomState(room);
  }

  private startRomSelectPhase(room: RoomInstance): void {
    room.phase = 'ROM_SELECT';
    room.round = 1;
    room.roundsWon = [0, 0];
    room.lastWinner = null;
    room.matchWinner = null;

    for (const s of room.slots) {
      if (!s) continue;
      if (s.isCpu) {
        const pick = ROM_MODULES[Math.floor(Math.random() * ROM_MODULES.length)].id;
        s.selectedRom = pick;
        s.romLocked = true;
      } else {
        s.romLocked = false;
      }
    }

    this.broadcastRoomState(room);
  }

  private resolvePresetDuration(room: RoomInstance): number | undefined {
    if (room.matchTimePreset === 'QUICK') return 35;
    if (room.matchTimePreset === 'LONG') return 120;
    if (room.matchTimePreset === 'CUSTOM' && room.roundDurationSec) return room.roundDurationSec;
    return undefined;
  }

  private beginFusionPhase(room: RoomInstance): void {
    const s0 = room.slots[0]!;
    const s1 = room.slots[1]!;

    if (!room.engine) {
      const dur = this.resolvePresetDuration(room);
      room.engine = new GameEngine({
        gameRomId: room.gameRomId,
        mapId: room.mapId,
        slot1: s0.selectedRom,
        slot2: s1.selectedRom,
        round: room.round,
        roundsWon: room.roundsWon,
        roundsToWin: room.roundsToWin,
        roundDurationOverride: dur,
        matchTimeLeft: dur ? dur * room.roundsToWin + 60 : 360,
        p1Name: s0.name,
        p2Name: s1.name,
        p1Cpu: s0.isCpu,
        p2Cpu: s1.isCpu,
        seed: Date.now() & 0x7fffffff,
        runStageId: room.runStageId,
        runMonsterType: room.runMonsterType,
        runMode: room.runMode,
      });
    } else {
      room.engine.round = room.round;
      room.engine.roundsWon = [...room.roundsWon] as [number, number];
      room.engine.resetForNextRound(s0.selectedRom, s1.selectedRom);
    }

    room.lastSentRulesKey = '';
    room.lastSentStaticVersion = 0;
    room.rulesVersion++;
    room.phase = 'FUSION';
    room.phaseTimer = 2.2;
    this.broadcastRoomState(room);
    this.startRoomLoop(room);
  }

  private applyNextRoundAfterRomChange(room: RoomInstance): void {
    room.round++;
    this.beginFusionPhase(room);
  }

  private startRoomLoop(room: RoomInstance): void {
    this.stopRoomLoop(room);
    room.lastTickMs = Date.now();
    // 50Hz (20ms) server tick for crisp low-latency multiplayer
    room.loopTimer = setInterval(() => this.tickRoom(room), SERVER_TICK_MS);
  }

  private stopRoomLoop(room: RoomInstance): void {
    if (room.loopTimer) {
      clearInterval(room.loopTimer);
      room.loopTimer = null;
    }
  }

  private tickRoom(room: RoomInstance): void {
    room.lastTickMs = Date.now();

    if (room.phase === 'FUSION') {
      room.phaseTimer -= SERVER_DT;
      if (room.phaseTimer <= 0) {
        room.phase = 'COUNTDOWN';
        room.phaseTimer = 2.4;
        room.countdownSec = 3;
        this.broadcastRoomState(room);
        this.broadcastSnapshot(room);
      }
      return;
    }

    if (room.phase === 'COUNTDOWN') {
      room.phaseTimer -= SERVER_DT;
      const nextCount = Math.max(0, Math.ceil(room.phaseTimer / 0.8));
      if (nextCount !== room.countdownSec) {
        room.countdownSec = nextCount;
        this.broadcastRoomState(room);
      }
      if (room.phaseTimer <= 0) {
        room.phase = 'BATTLE';
        this.broadcastRoomState(room);
      }
      return;
    }

    if (room.phase === 'BATTLE' && room.engine) {
      const s0 = room.slots[0]!;
      const s1 = room.slots[1]!;
      const snapBefore = room.engine.getSnapshot();

      const inp0 = s0.isCpu
        ? room.cpuAi.computeInput(snapBefore, 0, room.cpuDifficulty, SERVER_DT)
        : s0.latestInput;
      const inp1 = s1.isCpu
        ? room.cpuAi.computeInput(snapBefore, 1, room.cpuDifficulty, SERVER_DT)
        : s1.latestInput;

      room.engine.step([inp0, inp1], SERVER_DT);
      this.broadcastSnapshot(room);

      if (room.engine.roundWinner !== null) {
        room.roundsWon = [...room.engine.roundsWon] as [number, number];
        room.lastWinner = room.engine.roundWinner;

        if (
          room.roundsWon[0] >= room.roundsToWin ||
          room.roundsWon[1] >= room.roundsToWin ||
          room.engine.matchTimeLeft <= 0
        ) {
          room.phase = 'MATCH_RESULT';
          room.matchWinner =
            room.roundsWon[0] > room.roundsWon[1]
              ? 0
              : room.roundsWon[1] > room.roundsWon[0]
              ? 1
              : 'DRAW';
          this.stopRoomLoop(room);
          this.broadcastRoomState(room);
        } else {
          room.phase = 'ROUND_RESULT';
          room.phaseTimer = 2.4;
          this.broadcastRoomState(room);
        }
      }
      return;
    }

    if (room.phase === 'ROUND_RESULT') {
      room.phaseTimer -= SERVER_DT;
      if (room.phaseTimer <= 0) {
        room.phase = 'ROM_CHANGE';
        room.phaseTimer = ROM_CHANGE_DURATION_SEC;

        if (room.lastWinner === 0) {
          room.romChangeEligible = 1;
          room.slots[0]!.romLocked = true;
          room.slots[1]!.romLocked = false;
        } else if (room.lastWinner === 1) {
          room.romChangeEligible = 0;
          room.slots[1]!.romLocked = true;
          room.slots[0]!.romLocked = false;
        } else {
          room.romChangeEligible = 'BOTH';
          room.slots[0]!.romLocked = false;
          room.slots[1]!.romLocked = false;
        }

        for (const s of room.slots) {
          if (s && s.isCpu && !s.romLocked) {
            const pick = ROM_MODULES[Math.floor(Math.random() * ROM_MODULES.length)].id;
            s.selectedRom = pick;
            s.romLocked = true;
          }
        }
        this.broadcastRoomState(room);
        if (room.slots[0]?.romLocked && room.slots[1]?.romLocked) {
          this.applyNextRoundAfterRomChange(room);
        }
      }
      return;
    }

    if (room.phase === 'ROM_CHANGE') {
      room.phaseTimer -= SERVER_DT;
      if (room.phaseTimer <= 0) {
        if (room.slots[0]) room.slots[0].romLocked = true;
        if (room.slots[1]) room.slots[1].romLocked = true;
        this.applyNextRoundAfterRomChange(room);
      }
    }
  }

  private broadcastRoomState(room: RoomInstance): void {
    if (!this.io) return;
    for (const s of room.slots) {
      if (!s || !s.socketId) continue;
      const targetSocket = this.io.sockets.sockets.get(s.socketId);
      if (targetSocket) {
        targetSocket.emit('room:state', this.serializeRoomForSlot(room, s.slot));
      }
    }
  }

  private broadcastSnapshot(room: RoomInstance): void {
    if (!this.io || !room.engine) return;
    const full = room.engine.getSnapshot();
    const rulesKey = `${full.gameRomId}+${full.rules.slot1}+${full.rules.slot2}+${full.rules.randomAddedIds.join(',')}`;
    const includeRules = rulesKey !== room.lastSentRulesKey;
    if (includeRules) {
      room.lastSentRulesKey = rulesKey;
      room.rulesVersion++;
    }

    const staticVer = full.staticVersion ?? 1;
    const includeStatic = staticVer !== room.lastSentStaticVersion;
    if (includeStatic) {
      room.lastSentStaticVersion = staticVer;
    }

    const { rules, mazeGrid, ...restBody } = full;
    const snapshotBody: Omit<GameSnapshot, 'rules'> & { rules?: FusedRules } = {
      ...restBody,
      ...(includeStatic && mazeGrid ? { mazeGrid } : {}),
      ...(includeRules ? { rules } : {}),
    };
    const packet: WireSnapshotPacket = {
      snapshot: snapshotBody,
      rulesVersion: room.rulesVersion,
      lastSeq: [room.slots[0]?.lastSeq ?? 0, room.slots[1]?.lastSeq ?? 0],
    };
    if (includeRules || includeStatic) {
      this.io.to(room.code).emit('battle:snapshot', packet);
    } else {
      this.io.to(room.code).volatile.emit('battle:snapshot', packet);
    }
  }

  private serializeRoomForSlot(room: RoomInstance, viewerSlot: 0 | 1): RoomStatePayload {
    const bothLocked = Boolean(room.slots[0]?.romLocked && room.slots[1]?.romLocked);
    const hideOtherDuringSelect = room.phase === 'ROM_SELECT' && !bothLocked;

    const participants = ([0, 1] as const).map((slot) => {
      const p = room.slots[slot];
      if (!p) {
        return {
          slot,
          present: false,
          name: '',
          isCpu: false,
          ready: false,
          connected: false,
          romLocked: false,
          selectedRom: null,
        };
      }
      const canRevealRom = !hideOtherDuringSelect || slot === viewerSlot;
      return {
        slot,
        present: true,
        name: p.name,
        isCpu: p.isCpu,
        ready: p.ready,
        connected: p.connected,
        romLocked: p.romLocked,
        selectedRom: canRevealRom ? p.selectedRom : null,
      };
    });

    return {
      roomCode: room.code,
      phase: room.phase,
      mySlot: viewerSlot,
      hostSlot: room.hostSlot,
      gameRomId: room.gameRomId,
      gameSelectMode: room.gameSelectMode,
      gameVotes: [...room.gameVotes] as [GameRomId | null, GameRomId | null],
      mapId: room.mapId,
      isPublic: room.isPublic,
      isQuickMatch: room.isQuickMatch,
      roundsToWin: room.roundsToWin,
      matchTimePreset: room.matchTimePreset,
      roundDurationSec: room.roundDurationSec,
      runStageId: room.runStageId,
      runMonsterType: room.runMonsterType,
      runMode: room.runMode,
      cpuFillEnabled: room.cpuFillEnabled,
      cpuDifficulty: room.cpuDifficulty,
      participants,
      round: room.round,
      roundsWon: [...room.roundsWon] as [number, number],
      countdownSec: room.countdownSec,
      romChangeTimer: Math.max(0, Math.ceil(room.phaseTimer)),
      romChangeEligible: room.romChangeEligible,
      lastWinner: room.lastWinner,
      matchWinner: room.matchWinner,
    };
  }
}
