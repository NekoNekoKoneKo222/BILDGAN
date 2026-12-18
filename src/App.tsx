import React, { useCallback, useEffect, useRef, useState } from 'react';
import { soundEngine } from './audio/soundEngine';
import { HandheldConsole, VirtualPadState } from './components/HandheldConsole';
import { SidePanels } from './components/SidePanels';
import { CpuController } from './game/cpuAi';
import { GameEngine, createEmptyInput } from './game/engine';
import { fuseRoms } from './game/fusion';
import { GAME_ROMS, GAME_ROM_MAP } from './game/gameRoms';
import { LcdMenuState, PixelRenderer } from './game/renderer';
import { ROM_MODULES } from './game/roms';
import { loadSettings, saveSettings } from './game/settings';
import {
  CpuDifficulty,
  FIXED_DT,
  FusionCombinationRecord,
  GameRomId,
  GameSettings,
  GameSnapshot,
  MapId,
  MatchTimePreset,
  PlayerInput,
  ROM_CHANGE_DURATION_SEC,
  RomId,
  RunMode,
  RunMonsterType,
  RunStageId,
  SERVER_DT,
  SERVER_TICK_MS,
} from './game/types';
import { socketClient } from './network/socketClient';
import type { OpenRoomSummary, RoomStatePayload } from './server/roomManager';

type PlayMode = 'NONE' | 'CPU' | 'LOCAL' | 'LAB' | 'LINK';

const TITLE_ITEMS = [
  'LINK BATTLE',
  'CPU BATTLE',
  'LOCAL BATTLE',
  'GENRE FUSION',
  'RANDOM FUSION',
  'FUSION LAB',
  'GAME ROM LIBRARY',
  'RULE ROM LIBRARY',
  'SETTINGS',
];

const FAVORITES_KEY = 'rommix_v2_favorites';
const HISTORY_KEY = 'rommix_v2_history';
const RECENT_GAMES_KEY = 'rommix_v2_recent_games';

function loadStoredRecords(key: string): FusionCombinationRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 20) : [];
  } catch {
    return [];
  }
}

function saveStoredRecords(key: string, list: FusionCombinationRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(list.slice(0, 20)));
  } catch {
    // ignore storage errors
  }
}

function loadRecentGames(): GameRomId[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(RECENT_GAMES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed.slice(0, 50) as GameRomId[]) : [];
  } catch {
    return [];
  }
}

function saveRecentGames(list: GameRomId[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(RECENT_GAMES_KEY, JSON.stringify(list.slice(0, 50)));
  } catch {
    // ignore
  }
}

const EMPTY_PAD: VirtualPadState = {
  left: false,
  right: false,
  up: false,
  down: false,
  a: false,
  b: false,
  select: false,
  start: false,
};

export default function App() {
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [mode, setMode] = useState<PlayMode>('NONE');
  const [selectedGameRom, setSelectedGameRom] = useState<GameRomId>('GAME_001');
  const [selectedMap, setSelectedMap] = useState<MapId>('CLASSIC_ARENA');
  const [cpuDifficulty, setCpuDifficulty] = useState<CpuDifficulty>('NORMAL');
  const [matchTimePreset, setMatchTimePreset] = useState<MatchTimePreset>('NORMAL');
  const [customRoundSec, setCustomRoundSec] = useState<number>(60);
  const [runStageId, setRunStageId] = useState<RunStageId>('LABORATORY');
  const [runMonsterType, setRunMonsterType] = useState<RunMonsterType>('CHASER');
  const [runMode, setRunMode] = useState<RunMode>('NORMAL');
  const [runMonsterAiEnabled, setRunMonsterAiEnabled] = useState<boolean>(true);
  const [genreFusionOpponent, setGenreFusionOpponent] = useState<'CPU' | 'LOCAL'>('CPU');

  // Local/CPU/Lab ROM selection state
  const [p1Rom, setP1Rom] = useState<RomId>('ROM_001');
  const [p2Rom, setP2Rom] = useState<RomId>('ROM_002');
  const [localSelectTurn, setLocalSelectTurn] = useState<1 | 2>(1);

  // ROM Lab state & history/favorites
  const [labHp, setLabHp] = useState<number>(3);
  const [labGameSpeed, setLabGameSpeed] = useState<number>(1.0);
  const [labHasCpu, setLabHasCpu] = useState<boolean>(true);
  const [labShowHitboxes, setLabShowHitboxes] = useState<boolean>(false);
  const [labShowPath, setLabShowPath] = useState<boolean>(false);
  const [favorites, setFavorites] = useState<FusionCombinationRecord[]>(() =>
    loadStoredRecords(FAVORITES_KEY)
  );
  const [history, setHistory] = useState<FusionCombinationRecord[]>(() =>
    loadStoredRecords(HISTORY_KEY)
  );
  const [recentGames, setRecentGames] = useState<GameRomId[]>(() => loadRecentGames());

  // Online Link Battle state
  const [playerName, setPlayerName] = useState<string>('PLAYER');
  const [roomInput, setRoomInput] = useState<string>('');
  const [roomState, setRoomState] = useState<RoomStatePayload | null>(null);
  const [openRooms, setOpenRooms] = useState<OpenRoomSummary[]>([]);
  const [linkConnected, setLinkConnected] = useState<boolean>(false);
  const [pingMs, setPingMs] = useState<number>(0);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [reconnecting, setReconnecting] = useState<boolean>(false);
  const pendingInviteRoomRef = useRef<string | null>(
    typeof window !== 'undefined'
      ? (() => {
          const code = new URLSearchParams(window.location.search).get('room');
          return code && /^\d{6}$/.test(code) ? code : null;
        })()
      : null
  );

  // UI Sync Snapshot for side panels
  const [uiSnapshot, setUiSnapshot] = useState<GameSnapshot | null>(null);
  const [padState, setPadState] = useState<VirtualPadState>(EMPTY_PAD);

  // Screen State
  const [menuScreen, setMenuScreen] = useState<LcdMenuState['screen']>('BOOT');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const consoleContainerRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<PixelRenderer>(new PixelRenderer());
  const localEngineRef = useRef<GameEngine | null>(null);
  const cpuAiRef = useRef<CpuController>(new CpuController());
  const remoteSnapshotRef = useRef<GameSnapshot | null>(null);
  const prevRemoteSnapshotRef = useRef<GameSnapshot | null>(null);
  const lastSnapTimeRef = useRef<number>(performance.now());

  // Live mutable refs for 60fps loop
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const roomStateRef = useRef(roomState);
  roomStateRef.current = roomState;
  const selectedGameRomRef = useRef(selectedGameRom);
  selectedGameRomRef.current = selectedGameRom;

  const lcdMenuRef = useRef<LcdMenuState>({
    screen: 'BOOT',
    bootProgress: 0,
    cursor: 0,
    subCursor: 0,
    titleItems: TITLE_ITEMS,
    gameCursor: 0,
    selectedGameRom: 'GAME_001',
    gameSelectMode: 'HOST',
    gameVotes: [null, null],
    romCursor: 0,
    selectedSlot1: 'ROM_001',
    selectedSlot2: 'ROM_002',
    slot1Locked: false,
    slot2Locked: false,
    countdownNum: 3,
    fusionProgress: 0,
    romChangeTimer: ROM_CHANGE_DURATION_SEC,
    romChangeTargetPlayer: null,
    isLocalSplitMode: false,
    viewerId: 0,
    showHitboxes: false,
  });

  // Inputs (Keyboard + Touch Pad)
  const keyDownSet = useRef<Set<string>>(new Set());
  const touchPadRef = useRef<VirtualPadState>(EMPTY_PAD);
  const prevCombinedRef = useRef<VirtualPadState>(EMPTY_PAD);
  const inputSeqRef = useRef<number>(0);
  const aimPosRef = useRef<{ x: number; y: number; at: number } | null>(null);

  // Phase timers for offline modes (CPU/LOCAL/LAB)
  const offlinePhaseTimerRef = useRef<number>(0);
  const romChangeLoserRef = useRef<0 | 1 | 'BOTH' | null>(null);

  const pushRecentGame = useCallback((gameRomId: GameRomId) => {
    setRecentGames((prev) => {
      const next = [gameRomId, ...prev.filter((g) => g !== gameRomId)].slice(0, 50);
      saveRecentGames(next);
      return next;
    });
  }, []);

  const pushHistory = useCallback((gameRomId: GameRomId, r1: RomId, r2: RomId) => {
    pushRecentGame(gameRomId);
    const fused = fuseRoms(r1, r2, [], gameRomId);
    const rec: FusionCombinationRecord = {
      gameRomId,
      rule1: r1,
      rule2: r2,
      title: fused.generatedTitle,
      timestamp: Date.now(),
    };
    setHistory((prev) => {
      if (
        prev[0] &&
        prev[0].gameRomId === rec.gameRomId &&
        prev[0].rule1 === rec.rule1 &&
        prev[0].rule2 === rec.rule2
      ) {
        return prev;
      }
      const next = [rec, ...prev].slice(0, 12);
      saveStoredRecords(HISTORY_KEY, next);
      return next;
    });
  }, [pushRecentGame]);

  const updateSettings = useCallback((next: GameSettings) => {
    setSettings(next);
    saveSettings(next);
    soundEngine.setVolumes(next.bgmVolume, next.seVolume);
  }, []);

  useEffect(() => {
    soundEngine.setVolumes(settings.bgmVolume, settings.seVolume);
  }, [settings.bgmVolume, settings.seVolume]);

  // Boot sequence timer
  useEffect(() => {
    const start = performance.now();
    let chimed = false;
    const id = window.setInterval(() => {
      const elapsed = (performance.now() - start) / 1400;
      if (elapsed >= 0.65 && !chimed) {
        chimed = true;
        soundEngine.playBootChime();
      }
      if (elapsed >= 1) {
        lcdMenuRef.current.bootProgress = 1;
        lcdMenuRef.current.screen = 'TITLE';
        setMenuScreen('TITLE');
        window.clearInterval(id);
      } else {
        lcdMenuRef.current.bootProgress = elapsed;
      }
    }, 33);
    return () => window.clearInterval(id);
  }, []);

  // Connect Socket.IO once for LINK BATTLE
  useEffect(() => {
    socketClient.connect({
      onConnect: () => {
        setLinkConnected(true);
        setReconnecting(false);
        setLinkError(null);
        if (pendingInviteRoomRef.current) {
          const code = pendingInviteRoomRef.current;
          pendingInviteRoomRef.current = null;
          setMode('LINK');
          lcdMenuRef.current.screen = 'LINK_MENU';
          setMenuScreen('LINK_MENU');
          socketClient.joinRoom(code, playerName);
        }
      },
      onDisconnect: () => {
        setLinkConnected(false);
        if (roomStateRef.current) {
          setReconnecting(true);
        }
      },
      onOpenRooms: (rooms) => {
        setOpenRooms(rooms);
      },
      onRoomJoined: () => {
        setLinkError(null);
      },
      onRoomError: (msg) => {
        setLinkError(msg);
      },
      onRoomLeft: () => {
        setRoomState(null);
        setReconnecting(false);
        remoteSnapshotRef.current = null;
        if (modeRef.current === 'LINK') {
          setMode('NONE');
          lcdMenuRef.current.screen = 'TITLE';
          setMenuScreen('TITLE');
          soundEngine.startBgm('TITLE');
        }
      },
      onRoomState: (state) => {
        const prevPhase = roomStateRef.current?.phase;
        setRoomState(state);
        setMode('LINK');
        setSelectedGameRom(state.gameRomId);

        const m = lcdMenuRef.current;
        m.viewerId = state.mySlot;
        m.roomCode = state.roomCode;
        m.selectedGameRom = state.gameRomId;
        m.gameSelectMode = state.gameSelectMode;
        m.gameVotes = state.gameVotes;
        const gIdx = GAME_ROMS.findIndex((g) => g.id === state.gameRomId);
        if (gIdx >= 0) m.gameCursor = gIdx;

        m.selectedSlot1 = state.participants[0]?.selectedRom ?? null;
        m.selectedSlot2 = state.participants[1]?.selectedRom ?? null;
        m.slot1Locked = state.participants[0]?.romLocked ?? false;
        m.slot2Locked = state.participants[1]?.romLocked ?? false;

        // Sync local romCursor to player's actual selectedRom on entering select/change
        const myRom = state.participants[state.mySlot]?.selectedRom;
        if (myRom && (prevPhase !== state.phase)) {
          const rIdx = ROM_MODULES.findIndex((r) => r.id === myRom);
          if (rIdx >= 0) m.romCursor = rIdx;
        }

        m.countdownNum = state.countdownSec;
        m.romChangeTimer = state.romChangeTimer;
        m.romChangeTargetPlayer = state.romChangeEligible;
        m.isLocalSplitMode = false;

        if (state.phase === 'LOBBY') {
          m.screen = 'LINK_MENU';
          setMenuScreen('LINK_MENU');
          soundEngine.startBgm('TITLE');
        } else if (state.phase === 'GAME_SELECT') {
          m.screen = 'GAME_SELECT';
          setMenuScreen('GAME_SELECT');
        } else if (state.phase === 'ROM_SELECT') {
          m.screen = 'ROM_SELECT';
          setMenuScreen('ROM_SELECT');
        } else if (state.phase === 'FUSION') {
          const s1 = state.participants[0]?.selectedRom ?? 'ROM_001';
          const s2 = state.participants[1]?.selectedRom ?? 'ROM_002';
          const fused = fuseRoms(s1, s2, [], state.gameRomId);
          m.fusionGeneratedTitle = fused.generatedTitle;
          m.fusionVictoryText = fused.victoryDescription;
          if (prevPhase !== 'FUSION') {
            m.fusionProgress = 0;
            soundEngine.playFusionComplete();
            pushHistory(state.gameRomId, s1, s2);
          }
          m.screen = 'FUSION';
          setMenuScreen('FUSION');
        } else if (state.phase === 'COUNTDOWN') {
          m.screen = 'COUNTDOWN';
          setMenuScreen('COUNTDOWN');
        } else if (state.phase === 'BATTLE') {
          m.screen = 'BATTLE';
          setMenuScreen('BATTLE');
          soundEngine.startBgm('BATTLE');
        } else if (state.phase === 'ROUND_RESULT') {
          m.screen = 'ROUND_RESULT';
          setMenuScreen('ROUND_RESULT');
        } else if (state.phase === 'ROM_CHANGE') {
          m.screen = 'ROM_CHANGE';
          setMenuScreen('ROM_CHANGE');
        } else if (state.phase === 'MATCH_RESULT') {
          m.screen = 'MATCH_RESULT';
          setMenuScreen('MATCH_RESULT');
          soundEngine.startBgm('TITLE');
        }
      },
      onSnapshot: ({ snapshot }) => {
        prevRemoteSnapshotRef.current = remoteSnapshotRef.current;
        remoteSnapshotRef.current = snapshot;
        lastSnapTimeRef.current = performance.now();
        setUiSnapshot(snapshot);
        for (const ev of snapshot.events) {
          soundEngine.playEvent(ev.type);
        }
      },
      onPing: (ms) => {
        setPingMs(ms);
      },
    });
    return () => socketClient.disconnect();
  }, [playerName, pushHistory]);

  const navigateScreen = useCallback((scr: LcdMenuState['screen']) => {
    lcdMenuRef.current.screen = scr;
    setMenuScreen(scr);
  }, []);

  const backToTitle = useCallback(() => {
    if (modeRef.current === 'LINK' && roomStateRef.current) {
      socketClient.leaveRoom();
      setRoomState(null);
    }
    localEngineRef.current = null;
    remoteSnapshotRef.current = null;
    setUiSnapshot(null);
    setMode('NONE');
    lcdMenuRef.current.slot1Locked = false;
    lcdMenuRef.current.slot2Locked = false;
    lcdMenuRef.current.isLocalSplitMode = false;
    lcdMenuRef.current.viewerId = 0;
    navigateScreen('TITLE');
    soundEngine.startBgm('TITLE');
  }, [navigateScreen]);

  const startOfflineFusion = useCallback(
    (
      slot1: RomId,
      slot2: RomId,
      targetMode: 'CPU' | 'LOCAL' | 'LAB',
      round = 1,
      roundsWon: [number, number] = [0, 0],
      gameRomOverride?: GameRomId
    ) => {
      const activeGameRom = gameRomOverride ?? selectedGameRomRef.current;
      const defaultRounds = GAME_ROM_MAP[activeGameRom]?.defaultRoundsToWin ?? 1;
      const durationSec =
        matchTimePreset === 'QUICK'
          ? 35
          : matchTimePreset === 'LONG'
          ? 120
          : matchTimePreset === 'CUSTOM'
          ? customRoundSec
          : undefined;

      if (!localEngineRef.current || round === 1) {
        localEngineRef.current = new GameEngine({
          gameRomId: activeGameRom,
          mapId: selectedMap,
          slot1,
          slot2,
          round,
          roundsWon,
          roundsToWin: defaultRounds,
          roundDurationOverride: durationSec,
          gameSpeed: targetMode === 'LAB' ? labGameSpeed : 1.0,
          p1Name: 'P1',
          p2Name: targetMode === 'CPU' ? `CPU-${cpuDifficulty}` : targetMode === 'LAB' ? (labHasCpu ? 'CPU-LAB' : 'DUMMY') : 'P2',
          p1Cpu: false,
          p2Cpu: targetMode === 'CPU' || (targetMode === 'LAB' && labHasCpu),
          seed: Date.now() & 0x7fffffff,
          overrideMaxHp: targetMode === 'LAB' ? labHp : undefined,
          runStageId,
          runMonsterType,
          runMode,
          runMonsterAiEnabled: targetMode === 'LAB' ? runMonsterAiEnabled : true,
          shooterAimMode: settingsRef.current.shooterAimMode,
        });
      } else {
        localEngineRef.current.round = round;
        localEngineRef.current.roundsWon = roundsWon;
        localEngineRef.current.gameSpeed = targetMode === 'LAB' ? labGameSpeed : 1.0;
        localEngineRef.current.shooterAimMode = settingsRef.current.shooterAimMode;
        localEngineRef.current.resetForNextRound(slot1, slot2);
      }

      const fused = fuseRoms(slot1, slot2, [], activeGameRom);
      const m = lcdMenuRef.current;
      m.selectedGameRom = activeGameRom;
      m.selectedSlot1 = slot1;
      m.selectedSlot2 = slot2;
      m.slot1Locked = true;
      m.slot2Locked = true;
      m.isLocalSplitMode = targetMode === 'LOCAL';
      m.showHitboxes = targetMode === 'LAB' ? labShowHitboxes : false;
      m.showMonsterPath = targetMode === 'LAB' ? labShowPath : false;
      m.fusionProgress = 0;
      m.fusionGeneratedTitle = fused.generatedTitle;
      m.fusionVictoryText = fused.victoryDescription;

      pushHistory(activeGameRom, slot1, slot2);

      if (targetMode === 'LAB') {
        m.screen = 'BATTLE';
        setMenuScreen('BATTLE');
        setUiSnapshot(localEngineRef.current.getSnapshot());
        soundEngine.playFusionComplete();
        soundEngine.startBgm('BATTLE');
      } else {
        offlinePhaseTimerRef.current = 2.2;
        m.screen = 'FUSION';
        setMenuScreen('FUSION');
        soundEngine.playFusionComplete();
      }
    },
    [
      cpuDifficulty,
      customRoundSec,
      labGameSpeed,
      labHasCpu,
      labHp,
      labShowHitboxes,
      labShowPath,
      matchTimePreset,
      pushHistory,
      runMode,
      runMonsterAiEnabled,
      runMonsterType,
      runStageId,
      selectedMap,
    ]
  );

  // CRITICAL BUG FIX: honor explicitRomId OR current participant.selectedRom OR synced cursor — NEVER blindly default to ROM_001!
  const lockCurrentRomSelection = useCallback(
    (explicitRomId?: RomId) => {
      const curMode = modeRef.current;
      const m = lcdMenuRef.current;

      if (curMode === 'LINK') {
        const rs = roomStateRef.current;
        const mySlot = rs?.mySlot ?? 0;
        const serverCurrent = rs?.participants[mySlot]?.selectedRom as RomId | null;
        const chosen =
          explicitRomId ??
          serverCurrent ??
          ROM_MODULES[m.romCursor]?.id ??
          'ROM_001';
        const idx = ROM_MODULES.findIndex((r) => r.id === chosen);
        if (idx >= 0) m.romCursor = idx;
        socketClient.selectRom(chosen, true);
        return;
      }

      const chosen =
        explicitRomId ??
        ROM_MODULES[m.romCursor]?.id ??
        (localSelectTurn === 2 && curMode === 'LOCAL' ? p2Rom : p1Rom);

      if (m.screen === 'ROM_SELECT') {
        if (curMode === 'CPU') {
          const cpuPick = ROM_MODULES[Math.floor(Math.random() * ROM_MODULES.length)].id;
          setP1Rom(chosen);
          setP2Rom(cpuPick);
          startOfflineFusion(chosen, cpuPick, 'CPU', 1, [0, 0]);
        } else if (curMode === 'LOCAL') {
          if (localSelectTurn === 1) {
            setP1Rom(chosen);
            m.selectedSlot1 = chosen;
            m.slot1Locked = true;
            setLocalSelectTurn(2);
            soundEngine.playEvent('select');
          } else {
            const firstSlot = (m.selectedSlot1 ?? p1Rom) as RomId;
            setP2Rom(chosen);
            m.selectedSlot2 = chosen;
            m.slot2Locked = true;
            setLocalSelectTurn(1);
            startOfflineFusion(firstSlot, chosen, 'LOCAL', 1, [0, 0]);
          }
        }
      } else if (m.screen === 'ROM_CHANGE') {
        const loser = romChangeLoserRef.current;
        let next1 = (m.selectedSlot1 ?? p1Rom) as RomId;
        let next2 = (m.selectedSlot2 ?? p2Rom) as RomId;
        if (loser === 0) {
          next1 = chosen;
          setP1Rom(chosen);
        } else if (loser === 1) {
          next2 = chosen;
          setP2Rom(chosen);
        } else if (loser === 'BOTH') {
          if (curMode === 'LOCAL' && localSelectTurn === 1) {
            setP1Rom(chosen);
            m.selectedSlot1 = chosen;
            m.slot1Locked = true;
            setLocalSelectTurn(2);
            return;
          }
          next1 = curMode === 'LOCAL' ? next1 : chosen;
          next2 = curMode === 'LOCAL' ? chosen : ROM_MODULES[Math.floor(Math.random() * ROM_MODULES.length)].id;
          setP1Rom(next1);
          setP2Rom(next2);
          setLocalSelectTurn(1);
        }
        const nextRound = (localEngineRef.current?.round ?? 1) + 1;
        const rw = localEngineRef.current?.roundsWon ?? [0, 0];
        startOfflineFusion(next1, next2, curMode === 'LOCAL' ? 'LOCAL' : 'CPU', nextRound, rw);
      }
    },
    [localSelectTurn, p1Rom, p2Rom, startOfflineFusion]
  );

  const triggerRandomFusion = useCallback(() => {
    soundEngine.unlock();
    const g = GAME_ROMS[Math.floor(Math.random() * GAME_ROMS.length)].id;
    const r1 = ROM_MODULES[Math.floor(Math.random() * ROM_MODULES.length)].id;
    const r2 = ROM_MODULES[Math.floor(Math.random() * ROM_MODULES.length)].id;
    setSelectedGameRom(g);
    setP1Rom(r1);
    setP2Rom(r2);
    setMode('CPU');
    localEngineRef.current = null;
    startOfflineFusion(r1, r2, 'CPU', 1, [0, 0], g);
  }, [startOfflineFusion]);

  const handleMenuInput = useCallback(
    (pressed: VirtualPadState) => {
      const m = lcdMenuRef.current;

      if (m.screen === 'TITLE') {
        if (pressed.up) {
          m.cursor = (m.cursor - 1 + TITLE_ITEMS.length) % TITLE_ITEMS.length;
          soundEngine.playEvent('select');
        }
        if (pressed.down) {
          m.cursor = (m.cursor + 1) % TITLE_ITEMS.length;
          soundEngine.playEvent('select');
        }
        if (pressed.a || pressed.start) {
          soundEngine.unlock();
          soundEngine.startBgm('TITLE');
          soundEngine.playEvent('select');
          const choice = TITLE_ITEMS[m.cursor];
          if (choice === 'LINK BATTLE') {
            setMode('LINK');
            navigateScreen('LINK_MENU');
          } else if (choice === 'CPU BATTLE') {
            setMode('CPU');
            navigateScreen('CPU_SETUP');
          } else if (choice === 'LOCAL BATTLE') {
            setMode('LOCAL');
            navigateScreen('LOCAL_SETUP');
          } else if (choice === 'GENRE FUSION') {
            setMode('CPU');
            navigateScreen('GENRE_FUSION');
          } else if (choice === 'RANDOM FUSION') {
            triggerRandomFusion();
          } else if (choice === 'FUSION LAB') {
            setMode('LAB');
            navigateScreen('ROM_LAB_SETUP');
          } else if (choice === 'GAME ROM LIBRARY') {
            navigateScreen('GAME_LIBRARY');
          } else if (choice === 'RULE ROM LIBRARY') {
            navigateScreen('ROM_LIBRARY');
          } else if (choice === 'SETTINGS') {
            navigateScreen('SETTINGS');
          }
        }
        return;
      }

      if (m.screen === 'GAME_SELECT') {
        if (pressed.left) {
          m.gameCursor = (m.gameCursor - 1 + GAME_ROMS.length) % GAME_ROMS.length;
          soundEngine.playEvent('select');
        }
        if (pressed.right) {
          m.gameCursor = (m.gameCursor + 1) % GAME_ROMS.length;
          soundEngine.playEvent('select');
        }
        if (pressed.up) {
          m.gameCursor = (m.gameCursor - 5 + GAME_ROMS.length) % GAME_ROMS.length;
          soundEngine.playEvent('select');
        }
        if (pressed.down) {
          m.gameCursor = (m.gameCursor + 5) % GAME_ROMS.length;
          soundEngine.playEvent('select');
        }
        const pickedGame = GAME_ROMS[m.gameCursor];
        if (pickedGame) {
          m.selectedGameRom = pickedGame.id;
          setSelectedGameRom(pickedGame.id);
          if (modeRef.current === 'LINK') {
            socketClient.selectGameRom(pickedGame.id, false);
          }
        }
        if (pressed.a || pressed.start) {
          if (modeRef.current === 'LINK' && pickedGame) {
            socketClient.selectGameRom(pickedGame.id, true);
          } else if (pickedGame) {
            m.slot1Locked = false;
            m.slot2Locked = false;
            navigateScreen('ROM_SELECT');
          }
        }
        if (pressed.b && modeRef.current !== 'LINK') {
          backToTitle();
        }
        return;
      }

      if (m.screen === 'ROM_SELECT' || m.screen === 'ROM_CHANGE') {
        if (pressed.left) {
          m.romCursor = (m.romCursor - 1 + ROM_MODULES.length) % ROM_MODULES.length;
          soundEngine.playEvent('select');
        }
        if (pressed.right) {
          m.romCursor = (m.romCursor + 1) % ROM_MODULES.length;
          soundEngine.playEvent('select');
        }
        if (pressed.up) {
          m.romCursor = (m.romCursor - 5 + ROM_MODULES.length) % ROM_MODULES.length;
          soundEngine.playEvent('select');
        }
        if (pressed.down) {
          m.romCursor = (m.romCursor + 5) % ROM_MODULES.length;
          soundEngine.playEvent('select');
        }
        const picked = ROM_MODULES[m.romCursor];
        if (picked && (pressed.left || pressed.right || pressed.up || pressed.down)) {
          if (modeRef.current === 'LINK') {
            const slot = roomStateRef.current?.mySlot ?? 0;
            if (slot === 0) m.selectedSlot1 = picked.id;
            else m.selectedSlot2 = picked.id;
            socketClient.selectRom(picked.id, false);
          } else if (m.screen === 'ROM_SELECT') {
            if (modeRef.current === 'LOCAL' && localSelectTurn === 2) {
              setP2Rom(picked.id);
              m.selectedSlot2 = picked.id;
            } else {
              setP1Rom(picked.id);
              m.selectedSlot1 = picked.id;
            }
          }
        }
        if (pressed.a || pressed.start) {
          lockCurrentRomSelection(picked?.id);
        }
        if (pressed.b && m.screen === 'ROM_SELECT' && modeRef.current !== 'LINK') {
          backToTitle();
        }
        return;
      }

      if (m.screen === 'MATCH_RESULT') {
        if (pressed.a || pressed.start) {
          if (modeRef.current === 'LINK') {
            socketClient.rematch();
          } else if (modeRef.current === 'CPU' || modeRef.current === 'LOCAL') {
            m.slot1Locked = false;
            m.slot2Locked = false;
            setLocalSelectTurn(1);
            navigateScreen('ROM_SELECT');
          }
        } else if (pressed.b) {
          backToTitle();
        }
        return;
      }

      if (
        pressed.b &&
        (m.screen === 'CPU_SETUP' ||
          m.screen === 'LOCAL_SETUP' ||
          m.screen === 'GENRE_FUSION' ||
          m.screen === 'ROM_LAB_SETUP' ||
          m.screen === 'GAME_LIBRARY' ||
          m.screen === 'ROM_LIBRARY' ||
          m.screen === 'SETTINGS' ||
          (m.screen === 'LINK_MENU' && !roomStateRef.current))
      ) {
        backToTitle();
      }
    },
    [backToTitle, localSelectTurn, lockCurrentRomSelection, navigateScreen, triggerRandomFusion]
  );

  // Keyboard Listeners + Safe blur clearing
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      soundEngine.unlock();
      keyDownSet.current.add(e.code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keyDownSet.current.delete(e.code);
    };

    const onBlur = () => {
      keyDownSet.current.clear();
      touchPadRef.current = EMPTY_PAD;
      aimPosRef.current = null;
      setPadState(EMPTY_PAD);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  // Main Simulation (50Hz Link / 30Hz Offline) + 60FPS Pixel Render Loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let accumulator = 0;
    let ecoSkip = false;

    const getCombinedP1Pad = (): VirtualPadState => {
      const k = keyDownSet.current;
      const kb = settingsRef.current.keyBindings;
      const tp = touchPadRef.current;

      if (modeRef.current === 'LOCAL' && lcdMenuRef.current.screen === 'BATTLE') {
        return {
          left: k.has('KeyA') || tp.left,
          right: k.has('KeyD') || tp.right,
          up: k.has('KeyW') || tp.up,
          down: k.has('KeyS') || tp.down,
          a: k.has('KeyF') || tp.a,
          b: k.has('KeyG') || tp.b,
          select: k.has('KeyR') || tp.select,
          start: k.has(kb.start) || tp.start,
        };
      }

      return {
        left: k.has(kb.left) || k.has('KeyA') || tp.left,
        right: k.has(kb.right) || k.has('KeyD') || tp.right,
        up: k.has(kb.up) || k.has('KeyW') || tp.up,
        down: k.has(kb.down) || k.has('KeyS') || tp.down,
        a: k.has(kb.a) || tp.a,
        b: k.has(kb.b) || tp.b,
        select: k.has(kb.select) || k.has('ShiftRight') || tp.select,
        start: k.has(kb.start) || tp.start,
      };
    };

    const getLocalP2Input = (seq: number): PlayerInput => {
      const k = keyDownSet.current;
      return {
        seq,
        left: k.has('ArrowLeft'),
        right: k.has('ArrowRight'),
        up: k.has('ArrowUp'),
        down: k.has('ArrowDown'),
        a: k.has('KeyK'),
        b: k.has('KeyL'),
        select: k.has('ShiftRight'),
      };
    };

    const loop = (now: number) => {
      rafId = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      if (settingsRef.current.renderQuality === 'ECO') {
        ecoSkip = !ecoSkip;
        if (ecoSkip) return;
      }

      const curPad = getCombinedP1Pad();
      const prevPad = prevCombinedRef.current;
      const rising: VirtualPadState = {
        left: curPad.left && !prevPad.left,
        right: curPad.right && !prevPad.right,
        up: curPad.up && !prevPad.up,
        down: curPad.down && !prevPad.down,
        a: curPad.a && !prevPad.a,
        b: curPad.b && !prevPad.b,
        select: curPad.select && !prevPad.select,
        start: curPad.start && !prevPad.start,
      };
      prevCombinedRef.current = curPad;

      const m = lcdMenuRef.current;
      if (m.screen !== 'BATTLE' && m.screen !== 'BOOT') {
        if (rising.left || rising.right || rising.up || rising.down || rising.a || rising.b || rising.start) {
          handleMenuInput(rising);
        }
      }

      // Offline FUSION / COUNTDOWN / ROUND_RESULT / ROM_CHANGE state progression
      if (modeRef.current === 'CPU' || modeRef.current === 'LOCAL' || modeRef.current === 'LAB') {
        if (m.screen === 'FUSION') {
          offlinePhaseTimerRef.current -= dt;
          m.fusionProgress = Math.min(1, 1 - offlinePhaseTimerRef.current / 2.2);
          if (offlinePhaseTimerRef.current <= 0) {
            m.screen = 'COUNTDOWN';
            setMenuScreen('COUNTDOWN');
            offlinePhaseTimerRef.current = 2.4;
            m.countdownNum = 3;
          }
        } else if (m.screen === 'COUNTDOWN') {
          offlinePhaseTimerRef.current -= dt;
          m.countdownNum = Math.max(0, Math.ceil(offlinePhaseTimerRef.current / 0.8));
          if (offlinePhaseTimerRef.current <= 0) {
            m.screen = 'BATTLE';
            setMenuScreen('BATTLE');
            soundEngine.startBgm('BATTLE');
          }
        } else if (m.screen === 'ROUND_RESULT') {
          offlinePhaseTimerRef.current -= dt;
          if (offlinePhaseTimerRef.current <= 0) {
            const eng = localEngineRef.current;
            if (eng) {
              const rw = eng.roundsWon;
              if (rw[0] >= eng.roundsToWin || rw[1] >= eng.roundsToWin || eng.matchTimeLeft <= 0) {
                m.screen = 'MATCH_RESULT';
                setMenuScreen('MATCH_RESULT');
                soundEngine.startBgm('TITLE');
              } else {
                if (eng.roundWinner === 0 && modeRef.current === 'CPU') {
                  const cpuNext = ROM_MODULES[Math.floor(Math.random() * ROM_MODULES.length)].id;
                  setP2Rom(cpuNext);
                  startOfflineFusion((m.selectedSlot1 ?? p1Rom) as RomId, cpuNext, 'CPU', eng.round + 1, rw);
                } else {
                  romChangeLoserRef.current = eng.roundWinner === 1 ? 0 : eng.roundWinner === 0 ? 1 : 'BOTH';
                  m.romChangeTimer = ROM_CHANGE_DURATION_SEC;
                  m.slot1Locked = eng.roundWinner === 0;
                  m.slot2Locked = eng.roundWinner === 1;
                  setLocalSelectTurn(eng.roundWinner === 0 ? 2 : 1);
                  m.screen = 'ROM_CHANGE';
                  setMenuScreen('ROM_CHANGE');
                }
              }
            }
          }
        } else if (m.screen === 'ROM_CHANGE') {
          m.romChangeTimer = Math.max(0, m.romChangeTimer - dt);
          if (m.romChangeTimer <= 0) {
            lockCurrentRomSelection();
          }
        }
      } else if (modeRef.current === 'LINK' && m.screen === 'FUSION') {
        m.fusionProgress = Math.min(1, m.fusionProgress + dt / 2.2);
      }

      // Physics & Input Tick (20ms / 50Hz in LINK, 33ms / 30Hz offline)
      const stepDt = modeRef.current === 'LINK' ? SERVER_DT : FIXED_DT;
      accumulator += dt;
      while (accumulator >= stepDt) {
        accumulator -= stepDt;
        inputSeqRef.current++;
        const aimMode = settingsRef.current.shooterAimMode;
        const aimEntry =
          (aimMode === 'MOUSE_AIM' || aimMode === 'TOUCH_DIR') &&
          aimPosRef.current &&
          now - aimPosRef.current.at < 5000
            ? aimPosRef.current
            : null;
        const p1Inp: PlayerInput = {
          seq: inputSeqRef.current,
          left: curPad.left,
          right: curPad.right,
          up: curPad.up,
          down: curPad.down,
          a: curPad.a,
          b: curPad.b,
          select: curPad.select,
          aimX: aimEntry?.x,
          aimY: aimEntry?.y,
        };

        if (modeRef.current === 'LINK' && m.screen === 'BATTLE') {
          socketClient.sendInput(p1Inp);
        } else if (
          (modeRef.current === 'CPU' || modeRef.current === 'LOCAL' || modeRef.current === 'LAB') &&
          m.screen === 'BATTLE' &&
          localEngineRef.current
        ) {
          const eng = localEngineRef.current;
          const snap = eng.getSnapshot();
          let p2Inp = createEmptyInput(inputSeqRef.current);
          if (modeRef.current === 'LOCAL') {
            p2Inp = getLocalP2Input(inputSeqRef.current);
          } else if (modeRef.current === 'CPU' || (modeRef.current === 'LAB' && eng.players[1].isCpu)) {
            p2Inp = cpuAiRef.current.computeInput(snap, 1, cpuDifficulty, FIXED_DT);
          }
          eng.step([p1Inp, p2Inp], FIXED_DT);
          for (const ev of eng.events) {
            soundEngine.playEvent(ev.type);
          }
          const afterSnap = eng.getSnapshot();
          setUiSnapshot(afterSnap);

          if (eng.roundWinner !== null) {
            if (modeRef.current === 'LAB') {
              eng.resetForNextRound();
            } else {
              m.screen = 'ROUND_RESULT';
              setMenuScreen('ROUND_RESULT');
              offlinePhaseTimerRef.current = 2.2;
            }
          }
        }
      }

      // Render 160x144 LCD Frame
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d', { alpha: false });
        if (ctx) {
          ctx.imageSmoothingEnabled = false;
          let snapToDraw: GameSnapshot | null = null;
          if (modeRef.current === 'LINK') {
            snapToDraw = remoteSnapshotRef.current;
            if (snapToDraw && prevRemoteSnapshotRef.current) {
              const alpha = Math.min(1, (now - lastSnapTimeRef.current) / SERVER_TICK_MS);
              const prev = prevRemoteSnapshotRef.current;
              const p0Jump = Math.hypot(snapToDraw.players[0].x - prev.players[0].x, snapToDraw.players[0].y - prev.players[0].y) > 24;
              const p1Jump = Math.hypot(snapToDraw.players[1].x - prev.players[1].x, snapToDraw.players[1].y - prev.players[1].y) > 24;
              snapToDraw = {
                ...snapToDraw,
                players: [
                  p0Jump
                    ? snapToDraw.players[0]
                    : {
                        ...snapToDraw.players[0],
                        x: prev.players[0].x + (snapToDraw.players[0].x - prev.players[0].x) * alpha,
                        y: prev.players[0].y + (snapToDraw.players[0].y - prev.players[0].y) * alpha,
                      },
                  p1Jump
                    ? snapToDraw.players[1]
                    : {
                        ...snapToDraw.players[1],
                        x: prev.players[1].x + (snapToDraw.players[1].x - prev.players[1].x) * alpha,
                        y: prev.players[1].y + (snapToDraw.players[1].y - prev.players[1].y) * alpha,
                      },
                ],
              };
            }
          } else if (localEngineRef.current) {
            snapToDraw = localEngineRef.current.getSnapshot();
          }

          m.reconnecting = reconnecting;
          m.networkStatusLabel =
            modeRef.current === 'LINK' && settingsRef.current.showNetworkInfo
              ? `${pingMs}MS`
              : undefined;

          rendererRef.current.renderFrame(
            ctx,
            settingsRef.current.palette,
            settingsRef.current.lcdGhosting,
            m,
            snapToDraw,
            settingsRef.current.screenShake,
            settingsRef.current.screenFlash
          );
        }
      }
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [cpuDifficulty, handleMenuInput, lockCurrentRomSelection, p1Rom, pingMs, reconnecting, startOfflineFusion]);

  const handleVirtualPadChange = useCallback((next: VirtualPadState) => {
    soundEngine.unlock();
    touchPadRef.current = next;
    setPadState(next);
  }, []);

  const toggleFullscreen = useCallback(() => {
    const el = consoleContainerRef.current ?? document.documentElement;
    if (!document.fullscreenElement) {
      void el.requestFullscreen?.();
    } else {
      void document.exitFullscreen?.();
    }
  }, []);

  const m = lcdMenuRef.current;

  return (
    <div className="min-h-screen bg-[#16181c] text-zinc-100">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-8 px-4 py-6 lg:flex-row lg:items-start lg:justify-center lg:py-10">
        {/* Left / Center Anchor: Tactile Handheld Console */}
        <div className="w-full max-w-[440px] shrink-0">
          <HandheldConsole
            canvasRef={canvasRef}
            consoleContainerRef={consoleContainerRef}
            settings={settings}
            poweredOn={menuScreen !== 'BOOT'}
            linkConnected={linkConnected}
            linkActive={mode === 'LINK'}
            gameRom={m.selectedGameRom}
            gameInserted={
              menuScreen === 'ROM_SELECT' ||
              menuScreen === 'FUSION' ||
              menuScreen === 'COUNTDOWN' ||
              menuScreen === 'BATTLE' ||
              menuScreen === 'ROUND_RESULT' ||
              menuScreen === 'ROM_CHANGE'
            }
            slot1Rom={m.selectedSlot1}
            slot2Rom={m.selectedSlot2}
            slot1Hidden={
              mode === 'LINK' &&
              roomState?.phase === 'ROM_SELECT' &&
              roomState.mySlot === 1 &&
              !(roomState.participants[0]?.romLocked && roomState.participants[1]?.romLocked)
            }
            slot2Hidden={
              mode === 'LINK' &&
              roomState?.phase === 'ROM_SELECT' &&
              roomState.mySlot === 0 &&
              !(roomState.participants[0]?.romLocked && roomState.participants[1]?.romLocked)
            }
            slot1Inserted={m.slot1Locked || menuScreen === 'BATTLE' || menuScreen === 'FUSION'}
            slot2Inserted={m.slot2Locked || menuScreen === 'BATTLE' || menuScreen === 'FUSION'}
            padState={padState}
            onPadChange={handleVirtualPadChange}
            onCanvasAim={(x, y) => {
              aimPosRef.current = { x, y, at: performance.now() };
            }}
          />
        </div>

        {/* Right Companion Workspace */}
        <div className="w-full max-w-[600px] flex-1">
          <SidePanels
            mode={mode}
            screen={menuScreen}
            settings={settings}
            onUpdateSettings={(next) => {
              updateSettings(next);
              if (localEngineRef.current) {
                localEngineRef.current.shooterAimMode = next.shooterAimMode;
              }
            }}
            onBackToTitle={backToTitle}
            selectedGameRom={selectedGameRom}
            onSelectGameRom={(g) => {
              setSelectedGameRom(g);
              lcdMenuRef.current.selectedGameRom = g;
              const idx = GAME_ROMS.findIndex((item) => item.id === g);
              if (idx >= 0) lcdMenuRef.current.gameCursor = idx;
              if (mode === 'LAB' && localEngineRef.current) {
                startOfflineFusion(p1Rom, p2Rom, 'LAB', 1, [0, 0], g);
              }
            }}
            selectedMap={selectedMap}
            onSelectMap={(mapId) => {
              setSelectedMap(mapId);
              if (mode === 'LAB' && localEngineRef.current) {
                startOfflineFusion(p1Rom, p2Rom, 'LAB');
              }
            }}
            cpuDifficulty={cpuDifficulty}
            onSelectCpuDiff={setCpuDifficulty}
            matchTimePreset={matchTimePreset}
            customRoundSec={customRoundSec}
            onChangeMatchTime={(preset, customSec) => {
              setMatchTimePreset(preset);
              setCustomRoundSec(customSec);
            }}
            runStageId={runStageId}
            runMonsterType={runMonsterType}
            runMode={runMode}
            runMonsterAiEnabled={runMonsterAiEnabled}
            onChangeRunConfig={(cfg) => {
              if (cfg.stageId) setRunStageId(cfg.stageId);
              if (cfg.monsterType) setRunMonsterType(cfg.monsterType);
              if (cfg.runMode) setRunMode(cfg.runMode);
              if (cfg.aiEnabled !== undefined) setRunMonsterAiEnabled(cfg.aiEnabled);
            }}
            onStartCpuMatch={() => {
              setMode('CPU');
              lcdMenuRef.current.slot1Locked = false;
              lcdMenuRef.current.slot2Locked = false;
              navigateScreen('ROM_SELECT');
            }}
            onStartLocalMatch={() => {
              setMode('LOCAL');
              setLocalSelectTurn(1);
              lcdMenuRef.current.slot1Locked = false;
              lcdMenuRef.current.slot2Locked = false;
              navigateScreen('ROM_SELECT');
            }}
            p1Rom={p1Rom}
            p2Rom={p2Rom}
            onPickRom={(slot, romId) => {
              const rIdx = ROM_MODULES.findIndex((r) => r.id === romId);
              if (rIdx >= 0) lcdMenuRef.current.romCursor = rIdx;
              if (mode === 'LINK') {
                socketClient.selectRom(romId, false);
                if (roomState?.mySlot === 0) lcdMenuRef.current.selectedSlot1 = romId;
                else lcdMenuRef.current.selectedSlot2 = romId;
              } else if (slot === 1) {
                setP1Rom(romId);
                lcdMenuRef.current.selectedSlot1 = romId;
              } else {
                setP2Rom(romId);
                lcdMenuRef.current.selectedSlot2 = romId;
              }
            }}
            onLockRom={lockCurrentRomSelection}
            genreFusionOpponent={genreFusionOpponent}
            onChangeGenreFusionOpponent={setGenreFusionOpponent}
            onStartGenreFusion={() => {
              const target = genreFusionOpponent === 'LOCAL' ? 'LOCAL' : 'CPU';
              setMode(target);
              localEngineRef.current = null;
              startOfflineFusion(p1Rom, p2Rom, target, 1, [0, 0], selectedGameRom);
            }}
            onRandomFusion={triggerRandomFusion}
            labHp={labHp}
            onChangeLabHp={setLabHp}
            labGameSpeed={labGameSpeed}
            onChangeLabGameSpeed={(spd) => {
              setLabGameSpeed(spd);
              if (localEngineRef.current) {
                localEngineRef.current.gameSpeed = spd;
              }
            }}
            labHasCpu={labHasCpu}
            onToggleLabCpu={() => {
              setLabHasCpu((v) => !v);
              if (localEngineRef.current) {
                localEngineRef.current.players[1].isCpu = !labHasCpu;
              }
            }}
            labShowHitboxes={labShowHitboxes}
            onToggleLabHitboxes={() => {
              setLabShowHitboxes((v) => {
                lcdMenuRef.current.showHitboxes = !v;
                return !v;
              });
            }}
            labShowPath={labShowPath}
            onToggleLabPath={() => {
              setLabShowPath((v) => {
                lcdMenuRef.current.showMonsterPath = !v;
                return !v;
              });
            }}
            onResetLab={() => {
              localEngineRef.current = null;
              startOfflineFusion(p1Rom, p2Rom, 'LAB');
            }}
            onStartLabPlay={() => {
              setMode('LAB');
              localEngineRef.current = null;
              startOfflineFusion(p1Rom, p2Rom, 'LAB');
            }}
            favorites={favorites}
            history={history}
            recentGames={recentGames}
            onSaveFavorite={() => {
              const fused = fuseRoms(p1Rom, p2Rom, [], selectedGameRom);
              const rec: FusionCombinationRecord = {
                gameRomId: selectedGameRom,
                rule1: p1Rom,
                rule2: p2Rom,
                title: fused.generatedTitle,
                timestamp: Date.now(),
              };
              setFavorites((prev) => {
                const exists = prev.some(
                  (f) => f.gameRomId === rec.gameRomId && f.rule1 === rec.rule1 && f.rule2 === rec.rule2
                );
                if (exists) return prev;
                const next = [rec, ...prev].slice(0, 20);
                saveStoredRecords(FAVORITES_KEY, next);
                return next;
              });
            }}
            onRemoveFavorite={(idx) => {
              setFavorites((prev) => {
                const next = prev.filter((_, i) => i !== idx);
                saveStoredRecords(FAVORITES_KEY, next);
                return next;
              });
            }}
            onLoadCombination={(rec) => {
              setSelectedGameRom(rec.gameRomId);
              setP1Rom(rec.rule1);
              setP2Rom(rec.rule2);
              lcdMenuRef.current.selectedGameRom = rec.gameRomId;
              lcdMenuRef.current.selectedSlot1 = rec.rule1;
              lcdMenuRef.current.selectedSlot2 = rec.rule2;
              if (mode === 'LAB') {
                localEngineRef.current = null;
                startOfflineFusion(rec.rule1, rec.rule2, 'LAB', 1, [0, 0], rec.gameRomId);
              }
            }}
            snapshot={uiSnapshot}
            playerName={playerName}
            onChangePlayerName={setPlayerName}
            roomInput={roomInput}
            onChangeRoomInput={setRoomInput}
            roomState={roomState}
            openRooms={openRooms}
            linkConnected={linkConnected}
            pingMs={pingMs}
            linkError={linkError}
            onQuickMatch={() => socketClient.quickMatch(playerName)}
            onRefreshOpenRooms={() => socketClient.requestOpenRooms()}
            onJoinOpenRoom={(code) => socketClient.joinRoom(code, playerName)}
            onCreateRoom={() =>
              socketClient.createRoom(playerName, { gameRomId: selectedGameRom })
            }
            onJoinRoom={() => socketClient.joinRoom(roomInput, playerName)}
            onLeaveRoom={() => socketClient.leaveRoom()}
            onToggleReady={() => {
              const me = roomState?.participants[roomState.mySlot];
              socketClient.setReady(!me?.ready);
            }}
            onTogglePublic={() => {
              if (!roomState) return;
              socketClient.updateConfig({ isPublic: !roomState.isPublic });
            }}
            onToggleRounds={() => {
              if (!roomState) return;
              socketClient.updateConfig({ roundsToWin: roomState.roundsToWin === 1 ? 3 : 1 });
            }}
            onToggleCpuFill={() => {
              if (!roomState) return;
              socketClient.updateConfig({ cpuFillEnabled: !roomState.cpuFillEnabled });
            }}
            onAddCpu={() => socketClient.addCpu()}
            onRemoveCpu={() => socketClient.removeCpu()}
            onChangeOnlineGameRom={(gameRomId) => socketClient.updateConfig({ gameRomId })}
            onChangeOnlineGameSelectMode={(gameSelectMode) =>
              socketClient.updateConfig({ gameSelectMode })
            }
            onSelectOnlineGameRom={(gameRomId, lock) =>
              socketClient.selectGameRom(gameRomId, lock)
            }
            onChangeOnlineMap={(mapId) => socketClient.updateConfig({ mapId })}
            onChangeOnlineDiff={(cpuDifficulty) => socketClient.updateConfig({ cpuDifficulty })}
            onChangeOnlineMatchTime={(matchTimePresetArg, roundDurationSec) =>
              socketClient.updateConfig({ matchTimePreset: matchTimePresetArg, roundDurationSec })
            }
            onChangeOnlineRunConfig={(cfg) => socketClient.updateConfig(cfg)}
            onStartOnlineMatch={() => socketClient.startMatch()}
            onOnlineRematch={() => socketClient.rematch()}
            onOnlineLobby={() => socketClient.returnToLobby()}
            onToggleFullscreen={toggleFullscreen}
            onNavigateMode={(target) => {
              soundEngine.unlock();
              soundEngine.startBgm('TITLE');
              if (target === 'LINK_MENU') setMode('LINK');
              else if (target === 'CPU_SETUP') setMode('CPU');
              else if (target === 'LOCAL_SETUP') setMode('LOCAL');
              else if (target === 'GENRE_FUSION') setMode('CPU');
              else if (target === 'ROM_LAB_SETUP') setMode('LAB');
              navigateScreen(target);
            }}
          />
        </div>
      </div>
    </div>
  );
}
