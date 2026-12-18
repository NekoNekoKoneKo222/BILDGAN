import { io, Socket } from 'socket.io-client';
import {
  CpuDifficulty,
  FusedRules,
  GameRomId,
  GameSelectMode,
  GameSnapshot,
  MapId,
  MatchTimePreset,
  PlayerInput,
  RomId,
  RunMode,
  RunMonsterType,
  RunStageId,
} from '../game/types';
import type { OpenRoomSummary, RoomStatePayload, WireSnapshotPacket } from '../server/roomManager';

export interface SocketHandlers {
  onConnect: () => void;
  onDisconnect: () => void;
  onRoomJoined: (info: { roomCode: string; slot: 0 | 1; token: string }) => void;
  onRoomState: (state: RoomStatePayload) => void;
  onOpenRooms: (rooms: OpenRoomSummary[]) => void;
  onRoomLeft: () => void;
  onRoomError: (message: string) => void;
  onSnapshot: (data: { snapshot: GameSnapshot; lastSeq: [number, number] }) => void;
  onPing: (ms: number) => void;
}

class SocketClient {
  private socket: Socket | null = null;
  private handlers: Partial<SocketHandlers> = {};
  private pingTimer: number | null = null;
  private savedSession: { roomCode: string; token: string } | null = null;
  private cachedRules: FusedRules | null = null;
  private cachedMazeGrid: number[][] | undefined = undefined;

  public connect(handlers: Partial<SocketHandlers>): void {
    this.handlers = handlers;
    if (this.socket) {
      if (!this.socket.connected) this.socket.connect();
      return;
    }

    // Prefer direct WebSocket transport for <=20ms multiplayer latency
    this.socket = io({
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 400,
      reconnectionDelayMax: 2500,
    });

    this.socket.on('connect', () => {
      this.handlers.onConnect?.();
      if (this.savedSession) {
        this.socket?.emit('room:rejoin', this.savedSession);
      }
      this.socket?.emit('room:list_open');
      this.startPingLoop();
    });

    this.socket.on('disconnect', () => {
      this.handlers.onDisconnect?.();
    });

    this.socket.on('room:joined', (info: { roomCode: string; slot: 0 | 1; token: string }) => {
      this.cachedRules = null;
      this.cachedMazeGrid = undefined;
      this.savedSession = { roomCode: info.roomCode, token: info.token };
      try {
        sessionStorage.setItem('rommix_session', JSON.stringify(this.savedSession));
      } catch {
        // ignore storage errors
      }
      this.handlers.onRoomJoined?.(info);
    });

    this.socket.on('room:rejoin_failed', () => {
      this.clearSavedSession();
      this.handlers.onRoomLeft?.();
    });

    this.socket.on('room:state', (state: RoomStatePayload) => {
      this.handlers.onRoomState?.(state);
    });

    this.socket.on('room:open_list', (rooms: OpenRoomSummary[]) => {
      this.handlers.onOpenRooms?.(rooms);
    });

    this.socket.on('room:left', () => {
      this.cachedRules = null;
      this.cachedMazeGrid = undefined;
      this.clearSavedSession();
      this.handlers.onRoomLeft?.();
    });

    this.socket.on('room:error', (err: { message?: string }) => {
      this.handlers.onRoomError?.(err?.message ?? '通信エラー');
    });

    this.socket.on('battle:snapshot', (packet: WireSnapshotPacket) => {
      if (packet.snapshot.rules) {
        this.cachedRules = packet.snapshot.rules;
      }
      if (packet.snapshot.mazeGrid) {
        this.cachedMazeGrid = packet.snapshot.mazeGrid;
      }
      if (!this.cachedRules) return;
      const fullSnapshot: GameSnapshot = {
        ...packet.snapshot,
        mazeGrid: packet.snapshot.mazeGrid ?? this.cachedMazeGrid,
        rules: packet.snapshot.rules ?? this.cachedRules,
      };
      this.handlers.onSnapshot?.({
        snapshot: fullSnapshot,
        lastSeq: packet.lastSeq,
      });
    });

    this.socket.on('ping:res', (sentAt: number) => {
      const rtt = Math.max(1, Date.now() - sentAt);
      this.handlers.onPing?.(rtt);
    });
  }

  public clearSavedSession(): void {
    this.savedSession = null;
    try {
      sessionStorage.removeItem('rommix_session');
    } catch {
      // ignore
    }
  }

  private startPingLoop(): void {
    if (this.pingTimer !== null) window.clearInterval(this.pingTimer);
    this.pingTimer = window.setInterval(() => {
      if (this.socket?.connected) {
        this.socket.emit('ping:req', Date.now());
      }
    }, 2000);
  }

  public quickMatch(name: string): void {
    this.socket?.emit('room:quick_match', { name });
  }

  public requestOpenRooms(): void {
    this.socket?.emit('room:list_open');
  }

  public createRoom(
    name: string,
    opts?: {
      isPublic?: boolean;
      roundsToWin?: number;
      gameRomId?: GameRomId;
      gameSelectMode?: GameSelectMode;
    }
  ): void {
    this.socket?.emit('room:create', { name, ...opts });
  }

  public joinRoom(roomCode: string, name: string): void {
    this.socket?.emit('room:join', { roomCode, name });
  }

  public leaveRoom(): void {
    this.cachedRules = null;
    this.cachedMazeGrid = undefined;
    this.clearSavedSession();
    this.socket?.emit('room:leave');
  }

  public setReady(ready: boolean): void {
    this.socket?.emit('room:ready', { ready });
  }

  public updateConfig(cfg: {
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
  }): void {
    this.socket?.emit('room:config', cfg);
  }

  public addCpu(): void {
    this.socket?.emit('room:add_cpu');
  }

  public removeCpu(): void {
    this.socket?.emit('room:remove_cpu');
  }

  public startMatch(): void {
    this.socket?.emit('room:start_match');
  }

  public selectGameRom(gameRomId: GameRomId, lock: boolean): void {
    this.socket?.emit('game:select', { gameRomId, lock });
  }

  public selectRom(romId: RomId, lock: boolean): void {
    this.socket?.emit('rom:select', { romId, lock });
  }

  public sendInput(inp: PlayerInput): void {
    if (this.socket?.connected) {
      this.socket.volatile.emit('battle:input', inp);
    }
  }

  public rematch(): void {
    this.socket?.emit('room:rematch');
  }

  public returnToLobby(): void {
    this.socket?.emit('room:return_lobby');
  }

  public disconnect(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    this.socket?.disconnect();
    this.socket = null;
  }
}

export const socketClient = new SocketClient();
